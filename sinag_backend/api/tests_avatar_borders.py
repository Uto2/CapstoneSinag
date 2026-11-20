from django.urls import reverse
from rest_framework.test import APITestCase

from sinag_core.models import ShopItem, SinagUser, UserInventory


class AvatarBorderShopTests(APITestCase):
    def test_new_frame_can_be_purchased_and_equipped(self):
        frame = ShopItem.objects.get(asset_key='avatar-border-crystal-chess')
        response = self.client.post(reverse('shop-buy'), {'item_id': str(frame.id)}, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertTrue(UserInventory.objects.get(user=self.student, item=frame).is_equipped)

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

    def test_afterdemo_peacock_is_listed_and_can_be_purchased(self):
        peacock = ShopItem.objects.get(asset_key='avatar-border-premium-peacock')
        response = self.client.get(reverse('shop-list'))
        self.assertEqual(response.status_code, 200)
        items = response.data if isinstance(response.data, list) else response.data['results']
        self.assertIn(str(peacock.id), [str(item['id']) for item in items])
        response = self.client.post(reverse('shop-buy'), {'item_id': str(peacock.id)}, format='json')
        self.assertEqual(response.status_code, 201)
        self.student.refresh_from_db()
        self.assertEqual(self.student.current_xp, 500 - peacock.xp_cost)
        self.assertTrue(UserInventory.objects.get(user=self.student, item=peacock).is_equipped)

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
