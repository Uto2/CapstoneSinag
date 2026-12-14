"""Per-failed-Teacher-Quiz 5-item remedial pipeline with teacher approval and dynamic mastery-aware states."""
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from sinag_core.models import (
    AIDraftJob,
    Class,
    LessonReviewQueue,
    LessonTemplate,
    MicroSkill,
    QuestAssignment,
    QuestAttempt,
    QuestProgress,
    RemediationPlan,
    ScaffoldedStep,
    UserMastery,
)
from .mastery import (
    MASTERY_THRESHOLD,
    compute_attempt_assessment_score,
    mastery_state,
    weak_knowledge_components,
)
from .question_bank import ensure_default_micro_skill

KIND = 'quiz_remediation'
REMEDIAL_ITEM_COUNT = 5


_UNSET = object()


def attempt_score_breakdown(attempt, *, prefetched_rows=None):
    """Return (score_correct, score_total, score_ratio, score_percent) for a finalized attempt."""
    valid_steps = set(str(s) for s in (attempt.step_ids or []))
    step_to_problem = {
        str(row['id']): str(row.get('problem_id') or row['id'])
        for row in (attempt.content_snapshot or [])
        if row.get('id')
    }
    first_by_step = {}
    if prefetched_rows is not None:
        rows = sorted(
            (
                r for r in prefetched_rows
                if r.user_id == attempt.student_id and r.evidence_exclusion_reason != 'revoked_content'
            ),
            key=lambda r: (r.submission_index, r.timestamp, str(r.pk)),
        )
    else:
        rows = attempt.interactions.filter(user_id=attempt.student_id).exclude(
            evidence_exclusion_reason='revoked_content'
        ).order_by('submission_index', 'timestamp', 'pk')
    for row in rows:
        sid = str(row.step_id)
        if valid_steps and sid not in valid_steps:
            continue
        if sid not in first_by_step:
            first_by_step[sid] = bool(row.is_correct)
    if not first_by_step:
        return 0, 0, None, None
    problem_outcomes = {}
    for sid, is_correct in first_by_step.items():
        pid = step_to_problem.get(sid, sid)
        problem_outcomes[pid] = problem_outcomes.get(pid, True) and is_correct
    total = len(problem_outcomes)
    if not total:
        return 0, 0, None, None
    correct = sum(1 for ok in problem_outcomes.values() if ok)
    ratio = correct / total
    return correct, total, ratio, round(ratio * 100.0, 1)


