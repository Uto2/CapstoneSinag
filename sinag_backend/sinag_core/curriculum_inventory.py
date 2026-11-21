"""Official DepEd SLM & SINAG Three-Term BOW Starter Curriculum Inventory.

Records verified source provenance for all 13 baseline starter modules plus the
Grade 7 Measurement pilot package (`deped-g7-t2-measurement-units`).

Key invariants enforced by this module:
1. Original DepEd SLM quarter (`original_quarter`) is stored separately from
   SINAG's local Three-Term BOW placement (`sinag_term`).
2. Cross-grade references (such as Grade 10 Term 2 `MAT10-T2-NA-W3` citing
   Grade 9 `CO_Q2_Mathematics9_Module 9`) are explicitly documented with their
   disposition (`keep`, `revise`, or `replace`).
3. Official DepEd source material (`deped_slm_adaptation`), SINAG-authored
   formative/assessment items (`sinag_authored`), and AI drafts (`ai_draft`)
   are explicitly distinguished in `content_authorship`.
4. Answer-key page numbers (`answer_key_pages`) are recorded only in the
   operator/teacher inventory and stripped from `public_source_metadata()` so
   they never appear in student assessment payloads.
5. External reference URLs (`source_url`, `portal_url`) are labeled with
   `requires_connection=True`.
"""

DEPED_LR_PORTAL_MATH_URL = (
    "https://sites.google.com/deped.gov.ph/deped-lrportal/subjects/grade-7-10/mathematics"
)
DEPED_G7_Q2_COLLECTION_URL = "https://lrmds.deped.gov.ph/detail/21723"
DEPED_PERMITTED_REUSE = (
    "Republic Act No. 8293, Section 176 — Philippine Government works permissible "
    "for non-commercial educational classroom adaptation with DepEd attribution."
)


