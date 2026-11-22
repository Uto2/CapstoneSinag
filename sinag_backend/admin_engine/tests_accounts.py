import re
from datetime import timedelta
from unittest.mock import patch
from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import School, SinagUser, AdminInvitation


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class ProvisioningTests(APITestCase):
    def setUp(self):
        self.school = School.objects.create(name='School', school_code='ABC', region='VII')
        self.admin = SinagUser.objects.create_user(username='admin', role='admin', school=self.school, is_first_login=False)
        self.client.force_authenticate(self.admin)
        self.student = dict(role='student', lrn='012345678795', first_name='Ana', last_name='Dela Cruz', email='ana@example.com')

    def test_student_credentials_and_no_email(self):
        with patch('admin_engine.views.email_credentials') as send:
            response = self.client.post(reverse('admin-create-user'), self.student)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['username'], 'LRN-012345678795')
        self.assertEqual(response.data['temporary_password'], 'sinag@8795')
        send.assert_not_called()
        user = SinagUser.objects.get(username=response.data['username'])
        self.assertTrue(user.check_password('sinag@8795'))
        self.assertTrue(user.is_first_login)
        self.assertEqual(user.school, self.school)
        self.assertEqual(user.account_created_by, self.admin)
        self.assertEqual(self.client.post(reverse('admin-create-user'), self.student).status_code, 400)

    def test_required_fields_and_permissions(self):
        for changes in ({'email': ''}, {'email': 'invalid'}, {'lrn': '5454545'}, {'lrn': '12345678901x'}):
            self.assertEqual(self.client.post(reverse('admin-create-user'), self.student | changes).status_code, 400)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post(reverse('admin-create-user'), self.student).status_code, 401)
        teacher = SinagUser.objects.create_user(username='teacher', role='teacher', school=self.school)
        self.client.force_authenticate(teacher)
        self.assertEqual(self.client.post(reverse('admin-create-user'), self.student).status_code, 403)

    def test_pending_teacher_identifier_password_and_activation(self):
        teacher = SinagUser.objects.create_user(
            username='edu-012345', teacher_id_number='012345', role='teacher',
            school=self.school, email='teacher@example.com', password='Temporary!4812',
            is_first_login=True, account_status=SinagUser.STATUS_PENDING,
        )
        self.client.force_authenticate(None)
        for identifier in ('012345', 'EDU-012345', 'teacher@example.com'):
            response = self.client.post(reverse('token_obtain_pair'), {
                'username': identifier, 'password': 'Temporary!4812',
            })
            self.assertEqual(response.status_code, 200, response.data)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + response.data['access'])
        rejected = self.client.post('/api/v1/auth/change-password/', {'new_password': '123'})
        self.assertEqual(rejected.status_code, 400)
        self.assertTrue(rejected.data['new_password'])
        teacher.refresh_from_db()
        self.assertTrue(teacher.is_first_login)
        self.assertEqual(self.client.post('/api/v1/auth/change-password/', {
            'new_password': 'PrivateTeacher!9812', 'confirm_password': 'PrivateTeacher!9812',
        }).status_code, 200)
        self.client.credentials()
        for password, expected in [('Temporary!4812', 401), ('PrivateTeacher!9812', 200)]:
            response = self.client.post(reverse('token_obtain_pair'), {'username': '012345', 'password': password})
            self.assertEqual(response.status_code, expected)

    def upload(self, content, preview=False):
        return self.client.post(reverse('admin-bulk-create-user'), {
            'file': SimpleUploadedFile('students.csv', content.encode('utf-8-sig'), content_type='text/csv'),
            'preview': str(preview).lower(),
        }, format='multipart')

    def test_preview_then_atomic_import_with_unicode(self):
        content = 'lrn,first_name,last_name,email\n012345678795,Ana,"Pe?a, Jr.",ana@example.com\n'
        preview = self.upload(content, True)
        self.assertEqual(preview.status_code, 200)
        self.assertFalse(SinagUser.objects.filter(role='student').exists())
        result = self.upload(content)
        self.assertEqual(result.status_code, 201)
        self.assertEqual(result.data['created_users'][0]['temporary_password'], 'sinag@8795')
        self.assertEqual(SinagUser.objects.get(role='student').last_name, 'Pe?a, Jr.')
        self.assertEqual(self.upload(content).status_code, 400)
        self.assertEqual(SinagUser.objects.filter(role='student').count(), 1)

    def test_invalid_row_rolls_back_whole_file(self):
        response = self.upload('lrn,first_name,last_name,email\n012345678795,Ana,Reyes,ana@example.com\n123,Bob,Reyes,bob@example.com\n')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['errors'][0]['row'], 3)
        self.assertFalse(SinagUser.objects.filter(role='student').exists())
        self.assertEqual(self.upload('bad,headers\n').status_code, 400)
        duplicate = 'lrn,first_name,last_name,email\n012345678795,Ana,Reyes,ana@example.com\n012345678795,Bob,Reyes,bob@example.com\n'
        self.assertEqual(self.upload(duplicate).status_code, 400)

    def test_first_login_access_and_password_change(self):
        self.client.post(reverse('admin-create-user'), self.student)
        self.client.force_authenticate(None)
        login = self.client.post(reverse('token_obtain_pair'), {'username': 'lrn-012345678795', 'password': 'sinag@8795'})
        self.assertEqual(login.status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + login.data['access'])
        self.assertEqual(self.client.get(reverse('classes-list')).status_code, 403)
        self.assertEqual(self.client.post('/api/v1/auth/change-password/', {'new_password': 'sinag@8795'}).status_code, 400)
        self.assertEqual(self.client.post('/api/v1/auth/change-password/', {'new_password': 'PrivateStudent!3288', 'confirm_password': 'PrivateStudent!3288'}).status_code, 200)
        self.assertEqual(self.client.get(reverse('classes-list')).status_code, 200)


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend', ADMIN_WEB_URL='https://admin.example.com', TURNSTILE_ENABLED=False)
class InvitationTests(APITestCase):
    def setUp(self):
        self.staff = SinagUser.objects.create_superuser(username='staff', password='StaffPass!123', role='admin')
        self.payload = dict(school_name='New School', email='official@example.com', email_confirmed=True)

    def invite(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(reverse('admin-invite'), self.payload, format='json')
        self.assertEqual(response.status_code, 201)
        return mail.outbox[-1].body.split('#token=')[1].split()[0]

    def test_invitation_has_html_and_plain_text_and_escapes_school(self):
        self.payload['school_name'] = '<School & Learning>'
        token = self.invite()
        message = mail.outbox[-1]
        self.assertIn('School Admin', message.subject)
        self.assertIn('#token=' + token, message.body)
        self.assertIn('48 hours', message.body)
        self.assertEqual(message.alternatives[0].mimetype, 'text/html')
        html = message.alternatives[0].content
        self.assertIn('Create Admin Account', html)
        self.assertIn('https://admin.example.com/accept-invitation#token=' + token, html)
        self.assertIn('&lt;School &amp; Learning&gt;', html)
        self.assertNotIn('<School & Learning>', html)
        self.assertIn('School Administrator', html)
        self.assertIn('48 hours', html)
        self.assertNotIn('canva-cdn.email', html)
        self.assertNotIn('min-width:600px', html)
        self.assertNotIn('Privacy Policy', html)
        preheader = html.split('</div>')[0]
        self.assertNotIn(token, preheader)

    def test_single_use_invite_fixed_identity_and_login(self):
        token = self.invite()
        self.assertNotEqual(AdminInvitation.objects.get().token_hash, token)
        self.assertFalse(School.objects.exists())
        self.client.force_authenticate(None)
        url = reverse('admin-invite-accept')
        self.assertEqual(self.client.post(url, {'token': token, 'preview': True}, format='json').data['email'], 'official@example.com')
        details = dict(token=token, school_code='301234', region='VII', division='Local test division', password='ChosenAdmin!3851', confirm_password='ChosenAdmin!3851', email='attacker@example.com', is_superuser=True)
        response = self.client.post(url, details, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)
        renewed = self.client.post(reverse('token_refresh'), {'refresh': response.data['refresh']}, format='json')
        self.assertIn('access', renewed.data)
        self.assertNotIn('refresh', renewed.data)
        user = SinagUser.objects.get(email='official@example.com')
        self.assertFalse(user.is_superuser)
        self.assertFalse(user.is_first_login)
        self.assertEqual(user.school.school_code, '301234')
        self.assertEqual(self.client.post(url, details, format='json').status_code, 400)
        self.assertEqual(self.client.post(reverse('token_obtain_pair'), {'username': user.email, 'password': details['password']}).status_code, 200)

    def test_expiry_replacement_and_validation(self):
        old = self.invite(); token = self.invite()
        self.client.force_authenticate(None)
        url = reverse('admin-invite-accept')
        self.assertEqual(self.client.post(url, {'token': old}).status_code, 400)
        self.assertEqual(self.client.post(url, {'token': token, 'school_code': 'NEW', 'region': 'VII', 'password': 'x', 'confirm_password': 'y'}).status_code, 400)
        self.assertFalse(AdminInvitation.objects.filter(used_at__isnull=False).exists())
        AdminInvitation.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.client.post(url, {'token': token}).status_code, 400)

    def test_only_onboarding_staff_and_failed_delivery_rolls_back(self):
        user = SinagUser.objects.create_user(username='schooladmin', role='admin')
        self.client.force_authenticate(user)
        self.assertEqual(self.client.post(reverse('admin-invite'), self.payload, format='json').status_code, 403)
        self.client.force_authenticate(self.staff)
        with patch('admin_engine.onboarding.EmailMultiAlternatives.send', side_effect=RuntimeError('offline')):
            self.assertEqual(self.client.post(reverse('admin-invite'), self.payload, format='json').status_code, 502)
        self.assertFalse(AdminInvitation.objects.exists())
        self.assertFalse(School.objects.exists())

    def test_app_admin_can_list_and_revoke_invitations_and_list_schools(self):
        token = self.invite()
        self.client.force_authenticate(self.staff)
        listed = self.client.get(reverse('admin-invite'))
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(len(listed.data), 1)
        self.assertEqual(listed.data[0]['status'], 'pending')
        inv_id = listed.data[0]['id']
        revoked = self.client.delete(reverse('admin-invite') + f'?id={inv_id}')
        self.assertEqual(revoked.status_code, 200)
        self.assertEqual(self.client.get(reverse('admin-invite')).data[0]['status'], 'expired')
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post(reverse('admin-invite-accept'), {'token': token}).status_code, 400)
        School.objects.create(name='Alpha High', school_code='ALP', region='VII')
        self.client.force_authenticate(self.staff)
        schools = self.client.get('/api/v1/admin/schools/')
        self.assertEqual(schools.status_code, 200)
        self.assertEqual(schools.data[0]['school_code'], 'ALP')


