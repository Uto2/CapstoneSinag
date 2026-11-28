"""Comprehensive Phase 6 verification suite for the shared per-item Question Bank.

Covers:
1. Per-item generation, editing, single-item approval, single-item reject & regenerate, and archiving without breaking history.
2. Bank coverage inspection and access isolation between teachers.
3. Bank-wide adaptive delivery (min 4 / max 6): strong vs struggling students draw different difficulty tiers from the same shared bank.
4. Shared-item independence: two students answering the exact same approved bank item keep independent BKT mastery & exposure; no repeats per student.
5. Mid-run bank growth safety: approving a new item while Student A is mid-attempt never invalidates Student A's run or offline pack.
6. Common baseline served first -> adaptive bank session second.
7. Deduplicated bank shortages across multiple waiting students (not remediation), auto-resolved upon approving matching items.
8. Meaningful attempt boundaries (partial pool_exhausted < 4 does not penalize failure streak) vs 3 consecutive failed attempts triggering RemediationPlan.
9. Offline adaptive-pack download & idempotent event_id replay grading.
"""
from unittest.mock import patch
from uuid import uuid4

from django.utils import timezone
from rest_framework.test import APITestCase

from sinag_core.models import (
    BankShortageRequest,
    Enrollment,
    MicroSkill,
    Problem,
    QuestAttempt,
    QuestionBankItem,
    RemediationPlan,
    ScaffoldedStep,
    SinagUser,
    UserMastery,
    UserMicroSkillMastery,
)
from . import tests_phase0


def _mc_problem(text, answer, tier='medium'):
    return {
        'problem_text': text,
        'difficulty_tier': tier,
        'steps': [
            {
                'instruction': 'Select the correct answer.',
                'step_type': 'multiple_choice',
                'options': [str(answer), str(int(answer) + 1), str(int(answer) + 2), str(int(answer) + 3)],
                'answer_plain': str(answer),
                'hints': ['Check the operation carefully.'],
            }
        ],
    }


