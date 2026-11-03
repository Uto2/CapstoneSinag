"""Persistent local UI preview. Never inherits the application's database target."""
from .settings import *

DEBUG = True
SECRET_KEY = 'sinag-isolated-local-preview-key-not-for-deployment-2026'
DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3',
    'NAME': BASE_DIR / 'dist' / 'local-preview.sqlite3', 'OPTIONS': {'timeout': 30}}}
EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'
USE_CLOUD_DB = False
LOCAL_SCHOOL_ADMIN_HEALTH = True
ALLOWED_HOSTS = ['*']

# Local-only provider configuration; do not change the shared application defaults.
import os
os.environ.setdefault("SINAG_GENERATION_MODEL", "gemini-3-flash-preview")
