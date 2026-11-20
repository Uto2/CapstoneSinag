from django.urls import reverse
from rest_framework.test import APITestCase

from sinag_core.models import ShopItem, SinagUser, UserInventory


class ShopAvatarTests(APITestCase):
    def setUp(self):
        self.student = SinagUser.objects.create_user(
            username='avatar-shop-student', password='StrongPass123!',
            role=SinagUser.ROLE_STUDENT, current_xp=500,
        )
        self.client.force_authenticate(self.student)

    def test_buying_avatar_auto_equips_it(self):
        avatar = ShopItem.objects.get(asset_key='shop-avatar-3')
        response = self.client.post(reverse('shop-buy'), {'item_id': str(avatar.id)}, format='json')
        self.assertEqual(response.status_code, 201)
        self.student.refresh_from_db()
        self.assertEqual(self.student.avatar_id, 3)
        self.assertTrue(UserInventory.objects.get(user=self.student, item=avatar).is_equipped)

    def test_equipping_owned_avatar_updates_profile(self):
        first = ShopItem.objects.get(asset_key='shop-avatar-1')
        second = ShopItem.objects.get(asset_key='shop-avatar-2')
        first_inventory = UserInventory.objects.create(user=self.student, item=first, is_equipped=True)
        second_inventory = UserInventory.objects.create(user=self.student, item=second)
        response = self.client.post(reverse('inventory-equip', args=[second_inventory.id]))
        self.assertEqual(response.status_code, 200)
        self.student.refresh_from_db()
        first_inventory.refresh_from_db()
        second_inventory.refresh_from_db()
        self.assertEqual(self.student.avatar_id, 2)
        self.assertFalse(first_inventory.is_equipped)
        self.assertTrue(second_inventory.is_equipped)

    def test_retired_cosmetics_are_unavailable(self):
        from .retired_cosmetics import RETIRED_ASSET_KEYS

        response = self.client.get(reverse('shop-list'))
        items = response.data if isinstance(response.data, list) else response.data['results']
        self.assertFalse(set(RETIRED_ASSET_KEYS) & {item['asset_key'] for item in items})
        for key in RETIRED_ASSET_KEYS:
            with self.subTest(asset_key=key):
                item, _ = ShopItem.objects.get_or_create(
                    asset_key=key, defaults={'name': key, 'item_type': 'avatar', 'xp_cost': 150}
                )
                response = self.client.post(reverse('shop-buy'), {'item_id': str(item.id)}, format='json')
                self.assertEqual(response.status_code, 404)
                owned = UserInventory.objects.create(user=self.student, item=item)
                response = self.client.post(reverse('inventory-equip', args=[owned.id]))
                self.assertEqual(response.status_code, 404)
                self.assertTrue(UserInventory.objects.filter(pk=owned.pk).exists())
        response = self.client.patch(reverse('auth-profile'), {'avatar_id': 4}, format='json')
        self.assertEqual(response.status_code, 200)

    def test_wise_owl_remains_available(self):
        owl = ShopItem.objects.get(asset_key='shop-avatar-4')
        response = self.client.post(reverse('shop-buy'), {'item_id': str(owl.id)}, format='json')
        self.assertEqual(response.status_code, 201)
        self.student.refresh_from_db()
        self.assertEqual(self.student.avatar_id, 4)
