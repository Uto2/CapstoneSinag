from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from django.shortcuts import get_object_or_404
from django.db import transaction
import re
from sinag_core.models import ScaffoldedStep, Interaction, UserMastery, Skill
from .utils import process_student_interaction

class SubmitInteractionView(APIView):
    """
    Endpoint for a student submitting an answer to a math problem step.
    Updates the BKT model probability and awards XP.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        # 1. Only students can submit interactions
        if request.user.role != 'student':
            return Response({"error": "Only students can submit answers."}, status=status.HTTP_403_FORBIDDEN)
            
        step_id = request.data.get('step_id')
        answer = str(request.data.get('answer', '')).strip()
        used_hint = request.data.get('used_hint', False)

        if not step_id or not answer:
            return Response({"error": "step_id and answer are required."}, status=status.HTTP_400_BAD_REQUEST)

        # 2. Fetch the Math Step and its Associated Skill
        step = get_object_or_404(ScaffoldedStep, id=step_id)
        skill = step.skill

        try:
            is_correct = re.fullmatch(step.expected_regex, answer, flags=re.IGNORECASE) is not None
        except re.error:
            return Response({"error": "This step has an invalid answer pattern."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        already_rewarded = Interaction.objects.filter(
            user=request.user, step=step, is_correct=True
        ).exists()

        # 3. Create the raw Interaction Log
        Interaction.objects.create(
            user=request.user,
            step=step,
            is_correct=is_correct,
            used_hint=used_hint
        )

        # Use get_or_create — defaults are already defined on the UserMastery model
        mastery, created = UserMastery.objects.get_or_create(
            user=request.user,
            skill=skill
        )

        # Track previous mastery state to trigger a celebration if it changes
        was_mastered_before = mastery.is_mastered

        # 5. Process BKT Math Algorithm
        mastery = process_student_interaction(mastery, is_correct)
        
        # 5.1 GAP DETECTION & REMEDIAL TRIGGER
        needs_remedial = False
        struggle_topic = skill.name
        
        if not is_correct:
            mastery.consecutive_failures += 1
        else:
            mastery.consecutive_failures = 0
            
        if mastery.consecutive_failures >= 3 or mastery.p_l < 0.40:
            needs_remedial = True
            mastery.consecutive_failures = 0  # Reset so we don't spam the student
            
        mastery.save(update_fields=['consecutive_failures'])
        
        # 6. Gamification XP Engine
        xp_awarded = 0
        if is_correct and not already_rewarded:
            # Award XP only for the first correct completion of a step.
            xp_awarded = step.xp_reward
            if used_hint:
                # Optionally deduct XP if a hint was used, or just halve it. Let's halve it for now.
                xp_awarded = max(1, xp_awarded // 2)
            
            with transaction.atomic():
                user = type(request.user).objects.select_for_update().get(pk=request.user.pk)
                user.current_xp += xp_awarded
                user.save(update_fields=['current_xp'])
                request.user.current_xp = user.current_xp

        # 7. Check if they just crossed the 95% threshold!
        just_mastered = False
        if not was_mastered_before and mastery.is_mastered:
            just_mastered = True

        return Response({
            "message": "Interaction processed.",
            "is_correct": is_correct,
            "bkt_probability": round(mastery.p_l, 4),
            "is_mastered": mastery.is_mastered,
            "just_mastered": just_mastered, # Tells frontend to show celebration!
            "needs_remedial": needs_remedial,
            "struggle_topic": struggle_topic,
            "xp_awarded": xp_awarded,
            "current_xp": request.user.current_xp
        }, status=status.HTTP_200_OK)
