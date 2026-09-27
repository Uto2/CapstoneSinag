from datetime import date
from unittest.mock import patch

from django.urls import reverse
from rest_framework.test import APITestCase

from sinag_core.models import Achievement, SinagUser, UserAchievement


class StudentLoginStreakTests(APITestCase):
    def setUp(self):
        self.student = SinagUser.objects.create_user(
            username='streak-student', password='StrongPass123!', role=SinagUser.ROLE_STUDENT
        )
        Achievement.objects.create(badge_name='First Steps', description='First login', icon_asset='', xp_bonus=50)
        Achievement.objects.create(badge_name='Streak Master', description='Three days', icon_asset='', xp_bonus=150)

    def login_on(self, day, password='StrongPass123!'):
        with patch('api.serializers.timezone.localdate', return_value=day):
            return self.client.post(reverse('token_obtain_pair'), {
                'username': self.student.username, 'password': password,
            }, format='json')

    def test_streak_counts_one_login_per_consecutive_day(self):
        self.assertEqual(self.login_on(date(2026, 9, 20)).status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.login_streak, 1)
        self.assertEqual(self.student.current_xp, 50)
        self.assertEqual(UserAchievement.objects.filter(user=self.student).count(), 1)

        self.assertEqual(self.login_on(date(2026, 9, 20)).status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.login_streak, 1)
        self.assertEqual(self.student.current_xp, 50)

        self.assertEqual(self.login_on(date(2026, 9, 21)).status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.login_streak, 2)

        self.assertEqual(self.login_on(date(2026, 9, 22)).status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.login_streak, 3)
        self.assertEqual(self.student.current_xp, 200)
        self.assertEqual(UserAchievement.objects.filter(user=self.student).count(), 2)

        self.assertEqual(self.login_on(date(2026, 9, 24)).status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.login_streak, 1)
        self.assertEqual(self.student.current_xp, 200)

    def test_failed_login_does_not_change_streak(self):
        self.assertEqual(self.login_on(date(2026, 9, 20), password='wrong').status_code, 401)
        self.student.refresh_from_db()
        self.assertEqual(self.student.login_streak, 0)
        self.assertIsNone(self.student.last_login_date)
