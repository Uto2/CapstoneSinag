from datetime import timedelta
from uuid import uuid4
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import (QuestAttempt, TopicSession, QuestLine, Problem, ScaffoldedStep,
    QuestAssignment, UserMastery, LessonItem, LessonTemplate, LessonReviewQueue)
from . import tests_phase0


class TopicSessionTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def session(self):
        response = self.client.post(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(response.status_code, 200, response.data)
        return response.data['session_id']

    def next(self, session):
        response = self.client.post(f'/api/v1/topic-sessions/{session}/', {'action': 'next'})
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def answer(self, run, step=None):
        response = self.client.post('/api/v1/bkt/interaction/', {
            'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(),
            'step_id': str((step or self.step).pk), 'answer': '2',
            'completion_item_id': run.get('completion_item_id'), 'attempt_id': run['attempt_id'],
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        return response

    def test_untimed_answer_and_session_review(self):
        session = self.session(); run = self.next(session)
        QuestAttempt.objects.filter(pk=run['attempt_id']).update(expires_at=timezone.now()-timedelta(days=1))
        self.answer(run)
        url = f'/api/v1/topic-sessions/{session}/'
        self.assertEqual(self.client.get(url).data['review'], [])
        self.client.post(url, {'action': 'finish'})
        report = self.client.get(url).data
        self.assertTrue(report['ended']); self.assertEqual(report['answered'], 1)
        self.assertEqual(report['correct'], 1); self.assertEqual(len(report['review']), 1)
        self.assertFalse(report['mastered'])

    def test_finish_rejected_until_all_questions_answered(self):
        ScaffoldedStep.objects.create(problem=self.problem, skill=self.skill, step_order=2, expected_regex='2')
        session = self.session(); run = self.next(session); self.answer(run)
        response = self.client.post(f'/api/v1/topic-sessions/{session}/', {'action': 'finish'})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['code'], 'questions_remaining')
        self.assertIsNone(QuestAttempt.objects.get(pk=run['attempt_id']).completed_at)
        second = self.session()
        self.assertEqual(session, second)
        self.assertEqual(self.next(second)['attempt_id'], run['attempt_id'])
        self.assertEqual(self.client.get(f'/api/v1/topic-sessions/{second}/').data['answered'], 1)

    def test_next_approved_content_continues_same_session(self):
        session = self.session(); run = self.next(session); self.answer(run)
        quest = QuestLine.objects.create(skill=self.skill, name='Next addition', created_by=self.teacher)
        problem = Problem.objects.create(quest=quest, text='0 + 2')
        ScaffoldedStep.objects.create(problem=problem, skill=self.skill, step_order=1, expected_regex='2')
        QuestAssignment.objects.create(quest=quest, class_ref=self.classroom, target_student=self.student)
        next_run = self.next(session)
        self.assertEqual(next_run['status'], 'ready')
        self.assertEqual(next_run['quest_id'], str(quest.pk))
        self.assertEqual(TopicSession.objects.get(pk=session).attempts.count(), 2)

    def test_continue_skips_same_questions_under_a_different_quest(self):
        session = self.session(); run = self.next(session); self.answer(run)
        fresh = QuestLine.objects.create(skill=self.skill, name='Fresh set', created_by=self.teacher)
        problem = Problem.objects.create(quest=fresh, text='2 + 0')
        ScaffoldedStep.objects.create(problem=problem, skill=self.skill, step_order=1, expected_regex='2')
        QuestAssignment.objects.create(quest=fresh, class_ref=self.classroom, target_student=self.student)
        duplicate = QuestLine.objects.create(skill=self.skill, name='Duplicate set', created_by=self.teacher)
        problem = Problem.objects.create(quest=duplicate, text=self.problem.text)
        ScaffoldedStep.objects.create(problem=problem, skill=self.skill, step_order=1, expected_regex='2')
        QuestAssignment.objects.create(quest=duplicate, class_ref=self.classroom, target_student=self.student)

        next_run = self.next(session)

        self.assertEqual(next_run['status'], 'ready')
        self.assertEqual(next_run['quest_id'], str(fresh.pk))

    def test_continue_waits_instead_of_repeating_completed_questions(self):
        session = self.session(); run = self.next(session); self.answer(run)
        duplicate = QuestLine.objects.create(skill=self.skill, name='Duplicate set', created_by=self.teacher)
        problem = Problem.objects.create(quest=duplicate, text=self.problem.text)
        ScaffoldedStep.objects.create(problem=problem, skill=self.skill, step_order=1, expected_regex='2')
        QuestAssignment.objects.create(quest=duplicate, class_ref=self.classroom, target_student=self.student)

        response = self.next(session)

        self.assertEqual(response['status'], 'ended')
        self.assertEqual(TopicSession.objects.get(pk=session).end_reason, 'awaiting_teacher')

    def test_no_content_ends_with_teacher_wait_and_does_not_generate_in_request(self):
        session = self.session(); self.answer(self.next(session))
        self.assertEqual(self.next(session)['status'], 'ended')
        self.assertEqual(TopicSession.objects.get(pk=session).end_reason, 'awaiting_teacher')

    def test_mastery_ends_session_and_other_student_cannot_read(self):
        session = self.session()
        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=.99)
        self.assertEqual(self.next(session)['status'], 'ended')
        self.assertEqual(TopicSession.objects.get(pk=session).end_reason, 'mastered')
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.client.get(f'/api/v1/topic-sessions/{session}/').status_code, 404)

    def test_calculator_available_and_polls_hidden(self):
        session = self.session(); run = self.next(session)
        response = self.client.get(f'/api/v1/quests/{self.quest.pk}/workspace-policy/', {'attempt_id': run['attempt_id']})
        self.assertTrue(response.data['calculator_enabled'])
        response = self.client.get(f'/api/v1/modules/{self.module.pk}/')
        self.assertNotIn('poll', [item['type'] for item in response.data['items']])

    def test_unapproved_generated_quest_not_selected(self):
        self.activity.status = 'draft'; self.activity.save()
        quest = QuestLine.objects.create(skill=self.skill, name='Draft', created_by=self.teacher)
        problem = Problem.objects.create(quest=quest, text='3 + 2')
        ScaffoldedStep.objects.create(problem=problem, skill=self.skill, step_order=1, expected_regex='5')
        template = LessonTemplate.objects.create(skill=self.skill, created_by=self.teacher,
            target_class=self.classroom, published_quest=quest, content_payload={})
        LessonReviewQueue.objects.create(template=template, skill=self.skill, status='pending')
        QuestAssignment.objects.create(quest=quest, class_ref=self.classroom)
        response = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(response.data['status'], 'awaiting_teacher')
        self.assertNotIn('quest_id', response.data)

    def test_topic_entry_exposes_exact_next_quiz_metadata(self):
        response = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['status'], 'start')
        self.assertEqual(response.data['quest_id'], str(self.quest.pk))
        self.assertEqual(response.data['quest_name'], self.quest.name)
        self.assertEqual(response.data['completion_item_id'], str(self.activity.pk))
        self.assertEqual(response.data['delivery_mode'], self.quest.delivery_mode)

        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=.99)
        mastered_response = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(mastered_response.data['status'], 'mastered')
        self.assertNotIn('quest_id', mastered_response.data)
