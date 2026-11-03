import copy
import json
from datetime import timedelta
from types import SimpleNamespace
from unittest import skipUnless
from unittest.mock import patch,MagicMock
from uuid import uuid4
from concurrent.futures import ThreadPoolExecutor
from django.db import connection,close_old_connections,transaction
from django.utils import timezone
from rest_framework.test import APITestCase,APITransactionTestCase
from rest_framework.exceptions import ValidationError
from . import tests_adaptive_bkt
from .tiered_pools import normalize_pool,readiness,SCHEMA,fingerprint,visual_modes,exposed
from .ai_jobs import process_one,lease_job
from sinag_core.models import AIDraftJob,LessonTemplate,LessonReviewQueue,QuestLine,ScaffoldedStep,MicroSkill
from verification_engine.publication import review_draft,edit_draft
from rag_engine.utils import GeneratedText,generate_tiered_pool

CONFIG={'schema_version':1,'mode':'geometry','response_kind':'angle','accessibility':{'alt_text':'Measure the angle.','numeric_fallback':True}}

def pool(skill,micro,n=1):
    return {'schema':SCHEMA,'skill_id':str(skill.pk),'quest_name':'Angle practice','per_tier':n,'problems':[
        {'difficulty_tier':tier,'family_id':f'angle_{tier}_{i}','problem_text':f'Construct an angle of {20+i+index*10} degrees.',
         'visual_widget_config':CONFIG,'direct_step':{'instruction':'Construct the angle','step_type':'widget','micro_skill_code':micro.code,'answer_spec':{'kind':'angle','expected':{'degrees':20+i+index*10}},'answer_plain':'','fallback':{'answer_plain':str(20+i+index*10)}},
         'scaffold_steps':[{'instruction':'Find the angle','step_type':'text_input','micro_skill_code':micro.code,'answer_plain':str(20+i+index*10)}]}
        for index,tier in enumerate(['easy','medium','hard']) for i in range(n)]}

