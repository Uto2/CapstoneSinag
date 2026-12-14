import os
from django.db.models import Q

MASTERY_THRESHOLD = float(os.getenv('SINAG_BKT_MASTERY_THRESHOLD', '0.95'))
ASSESSMENT_PASS_SCORE = float(os.getenv('SINAG_ASSESSMENT_PASS_SCORE', '0.70'))
REMEDIATION_FAILURE_THRESHOLD = max(1, int(os.getenv('SINAG_REMEDIATION_FAILURE_THRESHOLD', '3')))
EVIDENCE_POLICY = 'independent-first-v2'
BKT_MODEL_VERSION = 'format-aware-guess-v1'

BEGINNER_MAX = float(os.getenv('SINAG_MASTERY_BEGINNER_MAX', '0.40'))
DEVELOPING_MAX = float(os.getenv('SINAG_MASTERY_DEVELOPING_MAX', '0.60'))
APPROACHING_MAX = float(os.getenv('SINAG_MASTERY_APPROACHING_MAX', '0.80'))

MASTERY_BAND_DETAILS = {
    'not_assessed': (
        'Not Assessed',
        'Complete a topic assessment to establish a baseline mastery estimate.',
    ),
    'beginner': (
        'Beginner',
        'Basic explanations, foundational concepts, and guided examples.',
    ),
    'developing': (
        'Developing',
        'Step-by-step tutorials and scaffolded exercises.',
    ),
    'approaching_mastery': (
        'Approaching Mastery',
        'Targeted practice and problem-solving exercises.',
    ),
    'near_mastery': (
        'Near Mastery',
        'Challenging and application-based exercises.',
    ),
    'mastered': (
        'Mastered',
        'No additional remediation required if topic prerequisites are satisfied.',
    ),
}


def classify_mastery_band(p_l, *, is_mastered=None):
    if p_l is None:
        band = 'not_assessed'
    else:
        mastered = bool(is_mastered) if is_mastered is not None else (p_l >= MASTERY_THRESHOLD)
        if mastered:
            band = 'mastered'
        elif p_l < BEGINNER_MAX:
            band = 'beginner'
        elif p_l < DEVELOPING_MAX:
            band = 'developing'
        elif p_l < APPROACHING_MAX:
            band = 'approaching_mastery'
        else:
            band = 'near_mastery'
    label, focus = MASTERY_BAND_DETAILS[band]
    return {
        'mastery_band': band,
        'mastery_band_label': label,
        'remediation_focus': focus,
    }


def mastery_state(record):
    if record is None:
        return {
            'p_l': None,
            'is_mastered': False,
            'mastery_status': 'not_assessed',
            'mastery_threshold': MASTERY_THRESHOLD,
            'consecutive_failures': 0,
            **classify_mastery_band(None, is_mastered=False),
        }
    mastered = record.p_l >= MASTERY_THRESHOLD and (record.model_version != 'bkt-tiered-v1' or record.is_mastered)
    return {
        'p_l': record.p_l,
        'is_mastered': mastered,
        'mastery_status': 'mastered' if mastered else 'learning',
        'mastery_threshold': MASTERY_THRESHOLD,
        'consecutive_failures': int(getattr(record, 'consecutive_failures', 0) or 0),
        **classify_mastery_band(record.p_l, is_mastered=mastered),
    }


def mastered_filter():
    return Q(p_l__gte=MASTERY_THRESHOLD) & (~Q(model_version='bkt-tiered-v1') | Q(is_mastered=True))


def weak_knowledge_components(user, skill):
    """Return KC-level (MicroSkill) BKT estimates for (user, skill), weakest first."""
    from sinag_core.models import UserMicroSkillMastery

    rows = (
        UserMicroSkillMastery.objects.filter(
            user=user,
            micro_skill__skill=skill,
            micro_skill__is_active=True,
        )
        .select_related('micro_skill')
        .order_by('p_l', '-consecutive_errors', 'micro_skill__sort_order', 'micro_skill__code')
    )
    items = []
    for row in rows:
        band = classify_mastery_band(row.p_l, is_mastered=row.p_l >= MASTERY_THRESHOLD)
        items.append({
            'micro_skill_id': str(row.micro_skill_id),
            'code': row.micro_skill.code,
            'name': row.micro_skill.name,
            'p_l': round(float(row.p_l), 4),
            'observations': int(row.observations or 0),
            'consecutive_errors': int(row.consecutive_errors or 0),
            'needs_support': bool(row.p_l < MASTERY_THRESHOLD),
            **band,
        })
    return items


def compute_attempt_assessment_score(attempt, *, prefetched_rows=None):
    """Compute first-attempt problem-level score (0.0–1.0) for a finalized attempt."""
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
        return None
    problem_outcomes = {}
    for sid, is_correct in first_by_step.items():
        pid = step_to_problem.get(sid, sid)
        problem_outcomes[pid] = problem_outcomes.get(pid, True) and is_correct
    total = len(problem_outcomes)
    if not total:
        return None
    correct = sum(1 for ok in problem_outcomes.values() if ok)
    return correct / total


