"""Shared participation/submission completion. Completion is not skill mastery."""
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from datetime import timedelta
import hashlib
import json
from rest_framework.exceptions import PermissionDenied, ValidationError
from sinag_core.models import (
    SinagUser, Class, QuestAttempt, QuestProgress, ScaffoldedStep, Enrollment,
    LessonItemProgress, ModuleCompletion, Achievement, UserAchievement, QuestAssignment,
)
from .access import require_item_access, require_quest_access
from .rewards import post_reward


def quest_snapshot(quest, *, include_review_order=True):
    fields = [
        'id', 'problem_id', 'problem__text', 'problem__explanation', 'problem__diagram_type', 'problem__diagram_data',
        'problem__diagram_alt_text', 'skill_id', 'step_order', 'instruction', 'step_type', 'options', 'expected_regex',
        'expected_display', 'xp_reward', 'assessment_metadata', 'answer_spec', 'problem__visual_widget_config',
    ]
    is_adaptive = quest.delivery_mode == 'adaptive'
    if is_adaptive:
        fields.extend([
            'presentation', 'micro_skill_id', 'micro_skill__is_active',
            'micro_skill__skill_id', 'problem__difficulty_tier', 'problem__family_id',
        ])
    rows = list(ScaffoldedStep.objects.filter(problem__quest=quest).order_by('pk').values(*fields))
    for row in rows:
        if is_adaptive:
            ms_id = row.pop('micro_skill_id')
            row['micro_skill_id'] = str(ms_id) if ms_id else None
            row['micro_active'] = row.pop('micro_skill__is_active')
            row['micro_parent_id'] = str(row.pop('micro_skill__skill_id'))
            row['difficulty_tier'] = row.pop('problem__difficulty_tier')
            row['family_id'] = row.pop('problem__family_id')
        if not row.get('problem__explanation'):
            row.pop('problem__explanation', None)
        config = row.pop('problem__visual_widget_config')
        if row['step_type'] == 'widget' and not config:
            raise ValidationError('Widget steps require a validated visual configuration.')
        if config:
            from .widget_schema import validate_widget, validate_answer_spec
            row['widget_config'] = validate_widget(config)
            if row['step_type'] == 'widget':
                validate_answer_spec(row['answer_spec'], config)
        if not row['answer_spec']:
            row.pop('answer_spec')
        # Empty metadata is omitted so existing content hashes and runs stay valid.
        if not row['assessment_metadata']:
            row.pop('assessment_metadata')
    if include_review_order:
        # Match the nested quest payload's problem order and each problem's steps.
        # Retain UUID array order for compatibility with saved content versions.
        problems = {pk: index for index, pk in enumerate(quest.problems.values_list('pk', flat=True))}
        quest._snapshot_problem_count = len(problems)
        for index, row in enumerate(sorted(rows, key=lambda row: (problems[row['problem_id']], row['step_order'], str(row['id'])))):
            row['review_order'] = index
    return rows


