"""Promote unambiguous valid tags; never rewrite frozen evidence or guess codes."""
import re
import uuid
from django.db import migrations

PATTERN = r'^g(7|8|9|10)_t[1-3]_[a-z0-9]+(_[a-z0-9]+)+$'


def backfill(apps, schema_editor):
    alias = schema_editor.connection.alias
    Step = apps.get_model('sinag_core', 'ScaffoldedStep')
    Micro = apps.get_model('sinag_core', 'MicroSkill')
    Problem = apps.get_model('sinag_core', 'Problem')
    # Group first: one global code cannot belong to multiple topic rows.
    tags, families = {}, {}
    for row in Step.objects.using(alias).values('pk', 'skill_id', 'skill__grade_level',
            'skill__term_number', 'problem_id', 'assessment_metadata').iterator():
        meta = row['assessment_metadata']
        if not isinstance(meta, dict):
            continue
        code = meta.get('subskill_id')
        if isinstance(code, str) and len(code) <= 96 and re.fullmatch(PATTERN, code):
            tags.setdefault(code, []).append(row)
        family = meta.get('family_id')
        if isinstance(family, str) and family.strip() and len(family) <= 64:
            families.setdefault(row['problem_id'], set()).add(family)
    for code, rows in sorted(tags.items()):
        skill_ids = {r['skill_id'] for r in rows}
        if len(skill_ids) != 1:
            continue
        first = rows[0]
        if not code.startswith(f"g{first['skill__grade_level']}_t{first['skill__term_number']}_"):
            continue
        micro, _ = Micro.objects.using(alias).get_or_create(code=code, defaults={
            'id': uuid.uuid5(uuid.NAMESPACE_URL, 'sinag:microskill:' + code),
            'skill_id': first['skill_id'], 'name': code.split('_', 2)[2].replace('_', ' ').capitalize(),
            'description': 'Migrated metadata tag; curriculum provenance and teacher review pending.',
            'is_active': False, 'sort_order': 0,
        })
        if micro.skill_id == first['skill_id']:
            Step.objects.using(alias).filter(pk__in=[r['pk'] for r in rows], micro_skill__isnull=True).update(micro_skill_id=micro.pk)
    for problem_id, values in families.items():
        if len(values) == 1:
            Problem.objects.using(alias).filter(pk=problem_id, family_id='').update(family_id=next(iter(values)))


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0041_visual_widget_config')]
    operations = [migrations.RunPython(backfill, migrations.RunPython.noop)]
