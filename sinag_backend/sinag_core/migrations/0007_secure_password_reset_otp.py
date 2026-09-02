from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ('sinag_core', '0006_passwordresetotp'),
    ]

    operations = [
        migrations.AlterField(
            model_name='passwordresetotp',
            name='otp_code',
            field=models.CharField(max_length=128),
        ),
        migrations.AddField(
            model_name='passwordresetotp',
            name='failed_attempts',
            field=models.PositiveSmallIntegerField(default=0),
        ),
    ]
