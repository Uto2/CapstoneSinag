from django.urls import reverse
from rest_framework.test import APITestCase
from sinag_core.models import SinagUser, ShopItem, UserInventory
from .name_styles import NAME_COLORS


class NameStyleTests(APITestCase):
    def setUp(self):
        self.student = SinagUser.objects.create_user(username='name-style-test', password='StrongPass123!', role='student', current_xp=500)
        self.client.force_authenticate(self.student)

    def test_nine_colors_purchase_and_switch(self):
        self.assertEqual(ShopItem.objects.filter(asset_key__in=NAME_COLORS).count(), 9)
        first = ShopItem.objects.get(asset_key='name-color-ruby')
        second = ShopItem.objects.get(asset_key='name-color-blue')
        for item in (first, second):
            response = self.client.post(reverse('shop-buy'), {'item_id': str(item.id)}, format='json')
            self.assertEqual(response.status_code, 201)
        self.student.refresh_from_db()
        self.assertEqual(self.student.current_xp, 300)
        self.assertEqual(self.client.get(reverse('auth-profile')).data['name_color'], NAME_COLORS[second.asset_key])
        owned = UserInventory.objects.get(user=self.student, item=first)
        self.assertEqual(self.client.post(reverse('inventory-equip', args=[owned.id])).status_code, 200)
        self.assertEqual(self.client.get(reverse('auth-profile')).data['name_color'], NAME_COLORS[first.asset_key])
        self.assertEqual(UserInventory.objects.filter(user=self.student, is_equipped=True, item__asset_key__in=NAME_COLORS).count(), 1)

    def test_cannot_equip_someone_elses_color(self):
        other = SinagUser.objects.create_user(username='other-style', password='StrongPass123!', role='student')
        owned = UserInventory.objects.create(user=other, item=ShopItem.objects.get(asset_key='name-color-gold'))
        self.assertEqual(self.client.post(reverse('inventory-equip', args=[owned.id])).status_code, 404)

    def test_retired_banner_cannot_display_or_be_equipped(self):
        self.student.profile_banner = 'cats'
        self.student.save(update_fields=['profile_banner'])
        self.assertEqual(self.client.get(reverse('auth-profile')).data['profile_banner'], 'midnight')
        cat = ShopItem.objects.get(asset_key='profile-banner-cats')
        owned = UserInventory.objects.create(user=self.student, item=cat)
        self.assertEqual(self.client.post(reverse('inventory-equip', args=[owned.id])).status_code, 404)
        self.assertEqual(self.client.patch(reverse('auth-profile'), {'profile_banner': 'cats'}, format='json').status_code, 400)