def trigger_quiz_failure_remediation(user, attempt, *, mastery=_UNSET, prefetched_rows=None):
    """Evaluate a finalized Teacher Quiz attempt against quest.passing_score_percent.

    - Passed (score_percent >= passing_score_percent): no remedial triggered.
    - Failed (score_percent < passing_score_percent): creates a 1-to-1 RemediationPlan(origin='quiz_failure')
      linked to this attempt and enqueues AIDraftJob(kind='quiz_remediation').
    """
    quest = attempt.quest
    skill = quest.skill
    passing_pct = int(getattr(quest, 'passing_score_percent', 70) or 70)
    if mastery is _UNSET:
        mastery = UserMastery.objects.filter(user=user, skill=skill).first()
    m_state = mastery_state(mastery)
    correct, total, ratio, score_percent = attempt_score_breakdown(attempt, prefetched_rows=prefetched_rows)

    base_result = {
        'remediation_triggered': False,
        'assessment_passed': None,
        'assessment_score': round(float(ratio), 4) if ratio is not None else None,
        'score_correct': correct,
        'score_total': total,
        'score_percent': score_percent,
        'passing_score_percent': passing_pct,
        'pass_threshold': round(passing_pct / 100.0, 4),
        'consecutive_failures': m_state['consecutive_failures'],
        'mastery_band': m_state['mastery_band'],
        'mastery_band_label': m_state['mastery_band_label'],
        'remediation_plan_id': None,
        'remedial_status': None,
    }
    if ratio is None or attempt.mode != 'assessment' or attempt.state != 'finalized' or not attempt.completed_at:
        return base_result

    passed = score_percent >= passing_pct
    if passed:
        if mastery and mastery.consecutive_failures != 0:
            mastery.consecutive_failures = 0
            mastery.save(update_fields=['consecutive_failures'])
        return {
            **base_result,
            'assessment_passed': True,
            'consecutive_failures': mastery.consecutive_failures if mastery else 0,
        }

    # Failed Teacher Quiz -> 1-to-1 RemediationPlan + async 5-item AI draft job
    weak_kcs = weak_knowledge_components(user, skill)
    plan_meta = {
        'trigger': 'quiz_below_passing_score',
        'remedial_reason_label': f'Failed {quest.name} ({correct}/{total}, {score_percent:.0f}% < {passing_pct}%)',
        'requested_by_student': False,
        'parent_quiz_id': str(quest.pk),
        'parent_quiz_name': quest.name,
        'score_correct': correct,
        'score_total': total,
        'score_percent': score_percent,
        'passing_score_percent': passing_pct,
        'assessment_score': round(float(ratio), 4),
        'pass_threshold': round(passing_pct / 100.0, 4),
        'mastery_before_p_l': round(float(mastery.p_l), 4) if mastery else None,
        'mastery_before_band': m_state['mastery_band'],
        'mastery_before_band_label': m_state['mastery_band_label'],
        'weak_kcs': weak_kcs,
    }
    plan, _ = RemediationPlan.objects.get_or_create(
        source_attempt=attempt,
        skill=skill,
        micro_skill=None,
        defaults={
            'origin': 'quiz_failure',
            'generation_metadata': plan_meta,
        },
    )
    job, _ = AIDraftJob.objects.get_or_create(
        source_attempt=attempt,
        kind=KIND,
        defaults={
            'requested_by': attempt.class_ref.teacher,
            'payload': {
                'remediation_plan_id': str(plan.pk),
                'skill_id': str(skill.pk),
                'class_id': str(attempt.class_ref_id),
            },
        },
    )
    display = compute_remedial_display_state(
        plan,
        student_mastery=mastery,
        weak_kcs=weak_kcs,
        job=job,
        latest_queue_status=None,
    )
    return {
        **base_result,
        'remediation_triggered': True,
        'assessment_passed': False,
        'remediation_plan_id': str(plan.pk),
        'remedial_status': display['status'],
    }


