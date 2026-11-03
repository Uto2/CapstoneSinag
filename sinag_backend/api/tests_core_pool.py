import io
import tempfile
from datetime import timedelta
from uuid import uuid4
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.core.management.base import CommandError
from django.utils import timezone
from rest_framework.test import APITestCase
from . import tests_adaptive_bkt
from django.db import transaction
from sinag_core.models import ContentPackRelease, QuestAttempt, Problem, ScaffoldedStep

class CorePoolTests(APITestCase):
    setUp=tests_adaptive_bkt.AdaptiveEndpointTests.setUp
    approve=tests_adaptive_bkt.AdaptiveEndpointTests.approve
    def release(self):
        self.quest.content_origin='core_pool'; self.quest.created_by=None; self.quest.save()
        from sinag_core.models import SinagUser
        from .core_releases import fingerprints, activate_release
        reviewer=SinagUser.objects.create(username='system-reviewer',role='admin',is_superuser=True)
        ids=[str(x) for x in self.quest.problems.values_list('pk',flat=True)]
        release=ContentPackRelease.objects.create(version=1,problem_ids=ids,content_fingerprints=fingerprints(ids))
        return activate_release(release,reviewer)
    def envelope(self):
        return {'attempt_id':str(uuid4()),'event_id':str(uuid4()),'quest_id':str(self.quest.pk),'completion_item_id':str(self.activity.pk),'release':1,'client_started_at':timezone.now().isoformat()}
    def test_release_freezes_steps_and_problem_but_allows_revocation(self):
        self.release();self.step.instruction='changed'
        with self.assertRaises(ValidationError):self.step.save()
        with self.assertRaises(ValidationError), transaction.atomic():self.problem.delete()
        with self.assertRaises(ValidationError): ScaffoldedStep.objects.filter(pk=self.step.pk).update(expected_regex='999')
        with self.assertRaises(ValidationError): Problem.objects.bulk_create([self.problem],update_conflicts=True,update_fields=['text'],unique_fields=['id'])
        self.problem.revoked_at=timezone.now();self.problem.revoked_reason='Incorrect';self.problem.save()
        r=self.client.get('/api/v1/content/core-pool/status/',{'release':1})
        self.assertEqual(r.status_code,200);self.assertIn(str(self.problem.pk),r.data['revoked_problem_ids'])
    def test_offline_start_is_idempotent_untimed_and_requires_access(self):
        self.release();d=self.envelope()
        r=self.client.post('/api/v1/adaptive/offline-attempts/',d,format='json');self.assertEqual(r.status_code,201,r.data)
        self.assertEqual(self.client.post('/api/v1/adaptive/offline-attempts/',d,format='json').status_code,200)
        run=QuestAttempt.objects.get(pk=d['attempt_id'])
        from .completion import attempt_deadline
        self.assertIsNone(attempt_deadline(run));self.assertEqual(run.origin,'offline_started')
        d['event_id']=str(uuid4());self.assertEqual(self.client.post('/api/v1/adaptive/offline-attempts/',d,format='json').status_code,400)
        self.client.force_authenticate(self.outsider)
        self.assertIn(self.client.post('/api/v1/adaptive/offline-attempts/',d,format='json').status_code,[403,404])
    def test_old_future_unpublished_and_revoked_claims_rejected(self):
        self.release()
        for offset in [-15,1]:
            d=self.envelope();d['client_started_at']=(timezone.now()+timedelta(days=offset)).isoformat()
            self.assertEqual(self.client.post('/api/v1/adaptive/offline-attempts/',d,format='json').status_code,400)
        self.activity.status='draft';self.activity.save()
        self.assertEqual(self.client.post('/api/v1/adaptive/offline-attempts/',self.envelope(),format='json').status_code,403)
    def test_partial_export_still_requires_full_tier_counts(self):
        self.quest.content_origin='core_pool';self.quest.created_by=None;self.quest.save()
        with tempfile.TemporaryDirectory(dir='dist') as out:
            with self.assertRaises(CommandError):call_command('build_core_pool',release=1,topics=[str(self.quest.pk)],output=out,stdout=io.StringIO())

    def test_offline_evidence_uses_normal_grading_and_audit(self):
        self.release();d=self.envelope()
        r=self.client.post('/api/v1/adaptive/offline-attempts/',d,format='json');self.assertEqual(r.status_code,201,r.data)
        run=QuestAttempt.objects.get(pk=d['attempt_id'])
        event={'event_id':str(uuid4()),'occurred_at':timezone.now().isoformat(),'attempt_id':str(run.pk),'completion_item_id':str(self.activity.pk),'step_id':run.adaptive_state['next_step_id'],'answer':'2'}
        r=self.client.post('/api/v1/bkt/interaction/',event,format='json');self.assertEqual(r.status_code,200,r.data)
        interaction=run.interactions.get();self.assertTrue(interaction.mastery_eligible)
        self.assertEqual(interaction.evidence_audit['origin'],'offline_started')
        self.assertEqual(self.client.post('/api/v1/bkt/interaction/',event,format='json').data,r.data)
        self.assertEqual(run.interactions.count(),1)

    def test_valid_pilot_export_hashes_and_redacts_answers(self):
        import json, hashlib
        from pathlib import Path
        self.quest.content_origin='core_pool';self.quest.created_by=None;self.quest.save()
        for tier, count in [('easy',4),('medium',4),('hard',2)]:
            for n in range(count):
                problem=Problem.objects.create(quest=self.quest,text=f'Extra {tier} {n}',difficulty_tier=tier,family_id=f'extra-{tier}-{n}')
                ScaffoldedStep.objects.create(problem=problem,skill=self.skill,micro_skill=self.micro,step_order=1,expected_regex='2',expected_display='2')
        with tempfile.TemporaryDirectory(dir='dist') as out:
            call_command('build_core_pool',release=1,topics=[str(self.quest.pk)],output=out,stdout=io.StringIO())
            manifest=json.loads((Path(out)/'manifest.json').read_text())
            self.assertTrue(manifest['pilot'])
            for name, digest in manifest['files'].items():
                raw=(Path(out)/(name+'.sinagpack')).read_bytes()
                self.assertEqual(hashlib.sha256(raw).hexdigest(),digest)
                for row in json.loads(raw)['topics'][0]['steps']:
                    self.assertNotIn('expected_regex',row);self.assertNotIn('expected_display',row)
            self.assertEqual(ContentPackRelease.objects.get().status,'building')

    def test_teacher_adds_draft_without_cloning_server_ids(self):
        self.release();self.client.force_authenticate(self.teacher)
        r=self.client.post(f'/api/v1/modules/{self.activity.module_id}/add-core-practice/',{},format='json')
        self.assertEqual(r.status_code,200,r.data)
        self.assertEqual(str(self.quest.pk),str(self.activity.quest_id))
        self.client.force_authenticate(self.outsider)
        self.assertIn(self.client.post(f'/api/v1/modules/{self.activity.module_id}/add-core-practice/',{},format='json').status_code,[403,404])

    def test_grants_are_owner_scoped_published_and_system_reviewed(self):
        r=self.release();r.file_hashes={'g7_t1':'a'*64}
        # Release membership cannot be edited after activation, including hashes.
        with self.assertRaises(ValidationError):r.save()
        self.activity.status='draft';self.activity.save()
        self.assertEqual(self.client.get('/api/v1/content/core-pool/grants/').data['grants'],[])
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.get('/api/v1/content/core-pool/grants/').status_code,403)

    def test_review_is_not_tied_to_class_teacher_and_unreviewed_rejected(self):
        release=self.release()
        from sinag_core.models import SinagUser
        other_teacher=SinagUser.objects.create(username='second-teacher',role='teacher',school=self.teacher.school)
        self.classroom.teacher=other_teacher;self.classroom.save()
        d=self.envelope();response=self.client.post('/api/v1/adaptive/offline-attempts/',d,format='json')
        self.assertEqual(response.status_code,201,response.data)
        run=QuestAttempt.objects.get(pk=d['attempt_id'])
        event={'event_id':str(uuid4()),'occurred_at':timezone.now().isoformat(),'attempt_id':str(run.pk),'completion_item_id':str(self.activity.pk),'step_id':run.adaptive_state['next_step_id'],'answer':'2'}
        response=self.client.post('/api/v1/bkt/interaction/',event,format='json')
        self.assertEqual(response.status_code,200,response.data);self.assertTrue(response.data['mastery_eligible'])
        release.status='revoked';release.save()
        self.assertEqual(self.client.post('/api/v1/adaptive/offline-attempts/',self.envelope(),format='json').status_code,404)

    def test_newly_revoked_question_skips_without_credit_and_replays(self):
        self.release();d=self.envelope()
        self.assertEqual(self.client.post('/api/v1/adaptive/offline-attempts/',d,format='json').status_code,201)
        run=QuestAttempt.objects.get(pk=d['attempt_id']);step=ScaffoldedStep.objects.get(pk=run.adaptive_state['next_step_id'])
        step.problem.revoked_at=timezone.now();step.problem.save()
        event={'event_id':str(uuid4()),'occurred_at':timezone.now().isoformat(),'attempt_id':str(run.pk),'completion_item_id':str(self.activity.pk),'step_id':str(step.pk),'answer':'2'}
        response=self.client.post('/api/v1/bkt/interaction/',event,format='json')
        self.assertEqual(response.status_code,200,response.data);self.assertTrue(response.data['revoked_content']);self.assertEqual(response.data['xp_awarded'],0)
        self.assertEqual(self.client.post('/api/v1/bkt/interaction/',event,format='json').data,response.data)
        run.refresh_from_db();self.assertNotEqual(run.adaptive_state['next_step_id'],str(step.pk))
        from sinag_core.models import UserMastery,UserMicroSkillMastery
        self.assertFalse(UserMastery.objects.filter(user=self.student).exists());self.assertFalse(UserMicroSkillMastery.objects.filter(user=self.student).exists())

    def test_claimed_past_answer_is_accepted_with_offline_origin(self):
        self.release();d=self.envelope();d['client_started_at']=(timezone.now()-timedelta(days=1)).isoformat()
        from sinag_core.models import Enrollment
        Enrollment.objects.filter(student=self.student,enrolled_class=self.classroom).update(enrolled_at=timezone.now()-timedelta(days=2))
        r=self.client.post('/api/v1/adaptive/offline-attempts/',d,format='json');self.assertEqual(r.status_code,201,r.data)
        run=QuestAttempt.objects.get(pk=d['attempt_id'])
        event={'event_id':str(uuid4()),'occurred_at':d['client_started_at'],'attempt_id':str(run.pk),'completion_item_id':str(self.activity.pk),'step_id':run.adaptive_state['next_step_id'],'answer':'2'}
        self.assertEqual(self.client.post('/api/v1/bkt/interaction/',event,format='json').status_code,200)

    def test_building_release_cannot_be_used_or_activated_after_edits(self):
        from .core_releases import fingerprints,activate_release
        self.quest.content_origin='core_pool';self.quest.save()
        ids=[str(x) for x in self.quest.problems.values_list('pk',flat=True)]
        release=ContentPackRelease.objects.create(version=1,problem_ids=ids,content_fingerprints=fingerprints(ids))
        self.assertEqual(self.client.post('/api/v1/adaptive/offline-attempts/',self.envelope(),format='json').status_code,404)
        self.step.instruction='Changed after export';self.step.save()
        self.teacher.is_superuser=True;self.teacher.save()
        with self.assertRaises(ValidationError):activate_release(release,self.teacher)

    def test_patch_publication_verifies_size_hash_review_and_endpoint(self):
        import json,hashlib
        from pathlib import Path
        from .core_releases import fingerprints,activate_release
        base=self.release()
        raw=json.dumps({'schema':'sinag.core-pool.v1','release':2,'topics':[]}).encode()
        digest=hashlib.sha256(raw).hexdigest()
        target=ContentPackRelease.objects.create(version=2,problem_ids=base.problem_ids,content_fingerprints=fingerprints(base.problem_ids),file_hashes={'g7_t1':digest})
        activate_release(target,base.reviewed_by)
        with tempfile.TemporaryDirectory(dir='dist') as out:
            p=Path(out)/'g7_t1.sinagpack';p.write_bytes(raw)
            call_command('publish_core_patch',base_release=1,replacement_release=2,file=str(p),stdout=io.StringIO())
            status=self.client.get('/api/v1/content/core-pool/status/',{'release':1}).data
            self.assertEqual(status['patch']['sha256'],digest);self.assertNotIn('body',status['patch'])
            response=self.client.get('/api/v1'+status['patch']['url']);self.assertEqual(response.content,raw)
            p.write_bytes(raw+b' ')
            with self.assertRaises(CommandError):call_command('publish_core_patch',base_release=1,replacement_release=2,file=str(p))
            p.write_bytes(b'x'*(150*1024+1))
            with self.assertRaises(CommandError):call_command('publish_core_patch',base_release=1,replacement_release=2,file=str(p))

    def test_published_grant_has_no_answers_and_excludes_other_account(self):
        from .core_releases import fingerprints,activate_release
        from sinag_core.models import SinagUser
        self.quest.content_origin='core_pool';self.quest.save()
        ids=[str(x) for x in self.quest.problems.values_list('pk',flat=True)]
        release=ContentPackRelease.objects.create(version=1,problem_ids=ids,content_fingerprints=fingerprints(ids),file_hashes={'g7_t1':'a'*64})
        reviewer=SinagUser.objects.create(username='grant-reviewer',role='admin',is_superuser=True)
        activate_release(release,reviewer)
        response=self.client.get('/api/v1/content/core-pool/grants/');self.assertEqual(response.status_code,200)
        self.assertEqual(len(response.data['grants']),1);grant=response.data['grants'][0]
        self.assertEqual(grant['owner_id'],str(self.student.pk));self.assertNotIn('steps',grant)
        self.client.force_authenticate(self.outsider);self.assertEqual(self.client.get('/api/v1/content/core-pool/grants/').data['grants'],[])

    def test_offline_complete_replay_fast_track_once(self):
        from sinag_core.models import RewardLedger
        self.release();d=self.envelope()
        self.assertEqual(self.client.post('/api/v1/adaptive/offline-attempts/',d,format='json').status_code,201)
        run=QuestAttempt.objects.get(pk=d['attempt_id'])
        for _ in range(6):
            run.refresh_from_db()
            event={'event_id':str(uuid4()),'occurred_at':timezone.now().isoformat(),'attempt_id':str(run.pk),'completion_item_id':str(self.activity.pk),'step_id':run.adaptive_state['next_step_id'],'answer':'2'}
            result=self.client.post('/api/v1/bkt/interaction/',event,format='json')
            self.assertEqual(result.status_code,200,result.data)
            self.assertEqual(self.client.post('/api/v1/bkt/interaction/',event,format='json').data,result.data)
        run.refresh_from_db();self.assertEqual(run.terminal_reason,'fast_track');self.assertEqual(run.state,'finalized')
        self.assertEqual(RewardLedger.objects.filter(kind='mastery_bonus',user=self.student).count(),1)
        from .reporting import attempt_report
        self.assertEqual(attempt_report(run)['origin'],'offline_started')

    def test_immutability_errors_translate_to_client_validation(self):
        from .exceptions import exception_handler
        response=exception_handler(ValidationError('Released content is immutable'),{})
        self.assertEqual(response.status_code,400)
        self.assertEqual(response.data['code'],'content_validation_failed')


