from django.shortcuts import get_object_or_404
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from rest_framework.permissions import AllowAny

from sinag_core.models import ScaffoldedStep, Hint, Skill, LessonTemplate, LessonReviewQueue

from .utils import generate_remedial_lesson, generate_hint, generate_quiz_item, evaluate_student_answer, NoCurriculumContextError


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


class GenerateModuleLessonDraftView(APIView):
    """
    Triggers RAG AI to generate a lesson draft for a module.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'teacher':
            return Response({'error': 'Unauthorized'}, status=status.HTTP_403_FORBIDDEN)
            
        module_id = request.data.get('module_id')
        focus_context = request.data.get('focus_context', '')
        
        if not module_id:
            return Response({"error": "module_id is required."}, status=status.HTTP_400_BAD_REQUEST)
            
        from sinag_core.models import LessonModule, LessonItem
        from django.shortcuts import get_object_or_404
        
        module = get_object_or_404(LessonModule, id=module_id, class_ref__teacher=request.user)
        skill_name = module.skill.name
        
        from django.db.models import Max
        from .utils import generate_module_lesson_draft
        try:
            lesson_content = generate_module_lesson_draft(skill_name, focus_context)
            
            # Calculate next order
            max_order = LessonItem.objects.filter(module=module).aggregate(Max('order'))['order__max']
            next_order = (max_order or 0) + 1
            
            # Create a pending review item
            item = LessonItem.objects.create(
                module=module,
                type='ai_lesson',
                status='pending_review',
                ai_generated=True,
                title=f"AI Draft: {skill_name}",
                content={'text': lesson_content},
                order=next_order
            )
            
            from api.serializers import LessonItemSerializer
            return Response(LessonItemSerializer(item).data, status=status.HTTP_201_CREATED)
        except Exception as e:
            return Response({"error": f"AI Engine Failed: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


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

class GenerateQuizItemView(APIView):
    """
    Triggers the RAG AI to generate a quiz problem for a specific skill.
    The generated content is automatically sent to the Teacher Review Queue.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        skill_id = request.data.get('skill_id')
        if not skill_id:
            return Response({"error": "skill_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        skill = get_object_or_404(Skill, id=skill_id)

        try:
            quiz_payload = generate_quiz_item(skill.name)
            
            # Send it to the review queue immediately
            template = LessonTemplate.objects.create(
                skill=skill,
                content_payload=quiz_payload,
                tier='low_confidence'  # Always require teacher review for now
            )
            
            queue_item = LessonReviewQueue.objects.create(
                template=template,
                skill=skill,
                tier='low_confidence',
                status='pending'
            )

            return Response({
                "message": "Quiz item generated and sent to review queue.",
                "queue_id": queue_item.id,
                "payload": quiz_payload
            }, status=status.HTTP_201_CREATED)
            
        except NoCurriculumContextError as e:
            return Response({"error": str(e)}, status=status.HTTP_409_CONFLICT)
        except Exception as e:
            return Response({"error": f"AI Engine Failed: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

class AIEvaluateAnswerView(APIView):
    """
    Evaluates a student's math answer using AI, providing semantic correctness and feedback.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'student':
            return Response({"error": "Only students can ask for AI evaluation."}, status=status.HTTP_403_FORBIDDEN)

        step_id = request.data.get('step_id')
        answer = str(request.data.get('answer', '')).strip()

        if not step_id or not answer:
            return Response({"error": "step_id and answer are required."}, status=status.HTTP_400_BAD_REQUEST)

        step = get_object_or_404(ScaffoldedStep, id=step_id)

        try:
            evaluation = evaluate_student_answer(
                problem_text=step.problem.text,
                expected_regex=step.expected_regex,
                student_answer=answer,
                skill_name=step.skill.name
            )
            return Response(evaluation, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({"error": f"AI Engine Failed: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
