from collections import Counter
from django.core.management.base import BaseCommand
from api.ai_jobs import enqueue_ready, process_one
from sinag_core.models import AIDraftJob


class Command(BaseCommand):
    help = 'Process queued AI drafts. Schedule regularly; provider calls never hold submission locks.'

    def add_arguments(self, parser):
        parser.add_argument('--limit', type=int, default=10)
        parser.add_argument('--kind', choices=['tiered_pool', 'struggle_remediation', 'mastery_followup'])

    def handle(self, *args, **options):
        kind = options['kind']
        if kind in (None, 'struggle_remediation'):
            enqueue_ready()
        count = 0
        for _ in range(max(0, min(options['limit'], 100))):
            if not process_one(kind=kind):
                break
            count += 1
        jobs = AIDraftJob.objects.all()
        if kind:
            jobs = jobs.filter(kind=kind)
        statuses = Counter(jobs.values_list('status', flat=True))
        self.stdout.write(f'Processed {count} job leases (a lease is an attempt, not a successful draft).')
        self.stdout.write('Current job totals: ' + ', '.join(f'{key}={value}' for key, value in sorted(statuses.items())))
        if jobs.filter(last_error='NoCurriculumContextError', status__in=['queued', 'failed']).exists():
            self.stdout.write('Action needed: matching curriculum references were unavailable at the last attempt. Check the index and retry eligible jobs; failed jobs require a new teacher request.')
        if statuses.get('succeeded'):
            self.stdout.write('Successful drafts are available to their teacher in the AI Review Queue.')
        if statuses.get('queued'):
            self.stdout.write('Queued retries respect their scheduled backoff. Run the worker regularly.')