STARTER_CURRICULUM_INVENTORY = [
    # =========================================================================
    # GRADE 7 (4 Existing Baseline Starters + 1 New Reviewed Measurement Pilot)
    # =========================================================================
    {
        "package_id": "deped-g7-t1-angles-parallel-lines",
        "package_version": 1,
        "deped_code": "MAT7-T1-MG-W2",
        "topic": "Angles & Parallel Lines",
        "topic_key": "g7_t1_parallel_lines_and_transversals",
        "competency": (
            "Classify angle pairs (complementary, supplementary, vertical, and linear pair) "
            "and determine angle measures formed by parallel lines cut by a transversal."
        ),
        "original_title": (
            "CO_Q3_Mathematics 7_Module 2: Angles; "
            "CO_Q3_Mathematics 7_Module 3: Parallel Lines Cut by a Transversal"
        ),
        "original_edition": "First Edition, 2020 (DepEd Central Office ADM Self-Learning Module)",
        "original_quarter": "Quarter 3",
        "exact_pages": "Module 2 pp. 4-16; Module 3 pp. 5-18",
        "answer_key_pages": "Module 2 p. 23; Module 3 p. 24",
        "issuer": "Department of Education (DepEd) Central Office — Bureau of Learning Resources (BLR)",
        "source_url": DEPED_LR_PORTAL_MATH_URL,
        "portal_url": DEPED_LR_PORTAL_MATH_URL,
        "requires_connection": True,
        "permitted_reuse": DEPED_PERMITTED_REUSE,
        "sinag_grade": 7,
        "sinag_term": 1,
        "bow_pdf_pages": [3],
        "micro_skill_ids": [
            "g7_t1_identify_complementary_angles",
            "g7_t1_identify_supplementary_angles",
            "g7_t1_find_a_missing_vertical_angle",
            "g7_t1_find_an_adjacent_angle_on_a_straight_line",
            "g7_t1_identify_angle_pair_types_on_a_transversal",
            "g7_t1_calculate_missing_transversal_angles",
            "g7_t1_solve_for_x_in_transversal_angle_equations",
        ],
        "content_authorship": {
            "reading": "deped_slm_adaptation",
            "worked_examples": "deped_slm_adaptation",
            "guided_practice_poll": "sinag_authored",
            "assessment_problems": "sinag_authored_from_deped_slm",
            "ai_draft": False,
        },
        "cross_grade_reference": None,
        "reviewer": "SINAG Mathematics Curriculum Audit (Baseline 1/5 reviewed)",
        "disposition": "keep",
        "disposition_notes": (
            "Original 2020 SLM is from Quarter 3; placed in SINAG Grade 7 Term 1 "
            "per the 2026 Three-Term MATATAG BOW (PDF p. 3). Original quarter preserved."
        ),
    },
    {
        "package_id": "deped-g7-t1-fractions-rational-numbers",
        "package_version": 1,
        "deped_code": "MAT7-T1-NA-W7",
        "topic": "Fractions",
        "topic_key": "g7_t1_rational_numbers",
        "competency": (
            "Perform operations on rational numbers (addition, subtraction, multiplication, "
            "and division of fractions) and solve multi-step word problems."
        ),
        "original_title": "CO_Q1_Mathematics 7_Module 6: Operations on Rational Numbers",
        "original_edition": "First Edition, 2020 (DepEd Central Office ADM Self-Learning Module)",
        "original_quarter": "Quarter 1",
        "exact_pages": "Module 6 pp. 4-19",
        "answer_key_pages": "Module 6 p. 25",
        "issuer": "Department of Education (DepEd) Central Office — Bureau of Learning Resources (BLR)",
        "source_url": DEPED_LR_PORTAL_MATH_URL,
        "portal_url": DEPED_LR_PORTAL_MATH_URL,
        "requires_connection": True,
        "permitted_reuse": DEPED_PERMITTED_REUSE,
        "sinag_grade": 7,
        "sinag_term": 1,
        "bow_pdf_pages": [4],
        "micro_skill_ids": [
            "g7_t1_compare_and_order_rational_numbers",
            "g7_t1_add_and_subtract_rational_numbers",
            "g7_t1_multiply_and_divide_rational_numbers",
            "g7_t1_convert_between_fractions_decimals_and_percentages",
        ],
        "content_authorship": {
            "reading": "deped_slm_adaptation",
            "worked_examples": "deped_slm_adaptation",
            "guided_practice_poll": "sinag_authored",
            "assessment_problems": "sinag_authored_from_deped_slm",
            "ai_draft": False,
        },
        "cross_grade_reference": None,
        "reviewer": "SINAG Mathematics Curriculum Audit (Baseline 1/5 reviewed)",
        "disposition": "keep",
        "disposition_notes": "Aligned with Grade 7 Term 1 Rational Numbers (BOW PDF p. 4).",
    },
    {
        "package_id": "deped-g7-t2-measurement-units",
        "package_version": 1,
        "deped_code": "MAT7-T2-MG-W3",
        "topic": "Unit conversions",
        "topic_key": "g7_t2_unit_conversions",
        "competency": (
            "Approximate measurements of length, weight/mass, volume/capacity, time, and temperature "
            "using appropriate units and reasonable benchmarks (Module 1), and convert measurements "
            "from one unit to another in both Metric (SI) and English/Customary systems to solve "
            "multi-step problems (Module 2)."
        ),
        "original_title": (
            "CO_Q2_Mathematics 7_Module 1: Approximating Measurement; "
            "CO_Q2_Mathematics 7_Module 2: Solving Problems Involving Conversion of Units"
        ),
        "original_edition": "2022 Edition, DepEd Grade 7 Quarter 2 SLM Collection (LRMDS ID 21723)",
        "original_quarter": "Quarter 2",
        "exact_pages": (
            "CO_Q2_Mathematics 7_Module 1 (Approximating Measurement) pp. 4-15; "
            "CO_Q2_Mathematics 7_Module 2 (Solving Problems Involving Conversion of Units) pp. 4-18"
        ),
        "answer_key_pages": "Module 1 p. 21; Module 2 p. 24",
        "issuer": "Department of Education (DepEd) Central Office — Bureau of Learning Resources (LRMDS #21723)",
        "source_url": DEPED_G7_Q2_COLLECTION_URL,
        "portal_url": DEPED_LR_PORTAL_MATH_URL,
        "requires_connection": True,
        "permitted_reuse": DEPED_PERMITTED_REUSE,
        "sinag_grade": 7,
        "sinag_term": 2,
        "bow_pdf_pages": [5],
        "micro_skill_ids": [
            "g7_t2_convert_metric_length_units",
            "g7_t2_convert_metric_mass_units",
            "g7_t2_convert_metric_capacity_units",
            "g7_t2_convert_measures_across_si_and_customary_systems",
        ],
        "distinct_objectives": [
            {
                "objective_code": "M7-Q2-M1-ESTIMATION",
                "title": "Approximating Measurement: Unit Choice & Benchmark Estimation",
                "source_module": "CO_Q2_Mathematics 7_Module 1: Approximating Measurement",
                "source_pages": "pp. 4-15",
            },
            {
                "objective_code": "M7-Q2-M2-CONVERSION",
                "title": "Solving Problems Involving Conversion of Units: Exact Metric & Customary Conversion",
                "source_module": "CO_Q2_Mathematics 7_Module 2: Solving Problems Involving Conversion of Units",
                "source_pages": "pp. 4-18",
            },
        ],
        "learning_parts": [
            "cited_reading",
            "worked_example",
            "guided_practice",
            "fresh_assessment",
            "evidence_based_next_step",
        ],
        "content_authorship": {
            "reading": "deped_slm_adaptation",
            "worked_examples": "deped_slm_adaptation",
            "guided_practice_poll": "sinag_authored",
            "assessment_problems": "sinag_authored_from_deped_slm",
            "ai_draft": False,
        },
        "cross_grade_reference": None,
        "reviewer": "SINAG Mathematics Teacher Pilot Review (Grade 7 Measurement Sequence)",
        "disposition": "keep",
        "disposition_notes": (
            "Pilot Measurement package separating Approximating Measurement (Module 1: unit choice "
            "and estimation) from Solving Problems Involving Conversion of Units (Module 2: exact "
            "conversion) across five structured learning parts."
        ),
    },
    {
        "package_id": "deped-g7-t2-frequency-distributions",
        "package_version": 1,
        "deped_code": "MAT7-T2-DP-W7",
        "topic": "Data Collection and Frequency Distribution Tables",
        "topic_key": "g7_t2_data_collection_and_graphs_pie_bar_line_stem_and_leaf",
        "competency": "Gather statistical data and organize data in a frequency distribution table.",
        "original_title": "CO_Q4_Mathematics 7_Module 2: Data Gathering and Organizing",
        "original_edition": "First Edition, 2020 (DepEd Central Office ADM Self-Learning Module)",
        "original_quarter": "Quarter 4",
        "exact_pages": "Module 2 pp. 4-17",
        "answer_key_pages": "Module 2 p. 22",
        "issuer": "Department of Education (DepEd) Central Office — Bureau of Learning Resources (BLR)",
        "source_url": DEPED_LR_PORTAL_MATH_URL,
        "portal_url": DEPED_LR_PORTAL_MATH_URL,
        "requires_connection": True,
        "permitted_reuse": DEPED_PERMITTED_REUSE,
        "sinag_grade": 7,
        "sinag_term": 2,
        "bow_pdf_pages": [5, 6],
        "micro_skill_ids": [
            "g7_t2_choose_appropriate_data_collection_and_graph_type",
            "g7_t2_construct_and_read_bar_and_line_graphs",
            "g7_t2_interpret_pie_charts_using_fractions_and_angles",
            "g7_t2_read_and_interpret_stem_and_leaf_plots",
        ],
        "content_authorship": {
            "reading": "deped_slm_adaptation",
            "worked_examples": "deped_slm_adaptation",
            "guided_practice_poll": "sinag_authored",
            "assessment_problems": "sinag_authored_from_deped_slm",
            "ai_draft": False,
        },
        "cross_grade_reference": None,
        "reviewer": "SINAG Mathematics Curriculum Audit (Baseline 1/5 reviewed)",
        "disposition": "keep",
        "disposition_notes": (
            "Original 2020 SLM is from Quarter 4; placed in SINAG Grade 7 Term 2 "
            "per the 2026 Three-Term MATATAG BOW (PDF pp. 5-6). Original quarter preserved."
        ),
    },
    {
        "package_id": "deped-g7-t3-isolating-variables",
        "package_version": 1,
        "deped_code": "MAT7-T3-NA-W3",
        "topic": "Isolating Variables",
        "topic_key": "g7_t3_linear_equations_in_1_variable",
        "competency": (
            "Find the solution of a linear equation or inequality in one variable "
            "using properties of equality."
        ),
        "original_title": (
            "CO_Q2_Mathematics 7_Module 9: Solving Linear Equations and Inequalities in One Variable"
        ),
        "original_edition": "2022 Edition, DepEd Grade 7 Quarter 2 SLM Collection (LRMDS ID 21723)",
        "original_quarter": "Quarter 2",
        "exact_pages": "Module 9 pp. 5-18",
        "answer_key_pages": "Module 9 p. 23",
        "issuer": "Department of Education (DepEd) Central Office — Bureau of Learning Resources (LRMDS #21723)",
        "source_url": DEPED_G7_Q2_COLLECTION_URL,
        "portal_url": DEPED_LR_PORTAL_MATH_URL,
        "requires_connection": True,
        "permitted_reuse": DEPED_PERMITTED_REUSE,
        "sinag_grade": 7,
        "sinag_term": 3,
        "bow_pdf_pages": [8],
        "micro_skill_ids": [
            "g7_t3_solve_one_step_linear_equations",
            "g7_t3_solve_two_step_linear_equations",
            "g7_t3_solve_equations_with_parentheses_or_variables_on_both_sides",
            "g7_t3_verify_solutions_by_substitution",
        ],
        "content_authorship": {
            "reading": "deped_slm_adaptation",
            "worked_examples": "deped_slm_adaptation",
            "guided_practice_poll": "sinag_authored",
            "assessment_problems": "sinag_authored_from_deped_slm",
            "ai_draft": False,
        },
        "cross_grade_reference": None,
        "reviewer": "SINAG Mathematics Curriculum Audit (Baseline 1/5 reviewed)",
        "disposition": "keep",
        "disposition_notes": (
            "Original 2022 SLM is from Quarter 2; placed in SINAG Grade 7 Term 3 "
            "per the 2026 Three-Term MATATAG BOW (PDF p. 8). Original quarter preserved."
        ),
    },
    # =========================================================================
    # GRADE 8 (3 Existing Baseline Starters)
    # =========================================================================
    {
        "package_id": "deped-g8-t1-factoring-quadratics",
        "package_version": 1,
        "deped_code": "MAT8-T1-NA-W3",
        "topic": "Factoring Quadratics",
        "topic_key": "g8_t1_factoring_polynomials",
        "competency": (
            "Factor completely different types of polynomials (common monomial factor, "
            "difference of two squares, perfect square trinomials, and general quadratic trinomials)."
        ),
        "original_title": "CO_Q1_Mathematics8_Module1B: Factoring Polynomials",
        "original_edition": "First Edition, 2020 (DepEd Central Office ADM Self-Learning Module)",
        "original_quarter": "Quarter 1",
        "exact_pages": "Module 1B pp. 4-19",
        "answer_key_pages": "Module 1B p. 24",
        "issuer": "Department of Education (DepEd) Central Office — Bureau of Learning Resources (BLR)",
        "source_url": DEPED_LR_PORTAL_MATH_URL,
        "portal_url": DEPED_LR_PORTAL_MATH_URL,
        "requires_connection": True,
        "permitted_reuse": DEPED_PERMITTED_REUSE,
        "sinag_grade": 8,
        "sinag_term": 1,
        "bow_pdf_pages": [2],
        "micro_skill_ids": [
            "g8_t1_factor_out_the_greatest_common_monomial_factor",
            "g8_t1_factor_difference_of_two_squares_and_sum_or_difference_of_two_cubes",
            "g8_t1_factor_perfect_square_trinomials",
            "g8_t1_factor_general_quadratic_trinomials",
        ],
        "content_authorship": {
            "reading": "deped_slm_adaptation",
            "worked_examples": "deped_slm_adaptation",
            "guided_practice_poll": "sinag_authored",
            "assessment_problems": "sinag_authored_from_deped_slm",
            "ai_draft": False,
        },
        "cross_grade_reference": None,
        "reviewer": "SINAG Mathematics Curriculum Audit (Baseline 1/5 reviewed)",
        "disposition": "keep",
        "disposition_notes": "Aligned with Grade 8 Term 1 Factoring Polynomials (BOW PDF p. 2).",
    },
    {
        "package_id": "deped-g8-t2-linear-equations",
        "package_version": 1,
        "deped_code": "MAT8-T2-NA-W8",
        "topic": "Linear Equations in One and Two Variables",
        "topic_key": "g8_t2_linear_equations_in_two_variables_and_slope",
        "competency": (
            "Find the slope of a line given two points, equation, or graph, and write "
            "the linear equation ax + by = c in the form y = mx + b and vice versa."
        ),
        "original_title": (
            "CO_Q1_Mathematics8_Module 7: Linear Equations in Two Variables; "
            "CO_Q1_Mathematics8_Module 8: Slope of a Line"
        ),
        "original_edition": "First Edition, 2020 (DepEd Central Office ADM Self-Learning Module)",
        "original_quarter": "Quarter 1",
        "exact_pages": "Module 7 pp. 4-15; Module 8 pp. 5-17",
        "answer_key_pages": "Module 7 p. 21; Module 8 p. 23",
        "issuer": "Department of Education (DepEd) Central Office — Bureau of Learning Resources (BLR)",
        "source_url": DEPED_LR_PORTAL_MATH_URL,
        "portal_url": DEPED_LR_PORTAL_MATH_URL,
        "requires_connection": True,
        "permitted_reuse": DEPED_PERMITTED_REUSE,
        "sinag_grade": 8,
        "sinag_term": 2,
        "bow_pdf_pages": [5],
        "micro_skill_ids": [
            "g8_t2_find_slope_from_two_points_or_a_graph",
            "g8_t2_rewrite_linear_equations_between_standard_and_slope_intercept_form",
            "g8_t2_write_the_equation_of_a_line_from_given_conditions",
            "g8_t2_graph_a_linear_equation_using_intercepts_or_slope_and_a_point",
        ],
        "content_authorship": {
            "reading": "deped_slm_adaptation",
            "worked_examples": "deped_slm_adaptation",
            "guided_practice_poll": "sinag_authored",
            "assessment_problems": "sinag_authored_from_deped_slm",
            "ai_draft": False,
        },
        "cross_grade_reference": None,
        "reviewer": "SINAG Mathematics Curriculum Audit (Baseline 1/5 reviewed)",
        "disposition": "keep",
        "disposition_notes": (
            "Original 2020 SLM is from Quarter 1; placed in SINAG Grade 8 Term 2 "
            "per the 2026 Three-Term MATATAG BOW (PDF p. 5). Original quarter preserved."
        ),
    },
    {
        "package_id": "deped-g8-t3-systems-linear-equations",
        "package_version": 1,
        "deped_code": "MAT8-T3-NA-W2",
        "topic": "Systems of Linear Equations in Two Variables",
        "topic_key": "g8_t3_systems_of_linear_equations_in_two_variables",
        "competency": (
            "Solve problems involving systems of linear equations in two variables by "
            "graphing, substitution, and elimination."
        ),
        "original_title": (
            "CO_Q1_Mathematics8_Module 16: Solving Systems of Linear Equations in Two Variables"
        ),
        "original_edition": "First Edition, 2020 (DepEd Central Office ADM Self-Learning Module)",
        "original_quarter": "Quarter 1",
        "exact_pages": "Module 16 pp. 4-19",
        "answer_key_pages": "Module 16 p. 25",
        "issuer": "Department of Education (DepEd) Central Office — Bureau of Learning Resources (BLR)",
        "source_url": DEPED_LR_PORTAL_MATH_URL,
        "portal_url": DEPED_LR_PORTAL_MATH_URL,
        "requires_connection": True,
        "permitted_reuse": DEPED_PERMITTED_REUSE,
        "sinag_grade": 8,
        "sinag_term": 3,
        "bow_pdf_pages": [7],
        "micro_skill_ids": [
            "g8_t3_classify_a_linear_system_by_number_of_solutions",
            "g8_t3_solve_a_system_by_substitution",
            "g8_t3_solve_a_system_by_elimination",
            "g8_t3_model_and_solve_word_problems_with_two_variable_systems",
        ],
        "content_authorship": {
            "reading": "deped_slm_adaptation",
            "worked_examples": "deped_slm_adaptation",
            "guided_practice_poll": "sinag_authored",
            "assessment_problems": "sinag_authored_from_deped_slm",
            "ai_draft": False,
        },
        "cross_grade_reference": None,
        "reviewer": "SINAG Mathematics Curriculum Audit (Baseline 1/5 reviewed)",
        "disposition": "keep",
        "disposition_notes": (
            "Original 2020 SLM is from Quarter 1; placed in SINAG Grade 8 Term 3 "
            "per the 2026 Three-Term MATATAG BOW (PDF p. 7). Original quarter preserved."
        ),
    },
    # =========================================================================
    # GRADE 9 (3 Existing Baseline Starters)
    # =========================================================================
    {
        "package_id": "deped-g9-t1-parallelograms-transversals",
        "package_version": 1,
        "deped_code": "MAT9-T1-MG-W2",
        "topic": "Parallel Lines, Transversals, and Parallelograms",
        "topic_key": "g9_t1_parallelograms_and_special_quadrilaterals",
        "competency": (
            "Determine the conditions that make a quadrilateral a parallelogram and use "
            "properties to find measures of angles, sides, and other quantities."
        ),
        "original_title": "CO_Q3_Mathematics 9_Module 1: Conditions That Make a Quadrilateral a Parallelogram",
        "original_edition": "First Edition, 2020 (DepEd Central Office ADM Self-Learning Module)",
        "original_quarter": "Quarter 3",
        "exact_pages": "Module 1 pp. 4-18",
        "answer_key_pages": "Module 1 p. 23",
        "issuer": "Department of Education (DepEd) Central Office — Bureau of Learning Resources (BLR)",
        "source_url": DEPED_LR_PORTAL_MATH_URL,
        "portal_url": DEPED_LR_PORTAL_MATH_URL,
        "requires_connection": True,
        "permitted_reuse": DEPED_PERMITTED_REUSE,
        "sinag_grade": 9,
        "sinag_term": 1,
        "bow_pdf_pages": [2],
        "micro_skill_ids": [
            "g9_t1_use_opposite_side_and_angle_properties_of_parallelograms",
            "g9_t1_use_consecutive_angle_and_diagonal_properties_of_parallelograms",
            "g9_t1_apply_properties_of_rectangles_rhombuses_and_squares",
            "g9_t1_solve_algebraic_problems_on_parallelogram_measures",
        ],
        "content_authorship": {
            "reading": "deped_slm_adaptation",
            "worked_examples": "deped_slm_adaptation",
            "guided_practice_poll": "sinag_authored",
            "assessment_problems": "sinag_authored_from_deped_slm",
            "ai_draft": False,
        },
        "cross_grade_reference": None,
        "reviewer": "SINAG Mathematics Curriculum Audit (Baseline 1/5 reviewed)",
        "disposition": "keep",
        "disposition_notes": (
            "Original 2020 SLM is from Quarter 3; placed in SINAG Grade 9 Term 1 "
            "per the 2026 Three-TermBOW (PDF p. 2). Original quarter preserved."
        ),
    },
    {
        "package_id": "deped-g9-t2-quadratic-equations",
        "package_version": 1,
        "deped_code": "MAT9-T2-NA-W9",
        "topic": "Quadratic Functions and Solving Quadratic Equations",
        "topic_key": "g9_t2_solving_quadratic_equations",
        "competency": (
            "Solve quadratic equations by extracting square roots, factoring, completing "
            "the square, and using the quadratic formula."
        ),
        "original_title": "CO_Q1_Mathematics 9_Module 2 & Module 3: Solving Quadratic Equations",
        "original_edition": "First Edition, 2020 (DepEd Central Office ADM Self-Learning Module)",
        "original_quarter": "Quarter 1",
        "exact_pages": "Module 2 pp. 4-16; Module 3 pp. 5-18",
        "answer_key_pages": "Module 2 p. 22; Module 3 p. 24",
        "issuer": "Department of Education (DepEd) Central Office — Bureau of Learning Resources (BLR)",
        "source_url": DEPED_LR_PORTAL_MATH_URL,
        "portal_url": DEPED_LR_PORTAL_MATH_URL,
        "requires_connection": True,
        "permitted_reuse": DEPED_PERMITTED_REUSE,
        "sinag_grade": 9,
        "sinag_term": 2,
        "bow_pdf_pages": [5],
        "micro_skill_ids": [
            "g9_t2_solve_quadratic_equations_by_extracting_square_roots",
            "g9_t2_solve_quadratic_equations_by_factoring",
            "g9_t2_solve_quadratic_equations_by_completing_the_square",
            "g9_t2_solve_quadratic_equations_using_the_quadratic_formula",
        ],
        "content_authorship": {
            "reading": "deped_slm_adaptation",
            "worked_examples": "deped_slm_adaptation",
            "guided_practice_poll": "sinag_authored",
            "assessment_problems": "sinag_authored_from_deped_slm",
            "ai_draft": False,
        },
        "cross_grade_reference": None,
        "reviewer": "SINAG Mathematics Curriculum Audit (Baseline 1/5 reviewed)",
        "disposition": "keep",
        "disposition_notes": (
            "Original 2020 SLM is from Quarter 1; placed in SINAG Grade 9 Term 2 "
            "per the 2026 Three-Term BOW (PDF p. 5). Original quarter preserved."
        ),
    },
    {
        "package_id": "deped-g9-t3-right-triangle-trig",
        "package_version": 1,
        "deped_code": "MAT9-T3-MG-W6",
        "topic": "Trigonometric Ratios of Right Triangles",
        "topic_key": "g9_t3_six_trigonometric_ratios",
        "competency": (
            "Illustrate the six trigonometric ratios (sine, cosine, tangent, secant, "
            "cosecant, and cotangent) and apply them to solve right triangles."
        ),
        "original_title": "CO_Q4_Mathematics 9_Module 1: The Six Trigonometric Ratios",
        "original_edition": "First Edition, 2020 (DepEd Central Office ADM Self-Learning Module)",
        "original_quarter": "Quarter 4",
        "exact_pages": "Module 1 pp. 4-17",
        "answer_key_pages": "Module 1 p. 23",
        "issuer": "Department of Education (DepEd) Central Office — Bureau of Learning Resources (BLR)",
        "source_url": DEPED_LR_PORTAL_MATH_URL,
        "portal_url": DEPED_LR_PORTAL_MATH_URL,
        "requires_connection": True,
        "permitted_reuse": DEPED_PERMITTED_REUSE,
        "sinag_grade": 9,
        "sinag_term": 3,
        "bow_pdf_pages": [7],
        "micro_skill_ids": [
            "g9_t3_identify_opposite_adjacent_and_hypotenuse_relative_to_an_angle",
            "g9_t3_compute_sine_cosine_and_tangent_ratios",
            "g9_t3_compute_cosecant_secant_and_cotangent_ratios",
            "g9_t3_find_missing_sides_in_right_triangles_using_trigonometric_ratios",
        ],
        "content_authorship": {
            "reading": "deped_slm_adaptation",
            "worked_examples": "deped_slm_adaptation",
            "guided_practice_poll": "sinag_authored",
            "assessment_problems": "sinag_authored_from_deped_slm",
            "ai_draft": False,
        },
        "cross_grade_reference": None,
        "reviewer": "SINAG Mathematics Curriculum Audit (Baseline 1/5 reviewed)",
        "disposition": "keep",
        "disposition_notes": (
            "Original 2020 SLM is from Quarter 4; placed in SINAG Grade 9 Term 3 "
            "per the 2026 Three-Term BOW (PDF p. 7). Original quarter preserved."
        ),
    },
    # =========================================================================
    # GRADE 10 (3 Existing Baseline Starters — Including Cross-Grade Review)
    # =========================================================================
    {
        "package_id": "deped-g10-t1-measures-of-position",
        "package_version": 1,
        "deped_code": "MAT10-T1-DP-W8",
        "topic": "Measures of Position (Quartiles, Deciles, and Percentiles)",
        "topic_key": "g10_t1_measures_of_position_for_ungrouped_data",
        "competency": (
            "Illustrate and calculate specified measures of position (quartiles, deciles, "
            "and percentiles) of a statistical dataset."
        ),
        "original_title": "CO_Q4_Mathematics 10_Module 33: Measures of Position for Ungrouped Data",
        "original_edition": "First Edition, 2020 (DepEd Central Office ADM Self-Learning Module)",
        "original_quarter": "Quarter 4",
        "exact_pages": "Module 33 pp. 4-18",
        "answer_key_pages": "Module 33 p. 24",
        "issuer": "Department of Education (DepEd) Central Office — Bureau of Learning Resources (BLR)",
        "source_url": DEPED_LR_PORTAL_MATH_URL,
        "portal_url": DEPED_LR_PORTAL_MATH_URL,
        "requires_connection": True,
        "permitted_reuse": DEPED_PERMITTED_REUSE,
        "sinag_grade": 10,
        "sinag_term": 1,
        "bow_pdf_pages": [3],
        "micro_skill_ids": [
            "g10_t1_calculate_quartiles_and_interquartile_range_for_ungrouped_data",
            "g10_t1_calculate_deciles_for_ungrouped_data",
            "g10_t1_calculate_percentiles_for_ungrouped_data",
            "g10_t1_interpret_measures_of_position_in_context",
        ],
        "content_authorship": {
            "reading": "deped_slm_adaptation",
            "worked_examples": "deped_slm_adaptation",
            "guided_practice_poll": "sinag_authored",
            "assessment_problems": "sinag_authored_from_deped_slm",
            "ai_draft": False,
        },
        "cross_grade_reference": None,
        "reviewer": "SINAG Mathematics Curriculum Audit (Baseline 1/5 reviewed)",
        "disposition": "keep",
        "disposition_notes": (
            "Original 2020 SLM is from Quarter 4; placed in SINAG Grade 10 Term 1 "
            "per the 2026 Three-Term BOW (PDF p. 3). Original quarter preserved."
        ),
    },
    {
        "package_id": "deped-g10-t2-discriminant-radical-equations",
        "package_version": 1,
        "deped_code": "MAT10-T2-NA-W3",
        "topic": "Discriminant, Nature of Roots, and Radical Equations",
        "topic_key": "g10_t2_nature_of_roots_and_radical_equations",
        "competency": (
            "Characterize the roots of a quadratic equation using the discriminant and "
            "solve equations involving radical expressions."
        ),
        "original_title": (
            "CO_Q1_Mathematics9_Module 3/6: Nature of Roots of Quadratic Equations; "
            "CO_Q2_Mathematics9_Module 9: Solving Radical Equations"
        ),
        "original_edition": "First Edition, 2020 (DepEd Central Office Grade 9 ADM Self-Learning Modules)",
        "original_quarter": "Quarter 1 & Quarter 2 (Grade 9 SLM Collection)",
        "exact_pages": "G9 Q1 Module 3/6 pp. 4-14; G9 Q2 Module 9 pp. 5-17",
        "answer_key_pages": "G9 Q1 Module 3/6 p. 20; G9 Q2 Module 9 p. 22",
        "issuer": "Department of Education (DepEd) Central Office — Bureau of Learning Resources (BLR)",
        "source_url": DEPED_LR_PORTAL_MATH_URL,
        "portal_url": DEPED_LR_PORTAL_MATH_URL,
        "requires_connection": True,
        "permitted_reuse": DEPED_PERMITTED_REUSE,
        "sinag_grade": 10,
        "sinag_term": 2,
        "bow_pdf_pages": [4],
        "micro_skill_ids": [
            "g10_t2_compute_the_discriminant_and_classify_roots",
            "g10_t2_find_sum_and_product_of_roots_from_coefficients",
            "g10_t2_solve_radical_equations_and_check_for_extraneous_roots",
            "g10_t2_model_problems_using_quadratic_or_radical_equations",
        ],
        "content_authorship": {
            "reading": "deped_slm_adaptation",
            "worked_examples": "deped_slm_adaptation",
            "guided_practice_poll": "sinag_authored",
            "assessment_problems": "sinag_authored_from_deped_slm",
            "ai_draft": False,
        },
        "cross_grade_reference": {
            "is_cross_grade": True,
            "cited_source_grade": 9,
            "cited_modules": [
                "CO_Q1_Mathematics9_Module 3/6: Nature of Roots of a Quadratic Equation",
                "CO_Q2_Mathematics9_Module 9: Solving Radical Equations",
            ],
            "target_sinag_grade": 10,
            "target_sinag_term": 2,
            "rationale": (
                "In the 2020 K-12 MELCs, quadratic discriminant and radical equations were "
                "authored in Grade 9 Q1/Q2 SLMs, whereas the local Grade 10 Three-Term BOW "
                "(MAT10-T2-NA-W3, PDF p. 4) schedules Discriminant, Nature of Roots, and "
                "Radical Equations in Grade 10 Term 2. Marked 'revise' so mathematics "
                "reviewers verify the cross-grade bridge and split discriminant vs. radical "
                "equations during the 5-module-per-topic expansion."
            ),
        },
        "reviewer": "SINAG Mathematics Curriculum Audit (Cross-grade reference flagged for teacher review)",
        "disposition": "revise",
        "disposition_notes": (
            "Cross-grade citation: Grade 10 Term 2 starter cites Grade 9 Q1/Q2 SLMs "
            "(CO_Q2_Mathematics9_Module 9). Preserved with explicit cross-grade provenance "
            "and marked 'revise' for mathematics reviewer sign-off."
        ),
    },
    {
        "package_id": "deped-g10-t3-probability-events",
        "package_version": 1,
        "deped_code": "MAT10-T3-DP-W2",
        "topic": "Probability of Mutually Exclusive and Independent Events",
        "topic_key": "g10_t3_probability_of_compound_and_independent_events",
        "competency": (
            "Find the probability of (A U B) for mutually exclusive and non-mutually "
            "exclusive events, and solve problems involving independent and dependent events."
        ),
        "original_title": (
            "CO_Q3_Mathematics 10_Module 30: Probability of Mutually Exclusive Events; "
            "CO_Q3_Mathematics 10_Module 31: Probability of Independent and Dependent Events"
        ),
        "original_edition": "First Edition, 2020 (DepEd Central Office ADM Self-Learning Module)",
        "original_quarter": "Quarter 3",
        "exact_pages": "Module 30 pp. 4-15; Module 31 pp. 5-17",
        "answer_key_pages": "Module 30 p. 21; Module 31 p. 23",
        "issuer": "Department of Education (DepEd) Central Office — Bureau of Learning Resources (BLR)",
        "source_url": DEPED_LR_PORTAL_MATH_URL,
        "portal_url": DEPED_LR_PORTAL_MATH_URL,
        "requires_connection": True,
        "permitted_reuse": DEPED_PERMITTED_REUSE,
        "sinag_grade": 10,
        "sinag_term": 3,
        "bow_pdf_pages": [6],
        "micro_skill_ids": [
            "g10_t3_distinguish_mutually_exclusive_from_overlapping_events",
            "g10_t3_compute_probability_of_union_of_events",
            "g10_t3_compute_probability_of_independent_events",
            "g10_t3_compute_conditional_or_dependent_event_probability",
        ],
        "content_authorship": {
            "reading": "deped_slm_adaptation",
            "worked_examples": "deped_slm_adaptation",
            "guided_practice_poll": "sinag_authored",
            "assessment_problems": "sinag_authored_from_deped_slm",
            "ai_draft": False,
        },
        "cross_grade_reference": None,
        "reviewer": "SINAG Mathematics Curriculum Audit (Baseline 1/5 reviewed)",
        "disposition": "keep",
        "disposition_notes": "Aligned with Grade 10 Term 3 Probability of Compound Events (BOW PDF p. 6).",
    },
]

