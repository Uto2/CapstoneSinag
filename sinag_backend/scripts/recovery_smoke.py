"""Read only a loopback recovery copy. No authentication secrets or writes."""
import argparse
import json
import os
from pathlib import Path
import sys
parser = argparse.ArgumentParser()
parser.add_argument('--port', type=int, required=True)
args = parser.parse_args()
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['DJANGO_SETTINGS_MODULE'] = 'backend_core.settings'
from django.conf import settings
settings.DATABASES = {'default': {'ENGINE': 'django.db.backends.postgresql', 'NAME': 'sinag_recovery',
    'USER': 'sinag_recovery', 'PASSWORD': '', 'HOST': '127.0.0.1', 'PORT': str(args.port),
    'OPTIONS': {'connect_timeout': 5}}}
settings.EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'
settings.ALLOWED_HOSTS = ['testserver']
import django
django.setup()
from rest_framework.test import APIClient
from sinag_core.models import QuestAttempt, SinagUser, DocumentEmbedding, Interaction
from django.db.models import F
from django.db import transaction
from api.reporting import attempt_report
client = APIClient()
checks = []
for attempt in QuestAttempt.objects.select_related('student', 'quest__skill', 'item__module').order_by('pk'):
    report = attempt_report(attempt)
    assert report['attempt_id'] == str(attempt.pk)
    for metric in ['first_response_accuracy', 'independent_accuracy']:
        accuracy = report[metric]
        assert 0 <= accuracy['correct'] <= accuracy['denominator']
    client.force_authenticate(attempt.student)
    path = f'/api/v1/quests/{attempt.quest_id}/results/'
    other = SinagUser.objects.filter(role='student').exclude(pk=attempt.student_id).first()
    foreign = None
    # Report GET uses SELECT FOR UPDATE for a consistent reward snapshot.
    # Permit locks on this copy, but roll back every request transaction.
    with transaction.atomic():
        owner = client.get(path, {'attempt_id': str(attempt.pk)})
        assert owner.status_code == 200, 'Restored owner report is unavailable.'
        if other:
            client.force_authenticate(other)
            foreign = client.get(path, {'attempt_id': str(attempt.pk)})
            assert foreign.status_code in [403, 404]
        transaction.set_rollback(True)
    checks.append({'state': attempt.state, 'report_reconstructed': True,
        'owner_endpoint_status': owner.status_code, 'foreign_endpoint_status': foreign.status_code if foreign else None})
assert checks, 'No restored attempts were available for a report recovery check.'
assert not Interaction.objects.filter(attempt__isnull=False).exclude(user_id=F('attempt__student_id')).exists()
print(json.dumps({'target': 'loopback_recovery_copy', 'request_transactions_rolled_back': True,
    'limitations': 'API requests use forced authentication to verify restored authorization/data, not real login or device UI.',
    'attempt_checks': checks, 'indexed_source_records': DocumentEmbedding.objects.count(),
    'interaction_owner_integrity': 'passed'}, indent=2))
