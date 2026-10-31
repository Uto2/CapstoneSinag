"""Read current endpoint query costs using synthetic data in memory only."""
import os
import sys
import json
import time
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['DJANGO_SETTINGS_MODULE'] = 'backend_core.settings'
from django.conf import settings
settings.DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}}
settings.EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'
import django
django.setup()
from django.core.management import call_command
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIRequestFactory, force_authenticate
from api.views_curriculum import MyLessonModulesView, LessonItemViewSet
from api.views_classroom import ClassroomViewSet
from sinag_core.models import School, SinagUser, Class, Enrollment, Skill, LessonModule, LessonItem

assert connection.vendor == 'sqlite' and connection.settings_dict['NAME'] == ':memory:'
call_command('migrate', verbosity=0, interactive=False)
school = School.objects.create(name='Synthetic audit school', school_code='PERFAUDIT', region='Test')
teacher = SinagUser.objects.create_user(username='synthetic-audit-teacher', role='teacher', school=school)
student = SinagUser.objects.create_user(username='synthetic-audit-student', role='student', school=school)
classroom = Class.objects.create(teacher=teacher, name='Synthetic class', grade_level=7, invite_code='PERF000001')
Enrollment.objects.create(student=student, enrolled_class=classroom)
skill = Skill.objects.create(name='Synthetic skill', grade_level=7, term_number=1)
factory = APIRequestFactory()
results = []

def measure(label, size, view, user, path):
    request = factory.get(path)
    force_authenticate(request, user=user)
    started = time.perf_counter()
    with CaptureQueriesContext(connection) as queries:
        response = view(request)
        response.render()
    assert response.status_code == 200, response.status_code
    entry = {'endpoint': label, 'size': size, 'queries': len(queries), 'local_ms': round((time.perf_counter()-started)*1000, 1), 'response_bytes': len(response.content)}
    counts = Counter()
    for query in queries:
        sql = query['sql']
        if ' FROM ' in sql:
            counts[sql.split(' FROM ', 1)[1].split()[0].strip('"')] += 1
    entry['queries_by_primary_table'] = dict(counts)
    results.append(entry)
    print(json.dumps(entry), flush=True)

previous = 0
for size in (1, 10, 30):
    for number in range(previous, size):
        module = LessonModule.objects.create(class_ref=classroom, skill=skill, title=f'Synthetic unit {number}', order=number, is_published=True)
        LessonItem.objects.create(module=module, title='Synthetic reading', type='note', status='published')
    measure('student curriculum', size, MyLessonModulesView.as_view(), student, '/api/v1/classes/my-lesson-modules/')
    previous = size

previous = 1
for size in (1, 10, 30):
    for number in range(previous, size):
        Class.objects.create(teacher=teacher, name=f'Synthetic extra class {number}', grade_level=7, invite_code=f'P{number:09d}')
    measure('teacher class list', size, ClassroomViewSet.as_view({'get': 'list'}), teacher, '/api/v1/classes/')
    previous = size

# Results are printed; no real database or application records are changed.
module = LessonModule.objects.filter(class_ref=classroom).order_by('order').first()
previous = 1
for size in (1, 10, 30):
    for number in range(previous, size):
        LessonItem.objects.create(module=module, title=f'Synthetic item {number}', type='note', status='published')
    measure('student module items', size, LessonItemViewSet.as_view({'get': 'list'}), student,
            f'/api/v1/items/?module={module.pk}')
    previous = size
print('Only synthetic in-memory SQLite data was used. Timings exclude phone, network, authentication and PostgreSQL costs.')
