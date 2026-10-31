from uuid import uuid4
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import Problem, ScaffoldedStep, LessonModule, LessonItem, LessonItemProgress, LearningAccessOverride
from . import tests_phase0
from .availability import ModuleAvailabilityContext, module_status


class PlacementTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def prepare(self):
        for i in range(2):
            problem = Problem.objects.create(quest=self.quest, text=f'Distinct problem {i}')
            ScaffoldedStep.objects.create(problem=problem, skill=self.skill, expected_regex='2', step_order=1)
        result = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)}, format='json')
        run = result.data['attempt_id']
        for step in ScaffoldedStep.objects.filter(problem__quest=self.quest):
            response = self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()),
                'occurred_at': timezone.now().isoformat(), 'attempt_id': run, 'step_id': str(step.pk),
                'completion_item_id': str(self.activity.pk), 'answer': '2'}, format='json')
            self.assertEqual(response.status_code, 200, response.data)
        self.target = LessonModule.objects.create(class_ref=self.classroom, skill=self.skill,
            title='Successor', is_published=True, prerequisite=self.module)
        LessonItem.objects.create(module=self.target, type='note', status='published', title='Next lesson')
        return {'module_id': str(self.target.pk), 'attempt_id': run, 'coverage_reviewed': True,
            'reason': 'Teacher reviewed coverage and independent assessment evidence.'}

    def grant(self, payload):
        return self.client.post(f'/api/v1/classes/{self.classroom.pk}/placement-exemptions/', payload, format='json')

    def test_teacher_placement_unlocks_without_fabricating_completion_and_revokes(self):
        payload = self.prepare()
        before = set(LessonItemProgress.objects.values_list('pk', flat=True))
        self.assertFalse(module_status(self.student, self.target)['available'])
        self.client.force_authenticate(self.teacher)
        response = self.grant(payload)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(before, set(LessonItemProgress.objects.values_list('pk', flat=True)))
        self.assertFalse(response.data['completion_credit'])
        self.assertTrue(module_status(self.student, self.target)['placement_exemption'])
        modules = list(LessonModule.objects.filter(class_ref=self.classroom).select_related('skill').prefetch_related('items'))
        completed = set(LessonItemProgress.objects.filter(student=self.student).values_list('item_id', flat=True))
        context = ModuleAvailabilityContext(self.student, self.classroom, modules, completed)
        self.assertEqual(module_status(self.student, self.target), module_status(self.student, self.target, context))
        self.client.force_authenticate(self.student)
        listing = self.client.get('/api/v1/classes/my-lesson-modules/').data
        prior = next(row for row in listing['modules'] if row['id'] == str(self.module.pk))
        self.assertFalse(prior['is_complete'])
        self.classroom.term1_locked = True; self.classroom.save()
        self.assertFalse(module_status(self.student, self.target)['available'])
        self.classroom.term1_locked = False; self.classroom.save()
        self.client.force_authenticate(self.teacher)
        revoked = self.client.post(f"/api/v1/classes/{self.classroom.pk}/access-overrides/{response.data['id']}/revoke/")
        self.assertEqual(revoked.status_code, 200)
        self.assertFalse(module_status(self.student, self.target)['available'])

    def test_student_other_teacher_and_missing_attestation_are_rejected(self):
        payload = self.prepare()
        self.assertIn(self.grant(payload).status_code, [403, 404])
        self.client.force_authenticate(self.other_teacher)
        self.assertEqual(self.grant(payload).status_code, 404)
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.grant({**payload, 'coverage_reviewed': False}).status_code, 400)
        self.assertFalse(LearningAccessOverride.objects.exists())

    def test_changed_prerequisite_invalidates_placement(self):
        payload = self.prepare(); self.client.force_authenticate(self.teacher)
        self.assertEqual(self.grant(payload).status_code, 201)
        replacement = LessonModule.objects.create(class_ref=self.classroom, skill=self.skill, title='New prerequisite', is_published=True)
        LessonItem.objects.create(module=replacement, type='note', status='published', title='New requirement')
        self.target.prerequisite = replacement; self.target.save()
        self.assertFalse(module_status(self.student, self.target)['available'])

    def test_candidate_list_is_scoped_and_contains_no_answers(self):
        payload = self.prepare(); self.client.force_authenticate(self.teacher)
        url = f'/api/v1/classes/{self.classroom.pk}/placement-exemptions/'
        result = self.client.get(url, {'student_id': str(self.student.pk)})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.data['attempts'][0]['id'], payload['attempt_id'])
        self.assertEqual(set(result.data['attempts'][0]), {'id', 'name', 'completed_at'})
        self.assertEqual(self.client.get(url, {'student_id': str(self.outsider.pk)}).status_code, 403)

    def test_practice_hinted_changed_content_and_foreign_student_evidence_rejected(self):
        from sinag_core.models import QuestAttempt, Interaction
        payload = self.prepare(); self.client.force_authenticate(self.teacher)
        run = QuestAttempt.objects.get(pk=payload['attempt_id'])
        run.mode = 'practice'; run.save()
        self.assertEqual(self.grant(payload).status_code, 400)
        run.mode = 'assessment'; run.save()
        self.assertEqual(self.grant({**payload, 'student_id': str(self.outsider.pk)}).status_code, 400)
        evidence = Interaction.objects.filter(attempt=run).first()
        evidence.mastery_eligible = False; evidence.save()
        self.assertEqual(self.grant(payload).status_code, 400)
        evidence.mastery_eligible = True; evidence.save()
        self.step.expected_regex = '3'; self.step.save()
        self.assertEqual(self.grant(payload).status_code, 400)
        self.assertFalse(LearningAccessOverride.objects.exists())

    def test_expiry_and_teacher_change_end_exemption(self):
        from datetime import timedelta
        payload = self.prepare(); self.client.force_authenticate(self.teacher)
        response = self.grant(payload); self.assertEqual(response.status_code, 201)
        grant = LearningAccessOverride.objects.get(pk=response.data['id'])
        grant.expires_at = timezone.now() - timedelta(seconds=1); grant.save()
        self.assertFalse(module_status(self.student, self.target)['available'])
        grant.expires_at = timezone.now() + timedelta(days=1); grant.save()
        self.classroom.teacher = self.other_teacher; self.classroom.save()
        self.assertFalse(module_status(self.student, self.target)['available'])
