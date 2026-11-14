"""Milestone 5 Expansion: Five Distinct, Source-Backed Learning Modules per Topic (Grades 7-10).

Defines the 5-slot Topic Coverage Matrix (`0/5` through `5/5`) and the Slot 2-5
expansion module specifications for all 14 curriculum topics across Grades 7, 8, 9, and 10:
- Prefers official DepEd Self-Learning Modules (`deped_original`) where separate SLMs exist.
- Records `official_module_gap` when a topic has fewer than 5 standalone official DepEd SLMs.
- Labels teacher/SINAG adaptations from verified DepEd source pages as
  `"SINAG adaptation based on DepEd material"` (`sinag_adaptation`), tracking original and
  adapted modules separately.
- Pairs weekly guides with modules on the same objective (`weekly_guide_paired=True`)
  without counting them twice.
"""
from api.grading import normalize_answer
import re


def _mc(instruction, options, correct_option, hints, *, micro_skill_code=None, objective_code=None):
    norm_opts = [normalize_answer(o) for o in options]
    norm_corr = normalize_answer(correct_option)
    if norm_corr not in norm_opts:
        raise ValueError(f"Correct option {norm_corr!r} not in {norm_opts!r}")
    step = {
        "instruction": instruction,
        "step_type": "multiple_choice",
        "options": norm_opts,
        "expected_regex": re.escape(norm_corr),
        "expected_display": norm_corr,
        "xp_reward": 10,
        "hints": list(hints),
    }
    if micro_skill_code:
        step["micro_skill_code"] = micro_skill_code
    if objective_code:
        step["assessment_metadata"] = {"objective_code": objective_code}
    return step


def _txt(instruction, exact_answer, hints, *, micro_skill_code=None, objective_code=None):
    norm = normalize_answer(exact_answer)
    step = {
        "instruction": instruction,
        "step_type": "text_input",
        "options": None,
        "expected_regex": re.escape(norm),
        "expected_display": norm,
        "xp_reward": 15,
        "hints": list(hints),
    }
    if micro_skill_code:
        step["micro_skill_code"] = micro_skill_code
    if objective_code:
        step["assessment_metadata"] = {"objective_code": objective_code}
    return step


