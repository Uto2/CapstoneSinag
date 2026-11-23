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
        classes = Class.objects.select_related('teacher').annotate(enrollment_count=Count('enrollments'))
        if user.role == 'teacher':
            return classes.filter(teacher=user)
        elif user.role == 'student':
            enrolled_class_ids = Enrollment.objects.filter(student=user).values_list('enrolled_class_id', flat=True)
            return classes.filter(id__in=enrolled_class_ids)
        return Class.objects.none()

    @transaction.atomic
    def perform_create(self, serializer):
        from sinag_core.deped_starter_modules import provision_starter_modules_for_class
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

    @action(detail=True, methods=['get'], url_path='educational-quests')
    def educational_quests(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        from django.db.models import Count
        assigned = QuestLine.objects.filter(
            assignments__class_ref=classroom, assignments__is_active=True,
        ).select_related('skill').prefetch_related('progress__student').annotate(problem_count=Count('problems', distinct=True))
        available = QuestLine.objects.filter(
            lesson_items__isnull=True, skill__grade_level=classroom.grade_level,
        ).exclude(
            assignments__class_ref=classroom, assignments__is_active=True,
        ).filter(
            Q(created_by__isnull=True, is_shared=True) | Q(created_by=request.user),
        ).select_related('skill').annotate(problem_count=Count('problems', distinct=True))
        targeted = LessonTemplate.objects.filter(remediation__isnull=False, published_quest__isnull=False).values('published_quest_id')
        assigned = assigned.exclude(pk__in=targeted)
        available = available.exclude(pk__in=targeted)
        from .serializers import HomeworkSummarySerializer
        context = {'request': request, 'classroom': classroom}
        return Response({
            'assigned': HomeworkSummarySerializer(assigned, many=True, context=context).data,
            'available': HomeworkSummarySerializer(available, many=True, context=context).data,
        })

    @action(detail=True, methods=['get'], url_path='skills')
    def skills(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        from sinag_core.curriculum_sequence import get_skill_curriculum_placement
        from .topic_progression import ordered_topics

        skills = ordered_topics(classroom)
        data = []
        for s in skills:
            bow = get_skill_curriculum_placement(
                s.deped_code,
                grade_level=s.grade_level,
                term_number=s.term_number,
                domain=s.domain or '',
            )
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
        from sinag_core.models import QuestAssignment, QuestAttempt, QuestProgress
        assignments = QuestAssignment.objects.select_for_update().filter(quest_id=quest_id, class_ref=classroom, is_active=True)
        get_object_or_404(QuestLine.objects.filter(assignments__in=assignments).distinct(), pk=quest_id)
        assignments.update(is_active=False)
        QuestProgress.objects.filter(quest_id=quest_id, class_ref=classroom).delete()
        QuestAttempt.objects.filter(quest_id=quest_id, class_ref=classroom, completed_at__isnull=True).update(state='cancelled')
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
            .select_related('enrolled_class')
            .order_by('-enrolled_at')
            .first()
        )
        if enrollment is None:
            return Response({"error": "Join a class to view your modules."}, status=status.HTTP_404_NOT_FOUND)

        classroom = enrollment.enrolled_class
        from .access import require_class_access
        require_class_access(request.user, classroom)
        from django.db.models import Count, Prefetch
        from .availability import ModuleAvailabilityContext, result as avail_result
        all_class_modules = list(
            LessonModule.objects.filter(class_ref=classroom)
            .select_related('skill', 'prerequisite')
            .prefetch_related(Prefetch('items', queryset=LessonItem.objects.only('id', 'module_id', 'status', 'type')))
        )
        completed_item_ids = set(
            LessonItemProgress.objects.filter(student=request.user, item__module__class_ref=classroom)
            .values_list('item_id', flat=True)
        )
        availability_context = ModuleAvailabilityContext(
            request.user, classroom, all_class_modules, completed_item_ids, scope=avail_result()
        )
        modules = (
            QuestLine.objects.filter(skill__grade_level=classroom.grade_level)
            .filter(assignments__target_student__isnull=True,
                    assignments__class_ref=classroom, assignments__is_active=True)
            .select_related('skill', 'assigned_class')
            .annotate(problem_count=Count('problems', distinct=True))
            .order_by('skill__term_number', 'name').distinct()
        )
        if not summary_only:
            modules = modules.prefetch_related('problems__steps__hints')
        accessible = []
        contexts = {}
        statuses = {}
        for quest in modules:
            try:
                assignment = quest.assignments.filter(
                    class_ref=classroom, is_active=True, target_student__isnull=True
                ).first()
                require_quest_access(request.user, quest, assignment_id=assignment.pk, context=availability_context)
                contexts[quest.pk] = None
                for item in quest.lesson_items.filter(type='activity', module__class_ref=classroom, status='published').select_related('module__class_ref__teacher', 'module__skill', 'module__prerequisite'):
                    try:
                        require_item_access(request.user, item, context=availability_context)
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
        serializer_type = HomeworkSummarySerializer if summary_only else QuestLineSerializer
        serialized = serializer_type(
            accessible,
            many=True,
            context={'request': request, 'classroom': classroom, 'class_wide_only': True},
        ).data
        for quest, payload in zip(accessible, serialized):
            payload['completion_item_id'] = contexts[quest.pk]
            payload['availability'] = statuses[quest.pk]
            if not summary_only and not statuses[quest.pk]['available']:
                payload['problems'] = []
        return Response({
            "class_id": str(classroom.id),
            "class_name": classroom.name,
            "grade_level": classroom.grade_level,
            "modules": serialized,
        })
