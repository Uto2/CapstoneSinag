from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from django.shortcuts import get_object_or_404
from django.db.models import Q  # Imported at top level, not inside functions

import random
import string

from sinag_core.models import (
    Class, Enrollment, Achievement, UserAchievement,
    ShopItem, UserInventory, QuestLine, Problem,
    SinagUser, PasswordResetOTP
)
from .serializers import (
    SinagTokenObtainPairSerializer,
    ClassSerializer, EnrollmentSerializer, AchievementSerializer,
    UserAchievementSerializer, ShopItemSerializer, UserInventorySerializer,
    QuestLineSerializer, ProblemSerializer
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

    def post(self, request, *args, **kwargs):
        print("======== LOGIN ATTEMPT ========")
        print(f"Data received: {request.data}")
        print("===============================")
        return super().post(request, *args, **kwargs)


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
        user.set_password(new_password)
        user.is_first_login = False
        user.save()

        return Response({"message": "Password updated successfully."}, status=status.HTTP_200_OK)


class RequestPasswordResetView(APIView):
    """
    POST /api/v1/auth/request-password-reset/
    Generates a 6-digit OTP and sends it to the user's email.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = request.data.get('email', '').strip()
        if not email:
            return Response({"error": "Email is required."}, status=status.HTTP_400_BAD_REQUEST)

        # Find user by email
        user = SinagUser.objects.filter(email=email).first()
        if not user:
            # For security, don't reveal if email exists, just pretend it succeeded
            return Response({"message": "If an account exists, an OTP has been sent."}, status=status.HTTP_200_OK)

        # Generate 6-digit OTP
        otp_code = f"{random.randint(100000, 999999)}"
        
        # Invalidate old OTPs for this user
        PasswordResetOTP.objects.filter(user=user, is_used=False).update(is_used=True)

        # Save new OTP (expires in 15 mins)
        from django.utils import timezone
        import datetime
        expires_at = timezone.now() + datetime.timedelta(minutes=15)
        PasswordResetOTP.objects.create(user=user, otp_code=otp_code, expires_at=expires_at)

        # Send Email
        from django.core.mail import send_mail
        from django.conf import settings
        
        try:
            send_mail(
                subject='Your SINAG Password Reset Code',
                message=f'Your 6-digit password reset code is: {otp_code}\n\nThis code will expire in 15 minutes.',
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=False,
            )
        except Exception as e:
            print(f"Failed to send email: {e}")
            return Response({"error": "Failed to send email. Check SMTP settings."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        return Response({"message": "If an account exists, an OTP has been sent."}, status=status.HTTP_200_OK)


class ConfirmPasswordResetView(APIView):
    """
    POST /api/v1/auth/confirm-password-reset/
    Verifies the OTP and resets the user's password.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = request.data.get('email', '').strip()
        otp_code = request.data.get('otp', '').strip()
        new_password = request.data.get('new_password')

        if not all([email, otp_code, new_password]):
            return Response({"error": "email, otp, and new_password are required."}, status=status.HTTP_400_BAD_REQUEST)

        user = SinagUser.objects.filter(email=email).first()
        if not user:
            return Response({"error": "Invalid OTP or email."}, status=status.HTTP_400_BAD_REQUEST)

        # Check OTP
        from django.utils import timezone
        otp_record = PasswordResetOTP.objects.filter(user=user, otp_code=otp_code, is_used=False).order_by('-created_at').first()
        
        if not otp_record or not otp_record.is_valid():
            return Response({"error": "Invalid or expired OTP."}, status=status.HTTP_400_BAD_REQUEST)

        # Mark as used and update password
        otp_record.is_used = True
        otp_record.save()

        user.set_password(new_password)
        user.is_first_login = False
        user.save()

        return Response({"message": "Password reset successful!"}, status=status.HTTP_200_OK)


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


class ClassroomViewSet(viewsets.ModelViewSet):
    """
    Teachers can create, view, and manage classes.
    Students can view the classes they are enrolled in.
    """
    serializer_class = ClassSerializer
    permission_classes = [permissions.IsAuthenticated]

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
        return Response({"message": f"Successfully joined {target_class.name}!"}, status=status.HTTP_201_CREATED)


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

        item_id = request.data.get('item_id')
        item = get_object_or_404(ShopItem, id=item_id)

        if UserInventory.objects.filter(user=request.user, item=item).exists():
            return Response({"error": "You already own this item."}, status=status.HTTP_400_BAD_REQUEST)

        if request.user.current_xp < item.xp_cost:
            return Response(
                {"error": f"Not enough XP! You need {item.xp_cost} XP but only have {request.user.current_xp} XP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        request.user.current_xp -= item.xp_cost
        request.user.save(update_fields=['current_xp'])
        UserInventory.objects.create(user=request.user, item=item)
        return Response({"message": f"Successfully purchased {item.name}!"}, status=status.HTTP_201_CREATED)


class InventoryViewSet(viewsets.ReadOnlyModelViewSet):
    """Students can view their purchased cosmetics."""
    serializer_class = UserInventorySerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return UserInventory.objects.filter(user=self.request.user)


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
        return UserAchievement.objects.filter(user=self.request.user)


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
            enrolled_classes = Enrollment.objects.filter(student=user).values_list('enrolled_class_id', flat=True)
            return QuestLine.objects.filter(
                Q(assigned_class__in=enrolled_classes) | Q(assigned_class__isnull=True)
            ).prefetch_related('problems__steps__hints')
        elif user.role == 'teacher':
            return QuestLine.objects.filter(
                assigned_class__teacher=user
            ).prefetch_related('problems__steps__hints')
        elif user.role == 'admin' or user.is_superuser:
            return QuestLine.objects.all().prefetch_related('problems__steps__hints')
        return QuestLine.objects.none()


class ProblemViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Fetches problems with their steps and hints pre-loaded.
    """
    serializer_class = ProblemSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Problem.objects.all().prefetch_related('steps__hints')
