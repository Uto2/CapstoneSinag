"""Official DepEd Three-Term Budget of Work (BOW) & Central Office SLM Starter Modules.

Provides 100% in-app student-facing learning modules (LessonModule + LessonItem:
Markdown reading lesson, formative check-in poll, and 5-question verified quiz)
for all 13 official DepEd Mathematics Grades 7-10 skills across Terms 1-3.

Sources:
- DepEd Official Three-Term Budget of Work (BOW) for Mathematics Grades 7-10 (Updated April 17, 2026)
- DepEd FINAL MATATAG Mathematics Curriculum Guide (Grades 1, 4, and 7; August 2023)
- DepEd Bureau of Learning Resources (DepEd-BLR) Central Office Self-Learning Modules (SLMs):
  * CO_Q3_Mathematics 7_Module 2 (Angles) & Module 3 (Parallel Lines Cut by a Transversal)
  * CO_Q1_MATHEMATICS 7_Module 6 (Operations on Rational Numbers)
  * CO_Q4_Mathematics 7_Module 2 (Data Gathering and Organizing)
  * CO_Q2_Math7_Module 9 (Solving Linear Equations and Inequalities in One Variable)
  * CO_Q1_Mathematics8_Module1B (Factoring Perfect Square Trinomials and General Trinomials)
  * CO_Q1_Mathematics8_M7 & M8 (Linear Equations in Two Variables & Slope of a Line)
  * CO_Q1_Mathematics8_M16 (Solving Systems of Linear Equations in Two Variables)
  * CO_Q3_Mathematics 9_Module 1 (Conditions that Make a Quadrilateral a Parallelogram)
  * DepEd Grade 9 Mathematics Quarter 1 Module 3 (Solving Quadratic Equations by Factoring)
  * CO_Q4_Mathematics 9_Module 1 (Trigonometric Functions: SOH-CAH-TOA)
  * CO_Q4_Mathematics 10_Module 33 (Measures of Position of Ungrouped Data)
  * DepEd Mathematics Module 6 (Nature of Roots) & CO_Q2_Mathematics9_Module 9 (Radical Equations)
  * CO_Q3_Mathematics 10_Module 30 & Module 31 (Mutually Exclusive, Independent & Dependent Events)
"""
import re
from django.db import transaction
from api.grading import normalize_answer, validated_pattern
from sinag_core.models import (
    Class,
    Hint,
    Interaction,
    LessonItem,
    LessonItemProgress,
    LessonModule,
    ModuleCompletion,
    Problem,
    QuestAssignment,
    QuestAttempt,
    QuestLine,
    ScaffoldedStep,
    Skill,
)


def _mc_step(instruction, options, correct_option, hints, xp_reward=10):
    """Build a verified multiple-choice ScaffoldedStep spec using literal escaped grading."""
    normalized_options = [normalize_answer(opt) for opt in options]
    normalized_correct = normalize_answer(correct_option)
    if normalized_correct not in normalized_options:
        raise ValueError(f"Correct option {normalized_correct!r} not in {normalized_options!r}")
    return {
        "instruction": instruction,
        "step_type": "multiple_choice",
        "options": normalized_options,
        "expected_regex": re.escape(normalized_correct),
        "expected_display": normalized_correct,
        "xp_reward": xp_reward,
        "hints": list(hints),
    }


def _text_step(instruction, exact_answer, hints, xp_reward=15):
    """Build a verified numeric/fraction text-input ScaffoldedStep spec."""
    normalized = normalize_answer(exact_answer)
    return {
        "instruction": instruction,
        "step_type": "text_input",
        "options": None,
        "expected_regex": re.escape(normalized),
        "expected_display": normalized,
        "xp_reward": xp_reward,
        "hints": list(hints),
    }


