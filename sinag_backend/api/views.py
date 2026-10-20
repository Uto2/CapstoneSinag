from .mastery import MASTERY_THRESHOLD
from .pdf_library import catalog as pdf_catalog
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


# ==============================================================================
# AUTHENTICATION
# ==============================================================================

class SinagTokenObtainPairView(TokenObtainPairView):
    """
    Custom Login View that uses our custom JWT serializer.
    This replaces the default SimpleJWT login view.
    """
    serializer_class = SinagTokenObtainPairSerializer


class AppAdminLoginView(SinagTokenObtainPairView):
    serializer_class = AppAdminTokenSerializer


class SchoolAdminLoginView(SinagTokenObtainPairView):
    serializer_class = SchoolAdminTokenSerializer


class RememberedDeviceRefreshView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        credential = str(request.data.get('refresh', '')).strip()
        session = RememberedDevice.objects.select_related('user').filter(token_hash=token_hash(credential)).first() if credential else None
        if session:
            user = session.user
            if not user.is_active or user.password != session.password_hash:
                session.delete()
                return Response({'detail': 'Session is no longer valid.'}, status=401)
            return Response({'access': str(SinagTokenObtainPairSerializer.get_access_token(user))})

        return Response({'detail': 'Session is no longer valid. Please sign in again.'}, status=401)


class RememberedDeviceLogoutView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        credential = str(request.data.get('refresh', '')).strip()
        if credential:
            RememberedDevice.objects.filter(token_hash=token_hash(credential)).delete()
        return Response(status=200)


class StudentRegistrationView(APIView):
    """Self-registration is disabled; school administrators provision students."""
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        return Response({'error': 'Contact your school administrator to get a student account.'}, status=403)

