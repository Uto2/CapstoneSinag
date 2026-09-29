from django.urls import reverse
from rest_framework.test import APITestCase

from sinag_core.models import ShopItem, SinagUser, UserInventory


class AvatarBorderShopTests(APITestCase):
    def setUp(self):
        self.student = SinagUser.objects.create_user(
            username='frame-student', password='StrongPass123!', role=SinagUser.ROLE_STUDENT, current_xp=500
        )
        self.client.force_authenticate(self.student)
        self.cosmic = ShopItem.objects.get(asset_key='avatar-border-cosmic')
        self.crimson = ShopItem.objects.get(asset_key='avatar-border-crimson')

    def test_buy_auto_equips_frame(self):
        response = self.client.post(reverse('shop-buy'), {'item_id': str(self.cosmic.id)}, format='json')
        self.assertEqual(response.status_code, 201)
        self.student.refresh_from_db()
        self.assertEqual(self.student.current_xp, 500 - self.cosmic.xp_cost)
        owned = UserInventory.objects.get(user=self.student, item=self.cosmic)
        self.assertTrue(owned.is_equipped)

        response = self.client.post(reverse('shop-buy'), {'item_id': str(self.cosmic.id)}, format='json')
        self.assertEqual(response.status_code, 400)
        self.student.refresh_from_db()
        self.assertEqual(self.student.current_xp, 500 - self.cosmic.xp_cost)

    def test_owned_frame_can_be_switched(self):
        cosmic = UserInventory.objects.create(user=self.student, item=self.cosmic, is_equipped=True)
        crimson = UserInventory.objects.create(user=self.student, item=self.crimson, is_equipped=False)

        response = self.client.post(reverse('inventory-equip', args=[crimson.id]))

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['is_equipped'])
        cosmic.refresh_from_db()
        crimson.refresh_from_db()
        self.assertFalse(cosmic.is_equipped)
        self.assertTrue(crimson.is_equipped)

    def test_unlimited_xp_can_purchase_without_spending_earned_xp(self):
        self.student.unlimited_xp = True
        self.student.current_xp = 0
        self.student.save(update_fields=['unlimited_xp', 'current_xp'])

        profile = self.client.get(reverse('auth-profile'))
        self.assertTrue(profile.data['unlimited_xp'])
        response = self.client.post(reverse('shop-buy'), {'item_id': str(self.cosmic.id)}, format='json')
        self.assertEqual(response.status_code, 201)
        self.student.refresh_from_db()
        self.assertEqual(self.student.current_xp, 0)
        first = UserInventory.objects.get(user=self.student, item=self.cosmic)
        self.assertTrue(first.is_equipped)

        response = self.client.post(reverse('shop-buy'), {'item_id': str(self.crimson.id)}, format='json')
        self.assertEqual(response.status_code, 201)
        first.refresh_from_db()
        self.assertFalse(first.is_equipped)
        self.assertTrue(UserInventory.objects.get(user=self.student, item=self.crimson).is_equipped)
