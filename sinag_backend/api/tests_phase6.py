from unittest.mock import patch
from uuid import uuid4
from django.utils import timezone
from rest_framework.test import APITestCase
from rest_framework.exceptions import ValidationError
from sinag_core.models import (QuestAttempt, LessonTemplate, LessonReviewQueue, LessonItem,
    QuestAssignment, Enrollment, SinagUser, Skill, RemediationPlan, Hint, CurriculumDocument, DocumentEmbedding)
from . import tests_phase0
from verification_engine.publication import normalized_payload
from rag_engine.utils import retrieve_relevant_chunks, NoCurriculumContextError, GeneratedQuiz


def payload(text='3 + 4', answer='7', name='Reviewed practice'):
    return {'quest_name': name, 'problem_text': text, 'steps': [{'instruction': 'Add the numbers.', 'answer_plain': answer}]}


class PhaseSixFlowTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def source(self):
        self.client.force_authenticate(self.student)
        run = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/', {'completion_item_id': str(self.activity.pk)}, format='json').data['attempt_id']
        response = self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(),
            'step_id': str(self.step.pk), 'attempt_id': run, 'completion_item_id': str(self.activity.pk), 'answer': 'wrong'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(QuestAttempt.objects.get(pk=run).state, 'finalized')
        return run

    def plan(self):
        run = self.source()
        response = self.client.post('/api/v1/remediations/', {'attempt_id': run, 'skill_id': str(self.skill.pk)}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        return response.data['id']

    def drafts(self, plan_id):
        self.client.force_authenticate(self.teacher)
        response = self.client.post(f'/api/v1/remediations/{plan_id}/submit-drafts/', {
            'practice': payload(), 'followup': payload('8 + 9', '17', 'Independent follow-up')}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def released(self):
        plan_id = self.plan()
        draft = self.drafts(plan_id)
        for row in draft['drafts'].values():
            response = self.client.post(f"/api/v1/teacher/review-queue/{row['queue_id']}/approve/", {}, format='json')
            self.assertEqual(response.status_code, 200, response.data)
        response = self.client.post(f'/api/v1/remediations/{plan_id}/release/', {}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def complete_assignment(self, assignment, answer, hint=False):
        self.client.force_authenticate(self.student)
        quest_id, assignment_id = assignment['quest_id'], assignment['id']
        response = self.client.post(f'/api/v1/quests/{quest_id}/start/', {'assignment_id': assignment_id}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        run = QuestAttempt.objects.get(pk=response.data['attempt_id'])
        step = run.quest.problems.first().steps.first()
        if hint:
            Hint.objects.create(student=self.student, attempt=run, step=step, hint_text='Try adding.', hint_order=1)
        response = self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(),
            'step_id': str(step.pk), 'attempt_id': str(run.pk), 'answer': answer}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        return run

    def test_plan_requires_finalized_confirmed_source_skill_evidence(self):
        response = self.client.post('/api/v1/remediations/', {'attempt_id': str(uuid4()), 'skill_id': str(self.skill.pk)}, format='json')
        self.assertEqual(response.status_code, 404)
        run = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/', {'completion_item_id': str(self.activity.pk)}, format='json').data['attempt_id']
        self.assertEqual(self.client.post('/api/v1/remediations/', {'attempt_id': run, 'skill_id': str(self.skill.pk)}, format='json').status_code, 400)
        source = self.source()
        wrong_skill = Skill.objects.create(name='Foreign skill', grade_level=8, term_number=1)
        self.assertEqual(self.client.post('/api/v1/remediations/', {'attempt_id': source, 'skill_id': str(wrong_skill.pk)}, format='json').status_code, 400)

    def test_repeated_requests_return_same_plan(self):
        plan_id = self.plan()
        plan = RemediationPlan.objects.get(pk=plan_id)
        response = self.client.post('/api/v1/remediations/', {'attempt_id': str(plan.source_attempt_id), 'skill_id': str(plan.skill_id)}, format='json')
        self.assertEqual(response.data['id'], plan_id)
        self.assertEqual(RemediationPlan.objects.count(), 1)

    def test_foreign_students_teachers_and_admins_cannot_read_or_act(self):
        plan_id = self.plan()
        for user in [self.outsider, self.other_teacher, self.admin]:
            self.client.force_authenticate(user)
            self.assertIn(self.client.get(f'/api/v1/remediations/{plan_id}/').status_code, [403, 404])
            for action in ['generate-drafts', 'submit-drafts', 'attach-approved', 'release']:
                self.assertIn(self.client.post(f'/api/v1/remediations/{plan_id}/{action}/', {}, format='json').status_code, [403, 404])

    def test_student_cannot_generate_assessment_drafts_or_release(self):
        plan_id = self.plan()
        for action in ['generate-drafts', 'submit-drafts', 'release']:
            self.assertEqual(self.client.post(f'/api/v1/remediations/{plan_id}/{action}/', {}, format='json').status_code, 403)
        self.assertFalse(LessonTemplate.objects.exists())

    def test_both_approvals_required_and_release_is_idempotent_targeted(self):
        plan_id = self.plan()
        data = self.drafts(plan_id)
        response = self.client.post(f'/api/v1/remediations/{plan_id}/release/', {}, format='json')
        self.assertEqual(response.status_code, 400)
        for row in data['drafts'].values():
            for _ in range(2):
                self.assertEqual(self.client.post(f"/api/v1/teacher/review-queue/{row['queue_id']}/approve/", {}, format='json').status_code, 200)
        first = self.client.post(f'/api/v1/remediations/{plan_id}/release/', {}, format='json')
        second = self.client.post(f'/api/v1/remediations/{plan_id}/release/', {}, format='json')
        self.assertEqual(first.data['practice']['id'], second.data['practice']['id'])
        assignments = QuestAssignment.objects.filter(target_student=self.student)
        self.assertEqual(assignments.count(), 2)
        self.assertEqual(LessonTemplate.objects.filter(published_quest__isnull=False).count(), 2)
        self.client.force_authenticate(self.student)
        response = self.client.get(f'/api/v1/remediations/{plan_id}/')
        self.assertNotIn('drafts', response.data)
        self.assertNotIn('answer_plain', str(response.data))

    def test_classmate_cannot_read_start_submit_or_request_hints_for_target(self):
        data = self.released()
        self.client.force_authenticate(self.student)
        own_run = self.client.post(f"/api/v1/quests/{data['practice']['quest_id']}/start/", {'assignment_id': data['practice']['id']}, format='json').data['attempt_id']
        classmate = SinagUser.objects.create_user(username='classmate', role='student', school=self.school)
        Enrollment.objects.create(student=classmate, enrolled_class=self.classroom)
        self.client.force_authenticate(classmate)
        quest = data['practice']['quest_id']
        self.assertEqual(self.client.get(f'/api/v1/quests/{quest}/').status_code, 403)
        self.assertEqual(self.client.post(f'/api/v1/quests/{quest}/start/', {'assignment_id': data['practice']['id']}, format='json').status_code, 403)
        from sinag_core.models import ScaffoldedStep
        step = ScaffoldedStep.objects.filter(problem__quest_id=quest).first()
        self.assertIn(self.client.post('/api/v1/bkt/interaction/', {'step_id': str(step.pk), 'answer': '7',
            'attempt_id': own_run, 'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat()}, format='json').status_code, [403, 404])
        self.assertEqual(self.client.post('/api/v1/rag/generate-hint/', {'step_id': str(step.pk)}, format='json').status_code, 403)
        listing = self.client.get('/api/v1/classes/my-modules/')
        self.assertNotIn(quest, str(listing.data))

    def test_followup_is_locked_until_practice_finishes_and_tracks_first_runs(self):
        data = self.released()
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.post(f"/api/v1/quests/{data['followup']['quest_id']}/start/", {'assignment_id': data['followup']['id']}, format='json').status_code, 403)
        practice = self.complete_assignment(data['practice'], '7')
        self.assertFalse(practice.interactions.get().mastery_eligible)
        followup = self.complete_assignment(data['followup'], '17')
        self.assertTrue(followup.interactions.get().mastery_eligible)
        response = self.client.get(f"/api/v1/remediations/{data['id']}/")
        self.assertEqual(response.data['practice_attempt_id'], str(practice.pk))
        self.assertEqual(response.data['followup_attempt_id'], str(followup.pk))
        self.assertEqual(response.data['comparison_status'], 'recorded')
        self.assertEqual(response.data['baseline_independent']['value'], 0)
        self.assertEqual(response.data['followup_independent']['value'], 1)
        self.assertEqual(response.data['independent_accuracy_change'], 1)
        reopened = self.client.post(f"/api/v1/quests/{data['followup']['quest_id']}/start/", {'assignment_id': data['followup']['id']}, format='json')
        self.assertEqual(reopened.data['attempt_id'], str(followup.pk))
        self.assertEqual(QuestAttempt.objects.filter(assignment_id=data['followup']['id']).count(), 1)

    def test_assisted_followup_is_graded_but_not_called_independent_improvement(self):
        data = self.released()
        self.complete_assignment(data['practice'], '7')
        run = self.complete_assignment(data['followup'], '17', hint=True)
        self.assertTrue(run.interactions.get().is_correct)
        self.assertFalse(run.interactions.get().mastery_eligible)
        result = self.client.get(f"/api/v1/remediations/{data['id']}/").data
        self.assertEqual(result['comparison_status'], 'insufficient_independent_evidence')
        self.assertIsNone(result['independent_accuracy_change'])

    def test_repeated_source_or_practice_question_cannot_be_followup(self):
        plan_id = self.plan()
        self.client.force_authenticate(self.teacher)
        for question in ['1 + 1', '3 + 4']:
            response = self.client.post(f'/api/v1/remediations/{plan_id}/submit-drafts/', {
                'practice': payload(), 'followup': payload(question)}, format='json')
            self.assertEqual(response.status_code, 400)
            self.assertFalse(LessonTemplate.objects.exists())

    @patch('rag_engine.utils.generate_quiz_item')
    def test_provider_timeout_or_partial_invalid_pair_leaves_no_drafts(self, generate):
        plan_id = self.plan()
        self.client.force_authenticate(self.teacher)
        generate.side_effect = [payload(), TimeoutError('provider detail must stay private')]
        response = self.client.post(f'/api/v1/remediations/{plan_id}/generate-drafts/', {}, format='json')
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('provider detail', str(response.data))
        self.assertFalse(LessonTemplate.objects.exists())
        generate.side_effect = [payload(), payload('8+9', '')]
        self.assertEqual(self.client.post(f'/api/v1/remediations/{plan_id}/generate-drafts/', {}, format='json').status_code, 400)
        self.assertFalse(LessonTemplate.objects.exists())

    @patch('rag_engine.utils.generate_quiz_item')
    def test_generation_is_repeatable_and_saves_source_provenance(self, generate):
        plan_id = self.plan()
        self.client.force_authenticate(self.teacher)
        metadata = {'sources': [{'document_id': str(uuid4()), 'score': .87}], 'config_version': 'test-v1'}
        generate.side_effect = [GeneratedQuiz(payload(), metadata), GeneratedQuiz(payload('8+9', '17'), metadata)]
        for _ in range(2):
            response = self.client.post(f'/api/v1/remediations/{plan_id}/generate-drafts/', {}, format='json')
            self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(generate.call_count, 2)
        self.assertEqual(LessonTemplate.objects.count(), 2)
        self.assertEqual(LessonTemplate.objects.first().generation_metadata['sources'][0]['score'], .87)
        self.assertEqual(generate.call_args.kwargs['grade_level'], 7)

    def test_changed_content_or_revoked_enrollment_rejects_access(self):
        data = self.released()
        self.client.force_authenticate(self.student)
        from sinag_core.models import Problem
        problem = Problem.objects.get(quest_id=data['practice']['quest_id'])
        problem.text = 'Changed after review'; problem.save()
        self.assertEqual(self.client.post(f"/api/v1/quests/{data['practice']['quest_id']}/start/", {'assignment_id': data['practice']['id']}, format='json').status_code, 403)
        Enrollment.objects.filter(student=self.student).delete()
        self.assertEqual(self.client.get(f"/api/v1/remediations/{data['id']}/").status_code, 403)

    def test_targeted_content_cannot_be_assigned_classwide(self):
        data = self.released()
        self.client.force_authenticate(self.teacher)
        response = self.client.post(f'/api/v1/classes/{self.classroom.pk}/assign-quest/', {'quest_id': data['practice']['quest_id']}, format='json')
        self.assertEqual(response.status_code, 400)

    @patch('rag_engine.views.generate_remedial_lesson', return_value='Study addition using a new worked example.')
    def test_explanation_saves_plan_without_completing_practice_or_updating_mastery(self, generate):
        run = self.source()
        before = QuestAttempt.objects.get(pk=run).interactions.get().mastery_after
        for _ in range(2):
            response = self.client.post('/api/v1/rag/generate-lesson/', {'attempt_id': run}, format='json')
            self.assertEqual(response.status_code, 200)
        self.assertEqual(generate.call_count, 1)
        plan = RemediationPlan.objects.get()
        self.assertIsNone(plan.practice_attempt_id)
        self.assertIsNone(plan.released_at)
        self.assertEqual(QuestAttempt.objects.get(pk=run).interactions.get().mastery_after, before)

    @patch('rag_engine.views.generate_remedial_lesson', return_value='Review addition.')
    def test_explanation_after_release_preserves_reviewed_content_versions(self, generate):
        data = self.released()
        plan = RemediationPlan.objects.get(pk=data['id'])
        original = plan.generation_metadata['released_content_versions']
        self.client.force_authenticate(self.student)
        response = self.client.post('/api/v1/rag/generate-lesson/', {'attempt_id': str(plan.source_attempt_id)}, format='json')
        self.assertEqual(response.status_code, 200)
        plan.refresh_from_db()
        self.assertEqual(plan.generation_metadata['released_content_versions'], original)
        self.assertTrue(self.client.get(f'/api/v1/remediations/{plan.pk}/').data['practice']['available'])

    def test_module_ai_approval_cannot_be_bypassed_and_rejections_are_retained(self):
        self.client.force_authenticate(self.teacher)
        item = LessonItem.objects.create(module=self.module, type='ai_lesson', ai_generated=True, title='Draft', content={'text': 'Explain addition.'}, status='pending_review')
        for changes in [{'status': 'published'}, {'ai_generated': False}, {'type': 'note'}]:
            self.assertEqual(self.client.patch(f'/api/v1/items/{item.pk}/', changes, format='json').status_code, 400)
        self.assertEqual(self.client.patch(f'/api/v1/items/{item.pk}/toggle-publish/', {}, format='json').status_code, 400)
        for _ in range(2):
            self.assertEqual(self.client.patch(f'/api/v1/items/{item.pk}/approve/', {}, format='json').status_code, 200)
        self.assertEqual(self.client.patch(f'/api/v1/items/{item.pk}/', {'content': {'text': 'Unreviewed'}}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(f'/api/v1/items/{item.pk}/toggle-publish/', {}, format='json').status_code, 200)
        self.assertEqual(self.client.delete(f'/api/v1/items/{item.pk}/reject/').status_code, 200)
        item.refresh_from_db(); self.assertEqual(item.status, 'rejected')
        self.assertFalse(LessonItem.objects.filter(pk=item.pk, status='published').exists())

    def test_empty_or_embedded_module_lesson_is_rejected(self):
        self.client.force_authenticate(self.teacher)
        for text in ['', '<script>bad()</script>']:
            item = LessonItem.objects.create(module=self.module, type='ai_lesson', ai_generated=True, title='Draft', content={'text': text}, status='pending_review')
            self.assertEqual(self.client.patch(f'/api/v1/items/{item.pk}/approve/', {}, format='json').status_code, 400)
            item.refresh_from_db(); self.assertEqual(item.status, 'pending_review')

    def test_approved_fallback_is_same_skill_owned_and_requires_followup_approval(self):
        plan_id = self.plan()
        self.client.force_authenticate(self.teacher)
        template = LessonTemplate.objects.create(created_by=self.teacher, target_class=self.classroom, skill=self.skill,
            tier='low_confidence', content_payload=payload())
        queue = LessonReviewQueue.objects.create(template=template, skill=self.skill, tier='low_confidence')
        self.assertEqual(self.client.post(f'/api/v1/teacher/review-queue/{queue.pk}/approve/', {}, format='json').status_code, 200)
        for _ in range(2):
            response = self.client.post(f'/api/v1/remediations/{plan_id}/attach-approved/', {'template_id': str(template.pk)}, format='json')
            self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['draft_status']['practice'], 'approved')
        self.assertEqual(LessonTemplate.objects.filter(remediation_id=plan_id, purpose='practice').count(), 1)
        self.assertEqual(self.client.post(f'/api/v1/remediations/{plan_id}/release/', {}, format='json').status_code, 400)
        foreign = LessonTemplate.objects.create(created_by=self.other_teacher, skill=self.skill, tier='low_confidence', content_payload=payload())
        self.assertEqual(self.client.post(f'/api/v1/remediations/{plan_id}/attach-approved/', {'template_id': str(foreign.pk)}, format='json').status_code, 404)

    def test_rejected_revision_is_retained_and_can_be_replaced_without_new_assignments(self):
        plan_id = self.plan()
        data = self.drafts(plan_id)
        row = data['drafts']['practice']
        self.assertEqual(self.client.post(f"/api/v1/teacher/review-queue/{row['queue_id']}/reject/", {}, format='json').status_code, 200)
        response = self.client.post(f'/api/v1/remediations/{plan_id}/submit-drafts/', {'practice': payload('10+11', '21')}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertNotEqual(response.data['drafts']['practice']['queue_id'], row['queue_id'])
        self.assertEqual(LessonTemplate.objects.filter(remediation_id=plan_id, purpose='practice').count(), 2)
        self.assertEqual(LessonReviewQueue.objects.get(pk=row['queue_id']).status, 'rejected')
        self.assertFalse(QuestAssignment.objects.filter(target_student=self.student).exists())

    def test_roster_denominators_do_not_count_another_students_targeted_work(self):
        self.released()
        classmate = SinagUser.objects.create_user(username='classmate-count', role='student', school=self.school)
        Enrollment.objects.create(student=classmate, enrolled_class=self.classroom)
        self.client.force_authenticate(self.teacher)
        response = self.client.get(f'/api/v1/classes/{self.classroom.pk}/analytics/')
        self.assertEqual(response.status_code, 200, response.data)
        students = {row['id']: row for row in response.data['students']}
        self.assertEqual(students[str(self.student.pk)]['total_assigned'], 3)
        self.assertEqual(students[str(classmate.pk)]['total_assigned'], 1)

    def test_bad_identifiers_are_validation_errors(self):
        self.assertEqual(self.client.get('/api/v1/remediations/not-a-uuid/').status_code, 400)
        self.assertEqual(self.client.get('/api/v1/remediations/', {'attempt_id': 'bad'}).status_code, 400)

    def test_declared_wrong_grade_or_skill_cannot_enter_review(self):
        plan_id = self.plan()
        self.client.force_authenticate(self.teacher)
        for extra in [{'grade': 8}, {'skill_id': str(uuid4())}, {'skill_name': 'Unrelated GCF'}]:
            response = self.client.post(f'/api/v1/remediations/{plan_id}/submit-drafts/', {'practice': {**payload(), **extra}}, format='json')
            self.assertEqual(response.status_code, 400)
        self.assertFalse(LessonTemplate.objects.exists())

    @patch('rag_engine.utils.get_embedding', return_value=[1., 0.])
    def test_admin_retrieval_preview_is_readonly_grade_scoped_and_not_student_access(self, embedding):
        doc = CurriculumDocument.objects.create(source_filename='addition.txt', grade_level='7', domain='Number', chunk_index=0, content='Addition curriculum.')
        DocumentEmbedding.objects.create(document=doc, embedding_vector=[1., 0.])
        body = {'query': 'Addition', 'grade_level': 7, 'domain': 'Number'}
        self.assertEqual(self.client.post('/api/v1/rag/retrieval-preview/', body, format='json').status_code, 403)
        self.client.force_authenticate(self.admin)
        response = self.client.post('/api/v1/rag/retrieval-preview/', body, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data['read_only'])
        self.assertEqual(response.data['sources'][0]['document_id'], str(doc.pk))
        self.assertFalse(RemediationPlan.objects.exists())
        self.assertEqual(self.client.post('/api/v1/rag/retrieval-preview/', {**body, 'grade_level': 8}, format='json').status_code, 409)

    @patch('rag_engine.utils.get_embedding', return_value=[1., 0.])
    def test_admin_retrieval_preview_supports_authoritative_skill_id(self, embedding):
        self.skill.grade_level = 7
        self.skill.domain = 'Number'
        self.skill.deped_code = 'MAT7-T1-NA-W1'
        self.skill.save(update_fields=['grade_level', 'domain', 'deped_code'])
        doc = CurriculumDocument.objects.create(source_filename='addition_skill.txt', grade_level='7', domain='Number', chunk_index=0, content='Grade 7 addition curriculum.')
        DocumentEmbedding.objects.create(document=doc, embedding_vector=[1., 0.])
        self.assertEqual(self.client.post('/api/v1/rag/retrieval-preview/', {'skill_id': str(self.skill.pk)}, format='json').status_code, 403)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.post('/api/v1/rag/retrieval-preview/', {'skill_id': 'not-a-uuid'}, format='json').status_code, 400)
        self.assertEqual(self.client.post('/api/v1/rag/retrieval-preview/', {'skill_id': str(uuid4())}, format='json').status_code, 404)
        response = self.client.post('/api/v1/rag/retrieval-preview/', {'skill_id': str(self.skill.pk)}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data['read_only'])
        self.assertEqual(response.data['skill']['id'], str(self.skill.pk))
        self.assertEqual(response.data['skill']['deped_code'], 'MAT7-T1-NA-W1')
        self.assertEqual(response.data['sources'][0]['document_id'], str(doc.pk))

    def test_module_approval_replay_with_same_edited_content_is_idempotent(self):
        self.client.force_authenticate(self.teacher)
        item = LessonItem.objects.create(module=self.module, type='ai_lesson', ai_generated=True, title='Draft', content={'text': 'Explain addition.'}, status='pending_review')
        for _ in range(2):
            response = self.client.patch(f'/api/v1/items/{item.pk}/approve/', {'title': 'Reviewed', 'content': {'text': 'Explain addition clearly.'}}, format='json')
            self.assertEqual(response.status_code, 200, response.data)
        item.refresh_from_db(); self.assertEqual(item.status, 'published')


    def test_legacy_unreviewed_published_ai_content_is_denied(self):
        item = LessonItem.objects.create(module=self.module, type='ai_lesson', ai_generated=True,
            title='Legacy unreviewed', content={'text': 'Addition.'}, status='published')
        self.assertEqual(self.client.get(f'/api/v1/items/{item.pk}/').status_code, 403)
        item.reviewed_by = self.other_teacher; item.reviewed_at = timezone.now(); item.save()
        self.assertEqual(self.client.get(f'/api/v1/items/{item.pk}/').status_code, 403)
        item.reviewed_by = self.teacher; item.save()
        self.assertEqual(self.client.get(f'/api/v1/items/{item.pk}/').status_code, 200)
        LessonTemplate.objects.create(created_by=self.teacher, target_class=self.classroom,
            skill=self.skill, content_payload=payload(), published_quest=self.quest)
        response = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(response.status_code, 403)
        self.assertFalse(QuestAttempt.objects.exists())

    def test_wrong_grade_curriculum_is_denied_even_when_published(self):
        self.skill.grade_level = 8; self.skill.save()
        response = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(response.status_code, 403)
        self.assertFalse(QuestAttempt.objects.exists())

    def test_migration_quarantines_only_unreviewed_generated_lessons(self):
        import importlib
        from types import SimpleNamespace
        from django.apps import apps
        from django.db import connection
        migrate = importlib.import_module('sinag_core.migrations.0033_grounded_ai_and_remediation')
        items = []
        for teacher in [None, self.other_teacher, self.teacher]:
            items.append(LessonItem.objects.create(module=self.module, type='ai_lesson', ai_generated=True,
                title='Review provenance', content={'text': 'Addition.'}, status='published',
                reviewed_by=teacher, reviewed_at=timezone.now() if teacher else None))
        migrate.quarantine_unreviewed_lessons(apps, SimpleNamespace(connection=connection))
        for item in items:
            item.refresh_from_db()
        self.assertEqual([item.status for item in items], ['pending_review', 'pending_review', 'published'])
        self.note.refresh_from_db(); self.assertEqual(self.note.status, 'published')
        self.assertIsNone(items[1].reviewed_by_id)
        self.assertEqual(items[2].reviewed_by_id, self.teacher.pk)

    @patch('rag_engine.utils.ingest_text_to_db', side_effect=RuntimeError('internal-provider-trace'))
    def test_failed_admin_indexing_retains_content_without_exposing_provider_error(self, ingest):
        from django.core.files.uploadedfile import SimpleUploadedFile
        self.client.force_authenticate(self.admin)
        doc = CurriculumDocument.objects.create(source_filename='addition.txt', grade_level='7',
            domain='Number', chunk_index=0, content='Original curriculum.')
        responses = [self.client.post('/api/v1/admin/curriculum/upload/', {
            'file': SimpleUploadedFile('addition.txt', b'Replacement curriculum.'),
            'grade_level': '7', 'domain': 'Number'}, format='multipart'),
            self.client.put('/api/v1/admin/curriculum/addition.txt/', {
                'content': 'Replacement curriculum.', 'grade_level': '7', 'domain': 'Number'}, format='json')]
        for response in responses:
            self.assertEqual(response.status_code, 503, response.data)
            self.assertNotIn('internal-provider-trace', str(response.data))
        doc.refresh_from_db(); self.assertEqual(doc.content, 'Original curriculum.')


class PhaseSixRetrievalTests(APITestCase):
    def chunk(self, grade, domain, vector, text='Relevant addition curriculum'):
        doc = CurriculumDocument.objects.create(source_filename=f'grade-{grade}-{domain}.txt', grade_level=str(grade), domain=domain, chunk_index=0, content=text)
        DocumentEmbedding.objects.create(document=doc, embedding_vector=vector)
        return doc

    @patch('rag_engine.utils.get_embedding', return_value=[1., 0.])
    def test_wrong_grade_or_domain_is_never_used_even_when_more_similar(self, embedding):
        good = self.chunk(7, 'Algebra', [.8, .2])
        self.chunk(8, 'Algebra', [1., 0.], 'Wrong grade')
        self.chunk(7, 'Geometry', [1., 0.], 'Wrong domain')
        context = retrieve_relevant_chunks('addition', grade_level=7, domain='Algebra')
        self.assertNotIn('Wrong', context)
        self.assertEqual(context.metadata['sources'][0]['document_id'], str(good.pk))
        self.assertGreater(context.metadata['sources'][0]['score'], .9)
        self.assertTrue(context.metadata['sources'][0]['content_sha256'])

    @patch('rag_engine.utils.get_embedding', return_value=[1., 0.])
    def test_unrelated_missing_or_invalid_embeddings_fail_closed(self, embedding):
        self.chunk(7, 'Algebra', [0., 1.])
        for grade, domain in [(7, 'Algebra'), (8, 'Algebra'), (7, 'Geometry')]:
            with self.assertRaises(NoCurriculumContextError):
                retrieve_relevant_chunks('addition', grade_level=grade, domain=domain)
        embedding.return_value = []
        with self.assertRaises(NoCurriculumContextError):
            retrieve_relevant_chunks('addition', grade_level=7, domain='Algebra')

    @patch('rag_engine.utils.get_embedding', return_value=[1., 0.])
    def test_old_embedding_model_and_nonfinite_vectors_are_excluded(self, embedding):
        old = self.chunk(7, '', [1., 0.])
        DocumentEmbedding.objects.filter(document=old).update(model_version='incompatible-model')
        self.chunk(7, '', [1., 0., 0.])
        with self.assertRaises(NoCurriculumContextError):
            retrieve_relevant_chunks('addition', grade_level=7)

    def test_unsafe_diagrams_and_missing_answers_are_rejected(self):
        cases = [dict(payload(), diagram_type='image_url', diagram_data='https://example.org/image'),
            dict(payload(), diagram_type='svg', diagram_alt_text='Unsafe', diagram_data='<svg viewBox="0 0 10 10"><script/></svg>'),
            dict(payload(), diagram_type='svg', diagram_alt_text='Unsafe', diagram_data='<svg viewBox="0 0 10 10"><path onclick="run()"/></svg>'),
            dict(payload(), diagram_type='svg', diagram_alt_text='Unsafe', diagram_data='<!DOCTYPE svg><svg viewBox="0 0 10 10"/>'),
            payload(answer='')]
        for value in cases:
            with self.assertRaises(ValidationError):
                normalized_payload(value)
        valid = dict(payload(), diagram_type='svg', diagram_alt_text='Two circles', diagram_data='<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="2"/></svg>')
        self.assertEqual(normalized_payload(valid)['steps'][0]['regex'], '7')

    @patch('rag_engine.utils.get_embedding')
    def test_labelled_relevance_evaluation_across_topics_and_grades(self, embedding):
        from rag_engine.evaluation import evaluate_retrieval
        cases = []
        topics = [(7, 'Number', 'addition', [1., 0., 0.]), (7, 'Geometry', 'angles', [0., 1., 0.]),
            (8, 'Algebra', 'linear equations', [0., 0., 1.]), (9, 'Algebra', 'quadratic equations', [0., 0., 1.])]
        for grade, domain, query, vector in topics:
            doc = self.chunk(grade, domain, vector, text=f'Labelled curriculum for {query}')
            cases.append({'query': query, 'grade': grade, 'domain': domain, 'expected_filenames': [doc.source_filename]})
        cases.append({'query': 'unrelated curriculum', 'grade': 10, 'domain': 'Geometry', 'expected_filenames': []})
        embedding.side_effect = lambda query: next(vector for _, _, topic, vector in topics if topic == query)
        result = evaluate_retrieval(cases)
        self.assertEqual(result['passed'], 5)
        self.assertEqual(result['results'][-1]['status'], 'no_relevant_context')

    @patch('rag_engine.utils.client')
    def test_partial_reindex_failure_preserves_previous_curriculum(self, client):
        self.chunk(7, 'Algebra', [1., 0.])
        from rag_engine.utils import ingest_text_to_db
        from types import SimpleNamespace
        client.return_value.models.embed_content.side_effect = [SimpleNamespace(embeddings=[SimpleNamespace(values=[1., 0.])]), TimeoutError('provider unavailable')]
        with self.assertRaises(TimeoutError):
            ingest_text_to_db('grade-7-Algebra.txt', '7', ('Sample curriculum paragraph. ' * 150), domain='Algebra')
        self.assertEqual(CurriculumDocument.objects.count(), 1)
        self.assertEqual(CurriculumDocument.objects.get().content, 'Relevant addition curriculum')

    @patch('rag_engine.utils.get_embedding', return_value=[1., 0.])
    def test_source_diverse_selection_prevents_bow_from_crowding_out_lessons(self, embedding):
        for idx, vec in enumerate([[1., 0.], [.99, .05], [.98, .08]]):
            doc = CurriculumDocument.objects.create(
                source_filename='DepEd_MATATAG_G8_number_and_algebra_3Term_BOW_CG.txt',
                grade_level='8', domain='Number and Algebra', chunk_index=idx,
                content=f'BOW syllabus outline {idx}',
            )
            DocumentEmbedding.objects.create(document=doc, embedding_vector=vec)
        deped = CurriculumDocument.objects.create(
            source_filename='DepEd_SLM_G8_Number_and_Algebra_Lesson_Notes.txt',
            grade_level='8', domain='Number and Algebra', chunk_index=0,
            content='Pure DepEd lesson explanation for systems of linear equations.',
        )
        DocumentEmbedding.objects.create(document=deped, embedding_vector=[.92, .2])
        openstax = CurriculumDocument.objects.create(
            source_filename='OpenStax_G8_Number_and_Algebra_Lessons.txt',
            grade_level='8', domain='Number and Algebra', chunk_index=0,
            content='Pure OpenStax textbook discussion on solving systems by elimination.',
        )
        DocumentEmbedding.objects.create(document=openstax, embedding_vector=[.90, .25])

        context = retrieve_relevant_chunks('systems of linear equations', top_k=3, grade_level=8, domain='Number and Algebra')
        filenames = [src['filename'] for src in context.metadata['sources']]
        self.assertEqual(len(filenames), 3)
        self.assertEqual(sum(1 for f in filenames if 'BOW_CG' in f), 1)
        self.assertIn('DepEd_SLM_G8_Number_and_Algebra_Lesson_Notes.txt', filenames)
        self.assertIn('OpenStax_G8_Number_and_Algebra_Lessons.txt', filenames)


from unittest import skipUnless
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from django.db import connection, close_old_connections
from rest_framework.test import APIClient, APITransactionTestCase


@skipUnless(connection.vendor == 'postgresql', 'Requires isolated PostgreSQL for AI publication concurrency')
class ConcurrentAIWorkflowTests(APITransactionTestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp
    source = PhaseSixFlowTests.source
    plan = PhaseSixFlowTests.plan
    drafts = PhaseSixFlowTests.drafts
    released = PhaseSixFlowTests.released

    def race(self, urls, user=None):
        barrier = Barrier(len(urls))
        def send(url):
            close_old_connections()
            try:
                client = APIClient(); client.force_authenticate(user or self.teacher)
                barrier.wait(timeout=10)
                return client.post(url, {}, format='json')
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=len(urls)) as pool:
            return list(pool.map(send, urls))

    def test_two_review_records_publish_one_usable_quest(self):
        template = LessonTemplate.objects.create(created_by=self.teacher, target_class=self.classroom,
            skill=self.skill, tier='low_confidence', content_payload=payload())
        queues = [LessonReviewQueue.objects.create(template=template, skill=self.skill, tier='low_confidence') for _ in range(2)]
        responses = self.race([f'/api/v1/teacher/review-queue/{queue.pk}/approve/' for queue in queues])
        self.assertEqual([row.status_code for row in responses], [200, 200])
        self.assertEqual(responses[0].data['quest_id'], responses[1].data['quest_id'])
        template.refresh_from_db()
        self.assertEqual(template.published_quest.problems.count(), 1)

    def test_parallel_plan_release_creates_one_targeted_pair(self):
        plan_id = self.plan()
        drafts = self.drafts(plan_id)
        for row in drafts['drafts'].values():
            self.assertEqual(self.client.post(f"/api/v1/teacher/review-queue/{row['queue_id']}/approve/", {}, format='json').status_code, 200)
        responses = self.race([f'/api/v1/remediations/{plan_id}/release/']*2)
        self.assertEqual([row.status_code for row in responses], [200, 200])
        self.assertEqual(responses[0].data['practice']['id'], responses[1].data['practice']['id'])
        self.assertEqual(QuestAssignment.objects.filter(target_student=self.student).count(), 2)

    @patch('rag_engine.utils.generate_quiz_item')
    def test_parallel_generation_saves_only_one_active_pair(self, generate):
        plan_id = self.plan()
        generate.side_effect = lambda *args, **kwargs: payload('8+9', '17') if kwargs['purpose'] == 'followup' else payload()
        responses = self.race([f'/api/v1/remediations/{plan_id}/generate-drafts/']*2)
        self.assertEqual([row.status_code for row in responses], [200, 200])
        self.assertEqual(LessonTemplate.objects.filter(remediation_id=plan_id).count(), 2)
