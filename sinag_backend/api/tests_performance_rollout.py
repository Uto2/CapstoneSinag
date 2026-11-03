"""Real HTTP regression: production mobile adapters against a disposable test DB."""
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess

from django.db import connection
from django.test import LiveServerTestCase, override_settings

from sinag_core.models import (
    School, SinagUser, Class, Enrollment, Skill, LessonModule, LessonItem,
    QuestLine, Problem, ScaffoldedStep, Interaction, QuestProgress, LessonItemProgress,
)
from .serializers import SinagTokenObtainPairSerializer


@override_settings(ALLOWED_HOSTS=['localhost', '127.0.0.1', 'testserver'])
class MobileAdapterRolloutTests(LiveServerTestCase):
    host = '127.0.0.1'

    def test_publish_assign_complete_results_and_account_isolation_over_http(self):
        # This test must never execute against a configured shared database.
        if connection.vendor == 'sqlite':
            self.assertIn('memory', connection.settings_dict['NAME'])
        else:
            self.assertEqual(connection.vendor, 'postgresql')
            self.assertEqual(connection.settings_dict['HOST'], '127.0.0.1')
            self.assertEqual(str(connection.settings_dict['PORT']), '55440')
            self.assertTrue(os.environ.get('SINAG_TEST_PG_NAME'))
            self.assertEqual(connection.settings_dict['NAME'], 'test_'+os.environ['SINAG_TEST_PG_NAME'])
        root = Path(__file__).resolve().parents[2]
        if (not shutil.which('node') or not (root / 'sinag_student/node_modules/typescript').is_dir()
                or not (root / 'sinag_teacher/node_modules/typescript').is_dir()):
            self.skipTest('Mobile adapter HTTP checks require Node and npm ci in both apps.')
        password = secrets.token_urlsafe(32)
        school = School.objects.create(name='Rollout school', school_code='ROLLOUT-A')
        other_school = School.objects.create(name='Other rollout school', school_code='ROLLOUT-B')
        users = {}
        for key, role, institution in [
            ('teacher', 'teacher', school), ('other_teacher', 'teacher', other_school),
            ('student', 'student', school), ('classmate', 'student', school),
            ('outsider', 'student', other_school),
        ]:
            users[key] = SinagUser.objects.create_user(
                username=f'rollout-{key}', password=password, role=role, school=institution,
                is_first_login=False, account_status=SinagUser.STATUS_ACTIVE,
            )
        classroom = Class.objects.create(name='Rollout class', teacher=users['teacher'], grade_level=7, invite_code='ROLL01')
        other_class = Class.objects.create(name='Other rollout class', teacher=users['other_teacher'], grade_level=7, invite_code='ROLL02')
        for key in ['student', 'classmate']:
            Enrollment.objects.create(student=users[key], enrolled_class=classroom)
        Enrollment.objects.create(student=users['outsider'], enrolled_class=other_class)
        skill = Skill.objects.create(name='Rollout addition', grade_level=7, term_number=1)
        module = LessonModule.objects.create(class_ref=classroom, skill=skill, title='Rollout unit', is_published=False)
        quest = QuestLine.objects.create(skill=skill, name='Rollout assessment', created_by=users['teacher'])
        item = LessonItem.objects.create(module=module, title='Rollout activity', type='activity', status='published', quest=quest)
        problem = Problem.objects.create(quest=quest, text='1 + 1')
        step = ScaffoldedStep.objects.create(problem=problem, skill=skill, step_order=1,
            instruction='Add the numbers', expected_regex='2', expected_display='2')
        expired = {}
        from datetime import timedelta
        from django.utils import timezone
        for key in ['student', 'teacher']:
            token = SinagTokenObtainPairSerializer.get_access_token(users[key])
            token.set_exp(from_time=timezone.now() - timedelta(minutes=10), lifetime=timedelta(minutes=1))
            expired[key] = str(token)
        payload = {
            'base_url': self.live_server_url + '/api/v1', 'password': password,
            'accounts': {key: {'username': user.username, 'id': str(user.pk)} for key, user in users.items()},
            'class_id': str(classroom.pk), 'module_id': str(module.pk), 'quest_id': str(quest.pk),
            'item_id': str(item.pk), 'step_id': str(step.pk), 'expired_access': expired,
        }
        result = subprocess.run(
            ['node', str(root / 'sinag_shared/scripts/test-rollout-http.cjs')],
            input=json.dumps(payload), capture_output=True, text=True, timeout=100, cwd=root,
        )
        # The bridge emits sanitized stage names only; never print its stdin or
        # an Axios error object, which can contain the ephemeral test tokens.
        self.assertEqual(result.returncode, 0, result.stdout[-2000:])
        summary = json.loads(result.stdout.strip().splitlines()[-1])
        self.assertEqual(summary['status'], 'passed', summary)
        self.assertEqual(Interaction.objects.filter(user=users['student']).count(), 1)
        self.assertFalse(Interaction.objects.filter(user=users['classmate']).exists())
        self.assertTrue(QuestProgress.objects.filter(student=users['student'], quest=quest, status='completed').exists())
        self.assertTrue(LessonItemProgress.objects.filter(student=users['student'], item=item).exists())
