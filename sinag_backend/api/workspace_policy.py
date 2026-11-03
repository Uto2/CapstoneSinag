from datetime import timedelta
from django.utils import timezone


def calculator_policy(user, quest, classroom, *, issued_at=None):
    # Short, owner-bound offline lease. Expired or absent policy is denied by clients.
    now = issued_at or timezone.now()
    return {'owner_id':str(user.pk), 'quest_id':str(quest.pk), 'class_id':str(classroom.pk),
            'calculator_enabled':classroom.calculator_enabled, 'issued_at':now.isoformat(),
            'valid_until':(now+timedelta(minutes=5)).isoformat()}
