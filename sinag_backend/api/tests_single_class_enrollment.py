from importlib import import_module
from types import SimpleNamespace
from unittest.mock import Mock

from django.db import IntegrityError, transaction
from rest_framework.test import APITestCase, APIRequestFactory, force_authenticate
from sinag_core.models import School, SinagUser, Class, Enrollment


class SingleClassEnrollmentTests(APITestCase):
    def setUp(self):
        self.school = School.objects.create(name='School', school_code='123456')
        self.teacher = SinagUser.objects.create_user(username='teacher', role='teacher', school=self.school)
        self.admin = SinagUser.objects.create_user(username='admin', role='admin', school=self.school)
        self.student = SinagUser.objects.create_user(username='student', role='student', school=self.school)
        self.new_student = SinagUser.objects.create_user(username='new', role='student', school=self.school)
        self.first = Class.objects.create(name='First', teacher=self.teacher, grade_level=7, invite_code='FIRST1')
        self.second = Class.objects.create(name='Second', teacher=self.teacher, grade_level=7, invite_code='SECOND')
        Enrollment.objects.create(student=self.student, enrolled_class=self.first)

    def test_invite_rejects_second_class_and_same_class(self):
        self.client.force_authenticate(self.student)
        for classroom in (self.first, self.second):
            response = self.client.post('/api/v1/classes/join/', {'invite_code': classroom.invite_code})
            self.assertEqual(response.status_code, 400)
            self.assertIn('already enrolled', response.data['error'])
        self.assertEqual(Enrollment.objects.get(student=self.student).enrolled_class, self.first)

    def test_teacher_batch_is_atomic_and_eligible_excludes_all_enrolled(self):
        self.client.force_authenticate(self.teacher)
        response = self.client.get(f'/api/v1/classes/{self.second.pk}/eligible-students/')
        self.assertNotIn(str(self.student.pk), str(response.data))
        self.assertIn(str(self.new_student.pk), str(response.data))
        response = self.client.post(f'/api/v1/classes/{self.second.pk}/enroll/',
            {'student_ids': [str(self.new_student.pk), str(self.student.pk)]}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Enrollment.objects.filter(student=self.new_student).exists())

    def test_admin_batch_is_atomic(self):
        from admin_engine.views import EnrollStudentView
        request = APIRequestFactory().post('/admin-enroll/',
            {'class_id': str(self.second.pk), 'student_ids': [str(self.new_student.pk), str(self.student.pk)]}, format='json')
        force_authenticate(request, self.admin)
        response = EnrollStudentView.as_view()(request)
        self.assertEqual(response.status_code, 400)
        self.assertIn('already enrolled', response.data['error'])
        self.assertFalse(Enrollment.objects.filter(student=self.new_student).exists())

    def test_teacher_repeated_enrollment_is_idempotent(self):
        self.client.force_authenticate(self.teacher)
        response = self.client.post(f'/api/v1/classes/{self.first.pk}/enroll/',
            {'student_ids': [str(self.student.pk)]}, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['added'], 0)

    def test_unenrolled_student_can_join_and_removed_student_can_transfer(self):
        self.client.force_authenticate(self.new_student)
        self.assertEqual(self.client.post('/api/v1/classes/join/', {'invite_code': 'SECOND'}).status_code, 201)
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.delete(f'/api/v1/classes/{self.first.pk}/roster/{self.student.pk}/').status_code, 204)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.post('/api/v1/classes/join/', {'invite_code': 'SECOND'}).status_code, 201)

    def test_database_blocks_bulk_insert_and_update_bypass(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            Enrollment.objects.bulk_create([Enrollment(student=self.student, enrolled_class=self.second)])
        enrollment = Enrollment.objects.create(student=self.new_student, enrolled_class=self.second)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Enrollment.objects.filter(pk=enrollment.pk).update(student=self.student)

    def test_migration_stops_on_duplicates_without_deleting(self):
        model = Mock()
        model.objects.using.return_value.values.return_value.annotate.return_value.filter.return_value.values_list.return_value = [self.student.pk]
        apps = Mock()
        apps.get_model.return_value = model
        migration = import_module('sinag_core.migrations.0062_one_class_per_student')
        with self.assertRaisesRegex(RuntimeError, 'must be reviewed'):
            migration.check_existing_enrollments(apps, SimpleNamespace(connection=SimpleNamespace(alias='default')))
        model.objects.delete.assert_not_called()
