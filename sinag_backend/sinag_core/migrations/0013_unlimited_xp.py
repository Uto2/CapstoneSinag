from django.db import migrations, models


def enable_test_account(apps, schema_editor):
    SinagUser = apps.get_model('sinag_core', 'SinagUser')
    SinagUser.objects.filter(username='LRN-111111111111', role='student').update(unlimited_xp=True)


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0012_avatar_borders')]
    operations = [
        migrations.AddField(
            model_name='sinaguser',
            name='unlimited_xp',
            field=models.BooleanField(db_column='User_UnlimitedXp', default=False),
        ),
        migrations.RunPython(enable_test_account, migrations.RunPython.noop),
    ]
