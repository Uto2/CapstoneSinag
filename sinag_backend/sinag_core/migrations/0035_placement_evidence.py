import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0034_insight_telemetry_provenance')]
    operations = [
        migrations.AddField(model_name='learningaccessoverride', name='placement_attempt',
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT,
                related_name='placement_grants', to='sinag_core.questattempt')),
        migrations.AddField(model_name='learningaccessoverride', name='placement_evidence',
            field=models.JSONField(blank=True, default=dict)),
    ]