@override_settings(TURNSTILE_ENABLED=False)
class SeparateAdminLoginTests(APITestCase):
    def setUp(self):
        self.password = 'PortalPassword!8239'
        self.app_admin = SinagUser.objects.create_superuser(username='appadmin', email='app@example.com', password=self.password)
        self.school_admin = SinagUser.objects.create_user(username='schooladmin', email='school@example.com', password=self.password, role='admin', is_first_login=False)
        self.student = SinagUser.objects.create_user(username='student', password=self.password, role='student')

    def login(self, endpoint, username):
        return self.client.post(reverse(endpoint), {'username': username, 'password': self.password})

    def test_each_portal_accepts_only_its_account_type(self):
        self.assertEqual(self.login('app-admin-login', self.app_admin.email).status_code, 200)
        self.assertEqual(self.login('school-admin-login', self.school_admin.email).status_code, 200)
        for endpoint, username in [('app-admin-login', self.school_admin.username), ('school-admin-login', self.app_admin.username), ('app-admin-login', self.student.username), ('school-admin-login', self.student.username)]:
            response = self.login(endpoint, username)
            self.assertEqual(response.status_code, 401)
            self.assertNotIn('access', response.data)

    def test_one_admin_login_routes_by_claims_and_rejects_students(self):
        for user in [self.app_admin, self.school_admin]:
            response = self.login('unified-admin-login', user.email)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(bool(response.data['access']), True)
        response = self.login('unified-admin-login', self.student.username)
        self.assertEqual(response.status_code, 401)
        self.assertNotIn('access', response.data)

    def test_inactive_app_admin_cannot_login(self):
        self.app_admin.is_active = False
        self.app_admin.save()
        self.assertEqual(self.login('app-admin-login', self.app_admin.username).status_code, 401)

    def test_school_session_cannot_send_invitations(self):
        login = self.login('school-admin-login', self.school_admin.username)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + login.data['access'])
        self.assertEqual(self.client.post(reverse('admin-invite'), {}).status_code, 403)


