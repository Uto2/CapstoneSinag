from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0014_sinaguser_level')]

    operations = [
        migrations.AddField(model_name='sinaguser', name='profile_bio', field=models.CharField(blank=True, db_column='User_ProfileBio', default='', max_length=160)),
        migrations.AddField(model_name='sinaguser', name='profile_banner', field=models.CharField(db_column='User_ProfileBanner', default='midnight', max_length=20)),
    ]