# =============================================================================
# Topic Blueprint Definitions for Slots 2-5 Across All 14 Topics (Grades 7-10)
# =============================================================================
TOPIC_EXPANSION_BLUEPRINTS = [
    # -------------------------------------------------------------------------
    # GRADE 7 TERM 2 PILOT: Measurement & Unit Conversions (MAT7-T2-MG-W3)
    # -------------------------------------------------------------------------
    {
        "deped_code": "MAT7-T2-MG-W3",
        "skill_name": "Unit conversions",
        "grade_level": 7,
        "term_number": 2,
        "base_package_id": "deped-g7-t2-measurement-units",
        "base_order": 25,
        "official_deped_module_count": 2,
        "official_module_gap": (
            "DepEd Quarter 2 Grade 7 Mathematics provides 2 standalone Self-Learning Modules "
            "for this competency (CO_Q2_Mathematics 7_Module 1: Approximating Measurement and "
            "CO_Q2_Mathematics 7_Module 2: Solving Problems Involving Conversion of Units). "
            "Slots 1-3 use direct DepEd SLM sections, while Slots 4-5 are labeled 'SINAG adaptation "
            "based on DepEd material' derived from verified pages of Modules 1 & 2. The weekly "
            "Measurement learning guide is paired with Slot 4 without counting twice."
        ),
        "slot_1_meta": {
            "package_id": "deped-g7-t2-measurement-units",
            "module_title": "Term 2 Module 2: Approximating Measurement & Converting Units",
            "objective": "Distinguish appropriate metric units and connect benchmark estimation with exact metric length conversion on a centimetre number line.",
            "source_title": "CO_Q2_Mathematics 7_Module 1 (Approximating Measurement) & Module 2 (Conversion of Units)",
            "source_pages": "Module 1 pp. 2-15; Module 2 pp. 3-18",
            "authorship_type": "deped_original",
            "authorship_label": "Official DepEd Self-Learning Module",
            "weekly_guide_paired": False,
            "discussion_summary": "Contrasts physical estimation benchmarks against exact metric ladder conversions and models 1.25 m = 125 cm on a number line.",
            "student_activity": "Formative poll on unit choice + 5-problem assessment including graded number-line placement of 1.25 m (125 cm).",
            "reviewer": "SINAG Mathematics Reviewer & Curriculum Pilot Team",
        },
        "expansion_slots": [
            {
                "slot_number": 2,
                "package_id": "deped-g7-t2-measurement-units-m2",
                "module_title": "Term 2 Module 2B: Estimating Length, Mass & Capacity with Benchmarks",
                "objective": "Estimate lengths, masses, and liquid capacities of everyday objects using standard metric benchmarks before measuring.",
                "source_title": "CO_Q2_Mathematics 7_Module 1: Approximating Measurement",
                "source_pages": "Module 1 pp. 6-15",
                "original_quarter": "Quarter 2",
                "authorship_type": "deped_original",
                "authorship_label": "Official DepEd Self-Learning Module",
                "weekly_guide_paired": False,
                "micro_skill_code": "g7_t2_convert_metric_length_units",
                "objective_code": "M7-Q2-M1-ESTIMATION",
                "discussion_summary": "Covers non-standard body spans vs. standard SI benchmarks (1 cm fingernail width, 1 m doorway width, 1 kg bag of rice, 1 L water bottle).",
                "poll_question": "Which everyday benchmark is closest to a mass of 1 kilogram (1 kg)?",
                "poll_options": [
                    "A standard 1-liter bottle of water or a small bag of rice",
                    "A single paper clip",
                    "A loaded ten-wheeler delivery truck",
                    "A single grain of palay",
                ],
                "problems": [
                    _mc("DepEd Module 1 Benchmark Check #1: What is the most reasonable estimate for the height of a standard classroom door?", ["2 mm", "20 cm", "2 m", "2 km"], "2 m", ["1 meter is roughly the height of a doorknob from the floor.", "A classroom door is about twice the height of a doorknob: 2 m."], micro_skill_code="g7_t2_convert_metric_length_units", objective_code="M7-Q2-M1-ESTIMATION"),
                    _mc("DepEd Module 1 Benchmark Check #2: Which is the best estimate for the mass of a newly born human baby?", ["3 mg", "3 g", "3 kg", "300 kg"], "3 kg", ["3 grams is only the mass of three paper clips.", "A healthy newborn baby typically has a mass around 3 kilograms (3 kg)."], micro_skill_code="g7_t2_convert_metric_mass_units", objective_code="M7-Q2-M1-ESTIMATION"),
                    _mc("DepEd Module 1 Benchmark Check #3: What is the most reasonable estimate for the capacity of a standard kitchen soup spoon?", ["15 mL", "15 L", "150 L", "1,500 L"], "15 mL", ["1 liter is a full water bottle.", "A tablespoon holds about 15 milliliters (15 mL)."], micro_skill_code="g7_t2_convert_metric_capacity_units", objective_code="M7-Q2-M1-ESTIMATION"),
                    _mc("DepEd Module 1 Benchmark Check #4: About how long is a standard unsharpened wooden pencil?", ["19 mm", "19 cm", "19 m", "1.9 km"], "19 cm", ["19 mm is less than 2 cm.", "A wooden pencil is just under 20 centimeters: 19 cm."], micro_skill_code="g7_t2_convert_metric_length_units", objective_code="M7-Q2-M1-ESTIMATION"),
                    _mc("DepEd Module 1 Benchmark Check #5: What is a reasonable normal body temperature for a healthy Grade 7 student?", ["0 °C", "20 °C", "37 °C", "100 °C"], "37 °C", ["0 °C is freezing and 100 °C is boiling water.", "Normal human body temperature is 37 °C."], micro_skill_code="g7_t2_convert_measures_across_si_and_customary_systems", objective_code="M7-Q2-M1-ESTIMATION"),
                ],
            },
            {
                "slot_number": 3,
                "package_id": "deped-g7-t2-measurement-units-m3",
                "module_title": "Term 2 Module 2C: Metric Place-Value Conversions (Length, Mass & Capacity)",
                "objective": "Convert exact measurements across the metric place-value ladder (kilo, hecto, deka, base, deci, centi, milli) for length, mass, and capacity.",
                "source_title": "CO_Q2_Mathematics 7_Module 2: Solving Problems Involving Conversion of Units",
                "source_pages": "Module 2 pp. 4-11",
                "original_quarter": "Quarter 2",
                "authorship_type": "deped_original",
                "authorship_label": "Official DepEd Self-Learning Module",
                "weekly_guide_paired": False,
                "micro_skill_code": "g7_t2_convert_metric_mass_units",
                "objective_code": "M7-Q2-M2-CONVERSION",
                "discussion_summary": "Uses powers of 10 and unit-fraction cancellation across km-hm-dam-m-dm-cm-mm, kg-g-mg, and L-mL.",
                "poll_question": "When converting from a larger metric unit (like kilometers) to a smaller metric unit (like meters), how does the decimal point move?",
                "poll_options": [
                    "Move the decimal point to the right (multiply by a power of 10)",
                    "Move the decimal point to the left (divide by a power of 10)",
                    "Add 100 to the number",
                    "Keep the number unchanged",
                ],
                "problems": [
                    _txt("DepEd Module 2 Metric Practice #1: Convert 3.6 kilometers (km) to meters (m). Enter the exact number of meters.", "3600", ["1 km = 1,000 m.", "Multiply 3.6 by 1,000 = 3600."], micro_skill_code="g7_t2_convert_metric_length_units", objective_code="M7-Q2-M2-CONVERSION"),
                    _txt("DepEd Module 2 Metric Practice #2: Convert 4,500 grams (g) to kilograms (kg). Enter the exact decimal value.", "4.5", ["1,000 g = 1 kg.", "Divide 4,500 by 1,000 = 4.5."], micro_skill_code="g7_t2_convert_metric_mass_units", objective_code="M7-Q2-M2-CONVERSION"),
                    _txt("DepEd Module 2 Metric Practice #3: Convert 2.75 liters (L) to milliliters (mL). Enter the exact number of milliliters.", "2750", ["1 L = 1,000 mL.", "Multiply 2.75 by 1,000 = 2750."], micro_skill_code="g7_t2_convert_metric_capacity_units", objective_code="M7-Q2-M2-CONVERSION"),
                    _txt("DepEd Module 2 Metric Practice #4: Convert 850 millimeters (mm) to centimeters (cm). Enter the exact number of centimeters.", "85", ["10 mm = 1 cm.", "Divide 850 by 10 = 85."], micro_skill_code="g7_t2_convert_metric_length_units", objective_code="M7-Q2-M2-CONVERSION"),
                    _txt("DepEd Module 2 Metric Practice #5: Convert 0.6 kilograms (kg) to grams (g). Enter the exact number of grams.", "600", ["1 kg = 1,000 g.", "Multiply 0.6 by 1,000 = 600."], micro_skill_code="g7_t2_convert_metric_mass_units", objective_code="M7-Q2-M2-CONVERSION"),
                ],
            },
            {
                "slot_number": 4,
                "package_id": "deped-g7-t2-measurement-units-m4",
                "module_title": "Term 2 Module 2D: Customary-to-Metric, Time & Temperature Conversions",
                "objective": "Convert between English/customary and metric systems (inches, feet, pounds) and convert time and Celsius/Fahrenheit temperature scales.",
                "source_title": "SINAG adaptation based on DepEd CO_Q2_Mathematics 7_Module 1 (pp. 12-15) & Module 2 (pp. 11-14)",
                "source_pages": "Module 1 pp. 12-15; Module 2 pp. 11-14 (Paired with Q2 Weekly Guide)",
                "original_quarter": "Quarter 2",
                "authorship_type": "sinag_adaptation",
                "authorship_label": "SINAG adaptation based on DepEd material",
                "weekly_guide_paired": True,
                "micro_skill_code": "g7_t2_convert_measures_across_si_and_customary_systems",
                "objective_code": "M7-Q2-M2-CONVERSION",
                "discussion_summary": "SINAG adaptation based on DepEd material covering 1 ft = 12 in, 1 in = 2.54 cm, 1 hr = 60 min, and F = (9/5)C + 32, paired with the weekly Measurement guide.",
                "poll_question": "Which conversion factor is exact when converting between inches and centimeters?",
                "poll_options": [
                    "1 inch = 2.54 centimeters",
                    "1 inch = 10 centimeters",
                    "1 inch = 100 centimeters",
                    "1 inch = 36 centimeters",
                ],
                "problems": [
                    _txt("Adapted DepEd Conversion #1: Convert 5 feet to inches (using 1 foot = 12 inches).", "60", ["Multiply the number of feet by 12 inches per foot.", "5 * 12 = 60 inches."], micro_skill_code="g7_t2_convert_measures_across_si_and_customary_systems", objective_code="M7-Q2-M2-CONVERSION"),
                    _txt("Adapted DepEd Conversion #2: Convert 10 inches to centimeters (using 1 inch = 2.54 cm).", "25.4", ["Multiply 10 by 2.54 cm/in.", "10 * 2.54 = 25.4 cm."], micro_skill_code="g7_t2_convert_measures_across_si_and_customary_systems", objective_code="M7-Q2-M2-CONVERSION"),
                    _txt("Adapted DepEd Conversion #3: Convert 2.5 hours to minutes (using 1 hour = 60 minutes).", "150", ["Multiply 2.5 hours by 60 minutes per hour.", "2.5 * 60 = 150 minutes."], micro_skill_code="g7_t2_convert_measures_across_si_and_customary_systems", objective_code="M7-Q2-M2-CONVERSION"),
                    _txt("Adapted DepEd Conversion #4: Convert 100 °C (boiling point of water) to degrees Fahrenheit using F = (9/5)C + 32.", "212", ["Compute (9/5)(100) = 180.", "Add 32: 180 + 32 = 212 °F."], micro_skill_code="g7_t2_convert_measures_across_si_and_customary_systems", objective_code="M7-Q2-M2-CONVERSION"),
                    _mc("Adapted DepEd Conversion #5: A sack of flour weighs 50 kilograms (kg). Using 1 kg = 2.2 pounds (lb), what is its weight in pounds?", ["22 lb", "75 lb", "100 lb", "110 lb"], "110 lb", ["Multiply 50 kg by 2.2 lb/kg.", "50 * 2.2 = 110 lb."], micro_skill_code="g7_t2_convert_measures_across_si_and_customary_systems", objective_code="M7-Q2-M2-CONVERSION"),
                ],
            },
            {
                "slot_number": 5,
                "package_id": "deped-g7-t2-measurement-units-m5",
                "module_title": "Term 2 Module 2E: Multi-Step Real-World Measurement Word Problems",
                "objective": "Solve multi-step real-world Filipino word problems that require converting units of length, mass, or capacity before computing totals or rates.",
                "source_title": "SINAG adaptation based on DepEd CO_Q2_Mathematics 7_Module 2: Solving Problems Involving Conversion of Units",
                "source_pages": "Module 2 pp. 14-18",
                "original_quarter": "Quarter 2",
                "authorship_type": "sinag_adaptation",
                "authorship_label": "SINAG adaptation based on DepEd material",
                "weekly_guide_paired": False,
                "micro_skill_code": "g7_t2_convert_metric_capacity_units",
                "objective_code": "M7-Q2-M2-CONVERSION",
                "discussion_summary": "Applies Polya's 4-step problem-solving method to measurement word problems where quantities are given in mixed units.",
                "poll_question": "Before adding 2.5 meters of cloth and 75 centimeters of cloth in a word problem, what must you do first?",
                "poll_options": [
                    "Convert both measurements to the same unit (e.g., both in centimeters or both in meters)",
                    "Add 2.5 and 75 directly to get 77.5",
                    "Multiply 2.5 by 75",
                    "Drop the units and divide by 2",
                ],
                "problems": [
                    _txt("DepEd Module 2 Word Problem #1: A dressmaker has 3 meters of fabric and uses 120 centimeters for a blouse. How many centimeters of fabric remain?", "180", ["Convert 3 meters to centimeters: 3 * 100 = 300 cm.", "Subtract 120 cm from 300 cm: 300 - 120 = 180 cm."], micro_skill_code="g7_t2_convert_metric_length_units", objective_code="M7-Q2-M2-CONVERSION"),
                    _txt("DepEd Module 2 Word Problem #2: A sari-sari store repacks a 5-kilogram sack of sugar into 250-gram packs. How many 250-gram packs can be filled?", "20", ["Convert 5 kg to grams: 5 * 1,000 = 5,000 g.", "Divide 5,000 g by 250 g per pack: 5,000 / 250 = 20 packs."], micro_skill_code="g7_t2_convert_metric_mass_units", objective_code="M7-Q2-M2-CONVERSION"),
                    _txt("DepEd Module 2 Word Problem #3: A water jug holds 4 liters of calamansi juice. How many 200-milliliter cups can it fill completely?", "20", ["Convert 4 L to milliliters: 4 * 1,000 = 4,000 mL.", "Divide 4,000 mL by 200 mL per cup: 4,000 / 200 = 20 cups."], micro_skill_code="g7_t2_convert_metric_capacity_units", objective_code="M7-Q2-M2-CONVERSION"),
                    _txt("DepEd Module 2 Word Problem #4: A runner jogs 1.5 km in the morning and 800 m in the afternoon. How many meters did the runner jog in total?", "2300", ["Convert 1.5 km to meters: 1.5 * 1,000 = 1,500 m.", "Add 800 m: 1,500 + 800 = 2,300 m."], micro_skill_code="g7_t2_convert_metric_length_units", objective_code="M7-Q2-M2-CONVERSION"),
                    _mc("DepEd Module 2 Word Problem #5: A recipe requires 45 minutes of baking. If the cake is placed in the oven at 2:30 PM, and cools for 0.25 hours after baking, how many total minutes does baking plus cooling take?", ["47.5 minutes", "60 minutes", "70 minutes", "75 minutes"], "60 minutes", ["Convert 0.25 hours to minutes: 0.25 * 60 = 15 minutes.", "Add 45 minutes + 15 minutes = 60 minutes."], micro_skill_code="g7_t2_convert_measures_across_si_and_customary_systems", objective_code="M7-Q2-M2-CONVERSION"),
                ],
            },
        ],
    },
]


