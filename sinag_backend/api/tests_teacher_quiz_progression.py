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

        # Draft invisible to student & excluded from progress
        self.client.force_authenticate(self.student_a)
        detail = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/')
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(len(detail.data['teacher_quizzes']), 0)
        self.assertEqual(detail.data['topic']['quiz_progress']['total'], 0)
        self.assertEqual(detail.data['topic']['quiz_progress']['empty_message'], 'No quizzes assigned yet')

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
        self.assertEqual(det['teacher_quizzes'][0]['remedial']['status'], 'preparing')
        # Unapproved remedial never leaks quest_id or assignment_id
        self.assertIsNone(det['teacher_quizzes'][0]['remedial']['quest_id'])
        self.assertIsNone(det['teacher_quizzes'][0]['remedial']['assignment_id'])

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

        # Complete Quiz 3 (even failing!) -> 3/3 (100%) permanently unlocks Topic 2 despite low mastery & pending remedials!
        self._complete_quiz(self.student_a, q3, assignment_id=a3.pk, correct_ratio=0.0)
        self.assertTrue(
            StudentTopicUnlock.objects.filter(
                student=self.student_a, class_ref=self.class_a, skill=self.topic2
            ).exists()
        )
        t2_detail = self.client.get(f'/api/v1/topics/{self.topic2.pk}/detail/')
        self.assertEqual(t2_detail.status_code, 200)

        # Adding Quiz 4 after Topic 2 unlocked updates count to 3/4 (75%) while keeping Topic 2 unlocked!
        q4, _ = self._create_and_publish_quiz(self.topic1, 'Quiz 4', [self.class_a], prefix='T1Q4')
        self.client.force_authenticate(self.student_a)
        det_after_q4 = self.client.get(f'/api/v1/topics/{self.topic1.pk}/detail/').data
        self.assertEqual(det_after_q4['topic']['quiz_progress']['completed'], 3)
        self.assertEqual(det_after_q4['topic']['quiz_progress']['total'], 4)
        self.assertEqual(self.client.get(f'/api/v1/topics/{self.topic2.pk}/detail/').status_code, 200)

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

        # Empty Topic 2 blocks Topic 3 until teacher toggles skip_in_progression=True
        self.assertEqual(self.client.get(f'/api/v1/topics/{self.topic3.pk}/detail/').status_code, 403)
        self.client.force_authenticate(self.teacher)
        skip_res = self.client.patch(
            f'/api/v1/classes/{self.class_a.pk}/topics/{self.topic2.pk}/progression/',
            {'skip_in_progression': True},
            format='json',
        )
        self.assertEqual(skip_res.status_code, 200)
        self.client.force_authenticate(self.student_a)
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