def teacher_generated_quest_ids(quest_ids):
    """Return the subset of quest_ids that are teacher-generated AI quizzes (never core_pool, DepEd starter, or BKT remedial/follow-up)."""
    ids = [qid for qid in quest_ids if qid]
    if not ids:
        return set()
    from sinag_core.models import LessonTemplate
    excluded = set()
    for tpl in LessonTemplate.objects.filter(
        published_quest_id__in=ids,
        remediation__isnull=True,
    ).select_related('published_quest').only('published_quest_id', 'generation_metadata', 'published_quest__content_origin'):
        if tpl.published_quest and tpl.published_quest.content_origin in ('core_pool', 'remediation', 'question_bank'):
            continue
        meta = tpl.generation_metadata or {}
        if meta.get('mastery_followup') or meta.get('origin') == 'mastery_followup':
            continue
        excluded.add(tpl.published_quest_id)
    return excluded


def is_teacher_generated_quiz(quest):
    """Return True if a QuestLine was generated by a teacher (AI fixed/tiered quiz), NOT a DepEd starter, Core Pool, or BKT remedial/follow-up."""
    if not quest:
        return False
    if getattr(quest, 'content_origin', None) in ('core_pool', 'remediation', 'question_bank'):
        return False
    return quest.pk in teacher_generated_quest_ids([quest.pk])


def is_homework_attempt(attempt):
    """All answered quizzes (Teacher Quizzes, Remedials, DepEd Quizzes, Question Bank)
    are BKT mastery-eligible (returns False).
    """
    return False


def calibrate_non_perfect_assessment_mastery(user, attempt, *, mastery=None, mastery_loaded=False, prefetched_rows=None):
    """Ensure missing questions on a finalized assessment visibly deducts topic mastery.

    Prevents order-dependent BKT rebound (e.g., missing Q1 then getting Q2-Q5 right)
    from keeping a student at 100% Mastered after a non-perfect assessment.
    Returns (mastery, calibrated_bool).
    """
    if (
        attempt.mode != 'assessment'
        or attempt.state != 'finalized'
        or not attempt.completed_at
        or is_homework_attempt(attempt)
        or getattr(attempt, 'terminal_reason', None) in ('fast_track', 'mastered')
    ):
        return mastery, False
    from sinag_core.models import UserMastery
    from bkt_engine.utils import MAX_BKT_PROBABILITY

    skill = attempt.quest.skill
    if prefetched_rows is not None:
        eligible_rows = sorted(
            (r for r in prefetched_rows if r.user_id == user.pk and r.mastery_eligible is True),
            key=lambda r: (r.timestamp, str(r.pk)),
        )
    else:
        rows = list(attempt.interactions.filter(user=user).order_by('timestamp', 'pk'))
        eligible_rows = [r for r in rows if r.mastery_eligible is True]
    if not eligible_rows:
        return mastery, False

    step_to_problem = {
        str(row['id']): str(row.get('problem_id') or row['id'])
        for row in (attempt.content_snapshot or [])
        if isinstance(row, dict) and row.get('id')
    }
    first_by_step = {}
    for row in eligible_rows:
        sid = str(row.step_id)
        if sid not in first_by_step:
            first_by_step[sid] = row

    problem_outcomes = {}
    for sid, row in first_by_step.items():
        pid = step_to_problem.get(sid, sid)
        if pid not in problem_outcomes:
            problem_outcomes[pid] = bool(row.is_correct)
        else:
            problem_outcomes[pid] = problem_outcomes[pid] and bool(row.is_correct)

    total = len(problem_outcomes)
    correct = sum(1 for ok in problem_outcomes.values() if ok)
    if total == 0 or correct >= total:
        return mastery, False  # Perfect score (100%): no downward adjustment

    if not mastery_loaded:
        mastery = UserMastery.objects.filter(user=user, skill=skill).first()
    if mastery is None:
        return None, False

    score = correct / float(total)
    first_before = eligible_rows[0].mastery_before
    prior_p = min(
        MAX_BKT_PROBABILITY,
        float(first_before) if first_before is not None else float(mastery.p_l),
    )
    ref_p = min(MAX_BKT_PROBABILITY, max(prior_p, float(mastery.p_l)))
    weight = float(total) / (float(total) + 5.0)
    blended_cap = ((1.0 - weight) * ref_p) + (weight * score)
    max_allowed = min(MASTERY_THRESHOLD - 0.01, blended_cap)
    target_p = max(0.01, round(min(float(mastery.p_l), max_allowed), 6))

    calibrated = False
    if target_p < float(mastery.p_l) or (target_p < MASTERY_THRESHOLD and mastery.is_mastered):
        mastery.p_l = target_p
        mastery.is_mastered = target_p >= MASTERY_THRESHOLD
        mastery.save(update_fields=['p_l', 'is_mastered', 'last_updated'])
        last_row = eligible_rows[-1]
        if last_row.mastery_after != target_p:
            last_row.mastery_after = target_p
            last_row.save(update_fields=['mastery_after'])
        calibrated = True
    return mastery, calibrated