def compute_remedial_display_state(
    plan,
    *,
    student_mastery=_UNSET,
    weak_kcs=_UNSET,
    job=_UNSET,
    latest_queue_status=_UNSET,
    score_breakdown=_UNSET,
):
    """Compute server-authoritative dynamic remedial state for a quiz_failure RemediationPlan.

    Unapproved remedials NEVER expose question payloads or assignment IDs to students.
    """
    if plan is None:
        return None

    followup_attempt = plan.followup_attempt
    if followup_attempt and followup_attempt.state == 'finalized' and followup_attempt.completed_at:
        if score_breakdown is not _UNSET and score_breakdown is not None:
            correct, total, ratio, pct = score_breakdown
        else:
            correct, total, ratio, pct = attempt_score_breakdown(followup_attempt)
        return {
            'id': str(plan.pk),
            'status': 'completed',
            'item_count': REMEDIAL_ITEM_COUNT,
            'explanation_available': bool((plan.explanation or '').strip()),
            'explanation': (plan.explanation or '').strip(),
            'assignment_id': str(plan.followup_assignment_id) if plan.followup_assignment_id else None,
            'quest_id': str(plan.followup_assignment.quest_id) if plan.followup_assignment_id else None,
            'attempt_id': str(followup_attempt.pk),
            'score_correct': correct,
            'score_total': total,
            'score_percent': pct,
            'recommended_skill_name': None,
            'can_retry': False,
        }

    is_in_progress = bool(
        followup_attempt
        and followup_attempt.state in ('in_progress', 'submitted', 'awaiting_validation')
        and not followup_attempt.completed_at
    )
    is_released_active = bool(
        plan.released_at
        and plan.followup_assignment_id
        and plan.followup_assignment
        and plan.followup_assignment.is_active
    )

    if is_in_progress or is_released_active:
        student = plan.source_attempt.student
        skill = plan.skill
        if weak_kcs is _UNSET:
            weak_kcs = weak_knowledge_components(student, skill)
        unresolved_weak = [kc for kc in weak_kcs if kc.get('needs_support')]

        if is_in_progress:
            return {
                'id': str(plan.pk),
                'status': 'in_progress',
                'item_count': REMEDIAL_ITEM_COUNT,
                'explanation_available': bool((plan.explanation or '').strip()),
                'explanation': (plan.explanation or '').strip(),
                'assignment_id': str(plan.followup_assignment_id) if plan.followup_assignment_id else None,
                'quest_id': str(plan.followup_assignment.quest_id) if plan.followup_assignment_id else None,
                'attempt_id': str(followup_attempt.pk),
                'score_correct': None,
                'score_total': None,
                'score_percent': None,
                'recommended_skill_name': unresolved_weak[0]['name'] if unresolved_weak else None,
                'can_retry': False,
            }

        if student_mastery is _UNSET:
            student_mastery = UserMastery.objects.filter(user=student, skill=skill).first()
        m_state = mastery_state(student_mastery)
        if not m_state['is_mastered']:
            state_name = 'ready'
            rec_skill = unresolved_weak[0]['name'] if unresolved_weak else None
        elif unresolved_weak:
            state_name = 'recommended_practice'
            rec_skill = unresolved_weak[0]['name']
        else:
            state_name = 'optional'
            rec_skill = None
        return {
            'id': str(plan.pk),
            'status': state_name,
            'item_count': REMEDIAL_ITEM_COUNT,
            'explanation_available': bool((plan.explanation or '').strip()),
            'explanation': (plan.explanation or '').strip(),
            'assignment_id': str(plan.followup_assignment_id),
            'quest_id': str(plan.followup_assignment.quest_id),
            'attempt_id': None,
            'score_correct': None,
            'score_total': None,
            'score_percent': None,
            'recommended_skill_name': rec_skill,
            'can_retry': False,
        }

    # Not yet released — never expose quest_id, assignment_id, or question payloads!
    if latest_queue_status is _UNSET:
        tpl = plan.templates.filter(purpose='followup').order_by('-created_at', '-pk').first()
        if tpl:
            q_item = tpl.queue_items.order_by('-created_at', '-pk').first()
            latest_queue_status = q_item.status if q_item else None
        else:
            latest_queue_status = None
    if job is _UNSET:
        job = AIDraftJob.objects.filter(source_attempt_id=plan.source_attempt_id, kind=KIND).first()

    if latest_queue_status in ('pending', 'in_review'):
        status_name = 'awaiting_teacher'
        can_retry = False
    elif job and job.status == 'failed':
        status_name = 'generation_failed'
        can_retry = True
    elif job and job.status == 'running':
        status_name = 'preparing'
        can_retry = False
    else:
        status_name = 'awaiting_teacher'
        can_retry = False

    return {
        'id': str(plan.pk),
        'status': status_name,
        'item_count': REMEDIAL_ITEM_COUNT,
        'explanation_available': False,
        'assignment_id': None,
        'quest_id': None,
        'attempt_id': None,
        'score_correct': None,
        'score_total': None,
        'score_percent': None,
        'recommended_skill_name': None,
        'can_retry': can_retry,
    }


def _missed_micro_skills(attempt):
    missed_ids = list(
        attempt.interactions.filter(user_id=attempt.student_id, is_correct=False, micro_skill__isnull=False)
        .values_list('micro_skill_id', flat=True)
        .distinct()
    )
    if missed_ids:
        return list(MicroSkill.objects.filter(pk__in=missed_ids, is_active=True).order_by('sort_order', 'code'))
    # Check steps missed on first response
    step_ids = list(
        attempt.interactions.filter(user_id=attempt.student_id, is_correct=False)
        .values_list('step_id', flat=True)
        .distinct()
    )
    if step_ids:
        ms_ids = list(
            ScaffoldedStep.objects.filter(pk__in=step_ids, micro_skill__isnull=False)
            .values_list('micro_skill_id', flat=True)
            .distinct()
        )
        if ms_ids:
            return list(MicroSkill.objects.filter(pk__in=ms_ids, is_active=True).order_by('sort_order', 'code'))
    return [ensure_default_micro_skill(attempt.quest.skill)]


