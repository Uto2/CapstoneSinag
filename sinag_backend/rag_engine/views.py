from django.shortcuts import get_object_or_404
from django.db import transaction
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from rest_framework.permissions import AllowAny
from rest_framework.throttling import ScopedRateThrottle

from sinag_core.models import ScaffoldedStep, Hint, Skill, LessonTemplate, LessonReviewQueue

from .utils import (
    generate_remedial_lesson,
    generate_hint,
    generate_quiz_item,
    refine_module_lesson_draft,
    refine_quiz_draft,
    evaluate_student_answer,
    NoCurriculumContextError,
)
from api.access import authorized_step
from admin_engine.subscriptions import SubscriptionLimitError


class RetrievalPreviewView(APIView):
    """Read-only curriculum diagnostic. Never invents a student or awards credit."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'admin' and not request.user.is_superuser:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('Only curriculum administrators can preview indexed sources.')
        from rest_framework import serializers
        from .utils import retrieve_relevant_chunks, _context

        skill_id = request.data.get('skill_id')
        if skill_id:
            skill_uuid = serializers.UUIDField().run_validation(skill_id)
            skill = get_object_or_404(Skill, pk=skill_uuid)
            try:
                context = _context(
                    skill.name,
                    skill.grade_level,
                    skill.domain or '',
                    deped_code=skill.deped_code or '',
                    check_quota=False,
                )
            except NoCurriculumContextError as error:
                return Response({'error': str(error)}, status=409)
            except Exception:
                return Response({'error': 'Curriculum retrieval is unavailable. No data was changed.'}, status=503)
            return Response({
                'context': str(context),
                **context.metadata,
                'skill': {
                    'id': str(skill.pk),
                    'name': skill.name,
                    'deped_code': skill.deped_code or '',
                    'grade_level': skill.grade_level,
                    'domain': skill.domain or '',
                    'term_number': skill.term_number,
                },
                'read_only': True,
            })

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
        except SubscriptionLimitError:
            raise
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
    Always saves in status='pending_review' requiring explicit teacher approval.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'ai_generation'

    def post(self, request):
        if request.user.role != 'teacher':
            return Response({'error': 'Unauthorized'}, status=status.HTTP_403_FORBIDDEN)

        module_id = request.data.get('module_id')
        focus_context = request.data.get('focus_context', '')

        if not module_id:
            return Response({"error": "module_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        from sinag_core.models import LessonModule, LessonItem
        from rest_framework import serializers
        module_id = serializers.UUIDField().run_validation(module_id)

        module = get_object_or_404(LessonModule.objects.select_related('skill', 'class_ref'), id=module_id, class_ref__teacher=request.user)
        skill_name = module.skill.name

        from django.db.models import Max
        from .utils import generate_module_lesson_draft, generation_metadata
        from verification_engine.publication import validated_lesson
        from rest_framework.exceptions import ValidationError
        try:
            lesson_content = generate_module_lesson_draft(
                skill_name,
                str(focus_context)[:2000],
                grade_level=module.skill.grade_level,
                domain=module.skill.domain,
                deped_code=module.skill.deped_code or '',
            )
            title, content = validated_lesson(f"AI Draft: {skill_name}", {'text': lesson_content})
            meta = {
                **generation_metadata(lesson_content, module.skill),
                'focus_context': str(focus_context)[:500],
                'revision_history': [],
            }

            # Calculate next order
            with transaction.atomic():
                module = get_object_or_404(LessonModule.objects.select_for_update(), pk=module.pk, class_ref__teacher=request.user)
                if module.skill.grade_level != module.class_ref.grade_level:
                    raise ValidationError('Module skill does not match the class grade.')
                max_order = LessonItem.objects.filter(module=module).aggregate(Max('order'))['order__max']
                item = LessonItem.objects.create(
                    module=module,
                    type='ai_lesson',
                    status='pending_review',
                    ai_generated=True,
                    title=title,
                    content=content,
                    order=(max_order or 0) + 1,
                    generation_metadata=meta,
                )

            from api.serializers import LessonItemSerializer
            return Response(LessonItemSerializer(item, context={'request': request}).data, status=status.HTTP_201_CREATED)
        except (ValidationError, SubscriptionLimitError):
            raise
        except NoCurriculumContextError as error:
            return Response({'error': str(error)}, status=409)
        except Exception:
            return Response({'error': 'AI lesson drafting failed. No lesson was published.'}, status=503)


class RefineModuleLessonDraftView(APIView):
    """
    Conversational AI Co-Pilot refinement for a module lesson.
    - If the source item is already 'published' (or is a manual 'note'), creates a NEW
      'pending_review' 'ai_lesson' draft clone in the same module so live students are
      never disrupted while the teacher iterates and reviews.
    - If the source item is an unpublished 'ai_lesson' draft, snapshots previous content
      into generation_metadata['revision_history'] (max 10) for 1-tap Undo and keeps
      status strictly 'pending_review' with reviewed_by=None, reviewed_at=None.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'ai_generation'

    def post(self, request):
        if request.user.role != 'teacher':
            return Response({'error': 'Only teachers can refine lesson drafts.'}, status=status.HTTP_403_FORBIDDEN)

        from rest_framework import serializers
        from rest_framework.exceptions import ValidationError
        from sinag_core.models import LessonModule, LessonItem
        from verification_engine.publication import validated_lesson
        from .utils import generation_metadata
        from django.db.models import Max

        if not request.data.get('item_id'):
            return Response({'error': 'item_id is required.'}, status=status.HTTP_400_BAD_REQUEST)
        instruction = str(request.data.get('instruction') or '').strip()
        if not instruction:
            return Response({'error': 'Provide an adjustment instruction for SINAG AI.'}, status=status.HTTP_400_BAD_REQUEST)
        if len(instruction) > 2000:
            return Response({'error': 'Instruction must be 2000 characters or fewer.'}, status=status.HTTP_400_BAD_REQUEST)

        item_id = serializers.UUIDField().run_validation(request.data.get('item_id'))
        source_item = get_object_or_404(
            LessonItem.objects.select_related('module__class_ref', 'module__skill'),
            pk=item_id,
            module__class_ref__teacher=request.user,
        )
        if source_item.type not in ('ai_lesson', 'note'):
            raise ValidationError('Only reading notes or AI lesson drafts can be refined with the Lesson Co-Pilot.')

        skill = source_item.module.skill
        current_text = str((source_item.content or {}).get('text') or '')
        existing_meta = source_item.generation_metadata if isinstance(source_item.generation_metadata, dict) else {}
        existing_history = existing_meta.get('revision_history') if isinstance(existing_meta.get('revision_history'), list) else []

        try:
            refined = refine_module_lesson_draft(
                skill.name,
                source_item.title,
                current_text,
                instruction,
                history=existing_history,
                grade_level=skill.grade_level,
                domain=skill.domain,
                deped_code=skill.deped_code or '',
            )
            new_title, new_content = validated_lesson(refined['title'], {'text': refined['text']})
            change_summary = refined['change_summary']

            with transaction.atomic():
                module = get_object_or_404(
                    LessonModule.objects.select_for_update(),
                    pk=source_item.module_id,
                    class_ref__teacher=request.user,
                )
                locked_item = get_object_or_404(LessonItem.objects.select_for_update(), pk=source_item.pk, module=module)
                if module.skill.grade_level != module.class_ref.grade_level:
                    raise ValidationError('Module skill does not match the class grade.')

                should_clone = (
                    locked_item.status == 'published'
                    or locked_item.type != 'ai_lesson'
                    or bool(request.data.get('clone_as_draft'))
                )
                locked_text = str((locked_item.content or {}).get('text') or '')
                snapshot_entry = {
                    'instruction': instruction,
                    'change_summary': change_summary,
                    'previous_title': locked_item.title,
                    'previous_text': locked_text,
                    'timestamp': timezone.now().isoformat(),
                }

                if should_clone:
                    max_order = LessonItem.objects.filter(module=module).aggregate(Max('order'))['order__max']
                    clone_title = new_title
                    if clone_title == locked_item.title:
                        clone_title = f"AI Draft: {new_title}"[:200]
                    meta = {
                        **generation_metadata(refined, module.skill),
                        'cloned_from_item_id': str(locked_item.pk),
                        'cloned_from_title': locked_item.title,
                        'last_change_summary': change_summary,
                        'revision_history': [snapshot_entry],
                    }
                    target_item = LessonItem.objects.create(
                        module=module,
                        type='ai_lesson',
                        status='pending_review',
                        ai_generated=True,
                        reviewed_by=None,
                        reviewed_at=None,
                        title=clone_title,
                        content=new_content,
                        order=(max_order or 0) + 1,
                        generation_metadata=meta,
                    )
                else:
                    locked_meta = locked_item.generation_metadata if isinstance(locked_item.generation_metadata, dict) else {}
                    locked_hist = locked_meta.get('revision_history') if isinstance(locked_meta.get('revision_history'), list) else []
                    updated_history = (locked_hist + [snapshot_entry])[-10:]
                    locked_item.title = new_title
                    locked_item.content = new_content
                    locked_item.status = 'pending_review'
                    locked_item.ai_generated = True
                    locked_item.reviewed_by = None
                    locked_item.reviewed_at = None
                    locked_item.generation_metadata = {
                        **locked_meta,
                        **generation_metadata(refined, module.skill),
                        'last_change_summary': change_summary,
                        'revision_history': updated_history,
                    }
                    locked_item.save(update_fields=[
                        'title', 'content', 'status', 'ai_generated',
                        'reviewed_by', 'reviewed_at', 'generation_metadata',
                    ])
                    target_item = locked_item

            from api.serializers import LessonItemSerializer
            return Response({
                'item': LessonItemSerializer(target_item, context={'request': request}).data,
                'cloned_from_published': should_clone,
                'change_summary': change_summary,
            }, status=status.HTTP_201_CREATED if should_clone else status.HTTP_200_OK)
        except (ValidationError, SubscriptionLimitError):
            raise
        except NoCurriculumContextError as error:
            return Response({'error': str(error)}, status=409)
        except Exception:
            return Response({'error': 'AI lesson refinement failed. Your existing content was not changed.'}, status=503)


