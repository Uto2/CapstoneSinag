from uuid import uuid4
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import Interaction, UserMastery, QuestAttempt
from . import tests_phase0
from .completion import quest_snapshot, content_version
from .assessment_policy import review_fingerprint


class ReviewedAssessmentTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def approve(self, **changes):
        row = quest_snapshot(self.quest)[0]
        self.step.assessment_metadata = {'purpose': 'independent_assessment', 'support_level': 'none',
            'family_id': 'addition-a', 'subskill_id': 'addition', 'review_status': 'approved',
            'reviewed_by': str(self.teacher.pk), 'reviewed_at': timezone.now().isoformat(),
            **changes}
        row['assessment_metadata'] = self.step.assessment_metadata
        self.step.assessment_metadata['review_fingerprint'] = review_fingerprint(row)
        self.step.save()

    def enable(self):
        self.classroom.mastery_evidence_policy = 'reviewed-first-v3'; self.classroom.save()

    def start(self):
        result = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(result.status_code, 200, result.data)
        return result.data['attempt_id']

    def answer(self, run):
        event = {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'attempt_id': run,
            'step_id': str(self.step.pk), 'completion_item_id': str(self.activity.pk), 'answer': '2'}
        response = self.client.post('/api/v1/bkt/interaction/', event, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        return response, event

    def test_legacy_is_observation_only_and_empty_metadata_keeps_hash(self):
        snapshot = quest_snapshot(self.quest)
        self.assertNotIn('assessment_metadata', snapshot[0])
        self.assertEqual(content_version(snapshot), content_version([{k:v for k,v in row.items() if k != 'assessment_metadata'} for row in snapshot]))
        result, _ = self.answer(self.start())
        self.assertTrue(result.data['mastery_eligible'])
        audit = Interaction.objects.get().evidence_audit
        self.assertFalse(audit['enforced']); self.assertFalse(audit['candidate_eligible'])

    def test_unreviewed_correct_answer_is_graded_but_not_mastery(self):
        self.enable()
        result, _ = self.answer(self.start())
        self.assertTrue(result.data['is_correct']); self.assertFalse(result.data['mastery_eligible'])
        self.assertFalse(UserMastery.objects.exists())

    def test_reviewed_snapshot_counts_and_replay_does_not_repeat(self):
        self.enable(); self.approve()
        result, event = self.answer(self.start())
        self.assertTrue(result.data['mastery_eligible'])
        again = self.client.post('/api/v1/bkt/interaction/', event, format='json')
        self.assertEqual(result.data, again.data)
        self.assertEqual(Interaction.objects.count(), 1)
        self.assertEqual(Interaction.objects.get().evidence_policy_version, 'reviewed-first-v3')

    def test_guided_content_cannot_count_even_with_review_stamp(self):
        self.enable(); self.approve(support_level='worked')
        result, _ = self.answer(self.start())
        self.assertEqual(result.data['evidence_exclusion_reason'], 'scaffolded_assessment')

    def test_edit_invalidates_review_fingerprint(self):
        self.enable(); self.approve()
        self.step.instruction = 'The answer is 2'; self.step.save()
        result, _ = self.answer(self.start())
        self.assertEqual(result.data['evidence_exclusion_reason'], 'unreviewed_assessment')

    def test_other_teacher_review_does_not_authorize_evidence(self):
        self.enable(); self.approve(reviewed_by=str(self.other_teacher.pk))
        result, _ = self.answer(self.start())
        self.assertFalse(result.data['mastery_eligible'])

    def test_editing_family_requires_new_review(self):
        self.enable(); self.approve()
        self.step.assessment_metadata['family_id'] = 'unreviewed-new-family'; self.step.save()
        result, _ = self.answer(self.start())
        self.assertEqual(result.data['evidence_exclusion_reason'], 'unreviewed_assessment')

    def test_malformed_review_time_fails_closed(self):
        from .assessment_policy import reviewed_exclusion
        self.approve()
        for timestamp in [None, 123, [], 'not-a-date', '2026-01-01']:
            row = quest_snapshot(self.quest)[0]
            row['assessment_metadata']['reviewed_at'] = timestamp
            self.assertEqual(reviewed_exclusion(row, self.teacher.pk), 'unreviewed_assessment')

    def test_unanswered_prior_exposure_cannot_count_as_fresh(self):
        self.enable(); self.approve()
        first = self.start()
        QuestAttempt.objects.filter(pk=first).update(state='cancelled')
        result, _ = self.answer(self.start())
        self.assertEqual(result.data['evidence_exclusion_reason'], 'previously_exposed_family')

    def test_policy_change_does_not_reinterpret_in_progress_run(self):
        run = self.start(); self.enable()
        result, _ = self.answer(run)
        self.assertTrue(result.data['mastery_eligible'])
        self.assertFalse(Interaction.objects.get().evidence_audit['enforced'])

    def test_second_step_in_same_family_does_not_add_evidence(self):
        from sinag_core.models import ScaffoldedStep
        self.enable(); self.approve()
        second = ScaffoldedStep.objects.create(problem=self.problem, skill=self.skill, step_order=2, expected_regex='2')
        row = next(row for row in quest_snapshot(self.quest) if row['id'] == second.pk)
        second.assessment_metadata = dict(self.step.assessment_metadata)
        row['assessment_metadata'] = second.assessment_metadata
        second.assessment_metadata['review_fingerprint'] = review_fingerprint(row); second.save()
        run = self.start()
        first, _ = self.answer(run)
        self.assertTrue(first.data['mastery_eligible'])
        self.step = second
        result, _ = self.answer(run)
        self.assertEqual(result.data['evidence_exclusion_reason'], 'repeated_problem_family')
