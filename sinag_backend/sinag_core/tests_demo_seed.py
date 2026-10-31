import io
import json
from django.core.management import call_command
from django.test import TestCase

from bkt_engine.utils import effective_guess_probability, predict_correct_probability
from sinag_core.models import (
    Class, Enrollment, Interaction, LessonItem, LessonItemProgress,
    LessonModule, Problem, QuestLine, ScaffoldedStep, School, SinagUser, Skill,
)


class DemoAccountSeedTests(TestCase):
    def test_seed_creates_usable_accounts_and_can_run_again(self):
        call_command('seed_demo_accounts', verbosity=0)
        school = School.objects.get(school_code='DEMOAUTH')
        app_admin = SinagUser.objects.get(username='appadmin')
        school_admin = SinagUser.objects.get(username='demo_schooladmin')
        teacher = SinagUser.objects.get(username='edu-990001')
        student = SinagUser.objects.get(username='LRN-999999998795')

        self.assertTrue(app_admin.is_superuser)
        self.assertIsNone(app_admin.school)
        self.assertEqual(school_admin.school, school)
        self.assertEqual(teacher.role, 'teacher')
        self.assertEqual(student.role, 'student')
        self.assertTrue(all(user.has_usable_password() for user in (app_admin, school_admin, teacher, student)))
        classroom = Class.objects.get(invite_code='7LXUWO')
        self.assertEqual(classroom.teacher, teacher)
        self.assertTrue(Enrollment.objects.filter(enrolled_class=classroom, student=student).exists())

        passwords = {user.username: user.password for user in (app_admin, school_admin, teacher, student)}
        call_command('seed_demo_accounts', verbosity=0)
        self.assertEqual(SinagUser.objects.filter(username__in=passwords).count(), 4)
        self.assertEqual(Enrollment.objects.filter(enrolled_class=classroom, student=student).count(), 1)
        for username, password_hash in passwords.items():
            self.assertEqual(SinagUser.objects.get(username=username).password, password_hash)


