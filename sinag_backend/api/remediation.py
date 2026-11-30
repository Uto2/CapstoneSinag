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


def remedial_reason_info(plan):
    """Return human-readable trigger metadata for teacher and student surfaces."""
    meta = plan.generation_metadata if isinstance(plan.generation_metadata, dict) else {}
    if meta.get('remedial_reason_label'):
        label = str(meta['remedial_reason_label'])
    elif plan.origin == 'struggle_event':
        label = 'Remedial required — micro-skill struggle'
    elif meta.get('trigger') in ('three_consecutive_failures', 'assessment_below_pass_score'):
        threshold = meta.get('failure_threshold') or 3
        label = (
            f'Remedial required — {threshold} consecutive failures'
            if int(threshold) > 1
            else 'Remedial required — assessment below passing score'
        )
    else:
        label = 'Remedial required'
    return {
        'requested_by_student': False,
        'remedial_reason_label': label,
        'trigger': meta.get('trigger') or plan.origin,
    }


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
    existing_active = (
        RemediationPlan.objects.filter(
            source_attempt__student=attempt.student,
            skill_id=skill_id,
            micro_skill=None,
        )
        .exclude(origin='quiz_failure')
        .filter(Q(followup_attempt__isnull=True) | Q(followup_attempt__completed_at__isnull=True))
        .order_by('-created_at')
        .first()
    )
    if existing_active:
        return existing_active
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


def payload_problem_texts(payload):
    if not isinstance(payload, dict):
        return []
    problems = payload.get('problems')
    if isinstance(problems, list) and problems:
        return [str(p.get('problem_text') or '').strip() for p in problems if isinstance(p, dict) and p.get('problem_text')]
    text = str(payload.get('problem_text') or '').strip()
    return [text] if text else []


