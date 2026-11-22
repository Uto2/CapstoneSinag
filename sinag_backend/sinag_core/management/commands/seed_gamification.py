from django.core.management.base import BaseCommand
from sinag_core.models import Achievement, ShopItem

class Command(BaseCommand):
    help = 'Seeds the database with initial Achievements and Shop Items for Gamification'

    def handle(self, *args, **kwargs):
        # 1. Seed Achievements
        from api.achievements import BADGES
        achievements = [dict(badge_name=name, description=description, xp_bonus=xp, icon_asset=icon)
            for name, (description, xp, icon) in BADGES.items()]

        self.stdout.write("🏆 Seeding Achievements...")
        for data in achievements:
            obj, created = Achievement.objects.update_or_create(badge_name=data["badge_name"], defaults=data)
            if created:
                self.stdout.write(f"   [+] Created: {obj.badge_name}")

        # 2. Seed Shop Items (Cosmetics)
        shop_items = [
            {
                "name": "Gold Profile Border",
                "xp_cost": 500,
                "item_type": "theme",
                "asset_key": "gold_border.png"
            },
            {
                "name": "Neon Green Username",
                "xp_cost": 250,
                "item_type": "title",
                "asset_key": "#39FF14"
            },
            {
                "name": "Owl Avatar",
                "xp_cost": 1000,
                "item_type": "avatar",
                "asset_key": "owl_avatar.png"
            }
        ]

        self.stdout.write("\n🛒 Seeding Shop Items...")
        for data in shop_items:
            obj, created = ShopItem.objects.get_or_create(name=data["name"], defaults=data)
            if created:
                self.stdout.write(f"   [+] Created: {obj.name}")

        self.stdout.write(self.style.SUCCESS('\n✅ Gamification data successfully seeded!'))
