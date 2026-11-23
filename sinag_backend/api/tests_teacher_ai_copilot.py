import json
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from uuid import uuid4

from django.utils import timezone
from rest_framework.test import APITestCase

from rag_engine.utils import GeneratedQuiz, GeneratedText, refine_module_lesson_draft, refine_quiz_draft
from sinag_core.models import (
    CurriculumDocument,
    DocumentEmbedding,
    Hint,
    LessonItem,
    LessonItemProgress,
    LessonModule,
    LessonReviewQueue,
    Problem,
    QuestAttempt,
    QuestLine,
    ScaffoldedStep,
)
from . import tests_phase0


class TeacherAICoPilotTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def create_published_module(self, title='Module 1: Polygons & Angles'):
        return LessonModule.objects.create(
            class_ref=self.classroom,
            skill=self.skill,
            title=title,
            description='Official MATATAG-aligned module',
            order=1,
            is_published=True,
        )

    def student_module_items(self, module):
        mods = self.client.get('/api/v1/classes/my-lesson-modules/').data['modules']
        target = next(m for m in mods if m['id'] == str(module.pk))
        return target['items']

    @patch('rag_engine.utils.generate_module_lesson_draft')
    @patch('rag_engine.views.refine_module_lesson_draft')
    def test_conversational_lesson_refinement_undo_and_strict_hitl_approval_gate(self, mock_refine, mock_generate):
        module = self.create_published_module()
        mock_generate.return_value = GeneratedText(
            '## Learning Objectives\nUnderstand interior angles.\n\n## Worked Example\nTriangle sum is 180.',
            {'chunk_ids': ['c1'], 'generation_model': 'gemini-2.5-flash'},
        )

        # 1. Teacher generates initial AI lesson draft -> strictly pending_review
        self.client.force_authenticate(self.teacher)
        gen_res = self.client.post(
            '/api/v1/rag/generate-module-lesson/',
            {'module_id': str(module.pk), 'focus_context': 'Introductory visual angles'},
            format='json',
        )
        self.assertEqual(gen_res.status_code, 201)
        item_id = gen_res.data['id']
        item = LessonItem.objects.get(pk=item_id)
        self.assertEqual(item.status, 'pending_review')
        self.assertTrue(item.ai_generated)
        self.assertIsNone(item.reviewed_by)
        self.assertIsNone(item.reviewed_at)

        # Teacher cannot bypass approval using toggle-publish
        bypass_res = self.client.patch(f'/api/v1/items/{item_id}/toggle-publish/')
        self.assertEqual(bypass_res.status_code, 400)

        # Enrolled student cannot see, retrieve, or complete pending AI draft
        self.client.force_authenticate(self.student)
        self.assertEqual(self.student_module_items(module), [])
        self.assertEqual(self.client.get(f'/api/v1/items/?module={module.pk}').data, [])
        self.assertIn(self.client.get(f'/api/v1/items/{item_id}/').status_code, (403, 404))
        self.assertEqual(self.client.post(f'/api/v1/items/{item_id}/complete/').status_code, 404)
        # Student cannot call teacher AI refinement
        self.assertEqual(
            self.client.post('/api/v1/rag/refine-module-lesson/', {'item_id': item_id, 'instruction': 'Publish me'}, format='json').status_code,
            403,
        )

        # 2. Teacher talks to SINAG AI Co-Pilot (Turn 1 & Turn 2) -> stays pending_review
        self.client.force_authenticate(self.teacher)
        mock_refine.return_value = {
            'title': 'Angles in Everyday Philippine Architecture',
            'text': '## Learning Objectives\nUnderstand angles using bahay kubo roof pitches.\n\n## Worked Example\nRoof triangle sum is 180.',
            'change_summary': 'Added a relatable Philippine bahay kubo roof example.',
        }
        ref1 = self.client.post(
            '/api/v1/rag/refine-module-lesson/',
            {'item_id': item_id, 'instruction': 'Use a bahay kubo roof example'},
            format='json',
        )
        self.assertEqual(ref1.status_code, 200)
        self.assertFalse(ref1.data['cloned_from_published'])
        self.assertEqual(ref1.data['change_summary'], 'Added a relatable Philippine bahay kubo roof example.')
        self.assertEqual(ref1.data['item']['status'], 'pending_review')

        mock_refine.return_value = {
            'title': 'Angles in Everyday Philippine Architecture (Short)',
            'text': '## Quick Summary\nShortened version with 2 quick self-check items.',
            'change_summary': 'Condensed the explanation and added 2 quick self-check items.',
        }
        ref2 = self.client.post(
            '/api/v1/rag/refine-module-lesson/',
            {'item_id': item_id, 'instruction': 'Make it shorter with 2 quick self-check items'},
            format='json',
        )
        self.assertEqual(ref2.status_code, 200)
        item.refresh_from_db()
        self.assertEqual(item.status, 'pending_review')
        self.assertIsNone(item.reviewed_by)
        self.assertEqual(len(item.generation_metadata['revision_history']), 2)

        # Foreign teacher cannot refine or undo this teacher's draft
        self.client.force_authenticate(self.other_teacher)
        self.assertEqual(
            self.client.post('/api/v1/rag/refine-module-lesson/', {'item_id': item_id, 'instruction': 'Hijack'}, format='json').status_code,
            404,
        )
        self.assertEqual(
            self.client.post('/api/v1/rag/undo-module-lesson/', {'item_id': item_id}, format='json').status_code,
            404,
        )

        # Still invisible to student after AI refinements
        self.client.force_authenticate(self.student)
        self.assertEqual(self.student_module_items(module), [])

        # 3. Teacher clicks 1-tap Undo -> restores Turn 1 content deterministically, stays pending_review
        self.client.force_authenticate(self.teacher)
        undo_res = self.client.post('/api/v1/rag/undo-module-lesson/', {'item_id': item_id}, format='json')
        self.assertEqual(undo_res.status_code, 200)
        item.refresh_from_db()
        self.assertEqual(item.title, 'Angles in Everyday Philippine Architecture')
        self.assertIn('bahay kubo roof pitches', item.content['text'])
        self.assertEqual(item.status, 'pending_review')
        self.assertEqual(len(item.generation_metadata['revision_history']), 1)

        # 4. Teacher explicitly clicks Approve & Publish -> now visible to enrolled student
        approve_res = self.client.patch(f'/api/v1/items/{item_id}/approve/', {}, format='json')
        self.assertEqual(approve_res.status_code, 200)
        item.refresh_from_db()
        self.assertEqual(item.status, 'published')
        self.assertEqual(item.reviewed_by, self.teacher)
        self.assertIsNotNone(item.reviewed_at)

        self.client.force_authenticate(self.student)
        live_items = self.student_module_items(module)
        self.assertEqual(len(live_items), 1)
        self.assertEqual(live_items[0]['id'], item_id)
        self.assertEqual(self.client.post(f'/api/v1/items/{item_id}/complete/').status_code, 201)

    @patch('rag_engine.views.refine_module_lesson_draft')
    def test_refining_live_published_note_creates_non_disruptive_pending_draft_clone(self, mock_refine):
        module = self.create_published_module()
        live_note = LessonItem.objects.create(
            module=module,
            type='note',
            status='published',
            title='Official Live Lesson Note',
            content={'text': 'Original teacher-approved live lesson text for active students.'},
            order=1,
        )

        mock_refine.return_value = {
            'title': 'Official Live Lesson Note',
            'text': 'Revised draft with 3 extra practice examples.',
            'change_summary': 'Added 3 extra practice examples without altering the live note.',
        }

        self.client.force_authenticate(self.teacher)
        res = self.client.post(
            '/api/v1/rag/refine-module-lesson/',
            {'item_id': str(live_note.pk), 'instruction': 'Add 3 extra practice examples'},
            format='json',
        )
        self.assertEqual(res.status_code, 201)
        self.assertTrue(res.data['cloned_from_published'])
        clone_id = res.data['item']['id']
        self.assertNotEqual(clone_id, str(live_note.pk))

        # Original live note is 100% untouched and still published
        live_note.refresh_from_db()
        self.assertEqual(live_note.status, 'published')
        self.assertEqual(live_note.title, 'Official Live Lesson Note')
        self.assertEqual(live_note.content['text'], 'Original teacher-approved live lesson text for active students.')

        # New clone is an ai_lesson in pending_review
        clone = LessonItem.objects.get(pk=clone_id)
        self.assertEqual(clone.type, 'ai_lesson')
        self.assertEqual(clone.status, 'pending_review')
        self.assertTrue(clone.ai_generated)
        self.assertIsNone(clone.reviewed_by)
        self.assertEqual(clone.generation_metadata['cloned_from_item_id'], str(live_note.pk))
        self.assertTrue(clone.title.startswith('AI Draft:'))

        # Enrolled student still sees ONLY the original live note uninterrupted
        self.client.force_authenticate(self.student)
        visible_items = self.student_module_items(module)
        self.assertEqual([i['id'] for i in visible_items], [str(live_note.pk)])

        # Once teacher approves the clone, student sees the approved new version too
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.patch(f'/api/v1/items/{clone_id}/approve/', {}, format='json').status_code, 200)
        self.client.force_authenticate(self.student)
        visible_after = self.student_module_items(module)
        self.assertEqual([i['id'] for i in visible_after], [str(live_note.pk), str(clone.pk)])

    @patch('rag_engine.views.generate_hint')
    @patch('rag_engine.views.refine_quiz_draft')
    @patch('rag_engine.views.generate_quiz_item')
    def test_multi_question_quiz_copilot_undo_direct_module_publish_and_static_hints(
        self, mock_gen_quiz, mock_refine_quiz, mock_live_hint
    ):
        module = self.create_published_module('Module 2: Multi-Question AI Quiz')
        initial_quiz = {
            'quest_name': 'Polygon Angle Mastery Quiz',
            'problems': [
                {
                    'problem_text': 'What is the sum of interior angles of a triangle?',
                    'steps': [
                        {
                            'instruction': 'Choose the exact degree sum.',
                            'step_type': 'multiple_choice',
                            'options': ['90', '180', '270', '360'],
                            'answer_plain': '180',
                            'hints': ['Use (n - 2) * 180 where n = 3.'],
                        }
                    ],
                },
                {
                    'problem_text': 'Find the sum of interior angles of a quadrilateral.',
                    'steps': [
                        {
                            'instruction': 'Compute n - 2 for a 4-sided polygon.',
                            'step_type': 'text_input',
                            'answer_plain': '2',
                            'hints': ['A quadrilateral has 4 sides, so subtract 2 from 4.'],
                        },
                        {
                            'instruction': 'Multiply that number of triangles by 180.',
                            'step_type': 'text_input',
                            'answer_plain': '360',
                            'hints': ['Multiply 2 by 180 degrees.'],
                        },
                    ],
                },
                {
                    'problem_text': 'How many sides does a pentagon have?',
                    'steps': [
                        {
                            'instruction': 'Enter the number of sides.',
                            'step_type': 'text_input',
                            'answer_plain': '5',
                            'hints': ['Penta means five.'],
                        }
                    ],
                },
            ],
        }
        mock_gen_quiz.return_value = GeneratedQuiz(initial_quiz, {'chunk_ids': ['c1']})

        # 1. Teacher generates a 3-question quiz targeted at `module`
        self.client.force_authenticate(self.teacher)
        gen_res = self.client.post(
            '/api/v1/rag/generate-quiz/',
            {
                'module_id': str(module.pk),
                'question_count': 3,
                'question_format': 'mixed',
                'difficulty': 'average',
                'focus_context': 'Include polygon interior angle sums',
            },
            format='json',
        )
        self.assertEqual(gen_res.status_code, 201)
        queue_id = str(gen_res.data['queue_id'])
        queue = LessonReviewQueue.objects.get(pk=queue_id)
        self.assertEqual(queue.status, 'pending')
        self.assertEqual(queue.template.generation_metadata['target_module_id'], str(module.pk))
        self.assertFalse(QuestLine.objects.filter(created_by=self.teacher).exists())
        self.assertFalse(LessonItem.objects.filter(module=module).exists())

        # 2. Teacher refines the quiz with AI Co-Pilot -> updates Problem 3, preserves target_module_id, stays pending
        refined_quiz = json.loads(json.dumps(initial_quiz))
        refined_quiz['problems'][2] = {
            'problem_text': 'What is each interior angle of a regular hexagon?',
            'steps': [
                {
                    'instruction': 'Select the measure of one interior angle of a regular hexagon.',
                    'step_type': 'multiple_choice',
                    'options': ['108', '120', '135', '140'],
                    'answer_plain': '120',
                    'hints': ['Total sum is (6 - 2) * 180 = 720, then divide by 6 equal angles.'],
                }
            ],
        }
        mock_refine_quiz.return_value = GeneratedQuiz(
            refined_quiz,
            {'change_summary': 'Upgraded Problem 3 to a regular hexagon interior angle question.'},
        )
        ref_res = self.client.post(
            '/api/v1/rag/refine-quiz-draft/',
            {'queue_id': queue_id, 'instruction': 'Make Question 3 about a regular hexagon'},
            format='json',
        )
        self.assertEqual(ref_res.status_code, 200)
        self.assertEqual(ref_res.data['change_summary'], 'Upgraded Problem 3 to a regular hexagon interior angle question.')
        queue.refresh_from_db()
        queue.template.refresh_from_db()
        self.assertEqual(queue.status, 'pending')
        self.assertEqual(queue.template.generation_metadata['target_module_id'], str(module.pk))
        self.assertIn('hexagon', queue.template.content_payload['problems'][2]['problem_text'])

        # 3. Teacher tests 1-tap Undo -> restores pentagon Problem 3, then re-applies refinement
        undo_res = self.client.post('/api/v1/rag/undo-quiz-draft/', {'queue_id': queue_id}, format='json')
        self.assertEqual(undo_res.status_code, 200)
        queue.template.refresh_from_db()
        self.assertIn('pentagon', queue.template.content_payload['problems'][2]['problem_text'])

        ref_res_2 = self.client.post(
            '/api/v1/rag/refine-quiz-draft/',
            {'queue_id': queue_id, 'instruction': 'Make Question 3 about a regular hexagon'},
            format='json',
        )
        self.assertEqual(ref_res_2.status_code, 200)

        # 4. Teacher approves the 3-question quiz -> creates 3-problem QuestLine, static Hints, AND attaches published activity LessonItem to module!
        approve_res = self.client.post(f'/api/v1/teacher/review-queue/{queue_id}/approve/')
        self.assertEqual(approve_res.status_code, 200)
        quest_id = approve_res.data['quest_id']
        activity_item_id = approve_res.data['activity_item_id']
        self.assertEqual(approve_res.data['module_id'], str(module.pk))

        quest = QuestLine.objects.get(pk=quest_id)
        self.assertEqual(quest.problems.count(), 3)
        static_hints = Hint.objects.filter(step__problem__quest=quest, student__isnull=True, attempt__isnull=True)
        self.assertEqual(static_hints.count(), 4)  # 1 + 2 + 1 steps across 3 problems

        activity_item = LessonItem.objects.get(pk=activity_item_id)
        self.assertEqual(activity_item.module, module)
        self.assertEqual(activity_item.type, 'activity')
        self.assertEqual(activity_item.status, 'published')
        self.assertTrue(activity_item.ai_generated)
        self.assertEqual(activity_item.reviewed_by, self.teacher)
        self.assertEqual(activity_item.quest, quest)

        # 5. Enrolled student runs the module activity, uses a teacher-approved static hint WITHOUT calling Gemini, and completes all 3 problems!
        self.student.current_xp = 20
        self.student.save(update_fields=['current_xp'])
        mock_live_hint.side_effect = AssertionError('Gemini generate_hint should not be called when static teacher-approved hint exists!')

        self.client.force_authenticate(self.student)
        start_res = self.client.post(
            f'/api/v1/quests/{quest_id}/start/',
            {'completion_item_id': activity_item_id},
            format='json',
        )
        self.assertEqual(start_res.status_code, 200)
        attempt_id = start_res.data['attempt_id']

        problems = list(quest.problems.all().prefetch_related('steps'))
        triangle_prob = next(p for p in problems if 'triangle' in p.text)
        quad_prob = next(p for p in problems if 'quadrilateral' in p.text)
        hex_prob = next(p for p in problems if 'hexagon' in p.text)
        first_step = triangle_prob.steps.order_by('step_order').first()

        hint_res = self.client.post(
            '/api/v1/rag/generate-hint/',
            {
                'step_id': str(first_step.pk),
                'attempt_id': attempt_id,
                'completion_item_id': activity_item_id,
                'event_id': str(uuid4()),
            },
            format='json',
        )
        self.assertEqual(hint_res.status_code, 201)
        self.assertEqual(hint_res.data['hint_text'], 'Use (n - 2) * 180 where n = 3.')
        self.assertEqual(hint_res.data['current_xp'], 18)

        ordered_pairs = [
            (triangle_prob, ['180']),
            (quad_prob, ['2', '360']),
            (hex_prob, ['120']),
        ]
        last_submission = None
        for prob, step_answers in ordered_pairs:
            steps = list(prob.steps.order_by('step_order', 'pk'))
            for step_obj, ans in zip(steps, step_answers):
                last_submission = self.client.post(
                    '/api/v1/bkt/interaction/',
                    {
                        'event_id': str(uuid4()),
                        'occurred_at': timezone.now().isoformat(),
                        'attempt_id': attempt_id,
                        'completion_item_id': activity_item_id,
                        'step_id': str(step_obj.pk),
                        'answer': ans,
                    },
                    format='json',
                )
                self.assertEqual(last_submission.status_code, 200)
                self.assertTrue(last_submission.data['is_correct'])

        self.assertTrue(last_submission.data['completion']['quest_complete'])

    def test_unified_review_summary_reopen_review_safe_link_activity_and_delete_guards(self):
        module = self.create_published_module('Module 3: Management & Linking')

        # 1. Unified Review Summary counts both pending AI quizzes and pending AI module lessons
        ai_lesson = LessonItem.objects.create(
            module=module,
            type='ai_lesson',
            status='pending_review',
            ai_generated=True,
            title='AI Draft: Pending Lesson',
            content={'text': 'Pending lesson body'},
            order=1,
        )
        from sinag_core.models import LessonTemplate
        tpl = LessonTemplate.objects.create(
            created_by=self.teacher,
            target_class=self.classroom,
            skill=self.skill,
            tier='low_confidence',
            content_payload={
                'quest_name': 'Pending Quiz',
                'problem_text': '4 + 4 = ?',
                'steps': [{'instruction': 'Add', 'answer_plain': '8', 'regex': '8', 'step_type': 'text_input'}],
            },
        )
        LessonReviewQueue.objects.create(template=tpl, skill=self.skill, tier='low_confidence', status='pending')

        self.client.force_authenticate(self.teacher)
        summary = self.client.get('/api/v1/teacher/review-queue/summary/').data
        self.assertEqual(summary['pending_quizzes'], 1)
        self.assertEqual(summary['pending_lessons'], 1)
        self.assertEqual(summary['total_pending'], 2)
        self.assertEqual(summary['lesson_items'][0]['id'], str(ai_lesson.pk))
        self.assertEqual(summary['lesson_items'][0]['module_title'], module.title)

        # 2. Rejecting an AI lesson and reopening it for review works cleanly
        self.assertEqual(self.client.delete(f'/api/v1/items/{ai_lesson.pk}/reject/').status_code, 200)
        ai_lesson.refresh_from_db()
        self.assertEqual(ai_lesson.status, 'rejected')
        self.assertEqual(self.client.patch(f'/api/v1/items/{ai_lesson.pk}/reopen-review/').status_code, 200)
        ai_lesson.refresh_from_db()
        self.assertEqual(ai_lesson.status, 'pending_review')

        # 3. Safe `link-activity` clones shared library quests with static hints and blocks foreign quests
        shared_quest = QuestLine.objects.create(
            skill=self.skill,
            name='Official Shared DepEd Quiz',
            is_shared=True,
        )
        shared_prob = Problem.objects.create(quest=shared_quest, text='5 + 7 = ?', is_generated=False)
        shared_step = ScaffoldedStep.objects.create(
            problem=shared_prob,
            skill=self.skill,
            step_order=1,
            instruction='Compute 5 + 7',
            step_type='text_input',
            expected_regex='12',
            expected_display='12',
            xp_reward=10,
        )
        Hint.objects.create(step=shared_step, student=None, attempt=None, hint_text='Add 5 and 7.', hint_order=1, xp_cost=2)

        link_res = self.client.post(
            f'/api/v1/modules/{module.pk}/link-activity/',
            {'quest_id': str(shared_quest.pk), 'title': 'Activity: Official Shared Quiz'},
            format='json',
        )
        self.assertEqual(link_res.status_code, 201)
        linked_quest_id = link_res.data['quest_id']
        self.assertIsNotNone(linked_quest_id)
        self.assertNotEqual(str(linked_quest_id), str(shared_quest.pk))
        cloned_quest = QuestLine.objects.get(pk=linked_quest_id)
        self.assertFalse(cloned_quest.is_shared)
        self.assertEqual(cloned_quest.assigned_class, self.classroom)
        self.assertEqual(Hint.objects.filter(step__problem__quest=cloned_quest, student__isnull=True).count(), 1)
        # Original shared quest remains available in educational-quests for homework assignment
        avail_ids = [q['id'] for q in self.client.get(f'/api/v1/classes/{self.classroom.pk}/educational-quests/').data['available']]
        self.assertIn(str(shared_quest.pk), avail_ids)

        # Foreign teacher's private quest cannot be linked
        foreign_quest = QuestLine.objects.create(
            skill=self.skill,
            name='Other Teacher Private Quiz',
            created_by=self.other_teacher,
            is_shared=False,
        )
        foreign_prob = Problem.objects.create(quest=foreign_quest, text='1 + 2 = ?')
        ScaffoldedStep.objects.create(problem=foreign_prob, skill=self.skill, step_order=1, expected_regex='3', xp_reward=10)
        self.assertEqual(
            self.client.post(f'/api/v1/modules/{module.pk}/link-activity/', {'quest_id': str(foreign_quest.pk)}, format='json').status_code,
            403,
        )

        # 4. Student-progress deletion guards protect items & modules with student records
        unused_note = LessonItem.objects.create(
            module=module, type='note', status='draft', title='Scratch Note', content={'text': 'Temp'}, order=5
        )
        self.assertEqual(self.client.delete(f'/api/v1/items/{unused_note.pk}/').status_code, 204)

        tracked_note = LessonItem.objects.create(
            module=module, type='note', status='published', title='Completed Note', content={'text': 'Read by student'}, order=6
        )
        LessonItemProgress.objects.create(student=self.student, item=tracked_note)
        self.assertEqual(self.client.delete(f'/api/v1/items/{tracked_note.pk}/').status_code, 400)
        self.assertEqual(self.client.delete(f'/api/v1/modules/{module.pk}/').status_code, 400)
        self.assertTrue(LessonItem.objects.filter(pk=tracked_note.pk).exists())
        self.assertTrue(LessonModule.objects.filter(pk=module.pk).exists())

        # Empty unused module CAN be deleted cleanly
        empty_mod = LessonModule.objects.create(
            class_ref=self.classroom, skill=self.skill, title='Unused Module', order=9, is_published=False
        )
        self.assertEqual(self.client.delete(f'/api/v1/modules/{empty_mod.pk}/').status_code, 204)

    @patch.dict('os.environ', {'AZURE_OPENAI_API_KEY': '', 'OPENROUTER_API_KEY': ''})
    @patch('rag_engine.utils.client')
    def test_rag_utils_refine_parsers_and_remediation_single_problem_guard(self, mock_client_fn):
        doc = CurriculumDocument.objects.create(
            source_filename='DepEd_MATATAG_G7.txt',
            grade_level=str(self.skill.grade_level),
            domain=self.skill.domain or '',
            chunk_index=0,
            content='Official MATATAG polygon interior angle competency reference.',
        )
        vec = [1.0] + [0.0] * 767
        DocumentEmbedding.objects.create(document=doc, embedding_vector=vec, model_version='gemini-embedding-2')

        fake_ai = MagicMock()
        fake_ai.models.embed_content.return_value = SimpleNamespace(embeddings=[SimpleNamespace(values=vec)])
        fake_ai.models.generate_content.return_value = SimpleNamespace(
            text=json.dumps({
                'title': 'Refined Polygon Lesson',
                'text': '## Objectives\nRefined MATATAG content.',
                'change_summary': 'Clarified objectives.',
            }),
            usage_metadata=SimpleNamespace(prompt_token_count=50, candidates_token_count=30, total_token_count=80),
        )
        mock_client_fn.return_value = fake_ai

        lesson_out = refine_module_lesson_draft(
            self.skill.name,
            'Old Title',
            'Old Body',
            'Clarify objectives',
            grade_level=self.skill.grade_level,
            domain=self.skill.domain or '',
        )
        self.assertEqual(lesson_out['title'], 'Refined Polygon Lesson')
        self.assertEqual(lesson_out['change_summary'], 'Clarified objectives.')

        # Remediation single_problem_only rejects multi-problem AI responses
        fake_ai.models.generate_content.return_value = SimpleNamespace(
            text=json.dumps({
                'change_summary': 'Tried adding two problems',
                'quiz': {
                    'quest_name': 'Two Problems',
                    'problems': [
                        {'problem_text': '1 + 1 = ?', 'steps': [{'instruction': 'Add', 'step_type': 'text_input', 'answer_plain': '2'}]},
                        {'problem_text': '2 + 2 = ?', 'steps': [{'instruction': 'Add', 'step_type': 'text_input', 'answer_plain': '4'}]},
                    ],
                },
            }),
            usage_metadata=SimpleNamespace(prompt_token_count=50, candidates_token_count=30, total_token_count=80),
        )
        with self.assertRaises(ValueError):
            refine_quiz_draft(
                self.skill.name,
                {'quest_name': 'Remediation', 'problem_text': '1 + 1 = ?', 'steps': [{'answer_plain': '2'}]},
                'Add another question',
                grade_level=self.skill.grade_level,
                domain=self.skill.domain or '',
                single_problem_only=True,
            )

    @patch('rag_engine.utils.generate_module_lesson_draft')
    @patch('rag_engine.views.generate_quiz_item')
    def test_approving_ai_lesson_or_quiz_in_draft_module_auto_publishes_parent_module(
        self, mock_gen_quiz, mock_gen_lesson
    ):
        draft_module = LessonModule.objects.create(
            class_ref=self.classroom,
            skill=self.skill,
            title='Custom Teacher Module',
            order=5,
            is_published=False,
        )
        mock_gen_lesson.return_value = GeneratedText(
            '## Polynomial Operations\nStep-by-step worked lesson.',
            {'chunk_ids': ['c1'], 'generation_model': 'gemini-2.5-flash'},
        )
        self.client.force_authenticate(self.teacher)
        gen_res = self.client.post(
            '/api/v1/rag/generate-module-lesson/',
            {'module_id': str(draft_module.pk), 'focus_context': 'Polynomial operations'},
            format='json',
        )
        self.assertEqual(gen_res.status_code, 201)
        item_id = gen_res.data['id']

        approve_res = self.client.patch(f'/api/v1/items/{item_id}/approve/', {}, format='json')
        self.assertEqual(approve_res.status_code, 200, approve_res.data)
        self.assertTrue(approve_res.data['module_published'])
        draft_module.refresh_from_db()
        self.assertTrue(draft_module.is_published)

        # Student immediately sees the module and approved AI lesson in my-lesson-modules, student-summary, and /items/<id>/.
        self.client.force_authenticate(self.student)
        live_items = self.student_module_items(draft_module)
        self.assertEqual([row['id'] for row in live_items], [item_id])
        summary_res = self.client.get(f'/api/v1/modules/{draft_module.pk}/student-summary/')
        self.assertEqual(summary_res.status_code, 200, summary_res.data)
        self.assertEqual([row['id'] for row in summary_res.data['items']], [item_id])
        item_res = self.client.get(f'/api/v1/items/{item_id}/')
        self.assertEqual(item_res.status_code, 200, item_res.data)

        # Same guarantee for an AI Quiz draft targeted at a second draft module.
        draft_quiz_module = LessonModule.objects.create(
            class_ref=self.classroom,
            skill=self.skill,
            title='Custom Quiz Module',
            order=6,
            is_published=False,
        )
        mock_gen_quiz.return_value = GeneratedQuiz({
            'quest_name': 'Polynomial Check',
            'problems': [{
                'problem_text': 'Simplify 2x + 3x.',
                'steps': [{
                    'instruction': 'Combine like terms.',
                    'step_type': 'multiple_choice',
                    'options': ['5x', '6x', '5x^2', 'x'],
                    'answer_plain': '5x',
                }],
            }],
        }, {'chunk_ids': ['c1']})
        self.client.force_authenticate(self.teacher)
        q_gen = self.client.post(
            '/api/v1/rag/generate-quiz/',
            {'module_id': str(draft_quiz_module.pk), 'question_count': 1},
            format='json',
        )
        self.assertEqual(q_gen.status_code, 201, q_gen.data)
        q_approve = self.client.post(f"/api/v1/teacher/review-queue/{q_gen.data['queue_id']}/approve/")
        self.assertEqual(q_approve.status_code, 200, q_approve.data)
        draft_quiz_module.refresh_from_db()
        self.assertTrue(draft_quiz_module.is_published)
        self.client.force_authenticate(self.student)
        # Teacher-generated AI quizzes stay excluded from the student Skill Tree modules (non-BKT Homework/Library only).
        self.assertEqual(len(self.student_module_items(draft_quiz_module)), 0)

    @patch('rag_engine.utils.generate_module_lesson_draft')
    def test_reading_ai_lesson_is_accessible_before_previous_topic_mastered_while_quiz_stays_locked(
        self, mock_gen_lesson
    ):
        from sinag_core.models import Skill

        next_skill = Skill.objects.create(
            name='Polynomial Operations',
            grade_level=self.classroom.grade_level,
            term_number=1,
        )
        next_module = LessonModule.objects.create(
            class_ref=self.classroom,
            skill=next_skill,
            title='Polynomial Operations',
            order=2,
            is_published=True,
        )
        next_quest = QuestLine.objects.create(
            skill=next_skill,
            name='Polynomial Operations Quiz',
            assigned_class=self.classroom,
        )
        next_problem = Problem.objects.create(quest=next_quest, text='Simplify 2x + 3x.')
        ScaffoldedStep.objects.create(
            problem=next_problem,
            skill=next_skill,
            step_order=1,
            expected_regex='5x',
        )
        quiz_item = LessonItem.objects.create(
            module=next_module,
            type='activity',
            status='published',
            title='Polynomial Operations Quiz',
            quest=next_quest,
            order=2,
        )

        mock_gen_lesson.return_value = GeneratedText(
            '## Polynomial Operations\nCombine like terms cleanly.',
            {'chunk_ids': ['c1'], 'generation_model': 'gemini-2.5-flash'},
        )
        self.client.force_authenticate(self.teacher)
        gen = self.client.post(
            '/api/v1/rag/generate-module-lesson/',
            {'module_id': str(next_module.pk)},
            format='json',
        )
        self.assertEqual(gen.status_code, 201, gen.data)
        ai_item_id = gen.data['id']
        self.assertEqual(
            self.client.patch(f'/api/v1/items/{ai_item_id}/approve/', {}, format='json').status_code,
            200,
        )

        # Student has NOT mastered topic 1 yet:
        # - Next module & quiz stay progression-locked
        # - Published AI reading lesson is readable & completable immediately
        self.client.force_authenticate(self.student)
        curriculum = self.client.get('/api/v1/classes/my-lesson-modules/').data
        mod_row = next(m for m in curriculum['modules'] if m['id'] == str(next_module.pk))
        self.assertTrue(mod_row['is_locked'])
        self.assertEqual(mod_row['lock_reason'], 'previous_topic_not_mastered')
        ai_preview = next(i for i in mod_row['locked_items'] if i['id'] == ai_item_id)
        quiz_preview = next(i for i in mod_row['locked_items'] if i['id'] == str(quiz_item.pk))
        self.assertFalse(ai_preview['is_locked'])
        self.assertTrue(ai_preview.get('readable_while_locked'))
        self.assertTrue(quiz_preview['is_locked'])

        # Reading lesson endpoint & completion succeed; quiz remains 403 locked
        read_res = self.client.get(f'/api/v1/items/{ai_item_id}/')
        self.assertEqual(read_res.status_code, 200, read_res.data)
        self.assertIn('Combine like terms cleanly.', read_res.data['content']['text'])
        complete_res = self.client.post(f'/api/v1/items/{ai_item_id}/complete/')
        self.assertEqual(complete_res.status_code, 201, complete_res.data)
        quiz_start = self.client.post(
            f'/api/v1/quests/{next_quest.pk}/start/',
            {'completion_item_id': str(quiz_item.pk)},
            format='json',
        )
        self.assertEqual(quiz_start.status_code, 403)
        self.assertEqual(quiz_start.data['code'], 'previous_topic_not_mastered')

        # Explicitly locking the term still locks the AI reading lesson too
        self.classroom.term1_locked = True
        self.classroom.save(update_fields=['term1_locked'])
        locked_read = self.client.get(f'/api/v1/items/{ai_item_id}/')
        self.assertEqual(locked_read.status_code, 403)
        self.assertEqual(locked_read.data['code'], 'term_locked')
