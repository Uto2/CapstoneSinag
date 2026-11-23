"""Recorded gaps -> reviewed practice -> a new, independent assessment.

Explanations never complete plans or supply mastery evidence. First bound runs
are retained so a later retry cannot silently replace the measured outcome.
"""
import re
import unicodedata
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError
from sinag_core.models import (Class, Enrollment, QuestAttempt, RemediationPlan, LessonTemplate,
    LessonReviewQueue, QuestAssignment, QuestProgress)
from .completion import readable_attempt
from .reporting import observation_metrics, accuracy


def source_context(user, attempt):
    if user.role == 'student':
        if attempt.student_id != user.pk:
            raise PermissionDenied('This assessment belongs to another student.')
        # Students must still satisfy the current release and progression gates.
        readable_attempt(attempt.student, attempt.quest, attempt.pk)
    elif user.role != 'teacher' or attempt.class_ref.teacher_id != user.pk:
        raise PermissionDenied('Only the student and their class teacher can access this plan.')
    elif not Enrollment.objects.filter(
        student=attempt.student,
        enrolled_class=attempt.class_ref,
        enrolled_at__lte=attempt.started_at,
    ).exists():
        raise PermissionDenied('The source assessment is not part of this class enrollment.')
    # Teacher review concerns an already finalized historical assessment. Do not
    # apply the student's current topic/term gate here; that gate still applies
    # when the student tries to open the newly approved content.
    if (attempt.mode != 'assessment' and not attempt.adaptive_state) or attempt.state != 'finalized' or not attempt.completed_at:
        raise ValidationError('A finalized assessment is required for a remediation plan.')
    return attempt


def skill_evidence(attempt, skill_id, micro_skill_id=None):
    snapshot = {str(row['id']): row for row in attempt.content_snapshot}
    rows = sorted(attempt.interactions.all(), key=lambda row: (row.timestamp, str(row.pk)))
    _, confirmed, first, independent, _ = observation_metrics(attempt, rows)
    def same_skill(row):
        return (str(snapshot.get(str(row.step_id), {}).get('skill_id', row.step.skill_id)) == str(skill_id)
            and (micro_skill_id is None or row.micro_skill_id == micro_skill_id))
    first = [row for row in first if same_skill(row)]
    independent = [row for row in independent if same_skill(row)]
    relevant = [row for row in confirmed if same_skill(row)]
    last_mastery = next((row.mastery_after for row in reversed(relevant) if row.mastery_after is not None), None)
    from .mastery import MASTERY_THRESHOLD
    weak = bool(first) and (any(not row.is_correct for row in first) or (last_mastery is not None and last_mastery < MASTERY_THRESHOLD))
    evidence = '\n'.join(dict.fromkeys(
        f"Problem: {snapshot.get(str(row.step_id), {}).get('problem__text', row.step.problem.text)}\n"
        f"Step: {snapshot.get(str(row.step_id), {}).get('instruction', row.step.instruction)}\n"
        f"First response was {'correct' if row.is_correct else 'incorrect'}; independent evidence: {row.mastery_eligible is True}."
        for row in first))
    return {'weak': weak, 'first': accuracy(first), 'independent': accuracy(independent), 'evidence': evidence}


@transaction.atomic
def create_plan(user, attempt_id, skill_id):
    from rest_framework import serializers
    attempt_id = serializers.UUIDField().run_validation(attempt_id)
    skill_id = serializers.UUIDField().run_validation(skill_id)
    attempt = get_object_or_404(QuestAttempt.objects.select_related('student', 'quest', 'class_ref__teacher'), pk=attempt_id)
    Class.objects.select_for_update().get(pk=attempt.class_ref_id)
    source_context(user, attempt)
    evidence = skill_evidence(attempt, skill_id)
    if not evidence['weak']:
        raise ValidationError('No confirmed weak-skill evidence exists in this assessment for this skill.')
    plan, _ = RemediationPlan.objects.get_or_create(source_attempt=attempt, skill_id=skill_id, micro_skill=None)
    return plan


def question_key(text):
    return re.sub(r'\W+', '', unicodedata.normalize('NFKC', text).casefold())


