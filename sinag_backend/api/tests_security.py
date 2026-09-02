from unittest.mock import patch
import re

from django.core import mail
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from rag_engine.utils import NoCurriculumContextError, retrieve_relevant_chunks
from sinag_core.models import Class, Enrollment, School, SinagUser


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


class RagGuardTests(APITestCase):
    @patch('rag_engine.utils.get_embedding', return_value=[1.0, 0.0])
    def test_generation_context_is_blocked_without_indexed_files(self, _mock_embedding):
        with self.assertRaises(NoCurriculumContextError):
            retrieve_relevant_chunks('quadratic equations')
