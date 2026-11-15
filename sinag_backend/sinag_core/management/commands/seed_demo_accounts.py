import json
from pathlib import Path

from django.core.management import BaseCommand, call_command
from django.db import transaction

from sinag_core.deped_starter_modules import (
    ensure_grade7_measurement_pilot_skill,
    ensure_shared_deped_quests,
    ensure_trimester_bow_skills,
    fast_bulk_provision_trimester_bow_modules,
    upgrade_starter_packages_for_class,
)
from sinag_core.models import Class, Enrollment, LessonModule, School, SinagUser


class Command(BaseCommand):
    help = 'Create or update the shared SINAG demo accounts and classroom.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--seed-pilot-curriculum',
            action='store_true',
            help='Also seed the official BOW skills and 5/5 starter curriculum across Grades 7-10 for the demo accounts.',
        )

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

        if options.get('seed_pilot_curriculum'):
            ensure_grade7_measurement_pilot_skill(apply=True)
            ensure_trimester_bow_skills(apply=True)
            ensure_shared_deped_quests(apply=True)
            call_command('prepare_curriculum_showcase', '--seed-official-bow', '--apply', verbosity=0)
            ensure_shared_deped_quests(apply=True)
            teacher = accounts['edu-990001']
            student = accounts['LRN-999999998795']
            if teacher.assigned_grade_levels != [7, 8, 9, 10]:
                teacher.assigned_grade_levels = [7, 8, 9, 10]
                teacher.save(update_fields=['assigned_grade_levels'])

            pilot_classes = [classroom]
            for grade in (7, 8, 9, 10):
                code = f'DEMO-G{grade}'
                cls_obj, _ = Class.objects.update_or_create(
                    invite_code=code,
                    defaults={
                        'name': f'Grade {grade} - Rizal (5/5 Pilot)',
                        'grade_level': grade,
                        'teacher': teacher,
                        'term1_locked': False,
                        'term2_locked': False,
                        'term3_locked': False,
                    },
                )
                Enrollment.objects.get_or_create(enrolled_class=cls_obj, student=student)
                pilot_classes.append(cls_obj)

            all_active_classes = list(
                Class.objects.exclude(name='Master Test Class')
                .exclude(teacher__username='master_teacher')
                .order_by('grade_level', 'name')
            )
            for cls_obj in all_active_classes:
                upgrade_starter_packages_for_class(
                    cls_obj,
                    include_measurement_pilot=True,
                    include_five_module_expansion=True,
                    apply=True,
                )
            fast_bulk_provision_trimester_bow_modules(apply=True)
            counts = {
                f"{c.name} ({c.invite_code})": LessonModule.objects.filter(class_ref=c).count()
                for c in all_active_classes
            }
            self.stdout.write(self.style.SUCCESS(f'All active classes upgraded with 5/5 curriculum modules: {counts}'))

        self.stdout.write(self.style.SUCCESS('Shared demo accounts and classroom are ready.'))

