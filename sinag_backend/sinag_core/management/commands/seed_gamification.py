from django.core.management.base import BaseCommand
from sinag_core.models import Achievement, ShopItem

class Command(BaseCommand):
    help = 'Seeds the database with initial Achievements and Shop Items for Gamification'

    def handle(self, *args, **kwargs):
        # 1. Seed Achievements
        achievements = [
            {
                "badge_name": "First Steps",
                "description": "Log into the SINAG app for the very first time.",
                "xp_bonus": 50,
                "icon_asset": "https://cdn-icons-png.flaticon.com/512/2111/2111307.png"
            },
            {
                "badge_name": "Math Whiz",
                "description": "Answer 10 math problems correctly.",
                "xp_bonus": 100,
                "icon_asset": "https://cdn-icons-png.flaticon.com/512/4774/4774062.png"
            },
            {
                "badge_name": "Streak Master",
                "description": "Log in for 3 consecutive days.",
                "xp_bonus": 150,
                "icon_asset": "https://cdn-icons-png.flaticon.com/512/1792/1792131.png"
            },
            {
                "badge_name": "Flawless Victory",
                "description": "Complete a quest with 100% accuracy.",
                "xp_bonus": 200,
                "icon_asset": "https://cdn-icons-png.flaticon.com/512/3135/3135695.png"
            }
        ]

        self.stdout.write("🏆 Seeding Achievements...")
        for data in achievements:
            obj, created = Achievement.objects.get_or_create(badge_name=data["badge_name"], defaults=data)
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
