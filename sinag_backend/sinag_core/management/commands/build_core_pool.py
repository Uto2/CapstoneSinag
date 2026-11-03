"""Export existing, explicitly selected server rows; never invent server IDs."""
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from sinag_core.models import QuestLine, ContentPackRelease
from api.completion import quest_snapshot
from api.answer_hashing import answer_key

class Command(BaseCommand):
    def add_arguments(self, parser):
        parser.add_argument('--release', type=int, required=True)
        parser.add_argument('--topics', nargs='+', help='Explicit quest UUIDs for a partial pilot release')
        parser.add_argument('--output', required=True)

    @transaction.atomic
    def handle(self, *args, **options):
        if options['release'] < 1 or ContentPackRelease.objects.filter(version__gte=options['release']).exists():
            raise CommandError('Release versions must increase; existing releases cannot be overwritten.')
        quests = QuestLine.objects.filter(content_origin='core_pool').select_related('skill')
        if options['topics']:
            quests = quests.filter(pk__in=options['topics'])
            if quests.count() != len(set(options['topics'])): raise CommandError('Unknown Core Pool topic.')
        else:
            catalogue = json.loads((Path(__file__).parents[2]/'fixtures/matatag_microskills.json').read_text())
            required = {x['topic_key'] for x in catalogue['micro_skills']}
            if {q.adaptive_config.get('topic_key') for q in quests} != required:
                raise CommandError('Full release requires all catalogue topics; use --topics for a pilot.')
        from api.core_releases import lock_quests
        lock_quests(quests.values_list('pk',flat=True))
        packs = defaultdict(list); ids = []
        for quest in quests:
            if quest.created_by_id or not quest.is_shared or quest.delivery_mode != 'adaptive':
                raise CommandError('Core Pool must be system-owned, shared and adaptive.')
            problems = list(quest.problems.prefetch_related('steps__micro_skill'))
            counts = Counter(p.difficulty_tier for p in problems)
            if any(counts[t] < n for t,n in [('easy',8),('medium',8),('hard',6)]):
                raise CommandError('Each topic requires at least 8 Easy / 8 Medium / 6 Hard problems.')
            families = [p.family_id for p in problems]
            if not all(families) or len(set(families)) != len(families): raise CommandError('Families must be nonempty and unique within a topic.')
            for problem in problems:
                steps = list(problem.steps.all())
                if problem.revoked_at: raise CommandError('Revoked problem cannot be exported.')
                if problem.visual_widget_config or problem.diagram_type != 'none': raise CommandError('Pilot exporter accepts text-only content; visual schema review is required first.')
                if sum(s.presentation == 'direct' for s in steps) != 1: raise CommandError('Exactly one direct step per problem is required.')
                if any(not s.micro_skill_id or not s.micro_skill.is_active or s.micro_skill.skill_id != quest.skill_id or s.skill_id != quest.skill_id for s in steps):
                    raise CommandError('Every step needs an active micro-skill belonging to the topic.')
            rows = quest_snapshot(quest); public = []
            for row in rows:
                salt = hashlib.sha256(f"core:{options['release']}:{row['id']}".encode()).hexdigest()
                public.append({**{k:row[k] for k in ('id','problem_id','instruction','step_type','options','presentation','difficulty_tier','family_id','micro_skill_id')},
                    'problem_text':row['problem__text'], 'answer_key':answer_key(row,salt)})
            ids.extend(str(p.pk) for p in problems)
            packs[f'g{quest.skill.grade_level}_t{quest.skill.term_number}'].append({'quest_id':str(quest.pk),'skill_id':str(quest.skill_id),'steps':public})
        if not packs: raise CommandError('No topics selected.')
        output=Path(options['output']); output.mkdir(parents=True, exist_ok=True)
        if (output/'manifest.json').exists(): raise CommandError('Use an empty release output directory.')
        files={}
        for name, topics in sorted(packs.items()):
            data=json.dumps({'schema':'sinag.core-pool.v1','release':options['release'],'topics':topics},default=str,sort_keys=True,separators=(',',':')).encode()
            files[name]=hashlib.sha256(data).hexdigest(); (output/(name+'.sinagpack')).write_bytes(data)
        kdf={'alg':'pbkdf2-sha256','iterations':20000}
        manifest=json.dumps({'version':options['release'],'files':files,'kdf_params':kdf,'pilot':bool(options['topics'])},sort_keys=True,separators=(',',':')).encode()
        (output/'manifest.json').write_bytes(manifest)
        from api.core_releases import fingerprints
        ContentPackRelease.objects.create(content_fingerprints=fingerprints(ids),version=options['release'],file_hashes=files,problem_ids=sorted(ids),manifest_sha256=hashlib.sha256(manifest).hexdigest(),kdf_params=kdf)
        self.stdout.write(f"Built release {options['release']} (building; not activated), {len(ids)} problems.")
