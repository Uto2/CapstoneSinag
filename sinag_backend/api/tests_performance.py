"""Query-growth budgets and parity with uncached authorization policy."""
from datetime import timedelta
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APITestCase
from . import tests_phase0
from .availability import ModuleAvailabilityContext, module_status
from .serializers import QuestLineSerializer
from sinag_core.models import (
    Class, LessonModule, LessonItem, LessonItemProgress, UserMastery,
    ClassSkillPrerequisite, LearningAccessOverride, Skill, QuestAssignment,
)


class LearningPerformanceTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def context(self):
        modules = list(LessonModule.objects.filter(class_ref=self.classroom).select_related('skill').prefetch_related('items'))
        completed = set(LessonItemProgress.objects.filter(student=self.student).values_list('item_id', flat=True))
        return modules, ModuleAvailabilityContext(self.student, self.classroom, modules, completed)

    def assert_policy_parity(self):
        modules, context = self.context()
        for module in modules:
            with self.subTest(module=module.title):
                self.assertEqual(module_status(self.student, module, context), module_status(self.student, module))

    def test_curriculum_query_count_stays_bounded_as_modules_grow(self):
        with CaptureQueriesContext(connection) as small:
            self.assertEqual(self.client.get('/api/v1/classes/my-lesson-modules/').status_code, 200)
        for number in range(29):
            module = LessonModule.objects.create(class_ref=self.classroom, skill=self.skill, title=f'Unit {number}', is_published=True)
            LessonItem.objects.create(module=module, title='Read', type='note', status='published', content={'large_body': 'x' * 5000})
        with CaptureQueriesContext(connection) as large:
            response = self.client.get('/api/v1/classes/my-lesson-modules/')
        self.assertEqual(len(response.data['modules']), 30)
        self.assertEqual(len(small), len(large))
        self.assertLessEqual(len(large), 10)
        self.assertNotIn('large_body', str(response.data))

    def test_teacher_class_queries_counts_and_scope(self):
        self.client.force_authenticate(self.teacher)
        for number in range(29):
            Class.objects.create(name=f'Class {number}', teacher=self.teacher, grade_level=7, invite_code=f'P{number:09d}')
        with CaptureQueriesContext(connection) as queries:
            response = self.client.get('/api/v1/classes/')
        self.assertEqual(response.status_code, 200)
        rows = response.data.get('results', []) if isinstance(response.data, dict) else response.data
        self.assertEqual(len(rows), 30)
        self.assertLessEqual(len(queries), 5)
        counts = {row['id']: row['student_count'] for row in rows}
        self.assertEqual(counts[str(self.classroom.pk)], 1)
        self.assertNotIn(str(self.other_class.pk), counts)

    def test_bulk_policy_matches_open_scheduled_and_locked_states(self):
        self.assert_policy_parity()
        self.module.unlock_at = timezone.now() + timedelta(days=1)
        self.module.save()
        self.assert_policy_parity()
        self.classroom.term1_locked = True
        self.classroom.save()
        self.assert_policy_parity()
        LearningAccessOverride.objects.create(module=self.module, student=self.student, granted_by=self.teacher,
            reason='Test access', gates=['term_locked', 'scheduled_release'], expires_at=timezone.now()+timedelta(days=1))
        self.assert_policy_parity()
        self.assertTrue(self.client.get('/api/v1/classes/my-lesson-modules/').data['modules'][0]['availability']['available'])
        LearningAccessOverride.objects.update(revoked_at=timezone.now())
        self.assert_policy_parity()

    def test_bulk_policy_matches_prerequisite_progress_and_unpublished_ancestor(self):
        prior = LessonModule.objects.create(class_ref=self.classroom, skill=self.skill, title='Prior', is_published=True)
        item = LessonItem.objects.create(module=prior, title='Read', type='note', status='published')
        self.module.prerequisite = prior
        self.module.save()
        self.assert_policy_parity()
        LessonItemProgress.objects.create(student=self.student, item=item)
        self.assert_policy_parity()
        prior.is_published = False
        prior.save()
        self.assert_policy_parity()
        row = next(row for row in self.client.get('/api/v1/classes/my-lesson-modules/').data['modules'] if row['id'] == str(self.module.pk))
        self.assertEqual(row['lock_reason'], 'prerequisite_incomplete')
        self.assertEqual(row['items'], [])

    def test_bulk_policy_matches_deep_chain_and_rejects_cycles_and_cross_class(self):
        prior = self.module
        for index in range(8):
            prior = LessonModule.objects.create(class_ref=self.classroom, skill=self.skill, title=f'Chain {index}', is_published=True, prerequisite=prior)
        self.assert_policy_parity()
        self.module.prerequisite = prior
        self.module.save()
        self.assert_policy_parity()
        self.module.prerequisite = LessonModule.objects.create(class_ref=self.other_class, skill=self.skill, title='Foreign', is_published=True)
        self.module.save()
        self.assert_policy_parity()

    def test_skill_mastery_graph_and_overrides_match_individual_policy(self):
        required = Skill.objects.create(name='Earlier skill', term_number=1, grade_level=7)
        ClassSkillPrerequisite.objects.create(class_ref=self.classroom, skill=self.skill, required_skill=required)
        self.assert_policy_parity()
        UserMastery.objects.create(user=self.student, skill=required, p_l=.96)
        self.assert_policy_parity()
        ClassSkillPrerequisite.objects.create(class_ref=self.classroom, skill=required, required_skill=self.skill)
        self.assert_policy_parity()

    def test_context_cannot_be_reused_by_another_student_or_class(self):
        modules, context = self.context()
        with self.assertRaises(ValueError):
            module_status(self.outsider, modules[0], context)
        with self.assertRaises(ValueError):
            context.check_scope(self.student, self.other_class)

    def test_assignment_fields_share_one_scoped_lookup(self):
        QuestAssignment.objects.get_or_create(quest=self.quest, class_ref=self.classroom)
        request = type('Request', (), {'user': self.student})()
        with CaptureQueriesContext(connection) as queries:
            data = QuestLineSerializer(self.quest, context={'request': request, 'classroom': self.classroom}).data
        assignment_selects = [q for q in queries if 'FROM "sinag_core_questassignment"' in q['sql']]
        self.assertEqual(len(assignment_selects), 1)
        self.assertEqual(data['assigned_class'], str(self.classroom.pk))

    def test_homework_summary_omits_problem_content_and_preserves_access(self):
        summary = self.client.get('/api/v1/classes/my-modules/?summary=1')
        full = self.client.get('/api/v1/classes/my-modules/')
        self.assertEqual(summary.status_code, 200)
        self.assertNotIn('problems', summary.data['modules'][0])
        self.assertEqual(summary.data['modules'][0]['assignment_id'], full.data['modules'][0]['assignment_id'])
        self.classroom.term1_locked = True
        self.classroom.save()
        locked = self.client.get('/api/v1/classes/my-modules/?summary=1').data['modules'][0]
        self.assertFalse(locked['availability']['available'])
        self.assertNotIn('problems', locked)
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.client.get('/api/v1/classes/my-modules/?summary=1').status_code, 404)

    def test_single_module_summary_matches_library_and_rejects_denied_access(self):
        url = f'/api/v1/modules/{self.module.pk}/student-summary/'
        summary = self.client.get(url)
        self.assertEqual(summary.status_code, 200)
        self.assertEqual(summary.data, self.client.get('/api/v1/classes/my-lesson-modules/').data['modules'][0])
        self.assertNotIn('content', summary.data['items'][0])
        self.classroom.term1_locked = True
        self.classroom.save()
        self.assertEqual(self.client.get(url).status_code, 403)
        self.classroom.term1_locked = False
        self.classroom.save()
        self.module.is_published = False
        self.module.save()
        self.assertEqual(self.client.get(url).status_code, 403)
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.get(url).status_code, 403)

    def test_module_summary_checks_current_policy_once(self):
        from unittest.mock import patch
        url = f'/api/v1/modules/{self.module.pk}/student-summary/'
        with patch('api.availability.module_status', wraps=module_status) as policy:
            response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(policy.call_count, 1)

    def test_item_list_queries_stay_bounded_and_completion_is_owned(self):
        url = f'/api/v1/items/?module={self.module.pk}'
        LessonItemProgress.objects.create(student=self.outsider, item=self.poll)
        LessonItemProgress.objects.create(student=self.student, item=self.note)
        with CaptureQueriesContext(connection) as small:
            response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        completed = {row['id']: row['is_completed'] for row in response.data}
        self.assertTrue(completed[str(self.note.pk)])
        self.assertFalse(completed[str(self.poll.pk)])
        for index in range(29):
            LessonItem.objects.create(module=self.module, title=f'Extra {index}', type='note', status='published')
        with CaptureQueriesContext(connection) as large:
            response = self.client.get(url)
        self.assertEqual(len(response.data), 32)
        self.assertLessEqual(len(large), 12)
        self.assertEqual(len(small), len(large))

    def test_bulk_item_list_retains_release_review_and_school_boundaries(self):
        url = f'/api/v1/items/?module={self.module.pk}'
        draft = LessonItem.objects.create(module=self.module, title='Draft', type='note', status='draft')
        generated = LessonItem.objects.create(module=self.module, title='Unreviewed AI', type='ai_lesson', status='published', ai_generated=True)
        rows = self.client.get(url).data
        self.assertNotIn(str(draft.pk), {row['id'] for row in rows})
        self.assertNotIn(str(generated.pk), {row['id'] for row in rows})
        generated.reviewed_by = self.teacher
        generated.reviewed_at = timezone.now()
        generated.save()
        self.assertIn(str(generated.pk), {row['id'] for row in self.client.get(url).data})
        self.classroom.term1_locked = True
        self.classroom.save()
        self.assertEqual(self.client.get(url).data, [])
        self.classroom.term1_locked = False
        self.classroom.save()
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.client.get(url).data, [])


