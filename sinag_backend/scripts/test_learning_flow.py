"""Run learning-flow regressions without connecting to the shared database."""
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['DJANGO_SETTINGS_MODULE'] = 'backend_core.settings'

from django.conf import settings
settings.DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}}
settings.EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'

import django
django.setup()
from django.core.management import call_command
from django.test.runner import DiscoverRunner

call_command('makemigrations', check=True, dry_run=True)
raise SystemExit(bool(DiscoverRunner(verbosity=1).run_tests(sys.argv[1:] or ['api', 'admin_engine', 'sinag_core'])))
