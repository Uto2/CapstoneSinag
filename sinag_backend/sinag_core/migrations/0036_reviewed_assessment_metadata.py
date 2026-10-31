from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0035_placement_evidence')]
    operations = [
        migrations.AddField(model_name='class', name='mastery_evidence_policy', field=models.CharField(
            max_length=40, default='independent-first-v2', choices=[('independent-first-v2', 'Legacy independent answers'),
            ('reviewed-first-v3', 'Reviewed independent assessment')])),
        migrations.AddField(model_name='scaffoldedstep', name='assessment_metadata', field=models.JSONField(default=dict, blank=True)),
        migrations.AddField(model_name='interaction', name='evidence_audit', field=models.JSONField(default=dict, blank=True)),
    ]
