from django.db import migrations, models

class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0047_structured_visual_answers')]
    operations = [migrations.AddField(model_name='class', name='calculator_enabled', field=models.BooleanField(default=False))]