class TieredPoolTests(APITestCase):
    approve=tests_adaptive_bkt.AdaptiveEndpointTests.approve
    def setUp(self):
        tests_adaptive_bkt.AdaptiveEndpointTests.setUp(self)
        self.skill.name='Angle pairs';self.skill.save();self.client.force_authenticate(self.teacher)
    def request(self,**changes):
        body={'class_id':str(self.classroom.pk),'skill_id':str(self.skill.pk),'per_tier':1,'visual_mode':'geometry','request_id':str(uuid4()),**changes}
        return self.client.post('/api/v1/teacher/tiered-pools/',body,format='json')
    def draft(self,raw=None):
        r=self.request();self.assertEqual(r.status_code,202,r.data)
        with patch('rag_engine.utils.generate_tiered_pool',return_value=raw or pool(self.skill,self.micro)):self.assertTrue(process_one())
        job=AIDraftJob.objects.get(pk=r.data['job_id']);self.assertEqual(job.status,'succeeded',job.last_error)
        return job,LessonReviewQueue.objects.get(pk=job.payload['queue_id'])

    def test_job_status_explains_missing_curriculum_without_provider_details(self):
        response=self.request();job=AIDraftJob.objects.get(pk=response.data['job_id'])
        job.attempts=1;job.last_error='NoCurriculumContextError';job.save()
        detail=self.client.get(f'/api/v1/teacher/tiered-pools/{job.pk}/')
        self.assertEqual(detail.data['display_status'],'needs_attention')
        self.assertIn('curriculum',detail.data['message'])
        self.assertIsNotNone(detail.data['retry_at'])
        job.status='failed';job.last_error='ProviderError';job.save()
        detail=self.client.get(f'/api/v1/teacher/tiered-pools/{job.pk}/')
        self.assertEqual(detail.data['display_status'],'failed')
        self.assertIn('No content was published',detail.data['message'])
        self.assertNotIn('ProviderError',str(detail.data))

    def test_quest_payload_explicitly_declares_delivery_mode(self):
        self.client.force_authenticate(self.student)
        response=self.client.get(f'/api/v1/quests/{self.quest.pk}/',{'completion_item_id':str(self.activity.pk)})
        self.assertEqual(response.status_code,200,response.data)
        self.assertEqual(response.data['delivery_mode'],'adaptive')

    def test_cancel_is_owned_and_queued_only(self):
        response=self.request();job=AIDraftJob.objects.get(pk=response.data['job_id'])
        url=f'/api/v1/teacher/tiered-pools/{job.pk}/'
        self.client.force_authenticate(self.other_teacher)
        self.assertEqual(self.client.post(url,{'action':'cancel'}).status_code,404)
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.post(url,{'action':'cancel'}).status_code,200)
        self.assertFalse(process_one())
        job.refresh_from_db();self.assertEqual(job.status,'cancelled')
        job.status='running';job.save()
        conflict=self.client.post(url,{'action':'cancel'})
        self.assertEqual(conflict.status_code,409)
        self.assertEqual(conflict.data['job']['status'],'running')
        job.refresh_from_db();self.assertEqual(job.status,'running')

    def test_balanced_fifteen_problem_pool_and_scaffold_cap(self):
        p=normalize_pool(pool(self.skill,self.micro,5),self.skill,repair=True);readiness(p,self.skill);self.assertEqual(len(p['problems']),15)
        raw=pool(self.skill,self.micro);raw['problems'][0]['scaffold_steps']*=7
        with self.assertRaises(ValidationError):normalize_pool(raw,self.skill,repair=True)
    def test_invalid_micro_tags_become_null_and_block_approval(self):
        for value in ['invented_code',None,[],{'id':'foreign'}]:
            raw=pool(self.skill,self.micro);raw['problems'][0]['direct_step']['micro_skill_code']=value
            p=normalize_pool(raw,self.skill,repair=True);self.assertIsNone(p['problems'][0]['steps'][-1]['micro_skill_code'])
            with self.assertRaises(ValidationError):readiness(p,self.skill)
    def test_database_bounds_and_malformed_scaffolds_are_validated(self):
        raw=pool(self.skill,self.micro);raw['problems'][0]['family_id']='f'*65
        with self.assertRaises(ValidationError):normalize_pool(raw,self.skill,repair=True)
        raw=pool(self.skill,self.micro);raw['problems'][0]['scaffold_steps']=[None]
        with self.assertRaises(ValidationError):normalize_pool(raw,self.skill,repair=True)
        raw=pool(self.skill,self.micro);raw['problems'][0]['direct_step']['answer_latex']='x'*256
        with self.assertRaises(ValidationError):normalize_pool(raw,self.skill)
        normalized=normalize_pool(raw,self.skill,repair=True)
        self.assertEqual(normalized['problems'][0]['steps'][-1]['answer_latex'],'')
        readiness(normalized,self.skill)
    def test_inactive_and_foreign_micro_skills_are_not_whitelisted(self):
        self.micro.is_active=False;self.micro.save();p=normalize_pool(pool(self.skill,self.micro),self.skill,repair=True)
        with self.assertRaises(ValidationError):readiness(p,self.skill)
    def test_invalid_widgets_downgrade_with_safe_fallbacks(self):
        invalids=[{**CONFIG,'givens':[{}]*41},{**CONFIG,'accessibility':{'alt_text':'x','numeric_fallback':False}},{**CONFIG,'script':'bad'},{**CONFIG,'givens':[{'type':'label','id':'a','coords':[0,0],'label':r'\href{x}{y}'}]}]
        for config in invalids:
            raw=pool(self.skill,self.micro);raw['problems'][0]['visual_widget_config']=config
            with self.assertLogs('api.tiered_pools',level='WARNING') as logs:p=normalize_pool(raw,self.skill,repair=True)
            self.assertEqual(p['problems'][0]['steps'][-1]['step_type'],'text_input');self.assertNotIn('visual_widget_config',p['problems'][0]);readiness(p,self.skill)
            self.assertNotIn('href',' '.join(logs.output))
        raw=pool(self.skill,self.micro);raw['problems'][0]['direct_step']['answer_spec']={'kind':'line','expected':{'slope':1,'intercept':2}}
        raw['problems'][0]['direct_step']['fallback']={'answer_plain':'20','options':['20','40','60','80']}
        p=normalize_pool(raw,self.skill,repair=True);self.assertEqual(p['problems'][0]['steps'][-1]['step_type'],'multiple_choice')
    def test_missing_or_unsafe_fallback_needs_teacher_answer(self):
        raw=pool(self.skill,self.micro);step=raw['problems'][0]['direct_step'];step['answer_spec']={'kind':'unsupported'};step['fallback']={'answer_plain':r'\href{bad}{x}'}
        p=normalize_pool(raw,self.skill,repair=True);self.assertTrue(p['problems'][0]['steps'][-1]['needs_answer'])
        with self.assertRaises(ValidationError):readiness(p,self.skill)
    def test_wrong_topic_visual_mode_downgrades(self):
        raw=pool(self.skill,self.micro);raw['problems'][0]['visual_widget_config']={'schema_version':1,'mode':'math_input','accessibility':CONFIG['accessibility']}
        raw['problems'][0]['direct_step']['answer_spec']={'kind':'expression','expected':'20'}
        p=normalize_pool(raw,self.skill,repair=True);self.assertEqual(p['problems'][0]['steps'][-1]['step_type'],'text_input')
    def test_exposed_problem_removed_without_fabricating_replacement(self):
        raw=pool(self.skill,self.micro);p=normalize_pool(raw,self.skill,repair=True,avoid=(set(),{'angle_easy_0'}));self.assertEqual(len(p['problems']),2)
        with self.assertRaises(ValidationError):readiness(p,self.skill)
        raw['problems'][1]['family_id']=raw['problems'][0]['family_id']
        with self.assertRaises(ValidationError):normalize_pool(raw,self.skill,repair=True)
    def test_provider_receives_schema_whitelist_grounding_and_private_contract(self):
        raw=pool(self.skill,self.micro);client=MagicMock();client.models.generate_content.return_value=SimpleNamespace(text=json.dumps(raw),usage_metadata=None)
        with patch('rag_engine.utils._context',return_value=GeneratedText('Local MATATAG source',{'sources':[{'filename':'local.pdf'}]})),patch('rag_engine.utils.client',return_value=client):
            result=generate_tiered_pool(self.skill,per_tier=1,visual_mode='geometry')
        kwargs=client.models.generate_content.call_args.kwargs
        self.assertIn('response_json_schema',kwargs['config']);self.assertIn(self.micro.code,kwargs['contents']);self.assertIn(self.micro.description,kwargs['contents']);self.assertIn('Local MATATAG source',kwargs['contents']);self.assertIn('expected',kwargs['contents'])
        self.assertEqual(result.metadata['sources'][0]['filename'],'local.pdf');readiness(result,self.skill)
    def test_requests_are_async_idempotent_and_owner_scoped(self):
        request_id=str(uuid4())
        with patch('rag_engine.utils.generate_tiered_pool',side_effect=AssertionError('Provider called in request')):
            a=self.request(request_id=request_id);b=self.request(request_id=request_id)
        self.assertEqual(a.status_code,202,a.data);self.assertEqual(a.data['job_id'],b.data['job_id']);self.assertEqual(AIDraftJob.objects.count(),1)
        self.assertEqual(self.request(request_id=request_id,per_tier=2).status_code,400)
        for user in [self.student,self.other_teacher,self.admin]:
            self.client.force_authenticate(user);self.assertIn(self.request().status_code,[403,404]);self.assertIn(self.client.get(f"/api/v1/teacher/tiered-pools/{a.data['job_id']}/").status_code,[403,404])
    def test_worker_review_publication_fingerprint_and_idempotency(self):
        job,queue=self.draft();self.assertEqual(queue.status,'in_review');self.assertIsNone(queue.template.published_quest_id)
        result=review_draft(self.teacher,queue.pk,'approved');quest=QuestLine.objects.get(pk=result['quest_id']);self.assertEqual(quest.delivery_mode,'adaptive');self.assertEqual(quest.problems.count(),3)
        self.assertEqual(review_draft(self.teacher,queue.pk,'approved')['quest_id'],result['quest_id'])
        from .completion import quest_snapshot
        from bkt_engine.runtime import pool_from_snapshot
        from .assessment_policy import reviewed_exclusion
        snapshot=quest_snapshot(quest);self.assertEqual(len(pool_from_snapshot(snapshot)),3)
        for row in snapshot:
            if row['presentation']=='direct':self.assertEqual(reviewed_exclusion(row,self.teacher.pk),'');self.assertEqual(row['answer_spec']['kind'],'angle')
        queue.template.refresh_from_db();self.assertTrue(queue.template.generation_metadata['approved_content_version'])
    def test_large_private_widget_answer_does_not_overflow_display_column(self):
        import math
        raw=pool(self.skill,self.micro)
        expected={'vertices':[[round(3*math.cos(i*math.pi/5),12),round(3*math.sin(i*math.pi/5),12)] for i in range(10)]}
        self.assertGreater(len(json.dumps(expected)),255)
        for p in raw['problems']:
            p['visual_widget_config']={**CONFIG,'response_kind':'polygon'}
            p['direct_step']['answer_spec']={'kind':'polygon','expected':expected}
        _,queue=self.draft(raw);result=review_draft(self.teacher,queue.pk,'approved')
        rows=ScaffoldedStep.objects.filter(problem__quest_id=result['quest_id'],presentation='direct')
        for step in rows:self.assertEqual(step.answer_spec['expected'],expected);self.assertEqual(step.expected_display,'')

    def test_missing_tags_can_be_edited_then_approved(self):
        raw=pool(self.skill,self.micro);raw['problems'][0]['direct_step']['micro_skill_code']='invalid';_,queue=self.draft(raw)
        with self.assertRaises(ValidationError):review_draft(self.teacher,queue.pk,'approved')
        payload=queue.template.content_payload;payload['problems'][0]['steps'][-1]['micro_skill_code']=self.micro.code
        edit_draft(self.teacher,queue.pk,payload);self.assertEqual(review_draft(self.teacher,queue.pk,'approved')['status'],'approved')
    def test_unreviewed_payload_tampering_and_fixed_conversion_rejected(self):
        _,queue=self.draft();payload=copy.deepcopy(queue.template.content_payload);payload['quest_name']='Tampered';LessonTemplate.objects.filter(pk=queue.template_id).update(content_payload=payload)
        with self.assertRaises(ValidationError):review_draft(self.teacher,queue.pk,'approved')
        payload.pop('schema')
        with self.assertRaises(ValidationError):edit_draft(self.teacher,queue.pk,payload)
    def test_access_revoked_during_provider_call_cannot_create_draft(self):
        self.request()
        def provider(*args,**kwargs):
            type(self.classroom).objects.filter(pk=self.classroom.pk).update(teacher=self.other_teacher)
            return pool(self.skill,self.micro)
        with patch('rag_engine.utils.generate_tiered_pool',side_effect=provider):process_one()
        self.assertFalse(LessonTemplate.objects.exists());self.assertNotEqual(AIDraftJob.objects.get().status,'succeeded')

    def test_snapshot_exposure_and_late_exposure_blocks_publication(self):
        from sinag_core.models import QuestAttempt
        job,queue=self.draft()
        QuestAttempt.objects.create(student=self.student,quest=self.quest,class_ref=self.classroom,content_snapshot=[{'id':'exposed','problem__text':'Construct an angle of 20 degrees.','family_id':'angle_easy_0'}],served_step_ids=['exposed'],adaptive_state={'active':True})
        texts,families=exposed(self.classroom);self.assertIn('angle_easy_0',families)
        with self.assertRaises(ValidationError):review_draft(self.teacher,queue.pk,'approved')

    def test_all_exposed_draft_is_retained_but_cannot_publish(self):
        raw=pool(self.skill,self.micro);p=normalize_pool(raw,self.skill,repair=True,avoid=(set(),{r['family_id'] for r in raw['problems']}))
        self.assertEqual(p['problems'],[]);normalize_pool(p,self.skill,repair=True)
        with self.assertRaises(ValidationError):readiness(p,self.skill)

    def test_expired_lease_does_not_store_duplicate_draft(self):
        r=self.request();job=lease_job();old=job.locked_until
        AIDraftJob.objects.filter(pk=job.pk).update(locked_until=timezone.now()-timedelta(seconds=1));new=lease_job()
        from .tiered_jobs import store
        store(job,pool(self.skill,self.micro),old);self.assertFalse(LessonTemplate.objects.exists())
        store(new,pool(self.skill,self.micro),new.locked_until);store(new,pool(self.skill,self.micro),new.locked_until);self.assertEqual(LessonTemplate.objects.count(),1)
    def test_worker_failure_retries_three_times_and_sanitizes(self):
        r=self.request()
        for i in range(3):
            with patch('rag_engine.utils.generate_tiered_pool',side_effect=RuntimeError('secret provider text')):process_one()
            job=AIDraftJob.objects.get(pk=r.data['job_id']);self.assertEqual(job.attempts,i+1);self.assertEqual(job.last_error,'RuntimeError')
            AIDraftJob.objects.filter(pk=job.pk).update(run_after=timezone.now()-timedelta(seconds=1))
        self.assertEqual(job.status,'failed');self.assertFalse(process_one());self.assertFalse(LessonTemplate.objects.exists())

@skipUnless(connection.vendor=='postgresql','Requires isolated PostgreSQL pool lease race')
class TieredConcurrencyTests(APITransactionTestCase):
    setUp=TieredPoolTests.setUp
    approve=TieredPoolTests.approve
    request=TieredPoolTests.request
    def test_concurrent_workers_only_one_lease(self):
        self.assertEqual(self.request().status_code,202)
        def lease():
            close_old_connections()
            try:
                job=lease_job();return str(job.pk) if job else None
            finally:close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as executor:results=list(executor.map(lambda _:lease(),range(2)))
        self.assertEqual(sum(v is not None for v in results),1)

    def test_provider_runs_outside_transaction_and_approval_race_publishes_once(self):
        self.request()
        def provider(*args,**kwargs):
            self.assertFalse(connection.in_atomic_block)
            return pool(self.skill,self.micro)
        with patch('rag_engine.utils.generate_tiered_pool',side_effect=provider):process_one()
        queue=LessonReviewQueue.objects.get()
        def approve():
            close_old_connections()
            try:return review_draft(self.teacher,queue.pk,'approved')['quest_id']
            finally:close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as executor:results=list(executor.map(lambda _:approve(),range(2)))
        self.assertEqual(results[0],results[1])