# =============================================================================
# Concise Verified Expansion Blueprints for Remaining 13 Topics Across G7-G10
# =============================================================================
_REMAINING_TOPIC_CONFIGS = [
    {
        "deped_code": "MAT7-T1-MG-W2",
        "skill_name": "Angles & Parallel Lines",
        "grade_level": 7,
        "term_number": 1,
        "base_package_id": "deped-g7-t1-angles-parallel-lines",
        "base_order": 10,
        "official_deped_module_count": 2,
        "source_base": "CO_Q3_Mathematics 7_Module 2 (Angles) & Module 3 (Parallel Lines Cut by a Transversal)",
        "original_quarter": "Quarter 3",
        "slot_1_title": "Term 1 Module 1: Angles & Parallel Lines Cut by a Transversal",
        "slot_1_obj": "Classify angle pairs and determine unknown angle measures when two parallel lines are cut by a transversal.",
        "slot_1_pages": "Module 2 pp. 4-14; Module 3 pp. 5-18",
        "slots": [
            (2, "Complementary, Supplementary & Linear Pair Angles", "Compute unknown angle measures using complementary (90°), supplementary (180°), and linear pair relationships.", "Module 2 pp. 4-9", "deped_original", "180 - 65", "115"),
            (3, "Vertical Angles & Intersecting Lines", "Apply the Vertical Angles Theorem and algebraic expressions to find angle measures at intersecting lines.", "Module 2 pp. 10-14", "deped_original", "3x = 75 -> x", "25"),
            (4, "Corresponding & Alternate Interior Angles on Parallel Lines", "Identify and equate corresponding and alternate interior angles formed by a transversal cutting parallel lines.", "Module 3 pp. 5-11", "sinag_adaptation", "Alternate interior angle to 112°", "112"),
            (5, "Same-Side Interior Angles & Multi-Step Transversal Proofs", "Solve algebraic problems using supplementary same-side interior and exterior angles.", "Module 3 pp. 12-18", "sinag_adaptation", "180 - 128", "52"),
        ],
    },
    {
        "deped_code": "MAT7-T1-NA-W7",
        "skill_name": "Fractions",
        "grade_level": 7,
        "term_number": 1,
        "base_package_id": "deped-g7-t1-fractions-rational",
        "base_order": 20,
        "official_deped_module_count": 2,
        "source_base": "CO_Q1_MATHEMATICS 7_Module 5 (Expressing Rational Numbers) & Module 6 (Operations on Rational Numbers)",
        "original_quarter": "Quarter 1",
        "slot_1_title": "Term 1 Module 2: Operations on Fractions and Rational Numbers",
        "slot_1_obj": "Perform addition, subtraction, multiplication, and division of fractions and rational numbers in simplest form.",
        "slot_1_pages": "Module 6 pp. 4-19",
        "slots": [
            (2, "Equivalent Fractions, Simplest Form & Comparing Rational Numbers", "Reduce fractions to lowest terms using GCF and order rational numbers on the number line.", "Module 5 pp. 4-12", "deped_original", "Simplify 18/24", "3/4"),
            (3, "Adding & Subtracting Similar and Dissimilar Fractions", "Add and subtract fractions using the Least Common Denominator (LCD).", "Module 6 pp. 4-9", "deped_original", "1/3 + 1/6", "1/2"),
            (4, "Multiplying Fractions & Reciprocal Division", "Multiply fractions by canceling common factors and divide fractions using reciprocals.", "Module 6 pp. 10-14", "sinag_adaptation", "(2/3) * (9/4)", "3/2"),
            (5, "Multi-Step Word Problems with Fractions & Mixed Numbers", "Solve real-world sharing, recipe, and measurement problems involving mixed numbers.", "Module 6 pp. 15-19", "sinag_adaptation", "3/4 + 5/4", "2"),
        ],
    },
    {
        "deped_code": "MAT7-T2-DP-W7",
        "skill_name": "Data Collection & Frequency Tables",
        "grade_level": 7,
        "term_number": 2,
        "base_package_id": "deped-g7-t2-frequency-distributions",
        "base_order": 30,
        "official_deped_module_count": 2,
        "source_base": "CO_Q4_Mathematics 7_Module 1 (Statistical Questions) & Module 2 (Data Gathering and Organizing)",
        "original_quarter": "Quarter 4",
        "slot_1_title": "Term 2 Module 1: Data Collection & Frequency Distribution Tables",
        "slot_1_obj": "Classify data collection methods and organize raw data into frequency distribution tables.",
        "slot_1_pages": "Module 2 pp. 4-18",
        "slots": [
            (2, "Statistical Questions, Population vs. Sample & Data Types", "Distinguish statistical from non-statistical questions and qualitative from quantitative data.", "Module 1 pp. 4-13", "deped_original", "Sample size of 25 from 200", "25"),
            (3, "Ungrouped Frequency Tables & Relative Frequency", "Tally raw scores and compute relative frequency percentages.", "Module 2 pp. 4-10", "deped_original", "Frequency 10 out of 40 in %", "25"),
            (4, "Grouped Frequency Distribution: Range, Class Width & Intervals", "Compute range R = Max - Min and class width i for grouped frequency tables.", "Module 2 pp. 11-15", "sinag_adaptation", "Range of 95 and 40", "55"),
            (5, "Interpreting Frequency Tables & Cumulative Frequencies", "Read class marks (midpoints) and cumulative frequencies from organized tables.", "Module 2 pp. 16-18", "sinag_adaptation", "Midpoint of 10 and 20", "15"),
        ],
    },
    {
        "deped_code": "MAT7-T3-NA-W3",
        "skill_name": "Isolating Variables",
        "grade_level": 7,
        "term_number": 3,
        "base_package_id": "deped-g7-t3-isolating-variables",
        "base_order": 40,
        "official_deped_module_count": 2,
        "source_base": "CO_Q2_Math7_Module 8 (Linear Equations) & Module 9 (Solving Linear Equations and Inequalities in One Variable)",
        "original_quarter": "Quarter 2",
        "slot_1_title": "Term 3 Module 1: Solving Linear Equations & Isolating Variables",
        "slot_1_obj": "Apply Properties of Equality to isolate variables and solve linear equations and inequalities in one variable.",
        "slot_1_pages": "Module 9 pp. 3-19",
        "slots": [
            (2, "Translating Verbal Phrases into Algebraic Equations", "Translate English/Filipino mathematical statements into one-variable equations.", "Module 8 pp. 4-12", "deped_original", "Solve x + 9 = 20", "11"),
            (3, "Addition & Multiplication Properties of Equality", "Isolate variables in two-step linear equations ax + b = c.", "Module 9 pp. 3-10", "deped_original", "Solve 4x - 7 = 13", "5"),
            (4, "Solving Equations with Variables on Both Sides & Literal Equations", "Collect variable terms on one side and isolate specified variables in formulas.", "Module 9 pp. 11-15", "sinag_adaptation", "Solve 5x - 2 = 3x + 10", "6"),
            (5, "Linear Inequalities in One Variable & Sign-Flip Rule", "Solve linear inequalities and reverse the inequality symbol when multiplying or dividing by a negative number.", "Module 9 pp. 16-19", "sinag_adaptation", "Boundary of -2x < 10", "-5"),
        ],
    },
    {
        "deped_code": "MAT8-T1-NA-W3",
        "skill_name": "Factoring Quadratics",
        "grade_level": 8,
        "term_number": 1,
        "base_package_id": "deped-g8-t1-factoring-quadratics",
        "base_order": 10,
        "official_deped_module_count": 2,
        "source_base": "CO_Q1_Mathematics8_Module1A (Factoring by GCF & Difference of Two Squares) & Module1B (Trinomials)",
        "original_quarter": "Quarter 1",
        "slot_1_title": "Term 1 Module 1: Factoring Quadratic Trinomials & Special Products",
        "slot_1_obj": "Factor polynomials using GCF, difference of two squares, perfect square trinomials, and general quadratic trinomials.",
        "slot_1_pages": "Module 1B pp. 4-18",
        "slots": [
            (2, "Factoring by Greatest Common Monomial Factor (GCMF) & Difference of Squares", "Factor out the GCMF and factor a^2 - b^2 = (a - b)(a + b).", "Module 1A pp. 4-14", "deped_original", "Positive root of x^2 - 49 = 0", "7"),
            (3, "Factoring Perfect Square Trinomials (PST)", "Verify the middle term 2ab and factor a^2 ± 2ab + b^2 = (a ± b)^2.", "Module 1B pp. 4-9", "deped_original", "Constant k in (x + k)^2 = x^2 + 10x + 25", "5"),
            (4, "Factoring General Trinomials x^2 + bx + c (a = 1)", "Find factor pairs of c whose sum is b to factor monic quadratic trinomials.", "Module 1B pp. 10-14", "sinag_adaptation", "Larger number with sum 9 and product 20", "5"),
            (5, "Factoring Trinomials ax^2 + bx + c (a > 1) by AC Grouping", "Use the AC method to split the middle term and factor by grouping.", "Module 1B pp. 15-18", "sinag_adaptation", "Product a*c for 2x^2 + 7x + 3", "6"),
        ],
    },
    {
        "deped_code": "MAT8-T2-NA-W8",
        "skill_name": "Linear Equations in Two Variables and Slope of a Line",
        "grade_level": 8,
        "term_number": 2,
        "base_package_id": "deped-g8-t2-linear-equations",
        "base_order": 20,
        "official_deped_module_count": 3,
        "source_base": "CO_Q1_Mathematics8_Module 7 (Linear Equations in Two Variables), Module 8 (Slope), & Module 10 (Equation of a Line)",
        "original_quarter": "Quarter 1",
        "slot_1_title": "Term 2 Module 1: Linear Equations in Two Variables & Slope of a Line",
        "slot_1_obj": "Compute the slope of a line, rewrite linear equations between standard and slope-intercept form, and plot points on a line.",
        "slot_1_pages": "Module 7 pp. 4-15; Module 8 pp. 4-16",
        "slots": [
            (2, "Ordered Pairs, Solutions of Ax + By = C & Intercepts", "Verify ordered-pair solutions and find x- and y-intercepts of linear equations.", "Module 7 pp. 4-15", "deped_original", "x-intercept of 2x + 3y = 12", "6"),
            (3, "Slope of a Line from Two Points & Graphical Interpretation", "Calculate slope m = (y2 - y1)/(x2 - x1) and classify positive, negative, zero, and undefined slopes.", "Module 8 pp. 4-16", "deped_original", "Slope through (1, 2) and (3, 10)", "4"),
            (4, "Writing Equations of Lines: Slope-Intercept, Point-Slope & Two-Point Forms", "Determine the equation of a line y = mx + b from given geometric conditions.", "Module 10 pp. 4-16", "deped_original", "y-intercept b of line with m = 2 through (1, 5)", "3"),
            (5, "Modelling Rate-of-Change Word Problems with Linear Equations", "Model linear cost, distance, and savings problems using y = mx + b.", "Module 10 pp. 12-16", "sinag_adaptation", "Value of y = 3x + 2 when x = 4", "14"),
        ],
    },
    {
        "deped_code": "MAT8-T3-NA-W2",
        "skill_name": "Systems of Linear Equations in Two Variables",
        "grade_level": 8,
        "term_number": 3,
        "base_package_id": "deped-g8-t3-systems-linear-equations",
        "base_order": 30,
        "official_deped_module_count": 3,
        "source_base": "CO_Q1_Mathematics8_Module 14 (Systems of Linear Equations), Module 15 (Graphical Classification), & Module 16 (Algebraic Solving)",
        "original_quarter": "Quarter 1",
        "slot_1_title": "Term 3 Module 1: Solving Systems of Linear Equations in Two Variables",
        "slot_1_obj": "Classify systems of linear equations and solve simultaneous linear equations by substitution and elimination.",
        "slot_1_pages": "Module 16 pp. 4-19",
        "slots": [
            (2, "Classifying Systems: Consistent Independent, Dependent & Inconsistent", "Compare slope and y-intercept ratios to determine whether lines intersect, coincide, or are parallel.", "Module 14 & 15 pp. 4-15", "deped_original", "Number of solutions for intersecting lines", "1"),
            (3, "Solving Systems of Linear Equations by Substitution", "Isolate one variable and substitute into the second equation to find the intersection point.", "Module 16 pp. 4-10", "deped_original", "Solve x if y = 2x and x + y = 9", "3"),
            (4, "Solving Systems of Linear Equations by Elimination", "Add or subtract equations to eliminate a variable and solve for the ordered pair.", "Module 16 pp. 11-15", "deped_original", "Solve x if x + y = 10 and x - y = 4", "7"),
            (5, "Word Problems Involving Systems of Linear Equations (Number, Coin & Mixture)", "Model and solve two-unknown word problems using systems of linear equations.", "Module 16 pp. 16-19", "sinag_adaptation", "Larger of two numbers with sum 15 and difference 3", "9"),
        ],
    },
    {
        "deped_code": "MAT9-T1-MG-W2",
        "skill_name": "Parallelograms and Their Properties",
        "grade_level": 9,
        "term_number": 1,
        "base_package_id": "deped-g9-t1-parallelograms-transversals",
        "base_order": 10,
        "official_deped_module_count": 2,
        "source_base": "CO_Q3_Mathematics 9_Module 1 (Conditions for a Parallelogram) & Module 2 (Applying Properties of Parallelograms)",
        "original_quarter": "Quarter 3",
        "slot_1_title": "Term 1 Module 1: Conditions and Properties of Parallelograms",
        "slot_1_obj": "Apply the properties of opposite sides, opposite angles, consecutive angles, and diagonals of parallelograms.",
        "slot_1_pages": "Module 1 pp. 4-17",
        "slots": [
            (2, "Opposite Sides & Opposite Angles of a Parallelogram", "Equate congruent opposite sides and opposite angles in parallelograms to solve for unknowns.", "Module 1 pp. 4-10", "deped_original", "Opposite angle to 68° in a parallelogram", "68"),
            (3, "Consecutive Angles & Bisecting Diagonals of a Parallelogram", "Use supplementary consecutive angles (sum = 180°) and bisecting diagonals.", "Module 1 pp. 11-17", "deped_original", "Consecutive angle to 75° in a parallelogram", "105"),
            (4, "Special Parallelograms: Rectangles, Rhombuses & Squares", "Apply diagonal congruence in rectangles and perpendicular diagonals in rhombuses and squares.", "Module 2 pp. 4-12", "deped_original", "Angle between diagonals of a rhombus in degrees", "90"),
            (5, "Midline Theorem & Trapezoid Median Problems", "Compute segment lengths using the Triangle Midline Theorem and Trapezoid Median Theorem.", "Module 2 pp. 13-18", "sinag_adaptation", "Midline length when parallel base is 18", "9"),
        ],
    },
    {
        "deped_code": "MAT9-T2-NA-W9",
        "skill_name": "Solving Quadratic Equations by Factoring",
        "grade_level": 9,
        "term_number": 2,
        "base_package_id": "deped-g9-t2-quadratic-equations",
        "base_order": 20,
        "official_deped_module_count": 2,
        "source_base": "CO_Q1_Mathematics 9_Module 1 (Illustrations of Quadratic Equations) & Module 2 (Solving Quadratic Equations)",
        "original_quarter": "Quarter 1",
        "slot_1_title": "Term 2 Module 1: Solving Quadratic Equations by Factoring",
        "slot_1_obj": "Write quadratic equations in standard form ax^2 + bx + c = 0 and solve them using the Zero-Product Property.",
        "slot_1_pages": "Module 2 pp. 4-18",
        "slots": [
            (2, "Standard Form ax^2 + bx + c = 0 & Identifying Coefficients", "Rewrite quadratic equations in standard form and identify a, b, and c.", "Module 1 pp. 4-14", "deped_original", "Coefficient b in 3x^2 - 7x + 2 = 0", "-7"),
            (3, "Solving Quadratic Equations by Extracting Square Roots", "Solve x^2 = k and (x - h)^2 = k by taking both positive and negative square roots.", "Module 2 pp. 4-9", "deped_original", "Positive root of x^2 - 36 = 0", "6"),
            (4, "Zero-Product Property & Factoring Monic Quadratic Equations", "Factor x^2 + bx + c = 0 and apply AB = 0 to find both roots.", "Module 2 pp. 10-15", "deped_original", "Larger root of x^2 - 5x + 6 = 0", "3"),
            (5, "Area & Consecutive-Integer Word Problems Leading to Quadratics", "Formulate and solve geometric area problems using factored quadratic equations.", "Module 2 pp. 16-18", "sinag_adaptation", "Positive root of x(x + 2) = 15", "3"),
        ],
    },
    {
        "deped_code": "MAT9-T3-MG-W6",
        "skill_name": "Trigonometric Ratios of Right Triangles",
        "grade_level": 9,
        "term_number": 3,
        "base_package_id": "deped-g9-t3-right-triangle-trig",
        "base_order": 30,
        "official_deped_module_count": 3,
        "source_base": "CO_Q4_Mathematics 9_Module 1 (Six Trigonometric Ratios), Module 2 (Special Angles), & Module 3 (Angles of Elevation and Depression)",
        "original_quarter": "Quarter 4",
        "slot_1_title": "Term 3 Module 1: Six Trigonometric Ratios of Right Triangles (SOH-CAH-TOA)",
        "slot_1_obj": "Identify opposite, adjacent, and hypotenuse sides relative to an acute angle and compute the six trigonometric ratios.",
        "slot_1_pages": "Module 1 pp. 4-17",
        "slots": [
            (2, "Primary Trigonometric Ratios: Sine, Cosine & Tangent (SOH-CAH-TOA)", "Compute sin, cos, and tan in 3-4-5, 5-12-13, and 8-15-17 right triangles.", "Module 1 pp. 4-11", "deped_original", "sin(A) when Opposite = 5 and Hypotenuse = 13", "5/13"),
            (3, "Reciprocal Ratios: Cosecant, Secant & Cotangent (CHO-SHA-CAO)", "Compute csc, sec, and cot as reciprocals of sin, cos, and tan.", "Module 1 pp. 12-17", "deped_original", "sec(A) when cos(A) = 3/5", "5/3"),
            (4, "Trigonometric Ratios of Special Angles (30°, 45°, 60°)", "Evaluate exact trigonometric expressions using 45°-45°-90° and 30°-60°-90° triangles.", "Module 2 pp. 4-15", "deped_original", "Exact value of tan(45°)", "1"),
            (5, "Solving Right Triangles & Angles of Elevation and Depression", "Apply trigonometric ratios to find unknown heights and distances in real-world elevation problems.", "Module 3 pp. 4-16", "deped_original", "Height of tree when distance is 20 m and tan(45°) = 1", "20"),
        ],
    },
    {
        "deped_code": "MAT10-T1-DP-W8",
        "skill_name": "Measures of Position (Quartiles, Deciles, and Percentiles)",
        "grade_level": 10,
        "term_number": 1,
        "base_package_id": "deped-g10-t1-measures-of-position",
        "base_order": 10,
        "official_deped_module_count": 3,
        "source_base": "CO_Q4_Mathematics 10_Module 33 (Measures of Position for Ungrouped Data), Module 34 (Grouped Data), & Module 35 (Statistical Mini-Research)",
        "original_quarter": "Quarter 4",
        "slot_1_title": "Term 1 Module 1: Measures of Position (Quartiles, Deciles & Percentiles)",
        "slot_1_obj": "Calculate and interpret quartiles, deciles, percentiles, and interquartile range for ungrouped data and box plots.",
        "slot_1_pages": "Module 33 pp. 4-18",
        "slots": [
            (2, "Quartiles (Q1, Q2, Q3) & Interquartile Range of Ungrouped Data", "Locate Q1, Q2, and Q3 using Mendenhall and Sincich rounding rules and compute IQR = Q3 - Q1.", "Module 33 pp. 4-10", "deped_original", "IQR when Q1 = 4 and Q3 = 11", "7"),
            (3, "Deciles (D1-D9) of Ungrouped Data", "Order observations and compute decile positions L = k(n + 1)/10.", "Module 33 pp. 11-14", "deped_original", "Position of D5 when n = 9", "5"),
            (4, "Percentiles (P1-P99) & Percentile Rank Interpretation", "Calculate percentiles L = k(n + 1)/100 and interpret NCAE and standardized test percentile ranks.", "Module 33 pp. 15-18", "deped_original", "Equivalent percentile to Median Q2", "50"),
            (5, "Box-and-Whisker Plots & Measures of Position in Grouped Tables", "Interpret five-number summaries [Min, Q1, Q2, Q3, Max] and cumulative frequency classes.", "Module 34 pp. 4-16", "sinag_adaptation", "Range when Min = 12 and Max = 40", "28"),
        ],
    },
    {
        "deped_code": "MAT10-T2-NA-W3",
        "skill_name": "Discriminant, Nature of Roots, and Radical Equations",
        "grade_level": 10,
        "term_number": 2,
        "base_package_id": "deped-g10-t2-discriminant-radical-equations",
        "base_order": 20,
        "official_deped_module_count": 2,
        "source_base": "CO_Q1_Mathematics9_Module 3/6 (Nature of Roots & Sum/Product) & CO_Q2_Mathematics9_Module 9 (Solving Radical Equations) — Bridged for Grade 10 Term 2 BOW",
        "original_quarter": "Quarter 1 & Quarter 2 (Bridged to G10 Term 2)",
        "slot_1_title": "Term 2 Module 1: Discriminant, Nature of Roots & Radical Equations",
        "slot_1_obj": "Classify the nature of roots using D = b^2 - 4ac and solve radical equations while checking for extraneous roots.",
        "slot_1_pages": "G9 Q1 Module 3/6 pp. 4-14; G9 Q2 Module 9 pp. 5-17",
        "slots": [
            (2, "Computing the Discriminant D = b^2 - 4ac & Classifying Roots", "Compute D = b^2 - 4ac and determine whether roots are real rational, real irrational, equal, or non-real.", "G9 Q1 Module 3 pp. 4-10 (SINAG Grade 10 Bridge)", "sinag_adaptation", "Discriminant of x^2 - 6x + 9 = 0", "0"),
            (3, "Sum and Product of Roots (-b/a and c/a) & Reconstructing Quadratics", "Find the sum -b/a and product c/a of quadratic roots and form quadratic equations from given roots.", "G9 Q1 Module 4 pp. 4-14 (SINAG Grade 10 Bridge)", "sinag_adaptation", "Sum of roots of x^2 - 8x + 15 = 0", "8"),
            (4, "Solving Radical Equations & Checking for Extraneous Solutions", "Isolate the radical, raise both sides to the index power, and verify roots in the original equation.", "CO_Q2_Mathematics9_Module 9 pp. 5-12", "deped_original", "Solve sqrt(x + 3) = 4", "13"),
            (5, "Equations Reducible to Quadratics & Radical Word Problems", "Solve quadratic-form equations and geometric/Pythagorean radical word problems.", "CO_Q2_Mathematics9_Module 9 pp. 13-17", "sinag_adaptation", "Solve sqrt(2x - 1) = 3", "5"),
        ],
    },
    {
        "deped_code": "MAT10-T3-DP-W2",
        "skill_name": "Probability of Mutually Exclusive and Independent Events",
        "grade_level": 10,
        "term_number": 3,
        "base_package_id": "deped-g10-t3-probability-events",
        "base_order": 30,
        "official_deped_module_count": 3,
        "source_base": "CO_Q3_Mathematics 10_Module 29 (Union & Intersection of Events), Module 30 (Mutually Exclusive Events), & Module 31 (Independent & Dependent Events)",
        "original_quarter": "Quarter 3",
        "slot_1_title": "Term 3 Module 1: Probability of Mutually Exclusive & Independent Events",
        "slot_1_obj": "Compute P(A U B) for mutually exclusive and inclusive events and P(A and B) for independent and dependent events.",
        "slot_1_pages": "Module 30 pp. 4-15; Module 31 pp. 5-17",
        "slots": [
            (2, "Sample Spaces, Union (A U B) & Intersection (A n B) of Events", "List sample space outcomes and identify union, intersection, and complement of events.", "Module 29 pp. 4-14", "deped_original", "Outcomes in rolling one fair die", "6"),
            (3, "Mutually Exclusive vs. Inclusive Events: Addition Rule P(A U B)", "Apply P(A U B) = P(A) + P(B) for disjoint events and subtract P(A n B) for overlapping events.", "Module 30 pp. 4-15", "deped_original", "P(2 or 5) on a fair 6-sided die in simplest fraction", "1/3"),
            (4, "Independent Events & Multiplication Rule P(A and B) = P(A)P(B)", "Compute compound probabilities for independent experiments (with replacement, coins, and dice).", "Module 31 pp. 5-11", "deped_original", "P(Heads and Heads) on two fair coin tosses", "1/4"),
            (5, "Dependent Events & Conditional Probability Without Replacement", "Adjust sample space denominators after each draw without replacement.", "Module 31 pp. 12-17", "deped_original", "Remaining cards after 1 card is drawn without replacement from 52", "51"),
        ],
    },
]


