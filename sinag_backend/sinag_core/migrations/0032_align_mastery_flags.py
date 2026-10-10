from django.db import migrations


def align_flags(apps, schema_editor):
    Mastery = apps.get_model('sinag_core', 'UserMastery')
    Mastery.objects.using(schema_editor.connection.alias).filter(p_l__gte=.95).update(is_mastered=True)
    Mastery.objects.using(schema_editor.connection.alias).filter(p_l__lt=.95).update(is_mastered=False)


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0031_progression_and_evidence_policy')]
    operations = [migrations.RunPython(align_flags, migrations.RunPython.noop)]
