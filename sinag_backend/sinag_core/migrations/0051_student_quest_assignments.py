from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0050_mastery_followup_jobs')]
    operations = [
        migrations.RemoveConstraint(model_name='questassignment', name='unique_class_quest_assignment'),
        migrations.AddConstraint(model_name='questassignment', constraint=models.UniqueConstraint(
            fields=['quest', 'class_ref'], condition=models.Q(target_student__isnull=True), name='unique_class_quest_assignment')),
        migrations.AddConstraint(model_name='questassignment', constraint=models.UniqueConstraint(
            fields=['quest', 'class_ref', 'target_student'], condition=models.Q(target_student__isnull=False), name='unique_student_quest_assignment')),
    ]
