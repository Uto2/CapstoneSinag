"""Provider work occurs only after the lease transaction has committed."""
from datetime import timedelta
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from sinag_core.models import AIDraftJob, StruggleEvent, Class


def enqueue_events(ids, requested_by=None):
    AIDraftJob.objects.bulk_create([AIDraftJob(kind='struggle_remediation',struggle_event_id=pk,requested_by=requested_by) for pk in set(ids)],ignore_conflicts=True)


def enqueue_ready():
    # Recovers events whose source finalized before an interrupted enqueue.
    ids=StruggleEvent.objects.filter(status__in=['open','seen'],attempt__state='finalized',class_ref__struggle_alerts_enabled=True).exclude(aidraftjob__kind='struggle_remediation').values_list('pk',flat=True)[:100]
    enqueue_events(list(ids))


@transaction.atomic
def lease_job(kind=None):
    now=timezone.now()
    AIDraftJob.objects.filter(status='running',attempts__gte=3,locked_until__lte=now).update(status='failed',last_error='LeaseExpired',locked_until=None)
    jobs=AIDraftJob.objects.select_for_update(skip_locked=True).filter(kind__in=['struggle_remediation','tiered_pool','mastery_followup','quiz_remediation'],attempts__lt=3).filter(Q(status='queued',run_after__lte=now)|Q(status='running',locked_until__lte=now)).order_by('run_after','pk')
    if kind:jobs=jobs.filter(kind=kind)
    job=jobs.first()
    if not job:return None
    job.attempts+=1;job.status='running';job.locked_until=now+timedelta(minutes=10);job.save(update_fields=['attempts','status','locked_until'])
    return job


def safe_error_type(error):
    # Never persist provider messages, request bodies, keys or URLs.
    if type(error).__module__.startswith('google.genai') or type(error).__name__ == 'HTTPError':
        return {400:'ProviderRequestRejected',401:'ProviderAuthenticationError',403:'ProviderPermissionError',
                404:'ProviderModelUnavailable',408:'ProviderTimeoutError',429:'ProviderQuotaError',500:'ProviderTemporaryError',
                503:'ProviderTemporaryError',504:'ProviderTimeoutError'}.get(getattr(error,'code',None),type(error).__name__)
    if type(error).__name__ in ('TimeoutException', 'ReadTimeout', 'ConnectTimeout', 'TimeoutError'):
        return 'ProviderTimeoutError'
    return type(error).__name__[:200]


def safe_diagnostics(error, attempt, duration_ms):
    code = getattr(error, 'code', None)
    stage = getattr(error, '_ai_stage', None)
    if not stage:
        if type(error).__name__ == 'NoCurriculumContextError':
            stage = 'retrieval'
        elif type(error).__module__.startswith('google.genai') or type(error).__name__ in ('TimeoutException', 'ReadTimeout', 'ConnectTimeout', 'TimeoutError'):
            stage = 'generation'
        else:
            stage = 'validation'
    return {
        'attempt': int(attempt),
        'error_category': safe_error_type(error),
        'http_status': code if isinstance(code, int) else None,
        'duration_ms': int(duration_ms),
        'stage': stage,
    }


def process_one(kind=None):
    import time
    job=lease_job(kind=kind)
    if not job:return False
    token=job.locked_until
    started=time.monotonic()
    try:
        if job.kind=='quiz_remediation':
            from .quiz_remediation import generate, store
            generated=generate(job)
            store(job,generated,token)
            return True
        if job.kind=='mastery_followup':
            from .mastery_followup import generate, store, reuse_approved
            if reuse_approved(job, token):
                return True
            generated=generate(job)
            store(job,generated,token)
            return True
        if job.kind=='tiered_pool':
            from .tiered_jobs import generate,store
            generated=generate(job)
            store(job,generated,token)
            return True
        from .remediation import prepare_struggle_generation, store_struggle_generation
        event=StruggleEvent.objects.select_related('attempt__class_ref__teacher','micro_skill__skill','student').get(pk=job.struggle_event_id)
        plan,context=prepare_struggle_generation(event)
        from rag_engine.utils import generate_microskill_remediation
        generated=generate_microskill_remediation(**context)  # No database transaction held here.
        with transaction.atomic():
            Class.objects.select_for_update().get(pk=event.class_ref_id)
            current=AIDraftJob.objects.select_for_update().get(pk=job.pk)
            if current.status!='running' or current.locked_until!=token or token<=timezone.now():return True
            event=StruggleEvent.objects.select_for_update().get(pk=event.pk)
            if event.status in ['dismissed','resolved'] or not event.class_ref.struggle_alerts_enabled:
                current.status='cancelled'
            else:
                store_struggle_generation(event,plan,generated)
                current.status='succeeded'
            current.locked_until=None;current.last_error='';current.save()
    except Exception as error:
        duration_ms = int((time.monotonic() - started) * 1000)
        with transaction.atomic():
            current=AIDraftJob.objects.select_for_update().get(pk=job.pk)
            if current.status=='running' and current.locked_until==token:
                current.status='failed' if current.attempts>=3 else 'queued'
                current.run_after=timezone.now()+timedelta(minutes=2**current.attempts)
                current.locked_until=None;current.last_error=safe_error_type(error)
                if isinstance(current.payload, dict):
                    current.payload={**current.payload,'last_attempt_diagnostics':safe_diagnostics(error,current.attempts,duration_ms)}
                current.save()
    return True


def request_draft(event, user):
    from rest_framework.exceptions import ValidationError
    if event.status in ['dismissed','resolved'] or not event.class_ref.struggle_alerts_enabled:
        raise ValidationError('This alert is closed or disabled.')
    if not event.attempt_id or event.attempt.state != 'finalized':
        raise ValidationError('Finish the source run before drafting.')
    existing=AIDraftJob.objects.filter(struggle_event=event,kind='struggle_remediation').first()
    if existing and existing.status in ['failed','cancelled']:
        raise ValidationError('Automatic drafting has stopped. Add teacher-authored drafts in the remediation plan.')
    if existing and existing.status == 'succeeded':
        raise ValidationError('Drafts are already available. Review them or add a teacher-authored revision after rejection.')
    enqueue_events([event.pk],user)
