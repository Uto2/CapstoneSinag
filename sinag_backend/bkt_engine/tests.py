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

    def test_one_take_fail_below_70_triggers_remediation_only_on_finalization_and_tracks_kcs(self):
        self.assertEqual(ASSESSMENT_PASS_SCORE, 0.70)
        self.assertEqual(REMEDIATION_FAILURE_THRESHOLD, 1)

        attempt_id = self._start_quiz()

        # Answer 3 kc_strong questions right, then 1st kc_weak question wrong -> mid-quiz must NOT trigger yet.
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

        # Final question (2nd kc_weak) wrong -> finalized at 3/5 = 60% < 70% and not mastered.
        last_res, last_event = self._submit_step(attempt_id, self.steps[1], '999', completion_item_id=self.activity.pk)
        self.assertEqual(last_res.status_code, 200, last_res.data)

        self.assertTrue(last_res.data['completion']['quest_complete'])
        self.assertFalse(last_res.data['is_mastered'])
        self.assertTrue(last_res.data['needs_remedial'])
        self.assertTrue(last_res.data['completion']['remediation_triggered'])
        self.assertFalse(last_res.data['completion']['assessment_passed'])
        self.assertAlmostEqual(last_res.data['assessment_score'], 0.6, places=4)
        self.assertEqual(last_res.data['consecutive_failures'], 1)
        self.assertIsNotNone(last_res.data['remediation_plan_id'])
        self.assertIn(last_res.data['mastery_band'], ('beginner', 'developing', 'approaching_mastery', 'near_mastery'))

        # Replay of final event is strictly idempotent (does not increment failures or duplicate plan).
        replay = self.client.post('/api/v1/bkt/interaction/', last_event, format='json')
        self.assertEqual(replay.status_code, 200)
        self.assertEqual(replay.data, last_res.data)
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 1)
        self.assertEqual(RemediationPlan.objects.count(), 1)

        # Auto-created plan stays unreleased (awaiting teacher) and captures KC diagnostics.
        plan = RemediationPlan.objects.get()
        self.assertEqual(plan.origin, 'assessment_review')
        self.assertIsNone(plan.released_at)
        self.assertAlmostEqual(plan.generation_metadata['assessment_score'], 0.6, places=4)
        self.assertEqual(plan.generation_metadata['consecutive_failures'], 1)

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

        # Teacher remediation API surfaces BKT diagnostics and weak KCs.
        self.client.force_authenticate(self.teacher)
        plan_res = self.client.get(f'/api/v1/remediations/{plan.pk}/')
        self.assertEqual(plan_res.status_code, 200, plan_res.data)
        self.assertEqual(plan_res.data['state'], 'awaiting_teacher')
        self.assertEqual(plan_res.data['consecutive_failures'], 1)
        self.assertAlmostEqual(plan_res.data['assessment_score'], 0.6, places=4)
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
        # 1. Student fails 1-take quiz (0/5) -> plan auto-created.
        attempt_id = self._start_quiz()
        for step in self.steps:
            res, _ = self._submit_step(attempt_id, step, '999', completion_item_id=self.activity.pk)
            self.assertEqual(res.status_code, 200, res.data)
        plan = RemediationPlan.objects.get()
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 1)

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
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 1)
        self.assertEqual(RemediationPlan.objects.count(), 1)

        # 4. Student passes follow-up -> mastery_after_p_l snapshotted and consecutive_failures reset to 0.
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

    def test_teacher_approving_ai_followup_quiz_immediately_unblocks_student_after_fail(self):
        from unittest.mock import patch
        from api.ai_jobs import process_one
        from api.mastery_followup import KIND
        from sinag_core.models import AIDraftJob, LessonReviewQueue

        # 1. Student fails 1-take quiz (0/5) -> both unreleased RemediationPlan and mastery_followup job exist.
        attempt_id = self._start_quiz()
        for step in self.steps:
            res, _ = self._submit_step(attempt_id, step, '999', completion_item_id=self.activity.pk)
            self.assertEqual(res.status_code, 200, res.data)

        plan = RemediationPlan.objects.get()
        self.assertIsNone(plan.released_at)
        self.assertEqual(AIDraftJob.objects.filter(source_attempt_id=attempt_id, kind=KIND).count(), 1)

        # Before teacher approval, student sees awaiting_teacher on topic entry.
        before_entry = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(before_entry.status_code, 200, before_entry.data)
        self.assertEqual(before_entry.data['status'], 'awaiting_teacher')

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
        from sinag_core.models import QuestAssignment, QuestLine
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