class ChangePasswordView(APIView):
    """
    Allows a logged-in user to change their password.
    Also clears the is_first_login flag.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        new_password = request.data.get('new_password')
        if not new_password:
            return Response({"error": "new_password is required."}, status=status.HTTP_400_BAD_REQUEST)

        user = request.user
        current_password = request.data.get('current_password')
        confirm_password = request.data.get('confirm_password')
        if confirm_password is not None and confirm_password != new_password:
            return Response({"confirm_password": ["The new passwords do not match."]}, status=status.HTTP_400_BAD_REQUEST)
        if not user.is_first_login and not user.check_password(current_password or ''):
            return Response({"current_password": ["Current password is incorrect."]}, status=status.HTTP_400_BAD_REQUEST)
        if user.check_password(new_password):
            return Response({"new_password": ["Choose a different password from your temporary password."]}, status=400)
        try:
            validate_password(new_password, user=user)
        except ValidationError as exc:
            return Response({"new_password": list(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)
        user.set_password(new_password)
        user.is_first_login = False
        user.account_status = SinagUser.STATUS_ACTIVE
        user.is_active = True
        user.save(update_fields=['password', 'is_first_login', 'account_status', 'is_active'])

        return Response({"message": "Password updated successfully."}, status=status.HTTP_200_OK)


class RequestPasswordResetView(APIView):
    """
    POST /api/v1/auth/request-password-reset/
    Generates a 6-digit OTP and sends it to the user's email.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password_reset_request'

    def post(self, request):
        email = str(request.data.get('email', '')).strip().lower()
        role = str(request.data.get('role', '')).strip().lower()
        if not email:
            return Response({"error": "Email is required."}, status=status.HTTP_400_BAD_REQUEST)
        if role not in (SinagUser.ROLE_ADMIN, SinagUser.ROLE_TEACHER, SinagUser.ROLE_STUDENT, 'mobile'):
            return Response({"error": "A valid account type is required."}, status=status.HTTP_400_BAD_REQUEST)

        # Only the account type for the current portal may request a reset.
        roles = (SinagUser.ROLE_TEACHER, SinagUser.ROLE_STUDENT) if role == 'mobile' else (role,)
        matches = SinagUser.objects.filter(email__iexact=email, role__in=roles)
        user = matches.first() if matches.count() == 1 else None
        if not user:
            return Response({"error": "This email is not registered to a Student or Teacher account." if role == 'mobile' else f"This email is not registered to a {role} account."}, status=status.HTTP_400_BAD_REQUEST)

        # Generate 6-digit OTP
        otp_code = f"{random.randint(100000, 999999)}"
        
        # Invalidate old OTPs for this user
        PasswordResetOTP.objects.filter(user=user, is_used=False).update(is_used=True)

        # Save new OTP (expires in 15 mins)
        from django.utils import timezone
        import datetime
        expires_at = timezone.now() + datetime.timedelta(minutes=15)
        PasswordResetOTP.objects.create(user=user, otp_code=make_password(otp_code), expires_at=expires_at)

        # Send Email
        from django.core.mail import EmailMultiAlternatives
        from django.conf import settings
        from django.template.loader import render_to_string
        
        try:
            context = {'otp_code': otp_code}
            message = EmailMultiAlternatives(
                'Reset your SINAG password',
                render_to_string('api/email/password_reset.txt', context),
                settings.DEFAULT_FROM_EMAIL,
                [user.email],
            )
            message.attach_alternative(render_to_string('api/email/password_reset.html', context), 'text/html')
            message.send(fail_silently=False)
        except Exception as e:
            print(f"Failed to send email: {e}")
            return Response({"error": "Failed to send email. Check SMTP settings."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        return Response({"message": "A password reset code has been sent to your email."}, status=status.HTTP_200_OK)


class ConfirmPasswordResetView(APIView):
    """
    POST /api/v1/auth/confirm-password-reset/
    Verifies the OTP and resets the user's password.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password_reset_confirm'

    def post(self, request):
        email = str(request.data.get('email', '')).strip().lower()
        role = str(request.data.get('role', '')).strip().lower()
        otp_code = request.data.get('otp', '').strip()
        new_password = request.data.get('new_password')

        if not all([email, otp_code, new_password, role]):
            return Response({"error": "email, role, otp, and new_password are required."}, status=status.HTTP_400_BAD_REQUEST)
        if role not in (SinagUser.ROLE_ADMIN, SinagUser.ROLE_TEACHER, SinagUser.ROLE_STUDENT, 'mobile'):
            return Response({"error": "A valid account type is required."}, status=status.HTTP_400_BAD_REQUEST)

        roles = (SinagUser.ROLE_TEACHER, SinagUser.ROLE_STUDENT) if role == 'mobile' else (role,)
        matches = SinagUser.objects.filter(email__iexact=email, role__in=roles)
        user = matches.first() if matches.count() == 1 else None
        if not user:
            return Response({"error": "Invalid OTP or email."}, status=status.HTTP_400_BAD_REQUEST)

        # Check only the newest active OTP and cap guessing attempts.
        otp_record = PasswordResetOTP.objects.filter(user=user, is_used=False).order_by('-created_at').first()
        
        if not otp_record or not otp_record.is_valid() or otp_record.failed_attempts >= 5:
            return Response({"error": "Invalid or expired OTP."}, status=status.HTTP_400_BAD_REQUEST)

        if not check_password(otp_code, otp_record.otp_code):
            otp_record.failed_attempts = F('failed_attempts') + 1
            otp_record.save(update_fields=['failed_attempts'])
            return Response({"error": "Invalid or expired OTP."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_password(new_password, user=user)
        except ValidationError as exc:
            return Response({"new_password": list(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

        # Mark as used and update password
        otp_record.is_used = True
        otp_record.save()

        user.set_password(new_password)
        user.is_first_login = False
        user.account_status = SinagUser.STATUS_ACTIVE
        user.is_active = True
        user.save(update_fields=['password', 'is_first_login', 'account_status', 'is_active'])

        return Response({"message": "Password reset successful!"}, status=status.HTTP_200_OK)


class ProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(ProfileSerializer(request.user).data)

    def patch(self, request):
        serializer = ProfileSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class HealthCheckView(APIView):
    """
    Simple health check endpoint to verify the backend is running.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({"status": "SINAG backend is running ✅"}, status=status.HTTP_200_OK)


# ==============================================================================
# CLASSROOM MANAGEMENT
# ==============================================================================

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
        from django.db.models.deletion import ProtectedError
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({'error': 'Classes with recorded quest runs cannot be deleted.'}, status=409)

    def get_queryset(self):
        user = self.request.user
        if user.role == 'teacher':
            return Class.objects.filter(teacher=user)
        elif user.role == 'student':
            enrolled_class_ids = Enrollment.objects.filter(student=user).values_list('enrolled_class_id', flat=True)
            return Class.objects.filter(id__in=enrolled_class_ids)
        return Class.objects.none()

    def perform_create(self, serializer):
        code = generate_invite_code()
        while Class.objects.filter(invite_code=code).exists():
            code = generate_invite_code()
        serializer.save(teacher=self.request.user, invite_code=code)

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
        return Response(list(grants.values('id', 'student_id', 'module_id', 'assignment_id', 'granted_by_id', 'reason', 'gates', 'expires_at', 'created_at', 'revoked_at')))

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
        enrolled_ids = classroom.enrollments.values_list('student_id', flat=True)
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
        students = SinagUser.objects.filter(id__in=student_ids, role='student', is_active=True)
        students = students.filter(school_id=request.user.school_id)
        found_ids = {str(student.id) for student in students}
        if any(str(student_id) not in found_ids for student_id in student_ids):
            return Response({'error': 'One or more students are invalid or belong to another school.'}, status=status.HTTP_400_BAD_REQUEST)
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
        from sinag_core.models import UserMastery
        masteries = UserMastery.objects.filter(user=student, skill__grade_level=classroom.grade_level).select_related('skill')
        mastery_data = [
            {
                'skill_name': m.skill.name,
                'p_l': m.p_l,
                'is_mastered': m.p_l >= MASTERY_THRESHOLD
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
        assigned = QuestLine.objects.filter(assignments__class_ref=classroom, assignments__is_active=True).select_related('skill').prefetch_related('problems__steps__hints')
        available = QuestLine.objects.filter(lesson_items__isnull=True, skill__grade_level=classroom.grade_level).exclude(assignments__class_ref=classroom, assignments__is_active=True).filter(Q(created_by__isnull=True, is_shared=True) | Q(created_by=request.user)).select_related('skill').prefetch_related('problems__steps__hints')
        targeted = LessonTemplate.objects.filter(remediation__isnull=False, published_quest__isnull=False).values('published_quest_id')
        assigned = assigned.exclude(pk__in=targeted)
        available = available.exclude(pk__in=targeted)
        return Response({'assigned': QuestLineSerializer(assigned, many=True, context={'request': request, 'classroom': classroom}).data, 'available': QuestLineSerializer(available, many=True, context={'request': request, 'classroom': classroom}).data})

    @action(detail=True, methods=['get'], url_path='skills')
    def skills(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        skills = Skill.objects.filter(grade_level=classroom.grade_level).order_by('term_number', 'name')
        data = [{'id': str(s.id), 'name': s.name, 'term_number': s.term_number, 'grade_level': s.grade_level} for s in skills]
        return Response(data)

    @action(detail=True, methods=['get'])
    def curriculum(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        modules = LessonModule.objects.filter(class_ref=classroom).prefetch_related('items')
        serializer = LessonModuleSerializer(modules, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=['get'])
    def analytics(self, request, pk=None):
        from .insights import class_insights, class_csv
        data = class_insights(self._teacher_class(request, pk), request.query_params)
        return class_csv(data) if request.query_params.get('export') == 'csv' else Response(data)

    @action(detail=True, methods=['post'], url_path='assign-quest')
    @transaction.atomic
    def assign_quest(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        classroom = Class.objects.select_for_update().get(pk=classroom.pk)
        quest = get_object_or_404(QuestLine.objects.select_for_update(), id=request.data.get('quest_id'))
        from sinag_core.models import QuestAssignment
        assignment = QuestAssignment.objects.filter(quest=quest, class_ref=classroom, is_active=True).first()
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
            assignment, _ = QuestAssignment.objects.update_or_create(quest=quest, class_ref=classroom,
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
        assignment = get_object_or_404(QuestAssignment.objects.select_for_update(), quest_id=quest_id, class_ref=classroom, is_active=True)
        assignment.is_active = False
        assignment.save(update_fields=['is_active'])
        QuestProgress.objects.filter(quest_id=quest_id, class_ref=classroom).delete()
        QuestAttempt.objects.filter(quest_id=quest_id, class_ref=classroom, completed_at__isnull=True).update(state='cancelled')
        return Response(status=status.HTTP_204_NO_CONTENT)


class JoinClassView(APIView):
    """
    Students POST to this endpoint with `{"invite_code": "XJ92K"}` to join a class.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'student':
            return Response({"error": "Only students can join classes."}, status=status.HTTP_403_FORBIDDEN)

        code = request.data.get('invite_code')
        if not code:
            return Response({"error": "invite_code is required."}, status=status.HTTP_400_BAD_REQUEST)

        target_class = get_object_or_404(Class, invite_code=code.upper().strip())
        if request.user.school_id and request.user.school_id != target_class.teacher.school_id:
            raise PermissionDenied('This invite belongs to another school.')

        if Enrollment.objects.filter(student=request.user, enrolled_class=target_class).exists():
            return Response({"error": "You are already enrolled in this class."}, status=status.HTTP_400_BAD_REQUEST)

        Enrollment.objects.create(student=request.user, enrolled_class=target_class)
        if request.user.school_id is None and target_class.teacher.school_id is not None:
            request.user.school_id = target_class.teacher.school_id
            request.user.save(update_fields=['school'])
        return Response({"message": f"Successfully joined {target_class.name}!"}, status=status.HTTP_201_CREATED)


class MyClassLeaderboardView(APIView):
    """Rank students by XP in the current class or the student's school."""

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
                "profile_banner": student.profile_banner,
                "is_me": student.id == request.user.id,
            })

        return Response({
            "class_id": str(enrollment.enrolled_class_id),
            "class_name": enrollment.enrolled_class.name,
            "school_id": str(school.id) if school else None,
            "school_name": school.name if school else None,
            "scope": scope,
            "rankings": rankings,
        })


class MyClassModulesView(APIView):
    """Return only modules matching the requesting student's class grade."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != SinagUser.ROLE_STUDENT:
            return Response({"error": "Only students can view class modules."}, status=status.HTTP_403_FORBIDDEN)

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
        modules = (
            QuestLine.objects.filter(skill__grade_level=classroom.grade_level)
            .filter(assignments__class_ref=classroom, assignments__is_active=True)
            .filter(Q(assignments__target_student__isnull=True) | Q(assignments__target_student=request.user))
            .select_related('skill', 'assigned_class')
            .prefetch_related('problems__steps__hints')
            .order_by('skill__term_number', 'name')
        )
        accessible = []
        contexts = {}
        statuses = {}
        for quest in modules:
            try:
                require_quest_access(request.user, quest, assignment_id=quest.assignments.get(class_ref=classroom, is_active=True).pk)
                contexts[quest.pk] = None
                for item in quest.lesson_items.filter(type='activity', module__class_ref=classroom, status='published'):
                    try:
                        require_item_access(request.user, item)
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
        serialized = QuestLineSerializer(accessible, many=True, context={'request': request, 'classroom': classroom}).data
        for quest, payload in zip(accessible, serialized):
            payload['completion_item_id'] = contexts[quest.pk]
            payload['availability'] = statuses[quest.pk]
            if not statuses[quest.pk]['available']:
                payload['problems'] = []
        return Response({
            "class_id": str(classroom.id),
            "class_name": classroom.name,
            "grade_level": classroom.grade_level,
            "modules": serialized,
        })


# ==============================================================================
# SHOP & INVENTORY
# ==============================================================================

class ShopViewSet(viewsets.ReadOnlyModelViewSet):
    """Students can view available items in the shop."""
    queryset = ShopItem.objects.all()
    serializer_class = ShopItemSerializer
    permission_classes = [permissions.IsAuthenticated]


class BuyItemView(APIView):
    """
    Students POST to this endpoint with `{"item_id": "<uuid>"}` to buy a cosmetic item.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'student':
            return Response({"error": "Only students can buy shop items."}, status=status.HTTP_403_FORBIDDEN)

        item = get_object_or_404(ShopItem, id=request.data.get('item_id'))

        try:
            with transaction.atomic():
                user = SinagUser.objects.select_for_update().get(pk=request.user.pk)
                if UserInventory.objects.filter(user=user, item=item).exists():
                    return Response({"error": "You already own this item."}, status=status.HTTP_400_BAD_REQUEST)
                if not user.unlimited_xp and user.current_xp < item.xp_cost:
                    return Response(
                        {"error": f"Not enough XP! You need {item.xp_cost} XP but only have {user.current_xp} XP."},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                if not user.unlimited_xp:
                    from .rewards import post_reward
                    post_reward(user, f'purchase:{item.pk}', -item.xp_cost, 'purchase')
                is_frame = item.asset_key.startswith('avatar-border-')
                if is_frame:
                    UserInventory.objects.filter(
                        user=user, is_equipped=True, item__asset_key__startswith='avatar-border-'
                    ).update(is_equipped=False)
                UserInventory.objects.create(user=user, item=item, is_equipped=is_frame)
                request.user.current_xp = user.current_xp
        except IntegrityError:
            return Response({"error": "You already own this item."}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"message": f"Successfully purchased {item.name}!"}, status=status.HTTP_201_CREATED)


class InventoryViewSet(viewsets.ReadOnlyModelViewSet):
    """Students can view their purchased cosmetics."""
    serializer_class = UserInventorySerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return UserInventory.objects.filter(user=self.request.user).select_related('item')

    @action(detail=True, methods=['post'])
    def equip(self, request, pk=None):
        inventory = self.get_object()
        if inventory.item.asset_key.startswith('profile-banner-'):
            banner = inventory.item.asset_key.removeprefix('profile-banner-')
            if banner not in ('snack', 'cats', 'frogs'):
                return Response({'error': 'This banner is unavailable.'}, status=status.HTTP_400_BAD_REQUEST)
            request.user.profile_banner = banner
            request.user.save(update_fields=['profile_banner'])
            return Response({'profile_banner': banner})
        if not inventory.item.asset_key.startswith('avatar-border-'):
            return Response({'error': 'This item cannot be equipped.'}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            UserInventory.objects.filter(
                user=request.user, is_equipped=True, item__asset_key__startswith='avatar-border-'
            ).update(is_equipped=False)
            inventory.is_equipped = True
            inventory.save(update_fields=['is_equipped'])
        return Response({'is_equipped': True})

    @action(detail=False, methods=['post'], url_path='reset-banner')
    def reset_banner(self, request):
        if request.user.role != SinagUser.ROLE_STUDENT:
            return Response({'error': 'Only students can change banners.'}, status=status.HTTP_403_FORBIDDEN)
        request.user.profile_banner = 'midnight'
        request.user.save(update_fields=['profile_banner'])
        return Response({'profile_banner': 'midnight'})


# ==============================================================================
# ACHIEVEMENTS
# ==============================================================================

class AchievementViewSet(viewsets.ReadOnlyModelViewSet):
    """View all possible game achievements."""
    queryset = Achievement.objects.all()
    serializer_class = AchievementSerializer
    permission_classes = [permissions.IsAuthenticated]


class UserAchievementViewSet(viewsets.ReadOnlyModelViewSet):
    """View achievements unlocked by the current user."""
    serializer_class = UserAchievementSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return UserAchievement.objects.filter(user=self.request.user).select_related('achievement').order_by('-awarded_at')


# ==============================================================================
# GAMEPLAY LOOP
# ==============================================================================

class QuestLineViewSet(viewsets.ReadOnlyModelViewSet):
    """Released quests plus student-owned submission runs."""
    @action(detail=True, methods=['get'], url_path='results')
    @transaction.atomic
    def results(self, request, pk=None):
        from .completion import readable_attempt
        from .reporting import attempt_report
        if request.user.role != 'student':
            raise PermissionDenied('Student attempt results are available only to their owner.')
        quest = self.get_object()
        run = readable_attempt(request.user, quest, request.query_params.get('attempt_id'))
        # Same locks as submission/finalization: never read half of a grade/reward transaction.
        Class.objects.select_for_update().get(pk=run.class_ref_id)
        SinagUser.objects.select_for_update().get(pk=request.user.pk)
        run = readable_attempt(request.user, quest, run.pk)
        return Response(attempt_report(run))

    @action(detail=True, methods=['get'], url_path='attempts')
    def attempts(self, request, pk=None):
        from sinag_core.models import QuestAttempt
        from .completion import readable_attempt
        from rest_framework import serializers as drf_serializers
        if request.user.role != 'student':
            raise PermissionDenied('Student attempt history is available only to its owner.')
        quest = self.get_object()
        require_quest_access(request.user, quest, request.query_params.get('completion_item_id'), request.query_params.get('assignment_id'))
        runs = QuestAttempt.objects.filter(student=request.user, quest=quest).order_by('-started_at', '-pk')
        for param, field in [('completion_item_id', 'item_id'), ('assignment_id', 'assignment_id')]:
            if request.query_params.get(param):
                runs = runs.filter(**{field: drf_serializers.UUIDField().run_validation(request.query_params[param])})
        history = []
        for run in runs[:20]:
            try:
                readable_attempt(request.user, quest, run.pk)
            except PermissionDenied:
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
        for row in run.interactions.filter(user=request.user).order_by('timestamp', 'pk'):
            observations.setdefault(str(row.step_id), row)
        snapshot, order_status = review_snapshot(run)
        return Response({'attempt_id': str(run.pk), 'mode': run.mode, 'state': run.state,
            'content_version': run.content_version, 'order_status': order_status,
            'steps': [{'step_id': row['id'], 'problem_text': row['problem__text'], 'instruction': row['instruction'],
                'expected_answer': row.get('expected_display') or None,
                'is_correct': observations[row['id']].is_correct if row['id'] in observations else None,
                'used_hint': observations[row['id']].used_hint if row['id'] in observations else None}
                for row in snapshot]})
    @action(detail=True, methods=['post'], url_path='start')
    def start(self, request, pk=None):
        from .completion import start_attempt, attempt_timing
        attempt = start_attempt(request.user, self.get_object(), request.data.get('completion_item_id'), request.data.get('assignment_id'))
        import uuid
        return Response({'attempt_id': str(attempt.pk), 'content_version': attempt.content_version,
                         'started_at': attempt.started_at.isoformat(),
                         'assignment_id': str(attempt.assignment_id) if attempt.assignment_id else None,
                         'class_id': str(attempt.class_ref_id), **attempt_timing(attempt),
                         'hints': list(attempt.requested_hints.filter(student=request.user).order_by('created_at').values('id', 'step_id', 'hint_text', 'event_id')),
                         'event_ids': [str(uuid.uuid4()) for _ in range(max(64, len(attempt.step_ids) * 4))],
                         'failed_topics': list(attempt.interactions.filter(is_correct=False).values_list('step__skill__name', flat=True).distinct()),
                         'submitted_step_ids': list(
            str(pk) for pk in (attempt.interactions.filter(is_correct=True) if attempt.mode == 'practice' else attempt.interactions.all()).values_list('step_id', flat=True)
        )})

    @action(detail=True, methods=['get'], url_path='run-status')
    @transaction.atomic
    def run_status(self, request, pk=None):
        from sinag_core.models import QuestAttempt, ModuleCompletion
        from .completion import readable_attempt, attempt_timing, attempt_summary
        quest = self.get_object()
        attempt = readable_attempt(request.user, quest, request.query_params.get('attempt_id'))
        Class.objects.select_for_update().get(pk=attempt.class_ref_id)
        SinagUser.objects.select_for_update().get(pk=request.user.pk)
        attempt = readable_attempt(request.user, quest, attempt.pk)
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
        if user.role == 'student':
            enrollments = Enrollment.objects.filter(student=user).select_related('enrolled_class')
            enrolled_classes = [item.enrolled_class_id for item in enrollments]
            grade_levels = [item.enrolled_class.grade_level for item in enrollments]
            candidates = QuestLine.objects.filter(
                Q(assignments__class_ref__in=enrolled_classes, assignments__is_active=True)
                | Q(lesson_items__module__class_ref__in=enrolled_classes)
            ).distinct().prefetch_related('problems__steps__hints')
            if user.school_id:
                candidates = candidates.filter(Q(assignments__class_ref__teacher__school_id=user.school_id) | Q(lesson_items__module__class_ref__teacher__school_id=user.school_id)).distinct()
            if getattr(self, 'action', 'list') != 'list':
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
            return QuestLine.objects.filter(
                Q(assignments__class_ref__teacher=user, assignments__is_active=True) | Q(lesson_items__module__class_ref__teacher=user) | Q(created_by=user)
            ).distinct().prefetch_related('problems__steps__hints')
        elif user.is_superuser:
            return QuestLine.objects.all().prefetch_related('problems__steps__hints')
        elif user.role == 'admin' and user.school_id:
            return QuestLine.objects.filter(assignments__class_ref__teacher__school_id=user.school_id, assignments__is_active=True).distinct().prefetch_related('problems__steps__hints')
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
            attempt = readable_attempt(request.user, quest, attempt_id)
            Class.objects.select_for_update().get(pk=attempt.class_ref_id)
            SinagUser.objects.select_for_update().get(pk=request.user.pk)
            attempt = readable_attempt(request.user, quest, attempt.pk)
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
        queryset = LessonReviewQueue.objects.filter(template__created_by=user).select_related('template', 'skill').order_by('-created_at')
        if self.action == 'list':
            review_status = self.request.query_params.get('status', 'pending')
            if review_status not in ['pending', 'approved', 'rejected', 'all']:
                raise APIValidationError('Select a valid review status.')
            if review_status != 'all':
                queryset = queryset.filter(status=review_status)
        return queryset

    def create(self, request, *args, **kwargs):
        raise PermissionDenied('Use the quiz-generation endpoint to create a draft.')

    def partial_update(self, request, *args, **kwargs):
        raise PermissionDenied('Use the review actions to update a draft.')

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        queue_item = self.get_object()
        from verification_engine.publication import review_draft
        return Response(review_draft(request.user, queue_item.pk, 'approved'))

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
            candidates = LessonModule.objects.filter(class_ref__id__in=enrollments)
            if self.request.user.school_id:
                candidates = candidates.filter(class_ref__teacher__school_id=self.request.user.school_id)
            return candidates.filter(is_published=True) if self.action == 'list' else candidates
        return LessonModule.objects.none()

    @transaction.atomic
    def perform_create(self, serializer):
        class_id = self.request.data.get('class_ref')
        skill_id = self.request.data.get('skill')
        
        from django.shortcuts import get_object_or_404
        classroom = get_object_or_404(Class, id=class_id, teacher=self.request.user)
        skill = get_object_or_404(Skill, id=skill_id)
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

    @action(detail=True, methods=['patch'], url_path='toggle-publish')
    def toggle_publish(self, request, pk=None):
        module = self.get_object()
        # Verify teacher ownership
        if request.user.role != 'teacher' or module.class_ref.teacher != request.user:
            return Response({'error': 'Unauthorized'}, status=403)
            
        module.is_published = not module.is_published
        module.save()
        return Response({'status': 'success', 'is_published': module.is_published})

class LessonItemViewSet(viewsets.ModelViewSet):
    serializer_class = LessonItemSerializer
    permission_classes = [TeacherWritesStudentReads]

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
            allowed = []
            for item in qs.select_related('module__class_ref__teacher', 'module__skill', 'module__prerequisite'):
                try:
                    require_item_access(self.request.user, item)
                    allowed.append(item.pk)
                except PermissionDenied:
                    pass
            qs = qs.filter(pk__in=allowed)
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

    @action(detail=True, methods=['patch'], url_path='toggle-publish')
    def toggle_publish(self, request, pk=None):
        item = self.get_object()
        # Verify teacher ownership
        if request.user.role != 'teacher' or item.module.class_ref.teacher != request.user:
            return Response({'error': 'Unauthorized'}, status=403)
            
        if item.ai_generated or item.type == 'ai_lesson':
            if item.status != 'published':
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
        return Response({'status': 'success', 'item_status': item.status})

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
            .select_related('enrolled_class')
            .order_by('-enrolled_at')
            .first()
        )
        if not enrollment:
            return Response({'error': 'You are not enrolled in any class.'}, status=404)

        classroom = enrollment.enrolled_class
        from .access import require_class_access
        require_class_access(request.user, classroom)
        now = timezone.now()

        modules = (
            LessonModule.objects
            .filter(class_ref=classroom, is_published=True)
            .select_related('skill', 'prerequisite')
            .prefetch_related('items')
            .order_by('order', 'created_at')
        )

        # Get all completed item IDs for this student in one query
        completed_item_ids = set(
            LessonItemProgress.objects
            .filter(student=request.user)
            .values_list('item_id', flat=True)
        )

        # Build completed module IDs: a module is "complete" when ALL its
        # published items are completed by this student.
        completed_module_ids = set()
        for mod in modules:
            published_items = [i for i in mod.items.all() if i.status == 'published']
            if published_items and all(i.id in completed_item_ids for i in published_items):
                completed_module_ids.add(mod.id)

        result = []
        for mod in modules:
            published_items = [i for i in mod.items.all() if i.status == 'published']
            completed_count = sum(1 for i in published_items if i.id in completed_item_ids)

            from .availability import module_status
            availability = module_status(request.user, mod)
            is_locked = not availability['available']
            lock_reason = availability['code']

            result.append({
                'id': str(mod.id),
                'title': mod.title,
                'description': mod.description,
                'order': mod.order,
                'skill_name': mod.skill.name,
                'skill_id': str(mod.skill_id),
                'term_number': mod.skill.term_number,
                'unlock_at': mod.unlock_at.isoformat() if mod.unlock_at else None,
                'prerequisite_id': str(mod.prerequisite_id) if mod.prerequisite_id else None,
                'is_locked': is_locked,
                'lock_reason': lock_reason, 'availability': availability,
                'total_items': len(published_items),
                'completed_items': completed_count,
                'is_complete': mod.id in completed_module_ids,
                'items': [
                    {
                        'id': str(item.id),
                        'title': item.title,
                        'type': item.type,
                        'order': item.order,
                        'resource_url': item.resource_url,
                        'quest_id': str(item.quest_id) if item.quest_id else None,
                        'is_completed': item.id in completed_item_ids,
                    }
                    for item in sorted(published_items, key=lambda x: (x.order, x.created_at)) if not is_locked
                ],
            })

        from .learning_overview import learning_overview
        from sinag_core.models import UserMastery
        mastery_records = {str(record.skill_id): record for record in
            UserMastery.objects.filter(user=request.user, skill_id__in=[mod.skill_id for mod in modules])}
        overview = learning_overview(result, mastery_records)

        return Response({
            'learning_overview': overview,
            'class_id': str(classroom.id),
            'class_name': classroom.name,
            'grade_level': classroom.grade_level,
            'modules': result,
            'pdf_modules': [
                {key: value for key, value in entry.items() if key != 'path'} | {
                    'is_locked': getattr(classroom, f'term{entry["quarter"]}_locked'),
                }
                for entry in pdf_catalog(classroom.grade_level)
            ],
            'terms': [
                {'term_number': term, 'is_locked': getattr(classroom, f'term{term}_locked')}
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
        require_item_access(request.user, item)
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