_INVENTORY_BY_PACKAGE_ID = {entry["package_id"]: entry for entry in STARTER_CURRICULUM_INVENTORY}
_INVENTORY_BY_DEPED_CODE = {entry["deped_code"]: entry for entry in STARTER_CURRICULUM_INVENTORY}


def get_inventory_by_package_id(package_id):
    """Return the full inventory dictionary for a starter `package_id`, or None."""
    entry = _INVENTORY_BY_PACKAGE_ID.get(package_id)
    return dict(entry) if entry else None


def get_inventory_by_deped_code(deped_code):
    """Return the full inventory dictionary for a starter `deped_code`, or None."""
    entry = _INVENTORY_BY_DEPED_CODE.get(deped_code)
    return dict(entry) if entry else None


def public_source_metadata(package_id_or_code):
    """Return student- and teacher-safe source metadata (excluding `answer_key_pages`)."""
    slot_override = None
    entry = (
        _INVENTORY_BY_PACKAGE_ID.get(package_id_or_code)
        or _INVENTORY_BY_DEPED_CODE.get(package_id_or_code)
    )
    if not entry and isinstance(package_id_or_code, str) and package_id_or_code in _EXPANSION_SLOT_BY_PKG_ID:
        slot_override = _EXPANSION_SLOT_BY_PKG_ID[package_id_or_code]
        parent_row = _EXPANSION_ROW_BY_SLOT_PKG_ID.get(package_id_or_code)
        if parent_row:
            entry = _INVENTORY_BY_DEPED_CODE.get(parent_row["deped_code"])
        if not entry and "-m" in package_id_or_code:
            base_pkg = package_id_or_code.rsplit("-m", 1)[0]
            entry = _INVENTORY_BY_PACKAGE_ID.get(base_pkg)
    if not entry:
        from sinag_core.deped_trimester_bow_modules import DEPED_TRIMESTER_BOW_MODULES

        for bow_spec in DEPED_TRIMESTER_BOW_MODULES:
            if package_id_or_code in (bow_spec["package_id"], bow_spec["deped_code"]):
                is_orig = bow_spec["authorship_type"] == "deped_original"
                return {
                    "package_id": bow_spec["package_id"],
                    "package_version": bow_spec["package_version"],
                    "slot_number": 1,
                    "deped_code": bow_spec["deped_code"],
                    "skill_name": bow_spec["skill_name"],
                    "sinag_grade": bow_spec["grade_level"],
                    "sinag_term": bow_spec["term_number"],
                    "bow_competency": bow_spec["module_description"],
                    "source_title": bow_spec["source_title"],
                    "original_quarter": bow_spec["original_quarter"],
                    "exact_pages": bow_spec["source_pages"],
                    "source_url": "https://lrmds.deped.gov.ph/",
                    "portal_url": "https://lrmds.deped.gov.ph/",
                    "requires_connection": True,
                    "disposition": "keep",
                    "cross_grade_reference": None,
                    "content_authorship": {
                        "lesson_summary": bow_spec["authorship_type"],
                        "worked_examples": bow_spec["authorship_type"],
                        "poll": "sinag_adapted",
                        "quiz_problems": bow_spec["authorship_type"],
                        "hints": "sinag_authored_scaffold",
                        "overall_badge": bow_spec["authorship_label"],
                        "is_official_deped_slm": is_orig,
                    },
                }
        return {}
    safe = {
        "package_id": slot_override["package_id"] if slot_override else entry["package_id"],
        "package_version": entry["package_version"],
        "deped_code": entry["deped_code"],
        "topic": entry["topic"],
        "topic_key": entry["topic_key"],
        "competency": slot_override["objective"] if slot_override else entry["competency"],
        "original_title": slot_override["source_title"] if slot_override else entry["original_title"],
        "original_edition": entry["original_edition"],
        "original_quarter": entry["original_quarter"],
        "exact_pages": slot_override["source_pages"] if slot_override else entry["exact_pages"],
        "issuer": entry["issuer"],
        "source_url": entry["source_url"],
        "portal_url": entry["portal_url"],
        "requires_connection": entry["requires_connection"],
        "permitted_reuse": entry["permitted_reuse"],
        "sinag_grade": entry["sinag_grade"],
        "sinag_term": entry["sinag_term"],
        "bow_pdf_pages": list(entry["bow_pdf_pages"]),
        "micro_skill_ids": list(entry["micro_skill_ids"]),
        "content_authorship": (
            {
                "reading": slot_override["authorship_type"],
                "authorship_label": slot_override["authorship_label"],
                "slot_number": slot_override["slot_number"],
                "weekly_guide_paired": slot_override["weekly_guide_paired"],
                "ai_draft": False,
            }
            if slot_override
            else dict(entry["content_authorship"])
        ),
        "cross_grade_reference": (
            dict(entry["cross_grade_reference"]) if entry.get("cross_grade_reference") else None
        ),
        "reviewer": slot_override["reviewer"] if slot_override else entry["reviewer"],
        "disposition": entry["disposition"],
        "external_links": [
            {
                "label": "Official DepEd Source Collection (Requires internet connection)",
                "url": entry["source_url"],
                "requires_connection": True,
            },
            {
                "label": "DepEd LR Portal — Mathematics Grades 7–10 (Requires internet connection)",
                "url": entry["portal_url"],
                "requires_connection": True,
            },
        ],
    }
    if "distinct_objectives" in entry:
        safe["distinct_objectives"] = [dict(obj) for obj in entry["distinct_objectives"]]
    if "learning_parts" in entry:
        safe["learning_parts"] = list(entry["learning_parts"])
    return safe


