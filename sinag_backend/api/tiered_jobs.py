"""Teacher-owned asynchronous pool requests; provider calls never hold locks."""
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied,ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from sinag_core.models import Class,Skill,LessonModule,LessonTemplate,LessonReviewQueue,AIDraftJob,SinagUser
from .tiered_pools import whitelist,visual_modes,normalize_pool,exposed,fingerprint

def job_status(job):
    blocked = job.last_error == 'NoCurriculumContextError' and job.status in ['queued','failed']
    message = ('No matching curriculum references could be retrieved. Ask an administrator to check the local curriculum index before retrying.' if blocked else
        'The previous attempt failed. Waiting for the next worker retry.' if job.status=='queued' and job.attempts else
        'Waiting for the AI worker.' if job.status=='queued' else
        'Drafting failed. No content was published. Check provider configuration and create a new request.' if job.status=='failed' else '')
    provider_messages={'ProviderModelUnavailable':'The configured AI model is unavailable. Ask an administrator to select an available model.', 'ProviderQuotaError':'The AI provider quota is unavailable. Retry after the provider quota resets.', 'ProviderTemporaryError':'The AI provider is temporarily unavailable. No draft has been published.', 'ProviderTimeoutError':'The AI provider timed out before completing the draft. No draft has been published.', 'ProviderRequestRejected':'The AI provider rejected the draft request. Ask an administrator to check the generation schema.', 'SubscriptionLimitError':'Your school monthly AI generation quota has been reached or the subscription expired. Ask your School Admin to upgrade or renew the plan.'}
    if job.status in ['queued','failed'] and job.last_error in provider_messages:message=provider_messages[job.last_error]
    return {'job_id':str(job.pk),'status':job.status,'display_status':'needs_attention' if blocked else 'retrying' if job.status=='queued' and job.attempts else job.status,
        'attempts':job.attempts,'queue_id':job.payload.get('queue_id'),'warnings':job.payload.get('warnings',[]),
        'retry_at':job.run_after.isoformat() if job.status=='queued' else None,'message':message}

def context(user,data,lock=False):
    if user:user=SinagUser.objects.filter(pk=user.pk).first()
    if not user or user.role!='teacher' or not user.is_active:raise PermissionDenied('Only the class teacher can draft adaptive pools.')
    class_id=serializers.UUIDField().run_validation(data.get('class_id'))
    classes=Class.objects.select_for_update() if lock else Class.objects
    classroom=get_object_or_404(classes,pk=class_id,teacher=user)
    skill_id=serializers.UUIDField().run_validation(data.get('skill_id'))
    skill=get_object_or_404(Skill,pk=skill_id)
    from .school_skills import resolve_skill_for_school
    resolve_skill_for_school(skill, classroom.teacher.school_id if classroom.teacher_id else None, require_accessible=True)
    if skill.grade_level != classroom.grade_level:
        from django.http import Http404
        raise Http404('Topic not found for this class grade.')
    module=None
    if data.get('module_id'):
        mid=serializers.UUIDField().run_validation(data['module_id'])
        module=get_object_or_404(LessonModule,pk=mid,class_ref=classroom,skill=skill)
    return classroom,skill,module

