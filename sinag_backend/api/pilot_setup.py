"""Local/test pilot preparation helpers. Not exposed by an API endpoint."""
import io
import json
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5
from django.core.management import call_command
from django.core.management.base import CommandError
from sinag_core.models import Skill, MicroSkill, QuestLine, ContentPackRelease

ROOT = Path(__file__).resolve().parents[1]
PILOT_ID = uuid5(NAMESPACE_URL, 'sinag/core-pilot/v2/angle-pairs')


def seed_catalogue(output):
    # Seed the published engineering fixture first so its existing parent survives.
    call_command('seed_core_pool_pilot', stdout=io.StringIO())
    rows = json.loads((ROOT / 'sinag_core/fixtures/matatag_microskills.json').read_text(encoding='utf-8'))['micro_skills']
    mapping = {}
    for row in rows:
        key = row['topic_key']
        if key in mapping:
            continue
        codes = [r['code'] for r in rows if r['topic_key'] == key]
        parents = set(MicroSkill.objects.filter(code__in=codes).values_list('skill_id', flat=True))
        if len(parents) > 1:
            raise CommandError(f'Conflicting existing parents for {key}; do not reparent evidence.')
        if parents:
            parent = Skill.objects.get(pk=parents.pop())
        else:
            parent, _ = Skill.objects.get_or_create(name=row['parent_topic'], grade_level=row['grade_level'], term_number=row['term_number'])
        mapping[key] = str(parent.pk)
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    path = output / 'microskill-mapping.json'
    path.write_text(json.dumps(mapping, indent=2), encoding='utf-8')
    call_command('seed_microskills', mapping=str(path), apply=True, stdout=io.StringIO())
    active = MicroSkill.objects.filter(code__in=[r['code'] for r in rows], is_active=True).count()
    if active != 276:
        raise CommandError(f'Expected 276 active catalogue entries, found {active}.')
    return mapping


def activate_pilot(output, reviewer):
    from .core_releases import fingerprints, system_verified
    quest = QuestLine.objects.get(pk=PILOT_ID)
    release = ContentPackRelease.objects.filter(version=2).first()
    if release is None:
        call_command('build_core_pool', release=2, topics=[str(quest.pk)], output=str(Path(output)/'release-2'), stdout=io.StringIO())
        release = ContentPackRelease.objects.get(version=2)
    ids = set(map(str, quest.problems.values_list('pk', flat=True)))
    if set(release.problem_ids) != ids or fingerprints(ids) != release.content_fingerprints:
        raise CommandError('Release 2 differs from its exported fixture; rebuild/review instead of overwriting it.')
    if release.status == 'building':
        call_command('activate_core_pool', release=2, reviewer=reviewer.username, stdout=io.StringIO())
        release.refresh_from_db()
    if release.status != 'active' or not system_verified(release):
        raise CommandError('Release 2 is not an active verified local release.')
    return quest, release
