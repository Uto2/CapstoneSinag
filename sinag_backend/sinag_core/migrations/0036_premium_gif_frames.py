from django.db import migrations


def add_frames(apps, schema_editor):
    items = apps.get_model('sinag_core', 'ShopItem').objects.using(schema_editor.connection.alias)
    for key, name in [('celebration', 'Premium Celebration Frame'),
                      ('starlight', 'Premium Starlight Frame'),
                      ('peacock', 'Premium Peacock Frame')]:
        items.get_or_create(asset_key=f'avatar-border-premium-{key}',
                            defaults={'name': name, 'item_type': 'theme', 'xp_cost': 300})


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0035_music_frame')]
    operations = [migrations.RunPython(add_frames, migrations.RunPython.noop)]
