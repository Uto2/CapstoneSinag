import json
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction

from sinag_core.models import Class, Enrollment, School, SinagUser


class Command(BaseCommand):
    help = 'Create or update the shared SINAG demo accounts and classroom.'

    @transaction.atomic
    def handle(self, *args, **options):
        fixture = json.loads(Path(__file__).with_name('demo_accounts.json').read_text(encoding='utf-8'))
        school_data = fixture['school']
        school, _ = School.objects.update_or_create(
            school_code=school_data['school_code'],
            defaults={'name': school_data['name'], 'region': school_data['region']},
        )

        accounts = {}
        for account in fixture['accounts']:
            username = account['username']
            defaults = {key: value for key, value in account.items() if key != 'username'}
            defaults['school'] = None if username == 'appadmin' else school
            user, _ = SinagUser.objects.update_or_create(username=username, defaults=defaults)
            accounts[username] = user

        classroom_data = fixture['classroom']
        classroom, _ = Class.objects.update_or_create(
            invite_code=classroom_data['invite_code'],
            defaults={
                'name': classroom_data['name'],
                'grade_level': classroom_data['grade_level'],
                'teacher': accounts['edu-990001'],
            },
        )
        Enrollment.objects.get_or_create(
            enrolled_class=classroom, student=accounts['LRN-999999998795'],
        )
        self.stdout.write(self.style.SUCCESS('Shared demo accounts and classroom are ready.'))
