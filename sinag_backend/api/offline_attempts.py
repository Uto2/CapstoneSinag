"""D6: client identities are claims; authorization and replay remain server-owned."""
import hashlib
import json
from datetime import timedelta
from django.db import transaction
from django.utils import timezone
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError
from sinag_core.models import ContentPackRelease, QuestLine, QuestAttempt, Class, SinagUser, Enrollment
from .access import require_quest_access
from .completion import quest_snapshot, content_version
from bkt_engine.runtime import initialize

class Envelope(serializers.Serializer):
    attempt_id = serializers.UUIDField()
    event_id = serializers.UUIDField()
    quest_id = serializers.UUIDField()
    completion_item_id = serializers.UUIDField()
    release = serializers.IntegerField(min_value=1)
    client_started_at = serializers.DateTimeField()

class OfflineAttemptView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        if request.user.role != 'student': raise PermissionDenied('Student account required.')
        data=Envelope(data=request.data); data.is_valid(raise_exception=True); d=data.validated_data
        if d['attempt_id'].version != 4: raise ValidationError('Offline attempt identity must be UUIDv4.')
        digest=hashlib.sha256(json.dumps(d,sort_keys=True,default=str).encode()).hexdigest()
        quest=get_object_or_404(QuestLine,pk=d['quest_id'],content_origin='core_pool',delivery_mode='adaptive')
        classroom=require_quest_access(request.user,quest,d['completion_item_id'])
        Class.objects.select_for_update().get(pk=classroom.pk)
        user=SinagUser.objects.select_for_update().get(pk=request.user.pk)
        old=QuestAttempt.objects.filter(pk=d['attempt_id']).first()
        if old:
            if old.student_id != user.pk or old.adaptive_state.get('offline_envelope_hash') != digest:
                raise ValidationError('Attempt identity already used with different content.')
            return Response({'attempt_id':str(old.pk),'origin':old.origin})
        now=timezone.now()
        if not now-timedelta(days=14) <= d['client_started_at'] <= now:
            raise ValidationError('Offline start claim must be within the last 14 days.')
        enrollment=Enrollment.objects.get(student=user,enrolled_class=classroom)
        if enrollment.enrolled_at > d['client_started_at']: raise PermissionDenied('Enrollment must precede the claimed start.')
        release=get_object_or_404(ContentPackRelease,version=d['release'],status__in=['active','deprecated'])
        rows=quest_snapshot(quest)
        if not rows or any(str(r['problem_id']) not in release.problem_ids for r in rows):
            raise ValidationError('Quest does not belong to this release.')
        from .core_releases import system_verified
        if not system_verified(release): raise PermissionDenied('Core Pool release is not system reviewed.')
        # Serialize by student and reject event reuse even with another attempt UUID.
        if QuestAttempt.objects.filter(student=user,adaptive_state__offline_event_id=str(d['event_id'])).exists():
            raise ValidationError('Event identity already used.')
        run=QuestAttempt.objects.create(id=d['attempt_id'],student=user,quest=quest,class_ref=classroom,item_id=d['completion_item_id'],
            origin='offline_started',client_started_at=d['client_started_at'],core_pool_release=release,
            step_ids=sorted(str(r['id']) for r in rows),content_snapshot=json.loads(json.dumps(rows,default=str)),content_version=content_version(rows))
        initialize(user,run,classroom)
        run.expires_at=None
        run.adaptive_state.update(offline_envelope_hash=digest,offline_event_id=str(d['event_id']))
        run.save(update_fields=['expires_at','adaptive_state'])
        return Response({'attempt_id':str(run.pk),'origin':run.origin},status=201)
