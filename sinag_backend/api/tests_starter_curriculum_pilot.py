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

        # Re-running provisioning does not duplicate modules or items
        rerun = provision_starter_modules_for_class(classroom, apply=True)
        self.assertEqual(rerun["modules_created"], [])
        self.assertEqual(rerun["items_created"], 0)
        self.assertEqual(classroom.modules.count(), 1)
        self.assertEqual(meas_module.items.count(), 3)

        # Verify shared library copy as well
        shared_summary = ensure_shared_deped_quests(apply=True)
        self.assertIn(
            "DepEd G7 T2: Approximating Measurement and Converting Units",
            shared_summary["created"],
        )
        shared_quest = QuestLine.objects.get(
            skill=unit_skill,
            is_shared=True,
            name="DepEd G7 T2: Approximating Measurement and Converting Units",
        )
        self.assertEqual(shared_quest.problems.count(), 5)

        # Student fetches reading note, poll, and assessment quiz; no answer keys leak
        student_client = APIClient()
        student_client.force_authenticate(user=self.student)
        mod_res = student_client.get("/api/v1/classes/my-lesson-modules/")
        self.assertEqual(mod_res.status_code, 200)
        items_data = mod_res.data["modules"][0]["items"]
        self.assertEqual([it["type"] for it in items_data], ["note", "poll", "activity"])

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
        activity_id = items_data[2]["id"]
        quest_id = items_data[2]["quest_id"]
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

        # 2. Teacher hides the Fractions module (`is_published=False`)
        fractions_mod.is_published = False
        fractions_mod.save(update_fields=["is_published"])

        # 3. Teacher edits the Angles reading note (title + markdown text) and hides the Angles poll
        angles_note = angles_mod.items.get(type="note")
        angles_note.title = "Teacher Custom Angles Note"
        angles_note.content = {
            **angles_note.content,
            "text": "# Custom Teacher Note\nDo problems 1-3 in your notebook first.",
        }
        angles_note.save(update_fields=["title", "content"])

        angles_poll = angles_mod.items.get(type="poll")
        angles_poll.status = "draft"
        angles_poll.save(update_fields=["status"])

        # 4. Student records an attempt + interaction on the Angles activity quest
        angles_activity = angles_mod.items.get(type="activity")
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
        self.assertIn(angles_poll.title, preview_data["preserved_hidden_items"])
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

        angles_poll.refresh_from_db()
        self.assertEqual(angles_poll.status, "draft")

        angles_activity.refresh_from_db()
        self.assertEqual(angles_activity.quest_id, angles_quest.id)
        after_step_ids = list(
            ScaffoldedStep.objects.filter(problem__quest=angles_quest)
            .order_by("id")
            .values_list("id", flat=True)
        )
        self.assertEqual(after_step_ids, original_step_ids)
        self.assertEqual(Interaction.objects.filter(attempt=attempt).count(), 1)