def validate_followup_payload(plan, payload, purpose):
    if purpose != 'followup':
        return
    avoided = set(exposed_questions(plan))
    practice = current_templates(plan)['practice']
    if practice:
        avoided.update(payload_problem_texts(practice.content_payload))
    avoided_keys = {question_key(text) for text in avoided if text}
    followup_texts = payload_problem_texts(payload)
    followup_keys = [question_key(text) for text in followup_texts]
    if len(set(followup_keys)) != len(followup_keys):
        raise ValidationError('Follow-up problems must all be distinct.')
    if any(key in avoided_keys for key in followup_keys):
        raise ValidationError('Follow-up must use new questions, not previously exposed or practice problems.')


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
    reason = remedial_reason_info(plan)
    weak_kcs = weak_knowledge_components(plan.source_attempt.student, plan.skill)
    quiz_remedial_display = None
    if plan.origin == 'quiz_failure':
        from .quiz_remediation import compute_remedial_display_state
        quiz_remedial_display = compute_remedial_display_state(
            plan, student_mastery=student_mastery, weak_kcs=weak_kcs,
        )
    hide_unreleased = (user.role != 'teacher' and not plan.released_at and plan.origin in ('struggle_event', 'quiz_failure'))
    data = {'origin':plan.origin,'micro_skill_name':plan.micro_skill.name if plan.micro_skill_id else None,'micro_skill_id':str(plan.micro_skill_id) if plan.micro_skill_id else None, 'id': str(plan.pk), 'source_attempt_id': str(plan.source_attempt_id),
        'class_id': str(plan.source_attempt.class_ref_id),
        'class_name': plan.source_attempt.class_ref.name,
        'grade_level': plan.source_attempt.class_ref.grade_level,
        'student_id': str(plan.source_attempt.student_id),
        'student_lrn': plan.source_attempt.student.student_id_number or '',
        'student_username': plan.source_attempt.student.username,
        'student_name': plan.source_attempt.student.get_full_name() or plan.source_attempt.student.username,
        'parent_quiz_id': str(plan.source_attempt.quest_id),
        'parent_quiz_name': meta.get('parent_quiz_name') or plan.source_attempt.quest.name,
        'score_correct': meta.get('score_correct'),
        'score_total': meta.get('score_total'),
        'score_percent': meta.get('score_percent'),
        'passing_score_percent': meta.get('passing_score_percent'),
        'remedial_display': quiz_remedial_display,
        'created_at': plan.created_at.isoformat() if plan.created_at else None,
        'skill_id': str(plan.skill_id), 'skill_name': plan.skill.name, 'explanation': '' if hide_unreleased else plan.explanation,
        'generation_metadata': plan.generation_metadata if user.role == 'teacher' or plan.released_at else {}, 'released_at': plan.released_at,
        'requested_by_student': reason['requested_by_student'],
        'remedial_reason_label': reason['remedial_reason_label'],
        'remedial_trigger': reason['trigger'],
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
            quiz_remedial_display['status'] if quiz_remedial_display else
            'followup_complete' if followup and followup.completed_at else
            'followup_ready' if (practice and practice.completed_at) or (plan.released_at and not plan.practice_assignment_id and plan.followup_assignment_id) else
            'practice_ready' if plan.released_at else
            'awaiting_teacher'
        ),
        'practice': None if hide_unreleased else assignment_data(plan.practice_assignment),
        'followup': None if hide_unreleased else assignment_data(plan.followup_assignment),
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
    from rag_engine.utils import generate_quiz_item, generate_remedial_lesson, generation_metadata
    from verification_engine.publication import normalized_payload
    from sinag_core.models import UserMastery
    from .mastery import mastery_state, weak_knowledge_components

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

    student = plan.source_attempt.student
    mastery = UserMastery.objects.filter(user=student, skill=plan.skill).first()
    m_state = mastery_state(mastery)
    band = m_state['mastery_band']
    weak_kcs = weak_knowledge_components(student, plan.skill)
    weak_names = [kc['name'] for kc in weak_kcs if kc.get('needs_support')][:3]

    # Collect recorded mistake evidence from the source attempt and recent failed attempts on this topic.
    evidence_parts = [skill_evidence(plan.source_attempt, plan.skill_id, plan.micro_skill_id)['evidence']]
    recent_attempts = (
        QuestAttempt.objects.filter(
            student=student,
            class_ref=plan.source_attempt.class_ref,
            quest__skill=plan.skill,
            mode='assessment',
            state='finalized',
            completed_at__isnull=False,
        )
        .exclude(pk=plan.source_attempt_id)
        .order_by('-completed_at')[:2]
    )
    for past in recent_attempts:
        ev = skill_evidence(past, plan.skill_id, plan.micro_skill_id)['evidence']
        if ev:
            evidence_parts.append(ev)
    combined_evidence = '\n---\n'.join(part for part in evidence_parts if part)[:2500]

    weak_kc_note = (
        f"Weakest micro-skills to target: {', '.join(weak_names)}."
        if weak_names
        else f"Target foundational understanding of {plan.skill.name}."
    )
    band_note = f"Student mastery band: {m_state['mastery_band_label']} ({m_state['remediation_focus']})."

    # Standardized 5-question multiple-choice remedial configuration (never random length):
    # 1. Targeted mini-explanation (saved on plan.explanation)
    # 2. Remedial Check & Follow-Up: exactly 5 unseen multiple-choice questions each
    is_foundational = band in ('not_assessed', 'beginner', 'developing')
    practice_difficulty = 'easy' if is_foundational else 'average'
    followup_difficulty = 'easy' if band in ('not_assessed', 'beginner') else 'average'
    remedial_count = 5

    avoid = list(exposed_questions(plan))
    for existing_tpl in existing.values():
        if existing_tpl:
            avoid.extend(payload_problem_texts(existing_tpl.content_payload))
    # Also avoid any previously rejected remedial drafts on this plan so Regenerate yields fresh questions.
    for rejected_tpl in plan.templates.filter(queue_items__status='rejected').distinct():
        avoid.extend(payload_problem_texts(rejected_tpl.content_payload))
    avoid = list(dict.fromkeys(text for text in avoid if text))

    generated = {}
    for purpose in missing:
        if purpose == 'practice':
            focus = (
                f"Generate exactly {remedial_count} clear, unseen multiple-choice remedial questions. {weak_kc_note} {band_note} "
                "Use clear numbers and helpful step-by-step hints so the student builds confidence."
            )
            raw = generate_quiz_item(
                plan.skill.name,
                grade_level=plan.skill.grade_level,
                domain=plan.skill.domain,
                deped_code=plan.skill.deped_code or '',
                purpose='practice',
                question_count=remedial_count,
                question_format='multiple_choice',
                difficulty=practice_difficulty,
                focus_context=focus,
                avoid_problems=avoid,
                evidence=combined_evidence,
            )
        else:
            focus = (
                f"Generate exactly {remedial_count} fresh, unseen independent multiple-choice remedial assessment questions. {weak_kc_note} {band_note} "
                "Every question must be completely new (never repeating prior quiz problems) and test the targeted skill cleanly."
            )
            raw = generate_quiz_item(
                plan.skill.name,
                grade_level=plan.skill.grade_level,
                domain=plan.skill.domain,
                deped_code=plan.skill.deped_code or '',
                purpose='followup',
                question_count=remedial_count,
                question_format='multiple_choice',
                difficulty=followup_difficulty,
                focus_context=focus,
                avoid_problems=avoid,
                evidence=combined_evidence,
            )
        payload = normalized_payload(raw, plan.skill)
        probs = payload.get('problems') or [payload]
        if len(probs) != remedial_count:
            raise ValidationError(f'Remedial draft must contain exactly {remedial_count} questions (got {len(probs)}).')
        new_texts = payload_problem_texts(payload)
        avoid_keys = {question_key(text) for text in avoid if text}
        if purpose == 'followup' and any(question_key(text) in avoid_keys for text in new_texts):
            raise ValidationError('Generated follow-up repeated an exposed question. No drafts were saved; retry or use teacher-authored content.')
        generated[purpose] = (payload, generation_metadata(raw, plan.skill))
        avoid.extend(new_texts)

    # Part 1: Auto-draft the short targeted mini-explanation if not already written.
    generated_explanation = None
    if not (plan.explanation or '').strip():
        try:
            explanation_evidence = f"{weak_kc_note}\n{band_note}\n{combined_evidence}".strip()
            generated_explanation = generate_remedial_lesson(
                plan.skill.name,
                explanation_evidence,
                grade_level=plan.skill.grade_level,
                domain=plan.skill.domain,
            )
        except Exception:
            generated_explanation = None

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
        if generated_explanation and not (plan.explanation or '').strip():
            plan.explanation = str(generated_explanation).strip()
            plan.save(update_fields=['explanation'])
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
    if plan.origin == 'quiz_failure':
        followup_tpl = templates.get('followup')
        if not followup_tpl or followup_tpl.created_by_id != user.pk or not followup_tpl.approved_at or not followup_tpl.published_quest_id or not followup_tpl.queue_items.filter(status='approved').exists():
            raise ValidationError('Approve the 5-item remedial draft before release.')
        from .quiz_remediation import release_quiz_failure_plan
        return release_quiz_failure_plan(user, plan, followup_tpl)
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
        expected_problems = payload.get('problems') or [payload]
        expected_steps = [
            (
                prob['problem_text'],
                idx + 1,
                step.get('instruction', ''),
                step.get('step_type', 'text_input'),
                step.get('options', []),
                step['regex'],
            )
            for prob in expected_problems
            for idx, step in enumerate(prob['steps'])
        ]
        if len(snapshot) != len(expected_steps) or any(str(row['skill_id']) != str(plan.skill_id) for row in snapshot):
            raise ValidationError('The approved content changed. Request a new reviewed draft.')
        actual_steps = sorted(
            [
                (
                    row['problem__text'],
                    row['step_order'],
                    row.get('instruction', ''),
                    row.get('step_type', 'text_input'),
                    row.get('options', []),
                    row['expected_regex'],
                )
                for row in snapshot
            ]
        )
        if actual_steps != sorted(expected_steps):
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
