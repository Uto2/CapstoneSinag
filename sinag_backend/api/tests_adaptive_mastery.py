from uuid import uuid4
import io
import json
from django.core.management import call_command
from django.utils import timezone
from django.test import SimpleTestCase
from rest_framework.test import APITestCase
from sinag_core.models import Interaction, UserMastery, LessonItemProgress, RewardLedger
from bkt_engine.utils import effective_guess_probability, update_bkt_probability
from . import tests_phase0
from .evidence import summarize_evidence


class AdaptiveMasteryTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def submit(self):
        run = self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)}, format='json')
        self.assertEqual(run.status_code, 200, run.data)
        event = {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(),
            'step_id': str(self.step.pk), 'answer': '2', 'completion_item_id': str(self.activity.pk),
            'attempt_id': run.data['attempt_id']}
        return event, self.client.post('/api/v1/bkt/interaction/', event, format='json')

    def skill_row(self):
        result = self.client.get('/api/v1/classes/my-lesson-modules/')
        self.assertEqual(result.status_code, 200)
        return next(row for row in result.data['skills'] if row['id'] == str(self.skill.pk))

    def test_completion_does_not_create_mastery_and_zero_is_assessed(self):
        for item in [self.note, self.activity, self.poll]:
            LessonItemProgress.objects.create(student=self.student, item=item)
        self.assertIsNone(self.skill_row()['mastery_p'])
        self.assertEqual(self.skill_row()['mastery_status'], 'not_assessed')
        mastery = UserMastery.objects.create(user=self.student, skill=self.skill, p_l=0)
        self.assertEqual(self.skill_row()['mastery_p'], 0)
        self.assertEqual(self.skill_row()['mastery_status'], 'learning')
        mastery.p_l = .96; mastery.save()
        self.assertEqual(self.skill_row()['mastery_status'], 'mastered')

    def test_live_guess_is_recorded_without_changing_baseline_and_replay_is_stable(self):
        self.step.step_type = 'multiple_choice'; self.step.options = ['2', '3']; self.step.save()
        event, response = self.submit()
        self.assertEqual(response.status_code, 200, response.data)
        record = UserMastery.objects.get(user=self.student, skill=self.skill)
        self.assertAlmostEqual(record.p_l, update_bkt_probability(.3, .1, .2, .5, True))
        self.assertEqual(record.p_g, .2)
        params = Interaction.objects.get().mastery_parameters
        self.assertEqual(params['p_g'], .5)
        self.assertEqual(params['baseline_p_g'], .2)
        self.assertEqual(params['model_version'], 'format-aware-guess-v1')
        replay = self.client.post('/api/v1/bkt/interaction/', event, format='json')
        self.assertEqual(replay.data, response.data)
        self.assertEqual(Interaction.objects.count(), 1)
        record.refresh_from_db()
        self.assertAlmostEqual(record.p_l, response.data['bkt_probability'], places=4)

    def test_invalid_parameter_rolls_back_answer_rewards_and_mastery(self):
        record = UserMastery.objects.create(user=self.student, skill=self.skill, p_s=.9, p_g=.2)
        _, response = self.submit()
        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.data['code'], 'invalid_mastery_configuration')
        self.assertFalse(Interaction.objects.exists())
        self.assertFalse(RewardLedger.objects.filter(kind='step_completion').exists())
        record.refresh_from_db(); self.assertEqual(record.p_l, .3)

    def test_readonly_audit_uses_recorded_evidence_without_changing_access(self):
        self.submit()
        before = list(UserMastery.objects.values('p_l', 'is_mastered'))
        output = io.StringIO()
        call_command('audit_adaptive_evidence', class_id=str(self.classroom.pk), minimum_problems=3, stdout=output)
        report = json.loads(output.getvalue())
        self.assertFalse(report['enforced'])
        self.assertEqual(report['evidence_states'], {'insufficient': 1})
        self.assertEqual(report['published_problem_counts_by_skill'][str(self.skill.pk)], 1)
        self.assertEqual(before, list(UserMastery.objects.values('p_l', 'is_mastered')))


class BktParameterTests(SimpleTestCase):
    def test_multiple_steps_of_one_problem_do_not_count_as_multiple_problems(self):
        rows = [{'step_id': str(i), 'problem_id': 'one', 'mastery_eligible': True} for i in range(5)]
        rows.append({'step_id': 'practice', 'problem_id': 'two', 'mastery_eligible': False})
        result = summarize_evidence(rows, .99, minimum_problems=3)
        self.assertEqual(result['distinct_problems'], 1)
        self.assertFalse(result['candidate_progression_ready'])
        self.assertFalse(result['enforced'])
        self.assertIsNone(summarize_evidence(rows, .99)['candidate_progression_ready'])
        self.assertEqual(summarize_evidence([], .99)['evidence_status'], 'legacy_unverified')
        self.assertEqual(summarize_evidence([], None)['evidence_status'], 'not_assessed')

    def test_formats_and_invalid_options(self):
        self.assertEqual(effective_guess_probability(.2, 'multiple_choice', ['a', 'b', 'c', 'd']), .25)
        self.assertEqual(effective_guess_probability(.2, 'text_input'), .2)
        for options in [None, [], ['a'], ['A', ' a '], ['a', ''], ['a', 2]]:
            with self.subTest(options=options), self.assertRaises(ValueError):
                effective_guess_probability(.2, 'multiple_choice', options)

    def test_invalid_parameters_cannot_produce_probability(self):
        for params in [(float('nan'), .1, .1, .2), (.3, 1, .1, .2), (.3, .1, 0, .2), (.3, .1, .9, .2)]:
            with self.subTest(params=params), self.assertRaises(ValueError):
                update_bkt_probability(*params, True)
