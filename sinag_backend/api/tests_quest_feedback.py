from uuid import uuid4
from datetime import timedelta
from unittest.mock import patch
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import QuestAttempt, ScaffoldedStep, Interaction, LessonItemProgress
from . import tests_phase0


class QuestFeedbackTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def start(self):
        return self.client.post(f'/api/v1/quests/{self.quest.pk}/start/', {'completion_item_id': str(self.activity.pk)}, format='json')

    def submit(self, run, answer='2', step=None, offline=False, **extra):
        headers = {'HTTP_X_OFFLINE_SYNC': '1'} if offline else {}
        return self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'attempt_id': run, 'step_id': str((step or self.step).pk),
            'answer': answer, 'completion_item_id': str(self.activity.pk), **extra}, format='json', **headers)

    def stats(self, run):
        return self.client.get(f'/api/v1/quests/{self.quest.pk}/victory_stats/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'attempt_id': run})

    def test_resuming_keeps_original_deadline_and_elapsed_time(self):
        first = self.start()
        attempt = QuestAttempt.objects.get(pk=first.data['attempt_id'])
        self.assertEqual(attempt.expires_at - attempt.started_at, timedelta(minutes=15))
        attempt.expires_at = timezone.now() + timedelta(seconds=100); attempt.save()
        resumed = self.start()
        self.assertEqual(resumed.data['attempt_id'], first.data['attempt_id'])
        self.assertEqual(resumed.data['expires_at'], attempt.expires_at.isoformat())
        self.assertEqual(QuestAttempt.objects.count(), 1)

    def test_expired_run_cannot_be_restarted_or_credited(self):
        run = self.start().data['attempt_id']
        QuestAttempt.objects.filter(pk=run).update(expires_at=timezone.now() - timedelta(seconds=1))
        resumed = self.start()
        self.assertEqual(resumed.data['attempt_id'], run); self.assertTrue(resumed.data['expired'])
        response = self.submit(run)
        self.assertEqual(response.status_code, 400); self.assertEqual(response.data['code'], 'attempt_expired')
        self.assertFalse(Interaction.objects.exists()); self.assertFalse(LessonItemProgress.objects.exists())
        self.student.refresh_from_db(); self.assertEqual(self.student.current_xp, 20)

    def test_missing_run_cannot_bypass_timer(self):
        self.start()
        response = self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'step_id': str(self.step.pk), 'answer': '2', 'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Interaction.objects.exists())

    def test_exact_deadline_rejects_offline_replay_without_rewards(self):
        run = self.start().data['attempt_id']
        deadline = QuestAttempt.objects.get(pk=run).expires_at
        with patch('api.completion.timezone.now', return_value=deadline):
            response = self.submit(run, offline=True)
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Interaction.objects.exists())

    def test_actual_reward_total_survives_reload_and_content_reward_changes(self):
        run = self.start().data['attempt_id']
        response = self.submit(run)
        self.assertEqual(response.data['xp_awarded'], 10)
        self.assertEqual(Interaction.objects.get(attempt_id=run).xp_awarded, 10)
        self.step.xp_reward = 999; self.step.save()
        self.assertEqual(self.stats(run).data['xp_earned'], 10)
        self.assertEqual(self.stats(run).data['reward_status'], 'confirmed')

    def test_incorrect_and_repeated_correct_answers_report_zero_new_xp(self):
        run = self.start().data['attempt_id']
        self.submit(run, answer='wrong')
        self.assertEqual(self.stats(run).data['xp_earned'], 0)
        # This test isolates repeat-reward protection after follow-up is waived.
        from sinag_core.models import AIDraftJob
        AIDraftJob.objects.filter(source_attempt_id=run).update(status='cancelled')
        second = self.start().data['attempt_id']
        self.submit(second)
        self.assertEqual(self.stats(second).data['xp_earned'], 10)
        third = self.start().data['attempt_id']
        self.submit(third)
        self.assertEqual(self.stats(third).data['xp_earned'], 0)

    def test_hint_adjusted_reward_is_recorded(self):
        run = self.start().data['attempt_id']
        from sinag_core.models import Hint
        Hint.objects.create(student=self.student, attempt_id=run, step=self.step, hint_text='Try adding', hint_order=1)
        self.submit(run, used_hint=True)
        self.assertEqual(self.stats(run).data['xp_earned'], 5)

    def test_legacy_rewards_are_not_guessed(self):
        run = self.start().data['attempt_id']
        Interaction.objects.create(user=self.student, step=self.step, attempt_id=run, is_correct=True)
        self.assertIsNone(self.stats(run).data['xp_earned'])
        self.assertEqual(self.stats(run).data['reward_status'], 'legacy_unrecorded')

    def test_another_student_cannot_read_reward_total(self):
        run = self.start().data['attempt_id']
        self.submit(run)
        self.client.force_authenticate(self.outsider)
        self.assertIn(self.stats(run).status_code, [403, 404])

    @patch('rag_engine.views.generate_remedial_lesson', return_value='Review the recorded addition mistake.')
    def test_targeted_review_uses_recorded_mistakes_not_client_topic(self, generate):
        run = self.start().data['attempt_id']
        self.submit(run, answer='wrong')
        response = self.client.post('/api/v1/rag/generate-lesson/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'attempt_id': run, 'topic': 'Unrelated GCF', 'struggle': 'Invented'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['topic'], self.skill.name)
        topic, struggle = generate.call_args.args
        self.assertEqual(topic, self.skill.name); self.assertIn(self.problem.text, struggle)
        self.assertNotIn('Invented', struggle)

    @patch('rag_engine.views.generate_remedial_lesson')
    def test_review_with_no_mistakes_or_foreign_run_does_not_call_ai(self, generate):
        run = self.start().data['attempt_id']
        self.submit(run)
        self.assertEqual(self.client.post('/api/v1/rag/generate-lesson/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'attempt_id': run}, format='json').status_code, 400)
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.client.post('/api/v1/rag/generate-lesson/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'attempt_id': run}, format='json').status_code, 404)
        generate.assert_not_called()

    @patch('rag_engine.views.generate_remedial_lesson', side_effect=RuntimeError('AI unavailable'))
    def test_ai_failure_returns_error_and_never_a_fabricated_lesson(self, generate):
        run = self.start().data['attempt_id']
        self.submit(run, answer='wrong')
        response = self.client.post('/api/v1/rag/generate-lesson/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'attempt_id': run}, format='json')
        self.assertEqual(response.status_code, 500); self.assertNotIn('lesson', response.data)

    def test_resumed_run_keeps_failed_topics_for_targeted_review(self):
        ScaffoldedStep.objects.create(problem=self.problem, skill=self.skill, step_order=2, expected_regex='3')
        run = self.start().data['attempt_id']
        self.submit(run, answer='wrong')
        self.assertEqual(self.start().data['failed_topics'], [self.skill.name])

    def test_migration_uses_original_start_not_migration_time(self):
        from importlib import import_module
        from types import SimpleNamespace
        from django.apps import apps
        from django.db import connection
        run = self.start().data['attempt_id']
        earlier = timezone.now() - timedelta(days=1)
        QuestAttempt.objects.filter(pk=run).update(started_at=earlier, expires_at=None)
        migration = import_module('sinag_core.migrations.0027_quest_deadlines_and_confirmed_rewards')
        migration.preserve_original_deadlines(apps, SimpleNamespace(connection=connection))
        attempt = QuestAttempt.objects.get(pk=run)
        self.assertEqual(attempt.expires_at, earlier + timedelta(minutes=15))
