"""Opt-in timings without SQL text, parameters, URLs or account data."""
import logging
from time import perf_counter
from django.conf import settings
from django.db import connection

logger = logging.getLogger('sinag.performance')


class PerformanceMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if not getattr(settings, 'SINAG_PERFORMANCE_LOGS', False):
            return self.get_response(request)
        count, db_seconds = 0, 0.0

        def measure(execute, sql, params, many, context):
            nonlocal count, db_seconds
            started = perf_counter()
            try:
                return execute(sql, params, many, context)
            finally:
                count += 1
                db_seconds += perf_counter() - started

        started = perf_counter()
        with connection.execute_wrapper(measure):
            response = self.get_response(request)
        elapsed_ms = (perf_counter() - started) * 1000
        db_ms = db_seconds * 1000
        route = getattr(getattr(request, 'resolver_match', None), 'route', None) or 'unmatched'
        size = len(response.content) if not response.streaming else None
        response['Server-Timing'] = f'app;dur={elapsed_ms:.1f}, db;dur={db_ms:.1f};desc="{count} queries"'
        logger.info('route=%s method=%s status=%s app_ms=%.1f db_ms=%.1f queries=%s bytes=%s',
                    route, request.method, response.status_code, elapsed_ms, db_ms, count, size)
        return response
