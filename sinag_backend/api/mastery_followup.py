"""Reuse suitable reviewed quizzes before requesting new teacher-reviewed content.

Enqueue within finalization; the AI worker generates outside submission locks.
Publishing never updates BKT. Only subsequent eligible answers update mastery.
"""
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from sinag_core.models import (
    AIDraftJob, Class, LessonReviewQueue, LessonTemplate, QuestAssignment,
    QuestAttempt, QuestProgress, UserMastery,
)
from .mastery import mastery_state, is_homework_attempt

KIND = 'mastery_followup'


def retry_rejected(template):
    job = AIDraftJob.objects.select_for_update().filter(kind=KIND,
        source_attempt_id=template.generation_metadata.get('source_attempt_id')).first()
    if not job or job.status != 'succeeded' or not template.queue_items.filter(pk=job.payload.get('queue_id')).exists():
        return
    job.payload = {k: v for k, v in job.payload.items() if k != 'queue_id'}
    job.status = 'queued'
    job.attempts = 0
    job.run_after = timezone.now()
    job.last_error = ''
    job.save()


def needs_followup(attempt):
    if attempt.mode != 'assessment' or attempt.state != 'finalized' or not attempt.completed_at or is_homework_attempt(attempt):
        return False
    mastery = UserMastery.objects.filter(user_id=attempt.student_id, skill_id=attempt.quest.skill_id).first()
    return (not mastery_state(mastery)['is_mastered'] and attempt.interactions.filter(
        Q(mastery_eligible=True) | Q(evidence_exclusion_reason__in=['hinted', 'scaffolded_assessment'])
    ).exists())


def enqueue(attempt):
    # Struggle support already generates reviewed practice and a fresh quiz.
    if attempt.class_ref.struggle_alerts_enabled and attempt.adaptive_state.get('struggle_event_ids'):
        return
    if not needs_followup(attempt):
        return
    # The database constraint protects against duplicate finalization/replays.
    AIDraftJob.objects.get_or_create(source_attempt=attempt, kind=KIND, defaults={
        'requested_by': attempt.class_ref.teacher,
        'payload': {'skill_id': str(attempt.quest.skill_id), 'class_id': str(attempt.class_ref_id)},
    })


def status(attempt):
    job = AIDraftJob.objects.filter(source_attempt=attempt, kind=KIND).first()
    if not job:
        return None
    result = {'status': job.status, 'requires_teacher_approval': True}
    if job.status == 'succeeded':
        if job.payload.get('assignment_id'):
            assignment = QuestAssignment.objects.filter(pk=job.payload['assignment_id'], is_active=True,
                target_student_id=attempt.student_id, class_ref_id=attempt.class_ref_id).first()
            if assignment:
                return assignment_status(attempt, assignment, reused=True)
        queue = LessonReviewQueue.objects.filter(pk=job.payload.get('queue_id')).select_related('template').first()
        if queue:
            result['status'] = 'awaiting_teacher' if queue.status in ('pending', 'in_review') else queue.status
            assignment_id = (queue.template.generation_metadata or {}).get('followup_assignment_id')
            if queue.status == 'approved' and assignment_id:
                assignment = QuestAssignment.objects.filter(pk=assignment_id, is_active=True,
                    target_student_id=attempt.student_id, class_ref_id=attempt.class_ref_id).first()
                if assignment:
                    return assignment_status(attempt, assignment)
    return result


def assignment_status(attempt, assignment, reused=False):
    completed = QuestAttempt.objects.filter(student_id=attempt.student_id, assignment=assignment,
        state='finalized', completed_at__isnull=False).exists()
    return {'status': 'completed' if completed else 'ready', 'requires_teacher_approval': False,
        'reused': reused, 'assignment_id': str(assignment.pk), 'quest_id': str(assignment.quest_id)}