class TieredPoolJobsView(APIView):
    permission_classes=[IsAuthenticated]
    throttle_classes=[ScopedRateThrottle]
    throttle_scope='ai_generation'

    def get(self,request):
        classroom,skill,_=context(request.user,request.query_params)
        jobs=AIDraftJob.objects.filter(kind='tiered_pool',requested_by=request.user,payload__class_id=str(classroom.pk),payload__skill_id=str(skill.pk)).order_by('-run_after')[:10]
        return Response({'micro_skills':whitelist(skill),'visual_modes':visual_modes(skill),'max_per_tier':5,'jobs':[job_status(j) for j in jobs]})

    @transaction.atomic
    def post(self,request):
        # Owner lock serializes retries across class tabs; class lock follows it.
        SinagUser.objects.select_for_update().get(pk=request.user.pk)
        classroom,skill,module=context(request.user,request.data,True)
        n=serializers.IntegerField(min_value=1,max_value=5).run_validation(request.data.get('per_tier',3))
        focus=serializers.CharField(max_length=2000,allow_blank=True).run_validation(request.data.get('focus_context',''))
        visual=serializers.CharField(max_length=30).run_validation(request.data.get('visual_mode','none'))
        if visual not in ['none','auto',*visual_modes(skill)]:raise ValidationError('Choose a visual mode mapped to this topic.')
        if not whitelist(skill):raise ValidationError('Add active micro-skills to this topic before drafting a pool.')
        request_id=str(serializers.UUIDField().run_validation(request.data.get('request_id')))
        from admin_engine.subscriptions import assert_ai_quota_available
        assert_ai_quota_available(request.user.school_id)
        payload={'class_id':str(classroom.pk),'skill_id':str(skill.pk),'module_id':str(module.pk) if module else None,'per_tier':n,'visual_mode':visual,'focus_context':focus,'request_id':request_id}
        job=AIDraftJob.objects.filter(requested_by=request.user,kind='tiered_pool',payload__request_id=request_id).first()
        if job:
            if any(job.payload.get(k)!=v for k,v in payload.items()):raise ValidationError('This request ID belongs to different draft settings.')
        else:job=AIDraftJob.objects.create(kind='tiered_pool',requested_by=request.user,payload=payload)
        return Response({'job_id':str(job.pk),'status':job.status},status=202)

class TieredPoolJobDetailView(APIView):
    permission_classes=[IsAuthenticated]
    def get(self,request,pk):
        job=get_object_or_404(AIDraftJob,pk=pk,kind='tiered_pool',requested_by=request.user)
        context(request.user,job.payload)
        return Response(job_status(job))

    @transaction.atomic
    def post(self,request,pk):
        # Match publication's class -> job lock order. Running work cannot be un-sent.
        job=get_object_or_404(AIDraftJob,pk=pk,kind='tiered_pool',requested_by=request.user)
        context(request.user,job.payload,True)
        job=AIDraftJob.objects.select_for_update().get(pk=job.pk)
        if request.data.get('action')!='cancel':raise ValidationError('Choose cancel.')
        if job.status=='running':return Response({'detail':'Generation has started. Wait for its result before creating a replacement.','job':job_status(job)},status=409)
        if job.status not in ['queued','cancelled']:return Response({'detail':'This request has already finished. Refresh its status.','job':job_status(job)},status=409)
        job.status='cancelled';job.locked_until=None;job.save(update_fields=['status','locked_until'])
        return Response(job_status(job))


def generate(job):
    classroom,skill,module=context(job.requested_by,job.payload)
    from admin_engine.subscriptions import assert_ai_quota_available
    assert_ai_quota_available(job.requested_by.school_id)
    from rag_engine.utils import generate_tiered_pool
    avoid=exposed(classroom)
    return generate_tiered_pool(skill,per_tier=job.payload['per_tier'],visual_mode=job.payload['visual_mode'],focus_context=job.payload['focus_context'],avoid=avoid)

def store(job,generated,token):
    from rag_engine.utils import generation_metadata
    with transaction.atomic():
        classroom,skill,module=context(job.requested_by,job.payload,True)
        current=AIDraftJob.objects.select_for_update().get(pk=job.pk)
        if current.status!='running' or current.locked_until!=token or token<=timezone.now():return
        payload=normalize_pool(generated,skill,repair=True,avoid=exposed(classroom))
        # Keep provider-repair warnings even when a second validation sees a plain fallback.
        payload['warnings']=list(generated.get('warnings',[]))+payload['warnings']
        meta={**generation_metadata(generated,skill),'tiered_pool':True,'job_id':str(job.pk),'draft_fingerprint':fingerprint(payload),'warnings':payload['warnings'],'micro_skills':whitelist(skill),'visual_modes':visual_modes(skill)}
        if module:meta['target_module_id']=str(module.pk)
        template=LessonTemplate.objects.create(skill=skill,created_by=job.requested_by,target_class=classroom,content_payload=payload,tier='low_confidence',generation_metadata=meta)
        queue=LessonReviewQueue.objects.create(template=template,skill=skill,status='in_review')
        current.payload={**current.payload,'queue_id':str(queue.pk),'warnings':payload['warnings'],'micro_skills':whitelist(skill),'visual_modes':visual_modes(skill)};current.status='succeeded';current.locked_until=None;current.last_error='';current.save()
