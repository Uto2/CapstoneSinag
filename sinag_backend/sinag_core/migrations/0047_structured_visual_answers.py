from django.db import migrations, models

class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0046_math_input_step_type')]
    operations = [migrations.AlterField(model_name='interaction', name='normalized_answer', field=models.CharField(blank=True, max_length=8192))]
