"""Concurrency checks on an explicitly configured disposable PostgreSQL test DB.

Uses SINAG_TEST_PG_{NAME,USER,PASSWORD,HOST,PORT}; never inherits the app's DB.
Django creates and destroys test_<NAME>. Point this at a dedicated test server.
"""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['DJANGO_SETTINGS_MODULE'] = 'backend_core.settings'
required = ['NAME', 'USER', 'PASSWORD', 'HOST']
if any(not os.getenv(f'SINAG_TEST_PG_{key}') for key in required):
    raise SystemExit('Set dedicated SINAG_TEST_PG_NAME, USER, PASSWORD and HOST environment variables. No application DB credentials are used.')
from django.conf import settings
settings.DATABASES = {'default': {
    'ENGINE': 'django.db.backends.postgresql',
    **{key: os.environ[f'SINAG_TEST_PG_{key}'] for key in required},
    'PORT': os.getenv('SINAG_TEST_PG_PORT', '5432'),
    'TEST': {'NAME': 'test_' + os.environ['SINAG_TEST_PG_NAME']},
}}
settings.EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'
import django
django.setup()
from django.test.runner import DiscoverRunner
labels = sys.argv[1:] or ['api.tests_phase1.ConcurrentCompletionTests', 'api.tests_phase2.ConcurrentEventTests', 'api.tests_phase6.ConcurrentAIWorkflowTests']
raise SystemExit(bool(DiscoverRunner(verbosity=2).run_tests(labels)))
