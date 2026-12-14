from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import permissions, viewsets, serializers
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError
from sinag_core.models import Interaction, RemediationPlan, QuestAttempt, LessonTemplate, Skill
from .remediation import (
    bulk_valid_teacher_attempts,
    create_plan,
    source_context,
    skill_evidence,
    plan_data,
    plan_data_bulk,
    generate_drafts,
    release_plan,
    attach_approved_practice,
    submit_plan_drafts,
)


class RemediationViewSet(viewsets.GenericViewSet):
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        plans = RemediationPlan.objects.select_related(
            'source_attempt__student',
            'source_attempt__class_ref__teacher',
            'source_attempt__quest',
            'skill',
            'micro_skill',
            'practice_assignment__quest',
            'practice_assignment__class_ref',
            'followup_assignment__quest',
            'followup_assignment__class_ref',
            'practice_attempt',
            'followup_attempt',
        ).order_by('-created_at')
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
        return Response(
            plan_data_bulk(
                plans[:100],
                request.user,
                fast_teacher_list=(request.user.role == 'teacher'),
            )
        )

    def retrieve(self, request, pk=None):
        return Response(plan_data(self.checked_plan(), request.user))

    def create(self, request):
        plan = create_plan(request.user, request.data.get('attempt_id'), request.data.get('skill_id'))
        return Response(plan_data(plan, request.user), status=201)

    @action(detail=False, methods=['get'])
    def candidates(self, request):
        if request.user.role != 'teacher':
            raise PermissionDenied('Only teachers can inspect class assessment evidence.')
        runs = (
            QuestAttempt.objects.filter(
                class_ref__teacher=request.user,
                mode='assessment',
                state='finalized',
                completed_at__isnull=False,
            )
            .select_related('student', 'class_ref__teacher', 'quest__skill')
            .order_by('-completed_at')
        )
        if request.query_params.get('class_id'):
            runs = runs.filter(class_ref_id=serializers.UUIDField().run_validation(request.query_params['class_id']))
        if request.query_params.get('student_id'):
            runs = runs.filter(student_id=serializers.UUIDField().run_validation(request.query_params['student_id']))

        valid_runs = bulk_valid_teacher_attempts(request.user, list(runs[:250]))
        if not valid_runs:
            return Response([])

        run_ids = [r.pk for r in valid_runs]
        student_ids = {r.student_id for r in valid_runs}

        # Batch existing remediation plans for these attempts AND active plans for (student, skill)
        existing_attempt_skills = {
            (aid, str(sid))
            for aid, sid in RemediationPlan.objects.filter(source_attempt_id__in=run_ids)
            .values_list('source_attempt_id', 'skill_id')
        }
        active_student_skills = {
            (uid, str(sid))
            for uid, sid in RemediationPlan.objects.filter(
                source_attempt__student_id__in=student_ids,
                micro_skill__isnull=True,
            )
            .exclude(origin='quiz_failure')
            .filter(Q(followup_attempt__isnull=True) | Q(followup_attempt__completed_at__isnull=True))
            .values_list('source_attempt__student_id', 'skill_id')
        }

        # Batch all interactions for valid runs in 1 query
        interactions_by_attempt = {}
        for row in (
            Interaction.objects.filter(attempt_id__in=run_ids)
            .select_related('step')
            .order_by('timestamp', 'pk')
        ):
            interactions_by_attempt.setdefault(row.attempt_id, []).append(row)

        pending_rows = []
        seen_student_skills = set()
        needed_skill_ids = set()
        for run in valid_runs:
            raw_skill_ids = {
                str(row['skill_id'])
                for row in (run.content_snapshot or [])
                if isinstance(row, dict) and row.get('skill_id')
            } or {str(run.quest.skill_id)}
            run_interactions = interactions_by_attempt.get(run.pk, [])
            for skill_id in raw_skill_ids:
                if (run.student_id, skill_id) in seen_student_skills:
                    continue
                if (run.pk, skill_id) in existing_attempt_skills:
                    continue
                if (run.student_id, skill_id) in active_student_skills:
                    continue
                evidence = skill_evidence(
                    run,
                    skill_id,
                    prefetched_rows=run_interactions,
                    include_evidence=False,
                )
                if evidence['weak']:
                    seen_student_skills.add((run.student_id, skill_id))
                    needed_skill_ids.add(skill_id)
                    pending_rows.append((run, skill_id, evidence['independent']))

        skill_names = {
            str(pk): name
            for pk, name in Skill.objects.filter(pk__in=needed_skill_ids).values_list('pk', 'name')
        }
        results = []
        for run, skill_id, independent in pending_rows:
            if skill_id not in skill_names:
                continue
            results.append({
                'attempt_id': str(run.pk),
                'skill_id': skill_id,
                'skill_name': skill_names[skill_id],
                'student_id': str(run.student_id),
                'student_lrn': run.student.student_id_number or '',
                'student_username': run.student.username,
                'student_name': run.student.get_full_name() or run.student.username,
                'class_id': str(run.class_ref_id),
                'class_name': run.class_ref.name,
                'completed_at': run.completed_at.isoformat() if run.completed_at else None,
                'independent_accuracy': independent,
            })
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
