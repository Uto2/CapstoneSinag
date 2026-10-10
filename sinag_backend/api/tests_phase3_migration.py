from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase


class ProgressionMigrationTests(TransactionTestCase):
    def test_flags_realign_without_inventing_historical_evidence(self):
        before = [('sinag_core', '0030_preserve_reusable_quest')]
        after = [('sinag_core', '0032_align_mastery_flags')]
        executor = MigrationExecutor(connection); executor.migrate(before)
        old = executor.loader.project_state(before).apps
        try:
            User = old.get_model('sinag_core', 'SinagUser')
            teacher = User.objects.create(username='p3-migration-teacher', role='teacher')
            student = User.objects.create(username='p3-migration-student', role='student', current_xp=20, lifetime_xp=20)
            classroom = old.get_model('sinag_core', 'Class').objects.create(teacher=teacher, name='Migration', grade_level=7, invite_code='P3M001')
            Skill = old.get_model('sinag_core', 'Skill')
            skill = Skill.objects.create(name='Current', grade_level=7, term_number=1)
            other = Skill.objects.create(name='Other', grade_level=7, term_number=1)
            Mastery = old.get_model('sinag_core', 'UserMastery')
            low = Mastery.objects.create(user=student, skill=skill, p_l=.94, is_mastered=True)
            high = Mastery.objects.create(user=student, skill=other, p_l=.95, is_mastered=False)
            quest = old.get_model('sinag_core', 'QuestLine').objects.create(skill=skill, name='Quiz', assigned_class=classroom)
            problem = old.get_model('sinag_core', 'Problem').objects.create(quest=quest, text='1+1')
            step = old.get_model('sinag_core', 'ScaffoldedStep').objects.create(problem=problem, skill=skill, step_order=1, expected_regex='2')
            observation = old.get_model('sinag_core', 'Interaction').objects.create(user=student, step=step, is_correct=True)
            run = old.get_model('sinag_core', 'QuestAttempt').objects.create(student=student, quest=quest, class_ref=classroom, step_ids=[str(step.pk)])
            executor = MigrationExecutor(connection); executor.migrate(after)
            current = executor.loader.project_state(after).apps
            Mastery = current.get_model('sinag_core', 'UserMastery')
            self.assertFalse(Mastery.objects.get(pk=low.pk).is_mastered)
            self.assertTrue(Mastery.objects.get(pk=high.pk).is_mastered)
            self.assertEqual(Mastery.objects.get(pk=low.pk).p_l, .94)
            observation = current.get_model('sinag_core', 'Interaction').objects.get(pk=observation.pk)
            self.assertIsNone(observation.mastery_eligible); self.assertIsNone(observation.mastery_before)
            self.assertEqual(observation.normalized_answer, '')
            self.assertEqual(current.get_model('sinag_core', 'QuestAttempt').objects.get(pk=run.pk).evidence_policy_version, 'bkt-legacy-v1')
            migrated = current.get_model('sinag_core', 'SinagUser').objects.get(pk=student.pk)
            self.assertEqual(migrated.current_xp, 20); self.assertEqual(migrated.lifetime_xp, 20)
        finally:
            executor = MigrationExecutor(connection); executor.migrate(executor.loader.graph.leaf_nodes())