def bulk_quest_snapshots(quests):
    """Batched equivalent of quest_snapshot() across many quests (2-3 SQL queries total)."""
    from sinag_core.models import Problem

    unique = {}
    for quest in quests:
        if quest is not None and quest.pk not in unique:
            unique[quest.pk] = quest
    if not unique:
        return {}
    quest_ids = list(unique.keys())
    raw_rows = list(ScaffoldedStep.objects.filter(problem__quest_id__in=quest_ids).order_by('pk').values(
        'id', 'problem_id', 'problem__quest_id', 'problem__text', 'problem__explanation', 'problem__diagram_type', 'problem__diagram_data',
        'problem__diagram_alt_text', 'skill_id', 'step_order', 'instruction', 'step_type', 'options', 'expected_regex',
        'expected_display', 'xp_reward', 'assessment_metadata', 'answer_spec', 'problem__visual_widget_config',
    ))
    adaptive_ids = [qid for qid, q in unique.items() if q.delivery_mode == 'adaptive']
    adaptive_extra = {}
    if adaptive_ids:
        adaptive_extra = {
            str(r['id']): r
            for r in ScaffoldedStep.objects.filter(problem__quest_id__in=adaptive_ids).values(
                'id', 'presentation', 'micro_skill_id', 'micro_skill__is_active',
                'micro_skill__skill_id', 'problem__difficulty_tier', 'problem__family_id',
            )
        }
    problem_orders = {qid: {} for qid in quest_ids}
    for qid, pid in Problem.objects.filter(quest_id__in=quest_ids).values_list('quest_id', 'pk'):
        order_map = problem_orders[qid]
        order_map[pid] = len(order_map)

    grouped = {qid: [] for qid in quest_ids}
    for row in raw_rows:
        qid = row.pop('problem__quest_id')
        if unique[qid].delivery_mode == 'adaptive':
            r = adaptive_extra[str(row['id'])]
            row.update(
                presentation=r['presentation'],
                micro_skill_id=str(r['micro_skill_id']) if r['micro_skill_id'] else None,
                micro_active=r['micro_skill__is_active'],
                micro_parent_id=str(r['micro_skill__skill_id']),
                difficulty_tier=r['problem__difficulty_tier'],
                family_id=r['problem__family_id'],
            )
        if not row.get('problem__explanation'):
            row.pop('problem__explanation', None)
        config = row.pop('problem__visual_widget_config')
        if row['step_type'] == 'widget' and not config:
            raise ValidationError('Widget steps require a validated visual configuration.')
        if config:
            from .widget_schema import validate_widget, validate_answer_spec
            row['widget_config'] = validate_widget(config)
            if row['step_type'] == 'widget':
                validate_answer_spec(row['answer_spec'], config)
        if not row['answer_spec']:
            row.pop('answer_spec')
        if not row['assessment_metadata']:
            row.pop('assessment_metadata')
        grouped[qid].append(row)

    for qid, rows in grouped.items():
        p_order = problem_orders[qid]
        for index, row in enumerate(sorted(rows, key=lambda r: (p_order[r['problem_id']], r['step_order'], str(r['id'])))):
            row['review_order'] = index
    return grouped


def content_version(snapshot):
    # Presentation metadata must not invalidate pre-existing unfinished runs.
    content = [{key: value for key, value in row.items() if key != 'review_order'} for row in snapshot]
    return hashlib.sha256(json.dumps(content, sort_keys=True, default=str).encode()).hexdigest()


def attempt_problems(attempt):
    """Return the frozen run content without grading keys or expected answers."""
    ordered = sorted(attempt.content_snapshot, key=lambda row: (
        row.get('review_order', len(attempt.content_snapshot)), str(row['id'])))
    problems = []
    by_id = {}
    for row in ordered:
        problem_id = str(row['problem_id'])
        problem = by_id.get(problem_id)
        if problem is None:
            problem = {
                'id': problem_id,
                'text': row['problem__text'],
                'diagram_type': row.get('problem__diagram_type', ''),
                'diagram_data': row.get('problem__diagram_data', {}),
                'diagram_alt_text': row.get('problem__diagram_alt_text', ''),
                'visual_widget_config': row.get('widget_config', {}),
                'steps': [],
            }
            by_id[problem_id] = problem
            problems.append(problem)
        problem['steps'].append({
            'id': str(row['id']),
            'step_order': row['step_order'],
            'xp_reward': row['xp_reward'],
            'instruction': row['instruction'],
            'step_type': row['step_type'],
            'options': row['options'],
            'hints': [],
        })
    return problems


def review_snapshot(attempt):
    """Use saved presentation order without changing snapshots or grading keys."""
    rows = attempt.content_snapshot
    orders = [row.get('review_order') for row in rows]
    if rows and all(type(order) is int for order in orders) and len(set(orders)) == len(rows):
        return sorted(rows, key=lambda row: row['review_order']), 'saved'
    # Recover older order only when all current content still matches the run.
    current = quest_snapshot(attempt.quest)
    if rows and attempt.content_version and content_version(current) == attempt.content_version:
        order = {str(row['id']): row['review_order'] for row in current}
        if all(str(row['id']) in order for row in rows):
            return sorted(rows, key=lambda row: order[str(row['id'])]), 'current_matching_content'
    return rows, 'unavailable'


