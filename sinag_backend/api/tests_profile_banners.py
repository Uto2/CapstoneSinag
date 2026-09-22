from django.urls import reverse
from rest_framework.test import APITestCase

from sinag_core.models import ShopItem, SinagUser, UserInventory


class ProfileBannerTests(APITestCase):
    def setUp(self):
        self.student = SinagUser.objects.create_user(
            username='banner-student', password='StrongPass123!', role=SinagUser.ROLE_STUDENT, current_xp=500
        )
        self.client.force_authenticate(self.student)
        self.banner = ShopItem.objects.get(asset_key='profile-banner-cats')

    def test_banner_requires_purchase_before_equipping(self):
        profile_url = reverse('auth-profile')
        denied = self.client.patch(profile_url, {'profile_banner': 'cats'}, format='json')
        self.assertEqual(denied.status_code, 400)
        self.student.refresh_from_db()
        self.assertEqual(self.student.profile_banner, 'midnight')

        purchased = self.client.post(reverse('shop-buy'), {'item_id': str(self.banner.id)}, format='json')
        self.assertEqual(purchased.status_code, 201)
        self.assertTrue(UserInventory.objects.filter(user=self.student, item=self.banner).exists())

        equipped = self.client.patch(profile_url, {'profile_banner': 'cats'}, format='json')
        self.assertEqual(equipped.status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.profile_banner, 'cats')
        self.assertEqual(self.student.current_xp, 500 - self.banner.xp_cost)

    def test_owned_banner_can_be_equipped_and_reset_from_inventory(self):
        owned = UserInventory.objects.create(user=self.student, item=self.banner)
        response = self.client.post(reverse('inventory-equip', args=[owned.id]))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['profile_banner'], 'cats')
        self.student.refresh_from_db()
        self.assertEqual(self.student.profile_banner, 'cats')

        reset = self.client.post(reverse('inventory-reset-banner'))
        self.assertEqual(reset.status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.profile_banner, 'midnight')

    def test_cannot_equip_another_students_banner(self):
        other = SinagUser.objects.create_user(username='other-banner-student', password='StrongPass123!', role=SinagUser.ROLE_STUDENT)
        owned = UserInventory.objects.create(user=other, item=self.banner)
        response = self.client.post(reverse('inventory-equip', args=[owned.id]))
        self.assertEqual(response.status_code, 404)
