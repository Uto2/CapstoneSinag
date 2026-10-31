from django.http import HttpResponse
from django.test import SimpleTestCase, RequestFactory, override_settings
from .performance import PerformanceMiddleware


class PerformanceLoggingTests(SimpleTestCase):
    @override_settings(SINAG_PERFORMANCE_LOGS=False)
    def test_disabled_by_default(self):
        response = PerformanceMiddleware(lambda request: HttpResponse('OK'))(RequestFactory().get('/'))
        self.assertNotIn('Server-Timing', response)

    @override_settings(SINAG_PERFORMANCE_LOGS=True)
    def test_enabled_logs_metrics_without_request_data(self):
        request = RequestFactory().get('/private/identifier/?token=private-value')
        with self.assertLogs('sinag.performance', level='INFO') as logs:
            response = PerformanceMiddleware(lambda request: HttpResponse('OK'))(request)
        self.assertIn('app;dur=', response['Server-Timing'])
        self.assertIn('0 queries', response['Server-Timing'])
        self.assertNotIn('private', str(logs.output))
