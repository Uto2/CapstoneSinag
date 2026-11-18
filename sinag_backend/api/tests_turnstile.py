from unittest.mock import patch, Mock
import requests
from django.test import override_settings
from rest_framework.test import APITestCase
from sinag_core.models import SinagUser


@override_settings(TURNSTILE_ENABLED=True, TURNSTILE_SECRET_KEY='test-only', TURNSTILE_ALLOWED_HOSTNAMES=['localhost'])
class TurnstileTests(APITestCase):
    def setUp(self):
        self.password = 'Isolated-test-only-938!'
        self.admin = SinagUser.objects.create_superuser(username='captcha_admin', password=self.password)
        self.school = SinagUser.objects.create_user(username='captcha_school', password=self.password, role='admin')
        self.teacher = SinagUser.objects.create_user(username='captcha_teacher', password=self.password, role='teacher')
        self.student = SinagUser.objects.create_user(username='captcha_student', password=self.password, role='student')

    def login(self, user, path='app-admin/login/', token='test-response'):
        return self.client.post('/api/v1/auth/' + path, {'username': user.username, 'password': self.password, 'turnstile_token': token}, format='json')

    @patch('api.turnstile.requests.post')
    def test_missing_and_oversized_never_contact_provider(self, post):
        for token in ['', None, 'x' * 2049]:
            self.assertEqual(self.login(self.admin, token=token).status_code, 400)
        post.assert_not_called()

    @patch('api.turnstile.requests.post')
    def test_provider_results_and_portals(self, post):
        for user, path in [(self.admin, 'app-admin/login/'), (self.school, 'school-admin/login/'),
                           (self.admin, 'admin/login/'), (self.school, 'admin/login/')]:
            for result in [{'success': False, 'error-codes': ['timeout-or-duplicate']}, {'success': True, 'hostname': 'evil.example', 'action': 'admin_login'}, {'success': True, 'hostname': 'localhost', 'action': 'other'}]:
                post.return_value = Mock(json=Mock(return_value=result))
                self.assertEqual(self.login(user, path).status_code, 400)
            post.return_value = Mock(json=Mock(return_value={'success': True, 'hostname': 'localhost', 'action': 'admin_login'}))
            self.assertEqual(self.login(user, path).status_code, 200)

    @patch('api.turnstile.requests.post', side_effect=requests.Timeout)
    def test_outage(self, post):
        self.assertEqual(self.login(self.admin).status_code, 503)

    @override_settings(TURNSTILE_SECRET_KEY='')
    def test_missing_configuration(self):
        self.assertEqual(self.login(self.admin).status_code, 503)

    @patch('api.turnstile.requests.post')
    def test_generic_admin_cannot_bypass_but_mobile_roles_work(self, post):
        for user in [self.admin, self.school]:
            response = self.login(user, 'login/', token='')
            self.assertEqual(response.status_code, 400)
            self.assertNotIn('access', response.data)
        for user in [self.teacher, self.student]:
            self.assertEqual(self.login(user, 'login/', token='').status_code, 200)
        post.assert_not_called()

    @patch('api.turnstile.requests.post')
    def test_malformed_provider_reply(self, post):
        post.return_value = Mock(json=Mock(return_value=[]))
        self.assertEqual(self.login(self.admin).status_code, 503)
