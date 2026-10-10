"""All application balance changes hold the user lock and claim a unique source."""
from django.db import transaction
from rest_framework.exceptions import ValidationError
from sinag_core.models import SinagUser, RewardLedger


def post_reward(user, source_key, delta, kind, *, earned=None, metadata=None):
    with transaction.atomic():
        locked = SinagUser.objects.select_for_update().get(pk=user.pk)
        existing = RewardLedger.objects.filter(user=locked, source_key=source_key).first()
        earned = max(delta, 0) if earned is None else earned
        if existing:
            if (existing.balance_delta, existing.earned_delta, existing.kind) != (delta, earned, kind):
                raise ValidationError('Reward source already exists with different values.')
            user.current_xp, user.lifetime_xp = locked.current_xp, locked.lifetime_xp
            return existing, False
        if delta < 0 and locked.current_xp + delta < 0:
            raise ValidationError('Insufficient spendable XP.')
        locked.current_xp += delta
        locked.lifetime_xp += earned
        locked.save(update_fields=['current_xp', 'lifetime_xp'])
        entry = RewardLedger.objects.create(user=locked, source_key=source_key, kind=kind,
            balance_delta=delta, earned_delta=earned, balance_after=locked.current_xp,
            metadata=metadata or {})
        user.current_xp, user.lifetime_xp = locked.current_xp, locked.lifetime_xp
        return entry, True