class UndoModuleLessonRevisionView(APIView):
    """
    Deterministic 1-tap Undo for an AI lesson draft revision.
    Restores the previous title/text snapshot and keeps status='pending_review'.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'teacher':
            return Response({'error': 'Only teachers can undo lesson revisions.'}, status=status.HTTP_403_FORBIDDEN)
        if not request.data.get('item_id'):
            return Response({'error': 'item_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        from rest_framework import serializers
        from rest_framework.exceptions import ValidationError
        from sinag_core.models import LessonItem
        from verification_engine.publication import validated_lesson

        item_id = serializers.UUIDField().run_validation(request.data.get('item_id'))
        with transaction.atomic():
            item = get_object_or_404(
                LessonItem.objects.select_for_update(),
                pk=item_id,
                module__class_ref__teacher=request.user,
            )
            if item.status == 'published':
                raise ValidationError('Unpublish this lesson before reverting its content.')
            if item.type != 'ai_lesson':
                raise ValidationError('Only AI lesson drafts maintain AI revision history.')
            meta = dict(item.generation_metadata or {})
            history = list(meta.get('revision_history') or [])
            if not history:
                raise ValidationError('No previous AI revision is available to undo.')
            last = history.pop()
            restored_title, restored_content = validated_lesson(
                last.get('previous_title') or item.title,
                {'text': last.get('previous_text') or ''},
            )
            meta['revision_history'] = history
            meta['last_change_summary'] = history[-1].get('change_summary') if history else None
            item.title = restored_title
            item.content = restored_content
            item.status = 'pending_review'
            item.reviewed_by = None
            item.reviewed_at = None
            item.generation_metadata = meta
            item.save(update_fields=['title', 'content', 'status', 'reviewed_by', 'reviewed_at', 'generation_metadata'])

        from api.serializers import LessonItemSerializer
        return Response({
            'item': LessonItemSerializer(item, context={'request': request}).data,
            'restored_from_instruction': last.get('instruction', ''),
        }, status=status.HTTP_200_OK)


class GenerateHintView(APIView):
    """
    Generates a personalized hint for a specific math step and deducts XP.
    Uses teacher-approved static hints first when available on the step.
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

        static_hint_text = None
        with transaction.atomic():
            Class.objects.select_for_update().get(pk=run.class_ref_id)
            user = SinagUser.objects.select_for_update().get(pk=request.user.pk)
            replay = existing_response()
            if replay:
                return replay
            validate_attempt(user, step, run.pk, request.data.get('completion_item_id'))
            if not user.unlimited_xp and user.current_xp < self.HINT_XP_COST:
                raise ValidationError('Not enough spendable XP for a hint.')
            used_count = Hint.objects.filter(student=user, attempt=run, step=step).count()
            static_hints = list(Hint.objects.filter(step=step, student__isnull=True, attempt__isnull=True).order_by('hint_order', 'pk'))
            if used_count < len(static_hints):
                static_hint_text = static_hints[used_count].hint_text

        # Slow generation runs outside locks. Access, time and balance are rechecked below.
        from .utils import bounded_text, generation_metadata
        if static_hint_text:
            hint_text = static_hint_text
            hint_meta = {'origin': 'teacher_approved_static_hint', 'skill_id': str(step.skill_id)}
        else:
            try:
                hint_text = generate_hint(problem_text=step.problem.text, step_regex=step.expected_regex,
                    step_order=step.step_order, skill_name=step.skill.name, grade_level=step.skill.grade_level, domain=step.skill.domain)
                bounded_text(hint_text, 1500)
                hint_meta = generation_metadata(hint_text, step.skill)
            except SubscriptionLimitError:
                raise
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
                        generation_metadata=hint_meta,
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
    Triggers the RAG AI to generate a quiz (1-20 problems) for a specific skill.
    The generated content is automatically sent to the Teacher Review Queue.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'ai_generation'

    def post(self, request):
        if request.user.role != 'teacher':
            return Response({'error': 'Only teachers can create quiz drafts.'}, status=403)

        from rest_framework import serializers
        from rest_framework.exceptions import ValidationError
        from sinag_core.models import LessonModule
        from verification_engine.publication import MAX_FIXED_QUIZ_PROBLEMS, draft_class, normalized_payload

        module_id = request.data.get('module_id')
        target_module = None
        if module_id:
            module_uuid = serializers.UUIDField().run_validation(module_id)
            target_module = get_object_or_404(
                LessonModule.objects.select_related('class_ref', 'skill'),
                pk=module_uuid,
                class_ref__teacher=request.user,
            )

        skill_id = request.data.get('skill_id')
        if not skill_id and target_module:
            skill = target_module.skill
        elif skill_id:
            skill = get_object_or_404(Skill, id=skill_id)
        else:
            return Response({"error": "skill_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        class_id = request.data.get('class_id') or (str(target_module.class_ref_id) if target_module else None)
        classroom = draft_class(request.user, class_id, skill)
        if target_module and classroom and target_module.class_ref_id != classroom.pk:
            raise ValidationError('Selected module does not belong to the target class.')

        gen_kwargs = {'grade_level': skill.grade_level, 'domain': skill.domain, 'question_count': 5}
        if 'question_count' in request.data and request.data.get('question_count') is not None:
            raw_count = request.data.get('question_count')
            if isinstance(raw_count, bool) or isinstance(raw_count, float):
                raise ValidationError({'question_count': f'Enter a whole number of questions between 1 and {MAX_FIXED_QUIZ_PROBLEMS}.'})
            if isinstance(raw_count, str):
                cleaned_count = raw_count.strip()
                if not cleaned_count:
                    raise ValidationError({'question_count': f'Enter how many questions to generate (1 to {MAX_FIXED_QUIZ_PROBLEMS}).'})
                if cleaned_count.startswith('-'):
                    raise ValidationError({'question_count': 'Minimum is 1 question.'})
                if not cleaned_count.isdigit():
                    raise ValidationError({'question_count': f'Enter a whole number of questions between 1 and {MAX_FIXED_QUIZ_PROBLEMS}.'})
                parsed_count = int(cleaned_count)
            elif isinstance(raw_count, int):
                parsed_count = raw_count
            else:
                raise ValidationError({'question_count': f'Enter a whole number of questions between 1 and {MAX_FIXED_QUIZ_PROBLEMS}.'})
            if parsed_count < 1:
                raise ValidationError({'question_count': 'Minimum is 1 question.'})
            if parsed_count > MAX_FIXED_QUIZ_PROBLEMS:
                raise ValidationError({'question_count': f'Maximum is {MAX_FIXED_QUIZ_PROBLEMS} questions per quiz draft.'})
            gen_kwargs['question_count'] = parsed_count
        if request.data.get('question_format'):
            gen_kwargs['question_format'] = serializers.ChoiceField(choices=['mixed', 'multiple_choice', 'scaffolded']).run_validation(request.data.get('question_format'))
        else:
            gen_kwargs['question_format'] = 'multiple_choice'
        if request.data.get('difficulty'):
            gen_kwargs['difficulty'] = serializers.ChoiceField(choices=['easy', 'average', 'challenging']).run_validation(request.data.get('difficulty'))
        if request.data.get('focus_context'):
            gen_kwargs['focus_context'] = serializers.CharField(max_length=2000, allow_blank=True).run_validation(request.data.get('focus_context'))
        if skill.deped_code:
            gen_kwargs['deped_code'] = skill.deped_code

        try:
            quiz_payload = generate_quiz_item(skill.name, **gen_kwargs)
            from .utils import generation_metadata
            metadata = {
                **generation_metadata(quiz_payload, skill),
                'revision_history': [],
                'requested_question_count': gen_kwargs.get('question_count', 1),
                'requested_question_format': gen_kwargs.get('question_format', 'multiple_choice'),
                'requested_difficulty': gen_kwargs.get('difficulty', 'average'),
            }
            if target_module:
                metadata['target_module_id'] = str(target_module.pk)
                metadata['target_module_title'] = target_module.title
            if request.data.get('focus_context'):
                metadata['focus_context'] = str(request.data.get('focus_context'))[:500]
            quiz_payload = normalized_payload(quiz_payload, skill)

            with transaction.atomic():
                if classroom:
                    from sinag_core.models import Class
                    classroom = get_object_or_404(Class.objects.select_for_update(), pk=classroom.pk, teacher=request.user)
                    if classroom.grade_level != skill.grade_level:
                        raise ValidationError('The class grade changed. Reload before drafting.')
                if target_module:
                    target_module = get_object_or_404(
                        LessonModule.objects.select_for_update(),
                        pk=target_module.pk,
                        class_ref__teacher=request.user,
                    )
                # Send it to the review queue immediately
                template = LessonTemplate.objects.create(
                    created_by=request.user,
                    target_class=classroom,
                    skill=skill,
                    content_payload=quiz_payload,
                    generation_metadata=metadata,
                    tier='low_confidence'  # Always require teacher review
                )

                queue_item = LessonReviewQueue.objects.create(
                    template=template,
                    skill=skill,
                    tier='low_confidence',
                    status='pending'
                )

            from api.serializers import LessonReviewQueueSerializer
            return Response({
                "message": "Quiz item generated and sent to review queue.",
                "queue_id": queue_item.id,
                "payload": quiz_payload,
                "queue_item": LessonReviewQueueSerializer(queue_item, context={'request': request}).data,
            }, status=status.HTTP_201_CREATED)

        except (ValidationError, SubscriptionLimitError):
            raise
        except NoCurriculumContextError as e:
            return Response({"error": str(e)}, status=status.HTTP_409_CONFLICT)
        except Exception:
            import logging
            logging.getLogger(__name__).exception('AI quiz drafting failed for skill=%s', skill.pk)
            return Response({'error': 'AI quiz drafting failed. No quiz was published.'}, status=503)


class RefineQuizDraftView(APIView):
    """
    Conversational AI Co-Pilot refinement for a pending quiz draft in the Teacher Review Queue.
    Snapshots previous payload for 1-tap Undo and keeps queue.status strictly 'pending'.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'ai_generation'

    def post(self, request):
        if request.user.role != 'teacher':
            return Response({'error': 'Only teachers can refine quiz drafts.'}, status=status.HTTP_403_FORBIDDEN)

        if not request.data.get('queue_id'):
            return Response({'error': 'queue_id is required.'}, status=status.HTTP_400_BAD_REQUEST)
        instruction = str(request.data.get('instruction') or '').strip()
        if not instruction:
            return Response({'error': 'Provide an adjustment instruction for SINAG AI.'}, status=status.HTTP_400_BAD_REQUEST)
        if len(instruction) > 2000:
            return Response({'error': 'Instruction must be 2000 characters or fewer.'}, status=status.HTTP_400_BAD_REQUEST)

        from rest_framework import serializers
        from rest_framework.exceptions import ValidationError
        from verification_engine.publication import locked_draft, normalized_payload
        from .utils import generation_metadata
        import copy

        queue_id = serializers.UUIDField().run_validation(request.data.get('queue_id'))
        queue = get_object_or_404(
            LessonReviewQueue.objects.select_related('template__skill', 'template__remediation'),
            pk=queue_id,
            template__created_by=request.user,
        )
        template = queue.template
        if (template.generation_metadata or {}).get('tiered_pool'):
            return Response({'error':'Use the adaptive pool editor or queue a new tiered request; fixed-quiz refinement cannot change adaptive metadata.'},status=400)
        if queue.status != 'pending' or template.published_quest_id:
            raise ValidationError('Only pending, unapproved quiz drafts can be refined.')

        skill = template.skill
        current_payload = copy.deepcopy(template.content_payload or {})
        existing_meta = template.generation_metadata if isinstance(template.generation_metadata, dict) else {}
        existing_history = existing_meta.get('revision_history') if isinstance(existing_meta.get('revision_history'), list) else []

        avoid = []
        single_problem_only = bool(template.remediation_id)
        if template.remediation_id:
            from api.remediation import exposed_questions, current_templates
            avoid = list(exposed_questions(template.remediation))
            if template.purpose == 'followup':
                practice = current_templates(template.remediation)['practice']
                if practice:
                    avoid.append((practice.content_payload or {}).get('problem_text', ''))

        try:
            refined = refine_quiz_draft(
                skill.name,
                current_payload,
                instruction,
                history=existing_history,
                grade_level=skill.grade_level,
                domain=skill.domain,
                deped_code=skill.deped_code or '',
                avoid_problems=avoid,
                single_problem_only=single_problem_only,
            )
            change_summary = (getattr(refined, 'metadata', None) or {}).get('change_summary') or 'Updated quiz draft based on teacher instructions.'
            new_payload = normalized_payload(dict(refined), skill)

            with transaction.atomic():
                locked_queue, locked_template = locked_draft(request.user, queue.pk)
                if locked_queue.status != 'pending' or locked_template.published_quest_id:
                    raise ValidationError('Only pending, unapproved quiz drafts can be refined.')
                if locked_template.remediation_id:
                    if new_payload.get('problems') and len(new_payload['problems']) != 1:
                        raise ValidationError('Targeted remediation drafts must contain exactly one problem.')
                    from api.remediation import validate_followup_payload
                    validate_followup_payload(locked_template.remediation, new_payload, locked_template.purpose)

                locked_meta = dict(locked_template.generation_metadata or {})
                locked_hist = list(locked_meta.get('revision_history') or [])
                snapshot_entry = {
                    'instruction': instruction,
                    'change_summary': change_summary,
                    'previous_payload': copy.deepcopy(locked_template.content_payload),
                    'timestamp': timezone.now().isoformat(),
                }
                updated_history = (locked_hist + [snapshot_entry])[-10:]
                # Preserve target_module_id and other creation flags across refinements
                preserved_keys = {k: v for k, v in locked_meta.items() if k in ('target_module_id', 'target_module_title', 'focus_context')}
                locked_template.content_payload = new_payload
                locked_template.generation_metadata = {
                    **locked_meta,
                    **generation_metadata(refined, skill),
                    **preserved_keys,
                    'last_change_summary': change_summary,
                    'revision_history': updated_history,
                }
                locked_template.save(update_fields=['content_payload', 'generation_metadata'])
                locked_queue.status = 'pending'
                locked_queue.reviewed_by = None
                locked_queue.save(update_fields=['status', 'reviewed_by'])

            from api.serializers import LessonReviewQueueSerializer
            locked_queue.refresh_from_db()
            return Response({
                'queue_item': LessonReviewQueueSerializer(locked_queue, context={'request': request}).data,
                'payload': new_payload,
                'change_summary': change_summary,
            }, status=status.HTTP_200_OK)
        except (ValidationError, SubscriptionLimitError):
            raise
        except NoCurriculumContextError as error:
            return Response({'error': str(error)}, status=409)
        except Exception:
            return Response({'error': 'AI quiz refinement failed. Your pending quiz draft was not changed.'}, status=503)


class UndoQuizDraftView(APIView):
    """
    Deterministic 1-tap Undo for a pending quiz draft in the Teacher Review Queue.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'teacher':
            return Response({'error': 'Only teachers can undo quiz draft revisions.'}, status=status.HTTP_403_FORBIDDEN)
        if not request.data.get('queue_id'):
            return Response({'error': 'queue_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        from rest_framework import serializers
        from rest_framework.exceptions import ValidationError
        from verification_engine.publication import locked_draft, normalized_payload

        queue_id = serializers.UUIDField().run_validation(request.data.get('queue_id'))
        with transaction.atomic():
            locked_queue, locked_template = locked_draft(request.user, queue_id)
            if locked_queue.status != 'pending' or locked_template.published_quest_id:
                raise ValidationError('Only pending, unapproved quiz drafts can be undone.')
            meta = dict(locked_template.generation_metadata or {})
            history = list(meta.get('revision_history') or [])
            if not history:
                raise ValidationError('No previous AI revision is available to undo.')
            last = history.pop()
            restored = normalized_payload(last.get('previous_payload') or {}, locked_template.skill)
            if locked_template.remediation_id:
                from api.remediation import validate_followup_payload
                validate_followup_payload(locked_template.remediation, restored, locked_template.purpose)
            meta['revision_history'] = history
            meta['last_change_summary'] = history[-1].get('change_summary') if history else None
            locked_template.content_payload = restored
            locked_template.generation_metadata = meta
            locked_template.save(update_fields=['content_payload', 'generation_metadata'])
            locked_queue.status = 'pending'
            locked_queue.reviewed_by = None
            locked_queue.save(update_fields=['status', 'reviewed_by'])

        from api.serializers import LessonReviewQueueSerializer
        locked_queue.refresh_from_db()
        return Response({
            'queue_item': LessonReviewQueueSerializer(locked_queue, context={'request': request}).data,
            'payload': restored,
            'restored_from_instruction': last.get('instruction', ''),
        }, status=status.HTTP_200_OK)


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
        except SubscriptionLimitError:
            raise
        except Exception:
            return Response({'error': 'AI advisory feedback is unavailable. The server grade has not changed.'}, status=503)
