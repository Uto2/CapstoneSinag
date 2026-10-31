from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APITestCase
from sinag_core.models import LessonModule, LessonItem, UserMastery, Enrollment
from . import tests_phase0


class RecommendationTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp
    url = '/api/v1/classes/my-recommendations/'

    def test_fresh_activity_and_existing_attempt(self):
        result = self.client.get(self.url)
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual(result.data['primary']['action'], 'take_fresh_assessment')
        self.assertEqual(result.data['primary']['module_id'], str(self.module.pk))
        self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(self.client.get(self.url).data['primary']['action'], 'continue_assessment')

    def test_denied_roles_enrollment_and_release(self):
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.client.get(self.url).status_code, 404)
        Enrollment.objects.create(student=self.outsider, enrolled_class=self.classroom)
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.client.force_authenticate(self.student)
        self.classroom.term1_locked = True; self.classroom.save()
        response = self.client.get(self.url)
        self.assertIsNone(response.data['primary'])
        self.assertTrue(all(row['module_id'] is None for row in response.data['skills']))

    def test_completion_and_mastery_do_not_grant_placement(self):
        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=.99)
        result = self.client.get(self.url).data
        self.assertFalse(result['placement_enabled'])
        self.assertFalse(result['evidence_enforcement_enabled'])

    def test_practice_is_not_advertised_as_independent_assessment(self):
        from sinag_core.models import QuestAssignment
        QuestAssignment.objects.update_or_create(quest=self.quest, class_ref=self.classroom, defaults={'mode': 'practice'})
        result = self.client.get(self.url)
        self.assertEqual(result.data['primary']['action'], 'practice_skill')

    def test_seen_activity_is_not_recommended_as_fresh(self):
        tests_phase0.PhaseZeroBoundaryTests.submit(self)
        self.assertEqual(self.client.get(self.url).data['primary']['action'], 'continue_module')

    def test_expired_exposed_run_is_not_called_fresh(self):
        from sinag_core.models import QuestAttempt
        from django.utils import timezone
        from datetime import timedelta
        self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)}, format='json')
        QuestAttempt.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.client.get(self.url).data['primary']['action'], 'continue_module')

    def test_query_count_is_bounded_as_modules_grow(self):
        with CaptureQueriesContext(connection) as small:
            self.assertEqual(self.client.get(self.url).status_code, 200)
        for number in range(29):
            module = LessonModule.objects.create(class_ref=self.classroom, skill=self.skill,
                title=f'Module {number}', is_published=True)
            LessonItem.objects.create(module=module, title='Read', type='note', status='published')
        with CaptureQueriesContext(connection) as large:
            self.assertEqual(self.client.get(self.url).status_code, 200)
        self.assertEqual(len(small), len(large))
        self.assertLessEqual(len(large), 15)

    def test_unreviewed_generated_item_not_recommended(self):
        self.activity.ai_generated = True; self.activity.save()
        self.note.ai_generated = True; self.note.save()
        self.poll.ai_generated = True; self.poll.save()
        self.assertIsNone(self.client.get(self.url).data['primary'])
