from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0013_unlimited_xp')]

    operations = [
        migrations.AddField(
            model_name='sinaguser',
            name='level',
            field=models.PositiveIntegerField(db_column='User_Level', default=1),
        ),
    ]
