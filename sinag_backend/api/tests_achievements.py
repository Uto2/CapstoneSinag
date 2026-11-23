from datetime import timedelta
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import (Achievement, UserAchievement, LessonItemProgress,
    QuestAttempt, Problem, ScaffoldedStep, Interaction)
from . import tests_phase0
from .achievements import BADGES, ensure_catalog, evaluate_badges


class LearningBadgeTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def test_catalog_has_all_learning_badges_without_timed_requirements(self):
        Achievement.objects.create(badge_name='Completed: Old Module', description='Legacy', icon_asset='')
        ensure_catalog()
        self.assertEqual(set(Achievement.objects.filter(badge_name__in=BADGES).values_list(
            'badge_name', flat=True)), set(BADGES))
        descriptions = ' '.join(description for description, _, _ in BADGES.values()).lower()
        self.assertNotIn('time limit', descriptions)
        self.assertNotIn('quickly', descriptions)
        self.assertIn('Skilled Solver', BADGES)
        response = self.client.get('/api/v1/achievements/')
        rows = response.data['results'] if isinstance(response.data, dict) else response.data
        self.assertEqual({row['badge_name'] for row in rows}, set(BADGES))

    def test_first_steps_requires_learning_and_is_awarded_only_once(self):
        evaluate_badges(self.student)
        self.assertFalse(UserAchievement.objects.filter(user=self.student,
            achievement__badge_name='First Steps').exists())
        LessonItemProgress.objects.create(student=self.student, item=self.note)

        evaluate_badges(self.student)
        evaluate_badges(self.student)

        self.assertEqual(UserAchievement.objects.filter(user=self.student,
            achievement__badge_name='First Steps').count(), 1)

    def test_assessment_badges_use_independent_first_answers_without_a_timer(self):
        steps = [self.step]
        for index in range(2, 6):
            problem = Problem.objects.create(quest=self.quest, text=f'{index}+0')
            steps.append(ScaffoldedStep.objects.create(problem=problem, skill=self.skill,
                step_order=1, expected_regex=str(index)))
        attempt = QuestAttempt.objects.create(student=self.student, quest=self.quest,
            class_ref=self.classroom, mode='assessment', state='finalized', completed_at=timezone.now(),
            expires_at=None, step_ids=[str(step.pk) for step in steps], content_snapshot=[])
        for step in steps:
            Interaction.objects.create(user=self.student, attempt=attempt, step=step,
                is_correct=True, mastery_eligible=True, xp_awarded=0)

        evaluate_badges(self.student, attempt=attempt)

        names = set(UserAchievement.objects.filter(user=self.student).values_list(
            'achievement__badge_name', flat=True))
        self.assertIn('Quest Starter', names)
        self.assertIn('Flawless Victory', names)

    def test_streak_counts_learning_activity_days_not_login_days(self):
        progress = []
        for index in range(7):
            item = self.note if index == 0 else self.module.items.create(
                title=f'Reading {index}', type='note', status='published')
            row = LessonItemProgress.objects.create(student=self.student, item=item)
            LessonItemProgress.objects.filter(pk=row.pk).update(
                completed_at=timezone.now() - timedelta(days=6-index))
            progress.append(row)

        evaluate_badges(self.student)

        self.assertTrue(UserAchievement.objects.filter(user=self.student,
            achievement__badge_name='Streak Master').exists())