def generate(job):
    """Run AI generation OUTSIDE database locks for a quiz_remediation job."""
    from rag_engine.utils import generate_quiz_item, generate_remedial_lesson, generation_metadata
    from verification_engine.publication import normalized_payload
    from .remediation import exposed_questions, payload_problem_texts, question_key, skill_evidence

    attempt = QuestAttempt.objects.select_related('quest__skill', 'class_ref__teacher', 'student').get(pk=job.source_attempt_id)
    skill = attempt.quest.skill
    plan = RemediationPlan.objects.filter(source_attempt=attempt, skill=skill, micro_skill__isnull=True).first()
    if not plan or plan.released_at:
        return None

    student = attempt.student
    mastery = UserMastery.objects.filter(user=student, skill=skill).first()
    m_state = mastery_state(mastery)
    weak_kcs = weak_knowledge_components(student, skill)
    missed_ms = _missed_micro_skills(attempt)
    weak_names = [ms.name for ms in missed_ms][:3] or [kc['name'] for kc in weak_kcs if kc.get('needs_support')][:3]
    weak_kc_note = (
        f"Target these missed micro-skills: {', '.join(weak_names)}."
        if weak_names
        else f"Target foundational understanding of {skill.name}."
    )
    band_note = f"Student mastery band: {m_state['mastery_band_label']}."
    evidence = skill_evidence(attempt, skill.pk)['evidence']

    avoid = list(exposed_questions(plan))
    for rejected_tpl in plan.templates.filter(queue_items__status='rejected').distinct():
        avoid.extend(payload_problem_texts(rejected_tpl.content_payload))
    avoid = list(dict.fromkeys(text for text in avoid if text))

    focus = (
        f"Generate exactly {REMEDIAL_ITEM_COUNT} fresh, unseen multiple-choice remedial questions for {skill.name}. "
        f"{weak_kc_note} {band_note} "
        "Every question must be completely new (never repeating prior quiz problems) and address the mistakes shown."
    )
    difficulty = 'easy' if m_state['mastery_band'] in ('not_assessed', 'beginner') else 'average'

    raw_quiz = generate_quiz_item(
        skill.name,
        grade_level=skill.grade_level,
        domain=skill.domain,
        deped_code=skill.deped_code or '',
        purpose='followup',
        question_count=REMEDIAL_ITEM_COUNT,
        question_format='multiple_choice',
        difficulty=difficulty,
        focus_context=focus,
        avoid_problems=avoid,
        evidence=evidence,
    )
    payload = normalized_payload(raw_quiz, skill)
    problems = payload.get('problems') or [payload]
    if len(problems) != REMEDIAL_ITEM_COUNT:
        raise ValidationError(f'Quiz remedial must contain exactly {REMEDIAL_ITEM_COUNT} questions (got {len(problems)}).')

    avoid_keys = {question_key(text) for text in avoid if text}
    new_keys = [question_key(p['problem_text']) for p in problems]
    if len(set(new_keys)) != len(new_keys) or any(k in avoid_keys for k in new_keys):
        raise ValidationError('Generated remedial repeated an exposed or duplicate question.')

    # Tag each generated problem's step with the missed micro-skills (round-robin across missed skills)
    for idx, prob in enumerate(problems):
        ms = missed_ms[idx % len(missed_ms)]
        for step in prob.get('steps') or []:
            step['micro_skill_id'] = str(ms.pk)
            step['micro_skill_code'] = ms.code
    payload['problems'] = problems

    explanation = ''
    try:
        explanation_evidence = f"{weak_kc_note}\n{band_note}\n{evidence}".strip()
        explanation = str(
            generate_remedial_lesson(
                skill.name,
                explanation_evidence,
                grade_level=skill.grade_level,
                domain=skill.domain,
            )
            or ''
        ).strip()
    except Exception as err:
        from admin_engine.subscriptions import SubscriptionLimitError
        if isinstance(err, SubscriptionLimitError):
            raise
        explanation = f"Review the key steps for **{skill.name}** before answering the {REMEDIAL_ITEM_COUNT} practice questions below."

    payload['explanation'] = explanation
    return {
        'payload': payload,
        'explanation': explanation,
        'metadata': {
            **generation_metadata(raw_quiz, skill),
            'origin': 'quiz_failure',
            'source_attempt_id': str(attempt.pk),
            'remediation_plan_id': str(plan.pk),
            'parent_quiz_name': attempt.quest.name,
            'missed_micro_skill_ids': [str(ms.pk) for ms in missed_ms],
        },
    }


