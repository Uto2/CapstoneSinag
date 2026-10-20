from django.db import migrations


def add_music_frame(apps, schema_editor):
    ShopItem = apps.get_model('sinag_core', 'ShopItem')
    ShopItem.objects.using(schema_editor.connection.alias).get_or_create(
        asset_key='avatar-border-music',
        defaults={'name': 'Moonlit Melody Frame', 'item_type': 'theme', 'xp_cost': 180},
    )


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0034_insight_telemetry_provenance')]
    operations = [migrations.RunPython(add_music_frame, migrations.RunPython.noop)]
