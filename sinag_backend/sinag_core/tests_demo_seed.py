from django.core.management import call_command
from django.test import TestCase

from sinag_core.models import Class, Enrollment, School, SinagUser


class DemoAccountSeedTests(TestCase):
    def test_seed_creates_usable_accounts_and_can_run_again(self):
        call_command('seed_demo_accounts', verbosity=0)
        school = School.objects.get(school_code='DEMOAUTH')
        app_admin = SinagUser.objects.get(username='appadmin')
        school_admin = SinagUser.objects.get(username='demo_schooladmin')
        teacher = SinagUser.objects.get(username='edu-990001')
        student = SinagUser.objects.get(username='LRN-999999998795')

        self.assertTrue(app_admin.is_superuser)
        self.assertIsNone(app_admin.school)
        self.assertEqual(school_admin.school, school)
        self.assertEqual(teacher.role, 'teacher')
        self.assertEqual(student.role, 'student')
        self.assertTrue(all(user.has_usable_password() for user in (app_admin, school_admin, teacher, student)))
        classroom = Class.objects.get(invite_code='7LXUWO')
        self.assertEqual(classroom.teacher, teacher)
        self.assertTrue(Enrollment.objects.filter(enrolled_class=classroom, student=student).exists())

        passwords = {user.username: user.password for user in (app_admin, school_admin, teacher, student)}
        call_command('seed_demo_accounts', verbosity=0)
        self.assertEqual(SinagUser.objects.filter(username__in=passwords).count(), 4)
        self.assertEqual(Enrollment.objects.filter(enrolled_class=classroom, student=student).count(), 1)
        for username, password_hash in passwords.items():
            self.assertEqual(SinagUser.objects.get(username=username).password, password_hash)