class AdaptiveInteractionPerformanceTests(APITestCase):
    def approve(self):
        from .tests_adaptive_bkt import AdaptiveEndpointTests
        AdaptiveEndpointTests.approve(self)

    def test_adaptive_submission_query_budget(self):
        from .tests_adaptive_bkt import AdaptiveEndpointTests
        from .tests_phase2 import AssessmentFoundationTests
        from sinag_core.models import QuestAttempt
        # Identical pool/account, compare first independent graded answer. No XP
        # is requested (wrong answer), so ledger and terminal work are excluded.
        AdaptiveEndpointTests.setUp(self)
        run = AdaptiveEndpointTests.start(self)
        event = AdaptiveEndpointTests.event(self, run, 'wrong')
        with CaptureQueriesContext(connection) as adaptive_queries:
            response = self.client.post('/api/v1/bkt/interaction/', event, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        # Use a different student for an equivalent cold mastery/interaction state.
        from sinag_core.models import SinagUser, Enrollment
        student = SinagUser.objects.create_user(username='budget-fixed', role='student', school=self.school)
        Enrollment.objects.create(student=student, enrolled_class=self.classroom)
        self.client.force_authenticate(student)
        self.quest.delivery_mode = 'fixed'; self.quest.save()
        run = AssessmentFoundationTests.start(self)
        event = AssessmentFoundationTests.event(self, run, answer='wrong')
        with CaptureQueriesContext(connection) as fixed_queries:
            response = self.client.post('/api/v1/bkt/interaction/', event, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertLessEqual(len(adaptive_queries), len(fixed_queries) + 3,
            f'adaptive={len(adaptive_queries)}, fixed={len(fixed_queries)}')


class StruggleQueryBudgetTests(APITestCase):
    def approve(self):
        from .tests_adaptive_bkt import AdaptiveEndpointTests
        AdaptiveEndpointTests.approve(self)
    def test_detection_and_finalize_enqueue_add_at_most_two_queries(self):
        from .tests_adaptive_bkt import AdaptiveEndpointTests
        from sinag_core.models import StruggleEvent
        AdaptiveEndpointTests.setUp(self)
        run=AdaptiveEndpointTests.start(self)
        self.client.post('/api/v1/bkt/interaction/',AdaptiveEndpointTests.event(self,run,'wrong'),format='json')
        with CaptureQueriesContext(connection) as queries:
            response=self.client.post('/api/v1/bkt/interaction/',AdaptiveEndpointTests.event(self,run,'wrong'),format='json')
        self.assertEqual(response.status_code,200,response.data)
        extra=[q for q in queries if 'struggleevent' in q['sql'].lower() or 'aidraftjob' in q['sql'].lower()]
        self.assertLessEqual(len(extra),2);self.assertTrue(StruggleEvent.objects.exists())


class HeatmapAndQuizStartPerformanceTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def test_teacher_heatmap_and_analytics_queries_stay_bounded_as_assignments_grow(self):
        from sinag_core.models import QuestLine, Problem, ScaffoldedStep, SinagUser, Enrollment

        for i in range(4):
            learner = SinagUser.objects.create_user(username=f'hm-student-{i}', role='student', school=self.school)
            Enrollment.objects.create(student=learner, enrolled_class=self.classroom)
            UserMastery.objects.create(user=learner, skill=self.skill, p_l=0.45 + i * 0.1)

        for idx in range(15):
            q = QuestLine.objects.create(skill=self.skill, name=f'Extra Quiz {idx}', created_by=self.teacher)
            p = Problem.objects.create(quest=q, text=f'{idx + 10} + 1 = ?')
            ScaffoldedStep.objects.create(problem=p, skill=self.skill, step_order=1, expected_regex=str(idx + 11))
            QuestAssignment.objects.create(quest=q, class_ref=self.classroom, is_active=True)

        self.client.force_authenticate(self.teacher)
        with CaptureQueriesContext(connection) as hm_queries:
            hm_res = self.client.get(f'/api/v1/classes/{self.classroom.pk}/analytics/', {'view': 'heatmap'})
        self.assertEqual(hm_res.status_code, 200, hm_res.data)
        self.assertLessEqual(len(hm_queries), 12, f'heatmap queries={len(hm_queries)}')
        self.assertNotIn('skill_insights', str(hm_res.data['students'][0]))

        with CaptureQueriesContext(connection) as full_queries:
            full_res = self.client.get(f'/api/v1/classes/{self.classroom.pk}/analytics/')
        self.assertEqual(full_res.status_code, 200, full_res.data)
        self.assertLessEqual(len(full_queries), 24, f'full analytics queries={len(full_queries)}')

        # Exact parity between lightweight heatmap cells and full analytics heatmap cells.
        hm_map = {(c['student_id'], c['skill_id']): c for c in hm_res.data['heatmap']}
        full_map = {(c['student_id'], c['skill_id']): c for c in full_res.data['heatmap']}
        self.assertEqual(set(hm_map.keys()), set(full_map.keys()))
        for key, cell in hm_map.items():
            for field in ('p_l', 'is_mastered', 'mastery_status', 'independent_count', 'needs_help', 'difficulty'):
                self.assertEqual(cell[field], full_map[key][field])
            self.assertIn('independent_correct', cell)

        # Lazy-loaded cell drill-down returns micro-skills and enforces class enrollment scope.
        cell_res = self.client.get(
            f'/api/v1/classes/{self.classroom.pk}/analytics/cell/',
            {'student_id': str(self.student.pk), 'skill_id': str(self.skill.pk)},
        )
        self.assertEqual(cell_res.status_code, 200, cell_res.data)
        self.assertEqual(cell_res.data['student_id'], str(self.student.pk))
        self.assertIn('micro_skills', cell_res.data)
        self.assertIn('remediation_state', cell_res.data)
        outsider = SinagUser.objects.create_user(username='hm-outsider', role='student', school=self.school)
        bad_cell = self.client.get(
            f'/api/v1/classes/{self.classroom.pk}/analytics/cell/',
            {'student_id': str(outsider.pk), 'skill_id': str(self.skill.pk)},
        )
        self.assertEqual(bad_cell.status_code, 404)

    def test_quest_attempts_history_stays_bounded_with_many_runs(self):
        from sinag_core.models import QuestAttempt

        for _ in range(10):
            QuestAttempt.objects.create(
                student=self.student,
                quest=self.quest,
                class_ref=self.classroom,
                item=self.activity,
                step_ids=[str(self.step.pk)],
                state='finalized',
                completed_at=timezone.now(),
            )
        with CaptureQueriesContext(connection) as queries:
            res = self.client.get(
                f'/api/v1/quests/{self.quest.pk}/attempts/',
                {'completion_item_id': str(self.activity.pk)},
            )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(len(res.data['attempts']), 10)
        self.assertLessEqual(len(queries), 20, f'attempts queries={len(queries)}')

    def test_review_queue_summary_counts_only_skips_lesson_serialization(self):
        self.client.force_authenticate(self.teacher)
        with CaptureQueriesContext(connection) as queries:
            res = self.client.get('/api/v1/teacher/review-queue/summary/', {'counts_only': '1'})
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(set(res.data.keys()), {'pending_quizzes', 'pending_lessons', 'total_pending'})
        self.assertLessEqual(len(queries), 4, f'counts_only summary queries={len(queries)}')