def attempt_summary(attempt):
    """First responses and assistance are distinct; no scores invented for legacy runs."""
    from .reporting import observation_metrics, accuracy, reward_metrics
    from .mastery_followup import status as followup_status
    rows = list(attempt.interactions.order_by('timestamp', 'pk'))
    first, confirmed, first_confirmed, independent, assisted = observation_metrics(attempt, rows)
    total = len(attempt.step_ids)
    validated = bool(rows) and len(rows) == len(confirmed)
    return {'state': attempt.state, 'mastery_followup': followup_status(attempt), 'required_steps': total, 'answered_steps': len(first),
        'evidence_status': 'validated' if validated else 'legacy_or_unavailable',
        'first_response_accuracy': accuracy(first_confirmed)['value'],
        'independent_accuracy': accuracy(independent)['value'],
        'assisted_response_accuracy': accuracy(assisted)['value'],
        'assisted_steps': len(assisted), 'step_xp': reward_metrics(attempt, rows, confirmed)['step_xp'],
        'evidence_policy_version': attempt.evidence_policy_version,
        'observation_policy_versions': sorted({row.evidence_policy_version for row in rows}),
        'mastery_eligible_responses': sum(row.mastery_eligible is True for row in rows)}


def quest_steps(quest):
    return sorted(str(pk) for pk in ScaffoldedStep.objects.filter(problem__quest=quest).values_list('pk', flat=True))


def attempt_deadline(attempt):
    # Topic answering is untimed, including previously opened attempts.
    return None


def attempt_timing(attempt):
    now = timezone.now()
    deadline = attempt_deadline(attempt)
    extra = {}
    if attempt.adaptive_state:
        from bkt_engine.runtime import public_state
        extra['adaptive'] = public_state(attempt)
    return {**extra, 'mode': attempt.mode, 'state': attempt.state, 'expires_at': None, 'server_now': now.isoformat(),
            'expired': attempt.completed_at is None and deadline is not None and now >= deadline}


def readable_attempt(user, quest, attempt_id, *, lock=False):
    from django.shortcuts import get_object_or_404
    from rest_framework import serializers
    attempt_id = serializers.UUIDField().run_validation(attempt_id)
    attempt = get_object_or_404(QuestAttempt.objects.select_related('student', 'quest__skill', 'item__module', 'assignment__class_ref__teacher', 'class_ref__teacher'), pk=attempt_id, student=user, quest=quest)
    if lock:
        Class.objects.select_for_update().get(pk=attempt.class_ref_id)
        SinagUser.objects.select_for_update().get(pk=user.pk)
        attempt = get_object_or_404(QuestAttempt.objects.select_related('student', 'quest__skill', 'item__module', 'assignment__class_ref__teacher', 'class_ref__teacher'), pk=attempt.pk, student=user, quest=quest)
    # Allow students to view results of a finalized attempt on a withdrawn assignment
    if (
        attempt.state == 'finalized'
        and attempt.completed_at
        and attempt.assignment_id
        and attempt.assignment
        and not attempt.assignment.is_active
        and attempt.assignment.withdrawn_at is not None
    ):
        from .access import require_class_access
        classroom = attempt.class_ref
        require_class_access(user, classroom)
    else:
        classroom = require_quest_access(user, quest, attempt.item_id, attempt.assignment_id)
    if quest.content_origin == 'core_pool':
        from .core_releases import system_verified
        if not system_verified(attempt.core_pool_release): raise PermissionDenied('Core Pool release is unavailable.')
    enrollment = Enrollment.objects.get(student=user, enrolled_class=classroom)
    if classroom.pk != attempt.class_ref_id or enrollment.enrolled_at > attempt.started_at:
        raise PermissionDenied('This run belongs to an earlier enrollment or assignment.')
    return attempt


