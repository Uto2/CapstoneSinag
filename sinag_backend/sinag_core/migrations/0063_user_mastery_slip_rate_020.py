from django.db import migrations, models


def update_default_slip_rate_forward(apps, schema_editor):
    UserMastery = apps.get_model('sinag_core', 'UserMastery')
    UserMastery.objects.using(schema_editor.connection.alias).filter(
        p_s__gte=0.0999,
        p_s__lte=0.1001,
    ).update(p_s=0.2)


def update_default_slip_rate_backward(apps, schema_editor):
    UserMastery = apps.get_model('sinag_core', 'UserMastery')
    UserMastery.objects.using(schema_editor.connection.alias).filter(
        p_s__gte=0.1999,
        p_s__lte=0.2001,
    ).update(p_s=0.1)


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0062_one_class_per_student')]
    operations = [
        migrations.AlterField(
            model_name='usermastery',
            name='p_s',
            field=models.FloatField(db_column='Mastery_PS', default=0.2),
        ),
        migrations.RunPython(
            update_default_slip_rate_forward,
            update_default_slip_rate_backward,
        ),
    ]