class QuestionBankEndToEndTests(APITestCase):
    def setUp(self):
        tests_phase0.PhaseZeroBoundaryTests.setUp(self)
        self.classroom.adaptive_engine_enabled = True
        self.classroom.save(update_fields=['adaptive_engine_enabled'])
        self.kc = MicroSkill.objects.create(
            skill=self.skill,
            code='g7_t1_add_core',
            name='Whole number addition',
            sort_order=1,
            is_active=True,
        )
        self.student_b = SinagUser.objects.create_user(
            username='student-b',
            role='student',
            school=self.school,
            student_id_number='000000000002',
        )
        Enrollment.objects.create(student=self.student_b, enrolled_class=self.classroom)
        self._seed_counter = 10

    def _seed_bank_items(self, *, easy=4, medium=4, hard=4, approve=True):
        self.client.force_authenticate(self.teacher)
        items = []
        for tier, n in [('easy', easy), ('medium', medium), ('hard', hard)]:
            if n <= 0:
                continue
            start_idx = self._seed_counter
            problems = [_mc_problem(f'Bank {tier} Q{start_idx + i}: {start_idx + i} + 5 = ?', start_idx + i + 5, tier=tier) for i in range(n)]
            self._seed_counter += n + 10
            payload = {'quest_name': f'{tier} batch', 'problems': problems}
            with patch('rag_engine.utils.generate_quiz_item', return_value=payload):
                res = self.client.post('/api/v1/teacher/question-bank/generate/', {
                    'class_id': str(self.classroom.pk),
                    'skill_id': str(self.skill.pk),
                    'tier': tier,
                    'count': n,
                    'micro_skill_id': str(self.kc.pk),
                }, format='json')
            self.assertEqual(res.status_code, 201, res.data)
            for row in res.data['items']:
                if approve:
                    app = self.client.post(f"/api/v1/teacher/question-bank/{row['id']}/approve/", {}, format='json')
                    self.assertEqual(app.status_code, 200, app.data)
                    items.append(app.data)
                else:
                    items.append(row)
        return items

    def _complete_baseline(self, student, *, correct=True):
        self.client.force_authenticate(student)
        start = self.client.post(
            f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)},
            format='json',
        )
        self.assertEqual(start.status_code, 200, start.data)
        res = self.client.post('/api/v1/bkt/interaction/', {
            'event_id': str(uuid4()),
            'occurred_at': timezone.now().isoformat(),
            'step_id': str(self.step.pk),
            'attempt_id': start.data['attempt_id'],
            'completion_item_id': str(self.activity.pk),
            'answer': '2' if correct else '999',
        }, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        return res.data

    def _run_bank_session(self, student, *, answer_correctly=True, max_steps=10):
        self.client.force_authenticate(student)
        entry = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(entry.status_code, 200, entry.data)
        self.assertEqual(entry.data['status'], 'start', entry.data)
        self.assertEqual(entry.data['delivery_mode'], 'adaptive')

        session_id = self.client.post(f'/api/v1/topics/{self.skill.pk}/entry/').data['session_id']
        nxt = self.client.post(f'/api/v1/topic-sessions/{session_id}/', {'action': 'next'}, format='json')
        self.assertEqual(nxt.status_code, 200, nxt.data)
        self.assertEqual(nxt.data['status'], 'ready')
        attempt_id = nxt.data['attempt_id']
        quest_id = nxt.data['quest_id']

        served_problems = []
        served_tiers = []
        last_res = None
        for _ in range(max_steps):
            attempt = QuestAttempt.objects.get(pk=attempt_id)
            if attempt.completed_at:
                break
            next_step_id = (attempt.adaptive_state or {}).get('next_step_id')
            if not next_step_id:
                break
            step = ScaffoldedStep.objects.select_related('problem').get(pk=next_step_id)
            served_problems.append(str(step.problem_id))
            served_tiers.append(step.problem.difficulty_tier)
            ans = step.expected_display if answer_correctly else next(o for o in step.options if o != step.expected_display)
            res = self.client.post('/api/v1/bkt/interaction/', {
                'event_id': str(uuid4()),
                'occurred_at': timezone.now().isoformat(),
                'step_id': str(step.pk),
                'attempt_id': attempt_id,
                'answer': ans,
            }, format='json')
            self.assertEqual(res.status_code, 200, res.data)
            last_res = res.data
            if res.data['completion']['quest_complete']:
                break
        return QuestAttempt.objects.get(pk=attempt_id), served_problems, served_tiers, last_res, quest_id

    def test_per_item_review_edit_reject_regenerate_coverage_and_archive(self):
        # 1. Generate 3 pending mixed items (1 Easy, 1 Medium, 1 Hard).
        with patch(
            'rag_engine.utils.generate_quiz_item',
            side_effect=[
                {'quest_name': 'E', 'problems': [_mc_problem('Easy 4 + 3 = ?', 7, 'easy')]},
                {'quest_name': 'M', 'problems': [_mc_problem('Medium 14 + 13 = ?', 27, 'medium')]},
                {'quest_name': 'H', 'problems': [_mc_problem('Hard 44 + 39 = ?', 83, 'hard')]},
            ],
        ):
            self.client.force_authenticate(self.teacher)
            gen = self.client.post('/api/v1/teacher/question-bank/generate/', {
                'class_id': str(self.classroom.pk),
                'skill_id': str(self.skill.pk),
                'tier': 'mixed',
                'count': 3,
            }, format='json')
        self.assertEqual(gen.status_code, 201, gen.data)
        self.assertEqual(gen.data['count'], 3)
        items = gen.data['items']
        self.assertEqual([i['difficulty_tier'] for i in items], ['easy', 'medium', 'hard'])

        # Foreign teacher cannot inspect or approve.
        self.client.force_authenticate(self.other_teacher)
        self.assertEqual(self.client.post(f"/api/v1/teacher/question-bank/{items[0]['id']}/approve/").status_code, 403)

        # 2. Edit item 0, approve ONLY item 0 -> coverage shows 1 approved easy, 2 pending.
        self.client.force_authenticate(self.teacher)
        edited = self.client.patch(f"/api/v1/teacher/question-bank/{items[0]['id']}/", {
            'content_payload': _mc_problem('Edited Easy 5 + 3 = ?', 8, 'easy'),
            'difficulty_tier': 'easy',
        }, format='json')
        self.assertEqual(edited.status_code, 200, edited.data)
        self.assertEqual(edited.data['content_payload']['problem_text'], 'Edited Easy 5 + 3 = ?')

        approved = self.client.post(f"/api/v1/teacher/question-bank/{items[0]['id']}/approve/", {}, format='json')
        self.assertEqual(approved.status_code, 200, approved.data)
        self.assertEqual(approved.data['review_status'], 'approved')
        self.assertIsNotNone(approved.data['published_problem_id'])

        # 3. Reject & Regenerate item 1 (medium) -> rejects ONLY item 1 and creates 1 fresh medium replacement avoiding rejected text.
        with patch(
            'rag_engine.utils.generate_quiz_item',
            return_value={'quest_name': 'M2', 'problems': [_mc_problem('Fresh Medium 19 + 15 = ?', 34, 'medium')]},
        ) as mock_regen:
            rej = self.client.post(f"/api/v1/teacher/question-bank/{items[1]['id']}/reject/", {'regenerate': True}, format='json')
        self.assertEqual(rej.status_code, 200, rej.data)
        self.assertEqual(rej.data['rejected']['review_status'], 'rejected')
        self.assertEqual(rej.data['replacement']['review_status'], 'pending')
        self.assertEqual(rej.data['replacement']['difficulty_tier'], 'medium')
        self.assertIn('Medium 14 + 13 = ?', mock_regen.call_args.kwargs['avoid_problems'])

        # 4. Coverage reflects 1 approved easy, 1 pending medium, 1 pending hard.
        cov = self.client.get('/api/v1/teacher/question-bank/coverage/', {
            'class_id': str(self.classroom.pk),
            'skill_id': str(self.skill.pk),
        })
        self.assertEqual(cov.status_code, 200, cov.data)
        topic_cov = cov.data['topics'][0]
        self.assertEqual(topic_cov['easy'], {'approved': 1, 'pending': 0})
        self.assertEqual(topic_cov['medium'], {'approved': 0, 'pending': 1})
        self.assertEqual(topic_cov['hard'], {'approved': 0, 'pending': 1})

        # 5. Archive approved item -> revokes published_problem without deleting QuestionBankItem row.
        arch = self.client.post(f"/api/v1/teacher/question-bank/{items[0]['id']}/archive/", {}, format='json')
        self.assertEqual(arch.status_code, 200, arch.data)
        self.assertEqual(arch.data['review_status'], 'archived')
        self.assertIsNotNone(Problem.objects.get(pk=approved.data['published_problem_id']).revoked_at)

    def test_baseline_first_then_shared_bank_adaptive_delivery_min4_max6_and_student_independence(self):
        self._seed_bank_items(easy=6, medium=6, hard=6, approve=True)

        # Common baseline is ALWAYS served before the shared bank.
        self.client.force_authenticate(self.student)
        first_entry = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/')
        self.assertEqual(first_entry.data['quest_id'], str(self.quest.pk))
        self.assertEqual(first_entry.data['delivery_mode'], 'fixed')

        # Student A (strong) passes baseline and gets high starting mastery -> starts on Hard/Medium and fast-tracks in 4 items!
        self._complete_baseline(self.student, correct=True)
        UserMastery.objects.filter(user=self.student, skill=self.skill).update(p_l=0.85, is_mastered=False)
        att_a, probs_a, tiers_a, res_a, quest_id = self._run_bank_session(self.student, answer_correctly=True)
        self.assertEqual(len(probs_a), 4, f'Expected fast-track in 4 items, got {len(probs_a)}')
        self.assertEqual(att_a.terminal_reason, 'fast_track')
        self.assertTrue(res_a['is_mastered'])
        self.assertIn('hard', tiers_a)

        # Student B (struggling) fails baseline -> starts on Easy, answers wrong, stops cleanly at max 6 items!
        self._complete_baseline(self.student_b, correct=False)
        att_b, probs_b, tiers_b, res_b, quest_id_b = self._run_bank_session(self.student_b, answer_correctly=False)
        self.assertEqual(quest_id_b, quest_id)  # Same shared class bank!
        self.assertEqual(len(probs_b), 6, f'Expected bounded max 6 items, got {len(probs_b)}')
        self.assertEqual(att_b.terminal_reason, 'max_items')
        self.assertTrue(all(t == 'easy' for t in tiers_b))
        self.assertFalse(res_b['is_mastered'])
        # Baseline fail (#1) + bank session fail (#2) = 2 consecutive failures (< 3, no remediation yet!).
        self.assertEqual(res_b['consecutive_failures'], 2)
        self.assertEqual(RemediationPlan.objects.count(), 0)

        # Verify shared-item independence: Student A stayed Mastered, Student B stayed low, zero cross-contamination.
        self.assertTrue(UserMastery.objects.get(user=self.student, skill=self.skill).is_mastered)
        self.assertFalse(UserMastery.objects.get(user=self.student_b, skill=self.skill).is_mastered)
        self.assertEqual(len(probs_b), len(set(probs_b)))  # No repeated problems for Student B.
        # Shared bank quest must never leak into Homework QuestAssignments.
        from sinag_core.models import QuestAssignment
        self.assertFalse(QuestAssignment.objects.filter(quest_id=quest_id).exists())

    def test_mid_run_bank_growth_offline_pack_and_idempotent_replay(self):
        self._seed_bank_items(easy=4, medium=2, hard=0, approve=True)
        self._complete_baseline(self.student, correct=False)

        self.client.force_authenticate(self.student)
        session_id = self.client.post(f'/api/v1/topics/{self.skill.pk}/entry/').data['session_id']
        nxt = self.client.post(f'/api/v1/topic-sessions/{session_id}/', {'action': 'next'}, format='json').data
        attempt_id, quest_id = nxt['attempt_id'], nxt['quest_id']

        # Download offline adaptive-pack for the bank run.
        pack1 = self.client.get(f'/api/v1/quests/{quest_id}/adaptive-pack/', {'attempt_id': attempt_id})
        self.assertEqual(pack1.status_code, 200, pack1.data)
        self.assertEqual(pack1.data['content_origin'], 'question_bank')
        self.assertEqual(pack1.data['state']['config']['min_items'], 4)
        self.assertEqual(pack1.data['state']['config']['max_items'], 6)

        # Teacher approves a brand-new bank item WHILE Student A is mid-attempt!
        self._seed_bank_items(easy=1, medium=0, hard=0, approve=True)

        # Student A's offline pack and submission MUST NOT break with "Content changed"!
        self.client.force_authenticate(self.student)
        pack2 = self.client.get(f'/api/v1/quests/{quest_id}/adaptive-pack/', {'attempt_id': attempt_id})
        self.assertEqual(pack2.status_code, 200, pack2.data)

        first_step_id = pack2.data['state']['next_step_id']
        step = ScaffoldedStep.objects.get(pk=first_step_id)
        event = {
            'event_id': str(uuid4()),
            'occurred_at': timezone.now().isoformat(),
            'step_id': str(step.pk),
            'attempt_id': attempt_id,
            'answer': step.expected_display,
        }
        r1 = self.client.post('/api/v1/bkt/interaction/', event, format='json')
        self.assertEqual(r1.status_code, 200, r1.data)
        # Replaying the exact same event_id is strictly idempotent.
        r2 = self.client.post('/api/v1/bkt/interaction/', event, format='json')
        self.assertEqual(r2.status_code, 200, r2.data)
        self.assertEqual(r2.data, r1.data)

    def test_deduplicated_bank_shortage_partial_pool_not_failure_and_three_failure_remediation(self):
        # Seed only 2 Easy items -> partial pool (< min 4) must NOT penalize consecutive_failures and must deduplicate shortages across 2 students!
        self._seed_bank_items(easy=2, medium=0, hard=0, approve=True)
        self._complete_baseline(self.student, correct=False)
        self._complete_baseline(self.student_b, correct=False)

        # Student A exhausts the 2 bank items (scoring 0/2 on partial pool < 4):
        att_a, probs_a, _, res_a, _ = self._run_bank_session(self.student, answer_correctly=False)
        self.assertEqual(len(probs_a), 2)
        self.assertEqual(att_a.terminal_reason, 'pool_exhausted')
        # Failure streak remains 1 (only the baseline counted, NOT the partial 2-item bank shortage!).
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 1)
        self.assertEqual(RemediationPlan.objects.count(), 0)

        # Student B ALSO exhausts the same 2 shared bank items independently!
        att_b, probs_b, _, _, _ = self._run_bank_session(self.student_b, answer_correctly=False)
        self.assertEqual(set(probs_b), set(probs_a))  # Same shared approved items served independently!
        self.assertEqual(att_b.terminal_reason, 'pool_exhausted')
        self.assertEqual(UserMastery.objects.get(user=self.student_b, skill=self.skill).consecutive_failures, 1)

        # Both students hit awaiting_teacher (additional_mastery_questions) -> ONLY 1 deduplicated BankShortageRequest with waiting_count == 2!
        self.client.force_authenticate(self.student)
        e_a = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/').data
        self.assertEqual(e_a['status'], 'awaiting_teacher')
        self.assertEqual(e_a['awaiting_kind'], 'additional_mastery_questions')
        self.client.force_authenticate(self.student_b)
        e_b = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/').data
        self.assertEqual(e_b['status'], 'awaiting_teacher')
        self.assertEqual(e_b['awaiting_kind'], 'additional_mastery_questions')

        self.assertEqual(BankShortageRequest.objects.filter(status='open').count(), 1)
        shortage = BankShortageRequest.objects.get(status='open')
        self.assertEqual(shortage.requested_count, 5)
        self.assertEqual(set(shortage.waiting_student_ids), {str(self.student.pk), str(self.student_b.pk)})

        # Teacher sees the single deduplicated shortage in Review summary and approves 12 fresh Easy items -> shortage auto-resolves!
        self.client.force_authenticate(self.teacher)
        summary = self.client.get('/api/v1/teacher/review-queue/summary/', {'bank_status': 'pending'}).data
        self.assertEqual(summary['open_bank_shortages'], 1)
        self.assertEqual(summary['bank_shortages'][0]['waiting_count'], 2)

        self._seed_bank_items(easy=12, medium=0, hard=0, approve=True)
        shortage.refresh_from_db()
        self.assertEqual(shortage.status, 'resolved')

        # Now Student A fails 2 more full 6-item bank sessions (baseline #1 + bank #2 + bank #3 = 3 consecutive failures) -> triggers RemediationPlan!
        self._run_bank_session(self.student, answer_correctly=False)
        self.assertEqual(UserMastery.objects.get(user=self.student, skill=self.skill).consecutive_failures, 2)
        self.assertEqual(RemediationPlan.objects.count(), 0)

        _, _, _, res_fail3, bank_qid = self._run_bank_session(self.student, answer_correctly=False)
        self.assertEqual(res_fail3['consecutive_failures'], 3)
        self.assertTrue(res_fail3['needs_remedial'])
        self.assertEqual(RemediationPlan.objects.count(), 1)
        plan = RemediationPlan.objects.get()
        self.assertEqual(plan.generation_metadata['remedial_reason_label'], 'Remedial required — 3 consecutive failures')

        # Student A is now blocked on remedial_required, while Student B (only 1 fail) is UNBLOCKED and can still start the shared bank!
        self.client.force_authenticate(self.student)
        blocked_entry = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/').data
        self.assertEqual(blocked_entry['status'], 'awaiting_teacher')
        self.assertEqual(blocked_entry['awaiting_kind'], 'remedial_required')
        blocked_start = self.client.post(f'/api/v1/quests/{bank_qid}/start/', {}, format='json')
        self.assertEqual(blocked_start.status_code, 403)
        self.assertEqual(blocked_start.data['code'], 'pending_remediation')

        self.client.force_authenticate(self.student_b)
        b_entry = self.client.get(f'/api/v1/topics/{self.skill.pk}/entry/').data
        self.assertEqual(b_entry['status'], 'start')
        self.assertEqual(b_entry['delivery_mode'], 'adaptive')