@transaction.atomic
def reuse_approved(job, token):
    """Assign content, never another student's run or source metadata."""
    from .completion import quest_snapshot, content_version
    from .assessment_policy import reviewed_exclusion
    from .remediation import question_key
    Class.objects.select_for_update().get(pk=job.source_attempt.class_ref_id)
    current = AIDraftJob.objects.select_for_update().get(pk=job.pk)
    if current.status != 'running' or current.locked_until != token or token <= timezone.now():
        return True
    attempt = source(current)
    if not needs_followup(attempt):
        current.status = 'cancelled'; current.locked_until = None; current.save()
        return True
    seen = {question_key(text) for text in avoided_questions(attempt)}
    snapshots = QuestAttempt.objects.filter(student=attempt.student, quest__skill=attempt.quest.skill).values_list('content_snapshot', flat=True)
    families = {row.get('assessment_metadata', {}).get('family_id') or row.get('family_id')
                for snapshot in snapshots for row in snapshot}
    candidates = LessonTemplate.objects.filter(
        skill=attempt.quest.skill, created_by=attempt.class_ref.teacher, approved_by=attempt.class_ref.teacher,
        approved_at__isnull=False, target_class=attempt.class_ref, published_quest__isnull=False,
        published_quest__delivery_mode=attempt.quest.delivery_mode, remediation__isnull=True,
        queue_items__status='approved', queue_items__reviewed_by=attempt.class_ref.teacher,
    ).select_related('published_quest').distinct().order_by('-approved_at')
    for template in candidates:
        quest = template.published_quest
        if quest.lesson_items.exists() or quest.skill_id != attempt.quest.skill_id:
            continue
        rows = quest_snapshot(quest)
        if not rows or any(question_key(row['problem__text']) in seen for row in rows):
            continue
        if any((row.get('assessment_metadata', {}).get('family_id') or row.get('family_id')) in families
               for row in rows if row.get('assessment_metadata', {}).get('family_id') or row.get('family_id')):
            continue
        if quest.delivery_mode == 'adaptive':
            if template.generation_metadata.get('released_content_version') != content_version(rows):
                continue
        elif len({row['problem_id'] for row in rows}) != len(rows) or any(reviewed_exclusion(row, attempt.class_ref.teacher_id) for row in rows):
            continue
        assignment, _ = QuestAssignment.objects.get_or_create(quest=quest, class_ref=attempt.class_ref,
            target_student=attempt.student, defaults={'mode': 'assessment', 'time_limit_seconds': 900})
        if not assignment.is_active or assignment.mode != 'assessment':
            continue
        QuestProgress.objects.get_or_create(student=attempt.student, quest=quest, class_ref=attempt.class_ref)
        current.payload = {**current.payload, 'assignment_id': str(assignment.pk), 'template_id': str(template.pk)}
        current.status = 'succeeded'; current.locked_until = None; current.last_error = ''; current.save()
        return True
    return False


def pending_activity(user, classroom, skill):
    """Return the oldest unfinished support activity for this student's skill."""
    from sinag_core.models import RemediationPlan
    unreleased_remedial = None
    for plan in RemediationPlan.objects.filter(source_attempt__student=user,
            source_attempt__class_ref=classroom, skill=skill).select_related(
                'source_attempt', 'practice_assignment', 'followup_assignment', 'practice_attempt', 'followup_attempt').order_by('created_at'):
        if plan.followup_attempt_id and plan.followup_attempt.completed_at:
            continue
        purpose = (
            'followup'
            if (not plan.practice_assignment_id or (plan.practice_attempt_id and plan.practice_attempt.completed_at))
            else 'practice'
        )
        assignment = getattr(plan, f'{purpose}_assignment')
        if plan.released_at and assignment and assignment.is_active:
            return {'quest_id': str(assignment.quest_id), 'assignment_id': str(assignment.pk),
                'route': '/quest/quiz', 'support_kind': 'remedial'}
        if not plan.released_at and unreleased_remedial is None:
            unreleased_remedial = {'quest_id': str(plan.source_attempt.quest_id),
                'attempt_id': str(plan.source_attempt_id),
                'skill_id': str(skill.pk), 'route': '/quest/remedial-sandbox', 'support_kind': 'remedial'}
    if unreleased_remedial is not None:
        return unreleased_remedial
    pending_followup = None
    for job in AIDraftJob.objects.filter(kind=KIND, source_attempt__student=user,
            source_attempt__class_ref=classroom, source_attempt__quest__skill=skill).exclude(
                status='cancelled').select_related('source_attempt').order_by('source_attempt__started_at'):
        followup = status(job.source_attempt)
        if followup['status'] == 'completed':
            continue
        if followup['status'] == 'ready':
            return {**followup, 'route': '/quest/quiz', 'support_kind': 'followup'}
        if pending_followup is None:
            pending_followup = {'quest_id': str(job.source_attempt.quest_id),
                'attempt_id': str(job.source_attempt_id),
                'route': '/quest/victory', 'support_kind': 'followup'}
    return pending_followup


