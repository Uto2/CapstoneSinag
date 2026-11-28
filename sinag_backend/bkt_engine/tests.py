from types import SimpleNamespace
from uuid import uuid4

from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from api.mastery import (
    ASSESSMENT_PASS_SCORE,
    REMEDIATION_FAILURE_THRESHOLD,
    classify_mastery_band,
    mastery_state,
    weak_knowledge_components,
)
from api import tests_phase0
from sinag_core.models import (
    LessonItemProgress,
    MicroSkill,
    Problem,
    QuestAttempt,
    RemediationPlan,
    ScaffoldedStep,
    UserMastery,
    UserMicroSkillMastery,
)


class MasteryBandClassificationTests(SimpleTestCase):
    def test_five_tier_band_boundaries_and_tiered_cap(self):
        self.assertEqual(classify_mastery_band(None)['mastery_band'], 'not_assessed')
        self.assertEqual(classify_mastery_band(0.0)['mastery_band'], 'beginner')
        self.assertEqual(classify_mastery_band(0.399)['mastery_band'], 'beginner')
        self.assertEqual(classify_mastery_band(0.40)['mastery_band'], 'developing')
        self.assertEqual(classify_mastery_band(0.599)['mastery_band'], 'developing')
        self.assertEqual(classify_mastery_band(0.60)['mastery_band'], 'approaching_mastery')
        self.assertEqual(classify_mastery_band(0.799)['mastery_band'], 'approaching_mastery')
        self.assertEqual(classify_mastery_band(0.80)['mastery_band'], 'near_mastery')
        self.assertEqual(classify_mastery_band(0.949)['mastery_band'], 'near_mastery')
        self.assertEqual(classify_mastery_band(0.95)['mastery_band'], 'mastered')
        self.assertEqual(classify_mastery_band(1.0)['mastery_band'], 'mastered')

        # Tiered adaptive mastery above 0.95 without confirmed hard-tier mastery stays Near Mastery.
        unconfirmed = SimpleNamespace(
            p_l=0.97,
            model_version='bkt-tiered-v1',
            is_mastered=False,
            consecutive_failures=0,
        )
        state = mastery_state(unconfirmed)
        self.assertFalse(state['is_mastered'])
        self.assertEqual(state['mastery_band'], 'near_mastery')
        self.assertEqual(state['mastery_band_label'], 'Near Mastery')

    def test_default_slip_rate_020_softens_misses_while_preserving_mastery_and_remediation(self):
        from bkt_engine.utils import update_bkt_probability

        self.assertAlmostEqual(UserMastery._meta.get_field('p_s').default, 0.2)
        # Starting near 77% displayed (p_l=0.73) on 4-choice MC (p_g=0.25):
        # 1 miss drops to ~0.477 (~50% displayed), 3 consecutive misses drop to ~0.183 (~19% displayed, Beginner).
        p = 0.73
        p = update_bkt_probability(p, 0.1, 0.2, 0.25, False)
        self.assertAlmostEqual(p, 0.4770, places=3)
        p = update_bkt_probability(p, 0.1, 0.2, 0.25, False)
        p = update_bkt_probability(p, 0.1, 0.2, 0.25, False)
        self.assertAlmostEqual(p, 0.1831, places=3)
        self.assertEqual(classify_mastery_band(p)['mastery_band'], 'beginner')

        # Fresh student (p_l=0.30) getting 3/3 on 4-choice MC still crosses the 0.95 mastery gate.
        fresh = 0.30
        for _ in range(3):
            fresh = update_bkt_probability(fresh, 0.1, 0.2, 0.25, True)
        self.assertGreaterEqual(fresh, 0.95)