def exposed_questions(plan):
    # Snapshots, rather than mutable problem text, describe what this student saw.
    # Exclude this plan's own already-bound follow-up attempt so resuming it never
    # flags its own questions as previously exposed.
    qs = QuestAttempt.objects.filter(student_id=plan.source_attempt.student_id)
    if plan.followup_attempt_id:
        qs = qs.exclude(pk=plan.followup_attempt_id)
    return {row.get('problem__text', '') for snapshot in qs.values_list('content_snapshot', flat=True) for row in snapshot if row.get('problem__text')}


def current_templates(plan):
    return {purpose: plan.templates.filter(purpose=purpose).order_by('-created_at', '-pk').first()
            for purpose in ['practice', 'followup']}


def validate_followup_payload(plan, payload, purpose):
    if purpose != 'followup':
        return
    avoided = exposed_questions(plan)
    practice = current_templates(plan)['practice']
    if practice:
        avoided.add(practice.content_payload.get('problem_text', ''))
    if question_key(payload['problem_text']) in {question_key(text) for text in avoided if text}:
        raise ValidationError('Follow-up must use a new question, not a previously exposed or practice problem.')


def plan_data(plan, user):
    from .availability import learning_status
    from .mastery import mastery_state, weak_knowledge_components
    from sinag_core.models import UserMastery
    source = skill_evidence(plan.source_attempt, plan.skill_id, plan.micro_skill_id)
    practice, followup = plan.practice_attempt, plan.followup_attempt
    after = skill_evidence(followup, plan.skill_id, plan.micro_skill_id)['independent'] if followup else accuracy([])
    before = source['independent']
    comparable = bool(followup and followup.state == 'finalized' and followup.completed_at
        and after['denominator'] == len(followup.step_ids) and after['denominator'] and before['denominator'])
    def assignment_data(assignment):
        if not assignment:
            return None
        status = learning_status(plan.source_attempt.student, assignment.class_ref, plan.skill, assignment=assignment)
        return {'id': str(assignment.pk), 'quest_id': str(assignment.quest_id), 'name': assignment.quest.name,
            'available': status['available'], 'detail': status['detail'], 'mode': assignment.mode}
    templates = current_templates(plan)
    student_mastery = UserMastery.objects.filter(user=plan.source_attempt.student, skill=plan.skill).first()
    m_state = mastery_state(student_mastery)
    meta = plan.generation_metadata if isinstance(plan.generation_metadata, dict) else {}
    weak_kcs = weak_knowledge_components(plan.source_attempt.student, plan.skill)
    data = {'origin':plan.origin,'micro_skill_name':plan.micro_skill.name if plan.micro_skill_id else None,'micro_skill_id':str(plan.micro_skill_id) if plan.micro_skill_id else None, 'id': str(plan.pk), 'source_attempt_id': str(plan.source_attempt_id),
        'class_id': str(plan.source_attempt.class_ref_id), 'student_id': str(plan.source_attempt.student_id),
        'student_name': plan.source_attempt.student.get_full_name() or plan.source_attempt.student.username,
        'skill_id': str(plan.skill_id), 'skill_name': plan.skill.name, 'explanation': plan.explanation if user.role == 'teacher' or plan.released_at or plan.origin != 'struggle_event' else '',
        'generation_metadata': plan.generation_metadata, 'released_at': plan.released_at,
        'current_mastery_p_l': round(float(student_mastery.p_l), 4) if student_mastery else None,
        'mastery_band': m_state['mastery_band'],
        'mastery_band_label': m_state['mastery_band_label'],
        'remediation_focus': m_state['remediation_focus'],
        'consecutive_failures': m_state['consecutive_failures'],
        'mastery_before_p_l': meta.get('mastery_before_p_l'),
        'mastery_after_p_l': meta.get('mastery_after_p_l'),
        'assessment_score': meta.get('assessment_score'),
        'weak_kcs': weak_kcs,
        'state': (
            'followup_complete' if followup and followup.completed_at else
            'followup_ready' if (practice and practice.completed_at) or (plan.released_at and not plan.practice_assignment_id and plan.followup_assignment_id) else
            'practice_ready' if plan.released_at else
            'awaiting_teacher'
        ),
        'practice': assignment_data(plan.practice_assignment), 'followup': assignment_data(plan.followup_assignment),
        'practice_attempt_state':practice.state if practice else None,'followup_attempt_state':followup.state if followup else None,
        'practice_attempt_id': str(practice.pk) if practice else None, 'followup_attempt_id': str(followup.pk) if followup else None,
        'baseline_independent': before, 'followup_independent': after,
        'comparison_status': 'recorded' if comparable else 'pending' if not followup or not followup.completed_at else 'insufficient_independent_evidence',
        'independent_accuracy_change': after['value'] - before['value'] if comparable else None,
        'draft_status': {key: (value.queue_items.order_by('-created_at').first().status if value and value.queue_items.exists() else None) for key, value in templates.items()}}
    if user.role == 'teacher':
        data['drafts'] = {key: {'queue_id': str(value.queue_items.order_by('-created_at').first().pk),
            'payload': value.content_payload, 'generation_metadata': value.generation_metadata,
            'published_quest_id': str(value.published_quest_id) if value.published_quest_id else None} if value else None for key, value in templates.items()}
    return data