def start_attempt(user, quest, item_id=None, assignment_id=None, *, topic_entry=False, practice=False):
    from uuid import UUID
    prelock_class_id = None
    if assignment_id:
        try:
            prelock_class_id = QuestAssignment.objects.filter(pk=UUID(str(assignment_id))).values_list('class_ref_id', flat=True).first()
        except (ValueError, TypeError, AttributeError):
            prelock_class_id = None
    elif item_id:
        try:
            from sinag_core.models import LessonItem
            prelock_class_id = LessonItem.objects.filter(pk=UUID(str(item_id))).values_list('module__class_ref_id', flat=True).first()
        except (ValueError, TypeError, AttributeError):
            prelock_class_id = None
    elif quest.content_origin == 'question_bank' and quest.assigned_class_id:
        prelock_class_id = quest.assigned_class_id
    else:
        prelock_class_id = (
            Enrollment.objects.filter(student=user)
            .order_by('-enrolled_at')
            .values_list('enrolled_class_id', flat=True)
            .first()
        )
    if prelock_class_id is None:
        classroom = require_quest_access(user, quest, item_id, assignment_id)
        prelock_class_id = classroom.pk
    with transaction.atomic():
        Class.objects.select_for_update().get(pk=prelock_class_id)
        SinagUser.objects.select_for_update().get(pk=user.pk)
        quest.refresh_from_db()
        for _attr in ('_cached_start_snapshot', '_snapshot_problem_count', '_authorized_assignment', '_has_lesson_items'):
            if hasattr(quest, _attr):
                delattr(quest, _attr)
        classroom = require_quest_access(user, quest, item_id, assignment_id)
        if classroom.pk != prelock_class_id:
            Class.objects.select_for_update().get(pk=classroom.pk)
        if quest.delivery_mode == 'adaptive' and not classroom.adaptive_engine_enabled:
            raise PermissionDenied('Adaptive learning is disabled for this class.')
        if (quest.delivery_mode == 'adaptive' or quest.content_origin == 'question_bank') and getattr(user, 'role', None) == 'student':
            from .access import require_status
            from .topic_progression import adaptive_quiz_access_status
            require_status(adaptive_quiz_access_status(user, classroom, quest.skill))
        if not item_id and not assignment_id and quest.assignments.filter(is_active=True, class_ref__enrollments__student=user).filter(Q(target_student=user) | Q(target_student__isnull=True)).count() > 1:
            raise ValidationError('Select the class assignment to start this quest.')
        # A quest shared between activities must have an explicit item context.
        if not item_id and getattr(quest, '_has_lesson_items', None) is not False and quest.lesson_items.exists():
            raise ValidationError('Select the activity to start this quest.')
        is_bank_quest = quest.content_origin == 'question_bank'
        enrollment = Enrollment.objects.get(student=user, enrolled_class=classroom)
        auth_assignment = getattr(quest, '_authorized_assignment', None)
        if (
            auth_assignment is not None
            and auth_assignment.class_ref_id == classroom.pk
            and auth_assignment.is_active
            and (auth_assignment.target_student_id is None or auth_assignment.target_student_id == user.pk)
            and (not assignment_id or str(auth_assignment.pk) == str(assignment_id))
        ):
            assignment = auth_assignment
        else:
            assignments = QuestAssignment.objects.filter(quest=quest, class_ref=classroom, is_active=True).filter(
                Q(target_student=user) | Q(target_student__isnull=True))
            assignment = assignments.filter(pk=assignment_id).first() if assignment_id else assignments.order_by('target_student_id').first()
        from .remediation import assignment_plan, bind_run, validate_followup_payload
        plan, purpose = assignment_plan(assignment)

        # Single-completion enforcement (no retakes on Teacher Quizzes, Remedials, or predefined DepEd Extra Practice quizzes)
        if assignment is not None:
            completed_assign = QuestAttempt.objects.filter(
                student=user, assignment=assignment, state='finalized',
            ).order_by('-completed_at', '-pk').first()
            if completed_assign:
                raise ValidationError({
                    'code': 'already_completed',
                    'detail': 'You have already completed this quiz. Open View Results to review your answers.',
                    'attempt_id': str(completed_assign.pk),
                })
        if item_id is not None and not is_bank_quest:
            completed_item = QuestAttempt.objects.filter(
                student=user, item_id=item_id, mode='assessment', state='finalized',
            ).order_by('-completed_at', '-pk').first()
            if completed_item:
                raise ValidationError({
                    'code': 'already_completed',
                    'detail': 'You have already completed this practice quiz. Open View Results to review your answers.',
                    'attempt_id': str(completed_item.pk),
                })
        if practice and (not item_id or assignment_id or not LessonItemProgress.objects.filter(student=user, item_id=item_id, item__quest=quest).exists()):
            raise ValidationError('Practice replay is available only after completing this curriculum quiz.')

        if plan:
            recorded = getattr(plan, f'{purpose}_attempt')
            if recorded and recorded.completed_at:
                raise ValidationError({
                    'code': 'already_completed',
                    'detail': 'You have already completed this remedial. Open View Results to review your answers.',
                    'attempt_id': str(recorded.pk),
                })
        attempt_filters = dict(
            student=user, quest=quest, class_ref=classroom, item_id=item_id,
            completed_at__isnull=True, state__in=['in_progress', 'submitted', 'awaiting_validation'],
            started_at__gte=enrollment.enrolled_at,
            mode='practice' if practice else 'assessment',
        )
        if assignment is not None:
            attempt_filters['assignment'] = assignment
        attempt = QuestAttempt.objects.filter(**attempt_filters).order_by('-started_at').first()
        if is_bank_quest:
            if attempt:
                from bkt_engine.runtime import refresh_revocations
                refresh_revocations(attempt)
                return attempt
            snapshot = None
            steps = None
            version = None
        else:
            cached_snap = getattr(quest, '_cached_start_snapshot', None)
            snapshot = cached_snap if cached_snap is not None else quest_snapshot(quest)
            steps = sorted(str(row['id']) for row in snapshot)
            if any(row['skill_id'] != quest.skill_id for row in snapshot):
                raise ValidationError('Each step must assess this quest’s skill. Split prerequisite diagnostics into a separate quest.')
            cached_p_count = getattr(quest, '_snapshot_problem_count', None)
            has_empty_problem = (
                len({row['problem_id'] for row in snapshot}) < cached_p_count
                if cached_p_count is not None
                else quest.problems.filter(steps__isnull=True).exists()
            )
            if not steps or has_empty_problem:
                raise ValidationError('This quest has incomplete assessment content.')
            if plan and purpose == 'followup' and not getattr(plan, 'followup_attempt_id', None):
                unique_texts = list(dict.fromkeys(
                    row['problem__text'] for row in snapshot if row.get('problem__text')
                ))
                if unique_texts:
                    validate_followup_payload(
                        plan,
                        {'problems': [{'problem_text': t} for t in unique_texts]},
                        purpose,
                    )
            version = content_version(snapshot)
            if attempt and attempt.step_ids != steps:
                raise ValidationError('This activity changed. Ask your teacher to review the unfinished run.')
            if attempt and attempt.content_version and attempt.content_version != version:
                raise ValidationError('The activity content changed during this run.')
        if not attempt:
            if is_bank_quest:
                from .question_bank import bank_snapshot_for_student, record_bank_shortage
                snapshot = bank_snapshot_for_student(user, classroom, quest.skill)
                steps = sorted(str(row['id']) for row in snapshot)
                if not steps:
                    record_bank_shortage(user, classroom, quest.skill)
                    raise ValidationError('No unseen question bank items remain for this topic yet.')
                version = content_version(snapshot)
            attempt = QuestAttempt.objects.create(
                student=user, quest=quest, class_ref=classroom, item_id=item_id, step_ids=steps,
                assignment=assignment, content_snapshot=json.loads(json.dumps(snapshot, default=str)),
                content_version=version, mode='practice' if practice else 'assessment',
                evidence_policy_version=classroom.mastery_evidence_policy,
                expires_at=None,
            )
            attempt._just_created = True
            if quest.delivery_mode == 'adaptive':
                from bkt_engine.runtime import initialize
                initialize(user, attempt, classroom)
        if quest.content_origin == 'core_pool':
            from .core_releases import system_verified
            from sinag_core.models import ContentPackRelease
            if not attempt.core_pool_release_id:
                members={str(r['problem_id']) for r in snapshot}
                release=next((r for r in ContentPackRelease.objects.filter(status__in=['active','deprecated']).select_related('reviewed_by').order_by('-version') if members <= set(r.problem_ids) and system_verified(r)),None)
                if not release: raise ValidationError('No system-reviewed Core Pool release is available.')
                attempt.core_pool_release=release;attempt.save(update_fields=['core_pool_release'])
            from bkt_engine.runtime import refresh_revocations
            refresh_revocations(attempt)
        bind_run(assignment, attempt, plan_tuple=(plan, purpose))
        attempt._remedial_explanation = (plan.explanation or '') if (plan and plan.released_at) else ''
        return attempt


