from django.db import migrations


# These assets shipped with the AfterDemo shop but had no catalog records.
FRAMES = [
    ('Celebration Frame', 500, 'avatar-border-premium-celebration'),
    ('Starlight Frame', 500, 'avatar-border-premium-starlight'),
    ('Peacock Frame', 500, 'avatar-border-premium-peacock'),
    ('Premium Gold Frame', 500, 'avatar-border-premium-gold'),
    ('Music Frame', 300, 'avatar-border-music'),
]


def add_frames(apps, schema_editor):
    ShopItem = apps.get_model('sinag_core', 'ShopItem')
    for name, price, asset_key in FRAMES:
        ShopItem.objects.using(schema_editor.connection.alias).get_or_create(
            asset_key=asset_key,
            defaults={'name': name, 'item_type': 'theme', 'xp_cost': price},
        )


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0053_private_lesson_documents')]
    # Keep purchased items and inventory references when rolling back.
    operations = [migrations.RunPython(add_frames, migrations.RunPython.noop)]
