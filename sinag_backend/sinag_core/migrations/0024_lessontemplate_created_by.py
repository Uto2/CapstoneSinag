from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0023_problem_diagram_alt_text_problem_diagram_data_and_more')]
    operations = [migrations.AddField(
        model_name='lessontemplate', name='created_by',
        field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL,
                                related_name='created_lesson_templates', to=settings.AUTH_USER_MODEL),
    )]
