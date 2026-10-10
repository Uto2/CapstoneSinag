from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase


class PhaseTwoMigrationTests(TransactionTestCase):
    def test_opening_preserves_balance_and_keeps_historical_evidence_unknown(self):
        executor = MigrationExecutor(connection)
        executor.migrate([('sinag_core', '0027_quest_deadlines_and_confirmed_rewards')])
        old = executor.loader.project_state([('sinag_core', '0027_quest_deadlines_and_confirmed_rewards')]).apps
        try:
            User = old.get_model('sinag_core', 'SinagUser')
            teacher = User.objects.create(username='migration-teacher', role='teacher')
            student = User.objects.create(username='migration-student', role='student', current_xp=180)
            classroom = old.get_model('sinag_core', 'Class').objects.create(teacher=teacher, name='Migration', grade_level=7, invite_code='P2M001')
            skill = old.get_model('sinag_core', 'Skill').objects.create(name='Migration skill', grade_level=7, term_number=1)
            quest = old.get_model('sinag_core', 'QuestLine').objects.create(skill=skill, name='Migration quest', assigned_class=classroom)
            problem = old.get_model('sinag_core', 'Problem').objects.create(quest=quest, text='1+1')
            step = old.get_model('sinag_core', 'ScaffoldedStep').objects.create(problem=problem, skill=skill, step_order=1, expected_regex='2')
            row = old.get_model('sinag_core', 'Interaction').objects.create(user=student, step=step, is_correct=True)
            run = old.get_model('sinag_core', 'QuestAttempt').objects.create(student=student, quest=quest, class_ref=classroom, step_ids=[str(step.pk)])
            executor = MigrationExecutor(connection)
            executor.migrate([('sinag_core', '0029_phase2_opening_records')])
            current = executor.loader.project_state([('sinag_core', '0029_phase2_opening_records')]).apps
            migrated = current.get_model('sinag_core', 'SinagUser').objects.get(pk=student.pk)
            self.assertEqual(migrated.current_xp, 180); self.assertEqual(migrated.lifetime_xp, 180)
            self.assertTrue(migrated.lifetime_xp_is_estimate)
            opening = current.get_model('sinag_core', 'RewardLedger').objects.get(user_id=student.pk, source_key='opening')
            self.assertEqual(opening.balance_delta, 180); self.assertEqual(opening.earned_delta, 0)
            historical = current.get_model('sinag_core', 'Interaction').objects.get(pk=row.pk)
            self.assertIsNone(historical.event_id); self.assertIsNone(historical.mastery_before)
            self.assertIsNone(historical.occurred_at); self.assertIsNone(historical.xp_awarded)
            attempt = current.get_model('sinag_core', 'QuestAttempt').objects.get(pk=run.pk)
            self.assertEqual(attempt.assignment.class_ref_id, classroom.pk)
            self.assertEqual(attempt.content_snapshot, []); self.assertEqual(attempt.content_version, '')
        finally:
            executor = MigrationExecutor(connection)
            executor.migrate(executor.loader.graph.leaf_nodes())