def store(job, generated, token):
    """Persist generated 5-item remedial draft + review queue entry inside an atomic lease-checked transaction."""
    from .remediation import validate_followup_payload

    with transaction.atomic():
        attempt = QuestAttempt.objects.select_related('quest__skill', 'class_ref__teacher', 'student').get(pk=job.source_attempt_id)
        Class.objects.select_for_update().get(pk=attempt.class_ref_id)
        current = AIDraftJob.objects.select_for_update().get(pk=job.pk)
        if current.status != 'running' or current.locked_until != token or token <= timezone.now():
            return
        plan = RemediationPlan.objects.select_for_update().filter(
            source_attempt=attempt, skill=attempt.quest.skill, micro_skill__isnull=True
        ).first()
        if not plan or plan.released_at or generated is None:
            current.status = 'cancelled'
            current.locked_until = None
            current.save(update_fields=['status', 'locked_until'])
            return

        payload = generated['payload']
        validate_followup_payload(plan, payload, 'followup')

        existing_pending = plan.templates.filter(
            purpose='followup', queue_items__status__in=['pending', 'in_review']
        ).first()
        if existing_pending:
            queue = existing_pending.queue_items.order_by('-created_at').first()
            template = existing_pending
        else:
            template = LessonTemplate.objects.create(
                created_by=attempt.class_ref.teacher,
                target_class=attempt.class_ref,
                skill=attempt.quest.skill,
                remediation=plan,
                purpose='followup',
                tier='low_confidence',
                content_payload=payload,
                generation_metadata=generated['metadata'],
            )
            queue = LessonReviewQueue.objects.create(
                template=template,
                skill=attempt.quest.skill,
                tier='low_confidence',
                status='pending',
            )

        if generated.get('explanation') and not (plan.explanation or '').strip():
            plan.explanation = generated['explanation']
            plan.save(update_fields=['explanation'])

        current.status = 'succeeded'
        current.locked_until = None
        current.last_error = ''
        current.payload = {
            **(current.payload if isinstance(current.payload, dict) else {}),
            'remediation_plan_id': str(plan.pk),
            'template_id': str(template.pk),
            'queue_id': str(queue.pk),
        }
        current.save(update_fields=['status', 'locked_until', 'last_error', 'payload'])


