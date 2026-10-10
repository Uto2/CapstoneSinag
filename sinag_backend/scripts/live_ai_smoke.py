"""One bounded provider draft probe using restored curriculum and local telemetry.

Requires explicit --port and --live. Never publishes or writes to shared DB.
Sends only generic skill/curriculum data, not student records or credentials.
"""
import argparse
import json
import os
from pathlib import Path
import sys
import traceback
parser = argparse.ArgumentParser()
parser.add_argument('--port', required=True, type=int)
parser.add_argument('--live', required=True, action='store_true')
args = parser.parse_args()
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['DJANGO_SETTINGS_MODULE'] = 'backend_core.settings'
from django.conf import settings
settings.DATABASES = {'default': {'ENGINE': 'django.db.backends.postgresql', 'NAME': 'sinag_recovery',
    'USER': 'sinag_recovery', 'PASSWORD': '', 'HOST': '127.0.0.1', 'PORT': str(args.port),
    'OPTIONS': {'connect_timeout': 5}}}
settings.EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'
import django
django.setup()
from sinag_core.models import Skill
from rag_engine.utils import generate_quiz_item, GENERATION_MODEL, EMBEDDING_MODEL
skill = Skill.objects.filter(name='Fractions', grade_level=7).first()
result = {'target': 'local_recovery_copy', 'shared_database_writes': False,
    'generation_model': GENERATION_MODEL, 'embedding_model': EMBEDDING_MODEL,
    'published': False, 'teacher_math_review': 'not_performed'}
try:
    if not skill:
        raise ValueError('Pilot candidate missing')
    draft = generate_quiz_item(skill.name, grade_level=skill.grade_level, domain=skill.domain)
    result.update(status='draft_generated_and_structurally_valid', steps=len(draft['steps']),
        provenance_status=draft.metadata.get('provenance_status'),
        sources=draft.metadata.get('sources', []))
except Exception as error:
    result.update(status='failed', error_type=type(error).__name__,
        failure_functions=[frame.name for frame in traceback.extract_tb(error.__traceback__)[-6:]],
        detail='Inspect provider configuration, quota and curriculum relevance privately; raw provider errors suppressed.')
print(json.dumps(result, indent=2))
raise SystemExit(result['status'] == 'failed')
