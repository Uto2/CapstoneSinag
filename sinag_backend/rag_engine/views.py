from django.shortcuts import get_object_or_404
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from rest_framework.permissions import AllowAny

from sinag_core.models import ScaffoldedStep, Hint

from .utils import generate_remedial_lesson, generate_hint, NoCurriculumContextError


class GenerateLessonView(APIView):
    """
    Endpoint that triggers the RAG AI to generate a custom math lesson.
    Expects a POST request with JSON body containing 'topic' and 'struggle'.
    """
    permission_classes = [permissions.IsAuthenticated]  # Fixed: was AllowAny (security hole)

    def post(self, request):
        topic = request.data.get('topic')
        struggle = request.data.get('struggle')

        if not topic or not struggle:
            return Response(
                {"error": "Please provide both 'topic' and 'struggle' in the JSON body."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            lesson_content = generate_remedial_lesson(topic, struggle)
            return Response({"topic": topic, "lesson": lesson_content}, status=status.HTTP_200_OK)
        except NoCurriculumContextError as e:
            return Response({"error": str(e)}, status=status.HTTP_409_CONFLICT)
        except Exception as e:
            return Response(
                {"error": f"AI Engine Failed: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class GenerateHintView(APIView):
    """
    Generates a personalized hint for a specific math step and deducts XP.
    """
    permission_classes = [permissions.IsAuthenticated]

    # XP cost is defined here as a class constant — easy to change in one place
    HINT_XP_COST = 2

    def post(self, request):
        if request.user.role != 'student':
            return Response({"error": "Only students can ask for hints."}, status=status.HTTP_403_FORBIDDEN)

        step_id = request.data.get('step_id')
        if not step_id:
            return Response({"error": "step_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        step = get_object_or_404(ScaffoldedStep, id=step_id)

        if request.user.current_xp < self.HINT_XP_COST:
            return Response(
                {"error": f"Not enough XP for a hint! You need {self.HINT_XP_COST} XP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            hint_text = generate_hint(
                problem_text=step.problem.text,
                step_regex=step.expected_regex,
                step_order=step.step_order,
                skill_name=step.skill.name
            )

            # Deduct XP and save
            request.user.current_xp -= self.HINT_XP_COST
            request.user.save(update_fields=['current_xp'])

            # Save the hint to the database for history/caching
            current_hint_count = Hint.objects.filter(step=step).count()
            hint = Hint.objects.create(
                step=step,
                hint_text=hint_text,
                hint_order=current_hint_count + 1,
                xp_cost=self.HINT_XP_COST
            )

            return Response({
                "message": "Hint generated and XP deducted.",
                "hint_text": hint.hint_text,
                "current_xp": request.user.current_xp
            }, status=status.HTTP_201_CREATED)

        except NoCurriculumContextError as e:
            return Response({"error": str(e)}, status=status.HTTP_409_CONFLICT)
        except Exception as e:
            return Response(
                {"error": f"AI Hint Engine Failed: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
