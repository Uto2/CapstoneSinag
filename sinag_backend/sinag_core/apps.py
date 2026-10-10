from django.apps import AppConfig


class SinagCoreConfig(AppConfig):
    name = 'sinag_core'

    def ready(self):
        from . import signals