def generate_drafts(user, plan):
    from rag_engine.utils import generate_quiz_item, generation_metadata
    from verification_engine.publication import normalized_payload
    source_context(user, plan.source_attempt)
    if user.role != 'teacher':
        raise PermissionDenied('Only the class teacher can request assessment drafts.')
    if plan.released_at:
        return plan
    if plan.origin == 'struggle_event':
        from .ai_jobs import request_draft
        from sinag_core.models import StruggleEvent
        request_draft(get_object_or_404(StruggleEvent, remediation_plan=plan), user)
        return plan
    existing = current_templates(plan)
    missing = [key for key, value in existing.items() if not value or value.queue_items.filter(status='rejected').exists()]
    if not missing:
        return plan
    avoid = list(exposed_questions(plan))
    if existing['practice']:
        avoid.append(existing['practice'].content_payload.get('problem_text', ''))
    generated = {}
    for purpose in missing:
        raw = generate_quiz_item(plan.skill.name, grade_level=plan.skill.grade_level, domain=plan.skill.domain,
            purpose=purpose, avoid_problems=avoid, evidence=skill_evidence(plan.source_attempt, plan.skill_id, plan.micro_skill_id)['evidence'])
        payload = normalized_payload(raw, plan.skill)
        if purpose == 'followup' and question_key(payload['problem_text']) in {question_key(text) for text in avoid}:
            raise ValidationError('Generated follow-up repeated an exposed question. No drafts were saved; retry or use teacher-authored content.')
        generated[purpose] = (payload, generation_metadata(raw, plan.skill))
        avoid.append(payload['problem_text'])
    with transaction.atomic():
        Class.objects.select_for_update().get(pk=plan.source_attempt.class_ref_id)
        plan = RemediationPlan.objects.select_for_update().get(pk=plan.pk)
        source_context(user, plan.source_attempt)
        if plan.released_at:
            return plan
        current = current_templates(plan)
        for purpose, (payload, metadata) in generated.items():
            previous = current[purpose]
            if previous and not previous.queue_items.filter(status='rejected').exists():
                continue
            validate_followup_payload(plan, payload, purpose)
            template = LessonTemplate.objects.create(created_by=user, target_class=plan.source_attempt.class_ref,
                skill=plan.skill, remediation=plan, purpose=purpose, tier='low_confidence',
                content_payload=payload, generation_metadata=metadata)
            LessonReviewQueue.objects.create(template=template, skill=plan.skill, tier='low_confidence')
    return plan


