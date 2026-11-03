"""Adaptive numerical, state-machine and authorized HTTP regression tests."""
import json
from pathlib import Path
from uuid import uuid4
from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import (MicroSkill, Problem, ScaffoldedStep, QuestAttempt, Interaction,
    UserMastery, UserMicroSkillMastery, RewardLedger, Hint, ClassSkillPrerequisite, Skill)
from bkt_engine import adaptive
from bkt_engine.tiers import resolve_parameters, DEFAULT_POLICY, WEIGHTED_POLICY
from bkt_engine.utils import update_bkt_probability
from . import tests_phase0
from .assessment_policy import review_fingerprint
from .completion import quest_snapshot

class AdaptiveVectorTests(SimpleTestCase):
    def test_shared_vectors(self):
        vectors=json.loads((Path(__file__).resolve().parents[2]/'sinag_shared/adaptive/bkt_vectors.json').read_text())
        for case in vectors['cases']:
            with self.subTest(case=case['id']):
                i=case['input']; e=case['expected']; category=case['category']
                if category=='bkt_update':
                    t,s,g,_=resolve_parameters(i['prior'],i['tier'])
                    self.assertAlmostEqual(update_bkt_probability(i['prior'],t,s,g,i['correct']),e['p_l'],places=10)
                elif category=='mcq_floor':
                    self.assertAlmostEqual(resolve_parameters(.3,i['tier'],'multiple_choice',[str(x) for x in range(i['distinct_nonblank_options'])])[2],e['p_g_effective'],places=12)
                elif category=='placement': self.assertEqual(adaptive.place(i['p_l'],i['teacher_start_tier'],i['previous_tier']),e['tier'])
                elif category=='promotion':
                    s=adaptive.initial_state(i['tier']);s['streak']=i['independent_correct_streak']-1
                    got=adaptive.apply_outcome(s,correct=True,independent=True)
                    self.assertEqual(got['tier'],e['tier']);self.assertEqual(got['streak']==0,e['reset_streak'])
                elif category=='demotion':
                    s=adaptive.initial_state(i['tier']);s['recent']=i['recent_direct_correct_at_tier'][:-1]
                    got=adaptive.apply_outcome(s,correct=i['recent_direct_correct_at_tier'][-1])
                    self.assertEqual(got['tier'],e['tier']);self.assertEqual(got['scaffold_mode'],e['scaffold_mode'])
                elif category=='hint_policy':
                    got=resolve_parameters(.3,i['tier'],policy=i['policy'],hints=i['hints'],correct=i['correct'])
                    if 'topic_eligible' in e:
                        self.assertEqual(got[3]['topic_eligible'],e['topic_eligible'])
                        micro=resolve_parameters(.3,i['tier'],policy=i['policy'],hints=i['hints'],correct=i['correct'],diagnostic=True)
                        self.assertEqual(dict(zip(('p_t','p_s','p_g'),micro[:3])),e['micro_parameters'])
                    else:self.assertAlmostEqual(got[2],e['topic_p_g_effective'])
                elif category=='fast_track': self.assertEqual(adaptive.fast_track_gate(**i),e['fast_track'])
                elif category=='selection_seed':self.assertEqual(adaptive.seed_digest(i['attempt_id'],i['served_count']),e['sha256_hex'])
                elif category=='selection':
                    if 'tied_candidates' in i:
                        ids=sorted(i['tied_candidates']); self.assertEqual(ids[adaptive.tie_index(i['attempt_id'],i['served_count'],len(ids))],e['problem_id'])
                    else:
                        pool=[dict(id=p['id'],tier=i['tier'],family_id=p['id'],micro_skill_id=p['id']) for p in i['candidates']]
                        got=adaptive.select_next(pool,adaptive.initial_state(i['tier']),{p['id']:p['micro_p_l'] for p in i['candidates']},'run')
                        self.assertEqual(got['id'],e['problem_id'])
                elif category=='scaffold':
                    s=adaptive.apply_outcome(adaptive.initial_state(),correct=False)
                    before=s['eligible_observations'];s=adaptive.apply_outcome(s,correct=True,direct=False)
                    self.assertEqual(s['eligible_observations'],before)
                elif category=='terminal':
                    s=adaptive.initial_state();s['served_direct']=i['served_direct']
                    self.assertEqual(adaptive.is_terminal(s,.3,exhausted=True),e['terminal_reason'])
                else:self.fail(category)

    def test_selection_excludes_families_and_prefers_lower_nearest_tier(self):
        pool=[dict(id=t,tier=t,family_id=t,micro_skill_id=t) for t in ('easy','hard')]
        self.assertEqual(adaptive.select_next(pool,adaptive.initial_state('medium'),{},'a')['id'],'easy')
        self.assertEqual(adaptive.select_next(pool,adaptive.initial_state('medium'),{},'a',['easy'])['id'],'hard')
        self.assertIsNone(adaptive.select_next(pool,adaptive.initial_state(),{},'a',['easy','hard']))

    def test_state_is_pure_and_hints_cannot_promote(self):
        state=adaptive.initial_state(); old=json.dumps(state)
        for _ in range(5):self.assertEqual(adaptive.apply_outcome(state,correct=True,independent=False)['tier'],'easy')
        self.assertEqual(json.dumps(state),old)
        state.update(scaffold_mode=True,exhausted_scaffolds=2)
        self.assertEqual(adaptive.is_terminal(state,.2),'struggle_handoff')
        self.assertEqual(adaptive.is_terminal(state,.2,expired=True),'time_expired')

