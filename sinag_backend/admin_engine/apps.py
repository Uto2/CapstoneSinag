# pyrefly: ignore [missing-import]
from django.apps import AppConfig


class AdminEngineConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'admin_engine'