@transaction.atomic
def attach_approved_practice(user, plan, template_id):
    from verification_engine.publication import normalized_payload, review_draft
    from rest_framework import serializers
    template_id = serializers.UUIDField().run_validation(template_id)
    Class.objects.select_for_update().get(pk=plan.source_attempt.class_ref_id)
    plan = RemediationPlan.objects.select_for_update().get(pk=plan.pk)
    source_context(user, plan.source_attempt)
    if user.role != 'teacher' or plan.released_at:
        raise PermissionDenied('Only the class teacher can select practice before release.')
    template = get_object_or_404(LessonTemplate, pk=template_id, created_by=user, skill=plan.skill,
        approved_at__isnull=False, published_quest__isnull=False)
    if template.target_class_id and template.target_class_id != plan.source_attempt.class_ref_id:
        raise PermissionDenied('This practice belongs to another class.')
    current = current_templates(plan)['practice']
    if current and not current.queue_items.filter(status='rejected').exists():
        if current.generation_metadata.get('approved_source_template_id') == str(template.pk):
            return plan
        raise ValidationError('Review or reject the current practice draft before replacing it.')
    clone = LessonTemplate.objects.create(created_by=user, target_class=plan.source_attempt.class_ref,
        skill=plan.skill, remediation=plan, purpose='practice', tier='low_confidence',
        content_payload=normalized_payload(template.content_payload, plan.skill), generation_metadata={
            **template.generation_metadata, 'approved_source_template_id': str(template.pk), 'selection': 'teacher_approved_fallback'})
    queue = LessonReviewQueue.objects.create(template=clone, skill=plan.skill, tier='low_confidence')
    review_draft(user, queue.pk, 'approved')
    return plan


@transaction.atomic
def release_plan(user, plan):
    from verification_engine.publication import normalized_payload
    Class.objects.select_for_update().get(pk=plan.source_attempt.class_ref_id)
    plan = RemediationPlan.objects.select_for_update().get(pk=plan.pk)
    source_context(user, plan.source_attempt)
    if user.role != 'teacher':
        raise PermissionDenied('Only the class teacher can release remediation.')
    if plan.released_at:
        return plan
    templates = current_templates(plan)
    for purpose, template in templates.items():
        if not template or template.created_by_id != user.pk or not template.approved_at or not template.published_quest_id or not template.queue_items.filter(status='approved').exists():
            raise ValidationError('Approve both practice and follow-up drafts before release.')
        if template.skill_id != plan.skill_id or template.target_class_id != plan.source_attempt.class_ref_id:
            raise ValidationError('Remediation drafts must match the source skill and class.')
        payload = normalized_payload(template.content_payload, plan.skill)
        if plan.origin=='struggle_event':
            validate_struggle_payload(plan,payload,purpose)
        validate_followup_payload(plan, payload, purpose)
        # Published content must still match the exact reviewed content.
        from .completion import quest_snapshot
        snapshot = quest_snapshot(template.published_quest)
        if plan.origin=='struggle_event':
            expected=plan.generation_metadata.get('approved_versions',{}).get(purpose)
            from .completion import content_version
            if not expected or content_version(snapshot)!=expected: raise ValidationError('Approved adaptive content changed.')
            continue
        if len(snapshot) != len(payload['steps']) or any(row['problem__text'] != payload['problem_text'] or
                str(row['skill_id']) != str(plan.skill_id) for row in snapshot):
            raise ValidationError('The approved content changed. Request a new reviewed draft.')
        for field, step in zip(sorted(snapshot, key=lambda row: row['step_order']), payload['steps']):
            if any(field[key] != step.get(key, default) for key, default in [('instruction', ''), ('step_type', 'text_input'), ('options', [])]) or field['expected_regex'] != step['regex']:
                raise ValidationError('The published answer or instructions changed after review.')
    for purpose, template in templates.items():
        assignment = QuestAssignment.objects.create(quest=template.published_quest, class_ref=plan.source_attempt.class_ref,
            target_student=plan.source_attempt.student, mode='practice' if purpose == 'practice' else 'assessment', time_limit_seconds=900)
        setattr(plan, f'{purpose}_assignment', assignment)
        QuestProgress.objects.get_or_create(student=plan.source_attempt.student, quest=template.published_quest,
            class_ref=plan.source_attempt.class_ref)
    plan.released_by = user
    plan.released_at = timezone.now()
    from .completion import content_version, quest_snapshot
    plan.generation_metadata = {**plan.generation_metadata, 'released_content_versions': {
        purpose: content_version(quest_snapshot(template.published_quest)) for purpose, template in templates.items()}}
    plan.save(update_fields=['practice_assignment', 'followup_assignment', 'released_by', 'released_at', 'generation_metadata'])
    if plan.origin=='struggle_event':
        from sinag_core.models import StruggleEvent
        StruggleEvent.objects.filter(remediation_plan=plan).exclude(status__in=['dismissed','resolved']).update(status='released')
    return plan


