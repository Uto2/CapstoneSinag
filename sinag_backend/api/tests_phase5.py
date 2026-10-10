from datetime import timedelta
from uuid import uuid4
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import QuestAttempt, Interaction, RewardLedger, Enrollment, ScaffoldedStep, QuestAssignment
from . import tests_phase0


class OfflineLearningBoundaryTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def start(self):
        response = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/', {'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def event(self, run, **changes):
        return {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'attempt_id': run['attempt_id'],
            'content_version': run['content_version'], 'completion_item_id': str(self.activity.pk),
            'step_id': str(self.step.pk), 'answer': '2', **changes}

    def submit(self, event):
        return self.client.post('/api/v1/bkt/interaction/', event, format='json')

    def test_download_contract_binds_version_class_assignment_without_answer_keys(self):
        self.step.expected_display = '2'; self.step.save()
        detail = self.client.get(f'/api/v1/quests/{self.quest.pk}/', {'completion_item_id': str(self.activity.pk)})
        self.assertEqual(detail.status_code, 200)
        run = self.start()
        self.assertEqual(detail.data['content_version'], run['content_version'])
        self.assertEqual(run['class_id'], str(self.classroom.pk))
        self.assertTrue(run['assignment_id'])
        self.assertEqual(run['started_at'], QuestAttempt.objects.get(pk=run['attempt_id']).started_at.isoformat())
        self.assertNotIn('expected_regex', detail.data['problems'][0]['steps'][0])
        self.assertNotIn('expected_display', detail.data['problems'][0]['steps'][0])
        self.assertNotIn('expected_regex', run)

    def test_mismatched_saved_version_cannot_grade_or_reward(self):
        response = self.submit(self.event(self.start(), content_version='different-version'))
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data['code'], 'content_version_mismatch')
        self.assertFalse(Interaction.objects.exists())
        self.assertFalse(RewardLedger.objects.filter(kind='step_completion').exists())

    def test_version_is_part_of_event_identity_and_exact_replay_is_idempotent(self):
        event = self.event(self.start()); first = self.submit(event)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(self.submit(event).data, first.data)
        self.assertEqual(self.submit({**event, 'content_version': 'changed'}).status_code, 409)
        self.assertEqual(Interaction.objects.count(), 1)
        self.assertEqual(RewardLedger.objects.filter(kind='step_completion').count(), 1)

    def test_late_assessment_replay_is_rejected_even_if_device_claims_on_time(self):
        run = self.start(); event = self.event(run)
        QuestAttempt.objects.filter(pk=run['attempt_id']).update(expires_at=timezone.now() - timedelta(seconds=1))
        response = self.submit(event)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['code'], 'attempt_expired')
        self.assertFalse(Interaction.objects.exists())

    def test_practice_delayed_events_have_same_grades_once_and_no_mastery_evidence(self):
        self.start(); self.quest.assignments.update(mode='practice')
        QuestAttempt.objects.all().delete()
        second = ScaffoldedStep.objects.create(problem=self.problem, skill=self.skill, step_order=2, expected_regex='4')
        run = self.start()
        events = [self.event(run, occurred_at=(timezone.now() - timedelta(seconds=2)).isoformat()),
                  self.event(run, step_id=str(second.pk), answer='4')]
        for event in events:
            first = self.submit(event)
            self.assertEqual(first.status_code, 200, first.data)
            self.assertTrue(first.data['is_correct'])
            self.assertFalse(first.data['mastery_eligible'])
            self.assertEqual(self.submit(event).data, first.data)
        self.assertEqual(Interaction.objects.count(), 2)
        self.assertTrue(QuestAttempt.objects.get(pk=run['attempt_id']).completed_at)

    def test_content_edit_after_download_rejects_unreceived_events(self):
        event = self.event(self.start())
        self.step.instruction = 'New instruction'; self.step.save()
        self.assertEqual(self.submit(event).status_code, 400)
        self.assertFalse(Interaction.objects.exists())

    def test_withdrawn_item_rejects_offline_events(self):
        event = self.event(self.start())
        self.activity.status = 'draft'; self.activity.save()
        self.assertEqual(self.submit(event).status_code, 403)
        self.assertFalse(Interaction.objects.exists())

    def test_removed_enrollment_rejects_offline_events(self):
        event = self.event(self.start())
        Enrollment.objects.filter(student=self.student).delete()
        self.assertEqual(self.submit(event).status_code, 403)
        self.assertFalse(Interaction.objects.exists())

    def test_unassigned_run_rejects_offline_events(self):
        event = self.event(self.start())
        QuestAssignment.objects.filter(quest=self.quest).update(is_active=False)
        self.assertEqual(self.submit(event).status_code, 403)
        self.assertFalse(Interaction.objects.exists())

    def test_pre_phase5_event_without_version_keeps_compatible_hash_on_replay(self):
        event = self.event(self.start()); event.pop('content_version')
        first = self.submit(event)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(self.submit(event).data, first.data)
        self.assertEqual(Interaction.objects.count(), 1)