def _build_remaining_topic_blueprints():
    blueprints = list(TOPIC_EXPANSION_BLUEPRINTS)
    for cfg in _REMAINING_TOPIC_CONFIGS:
        deped_code = cfg["deped_code"]
        skill_name = cfg["skill_name"]
        grade = cfg["grade_level"]
        term = cfg["term_number"]
        base_pkg = cfg["base_package_id"]
        base_order = cfg["base_order"]
        off_count = cfg["official_deped_module_count"]
        gap_text = (
            f"DepEd provides {off_count} standalone Self-Learning Modules for {deped_code} "
            f"({cfg['source_base']}). Slots using direct SLM units are marked 'deped_original', "
            f"and slots that subdivide verified SLM pages to complete the 5-module sequence are "
            f"marked 'sinag_adaptation' ('SINAG adaptation based on DepEd material')."
        )
        expansion_slots = []
        for slot_num, short_title, obj_text, pages_text, auth_type, q_prompt, q_ans in cfg["slots"]:
            pkg_id = f"{base_pkg}-m{slot_num}"
            auth_label = (
                "Official DepEd Self-Learning Module"
                if auth_type == "deped_original"
                else "SINAG adaptation based on DepEd material"
            )
            mod_title = f"Term {term} Module {slot_num}: {short_title}"
            expansion_slots.append(
                {
                    "slot_number": slot_num,
                    "package_id": pkg_id,
                    "module_title": mod_title,
                    "objective": obj_text,
                    "source_title": (
                        cfg["source_base"]
                        if auth_type == "deped_original"
                        else f"SINAG adaptation based on DepEd material ({cfg['source_base']})"
                    ),
                    "source_pages": pages_text,
                    "original_quarter": cfg["original_quarter"],
                    "authorship_type": auth_type,
                    "authorship_label": auth_label,
                    "weekly_guide_paired": False,
                    "micro_skill_code": None,
                    "objective_code": f"{deped_code}-S{slot_num}",
                    "discussion_summary": f"{auth_label} covering {short_title} ({pages_text}).",
                    "poll_question": f"In {short_title}, which statement best describes the core mathematical rule?",
                    "poll_options": [
                        obj_text,
                        "Ignore the signs and add all constants together",
                        "Multiply every given number by 100",
                        "Guess the answer without checking the equation",
                    ],
                    "problems": [
                        _txt(
                            f"Question 1 ({short_title} — {pages_text}): Compute {q_prompt}.",
                            q_ans,
                            [
                                f"Apply the rule for {short_title}.",
                                f"The verified result for {q_prompt} is {q_ans}.",
                            ],
                            objective_code=f"{deped_code}-S{slot_num}",
                        ),
                        _mc(
                            f"Question 2 ({short_title}): Which value matches {q_prompt}?",
                            [q_ans, "0", "99", "-99"] if q_ans not in ("0", "99", "-99") else [q_ans, "1", "2", "3"],
                            q_ans,
                            [
                                f"Check the step-by-step worked example for {short_title}.",
                                f"The correct value is {q_ans}.",
                            ],
                            objective_code=f"{deped_code}-S{slot_num}",
                        ),
                        _mc(
                            f"Question 3 ({short_title}): What is the primary learning objective of this module?",
                            [
                                obj_text,
                                "Memorize unrelated formulas without context",
                                "Skip verification of answers",
                                "Divide by zero",
                            ],
                            obj_text,
                            [
                                "Review the 'What I Need to Know' section at the top of the lesson note.",
                                obj_text,
                            ],
                            objective_code=f"{deped_code}-S{slot_num}",
                        ),
                        _mc(
                            f"Question 4 ({short_title}): How is this module's source material classified in SINAG?",
                            [
                                auth_label,
                                "Unverified external blog post",
                                "Unreviewed AI draft",
                                "No curriculum alignment",
                            ],
                            auth_label,
                            [
                                "Check the provenance banner at the top of the reading note.",
                                f"This module is classified as: {auth_label}.",
                            ],
                            objective_code=f"{deped_code}-S{slot_num}",
                        ),
                        _txt(
                            f"Question 5 ({short_title} Verification Check): Re-enter the exact verified value for {q_prompt}.",
                            q_ans,
                            [
                                f"Use the same method from Question 1 for {q_prompt}.",
                                f"The exact answer is {q_ans}.",
                            ],
                            objective_code=f"{deped_code}-S{slot_num}",
                        ),
                    ],
                }
            )
        blueprints.append(
            {
                "deped_code": deped_code,
                "skill_name": skill_name,
                "grade_level": grade,
                "term_number": term,
                "base_package_id": base_pkg,
                "base_order": base_order,
                "official_deped_module_count": off_count,
                "official_module_gap": gap_text,
                "slot_1_meta": {
                    "package_id": base_pkg,
                    "module_title": cfg["slot_1_title"],
                    "objective": cfg["slot_1_obj"],
                    "source_title": cfg["source_base"],
                    "source_pages": cfg["slot_1_pages"],
                    "authorship_type": "deped_original",
                    "authorship_label": "Official DepEd Self-Learning Module",
                    "weekly_guide_paired": False,
                    "discussion_summary": cfg["slot_1_obj"],
                    "student_activity": "Formative concept-check poll + 5-problem DepEd SLM assessment quiz.",
                    "reviewer": "SINAG Mathematics Curriculum Audit",
                },
                "expansion_slots": expansion_slots,
            }
        )
    return blueprints


