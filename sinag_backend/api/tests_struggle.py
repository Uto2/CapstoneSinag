from datetime import timedelta
from types import SimpleNamespace
from uuid import uuid4
from unittest.mock import patch
from django.db import connection,transaction
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APITestCase,APITransactionTestCase
from sinag_core.models import StruggleEvent,UserMicroSkillMastery,AIDraftJob,QuestAttempt,RemediationPlan,LessonReviewQueue,Enrollment
from . import tests_adaptive_bkt
from .struggle import trigger_for,detect
from .ai_jobs import enqueue_events,process_one,lease_job


def generated():
    def problem(text,scaffold=False):
        steps=[{'instruction':'Find the sum.','answer_plain':'2'}]
        if scaffold:steps.insert(0,{'instruction':'What is one plus zero?','answer_plain':'1'})
        return {'problem_text':text,'steps':steps}
    return {'explanation':'## Add quantities\nCombine equal units carefully.','practice':{'quest_name':'Guided addition','problems':[problem(f'Guided setting {i}: add one and one.',True) for i in range(4)]},'followup':{'quest_name':'Fresh check','problems':[problem('New transfer setting: add one and one.')]}}

class StruggleTests(APITestCase):
    setUp=tests_adaptive_bkt.AdaptiveEndpointTests.setUp
    approve=tests_adaptive_bkt.AdaptiveEndpointTests.approve
    start=tests_adaptive_bkt.AdaptiveEndpointTests.start
    event=tests_adaptive_bkt.AdaptiveEndpointTests.event
    submit=tests_adaptive_bkt.AdaptiveEndpointTests.submit
    def test_four_trigger_rules_and_boundaries(self):
        rows=[{'c':False,'first':True,'attempt':'a'},{'c':False,'first':True,'attempt':'a'}]
        self.assertEqual(trigger_for(rows,attempt_id='a',topic_p=.3),'repeated_error')
        self.assertIsNone(trigger_for(rows[:1],attempt_id='a',topic_p=.3))
        self.assertEqual(trigger_for([{'c':x} for x in [False,True,False,True,False]],attempt_id='a',topic_p=.7),'repeated_error')
        flat=[{'c':True,'eligible':True,'before':.4,'after':.401} for _ in range(4)]
        self.assertEqual(trigger_for(flat,attempt_id='a',topic_p=.4),'stagnation')
        self.assertIsNone(trigger_for(flat,attempt_id='a',topic_p=.6))
        self.assertEqual(trigger_for([],attempt_id='a',topic_p=.3,scaffold_exhausted=True),'scaffold_exhausted')
        self.assertEqual(trigger_for([],attempt_id='a',topic_p=.3,terminal='struggle_handoff'),'struggle_handoff')
    def source_event(self):
        run=self.start()
        for _ in range(2):self.assertEqual(self.submit(self.event(run,'wrong')).status_code,200)
        return run,StruggleEvent.objects.get()
    def test_submit_detects_once_without_provider_and_two_query_ceiling(self):
        run=self.start();self.submit(self.event(run,'wrong'))
        with patch('rag_engine.utils.generate_microskill_remediation') as provider,CaptureQueriesContext(connection) as queries:
            r=self.submit(self.event(run,'wrong'))
        self.assertEqual(r.status_code,200,r.data);provider.assert_not_called()
        relevant=[q for q in queries if 'struggleevent' in q['sql'].lower() or 'aidraftjob' in q['sql'].lower()]
        self.assertLessEqual(len(relevant),2);self.assertEqual(StruggleEvent.objects.count(),1)
        self.submit(self.event(run,'wrong'));self.assertEqual(StruggleEvent.objects.count(),1)
    def test_dismissed_cooldown_and_class_switch(self):
        run,event=self.source_event();event.status='dismissed';event.resolved_at=timezone.now();event.save()
        self.submit(self.event(run,'wrong'));self.assertEqual(StruggleEvent.objects.count(),1)
        event.resolved_at=timezone.now()-timedelta(hours=25);event.save()
        run.refresh_from_db();micro=UserMicroSkillMastery.objects.get(user=self.student,micro_skill=self.micro)
        _=run.class_ref;_=run.quest  # Submission supplies these already-loaded relations.
        with CaptureQueriesContext(connection) as queries:detect(self.student,run,micro,.2)
        self.assertLessEqual(len(queries),2);self.assertEqual(StruggleEvent.objects.count(),2)
        self.classroom.struggle_alerts_enabled=False;self.classroom.save();run.class_ref=self.classroom
        with CaptureQueriesContext(connection) as queries:detect(self.student,run,micro,.2)
        self.assertEqual(len(queries),0)
    def test_client_forged_or_other_owner_claim_is_not_stored(self):
        r=self.client.post('/api/v1/struggle-events/',{'evidence':{'interaction_event_ids':[str(uuid4())]}},format='json')
        self.assertEqual(r.status_code,202);self.assertFalse(StruggleEvent.objects.exists())
        run=self.start();event=self.event(run);self.submit(event)
        self.client.force_authenticate(self.outsider)
        r=self.client.post('/api/v1/struggle-events/',{'evidence':{'interaction_event_ids':[event['event_id']]}},format='json')
        self.assertEqual(r.status_code,202);self.assertFalse(StruggleEvent.objects.exists())
    def test_finalize_enqueues_once_and_teacher_scope(self):
        run,event=self.source_event();run.refresh_from_db();run.terminal_reason='struggle_handoff';run.save()
        from .completion import finalize_attempt
        finalize_attempt(self.student,run);finalize_attempt(self.student,run)
        self.assertEqual(AIDraftJob.objects.count(),1)
        self.client.force_authenticate(self.teacher)
        self.assertEqual(len(self.client.get('/api/v1/struggle-events/').data['events']),1)
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.client.post(f'/api/v1/struggle-events/{event.pk}/',{'action':'dismiss'},format='json').status_code,403)
    def test_review_release_practice_followup_auto_resolution(self):
        from .remediation import prepare_struggle_generation,store_struggle_generation,release_plan
        from verification_engine.publication import review_draft
        run,event=self.source_event();run.state='finalized';run.completed_at=timezone.now();run.save()
        plan,_=prepare_struggle_generation(event)
        store_struggle_generation(event,plan,generated())
        self.assertEqual(LessonReviewQueue.objects.filter(status='in_review').count(),2)
        for draft in LessonReviewQueue.objects.filter(template__remediation=plan):review_draft(self.teacher,draft.pk,'approved')
        plan.refresh_from_db();plan=release_plan(self.teacher,plan)
        event.refresh_from_db();self.assertEqual(event.status,'released')
        practice=plan.practice_assignment
        r=self.client.post(f'/api/v1/quests/{practice.quest_id}/start/',{'assignment_id':str(practice.pk)},format='json');self.assertEqual(r.status_code,200,r.data)
        p=QuestAttempt.objects.get(pk=r.data['attempt_id']);self.assertIsNone(p.expires_at)
        for _ in range(12):
            p.refresh_from_db()
            if p.completed_at:break
            from sinag_core.models import ScaffoldedStep
            step=ScaffoldedStep.objects.get(pk=p.adaptive_state['next_step_id'])
            r=self.client.post('/api/v1/bkt/interaction/',{'event_id':str(uuid4()),'occurred_at':timezone.now().isoformat(),'attempt_id':str(p.pk),'step_id':str(step.pk),'assignment_id':str(practice.pk),'answer':step.expected_display},format='json')
            self.assertEqual(r.status_code,200,r.data)
        p.refresh_from_db();self.assertEqual(p.state,'finalized')
        followup=plan.followup_assignment
        r=self.client.post(f'/api/v1/quests/{followup.quest_id}/start/',{'assignment_id':str(followup.pk)},format='json');self.assertEqual(r.status_code,200,r.data)
        f=QuestAttempt.objects.get(pk=r.data['attempt_id'])
        r=self.client.post('/api/v1/bkt/interaction/',{'event_id':str(uuid4()),'occurred_at':timezone.now().isoformat(),'attempt_id':str(f.pk),'step_id':f.adaptive_state['next_step_id'],'assignment_id':str(followup.pk),'answer':'2'},format='json')
        self.assertEqual(r.status_code,200,r.data);self.assertTrue(r.data['mastery_eligible'])
        event.refresh_from_db();self.assertEqual(event.status,'resolved')

    def test_unreviewed_refresher_hidden_and_reviewed_edits_preserved(self):
        from .remediation import prepare_struggle_generation,store_struggle_generation,plan_data,release_plan
        from verification_engine.publication import edit_draft,review_draft
        run,event=self.source_event();run.state='finalized';run.completed_at=timezone.now();run.save()
        plan,_=prepare_struggle_generation(event);store_struggle_generation(event,plan,generated());plan.refresh_from_db()
        self.assertEqual(plan_data(plan,self.student)['explanation'],'')
        practice=LessonReviewQueue.objects.get(template__remediation=plan,template__purpose='practice')
        payload=practice.template.content_payload
        payload['concept_refresher']='## Reviewed concept\nTeacher correction.'
        payload['problems'][3]['steps'][-1]['answer_plain']='3'
        edit_draft(self.teacher,practice.pk,payload)
        for draft in LessonReviewQueue.objects.filter(template__remediation=plan):review_draft(self.teacher,draft.pk,'approved')
        plan.refresh_from_db();release_plan(self.teacher,plan);plan.refresh_from_db()
        self.assertEqual(plan_data(plan,self.student)['explanation'],payload['concept_refresher'])
        self.assertTrue(plan.practice_assignment.quest.problems.filter(steps__expected_regex='3').exists())

    def test_invalid_evidence_shapes_are_202(self):
        for evidence in ['forged',[],None,{'interaction_event_ids':['not-a-uuid']}]:
            self.assertEqual(self.client.post('/api/v1/struggle-events/',{'evidence':evidence},format='json').status_code,202)
        self.assertFalse(StruggleEvent.objects.exists())

    def test_confirmed_client_trigger_and_debounce(self):
        run,event=self.source_event()
        ids=event.evidence['interaction_event_ids'];event.delete()
        payload={'evidence':{'interaction_event_ids':ids},'trigger':'invented'}
        self.assertEqual(self.client.post('/api/v1/struggle-events/',payload,format='json').status_code,201)
        self.assertEqual(StruggleEvent.objects.get().source,'client_reported')
        self.assertEqual(StruggleEvent.objects.get().trigger,'repeated_error')
        self.assertEqual(self.client.post('/api/v1/struggle-events/',payload,format='json').status_code,202)
        StruggleEvent.objects.update(status='resolved',resolved_at=timezone.now())
        self.assertEqual(self.client.post('/api/v1/struggle-events/',payload,format='json').status_code,202)
        self.assertEqual(StruggleEvent.objects.count(),1)

    def test_reteach_threshold_and_foreign_teacher_scope(self):
        from sinag_core.models import SinagUser
        run,event=self.source_event()
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.get('/api/v1/struggle-events/').data['reteach'],[])
        for i in range(2):
            student=SinagUser.objects.create(username=f'reteach-{i}',role='student',school=self.student.school)
            Enrollment.objects.create(enrolled_class=self.classroom,student=student)
            StruggleEvent.objects.create(student=student,class_ref=self.classroom,skill=self.skill,micro_skill=self.micro,attempt=run,trigger='repeated_error',source='server_detected')
        data=self.client.get('/api/v1/struggle-events/').data
        self.assertEqual(data['reteach'][0]['student_count'],3)
        for i in range(8):
            student=SinagUser.objects.create(username=f'other-{i}',role='student',school=self.student.school)
            Enrollment.objects.create(enrolled_class=self.classroom,student=student)
        self.assertEqual(self.client.get('/api/v1/struggle-events/').data['reteach'],[])
        other=SinagUser.objects.create(username='foreign-teacher',role='teacher')
        self.client.force_authenticate(other)
        self.assertEqual(self.client.get('/api/v1/struggle-events/').data['events'],[])
        self.assertEqual(self.client.post(f'/api/v1/struggle-events/{event.pk}/',{'action':'draft'},format='json').status_code,404)

    def test_resolution_requires_independence_and_micro_threshold(self):
        from .remediation import resolve_struggle_followup
        run,event=self.source_event()
        plan=RemediationPlan.objects.create(source_attempt=run,skill=self.skill,micro_skill=self.micro,origin='struggle_event',followup_attempt=run)
        event.remediation_plan=plan;event.status='released';event.save()
        micro=UserMicroSkillMastery.objects.get(user=self.student,micro_skill=self.micro)
        # Resolver must also require an assignment-backed follow-up.
        run.assignment_id=None
        micro.p_l=.99;resolve_struggle_followup(self.student,run,micro,True)
        event.refresh_from_db();self.assertEqual(event.status,'released')
        run.assignment_id=uuid4()
        micro.p_l=.69;resolve_struggle_followup(self.student,run,micro,True)
        micro.p_l=.99;resolve_struggle_followup(self.student,run,micro,False)
        event.refresh_from_db();self.assertEqual(event.status,'released')

    def test_live_stagnation_uses_four_eligible_observations(self):
        from sinag_core.models import UserMastery
        UserMastery.objects.update_or_create(user=self.student,skill=self.skill,defaults={'p_l':.4})
        run=self.start()
        with patch('bkt_engine.runtime.update_bkt_probability',return_value=.401):
            for _ in range(4):self.assertEqual(self.submit(self.event(run,'2')).status_code,200)
        self.assertEqual(StruggleEvent.objects.get().trigger,'stagnation')

    def test_live_scaffold_and_handoff_are_detected_in_submission(self):
        from .struggle import record_event
        from sinag_core.models import ScaffoldedStep
        for problem in self.quest.problems.all():
            ScaffoldedStep.objects.create(problem=problem,skill=self.skill,micro_skill=self.micro,presentation='scaffold',step_order=2,expected_regex='2')
        self.approve()
        run=self.start()
        with patch('api.struggle.record_event',wraps=record_event) as recorder:
            for _ in range(20):
                run.refresh_from_db()
                if run.state=='finalized':break
                self.assertEqual(self.submit(self.event(run,'wrong')).status_code,200)
        triggers=[call.args[3] for call in recorder.call_args_list]
        self.assertIn('scaffold_exhausted',triggers)
        self.assertIn('struggle_handoff',triggers)