DEPED_STARTER_MODULES = [
    # =========================================================================
    # GRADE 7 (4 Official DepEd 3-Term BOW Modules: Term 1 x2, Term 2 x1, Term 3 x1)
    # =========================================================================
    {
        "deped_code": "MAT7-T1-MG-W2",
        "skill_name": "Angles & Parallel Lines",
        "grade_level": 7,
        "term_number": 1,
        "module_order": 10,
        "slm_source": "CO_Q3_Mathematics 7_Module 2 (Angles) & Module 3 (Parallel Lines Cut by a Transversal)",
        "module_title": "Term 1 Module 1: Angles & Parallel Lines Cut by a Transversal",
        "module_description": (
            "Classify angle pairs (complementary, supplementary, linear pairs, and vertical angles) "
            "and determine unknown angle measures when two parallel lines are cut by a transversal."
        ),
        "note_title": "DepEd Lesson Guide: Angles and Parallel Lines Cut by a Transversal",
        "note_markdown": """# Angles and Parallel Lines Cut by a Transversal

> **Official DepEd Reference:** Grade 7 Three-Term BOW (`MAT7-T1-MG-W2`) — Adapted from *DepEd Central Office SLM Quarter 3 Module 2 (Angles)* and *Module 3 (Parallel Lines Cut by a Transversal)*.

## What I Need to Know
By the end of this lesson, you will be able to:
1. Classify angles according to their measures (**acute**, **right**, **obtuse**) and angle-pair relationships (**complementary**, **supplementary**, **linear pair**, and **vertical angles**).
2. Identify the eight angles formed when two parallel lines are cut by a **transversal**.
3. Compute unknown angle measures using congruence and supplementary relationships.

---

## Core Concepts & Angle Relationships

### 1. Fundamental Angle Pairs
* **Complementary Angles:** Two angles whose measures have a sum of $90^\\circ$. Example: $35^\\circ$ and $55^\\circ$ are complementary because $35^\\circ + 55^\\circ = 90^\\circ$.
* **Supplementary Angles:** Two angles whose measures have a sum of $180^\\circ$. Example: $72^\\circ$ and $108^\\circ$ are supplementary because $72^\\circ + 108^\\circ = 180^\\circ$.
* **Linear Pair:** Two adjacent angles whose non-common sides form opposite rays (a straight line). Every linear pair is **supplementary** ($180^\\circ$).
* **Vertical Angles:** Opposite angles formed by two intersecting lines. Vertical angles are always **congruent** (equal in measure).

### 2. Parallel Lines Cut by a Transversal
A **transversal** is a line that intersects two or more coplanar lines at different points. When two **parallel lines** ($m \\parallel n$) are cut by a transversal, every angle pair obeys a strict rule:

| Angle Pair Type | Position Relative to Parallel Lines & Transversal | Relationship ($m \\parallel n$) |
| :--- | :--- | :--- |
| **Corresponding Angles** | Same side of transversal, matching positions (e.g., top-left & top-left) | **Congruent** (equal) |
| **Alternate Interior Angles** | Between parallel lines, opposite sides of transversal | **Congruent** (equal) |
| **Alternate Exterior Angles** | Outside parallel lines, opposite sides of transversal | **Congruent** (equal) |
| **Same-Side Interior Angles** | Between parallel lines, same side of transversal | **Supplementary** (sum $= 180^\\circ$) |
| **Same-Side Exterior Angles** | Outside parallel lines, same side of transversal | **Supplementary** (sum $= 180^\\circ$) |

---

## Step-by-Step Worked Examples (From DepEd Module 3)

### Worked Example 1: Finding All Angles from One Given Measure
Suppose parallel lines $y \\parallel z$ are cut by transversal $x$. At the upper intersection, $\\angle a = 108^\\circ$ and $\\angle b$ is adjacent to $\\angle a$ along line $y$. At the lower intersection, $\\angle e$ is in the matching top-left corresponding position to $\\angle a$.
* **Step 1 (Linear Pair):** $\\angle a$ and $\\angle b$ form a linear pair, so $m\\angle b = 180^\\circ - 108^\\circ = 72^\\circ$.
* **Step 2 (Vertical Angles):** $\\angle c$ is vertical to $\\angle a$, so $m\\angle c = 108^\\circ$.
* **Step 3 (Corresponding Angles):** $\\angle e$ corresponds to $\\angle a$, so $m\\angle e = 108^\\circ$, and $\\angle f$ corresponds to $\\angle b$, so $m\\angle f = 72^\\circ$.

### Worked Example 2: Solving for an Algebraic Variable $x$
Parallel lines $m \\parallel n$ are cut by transversal $q$. Suppose $\\angle 3 = (2x + 5)^\\circ$ and $\\angle 8 = 75^\\circ$ are alternate interior angles (or vertical/corresponding congruent pair where $m\\angle 3 = m\\angle 8$):
1. Set their measures equal: $2x + 5 = 75$
2. Subtract $5$ from both sides: $2x = 70$
3. Divide both sides by $2$: $x = 35$

---

## Key Takeaways
* Whenever two parallel lines are cut by a transversal, **every acute angle is congruent to every other acute angle**, **every obtuse angle is congruent to every other obtuse angle**, and **any acute angle plus any obtuse angle equals $180^\\circ$**!
""",
        "poll_title": "Quick Concept Check: Parallel Lines & Angle Pairs",
        "poll_question": "When two parallel lines are cut by a transversal, which angle pair adds up to 180 degrees (supplementary) instead of always being equal?",
        "poll_options": [
            "Same-side interior angles",
            "Corresponding angles",
            "Alternate interior angles",
            "Vertical angles",
        ],
        "activity_title": "DepEd SLM Assessment Quiz: Angles & Parallel Lines",
        "quest_name": "DepEd G7 T1 Quiz: Angles & Parallel Lines",
        "shared_quest_name": "DepEd G7 T1: Angles & Parallel Lines",
        "problems": [
            {
                "text": "DepEd SLM Q3 Module 3: What do you call a line that intersects two or more coplanar lines at different points?",
                "steps": [
                    _mc_step(
                        "Choose the correct geometric term.",
                        ["Perpendicular Line", "Parallel Line", "Skew Line", "Transversal"],
                        "Transversal",
                        [
                            "Parallel lines never intersect, while perpendicular lines meet at one 90-degree point.",
                            "A line that crosses ('traverses') two or more coplanar lines at distinct points is a transversal.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q3 Module 3: When two parallel lines are cut by a transversal, same-side interior angles are always ______.",
                "steps": [
                    _mc_step(
                        "Select the relationship between same-side interior angles.",
                        ["Supplementary", "Complementary", "Congruent", "Unequal"],
                        "Supplementary",
                        [
                            "Alternate interior angles are congruent, whereas interior angles on the SAME side of the transversal add up to a straight angle.",
                            "Two angles whose measures add up to 180 degrees are supplementary.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q3 Module 2: If angle MAT measures 35 degrees and angle HAE measures 55 degrees, which term accurately describes these two angles?",
                "steps": [
                    _mc_step(
                        "Add the two angle measures (35 + 55) and classify the pair.",
                        ["Complementary angles", "Vertical angles", "Supplementary angles", "Obtuse angles"],
                        "Complementary angles",
                        [
                            "Compute the sum of the two given measures: 35 degrees + 55 degrees = 90 degrees.",
                            "Any pair of angles whose sum is 90 degrees is called complementary angles.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q3 Module 3: Parallel lines m and n are cut by transversal q. Angle 6 and Angle 4 are alternate exterior angles. If angle 6 measures 105 degrees, what is the measure of angle 4?",
                "steps": [
                    _mc_step(
                        "Use the Alternate Exterior Angles Theorem to find m(angle 4).",
                        ["65°", "75°", "100°", "105°"],
                        "105°",
                        [
                            "When parallel lines are cut by a transversal, alternate exterior angles are congruent.",
                            "Since angle 6 measures 105 degrees, angle 4 must have the exact same measure.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q3 Module 3 Worked Activity: Parallel lines y and z are cut by transversal x. Angle a measures 108 degrees. Angle b forms a linear pair with angle a, and angle e is the corresponding angle to angle a.",
                "steps": [
                    _text_step(
                        "Step 1: Since angle a and angle b form a linear pair (sum = 180 degrees), find the measure of angle b in degrees (enter number only).",
                        "72",
                        [
                            "Angles in a linear pair are supplementary, meaning m(angle a) + m(angle b) = 180.",
                            "Subtract 108 from 180 to get m(angle b).",
                        ],
                    ),
                    _text_step(
                        "Step 2: Since angle e and angle a (108 degrees) are corresponding angles on parallel lines, find the measure of angle e in degrees (enter number only).",
                        "108",
                        [
                            "Corresponding angles formed by parallel lines and a transversal are congruent.",
                            "Therefore m(angle e) equals m(angle a), which is 108.",
                        ],
                    ),
                ],
            },
        ],
    },
    {
        "deped_code": "MAT7-T1-NA-W7",
        "skill_name": "Fractions",
        "grade_level": 7,
        "term_number": 1,
        "module_order": 20,
        "slm_source": "CO_Q1_MATHEMATICS 7_Module 6 (Operations on Rational Numbers)",
        "module_title": "Term 1 Module 2: Operations on Fractions & Rational Numbers",
        "module_description": (
            "Perform addition, subtraction, multiplication, and division of similar/dissimilar fractions "
            "and mixed rational numbers in real-world problem solving."
        ),
        "note_title": "DepEd Lesson Guide: Operations on Fractions and Rational Numbers",
        "note_markdown": """# Operations on Fractions and Rational Numbers

> **Official DepEd Reference:** Grade 7 Three-Term BOW (`MAT7-T1-NA-W7`) — Adapted from *DepEd Central Office SLM Quarter 1 Module 6: Operations on Rational Numbers*.

## What I Need to Know
By the end of this lesson, you will be able to:
1. Add and subtract **similar** (same denominator) and **dissimilar** (different denominator) fractions using the Least Common Denominator (**LCD**).
2. Multiply and divide fractions and mixed numbers accurately, simplifying results to lowest terms.
3. Solve multi-step word problems involving rational numbers in fraction form.

---

## Core Rules for Fraction Operations

| Operation | Step-by-Step Rule | Formula / Pattern |
| :--- | :--- | :--- |
| **Similar Addition / Subtraction** | Add or subtract numerators; copy the common denominator. | $\\frac{a}{c} \\pm \\frac{b}{c} = \\frac{a \\pm b}{c}$ |
| **Dissimilar Addition / Subtraction** | Find the **LCD**, rewrite as equivalent fractions, then add/subtract numerators. | $\\frac{a}{b} + \\frac{c}{d} = \\frac{ad + bc}{bd}$ |
| **Multiplication** | Multiply numerator by numerator and denominator by denominator; simplify. | $\\frac{a}{b} \\times \\frac{c}{d} = \\frac{ac}{bd}$ |
| **Division** | Multiply the dividend by the **reciprocal** of the divisor. | $\\frac{a}{b} \\div \\frac{c}{d} = \\frac{a}{b} \\times \\frac{d}{c}$ |

> **Mixed Numbers Tip:** Before multiplying or dividing mixed numbers (such as $2\\frac{1}{2}$), convert each mixed number to an **improper fraction** first: $2\\frac{1}{2} = \\frac{(2 \\times 2) + 1}{2} = \\frac{5}{2}$.

---

## Step-by-Step Worked Examples (From DepEd Module 6)

### Worked Example 1: Adding & Subtracting Dissimilar Fractions
Find the sum $\\frac{1}{3} + \\frac{1}{4}$ and the difference $\\frac{5}{3} - \\frac{1}{2}$:
* **For $\\frac{1}{3} + \\frac{1}{4}$:** The LCD of $3$ and $4$ is $12$.
  $$\\frac{1}{3} + \\frac{1}{4} = \\frac{4}{12} + \\frac{3}{12} = \\frac{7}{12}$$
* **For $\\frac{5}{3} - \\frac{1}{2}$:** The LCD of $3$ and $2$ is $6$.
  $$\\frac{5}{3} - \\frac{1}{2} = \\frac{10}{6} - \\frac{3}{6} = \\frac{7}{6} \\text{ (or } 1\\frac{1}{6}\\text{)}$$

### Worked Example 2: Dividing Fractions & Real-Life Dosage Problem
1. **Compute $\\frac{7}{4} \\div \\frac{7}{8}$:**
   Multiply $\\frac{7}{4}$ by the reciprocal of $\\frac{7}{8}$, which is $\\frac{8}{7}$:
   $$\\frac{7}{4} \\times \\frac{8}{7} = \\frac{56}{28} = 2$$
2. **Word Problem:** Janna takes $2\\frac{1}{2}\\text{ mL}$ of medicine $3$ times a day. How many days will a $60\\text{ mL}$ bottle last?
   * Convert $2\\frac{1}{2} = \\frac{5}{2}\\text{ mL}$ per dose.
   * Daily consumption $= 3 \\times \\frac{5}{2} = \\frac{15}{2}\\text{ mL}$ per day.
   * Number of days $= 60 \\div \\frac{15}{2} = 60 \\times \\frac{2}{15} = \\frac{120}{15} = 8\\text{ days}$.

---

## Key Takeaways
* Never add denominators when adding fractions! Always convert dissimilar fractions to the **LCD** first.
* For fraction division, remember **Keep – Change – Flip**: keep the first fraction, change $\\div$ to $\\times$, and flip the second fraction to its reciprocal.
""",
        "poll_title": "Quick Concept Check: Dividing Fractions",
        "poll_question": "When dividing 7/4 by 7/8, what is the correct first step?",
        "poll_options": [
            "Keep 7/4, change division to multiplication, and flip 7/8 to 8/7",
            "Divide 7 by 7 and add 4 + 8 in the denominator",
            "Find the LCD of 4 and 8 before multiplying numerators",
            "Flip both fractions to 4/7 and 8/7 and add them",
        ],
        "activity_title": "DepEd SLM Assessment Quiz: Operations on Fractions",
        "quest_name": "DepEd G7 T1 Quiz: Operations on Fractions",
        "shared_quest_name": "DepEd G7 T1: Operations on Fractions",
        "problems": [
            {
                "text": "DepEd SLM Q1 Module 6 Assessment #1: What is the sum of 1/3 and 1/4?",
                "steps": [
                    _mc_step(
                        "Find the LCD of 3 and 4, rewrite both fractions, and add.",
                        ["2/3", "2/4", "7/12", "2/12"],
                        "7/12",
                        [
                            "The Least Common Denominator (LCD) of 3 and 4 is 12.",
                            "Rewrite 1/3 = 4/12 and 1/4 = 3/12, then add the numerators: (4 + 3)/12 = 7/12.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 6 Assessment #4: What is the difference between 5/3 and 1/2?",
                "steps": [
                    _mc_step(
                        "Subtract 1/2 from 5/3 using their LCD.",
                        ["7/6", "1/2", "4/6", "1/3"],
                        "7/6",
                        [
                            "The LCD of 3 and 2 is 6. Convert 5/3 = 10/6 and 1/2 = 3/6.",
                            "Subtract the numerators: 10/6 - 3/6 = 7/6.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 6 Assessment #11: What is the product of 2/3 and 2/7?",
                "steps": [
                    _mc_step(
                        "Multiply numerator by numerator and denominator by denominator.",
                        ["4/3", "2/21", "4/9", "4/21"],
                        "4/21",
                        [
                            "To multiply two fractions, multiply the numerators (2 * 2) and multiply the denominators (3 * 7).",
                            "2 * 2 = 4 and 3 * 7 = 21, giving 4/21.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 6 Assessment #12: What is the quotient when 7/4 is divided by 7/8?",
                "steps": [
                    _mc_step(
                        "Multiply 7/4 by the reciprocal of 7/8 and simplify.",
                        ["2", "7/3", "7/12", "12"],
                        "2",
                        [
                            "The reciprocal of 7/8 is 8/7, so compute (7/4) * (8/7).",
                            "Cancel 7 in the numerator and denominator to get 8/4 = 2.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 6 Assessment #13: Janna takes 2 1/2 mL (which is 5/2 mL) of medicine 3 times a day from a 60 mL bottle.",
                "steps": [
                    _text_step(
                        "Step 1: Multiply 3 by 5/2 to find how many mL of medicine Janna takes in 1 full day (enter as a fraction like 15/2 or decimal 7.5).",
                        "15/2",
                        [
                            "Each dose is 5/2 mL and she takes 3 doses per day: 3 * (5/2).",
                            "3 * 5 = 15 over 2 gives 15/2 (or 7.5).",
                        ],
                    ),
                    _text_step(
                        "Step 2: Divide the 60 mL bottle by the daily total (15/2 mL) to find how many days the medicine will last.",
                        "8",
                        [
                            "Compute 60 divided by 15/2 by multiplying 60 by the reciprocal 2/15.",
                            "(60 * 2) / 15 = 120 / 15 = 8 days.",
                        ],
                    ),
                ],
            },
        ],
    },
    {
        "deped_code": "MAT7-T2-DP-W7",
        "skill_name": "Data Collection and Frequency Distribution Tables",
        "grade_level": 7,
        "term_number": 2,
        "module_order": 30,
        "slm_source": "CO_Q4_Mathematics 7_Module 2 (Data Gathering and Organizing)",
        "module_title": "Term 2 Module 1: Data Gathering & Frequency Distribution Tables",
        "module_description": (
            "Distinguish methods of collecting statistical data (interview, questionnaire, observation, experiment) "
            "and organize raw data into frequency distribution tables."
        ),
        "note_title": "DepEd Lesson Guide: Data Gathering and Frequency Distribution Tables",
        "note_markdown": """# Data Gathering and Frequency Distribution Tables

> **Official DepEd Reference:** Grade 7 Three-Term BOW (`MAT7-T2-DP-W7`) — Adapted from *DepEd Central Office SLM Quarter 4 Module 2: Data Gathering and Organizing*.

## What I Need to Know
By the end of this lesson, you will be able to:
1. Identify appropriate **data collection methods** (*Interview*, *Questionnaire*, *Observation*, *Experiment*, and *Registration/Records*).
2. Distinguish between **ungrouped** and **grouped** statistical data.
3. Organize raw numerical data into a **Frequency Distribution Table** and compute the **range** and **total frequency**.

---

## Core Concepts

### 1. Methods of Collecting Data
* **Interview Method:** Direct face-to-face or spoken conversation between the interviewer and respondent (e.g., asking moviegoers outside a theater what they thought of a film).
* **Questionnaire Method:** Printed or digital list of written survey questions answered by respondents.
* **Observation Method:** Watching and recording behavior or events as they naturally occur without intervening (e.g., observing whether students sit in the front row upon entering class).
* **Experiment Method:** Controlling or applying a treatment to subjects to measure its effect (e.g., giving classmates cookies from Recipe A vs. Recipe B to test which group asks for a second cookie).

### 2. Organizing Data into a Frequency Distribution Table
A **frequency table** lists distinct data values (or class intervals) alongside their **frequency ($f$)** — the number of times each value occurs.
* **Total Frequency ($N$):** The sum of all frequencies ($\\sum f$), which must equal the total number of observations.
* **Range:** The difference between the highest value and the lowest value in the dataset:
  $$\\text{Range} = \\text{Highest Value} - \\text{Lowest Value}$$

---

## Step-by-Step Worked Example (From DepEd Module 2)

Twenty Grade 7 students obtained the following scores on a $25$-point Mathematics test:
$$21, 23, 19, 17, 12, 15, 15, 17, 17, 19, 23, 23, 21, 23, 25, 25, 21, 19, 19, 19$$

Let us organize these **ungrouped** scores into a frequency table from lowest to highest:

| Test Score ($x$) | Tally Count | Frequency ($f$) |
| :---: | :---: | :---: |
| $12$ | I | $1$ |
| $15$ | II | $2$ |
| $17$ | III | $3$ |
| $19$ | IIIII | $5$ |
| $21$ | III | $3$ |
| $23$ | IIII | $4$ |
| $25$ | II | $2$ |
| **Total** | | **$N = 20$** |

From this organized table, we can immediately answer key questions:
* **Lowest score:** $12$ (obtained by $1$ student).
* **Highest score:** $25$ (obtained by $2$ students).
* **Most frequent score:** $19$ (frequency $= 5$).
* **Range:** $25 - 12 = 13$.

---

## Key Takeaways
* Always verify that the sum of frequencies $\\sum f$ equals the total number of raw observations $N$ so no value is missed or double-counted!
""",
        "poll_title": "Quick Concept Check: Data Collection Methods",
        "poll_question": "Steven quietly watched classmates enter the room and recorded whether each student sat in the front row or back row. Which data collection method did he use?",
        "poll_options": [
            "Observation Method",
            "Experiment Method",
            "Interview Method",
            "Questionnaire Method",
        ],
        "activity_title": "DepEd SLM Assessment Quiz: Data Gathering & Frequency Tables",
        "quest_name": "DepEd G7 T2 Quiz: Data Gathering & Frequency Tables",
        "shared_quest_name": "DepEd G7 T2: Frequency Distribution Tables",
        "problems": [
            {
                "text": "DepEd SLM Q4 Module 2 Assessment #1: What do we call a table that lists numerical data (or intervals) together with the number of occurrences of each data value?",
                "steps": [
                    _mc_step(
                        "Choose the correct statistical term.",
                        ["Average", "Class width", "Raw data", "Frequency table"],
                        "Frequency table",
                        [
                            "The count of how often each value occurs is called its frequency.",
                            "A table displaying values or intervals alongside their frequencies is a frequency table.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q4 Module 2 Assessment #2: Nick stood outside a movie theater and asked many patrons directly if the movie they saw was good. Which data collection method was used?",
                "steps": [
                    _mc_step(
                        "Identify the data collection method.",
                        ["Experiment Method", "Interview Method", "Observation Method", "Questionnaire Method"],
                        "Interview Method",
                        [
                            "Nick spoke directly with patrons and asked them questions in person.",
                            "Asking respondents questions verbally in person is the Interview Method.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q4 Module 2 Assessment #3: Shiena gave each member of her class a random cookie—some from Recipe A and some from Recipe B—and recorded who asked for a second cookie. Which method of data collection did she apply?",
                "steps": [
                    _mc_step(
                        "Select the method where a researcher applies treatments (Recipe A vs. Recipe B) to compare outcomes.",
                        ["Experiment Method", "Interview Method", "Observation Method", "Questionnaire Method"],
                        "Experiment Method",
                        [
                            "Shiena actively assigned two treatments (Recipe A and Recipe B) to test their effect.",
                            "Applying a controlled treatment to measure responses is the Experiment Method.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q4 Module 2 Assessment #8: Marks obtained by 20 students in a 25-point Math test are: 21, 23, 19, 17, 12, 15, 15, 17, 17, 19, 23, 23, 21, 23, 25, 25, 21, 19, 19, 19. How many students got a mark of 25?",
                "steps": [
                    _mc_step(
                        "Count the frequency of the score 25 in the list.",
                        ["2", "3", "4", "5"],
                        "2",
                        [
                            "Scan the 20 scores carefully and count how many times 25 appears.",
                            "The value 25 appears twice in the list, so its frequency is 2.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q4 Module 2 Assessment #13-#15: On a Grade 7 Math examination taken by 35 learners, the lowest score recorded is 20 and the highest score recorded is 45.",
                "steps": [
                    _text_step(
                        "Step 1: Compute the range of the examination scores (Highest value minus Lowest value).",
                        "25",
                        [
                            "Range = Highest score - Lowest score.",
                            "Subtract 20 from 45: 45 - 20 = 25.",
                        ],
                    ),
                    _text_step(
                        "Step 2: In the 20-student quiz dataset (21, 23, 19, 17, 12, 15, 15, 17, 17, 19, 23, 23, 21, 23, 25, 25, 21, 19, 19, 19), what is the frequency of the score 19?",
                        "5",
                        [
                            "Count every occurrence of 19 in the 20 scores: positions 3, 10, 18, 19, and 20.",
                            "The score 19 appears 5 times.",
                        ],
                    ),
                ],
            },
        ],
    },
    {
        "deped_code": "MAT7-T3-NA-W3",
        "skill_name": "Isolating Variables",
        "grade_level": 7,
        "term_number": 3,
        "module_order": 40,
        "slm_source": "CO_Q2_Math7_Module 9 (Solving Linear Equations and Inequalities in One Variable)",
        "module_title": "Term 3 Module 1: Solving Linear Equations in One Variable",
        "module_description": (
            "Isolate variables using the Properties of Equality (Addition and Multiplication Properties) "
            "and solve real-life word problems modeled by linear equations in one variable."
        ),
        "note_title": "DepEd Lesson Guide: Isolating Variables & Solving Linear Equations",
        "note_markdown": """# Isolating Variables and Solving Linear Equations in One Variable

> **Official DepEd Reference:** Grade 7 Three-Term BOW (`MAT7-T3-NA-W3`) — Adapted from *DepEd Central Office SLM Quarter 2 Module 9: Solving Linear Equations and Inequalities in One Variable*.

## What I Need to Know
By the end of this lesson, you will be able to:
1. Apply the **Addition Property of Equality (APE)** and **Multiplication Property of Equality (MPE)** to isolate an unknown variable $x$.
2. Verify solutions by substituting the value back into the original equation.
3. Translate and solve real-life word problems (weights, consecutive integers, perimeters, and ages) using linear equations in one variable.

---

## Properties of Equality Used to Isolate a Variable

To solve a linear equation of the form $ax + b = c$ (where $a \\neq 0$), perform **inverse operations** equally on both sides of the equation:

| Property | Statement | How We Use It |
| :--- | :--- | :--- |
| **Addition Property of Equality (APE)** | If $a = b$, then $a + c = b + c$ (and $a - c = b - c$). | Undo $+b$ by subtracting $b$ from both sides; undo $-b$ by adding $b$ to both sides. |
| **Multiplication Property of Equality (MPE)** | If $a = b$ and $c \\neq 0$, then $ac = bc$ and $\\frac{a}{c} = \\frac{b}{c}$. | Undo multiplication $ax$ by dividing both sides by $a$. |

---

## Step-by-Step Worked Examples (From DepEd Module 9)

### Worked Example 1: Solving $4x - 8 = 12$
1. **Isolate the variable term ($4x$):** Add $8$ to both sides (APE):
   $$4x - 8 + 8 = 12 + 8 \\implies 4x = 20$$
2. **Isolate $x$:** Divide both sides by $4$ (MPE):
   $$\\frac{4x}{4} = \\frac{20}{4} \\implies x = 5$$
3. **Check:** $4(5) - 8 = 20 - 8 = 12$ (True!).

### Worked Example 2: Word Problem — Weights of Sisters
*Ana weighs $3\\text{ kg}$ more than her sister Nina, and their total weight is $105\\text{ kg}$. What is Nina's weight?*
1. **Define the variable:** Let $n$ be Nina's weight in kg. Then Ana's weight is $n + 3$.
2. **Write the equation:** $n + (n + 3) = 105 \\implies 2n + 3 = 105$.
3. **Solve for $n$:**
   * Subtract $3$ from both sides: $2n = 102$
   * Divide by $2$: $n = 51\\text{ kg}$.
   * Check: Nina $= 51\\text{ kg}$, Ana $= 54\\text{ kg}$, total $= 51 + 54 = 105\\text{ kg}$.

### Worked Example 3: Consecutive Integer Perimeter
*The side lengths of a triangle are three consecutive integers whose perimeter is $108\\text{ cm}$. Find the longest side.*
* Let the sides be $x$, $x + 1$, and $x + 2$.
* Equation: $x + (x + 1) + (x + 2) = 108 \\implies 3x + 3 = 108 \\implies 3x = 105 \\implies x = 35$.
* The three sides are $35\\text{ cm}$, $36\\text{ cm}$, and **$37\\text{ cm}$** (longest side).

---

## Key Takeaways
* Think of an equation as a balanced scale: whatever operation you perform on the left side, you **must** perform on the right side.
* Always **undo addition/subtraction first**, then **undo multiplication/division**, and substitute your answer back to verify!
""",
        "poll_title": "Quick Concept Check: First Step in Isolating x",
        "poll_question": "To isolate the variable x in the equation 6x - 4 = 20, what is the cleanest first step?",
        "poll_options": [
            "Add 4 to both sides to get 6x = 24",
            "Subtract 4 from both sides to get 6x = 16",
            "Divide 6x by 6 and leave -4 unchanged",
            "Subtract 6 from 20 to get x - 4 = 14",
        ],
        "activity_title": "DepEd SLM Assessment Quiz: Solving Linear Equations",
        "quest_name": "DepEd G7 T3 Quiz: Solving Linear Equations",
        "shared_quest_name": "DepEd G7 T3: Solving Linear Equations",
        "problems": [
            {
                "text": "DepEd SLM Q2 Module 9 Assessment #1: What is the value of x that makes the equation 4x - 8 = 12 true?",
                "steps": [
                    _mc_step(
                        "Isolate x using the Addition and Multiplication Properties of Equality.",
                        ["3", "5", "7", "9"],
                        "5",
                        [
                            "Add 8 to both sides of 4x - 8 = 12 to get 4x = 20.",
                            "Divide both sides of 4x = 20 by 4 to get x = 5.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q2 Module 9 Assessment #3: Which of the following values satisfies the equation 12x - 14 = 10?",
                "steps": [
                    _mc_step(
                        "Solve 12x - 14 = 10 for x.",
                        ["-3", "-2", "2", "3"],
                        "2",
                        [
                            "Add 14 to both sides: 12x = 10 + 14 = 24.",
                            "Divide both sides by 12: x = 24 / 12 = 2.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q2 Module 9 Assessment #11: Ana weighs 3 kg more than her sister Nina, and their combined weight is 105 kg. What is the weight of Nina?",
                "steps": [
                    _mc_step(
                        "Set up n + (n + 3) = 105 and solve for Nina's weight n.",
                        ["50 kg", "51 kg", "53 kg", "54 kg"],
                        "51 kg",
                        [
                            "Combine like terms in n + (n + 3) = 105 to get 2n + 3 = 105.",
                            "Subtract 3 to get 2n = 102, then divide by 2: n = 51 kg.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q2 Module 9 Assessment #12: The side lengths of a triangle are consecutive integers. If the perimeter of the triangle is 108 cm, what is the length of the longest side?",
                "steps": [
                    _mc_step(
                        "Solve x + (x + 1) + (x + 2) = 108 and find the longest side x + 2.",
                        ["35 cm", "36 cm", "37 cm", "38 cm"],
                        "37 cm",
                        [
                            "3x + 3 = 108 gives 3x = 105, so the shortest side is x = 35 cm.",
                            "The longest side is x + 2 = 35 + 2 = 37 cm.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q2 Module 9 Worked Practice: Isolate x step by step in the linear equation 6x - 4 = 20.",
                "steps": [
                    _text_step(
                        "Step 1: Add 4 to both sides of 6x - 4 = 20. What number is now on the right-hand side (equal to 6x)?",
                        "24",
                        [
                            "Applying the Addition Property of Equality gives 6x = 20 + 4.",
                            "20 + 4 = 24.",
                        ],
                    ),
                    _text_step(
                        "Step 2: Divide both sides of 6x = 24 by 6 to find the value of x.",
                        "4",
                        [
                            "Divide 24 by the coefficient 6.",
                            "24 / 6 = 4.",
                        ],
                    ),
                ],
            },
        ],
    },
    # =========================================================================
    # GRADE 8 (3 Official DepEd 3-Term BOW Modules: Term 1, Term 2, Term 3)
    # =========================================================================
    {
        "deped_code": "MAT8-T1-NA-W3",
        "skill_name": "Factoring Quadratics",
        "grade_level": 8,
        "term_number": 1,
        "module_order": 10,
        "slm_source": "CO_Q1_Mathematics8_Module1B (Factoring Perfect Square Trinomials and General Trinomials)",
        "module_title": "Term 1 Module 1: Factoring Perfect Square & General Quadratic Trinomials",
        "module_description": (
            "Recognize and factor perfect square trinomials and general quadratic trinomials "
            "ax^2 + bx + c (both a = 1 and a != 1), including geometric area applications."
        ),
        "note_title": "DepEd Lesson Guide: Factoring Perfect Square & General Trinomials",
        "note_markdown": """# Factoring Perfect Square Trinomials and General Trinomials

> **Official DepEd Reference:** Grade 8 Three-Term BOW (`MAT8-T1-NA-W3`) — Adapted from *DepEd Central Office SLM Quarter 1 Module 1B: Factoring Perfect Square Trinomials and General Trinomials*.

## What I Need to Know
By the end of this lesson, you will be able to:
1. Determine whether a trinomial is a **Perfect Square Trinomial (PST)** and write it as the square of a binomial.
2. Factor general quadratic trinomials of the form $x^2 + bx + c$ ($a = 1$) and $ax^2 + bx + c$ ($a \\neq 1$).
3. Solve geometric area problems by factoring quadratic expressions.

---

## Core Factoring Patterns

### 1. Perfect Square Trinomials (PST)
A trinomial is a **perfect square trinomial** if its first and last terms are positive perfect squares and its middle term is twice the product of their square roots:
* $a^2 + 2ab + b^2 = (a + b)^2$
* $a^2 - 2ab + b^2 = (a - b)^2$

**Examples:**
* $x^2 + 6x + 9 = (x + 3)^2$ because $\\sqrt{x^2} = x$, $\\sqrt{9} = 3$, and $2(x)(3) = 6x$.
* $x^2 - 6xy + 9y^2 = (x - 3y)^2$.

### 2. General Trinomials ($x^2 + bx + c$, where $a = 1$)
Find two integers $p$ and $q$ whose **product is $c$** ($pq = c$) and whose **sum is $b$** ($p + q = b$):
$$x^2 + bx + c = (x + p)(x + q)$$
* **Example (DepEd Assessment #12):** Factor $x^2 - 4x - 96$.
  We need two numbers that multiply to $-96$ and add to $-4$: $+8$ and $-12$ ($8 \\times (-12) = -96$ and $8 + (-12) = -4$).
  $$x^2 - 4x - 96 = (x + 8)(x - 12)$$

### 3. General Trinomials ($ax^2 + bx + c$, where $a \\neq 1$) — AC / Grouping Method
1. Multiply $a \\cdot c$.
2. Find two factors of $ac$ whose sum equals $b$, rewrite $bx$ as two terms, and factor by **grouping**.

---

## Step-by-Step Worked Example (AC Grouping Method)

**Problem (DepEd Module 1B Assessment #15):** A rectangular garden has an area of $(6x^2 + x - 2)\\text{ m}^2$ and a length of $(3x + 2)\\text{ m}$. Find the binomial representing its width.
1. Compute $a \\cdot c = (6)(-2) = -12$.
2. Find two factors of $-12$ whose sum is $b = +1$: $+4$ and $-3$ ($4 + (-3) = 1$).
3. Split the middle term:
   $$6x^2 + 4x - 3x - 2$$
4. Factor by grouping:
   $$2x(3x + 2) - 1(3x + 2) = (3x + 2)(2x - 1)$$
5. Since $\\text{Area} = \\text{Length} \\times \\text{Width}$ and $\\text{Length} = 3x + 2$, the **Width** is **$2x - 1$**!

---

## Key Takeaways
* Always check for a **Greatest Common Monomial Factor (GCMF)** first before applying trinomial factoring rules.
* Expand your factors using **FOIL** (First, Outer, Inner, Last) to verify that they reproduce the original trinomial!
""",
        "poll_title": "Quick Concept Check: Recognizing a Perfect Square Trinomial",
        "poll_question": "Why is 4x^2 - 20x - 25 NOT a perfect square trinomial?",
        "poll_options": [
            "Its last term (-25) is negative, whereas the square of any real term must be positive (+25)",
            "Its first term 4x^2 is not a perfect square",
            "Its middle coefficient 20 is an even number",
            "A perfect square trinomial must have four terms",
        ],
        "activity_title": "DepEd SLM Assessment Quiz: Factoring Quadratic Trinomials",
        "quest_name": "DepEd G8 T1 Quiz: Factoring Quadratic Trinomials",
        "shared_quest_name": "DepEd G8 T1: Factoring Quadratic Trinomials",
        "problems": [
            {
                "text": "DepEd SLM Q1 Module 1B Assessment #4: Which of the following expressions is a perfect square trinomial?",
                "steps": [
                    _mc_step(
                        "Check that the first and last terms are positive perfect squares and the middle term is 2ab.",
                        ["x^2 + 6x + 9", "4x^2 - 20x - 25", "4x^2 + 20xy + 9y^2", "x^2 - 6x + 7"],
                        "x^2 + 6x + 9",
                        [
                            "In x^2 + 6x + 9, x^2 = (x)^2 and 9 = (3)^2 are both positive perfect squares.",
                            "Twice their product is 2(x)(3) = 6x, matching the middle term: (x + 3)^2.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 1B Assessment #7: Which of the following is equal to the perfect square trinomial x^2 - 6xy + 9y^2?",
                "steps": [
                    _mc_step(
                        "Use a^2 - 2ab + b^2 = (a - b)^2.",
                        ["(x - 3y)^2", "(x + 3y)^2", "(2x - 3y)^2", "(2x + 3y)^2"],
                        "(x - 3y)^2",
                        [
                            "The square root of x^2 is x, and the square root of 9y^2 is 3y.",
                            "Because the middle term -6xy is negative, the factored form is (x - 3y)^2.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 1B Assessment #12: What is the complete factored form of x^2 - 4x - 96?",
                "steps": [
                    _mc_step(
                        "Find two integers whose product is -96 and whose sum is -4.",
                        ["(x + 8)(x - 12)", "(x - 8)(x + 12)", "(x - 8)(x - 12)", "(x + 8)(x + 12)"],
                        "(x + 8)(x - 12)",
                        [
                            "List factor pairs of -96 with opposite signs: 8 and -12 multiply to -96.",
                            "Check the sum: 8 + (-12) = -4, so the factors are (x + 8)(x - 12).",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 1B Assessment #15: A rectangular garden has an area of (6x^2 + x - 2) square meters. If its length is represented by (3x + 2) meters, which binomial represents its width?",
                "steps": [
                    _mc_step(
                        "Factor 6x^2 + x - 2 as (3x + 2)(width).",
                        ["2x + 1", "x - 2", "2x - 1", "x + 2"],
                        "2x - 1",
                        [
                            "The first terms must multiply to 6x^2 (3x * 2x = 6x^2) and the constants to -2 (+2 * -1 = -2).",
                            "Check FOIL on (3x + 2)(2x - 1): 6x^2 - 3x + 4x - 2 = 6x^2 + x - 2. The width is 2x - 1.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 1B Activity 1 ('Missing You!'): Find the missing positive integer coefficients that complete each trinomial factorization.",
                "steps": [
                    _text_step(
                        "Step 1: In b^2 + 6b + 8 = (b + 2)(b + k), enter the positive integer k.",
                        "4",
                        [
                            "We need 2 * k = 8 and 2 + k = 6.",
                            "8 / 2 = 4, so k = 4.",
                        ],
                    ),
                    _text_step(
                        "Step 2: In 2x^2 - 3x - 9 = (m*x + 3)(x - 3), enter the leading integer coefficient m.",
                        "2",
                        [
                            "Compare the leading x^2 terms: (m*x)(x) = m*x^2 must equal 2x^2.",
                            "Also check the middle term with m = 2: (2x + 3)(x - 3) = 2x^2 - 6x + 3x - 9 = 2x^2 - 3x - 9. Thus m = 2.",
                        ],
                    ),
                ],
            },
        ],
    },
    {
        "deped_code": "MAT8-T2-NA-W8",
        "skill_name": "Linear Equations in One and Two Variables",
        "grade_level": 8,
        "term_number": 2,
        "module_order": 20,
        "slm_source": "CO_Q1_Mathematics8_M7 (Linear Equations in Two Variables) & M8 (Slope of a Line)",
        "module_title": "Term 2 Module 1: Linear Equations in Two Variables & Slope of a Line",
        "module_description": (
            "Write linear equations in standard form Ax + By = C and slope-intercept form y = mx + b, "
            "evaluate ordered-pair solutions, and compute the slope of a line."
        ),
        "note_title": "DepEd Lesson Guide: Linear Equations in Two Variables and Slope",
        "note_markdown": """# Linear Equations in Two Variables and the Slope of a Line

> **Official DepEd Reference:** Grade 8 Three-Term BOW (`MAT8-T2-NA-W8`) — Adapted from *DepEd Central Office SLM Quarter 1 Module 7 (Illustrating Linear Equations in Two Variables)* and *Module 8 (Illustrating the Slope of a Line)*.

## What I Need to Know
By the end of this lesson, you will be able to:
1. Identify and write linear equations in two variables in **Standard Form** ($Ax + By = C$) and **Slope-Intercept Form** ($y = mx + b$).
2. Find ordered pairs $(x, y)$ that satisfy a linear equation.
3. Compute and interpret the **slope ($m$)** of a line from two points or from an equation.

---

## Core Concepts & Formulas

### 1. Forms of a Linear Equation in Two Variables
A linear equation in two variables has degree $1$ (no variable exponents other than $1$, no product $xy$, no variable in a denominator or inside a radical).
* **Standard Form:** $Ax + By = C$, where $A$, $B$, and $C$ are real numbers and $A$ and $B$ are not both zero (conventionally written with $A \\ge 0$).
* **Slope-Intercept Form:** $y = mx + b$, where **$m$ is the slope** and **$b$ is the $y$-intercept** (the point $(0, b)$).

### 2. Computing the Slope ($m$)
The **slope** describes the steepness and direction of a line (the ratio of vertical change **rise** to horizontal change **run**):

| Given Information | Slope Formula |
| :--- | :--- |
| **Two Points** $(x_1, y_1)$ and $(x_2, y_2)$ with $x_1 \\neq x_2$ | $m = \\frac{\\text{rise}}{\\text{run}} = \\frac{y_2 - y_1}{x_2 - x_1}$ |
| **Standard Form** $Ax + By = C$ ($B \\neq 0$) | $m = -\\frac{A}{B}$ |
| **Slope-Intercept Form** $y = mx + b$ | $m = \\text{coefficient of } x$ |

* **Four Types of Slope:**
  1. **Positive ($m > 0$):** Line rises from left to right.
  2. **Negative ($m < 0$):** Line falls from left to right.
  3. **Zero ($m = 0$):** Horizontal line ($y = c$).
  4. **Undefined:** Vertical line ($x = c$, where $x_2 - x_1 = 0$).

---

## Step-by-Step Worked Examples (From DepEd Modules 7 & 8)

### Worked Example 1: Finding an Ordered Pair Solution
In $2x + 3y = 7$, find $x$ when $y = 1$:
* Substitute $y = 1$: $2x + 3(1) = 7 \\implies 2x + 3 = 7 \\implies 2x = 4 \\implies x = 2$.
* Thus $(2, 1)$ is a solution on the line.

### Worked Example 2: Slope from Standard Form & Two Points
1. **From $3x - 4y = 24$:** Here $A = 3$ and $B = -4$, so:
   $$m = -\\frac{A}{B} = -\\frac{3}{-4} = \\frac{3}{4}$$
2. **Through $(1, 3)$ and $(5, 11)$:**
   $$m = \\frac{11 - 3}{5 - 1} = \\frac{8}{4} = 2$$
   Using $y = mx + b$ at $(1, 3)$: $3 = 2(1) + b \\implies b = 1$, giving $y = 2x + 1$.

---

## Key Takeaways
* Watch your signs when reading $B$ in $Ax + By = C$: in $3x - 4y = 24$, $B = -4$, so $m = -A/B = +3/4$.
""",
        "poll_title": "Quick Concept Check: Interpreting Slope",
        "poll_question": "What is the slope of a horizontal line passing through (3, 2) and (-5, 2)?",
        "poll_options": [
            "Zero (m = 0), because the vertical rise is 2 - 2 = 0",
            "Undefined, because the denominator is zero",
            "Positive 1, because both y-coordinates are equal",
            "Negative 8, because -5 - 3 = -8",
        ],
        "activity_title": "DepEd SLM Assessment Quiz: Linear Equations & Slope",
        "quest_name": "DepEd G8 T2 Quiz: Linear Equations & Slope",
        "shared_quest_name": "DepEd G8 T2: Slope and Linear Equations",
        "problems": [
            {
                "text": "DepEd SLM Q1 Module 7 Assessment #2: Which of the following linear equations in two variables is written in standard form Ax + By = C?",
                "steps": [
                    _mc_step(
                        "Identify the equation matching Ax + By = C.",
                        ["2y = 3x - 4", "5x = 7 - 4y", "x - y = 11", "6x - 8y + 7 = 0"],
                        "x - y = 11",
                        [
                            "In standard form Ax + By = C, both variable terms are on the left side and the constant C is on the right side.",
                            "x - y = 11 has A = 1, B = -1, and C = 11.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 7 Assessment #7: In the equation 2x + 3y = 7, when y = 1, what is the corresponding value of x?",
                "steps": [
                    _mc_step(
                        "Substitute y = 1 into 2x + 3y = 7 and solve for x.",
                        ["-2", "0", "2", "4"],
                        "2",
                        [
                            "Substitute y = 1: 2x + 3(1) = 7, so 2x + 3 = 7.",
                            "Subtract 3 from both sides to get 2x = 4, then divide by 2: x = 2.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 8 Assessment #1: Which formula is used to find the slope m of a linear equation given in standard form Ax + By = C (where B != 0)?",
                "steps": [
                    _mc_step(
                        "Solve Ax + By = C for y to see the coefficient of x.",
                        ["m = A / B", "m = -A / B", "m = B / -A", "m = -B / A"],
                        "m = -A / B",
                        [
                            "Subtract Ax from both sides of Ax + By = C to get By = -Ax + C.",
                            "Divide by B to get y = (-A/B)x + (C/B), so the slope is m = -A / B.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 8 Assessment #9: Determine the slope of the line 3x - 4y = 24.",
                "steps": [
                    _mc_step(
                        "Apply m = -A / B using A = 3 and B = -4.",
                        ["3/4", "-3/4", "-4/3", "4/3"],
                        "3/4",
                        [
                            "Identify A = 3 and B = -4 from 3x - 4y = 24.",
                            "Compute m = -3 / (-4) = 3/4.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 8 Worked Practice: A straight line passes through the points (1, 3) and (5, 11).",
                "steps": [
                    _text_step(
                        "Step 1: Compute the slope m of the line using m = (y2 - y1) / (x2 - x1).",
                        "2",
                        [
                            "Compute rise = 11 - 3 = 8 and run = 5 - 1 = 4.",
                            "Divide rise by run: 8 / 4 = 2.",
                        ],
                    ),
                    _text_step(
                        "Step 2: Substitute m = 2 and the point (1, 3) into y = mx + b to find the y-intercept b.",
                        "1",
                        [
                            "Substitute x = 1, y = 3, and m = 2 into y = mx + b: 3 = 2(1) + b.",
                            "Subtract 2 from both sides: b = 3 - 2 = 1.",
                        ],
                    ),
                ],
            },
        ],
    },
    {
        "deped_code": "MAT8-T3-NA-W2",
        "skill_name": "Systems of Linear Equations in Two Variables",
        "grade_level": 8,
        "term_number": 3,
        "module_order": 30,
        "slm_source": "CO_Q1_Mathematics8_M16 (Solving Systems of Linear Equations in Two Variables)",
        "module_title": "Term 3 Module 1: Solving Systems of Linear Equations in Two Variables",
        "module_description": (
            "Solve systems of two linear equations algebraically using the Substitution Method "
            "and Elimination Method, and apply linear systems to real-life purchasing problems."
        ),
        "note_title": "DepEd Lesson Guide: Solving Systems of Linear Equations",
        "note_markdown": """# Solving Systems of Linear Equations in Two Variables

> **Official DepEd Reference:** Grade 8 Three-Term BOW (`MAT8-T3-NA-W2`) — Adapted from *DepEd Central Office SLM Quarter 1 Module 16: Solving Systems of Linear Equations in Two Variables*.

## What I Need to Know
By the end of this lesson, you will be able to:
1. Choose the most efficient algebraic method (**Substitution** vs. **Elimination**) for a given system of linear equations.
2. Find the ordered pair $(x, y)$ that simultaneously satisfies both equations in a system.
3. Model and solve real-world mixture, ticket, and cost problems using linear systems.

---

## Core Algebraic Methods

### 1. Substitution Method
Best used when **one equation is already solved for one variable** (e.g., $y = 3x - 2$ or $x = 2y + 4$):
1. Substitute the isolated expression into the other equation to obtain an equation in **one** variable.
2. Solve for that variable.
3. Back-substitute into the first equation to find the second variable, then check $(x, y)$ in both equations.

### 2. Elimination Method
Best used when both equations are in **Standard Form** ($Ax + By = C$):
* **Opposite Coefficients (e.g., $+y$ and $-y$):** **Add** the two equations directly to eliminate that variable.
* **Equal Coefficients (e.g., $+3x$ and $+3x$):** **Subtract** one equation from the other.
* **General Case:** Multiply one or both equations by a nonzero constant first to create opposite coefficients.

---

## Step-by-Step Worked Examples (From DepEd Module 16)

### Worked Example 1: Substitution Method
Solve the system $x = 2y + 4$ and $x + 3y = 19$:
1. Replace $x$ in the second equation with $(2y + 4)$:
   $$(2y + 4) + 3y = 19 \\implies 5y + 4 = 19 \\implies 5y = 15 \\implies y = 3$$
2. Substitute $y = 3$ into $x = 2y + 4$:
   $$x = 2(3) + 4 = 10$$
3. **Solution:** $(10, 3)$. Check: $10 + 3(3) = 19$ (True!).

### Worked Example 2: Real-Life Cost Problem ("Chocolate Desires")
*White chocolate costs $\\text{Php } 20$ per bar and dark chocolate costs $\\text{Php } 25$ per bar. Janine bought $15$ bars in total for $\\text{Php } 340$. How many bars of dark chocolate did she buy?*
1. Let $x =$ white chocolate bars and $y =$ dark chocolate bars:
   * Equation 1 (count): $x + y = 15 \\implies x = 15 - y$
   * Equation 2 (cost): $20x + 25y = 340$
2. Substitute $x = 15 - y$ into Equation 2:
   $$20(15 - y) + 25y = 340 \\implies 300 - 20y + 25y = 340 \\implies 5y = 40 \\implies y = 8$$
3. Janine bought **$8$ bars of dark chocolate** (and $7$ bars of white chocolate).

---

## Key Takeaways
* An ordered pair $(x, y)$ is a solution to a system **only if it makes BOTH equations true**!
""",
        "poll_title": "Quick Concept Check: Choosing Substitution vs. Elimination",
        "poll_question": "Why is the Elimination by Addition method ideal for the system x + y = 5 and x - y = 7?",
        "poll_options": [
            "The y-terms (+y and -y) have opposite coefficients and cancel immediately when added",
            "Both constants 5 and 7 are prime numbers",
            "Elimination only works when both right-hand sides are positive",
            "Substitution cannot be used when coefficients are 1",
        ],
        "activity_title": "DepEd SLM Assessment Quiz: Systems of Linear Equations",
        "quest_name": "DepEd G8 T3 Quiz: Systems of Linear Equations",
        "shared_quest_name": "DepEd G8 T3: Solving Linear Systems",
        "problems": [
            {
                "text": "DepEd SLM Q1 Module 16 Assessment #2: Which algebraic method is most direct to solve the system y = 3x - 2 and 2x + y = 8?",
                "steps": [
                    _mc_step(
                        "Notice that the first equation is already solved for y in terms of x.",
                        ["Factoring", "Elimination", "Completing the square", "Substitution"],
                        "Substitution",
                        [
                            "Look at the first equation y = 3x - 2: y is already isolated.",
                            "When one equation is already solved for one variable, Substitution is the most direct method.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 16 Assessment #3: Which of the following systems of linear equations can best be solved immediately using elimination by addition?",
                "steps": [
                    _mc_step(
                        "Look for a pair of equations where one variable has opposite coefficients (+1 and -1).",
                        [
                            "2x + y = 10 and 2x + y = 8",
                            "x + y = 5 and x - y = 7",
                            "x + y = 10 and 2x + y = 8",
                            "x - 3y = 5 and x + 3 = -2y",
                        ],
                        "x + y = 5 and x - y = 7",
                        [
                            "Elimination by addition works immediately when one variable has additive-inverse coefficients.",
                            "In x + y = 5 and x - y = 7, adding the two equations cancels +y and -y right away to give 2x = 12.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 16 Assessment #4: The system y = 2x - 9 and x + 3y = 8 is solved by substitution. After substituting y into the second equation, which equation is obtained?",
                "steps": [
                    _mc_step(
                        "Replace y in x + 3y = 8 with the entire binomial (2x - 9).",
                        ["x + 3y - 9 = 8", "x + 3(2x) - 9 = 8", "2x - 9 + 3y = 8", "x + 3(2x - 9) = 8"],
                        "x + 3(2x - 9) = 8",
                        [
                            "Be sure to enclose the entire expression 2x - 9 in parentheses when multiplying by 3.",
                            "Replacing y with (2x - 9) in x + 3y = 8 gives x + 3(2x - 9) = 8.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 16 ('Chocolate Desires'): White chocolate costs Php 20 per bar and dark chocolate costs Php 25 per bar. Janine bought 15 bars of chocolate for Php 340 (x + y = 15 and 20x + 25y = 340). How many bars of dark chocolate (y) did she buy?",
                "steps": [
                    _mc_step(
                        "Substitute x = 15 - y into 20x + 25y = 340 and solve for y.",
                        ["6", "7", "8", "9"],
                        "8",
                        [
                            "Substitute x = 15 - y: 20(15 - y) + 25y = 340 -> 300 + 5y = 340.",
                            "Subtract 300 to get 5y = 40, then divide by 5: y = 8 bars of dark chocolate.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q1 Module 16 Activity 7: Solve the system of linear equations x = 2y + 4 and x + 3y = 19 using substitution.",
                "steps": [
                    _text_step(
                        "Step 1: Substitute x = 2y + 4 into x + 3y = 19 to get (2y + 4) + 3y = 19, and find the value of y.",
                        "3",
                        [
                            "Combine like terms: 5y + 4 = 19.",
                            "Subtract 4 to get 5y = 15, then divide by 5: y = 3.",
                        ],
                    ),
                    _text_step(
                        "Step 2: Substitute y = 3 back into x = 2y + 4 to find the value of x.",
                        "10",
                        [
                            "Compute x = 2(3) + 4.",
                            "6 + 4 = 10.",
                        ],
                    ),
                ],
            },
        ],
    },
    # =========================================================================
    # GRADE 9 (3 Official DepEd 3-Term BOW Modules: Term 1, Term 2, Term 3)
    # =========================================================================
    {
        "deped_code": "MAT9-T1-MG-W2",
        "skill_name": "Parallel Lines, Transversals, and Parallelograms",
        "grade_level": 9,
        "term_number": 1,
        "module_order": 10,
        "slm_source": "CO_Q3_Mathematics 9_Module 1 (Conditions that Make a Quadrilateral a Parallelogram)",
        "module_title": "Term 1 Module 1: Parallel Lines, Transversals & Properties of Parallelograms",
        "module_description": (
            "Apply parallel-line transversal theorems and the five geometric conditions that guarantee "
            "a quadrilateral is a parallelogram to solve for sides, angles, and diagonals."
        ),
        "note_title": "DepEd Lesson Guide: Conditions & Properties of Parallelograms",
        "note_markdown": """# Parallel Lines, Transversals, and Properties of Parallelograms

> **Official DepEd Reference:** Grade 9 Three-Term BOW (`MAT9-T1-MG-W2`) — Adapted from *DepEd Central Office SLM Quarter 3 Module 1: Conditions that Make a Quadrilateral a Parallelogram*.

## What I Need to Know
By the end of this lesson, you will be able to:
1. State and apply the **five geometric conditions** that prove a quadrilateral is a parallelogram.
2. Use parallel-line transversal relationships to relate opposite and consecutive angles of a parallelogram.
3. Solve for unknown angle measures, side lengths, and bisected diagonal segments.

---

## Five Conditions That Guarantee a Parallelogram

A **parallelogram** is a four-sided polygon (quadrilateral) with **both pairs of opposite sides parallel**. Because adjacent sides act as transversals cutting parallel opposite sides, any of the following **five conditions** guarantees that quadrilateral $EFGH$ (with vertices ordered $E-F-G-H$) is a parallelogram:

| Condition # | Geometric Statement (for Quadrilateral $EFGH$) |
| :---: | :--- |
| **1** | **Both pairs of opposite sides are congruent:** $\\overline{EF} \\cong \\overline{HG}$ and $\\overline{EH} \\cong \\overline{FG}$. |
| **2** | **One pair of opposite sides is BOTH parallel and congruent:** e.g., $\\overline{EF} \\parallel \\overline{HG}$ and $\\overline{EF} \\cong \\overline{HG}$. |
| **3** | **Both pairs of opposite angles are congruent:** $\\angle E \\cong \\angle G$ and $\\angle F \\cong \\angle H$. |
| **4** | **Any two consecutive angles are supplementary** (same-side interior angles sum to $180^\\circ$): $m\\angle E + m\\angle F = 180^\\circ$. |
| **5** | **The diagonals bisect each other:** Diagonals $\\overline{EG}$ and $\\overline{FH}$ intersect at a common midpoint $M$ ($EM = MG$ and $FM = MH$). |

> **Common Pitfall:** The diagonals of a general parallelogram **bisect each other**, retrieve equal halves, **but are NOT necessarily congruent to each other** (diagonals are congruent only in special parallelograms such as rectangles and squares!).

---

## Step-by-Step Worked Example (From DepEd Module 1)

Suppose quadrilateral $EFGH$ is a parallelogram with $m\\angle HEF = 100^\\circ$, and its diagonals $\\overline{EG}$ and $\\overline{FH}$ meet at midpoint $M$ where $EM = 7\\text{ cm}$:
1. **Opposite Angle ($\\angle FGH$):** Opposite angles of a parallelogram are congruent, so $m\\angle FGH = m\\angle HEF = 100^\\circ$.
2. **Consecutive Angles ($\\angle EFG$ and $\\angle GHE$):** Consecutive angles are supplementary (same-side interior angles between parallel sides), so:
   $$m\\angle EFG = 180^\\circ - 100^\\circ = 80^\\circ \\quad \\text{and} \\quad m\\angle GHE = 80^\\circ$$
3. **Full Diagonal Length ($EG$):** Since $M$ bisects $\\overline{EG}$, $MG = EM = 7\\text{ cm}$, so $EG = 7 + 7 = 14\\text{ cm}$.

---

## Key Takeaways
* Opposite sides are **parallel and equal**, opposite angles are **equal**, consecutive angles **add to $180^\\circ$**, and diagonals **cut each other in half**.
""",
        "poll_title": "Quick Concept Check: Diagonals of a Parallelogram",
        "poll_question": "Which statement is ALWAYS true for the diagonals of EVERY parallelogram?",
        "poll_options": [
            "They bisect each other at their point of intersection",
            "They are always equal in length",
            "They are always perpendicular (meet at 90 degrees)",
            "They always bisect every interior corner angle into 45 degrees",
        ],
        "activity_title": "DepEd SLM Assessment Quiz: Parallelograms & Transversals",
        "quest_name": "DepEd G9 T1 Quiz: Parallelograms & Transversals",
        "shared_quest_name": "DepEd G9 T1: Parallel Lines and Parallelograms",
        "problems": [
            {
                "text": "DepEd SLM Q3 Module 1 Assessment #2: Which statement proves that quadrilateral EFGH (with vertices in order E-F-G-H and diagonals EG and FH) is a parallelogram?",
                "steps": [
                    _mc_step(
                        "Choose the valid parallelogram diagonal theorem.",
                        [
                            "Diagonals EG and FH bisect each other",
                            "Diagonals EG and FH are perpendicular to side EF",
                            "Adjacent sides EF and FG are congruent",
                            "Only one diagonal bisects the other",
                        ],
                        "Diagonals EG and FH bisect each other",
                        [
                            "A quadrilateral is a parallelogram if and only if its two diagonals bisect each other.",
                            "Adjacent congruent sides occur in a kite, whereas bisecting diagonals guarantee a parallelogram.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q3 Module 1 Assessment #3: In quadrilateral EFGH (vertices ordered E-F-G-H), given m(angle HEF) = 100 degrees, what must m(angle FGH) be to prove that EFGH is a parallelogram?",
                "steps": [
                    _mc_step(
                        "Notice that angle HEF (at E) and angle FGH (at G) are opposite angles.",
                        ["20°", "80°", "90°", "100°"],
                        "100°",
                        [
                            "In quadrilateral EFGH, vertices E and G are opposite each other.",
                            "Opposite angles of a parallelogram are congruent, so m(angle FGH) must equal 100°.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q3 Module 1 Assessment #6: Which pair of side congruences guarantees that quadrilateral EFGH (vertices ordered E-F-G-H) is a parallelogram?",
                "steps": [
                    _mc_step(
                        "Identify the option stating that both pairs of OPPOSITE sides are congruent.",
                        [
                            "EF = FG and GH = HE",
                            "EF = EH and HG = FG",
                            "EF = HG and EH = FG",
                            "EG = FH and EH = FG",
                        ],
                        "EF = HG and EH = FG",
                        [
                            "With vertices ordered E-F-G-H around the perimeter, EF is opposite HG and EH is opposite FG.",
                            "Both pairs of opposite sides being congruent (EF = HG and EH = FG) proves EFGH is a parallelogram.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q3 Module 1 Problem-Based Worksheet #4: Which of the following is NOT always a property of every parallelogram?",
                "steps": [
                    _mc_step(
                        "Identify the statement that holds only for rectangles/squares rather than all parallelograms.",
                        [
                            "Diagonals bisect each other",
                            "Both pairs of opposite sides are parallel",
                            "Diagonals are always congruent",
                            "Both pairs of opposite angles are congruent",
                        ],
                        "Diagonals are always congruent",
                        [
                            "Every parallelogram has parallel opposite sides, congruent opposite angles, and bisecting diagonals.",
                            "However, a slanted parallelogram has one longer diagonal and one shorter diagonal—diagonals are not always congruent.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q3 Module 1 Assessment #9: In parallelogram EFGH (vertices ordered E-F-G-H), m(angle HEF) = 100 degrees, and diagonals EG and FH bisect each other at point M.",
                "steps": [
                    _text_step(
                        "Step 1: Consecutive angles HEF and EFG are supplementary. Find m(angle EFG) in degrees (enter number only).",
                        "80",
                        [
                            "Consecutive angles of a parallelogram add up to 180 degrees.",
                            "Subtract 100 from 180: 180 - 100 = 80.",
                        ],
                    ),
                    _text_step(
                        "Step 2: If half-diagonal segment EM measures 7 cm, what is the full length of diagonal EG in centimeters?",
                        "14",
                        [
                            "Since the diagonals bisect each other at M, EM = MG = 7 cm.",
                            "Full diagonal EG = 7 + 7 = 14 cm.",
                        ],
                    ),
                ],
            },
        ],
    },
    {
        "deped_code": "MAT9-T2-NA-W9",
        "skill_name": "Quadratic Functions and Solving Quadratic Equations",
        "grade_level": 9,
        "term_number": 2,
        "module_order": 20,
        "slm_source": "DepEd Grade 9 Mathematics Quarter 1 Module 3 (Solving Quadratic Equations by Factoring)",
        "module_title": "Term 2 Module 1: Solving Quadratic Equations by Factoring",
        "module_description": (
            "Write quadratic equations in standard form ax^2 + bx + c = 0, apply the Zero Product Property "
            "to find roots by factoring, and solve geometric area problems."
        ),
        "note_title": "DepEd Lesson Guide: Solving Quadratic Equations by Factoring",
        "note_markdown": """# Solving Quadratic Equations by Factoring

> **Official DepEd Reference:** Grade 9 Three-Term BOW (`MAT9-T2-NA-W9`) — Adapted from *DepEd Grade 9 Mathematics Quarter 1 Module 3: Solving Quadratic Equations by Factoring*.

## What I Need to Know
By the end of this lesson, you will be able to:
1. Rewrite quadratic equations into **standard form** $ax^2 + bx + c = 0$ (where $a \\neq 0$).
2. Apply the **Zero Product Property** to solve factorable quadratic equations.
3. Solve real-world dimension and projectile problems modeled by quadratic equations.

---

## Core Principle: The Zero Product Property

> **Zero Product Property:** For any real numbers $a$ and $b$, if $ab = 0$, then either **$a = 0$** or **$b = 0$** (or both).

### 6-Step DepEd Procedure for Solving by Factoring
1. **Standard Form:** Move all terms to the left side so the right side equals **zero** ($ax^2 + bx + c = 0$).
2. **Simplify:** Combine like terms and divide out any common numerical factor if convenient.
3. **Factor:** Factor the quadratic polynomial completely into linear factors.
4. **Equate to Zero:** Set each variable factor equal to $0$ using the Zero Product Property.
5. **Solve:** Solve each resulting linear equation.
6. **Check:** Substitute each root back into the **original** equation.

---

## Step-by-Step Worked Examples (From DepEd Module 3)

### Worked Example 1: Factoring by GCF ($4x^2 + 8x = 0$)
1. Factor out the Greatest Common Factor $4x$:
   $$4x(x + 2) = 0$$
2. Apply the Zero Product Property:
   $$4x = 0 \\implies x = 0 \\quad \\text{or} \\quad x + 2 = 0 \\implies x = -2$$
3. **Solutions:** $x = 0$ and $x = -2$.

### Worked Example 2: Trinomial Equation ($x^2 - 3x = 18$)
1. Subtract $18$ from both sides to get $0$ on the right:
   $$x^2 - 3x - 18 = 0$$
2. Factor the trinomial (two numbers multiplying to $-18$ and adding to $-3$ are $+3$ and $-6$):
   $$(x + 3)(x - 6) = 0$$
3. Equate each factor to zero:
   $$x + 3 = 0 \\implies x = -3 \\quad \\text{or} \\quad x - 6 = 0 \\implies x = 6$$

### Worked Example 3: Rectangle Dimensions Problem
*A rectangle has a length $5\\text{ inches}$ more than its width, and its area is $24\\text{ in}^2$. Find its dimensions.*
* Let width $= w$ and length $= w + 5$.
* $w(w + 5) = 24 \\implies w^2 + 5w - 24 = 0 \\implies (w + 8)(w - 3) = 0$.
* Since width must be positive, reject $w = -8$ and keep **$w = 3\\text{ in}$**, giving **length $= 3 + 5 = 8\\text{ in}$**.

---

## Key Takeaways
* Never apply the Zero Product Property before the right-hand side is **$0$**! For example, $(x + 3)(x - 6) = 18$ does **not** mean $x + 3 = 18$; you must expand and set the equation equal to $0$ first.
""",
        "poll_title": "Quick Concept Check: Using the Zero Product Property",
        "poll_question": "Before factoring 6x^2 - 30x = -36 to apply the Zero Product Property, what must you do first?",
        "poll_options": [
            "Add 36 to both sides so the equation is in standard form 6x^2 - 30x + 36 = 0",
            "Factor 6x(x - 5) = -36 and set 6x = -36 and x - 5 = -36",
            "Take the square root of -36 on the right-hand side",
            "Divide 6x^2 by -30x",
        ],
        "activity_title": "DepEd SLM Assessment Quiz: Solving Quadratic Equations",
        "quest_name": "DepEd G9 T2 Quiz: Solving Quadratic Equations",
        "shared_quest_name": "DepEd G9 T2: Solving Quadratic Equations",
        "problems": [
            {
                "text": "DepEd Grade 9 Q1 Module 3 Assessment #1: For any real numbers a and b, the statement 'if ab = 0, then either a = 0 or b = 0' is called the ______.",
                "steps": [
                    _mc_step(
                        "Identify the algebraic property that justifies setting each factor equal to zero.",
                        [
                            "Zero Product Property",
                            "Square Root Property",
                            "Addition Property of Equality",
                            "Distributive Property",
                        ],
                        "Zero Product Property",
                        [
                            "When a product of two quantities equals zero, at least one factor must be zero.",
                            "This rule is called the Zero Product Property.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd Grade 9 Q1 Module 3 Assessment #3: What is the factored form of the polynomial on the left side of x^2 + 10x + 25 = 0?",
                "steps": [
                    _mc_step(
                        "Factor the perfect square trinomial x^2 + 10x + 25.",
                        ["(x - 5)^2", "(x + 5)^2", "(x + 2)(x + 5)", "(x - 2)(x + 5)"],
                        "(x + 5)^2",
                        [
                            "Notice that 25 = 5^2 and 10x = 2(x)(5).",
                            "Therefore x^2 + 10x + 25 factors as (x + 5)^2.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd Grade 9 Q1 Module 3 Assessment #6: What is the solution set of the quadratic equation 6x^2 - 30x = -36?",
                "steps": [
                    _mc_step(
                        "Rewrite as 6x^2 - 30x + 36 = 0, divide by 6, and factor.",
                        ["{1, 2}", "{2, 3}", "{3, 4}", "{4, 5}"],
                        "{2, 3}",
                        [
                            "Add 36 to both sides: 6x^2 - 30x + 36 = 0. Dividing every term by 6 gives x^2 - 5x + 6 = 0.",
                            "Factor into (x - 2)(x - 3) = 0, giving roots x = 2 and x = 3.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd Grade 9 Q1 Module 3 Assessment #10: A rectangle has a length of 5 inches more than its width, and its area is 24 square inches. What are the dimensions of the rectangle?",
                "steps": [
                    _mc_step(
                        "Solve w(w + 5) = 24 for positive width w and length w + 5.",
                        [
                            "width = 3 in, length = 4 in",
                            "width = 3 in, length = 8 in",
                            "width = 4 in, length = 6 in",
                            "width = 2 in, length = 12 in",
                        ],
                        "width = 3 in, length = 8 in",
                        [
                            "w^2 + 5w - 24 = 0 factors into (w + 8)(w - 3) = 0, so the positive width is w = 3 in.",
                            "Length = w + 5 = 3 + 5 = 8 in (and 3 * 8 = 24 sq. in.).",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd Grade 9 Q1 Module 3 Worked Example 2: Solve x^2 - 3x = 18 by rewriting it as x^2 - 3x - 18 = 0 and factoring into (x + 3)(x - 6) = 0.",
                "steps": [
                    _text_step(
                        "Step 1: Equate the first factor (x + 3) to zero and enter the negative root.",
                        "-3",
                        [
                            "Solve x + 3 = 0 by subtracting 3 from both sides.",
                            "x = -3.",
                        ],
                    ),
                    _text_step(
                        "Step 2: Equate the second factor (x - 6) to zero and enter the positive root.",
                        "6",
                        [
                            "Solve x - 6 = 0 by adding 6 to both sides.",
                            "x = 6.",
                        ],
                    ),
                ],
            },
        ],
    },
    {
        "deped_code": "MAT9-T3-MG-W6",
        "skill_name": "Trigonometric Ratios of Right Triangles",
        "grade_level": 9,
        "term_number": 3,
        "module_order": 30,
        "slm_source": "CO_Q4_Mathematics 9_Module 1 (Trigonometric Functions: SOH-CAH-TOA)",
        "module_title": "Term 3 Module 1: Right Triangle Trigonometric Ratios (SOH-CAH-TOA)",
        "module_description": (
            "Define and compute the primary trigonometric ratios (sine, cosine, and tangent) of acute angles "
            "in a right triangle using SOH-CAH-TOA and the Pythagorean Theorem."
        ),
        "note_title": "DepEd Lesson Guide: Right Triangle Trigonometric Ratios (SOH-CAH-TOA)",
        "note_markdown": """# Trigonometric Ratios of Right Triangles (SOH-CAH-TOA)

> **Official DepEd Reference:** Grade 9 Three-Term BOW (`MAT9-T3-MG-W6`) — Adapted from *DepEd Central Office SLM Quarter 4 Module 1: Trigonometric Functions (SOH-CAH-TOA)*.

## What I Need to Know
By the end of this lesson, you will be able to:
1. Identify the **hypotenuse**, **opposite leg**, and **adjacent leg** relative to a chosen acute angle in a right triangle.
2. Use the **Pythagorean Theorem** ($c^2 = a^2 + b^2$) to determine any missing side of a right triangle.
3. Compute the exact values of **sine ($\\sin$)**, **cosine ($\\cos$)**, and **tangent ($\\tan$)** in simplest fraction form.

---

## Core Definitions: SOH – CAH – TOA

In right $\\triangle ABC$ with right angle at $C$ ($90^\\circ$) and hypotenuse $c$ (the longest side, opposite the right angle), for an acute angle $A$:
* **Opposite leg ($a$):** The side across from $\\angle A$.
* **Adjacent leg ($b$):** The non-hypotenuse leg touching $\\angle A$.

| Mnemonic | Trigonometric Ratio | Formula |
| :---: | :--- | :--- |
| **SOH** | **Sine** of $\\angle A$ | $\\sin A = \\frac{\\text{Opposite}}{\\text{Hypotenuse}} = \\frac{a}{c}$ |
| **CAH** | **Cosine** of $\\angle A$ | $\\cos A = \\frac{\\text{Adjacent}}{\\text{Hypotenuse}} = \\frac{b}{c}$ |
| **TOA** | **Tangent** of $\\angle A$ | $\\tan A = \\frac{\\text{Opposite}}{\\text{Adjacent}} = \\frac{a}{b}$ |

> **Important Note:** Notice that **Opposite** and **Adjacent** switch depending on which acute angle ($A$ or $B$) you look from, while the **Hypotenuse** always stays opposite the $90^\\circ$ angle!

---

## Step-by-Step Worked Examples (From DepEd Module 1)

### Worked Example 1: Evaluating All Three Ratios ($5-12-13$ Right Triangle)
In right $\\triangle ABC$ ($\\angle C = 90^\\circ$), the leg opposite $\\angle A$ is $a = 12$, the leg adjacent to $\\angle A$ is $b = 5$, and the hypotenuse is $c = 13$:
* $\\sin A = \\frac{\\text{Opposite}}{\\text{Hypotenuse}} = \\frac{12}{13}$
* $\\cos A = \\frac{\\text{Adjacent}}{\\text{Hypotenuse}} = \\frac{5}{13}$
* $\\tan A = \\frac{\\text{Opposite}}{\\text{Adjacent}} = \\frac{12}{5}$

### Worked Example 2: Finding a Missing Side First ($8-15-17$ Right Triangle)
Suppose $\\theta$ is an acute angle in a right triangle with $\\sin \\theta = \\frac{8}{17}$ (opposite leg $= 8$, hypotenuse $= 17$). Find the adjacent leg $b$ and $\\cos \\theta$:
1. **Pythagorean Theorem:** $17^2 = 8^2 + b^2 \\implies 289 = 64 + b^2 \\implies b^2 = 225 \\implies b = 15$.
2. **Cosine Ratio:** $\\cos \\theta = \\frac{\\text{Adjacent}}{\\text{Hypotenuse}} = \\frac{15}{17}$ (and $\\tan \\theta = \\frac{8}{15}$).

---

## Key Takeaways
* Because the hypotenuse is always the longest side of a right triangle, $\\sin \\theta$ and $\\cos \\theta$ for any acute angle are always strictly between $0$ and $1$, whereas $\\tan \\theta$ can be less than, equal to, or greater than $1$.
""",
        "poll_title": "Quick Concept Check: SOH-CAH-TOA Mnemonic",
        "poll_question": "In SOH-CAH-TOA, which ratio compares the Opposite leg to the Adjacent leg without using the hypotenuse?",
        "poll_options": [
            "Tangent (tan = Opposite / Adjacent)",
            "Sine (sin = Opposite / Hypotenuse)",
            "Cosine (cos = Adjacent / Hypotenuse)",
            "Pythagorean sum (a^2 + b^2)",
        ],
        "activity_title": "DepEd SLM Assessment Quiz: Trigonometric Ratios (SOH-CAH-TOA)",
        "quest_name": "DepEd G9 T3 Quiz: Trigonometric Ratios",
        "shared_quest_name": "DepEd G9 T3: Right Triangle Trigonometric Ratios",
        "problems": [
            {
                "text": "DepEd SLM Q4 Module 1 Assessment #1: When two side lengths of a right triangle are given, which formula is used to find the length of the missing third side?",
                "steps": [
                    _mc_step(
                        "Choose the theorem relating the legs and hypotenuse of a right triangle.",
                        ["Distance Formula", "Midpoint Formula", "Pythagorean Formula", "Quadratic Formula"],
                        "Pythagorean Formula",
                        [
                            "In any right triangle with legs a, b and hypotenuse c, a^2 + b^2 = c^2.",
                            "This relationship is the Pythagorean Formula (Pythagorean Theorem).",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q4 Module 1 Worked Example 2: In right triangle ABC with right angle at C, the leg opposite angle A is 12, the leg adjacent to angle A is 5, and the hypotenuse is 13. What is sin(A)?",
                "steps": [
                    _mc_step(
                        "Use SOH: sin(A) = Opposite / Hypotenuse.",
                        ["5/13", "12/13", "12/5", "5/12"],
                        "12/13",
                        [
                            "Sine is Opposite divided by Hypotenuse (SOH).",
                            "Opposite = 12 and Hypotenuse = 13, so sin(A) = 12/13.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q4 Module 1 Worked Example 1: In right triangle ABC with right angle at C, the leg opposite angle A is 9, the leg adjacent to angle A is 40, and the hypotenuse is 41. What is cos(A)?",
                "steps": [
                    _mc_step(
                        "Use CAH: cos(A) = Adjacent / Hypotenuse.",
                        ["9/41", "40/41", "9/40", "41/40"],
                        "40/41",
                        [
                            "Cosine is Adjacent divided by Hypotenuse (CAH).",
                            "Adjacent = 40 and Hypotenuse = 41, so cos(A) = 40/41.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q4 Module 1 Additional Activities #1: In right triangle ABC where C = 90 degrees, the side opposite angle A is 4, the side adjacent to angle A is 3, and the hypotenuse is 5 (so sin(A) = 4/5). What is tan(A)?",
                "steps": [
                    _mc_step(
                        "Use TOA: tan(A) = Opposite / Adjacent.",
                        ["3/5", "3/4", "4/3", "5/4"],
                        "4/3",
                        [
                            "Tangent is Opposite divided by Adjacent (TOA).",
                            "Opposite = 4 and Adjacent = 3, giving tan(A) = 4/3.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q4 Module 1 Additional Activities #2: In right triangle BCA with right angle at C, acute angle theta at vertex A has opposite leg BC = 8 and hypotenuse AB = 17.",
                "steps": [
                    _text_step(
                        "Step 1: Use the Pythagorean Theorem (17^2 = 8^2 + AC^2) to find the length of the adjacent leg AC.",
                        "15",
                        [
                            "Compute 17^2 - 8^2 = 289 - 64 = 225.",
                            "Take the positive square root of 225: AC = 15.",
                        ],
                    ),
                    _text_step(
                        "Step 2: Express cos(theta) = Adjacent / Hypotenuse in simplest fraction form.",
                        "15/17",
                        [
                            "Adjacent leg AC = 15 and Hypotenuse AB = 17.",
                            "cos(theta) = 15/17.",
                        ],
                    ),
                ],
            },
        ],
    },
    # =========================================================================
    # GRADE 10 (3 Official DepEd 3-Term BOW Modules: Term 1, Term 2, Term 3)
    # =========================================================================
    {
        "deped_code": "MAT10-T1-DP-W8",
        "skill_name": "Measures of Position (Quartiles, Deciles, and Percentiles)",
        "grade_level": 10,
        "term_number": 1,
        "module_order": 10,
        "slm_source": "CO_Q4_Mathematics 10_Module 33 (Measures of Position of Ungrouped Data)",
        "module_title": "Term 1 Module 1: Measures of Position (Quartiles, Deciles & Percentiles)",
        "module_description": (
            "Calculate and interpret quartiles, deciles, percentiles, and interquartile range "
            "for ungrouped data using the Mendenhall and Sincich Method."
        ),
        "note_title": "DepEd Lesson Guide: Quartiles, Deciles, and Percentiles of Ungrouped Data",
        "note_markdown": """# Measures of Position: Quartiles, Deciles, and Percentiles

> **Official DepEd Reference:** Grade 10 Three-Term BOW (`MAT10-T1-DP-W8`) — Adapted from *DepEd Central Office SLM Quarter 4 Module 33: Measures of Position of Ungrouped Data*.

## What I Need to Know
By the end of this lesson, you will be able to:
1. Distinguish **Quartiles** ($Q_1, Q_2, Q_3$), **Deciles** ($D_1, \\dots, D_9$), and **Percentiles** ($P_1, \\dots, P_{99}$) and recognize equivalent positions (e.g., $Q_2 = D_5 = P_{50} = \\text{Median}$).
2. Compute quartiles, deciles, and percentiles of ungrouped data after sorting observations in **ascending order**.
3. Interpret percentile ranks in standardized assessments (such as NCAE) and real-world datasets.

---

## Core Definitions & Position Formulas

Always **arrange the $n$ data values in ascending order (smallest to largest)** before locating any measure of position!

| Measure | Equal Parts | Position Locator Formula (for $n$ ordered values) | Key Equivalences |
| :--- | :---: | :--- | :--- |
| **Quartiles ($Q_k$)** | $4$ parts ($25\\%$ each) | $L_{Q_k} = \\frac{k}{4}(n + 1)$, for $k = 1, 2, 3$ | $Q_1 = P_{25}$, $Q_2 = P_{50}$, $Q_3 = P_{75}$ |
| **Deciles ($D_k$)** | $10$ parts ($10\\%$ each) | $L_{D_k} = \\frac{k}{10}(n + 1)$, for $k = 1, \\dots, 9$ | $D_5 = Q_2 = P_{50}$ |
| **Percentiles ($P_k$)** | $100$ parts ($1\\%$ each) | $L_{P_k} = \\frac{k}{100}(n + 1)$, for $k = 1, \\dots, 99$ | $P_{99}$ exceeds $99\\%$ of data |

### Mendenhall and Sincich Rounding Rule for Quartiles (DepEd Module 33)
* When $L_{Q_1} = \\frac{1}{4}(n + 1)$ has a decimal, **round UP** to the nearest integer position.
* When $L_{Q_3} = \\frac{3}{4}(n + 1)$ has a decimal, **round DOWN** to the nearest integer position.
* The **Interquartile Range** is $\\text{IQR} = Q_3 - Q_1$ (the spread of the middle $50\\%$ of the data).

---

## Step-by-Step Worked Examples (From DepEd Module 33)

### Worked Example 1: Odd $n$ Exact Positions ($n = 11$)
Find $Q_1$, $Q_2$, and $Q_3$ for the $11$ scores: $1, 2, 2, 3, 4, 5, 6, 7, 7, 8, 9$:
* **Position of $Q_1$:** $\\frac{1}{4}(11 + 1) = \\frac{12}{4} = 3\\text{rd value} \\implies Q_1 = 2$.
* **Position of $Q_2$ (Median):** $\\frac{2}{4}(12) = 6\\text{th value} \\implies Q_2 = 5$.
* **Position of $Q_3$:** $\\frac{3}{4}(12) = 9\\text{th value} \\implies Q_3 = 7$.
* **Interquartile Range:** $\\text{IQR} = Q_3 - Q_1 = 7 - 2 = 5$.

### Worked Example 2: Mendenhall & Sincich Method ($n = 10$)
Given raw scores $9, 11, 8, 9, 9, 14, 6, 5, 3, 16$:
1. **Sort in ascending order:** $3, 5, 6, 8, 9, 9, 9, 11, 14, 16$.
2. **Compute $L_{Q_1}$:** $\\frac{1}{4}(10 + 1) = 2.75$, which rounds up to the **$3\\text{rd}$ position** $\\implies Q_1 = 6$.

---

## Key Takeaways
* A **percentile rank** tells you the percentage of scores **below** a given observation — NOT the raw percentage of items answered right! For example, scoring at the $99\\text{th}$ percentile on the NCAE means you scored higher than $99\\%$ of all examinees.
""",
        "poll_title": "Quick Concept Check: First Step in Finding Quartiles",
        "poll_question": "Before applying L = k(n + 1)/4 to find a quartile of raw ungrouped scores, what must you ALWAYS do first?",
        "poll_options": [
            "Arrange all data values in ascending order from smallest to largest",
            "Multiply every score by 4 and divide by 100",
            "Remove duplicate numbers from the dataset",
            "Subtract the mean from each observation",
        ],
        "activity_title": "DepEd SLM Assessment Quiz: Measures of Position",
        "quest_name": "DepEd G10 T1 Quiz: Measures of Position",
        "shared_quest_name": "DepEd G10 T1: Quartiles and Interquartile Range",
        "problems": [
            {
                "text": "DepEd SLM Q4 Module 33 Assessment #1: Which measure of position divides an ordered data set or distribution into one hundred equal parts?",
                "steps": [
                    _mc_step(
                        "Choose the measure corresponding to 100 equal parts.",
                        ["Median", "Quartile", "Decile", "Percentile"],
                        "Percentile",
                        [
                            "Quartiles divide data into 4 parts and deciles divide data into 10 parts.",
                            "'Cent' means 100: Percentiles divide an ordered distribution into 100 equal parts.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q4 Module 33 Assessment #2: The second quartile (Q2) of an ordered data set is always equal to the ______.",
                "steps": [
                    _mc_step(
                        "Match 2/4 of the distribution to the equivalent decile or percentile.",
                        [
                            "Fourth decile (D4)",
                            "25th percentile (P25)",
                            "50th percentile (P50)",
                            "75th percentile (P75)",
                        ],
                        "50th percentile (P50)",
                        [
                            "Q2 marks 2/4 = 50% of the ordered data.",
                            "50% of the data corresponds to the median, the 5th decile (D5), and the 50th percentile (P50).",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q4 Module 33 Assessment #4: Using the Mendenhall and Sincich Method on the 10 scores {9, 11, 8, 9, 9, 14, 6, 5, 3, 16}, what is the first quartile (Q1)?",
                "steps": [
                    _mc_step(
                        "Order the 10 scores (3, 5, 6, 8, 9, 9, 9, 11, 14, 16) and locate L = (1/4)(10 + 1) = 2.75 (round up to 3rd position).",
                        ["5", "5.5", "6", "6.5"],
                        "6",
                        [
                            "Sorted ascending: 3 (1st), 5 (2nd), 6 (3rd), 8 (4th), 9, 9, 9, 11, 14, 16.",
                            "L = (10 + 1)/4 = 2.75 rounds up to the 3rd value, which is 6.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q4 Module 33 Assessment #15: In the National Career Assessment Examination (NCAE), Esmeralda's score in the Mathematics Ability Test is at the 99th percentile rank. What does this mean?",
                "steps": [
                    _mc_step(
                        "Interpret the meaning of the 99th percentile rank.",
                        [
                            "Esmeralda scored the highest possible score",
                            "Esmeralda's raw score is 99 points",
                            "Esmeralda is 99th from the top examinee",
                            "Esmeralda scored higher than 99% of the examinees",
                        ],
                        "Esmeralda scored higher than 99% of the examinees",
                        [
                            "Percentile rank describes the percentage of examinees whose scores fall below hers.",
                            "Being at the 99th percentile means Esmeralda scored higher than 99% of the examinees.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q4 Module 33 Worked Activity (n = 11): Consider the 11 ordered data values: 1, 2, 2, 3, 4, 5, 6, 7, 7, 8, 9.",
                "steps": [
                    _text_step(
                        "Step 1: Find the first quartile Q1 (located at position (1/4)(11 + 1) = 3rd value).",
                        "2",
                        [
                            "Count to the 3rd observation in 1, 2, 2, 3, 4, 5, 6, 7, 7, 8, 9.",
                            "The 3rd value in the ordered list is 2.",
                        ],
                    ),
                    _text_step(
                        "Step 2: Find the third quartile Q3 (located at position (3/4)(11 + 1) = 9th value).",
                        "7",
                        [
                            "Count to the 9th observation in 1, 2, 2, 3, 4, 5, 6, 7, 7, 8, 9.",
                            "The 9th value in the ordered list is 7.",
                        ],
                    ),
                ],
            },
        ],
    },
    {
        "deped_code": "MAT10-T2-NA-W3",
        "skill_name": "Discriminant, Nature of Roots, and Radical Equations",
        "grade_level": 10,
        "term_number": 2,
        "module_order": 20,
        "slm_source": "DepEd Mathematics Module 6 (Nature of Roots) & CO_Q2_Mathematics9_Module 9 (Solving Radical Equations)",
        "module_title": "Term 2 Module 1: Discriminant, Nature of Roots & Radical Equations",
        "module_description": (
            "Classify the nature of roots of quadratic equations using the discriminant D = b^2 - 4ac "
            "and solve radical equations while checking for extraneous roots."
        ),
        "note_title": "DepEd Lesson Guide: Discriminant, Nature of Roots & Radical Equations",
        "note_markdown": """# Discriminant, Nature of Roots, and Radical Equations

> **Official DepEd Reference:** Grade 10 Three-Term BOW (`MAT10-T2-NA-W3`) — Adapted from *DepEd Mathematics Module 6 (Nature of Roots of a Quadratic Equation)* and *Central Office SLM Module 9 (Solving Equations Involving Radical Expressions)*.

## What I Need to Know
By the end of this lesson, you will be able to:
1. Evaluate the **discriminant** $D = b^2 - 4ac$ of a quadratic equation in standard form $ax^2 + bx + c = 0$ and classify the **nature of its roots**.
2. Solve **radical equations** by isolating the radical expression and applying the **Principle of Powers**.
3. Detect and reject **extraneous solutions** when solving radical equations.

---

## Part 1: The Discriminant and Nature of Roots

In the Quadratic Formula $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$, the expression inside the radical is the **discriminant** $D = b^2 - 4ac$ (with rational coefficients $a, b, c$ and $a \\neq 0$):

| Discriminant Value ($D = b^2 - 4ac$) | Nature of the Roots | Number of Real Roots |
| :--- | :--- | :---: |
| **$D = 0$** | Real, **rational**, and **equal** | $1$ (double root) |
| **$D > 0$ and a Perfect Square** (e.g., $9, 49, 289$) | Real, **rational**, and **unequal** | $2$ |
| **$D > 0$ and NOT a Perfect Square** (e.g., $12, 34$) | Real, **irrational**, and **unequal** | $2$ |
| **$D < 0$** (negative, e.g., $-16$) | **Imaginary / Non-real** and unequal | $0$ |

> **Spot-the-Error Warning (DepEd Module 6):** Always rewrite the equation in **standard form $ax^2 + bx + c = 0$ first**! For $5x^2 - 3x = 2$, rewrite as $5x^2 - 3x - 2 = 0$ ($a = 5, b = -3, c = -2$), giving $D = (-3)^2 - 4(5)(-2) = 9 + 40 = 49$ (two real rational roots!).

---

## Part 2: Solving Radical Equations

A **radical equation** has the variable inside a radical sign (e.g., $\\sqrt{5a + 1} + 2 = 6$).
1. **Isolate the radical** on one side of the equation.
2. **Apply the Principle of Powers:** Raise both sides to the index of the radical (square both sides for a square root).
3. **Solve** the resulting equation.
4. **Check for Extraneous Solutions:** Because principal square roots are always non-negative ($\\sqrt{\\text{expression}} \\ge 0$), an equation like $\\sqrt{5x + 4} + 6 = 4 \\implies \\sqrt{5x + 4} = -2$ has **no real solution**!

### Worked Example (DepEd Module 9): Solve $2\\sqrt{x - 3} = 12$
1. Divide both sides by $2$ to isolate the radical: $\\sqrt{x - 3} = 6$.
2. Square both sides: $(\\sqrt{x - 3})^2 = 6^2 \\implies x - 3 = 36$.
3. Add $3$: $x = 39$.
4. **Check:** $2\\sqrt{39 - 3} = 2\\sqrt{36} = 2(6) = 12$ (Valid!).

---

## Key Takeaways
* Check standard form $ax^2 + bx + c = 0$ before computing $b^2 - 4ac$, and **always** check candidate roots in the original radical equation!
""",
        "poll_title": "Quick Concept Check: Checking Radical Equations",
        "poll_question": "After isolating the square root in sqrt(5x + 4) + 6 = 4, you obtain sqrt(5x + 4) = -2. What can you conclude immediately?",
        "poll_options": [
            "There is no real solution because a principal square root cannot equal a negative number (-2)",
            "Square both sides and accept x = 0 as a valid real solution",
            "Divide -2 by 5 to get x = -2/5",
            "There are infinitely many real solutions",
        ],
        "activity_title": "DepEd SLM Assessment Quiz: Discriminant & Radical Equations",
        "quest_name": "DepEd G10 T2 Quiz: Discriminant & Radical Equations",
        "shared_quest_name": "DepEd G10 T2: Discriminant and Radical Equations",
        "problems": [
            {
                "text": "DepEd Module 6 Assessment #1: What is the discriminant D = b^2 - 4ac of the quadratic equation x^2 + 2x + 5 = 0?",
                "steps": [
                    _mc_step(
                        "Evaluate b^2 - 4ac using a = 1, b = 2, and c = 5.",
                        ["-16", "-4", "4", "16"],
                        "-16",
                        [
                            "Substitute a = 1, b = 2, c = 5 into D = b^2 - 4ac: (2)^2 - 4(1)(5).",
                            "4 - 20 = -16.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd Module 6 Assessment #6: Given the quadratic equation 4x^2 + 9x - 13 = 0, what is the nature of its roots?",
                "steps": [
                    _mc_step(
                        "Compute D = 9^2 - 4(4)(-13) = 81 + 208 = 289 = 17^2 and classify the roots.",
                        [
                            "Real, rational, and equal",
                            "Imaginary and unequal",
                            "Real, irrational, and unequal",
                            "Real, rational, and unequal",
                        ],
                        "Real, rational, and unequal",
                        [
                            "D = 81 - (-208) = 289, which is positive and a perfect square (17 * 17 = 289).",
                            "When D > 0 is a perfect square, the roots are real, rational, and unequal.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Module 9 Assessment #6: Solve and check the radical equation 2*sqrt(x - 3) = 12.",
                "steps": [
                    _mc_step(
                        "Divide both sides by 2, square both sides, and solve for x.",
                        ["30", "35", "36", "39"],
                        "39",
                        [
                            "Divide by 2 first to isolate the radical: sqrt(x - 3) = 6.",
                            "Square both sides to get x - 3 = 36, so x = 39.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Module 9 Assessment #7: Solve and check the radical equation sqrt(5x + 4) + 6 = 4.",
                "steps": [
                    _mc_step(
                        "Isolate sqrt(5x + 4) on the left side and check whether a real root exists.",
                        ["0", "2", "4", "No real solution"],
                        "No real solution",
                        [
                            "Subtract 6 from both sides: sqrt(5x + 4) = -2.",
                            "A principal square root is never negative; squaring gives x = 0, which checks as sqrt(4) + 6 = 8 != 4 (extraneous). Hence there is no real solution.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd Module 6 & Module 9 Worked Practice: First evaluate the discriminant of 5x^2 - 3x = 2, then solve the radical equation sqrt(5a + 1) + 2 = 6.",
                "steps": [
                    _text_step(
                        "Step 1: Rewrite 5x^2 - 3x = 2 in standard form 5x^2 - 3x - 2 = 0 and compute D = (-3)^2 - 4(5)(-2).",
                        "49",
                        [
                            "Notice c = -2 once moved to the left side: (-3)^2 = 9 and -4(5)(-2) = +40.",
                            "9 + 40 = 49.",
                        ],
                    ),
                    _text_step(
                        "Step 2: In sqrt(5a + 1) + 2 = 6, subtract 2 to get sqrt(5a + 1) = 4, square both sides, and solve for a.",
                        "3",
                        [
                            "Squaring both sides gives 5a + 1 = 16.",
                            "Subtract 1 to get 5a = 15, then divide by 5: a = 3.",
                        ],
                    ),
                ],
            },
        ],
    },
    {
        "deped_code": "MAT10-T3-DP-W2",
        "skill_name": "Probability of Mutually Exclusive and Independent Events",
        "grade_level": 10,
        "term_number": 3,
        "module_order": 30,
        "slm_source": "CO_Q3_Mathematics 10_Module 30 (Mutually Exclusive Events) & Module 31 (Independent & Dependent Events)",
        "module_title": "Term 3 Module 1: Probability of Mutually Exclusive & Independent Events",
        "module_description": (
            "Compute probabilities of unions of mutually exclusive and inclusive events, and apply the "
            "Multiplication Rule for independent and dependent compound events."
        ),
        "note_title": "DepEd Lesson Guide: Mutually Exclusive and Independent Events",
        "note_markdown": """# Probability of Mutually Exclusive and Independent Events

> **Official DepEd Reference:** Grade 10 Three-Term BOW (`MAT10-T3-DP-W2`) — Adapted from *DepEd Central Office SLM Quarter 3 Module 30 (Mutually Exclusive and Not Mutually Exclusive Events)* and *Module 31 (Independent and Dependent Events)*.

## What I Need to Know
By the end of this lesson, you will be able to:
1. Distinguish **Mutually Exclusive** (disjoint) events from **Not Mutually Exclusive** (inclusive) events and apply the **Addition Rule** for $P(A \\text{ or } B)$.
2. Distinguish **Independent** events from **Dependent** events and apply the **Multiplication Rule** for $P(A \\text{ and } B)$.
3. Express compound probabilities accurately as fractions in simplest form or decimals.

---

## Core Probability Rules

### 1. Addition Rule ("$A \\text{ OR } B$" — Union of Events)
* **Mutually Exclusive Events** (cannot happen at the same time; $A \\cap B = \\emptyset$):
  $$P(A \\cup B) = P(A) + P(B)$$
  *Example:* Rolling a $4$ ($\\{4\\}$) or rolling a prime number ($\\{2, 3, 5\\}$) on a fair six-sided die. Since $\\{4\\} \\cap \\{2, 3, 5\\} = \\emptyset$:
  $$P(4 \\text{ or prime}) = \\frac{1}{6} + \\frac{3}{6} = \\frac{4}{6} = \\frac{2}{3}$$
* **Not Mutually Exclusive (Inclusive) Events** (can happen together; $A \\cap B \\neq \\emptyset$):
  $$P(A \\cup B) = P(A) + P(B) - P(A \\cap B)$$

### 2. Multiplication Rule ("$A \\text{ AND } B$" — Compound Sequential/Joint Events)
* **Independent Events** (occurrence of $A$ does **not** affect the probability of $B$, e.g., tossing a coin and rolling a die, or drawing **with replacement**):
  $$P(A \\cap B) = P(A) \\cdot P(B)$$
* **Dependent Events** (occurrence of $A$ changes the sample space for $B$, e.g., drawing two items **without replacement**):
  $$P(A \\cap B) = P(A) \\cdot P(B \\mid A)$$

---

## Step-by-Step Worked Examples (From DepEd Modules 30 & 31)

### Worked Example 1: Mutually Exclusive Selection (DepEd Module 30)
*A bag contains $8$ black pens, $7$ red pens, and $5$ blue pens ($20$ pens total). Kyra draws one pen at random. Find $P(\\text{red or blue})$.*
* Drawing a red pen and drawing a blue pen on a single draw are **mutually exclusive**:
  $$P(\\text{red or blue}) = \\frac{7}{20} + \\frac{5}{20} = \\frac{12}{20} = \\frac{3}{5}$$

### Worked Example 2: Independent Events (DepEd Module 31)
*A bag contains $5$ green marbles and $3$ red marbles ($8$ marbles total). One marble is picked at random, and a fair coin is tossed once. Find $P(\\text{green marble and Tail})$.*
* Picking a marble and tossing a coin do not affect each other (**independent**):
  * $P(\\text{Green}) = \\frac{5}{8}$
  * $P(\\text{Tail}) = \\frac{1}{2}$
  * $P(\\text{Green and Tail}) = \\frac{5}{8} \\times \\frac{1}{2} = \\frac{5}{16}$

---

## Key Takeaways
* Clue word **"OR"** (single trial, union of outcomes) $\\implies$ **Addition Rule** (subtract overlap if any!).
* Clue word **"AND / THEN"** (separate trials, joint occurrence) $\\implies$ **Multiplication Rule** (adjust the denominator if drawing *without replacement*!).
""",
        "poll_title": "Quick Concept Check: Mutually Exclusive vs. Independent",
        "poll_question": "When two cards are drawn one after another from a deck WITHOUT returning the first card, how are the two draws classified?",
        "poll_options": [
            "Dependent events, because removing the first card changes the remaining deck from 52 to 51 cards",
            "Independent events, because cards have 4 suits",
            "Mutually exclusive events with P(A and B) = P(A) + P(B)",
            "Impossible events with probability zero",
        ],
        "activity_title": "DepEd SLM Assessment Quiz: Mutually Exclusive & Independent Events",
        "quest_name": "DepEd G10 T3 Quiz: Mutually Exclusive & Independent Events",
        "shared_quest_name": "DepEd G10 T3: Mutually Exclusive Events",
        "problems": [
            {
                "text": "DepEd SLM Q3 Module 30 Assessment #2: Which of the following pairs of events are mutually exclusive when rolling a fair six-sided die once?",
                "steps": [
                    _mc_step(
                        "Find the pair of outcome sets that have NO numbers in common.",
                        [
                            "Getting a number less than 3 or a multiple of 3",
                            "Getting a factor of 4 or a number divisible by 2",
                            "Getting an odd number or a factor of 3",
                            "Getting a 2 or a prime number",
                        ],
                        "Getting a number less than 3 or a multiple of 3",
                        [
                            "Numbers less than 3 on a die are {1, 2}, while multiples of 3 are {3, 6}.",
                            "Since {1, 2} and {3, 6} have empty intersection, they cannot occur together and are mutually exclusive.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q3 Module 30 Assessment #5: Hermie rolled a fair six-sided die once. What is the probability that a 4 or a prime number turns up?",
                "steps": [
                    _mc_step(
                        "List the prime numbers on a die {2, 3, 5}, combine with {4}, and divide by 6.",
                        ["1/6", "1/3", "1/2", "2/3"],
                        "2/3",
                        [
                            "Event A = {4} (1 outcome) and Event B = prime numbers {2, 3, 5} (3 outcomes) are mutually exclusive.",
                            "P(4 or prime) = 1/6 + 3/6 = 4/6 = 2/3.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q3 Module 30 Assessment #10: A bag contains 8 black pens, 7 red pens, and 5 blue pens. Kyra draws one pen at random. What is the probability that the pen is either red or blue?",
                "steps": [
                    _mc_step(
                        "Compute (7 + 5) / (8 + 7 + 5) and simplify.",
                        ["2/5", "3/5", "13/20", "3/4"],
                        "3/5",
                        [
                            "There are 8 + 7 + 5 = 20 pens in total, and 7 + 5 = 12 pens are red or blue.",
                            "Simplify 12/20 by dividing numerator and denominator by 4 to get 3/5.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q3 Module 31 Assessment #9: Find the probability of getting a Tail and a prime number when tossing a fair coin once and rolling a fair six-sided die once.",
                "steps": [
                    _mc_step(
                        "Multiply P(Tail) = 1/2 by P(prime on die) = 3/6.",
                        ["1/4", "1/8", "1/10", "1/12"],
                        "1/4",
                        [
                            "Tossing a coin and rolling a die are independent events: P(Tail) = 1/2 and P(prime: 2, 3, or 5) = 3/6 = 1/2.",
                            "Multiply (1/2) * (1/2) = 1/4.",
                        ],
                    )
                ],
            },
            {
                "text": "DepEd SLM Q3 Module 31 Activity 5 #3: A bag contains 5 green marbles and 3 red marbles (8 marbles total). One marble is picked at random, and then a fair coin is tossed once.",
                "steps": [
                    _text_step(
                        "Step 1: What is the probability P(Green) of picking a green marble from the bag? Express in simplest fraction form.",
                        "5/8",
                        [
                            "There are 5 green marbles out of 5 + 3 = 8 total marbles.",
                            "P(Green) = 5/8.",
                        ],
                    ),
                    _text_step(
                        "Step 2: Multiply P(Green) by P(Tail) = 1/2 to find P(Green and Tail) in simplest fraction form.",
                        "5/16",
                        [
                            "Since the marble draw and coin toss are independent, compute (5/8) * (1/2).",
                            "(5 * 1) / (8 * 2) = 5/16.",
                        ],
                    ),
                ],
            },
        ],
    },
]


def starter_specs_for_grade(grade_level):
    """Return official DepEd 3-Term BOW starter module specs for a grade level (7-10)."""
    specs = [spec for spec in DEPED_STARTER_MODULES if spec["grade_level"] == grade_level]
    return sorted(specs, key=lambda s: (s["term_number"], s["module_order"]))


def _quest_has_history(quest):
    """Return True if a QuestLine has any recorded student attempts or BKT interactions."""
    return (
        QuestAttempt.objects.filter(quest=quest).exists()
        or Interaction.objects.filter(step__problem__quest=quest).exists()
    )


def _populate_quest_problems(quest, skill, problems_spec):
    """Replace a 0-history QuestLine's problems with the verified 5-problem DepEd SLM spec."""
    for prob_spec in problems_spec:
        for step_spec in prob_spec["steps"]:
            validated_pattern(step_spec["expected_regex"])

    quest.problems.all().delete()
    for prob_spec in problems_spec:
        problem = Problem.objects.create(
            quest=quest,
            text=prob_spec["text"],
            is_generated=False,
            diagram_type="none",
        )
        for step_idx, step_spec in enumerate(prob_spec["steps"], start=1):
            step = ScaffoldedStep.objects.create(
                problem=problem,
                skill=skill,
                step_order=step_idx,
                instruction=step_spec["instruction"],
                step_type=step_spec["step_type"],
                options=step_spec["options"],
                expected_regex=step_spec["expected_regex"],
                expected_display=step_spec["expected_display"],
                xp_reward=step_spec.get("xp_reward", 10),
            )
            for hint_idx, hint_text in enumerate(step_spec.get("hints", []), start=1):
                Hint.objects.create(
                    step=step,
                    hint_text=hint_text,
                    hint_order=hint_idx,
                    xp_cost=2 if hint_idx == 1 else 3,
                )


def ensure_shared_deped_quests(*, apply=True):
    """Ensure every official MAT* skill has a 5-problem shared Homework library QuestLine.

    Shared library quests have is_shared=True, created_by=None, assigned_class=None,
    and zero LessonItems linked so teachers can assign them freely as Homework without
    colliding with class-owned curriculum module activities.
    """
    summary = {
        "created": [],
        "upgraded": [],
        "preserved": [],
        "unshared_empty": [],
    }

    for spec in DEPED_STARTER_MODULES:
        skill = Skill.objects.filter(
            grade_level=spec["grade_level"],
            deped_code=spec["deped_code"],
        ).first()
        if skill is None:
            continue

        shared_candidates = list(
            QuestLine.objects.filter(
                skill=skill,
                is_shared=True,
                created_by__isnull=True,
                lesson_items__isnull=True,
            ).order_by("name")
        )

        # Unshare 0-problem empty shells (unplayable as homework) and unused 1-problem legacy placeholders
        active_candidates = []
        for candidate in shared_candidates:
            prob_count = candidate.problems.count()
            has_hist = _quest_has_history(candidate)
            has_assign = QuestAssignment.objects.filter(quest=candidate, is_active=True).exists()
            if (prob_count == 0 or (prob_count <= 1 and not has_hist and not has_assign)) and candidate.name != spec["shared_quest_name"]:
                summary["unshared_empty"].append(candidate.name)
                if apply:
                    candidate.is_shared = False
                    candidate.save(update_fields=["is_shared"])
                continue
            active_candidates.append(candidate)

        target_quest = next(
            (q for q in active_candidates if q.name == spec["shared_quest_name"]),
            None,
        )

        if target_quest is not None:
            prob_count = target_quest.problems.count()
            if prob_count >= len(spec["problems"]) or _quest_has_history(target_quest):
                summary["preserved"].append(target_quest.name)
            else:
                summary["upgraded"].append(target_quest.name)
                if apply:
                    _populate_quest_problems(target_quest, skill, spec["problems"])
            continue

        # No shared quest with spec["shared_quest_name"] yet: create one cleanly
        summary["created"].append(spec["shared_quest_name"])
        if apply:
            new_quest = QuestLine.objects.create(
                skill=skill,
                name=spec["shared_quest_name"],
                is_shared=True,
                created_by=None,
                assigned_class=None,
            )
            _populate_quest_problems(new_quest, skill, spec["problems"])

    return summary


def provision_starter_modules_for_class(
    classroom,
    *,
    clean_empty_placeholders=False,
    apply=True,
):
    """Idempotently provision official DepEd Term 1-3 starter modules for a Class.

    - Only provisions modules for official DepEd BOW skills (deped_code starting with
      MAT{grade}-) that exist in the database, keeping synthetic unit-test classes untouched.
    - Creates a class-dedicated QuestLine (is_shared=False, created_by=classroom.teacher,
      assigned_class=classroom) for each module's activity item so require_teacher_quest_access
      and require_quest_access succeed without cross-teacher conflicts.
    - Never mutates or deletes any module or quest with recorded student progress or attempts.
    """
    summary = {
        "class_id": str(classroom.id),
        "class_name": classroom.name,
        "grade_level": classroom.grade_level,
        "modules_created": [],
        "modules_updated": [],
        "items_created": 0,
        "quests_populated": 0,
        "empty_placeholders_removed": [],
    }

    if clean_empty_placeholders:
        for existing_mod in list(classroom.modules.all()):
            if existing_mod.items.count() > 0:
                continue
            has_progress = (
                LessonItemProgress.objects.filter(item__module=existing_mod).exists()
                or ModuleCompletion.objects.filter(module=existing_mod).exists()
                or QuestAttempt.objects.filter(item__module=existing_mod).exists()
            )
            if has_progress:
                continue
            summary["empty_placeholders_removed"].append(existing_mod.title)
            if apply:
                existing_mod.delete()

    specs = starter_specs_for_grade(classroom.grade_level)
    if not specs:
        return summary

    skills_by_code = {
        s.deped_code: s
        for s in Skill.objects.filter(
            grade_level=classroom.grade_level,
            deped_code__in=[sp["deped_code"] for sp in specs],
        )
    }
    if not skills_by_code:
        return summary

    def _run():
        for spec in specs:
            skill = skills_by_code.get(spec["deped_code"])
            if skill is None:
                continue

            module = LessonModule.objects.filter(
                class_ref=classroom,
                skill=skill,
                title=spec["module_title"],
            ).first()

            if module is None:
                summary["modules_created"].append(spec["module_title"])
                if not apply:
                    summary["items_created"] += 3
                    summary["quests_populated"] += 1
                    continue
                module = LessonModule.objects.create(
                    class_ref=classroom,
                    skill=skill,
                    title=spec["module_title"],
                    description=spec["module_description"],
                    order=spec["module_order"],
                    is_published=True,
                )
            else:
                changed_fields = []
                if not module.is_published:
                    module.is_published = True
                    changed_fields.append("is_published")
                if module.description != spec["module_description"]:
                    module.description = spec["module_description"]
                    changed_fields.append("description")
                if module.order != spec["module_order"]:
                    module.order = spec["module_order"]
                    changed_fields.append("order")
                if changed_fields:
                    summary["modules_updated"].append(spec["module_title"])
                    if apply:
                        module.save(update_fields=changed_fields)
                if not apply:
                    continue

            # 1. In-App Reading Lesson (type='note')
            note_payload = {
                "text": spec["note_markdown"],
                "deped_code": spec["deped_code"],
                "slm_source": spec["slm_source"],
            }
            note_item = module.items.filter(type="note", title=spec["note_title"]).first()
            if note_item is None:
                LessonItem.objects.create(
                    module=module,
                    type="note",
                    status="published",
                    title=spec["note_title"],
                    content=note_payload,
                    ai_generated=False,
                    order=1,
                )
                summary["items_created"] += 1
            else:
                note_updates = []
                if note_item.status != "published":
                    note_item.status = "published"
                    note_updates.append("status")
                if note_item.content != note_payload:
                    note_item.content = note_payload
                    note_updates.append("content")
                if note_item.order != 1:
                    note_item.order = 1
                    note_updates.append("order")
                if note_updates:
                    note_item.save(update_fields=note_updates)

            # 2. Formative Check-In Poll (type='poll')
            poll_payload = {
                "question": spec["poll_question"],
                "options": list(spec["poll_options"]),
            }
            poll_item = module.items.filter(type="poll", title=spec["poll_title"]).first()
            if poll_item is None:
                LessonItem.objects.create(
                    module=module,
                    type="poll",
                    status="published",
                    title=spec["poll_title"],
                    content=poll_payload,
                    ai_generated=False,
                    order=2,
                )
                summary["items_created"] += 1
            else:
                has_poll_responses = LessonItemProgress.objects.filter(
                    item=poll_item
                ).exclude(poll_choice__isnull=True).exists()
                poll_updates = []
                if poll_item.status != "published":
                    poll_item.status = "published"
                    poll_updates.append("status")
                if not has_poll_responses and poll_item.content != poll_payload:
                    poll_item.content = poll_payload
                    poll_updates.append("content")
                if poll_item.order != 2:
                    poll_item.order = 2
                    poll_updates.append("order")
                if poll_updates:
                    poll_item.save(update_fields=poll_updates)

            # 3. Class-Dedicated Official DepEd SLM Verified Quiz (type='activity')
            activity_item = module.items.filter(type="activity", title=spec["activity_title"]).first()
            if activity_item is None:
                quest = QuestLine.objects.create(
                    skill=skill,
                    name=spec["quest_name"],
                    is_shared=False,
                    created_by=classroom.teacher,
                    assigned_class=classroom,
                )
                _populate_quest_problems(quest, skill, spec["problems"])
                summary["quests_populated"] += 1
                LessonItem.objects.create(
                    module=module,
                    type="activity",
                    status="published",
                    title=spec["activity_title"],
                    content={},
                    ai_generated=False,
                    quest=quest,
                    order=3,
                )
                summary["items_created"] += 1
            else:
                quest = activity_item.quest
                need_dedicated_quest = (
                    quest is None
                    or quest.is_shared
                    or quest.assigned_class_id != classroom.id
                    or quest.created_by_id != classroom.teacher_id
                    or quest.lesson_items.exclude(pk=activity_item.pk).exists()
                )
                if need_dedicated_quest and (quest is None or not _quest_has_history(quest)):
                    quest = QuestLine.objects.create(
                        skill=skill,
                        name=spec["quest_name"],
                        is_shared=False,
                        created_by=classroom.teacher,
                        assigned_class=classroom,
                    )
                    _populate_quest_problems(quest, skill, spec["problems"])
                    summary["quests_populated"] += 1
                    activity_item.quest = quest
                    activity_item.status = "published"
                    activity_item.order = 3
                    activity_item.save(update_fields=["quest", "status", "order"])
                elif quest is not None and quest.problems.count() < len(spec["problems"]) and not _quest_has_history(quest):
                    _populate_quest_problems(quest, skill, spec["problems"])
                    summary["quests_populated"] += 1
                    if activity_item.status != "published" or activity_item.order != 3:
                        activity_item.status = "published"
                        activity_item.order = 3
                        activity_item.save(update_fields=["status", "order"])

    if apply:
        with transaction.atomic():
            _run()
    else:
        _run()

    return summary