def evaluate_assessment_remediation(user, attempt, *, prefetched_rows=None):
    """Evaluate remedial trigger on a finalized assessment.

    - Teacher Quiz (`content_origin='teacher_quiz'`): triggers a 1-to-1 per-quiz 5-item remedial
      whenever score_percent < quest.passing_score_percent.
    - Remedial (`content_origin='remediation'`): snapshots post-remediation BKT mastery on the
      linked plan; no automatic remedial chain in v1.
    - Extra Practice (DepEd starters `teacher` / `question_bank`): updates BKT mastery only;
      never triggers remedials.
    """
    from sinag_core.models import UserMastery
    from .remediation import assignment_plan

    quest = attempt.quest
    skill = quest.skill
    mastery = UserMastery.objects.filter(user=user, skill=skill).first()
    mastery, calibrated = calibrate_non_perfect_assessment_mastery(
        user, attempt, mastery=mastery, mastery_loaded=True, prefetched_rows=prefetched_rows,
    )
    calibration_fields = (
        {
            'mastery_calibrated': True,
            'calibrated_p_l': mastery.p_l,
            'calibrated_is_mastered': mastery.is_mastered,
        }
        if calibrated and mastery is not None
        else {'mastery_calibrated': False}
    )

    if attempt.mode == 'assessment' and attempt.state == 'finalized' and attempt.completed_at and not is_homework_attempt(attempt) and quest.content_origin == 'teacher_quiz':
        from .quiz_remediation import trigger_quiz_failure_remediation
        res = trigger_quiz_failure_remediation(
            user, attempt, mastery=mastery, prefetched_rows=prefetched_rows,
        )
        return {**res, **calibration_fields}
    m_state = mastery_state(mastery)
    default_result = {
        'remediation_triggered': False,
        'assessment_passed': None,
        'assessment_score': None,
        'pass_threshold': ASSESSMENT_PASS_SCORE,
        'failure_threshold': REMEDIATION_FAILURE_THRESHOLD,
        'consecutive_failures': m_state['consecutive_failures'],
        'mastery_band': m_state['mastery_band'],
        'mastery_band_label': m_state['mastery_band_label'],
        'remediation_plan_id': None,
        **calibration_fields,
    }
    if attempt.mode != 'assessment' or attempt.state != 'finalized' or not attempt.completed_at or is_homework_attempt(attempt):
        return default_result

    score = compute_attempt_assessment_score(attempt, prefetched_rows=prefetched_rows)
    if score is None:
        return default_result

    auth_assignment = getattr(quest, '_authorized_assignment', None)
    assignment_obj = (
        auth_assignment
        if (auth_assignment is not None and auth_assignment.pk == attempt.assignment_id)
        else (attempt.assignment if attempt.assignment_id else None)
    )
    linked_plan, linked_purpose = assignment_plan(assignment_obj) if assignment_obj is not None else (None, None)
    if linked_plan and linked_purpose == 'practice':
        return default_result

    passed = bool(m_state['is_mastered'] or score >= ASSESSMENT_PASS_SCORE)

    if linked_plan and linked_purpose == 'followup':
        meta = dict(linked_plan.generation_metadata or {})
        meta['mastery_after_p_l'] = round(float(mastery.p_l), 4) if mastery else None
        meta['mastery_after_band'] = m_state['mastery_band']
        meta['mastery_after_band_label'] = m_state['mastery_band_label']
        meta['followup_assessment_score'] = round(float(score), 4)
        meta['followup_passed'] = passed
        linked_plan.generation_metadata = meta
        linked_plan.save(update_fields=['generation_metadata'])
        if passed and mastery and mastery.consecutive_failures != 0:
            mastery.consecutive_failures = 0
            mastery.save(update_fields=['consecutive_failures'])
        return {
            **default_result,
            'remediation_triggered': False,
            'assessment_passed': passed,
            'assessment_score': round(float(score), 4),
            'consecutive_failures': mastery.consecutive_failures if mastery else 0,
            'mastery_band': m_state['mastery_band'],
            'mastery_band_label': m_state['mastery_band_label'],
        }

    # Extra Practice (DepEd starter quizzes & Question Bank) never triggers remedials
    if passed and mastery and mastery.consecutive_failures != 0:
        mastery.consecutive_failures = 0
        mastery.save(update_fields=['consecutive_failures'])
    return {
        **default_result,
        'remediation_triggered': False,
        'assessment_passed': passed,
        'assessment_score': round(float(score), 4),
        'consecutive_failures': mastery.consecutive_failures if mastery else 0,
        'mastery_band': m_state['mastery_band'],
        'mastery_band_label': m_state['mastery_band_label'],
    }