class JobTests(APITransactionTestCase):
    setUp=tests_adaptive_bkt.AdaptiveEndpointTests.setUp
    approve=tests_adaptive_bkt.AdaptiveEndpointTests.approve
    start=tests_adaptive_bkt.AdaptiveEndpointTests.start
    def job(self):
        run=self.start();run.state='finalized';run.completed_at=timezone.now();run.save()
        event=StruggleEvent.objects.create(student=self.student,class_ref=self.classroom,skill=self.skill,micro_skill=self.micro,attempt=run,trigger='repeated_error',source='server_detected')
        enqueue_events([event.pk]);enqueue_events([event.pk]);self.assertEqual(AIDraftJob.objects.count(),1)
        return AIDraftJob.objects.get()
    def test_provider_runs_outside_transaction_and_draft_pair_persists(self):
        job=self.job()
        def generate(**kwargs):self.assertFalse(connection.in_atomic_block);return generated()
        with patch('rag_engine.utils.generate_microskill_remediation',side_effect=generate):self.assertTrue(process_one())
        job.refresh_from_db();self.assertEqual(job.status,'succeeded',job.last_error);self.assertEqual(LessonReviewQueue.objects.filter(status='in_review').count(),2)
    def test_three_attempts_backoff_and_sanitized_errors(self):
        job=self.job()
        for n in range(1,4):
            with patch('rag_engine.utils.generate_microskill_remediation',side_effect=RuntimeError('secret-provider-key')):process_one()
            job.refresh_from_db();self.assertEqual(job.attempts,n);self.assertEqual(job.last_error,'RuntimeError')
            if n<3:self.assertGreater(job.run_after,timezone.now());job.run_after=timezone.now();job.save()
        self.assertEqual(job.status,'failed');self.assertFalse(process_one())
    def test_live_lease_cannot_be_taken_and_expired_third_fails(self):
        job=self.job();leased=lease_job();self.assertEqual(leased.pk,job.pk);self.assertIsNone(lease_job())
        job.refresh_from_db();job.attempts=3;job.locked_until=timezone.now()-timedelta(seconds=1);job.save()
        self.assertIsNone(lease_job());job.refresh_from_db();self.assertEqual(job.status,'failed')

    def test_expired_provider_result_cannot_commit(self):
        job=self.job()
        def generate(**kwargs):
            AIDraftJob.objects.filter(pk=job.pk).update(locked_until=timezone.now()-timedelta(seconds=1))
            return generated()
        with patch('rag_engine.utils.generate_microskill_remediation',side_effect=generate):process_one()
        self.assertFalse(LessonReviewQueue.objects.exists())
        self.assertEqual(lease_job().attempts,2)

    def test_disabled_class_does_not_call_provider(self):
        job=self.job();self.classroom.struggle_alerts_enabled=False;self.classroom.save()
        with patch('rag_engine.utils.generate_microskill_remediation') as provider:process_one()
        provider.assert_not_called();self.assertFalse(LessonReviewQueue.objects.exists())

    def test_grounding_failure_stops_before_provider(self):
        from rag_engine.utils import generate_microskill_remediation,NoCurriculumContextError
        with patch('rag_engine.utils._context',side_effect=NoCurriculumContextError('No context')),patch('rag_engine.utils._generate') as provider:
            with self.assertRaises(NoCurriculumContextError):
                generate_microskill_remediation('Angles','Linear pairs','wrong answers',[],grade_level=7)
        provider.assert_not_called()

    def test_real_generation_entry_rejects_open_transaction(self):
        from rag_engine.utils import generate_microskill_remediation
        with transaction.atomic(),patch('rag_engine.utils._context') as retrieval:
            with self.assertRaises(RuntimeError):
                generate_microskill_remediation('Angles','Linear pairs','wrong answers',[],grade_level=7)
        retrieval.assert_not_called()

