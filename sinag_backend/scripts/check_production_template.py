"""Check production settings with synthetic endpoints/key; never deploys."""
import io
import json
import os
from pathlib import Path
import secrets
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.update(DJANGO_SETTINGS_MODULE='backend_core.settings', SINAG_DEBUG='False',
    SINAG_LOCAL_SCHOOL_ADMIN_HEALTH='False', SECRET_KEY=secrets.token_hex(64),
    ALLOWED_HOSTS='api.example.test', CORS_ALLOWED_ORIGINS='https://admin.example.test',
    CSRF_TRUSTED_ORIGINS='https://api.example.test', SECURE_SSL_REDIRECT='True',
    SECURE_HSTS_SECONDS='31536000', SINAG_TRUST_PROXY_PROTO='False', SINAG_DB_SSLMODE='require')
from django.conf import settings
settings.DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}}
settings.EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'
import django
django.setup()
from django.core.management import call_command
output = io.StringIO()
call_command('check', deploy=True, fail_level='WARNING', stdout=output, stderr=output)
static = io.StringIO()
call_command('collectstatic', dry_run=True, interactive=False, verbosity=0, stdout=static, stderr=static)
assert not settings.DEBUG and not settings.LOCAL_SCHOOL_ADMIN_HEALTH and not settings.CORS_ALLOW_ALL_ORIGINS
assert settings.SESSION_COOKIE_SECURE and settings.CSRF_COOKIE_SECURE and settings.SECURE_SSL_REDIRECT
print(json.dumps({'scope': 'synthetic production configuration; no deployment/database/provider calls',
    'deploy_check': output.getvalue().strip(), 'static_collection_dry_run': 'passed',
    'debug_disabled': True, 'local_health_exception_disabled': True,
    'explicit_hosts_and_origins': True, 'secure_cookies_and_https_redirect': True,
    'limitations': 'Real certificates, proxy headers, static serving, logs, credentials, restore/rollback ownership and installed server still require staging verification.'}, indent=2))
