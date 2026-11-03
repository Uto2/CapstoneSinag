"""Pack authorization, deterministic versioning and D2 redaction."""
from . import tests_adaptive_bkt
from rest_framework.test import APITestCase
from sinag_core.models import QuestAssignment, UserMastery
from .answer_hashing import answer_hash

class AdaptivePackTests(APITestCase):
    setUp = tests_adaptive_bkt.AdaptiveEndpointTests.setUp
    approve = tests_adaptive_bkt.AdaptiveEndpointTests.approve
    start = tests_adaptive_bkt.AdaptiveEndpointTests.start

    def pack(self,run):
        return self.client.get(f'/api/v1/quests/{self.quest.pk}/adaptive-pack/',{'attempt_id':str(run.pk)})

    def test_owned_pack_is_redacted_hashed_and_stable(self):
        run=self.start();a=self.pack(run);self.assertEqual(a.status_code,200,a.data)
        self.assertEqual(a.data,self.pack(run).data)
        self.assertEqual(a.data['model_version'],'bkt-tiered-v1')
        for row in a.data['steps']:
            for field in ['expected_regex','expected_display','answer_spec','widget_config']:
                self.assertNotIn(field,row)
            self.assertIn(answer_hash('2',row['answer_key']['salt']),row['answer_key']['hashes'])
        self.assertFalse(UserMastery.objects.exists())

    def test_other_user_and_teacher_cannot_read_student_pack(self):
        run=self.start()
        for user in [self.outsider,self.teacher]:
            self.client.force_authenticate(user)
            self.assertIn(self.pack(run).status_code,[403,404])

    def test_unpublished_disabled_and_changed_content_rejected(self):
        run=self.start();self.activity.status='draft';self.activity.save()
        self.assertEqual(self.pack(run).status_code,403)
        self.activity.status='published';self.activity.save()
        self.classroom.adaptive_engine_enabled=False;self.classroom.save()
        self.assertEqual(self.pack(run).status_code,403)
        self.classroom.adaptive_engine_enabled=True;self.classroom.save()
        self.step.instruction='Edited';self.step.save()
        self.assertEqual(self.pack(run).status_code,400)

    def test_practice_pack_can_include_widget_spec(self):
        QuestAssignment.objects.filter(quest=self.quest,class_ref=self.classroom).update(mode='practice')
        self.step.answer_spec={'kind':'point','x':2};self.step.save()
        run=self.start();r=self.pack(run);self.assertEqual(r.status_code,200,r.data)
        self.assertEqual(next(x for x in r.data['steps'] if x['id']==str(self.step.pk))['answer_spec'],self.step.answer_spec)
