"""Explicit Grades 7-10 Mathematics Three-Term Curriculum Sequence.

Maps every inventory-listed lesson (`curriculum_inventory.py`, 5-slot expansion
modules, and Trimester BOW topics) to its explicit position in the supplied
Grades 7-10 Mathematics curriculum sequence:

    Grade -> Term -> Week or week range -> Competency order -> Related module

Key invariants:
1. Never infer a week from `deped_code` or sort alphabetically.
2. Multi-week lessons display their applicable range (e.g., "Weeks 1–2").
3. Inventory lessons that cannot be matched to the supplied curriculum sequence
   are explicitly flagged (`placement_status = "needs_review"`) with a review
   note rather than inventing a week or silently sorting them last.
"""

TERM_LABELS = {
    1: "First Term",
    2: "Second Term",
    3: "Third Term",
}


def format_week_label(week_start, week_end=None, *, extra_weeks=None):
    """Format a human-readable week or week-range label."""
    if week_start is None:
        return "Placement under review"
    end = week_end if week_end is not None else week_start
    base = f"Week {week_start}" if end == week_start else f"Weeks {week_start}–{end}"
    if extra_weeks:
        extras = ", ".join(str(w) for w in extra_weeks)
        return f"{base}, {extras}"
    return base


def _matched(
    grade,
    term,
    week_start,
    week_end=None,
    *,
    competency_order=1,
    related_module_order=1,
    domain="",
    extra_weeks=None,
    display_title="",
    display_competency="",
):
    end = week_end if week_end is not None else week_start
    return {
        "sinag_grade": grade,
        "sinag_term": term,
        "term_label": TERM_LABELS[term],
        "week_start": week_start,
        "week_end": end,
        "week_label": format_week_label(week_start, end, extra_weeks=extra_weeks),
        "competency_order": competency_order,
        "related_module_order": related_module_order,
        "domain": domain,
        "placement_status": "matched",
        "placement_review_note": "",
        "display_title": display_title,
        "display_competency": display_competency,
    }


def _needs_review(
    grade,
    term,
    *,
    competency_order=1,
    related_module_order=1,
    domain="",
    note="",
):
    return {
        "sinag_grade": grade,
        "sinag_term": term,
        "term_label": TERM_LABELS[term],
        "week_start": None,
        "week_end": None,
        "week_label": "Placement under review",
        "competency_order": competency_order,
        "related_module_order": related_module_order,
        "domain": domain,
        "placement_status": "needs_review",
        "placement_review_note": note
        or (
            f"Not matched to a week in the supplied Grade {grade} "
            f"{TERM_LABELS[term]} curriculum sequence; flagged for review."
        ),
    }