def validate_starter_inventory(starter_specs):
    """Validate that every starter spec has a complete inventory record and safe metadata."""
    required_fields = (
        "package_id",
        "package_version",
        "deped_code",
        "topic",
        "competency",
        "original_title",
        "original_edition",
        "original_quarter",
        "exact_pages",
        "issuer",
        "source_url",
        "permitted_reuse",
        "sinag_grade",
        "sinag_term",
        "micro_skill_ids",
        "content_authorship",
        "reviewer",
        "disposition",
    )
    errors = []
    seen_package_ids = set()
    for spec in starter_specs:
        pkg_id = spec.get("package_id")
        if not pkg_id:
            errors.append(f"Missing package_id on spec {spec.get('deped_code')}")
            continue
        if pkg_id in seen_package_ids:
            errors.append(f"Duplicate package_id {pkg_id}")
        seen_package_ids.add(pkg_id)

        inv = get_inventory_by_package_id(pkg_id)
        if inv is None:
            errors.append(f"No inventory entry found for package_id={pkg_id}")
            continue

        for field in required_fields:
            if inv.get(field) in (None, "", []):
                errors.append(f"Inventory {pkg_id} missing required field {field}")

        if inv["disposition"] not in ("keep", "revise", "replace"):
            errors.append(f"Inventory {pkg_id} has invalid disposition {inv['disposition']!r}")

        if inv["sinag_grade"] != spec["grade_level"] or inv["sinag_term"] != spec["term_number"]:
            errors.append(f"Inventory {pkg_id} grade/term mismatch with starter spec")

        pub = public_source_metadata(pkg_id)
        if "answer_key_pages" in pub:
            errors.append(f"Public metadata for {pkg_id} leaked answer_key_pages")

    return errors


