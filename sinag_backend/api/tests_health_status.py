from rest_framework.test import APITestCase
from django.test import override_settings
from django.utils import timezone
from datetime import timedelta
from sinag_core.models import SinagUser, TelemetryLog
from . import tests_phase0


class HonestHealthTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def app_admin(self):
        user = SinagUser.objects.create_superuser(username='health-platform-admin', role='admin')
        self.client.force_authenticate(user)

    def test_school_admin_remains_denied(self):
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get('/api/v1/admin/health/').status_code, 403)

    def test_empty_telemetry_is_unavailable_not_zero_or_fake_metrics(self):
        self.app_admin()
        response = self.client.get('/api/v1/admin/health/')
        self.assertEqual(response.status_code, 200)
        data = response.data
        for key in ['gemini_avg_latency_ms', 'db_cpu_load_pct', 'estimated_api_cost_mtd', 'rag_requests_per_min']:
            self.assertIsNone(data[key])
        self.assertEqual(data['telemetry_samples'], []); self.assertEqual(data['latency_history'], [])
        for key in ['bkt', 'rag', 'gemini']:
            self.assertEqual(data['services'][key]['status'], 'unavailable')
        for key in ['django', 'database']:
            self.assertEqual(data['services'][key]['status'], 'online')
        self.assertTrue(data['checked_at'])

    def test_recorded_telemetry_does_not_claim_current_provider_health(self):
        self.app_admin()
        TelemetryLog.objects.create(endpoint_name='generate_hint', latency_ms=120, token_count=10)
        TelemetryLog.objects.create(endpoint_name='generate_hint', latency_ms=240, is_success=False, error_message='private provider error')
        TelemetryLog.objects.update(timestamp=timezone.now()-timedelta(minutes=1))
        data = self.client.get('/api/v1/admin/health/').data
        self.assertEqual(data['gemini_avg_latency_ms'], 180)
        self.assertEqual(data['services']['gemini']['status'], 'unavailable')
        self.assertEqual([row['latency_ms'] for row in data['telemetry_samples']], [120, 240])
        self.assertTrue(data['telemetry_samples'][0]['timestamp'])
        self.assertNotIn('private provider error', str(data))

    @override_settings(DEBUG=True, LOCAL_SCHOOL_ADMIN_HEALTH=True)
    def test_opt_in_loopback_port_3001_preview(self):
        self.client.force_authenticate(self.admin)
        response = self.client.get('/api/v1/admin/health/', HTTP_HOST='127.0.0.1:8000',
            REMOTE_ADDR='127.0.0.1', HTTP_ORIGIN='http://localhost:3001')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['access_scope'], 'local_development')

    @override_settings(DEBUG=True, LOCAL_SCHOOL_ADMIN_HEALTH=True)
    def test_preview_rejects_nonlocal_hosts_peers_origins_and_other_roles(self):
        base = {'HTTP_HOST': '127.0.0.1:8000', 'REMOTE_ADDR': '127.0.0.1', 'HTTP_ORIGIN': 'http://localhost:3001'}
        self.client.force_authenticate(self.admin)
        for changes in [{'HTTP_HOST': 'example.com'}, {'REMOTE_ADDR': '192.168.1.20'},
                        {'HTTP_ORIGIN': 'http://localhost:3000'}, {'HTTP_ORIGIN': 'https://example.com'}, {'HTTP_ORIGIN': ''}]:
            self.assertEqual(self.client.get('/api/v1/admin/health/', **{**base, **changes}).status_code, 403)
        for user in [self.student, self.teacher, None]:
            self.client.force_authenticate(user)
            self.assertNotEqual(self.client.get('/api/v1/admin/health/', **base).status_code, 200)

    def test_preview_is_disabled_without_opt_in_or_in_production(self):
        self.client.force_authenticate(self.admin)
        for debug, enabled in [(True, False), (False, True)]:
            with override_settings(DEBUG=debug, LOCAL_SCHOOL_ADMIN_HEALTH=enabled):
                response = self.client.get('/api/v1/admin/health/', HTTP_HOST='127.0.0.1:8000',
                    REMOTE_ADDR='127.0.0.1', HTTP_ORIGIN='http://localhost:3001')
                self.assertEqual(response.status_code, 403)
