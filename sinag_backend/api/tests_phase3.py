from uuid import uuid4
from datetime import timedelta
from unittest.mock import patch
from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import (Skill, UserMastery, Interaction, QuestAttempt, Hint,
    LessonModule, Enrollment, LearningAccessOverride, ClassSkillPrerequisite, RewardLedger)
from api.grading import grade_answer, normalize_answer, validated_pattern, InvalidAnswerPattern
from api.mastery import mastery_state
from api.availability import module_status
from bkt_engine.utils import process_student_interaction
from . import tests_phase0


class ProgressionPolicyTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def test_student_term_metadata_matches_class_release_and_hides_locked_items(self):
        self.classroom.term1_locked = True
        self.classroom.term2_locked = False
        self.classroom.term3_locked = True
        self.classroom.save()
        response = self.client.get('/api/v1/classes/my-lesson-modules/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['terms'], [
            {'term_number': 1, 'is_locked': True},
            {'term_number': 2, 'is_locked': False},
            {'term_number': 3, 'is_locked': True},
        ])
        row = next(m for m in response.data['modules'] if m['id'] == str(self.module.pk))
        self.assertEqual(row['term_number'], self.module.skill.term_number)
        self.assertTrue(row['is_locked'])
        self.assertEqual(row['items'], [])

    def test_term_metadata_does_not_allow_teacher_or_unenrolled_student_access(self):
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.get('/api/v1/classes/my-lesson-modules/').status_code, 403)
        self.client.force_authenticate(self.student)
        Enrollment.objects.filter(student=self.student).delete()
        self.assertEqual(self.client.get('/api/v1/classes/my-lesson-modules/').status_code, 404)

    def start(self):
        return self.client.post(f'/api/v1/quests/{self.quest.pk}/start/',
            {'completion_item_id': str(self.activity.pk)}, format='json')

    def event(self, run, **changes):
        return {'event_id': str(uuid4()), 'occurred_at': timezone.now().isoformat(),
            'attempt_id': str(run), 'completion_item_id': str(self.activity.pk),
            'step_id': str(self.step.pk), 'answer': '2', **changes}

    def answer(self, event):
        return self.client.post('/api/v1/bkt/interaction/', event, format='json')

    def graph(self, edges):
        self.client.force_authenticate(self.teacher)
        return self.client.put(f'/api/v1/classes/{self.classroom.pk}/skill-prerequisites/', {'edges': edges}, format='json')

    def edge(self, parent, child):
        return {'skill_id': str(parent.pk), 'required_skill_id': str(child.pk)}

    def grant(self, **changes):
        self.client.force_authenticate(self.teacher)
        return self.client.post(f'/api/v1/classes/{self.classroom.pk}/access-overrides/',
            {'student_id': str(self.student.pk), 'module_id': str(self.module.pk),
             'reason': 'Teacher supervised diagnostic access.', 'gates': ['term_locked'], **changes}, format='json')

    def test_one_lock_reason_for_summary_reads_start_grading_hint_poll_and_finalizer(self):
        run = self.start().data['attempt_id']
        self.classroom.term1_locked = True; self.classroom.save()
        listing = self.client.get('/api/v1/classes/my-lesson-modules/').data['modules'][0]
        self.assertTrue(listing['is_locked']); self.assertEqual(listing['availability']['code'], 'term_locked')
        self.assertEqual(listing['items'], [])
        responses = [self.client.get(f'/api/v1/modules/{self.module.pk}/'),
            self.client.get(f'/api/v1/items/{self.note.pk}/'),
            self.client.get(f'/api/v1/quests/{self.quest.pk}/'), self.start(), self.answer(self.event(run)),
            self.client.post('/api/v1/rag/generate-hint/', {'event_id': str(uuid4()), 'attempt_id': run,
                'step_id': str(self.step.pk), 'completion_item_id': str(self.activity.pk)}, format='json'),
            self.client.post(f'/api/v1/items/{self.poll.pk}/poll-response/', {'choice': 'opt_0'}, format='json'),
            self.client.post(f'/api/v1/quests/{self.quest.pk}/finalize/', {'attempt_id': run}, format='json')]
        for response in responses:
            self.assertEqual(response.status_code, 403, response.data)
            self.assertEqual(response.data['code'], 'term_locked')
            self.assertTrue(response.data['next_action'])
        self.assertFalse(Interaction.objects.exists()); self.assertFalse(Hint.objects.exists())

    def test_scheduled_release_and_unpublished_have_explicit_reasons(self):
        self.module.unlock_at = timezone.now() + timedelta(days=1); self.module.save()
        self.assertEqual(self.start().data['code'], 'scheduled_release')
        self.module.is_published = False; self.module.save()
        self.assertEqual(self.client.get(f'/api/v1/modules/{self.module.pk}/').data['code'], 'unpublished')

    def test_locked_homework_preview_explains_access_without_sending_problems(self):
        self.classroom.term1_locked = True; self.classroom.save()
        response = self.client.get('/api/v1/classes/my-modules/')
        self.assertEqual(response.status_code, 200)
        preview = response.data['modules'][0]
        self.assertEqual(preview['availability']['code'], 'term_locked'); self.assertEqual(preview['problems'], [])

    def test_admin_uses_unrounded_95_percent_status_and_teacher_missing_is_null(self):
        UserMastery.objects.create(user=self.student, skill=self.skill, p_l=.946, is_mastered=True)
        self.client.force_authenticate(self.admin)
        response = self.client.get('/api/v1/admin/analytics/mastery/')
        student = response.data['students'][0]
        self.assertEqual(student['mastery'][str(self.skill.pk)], 95)
        self.assertEqual(student['mastery_status'][str(self.skill.pk)], 'learning')
        self.assertEqual(response.data['mastery_threshold'], .95)
        UserMastery.objects.all().delete(); self.client.force_authenticate(self.teacher)
        heatmap = self.client.get(f'/api/v1/classes/{self.classroom.pk}/analytics/').data['heatmap']
        self.assertIsNone(heatmap[0]['p_l']); self.assertEqual(heatmap[0]['mastery_status'], 'not_assessed')

    def test_manual_question_create_and_update_validate_before_writing(self):
        self.client.force_authenticate(self.admin)
        for pattern in ['(a+)+', '.*', '[']:
            response = self.client.post('/api/v1/admin/problems/create/', {'skill_id': str(self.skill.pk),
                'problem_text': 'New question', 'quest_name': 'Rejected unsafe quiz', 'steps': [{'expected_regex': pattern}]}, format='json')
            self.assertEqual(response.status_code, 400)
        response = self.client.put(f'/api/v1/admin/problems/{self.problem.pk}/', {'text': 'Must roll back',
            'steps': [{'id': str(self.step.pk), 'expected_regex': '(a+)+'}]}, format='json')
        self.assertEqual(response.status_code, 400)
        self.problem.refresh_from_db(); self.assertEqual(self.problem.text, '1+1')

    @patch('rag_engine.views.generate_hint', return_value='Think about addition.')
    def test_hint_from_cancelled_run_still_makes_step_assisted(self, generated):
        run = self.start().data['attempt_id']
        self.client.post('/api/v1/rag/generate-hint/', {'event_id': str(uuid4()), 'attempt_id': run,
            'step_id': str(self.step.pk), 'completion_item_id': str(self.activity.pk)}, format='json')
        QuestAttempt.objects.filter(pk=run).update(state='cancelled')
        response = self.answer(self.event(self.start().data['attempt_id']))
        self.assertFalse(response.data['mastery_eligible']); self.assertEqual(response.data['evidence_exclusion_reason'], 'hinted')

    def test_override_does_not_extend_attempt_deadline(self):
        run = self.start().data['attempt_id']
        QuestAttempt.objects.filter(pk=run).update(expires_at=timezone.now() - timedelta(minutes=1))
        self.classroom.term1_locked = True; self.classroom.save(); self.grant()
        self.client.force_authenticate(self.student)
        response = self.answer(self.event(run)); self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['code'], 'attempt_expired'); self.assertFalse(Interaction.objects.exists())

    def test_long_answer_is_rejected_without_awarding_credit(self):
        response = self.answer(self.event(self.start().data['attempt_id'], answer=' ' * 1000 + '2'))
        self.assertEqual(response.status_code, 400); self.assertFalse(Interaction.objects.exists())

    def test_readonly_content_audit_reports_valid_content_without_answer_keys(self):
        from io import StringIO
        from django.core.management import call_command
        self.step.expected_regex = 'privategradingkey'; self.step.expected_display = 'privategradingkey'; self.step.save()
        output = StringIO(); call_command('audit_answer_patterns', stdout=output)
        self.assertIn('0 blocking issues', output.getvalue()); self.assertNotIn('privategradingkey', output.getvalue())
        self.step.refresh_from_db(); self.assertEqual(self.step.expected_regex, 'privategradingkey')

    def test_readonly_content_audit_fails_for_unsafe_legacy_pattern(self):
        from io import StringIO
        from django.core.management import call_command, CommandError
        self.step.expected_regex = '(a+)+'; self.step.save()
        output = StringIO()
        with self.assertRaises(CommandError): call_command('audit_answer_patterns', stdout=output)
        self.assertIn(str(self.step.pk), output.getvalue()); self.assertNotIn('(a+)+', output.getvalue())

    def test_current_skill_is_not_its_own_mastery_gate(self):
        self.assertFalse(UserMastery.objects.exists())
        self.assertEqual(self.start().status_code, 200)

    def test_only_explicit_prerequisite_mastery_at_95_percent_opens_learning(self):
        prior = Skill.objects.create(name='Prerequisite', grade_level=7, term_number=1)
        self.skill.parent_skill = prior; self.skill.save()
        self.assertTrue(module_status(self.student, self.module)['available'])
        self.assertEqual(self.graph([self.edge(self.skill, prior)]).status_code, 200)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.start().data['code'], 'prerequisite_not_mastered')
        mastery = UserMastery.objects.create(user=self.student, skill=prior, p_l=.94, is_mastered=True)
        self.assertEqual(self.start().status_code, 403)
        mastery.p_l = .95; mastery.is_mastered = False; mastery.save()
        self.assertEqual(self.start().status_code, 200)

    def test_transitive_skill_prerequisites_require_all_ancestors(self):
        prior = Skill.objects.create(name='Prior', grade_level=7, term_number=1)
        root = Skill.objects.create(name='Root', grade_level=7, term_number=1)
        self.graph([self.edge(self.skill, prior), self.edge(prior, root)])
        UserMastery.objects.create(user=self.student, skill=prior, p_l=.99)
        self.assertEqual(module_status(self.student, self.module)['code'], 'prerequisite_not_mastered')
        UserMastery.objects.create(user=self.student, skill=root, p_l=.95)
        self.assertTrue(module_status(self.student, self.module)['available'])

    def test_graph_self_cycles_duplicates_and_missing_references_roll_back(self):
        prior = Skill.objects.create(name='Prior', grade_level=7, term_number=1)
        good = [self.edge(self.skill, prior)]; self.graph(good)
        for edges in [[self.edge(self.skill, self.skill)], good + [self.edge(prior, self.skill)],
                      good * 2, [{'skill_id': str(self.skill.pk), 'required_skill_id': str(uuid4())}], [{}]]:
            self.assertEqual(self.graph(edges).status_code, 400)
            self.assertEqual(ClassSkillPrerequisite.objects.count(), 1)

    def test_deleting_required_skill_returns_conflict_and_keeps_graph(self):
        prior = Skill.objects.create(name='Prior', grade_level=7, term_number=1)
        self.graph([self.edge(self.skill, prior)])
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.delete(f'/api/v1/admin/skills/{prior.pk}/').status_code, 409)
        self.assertTrue(Skill.objects.filter(pk=prior.pk).exists()); self.assertEqual(ClassSkillPrerequisite.objects.count(), 1)

    def test_module_self_cycle_foreign_and_missing_references_are_rejected(self):
        other = LessonModule.objects.create(class_ref=self.other_class, skill=self.skill, title='Foreign')
        prior = LessonModule.objects.create(class_ref=self.classroom, skill=self.skill, title='Prior', prerequisite=self.module)
        self.client.force_authenticate(self.teacher)
        for prerequisite in [self.module.pk, prior.pk, other.pk, uuid4()]:
            response = self.client.patch(f'/api/v1/modules/{self.module.pk}/', {'prerequisite': str(prerequisite)}, format='json')
            self.assertEqual(response.status_code, 400, response.data)
        self.module.refresh_from_db(); self.assertIsNone(self.module.prerequisite)

    def test_invalid_graph_in_database_fails_closed(self):
        LessonModule.objects.filter(pk=self.module.pk).update(prerequisite=self.module)
        self.assertEqual(self.start().data['code'], 'invalid_prerequisite')

    def test_student_school_admin_and_foreign_teacher_cannot_change_rules(self):
        for user in [self.student, self.admin, self.other_teacher]:
            self.client.force_authenticate(user)
            for endpoint, method, payload in [('skill-prerequisites', 'put', {'edges': []}),
                ('access-overrides', 'post', {'reason': 'Unauthorized access'})]:
                response = getattr(self.client, method)(f'/api/v1/classes/{self.classroom.pk}/{endpoint}/', payload, format='json')
                self.assertIn(response.status_code, [403, 404])
        self.assertFalse(LearningAccessOverride.objects.exists())

    def test_override_audited_and_expiry_revocation_remove_access(self):
        self.classroom.term1_locked = True; self.classroom.save()
        response = self.grant(); self.assertEqual(response.status_code, 201, response.data)
        grant = LearningAccessOverride.objects.get(pk=response.data['id'])
        self.assertEqual(grant.granted_by, self.teacher); self.assertTrue(grant.reason)
        self.client.force_authenticate(self.student); self.assertEqual(self.start().status_code, 200)
        self.client.force_authenticate(self.teacher)
        response = self.client.post(f'/api/v1/classes/{self.classroom.pk}/access-overrides/{grant.pk}/revoke/')
        self.assertEqual(response.status_code, 200)
        self.client.force_authenticate(self.student); self.assertEqual(self.start().status_code, 403)
        grant.revoked_at = None; grant.expires_at = timezone.now() - timedelta(seconds=1); grant.save()
        self.assertEqual(self.start().status_code, 403)

    def test_override_requires_reason_enrolled_student_and_bounded_expiry(self):
        for changes in [{'reason': 'tiny'}, {'student_id': str(self.outsider.pk)}, {'gates': ['unpublished']},
                        {'expires_at': (timezone.now() - timedelta(days=1)).isoformat()},
                        {'expires_at': (timezone.now() + timedelta(days=31)).isoformat()}, {'gates': []}]:
            response = self.grant(**changes); self.assertIn(response.status_code, [400, 403], response.data)
        self.assertFalse(LearningAccessOverride.objects.exists())

    def test_override_must_cover_every_gate_and_cannot_bypass_publication(self):
        self.classroom.term1_locked = True; self.classroom.save()
        self.module.unlock_at = timezone.now() + timedelta(days=1); self.module.save()
        self.grant(); self.client.force_authenticate(self.student); self.assertEqual(self.start().status_code, 403)
        self.grant(gates=['term_locked', 'scheduled_release']); self.client.force_authenticate(self.student)
        self.assertEqual(self.start().status_code, 200)
        self.activity.status = 'draft'; self.activity.save(); self.assertEqual(self.start().data['code'], 'unpublished')

    def test_override_cannot_bypass_enrollment_school_or_changed_class_owner(self):
        self.classroom.term1_locked = True; self.classroom.save(); self.grant()
        self.client.force_authenticate(self.student)
        self.student.school = self.other_school; self.student.save(); self.assertEqual(self.start().status_code, 404)
        self.assertEqual(self.client.get('/api/v1/classes/my-lesson-modules/').status_code, 403)
        self.student.school = self.school; self.student.save()
        Enrollment.objects.filter(student=self.student).delete(); self.assertEqual(self.start().status_code, 404)
        Enrollment.objects.create(student=self.student, enrolled_class=self.classroom)
        self.classroom.teacher = self.other_teacher; self.classroom.save()
        self.assertFalse(module_status(self.student, self.module)['available'])

    def test_standalone_assignment_uses_same_reason_and_explicit_override(self):
        self.activity.delete(); assignment = self.quest.assignments.get()
        self.classroom.term1_locked = True; self.classroom.save()
        self.assertEqual(self.client.get(f'/api/v1/quests/{self.quest.pk}/').data['code'], 'term_locked')
        response = self.grant(module_id=None, assignment_id=str(assignment.pk)); self.assertEqual(response.status_code, 201)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.post(f'/api/v1/quests/{self.quest.pk}/start/', {'assignment_id': str(assignment.pk)}, format='json').status_code, 200)

    def test_linked_quiz_override_must_target_module(self):
        response = self.grant(module_id=None, assignment_id=str(self.quest.assignments.get().pk))
        self.assertEqual(response.status_code, 400)

    def test_assessment_first_response_final_and_exact_event_replay_safe(self):
        from sinag_core.models import ScaffoldedStep
        ScaffoldedStep.objects.create(problem=self.problem, skill=self.skill, step_order=2, expected_regex='3')
        run = self.start().data['attempt_id']; event = self.event(run, answer='wrong')
        first = self.answer(event); self.assertEqual(first.status_code, 200)
        probability = UserMastery.objects.get(user=self.student).p_l
        self.assertEqual(self.answer(self.event(run)).data['code'], 'answer_already_submitted')
        self.assertEqual(self.answer(event).data, first.data)
        self.assertEqual(Interaction.objects.count(), 1)
        self.assertEqual(UserMastery.objects.get(user=self.student).p_l, probability)
        self.assertIsNone(first.data['feedback']['expected_answer'])

    def test_practice_retries_complete_only_after_correct_answer_without_mastery(self):
        self.quest.assignments.update(mode='practice'); self.step.expected_display = '2'; self.step.save()
        run = self.start().data['attempt_id']
        wrong = self.answer(self.event(run, answer='wrong'))
        self.assertFalse(wrong.data['completion']['quest_complete'])
        self.assertEqual(wrong.data['feedback']['expected_answer'], '2')
        self.assertFalse(wrong.data['mastery_eligible']); self.assertEqual(wrong.data['mastery_status'], 'not_assessed')
        self.assertEqual(self.start().data['submitted_step_ids'], [])
        correct = self.answer(self.event(run)); self.assertTrue(correct.data['completion']['quest_complete'])
        self.assertFalse(UserMastery.objects.exists()); self.assertEqual(Interaction.objects.count(), 2)

    def test_only_first_unseen_assessment_is_mastery_evidence(self):
        event = self.event(self.start().data['attempt_id']); first = self.answer(event)
        self.assertTrue(first.data['mastery_eligible'])
        probability = UserMastery.objects.get(user=self.student).p_l
        # Isolate evidence policy from the pending-follow-up navigation gate.
        from sinag_core.models import AIDraftJob
        AIDraftJob.objects.filter(source_attempt_id=event['attempt_id']).update(status='cancelled')
        next_run = self.start().data['attempt_id']; second = self.answer(self.event(next_run))
        self.assertFalse(second.data['mastery_eligible']); self.assertEqual(second.data['evidence_exclusion_reason'], 'previously_seen')
        self.assertEqual(second.data['xp_awarded'], 0)
        self.assertEqual(UserMastery.objects.get(user=self.student).p_l, probability)
        self.assertEqual(RewardLedger.objects.filter(kind='step_completion').count(), 1)

    def test_legacy_step_exposure_prevents_new_mastery_evidence(self):
        Interaction.objects.create(user=self.student, step=self.step, is_correct=False)
        response = self.answer(self.event(self.start().data['attempt_id']))
        self.assertFalse(response.data['mastery_eligible']); self.assertFalse(UserMastery.objects.exists())

    @patch('rag_engine.views.generate_hint', return_value='Think about addition.')
    def test_server_hint_record_excludes_evidence_even_when_client_denies_hint(self, generated):
        run = self.start().data['attempt_id']
        self.assertEqual(self.client.post('/api/v1/rag/generate-hint/', {'event_id': str(uuid4()), 'attempt_id': run,
            'step_id': str(self.step.pk), 'completion_item_id': str(self.activity.pk)}, format='json').status_code, 201)
        response = self.answer(self.event(run, used_hint=False))
        self.assertFalse(response.data['mastery_eligible']); self.assertEqual(response.data['evidence_exclusion_reason'], 'hinted')
        self.assertFalse(UserMastery.objects.exists()); self.assertTrue(response.data['completion']['quest_complete'])

    def test_mastery_flag_is_not_sticky_and_missing_is_not_assessed(self):
        self.assertEqual(mastery_state(None)['mastery_status'], 'not_assessed')
        self.assertIsNone(mastery_state(None)['p_l'])
        record = UserMastery.objects.create(user=self.student, skill=self.skill, p_l=.95, is_mastered=True)
        record = process_student_interaction(record, False)
        self.assertLess(record.p_l, .95); self.assertFalse(record.is_mastered)

    def test_student_payload_hides_answers_and_embedded_activity_content(self):
        self.step.expected_display = '2'; self.step.save()
        self.activity.content = {'answer_plain': '2', 'steps': [{'expected_regex': '2'}]}; self.activity.save()
        for endpoint in [f'/api/v1/quests/{self.quest.pk}/', f'/api/v1/problems/{self.problem.pk}/']:
            data = self.client.get(endpoint).data
            steps = data['problems'][0]['steps'] if 'problems' in data else data['steps']
            self.assertNotIn('expected_display', steps[0]); self.assertNotIn('expected_regex', steps[0]); self.assertEqual(steps[0]['hints'], [])
        data = self.client.get(f'/api/v1/modules/{self.module.pk}/').data
        item = next(row for row in data['items'] if str(row['id']) == str(self.activity.pk))
        self.assertEqual(item['content'], {})

    def test_review_requires_owned_completed_run_and_uses_original_snapshot(self):
        self.step.expected_display = '2'; self.step.save(); run = self.start().data['attempt_id']
        url = f'/api/v1/quests/{self.quest.pk}/review/'
        self.assertEqual(self.client.get(url, {'attempt_id': run}).status_code, 403)
        self.answer(self.event(run)); self.step.expected_display = 'Edited later'; self.step.save()
        response = self.client.get(url, {'attempt_id': run}); self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['steps'][0]['expected_answer'], '2')
        self.client.force_authenticate(self.outsider); self.assertEqual(self.client.get(url, {'attempt_id': run}).status_code, 404)

    @patch('rag_engine.views.evaluate_student_answer', return_value={'is_correct': True})
    def test_ai_feedback_cannot_reveal_unfinished_assessment_or_change_grade(self, evaluated):
        run = self.start().data['attempt_id']
        payload = {'step_id': str(self.step.pk), 'attempt_id': run, 'completion_item_id': str(self.activity.pk), 'answer': 'wrong'}
        self.assertEqual(self.client.post('/api/v1/rag/evaluate-answer/', payload, format='json').status_code, 403)
        self.assertFalse(evaluated.called)
        self.answer(self.event(run, answer='wrong'))
        response = self.client.post('/api/v1/rag/evaluate-answer/', payload, format='json')
        self.assertEqual(response.status_code, 200); self.assertFalse(response.data['authoritative_grade'])
        self.assertFalse(Interaction.objects.get().is_correct)

    def test_bad_pattern_or_oversize_answer_never_creates_evidence_or_reward(self):
        self.step.expected_regex = '(a+)+$'; self.step.save(); run = self.start().data['attempt_id']
        response = self.answer(self.event(run)); self.assertEqual(response.status_code, 500)
        self.assertFalse(Interaction.objects.exists()); self.assertFalse(UserMastery.objects.exists())
        self.assertFalse(RewardLedger.objects.filter(kind='step_completion').exists())

    def test_mixed_skill_quest_cannot_gate_its_own_diagnostic(self):
        prior = Skill.objects.create(name='Prior', grade_level=7, term_number=1)
        self.step.skill = prior; self.step.save()
        self.assertEqual(self.start().status_code, 400); self.assertFalse(QuestAttempt.objects.exists())