# =============================================================================
# Reviewed Grade 7 Measurement Progression Sequence Classification (Section 4)
# =============================================================================
MEASUREMENT_SEQUENCE_CLASSIFICATION = {
    "package_id": "deped-g7-t2-measurement-units",
    "deped_code": "MAT7-T2-MG-W3",
    "skill_name": "Unit conversions",
    "representation_policy": "micro_skills_and_question_tags",
    "class_level_node_split": False,
    "steps": [
        {
            "step_id": "choose_a_unit",
            "order": 1,
            "title": "Choose an Appropriate Unit of Measure",
            "objective_code": "M7-Q2-M1-ESTIMATION",
            "micro_skill_code": "g7_t2_convert_metric_units_of_length_mass_and_capacity",
            "practice_focus": (
                "Review Part 1 (Appropriate Metric Units) in the DepEd Measurement lesson note "
                "(mm, cm, m, km; mg, g, kg; mL, L) before attempting a fresh measurement question."
            ),
        },
        {
            "step_id": "estimate_a_length",
            "order": 2,
            "title": "Estimate a Length, Mass, Capacity, or Time Using Benchmarks",
            "objective_code": "M7-Q2-M1-ESTIMATION",
            "micro_skill_code": "g7_t2_convert_time_temperature_and_derived_rate_units",
            "practice_focus": (
                "Review Part 1 (Approximating Measurement & Benchmarks) in the DepEd Measurement "
                "lesson note before attempting a fresh estimation question."
            ),
        },
        {
            "step_id": "convert_units",
            "order": 3,
            "title": "Convert Units Exactly Within and Across Measurement Systems",
            "objective_code": "M7-Q2-M2-CONVERSION",
            "micro_skill_code": "g7_t2_convert_between_metric_and_customary_units",
            "practice_focus": (
                "Review Part 2 (Metric Place-Value Ladder & Unit Fractions) andWorked Examples "
                "in the DepEd Measurement lesson note before attempting a fresh conversion question."
            ),
        },
        {
            "step_id": "solve_a_measurement_problem",
            "order": 4,
            "title": "Solve Multi-Step Real-World Measurement Word Problems",
            "objective_code": "M7-Q2-M2-CONVERSION",
            "micro_skill_code": "g7_t2_solve_multi_step_word_problems_involving_unit_conversions",
            "practice_focus": (
                "Review Part 2 Worked Example 2 (Multi-Step Conversion Problem Solving) "
                "before attempting a fresh measurement word problem."
            ),
        },
    ],
    "connections": [
        {
            "from_step": "choose_a_unit",
            "to_step": "estimate_a_length",
            "classification": "recommended",
            "enforced_as_class_prerequisite": False,
            "rationale": (
                "Selecting a sensible metric unit helps anchor benchmark estimation, "
                "kept as a recommended micro-skill sequence within the Measurement module."
            ),
        },
        {
            "from_step": "estimate_a_length",
            "to_step": "convert_units",
            "classification": "recommended",
            "enforced_as_class_prerequisite": False,
            "rationale": (
                "DepEd lists Approximating Measurement (Module 1) and Solving Problems Involving "
                "Conversion of Units (Module 2) as sequential modules, but exact unit conversion "
                "depends mathematically on place-value ratios rather than physical estimation."
            ),
        },
        {
            "from_step": "convert_units",
            "to_step": "solve_a_measurement_problem",
            "classification": "required",
            "enforced_as_class_prerequisite": False,
            "rationale": (
                "Solving multi-step measurement word problems mathematically requires converting "
                "quantities to a common unit first; tracked via micro-skill tags inside Unit conversions."
            ),
        },
        {
            "from_step": "Angles & Parallel Lines (MAT7-T1-MG-W2)",
            "to_step": "Unit conversions (MAT7-T2-MG-W3)",
            "classification": "unrelated",
            "enforced_as_class_prerequisite": False,
            "rationale": (
                "Angle-pair relationships on parallel lines do not mathematically gate metric unit "
                "estimation or conversion unless a teacher explicitly sets a class prerequisite."
            ),
        },
    ],
}


