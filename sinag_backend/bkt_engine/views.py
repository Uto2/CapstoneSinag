from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from django.shortcuts import get_object_or_404
from django.db import transaction, IntegrityError
from datetime import timedelta
from api.grading import grade_answer, InvalidAnswerPattern
from api.mastery import mastery_state, EVIDENCE_POLICY
from sinag_core.models import ScaffoldedStep, Interaction, UserMastery, Skill, Class, QuestAttempt, Hint
from .utils import process_student_interaction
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
        if not request.data.get('attempt_id'):
            authorized_step(request.user, step_id, request.data.get('completion_item_id'))
        run_id = serializers.UUIDField().run_validation(request.data.get('attempt_id'))
        run = get_object_or_404(QuestAttempt, pk=run_id, student=request.user)
        assignment_id = run.assignment_id
        step = authorized_step(request.user, step_id, request.data.get('completion_item_id'), assignment_id)
        classroom = require_quest_access(request.user, step.problem.quest, request.data.get('completion_item_id'), assignment_id)
        Class.objects.select_for_update().get(pk=classroom.pk)
        step = authorized_step(request.user, step_id, request.data.get('completion_item_id'), assignment_id)
        if require_quest_access(request.user, step.problem.quest, request.data.get('completion_item_id'), assignment_id).pk != classroom.pk:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('The assignment changed. Reload your class library.')
        skill = step.skill
        user = type(request.user).objects.select_for_update().get(pk=request.user.pk)
        event_id, occurred_at, payload_hash = submission_event(request.data)
        existing = Interaction.objects.filter(event_id=event_id).first()
        if existing:
            if existing.user_id != user.pk or existing.payload_hash != payload_hash:
                raise EventConflict()
            validate_attempt(user, step, run_id, request.data.get('completion_item_id'), replay=True)
            return Response(existing.response_payload)
        attempt = validate_attempt(user, step, run_id, request.data.get('completion_item_id'))
        if 'content_version' in request.data and request.data.get('content_version') != attempt.content_version:
            return Response({'code': 'content_version_mismatch', 'detail': 'The saved activity version does not match this run. Reconnect and ask your teacher to review the saved work.'}, status=409)
        if occurred_at < attempt.started_at - timedelta(minutes=5):
            from rest_framework.exceptions import ValidationError
            raise ValidationError('Submission time precedes this run.')
        used_hint = Hint.objects.filter(student=user, attempt=attempt, step=step).exists()
        snapshot = next((row for row in attempt.content_snapshot if str(row['id']) == str(step.pk)), None)

        try:
            is_correct, normalized = grade_answer(snapshot['expected_regex'] if snapshot else step.expected_regex, answer,
                step_type=snapshot['step_type'] if snapshot else step.step_type,
                options=snapshot['options'] if snapshot else step.options)
        except InvalidAnswerPattern:
            return Response({'error': 'This step has an invalid or unsafe answer pattern. Ask your teacher to repair it.', 'code': 'invalid_answer_pattern'}, status=500)
        except ValueError as error:
            return Response({'error': str(error)}, status=400)
        seen_step = Interaction.objects.filter(user=user, step=step).exists()
        ever_hinted = Hint.objects.filter(student=user, step=step).exists()
        exclusion = 'practice' if attempt.mode == 'practice' else 'hinted' if ever_hinted else 'previously_seen' if seen_step else ''
        eligible = not exclusion

        already_rewarded = Interaction.objects.filter(
            user=request.user, step=step, is_correct=True
        ).exists()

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
                    event_id=event_id, occurred_at=occurred_at, payload_hash=payload_hash,
                    submission_index=1 + Interaction.objects.filter(attempt=attempt, step=step).count(),
                )
        except IntegrityError:
            if Interaction.objects.filter(event_id=event_id).exists():
                raise EventConflict()
            raise

        mastery = UserMastery.objects.filter(user=user, skill=skill).first()
        was_mastered_before = mastery_state(mastery)['is_mastered']
        needs_remedial = False
        struggle_topic = skill.name
        if eligible:
            mastery, _ = UserMastery.objects.get_or_create(user=user, skill=skill)
        interaction.mastery_before = mastery.p_l if mastery else None
        interaction.mastery_parameters = {'p_t': mastery.p_t, 'p_s': mastery.p_s, 'p_g': mastery.p_g} if mastery else {}
        interaction.evidence_policy_version = EVIDENCE_POLICY
        if eligible:
            mastery = process_student_interaction(mastery, is_correct)
            mastery.consecutive_failures = mastery.consecutive_failures + 1 if not is_correct else 0
            if mastery.consecutive_failures >= 3 or mastery.p_l < .40:
                needs_remedial = True
                mastery.consecutive_failures = 0
            mastery.save(update_fields=['consecutive_failures'])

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
        interaction.save(update_fields=['xp_awarded', 'mastery_before', 'mastery_after', 'mastery_parameters', 'evidence_policy_version'])

        # 7. Check if they just crossed the 95% threshold!
        just_mastered = False
        if eligible and not was_mastered_before and mastery_state(mastery)['is_mastered']:
            just_mastered = True

        completion = finalize_attempt(user, attempt) if attempt else {'quest_complete': False, 'module_complete': False, 'xp_awarded': 0}
        request.user.current_xp = user.current_xp

        result = {
            "message": "Interaction processed.",
            "is_correct": is_correct,
            "bkt_probability": round(mastery.p_l, 4) if mastery else None,
            "is_mastered": mastery_state(mastery)['is_mastered'],
            "mastery_status": mastery_state(mastery)['mastery_status'],
            "mastery_eligible": eligible, "evidence_exclusion_reason": exclusion,
            "just_mastered": just_mastered, # Tells frontend to show celebration!
            "needs_remedial": needs_remedial,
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
