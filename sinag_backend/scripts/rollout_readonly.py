"""No-write rollout checks with redacted errors; never applies migrations.

Use --shared for the configured database, or --local-port for a recovery copy.
Output contains inventory and counts, never secrets, user names or answers.
"""
import argparse
import io
import json
import os
from pathlib import Path
import sys

parser = argparse.ArgumentParser()
target = parser.add_mutually_exclusive_group(required=True)
target.add_argument('--shared', action='store_true')
target.add_argument('--local-port', type=int)
parser.add_argument('--local-name', default='sinag_recovery')
parser.add_argument('--local-user', default='sinag_recovery')
args = parser.parse_args()
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['DJANGO_SETTINGS_MODULE'] = 'backend_core.settings'
from django.conf import settings
if args.local_port:
    settings.DATABASES = {'default': {'ENGINE': 'django.db.backends.postgresql', 'NAME': args.local_name,
        'USER': args.local_user, 'PASSWORD': '', 'HOST': '127.0.0.1', 'PORT': str(args.local_port)}}
settings.DATABASES['default'].setdefault('OPTIONS', {})['options'] = '-c default_transaction_read_only=on -c statement_timeout=20000'
settings.DATABASES['default']['CONN_MAX_AGE'] = 0
settings.EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'
settings.DATABASES['default']['OPTIONS']['connect_timeout'] = 10
import django
django.setup()
from django.core.management import call_command
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from sinag_core.models import SinagUser, Class, Enrollment, QuestAttempt, Interaction, RewardLedger, CurriculumDocument

try:
    with connection.cursor() as cursor:
        cursor.execute('SHOW default_transaction_read_only')
        assert cursor.fetchone()[0] == 'on'
    executor = MigrationExecutor(connection)
    pending = executor.migration_plan(executor.loader.graph.leaf_nodes())
    checks = io.StringIO()
    call_command('check', stdout=checks, stderr=checks)
    inventory = io.StringIO()
    call_command('audit_curriculum_readiness', stdout=inventory)
    answer_audit = io.StringIO()
    try:
        call_command('audit_answer_patterns', stdout=answer_audit, stderr=answer_audit)
        answer_status = 'passed'
    except Exception:
        answer_status = 'blocking_content_issues'
    counts = {model.__name__: model.objects.count() for model in [SinagUser, Class, Enrollment, QuestAttempt, Interaction, RewardLedger, CurriculumDocument]}
    print(json.dumps({'target': 'configured_shared_readonly' if args.shared else 'local_recovery_readonly',
        'writes_disabled': True, 'django_version': django.get_version(),
        'pending_migrations': [f'{migration.app_label}.{migration.name}' for migration, _ in pending],
        'system_check': checks.getvalue().strip(), 'record_counts': counts,
        'answer_audit_status': answer_status, 'answer_audit': answer_audit.getvalue().strip(),
        'curriculum': json.loads(inventory.getvalue())}, indent=2))
except Exception as error:
    print(json.dumps({'target': 'configured_shared_readonly' if args.shared else 'local_recovery_readonly',
        'status': 'failed', 'error_type': type(error).__name__,
        'detail': 'Check connectivity/configuration or command diagnostics locally. Connection strings and raw exceptions are suppressed.'}))
    raise SystemExit(1)
finally:
    connection.close()
