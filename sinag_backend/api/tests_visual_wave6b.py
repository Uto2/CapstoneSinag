"""Specialized publication, redaction, replay and invalid-answer credit boundaries."""
import copy
import json
import uuid
from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APITestCase
from rest_framework.exceptions import ValidationError
from .tests_visual_wave6 import DATA,VECTORS
from . import tests_visual_engine
from .widget_schema import validate_widget,validate_answer_spec
from sinag_core.models import ScaffoldedStep

KINDS=['arc','sector','trig_ratio','tree_outcomes','venn_regions','dimension','net_match']
def spec_for(kind):return next(v['spec'] for v in VECTORS if v['spec']['kind']==kind and not v.get('error'))

class SpecializedSchemaTests(SimpleTestCase):
    def test_scene_answer_mismatches_are_rejected(self):
        for name,spec in [
            ('outcome_grid',{'kind':'table_cells','expected':{'rows':[[2,0],[0,1]]}}),
            ('outcome_grid',{'kind':'table_cells','expected':{'rows':[[1,0]]}}),
            ('venn_regions',{'kind':'venn_regions','expected':{'set_count':2,'regions':[1]}}),
            ('dimension',{'kind':'dimension','expected':{'solid':'sphere','dimensions':{'radius':2}}}),
            ('trig_angle',{'kind':'angle','expected':{'degrees':180}}),
            ('circle_angle',{'kind':'angle','expected':{'degrees':270}}),
        ]:
            with self.subTest(name=name),self.assertRaises(ValidationError):validate_answer_spec(spec,DATA['examples'][name])

    def test_specialized_aliases_and_frequency_counts_publish(self):
        for name,expected in [('circle_angle',{'degrees':45}),('trig_angle',{'degrees':30}),('outcome_grid',{'rows':[[1,0],[0,1]]})]:
            c=DATA['examples'][name];validate_widget(c);validate_answer_spec({'kind':c['response_kind'],'expected':expected},c)
        c=copy.deepcopy(DATA['examples']['outcome_grid']);c['outcome_grid']['selection']='frequency'
        validate_answer_spec({'kind':'table_cells','expected':{'rows':[[4,3],[7,2]]}},c)

    def test_probability_depth_and_cycles_are_bounded(self):
        c=copy.deepcopy(DATA['examples']['tree_outcomes'])
        c['tree']['branches']=[{'id':f'b{i}','parent':f'b{i-1}' if i else None,'label':str(i),'probability':.5} for i in range(5)]
        with self.assertRaises(ValidationError):validate_widget(c)
        c['tree']['branches']=c['tree']['branches'][:4];validate_widget(c)

class SpecializedSubmissionTests(APITestCase):
    setUp=tests_visual_engine.VisualSubmissionTests.setUp
    approve=tests_visual_engine.VisualSubmissionTests.approve
    start=tests_visual_engine.VisualSubmissionTests.start
    event=tests_visual_engine.VisualSubmissionTests.event
    submit=tests_visual_engine.VisualSubmissionTests.submit

    def pool(self,kind):
        spec=spec_for(kind)
        self.quest.problems.update(visual_widget_config=DATA['examples'][kind],widget_schema_version=1)
        ScaffoldedStep.objects.filter(problem__quest=self.quest).update(step_type='widget',answer_spec=spec,expected_regex='__widget__',expected_display='')
        self.approve();return spec

    def check_fixed_kind(self,kind):
        spec=self.pool(kind)
        self.quest.delivery_mode='fixed';self.quest.save();run=self.start()
        payload={'event_id':str(uuid.uuid4()),'occurred_at':timezone.now().isoformat(),'attempt_id':str(run.pk),'completion_item_id':str(self.activity.pk),'step_id':run.step_ids[0],'answer':json.dumps(spec['expected'])}
        result=self.submit(payload);self.assertEqual(result.status_code,200,result.data);self.assertTrue(result.data['is_correct'])
        count=run.interactions.count();self.assertEqual(self.submit(payload).status_code,200);self.assertEqual(run.interactions.count(),count)

    def test_adaptive_probability_redacts_answers_and_rejects_forged_paths(self):
        spec=self.pool('tree_outcomes');run=self.start()
        pack=self.client.get(f'/api/v1/quests/{self.quest.pk}/adaptive-pack/',{'attempt_id':str(run.pk)})
        self.assertEqual(pack.status_code,200,pack.data)
        for step in pack.data['steps']:self.assertNotIn('answer_spec',step);self.assertEqual(step['answer_key']['hashes'],[])
        forged={**spec['expected'],'outcomes':[{'path':['missing'],'probability':1}]}
        response=self.submit(self.event(run,json.dumps(forged)))
        self.assertEqual(response.status_code,400,response.data);self.assertFalse(run.interactions.exists())
        response=self.submit(self.event(run,json.dumps(spec['expected'])))
        self.assertEqual(response.status_code,200,response.data);self.assertTrue(response.data['is_correct'])

    def test_wrong_venn_regions_are_not_correct_answers(self):
        self.pool('venn_regions');run=self.start()
        response=self.submit(self.event(run,json.dumps({'set_count':3,'regions':[1]})))
        self.assertEqual(response.status_code,200,response.data);self.assertFalse(response.data['is_correct'])

def fixed_case(kind):
    def test(self):self.check_fixed_kind(kind)
    return test
for kind in KINDS:
    setattr(SpecializedSubmissionTests,'test_fixed_'+kind+'_grade_and_replay',fixed_case(kind))
