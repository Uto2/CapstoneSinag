from unittest.mock import patch
from uuid import uuid4
from django.utils import timezone
from rest_framework.test import APITestCase

from sinag_core.models import (
    AIDraftJob, Enrollment, LessonReviewQueue, QuestAssignment, QuestAttempt,
    ScaffoldedStep, UserMastery,
)
from . import tests_phase0, tests_adaptive_bkt
from .ai_jobs import process_one
from .mastery_followup import KIND, enqueue, status


def fresh_quiz():
    return {'quest_name': 'More addition', 'problems': [
        {'problem_text': f'{n} + 2 = ?', 'steps': [
            {'instruction': 'Add the numbers.', 'step_type': 'multiple_choice',
             'options': [str(n + 2), '0', '1', '2'], 'answer_plain': str(n + 2)}]}
        for n in range(3, 7)]}


class MasteryFollowupTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def finish(self):
        start = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(start.status_code, 200, start.data)
        event = {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(),
            'step_id': str(self.step.pk), 'answer': '2', 'completion_item_id': str(self.activity.pk),
            'attempt_id': start.data['attempt_id']}
        response = self.client.post('/api/v1/bkt/interaction/', event, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        return QuestAttempt.objects.get(pk=start.data['attempt_id']), response, event

    def draft(self):
        attempt, _, _ = self.finish()
        with patch('rag_engine.utils.generate_quiz_item', return_value=fresh_quiz()) as generate:
            self.assertTrue(process_one(kind=KIND))
        job = AIDraftJob.objects.get(source_attempt=attempt, kind=KIND)
        self.assertEqual(job.status, 'succeeded', job.last_error)
        self.assertIn('1+1', generate.call_args.kwargs['avoid_problems'])
        return attempt, LessonReviewQueue.objects.get(pk=job.payload['queue_id'])

    def approve(self, queue):
        self.client.force_authenticate(self.teacher)
        return self.client.post(f'/api/v1/teacher/review-queue/{queue.pk}/approve/')

    def test_perfect_score_below_mastery_enqueues_once_without_provider(self):
        with patch('rag_engine.utils.generate_quiz_item', side_effect=AssertionError('Provider during submission')):
            attempt, response, event = self.finish()
        self.assertTrue(response.data['is_correct'])
        self.assertFalse(response.data['is_mastered'])
        self.assertAlmostEqual(response.data['bkt_probability'], .6927, places=4)
        self.assertEqual(response.data['completion']['mastery_followup']['status'], 'queued')
        replay = self.client.post('/api/v1/bkt/interaction/', event, format='json')
        self.assertEqual(replay.data, response.data)
        enqueue(attempt)
        self.assertEqual(AIDraftJob.objects.filter(kind=KIND).count(), 1)

    def test_approval_targets_student_and_next_answer_carries_bkt_forward(self):
        attempt, queue = self.draft()
        self.assertIsNone(queue.template.published_quest_id)
        self.assertFalse(QuestAssignment.objects.filter(quest__created_by=self.teacher).exists())
        self.assertEqual(status(attempt)['status'], 'awaiting_teacher')
        before = UserMastery.objects.get(user=self.student, skill=self.skill).p_l
        approval = self.approve(queue)
        self.assertEqual(approval.status_code, 200, approval.data)
        quest_id = approval.data['quest_id']
        assignment = QuestAssignment.objects.get(quest_id=quest_id)
        self.assertEqual(assignment.target_student_id, self.student.pk)
        self.assertEqual(assignment.mode, 'assessment')
        self.assertEqual(self.approve(queue).status_code, 200)
        self.assertEqual(QuestAssignment.objects.filter(quest_id=quest_id).count(), 1)
        self.assertEqual(status(attempt)['status'], 'ready')
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).p_l, before)
        self.classroom.mastery_evidence_policy = 'reviewed-first-v3'
        self.classroom.save()
        self.client.force_authenticate(self.student)
        start = self.client.post(f'/api/v1/quests/{quest_id}/start/', {'assignment_id': str(assignment.pk)}, format='json')
        self.assertEqual(start.status_code, 200, start.data)
        step = ScaffoldedStep.objects.filter(problem__quest_id=quest_id).first()
        result = self.client.post('/api/v1/bkt/interaction/', {
            'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(),
            'attempt_id': start.data['attempt_id'], 'step_id': str(step.pk), 'answer': step.expected_display,
        }, format='json')
        self.assertEqual(result.status_code, 200, result.data)
        self.assertTrue(result.data['mastery_eligible'], result.data)
        self.assertGreater(result.data['bkt_probability'], before)
        assignment.is_active = False
        assignment.save()
        self.assertNotEqual(status(attempt)['status'], 'ready')

    def test_other_student_and_teacher_cannot_access_or_approve(self):
        _, queue = self.draft()
        self.client.force_authenticate(self.other_teacher)
        self.assertEqual(self.client.post(f'/api/v1/teacher/review-queue/{queue.pk}/approve/').status_code, 404)
        approval = self.approve(queue)
        Enrollment.objects.create(student=self.outsider, enrolled_class=self.classroom)
        self.client.force_authenticate(self.outsider)
        result = self.client.post(f'/api/v1/quests/{approval.data["quest_id"]}/start/', {}, format='json')
        self.assertIn(result.status_code, (403, 404))

    def test_mastered_and_practice_do_not_queue(self):
        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=.99)
        attempt, response, _ = self.finish()
        self.assertTrue(response.data['is_mastered'])
        self.assertFalse(AIDraftJob.objects.filter(kind=KIND).exists())
        UserMastery.objects.filter(user=self.student).update(p_l=.3, is_mastered=False)
        attempt.mode = 'practice'
        attempt.save()
        enqueue(attempt)
        self.assertFalse(AIDraftJob.objects.filter(kind=KIND).exists())

    def test_generation_failure_preserves_results_and_retries(self):
        attempt, _, _ = self.finish()
        before = UserMastery.objects.get(user=self.student).p_l
        with patch('rag_engine.utils.generate_quiz_item', side_effect=TimeoutError('private provider detail')):
            process_one(kind=KIND)
        job = AIDraftJob.objects.get(source_attempt=attempt)
        self.assertEqual(job.status, 'queued')
        self.assertEqual(job.attempts, 1)
        self.assertEqual(job.last_error, 'ProviderTimeoutError')
        self.assertFalse(LessonReviewQueue.objects.exists())
        attempt.refresh_from_db()
        self.assertEqual(attempt.state, 'finalized')
        self.assertEqual(UserMastery.objects.get(user=self.student).p_l, before)

    def test_repeated_problem_is_rejected_before_saving_a_draft(self):
        attempt, _, _ = self.finish()
        payload = fresh_quiz()
        payload['problems'][0]['problem_text'] = '1 + 1'
        with patch('rag_engine.utils.generate_quiz_item', return_value=payload):
            process_one(kind=KIND)
        self.assertFalse(LessonReviewQueue.objects.exists())
        self.assertEqual(AIDraftJob.objects.get(source_attempt=attempt).last_error, 'ValidationError')

    def test_mastery_reached_before_worker_cancels_generation(self):
        attempt, _, _ = self.finish()
        UserMastery.objects.filter(user=self.student).update(p_l=.99, is_mastered=True)
        with patch('rag_engine.utils.generate_quiz_item', side_effect=AssertionError('Unneeded generation')):
            process_one(kind=KIND)
        self.assertEqual(AIDraftJob.objects.get(source_attempt=attempt).status, 'cancelled')

    def test_removed_enrollment_prevents_publication(self):
        _, queue = self.draft()
        Enrollment.objects.filter(student=self.student, enrolled_class=self.classroom).delete()
        self.assertEqual(self.approve(queue).status_code, 403)
        queue.template.refresh_from_db()
        self.assertIsNone(queue.template.published_quest_id)

    def test_rejection_never_assigns_or_changes_mastery(self):
        attempt, queue = self.draft()
        before = UserMastery.objects.get(user=self.student).p_l
        self.client.force_authenticate(self.teacher)
        result = self.client.post(f'/api/v1/teacher/review-queue/{queue.pk}/reject/')
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual(status(attempt)['status'], 'queued')
        queue.refresh_from_db()
        self.assertEqual(queue.status, 'rejected')
        self.assertFalse(QuestAssignment.objects.filter(quest__created_by=self.teacher).exists())
        self.assertEqual(UserMastery.objects.get(user=self.student).p_l, before)

    def test_hinted_assessment_requests_new_independent_evidence(self):
        attempt, _, _ = self.finish()
        AIDraftJob.objects.filter(source_attempt=attempt).delete()
        attempt.interactions.update(mastery_eligible=False, evidence_exclusion_reason='hinted')
        enqueue(attempt)
        self.assertEqual(status(attempt)['status'], 'queued')

    def test_pending_followup_blocks_new_attempt_and_points_to_saved_summary(self):
        attempt, _, _ = self.finish()
        response = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data['code'], 'pending_remediation')
        self.assertEqual(response.data['pending_activity']['attempt_id'], str(attempt.pk))
        self.assertEqual(AIDraftJob.objects.filter(kind=KIND).count(), 1)
        replay = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk), 'practice': True}, format='json')
        self.assertEqual(replay.status_code, 403)
        self.assertEqual(replay.data['code'], 'pending_remediation')

    def second_student(self):
        self.outsider.school = self.school
        self.outsider.save()
        Enrollment.objects.get_or_create(student=self.outsider, enrolled_class=self.classroom)
        self.client.force_authenticate(self.outsider)
        return self.finish()[0]

    def test_approved_quiz_reused_with_separate_assignment_and_attempt(self):
        original, queue = self.draft()
        self.assertEqual(self.approve(queue).status_code, 200)
        first = status(original)
        attempt = self.second_student()
        before = UserMastery.objects.get(user=self.outsider, skill=self.skill).p_l
        with patch('rag_engine.utils.generate_quiz_item', side_effect=AssertionError('Should reuse')):
            process_one(kind=KIND)
        next_quiz = status(attempt)
        self.assertEqual(next_quiz['status'], 'ready')
        self.assertTrue(next_quiz['reused'])
        self.assertEqual(next_quiz['quest_id'], first['quest_id'])
        self.assertNotEqual(next_quiz['assignment_id'], first['assignment_id'])
        self.assertEqual(UserMastery.objects.get(user=self.outsider, skill=self.skill).p_l, before)
        url = f'/api/v1/quests/{next_quiz["quest_id"]}/start/'
        self.assertEqual(self.client.post(url, {'assignment_id': first['assignment_id']}).status_code, 403)
        response = self.client.post(url, {'assignment_id': next_quiz['assignment_id']})
        self.assertEqual(response.status_code, 200, response.data)
        run = QuestAttempt.objects.get(pk=response.data['attempt_id'])
        self.assertEqual(run.student_id, self.outsider.pk)
        self.assertEqual(str(run.assignment_id), next_quiz['assignment_id'])
        self.assertEqual(LessonReviewQueue.objects.count(), 1)

    def test_modified_approved_quiz_is_not_reused(self):
        _, queue = self.draft()
        self.approve(queue)
        queue.template.refresh_from_db()
        ScaffoldedStep.objects.filter(problem__quest=queue.template.published_quest).update(instruction='Changed after review')
        attempt = self.second_student()
        with patch('rag_engine.utils.generate_quiz_item', return_value=fresh_quiz()) as generate:
            process_one(kind=KIND)
        generate.assert_called_once()
        self.assertEqual(status(attempt)['status'], 'awaiting_teacher')

    def test_seen_quiz_is_not_reused_for_same_student(self):
        original, queue = self.draft()
        self.approve(queue)
        next_quiz = status(original)
        self.client.force_authenticate(self.student)
        run = self.client.post(f'/api/v1/quests/{next_quiz["quest_id"]}/start/',
            {'assignment_id': next_quiz['assignment_id']}).data['attempt_id']
        for step in ScaffoldedStep.objects.filter(problem__quest_id=next_quiz['quest_id']):
            response = self.client.post('/api/v1/bkt/interaction/', {
                'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(),
                'attempt_id': run, 'step_id': str(step.pk), 'answer': '0'}, format='json')
            self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(status(original)['status'], 'completed')
        payload = fresh_quiz()
        for problem in payload['problems']:
            problem['problem_text'] += ' (new example)'
        with patch('rag_engine.utils.generate_quiz_item', return_value=payload) as generate:
            process_one(kind=KIND)
        generate.assert_called_once()
        self.assertEqual(status(QuestAttempt.objects.get(pk=run))['status'], 'awaiting_teacher')

    def test_mastered_summary_points_to_released_lesson_module(self):
        from .mastery_followup import next_learning_activity
        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=.99)
        attempt, _, _ = self.finish()
        self.assertEqual(next_learning_activity(attempt), {
            'route': '/curriculum/module/[moduleId]', 'module_id': str(self.module.pk)})

    def test_rejected_draft_automatically_replaced_but_not_published(self):
        attempt, queue = self.draft()
        self.client.force_authenticate(self.teacher)
        url = f'/api/v1/teacher/review-queue/{queue.pk}/reject/'
        self.assertEqual(self.client.post(url).status_code, 200)
        with patch('rag_engine.utils.generate_quiz_item', return_value=fresh_quiz()):
            self.assertTrue(process_one(kind=KIND))
        self.assertEqual(status(attempt)['status'], 'awaiting_teacher')
        self.assertFalse(QuestAssignment.objects.filter(quest__created_by=self.teacher).exists())
        self.assertEqual(self.client.post(url).status_code, 200)
        self.assertEqual(status(attempt)['status'], 'awaiting_teacher')
        self.assertEqual(LessonReviewQueue.objects.count(), 2)

    def test_followup_question_count_scales_with_mastery(self):
        from .mastery_followup import followup_question_count
        self.assertEqual(followup_question_count(self.student.pk, self.skill.pk), 5)
        mastery = UserMastery.objects.create(user=self.student, skill=self.skill, p_l=.25)
        self.assertEqual(followup_question_count(self.student.pk, self.skill.pk), 5)
        mastery.p_l = .45; mastery.save()
        self.assertEqual(followup_question_count(self.student.pk, self.skill.pk), 4)
        mastery.p_l = .70; mastery.save()
        self.assertEqual(followup_question_count(self.student.pk, self.skill.pk), 3)
        mastery.p_l = .88; mastery.save()
        self.assertEqual(followup_question_count(self.student.pk, self.skill.pk), 2)

    def test_multi_step_scaffolded_problem_updates_bkt_once_on_final_step(self):
        step2 = ScaffoldedStep.objects.create(problem=self.problem, skill=self.skill, step_order=2, expected_regex='2')
        start = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(start.status_code, 200, start.data)
        attempt_id = start.data['attempt_id']

        r1 = self.client.post('/api/v1/bkt/interaction/', {
            'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(),
            'step_id': str(self.step.pk), 'answer': '2',
            'completion_item_id': str(self.activity.pk), 'attempt_id': attempt_id,
        }, format='json')
        self.assertEqual(r1.status_code, 200, r1.data)
        self.assertFalse(r1.data['mastery_eligible'])
        self.assertEqual(r1.data['evidence_exclusion_reason'], 'scaffolded_step')
        self.assertFalse(UserMastery.objects.filter(user=self.student, skill=self.skill).exists())

        r2 = self.client.post('/api/v1/bkt/interaction/', {
            'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(),
            'step_id': str(step2.pk), 'answer': '2',
            'completion_item_id': str(self.activity.pk), 'attempt_id': attempt_id,
        }, format='json')
        self.assertEqual(r2.status_code, 200, r2.data)
        self.assertTrue(r2.data['mastery_eligible'])
        self.assertAlmostEqual(r2.data['bkt_probability'], .6927, places=4)
        self.assertFalse(r2.data['is_mastered'])