def validate_attempt(
    user,
    step,
    attempt_id,
    item_id=None,
    *,
    replay=False,
    authorized_classroom=None,
    prelocked_attempt=None,
    skip_step_check=False,
):
    from django.shortcuts import get_object_or_404
    from uuid import UUID
    if prelocked_attempt is not None:
        attempt = prelocked_attempt
    else:
        try:
            attempt_id = UUID(str(attempt_id))
        except (ValueError, TypeError, AttributeError):
            raise ValidationError({'attempt_id': 'A valid quest run is required.'})
        attempt = get_object_or_404(
            # Class/student locks are held by the submission caller. Lock the run,
            # not optional lesson joins: PostgreSQL cannot lock a nullable join side.
            QuestAttempt.objects.select_for_update(of=('self',)).select_related('quest__skill', 'class_ref', 'item__module'),
            pk=attempt_id,
            student=user,
        )
    if step is not None and (attempt.quest_id != step.problem.quest_id or str(step.pk) not in attempt.step_ids):
        raise PermissionDenied('This step does not belong to your quest run.')
    if str(attempt.item_id or '') != str(item_id or ''):
        raise PermissionDenied('This quest run belongs to a different activity.')
    classroom = authorized_classroom or require_quest_access(user, attempt.quest, attempt.item_id, attempt.assignment_id)
    enrollment = Enrollment.objects.get(student=user, enrolled_class=classroom)
    if classroom.pk != attempt.class_ref_id or enrollment.enrolled_at > attempt.started_at:
        raise PermissionDenied('This quest run belongs to an earlier enrollment or assignment.')
    if attempt.state == 'cancelled':
        raise PermissionDenied('This quest run has been cancelled.')
    if replay:
        return attempt
    if attempt.state in ['submitted', 'awaiting_validation']:
        raise ValidationError('This run is awaiting server validation.')
    if attempt.completed_at:
        raise ValidationError('This quest run has already been submitted.')
    if not skip_step_check and step is not None and attempt.mode == 'assessment' and attempt.interactions.filter(step=step).exists():
        raise ValidationError({'code': 'answer_already_submitted', 'detail': 'Assessment answers are final. Reopen the run to continue with its next step.'})
    if attempt_deadline(attempt) and timezone.now() >= attempt_deadline(attempt):
        raise ValidationError({'detail': 'Time has expired for this quest run. Saved answers remain recorded; no new answers can be graded.', 'code': 'attempt_expired'})
    if attempt.quest.content_origin == 'question_bank':
        attempt._verified_snapshot = attempt.content_snapshot
        attempt._verified_access = True
        return attempt
    cached_snap = getattr(attempt.quest, '_cached_start_snapshot', None)
    current_snapshot = cached_snap if cached_snap is not None else quest_snapshot(attempt.quest, include_review_order=False)
    current_steps = sorted(str(row['id']) for row in current_snapshot)
    if current_steps != attempt.step_ids:
        raise ValidationError('The activity content changed during this run.')
    if attempt.content_version and content_version(current_snapshot) != attempt.content_version:
        raise ValidationError('The activity content changed during this run.')
    attempt._verified_snapshot = current_snapshot
    attempt._verified_access = True
    return attempt


