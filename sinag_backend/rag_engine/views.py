from django.shortcuts import get_object_or_404
from django.db import transaction
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from rest_framework.permissions import AllowAny

from sinag_core.models import ScaffoldedStep, Hint, Skill, LessonTemplate, LessonReviewQueue

from .utils import generate_remedial_lesson, generate_hint, generate_quiz_item, evaluate_student_answer, NoCurriculumContextError
from api.access import authorized_step


class RetrievalPreviewView(APIView):
    """Read-only curriculum diagnostic. Never invents a student or awards credit."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'admin' and not request.user.is_superuser:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('Only curriculum administrators can preview indexed sources.')
        from rest_framework import serializers
        from .utils import retrieve_relevant_chunks
        query = serializers.CharField(max_length=1000).run_validation(request.data.get('query'))
        grade = serializers.ChoiceField(choices=[7, 8, 9, 10]).run_validation(request.data.get('grade_level'))
        domain = serializers.CharField(max_length=80, allow_blank=True).run_validation(request.data.get('domain', ''))
        try:
            context = retrieve_relevant_chunks(query, grade_level=grade, domain=domain)
        except NoCurriculumContextError as error:
            return Response({'error': str(error)}, status=409)
        except Exception:
            return Response({'error': 'Curriculum retrieval is unavailable. No data was changed.'}, status=503)
        return Response({'context': str(context), **context.metadata, 'read_only': True})


class GenerateLessonView(APIView):
    """
    Endpoint that triggers the RAG AI to generate a custom math lesson.
    Expects a POST request with JSON body containing 'topic' and 'struggle'.
    """
    permission_classes = [permissions.IsAuthenticated]  # Fixed: was AllowAny (security hole)

    def post(self, request):
        topic, struggle, plan = None, None, None
        if request.data.get('attempt_id'):
            from sinag_core.models import QuestLine, QuestAttempt
            from api.completion import readable_attempt
            from rest_framework import serializers
            attempt_id = serializers.UUIDField().run_validation(request.data['attempt_id'])
            owned = get_object_or_404(QuestAttempt, pk=attempt_id, student=request.user)
            attempt = readable_attempt(request.user, owned.quest, attempt_id)
            if attempt.mode == 'assessment' and not attempt.completed_at:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied('Finish the assessment before generating its targeted review.')
            from api.reporting import confirmed_observation
            mistakes = [row for row in attempt.interactions.filter(is_correct=False).select_related('step__skill', 'step__problem') if confirmed_observation(row, attempt)]
            if request.data.get('skill_id'):
                mistakes = [row for row in mistakes if str(row.step.skill_id) == str(request.data['skill_id'])]
            if not mistakes:
                return Response({'error': 'No recorded mistakes are available for targeted review in this run.'}, status=400)
            from api.remediation import create_plan, skill_evidence
            plan = create_plan(request.user, attempt.pk, mistakes[0].step.skill_id)
            topic = plan.skill.name
            struggle = skill_evidence(attempt, plan.skill_id)['evidence']

        if not topic or not struggle:
            return Response(
                {"error": "Open targeted review from a completed assessment with recorded mistakes."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            from .utils import bounded_text, generation_metadata
            lesson_content = plan.explanation or generate_remedial_lesson(topic, struggle,
                grade_level=plan.skill.grade_level, domain=plan.skill.domain)
            bounded_text(lesson_content)
            # Recheck enrollment/access after the provider call; no explanation awards credit.
            from api.remediation import source_context
            from sinag_core.models import Class, RemediationPlan
            with transaction.atomic():
                Class.objects.select_for_update().get(pk=plan.source_attempt.class_ref_id)
                plan = RemediationPlan.objects.select_for_update().get(pk=plan.pk)
                source_context(request.user, plan.source_attempt)
                if not plan.explanation:
                    plan.explanation = lesson_content
                    plan.generation_metadata = {**plan.generation_metadata, **generation_metadata(lesson_content, plan.skill)}
                    plan.save(update_fields=['explanation', 'generation_metadata'])
                lesson_content = plan.explanation
            return Response({"topic": topic, "lesson": lesson_content, 'plan_id': str(plan.pk), 'advisory': True}, status=status.HTTP_200_OK)
        except NoCurriculumContextError as e:
            return Response({"error": str(e)}, status=status.HTTP_409_CONFLICT)
        except Exception:
            return Response(
                {"error": "AI explanation is unavailable. Your recorded plan remains available for teacher-approved practice."},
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
            lesson_content = generate_module_lesson_draft(skill_name, str(focus_context)[:2000],
                grade_level=module.skill.grade_level, domain=module.skill.domain)
            from verification_engine.publication import validated_lesson
            from .utils import generation_metadata
            title, content = validated_lesson(f"AI Draft: {skill_name}", {'text': lesson_content})

            # Calculate next order
            with transaction.atomic():
                module = get_object_or_404(LessonModule.objects.select_for_update(), pk=module.pk, class_ref__teacher=request.user)
                if module.skill.grade_level != module.class_ref.grade_level:
                    from rest_framework.exceptions import ValidationError
                    raise ValidationError('Module skill does not match the class grade.')
                max_order = LessonItem.objects.filter(module=module).aggregate(Max('order'))['order__max']
                item = LessonItem.objects.create(module=module, type='ai_lesson', status='pending_review', ai_generated=True,
                    title=title, content=content, order=(max_order or 0)+1, generation_metadata=generation_metadata(lesson_content, module.skill))

            from api.serializers import LessonItemSerializer
            return Response(LessonItemSerializer(item).data, status=status.HTTP_201_CREATED)
        except NoCurriculumContextError as error:
            return Response({'error': str(error)}, status=409)
        except Exception:
            return Response({'error': 'AI lesson drafting failed. No lesson was published.'}, status=503)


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

        from django.db import transaction
        from rest_framework import serializers
        from rest_framework.exceptions import ValidationError
        from sinag_core.models import QuestAttempt, Class, SinagUser
        from api.completion import validate_attempt
        from api.events import EventConflict
        from api.rewards import post_reward
        if not request.data.get('attempt_id'):
            authorized_step(request.user, step_id, request.data.get('completion_item_id'))
        event_id = serializers.UUIDField().run_validation(request.data.get('event_id'))
        attempt_id = serializers.UUIDField().run_validation(request.data.get('attempt_id'))
        run = get_object_or_404(QuestAttempt, pk=attempt_id, student=request.user)
        step = authorized_step(request.user, step_id, request.data.get('completion_item_id'), run.assignment_id)

        def existing_response():
            hint = Hint.objects.filter(event_id=event_id).first()
            if not hint:
                return None
            if hint.student_id != request.user.pk or hint.attempt_id != run.pk or hint.step_id != step.pk:
                raise EventConflict()
            validate_attempt(request.user, step, run.pk, request.data.get('completion_item_id'), replay=True)
            return Response({'hint_id': str(hint.pk), 'hint_text': hint.hint_text,
                'current_xp': SinagUser.objects.get(pk=request.user.pk).current_xp})

        with transaction.atomic():
            Class.objects.select_for_update().get(pk=run.class_ref_id)
            user = SinagUser.objects.select_for_update().get(pk=request.user.pk)
            replay = existing_response()
            if replay:
                return replay
            validate_attempt(user, step, run.pk, request.data.get('completion_item_id'))
            if not user.unlimited_xp and user.current_xp < self.HINT_XP_COST:
                raise ValidationError('Not enough spendable XP for a hint.')
        # Slow generation runs outside locks. Access, time and balance are rechecked below.
        try:
            hint_text = generate_hint(problem_text=step.problem.text, step_regex=step.expected_regex,
                step_order=step.step_order, skill_name=step.skill.name, grade_level=step.skill.grade_level, domain=step.skill.domain)
            from .utils import bounded_text, generation_metadata
            bounded_text(hint_text, 1500)
        except NoCurriculumContextError as e:
            return Response({'error': str(e)}, status=409)
        except Exception:
            return Response({'error': 'AI Hint Engine failed. No XP was charged.'}, status=500)
        with transaction.atomic():
            Class.objects.select_for_update().get(pk=run.class_ref_id)
            user = SinagUser.objects.select_for_update().get(pk=request.user.pk)
            replay = existing_response()
            if replay:
                return replay
            step.refresh_from_db()
            attempt = validate_attempt(user, step, run.pk, request.data.get('completion_item_id'))
            from django.db import IntegrityError
            try:
                with transaction.atomic():
                    hint = Hint.objects.create(student=user, attempt=attempt, step=step, event_id=event_id,
                        generation_metadata=generation_metadata(hint_text, step.skill),
                        hint_text=hint_text, hint_order=Hint.objects.filter(student=user, attempt=attempt, step=step).count() + 1,
                        xp_cost=0 if user.unlimited_xp else self.HINT_XP_COST)
            except IntegrityError:
                if Hint.objects.filter(event_id=event_id).exists():
                    raise EventConflict()
                raise
            post_reward(user, f'hint:{event_id}', -hint.xp_cost, 'hint', metadata={
                'attempt_id': str(attempt.pk), 'event_id': str(event_id), 'step_id': str(step.pk)})
            return Response({'hint_id': str(hint.pk), 'hint_text': hint.hint_text, 'current_xp': user.current_xp}, status=201)

class GenerateQuizItemView(APIView):
    """
    Triggers the RAG AI to generate a quiz problem for a specific skill.
    The generated content is automatically sent to the Teacher Review Queue.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'teacher':
            return Response({'error': 'Only teachers can create quiz drafts.'}, status=403)
        skill_id = request.data.get('skill_id')
        if not skill_id:
            return Response({"error": "skill_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        skill = get_object_or_404(Skill, id=skill_id)
        from verification_engine.publication import draft_class
        classroom = draft_class(request.user, request.data.get('class_id'), skill)

        try:
            quiz_payload = generate_quiz_item(skill.name, grade_level=skill.grade_level, domain=skill.domain)
            from .utils import generation_metadata
            from verification_engine.publication import normalized_payload
            metadata = generation_metadata(quiz_payload, skill)
            quiz_payload = normalized_payload(quiz_payload, skill)

            with transaction.atomic():
                if classroom:
                    from sinag_core.models import Class
                    classroom = get_object_or_404(Class.objects.select_for_update(), pk=classroom.pk, teacher=request.user)
                    if classroom.grade_level != skill.grade_level:
                        from rest_framework.exceptions import ValidationError
                        raise ValidationError('The class grade changed. Reload before drafting.')
                # Send it to the review queue immediately
                template = LessonTemplate.objects.create(
                    created_by=request.user,
                    target_class=classroom,
                    skill=skill,
                    content_payload=quiz_payload,
                    generation_metadata=metadata,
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
        except Exception:
            return Response({'error': 'AI quiz drafting failed. No quiz was published.'}, status=503)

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

        step = authorized_step(request.user, step_id, request.data.get('completion_item_id'))

        from sinag_core.models import QuestAttempt
        from api.completion import readable_attempt
        from rest_framework import serializers
        attempt_id = serializers.UUIDField().run_validation(request.data.get('attempt_id'))
        run = readable_attempt(request.user, step.problem.quest, attempt_id)
        if str(step.pk) not in run.step_ids or not run.interactions.filter(user=request.user, step=step).exists() or (run.mode == 'assessment' and not run.completed_at):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('AI feedback is available after a practice answer or a completed assessment.')
        try:
            snapshot = next((row for row in run.content_snapshot if str(row['id']) == str(step.pk)), None)
            evaluation = evaluate_student_answer(
                problem_text=snapshot['problem__text'] if snapshot else step.problem.text,
                expected_regex=snapshot['expected_regex'] if snapshot else step.expected_regex,
                student_answer=answer,
                skill_name=step.skill.name
            )
            return Response({'feedback': evaluation, 'authoritative_grade': False}, status=status.HTTP_200_OK)
        except Exception:
            return Response({'error': 'AI advisory feedback is unavailable. The server grade has not changed.'}, status=503)