@transaction.atomic
def submit_plan_drafts(user, plan, payloads):
    from verification_engine.publication import normalized_payload
    Class.objects.select_for_update().get(pk=plan.source_attempt.class_ref_id)
    plan = RemediationPlan.objects.select_for_update().get(pk=plan.pk)
    source_context(user, plan.source_attempt)
    if user.role != 'teacher' or plan.released_at:
        raise PermissionDenied('Only the class teacher can add drafts before release.')
    current = current_templates(plan)
    for purpose in ['practice', 'followup']:
        if purpose not in payloads:
            continue
        if current[purpose] and not current[purpose].queue_items.filter(status='rejected').exists():
            raise ValidationError('Edit the existing pending draft or reject it before adding a revision.')
        payload = normalized_payload(payloads[purpose], plan.skill)
        if plan.origin == 'struggle_event': validate_struggle_payload(plan,payload,purpose)
        validate_followup_payload(plan, payload, purpose)
        template = LessonTemplate.objects.create(created_by=user, target_class=plan.source_attempt.class_ref,
            skill=plan.skill, remediation=plan, purpose=purpose, tier='low_confidence', content_payload=payload,
            generation_metadata={'origin': 'teacher_authored', 'skill_id': str(plan.skill_id), 'grade': plan.skill.grade_level})
        LessonReviewQueue.objects.create(template=template, skill=plan.skill, tier='low_confidence',status='in_review' if plan.origin=='struggle_event' else 'pending')
    if not any(key in payloads for key in ['practice', 'followup']):
        raise ValidationError('Provide a practice or followup draft.')
    return plan


def assignment_plan(assignment):
    if not assignment:
        return None, None
    plan = RemediationPlan.objects.filter(Q(practice_assignment=assignment) | Q(followup_assignment=assignment)).first()
    return (plan, 'practice' if plan.practice_assignment_id == assignment.pk else 'followup') if plan else (None, None)


def bind_run(assignment, attempt):
    plan, purpose = assignment_plan(assignment)
    if not plan:
        return
    field = f'{purpose}_attempt'
    if not getattr(plan, f'{field}_id'):
        setattr(plan, field, attempt)
        plan.save(update_fields=[field])


@transaction.atomic
def prepare_struggle_generation(event):
    from sinag_core.models import StruggleEvent
    Class.objects.select_for_update().get(pk=event.class_ref_id)
    event=StruggleEvent.objects.select_for_update().get(pk=event.pk)
    if event.status in ['dismissed','resolved'] or not event.class_ref.struggle_alerts_enabled:
        raise ValidationError('Struggle event is no longer active.')
    source_context(event.class_ref.teacher,event.attempt)
    if not event.attempt.adaptive_state:raise ValidationError('Adaptive source run required.')
    plan,_=RemediationPlan.objects.get_or_create(source_attempt=event.attempt,micro_skill=event.micro_skill,
        defaults={'skill':event.skill,'origin':'struggle_event'})
    event.remediation_plan=plan;event.status='drafting';event.save(update_fields=['remediation_plan','status'])
    return plan,{'topic_name':event.skill.name,'micro_skill_name':event.micro_skill.name,'grade_level':event.skill.grade_level,
        'domain':event.skill.domain,'evidence':skill_evidence(event.attempt,event.skill_id,event.micro_skill_id)['evidence'],'avoid_problems':list(exposed_questions(plan))}


def validate_struggle_payload(plan,payload,purpose):
    problems=payload.get('problems') or [payload]
    if purpose=='practice':
        from rag_engine.utils import bounded_text
        try: bounded_text(payload.get('concept_refresher'),15000)
        except ValueError: raise ValidationError('Practice needs a reviewed concept refresher.')
        if len(problems)!=4 or any(not 2<=len(p['steps'])<=7 for p in problems):raise ValidationError('Micro-skill practice needs four problems with scaffolds and direct steps.')
    elif len(problems)!=1 or len(problems[0]['steps'])!=1 or problems[0]['steps'][0].get('hints'):
        raise ValidationError('Follow-up requires one new Medium problem and one independent step.')
    keys=[question_key(p['problem_text']) for p in problems]
    if len(set(keys))!=len(keys):raise ValidationError('Problems must be distinct.')
    if purpose=='followup':
        practice=current_templates(plan)['practice']
        avoid=exposed_questions(plan)
        if practice:avoid.update(p['problem_text'] for p in practice.content_payload.get('problems',[practice.content_payload]))
        if keys[0] in {question_key(x) for x in avoid}:raise ValidationError('Follow-up repeats exposed content.')


