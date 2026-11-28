from django.db import migrations, models


def enable_existing_classes(apps, schema_editor):
    Class = apps.get_model('sinag_core', 'Class')
    Class.objects.filter(adaptive_engine_enabled=False).update(adaptive_engine_enabled=True)
    Class.objects.filter(calculator_enabled=False).update(calculator_enabled=True)


class Migration(migrations.Migration):

    dependencies = [
        ('sinag_core', '0064_question_bank'),
    ]

    operations = [
        migrations.AlterField(
            model_name='class',
            name='adaptive_engine_enabled',
            field=models.BooleanField(default=True),
        ),
        migrations.AlterField(
            model_name='class',
            name='calculator_enabled',
            field=models.BooleanField(default=True),
        ),
        migrations.RunPython(enable_existing_classes, migrations.RunPython.noop),
    ]
