from django.utils import timezone
from uuid import uuid4
from unittest.mock import patch
from rest_framework.test import APITestCase
from sinag_core.models import LessonTemplate, LessonReviewQueue, QuestLine, Problem, ScaffoldedStep
from . import tests_phase0


class AIReviewPublicationTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def draft(self, status='pending', payload=None):
        template = LessonTemplate.objects.create(created_by=self.teacher, target_class=self.classroom,
            skill=self.skill, tier='low_confidence', content_payload=payload or {
                'quest_name': 'Reviewed addition', 'problem_text': '2 + 3 = ?',
                'steps': [{'instruction': 'Add', 'answer_plain': '5', 'regex': 'stale', 'step_type': 'text_input'}],
            })
        queue = LessonReviewQueue.objects.create(template=template, skill=self.skill, tier='low_confidence', status=status)
        self.client.force_authenticate(self.teacher)
        return queue

    def approve(self, queue):
        return self.client.post(f'/api/v1/teacher/review-queue/{queue.pk}/approve/')

    def test_approve_creates_usable_owned_homework_and_retry_does_not_duplicate(self):
        queue = self.draft()
        response = self.approve(queue)
        self.assertEqual(response.status_code, 200)
        quest = QuestLine.objects.get(pk=response.data['quest_id'])
        self.assertEqual(quest.created_by, self.teacher)
        self.assertEqual(quest.problems.count(), 1)
        step = ScaffoldedStep.objects.get(problem__quest=quest)
        self.assertEqual(step.expected_regex, '5')
        self.assertEqual(self.approve(queue).data['quest_id'], str(quest.pk))
        self.assertEqual(quest.problems.count(), 1)
        available = self.client.get(f'/api/v1/classes/{self.classroom.pk}/educational-quests/').data['available']
        self.assertIn(str(quest.pk), [q['id'] for q in available])
        self.assertEqual(self.client.get('/api/v1/teacher/review-queue/').data, [])
        history = self.client.get('/api/v1/teacher/review-queue/', {'status': 'approved'}).data
        self.assertEqual(history[0]['template']['published_quest'], quest.pk)
        self.assertEqual(self.client.post(f'/api/v1/classes/{self.classroom.pk}/assign-quest/', {'quest_id': str(quest.pk)}, format='json').status_code, 201)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(f'/api/v1/quests/{quest.pk}/').status_code, 200)
        run = self.client.post(f'/api/v1/quests/{quest.pk}/start/', {}, format='json').data['attempt_id']
        submission = self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'attempt_id': run, 'step_id': str(step.pk), 'answer': '5'}, format='json')
        self.assertTrue(submission.data['is_correct']); self.assertTrue(submission.data['completion']['quest_complete'])

    def test_rejected_draft_is_retained_in_history_and_not_published(self):
        queue = self.draft()
        self.assertEqual(self.client.post(f'/api/v1/teacher/review-queue/{queue.pk}/reject/').status_code, 200)
        self.assertEqual(self.client.get('/api/v1/teacher/review-queue/').data, [])
        history = self.client.get('/api/v1/teacher/review-queue/', {'status': 'rejected'}).data
        self.assertEqual(str(history[0]['id']), str(queue.pk))
        self.assertIsNone(history[0]['template']['published_quest'])
        self.assertEqual(self.approve(queue).status_code, 400)
        self.assertFalse(QuestLine.objects.filter(created_by=self.teacher).exists())

    def test_invalid_content_stays_pending_without_live_content(self):
        for step in [{}, {'regex': '.*'}, {'regex': '['}, {'answer_plain': 'yes', 'step_type': 'multiple_choice', 'options': ['no']}]:
            queue = self.draft(payload={'quest_name': 'Invalid', 'problem_text': 'Question', 'steps': [step]})
            self.assertEqual(self.approve(queue).status_code, 400)
            queue.refresh_from_db(); self.assertEqual(queue.status, 'pending')
        self.assertFalse(QuestLine.objects.filter(created_by=self.teacher).exists())

    def test_failed_publication_rolls_back_status_template_and_content(self):
        queue = self.draft()
        with patch('verification_engine.publication.ScaffoldedStep.objects.bulk_create', side_effect=RuntimeError('failed publication')):
            with self.assertRaises(RuntimeError):
                self.approve(queue)
        queue.refresh_from_db(); queue.template.refresh_from_db()
        self.assertEqual(queue.status, 'pending'); self.assertIsNone(queue.template.published_quest_id)
        self.assertFalse(QuestLine.objects.filter(created_by=self.teacher).exists())

    def test_both_review_apis_share_the_same_publication(self):
        queue = self.draft()
        response = self.client.post(f'/api/v1/verification/review/{queue.pk}/', {'status': 'approved'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.approve(queue).data['quest_id'], response.data['quest_id'])
        self.assertEqual(QuestLine.objects.filter(created_by=self.teacher).count(), 1)

    def test_duplicate_queue_entry_for_same_template_reuses_publication(self):
        queue = self.draft()
        quest_id = self.approve(queue).data['quest_id']
        duplicate = LessonReviewQueue.objects.create(template=queue.template, skill=self.skill, tier='low_confidence')
        self.assertEqual(self.approve(duplicate).data['quest_id'], quest_id)
        self.assertEqual(QuestLine.objects.filter(created_by=self.teacher).count(), 1)

    def test_old_approved_draft_can_be_published_explicitly(self):
        queue = self.draft(status='approved')
        response = self.approve(queue)
        self.assertEqual(response.status_code, 200)
        queue.template.refresh_from_db(); self.assertIsNotNone(queue.template.published_quest_id)

    def test_edited_answer_replaces_stale_regex_and_published_draft_is_immutable(self):
        queue = self.draft()
        payload = queue.template.content_payload
        payload['steps'][0]['answer_plain'] = '7'
        response = self.client.patch(f'/api/v1/teacher/review-queue/{queue.pk}/update-content/', {'content_payload': payload}, format='json')
        self.assertEqual(response.status_code, 200)
        quest_id = self.approve(queue).data['quest_id']
        self.assertEqual(ScaffoldedStep.objects.get(problem__quest_id=quest_id).expected_regex, '7')
        self.assertEqual(self.client.patch(f'/api/v1/teacher/review-queue/{queue.pk}/update-content/', {'content_payload': payload}, format='json').status_code, 400)

    def test_ownerless_private_quiz_does_not_become_shared_library_content(self):
        queue = self.draft()
        quest_id = self.approve(queue).data['quest_id']
        QuestLine.objects.filter(pk=quest_id).update(created_by=None)
        self.client.force_authenticate(self.other_teacher)
        available = self.client.get(f'/api/v1/classes/{self.other_class.pk}/educational-quests/').data['available']
        self.assertNotIn(quest_id, [q['id'] for q in available])
        self.assertEqual(self.client.post(f'/api/v1/classes/{self.other_class.pk}/assign-quest/', {'quest_id': quest_id}, format='json').status_code, 403)

    def test_private_quiz_and_history_are_not_available_to_another_teacher_or_school(self):
        queue = self.draft()
        quest_id = self.approve(queue).data['quest_id']
        self.client.force_authenticate(self.other_teacher)
        self.assertEqual(self.approve(queue).status_code, 404)
        self.assertEqual(self.client.get('/api/v1/teacher/review-queue/', {'status': 'all'}).data, [])
        available = self.client.get(f'/api/v1/classes/{self.other_class.pk}/educational-quests/').data['available']
        self.assertNotIn(quest_id, [q['id'] for q in available])
        self.assertEqual(self.client.post(f'/api/v1/classes/{self.other_class.pk}/assign-quest/', {'quest_id': quest_id}, format='json').status_code, 403)
        self.admin.school = self.other_school; self.admin.save()
        self.client.force_authenticate(self.admin)
        question = Problem.objects.get(quest_id=quest_id)
        self.assertEqual(self.client.get(f'/api/v1/admin/problems/{question.pk}/').status_code, 404)

    @patch('rag_engine.views.generate_quiz_item')
    def test_generation_remembers_class_and_rejects_foreign_class_before_ai(self, generate):
        generate.return_value = {'quest_name': 'Generated', 'problem_text': '1+1', 'steps': [{'answer_plain': '2'}]}
        self.client.force_authenticate(self.teacher)
        response = self.client.post('/api/v1/rag/generate-quiz/', {'skill_id': str(self.skill.pk), 'class_id': str(self.classroom.pk)}, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(LessonReviewQueue.objects.get(pk=response.data['queue_id']).template.target_class, self.classroom)
        generate.reset_mock()
        self.assertEqual(self.client.post('/api/v1/rag/generate-quiz/', {'skill_id': str(self.skill.pk), 'class_id': str(self.other_class.pk)}, format='json').status_code, 404)
        generate.assert_not_called()
