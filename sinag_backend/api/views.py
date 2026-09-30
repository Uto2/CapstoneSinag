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
        if request.user.school_id:
            students = students.filter(school_id=request.user.school_id)
        return Response(RosterStudentSerializer(students.select_related('school'), many=True).data)

    @action(detail=True, methods=['post'])
    def enroll(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        student_ids = request.data.get('student_ids', [])
        if not isinstance(student_ids, list) or not student_ids:
            return Response({'error': 'student_ids must be a non-empty list.'}, status=status.HTTP_400_BAD_REQUEST)
        students = SinagUser.objects.filter(id__in=student_ids, role='student', is_active=True)
        if request.user.school_id:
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
    def remove_student(self, request, pk=None, student_id=None):
        classroom = self._teacher_class(request, pk)
        get_object_or_404(Enrollment, enrolled_class=classroom, student_id=student_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['get'], url_path=r'roster/(?P<student_id>[^/.]+)/profile')
    def roster_profile(self, request, pk=None, student_id=None):
        classroom = self._teacher_class(request, pk)
        student = get_object_or_404(SinagUser, id=student_id, enrollments__enrolled_class=classroom)
        enrollment = Enrollment.objects.get(enrolled_class=classroom, student=student)
        
        # Mastery stats
        from sinag_core.models import UserMastery
        masteries = UserMastery.objects.filter(user=student).select_related('skill')
        mastery_data = [
            {
                'skill_name': m.skill.name,
                'p_l': m.p_l,
                'is_mastered': m.is_mastered
            }
            for m in masteries
        ]
        
        # Homework stats
        from sinag_core.models import QuestProgress, QuestLine
        assigned_quests_count = QuestLine.objects.filter(assigned_class=classroom).count()
        completed_quests_count = QuestProgress.objects.filter(
            student=student, 
            quest__assigned_class=classroom,
            status='completed'
        ).count()
        
        return Response({
            'id': student.id,
            'first_name': student.first_name,
            'last_name': student.last_name,
            'username': student.username,
            'student_id_number': student.student_id_number,
            'current_xp': student.current_xp,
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
        assigned = QuestLine.objects.filter(assigned_class=classroom).select_related('skill').prefetch_related('problems__steps__hints')
        available = QuestLine.objects.filter(assigned_class__isnull=True, skill__grade_level=classroom.grade_level).select_related('skill').prefetch_related('problems__steps__hints')
        return Response({'assigned': QuestLineSerializer(assigned, many=True).data, 'available': QuestLineSerializer(available, many=True).data})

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
        classroom = self._teacher_class(request, pk)
        enrollments = classroom.enrollments.select_related('student').all()
        
        students = [e.student for e in enrollments]
        student_count = len(students)
        
        if student_count == 0:
            return Response({
                'class_stats': {'avg_xp': 0, 'homework_completion': 0, 'at_risk_count': 0},
                'students': [],
                'heatmap': [],
                'skills': []
            })
            
        avg_xp = sum(s.current_xp for s in students) / student_count
        
        # At-risk: 0 login streak OR last active more than 7 days ago
        seven_days_ago = timezone.localdate() - timedelta(days=7)
        at_risk_count = sum(1 for s in students if s.login_streak == 0 or not s.last_login_date or s.last_login_date < seven_days_ago)
        
        # Skills for this grade level
        from sinag_core.models import Skill, UserMastery, QuestLine
        skills = list(Skill.objects.filter(grade_level=classroom.grade_level).order_by('term_number', 'name'))
        skill_data = [{'id': str(s.id), 'name': s.name} for s in skills]
        
        # Masteries
        masteries = UserMastery.objects.filter(user__in=students, skill__in=skills).select_related('user', 'skill')
        mastery_map = {(m.user_id, m.skill_id): m for m in masteries}
        
        # Quests assigned
        from sinag_core.models import QuestProgress
        assigned_quests_count = QuestLine.objects.filter(assigned_class=classroom).count()
        
        # Get all completed quests for these students
        completed_quests = QuestProgress.objects.filter(
            student__in=students, 
            quest__assigned_class=classroom,
            status='completed'
        ).values_list('student_id', flat=True)
        
        from collections import Counter
        student_completions = Counter(completed_quests)
        
        total_assigned_across_class = assigned_quests_count * student_count
        total_completed_across_class = len(completed_quests)
        homework_completion = (total_completed_across_class / total_assigned_across_class * 100) if total_assigned_across_class > 0 else 0

        student_list = []
        heatmap = []
        
        for s in students:
            completed_count = student_completions.get(s.id, 0)
            # Per-student data
            student_list.append({
                'id': str(s.id),
                'first_name': s.first_name,
                'last_name': s.last_name,
                'username': s.username,
                'current_xp': s.current_xp,
                'level': s.level,
                'last_login_date': s.last_login_date,
                'login_streak': s.login_streak,
                'homeworks_completed': completed_count, 
                'total_assigned': assigned_quests_count,
            })
            
            # Heatmap row for this student
            for skill in skills:
                m = mastery_map.get((s.id, skill.id))
                p_l = m.p_l if m else 0.3
                is_mastered = m.is_mastered if m else False
                heatmap.append({
                    'student_id': str(s.id),
                    'skill_id': str(skill.id),
                    'p_l': p_l,
                    'is_mastered': is_mastered
                })
                
        return Response({
            'class_stats': {
                'avg_xp': int(avg_xp),
                'homework_completion': homework_completion,
                'at_risk_count': at_risk_count
            },
            'students': sorted(student_list, key=lambda x: x['last_name'] or x['username']),
            'heatmap': heatmap,
            'skills': skill_data
        })

    @action(detail=True, methods=['post'], url_path='assign-quest')
    def assign_quest(self, request, pk=None):
        classroom = self._teacher_class(request, pk)
        quest = get_object_or_404(QuestLine, id=request.data.get('quest_id'), assigned_class__isnull=True)
        if quest.skill.grade_level != classroom.grade_level:
            return Response({'error': 'This quest is for a different grade level.'}, status=status.HTTP_400_BAD_REQUEST)
        quest.assigned_class = classroom
        quest.due_date = request.data.get('due_date') or (timezone.now() + timedelta(days=7))
        quest.save(update_fields=['assigned_class', 'due_date'])
        
        # Create QuestProgress for all enrolled students
        from sinag_core.models import QuestProgress, Enrollment
        enrollments = Enrollment.objects.filter(classroom=classroom)
        progress_entries = [
            QuestProgress(student=e.student, quest=quest, class_ref=classroom, status='pending')
            for e in enrollments
        ]
        QuestProgress.objects.bulk_create(progress_entries, ignore_conflicts=True)
        
        return Response(QuestLineSerializer(quest).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path=r'unassign-quest/(?P<quest_id>[^/.]+)')
    def unassign_quest(self, request, pk=None, quest_id=None):
        classroom = self._teacher_class(request, pk)
        quest = get_object_or_404(QuestLine, id=quest_id, assigned_class=classroom)
        quest.assigned_class = None
        quest.due_date = None
        quest.save(update_fields=['assigned_class', 'due_date'])
        
        # Delete related QuestProgress
        from sinag_core.models import QuestProgress
        QuestProgress.objects.filter(quest=quest, class_ref=classroom).delete()
        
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
            .order_by('-current_xp', 'first_name', 'last_name', 'username')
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
            if student.current_xp != previous_xp:
                displayed_rank = position
                previous_xp = student.current_xp
            rankings.append({
                "user_id": str(student.id),
                "rank": displayed_rank,
                "first_name": student.first_name,
                "last_name": student.last_name,
                "username": student.username,
                "xp": student.current_xp,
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
        modules = (
            QuestLine.objects.filter(skill__grade_level=classroom.grade_level)
            .filter(Q(assigned_class=classroom) | Q(assigned_class__isnull=True))
            .select_related('skill', 'assigned_class')
            .prefetch_related('problems__steps__hints')
            .order_by('skill__term_number', 'name')
        )
        return Response({
            "class_id": str(classroom.id),
            "class_name": classroom.name,
            "grade_level": classroom.grade_level,
            "modules": QuestLineSerializer(modules, many=True).data,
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
                    user.current_xp -= item.xp_cost
                    user.save(update_fields=['current_xp'])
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
    """
    Students use this to fetch Quests assigned to their Class.
    Optimized with prefetch_related to avoid N+1 query problem.
    """
    serializer_class = QuestLineSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.role == 'student':
            enrollments = Enrollment.objects.filter(student=user).select_related('enrolled_class')
            enrolled_classes = [item.enrolled_class_id for item in enrollments]
            grade_levels = [item.enrolled_class.grade_level for item in enrollments]
            return QuestLine.objects.filter(
                Q(assigned_class__in=enrolled_classes)
                | Q(assigned_class__isnull=True, skill__grade_level__in=grade_levels)
                | Q(lesson_items__module__class_ref__in=enrolled_classes)
            ).distinct().prefetch_related('problems__steps__hints')
        elif user.role == 'teacher':
            return QuestLine.objects.filter(
                assigned_class__teacher=user
            ).prefetch_related('problems__steps__hints')
        elif user.role == 'admin' or user.is_superuser:
            return QuestLine.objects.all().prefetch_related('problems__steps__hints')
        return QuestLine.objects.none()

    @action(detail=True, methods=['get'])
    def victory_stats(self, request, pk=None):
        quest = self.get_object()
        from sinag_core.models import UserMastery
        mastery_obj = UserMastery.objects.filter(user=request.user, skill=quest.skill).first()
        mastery_percentage = round(mastery_obj.p_l * 100) if mastery_obj else 0
        
        # We can calculate XP based on the quest's problem count or from recent interactions,
        # but for simplicity let's provide standard 150 for quest + potential 50 from module bonus
        xp_earned = 150
        
        # Latest achievement unlocked (if any)
        latest_achievement = UserAchievement.objects.filter(user=request.user).order_by('-awarded_at').first()
        badge_name = latest_achievement.achievement.badge_name if latest_achievement else "Quest Master"
        
        return Response({
            'skill_name': quest.skill.name,
            'mastery_percentage': mastery_percentage,
            'xp_earned': xp_earned,
            'badge_name': badge_name
        })


class ProblemViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Fetches problems with their steps and hints pre-loaded.
    """
    serializer_class = ProblemSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        queryset = Problem.objects.select_related('quest__assigned_class').prefetch_related('steps__hints')
        if user.role == 'student':
            enrolled_classes = Enrollment.objects.filter(student=user).values_list('enrolled_class_id', flat=True)
            return queryset.filter(Q(quest__assigned_class__in=enrolled_classes) | Q(quest__assigned_class__isnull=True))
        if user.role == 'teacher':
            return queryset.filter(Q(quest__assigned_class__teacher=user) | Q(quest__assigned_class__isnull=True))
        if user.role == 'admin' or user.is_superuser:
            return queryset
        return queryset.none()


class TeacherReviewQueueViewSet(viewsets.ModelViewSet):
    """
    Teacher portal for reviewing AI-generated lessons.
    """
    serializer_class = LessonReviewQueueSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.role != 'teacher':
            return LessonReviewQueue.objects.none()
        # For now, teachers see all pending templates.
        return LessonReviewQueue.objects.filter(status='pending').select_related('template', 'skill').order_by('created_at')

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        queue_item = self.get_object()
        queue_item.status = 'approved'
        queue_item.reviewed_by = request.user
        queue_item.save(update_fields=['status', 'reviewed_by'])
        queue_item.template.approved_by = request.user
        queue_item.template.approved_at = timezone.now()
        queue_item.template.save(update_fields=['approved_by', 'approved_at'])
        return Response({'status': 'approved'})

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        queue_item = self.get_object()
        queue_item.status = 'rejected'
        queue_item.reviewed_by = request.user
        queue_item.save(update_fields=['status', 'reviewed_by'])
        return Response({'status': 'rejected'})

    @action(detail=True, methods=['patch'], url_path='update-content')
    def update_content(self, request, pk=None):
        queue_item = self.get_object()
        new_payload = request.data.get('content_payload')
        if not new_payload:
            return Response({'error': 'content_payload is required.'}, status=status.HTTP_400_BAD_REQUEST)
        queue_item.template.content_payload = new_payload
        queue_item.template.save(update_fields=['content_payload'])
        return Response({'status': 'updated'})

# ==============================================================================
# LESSON MODULES & ITEMS
# ==============================================================================

class LessonModuleViewSet(viewsets.ModelViewSet):
    serializer_class = LessonModuleSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        # Allow teachers to see modules of their classes, students see modules of classes they're in.
        if self.request.user.role == 'teacher':
            return LessonModule.objects.filter(class_ref__teacher=self.request.user)
        elif self.request.user.role == 'student':
            enrollments = Enrollment.objects.filter(student=self.request.user).values_list('classroom_id', flat=True)
            return LessonModule.objects.filter(class_ref__id__in=enrollments, is_published=True)
        return LessonModule.objects.none()

    def perform_create(self, serializer):
        class_id = self.request.data.get('class_ref')
        skill_id = self.request.data.get('skill')
        
        from django.shortcuts import get_object_or_404
        classroom = get_object_or_404(Class, id=class_id, teacher=self.request.user)
        skill = get_object_or_404(Skill, id=skill_id)
        
        serializer.save(class_ref=classroom, skill=skill)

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
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = LessonItem.objects.none()
        if self.request.user.role == 'teacher':
            qs = LessonItem.objects.filter(module__class_ref__teacher=self.request.user)
        elif self.request.user.role == 'student':
            enrollments = Enrollment.objects.filter(student=self.request.user).values_list('enrolled_class_id', flat=True)
            qs = LessonItem.objects.filter(module__class_ref__id__in=enrollments, module__is_published=True, status='published')
        
        module_id = self.request.query_params.get('module')
        if module_id:
            qs = qs.filter(module=module_id)
            
        return qs

    def perform_create(self, serializer):
        module_id = self.request.data.get('module')
        from django.shortcuts import get_object_or_404
        from django.db.models import Max
        module = get_object_or_404(LessonModule, id=module_id, class_ref__teacher=self.request.user)
        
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
            
        from django.utils import timezone
        item.status = 'published'
        item.reviewed_by = request.user
        item.reviewed_at = timezone.now()
        
        # update title and content if provided
        if 'title' in request.data:
            item.title = request.data['title']
        if 'content' in request.data:
            item.content = request.data['content']
            
        item.save()
        return Response({'status': 'success'})

    @action(detail=True, methods=['delete'])
    def reject(self, request, pk=None):
        item = self.get_object()
        if request.user.role != 'teacher' or item.module.class_ref.teacher != request.user:
            return Response({'error': 'Unauthorized'}, status=403)
            
        item.delete()
        return Response({'status': 'success'})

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

            # Determine lock status
            is_locked = False
            lock_reason = None
            if mod.unlock_at and mod.unlock_at > now:
                is_locked = True
                lock_reason = 'date'
            elif mod.prerequisite_id and mod.prerequisite_id not in completed_module_ids:
                is_locked = True
                lock_reason = 'prerequisite'

            result.append({
                'id': str(mod.id),
                'title': mod.title,
                'description': mod.description,
                'order': mod.order,
                'skill_name': mod.skill.name,
                'unlock_at': mod.unlock_at.isoformat() if mod.unlock_at else None,
                'prerequisite_id': str(mod.prerequisite_id) if mod.prerequisite_id else None,
                'is_locked': is_locked,
                'lock_reason': lock_reason,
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
                    for item in sorted(published_items, key=lambda x: (x.order, x.created_at))
                ],
            })

        return Response({
            'class_id': str(classroom.id),
            'class_name': classroom.name,
            'grade_level': classroom.grade_level,
            'modules': result,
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

        # Verify the student is enrolled in the class that owns this module
        enrolled = Enrollment.objects.filter(
            student=request.user,
            enrolled_class=item.module.class_ref
        ).exists()
        if not enrolled:
            return Response({'error': 'You are not enrolled in this class.'}, status=403)

        progress, created = LessonItemProgress.objects.get_or_create(
            student=request.user,
            item=item,
        )

        # Count module completion to award XP bonus on first completion
        if created:
            published_items = LessonItem.objects.filter(
                module=item.module, status='published'
            )
            completed_ids = set(
                LessonItemProgress.objects
                .filter(student=request.user, item__module=item.module)
                .values_list('item_id', flat=True)
            )
            all_complete = all(i.id in completed_ids for i in published_items)
            if all_complete:
                # Award module completion XP bonus
                from django.db import transaction as db_transaction
                with db_transaction.atomic():
                    user = SinagUser.objects.select_for_update().get(pk=request.user.pk)
                    if not user.unlimited_xp:
                        user.current_xp += 50  # Module completion bonus XP
                        user.save(update_fields=['current_xp'])
                    
                    achievement, _ = Achievement.objects.get_or_create(
                        badge_name=f"Completed: {item.module.title}",
                        defaults={'description': f"Completed all items in {item.module.title}"}
                    )
                    UserAchievement.objects.get_or_create(
                        user=request.user,
                        achievement=achievement
                    )
                return Response({
                    'status': 'completed',
                    'module_complete': True,
                    'xp_awarded': 50,
                    'completed_at': progress.completed_at.isoformat(),
                }, status=201)

        return Response({
            'status': 'completed',
            'module_complete': False,
            'xp_awarded': 0,
            'completed_at': progress.completed_at.isoformat(),
        }, status=200 if not created else 201)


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
        choice = str(request.data.get('choice', '')).strip()
        if not choice:
            return Response({'error': 'choice is required.'}, status=400)

        LessonItemProgress.objects.update_or_create(
            student=request.user,
            item=item,
            defaults={'poll_choice': choice},
        )

        # Return aggregate tally for this poll
        all_responses = (
            LessonItemProgress.objects
            .filter(item=item)
            .exclude(poll_choice__isnull=True)
            .exclude(poll_choice='')
        )
        tally = {}
        for r in all_responses:
            tally[r.poll_choice] = tally.get(r.poll_choice, 0) + 1

        return Response({
            'status': 'recorded',
            'your_choice': choice,
            'tally': tally,
            'total_responses': sum(tally.values()),
        })