def complete_item_locked(user, item, poll_choice=None, *, attempt=None, evaluate_badges_after=True):
    """Caller holds the user's row lock inside an atomic transaction."""
    progress, created = LessonItemProgress.objects.get_or_create(student=user, item=item)
    if poll_choice is not None:
        progress.poll_choice = poll_choice
        progress.save(update_fields=['poll_choice'])
    published = item.module.items.filter(status='published').exclude(type='poll')
    all_complete = published.exists() and not published.exclude(
        pk__in=LessonItemProgress.objects.filter(student=user).values('item_id')
    ).exists()
    xp = 0
    if all_complete:
        claim, claimed = ModuleCompletion.objects.get_or_create(
            student=user, module=item.module,
            defaults={'xp_awarded': 0 if user.unlimited_xp else 50},
        )
        if claimed:
            xp = claim.xp_awarded
            # Different students may finish simultaneously. Locking the module
            # serializes badge creation without requiring badge-name uniqueness.
            type(item.module).objects.select_for_update().get(pk=item.module_id)
            badge_name = f'Completed: {item.module.title}'[:100]
            achievement = Achievement.objects.filter(badge_name=badge_name).order_by('pk').first()
            if not achievement:
                achievement = Achievement.objects.create(badge_name=badge_name,
                    description=f'Participated in all published items in {item.module.title}')
            award, awarded = UserAchievement.objects.get_or_create(user=user, achievement=achievement)
            post_reward(user, f'module:{item.module_id}', xp, 'module_completion', metadata={
                'attempt_id': str(attempt.pk) if attempt else None,
                'completion_item_id': str(item.pk), 'module_completion_id': str(claim.pk),
                'new_badge_award_ids': [str(award.pk)] if awarded else [],
            }, user_locked=True)
    if created and evaluate_badges_after:
        from .achievements import evaluate_badges
        evaluate_badges(user, attempt=attempt)
    return {'status': 'completed', 'module_complete': all_complete, 'xp_awarded': xp,
            'completed_at': progress.completed_at.isoformat()}, created


