from django.db import migrations


BANNERS = [
    ('Snack Party Banner', 250, 'profile-banner-snack'),
    ('Cat Pattern Banner', 250, 'profile-banner-cats'),
    ('Frog Friends Banner', 250, 'profile-banner-frogs'),
]


def add_banners(apps, schema_editor):
    ShopItem = apps.get_model('sinag_core', 'ShopItem')
    for name, price, asset_key in BANNERS:
        ShopItem.objects.get_or_create(
            asset_key=asset_key,
            defaults={'name': name, 'item_type': 'theme', 'xp_cost': price},
        )


def remove_banners(apps, schema_editor):
    apps.get_model('sinag_core', 'ShopItem').objects.filter(
        asset_key__in=[key for _, _, key in BANNERS]
    ).delete()


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0015_profile_customization')]
    operations = [migrations.RunPython(add_banners, remove_banners)]
