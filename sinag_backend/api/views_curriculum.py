from .mastery import MASTERY_THRESHOLD
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.throttling import ScopedRateThrottle
from django.shortcuts import get_object_or_404
from django.db import IntegrityError, transaction
from django.db.models import Q, F
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.utils import timezone
from datetime import timedelta

import random
import string
from .access import TeacherWritesStudentReads, require_class_access, require_module_access, require_item_access, require_quest_access, require_teacher_quest_access
from rest_framework.exceptions import PermissionDenied, ValidationError as APIValidationError

from .device_sessions import token_hash

from sinag_core.models import (
    Class, Enrollment, Achievement, UserAchievement,
    ShopItem, UserInventory, QuestLine, Problem,
    SinagUser, PasswordResetOTP, RememberedDevice,
    LessonReviewQueue, LessonTemplate, Skill,
    LessonModule, LessonItem, LessonItemProgress
)
from .serializers import (
    SinagTokenObtainPairSerializer, AppAdminTokenSerializer, SchoolAdminTokenSerializer,
    ProfileSerializer, ClassSerializer, EnrollmentSerializer, RosterStudentSerializer, AchievementSerializer,
    UserAchievementSerializer, ShopItemSerializer, UserInventorySerializer,
    QuestLineSerializer, ProblemSerializer,
    LessonReviewQueueSerializer,
    LessonModuleSerializer, LessonItemSerializer
)



from .views_classroom import generate_invite_code
# ==============================================================================
# GAMEPLAY LOOP
# ==============================================================================

