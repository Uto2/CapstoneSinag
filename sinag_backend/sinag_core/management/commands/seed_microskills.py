"""Load the authored catalogue using explicit existing parent IDs, atomically."""
import json
from pathlib import Path
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from sinag_core.models import MicroSkill, Skill

CATALOGUE = Path(__file__).resolve().parents[2] / 'fixtures' / 'matatag_microskills.json'

class Command(BaseCommand):
    help = 'Seed micro-skills using a JSON topic_key -> existing Skill UUID mapping. Defaults to dry run.'

    def add_arguments(self, parser):
        parser.add_argument('--mapping', required=True)
        parser.add_argument('--apply', action='store_true')

    @transaction.atomic
    def handle(self, *args, **options):
        try:
            catalogue = json.loads(CATALOGUE.read_text(encoding='utf-8'))
            mapping = json.loads(Path(options['mapping']).read_text(encoding='utf-8'))
            rows = catalogue['micro_skills']
            keys = {r['topic_key'] for r in rows}
            if not isinstance(mapping, dict) or set(mapping) != keys:
                raise ValueError('Mapping must cover every catalogue topic_key exactly once.')
            if len(set(mapping.values())) != len(mapping):
                raise ValueError('Each topic must map to a distinct parent Skill.')
            parents = {key: Skill.objects.get(pk=pk) for key, pk in mapping.items()}
            prepared = []
            for row in rows:
                parent = parents[row['topic_key']]
                if (parent.grade_level, parent.term_number) != (row['grade_level'], row['term_number']):
                    raise ValueError(f'Grade/term mismatch for {row["topic_key"]}')
                existing = MicroSkill.objects.filter(code=row['code']).first()
                if existing and existing.skill_id != parent.pk:
                    raise ValueError(f'Existing code belongs to another parent: {row["code"]}')
                obj = existing or MicroSkill(code=row['code'], skill=parent)
                for field in ['name', 'description', 'deped_code', 'sort_order', 'is_active']:
                    setattr(obj, field, row[field])
                obj.full_clean()
                prepared.append(obj)
            if options['apply']:
                for obj in prepared:
                    obj.save()
            self.stdout.write(f'{"Applied" if options["apply"] else "Validated (dry run)"}: {len(prepared)} micro-skills. No parent skills created.')
        except (ValueError, KeyError, TypeError, OSError, Skill.DoesNotExist) as exc:
            raise CommandError(str(exc)) from exc