class BoundedAnswerTests(SimpleTestCase):
    def test_exact_numeric_equivalence(self):
        for pattern, answer in [('2', '2.0'), ('2', '2/1'), ('1/2', '.5'), ('1/2', '2 / 4'),
                                ('-2', '−2'), ('100', '1e2'), ('1/2', '½')]:
            with self.subTest(pattern=pattern, answer=answer):
                self.assertTrue(grade_answer(pattern, answer)[0])

    def test_text_normalization(self):
        self.assertTrue(grade_answer('greatest common factor', '  GREATEST   COMMON factor  ')[0])
        self.assertTrue(grade_answer('2', '２')[0])

    def test_numeric_equivalence_does_not_guess_units_or_rounded_values(self):
        for pattern, answer in [('1/3', '.333333'), ('2', '2 cm'), ('1/2', '50%'), ('2', '1/0'), ('2', '3/2')]:
            self.assertFalse(grade_answer(pattern, answer)[0])

    def test_multiple_choice_must_be_one_of_presented_options(self):
        self.assertTrue(grade_answer('2', '2', step_type='multiple_choice', options=['1', '2'])[0])
        with self.assertRaises(ValueError): grade_answer('2', '2.0', step_type='multiple_choice', options=['1', '2'])

    def test_unsafe_patterns_are_rejected(self):
        for pattern in ['.*', '(a+)+$', '(a|aa)+$', '(a)\\1', '(?=2)2', '.+', '\\d{10000}', '[^2]', 'a*', '[',
                        'a*b*c*d*e*']:
            with self.subTest(pattern=pattern):
                with self.assertRaises(InvalidAnswerPattern): validated_pattern(pattern)

    def test_bounded_literal_and_common_numeric_patterns_allowed(self):
        for pattern in ['^2$', r'\s*2\s*', r'-?\d+', r'(2|two)', r'1/2', r'0\.5', r'\d+(\.\d+)?']:
            validated_pattern(pattern)
        equation = r'4x\s*\+\s*10\s*=\s*5x\s*-\s*5'
        self.assertTrue(grade_answer(equation, '4x + 10 = 5x - 5')[0])

    def test_empty_long_and_executable_inputs(self):
        for answer in ['', 'a' * 129, ' ' * 10000 + '2']:
            with self.assertRaises(ValueError): normalize_answer(answer)
        self.assertFalse(grade_answer('2', '__import__("os")')[0])