class MissingEmailConfigurationTests(APITestCase):
    @override_settings(EMAIL_BACKEND='django.core.mail.backends.smtp.EmailBackend', EMAIL_HOST_USER='', EMAIL_HOST_PASSWORD='')
    def test_missing_sender_configuration_does_not_create_invitation(self):
        admin = SinagUser.objects.create_superuser(username='mailconfigadmin', password='Admin!83256')
        self.client.force_authenticate(admin)
        response = self.client.post(reverse('admin-invite'), {
            'school_name': 'School', 'school_code': 'MAIL', 'region': 'VII',
            'email': 'school@example.com', 'email_confirmed': True,
        }, format='json')
        self.assertEqual(response.status_code, 503)
        self.assertIn('EMAIL_HOST_USER', response.data['error'])
        self.assertFalse(AdminInvitation.objects.exists())
        self.assertFalse(School.objects.exists())


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend', ADMIN_WEB_URL='https://admin.example.com')
class UnifiedEmailFlowsTests(APITestCase):
    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.school = School.objects.create(
            name='Rizal National Science & Mathematics High School <Region VII>',
            school_code='RNS',
            region='VII',
        )
        self.admin = SinagUser.objects.create_user(
            username='schooladmin-rns',
            email='admin@rns.example.com',
            role='admin',
            school=self.school,
            is_first_login=False,
        )

    def test_teacher_welcome_email_html_plain_text_and_credential_hygiene(self):
        self.client.force_authenticate(self.admin)
        payload = {
            'role': 'teacher',
            'first_name': 'Maria',
            'last_name': 'Santos',
            'email': 'maria.santos@example.com',
        }
        response = self.client.post(reverse('admin-create-user'), payload, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.data['credentials_delivered'])
        self.assertNotIn('temporary_password', response.data)
        self.assertEqual(len(mail.outbox), 1)

        message = mail.outbox[-1]
        self.assertEqual(message.to, ['maria.santos@example.com'])
        self.assertEqual(message.alternatives[0].mimetype, 'text/html')
        html = message.alternatives[0].content

        username = response.data['username']
        self.assertTrue(username.startswith('edu-'))
        temp_password = message.body.split('Temporary password: ')[1].splitlines()[0].strip()
        teacher = SinagUser.objects.get(username=username)
        self.assertTrue(teacher.check_password(temp_password))
        self.assertTrue(teacher.is_first_login)

        self.client.force_authenticate(None)
        login = self.client.post(reverse('token_obtain_pair'), {
            'username': username, 'password': temp_password,
        })
        self.assertEqual(login.status_code, 200, login.data)

        self.client.force_authenticate(self.admin)

        # Credentials must never leak into subject or preheader preview text
        self.assertNotIn(username, message.subject)
        self.assertNotIn(temp_password, message.subject)
        preheader = html.split('</div>')[0]
        self.assertNotIn(username, preheader)
        self.assertNotIn(temp_password, preheader)

        # Body and HTML must show identifier, temporary password, escaped school name, and first-login instructions
        self.assertIn(username, message.body)
        self.assertIn(username, html)
        self.assertIn(temp_password, html)
        self.assertIn('First-Login Flow', html)
        self.assertIn('create a new private password', html)
        self.assertIn('Rizal National Science &amp; Mathematics High School &lt;Region VII&gt;', html)
        self.assertNotIn('min-width:600px', html)
        self.assertIn('SINAG sun-and-book logo', html)
        self.assertIn('cid:sinag-yellow-book-logo', html)
        self.assertEqual(len(message.attachments), 1)

        # SMTP failure rolls back teacher account creation cleanly
        with patch('admin_engine.views.EmailMultiAlternatives.send', side_effect=RuntimeError('smtp down')):
            failed = self.client.post(reverse('admin-create-user'), {
                'role': 'teacher',
                'first_name': 'Juan',
                'last_name': 'Luna',
                'email': 'juan.luna@example.com',
            }, format='json')
        self.assertEqual(failed.status_code, 502)
        self.assertFalse(SinagUser.objects.filter(email='juan.luna@example.com').exists())

    def test_password_reset_email_single_copyable_code_expiry_and_single_use(self):
        teacher = SinagUser.objects.create_user(
            username='edu-112233',
            email='reset.teacher@example.com',
            first_name='Carlo',
            last_name='Mendoza',
            role='teacher',
            school=self.school,
            is_first_login=False,
        )
        teacher.set_password('OldTeacherPass!123')
        teacher.save()

        reset_res = self.client.post('/api/v1/auth/request-password-reset/', {
            'email': 'reset.teacher@example.com',
            'role': 'mobile',
        }, format='json')
        self.assertEqual(reset_res.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)

        message = mail.outbox[-1]
        self.assertEqual(message.alternatives[0].mimetype, 'text/html')
        html = message.alternatives[0].content

        # Extract the 6-digit OTP from plain text body
        match = re.search(r'\b(\d{6})\b', message.body)
        self.assertIsNotNone(match)
        otp_code = match.group(1)

        # OTP must not appear in subject or preheader
        self.assertNotIn(otp_code, message.subject)
        preheader = html.split('</div>')[0]
        self.assertNotIn(otp_code, preheader)

        # HTML must render the 6-digit OTP as one contiguous copyable string (not split across 6 <td> cells)
        self.assertIn(f'>{otp_code}</div>', html)
        self.assertNotIn('width="16%"', html)
        self.assertIn('15 minutes', message.body)
        self.assertIn('15 minutes', html)
        self.assertIn('SINAG Password Reset screen', message.body)
        self.assertIn('SINAG Password Reset screen', html)
        self.assertIn('cid:sinag-yellow-book-logo', html)
        self.assertEqual(len(message.attachments), 1)

        # Single-use confirmation flow
        confirm_res = self.client.post('/api/v1/auth/confirm-password-reset/', {
            'email': 'reset.teacher@example.com',
            'role': 'mobile',
            'otp': otp_code,
            'new_password': 'NewTeacherPass!456',
        }, format='json')
        self.assertEqual(confirm_res.status_code, 200)
        teacher.refresh_from_db()
        self.assertTrue(teacher.check_password('NewTeacherPass!456'))

        # Re-using the same OTP must fail
        reuse_res = self.client.post('/api/v1/auth/confirm-password-reset/', {
            'email': 'reset.teacher@example.com',
            'role': 'mobile',
            'otp': otp_code,
            'new_password': 'AnotherTeacherPass!789',
        }, format='json')
        self.assertEqual(reuse_res.status_code, 400)

        # Expired OTP must fail
        from sinag_core.models import PasswordResetOTP
        self.client.post('/api/v1/auth/request-password-reset/', {
            'email': 'reset.teacher@example.com',
            'role': 'mobile',
        }, format='json')
        expired_otp = re.search(r'\b(\d{6})\b', mail.outbox[-1].body).group(1)
        PasswordResetOTP.objects.filter(user=teacher, is_used=False).update(
            expires_at=timezone.now() - timedelta(minutes=1)
        )
        expired_res = self.client.post('/api/v1/auth/confirm-password-reset/', {
            'email': 'reset.teacher@example.com',
            'role': 'mobile',
            'otp': expired_otp,
            'new_password': 'ExpiredAttemptPass!789',
        }, format='json')
        self.assertEqual(expired_res.status_code, 400)

        # SMTP failure on password reset returns 500 cleanly
        with patch('django.core.mail.EmailMultiAlternatives.send', side_effect=RuntimeError('smtp error')):
            smtp_fail_res = self.client.post('/api/v1/auth/request-password-reset/', {
                'email': 'reset.teacher@example.com',
                'role': 'mobile',
            }, format='json')
        self.assertEqual(smtp_fail_res.status_code, 500)

    def test_admin_password_reset_supports_school_admin_and_app_admin_superuser(self):
        app_admin = SinagUser.objects.create_superuser(
            username='unified-app-admin',
            email='appadmin.reset@example.com',
            password='InitialAppPass!123',
        )
        student = SinagUser.objects.create_user(
            username='lrn-999999999999',
            email='student.reset@example.com',
            role='student',
            school=self.school,
            password='InitialStudentPass!123',
        )

        # Student cannot request a reset through the admin portal role
        rejected = self.client.post('/api/v1/auth/request-password-reset/', {
            'email': student.email,
            'role': 'admin',
        }, format='json')
        self.assertEqual(rejected.status_code, 400)

        # Both School Admin and App Admin superuser can reset via role='admin'
        for target, new_pw in [
            (self.admin, 'SolarMathVault!456'),
            (app_admin, 'RadiantPortalKey!789'),
        ]:
            req = self.client.post('/api/v1/auth/request-password-reset/', {
                'email': target.email,
                'role': 'admin',
            }, format='json')
            self.assertEqual(req.status_code, 200, req.data)
            otp_code = re.search(r'\b(\d{6})\b', mail.outbox[-1].body).group(1)
            verify = self.client.post('/api/v1/auth/verify-password-reset-code/', {
                'email': target.email,
                'role': 'admin',
                'otp': otp_code,
            }, format='json')
            self.assertEqual(verify.status_code, 200, verify.data)
            confirm = self.client.post('/api/v1/auth/confirm-password-reset/', {
                'email': target.email,
                'role': 'admin',
                'otp': otp_code,
                'new_password': new_pw,
            }, format='json')
            self.assertEqual(confirm.status_code, 200, confirm.data)
            target.refresh_from_db()
            self.assertTrue(target.check_password(new_pw))