def generate_sync_for_plan(user, plan):
    """Synchronously generate and store a 5-item quiz_failure remedial on teacher request."""
    from types import SimpleNamespace
    from admin_engine.subscriptions import assert_subscription_writable
    from .remediation import source_context, validate_followup_payload

    source_context(user, plan.source_attempt)
    if user.role != 'teacher':
        raise PermissionDenied('Only the class teacher can generate remedial drafts.')
    assert_subscription_writable(getattr(user, 'school', None))
    if plan.origin != 'quiz_failure':
        raise ValidationError('This generator only supports quiz failure remedials.')
    if plan.released_at:
        return plan

    existing_pending = plan.templates.filter(
        purpose='followup', queue_items__status__in=['pending', 'in_review']
    ).first()
    if existing_pending:
        return plan

    # Run AI generation OUTSIDE any database transaction/lock.
    generated = generate(SimpleNamespace(source_attempt_id=plan.source_attempt_id))
    if generated is None:
        return plan

    with transaction.atomic():
        attempt = QuestAttempt.objects.select_related('quest__skill', 'class_ref__teacher', 'student').get(
            pk=plan.source_attempt_id
        )
        Class.objects.select_for_update().get(pk=attempt.class_ref_id)
        plan = RemediationPlan.objects.select_for_update().get(pk=plan.pk)
        if plan.released_at:
            return plan

        existing_pending = plan.templates.filter(
            purpose='followup', queue_items__status__in=['pending', 'in_review']
        ).first()
        if existing_pending:
            template = existing_pending
            queue = existing_pending.queue_items.order_by('-created_at').first()
        else:
            payload = generated['payload']
            validate_followup_payload(plan, payload, 'followup')
            template = LessonTemplate.objects.create(
                created_by=user,
                target_class=attempt.class_ref,
                skill=attempt.quest.skill,
                remediation=plan,
                purpose='followup',
                tier='low_confidence',
                content_payload=payload,
                generation_metadata=generated['metadata'],
            )
            queue = LessonReviewQueue.objects.create(
                template=template,
                skill=attempt.quest.skill,
                tier='low_confidence',
                status='pending',
            )

        if generated.get('explanation') and not (plan.explanation or '').strip():
            plan.explanation = generated['explanation']
            plan.save(update_fields=['explanation'])

        job, _ = AIDraftJob.objects.select_for_update().get_or_create(
            source_attempt=attempt,
            kind=KIND,
            defaults={
                'requested_by': user,
                'status': 'succeeded',
                'payload': {},
            },
        )
        job.status = 'succeeded'
        job.locked_until = None
        job.last_error = ''
        job.payload = {
            **(job.payload if isinstance(job.payload, dict) else {}),
            'remediation_plan_id': str(plan.pk),
            'template_id': str(template.pk),
            'queue_id': str(queue.pk) if queue else None,
        }
        job.save(update_fields=['status', 'locked_until', 'last_error', 'payload'])

    return plan


@transaction.atomic
def release_quiz_failure_plan(user, plan, template):
    """Publish & release a teacher-approved 5-item remedial (single-stage, no practice_assignment)."""
    from admin_engine.subscriptions import assert_subscription_writable
    from .completion import content_version, quest_snapshot

    if user.role == 'teacher':
        assert_subscription_writable(getattr(user, 'school', None))

    plan = RemediationPlan.objects.select_for_update().get(pk=plan.pk)
    if plan.released_at and plan.followup_assignment_id:
        return plan
    quest = template.published_quest
    if not quest:
        raise ValidationError('Remedial quest must be published before release.')

    # Ensure content_origin='remediation' and every step has a micro_skill for BKT tracking
    if quest.content_origin != 'remediation' or quest.quiz_status != 'published':
        quest.content_origin = 'remediation'
        quest.quiz_status = 'published'
        quest.due_date = None
        quest.save(update_fields=['content_origin', 'quiz_status', 'due_date'])

    # Map micro-skills from payload onto published steps, falling back to default micro-skill
    default_ms = ensure_default_micro_skill(plan.skill)
    ms_by_id = {str(m.pk): m for m in MicroSkill.objects.filter(skill=plan.skill, is_active=True)}
    ms_by_code = {m.code: m for m in ms_by_id.values()}
    payload_problems = (template.content_payload or {}).get('problems') or [template.content_payload or {}]
    problems = list(quest.problems.prefetch_related('steps').order_by('pk'))
    for idx, prob in enumerate(problems):
        p_data = payload_problems[idx] if idx < len(payload_problems) else {}
        p_steps = p_data.get('steps') or []
        for s_idx, step in enumerate(prob.steps.order_by('step_order', 'pk')):
            s_data = p_steps[s_idx] if s_idx < len(p_steps) else {}
            ms = (
                ms_by_id.get(str(s_data.get('micro_skill_id') or ''))
                or ms_by_code.get(str(s_data.get('micro_skill_code') or ''))
                or step.micro_skill
                or default_ms
            )
            if step.micro_skill_id != ms.pk:
                step.micro_skill = ms
                step.save(update_fields=['micro_skill'])

    # Sync any teacher-edited explanation from content_payload
    edited_explanation = str((template.content_payload or {}).get('explanation') or (template.content_payload or {}).get('concept_refresher') or '').strip()
    if edited_explanation:
        plan.explanation = edited_explanation

    assignment, _ = QuestAssignment.objects.get_or_create(
        quest=quest,
        class_ref=plan.source_attempt.class_ref,
        target_student=plan.source_attempt.student,
        defaults={
            'mode': 'assessment',
            'due_date': None,
            'is_active': True,
            'time_limit_seconds': 900,
        },
    )
    QuestProgress.objects.get_or_create(
        student=plan.source_attempt.student,
        quest=quest,
        class_ref=plan.source_attempt.class_ref,
        defaults={'status': 'pending'},
    )
    plan.practice_assignment = None
    plan.followup_assignment = assignment
    plan.released_by = user
    plan.released_at = timezone.now()
    plan.generation_metadata = {
        **(plan.generation_metadata or {}),
        'released_content_versions': {
            'followup': content_version(quest_snapshot(quest)),
        },
    }
    plan.save(update_fields=[
        'explanation',
        'practice_assignment',
        'followup_assignment',
        'released_by',
        'released_at',
        'generation_metadata',
    ])
    return plan