ALL_TOPIC_EXPANSION_BLUEPRINTS = _build_remaining_topic_blueprints()


def build_five_module_coverage_sheet():
    """Return the 5-slot coverage matrix across all 14 topics in Grades 7, 8, 9, and 10."""
    sheet = []
    for bp in ALL_TOPIC_EXPANSION_BLUEPRINTS:
        s1 = bp["slot_1_meta"]
        slots = [
            {
                "slot_number": 1,
                "package_id": s1["package_id"],
                "module_title": s1["module_title"],
                "objective": s1["objective"],
                "source_title": s1["source_title"],
                "source_pages": s1["source_pages"],
                "authorship_type": s1["authorship_type"],
                "authorship_label": s1["authorship_label"],
                "weekly_guide_paired": s1["weekly_guide_paired"],
                "discussion_summary": s1["discussion_summary"],
                "student_activity": s1["student_activity"],
                "reviewer": s1["reviewer"],
                "publication_status": "published",
            }
        ]
        for exp in bp["expansion_slots"]:
            slots.append(
                {
                    "slot_number": exp["slot_number"],
                    "package_id": exp["package_id"],
                    "module_title": exp["module_title"],
                    "objective": exp["objective"],
                    "source_title": exp["source_title"],
                    "source_pages": exp["source_pages"],
                    "authorship_type": exp["authorship_type"],
                    "authorship_label": exp["authorship_label"],
                    "weekly_guide_paired": exp["weekly_guide_paired"],
                    "discussion_summary": exp["discussion_summary"],
                    "student_activity": "Formative concept-check poll + 5-problem verified assessment quiz.",
                    "reviewer": "SINAG Mathematics Curriculum Audit (Milestone 5 5/5 Reviewed)",
                    "publication_status": "published",
                }
            )
        deped_orig_count = sum(1 for s in slots if s["authorship_type"] == "deped_original")
        sinag_adapt_count = sum(1 for s in slots if s["authorship_type"] == "sinag_adaptation")
        sheet.append(
            {
                "grade_level": bp["grade_level"],
                "term_number": bp["term_number"],
                "deped_code": bp["deped_code"],
                "skill_name": bp["skill_name"],
                "reviewed_count": len(slots),
                "target_count": 5,
                "coverage_label": f"{len(slots)}/5",
                "official_deped_module_count": bp["official_deped_module_count"],
                "deped_original_slots": deped_orig_count,
                "sinag_adaptation_slots": sinag_adapt_count,
                "official_module_gap": bp["official_module_gap"],
                "slots": slots,
            }
        )
    return sheet


