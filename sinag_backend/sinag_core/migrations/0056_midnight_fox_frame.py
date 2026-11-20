from django.db import migrations


def add_frame(apps, schema_editor):
    ShopItem = apps.get_model('sinag_core', 'ShopItem')
    ShopItem.objects.using(schema_editor.connection.alias).get_or_create(
        asset_key='avatar-border-midnight-fox',
        defaults={'name': 'Midnight Fox Frame', 'item_type': 'theme', 'xp_cost': 300},
    )


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0055_custom_shop_artwork')]
    operations = [migrations.RunPython(add_frame, migrations.RunPython.noop)]