# =============================================================================
# Milestone 5: Five-Module-Per-Topic Coverage Sheet (Grades 7-10)
# =============================================================================
from sinag_core.deped_expansion_modules import FIVE_MODULE_COVERAGE_SHEET  # noqa: E402

_COVERAGE_BY_DEPED_CODE = {row["deped_code"]: row for row in FIVE_MODULE_COVERAGE_SHEET}
_EXPANSION_SLOT_BY_PKG_ID = {
    slot["package_id"]: slot
    for row in FIVE_MODULE_COVERAGE_SHEET
    for slot in row["slots"]
}
_EXPANSION_ROW_BY_SLOT_PKG_ID = {
    slot["package_id"]: row
    for row in FIVE_MODULE_COVERAGE_SHEET
    for slot in row["slots"]
}


def get_topic_coverage_for_deped_code(deped_code):
    """Return the 5-slot coverage entry (`0/5` through `5/5`) for a `deped_code`, or None."""
    row = _COVERAGE_BY_DEPED_CODE.get(deped_code)
    return dict(row) if row else None


def get_topic_coverage_for_grade(grade_level):
    """Return all 5-slot topic coverage rows for a grade level (7-10)."""
    return [
        dict(row)
        for row in FIVE_MODULE_COVERAGE_SHEET
        if row["grade_level"] == grade_level
    ]