class AdaptiveEndpointTests(APITestCase):
    def setUp(self):
        tests_phase0.PhaseZeroBoundaryTests.setUp(self)
        self.classroom.adaptive_engine_enabled=True;self.classroom.save()
        self.quest.delivery_mode='adaptive';self.quest.save()
        self.micro=MicroSkill.objects.create(skill=self.skill,code='g7_t1_add_numbers',name='Add')
        self.step.micro_skill=self.micro;self.step.save()
        self.problem.family_id='f0';self.problem.difficulty_tier='easy';self.problem.save()
        for n in range(1,12):
            p=Problem.objects.create(quest=self.quest,text=f'{n}+1',family_id=f'f{n}',difficulty_tier='easy' if n<4 else 'medium' if n<8 else 'hard')
            ScaffoldedStep.objects.create(problem=p,skill=self.skill,micro_skill=self.micro,presentation='direct',step_order=1,expected_regex='2')
        self.approve()

    def approve(self):
        for row in quest_snapshot(self.quest):
            meta={'purpose':'independent_assessment','support_level':'none','family_id':row['family_id'],'subskill_id':self.micro.code,'review_status':'approved','reviewed_by':str(self.teacher.pk),'reviewed_at':timezone.now().isoformat()}
            row['assessment_metadata']=meta;meta['review_fingerprint']=review_fingerprint(row)
            ScaffoldedStep.objects.filter(pk=row['id']).update(assessment_metadata=meta)

    def start(self):
        r=self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',{'completion_item_id':str(self.activity.pk)},format='json')
        self.assertEqual(r.status_code,200,r.data);return QuestAttempt.objects.get(pk=r.data['attempt_id'])

    def event(self,run,answer='2',**kw):
        run.refresh_from_db()
        return dict(event_id=str(uuid4()),occurred_at=timezone.now().isoformat(),attempt_id=str(run.pk),completion_item_id=str(self.activity.pk),step_id=run.adaptive_state['next_step_id'],answer=answer,**kw)

    def submit(self,event):return self.client.post('/api/v1/bkt/interaction/',event,format='json')

    def test_promotions_fast_track_bonus_idempotency_and_report(self):
        child=Skill.objects.create(name='Next',grade_level=7,term_number=1)
        ClassSkillPrerequisite.objects.create(class_ref=self.classroom,skill=child,required_skill=self.skill)
        run=self.start(); result=None
        for _ in range(6):
            event=self.event(run);result=self.submit(event);self.assertEqual(result.status_code,200,result.data)
        run.refresh_from_db();self.assertEqual(run.terminal_reason,'fast_track')
        self.assertEqual(result.data['unlocked_skill_ids'],[str(child.pk)])
        self.assertEqual(self.submit(event).data,result.data)
        self.assertEqual(RewardLedger.objects.filter(kind='mastery_bonus').count(),1)
        self.assertEqual(Interaction.objects.filter(attempt=run).count(),6)
        from .reporting import attempt_report
        report=attempt_report(run)
        self.assertEqual(report['adaptive']['terminal_reason'],'fast_track')
        self.assertGreater(report['rewards']['bonus_xp'],0)
        self.assertTrue(UserMastery.objects.get(user=self.student).is_mastered)

    def test_easy_farming_never_unlocks_even_above_threshold(self):
        self.quest.problems.update(difficulty_tier='easy');self.approve()
        run=self.start()
        for _ in range(6):self.assertEqual(self.submit(self.event(run)).status_code,200)
        from .mastery import mastery_state
        m=UserMastery.objects.get(user=self.student)
        self.assertGreater(m.p_l,.95);self.assertFalse(mastery_state(m)['is_mastered'])
        self.assertFalse(RewardLedger.objects.filter(kind='mastery_bonus').exists())

    def test_wrong_direct_opens_scaffold_diagnostic_only(self):
        for p in self.quest.problems.all():
            ScaffoldedStep.objects.create(problem=p,skill=self.skill,micro_skill=self.micro,presentation='scaffold',step_order=2,expected_regex='2')
        self.approve();run=self.start()
        r=self.submit(self.event(run,'wrong'));self.assertEqual(r.status_code,200,r.data)
        before=UserMastery.objects.get(user=self.student).p_l
        r=self.submit(self.event(run));self.assertEqual(r.status_code,200,r.data)
        self.assertFalse(r.data['mastery_eligible']);self.assertEqual(UserMastery.objects.get(user=self.student).p_l,before)
        self.assertEqual(UserMicroSkillMastery.objects.get(user=self.student).observations,2)

    def test_hint_is_server_observed_and_excluded_from_topic(self):
        run=self.start();event=self.event(run)
        Hint.objects.create(student=self.student,attempt=run,step_id=event['step_id'],hint_text='Help',hint_order=1)
        r=self.submit(event);self.assertEqual(r.status_code,200,r.data)
        self.assertFalse(r.data['mastery_eligible']);self.assertFalse(UserMastery.objects.filter(user=self.student).exists())
        self.assertEqual(UserMicroSkillMastery.objects.get().observations,1)

    def test_flag_and_invalid_pool_rejected(self):
        self.classroom.adaptive_engine_enabled=False;self.classroom.save()
        self.assertEqual(self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',{'completion_item_id':str(self.activity.pk)},format='json').status_code,403)
        self.classroom.adaptive_engine_enabled=True;self.classroom.save()
        self.step.micro_skill=None;self.step.save()
        self.assertEqual(self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',{'completion_item_id':str(self.activity.pk)},format='json').status_code,400)
        self.assertFalse(QuestAttempt.objects.exists())

    def test_mismatch_accepted_but_foreign_pool_and_arbitrary_scaffold_rejected(self):
        run=self.start();event=self.event(run)
        other=ScaffoldedStep.objects.filter(problem__quest=self.quest).exclude(pk=event['step_id']).first()
        event['step_id']=str(other.pk)
        r=self.submit(event);self.assertEqual(r.status_code,200,r.data);self.assertEqual(r.data['adaptive']['selection_mismatch'],1)
        self.assertEqual(self.submit({**self.event(run),'step_id':str(other.pk)}).status_code,400)

    def test_provisional_correctness_is_never_authoritative(self):
        run=self.start();r=self.submit(self.event(run,'wrong',client_provisional={'is_correct':True,'p_l':1,'tier':'hard'}))
        self.assertEqual(r.status_code,200,r.data);self.assertFalse(r.data['is_correct']);self.assertEqual(r.data['xp_awarded'],0)

    def test_exposed_pool_cannot_be_farmed_in_new_run(self):
        run=self.start();event=self.event(run);self.submit(event)
        QuestAttempt.objects.filter(pk=run.pk).update(state='cancelled')
        other=self.start()
        self.assertIn(Interaction.objects.get(event_id=event['event_id']).step.problem.family_id,other.adaptive_state['exposed_families'])

    def test_timeout_finalizes_without_grading(self):
        from datetime import timedelta
        run=self.start();QuestAttempt.objects.filter(pk=run.pk).update(expires_at=timezone.now()-timedelta(seconds=1))
        r=self.client.post(f'/api/v1/quests/{self.quest.pk}/finalize/',{'attempt_id':str(run.pk)},format='json')
        self.assertEqual(r.status_code,200,r.data);run.refresh_from_db();self.assertEqual(run.terminal_reason,'time_expired');self.assertFalse(Interaction.objects.exists())

    def test_practice_scaffolds_then_retry_never_updates_topic(self):
        from sinag_core.models import QuestAssignment
        QuestAssignment.objects.filter(quest=self.quest,class_ref=self.classroom).update(mode='practice')
        for p in self.quest.problems.all():
            ScaffoldedStep.objects.create(problem=p,skill=self.skill,micro_skill=self.micro,presentation='scaffold',step_order=2,expected_regex='2')
        self.approve();run=self.start();first=self.event(run)
        self.assertEqual(self.submit({**first,'answer':'wrong'}).status_code,200)
        self.assertEqual(self.submit(self.event(run)).status_code,200)
        retry=self.event(run);self.assertEqual(retry['step_id'],first['step_id'])
        r=self.submit(retry);self.assertEqual(r.status_code,200,r.data)
        self.assertFalse(UserMastery.objects.filter(user=self.student).exists())
        run.refresh_from_db();self.assertEqual(run.adaptive_state['served_direct'],1)

    def test_hint_weighted_policy_still_requires_independent_hard_evidence(self):
        self.classroom.mastery_evidence_policy=WEIGHTED_POLICY;self.classroom.save()
        run=self.start();event=self.event(run)
        Hint.objects.create(student=self.student,attempt=run,step_id=event['step_id'],hint_text='Help',hint_order=1)
        r=self.submit(event);self.assertEqual(r.status_code,200,r.data)
        self.assertTrue(r.data['mastery_eligible'])
        run.refresh_from_db();self.assertEqual(run.adaptive_state['eligible_observations'],0)
        self.assertEqual(run.adaptive_state['streak'],0)

    def test_arbitrary_scaffold_outside_pool_and_revoked_class_are_rejected(self):
        run=self.start()
        other=ScaffoldedStep.objects.create(problem=self.problem,skill=self.skill,micro_skill=self.micro,presentation='scaffold',step_order=2,expected_regex='2')
        self.assertEqual(self.submit({**self.event(run),'step_id':str(other.pk)}).status_code,403)
        self.classroom.adaptive_engine_enabled=False;self.classroom.save()
        # Content changed too; either content-version rejection or disabled flag rejects.
        self.assertIn(self.submit(self.event(run)).status_code,[400,403])
        self.assertFalse(Interaction.objects.exists())

    def test_grading_error_rolls_back_without_awards(self):
        self.step.expected_regex='[';self.step.save();self.approve()
        run=self.start()
        e=self.event(run);e['step_id']=str(self.step.pk)
        r=self.submit(e);self.assertEqual(r.status_code,400,r.data)
        self.assertFalse(Interaction.objects.exists());self.assertFalse(UserMicroSkillMastery.objects.exists())
        self.assertFalse(RewardLedger.objects.filter(kind__in=['step_completion','mastery_bonus']).exists())

    def test_unreviewed_direct_only_updates_diagnostic_track(self):
        ScaffoldedStep.objects.filter(problem__quest=self.quest).update(assessment_metadata={})
        run=self.start();r=self.submit(self.event(run));self.assertEqual(r.status_code,200,r.data)
        self.assertFalse(r.data['mastery_eligible']);self.assertFalse(UserMastery.objects.exists())
        self.assertEqual(UserMicroSkillMastery.objects.get().observations,1)

    def test_early_exhaustion_is_not_mastery(self):
        self.quest.problems.exclude(pk=self.problem.pk).delete()
        run=self.start();r=self.submit(self.event(run));self.assertEqual(r.status_code,200,r.data)
        self.assertEqual(r.data['adaptive']['terminal_reason'],'pool_exhausted')
        self.assertFalse(r.data['is_mastered']);self.assertEqual(r.data['bonus_xp'],0)


from unittest import skipUnless
from django.db import connection, close_old_connections
from rest_framework.test import APITransactionTestCase, APIClient

@skipUnless(connection.vendor == 'postgresql', 'Requires isolated PostgreSQL')
class AdaptiveConcurrencyTests(APITransactionTestCase):
    setUp = AdaptiveEndpointTests.setUp
    approve = AdaptiveEndpointTests.approve
    start = AdaptiveEndpointTests.start
    event = AdaptiveEndpointTests.event

    def test_duplicate_adaptive_event_updates_both_tracks_once(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        run=self.start();event=self.event(run);barrier=Barrier(2)
        def send(_):
            close_old_connections()
            try:
                client=APIClient();client.force_authenticate(self.student)
                barrier.wait(timeout=10)
                return client.post('/api/v1/bkt/interaction/',event,format='json')
            finally:close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as executor:
            responses=list(executor.map(send,range(2)))
        self.assertEqual([r.status_code for r in responses],[200,200])
        self.assertEqual(responses[0].data,responses[1].data)
        self.assertEqual(Interaction.objects.filter(attempt=run).count(),1)
        self.assertEqual(UserMicroSkillMastery.objects.get(user=self.student).observations,1)
        run.refresh_from_db();self.assertEqual(run.adaptive_state['eligible_observations'],1)
        self.assertEqual(RewardLedger.objects.filter(kind='step_completion').count(),1)
