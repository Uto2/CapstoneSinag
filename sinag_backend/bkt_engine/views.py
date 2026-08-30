from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from django.shortcuts import get_object_or_404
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
        is_correct = request.data.get('is_correct')
        used_hint = request.data.get('used_hint', False)

        if step_id is None or is_correct is None:
            return Response({"error": "step_id and is_correct are required."}, status=status.HTTP_400_BAD_REQUEST)

        # 2. Fetch the Math Step and its Associated Skill
        step = get_object_or_404(ScaffoldedStep, id=step_id)
        skill = step.skill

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
        
        # 6. Gamification XP Engine
        xp_awarded = 0
        if is_correct:
            # Award full XP if correct
            xp_awarded = step.xp_reward
            if used_hint:
                # Optionally deduct XP if a hint was used, or just halve it. Let's halve it for now.
                xp_awarded = max(1, xp_awarded // 2)
            
            request.user.current_xp += xp_awarded
            request.user.save(update_fields=['current_xp'])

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
            "xp_awarded": xp_awarded,
            "current_xp": request.user.current_xp
        }, status=status.HTTP_200_OK)
