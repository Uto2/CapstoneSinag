import json
from pathlib import Path
from django.test import SimpleTestCase
from rest_framework.test import APITestCase
from rest_framework.exceptions import ValidationError
from .visual_grading import grade_visual as grade_expression
from .widget_schema import validate_widget,validate_answer_spec,sanitize_latex
from . import tests_adaptive_bkt
from sinag_core.models import ScaffoldedStep,QuestAssignment

CONFIG={'schema_version':1,'mode':'math_input','keypad_layout':'fractions','accessibility':{'alt_text':'Enter a fraction','numeric_fallback':True}}
SPEC={'kind':'expression','expected':'1/2'}

class VisualGrammarTests(SimpleTestCase):
    def test_shared_expression_vectors(self):
        vectors=json.loads((Path(__file__).resolve().parents[2]/'sinag_shared/adaptive/grader_vectors.json').read_text(encoding='utf-8'))
        for c in vectors['cases']:
            with self.subTest(case=c['id']):
                if c.get('error'):
                    with self.assertRaises(ValueError):grade_expression(c['answer'],c['spec'])
                else:self.assertEqual(grade_expression(c['answer'],c['spec']),c['correct'])

    def test_widget_schema_and_latex_denylist(self):
        self.assertEqual(validate_widget(CONFIG),CONFIG);validate_answer_spec(SPEC)
        for value in [{**CONFIG,'expected':'2'},{**CONFIG,'mode':'geometry'},{**CONFIG,'accessibility':{'alt_text':'x','numeric_fallback':False}},{**CONFIG,'keypad_layout':'admin'}]:
            with self.assertRaises(ValidationError):validate_widget(value)
        for command in ['href','url','includegraphics','htmlClass','htmlStyle','gdef','newcommand']:
            with self.assertRaises(ValidationError):sanitize_latex('\\'+command+'{x}{y}')
        self.assertEqual(sanitize_latex(r'\frac{1}{2}'),r'\frac{1}{2}')
        from verification_engine.publication import validated_lesson
        self.assertEqual(len(validated_lesson('Long existing lesson', {'text':'a'*30000})[1]['text']),30000)
        for spec in [{**SPEC,'tolerance':1},{**SPEC,'expected':'x/y'},{**SPEC,'script':'execute'}]:
            with self.assertRaises(ValidationError):validate_answer_spec(spec)

    def test_publication_rejects_unsafe_latex_and_requires_spec(self):
        from verification_engine.publication import normalized_payload
        base={'quest_name':'Fractions','problem_text':'Write one half.','visual_widget_config':CONFIG,'steps':[{'step_type':'widget','instruction':'Enter one half.','answer_spec':SPEC}]}
        result=normalized_payload(base);self.assertEqual(result['steps'][0]['answer_spec'],SPEC)
        for field in ['problem_text','quest_name']:
            with self.assertRaises(ValidationError):normalized_payload({**base,field:r'\href{https://bad.example}{click}'})
        with self.assertRaises(ValidationError):normalized_payload({**base,'steps':[{'step_type':'widget','answer_spec':{'kind':'expression','expected':'open(1)'}}]})

class VisualSubmissionTests(APITestCase):
    setUp=tests_adaptive_bkt.AdaptiveEndpointTests.setUp
    approve=tests_adaptive_bkt.AdaptiveEndpointTests.approve
    start=tests_adaptive_bkt.AdaptiveEndpointTests.start
    event=tests_adaptive_bkt.AdaptiveEndpointTests.event
    submit=tests_adaptive_bkt.AdaptiveEndpointTests.submit

    def widget_pool(self):
        self.quest.problems.update(visual_widget_config=CONFIG,widget_schema_version=1)
        ScaffoldedStep.objects.filter(problem__quest=self.quest).update(step_type='widget',answer_spec=SPEC,expected_regex='__widget__',expected_display='1/2')
        self.approve()

    def test_server_grading_and_assessment_pack_redaction(self):
        self.widget_pool();run=self.start()
        response=self.client.get(f'/api/v1/quests/{self.quest.pk}/adaptive-pack/',{'attempt_id':str(run.pk)})
        self.assertEqual(response.status_code,200,response.data)
        for step in response.data['steps']:
            self.assertEqual(step['widget_config'],CONFIG)
            self.assertNotIn('answer_spec',step);self.assertNotIn('expected_display',step)
            self.assertEqual(step['answer_key']['hashes'],[])
        response=self.submit(self.event(run,'2/4'));self.assertEqual(response.status_code,200,response.data);self.assertTrue(response.data['is_correct'])
        self.assertTrue(response.data['mastery_eligible'])

    def test_practice_pack_spec_and_unsupported_input_awards_nothing(self):
        self.widget_pool();QuestAssignment.objects.filter(quest=self.quest,class_ref=self.classroom).update(mode='practice')
        run=self.start();response=self.client.get(f'/api/v1/quests/{self.quest.pk}/adaptive-pack/',{'attempt_id':str(run.pk)})
        self.assertEqual(response.status_code,200,response.data);self.assertEqual(response.data['steps'][0]['answer_spec'],SPEC)
        response=self.submit(self.event(run,'1/0'));self.assertEqual(response.status_code,400,response.data)
        self.assertFalse(run.interactions.exists())

    def test_snapshot_and_review_integrity_cover_widget_answers(self):
        from .completion import quest_snapshot,content_version
        from .assessment_policy import reviewed_exclusion
        self.widget_pool();before=quest_snapshot(self.quest);version=content_version(before)
        self.step.refresh_from_db();self.step.answer_spec={**SPEC,'expected':'3/4'};self.step.save()
        after=quest_snapshot(self.quest);self.assertNotEqual(version,content_version(after))
        changed=next(r for r in after if r['id']==self.step.pk)
        self.assertEqual(reviewed_exclusion(changed,self.teacher.pk),'unreviewed_assessment')

    def test_widget_without_config_cannot_start(self):
        from .completion import quest_snapshot
        self.widget_pool();self.quest.problems.update(visual_widget_config={})
        with self.assertRaises(ValidationError):quest_snapshot(self.quest)

    def test_fixed_widget_uses_same_grader(self):
        self.widget_pool();self.quest.delivery_mode='fixed';self.quest.save();run=self.start()
        response=self.submit({'event_id':str(__import__('uuid').uuid4()),'occurred_at':__import__('django.utils.timezone',fromlist=['now']).now().isoformat(),'attempt_id':str(run.pk),'completion_item_id':str(self.activity.pk),'step_id':run.step_ids[0],'answer':'0.5'})
        self.assertEqual(response.status_code,200,response.data);self.assertTrue(response.data['is_correct'])
