import io
import json
import tempfile
from pathlib import Path
from django.core import mail
from django.core.management import call_command
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from rest_framework.test import APITestCase
from openpyxl import load_workbook
from sinag_core.models import School, SinagUser, SchoolApplication
from .school_locations import DIRECTORY
from .roster import roster_template
from concurrent.futures import ThreadPoolExecutor
from django.db import connection, close_old_connections
from rest_framework.test import APIClient, APITransactionTestCase
from unittest import skipUnless
from datetime import timedelta
from django.utils import timezone
import hashlib
from sinag_core.models import AdminInvitation


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend', TURNSTILE_ENABLED=False)
class OnboardingFixTests(APITestCase):
    def setUp(self):
        self.staff = SinagUser.objects.create_superuser(username='platform', password='TestPrivate!9751', role='admin')
        region = DIRECTORY['regions'][0]
        self.payload = dict(school_name='Pilot School', school_code='301234', region=region['name'],
            division=region['divisions'][0], contact_first_name='Maria Ana', contact_last_name="Dela Cruz-Santos",
            contact_role='Principal', email='school@example.com')

    def test_application_invitation_and_activation_preserve_details(self):
        result = self.client.post(reverse('admin-school-applications'), self.payload, format='json')
        self.assertEqual(result.status_code, 201, result.data)
        application = SchoolApplication.objects.get()
        self.assertEqual(application.contact_name, 'Maria Ana Dela Cruz-Santos')
        self.client.force_authenticate(self.staff)
        result = self.client.post(reverse('admin-invite'), dict(application_id=application.id,
            school_name=application.school_name, email=application.email, email_confirmed=True), format='json')
        self.assertEqual(result.status_code, 201, result.data)
        token = mail.outbox[-1].body.split('#token=')[1].split()[0]
        self.client.force_authenticate(None)
        preview = self.client.post(reverse('admin-invite-accept'), {'token': token, 'preview': True}, format='json')
        self.assertEqual(preview.data['division'], application.division)
        details = {key: self.payload[key] for key in ('school_code', 'region', 'division')}
        request = dict(token=token, **details, password='SchoolPrivate!83219', confirm_password='SchoolPrivate!83219')
        self.assertEqual(self.client.post(reverse('admin-invite-accept'), request | {'division': 'Altered'}, format='json').status_code, 400)
        self.assertEqual(self.client.post(reverse('admin-invite-accept'), request, format='json').status_code, 201)
        self.assertEqual(School.objects.get().division, application.division)
        self.assertEqual(self.client.post(reverse('admin-invite-accept'), request, format='json').status_code, 400)
        application.refresh_from_db()
        self.assertEqual(application.status, 'onboarded')

    def test_validation_and_manual_location(self):
        for changes in ({'school_code': 'ABC'}, {'contact_last_name': ''}, {'division': DIRECTORY['regions'][1]['divisions'][0]}):
            response = self.client.post(reverse('admin-school-applications'), self.payload | changes, format='json')
            self.assertEqual(response.status_code, 400, response.data)
        response = self.client.post(reverse('admin-school-applications'), self.payload | {'division': 'Newly established SDO'}, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertTrue(SchoolApplication.objects.get().location_requires_review)
        self.assertEqual(self.client.patch(reverse('admin-school-applications'), {'id': response.data['application']['id']}, format='json').status_code, 401)

    def test_legacy_import_dry_run_and_repeat(self):
        row = {'id': 'legacy-one', 'school_name': 'Legacy', 'school_code': 'OLD', 'region': 'old combined text',
               'contact_name': 'Ambiguous Full Name', 'email': 'legacy@example.com'}
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'legacy.json'
            path.write_text(json.dumps([row]), encoding='utf8')
            call_command('import_school_applications', file=str(path), stdout=io.StringIO())
            self.assertFalse(SchoolApplication.objects.exists())
            for _ in range(2):
                call_command('import_school_applications', file=str(path), apply=True, stdout=io.StringIO())
        self.assertEqual(SchoolApplication.objects.count(), 1)
        self.assertEqual(SchoolApplication.objects.get().contact_first_name, '')

    def test_workbook_text_numeric_formula_and_atomicity(self):
        school = School.objects.create(name='School', school_code='301235', region='Region I')
        admin = SinagUser.objects.create_user(username='schooladmin', role='admin', school=school, is_first_login=False)
        self.client.force_authenticate(admin)
        downloaded = self.client.get(reverse('admin-bulk-create-user'))
        self.assertEqual(downloaded.status_code, 200)
        workbook = load_workbook(io.BytesIO(downloaded.content))
        self.assertEqual(workbook['Roster']['A2'].number_format, '@')
        def upload(rows, preview=False):
            book = load_workbook(io.BytesIO(roster_template()))
            for row_number, values in enumerate(rows, 2):
                for column, value in enumerate(values, 1):
                    book['Roster'].cell(row_number, column, value)
            data = io.BytesIO()
            book.save(data)
            return self.client.post(reverse('admin-bulk-create-user'), {
                'file': SimpleUploadedFile('roster.xlsx', data.getvalue()), 'preview': str(preview).lower()}, format='multipart')
        rows = [['012345678901', 'Ana', 'Cruz', 'ana@example.com'], [123123123123, 'Bob', 'Cruz', 'bob@example.com']]
        self.assertEqual(upload(rows, True).status_code, 200)
        self.assertFalse(SinagUser.objects.filter(role='student').exists())
        self.assertEqual(upload(rows + [['=1+1', 'Eve', 'Cruz', 'eve@example.com']]).status_code, 400)
        self.assertFalse(SinagUser.objects.filter(role='student').exists())
        self.assertEqual(upload(rows).status_code, 201)
        self.assertTrue(SinagUser.objects.filter(student_id_number='012345678901').exists())
        self.assertTrue(SinagUser.objects.filter(student_id_number='123123123123').exists())
        self.assertEqual(upload(rows).status_code, 400)


@skipUnless(connection.vendor == 'postgresql', 'Requires PostgreSQL row locks')
@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend', TURNSTILE_ENABLED=False)
class ConcurrentInvitationTests(APITransactionTestCase):
    def test_simultaneous_activation_creates_one_school(self):
        staff = SinagUser.objects.create_superuser(username='platform-race', role='admin')
        region = DIRECTORY['regions'][0]
        details = dict(school_code='301236', region=region['name'], division=region['divisions'][0])
        application = SchoolApplication.objects.create(id='race', school_name='Race School', email='race@example.com', **details)
        token = 'disposable-local-invitation-token'
        AdminInvitation.objects.create(application=application, school_name=application.school_name, email=application.email,
            token_hash=hashlib.sha256(token.encode()).hexdigest(), expires_at=timezone.now() + timedelta(hours=1),
            created_by=staff, approved_details=details)
        def activate(_):
            close_old_connections()
            try:
                client = APIClient()
                return client.post(reverse('admin-invite-accept'), dict(token=token, **details,
                    password='LocalPrivate!96385', confirm_password='LocalPrivate!96385'), format='json').status_code
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as executor:
            statuses = list(executor.map(activate, range(2)))
        self.assertEqual(sorted(statuses), [201, 400])
        self.assertEqual(School.objects.filter(school_code=details['school_code']).count(), 1)
        self.assertEqual(SinagUser.objects.filter(email=application.email).count(), 1)
