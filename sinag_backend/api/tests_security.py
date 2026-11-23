from unittest.mock import patch
import re
from datetime import timedelta

from django.core import mail
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from rag_engine.utils import NoCurriculumContextError, retrieve_relevant_chunks
from api.serializers import SinagTokenObtainPairSerializer
from sinag_core.models import Class, Enrollment, PasswordResetOTP, QuestLine, RememberedDevice, School, SinagUser, Skill


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class RoleAwarePasswordResetTests(APITestCase):
    def setUp(self):
        self.teacher = SinagUser.objects.create_user(username='teacher-reset', email='teacher@example.com', role='teacher')
        self.student = SinagUser.objects.create_user(username='student-reset', email='student@example.com', role='student')
        self.admin = SinagUser.objects.create_user(username='admin-reset', email='admin@example.com', role='admin')

    def test_mobile_code_is_verified_before_password_entry(self):
        response = self.client.post(reverse('request_password_reset'), {'email': self.student.email, 'role': 'mobile'}, format='json')
        self.assertEqual(response.status_code, 200)
        code = re.search(r'\b\d{6}\b', mail.outbox[0].body).group()
        payload = {'email': self.student.email, 'role': 'mobile', 'otp': '000000'}
        self.assertEqual(self.client.post(reverse('verify_password_reset_code'), payload, format='json').status_code, 400)
        payload['otp'] = code
        self.assertEqual(self.client.post(reverse('verify_password_reset_code'), payload, format='json').status_code, 200)
        record = PasswordResetOTP.objects.get(user=self.student)
        self.assertFalse(record.is_used)
        self.assertEqual(record.failed_attempts, 1)
        record.expires_at = timezone.now() - timedelta(seconds=1)
        record.save(update_fields=['expires_at'])
        self.assertEqual(self.client.post(reverse('verify_password_reset_code'), payload, format='json').status_code, 400)

    def test_unknown_email_does_not_create_or_send_otp(self):
        response = self.client.post(reverse('request_password_reset'), {'email': 'missing@example.com', 'role': 'teacher'}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('not registered', response.data['error'])
        self.assertFalse(PasswordResetOTP.objects.exists())
        self.assertEqual(len(mail.outbox), 0)

    def test_wrong_portal_role_does_not_create_or_send_otp(self):
        response = self.client.post(reverse('request_password_reset'), {'email': self.teacher.email, 'role': 'student'}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(PasswordResetOTP.objects.exists())
        self.assertEqual(len(mail.outbox), 0)

    def test_registered_role_receives_otp(self):
        response = self.client.post(reverse('request_password_reset'), {'email': self.student.email.upper(), 'role': 'student'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(PasswordResetOTP.objects.filter(user=self.student).exists())
        self.assertEqual(len(mail.outbox), 1)
        message = mail.outbox[0]
        self.assertEqual(message.subject, 'Reset your SINAG password')
        self.assertEqual(len(message.alternatives), 1)
        html = message.alternatives[0][0]
        self.assertEqual(message.alternatives[0][1], 'text/html')
        code = re.search(r'\b\d{6}\b', message.body).group()
        self.assertIn(code, html)
        self.assertIn('15 minutes', message.body)
        self.assertIn('15 minutes', html)

    def test_admin_can_request_reset_code(self):
        response = self.client.post(reverse('request_password_reset'), {'email': self.admin.email, 'role': 'admin'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertTrue(PasswordResetOTP.objects.filter(user=self.admin).exists())


@override_settings(TURNSTILE_ENABLED=False)
class RememberedLoginTests(APITestCase):
    def test_remembered_device_has_no_inactivity_expiry_and_logout_revokes_it(self):
        accounts = (
            ('student', False),
            ('admin', False),
            ('teacher', False),
            ('admin', True),
        )
        for index, (role, is_superuser) in enumerate(accounts):
            with self.subTest(role=role, is_superuser=is_superuser):
                user = SinagUser.objects.create_user(
                    username=f'remember-{index}', password='RememberPass!123', role=role, is_superuser=is_superuser,
                )
                login = self.client.post(reverse('token_obtain_pair'), {
                    'username': user.username, 'password': 'RememberPass!123',
                }, format='json')
                self.assertEqual(login.status_code, 200)
                credential = login.data['refresh']
                self.assertNotIn('.', credential)
                RememberedDevice.objects.filter(user=user).update(created_at=timezone.now() - timedelta(days=36500))
                self.assertEqual(self.client.post(reverse('token_refresh'), {'refresh': credential}, format='json').status_code, 200)
                self.assertEqual(self.client.post(reverse('token_blacklist'), {'refresh': credential}, format='json').status_code, 200)
                self.assertEqual(self.client.post(reverse('token_refresh'), {'refresh': credential}, format='json').status_code, 401)

    def test_password_change_invalidates_remembered_device(self):
        user = SinagUser.objects.create_user(username='remember-password', password='OldPass!123', role='student')
        login = self.client.post(reverse('token_obtain_pair'), {
            'username': user.username, 'password': 'OldPass!123',
        }, format='json')
        user.set_password('NewPass!456')
        user.save(update_fields=['password'])
        self.assertEqual(self.client.post(reverse('token_refresh'), {'refresh': login.data['refresh']}, format='json').status_code, 401)
        self.assertFalse(RememberedDevice.objects.filter(user=user).exists())

    def test_previous_jwt_refresh_requires_new_login(self):
        user = SinagUser.objects.create_user(username='remember-upgrade', role='student')
        old_refresh = str(SinagTokenObtainPairSerializer.get_token(user))
        self.assertEqual(self.client.post(reverse('token_refresh'), {'refresh': old_refresh}, format='json').status_code, 401)


class StudentSelfRegistrationTests(APITestCase):
    def test_public_registration_is_disabled(self):
        response = self.client.post(reverse('student-register'), {
            'first_name': 'Ana', 'last_name': 'Reyes', 'email': 'ana@example.com',
            'password': 'StrongStudent!123', 'confirm_password': 'StrongStudent!123',
        }, format='json')
        self.assertEqual(response.status_code, 403)
        self.assertFalse(SinagUser.objects.filter(email='ana@example.com').exists())


class AdminUserSecurityTests(APITestCase):
    def setUp(self):
        self.school = School.objects.create(name='Test School', school_code='TST', region='VII')
        self.admin = SinagUser.objects.create_superuser(
            username='admin_test', password='StrongAdmin!123', school=self.school,
            role='admin', account_status=SinagUser.STATUS_ACTIVE,
        )
        self.user = SinagUser.objects.create_user(
            username='student_test', password='OldStrong!123', role='student', school=self.school
        )
        self.client.force_authenticate(self.admin)

    def test_archive_preserves_user(self):
        response = self.client.patch(
            reverse('admin-user-status', args=[self.user.id]), {'status': 'archived'}, format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_active)
        self.assertEqual(self.user.account_status, SinagUser.STATUS_ARCHIVED)

    def test_admin_can_replace_but_never_read_password(self):
        detail = self.client.get(reverse('admin-user-detail-update', args=[self.user.id]))
        self.assertNotIn('password', detail.data)
        response = self.client.put(
            reverse('admin-user-detail-update', args=[self.user.id]),
            {'new_password': 'NewStrong!456'}, format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('NewStrong!456'))
        self.assertNotEqual(self.user.password, 'NewStrong!456')
        self.assertTrue(self.user.is_first_login)
        self.assertEqual(self.user.account_status, SinagUser.STATUS_PENDING)

    @override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
    def test_teacher_credentials_are_generated_and_only_emailed(self):
        response = self.client.post(reverse('admin-create-user'), {
            'role': 'teacher', 'first_name': 'Maria', 'last_name': 'Dela Cruz',
            'email': 'maria@example.com',
        }, format='json')

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertRegex(response.data['username'], r'^edu-\d{6}$')
        self.assertNotIn('password', response.data)
        teacher = SinagUser.objects.get(username=response.data['username'])
        self.assertEqual(teacher.school, self.school)
        self.assertEqual(teacher.account_created_by, self.admin)
        self.assertEqual(teacher.teacher_id_number, teacher.username.removeprefix('edu-'))
        self.assertEqual(teacher.account_status, SinagUser.STATUS_PENDING)
        self.assertEqual(len(mail.outbox), 1)
        temporary_password = re.search(r'Temporary password: (\S+)', mail.outbox[0].body).group(1)
        self.assertRegex(temporary_password, r'^delacruz-\d{4}$')
        self.assertTrue(teacher.check_password(temporary_password))
        self.assertNotEqual(teacher.password, temporary_password)

    def test_student_school_is_not_client_selected(self):
        other_school = School.objects.create(name='Other School', school_code='OTH', region='VII')
        response = self.client.post(reverse('admin-create-user'), {
            'role': 'student', 'first_name': 'Juan', 'last_name': 'Santos',
            'id_number': '123456789012', 'school_id': str(other_school.id), 'email': 'juan@example.com',
        }, format='json')

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        student = SinagUser.objects.get(username=response.data['username'])
        self.assertEqual(student.school, self.school)
        self.assertFalse(response.data['credentials_delivered'])
        self.assertNotIn('password', response.data)

    def test_admin_cannot_access_another_schools_user(self):
        other_school = School.objects.create(name='Other School', school_code='OTH', region='VII')
        outsider = SinagUser.objects.create_user(
            username='outsider', password='Strong!123', role='student', school=other_school,
        )
        detail = self.client.get(reverse('admin-user-detail-update', args=[outsider.id]))
        self.assertEqual(detail.status_code, status.HTTP_404_NOT_FOUND)
        listed_ids = {row['id'] for row in self.client.get(reverse('admin-users-list')).data}
        self.assertNotIn(str(outsider.id), listed_ids)


class TeacherClassScopeTests(APITestCase):
    def setUp(self):
        school = School.objects.create(name='Test School', school_code='CLS', region='VII')
        self.teacher = SinagUser.objects.create_user(
            username='teacher_test', password='StrongTeacher!123', role='teacher', school=school
        )
        self.student = SinagUser.objects.create_user(
            username='student_test', password='StrongStudent!123', role='student', school=school
        )

    def test_only_teacher_can_create_class(self):
        self.client.force_authenticate(self.student)
        denied = self.client.post(reverse('classes-list'), {'name': 'Blocked', 'grade_level': 8})
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)
        self.client.force_authenticate(self.teacher)
        allowed = self.client.post(reverse('classes-list'), {'name': 'Math 8', 'grade_level': 8})
        self.assertEqual(allowed.status_code, status.HTTP_201_CREATED)


class ClassLeaderboardTests(APITestCase):
    def setUp(self):
        school = School.objects.create(name='Ranking School', school_code='RNK', region='VII')
        teacher = SinagUser.objects.create_user(
            username='rank_teacher', password='StrongTeacher!123', role='teacher', school=school
        )
        self.classroom = Class.objects.create(
            teacher=teacher, name='Math 8', invite_code='RANK01', grade_level=8
        )
        self.student = SinagUser.objects.create_user(
            username='rank_student', password='StrongStudent!123', role='student',
            school=school, first_name='Current', last_name='Student', current_xp=300,
        )
        self.classmate = SinagUser.objects.create_user(
            username='real_classmate', password='StrongStudent!123', role='student',
            school=school, first_name='Real', last_name='Classmate', current_xp=500,
        )
        outsider = SinagUser.objects.create_user(
            username='global_outsider', password='StrongStudent!123', role='student',
            school=school, current_xp=99999,
        )
        other_class = Class.objects.create(
            teacher=teacher, name='Math 9', invite_code='RANK02', grade_level=9
        )
        same_grade_class = Class.objects.create(
            teacher=teacher, name='Math 8 B', invite_code='RANK03', grade_level=8
        )
        self.same_grade_student = SinagUser.objects.create_user(
            username='same_grade_outsider', password='StrongStudent!123', role='student',
            school=school, current_xp=700,
        )
        Enrollment.objects.create(student=self.student, enrolled_class=self.classroom)
        Enrollment.objects.create(student=self.classmate, enrolled_class=self.classroom)
        Enrollment.objects.create(student=outsider, enrolled_class=other_class)
        Enrollment.objects.create(student=self.same_grade_student, enrolled_class=same_grade_class)
        other_school = School.objects.create(name='Other School', school_code='OUT', region='VII')
        self.other_school_student = SinagUser.objects.create_user(
            username='other_school_student', password='StrongStudent!123', role='student',
            school=other_school, current_xp=100000,
        )

    def test_rankings_only_include_real_students_from_the_same_class(self):
        self.client.force_authenticate(self.student)
        response = self.client.get(reverse('class-leaderboard'))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['class_name'], 'Math 8')
        self.assertEqual([row['username'] for row in response.data['rankings']], [
            'real_classmate', 'rank_student'
        ])
        self.assertEqual([row['rank'] for row in response.data['rankings']], [1, 2])
        self.assertTrue(response.data['rankings'][1]['is_me'])

    def test_school_scope_includes_only_students_from_the_same_school_and_grade(self):
        self.client.force_authenticate(self.student)
        response = self.client.get(reverse('class-leaderboard'), {'scope': 'school'})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['scope'], 'school')
        self.assertEqual(response.data['school_name'], 'Ranking School')
        self.assertEqual(response.data['grade_level'], 8)
        self.assertEqual([row['username'] for row in response.data['rankings']], [
            'same_grade_outsider', 'real_classmate', 'rank_student'
        ])
        self.assertNotIn('global_outsider', [row['username'] for row in response.data['rankings']])
        self.assertNotIn('other_school_student', [row['username'] for row in response.data['rankings']])


class ClassModuleLibraryTests(APITestCase):
    def test_student_only_receives_modules_for_their_class_grade(self):
        school = School.objects.create(name='Module School', school_code='MOD', region='VII')
        teacher = SinagUser.objects.create_user(
            username='module_teacher', password='StrongTeacher!123', role='teacher', school=school
        )
        classroom = Class.objects.create(
            teacher=teacher, name='Grade 8 Math', invite_code='MOD008', grade_level=8
        )
        student = SinagUser.objects.create_user(
            username='module_student', password='StrongStudent!123', role='student', school=school
        )
        Enrollment.objects.create(student=student, enrolled_class=classroom)
        grade_7 = Skill.objects.create(name='Grade 7 Skill', term_number=1, grade_level=7)
        grade_8 = Skill.objects.create(name='Grade 8 Skill', term_number=1, grade_level=8)
        QuestLine.objects.create(skill=grade_7, name='Hidden Grade 7 Module')
        QuestLine.objects.create(skill=grade_8, name='Visible Grade 8 Module', assigned_class=classroom)

        self.client.force_authenticate(student)
        response = self.client.get(reverse('class-modules'))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['grade_level'], 8)
        self.assertEqual([module['name'] for module in response.data['modules']], ['Visible Grade 8 Module'])


class RagGuardTests(APITestCase):
    @patch('rag_engine.utils.get_embedding', return_value=[1.0, 0.0])
    def test_generation_context_is_blocked_without_indexed_files(self, _mock_embedding):
        with self.assertRaises(NoCurriculumContextError):
            retrieve_relevant_chunks('quadratic equations')
