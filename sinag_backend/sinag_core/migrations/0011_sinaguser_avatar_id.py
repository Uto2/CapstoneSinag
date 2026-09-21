from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0010_admininvitation_school_details')]

    operations = [
        migrations.AddField(
            model_name='sinaguser',
            name='avatar_id',
            field=models.PositiveSmallIntegerField(db_column='User_AvatarId', default=0),
        ),
    ]
