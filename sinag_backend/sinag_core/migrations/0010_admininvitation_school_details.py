from django.db import migrations, models
import django.db.models.deletion


def copy_school_names(apps, schema_editor):
    Invitation = apps.get_model('sinag_core', 'AdminInvitation')
    for invitation in Invitation.objects.select_related('school'):
        invitation.school_name = invitation.school.name
        invitation.save(update_fields=['school_name'])


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0009_admininvitation')]

    operations = [
        migrations.AddField(
            model_name='admininvitation', name='school_name',
            field=models.CharField(default='', max_length=150),
            preserve_default=False,
        ),
        migrations.AlterField(
            model_name='admininvitation', name='school',
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, to='sinag_core.school'),
        ),
        migrations.RunPython(copy_school_names, migrations.RunPython.noop),
    ]
