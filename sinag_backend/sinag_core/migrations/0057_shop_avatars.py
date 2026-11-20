from django.db import migrations


AVATARS = [
    ('Rose Bard', 150, 'shop-avatar-1'),
    ('Moon Mage', 150, 'shop-avatar-2'),
    ('Violet Seer', 150, 'shop-avatar-3'),
    ('Wise Owl', 150, 'shop-avatar-4'),
    ('Star Singer', 150, 'shop-avatar-5'),
    ('Joyful Beast', 150, 'shop-avatar-6'),
    ('Acorn Friend', 150, 'shop-avatar-7'),
    ('Feast Friends', 150, 'shop-avatar-8'),
    ('Duck Knight', 150, 'shop-avatar-9'),
    ('Sun Warrior', 150, 'shop-avatar-10'),
    ('Flower Mage', 150, 'shop-avatar-11'),
    ('Horned Guardian', 150, 'shop-avatar-12'),
]


def add_shop_avatars(apps, schema_editor):
    ShopItem = apps.get_model('sinag_core', 'ShopItem')
    for name, price, asset_key in AVATARS:
        ShopItem.objects.using(schema_editor.connection.alias).update_or_create(
            asset_key=asset_key,
            defaults={'name': name, 'item_type': 'avatar', 'xp_cost': price},
        )


def remove_shop_avatars(apps, schema_editor):
    ShopItem = apps.get_model('sinag_core', 'ShopItem')
    ShopItem.objects.using(schema_editor.connection.alias).filter(
        asset_key__in=[asset_key for _, _, asset_key in AVATARS]
    ).delete()


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0056_midnight_fox_frame')]
    operations = [migrations.RunPython(add_shop_avatars, remove_shop_avatars)]
