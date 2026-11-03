import json
import uuid
from pathlib import Path
from django.test import SimpleTestCase
from rest_framework.exceptions import ValidationError
from .widget_schema import validate_widget, validate_answer_spec
from .visual_grading import grade_visual
from .grading import grade_answer
from rest_framework.test import APITestCase
from . import tests_visual_engine
from sinag_core.models import ScaffoldedStep, QuestAssignment

ROOT=Path(__file__).resolve().parents[2]
DATA=json.loads((ROOT/'sinag_shared/adaptive/widget_vectors.json').read_text(encoding='utf-8'))
VECTORS=json.loads((ROOT/'sinag_shared/adaptive/grader_vectors.json').read_text(encoding='utf-8'))['cases']

class Wave6SchemaTests(SimpleTestCase):
    def test_presentation_contract_vectors(self):
        for c in DATA['cases']:
            with self.subTest(case=c['id']):
                if c['valid']:self.assertEqual(validate_widget(c['config']),c['config'])
                else:
                    with self.assertRaises(ValidationError):validate_widget(c['config'])

    def test_kind_must_match_mode_at_publication(self):
        from verification_engine.publication import normalized_payload
        for kind,config in DATA['examples'].items():
            if kind in ['circle_angle','trig_angle','outcome_grid']:continue
            if kind.startswith('chart_') and kind!='chart_complete':continue
            spec=next(v['spec'] for v in VECTORS if v['spec']['kind']==kind and not v.get('error'))
            validate_answer_spec(spec,config)
            body={'quest_name':'Visual activity','problem_text':'Use the diagram','visual_widget_config':config,'steps':[{'step_type':'widget','answer_spec':spec}]}
            self.assertEqual(normalized_payload(body)['steps'][0]['answer_spec'],spec)
            with self.assertRaises(ValidationError):normalized_payload({**body,'steps':[{'step_type':'widget','answer_spec':{'kind':'expression','expected':'1'}}]})

    def test_bounded_structured_answers_keep_text_limits(self):
        values=[round(i*.123456789,9) for i in range(40)]
        spec={'kind':'chart_complete','expected':{'values':values}}
        raw=json.dumps(spec['expected']);self.assertGreater(len(raw),128)
        correct,normalized=grade_answer('__widget__',raw,step_type='widget',answer_spec=spec)
        self.assertTrue(correct);self.assertEqual(json.loads(normalized),spec['expected'])
        with self.assertRaises(ValueError):grade_answer('1','1'*129)
        with self.assertRaises(ValueError):grade_visual(' '*8193,spec)
        with self.assertRaises(ValueError):grade_visual('{"values":[NaN]}',spec)

class Wave6SubmissionTests(APITestCase):
    setUp=tests_visual_engine.VisualSubmissionTests.setUp
    approve=tests_visual_engine.VisualSubmissionTests.approve
    start=tests_visual_engine.VisualSubmissionTests.start
    event=tests_visual_engine.VisualSubmissionTests.event
    submit=tests_visual_engine.VisualSubmissionTests.submit
    def spatial_pool(self,kind='polygon'):
        config=DATA['examples'][kind]
        spec=next(v['spec'] for v in VECTORS if v['spec']['kind']==kind and not v.get('error'))
        self.quest.problems.update(visual_widget_config=config,widget_schema_version=1)
        ScaffoldedStep.objects.filter(problem__quest=self.quest).update(step_type='widget',answer_spec=spec,expected_regex='__widget__',expected_display='')
        self.approve();return spec

    def test_adaptive_structured_grade_redaction_and_replay(self):
        spec=self.spatial_pool();run=self.start()
        pack=self.client.get(f'/api/v1/quests/{self.quest.pk}/adaptive-pack/',{'attempt_id':str(run.pk)})
        self.assertEqual(pack.status_code,200,pack.data)
        for row in pack.data['steps']:
            self.assertNotIn('answer_spec',row);self.assertEqual(row['answer_key']['hashes'],[])
        event=self.event(run,json.dumps(spec['expected']));response=self.submit(event)
        self.assertEqual(response.status_code,200,response.data);self.assertTrue(response.data['is_correct'])
        count=run.interactions.count();repeat=self.submit(event)
        self.assertEqual(repeat.status_code,200,repeat.data);self.assertEqual(run.interactions.count(),count)

    def test_invalid_shape_has_no_credit_and_practice_spec_is_available(self):
        self.spatial_pool('line');QuestAssignment.objects.filter(quest=self.quest,class_ref=self.classroom).update(mode='practice');run=self.start()
        response=self.submit(self.event(run,'{"points":[[1,1],[1,1]]}'))
        self.assertEqual(response.status_code,400,response.data);self.assertFalse(run.interactions.exists())
        pack=self.client.get(f'/api/v1/quests/{self.quest.pk}/adaptive-pack/',{'attempt_id':str(run.pk)})
        self.assertEqual(pack.status_code,200,pack.data);self.assertEqual(pack.data['steps'][0]['answer_spec']['kind'],'line')

    def test_fixed_structured_answer_longer_than_128_is_persisted(self):
        from django.utils import timezone
        spec=self.spatial_pool('chart_complete');values=[round(i*.123456789,9) for i in range(40)];spec['expected']={'values':values}
        config={**DATA['examples']['chart_complete'],'chart':{'type':'bar','labels':[str(i) for i in range(40)],'values':values}}
        self.quest.problems.update(visual_widget_config=config)
        ScaffoldedStep.objects.filter(problem__quest=self.quest).update(answer_spec=spec)
        self.approve();self.quest.delivery_mode='fixed';self.quest.save();run=self.start()
        response=self.submit({'event_id':str(uuid.uuid4()),'occurred_at':timezone.now().isoformat(),'attempt_id':str(run.pk),'completion_item_id':str(self.activity.pk),'step_id':run.step_ids[0],'answer':json.dumps(spec['expected'])})
        self.assertEqual(response.status_code,200,response.data);self.assertTrue(response.data['is_correct']);self.assertGreater(len(run.interactions.get().normalized_answer),128)