class OptionAOneTakeRemediationTests(APITestCase):
    def setUp(self):
        tests_phase0.PhaseZeroBoundaryTests.setUp(self)
        self.kc_weak = MicroSkill.objects.create(
            skill=self.skill,
            code='g7_t1_add_weak',
            name='Carry over addition',
            sort_order=1,
        )
        self.kc_strong = MicroSkill.objects.create(
            skill=self.skill,
            code='g7_t1_add_strong',
            name='Basic single-digit addition',
            sort_order=2,
        )
        # Build a 5-problem fixed-mode quiz: 2 problems on kc_weak, 3 on kc_strong.
        self.step.micro_skill = self.kc_weak
        self.step.save(update_fields=['micro_skill'])
        self.steps = [self.step]
        for idx in range(2, 6):
            prob = Problem.objects.create(quest=self.quest, text=f'{idx} + 1')
            step = ScaffoldedStep.objects.create(
                problem=prob,
                skill=self.skill,
                micro_skill=self.kc_weak if idx == 2 else self.kc_strong,
                step_order=1,
                instruction='Add the numbers.',
                expected_regex=f'^{idx + 1}$',
                expected_display=str(idx + 1),
            )
            self.steps.append(step)

    def _start_quiz(self, *, practice=False):
        self.client.force_authenticate(self.student)
        body = {'completion_item_id': str(self.activity.pk)}
        if practice:
            body['practice'] = True
        response = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/', body, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        return response.data['attempt_id']

    def _submit_step(self, attempt_id, step, answer, *, completion_item_id=None, event_id=None):
        payload = {
            'event_id': event_id or str(uuid4()),
            'occurred_at': timezone.now().isoformat(),
            'step_id': str(step.pk),
            'attempt_id': attempt_id,
            'answer': answer,
        }
        if completion_item_id is not None:
            payload['completion_item_id'] = str(completion_item_id)
        return self.client.post('/api/v1/bkt/interaction/', payload, format='json'), payload

    def _create_extra_topic_quiz(self, name, offset):
        from sinag_core.models import LessonItem, QuestLine

        quest = QuestLine.objects.create(
            skill=self.skill,
            name=name,
            created_by=self.teacher,
            assigned_class=self.classroom,
            delivery_mode='fixed',
        )
        steps = []
        for idx in range(1, 6):
            val = offset + idx
            prob = Problem.objects.create(quest=quest, text=f'{val} + 1')
            step = ScaffoldedStep.objects.create(
                problem=prob,
                skill=self.skill,
                micro_skill=self.kc_weak if idx <= 2 else self.kc_strong,
                step_order=1,
                instruction='Add the numbers.',
                expected_regex=f'^{val + 1}$',
                expected_display=str(val + 1),
            )
            steps.append(step)
        item = LessonItem.objects.create(
            module=self.module,
            title=name,
            type='activity',
            quest=quest,
            status='published',
            order=10 + offset,
        )
        return quest, item, steps

    def _start_item_quiz(self, quest, item, *, practice=False):
        self.client.force_authenticate(self.student)
        body = {'completion_item_id': str(item.pk)}
        if practice:
            body['practice'] = True
        response = self.client.post(f'/api/v1/quests/{quest.pk}/start/', body, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        return response.data['attempt_id']

    def test_three_consecutive_fails_trigger_remediation_only_on_third_finalization_and_tracks_kcs(self):
        self.assertEqual(ASSESSMENT_PASS_SCORE, 0.70)
        self.assertEqual(REMEDIATION_FAILURE_THRESHOLD, 3)

        # Fail #1: 3/5 = 60% < 70% -> consecutive_failures becomes 1, NO RemediationPlan yet.
        attempt_id = self._start_quiz()
        for idx, step in enumerate(self.steps[2:], start=3):
            res, _ = self._submit_step(attempt_id, step, str(idx + 1), completion_item_id=self.activity.pk)
            self.assertEqual(res.status_code, 200, res.data)
            self.assertTrue(res.data['is_correct'])
            self.assertFalse(res.data['needs_remedial'])
            self.assertFalse(res.data['completion']['quest_complete'])

        wrong1, _ = self._submit_step(attempt_id, self.steps[0], '999', completion_item_id=self.activity.pk)
        self.assertEqual(wrong1.status_code, 200, wrong1.data)
        self.assertFalse(wrong1.data['is_correct'])
        self.assertFalse(wrong1.data['needs_remedial'])
        self.assertFalse(wrong1.data['completion']['quest_complete'])
        self.assertEqual(wrong1.data['consecutive_failures'], 0)
        self.assertEqual(RemediationPlan.objects.count(), 0)

        last_res, last_event = self._submit_step(attempt_id, self.steps[1], '999', completion_item_id=self.activity.pk)
        self.assertEqual(last_res.status_code, 200, last_res.data)
        self.assertTrue(last_res.data['completion']['quest_complete'])
        self.assertFalse(last_res.data['is_mastered'])
        self.assertFalse(last_res.data['needs_remedial'])
        self.assertFalse(last_res.data['completion']['remediation_triggered'])
        self.assertFalse(last_res.data['completion']['assessment_passed'])
        self.assertAlmostEqual(last_res.data['assessment_score'], 0.6, places=4)
        self.assertEqual(last_res.data['consecutive_failures'], 1)
        self.assertIsNone(last_res.data['remediation_plan_id'])
        self.assertEqual(RemediationPlan.objects.count(), 0)

        # Replay of final event is strictly idempotent (does not increment failures).
        replay = self.client.post('/api/v1/bkt/interaction/', last_event, format='json')
        self.assertEqual(replay.status_code, 200)
        self.assertEqual(replay.data, last_res.data)
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 1)

        # KC-level BKT updated both micro-skills and ranks kc_weak weakest-first.
        kcs = weak_knowledge_components(self.student, self.skill)
        self.assertEqual(len(kcs), 2)
        self.assertEqual(kcs[0]['code'], 'g7_t1_add_weak')
        self.assertEqual(kcs[0]['observations'], 2)
        self.assertEqual(kcs[0]['consecutive_errors'], 2)
        self.assertTrue(kcs[0]['needs_support'])
        self.assertEqual(kcs[1]['code'], 'g7_t1_add_strong')
        self.assertEqual(kcs[1]['observations'], 3)
        self.assertEqual(kcs[1]['consecutive_errors'], 0)
        self.assertLess(kcs[0]['p_l'], kcs[1]['p_l'])

        # Fail #2 (fresh quiz via topic session): consecutive_failures becomes 2, still NO RemediationPlan.
        q2, item2, steps2 = self._create_extra_topic_quiz('Quiz 2', 20)
        session = self.client.post(f'/api/v1/topics/{self.skill.pk}/entry/').data['session_id']
        run2 = self.client.post(f'/api/v1/topic-sessions/{session}/', {'action': 'next'}, format='json').data
        self.assertEqual(run2['quest_id'], str(q2.pk))
        for step in steps2:
            res2, _ = self._submit_step(run2['attempt_id'], step, '999', completion_item_id=item2.pk)
            self.assertEqual(res2.status_code, 200, res2.data)
        self.assertEqual(res2.data['consecutive_failures'], 2)
        self.assertFalse(res2.data['needs_remedial'])
        self.assertEqual(RemediationPlan.objects.count(), 0)

        # Fail #3 (fresh quiz via topic session): consecutive_failures reaches 3 -> RemediationPlan auto-created.
        q3, item3, steps3 = self._create_extra_topic_quiz('Quiz 3', 40)
        run3 = self.client.post(f'/api/v1/topic-sessions/{session}/', {'action': 'next'}, format='json').data
        self.assertEqual(run3['quest_id'], str(q3.pk))
        for step in steps3:
            res3, last_event3 = self._submit_step(run3['attempt_id'], step, '999', completion_item_id=item3.pk)
            self.assertEqual(res3.status_code, 200, res3.data)
        self.assertTrue(res3.data['completion']['quest_complete'])
        self.assertTrue(res3.data['needs_remedial'])
        self.assertTrue(res3.data['completion']['remediation_triggered'])
        self.assertEqual(res3.data['consecutive_failures'], 3)
        self.assertIsNotNone(res3.data['remediation_plan_id'])
        self.assertEqual(RemediationPlan.objects.count(), 1)

        # Replay on 3rd fail does not duplicate plan or bump counter past 3.
        replay3 = self.client.post('/api/v1/bkt/interaction/', last_event3, format='json')
        self.assertEqual(replay3.status_code, 200)
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 3)
        self.assertEqual(RemediationPlan.objects.count(), 1)

        # Auto-created plan stays unreleased (awaiting teacher) and carries the clear 3-failure label.
        plan = RemediationPlan.objects.get()
        self.assertEqual(plan.origin, 'assessment_review')
        self.assertIsNone(plan.released_at)
        self.assertEqual(plan.generation_metadata['consecutive_failures'], 3)
        self.assertEqual(plan.generation_metadata['remedial_reason_label'], 'Remedial required — 3 consecutive failures')
        self.assertFalse(plan.generation_metadata['requested_by_student'])

        # Teacher remediation API surfaces BKT diagnostics, weak KCs, and clear 3-failure label.
        self.client.force_authenticate(self.teacher)
        plan_res = self.client.get(f'/api/v1/remediations/{plan.pk}/')
        self.assertEqual(plan_res.status_code, 200, plan_res.data)
        self.assertEqual(plan_res.data['state'], 'awaiting_teacher')
        self.assertEqual(plan_res.data['consecutive_failures'], 3)
        self.assertEqual(plan_res.data['remedial_reason_label'], 'Remedial required — 3 consecutive failures')
        self.assertFalse(plan_res.data['requested_by_student'])
        self.assertIsNotNone(plan_res.data['mastery_before_p_l'])
        self.assertEqual(plan_res.data['weak_kcs'][0]['code'], 'g7_t1_add_weak')

    def test_pass_at_or_above_70_resets_consecutive_failures_without_remediation(self):
        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=0.30, consecutive_failures=2)
        attempt_id = self._start_quiz()

        # 1 wrong, 4 right -> 4/5 = 80% >= 70% (still below 95% mastery).
        answers = ['999', '3', '4', '5', '6']
        last_res = None
        for step, answer in zip(self.steps, answers):
            last_res, _ = self._submit_step(attempt_id, step, answer, completion_item_id=self.activity.pk)
            self.assertEqual(last_res.status_code, 200, last_res.data)

        self.assertTrue(last_res.data['completion']['quest_complete'])
        self.assertFalse(last_res.data['needs_remedial'])
        self.assertFalse(last_res.data['completion']['remediation_triggered'])
        self.assertTrue(last_res.data['completion']['assessment_passed'])
        self.assertAlmostEqual(last_res.data['assessment_score'], 0.8, places=4)
        self.assertEqual(last_res.data['consecutive_failures'], 0)
        self.assertIsNone(last_res.data['remediation_plan_id'])
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 0)
        self.assertEqual(RemediationPlan.objects.count(), 0)

    def test_already_mastered_student_does_not_trigger_remediation_and_resets_counter(self):
        # Single-question check where mastery remains >= 0.95 after one slip.
        for step in self.steps[1:]:
            step.problem.delete()
        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=0.999, consecutive_failures=1)
        attempt_id = self._start_quiz()
        res, _ = self._submit_step(attempt_id, self.step, '999', completion_item_id=self.activity.pk)
        self.assertEqual(res.status_code, 200, res.data)
        self.assertTrue(res.data['is_mastered'])
        self.assertFalse(res.data['needs_remedial'])
        self.assertTrue(res.data['completion']['assessment_passed'])
        self.assertEqual(res.data['consecutive_failures'], 0)
        self.assertEqual(RemediationPlan.objects.count(), 0)

    def test_practice_mode_never_triggers_remediation_or_mutates_failures(self):
        LessonItemProgress.objects.create(student=self.student, item=self.activity)
        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=0.35, consecutive_failures=0)
        attempt_id = self._start_quiz(practice=True)

        # Miss every question first, then answer correctly to complete practice.
        for idx, step in enumerate(self.steps, start=1):
            wrong, _ = self._submit_step(attempt_id, step, '999', completion_item_id=self.activity.pk)
            self.assertEqual(wrong.status_code, 200, wrong.data)
            self.assertFalse(wrong.data['needs_remedial'])
            right, _ = self._submit_step(attempt_id, step, str(idx + 1), completion_item_id=self.activity.pk)
            self.assertEqual(right.status_code, 200, right.data)
            self.assertFalse(right.data['needs_remedial'])

        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 0)
        self.assertEqual(UserMicroSkillMastery.objects.filter(user=self.student).count(), 0)
        self.assertEqual(RemediationPlan.objects.count(), 0)

    def test_remediation_practice_ignored_and_followup_pass_snapshots_mastery_after(self):
        from sinag_core.models import LessonItem

        # 1. Student fails 3rd consecutive quiz (0/5) -> plan auto-created.
        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=0.30, consecutive_failures=2)
        attempt_id = self._start_quiz()
        for step in self.steps:
            res, _ = self._submit_step(attempt_id, step, '999', completion_item_id=self.activity.pk)
            self.assertEqual(res.status_code, 200, res.data)
        plan = RemediationPlan.objects.get()
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 3)

        # While waiting for teacher approval, reading lessons remain accessible while other new quizzes stay blocked.
        note_item = LessonItem.objects.create(
            module=self.module, title='Addition Notes', type='note', content={'body': 'Review carry over.'}, status='published', order=99
        )
        extra_quest, extra_item, _ = self._create_extra_topic_quiz('Blocked Quiz While Pending', 80)
        self.client.force_authenticate(self.student)
        mod_res = self.client.get(f'/api/v1/modules/{self.module.pk}/')
        self.assertEqual(mod_res.status_code, 200, mod_res.data)
        self.assertIn(str(note_item.pk), [row['id'] for row in mod_res.data['items']])
        note_complete = self.client.post(f'/api/v1/items/{note_item.pk}/complete/', {}, format='json')
        self.assertIn(note_complete.status_code, (200, 201), note_complete.data)
        blocked_res = self.client.post(
            f'/api/v1/quests/{extra_quest.pk}/start/',
            {'completion_item_id': str(extra_item.pk)},
            format='json',
        )
        self.assertEqual(blocked_res.status_code, 403, blocked_res.data)
        self.assertEqual(blocked_res.data['code'], 'pending_remediation')

        # 2. Teacher submits, approves, and releases practice + follow-up drafts.
        self.client.force_authenticate(self.teacher)
        drafts = self.client.post(f'/api/v1/remediations/{plan.pk}/submit-drafts/', {
            'practice': {
                'quest_name': 'Practice',
                'problem_text': '10 + 11',
                'steps': [{'instruction': 'Add.', 'answer_plain': '21'}],
            },
            'followup': {
                'quest_name': 'Follow-up',
                'problem_text': '12 + 13',
                'steps': [{'instruction': 'Add.', 'answer_plain': '25'}],
            },
        }, format='json')
        self.assertEqual(drafts.status_code, 200, drafts.data)
        for row in drafts.data['drafts'].values():
            approve = self.client.post(f"/api/v1/teacher/review-queue/{row['queue_id']}/approve/", {}, format='json')
            self.assertEqual(approve.status_code, 200, approve.data)
        released = self.client.post(f'/api/v1/remediations/{plan.pk}/release/', {}, format='json')
        self.assertEqual(released.status_code, 200, released.data)

        # 3. Student completes practice with a wrong answer -> must NOT change consecutive_failures or create new plan.
        self.client.force_authenticate(self.student)
        p_info = released.data['practice']
        p_start = self.client.post(f"/api/v1/quests/{p_info['quest_id']}/start/", {'assignment_id': p_info['id']}, format='json')
        self.assertEqual(p_start.status_code, 200, p_start.data)
        p_step = ScaffoldedStep.objects.filter(problem__quest_id=p_info['quest_id']).first()
        p_res, _ = self._submit_step(p_start.data['attempt_id'], p_step, '0')
        self.assertEqual(p_res.status_code, 200, p_res.data)
        self.assertFalse(p_res.data['needs_remedial'])
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 3)
        self.assertEqual(RemediationPlan.objects.count(), 1)

        # 4. Student passes follow-up -> mastery_after_p_l snapshotted, consecutive_failures reset to 0, other quizzes unlock.
        f_info = released.data['followup']
        f_start = self.client.post(f"/api/v1/quests/{f_info['quest_id']}/start/", {'assignment_id': f_info['id']}, format='json')
        self.assertEqual(f_start.status_code, 200, f_start.data)
        f_step = ScaffoldedStep.objects.filter(problem__quest_id=f_info['quest_id']).first()
        f_res, _ = self._submit_step(f_start.data['attempt_id'], f_step, '25')
        self.assertEqual(f_res.status_code, 200, f_res.data)
        self.assertTrue(f_res.data['completion']['assessment_passed'])
        self.assertFalse(f_res.data['needs_remedial'])
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 0)

        plan.refresh_from_db()
        self.assertIsNotNone(plan.generation_metadata.get('mastery_after_p_l'))
        self.assertTrue(plan.generation_metadata.get('followup_passed'))
        self.assertAlmostEqual(plan.generation_metadata['followup_assessment_score'], 1.0, places=4)

        # Completing remediation unlocks the next fresh topic quiz via topic session.
        session = self.client.post(f'/api/v1/topics/{self.skill.pk}/entry/').data['session_id']
        unblocked = self.client.post(f'/api/v1/topic-sessions/{session}/', {'action': 'next'}, format='json')
        self.assertEqual(unblocked.status_code, 200, unblocked.data)
        self.assertEqual(unblocked.data['status'], 'ready')
        self.assertEqual(unblocked.data['quest_id'], str(extra_quest.pk))

    def test_teacher_approving_ai_followup_quiz_immediately_unblocks_student_after_fail(self):
        from unittest.mock import patch
        from api.ai_jobs import process_one
        from api.mastery_followup import KIND
        from sinag_core.models import AIDraftJob, LessonReviewQueue

        # 1. Student fails 3rd consecutive quiz (0/5) -> both unreleased RemediationPlan and mastery_followup job exist.
        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=0.30, consecutive_failures=2)
        attempt_id = self._start_quiz()
        for step in self.steps:
            res, _ = self._submit_step(attempt_id, step, '999', completion_item_id=self.activity.pk)
            self.assertEqual(res.status_code, 200, res.data)

        plan = RemediationPlan.objects.get()
        self.assertIsNone(plan.released_at)
        self.assertEqual(AIDraftJob.objects.filter(source_attempt_id=attempt_id, kind=KIND).count(), 1)

        # Before teacher approval, student sees awaiting_teacher (remedial_required) on topic entry.
        before_entry = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(before_entry.status_code, 200, before_entry.data)
        self.assertEqual(before_entry.data['status'], 'awaiting_teacher')
        self.assertEqual(before_entry.data['awaiting_kind'], 'remedial_required')

        # 2. AI worker generates follow-up quiz draft for teacher review.
        generated_quiz = {
            'quest_name': 'Remedial Addition Check',
            'problems': [
                {
                    'problem_text': '15 + 14 = ?',
                    'steps': [{
                        'instruction': 'Add the numbers.',
                        'step_type': 'multiple_choice',
                        'options': ['29', '27', '28', '30'],
                        'answer_plain': '29',
                    }],
                },
            ],
        }
        with patch('rag_engine.utils.generate_quiz_item', return_value=generated_quiz):
            self.assertTrue(process_one(kind=KIND))
        job = AIDraftJob.objects.get(source_attempt_id=attempt_id, kind=KIND)
        self.assertEqual(job.status, 'succeeded', job.last_error)
        queue = LessonReviewQueue.objects.get(pk=job.payload['queue_id'])

        # Still awaiting teacher approval before teacher clicks Approve.
        self.assertEqual(self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/').data['status'], 'awaiting_teacher')

        # 3. Teacher approves the AI-generated quiz in Review Queue.
        self.client.force_authenticate(self.teacher)
        approve = self.client.post(f'/api/v1/teacher/review-queue/{queue.pk}/approve/')
        self.assertEqual(approve.status_code, 200, approve.data)

        # 4. Student immediately sees ready quiz on /topics/<skill>/entry/, /results/, and /remediations/.
        self.client.force_authenticate(self.student)
        after_entry = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(after_entry.status_code, 200, after_entry.data)
        self.assertEqual(after_entry.data['status'], 'start')
        self.assertEqual(after_entry.data['quest_id'], approve.data['quest_id'])
        self.assertIsNotNone(after_entry.data.get('assignment_id'))

        report = self.client.get(f'/api/v1/quests/{self.quest.pk}/results/', {'attempt_id': attempt_id})
        self.assertEqual(report.status_code, 200, report.data)
        self.assertEqual(report.data['mastery_followup']['status'], 'ready')
        self.assertEqual(report.data['next_activity']['route'], '/quest/quiz')

        plan.refresh_from_db()
        self.assertIsNotNone(plan.released_at)
        self.assertEqual(str(plan.followup_assignment_id), after_entry.data['assignment_id'])
        rem_res = self.client.get(f'/api/v1/remediations/{plan.pk}/')
        self.assertEqual(rem_res.status_code, 200, rem_res.data)
        self.assertEqual(rem_res.data['state'], 'followup_ready')
        self.assertTrue(rem_res.data['followup']['available'])

        # 5. Student starts via topic-sessions AND then quiz.tsx calls /quests/<id>/start/ to resume
        # (reproduces the double-start flow where exposed_questions previously flagged the follow-up's own snapshot).
        session_res = self.client.post(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(session_res.status_code, 200, session_res.data)
        next_res = self.client.post(f"/api/v1/topic-sessions/{session_res.data['session_id']}/", {'action': 'next'}, format='json')
        self.assertEqual(next_res.status_code, 200, next_res.data)
        self.assertEqual(next_res.data['status'], 'ready')

        # Re-calling /start/ while in_progress must cleanly resume the bound attempt without 400.
        start = self.client.post(
            f"/api/v1/quests/{after_entry.data['quest_id']}/start/",
            {'assignment_id': after_entry.data['assignment_id']},
            format='json',
        )
        self.assertEqual(start.status_code, 200, start.data)
        self.assertEqual(start.data['attempt_id'], next_res.data['attempt_id'])
        f_step = ScaffoldedStep.objects.filter(problem__quest_id=after_entry.data['quest_id']).first()
        done, _ = self._submit_step(start.data['attempt_id'], f_step, '29')
        self.assertEqual(done.status_code, 200, done.data)
        self.assertTrue(done.data['completion']['assessment_passed'])
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 0)
        plan.refresh_from_db()
        self.assertIsNotNone(plan.generation_metadata.get('mastery_after_p_l'))

    def test_common_baseline_fixed_quiz_served_before_adaptive_pool(self):
        from sinag_core.models import LessonItem, QuestLine

        # Create an adaptive pool ordered EARLIER than the fixed common baseline quiz.
        adaptive_quest = QuestLine.objects.create(
            skill=self.skill,
            name='Adaptive Pool',
            created_by=self.teacher,
            assigned_class=self.classroom,
            delivery_mode='adaptive',
        )
        p = Problem.objects.create(quest=adaptive_quest, text='50 + 50')
        ScaffoldedStep.objects.create(
            problem=p, skill=self.skill, step_order=1, instruction='Add.', expected_regex='^100$', expected_display='100',
        )
        LessonItem.objects.create(
            module=self.module, title='Adaptive Pool', type='activity', quest=adaptive_quest, status='published', order=0,
        )
        self.activity.order = 5
        self.activity.save(update_fields=['order'])

        self.client.force_authenticate(self.student)
        # Step 1: Common baseline fixed quiz is ALWAYS served first.
        entry1 = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(entry1.status_code, 200, entry1.data)
        self.assertEqual(entry1.data['quest_id'], str(self.quest.pk))
        self.assertEqual(entry1.data['delivery_mode'], 'fixed')

        # Complete baseline (not yet mastered, 1st fail < 3) -> Step 2: Adaptive pool served next.
        attempt_id = self._start_quiz()
        for step in self.steps:
            self._submit_step(attempt_id, step, '999', completion_item_id=self.activity.pk)
        entry2 = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(entry2.status_code, 200, entry2.data)
        self.assertEqual(entry2.data['status'], 'start')
        self.assertEqual(entry2.data['quest_id'], str(adaptive_quest.pk))
        self.assertEqual(entry2.data['delivery_mode'], 'adaptive')

    def test_exhausted_question_bank_without_three_failures_requests_additional_mastery_questions_not_remediation(self):
        from api.mastery_followup import KIND
        from sinag_core.models import AIDraftJob

        # Student fails only once (1 < 3) and there are no other unseen quizzes in the bank.
        attempt_id = self._start_quiz()
        for step in self.steps:
            res, _ = self._submit_step(attempt_id, step, '999', completion_item_id=self.activity.pk)
            self.assertEqual(res.status_code, 200, res.data)

        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 1)
        self.assertEqual(RemediationPlan.objects.count(), 0)
        self.assertEqual(AIDraftJob.objects.filter(source_attempt_id=attempt_id, kind=KIND).count(), 1)

        entry = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(entry.status_code, 200, entry.data)
        self.assertEqual(entry.data['status'], 'awaiting_teacher')
        self.assertEqual(entry.data['awaiting_kind'], 'additional_mastery_questions')

    def test_remediation_followup_completion_unlocks_other_quizzes_even_if_followup_scored_below_70(self):
        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=0.30, consecutive_failures=2)
        attempt_id = self._start_quiz()
        for step in self.steps:
            self._submit_step(attempt_id, step, '999', completion_item_id=self.activity.pk)
        plan = RemediationPlan.objects.get()

        self.client.force_authenticate(self.teacher)
        drafts = self.client.post(f'/api/v1/remediations/{plan.pk}/submit-drafts/', {
            'practice': {'quest_name': 'Practice', 'problem_text': '10 + 11', 'steps': [{'instruction': 'Add.', 'answer_plain': '21'}]},
            'followup': {'quest_name': 'Follow-up', 'problem_text': '12 + 13', 'steps': [{'instruction': 'Add.', 'answer_plain': '25'}]},
        }, format='json')
        for row in drafts.data['drafts'].values():
            self.client.post(f"/api/v1/teacher/review-queue/{row['queue_id']}/approve/", {}, format='json')
        released = self.client.post(f'/api/v1/remediations/{plan.pk}/release/', {}, format='json').data

        # Finish practice + fail follow-up (<70%).
        self.client.force_authenticate(self.student)
        p_start = self.client.post(f"/api/v1/quests/{released['practice']['quest_id']}/start/", {'assignment_id': released['practice']['id']}, format='json')
        p_step = ScaffoldedStep.objects.filter(problem__quest_id=released['practice']['quest_id']).first()
        self._submit_step(p_start.data['attempt_id'], p_step, '21')

        f_start = self.client.post(f"/api/v1/quests/{released['followup']['quest_id']}/start/", {'assignment_id': released['followup']['id']}, format='json')
        f_step = ScaffoldedStep.objects.filter(problem__quest_id=released['followup']['quest_id']).first()
        f_res, _ = self._submit_step(f_start.data['attempt_id'], f_step, '999')
        self.assertEqual(f_res.status_code, 200, f_res.data)
        self.assertFalse(f_res.data['completion']['assessment_passed'])
        self.assertFalse(f_res.data['needs_remedial'])
        # Streak resets to 1 (fresh streak) instead of immediately re-triggering remediation.
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 1)
        self.assertEqual(RemediationPlan.objects.count(), 1)

        # Another fresh quiz is now unlocked!
        extra_quest, _, _ = self._create_extra_topic_quiz('Unlocked Next Quiz', 120)
        session = self.client.post(f'/api/v1/topics/{self.skill.pk}/entry/').data['session_id']
        next_run = self.client.post(f'/api/v1/topic-sessions/{session}/', {'action': 'next'}, format='json')
        self.assertEqual(next_run.status_code, 200, next_run.data)
        self.assertEqual(next_run.data['status'], 'ready')
        self.assertEqual(next_run.data['quest_id'], str(extra_quest.pk))

    def test_three_part_remedial_package_generation_approval_and_completion(self):
        from unittest.mock import patch

        # 1. Student fails 3rd consecutive quiz -> automatic RemediationPlan created (no manual request needed).
        self.student.student_id_number = '000000000000'
        self.student.save(update_fields=['student_id_number'])
        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=0.25, consecutive_failures=2)
        attempt_id = self._start_quiz()
        for step in self.steps:
            self._submit_step(attempt_id, step, '999', completion_item_id=self.activity.pk)
        plan = RemediationPlan.objects.get()
        self.assertEqual(plan.generation_metadata['remedial_reason_label'], 'Remedial required — 3 consecutive failures')

        # Teacher Review Queue summary immediately highlights the student's LRN awaiting remedial approval.
        self.client.force_authenticate(self.teacher)
        summary = self.client.get('/api/v1/teacher/review-queue/summary/', {'remedial_status': 'pending'})
        self.assertEqual(summary.status_code, 200, summary.data)
        self.assertEqual(summary.data['pending_remedials'], 1)
        self.assertEqual(summary.data['total_pending'], 1)
        self.assertEqual(len(summary.data['remedial_plans']), 1)
        self.assertEqual(summary.data['remedial_plans'][0]['student_lrn'], '000000000000')
        self.assertEqual(
            summary.data['remedial_plans'][0]['remedial_reason_label'],
            'Remedial required — 3 consecutive failures',
        )

        # 2. Teacher clicks Generate 3-part remedial -> AI drafts:
        #    (1) Targeted mini-lesson explanation
        #    (2) 2 scaffolded guided practice problems
        #    (3) 4 fresh unseen multiple-choice follow-up quiz questions
        practice_payload = {
            'quest_name': 'Guided Carry-Over Practice',
            'problems': [
                {
                    'problem_text': 'Add 18 + 7 step by step.',
                    'steps': [
                        {'instruction': 'Add the ones: 8 + 7.', 'step_type': 'text_input', 'answer_plain': '15'},
                        {'instruction': 'Add the tens and ones: 10 + 15.', 'step_type': 'text_input', 'answer_plain': '25'},
                    ],
                },
                {
                    'problem_text': 'Add 26 + 9 step by step.',
                    'steps': [
                        {'instruction': 'Add the ones: 6 + 9.', 'step_type': 'text_input', 'answer_plain': '15'},
                        {'instruction': 'Combine 20 + 15.', 'step_type': 'text_input', 'answer_plain': '35'},
                    ],
                },
            ],
        }
        followup_payload = {
            'quest_name': 'Fresh Remedial Check',
            'problems': [
                {
                    'problem_text': f'Compute {10 + i * 5} + {7 + i}.',
                    'steps': [{
                        'instruction': 'Select the sum.',
                        'step_type': 'multiple_choice',
                        'options': [str(17 + i * 6), str(16 + i * 6), str(18 + i * 6), str(19 + i * 6)],
                        'answer_plain': str(17 + i * 6),
                    }],
                }
                for i in range(4)
            ],
        }

        self.client.force_authenticate(self.teacher)
        with (
            patch('rag_engine.utils.generate_quiz_item', side_effect=[practice_payload, followup_payload]) as mock_quiz,
            patch('rag_engine.utils.generate_remedial_lesson', return_value='**Quick Recap:** Always carry 1 ten when the ones sum to 10 or more.') as mock_lesson,
        ):
            gen_res = self.client.post(f'/api/v1/remediations/{plan.pk}/generate-drafts/', {}, format='json')
        self.assertEqual(gen_res.status_code, 200, gen_res.data)
        self.assertEqual(mock_quiz.call_count, 2)
        self.assertEqual(mock_lesson.call_count, 1)

        # Verify targeted arguments (2 scaffolded practice + 4 fresh MC follow-up + weak micro-skill focus).
        prac_kwargs = mock_quiz.call_args_list[0].kwargs
        foll_kwargs = mock_quiz.call_args_list[1].kwargs
        self.assertEqual(prac_kwargs['purpose'], 'practice')
        self.assertEqual(prac_kwargs['question_count'], 2)
        self.assertEqual(prac_kwargs['question_format'], 'scaffolded')
        self.assertIn('Carry over addition', prac_kwargs['focus_context'])
        self.assertEqual(foll_kwargs['purpose'], 'followup')
        self.assertEqual(foll_kwargs['question_count'], 5)
        self.assertEqual(foll_kwargs['question_format'], 'multiple_choice')
        self.assertIn('Add 18 + 7 step by step.', foll_kwargs['avoid_problems'])

        # Explanation + both multi-problem drafts are present on the plan.
        self.assertIn('Quick Recap', gen_res.data['explanation'])
        self.assertEqual(len(gen_res.data['drafts']['practice']['payload']['problems']), 2)
        self.assertEqual(len(gen_res.data['drafts']['followup']['payload']['problems']), 4)

        # 3. Teacher approves both multi-problem drafts and releases the plan cleanly.
        for row in gen_res.data['drafts'].values():
            approve = self.client.post(f"/api/v1/teacher/review-queue/{row['queue_id']}/approve/", {}, format='json')
            self.assertEqual(approve.status_code, 200, approve.data)
        released = self.client.post(f'/api/v1/remediations/{plan.pk}/release/', {}, format='json')
        self.assertEqual(released.status_code, 200, released.data)

        # 4. Student sees explanation + finishes 2-problem guided practice + 4-question fresh remedial quiz.
        self.client.force_authenticate(self.student)
        student_plan = self.client.get(f'/api/v1/remediations/{plan.pk}/').data
        self.assertIn('Quick Recap', student_plan['explanation'])

        p_start = self.client.post(
            f"/api/v1/quests/{released.data['practice']['quest_id']}/start/",
            {'assignment_id': released.data['practice']['id']},
            format='json',
        )
        self.assertEqual(p_start.status_code, 200, p_start.data)
        p_steps = list(ScaffoldedStep.objects.filter(problem__quest_id=released.data['practice']['quest_id']).order_by('problem__pk', 'step_order'))
        self.assertEqual(len(p_steps), 4)
        for st in p_steps:
            res, _ = self._submit_step(p_start.data['attempt_id'], st, st.expected_display)
            self.assertEqual(res.status_code, 200, res.data)

        f_start = self.client.post(
            f"/api/v1/quests/{released.data['followup']['quest_id']}/start/",
            {'assignment_id': released.data['followup']['id']},
            format='json',
        )
        self.assertEqual(f_start.status_code, 200, f_start.data)
        f_steps = list(ScaffoldedStep.objects.filter(problem__quest_id=released.data['followup']['quest_id']).order_by('problem__pk', 'step_order'))
        self.assertEqual(len(f_steps), 4)
        for st in f_steps:
            res, _ = self._submit_step(f_start.data['attempt_id'], st, st.expected_display)
            self.assertEqual(res.status_code, 200, res.data)
        self.assertTrue(res.data['completion']['assessment_passed'])
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 0)

    def test_reject_and_regenerate_remedial_replaces_only_rejected_part_with_fresh_questions(self):
        from unittest.mock import patch

        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=0.25, consecutive_failures=2)
        attempt_id = self._start_quiz()
        for step in self.steps:
            self._submit_step(attempt_id, step, '999', completion_item_id=self.activity.pk)
        plan = RemediationPlan.objects.get()

        initial_practice = {
            'quest_name': 'Practice v1',
            'problems': [{
                'problem_text': 'Add 14 + 8 step by step.',
                'steps': [{'instruction': 'Compute.', 'step_type': 'text_input', 'answer_plain': '22'}],
            }],
        }
        rejected_followup = {
            'quest_name': 'Bad Followup v1',
            'problems': [{
                'problem_text': 'Compute 30 + 17.',
                'steps': [{'instruction': 'Pick.', 'step_type': 'multiple_choice', 'options': ['47', '46', '48', '45'], 'answer_plain': '47'}],
            }],
        }
        replacement_followup = {
            'quest_name': 'Fresh Followup v2',
            'problems': [{
                'problem_text': 'Compute 42 + 19.',
                'steps': [{'instruction': 'Pick.', 'step_type': 'multiple_choice', 'options': ['61', '60', '62', '59'], 'answer_plain': '61'}],
            }],
        }

        self.client.force_authenticate(self.teacher)
        with (
            patch('rag_engine.utils.generate_quiz_item', side_effect=[initial_practice, rejected_followup]),
            patch('rag_engine.utils.generate_remedial_lesson', return_value='Short recap.'),
        ):
            first = self.client.post(f'/api/v1/remediations/{plan.pk}/generate-drafts/', {}, format='json')
        self.assertEqual(first.status_code, 200, first.data)
        practice_qid = first.data['drafts']['practice']['queue_id']
        old_followup_qid = first.data['drafts']['followup']['queue_id']

        # Reject ONLY the follow-up draft, then regenerate -> practice stays untouched, follow-up gets a fresh replacement avoiding the rejected question.
        rej = self.client.post(f'/api/v1/teacher/review-queue/{old_followup_qid}/reject/', {}, format='json')
        self.assertEqual(rej.status_code, 200, rej.data)
        with patch('rag_engine.utils.generate_quiz_item', return_value=replacement_followup) as mock_regen:
            second = self.client.post(f'/api/v1/remediations/{plan.pk}/generate-drafts/', {}, format='json')
        self.assertEqual(second.status_code, 200, second.data)
        self.assertEqual(mock_regen.call_count, 1)
        self.assertEqual(mock_regen.call_args.kwargs['purpose'], 'followup')
        self.assertIn('Compute 30 + 17.', mock_regen.call_args.kwargs['avoid_problems'])
        self.assertEqual(second.data['drafts']['practice']['queue_id'], practice_qid)
        self.assertNotEqual(second.data['drafts']['followup']['queue_id'], old_followup_qid)
        self.assertEqual(second.data['drafts']['followup']['payload']['quest_name'], 'Fresh Followup v2')

    def test_standalone_homework_does_not_update_bkt_or_trigger_remediation(self):
        from sinag_core.models import AIDraftJob, QuestAssignment, QuestLine, QuestProgress

        hw_quest = QuestLine.objects.create(
            skill=self.skill,
            name='Weekly Homework Set',
            created_by=self.teacher,
            assigned_class=self.classroom,
        )
        hw_prob = Problem.objects.create(quest=hw_quest, text='7 + 8 = ?')
        hw_step = ScaffoldedStep.objects.create(
            problem=hw_prob,
            skill=self.skill,
            micro_skill=self.kc_weak,
            step_order=1,
            instruction='Add the numbers.',
            expected_regex='^15$',
            expected_display='15',
            xp_reward=10,
        )

        # Teacher assigns standalone homework to the class (target_student=None).
        self.client.force_authenticate(self.teacher)
        assign = self.client.post(
            f'/api/v1/classes/{self.classroom.pk}/assign-quest/',
            {'quest_id': str(hw_quest.pk)},
            format='json',
        )
        self.assertEqual(assign.status_code, 200, assign.data)
        hw_assignment = QuestAssignment.objects.get(quest=hw_quest, class_ref=self.classroom, target_student__isnull=True)

        # Student sees homework in Assignments (my-modules) and starts it.
        self.client.force_authenticate(self.student)
        my_hw = self.client.get('/api/v1/classes/my-modules/?summary=1')
        self.assertEqual(my_hw.status_code, 200, my_hw.data)
        hw_ids = [row['id'] for row in my_hw.data['modules']]
        self.assertIn(str(hw_quest.pk), hw_ids)

        # Topic entry should NOT serve standalone homework as a Skill Tree mastery quiz.
        entry = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(entry.status_code, 200, entry.data)
        self.assertNotEqual(entry.data.get('quest_id'), str(hw_quest.pk))

        # Seed an existing mastery score to verify homework leaves it 100% untouched even on a 0% fail.
        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=0.73, consecutive_failures=0)
        start = self.client.post(
            f'/api/v1/quests/{hw_quest.pk}/start/',
            {'assignment_id': str(hw_assignment.pk)},
            format='json',
        )
        self.assertEqual(start.status_code, 200, start.data)
        # Even while standalone homework is in_progress, topic entry must NOT hijack it into Skill Tree.
        entry_while_hw_open = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(entry_while_hw_open.status_code, 200, entry_while_hw_open.data)
        self.assertNotEqual(entry_while_hw_open.data.get('quest_id'), str(hw_quest.pk))
        res, _ = self._submit_step(start.data['attempt_id'], hw_step, '999')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertFalse(res.data['is_correct'])
        self.assertFalse(res.data['mastery_eligible'])
        self.assertEqual(res.data['evidence_exclusion_reason'], 'homework')
        self.assertFalse(res.data['needs_remedial'])
        self.assertTrue(res.data['completion']['quest_complete'])

        mastery = UserMastery.objects.get(user=self.student, skill=self.skill)
        self.assertAlmostEqual(mastery.p_l, 0.73, places=4)
        self.assertEqual(mastery.consecutive_failures, 0)
        self.assertEqual(UserMicroSkillMastery.objects.filter(user=self.student).count(), 0)
        self.assertEqual(RemediationPlan.objects.count(), 0)
        self.assertEqual(AIDraftJob.objects.count(), 0)
        self.assertEqual(
            QuestProgress.objects.get(student=self.student, quest=hw_quest, class_ref=self.classroom).status,
            'completed',
        )

        report = self.client.get(f'/api/v1/quests/{hw_quest.pk}/results/', {'attempt_id': start.data['attempt_id']})
        self.assertEqual(report.status_code, 200, report.data)
        self.assertTrue(report.data['is_homework'])

        # Correct standalone homework awards XP and completes without touching BKT.
        hw_quest2 = QuestLine.objects.create(
            skill=self.skill,
            name='Weekly Homework Set 2',
            created_by=self.teacher,
            assigned_class=self.classroom,
        )
        hw_prob2 = Problem.objects.create(quest=hw_quest2, text='9 + 4 = ?')
        hw_step2 = ScaffoldedStep.objects.create(
            problem=hw_prob2,
            skill=self.skill,
            step_order=1,
            instruction='Add the numbers.',
            expected_regex='^13$',
            expected_display='13',
            xp_reward=10,
        )
        self.client.force_authenticate(self.teacher)
        self.client.post(f'/api/v1/classes/{self.classroom.pk}/assign-quest/', {'quest_id': str(hw_quest2.pk)}, format='json')
        hw_assignment2 = QuestAssignment.objects.get(quest=hw_quest2, class_ref=self.classroom, target_student__isnull=True)
        self.client.force_authenticate(self.student)
        start2 = self.client.post(f'/api/v1/quests/{hw_quest2.pk}/start/', {'assignment_id': str(hw_assignment2.pk)}, format='json')
        res2, _ = self._submit_step(start2.data['attempt_id'], hw_step2, '13')
        self.assertEqual(res2.status_code, 200, res2.data)
        self.assertTrue(res2.data['is_correct'])
        self.assertEqual(res2.data['xp_awarded'], 10)
        self.assertFalse(res2.data['mastery_eligible'])
        self.assertEqual(res2.data['evidence_exclusion_reason'], 'homework')
        mastery.refresh_from_db()
        self.assertAlmostEqual(mastery.p_l, 0.73, places=4)

    def test_targeted_bkt_remedial_is_hidden_from_assignments_section_but_updates_bkt(self):
        from unittest.mock import patch
        from api.ai_jobs import process_one
        from api.mastery_followup import KIND
        from sinag_core.models import AIDraftJob, LessonReviewQueue

        # 3rd consecutive fail triggers RemediationPlan alongside mastery_followup.
        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=0.30, consecutive_failures=2)
        attempt_id = self._start_quiz()
        for step in self.steps:
            res, _ = self._submit_step(attempt_id, step, '999', completion_item_id=self.activity.pk)
            self.assertEqual(res.status_code, 200, res.data)

        generated_quiz = {
            'quest_name': 'Targeted Remedial Check',
            'problems': [{
                'problem_text': '21 + 14 = ?',
                'steps': [{
                    'instruction': 'Add the numbers.',
                    'step_type': 'multiple_choice',
                    'options': ['35', '34', '36', '33'],
                    'answer_plain': '35',
                }],
            }],
        }
        with patch('rag_engine.utils.generate_quiz_item', return_value=generated_quiz):
            self.assertTrue(process_one(kind=KIND))
        job = AIDraftJob.objects.get(source_attempt_id=attempt_id, kind=KIND)
        queue = LessonReviewQueue.objects.get(pk=job.payload['queue_id'])

        self.client.force_authenticate(self.teacher)
        approve = self.client.post(f'/api/v1/teacher/review-queue/{queue.pk}/approve/')
        self.assertEqual(approve.status_code, 200, approve.data)
        remedial_quest_id = approve.data['quest_id']

        # Student Assignments section (/classes/my-modules/) must NOT list targeted BKT remedials.
        self.client.force_authenticate(self.student)
        assignments_res = self.client.get('/api/v1/classes/my-modules/?summary=1')
        self.assertEqual(assignments_res.status_code, 200, assignments_res.data)
        self.assertNotIn(remedial_quest_id, [row['id'] for row in assignments_res.data['modules']])

        # Even while a Skill Tree remedial is pending, class Homework stays startable and does not touch BKT.
        from sinag_core.models import QuestAssignment, QuestLine, Skill
        hw_quest = QuestLine.objects.create(
            skill=self.skill,
            name='Class Homework During Remedial',
            created_by=self.teacher,
            assigned_class=self.classroom,
        )
        hw_prob = Problem.objects.create(quest=hw_quest, text='4 + 6 = ?')
        hw_step = ScaffoldedStep.objects.create(
            problem=hw_prob,
            skill=self.skill,
            step_order=1,
            instruction='Add the numbers.',
            expected_regex='^10$',
            expected_display='10',
            xp_reward=10,
        )
        hw_assignment, _ = QuestAssignment.objects.get_or_create(
            quest=hw_quest,
            class_ref=self.classroom,
            target_student=None,
        )
        before_hw_pl = UserMastery.objects.get(user=self.student, skill=self.skill).p_l
        hw_start = self.client.post(
            f'/api/v1/quests/{hw_quest.pk}/start/',
            {'assignment_id': str(hw_assignment.pk)},
            format='json',
        )
        self.assertEqual(hw_start.status_code, 200, hw_start.data)
        hw_done, _ = self._submit_step(hw_start.data['attempt_id'], hw_step, '10')
        self.assertEqual(hw_done.status_code, 200, hw_done.data)
        self.assertFalse(hw_done.data['mastery_eligible'])
        self.assertEqual(hw_done.data['evidence_exclusion_reason'], 'homework')
        self.assertAlmostEqual(UserMastery.objects.get(user=self.student, skill=self.skill).p_l, before_hw_pl, places=4)

        # Student still receives the remedial via /remediations/ and /topics/<skill>/entry/,
        # and answering it DOES update BKT mastery.
        rem_list = self.client.get('/api/v1/remediations/')
        self.assertEqual(rem_list.status_code, 200, rem_list.data)
        self.assertTrue(any(p.get('followup', {}).get('quest_id') == remedial_quest_id for p in rem_list.data))
        entry = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(entry.data['status'], 'start')
        self.assertEqual(entry.data['quest_id'], remedial_quest_id)
        before_pl = UserMastery.objects.get(user=self.student, skill=self.skill).p_l
        start = self.client.post(
            f'/api/v1/quests/{remedial_quest_id}/start/',
            {'assignment_id': entry.data['assignment_id']},
            format='json',
        )
        self.assertEqual(start.status_code, 200, start.data)
        f_step = ScaffoldedStep.objects.filter(problem__quest_id=remedial_quest_id).first()
        done, _ = self._submit_step(start.data['attempt_id'], f_step, '35')
        self.assertEqual(done.status_code, 200, done.data)
        self.assertTrue(done.data['mastery_eligible'])
        self.assertGreater(UserMastery.objects.get(user=self.student, skill=self.skill).p_l, before_pl)

        # Teacher Homework endpoint (/educational-quests/) segregates class Homework,
        # BKT Remedials, and Quest Library cleanly with term/topic metadata.
        self.client.force_authenticate(self.teacher)
        lib_quest_t2 = QuestLine.objects.create(
            skill=Skill.objects.create(name='Term 2 Topic', grade_level=7, term_number=2),
            name='Term 2 Library Set',
            created_by=self.teacher,
        )
        lib_prob_t2 = Problem.objects.create(quest=lib_quest_t2, text='2 * 5 = ?')
        ScaffoldedStep.objects.create(
            problem=lib_prob_t2, skill=lib_quest_t2.skill, step_order=1,
            instruction='Multiply.', expected_regex='^10$', expected_display='10', xp_reward=10,
        )
        lib_quest_t1 = QuestLine.objects.create(
            skill=self.skill,
            name='Term 1 Library Set',
            created_by=self.teacher,
        )
        lib_prob_t1 = Problem.objects.create(quest=lib_quest_t1, text='3 + 4 = ?')
        ScaffoldedStep.objects.create(
            problem=lib_prob_t1, skill=self.skill, step_order=1,
            instruction='Add.', expected_regex='^7$', expected_display='7', xp_reward=10,
        )

        teacher_hw = self.client.get(f'/api/v1/classes/{self.classroom.pk}/educational-quests/')
        self.assertEqual(teacher_hw.status_code, 200, teacher_hw.data)
        assigned_ids = [row['id'] for row in teacher_hw.data['assigned']]
        remedial_qids = [row['quest_id'] for row in teacher_hw.data['remedials']]
        available_ids = [row['id'] for row in teacher_hw.data['available']]
        self.assertIn(str(hw_quest.pk), assigned_ids)
        self.assertNotIn(remedial_quest_id, assigned_ids)
        self.assertIn(remedial_quest_id, remedial_qids)
        self.assertNotIn(remedial_quest_id, available_ids)
        rem_row = next(r for r in teacher_hw.data['remedials'] if r['quest_id'] == remedial_quest_id)
        self.assertEqual(rem_row['target_student_id'], str(self.student.pk))
        self.assertEqual(rem_row['skill_term_number'], 1)
        self.assertEqual(rem_row['status'], 'completed')
        # Quest Library is sorted by Term (Term 1 before Term 2)
        self.assertLess(available_ids.index(str(lib_quest_t1.pk)), available_ids.index(str(lib_quest_t2.pk)))

    def test_generate_quiz_item_sanitizes_numeric_answers_and_null_fields_on_5q_scaffolded(self):
        import json
        from types import SimpleNamespace
        from unittest.mock import patch
        from rag_engine.utils import generate_quiz_item

        raw_llm = json.dumps({
            'quest_name': 'Easy Scaffolded Set ' + ('x' * 120),
            'problems': [
                {
                    'problem_text': f'Compute {i} + {i + 1}',
                    'diagram_type': 'none',
                    'diagram_data': '',
                    'diagram_alt_text': None,
                    'steps': [
                        {
                            'instruction': 'Add the two numbers.',
                            'step_type': 'text_input',
                            'options': None,
                            'answer_plain': 2 * i + 1,
                            'answer_latex': None,
                            'hints': ['Combine the addends.'],
                        }
                    ],
                }
                for i in range(1, 6)
            ],
        })
        fake_ctx = SimpleNamespace(__str__=lambda self: 'DepEd reference', metadata={'sources': []})
        fake_resp = SimpleNamespace(text=raw_llm, usage_metadata=SimpleNamespace(total_token_count=100))
        with patch('rag_engine.utils._context', return_value=fake_ctx), \
             patch('rag_engine.utils._openrouter_generate', return_value=(fake_resp, 'test-model')), \
             patch.dict('os.environ', {'OPENROUTER_API_KEY': 'test-key', 'AZURE_OPENAI_API_KEY': ''}):
            result = generate_quiz_item(
                self.skill.name,
                grade_level=7,
                question_count=5,
                question_format='scaffolded',
                difficulty='easy',
            )
        self.assertEqual(len(result['problems']), 5)
        self.assertLessEqual(len(result['quest_name']), 100)
        self.assertEqual(result['problems'][0]['steps'][0]['answer_plain'], '3')

    def test_azure_openai_generate_and_query_embedding_cache(self):
        import io
        import json
        from types import SimpleNamespace
        from unittest.mock import patch
        from rag_engine import utils as rag_utils

        self.assertEqual(
            rag_utils._build_azure_openai_url('https://sinag.openai.azure.com/', 'gpt-4.1-mini', '2024-10-21'),
            'https://sinag.openai.azure.com/openai/deployments/gpt-4.1-mini/chat/completions?api-version=2024-10-21',
        )
        self.assertEqual(
            rag_utils._build_azure_openai_url('https://sinag.openai.azure.com/openai/v1/', 'gpt-4.1-mini', '2024-10-21'),
            'https://sinag.openai.azure.com/openai/v1/chat/completions',
        )
        self.assertEqual(
            rag_utils._build_azure_openai_url('https://sikmab3-2576-resource.services.ai.azure.com/api/projects/sikmab3-2576', 'gpt-4.1-mini', '2024-10-21'),
            'https://sikmab3-2576-resource.services.ai.azure.com/openai/deployments/gpt-4.1-mini/chat/completions?api-version=2024-10-21',
        )
        self.assertEqual(
            rag_utils._build_azure_openai_url('https://sikmab3-2576-resource.cognitiveservices.azure.com/openai/responses?api-version=2025-04-01-preview', 'gpt-4.1-mini', '2024-10-21'),
            'https://sikmab3-2576-resource.cognitiveservices.azure.com/openai/deployments/gpt-4.1-mini/chat/completions?api-version=2024-10-21',
        )

        captured = {}

        class _FakeResp:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def read(self):
                return json.dumps({
                    'choices': [{'message': {'content': '{"ok": true}'}}],
                    'usage': {'prompt_tokens': 12, 'completion_tokens': 8, 'total_tokens': 20},
                }).encode('utf-8')

        def _fake_urlopen(req, timeout=None):
            captured['url'] = req.full_url
            captured['headers'] = dict(req.header_items())
            captured['body'] = json.loads(req.data.decode('utf-8'))
            return _FakeResp()

        env = {
            'AZURE_OPENAI_ENDPOINT': 'https://sikmab3-2576-resource.openai.azure.com/',
            'AZURE_OPENAI_API_KEY': 'test-azure-key',
            'AZURE_OPENAI_DEPLOYMENT': 'gpt-4.1-mini',
            'AZURE_OPENAI_API_VERSION': '2024-10-21',
        }
        with patch.dict('os.environ', env), patch('urllib.request.urlopen', side_effect=_fake_urlopen):
            out = rag_utils._generate('test_azure', 'Return JSON.', parse=rag_utils._json, json_output=True)

        self.assertEqual(out['ok'], True)
        self.assertEqual(out.metadata['generation_model'], 'azure/gpt-4.1-mini')
        self.assertIn('/openai/deployments/gpt-4.1-mini/chat/completions?api-version=2024-10-21', captured['url'])
        self.assertEqual(captured['headers'].get('Api-key'), 'test-azure-key')

        rag_utils._QUERY_EMBEDDING_CACHE.clear()
        embed_calls = {'n': 0}

        class _FakeEmbedClient:
            def close(self):
                pass

            @property
            def models(self):
                def _embed(model, contents):
                    embed_calls['n'] += 1
                    return SimpleNamespace(embeddings=[SimpleNamespace(values=[0.25, 0.75])])
                return SimpleNamespace(embed_content=_embed)

        with patch('rag_engine.utils.embedding_client', side_effect=lambda: _FakeEmbedClient()):
            v1 = rag_utils.get_embedding('Adding Integers')
            v2 = rag_utils.get_embedding('Adding Integers')
        self.assertEqual(v1, [0.25, 0.75])
        self.assertEqual(v2, [0.25, 0.75])
        self.assertEqual(embed_calls['n'], 1)

    def test_scaffolded_format_enforces_multi_step_and_question_count_trappings(self):
        import json
        from types import SimpleNamespace
        from unittest.mock import patch
        from rag_engine.utils import generate_quiz_item

        # 1. Endpoint trappings: reject invalid counts (0, negative, >20, decimal, non-digit, blank, bool)
        self.client.force_authenticate(self.teacher)
        for bad_count in [0, -3, 21, 99, '0', '-5', '25', '3.5', 'abc', '', True]:
            res = self.client.post(
                '/api/v1/rag/generate-quiz/',
                {
                    'skill_id': str(self.skill.pk),
                    'class_id': str(self.classroom.pk),
                    'question_count': bad_count,
                    'question_format': 'scaffolded',
                    'difficulty': 'easy',
                },
                format='json',
            )
            self.assertEqual(res.status_code, 400, f'Expected 400 for question_count={bad_count!r}, got {res.status_code}')

        # 2. Scaffolded format compliance: 1st LLM response returns 1-step non-scaffolded problems;
        #    generate_quiz_item must auto-retry with strict correction and return 2-step scaffolded problems.
        non_scaffolded_resp = SimpleNamespace(
            text=json.dumps({
                'quest_name': 'Too Simple',
                'problems': [
                    {
                        'problem_text': f'Solve {i}x = {2 * i}',
                        'diagram_type': 'none',
                        'diagram_data': None,
                        'diagram_alt_text': '',
                        'steps': [{'instruction': 'Solve for x', 'step_type': 'text_input', 'options': [], 'answer_plain': '2', 'answer_latex': '2', 'hints': ['Divide.']}],
                    }
                    for i in range(1, 4)
                ],
            }),
            usage_metadata=SimpleNamespace(total_token_count=120),
        )
        proper_scaffolded_resp = SimpleNamespace(
            text=json.dumps({
                'quest_name': 'Scaffolded Easy Equations',
                'problems': [
                    {
                        'problem_text': f'Solve {i}x + 3 = {2 * i + 3}',
                        'diagram_type': 'none',
                        'diagram_data': None,
                        'diagram_alt_text': '',
                        'steps': [
                            {'instruction': 'Subtract 3 from both sides.', 'step_type': 'text_input', 'options': [], 'answer_plain': str(2 * i), 'answer_latex': str(2 * i), 'hints': ['Isolate the x term.']},
                            {'instruction': f'Divide by {i} to find x.', 'step_type': 'text_input', 'options': [], 'answer_plain': '2', 'answer_latex': '2', 'hints': ['Divide both sides.']},
                        ],
                    }
                    for i in range(1, 4)
                ],
            }),
            usage_metadata=SimpleNamespace(total_token_count=220),
        )
        fake_ctx = SimpleNamespace(__str__=lambda self: 'DepEd reference', metadata={'sources': []})
        call_prompts = []

        def _fake_azure(endpoint, prompt, **kwargs):
            call_prompts.append(prompt)
            return (non_scaffolded_resp if len(call_prompts) == 1 else proper_scaffolded_resp), 'azure/gpt-4.1-mini'

        env = {
            'AZURE_OPENAI_ENDPOINT': 'https://example.openai.azure.com/',
            'AZURE_OPENAI_API_KEY': 'test-key',
            'AZURE_OPENAI_DEPLOYMENT': 'gpt-4.1-mini',
        }
        with patch('rag_engine.utils._context', return_value=fake_ctx), \
             patch('rag_engine.utils._azure_openai_generate', side_effect=_fake_azure), \
             patch.dict('os.environ', env):
            result = generate_quiz_item(
                self.skill.name,
                grade_level=7,
                question_count=3,
                question_format='scaffolded',
                difficulty='easy',
            )
        self.assertEqual(len(call_prompts), 2)
        self.assertIn('CRITICAL CORRECTION', call_prompts[1])
        self.assertEqual(len(result['problems']), 3)
        for prob in result['problems']:
            self.assertGreaterEqual(len(prob['steps']), 2)
            for step in prob['steps']:
                self.assertEqual(step['step_type'], 'text_input')

    def test_spaced_equation_answer_compacted_under_twelve_separator_limit_and_validation_retry(self):
        import json
        from types import SimpleNamespace
        from unittest.mock import patch
        from rag_engine.utils import generate_quiz_item

        # 1. Spaced equation with >12 spaces is compacted automatically instead of failing
        #    "Use at most twelve optional whitespace separators."
        spaced_resp = SimpleNamespace(
            text=json.dumps({
                'quest_name': 'Spaced Equation Set',
                'problems': [
                    {
                        'problem_text': 'Find the sum of the first 8 even numbers.',
                        'diagram_type': 'none',
                        'diagram_data': None,
                        'diagram_alt_text': '',
                        'steps': [
                            {
                                'instruction': 'Write the sum expression.',
                                'step_type': 'text_input',
                                'options': [],
                                'answer_plain': '2 + 4 + 6 + 8 + 10 + 12 + 14 + 16 = 72',
                                'answer_latex': '2+4+6+8+10+12+14+16=72',
                                'hints': ['List the first eight even numbers.'],
                            },
                            {
                                'instruction': 'Compute the final total.',
                                'step_type': 'text_input',
                                'options': [],
                                'answer_plain': '72',
                                'answer_latex': '72',
                                'hints': ['Add them together.'],
                            },
                        ],
                    }
                ],
            }),
            usage_metadata=SimpleNamespace(total_token_count=150),
        )
        fake_ctx = SimpleNamespace(__str__=lambda self: 'DepEd reference', metadata={'sources': []})
        env = {
            'AZURE_OPENAI_ENDPOINT': 'https://example.openai.azure.com/',
            'AZURE_OPENAI_API_KEY': 'test-key',
            'AZURE_OPENAI_DEPLOYMENT': 'gpt-4.1-mini',
        }
        with patch('rag_engine.utils._context', return_value=fake_ctx), \
             patch('rag_engine.utils._azure_openai_generate', return_value=(spaced_resp, 'azure/gpt-4.1-mini')), \
             patch.dict('os.environ', env):
            out = generate_quiz_item(
                self.skill.name,
                grade_level=7,
                question_count=1,
                question_format='scaffolded',
                difficulty='easy',
            )
        self.assertEqual(out['steps'][0]['answer_plain'], '2+4+6+8+10+12+14+16=72')
        self.assertEqual(out['steps'][1]['answer_plain'], '72')

        # 2. If 1st response still fails DRF ValidationError (e.g. >12 prose words), auto-retry recovers cleanly
        prose_bad_resp = SimpleNamespace(
            text=json.dumps({
                'quest_name': 'Prose Answer Fail',
                'problem_text': 'Explain the slope.',
                'diagram_type': 'none',
                'diagram_data': None,
                'diagram_alt_text': '',
                'steps': [
                    {
                        'instruction': 'Step 1',
                        'step_type': 'text_input',
                        'options': [],
                        'answer_plain': 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen',
                        'answer_latex': '',
                        'hints': ['Keep short.'],
                    },
                    {
                        'instruction': 'Step 2',
                        'step_type': 'text_input',
                        'options': [],
                        'answer_plain': '3',
                        'answer_latex': '3',
                        'hints': ['Final value.'],
                    },
                ],
            }),
            usage_metadata=SimpleNamespace(total_token_count=120),
        )
        attempts = []

        def _fake_retry(endpoint, prompt, **kwargs):
            attempts.append(prompt)
            return (prose_bad_resp if len(attempts) == 1 else spaced_resp), 'azure/gpt-4.1-mini'

        with patch('rag_engine.utils._context', return_value=fake_ctx), \
             patch('rag_engine.utils._azure_openai_generate', side_effect=_fake_retry), \
             patch.dict('os.environ', env):
            recovered = generate_quiz_item(
                self.skill.name,
                grade_level=7,
                question_count=1,
                question_format='scaffolded',
                difficulty='easy',
            )
        self.assertEqual(len(attempts), 2)
        self.assertIn('FAILED VALIDATION', attempts[1])
        self.assertEqual(recovered['steps'][1]['answer_plain'], '72')

    def test_teacher_generated_quiz_excluded_from_skill_tree_and_never_changes_mastery(self):
        from uuid import uuid4
        from django.utils import timezone
        from sinag_core.models import (
            LessonItem, LessonModule, LessonReviewQueue, LessonTemplate,
            QuestLine, RemediationPlan, UserMastery,
        )
        from verification_engine.publication import review_draft
        from api.topic_sessions import candidate

        module = LessonModule.objects.create(
            class_ref=self.classroom,
            skill=self.skill,
            title='Topic 1 Module',
            order=1,
            is_published=True,
        )
        # Create and approve a teacher-generated AI quiz (even with target_module_id set!)
        tpl = LessonTemplate.objects.create(
            created_by=self.teacher,
            target_class=self.classroom,
            skill=self.skill,
            content_payload={
                'quest_name': 'Teacher AI Extra Quiz',
                'problems': [
                    {
                        'problem_text': 'Compute 10 + 5',
                        'diagram_type': 'none',
                        'diagram_data': None,
                        'diagram_alt_text': '',
                        'steps': [{
                            'instruction': 'Add the numbers.',
                            'step_type': 'text_input',
                            'options': [],
                            'answer_plain': '15',
                            'answer_latex': '15',
                            'hints': ['Sum them.'],
                        }],
                    }
                ],
            },
            generation_metadata={'target_module_id': str(module.pk)},
            tier='low_confidence',
        )
        queue = LessonReviewQueue.objects.create(template=tpl, skill=self.skill, tier='low_confidence', status='pending')
        pub = review_draft(self.teacher, queue.pk, 'approved')
        ai_quest = QuestLine.objects.get(pk=pub['quest_id'])
        ai_item = LessonItem.objects.get(pk=pub['activity_item_id'])
        ai_step = ai_quest.problems.first().steps.first()

        # 1. Excluded from Student Skill Tree (/classes/my-lesson-modules/) and Topic Session PLAY candidate
        self.client.force_authenticate(self.student)
        tree_res = self.client.get('/api/v1/classes/my-lesson-modules/')
        self.assertEqual(tree_res.status_code, 200)
        mod_row = next(m for m in tree_res.data['modules'] if m['id'] == str(module.pk))
        returned_item_ids = [it['id'] for it in mod_row['items']]
        self.assertNotIn(str(ai_item.pk), returned_item_ids)
        cand = candidate(self.student, self.classroom, self.skill)
        self.assertTrue(cand is None or cand.get('quest_id') != str(ai_quest.pk))

        # 1b. Appears in the student's non-BKT Quizzes tab (/classes/my-modules/?summary=1 -> teacher_quizzes)
        lib_res = self.client.get('/api/v1/classes/my-modules/', {'summary': '1'})
        self.assertEqual(lib_res.status_code, 200)
        tq_ids = [row['id'] for row in lib_res.data.get('teacher_quizzes', [])]
        self.assertIn(str(ai_quest.pk), tq_ids)

        # 2. Answering the teacher-generated quiz (correct OR wrong) NEVER increases or decreases BKT mastery or triggers remediation
        mastery, _ = UserMastery.objects.get_or_create(user=self.student, skill=self.skill, defaults={'p_l': 0.55})
        mastery.p_l = 0.55
        mastery.consecutive_failures = 0
        mastery.save(update_fields=['p_l', 'consecutive_failures'])

        start_res = self.client.post(
            f'/api/v1/quests/{ai_quest.pk}/start/',
            {'completion_item_id': str(ai_item.pk)},
            format='json',
        )
        self.assertEqual(start_res.status_code, 200, start_res.data)
        attempt_id = start_res.data['attempt_id']

        submit_res = self.client.post(
            '/api/v1/bkt/interaction/',
            {
                'event_id': str(uuid4()),
                'occurred_at': timezone.now().isoformat(),
                'attempt_id': attempt_id,
                'completion_item_id': str(ai_item.pk),
                'step_id': str(ai_step.pk),
                'answer': '999',  # wrong answer — must NOT decrease mastery or trigger remediation!
            },
            format='json',
        )
        self.assertEqual(submit_res.status_code, 200, submit_res.data)
        self.assertFalse(submit_res.data['is_correct'])
        self.assertFalse(submit_res.data['mastery_eligible'])
        self.assertEqual(submit_res.data['evidence_exclusion_reason'], 'teacher_quiz')
        self.assertFalse(submit_res.data['needs_remedial'])
        mastery.refresh_from_db()
        self.assertAlmostEqual(mastery.p_l, 0.55, places=4)
        self.assertEqual(mastery.consecutive_failures, 0)
        self.assertFalse(RemediationPlan.objects.filter(source_attempt_id=attempt_id).exists())






