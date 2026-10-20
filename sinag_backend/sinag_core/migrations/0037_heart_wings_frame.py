from django.db import migrations


def add_frame(apps, schema_editor):
    apps.get_model('sinag_core', 'ShopItem').objects.using(schema_editor.connection.alias).get_or_create(
        asset_key='avatar-border-heart-wings',
        defaults={'name': 'Heart Wings Frame', 'item_type': 'theme', 'xp_cost': 180},
    )


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0036_premium_gif_frames')]
    operations = [migrations.RunPython(add_frame, migrations.RunPython.noop)]