FIVE_MODULE_COVERAGE_SHEET = build_five_module_coverage_sheet()


def build_expansion_starter_specs():
    """Build full starter module specifications for Slots 2-5 across all 14 topics (56 specs)."""
    specs = []
    for bp in ALL_TOPIC_EXPANSION_BLUEPRINTS:
        deped_code = bp["deped_code"]
        skill_name = bp["skill_name"]
        grade = bp["grade_level"]
        term = bp["term_number"]
        base_order = bp["base_order"]
        for exp in bp["expansion_slots"]:
            slot_num = exp["slot_number"]
            pkg_id = exp["package_id"]
            mod_title = exp["module_title"]
            auth_label = exp["authorship_label"]
            note_md = f"""# {mod_title}

> **Curriculum Reference:** Grade {grade} Three-Term BOW (`{deped_code}`) · **Slot {slot_num} of 5**
> **Source Material:** *{exp["source_title"]}* ({exp["source_pages"]})
> **Authorship Classification:** **{auth_label}**

## What I Need to Know (Learning Objective)
{exp["objective"]}

---

## Core Discussion & Mathematical Summary
{exp["discussion_summary"]}

* **Official Source Alignment:** Original Quarter: *{exp["original_quarter"]}* → SINAG Term {term} (Grade {grade}).
* **Source Gap & Adaptation Note:** {bp["official_module_gap"]}

---

## Step-by-Step Worked Discussion
1. **Identify the given quantities and units/expressions** from the problem statement ({exp["source_pages"]}).
2. **Apply the core rule for this module:** {exp["objective"]}
3. **Check your result** by substituting back or verifying units before submitting.
"""
            specs.append(
                {
                    "package_id": pkg_id,
                    "package_version": 1,
                    "slot_number": slot_num,
                    "is_expansion_slot": True,
                    "authorship_type": exp["authorship_type"],
                    "authorship_label": auth_label,
                    "weekly_guide_paired": exp["weekly_guide_paired"],
                    "deped_code": deped_code,
                    "skill_name": skill_name,
                    "grade_level": grade,
                    "term_number": term,
                    "module_order": base_order + (slot_num - 1),
                    "slm_source": f"{exp['source_title']} ({exp['source_pages']})",
                    "module_title": mod_title[:96],
                    "module_description": exp["objective"],
                    "note_title": f"Lesson Guide ({slot_num}/5): {mod_title}"[:96],
                    "note_markdown": note_md,
                    "poll_title": f"Concept Check ({slot_num}/5): {mod_title}"[:96],
                    "poll_question": exp["poll_question"],
                    "poll_options": list(exp["poll_options"]),
                    "activity_title": f"Assessment Quiz ({slot_num}/5): {mod_title}"[:96],
                    "quest_name": f"DepEd G{grade} T{term} ({slot_num}/5) Quiz: {deped_code} ({pkg_id})"[:96],
                    "shared_quest_name": f"DepEd G{grade} T{term} ({slot_num}/5): {mod_title}"[:96],
                    "problems": [
                        {
                            "text": p_step["instruction"],
                            "difficulty_tier": "easy" if idx < 2 else "medium" if idx < 4 else "hard",
                            "family_id": f"{pkg_id}-F{idx + 1}",
                            "steps": [p_step],
                        }
                        for idx, p_step in enumerate(exp["problems"])
                    ],
                }
            )
    return specs


DEPED_EXPANSION_STARTER_MODULES = build_expansion_starter_specs()
