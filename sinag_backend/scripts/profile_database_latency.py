"""Read-only connection/SELECT 1 timings; never prints credentials or SQL parameters."""
import argparse
import json
import os
import sys
from pathlib import Path
from time import perf_counter

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['DJANGO_SETTINGS_MODULE'] = 'backend_core.settings'
import django
django.setup()
from django.db import connection
from django.conf import settings

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--samples', type=int, default=5, choices=range(1, 11))
args = parser.parse_args()
report = {'vendor': connection.vendor, 'operation': 'SELECT 1 only',
          'uses_cloud_configuration': bool(getattr(settings, 'USE_CLOUD_DB', False)),
          'connection_reuse_seconds': connection.settings_dict.get('CONN_MAX_AGE', 0), 'samples': []}
try:
    for iteration in range(args.samples):
        connection.close()
        started = perf_counter()
        connection.ensure_connection()
        opened = (perf_counter() - started) * 1000
        queries = []
        for _ in range(3):
            started = perf_counter()
            with connection.cursor() as cursor:
                cursor.execute('SELECT 1')
                assert cursor.fetchone()[0] == 1
            queries.append(round((perf_counter() - started) * 1000, 1))
        report['samples'].append({'iteration': iteration + 1, 'open_ms': round(opened, 1), 'warm_select_ms': queries})
    report['status'] = 'measured'
except Exception as error:
    report['status'] = 'failed'
    report['error_type'] = type(error).__name__
finally:
    connection.close()
print(json.dumps(report, indent=2))
raise SystemExit(0 if report['status'] == 'measured' else 1)