class AdaptiveMasteryFollowupTests(APITestCase):
    setUp = tests_adaptive_bkt.AdaptiveEndpointTests.setUp
    approve = tests_adaptive_bkt.AdaptiveEndpointTests.approve
    start = tests_adaptive_bkt.AdaptiveEndpointTests.start
    event = tests_adaptive_bkt.AdaptiveEndpointTests.event
    submit = tests_adaptive_bkt.AdaptiveEndpointTests.submit

    def test_perfect_easy_pool_above_95_still_queues_adaptive_draft(self):
        self.quest.problems.update(difficulty_tier='easy')
        self.approve()
        attempt = self.start()
        for _ in range(12):
            response = self.submit(self.event(attempt))
            self.assertEqual(response.status_code, 200, response.data)
        self.assertGreater(response.data['bkt_probability'], .95)
        self.assertFalse(response.data['is_mastered'])
        self.assertEqual(response.data['completion']['mastery_followup']['status'], 'queued')
        from .tests_ai_schema import pool
        payload = pool(self.skill, self.micro, n=3)
        for problem in payload['problems']:
            problem.pop('visual_widget_config')
            problem['direct_step'] = {'instruction': 'Compute the angle.', 'step_type': 'text_input',
                'micro_skill_code': self.micro.code, 'answer_plain': '20'}
        with patch('rag_engine.utils.generate_tiered_pool', return_value=payload):
            self.assertTrue(process_one(kind=KIND))
        job = AIDraftJob.objects.get(source_attempt=attempt)
        self.assertEqual(job.status, 'succeeded', job.last_error)
        queue = LessonReviewQueue.objects.get(pk=job.payload['queue_id'])
        self.client.force_authenticate(self.teacher)
        result = self.client.post(f'/api/v1/teacher/review-queue/{queue.pk}/approve/')
        self.assertEqual(result.status_code, 200, result.data)
        queue.template.refresh_from_db()
        self.assertEqual(queue.template.published_quest.delivery_mode, 'adaptive')