class CurriculumShowcaseAndBktEvaluationTests(TestCase):
    def test_prepare_curriculum_showcase_dry_run_and_apply_without_fabricating_skills(self):
        call_command('seed_demo_accounts', verbosity=0)
        real_skill = Skill.objects.create(name='Factoring Quadratics', grade_level=8, term_number=3, domain='')
        real_quest = QuestLine.objects.create(skill=real_skill, name='The Quadratic Quest', is_shared=True)
        prob = Problem.objects.create(quest=real_quest, text='Factor x^2 + 5x + 6')
        step = ScaffoldedStep.objects.create(
            problem=prob,
            skill=real_skill,
            step_order=1,
            expected_regex='(x+2)(x+3)',
            expected_display='',
        )
        test_skill = Skill.objects.create(name='Master Test Skill', grade_level=7, term_number=1, domain='')
        test_quest = QuestLine.objects.create(skill=test_skill, name='Test Quest', is_shared=True)

        # Dry run does not persist changes
        out = io.StringIO()
        call_command('prepare_curriculum_showcase', '--json', stdout=out)
        dry_report = json.loads(out.getvalue())
        self.assertEqual(dry_report['mode'], 'dry_run')
        self.assertEqual(dry_report['review_text_backfill']['backfilled'], 1)
        self.assertEqual(dry_report['review_text_backfill']['repaired_unescaped_regex'], 1)
        self.assertEqual(dry_report['existing_skill_domains']['updated'], ['Factoring Quadratics'])
        step.refresh_from_db()
        self.assertEqual(step.expected_display, '')
        real_skill.refresh_from_db()
        self.assertEqual(real_skill.domain, '')

        # Apply persists review-text backfill, test skill isolation, and domain alignment without inventing new skills
        out_apply = io.StringIO()
        call_command('prepare_curriculum_showcase', '--apply', '--json', stdout=out_apply)
        apply_report = json.loads(out_apply.getvalue())
        self.assertEqual(apply_report['mode'], 'apply')
        step.refresh_from_db()
        self.assertEqual(step.expected_display, '(x+2)(x+3)')
        test_quest.refresh_from_db()
        self.assertFalse(test_quest.is_shared)
        real_skill.refresh_from_db()
        self.assertEqual(real_skill.domain, 'Number and Algebra')
        self.assertEqual(Skill.objects.count(), 2)

        # Verify audit_answer_patterns passes with 0 missing review texts
        audit_out = io.StringIO()
        call_command('audit_answer_patterns', stdout=audit_out)
        self.assertIn('0 blocking issues; 0 missing answer-review texts', audit_out.getvalue())

        # Verify --seed-official-bow aligns existing skills to DepEd 3-Term BOW and seeds the 9 official BOW skills
        bow_out = io.StringIO()
        call_command('prepare_curriculum_showcase', '--seed-official-bow', '--apply', '--json', stdout=bow_out)
        bow_report = json.loads(bow_out.getvalue())
        self.assertEqual(len(bow_report['official_bow']['created_skills']), 9)
        self.assertEqual(len(bow_report['official_bow']['created_quests']), 9)
        real_skill.refresh_from_db()
        self.assertEqual(real_skill.term_number, 1)
        self.assertEqual(real_skill.deped_code, 'MAT8-T1-NA-W3')

        audit_bow = io.StringIO()
        call_command('audit_answer_patterns', stdout=audit_bow)
        self.assertIn('0 blocking issues; 0 missing answer-review texts', audit_bow.getvalue())

    def test_bkt_evaluation_and_step_type_calibration(self):
        self.assertEqual(effective_guess_probability(0.10, 'text_input'), 0.10)
        self.assertEqual(effective_guess_probability(0.10, 'multiple_choice', ['A', 'B', 'C', 'D']), 0.25)
        self.assertAlmostEqual(predict_correct_probability(0.50, 0.10, 0.10), 0.50, places=4)

        student = SinagUser.objects.create_user(username='bkt-eval-student', role='student')
        skill = Skill.objects.create(name='Fractions', grade_level=7, term_number=1, domain='Number and Algebra')
        quest = QuestLine.objects.create(skill=skill, name='Eval Quest', is_shared=True)
        prob = Problem.objects.create(quest=quest, text='Select 1/2 + 1/4')
        step = ScaffoldedStep.objects.create(
            problem=prob,
            skill=skill,
            step_order=1,
            step_type='multiple_choice',
            options=['1/4', '2/4', '3/4', '1'],
            expected_regex='3/4',
            expected_display='3/4',
        )
        Interaction.objects.create(
            user=student,
            step=step,
            is_correct=False,
            submission_index=1,
            mastery_eligible=True,
            mastery_before=0.50,
            mastery_after=0.19,
            mastery_parameters={'p_t': 0.10, 'p_s': 0.10, 'p_g': 0.10},
        )
        Interaction.objects.create(
            user=student,
            step=step,
            is_correct=True,
            submission_index=2,
            mastery_eligible=True,
            mastery_before=0.60,
            mastery_after=0.96,
            mastery_parameters={'p_t': 0.10, 'p_s': 0.10, 'p_g': 0.10},
        )

        out = io.StringIO()
        call_command('evaluate_bkt_metrics', '--json', stdout=out)
        report = json.loads(out.getvalue())
        self.assertEqual(report['total_eligible_interactions'], 2)
        self.assertEqual(report['baseline_bkt']['auc_roc'], 1.0)
        self.assertIsNotNone(report['baseline_bkt']['brier_score'])
        self.assertEqual(report['mastery_progression']['mastery_attainment_rate'], 1.0)