# Explicit curriculum position for every inventory package_id (Grades 7-10).
CURRICULUM_SEQUENCE_BY_PACKAGE_ID = {
    # =========================================================================
    # GRADE 7 — FIRST TERM
    # =========================================================================
    # Week 1: Measurement and Geometry — Polygons (5, 6, 8, or 10 sides)
    "deped-g7-t1-polygons": _matched(
        7, 1, 1, 1, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    # Week 2: Measurement and Geometry — Angle pairs & polygon classification
    "deped-g7-t1-angles-parallel-lines": _matched(
        7,
        1,
        2,
        2,
        competency_order=1,
        related_module_order=1,
        domain="Measurement and Geometry",
        display_title="Angle Pairs & Classifying Polygons",
        display_competency=(
            "Describe and explain the relationships between angle pairs based on their measures, "
            "and classify polygons according to number of sides, regular or irregular, and convex or non-convex."
        ),
    ),
    "deped-g7-t1-angles-parallel-lines-m2": _matched(
        7, 1, 2, 2, competency_order=1, related_module_order=2, domain="Measurement and Geometry"
    ),
    "deped-g7-t1-angles-parallel-lines-m3": _matched(
        7, 1, 2, 2, competency_order=1, related_module_order=3, domain="Measurement and Geometry"
    ),
    # Parallel lines cut by a transversal belongs in Grade 9 First Term Week 2
    # per the official April 17, 2026 DepEd Three-Term BOW ([G9] Mathematics.pdf).
    "deped-g7-t1-angles-parallel-lines-m4": _matched(
        9, 1, 2, 2, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    "deped-g7-t1-angles-parallel-lines-m5": _matched(
        9, 1, 2, 2, competency_order=1, related_module_order=2, domain="Measurement and Geometry"
    ),
    # Week 3: Measurement and Geometry — Exterior & interior angles of polygons
    "deped-g7-t1-polygon-angles": _matched(
        7, 1, 3, 3, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    # Week 4: Number and Algebra — Percentage increase/decrease & money problems
    "deped-g7-t1-percentages": _matched(
        7, 1, 4, 4, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Week 5: Number and Algebra — Create a financial plan
    "deped-g7-t1-financial-planning": _matched(
        7, 1, 5, 5, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Week 6: Number and Algebra — Rates (e.g., speed)
    "deped-g7-t1-rates-and-speed": _matched(
        7, 1, 6, 6, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Week 7: Describe & order rational numbers on a number line
    "deped-g7-t1-fractions-rational-m2": _matched(
        7, 1, 7, 7, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Weeks 8 to 9: Perform operations on rational numbers
    "deped-g7-t1-fractions-rational-numbers": _matched(
        7, 1, 8, 9, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    "deped-g7-t1-fractions-rational-m3": _matched(
        7, 1, 8, 9, competency_order=1, related_module_order=2, domain="Number and Algebra"
    ),
    "deped-g7-t1-fractions-rational-m4": _matched(
        7, 1, 8, 9, competency_order=1, related_module_order=3, domain="Number and Algebra"
    ),
    "deped-g7-t1-fractions-rational-m5": _matched(
        7, 1, 8, 9, competency_order=1, related_module_order=4, domain="Number and Algebra"
    ),
    # Week 10: Square roots, cube roots, and irrational numbers
    "deped-g7-t1-roots-irrational-numbers": _matched(
        7, 1, 10, 10, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),

    # =========================================================================
    # GRADE 7 — SECOND TERM
    # =========================================================================
    # Weeks 1 to 2: Measurement and Geometry — Unit conversions (SI & across systems)
    "deped-g7-t2-measurement-units": _matched(
        7, 2, 1, 2, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    "deped-g7-t2-measurement-units-m2": _matched(
        7, 2, 1, 2, competency_order=1, related_module_order=2, domain="Measurement and Geometry"
    ),
    "deped-g7-t2-measurement-units-m3": _matched(
        7, 2, 1, 2, competency_order=1, related_module_order=3, domain="Measurement and Geometry"
    ),
    "deped-g7-t2-measurement-units-m4": _matched(
        7, 2, 1, 2, competency_order=1, related_module_order=4, domain="Measurement and Geometry"
    ),
    "deped-g7-t2-measurement-units-m5": _matched(
        7, 2, 1, 2, competency_order=1, related_module_order=5, domain="Measurement and Geometry"
    ),
    # Weeks 3 to 4: Volume of cylinder (Week 3) & square/rectangular pyramids (Week 4)
    "deped-g7-t2-volumes-of-solids": _matched(
        7, 2, 3, 4, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    # Week 5: Sets, subsets, union, intersection & Venn diagrams
    "deped-g7-t2-sets-venn-diagrams": _matched(
        7, 2, 5, 5, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Week 6: Data collection and sampling techniques
    "deped-g7-t2-frequency-distributions-m2": _matched(
        7, 2, 6, 6, competency_order=2, related_module_order=1, domain="Data and Probability"
    ),
    # Weeks 7 to 8: Frequency distribution tables and statistical graphs
    "deped-g7-t2-frequency-distributions": _matched(
        7, 2, 7, 8, competency_order=1, related_module_order=1, domain="Data and Probability"
    ),
    "deped-g7-t2-frequency-distributions-m3": _matched(
        7, 2, 7, 8, competency_order=1, related_module_order=2, domain="Data and Probability"
    ),
    "deped-g7-t2-frequency-distributions-m4": _matched(
        7, 2, 7, 8, competency_order=1, related_module_order=3, domain="Data and Probability"
    ),
    "deped-g7-t2-frequency-distributions-m5": _matched(
        7, 2, 7, 8, competency_order=1, related_module_order=4, domain="Data and Probability"
    ),
    # Weeks 9 to 10: Set of integers (Week 9) & number line / ordering (Week 10)
    "deped-g7-t2-integers-number-line": _matched(
        7, 2, 9, 10, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),

    # =========================================================================
    # GRADE 7 — THIRD TERM
    # =========================================================================
    # Weeks 1 to 2: Add/subtract integers (Week 1); multiply/divide & GEMDAS (Week 2)
    "deped-g7-t3-integer-operations": _matched(
        7, 3, 1, 2, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Weeks 4 to 5: Variables, constants, evaluating & translating algebraic expressions
    "deped-g7-t3-algebraic-expressions": _matched(
        7, 3, 4, 5, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Week 5: Translate verbal phrases & properties of equality
    "deped-g7-t3-isolating-variables-m2": _matched(
        7, 3, 5, 5, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    "deped-g7-t3-isolating-variables-m3": _matched(
        7, 3, 5, 5, competency_order=2, related_module_order=1, domain="Number and Algebra"
    ),
    # Weeks 6 to 7: Solve one variable in a formula, write equations, find unknowns
    "deped-g7-t3-isolating-variables": _matched(
        7, 3, 6, 7, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    "deped-g7-t3-isolating-variables-m4": _matched(
        7, 3, 6, 7, competency_order=1, related_module_order=2, domain="Number and Algebra"
    ),
    "deped-g7-t3-isolating-variables-m5": _matched(
        7, 3, 6, 7, competency_order=1, related_module_order=3, domain="Number and Algebra"
    ),
    # Weeks 8 to 10: Experiments/outcomes (Weeks 8–9) & scientific notation (Weeks 9–10)
    "deped-g7-t3-scientific-notation-probability": _matched(
        7, 3, 8, 10, competency_order=1, related_module_order=1, domain="Data and Probability"
    ),

    # =========================================================================
    # GRADE 8 — FIRST TERM (Official April 17, 2026 DepEd [G8] Mathematics BOW)
    # =========================================================================
    # Week 1: Measures of central tendency of ungrouped data
    "deped-g8-t1-central-tendency": _matched(
        8, 1, 1, 1, competency_order=1, related_module_order=1, domain="Data and Probability"
    ),
    # Week 2 to 5: Monomials, laws of exponents (W2), polynomial operations, special products & factoring (W3–5)
    "deped-g8-t1-polynomial-operations": _matched(
        8, 1, 2, 5, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    "deped-g8-t1-factoring-quadratics": _matched(
        8, 1, 3, 5, competency_order=2, related_module_order=1, domain="Number and Algebra"
    ),
    "deped-g8-t1-factoring-quadratics-m2": _matched(
        8, 1, 3, 5, competency_order=2, related_module_order=2, domain="Number and Algebra"
    ),
    "deped-g8-t1-factoring-quadratics-m3": _matched(
        8, 1, 3, 5, competency_order=2, related_module_order=3, domain="Number and Algebra"
    ),
    "deped-g8-t1-factoring-quadratics-m4": _matched(
        8, 1, 3, 5, competency_order=2, related_module_order=4, domain="Number and Algebra"
    ),
    "deped-g8-t1-factoring-quadratics-m5": _matched(
        8, 1, 3, 5, competency_order=2, related_module_order=5, domain="Number and Algebra"
    ),
    # Weeks 6 to 8: Rational algebraic expressions & equations
    "deped-g8-t1-rational-expressions": _matched(
        8, 1, 6, 8, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Weeks 9 to 10: Sequences & Cartesian coordinate plane (distance, midpoint)
    "deped-g8-t1-sequences-coordinate-plane": _matched(
        8, 1, 9, 10, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),

    # =========================================================================
    # GRADE 8 — SECOND TERM
    # =========================================================================
    # Weeks 1 to 2: Volume of pyramids (Week 1), cones and spheres (Week 2)
    "deped-g8-t2-volumes-pyramids-cones-spheres": _matched(
        8, 2, 1, 2, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    # Week 3: Pythagorean Theorem & converse; Triangle inequality theorems
    "deped-g8-t2-pythagorean-theorem": _matched(
        8, 2, 3, 3, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    "deped-g8-t2-triangle-inequalities": _matched(
        8, 2, 3, 3, competency_order=2, related_module_order=1, domain="Measurement and Geometry"
    ),
    # Week 4: Financial problems (earning, profit/loss, best buys, instalment plan)
    "deped-g8-t2-consumer-mathematics": _matched(
        8, 2, 4, 4, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Weeks 7 to 10: Linear equations in two variables, slope, intercepts, equation & graphing
    "deped-g8-t2-linear-equations-m2": _matched(
        8, 2, 7, 8, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    "deped-g8-t2-linear-equations": _matched(
        8, 2, 7, 10, competency_order=1, related_module_order=2, domain="Number and Algebra"
    ),
    "deped-g8-t2-linear-equations-m3": _matched(
        8, 2, 8, 9, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    "deped-g8-t2-linear-equations-m4": _matched(
        8, 2, 8, 9, competency_order=2, related_module_order=1, domain="Number and Algebra"
    ),
    "deped-g8-t2-linear-equations-m5": _matched(
        8, 2, 8, 10, competency_order=2, related_module_order=2, domain="Number and Algebra"
    ),

    # =========================================================================
    # GRADE 8 — THIRD TERM
    # =========================================================================
    # Weeks 1 to 4: Systems of linear equations in two variables
    "deped-g8-t3-systems-linear-equations": _matched(
        8, 3, 1, 4, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    "deped-g8-t3-systems-linear-equations-m2": _matched(
        8, 3, 2, 4, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    "deped-g8-t3-systems-linear-equations-m3": _matched(
        8, 3, 2, 4, competency_order=1, related_module_order=2, domain="Number and Algebra"
    ),
    "deped-g8-t3-systems-linear-equations-m4": _matched(
        8, 3, 2, 4, competency_order=1, related_module_order=3, domain="Number and Algebra"
    ),
    "deped-g8-t3-systems-linear-equations-m5": _matched(
        8, 3, 2, 4, competency_order=1, related_module_order=4, domain="Number and Algebra"
    ),
    # Week 5: Linear inequalities in two variables
    "deped-g8-t3-linear-inequalities-two-variables": _matched(
        8, 3, 5, 5, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Week 6: Measures of variability (range, mean deviation, standard deviation)
    "deped-g8-t3-measures-of-variability": _matched(
        8, 3, 6, 6, competency_order=1, related_module_order=1, domain="Data and Probability"
    ),
    # Weeks 7 to 10: Probability & Fundamental Counting Principle
    "deped-g8-t3-counting-principle-probability": _matched(
        8, 3, 7, 10, competency_order=1, related_module_order=1, domain="Data and Probability"
    ),

    # =========================================================================
    # GRADE 9 — FIRST TERM
    # =========================================================================
    # Week 1: Point, line, ray, segment, angle, plane; construct perpendicular & parallel lines
    "deped-g9-t1-geometric-constructions": _matched(
        9, 1, 1, 1, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    # Weeks 3 to 4: Relations and functions, domain, range, slope & zeros of linear functions
    "deped-g9-t1-relations-and-functions": _matched(
        9, 1, 3, 4, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Weeks 5 to 6: Graphing & solving problems involving linear functions
    "deped-g9-t1-linear-piecewise-functions": _matched(
        9, 1, 5, 6, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Weeks 7 to 10: Quadrilaterals & properties of parallelograms (rectangles, squares, rhombuses)
    "deped-g9-t1-parallelograms-transversals": _matched(
        9, 1, 7, 8, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    "deped-g9-t1-parallelograms-transversals-m2": _matched(
        9, 1, 7, 8, competency_order=1, related_module_order=2, domain="Measurement and Geometry"
    ),
    "deped-g9-t1-parallelograms-transversals-m3": _matched(
        9, 1, 7, 8, competency_order=1, related_module_order=3, domain="Measurement and Geometry"
    ),
    "deped-g9-t1-parallelograms-transversals-m4": _matched(
        9, 1, 9, 9, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    # Trapezoid median & midline theorem belong in Grade 9 Second Term (Weeks 1–2 & Week 4)
    # per the official April 17, 2026 DepEd [G9] Mathematics BOW.
    "deped-g9-t1-parallelograms-transversals-m5": _matched(
        9,
        2,
        1,
        2,
        competency_order=1,
        related_module_order=2,
        domain="Measurement and Geometry",
        extra_weeks=[4],
    ),

    # =========================================================================
    # GRADE 9 — SECOND TERM
    # =========================================================================
    # Weeks 1 to 2: Properties of trapezoids and kites; inductive & deductive reasoning
    "deped-g9-t2-kite-properties": _matched(
        9,
        2,
        1,
        2,
        competency_order=1,
        related_module_order=1,
        domain="Measurement and Geometry",
        display_title="Properties of Trapezoids & Kites",
        display_competency=(
            "Derive and apply the properties of trapezoids and kites, and distinguish "
            "inductive and deductive reasoning for establishing proofs."
        ),
    ),
    # Weeks 3 to 5: Triangle congruence postulates, theorems, constructions & proofs
    "deped-g9-t2-triangle-congruence": _matched(
        9, 2, 3, 5, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    # Weeks 9 to 10: Solving quadratic equations (Week 9) & problems (Week 10)
    "deped-g9-t2-quadratic-equations": _matched(
        9, 2, 9, 9, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    "deped-g9-t2-quadratic-equations-m2": _matched(
        9, 2, 9, 9, competency_order=1, related_module_order=2, domain="Number and Algebra"
    ),
    "deped-g9-t2-quadratic-equations-m3": _matched(
        9, 2, 9, 9, competency_order=1, related_module_order=3, domain="Number and Algebra"
    ),
    "deped-g9-t2-quadratic-equations-m4": _matched(
        9, 2, 9, 9, competency_order=1, related_module_order=4, domain="Number and Algebra"
    ),
    "deped-g9-t2-quadratic-equations-m5": _matched(
        9, 2, 10, 10, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),

    # =========================================================================
    # GRADE 9 — THIRD TERM (Official DepEd [G9] Mathematics BOW, April 17, 2026)
    # =========================================================================
    # Weeks 1 to 3: Similarity of polygons & triangle similarity theorems/problems
    "deped-g9-t3-triangle-similarity": _matched(
        9, 3, 1, 3, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    # Weeks 2 to 4: Direct and inverse variation statements, equations, and problems
    "deped-g9-t3-variation": _matched(
        9, 3, 2, 4, competency_order=2, related_module_order=1, domain="Number and Algebra"
    ),
    # Weeks 5 to 7 (also Special Triangles W2-3): Triangle theorems & inequalities
    "deped-g9-t3-triangle-theorems": _matched(
        9, 3, 5, 7, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    # Weeks 5 to 7: Trigonometric ratios of special angles and acute angles; solving right triangles
    "deped-g9-t3-right-triangle-trig": _matched(
        9, 3, 5, 7, competency_order=2, related_module_order=1, domain="Measurement and Geometry"
    ),
    "deped-g9-t3-right-triangle-trig-m2": _matched(
        9, 3, 5, 7, competency_order=2, related_module_order=2, domain="Measurement and Geometry"
    ),
    "deped-g9-t3-right-triangle-trig-m3": _matched(
        9, 3, 5, 7, competency_order=2, related_module_order=3, domain="Measurement and Geometry"
    ),
    "deped-g9-t3-right-triangle-trig-m4": _matched(
        9, 3, 5, 7, competency_order=2, related_module_order=4, domain="Measurement and Geometry"
    ),
    # Week 8: Angles of elevation and depression; real-life right triangle problems
    "deped-g9-t3-right-triangle-trig-m5": _matched(
        9, 3, 8, 8, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    # Week 9: Interpret and analyze tabular/graphical data to assess if misleading
    "deped-g9-t3-statistical-data-analysis": _matched(
        9, 3, 9, 9, competency_order=1, related_module_order=1, domain="Data and Probability"
    ),
    # Weeks 9 to 10: Probabilities of simple and compound events
    "deped-g9-t3-compound-probability": _matched(
        9, 3, 9, 10, competency_order=2, related_module_order=1, domain="Data and Probability"
    ),

    # =========================================================================
    # GRADE 10 — FIRST TERM
    # =========================================================================
    # Weeks 1 to 2 (& Week 4 problems): Laws of sines and cosines
    "deped-g10-t1-oblique-triangles": _matched(
        10,
        1,
        1,
        2,
        competency_order=1,
        related_module_order=1,
        domain="Measurement and Geometry",
        extra_weeks=[4],
    ),
    # Week 3: Position of points; translations, reflections, and rotations
    "deped-g10-t1-geometric-transformations": _matched(
        10, 1, 3, 3, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    # Weeks 5 to 6: Quadratic inequalities in one and two variables
    "deped-g10-t1-quadratic-inequalities": _matched(
        10, 1, 5, 6, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Weeks 7 to 8: Absolute value equations (W7) and inequalities (W8) in one variable
    "deped-g10-t1-absolute-value": _matched(
        10, 1, 7, 8, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Weeks 8 to 10: Measures of position (quartiles, deciles, percentiles) & plots
    "deped-g10-t1-measures-of-position": _matched(
        10, 1, 8, 10, competency_order=1, related_module_order=1, domain="Data and Probability"
    ),
    "deped-g10-t1-measures-of-position-m2": _matched(
        10, 1, 8, 9, competency_order=1, related_module_order=2, domain="Data and Probability"
    ),
    "deped-g10-t1-measures-of-position-m3": _matched(
        10, 1, 8, 9, competency_order=1, related_module_order=3, domain="Data and Probability"
    ),
    "deped-g10-t1-measures-of-position-m4": _matched(
        10, 1, 8, 10, competency_order=1, related_module_order=4, domain="Data and Probability"
    ),
    "deped-g10-t1-measures-of-position-m5": _matched(
        10, 1, 9, 9, competency_order=1, related_module_order=1, domain="Data and Probability"
    ),
    "deped-g10-t1-statistical-plots": _matched(
        10, 1, 9, 9, competency_order=1, related_module_order=2, domain="Data and Probability"
    ),

    # =========================================================================
    # GRADE 10 — SECOND TERM
    # =========================================================================
    # Weeks 3 to 4 (& Week 6 for radical equations): Discriminant, nature of roots,
    # determining quadratic functions, equations reducible to quadratics
    "deped-g10-t2-discriminant-radical-equations": _matched(
        10,
        2,
        3,
        4,
        competency_order=1,
        related_module_order=1,
        domain="Number and Algebra",
        extra_weeks=[6],
    ),
    "deped-g10-t2-discriminant-radical-equations-m2": _matched(
        10, 2, 3, 4, competency_order=1, related_module_order=2, domain="Number and Algebra"
    ),
    "deped-g10-t2-discriminant-radical-equations-m3": _matched(
        10, 2, 3, 4, competency_order=1, related_module_order=3, domain="Number and Algebra"
    ),
    "deped-g10-t2-determining-quadratic-functions": _matched(
        10, 2, 3, 5, competency_order=2, related_module_order=1, domain="Number and Algebra"
    ),
    "deped-g10-t2-reducible-to-quadratics": _matched(
        10, 2, 3, 4, competency_order=3, related_module_order=1, domain="Number and Algebra"
    ),
    "deped-g10-t2-discriminant-radical-equations-m5": _matched(
        10,
        2,
        3,
        4,
        competency_order=3,
        related_module_order=2,
        domain="Number and Algebra",
        extra_weeks=[6],
    ),
    # Week 6: Solve radical equations
    "deped-g10-t2-discriminant-radical-equations-m4": _matched(
        10, 2, 6, 6, competency_order=1, related_module_order=1, domain="Number and Algebra"
    ),
    # Weeks 6 to 10: Coordinate geometry of circles (center-radius, general form, graphing)
    "deped-g10-t2-coordinate-geometry-circles": _matched(
        10, 2, 6, 10, competency_order=2, related_module_order=1, domain="Number and Algebra"
    ),

    # =========================================================================
    # GRADE 10 — THIRD TERM
    # =========================================================================
    # Weeks 1 to 3: Probability of mutually exclusive, union/intersection, independent/dependent
    "deped-g10-t3-probability-events": _matched(
        10, 3, 1, 3, competency_order=1, related_module_order=1, domain="Data and Probability"
    ),
    "deped-g10-t3-probability-events-m2": _matched(
        10, 3, 1, 3, competency_order=1, related_module_order=2, domain="Data and Probability"
    ),
    "deped-g10-t3-probability-events-m3": _matched(
        10, 3, 1, 3, competency_order=1, related_module_order=3, domain="Data and Probability"
    ),
    "deped-g10-t3-probability-events-m4": _matched(
        10, 3, 2, 3, competency_order=1, related_module_order=1, domain="Data and Probability"
    ),
    "deped-g10-t3-probability-events-m5": _matched(
        10, 3, 2, 3, competency_order=1, related_module_order=2, domain="Data and Probability"
    ),
    # Weeks 2 to 6: Simple interest, compound interest, and depreciation
    "deped-g10-t3-financial-mathematics": _matched(
        10, 3, 2, 6, competency_order=2, related_module_order=1, domain="Number and Algebra"
    ),
    # Weeks 7 to 8: Central angles, inscribed angles, secants, tangents
    "deped-g10-t3-circle-theorems": _matched(
        10, 3, 7, 8, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
    # Weeks 7 to 9: Chords, secants, and tangents (properties W7–8, segment lengths W9)
    "deped-g10-t3-chords-secants-tangents": _matched(
        10, 3, 7, 9, competency_order=2, related_module_order=1, domain="Measurement and Geometry"
    ),
    # Weeks 9 to 10: Areas of sectors and segments of a circle
    "deped-g10-t3-sectors-and-segments": _matched(
        10, 3, 9, 10, competency_order=1, related_module_order=1, domain="Measurement and Geometry"
    ),
}


def get_curriculum_placement(package_id, *, sinag_grade=None, sinag_term=None, domain=""):
    """Return the explicit curriculum placement for an inventory package_id.

    If a package_id is not present in the explicit mapping, returns an explicit
    `needs_review` record rather than inventing a week number.
    """
    record = CURRICULUM_SEQUENCE_BY_PACKAGE_ID.get(package_id)
    if record is not None:
        return dict(record)
    grade = sinag_grade if sinag_grade in (7, 8, 9, 10) else 0
    term = sinag_term if sinag_term in (1, 2, 3) else 1
    return {
        "sinag_grade": grade,
        "sinag_term": term,
        "term_label": TERM_LABELS.get(term, f"Term {term}"),
        "week_start": None,
        "week_end": None,
        "week_label": "Placement under review",
        "competency_order": 999,
        "related_module_order": 999,
        "domain": domain or "",
        "placement_status": "needs_review",
        "placement_review_note": (
            f"Inventory package '{package_id}' has not been matched to the supplied "
            "curriculum sequence; flagged for review."
        ),
    }


def curriculum_sort_key(placement, package_id=""):
    """Deterministic sort key:
    Grade -> Term -> Matched/Review -> Week start -> Week end -> Competency -> Related module.
    """
    is_review = 0 if placement.get("placement_status") == "matched" else 1
    week_start = placement.get("week_start")
    week_end = placement.get("week_end")
    return (
        int(placement.get("sinag_grade") or 99),
        int(placement.get("sinag_term") or 99),
        is_review,
        int(week_start) if week_start is not None else 999,
        int(week_end) if week_end is not None else 999,
        int(placement.get("competency_order") or 999),
        int(placement.get("related_module_order") or 999),
        str(package_id or ""),
    )


def _skill_bow(
    grade,
    term,
    week_start,
    week_end=None,
    *,
    competency_order=1,
    domain="",
    extra_weeks=None,
    display_name="",
):
    end = week_end if week_end is not None else week_start
    return {
        "sinag_grade": grade,
        "sinag_term": term,
        "term_label": TERM_LABELS[term],
        "week_start": week_start,
        "week_end": end,
        "week_label": format_week_label(week_start, end, extra_weeks=extra_weeks),
        "competency_order": competency_order,
        "domain": domain,
        "display_name": display_name,
    }


# Explicit official April 17, 2026 DepEd Three-Term BOW sequence for all 59
# existing Skill Tree nodes (Grades 7-10), keyed by `Skill.deped_code`.
# Never sorts alphabetically by `deped_code` (which places DP before MG/NA).
SKILL_SEQUENCE_BY_DEPED_CODE = {
    # =========================================================================
    # GRADE 7 — Official [G7] Mathematics Three-Term BOW (April 17, 2026)
    # =========================================================================
    # First Term
    "MAT7-T1-MG-W1": _skill_bow(7, 1, 1, 1, competency_order=1, domain="Measurement and Geometry"),
    "MAT7-T1-MG-W2": _skill_bow(
        7,
        1,
        2,
        2,
        competency_order=1,
        domain="Measurement and Geometry",
        display_name="Angle Pairs & Classifying Polygons",
    ),
    "MAT7-T1-MG-W4": _skill_bow(7, 1, 3, 3, competency_order=1, domain="Measurement and Geometry"),
    "MAT7-T1-NA-W5": _skill_bow(7, 1, 4, 4, competency_order=1, domain="Number and Algebra"),
    "MAT7-T1-NA-W6B": _skill_bow(7, 1, 5, 5, competency_order=1, domain="Number and Algebra"),
    "MAT7-T1-NA-W8": _skill_bow(7, 1, 6, 6, competency_order=1, domain="Number and Algebra"),
    "MAT7-T1-NA-W7": _skill_bow(
        7,
        1,
        7,
        9,
        competency_order=1,
        domain="Number and Algebra",
        display_name="Fractions & Rational Numbers",
    ),
    "MAT7-T1-NA-W9": _skill_bow(7, 1, 10, 10, competency_order=1, domain="Number and Algebra"),
    # Second Term
    "MAT7-T2-MG-W3": _skill_bow(7, 2, 1, 2, competency_order=1, domain="Measurement and Geometry"),
    "MAT7-T2-MG-W4": _skill_bow(7, 2, 3, 4, competency_order=1, domain="Measurement and Geometry"),
    "MAT7-T2-NA-W5": _skill_bow(7, 2, 5, 5, competency_order=1, domain="Number and Algebra"),
    "MAT7-T2-DP-W7": _skill_bow(7, 2, 6, 8, competency_order=1, domain="Data and Probability"),
    "MAT7-T2-NA-W6": _skill_bow(7, 2, 9, 10, competency_order=1, domain="Number and Algebra"),
    # Third Term
    "MAT7-T3-NA-W1": _skill_bow(7, 3, 1, 2, competency_order=1, domain="Number and Algebra"),
    "MAT7-T3-NA-W2": _skill_bow(7, 3, 4, 5, competency_order=1, domain="Number and Algebra"),
    "MAT7-T3-NA-W3": _skill_bow(7, 3, 5, 7, competency_order=1, domain="Number and Algebra"),
    "MAT7-T3-DP-W8": _skill_bow(7, 3, 8, 10, competency_order=1, domain="Data and Probability"),

    # =========================================================================
    # GRADE 8 — Official [G8] Mathematics Three-Term BOW (April 17, 2026)
    # =========================================================================
    # First Term
    "MAT8-T1-DP-W1": _skill_bow(8, 1, 1, 1, competency_order=1, domain="Data and Probability"),
    "MAT8-T1-NA-W2": _skill_bow(8, 1, 2, 5, competency_order=1, domain="Number and Algebra"),
    "MAT8-T1-NA-W3": _skill_bow(8, 1, 3, 5, competency_order=2, domain="Number and Algebra"),
    "MAT8-T1-NA-W5": _skill_bow(8, 1, 6, 8, competency_order=1, domain="Number and Algebra"),
    "MAT8-T1-NA-W7": _skill_bow(8, 1, 9, 10, competency_order=1, domain="Number and Algebra"),
    # Second Term
    "MAT8-T2-MG-W1": _skill_bow(8, 2, 1, 2, competency_order=1, domain="Measurement and Geometry"),
    "MAT8-T2-MG-W3": _skill_bow(8, 2, 3, 3, competency_order=1, domain="Measurement and Geometry"),
    "MAT8-T2-MG-W5": _skill_bow(8, 2, 3, 3, competency_order=2, domain="Measurement and Geometry"),
    "MAT8-T2-NA-W6": _skill_bow(8, 2, 4, 4, competency_order=1, domain="Number and Algebra"),
    "MAT8-T2-NA-W8": _skill_bow(8, 2, 7, 10, competency_order=1, domain="Number and Algebra"),
    # Third Term
    "MAT8-T3-NA-W2": _skill_bow(8, 3, 1, 4, competency_order=1, domain="Number and Algebra"),
    "MAT8-T3-NA-W4": _skill_bow(8, 3, 5, 5, competency_order=1, domain="Number and Algebra"),
    "MAT8-T3-DP-W6": _skill_bow(8, 3, 6, 6, competency_order=1, domain="Data and Probability"),
    "MAT8-T3-DP-W8": _skill_bow(8, 3, 7, 10, competency_order=1, domain="Data and Probability"),

    # =========================================================================
    # GRADE 9 — Official [G9] Mathematics Three-Term BOW (April 17, 2026)
    # =========================================================================
    # First Term
    "MAT9-T1-MG-W1": _skill_bow(9, 1, 1, 1, competency_order=1, domain="Measurement and Geometry"),
    "MAT9-T1-NA-W5": _skill_bow(9, 1, 3, 4, competency_order=1, domain="Number and Algebra"),
    "MAT9-T1-NA-W7": _skill_bow(9, 1, 5, 6, competency_order=1, domain="Number and Algebra"),
    "MAT9-T1-MG-W2": _skill_bow(
        9,
        1,
        7,
        10,
        competency_order=1,
        domain="Measurement and Geometry",
        display_name="Quadrilaterals & Parallelograms",
    ),
    # Second Term
    "MAT9-T2-MG-W3": _skill_bow(
        9,
        2,
        1,
        2,
        competency_order=1,
        domain="Measurement and Geometry",
        display_name="Properties of Trapezoids & Kites",
    ),
    "MAT9-T2-MG-W5": _skill_bow(9, 2, 3, 5, competency_order=1, domain="Measurement and Geometry"),
    "MAT9-T2-NA-W9": _skill_bow(9, 2, 9, 10, competency_order=1, domain="Number and Algebra"),
    # Third Term
    "MAT9-T3-MG-W1": _skill_bow(9, 3, 1, 3, competency_order=1, domain="Measurement and Geometry"),
    "MAT9-T3-NA-W3": _skill_bow(9, 3, 2, 4, competency_order=2, domain="Number and Algebra"),
    "MAT9-T3-MG-W4": _skill_bow(9, 3, 5, 7, competency_order=1, domain="Measurement and Geometry"),
    "MAT9-T3-MG-W6": _skill_bow(9, 3, 5, 8, competency_order=2, domain="Measurement and Geometry"),
    "MAT9-T3-DP-W8": _skill_bow(9, 3, 9, 9, competency_order=1, domain="Data and Probability"),
    "MAT9-T3-DP-W9": _skill_bow(9, 3, 9, 10, competency_order=2, domain="Data and Probability"),

    # =========================================================================
    # GRADE 10 — Official [G10] Mathematics Three-Term BOW (April 17, 2026)
    # =========================================================================
    # First Term
    "MAT10-T1-MG-W1": _skill_bow(
        10, 1, 1, 2, competency_order=1, domain="Measurement and Geometry", extra_weeks=[4]
    ),
    "MAT10-T1-MG-W3": _skill_bow(10, 1, 3, 3, competency_order=1, domain="Measurement and Geometry"),
    "MAT10-T1-NA-W5": _skill_bow(10, 1, 5, 6, competency_order=1, domain="Number and Algebra"),
    "MAT10-T1-NA-W6": _skill_bow(10, 1, 7, 8, competency_order=1, domain="Number and Algebra"),
    "MAT10-T1-DP-W8": _skill_bow(10, 1, 8, 10, competency_order=1, domain="Data and Probability"),
    "MAT10-T1-DP-W9": _skill_bow(10, 1, 9, 9, competency_order=2, domain="Data and Probability"),
    # Second Term
    "MAT10-T2-NA-W3": _skill_bow(
        10, 2, 3, 4, competency_order=1, domain="Number and Algebra", extra_weeks=[6]
    ),
    "MAT10-T2-NA-W5": _skill_bow(10, 2, 3, 5, competency_order=2, domain="Number and Algebra"),
    "MAT10-T2-NA-W1": _skill_bow(10, 2, 3, 4, competency_order=3, domain="Number and Algebra"),
    "MAT10-T2-MG-W8": _skill_bow(10, 2, 6, 10, competency_order=1, domain="Number and Algebra"),
    # Third Term
    "MAT10-T3-DP-W2": _skill_bow(10, 3, 1, 3, competency_order=1, domain="Data and Probability"),
    "MAT10-T3-NA-W1": _skill_bow(10, 3, 2, 6, competency_order=2, domain="Number and Algebra"),
    "MAT10-T3-MG-W4": _skill_bow(10, 3, 7, 8, competency_order=1, domain="Measurement and Geometry"),
    "MAT10-T3-MG-W6": _skill_bow(10, 3, 7, 9, competency_order=2, domain="Measurement and Geometry"),
    "MAT10-T3-MG-W8": _skill_bow(10, 3, 9, 10, competency_order=1, domain="Measurement and Geometry"),
}


def get_skill_curriculum_placement(deped_code, *, grade_level=None, term_number=None, domain=""):
    """Return the official April 17, 2026 DepEd BOW placement for a Skill node."""
    record = SKILL_SEQUENCE_BY_DEPED_CODE.get(str(deped_code or "").strip())
    if record is not None:
        return dict(record)
    term = term_number if term_number in (1, 2, 3) else 1
    return {
        "sinag_grade": grade_level or 0,
        "sinag_term": term,
        "term_label": TERM_LABELS.get(term, f"Term {term}"),
        "week_start": None,
        "week_end": None,
        "week_label": "",
        "competency_order": 999,
        "domain": domain or "",
        "display_name": "",
    }


def skill_curriculum_sort_key(skill):
    """Sort Skill Tree nodes strictly by Term -> Official BOW Week -> Competency -> Name."""
    placement = get_skill_curriculum_placement(
        getattr(skill, "deped_code", ""),
        grade_level=getattr(skill, "grade_level", 0),
        term_number=getattr(skill, "term_number", 1),
        domain=getattr(skill, "domain", ""),
    )
    week_start = placement.get("week_start")
    week_end = placement.get("week_end")
    return (
        int(getattr(skill, "term_number", 99) or 99),
        0 if week_start is not None else 1,
        int(week_start) if week_start is not None else 999,
        int(week_end) if week_end is not None else 999,
        int(placement.get("competency_order") or 999),
        str(getattr(skill, "name", "") or ""),
    )