class QuestLineViewSet(viewsets.ReadOnlyModelViewSet):
    """Released quests plus student-owned submission runs."""
    @action(detail=True, methods=['get'], url_path='workspace-policy')
    def workspace_policy(self, request, pk=None):
        from .completion import readable_attempt
        from .workspace_policy import calculator_policy
        if request.user.role != 'student':
            raise PermissionDenied('Student account required.')
        quest = self.get_object()
        run = readable_attempt(request.user, quest, request.query_params.get('attempt_id'))
        return Response(calculator_policy(request.user, quest, run.class_ref))

    @action(detail=True, methods=['get'], url_path='adaptive-pack')
    def adaptive_pack(self, request, pk=None):
        from .adaptive_pack import build_pack
        return Response(build_pack(request.user, self.get_object(), request.query_params.get('attempt_id')))

    @action(detail=True, methods=['get'], url_path='results')
    @transaction.atomic
    def results(self, request, pk=None):
        from .completion import readable_attempt
        from .reporting import attempt_report
        if request.user.role != 'student':
            raise PermissionDenied('Student attempt results are available only to their owner.')
        quest = self.get_object()
        run = readable_attempt(request.user, quest, request.query_params.get('attempt_id'), lock=True)
        return Response(attempt_report(run))

    @action(detail=True, methods=['get'], url_path='attempts')
    def attempts(self, request, pk=None):
        from sinag_core.models import QuestAttempt
        from rest_framework import serializers as drf_serializers
        if request.user.role != 'student':
            raise PermissionDenied('Student attempt history is available only to its owner.')
        quest = self.get_object()
        item_param = request.query_params.get('completion_item_id')
        assign_param = request.query_params.get('assignment_id')
        primary_class = require_quest_access(request.user, quest, item_param, assign_param)
        item_uuid = drf_serializers.UUIDField().run_validation(item_param) if item_param else None
        assign_uuid = drf_serializers.UUIDField().run_validation(assign_param) if assign_param else None
        runs = QuestAttempt.objects.filter(student=request.user, quest=quest).order_by('-started_at', '-pk')
        if item_uuid:
            runs = runs.filter(item_id=item_uuid)
        if assign_uuid:
            runs = runs.filter(assignment_id=assign_uuid)
        run_list = list(runs.select_related('core_pool_release__reviewed_by')[:20])
        enrollments_by_class = {
            e.enrolled_class_id: e.enrolled_at
            for e in Enrollment.objects.filter(student=request.user)
        }
        access_cache = {(item_uuid, assign_uuid): primary_class}
        from .core_releases import system_verified
        history = []
        for run in run_list:
            key = (run.item_id, run.assignment_id)
            if key not in access_cache:
                try:
                    access_cache[key] = require_quest_access(request.user, quest, run.item_id, run.assignment_id)
                except PermissionDenied:
                    access_cache[key] = None
            classroom = access_cache[key]
            if classroom is None or classroom.pk != run.class_ref_id:
                continue
            if quest.content_origin == 'core_pool' and not system_verified(run.core_pool_release):
                continue
            enrolled_at = enrollments_by_class.get(classroom.pk)
            if enrolled_at is None or enrolled_at > run.started_at:
                continue
            history.append({'attempt_id': str(run.pk), 'state': run.state, 'mode': run.mode,
                'started_at': run.started_at.isoformat(), 'completed_at': run.completed_at.isoformat() if run.completed_at else None})
        return Response({'attempts': history})

    def retrieve(self, request, *args, **kwargs):
        quest = self.get_object()
        if request.user.role == 'student':
            require_quest_access(request.user, quest, request.query_params.get('completion_item_id'), request.query_params.get('assignment_id'))
        from .completion import quest_snapshot, content_version
        data = self.get_serializer(quest).data
        data['content_version'] = content_version(quest_snapshot(quest))
        return Response(data)

    @action(detail=True, methods=['get'], url_path='review')
    def review(self, request, pk=None):
        from .completion import readable_attempt, review_snapshot
        run = readable_attempt(request.user, self.get_object(), request.query_params.get('attempt_id'))
        if not run.completed_at:
            raise PermissionDenied({'code': 'review_not_available', 'detail': 'Finish and submit this run before reviewing assessment answers.', 'next_action': 'Return to the run and answer its remaining steps.'})
        observations = {}
        first_valid = {}
        valid_steps = {str(s) for s in (run.step_ids or [])}
        for row in run.interactions.filter(user=request.user).order_by('submission_index', 'timestamp', 'pk'):
            sid = str(row.step_id)
            observations.setdefault(sid, row)
            if row.evidence_exclusion_reason != 'revoked_content' and (not valid_steps or sid in valid_steps):
                first_valid.setdefault(sid, bool(row.is_correct))
        snapshot, order_status = review_snapshot(run)
        step_to_problem = {
            str(row['id']): str(row.get('problem_id') or row['id'])
            for row in snapshot
            if row.get('id')
        }
        problem_outcomes = {}
        for sid, ok in first_valid.items():
            pid = step_to_problem.get(sid, sid)
            problem_outcomes[pid] = problem_outcomes.get(pid, True) and ok
        total = len(problem_outcomes)
        correct = sum(1 for ok in problem_outcomes.values() if ok)
        score_percent = round((correct / total) * 100.0, 1) if total else None
        passing_pct = int(getattr(run.quest, 'passing_score_percent', 70) or 70)
        passed = (score_percent >= passing_pct) if score_percent is not None else None
        return Response({'attempt_id': str(run.pk), 'mode': run.mode, 'state': run.state,
            'quest_name': run.quest.name,
            'content_origin': run.quest.content_origin,
            'score_correct': correct,
            'score_total': total,
            'score_percent': score_percent,
            'passing_score_percent': passing_pct,
            'passed': passed,
            'content_version': run.content_version, 'order_status': order_status,
            'steps': [{'step_id': row['id'], 'problem_text': row['problem__text'], 'instruction': row['instruction'],
                'explanation': row.get('problem__explanation') or '',
                'expected_answer': row.get('expected_display') or None,
                'student_answer': observations[row['id']].normalized_answer if row['id'] in observations else None,
                'is_correct': observations[row['id']].is_correct if row['id'] in observations else None,
                'used_hint': observations[row['id']].used_hint if row['id'] in observations else None}
                for row in snapshot]})
    @action(detail=True, methods=['post'], url_path='start')
    def start(self, request, pk=None):
        from .completion import start_attempt, attempt_timing, attempt_problems
        from .remediation import assignment_plan
        attempt = start_attempt(request.user, self.get_object(), request.data.get('completion_item_id'), request.data.get('assignment_id'), practice=request.data.get('practice') is True)
        import uuid
        remedial_explanation = getattr(attempt, '_remedial_explanation', None)
        if remedial_explanation is None:
            remedial_explanation = ''
            if attempt.assignment_id and attempt.quest.content_origin == 'remediation':
                plan, _ = assignment_plan(attempt.assignment)
                remedial_explanation = (plan.explanation or '') if (plan and plan.released_at) else ''
        if getattr(attempt, '_just_created', False):
            hints = []
            failed_topics = []
            submitted_step_ids = []
        else:
            hints = list(attempt.requested_hints.filter(student=request.user).order_by('created_at').values('id', 'step_id', 'hint_text', 'event_id'))
            interaction_rows = list(attempt.interactions.values_list('step_id', 'is_correct', 'step__skill__name'))
            failed_topics = list(dict.fromkeys(skill_name for _, is_corr, skill_name in interaction_rows if not is_corr and skill_name))
            submitted_step_ids = [
                str(step_id) for step_id, is_corr, _ in interaction_rows
                if (is_corr if attempt.mode == 'practice' else True)
            ]
        return Response({'attempt_id': str(attempt.pk), 'content_version': attempt.content_version,
                         'name': attempt.quest.name,
                         'delivery_mode': attempt.quest.delivery_mode,
                         'started_at': attempt.started_at.isoformat(),
                         'assignment_id': str(attempt.assignment_id) if attempt.assignment_id else None,
                         'class_id': str(attempt.class_ref_id),
                         'content_origin': attempt.quest.content_origin,
                         'passing_score_percent': int(getattr(attempt.quest, 'passing_score_percent', 70) or 70),
                         'remedial_explanation': remedial_explanation,
                         **attempt_timing(attempt),
                         'hints': hints,
                         'event_ids': [str(uuid.uuid4()) for _ in range(max(64, len(attempt.step_ids) * 4))],
                         'failed_topics': failed_topics,
                         'problems': attempt_problems(attempt) if attempt.quest.delivery_mode == 'fixed' else None,
                         'submitted_step_ids': submitted_step_ids})

    @action(detail=True, methods=['get'], url_path='run-status')
    def run_status(self, request, pk=None):
        from sinag_core.models import QuestAttempt, ModuleCompletion
        from .completion import readable_attempt, attempt_timing, attempt_summary
        quest = self.get_object()
        # Pure read endpoint polled during offline reconciliation — never hold Class/User row locks.
        attempt = readable_attempt(request.user, quest, request.query_params.get('attempt_id'), lock=False)
        from .reporting import attempt_report
        rewards = attempt_report(attempt)['rewards']
        claim = ModuleCompletion.objects.filter(student=request.user, module=attempt.item.module).first() if attempt.item_id else None
        from sinag_core.models import Interaction
        from rest_framework import serializers as drf_serializers
        event_id = request.query_params.get('event_id')
        event = None
        if event_id:
            event_id = drf_serializers.UUIDField().run_validation(event_id)
            event = Interaction.objects.filter(attempt=attempt, user=request.user, event_id=event_id).first()
        return Response({'attempt_id': str(attempt.pk), **attempt_timing(attempt), 'quest_complete': attempt.completed_at is not None,
                         'submission_result': event.response_payload if event else None,
                         'module_complete': bool(claim), 'summary': attempt_summary(attempt),
                         'module_xp_awarded': rewards['module_xp']})

    @action(detail=True, methods=['post'], url_path='finalize')
    @transaction.atomic
    def finalize(self, request, pk=None):
        from .completion import readable_attempt, finalize_attempt, attempt_summary
        from sinag_core.models import QuestAttempt
        run = readable_attempt(request.user, self.get_object(), request.data.get('attempt_id'))
        Class.objects.select_for_update().get(pk=run.class_ref_id)
        user = SinagUser.objects.select_for_update().get(pk=request.user.pk)
        run = QuestAttempt.objects.select_for_update().get(pk=run.pk)
        result = finalize_attempt(user, run)
        return Response({**result, 'summary': attempt_summary(run)})

    serializer_class = QuestLineSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        action = getattr(self, 'action', 'list')
        needs_problems = action in ('list', 'retrieve')
        if user.role == 'student':
            enrolled_classes = list(Enrollment.objects.filter(student=user).values_list('enrolled_class_id', flat=True))
            student_q = (
                Q(assignments__class_ref__in=enrolled_classes, assignments__is_active=True)
                | Q(lesson_items__module__class_ref__in=enrolled_classes)
                | Q(content_origin='question_bank', assigned_class_id__in=enrolled_classes)
            )
            if action in ('review', 'results', 'attempts', 'victory_stats', 'run_status'):
                student_q |= Q(
                    attempts__student=user,
                    attempts__class_ref_id__in=enrolled_classes,
                    attempts__state='finalized',
                )
            candidates = QuestLine.objects.filter(student_q).select_related('skill').distinct()
            if needs_problems:
                candidates = candidates.prefetch_related('problems__steps__hints')
            if user.school_id:
                school_q = (
                    Q(assignments__class_ref__teacher__school_id=user.school_id)
                    | Q(lesson_items__module__class_ref__teacher__school_id=user.school_id)
                    | Q(content_origin='question_bank', assigned_class__teacher__school_id=user.school_id)
                )
                if action in ('review', 'results', 'attempts', 'victory_stats', 'run_status'):
                    school_q |= Q(attempts__student=user, attempts__class_ref__teacher__school_id=user.school_id)
                candidates = candidates.filter(school_q).distinct()
            if action != 'list':
                return candidates
            allowed = []
            for quest in candidates:
                try:
                    require_quest_access(user, quest)
                    allowed.append(quest.pk)
                except PermissionDenied:
                    pass
            return candidates.filter(pk__in=allowed)
        elif user.role == 'teacher':
            qs = QuestLine.objects.filter(
                Q(assignments__class_ref__teacher=user, assignments__is_active=True)
                | Q(lesson_items__module__class_ref__teacher=user)
                | Q(created_by=user)
                | Q(created_by__isnull=True, is_shared=True)
            ).select_related('skill').distinct()
            return qs.prefetch_related('problems__steps__hints') if needs_problems else qs
        elif user.is_superuser:
            qs = QuestLine.objects.select_related('skill')
            return qs.prefetch_related('problems__steps__hints') if needs_problems else qs
        elif user.role == 'admin' and user.school_id:
            qs = QuestLine.objects.filter(assignments__class_ref__teacher__school_id=user.school_id, assignments__is_active=True).select_related('skill').distinct()
            return qs.prefetch_related('problems__steps__hints') if needs_problems else qs
        return QuestLine.objects.none()

    @action(detail=True, methods=['get'])
    @transaction.atomic
    def victory_stats(self, request, pk=None):
        quest = self.get_object()
        attempt_id = request.query_params.get('attempt_id')
        report = None
        if attempt_id:
            from .completion import readable_attempt
            from .reporting import attempt_report
            attempt = readable_attempt(request.user, quest, attempt_id, lock=True)
            report = attempt_report(attempt)
        skill = next((row for row in report['skills'] if row['skill_id'] == str(quest.skill_id)), None) if report else None
        probability = skill['mastery_after'] if skill else None
        xp_earned = report['rewards']['step_xp'] if report else None
        badges = report['rewards']['new_badges'] if report else []
        return Response({
            'skill_name': quest.skill.name,
            'mastery_percentage': round(probability * 100) if probability is not None else None,
            'mastery_status': skill['mastery_status'] if skill else 'not_assessed',
            'mastery_threshold': MASTERY_THRESHOLD,
            'xp_earned': xp_earned,
            'reward_status': 'confirmed' if xp_earned is not None else 'legacy_unrecorded' if attempt_id else 'unavailable',
            'badge_name': badges[0]['name'] if badges else None
        })


class ProblemViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Fetches problems with their steps and hints pre-loaded.
    """
    serializer_class = ProblemSerializer
    permission_classes = [permissions.IsAuthenticated]

    def retrieve(self, request, *args, **kwargs):
        problem = self.get_object()
        if request.user.role == 'student':
            require_quest_access(request.user, problem.quest, request.query_params.get('completion_item_id'), request.query_params.get('assignment_id'))
        return Response(self.get_serializer(problem).data)

    def get_queryset(self):
        user = self.request.user
        queryset = Problem.objects.select_related('quest__assigned_class').prefetch_related('steps__hints')
        if user.role == 'student':
            quests = QuestLineViewSet()
            quests.request = self.request
            quests.action = getattr(self, 'action', 'list')
            return queryset.filter(quest__in=quests.get_queryset())
        if user.role == 'teacher':
            return queryset.filter(Q(quest__assignments__class_ref__teacher=user, quest__assignments__is_active=True) | Q(quest__created_by=user))
        if user.is_superuser:
            return queryset
        if user.role == 'admin' and user.school_id:
            return queryset.filter(quest__assignments__class_ref__teacher__school_id=user.school_id, quest__assignments__is_active=True).distinct()
        return queryset.none()


class TeacherReviewQueueViewSet(viewsets.ModelViewSet):
    """
    Teacher portal for reviewing AI-generated lessons.
    """
    serializer_class = LessonReviewQueueSerializer
    permission_classes = [TeacherWritesStudentReads]
    http_method_names = ['get', 'post', 'patch', 'head', 'options']

    def get_queryset(self):
        user = self.request.user
        if user.role != 'teacher':
            return LessonReviewQueue.objects.none()
        # Legacy drafts without an established owner remain inaccessible.
        queryset = LessonReviewQueue.objects.filter(template__created_by=user).select_related(
            'template',
            'template__skill',
            'template__remediation',
            'template__remediation__source_attempt__student',
            'template__remediation__source_attempt__class_ref',
            'skill',
        ).order_by('-created_at')
        if self.action == 'list':
            review_status = self.request.query_params.get('status', 'pending')
            if review_status not in ['pending', 'in_review', 'approved', 'rejected', 'all']:
                raise APIValidationError('Select a valid review status.')
            if review_status != 'all':
                queryset = queryset.filter(status__in=['pending','in_review']) if review_status=='pending' else queryset.filter(status=review_status)
        return queryset

    def create(self, request, *args, **kwargs):
        raise PermissionDenied('Use the quiz-generation endpoint to create a draft.')

    def partial_update(self, request, *args, **kwargs):
        raise PermissionDenied('Use the review actions to update a draft.')

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        queue_item = self.get_object()
        from verification_engine.publication import review_draft
        edited_payload = request.data.get('content_payload') if isinstance(request.data, dict) else None
        return Response(review_draft(request.user, queue_item.pk, 'approved', edited_payload=edited_payload))

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        queue_item = self.get_object()
        from verification_engine.publication import review_draft
        return Response(review_draft(request.user, queue_item.pk, 'rejected'))

    @action(detail=True, methods=['patch'], url_path='update-content')
    def update_content(self, request, pk=None):
        queue_item = self.get_object()
        new_payload = request.data.get('content_payload')
        if not new_payload:
            return Response({'error': 'content_payload is required.'}, status=status.HTTP_400_BAD_REQUEST)
        from verification_engine.publication import edit_draft
        edit_draft(request.user, queue_item.pk, new_payload)
        return Response({'status': 'updated'})

    @action(detail=False, methods=['get'])
    def summary(self, request):
        if request.user.role != 'teacher':
            raise PermissionDenied('Only teachers can view the review summary.')
        from sinag_core.models import BankShortageRequest, QuestionBankItem, RemediationPlan
        from .question_bank import serialize_bank_item, serialize_shortage
        from .remediation import plan_data_bulk

        pending_quizzes = LessonReviewQueue.objects.filter(
            template__created_by=request.user,
            template__remediation__isnull=True,
            status__in=['pending', 'in_review'],
        ).count()
        lesson_base = (
            LessonItem.objects
            .filter(module__class_ref__teacher=request.user, type='ai_lesson')
            .select_related('module__class_ref', 'module__skill')
            .order_by('-created_at')
        )
        pending_lessons = lesson_base.filter(status='pending_review').count()
        remedial_base = (
            RemediationPlan.objects
            .filter(source_attempt__class_ref__teacher=request.user)
            .select_related(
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
            )
            .order_by('-created_at')
        )
        pending_remedials = remedial_base.filter(released_at__isnull=True).count()
        bank_base = (
            QuestionBankItem.objects
            .filter(class_ref__teacher=request.user)
            .select_related('skill', 'micro_skill', 'class_ref')
            .order_by('-created_at')
        )
        pending_bank_items = bank_base.filter(review_status='pending').count()
        shortage_base = (
            BankShortageRequest.objects
            .filter(class_ref__teacher=request.user, status='open')
            .select_related('class_ref', 'skill')
            .order_by('-updated_at')
        )
        open_bank_shortages = shortage_base.count()
        total_pending = (
            pending_quizzes + pending_lessons + pending_remedials + pending_bank_items + open_bank_shortages
        )
        if str(request.query_params.get('counts_only', '')).lower() in ('1', 'true', 'yes'):
            return Response({
                'pending_quizzes': pending_quizzes,
                'pending_lessons': pending_lessons,
                'pending_remedials': pending_remedials,
                'pending_bank_items': pending_bank_items,
                'open_bank_shortages': open_bank_shortages,
                'total_pending': total_pending,
            })
        lesson_filter = request.query_params.get('lesson_status', 'pending_review')
        if lesson_filter not in ('pending_review', 'published', 'rejected', 'all'):
            raise APIValidationError('Select a valid lesson_status filter.')
        filtered_lessons = lesson_base if lesson_filter == 'all' else lesson_base.filter(status=lesson_filter)
        lesson_items = []
        for item in filtered_lessons[:100]:
            serialized = LessonItemSerializer(item, context={'request': request}).data
            serialized.update({
                'module_title': item.module.title,
                'class_id': str(item.module.class_ref_id),
                'class_name': item.module.class_ref.name,
                'grade_level': item.module.class_ref.grade_level,
                'skill_id': str(item.module.skill_id),
                'skill_name': item.module.skill.name,
            })
            lesson_items.append(serialized)
        remedial_filter = request.query_params.get('remedial_status', 'pending')
        if remedial_filter not in ('pending', 'approved', 'rejected', 'all'):
            raise APIValidationError('Select a valid remedial_status filter.')
        if remedial_filter == 'pending':
            filtered_remedials = remedial_base.filter(released_at__isnull=True)
        elif remedial_filter == 'approved':
            filtered_remedials = remedial_base.filter(released_at__isnull=False)
        elif remedial_filter == 'rejected':
            filtered_remedials = remedial_base.filter(
                released_at__isnull=True,
                templates__queue_items__status='rejected',
            ).distinct()
        else:
            filtered_remedials = remedial_base
        remedial_plans = plan_data_bulk(
            filtered_remedials[:100],
            request.user,
            fast_teacher_list=True,
        )
        bank_filter = request.query_params.get('bank_status', 'pending')
        if bank_filter not in ('pending', 'approved', 'rejected', 'archived', 'all'):
            raise APIValidationError('Select a valid bank_status filter.')
        filtered_bank = bank_base if bank_filter == 'all' else bank_base.filter(review_status=bank_filter)
        bank_items = [serialize_bank_item(row) for row in filtered_bank[:100]]
        bank_shortages = [serialize_shortage(row) for row in shortage_base[:50]]
        return Response({
            'pending_quizzes': pending_quizzes,
            'pending_lessons': pending_lessons,
            'pending_remedials': pending_remedials,
            'pending_bank_items': pending_bank_items,
            'open_bank_shortages': open_bank_shortages,
            'total_pending': total_pending,
            'lesson_items': lesson_items,
            'remedial_plans': remedial_plans,
            'bank_items': bank_items,
            'bank_shortages': bank_shortages,
        })

# ==============================================================================
# LESSON MODULES & ITEMS
# ==============================================================================

class LessonModuleViewSet(viewsets.ModelViewSet):
    serializer_class = LessonModuleSerializer
    permission_classes = [TeacherWritesStudentReads]

    def get_queryset(self):
        # Allow teachers to see modules of their classes, students see modules of classes they're in.
        if self.request.user.role == 'teacher':
            return LessonModule.objects.filter(class_ref__teacher=self.request.user)
        elif self.request.user.role == 'student':
            enrollments = Enrollment.objects.filter(student=self.request.user).values_list('enrolled_class_id', flat=True)
            candidates = LessonModule.objects.filter(class_ref__id__in=enrollments).select_related('class_ref__teacher', 'skill', 'prerequisite')
            if self.request.user.school_id:
                candidates = candidates.filter(class_ref__teacher__school_id=self.request.user.school_id)
            return candidates.filter(is_published=True) if self.action == 'list' else candidates
        return LessonModule.objects.none()

    @transaction.atomic
    def perform_create(self, serializer):
        class_id = self.request.data.get('class_ref')
        skill_id = self.request.data.get('skill')

        from django.shortcuts import get_object_or_404
        from .school_skills import resolve_skill_for_school
        classroom = get_object_or_404(Class, id=class_id, teacher=self.request.user)
        skill = get_object_or_404(Skill, id=skill_id)
        resolve_skill_for_school(skill, classroom.teacher.school_id, require_accessible=True)
        Class.objects.select_for_update().get(pk=classroom.pk)
        prerequisite = serializer.validated_data.get('prerequisite')
        from .progression import validate_module_graph
        validate_module_graph(serializer.instance, prerequisite, classroom)
        serializer.save(class_ref=classroom, skill=skill)

    @transaction.atomic
    def perform_update(self, serializer):
        classroom = serializer.validated_data.get('class_ref', serializer.instance.class_ref)
        if classroom.teacher_id != self.request.user.id:
            raise PermissionDenied('You do not own the target class.')
        Class.objects.select_for_update().get(pk=classroom.pk)
        serializer.instance.refresh_from_db()
        prerequisite = serializer.validated_data.get('prerequisite', serializer.instance.prerequisite)
        from .progression import validate_module_graph
        validate_module_graph(serializer.instance, prerequisite, classroom)
        if classroom.pk != serializer.instance.class_ref_id and serializer.instance.dependent_modules.exists():
            raise APIValidationError('Update dependent modules before moving this module to another class.')
        serializer.save()

    def retrieve(self, request, *args, **kwargs):
        module = self.get_object()
        if request.user.role == 'student':
            require_module_access(request.user, module)
        return Response(self.get_serializer(module).data)

    @action(detail=True, methods=['get'], url_path='student-summary')
    def student_summary(self, request, pk=None):
        if request.user.role != 'student':
            return Response({'error': 'Only students can access this summary.'}, status=403)
        module = self.get_object()
        from .access import require_status
        from .availability import module_status
        from .module_summaries import module_summary
        availability = module_status(request.user, module)
        require_status(availability)
        completed = set(LessonItemProgress.objects.filter(student=request.user, item__module=module).values_list('item_id', flat=True))
        return Response(module_summary(module, completed, availability))

    @action(detail=True, methods=['patch'], url_path='toggle-publish')
    def toggle_publish(self, request, pk=None):
        module = self.get_object()
        # Verify teacher ownership
        if request.user.role != 'teacher' or module.class_ref.teacher != request.user:
            return Response({'error': 'Unauthorized'}, status=403)

        module.is_published = not module.is_published
        module.save()
        return Response({'status': 'success', 'is_published': module.is_published})

    @transaction.atomic
    def perform_destroy(self, instance):
        if instance.class_ref.teacher_id != self.request.user.id:
            raise PermissionDenied('You do not own this module.')
        from sinag_core.models import ModuleCompletion, QuestAttempt
        if (
            LessonItemProgress.objects.filter(item__module=instance).exists()
            or ModuleCompletion.objects.filter(module=instance).exists()
            or QuestAttempt.objects.filter(item__module=instance).exists()
        ):
            raise APIValidationError('Cannot delete a module with recorded student progress. Unpublish it instead to preserve student records.')
        if instance.dependent_modules.exists():
            raise APIValidationError('Remove this module as a prerequisite from dependent modules before deleting it.')
        instance.delete()

    @action(detail=True, methods=['post'], url_path='add-core-practice')
    @transaction.atomic
    def add_core_practice(self, request, pk=None):
        from sinag_core.models import ContentPackRelease
        module = self.get_object()
        if request.user.role != 'teacher' or module.class_ref.teacher_id != request.user.pk:
            raise PermissionDenied('Only the class teacher can add practice.')
        Class.objects.select_for_update().get(pk=module.class_ref_id)
        eligible = {str(x) for ids in ContentPackRelease.objects.filter(status='active').values_list('problem_ids',flat=True) for x in ids}
        quest = next((q for q in QuestLine.objects.filter(content_origin='core_pool', skill=module.skill, delivery_mode='adaptive').order_by('pk')
            if q.problems.exists() and all(str(p.pk) in eligible and not p.revoked_at for p in q.problems.all())), None)
        if not quest:
            raise APIValidationError('No active Core Pool is available for this topic yet.')
        item, _ = LessonItem.objects.get_or_create(module=module, quest=quest, type='activity', defaults={'title':'SINAG adaptive practice','status':'draft'})
        return Response({'id':str(item.pk),'status':item.status,'detail':'Added as a draft. Review and publish when ready.'})

    @action(detail=True, methods=['post'], url_path='link-activity')
    @transaction.atomic
    def link_activity(self, request, pk=None):
        module = self.get_object()
        if request.user.role != 'teacher' or module.class_ref.teacher_id != request.user.id:
            raise PermissionDenied('Only the class teacher can link activities to this module.')
        from rest_framework import serializers as drf_serializers
        from django.db.models import Max
        from sinag_core.models import ScaffoldedStep, Hint
        from .completion import quest_steps

        quest_uuid = drf_serializers.UUIDField().run_validation(request.data.get('quest_id'))
        source_quest = get_object_or_404(
            QuestLine.objects.select_related('skill').prefetch_related('problems__steps__hints'),
            pk=quest_uuid,
        )
        require_teacher_quest_access(request.user, source_quest)
        if LessonTemplate.objects.filter(published_quest=source_quest, remediation__isnull=False).exists():
            raise APIValidationError('Targeted remediation cannot be embedded in class-wide curriculum.')
        if not source_quest.is_shared and source_quest.assigned_class_id and source_quest.assigned_class_id != module.class_ref_id:
            raise APIValidationError('The quest belongs to another class.')
        if source_quest.skill.grade_level != module.class_ref.grade_level:
            raise APIValidationError('The selected quest does not match this class grade.')
        if not quest_steps(source_quest) or source_quest.problems.filter(steps__isnull=True).exists():
            raise APIValidationError('This quest has incomplete assessment content.')

        needs_clone = (
            source_quest.is_shared
            or source_quest.lesson_items.exists()
            or source_quest.assignments.filter(is_active=True).exists()
        )
        if needs_clone:
            linked_quest = QuestLine.objects.create(
                skill=source_quest.skill,
                name=source_quest.name,
                xp_multiplier=source_quest.xp_multiplier,
                created_by=request.user,
                is_shared=False,
                assigned_class=module.class_ref,
            )
            for prob in source_quest.problems.all():
                cloned_prob = Problem.objects.create(
                    quest=linked_quest,
                    text=prob.text,
                    is_generated=prob.is_generated,
                    diagram_type=prob.diagram_type,
                    diagram_data=prob.diagram_data,
                    diagram_alt_text=prob.diagram_alt_text,
                )
                for step in prob.steps.order_by('step_order', 'pk'):
                    cloned_step = ScaffoldedStep.objects.create(
                        problem=cloned_prob,
                        skill=step.skill,
                        step_order=step.step_order,
                        instruction=step.instruction,
                        step_type=step.step_type,
                        options=list(step.options or []),
                        expected_regex=step.expected_regex,
                        expected_display=step.expected_display,
                        xp_reward=step.xp_reward,
                    )
                    for hint in step.hints.filter(student__isnull=True, attempt__isnull=True).order_by('hint_order', 'pk'):
                        Hint.objects.create(
                            step=cloned_step,
                            student=None,
                            attempt=None,
                            hint_text=hint.hint_text,
                            hint_order=hint.hint_order,
                            xp_cost=hint.xp_cost,
                            generation_metadata=hint.generation_metadata,
                        )
        else:
            linked_quest = source_quest
            if linked_quest.assigned_class_id != module.class_ref_id:
                linked_quest.assigned_class = module.class_ref
                linked_quest.save(update_fields=['assigned_class'])

        raw_title = str(request.data.get('title') or '').strip()
        item_title = (raw_title or f"Activity: {linked_quest.name}")[:200]
        raw_status = request.data.get('status', 'published')
        item_status = raw_status if raw_status in ('published', 'draft') else 'published'

        max_order = LessonItem.objects.filter(module=module).aggregate(Max('order'))['order__max']
        item = LessonItem.objects.create(
            module=module,
            type='activity',
            status=item_status,
            title=item_title,
            quest=linked_quest,
            order=(max_order or 0) + 1,
        )
        return Response(LessonItemSerializer(item, context={'request': request}).data, status=status.HTTP_201_CREATED)

class LessonItemViewSet(viewsets.ModelViewSet):
    serializer_class = LessonItemSerializer
    permission_classes = [TeacherWritesStudentReads]

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context['item_availability_contexts'] = getattr(self, '_item_availability_contexts', {})
        return context

    def retrieve(self, request, *args, **kwargs):
        item = self.get_object()
        if request.user.role == 'student':
            require_item_access(request.user, item)
        return Response(self.get_serializer(item).data)

    def get_queryset(self):
        qs = LessonItem.objects.none()
        if self.request.user.role == 'teacher':
            qs = LessonItem.objects.filter(module__class_ref__teacher=self.request.user)
        elif self.request.user.role == 'student':
            enrollments = Enrollment.objects.filter(student=self.request.user).values_list('enrolled_class_id', flat=True)
            qs = LessonItem.objects.filter(module__class_ref__id__in=enrollments)
            if self.request.user.school_id:
                qs = qs.filter(module__class_ref__teacher__school_id=self.request.user.school_id)
            if self.action == 'list':
                qs = qs.filter(module__is_published=True, status='published')

        module_id = self.request.query_params.get('module')
        if module_id:
            qs = qs.filter(module=module_id)

        if self.request.user.role == 'student' and self.action == 'list':
            from django.db.models import Prefetch
            from .availability import ModuleAvailabilityContext, item_status
            candidates = list(qs.select_related('module__class_ref__teacher', 'module__skill', 'quest'))
            classrooms = {item.module.class_ref_id: item.module.class_ref for item in candidates}
            contexts = self._item_availability_contexts = {}
            for classroom_id, classroom in classrooms.items():
                modules = list(LessonModule.objects.filter(class_ref=classroom).select_related('skill').prefetch_related(
                    Prefetch('items', queryset=LessonItem.objects.only('id', 'module_id', 'status'))))
                completed = set(LessonItemProgress.objects.filter(student=self.request.user,
                    item__module__class_ref=classroom).values_list('item_id', flat=True))
                contexts[classroom_id] = ModuleAvailabilityContext(self.request.user, classroom, modules, completed)
            allowed = []
            for item in candidates:
                if item_status(self.request.user, item, contexts[item.module.class_ref_id])['available']:
                    allowed.append(item.pk)
            qs = qs.filter(pk__in=allowed).select_related('module__class_ref__teacher', 'module__skill', 'quest')
        return qs

    def perform_update(self, serializer):
        module = serializer.validated_data.get('module', serializer.instance.module)
        if module.class_ref.teacher_id != self.request.user.id:
            raise PermissionDenied('You do not own the target module.')
        quest = serializer.validated_data.get('quest', serializer.instance.quest)
        if quest:
            require_teacher_quest_access(self.request.user, quest)
            if LessonTemplate.objects.filter(published_quest=quest, remediation__isnull=False).exists():
                raise APIValidationError('Targeted remediation cannot be embedded in class-wide curriculum.')
        if quest and not quest.is_shared and quest.assigned_class_id and quest.assigned_class_id != module.class_ref_id:
            raise APIValidationError('The quest belongs to another class.')
        serializer.save()

    def perform_create(self, serializer):
        module_id = self.request.data.get('module')
        from django.shortcuts import get_object_or_404
        from django.db.models import Max
        module = get_object_or_404(LessonModule, id=module_id, class_ref__teacher=self.request.user)
        quest = serializer.validated_data.get('quest')
        if quest:
            require_teacher_quest_access(self.request.user, quest)
            if LessonTemplate.objects.filter(published_quest=quest, remediation__isnull=False).exists():
                raise APIValidationError('Targeted remediation cannot be embedded in class-wide curriculum.')
        if quest and not quest.is_shared and quest.assigned_class_id and quest.assigned_class_id != module.class_ref_id:
            raise APIValidationError('The quest belongs to another class.')

        # Calculate next order
        max_order = LessonItem.objects.filter(module=module).aggregate(Max('order'))['order__max']
        next_order = (max_order or 0) + 1

        serializer.save(module=module, order=next_order)

    @transaction.atomic
    def perform_destroy(self, instance):
        if instance.module.class_ref.teacher_id != self.request.user.id:
            raise PermissionDenied('You do not own this lesson item.')
        from sinag_core.models import QuestAttempt
        if (
            LessonItemProgress.objects.filter(item=instance).exists()
            or QuestAttempt.objects.filter(item=instance).exists()
        ):
            raise APIValidationError('Cannot delete an item with recorded student progress or attempts. Unpublish it instead to preserve student records.')
        instance.delete()

    @action(detail=True, methods=['patch'], url_path='reopen-review')
    def reopen_review(self, request, pk=None):
        item = self.get_object()
        if request.user.role != 'teacher' or item.module.class_ref.teacher_id != request.user.id:
            return Response({'error': 'Unauthorized'}, status=403)
        if item.status == 'published':
            raise APIValidationError('Unpublish this lesson before reopening review.')
        item.status = 'pending_review'
        item.reviewed_by = None
        item.reviewed_at = None
        item.save(update_fields=['status', 'reviewed_by', 'reviewed_at'])
        return Response({'status': 'success', 'item_status': item.status})

    @action(detail=True, methods=['patch'], url_path='toggle-publish')
    def toggle_publish(self, request, pk=None):
        item = self.get_object()
        # Verify teacher ownership
        if request.user.role != 'teacher' or item.module.class_ref.teacher != request.user:
            return Response({'error': 'Unauthorized'}, status=403)

        if item.ai_generated or item.type == 'ai_lesson':
            if item.status != 'published':
                if item.status == 'draft' and item.reviewed_at is not None:
                    item.status = 'published'
                    item.save(update_fields=['status'])
                    return Response({'status': 'success', 'item_status': item.status})
                raise APIValidationError('Approve this AI lesson through its review action before publication.')
            item.status = 'pending_review'
            item.reviewed_by = None
            item.reviewed_at = None
            item.save(update_fields=['status', 'reviewed_by', 'reviewed_at'])
            return Response({'status': 'success', 'item_status': item.status})
        if item.status == 'published':
            item.status = 'draft'
        else:
            item.status = 'published'
        item.save()
        return Response({'status': 'success', 'item_status': item.status})

    @action(detail=True, methods=['patch'])
    def approve(self, request, pk=None):
        item = self.get_object()
        if request.user.role != 'teacher' or item.module.class_ref.teacher != request.user:
            return Response({'error': 'Unauthorized'}, status=403)

        from verification_engine.publication import review_module_item
        item = review_module_item(request.user, item.pk, 'approved',
            {key: request.data[key] for key in ['title', 'content'] if key in request.data})
        return Response({'status': 'success', 'item_status': item.status, 'module_published': item.module.is_published})

    @action(detail=True, methods=['delete'])
    def reject(self, request, pk=None):
        item = self.get_object()
        if request.user.role != 'teacher' or item.module.class_ref.teacher != request.user:
            return Response({'error': 'Unauthorized'}, status=403)

        from verification_engine.publication import review_module_item
        item = review_module_item(request.user, item.pk, 'rejected')
        return Response({'status': 'success', 'item_status': item.status})

    @action(detail=True, methods=['patch'])
    def reorder(self, request, pk=None):
        item = self.get_object()
        if request.user.role != 'teacher' or item.module.class_ref.teacher != request.user:
            return Response({'error': 'Unauthorized'}, status=403)

        direction = request.data.get('direction')
        if direction not in ['up', 'down']:
            return Response({'error': 'Invalid direction'}, status=400)

        current_order = item.order
        if direction == 'up':
            # Swap with the item that has the largest order strictly less than current_order
            swap_item = LessonItem.objects.filter(module=item.module, order__lt=current_order).order_by('-order').first()
        else:
            # Swap with the item that has the smallest order strictly greater than current_order
            swap_item = LessonItem.objects.filter(module=item.module, order__gt=current_order).order_by('order').first()

        if swap_item:
            # Swap orders
            temp = item.order
            item.order = swap_item.order
            swap_item.order = temp
            item.save()
            swap_item.save()

        return Response({'status': 'success'})


# ==============================================================================
# STUDENT CURRICULUM — Phase 1
# ==============================================================================

class MyLessonModulesView(APIView):
    """
    GET /api/v1/classes/my-lesson-modules/
    Returns the published LessonModules for a student's enrolled class,
    with per-module progress and lock status (prerequisite / unlock_at).
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != SinagUser.ROLE_STUDENT:
            return Response({'error': 'Only students can access this endpoint.'}, status=403)

        enrollment = (
            Enrollment.objects
            .filter(student=request.user)
            .select_related('enrolled_class__teacher')
            .order_by('-enrolled_at')
            .first()
        )
        if not enrollment:
            return Response({'error': 'You are not enrolled in any class.'}, status=404)

        classroom = enrollment.enrolled_class
        from .access import require_class_access
        require_class_access(request.user, classroom, enrollment=enrollment)
        from django.db.models import Prefetch
        from .availability import ModuleAvailabilityContext, module_status, prerequisite_status, topic_sequence_status, result as avail_result
        all_modules = list(
            LessonModule.objects
            .filter(class_ref=classroom)
            .select_related('skill')
            .prefetch_related(Prefetch('items', queryset=LessonItem.objects.only(
                'id', 'module_id', 'status', 'title', 'type', 'order', 'resource_url', 'document', 'quest_id', 'ai_generated', 'created_at',
            )))
            .order_by('order', 'created_at')
        )
        modules = [module for module in all_modules if module.is_published]

        # Get all completed item IDs for this student in one query
        completed_item_ids = set(
            LessonItemProgress.objects
            .filter(student=request.user, item__module__class_ref=classroom)
            .values_list('item_id', flat=True)
        )
        availability_context = ModuleAvailabilityContext(
            request.user, classroom, all_modules, completed_item_ids, scope=avail_result()
        )

        result = []
        for mod in modules:
            availability = module_status(request.user, mod, availability_context)
            from .module_summaries import module_summary
            result.append(
                module_summary(
                    mod,
                    completed_item_ids,
                    availability,
                    excluded_quest_ids=availability_context.excluded_teacher_quest_ids,
                )
            )

        from sinag_core.curriculum_sequence import get_skill_curriculum_placement
        grade_skills = availability_context.topics
        prereq_map = {}
        for s_id, req_id in availability_context.edges:
            prereq_map.setdefault(str(s_id), []).append(str(req_id))

        skill_lookup = {str(s.pk): s for s in grade_skills}
        extra_skill_ids = {
            ref_id
            for sk in grade_skills
            for ref_id in (
                prereq_map.get(str(sk.pk), [])
                + ([str(sk.parent_skill_id)] if sk.parent_skill_id else [])
            )
            if ref_id not in skill_lookup
        }
        if extra_skill_ids:
            for extra_sk in Skill.objects.filter(pk__in=extra_skill_ids):
                skill_lookup[str(extra_sk.pk)] = extra_sk

        from sinag_core.models import QuestAttempt
        in_progress_adaptive_skills = {
            str(sid)
            for sid in QuestAttempt.objects.filter(
                student=request.user,
                class_ref=classroom,
                state='in_progress',
                completed_at__isnull=True,
            )
            .exclude(quest__content_origin='teacher_quiz')
            .values_list('quest__skill_id', flat=True)
            .distinct()
        }

        from .school_skills import effective_skill_placement
        skills_tree = []
        for sk in grade_skills:
            sk_id = str(sk.pk)
            sk_bow = effective_skill_placement(sk)
            prereq_state = prerequisite_status(request.user, classroom, sk, availability_context)
            term_locked = bool(getattr(classroom, f'term{sk.term_number}_locked', False))
            sequence_state = topic_sequence_status(request.user, classroom, sk, availability_context)
            sequence_locked = not sequence_state['available']
            is_locked = term_locked or not prereq_state['available'] or sequence_locked
            lock_reason = ('term_locked' if term_locked else prereq_state['code'] if not prereq_state['available']
                else sequence_state['code'] if sequence_locked else None)
            req_ids = prereq_map.get(sk_id, [])
            required_skills_detail = []
            for req_id in req_ids:
                req_sk = skill_lookup.get(req_id)
                if req_sk is not None:
                    req_bow = get_skill_curriculum_placement(
                        req_sk.deped_code,
                        grade_level=req_sk.grade_level,
                        term_number=req_sk.term_number,
                        domain=req_sk.domain or '',
                    )
                    required_skills_detail.append({
                        'id': req_id,
                        'name': req_sk.name,
                        'display_name': req_bow['display_name'] or req_sk.name,
                        'term_number': req_sk.term_number,
                        'grade_level': req_sk.grade_level,
                        'deped_code': req_sk.deped_code or '',
                        'week_label': req_bow['week_label'],
                        'is_mastered': req_id in availability_context.mastered,
                        'relationship': 'required_prerequisite',
                        'enforced_by_server': True,
                    })
            parent_id = str(sk.parent_skill_id) if sk.parent_skill_id else None
            parent_sk = skill_lookup.get(parent_id) if parent_id else None
            parent_bow = (
                get_skill_curriculum_placement(
                    parent_sk.deped_code,
                    grade_level=parent_sk.grade_level,
                    term_number=parent_sk.term_number,
                    domain=parent_sk.domain or '',
                )
                if parent_sk is not None
                else None
            )
            parent_skill_detail = (
                {
                    'id': parent_id,
                    'name': parent_sk.name,
                    'display_name': (parent_bow['display_name'] if parent_bow else '') or parent_sk.name,
                    'term_number': parent_sk.term_number,
                    'grade_level': parent_sk.grade_level,
                    'deped_code': parent_sk.deped_code or '',
                    'week_label': parent_bow['week_label'] if parent_bow else '',
                    'relationship': 'required_prerequisite' if parent_id in req_ids else 'topic_grouping',
                    'enforced_by_server': parent_id in req_ids,
                }
                if parent_sk is not None
                else None
            )
            skill_mastered = sk_id in availability_context.mastered
            q_prog = availability_context.topic_quiz_progress.get(sk_id, {})
            from .topic_progression import adaptive_quiz_access_status, topic_island_empty_status
            empty_topic_state = topic_island_empty_status(q_prog)
            empty_topic_locked = not empty_topic_state['available']
            is_locked = term_locked or not prereq_state['available'] or sequence_locked or empty_topic_locked
            lock_reason = (
                'term_locked' if term_locked
                else prereq_state['code'] if not prereq_state['available']
                else sequence_state['code'] if sequence_locked
                else empty_topic_state['code'] if empty_topic_locked
                else None
            )
            adaptive_gate = adaptive_quiz_access_status(request.user, classroom, sk, progress=q_prog)
            skills_tree.append({
                'id': sk_id,
                'name': sk.name,
                'display_name': sk_bow['display_name'] or sk.name,
                'domain': sk_bow['domain'] or sk.domain or '',
                'deped_code': sk.deped_code or '',
                'week_start': sk_bow['week_start'],
                'week_end': sk_bow['week_end'],
                'week_label': sk_bow['week_label'],
                'term_number': sk.term_number,
                'grade_level': sk.grade_level,
                'parent_skill_id': parent_id,
                'parent_skill_detail': parent_skill_detail,
                'required_skill_ids': req_ids,
                'required_skills_detail': required_skills_detail,
                'mastery_p': round(availability_context.mastery_scores[sk_id], 4) if sk_id in availability_context.mastery_scores else None,
                'mastery_status': ('not_assessed' if sk_id not in availability_context.mastery_scores
                    else 'mastered' if sk_id in availability_context.mastered else 'learning'),
                'is_mastered': skill_mastered,
                'teacher_quiz_completed': q_prog.get('completed_count', 0),
                'teacher_quiz_total': q_prog.get('assigned_count', 0),
                'teacher_quiz_progress_pct': q_prog.get('progress_percent', 0),
                'has_assigned_quizzes': q_prog.get('has_assigned_quizzes', False),
                'has_in_progress_adaptive': sk_id in in_progress_adaptive_skills,
                'adaptive_unlocked': adaptive_gate['available'],
                'adaptive_lock_reason': adaptive_gate['code'],
                'adaptive_lock_detail': adaptive_gate['detail'],
                'is_skipped': q_prog.get('is_skipped', False),
                'empty_message': q_prog.get('empty_message', 'No quizzes assigned yet'),
                'is_locked': is_locked,
                'lock_reason': lock_reason,
                'availability': (
                    avail_result('term_locked', 'Your teacher has not released this term.', 'Wait for the term release or ask your teacher for access.')
                    if term_locked
                    else prereq_state if not prereq_state['available']
                    else sequence_state if sequence_locked
                    else empty_topic_state if empty_topic_locked
                    else sequence_state or prereq_state
                ),
            })


        return Response({
            'class_id': str(classroom.id),
            'class_name': classroom.name,
            'grade_level': classroom.grade_level,
            'modules': result,
            'skills': skills_tree,
            'terms': [
                {
                    'term_number': term,
                    'is_locked': bool(getattr(classroom, f'term{term}_locked')) or (
                        not any(
                            str(topic.pk) in availability_context.unlocked_topics
                            for topic in availability_context.topics
                            if topic.term_number == term
                        )
                        and any(
                            not availability_context.topic_quiz_progress.get(str(topic.pk), {}).get('completes_progression')
                            for topic in availability_context.topics
                            if topic.term_number < term
                        )
                    ),
                }
                for term in (1, 2, 3)
            ],
        })


