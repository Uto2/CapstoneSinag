"""Comprehensive verification for the PDF-first Student Module Library.

Verifies:
1. Grade filtering across Grades 7-10 using SINAG grade assignment (preserving
   source original grade & quarter attribution).
2. Inventory-controlled inclusion (no non-inventory lessons, no invented weeks).
3. Explicit curriculum sequence ordering (Grade -> Term -> Week range ->
   Competency -> Related module), including Grade 7 Second Term Weeks 1-2 Unit
   Conversions and explicit review flagging for unmatched Grade 9 Term 3 lessons.
4. Verified DepEd USLeM / SLeM PDF attachments (never ADM modules, never LAS),
   inline streaming, Range requests, attachment download, X-Frame-Options
   exemption, and honest "PDF not yet available." status for unattached lessons.
5. Reading progress persistence (last_page, resume, explicit mark_read) tracked
   independently from quizzes — opening a PDF never auto-marks it finished, and
   hidden quizzes never block reading completion.
6. Full preservation of existing quiz items, QuestLines, attempts, and separate
   quiz/quest endpoints.
"""
from unittest.mock import patch
from urllib.parse import urlsplit

from django.test import TestCase
from rest_framework.test import APIClient

from sinag_core.curriculum_inventory import (
    get_library_inventory_entries,
    public_source_metadata,
)
from sinag_core.deped_starter_modules import provision_starter_modules_for_class
from sinag_core.learning_materials import (
    LEARNING_MATERIALS_ROOT,
    PACKAGE_PDF_ATTACHMENTS,
    VERIFIED_PDF_DOCUMENTS,
    verify_all_attached_pdfs,
)
from sinag_core.models import (
    Class,
    Enrollment,
    LessonItem,
    LessonItemProgress,
    LessonModule,
    LessonReadingProgress,
    Problem,
    QuestLine,
    ScaffoldedStep,
    School,
    SinagUser,
    Skill,
)


class StudentModuleLibraryTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(
            name="SINAG National High School",
            school_code="SNHS01",
            region="NCR",
        )
        self.teacher = SinagUser.objects.create_user(
            username="teacher-lib",
            password="Password123!",
            role=SinagUser.ROLE_TEACHER,
            school=self.school,
            assigned_grade_levels=[7, 8, 9, 10],
        )
        self.classes = {}
        self.students = {}
        for grade in (7, 8, 9, 10):
            classroom = Class.objects.create(
                teacher=self.teacher,
                name=f"Grade {grade} - Rizal",
                invite_code=f"LIBG{grade:02d}X",
                grade_level=grade,
                term1_locked=False,
                term2_locked=True,
                term3_locked=True,
            )
            student = SinagUser.objects.create_user(
                username=f"student-g{grade}",
                password="Password123!",
                role=SinagUser.ROLE_STUDENT,
                school=self.school,
            )
            Enrollment.objects.create(enrolled_class=classroom, student=student)
            self.classes[grade] = classroom
            self.students[grade] = student

    def _client_for(self, user):
        client = APIClient()
        client.force_authenticate(user=user)
        return client

    def test_formative_polls_have_a_separate_student_library_feed(self):
        classroom = self.classes[7]
        student = self.students[7]
        skill = Skill.objects.create(name="Formative Poll Topic", grade_level=7, term_number=1)
        module = LessonModule.objects.create(
            class_ref=classroom,
            skill=skill,
            title="Poll Check-in",
            is_published=True,
        )
        poll = LessonItem.objects.create(
            module=module,
            type="poll",
            status="published",
            title="Quick check",
            content={
                "question": "Which idea feels clearest?",
                "options": ["Angles", "Polygons"],
            },
        )
        LessonItem.objects.create(
            module=module,
            type="activity",
            status="published",
            title="This quiz is not a poll",
        )

        client = self._client_for(student)
        response = client.get("/api/v1/library/polls/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["total_polls"], 1)
        self.assertEqual(response.data["polls"][0]["id"], str(poll.pk))
        self.assertEqual(response.data["polls"][0]["options"][0], {"id": "opt_0", "label": "Angles"})
        self.assertFalse(response.data["polls"][0]["answered"])

        submitted = client.post(
            f"/api/v1/items/{poll.pk}/poll-response/",
            {"choice": "opt_0"},
            format="json",
        )
        self.assertEqual(submitted.status_code, 200)
        self.assertTrue(
            LessonItemProgress.objects.filter(
                student=student,
                item=poll,
                poll_choice="opt_0",
            ).exists()
        )
        refreshed = client.get("/api/v1/library/polls/")
        self.assertTrue(refreshed.data["polls"][0]["answered"])
        self.assertEqual(refreshed.data["polls"][0]["your_choice"], "opt_0")

    def test_verified_pdfs_and_inventory_metadata_integrity(self):
        self.assertEqual(verify_all_attached_pdfs(), [])
        # Strict verified DepEd teaching module invariant:
        # - Every registered doc is a verified USLeM/SLeM or verified DepEd teaching SLM
        # - Zero LAS worksheets, zero duplicate file uploads (unique SHA-256)
        registered_rel_paths = set()
        seen_hashes = set()
        for doc_id, doc in VERIFIED_PDF_DOCUMENTS.items():
            self.assertTrue(
                doc_id.startswith(("uslem-", "slem-", "deped-")),
                f"Unexpected document_id prefix: {doc_id}",
            )
            self.assertNotIn("LAS", doc["download_filename"])
            self.assertTrue(
                doc["download_filename"].startswith(("USLeM_", "SLeM_", "DepEd_")),
                f"Unexpected filename prefix: {doc['download_filename']}",
            )
            self.assertNotIn(
                doc["sha256"],
                seen_hashes,
                f"Duplicate PDF upload detected for {doc_id}",
            )
            seen_hashes.add(doc["sha256"])
            registered_rel_paths.add(doc["relative_path"])

        staged_rel_paths = {
            f"{grade_dir.name}/{p.name}"
            for grade_dir in LEARNING_MATERIALS_ROOT.iterdir()
            if grade_dir.is_dir()
            for p in grade_dir.glob("*.pdf")
        }
        self.assertEqual(staged_rel_paths, registered_rel_paths)

        # Regression check: fractions expansion slots resolve cleanly
        m2 = public_source_metadata("deped-g7-t1-fractions-rational-m2")
        self.assertEqual(m2["sinag_grade"], 7)
        self.assertEqual(m2["sinag_term"], 1)
        self.assertNotIn("answer_key_pages", m2)

    def test_grades_7_to_10_verified_attachments_shared_pages_and_full_coverage(self):
        # Grade 7: 100% coverage across all modules (including MATATAG Financial Planning & Rates/Speed)
        g7_client = self._client_for(self.students[7])
        g7_modules = g7_client.get("/api/v1/library/modules/").data["modules"]
        g7_by_pkg = {m["package_id"]: m for m in g7_modules}
        self.assertTrue(all(m["pdf"]["available"] for m in g7_modules))
        vol7 = g7_by_pkg["deped-g7-t2-volumes-of-solids"]
        self.assertTrue(vol7["pdf"]["available"])
        self.assertEqual(vol7["pdf"]["start_page"], 7)
        self.assertEqual(vol7["attribution"]["original_grade"], 6)
        self.assertTrue(bool(vol7["attribution"]["explanation_summary"]))

        sci7 = g7_by_pkg["deped-g7-t3-scientific-notation-probability"]
        self.assertTrue(sci7["pdf"]["available"])
        self.assertEqual(sci7["pdf"]["start_page"], 7)

        fin7 = g7_by_pkg["deped-g7-t1-financial-planning"]
        self.assertTrue(fin7["pdf"]["available"])
        self.assertEqual(fin7["pdf"]["status_label"], "PDF • Available to read")
        self.assertEqual(fin7["pdf"]["start_page"], 3)

        rates7 = g7_by_pkg["deped-g7-t1-rates-and-speed"]
        self.assertTrue(rates7["pdf"]["available"])
        self.assertEqual(rates7["pdf"]["start_page"], 10)

        # Grade 8: 100% coverage across all modules (including MATATAG Consumer Mathematics)
        g8_client = self._client_for(self.students[8])
        g8_modules = g8_client.get("/api/v1/library/modules/").data["modules"]
        g8_by_pkg = {m["package_id"]: m for m in g8_modules}
        self.assertTrue(all(m["pdf"]["available"] for m in g8_modules))
        ct = g8_by_pkg["deped-g8-t1-central-tendency"]
        self.assertTrue(ct["pdf"]["available"])
        self.assertEqual(ct["attribution"]["original_grade"], 7)
        self.assertIn("USLeM", ct["attribution"]["original_title"])

        vol8 = g8_by_pkg["deped-g8-t2-volumes-pyramids-cones-spheres"]
        self.assertTrue(vol8["pdf"]["available"])
        self.assertEqual(vol8["pdf"]["document_id"], vol7["pdf"]["document_id"])
        self.assertEqual(vol8["pdf"]["start_page"], 9)

        pyth = g8_by_pkg["deped-g8-t2-pythagorean-theorem"]
        self.assertTrue(pyth["pdf"]["available"])
        self.assertEqual(pyth["attribution"]["original_grade"], 9)
        self.assertTrue(bool(pyth["attribution"]["explanation_summary"]))

        self.assertTrue(g8_by_pkg["deped-g8-t2-triangle-inequalities"]["pdf"]["available"])
        self.assertTrue(g8_by_pkg["deped-g8-t3-measures-of-variability"]["pdf"]["available"])
        self.assertTrue(g8_by_pkg["deped-g8-t3-counting-principle-probability"]["pdf"]["available"])

        consumer = g8_by_pkg["deped-g8-t2-consumer-mathematics"]
        self.assertTrue(consumer["pdf"]["available"])
        self.assertEqual(consumer["pdf"]["status_label"], "PDF • Available to read")
        self.assertEqual(consumer["attribution"]["original_grade"], 8)

        # Grade 9: 100% coverage across all 25 modules (9 USLeM/SLeMs + 11 verified DepEd teaching modules)
        g9_client = self._client_for(self.students[9])
        g9_modules = g9_client.get("/api/v1/library/modules/").data["modules"]
        g9_by_pkg = {m["package_id"]: m for m in g9_modules}
        self.assertTrue(all(m["pdf"]["available"] for m in g9_modules))
        self.assertEqual(g9_by_pkg["deped-g9-t1-geometric-constructions"]["attribution"]["original_grade"], 7)
        self.assertEqual(g9_by_pkg["deped-g9-t1-relations-and-functions"]["attribution"]["original_grade"], 8)
        self.assertEqual(g9_by_pkg["deped-g9-t2-triangle-congruence"]["attribution"]["original_grade"], 8)
        self.assertEqual(g9_by_pkg["deped-g9-t3-right-triangle-trig"]["pdf"]["start_page"], 7)

        # Grade 10: 100% coverage across all modules (including Transformations, Absolute Value & Financial Math)
        g10_client = self._client_for(self.students[10])
        g10_modules = g10_client.get("/api/v1/library/modules/").data["modules"]
        g10_by_pkg = {m["package_id"]: m for m in g10_modules}
        self.assertTrue(all(m["pdf"]["available"] for m in g10_modules))
        self.assertTrue(g10_by_pkg["deped-g10-t1-oblique-triangles"]["pdf"]["available"])
        self.assertEqual(g10_by_pkg["deped-g10-t1-oblique-triangles"]["attribution"]["original_grade"], 9)
        self.assertTrue(g10_by_pkg["deped-g10-t3-probability-events"]["pdf"]["available"])
        self.assertEqual(
            g10_by_pkg["deped-g10-t3-probability-events-m2"]["pdf"]["document_id"],
            g9_by_pkg["deped-g9-t3-compound-probability"]["pdf"]["document_id"],
        )

        chords = g10_by_pkg["deped-g10-t3-chords-secants-tangents"]
        sectors = g10_by_pkg["deped-g10-t3-sectors-and-segments"]
        self.assertEqual(chords["pdf"]["document_id"], sectors["pdf"]["document_id"])
        self.assertEqual(chords["pdf"]["start_page"], 1)
        self.assertEqual(sectors["pdf"]["start_page"], 8)

        self.assertEqual(
            g10_by_pkg["deped-g10-t1-geometric-transformations"]["attribution"]["original_grade"],
            10,
        )
        self.assertEqual(
            g10_by_pkg["deped-g10-t1-absolute-value"]["attribution"]["original_grade"],
            10,
        )
        self.assertEqual(
            g10_by_pkg["deped-g10-t3-financial-mathematics"]["attribution"]["original_grade"],
            11,
        )

        # Stream real PDF bytes for newly added modules across Grades 7–10
        for grade, pkg_id in (
            (7, "deped-g7-t1-financial-planning"),
            (7, "deped-g7-t1-rates-and-speed"),
            (7, "deped-g7-t2-volumes-of-solids"),
            (8, "deped-g8-t2-consumer-mathematics"),
            (8, "deped-g8-t2-pythagorean-theorem"),
            (9, "deped-g9-t3-right-triangle-trig"),
            (10, "deped-g10-t1-geometric-transformations"),
            (10, "deped-g10-t1-absolute-value"),
            (10, "deped-g10-t3-financial-mathematics"),
            (10, "deped-g10-t3-probability-events"),
        ):
            client = self._client_for(self.students[grade])
            detail = client.get(f"/api/v1/library/modules/{pkg_id}/")
            self.assertEqual(detail.status_code, 200)
            parsed = urlsplit(detail.data["pdf"]["view_url"])
            stream = client.get(parsed.path + "?" + parsed.query)
            self.assertEqual(stream.status_code, 200)
            self.assertEqual(stream["Content-Type"], "application/pdf")
            first_bytes = b"".join(stream.streaming_content)[:5]
            stream.close()
            self.assertEqual(first_bytes, b"%PDF-")

    def test_grade_filtering_across_grades_7_to_10_and_all_three_terms(self):
        for grade in (7, 8, 9, 10):
            client = self._client_for(self.students[grade])
            res = client.get("/api/v1/library/modules/")
            self.assertEqual(res.status_code, 200, res.data)
            self.assertEqual(res.data["grade_level"], grade)
            modules = res.data["modules"]
            self.assertGreater(len(modules), 0)
            self.assertTrue(all(m["sinag_grade"] == grade for m in modules))
            # All three terms are browsable for the student's grade
            terms_present = {m["sinag_term"] for m in modules}
            self.assertEqual(terms_present, {1, 2, 3})
            self.assertEqual(
                [t["label"] for t in res.data["terms"]],
                ["First Term", "Second Term", "Third Term"],
            )
            # No quizzes, polls, activities, or answer keys leak into library payload
            for m in modules:
                self.assertNotIn("items", m)
                self.assertNotIn("quiz_count", m)
                self.assertNotIn("answer_key_pages", m["attribution"])
                self.assertEqual(m["material_label"], "Unified Supplementary Learning Material")

        # Cross-grade access is strictly denied (Grade 7 student cannot open Grade 8 module)
        g7_client = self._client_for(self.students[7])
        denied = g7_client.get("/api/v1/library/modules/deped-g8-t1-factoring-quadratics/")
        self.assertEqual(denied.status_code, 403)

    def test_inventory_controls_inclusion_and_excludes_custom_non_inventory_modules(self):
        # Add a non-inventory teacher module to Grade 7 class
        custom_skill = Skill.objects.create(
            name="Extra Custom Workshop",
            grade_level=7,
            term_number=1,
        )
        custom_mod = LessonModule.objects.create(
            class_ref=self.classes[7],
            skill=custom_skill,
            title="Custom Teacher Bonus Module",
            is_published=True,
        )
        LessonItem.objects.create(
            module=custom_mod,
            type="note",
            status="published",
            title="Custom Note",
            content={"text": "Custom text"},
        )

        g7_client = self._client_for(self.students[7])
        res = g7_client.get("/api/v1/library/modules/")
        self.assertEqual(res.status_code, 200)
        titles = [m["title"] for m in res.data["modules"]]
        self.assertNotIn("Custom Teacher Bonus Module", titles)
        # Lookup of non-inventory module UUID returns 404 from library detail
        self.assertEqual(
            g7_client.get(f"/api/v1/library/modules/{custom_mod.pk}/").status_code,
            404,
        )

    def test_explicit_curriculum_ordering_grade7_unit_conversions_and_percentages(self):
        g7_client = self._client_for(self.students[7])
        res = g7_client.get("/api/v1/library/modules/")
        self.assertEqual(res.status_code, 200)
        modules = res.data["modules"]

        # Check First Term sequence: Polygons (W1) -> Angles (W2) -> Polygon Angles (W3) -> Percentages (W4) -> Financial Planning (W5) -> Rates (W6) -> Fractions (W7, W8-9) -> Roots (W10)
        t1 = [m for m in modules if m["sinag_term"] == 1]
        t1_pkgs = [m["package_id"] for m in t1]
        expected_order_anchors = [
            "deped-g7-t1-polygons",
            "deped-g7-t1-angles-parallel-lines",
            "deped-g7-t1-polygon-angles",
            "deped-g7-t1-percentages",
            "deped-g7-t1-financial-planning",
            "deped-g7-t1-rates-and-speed",
            "deped-g7-t1-fractions-rational-m2",
            "deped-g7-t1-fractions-rational-numbers",
            "deped-g7-t1-roots-irrational-numbers",
        ]
        anchor_indices = [t1_pkgs.index(pkg) for pkg in expected_order_anchors]
        self.assertEqual(anchor_indices, sorted(anchor_indices))

        # Grade 7 Term 1 Week 2 is Angle Pairs & Classifying Polygons (transversals moved to Grade 9 T1 W2)
        g7_w2 = next(m for m in t1 if m["package_id"] == "deped-g7-t1-angles-parallel-lines")
        self.assertEqual(g7_w2["title"], "Angle Pairs & Classifying Polygons")
        self.assertEqual(g7_w2["week_label"], "Week 2")
        self.assertNotIn("deped-g7-t1-angles-parallel-lines-m4", t1_pkgs)
        self.assertNotIn("deped-g7-t1-angles-parallel-lines-m5", t1_pkgs)

        # Percentages (Week 4) has the verified Grade 6 Q2 W4 SLeM attached with preserved attribution
        pct = next(m for m in t1 if m["package_id"] == "deped-g7-t1-percentages")
        self.assertEqual(pct["week_label"], "Week 4")
        self.assertEqual(pct["placement_status"], "matched")
        self.assertTrue(pct["pdf"]["available"])
        self.assertEqual(pct["pdf"]["status_label"], "PDF • Available to read")
        self.assertEqual(pct["pdf"]["page_count"], 10)
        self.assertEqual(pct["attribution"]["original_grade"], 6)
        self.assertIn("Quarter 2", pct["attribution"]["original_quarter"])
        self.assertIn("SLeM", pct["attribution"]["original_title"])

        # Polygons (Week 1) has verified USLeM-Gr7_Q3_Wk5 attached (not an ADM module)
        poly = next(m for m in t1 if m["package_id"] == "deped-g7-t1-polygons")
        self.assertEqual(poly["week_label"], "Week 1")
        self.assertTrue(poly["pdf"]["available"])
        self.assertIn("USLeM-Gr7_Q3_Wk5", poly["attribution"]["original_title"])

        # Financial Planning (Week 5) has the verified MATATAG Grade 7 Q1 Week 5 PDF attached
        fin = next(m for m in t1 if m["package_id"] == "deped-g7-t1-financial-planning")
        self.assertTrue(fin["pdf"]["available"])
        self.assertEqual(fin["pdf"]["status_label"], "PDF • Available to read")

        # Check Second Term example from spec: Unit conversions -> Weeks 1-2 (first in Term 2!)
        t2 = [m for m in modules if m["sinag_term"] == 2]
        self.assertEqual(t2[0]["package_id"], "deped-g7-t2-measurement-units")
        self.assertEqual(t2[0]["week_start"], 1)
        self.assertEqual(t2[0]["week_end"], 2)
        self.assertEqual(t2[0]["week_label"], "Weeks 1–2")
        self.assertTrue(t2[0]["pdf"]["available"])
        self.assertEqual(t2[0]["pdf"]["status_label"], "PDF • Available to read")

        # Shared PDF opens at distinct assigned pages (Integers p.1 vs Integer Operations p.4)
        t2_int = next(m for m in t2 if m["package_id"] == "deped-g7-t2-integers-number-line")
        t3_int = next(m for m in modules if m["package_id"] == "deped-g7-t3-integer-operations")
        self.assertEqual(t2_int["pdf"]["document_id"], t3_int["pdf"]["document_id"])
        self.assertEqual(t2_int["pdf"]["start_page"], 1)
        self.assertEqual(t3_int["pdf"]["start_page"], 4)

        # Check Second Term order: Unit Conversions (W1-2) -> Volumes (W3-4) -> Sets (W5) -> Data Collection (W6) -> Freq Dist (W7-8) -> Integers (W9-10)
        t2_pkgs = [m["package_id"] for m in t2]
        t2_anchors = [
            "deped-g7-t2-measurement-units",
            "deped-g7-t2-volumes-of-solids",
            "deped-g7-t2-sets-venn-diagrams",
            "deped-g7-t2-frequency-distributions-m2",
            "deped-g7-t2-frequency-distributions",
            "deped-g7-t2-integers-number-line",
        ]
        t2_indices = [t2_pkgs.index(pkg) for pkg in t2_anchors]
        self.assertEqual(t2_indices, sorted(t2_indices))

    def test_grade9_official_bow_term3_order_and_term1_review_flag(self):
        g9_client = self._client_for(self.students[9])
        res3 = g9_client.get("/api/v1/library/modules/?term=3")
        self.assertEqual(res3.status_code, 200)
        t3_pkgs = [m["package_id"] for m in res3.data["modules"]]
        by_pkg3 = {m["package_id"]: m for m in res3.data["modules"]}

        # Official DepEd [G9] Mathematics BOW Term 3 sequence (all 10 matched)
        expected_t3_order = [
            "deped-g9-t3-triangle-similarity",
            "deped-g9-t3-variation",
            "deped-g9-t3-triangle-theorems",
            "deped-g9-t3-right-triangle-trig",
            "deped-g9-t3-right-triangle-trig-m2",
            "deped-g9-t3-right-triangle-trig-m3",
            "deped-g9-t3-right-triangle-trig-m4",
            "deped-g9-t3-right-triangle-trig-m5",
            "deped-g9-t3-statistical-data-analysis",
            "deped-g9-t3-compound-probability",
        ]
        self.assertEqual(t3_pkgs, expected_t3_order)
        self.assertTrue(all(m["placement_status"] == "matched" for m in res3.data["modules"]))
        self.assertEqual(by_pkg3["deped-g9-t3-triangle-similarity"]["week_label"], "Weeks 1–3")
        self.assertEqual(by_pkg3["deped-g9-t3-variation"]["week_label"], "Weeks 2–4")
        self.assertEqual(by_pkg3["deped-g9-t3-right-triangle-trig"]["week_label"], "Weeks 5–7")
        self.assertEqual(by_pkg3["deped-g9-t3-right-triangle-trig-m5"]["week_label"], "Week 8")
        self.assertEqual(by_pkg3["deped-g9-t3-statistical-data-analysis"]["week_label"], "Week 9")
        self.assertEqual(by_pkg3["deped-g9-t3-compound-probability"]["week_label"], "Weeks 9–10")

        # Term 1 now includes Parallel Lines Cut by a Transversal in Week 2 (right after Week 1 Constructions)
        res1 = g9_client.get("/api/v1/library/modules/?term=1")
        self.assertEqual(res1.status_code, 200)
        t1_pkgs = [m["package_id"] for m in res1.data["modules"]]
        by_pkg1 = {m["package_id"]: m for m in res1.data["modules"]}
        self.assertEqual(t1_pkgs[0], "deped-g9-t1-geometric-constructions")
        self.assertEqual(t1_pkgs[1], "deped-g7-t1-angles-parallel-lines-m4")
        self.assertEqual(t1_pkgs[2], "deped-g7-t1-angles-parallel-lines-m5")
        self.assertEqual(by_pkg1["deped-g7-t1-angles-parallel-lines-m4"]["week_label"], "Week 2")
        self.assertEqual(by_pkg1["deped-g7-t1-angles-parallel-lines-m5"]["week_label"], "Week 2")
        self.assertNotIn("deped-g9-t1-parallelograms-transversals-m5", by_pkg1)

        # Midline & Trapezoid Median (-m5) is now placed in Grade 9 Term 2 (Weeks 1–2, 4)
        res2 = g9_client.get("/api/v1/library/modules/?term=2")
        self.assertEqual(res2.status_code, 200)
        by_pkg2 = {m["package_id"]: m for m in res2.data["modules"]}
        self.assertEqual(by_pkg2["deped-g9-t2-kite-properties"]["title"], "Properties of Trapezoids & Kites")
        m5 = by_pkg2["deped-g9-t1-parallelograms-transversals-m5"]
        self.assertEqual(m5["placement_status"], "matched")
        self.assertEqual(m5["sinag_term"], 2)
        self.assertEqual(m5["week_label"], "Weeks 1–2, 4")

        # All 115 existing inventory modules across Grades 7–10 are now matched to the official BOW
        all_entries = get_library_inventory_entries(published_only=False)
        self.assertEqual(len(all_entries), 115)
        self.assertTrue(all(e["placement_status"] == "matched" for e in all_entries))

    def test_skill_tree_follows_official_bow_order_across_grades_7_to_10(self):
        from sinag_core.deped_starter_modules import ensure_trimester_bow_skills

        ensure_trimester_bow_skills(apply=True)

        # Grade 7 Skill Tree: Week 1 Polygons -> Week 2 Angle Pairs & Classifying Polygons -> ... -> Week 10 Roots
        # Term 2: Unit Conversions (W1–2) MUST come BEFORE Data Collection (W6–8)
        g7_res = self._client_for(self.students[7]).get("/api/v1/classes/my-lesson-modules/")
        self.assertEqual(g7_res.status_code, 200)
        g7_t1 = [s for s in g7_res.data["skills"] if s["term_number"] == 1]
        self.assertEqual(
            [s["deped_code"] for s in g7_t1],
            [
                "MAT7-T1-MG-W1",
                "MAT7-T1-MG-W2",
                "MAT7-T1-MG-W4",
                "MAT7-T1-NA-W5",
                "MAT7-T1-NA-W6B",
                "MAT7-T1-NA-W8",
                "MAT7-T1-NA-W7",
                "MAT7-T1-NA-W9",
            ],
        )
        self.assertEqual(g7_t1[1]["display_name"], "Angle Pairs & Classifying Polygons")
        self.assertEqual(g7_t1[1]["week_label"], "Week 2")

        g7_t2 = [s for s in g7_res.data["skills"] if s["term_number"] == 2]
        self.assertEqual(
            [s["deped_code"] for s in g7_t2],
            [
                "MAT7-T2-MG-W3",
                "MAT7-T2-MG-W4",
                "MAT7-T2-NA-W5",
                "MAT7-T2-DP-W7",
                "MAT7-T2-NA-W6",
            ],
        )
        self.assertEqual(g7_t2[0]["week_label"], "Weeks 1–2")

        # Grade 8 Skill Tree: Term 1 starts with W1 Central Tendency -> W2–5 Polynomials -> W3–5 Factoring
        g8_res = self._client_for(self.students[8]).get("/api/v1/classes/my-lesson-modules/")
        self.assertEqual(g8_res.status_code, 200)
        g8_t1 = [s for s in g8_res.data["skills"] if s["term_number"] == 1]
        self.assertEqual(
            [s["deped_code"] for s in g8_t1],
            ["MAT8-T1-DP-W1", "MAT8-T1-NA-W2", "MAT8-T1-NA-W3", "MAT8-T1-NA-W5", "MAT8-T1-NA-W7"],
        )
        self.assertEqual(g8_t1[0]["week_label"], "Week 1")

        # Grade 9 Skill Tree: Term 1 W1 Constructions -> W3–4 Relations -> W5–6 Linear -> W7–10 Parallelograms
        g9_res = self._client_for(self.students[9]).get("/api/v1/classes/my-lesson-modules/")
        self.assertEqual(g9_res.status_code, 200)
        g9_t1 = [s for s in g9_res.data["skills"] if s["term_number"] == 1]
        self.assertEqual(
            [s["deped_code"] for s in g9_t1],
            ["MAT9-T1-MG-W1", "MAT9-T1-NA-W5", "MAT9-T1-NA-W7", "MAT9-T1-MG-W2"],
        )
        self.assertEqual(g9_t1[3]["display_name"], "Quadrilaterals & Parallelograms")

        g9_t2 = [s for s in g9_res.data["skills"] if s["term_number"] == 2]
        self.assertEqual(g9_t2[0]["display_name"], "Properties of Trapezoids & Kites")
        self.assertEqual(g9_t2[0]["week_label"], "Weeks 1–2")

        # Grade 10 Skill Tree: Term 1 Oblique Triangles (W1–2, 4) comes BEFORE Measures of Position (W8–10)
        g10_res = self._client_for(self.students[10]).get("/api/v1/classes/my-lesson-modules/")
        self.assertEqual(g10_res.status_code, 200)
        g10_t1 = [s for s in g10_res.data["skills"] if s["term_number"] == 1]
        self.assertEqual(
            [s["deped_code"] for s in g10_t1],
            [
                "MAT10-T1-MG-W1",
                "MAT10-T1-MG-W3",
                "MAT10-T1-NA-W5",
                "MAT10-T1-NA-W6",
                "MAT10-T1-DP-W8",
                "MAT10-T1-DP-W9",
            ],
        )
        self.assertEqual(g10_t1[3]["week_label"], "Weeks 7–8")

        g10_t3 = [s for s in g10_res.data["skills"] if s["term_number"] == 3]
        self.assertEqual(
            [s["deped_code"] for s in g10_t3],
            ["MAT10-T3-DP-W2", "MAT10-T3-NA-W1", "MAT10-T3-MG-W4", "MAT10-T3-MG-W6", "MAT10-T3-MG-W8"],
        )

        # Admin /api/v1/admin/skills/ also sorts strictly by official BOW week (not alphabetically)
        admin = SinagUser.objects.create_user(
            username="admin-bow-check",
            password="Password123!",
            role=SinagUser.ROLE_ADMIN,
            is_staff=True,
            is_superuser=True,
            school=self.school,
        )
        admin_res = self._client_for(admin).get("/api/v1/admin/skills/?grade_level=7&term_number=1")
        self.assertEqual(admin_res.status_code, 200)
        self.assertEqual(
            [s["deped_code"] for s in admin_res.data],
            [
                "MAT7-T1-MG-W1",
                "MAT7-T1-MG-W2",
                "MAT7-T1-MG-W4",
                "MAT7-T1-NA-W5",
                "MAT7-T1-NA-W6B",
                "MAT7-T1-NA-W8",
                "MAT7-T1-NA-W7",
                "MAT7-T1-NA-W9",
            ],
        )
        self.assertEqual(admin_res.data[0]["week_label"], "Week 1")
        self.assertEqual(admin_res.data[-1]["week_label"], "Week 10")

        # Teacher Knowledge Heatmap (/analytics/), Teacher Content (/skills/), and Admin Mastery Heatmap
        # must match the Student Skill Tree order 1-to-1 across Grades 7–10
        teacher_client = self._client_for(self.teacher)
        admin_mastery_res = self._client_for(admin).get("/api/v1/admin/analytics/mastery/")
        self.assertEqual(admin_mastery_res.status_code, 200)
        admin_mastery_skills = admin_mastery_res.data["skills"]

        for grade in (7, 8, 9, 10):
            classroom = self.classes[grade]
            student_tree_res = self._client_for(self.students[grade]).get("/api/v1/classes/my-lesson-modules/")
            self.assertEqual(student_tree_res.status_code, 200)
            expected_ids = [s["id"] for s in student_tree_res.data["skills"]]
            expected_codes = [s["deped_code"] for s in student_tree_res.data["skills"]]

            # Knowledge Heatmap (/classes/<id>/analytics/)
            heatmap_res = teacher_client.get(f"/api/v1/classes/{classroom.pk}/analytics/")
            self.assertEqual(heatmap_res.status_code, 200)
            self.assertEqual([s["id"] for s in heatmap_res.data["skills"]], expected_ids)
            self.assertEqual([s["deped_code"] for s in heatmap_res.data["skills"]], expected_codes)
            self.assertEqual(
                [s["skill_id"] for s in heatmap_res.data["students"][0]["skill_insights"]],
                expected_ids,
            )

            # Teacher Content (/classes/<id>/skills/)
            content_skills_res = teacher_client.get(f"/api/v1/classes/{classroom.pk}/skills/")
            self.assertEqual(content_skills_res.status_code, 200)
            self.assertEqual([s["id"] for s in content_skills_res.data], expected_ids)
            self.assertEqual([s["deped_code"] for s in content_skills_res.data], expected_codes)

            # Admin Mastery Heatmap (/admin/analytics/mastery/)
            grade_admin_ids = [
                s["id"] for s in admin_mastery_skills if s["grade_level"] == grade
            ]
            self.assertEqual(grade_admin_ids, expected_ids)

    def test_pdf_inline_streaming_download_and_range_requests(self):
        g7_client = self._client_for(self.students[7])
        detail = g7_client.get("/api/v1/library/modules/deped-g7-t1-percentages/")
        self.assertEqual(detail.status_code, 200)
        pdf = detail.data["pdf"]
        self.assertTrue(pdf["available"])
        self.assertTrue(pdf["view_url"])
        self.assertTrue(pdf["download_url"])

        # Inline open returns actual PDF bytes and is frame-embeddable
        parsed_view = urlsplit(pdf["view_url"])
        inline_res = g7_client.get(parsed_view.path + "?" + parsed_view.query)
        self.assertEqual(inline_res.status_code, 200)
        self.assertEqual(inline_res["Content-Type"], "application/pdf")
        self.assertIn("inline", inline_res["Content-Disposition"])
        self.assertNotEqual(inline_res.get("X-Frame-Options"), "DENY")
        first_bytes = b"".join(inline_res.streaming_content)[:5]
        inline_res.close()
        self.assertEqual(first_bytes, b"%PDF-")

        # Download open returns attachment disposition
        parsed_dl = urlsplit(pdf["download_url"])
        dl_res = g7_client.get(parsed_dl.path + "?" + parsed_dl.query)
        self.assertEqual(dl_res.status_code, 200)
        self.assertIn("attachment", dl_res["Content-Disposition"])
        dl_res.close()

        # Byte-range request returns 206 Partial Content
        range_res = g7_client.get(
            parsed_view.path + "?" + parsed_view.query,
            HTTP_RANGE="bytes=0-15",
        )
        self.assertEqual(range_res.status_code, 206)
        self.assertEqual(len(range_res.content), 16)
        self.assertTrue(range_res.content.startswith(b"%PDF-"))

        # Unattached PDF lesson returns honest 404 on pdf-link (never substitutes notes)
        with patch.dict(PACKAGE_PDF_ATTACHMENTS, clear=False) as patched:
            patched.pop("deped-g7-t1-financial-planning", None)
            missing = g7_client.get("/api/v1/library/modules/deped-g7-t1-financial-planning/pdf-link/")
        self.assertEqual(missing.status_code, 404)
        self.assertEqual(missing.data["status_label"], "PDF not yet available.")

    def test_reading_progress_independent_of_quizzes_and_not_auto_finished(self):
        # Create a real Grade 7 Percentages module with note, poll, and quiz items intact
        pct_skill = Skill.objects.create(
            name="Percentages",
            deped_code="MAT7-T1-NA-W5",
            domain="Number and Algebra",
            grade_level=7,
            term_number=1,
        )
        pct_mod = LessonModule.objects.create(
            class_ref=self.classes[7],
            skill=pct_skill,
            title="Term 1 Module 5: Percentages",
            is_published=True,
        )
        quest = QuestLine.objects.create(
            skill=pct_skill,
            name="Percentage Increase & Decrease Quiz",
            created_by=self.teacher,
            is_shared=False,
            assigned_class=self.classes[7],
        )
        prob = Problem.objects.create(quest=quest, text="What is 25% of 160?")
        ScaffoldedStep.objects.create(
            problem=prob,
            skill=pct_skill,
            step_order=1,
            instruction="Enter the value.",
            expected_regex="40",
            expected_display="40",
        )
        LessonItem.objects.create(
            module=pct_mod,
            type="note",
            status="published",
            title="Lesson Guide: Percentages",
            content={"text": "Stored lecture note", "package_id": "deped-g7-t1-percentages"},
            generation_metadata={"starter_package_id": "deped-g7-t1-percentages"},
            order=1,
        )
        LessonItem.objects.create(
            module=pct_mod,
            type="poll",
            status="published",
            title="Check Your Understanding: Percentages",
            content={"question": "Which value goes in the denominator?", "options": ["Original", "New"]},
            generation_metadata={"starter_package_id": "deped-g7-t1-percentages"},
            order=2,
        )
        LessonItem.objects.create(
            module=pct_mod,
            type="activity",
            status="published",
            title="Percentage Increase & Decrease Quiz",
            quest=quest,
            generation_metadata={"starter_package_id": "deped-g7-t1-percentages"},
            order=3,
        )

        quiz_items_before = LessonItem.objects.filter(
            module__class_ref=self.classes[7], type="activity"
        ).count()
        poll_items_before = LessonItem.objects.filter(
            module__class_ref=self.classes[7], type="poll"
        ).count()
        self.assertEqual(quiz_items_before, 1)
        self.assertEqual(poll_items_before, 1)

        g7_client = self._client_for(self.students[7])
        # Opening PDF and navigating to page 6 saves page position, does NOT auto-mark as read
        r1 = g7_client.post(
            "/api/v1/library/modules/deped-g7-t1-percentages/reading-progress/",
            {"last_page": 6, "total_pages": 10},
            format="json",
        )
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.data["reading_progress"]["last_page"], 6)
        self.assertEqual(r1.data["reading_progress"]["max_page_reached"], 6)
        self.assertFalse(r1.data["reading_progress"]["is_read"])

        # Explicitly marking as read succeeds even though the module's quiz was never taken
        r2 = g7_client.post(
            "/api/v1/library/modules/deped-g7-t1-percentages/reading-progress/",
            {"last_page": 10, "is_read": True},
            format="json",
        )
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.data["reading_progress"]["last_page"], 10)
        self.assertTrue(r2.data["reading_progress"]["is_read"])
        self.assertIsNotNone(r2.data["reading_progress"]["read_completed_at"])

        # Re-fetching library reflects saved reading progress and page position
        listing = g7_client.get("/api/v1/library/modules/?term=1")
        pct = next(m for m in listing.data["modules"] if m["package_id"] == "deped-g7-t1-percentages")
        self.assertEqual(pct["reading_progress"]["last_page"], 10)
        self.assertTrue(pct["reading_progress"]["is_read"])

        # Existing quiz items and polls remain completely preserved in DB
        self.assertEqual(
            LessonItem.objects.filter(module__class_ref=self.classes[7], type="activity").count(),
            quiz_items_before,
        )
        self.assertEqual(
            LessonItem.objects.filter(module__class_ref=self.classes[7], type="poll").count(),
            poll_items_before,
        )
        # Separate existing quiz/module endpoints remain intact
        legacy = g7_client.get("/api/v1/classes/my-lesson-modules/")
        self.assertEqual(legacy.status_code, 200)
        self.assertGreater(len(legacy.data["modules"]), 0)
