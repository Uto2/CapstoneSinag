from django.urls import reverse
from rest_framework.test import APITestCase

from sinag_core.models import ShopItem, SinagUser, UserInventory


class ProfileBannerTests(APITestCase):
    def setUp(self):
        self.student = SinagUser.objects.create_user(
            username='banner-student', password='StrongPass123!', role=SinagUser.ROLE_STUDENT, current_xp=500
        )
        self.client.force_authenticate(self.student)
        self.banner = ShopItem.objects.get(asset_key='profile-banner-frogs')

    def test_banner_requires_purchase_before_equipping(self):
        profile_url = reverse('auth-profile')
        denied = self.client.patch(profile_url, {'profile_banner': 'frogs'}, format='json')
        self.assertEqual(denied.status_code, 400)
        self.student.refresh_from_db()
        self.assertEqual(self.student.profile_banner, 'midnight')

        purchased = self.client.post(reverse('shop-buy'), {'item_id': str(self.banner.id)}, format='json')
        self.assertEqual(purchased.status_code, 201)
        self.assertTrue(UserInventory.objects.filter(user=self.student, item=self.banner).exists())

        equipped = self.client.patch(profile_url, {'profile_banner': 'frogs'}, format='json')
        self.assertEqual(equipped.status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.profile_banner, 'frogs')
        self.assertEqual(self.student.current_xp, 500 - self.banner.xp_cost)

    def test_owned_banner_can_be_equipped_and_reset_from_inventory(self):
        owned = UserInventory.objects.create(user=self.student, item=self.banner)
        response = self.client.post(reverse('inventory-equip', args=[owned.id]))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['profile_banner'], 'frogs')
        self.student.refresh_from_db()
        self.assertEqual(self.student.profile_banner, 'frogs')

        reset = self.client.post(reverse('inventory-reset-banner'))
        self.assertEqual(reset.status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.profile_banner, 'midnight')

    def test_cannot_equip_another_students_banner(self):
        other = SinagUser.objects.create_user(username='other-banner-student', password='StrongPass123!', role=SinagUser.ROLE_STUDENT)
        owned = UserInventory.objects.create(user=other, item=self.banner)
        response = self.client.post(reverse('inventory-equip', args=[owned.id]))
        self.assertEqual(response.status_code, 404)

    def test_new_banner_requires_purchase_and_can_be_selected(self):
        banner = ShopItem.objects.get(asset_key='profile-banner-twilight-pillars')
        url = reverse('auth-profile')
        self.assertEqual(self.client.patch(url, {'profile_banner': 'twilight-pillars'}, format='json').status_code, 400)
        self.assertEqual(self.client.post(reverse('shop-buy'), {'item_id': str(banner.id)}, format='json').status_code, 201)
        response = self.client.patch(url, {'profile_banner': 'twilight-pillars'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.profile_banner, 'twilight-pillars')

    def test_removed_cosmetics_cannot_be_bought(self):
        for key in ('profile-banner-cats', 'profile-banner-snack', 'avatar-border-premium-gold',
                    'avatar-border-premium-celebration', 'avatar-border-premium-starlight'):
            item = ShopItem.objects.get(asset_key=key)
            response = self.client.post(reverse('shop-buy'), {'item_id': str(item.id)}, format='json')
            self.assertEqual(response.status_code, 404)
