from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from django.shortcuts import get_object_or_404
from django.db import transaction, IntegrityError
from datetime import timedelta
from api.grading import grade_answer, InvalidAnswerPattern
from api.mastery import mastery_state, is_homework_attempt, EVIDENCE_POLICY, BKT_MODEL_VERSION
from sinag_core.models import (
    ScaffoldedStep, Interaction, UserMastery, UserMicroSkillMastery, Skill, Class, QuestAttempt, Hint,
)
from .utils import (
    process_student_interaction, update_bkt_probability, effective_guess_probability, validate_bkt_parameters,
)
from api.access import authorized_step, require_quest_access
from api.completion import validate_attempt, finalize_attempt
from api.events import submission_event, EventConflict
from api.rewards import post_reward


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
        from rest_framework import serializers
        from uuid import UUID
        item_id = request.data.get('completion_item_id')
        if not request.data.get('attempt_id'):
            authorized_step(request.user, step_id, item_id)
        try:
            UUID(str(step_id))
        except (ValueError, TypeError, AttributeError):
            from rest_framework.exceptions import ValidationError
            raise ValidationError({'step_id': 'A valid step ID is required.'})
        run_id = serializers.UUIDField().run_validation(request.data.get('attempt_id'))
        run = get_object_or_404(QuestAttempt, pk=run_id, student=request.user)
        assignment_id = run.assignment_id
        Class.objects.select_for_update().get(pk=run.class_ref_id)
        user = type(request.user).objects.select_for_update().get(pk=request.user.pk)
        step = authorized_step(user, step_id, item_id, assignment_id)
        classroom = getattr(step, '_authorized_classroom', None) or require_quest_access(user, step.problem.quest, item_id, assignment_id)
        if classroom.pk != run.class_ref_id:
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
            return Response({'code': 'content_version_mismatch', 'detail': 'The saved activity version does not match this run. Reconnect and ask your teacher to review the saved work.'}, status=409)
        if occurred_at < (attempt.client_started_at if attempt.origin == 'offline_started' else attempt.started_at) - timedelta(minutes=5):
            from rest_framework.exceptions import ValidationError
            raise ValidationError('Submission time precedes this run.')
        if attempt.quest.delivery_mode == 'adaptive':
            from .runtime import submit
            return Response(submit(user, step, attempt, classroom, request.data, event_id, occurred_at, payload_hash))
        hint_attempt_ids = set(Hint.objects.filter(student=user, step=step).values_list('attempt_id', flat=True))
        used_hint = attempt.pk in hint_attempt_ids
        ever_hinted = bool(hint_attempt_ids)
        snapshot = next((row for row in attempt.content_snapshot if str(row['id']) == str(step.pk)), None)

        try:
            is_correct, normalized = grade_answer(snapshot['expected_regex'] if snapshot else step.expected_regex, answer,
                step_type=snapshot['step_type'] if snapshot else step.step_type,
                answer_spec=snapshot.get('answer_spec') if snapshot else step.answer_spec,
                options=snapshot['options'] if snapshot else step.options)
        except InvalidAnswerPattern:
            return Response({'error': 'This step has an invalid or unsafe answer pattern. Ask your teacher to repair it.', 'code': 'invalid_answer_pattern'}, status=500)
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
        from api.assessment_policy import evidence_audit, REVIEWED_POLICY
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

        # 3. Create the raw Interaction Log
        try:
            with transaction.atomic():
                interaction = Interaction.objects.create(
                    user=request.user,
                    step=step,
                    attempt=attempt,
                    is_correct=is_correct,
                    used_hint=used_hint,
                    xp_awarded=0, normalized_answer=normalized,
                    mastery_eligible=eligible, evidence_exclusion_reason=exclusion,
                    evidence_audit=audit,
                    event_id=event_id, occurred_at=occurred_at, payload_hash=payload_hash,
                    submission_index=1 + attempt_step_submissions,
                )
        except IntegrityError:
            if Interaction.objects.filter(event_id=event_id).exists():
                raise EventConflict()
            raise

        if eligible:
            mastery, _ = UserMastery.objects.get_or_create(user=user, skill=skill)
        else:
            mastery = UserMastery.objects.filter(user=user, skill=skill).first()
        was_mastered_before = mastery_state(mastery)['is_mastered']
        needs_remedial = False
        struggle_topic = skill.name
        interaction.mastery_before = mastery.p_l if mastery else None
        interaction.mastery_parameters = {'p_t': mastery.p_t, 'p_s': mastery.p_s, 'p_g': mastery.p_g} if mastery else {}
        interaction.evidence_policy_version = attempt.evidence_policy_version
        if eligible:
            try:
                effective_p_g = effective_guess_probability(mastery.p_g,
                    snapshot['step_type'] if snapshot else step.step_type,
                    snapshot['options'] if snapshot else step.options)
                validate_bkt_parameters(mastery.p_l, mastery.p_t, mastery.p_s, effective_p_g)
            except ValueError:
                # The interaction and any newly created mastery row must also roll back.
                transaction.set_rollback(True)
                return Response({'code': 'invalid_mastery_configuration',
                    'error': 'This assessment cannot update mastery safely. Ask your teacher to review it.'}, status=500)
            interaction.mastery_parameters.update(p_g=effective_p_g, baseline_p_g=mastery.p_g,
                model_version=BKT_MODEL_VERSION)
            mastery = process_student_interaction(mastery, bkt_correct, effective_p_g=effective_p_g)
            from api.question_bank import ensure_default_micro_skill
            resolved_micro_id = step.micro_skill_id or ensure_default_micro_skill(skill).pk
            if resolved_micro_id:
                micro, _ = UserMicroSkillMastery.objects.get_or_create(
                    user=user, micro_skill_id=resolved_micro_id,
                )
                micro_before = micro.p_l
                micro_after = update_bkt_probability(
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
                    'before': interaction.mastery_before,
                    'after': mastery.p_l,
                }])[-6:]
                micro.save(update_fields=['p_l', 'observations', 'consecutive_errors', 'recent', 'updated_at'])
                interaction.micro_skill_id = resolved_micro_id
                interaction.mastery_parameters.update(
                    micro_skill_id=str(resolved_micro_id),
                    micro_before=micro_before,
                    micro_after=micro_after,
                )

        # 6. Gamification XP Engine
        xp_awarded = 0
        if is_correct and not already_rewarded:
            # Award XP only for the first correct completion of a step.
            xp_awarded = snapshot['xp_reward'] if snapshot else step.xp_reward
            if used_hint:
                # Optionally deduct XP if a hint was used, or just halve it. Let's halve it for now.
                xp_awarded = max(1, xp_awarded // 2)

            post_reward(user, f'step:{step.pk}', xp_awarded, 'step_completion', metadata={'attempt_id': str(attempt.pk), 'event_id': str(event_id)})

        interaction.xp_awarded = xp_awarded
        interaction.mastery_after = mastery.p_l if mastery else None
        interaction.save(update_fields=['xp_awarded', 'mastery_before', 'mastery_after', 'mastery_parameters', 'evidence_policy_version', 'micro_skill'])

        # 7. Check if they just crossed the mastery threshold!
        just_mastered = False
        if eligible and not was_mastered_before and mastery_state(mastery)['is_mastered']:
            just_mastered = True

        completion = finalize_attempt(user, attempt) if attempt else {'quest_complete': False, 'module_complete': False, 'xp_awarded': 0}
        if completion.get('quest_complete'):
            if mastery is not None:
                mastery.refresh_from_db()
            else:
                mastery = UserMastery.objects.filter(user=user, skill=skill).first()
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
            "mastery_eligible": eligible, "evidence_exclusion_reason": exclusion,
            "just_mastered": just_mastered, # Tells frontend to show celebration!
            "needs_remedial": needs_remedial,
            "assessment_score": completion.get('assessment_score'),
            "remediation_plan_id": completion.get('remediation_plan_id'),
            "struggle_topic": struggle_topic,
            "xp_awarded": xp_awarded,
            "current_xp": request.user.current_xp,
            "lifetime_xp": user.lifetime_xp,
            "event_id": str(event_id),
            "completion": completion,
            "feedback": {'expected_answer': (snapshot.get('expected_display') if snapshot else None) if attempt.mode == 'practice' or attempt.completed_at else None,
                         'review_available': bool(attempt.completed_at)},
        }
        interaction.response_payload = result
        interaction.save(update_fields=['response_payload'])
        return Response(result, status=status.HTTP_200_OK)