from unittest import skipUnless
from concurrent.futures import ThreadPoolExecutor
from threading import Event
from django.db import close_old_connections

@skipUnless(connection.vendor=='postgresql','Requires isolated PostgreSQL worker locks')
class ConcurrentJobTests(APITransactionTestCase):
    setUp=tests_adaptive_bkt.AdaptiveEndpointTests.setUp
    approve=tests_adaptive_bkt.AdaptiveEndpointTests.approve
    start=tests_adaptive_bkt.AdaptiveEndpointTests.start
    job=JobTests.job

    def test_locked_job_is_skipped_then_leased_once(self):
        job=self.job();held=Event();release=Event()
        def hold():
            close_old_connections()
            try:
                with transaction.atomic():
                    AIDraftJob.objects.select_for_update().get(pk=job.pk);held.set()
                    if not release.wait(10):raise RuntimeError('Lock timeout')
            finally:close_old_connections()
        with ThreadPoolExecutor(max_workers=1) as pool:
            future=pool.submit(hold)
            try:
                self.assertTrue(held.wait(10))
                self.assertIsNone(lease_job())
            finally:release.set()
            future.result(timeout=15)
        self.assertEqual(lease_job().pk,job.pk);self.assertIsNone(lease_job())

    def test_simultaneous_workers_take_distinct_jobs(self):
        job=self.job()
        # A second event may be historical, but queue leasing must still be exclusive.
        StruggleEvent.objects.filter(pk=job.struggle_event_id).update(status='resolved')
        previous=StruggleEvent.objects.get(pk=job.struggle_event_id)
        second=StruggleEvent.objects.create(student=self.student,class_ref=self.classroom,skill=self.skill,micro_skill=self.micro,attempt=previous.attempt,trigger='repeated_error',source='server_detected')
        enqueue_events([second.pk])
        def lease():
            close_old_connections()
            try:return lease_job().pk
            finally:close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as pool:
            a=pool.submit(lease);b=pool.submit(lease)
            self.assertNotEqual(a.result(timeout=15),b.result(timeout=15))
        self.assertEqual(AIDraftJob.objects.filter(status='running',attempts=1).count(),2)
