from django.db import migrations


FRAMES = [
    ('Unicorn Frame', 300, 'avatar-border-unicorn'),
    ('Bunny Headset Frame', 300, 'avatar-border-bunny-headset'),
    ('Crown Ribbon Frame', 300, 'avatar-border-crown-ribbon'),
    ('Rainbow Cloud Frame', 300, 'avatar-border-rainbow-cloud'),
    ('Witch Hat Frame', 300, 'avatar-border-witch-hat'),
    ('Fox Frame', 300, 'avatar-border-fox-hd'),
    ('Butterfly Frame', 300, 'avatar-border-butterfly'),
    ('Floral Wreath Frame', 300, 'avatar-border-floral-wreath'),
    ('Demon Horns Frame', 300, 'avatar-border-demon-horns'),
    ('Crescent Moon Frame', 300, 'avatar-border-crescent-moon'),
]


def add_frames(apps, schema_editor):
    ShopItem = apps.get_model('sinag_core', 'ShopItem')
    for name, price, asset_key in FRAMES:
        ShopItem.objects.using(schema_editor.connection.alias).update_or_create(
            asset_key=asset_key,
            defaults={'name': name, 'item_type': 'theme', 'xp_cost': price},
        )


def remove_frames(apps, schema_editor):
    ShopItem = apps.get_model('sinag_core', 'ShopItem')
    ShopItem.objects.using(schema_editor.connection.alias).filter(
        asset_key__in=[asset_key for _, _, asset_key in FRAMES]
    ).delete()


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0057_shop_avatars')]
    operations = [migrations.RunPython(add_frames, remove_frames)]
