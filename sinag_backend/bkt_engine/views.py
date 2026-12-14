from datetime import timedelta
from uuid import UUID

from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from rest_framework import permissions, serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from api.access import authorized_step, require_quest_access
from api.completion import finalize_attempt, validate_attempt
from api.events import EventConflict, submission_event
from api.grading import InvalidAnswerPattern, grade_answer
from api.mastery import BKT_MODEL_VERSION, EVIDENCE_POLICY, is_homework_attempt, mastery_state
from api.rewards import post_reward
from sinag_core.models import (
    Class,
    Hint,
    Interaction,
    QuestAttempt,
    RewardLedger,
    ScaffoldedStep,
    Skill,
    UserMastery,
    UserMicroSkillMastery,
)
from .utils import (
    bounded_bkt_update,
    effective_guess_probability,
    process_student_interaction,
    update_bkt_probability,
    validate_bkt_parameters,
)


class SubmitInteractionView(APIView):
    """
    Endpoint for a student submitting an answer to a math problem step.
    Updates the BKT model probability and awards XP.
    """
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        # 1. Only students can submit interactions
        if request.user.role != 'student':
            return Response({"error": "Only students can submit answers."}, status=status.HTTP_403_FORBIDDEN)

        step_id = request.data.get('step_id')
        answer = str(request.data.get('answer', ''))
        used_hint = request.data.get('used_hint', False)

        if not step_id or not answer.strip():
            return Response({"error": "step_id and answer are required."}, status=status.HTTP_400_BAD_REQUEST)

        # 2. Fetch the Math Step and its Associated Skill
        # Resolve the authorized class through the owned run, never arbitrary client IDs.
        item_id = request.data.get('completion_item_id')
        if not request.data.get('attempt_id'):
            authorized_step(request.user, step_id, item_id)
        try:
            UUID(str(step_id))
        except (ValueError, TypeError, AttributeError):
            raise ValidationError({'step_id': 'A valid step ID is required.'})
        run_id = serializers.UUIDField().run_validation(request.data.get('attempt_id'))
        run_meta = get_object_or_404(
            QuestAttempt.objects.only('id', 'class_ref_id', 'assignment_id'),
            pk=run_id,
            student=request.user,
        )
        assignment_id = run_meta.assignment_id
        Class.objects.select_for_update().get(pk=run_meta.class_ref_id)
        user = type(request.user).objects.select_for_update().get(pk=request.user.pk)
        step = authorized_step(user, step_id, item_id, assignment_id)
        classroom = getattr(step, '_authorized_classroom', None) or require_quest_access(
            user, step.problem.quest, item_id, assignment_id
        )
        if classroom.pk != run_meta.class_ref_id:
            Class.objects.select_for_update().get(pk=classroom.pk)
        skill = step.skill
        event_id, occurred_at, payload_hash = submission_event(request.data)
        existing = Interaction.objects.filter(event_id=event_id).first()
        if existing:
            if existing.user_id != user.pk or existing.payload_hash != payload_hash:
                raise EventConflict()
            validate_attempt(user, step, run_id, item_id, replay=True, authorized_classroom=classroom)
            return Response(existing.response_payload)
        attempt = validate_attempt(user, step, run_id, item_id, authorized_classroom=classroom)
        if 'content_version' in request.data and request.data.get('content_version') != attempt.content_version:
            return Response(
                {
                    'code': 'content_version_mismatch',
                    'detail': 'The saved activity version does not match this run. Reconnect and ask your teacher to review the saved work.',
                },
                status=409,
            )
        if occurred_at < (attempt.client_started_at if attempt.origin == 'offline_started' else attempt.started_at) - timedelta(minutes=5):
            raise ValidationError('Submission time precedes this run.')
        if attempt.quest.delivery_mode == 'adaptive':
            from .runtime import submit
            return Response(submit(user, step, attempt, classroom, request.data, event_id, occurred_at, payload_hash))
        hint_attempt_ids = set(Hint.objects.filter(student=user, step=step).values_list('attempt_id', flat=True))
        used_hint = attempt.pk in hint_attempt_ids
        ever_hinted = bool(hint_attempt_ids)
        snapshot = next((row for row in attempt.content_snapshot if str(row['id']) == str(step.pk)), None)

        try:
            is_correct, normalized = grade_answer(
                snapshot['expected_regex'] if snapshot else step.expected_regex,
                answer,
                step_type=snapshot['step_type'] if snapshot else step.step_type,
                answer_spec=snapshot.get('answer_spec') if snapshot else step.answer_spec,
                options=snapshot['options'] if snapshot else step.options,
            )
        except InvalidAnswerPattern:
            return Response(
                {
                    'error': 'This step has an invalid or unsafe answer pattern. Ask your teacher to repair it.',
                    'code': 'invalid_answer_pattern',
                },
                status=500,
            )
        except ValueError as error:
            return Response({'error': str(error)}, status=400)
        prior_interactions = list(Interaction.objects.filter(user=user, step=step).values('attempt_id', 'is_correct'))
        seen_step = bool(prior_interactions)
        exclusion = (
            'practice' if (attempt.mode == 'practice' and attempt.quest.content_origin != 'remediation')
            else 'homework' if is_homework_attempt(attempt)
            else 'hinted' if ever_hinted
            else 'previously_seen' if seen_step
            else ''
        )
        from api.assessment_policy import REVIEWED_POLICY, evidence_audit
        bkt_correct = is_correct
        if not exclusion and attempt.evidence_policy_version != REVIEWED_POLICY:
            problem_steps = [
                row for row in (attempt.content_snapshot or [])
                if str(row.get('problem_id')) == str(step.problem_id)
            ]
            if len(problem_steps) > 1:
                final_step_id = str(max(problem_steps, key=lambda r: (r.get('step_order', 0), str(r['id'])))['id'])
                if str(step.pk) != final_step_id:
                    exclusion = 'scaffolded_step'
                else:
                    earlier_ids = [row['id'] for row in problem_steps if str(row['id']) != final_step_id]
                    if Hint.objects.filter(student=user, step_id__in=earlier_ids).exists():
                        exclusion = 'hinted'
                    elif Interaction.objects.filter(
                        user=user, attempt=attempt, step_id__in=earlier_ids, submission_index=1, is_correct=False
                    ).exists():
                        bkt_correct = False
        audit = evidence_audit(user, attempt, snapshot, classroom.teacher_id, exclusion)
        if audit['enforced']:
            exclusion = audit['candidate_exclusion']
        eligible = not exclusion

        already_rewarded = any(row['is_correct'] for row in prior_interactions)
        attempt_step_submissions = sum(1 for row in prior_interactions if row['attempt_id'] == attempt.pk)

        if eligible:
            mastery, _ = UserMastery.objects.get_or_create(user=user, skill=skill)
        else:
            mastery = UserMastery.objects.filter(user=user, skill=skill).first()
        was_mastered_before = mastery_state(mastery)['is_mastered']
        needs_remedial = False
        struggle_topic = skill.name
        mastery_before = mastery.p_l if mastery else None
        mastery_parameters = {'p_t': mastery.p_t, 'p_s': mastery.p_s, 'p_g': mastery.p_g} if mastery else {}
        resolved_micro_id = None

        if eligible:
            try:
                effective_p_g = effective_guess_probability(
                    mastery.p_g,
                    snapshot['step_type'] if snapshot else step.step_type,
                    snapshot['options'] if snapshot else step.options,
                )
                validate_bkt_parameters(mastery.p_l, mastery.p_t, mastery.p_s, effective_p_g)
            except ValueError:
                transaction.set_rollback(True)
                return Response(
                    {
                        'code': 'invalid_mastery_configuration',
                        'error': 'This assessment cannot update mastery safely. Ask your teacher to review it.',
                    },
                    status=500,
                )
            mastery_parameters.update(
                p_g=effective_p_g,
                baseline_p_g=mastery.p_g,
                model_version=BKT_MODEL_VERSION,
            )
            mastery = process_student_interaction(mastery, bkt_correct, effective_p_g=effective_p_g)
            from api.question_bank import ensure_default_micro_skill
            resolved_micro_id = step.micro_skill_id or ensure_default_micro_skill(skill).pk
            if resolved_micro_id:
                micro, _ = UserMicroSkillMastery.objects.get_or_create(
                    user=user, micro_skill_id=resolved_micro_id,
                )
                micro_before = micro.p_l
                micro_after = bounded_bkt_update(
                    micro.p_l, mastery.p_t, mastery.p_s, effective_p_g, bkt_correct,
                )
                micro.p_l = micro_after
                micro.observations = int(micro.observations or 0) + 1
                micro.consecutive_errors = 0 if bkt_correct else int(micro.consecutive_errors or 0) + 1
                micro.recent = (list(micro.recent or []) + [{
                    'c': bool(bkt_correct),
                    'tier': 'fixed',
                    'hint': bool(used_hint),
                    'scaffold': False,
                    'at': occurred_at.isoformat(),
                    'event': str(event_id),
                    'first': attempt_step_submissions == 0,
                    'attempt': str(attempt.pk),
                    'eligible': True,
                    'before': mastery_before,
                    'after': mastery.p_l,
                }])[-6:]
                micro.save(update_fields=['p_l', 'observations', 'consecutive_errors', 'recent', 'updated_at'])
                mastery_parameters.update(
                    micro_skill_id=str(resolved_micro_id),
                    micro_before=micro_before,
                    micro_after=micro_after,
                )

        # 6. Gamification XP Engine
        xp_awarded = 0
        if is_correct and not already_rewarded:
            xp_awarded = snapshot['xp_reward'] if snapshot else step.xp_reward
            if used_hint:
                xp_awarded = max(1, xp_awarded // 2)
            post_reward(
                user,
                f'step:{step.pk}',
                xp_awarded,
                'step_completion',
                metadata={'attempt_id': str(attempt.pk), 'event_id': str(event_id)},
                user_locked=True,
            )

        # 3. Single Interaction INSERT with all computed fields
        try:
            with transaction.atomic():
                interaction = Interaction.objects.create(
                    user=request.user,
                    step=step,
                    attempt=attempt,
                    is_correct=is_correct,
                    used_hint=used_hint,
                    xp_awarded=xp_awarded,
                    normalized_answer=normalized,
                    mastery_eligible=eligible,
                    evidence_exclusion_reason=exclusion,
                    evidence_audit=audit,
                    event_id=event_id,
                    occurred_at=occurred_at,
                    payload_hash=payload_hash,
                    submission_index=1 + attempt_step_submissions,
                    mastery_before=mastery_before,
                    mastery_after=mastery.p_l if mastery else None,
                    mastery_parameters=mastery_parameters,
                    evidence_policy_version=attempt.evidence_policy_version,
                    micro_skill_id=resolved_micro_id,
                )
        except IntegrityError:
            if Interaction.objects.filter(event_id=event_id).exists():
                raise EventConflict()
            raise

        # 7. Check if they just crossed the mastery threshold!
        just_mastered = False
        if eligible and not was_mastered_before and mastery_state(mastery)['is_mastered']:
            just_mastered = True

        completion = finalize_attempt(user, attempt) if attempt else {'quest_complete': False, 'module_complete': False, 'xp_awarded': 0}
        if completion.get('mastery_calibrated'):
            if mastery is not None:
                mastery.p_l = completion['calibrated_p_l']
                mastery.is_mastered = completion['calibrated_is_mastered']
            else:
                mastery = UserMastery.objects.filter(user=user, skill=skill).first()
        if mastery is not None and completion.get('consecutive_failures') is not None:
            mastery.consecutive_failures = completion['consecutive_failures']
        m_state = mastery_state(mastery)
        needs_remedial = bool(completion.get('remediation_triggered', False))
        request.user.current_xp = user.current_xp

        result = {
            "message": "Interaction processed.",
            "is_correct": is_correct,
            "bkt_probability": round(mastery.p_l, 4) if mastery else None,
            "is_mastered": m_state['is_mastered'],
            "mastery_status": m_state['mastery_status'],
            "mastery_band": m_state['mastery_band'],
            "mastery_band_label": m_state['mastery_band_label'],
            "remediation_focus": m_state['remediation_focus'],
            "consecutive_failures": m_state['consecutive_failures'],
            "mastery_eligible": eligible,
            "evidence_exclusion_reason": exclusion,
            "just_mastered": just_mastered,
            "needs_remedial": needs_remedial,
            "assessment_score": completion.get('assessment_score'),
            "remediation_plan_id": completion.get('remediation_plan_id'),
            "struggle_topic": struggle_topic,
            "xp_awarded": xp_awarded,
            "current_xp": request.user.current_xp,
            "lifetime_xp": user.lifetime_xp,
            "event_id": str(event_id),
            "completion": completion,
            "feedback": {
                'expected_answer': (snapshot.get('expected_display') if snapshot else None) if attempt.mode == 'practice' or attempt.completed_at else None,
                'review_available': bool(attempt.completed_at),
            },
        }
        interaction.response_payload = result
        interaction.save(update_fields=['response_payload'])
        return Response(result, status=status.HTTP_200_OK)


class SubmitInteractionBatchView(APIView):
    """
    Fast batched submission endpoint for fixed-mode (non-adaptive) quiz assessments.
    Processes 1..50 step answers for a single QuestAttempt inside ONE atomic
    transaction with shared locks, shared access checks, batched DB reads/writes,
    and a single finalize_attempt() at the end.
    """
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        if request.user.role != 'student':
            return Response({"error": "Only students can submit answers."}, status=status.HTTP_403_FORBIDDEN)

        raw_items = request.data.get('items')
        if not isinstance(raw_items, list) or not raw_items:
            return Response({"error": "items must be a non-empty list."}, status=status.HTTP_400_BAD_REQUEST)
        if len(raw_items) > 50:
            return Response({"error": "At most 50 answers can be submitted per batch."}, status=status.HTTP_400_BAD_REQUEST)

        run_id = serializers.UUIDField().run_validation(request.data.get('attempt_id'))
        item_id = request.data.get('completion_item_id')
        client_content_version = request.data.get('content_version')

        parsed_items = []
        for idx, raw in enumerate(raw_items):
            if not isinstance(raw, dict):
                raise ValidationError({'items': f'Item {idx} must be an object.'})
            step_id = raw.get('step_id')
            answer = str(raw.get('answer', ''))
            if not step_id or not answer.strip():
                return Response(
                    {"error": f"step_id and answer are required for item {idx}."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            try:
                step_uuid = UUID(str(step_id))
            except (ValueError, TypeError, AttributeError):
                raise ValidationError({'step_id': 'A valid step ID is required.'})
            event_payload = {
                'attempt_id': str(run_id),
                'completion_item_id': item_id,
                'step_id': str(step_uuid),
                'answer': answer,
                'used_hint': bool(raw.get('used_hint', False)),
                'hint_id': raw.get('hint_id'),
                'event_id': raw.get('event_id'),
                'occurred_at': raw.get('occurred_at'),
                'content_version': raw.get('content_version', client_content_version),
            }
            event_id, occurred_at, payload_hash = submission_event(event_payload)
            parsed_items.append({
                'step_uuid': step_uuid,
                'step_id': str(step_uuid),
                'answer': answer,
                'event_id': event_id,
                'occurred_at': occurred_at,
                'payload_hash': payload_hash,
            })

        # Acquire locks once in the same canonical order: Class -> User -> QuestAttempt
        run_meta = get_object_or_404(
            QuestAttempt.objects.only('id', 'class_ref_id', 'assignment_id'),
            pk=run_id,
            student=request.user,
        )
        Class.objects.select_for_update().get(pk=run_meta.class_ref_id)
        user = type(request.user).objects.select_for_update().get(pk=request.user.pk)
        attempt = get_object_or_404(
            QuestAttempt.objects.select_for_update(of=('self',)).select_related(
                'quest__skill', 'class_ref', 'item__module',
            ),
            pk=run_id,
            student=user,
        )
        if attempt.quest.delivery_mode == 'adaptive':
            return Response(
                {"error": "Batch submission is only supported for fixed quizzes."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        classroom = require_quest_access(user, attempt.quest, item_id, attempt.assignment_id)
        if classroom.pk != run_meta.class_ref_id:
            Class.objects.select_for_update().get(pk=classroom.pk)

        # Check idempotent replay first so retrying a completed batch succeeds cleanly
        all_event_ids = [it['event_id'] for it in parsed_items]
        existing_by_event = {
            row.event_id: row
            for row in Interaction.objects.filter(event_id__in=all_event_ids)
        }
        all_replayed = all(it['event_id'] in existing_by_event for it in parsed_items)
        if all_replayed:
            validate_attempt(
                user, None, run_id, item_id,
                replay=True,
                authorized_classroom=classroom,
                prelocked_attempt=attempt,
                skip_step_check=True,
            )
            replayed_results = []
            for it in parsed_items:
                ex = existing_by_event[it['event_id']]
                if ex.user_id != user.pk or ex.payload_hash != it['payload_hash']:
                    raise EventConflict()
                replayed_results.append(ex.response_payload)
            return Response({
                'results': replayed_results,
                'final_result': replayed_results[-1],
            }, status=status.HTTP_200_OK)

        # Validate the attempt once for the entire batch
        attempt = validate_attempt(
            user, None, run_id, item_id,
            authorized_classroom=classroom,
            prelocked_attempt=attempt,
            skip_step_check=True,
        )
        if 'content_version' in request.data and client_content_version != attempt.content_version:
            return Response(
                {
                    'code': 'content_version_mismatch',
                    'detail': 'The saved activity version does not match this run. Reconnect and ask your teacher to review the saved work.',
                },
                status=409,
            )

        step_uuids = list({it['step_uuid'] for it in parsed_items})
        steps_by_id = {
            str(s.pk): s
            for s in ScaffoldedStep.objects.filter(pk__in=step_uuids).select_related('skill', 'problem__quest__skill')
        }
        attempt_step_set = set(attempt.step_ids or [])
        run_floor_time = (attempt.client_started_at if attempt.origin == 'offline_started' else attempt.started_at) - timedelta(minutes=5)
        for it in parsed_items:
            step = steps_by_id.get(it['step_id'])
            if not step or attempt.quest_id != step.problem.quest_id or it['step_id'] not in attempt_step_set:
                raise PermissionDenied('This step does not belong to your quest run.')
            if it['occurred_at'] < run_floor_time:
                raise ValidationError('Submission time precedes this run.')

        # Prefetch hints, prior interactions, mastery, and micro-skills in bulk
        snapshot_by_step = {
            str(row['id']): row
            for row in (attempt.content_snapshot or [])
            if isinstance(row, dict) and row.get('id')
        }
        problem_steps_map = {}
        for row in (attempt.content_snapshot or []):
            if isinstance(row, dict) and row.get('problem_id'):
                problem_steps_map.setdefault(str(row['problem_id']), []).append(row)

        all_snapshot_step_ids = [UUID(sid) for sid in snapshot_by_step.keys()] or step_uuids
        hints_by_step = {}
        for sid, aid in Hint.objects.filter(student=user, step_id__in=all_snapshot_step_ids).values_list('step_id', 'attempt_id'):
            hints_by_step.setdefault(str(sid), set()).add(aid)

        prior_by_step = {}
        existing_in_attempt_by_step = {}
        for row in Interaction.objects.filter(user=user, step_id__in=all_snapshot_step_ids).order_by('timestamp', 'pk'):
            sid = str(row.step_id)
            prior_by_step.setdefault(sid, []).append({
                'attempt_id': row.attempt_id,
                'is_correct': row.is_correct,
                'submission_index': row.submission_index,
            })
            if row.attempt_id == attempt.pk and sid not in existing_in_attempt_by_step:
                existing_in_attempt_by_step[sid] = row

        skill = attempt.quest.skill
        mastery = UserMastery.objects.filter(user=user, skill=skill).first()
        mastery_dirty = False
        was_mastered_initial = mastery_state(mastery)['is_mastered']

        from api.assessment_policy import REVIEWED_POLICY, evidence_audit
        from api.question_bank import ensure_default_micro_skill

        default_micro_skill = None
        needed_micro_ids = {s.micro_skill_id for s in steps_by_id.values() if s.micro_skill_id}
        if any(s.micro_skill_id is None for s in steps_by_id.values()):
            default_micro_skill = ensure_default_micro_skill(skill)
            if default_micro_skill:
                needed_micro_ids.add(default_micro_skill.pk)

        micro_by_id = {
            m.micro_skill_id: m
            for m in UserMicroSkillMastery.objects.filter(user=user, micro_skill_id__in=needed_micro_ids)
        }
        new_micro_ids = set()
        dirty_micro_ids = set()

        rewarded_source_keys = set(
            RewardLedger.objects.filter(
                user=user,
                source_key__in=[f'step:{sid}' for sid in steps_by_id.keys()],
            ).values_list('source_key', flat=True)
        )
        new_rewards = []
        created_interactions = []
        item_results = []
        xp_delta_total = 0
        exposed_families_by_skill = {}
        attempt_eligible_families = {
            row.evidence_audit.get('family_id')
            for row in existing_in_attempt_by_step.values()
            if row.mastery_eligible
            and isinstance(row.evidence_audit, dict)
            and row.evidence_audit.get('family_id')
        }

        for it in parsed_items:
            event_id = it['event_id']
            if event_id in existing_by_event:
                ex = existing_by_event[event_id]
                if ex.user_id != user.pk or ex.payload_hash != it['payload_hash']:
                    raise EventConflict()
                item_results.append((None, ex.response_payload, None))
                continue

            sid = it['step_id']
            step = steps_by_id[sid]
            if attempt.mode == 'assessment' and sid in existing_in_attempt_by_step:
                # Step was already graded by an overlapping background request — return idempotently
                ex_row = existing_in_attempt_by_step[sid]
                item_results.append((None, ex_row.response_payload or {'is_correct': ex_row.is_correct, 'event_id': str(ex_row.event_id)}, None))
                continue

            snapshot = snapshot_by_step.get(sid)
            hint_attempt_ids = hints_by_step.get(sid, set())
            used_hint = attempt.pk in hint_attempt_ids
            ever_hinted = bool(hint_attempt_ids)

            try:
                is_correct, normalized = grade_answer(
                    snapshot['expected_regex'] if snapshot else step.expected_regex,
                    it['answer'],
                    step_type=snapshot['step_type'] if snapshot else step.step_type,
                    answer_spec=snapshot.get('answer_spec') if snapshot else step.answer_spec,
                    options=snapshot['options'] if snapshot else step.options,
                )
            except InvalidAnswerPattern:
                transaction.set_rollback(True)
                return Response(
                    {
                        'error': 'This step has an invalid or unsafe answer pattern. Ask your teacher to repair it.',
                        'code': 'invalid_answer_pattern',
                    },
                    status=500,
                )
            except ValueError as error:
                transaction.set_rollback(True)
                return Response({'error': str(error)}, status=400)

            prior_list = prior_by_step.get(sid, [])
            seen_step = bool(prior_list)
            exclusion = (
                'practice' if (attempt.mode == 'practice' and attempt.quest.content_origin != 'remediation')
                else 'homework' if is_homework_attempt(attempt)
                else 'hinted' if ever_hinted
                else 'previously_seen' if seen_step
                else ''
            )
            bkt_correct = is_correct
            if not exclusion and attempt.evidence_policy_version != REVIEWED_POLICY:
                problem_steps = problem_steps_map.get(str(step.problem_id), [])
                if len(problem_steps) > 1:
                    final_step_id = str(max(problem_steps, key=lambda r: (r.get('step_order', 0), str(r['id'])))['id'])
                    if sid != final_step_id:
                        exclusion = 'scaffolded_step'
                    else:
                        earlier_ids = [str(row['id']) for row in problem_steps if str(row['id']) != final_step_id]
                        if any(hints_by_step.get(eid) for eid in earlier_ids):
                            exclusion = 'hinted'
                        elif any(
                            r['attempt_id'] == attempt.pk and r['submission_index'] == 1 and not r['is_correct']
                            for eid in earlier_ids
                            for r in prior_by_step.get(eid, [])
                        ):
                            bkt_correct = False
            audit = evidence_audit(
                user,
                attempt,
                snapshot,
                classroom.teacher_id,
                exclusion,
                exposed_families_by_skill=exposed_families_by_skill,
                attempt_eligible_families=attempt_eligible_families,
            )
            if audit['enforced']:
                exclusion = audit['candidate_exclusion']
            eligible = not exclusion
            if eligible and audit.get('family_id'):
                attempt_eligible_families.add(audit['family_id'])

            already_rewarded = any(row['is_correct'] for row in prior_list) or (f'step:{step.pk}' in rewarded_source_keys)
            attempt_step_submissions = sum(1 for row in prior_list if row['attempt_id'] == attempt.pk)

            if eligible and mastery is None:
                mastery = UserMastery(user=user, skill=skill)
                was_mastered_before = False
            else:
                was_mastered_before = mastery_state(mastery)['is_mastered']

            mastery_before = mastery.p_l if mastery else None
            mastery_parameters = {'p_t': mastery.p_t, 'p_s': mastery.p_s, 'p_g': mastery.p_g} if mastery else {}
            resolved_micro_id = None

            if eligible:
                try:
                    effective_p_g = effective_guess_probability(
                        mastery.p_g,
                        snapshot['step_type'] if snapshot else step.step_type,
                        snapshot['options'] if snapshot else step.options,
                    )
                    validate_bkt_parameters(mastery.p_l, mastery.p_t, mastery.p_s, effective_p_g)
                except ValueError:
                    transaction.set_rollback(True)
                    return Response(
                        {
                            'code': 'invalid_mastery_configuration',
                            'error': 'This assessment cannot update mastery safely. Ask your teacher to review it.',
                        },
                        status=500,
                    )
                mastery_parameters.update(
                    p_g=effective_p_g,
                    baseline_p_g=mastery.p_g,
                    model_version=BKT_MODEL_VERSION,
                )
                # Update UserMastery in memory identically to process_student_interaction()
                from api.mastery import MASTERY_THRESHOLD
                new_p_l = bounded_bkt_update(mastery.p_l, mastery.p_t, mastery.p_s, effective_p_g, bkt_correct)
                mastery.p_l = new_p_l
                mastery.is_mastered = new_p_l >= MASTERY_THRESHOLD
                mastery_dirty = True

                resolved_micro_id = step.micro_skill_id or (default_micro_skill.pk if default_micro_skill else None)
                if resolved_micro_id:
                    micro = micro_by_id.get(resolved_micro_id)
                    if micro is None:
                        micro = UserMicroSkillMastery(user=user, micro_skill_id=resolved_micro_id)
                        micro_by_id[resolved_micro_id] = micro
                        new_micro_ids.add(resolved_micro_id)
                    else:
                        dirty_micro_ids.add(resolved_micro_id)
                    micro_before = micro.p_l
                    micro_after = bounded_bkt_update(
                        micro.p_l, mastery.p_t, mastery.p_s, effective_p_g, bkt_correct,
                    )
                    micro.p_l = micro_after
                    micro.observations = int(micro.observations or 0) + 1
                    micro.consecutive_errors = 0 if bkt_correct else int(micro.consecutive_errors or 0) + 1
                    micro.recent = (list(micro.recent or []) + [{
                        'c': bool(bkt_correct),
                        'tier': 'fixed',
                        'hint': bool(used_hint),
                        'scaffold': False,
                        'at': it['occurred_at'].isoformat(),
                        'event': str(event_id),
                        'first': attempt_step_submissions == 0,
                        'attempt': str(attempt.pk),
                        'eligible': True,
                        'before': mastery_before,
                        'after': mastery.p_l,
                    }])[-6:]
                    mastery_parameters.update(
                        micro_skill_id=str(resolved_micro_id),
                        micro_before=micro_before,
                        micro_after=micro_after,
                    )

            xp_awarded = 0
            if is_correct and not already_rewarded:
                xp_awarded = snapshot['xp_reward'] if snapshot else step.xp_reward
                if used_hint:
                    xp_awarded = max(1, xp_awarded // 2)
                user.current_xp += xp_awarded
                user.lifetime_xp += max(xp_awarded, 0)
                xp_delta_total += xp_awarded
                source_key = f'step:{step.pk}'
                rewarded_source_keys.add(source_key)
                new_rewards.append(
                    RewardLedger(
                        user=user,
                        source_key=source_key,
                        kind='step_completion',
                        balance_delta=xp_awarded,
                        earned_delta=max(xp_awarded, 0),
                        balance_after=user.current_xp,
                        metadata={'attempt_id': str(attempt.pk), 'event_id': str(event_id)},
                    )
                )

            just_mastered = bool(eligible and not was_mastered_before and mastery_state(mastery)['is_mastered'])
            interaction_obj = Interaction(
                user=user,
                step=step,
                attempt=attempt,
                is_correct=is_correct,
                used_hint=used_hint,
                xp_awarded=xp_awarded,
                normalized_answer=normalized,
                mastery_eligible=eligible,
                evidence_exclusion_reason=exclusion,
                evidence_audit=audit,
                event_id=event_id,
                occurred_at=it['occurred_at'],
                payload_hash=it['payload_hash'],
                submission_index=1 + attempt_step_submissions,
                mastery_before=mastery_before,
                mastery_after=mastery.p_l if mastery else None,
                mastery_parameters=mastery_parameters,
                evidence_policy_version=attempt.evidence_policy_version,
                micro_skill_id=resolved_micro_id,
            )
            created_interactions.append(interaction_obj)
            prior_by_step.setdefault(sid, []).append({
                'attempt_id': attempt.pk,
                'is_correct': is_correct,
                'submission_index': 1 + attempt_step_submissions,
            })
            existing_in_attempt_by_step[sid] = interaction_obj
            item_results.append((interaction_obj, {
                'is_correct': is_correct,
                'bkt_probability': round(mastery.p_l, 4) if mastery else None,
                'mastery_eligible': eligible,
                'evidence_exclusion_reason': exclusion,
                'just_mastered': just_mastered,
                'xp_awarded': xp_awarded,
                'current_xp': user.current_xp,
                'lifetime_xp': user.lifetime_xp,
                'event_id': str(event_id),
                'snapshot': snapshot,
            }, snapshot))

        # Persist all batched DB updates in minimal queries!
        if mastery_dirty and mastery is not None:
            mastery.save()
        if new_micro_ids:
            UserMicroSkillMastery.objects.bulk_create([micro_by_id[mid] for mid in new_micro_ids])
        existing_dirty_micro = dirty_micro_ids - new_micro_ids
        if existing_dirty_micro:
            UserMicroSkillMastery.objects.bulk_update(
                [micro_by_id[mid] for mid in existing_dirty_micro],
                ['p_l', 'observations', 'consecutive_errors', 'recent'],
            )
        if xp_delta_total or new_rewards:
            user.save(update_fields=['current_xp', 'lifetime_xp'])
        if new_rewards:
            RewardLedger.objects.bulk_create(new_rewards)
        if created_interactions:
            try:
                with transaction.atomic():
                    Interaction.objects.bulk_create(created_interactions)
            except IntegrityError:
                raise EventConflict()

        # Run finalize_attempt ONCE for the entire batch
        completion = finalize_attempt(user, attempt)
        if completion.get('mastery_calibrated'):
            if mastery is not None:
                mastery.p_l = completion['calibrated_p_l']
                mastery.is_mastered = completion['calibrated_is_mastered']
            else:
                mastery = UserMastery.objects.filter(user=user, skill=skill).first()
        if mastery is not None and completion.get('consecutive_failures') is not None:
            mastery.consecutive_failures = completion['consecutive_failures']
        m_state = mastery_state(mastery)
        needs_remedial = bool(completion.get('remediation_triggered', False))
        request.user.current_xp = user.current_xp

        final_payloads = []
        to_update_payloads = []
        no_comp = {'quest_complete': False, 'module_complete': False, 'xp_awarded': 0}
        last_idx = len(item_results) - 1
        for idx, (inter_obj, meta, snapshot) in enumerate(item_results):
            if inter_obj is None:
                final_payloads.append(meta)
                continue
            is_last = idx == last_idx
            item_comp = completion if is_last else no_comp
            payload = {
                "message": "Interaction processed.",
                "is_correct": meta['is_correct'],
                "bkt_probability": round(mastery.p_l, 4) if (is_last and mastery) else meta['bkt_probability'],
                "is_mastered": m_state['is_mastered'],
                "mastery_status": m_state['mastery_status'],
                "mastery_band": m_state['mastery_band'],
                "mastery_band_label": m_state['mastery_band_label'],
                "remediation_focus": m_state['remediation_focus'],
                "consecutive_failures": m_state['consecutive_failures'],
                "mastery_eligible": meta['mastery_eligible'],
                "evidence_exclusion_reason": meta['evidence_exclusion_reason'],
                "just_mastered": meta['just_mastered'] or (is_last and not was_mastered_initial and m_state['is_mastered']),
                "needs_remedial": needs_remedial if is_last else False,
                "assessment_score": item_comp.get('assessment_score'),
                "remediation_plan_id": item_comp.get('remediation_plan_id'),
                "struggle_topic": skill.name,
                "xp_awarded": meta['xp_awarded'],
                "current_xp": user.current_xp if is_last else meta['current_xp'],
                "lifetime_xp": user.lifetime_xp if is_last else meta['lifetime_xp'],
                "event_id": meta['event_id'],
                "completion": item_comp,
                "feedback": {
                    'expected_answer': (snapshot.get('expected_display') if snapshot else None) if attempt.mode == 'practice' or attempt.completed_at else None,
                    'review_available': bool(attempt.completed_at),
                },
            }
            inter_obj.response_payload = payload
            to_update_payloads.append(inter_obj)
            final_payloads.append(payload)

        if to_update_payloads:
            Interaction.objects.bulk_update(to_update_payloads, ['response_payload'])

        return Response(
            {
                'results': final_payloads,
                'final_result': final_payloads[-1],
            },
            status=status.HTTP_200_OK,
        )
