from copy import deepcopy
from datetime import timedelta
from unittest.mock import patch
from django.utils import timezone
from rest_framework.test import APITestCase
from sinag_core.models import (Class, Enrollment, Homework, HomeworkAssignment, HomeworkResult,
    Interaction, UserMastery, QuestAttempt, QuestProgress, RewardLedger)
from . import tests_phase0


QUESTIONS = [
    {'prompt': 'What is 2 + 3?', 'choices': ['4', '5', '6', '7'], 'correct_index': 1, 'explanation': '2 + 3 = 5.'},
    {'prompt': 'What is 6 - 2?', 'choices': ['4', '5', '6', '7'], 'correct_index': 0, 'explanation': '6 - 2 = 4.'},
]


class HomeworkQuizTests(APITestCase):
    def setUp(self):
        tests_phase0.PhaseZeroBoundaryTests.setUp(self)
        self.second = Class.objects.create(teacher=self.teacher, name='Second section', grade_level=7, invite_code='SECOND')
        self.client.force_authenticate(self.teacher)
        self.due = timezone.now() + timedelta(days=7)
        response = self.client.post('/api/v1/homework/', {'title': 'Arithmetic homework', 'instructions': 'Choose the answer.',
            'grade_level': 7, 'questions': deepcopy(QUESTIONS)}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.homework = Homework.objects.get(pk=response.data['id'])

    def assign(self, ids=None, reviewed=True):
        return self.client.post(f'/api/v1/homework/{self.homework.pk}/assign/', {'reviewed': reviewed, 'targets': [
            {'class_id': str(pk), 'due_date': (self.due + timedelta(days=i)).isoformat()}
            for i, pk in enumerate(ids or [self.classroom.pk, self.second.pk])]}, format='json')

    def prepare_student(self):
        self.assertEqual(self.assign().status_code, 200)
        self.assignment = HomeworkAssignment.objects.get(classroom=self.classroom)
        self.client.force_authenticate(self.student)

    def answer(self, index, choice, **extra):
        return self.client.post(f'/api/v1/homework-assignments/{self.assignment.pk}/answer/',
            {'question_index': index, 'choice_index': choice, **extra}, format='json')

    def test_multi_section_assignment_requires_review_and_preserves_deadlines(self):
        self.assertEqual(self.assign(reviewed=False).status_code, 400)
        self.assertFalse(HomeworkAssignment.objects.exists())
        self.assertEqual(self.assign().status_code, 200)
        self.assertEqual(HomeworkAssignment.objects.get(classroom=self.classroom).due_date, self.due)
        self.assertEqual(HomeworkAssignment.objects.get(classroom=self.second).due_date, self.due + timedelta(days=1))
        self.due += timedelta(days=3)
        self.assertEqual(self.assign().status_code, 200)
        self.assertEqual(HomeworkAssignment.objects.count(), 2)
        self.assertEqual(HomeworkAssignment.objects.get(classroom=self.classroom).due_date, self.due - timedelta(days=3))

    def test_ownership_grade_and_duplicate_validation_are_atomic(self):
        self.assertEqual(self.assign([self.classroom.pk, self.other_class.pk]).status_code, 403)
        self.assertEqual(self.assign([self.classroom.pk, self.classroom.pk]).status_code, 400)
        self.second.grade_level = 8
        self.second.save()
        self.assertEqual(self.assign().status_code, 400)
        self.assertFalse(HomeworkAssignment.objects.exists())

    def test_questions_cannot_change_after_assignment(self):
        url = f'/api/v1/homework/{self.homework.pk}/'
        self.assertEqual(self.client.patch(url, {'title': 'Updated'}, format='json').status_code, 200)
        self.assign()
        self.assertEqual(self.client.patch(url, {'questions': QUESTIONS[:1]}, format='json').status_code, 400)

    def test_student_cannot_read_answer_key_or_other_students_results(self):
        self.prepare_student()
        self.assertEqual(self.client.get('/api/v1/homework/').status_code, 403)
        row = self.client.get(f'/api/v1/homework-assignments/{self.assignment.pk}/').data
        self.assertNotIn('correct_index', row['questions'][0])
        self.assertNotIn('explanation', row['questions'][0])
        self.assertNotIn('results', row)
        self.answer(0, 1)
        Enrollment.objects.create(student=self.outsider, enrolled_class=self.classroom)
        self.client.force_authenticate(self.outsider)
        row = self.client.get(f'/api/v1/homework-assignments/{self.assignment.pk}/').data
        self.assertIsNone(row['result'])

    def test_autograding_finishes_automatically_without_bkt_xp_or_quest_changes(self):
        self.prepare_student()
        mastery = UserMastery.objects.create(user=self.student, skill=self.skill, p_l=0.3)
        before = {model: model.objects.count() for model in [Interaction, QuestAttempt, QuestProgress, RewardLedger]}
        xp = self.student.current_xp
        first = self.answer(0, 1, score=100, correct=False)
        self.assertEqual(first.status_code, 200, first.data)
        self.assertEqual(first.data['result']['correct_count'], 1)
        self.assertIsNone(first.data['result']['score'])
        self.assertIsNone(first.data['result']['completed_at'])
        final = self.answer(1, 3, score=100, correct=True)
        self.assertEqual(final.status_code, 200)
        self.assertEqual(final.data['result']['score'], 50)
        self.assertIsNotNone(final.data['result']['completed_at'])
        self.student.refresh_from_db(); mastery.refresh_from_db()
        self.assertEqual(self.student.current_xp, xp)
        self.assertEqual(mastery.p_l, 0.3)
        for model, count in before.items():
            self.assertEqual(model.objects.count(), count, model.__name__)

    def test_retries_do_not_double_count_or_allow_answer_changes(self):
        self.prepare_student()
        self.assertEqual(self.answer(1, 0).status_code, 400)
        self.assertEqual(self.answer(0, 4).status_code, 400)
        self.assertEqual(self.answer(0, 1).status_code, 200)
        self.assertEqual(self.answer(0, 1).status_code, 200)
        self.assertEqual(self.answer(0, 0).status_code, 400)
        self.assertEqual(self.answer(1, 0).status_code, 200)
        completed_at = HomeworkResult.objects.get().completed_at
        self.assertEqual(self.answer(1, 0).data['result']['score'], 100)
        result = HomeworkResult.objects.get()
        self.assertEqual(len(result.answers), 2)
        self.assertEqual(result.correct_count, 2)
        self.assertEqual(result.completed_at, completed_at)

    def test_close_reopen_and_deadline_edit_preserve_progress(self):
        self.prepare_student()
        self.answer(0, 1)
        self.client.force_authenticate(self.teacher)
        url = f'/api/v1/homework-assignments/{self.assignment.pk}/'
        self.assertEqual(self.client.patch(url, {'is_active': False}, format='json').status_code, 200)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.answer(1, 0).status_code, 400)
        self.assertEqual(self.answer(0, 1).status_code, 200)
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.patch(url, {'is_active': True, 'due_date': (timezone.now() - timedelta(days=1)).isoformat()}, format='json').status_code, 200)
        self.client.force_authenticate(self.student)
        final = self.answer(1, 0)
        self.assertTrue(final.data['result']['late'])
        self.assertEqual(final.data['result']['score'], 100)

    def test_unenrolled_students_and_other_teachers_are_denied(self):
        self.prepare_student()
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.answer(0, 1).status_code, 404)
        self.assertEqual(self.client.get('/api/v1/homework-assignments/').data, [])
        self.client.force_authenticate(self.other_teacher)
        self.assertEqual(self.client.patch(f'/api/v1/homework/{self.homework.pk}/', {'title': 'No'}, format='json').status_code, 404)
        self.assertEqual(self.client.get('/api/v1/homework-assignments/').data, [])
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.answer(0, 1).status_code, 403)

    def test_teacher_results_and_new_enrollment(self):
        self.prepare_student()
        self.answer(0, 1); self.answer(1, 0)
        Enrollment.objects.create(student=self.outsider, enrolled_class=self.classroom)
        self.client.force_authenticate(self.teacher)
        row = self.client.get(f'/api/v1/homework-assignments/{self.assignment.pk}/').data
        self.assertEqual(row['completed'], 1)
        self.assertEqual(row['total'], 2)
        self.assertEqual(row['results'][0]['score'], 100)
        self.assertEqual(row['not_started'][0]['id'], str(self.outsider.pk))

    def test_ai_creates_only_a_reviewable_draft(self):
        with patch('rag_engine.homework.generate_homework', return_value={'title': 'AI homework', 'instructions': 'Choose.', 'questions': QUESTIONS}) as generate:
            response = self.client.post('/api/v1/homework/generate/', {'class_id': str(self.classroom.pk), 'skill_id': str(self.skill.pk), 'question_count': 2}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertTrue(response.data['ai_generated'])
        self.assertIsNone(response.data['approved_at'])
        self.assertFalse(HomeworkAssignment.objects.exists())
        generate.assert_called_once()

    def test_invalid_questions_and_bad_ai_output_are_not_saved(self):
        invalid = deepcopy(QUESTIONS); invalid[0]['choices'][1] = invalid[0]['choices'][0]
        response = self.client.post('/api/v1/homework/', {'title': 'Bad', 'grade_level': 7, 'questions': invalid}, format='json')
        self.assertEqual(response.status_code, 400)
        with patch('rag_engine.homework.generate_homework', return_value={'title': 'Bad AI', 'questions': invalid}):
            response = self.client.post('/api/v1/homework/generate/', {'class_id': str(self.classroom.pk), 'skill_id': str(self.skill.pk), 'question_count': 2}, format='json')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(Homework.objects.count(), 1)