class DepEdStarterModulesAndAutoPreloadTests(TestCase):
    def _seed_all_13_official_bow_skills(self):
        Skill.objects.create(name='Angles & Parallel Lines', grade_level=7, term_number=1, domain='Measurement and Geometry')
        Skill.objects.create(name='Fractions', grade_level=7, term_number=1, domain='Number and Algebra')
        Skill.objects.create(name='Isolating Variables', grade_level=7, term_number=2, domain='Number and Algebra')
        Skill.objects.create(name='Factoring Quadratics', grade_level=8, term_number=3, domain='Number and Algebra')
        call_command(
            'prepare_curriculum_showcase',
            '--seed-official-bow',
            '--apply',
            stdout=io.StringIO(),
        )
        self.assertEqual(Skill.objects.filter(deped_code__startswith='MAT').count(), 13)

    def test_class_create_auto_preloads_in_app_deped_modules_and_student_flow(self):
        from django.utils import timezone
        from rest_framework.test import APIClient
        from api.access import require_teacher_quest_access

        self._seed_all_13_official_bow_skills()
        school = School.objects.create(name='DepEd Test High School', school_code='DEPEDHS')
        teacher = SinagUser.objects.create_user(
            username='edu-deped-t1',
            password='Password123!',
            role='teacher',
            school=school,
            assigned_grade_levels=[7, 8, 9, 10],
        )
        student = SinagUser.objects.create_user(
            username='LRN-123456789012',
            password='Password123!',
            role='student',
            school=school,
        )

        teacher_client = APIClient()
        teacher_client.force_authenticate(user=teacher)

        expected_counts = {7: 4, 8: 3, 9: 3, 10: 3}
        created_classes = {}
        for grade, expected_mod_count in expected_counts.items():
            res = teacher_client.post(
                '/api/v1/classes/',
                {'name': f'Section G{grade}', 'grade_level': grade},
                format='json',
            )
            self.assertEqual(res.status_code, 201, res.content)
            cls_obj = Class.objects.get(id=res.data['id'])
            created_classes[grade] = cls_obj
            modules = list(cls_obj.modules.order_by('order'))
            self.assertEqual(len(modules), expected_mod_count)
            for mod in modules:
                self.assertTrue(mod.is_published)
                items = list(mod.items.order_by('order'))
                self.assertEqual([it.type for it in items], ['note', 'poll', 'activity'])
                self.assertTrue(all(it.status == 'published' for it in items))
                self.assertNotIn('http://', items[0].content.get('text', ''))
                self.assertNotIn('https://', items[0].content.get('text', ''))
                self.assertEqual(len(items[1].content.get('options', [])), 4)
                quest = items[2].quest
                self.assertIsNotNone(quest)
                self.assertFalse(quest.is_shared)
                self.assertEqual(quest.created_by, teacher)
                self.assertEqual(quest.assigned_class, cls_obj)
                require_teacher_quest_access(teacher, quest)
                self.assertEqual(quest.problems.count(), 5)
                steps = ScaffoldedStep.objects.filter(problem__quest=quest)
                self.assertEqual(steps.count(), 6)
                for step in steps:
                    self.assertEqual(step.hints.filter(student__isnull=True).count(), 2)

        # End-to-end student in-app flow on Grade 8 Term 1 module
        g8_class = created_classes[8]
        student_client = APIClient()
        student_client.force_authenticate(user=student)

        join_res = student_client.post(
            '/api/v1/classes/join/',
            {'invite_code': g8_class.invite_code},
            format='json',
        )
        self.assertEqual(join_res.status_code, 201, join_res.content)

        list_res = student_client.get('/api/v1/classes/my-lesson-modules/')
        self.assertEqual(list_res.status_code, 200, list_res.content)
        self.assertEqual(len(list_res.data['modules']), 3)
        term1_mod = list_res.data['modules'][0]
        self.assertFalse(term1_mod['is_locked'])
        self.assertEqual([i['type'] for i in term1_mod['items']], ['note', 'poll', 'activity'])

        note_id = term1_mod['items'][0]['id']
        poll_id = term1_mod['items'][1]['id']
        activity_item = term1_mod['items'][2]
        activity_id = activity_item['id']
        quest_id = activity_item['quest_id']

        # 1. Read and complete in-app note
        note_detail = student_client.get(f'/api/v1/items/{note_id}/')
        self.assertEqual(note_detail.status_code, 200)
        self.assertIn('CO_Q1_Mathematics8_Module1B', note_detail.data['content']['slm_source'])
        self.assertEqual(note_detail.data['content']['deped_code'], 'MAT8-T1-NA-W3')
        note_done = student_client.post(f'/api/v1/items/{note_id}/complete/', {}, format='json')
        self.assertEqual(note_done.status_code, 201, note_done.content)

        # 2. Submit in-app poll response
        poll_done = student_client.post(
            f'/api/v1/items/{poll_id}/poll-response/',
            {'choice': 'opt_0'},
            format='json',
        )
        self.assertEqual(poll_done.status_code, 200, poll_done.content)
        self.assertEqual(poll_done.data['your_choice'], 'opt_0')

        # 3. Fetch, start, and complete 5-problem (6-step) DepEd SLM quiz in-app
        quest_detail = student_client.get(
            f'/api/v1/quests/{quest_id}/?completion_item_id={activity_id}'
        )
        self.assertEqual(quest_detail.status_code, 200, quest_detail.content)
        self.assertEqual(len(quest_detail.data['problems']), 5)

        start_res = student_client.post(
            f'/api/v1/quests/{quest_id}/start/',
            {'completion_item_id': activity_id},
            format='json',
        )
        self.assertEqual(start_res.status_code, 200, start_res.content)
        attempt_id = start_res.data['attempt_id']
        content_version = start_res.data['content_version']
        event_ids = start_res.data['event_ids']

        ordered_step_ids = [
            step_data['id']
            for prob_data in quest_detail.data['problems']
            for step_data in prob_data['steps']
        ]
        step_by_id = {
            str(s.id): s
            for s in ScaffoldedStep.objects.filter(problem__quest_id=quest_id)
        }
        self.assertEqual(len(ordered_step_ids), 6)
        for idx, step_id in enumerate(ordered_step_ids):
            step = step_by_id[str(step_id)]
            sub_res = student_client.post(
                '/api/v1/bkt/interaction/',
                {
                    'attempt_id': attempt_id,
                    'step_id': str(step.id),
                    'answer': step.expected_display,
                    'completion_item_id': activity_id,
                    'content_version': content_version,
                    'event_id': event_ids[idx],
                    'occurred_at': timezone.now().isoformat(),
                },
                format='json',
            )
            self.assertEqual(sub_res.status_code, 200, sub_res.content)
            self.assertTrue(sub_res.data['is_correct'])

        fin_res = student_client.post(
            f'/api/v1/quests/{quest_id}/finalize/',
            {'attempt_id': attempt_id},
            format='json',
        )
        self.assertEqual(fin_res.status_code, 200, fin_res.content)

        after_res = student_client.get('/api/v1/classes/my-lesson-modules/')
        self.assertTrue(after_res.data['modules'][0]['is_complete'])

    def test_seed_deped_class_modules_showcase_preserves_progress_and_passes_audit(self):
        self._seed_all_13_official_bow_skills()
        school = School.objects.create(name='Test School', school_code='TS123')
        teacher1 = SinagUser.objects.create_user(
            username='teacher1',
            password='Password123!',
            role='teacher',
            school=school,
            assigned_grade_levels=[7],
        )
        other_teacher = SinagUser.objects.create_user(
            username='edu-234460',
            password='Password123!',
            role='teacher',
            school=school,
        )
        master_teacher = SinagUser.objects.create_user(
            username='master_teacher',
            password='Password123!',
            role='teacher',
            school=school,
        )
        student = SinagUser.objects.create_user(
            username='g7-charity-student',
            password='Password123!',
            role='student',
            school=school,
        )

        # Simulate live teacher1 Grade 7 Charity class with 1 active module + 1 empty placeholder
        charity = Class.objects.create(
            teacher=teacher1,
            name='Charity',
            grade_level=7,
            invite_code='CHAR07',
            term1_locked=False,
            term2_locked=True,
            term3_locked=True,
        )
        Enrollment.objects.create(enrolled_class=charity, student=student)
        fractions_skill = Skill.objects.get(deped_code='MAT7-T1-NA-W7')
        iso_skill = Skill.objects.get(deped_code='MAT7-T3-NA-W3')
        quad_skill = Skill.objects.get(deped_code='MAT8-T1-NA-W3')

        preserved_mod = LessonModule.objects.create(
            class_ref=charity,
            skill=fractions_skill,
            title='Introduction',
            order=1,
            is_published=True,
        )
        preserved_note = LessonItem.objects.create(
            module=preserved_mod,
            type='note',
            status='published',
            title='Welcome Note',
            content={'text': 'Existing teacher note'},
            order=1,
        )
        LessonItemProgress.objects.create(student=student, item=preserved_note)

        empty_placeholder = LessonModule.objects.create(
            class_ref=charity,
            skill=iso_skill,
            title='Tesy',
            order=2,
            is_published=False,
        )

        # Simulate empty 0-problem shared quest 'Algebra Basics' and 1-problem 'The Quadratic Quest'
        empty_shared_quest = QuestLine.objects.create(
            skill=iso_skill,
            name='Algebra Basics',
            is_shared=True,
        )
        short_quad_quest = QuestLine.objects.create(
            skill=quad_skill,
            name='The Quadratic Quest',
            is_shared=True,
        )
        quad_prob = Problem.objects.create(quest=short_quad_quest, text='Factor x^2 + 5x + 6')
        ScaffoldedStep.objects.create(
            problem=quad_prob,
            skill=quad_skill,
            step_order=1,
            expected_regex=r'\(x\+2\)\(x\+3\)',
            expected_display='(x+2)(x+3)',
        )

        kamonggay = Class.objects.create(
            teacher=other_teacher,
            name='Kamonggay',
            grade_level=7,
            invite_code='KAMG07',
        )
        synthetic_cls = Class.objects.create(
            teacher=master_teacher,
            name='Master Test Class',
            grade_level=7,
            invite_code='MSTR07',
        )

        # 1. Dry-run makes zero database mutations
        dry_out = io.StringIO()
        call_command(
            'seed_deped_class_modules',
            '--showcase-teacher', 'teacher1',
            '--all-active-classes',
            '--json',
            stdout=dry_out,
        )
        dry_report = json.loads(dry_out.getvalue())
        self.assertEqual(dry_report['mode'], 'dry_run')
        self.assertEqual(Class.objects.filter(teacher=teacher1).count(), 1)
        self.assertTrue(LessonModule.objects.filter(id=empty_placeholder.id).exists())

        # 2. Apply provisions all 4 showcase grades, cleans empty placeholder, preserves student progress
        apply_out = io.StringIO()
        call_command(
            'seed_deped_class_modules',
            '--showcase-teacher', 'teacher1',
            '--all-active-classes',
            '--apply',
            '--json',
            stdout=apply_out,
        )
        apply_report = json.loads(apply_out.getvalue())
        self.assertEqual(apply_report['mode'], 'apply')

        teacher1.refresh_from_db()
        self.assertEqual(sorted(teacher1.assigned_grade_levels), [7, 8, 9, 10])
        t1_classes = list(Class.objects.filter(teacher=teacher1).order_by('grade_level'))
        self.assertEqual([c.grade_level for c in t1_classes], [7, 8, 9, 10])
        for cls_obj in t1_classes:
            self.assertFalse(cls_obj.term1_locked)
            self.assertFalse(cls_obj.term2_locked)
            self.assertFalse(cls_obj.term3_locked)

        # Preserved module + student progress untouched; empty placeholder removed
        self.assertTrue(LessonModule.objects.filter(id=preserved_mod.id).exists())
        self.assertFalse(LessonModule.objects.filter(id=empty_placeholder.id).exists())
        self.assertEqual(Enrollment.objects.filter(student=student).count(), 1)
        # Charity now has 1 preserved module + 4 official DepEd Grade 7 starter modules = 5 modules
        self.assertEqual(charity.modules.count(), 5)

        # Other active class provisioned; synthetic Master Test Class untouched
        self.assertEqual(kamonggay.modules.count(), 4)
        self.assertEqual(synthetic_cls.modules.count(), 0)

        # Shared Homework library quests: empty quest unshared, all 13 MAT* skills have >= 5 problems
        empty_shared_quest.refresh_from_db()
        self.assertFalse(empty_shared_quest.is_shared)
        for skill in Skill.objects.filter(deped_code__startswith='MAT'):
            shared_q = QuestLine.objects.filter(
                skill=skill,
                is_shared=True,
                created_by__isnull=True,
                lesson_items__isnull=True,
            ).first()
            self.assertIsNotNone(shared_q, f'Missing shared quest for {skill.deped_code}')
            self.assertGreaterEqual(shared_q.problems.count(), 5, f'Expected >=5 problems for {skill.deped_code}')

        # Answer-pattern audit passes cleanly
        audit_out = io.StringIO()
        call_command('audit_answer_patterns', stdout=audit_out)
        self.assertIn('0 blocking issues; 0 missing answer-review texts', audit_out.getvalue())

        # 3. Re-running --apply is idempotent
        rerun_out = io.StringIO()
        call_command(
            'seed_deped_class_modules',
            '--showcase-teacher', 'teacher1',
            '--all-active-classes',
            '--apply',
            '--json',
            stdout=rerun_out,
        )
        rerun_report = json.loads(rerun_out.getvalue())
        self.assertEqual(rerun_report['shared_quests']['created'], [])
        self.assertEqual(rerun_report['shared_quests']['upgraded'], [])
        for cls_summary in rerun_report['showcase_classes']:
            self.assertFalse(cls_summary['created_class'])
            self.assertEqual(cls_summary['modules_created'], [])
            self.assertEqual(cls_summary['items_created'], 0)
