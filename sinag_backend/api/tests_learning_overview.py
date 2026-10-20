from rest_framework.test import APITestCase
from sinag_core.models import (Skill, LessonModule, LessonItem, LessonItemProgress,
    UserMastery, ClassSkillPrerequisite)
from . import tests_phase0


class LearningOverviewTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def overview(self):
        response = self.client.get('/api/v1/classes/my-lesson-modules/')
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def test_unassessed_is_not_zero_and_completion_does_not_mean_mastery(self):
        first = self.overview()
        self.assertEqual(first['learning_overview']['recommended_module_id'], str(self.module.pk))
        self.assertIsNone(first['learning_overview']['skills'][0]['p_l'])
        for item in [self.activity, self.poll, self.note]:
            LessonItemProgress.objects.create(student=self.student, item=item)
        complete = self.overview()
        self.assertEqual(complete['modules'][0]['learning_status'], 'needs_practice')
        self.assertEqual(complete['learning_overview']['mastered_skills'], 0)
        self.assertIsNone(complete['learning_overview']['recommended_module_id'])
        self.assertIn('new independent assessment', complete['learning_overview']['message'])

    def test_threshold_unlocks_next_skill_and_recommends_it(self):
        skill = Skill.objects.create(name='Next skill', grade_level=7, term_number=1)
        module = LessonModule.objects.create(class_ref=self.classroom, skill=skill,
            title='Next topic', order=2, is_published=True)
        LessonItem.objects.create(module=module, title='Next lesson', type='note', status='published')
        ClassSkillPrerequisite.objects.create(class_ref=self.classroom, skill=skill, required_skill=self.skill)
        for item in [self.activity, self.poll, self.note]:
            LessonItemProgress.objects.create(student=self.student, item=item)
        record = UserMastery.objects.create(user=self.student, skill=self.skill, p_l=.9499)
        before = self.overview()
        self.assertTrue(before['modules'][1]['is_locked'])
        self.assertEqual(self.client.get(f'/api/v1/modules/{module.pk}/').status_code, 403)
        record.p_l = .95
        record.save()
        after = self.overview()
        self.assertFalse(after['modules'][1]['is_locked'])
        self.assertEqual(after['learning_overview']['recommended_module_id'], str(module.pk))
        self.assertEqual(after['learning_overview']['mastered_skills'], 1)
        self.assertEqual(self.client.get(f'/api/v1/modules/{module.pk}/').status_code, 200)

    def test_locked_mastered_topic_still_cannot_be_recommended(self):
        self.classroom.term1_locked = True
        self.classroom.save()
        data = self.overview()
        self.assertIsNone(data['learning_overview']['recommended_module_id'])
        self.assertEqual(data['modules'][0]['items'], [])

    def test_multiple_modules_share_one_skill_count(self):
        LessonModule.objects.create(class_ref=self.classroom, skill=self.skill,
            title='Another lesson', is_published=True)
        self.assertEqual(self.overview()['learning_overview']['total_skills'], 1)

    def test_pilot_answers_update_bkt_and_unlock_next_topic(self):
        from io import StringIO
        from uuid import uuid4
        from django.core.management import call_command
        from django.utils import timezone
        from sinag_core.management.commands.seed_grade7_mastery_pilot import pilot_id
        from sinag_core.models import ScaffoldedStep
        options = {'class_id': str(self.classroom.pk), 'stdout': StringIO()}
        call_command('seed_grade7_mastery_pilot', **options)
        count = LessonModule.objects.count()
        call_command('seed_grade7_mastery_pilot', **options)
        self.assertEqual(LessonModule.objects.count(), count)
        first = LessonModule.objects.get(pk=pilot_id(f'{self.classroom.pk}:angle-pairs'))
        second = LessonModule.objects.get(pk=pilot_id(f'{self.classroom.pk}:polygon-angles'))
        self.assertFalse(first.is_published)
        self.assertFalse(first.items.exclude(status='draft').exists())
        # Simulate teacher review and publication without touching the shared DB.
        for module in [first, second]:
            module.is_published = True
            module.save()
            module.items.update(status='published', reviewed_by=self.teacher, reviewed_at=timezone.now())
        before = self.overview()
        self.assertTrue(next(m for m in before['modules'] if m['id'] == str(second.pk))['is_locked'])
        activity = first.items.get(type='activity')
        run = self.client.post(f'/api/v1/quests/{activity.quest_id}/start/',
            {'completion_item_id': str(activity.pk)}, format='json')
        self.assertEqual(run.status_code, 200, run.data)
        for step in ScaffoldedStep.objects.filter(problem__quest_id=activity.quest_id):
            response = self.client.post('/api/v1/bkt/interaction/', {
                'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(),
                'attempt_id': run.data['attempt_id'], 'completion_item_id': str(activity.pk),
                'step_id': str(step.pk), 'answer': step.expected_display,
            }, format='json')
            self.assertEqual(response.status_code, 200, response.data)
        after = self.overview()
        self.assertTrue(next(m for m in after['modules'] if m['id'] == str(first.pk))['mastery']['is_mastered'])
        self.assertFalse(next(m for m in after['modules'] if m['id'] == str(second.pk))['is_locked'])
        # Hide the unrelated fixture module to check the pilot recommendation.
        self.module.is_published = False
        self.module.save()
        self.assertEqual(self.overview()['learning_overview']['recommended_module_id'], str(second.pk))
