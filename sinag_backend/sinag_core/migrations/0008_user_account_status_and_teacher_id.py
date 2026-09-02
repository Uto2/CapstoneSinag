from django.db import migrations, models


def populate_account_status(apps, schema_editor):
    SinagUser = apps.get_model('sinag_core', 'SinagUser')
    SinagUser.objects.filter(is_active=False).update(account_status='archived')
    SinagUser.objects.filter(is_active=True, is_first_login=True).exclude(role='admin').update(account_status='pending')
    SinagUser.objects.filter(is_active=True, is_first_login=False).update(account_status='active')
    SinagUser.objects.filter(role='admin', is_active=True).update(account_status='active')


class Migration(migrations.Migration):
    dependencies = [
        ('sinag_core', '0007_secure_password_reset_otp'),
    ]

    operations = [
        migrations.AddField(
            model_name='sinaguser',
            name='account_status',
            field=models.CharField(
                choices=[
                    ('pending', 'Pending first login'), ('active', 'Active'),
                    ('inactive', 'Inactive'), ('archived', 'Archived'),
                ],
                db_column='User_Status', default='pending', max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='sinaguser',
            name='teacher_id_number',
            field=models.CharField(blank=True, db_column='User_TeacherId', max_length=6, null=True, unique=True),
        ),
        migrations.RunPython(populate_account_status, migrations.RunPython.noop),
    ]
