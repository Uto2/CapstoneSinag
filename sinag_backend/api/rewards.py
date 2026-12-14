"""All application balance changes hold the user lock and claim a unique source."""
from django.db import transaction
from rest_framework.exceptions import ValidationError
from sinag_core.models import SinagUser, RewardLedger


def post_reward(user, source_key, delta, kind, *, earned=None, metadata=None, user_locked=False):
    def _apply(locked):
        existing = RewardLedger.objects.filter(user=locked, source_key=source_key).first()
        actual_earned = max(delta, 0) if earned is None else earned
        if existing:
            if (existing.balance_delta, existing.earned_delta, existing.kind) != (delta, actual_earned, kind):
                raise ValidationError('Reward source already exists with different values.')
            user.current_xp, user.lifetime_xp = locked.current_xp, locked.lifetime_xp
            return existing, False
        if delta < 0 and locked.current_xp + delta < 0:
            raise ValidationError('Insufficient spendable XP.')
        locked.current_xp += delta
        locked.lifetime_xp += actual_earned
        locked.save(update_fields=['current_xp', 'lifetime_xp'])
        entry = RewardLedger.objects.create(user=locked, source_key=source_key, kind=kind,
            balance_delta=delta, earned_delta=actual_earned, balance_after=locked.current_xp,
            metadata=metadata or {})
        user.current_xp, user.lifetime_xp = locked.current_xp, locked.lifetime_xp
        return entry, True

    if user_locked and transaction.get_connection().in_atomic_block:
        return _apply(user)
    with transaction.atomic():
        locked = SinagUser.objects.select_for_update().get(pk=user.pk)
        return _apply(locked)
