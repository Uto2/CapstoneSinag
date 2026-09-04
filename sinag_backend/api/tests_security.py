from unittest.mock import patch
import re

from django.core import mail
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from rag_engine.utils import NoCurriculumContextError, retrieve_relevant_chunks
from sinag_core.models import Class, Enrollment, QuestLine, School, SinagUser, Skill


class StudentSelfRegistrationTests(APITestCase):
    def test_student_can_register_without_lrn(self):
        response = self.client.post(reverse('student-register'), {
            'first_name': 'Ana',
            'last_name': 'Reyes',
            'email': 'ana@example.com',
            'password': 'StrongStudent!123',
            'confirm_password': 'StrongStudent!123',
        }, format='json')

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        student = SinagUser.objects.get(email='ana@example.com')
        self.assertEqual(student.username, 'ana.reyes')
        self.assertEqual(student.role, SinagUser.ROLE_STUDENT)
        self.assertIsNone(student.student_id_number)
        self.assertIsNone(student.school)
        self.assertFalse(student.is_first_login)
        self.assertEqual(student.account_status, SinagUser.STATUS_ACTIVE)
        self.assertTrue(student.check_password('StrongStudent!123'))

        login = self.client.post(reverse('token_obtain_pair'), {
            'username': 'ANA@example.com',
            'password': 'StrongStudent!123',
        }, format='json')
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.assertIn('access', login.data)

    def test_same_name_gets_a_unique_generated_username(self):
        SinagUser.objects.create_user(username='ana.reyes', password='StrongStudent!123')
        response = self.client.post(reverse('student-register'), {
            'first_name': 'Ana', 'last_name': 'Reyes', 'email': 'another@example.com',
            'password': 'StrongStudent!123', 'confirm_password': 'StrongStudent!123',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(SinagUser.objects.get(email='another@example.com').username, 'ana.reyes2')

    def test_duplicate_email_is_rejected_case_insensitively(self):
        SinagUser.objects.create_user(
            username='existing', email='existing@example.com', password='StrongStudent!123'
        )
        response = self.client.post(reverse('student-register'), {
            'first_name': 'Ana', 'last_name': 'Reyes',
            'email': 'EXISTING@example.com',
            'password': 'StrongStudent!123', 'confirm_password': 'StrongStudent!123',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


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

    def test_student_email_is_optional_and_school_is_not_client_selected(self):
        other_school = School.objects.create(name='Other School', school_code='OTH', region='VII')
        response = self.client.post(reverse('admin-create-user'), {
            'role': 'student', 'first_name': 'Juan', 'last_name': 'Santos',
            'id_number': '123456789012', 'school_id': str(other_school.id),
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
        Enrollment.objects.create(student=self.student, enrolled_class=self.classroom)
        Enrollment.objects.create(student=self.classmate, enrolled_class=self.classroom)
        Enrollment.objects.create(student=outsider, enrolled_class=other_class)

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
        QuestLine.objects.create(skill=grade_8, name='Visible Grade 8 Module')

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
