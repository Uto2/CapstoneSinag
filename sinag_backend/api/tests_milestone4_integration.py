"""Milestone 4 Verification: Skill Tree Prerequisites vs. Topic Grouping, Subskill Recommendations, and Visual Questions (Grades 7-10)."""
import json
import uuid
from pathlib import Path
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from api.reporting import attempt_report
from sinag_core.curriculum_inventory import (
    FIVE_MODULE_COVERAGE_SHEET,
    MEASUREMENT_SEQUENCE_CLASSIFICATION,
    get_topic_coverage_for_deped_code,
    validate_five_module_coverage_sheet,
)
from sinag_core.deped_starter_modules import (
    DEPED_STARTER_MODULES,
    ensure_grade7_measurement_pilot_skill,
    provision_starter_modules_for_class,
)
from sinag_core.models import (
    Class,
    ClassSkillPrerequisite,
    Enrollment,
    Interaction,
    LessonItem,
    LessonModule,
    Problem,
    QuestAttempt,
    ScaffoldedStep,
    School,
    SinagUser,
    Skill,
)


class Milestone4TreeAssessmentAndVisualTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(name="DepEd Milestone 4 High School", school_code="M4HS")
        self.teacher = SinagUser.objects.create_user(
            username="edu-m4-teacher",
            password="Password123!",
            role="teacher",
            school=self.school,
            assigned_grade_levels=[7, 8, 9, 10],
        )
        self.student = SinagUser.objects.create_user(
            username="LRN-109876543299",
            password="Password123!",
            role="student",
            school=self.school,
        )
        self.student_wrong = SinagUser.objects.create_user(
            username="LRN-109876543298",
            password="Password123!",
            role="student",
            school=self.school,
        )
        self.student_wrong_2 = SinagUser.objects.create_user(
            username="LRN-109876543297",
            password="Password123!",
            role="student",
            school=self.school,
        )

    def _seed_all_starter_skills(self):
        ensure_grade7_measurement_pilot_skill(apply=True)
        for spec in DEPED_STARTER_MODULES:
            Skill.objects.update_or_create(
                deped_code=spec["deped_code"],
                defaults={
                    "name": spec["skill_name"],
                    "grade_level": spec["grade_level"],
                    "term_number": spec["term_number"],
                    "domain": "Measurement and Geometry"
                    if "-MG-" in spec["deped_code"]
                    else "Data and Probability"
                    if "-DP-" in spec["deped_code"]
                    else "Number and Algebra",
                },
            )

    def test_visual_topic_modes_approval_for_grades_7_to_10(self):
        modes_path = (
            Path(__file__).resolve().parents[2]
            / "sinag_shared"
            / "adaptive"
            / "visual_topic_modes.json"
        )
        data = json.loads(modes_path.read_text(encoding="utf-8"))
        by_grade_topic = {
            (entry["grade"], entry["topic"]): entry["modes"]
            for entry in data["topics"]
        }
        self.assertIn("number_line", by_grade_topic[(7, "Unit conversions")])
        self.assertIn(
            "cartesian",
            by_grade_topic[(8, "Linear equations & inequalities in 1 variable")],
        )
        self.assertIn("trig", by_grade_topic[(9, "Right-triangle trigonometry")])
        self.assertIn(
            "chart",
            by_grade_topic[(10, "Measures of position (quartiles, deciles, percentiles, IQR)")],
        )

    def test_grade7_measurement_number_line_and_estimation_choices_end_to_end(self):
        self._seed_all_starter_skills()
        classroom = Class.objects.create(
            teacher=self.teacher,
            name="Grade 7 - Rizal",
            grade_level=7,
            invite_code="G7M401",
            term1_locked=False,
            term2_locked=False,
            term3_locked=False,
        )
        Enrollment.objects.create(student=self.student, enrolled_class=classroom)
        Enrollment.objects.create(student=self.student_wrong, enrolled_class=classroom)
        Enrollment.objects.create(student=self.student_wrong_2, enrolled_class=classroom)
        provision_starter_modules_for_class(classroom, apply=True, include_measurement_pilot=True)

        meas_mod = LessonModule.objects.get(
            class_ref=classroom, skill__deped_code="MAT7-T2-MG-W3"
        )
        activity_item = LessonItem.objects.get(module=meas_mod, type="activity")
        quest = activity_item.quest
        self.assertEqual(Problem.objects.filter(quest=quest).count(), 5)

        # Estimation questions (Objective A) remain on explicitly reviewed multiple-choice sets
        est_steps = list(
            ScaffoldedStep.objects.filter(
                problem__quest=quest,
                assessment_metadata__objective_code="M7-Q2-M1-ESTIMATION",
            )
        )
        self.assertEqual(len(est_steps), 2)
        for st in est_steps:
            self.assertEqual(st.step_type, "multiple_choice")
            self.assertEqual(len(st.options), 4)

        # Graded number_line visual question (1.25 m -> 125 cm)
        nl_step = ScaffoldedStep.objects.get(
            problem__quest=quest, step_type="widget"
        )
        nl_problem = nl_step.problem
        self.assertEqual(nl_problem.visual_widget_config["mode"], "number_line")
        self.assertEqual(nl_problem.visual_widget_config["response_kind"], "point1d")
        self.assertEqual(nl_problem.visual_widget_config["board"]["bbox"], [0, 20, 200, -20])
        self.assertEqual(nl_problem.visual_widget_config["board"]["snap_size"], 25)
        self.assertEqual(nl_step.expected_display, "125 cm")
        self.assertEqual(nl_step.answer_spec["kind"], "point1d")
        self.assertEqual(nl_step.answer_spec["expected"], {"value": 125})

        # Teacher preview endpoint returns visual_widget_config and expected_display
        teacher_client = APIClient()
        teacher_client.force_authenticate(user=self.teacher)
        t_res = teacher_client.get(f"/api/v1/quests/{quest.pk}/")
        self.assertEqual(t_res.status_code, 200)
        t_nl_prob = next(
            p for p in t_res.data["problems"] if p["id"] == str(nl_problem.pk)
        )
        self.assertEqual(t_nl_prob["visual_widget_config"]["mode"], "number_line")
        self.assertEqual(t_nl_prob["steps"][0]["expected_display"], "125 cm")

        # Student endpoint redacts answer_spec and expected_display
        student_client = APIClient()
        student_client.force_authenticate(user=self.student)
        s_res = student_client.get(
            f"/api/v1/quests/{quest.pk}/?completion_item_id={activity_item.pk}"
        )
        self.assertEqual(s_res.status_code, 200)
        s_nl_prob = next(
            p for p in s_res.data["problems"] if p["id"] == str(nl_problem.pk)
        )
        self.assertEqual(s_nl_prob["visual_widget_config"]["mode"], "number_line")
        self.assertNotIn("expected_display", s_nl_prob["steps"][0])
        self.assertNotIn("answer_spec", s_nl_prob["steps"][0])

        # Grade nearby wrong answers (120 and 12.5) on independent assessment attempts
        for wrong_user, wrong_val in ((self.student_wrong, 120), (self.student_wrong_2, 12.5)):
            w_client = APIClient()
            w_client.force_authenticate(user=wrong_user)
            w_start = w_client.post(
                f"/api/v1/quests/{quest.pk}/start/",
                {"completion_item_id": str(activity_item.pk)},
                format="json",
            )
            self.assertEqual(w_start.status_code, 200, w_start.data)
            wrong_res = w_client.post(
                "/api/v1/bkt/interaction/",
                {
                    "event_id": str(uuid.uuid4()),
                    "occurred_at": timezone.now().isoformat(),
                    "attempt_id": w_start.data["attempt_id"],
                    "completion_item_id": str(activity_item.pk),
                    "step_id": str(nl_step.pk),
                    "answer": json.dumps({"value": wrong_val}),
                },
                format="json",
            )
            self.assertEqual(wrong_res.status_code, 200, wrong_res.data)
            self.assertFalse(wrong_res.data["is_correct"])

        # Start attempt for primary student and grade exact 125 cm
        start_res = student_client.post(
            f"/api/v1/quests/{quest.pk}/start/",
            {"completion_item_id": str(activity_item.pk)},
            format="json",
        )
        self.assertEqual(start_res.status_code, 200, start_res.data)
        attempt_id = start_res.data["attempt_id"]

        correct_event_id = str(uuid.uuid4())
        correct_payload = {
            "event_id": correct_event_id,
            "occurred_at": timezone.now().isoformat(),
            "attempt_id": attempt_id,
            "completion_item_id": str(activity_item.pk),
            "step_id": str(nl_step.pk),
            "answer": json.dumps({"value": 125}),
        }
        right_res = student_client.post(
            "/api/v1/bkt/interaction/",
            correct_payload,
            format="json",
        )
        self.assertEqual(right_res.status_code, 200, right_res.data)
        self.assertTrue(right_res.data["is_correct"])

        # Replay of the same event_id is idempotent
        before_count = Interaction.objects.filter(attempt_id=attempt_id).count()
        replay_res = student_client.post(
            "/api/v1/bkt/interaction/",
            correct_payload,
            format="json",
        )
        self.assertEqual(replay_res.status_code, 200)
        self.assertEqual(
            Interaction.objects.filter(attempt_id=attempt_id).count(), before_count
        )

        # Attempt report agrees on the recorded interaction
        attempt_obj = QuestAttempt.objects.get(pk=attempt_id)
        report = attempt_report(attempt_obj)
        self.assertEqual(report["attempt_id"], str(attempt_id))

    def test_grades_8_9_10_visual_starter_questions_end_to_end(self):
        self._seed_all_starter_skills()
        cases = [
            (
                8,
                "MAT8-T2-NA-W8",
                "cartesian",
                "point",
                {"point": [1, 3]},
                {"point": [1, 2]},
                "(1, 3)",
            ),
            (
                9,
                "MAT9-T3-MG-W6",
                "trig",
                "trig_ratio",
                {"ratio": "tan", "opposite": 3, "adjacent": 4, "value": 0.75},
                {"ratio": "sin", "opposite": 3, "adjacent": 4, "value": 0.75},
                "tan(A) = 3/4 = 0.75",
            ),
            (
                10,
                "MAT10-T1-DP-W8",
                "chart",
                "value_read",
                {"value": 7},
                {"value": 5},
                "7",
            ),
        ]
        student_client = APIClient()
        student_client.force_authenticate(user=self.student)
        wrong_client = APIClient()
        wrong_client.force_authenticate(user=self.student_wrong)

        for grade, deped_code, expected_mode, expected_kind, right_ans, wrong_ans, exp_disp in cases:
            with self.subTest(grade=grade, deped_code=deped_code):
                classroom = Class.objects.create(
                    teacher=self.teacher,
                    name=f"Grade {grade} Visual Class",
                    grade_level=grade,
                    invite_code=f"G{grade}V01",
                    term1_locked=False,
                    term2_locked=False,
                    term3_locked=False,
                )
                Enrollment.objects.create(student=self.student, enrolled_class=classroom)
                Enrollment.objects.create(student=self.student_wrong, enrolled_class=classroom)
                provision_starter_modules_for_class(classroom, apply=True)

                mod = LessonModule.objects.get(
                    class_ref=classroom, skill__deped_code=deped_code
                )
                act = LessonItem.objects.get(module=mod, type="activity")
                widget_step = ScaffoldedStep.objects.get(
                    problem__quest=act.quest, step_type="widget"
                )
                self.assertEqual(
                    widget_step.problem.visual_widget_config["mode"], expected_mode
                )
                self.assertEqual(
                    widget_step.problem.visual_widget_config["response_kind"],
                    expected_kind,
                )
                self.assertEqual(widget_step.expected_display, exp_disp)

                w_start = wrong_client.post(
                    f"/api/v1/quests/{act.quest_id}/start/",
                    {"completion_item_id": str(act.pk)},
                    format="json",
                )
                self.assertEqual(w_start.status_code, 200, w_start.data)
                wrong_res = wrong_client.post(
                    "/api/v1/bkt/interaction/",
                    {
                        "event_id": str(uuid.uuid4()),
                        "occurred_at": timezone.now().isoformat(),
                        "attempt_id": w_start.data["attempt_id"],
                        "completion_item_id": str(act.pk),
                        "step_id": str(widget_step.pk),
                        "answer": json.dumps(wrong_ans),
                    },
                    format="json",
                )
                self.assertEqual(wrong_res.status_code, 200, wrong_res.data)
                self.assertFalse(wrong_res.data["is_correct"])

                start_res = student_client.post(
                    f"/api/v1/quests/{act.quest_id}/start/",
                    {"completion_item_id": str(act.pk)},
                    format="json",
                )
                self.assertEqual(start_res.status_code, 200, start_res.data)
                attempt_id = start_res.data["attempt_id"]

                right_res = student_client.post(
                    "/api/v1/bkt/interaction/",
                    {
                        "event_id": str(uuid.uuid4()),
                        "occurred_at": timezone.now().isoformat(),
                        "attempt_id": attempt_id,
                        "completion_item_id": str(act.pk),
                        "step_id": str(widget_step.pk),
                        "answer": json.dumps(right_ans),
                    },
                    format="json",
                )
                self.assertEqual(right_res.status_code, 200, right_res.data)
                self.assertTrue(right_res.data["is_correct"])

    def test_skill_tree_distinguishes_class_prerequisites_from_parent_topic_grouping_and_resolves_cross_term_prereqs(self):
        self._seed_all_starter_skills()
        angles_skill = Skill.objects.get(deped_code="MAT7-T1-MG-W2")
        meas_skill = Skill.objects.get(deped_code="MAT7-T2-MG-W3")
        # Link parent_skill_id (topic grouping only, NOT a ClassSkillPrerequisite)
        meas_skill.parent_skill = angles_skill
        meas_skill.save(update_fields=["parent_skill"])

        classroom = Class.objects.create(
            teacher=self.teacher,
            name="Grade 7 Skill Tree Class",
            grade_level=7,
            invite_code="G7ST01",
            term1_locked=False,
            term2_locked=False,
            term3_locked=False,
        )
        Enrollment.objects.create(student=self.student, enrolled_class=classroom)
        provision_starter_modules_for_class(classroom, apply=True, include_measurement_pilot=True)

        student_client = APIClient()
        student_client.force_authenticate(user=self.student)

        # Case 1: Only parent_skill_id is set -> topic_grouping (enforced_by_server=False), skill is unlocked!
        res1 = student_client.get("/api/v1/classes/my-lesson-modules/")
        self.assertEqual(res1.status_code, 200)
        meas_node_1 = next(
            s for s in res1.data["skills"] if s["deped_code"] == "MAT7-T2-MG-W3"
        )
        self.assertFalse(meas_node_1["is_locked"])
        self.assertEqual(meas_node_1["required_skill_ids"], [])
        self.assertEqual(meas_node_1["required_skills_detail"], [])
        self.assertIsNotNone(meas_node_1["parent_skill_detail"])
        self.assertEqual(
            meas_node_1["parent_skill_detail"]["relationship"], "topic_grouping"
        )
        self.assertFalse(meas_node_1["parent_skill_detail"]["enforced_by_server"])
        self.assertEqual(
            meas_node_1["parent_skill_detail"]["name"], "Angles & Parallel Lines"
        )
        self.assertEqual(meas_node_1["parent_skill_detail"]["term_number"], 1)

        # Case 2: Teacher adds a cross-term ClassSkillPrerequisite (Term 1 Angles -> Term 2 Unit conversions)
        ClassSkillPrerequisite.objects.create(
            class_ref=classroom,
            skill=meas_skill,
            required_skill=angles_skill,
        )
        res2 = student_client.get("/api/v1/classes/my-lesson-modules/")
        self.assertEqual(res2.status_code, 200)
        meas_node_2 = next(
            s for s in res2.data["skills"] if s["deped_code"] == "MAT7-T2-MG-W3"
        )
        self.assertTrue(meas_node_2["is_locked"])
        self.assertEqual(meas_node_2["lock_reason"], "prerequisite_not_mastered")
        self.assertEqual(len(meas_node_2["required_skills_detail"]), 1)
        req_detail = meas_node_2["required_skills_detail"][0]
        self.assertEqual(req_detail["name"], "Angles & Parallel Lines")
        self.assertEqual(req_detail["term_number"], 1)
        self.assertTrue(req_detail["enforced_by_server"])
        self.assertEqual(req_detail["relationship"], "required_prerequisite")

    def test_measurement_sequence_classification_and_repeated_unit_choice_error_recommendations(self):
        # Verify classification structure
        self.assertEqual(
            MEASUREMENT_SEQUENCE_CLASSIFICATION["package_id"],
            "deped-g7-t2-measurement-units",
        )
        self.assertFalse(
            MEASUREMENT_SEQUENCE_CLASSIFICATION["class_level_node_split"]
        )
        step_ids = [s["step_id"] for s in MEASUREMENT_SEQUENCE_CLASSIFICATION["steps"]]
        self.assertEqual(
            step_ids,
            [
                "choose_a_unit",
                "estimate_a_length",
                "convert_units",
                "solve_a_measurement_problem",
            ],
        )
        classifications = {
            c["classification"]
            for c in MEASUREMENT_SEQUENCE_CLASSIFICATION["connections"]
        }
        self.assertEqual(classifications, {"required", "recommended", "unrelated"})

        # Seed class and student with repeated errors on Problem 1 (unit choice / M7-Q2-M1-ESTIMATION)
        self._seed_all_starter_skills()
        classroom = Class.objects.create(
            teacher=self.teacher,
            name="Grade 7 Recommendations Class",
            grade_level=7,
            invite_code="G7RC01",
            term1_locked=False,
            term2_locked=False,
            term3_locked=False,
        )
        Enrollment.objects.create(student=self.student, enrolled_class=classroom)
        provision_starter_modules_for_class(classroom, apply=True, include_measurement_pilot=True)

        meas_mod = LessonModule.objects.get(
            class_ref=classroom, skill__deped_code="MAT7-T2-MG-W3"
        )
        act_item = LessonItem.objects.get(module=meas_mod, type="activity")
        unit_choice_step = ScaffoldedStep.objects.filter(
            problem__quest=act_item.quest,
            assessment_metadata__objective_code="M7-Q2-M1-ESTIMATION",
        ).first()
        self.assertIsNotNone(unit_choice_step)

        # Record 2 incorrect interactions on the unit-choice step
        for _ in range(2):
            Interaction.objects.create(
                user=self.student,
                step=unit_choice_step,
                is_correct=False,
                used_hint=False,
            )

        student_client = APIClient()
        student_client.force_authenticate(user=self.student)
        rec_res = student_client.get("/api/v1/classes/my-recommendations/")
        self.assertEqual(rec_res.status_code, 200, rec_res.data)
        meas_rec = next(
            r for r in rec_res.data["skills"] if r["skill_name"] == "Unit conversions"
        )
        self.assertIn("recommended_focus", meas_rec)
        focus = meas_rec["recommended_focus"]
        self.assertEqual(focus["objective_code"], "M7-Q2-M1-ESTIMATION")
        self.assertEqual(focus["error_count"], 2)
        self.assertEqual(focus["next_step"], "practice_then_fresh_question")
        self.assertTrue(focus["keep_earned_access"])
        self.assertIn("Part 1", focus["practice_guidance"])
        self.assertIn("Targeted practice focus:", meas_rec["reason"])

    def test_milestone5_five_module_coverage_sheet_and_expansion_provisioning(self):
        # 1. Validate the 5-slot coverage sheet across all 14 topics in Grades 7-10
        errors = validate_five_module_coverage_sheet()
        self.assertEqual(errors, [])
        self.assertEqual(len(FIVE_MODULE_COVERAGE_SHEET), 14)

        meas_cov = get_topic_coverage_for_deped_code("MAT7-T2-MG-W3")
        self.assertIsNotNone(meas_cov)
        self.assertEqual(meas_cov["coverage_label"], "5/5")
        self.assertEqual(meas_cov["reviewed_count"], 5)
        self.assertEqual(meas_cov["deped_original_slots"], 3)
        self.assertEqual(meas_cov["sinag_adaptation_slots"], 2)
        self.assertTrue(meas_cov["slots"][3]["weekly_guide_paired"])
        self.assertEqual(
            meas_cov["slots"][3]["authorship_label"],
            "SINAG adaptation based on DepEd material",
        )

        # 2. Provision a Grade 7 class with baseline (1/5) first, then upgrade to 5/5 via API
        self._seed_all_starter_skills()
        classroom = Class.objects.create(
            teacher=self.teacher,
            name="Grade 7 Milestone 5 Expansion Class",
            grade_level=7,
            invite_code="G7M501",
            term1_locked=False,
            term2_locked=False,
            term3_locked=False,
        )
        Enrollment.objects.create(student=self.student, enrolled_class=classroom)
        provision_starter_modules_for_class(classroom, apply=True, include_measurement_pilot=True)

        # Baseline has 1 module per Grade 7 topic (5 topics * 1 = 5 modules)
        self.assertEqual(
            LessonModule.objects.filter(
                class_ref=classroom, skill__deped_code="MAT7-T2-MG-W3"
            ).count(),
            1,
        )

        teacher_client = APIClient()
        teacher_client.force_authenticate(user=self.teacher)
        preview_res = teacher_client.get(
            f"/api/v1/classes/{classroom.pk}/starter-packages/?include_five_module_expansion=true"
        )
        self.assertEqual(preview_res.status_code, 200, preview_res.data)
        self.assertEqual(len(preview_res.data["coverage_sheet"]), 5)
        self.assertTrue(
            all(row["coverage_label"] == "5/5" for row in preview_res.data["coverage_sheet"])
        )

        apply_res = teacher_client.post(
            f"/api/v1/classes/{classroom.pk}/starter-packages/",
            {
                "apply": True,
                "include_measurement_pilot": True,
                "include_five_module_expansion": True,
            },
            format="json",
        )
        self.assertEqual(apply_res.status_code, 200, apply_res.data)

        # Now every Grade 7 topic has 5 distinct modules (5 topics * 5 = 25 modules)
        meas_modules = list(
            LessonModule.objects.filter(
                class_ref=classroom, skill__deped_code="MAT7-T2-MG-W3"
            ).order_by("order")
        )
        self.assertEqual(len(meas_modules), 5)
        for mod in meas_modules:
            self.assertEqual(mod.items.count(), 3)
            act = mod.items.get(type="activity")
            self.assertEqual(act.quest.problems.count(), 5)

