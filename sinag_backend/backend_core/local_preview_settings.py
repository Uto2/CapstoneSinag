"""Persistent local UI preview. Never inherits the application's database target."""
import os

from .settings import *

DEBUG = True
SECRET_KEY = 'sinag-isolated-local-preview-key-not-for-deployment-2026'
DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3',
    'NAME': BASE_DIR / 'dist' / 'local-preview.sqlite3', 'OPTIONS': {'timeout': 30}}}
# Real local email is opt-in; isolated previews otherwise retain mail in memory.
EMAIL_BACKEND = os.environ.get(
    'LOCAL_PREVIEW_EMAIL_BACKEND', 'django.core.mail.backends.locmem.EmailBackend'
)
USE_CLOUD_DB = False
LOCAL_SCHOOL_ADMIN_HEALTH = True
ALLOWED_HOSTS = ['*']

# Local-only provider configuration; do not change the shared application defaults.
os.environ.setdefault("SINAG_GENERATION_MODEL", "gemini-3-flash-preview")
