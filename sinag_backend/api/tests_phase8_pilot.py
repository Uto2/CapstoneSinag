"""Integrated local pilot acceptance. Only provider responses are mocked.

No mastery values, event eligibility, finalization or rewards are patched.
HTTP requests run through real permissions, grading, workers and review actions.
"""
import io
import json
import tempfile
from pathlib import Path
from uuid import uuid4
from unittest.mock import patch
from django.core.management import call_command
from django.db import connection
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITransactionTestCase
from sinag_core.models import (School, SinagUser, Class, Enrollment, Skill, MicroSkill,
    LessonModule, LessonItem, QuestAttempt, ScaffoldedStep, AIDraftJob, LessonReviewQueue,
    StruggleEvent, UserMastery, UserMicroSkillMastery, RewardLedger, RemediationPlan)
from .pilot_setup import seed_catalogue, activate_pilot
from .tiered_pools import SCHEMA
from .reporting import attempt_report
from bkt_engine.adaptive import fast_track_gate


class PhaseEightPilotAcceptanceTests(APITransactionTestCase):
    def api(self, method, path, body=None, expected=200):
        response = getattr(self.client, method)('/api/v1/'+path, body or {}, format='json')
        self.assertEqual(response.status_code, expected, getattr(response, 'data', None))
        return response.data

    def module(self, skill, title):
        return LessonModule.objects.create(class_ref=self.classroom, skill=skill, title=title, is_published=True)

    def visual_pool(self, skill, mode):
        micro = skill.micro_skills.filter(is_active=True).first()
        problems = []
        for t, tier in enumerate(['easy', 'medium', 'hard']):
            for i in range(3):
                answer = 30+t*20+i*5
                config = {'schema_version':1, 'mode':mode,
                    'accessibility':{'alt_text':'Construct the requested angle.' if mode=='geometry' else 'Enter the percentage value.', 'numeric_fallback':True}}
                spec = {'kind':'expression','expected':str(answer)}
                if mode=='geometry':
                    config['response_kind']='angle';spec={'kind':'angle','expected':{'degrees':answer}}
                else:
                    config['keypad_layout']='basic'
                problems.append({'problem_text':f'Construct an angle measuring {answer} degrees.' if mode=='geometry' else f'What is {answer}% of 100?',
                    'difficulty_tier':tier, 'family_id':f'pilot-{mode}-{tier}-{i}', 'visual_widget_config':config,
                    'direct_step':{'instruction':'Enter or construct the requested value.','step_type':'widget',
                        'micro_skill_code':micro.code,'answer_plain':'','answer_spec':spec,'fallback':{'answer_plain':str(answer)}},
                    'scaffold_steps':[{'instruction':'Read the numerical value in the question.','step_type':'text_input',
                        'micro_skill_code':micro.code,'answer_plain':str(answer)}]})
        return {'schema':SCHEMA,'quest_name':f'Pilot {mode}','skill_id':str(skill.pk),'per_tier':3,'problems':problems}

    def draft_visual(self, skill, mode):
        module = self.module(skill, f'Visual {mode}')
        self.client.force_authenticate(self.teacher)
        request = self.api('post','teacher/tiered-pools/',{'class_id':str(self.classroom.pk),
            'skill_id':str(skill.pk),'module_id':str(module.pk),'per_tier':3,'visual_mode':mode,'request_id':str(uuid4())},202)
        def provider(*args, **kwargs):
            self.assertFalse(connection.in_atomic_block)
            return self.visual_pool(skill, mode)
        with patch('rag_engine.utils.generate_tiered_pool',side_effect=provider):
            call_command('process_ai_jobs',limit=1,stdout=io.StringIO())
        job = AIDraftJob.objects.get(pk=request['job_id'])
        self.assertEqual(job.status,'succeeded',job.last_error)
        queue = LessonReviewQueue.objects.get(pk=job.payload['queue_id'])
        self.assertEqual(queue.status,'in_review')
        result = self.api('post',f'teacher/review-queue/{queue.pk}/approve/')
        return LessonItem.objects.get(module=module,quest_id=result['quest_id'])

    def start(self, student, item=None, assignment=None):
        self.client.force_authenticate(student)
        quest_id = item.quest_id if item else assignment.quest_id
        context = {'completion_item_id':str(item.pk)} if item else {'assignment_id':str(assignment.pk)}
        data = self.api('post',f'quests/{quest_id}/start/',context)
        return QuestAttempt.objects.get(pk=data['attempt_id']), context

    def answer(self, run, context, correct=True):
        run.refresh_from_db()
        step = ScaffoldedStep.objects.get(pk=run.adaptive_state['next_step_id'])
        answer = step.expected_display
        if step.step_type=='widget':
            expected = step.answer_spec['expected']
            answer = json.dumps(expected) if isinstance(expected,(dict,list)) else expected
        wrong = json.dumps({'degrees':175}) if step.step_type=='widget' and step.answer_spec['kind']=='angle' else '-999'
        payload = {**context, 'attempt_id':str(run.pk),'step_id':str(step.pk),'event_id':str(uuid4()),
            'occurred_at':timezone.now().isoformat(),'answer':answer if correct else wrong}
        result = self.api('post','bkt/interaction/',payload)
        self.assertEqual(result['is_correct'],correct)
        # Transport replay must never multiply credit, evidence or rewards.
        self.assertEqual(self.api('post','bkt/interaction/',payload),result)
        return result

    def finish(self, run, context, correct=True):
        result = None
        for _ in range(40):
            run.refresh_from_db()
            if run.state=='finalized':
                return result
            result = self.answer(run,context,correct)
        self.fail('Attempt did not terminate within the bounded pilot pool.')

    def test_complete_local_pilot_lifecycle(self):
        school = School.objects.create(name='Disposable pilot',school_code='P8')
        self.teacher = SinagUser.objects.create_user(username='pilot-teacher',role='teacher',school=school)
        students = [SinagUser.objects.create_user(username=f'pilot-student-{i}',role='student',school=school) for i in range(2)]
        reviewer = SinagUser.objects.create_user(username='pilot-app-admin',role='admin',is_superuser=True)
        self.classroom = Class.objects.create(name='Pilot',invite_code='PILOT8',grade_level=7,teacher=self.teacher,
            adaptive_engine_enabled=False,struggle_alerts_enabled=False)
        for student in students:Enrollment.objects.create(student=student,enrolled_class=self.classroom)
        self.client.force_authenticate(students[0])
        self.api('patch',f'classes/{self.classroom.pk}/',{'adaptive_engine_enabled':True},403)
        self.client.force_authenticate(self.teacher)
        enabled = self.api('patch',f'classes/{self.classroom.pk}/',{'adaptive_engine_enabled':True,'struggle_alerts_enabled':True})
        self.assertTrue(enabled['adaptive_engine_enabled']);self.assertTrue(enabled['struggle_alerts_enabled'])
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parents[1]/'dist') as directory, override_settings(SETTINGS_MODULE='backend_core.local_preview_settings'):
            mapping = seed_catalogue(directory)
            self.assertEqual(len(mapping),69)
            core, release = activate_pilot(directory,reviewer)
            self.assertEqual(release.status,'active')
            exported = json.loads((Path(directory)/'release-2/g7_t1.sinagpack').read_text())
            self.assertEqual(len(exported['topics'][0]['steps']),22)
        module = self.module(core.skill,'Core pilot')
        item_id = self.api('post',f'modules/{module.pk}/add-core-practice/')['id']
        self.api('patch',f'items/{item_id}/toggle-publish/')
        item = LessonItem.objects.get(pk=item_id)
        geometry = self.draft_visual(core.skill,'geometry')
        percentages = Skill.objects.get(name='Percentages',grade_level=7)
        math_input = self.draft_visual(percentages,'math_input')
        # Actual topic prerequisite, not fabricated module/item completion.
        child = Skill.objects.get(name='Polygon angles',grade_level=7)
        self.api('put',f'classes/{self.classroom.pk}/skill-prerequisites/',{'edges':[
            {'skill_id':str(child.pk),'required_skill_id':str(core.skill_id)}]})
        self.client.force_authenticate(students[0])
        grants = self.api('get','content/core-pool/grants/')['grants']
        grant = next(g for g in grants if g['quest_id']==str(core.pk))
        self.assertEqual(grant['owner_id'],str(students[0].pk));self.assertEqual(grant['release'],2)
        self.assertNotIn('steps',grant)
        envelope = {'attempt_id':str(uuid4()),'event_id':str(uuid4()),'quest_id':str(core.pk),
            'completion_item_id':str(item.pk),'release':2,'client_started_at':timezone.now().isoformat()}
        self.api('post','adaptive/offline-attempts/',envelope,201)
        self.api('post','adaptive/offline-attempts/',envelope)
        run = QuestAttempt.objects.get(pk=envelope['attempt_id'])
        self.assertEqual(run.origin,'offline_started')
        result = self.finish(run,{'completion_item_id':str(item.pk)})
        run.refresh_from_db();mastery=UserMastery.objects.get(user=students[0],skill=core.skill)
        self.assertEqual(run.terminal_reason,'fast_track')
        state=run.adaptive_state
        self.assertTrue(fast_track_gate(mastery.p_l,state['eligible_observations'],state['hard_independent_correct'],
            len(state['eligible_families']),state['last_correct'],state['served_direct']))
        self.assertIn(str(child.pk),result['unlocked_skill_ids'])
        self.assertGreater(attempt_report(run)['rewards']['bonus_xp'],0)
        self.assertEqual(RewardLedger.objects.filter(user=students[0],kind='mastery_bonus').count(),1)
        self.assertTrue(all(i.evidence_audit['origin']=='offline_started' for i in run.interactions.all()))
        for visual in [math_input,geometry]:
            visual_run, context = self.start(students[0],item=visual)
            pack = self.api('get',f'quests/{visual.quest_id}/adaptive-pack/',{**context,'attempt_id':str(visual_run.pk)})
            self.assertNotIn('answer_spec',json.dumps(pack))
            self.finish(visual_run,context)
            self.assertTrue(visual_run.interactions.filter(step__step_type='widget',is_correct=True).exists())
        # New learner's actual wrong answers trigger and finalize the handoff.
        weak_run, context = self.start(students[1],item=geometry)
        with patch('rag_engine.utils.generate_microskill_remediation') as no_inline_ai:
            self.finish(weak_run,context,correct=False)
            no_inline_ai.assert_not_called()
        event = StruggleEvent.objects.get(student=students[1],attempt=weak_run)
        self.assertIn(event.trigger,['repeated_error','scaffold_exhausted','struggle_handoff'])
        self.assertTrue(AIDraftJob.objects.filter(struggle_event=event).exists())
        def remediation(**kwargs):
            self.assertFalse(connection.in_atomic_block)
            def question(n, scaffold):
                steps=[{'instruction':'Give the missing complementary angle.','answer_plain':str(90-n)}]
                if scaffold:steps.insert(0,{'instruction':'What is the sum of complementary angles?','answer_plain':'90'})
                return {'problem_text':f'A fresh complementary pair has an angle of {n} degrees. Find the other angle.','steps':steps}
            return {'explanation':'Complementary angles sum to 90 degrees.',
                'practice':{'quest_name':'Guided complements','problems':[question(n,True) for n in [11,17,23,29]]},
                'followup':{'quest_name':'Independent transfer','problems':[question(37,False)]}}
        with patch('rag_engine.utils.generate_microskill_remediation',side_effect=remediation):
            call_command('process_ai_jobs',limit=10,stdout=io.StringIO())
        job=AIDraftJob.objects.get(struggle_event=event);self.assertEqual(job.status,'succeeded',job.last_error)
        event.refresh_from_db();plan=RemediationPlan.objects.get(pk=event.remediation_plan_id)
        self.client.force_authenticate(self.teacher)
        drafts=list(LessonReviewQueue.objects.filter(template__remediation=plan).select_related('template'))
        self.assertEqual(len(drafts),2)
        for draft in drafts:
            self.assertEqual(draft.status,'in_review')
            payload=draft.template.content_payload
            if draft.template.purpose=='practice':payload['concept_refresher']='## Teacher-reviewed refresher\nSubtract the known angle from 90 degrees.'
            self.api('patch',f'teacher/review-queue/{draft.pk}/update-content/',{'content_payload':payload})
            self.api('post',f'teacher/review-queue/{draft.pk}/approve/')
        self.api('post',f'remediations/{plan.pk}/release/')
        plan.refresh_from_db()
        practice,context=self.start(students[1],assignment=plan.practice_assignment)
        self.finish(practice,context)
        self.assertFalse(practice.interactions.filter(mastery_eligible=True).exists())
        followup,context=self.start(students[1],assignment=plan.followup_assignment)
        final=self.finish(followup,context)
        self.assertTrue(final['mastery_eligible'])
        event.refresh_from_db();self.assertEqual(event.status,'resolved')
        self.assertGreaterEqual(UserMicroSkillMastery.objects.get(user=students[1],micro_skill=event.micro_skill).p_l,.70)