def pending_required_remedial_any_skill(user, classroom):
    """Return an unfinished required RemediationPlan (e.g. 3 consecutive failures) across any topic in this class."""
    from sinag_core.models import RemediationPlan
    for plan in RemediationPlan.objects.filter(
        source_attempt__student=user,
        source_attempt__class_ref=classroom,
    ).select_related(
        'source_attempt', 'practice_assignment', 'followup_assignment', 'practice_attempt', 'followup_attempt',
    ).order_by('created_at'):
        if plan.followup_attempt_id and plan.followup_attempt.completed_at:
            continue
        meta = plan.generation_metadata if isinstance(plan.generation_metadata, dict) else {}
        if meta.get('requested_by_student') or meta.get('trigger') == 'student_requested':
            continue
        purpose = (
            'followup'
            if (not plan.practice_assignment_id or (plan.practice_attempt_id and plan.practice_attempt.completed_at))
            else 'practice'
        )
        assignment = getattr(plan, f'{purpose}_assignment')
        if plan.released_at and assignment and assignment.is_active:
            return {
                'quest_id': str(assignment.quest_id),
                'assignment_id': str(assignment.pk),
                'skill_id': str(plan.skill_id),
                'route': '/quest/quiz',
                'support_kind': 'remedial',
            }
        if not plan.released_at:
            return {
                'quest_id': str(plan.source_attempt.quest_id),
                'attempt_id': str(plan.source_attempt_id),
                'skill_id': str(plan.skill_id),
                'route': '/quest/remedial-sandbox',
                'support_kind': 'remedial',
            }
    return None


def next_learning_activity(attempt):
    """Prefer pending support; otherwise open the next released curriculum item."""
    if attempt.state != 'finalized':
        return None
    pending = pending_activity(attempt.student, attempt.class_ref, attempt.quest.skill)
    if pending:
        # The summary already displays its own waiting state.
        return None if pending.get('attempt_id') == str(attempt.pk) and pending['route'] == '/quest/victory' else pending
    from sinag_core.models import LessonItem, LessonItemProgress
    from .availability import item_status
    items = LessonItem.objects.filter(module__class_ref=attempt.class_ref, status='published').exclude(
        pk__in=LessonItemProgress.objects.filter(student=attempt.student).values('item_id')).select_related(
            'module__class_ref', 'module__skill', 'quest').order_by('module__order', 'order', 'created_at')
    mastery = UserMastery.objects.filter(user=attempt.student, skill=attempt.quest.skill).first()
    if not mastery_state(mastery)['is_mastered']:
        # Finishing an attempt never moves the learner off an unmastered topic.
        items = items.filter(module__skill=attempt.quest.skill)
    for item in items:
        if item.quest_id == attempt.quest_id or not item_status(attempt.student, item)['available']:
            continue
        # Opening the module keeps its lesson and worked examples before the activity.
        return {'route': '/curriculum/module/[moduleId]', 'module_id': str(item.module_id)}
    return {'route': '/(tabs)/learn'}


