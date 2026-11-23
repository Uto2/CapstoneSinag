from django.db import migrations


def remove_existing_poll_items(apps, schema_editor):
    LessonItem = apps.get_model('sinag_core', 'LessonItem')
    LessonItem.objects.filter(type='poll').delete()


class Migration(migrations.Migration):
    dependencies = [
        ('sinag_core', '0060_lesson_reading_progress'),
    ]

    operations = [
        migrations.RunPython(remove_existing_poll_items, migrations.RunPython.noop),
    ]
