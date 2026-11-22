"""Tests for opt-in server-side pagination, filtering, and backwards-compatibility on admin list APIs."""
from datetime import timedelta
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from sinag_core.models import (
    AdminInvitation,
    CurriculumDocument,
    Problem,
    QuestLine,
    ScaffoldedStep,
    School,
    SchoolApplication,
    SinagUser,
    Skill,
)


@override_settings(PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'])
class AdminPaginationTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.school = School.objects.create(name='Manila Science High School', school_code='305301', region='NCR')
        cls.other_school = School.objects.create(name='Quezon City Science HS', school_code='305302', region='NCR')

        cls.school_admin = SinagUser.objects.create_user(
            username='schooladmin',
            email='admin@mshs.edu.ph',
            password='Password123!',
            role='admin',
            school=cls.school,
            account_status=SinagUser.STATUS_ACTIVE,
        )
        cls.app_admin = SinagUser.objects.create_superuser(
            username='superadmin',
            email='super@sinag.ph',
            password='Password123!',
            role='admin',
        )

        # Create 5 students + 1 teacher in school
        for i in range(5):
            SinagUser.objects.create_user(
                username=f'stu{i}',
                first_name=f'Student{i}',
                last_name='Cruz',
                email=f'stu{i}@mshs.edu.ph',
                password='Password123!',
                role='student',
                student_id_number=f'10000000000{i}',
                school=cls.school,
                account_status=SinagUser.STATUS_PENDING if i == 0 else SinagUser.STATUS_ACTIVE,
            )
        SinagUser.objects.create_user(
            username='teach1',
            first_name='Ana',
            last_name='Reyes',
            email='ana@mshs.edu.ph',
            password='Password123!',
            role='teacher',
            school=cls.school,
            account_status=SinagUser.STATUS_ACTIVE,
        )

        # Create 4 shared problems across grades 7 and 8
        skill7 = Skill.objects.create(name='Fractions', grade_level=7, domain='Number and Algebra', term_number=1)
        skill8 = Skill.objects.create(name='Factoring', grade_level=8, domain='Number and Algebra', term_number=1)
        quest7 = QuestLine.objects.create(name='Fractions Quest', skill=skill7, is_shared=True)
        quest8 = QuestLine.objects.create(name='Factoring Quest', skill=skill8, is_shared=True)
        for idx in range(3):
            p = Problem.objects.create(quest=quest7, text=f'Add fraction problem {idx}', is_generated=(idx == 2))
            ScaffoldedStep.objects.create(problem=p, skill=skill7, step_order=1, expected_regex='1/2', xp_reward=10)
        p8 = Problem.objects.create(quest=quest8, text='Factor x^2 - 9', is_generated=False)
        ScaffoldedStep.objects.create(problem=p8, skill=skill8, step_order=1, expected_regex='(x-3)(x+3)', xp_reward=15)

        # Create 3 curriculum documents (multiple chunks each)
        for chunk_idx in range(3):
            CurriculumDocument.objects.create(
                source_filename='DepEd_G7_NA.txt', grade_level='7', domain='Number and Algebra',
                chunk_index=chunk_idx, content=f'G7 NA chunk {chunk_idx}',
            )
        for chunk_idx in range(2):
            CurriculumDocument.objects.create(
                source_filename='DepEd_G8_MG.txt', grade_level='8', domain='Measurement and Geometry',
                chunk_index=chunk_idx, content=f'G8 MG chunk {chunk_idx}',
            )
        CurriculumDocument.objects.create(
            source_filename='OpenStax_G7_DP.txt', grade_level='7', domain='Data and Probability',
            chunk_index=0, content='G7 DP chunk 0',
        )

        # Create school applications, invitations, and an onboarded school admin
        now = timezone.now()
        for i in range(4):
            SchoolApplication.objects.create(
                id=f'app{i}',
                school_name=f'DepEd School {i}',
                school_code=f'30000{i}',
                region='NCR',
                division='Manila',
                contact_first_name='Juan',
                contact_last_name=f'DelaCruz{i}',
                contact_name=f'Juan DelaCruz{i}',
                contact_role='Principal',
                email=f'principal{i}@deped.gov.ph',
                status='pending_review' if i < 3 else 'invited',
            )
        AdminInvitation.objects.create(
            school=cls.school, school_name=cls.school.name, email='admin@mshs.edu.ph',
            token_hash='h1', expires_at=now + timedelta(hours=48), used_at=now, created_by=cls.app_admin,
        )
        AdminInvitation.objects.create(
            school_name='Pending HS', email='pend@deped.gov.ph',
            token_hash='h2', expires_at=now + timedelta(hours=48), created_by=cls.app_admin,
        )
        AdminInvitation.objects.create(
            school_name='Expired HS', email='exp@deped.gov.ph',
            token_hash='h3', expires_at=now - timedelta(hours=2), created_by=cls.app_admin,
        )

    def test_users_backwards_compat_and_pagination(self):
        self.client.force_authenticate(self.school_admin)
        legacy = self.client.get('/api/v1/admin/users/')
        self.assertEqual(legacy.status_code, 200)
        self.assertIsInstance(legacy.data, list)
        self.assertEqual(len(legacy.data), 6)

        paginated = self.client.get('/api/v1/admin/users/?page=1&page_size=2&sort=full_name&dir=asc')
        self.assertEqual(paginated.status_code, 200)
        self.assertEqual(len(paginated.data['results']), 2)
        self.assertEqual(paginated.data['total'], 6)
        self.assertEqual(paginated.data['total_pages'], 3)
        self.assertEqual(paginated.data['summary'], {'total': 6, 'students': 5, 'teachers': 1, 'pending': 1})

        # Out-of-range page clamps cleanly to last page
        clamped = self.client.get('/api/v1/admin/users/?page=99&page_size=2')
        self.assertEqual(clamped.data['page'], 3)
        self.assertEqual(len(clamped.data['results']), 2)

    def test_question_bank_backwards_compat_and_pagination(self):
        self.client.force_authenticate(self.school_admin)
        legacy = self.client.get('/api/v1/admin/problems/')
        self.assertEqual(legacy.status_code, 200)
        self.assertIsInstance(legacy.data, list)
        self.assertEqual(len(legacy.data), 4)

        p1 = self.client.get('/api/v1/admin/problems/?page=1&page_size=2&grade=7')
        self.assertEqual(p1.status_code, 200)
        self.assertEqual(p1.data['total'], 3)
        self.assertEqual(p1.data['total_pages'], 2)
        self.assertEqual(len(p1.data['results']), 2)
        self.assertEqual(p1.data['summary']['total_all'], 4)

        ai_only = self.client.get('/api/v1/admin/problems/?page=1&page_size=10&source=AI')
        self.assertEqual(ai_only.data['total'], 1)
        self.assertTrue(ai_only.data['results'][0]['is_generated'])

    def test_curriculum_grouped_and_paginated(self):
        self.client.force_authenticate(self.school_admin)
        # Set distinct upload timestamps so newest/oldest ordering is deterministic
        base_time = timezone.now()
        CurriculumDocument.objects.filter(source_filename='DepEd_G7_NA.txt').update(uploaded_at=base_time - timedelta(hours=3))
        CurriculumDocument.objects.filter(source_filename='DepEd_G8_MG.txt').update(uploaded_at=base_time - timedelta(hours=1))
        CurriculumDocument.objects.filter(source_filename='OpenStax_G7_DP.txt').update(uploaded_at=base_time)

        legacy = self.client.get('/api/v1/admin/curriculum/')
        self.assertEqual(legacy.status_code, 200)
        self.assertIsInstance(legacy.data, list)
        self.assertEqual(len(legacy.data), 3)
        # Default sort is newest uploaded first
        self.assertEqual(
            [d['filename'] for d in legacy.data],
            ['OpenStax_G7_DP.txt', 'DepEd_G8_MG.txt', 'DepEd_G7_NA.txt'],
        )

        oldest = self.client.get('/api/v1/admin/curriculum/?sort=oldest')
        self.assertEqual(
            [d['filename'] for d in oldest.data],
            ['DepEd_G7_NA.txt', 'DepEd_G8_MG.txt', 'OpenStax_G7_DP.txt'],
        )

        p1 = self.client.get('/api/v1/admin/curriculum/?page=1&page_size=1&grade=7&sort=newest')
        self.assertEqual(p1.status_code, 200)
        self.assertEqual(p1.data['total'], 2)
        self.assertEqual(p1.data['total_pages'], 2)
        self.assertEqual(len(p1.data['results']), 1)
        self.assertEqual(p1.data['results'][0]['filename'], 'OpenStax_G7_DP.txt')
        self.assertEqual(p1.data['summary']['total_docs'], 3)
        self.assertEqual(p1.data['summary']['total_chunks'], 6)
        self.assertEqual(p1.data['summary']['grade_count'], 2)

    def test_appadmin_applications_invitations_and_schools_pagination(self):
        self.client.force_authenticate(self.app_admin)

        apps_legacy = self.client.get('/api/v1/admin/invitations/applications/')
        self.assertIsInstance(apps_legacy.data, list)
        self.assertEqual(len(apps_legacy.data), 4)

        apps_p1 = self.client.get('/api/v1/admin/invitations/applications/?exclude_onboarded=1&page=1&page_size=2&status=pending_review')
        self.assertEqual(apps_p1.status_code, 200)
        self.assertEqual(apps_p1.data['total'], 3)
        self.assertEqual(apps_p1.data['total_pages'], 2)
        self.assertEqual(apps_p1.data['summary'], {'ALL': 4, 'pending_review': 3, 'invited': 1})

        inv_p1 = self.client.get('/api/v1/admin/invitations/?page=1&page_size=2')
        self.assertEqual(inv_p1.status_code, 200)
        self.assertEqual(inv_p1.data['total'], 3)
        self.assertEqual(inv_p1.data['summary'], {'ALL': 3, 'accepted': 1, 'pending': 1, 'expired': 1})

        sch_p1 = self.client.get('/api/v1/admin/schools/?onboarded_only=1&page=1&page_size=10')
        self.assertEqual(sch_p1.status_code, 200)
        self.assertEqual(sch_p1.data['total'], 1)
        self.assertEqual(sch_p1.data['summary']['onboarded_schools'], 1)
        self.assertEqual(sch_p1.data['results'][0]['name'], 'Manila Science High School')
        self.assertEqual(sch_p1.data['results'][0]['student_count'], 4)  # 4 active (1 pending excluded)
        self.assertEqual(sch_p1.data['results'][0]['teacher_count'], 1)
        self.assertEqual(sch_p1.data['results'][0]['admin_emails'], ['admin@mshs.edu.ph'])
