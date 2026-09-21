from django.db import migrations


FRAMES = [
    ('Cosmic Star Frame', 250, 'avatar-border-cosmic'),
    ('Crimson Star Frame', 300, 'avatar-border-crimson'),
    ('Level Up Frame', 180, 'avatar-border-level-up'),
    ('Honey Bear Frame', 180, 'avatar-border-honey'),
]


def add_frames(apps, schema_editor):
    ShopItem = apps.get_model('sinag_core', 'ShopItem')
    for name, price, asset_key in FRAMES:
        ShopItem.objects.get_or_create(
            asset_key=asset_key,
            defaults={'name': name, 'item_type': 'theme', 'xp_cost': price},
        )


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0011_sinaguser_avatar_id')]
    operations = [migrations.RunPython(add_frames, migrations.RunPython.noop)]
