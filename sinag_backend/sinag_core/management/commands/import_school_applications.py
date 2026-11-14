import json
from pathlib import Path
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from sinag_core.models import SchoolApplication


class Command(BaseCommand):
    help = 'Import retained legacy school applications. Dry-run by default. Existing records are preserved.'

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true')
        parser.add_argument('--file', default=str(Path(settings.BASE_DIR) / 'admin_engine/.school_applications.json'))

    def handle(self, *args, **options):
        try:
            entries = json.loads(Path(options['file']).read_text(encoding='utf8'))
            if not isinstance(entries, list):
                raise ValueError('Expected a list of applications.')
            with transaction.atomic():
                imported = existing = 0
                for row in entries:
                    if not isinstance(row, dict) or not all(row.get(key) for key in ('id', 'email', 'school_name', 'school_code', 'region')):
                        raise ValueError('A legacy entry has missing required fields. No records imported.')
                    if SchoolApplication.objects.filter(pk=row['id']).exists() or SchoolApplication.objects.filter(email__iexact=row['email']).exists():
                        existing += 1
                        continue
                    fields = {key: row.get(key, '') for key in ('school_name', 'school_code', 'region', 'contact_name', 'contact_role')}
                    SchoolApplication.objects.create(id=row['id'], email=row['email'].lower(), **fields,
                        status=row.get('status', 'pending_review'), location_requires_review=True, legacy_data=row,
                        **({'created_at': row['created_at']} if row.get('created_at') else {}))
                    imported += 1
                if not options['apply']:
                    transaction.set_rollback(True)
            self.stdout.write(f"{'Applied' if options['apply'] else 'Dry run'}: {imported} importable, {existing} already present, {len(entries)} retained entries. Legacy names/location text require review.")
        except (OSError, ValueError, TypeError) as exc:
            raise CommandError(str(exc)) from exc