def source(job):
    from .remediation import source_context
    attempt = QuestAttempt.objects.select_related('quest__skill', 'class_ref__teacher', 'student').get(pk=job.source_attempt_id)
    teacher = attempt.class_ref.teacher
    if job.requested_by_id != teacher.pk or not teacher.is_active:
        raise PermissionDenied('The source class teacher changed or is inactive.')
    source_context(teacher, attempt)
    return attempt


def avoided_questions(attempt):
    return {row.get('problem__text', '') for snapshot in QuestAttempt.objects.filter(
        student_id=attempt.student_id, quest__skill_id=attempt.quest.skill_id
    ).values_list('content_snapshot', flat=True) for row in snapshot if row.get('problem__text')}


def validate_fresh(payload, attempt):
    from .remediation import question_key
    avoid = {question_key(text) for text in avoided_questions(attempt)}
    keys = [question_key(p['problem_text']) for p in payload.get('problems') or [payload]]
    if len(keys) != len(set(keys)) or any(key in avoid for key in keys):
        raise ValidationError('Follow-up must contain distinct, unseen math problems.')


def followup_question_count(user_id, skill_id):
    mastery = UserMastery.objects.filter(user_id=user_id, skill_id=skill_id).only('p_l').first()
    p_l = mastery.p_l if mastery else 0.0
    if p_l >= 0.85:
        return 2
    if p_l >= 0.60:
        return 3
    if p_l >= 0.30:
        return 4
    return 5


def generate(job):
    attempt = source(job)
    if not needs_followup(attempt):
        return None
    from rag_engine.utils import generate_quiz_item, generate_tiered_pool
    from .remediation import skill_evidence
    skill = attempt.quest.skill
    evidence = skill_evidence(attempt, skill.pk)['evidence']
    focus = ('Generate new independent mathematics assessment questions for this same skill. '
             'The previous quiz ended without meeting BKT mastery requirements; a perfect score '
             'does not imply mastery and does not prove a misconception. ' + evidence)[:2000]
    if attempt.quest.delivery_mode == 'adaptive':
        from .tiered_pools import exposed
        return generate_tiered_pool(skill, per_tier=3, visual_mode='none', focus_context=focus,
                                   avoid=exposed(attempt.class_ref))
    return generate_quiz_item(skill.name, grade_level=skill.grade_level, domain=skill.domain,
        deped_code=skill.deped_code or '', purpose='assessment',
        question_count=followup_question_count(attempt.student_id, skill.pk),
        question_format='multiple_choice', evidence=evidence, focus_context=focus,
        avoid_problems=sorted(avoided_questions(attempt)))


def store(job, generated, token):
    from rag_engine.utils import generation_metadata
    from verification_engine.publication import normalized_payload
    with transaction.atomic():
        Class.objects.select_for_update().get(pk=job.source_attempt.class_ref_id)
        current = AIDraftJob.objects.select_for_update().get(pk=job.pk)
        if current.status != 'running' or current.locked_until != token or token <= timezone.now():
            return
        attempt = source(current)
        if generated is None or not needs_followup(attempt):
            current.status = 'cancelled'
        else:
            skill = attempt.quest.skill
            metadata = {**generation_metadata(generated, skill), 'mastery_followup': True,
                        'source_attempt_id': str(attempt.pk), 'job_id': str(job.pk),
                        'student_name': attempt.student.get_full_name() or attempt.student.username,
                        'student_lrn': attempt.student.student_id_number or '',
                        'student_username': attempt.student.username}
            if attempt.quest.delivery_mode == 'adaptive':
                from .tiered_pools import normalize_pool, exposed, fingerprint, whitelist, visual_modes
                payload = normalize_pool(generated, skill, avoid=exposed(attempt.class_ref))
                metadata.update(tiered_pool=True, draft_fingerprint=fingerprint(payload),
                                micro_skills=whitelist(skill), visual_modes=visual_modes(skill))
            else:
                payload = normalized_payload(generated, skill)
                if any(len(p['steps']) != 1 for p in payload.get('problems') or [payload]):
                    raise ValidationError('Follow-up questions require one independent answer per problem.')
            validate_fresh(payload, attempt)
            template = LessonTemplate.objects.create(skill=skill, created_by=attempt.class_ref.teacher,
                target_class=attempt.class_ref, tier='low_confidence', content_payload=payload,
                generation_metadata=metadata)
            queue = LessonReviewQueue.objects.create(template=template, skill=skill, status='pending')
            current.payload = {**current.payload, 'queue_id': str(queue.pk)}
            current.status = 'succeeded'
        current.locked_until = None
        current.last_error = ''
        current.save()