from unittest import skipUnless
from concurrent.futures import ThreadPoolExecutor
from threading import Event
from django.db import connection, close_old_connections
from rest_framework.test import APITransactionTestCase

@skipUnless(connection.vendor=='postgresql','Requires isolated PostgreSQL release locks')
class CoreReleaseRaceTests(APITransactionTestCase):
    setUp=tests_adaptive_bkt.AdaptiveEndpointTests.setUp
    approve=tests_adaptive_bkt.AdaptiveEndpointTests.approve

    def race(self,activation_first):
        from .core_releases import fingerprints,activate_release,lock_quests
        from sinag_core.models import SinagUser
        reviewer=SinagUser.objects.create(username='race-reviewer',role='admin',is_superuser=True)
        ids=[str(x) for x in self.quest.problems.values_list('pk',flat=True)]
        self.quest.content_origin='core_pool';self.quest.created_by=None;self.quest.save()
        release=ContentPackRelease.objects.create(version=1,problem_ids=ids,content_fingerprints=fingerprints(ids))
        held=Event();second_started=Event();commit=Event()
        def activate():activate_release(ContentPackRelease.objects.get(pk=release.pk),reviewer)
        def edit():
            step=ScaffoldedStep.objects.get(pk=self.step.pk);step.instruction='Race edit';step.save()
        first,second=(activate,edit) if activation_first else (edit,activate)
        def leader():
            close_old_connections()
            try:
                with transaction.atomic():
                    lock_quests([self.quest.pk]);first();held.set()
                    if not commit.wait(10):raise RuntimeError('Race timed out')
                return 'committed'
            finally:close_old_connections()
        def follower():
            close_old_connections()
            try:
                held.wait(10);second_started.set()
                try:second();return 'unsafe_commit'
                except ValidationError:return 'blocked'
            finally:close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as pool:
            a=pool.submit(leader);b=pool.submit(follower)
            self.assertTrue(second_started.wait(10));commit.set()
            self.assertEqual(a.result(timeout=15),'committed');self.assertEqual(b.result(timeout=15),'blocked')
        self.step.refresh_from_db();release.refresh_from_db()
        self.assertEqual(release.status,'active' if activation_first else 'building')
        self.assertEqual(self.step.instruction=='Race edit',not activation_first)

    def test_activation_blocks_late_edit(self):self.race(True)
    def test_edit_invalidates_pending_activation(self):self.race(False)

