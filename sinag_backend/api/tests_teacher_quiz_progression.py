"""Comprehensive verification suite for Teacher-Assigned Quizzes, Completion-Based Progression & Per-Quiz Remedials."""
import uuid
from unittest.mock import patch

from django.db import IntegrityError, transaction
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from sinag_core.models import (
    AIDraftJob,
    Class,
    Enrollment,
    LessonItem,
    LessonModule,
    LessonReviewQueue,
    MicroSkill,
    Problem,
    QuestAssignment,
    QuestAttempt,
    QuestLine,
    QuestProgress,
    RemediationPlan,
    ScaffoldedStep,
    School,
    SinagUser,
    Skill,
    StudentTopicUnlock,
    UserMastery,
    UserMicroSkillMastery,
)
from .ai_jobs import process_one


def _sample_mc_problems(prefix='Q', count=2):
    return [
        {
            'text': f'{prefix} Problem {i + 1}: What is {i + 2} + {i + 3}?',
            'explanation': f'Add {i + 2} and {i + 3} to get {2 * i + 5}.',
            'step_type': 'multiple_choice',
            'options': [str(2 * i + 5), str(2 * i + 6), str(2 * i + 7), str(2 * i + 8)],
            'expected_answer': str(2 * i + 5),
        }
        for i in range(count)
    ]


def _fake_ai_5_questions(seed='Rem'):
    return {
        'quest_name': f'{seed} 5-Item Remedial',
        'problems': [
            {
                'problem_text': f'{seed} Fresh Question {i + 1}: Compute {10 + i} + {i + 1}.',
                'steps': [
                    {
                        'instruction': 'Choose the correct sum.',
                        'step_type': 'multiple_choice',
                        'options': [str(11 + 2 * i), str(12 + 2 * i), str(13 + 2 * i), str(14 + 2 * i)],
                        'answer_plain': str(11 + 2 * i),
                    }
                ],
            }
            for i in range(5)
        ],
    }


class TeacherQuizProgressionAndRemedialsTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(name='Sinag High', school_code='SHS01', region='NCR')
        self.teacher = SinagUser.objects.create_user(
            username='teacher1', password='Password123!', role='teacher', school=self.school,
        )
        self.student_a = SinagUser.objects.create_user(
            username='student_a', password='Password123!', role='student', school=self.school,
            first_name='Ana', last_name='Cruz', student_id_number='100001',
        )
        self.student_b = SinagUser.objects.create_user(
            username='student_b', password='Password123!', role='student', school=self.school,
            first_name='Ben', last_name='Reyes', student_id_number='100002',
        )
        self.class_a = Class.objects.create(
            teacher=self.teacher, name='Grade 7 - Rizal', invite_code='G7RIZ1', grade_level=7,
            term1_locked=False, term2_locked=False, term3_locked=True,
        )
        self.class_b = Class.objects.create(
            teacher=self.teacher, name='Grade 7 - Bonifacio', invite_code='G7BON2', grade_level=7,
            term1_locked=False, term2_locked=False, term3_locked=True,
        )
        self.class_g8 = Class.objects.create(
            teacher=self.teacher, name='Grade 8 - Luna', invite_code='G8LUN3', grade_level=8,
            term1_locked=False, term2_locked=True, term3_locked=True,
        )
        Enrollment.objects.create(enrolled_class=self.class_a, student=self.student_a)
        Enrollment.objects.create(enrolled_class=self.class_b, student=self.student_b)

        # Ordered Term 1 Topics (names sort deterministically: 01 -> 02 -> 03)
        self.topic1 = Skill.objects.create(
            name='01 Polygons', deped_code='G7-Q1-W1', term_number=1, grade_level=7, domain='Geometry',
        )
        self.topic2 = Skill.objects.create(
            name='02 Angles and Lines', deped_code='G7-Q1-W2', term_number=1, grade_level=7, domain='Geometry',
        )
        self.topic3 = Skill.objects.create(
            name='03 Triangles', deped_code='G7-Q1-W3', term_number=1, grade_level=7, domain='Geometry',
        )
        self.ms1 = MicroSkill.objects.create(
            code='g7_t1_poly_sides', skill=self.topic1, name='Identify polygon sides', sort_order=1,
        )
        self.ms2 = MicroSkill.objects.create(
            code='g7_t1_poly_angles', skill=self.topic1, name='Interior angle sum', sort_order=2,
        )

    def _create_and_publish_quiz(self, skill, name, classes, *, passing_score=70, problems=None, prefix=None):
        self.client.force_authenticate(self.teacher)
        probs = problems or _sample_mc_problems(prefix or name, count=2)
        create_res = self.client.post(
            '/api/v1/teacher/quizzes/',
            {
                'skill_id': str(skill.pk),
                'name': name,
                'passing_score_percent': passing_score,
                'problems': probs,
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, 201, create_res.data)
        quiz_id = create_res.data['id']
        pub_res = self.client.post(
            f'/api/v1/teacher/quizzes/{quiz_id}/publish/',
            {'scope': 'selected', 'class_ids': [str(c.pk) for c in classes]},
            format='json',
        )
        self.assertEqual(pub_res.status_code, 200, pub_res.data)
        return QuestLine.objects.get(pk=quiz_id), pub_res.data

    def _complete_quiz(self, student, quest, *, assignment_id=None, item_id=None, correct_ratio=1.0):
        self.client.force_authenticate(student)
        start_body = {}
        if assignment_id:
            start_body['assignment_id'] = str(assignment_id)
        if item_id:
            start_body['completion_item_id'] = str(item_id)
        start_res = self.client.post(f'/api/v1/quests/{quest.pk}/start/', start_body, format='json')
        self.assertEqual(start_res.status_code, 200, start_res.data)
        attempt_id = start_res.data['attempt_id']
        problems = start_res.data['problems']
        total = len(problems)
        num_correct = int(round(total * correct_ratio))

        last_submit = None
        for idx, prob in enumerate(problems):
            step = prob['steps'][0]
            step_obj = ScaffoldedStep.objects.get(pk=step['id'])
            if idx < num_correct:
                ans = step_obj.expected_display
            else:
                opts = step_obj.options or []
                ans = next((o for o in opts if o != step_obj.expected_display), '999999')
            submit_body = {
                'step_id': step['id'],
                'attempt_id': attempt_id,
                'answer': ans,
                'event_id': str(uuid.uuid4()),
                'occurred_at': timezone.now().isoformat(),
            }
            if item_id:
                submit_body['completion_item_id'] = str(item_id)
            last_submit = self.client.post('/api/v1/bkt/interaction/', submit_body, format='json')
            self.assertEqual(last_submit.status_code, 200, last_submit.data)
        return attempt_id, last_submit.data

    # 1. Draft isolation, AI draft, multi-class publishing & grade validation
    def test_draft_isolation_ai_draft_and_multiclass_publishing(self):
        self.client.force_authenticate(self.teacher)
        draft_res = self.client.post(
            '/api/v1/teacher/quizzes/',
            {
                'skill_id': str(self.topic1.pk),
                'name': 'Hidden Draft Quiz',
                'passing_score_percent': 75,
                'problems': _sample_mc_problems('DraftQ', 2),
            },
            format='json',
        )
        self.assertEqual(draft_res.status_code, 201)
        self.assertEqual(draft_res.data['quiz_status'], 'draft')
        draft_id = draft_res.data['id']

        # Draft invisible to student & excluded from progress -> empty topic stays locked (no_assigned_quizzes)
        self.client.force_authenticate(self.student_a)
        detail = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/')
        self.assertEqual(detail.status_code, 403)
        self.assertEqual(detail.data['code'], 'no_assigned_quizzes')
        tree_res = self.client.get('/api/v1/classes/my-lesson-modules/')
        self.assertEqual(tree_res.status_code, 200)
        t1_node = next(s for s in tree_res.data['skills'] if s['id'] == str(self.topic1.pk))
        self.assertTrue(t1_node['is_locked'])
        self.assertEqual(t1_node['teacher_quiz_total'], 0)
        self.assertEqual(t1_node['empty_message'], 'No quizzes assigned yet')

        # Grade-mismatch class rejected at publish
        self.client.force_authenticate(self.teacher)
        bad_pub = self.client.post(
            f'/api/v1/teacher/quizzes/{draft_id}/publish/',
            {'scope': 'selected', 'class_ids': [str(self.class_g8.pk)]},
            format='json',
        )
        self.assertEqual(bad_pub.status_code, 400)

        # Publish to all relevant Grade 7 classes (Class A & Class B)
        pub = self.client.post(
            f'/api/v1/teacher/quizzes/{draft_id}/publish/',
            {'scope': 'all_relevant'},
            format='json',
        )
        self.assertEqual(pub.status_code, 200)
        self.assertEqual(pub.data['published_class_count'], 2)
        self.assertEqual(set(pub.data['assigned_class_ids']), {str(self.class_a.pk), str(self.class_b.pk)})

        # Verify no due_date and no overdue status
        for assign in QuestAssignment.objects.filter(quest_id=draft_id):
            self.assertIsNone(assign.due_date)
        for prog in QuestProgress.objects.filter(quest_id=draft_id):
            self.assertEqual(prog.status, 'pending')

        # Student A completes in Class A -> Class B Student B still has 0% progress
        quest = QuestLine.objects.get(pk=draft_id)
        assign_a = QuestAssignment.objects.get(quest=quest, class_ref=self.class_a)
        self._complete_quiz(self.student_a, quest, assignment_id=assign_a.pk, correct_ratio=1.0)

        self.client.force_authenticate(self.student_a)
        det_a = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        self.assertEqual(det_a['topic']['quiz_progress']['completed'], 1)
        self.assertEqual(det_a['topic']['quiz_progress']['percent'], 100)

        self.client.force_authenticate(self.student_b)
        det_b = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        self.assertEqual(det_b['topic']['quiz_progress']['completed'], 0)
        self.assertEqual(det_b['topic']['quiz_progress']['percent'], 0)

        # AI draft generation saves as draft and never auto-publishes
        self.client.force_authenticate(self.teacher)
        with patch('rag_engine.utils.generate_quiz_item', return_value=_fake_ai_5_questions('AIQuiz')):
            ai_res = self.client.post(
                '/api/v1/teacher/quizzes/generate-draft/',
                {'skill_id': str(self.topic1.pk), 'question_count': 5},
                format='json',
            )
        self.assertEqual(ai_res.status_code, 201, ai_res.data)
        self.assertEqual(ai_res.data['quiz_status'], 'draft')
        self.assertEqual(ai_res.data['source_mode'], 'ai')
        self.assertEqual(ai_res.data['problem_count'], 5)
        self.assertEqual(ai_res.data['assigned_class_ids'], [])

    # 3. Single completion, resume, idempotent double-submit & DB unique constraint
    def test_single_completion_resume_idempotency_and_db_constraint(self):
        quest, _ = self._create_and_publish_quiz(self.topic1, 'Quiz 1', [self.class_a])
        assign = QuestAssignment.objects.get(quest=quest, class_ref=self.class_a)

        self.client.force_authenticate(self.student_a)
        start1 = self.client.post(f'/api/v1/quests/{quest.pk}/start/', {'assignment_id': str(assign.pk)}, format='json')
        self.assertEqual(start1.status_code, 200)
        att_id = start1.data['attempt_id']
        problems = start1.data['problems']

        # Answer step 1, then call /start/ again -> resumes SAME unfinished attempt
        step0 = problems[0]['steps'][0]
        step0_obj = ScaffoldedStep.objects.get(pk=step0['id'])
        ev0 = str(uuid.uuid4())
        occ0 = timezone.now().isoformat()
        sub0 = self.client.post(
            '/api/v1/bkt/interaction/',
            {'step_id': step0['id'], 'attempt_id': att_id, 'answer': step0_obj.expected_display, 'event_id': ev0, 'occurred_at': occ0},
            format='json',
        )
        self.assertEqual(sub0.status_code, 200, sub0.data)
        p_l_after_step0 = UserMastery.objects.get(user=self.student_a, skill=self.topic1).p_l
        xp_after_step0 = SinagUser.objects.get(pk=self.student_a.pk).current_xp

        # Replay identical event_id -> zero duplicate BKT or XP
        sub0_replay = self.client.post(
            '/api/v1/bkt/interaction/',
            {'step_id': step0['id'], 'attempt_id': att_id, 'answer': step0_obj.expected_display, 'event_id': ev0, 'occurred_at': occ0},
            format='json',
        )
        self.assertEqual(sub0_replay.status_code, 200)
        self.assertEqual(UserMastery.objects.get(user=self.student_a, skill=self.topic1).p_l, p_l_after_step0)
        self.assertEqual(SinagUser.objects.get(pk=self.student_a.pk).current_xp, xp_after_step0)

        # Resume unfinished attempt
        resume = self.client.post(f'/api/v1/quests/{quest.pk}/start/', {'assignment_id': str(assign.pk)}, format='json')
        self.assertEqual(resume.status_code, 200)
        self.assertEqual(resume.data['attempt_id'], att_id)

        # Answer step 2 (wrong -> fail 50% < 70%) -> finalizes & creates 1 remedial
        step1 = problems[1]['steps'][0]
        step1_obj = ScaffoldedStep.objects.get(pk=step1['id'])
        wrong_opt = next(o for o in step1_obj.options if o != step1_obj.expected_display)
        sub1 = self.client.post(
            '/api/v1/bkt/interaction/',
            {'step_id': step1['id'], 'attempt_id': att_id, 'answer': wrong_opt, 'event_id': str(uuid.uuid4()), 'occurred_at': timezone.now().isoformat()},
            format='json',
        )
        self.assertEqual(sub1.status_code, 200)
        self.assertTrue(sub1.data['completion']['quest_complete'])
        self.assertFalse(sub1.data['completion']['assessment_passed'])
        self.assertEqual(RemediationPlan.objects.filter(source_attempt_id=att_id).count(), 1)

        # Double-finalize idempotency -> no duplicate BKT, XP, or remedial
        p_l_final = UserMastery.objects.get(user=self.student_a, skill=self.topic1).p_l
        xp_final = SinagUser.objects.get(pk=self.student_a.pk).current_xp
        fin2 = self.client.post(f'/api/v1/quests/{quest.pk}/finalize/', {'attempt_id': att_id}, format='json')
        self.assertEqual(fin2.status_code, 200)
        self.assertTrue(fin2.data['quest_complete'])
        self.assertEqual(UserMastery.objects.get(user=self.student_a, skill=self.topic1).p_l, p_l_final)
        self.assertEqual(SinagUser.objects.get(pk=self.student_a.pk).current_xp, xp_final)
        self.assertEqual(RemediationPlan.objects.filter(source_attempt_id=att_id).count(), 1)

        # Starting again blocked with already_completed + attempt_id
        retake = self.client.post(f'/api/v1/quests/{quest.pk}/start/', {'assignment_id': str(assign.pk)}, format='json')
        self.assertEqual(retake.status_code, 400)
        self.assertEqual(retake.data['code'], 'already_completed')
        self.assertEqual(retake.data['attempt_id'], att_id)

        # DB partial unique constraint blocks duplicate finalized attempt directly
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                QuestAttempt.objects.create(
                    student=self.student_a,
                    quest=quest,
                    class_ref=self.class_a,
                    assignment=assign,
                    state='finalized',
                )

    # 4 & 6 & 7 & 8. Progress, persistent unlocks, empty-topic skip, remedials, mastery & Extra Practice
    def test_progression_persistent_unlocks_remedials_mastery_and_extra_practice(self):
        # Topic 2 starts locked (Topic 1 has 0 quizzes -> blocking)
        self.client.force_authenticate(self.student_a)
        locked_res = self.client.get(f'/api/v1/topics/{self.topic2.pk}/detail/')
        self.assertEqual(locked_res.status_code, 403)

        # Create 3 Teacher Quizzes in Topic 1
        q1, _ = self._create_and_publish_quiz(self.topic1, 'Quiz 1', [self.class_a], prefix='T1Q1')
        q2, _ = self._create_and_publish_quiz(self.topic1, 'Quiz 2', [self.class_a], prefix='T1Q2')
        q3, _ = self._create_and_publish_quiz(self.topic1, 'Quiz 3', [self.class_a], prefix='T1Q3')
        a1 = QuestAssignment.objects.get(quest=q1, class_ref=self.class_a)
        a2 = QuestAssignment.objects.get(quest=q2, class_ref=self.class_a)
        a3 = QuestAssignment.objects.get(quest=q3, class_ref=self.class_a)

        # Also create a predefined DepEd Extra Practice quiz in Topic 1
        mod = LessonModule.objects.create(
            class_ref=self.class_a, skill=self.topic1, title='DepEd Polygons', is_published=True, order=1,
        )
        ep_quest = QuestLine.objects.create(
            skill=self.topic1, name='DepEd Starter Practice', content_origin='teacher', is_shared=False,
        )
        for idx in range(2):
            p = Problem.objects.create(quest=ep_quest, text=f'DepEd EP {idx + 1}: 5 + {idx} = ?')
            ScaffoldedStep.objects.create(
                problem=p, skill=self.topic1, micro_skill=self.ms1, step_order=1,
                step_type='multiple_choice', options=[str(5 + idx), '99'], expected_regex=str(5 + idx),
                expected_display=str(5 + idx),
            )
        ep_item = LessonItem.objects.create(
            module=mod, type='activity', status='published', title='Starter Practice', quest=ep_quest, order=1,
        )

        # High mastery from Extra Practice NEVER skips unfinished Teacher Quizzes
        UserMastery.objects.update_or_create(
            user=self.student_a, skill=self.topic1, defaults={'p_l': 0.99, 'is_mastered': True},
        )
        self.client.force_authenticate(self.student_a)
        self.assertEqual(self.client.get(f'/api/v1/topics/{self.topic2.pk}/detail/').status_code, 403)

        # Reset mastery to low so we test full remedial + mastery loop
        UserMastery.objects.filter(user=self.student_a, skill=self.topic1).update(p_l=0.30, is_mastered=False)

        # Fail Extra Practice quiz -> updates mastery, does NOT change quiz progress, does NOT trigger remedial, blocks retakes
        ep_att_id, ep_submit = self._complete_quiz(self.student_a, ep_quest, item_id=ep_item.pk, correct_ratio=0.0)
        self.assertFalse(ep_submit['completion']['remediation_triggered'])
        self.assertEqual(RemediationPlan.objects.count(), 0)
        det = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        self.assertEqual(det['topic']['quiz_progress']['completed'], 0)
        ep_retake = self.client.post(
            f'/api/v1/quests/{ep_quest.pk}/start/', {'completion_item_id': str(ep_item.pk)}, format='json'
        )
        self.assertEqual(ep_retake.status_code, 400)
        self.assertEqual(ep_retake.data['code'], 'already_completed')
        self.assertEqual(ep_retake.data['attempt_id'], ep_att_id)

        # Student fails Quiz 1 (0/2) -> counts toward progress (1/3 = 33%), Topic 2 still locked, creates Remedial 1
        att1_id, _ = self._complete_quiz(self.student_a, q1, assignment_id=a1.pk, correct_ratio=0.0)
        det = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        self.assertEqual(det['topic']['quiz_progress']['completed'], 1)
        self.assertEqual(det['topic']['quiz_progress']['percent'], 33)
        self.assertEqual(self.client.get(f'/api/v1/topics/{self.topic2.pk}/detail/').status_code, 403)
        self.assertEqual(det['teacher_quizzes'][0]['remedial']['status'], 'awaiting_teacher')
        # Unapproved remedial never leaks quest_id or assignment_id
        self.assertIsNone(det['teacher_quizzes'][0]['remedial']['quest_id'])
        self.assertIsNone(det['teacher_quizzes'][0]['remedial']['assignment_id'])
        # Explicitly verify an actively running AI job reports 'preparing', while queued stays 'awaiting_teacher'
        q1_job = AIDraftJob.objects.get(source_attempt_id=att1_id, kind='quiz_remediation')
        q1_job.status = 'running'
        q1_job.save(update_fields=['status'])
        det_running = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        self.assertEqual(det_running['teacher_quizzes'][0]['remedial']['status'], 'preparing')
        q1_job.status = 'queued'
        q1_job.save(update_fields=['status'])

        # Pending remedial does NOT block Quiz 2! Student fails Quiz 2 -> creates distinct Remedial 2
        att2_id, _ = self._complete_quiz(self.student_a, q2, assignment_id=a2.pk, correct_ratio=0.0)
        self.assertEqual(RemediationPlan.objects.filter(origin='quiz_failure').count(), 2)

        # Run AI worker for both remedials (mocking AI calls)
        with patch('rag_engine.utils.generate_quiz_item', side_effect=[_fake_ai_5_questions('RemOne'), _fake_ai_5_questions('RemTwo')]), \
             patch('rag_engine.utils.generate_remedial_lesson', return_value='Short targeted review explanation.'):
            self.assertTrue(process_one(kind='quiz_remediation'))
            self.assertTrue(process_one(kind='quiz_remediation'))

        # Before teacher approves: student sees awaiting_teacher and NO question/explanation leak
        self.client.force_authenticate(self.student_a)
        det = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        self.assertEqual(det['teacher_quizzes'][0]['remedial']['status'], 'awaiting_teacher')
        self.assertEqual(det['teacher_quizzes'][1]['remedial']['status'], 'awaiting_teacher')
        self.assertIsNone(det['teacher_quizzes'][0]['remedial']['quest_id'])
        plan1 = RemediationPlan.objects.get(source_attempt_id=att1_id)
        plan1_student_res = self.client.get(f'/api/v1/remediations/{plan1.pk}/')
        self.assertEqual(plan1_student_res.data['explanation'], '')

        # Teacher approves both 5-item remedials via review queue
        self.client.force_authenticate(self.teacher)
        queues = list(LessonReviewQueue.objects.filter(template__remediation__origin='quiz_failure', status='pending'))
        self.assertEqual(len(queues), 2)
        for q_item in queues:
            app_res = self.client.post(f'/api/v1/teacher/review-queue/{q_item.pk}/approve/')
            self.assertEqual(app_res.status_code, 200, app_res.data)

        # Student sees both remedials as ready (5 items)
        self.client.force_authenticate(self.student_a)
        det = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        rem1 = det['teacher_quizzes'][0]['remedial']
        rem2 = det['teacher_quizzes'][1]['remedial']
        self.assertEqual(rem1['status'], 'ready')
        self.assertEqual(rem2['status'], 'ready')
        self.assertEqual(rem1['item_count'], 5)

        # Student completes Remedial 1 perfectly -> updates BKT mastery, does NOT change quiz progress (still 2/3)
        rem1_quest = QuestLine.objects.get(pk=rem1['quest_id'])
        start_rem1 = self.client.post(
            f'/api/v1/quests/{rem1_quest.pk}/start/', {'assignment_id': rem1['assignment_id']}, format='json'
        )
        self.assertEqual(start_rem1.status_code, 200)
        self.assertIn('Short targeted review explanation', start_rem1.data['remedial_explanation'])
        self._complete_quiz(self.student_a, rem1_quest, assignment_id=rem1['assignment_id'], correct_ratio=1.0)

        det_after_rem1 = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        self.assertEqual(det_after_rem1['topic']['quiz_progress']['completed'], 2)
        self.assertEqual(det_after_rem1['teacher_quizzes'][0]['remedial']['status'], 'completed')

        # Simulate reaching mastery (>= 0.95) with an unresolved weak micro-skill -> Remedial 2 becomes recommended_practice
        UserMastery.objects.filter(user=self.student_a, skill=self.topic1).update(p_l=0.97, is_mastered=True)
        UserMicroSkillMastery.objects.update_or_create(
            user=self.student_a, micro_skill=self.ms2, defaults={'p_l': 0.45, 'observations': 2},
        )
        det_mastered_weak = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        self.assertEqual(det_mastered_weak['teacher_quizzes'][1]['remedial']['status'], 'recommended_practice')
        self.assertEqual(det_mastered_weak['teacher_quizzes'][1]['remedial']['recommended_skill_name'], self.ms2.name)

        # Resolve weak micro-skills -> Remedial 2 becomes optional (NOT marked completed)
        UserMicroSkillMastery.objects.filter(user=self.student_a, micro_skill__skill=self.topic1).update(p_l=0.98)
        det_mastered_clean = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        self.assertEqual(det_mastered_clean['teacher_quizzes'][1]['remedial']['status'], 'optional')

        # Drop mastery below threshold -> Remedial 2 flips back to ready!
        UserMastery.objects.filter(user=self.student_a, skill=self.topic1).update(p_l=0.50, is_mastered=False)
        det_dropped = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        self.assertEqual(det_dropped['teacher_quizzes'][1]['remedial']['status'], 'ready')

        # Complete Quiz 3 (even failing!) -> 3/3 (100%) permanently records StudentTopicUnlock for Topic 2!
        self._complete_quiz(self.student_a, q3, assignment_id=a3.pk, correct_ratio=0.0)
        self.assertTrue(
            StudentTopicUnlock.objects.filter(
                student=self.student_a, class_ref=self.class_a, skill=self.topic2
            ).exists()
        )
        # Empty Topic 2 (0 quizzes, skip_in_progression=False) stays locked until teacher assigns a quiz or turns Skip ON
        t2_empty = self.client.get(f'/api/v1/topics/{self.topic2.pk}/detail/')
        self.assertEqual(t2_empty.status_code, 403)
        self.assertEqual(t2_empty.data['code'], 'no_assigned_quizzes')

        # Adding Quiz 4 after Topic 2 earned unlock updates Topic 1 count to 3/4 (75%) while keeping Topic 2's unlock persisted!
        q4, _ = self._create_and_publish_quiz(self.topic1, 'Quiz 4', [self.class_a], prefix='T1Q4')
        self.client.force_authenticate(self.student_a)
        det_after_q4 = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        self.assertEqual(det_after_q4['topic']['quiz_progress']['completed'], 3)
        self.assertEqual(det_after_q4['topic']['quiz_progress']['total'], 4)
        self.assertTrue(
            StudentTopicUnlock.objects.filter(
                student=self.student_a, class_ref=self.class_a, skill=self.topic2
            ).exists()
        )

        # Withdrawing Quiz 1 removes it from denominator (now 2/3) while student can still view Quiz 1 results!
        self.client.force_authenticate(self.teacher)
        wd = self.client.post(
            f'/api/v1/teacher/quizzes/{q1.pk}/withdraw/', {'class_ids': [str(self.class_a.pk)]}, format='json'
        )
        self.assertEqual(wd.status_code, 200)
        self.client.force_authenticate(self.student_a)
        det_after_wd = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        self.assertEqual(det_after_wd['topic']['quiz_progress']['completed'], 2)
        self.assertEqual(det_after_wd['topic']['quiz_progress']['total'], 3)
        q1_entry = next(q for q in det_after_wd['teacher_quizzes'] if q['id'] == str(q1.pk))
        self.assertTrue(q1_entry['withdrawn'])
        review_wd = self.client.get(f'/api/v1/quests/{q1.pk}/review/', {'attempt_id': att1_id})
        self.assertEqual(review_wd.status_code, 200)

        # Empty Topic 2 blocks Topic 3 until teacher toggles skip_in_progression=True (and Topic 3 has a quiz)
        self._create_and_publish_quiz(self.topic3, 'Topic 3 Quiz', [self.class_a], prefix='T3Q1')
        self.client.force_authenticate(self.student_a)
        self.assertEqual(self.client.get(f'/api/v1/topics/{self.topic3.pk}/detail/').status_code, 403)
        self.client.force_authenticate(self.teacher)
        skip_res = self.client.patch(
            f'/api/v1/classes/{self.class_a.pk}/topics/{self.topic2.pk}/progression/',
            {'skip_in_progression': True},
            format='json',
        )
        self.assertEqual(skip_res.status_code, 200)
        self.client.force_authenticate(self.student_a)
        self.assertEqual(self.client.get(f'/api/v1/topics/{self.topic2.pk}/detail/').status_code, 200)
        self.assertEqual(self.client.get(f'/api/v1/topics/{self.topic3.pk}/detail/').status_code, 200)

        # Teacher monitoring table separates completion, scores, remedials, and mastery
        self.client.force_authenticate(self.teacher)
        mon = self.client.get(
            f'/api/v1/classes/{self.class_a.pk}/topic-monitoring/', {'skill_id': str(self.topic1.pk)}
        )
        self.assertEqual(mon.status_code, 200, mon.data)
        s_row = mon.data['students'][0]
        self.assertEqual(s_row['quiz_completed_count'], 2)
        self.assertEqual(s_row['quiz_assigned_count'], 3)
        self.assertIn('topic_mastery_pct', s_row)
        self.assertIn('quizzes', s_row)

    # 5. Versioned edits (immutable after attempts started)
    def test_versioned_edits_preserve_existing_attempts(self):
        quiz, _ = self._create_and_publish_quiz(self.topic1, 'Versioned Quiz', [self.class_a], prefix='V1')
        assign = QuestAssignment.objects.get(quest=quiz, class_ref=self.class_a)
        att_id, _ = self._complete_quiz(self.student_a, quiz, assignment_id=assign.pk, correct_ratio=1.0)

        self.client.force_authenticate(self.teacher)
        blocked = self.client.patch(
            f'/api/v1/teacher/quizzes/{quiz.pk}/',
            {'name': 'Mutated In Place'},
            format='json',
        )
        self.assertEqual(blocked.status_code, 400)
        self.assertEqual(blocked.data['code'], 'quiz_has_attempts')

        rev = self.client.post(
            f'/api/v1/teacher/quizzes/{quiz.pk}/revise/',
            {'name': 'Versioned Quiz v2', 'passing_score_percent': 80},
            format='json',
        )
        self.assertEqual(rev.status_code, 201, rev.data)
        self.assertEqual(rev.data['version_number'], 2)
        self.assertEqual(rev.data['supersedes_id'], str(quiz.pk))
        self.assertEqual(rev.data['quiz_status'], 'draft')

        # Original v1 quiz & attempt remain untouched
        quiz.refresh_from_db()
        self.assertEqual(quiz.name, 'Versioned Quiz')
        self.assertEqual(QuestAttempt.objects.get(pk=att_id).state, 'finalized')

    # 6b. Retry failed remedial generation does not duplicate RemediationPlan
    def test_retry_failed_remedial_generation_no_duplicates(self):
        quiz, _ = self._create_and_publish_quiz(self.topic1, 'Retry Test Quiz', [self.class_a], prefix='RTQ')
        assign = QuestAssignment.objects.get(quest=quiz, class_ref=self.class_a)
        att_id, _ = self._complete_quiz(self.student_a, quiz, assignment_id=assign.pk, correct_ratio=0.0)

        plan = RemediationPlan.objects.get(source_attempt_id=att_id)
        job = AIDraftJob.objects.get(source_attempt_id=att_id, kind='quiz_remediation')
        job.status = 'failed'
        job.attempts = 3
        job.last_error = 'ProviderTimeoutError'
        job.save()

        self.client.force_authenticate(self.student_a)
        det = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        self.assertEqual(det['teacher_quizzes'][0]['remedial']['status'], 'generation_failed')
        self.assertTrue(det['teacher_quizzes'][0]['remedial']['can_retry'])

        retry_res = self.client.post(f'/api/v1/remediations/{plan.pk}/retry-generation/')
        self.assertEqual(retry_res.status_code, 200, retry_res.data)
        self.assertEqual(retry_res.data['job_status'], 'queued')
        self.assertEqual(RemediationPlan.objects.filter(source_attempt_id=att_id).count(), 1)
        self.assertEqual(AIDraftJob.objects.filter(source_attempt_id=att_id, kind='quiz_remediation').count(), 1)

    # 7. On-demand quiz_failure remedial generation, explanation edit, and rejected-tab cleanup
    def test_quiz_failure_on_demand_generate_reject_and_rejected_filter_cleanup(self):
        quiz, _ = self._create_and_publish_quiz(self.topic1, 'Sync Remedial Quiz', [self.class_a], prefix='SRQ')
        assign = QuestAssignment.objects.get(quest=quiz, class_ref=self.class_a)
        att_id, _ = self._complete_quiz(self.student_a, quiz, assignment_id=assign.pk, correct_ratio=0.0)
        plan = RemediationPlan.objects.get(source_attempt_id=att_id, origin='quiz_failure')

        self.client.force_authenticate(self.teacher)
        with patch('rag_engine.utils.generate_quiz_item', return_value=_fake_ai_5_questions('SyncOne')), \
             patch('rag_engine.utils.generate_remedial_lesson', return_value='Initial recap'):
            gen1 = self.client.post(f'/api/v1/remediations/{plan.pk}/generate-drafts/')
        self.assertEqual(gen1.status_code, 200, gen1.data)
        self.assertIsNone(gen1.data['drafts']['practice'])
        self.assertIsNotNone(gen1.data['drafts']['followup'])
        self.assertEqual(gen1.data['draft_status']['followup'], 'pending')
        self.assertEqual(gen1.data['explanation'], 'Initial recap')
        self.assertEqual(AIDraftJob.objects.get(source_attempt_id=att_id, kind='quiz_remediation').status, 'succeeded')

        # Reject draft #1 and regenerate on demand
        q1_id = gen1.data['drafts']['followup']['queue_id']
        rej = self.client.post(f'/api/v1/teacher/review-queue/{q1_id}/reject/')
        self.assertEqual(rej.status_code, 200, rej.data)

        with patch('rag_engine.utils.generate_quiz_item', return_value=_fake_ai_5_questions('SyncTwo')), \
             patch('rag_engine.utils.generate_remedial_lesson', return_value='Updated recap'):
            gen2 = self.client.post(f'/api/v1/remediations/{plan.pk}/generate-drafts/')
        self.assertEqual(gen2.status_code, 200, gen2.data)
        q2_id = gen2.data['drafts']['followup']['queue_id']
        self.assertNotEqual(q1_id, q2_id)

        # Teacher edits review explanation inside review queue
        edited_payload = dict(gen2.data['drafts']['followup']['payload'])
        edited_payload['explanation'] = 'Teacher custom explanation before Question 1.'
        upd = self.client.patch(
            f'/api/v1/teacher/review-queue/{q2_id}/update-content/',
            {'content_payload': edited_payload},
            format='json',
        )
        self.assertEqual(upd.status_code, 200, upd.data)
        plan.refresh_from_db()
        self.assertEqual(plan.explanation, 'Teacher custom explanation before Question 1.')

        # Approve releases automatically; released plan must NOT appear in rejected tab
        app_res = self.client.post(f'/api/v1/teacher/review-queue/{q2_id}/approve/')
        self.assertEqual(app_res.status_code, 200, app_res.data)
        plan.refresh_from_db()
        self.assertIsNotNone(plan.released_at)

        rejected_summary = self.client.get(
            '/api/v1/teacher/review-queue/summary/',
            {'remedial_status': 'rejected'},
        )
        self.assertEqual(rejected_summary.status_code, 200)
        rejected_ids = [row['id'] for row in rejected_summary.data['remedial_plans']]
        self.assertNotIn(str(plan.pk), rejected_ids)

    # 8. Delete draft Teacher Quiz works, published quiz deletion is blocked
    def test_delete_draft_teacher_quiz_and_block_published_delete(self):
        self.client.force_authenticate(self.teacher)
        draft_res = self.client.post(
            '/api/v1/teacher/quizzes/',
            {
                'skill_id': str(self.topic1.pk),
                'name': 'Disposable Draft',
                'problems': _sample_mc_problems('DD', count=2),
            },
            format='json',
        )
        self.assertEqual(draft_res.status_code, 201, draft_res.data)
        draft_id = draft_res.data['id']

        del_res = self.client.delete(f'/api/v1/teacher/quizzes/{draft_id}/')
        self.assertEqual(del_res.status_code, 204)
        self.assertFalse(QuestLine.objects.filter(pk=draft_id).exists())

        pub_quiz, _ = self._create_and_publish_quiz(self.topic1, 'Live Quiz', [self.class_a], prefix='LQ')
        blocked = self.client.delete(f'/api/v1/teacher/quizzes/{pub_quiz.pk}/')
        self.assertEqual(blocked.status_code, 400)
        self.assertTrue(QuestLine.objects.filter(pk=pub_quiz.pk).exists())

    # 9. Expired school subscription enforces read-only on Teacher Quiz writes
    def test_expired_subscription_blocks_teacher_quiz_writes(self):
        from datetime import timedelta
        from sinag_core.models import SchoolSubscription

        now = timezone.now()
        SchoolSubscription.objects.update_or_create(
            school=self.school,
            defaults={
                'plan_tier': SchoolSubscription.TIER_STARTER,
                'status': SchoolSubscription.STATUS_ACTIVE,
                'max_students': 150,
                'monthly_ai_limit': 150,
                'max_classes': 10,
                'started_at': now - timedelta(days=420),
                'valid_until': now - timedelta(days=45),
                'grace_days': 30,
            },
        )
        self.client.force_authenticate(self.teacher)
        create_res = self.client.post(
            '/api/v1/teacher/quizzes/',
            {
                'skill_id': str(self.topic1.pk),
                'name': 'Blocked Quiz',
                'problems': _sample_mc_problems('BQ', count=1),
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, 403)
        self.assertEqual(create_res.data['code'], 'subscription_expired')

        skip_res = self.client.patch(
            f'/api/v1/classes/{self.class_a.pk}/topics/{self.topic1.pk}/progression/',
            {'skip_in_progression': True},
            format='json',
        )
        self.assertEqual(skip_res.status_code, 403)
        self.assertEqual(skip_res.data['code'], 'subscription_expired')

    # 10. Teacher Homework AI quizzes appear in Student Homework while Studio quizzes stay in Quizzes
    def test_homework_ai_quiz_visible_in_student_homework_and_studio_quiz_flagged(self):
        from sinag_core.models import LessonTemplate

        # 1. Studio quiz (content_origin='teacher_quiz')
        studio_quiz, _ = self._create_and_publish_quiz(self.topic1, 'Studio Quiz', [self.class_a], prefix='STQ')

        # 2. Homework AI quiz (approved LessonTemplate + class QuestAssignment, content_origin='teacher')
        hw_quiz = QuestLine.objects.create(
            skill=self.topic1,
            name='AI Homework Quiz',
            created_by=self.teacher,
            content_origin='teacher',
        )
        prob = Problem.objects.create(quest=hw_quiz, text='What is 4 + 4?', is_generated=True)
        ScaffoldedStep.objects.create(
            problem=prob,
            skill=self.topic1,
            step_order=1,
            instruction='Choose the sum.',
            step_type='multiple_choice',
            options=['6', '7', '8', '9'],
            expected_regex='8',
            expected_display='8',
        )
        LessonTemplate.objects.create(
            created_by=self.teacher,
            target_class=self.class_a,
            skill=self.topic1,
            published_quest=hw_quiz,
            approved_at=timezone.now(),
            content_payload={'quest_name': 'AI Homework Quiz', 'problems': []},
        )
        QuestAssignment.objects.create(
            quest=hw_quiz,
            class_ref=self.class_a,
            mode='assessment',
            is_active=True,
        )

        self.client.force_authenticate(self.student_a)
        res = self.client.get('/api/v1/classes/my-modules/?summary=1')
        self.assertEqual(res.status_code, 200, res.data)
        by_id = {row['id']: row for row in res.data['modules']}
        self.assertIn(str(hw_quiz.pk), by_id)
        self.assertFalse(by_id[str(hw_quiz.pk)]['is_teacher_quiz'])
        self.assertFalse(by_id[str(hw_quiz.pk)]['is_module_quiz'])

        self.assertIn(str(studio_quiz.pk), by_id)
        self.assertTrue(by_id[str(studio_quiz.pk)]['is_teacher_quiz'])

        # 3. Teacher Homework endpoint (/educational-quests/) keeps Studio quizzes (draft & published)
        # completely out of Homework assigned/available lists while returning Homework with content_origin='teacher'.
        self.client.force_authenticate(self.teacher)
        draft_studio_res = self.client.post(
            '/api/v1/teacher/quizzes/',
            {
                'skill_id': str(self.topic1.pk),
                'name': 'Draft Studio Quiz',
                'problems': _sample_mc_problems('DSQ', count=1),
            },
            format='json',
        )
        self.assertEqual(draft_studio_res.status_code, 201, draft_studio_res.data)
        draft_studio_id = draft_studio_res.data['id']

        ready_hw = QuestLine.objects.create(
            skill=self.topic1,
            name='Ready AI Homework',
            created_by=self.teacher,
            content_origin='teacher',
        )
        r_prob = Problem.objects.create(quest=ready_hw, text='What is 5 + 5?', is_generated=True)
        ScaffoldedStep.objects.create(
            problem=r_prob,
            skill=self.topic1,
            step_order=1,
            instruction='Compute.',
            step_type='multiple_choice',
            options=['8', '9', '10', '11'],
            expected_regex='10',
            expected_display='10',
        )

        eq = self.client.get(f'/api/v1/classes/{self.class_a.pk}/educational-quests/')
        self.assertEqual(eq.status_code, 200, eq.data)
        assigned_by_id = {row['id']: row for row in eq.data['assigned']}
        available_by_id = {row['id']: row for row in eq.data['available']}

        self.assertIn(str(hw_quiz.pk), assigned_by_id)
        self.assertEqual(assigned_by_id[str(hw_quiz.pk)]['content_origin'], 'teacher')
        self.assertNotIn(str(studio_quiz.pk), assigned_by_id)
        self.assertNotIn(draft_studio_id, assigned_by_id)

        self.assertIn(str(ready_hw.pk), available_by_id)
        self.assertEqual(available_by_id[str(ready_hw.pk)]['content_origin'], 'teacher')
        self.assertNotIn(str(studio_quiz.pk), available_by_id)
        self.assertNotIn(draft_studio_id, available_by_id)

    # 11. Bulk writes keep creating, updating, publishing, and listing a 15-question quiz fast (no N+1)
    def test_teacher_quiz_create_update_publish_list_query_budget(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        self.client.force_authenticate(self.teacher)
        problems_15 = _sample_mc_problems('BULK', count=15)

        with CaptureQueriesContext(connection) as create_ctx:
            create_res = self.client.post(
                '/api/v1/teacher/quizzes/',
                {
                    'skill_id': str(self.topic1.pk),
                    'name': 'Bulk 15-Question Quiz',
                    'passing_score_percent': 70,
                    'problems': problems_15,
                },
                format='json',
            )
        self.assertEqual(create_res.status_code, 201, create_res.data)
        self.assertLessEqual(
            len(create_ctx),
            32,
            f'Creating a 15-question quiz ran {len(create_ctx)} queries (expected <= 32).',
        )
        quiz_id = create_res.data['id']
        self.assertEqual(len(create_res.data['problems']), 15)

        with CaptureQueriesContext(connection) as patch_ctx:
            patch_res = self.client.patch(
                f'/api/v1/teacher/quizzes/{quiz_id}/',
                {
                    'name': 'Bulk 15-Question Quiz Revised',
                    'problems': _sample_mc_problems('BULK2', count=15),
                },
                format='json',
            )
        self.assertEqual(patch_res.status_code, 200, patch_res.data)
        self.assertLessEqual(
            len(patch_ctx),
            45,
            f'Updating a 15-question quiz ran {len(patch_ctx)} queries (expected <= 45).',
        )

        with CaptureQueriesContext(connection) as pub_ctx:
            pub_res = self.client.post(
                f'/api/v1/teacher/quizzes/{quiz_id}/publish/',
                {'scope': 'selected', 'class_ids': [str(self.class_a.pk), str(self.class_b.pk)]},
                format='json',
            )
        self.assertEqual(pub_res.status_code, 200, pub_res.data)
        self.assertEqual(pub_res.data['quiz_status'], 'published')
        self.assertEqual(pub_res.data['published_class_count'], 2)
        self.assertLessEqual(
            len(pub_ctx),
            25,
            f'Publishing a 15-question quiz ran {len(pub_ctx)} queries (expected <= 25).',
        )

        with CaptureQueriesContext(connection) as list_ctx:
            list_res = self.client.get('/api/v1/teacher/quizzes/', {'grade_level': 7})
        self.assertEqual(list_res.status_code, 200)
        self.assertLessEqual(
            len(list_ctx),
            12,
            f'Listing quizzes ran {len(list_ctx)} queries (expected <= 12).',
        )

    # 12. Reviewed AI draft items can toggle back LIVE and Student /library/quizzes/ surfaces all teacher quizzes
    def test_reviewed_ai_item_toggle_publish_and_student_library_quizzes_include_teacher_quizzes(self):
        from sinag_core.models import LessonItem, LessonModule

        mod = LessonModule.objects.create(
            class_ref=self.class_a,
            skill=self.topic1,
            title='Module 1',
            is_published=True,
        )
        # Unreviewed AI draft cannot bypass review via toggle-publish
        unreviewed_item = LessonItem.objects.create(
            module=mod,
            type='ai_lesson',
            ai_generated=True,
            title='Unreviewed AI Lesson',
            content={'text': 'Draft content'},
            status='pending_review',
            reviewed_at=None,
        )
        # Previously reviewed AI module quiz set to draft (e.g. via bulk draft) CAN toggle back LIVE
        ai_mod_quest = QuestLine.objects.create(
            skill=self.topic1,
            name='Teacher AI Module Quiz',
            created_by=self.teacher,
            content_origin='teacher',
        )
        ai_prob = Problem.objects.create(quest=ai_mod_quest, text='2 + 2 = ?', is_generated=True)
        ScaffoldedStep.objects.create(
            problem=ai_prob,
            skill=self.topic1,
            step_order=1,
            instruction='Compute.',
            step_type='multiple_choice',
            options=['3', '4', '5', '6'],
            expected_regex='4',
            expected_display='4',
        )
        reviewed_ai_quiz_item = LessonItem.objects.create(
            module=mod,
            type='activity',
            ai_generated=True,
            title='Teacher AI Module Quiz',
            quest=ai_mod_quest,
            status='draft',
            reviewed_by=self.teacher,
            reviewed_at=timezone.now(),
        )
        # Premade module quiz
        predef_quest = QuestLine.objects.create(
            skill=self.topic1,
            name='Premade Module Quiz',
            created_by=None,
            is_shared=True,
            content_origin='teacher',
        )
        predef_prob = Problem.objects.create(quest=predef_quest, text='3 + 3 = ?')
        ScaffoldedStep.objects.create(
            problem=predef_prob,
            skill=self.topic1,
            step_order=1,
            instruction='Compute.',
            step_type='multiple_choice',
            options=['5', '6', '7', '8'],
            expected_regex='6',
            expected_display='6',
        )
        LessonItem.objects.create(
            module=mod,
            type='activity',
            ai_generated=False,
            title='Premade Module Quiz',
            quest=predef_quest,
            status='published',
        )

        # Studio Teacher Quiz
        studio_quiz, _ = self._create_and_publish_quiz(self.topic1, 'Studio Teacher Quiz', [self.class_a], prefix='SLQ')

        self.client.force_authenticate(self.teacher)
        self.assertEqual(
            self.client.patch(f'/api/v1/items/{unreviewed_item.pk}/toggle-publish/').status_code,
            400,
        )
        tog = self.client.patch(f'/api/v1/items/{reviewed_ai_quiz_item.pk}/toggle-publish/')
        self.assertEqual(tog.status_code, 200, tog.data)
        self.assertEqual(tog.data['item_status'], 'published')

        self.client.force_authenticate(self.student_a)
        lib = self.client.get('/api/v1/library/quizzes/')
        self.assertEqual(lib.status_code, 200, lib.data)
        topic_row = next(t for t in lib.data['topics'] if t['skill_id'] == str(self.topic1.pk))
        kinds_by_name = {q['name']: q['kind'] for q in topic_row['quizzes']}
        self.assertEqual(kinds_by_name.get('Studio Teacher Quiz'), 'teacher_quiz')
        self.assertEqual(kinds_by_name.get('Teacher AI Module Quiz'), 'teacher_quiz')
        self.assertEqual(kinds_by_name.get('Premade Module Quiz'), 'predefined')

    # 13. Remediation list, candidates, and review summary stay O(1) queries (no N+1) across many students
    def test_remediation_list_candidates_and_summary_query_budget(self):
        from datetime import timedelta
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from sinag_core.models import (
            Enrollment,
            Interaction,
            LessonReviewQueue,
            LessonTemplate,
            QuestAttempt,
            RemediationPlan,
            SinagUser,
        )

        quiz = QuestLine.objects.create(
            skill=self.topic1,
            name='Benchmark Assessment',
            created_by=self.teacher,
            content_origin='teacher',
        )
        prob = Problem.objects.create(quest=quiz, text='Solve x + 2 = 5')
        step = ScaffoldedStep.objects.create(
            problem=prob,
            skill=self.topic1,
            step_order=1,
            instruction='Solve for x.',
            step_type='text_input',
            expected_regex='3',
            expected_display='3',
        )
        snapshot = [{
            'id': str(step.pk),
            'problem_id': str(prob.pk),
            'problem__text': prob.text,
            'instruction': step.instruction,
            'skill_id': str(self.topic1.pk),
        }]
        now = timezone.now()

        # Create 10 students with remediation plans AND 10 candidate students without plans
        import uuid
        for idx in range(20):
            stu = SinagUser.objects.create(
                username=f'rem_bulk_stu_{idx}',
                password='!',
                role=SinagUser.ROLE_STUDENT,
                school=self.school,
                first_name='Student',
                last_name=f'{idx:02d}',
            )
            Enrollment.objects.create(
                student=stu,
                enrolled_class=self.class_a,
            )
            attempt = QuestAttempt.objects.create(
                student=stu,
                quest=quiz,
                class_ref=self.class_a,
                mode='assessment',
                state='finalized',
                completed_at=now,
                step_ids=[str(step.pk)],
                content_snapshot=snapshot,
            )
            eid = uuid.uuid4()
            Interaction.objects.create(
                user=stu,
                attempt=attempt,
                step=step,
                event_id=eid,
                xp_awarded=0,
                response_payload={'event_id': str(eid), 'is_correct': False},
                normalized_answer='99',
                is_correct=False,
                mastery_eligible=True,
                mastery_after=0.25,
                submission_index=1,
            )
            if idx < 10:
                plan = RemediationPlan.objects.create(
                    source_attempt=attempt,
                    skill=self.topic1,
                    origin='quiz_failure',
                    explanation='Quick review of x + 2 = 5.',
                )
                tpl = LessonTemplate.objects.create(
                    created_by=self.teacher,
                    target_class=self.class_a,
                    skill=self.topic1,
                    remediation=plan,
                    purpose='followup',
                    content_payload={'quest_name': f'Remedial {idx}', 'problems': []},
                )
                LessonReviewQueue.objects.create(
                    template=tpl,
                    skill=self.topic1,
                    status='pending',
                )

        self.client.force_authenticate(self.teacher)

        with CaptureQueriesContext(connection) as plans_ctx:
            plans_res = self.client.get('/api/v1/remediations/', {'class_id': str(self.class_a.pk)})
        self.assertEqual(plans_res.status_code, 200, plans_res.data)
        self.assertEqual(len(plans_res.data), 10)
        self.assertLessEqual(
            len(plans_ctx),
            12,
            f'Listing 10 remediation plans ran {len(plans_ctx)} queries (expected <= 12).',
        )

        with CaptureQueriesContext(connection) as cand_ctx:
            cand_res = self.client.get('/api/v1/remediations/candidates/', {'class_id': str(self.class_a.pk)})
        self.assertEqual(cand_res.status_code, 200, cand_res.data)
        self.assertEqual(len(cand_res.data), 10)
        self.assertLessEqual(
            len(cand_ctx),
            10,
            f'Listing 10 remediation candidates ran {len(cand_ctx)} queries (expected <= 10).',
        )

        with CaptureQueriesContext(connection) as summary_ctx:
            summary_res = self.client.get('/api/v1/teacher/review-queue/summary/', {'remedial_status': 'pending'})
        self.assertEqual(summary_res.status_code, 200, summary_res.data)
        self.assertEqual(len(summary_res.data['remedial_plans']), 10)
        self.assertLessEqual(
            len(summary_ctx),
            24,
            f'Review summary with 10 remedials ran {len(summary_ctx)} queries (expected <= 24).',
        )

    # 14. Batched quiz submission grades & finalizes a 10-question Teacher Quiz in O(1) queries and supports idempotent replay
    def test_batch_quiz_submission_accuracy_idempotency_and_query_budget(self):
        import uuid
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from sinag_core.models import Interaction, QuestAssignment, RewardLedger, UserMastery

        quiz, _ = self._create_and_publish_quiz(
            self.topic1,
            'Fast 10-Item Batch Quiz',
            [self.class_a],
            problems=_sample_mc_problems('BATCH10', count=10),
            passing_score=70,
        )
        assignment = QuestAssignment.objects.get(quest=quiz, class_ref=self.class_a, is_active=True)
        steps = list(
            ScaffoldedStep.objects.filter(problem__quest=quiz).order_by('problem__pk', 'step_order')
        )
        self.assertEqual(len(steps), 10)

        self.client.force_authenticate(self.student_a)
        start_res = self.client.post(
            f'/api/v1/quests/{quiz.pk}/start/',
            {'assignment_id': str(assignment.pk)},
            format='json',
        )
        self.assertEqual(start_res.status_code, 200, start_res.data)
        attempt_id = start_res.data['attempt_id']
        cv = start_res.data['content_version']
        now_iso = timezone.now().isoformat()

        # Submit all 10 answers (8 correct, 2 wrong -> 80% pass) in ONE batch request
        batch_items = []
        for idx, st in enumerate(steps):
            wrong_opt = next((o for o in (st.options or []) if o != st.expected_display), '0')
            ans = st.expected_display if idx < 8 else wrong_opt
            batch_items.append({
                'step_id': str(st.pk),
                'answer': ans,
                'used_hint': False,
                'event_id': str(uuid.uuid4()),
                'occurred_at': now_iso,
            })

        with CaptureQueriesContext(connection) as batch_ctx:
            batch_res = self.client.post(
                '/api/v1/bkt/interactions/batch/',
                {
                    'attempt_id': attempt_id,
                    'content_version': cv,
                    'items': batch_items,
                },
                format='json',
            )
        self.assertEqual(batch_res.status_code, 200, batch_res.data)
        self.assertEqual(len(batch_res.data['results']), 10)
        final = batch_res.data['final_result']
        self.assertTrue(final['completion']['quest_complete'])
        self.assertEqual(final['completion']['score_correct'], 8)
        self.assertEqual(final['completion']['score_total'], 10)
        self.assertTrue(final['completion']['assessment_passed'])
        self.assertFalse(final['completion']['remediation_triggered'])
        self.assertEqual(Interaction.objects.filter(attempt_id=attempt_id).count(), 10)
        self.assertEqual(RewardLedger.objects.filter(user=self.student_a, kind='step_completion').count(), 8)
        self.assertTrue(UserMastery.objects.filter(user=self.student_a, skill=self.topic1).exists())
        self.assertLessEqual(
            len(batch_ctx),
            55,
            f'Submitting & finalizing a 10-question batch ran {len(batch_ctx)} queries (expected <= 55).',
        )

        # Idempotent replay of the exact same completed batch returns 200 without duplicating rows or XP
        xp_before_replay = self.student_a.current_xp
        replay_res = self.client.post(
            '/api/v1/bkt/interactions/batch/',
            {
                'attempt_id': attempt_id,
                'content_version': cv,
                'items': batch_items,
            },
            format='json',
        )
        self.assertEqual(replay_res.status_code, 200, replay_res.data)
        self.assertEqual(len(replay_res.data['results']), 10)
        self.assertEqual(Interaction.objects.filter(attempt_id=attempt_id).count(), 10)
        self.student_a.refresh_from_db()
        self.assertEqual(self.student_a.current_xp, xp_before_replay)

        # Failing a second Teacher Quiz via batch cleanly triggers 5-item remedial
        quiz2, _ = self._create_and_publish_quiz(
            self.topic1,
            'Fail 5-Item Batch Quiz',
            [self.class_a],
            problems=_sample_mc_problems('BATCHFAIL', count=5),
            passing_score=70,
        )
        assignment2 = QuestAssignment.objects.get(quest=quiz2, class_ref=self.class_a, is_active=True)
        steps2 = list(ScaffoldedStep.objects.filter(problem__quest=quiz2).order_by('problem__pk', 'step_order'))
        self.client.force_authenticate(self.student_a)
        start2 = self.client.post(
            f'/api/v1/quests/{quiz2.pk}/start/',
            {'assignment_id': str(assignment2.pk)},
            format='json',
        )
        self.assertEqual(start2.status_code, 200, start2.data)
        fail_items = [
            {
                'step_id': str(st.pk),
                'answer': st.expected_display if i == 0 else next((o for o in (st.options or []) if o != st.expected_display), '0'),
                'used_hint': False,
                'event_id': str(uuid.uuid4()),
                'occurred_at': now_iso,
            }
            for i, st in enumerate(steps2)
        ]
        fail_res = self.client.post(
            '/api/v1/bkt/interactions/batch/',
            {
                'attempt_id': start2.data['attempt_id'],
                'content_version': start2.data['content_version'],
                'items': fail_items,
            },
            format='json',
        )
        self.assertEqual(fail_res.status_code, 200, fail_res.data)
        self.assertTrue(fail_res.data['final_result']['completion']['quest_complete'])
        self.assertFalse(fail_res.data['final_result']['completion']['assessment_passed'])
        self.assertTrue(fail_res.data['final_result']['completion']['remediation_triggered'])
        self.assertIsNotNone(fail_res.data['final_result']['completion']['remediation_plan_id'])

    # 15. Missing questions on Quiz 2 after mastering Quiz 1 (100%) visibly deducts topic mastery, and Quiz 3 (100%) recovers it
    def test_mastered_topic_deducts_mastery_on_imperfect_second_quiz_and_recovers_on_perfect(self):
        import uuid
        from sinag_core.models import QuestAssignment, UserMastery

        # Quiz 1: 5/5 (100%) -> Mastered (100%)
        q1, _ = self._create_and_publish_quiz(
            self.topic1, 'Mastery Quiz 1', [self.class_a],
            problems=_sample_mc_problems('MQ1', count=5), passing_score=70,
        )
        a1 = QuestAssignment.objects.get(quest=q1, class_ref=self.class_a, is_active=True)
        steps1 = list(ScaffoldedStep.objects.filter(problem__quest=q1).order_by('problem__pk', 'step_order'))
        self.client.force_authenticate(self.student_a)
        s1 = self.client.post(f'/api/v1/quests/{q1.pk}/start/', {'assignment_id': str(a1.pk)}, format='json')
        now_iso = timezone.now().isoformat()
        r1 = self.client.post(
            '/api/v1/bkt/interactions/batch/',
            {
                'attempt_id': s1.data['attempt_id'],
                'content_version': s1.data['content_version'],
                'items': [
                    {'step_id': str(st.pk), 'answer': st.expected_display, 'used_hint': False, 'event_id': str(uuid.uuid4()), 'occurred_at': now_iso}
                    for st in steps1
                ],
            },
            format='json',
        )
        self.assertEqual(r1.status_code, 200, r1.data)
        m1 = UserMastery.objects.get(user=self.student_a, skill=self.topic1)
        self.assertGreaterEqual(m1.p_l, 0.95)
        self.assertTrue(m1.is_mastered)

        # Simulate a legacy saturated mastery row (0.999993) to verify existing rows also unstick cleanly
        m1.p_l = 0.999993
        m1.save(update_fields=['p_l'])

        # Quiz 2: 4/5 (80%) missing Q1 then getting Q2-Q5 right -> MUST deduct topic mastery below 0.95
        q2, _ = self._create_and_publish_quiz(
            self.topic1, 'Mastery Quiz 2', [self.class_a],
            problems=_sample_mc_problems('MQ2', count=5), passing_score=70,
        )
        a2 = QuestAssignment.objects.get(quest=q2, class_ref=self.class_a, is_active=True)
        steps2 = list(ScaffoldedStep.objects.filter(problem__quest=q2).order_by('problem__pk', 'step_order'))
        self.client.force_authenticate(self.student_a)
        s2 = self.client.post(f'/api/v1/quests/{q2.pk}/start/', {'assignment_id': str(a2.pk)}, format='json')
        r2 = self.client.post(
            '/api/v1/bkt/interactions/batch/',
            {
                'attempt_id': s2.data['attempt_id'],
                'content_version': s2.data['content_version'],
                'items': [
                    {
                        'step_id': str(st.pk),
                        'answer': next((o for o in (st.options or []) if o != st.expected_display), '0') if idx == 0 else st.expected_display,
                        'used_hint': False,
                        'event_id': str(uuid.uuid4()),
                        'occurred_at': now_iso,
                    }
                    for idx, st in enumerate(steps2)
                ],
            },
            format='json',
        )
        self.assertEqual(r2.status_code, 200, r2.data)
        m2 = UserMastery.objects.get(user=self.student_a, skill=self.topic1)
        self.assertLess(m2.p_l, 0.95, f'Expected mastery to drop below 0.95 after 4/5 on Quiz 2, got {m2.p_l}')
        self.assertFalse(m2.is_mastered)
        self.assertAlmostEqual(r2.data['final_result']['bkt_probability'], round(m2.p_l, 4), places=4)
        self.assertFalse(r2.data['final_result']['is_mastered'])

        # Attempt results report (Victory screen) also reflects the deducted mastery_after
        rev2 = self.client.get(f'/api/v1/quests/{q2.pk}/results/', {'attempt_id': s2.data['attempt_id']})
        self.assertEqual(rev2.status_code, 200, rev2.data)
        self.assertAlmostEqual(rev2.data['skills'][0]['mastery_after'], m2.p_l, places=4)

        # Quiz 3: 5/5 (100%) -> recovers cleanly back to Mastered (>= 0.95)
        q3, _ = self._create_and_publish_quiz(
            self.topic1, 'Mastery Quiz 3', [self.class_a],
            problems=_sample_mc_problems('MQ3', count=5), passing_score=70,
        )
        a3 = QuestAssignment.objects.get(quest=q3, class_ref=self.class_a, is_active=True)
        steps3 = list(ScaffoldedStep.objects.filter(problem__quest=q3).order_by('problem__pk', 'step_order'))
        self.client.force_authenticate(self.student_a)
        s3 = self.client.post(f'/api/v1/quests/{q3.pk}/start/', {'assignment_id': str(a3.pk)}, format='json')
        r3 = self.client.post(
            '/api/v1/bkt/interactions/batch/',
            {
                'attempt_id': s3.data['attempt_id'],
                'content_version': s3.data['content_version'],
                'items': [
                    {'step_id': str(st.pk), 'answer': st.expected_display, 'used_hint': False, 'event_id': str(uuid.uuid4()), 'occurred_at': now_iso}
                    for st in steps3
                ],
            },
            format='json',
        )
        self.assertEqual(r3.status_code, 200, r3.data)
        m3 = UserMastery.objects.get(user=self.student_a, skill=self.topic1)
        self.assertGreaterEqual(m3.p_l, 0.95)
        self.assertTrue(m3.is_mastered)

    def test_admin_added_topic_without_deped_code_appears_immediately_on_mobile_and_teacher(self):
        """16. Admin creating a custom topic without a DepEd code immediately reflects on Student & Teacher maps."""
        admin = SinagUser.objects.create_user(
            username='admin_topic_test',
            password='Password123!',
            role='admin',
            school=self.school,
        )
        # Legacy test placeholder without class attachment remains hidden
        Skill.objects.create(
            name='Master Test Skill',
            grade_level=7,
            term_number=1,
            deped_code='',
        )

        self.client.force_authenticate(admin)
        create_res = self.client.post(
            '/api/v1/admin/skills/',
            {
                'name': 'Custom School Problem Solving',
                'deped_code': '',
                'domain': 'Number and Algebra',
                'grade_level': 7,
                'term_number': 1,
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, 201, create_res.data)
        new_skill_id = create_res.data['id']

        # Student mobile map (/api/v1/classes/my-lesson-modules/) sees it immediately at the end of Term 1
        self.client.force_authenticate(self.student_a)
        student_res = self.client.get('/api/v1/classes/my-lesson-modules/')
        self.assertEqual(student_res.status_code, 200, student_res.data)
        t1_skills = [s for s in student_res.data['skills'] if s['term_number'] == 1]
        t1_ids = [s['id'] for s in t1_skills]
        t1_names = [s['name'] for s in t1_skills]
        self.assertIn(new_skill_id, t1_ids)
        self.assertEqual(t1_ids[-1], new_skill_id)
        self.assertNotIn('Master Test Skill', t1_names)

        # Teacher Studio topic selector (/api/v1/classes/{id}/skills/) also sees it immediately
        self.client.force_authenticate(self.teacher)
        teacher_res = self.client.get(f'/api/v1/classes/{self.class_a.pk}/skills/')
        self.assertEqual(teacher_res.status_code, 200, teacher_res.data)
        teacher_ids = [s['id'] for s in teacher_res.data]
        self.assertIn(new_skill_id, teacher_ids)
        self.assertNotIn('Master Test Skill', [s['name'] for s in teacher_res.data])

    def test_adaptive_quiz_requires_100pct_teacher_quizzes_and_skip_only_on_empty_topics(self):
        """17. Adaptive quiz stays locked until 100% teacher quizzes done; subsequent topics stay locked; skip only on 0-quiz topics."""
        from sinag_core.models import ClassTopicSetting, QuestionBankItem
        from .question_bank import get_or_create_bank_quest, ensure_default_micro_skill

        self.class_a.adaptive_engine_enabled = True
        self.class_a.save(update_fields=['adaptive_engine_enabled'])

        # Seed approved Question Bank problems on Topic 1 & Topic 2 so adaptive quests exist to test against
        for sk, prefix in ((self.topic1, 'B1'), (self.topic2, 'B2')):
            ms = self.ms1 if sk == self.topic1 else ensure_default_micro_skill(sk)
            bq = get_or_create_bank_quest(self.class_a, sk)
            prob = Problem.objects.create(
                quest=bq,
                text=f'{prefix}: What is 2 + 2?',
                difficulty_tier='medium',
                family_id=f'{prefix}_fam',
            )
            ScaffoldedStep.objects.create(
                problem=prob,
                skill=sk,
                micro_skill=ms,
                step_order=1,
                instruction='Pick the correct answer.',
                step_type='multiple_choice',
                options=['4', '5', '6', '7'],
                expected_regex='^4$',
                expected_display='4',
                presentation='direct',
            )
            QuestionBankItem.objects.create(
                class_ref=self.class_a,
                skill=sk,
                micro_skill=ms,
                difficulty_tier='medium',
                usage_mode='bank',
                review_status='approved',
                reviewed_by=self.teacher,
                reviewed_at=timezone.now(),
                created_by=self.teacher,
                published_problem=prob,
                content_payload={'problem_text': prob.text},
            )

        # 1. With 0 teacher quizzes & skip_in_progression=False: Topic 1 itself is LOCKED, adaptive entry is 403, and Topic 2 & 3 stay closed
        self.client.force_authenticate(self.student_a)
        lib_empty = self.client.get('/api/v1/classes/my-lesson-modules/').data
        t1_empty = next(s for s in lib_empty['skills'] if s['id'] == str(self.topic1.pk))
        self.assertTrue(t1_empty['is_locked'])
        self.assertEqual(t1_empty['lock_reason'], 'no_assigned_quizzes')
        entry_empty = self.client.post(f'/api/v1/topics/{self.topic1.pk}/entry/', {'launch': True}, format='json')
        self.assertEqual(entry_empty.status_code, 403, entry_empty.data)
        self.assertEqual(entry_empty.data['code'], 'no_teacher_quizzes_assigned')
        self.assertEqual(self.client.get(f'/api/v1/topics/{self.topic2.pk}/detail/').status_code, 403)
        self.assertEqual(self.client.get(f'/api/v1/topics/{self.topic3.pk}/detail/').status_code, 403)

        # 2. Teacher publishes 2 quizzes on Topic 1 and 1 quiz on Topic 3 -> Topic 1 UNLOCKS; skip_in_progression on Topic 1 MUST be rejected (400)
        q1, _ = self._create_and_publish_quiz(self.topic1, 'Gate Quiz 1', [self.class_a], prefix='GQ1')
        q2, _ = self._create_and_publish_quiz(self.topic1, 'Gate Quiz 2', [self.class_a], prefix='GQ2')
        self._create_and_publish_quiz(self.topic3, 'Gate Quiz T3', [self.class_a], prefix='GQ3')
        a1 = QuestAssignment.objects.get(quest=q1, class_ref=self.class_a, is_active=True)
        a2 = QuestAssignment.objects.get(quest=q2, class_ref=self.class_a, is_active=True)

        self.client.force_authenticate(self.teacher)
        bad_skip = self.client.patch(
            f'/api/v1/classes/{self.class_a.pk}/topics/{self.topic1.pk}/progression/',
            {'skip_in_progression': True},
            format='json',
        )
        self.assertEqual(bad_skip.status_code, 400, bad_skip.data)

        # 3. At 0/2 (0%) and 1/2 (50%): Topic 1 island is NOT locked, adaptive quiz stays LOCKED, Topic 2 & 3 remain CLOSED
        self.client.force_authenticate(self.student_a)
        lib_0 = self.client.get('/api/v1/classes/my-lesson-modules/').data
        t1_node_0 = next(s for s in lib_0['skills'] if s['id'] == str(self.topic1.pk))
        self.assertFalse(t1_node_0['is_locked'])
        self.assertFalse(t1_node_0['adaptive_unlocked'])

        self._complete_quiz(self.student_a, q1, assignment_id=a1.pk, correct_ratio=1.0)
        lib_50 = self.client.get('/api/v1/classes/my-lesson-modules/').data
        t1_node_50 = next(s for s in lib_50['skills'] if s['id'] == str(self.topic1.pk))
        t2_node_50 = next(s for s in lib_50['skills'] if s['id'] == str(self.topic2.pk))
        t3_node_50 = next(s for s in lib_50['skills'] if s['id'] == str(self.topic3.pk))
        self.assertFalse(t1_node_50['is_locked'])
        self.assertEqual(t1_node_50['teacher_quiz_progress_pct'], 50)
        self.assertFalse(t1_node_50['adaptive_unlocked'])
        self.assertTrue(t2_node_50['is_locked'])
        self.assertTrue(t3_node_50['is_locked'])

        entry_50 = self.client.post(f'/api/v1/topics/{self.topic1.pk}/entry/', {'launch': True}, format='json')
        self.assertEqual(entry_50.status_code, 403, entry_50.data)
        self.assertEqual(entry_50.data['code'], 'teacher_quizzes_incomplete')

        # Direct /quests/<bank_quest>/start/ is ALSO blocked at 50%
        from .question_bank import get_or_create_bank_quest
        bank_q1 = get_or_create_bank_quest(self.class_a, self.topic1)
        direct_50 = self.client.post(f'/api/v1/quests/{bank_q1.pk}/start/', {}, format='json')
        self.assertEqual(direct_50.status_code, 403, direct_50.data)
        self.assertEqual(direct_50.data['code'], 'teacher_quizzes_incomplete')

        # 4. Finish Q2 (2/2 = 100%) -> Topic 1 Adaptive Quiz UNLOCKS; empty Topic 2 (0 quizzes, skip OFF) stays locked until quiz/skip!
        self._complete_quiz(self.student_a, q2, assignment_id=a2.pk, correct_ratio=0.5)
        lib_100 = self.client.get('/api/v1/classes/my-lesson-modules/').data
        t1_node_100 = next(s for s in lib_100['skills'] if s['id'] == str(self.topic1.pk))
        t2_node_100 = next(s for s in lib_100['skills'] if s['id'] == str(self.topic2.pk))
        t3_node_100 = next(s for s in lib_100['skills'] if s['id'] == str(self.topic3.pk))
        self.assertTrue(t1_node_100['adaptive_unlocked'])
        self.assertTrue(t2_node_100['is_locked'])
        self.assertEqual(t2_node_100['lock_reason'], 'no_assigned_quizzes')
        self.assertFalse(t2_node_100['adaptive_unlocked'])
        self.assertTrue(t3_node_100['is_locked'])

        entry_100 = self.client.get(f'/api/v1/topics/{self.topic1.pk}/entry/')
        self.assertEqual(entry_100.status_code, 200, entry_100.data)
        direct_100 = self.client.post(f'/api/v1/quests/{bank_q1.pk}/start/', {}, format='json')
        self.assertEqual(direct_100.status_code, 200, direct_100.data)

        # 5. Teacher activates skip_in_progression on empty Topic 2 -> Topic 2 & Topic 3 (which has a quiz) UNLOCK; Topic 2 adaptive stays LOCKED
        self.client.force_authenticate(self.teacher)
        ok_skip = self.client.patch(
            f'/api/v1/classes/{self.class_a.pk}/topics/{self.topic2.pk}/progression/',
            {'skip_in_progression': True},
            format='json',
        )
        self.assertEqual(ok_skip.status_code, 200, ok_skip.data)

        self.client.force_authenticate(self.student_a)
        lib_skip = self.client.get('/api/v1/classes/my-lesson-modules/').data
        self.assertFalse(next(s for s in lib_skip['skills'] if s['id'] == str(self.topic2.pk))['is_locked'])
        self.assertFalse(next(s for s in lib_skip['skills'] if s['id'] == str(self.topic3.pk))['is_locked'])
        self.assertEqual(self.client.get(f'/api/v1/topics/{self.topic3.pk}/detail/').status_code, 200)
        entry_t2_skipped = self.client.post(f'/api/v1/topics/{self.topic2.pk}/entry/', {'launch': True}, format='json')
        self.assertEqual(entry_t2_skipped.status_code, 403, entry_t2_skipped.data)
        self.assertEqual(entry_t2_skipped.data['code'], 'no_teacher_quizzes_assigned')

        # 6. Publishing a quiz on Topic 2 automatically clears skip_in_progression=False and keeps 2nd island UNLOCKED (Topic 1 finished + active quiz)
        self._create_and_publish_quiz(self.topic2, 'Topic 2 Quiz 1', [self.class_a], prefix='T2Q1')
        setting_t2 = ClassTopicSetting.objects.get(class_ref=self.class_a, skill=self.topic2)
        self.assertFalse(setting_t2.skip_in_progression)
        self.client.force_authenticate(self.student_a)
        lib_t2_live = self.client.get('/api/v1/classes/my-lesson-modules/').data
        self.assertFalse(next(s for s in lib_t2_live['skills'] if s['id'] == str(self.topic2.pk))['is_locked'])
        self.assertEqual(self.client.get(f'/api/v1/topics/{self.topic2.pk}/detail/').status_code, 200)

    def test_remedial_start_batch_submit_and_adaptive_submit_query_budgets(self):
        """18. Starting & submitting a 5-item remedial quiz and submitting adaptive answers stay within tight query budgets."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        q1, _ = self._create_and_publish_quiz(self.topic1, 'Budget Quiz 1', [self.class_a], prefix='BQ1')
        a1 = QuestAssignment.objects.get(quest=q1, class_ref=self.class_a, is_active=True)
        # Fail Quiz 1 -> triggers 5-item quiz_failure remedial
        att1_id, _ = self._complete_quiz(self.student_a, q1, assignment_id=a1.pk, correct_ratio=0.0)

        # Queued job reports 'awaiting_teacher' (no infinite loading spinner on mobile)
        self.client.force_authenticate(self.student_a)
        lib_before = self.client.get('/api/v1/library/quizzes/').data
        t1_entry = next(t for t in lib_before['topics'] if t['skill_id'] == str(self.topic1.pk))
        self.assertEqual(t1_entry['quizzes'][0]['remedial']['status'], 'awaiting_teacher')

        # Generate and approve the 5-item remedial
        with patch('rag_engine.utils.generate_quiz_item', return_value=_fake_ai_5_questions('RemFast')), \
             patch('rag_engine.utils.generate_remedial_lesson', return_value='Short targeted recap.'):
            self.assertTrue(process_one(kind='quiz_remediation'))
        self.client.force_authenticate(self.teacher)
        q_item = LessonReviewQueue.objects.get(template__remediation__origin='quiz_failure', status='pending')
        app_res = self.client.post(f'/api/v1/teacher/review-queue/{q_item.pk}/approve/')
        self.assertEqual(app_res.status_code, 200, app_res.data)

        self.client.force_authenticate(self.student_a)
        det = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        rem = det['teacher_quizzes'][0]['remedial']
        self.assertEqual(rem['status'], 'ready')
        rem_quest_id = rem['quest_id']
        rem_assign_id = rem['assignment_id']

        # 1. Measure SQL queries for starting the 5-item remedial quiz
        with CaptureQueriesContext(connection) as start_ctx:
            start_res = self.client.post(
                f'/api/v1/quests/{rem_quest_id}/start/',
                {'assignment_id': rem_assign_id},
                format='json',
            )
        self.assertEqual(start_res.status_code, 200, start_res.data)
        self.assertEqual(len(start_res.data['problems']), 5)
        self.assertEqual(start_res.data['remedial_explanation'], 'Short targeted recap.')
        # Previously ~35+ queries (5x validate_followup_payload loop + duplicate snapshot/plan lookups)
        self.assertLessEqual(
            len(start_ctx),
            28,
            f'Remedial start used too many SQL queries: {len(start_ctx)}',
        )

        # 2. Measure SQL queries for batch-submitting all 5 remedial answers
        rem_attempt_id = start_res.data['attempt_id']
        rem_cv = start_res.data['content_version']
        rem_event_ids = start_res.data['event_ids']
        now_iso = timezone.now().isoformat()
        batch_items = [
            {
                'step_id': prob['steps'][0]['id'],
                'answer': (prob['steps'][0].get('options') or ['42'])[0],
                'used_hint': False,
                'event_id': rem_event_ids[idx],
                'occurred_at': now_iso,
                'content_version': rem_cv,
            }
            for idx, prob in enumerate(start_res.data['problems'])
        ]
        with CaptureQueriesContext(connection) as submit_ctx:
            batch_res = self.client.post(
                '/api/v1/bkt/interactions/batch/',
                {
                    'attempt_id': rem_attempt_id,
                    'content_version': rem_cv,
                    'items': batch_items,
                },
                format='json',
            )
        self.assertEqual(batch_res.status_code, 200, batch_res.data)
        self.assertTrue(batch_res.data['final_result']['completion']['quest_complete'])
        self.assertEqual(len(batch_res.data['results']), 5)
        # Ensure persistent unlocks & duplicate snapshot/badge/audit queries are eliminated
        # (Includes savepoints + one-time Flawless Victory achievement creation & XP award)
        self.assertLessEqual(
            len(submit_ctx),
            55,
            f'Remedial 5-item batch submit used too many SQL queries: {len(submit_ctx)}',
        )

        # 3. Verify adaptive (question_bank) non-terminal answer submission succeeds cleanly & fast
        from .question_bank import get_or_create_bank_quest
        from sinag_core.models import QuestionBankItem
        bank_quest = get_or_create_bank_quest(self.class_a, self.topic1)
        for i in range(4):
            prob = Problem.objects.create(
                quest=bank_quest,
                text=f'Bank Fast Q{i}',
                difficulty_tier='easy' if i < 2 else 'medium',
                family_id=f'fast_fam_{i}',
            )
            step = ScaffoldedStep.objects.create(
                problem=prob,
                skill=self.topic1,
                micro_skill=self.ms1,
                step_order=1,
                instruction='Answer',
                step_type='multiple_choice',
                options=['10', '20', '30', '40'],
                expected_regex='^10$',
                expected_display='10',
                presentation='direct',
                xp_reward=10,
            )
            QuestionBankItem.objects.create(
                class_ref=self.class_a,
                skill=self.topic1,
                micro_skill=self.ms1,
                difficulty_tier=prob.difficulty_tier,
                family_id=prob.family_id,
                review_status='approved',
                reviewed_by=self.teacher,
                reviewed_at=timezone.now(),
                created_by=self.teacher,
                published_problem=prob,
                content_payload={'problem_text': prob.text, 'options': step.options, 'correct_answer': '10'},
            )
        ad_start = self.client.post(f'/api/v1/quests/{bank_quest.pk}/start/', {}, format='json')
        self.assertEqual(ad_start.status_code, 200, ad_start.data)
        ad_attempt_id = ad_start.data['attempt_id']
        ad_step_id = ad_start.data['adaptive']['next_step_id']
        ad_cv = ad_start.data['content_version']
        with CaptureQueriesContext(connection) as ad_ctx:
            ad_sub = self.client.post(
                '/api/v1/bkt/interaction/',
                {
                    'attempt_id': ad_attempt_id,
                    'step_id': ad_step_id,
                    'answer': '10',
                    'event_id': ad_start.data['event_ids'][0],
                    'occurred_at': timezone.now().isoformat(),
                    'content_version': ad_cv,
                    'client_provisional': {'is_correct': None, 'pack_version': 'test'},
                },
                format='json',
            )
        self.assertEqual(ad_sub.status_code, 200, ad_sub.data)
        self.assertTrue(ad_sub.data['is_correct'])
        self.assertFalse(ad_sub.data['completion']['quest_complete'])
        self.assertIsNotNone(ad_sub.data['adaptive']['next_step_id'])
        self.assertLessEqual(
            len(ad_ctx),
            33,
            f'Adaptive non-terminal answer submit used too many SQL queries: {len(ad_ctx)}',
        )

    def test_school_scoped_custom_topics_and_deped_overrides_isolated_across_schools(self):
        """19. Custom topics & edits/deletes on shared DepEd topics stay strictly inside each school across Admin, Teacher, and Student."""
        from sinag_core.models import SchoolSkillOverride

        # Create School 1 Admin + School 2 Admin/Teacher/Class/Student
        admin_s1 = SinagUser.objects.create_user(
            username='admin_s1_scope',
            password='Password123!',
            role='admin',
            school=self.school,
            email='admin_s1_scope@test.local',
        )
        school2 = School.objects.create(name='Second High School', school_code='SHS-02', region='NCR')
        admin_s2 = SinagUser.objects.create_user(
            username='admin_s2_scope',
            password='Password123!',
            role='admin',
            school=school2,
            email='admin_s2_scope@test.local',
        )
        teacher_s2 = SinagUser.objects.create_user(
            username='teacher_s2_scope',
            password='Password123!',
            role='teacher',
            school=school2,
            email='teacher_s2_scope@test.local',
        )
        class_s2 = Class.objects.create(
            name='Grade 7 Emerald',
            grade_level=7,
            teacher=teacher_s2,
            invite_code='EMR002',
            term1_locked=False,
            term2_locked=False,
            term3_locked=False,
        )
        student_s2 = SinagUser.objects.create_user(
            username='student_s2_scope',
            password='Password123!',
            role='student',
            school=school2,
            email='student_s2_scope@test.local',
        )
        Enrollment.objects.create(student=student_s2, enrolled_class=class_s2)

        # 1. School 1 Admin creates a custom topic -> ONLY visible to School 1
        self.client.force_authenticate(admin_s1)
        create_res = self.client.post(
            '/api/v1/admin/skills/',
            {
                'name': 'School 1 Private Topic',
                'deped_code': '',
                'domain': 'Special Math',
                'grade_level': 7,
                'term_number': 1,
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, 201, create_res.data)
        s1_topic_id = create_res.data['id']
        s1_skill = Skill.objects.get(pk=s1_topic_id)
        self.assertEqual(s1_skill.school_id, self.school.pk)

        # School 1 Admin, Teacher, and Student see it
        s1_admin_ids = [s['id'] for s in self.client.get('/api/v1/admin/skills/?grade_level=7').data]
        self.assertIn(s1_topic_id, s1_admin_ids)

        self.client.force_authenticate(self.teacher)
        s1_teacher_ids = [s['id'] for s in self.client.get(f'/api/v1/classes/{self.class_a.pk}/skills/').data]
        self.assertIn(s1_topic_id, s1_teacher_ids)

        self.client.force_authenticate(self.student_a)
        s1_student_ids = [s['id'] for s in self.client.get('/api/v1/classes/my-lesson-modules/').data['skills']]
        self.assertIn(s1_topic_id, s1_student_ids)

        # School 2 Admin CANNOT see, edit, or delete School 1's topic
        self.client.force_authenticate(admin_s2)
        s2_admin_ids = [s['id'] for s in self.client.get('/api/v1/admin/skills/?grade_level=7').data]
        self.assertNotIn(s1_topic_id, s2_admin_ids)
        self.assertEqual(
            self.client.patch(f'/api/v1/admin/skills/{s1_topic_id}/', {'name': 'Hacked'}, format='json').status_code,
            404,
        )
        self.assertEqual(self.client.delete(f'/api/v1/admin/skills/{s1_topic_id}/').status_code, 404)

        # School 2 Teacher CANNOT see it or author quizzes on it
        self.client.force_authenticate(teacher_s2)
        s2_teacher_ids = [s['id'] for s in self.client.get(f'/api/v1/classes/{class_s2.pk}/skills/').data]
        self.assertNotIn(s1_topic_id, s2_teacher_ids)
        bad_quiz = self.client.post(
            '/api/v1/teacher/quizzes/',
            {
                'skill_id': s1_topic_id,
                'name': 'Cross-school attempt',
                'problems': [{'problem_text': '1+1?', 'options': ['2', '3'], 'correct_answer': '2'}],
            },
            format='json',
        )
        self.assertEqual(bad_quiz.status_code, 403, bad_quiz.data)

        # School 2 Student CANNOT see it on map/library or open its detail/entry endpoints
        self.client.force_authenticate(student_s2)
        s2_student_ids = [s['id'] for s in self.client.get('/api/v1/classes/my-lesson-modules/').data['skills']]
        self.assertNotIn(s1_topic_id, s2_student_ids)
        s2_lib_ids = [t['skill_id'] for t in self.client.get('/api/v1/library/quizzes/').data['topics']]
        self.assertNotIn(s1_topic_id, s2_lib_ids)
        s2_detail = self.client.get(f'/api/v1/topics/{s1_topic_id}/detail/')
        self.assertEqual(s2_detail.status_code, 403)
        self.assertEqual(s2_detail.data['code'], 'school_mismatch')

        # 2. School 1 Admin EDITS a built-in global DepEd topic (topic1) -> NOT read-only, stays scoped to School 1!
        orig_name = self.topic1.name
        self.client.force_authenticate(admin_s1)
        edit_res = self.client.patch(
            f'/api/v1/admin/skills/{self.topic1.pk}/',
            {'name': 'School 1 Renamed Topic 1'},
            format='json',
        )
        self.assertEqual(edit_res.status_code, 200, edit_res.data)
        self.topic1.refresh_from_db()
        self.assertEqual(self.topic1.name, orig_name)  # Global row untouched!
        self.assertTrue(SchoolSkillOverride.objects.filter(school=self.school, skill=self.topic1).exists())

        # School 1 Admin, Teacher, and Student see the renamed title
        s1_admin_t1 = next(s for s in self.client.get('/api/v1/admin/skills/?grade_level=7').data if s['id'] == str(self.topic1.pk))
        self.assertEqual(s1_admin_t1['name'], 'School 1 Renamed Topic 1')
        self.assertEqual(s1_admin_t1['display_name'], 'School 1 Renamed Topic 1')

        self.client.force_authenticate(self.teacher)
        s1_teacher_t1 = next(s for s in self.client.get(f'/api/v1/classes/{self.class_a.pk}/skills/').data if s['id'] == str(self.topic1.pk))
        self.assertEqual(s1_teacher_t1['name'], 'School 1 Renamed Topic 1')

        self.client.force_authenticate(self.student_a)
        s1_student_t1 = next(s for s in self.client.get('/api/v1/classes/my-lesson-modules/').data['skills'] if s['id'] == str(self.topic1.pk))
        self.assertEqual(s1_student_t1['name'], 'School 1 Renamed Topic 1')

        # School 2 Admin, Teacher, and Student STILL see original global title
        self.client.force_authenticate(admin_s2)
        s2_admin_t1 = next(s for s in self.client.get('/api/v1/admin/skills/?grade_level=7').data if s['id'] == str(self.topic1.pk))
        self.assertEqual(s2_admin_t1['name'], orig_name)

        self.client.force_authenticate(student_s2)
        s2_student_t1 = next(s for s in self.client.get('/api/v1/classes/my-lesson-modules/').data['skills'] if s['id'] == str(self.topic1.pk))
        self.assertEqual(s2_student_t1['name'], orig_name)

        # 3. School 1 Admin DELETES a built-in global DepEd topic (topic3) -> hidden ONLY for School 1!
        self.client.force_authenticate(admin_s1)
        del_res = self.client.delete(f'/api/v1/admin/skills/{self.topic3.pk}/')
        self.assertEqual(del_res.status_code, 200, del_res.data)
        self.assertTrue(Skill.objects.filter(pk=self.topic3.pk).exists())  # Global row preserved for other schools!

        s1_admin_after_del = [s['id'] for s in self.client.get('/api/v1/admin/skills/?grade_level=7').data]
        self.assertNotIn(str(self.topic3.pk), s1_admin_after_del)
        self.client.force_authenticate(self.student_a)
        s1_student_after_del = [s['id'] for s in self.client.get('/api/v1/classes/my-lesson-modules/').data['skills']]
        self.assertNotIn(str(self.topic3.pk), s1_student_after_del)
        self.assertEqual(self.client.get(f'/api/v1/topics/{self.topic3.pk}/detail/').status_code, 403)

        # School 2 Admin and Student STILL have topic3 completely intact!
        self.client.force_authenticate(admin_s2)
        s2_admin_after_del = [s['id'] for s in self.client.get('/api/v1/admin/skills/?grade_level=7').data]
        self.assertIn(str(self.topic3.pk), s2_admin_after_del)
        self.client.force_authenticate(student_s2)
        s2_student_after_del = [s['id'] for s in self.client.get('/api/v1/classes/my-lesson-modules/').data['skills']]
        self.assertIn(str(self.topic3.pk), s2_student_after_del)
