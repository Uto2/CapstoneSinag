from datetime import timedelta
from io import BytesIO
from unittest.mock import patch

from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from admin_engine.school_locations import DIRECTORY
from admin_engine.subscriptions import assert_ai_quota_available
from sinag_core.models import (
    BillingInvoice,
    Class,
    CurriculumDocument,
    School,
    SchoolApplication,
    SchoolSubscription,
    SinagUser,
    Skill,
    TelemetryLog,
)


@override_settings(
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
    ADMIN_WEB_URL='https://admin.example.com',
)
class InstitutionalSubscriptionTests(APITestCase):
    def setUp(self):
        self.app_admin = SinagUser.objects.create_superuser(
            username='platform-sub-admin',
            email='platform-sub@example.com',
            password='PlatformStrong!Password99',
            role='admin',
        )
        self.school_a = School.objects.create(
            name='Rizal National High School',
            school_code='301111',
            region='Region IV-A (CALABARZON)',
            division='Rizal',
        )
        self.school_b = School.objects.create(
            name='Cebu Science High School',
            school_code='302222',
            region='Region VII (Central Visayas)',
            division='Cebu City',
        )
        self.admin_a = SinagUser.objects.create_user(
            username='admin-school-a',
            email='admin-a@deped.gov.ph',
            password='SchoolAdmin!Password99',
            role='admin',
            school=self.school_a,
            is_first_login=False,
            account_status=SinagUser.STATUS_ACTIVE,
        )
        self.admin_b = SinagUser.objects.create_user(
            username='admin-school-b',
            email='admin-b@deped.gov.ph',
            password='SchoolAdmin!Password99',
            role='admin',
            school=self.school_b,
            is_first_login=False,
            account_status=SinagUser.STATUS_ACTIVE,
        )
        self.teacher_a = SinagUser.objects.create_user(
            username='teacher-school-a',
            email='teacher-a@deped.gov.ph',
            password='TeacherStrong!Password99',
            role='teacher',
            school=self.school_a,
            teacher_id_number='T-10001',
            is_first_login=False,
            account_status=SinagUser.STATUS_ACTIVE,
        )
        self.skill = Skill.objects.create(
            name='Linear Equations in One Variable',
            deped_code='MAT7-T1-AL-W1',
            grade_level=7,
            term_number=1,
            domain='Algebra',
        )
        CurriculumDocument.objects.create(
            source_filename='g7_algebra.pdf',
            grade_level=7,
            domain='Algebra',
            chunk_index=0,
            content='Linear equations in one variable take the form ax + b = c.',
        )

    def _student_payload(self, idx):
        return {
            'role': 'student',
            'first_name': f'Juan{idx}',
            'last_name': 'DelaCruz',
            'email': f'juan{idx}@student.deped.gov.ph',
            'lrn': f'10990000000{idx}',
        }

    def test_onboarding_invitation_wizard_creates_subscription_and_emails_official_receipt(self):
        region_entry = DIRECTORY['regions'][0]
        region_name = region_entry['name']
        division_name = region_entry['divisions'][0]
        app = SchoolApplication.objects.create(
            school_name='Makati Pilot High School',
            school_code='305555',
            region=region_name,
            division=division_name,
            contact_name='Dr. Elena Cruz',
            contact_role='Principal',
            email='principal@makatipilot.edu.ph',
            status='pending_review',
        )
        self.client.force_authenticate(self.app_admin)
        invite_res = self.client.post(
            reverse('admin-invite'),
            {
                'school_name': app.school_name,
                'email': app.email,
                'email_confirmed': True,
                'application_id': str(app.pk),
            },
            format='json',
        )
        self.assertEqual(invite_res.status_code, 201, invite_res.data)
        token = mail.outbox[-1].body.split('#token=')[1].split()[0]

        self.client.force_authenticate(None)
        preview = self.client.post(
            reverse('admin-invite-accept'),
            {'token': token, 'preview': True},
            format='json',
        )
        self.assertEqual(preview.status_code, 200)
        self.assertEqual(len(preview.data['plans']), 3)
        self.assertEqual(len(preview.data['payment_methods']), 5)
        self.assertNotIn('pilot_waiver', [m['id'] for m in preview.data['payment_methods']])
        self.assertEqual(preview.data['contact_name'], 'Dr. Elena Cruz')

        mail.outbox.clear()
        accept_res = self.client.post(
            reverse('admin-invite-accept'),
            {
                'token': token,
                'school_code': '305555',
                'region': region_name,
                'division': division_name,
                'password': 'StrongSchool!Password2026',
                'confirm_password': 'StrongSchool!Password2026',
                'plan_tier': 'standard',
                'billing_contact_name': 'Dr. Elena Cruz',
                'billing_email': 'finance@makatipilot.edu.ph',
                'billing_address': f'{division_name}, {region_name}',
                'billing_tin': '123-456-789-000',
                'payment_method': 'deped_po',
                'payment_reference': 'MOOE-2026-009',
            },
            format='json',
        )
        self.assertEqual(accept_res.status_code, 201)
        self.assertEqual(accept_res.data['subscription']['plan_tier'], 'standard')
        self.assertEqual(accept_res.data['subscription']['max_students'], 600)
        self.assertEqual(accept_res.data['subscription']['max_classes'], 40)
        self.assertEqual(accept_res.data['subscription']['monthly_ai_limit'], 1000)
        self.assertEqual(accept_res.data['invoice']['total_php'], '0.00')
        self.assertTrue(accept_res.data['invoice']['receipt_number'].startswith('OR-SINAG-'))
        self.assertTrue(accept_res.data['invoice']['invoice_number'].startswith('SINAG-INV-'))
        self.assertTrue(accept_res.data['receipt_email_sent'])

        app.refresh_from_db()
        self.assertEqual(app.status, 'onboarded')
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['finance@makatipilot.edu.ph'])
        self.assertIn(accept_res.data['invoice']['receipt_number'], mail.outbox[0].subject)
        self.assertIn('Tier 2', mail.outbox[0].body)

    def test_student_seat_cap_enforced_across_create_bulk_archive_restore_and_upgrade(self):
        # App Admin lowers School A cap to 2 students to test real enforcement
        self.client.force_authenticate(self.app_admin)
        override = self.client.patch(
            reverse('admin-billing-school-manage', kwargs={'school_id': self.school_a.pk}),
            {'plan_tier': 'starter', 'max_students': 2, 'monthly_ai_limit': 50, 'max_classes': 5},
            format='json',
        )
        self.assertEqual(override.status_code, 200)
        self.assertEqual(override.data['subscription']['max_students'], 2)

        self.client.force_authenticate(self.admin_a)
        create_url = reverse('admin-create-user')
        self.assertEqual(self.client.post(create_url, self._student_payload(1), format='json').status_code, 201)
        self.assertEqual(self.client.post(create_url, self._student_payload(2), format='json').status_code, 201)

        # 3rd student must be blocked with 403 student_seat_limit_reached
        blocked = self.client.post(create_url, self._student_payload(3), format='json')
        self.assertEqual(blocked.status_code, 403)
        self.assertEqual(blocked.data['code'], 'student_seat_limit_reached')

        # Teachers remain unlimited and still succeed even when student seats are full
        teacher_res = self.client.post(
            create_url,
            {
                'role': 'teacher',
                'first_name': 'Ana',
                'last_name': 'Reyes',
                'email': 'ana.reyes@deped.gov.ph',
            },
            format='json',
        )
        self.assertEqual(teacher_res.status_code, 201)

        # Bulk CSV upload of 1 student is also blocked when seats are full
        csv_bytes = (
            'lrn,first_name,last_name,email\n'
            '109900000009,Maria,Clara,maria.clara@student.deped.gov.ph\n'
        ).encode('utf-8')
        upload = SimpleUploadedFile('roster.csv', csv_bytes, content_type='text/csv')
        bulk_blocked = self.client.post(reverse('admin-bulk-create-user'), {'file': upload}, format='multipart')
        self.assertEqual(bulk_blocked.status_code, 403)
        self.assertEqual(bulk_blocked.data['code'], 'student_seat_limit_reached')

        # Archiving student #2 frees a seat so student #3 can be created
        student_2 = SinagUser.objects.get(email='juan2@student.deped.gov.ph')
        arch = self.client.patch(
            reverse('admin-user-status', kwargs={'user_id': student_2.pk}),
            {'status': SinagUser.STATUS_ARCHIVED},
            format='json',
        )
        self.assertEqual(arch.status_code, 200)
        self.assertEqual(self.client.post(create_url, self._student_payload(3), format='json').status_code, 201)

        # Restoring student #2 back to active/pending is blocked now that 2/2 seats are occupied
        restore_blocked = self.client.patch(
            reverse('admin-user-status', kwargs={'user_id': student_2.pk}),
            {'status': SinagUser.STATUS_ACTIVE},
            format='json',
        )
        self.assertEqual(restore_blocked.status_code, 403)
        self.assertEqual(restore_blocked.data['code'], 'student_seat_limit_reached')

        put_restore_blocked = self.client.put(
            reverse('admin-user-detail-update', kwargs={'user_id': student_2.pk}),
            {'account_status': SinagUser.STATUS_ACTIVE},
            format='json',
        )
        self.assertEqual(put_restore_blocked.status_code, 403)
        self.assertEqual(put_restore_blocked.data['code'], 'student_seat_limit_reached')

        # School Admin upgrades to Tier 2 Standard (600 seats) -> immediately unlocks restore + new creation
        upgrade = self.client.post(
            reverse('admin-billing-checkout'),
            {
                'plan_tier': 'standard',
                'billing_contact_name': 'Rizal NHS Finance',
                'billing_email': 'finance@rizalnhs.edu.ph',
                'payment_method': 'simulated_gcash',
            },
            format='json',
        )
        self.assertEqual(upgrade.status_code, 201)
        self.assertEqual(upgrade.data['subscription']['max_students'], 600)
        self.assertEqual(upgrade.data['invoice']['total_php'], '0.00')

        restore_ok = self.client.patch(
            reverse('admin-user-status', kwargs={'user_id': student_2.pk}),
            {'status': SinagUser.STATUS_ACTIVE},
            format='json',
        )
        self.assertEqual(restore_ok.status_code, 200)
        self.assertEqual(self.client.post(create_url, self._student_payload(4), format='json').status_code, 201)

    def test_class_cap_enforced_and_unlocked_by_division_tier(self):
        self.client.force_authenticate(self.app_admin)
        self.client.patch(
            reverse('admin-billing-school-manage', kwargs={'school_id': self.school_a.pk}),
            {'plan_tier': 'starter', 'max_classes': 1},
            format='json',
        )

        self.client.force_authenticate(self.teacher_a)
        res1 = self.client.post('/api/v1/classes/', {'name': 'Grade 7 - Rizal', 'grade_level': 7}, format='json')
        self.assertEqual(res1.status_code, 201)

        res2 = self.client.post('/api/v1/classes/', {'name': 'Grade 7 - Bonifacio', 'grade_level': 7}, format='json')
        self.assertEqual(res2.status_code, 403)
        self.assertEqual(res2.data['code'], 'class_limit_reached')

        # Upgrade to Tier 3 (unlimited classes)
        self.client.force_authenticate(self.admin_a)
        up = self.client.post(
            reverse('admin-billing-checkout'),
            {'plan_tier': 'division', 'payment_method': 'pilot_waiver'},
            format='json',
        )
        self.assertEqual(up.status_code, 201)
        self.assertIsNone(up.data['subscription']['max_classes'])

        self.client.force_authenticate(self.teacher_a)
        res3 = self.client.post('/api/v1/classes/', {'name': 'Grade 7 - Bonifacio', 'grade_level': 7}, format='json')
        self.assertEqual(res3.status_code, 201)

    def test_monthly_ai_quota_enforced_before_provider_call_and_unlocked_on_upgrade(self):
        self.client.force_authenticate(self.app_admin)
        self.client.patch(
            reverse('admin-billing-school-manage', kwargs={'school_id': self.school_a.pk}),
            {'plan_tier': 'starter', 'monthly_ai_limit': 1},
            format='json',
        )
        classroom = Class.objects.create(
            name='Grade 7 - Mabini',
            grade_level=7,
            teacher=self.teacher_a,
            invite_code='MAB701',
        )
        TelemetryLog.objects.create(
            school=self.school_a,
            endpoint_name='generate_quiz_item',
            latency_ms=420,
            token_count=300,
            is_success=True,
        )

        # Authenticate via real JWT Bearer token to verify JWT -> TelemetryContext attribution!
        tok = self.client.post(
            reverse('token_obtain_pair'),
            {'username': 'teacher-school-a', 'password': 'TeacherStrong!Password99'},
            format='json',
        )
        self.assertEqual(tok.status_code, 200)
        self.client.force_authenticate(None)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tok.data['access']}")

        with patch('rag_engine.utils._azure_openai_generate') as mock_azure, patch(
            'rag_engine.utils._openrouter_generate'
        ) as mock_or, patch('rag_engine.utils.client') as mock_gemini:
            rag_res = self.client.post(
                '/api/v1/rag/generate-quiz/',
                {'skill_id': str(self.skill.pk), 'class_id': str(classroom.pk), 'question_count': 1},
                format='json',
            )
            self.assertEqual(rag_res.status_code, 403)
            self.assertEqual(rag_res.data['code'], 'ai_quota_limit_reached')
            mock_azure.assert_not_called()
            mock_or.assert_not_called()
            mock_gemini.assert_not_called()

            bank_res = self.client.post(
                '/api/v1/teacher/question-bank/generate/',
                {'class_id': str(classroom.pk), 'skill_id': str(self.skill.pk), 'count': 5},
                format='json',
            )
            self.assertEqual(bank_res.status_code, 403)
            self.assertEqual(bank_res.data['code'], 'ai_quota_limit_reached')

        # Upgrade to Standard (1000 AI/month) -> quota check passes cleanly
        self.client.credentials()
        self.client.force_authenticate(self.admin_a)
        up = self.client.post(
            reverse('admin-billing-checkout'),
            {'plan_tier': 'standard', 'payment_method': 'bank_transfer'},
            format='json',
        )
        self.assertEqual(up.status_code, 201)
        assert_ai_quota_available(self.school_a.pk)

    def test_expired_subscription_enforces_readonly_mode_and_renewal_restores_access(self):
        now = timezone.now()
        SchoolSubscription.objects.create(
            school=self.school_a,
            plan_tier=SchoolSubscription.TIER_STARTER,
            status=SchoolSubscription.STATUS_ACTIVE,
            max_students=150,
            monthly_ai_limit=150,
            max_classes=10,
            started_at=now - timedelta(days=405),
            valid_until=now - timedelta(days=40),
            grace_days=30,
        )

        self.client.force_authenticate(self.admin_a)
        overview = self.client.get(reverse('admin-billing-overview'))
        self.assertEqual(overview.status_code, 200)
        self.assertEqual(overview.data['subscription']['status'], 'expired')
        self.assertFalse(overview.data['subscription']['is_writable'])

        # Existing read endpoints stay accessible (no student data lost)
        self.assertEqual(self.client.get(reverse('admin-users-list')).status_code, 200)

        # Write endpoints blocked with subscription_expired
        blocked = self.client.post(reverse('admin-create-user'), self._student_payload(1), format='json')
        self.assertEqual(blocked.status_code, 403)
        self.assertEqual(blocked.data['code'], 'subscription_expired')

        # Renew restores write access and issues renewal invoice
        renew = self.client.post(
            reverse('admin-billing-checkout'),
            {'plan_tier': 'starter', 'payment_method': 'pilot_waiver'},
            format='json',
        )
        self.assertEqual(renew.status_code, 201)
        self.assertEqual(renew.data['subscription']['status'], 'active')
        self.assertEqual(renew.data['invoice']['transaction_type'], BillingInvoice.TX_RENEWAL)

        ok = self.client.post(reverse('admin-create-user'), self._student_payload(1), format='json')
        self.assertEqual(ok.status_code, 201)

    def test_downgrade_guard_and_tenant_isolation(self):
        # Upgrade School A to Standard and add 2 students + 2 classes
        self.client.force_authenticate(self.admin_a)
        self.client.post(
            reverse('admin-billing-checkout'),
            {'plan_tier': 'standard', 'billing_email': 'billing-a@deped.gov.ph'},
            format='json',
        )
        # Create 11 classes on School A so downgrading to Starter (max 10) is rejected
        for i in range(11):
            Class.objects.create(
                name=f'Section {i}',
                grade_level=7,
                teacher=self.teacher_a,
                invite_code=f'SEC{i:03d}',
            )
        bad_downgrade = self.client.post(
            reverse('admin-billing-checkout'),
            {'plan_tier': 'starter'},
            format='json',
        )
        self.assertEqual(bad_downgrade.status_code, 400)

        # School B creates an invoice; School A cannot resend it or access platform override
        self.client.force_authenticate(self.admin_b)
        b_checkout = self.client.post(
            reverse('admin-billing-checkout'),
            {'plan_tier': 'standard', 'billing_email': 'billing-b@deped.gov.ph'},
            format='json',
        )
        b_invoice_id = b_checkout.data['invoice']['id']

        self.client.force_authenticate(self.admin_a)
        cross_tenant = self.client.post(
            reverse('admin-billing-invoice-resend', kwargs={'invoice_id': b_invoice_id}),
            format='json',
        )
        self.assertEqual(cross_tenant.status_code, 404)

        no_override = self.client.patch(
            reverse('admin-billing-school-manage', kwargs={'school_id': self.school_a.pk}),
            {'max_students': 9999},
            format='json',
        )
        self.assertEqual(no_override.status_code, 403)

        # Superuser directory includes subscription summary
        self.client.force_authenticate(self.app_admin)
        schools_res = self.client.get(reverse('admin-schools-list'))
        self.assertEqual(schools_res.status_code, 200)
        row_a = next(row for row in schools_res.data if row['id'] == str(self.school_a.pk))
        self.assertEqual(row_a['subscription']['plan_tier'], 'standard')
        self.assertEqual(row_a['subscription']['max_students'], 600)

    def test_bulk_teacher_csv_import_unlimited_and_sends_welcome_emails(self):
        # Fill School A's student cap to 1/1 so students are blocked while teachers remain unlimited
        self.client.force_authenticate(self.app_admin)
        self.client.patch(
            reverse('admin-billing-school-manage', kwargs={'school_id': self.school_a.pk}),
            {'plan_tier': 'starter', 'max_students': 1},
            format='json',
        )
        self.client.force_authenticate(self.admin_a)
        self.assertEqual(self.client.post(reverse('admin-create-user'), self._student_payload(1), format='json').status_code, 201)

        # Download teacher Excel template
        tpl_res = self.client.get(reverse('admin-bulk-create-user') + '?role=teacher')
        self.assertEqual(tpl_res.status_code, 200)
        self.assertIn('sinag_teacher_template.xlsx', tpl_res['Content-Disposition'])

        csv_bytes = (
            'first_name,last_name,email\n'
            'Elena,Reyes,bulk.teacher1@deped.gov.ph\n'
            'Marco,Santos,bulk.teacher2@deped.gov.ph\n'
        ).encode('utf-8')
        preview_file = SimpleUploadedFile('teachers.csv', csv_bytes, content_type='text/csv')
        prev = self.client.post(
            reverse('admin-bulk-create-user'),
            {'file': preview_file, 'role': 'teacher', 'preview': 'true'},
            format='multipart',
        )
        self.assertEqual(prev.status_code, 200)
        self.assertEqual(prev.data['count'], 2)
        self.assertEqual(prev.data['role'], 'teacher')

        mail.outbox.clear()
        commit_file = SimpleUploadedFile('teachers.csv', csv_bytes, content_type='text/csv')
        res = self.client.post(
            reverse('admin-bulk-create-user'),
            {'file': commit_file, 'role': 'teacher', 'preview': 'false'},
            format='multipart',
        )
        self.assertEqual(res.status_code, 201)
        self.assertEqual(len(res.data['created_users']), 2)
        for row in res.data['created_users']:
            self.assertTrue(row['teacher_id_number'])
            self.assertTrue(row['credentials_delivered'])
            self.assertNotIn('temporary_password', row)
        self.assertEqual(len(mail.outbox), 2)

