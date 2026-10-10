from uuid import uuid4
from datetime import timedelta
from unittest.mock import patch
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import (ScaffoldedStep, Enrollment, SinagUser, QuestAttempt, Interaction,
    UserMastery, RewardLedger, LessonItemProgress, QuestAssignment, QuestLine, Problem,
    Achievement, UserAchievement, Hint)
from . import tests_phase0


class AttemptReportTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def start(self):
        response = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        return response.data['attempt_id']

    def answer(self, run, answer='2', step=None):
        response = self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()),
            'occurred_at': timezone.now().isoformat(), 'attempt_id': run, 'step_id': str((step or self.step).pk),
            'completion_item_id': str(self.activity.pk), 'answer': answer}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def report(self, run):
        return self.client.get(f'/api/v1/quests/{self.quest.pk}/results/', {'attempt_id': run} if run else {})

    def extra_step(self, order=2):
        return ScaffoldedStep.objects.create(problem=self.problem, skill=self.skill,
            step_order=order, instruction='Calculate', expected_regex='2', expected_display='2')

    def finish_other_items(self):
        for item in [self.note, self.poll]:
            LessonItemProgress.objects.create(student=self.student, item=item)

    def test_empty_report_has_null_accuracy_and_zero_confirmed_rewards(self):
        run = self.start()
        report = self.report(run).data
        self.assertEqual(report['graded_steps'], 0)
        self.assertEqual(report['ungraded_steps'], 1)
        self.assertIsNone(report['first_response_accuracy']['value'])
        self.assertIsNone(report['independent_accuracy']['value'])
        self.assertIsNone(report['skills'][0]['mastery_after'])
        self.assertEqual(report['rewards']['earned_xp'], 0)
        self.assertFalse(report['review_available'])

    def test_zero_required_steps_has_no_fabricated_denominator(self):
        run = self.start()
        QuestAttempt.objects.filter(pk=run).update(step_ids=[], content_snapshot=[])
        report = self.report(run).data
        self.assertEqual(report['required_steps'], 0)
        self.assertEqual(report['first_response_accuracy']['denominator'], 0)
        self.assertIsNone(report['first_response_accuracy']['value'])

    @patch('rag_engine.views.generate_hint', return_value='Think about addition')
    def test_mixed_grades_hints_and_independent_denominators(self, generate):
        second = self.extra_step(2)
        third = self.extra_step(3)
        run = self.start()
        self.answer(run)
        self.answer(run, 'wrong', second)
        hint = self.client.post('/api/v1/rag/generate-hint/', {'event_id': str(uuid4()),
            'step_id': str(third.pk), 'attempt_id': run, 'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(hint.status_code, 201, hint.data)
        self.answer(run, step=third)
        report = self.report(run).data
        self.assertEqual(report['first_response_accuracy'], {'correct': 2, 'denominator': 3, 'value': 2 / 3})
        self.assertEqual(report['independent_accuracy'], {'correct': 1, 'denominator': 2, 'value': .5})
        self.assertEqual(report['assisted_response_accuracy']['value'], 1)
        self.assertEqual(report['rewards']['step_xp'], 15)
        self.assertEqual(report['rewards']['hint_cost'], 2)
        self.assertEqual(report['rewards']['net_balance_change'], 13)
        self.assertEqual(report['skills'][0]['eligible_observations'], 2)
        self.assertEqual(report['skills'][0]['excluded_observations'], {'hinted': 1})
        self.assertTrue(report['skills'][0]['needs_practice'])
        self.assertEqual(report['skills'][0]['next_action']['kind'], 'ask_teacher')

    def test_partial_report_counts_only_confirmed_answers(self):
        self.extra_step()
        run = self.start()
        self.answer(run)
        report = self.report(run).data
        self.assertEqual(report['state'], 'in_progress')
        self.assertEqual(report['graded_steps'], 1)
        self.assertEqual(report['ungraded_steps'], 1)
        self.assertEqual(report['first_response_accuracy']['denominator'], 1)
        self.assertEqual(report['rewards']['earned_xp'], 10)
        self.assertFalse(report['review_available'])
        self.assertNotIn('expected_answer', str(report))
        self.assertNotIn('expected_regex', str(report))

    def test_two_students_have_different_isolated_reports(self):
        run = self.start()
        self.answer(run)
        other = SinagUser.objects.create_user(username='classmate', role='student', school=self.school)
        Enrollment.objects.create(student=other, enrolled_class=self.classroom)
        self.client.force_authenticate(other)
        other_run = self.start()
        self.answer(other_run, 'wrong')
        self.assertEqual(self.report(other_run).data['first_response_accuracy']['value'], 0)
        self.assertEqual(self.report(other_run).data['rewards']['earned_xp'], 0)
        self.assertEqual(self.report(run).status_code, 404)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.report(run).data['first_response_accuracy']['value'], 1)
        self.assertEqual(self.report(other_run).status_code, 404)

    def test_teacher_admin_and_cross_school_cannot_read_owned_results(self):
        run = self.start()
        for user in [self.teacher, self.admin, self.outsider]:
            self.client.force_authenticate(user)
            self.assertIn(self.report(run).status_code, [403, 404])

    def test_read_requires_current_enrollment_and_publication(self):
        run = self.start()
        self.activity.status = 'draft'; self.activity.save()
        self.assertEqual(self.report(run).status_code, 403)
        self.activity.status = 'published'; self.activity.save()
        Enrollment.objects.filter(student=self.student).delete()
        self.assertIn(self.report(run).status_code, [403, 404])

    def test_no_attempt_id_or_invalid_id_does_not_choose_latest(self):
        self.start()
        self.assertEqual(self.report(None).status_code, 400)
        self.assertEqual(self.report('bad-id').status_code, 400)

    def test_regeneration_uses_saved_mastery_not_live_state(self):
        run = self.start()
        self.answer(run)
        first = self.report(run).data
        UserMastery.objects.filter(user=self.student).update(p_l=.99, is_mastered=True)
        self.step.xp_reward = 999; self.step.save()
        second = self.report(run).data
        for report in [first, second]:
            report.pop('generated_at')
        self.assertEqual(first, second)
        stats = self.client.get(f'/api/v1/quests/{self.quest.pk}/victory_stats/', {'attempt_id': run}).data
        self.assertEqual(stats['mastery_percentage'], round(first['skills'][0]['mastery_after'] * 100))
        self.assertEqual(stats['xp_earned'], 10)

    def test_practice_retry_does_not_replace_first_grade_or_add_mastery(self):
        QuestAssignment.objects.filter(quest=self.quest, class_ref=self.classroom).update(mode='practice')
        run = self.start()
        self.answer(run, 'wrong')
        self.answer(run)
        report = self.report(run).data
        self.assertEqual(report['state'], 'finalized')
        self.assertEqual(report['first_response_accuracy']['value'], 0)
        self.assertIsNone(report['independent_accuracy']['value'])
        self.assertEqual(report['confirmed_responses'], 2)
        self.assertEqual(report['rewards']['step_xp'], 10)
        self.assertIsNone(report['skills'][0]['mastery_after'])

    def test_repeat_run_has_no_new_step_rewards_or_independent_evidence(self):
        first = self.start(); self.answer(first)
        second = self.start(); self.answer(second)
        report = self.report(second).data
        self.assertEqual(report['rewards']['step_xp'], 0)
        self.assertIsNone(report['independent_accuracy']['value'])
        self.assertEqual(report['skills'][0]['excluded_observations'], {'previously_seen': 1})
        self.assertEqual(report['skills'][0]['mastery_change'], 0)

    def test_module_and_badge_attributed_once_to_actual_completion_run(self):
        self.finish_other_items()
        run = self.start(); self.answer(run)
        report = self.report(run).data
        rewards = report['rewards']
        self.assertEqual(rewards['earned_xp'], 60)
        self.assertEqual(sum(entry['earned_delta'] for entry in rewards['entries']), 60)
        self.assertEqual(len(rewards['new_badges']), 1)
        receipt = RewardLedger.objects.get(user=self.student, kind='module_completion')
        self.assertEqual(receipt.metadata['attempt_id'], run)
        self.assertEqual(receipt.metadata['new_badge_award_ids'], [rewards['new_badges'][0]['award_id']])
        next_run = self.start(); self.answer(next_run)
        next_report = self.report(next_run).data
        self.assertEqual(next_report['rewards']['module_xp'], 0)
        self.assertEqual(next_report['rewards']['new_badges'], [])
        self.assertEqual(self.report(run).data['rewards'], rewards)

    def test_preexisting_badge_is_not_new_badge(self):
        achievement = Achievement.objects.create(badge_name=f'Completed: {self.module.title}')
        UserAchievement.objects.create(user=self.student, achievement=achievement)
        self.finish_other_items()
        run = self.start(); self.answer(run)
        self.assertEqual(self.report(run).data['rewards']['new_badges'], [])

    def test_module_completed_by_resource_is_not_reward_for_quest(self):
        run = self.start(); self.answer(run)
        response = self.client.post(f'/api/v1/items/{self.poll.pk}/poll-response/', {'choice': 'opt_0'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        response = self.client.post(f'/api/v1/items/{self.note.pk}/complete/', {}, format='json')
        self.assertIn(response.status_code, [200, 201], response.data)
        rewards = self.report(run).data['rewards']
        self.assertTrue(rewards['module_complete'])
        self.assertEqual(rewards['module_xp'], 0)
        self.assertEqual(rewards['new_badges'], [])

    def test_legacy_module_receipt_can_prove_xp_but_not_new_badge(self):
        self.finish_other_items()
        run = self.start(); self.answer(run)
        RewardLedger.objects.filter(kind='module_completion').update(metadata={})
        rewards = self.report(run).data['rewards']
        self.assertEqual(rewards['module_xp'], 50)
        self.assertEqual(rewards['new_badges'], [])
        self.assertEqual(rewards['badge_attribution_status'], 'legacy_unavailable')

    def test_unknown_legacy_response_does_not_count_as_correct_or_zero_xp(self):
        run = self.start()
        Interaction.objects.create(user=self.student, attempt_id=run, step=self.step, is_correct=True)
        report = self.report(run).data
        self.assertEqual(report['unverified_responses'], 1)
        self.assertEqual(report['graded_steps'], 0)
        self.assertIsNone(report['first_response_accuracy']['value'])
        self.assertIsNone(report['rewards']['step_xp'])

    def test_missing_or_inconsistent_ledger_does_not_confirm_xp(self):
        run = self.start(); self.answer(run)
        receipt = RewardLedger.objects.get(kind='step_completion')
        receipt.earned_delta = 999; receipt.save()
        self.assertIsNone(self.report(run).data['rewards']['earned_xp'])
        receipt.delete()
        self.assertIsNone(self.report(run).data['rewards']['step_xp'])

    def test_unmatched_event_receipt_does_not_confirm_grade(self):
        run = self.start(); self.answer(run)
        Interaction.objects.filter(attempt_id=run).update(response_payload={'event_id': str(uuid4()), 'is_correct': True})
        report = self.report(run).data
        self.assertEqual(report['graded_steps'], 0)
        self.assertIsNone(report['first_response_accuracy']['value'])

    def test_history_returns_only_owned_scoped_runs(self):
        run = self.start(); self.answer(run)
        response = self.client.get(f'/api/v1/quests/{self.quest.pk}/attempts/', {'completion_item_id': str(self.activity.pk)})
        self.assertEqual(response.data['attempts'][0]['attempt_id'], run)
        response = self.client.get(f'/api/v1/quests/{self.quest.pk}/attempts/', {'completion_item_id': str(self.note.pk)})
        self.assertEqual(response.status_code, 403)
        self.client.force_authenticate(self.outsider)
        self.assertIn(self.client.get(f'/api/v1/quests/{self.quest.pk}/attempts/').status_code, [403, 404])

    def test_practice_recommendation_is_authorized_same_class_and_skill(self):
        practice = QuestLine.objects.create(skill=self.skill, name='Teacher approved practice')
        assignment = QuestAssignment.objects.create(quest=practice, class_ref=self.classroom, mode='practice')
        problem = Problem.objects.create(quest=practice, text='2+0')
        ScaffoldedStep.objects.create(problem=problem, skill=self.skill, step_order=1, expected_regex='2')
        run = self.start(); self.answer(run, 'wrong')
        action = self.report(run).data['skills'][0]['next_action']
        self.assertEqual(action['quest_id'], str(practice.pk))
        self.assertEqual(action['assignment_id'], str(assignment.pk))
        assignment.is_active = False; assignment.save()
        self.assertEqual(self.report(run).data['skills'][0]['next_action']['kind'], 'ask_teacher')

    def test_legacy_eligibility_is_unknown_not_independent_or_zero_change(self):
        run = self.start(); self.answer(run)
        Interaction.objects.filter(attempt_id=run).update(mastery_eligible=None, evidence_policy_version='phase2-legacy')
        report = self.report(run).data
        self.assertEqual(report['first_response_accuracy']['value'], 1)
        self.assertIsNone(report['independent_accuracy']['value'])
        self.assertIsNone(report['skills'][0]['mastery_change'])
        self.assertEqual(report['observation_policy_versions'], ['phase2-legacy'])

    def test_interleaved_mastery_changes_are_sum_of_this_runs_observations(self):
        second = self.extra_step()
        run = self.start(); self.answer(run)
        UserMastery.objects.filter(user=self.student).update(p_l=.8)
        self.answer(run, 'wrong', second)
        rows = list(Interaction.objects.filter(attempt_id=run).order_by('timestamp'))
        skill = self.report(run).data['skills'][0]
        self.assertTrue(skill['interleaved_evidence'])
        self.assertAlmostEqual(skill['mastery_change'], sum(row.mastery_after - row.mastery_before for row in rows))
        self.assertNotAlmostEqual(skill['mastery_change'], skill['mastery_after'] - skill['mastery_before'])

    def test_unreleased_other_class_or_empty_practice_is_not_recommended(self):
        practice = QuestLine.objects.create(skill=self.skill, name='Empty practice')
        QuestAssignment.objects.create(quest=practice, class_ref=self.classroom, mode='practice')
        foreign = QuestLine.objects.create(skill=self.skill, name='Other school practice')
        QuestAssignment.objects.create(quest=foreign, class_ref=self.other_class, mode='practice')
        problem = Problem.objects.create(quest=foreign, text='1+1')
        ScaffoldedStep.objects.create(problem=problem, skill=self.skill, step_order=1, expected_regex='2')
        run = self.start(); self.answer(run, 'wrong')
        self.assertEqual(self.report(run).data['skills'][0]['next_action']['kind'], 'ask_teacher')

    def test_first_response_uses_recorded_submission_index_despite_clock_changes(self):
        self.quest.assignments.update(mode='practice')
        run = self.start(); self.answer(run, 'wrong'); self.answer(run)
        first = Interaction.objects.get(attempt_id=run, submission_index=1)
        Interaction.objects.filter(attempt_id=run, submission_index=2).update(timestamp=first.timestamp - timedelta(seconds=1))
        report = self.report(run).data
        self.assertEqual(report['first_response_accuracy']['value'], 0)
        self.assertEqual(report['first_response_accuracy']['denominator'], 1)
