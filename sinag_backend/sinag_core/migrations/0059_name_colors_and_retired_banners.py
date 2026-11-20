from django.db import migrations


def seed_styles(apps, schema_editor):
    alias = schema_editor.connection.alias
    ShopItem = apps.get_model('sinag_core', 'ShopItem')
    User = apps.get_model('sinag_core', 'SinagUser')
    Inventory = apps.get_model('sinag_core', 'UserInventory')
    for color in ('ruby', 'orange', 'gold', 'emerald', 'teal', 'blue', 'indigo', 'purple', 'pink'):
        ShopItem.objects.using(alias).update_or_create(
            asset_key=f'name-color-{color}',
            defaults={'name': f'{color.title()} Name', 'item_type': 'theme', 'xp_cost': 100},
        )
    User.objects.using(alias).filter(profile_banner__in=['cats', 'snack']).update(profile_banner='midnight')
    Inventory.objects.using(alias).filter(item__asset_key__in=['profile-banner-cats', 'profile-banner-snack']).update(is_equipped=False)


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0058_hd_shop_frames')]
    operations = [migrations.RunPython(seed_styles, migrations.RunPython.noop)]
