from .name_styles import NAME_COLORS
from .mastery import MASTERY_THRESHOLD
from .retired_cosmetics import RETIRED_ASSET_KEYS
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
# SHOP & INVENTORY
# ==============================================================================

class ShopViewSet(viewsets.ReadOnlyModelViewSet):
    """Students can view available items in the shop."""
    queryset = ShopItem.objects.exclude(
        asset_key__in=RETIRED_ASSET_KEYS + (
            'avatar-border-premium-gold',
            'avatar-border-premium-celebration',
            'avatar-border-premium-starlight',
            'profile-banner-snack',
            'profile-banner-cats',
        )
    )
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

        item = get_object_or_404(ShopViewSet.queryset, id=request.data.get('item_id'))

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
                is_avatar = item.asset_key.startswith('shop-avatar-')
                is_name_color = item.asset_key in NAME_COLORS
                if is_name_color:
                    UserInventory.objects.filter(user=user, is_equipped=True, item__asset_key__in=NAME_COLORS).update(is_equipped=False)
                if is_frame:
                    UserInventory.objects.filter(
                        user=user, is_equipped=True, item__asset_key__startswith='avatar-border-'
                    ).update(is_equipped=False)
                if is_avatar:
                    UserInventory.objects.filter(
                        user=user, is_equipped=True, item__asset_key__startswith='shop-avatar-'
                    ).update(is_equipped=False)
                    user.avatar_id = int(item.asset_key.removeprefix('shop-avatar-'))
                    user.save(update_fields=['avatar_id'])
                UserInventory.objects.create(user=user, item=item, is_equipped=is_frame or is_avatar or is_name_color)
                request.user.current_xp = user.current_xp
        except IntegrityError:
            return Response({"error": "You already own this item."}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"message": f"Successfully purchased {item.name}!"}, status=status.HTTP_201_CREATED)


class InventoryViewSet(viewsets.ReadOnlyModelViewSet):
    """Students can view their purchased cosmetics."""
    serializer_class = UserInventorySerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return UserInventory.objects.filter(user=self.request.user).exclude(
            item__asset_key__in=RETIRED_ASSET_KEYS
        ).select_related('item')

    @action(detail=True, methods=['post'])
    def equip(self, request, pk=None):
        inventory = self.get_object()
        if inventory.item.asset_key in NAME_COLORS:
            with transaction.atomic():
                SinagUser.objects.select_for_update().get(pk=request.user.pk)
                UserInventory.objects.filter(user=request.user, is_equipped=True, item__asset_key__in=NAME_COLORS).update(is_equipped=False)
                inventory.is_equipped = True
                inventory.save(update_fields=['is_equipped'])
            return Response({'name_color': NAME_COLORS[inventory.item.asset_key], 'is_equipped': True})
        if inventory.item.asset_key.startswith('shop-avatar-'):
            avatar_id = int(inventory.item.asset_key.removeprefix('shop-avatar-'))
            with transaction.atomic():
                UserInventory.objects.filter(
                    user=request.user, is_equipped=True, item__asset_key__startswith='shop-avatar-'
                ).update(is_equipped=False)
                inventory.is_equipped = True
                inventory.save(update_fields=['is_equipped'])
                request.user.avatar_id = avatar_id
                request.user.save(update_fields=['avatar_id'])
            return Response({'avatar_id': avatar_id, 'is_equipped': True})
        if inventory.item.asset_key.startswith('profile-banner-'):
            banner = inventory.item.asset_key.removeprefix('profile-banner-')
            if inventory.item.asset_key in RETIRED_ASSET_KEYS:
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
