from datetime import datetime
from rest_framework.test import APITestCase
from . import tests_adaptive_bkt


class WorkspacePolicyTests(APITestCase):
    setUp = tests_adaptive_bkt.AdaptiveEndpointTests.setUp
    approve = tests_adaptive_bkt.AdaptiveEndpointTests.approve
    start = tests_adaptive_bkt.AdaptiveEndpointTests.start

    def test_calculator_default_disabled_and_teacher_scoped(self):
        url=f'/api/v1/classes/{self.classroom.pk}/'
        self.assertFalse(self.classroom.calculator_enabled)
        self.assertEqual(self.client.patch(url,{'calculator_enabled':True}).status_code,403)
        self.client.force_authenticate(self.other_teacher)
        self.assertEqual(self.client.patch(url,{'calculator_enabled':True}).status_code,404)
        self.client.force_authenticate(self.teacher)
        response=self.client.patch(url,{'calculator_enabled':True})
        self.assertEqual(response.status_code,200,response.data)
        self.assertTrue(response.data['calculator_enabled'])

    def test_run_bound_policy_in_pack_and_revocation(self):
        run=self.start()
        url=f'/api/v1/quests/{self.quest.pk}/workspace-policy/'
        policy=self.client.get(url,{'attempt_id':str(run.pk)}).data
        self.assertFalse(policy['calculator_enabled'])
        self.assertEqual(policy['owner_id'],str(self.student.pk))
        self.assertEqual((datetime.fromisoformat(policy['valid_until'])-datetime.fromisoformat(policy['issued_at'])).total_seconds(),300)
        self.classroom.calculator_enabled=True;self.classroom.save()
        pack=self.client.get(f'/api/v1/quests/{self.quest.pk}/adaptive-pack/',{'attempt_id':str(run.pk)})
        self.assertTrue(pack.data['workspace_policy']['calculator_enabled'])
        self.classroom.calculator_enabled=False;self.classroom.save()
        self.assertFalse(self.client.get(url,{'attempt_id':str(run.pk)}).data['calculator_enabled'])
        self.client.force_authenticate(self.outsider)
        self.assertIn(self.client.get(url,{'attempt_id':str(run.pk)}).status_code,[403,404])
        self.client.force_authenticate(self.student)
        self.module.is_published=False;self.module.save()
        self.assertIn(self.client.get(url,{'attempt_id':str(run.pk)}).status_code,[403,404])
