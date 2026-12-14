from .mastery import mastery_state
from .mastery import MASTERY_THRESHOLD
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.throttling import ScopedRateThrottle
from django.shortcuts import get_object_or_404
from django.db import IntegrityError, transaction
from django.db.models import Q, F, Count
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.utils import timezone
from datetime import timedelta

import random
import string
from .access import TeacherWritesStudentReads, require_module_access, require_item_access, require_quest_access, require_teacher_quest_access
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



def generate_invite_code():
    """Generates a random 6-character alphanumeric code for a class."""
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))


class IsTeacherForClassMutation(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False
        return request.method in permissions.SAFE_METHODS or request.user.role == 'teacher'


class ClassroomViewSet(viewsets.ModelViewSet):
    """
    Teachers can create, view, and manage classes.
    Students can view the classes they are enrolled in.
    """
    serializer_class = ClassSerializer
    permission_classes = [IsTeacherForClassMutation]

    def destroy(self, request, *args, **kwargs):
        from django.db import router
        from django.db.models.deletion import ProtectedError
        from sinag_core.models import Hint, Interaction, ScaffoldedStep, released_problem_ids
        from .core_releases import lock_quests

        instance = self.get_object()
        starter_quest_ids = [
            item.quest_id
            for item in LessonItem.objects.filter(
                module__class_ref=instance,
                quest__isnull=False,
                quest__assigned_class=instance,
                quest__is_shared=False,
                quest__content_origin='teacher',
            ).only('quest_id', 'generation_metadata')
            if isinstance(item.generation_metadata, dict)
            and item.generation_metadata.get('starter_package_id')
        ]
        try:
            with transaction.atomic():
                self.perform_destroy(instance)
                if starter_quest_ids:
                    deletable_ids = list(
                        QuestLine.objects.filter(
                            pk__in=starter_quest_ids,
                            is_shared=False,
                            content_origin='teacher',
                            assigned_class__isnull=True,
                            lesson_items__isnull=True,
                            assignments__isnull=True,
                            attempts__isnull=True,
                        ).values_list('pk', flat=True)
                    )
                    if deletable_ids:
                        lock_quests(deletable_ids)
                        released_ids = released_problem_ids()
                        blocked_quest_ids = set(
                            Interaction.objects.filter(
                                step__problem__quest_id__in=deletable_ids
                            ).values_list('step__problem__quest_id', flat=True)
                        )
                        if released_ids:
                            blocked_quest_ids.update(
                                Problem.objects.filter(
                                    quest_id__in=deletable_ids,
                                    pk__in=released_ids,
                                ).values_list('quest_id', flat=True)
                            )
                        safe_quest_ids = [qid for qid in deletable_ids if qid not in blocked_quest_ids]
                        if safe_quest_ids:
                            problem_ids = list(
                                Problem.objects.filter(quest_id__in=safe_quest_ids).values_list('pk', flat=True)
                            )
                            if problem_ids:
                                db = router.db_for_write(Problem)
                                Hint.objects.filter(step__problem_id__in=problem_ids).delete()
                                ScaffoldedStep.objects.filter(problem_id__in=problem_ids)._raw_delete(using=db)
                                Problem.objects.filter(pk__in=problem_ids)._raw_delete(using=db)
                            QuestLine.objects.filter(pk__in=safe_quest_ids).delete()
                return Response(status=status.HTTP_204_NO_CONTENT)
        except ProtectedError:
            return Response({'error': 'Classes with recorded quest runs cannot be deleted.'}, status=409)

    def get_queryset(self):
        user = self.request.user
        classes = Class.objects.select_related('teacher').annotate(enrollment_count=Count('enrollments')).order_by('grade_level', 'name')
        if user.role == 'teacher':
            return classes.filter(teacher=user)
        elif user.role == 'student':
            enrolled_class_ids = Enrollment.objects.filter(student=user).values_list('enrolled_class_id', flat=True)
            return classes.filter(id__in=enrolled_class_ids)
        return Class.objects.none()

    @transaction.atomic
    def perform_create(self, serializer):
        from sinag_core.deped_starter_modules import provision_starter_modules_for_class
        from sinag_core.models import School
        from admin_engine.subscriptions import assert_class_capacity
        if self.request.user.school_id:
            school = School.objects.select_for_update().get(pk=self.request.user.school_id)
            assert_class_capacity(school, adding=1)
        code = generate_invite_code()
        while Class.objects.filter(invite_code=code).exists():
            code = generate_invite_code()
        classroom = serializer.save(teacher=self.request.user, invite_code=code)
        include_full_curriculum = Skill.objects.filter(
            deped_code__in=('MAT7-T2-MG-W2', 'MAT7-T1-MG-W1')
        ).exists()
        provision_starter_modules_for_class(
            classroom,
            include_measurement_pilot=include_full_curriculum,
            include_five_module_expansion=include_full_curriculum,
        )

    def _teacher_class(self, request, pk):
        return get_object_or_404(Class, id=pk, teacher=request.user)

    @action(detail=True, methods=['get', 'put'], url_path='skill-prerequisites')
    def skill_prerequisites(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        if request.method == 'PUT':
            from .progression import replace_skill_graph
            replace_skill_graph(classroom, request.data.get('edges'))
        return Response({'edges': list(classroom.skill_prerequisites.values('skill_id', 'required_skill_id'))})

    @action(detail=True, methods=['get', 'post'], url_path='access-overrides')
    def access_overrides(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        from sinag_core.models import LearningAccessOverride
        if request.method == 'POST':
            from .progression import grant_override
            grant = grant_override(request.user, classroom, request.data)
            return Response({'id': str(grant.pk), 'reason': grant.reason, 'gates': grant.gates, 'expires_at': grant.expires_at}, status=201)
        grants = LearningAccessOverride.objects.filter(Q(module__class_ref=classroom) | Q(assignment__class_ref=classroom)).order_by('-created_at')
        return Response(list(grants.values('id', 'student_id', 'module_id', 'assignment_id', 'granted_by_id', 'reason', 'gates', 'expires_at', 'created_at', 'revoked_at', 'placement_attempt_id', 'placement_evidence')))

    @action(detail=True, methods=['get', 'post'], url_path='placement-exemptions')
    def placement_exemptions(self, request, pk=None):
        from .placement import grant_placement
        if request.user.role != 'teacher':
            raise PermissionDenied('Only teachers can review placement.')
        classroom = self._teacher_class(request, pk)
        if request.method == 'GET':
            from rest_framework import serializers as drf_serializers
            from sinag_core.models import QuestAttempt
            student_id = drf_serializers.UUIDField().run_validation(request.query_params.get('student_id'))
            if not Enrollment.objects.filter(student_id=student_id, enrolled_class=classroom).exists():
                raise PermissionDenied('Student is not enrolled in this class.')
            runs = QuestAttempt.objects.filter(student_id=student_id, class_ref=classroom,
                state='finalized', mode='assessment', completed_at__isnull=False).select_related('quest').order_by('-completed_at', '-pk')[:50]
            return Response({'attempts': [{'id': str(run.pk), 'name': run.quest.name,
                'completed_at': run.completed_at} for run in runs], 'limit': 50,
                'note': 'Recent completed assessments. Eligibility and coverage are validated when granting.'})
        grant = grant_placement(request.user, classroom, request.data)
        return Response({'id': str(grant.pk), 'placement_attempt_id': str(grant.placement_attempt_id),
            'placement_evidence': grant.placement_evidence, 'expires_at': grant.expires_at,
            'gates': grant.gates, 'completion_credit': False}, status=201)

    @action(detail=True, methods=['post'], url_path=r'access-overrides/(?P<override_id>[^/.]+)/revoke')
    @transaction.atomic
    def revoke_override(self, request, pk=None, override_id=None):
        classroom = self._teacher_class(request, pk)
        Class.objects.select_for_update().get(pk=classroom.pk)
        from sinag_core.models import LearningAccessOverride
        from rest_framework import serializers as drf_serializers
        override_id = drf_serializers.UUIDField().run_validation(override_id)
        grant = get_object_or_404(LearningAccessOverride, Q(module__class_ref=classroom) | Q(assignment__class_ref=classroom), pk=override_id)
        if grant.revoked_at is None:
            grant.revoked_at = timezone.now(); grant.save(update_fields=['revoked_at'])
        return Response({'id': str(grant.pk), 'revoked_at': grant.revoked_at})

    @action(detail=True, methods=['get'])
    def roster(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        enrollments = classroom.enrollments.select_related('student', 'student__school').order_by(
            'student__last_name', 'student__first_name', 'student__username'
        )
        return Response(EnrollmentSerializer(enrollments, many=True).data)

    @action(detail=True, methods=['get'], url_path='eligible-students')
    def eligible_students(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        enrolled_ids = Enrollment.objects.values_list('student_id', flat=True)
        students = SinagUser.objects.filter(role='student', is_active=True).exclude(id__in=enrolled_ids)
        students = students.filter(school_id=request.user.school_id)
        return Response(RosterStudentSerializer(students.select_related('school'), many=True).data)

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def enroll(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        student_ids = request.data.get('student_ids', [])
        if not isinstance(student_ids, list) or not student_ids:
            return Response({'error': 'student_ids must be a non-empty list.'}, status=status.HTTP_400_BAD_REQUEST)
        students = SinagUser.objects.select_for_update().filter(id__in=student_ids, role='student', is_active=True).order_by('pk')
        students = list(students.filter(school_id=request.user.school_id))
        found_ids = {str(student.id) for student in students}
        if any(str(student_id) not in found_ids for student_id in student_ids):
            return Response({'error': 'One or more students are invalid or belong to another school.'}, status=status.HTTP_400_BAD_REQUEST)
        if Enrollment.objects.filter(student__in=students).exclude(enrolled_class=classroom).exists():
            return Response({'error': 'A selected student is already enrolled in another class. Remove them from their current class before enrolling them here.'}, status=400)
        created_count = 0
        for student in students:
            _, created = Enrollment.objects.get_or_create(enrolled_class=classroom, student=student)
            created_count += int(created)
        return Response({'message': f'{created_count} student(s) added.', 'added': created_count}, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['delete'], url_path=r'roster/(?P<student_id>[^/.]+)')
    @transaction.atomic
    def remove_student(self, request, pk=None, student_id=None):
        classroom = self._teacher_class(request, pk)
        Class.objects.select_for_update().get(pk=classroom.pk)
        get_object_or_404(Enrollment, enrolled_class=classroom, student_id=student_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['get'], url_path=r'roster/(?P<student_id>[^/.]+)/profile')
    def roster_profile(self, request, pk=None, student_id=None):
        classroom = self._teacher_class(request, pk)
        student = get_object_or_404(SinagUser, id=student_id, enrollments__enrolled_class=classroom)
        if student.school_id and student.school_id != classroom.teacher.school_id:
            raise PermissionDenied('This enrollment belongs to another school.')
        enrollment = Enrollment.objects.get(enrolled_class=classroom, student=student)

        # Mastery stats
        from sinag_core.curriculum_sequence import skill_curriculum_sort_key
        from sinag_core.models import UserMastery
        masteries = sorted(
            UserMastery.objects.filter(user=student, skill__grade_level=classroom.grade_level).select_related('skill'),
            key=lambda m: skill_curriculum_sort_key(m.skill),
        )
        mastery_data = [
            {
                'skill_name': m.skill.name,
                'p_l': m.p_l,
                'is_mastered': mastery_state(m)['is_mastered']
            }
            for m in masteries
        ]

        # Homework stats
        from sinag_core.models import QuestProgress, QuestLine
        from sinag_core.models import QuestAssignment
        assignments = QuestAssignment.objects.filter(class_ref=classroom, is_active=True).filter(Q(target_student__isnull=True) | Q(target_student=student))
        assigned_quests_count = assignments.count()
        completed_quests_count = QuestProgress.objects.filter(
            student=student,
            class_ref=classroom,
            status='completed'
        ).filter(quest_id__in=assignments.values('quest_id')).count()

        return Response({
            'id': student.id,
            'first_name': student.first_name,
            'last_name': student.last_name,
            'username': student.username,
            'student_id_number': student.student_id_number,
            'current_xp': student.current_xp, 'lifetime_xp': student.lifetime_xp, 'lifetime_xp_is_estimate': student.lifetime_xp_is_estimate,
            'level': student.level,
            'login_streak': student.login_streak,
            'last_login_date': student.last_login_date,
            'enrolled_at': enrollment.enrolled_at,
            'mastery_stats': mastery_data,
            'homework_assigned': assigned_quests_count,
            'homework_completed': completed_quests_count,
        })

    @action(detail=True, methods=['post'], url_path='regenerate-invite-code')
    def regenerate_invite_code(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        code = generate_invite_code()
        while Class.objects.filter(invite_code=code).exists():
            code = generate_invite_code()
        classroom.invite_code = code
        classroom.save(update_fields=['invite_code'])
        return Response({'invite_code': code})

    @action(detail=True, methods=['patch'], url_path='curriculum-terms')
    def curriculum_terms(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        term_number = request.data.get('term_number')
        locked = request.data.get('locked')
        if term_number not in [1, 2, 3] or not isinstance(locked, bool):
            return Response({'error': 'term_number must be 1, 2, or 3 and locked must be true or false.'}, status=status.HTTP_400_BAD_REQUEST)
        field = f'term{term_number}_locked'
        setattr(classroom, field, locked)
        classroom.save(update_fields=[field])
        return Response(ClassSerializer(classroom).data)

    @action(detail=True, methods=['post'], url_path='bulk-publish-content')
    def bulk_publish_content(self, request, pk=None):
        """Publish (LIVE) or unpublish (DRAFT) modules and their inner items in bulk.

        Accepts:
        - action: 'publish' | 'draft'
        - module_ids (optional list[UUID]): limit to specific modules
        - item_ids (optional list[UUID]): limit inner item updates to specific items
          (when publishing specific items, their parent modules are also set LIVE so
          students can access them; when drafting specific items only, parent modules
          remain untouched unless also listed in module_ids)
        - term_number (optional 1|2|3): limit to modules in a specific term when
          neither module_ids nor item_ids is provided
        Never auto-publishes AI items awaiting or rejected from teacher review.
        """
        classroom = self._teacher_class(request, pk)
        action = str(request.data.get('action') or '').strip().lower()
        if action not in ('publish', 'draft'):
            return Response({'error': "action must be 'publish' or 'draft'."}, status=status.HTTP_400_BAD_REQUEST)

        target_pub = (action == 'publish')
        has_module_ids = 'module_ids' in request.data and request.data.get('module_ids') is not None
        has_item_ids = 'item_ids' in request.data and request.data.get('item_ids') is not None
        term_number = request.data.get('term_number')

        with transaction.atomic():
            if has_item_ids:
                raw_mod_ids = request.data.get('module_ids') if isinstance(request.data.get('module_ids'), list) else []
                raw_item_ids = request.data.get('item_ids') if isinstance(request.data.get('item_ids'), list) else []

                valid_mod_ids = set(
                    LessonModule.objects.filter(class_ref=classroom, pk__in=raw_mod_ids)
                    .values_list('pk', flat=True)
                )
                items_qs = LessonItem.objects.filter(module__class_ref=classroom, pk__in=raw_item_ids)

                if target_pub:
                    publishable_items_qs = (
                        items_qs.exclude(type='ai_lesson').exclude(ai_generated=True)
                    )
                    parent_mod_ids = set(publishable_items_qs.values_list('module_id', flat=True))
                    valid_mod_ids.update(parent_mod_ids)
                    updated_modules = (
                        LessonModule.objects.filter(pk__in=valid_mod_ids, is_published=False)
                        .update(is_published=True)
                        if valid_mod_ids
                        else 0
                    )
                    updated_items = publishable_items_qs.filter(status='draft').update(status='published')
                else:
                    updated_modules = (
                        LessonModule.objects.filter(pk__in=valid_mod_ids, is_published=True)
                        .update(is_published=False)
                        if valid_mod_ids
                        else 0
                    )
                    updated_items = items_qs.filter(status='published').update(status='draft')
            else:
                modules_qs = LessonModule.objects.filter(class_ref=classroom)
                items_qs = LessonItem.objects.filter(module__class_ref=classroom)
                if has_module_ids:
                    raw_mod_ids = request.data.get('module_ids') if isinstance(request.data.get('module_ids'), list) else []
                    if not raw_mod_ids:
                        return Response({'action': action, 'updated_modules': 0, 'updated_items': 0})
                    modules_qs = modules_qs.filter(pk__in=raw_mod_ids)
                    items_qs = items_qs.filter(module_id__in=raw_mod_ids)
                elif term_number in (1, 2, 3, '1', '2', '3'):
                    term_int = int(term_number)
                    modules_qs = modules_qs.filter(skill__term_number=term_int)
                    items_qs = items_qs.filter(module__skill__term_number=term_int)

                updated_modules = modules_qs.filter(is_published=(not target_pub)).update(is_published=target_pub)
                if target_pub:
                    updated_items = (
                        items_qs.filter(status='draft')
                        .exclude(type='ai_lesson')
                        .exclude(ai_generated=True)
                        .update(status='published')
                    )
                else:
                    updated_items = items_qs.filter(status='published').update(status='draft')

        return Response({
            'action': action,
            'updated_modules': updated_modules,
            'updated_items': updated_items,
        })

    @action(detail=True, methods=['get'], url_path='educational-quests')
    def educational_quests(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        from django.db.models import Count
        from sinag_core.curriculum_sequence import (
            get_skill_curriculum_placement,
            skill_curriculum_sort_key,
        )
        from sinag_core.models import QuestAssignment, QuestAttempt, QuestProgress, RemediationPlan

        # Identify ALL targeted remedial / BKT follow-up quests so they never mix into
        # class-wide Homework or the reusable Quest Library.
        remediation_quest_ids = set(
            LessonTemplate.objects.filter(
                Q(remediation__isnull=False)
                | Q(generation_metadata__mastery_followup=True)
                | Q(generation_metadata__origin='mastery_followup'),
                published_quest__isnull=False,
            ).values_list('published_quest_id', flat=True)
        )
        remediation_quest_ids.update(
            QuestLine.objects.filter(content_origin__in=['remediation', 'question_bank']).values_list('pk', flat=True)
        )
        for p_qid, f_qid in RemediationPlan.objects.filter(
            source_attempt__class_ref=classroom
        ).values_list('practice_assignment__quest_id', 'followup_assignment__quest_id'):
            if p_qid:
                remediation_quest_ids.add(p_qid)
            if f_qid:
                remediation_quest_ids.add(f_qid)
        targeted_assignment_quest_ids = set(
            QuestAssignment.objects.filter(
                class_ref=classroom, target_student__isnull=False,
            ).values_list('quest_id', flat=True)
        )
        excluded_from_homework = remediation_quest_ids | targeted_assignment_quest_ids

        # 1. Class-wide Assigned Homework (target_student IS NULL only, never remedials or Teacher Studio quizzes)
        assigned = list(
            QuestLine.objects.filter(
                assignments__class_ref=classroom,
                assignments__is_active=True,
                assignments__target_student__isnull=True,
            )
            .exclude(pk__in=excluded_from_homework)
            .exclude(content_origin__in=['teacher_quiz', 'core_pool', 'remediation', 'question_bank'])
            .select_related('skill')
            .annotate(problem_count=Count('problems', distinct=True))
            .distinct()
        )
        assigned.sort(key=lambda q: (skill_curriculum_sort_key(q.skill), (q.name or '').lower()))

        # 2. Segregated BKT Remedials & Follow-Ups (student-targeted assignments in this class)
        targeted_assignments = list(
            QuestAssignment.objects.filter(
                class_ref=classroom,
                is_active=True,
                target_student__isnull=False,
            )
            .select_related('quest__skill', 'target_student')
            .order_by('-assigned_at')
        )
        targeted_ids = [a.pk for a in targeted_assignments]
        targeted_quest_ids = list({a.quest_id for a in targeted_assignments})
        problem_counts = (
            dict(
                QuestLine.objects.filter(pk__in=targeted_quest_ids)
                .annotate(problem_count=Count('problems', distinct=True))
                .values_list('pk', 'problem_count')
            )
            if targeted_quest_ids
            else {}
        )
        from .remediation import remedial_reason_info
        plan_by_assignment = {}
        if targeted_ids:
            for plan in RemediationPlan.objects.filter(
                Q(practice_assignment_id__in=targeted_ids) | Q(followup_assignment_id__in=targeted_ids)
            ).only('id', 'practice_assignment_id', 'followup_assignment_id', 'origin', 'generation_metadata'):
                reason = remedial_reason_info(plan)
                if plan.practice_assignment_id in targeted_ids:
                    plan_by_assignment[plan.practice_assignment_id] = (
                        'practice',
                        'Remedial Practice',
                        reason['remedial_reason_label'],
                        False,
                    )
                if plan.followup_assignment_id in targeted_ids:
                    kind = 'followup' if plan.practice_assignment_id else 'mastery_followup'
                    label = 'Remedial Follow-up' if plan.practice_assignment_id else reason['remedial_reason_label']
                    plan_by_assignment[plan.followup_assignment_id] = (
                        kind,
                        label,
                        reason['remedial_reason_label'],
                        False,
                    )
        progress_by_pair = (
            {
                (row.quest_id, row.student_id): row
                for row in QuestProgress.objects.filter(
                    class_ref=classroom,
                    quest_id__in=targeted_quest_ids,
                )
            }
            if targeted_quest_ids
            else {}
        )
        attempts_by_assignment = {}
        if targeted_ids:
            for att in QuestAttempt.objects.filter(
                class_ref=classroom,
                assignment_id__in=targeted_ids,
            ).only('assignment_id', 'state', 'completed_at').order_by('-started_at'):
                attempts_by_assignment.setdefault(att.assignment_id, att)

        now = timezone.now()
        remedials_payload = []
        status_rank = {'in_progress': 0, 'pending': 1, 'overdue': 2, 'completed': 3}
        for a in targeted_assignments:
            quest = a.quest
            skill = quest.skill
            student = a.target_student
            bow = get_skill_curriculum_placement(
                skill.deped_code,
                grade_level=skill.grade_level,
                term_number=skill.term_number,
                domain=skill.domain or '',
            )
            kind, label, reason_label, req_by_student = plan_by_assignment.get(
                a.pk,
                ('mastery_followup', 'Additional mastery questions', 'Additional mastery questions', False),
            )
            prog = progress_by_pair.get((a.quest_id, a.target_student_id))
            att = attempts_by_assignment.get(a.pk)
            completed_at = None
            if (att and att.completed_at) or (prog and prog.status == 'completed'):
                rem_status = 'completed'
                completed_at = (att.completed_at if att and att.completed_at else prog.completed_at if prog else None)
            elif att and att.state == 'in_progress':
                rem_status = 'in_progress'
            elif a.due_date and a.due_date < now:
                rem_status = 'overdue'
            else:
                rem_status = 'pending'
            student_name = (f"{student.first_name} {student.last_name}".strip() or student.username) if student else ''
            remedials_payload.append({
                '_sort': (
                    0 if req_by_student else 1,
                    skill_curriculum_sort_key(skill),
                    status_rank.get(rem_status, 9),
                    student_name.lower(),
                ),
                'id': str(a.pk),
                'assignment_id': str(a.pk),
                'quest_id': str(quest.pk),
                'name': quest.name,
                'skill': str(skill.pk),
                'skill_name': skill.name,
                'skill_display_name': bow.get('display_name') or skill.name,
                'skill_term_number': skill.term_number,
                'skill_deped_code': skill.deped_code or '',
                'skill_week_label': bow.get('week_label') or '',
                'skill_week_start': bow.get('week_start'),
                'target_student_id': str(a.target_student_id),
                'target_student_name': student_name,
                'remedial_kind': kind,
                'remedial_label': label,
                'remedial_reason_label': reason_label,
                'requested_by_student': req_by_student,
                'status': rem_status,
                'completed_at': completed_at.isoformat() if completed_at else None,
                'due_date': a.due_date.isoformat() if a.due_date else None,
                'assigned_at': a.assigned_at.isoformat() if a.assigned_at else None,
                'problem_count': problem_counts.get(quest.pk, 0),
            })
        remedials_payload.sort(key=lambda row: row['_sort'])
        for row in remedials_payload:
            row.pop('_sort', None)

        # 3. Reusable Quest Library (sorted by Term -> Week -> Topic -> Title; never Teacher Studio quizzes)
        available = list(
            QuestLine.objects.filter(
                lesson_items__isnull=True,
                skill__grade_level=classroom.grade_level,
            )
            .exclude(
                assignments__class_ref=classroom,
                assignments__is_active=True,
                assignments__target_student__isnull=True,
            )
            .exclude(pk__in=excluded_from_homework)
            .exclude(content_origin__in=['teacher_quiz', 'core_pool', 'remediation', 'question_bank'])
            .filter(
                Q(created_by__isnull=True, is_shared=True) | Q(created_by=request.user),
            )
            .select_related('skill')
            .annotate(problem_count=Count('problems', distinct=True))
            .distinct()
        )
        available.sort(key=lambda q: (skill_curriculum_sort_key(q.skill), (q.name or '').lower()))

        from .serializers import HomeworkSummarySerializer
        from .mastery import teacher_generated_quest_ids
        from sinag_core.models import Problem

        assigned_ids = {q.pk for q in assigned}
        # Fetch ALL module quizzes (DepEd starter + teacher AI, both draft & live) for the Quizzes tab,
        # excluding targeted remedial quests so remedials stay segregated.
        module_activity_items = list(
            LessonItem.objects.filter(
                module__class_ref=classroom,
                type='activity',
                quest__isnull=False,
            )
            .exclude(quest_id__in=excluded_from_homework)
            .select_related('module', 'module__skill', 'quest', 'quest__skill')
            .order_by('module__order', 'order', 'created_at')
        )
        module_activity_quest_ids = list({it.quest_id for it in module_activity_items})
        module_ai_quest_ids = {
            it.quest_id
            for it in module_activity_items
            if it.status == 'published' and it.ai_generated
        }
        extra_ids = module_ai_quest_ids - assigned_ids
        extra_module_quizzes = (
            list(
                QuestLine.objects.filter(pk__in=extra_ids)
                .select_related('skill')
                .annotate(problem_count=Count('problems', distinct=True))
                .distinct()
            )
            if extra_ids
            else []
        )
        all_candidates = assigned + available + extra_module_quizzes
        candidate_ids = list({q.pk for q in all_candidates} | set(module_activity_quest_ids))
        teacher_ai_ids = teacher_generated_quest_ids(candidate_ids)

        module_problem_counts = (
            dict(
                Problem.objects.filter(quest_id__in=module_activity_quest_ids)
                .values('quest_id')
                .annotate(c=Count('id'))
                .values_list('quest_id', 'c')
            )
            if module_activity_quest_ids
            else {}
        )

        # Bulk-preload assignments and student progress in 2 queries instead of N+1 per quest/student.
        assignments_by_quest = {}
        if candidate_ids:
            for asgn in (
                QuestAssignment.objects.filter(
                    class_ref=classroom,
                    quest_id__in=candidate_ids,
                    is_active=True,
                    target_student__isnull=True,
                )
                .select_related('class_ref')
                .order_by('pk')
            ):
                assignments_by_quest.setdefault(asgn.quest_id, asgn)

        progress_by_quest = {}
        progress_quest_ids = list({q.pk for q in (assigned + extra_module_quizzes)} | set(module_activity_quest_ids))
        if progress_quest_ids:
            for prog in QuestProgress.objects.filter(
                class_ref=classroom,
                quest_id__in=progress_quest_ids,
            ).select_related('student'):
                progress_by_quest.setdefault(prog.quest_id, []).append(prog)

        context = {
            'request': request,
            'classroom': classroom,
            'class_wide_only': True,
            'assignments_by_quest': assignments_by_quest,
            'progress_by_quest': progress_by_quest,
        }

        assigned_data = HomeworkSummarySerializer(assigned, many=True, context=context).data
        for q, row in zip(assigned, assigned_data):
            row['is_teacher_quiz'] = q.pk in teacher_ai_ids
            row['content_origin'] = q.content_origin

        available_data = HomeworkSummarySerializer(available, many=True, context=context).data
        for q, row in zip(available, available_data):
            row['is_teacher_quiz'] = q.pk in teacher_ai_ids
            row['content_origin'] = q.content_origin

        extra_data = HomeworkSummarySerializer(extra_module_quizzes, many=True, context=context).data
        for q, row in zip(extra_module_quizzes, extra_data):
            row['is_teacher_quiz'] = q.pk in teacher_ai_ids
            row['content_origin'] = q.content_origin

        module_quizzes = []
        for item in module_activity_items:
            quest = item.quest
            skill = item.module.skill or quest.skill
            bow = get_skill_curriculum_placement(
                skill.deped_code,
                grade_level=skill.grade_level,
                term_number=skill.term_number,
                domain=skill.domain or '',
            )
            is_tq = bool(item.ai_generated or quest.pk in teacher_ai_ids)
            is_live = bool(item.module.is_published and item.status == 'published')
            prog_rows = [
                {
                    'id': str(p.pk),
                    'student': str(p.student_id),
                    'student_name': (f"{p.student.first_name} {p.student.last_name}".strip() or p.student.username),
                    'student_username': p.student.username,
                    'status': p.status,
                    'completed_at': p.completed_at.isoformat() if p.completed_at else None,
                }
                for p in progress_by_quest.get(quest.pk, [])
            ]
            quiz_title = item.title or quest.name
            module_quizzes.append({
                '_sort': (
                    skill_curriculum_sort_key(skill),
                    item.module.order,
                    item.order,
                    quiz_title.lower(),
                ),
                'id': str(quest.pk),
                'item_id': str(item.pk),
                'module_id': str(item.module_id),
                'module_title': item.module.title,
                'module_is_published': bool(item.module.is_published),
                'item_status': item.status,
                'is_live': is_live,
                'name': quiz_title,
                'skill': str(skill.pk),
                'skill_name': skill.name,
                'skill_display_name': bow.get('display_name') or skill.name,
                'skill_term_number': skill.term_number,
                'skill_deped_code': skill.deped_code or '',
                'skill_week_label': bow.get('week_label') or '',
                'skill_week_start': bow.get('week_start'),
                'source_kind': 'teacher_ai' if is_tq else 'deped_starter',
                'is_teacher_quiz': is_tq,
                'is_module_quiz': True,
                'is_assigned': False,
                'due_date': None,
                'problem_count': module_problem_counts.get(quest.pk, 0),
                'progress': prog_rows,
            })
        module_quizzes.sort(key=lambda row: row['_sort'])
        for row in module_quizzes:
            row.pop('_sort', None)

        teacher_quizzes_assigned = [
            {**row, 'is_assigned': True}
            for row in (assigned_data + extra_data)
            if row.get('is_teacher_quiz')
        ]
        teacher_quizzes_ready = [
            {**row, 'is_assigned': False}
            for row in available_data
            if row.get('is_teacher_quiz')
        ]
        return Response({
            'assigned': assigned_data,
            'remedials': remedials_payload,
            'available': available_data,
            'module_quizzes': module_quizzes,
            'teacher_quizzes': {
                'assigned': teacher_quizzes_assigned,
                'ready': teacher_quizzes_ready,
            },
        })

    @action(detail=True, methods=['get'], url_path='skills')
    def skills(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        from .school_skills import effective_skill_placement
        from .topic_progression import ordered_topics

        skills = ordered_topics(classroom)
        data = []
        for s in skills:
            bow = effective_skill_placement(s)
            data.append({
                'id': str(s.id),
                'name': s.name,
                'display_name': bow['display_name'] or s.name,
                'term_number': s.term_number,
                'grade_level': s.grade_level,
                'domain': bow['domain'] or s.domain or '',
                'deped_code': s.deped_code or '',
                'week_start': bow['week_start'],
                'week_end': bow['week_end'],
                'week_label': bow['week_label'],
            })
        return Response(data)

    @action(detail=True, methods=['get'])
    def curriculum(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        from sinag_core.curriculum_sequence import skill_curriculum_sort_key

        modules = list(
            LessonModule.objects
            .filter(class_ref=classroom)
            .select_related('skill')
            .prefetch_related('items')
        )
        modules.sort(key=lambda mod: (skill_curriculum_sort_key(mod.skill), mod.order, mod.created_at))
        serializer = LessonModuleSerializer(modules, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=['get', 'post'], url_path='starter-packages')
    def starter_packages(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        from sinag_core.curriculum_inventory import (
            STARTER_CURRICULUM_INVENTORY,
            get_topic_coverage_for_grade,
        )
        from sinag_core.deped_starter_modules import (
            ensure_shared_deped_quests,
            upgrade_starter_packages_for_class,
        )

        grade_inventory = [
            dict(entry)
            for entry in STARTER_CURRICULUM_INVENTORY
            if entry['sinag_grade'] == classroom.grade_level
        ]
        coverage_sheet = get_topic_coverage_for_grade(classroom.grade_level)
        if request.method == 'GET':
            include_expansion_q = str(
                request.query_params.get('include_five_module_expansion', 'false')
            ).lower() in ('1', 'true', 'yes')
            preview = upgrade_starter_packages_for_class(
                classroom,
                include_measurement_pilot=(classroom.grade_level == 7),
                include_five_module_expansion=include_expansion_q,
                apply=False,
            )
            return Response({
                'class_id': str(classroom.id),
                'grade_level': classroom.grade_level,
                'inventory': grade_inventory,
                'coverage_sheet': coverage_sheet,
                'preview': preview,
            })

        apply_changes = bool(request.data.get('apply', False))
        package_ids = request.data.get('package_ids')
        if package_ids is not None and not isinstance(package_ids, list):
            return Response(
                {'error': 'package_ids must be a list of package IDs or omitted.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        include_pilot = bool(
            request.data.get('include_measurement_pilot', classroom.grade_level == 7)
        )
        include_expansion = bool(
            request.data.get('include_five_module_expansion', False)
        )
        result = upgrade_starter_packages_for_class(
            classroom,
            package_ids=package_ids,
            include_measurement_pilot=include_pilot,
            include_five_module_expansion=include_expansion,
            apply=apply_changes,
        )
        shared_result = ensure_shared_deped_quests(apply=apply_changes)
        return Response({
            'mode': 'apply' if apply_changes else 'dry_run',
            'class_upgrade': result,
            'shared_quests': shared_result,
            'inventory': grade_inventory,
            'coverage_sheet': coverage_sheet,
        })

    @action(detail=True, methods=['get'])
    def analytics(self, request, pk=None):
        from .insights import class_insights, class_heatmap, class_csv
        classroom = self._teacher_class(request, pk)
        if request.query_params.get('export') == 'csv':
            return class_csv(class_insights(classroom, request.query_params))
        if request.query_params.get('view') == 'heatmap':
            return Response(class_heatmap(classroom, request.query_params))
        return Response(class_insights(classroom, request.query_params))

    @action(detail=True, methods=['get'], url_path='analytics/cell')
    def analytics_cell(self, request, pk=None):
        from rest_framework import serializers as drf_serializers
        from .insights import heatmap_cell_detail
        classroom = self._teacher_class(request, pk)
        raw_student = request.query_params.get('student_id')
        raw_skill = request.query_params.get('skill_id')
        if not raw_student or not raw_skill:
            raise APIValidationError('student_id and skill_id are required.')
        student_id = drf_serializers.UUIDField().run_validation(raw_student)
        skill_id = drf_serializers.UUIDField().run_validation(raw_skill)
        return Response(heatmap_cell_detail(classroom, student_id, skill_id))

    @action(detail=True, methods=['get'], url_path='topic-monitoring')
    def topic_monitoring(self, request, pk=None):
        from rest_framework import serializers as drf_serializers
        from .insights import topic_monitoring as build_topic_monitoring
        classroom = self._teacher_class(request, pk)
        raw_skill = request.query_params.get('skill_id')
        skill_id = drf_serializers.UUIDField().run_validation(raw_skill) if raw_skill else None
        return Response(build_topic_monitoring(classroom, skill_id=skill_id))

    @action(detail=True, methods=['post'], url_path='assign-quest')
    @transaction.atomic
    def assign_quest(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        classroom = Class.objects.select_for_update().get(pk=classroom.pk)
        quest = get_object_or_404(QuestLine.objects.select_for_update(), id=request.data.get('quest_id'))
        from sinag_core.models import QuestAssignment
        assignment = QuestAssignment.objects.filter(quest=quest, class_ref=classroom, is_active=True, target_student__isnull=True).first()
        already_assigned = assignment is not None
        from rest_framework import serializers as drf_serializers
        due_date = assignment.due_date if already_assigned else (
            drf_serializers.DateTimeField().run_validation(request.data['due_date']) if request.data.get('due_date') else timezone.now() + timedelta(days=7)
        )
        mode = drf_serializers.ChoiceField(choices=['assessment', 'practice']).run_validation(request.data.get('mode', 'assessment'))
        time_limit = drf_serializers.IntegerField(min_value=60, max_value=10800).run_validation(request.data.get('time_limit_seconds', 900))
        require_teacher_quest_access(request.user, quest)
        if LessonTemplate.objects.filter(published_quest=quest, remediation__isnull=False).exists():
            raise APIValidationError('Release targeted practice through its remediation plan, not as class-wide homework.')
        if quest.lesson_items.exclude(module__class_ref=classroom).exists():
            raise APIValidationError('This quest is linked to another class module.')
        if quest.skill.grade_level != classroom.grade_level:
            return Response({'error': 'This quest is for a different grade level.'}, status=status.HTTP_400_BAD_REQUEST)
        from .completion import quest_steps
        if not quest_steps(quest) or quest.problems.filter(steps__isnull=True).exists():
            raise APIValidationError('This quest has incomplete assessment content.')
        if not already_assigned:
            assignment, _ = QuestAssignment.objects.update_or_create(quest=quest, class_ref=classroom, target_student=None,
                defaults={'due_date': due_date, 'is_active': True, 'mode': mode, 'time_limit_seconds': time_limit})

        # Create QuestProgress for all enrolled students
        from sinag_core.models import QuestProgress, Enrollment
        enrollments = Enrollment.objects.filter(enrolled_class=classroom)
        progress_entries = [
            QuestProgress(student=e.student, quest=quest, class_ref=classroom, status='overdue' if due_date and due_date < timezone.now() else 'pending')
            for e in enrollments
        ]
        QuestProgress.objects.bulk_create(progress_entries, ignore_conflicts=True)

        return Response(QuestLineSerializer(quest, context={'request': request, 'classroom': classroom}).data, status=200 if already_assigned else 201)

    @action(detail=True, methods=['post'], url_path=r'unassign-quest/(?P<quest_id>[^/.]+)')
    @transaction.atomic
    def unassign_quest(self, request, pk=None, quest_id=None):
        classroom = self._teacher_class(request, pk)
        classroom = Class.objects.select_for_update().get(pk=classroom.pk)
        from sinag_core.models import QuestAssignment, QuestAttempt, QuestProgress, Enrollment
        assignments = QuestAssignment.objects.select_for_update().filter(quest_id=quest_id, class_ref=classroom, is_active=True)
        get_object_or_404(QuestLine.objects.filter(assignments__in=assignments).distinct(), pk=quest_id)
        assignments.update(is_active=False, withdrawn_at=timezone.now())
        # Preserve all finalized attempts & completed QuestProgress records; cancel only unfinished runs.
        QuestProgress.objects.filter(quest_id=quest_id, class_ref=classroom).exclude(status='completed').delete()
        QuestAttempt.objects.filter(quest_id=quest_id, class_ref=classroom, completed_at__isnull=True).exclude(state='finalized').update(state='cancelled')
        from .topic_progression import ensure_persistent_unlocks
        for enrollment in Enrollment.objects.filter(enrolled_class=classroom).select_related('student'):
            ensure_persistent_unlocks(enrollment.student, classroom)
        return Response(status=status.HTTP_204_NO_CONTENT)


class JoinClassView(APIView):
    """
    Students POST to this endpoint with `{"invite_code": "XJ92K"}` to join a class.
    """
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        if request.user.role != 'student':
            return Response({"error": "Only students can join classes."}, status=status.HTTP_403_FORBIDDEN)

        code = request.data.get('invite_code')
        if not code:
            return Response({"error": "invite_code is required."}, status=status.HTTP_400_BAD_REQUEST)

        student = SinagUser.objects.select_for_update().get(pk=request.user.pk)
        target_class = get_object_or_404(Class, invite_code=code.upper().strip())
        if request.user.school_id and request.user.school_id != target_class.teacher.school_id:
            raise PermissionDenied('This invite belongs to another school.')

        if Enrollment.objects.filter(student=request.user, enrolled_class=target_class).exists():
            return Response({"error": "You are already enrolled in this class."}, status=status.HTTP_400_BAD_REQUEST)

        if Enrollment.objects.filter(student=student).exists():
            return Response({'error': 'You are already enrolled in another class. Ask your teacher to remove you from your current class before joining another.'}, status=400)

        Enrollment.objects.create(student=request.user, enrolled_class=target_class)
        if request.user.school_id is None and target_class.teacher.school_id is not None:
            request.user.school_id = target_class.teacher.school_id
            request.user.save(update_fields=['school'])
        return Response({"message": f"Successfully joined {target_class.name}!"}, status=status.HTTP_201_CREATED)


class MyClassLeaderboardView(APIView):
    """Rank students by XP in their class or school-wide grade cohort."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != SinagUser.ROLE_STUDENT:
            return Response({"error": "Only students can view class rankings."}, status=status.HTTP_403_FORBIDDEN)

        scope = request.query_params.get('scope', 'class').lower()
        if scope not in ('class', 'school'):
            return Response({"error": "scope must be either class or school."}, status=status.HTTP_400_BAD_REQUEST)

        enrollment = (
            Enrollment.objects.filter(student=request.user)
            .select_related('enrolled_class', 'enrolled_class__teacher__school')
            .order_by('-enrolled_at')
            .first()
        )
        if enrollment is None:
            return Response({"error": "Join a class to view its ranking."}, status=status.HTTP_404_NOT_FOUND)

        school = request.user.school or enrollment.enrolled_class.teacher.school
        if scope == 'school' and school is None:
            return Response({"error": "Your account is not connected to a school."}, status=status.HTTP_404_NOT_FOUND)

        student_filter = {
            'role': SinagUser.ROLE_STUDENT,
            'is_active': True,
        }
        if scope == 'school':
            student_filter['school'] = school
            student_filter['enrollments__enrolled_class__grade_level'] = enrollment.enrolled_class.grade_level
        else:
            student_filter['enrollments__enrolled_class'] = enrollment.enrolled_class

        students = (
            SinagUser.objects.filter(**student_filter)
            .distinct()
            .order_by('-lifetime_xp', 'first_name', 'last_name', 'username')
        )

        rankings = []
        equipped_borders = {
            entry.user_id: entry.item.asset_key
            for entry in UserInventory.objects.filter(
                user__in=students, is_equipped=True, item__asset_key__startswith='avatar-border-'
            ).select_related('item')
        }
        previous_xp = None
        displayed_rank = 0
        for position, student in enumerate(students, start=1):
            if student.lifetime_xp != previous_xp:
                displayed_rank = position
                previous_xp = student.lifetime_xp
            rankings.append({
                "user_id": str(student.id),
                "rank": displayed_rank,
                "first_name": student.first_name,
                "last_name": student.last_name,
                "username": student.username,
                "xp": student.lifetime_xp,
                "lifetime_xp_is_estimate": student.lifetime_xp_is_estimate,
                "level": student.level,
                "avatar_id": student.avatar_id,
                "border_asset_key": equipped_borders.get(student.id),
                "profile_banner": "midnight" if student.profile_banner in ("cats", "snack") else student.profile_banner,
                "is_me": student.id == request.user.id,
            })

        return Response({
            "class_id": str(enrollment.enrolled_class_id),
            "class_name": enrollment.enrolled_class.name,
            "school_id": str(school.id) if school else None,
            "school_name": school.name if school else None,
            "grade_level": enrollment.enrolled_class.grade_level,
            "scope": scope,
            "rankings": rankings,
        })


class MyClassModulesView(APIView):
    """Return only modules matching the requesting student's class grade."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != SinagUser.ROLE_STUDENT:
            return Response({"error": "Only students can view class modules."}, status=status.HTTP_403_FORBIDDEN)

        summary_only = request.query_params.get('summary') == '1'
        enrollment = (
            Enrollment.objects.filter(student=request.user)
            .select_related('enrolled_class__teacher')
            .order_by('-enrolled_at')
            .first()
        )
        if enrollment is None:
            return Response({"error": "Join a class to view your modules."}, status=status.HTTP_404_NOT_FOUND)

        classroom = enrollment.enrolled_class
        from .access import require_class_access
        require_class_access(request.user, classroom, enrollment=enrollment)
        from django.db.models import Count, Prefetch
        from .availability import ModuleAvailabilityContext, result as avail_result
        all_class_modules = list(
            LessonModule.objects.filter(class_ref=classroom)
            .select_related('skill', 'prerequisite')
            .prefetch_related(Prefetch('items', queryset=LessonItem.objects.only('id', 'module_id', 'status', 'type', 'ai_generated', 'quest_id')))
        )
        completed_item_ids = set(
            LessonItemProgress.objects.filter(student=request.user, item__module__class_ref=classroom)
            .values_list('item_id', flat=True)
        )
        availability_context = ModuleAvailabilityContext(
            request.user, classroom, all_class_modules, completed_item_ids, scope=avail_result()
        )
        modules = list(
            QuestLine.objects.filter(skill__grade_level=classroom.grade_level)
            .filter(assignments__target_student__isnull=True,
                    assignments__class_ref=classroom, assignments__is_active=True)
            .select_related('skill', 'assigned_class')
            .annotate(problem_count=Count('problems', distinct=True))
            .order_by('skill__term_number', 'name').distinct()
            .prefetch_related(*([] if summary_only else ['problems__steps__hints']))
        )
        quest_ids = [q.pk for q in modules]
        from .availability import learning_status
        from .access import require_status
        from django.utils import timezone as dj_timezone
        from sinag_core.models import (
            LearningAccessOverride, LessonTemplate, Problem, QuestAssignment,
            QuestAttempt, QuestProgress, RemediationPlan,
        )

        assignments_by_quest = {}
        if quest_ids:
            for a in QuestAssignment.objects.filter(
                quest_id__in=quest_ids, class_ref=classroom, is_active=True, target_student__isnull=True
            ).select_related('class_ref__teacher'):
                assignments_by_quest.setdefault(a.quest_id, a)

        assignment_ids = [a.pk for a in assignments_by_quest.values()]
        availability_context.assignment_overrides = {}
        if assignment_ids:
            for grant in LearningAccessOverride.objects.filter(
                student=request.user,
                assignment_id__in=assignment_ids,
                revoked_at__isnull=True,
                expires_at__gt=dj_timezone.now(),
            ).order_by('-created_at'):
                availability_context.assignment_overrides.setdefault(grant.assignment_id, []).append(grant)

        # Class-wide assignments (target_student__isnull=True) never belong to per-student RemediationPlans.
        availability_context.assignment_plans = {}

        if quest_ids:
            non_tq_ids = [
                q.pk for q in modules
                if q.content_origin not in ('teacher_quiz', 'core_pool', 'question_bank')
            ]
            reviewed_template_quests = (
                set(
                    LessonTemplate.objects.filter(published_quest_id__in=non_tq_ids)
                    .values_list('published_quest_id', flat=True)
                )
                if non_tq_ids
                else set()
            )
            unreviewed_candidates = [qid for qid in non_tq_ids if qid not in reviewed_template_quests]
            generated_problem_quests = (
                set(
                    Problem.objects.filter(quest_id__in=unreviewed_candidates, is_generated=True)
                    .values_list('quest_id', flat=True)
                )
                if unreviewed_candidates
                else set()
            )
            for q in modules:
                if q.content_origin == 'teacher_quiz':
                    availability_context.quest_reviews[q.pk] = (
                        avail_result()
                        if getattr(q, 'quiz_status', 'published') == 'published'
                        else avail_result('unpublished', 'This quiz is still a draft.', 'Wait for your teacher to publish it.')
                    )
                elif q.pk in generated_problem_quests:
                    availability_context.quest_reviews[q.pk] = avail_result(
                        'unreviewed', 'Awaiting teacher approval.', 'Return when your teacher approves the question.'
                    )
                else:
                    availability_context.quest_reviews[q.pk] = avail_result()

        all_linked_quest_ids = set()
        class_activity_items_by_quest = {}
        if quest_ids:
            for it in LessonItem.objects.filter(quest_id__in=quest_ids).select_related(
                'module__class_ref__teacher', 'module__skill', 'module__prerequisite'
            ).only(
                'id', 'quest_id', 'type', 'status', 'ai_generated', 'reviewed_at', 'reviewed_by_id',
                'module__id', 'module__class_ref_id', 'module__is_published', 'module__unlock_at',
                'module__prerequisite_id', 'module__skill_id',
                'module__class_ref__id', 'module__class_ref__teacher_id', 'module__class_ref__grade_level',
                'module__class_ref__term1_locked', 'module__class_ref__term2_locked', 'module__class_ref__term3_locked',
                'module__class_ref__teacher__id', 'module__class_ref__teacher__school_id',
                'module__skill__id', 'module__skill__grade_level', 'module__skill__term_number', 'module__skill__name',
                'module__prerequisite__id', 'module__prerequisite__is_published', 'module__prerequisite__class_ref_id',
            ):
                all_linked_quest_ids.add(it.quest_id)
                if it.type == 'activity' and it.module.class_ref_id == classroom.pk:
                    class_activity_items_by_quest.setdefault(it.quest_id, []).append(it)

        accessible = []
        contexts = {}
        statuses = {}
        for quest in modules:
            try:
                assignment = assignments_by_quest.get(quest.pk)
                if assignment is None:
                    raise PermissionDenied('This quest has not been assigned to your class.')
                require_status(availability_context.quest_reviews[quest.pk])
                if quest.content_origin == 'question_bank':
                    if not quest.assigned_class_id:
                        raise PermissionDenied('This question bank is not linked to a class.')
                    assign_ctx = availability_context if quest.assigned_class_id == classroom.pk else None
                    require_status(learning_status(request.user, quest.assigned_class, quest.skill, context=assign_ctx))
                elif quest.pk in all_linked_quest_ids:
                    denied = []
                    matched_item = None
                    for item in class_activity_items_by_quest.get(quest.pk, []):
                        try:
                            require_item_access(request.user, item, context=availability_context, review_checked=True)
                            matched_item = item
                            break
                        except PermissionDenied as error:
                            denied.append(error)
                    if matched_item is None:
                        raise (denied[0] if denied else PermissionDenied('No released activity is available to you for this quest.'))
                else:
                    require_status(learning_status(request.user, classroom, quest.skill, assignment=assignment, context=availability_context))
                contexts[quest.pk] = None
                for item in class_activity_items_by_quest.get(quest.pk, []):
                    if item.status != 'published':
                        continue
                    try:
                        require_item_access(request.user, item, context=availability_context, review_checked=True)
                        contexts[quest.pk] = str(item.pk)
                        break
                    except PermissionDenied:
                        pass
                accessible.append(quest)
                statuses[quest.pk] = {'available': True, 'code': None, 'detail': None, 'next_action': None}
            except PermissionDenied as error:
                if isinstance(error.detail, dict) and error.detail.get('code') in ['term_locked', 'scheduled_release', 'prerequisite_incomplete', 'prerequisite_not_mastered', 'invalid_prerequisite']:
                    accessible.append(quest)
                    contexts[quest.pk] = None
                    statuses[quest.pk] = {'available': False, **error.detail}
        from .serializers import HomeworkSummarySerializer
        from .mastery import teacher_generated_quest_ids

        # Also surface any teacher-generated AI quizzes previously published into a class module
        # so they live cleanly in the student's non-BKT "Quizzes" tab (never the Skill Tree).
        module_ai_items = list(
            LessonItem.objects.filter(
                module__class_ref=classroom,
                module__is_published=True,
                type='activity',
                status='published',
                ai_generated=True,
                quest__isnull=False,
            ).select_related('quest__skill', 'module__class_ref__teacher', 'module__skill', 'module__prerequisite')
        )
        candidate_ids = [q.pk for q in accessible] + [it.quest_id for it in module_ai_items]
        teacher_ai_ids = teacher_generated_quest_ids(candidate_ids)

        progress_by_quest = {}
        if candidate_ids:
            for row in QuestProgress.objects.filter(
                student=request.user, class_ref=classroom, quest_id__in=candidate_ids
            ).select_related('student', 'quest', 'class_ref'):
                progress_by_quest.setdefault(row.quest_id, []).append(row)

        serializer_type = HomeworkSummarySerializer if summary_only else QuestLineSerializer
        serialized = serializer_type(
            accessible,
            many=True,
            context={
                'request': request,
                'classroom': classroom,
                'class_wide_only': True,
                'assignments_by_quest': assignments_by_quest,
                'progress_by_quest': progress_by_quest,
            },
        ).data
        teacher_quizzes = []
        seen_quiz_ids = set()
        for quest, payload in zip(accessible, serialized):
            is_studio_tq = quest.content_origin == 'teacher_quiz'
            is_ai_tpl = quest.pk in teacher_ai_ids
            payload['content_origin'] = quest.content_origin
            payload['completion_item_id'] = contexts[quest.pk]
            payload['availability'] = statuses[quest.pk]
            payload['is_teacher_quiz'] = is_studio_tq
            payload['is_module_quiz'] = bool(contexts[quest.pk] and not payload.get('due_date') and not is_studio_tq)
            if not summary_only and not statuses[quest.pk]['available']:
                payload['problems'] = []
            if is_studio_tq or is_ai_tpl:
                teacher_quizzes.append(dict(payload))
                seen_quiz_ids.add(quest.pk)

        extra_quests = []
        extra_item_by_quest = {}
        for item in module_ai_items:
            if item.quest_id in seen_quiz_ids:
                continue
            if item.quest_id not in teacher_ai_ids:
                continue
            seen_quiz_ids.add(item.quest_id)
            extra_quests.append(item.quest)
            extra_item_by_quest[item.quest_id] = item
        if extra_quests:
            extra_qs = list(
                QuestLine.objects.filter(pk__in=[q.pk for q in extra_quests])
                .select_related('skill', 'assigned_class')
                .annotate(problem_count=Count('problems', distinct=True))
                .order_by('skill__term_number', 'name')
            )
            completed_attempt_quests = set(
                QuestAttempt.objects.filter(
                    student=request.user,
                    class_ref=classroom,
                    quest_id__in=[q.pk for q in extra_qs],
                    completed_at__isnull=False,
                ).values_list('quest_id', flat=True)
            )
            extra_serialized = HomeworkSummarySerializer(
                extra_qs,
                many=True,
                context={
                    'request': request,
                    'classroom': classroom,
                    'class_wide_only': True,
                    'assignments_by_quest': assignments_by_quest,
                    'progress_by_quest': progress_by_quest,
                },
            ).data
            for quest, payload in zip(extra_qs, extra_serialized):
                item = extra_item_by_quest[quest.pk]
                is_done = item.pk in completed_item_ids or quest.pk in completed_attempt_quests
                payload['completion_item_id'] = str(item.pk)
                payload['availability'] = {'available': True, 'code': None, 'detail': None, 'next_action': None}
                payload['is_teacher_quiz'] = True
                if is_done and not any(p.get('status') == 'completed' for p in (payload.get('progress') or [])):
                    payload['progress'] = [{'status': 'completed'}]
                teacher_quizzes.append(payload)

        teacher_quizzes.sort(key=lambda row: (row.get('skill_term_number') or 99, (row.get('name') or '').lower()))
        return Response({
            "class_id": str(classroom.id),
            "class_name": classroom.name,
            "grade_level": classroom.grade_level,
            "modules": serialized,
            "teacher_quizzes": teacher_quizzes,
        })
