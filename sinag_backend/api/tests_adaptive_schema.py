"""Phase 1 schema tests; no adaptive runner or policy activation."""
import importlib
from django.apps import apps
from django.core.exceptions import ValidationError
from django.db import connection, IntegrityError, transaction
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase, TransactionTestCase
from sinag_core.models import (MicroSkill, UserMicroSkillMastery, StruggleEvent,
    AIDraftJob, Skill, SinagUser, QuestLine, Problem, ScaffoldedStep, Class)


class AdaptiveSchemaTests(TestCase):
    def setUp(self):
        self.skill = Skill.objects.create(name='Polygons', grade_level=7, term_number=1)
        self.micro = MicroSkill.objects.create(code='g7_t1_polygons_classify_regular', skill=self.skill, name='Classify')
        self.user = SinagUser.objects.create(username='schema-student', role='student')
        self.teacher = SinagUser.objects.create(username='schema-teacher', role='teacher')
        self.cls = Class.objects.create(teacher=self.teacher, name='Schema', grade_level=7, invite_code='SCHEMA')

    def test_code_validates_grade_term_and_format(self):
        self.micro.full_clean()
        for code in ['g8_t1_polygons_classify_regular', 'g7_t2_polygons_classify_regular', 'addition']:
            self.micro.code = code
            with self.assertRaises(ValidationError): self.micro.full_clean()

    def test_bad_code_rejected_at_database(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            MicroSkill.objects.create(code='invalid', skill=self.skill, name='Invalid')

    def test_unique_code(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            MicroSkill.objects.create(code=self.micro.code, skill=self.skill, name='Duplicate')

    def test_diagnostic_mastery_unique_and_probability_bounded(self):
        UserMicroSkillMastery.objects.create(user=self.user, micro_skill=self.micro)
        with self.assertRaises(IntegrityError), transaction.atomic():
            UserMicroSkillMastery.objects.create(user=self.user, micro_skill=self.micro)
        for value in [-.01, 1.01, float('nan')]:
            with self.assertRaises(IntegrityError), transaction.atomic():
                UserMicroSkillMastery.objects.filter(user=self.user).update(p_l=value)

    def event(self, status='open', **kw):
        return StruggleEvent.objects.create(student=self.user, class_ref=self.cls, skill=self.skill,
            micro_skill=self.micro, trigger='repeated_error', source='server_detected', status=status, **kw)

    def test_partial_unique_all_active_states_and_closed_history(self):
        original = self.event()
        for status in ['open','seen','drafting','in_review','released']:
            with self.assertRaises(IntegrityError), transaction.atomic(): self.event(status)
        self.event('resolved'); self.event('dismissed')
        original.status='resolved'; original.save()
        self.event()

    def test_struggle_event_id_is_unique(self):
        import uuid
        event_id=uuid.uuid4(); self.event('resolved', event_id=event_id)
        with self.assertRaises(IntegrityError), transaction.atomic(): self.event('dismissed', event_id=event_id)

    def test_job_retry_limit_and_independent_json_defaults(self):
        with self.assertRaises(IntegrityError), transaction.atomic(): AIDraftJob.objects.create(kind='tiered_pool', attempts=4)
        a=AIDraftJob(kind='tiered_pool'); b=AIDraftJob(kind='tiered_pool')
        a.payload['test']=1; self.assertEqual(b.payload,{})

    def test_existing_defaults_remain_nonadaptive(self):
        quest=QuestLine.objects.create(skill=self.skill, name='Existing')
        problem=Problem.objects.create(quest=quest,text='Existing')
        step=ScaffoldedStep.objects.create(problem=problem,skill=self.skill,step_order=1,expected_regex='1')
        self.assertEqual(quest.delivery_mode,'fixed'); self.assertFalse(self.cls.adaptive_engine_enabled)
        self.assertEqual(problem.difficulty_tier,'medium'); self.assertEqual(problem.visual_widget_config,{})
        self.assertIsNone(step.micro_skill_id); self.assertEqual(step.answer_spec,{})

    def test_invalid_problem_tier_is_rejected(self):
        quest=QuestLine.objects.create(skill=self.skill,name='Q')
        with self.assertRaises(IntegrityError), transaction.atomic(): Problem.objects.create(quest=quest,text='Q',difficulty_tier='unknown')


class MicroSkillBackfillTests(TransactionTestCase):
    def test_conflicting_parent_tags_and_families_are_not_guessed(self):
        module=importlib.import_module('sinag_core.migrations.0042_backfill_microskills')
        a=Skill.objects.create(name='A',grade_level=7,term_number=1)
        b=Skill.objects.create(name='B',grade_level=7,term_number=1)
        quest=QuestLine.objects.create(skill=a,name='Q')
        problem=Problem.objects.create(quest=quest,text='Q')
        for i,skill in enumerate([a,b]):
            ScaffoldedStep.objects.create(problem=problem,skill=skill,step_order=i,expected_regex='1',
                assessment_metadata={'subskill_id':'g7_t1_polygons_classify_regular','family_id':f'family-{i}'})
        class Editor: pass
        editor=Editor(); editor.connection=connection
        module.backfill(apps,editor)
        self.assertFalse(MicroSkill.objects.exists())
        self.assertFalse(ScaffoldedStep.objects.filter(micro_skill__isnull=False).exists())
        problem.refresh_from_db(); self.assertEqual(problem.family_id,'')

    def test_migration_preserves_metadata_skips_ambiguous_tags_and_is_idempotent(self):
        executor=MigrationExecutor(connection)
        executor.migrate([('sinag_core','0041_visual_widget_config')])
        try:
            historical = executor.loader.project_state([('sinag_core','0041_visual_widget_config')]).apps
            Skill, QuestLine, Problem, ScaffoldedStep, MicroSkill = [historical.get_model('sinag_core', name) for name in ['Skill','QuestLine','Problem','ScaffoldedStep','MicroSkill']]
            skill=Skill.objects.create(name='A',grade_level=7,term_number=1)
            quest=QuestLine.objects.create(skill=skill,name='A')
            problem=Problem.objects.create(quest=quest,text='A')
            meta={'subskill_id':'g7_t1_polygons_classify_regular','family_id':'polygon-a','review_fingerprint':'preserved'}
            good=ScaffoldedStep.objects.create(problem=problem,skill=skill,step_order=1,expected_regex='1',assessment_metadata=meta)
            bad=ScaffoldedStep.objects.create(problem=problem,skill=skill,step_order=2,expected_regex='1',assessment_metadata={'subskill_id':'addition'})
            mismatch=ScaffoldedStep.objects.create(problem=problem,skill=skill,step_order=3,expected_regex='1',assessment_metadata={'subskill_id':'g8_t1_polygons_name_sides'})
            executor=MigrationExecutor(connection); executor.migrate([('sinag_core','0042_backfill_microskills')])
            good.refresh_from_db(); bad.refresh_from_db(); mismatch.refresh_from_db(); problem.refresh_from_db()
            self.assertIsNotNone(good.micro_skill_id); self.assertFalse(good.micro_skill.is_active)
            self.assertEqual(good.assessment_metadata,meta); self.assertEqual(problem.family_id,'polygon-a')
            self.assertIsNone(bad.micro_skill_id); self.assertIsNone(mismatch.micro_skill_id)
            module=importlib.import_module('sinag_core.migrations.0042_backfill_microskills')
            class Editor: pass
            editor=Editor();editor.connection=connection
            module.backfill(historical,editor); self.assertEqual(MicroSkill.objects.count(),1)
        finally:
            restore = MigrationExecutor(connection)
            restore.migrate(restore.loader.graph.leaf_nodes())

class MicroSkillCatalogueTests(TestCase):
    def setUp(self):
        import json, tempfile
        from pathlib import Path
        from sinag_core.management.commands.seed_microskills import CATALOGUE
        self.catalogue = json.loads(CATALOGUE.read_text(encoding='utf-8'))
        self.rows = self.catalogue['micro_skills']
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / 'mapping.json'
        self.mapping = {}
        for row in self.rows:
            key = row['topic_key']
            if key not in self.mapping:
                self.mapping[key] = str(Skill.objects.create(name=row['parent_topic'], grade_level=row['grade_level'], term_number=row['term_number']).pk)
        self.path.write_text(json.dumps(self.mapping), encoding='utf-8')

    def test_catalogue_coverage_provenance_and_local_source_integrity(self):
        import hashlib
        from pathlib import Path
        from collections import Counter
        self.assertEqual(len(self.rows), len({r['code'] for r in self.rows}))
        counts = Counter(r['topic_key'] for r in self.rows)
        self.assertEqual(len(counts), 69)
        self.assertTrue(all(4 <= n <= 8 for n in counts.values()))
        for r in self.rows:
            self.assertTrue(r['is_active'])
            self.assertIsNone(r['deped_code'])
            self.assertEqual(r['provenance']['authorship'], 'SINAG')
            self.assertTrue(r['provenance']['pdf_pages'])
            self.assertIn('teacher review pending', r['description'])
        base = Path(__file__).resolve().parents[1] / 'rag_engine' / 'curriculum_data'
        for source in self.catalogue['sources'].values():
            self.assertEqual(hashlib.sha256((base / source['file']).read_bytes()).hexdigest(), source['sha256'])

    def test_dry_run_then_idempotent_active_import(self):
        from django.core.management import call_command
        call_command('seed_microskills', mapping=str(self.path))
        self.assertEqual(MicroSkill.objects.count(), 0)
        call_command('seed_microskills', mapping=str(self.path), apply=True)
        ids = set(MicroSkill.objects.values_list('pk', flat=True))
        call_command('seed_microskills', mapping=str(self.path), apply=True)
        self.assertEqual(ids, set(MicroSkill.objects.values_list('pk', flat=True)))
        self.assertEqual(MicroSkill.objects.filter(is_active=True).count(), 276)

    def test_parent_mismatch_fails_without_partial_writes(self):
        from django.core.management import call_command, CommandError
        Skill.objects.filter(pk=list(self.mapping.values())[-1]).update(term_number=1)
        with self.assertRaises(CommandError):
            call_command('seed_microskills', mapping=str(self.path), apply=True)
        self.assertEqual(MicroSkill.objects.count(), 0)

    def test_existing_code_cannot_be_reparented(self):
        from django.core.management import call_command, CommandError
        row = self.rows[0]
        other = Skill.objects.create(name='Other', grade_level=7, term_number=1)
        MicroSkill.objects.create(code=row['code'], skill=other, name='Existing')
        with self.assertRaises(CommandError):
            call_command('seed_microskills', mapping=str(self.path), apply=True)
        self.assertEqual(MicroSkill.objects.count(), 1)
        self.assertEqual(MicroSkill.objects.get().skill_id, other.pk)

    def test_incomplete_mapping_is_rejected(self):
        import json
        from django.core.management import call_command, CommandError
        self.path.write_text(json.dumps({}), encoding='utf-8')
        with self.assertRaises(CommandError):
            call_command('seed_microskills', mapping=str(self.path), apply=True)
        self.assertFalse(MicroSkill.objects.exists())
