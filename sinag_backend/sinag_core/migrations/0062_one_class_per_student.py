from django.db import migrations, models


def check_existing_enrollments(apps, schema_editor):
    Enrollment = apps.get_model('sinag_core', 'Enrollment')
    duplicates = list(
        Enrollment.objects.using(schema_editor.connection.alias)
        .values('student_id').annotate(total=models.Count('pk'))
        .filter(total__gt=1).values_list('student_id', flat=True)[:20]
    )
    if duplicates:
        raise RuntimeError(
            'Students enrolled in multiple classes must be reviewed before migration. '
            'Keep the intended enrollment for each student; no enrollments were removed. '
            'Student IDs (up to 20): ' + ', '.join(map(str, duplicates))
        )


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0061_remove_existing_poll_items')]
    operations = [
        migrations.RunPython(check_existing_enrollments, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name='enrollment',
            constraint=models.UniqueConstraint(fields=['student'], name='one_class_per_student'),
        ),
    ]