def publication_source(template, user, payload):
    """Recheck access and freshness before the approval transaction publishes."""
    from .remediation import source_context
    attempt = QuestAttempt.objects.select_related('student', 'quest', 'class_ref__teacher').get(
        pk=template.generation_metadata['source_attempt_id'])
    Class.objects.select_for_update().get(pk=attempt.class_ref_id)
    source_context(user, attempt)
    if template.target_class_id != attempt.class_ref_id or template.skill_id != attempt.quest.skill_id:
        raise ValidationError('Follow-up must retain its source class and skill.')
    if bool(template.generation_metadata.get('tiered_pool')) != (attempt.quest.delivery_mode == 'adaptive'):
        raise ValidationError('Follow-up must retain its source assessment mode.')
    if attempt.quest.delivery_mode != 'adaptive' and any(len(p['steps']) != 1 for p in payload.get('problems') or [payload]):
        raise ValidationError('Follow-up questions require one independent answer per problem.')
    validate_fresh(payload, attempt)
    return attempt


def release(template, attempt, user):
    """Only called inside teacher approval; assignment does not modify mastery."""
    from .completion import quest_snapshot, content_version
    from .assessment_policy import review_fingerprint
    from sinag_core.models import ScaffoldedStep
    if template.published_quest.delivery_mode != 'adaptive':
        for row in quest_snapshot(template.published_quest):
            meta = {'purpose': 'independent_assessment', 'support_level': 'none',
                    'family_id': f'followup-{row["problem_id"]}', 'subskill_id': str(template.skill_id),
                    'review_status': 'approved', 'reviewed_by': str(user.pk),
                    'reviewed_at': timezone.now().isoformat()}
            row['assessment_metadata'] = meta
            meta['review_fingerprint'] = review_fingerprint(row)
            ScaffoldedStep.objects.filter(pk=row['id']).update(assessment_metadata=meta)
    assignment = QuestAssignment.objects.create(quest=template.published_quest,
        class_ref=attempt.class_ref, target_student=attempt.student, mode='assessment', time_limit_seconds=900)
    QuestProgress.objects.get_or_create(student=attempt.student, quest=template.published_quest,
                                       class_ref=attempt.class_ref)
    released_version = content_version(quest_snapshot(template.published_quest))
    template.generation_metadata = {**template.generation_metadata, 'followup_assignment_id': str(assignment.pk),
        'released_content_version': released_version}
    template.save(update_fields=['generation_metadata'])
    # If an auto-triggered assessment_review RemediationPlan without its own drafts
    # is awaiting teacher approval for this student+skill, release it directly with
    # this teacher-approved follow-up assignment so the student is unblocked immediately.
    from sinag_core.models import RemediationPlan
    pending_plan = (
        RemediationPlan.objects.filter(
            source_attempt__student=attempt.student,
            source_attempt__class_ref=attempt.class_ref,
            skill=template.skill,
            origin='assessment_review',
            released_at__isnull=True,
            practice_assignment__isnull=True,
            followup_assignment__isnull=True,
        )
        .order_by('-created_at')
        .first()
    )
    if pending_plan and not pending_plan.templates.exists():
        pending_plan.followup_assignment = assignment
        pending_plan.released_by = user
        pending_plan.released_at = timezone.now()
        pending_plan.generation_metadata = {
            **(pending_plan.generation_metadata or {}),
            'released_via': 'mastery_followup_approval',
            'released_content_versions': {'followup': released_version},
        }
        pending_plan.save(update_fields=[
            'followup_assignment', 'released_by', 'released_at', 'generation_metadata',
        ])