class LessonItemCompleteView(APIView):
    """
    POST /api/v1/items/{item_id}/complete/
    Marks a LessonItem as completed for the authenticated student.
    Idempotent — safe to call multiple times.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, item_id):
        if request.user.role != SinagUser.ROLE_STUDENT:
            return Response({'error': 'Only students can mark items complete.'}, status=403)

        item = get_object_or_404(LessonItem, id=item_id, status='published')
        require_item_access(request.user, item)
        from .completion import complete_item_locked
        from sinag_core.models import QuestAttempt
        with transaction.atomic():
            Class.objects.select_for_update().get(pk=item.module.class_ref_id)
            user = SinagUser.objects.select_for_update().get(pk=request.user.pk)
            if item.type == 'activity':
                enrollment = Enrollment.objects.get(student=user, enrolled_class=item.module.class_ref)
                if not QuestAttempt.objects.filter(student=user, item=item, quest=item.quest,
                        class_ref=item.module.class_ref, started_at__gte=enrollment.enrolled_at,
                        completed_at__isnull=False).exists():
                    raise PermissionDenied('Submit a complete activity run before marking it complete.')
            if item.type == 'poll' and not LessonItemProgress.objects.filter(student=user, item=item).exclude(poll_choice=None).exists():
                raise PermissionDenied('Respond to the poll before marking it complete.')
            result, created = complete_item_locked(user, item)
        return Response(result, status=201 if created else 200)


class PollResponseView(APIView):
    """
    POST /api/v1/items/{item_id}/poll-response/
    Submits a student's poll answer and returns the class-wide tally.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, item_id):
        if request.user.role != SinagUser.ROLE_STUDENT:
            return Response({'error': 'Only students can respond to polls.'}, status=403)

        item = get_object_or_404(LessonItem, id=item_id, type='poll', status='published')
        if not item.module.is_published:
            raise PermissionDenied('This poll is not published.')
        require_class_access(request.user, item.module.class_ref)
        choice = str(request.data.get('choice', '')).strip()
        if not choice:
            return Response({'error': 'choice is required.'}, status=400)
        options = item.content.get('options', [])
        choices = {str(opt.get('id')) if isinstance(opt, dict) else f'opt_{index}' for index, opt in enumerate(options)}
        if choice not in choices:
            return Response({'error': 'Choose a valid poll option.'}, status=400)

        from .completion import complete_item_locked
        with transaction.atomic():
            Class.objects.select_for_update().get(pk=item.module.class_ref_id)
            user = SinagUser.objects.select_for_update().get(pk=request.user.pk)
            completion, _ = complete_item_locked(user, item, poll_choice=choice)

        # Return aggregate tally for this poll
        all_responses = (
            LessonItemProgress.objects
            .filter(item=item, student__enrollments__enrolled_class=item.module.class_ref)
            .exclude(poll_choice__isnull=True)
            .exclude(poll_choice='')
        )
        tally = {}
        for r in all_responses:
            tally[r.poll_choice] = tally.get(r.poll_choice, 0) + 1

        return Response({
            'status': 'recorded',
            'your_choice': choice,
            'completion': completion,
            'tally': tally,
            'total_responses': sum(tally.values()),
        })
