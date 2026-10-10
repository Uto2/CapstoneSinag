from datetime import timedelta
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4
import json
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import (SinagUser, Skill, Interaction, UserSession, TelemetryLog,
    QuestAttempt, Enrollment, QuestProgress, UserMastery, LessonItemProgress)
from . import tests_phase0


class PhaseSevenInsightsTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def answer(self, value='wrong', practice=False):
        self.client.force_authenticate(self.student)
        if practice:
            self.quest.assignments.update(mode='practice')
        response = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)}, format='json')
        run = response.data['attempt_id']
        response = self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()),
            'occurred_at': timezone.now().isoformat(), 'step_id': str(self.step.pk), 'attempt_id': run,
            'completion_item_id': str(self.activity.pk), 'answer': value}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        return QuestAttempt.objects.get(pk=run)

    def insights(self, **params):
        self.client.force_authenticate(self.teacher)
        response = self.client.get(f'/api/v1/classes/{self.classroom.pk}/analytics/', params)
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def platform(self):
        user = SinagUser.objects.create_superuser(username='insights-platform', role='admin')
        self.client.force_authenticate(user)
        return user

    def test_empty_evidence_is_unknown_not_zero_performance(self):
        data = self.insights()
        student = data['students'][0]
        self.assertIsNone(student['independent_accuracy']['value'])
        self.assertEqual(student['independent_accuracy']['denominator'], 0)
        self.assertEqual(student['difficulty'], 'unknown')
        self.assertEqual(student['engagement']['status'], 'unknown')
        self.assertEqual(data['class_stats']['at_risk_count'], 0)
        self.assertIsNone(data['heatmap'][0]['p_l'])
        self.assertEqual(student['unuploaded_work'], 'unknown')

    def test_confirmed_error_is_zero_with_denominator_and_separate_from_engagement(self):
        self.answer()
        self.student.login_streak = 0; self.student.last_login_date = None; self.student.save()
        student = self.insights()['students'][0]
        self.assertEqual(student['independent_accuracy'], {'correct': 0, 'denominator': 1, 'value': 0})
        self.assertEqual(student['difficulty'], 'review_suggested')
        self.assertEqual(student['engagement']['status'], 'recent_activity')
        self.assertEqual(student['observation_count'], 1)
        self.assertTrue(student['last_received_at'])

    def test_practice_is_completion_without_independent_assessment_evidence(self):
        self.answer('2', practice=True)
        data = self.insights(); student = data['students'][0]
        self.assertEqual(student['first_accuracy']['denominator'], 0)
        self.assertEqual(student['independent_accuracy']['denominator'], 0)
        self.assertEqual(student['observation_count'], 1)
        self.assertEqual(data['class_stats']['homework_completion'], 100)

    def test_legacy_unconfirmed_rows_never_become_scores(self):
        Interaction.objects.create(user=self.student, step=self.step, is_correct=True)
        self.assertEqual(self.insights()['students'][0]['observation_count'], 0)

    def test_legacy_progress_alone_cannot_claim_current_assignment_completion(self):
        QuestProgress.objects.filter(student=self.student).update(status='completed')
        self.assertEqual(self.insights()['class_stats']['completed_assignment_pairs'], 0)

    def test_content_changed_after_completion_is_not_current_completion(self):
        self.answer('2')
        self.assertEqual(self.insights()['class_stats']['homework_completion'], 100)
        self.problem.text = 'Different question'; self.problem.save()
        self.assertEqual(self.insights()['class_stats']['homework_completion'], 0)

    def test_no_assignments_has_unavailable_completion(self):
        self.quest.assignments.update(is_active=False)
        self.assertIsNone(self.insights()['class_stats']['homework_completion'])

    def test_targeted_assignment_denominators_are_per_student(self):
        classmate = SinagUser.objects.create_user(username='insights-classmate', role='student', school=self.school)
        Enrollment.objects.create(student=classmate, enrolled_class=self.classroom)
        self.quest.assignments.update(target_student=self.student)
        data = self.insights(); students = {row['id']: row for row in data['students']}
        self.assertEqual(students[str(self.student.pk)]['total_assigned'], 1)
        self.assertEqual(students[str(classmate.pk)]['total_assigned'], 0)
        self.assertEqual(data['class_stats']['assignment_denominator'], 1)

    def test_outdated_activity_alert_has_evidence_and_does_not_diagnose_math(self):
        run = self.answer('2')
        old = timezone.now()-timedelta(days=9)
        QuestAttempt.objects.filter(pk=run.pk).update(started_at=old, completed_at=old)
        Interaction.objects.filter(attempt=run).update(timestamp=old)
        LessonItemProgress.objects.filter(student=self.student).update(completed_at=old)
        student = self.insights(range='7D')['students'][0]
        self.assertEqual(student['engagement']['status'], 'check_engagement')
        self.assertIn('9 days', student['engagement']['reason'])
        self.assertEqual(student['difficulty'], 'unknown')

    def test_selected_period_excludes_old_evidence_and_client_clock_is_not_used(self):
        run = self.answer()
        Interaction.objects.filter(attempt=run).update(timestamp=timezone.now()-timedelta(days=12), occurred_at=timezone.now())
        self.assertEqual(self.insights(range='7D')['students'][0]['first_accuracy']['denominator'], 0)
        self.assertEqual(self.insights(range='30D')['students'][0]['first_accuracy']['denominator'], 1)

    def test_custom_date_bounds_are_inclusive_days_and_invalid_dates_rejected(self):
        self.answer()
        today = timezone.localdate().isoformat()
        data = self.insights(start=today, end=today)
        self.assertEqual(data['students'][0]['observation_count'], 1)
        for params in [{'start': today}, {'start': 'bad', 'end': today}, {'range': 'bad'},
                       {'start': today, 'end': (timezone.localdate()-timedelta(days=1)).isoformat()}]:
            self.assertEqual(self.client.get(f'/api/v1/classes/{self.classroom.pk}/analytics/', params).status_code, 400)

    def test_other_roles_and_class_teacher_cannot_read_or_export(self):
        for actor in [self.student, self.other_teacher, self.admin]:
            self.client.force_authenticate(actor)
            for params in [{}, {'export': 'csv'}]:
                self.assertIn(self.client.get(f'/api/v1/classes/{self.classroom.pk}/analytics/', params).status_code, [403, 404])

    def test_foreign_school_corrupt_enrollment_does_not_expose_insights(self):
        Enrollment.objects.create(student=self.outsider, enrolled_class=self.classroom)
        self.assertEqual([row['id'] for row in self.insights()['students']], [str(self.student.pk)])

    def test_csv_scope_metadata_and_spreadsheet_formula_safety(self):
        self.student.username = '=DANGEROUS_FORMULA'; self.student.save()
        self.insights()
        response = self.client.get(f'/api/v1/classes/{self.classroom.pk}/analytics/', {'export': 'csv', 'range': '7D'})
        text = response.content.decode('utf-8-sig')
        self.assertEqual(response.status_code, 200)
        self.assertIn("'=DANGEROUS_FORMULA", text)
        self.assertIn('Independent denominator', text)
        self.assertIn('7D', text)
        self.assertNotIn(self.outsider.username, text)
        self.assertNotIn('expected_regex', text)

    def test_school_mastery_and_csv_exclude_other_school(self):
        self.answer()
        UserMastery.objects.create(user=self.outsider, skill=self.skill, p_l=.99)
        self.client.force_authenticate(self.admin)
        response = self.client.get('/api/v1/admin/analytics/mastery/', {'range': '7D'})
        self.assertEqual([row['id'] for row in response.data['students']], [str(self.student.pk)])
        self.assertEqual(response.data['students'][0]['evidence'][str(self.skill.pk)]['observation_count'], 1)
        text = self.client.get('/api/v1/admin/analytics/mastery/', {'export': 'csv'}).content.decode('utf-8-sig')
        self.assertNotIn(self.other_school.name+',', text)

    def test_historical_mastery_does_not_use_later_live_mastery(self):
        run = self.answer(); saved = run.interactions.get().mastery_after
        UserMastery.objects.filter(user=self.student).update(p_l=.999)
        self.client.force_authenticate(self.admin)
        bounded = self.client.get('/api/v1/admin/analytics/mastery/', {'range': '7D'}).data
        current = self.client.get('/api/v1/admin/analytics/mastery/').data
        self.assertEqual(bounded['students'][0]['mastery'][str(self.skill.pk)], round(saved*100))
        self.assertEqual(current['students'][0]['mastery'][str(self.skill.pk)], 100)

    def test_successful_login_is_append_only_and_failed_login_and_refresh_are_not(self):
        self.student.set_password('SyntheticTestOnly123!'); self.student.is_first_login = False; self.student.save()
        self.client.force_authenticate(None)
        request = {'username': self.student.username, 'password': 'SyntheticTestOnly123!'}
        self.assertEqual(self.client.post('/api/v1/auth/login/', {**request, 'password': 'incorrect'}, format='json').status_code, 401)
        self.assertEqual(UserSession.objects.count(), 0)
        for _ in range(2):
            response = self.client.post('/api/v1/auth/login/', request, format='json')
            self.assertEqual(response.status_code, 200)
        self.assertEqual(UserSession.objects.count(), 2)
        self.assertEqual(self.client.post('/api/v1/auth/refresh/', {'refresh': response.data['refresh']}, format='json').status_code, 200)
        self.assertEqual(UserSession.objects.count(), 2)

    def test_activity_history_keeps_multiple_days_and_deduplicates_same_day(self):
        yesterday = timezone.now()-timedelta(days=1)
        login = UserSession.objects.create(user=self.student, school=self.school); UserSession.objects.filter(pk=login.pk).update(login_time=yesterday)
        UserSession.objects.create(user=self.student, school=self.school); UserSession.objects.create(user=self.student, school=self.school)
        UserSession.objects.create(user=self.outsider, school=self.other_school)
        self.client.force_authenticate(self.admin)
        data = self.client.get('/api/v1/admin/stats/', {'range': '7D'}).data
        days = {row['date']: row['count'] for row in data['dau_history']}
        self.assertEqual(days[str(timezone.localdate(yesterday))], 1)
        self.assertEqual(days[str(timezone.localdate())], 1)
        self.assertIsNone(data['total_curriculum_chunks'])
        self.assertEqual(data['ai_requests_today'], 0)

    def test_school_ai_counts_are_telemetry_not_answers_or_unattributed_platform_rows(self):
        self.answer('2')
        TelemetryLog.objects.create(endpoint_name='generate_hint', latency_ms=40, school=self.school)
        TelemetryLog.objects.create(endpoint_name='generate_hint', latency_ms=400, school=self.other_school)
        TelemetryLog.objects.create(endpoint_name='legacy', latency_ms=700)
        self.client.force_authenticate(self.admin)
        data = self.client.get('/api/v1/admin/stats/').data
        self.assertEqual(data['confirmed_answers_today'], 1)
        self.assertEqual(data['ai_requests_today'], 1)
        self.assertEqual(data['ai_avg_latency_today_ms'], 40)
        self.platform(); self.assertEqual(self.client.get('/api/v1/admin/stats/').data['ai_requests_today'], 3)

    def test_dashboard_date_filters_change_history_and_exports(self):
        login = UserSession.objects.create(user=self.student, school=self.school)
        UserSession.objects.filter(pk=login.pk).update(login_time=timezone.now()-timedelta(days=12))
        self.client.force_authenticate(self.admin)
        seven = self.client.get('/api/v1/admin/stats/', {'range': '7D'}).data
        thirty = self.client.get('/api/v1/admin/stats/', {'range': '30D'}).data
        self.assertEqual(len(seven['dau_history']), 7); self.assertEqual(len(thirty['dau_history']), 30)
        self.assertEqual(sum(row['count'] for row in seven['dau_history']), 0)
        self.assertEqual(sum(row['count'] for row in thirty['dau_history']), 1)
        text = self.client.get('/api/v1/admin/stats/', {'range': '30D', 'export': 'csv'}).content.decode('utf-8-sig')
        self.assertIn('30D', text); self.assertIn('school', text)

    def test_login_history_does_not_import_previous_school_or_unattributed_events(self):
        UserSession.objects.create(user=self.student, school=self.other_school)
        UserSession.objects.create(user=self.student)
        self.client.force_authenticate(self.admin)
        data = self.client.get('/api/v1/admin/stats/').data
        self.assertEqual(data['active_today'], 0)
        self.assertEqual(sum(row['count'] for row in data['dau_history']), 0)
        self.assertIsNone(self.insights()['students'][0]['last_login_at'])

    def test_missing_school_admin_cannot_read_or_export(self):
        self.admin.school = None; self.admin.save(); self.client.force_authenticate(self.admin)
        for url in ['/api/v1/admin/stats/', '/api/v1/admin/analytics/mastery/']:
            self.assertEqual(self.client.get(url, {'export': 'csv'}).status_code, 403)

    def test_full_period_telemetry_percentiles_not_latest_100_sample(self):
        self.platform()
        for index in range(120):
            TelemetryLog.objects.create(endpoint_name='generate_hint', latency_ms=index+1, is_success=index < 90)
        TelemetryLog.objects.update(timestamp=timezone.now()-timedelta(minutes=1))
        data = self.client.get('/api/v1/admin/health/', {'range': '24H'}).data
        self.assertEqual(data['telemetry']['request_count'], 120)
        self.assertEqual(data['telemetry']['latency_p50_ms'], 60)
        self.assertEqual(data['telemetry']['latency_p95_ms'], 114)
        self.assertEqual(data['telemetry']['success_rate'], .75)
        self.assertEqual(len(data['telemetry_samples']), 100)

    def test_telemetry_empty_unknown_pricing_and_partial_estimate_are_honest(self):
        self.platform()
        empty = self.client.get('/api/v1/admin/health/').data['telemetry']
        self.assertIsNone(empty['success_rate']); self.assertIsNone(empty['latency_p95_ms'])
        TelemetryLog.objects.create(endpoint_name='test', latency_ms=1, estimated_cost_usd=Decimal('.10'), pricing_version='synthetic-v1')
        TelemetryLog.objects.create(endpoint_name='legacy', latency_ms=2)
        data = self.client.get('/api/v1/admin/health/').data
        self.assertIsNone(data['estimated_api_cost_mtd'])
        self.assertEqual(data['month_telemetry']['recorded_priced_cost_usd'], .1)
        self.assertEqual(data['month_telemetry']['unpriced_request_count'], 1)

    def test_telemetry_date_filter_and_platform_export_permissions(self):
        old = TelemetryLog.objects.create(endpoint_name='older', latency_ms=50)
        TelemetryLog.objects.filter(pk=old.pk).update(timestamp=timezone.now()-timedelta(days=3))
        self.platform()
        self.assertEqual(self.client.get('/api/v1/admin/health/', {'range': '24H'}).data['telemetry']['request_count'], 0)
        self.assertEqual(self.client.get('/api/v1/admin/health/', {'range': '7D'}).data['telemetry']['request_count'], 1)
        self.assertEqual(self.client.get('/api/v1/admin/health/', {'range': '7D', 'export': 'csv'}).status_code, 200)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get('/api/v1/admin/health/', {'export': 'csv'}).status_code, 403)

    @patch.dict('os.environ', {'SINAG_AI_PRICING': json.dumps({'synthetic-model': {'version': 'test-only',
        'input_usd_per_million': 1, 'output_usd_per_million': 2, 'cached_input_usd_per_million': .5}})})
    def test_configured_cost_uses_reported_tokens_and_never_guesses_unknown_usage(self):
        from .telemetry import usage_fields
        response = SimpleNamespace(usage_metadata=SimpleNamespace(prompt_token_count=100, candidates_token_count=20,
            thoughts_token_count=10, cached_content_token_count=40, total_token_count=130))
        fields = usage_fields(response, 'synthetic-model')
        self.assertEqual(fields['estimated_cost_usd'], Decimal('.00014000'))
        self.assertEqual(fields['output_tokens'], 30)
        self.assertNotIn('estimated_cost_usd', usage_fields(response, 'unpriced-model'))
        response.usage_metadata.total_token_count = 200
        self.assertNotIn('estimated_cost_usd', usage_fields(response, 'synthetic-model'))

    @patch('rag_engine.utils.client')
    @patch('rag_engine.utils.retrieve_relevant_chunks')
    def test_real_generation_service_logs_school_attribution_without_prompt_or_error_text(self, retrieve, client):
        from rag_engine.utils import GeneratedText
        retrieve.return_value = GeneratedText('Relevant addition curriculum.')
        client.return_value.models.generate_content.return_value = SimpleNamespace(text='Try adding the quantities.',
            usage_metadata=SimpleNamespace(total_token_count=15, prompt_token_count=10, candidates_token_count=5))
        self.client.force_authenticate(self.student)
        run = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/', {'completion_item_id': str(self.activity.pk)}, format='json').data['attempt_id']
        response = self.client.post('/api/v1/rag/generate-hint/', {'event_id': str(uuid4()), 'attempt_id': run,
            'step_id': str(self.step.pk), 'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        log = TelemetryLog.objects.get()
        self.assertEqual(log.school_id, self.school.pk); self.assertEqual(log.input_tokens, 10)
        self.assertTrue(log.model_name); self.assertIsNone(log.estimated_cost_usd)

    def test_remediation_drilldown_reconciles_with_fixed_independent_followup(self):
        from api.remediation import create_plan, submit_plan_drafts, release_plan
        from verification_engine.publication import review_draft
        source = self.answer()
        plan = create_plan(self.teacher, source.pk, self.skill.pk)
        question = lambda text, answer: {'quest_name': 'Reviewed question', 'problem_text': text,
            'steps': [{'instruction': 'Add.', 'answer_plain': answer}]}
        submit_plan_drafts(self.teacher, plan, {'practice': question('1 + 2', '3'), 'followup': question('2 + 2', '4')})
        for template in plan.templates.all(): review_draft(self.teacher, template.queue_items.first().pk, 'approved')
        plan = release_plan(self.teacher, plan)
        for assignment, answer in [(plan.practice_assignment, '3'), (plan.followup_assignment, '4')]:
            self.client.force_authenticate(self.student)
            run = self.client.post(f'/api/v1/quests/{assignment.quest_id}/start/', {'assignment_id': str(assignment.pk)}, format='json').data['attempt_id']
            step = assignment.quest.problems.first().steps.first()
            response = self.client.post('/api/v1/bkt/interaction/', {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(),
                'step_id': str(step.pk), 'attempt_id': run, 'answer': answer}, format='json')
            self.assertEqual(response.status_code, 200)
        data = self.insights(); row = data['students'][0]
        outcome = row['remediations'][0]
        self.assertEqual(outcome['id'], str(plan.pk))
        self.assertEqual(outcome['comparison_status'], 'recorded')
        self.assertEqual(outcome['baseline_independent'], {'correct': 0, 'denominator': 1, 'value': 0})
        self.assertEqual(outcome['followup_independent'], {'correct': 1, 'denominator': 1, 'value': 1})
        self.assertEqual(outcome['independent_accuracy_change'], 1)
        self.assertEqual(row['independent_accuracy']['denominator'], 2)