def store_struggle_generation(event,plan,generated):
    from verification_engine.publication import normalized_payload
    from rag_engine.utils import bounded_text, generation_metadata
    plan=RemediationPlan.objects.select_for_update().get(pk=plan.pk)
    if plan.released_at:return
    explanation=bounded_text(generated.get('explanation'),15000)
    payloads={p:normalized_payload(generated.get(p),plan.skill) for p in ['practice','followup']}
    payloads['practice']['concept_refresher']=explanation
    for purpose,payload in payloads.items():validate_struggle_payload(plan,payload,purpose)
    if question_key(payloads['followup']['problem_text']) in {question_key(p['problem_text']) for p in payloads['practice']['problems']}:
        raise ValidationError('Follow-up repeats practice.')
    existing=current_templates(plan)
    for purpose,payload in payloads.items():
        if existing[purpose]:continue  # A retry must never overwrite a teacher draft.
        template=LessonTemplate.objects.create(created_by=event.class_ref.teacher,target_class=event.class_ref,skill=plan.skill,
            remediation=plan,purpose=purpose,tier='low_confidence',content_payload=payload,generation_metadata=generation_metadata(generated,plan.skill))
        LessonReviewQueue.objects.create(template=template,skill=plan.skill,tier='low_confidence',status='in_review')
    if not existing['practice']: plan.explanation=explanation
    plan.generation_metadata={**plan.generation_metadata,**generation_metadata(generated,plan.skill),'micro_skill_id':str(plan.micro_skill_id)};plan.save()
    event.status='in_review';event.save(update_fields=['status'])


def configure_struggle_quest(template,user):
    import hashlib
    from .completion import quest_snapshot,content_version
    from .assessment_policy import review_fingerprint
    from sinag_core.models import ScaffoldedStep
    plan=RemediationPlan.objects.select_for_update().get(pk=template.remediation_id);quest=template.published_quest
    quest.content_origin='remediation';quest.delivery_mode='adaptive'
    quest.adaptive_config={'start_tier':'easy' if template.purpose=='practice' else 'medium'}
    quest.save()
    # Publication inserts problems in payload order; map by unique reviewed text.
    order={p['problem_text']:i for i,p in enumerate(template.content_payload.get('problems',[template.content_payload]))}
    for problem in quest.problems.all():
        problem.difficulty_tier='easy' if template.purpose=='practice' and order[problem.text]<2 else 'medium'
        problem.family_id=hashlib.sha256(question_key(problem.text).encode()).hexdigest();problem.save()
        steps=list(problem.steps.order_by('step_order','pk'))
        for i,step in enumerate(steps):
            step.micro_skill=plan.micro_skill;step.presentation='direct' if i==len(steps)-1 else 'scaffold';step.save()
    if template.purpose=='followup':
        for row in quest_snapshot(quest):
            meta={'purpose':'independent_assessment','support_level':'none','family_id':row['family_id'],'subskill_id':plan.micro_skill.code,'review_status':'approved','reviewed_by':str(user.pk),'reviewed_at':timezone.now().isoformat()}
            row['assessment_metadata']=meta;meta['review_fingerprint']=review_fingerprint(row)
            ScaffoldedStep.objects.filter(pk=row['id']).update(assessment_metadata=meta)
    plan.generation_metadata={**plan.generation_metadata,'approved_versions':{**plan.generation_metadata.get('approved_versions',{}),template.purpose:content_version(quest_snapshot(quest))}}
    if template.purpose == 'practice':
        plan.explanation=template.content_payload['concept_refresher']
    plan.save(update_fields=['generation_metadata','explanation'])


def resolve_struggle_followup(user,attempt,micro,independent_correct):
    from sinag_core.models import StruggleEvent
    if not independent_correct or micro.p_l<.70 or not attempt.assignment_id or attempt.state!='finalized' or not attempt.completed_at:return
    StruggleEvent.objects.filter(student=user,micro_skill_id=micro.micro_skill_id,status='released',
        remediation_plan__followup_attempt=attempt).update(status='resolved',resolved_at=timezone.now())
