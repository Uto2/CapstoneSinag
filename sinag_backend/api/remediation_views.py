from django.shortcuts import get_object_or_404
from rest_framework import permissions, viewsets, serializers
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError
from sinag_core.models import RemediationPlan, QuestAttempt, LessonTemplate
from .remediation import (create_plan, source_context, skill_evidence, plan_data,
    generate_drafts, release_plan, attach_approved_practice, submit_plan_drafts)


class RemediationViewSet(viewsets.GenericViewSet):
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        plans = RemediationPlan.objects.select_related('source_attempt__student', 'source_attempt__class_ref__teacher',
            'source_attempt__quest', 'skill', 'micro_skill', 'practice_assignment__quest', 'followup_assignment__quest',
            'practice_attempt', 'followup_attempt').order_by('-created_at')
        if user.role == 'student':
            return plans.filter(source_attempt__student=user)
        if user.role == 'teacher':
            return plans.filter(source_attempt__class_ref__teacher=user)
        raise PermissionDenied('Only students and their class teachers can access remediation.')

    def checked_plan(self):
        serializers.UUIDField().run_validation(self.kwargs.get('pk'))
        plan = self.get_object()
        source_context(self.request.user, plan.source_attempt)
        return plan

    def list(self, request):
        plans = self.get_queryset()
        if request.query_params.get('class_id'):
            plans = plans.filter(source_attempt__class_ref_id=serializers.UUIDField().run_validation(request.query_params['class_id']))
        if request.query_params.get('attempt_id'):
            plans = plans.filter(source_attempt_id=serializers.UUIDField().run_validation(request.query_params['attempt_id']))
        if request.query_params.get('student_id'):
            plans = plans.filter(source_attempt__student_id=serializers.UUIDField().run_validation(request.query_params['student_id']))
        result = []
        for plan in plans[:100]:
            try:
                source_context(request.user, plan.source_attempt)
            except (PermissionDenied, ValidationError):
                continue
            result.append(plan_data(plan, request.user))
        return Response(result)

    def retrieve(self, request, pk=None):
        return Response(plan_data(self.checked_plan(), request.user))

    def create(self, request):
        plan = create_plan(request.user, request.data.get('attempt_id'), request.data.get('skill_id'))
        return Response(plan_data(plan, request.user), status=201)

    @action(detail=False, methods=['get'])
    def candidates(self, request):
        if request.user.role != 'teacher':
            raise PermissionDenied('Only teachers can inspect class assessment evidence.')
        runs = QuestAttempt.objects.filter(class_ref__teacher=request.user, mode='assessment',
            state='finalized', completed_at__isnull=False).select_related('student', 'class_ref__teacher', 'quest__skill').order_by('-completed_at')
        if request.query_params.get('class_id'):
            runs = runs.filter(class_ref_id=serializers.UUIDField().run_validation(request.query_params['class_id']))
        if request.query_params.get('student_id'):
            runs = runs.filter(student_id=serializers.UUIDField().run_validation(request.query_params['student_id']))
        results = []
        for run in runs[:100]:
            try:
                source_context(request.user, run)
            except (PermissionDenied, ValidationError):
                continue
            skill_ids = {str(row['skill_id']) for row in run.content_snapshot} or {str(run.quest.skill_id)}
            for skill_id in skill_ids:
                evidence = skill_evidence(run, skill_id)
                if evidence['weak'] and not run.remediations.filter(skill_id=skill_id).exists():
                    from sinag_core.models import Skill
                    skill = get_object_or_404(Skill, pk=skill_id)
                    results.append({'attempt_id': str(run.pk), 'skill_id': skill_id, 'skill_name': skill.name,
                        'student_name': run.student.get_full_name() or run.student.username,
                        'independent_accuracy': evidence['independent']})
        return Response(results)

    @action(detail=False, methods=['get'], url_path='approved-practice')
    def approved_practice(self, request):
        if request.user.role != 'teacher':
            raise PermissionDenied('Only teachers can select approved practice.')
        templates = LessonTemplate.objects.filter(created_by=request.user, remediation__isnull=True,
            approved_at__isnull=False, published_quest__isnull=False)
        if request.query_params.get('skill_id'):
            templates = templates.filter(skill_id=serializers.UUIDField().run_validation(request.query_params['skill_id']))
        return Response([{'id': str(row.pk), 'name': row.published_quest.name,
            'class_id': str(row.target_class_id) if row.target_class_id else None} for row in templates.select_related('published_quest')[:100]])

    @action(detail=True, methods=['post'], url_path='generate-drafts')
    def draft(self, request, pk=None):
        plan = self.checked_plan()
        try:
            plan = generate_drafts(request.user, plan)
        except (PermissionDenied, ValidationError):
            raise
        except Exception as error:
            from admin_engine.subscriptions import SubscriptionLimitError
            if isinstance(error, SubscriptionLimitError):
                raise
            from rag_engine.utils import NoCurriculumContextError
            return Response({'error': str(error) if isinstance(error, NoCurriculumContextError) else
                'AI drafting failed. No partial draft pair was saved. Retry or select approved practice.'},
                status=409 if isinstance(error, NoCurriculumContextError) else 503)
        return Response(plan_data(plan, request.user))

    @action(detail=True, methods=['post'], url_path='attach-approved')
    def attach(self, request, pk=None):
        plan = attach_approved_practice(request.user, self.checked_plan(), request.data.get('template_id'))
        return Response(plan_data(plan, request.user))

    @action(detail=True, methods=['post'], url_path='submit-drafts')
    def submit_drafts(self, request, pk=None):
        return Response(plan_data(submit_plan_drafts(request.user, self.checked_plan(), request.data), request.user))

    @action(detail=True, methods=['post'])
    def release(self, request, pk=None):
        return Response(plan_data(release_plan(request.user, self.checked_plan()), request.user))

    @action(detail=True, methods=['post'], url_path='retry-generation')
    def retry_generation(self, request, pk=None):
        from .quiz_remediation import retry_failed_generation
        plan = self.checked_plan()
        plan, job = retry_failed_generation(request.user, plan)
        return Response({
            **plan_data(plan, request.user),
            'job_id': str(job.pk),
            'job_status': job.status,
        })
