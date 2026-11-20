from django.db import migrations


ITEMS = [
    [
        "Crystal Dream Banner",
        250,
        "profile-banner-crystal-dream"
    ],
    [
        "Peach Garden Banner",
        250,
        "profile-banner-peach-garden"
    ],
    [
        "Shooting Stars Banner",
        250,
        "profile-banner-shooting-stars"
    ],
    [
        "Ocean Shell Banner",
        250,
        "profile-banner-ocean-shell"
    ],
    [
        "Scarlet Lantern Banner",
        250,
        "profile-banner-scarlet-lantern"
    ],
    [
        "Jade Mountains Banner",
        250,
        "profile-banner-jade-mountains"
    ],
    [
        "Twilight Pillars Banner",
        250,
        "profile-banner-twilight-pillars"
    ],
    [
        "Violet Palace Banner",
        250,
        "profile-banner-violet-palace"
    ],
    [
        "Pastel Festival Banner",
        250,
        "profile-banner-pastel-festival"
    ],
    [
        "Golden Lantern Banner",
        250,
        "profile-banner-golden-lantern"
    ],
    [
        "Paper Friends Banner",
        250,
        "profile-banner-paper-friends"
    ],
    [
        "Jade Blossom Frame",
        300,
        "avatar-border-jade-blossom"
    ],
    [
        "Crystal Chess Frame",
        300,
        "avatar-border-crystal-chess"
    ],
    [
        "Moon Lantern Frame",
        300,
        "avatar-border-moon-lantern"
    ],
    [
        "Festival Cloud Frame",
        300,
        "avatar-border-festival-cloud"
    ],
    [
        "Celestial Compass Frame",
        300,
        "avatar-border-celestial-compass"
    ]
]


def add_items(apps, schema_editor):
    ShopItem = apps.get_model('sinag_core', 'ShopItem')
    for name, price, asset_key in ITEMS:
        ShopItem.objects.using(schema_editor.connection.alias).get_or_create(
            asset_key=asset_key,
            defaults={'name': name, 'item_type': 'theme', 'xp_cost': price},
        )


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0054_afterdemo_shop_frames')]
    operations = [migrations.RunPython(add_items, migrations.RunPython.noop)]