@transaction.atomic
def retry_failed_generation(user, plan):
    """Reset a failed quiz_remediation AIDraftJob to queued without creating duplicate RemediationPlans."""
    plan = RemediationPlan.objects.select_for_update().select_related(
        'source_attempt__student', 'source_attempt__class_ref__teacher', 'skill'
    ).get(pk=plan.pk)
    if user.role == 'student':
        if plan.source_attempt.student_id != user.pk:
            raise PermissionDenied('This remedial belongs to another student.')
    elif user.role == 'teacher':
        if plan.source_attempt.class_ref.teacher_id != user.pk:
            raise PermissionDenied('This remedial belongs to another teacher’s class.')
    else:
        raise PermissionDenied('Only the student or their class teacher can retry remedial generation.')

    if plan.origin != 'quiz_failure':
        raise ValidationError('Retry generation is only supported for quiz failure remedials.')
    if plan.released_at:
        raise ValidationError('This remedial has already been approved and released.')

    job = AIDraftJob.objects.select_for_update().filter(
        source_attempt=plan.source_attempt, kind=KIND
    ).first()
    if not job:
        job = AIDraftJob.objects.create(
            source_attempt=plan.source_attempt,
            kind=KIND,
            requested_by=plan.source_attempt.class_ref.teacher,
            status='queued',
            attempts=0,
            run_after=timezone.now(),
            payload={
                'remediation_plan_id': str(plan.pk),
                'skill_id': str(plan.skill_id),
                'class_id': str(plan.source_attempt.class_ref_id),
            },
        )
        return plan, job

    if job.status != 'failed':
        raise ValidationError('Remedial generation is already in progress or completed.')

    job.status = 'queued'
    job.attempts = 0
    job.run_after = timezone.now()
    job.locked_until = None
    job.last_error = ''
    job.save(update_fields=['status', 'attempts', 'run_after', 'locked_until', 'last_error'])
    return plan, job


def requeue_rejected_quiz_remediation(template):
    """When a teacher rejects a quiz_failure remedial draft, requeue the job to generate fresh unseen questions."""
    if not template.remediation_id or template.remediation.origin != 'quiz_failure':
        return
    job = AIDraftJob.objects.select_for_update().filter(
        source_attempt_id=template.remediation.source_attempt_id,
        kind=KIND,
    ).first()
    if not job:
        return
    job.status = 'queued'
    job.attempts = 0
    job.run_after = timezone.now()
    job.locked_until = None
    job.last_error = ''
    if isinstance(job.payload, dict):
        job.payload = {k: v for k, v in job.payload.items() if k not in ('queue_id', 'template_id')}
    job.save(update_fields=['status', 'attempts', 'run_after', 'locked_until', 'last_error', 'payload'])