def finalize_attempt(user, attempt):
    from .mastery_followup import enqueue as enqueue_followup, status as followup_status
    from .quiz_remediation import attempt_score_breakdown, compute_remedial_display_state
    from sinag_core.models import RemediationPlan
    if attempt.state == 'finalized':
        correct, total, ratio, score_percent = attempt_score_breakdown(attempt)
        passing_pct = int(getattr(attempt.quest, 'passing_score_percent', 70) or 70)
        passed = (score_percent >= passing_pct) if score_percent is not None else None
        existing_plan = RemediationPlan.objects.filter(source_attempt=attempt, skill=attempt.quest.skill, micro_skill__isnull=True).first()
        remedial_disp = compute_remedial_display_state(existing_plan) if (existing_plan and existing_plan.origin == 'quiz_failure') else None
        return {
            'quest_complete': True,
            'module_complete': bool(attempt.item_id and ModuleCompletion.objects.filter(student=user, module_id=attempt.item.module_id).exists()),
            'xp_awarded': 0,
            'attempt_id': str(attempt.pk),
            'score_correct': correct,
            'score_total': total,
            'score_percent': score_percent,
            'passing_score_percent': passing_pct,
            'assessment_score': round(float(ratio), 4) if ratio is not None else None,
            'assessment_passed': passed,
            'remediation_triggered': bool(existing_plan),
            'remediation_plan_id': str(existing_plan.pk) if existing_plan else None,
            'remedial_status': remedial_disp['status'] if remedial_disp else None,
            'mastery_followup': None if attempt.quest.content_origin in ('teacher_quiz', 'remediation', 'question_bank') else followup_status(attempt),
        }
    if attempt.state == 'cancelled':
        raise PermissionDenied('This quest run has been cancelled.')
    if attempt.adaptive_state and not attempt.terminal_reason and attempt_deadline(attempt) and timezone.now() >= attempt_deadline(attempt):
        attempt.terminal_reason = 'time_expired'
        attempt.adaptive_state.update(terminal_reason='time_expired', next_step_id=None)
        attempt.save(update_fields=['terminal_reason', 'adaptive_state'])
    adaptive_run = bool(attempt.adaptive_state)
    if adaptive_run and not attempt.terminal_reason:
        return {'quest_complete': False, 'module_complete': False, 'xp_awarded': 0}
    interaction_objs = list(
        attempt.interactions.only(
            'id', 'step_id', 'is_correct', 'used_hint', 'xp_awarded', 'event_id',
            'mastery_eligible', 'mastery_before', 'mastery_after', 'user_id',
            'evidence_exclusion_reason', 'submission_index', 'timestamp',
        ).order_by('submission_index', 'timestamp', 'pk')
    )
    if attempt.mode == 'practice':
        submitted = {str(r.step_id) for r in interaction_objs if r.is_correct}
    else:
        submitted = {str(r.step_id) for r in interaction_objs}
    if not adaptive_run and (submitted != set(attempt.step_ids) or not submitted):
        return {'quest_complete': False, 'module_complete': False, 'xp_awarded': 0}
    if not getattr(attempt, '_verified_access', False):
        if attempt.quest.content_origin != 'question_bank' and attempt.content_version and content_version(quest_snapshot(attempt.quest, include_review_order=False)) != attempt.content_version:
            raise ValidationError('The activity content changed during this run.')
        require_quest_access(user, attempt.quest, attempt.item_id, attempt.assignment_id)
    now = timezone.now()
    has_invalid = any(
        r.xp_awarded is None
        or r.event_id is None
        or (r.mastery_eligible is None and r.mastery_after is None)
        or r.user_id != user.pk
        for r in interaction_objs
    )
    if has_invalid:
        attempt.submitted_at = now
        attempt.state = 'awaiting_validation'
        attempt.save(update_fields=['state', 'submitted_at'])
        return {'quest_complete': False, 'state': attempt.state, 'module_complete': False, 'xp_awarded': 0}
    attempt.submitted_at = now
    attempt.completed_at = now
    attempt.state = 'finalized'
    attempt.save(update_fields=['submitted_at', 'completed_at', 'state'])
    from .mastery import evaluate_assessment_remediation, mastery_state
    from sinag_core.models import UserMastery
    remediation_eval = evaluate_assessment_remediation(user, attempt, prefetched_rows=interaction_objs)
    if attempt.quest.content_origin == 'question_bank':
        # Bank sessions use deduplicated BankShortageRequests instead of per-student AI followup sets.
        if not remediation_eval.get('remediation_triggered'):
            cur_m = UserMastery.objects.filter(user=user, skill=attempt.quest.skill).first()
            if not mastery_state(cur_m)['is_mastered']:
                from .question_bank import unseen_bank_items, record_bank_shortage
                if not unseen_bank_items(user, attempt.class_ref, attempt.quest.skill, limit=1):
                    record_bank_shortage(user, attempt.class_ref, attempt.quest.skill)
    elif attempt.quest.content_origin not in ('teacher_quiz', 'remediation'):
        enqueue_followup(attempt)
    if attempt.class_ref.struggle_alerts_enabled and attempt.adaptive_state.get('struggle_event_ids'):
        from .ai_jobs import enqueue_events
        enqueue_events(attempt.adaptive_state['struggle_event_ids'])
    if attempt.assignment_id:
        updated_progress = QuestProgress.objects.filter(
            student=user, quest=attempt.quest, class_ref=attempt.class_ref,
        ).update(status='completed', completed_at=attempt.completed_at)
        if not updated_progress:
            QuestProgress.objects.create(
                student=user, quest=attempt.quest, class_ref=attempt.class_ref,
                status='completed', completed_at=attempt.completed_at,
            )
    # Persist any newly earned topic unlocks (only teacher_quiz affects progression unlocks)
    if attempt.quest.content_origin == 'teacher_quiz':
        from .topic_progression import ensure_persistent_unlocks
        ensure_persistent_unlocks(user, attempt.class_ref)
    result = {'module_complete': False, 'xp_awarded': 0}
    if attempt.item_id:
        if not getattr(attempt, '_verified_access', False):
            require_item_access(user, attempt.item)
        result, _ = complete_item_locked(
            user, attempt.item, attempt=attempt, evaluate_badges_after=False,
        )
    from .achievements import evaluate_badges
    evaluate_badges(user, attempt=attempt, prefetched_rows=interaction_objs)
    return {
        **result,
        **remediation_eval,
        'quest_complete': True,
        'attempt_id': str(attempt.pk),
        'mastery_followup': None if attempt.quest.content_origin in ('teacher_quiz', 'remediation', 'question_bank') else followup_status(attempt),
    }
