from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from sinag_core.models import Class, Enrollment, School, SinagUser


class TeacherRosterTests(APITestCase):
    def setUp(self):
        self.school = School.objects.create(name='Test School', school_code='TST', region='VII')
        self.teacher = SinagUser.objects.create_user(
            username='roster_teacher', password='test-password', role='teacher', school=self.school
        )
        self.other_teacher = SinagUser.objects.create_user(
            username='other_teacher', password='test-password', role='teacher', school=self.school
        )
        self.student = SinagUser.objects.create_user(
            username='roster_student', password='test-password', role='student', school=self.school
        )
        self.client.force_authenticate(self.teacher)

    def test_teacher_can_create_and_manage_own_roster(self):
        response = self.client.post(reverse('classes-list'), {'name': 'Math 8', 'grade_level': 8})
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        classroom_id = response.data['id']
        original_code = response.data['invite_code']

        eligible = self.client.get(reverse('classes-eligible-students', args=[classroom_id]))
        self.assertEqual(eligible.status_code, status.HTTP_200_OK)
        self.assertEqual(eligible.data[0]['id'], str(self.student.id))

        enrolled = self.client.post(
            reverse('classes-enroll', args=[classroom_id]), {'student_ids': [str(self.student.id)]}, format='json'
        )
        self.assertEqual(enrolled.status_code, status.HTTP_201_CREATED)
        self.assertTrue(Enrollment.objects.filter(enrolled_class_id=classroom_id, student=self.student).exists())

        roster = self.client.get(reverse('classes-roster', args=[classroom_id]))
        self.assertEqual(roster.status_code, status.HTTP_200_OK)
        self.assertEqual(roster.data[0]['student']['username'], self.student.username)

        regenerated = self.client.post(reverse('classes-regenerate-invite-code', args=[classroom_id]))
        self.assertEqual(regenerated.status_code, status.HTTP_200_OK)
        self.assertNotEqual(regenerated.data['invite_code'], original_code)

        removed = self.client.delete(reverse('classes-remove-student', args=[classroom_id, self.student.id]))
        self.assertEqual(removed.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Enrollment.objects.filter(enrolled_class_id=classroom_id, student=self.student).exists())

    def test_teacher_cannot_manage_another_teachers_class(self):
        classroom = Class.objects.create(
            teacher=self.other_teacher, name='Private Class', grade_level=8, invite_code='PRIVATE1'
        )
        response = self.client.get(reverse('classes-roster', args=[classroom.id]))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
