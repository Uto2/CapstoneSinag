"""Regression checks for defects observed during the Phase 8 flow walkthrough."""
from uuid import UUID, uuid4
from types import SimpleNamespace
from unittest.mock import patch
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import Problem, ScaffoldedStep, QuestAttempt, RewardLedger
from . import tests_phase0
from .completion import content_version


class ReviewOrderTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def prepare(self, legacy=False):
        self.step.delete()
        second_problem = Problem.objects.create(quest=self.quest, text='Second question')
        for problem, order, key, answer in [(self.problem, 1, 30, '2'), (self.problem, 2, 10, '3'), (second_problem, 1, 20, '4')]:
            ScaffoldedStep.objects.create(id=UUID(int=key), problem=problem, skill=self.skill,
                step_order=order, expected_regex=answer, expected_display=answer, instruction=f'Calculate {answer}')
        payload = self.client.get(f'/api/v1/quests/{self.quest.pk}/', {'completion_item_id': str(self.activity.pk)})
        self.assertEqual(payload.status_code, 200, payload.data)
        self.presentation = [step['id'] for problem in payload.data['problems'] for step in problem['steps']]
        response = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/', {'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.run = QuestAttempt.objects.get(pk=response.data['attempt_id'])
        if legacy:
            self.run.content_snapshot = [{key: value for key, value in row.items() if key != 'review_order'} for row in self.run.content_snapshot]
            self.run.save(update_fields=['content_snapshot'])
        self.assertNotEqual([row['id'] for row in self.run.content_snapshot], self.presentation)

    def finish(self):
        for step in ScaffoldedStep.objects.filter(problem__quest=self.quest):
            response = self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()),
                'occurred_at': timezone.now().isoformat(), 'attempt_id': str(self.run.pk),
                'step_id': str(step.pk), 'completion_item_id': str(self.activity.pk), 'answer': step.expected_display}, format='json')
            self.assertEqual(response.status_code, 200, response.data)
        self.run.refresh_from_db()
        self.assertEqual(self.run.state, 'finalized')

    def review(self):
        response = self.client.get(f'/api/v1/quests/{self.quest.pk}/review/', {'attempt_id': str(self.run.pk)})
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def test_saved_review_matches_question_and_step_order_without_mutating_run(self):
        self.prepare(); self.finish()
        snapshot, version = self.run.content_snapshot, self.run.content_version
        rewards = list(RewardLedger.objects.values_list('id', 'earned_delta'))
        result = self.review()
        self.assertEqual([row['step_id'] for row in result['steps']], self.presentation)
        self.assertEqual(result['order_status'], 'saved')
        self.assertTrue(all(row['is_correct'] for row in result['steps']))
        self.run.refresh_from_db()
        self.assertEqual(self.run.content_snapshot, snapshot)
        self.assertEqual(self.run.content_version, version)
        self.assertEqual(list(RewardLedger.objects.values_list('id', 'earned_delta')), rewards)

    def test_review_metadata_preserves_legacy_hash_and_unfinished_run(self):
        self.prepare(legacy=True)
        self.assertEqual(content_version(self.run.content_snapshot), self.run.content_version)
        self.finish()
        result = self.review()
        self.assertEqual(result['order_status'], 'current_matching_content')
        self.assertEqual([row['step_id'] for row in result['steps']], self.presentation)

    def test_saved_order_and_answers_survive_later_content_edits(self):
        self.prepare(); self.finish()
        original = self.review()
        ScaffoldedStep.objects.filter(problem__quest=self.quest).update(step_order=99, expected_display='Edited answer')
        self.assertEqual(self.review(), original)

    def test_changed_legacy_content_does_not_invent_original_order_or_answers(self):
        self.prepare(legacy=True); self.finish()
        ScaffoldedStep.objects.filter(problem__quest=self.quest).update(expected_display='Edited answer')
        result = self.review()
        self.assertEqual(result['order_status'], 'unavailable')
        self.assertEqual({row['expected_answer'] for row in result['steps']}, {'2', '3', '4'})

    def test_review_does_not_reveal_answers_before_submission(self):
        self.prepare()
        response = self.client.get(f'/api/v1/quests/{self.quest.pk}/review/', {'attempt_id': str(self.run.pk)})
        self.assertEqual(response.status_code, 403)
        self.assertNotIn('expected_answer', str(response.data))


class ProviderClientLifetimeTests(TestCase):
    def provider(self, state, *, failure=False):
        class Models:
            def generate_content(self, **kwargs):
                if state['closed']:
                    raise RuntimeError('Client transport already closed')
                if failure:
                    raise TimeoutError('Synthetic provider timeout')
                return SimpleNamespace(text='A draft explanation.', usage_metadata=None)

            def embed_content(self, **kwargs):
                if state['closed']:
                    raise RuntimeError('Client transport already closed')
                return SimpleNamespace(embeddings=[SimpleNamespace(values=[1.0, 0.0])])

        class Client:
            models = Models()
            def close(self):
                state['closed'] = True
            def __del__(self):
                self.close()
        return Client()

    def test_embedding_retains_client_until_request_and_closes_it(self):
        from rag_engine.utils import get_embedding
        state = {'closed': False}
        with patch('rag_engine.utils.client', side_effect=lambda: self.provider(state)):
            self.assertEqual(get_embedding('Generic curriculum query'), [1.0, 0.0])
        self.assertTrue(state['closed'])

    def test_generation_retains_client_and_records_success(self):
        from rag_engine.utils import _generate
        from sinag_core.models import TelemetryLog
        state = {'closed': False}
        with patch('rag_engine.utils.client', side_effect=lambda: self.provider(state)):
            self.assertEqual(_generate('lifetime_check', 'Generic curriculum prompt'), 'A draft explanation.')
        self.assertTrue(state['closed'])
        self.assertTrue(TelemetryLog.objects.get().is_success)

    def test_failed_generation_closes_client_and_records_no_success(self):
        from rag_engine.utils import _generate
        from sinag_core.models import TelemetryLog
        state = {'closed': False}
        with patch('rag_engine.utils.client', side_effect=lambda: self.provider(state, failure=True)):
            with self.assertRaises(TimeoutError):
                _generate('lifetime_check', 'Generic curriculum prompt')
        self.assertTrue(state['closed'])
        self.assertFalse(TelemetryLog.objects.get().is_success)
