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
    SinagTokenObtainPairSerializer, AppAdminTokenSerializer, SchoolAdminTokenSerializer, UnifiedAdminTokenSerializer,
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


class UnifiedAdminLoginView(SinagTokenObtainPairView):
    serializer_class = UnifiedAdminTokenSerializer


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

    def get(self, request):
        from django.contrib.auth.password_validation import password_validators_help_texts
        return Response({'requirements': password_validators_help_texts()}, headers={'Cache-Control': 'no-store'})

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


def _find_password_reset_user(email, role):
    """
    Resolve a single user eligible for password reset in the given portal.
    For the unified admin portal (role='admin'), accept both School Admins
    (role='admin') and App Admins (is_superuser=True).
    """
    if role == 'mobile':
        matches = SinagUser.objects.filter(
            email__iexact=email,
            role__in=(SinagUser.ROLE_TEACHER, SinagUser.ROLE_STUDENT),
        )
    elif role == SinagUser.ROLE_ADMIN:
        matches = SinagUser.objects.filter(
            Q(role=SinagUser.ROLE_ADMIN) | Q(is_superuser=True),
            email__iexact=email,
        )
    else:
        matches = SinagUser.objects.filter(email__iexact=email, role=role)
    return matches.first() if matches.count() == 1 else None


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
        user = _find_password_reset_user(email, role)
        if not user:
            return Response({"error": "This email is not registered to a Student or Teacher account." if role == 'mobile' else f"This email is not registered to a {role} account."}, status=status.HTTP_400_BAD_REQUEST)

        # Generate 6-digit OTP
        otp_code = f"{random.randint(100000, 999999)}"

        # Invalidate old OTPs for this user
        PasswordResetOTP.objects.filter(user=user, is_used=False).update(is_used=True)

        # Save new OTP (expires in 15 mins)
        from django.utils import timezone
        from django.conf import settings
        import datetime
        expiry_minutes = int(getattr(settings, 'PASSWORD_RESET_EXPIRY_MINUTES', 15))
        expiry_label = f"{expiry_minutes} minute" if expiry_minutes == 1 else f"{expiry_minutes} minutes"
        expires_at = timezone.now() + datetime.timedelta(minutes=expiry_minutes)
        PasswordResetOTP.objects.create(user=user, otp_code=make_password(otp_code), expires_at=expires_at)

        # Send Email
        from django.core.mail import EmailMultiAlternatives
        from django.template.loader import render_to_string

        try:
            from api.email_branding import attach_brand_logo, get_logo_src
            portal_url = getattr(settings, 'ADMIN_WEB_URL', '').rstrip('/')
            logo_url = get_logo_src()
            context = {
                'otp_code': otp_code,
                'expiry_minutes': expiry_minutes,
                'expiry_label': expiry_label,
                'expires_at': expires_at,
                'recipient_name': (user.first_name or user.username or '').strip(),
                'portal_url': portal_url,
                'logo_url': logo_url,
            }
            message = EmailMultiAlternatives(
                'Reset your SINAG password',
                render_to_string('api/email/password_reset.txt', context),
                settings.DEFAULT_FROM_EMAIL,
                [user.email],
            )
            message.attach_alternative(render_to_string('api/email/password_reset.html', context), 'text/html')
            attach_brand_logo(message)
            message.send(fail_silently=False)
        except Exception:
            return Response({"error": "Failed to send email. Check SMTP settings."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        return Response({"message": "A password reset code has been sent to your email."}, status=status.HTTP_200_OK)


class VerifyPasswordResetCodeView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password_reset_confirm'

    def post(self, request):
        email = str(request.data.get('email', '')).strip().lower()
        role = str(request.data.get('role', '')).strip().lower()
        otp_code = ''.join(str(request.data.get('otp', '')).split())

        if not all([email, otp_code, role]):
            return Response({"error": "email, role, and otp are required."}, status=status.HTTP_400_BAD_REQUEST)
        if role not in (SinagUser.ROLE_ADMIN, SinagUser.ROLE_TEACHER, SinagUser.ROLE_STUDENT, 'mobile'):
            return Response({"error": "A valid account type is required."}, status=status.HTTP_400_BAD_REQUEST)

        user = _find_password_reset_user(email, role)
        if not user:
            return Response({"error": "Invalid OTP or email."}, status=status.HTTP_400_BAD_REQUEST)

        # Check only the newest active OTP and cap guessing attempts.
        otp_record = PasswordResetOTP.objects.filter(user=user, is_used=False).order_by('-created_at').first()

        if not otp_record:
            return Response({"error": "This code has been used or replaced. Request a new code."}, status=status.HTTP_400_BAD_REQUEST)
        if not otp_record.is_valid():
            return Response({"error": "This code expired after 15 minutes. Request a new code."}, status=status.HTTP_400_BAD_REQUEST)
        if otp_record.failed_attempts >= 5:
            return Response({"error": "Too many incorrect codes. Request a new code to try again."}, status=status.HTTP_400_BAD_REQUEST)

        if not check_password(otp_code, otp_record.otp_code):
            otp_record.failed_attempts = F('failed_attempts') + 1
            otp_record.save(update_fields=['failed_attempts'])
            return Response({"error": "Incorrect code. Enter the code from your most recent reset email."}, status=status.HTTP_400_BAD_REQUEST)

        return Response({'message': 'Code verified.'}, status=status.HTTP_200_OK)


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
        otp_code = ''.join(str(request.data.get('otp', '')).split())
        new_password = request.data.get('new_password')

        if not all([email, otp_code, new_password, role]):
            return Response({"error": "email, role, otp, and new_password are required."}, status=status.HTTP_400_BAD_REQUEST)
        if role not in (SinagUser.ROLE_ADMIN, SinagUser.ROLE_TEACHER, SinagUser.ROLE_STUDENT, 'mobile'):
            return Response({"error": "A valid account type is required."}, status=status.HTTP_400_BAD_REQUEST)

        user = _find_password_reset_user(email, role)
        if not user:
            return Response({"error": "Invalid OTP or email."}, status=status.HTTP_400_BAD_REQUEST)

        # Check only the newest active OTP and cap guessing attempts.
        otp_record = PasswordResetOTP.objects.filter(user=user, is_used=False).order_by('-created_at').first()

        if not otp_record:
            return Response({"error": "This code has been used or replaced. Request a new code."}, status=status.HTTP_400_BAD_REQUEST)
        if not otp_record.is_valid():
            return Response({"error": "This code expired after 15 minutes. Request a new code."}, status=status.HTTP_400_BAD_REQUEST)
        if otp_record.failed_attempts >= 5:
            return Response({"error": "Too many incorrect codes. Request a new code to try again."}, status=status.HTTP_400_BAD_REQUEST)

        if not check_password(otp_code, otp_record.otp_code):
            otp_record.failed_attempts = F('failed_attempts') + 1
            otp_record.save(update_fields=['failed_attempts'])
            return Response({"error": "Incorrect code. Enter the code from your most recent reset email."}, status=status.HTTP_400_BAD_REQUEST)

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
