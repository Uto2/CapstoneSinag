from uuid import uuid4
from datetime import timedelta
from unittest.mock import patch
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import (
    QuestLine, QuestProgress, QuestAttempt, ScaffoldedStep, Interaction,
    Enrollment, LessonItemProgress, ModuleCompletion, UserAchievement,
)
from . import tests_phase0


class AssignmentCompletionTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def start(self, item=True):
        return self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)} if item else {}, format='json')

    def submit(self, run, step=None, answer='wrong', item=True):
        payload = {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'step_id': str((step or self.step).pk), 'answer': answer, 'attempt_id': run}
        if item:
            payload['completion_item_id'] = str(self.activity.pk)
        return self.client.post('/api/v1/bkt/interaction/', payload, format='json')

    def unassign(self):
        self.quest.assignments.update(is_active=False)
        self.quest.assigned_class = None; self.quest.save()

    def assign(self, **extra):
        self.client.force_authenticate(self.teacher)
        return self.client.post(f'/api/v1/classes/{self.classroom.pk}/assign-quest/',
            {'quest_id': str(self.quest.pk), **extra}, format='json')

    def test_assignment_roster_and_idempotent_retry(self):
        self.unassign()
        self.assertEqual(self.assign().status_code, 201)
        self.assertEqual(self.assign().status_code, 200)
        self.assertEqual(QuestProgress.objects.filter(quest=self.quest, student=self.student).count(), 1)

    def test_assignment_rolls_back_when_progress_creation_fails(self):
        self.unassign()
        with patch('sinag_core.models.QuestProgress.objects.bulk_create', side_effect=RuntimeError('roster failed')):
            with self.assertRaises(RuntimeError):
                self.assign()
        self.quest.refresh_from_db()
        self.assertIsNone(self.quest.assigned_class_id)
        self.assertIsNone(self.quest.due_date)
        self.assertFalse(QuestProgress.objects.exists())

    def test_invalid_due_date_leaves_assignment_unchanged(self):
        self.unassign()
        self.assertEqual(self.assign(due_date='invalid').status_code, 400)
        self.quest.refresh_from_db(); self.assertIsNone(self.quest.assigned_class_id)

    def test_late_assignment_and_submission_are_recorded_honestly(self):
        self.unassign()
        self.assertEqual(self.assign(due_date=(timezone.now() - timedelta(days=1)).isoformat()).status_code, 201)
        self.assertEqual(QuestProgress.objects.get(student=self.student).status, 'overdue')
        self.client.force_authenticate(self.student)
        run = self.start().data['attempt_id']
        self.assertEqual(self.submit(run).status_code, 200)
        self.assertEqual(QuestProgress.objects.get(student=self.student).status, 'completed')

    def test_new_enrollment_receives_existing_homework(self):
        self.outsider.school = self.school; self.outsider.save()
        Enrollment.objects.create(student=self.outsider, enrolled_class=self.classroom)
        self.assertTrue(QuestProgress.objects.filter(student=self.outsider, quest=self.quest).exists())

    def test_enrollment_rolls_back_when_homework_roster_fails(self):
        with patch('sinag_core.models.QuestProgress.objects.bulk_create', side_effect=RuntimeError('roster failed')):
            with self.assertRaises(RuntimeError):
                Enrollment.objects.create(student=self.outsider, enrolled_class=self.classroom)
        self.assertFalse(Enrollment.objects.filter(student=self.outsider, enrolled_class=self.classroom).exists())

    def test_empty_quest_cannot_be_assigned(self):
        self.unassign(); self.problem.delete()
        self.assertEqual(self.assign().status_code, 400)
        self.quest.refresh_from_db(); self.assertIsNone(self.quest.assigned_class_id)

    def test_student_homework_payload_has_activity_context_and_own_status(self):
        response = self.client.get('/api/v1/classes/my-modules/')
        self.assertEqual(response.data['modules'][0]['completion_item_id'], str(self.activity.pk))
        run = self.start().data['attempt_id']
        self.submit(run)
        response = self.client.get('/api/v1/classes/my-modules/')
        self.assertEqual(response.data['modules'][0]['progress'][0]['status'], 'completed')

    def test_historical_module_completion_backfill_preserves_balance(self):
        from importlib import import_module
        from types import SimpleNamespace
        from django.apps import apps
        from django.db import connection
        for item in [self.activity, self.note, self.poll]:
            LessonItemProgress.objects.create(student=self.student, item=item)
        migration = import_module('sinag_core.migrations.0025_assignment_completion_runs')
        migration.preserve_existing_completions(apps, SimpleNamespace(connection=connection))
        self.assertEqual(ModuleCompletion.objects.get(student=self.student).xp_awarded, 0)
        response = self.client.post(f'/api/v1/items/{self.note.pk}/complete/')
        self.assertEqual(response.data['xp_awarded'], 0)
        self.student.refresh_from_db(); self.assertEqual(self.student.current_xp, 20)

    def test_roster_removal_revokes_run_and_removes_homework(self):
        run = self.start().data['attempt_id']
        self.client.force_authenticate(self.teacher)
        response = self.client.delete(f'/api/v1/classes/{self.classroom.pk}/roster/{self.student.pk}/')
        self.assertEqual(response.status_code, 204)
        self.assertFalse(QuestProgress.objects.filter(student=self.student).exists())
        self.client.force_authenticate(self.student)
        self.assertEqual(self.submit(run).status_code, 403)

    def test_unassignment_removes_homework_and_invalidates_unfinished_run(self):
        run = self.start().data['attempt_id']
        self.client.force_authenticate(self.teacher)
        response = self.client.post(f'/api/v1/classes/{self.classroom.pk}/unassign-quest/{self.quest.pk}/')
        self.assertEqual(response.status_code, 204)
        self.assertFalse(self.quest.assignments.filter(is_active=True).exists())
        self.assertFalse(QuestProgress.objects.filter(quest=self.quest).exists())
        self.assertEqual(QuestAttempt.objects.get(pk=run).state, 'cancelled')

    def test_other_class_cannot_take_existing_assignment(self):
        self.client.force_authenticate(self.other_teacher)
        self.assertEqual(self.client.post(f'/api/v1/classes/{self.other_class.pk}/assign-quest/',
            {'quest_id': str(self.quest.pk)}, format='json').status_code, 403)
        self.quest.refresh_from_db(); self.assertEqual(self.quest.assigned_class_id, self.classroom.pk)

    def test_historical_interaction_cannot_complete_new_activity(self):
        Interaction.objects.create(user=self.student, step=self.step, is_correct=True)
        self.assertEqual(self.client.post(f'/api/v1/items/{self.activity.pk}/complete/').status_code, 403)
        self.start()
        self.assertFalse(LessonItemProgress.objects.filter(item=self.activity).exists())

    def test_all_steps_finalize_without_victory_and_update_teacher_stats(self):
        second = ScaffoldedStep.objects.create(problem=self.problem, skill=self.skill, step_order=2, expected_regex='3')
        run = self.start().data['attempt_id']
        first = self.submit(run)
        self.assertFalse(first.data['completion']['quest_complete'])
        self.assertFalse(LessonItemProgress.objects.filter(item=self.activity).exists())
        last = self.submit(run, second)
        self.assertTrue(last.data['completion']['quest_complete'])
        self.assertFalse(last.data['is_correct'])
        self.assertTrue(LessonItemProgress.objects.filter(item=self.activity).exists())
        self.assertEqual(QuestProgress.objects.get(student=self.student).status, 'completed')
        self.client.force_authenticate(self.teacher)
        stats = self.client.get(f'/api/v1/classes/{self.classroom.pk}/analytics/').data
        self.assertEqual(stats['class_stats']['homework_completion'], 100)

    def test_run_is_owner_and_context_scoped(self):
        run = self.start().data['attempt_id']
        self.assertEqual(self.submit(run, item=False).status_code, 403)
        self.client.force_authenticate(self.outsider)
        self.assertIn(self.submit(run).status_code, [403, 404])
        self.assertFalse(Interaction.objects.exists())

    def test_resume_and_content_changes_are_explicit(self):
        run = self.start().data['attempt_id']
        self.assertEqual(self.start().data['attempt_id'], run)
        ScaffoldedStep.objects.create(problem=self.problem, skill=self.skill, step_order=2, expected_regex='3')
        self.assertEqual(self.submit(run).status_code, 400)
        self.assertFalse(Interaction.objects.exists())

    def test_last_poll_awards_module_once_and_retries_report_current_state(self):
        run = self.start().data['attempt_id']
        self.submit(run)
        self.client.post(f'/api/v1/items/{self.note.pk}/complete/')
        url = f'/api/v1/items/{self.poll.pk}/poll-response/'
        response = self.client.post(url, {'choice': 'opt_0'}, format='json')
        self.assertTrue(response.data['completion']['module_complete'])
        self.assertEqual(response.data['completion']['xp_awarded'], 50)
        repeated = self.client.post(url, {'choice': 'opt_1'}, format='json')
        self.assertEqual(repeated.data['completion']['xp_awarded'], 0)
        self.assertEqual(ModuleCompletion.objects.count(), 1)
        self.assertEqual(UserAchievement.objects.filter(user=self.student).count(), 1)
        self.student.refresh_from_db(); self.assertEqual(self.student.current_xp, 70)
        repeated = self.client.post(f'/api/v1/items/{self.note.pk}/complete/')
        self.assertTrue(repeated.data['module_complete']); self.assertEqual(repeated.data['xp_awarded'], 0)

    def test_poll_cannot_be_completed_without_answer(self):
        self.assertEqual(self.client.post(f'/api/v1/items/{self.poll.pk}/complete/').status_code, 403)

    def test_reward_claim_has_database_uniqueness(self):
        ModuleCompletion.objects.create(student=self.student, module=self.module)
        with self.assertRaises(IntegrityError), transaction.atomic():
            ModuleCompletion.objects.create(student=self.student, module=self.module)

    def test_completion_failure_rolls_back_answer_and_progress(self):
        run = self.start().data['attempt_id']
        with patch('api.completion.complete_item_locked', side_effect=RuntimeError('completion failed')):
            with self.assertRaises(RuntimeError):
                self.submit(run, answer='2')
        self.assertFalse(Interaction.objects.exists())
        self.assertFalse(LessonItemProgress.objects.exists())
        self.student.refresh_from_db(); self.assertEqual(self.student.current_xp, 20)
        self.assertIsNone(QuestAttempt.objects.get(pk=run).completed_at)

    def test_standalone_assignment_finalizes_homework(self):
        self.activity.delete()
        run = self.start(item=False).data['attempt_id']
        self.assertTrue(self.submit(run, item=False).data['completion']['quest_complete'])
        self.assertEqual(QuestProgress.objects.get(student=self.student).status, 'completed')

    def test_assignment_to_student_submission_to_teacher_summary(self):
        self.unassign()
        self.assertEqual(self.assign().status_code, 201)
        self.client.force_authenticate(self.student)
        homework = self.client.get('/api/v1/classes/my-modules/').data['modules'][0]
        self.assertEqual(homework['progress'][0]['status'], 'pending')
        run = self.start().data['attempt_id']
        response = self.submit(run, answer='wrong')
        self.assertTrue(response.data['completion']['quest_complete'])
        self.assertEqual(self.client.get('/api/v1/classes/my-modules/').data['modules'][0]['progress'][0]['status'], 'completed')
        self.client.post(f'/api/v1/items/{self.note.pk}/complete/')
        poll = self.client.post(f'/api/v1/items/{self.poll.pk}/poll-response/', {'choice': 'opt_0'}, format='json')
        self.assertEqual(poll.data['completion']['xp_awarded'], 50)
        status = self.client.get(f'/api/v1/quests/{self.quest.pk}/run-status/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'attempt_id': run}).data
        self.assertTrue(status['quest_complete']); self.assertTrue(status['module_complete'])
        self.client.force_authenticate(self.teacher)
        summary = self.client.get(f'/api/v1/classes/{self.classroom.pk}/roster/{self.student.pk}/profile/').data
        self.assertEqual(summary['homework_completed'], 1)
        self.assertEqual(summary['homework_assigned'], 1)


# SQLite does not exercise SELECT FOR UPDATE. Run these on an isolated PostgreSQL
# test database before rollout; they deliberately skip in the fast local suite.
from unittest import skipUnless
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from django.db import connection, close_old_connections
from rest_framework.test import APIClient, APITransactionTestCase


@skipUnless(connection.vendor == 'postgresql', 'Requires isolated PostgreSQL for row-lock concurrency')
class ConcurrentCompletionTests(APITransactionTestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def race(self, calls):
        barrier = Barrier(len(calls))
        def call(spec):
            close_old_connections()
            try:
                client = APIClient(); client.force_authenticate(self.student)
                barrier.wait(timeout=10)
                return client.post(*spec, format='json')
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=len(calls)) as pool:
            return list(pool.map(call, calls))

    def test_same_last_item_concurrently_rewards_once(self):
        self.activity.status = 'draft'; self.activity.save()
        self.poll.status = 'draft'; self.poll.save()
        url = f'/api/v1/items/{self.note.pk}/complete/'
        responses = self.race([(url, {}), (url, {})])
        self.assertTrue(all(r.status_code in [200, 201] for r in responses))
        self.assertEqual(sum(r.data['xp_awarded'] for r in responses), 50)
        self.assertEqual(ModuleCompletion.objects.count(), 1)
        self.assertEqual(UserAchievement.objects.filter(user=self.student).count(), 1)
        self.student.refresh_from_db(); self.assertEqual(self.student.current_xp, 70)

    def test_two_final_items_concurrently_rewards_once(self):
        self.activity.status = 'draft'; self.activity.save()
        responses = self.race([
            (f'/api/v1/items/{self.note.pk}/complete/', {}),
            (f'/api/v1/items/{self.poll.pk}/poll-response/', {'choice': 'opt_0'}),
        ])
        self.assertTrue(all(r.status_code in [200, 201] for r in responses))
        rewards = [r.data.get('completion', r.data)['xp_awarded'] for r in responses]
        self.assertEqual(sum(rewards), 50)
        self.assertEqual(ModuleCompletion.objects.count(), 1)
        self.student.refresh_from_db(); self.assertEqual(self.student.current_xp, 70)
