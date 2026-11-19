"""Keep reviewed-content generation moving without holding request threads."""
import time
from django.core.management.base import BaseCommand
from django.db import connections
from api.ai_jobs import enqueue_ready, process_one, safe_error_type


class Command(BaseCommand):
    help = 'Process approved-content lookup and draft jobs continuously; stop with Ctrl+C.'

    def handle(self, *args, **options):
        try:
            while True:
                try:
                    enqueue_ready()
                    for _ in range(10):
                        if not process_one():
                            break
                except Exception as error:
                    self.stderr.write(safe_error_type(error))
                finally:
                    connections.close_all()
                time.sleep(10)
        except KeyboardInterrupt:
            connections.close_all()