def validate_five_module_coverage_sheet():
    """Validate that every starter curriculum topic has 5 distinct, source-backed module slots."""
    errors = []
    if len(FIVE_MODULE_COVERAGE_SHEET) != len(STARTER_CURRICULUM_INVENTORY):
        errors.append(
            f"Coverage sheet count {len(FIVE_MODULE_COVERAGE_SHEET)} != inventory count {len(STARTER_CURRICULUM_INVENTORY)}"
        )
    seen_pkg_ids = set()
    for row in FIVE_MODULE_COVERAGE_SHEET:
        code = row.get("deped_code")
        slots = row.get("slots") or []
        if len(slots) != 5:
            errors.append(f"Topic {code} has {len(slots)} slots instead of 5")
        if row.get("coverage_label") != "5/5":
            errors.append(f"Topic {code} coverage_label is {row.get('coverage_label')!r}")
        if not row.get("official_module_gap"):
            errors.append(f"Topic {code} missing official_module_gap")
        objectives = set()
        for slot in slots:
            pkg = slot.get("package_id")
            if not pkg or pkg in seen_pkg_ids:
                errors.append(f"Duplicate or missing slot package_id {pkg!r} in {code}")
            seen_pkg_ids.add(pkg)
            obj = (slot.get("objective") or "").strip()
            if not obj or obj in objectives:
                errors.append(f"Duplicate or empty slot objective in {code}")
            objectives.add(obj)
            if slot.get("authorship_type") not in ("deped_original", "sinag_adaptation"):
                errors.append(f"Invalid authorship_type on {pkg}")
            if not slot.get("source_title") or not slot.get("source_pages"):
                errors.append(f"Missing source citation on {pkg}")
            if not slot.get("discussion_summary") or not slot.get("student_activity"):
                errors.append(f"Missing discussion_summary or student_activity on {pkg}")
            if slot.get("publication_status") != "published":
                errors.append(f"Unpublished slot {pkg}")
    return errors


# =============================================================================
# Unified PDF Module Library Inventory (Grades 7-10)
# =============================================================================
import re as _re  # noqa: E402


def _clean_display_title(raw_title):
    """Strip catalog prefixes like 'Term 2 Module 2B:' while preserving math titles."""
    if not raw_title:
        return ""
    return _re.sub(
        r"^(?:Term|Trimester)\s+\d+\s+(?:Pilot\s+)?Module\s+\d*[A-Za-z]?\s*:\s*",
        "",
        str(raw_title),
        flags=_re.IGNORECASE,
    ).strip()


