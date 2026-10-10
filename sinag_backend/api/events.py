import hashlib
import json
from datetime import timedelta
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import APIException, ValidationError


class EventConflict(APIException):
    status_code = 409
    default_detail = 'This event ID already belongs to a different submission.'


def submission_event(data):
    event_id = serializers.UUIDField().run_validation(data.get('event_id'))
    occurred_at = serializers.DateTimeField().run_validation(data.get('occurred_at'))
    if occurred_at > timezone.now() + timedelta(minutes=5):
        raise ValidationError({'occurred_at': 'Submission time is in the future.'})
    # Include context, normalized answer and claimed assistance; exclude transport metadata.
    payload = {key: str(data.get(key) or '') for key in ('attempt_id', 'step_id', 'completion_item_id', 'assignment_id', 'hint_id')}
    payload.update(answer=str(data.get('answer', '')).strip(), used_hint=bool(data.get('used_hint', False)), occurred_at=occurred_at.isoformat())
    # Preserve hashes for older clients/events which had no version envelope.
    if 'content_version' in data:
        payload['content_version'] = str(data.get('content_version') or '')
    digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
    return event_id, occurred_at, digest
