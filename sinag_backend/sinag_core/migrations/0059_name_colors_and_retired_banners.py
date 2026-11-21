from django.db import migrations


def reset_retired_banners(apps, schema_editor):
    alias = schema_editor.connection.alias
    User = apps.get_model('sinag_core', 'SinagUser')
    Inventory = apps.get_model('sinag_core', 'UserInventory')
    User.objects.using(alias).filter(profile_banner__in=['cats', 'snack']).update(profile_banner='midnight')
    Inventory.objects.using(alias).filter(item__asset_key__in=['profile-banner-cats', 'profile-banner-snack']).update(is_equipped=False)


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0058_hd_shop_frames')]
    operations = [migrations.RunPython(reset_retired_banners, migrations.RunPython.noop)]