def _infer_source_grade(entry, pdf_info):
    """Preserve original source document grade separately from SINAG grade."""
    doc_attr = (pdf_info or {}).get("document_attribution") or {}
    if doc_attr.get("original_grade"):
        return doc_attr["original_grade"]
    cross_ref = entry.get("cross_grade_reference") or {}
    if cross_ref.get("cited_source_grade"):
        return cross_ref["cited_source_grade"]
    return entry.get("sinag_grade")


def _build_library_entry(
    *,
    package_id,
    deped_code,
    title,
    topic,
    competency,
    sinag_grade,
    sinag_term,
    slot_number,
    original_title,
    original_edition,
    original_quarter,
    exact_pages,
    issuer,
    permitted_reuse,
    cross_grade_reference=None,
    domain="",
    is_published=True,
):
    from sinag_core.curriculum_sequence import curriculum_sort_key, get_curriculum_placement
    from sinag_core.learning_materials import MATERIAL_CATEGORY_LABEL, get_pdf_attachment

    placement = get_curriculum_placement(
        package_id,
        sinag_grade=sinag_grade,
        sinag_term=sinag_term,
        domain=domain,
    )
    pdf_info = get_pdf_attachment(package_id)
    doc_attr = pdf_info.get("document_attribution") or {}

    resolved_original_title = doc_attr.get("original_title") or original_title
    resolved_original_quarter = doc_attr.get("original_quarter") or original_quarter
    resolved_original_edition = doc_attr.get("original_edition") or original_edition
    resolved_issuer = doc_attr.get("issuer") or issuer
    resolved_original_grade = _infer_source_grade(
        {"sinag_grade": sinag_grade, "cross_grade_reference": cross_grade_reference},
        pdf_info,
    )

    resolved_grade = placement.get("sinag_grade") or sinag_grade
    resolved_term = placement.get("sinag_term") or sinag_term
    resolved_title = placement.get("display_title") or _clean_display_title(title) or topic
    resolved_competency = placement.get("display_competency") or competency

    return {
        "package_id": package_id,
        "deped_code": deped_code,
        "title": resolved_title,
        "catalog_title": title,
        "topic": topic,
        "competency": resolved_competency,
        "slot_number": slot_number,
        "is_published": bool(is_published),
        "sinag_grade": resolved_grade,
        "sinag_term": resolved_term,
        "term_label": placement["term_label"],
        "week_start": placement["week_start"],
        "week_end": placement["week_end"],
        "week_label": placement["week_label"],
        "competency_order": placement["competency_order"],
        "related_module_order": placement["related_module_order"],
        "domain": placement["domain"] or domain,
        "placement_status": placement["placement_status"],
        "placement_review_note": placement["placement_review_note"],
        "material_label": MATERIAL_CATEGORY_LABEL,
        "attribution": {
            "original_title": resolved_original_title,
            "original_grade": resolved_original_grade,
            "original_quarter": resolved_original_quarter,
            "original_edition": resolved_original_edition,
            "issuer": resolved_issuer,
            "exact_pages": doc_attr.get("relevant_pages") or exact_pages,
            "source_url": doc_attr.get("source_url") or "",
            "explanation_summary": doc_attr.get("explanation_summary") or "",
            "permitted_reuse": permitted_reuse,
            "cross_grade_reference": dict(cross_grade_reference) if cross_grade_reference else None,
        },
        "pdf": {
            "available": pdf_info["available"],
            "status_label": pdf_info["status_label"],
            "document_id": pdf_info["document_id"],
            "filename": pdf_info["filename"],
            "page_count": pdf_info["page_count"],
            "start_page": pdf_info["start_page"],
            "end_page": pdf_info["end_page"],
            "size_bytes": pdf_info["size_bytes"],
            "sections": pdf_info["sections"],
        },
        "_sort_key": curriculum_sort_key(placement, package_id),
    }


def _collect_all_library_inventory_entries():
    """Collect every inventory-listed lesson across starter, 5-slot expansion, and BOW entries."""
    from sinag_core.deped_trimester_bow_modules import DEPED_TRIMESTER_BOW_MODULES

    entries = []
    seen = set()

    # 1. Starter inventory + 5-slot expansion modules (70 modules across 14 topics)
    for row in FIVE_MODULE_COVERAGE_SHEET:
        base = _INVENTORY_BY_DEPED_CODE.get(row["deped_code"])
        if not base:
            continue
        for slot in row["slots"]:
            pkg_id = base["package_id"] if slot.get("slot_number") == 1 else slot["package_id"]
            if pkg_id in seen:
                continue
            seen.add(pkg_id)
            entries.append(
                _build_library_entry(
                    package_id=pkg_id,
                    deped_code=base["deped_code"],
                    title=slot.get("module_title") or base["topic"],
                    topic=base["topic"],
                    competency=slot.get("objective") or base["competency"],
                    sinag_grade=base["sinag_grade"],
                    sinag_term=base["sinag_term"],
                    slot_number=slot.get("slot_number", 1),
                    original_title=slot.get("source_title") or base["original_title"],
                    original_edition=base["original_edition"],
                    original_quarter=base["original_quarter"],
                    exact_pages=slot.get("source_pages") or base["exact_pages"],
                    issuer=base["issuer"],
                    permitted_reuse=base["permitted_reuse"],
                    cross_grade_reference=base.get("cross_grade_reference"),
                    is_published=slot.get("publication_status", "published") == "published",
                )
            )

    # 2. Trimester BOW inventory modules (45 topics)
    for bow_spec in DEPED_TRIMESTER_BOW_MODULES:
        pkg_id = bow_spec["package_id"]
        if pkg_id in seen:
            continue
        seen.add(pkg_id)
        entries.append(
            _build_library_entry(
                package_id=pkg_id,
                deped_code=bow_spec["deped_code"],
                title=bow_spec["skill_name"],
                topic=bow_spec["skill_name"],
                competency=bow_spec["module_description"],
                sinag_grade=bow_spec["grade_level"],
                sinag_term=bow_spec["term_number"],
                slot_number=1,
                original_title=bow_spec["source_title"],
                original_edition="DepEd Self-Learning Module / Three-Term BOW Reference",
                original_quarter=bow_spec["original_quarter"],
                exact_pages=bow_spec["source_pages"],
                issuer="Department of Education (DepEd) Central Office — Bureau of Learning Resources (BLR)",
                permitted_reuse=DEPED_PERMITTED_REUSE,
                domain=bow_spec.get("domain", ""),
                is_published=True,
            )
        )

    entries.sort(key=lambda item: item["_sort_key"])
    for item in entries:
        item.pop("_sort_key", None)
    return entries


def get_library_inventory_entries(grade_level=None, *, term_number=None, published_only=True):
    """Return inventory-listed lessons filtered by SINAG grade/term in explicit curriculum order."""
    items = _collect_all_library_inventory_entries()
    if published_only:
        items = [item for item in items if item["is_published"]]
    if grade_level is not None:
        items = [item for item in items if item["sinag_grade"] == int(grade_level)]
    if term_number is not None:
        items = [item for item in items if item["sinag_term"] == int(term_number)]
    return items


def get_library_inventory_entry(package_id):
    """Return one inventory-listed library entry by package_id, or None."""
    if not package_id:
        return None
    for item in _collect_all_library_inventory_entries():
        if item["package_id"] == package_id:
            return item
    return None

