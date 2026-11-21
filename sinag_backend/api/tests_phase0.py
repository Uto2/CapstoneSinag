from uuid import uuid4
from datetime import timedelta
from unittest.mock import patch
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import (
    School, SinagUser, Class, Enrollment, Skill, LessonModule, LessonItem,
    QuestLine, Problem, ScaffoldedStep, Interaction, UserMastery,
    LessonItemProgress, LessonTemplate, LessonReviewQueue,
)


class PhaseZeroBoundaryTests(APITestCase):
    def setUp(self):
        self.school = School.objects.create(name='One', school_code='ONE', region='VII')
        self.other_school = School.objects.create(name='Two', school_code='TWO', region='VII')
        self.teacher = SinagUser.objects.create_user(username='teacher-one', role='teacher', school=self.school)
        self.other_teacher = SinagUser.objects.create_user(username='teacher-two', role='teacher', school=self.other_school)
        self.student = SinagUser.objects.create_user(username='student-one', role='student', school=self.school, current_xp=20)
        self.outsider = SinagUser.objects.create_user(username='student-two', role='student', school=self.other_school)
        self.admin = SinagUser.objects.create_user(username='admin-one', role='admin', school=self.school)
        self.classroom = Class.objects.create(teacher=self.teacher, name='A', grade_level=7, invite_code='CODE01')
        self.other_class = Class.objects.create(teacher=self.other_teacher, name='B', grade_level=7, invite_code='CODE02')
        Enrollment.objects.create(student=self.student, enrolled_class=self.classroom)
        self.skill = Skill.objects.create(name='Addition', grade_level=7, term_number=1)
        self.module = LessonModule.objects.create(class_ref=self.classroom, skill=self.skill, title='Unit', is_published=True)
        self.quest = QuestLine.objects.create(skill=self.skill, name='Practice', assigned_class=self.classroom)
        self.activity = LessonItem.objects.create(module=self.module, title='Practice', type='activity', status='published', quest=self.quest)
        self.poll = LessonItem.objects.create(module=self.module, title='Poll', type='poll', status='published', content={'options': ['Yes', 'No']})
        self.note = LessonItem.objects.create(module=self.module, title='Read', type='note', status='published')
        self.problem = Problem.objects.create(quest=self.quest, text='1+1')
        self.step = ScaffoldedStep.objects.create(problem=self.problem, skill=self.skill, step_order=1, expected_regex='2')
        self.client.force_authenticate(self.student)

    def submit(self):
        run = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/', {'completion_item_id': str(self.activity.pk)}, format='json')
        return self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'step_id': str(self.step.pk), 'answer': '2', 'completion_item_id': str(self.activity.pk), 'attempt_id': run.data.get('attempt_id')}, format='json')

    def test_student_standard_and_custom_mutations_are_denied(self):
        for endpoint, payload in [('modules', {'title': 'Changed'}), ('items', {'title': 'Changed'})]:
            pk = self.module.pk if endpoint == 'modules' else self.note.pk
            for verb in ['patch', 'put', 'delete']:
                with self.subTest(endpoint=endpoint, verb=verb):
                    response = getattr(self.client, verb)(f'/api/v1/{endpoint}/{pk}/', payload, format='json')
                    self.assertEqual(response.status_code, 403)
            self.assertEqual(self.client.post(f'/api/v1/{endpoint}/', {}, format='json').status_code, 403)
        for action in ['toggle-publish', 'approve', 'reorder']:
            self.assertEqual(self.client.patch(f'/api/v1/items/{self.note.pk}/{action}/', {}, format='json').status_code, 403)
        self.assertEqual(self.client.delete(f'/api/v1/items/{self.note.pk}/reject/').status_code, 403)
        self.note.refresh_from_db()
        self.assertEqual(self.note.title, 'Read')

    def test_teacher_ownership_and_reparenting(self):
        self.client.force_authenticate(self.other_teacher)
        self.assertEqual(self.client.patch(f'/api/v1/items/{self.note.pk}/', {'title': 'X'}, format='json').status_code, 404)
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.patch(f'/api/v1/modules/{self.module.pk}/', {'class_ref': str(self.other_class.pk)}, format='json').status_code, 403)
        self.assertEqual(self.client.patch(f'/api/v1/items/{self.note.pk}/', {'title': 'Updated'}, format='json').status_code, 200)

    def test_completed_curriculum_quiz_can_start_a_separate_practice_replay(self):
        LessonItemProgress.objects.create(student=self.student, item=self.activity)
        response = self.client.post(
            f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk), 'practice': True},
            format='json',
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['mode'], 'practice')
        attempt = self.student.quest_attempts.get(pk=response.data['attempt_id'])
        self.assertEqual(attempt.mode, 'practice')

    def test_incomplete_curriculum_quiz_cannot_be_opened_as_practice(self):
        response = self.client.post(
            f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk), 'practice': True},
            format='json',
        )
        self.assertEqual(response.status_code, 400)

    def test_next_island_locks_without_graying_its_internal_module_list(self):
        next_skill = Skill.objects.create(name='Zeta geometry', grade_level=7, term_number=1)
        next_module = LessonModule.objects.create(
            class_ref=self.classroom, skill=next_skill, title='Next topic lesson', is_published=True,
        )
        LessonItem.objects.create(module=next_module, title='Next note', type='note', status='published')

        curriculum = self.client.get('/api/v1/classes/my-lesson-modules/').data
        next_island = next(row for row in curriculum['skills'] if row['id'] == str(next_skill.pk))
        next_lesson = next(row for row in curriculum['modules'] if row['id'] == str(next_module.pk))
        self.assertTrue(next_island['is_locked'])
        self.assertEqual(next_island['lock_reason'], 'previous_topic_incomplete')
        self.assertFalse(next_lesson['is_locked'])

        for item in self.module.items.exclude(type='poll'):
            LessonItemProgress.objects.get_or_create(student=self.student, item=item)
        next_island = next(
            row for row in self.client.get('/api/v1/classes/my-lesson-modules/').data['skills']
            if row['id'] == str(next_skill.pk)
        )
        self.assertFalse(next_island['is_locked'])

    def test_school_admin_cannot_write_curriculum(self):
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.patch(f'/api/v1/modules/{self.module.pk}/', {'title': 'X'}, format='json').status_code, 403)

    def test_enrolled_released_submission_records_evidence(self):
        self.assertEqual(self.submit().status_code, 200)
        self.assertEqual(Interaction.objects.count(), 1)
        self.assertEqual(UserMastery.objects.count(), 1)

    def test_unenrolled_submission_has_no_side_effects(self):
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.submit().status_code, 403)
        self.assertFalse(Interaction.objects.exists())
        self.assertFalse(UserMastery.objects.exists())

    def test_unpublished_and_scheduled_content_is_blocked(self):
        for field, value in [('status', 'draft'), ('status', 'pending_review')]:
            setattr(self.activity, field, value); self.activity.save()
            self.assertEqual(self.submit().status_code, 403)
        self.activity.status = 'published'; self.activity.save()
        self.module.is_published = False; self.module.save()
        self.assertEqual(self.submit().status_code, 403)
        self.module.is_published = True
        self.module.unlock_at = timezone.now() + timedelta(days=1); self.module.save()
        self.assertEqual(self.submit().status_code, 403)
        self.assertFalse(Interaction.objects.exists())

    def test_term_and_prerequisite_release_rules(self):
        self.classroom.term1_locked = True; self.classroom.save()
        self.assertEqual(self.submit().status_code, 403)
        self.classroom.term1_locked = False; self.classroom.save()
        prior = LessonModule.objects.create(class_ref=self.classroom, skill=self.skill, title='Prior', is_published=True)
        prior_item = LessonItem.objects.create(module=prior, type='note', title='Prior note', status='published')
        self.module.prerequisite = prior; self.module.save()
        self.assertEqual(self.submit().status_code, 403)
        LessonItemProgress.objects.create(student=self.student, item=prior_item)
        self.assertEqual(self.submit().status_code, 200)

    def test_arbitrary_global_quest_is_not_a_submission_grant(self):
        self.activity.delete()
        self.quest.assignments.update(is_active=False)
        self.quest.assigned_class = None; self.quest.save()
        response = self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'step_id': str(self.step.pk), 'answer': '2'}, format='json')
        self.assertEqual(response.status_code, 403)

    def test_wrong_activity_context_cannot_authorize_step(self):
        response = self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'step_id': str(self.step.pk), 'answer': '2', 'completion_item_id': str(self.poll.pk)}, format='json')
        self.assertEqual(response.status_code, 403)

    def test_polls_are_unavailable_to_students(self):
        url = f'/api/v1/items/{self.poll.pk}/poll-response/'
        for student in (self.outsider, self.student):
            self.client.force_authenticate(student)
            self.assertEqual(self.client.post(url, {'choice': 'opt_0'}, format='json').status_code, 403)
        self.assertFalse(LessonItemProgress.objects.exists())

    def test_completion_requires_authorized_content_and_submissions(self):
        url = f'/api/v1/items/{self.activity.pk}/complete/'
        self.assertEqual(self.client.post(url).status_code, 403)
        self.assertEqual(self.submit().status_code, 200)
        self.assertEqual(self.client.post(url).status_code, 200)
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.client.post(f'/api/v1/items/{self.note.pk}/complete/').status_code, 403)

    @patch('rag_engine.views.generate_hint')
    @patch('rag_engine.views.evaluate_student_answer')
    def test_hint_and_ai_grading_reject_unauthorized_steps(self, evaluation, hint):
        self.client.force_authenticate(self.outsider)
        for route in ['generate-hint', 'evaluate-answer']:
            response = self.client.post(f'/api/v1/rag/{route}/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'step_id': str(self.step.pk), 'answer': '2'}, format='json')
            self.assertEqual(response.status_code, 403)
        hint.assert_not_called(); evaluation.assert_not_called()

    def test_school_mastery_scope_and_app_admin_aggregate(self):
        UserMastery.objects.create(user=self.student, skill=self.skill)
        UserMastery.objects.create(user=self.outsider, skill=self.skill)
        self.client.force_authenticate(self.admin)
        response = self.client.get('/api/v1/admin/analytics/mastery/')
        self.assertEqual([s['id'] for s in response.data['students']], [str(self.student.pk)])
        app_admin = SinagUser.objects.create_superuser(username='platform', role='admin')
        self.client.force_authenticate(app_admin)
        self.assertEqual(len(self.client.get('/api/v1/admin/analytics/mastery/').data['students']), 2)
        self.admin.school = None; self.admin.save()
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get('/api/v1/admin/analytics/mastery/').status_code, 403)

    def test_other_teacher_cannot_review_or_edit_draft(self):
        template = LessonTemplate.objects.create(skill=self.skill, created_by=self.teacher, tier='low_confidence', content_payload={})
        queue = LessonReviewQueue.objects.create(template=template, skill=self.skill, tier='low_confidence')
        self.client.force_authenticate(self.other_teacher)
        self.assertEqual(self.client.post(f'/api/v1/teacher/review-queue/{queue.pk}/approve/').status_code, 404)
        self.assertEqual(self.client.post(f'/api/v1/verification/review/{queue.pk}/', {'status': 'approved'}, format='json').status_code, 404)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.post('/api/v1/verification/submit/', {}, format='json').status_code, 403)

    def test_victory_does_not_fabricate_rewards(self):
        response = self.client.get(f'/api/v1/quests/{self.quest.pk}/victory_stats/')
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.data['xp_earned'])
        self.assertIsNone(response.data['badge_name'])

    def test_locked_quest_and_items_cannot_be_read_directly(self):
        self.module.unlock_at = timezone.now() + timedelta(days=1); self.module.save()
        self.assertEqual(self.client.get(f'/api/v1/quests/{self.quest.pk}/').status_code, 403)
        self.assertEqual(self.client.get(f'/api/v1/items/{self.activity.pk}/').status_code, 403)

    def test_invalid_ids_return_validation_errors_without_writes(self):
        self.assertEqual(self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'step_id': 'invalid', 'answer': '2'}, format='json').status_code, 400)
        response = self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(), 'step_id': str(self.step.pk), 'answer': '2', 'completion_item_id': 'invalid'}, format='json')
        self.assertEqual(response.status_code, 403)
        self.assertFalse(Interaction.objects.exists())

    def test_platform_health_is_not_available_to_school_admin(self):
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get('/api/v1/admin/health/').status_code, 403)

    def test_locked_resource_completion_is_rejected(self):
        self.module.is_published = False; self.module.save()
        self.assertEqual(self.client.post(f'/api/v1/items/{self.note.pk}/complete/').status_code, 403)
        self.assertFalse(LessonItemProgress.objects.exists())

    def test_school_admin_cannot_read_or_mutate_foreign_class_question(self):
        foreign_quest = QuestLine.objects.create(skill=self.skill, name='Foreign', assigned_class=self.other_class)
        foreign = Problem.objects.create(quest=foreign_quest, text='Private class content')
        self.client.force_authenticate(self.admin)
        for method in ['get', 'put']:
            response = getattr(self.client, method)(f'/api/v1/admin/problems/{foreign.pk}/', {}, format='json')
            self.assertEqual(response.status_code, 404)
        self.assertEqual(self.client.delete(f'/api/v1/admin/problems/{foreign.pk}/delete/').status_code, 404)
        self.assertNotIn(str(foreign.pk), [item['id'] for item in self.client.get('/api/v1/admin/problems/').data])

    def test_quest_payload_does_not_expose_other_students_progress(self):
        from sinag_core.models import QuestProgress
        QuestProgress.objects.create(student=self.outsider, quest=self.quest, class_ref=self.other_class)
        response = self.client.get(f'/api/v1/quests/{self.quest.pk}/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['progress'], [])

    def test_legacy_module_listing_excludes_unassigned_and_locked_quests(self):
        QuestLine.objects.create(skill=self.skill, name='Global unassigned')
        response = self.client.get('/api/v1/classes/my-modules/')
        self.assertEqual([q['id'] for q in response.data['modules']], [str(self.quest.pk)])
        self.module.is_published = False; self.module.save()
        self.assertEqual(self.client.get('/api/v1/classes/my-modules/').data['modules'], [])

    def test_teacher_cannot_claim_foreign_unassigned_curriculum(self):
        self.quest.assignments.update(is_active=False)
        self.quest.assigned_class = None; self.quest.save()
        self.client.force_authenticate(self.other_teacher)
        response = self.client.post(f'/api/v1/classes/{self.other_class.pk}/assign-quest/', {'quest_id': str(self.quest.pk)}, format='json')
        self.assertEqual(response.status_code, 403)
        foreign_module = LessonModule.objects.create(class_ref=self.other_class, skill=self.skill, title='Foreign')
        response = self.client.post('/api/v1/items/', {'module': str(foreign_module.pk), 'title': 'Claim', 'type': 'activity', 'quest': str(self.quest.pk)}, format='json')
        # Quest linkage is read-only in this serializer, so an arbitrary payload
        # cannot attach the foreign quest to an otherwise valid new item.
        self.assertEqual(response.status_code, 201)
        self.assertIsNone(LessonItem.objects.get(pk=response.data['id']).quest_id)
