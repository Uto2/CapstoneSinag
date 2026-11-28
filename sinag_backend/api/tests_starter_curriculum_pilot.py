"""Milestone 3 Verification: Starter Curriculum Inventory, Grade 7 Measurement Pilot, and Safe Upgrade."""
import json
from uuid import uuid4
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from sinag_core.curriculum_inventory import (
    STARTER_CURRICULUM_INVENTORY,
    get_inventory_by_package_id,
    public_source_metadata,
    validate_starter_inventory,
)
from sinag_core.deped_starter_modules import (
    DEPED_STARTER_MODULES,
    ensure_grade7_measurement_pilot_skill,
    ensure_shared_deped_quests,
    provision_starter_modules_for_class,
    upgrade_starter_packages_for_class,
)
from sinag_core.models import (
    Class,
    Enrollment,
    Interaction,
    LessonItem,
    LessonModule,
    MicroSkill,
    QuestAttempt,
    QuestLine,
    ScaffoldedStep,
    School,
    SinagUser,
    Skill,
)


class StarterCurriculumPilotAndUpgradeTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(name="DepEd Pilot High School", school_code="PILOTM3")
        self.teacher = SinagUser.objects.create_user(
            username="edu-pilot-m3",
            password="Password123!",
            role="teacher",
            school=self.school,
            assigned_grade_levels=[7, 8, 9, 10],
        )
        self.student = SinagUser.objects.create_user(
            username="LRN-109876543210",
            password="Password123!",
            role="student",
            school=self.school,
        )

    def test_inventory_covers_all_starters_and_flags_cross_grade_and_quarter_provenance(self):
        errors = validate_starter_inventory(DEPED_STARTER_MODULES)
        self.assertEqual(errors, [])
        self.assertEqual(len(STARTER_CURRICULUM_INVENTORY), 14)
        self.assertEqual(len(DEPED_STARTER_MODULES), 14)

        # Cross-grade reference on Grade 10 Term 2 (MAT10-T2-NA-W3 citing Grade 9 Module 9)
        g10_t2 = get_inventory_by_package_id("deped-g10-t2-discriminant-radical-equations")
        self.assertIsNotNone(g10_t2)
        self.assertEqual(g10_t2["deped_code"], "MAT10-T2-NA-W3")
        self.assertEqual(g10_t2["disposition"], "revise")
        cross_ref = g10_t2["cross_grade_reference"]
        self.assertTrue(cross_ref["is_cross_grade"])
        self.assertEqual(cross_ref["cited_source_grade"], 9)
        self.assertEqual(cross_ref["target_sinag_grade"], 10)
        self.assertTrue(
            any("CO_Q2_Mathematics9_Module 9" in mod for mod in cross_ref["cited_modules"])
        )

        # Quarter 2 DepEd SLM placed in SINAG Grade 7 Term 3 preserves both original_quarter and sinag_term
        g7_t3 = get_inventory_by_package_id("deped-g7-t3-isolating-variables")
        self.assertEqual(g7_t3["original_quarter"], "Quarter 2")
        self.assertEqual(g7_t3["sinag_term"], 3)

        # Measurement pilot package inventory record
        meas = get_inventory_by_package_id("deped-g7-t2-measurement-units")
        self.assertEqual(meas["deped_code"], "MAT7-T2-MG-W3")
        self.assertEqual(meas["original_quarter"], "Quarter 2")
        self.assertEqual(meas["sinag_grade"], 7)
        self.assertEqual(meas["sinag_term"], 2)
        self.assertEqual(meas["source_url"], "https://lrmds.deped.gov.ph/detail/21723")
        self.assertTrue(meas["requires_connection"])
        self.assertEqual(
            meas["learning_parts"],
            [
                "cited_reading",
                "worked_example",
                "guided_practice",
                "fresh_assessment",
                "evidence_based_next_step",
            ],
        )
        self.assertEqual(len(meas["distinct_objectives"]), 2)
        self.assertIn("answer_key_pages", meas)

        # Public metadata strips answer_key_pages
        pub_meas = public_source_metadata("deped-g7-t2-measurement-units")
        self.assertNotIn("answer_key_pages", pub_meas)
        self.assertTrue(all(link["requires_connection"] for link in pub_meas["external_links"]))

    def test_new_grade7_class_provisions_measurement_package_once_and_student_completes_it(self):
        # Seed existing MATATAG catalogue skill "Unit conversions" (even with deped_code=None initially)
        unit_skill = Skill.objects.create(
            name="Unit conversions",
            grade_level=7,
            term_number=2,
        )
        ensure_grade7_measurement_pilot_skill(apply=True)
        unit_skill.refresh_from_db()
        self.assertEqual(unit_skill.deped_code, "MAT7-T2-MG-W3")
        self.assertEqual(unit_skill.domain, "Measurement and Geometry")
        self.assertEqual(MicroSkill.objects.filter(skill=unit_skill, is_active=True).count(), 4)

        teacher_client = APIClient()
        teacher_client.force_authenticate(user=self.teacher)
        create_res = teacher_client.post(
            "/api/v1/classes/",
            {"name": "Grade 7 - Measurement Pilot", "grade_level": 7},
            format="json",
        )
        self.assertEqual(create_res.status_code, 201, create_res.content)
        classroom = Class.objects.get(id=create_res.data["id"])
        classroom.term2_locked = False
        classroom.save(update_fields=["term2_locked"])
        Enrollment.objects.create(enrolled_class=classroom, student=self.student)

        modules = list(classroom.modules.order_by("order"))
        self.assertEqual(len(modules), 1)
        meas_module = modules[0]
        self.assertEqual(meas_module.skill, unit_skill)
        # Newly provisioned starter modules AND their inner starter items must all start in DRAFT.
        self.assertFalse(meas_module.is_published)
        self.assertTrue(
            all(it.status == "draft" for it in meas_module.items.all()),
            "All inner starter items must default to draft.",
        )

        # Re-running provisioning does not duplicate modules or items and preserves DRAFT status.
        rerun = provision_starter_modules_for_class(classroom, apply=True)
        self.assertEqual(rerun["modules_created"], [])
        self.assertEqual(rerun["items_created"], 0)
        self.assertEqual(classroom.modules.count(), 1)
        self.assertEqual(meas_module.items.count(), 2)
        meas_module.refresh_from_db()
        self.assertFalse(meas_module.is_published)
        self.assertTrue(all(it.status == "draft" for it in meas_module.items.all()))

        # Verify shared library copy as well
        shared_summary = ensure_shared_deped_quests(apply=True)
        self.assertIn(
            "Approximating Measurement & Converting Units Quiz",
            shared_summary["created"],
        )
        shared_quest = QuestLine.objects.get(
            skill=unit_skill,
            is_shared=True,
            name="Approximating Measurement & Converting Units Quiz",
        )
        self.assertEqual(shared_quest.problems.count(), 5)

        # Student sees NO modules while still in DRAFT; once teacher bulk-publishes, module + items appear immediately.
        student_client = APIClient()
        student_client.force_authenticate(user=self.student)
        hidden_res = student_client.get("/api/v1/classes/my-lesson-modules/")
        self.assertEqual(hidden_res.status_code, 200)
        self.assertEqual(hidden_res.data["modules"], [])

        pub_res = teacher_client.post(
            f"/api/v1/classes/{classroom.id}/bulk-publish-content/",
            {"action": "publish", "module_ids": [str(meas_module.pk)]},
            format="json",
        )
        self.assertEqual(pub_res.status_code, 200)
        self.assertEqual(pub_res.data["updated_modules"], 1)
        self.assertEqual(pub_res.data["updated_items"], 2)

        mod_res = student_client.get("/api/v1/classes/my-lesson-modules/")
        self.assertEqual(mod_res.status_code, 200)
        items_data = mod_res.data["modules"][0]["items"]
        self.assertEqual([it["type"] for it in items_data], ["note", "activity"])

        note_id = items_data[0]["id"]
        note_detail = student_client.get(f"/api/v1/items/{note_id}/")
        self.assertEqual(note_detail.status_code, 200)
        note_data = note_detail.data
        self.assertEqual(note_data["content"]["package_id"], "deped-g7-t2-measurement-units")
        self.assertEqual(note_data["content"]["original_quarter"], "Quarter 2")
        self.assertEqual(note_data["content"]["sinag_term"], 2)
        self.assertEqual(
            note_data["content"]["learning_parts"],
            [
                "cited_reading",
                "worked_example",
                "guided_practice",
                "fresh_assessment",
                "evidence_based_next_step",
            ],
        )
        self.assertEqual(len(note_data["content"]["distinct_objectives"]), 2)
        self.assertEqual(len(note_data["content"]["worked_examples"]), 2)
        self.assertIn("M7-Q2-M1-ESTIMATION", note_data["content"]["evidence_based_next_step"])
        self.assertIn("M7-Q2-M2-CONVERSION", note_data["content"]["evidence_based_next_step"])
        self.assertTrue(
            all(link["requires_connection"] for link in note_data["content"]["external_links"])
        )
        serialized_note = json.dumps(note_data, default=str)
        self.assertNotIn("answer_key_pages", serialized_note)
        self.assertNotIn("p. 21", serialized_note)
        self.assertNotIn("p. 24", serialized_note)

        # Verify distinct objectives and micro-skills on the 6 assessment steps
        activity_item = next(it for it in items_data if it["type"] == "activity")
        activity_id = activity_item["id"]
        quest_id = activity_item["quest_id"]
        quest_res = student_client.get(
            f"/api/v1/quests/{quest_id}/?completion_item_id={activity_id}"
        )
        self.assertEqual(quest_res.status_code, 200)
        serialized_quest = json.dumps(quest_res.data, default=str)
        self.assertNotIn("expected_display", serialized_quest)
        self.assertNotIn("expected_regex", serialized_quest)
        self.assertNotIn("answer_key_pages", serialized_quest)

        db_steps = list(
            ScaffoldedStep.objects.filter(problem__quest_id=quest_id)
            .select_related("micro_skill")
            .order_by("problem__id", "step_order")
        )
        self.assertEqual(len(db_steps), 6)
        objectives_seen = {st.assessment_metadata.get("objective_code") for st in db_steps}
        self.assertEqual(objectives_seen, {"M7-Q2-M1-ESTIMATION", "M7-Q2-M2-CONVERSION"})
        micro_codes_seen = {st.micro_skill.code for st in db_steps if st.micro_skill}
        self.assertEqual(
            micro_codes_seen,
            {
                "g7_t2_convert_metric_length_units",
                "g7_t2_convert_metric_mass_units",
                "g7_t2_convert_metric_capacity_units",
                "g7_t2_convert_measures_across_si_and_customary_systems",
            },
        )

    def test_existing_class_upgrade_preserves_teacher_edits_hidden_content_and_student_history(self):
        # 1. Start with an existing Grade 7 class that only had 2 legacy starter skills
        angles_skill = Skill.objects.create(
            name="Angles & Parallel Lines",
            grade_level=7,
            term_number=1,
            domain="Measurement and Geometry",
            deped_code="MAT7-T1-MG-W2",
        )
        fractions_skill = Skill.objects.create(
            name="Fractions",
            grade_level=7,
            term_number=1,
            domain="Number and Algebra",
            deped_code="MAT7-T1-NA-W7",
        )
        classroom = Class.objects.create(
            teacher=self.teacher,
            name="Grade 7 - Existing Section",
            grade_level=7,
            invite_code="EXST07",
            term1_locked=False,
            term2_locked=False,
        )
        Enrollment.objects.create(enrolled_class=classroom, student=self.student)
        provision_starter_modules_for_class(classroom, apply=True)
        self.assertEqual(classroom.modules.count(), 2)

        angles_mod = LessonModule.objects.get(class_ref=classroom, skill=angles_skill)
        fractions_mod = LessonModule.objects.get(class_ref=classroom, skill=fractions_skill)

        # 2. Teacher publishes Angles module and leaves Fractions module hidden (`is_published=False`)
        angles_mod.is_published = True
        angles_mod.save(update_fields=["is_published"])
        fractions_mod.is_published = False
        fractions_mod.save(update_fields=["is_published"])

        # 3. Teacher publishes & edits the Angles reading note (title + markdown text) and keeps the Angles activity in draft
        angles_note = angles_mod.items.get(type="note")
        angles_note.status = "published"
        angles_note.title = "Teacher Custom Angles Note"
        angles_note.content = {
            **angles_note.content,
            "text": "# Custom Teacher Note\nDo problems 1-3 in your notebook first.",
        }
        angles_note.save(update_fields=["status", "title", "content"])

        # 4. Student records an attempt + interaction on the Angles activity quest (still draft)
        angles_activity = angles_mod.items.get(type="activity")
        angles_activity.status = "draft"
        angles_activity.save(update_fields=["status"])
        angles_quest = angles_activity.quest
        first_step = ScaffoldedStep.objects.filter(problem__quest=angles_quest).order_by("id").first()
        attempt = QuestAttempt.objects.create(
            student=self.student,
            quest=angles_quest,
            class_ref=classroom,
            item=angles_activity,
            state="finalized",
            completed_at=timezone.now(),
        )
        Interaction.objects.create(
            user=self.student,
            step=first_step,
            attempt=attempt,
            is_correct=True,
            submission_index=1,
            mastery_before=0.5,
            mastery_after=0.8,
        )
        original_step_ids = list(
            ScaffoldedStep.objects.filter(problem__quest=angles_quest)
            .order_by("id")
            .values_list("id", flat=True)
        )

        # 5. Preview upgrade via API (`GET /api/v1/classes/<id>/starter-packages/`)
        teacher_client = APIClient()
        teacher_client.force_authenticate(user=self.teacher)
        preview_res = teacher_client.get(f"/api/v1/classes/{classroom.id}/starter-packages/")
        self.assertEqual(preview_res.status_code, 200, preview_res.content)
        preview_data = preview_res.data["preview"]
        self.assertIn("deped-g7-t2-measurement-units", preview_data["packages_created"])
        self.assertIn(fractions_mod.title, preview_data["preserved_hidden_modules"])
        self.assertIn(angles_activity.title, preview_data["preserved_hidden_items"])
        self.assertIn("Teacher Custom Angles Note", preview_data["preserved_teacher_edits"])
        self.assertIn(angles_quest.name, preview_data["preserved_student_history"])
        # Dry-run preview must not have created the module in DB yet
        self.assertEqual(classroom.modules.count(), 2)

        # 6. Apply upgrade via API (`POST /api/v1/classes/<id>/starter-packages/` with `apply=True`)
        apply_res = teacher_client.post(
            f"/api/v1/classes/{classroom.id}/starter-packages/",
            {"apply": True, "include_measurement_pilot": True},
            format="json",
        )
        self.assertEqual(apply_res.status_code, 200, apply_res.content)
        self.assertEqual(apply_res.data["mode"], "apply")
        upgrade_summary = apply_res.data["class_upgrade"]
        self.assertEqual(upgrade_summary["packages_created"], ["deped-g7-t2-measurement-units"])

        # 7. Verify all preservations in the database
        self.assertEqual(classroom.modules.count(), 3)
        fractions_mod.refresh_from_db()
        self.assertFalse(fractions_mod.is_published)

        angles_note.refresh_from_db()
        self.assertEqual(angles_note.title, "Teacher Custom Angles Note")
        self.assertIn("Custom Teacher Note", angles_note.content["text"])
        self.assertEqual(angles_mod.items.filter(type="note").count(), 1)

        angles_activity.refresh_from_db()
        self.assertEqual(angles_activity.status, "draft")
        self.assertEqual(angles_activity.quest_id, angles_quest.id)
        after_step_ids = list(
            ScaffoldedStep.objects.filter(problem__quest=angles_quest)
            .order_by("id")
            .values_list("id", flat=True)
        )
        self.assertEqual(after_step_ids, original_step_ids)
        self.assertEqual(Interaction.objects.filter(attempt=attempt).count(), 1)

    def test_create_class_api_bulk_provisions_all_grades_in_minimal_queries(self):
        """Creating a class via POST /api/v1/classes/ must bulk-insert starter modules
        in ~15 queries (not ~900 sequential round-trips) and remain idempotent."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from sinag_core.deped_starter_modules import ensure_trimester_bow_skills
        from sinag_core.models import Hint, Problem

        ensure_trimester_bow_skills(apply=True)
        teacher_client = APIClient()
        teacher_client.force_authenticate(user=self.teacher)

        expected_counts = {7: 37, 8: 26, 9: 25, 10: 27}
        for grade, expected_mods in expected_counts.items():
            with CaptureQueriesContext(connection) as ctx:
                res = teacher_client.post(
                    "/api/v1/classes/",
                    {"name": f"Rizal G{grade}", "grade_level": grade},
                    format="json",
                )
            self.assertEqual(res.status_code, 201, res.content)
            self.assertLessEqual(
                len(ctx),
                30,
                f"Grade {grade} class creation executed {len(ctx)} SQL queries (expected <= 30).",
            )
            classroom = Class.objects.get(pk=res.data["id"])
            self.assertEqual(classroom.modules.count(), expected_mods)
            self.assertEqual(
                classroom.modules.filter(is_published=True).count(),
                0,
                f"Grade {grade} starter modules must all default to draft.",
            )
            self.assertEqual(
                LessonItem.objects.filter(module__class_ref=classroom).count(),
                expected_mods * 2,
            )
            self.assertEqual(
                LessonItem.objects.filter(module__class_ref=classroom, status="published").count(),
                0,
                f"Grade {grade} starter inner items must all default to draft.",
            )
            self.assertEqual(
                QuestLine.objects.filter(assigned_class=classroom, is_shared=False).count(),
                expected_mods,
            )
            self.assertGreater(
                Problem.objects.filter(quest__assigned_class=classroom).count(),
                expected_mods * 4,
            )
            self.assertGreater(
                Hint.objects.filter(step__problem__quest__assigned_class=classroom).count(),
                expected_mods * 4,
            )

            # Re-running provision_starter_modules_for_class must be idempotent
            second_run = provision_starter_modules_for_class(
                classroom,
                include_measurement_pilot=True,
                include_five_module_expansion=True,
            )
            self.assertEqual(second_run["modules_created"], [])
            self.assertEqual(second_run["items_created"], 0)
            self.assertEqual(classroom.modules.count(), expected_mods)

    def test_delete_class_api_cleans_up_starter_quests_and_enforces_owner(self):
        """Deleting an unattempted class removes its modules and starter quests in bulk."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from sinag_core.deped_starter_modules import ensure_trimester_bow_skills
        from sinag_core.models import Hint, Problem

        ensure_trimester_bow_skills(apply=True)
        teacher_client = APIClient()
        teacher_client.force_authenticate(user=self.teacher)
        create_res = teacher_client.post(
            "/api/v1/classes/",
            {"name": "Bonifacio G7", "grade_level": 7},
            format="json",
        )
        self.assertEqual(create_res.status_code, 201, create_res.content)
        class_id = create_res.data["id"]
        starter_quest_ids = list(
            QuestLine.objects.filter(assigned_class_id=class_id, is_shared=False).values_list("id", flat=True)
        )
        self.assertEqual(len(starter_quest_ids), 37)

        other_teacher = SinagUser.objects.create_user(
            username="other-teacher-delete-check",
            password="Password123!",
            role=SinagUser.ROLE_TEACHER,
            school=self.school,
        )
        other_client = APIClient()
        other_client.force_authenticate(user=other_teacher)
        self.assertEqual(other_client.delete(f"/api/v1/classes/{class_id}/").status_code, 404)

        with CaptureQueriesContext(connection) as ctx:
            del_res = teacher_client.delete(f"/api/v1/classes/{class_id}/")
        self.assertEqual(del_res.status_code, 204, del_res.content)
        self.assertLessEqual(
            len(ctx),
            45,
            f"Deleting a Grade 7 class executed {len(ctx)} SQL queries (expected <= 45).",
        )
        self.assertFalse(Class.objects.filter(pk=class_id).exists())
        self.assertFalse(LessonModule.objects.filter(class_ref_id=class_id).exists())
        self.assertFalse(QuestLine.objects.filter(pk__in=starter_quest_ids).exists())
        self.assertFalse(Problem.objects.filter(quest_id__in=starter_quest_ids).exists())
        self.assertFalse(Hint.objects.filter(step__problem__quest_id__in=starter_quest_ids).exists())

    def test_bulk_publish_content_supports_all_term_module_and_specific_item_modes(self):
        """Teachers can bulk-live/draft all content, a single term, selected modules, or specific inner items
        without auto-publishing AI lessons awaiting review."""
        from sinag_core.deped_starter_modules import ensure_trimester_bow_skills

        ensure_trimester_bow_skills(apply=True)
        teacher_client = APIClient()
        teacher_client.force_authenticate(user=self.teacher)
        create_res = teacher_client.post(
            "/api/v1/classes/",
            {"name": "Grade 7 - Bulk Visibility Test", "grade_level": 7},
            format="json",
        )
        self.assertEqual(create_res.status_code, 201, create_res.content)
        classroom = Class.objects.get(pk=create_res.data["id"])
        classroom.term1_locked = False
        classroom.term2_locked = False
        classroom.save(update_fields=["term1_locked", "term2_locked"])
        Enrollment.objects.create(enrolled_class=classroom, student=self.student)

        # 1. Everything starts in DRAFT (modules + all inner DepEd lessons & quizzes)
        self.assertEqual(classroom.modules.filter(is_published=True).count(), 0)
        self.assertEqual(LessonItem.objects.filter(module__class_ref=classroom, status="published").count(), 0)

        from api.topic_progression import ordered_topics
        first_t1_skill = ordered_topics(classroom)[0]
        t1_mod = classroom.modules.filter(skill=first_t1_skill).order_by("order").first()
        t2_mod = classroom.modules.filter(skill__term_number=2).order_by("order").first()
        self.assertIsNotNone(t1_mod)
        self.assertIsNotNone(t2_mod)

        # Attach an unreviewed AI lesson to t1_mod to verify bulk-publish NEVER bypasses review.
        ai_draft = LessonItem.objects.create(
            module=t1_mod,
            type="ai_lesson",
            status="draft",
            title="Unreviewed AI Draft",
            content={"text": "Draft AI lesson"},
            ai_generated=True,
            order=99,
        )

        student_client = APIClient()
        student_client.force_authenticate(user=self.student)
        self.assertEqual(student_client.get("/api/v1/classes/my-lesson-modules/").data["modules"], [])

        # 2. Specific item publish (only the Lesson Note inside t1_mod) auto-publishes parent module, leaves quiz DRAFT
        t1_note = t1_mod.items.get(type="note")
        t1_quiz = t1_mod.items.get(type="activity")
        res_item_pub = teacher_client.post(
            f"/api/v1/classes/{classroom.id}/bulk-publish-content/",
            {"action": "publish", "module_ids": [], "item_ids": [str(t1_note.pk), str(ai_draft.pk)]},
            format="json",
        )
        self.assertEqual(res_item_pub.status_code, 200, res_item_pub.content)
        self.assertEqual(res_item_pub.data["updated_modules"], 1)
        self.assertEqual(res_item_pub.data["updated_items"], 1)

        t1_mod.refresh_from_db()
        t1_note.refresh_from_db()
        t1_quiz.refresh_from_db()
        ai_draft.refresh_from_db()
        self.assertTrue(t1_mod.is_published)
        self.assertEqual(t1_note.status, "published")
        self.assertEqual(t1_quiz.status, "draft")
        self.assertEqual(ai_draft.status, "draft")

        stu_after_note = student_client.get("/api/v1/classes/my-lesson-modules/").data["modules"]
        self.assertEqual(len(stu_after_note), 1)
        self.assertEqual([it["type"] for it in stu_after_note[0]["items"]], ["note"])

        # 3. Term-scoped publish (Term 1 only) publishes all Term 1 modules + non-AI items, leaves Term 2 DRAFT
        res_t1 = teacher_client.post(
            f"/api/v1/classes/{classroom.id}/bulk-publish-content/",
            {"action": "publish", "term_number": 1},
            format="json",
        )
        self.assertEqual(res_t1.status_code, 200, res_t1.content)
        self.assertEqual(classroom.modules.filter(skill__term_number=1, is_published=False).count(), 0)
        self.assertEqual(classroom.modules.filter(skill__term_number=2, is_published=True).count(), 0)
        ai_draft.refresh_from_db()
        self.assertEqual(ai_draft.status, "draft")

        # 4. Specific item draft (hide ONLY t1_quiz) leaves t1_mod and t1_note LIVE
        res_item_draft = teacher_client.post(
            f"/api/v1/classes/{classroom.id}/bulk-publish-content/",
            {"action": "draft", "module_ids": [], "item_ids": [str(t1_quiz.pk)]},
            format="json",
        )
        self.assertEqual(res_item_draft.status_code, 200, res_item_draft.content)
        self.assertEqual(res_item_draft.data["updated_modules"], 0)
        self.assertEqual(res_item_draft.data["updated_items"], 1)
        t1_mod.refresh_from_db()
        t1_note.refresh_from_db()
        t1_quiz.refresh_from_db()
        self.assertTrue(t1_mod.is_published)
        self.assertEqual(t1_note.status, "published")
        self.assertEqual(t1_quiz.status, "draft")

        # 5. Live All publishes remaining Term 2 & Term 3 modules + items in <= 4 SQL queries, still protecting ai_draft
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        with CaptureQueriesContext(connection) as pub_ctx:
            res_all_pub = teacher_client.post(
                f"/api/v1/classes/{classroom.id}/bulk-publish-content/",
                {"action": "publish"},
                format="json",
            )
        self.assertEqual(res_all_pub.status_code, 200, res_all_pub.content)
        self.assertLessEqual(
            len(pub_ctx),
            6,
            f"Bulk Live All executed {len(pub_ctx)} queries (expected <= 6).",
        )
        self.assertEqual(classroom.modules.filter(is_published=False).count(), 0)
        self.assertEqual(
            LessonItem.objects.filter(module__class_ref=classroom, ai_generated=False)
            .exclude(status="published")
            .count(),
            0,
        )
        ai_draft.refresh_from_db()
        self.assertEqual(ai_draft.status, "draft")

        # Curriculum read must also stay free of N+1 quest queries (<= 5 queries for all 37 modules)
        with CaptureQueriesContext(connection) as curr_ctx:
            curr_res = teacher_client.get(f"/api/v1/classes/{classroom.id}/curriculum/")
        self.assertEqual(curr_res.status_code, 200, curr_res.content)
        self.assertEqual(len(curr_res.data), 37)
        self.assertLessEqual(
            len(curr_ctx),
            5,
            f"GET /curriculum/ executed {len(curr_ctx)} queries (expected <= 5, no N+1 on quest_id).",
        )

        # 6. Draft All moves all modules and published items back to DRAFT in <= 6 queries; student sees 0 modules
        with CaptureQueriesContext(connection) as draft_ctx:
            res_all_draft = teacher_client.post(
                f"/api/v1/classes/{classroom.id}/bulk-publish-content/",
                {"action": "draft"},
                format="json",
            )
        self.assertEqual(res_all_draft.status_code, 200, res_all_draft.content)
        self.assertLessEqual(
            len(draft_ctx),
            6,
            f"Bulk Draft All executed {len(draft_ctx)} queries (expected <= 6).",
        )
        self.assertEqual(classroom.modules.filter(is_published=True).count(), 0)
        self.assertEqual(
            LessonItem.objects.filter(module__class_ref=classroom, status="published").count(),
            0,
        )
        self.assertEqual(student_client.get("/api/v1/classes/my-lesson-modules/").data["modules"], [])

        # 7. Educational-quests returns all module quizzes (draft & live) sorted by Term -> Topic in constant queries
        with CaptureQueriesContext(connection) as eq_ctx:
            eq_res = teacher_client.get(f"/api/v1/classes/{classroom.id}/educational-quests/")
        self.assertEqual(eq_res.status_code, 200, eq_res.content)
        mod_quizzes = eq_res.data.get("module_quizzes", [])
        self.assertEqual(len(mod_quizzes), 37)
        self.assertTrue(all(mq["is_module_quiz"] for mq in mod_quizzes))
        self.assertTrue(all(not mq["is_live"] for mq in mod_quizzes))
        terms_in_order = [mq["skill_term_number"] for mq in mod_quizzes]
        self.assertEqual(terms_in_order, sorted(terms_in_order))
        self.assertLessEqual(
            len(eq_ctx),
            18,
            f"GET /educational-quests/ with 37 module quizzes executed {len(eq_ctx)} queries (expected <= 18).",
        )
