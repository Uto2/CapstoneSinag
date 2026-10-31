from uuid import uuid4
from datetime import timedelta
from unittest.mock import patch
from django.db import transaction
from django.utils import timezone
from django.urls import reverse
from rest_framework.test import APITestCase
from sinag_core.models import (QuestAssignment, QuestAttempt, QuestLine, QuestProgress,
    ScaffoldedStep, Interaction, UserMastery, RewardLedger, Hint, Enrollment, Class, ShopItem)
from api.rewards import post_reward
from api.completion import attempt_summary
from . import tests_phase0


class AssessmentFoundationTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def start(self):
        response = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        return response.data['attempt_id']

    def event(self, run, **extra):
        return {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(),
            'attempt_id': run, 'step_id': str(self.step.pk), 'completion_item_id': str(self.activity.pk), 'answer': '2', **extra}

    def submit(self, event):
        return self.client.post('/api/v1/bkt/interaction/', event, format='json')

    def test_duplicate_after_finalization_and_expiry_returns_same_result_once(self):
        run = self.start(); event = self.event(run)
        first = self.submit(event); self.assertEqual(first.status_code, 200)
        probability = UserMastery.objects.get(user=self.student).p_l
        QuestAttempt.objects.filter(pk=run).update(expires_at=timezone.now() - timedelta(hours=1))
        second = self.submit(event)
        self.assertEqual(second.data, first.data)
        self.assertEqual(Interaction.objects.filter(event_id=event['event_id']).count(), 1)
        self.assertEqual(UserMastery.objects.get(user=self.student).p_l, probability)
        self.assertEqual(RewardLedger.objects.filter(user=self.student, kind='step_completion').count(), 1)
        self.student.refresh_from_db(); self.assertEqual(self.student.current_xp, 30)

    def test_changed_event_payload_conflicts(self):
        event = self.event(self.start()); self.submit(event)
        for changes in [{'answer': 'wrong'}, {'occurred_at': timezone.now().isoformat()}, {'used_hint': True}]:
            with self.subTest(changes=changes):
                self.assertEqual(self.submit({**event, **changes}).status_code, 409)
        self.assertEqual(Interaction.objects.count(), 1)

    def test_missing_event_metadata_cannot_grade(self):
        event = self.event(self.start())
        for missing in ['event_id', 'occurred_at']:
            self.assertEqual(self.submit({k: v for k, v in event.items() if k != missing}).status_code, 400)
        self.assertFalse(Interaction.objects.exists())

    def test_replay_still_rechecks_release(self):
        event = self.event(self.start()); self.submit(event)
        self.activity.status = 'draft'; self.activity.save()
        self.assertEqual(self.submit(event).status_code, 403)
        self.assertEqual(Interaction.objects.count(), 1)

    def test_failure_after_grading_rolls_back_evidence_and_entire_ledger(self):
        event = self.event(self.start())
        with patch('bkt_engine.views.finalize_attempt', side_effect=RuntimeError('finalization failed')):
            with self.assertRaises(RuntimeError):
                self.submit(event)
        self.assertFalse(Interaction.objects.exists()); self.assertFalse(UserMastery.objects.exists())
        self.assertFalse(RewardLedger.objects.filter(kind='step_completion').exists())
        self.student.refresh_from_db(); self.assertEqual(self.student.current_xp, 20)
        self.assertEqual(self.student.lifetime_xp, 20)

    def test_deleting_class_keeps_reusable_content_and_rejects_erasing_recorded_runs(self):
        self.start(); self.client.force_authenticate(self.teacher)
        response = self.client.delete(f'/api/v1/classes/{self.classroom.pk}/')
        self.assertEqual(response.status_code, 409)
        self.assertTrue(QuestLine.objects.filter(pk=self.quest.pk).exists())

    def test_content_edit_with_same_id_blocks_new_evidence(self):
        event = self.event(self.start()); self.step.expected_regex = '3'; self.step.save()
        self.assertEqual(self.submit(event).status_code, 400)
        self.assertFalse(Interaction.objects.exists())

    def test_run_snapshot_assignment_and_deadline_are_persisted(self):
        run = QuestAttempt.objects.get(pk=self.start())
        self.assertEqual(len(run.content_version), 64)
        self.assertEqual(run.content_snapshot[0]['expected_regex'], '2')
        self.assertEqual(run.assignment.class_ref, self.classroom)
        self.assertEqual(run.mode, 'assessment')
        self.assertEqual(run.expires_at - run.started_at, timedelta(minutes=15))

    def test_other_student_cannot_use_or_replay_owned_event(self):
        event = self.event(self.start()); self.submit(event)
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.submit(event).status_code, 404)
        self.assertEqual(Interaction.objects.count(), 1)

    def test_logical_retry_preserves_first_response_and_has_new_index(self):
        self.quest.assignments.update(mode='practice')
        ScaffoldedStep.objects.create(problem=self.problem, skill=self.skill, step_order=2, expected_regex='3')
        run = self.start(); self.submit(self.event(run, answer='wrong')); self.submit(self.event(run))
        rows = list(Interaction.objects.filter(attempt_id=run).order_by('submission_index'))
        self.assertEqual([r.submission_index for r in rows], [1, 2])
        summary = attempt_summary(QuestAttempt.objects.get(pk=run))
        self.assertEqual(summary['first_response_accuracy'], 0)
        self.assertEqual(summary['step_xp'], 10); self.assertEqual(summary['answered_steps'], 1)

    def test_mastery_parameters_and_before_after_are_recorded(self):
        event = self.event(self.start()); self.submit(event)
        row = Interaction.objects.get(event_id=event['event_id'])
        self.assertEqual(row.mastery_before, .3)
        self.assertEqual(row.mastery_after, UserMastery.objects.get(user=self.student).p_l)
        self.assertEqual(row.mastery_parameters, {'p_t': .1, 'p_s': .1, 'p_g': .2,
            'baseline_p_g': .2, 'model_version': 'format-aware-guess-v1'})
        self.assertEqual(row.evidence_policy_version, 'independent-first-v2')
        self.assertGreaterEqual(row.timestamp, row.occurred_at)

    def test_shared_assignment_deadlines_are_independent(self):
        self.activity.delete()
        second = Class.objects.create(teacher=self.teacher, name='Second', grade_level=7, invite_code='P2C001')
        self.client.force_authenticate(self.teacher)
        due = (timezone.now() + timedelta(days=2)).isoformat()
        response = self.client.post(f'/api/v1/classes/{second.pk}/assign-quest/', {'quest_id': str(self.quest.pk), 'due_date': due}, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(QuestAssignment.objects.filter(quest=self.quest, is_active=True).count(), 2)
        self.assertIsNone(QuestAssignment.objects.get(quest=self.quest, class_ref=self.classroom).due_date)
        self.quest.refresh_from_db(); self.assertEqual(self.quest.assigned_class_id, self.classroom.pk)
        listing = self.client.get(f'/api/v1/classes/{second.pk}/educational-quests/').data['assigned'][0]
        self.assertEqual(listing['assigned_class'], str(second.pk))
        self.assertEqual(listing['due_date'], QuestAssignment.objects.get(quest=self.quest, class_ref=second).due_date.isoformat())

    def test_multi_class_start_requires_explicit_assignment(self):
        self.activity.delete()
        second = Class.objects.create(teacher=self.teacher, name='Second', grade_level=7, invite_code='P2C002')
        assignment = QuestAssignment.objects.create(quest=self.quest, class_ref=second)
        Enrollment.objects.create(student=self.student, enrolled_class=second)
        url = f'/api/v1/quests/{self.quest.pk}/start/'
        self.assertEqual(self.client.post(url, {}, format='json').status_code, 400)
        chosen = self.client.post(url, {'assignment_id': str(assignment.pk)}, format='json')
        self.assertEqual(chosen.status_code, 200)
        self.assertEqual(QuestAttempt.objects.get(pk=chosen.data['attempt_id']).class_ref, second)
        self.assertEqual(self.client.post(url, {'assignment_id': str(uuid4())}, format='json').status_code, 403)

    def test_explicit_practice_has_no_deadline(self):
        self.quest.assignments.update(mode='practice')
        run = self.start(); attempt = QuestAttempt.objects.get(pk=run)
        self.assertIsNone(attempt.expires_at); self.assertEqual(attempt.mode, 'practice')
        QuestAttempt.objects.filter(pk=run).update(expires_at=timezone.now() - timedelta(days=1))
        self.assertEqual(self.submit(self.event(run)).status_code, 200)

    def test_finalizer_retry_is_once_and_incomplete_is_not_completed(self):
        run = self.start(); url = f'/api/v1/quests/{self.quest.pk}/finalize/'
        incomplete = self.client.post(url, {'attempt_id': run}, format='json')
        self.assertFalse(incomplete.data['quest_complete'])
        self.submit(self.event(run))
        first = self.client.post(url, {'attempt_id': run}, format='json')
        second = self.client.post(url, {'attempt_id': run}, format='json')
        self.assertTrue(first.data['quest_complete']); self.assertEqual(second.data['xp_awarded'], 0)
        self.assertEqual(QuestAttempt.objects.get(pk=run).state, 'finalized')
        self.assertEqual(QuestProgress.objects.get(student=self.student).status, 'completed')
        self.student.refresh_from_db(); self.assertEqual(self.student.current_xp, 30)

    def test_offline_reconciliation_returns_only_exact_owned_event_result(self):
        event = self.event(self.start()); response = self.submit(event)
        url = f'/api/v1/quests/{self.quest.pk}/run-status/'
        status = self.client.get(url, {'attempt_id': event['attempt_id'], 'event_id': event['event_id']})
        self.assertEqual(status.data['submission_result'], response.data)
        missing = self.client.get(url, {'attempt_id': event['attempt_id'], 'event_id': str(uuid4())})
        self.assertIsNone(missing.data['submission_result'])
        self.client.force_authenticate(self.outsider)
        self.assertNotEqual(self.client.get(url, {'attempt_id': event['attempt_id'], 'event_id': event['event_id']}).status_code, 200)

    @patch('rag_engine.views.generate_hint', return_value='Try adding one more.')
    def test_hint_retry_charges_once_and_assistance_is_step_scoped(self, generated):
        second_step = ScaffoldedStep.objects.create(problem=self.problem, skill=self.skill, step_order=2, expected_regex='3')
        run = self.start()
        hint_event = {'event_id': str(uuid4()), 'attempt_id': run, 'step_id': str(self.step.pk), 'completion_item_id': str(self.activity.pk)}
        url = '/api/v1/rag/generate-hint/'
        first = self.client.post(url, hint_event, format='json'); second = self.client.post(url, hint_event, format='json')
        self.assertEqual(first.status_code, 201); self.assertEqual(first.data['hint_id'], second.data['hint_id'])
        self.assertEqual(generated.call_count, 1); self.assertEqual(Hint.objects.filter(attempt_id=run).count(), 1)
        self.assertEqual(RewardLedger.objects.filter(kind='hint').count(), 1)
        assisted = self.submit(self.event(run, used_hint=False)); self.assertEqual(assisted.data['xp_awarded'], 5)
        unassisted = self.submit(self.event(run, step_id=str(second_step.pk), answer='3', used_hint=True))
        self.assertEqual(unassisted.data['xp_awarded'], 10)
        summary = attempt_summary(QuestAttempt.objects.get(pk=run))
        self.assertEqual(summary['assisted_steps'], 1); self.assertEqual(summary['assisted_response_accuracy'], 1)

    @patch('rag_engine.views.generate_hint', side_effect=RuntimeError('down'))
    def test_failed_hint_never_charges_or_creates_assistance(self, generated):
        run = self.start()
        response = self.client.post('/api/v1/rag/generate-hint/', {'event_id': str(uuid4()), 'attempt_id': run,
            'step_id': str(self.step.pk), 'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(response.status_code, 500)
        self.assertFalse(Hint.objects.exists()); self.assertFalse(RewardLedger.objects.filter(kind='hint').exists())

    def test_purchase_reduces_balance_but_keeps_lifetime_rank(self):
        post_reward(self.student, 'test:earned', 100, 'step_completion')
        self.submit(self.event(self.start()))
        item = ShopItem.objects.create(name='Phase two item', item_type='theme', xp_cost=40, asset_key='phase2-test')
        response = self.client.post(reverse('shop-buy'), {'item_id': str(item.pk)}, format='json')
        self.assertEqual(response.status_code, 201); self.student.refresh_from_db()
        self.assertEqual(self.student.current_xp, 90); self.assertEqual(self.student.lifetime_xp, 130)
        self.assertEqual(self.client.get(reverse('class-leaderboard')).data['rankings'][0]['xp'], 130)
        self.assertEqual(RewardLedger.objects.get(kind='purchase', user=self.student).earned_delta, 0)
        self.assertEqual(self.client.post(reverse('shop-buy'), {'item_id': str(item.pk)}, format='json').status_code, 400)
        self.assertEqual(RewardLedger.objects.filter(kind='purchase', user=self.student).count(), 1)

    def test_reward_source_retry_and_conflict(self):
        from rest_framework.exceptions import ValidationError
        post_reward(self.student, 'test:once', 7, 'test'); post_reward(self.student, 'test:once', 7, 'test')
        with self.assertRaises(ValidationError):
            post_reward(self.student, 'test:once', 8, 'test')
        self.student.refresh_from_db(); self.assertEqual(self.student.current_xp, 27)

    def test_shared_content_never_exposes_personalized_hints(self):
        Hint.objects.create(student=self.outsider, step=self.step, hint_text='Other student private hint', hint_order=1)
        response = self.client.get(f'/api/v1/quests/{self.quest.pk}/')
        self.assertEqual(response.data['problems'][0]['steps'][0]['hints'], [])

    def test_unvalidated_legacy_observation_waits_and_does_not_complete_activity(self):
        run = self.start()
        Interaction.objects.create(user=self.student, attempt_id=run, step=self.step, is_correct=True, xp_awarded=0)
        response = self.client.post(f'/api/v1/quests/{self.quest.pk}/finalize/', {'attempt_id': run}, format='json')
        self.assertFalse(response.data['quest_complete'])
        self.assertEqual(response.data['summary']['state'], 'awaiting_validation')
        self.assertFalse(self.activity.student_progress.filter(student=self.student).exists())


from unittest import skipUnless
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from django.db import connection, close_old_connections
from rest_framework.test import APIClient, APITransactionTestCase


@skipUnless(connection.vendor == 'postgresql', 'Requires isolated PostgreSQL for event concurrency')
class ConcurrentEventTests(APITransactionTestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def test_duplicate_transport_under_race_has_one_grade_and_reward(self):
        run = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/', {'completion_item_id': str(self.activity.pk)}, format='json').data['attempt_id']
        event = {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'attempt_id': run,
            'step_id': str(self.step.pk), 'answer': '2', 'completion_item_id': str(self.activity.pk)}
        barrier = Barrier(2)
        def send(_):
            close_old_connections()
            try:
                client = APIClient(); client.force_authenticate(self.student)
                barrier.wait(timeout=10)
                return client.post('/api/v1/bkt/interaction/', event, format='json')
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(send, range(2)))
        self.assertEqual([r.status_code for r in responses], [200, 200])
        self.assertEqual(responses[0].data, responses[1].data)
        self.assertEqual(Interaction.objects.filter(event_id=event['event_id']).count(), 1)
        self.assertEqual(RewardLedger.objects.filter(kind='step_completion').count(), 1)
        self.student.refresh_from_db(); self.assertEqual(self.student.current_xp, 30)

    def test_parallel_final_steps_finalize_and_reward_module_once(self):
        from sinag_core.models import LessonItemProgress, ModuleCompletion
        second = ScaffoldedStep.objects.create(problem=self.problem, skill=self.skill, step_order=2, expected_regex='3')
        LessonItemProgress.objects.create(student=self.student, item=self.note)
        LessonItemProgress.objects.create(student=self.student, item=self.poll)
        run = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/', {'completion_item_id': str(self.activity.pk)}, format='json').data['attempt_id']
        events = [{'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'attempt_id': run,
            'step_id': str(step.pk), 'answer': answer, 'completion_item_id': str(self.activity.pk)}
            for step, answer in [(self.step, '2'), (second, '3')]]
        barrier = Barrier(2)
        def send(event):
            close_old_connections()
            try:
                client = APIClient(); client.force_authenticate(self.student)
                barrier.wait(timeout=10)
                return client.post('/api/v1/bkt/interaction/', event, format='json')
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(send, events))
        self.assertEqual([r.status_code for r in responses], [200, 200])
        self.assertEqual(QuestAttempt.objects.get(pk=run).state, 'finalized')
        self.assertEqual(ModuleCompletion.objects.filter(student=self.student).count(), 1)
        self.assertEqual(RewardLedger.objects.filter(kind='module_completion').count(), 1)
        self.assertEqual(sum(r.data['completion']['xp_awarded'] for r in responses), 50)
        self.student.refresh_from_db(); self.assertEqual(self.student.current_xp, 90)
