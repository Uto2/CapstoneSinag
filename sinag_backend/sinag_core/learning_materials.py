"""Verified DepEd Mathematics Learning Material PDF Registry (Grades 7–10).

Associates verified DepEd PDF files on disk with inventory-listed lessons
(`curriculum_inventory.py`), prioritizing DepEd NCR Unified Supplementary
Learning Materials (USLeM / SLeM), DepEd Self-Learning Modules (SLMs), and
official DepEd Revised K to 10 (MATATAG) Lesson Exemplars and Learning Activity
Sheets from the DepEd LR Portal so all 115 inventory lessons across Grades 7–10
have verified DepEd reference materials.

Invariants enforced:
1. Only actual verified DepEd learning materials sourced from the DepEd LR
   Portal (USLeM/SLeM, DepEd SLMs, and MATATAG Lesson Exemplars / Activity
   Sheets) are attached — never generated lecture notes exported as PDF.
2. Any lesson whose PDF is absent or unattached honestly reports
   `available=False` and `"PDF not yet available."`.
3. Multiple lessons may reference the same verified PDF document at different
   assigned `start_page` values without duplicating files.
4. Original source grade, quarter, title, source link, relevant pages, and
   DepEd attribution are preserved separately from SINAG's grade/term assignment.
"""
import hashlib
from pathlib import Path
from django.conf import settings


MATERIAL_CATEGORY_LABEL = "Unified Supplementary Learning Material"
PDF_AVAILABLE_LABEL = "PDF • Available to read"
PDF_UNAVAILABLE_LABEL = "PDF not yet available."

LEARNING_MATERIALS_ROOT = Path(settings.BASE_DIR) / "learning_materials"
REPO_ROOT = Path(settings.BASE_DIR).parent

DEPED_USLEM_EDITION = "DepEd NCR Unified Supplementary Learning Material (USLeM / SLeM)"
DEPED_NCR_ISSUER = "Department of Education (DepEd) — National Capital Region (NCR)"
DEPED_SLM_EDITION = "DepEd Self-Learning Module (Verified Teaching Module — DepEd LR Portal)"
DEPED_MATATAG_LE_EDITION = "DepEd Revised K to 10 (MATATAG) Lesson Exemplar — DepEd LR Portal"
DEPED_MATATAG_LAS_EDITION = "DepEd Revised K to 10 (MATATAG) Learning Activity Sheet — DepEd LR Portal"
DEPED_BLR_ISSUER = "Department of Education (DepEd) — Bureau of Learning Resources (BLR)"
DEPED_LR_PORTAL_URL = (
    "https://sites.google.com/deped.gov.ph/deped-lrportal/subjects/grade-7-10/mathematics"
)


def _doc(
    document_id,
    filename,
    *,
    original_title,
    original_grade,
    original_quarter,
    page_count,
    size_bytes,
    sha256,
    issuer=DEPED_NCR_ISSUER,
    edition=DEPED_USLEM_EDITION,
    source_url=DEPED_LR_PORTAL_URL,
    explanation_summary="",
    subdir="grade7",
):
    return {
        "document_id": document_id,
        "relative_path": f"{subdir}/{filename}",
        "fallback_repo_path": None,
        "download_filename": filename,
        "original_title": original_title,
        "original_grade": original_grade,
        "original_quarter": original_quarter,
        "original_edition": edition,
        "issuer": issuer,
        "source_url": source_url,
        "explanation_summary": explanation_summary,
        "page_count": page_count,
        "size_bytes": size_bytes,
        "sha256": sha256,
    }


# Verified DepEd USLeM / SLeM PDF documents available on disk.
VERIFIED_PDF_DOCUMENTS = {
    # -------------------------------------------------------------------------
    # GRADE 7 VERIFIED USLeM / SLeM PDFs (19 Documents)
    # -------------------------------------------------------------------------
    "uslem-g7-q3-wk5-polygons": _doc(
        "uslem-g7-q3-wk5-polygons",
        "USLeM_Gr7_Q3_Wk5_Classifying_Polygons.pdf",
        original_title="USLeM-Gr7_Q3_Wk5: Classifying Polygons",
        original_grade=7,
        original_quarter="Quarter 3 (Week 5)",
        page_count=10,
        size_bytes=653880,
        sha256="fb2f110f6b7698c44b6e2e78f12368f0504411bee3f9bd897567acee399fb7a1",
        issuer="Department of Education (DepEd) NCR — Division of City Schools, Manila",
    ),
    "uslem-g7-q3-wk2-angles": _doc(
        "uslem-g7-q3-wk2-angles",
        "USLeM_Gr7_Q3_Wk2_Angles_and_Lines.pdf",
        original_title="USLeM-Gr7_Q3_Wk2: Angles and Lines",
        original_grade=7,
        original_quarter="Quarter 3 (Week 2)",
        page_count=11,
        size_bytes=728550,
        sha256="157b74c90e875d97a921d4ce62e0c77316c5cabcaf02b9ff770842ad5ea076f8",
        issuer="Department of Education (DepEd) NCR — Division of City Schools, Manila",
    ),
    "uslem-g7-q3-wk3-parallel-lines": _doc(
        "uslem-g7-q3-wk3-parallel-lines",
        "USLeM_Gr7_Q3_Wk3_Parallel_Lines.pdf",
        original_title="USLeM-Gr7_Q3_Wk3: Parallel Lines Cut by a Transversal",
        original_grade=7,
        original_quarter="Quarter 3 (Week 3)",
        page_count=11,
        size_bytes=787940,
        sha256="2e6d9d641581154f8a382d5191c6693a1ced937f2f8c486271951bc447a03491",
        issuer="Department of Education (DepEd) NCR — Division of City Schools, Manila",
    ),
    "uslem-g7-q3-wk6-polygon-angles": _doc(
        "uslem-g7-q3-wk6-polygon-angles",
        "USLeM_Gr7_Q3_Wk6_Angle_Measures_of_Polygons.pdf",
        original_title="USLeM-Gr7_Q3_Wk6: Angle Measures of Polygons",
        original_grade=7,
        original_quarter="Quarter 3 (Week 6)",
        page_count=8,
        size_bytes=472870,
        sha256="918452b8d56dd7b633405db948efc8f3d3e6688be8ef074afe4daeda5a16891c",
        issuer="Department of Education (DepEd) NCR — Division of City Schools, Manila",
    ),
    "slem-g6-q2-wk4-percentages": _doc(
        "slem-g6-q2-wk4-percentages",
        "SLeM_Gr6_Q2_Wk4_Percentages.pdf",
        original_title="MATH-6-Q2-W4 (SLeM): Solving Percent Problems (Increase/Decrease, Discounts, Commission, Sales Tax & Simple Interest)",
        original_grade=6,
        original_quarter="Quarter 2 (Week 4)",
        page_count=10,
        size_bytes=737330,
        sha256="d3a2a95a85ac28a3c2e43bd5148fa6ee8d8284b0ab02a6711cce88bbf4136284",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
    ),
    "slem-g7-q1-wk4-rational-forms": _doc(
        "slem-g7-q1-wk4-rational-forms",
        "SLeM_Gr7_Q1_Wk4_Rational_Numbers_Forms.pdf",
        original_title="G7-Q1-W4-MATH-SLEM: Properties of Operations on Integers & Expressing Rational Numbers (Fraction and Decimal Forms)",
        original_grade=7,
        original_quarter="Quarter 1 (Week 4)",
        page_count=10,
        size_bytes=426100,
        sha256="41e717f81feed74ada05c7ff2daec612ae842c97cf7d9f8d6e0f15a6933884ec",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
    ),
    "slem-g7-q1-wk5-rational-ops": _doc(
        "slem-g7-q1-wk5-rational-ops",
        "SLeM_Gr7_Q1_Wk5_Operations_on_Rational_Numbers.pdf",
        original_title="G7-Q1-W5-MATH-SLEM: Operations on Rational Numbers",
        original_grade=7,
        original_quarter="Quarter 1 (Week 5)",
        page_count=10,
        size_bytes=611458,
        sha256="65911e42dabd77ed2fcb144f0e5efd81882939e5f26b8021b19d0b12a68cb96c",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
    ),
    "slem-g7-q1-wk6-roots-irrational": _doc(
        "slem-g7-q1-wk6-roots-irrational",
        "SLeM_Gr7_Q1_Wk6_Principal_Roots_Irrational.pdf",
        original_title="G7-Q1-W6-MATH-SLEM: Principal Roots and Irrational Numbers",
        original_grade=7,
        original_quarter="Quarter 1 (Week 6)",
        page_count=10,
        size_bytes=249699,
        sha256="c7cab8d8e937c409d0a3d3b60e8042c763a29c5b575293605e9e52b56809dcb2",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
    ),
    "slem-g7-q2-wk1-approx-measure": _doc(
        "slem-g7-q2-wk1-approx-measure",
        "SLeM_Gr7_Q2_Wk1_Measurement_Approximation.pdf",
        original_title="MATH-7-Q2-W1 (SLeM): Measurement — Approximating Measures",
        original_grade=7,
        original_quarter="Quarter 2 (Week 1)",
        page_count=10,
        size_bytes=691187,
        sha256="98dc8585982236ad6527f5e41f3e611744bc47ebdce104a709f323649a64a93d",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
    ),
    "slem-g7-q2-wk2-unit-conversion": _doc(
        "slem-g7-q2-wk2-unit-conversion",
        "SLeM_Gr7_Q2_Wk2_Measurement_Unit_Conversion.pdf",
        original_title="MATH-7-Q2-W2 (SLeM): Measurement — Conversion of Units (Metric and English Systems)",
        original_grade=7,
        original_quarter="Quarter 2 (Week 2)",
        page_count=10,
        size_bytes=669025,
        sha256="ddccb59afd4190147cb4f1a2541d730b4562a485247a14431f8423138e3d0f82",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
    ),
    "slem-g7-q1-wk1-sets": _doc(
        "slem-g7-q1-wk1-sets",
        "SLeM_Gr7_Q1_Wk1_Sets_Subsets_Operations.pdf",
        original_title="G7-Q1-W1-MATH-SLEM: Well-Defined Sets, Subsets, Universal Sets, Union & Intersection",
        original_grade=7,
        original_quarter="Quarter 1 (Week 1)",
        page_count=10,
        size_bytes=360261,
        sha256="c29bda21fa175a289570afcced3e8110d7cfde409a48cfe11c753b4f5447e17c",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
    ),
    "uslem-g7-q4-wk2-data-sampling": _doc(
        "uslem-g7-q4-wk2-data-sampling",
        "USLeM_Gr7_Q4_Wk2_Gathering_Data_Sampling.pdf",
        original_title="Q4 Math 7 USLeM Wk2: Gathering Statistical Data and Sampling Techniques",
        original_grade=7,
        original_quarter="Quarter 4 (Week 2)",
        page_count=10,
        size_bytes=251779,
        sha256="59d7dedb339ba604aaeff1656ea7ae4e94516b11f67377c8356b3c5d500625ca",
    ),
    "uslem-g7-q4-wk3-frequency-table": _doc(
        "uslem-g7-q4-wk3-frequency-table",
        "USLeM_Gr7_Q4_Wk3_Frequency_Distribution_Table.pdf",
        original_title="Q4 Math 7 USLeM Wk3: Organizing and Presenting Data Using Frequency Table",
        original_grade=7,
        original_quarter="Quarter 4 (Week 3)",
        page_count=10,
        size_bytes=278267,
        sha256="c3b4da3daccc7bd13a38d792c8388e471c1ae49984ea6f2f42f04c9e07967447",
    ),
    "uslem-g7-q4-wk4-5-graphs": _doc(
        "uslem-g7-q4-wk4-5-graphs",
        "USLeM_Gr7_Q4_Wk4_5_Statistical_Graphs.pdf",
        original_title="Q4 Math 7 USLeM Wk4-5: Using Appropriate Graphs (Pie, Bar, Line, Histogram & Ogive)",
        original_grade=7,
        original_quarter="Quarter 4 (Weeks 4–5)",
        page_count=10,
        size_bytes=549847,
        sha256="e3b96c510b069e39958bafd9b869480f541bad3e3dce8a2c8621e24d174920c3",
    ),
    "slem-g7-q1-wk3-integers": _doc(
        "slem-g7-q1-wk3-integers",
        "SLeM_Gr7_Q1_Wk3_Absolute_Value_Integers.pdf",
        original_title="G7-Q1-W3-MATH-SLEM: Absolute Value on a Number Line and Operations on Integers",
        original_grade=7,
        original_quarter="Quarter 1 (Week 3)",
        page_count=10,
        size_bytes=372348,
        sha256="42b9efe7fe8c728803570721c496a5bc7181a6219c3c231e76f117d1063c2a32",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
    ),
    "slem-g7-q2-wk4-algebraic-expr": _doc(
        "slem-g7-q2-wk4-algebraic-expr",
        "SLeM_Gr7_Q2_Wk4_Evaluating_Algebraic_Expressions.pdf",
        original_title="MATH-7-Q2-W4 (SLeM): Evaluating Algebraic Expressions",
        original_grade=7,
        original_quarter="Quarter 2 (Week 4)",
        page_count=10,
        size_bytes=562847,
        sha256="f2a193bff5f0d01f7e84cd0888a44633d077a3573ab1d1bc9f95238ce5eb13be",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
    ),
    "slem-g7-q2-wk3-translating-phrases": _doc(
        "slem-g7-q2-wk3-translating-phrases",
        "SLeM_Gr7_Q2_Wk3_Translating_Phrases_Equations.pdf",
        original_title="MATH-7-Q2-W3 (SLeM): Translating English Phrases and Sentences into Algebraic Expressions",
        original_grade=7,
        original_quarter="Quarter 2 (Week 3)",
        page_count=10,
        size_bytes=565297,
        sha256="4b2e3dc72abadf586bc4594fec7c63c48c81f4d095be84c5b1c889a7cb9dfda6",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
    ),
    "slem-g7-q2-wk7-linear-equations": _doc(
        "slem-g7-q2-wk7-linear-equations",
        "SLeM_Gr7_Q2_Wk7_Linear_Equations_Inequalities.pdf",
        original_title="MATH-7-Q2-W7 (SLeM): Linear Equations and Inequalities in One Variable",
        original_grade=7,
        original_quarter="Quarter 2 (Week 7)",
        page_count=10,
        size_bytes=506733,
        sha256="e39d7fa850dc4492978728f28d1ab032699ca9547b3cc1d14da359d203c22b69",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
    ),
    "slem-g7-q2-wk8-solving-inequalities": _doc(
        "slem-g7-q2-wk8-solving-inequalities",
        "SLeM_Gr7_Q2_Wk8_Solving_Linear_Equations_Inequalities.pdf",
        original_title="MATH-7-Q2-W8 (SLeM): Solving Linear Equations and Inequalities in One Variable",
        original_grade=7,
        original_quarter="Quarter 2 (Week 8)",
        page_count=10,
        size_bytes=807355,
        sha256="6f438b710b146183daf03ac58266d6a95b4900f8995c8078cee3fb9df5970ef9",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
    ),

    # -------------------------------------------------------------------------
    # GRADE 8 VERIFIED USLeM / SLeM PDFs (10 Documents)
    # -------------------------------------------------------------------------
    "uslem-g7-q4-wk6a-central-tendency": _doc(
        "uslem-g7-q4-wk6a-central-tendency",
        "USLeM_Gr7_Q4_Wk6a_Central_Tendency.pdf",
        original_title="Q4 Math 7 USLeM Wk6a: Measures of Central Tendency (Mean, Median & Mode)",
        original_grade=7,
        original_quarter="Quarter 4 (Week 6)",
        page_count=10,
        size_bytes=291092,
        sha256="b72873e8a083062b38f851c5002ae80b7267ef268a233f966b43bb89a9ac288e",
        subdir="grade8",
    ),
    "slem-g7-q2-wk5-exponents-polynomials": _doc(
        "slem-g7-q2-wk5-exponents-polynomials",
        "SLeM_Gr7_Q2_Wk5_Laws_of_Exponents_Polynomials.pdf",
        original_title="MATH-7-Q2-W5 (SLeM): Laws of Exponents, and Multiplication and Division of Polynomials",
        original_grade=7,
        original_quarter="Quarter 2 (Week 5)",
        page_count=10,
        size_bytes=590567,
        sha256="44b6ae9a9d87ca77f6353e5f63b73aca0859a69868a7f75fe9ca99cba72820c8",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade8",
    ),
    "slem-g8-q1-wk1-factoring-polynomials": _doc(
        "slem-g8-q1-wk1-factoring-polynomials",
        "SLeM_Gr8_Q1_Wk1_Factoring_Polynomials.pdf",
        original_title="G8-Q1-W1-MATH-SLEM: Factoring Polynomials Completely",
        original_grade=8,
        original_quarter="Quarter 1 (Week 1)",
        page_count=10,
        size_bytes=314950,
        sha256="c477dba8408f465b56a6914c2e135013388754069df3017cfcc520fa8ae30b74",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade8",
    ),
    "slem-g8-q1-wk2-problems-factoring": _doc(
        "slem-g8-q1-wk2-problems-factoring",
        "SLeM_Gr8_Q1_Wk2_Problems_Factoring_Polynomials.pdf",
        original_title="G8-Q1-W2-MATH-SLEM: Solving Problems Involving Factors of Polynomials",
        original_grade=8,
        original_quarter="Quarter 1 (Week 2)",
        page_count=10,
        size_bytes=299944,
        sha256="619d37fdea00f8d72046426b4db8ef1d24c1f43ddce58a1224301a283cb25be6",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade8",
    ),
    "slem-g8-q1-wk3-rational-expressions": _doc(
        "slem-g8-q1-wk3-rational-expressions",
        "SLeM_Gr8_Q1_Wk3_Rational_Algebraic_Expressions.pdf",
        original_title="G8-Q1-W3-MATH-SLEM: Rational Algebraic Expressions",
        original_grade=8,
        original_quarter="Quarter 1 (Week 3)",
        page_count=10,
        size_bytes=451657,
        sha256="015cf1c8f9cf92b7ccadc908909517dc033e80b7bf19d218b9cf00870100ff0e",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade8",
    ),
    "slem-g8-q1-wk5-coordinate-system": _doc(
        "slem-g8-q1-wk5-coordinate-system",
        "SLeM_Gr8_Q1_Wk5_Rectangular_Coordinate_System.pdf",
        original_title="G8-Q1-W5-MATH-SLEM: Rectangular Coordinate Systems and Its Uses",
        original_grade=8,
        original_quarter="Quarter 1 (Week 5)",
        page_count=10,
        size_bytes=380050,
        sha256="ece36fec845fbd163590dc31f803c1bf87258e3222b2a614fd7bdf3c433db1be",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade8",
    ),
    "slem-g8-q1-wk6-linear-equations-graphing": _doc(
        "slem-g8-q1-wk6-linear-equations-graphing",
        "SLeM_Gr8_Q1_Wk6_Linear_Equations_Graphing.pdf",
        original_title="G8-Q1-W6-MATH-SLEM: Linear Equations (ax + by = c to y = mx + b) & Graphing",
        original_grade=8,
        original_quarter="Quarter 1 (Week 6)",
        page_count=10,
        size_bytes=676747,
        sha256="0c33ecb00349e25d6c5ea9ad80962a265fe5348066b38ac93e7f7f8f4516e741",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade8",
    ),
    "slem-g8-q1-wk7-equations-of-line": _doc(
        "slem-g8-q1-wk7-equations-of-line",
        "SLeM_Gr8_Q1_Wk7_Equations_of_the_Line.pdf",
        original_title="G8-Q1-W7-MATH-SLEM: Equations of the Line",
        original_grade=8,
        original_quarter="Quarter 1 (Week 7)",
        page_count=10,
        size_bytes=461253,
        sha256="0f0783996a17936ebf60c117d1ee062a71540cf717a950043462c0a513041436",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade8",
    ),
    "slem-g8-q1-wk8-systems-linear-equations": _doc(
        "slem-g8-q1-wk8-systems-linear-equations",
        "SLeM_Gr8_Q1_Wk8_Systems_of_Linear_Equations.pdf",
        original_title="G8-Q1-W8-MATH-SLEM: Systems of Linear Equations in Two Variables",
        original_grade=8,
        original_quarter="Quarter 1 (Week 8)",
        page_count=10,
        size_bytes=1155020,
        sha256="8186148115df6be14f1e53a2e024cf016db5a48d58917b136375bffd99625fc6",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade8",
    ),
    "slem-g8-q2-wk1-linear-inequalities-2var": _doc(
        "slem-g8-q2-wk1-linear-inequalities-2var",
        "SLeM_Gr8_Q2_Wk1_Linear_Inequalities_Two_Variables.pdf",
        original_title="MATH-8-Q2-W1 (SLeM): Linear Inequalities in Two Variables",
        original_grade=8,
        original_quarter="Quarter 2 (Week 1)",
        page_count=10,
        size_bytes=816764,
        sha256="7544debb8f77ca3c7ba0ed5c9e09757417cc8f169169688136f250a7a7b4ec72",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade8",
    ),

    # -------------------------------------------------------------------------
    # GRADE 9 VERIFIED USLeM / SLeM PDFs (9 Documents)
    # -------------------------------------------------------------------------
    "uslem-g7-q3-wk4-geometric-constructions": _doc(
        "uslem-g7-q3-wk4-geometric-constructions",
        "USLeM_Gr7_Q3_Wk4_Geometric_Constructions.pdf",
        original_title="USLeM-Gr7_Q3_Wk4: Geometric Constructions Using Straightedge and Compass",
        original_grade=7,
        original_quarter="Quarter 3 (Week 4)",
        page_count=13,
        size_bytes=1011035,
        sha256="b5b60b5e70c81878c5965f5ef598e269efd005869cc9d10e0bb57f208fc0ade9",
        issuer="Department of Education (DepEd) NCR — Division of City Schools, Manila",
        subdir="grade9",
    ),
    "slem-g8-q2-wk3-relations-functions": _doc(
        "slem-g8-q2-wk3-relations-functions",
        "SLeM_Gr8_Q2_Wk3_Relations_and_Functions.pdf",
        original_title="MATH-8-Q2-W3 (SLeM): Relations and Functions",
        original_grade=8,
        original_quarter="Quarter 2 (Week 3)",
        page_count=10,
        size_bytes=651522,
        sha256="e9c49180002fe3f8b7c85b0158c49071b2fe811a9da75f152dadebfe6d648142",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade9",
    ),
    "slem-g8-q2-wk4-linear-functions": _doc(
        "slem-g8-q2-wk4-linear-functions",
        "SLeM_Gr8_Q2_Wk4_Linear_Functions_Domain_Range.pdf",
        original_title="MATH-8-Q2-W4 (SLeM): Domain and Range of a Function & Linear Functions",
        original_grade=8,
        original_quarter="Quarter 2 (Week 4)",
        page_count=10,
        size_bytes=975051,
        sha256="2809d73a4a8b3e786fbc9577c435f9e010ac68b3a75c78602c51555fc5bfc81a",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade9",
    ),
    "slem-g9-q1-wk1-quadratic-equations": _doc(
        "slem-g9-q1-wk1-quadratic-equations",
        "SLeM_Gr9_Q1_Wk1_Quadratic_Equations.pdf",
        original_title="G9-Q1-W1-MATH-SLEM: Illustrations of Quadratic Equations",
        original_grade=9,
        original_quarter="Quarter 1 (Week 1)",
        page_count=10,
        size_bytes=589733,
        sha256="9c3682662bb2b56211f38a465b0ce3cf22f589b0da67e1c14cac7f3077c3902f",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade9",
    ),
    "slem-g9-q1-wk2-solving-quadratics": _doc(
        "slem-g9-q1-wk2-solving-quadratics",
        "SLeM_Gr9_Q1_Wk2_Solving_Quadratic_Equations.pdf",
        original_title="G9-Q1-W2-MATH-SLEM: Solving Quadratic Equations",
        original_grade=9,
        original_quarter="Quarter 1 (Week 2)",
        page_count=10,
        size_bytes=631679,
        sha256="abddf0492fc458d1fe2c13200d13e5403489278956069e25955238577b71f06c",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade9",
    ),
    "slem-g9-q1-wk4-transformable-quadratics": _doc(
        "slem-g9-q1-wk4-transformable-quadratics",
        "SLeM_Gr9_Q1_Wk4_Transformable_Quadratic_Problems.pdf",
        original_title="G9-Q1-W4-MATH-SLEM: Equations Transformable to Quadratic Equations & Word Problems",
        original_grade=9,
        original_quarter="Quarter 1 (Week 4)",
        page_count=10,
        size_bytes=536069,
        sha256="6cda00afd1a27cf80d6b6ab1ce6bdcbdf87b264ec6c59ce68304832cc2ebbe27",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade9",
    ),
    "uslem-g7-q4-wk8-statistical-analysis": _doc(
        "uslem-g7-q4-wk8-statistical-analysis",
        "USLeM_Gr7_Q4_Wk8_Analyzing_Statistical_Data.pdf",
        original_title="Q4 Math 7 USLeM Wk8: Analyzing and Interpreting Statistical Data",
        original_grade=7,
        original_quarter="Quarter 4 (Week 8)",
        page_count=10,
        size_bytes=371151,
        sha256="2b6b4c773e2c26368091d0bf265fcb3e570516e83233e2136f5e2bbd4a1478c4",
        subdir="grade9",
    ),
    "uslem-g9-q3-wk8-triangle-similarity": _doc(
        "uslem-g9-q3-wk8-triangle-similarity",
        "USLeM_Gr9_Q3_Wk8_Triangle_Similarity.pdf",
        original_title="Math 9 USLeM Q3 Wk8: Triangle Similarity Theorems & Problem Solving",
        original_grade=9,
        original_quarter="Quarter 3 (Week 8)",
        page_count=9,
        size_bytes=495969,
        sha256="bfcbf330d654acb6ee15015226886353d19edc07d0adfe222f2190d90340e929",
        subdir="grade9",
    ),
    "slem-g9-q2-wk1-variations": _doc(
        "slem-g9-q2-wk1-variations",
        "SLeM_Gr9_Q2_Wk1_Variations.pdf",
        original_title="MATH-9-Q2-W1 (SLeM): Direct, Inverse, Joint and Combined Variations",
        original_grade=9,
        original_quarter="Quarter 2 (Week 1)",
        page_count=10,
        size_bytes=583702,
        sha256="a54440604717700c4899749741e35246e0d7e9831dbb8a0b72bf9294fae6f9ee",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade9",
    ),

    # -------------------------------------------------------------------------
    # GRADE 10 VERIFIED USLeM / SLeM PDFs (9 Documents)
    # -------------------------------------------------------------------------
    "slem-g9-q1-wk5-quadratic-inequalities": _doc(
        "slem-g9-q1-wk5-quadratic-inequalities",
        "SLeM_Gr9_Q1_Wk5_Quadratic_Inequalities.pdf",
        original_title="G9-Q1-W5-MATH-SLEM: Quadratic Inequalities",
        original_grade=9,
        original_quarter="Quarter 1 (Week 5)",
        page_count=10,
        size_bytes=585044,
        sha256="49847367928978eae505c6ba03591efdde1446ba6fe2d9b53aca94f3a4256b49",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade10",
    ),
    "uslem-g10-q4-wk6-7-position-research": _doc(
        "uslem-g10-q4-wk6-7-position-research",
        "USLeM_Gr10_Q4_Wk6_7_Measures_of_Position_Research.pdf",
        original_title="Q4 Math 10 USLeM Wk6–7: Measures of Position & Statistical Mini-Research",
        original_grade=10,
        original_quarter="Quarter 4 (Weeks 6–7)",
        page_count=10,
        size_bytes=328345,
        sha256="bb7392bf8991d1dc8085385c9d3e795604618fa3638f8a319bdf46ce5e2820fa",
        subdir="grade10",
    ),
    "uslem-g10-q4-wk8-9-position-analysis": _doc(
        "uslem-g10-q4-wk8-9-position-analysis",
        "USLeM_Gr10_Q4_Wk8_9_Measures_of_Position_Analysis.pdf",
        original_title="Q4 Math 10 USLeM Wk8–9: Measures of Position (Quartiles, Deciles & Percentiles) & Data Analysis",
        original_grade=10,
        original_quarter="Quarter 4 (Weeks 8–9)",
        page_count=10,
        size_bytes=368840,
        sha256="98afa337bae5339d9db512579c2a0f65aef5bdb6f057f47edc39e5cfeb9a681b",
        subdir="grade10",
    ),
    "slem-g9-q1-wk3-discriminant-roots": _doc(
        "slem-g9-q1-wk3-discriminant-roots",
        "SLeM_Gr9_Q1_Wk3_Discriminant_Roots.pdf",
        original_title="G9-Q1-W3-MATH-SLEM: The Nature, Sum and Product of the Roots of a Quadratic Equation",
        original_grade=9,
        original_quarter="Quarter 1 (Week 3)",
        page_count=10,
        size_bytes=551601,
        sha256="6121372b503f1052c260f450e9f6b8801fcf54495a96926cdd894e9e71be500f",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade10",
    ),
    "slem-g9-q2-wk8-radical-equations": _doc(
        "slem-g9-q2-wk8-radical-equations",
        "SLeM_Gr9_Q2_Wk8_Solving_Radical_Equations.pdf",
        original_title="MATH-9-Q2-W8 (SLeM): Solving Equations Involving Radicals",
        original_grade=9,
        original_quarter="Quarter 2 (Week 8)",
        page_count=10,
        size_bytes=604891,
        sha256="a6784325407d00e2e3170155b5068651a5efbfd9a00ba95d1dcb6f6506112874",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade10",
    ),
    "slem-g9-q1-wk8-quadratic-function": _doc(
        "slem-g9-q1-wk8-quadratic-function",
        "SLeM_Gr9_Q1_Wk8_Finding_Quadratic_Function.pdf",
        original_title="G9-Q1-W8-MATH-SLEM: Finding the Equation of a Quadratic Function",
        original_grade=9,
        original_quarter="Quarter 1 (Week 8)",
        page_count=10,
        size_bytes=670615,
        sha256="c949a4e47e37333f88baa821179189740a4e266a449032c359cc3b6d74c7f6cf",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade10",
    ),
    "slem-g10-q2-wk8-equation-of-circle": _doc(
        "slem-g10-q2-wk8-equation-of-circle",
        "SLeM_Gr10_Q2_Wk8_Equation_of_a_Circle.pdf",
        original_title="MATH-10-Q2-W8 (SLeM): The Equation of a Circle",
        original_grade=10,
        original_quarter="Quarter 2 (Week 8)",
        page_count=10,
        size_bytes=624813,
        sha256="e188d2ea99bf4bdba8fc24240fb17c05f43968c1eccc5faecea5af29af1cacbe",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade10",
    ),
    "slem-g10-q2-wk4-arcs-inscribed-angles": _doc(
        "slem-g10-q2-wk4-arcs-inscribed-angles",
        "SLeM_Gr10_Q2_Wk4_Arcs_and_Inscribed_Angles.pdf",
        original_title="MATH-10-Q2-W4 (SLeM): Arcs and Inscribed Angles",
        original_grade=10,
        original_quarter="Quarter 2 (Week 4)",
        page_count=10,
        size_bytes=602003,
        sha256="dbc3d864f9d5e89d91ee52fe519a166a14d48cc7d107256b193a1d488e7b6a95",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade10",
    ),
    "slem-g10-q2-wk5-tangents-secants": _doc(
        "slem-g10-q2-wk5-tangents-secants",
        "SLeM_Gr10_Q2_Wk5_Tangents_and_Secants_Circle.pdf",
        original_title="MATH-10-Q2-W5 (SLeM): Tangents, Secants, Segments and Sectors of a Circle",
        original_grade=10,
        original_quarter="Quarter 2 (Week 5)",
        page_count=10,
        size_bytes=621313,
        sha256="1724269a83478a85090c3639656808cc01f77046891c3d05eb1aac3b5884ee73",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        subdir="grade10",
    ),

    # -------------------------------------------------------------------------
    # VERIFIED DEPED TEACHING MODULES FILLING REMAINING TOPICS (21 Documents)
    # Every file verified to include concept explanations, worked examples, and
    # step-by-step solutions from the DepEd LR Portal (zero LAS / test-only sheets).
    # -------------------------------------------------------------------------
    "deped-g6-q4-mod2-volumes": _doc(
        "deped-g6-q4-mod2-volumes",
        "DepEd_Gr6_Q4_Mod2_Volumes_of_Solids.pdf",
        original_title="CO_Q4_Mathematics 6_Module 2: Finding the Volume of Cylinders, Pyramids, Cones, and Spheres",
        original_grade=6,
        original_quarter="Quarter 4 (Module 2)",
        page_count=26,
        size_bytes=1879813,
        sha256="e48e0d53dd92c433c0c054667751b5693cace209692e970c1730548174b3edff",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1qKUd0vfS28qIoY3sydHTaOb93sPIGV1P",
        explanation_summary=(
            "Explains how to calculate the volume of cylinders, rectangular/square pyramids, "
            "cones, and spheres with step-by-step worked examples and word problems."
        ),
        subdir="grade7",
    ),
    "deped-g7-q1-mod10-scientific-notation": _doc(
        "deped-g7-q1-mod10-scientific-notation",
        "DepEd_Gr7_Q1_Mod10_Scientific_Notation.pdf",
        original_title="CO_Q1_Mathematics 7_Module 10: Scientific Notations & Solving Problems Involving Real Numbers",
        original_grade=7,
        original_quarter="Quarter 1 (Module 10)",
        page_count=29,
        size_bytes=2184251,
        sha256="ba0c4a963160d8104f9c114edc2e30d67d857de5a87afb7f4189240ed6f798a7",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1MFsWwZFZXYqT75xsdtGGy-VNmT6avekg",
        explanation_summary=(
            "Explains how to write very large and very small numbers in scientific notation, "
            "convert between scientific and standard form, and solve real-number word problems."
        ),
        subdir="grade7",
    ),
    "deped-g9-q3-mod15-pythagorean-theorem": _doc(
        "deped-g9-q3-mod15-pythagorean-theorem",
        "DepEd_Gr9_Q3_Mod15_Pythagorean_Theorem.pdf",
        original_title="CO_Q3_Mathematics 9_Module 15: The Pythagorean Theorem",
        original_grade=9,
        original_quarter="Quarter 3 (Module 15)",
        page_count=20,
        size_bytes=1641903,
        sha256="9883ce9304197be83bb4a6049c1be184595800f8fd98b3833ce0c39987ce2f90",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=116GRkBhz7Oym0DTHDCmgNeIpKG0u4JA0",
        explanation_summary=(
            "Explains the Pythagorean Theorem (a² + b² = c²) with worked examples for finding "
            "missing right-triangle side lengths and solving real-world distance problems."
        ),
        subdir="grade8",
    ),
    "deped-g8-q4-mod1-triangle-inequalities": _doc(
        "deped-g8-q4-mod1-triangle-inequalities",
        "DepEd_Gr8_Q4_Mod1_Triangle_Inequalities.pdf",
        original_title="CO_Q4_Mathematics 8_Module 1: Illustrating Theorems on Triangle Inequalities",
        original_grade=8,
        original_quarter="Quarter 4 (Module 1)",
        page_count=30,
        size_bytes=1789661,
        sha256="b35cc7d8c4d6c8d2298f87d3505d14379a85254b99789b9c1a9b11cdfe30343d",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1H6oUmWp_Bc43L64zZas7pi0ziyvIuXBp",
        explanation_summary=(
            "Explains side-angle inequality relationships, the Exterior Angle Inequality Theorem, "
            "and the Triangle Inequality Theorem with worked diagrams and examples."
        ),
        subdir="grade8",
    ),
    "deped-g7-q4-mod5-measures-variability": _doc(
        "deped-g7-q4-mod5-measures-variability",
        "DepEd_Gr7_Q4_Mod5_Measures_of_Variability.pdf",
        original_title="CO_Q4_Mathematics 7_Module 5: Measures of Variability",
        original_grade=7,
        original_quarter="Quarter 4 (Module 5)",
        page_count=23,
        size_bytes=1375615,
        sha256="81600d117b5cd8291fad250cb8718fb1d2e2a42ba5a380d1ab3f0796c48d3606",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=17Joj-b0dLqatxc4w_4t_0wurHneL_fgz",
        explanation_summary=(
            "Explains how to compute and interpret range, average (mean) deviation, variance, "
            "and standard deviation of ungrouped data with step-by-step solutions."
        ),
        subdir="grade8",
    ),
    "deped-g8-q4-mod7-counting-methods": _doc(
        "deped-g8-q4-mod7-counting-methods",
        "DepEd_Gr8_Q4_Mod7_Counting_Methods.pdf",
        original_title="CO_Q4_Mathematics 8_Module 7: Counting Methods and Techniques in an Experiment",
        original_grade=8,
        original_quarter="Quarter 4 (Module 7)",
        page_count=23,
        size_bytes=1336303,
        sha256="b331c3153b4711dbdedec51027fd9bd143aaf874e20055cc568dd45eba6aa0a0",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1RPYdl217rLqx29bJxHjE3Vnjz39MKNdS",
        explanation_summary=(
            "Explains systematic listing, tables, tree diagrams, and the Fundamental Counting "
            "Principle (Product Rule) to count experiment outcomes with worked examples."
        ),
        subdir="grade8",
    ),
    "deped-g9-q3-mod1-parallelogram-conditions": _doc(
        "deped-g9-q3-mod1-parallelogram-conditions",
        "DepEd_Gr9_Q3_Mod1_Parallelogram_Conditions.pdf",
        original_title="CO_Q3_Mathematics 9_Module 1: Conditions that Make a Quadrilateral a Parallelogram",
        original_grade=9,
        original_quarter="Quarter 3 (Module 1)",
        page_count=21,
        size_bytes=1647624,
        sha256="3c924692151a04bc38bca4bf179bc0261fb711ae165ce9957da60abb4d1fb7de",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1mx2XAD09lQiaIVq6z-HkgjdoP6Ffz9qX",
        explanation_summary=(
            "Explains the geometric conditions that guarantee a quadrilateral is a parallelogram "
            "using opposite sides, opposite angles, and bisecting diagonals."
        ),
        subdir="grade9",
    ),
    "deped-g9-q3-mod2-parallelogram-properties": _doc(
        "deped-g9-q3-mod2-parallelogram-properties",
        "DepEd_Gr9_Q3_Mod2_Parallelogram_Properties.pdf",
        original_title="CO_Q3_Mathematics 9_Module 2: Using Properties to Find Measures Involving Parallelograms",
        original_grade=9,
        original_quarter="Quarter 3 (Module 2)",
        page_count=24,
        size_bytes=1800520,
        sha256="7f88f8bb87c83154f400fcc778392880887e7452660f5d90e6cfe5bea8f57b0f",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=144QmyEiYrVudeW6sd9qmfY2JyKh7Vqrb",
        explanation_summary=(
            "Explains how to apply opposite sides, opposite angles, supplementary consecutive "
            "angles, and bisecting diagonals to solve algebraic parallelogram problems."
        ),
        subdir="grade9",
    ),
    "deped-g9-q3-mod5-special-parallelograms": _doc(
        "deped-g9-q3-mod5-special-parallelograms",
        "DepEd_Gr9_Q3_Mod5_Special_Parallelograms.pdf",
        original_title="CO_Q3_Mathematics 9_Module 5: Proving Theorems on Special Parallelograms (Rectangle, Rhombus, Square)",
        original_grade=9,
        original_quarter="Quarter 3 (Module 5)",
        page_count=17,
        size_bytes=1646363,
        sha256="9fc6d0e465d1d539294ea09a869e694f5e43e882b8daf9d04dc5eb539b07a832",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1sXP3kH0lBbylQYVHJunOjO8iqfrq_Fuj",
        explanation_summary=(
            "Explains and proves diagonal, side, and angle theorems for rectangles, rhombuses, "
            "and squares with two-column proofs and worked applications."
        ),
        subdir="grade9",
    ),
    "deped-g9-q3-mod6-midline-theorem": _doc(
        "deped-g9-q3-mod6-midline-theorem",
        "DepEd_Gr9_Q3_Mod6_Midline_Theorem.pdf",
        original_title="CO_Q3_Mathematics 9_Module 6: Midline Theorem",
        original_grade=9,
        original_quarter="Quarter 3 (Module 6)",
        page_count=17,
        size_bytes=1560030,
        sha256="37d8ffc08c7f9b06909d26e5d6cf2508da842f449f25b9bec0d55f6c5a42e1e6",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1lglTWXUcLpASYKvtJjyE1EzHcN4c2Bcp",
        explanation_summary=(
            "Explains and proves the Triangle Midline Theorem and shows step-by-step solutions "
            "for finding midpoint segment lengths and parallel bases."
        ),
        subdir="grade9",
    ),
    "deped-g9-q3-mod7-trapezoids-kites": _doc(
        "deped-g9-q3-mod7-trapezoids-kites",
        "DepEd_Gr9_Q3_Mod7_Trapezoids_and_Kites.pdf",
        original_title="CO_Q3_Mathematics 9_Module 7: Trapezoids and Kites",
        original_grade=9,
        original_quarter="Quarter 3 (Module 7)",
        page_count=29,
        size_bytes=1917589,
        sha256="fb528f4e4942c30278146d4b479f94ffb8e8ab61033e66b60340926c65e0846e",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1fkdE2jVybkSVbDmXFaFWw-yP-tQdSnxK",
        explanation_summary=(
            "Explains and proves theorems on trapezoids, medians, isosceles trapezoids, and "
            "kites (perpendicular diagonals and angle properties) with worked examples."
        ),
        subdir="grade9",
    ),
    "deped-g8-q3-mod4-triangle-congruence": _doc(
        "deped-g8-q3-mod4-triangle-congruence",
        "DepEd_Gr8_Q3_Mod4_Triangle_Congruence_Postulates.pdf",
        original_title="CO_Q3_Mathematics 8_Module 4: Illustrating the SAS, ASA and SSS Congruence Postulates",
        original_grade=8,
        original_quarter="Quarter 3 (Module 4)",
        page_count=31,
        size_bytes=1874369,
        sha256="688bcbd69175ad621128ff7ca5f5819ef0e477c1543dd14faa5eb6b71a1a4aef",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1L7mVNn6mcWt3Xp9h0rmXv_MuKWn6Mbt8",
        explanation_summary=(
            "Explains congruent triangles and the SAS, ASA, and SSS Triangle Congruence "
            "Postulates with clear diagrams and step-by-step worked examples."
        ),
        subdir="grade9",
    ),
    "deped-g9-q3-mod13-special-right-triangles": _doc(
        "deped-g9-q3-mod13-special-right-triangles",
        "DepEd_Gr9_Q3_Mod13_Special_Right_Triangles.pdf",
        original_title="CO_Q3_Mathematics 9_Module 13: Proving Conditions for Special Right Triangles",
        original_grade=9,
        original_quarter="Quarter 3 (Module 13)",
        page_count=19,
        size_bytes=1464677,
        sha256="e2f686c927660bdfa8b1fd3bbecaf5d5b753bc960a4a9ee5cb61af8b91d5687d",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1vSDg_PDA12q_g3NTxxsTq40WLktZtOSd",
        explanation_summary=(
            "Explains and proves the 45°-45°-90° and 30°-60°-90° Special Right Triangle "
            "Theorems with step-by-step side-length worked examples."
        ),
        subdir="grade9",
    ),
    "deped-g9-q4-mod1-trig-sohcahtoa": _doc(
        "deped-g9-q4-mod1-trig-sohcahtoa",
        "DepEd_Gr9_Q4_Mod1_Trig_SOHCAHTOA.pdf",
        original_title="CO_Q4_Mathematics 9_Module 1: Trigonometric Functions (SOH-CAH-TOA)",
        original_grade=9,
        original_quarter="Quarter 4 (Module 1)",
        page_count=17,
        size_bytes=1496591,
        sha256="29cd283fd7cd6bf5b63b621c7dc4f62ac759fed3fa38f52d632051450cdb0456",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1SH2TEYnJEGlEfn1aS2jS_UBE1hB5kfWK",
        explanation_summary=(
            "Explains opposite, adjacent, and hypotenuse sides of right triangles and how to "
            "compute sine, cosine, and tangent ratios (SOH-CAH-TOA) with worked examples."
        ),
        subdir="grade9",
    ),
    "deped-g9-q4-mod2-trig-reciprocal": _doc(
        "deped-g9-q4-mod2-trig-reciprocal",
        "DepEd_Gr9_Q4_Mod2_Trig_Reciprocal.pdf",
        original_title="CO_Q4_Mathematics 9_Module 2: Trigonometric Functions (csc, sec, and cot)",
        original_grade=9,
        original_quarter="Quarter 4 (Module 2)",
        page_count=18,
        size_bytes=1425961,
        sha256="060afd328f4f139464ca187c60c3a549d2aa0cb7ab9c44b7af662d3a55f99660",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1TeV6HUzOUvzvsNo1-7a4hsh4BJvbyJqp",
        explanation_summary=(
            "Explains cosecant, secant, and cotangent as reciprocal trigonometric ratios of "
            "right triangles with step-by-step worked examples."
        ),
        subdir="grade9",
    ),
    "deped-g9-q4-mod3-trig-special-angles": _doc(
        "deped-g9-q4-mod3-trig-special-angles",
        "DepEd_Gr9_Q4_Mod3_Trig_Special_Angles.pdf",
        original_title="CO_Q4_Mathematics 9_Module 3: Trigonometric Functions of Special Angles",
        original_grade=9,
        original_quarter="Quarter 4 (Module 3)",
        page_count=24,
        size_bytes=1707537,
        sha256="6d03c619bc07aa57a6a10e4178c91519dac69b42b7cae64eeb7c0c46a0a98b7a",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=10iKaGxeXzCbSFkW5U-EQfjv5qTF65ufv",
        explanation_summary=(
            "Explains how to derive and evaluate exact trigonometric ratios of 30°, 45°, and "
            "60° special angles with worked expressions and problems."
        ),
        subdir="grade9",
    ),
    "deped-g9-q4-mod6-right-triangle-problems": _doc(
        "deped-g9-q4-mod6-right-triangle-problems",
        "DepEd_Gr9_Q4_Mod6_Right_Triangle_Problems.pdf",
        original_title="CO_Q4_Mathematics 9_Module 6: Problems Involving Right Triangles",
        original_grade=9,
        original_quarter="Quarter 4 (Module 6)",
        page_count=21,
        size_bytes=1278869,
        sha256="13be1238592632727305ce7ec03b01fd7202de89433a66644aef108af0e54468",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1BdFlhLfGQXpxIl90EwICosSJ0QWlZJ6e",
        explanation_summary=(
            "Explains how to solve right-triangle word problems including angles of elevation "
            "and depression using trigonometric ratios and step-by-step diagrams."
        ),
        subdir="grade9",
    ),
    "deped-g9-q4-mod9-oblique-triangles": _doc(
        "deped-g9-q4-mod9-oblique-triangles",
        "DepEd_Gr9_Q4_Mod9_Oblique_Triangles.pdf",
        original_title="CO_Q4_Mathematics 9_Module 9: Solving Problems Involving Oblique Triangles (Laws of Sines & Cosines)",
        original_grade=9,
        original_quarter="Quarter 4 (Module 9)",
        page_count=21,
        size_bytes=1970347,
        sha256="9d2948ac8eadd52ad2916dbf8c11a168035b36e79f323ee5e422395fd5160c05",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1EmZNDzwNchkmSBHkg5YkgdVGzAF7A0tQ",
        explanation_summary=(
            "Explains how to choose and apply the Law of Sines and Law of Cosines to solve "
            "oblique triangles and real-world distance/navigation problems."
        ),
        subdir="grade10",
    ),
    "deped-g10-q3-mod29-compound-events": _doc(
        "deped-g10-q3-mod29-compound-events",
        "DepEd_Gr10_Q3_Mod29_Compound_Events.pdf",
        original_title="CO_Q3_Mathematics 10_Module 29: Introduction to Probability of Compound Events",
        original_grade=10,
        original_quarter="Quarter 3 (Module 29)",
        page_count=28,
        size_bytes=1814706,
        sha256="49ce463ece2c308d0f25c2002502337b1edf3ea1877a8e796cd872996f57fc3d",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1WN3RDotwJBnFyiDcliu9APNjT8AYHYt2",
        explanation_summary=(
            "Explains sample spaces, Venn diagrams, and union and intersection of compound "
            "events with step-by-step probability examples."
        ),
        subdir="grade10",
    ),
    "deped-g10-q3-mod30-mutually-exclusive": _doc(
        "deped-g10-q3-mod30-mutually-exclusive",
        "DepEd_Gr10_Q3_Mod30_Mutually_Exclusive.pdf",
        original_title="CO_Q3_Mathematics 10_Module 30: Probability of Mutually Exclusive and Not Mutually Exclusive Events",
        original_grade=10,
        original_quarter="Quarter 3 (Module 30)",
        page_count=25,
        size_bytes=1607596,
        sha256="25eab6adb4d9622b8ea5754b1a5f579d4906ef6fb1995148ca8cb850ad58e087",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1ck6EujOPmQ1ZdMPZsq50j7t56x65dDT8",
        explanation_summary=(
            "Explains how to distinguish mutually exclusive from overlapping events and apply "
            "the Addition Rule P(A ∪ B) with worked probability solutions."
        ),
        subdir="grade10",
    ),
    "deped-g10-q3-mod31-independent-dependent": _doc(
        "deped-g10-q3-mod31-independent-dependent",
        "DepEd_Gr10_Q3_Mod31_Independent_Dependent.pdf",
        original_title="CO_Q3_Mathematics 10_Module 31: Probability of Independent and Dependent Events",
        original_grade=10,
        original_quarter="Quarter 3 (Module 31)",
        page_count=24,
        size_bytes=1343304,
        sha256="974fc7fd4fa4ffef66b57a0808ed26ec6c2bd9d9df9d5e44ebf4761331902031",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1EaEdrFq1SH09N9u68FwuK_eUKaaqrA-c",
        explanation_summary=(
            "Explains independent vs. dependent events and applies the Multiplication Rule "
            "for draws with and without replacement using step-by-step worked examples."
        ),
        subdir="grade10",
    ),

    # -------------------------------------------------------------------------
    # REVISED K-10 (MATATAG) & SHS DEPED LR PORTAL MATERIALS (6 Documents)
    # Filling the final 6 MATATAG / SHS-aligned topics for 100% library coverage.
    # -------------------------------------------------------------------------
    "deped-g7-q1-wk5-financial-planning": _doc(
        "deped-g7-q1-wk5-financial-planning",
        "DepEd_Gr7_Q1_Wk5_Financial_Planning.pdf",
        original_title="MATATAG Mathematics 7 Quarter 1 Week 5: Application of Percentages on Money Problems & Financial Planning",
        original_grade=7,
        original_quarter="Quarter 1 (Week 5)",
        page_count=20,
        size_bytes=823212,
        sha256="b84872ab53e9ceb53cc4e2a57854e00a29a93fe2bbd8efa5936ae40e0da8014d",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_MATATAG_LAS_EDITION,
        source_url="https://drive.google.com/open?id=1tbhaDWDUKp-ueAqY7O_PF7i-f9KBT3Ow",
        explanation_summary=(
            "Covers money problems involving percentages—discounts, markdowns, commission, "
            "sales tax, simple interest, and budgeting for personal financial planning."
        ),
        subdir="grade7",
    ),
    "deped-g7-q1-wk6-rates-and-speed": _doc(
        "deped-g7-q1-wk6-rates-and-speed",
        "DepEd_Gr7_Q1_Wk6_Rates_and_Speed.pdf",
        original_title="MATATAG Mathematics 7 Quarter 1 Week 6: Financial Planning, Rates, and Speed",
        original_grade=7,
        original_quarter="Quarter 1 (Week 6)",
        page_count=25,
        size_bytes=1110237,
        sha256="ae79116c8f8b782f13be765329648280ed4a4bd06c24ad72782d15f790385945",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_MATATAG_LAS_EDITION,
        source_url="https://drive.google.com/open?id=1gtPImQiQ5LDYf0w0IqYbNSSnDpfwIVnT",
        explanation_summary=(
            "Covers identifying and computing rates, unit rates, and solving real-world "
            "problems involving rates and speed (distance, rate, and time)."
        ),
        subdir="grade7",
    ),
    "deped-g8-q2-wk8-consumer-mathematics": _doc(
        "deped-g8-q2-wk8-consumer-mathematics",
        "DepEd_Gr8_Q2_Wk8_Consumer_Mathematics.pdf",
        original_title="MATATAG Mathematics 8 Quarter 2 Lesson 8 (Week 8): Solving Financial Problems (Earning Money, Profit & Loss, Best Buys & Installment Plans)",
        original_grade=8,
        original_quarter="Quarter 2 (Lesson 8, Week 8)",
        page_count=8,
        size_bytes=260845,
        sha256="eee1410cde4816de537f40e8fd04d9e11a0af181d43c327bb20204ee2833498f",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_MATATAG_LAS_EDITION,
        source_url="https://drive.google.com/open?id=1R2RQrMt-21sv1adXaVrPvWxe4f6AZzKr",
        explanation_summary=(
            "Guides learners through consumer financial problems covering earning money, "
            "profit and loss, comparing best-value buys, and installment plans."
        ),
        subdir="grade8",
    ),
    "deped-g10-q1-wk4-geometric-transformations": _doc(
        "deped-g10-q1-wk4-geometric-transformations",
        "DepEd_Gr10_Q1_Wk4_Geometric_Transformations.pdf",
        original_title="Revised K to 10 Mathematics 10 Quarter 1 Lesson 4 (Week 4): Geometric Transformations (Translations, Reflections & Rotations)",
        original_grade=10,
        original_quarter="Quarter 1 (Lesson 4, Week 4)",
        page_count=17,
        size_bytes=1356368,
        sha256="f6a23aa014cdc37871e9da6a8aca247b72372324dbe9b22562f83b6935367ef7",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_MATATAG_LE_EDITION,
        source_url="https://drive.google.com/open?id=1dI_e_dOIdUfWg0Zj1yv2B4PvGxnFeVhr",
        explanation_summary=(
            "Explains Cartesian plane coordinates and rigid geometric transformations—translations, "
            "reflections, and rotations—with coordinate rules, diagrams, and worked examples."
        ),
        subdir="grade10",
    ),
    "deped-g10-q1-wk8-absolute-value": _doc(
        "deped-g10-q1-wk8-absolute-value",
        "DepEd_Gr10_Q1_Wk8_Absolute_Value.pdf",
        original_title="Revised K to 10 Mathematics 10 Quarter 1 Lesson 8 (Week 8): Solving Absolute Value Equations and Inequalities",
        original_grade=10,
        original_quarter="Quarter 1 (Lesson 8, Week 8)",
        page_count=17,
        size_bytes=699394,
        sha256="5267ed4f8f50ba37c19173c63ba87b5c2cfaaf6a25c2f03955eb74b651e59b39",
        issuer=DEPED_BLR_ISSUER,
        edition=DEPED_MATATAG_LE_EDITION,
        source_url="https://drive.google.com/open?id=1JVfmmhYPRKbRYbLD734u5QUgxgBQ8Rd3",
        explanation_summary=(
            "Explains how to solve linear and non-linear absolute value equations and absolute "
            "value inequalities in one variable, expressing solutions in interval and set notation."
        ),
        subdir="grade10",
    ),
    "deped-shs-q2-mod6-financial-math": _doc(
        "deped-shs-q2-mod6-financial-math",
        "DepEd_SHS_Q2_Mod6_Simple_Compound_Interest.pdf",
        original_title="SHS General Mathematics Quarter 2 Module 6: Simple and Compound Interest",
        original_grade=11,
        original_quarter="Quarter 2 (Module 6)",
        page_count=24,
        size_bytes=1567313,
        sha256="27230ec3f73ca8649ce2958b125e1879c317470f1e2be5afd8b5e38d02142618",
        issuer="Department of Education (DepEd) NCR — Schools Division Office, Muntinlupa City",
        edition=DEPED_SLM_EDITION,
        source_url="https://drive.google.com/open?id=1cieSsaLi74mcrebbc3JEjJu8TmpdxS5D",
        explanation_summary=(
            "Explains simple interest (I = Prt), maturity value, compound interest "
            "(F = P(1 + i)^n), present value, and comparing simple vs. compound interest "
            "with complete formula tables and step-by-step worked examples."
        ),
        subdir="grade10",
    ),
}


# Explicit package_id -> verified USLeM / SLeM PDF mapping (supports shared PDFs with per-lesson start_page).
PACKAGE_PDF_ATTACHMENTS = {
    # =========================================================================
    # GRADE 7 — FIRST TERM
    # =========================================================================
    # Week 1: Polygons (5, 6, 8, and 10 Sides)
    "deped-g7-t1-polygons": {
        "document_id": "uslem-g7-q3-wk5-polygons",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Pretest & Overview", "page": 2},
            {"title": "Classifying Polygons", "page": 4},
            {"title": "Naming Polygons & Diagonals", "page": 5},
        ],
    },
    # Week 2: Angles & Parallel Lines (5 related modules across Q3 USLeM Wk2 & Wk3)
    "deped-g7-t1-angles-parallel-lines": {
        "document_id": "uslem-g7-q3-wk2-angles",
        "start_page": 1,
        "end_page": 11,
        "sections": [
            {"title": "Pretest & Overview", "page": 2},
            {"title": "Classifying Angle Pairs", "page": 4},
            {"title": "Complementary & Supplementary Angles", "page": 5},
            {"title": "Angle Relationships Practice", "page": 8},
        ],
    },
    "deped-g7-t1-angles-parallel-lines-m2": {
        "document_id": "uslem-g7-q3-wk2-angles",
        "start_page": 4,
        "end_page": 11,
        "sections": [
            {"title": "Angle Pairs", "page": 4},
            {"title": "Complementary & Supplementary", "page": 5},
        ],
    },
    "deped-g7-t1-angles-parallel-lines-m3": {
        "document_id": "uslem-g7-q3-wk2-angles",
        "start_page": 6,
        "end_page": 11,
        "sections": [
            {"title": "Vertical Angles & Intersecting Lines", "page": 6},
            {"title": "Practice Problems", "page": 8},
        ],
    },
    "deped-g7-t1-angles-parallel-lines-m4": {
        "document_id": "uslem-g7-q3-wk3-parallel-lines",
        "start_page": 1,
        "end_page": 11,
        "sections": [
            {"title": "Parallel, Intersecting & Skew Lines", "page": 4},
            {"title": "Angles Formed by a Transversal", "page": 5},
            {"title": "Angle Pair Relationships", "page": 7},
        ],
    },
    "deped-g7-t1-angles-parallel-lines-m5": {
        "document_id": "uslem-g7-q3-wk3-parallel-lines",
        "start_page": 7,
        "end_page": 11,
        "sections": [
            {"title": "Transversal Angle Theorems", "page": 7},
            {"title": "Activities & Practice", "page": 8},
        ],
    },
    # Week 3: Polygon Angles
    "deped-g7-t1-polygon-angles": {
        "document_id": "uslem-g7-q3-wk6-polygon-angles",
        "start_page": 1,
        "end_page": 8,
        "sections": [
            {"title": "Pretest & Overview", "page": 2},
            {"title": "Sum of Interior Angles", "page": 4},
            {"title": "Interior Angles of Regular Polygons", "page": 5},
        ],
    },
    # Week 4: Percentages (verified Grade 6 Q2 Wk4 SLeM)
    "deped-g7-t1-percentages": {
        "document_id": "slem-g6-q2-wk4-percentages",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations & Overview", "page": 2},
            {"title": "Percent Increase, Discount & Commission", "page": 3},
        ],
    },
    # Week 7: Describe & order rational numbers
    "deped-g7-t1-fractions-rational-m2": {
        "document_id": "slem-g7-q1-wk4-rational-forms",
        "start_page": 5,
        "end_page": 10,
        "sections": [
            {"title": "Expectations", "page": 2},
            {"title": "Fractions & Decimals Conversion", "page": 6},
        ],
    },
    # Weeks 8-9: Operations on rational numbers (4 related modules sharing Q1 Wk5 SLeM)
    "deped-g7-t1-fractions-rational-numbers": {
        "document_id": "slem-g7-q1-wk5-rational-ops",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Overview", "page": 2},
            {"title": "Adding & Subtracting Fractions", "page": 4},
            {"title": "Multiplying & Dividing Fractions", "page": 6},
        ],
    },
    "deped-g7-t1-fractions-rational-m3": {
        "document_id": "slem-g7-q1-wk5-rational-ops",
        "start_page": 4,
        "end_page": 10,
        "sections": [
            {"title": "Adding Fractions", "page": 4},
            {"title": "Subtracting Fractions", "page": 5},
        ],
    },
    "deped-g7-t1-fractions-rational-m4": {
        "document_id": "slem-g7-q1-wk5-rational-ops",
        "start_page": 6,
        "end_page": 10,
        "sections": [
            {"title": "Multiplying Fractions", "page": 6},
            {"title": "Mixed Numbers & Division", "page": 7},
        ],
    },
    "deped-g7-t1-fractions-rational-m5": {
        "document_id": "slem-g7-q1-wk5-rational-ops",
        "start_page": 8,
        "end_page": 10,
        "sections": [
            {"title": "Practice & Word Problems", "page": 8},
        ],
    },
    # Week 10: Roots and Irrational Numbers
    "deped-g7-t1-roots-irrational-numbers": {
        "document_id": "slem-g7-q1-wk6-roots-irrational",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Overview", "page": 2},
            {"title": "Rational vs. Irrational Principal Roots", "page": 4},
        ],
    },

    # =========================================================================
    # GRADE 7 — SECOND TERM
    # =========================================================================
    # Weeks 1-2: Unit Conversions (5 related modules across Q2 Wk1 & Wk2 SLeMs)
    "deped-g7-t2-measurement-units": {
        "document_id": "slem-g7-q2-wk1-approx-measure",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Approximating Measures", "page": 2},
            {"title": "Metric Unit Chart", "page": 3},
            {"title": "Volume Conversions", "page": 4},
        ],
    },
    "deped-g7-t2-measurement-units-m2": {
        "document_id": "slem-g7-q2-wk1-approx-measure",
        "start_page": 2,
        "end_page": 10,
        "sections": [
            {"title": "Approximating Length, Mass & Capacity", "page": 2},
        ],
    },
    "deped-g7-t2-measurement-units-m3": {
        "document_id": "slem-g7-q2-wk2-unit-conversion",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Metric & English Conversion", "page": 2},
            {"title": "English System Units", "page": 3},
            {"title": "Worked Conversion Examples", "page": 4},
        ],
    },
    "deped-g7-t2-measurement-units-m4": {
        "document_id": "slem-g7-q2-wk2-unit-conversion",
        "start_page": 3,
        "end_page": 10,
        "sections": [
            {"title": "English & Metric Equivalents", "page": 3},
            {"title": "Conversion Examples", "page": 4},
        ],
    },
    "deped-g7-t2-measurement-units-m5": {
        "document_id": "slem-g7-q2-wk2-unit-conversion",
        "start_page": 4,
        "end_page": 10,
        "sections": [
            {"title": "Multi-Step Conversion Problems", "page": 4},
        ],
    },
    # Week 5: Sets and Venn Diagrams
    "deped-g7-t2-sets-venn-diagrams": {
        "document_id": "slem-g7-q1-wk1-sets",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations & Sets Overview", "page": 2},
        ],
    },
    # Week 6: Data Collection & Sampling
    "deped-g7-t2-frequency-distributions-m2": {
        "document_id": "uslem-g7-q4-wk2-data-sampling",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations", "page": 2},
            {"title": "Sampling Techniques", "page": 3},
            {"title": "Probability vs. Non-Probability Sampling", "page": 4},
        ],
    },
    # Weeks 7-8: Frequency Distributions & Graphs (Q4 USLeM Wk3 & Wk4-5)
    "deped-g7-t2-frequency-distributions": {
        "document_id": "uslem-g7-q4-wk3-frequency-table",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Organizing Data Using Frequency Table", "page": 2},
            {"title": "Frequency Table Examples", "page": 3},
            {"title": "Practice Activities", "page": 5},
        ],
    },
    "deped-g7-t2-frequency-distributions-m3": {
        "document_id": "uslem-g7-q4-wk3-frequency-table",
        "start_page": 3,
        "end_page": 10,
        "sections": [
            {"title": "Ungrouped Frequency Tables", "page": 3},
        ],
    },
    "deped-g7-t2-frequency-distributions-m4": {
        "document_id": "uslem-g7-q4-wk3-frequency-table",
        "start_page": 4,
        "end_page": 10,
        "sections": [
            {"title": "Grouped Frequency Distributions", "page": 4},
        ],
    },
    "deped-g7-t2-frequency-distributions-m5": {
        "document_id": "uslem-g7-q4-wk4-5-graphs",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations", "page": 2},
            {"title": "Pie, Bar, Line Graphs & Histogram", "page": 4},
        ],
    },
    # Weeks 9-10: Integers and the Number Line
    "deped-g7-t2-integers-number-line": {
        "document_id": "slem-g7-q1-wk3-integers",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Integers on the Number Line", "page": 3},
            {"title": "Absolute Value", "page": 4},
        ],
    },

    # =========================================================================
    # GRADE 7 — THIRD TERM
    # =========================================================================
    # Weeks 1-2: Integer Operations and GEMDAS
    "deped-g7-t3-integer-operations": {
        "document_id": "slem-g7-q1-wk3-integers",
        "start_page": 4,
        "end_page": 10,
        "sections": [
            {"title": "Operations on Integers", "page": 4},
        ],
    },
    # Weeks 4-5: Algebraic Expressions
    "deped-g7-t3-algebraic-expressions": {
        "document_id": "slem-g7-q2-wk4-algebraic-expr",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations", "page": 2},
            {"title": "Evaluating Algebraic Expressions", "page": 3},
        ],
    },
    # Week 5: Translating Verbal Phrases
    "deped-g7-t3-isolating-variables-m2": {
        "document_id": "slem-g7-q2-wk3-translating-phrases",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations", "page": 2},
            {"title": "Translating English & Math Phrases", "page": 3},
        ],
    },
    # Week 5 & Weeks 6-7: Properties of Equality, Solving Equations & Inequalities
    "deped-g7-t3-isolating-variables-m3": {
        "document_id": "slem-g7-q2-wk7-linear-equations",
        "start_page": 3,
        "end_page": 10,
        "sections": [
            {"title": "Expressions, Equations & Properties", "page": 3},
        ],
    },
    "deped-g7-t3-isolating-variables": {
        "document_id": "slem-g7-q2-wk7-linear-equations",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations", "page": 2},
            {"title": "Linear Equations & Inequalities", "page": 3},
            {"title": "Checking Solutions", "page": 5},
        ],
    },
    "deped-g7-t3-isolating-variables-m4": {
        "document_id": "slem-g7-q2-wk7-linear-equations",
        "start_page": 4,
        "end_page": 10,
        "sections": [
            {"title": "Solving Linear Equations", "page": 4},
            {"title": "Practice Activities", "page": 7},
        ],
    },
    "deped-g7-t3-isolating-variables-m5": {
        "document_id": "slem-g7-q2-wk8-solving-inequalities",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations", "page": 2},
            {"title": "Solving Linear Inequalities", "page": 3},
        ],
    },

    # =========================================================================
    # GRADE 8 — FIRST TERM
    # =========================================================================
    # Weeks 1-2: Measures of Central Tendency (verified Grade 7 Q4 Wk6a USLeM)
    "deped-g8-t1-central-tendency": {
        "document_id": "uslem-g7-q4-wk6a-central-tendency",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations & Overview", "page": 2},
            {"title": "Mean, Median & Mode", "page": 4},
        ],
    },
    # Weeks 3-5: Polynomial Operations & Laws of Exponents (verified Grade 7 Q2 Wk5 SLeM)
    "deped-g8-t1-polynomial-operations": {
        "document_id": "slem-g7-q2-wk5-exponents-polynomials",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations", "page": 2},
            {"title": "Laws of Exponents & Polynomial Operations", "page": 3},
        ],
    },
    # Weeks 3-5: Factoring Quadratics & Special Products (5 related modules across Q1 Wk1 & Wk2 SLeMs)
    "deped-g8-t1-factoring-quadratics": {
        "document_id": "slem-g8-q1-wk1-factoring-polynomials",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Overview", "page": 2},
            {"title": "Factoring Polynomials", "page": 4},
            {"title": "Cubes & Difference of Squares", "page": 5},
        ],
    },
    "deped-g8-t1-factoring-quadratics-m2": {
        "document_id": "slem-g8-q1-wk1-factoring-polynomials",
        "start_page": 4,
        "end_page": 10,
        "sections": [
            {"title": "GCMF & Difference of Squares", "page": 7},
        ],
    },
    "deped-g8-t1-factoring-quadratics-m3": {
        "document_id": "slem-g8-q1-wk1-factoring-polynomials",
        "start_page": 5,
        "end_page": 10,
        "sections": [
            {"title": "Special Products & Cubes", "page": 5},
        ],
    },
    "deped-g8-t1-factoring-quadratics-m4": {
        "document_id": "slem-g8-q1-wk1-factoring-polynomials",
        "start_page": 7,
        "end_page": 10,
        "sections": [
            {"title": "Factoring Practice", "page": 8},
        ],
    },
    "deped-g8-t1-factoring-quadratics-m5": {
        "document_id": "slem-g8-q1-wk2-problems-factoring",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Solving Problems Involving Factors", "page": 2},
        ],
    },
    # Weeks 6-8: Rational Algebraic Expressions
    "deped-g8-t1-rational-expressions": {
        "document_id": "slem-g8-q1-wk3-rational-expressions",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Overview", "page": 2},
            {"title": "Simplifying Rational Expressions", "page": 4},
        ],
    },
    # Weeks 9-10: Rectangular Coordinate Plane
    "deped-g8-t1-sequences-coordinate-plane": {
        "document_id": "slem-g8-q1-wk5-coordinate-system",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Rectangular Coordinate System", "page": 2},
        ],
    },

    # =========================================================================
    # GRADE 8 — SECOND TERM
    # =========================================================================
    # Weeks 7-10: Linear Equations in Two Variables, Slope, Equations of Lines (5 related modules)
    "deped-g8-t2-linear-equations-m2": {
        "document_id": "slem-g8-q1-wk5-coordinate-system",
        "start_page": 2,
        "end_page": 10,
        "sections": [
            {"title": "Linear Equations & Ordered Pairs", "page": 2},
        ],
    },
    "deped-g8-t2-linear-equations": {
        "document_id": "slem-g8-q1-wk6-linear-equations-graphing",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Standard & Slope-Intercept Form", "page": 4},
            {"title": "Graphing Linear Equations", "page": 7},
        ],
    },
    "deped-g8-t2-linear-equations-m3": {
        "document_id": "slem-g8-q1-wk6-linear-equations-graphing",
        "start_page": 4,
        "end_page": 10,
        "sections": [
            {"title": "Slope & Intercepts", "page": 4},
            {"title": "Graphing Exercises", "page": 7},
        ],
    },
    "deped-g8-t2-linear-equations-m4": {
        "document_id": "slem-g8-q1-wk7-equations-of-line",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Slope-Intercept, Point-Slope & Two-Point Forms", "page": 3},
            {"title": "Worked Examples", "page": 4},
        ],
    },
    "deped-g8-t2-linear-equations-m5": {
        "document_id": "slem-g8-q1-wk7-equations-of-line",
        "start_page": 5,
        "end_page": 10,
        "sections": [
            {"title": "Word Problems & Applications", "page": 5},
        ],
    },

    # =========================================================================
    # GRADE 8 — THIRD TERM
    # =========================================================================
    # Weeks 1-4: Systems of Linear Equations in Two Variables (5 related modules)
    "deped-g8-t3-systems-linear-equations": {
        "document_id": "slem-g8-q1-wk8-systems-linear-equations",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Graphing Systems", "page": 4},
            {"title": "Types of Systems", "page": 6},
        ],
    },
    "deped-g8-t3-systems-linear-equations-m2": {
        "document_id": "slem-g8-q1-wk8-systems-linear-equations",
        "start_page": 6,
        "end_page": 10,
        "sections": [
            {"title": "Consistent, Dependent & Inconsistent Systems", "page": 6},
        ],
    },
    "deped-g8-t3-systems-linear-equations-m3": {
        "document_id": "slem-g8-q1-wk8-systems-linear-equations",
        "start_page": 4,
        "end_page": 10,
        "sections": [
            {"title": "Solving Systems", "page": 4},
        ],
    },
    "deped-g8-t3-systems-linear-equations-m4": {
        "document_id": "slem-g8-q1-wk8-systems-linear-equations",
        "start_page": 5,
        "end_page": 10,
        "sections": [
            {"title": "Worked Examples", "page": 5},
        ],
    },
    "deped-g8-t3-systems-linear-equations-m5": {
        "document_id": "slem-g8-q1-wk8-systems-linear-equations",
        "start_page": 8,
        "end_page": 10,
        "sections": [
            {"title": "Activities & Practice", "page": 8},
        ],
    },
    # Week 5: Linear Inequalities in Two Variables
    "deped-g8-t3-linear-inequalities-two-variables": {
        "document_id": "slem-g8-q2-wk1-linear-inequalities-2var",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations", "page": 2},
            {"title": "Linear Inequalities in Two Variables", "page": 4},
        ],
    },

    # =========================================================================
    # GRADE 9 — FIRST TERM
    # =========================================================================
    # Week 1: Geometric Constructions (verified Grade 7 Q3 Wk4 USLeM)
    "deped-g9-t1-geometric-constructions": {
        "document_id": "uslem-g7-q3-wk4-geometric-constructions",
        "start_page": 1,
        "end_page": 13,
        "sections": [
            {"title": "Pretest & Overview", "page": 2},
            {"title": "Straightedge & Compass Constructions", "page": 4},
        ],
    },
    # Weeks 3-4: Relations and Functions (verified Grade 8 Q2 Wk3 SLeM)
    "deped-g9-t1-relations-and-functions": {
        "document_id": "slem-g8-q2-wk3-relations-functions",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations", "page": 2},
            {"title": "Relations, Functions & Variables", "page": 4},
        ],
    },
    # Weeks 5-6: Linear Functions, Domain & Range (verified Grade 8 Q2 Wk4 SLeM)
    "deped-g9-t1-linear-piecewise-functions": {
        "document_id": "slem-g8-q2-wk4-linear-functions",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations", "page": 2},
            {"title": "Graphing Linear Functions", "page": 4},
        ],
    },

    # =========================================================================
    # GRADE 9 — SECOND TERM
    # =========================================================================
    # Weeks 9-10: Quadratic Equations (5 related modules across Q1 Wk1, Wk2 & Wk4 SLeMs)
    "deped-g9-t2-quadratic-equations": {
        "document_id": "slem-g9-q1-wk2-solving-quadratics",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Overview", "page": 2},
            {"title": "Extracting Square Roots", "page": 5},
            {"title": "Completing the Square & Formula", "page": 6},
        ],
    },
    "deped-g9-t2-quadratic-equations-m2": {
        "document_id": "slem-g9-q1-wk1-quadratic-equations",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Standard Form ax² + bx + c = 0", "page": 2},
        ],
    },
    "deped-g9-t2-quadratic-equations-m3": {
        "document_id": "slem-g9-q1-wk2-solving-quadratics",
        "start_page": 5,
        "end_page": 10,
        "sections": [
            {"title": "Extracting Square Roots", "page": 5},
        ],
    },
    "deped-g9-t2-quadratic-equations-m4": {
        "document_id": "slem-g9-q1-wk2-solving-quadratics",
        "start_page": 6,
        "end_page": 10,
        "sections": [
            {"title": "Factoring & Completing the Square", "page": 6},
            {"title": "Quadratic Formula", "page": 7},
        ],
    },
    "deped-g9-t2-quadratic-equations-m5": {
        "document_id": "slem-g9-q1-wk4-transformable-quadratics",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Word Problems Leading to Quadratics", "page": 2},
        ],
    },

    # =========================================================================
    # GRADE 9 — THIRD TERM
    # =========================================================================
    # Week 1: Statistical Data Analysis (verified Grade 7 Q4 Wk8 USLeM)
    "deped-g9-t3-statistical-data-analysis": {
        "document_id": "uslem-g7-q4-wk8-statistical-analysis",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Analyzing & Interpreting Statistical Data", "page": 4},
        ],
    },
    # Placement under review: Triangle Similarity (verified Grade 9 Q3 Wk8 USLeM)
    "deped-g9-t3-triangle-similarity": {
        "document_id": "uslem-g9-q3-wk8-triangle-similarity",
        "start_page": 1,
        "end_page": 9,
        "sections": [
            {"title": "Expectations", "page": 1},
            {"title": "Similarity Theorems & Problems", "page": 3},
        ],
    },
    # Placement under review: Direct, Inverse, Joint & Combined Variation (verified Grade 9 Q2 Wk1 SLeM)
    "deped-g9-t3-variation": {
        "document_id": "slem-g9-q2-wk1-variations",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Overview of Variations", "page": 2},
        ],
    },

    # =========================================================================
    # GRADE 10 — FIRST TERM
    # =========================================================================
    # Weeks 5-6: Quadratic Inequalities (verified Grade 9 Q1 Wk5 SLeM)
    "deped-g10-t1-quadratic-inequalities": {
        "document_id": "slem-g9-q1-wk5-quadratic-inequalities",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations", "page": 2},
            {"title": "Solving Quadratic Inequalities", "page": 4},
        ],
    },
    # Weeks 8-10: Measures of Position & Statistical Plots (6 related modules across Q4 Wk6-7 & Wk8-9 USLeMs)
    "deped-g10-t1-measures-of-position": {
        "document_id": "uslem-g10-q4-wk8-9-position-analysis",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Expectations", "page": 2},
            {"title": "Five-Number Summary & Quartiles", "page": 4},
            {"title": "Formulas for Position Measures", "page": 5},
        ],
    },
    "deped-g10-t1-measures-of-position-m2": {
        "document_id": "uslem-g10-q4-wk8-9-position-analysis",
        "start_page": 4,
        "end_page": 10,
        "sections": [
            {"title": "Quartiles & Five-Number Summary", "page": 4},
        ],
    },
    "deped-g10-t1-measures-of-position-m3": {
        "document_id": "uslem-g10-q4-wk8-9-position-analysis",
        "start_page": 5,
        "end_page": 10,
        "sections": [
            {"title": "Deciles & Quartile Formulas", "page": 5},
        ],
    },
    "deped-g10-t1-measures-of-position-m4": {
        "document_id": "uslem-g10-q4-wk6-7-position-research",
        "start_page": 3,
        "end_page": 10,
        "sections": [
            {"title": "Percentile Interpretation", "page": 3},
            {"title": "Percentile Tables", "page": 5},
        ],
    },
    "deped-g10-t1-measures-of-position-m5": {
        "document_id": "uslem-g10-q4-wk6-7-position-research",
        "start_page": 5,
        "end_page": 10,
        "sections": [
            {"title": "Grouped Percentile Tables", "page": 5},
        ],
    },
    "deped-g10-t1-statistical-plots": {
        "document_id": "uslem-g10-q4-wk8-9-position-analysis",
        "start_page": 4,
        "end_page": 10,
        "sections": [
            {"title": "Five-Number Summary & Data Analysis", "page": 4},
        ],
    },

    # =========================================================================
    # GRADE 10 — SECOND TERM
    # =========================================================================
    # Weeks 3-4, 6: Discriminant, Sum/Product of Roots & Radical Equations (5 related modules)
    "deped-g10-t2-discriminant-radical-equations": {
        "document_id": "slem-g9-q1-wk3-discriminant-roots",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Nature of Roots (Discriminant)", "page": 4},
            {"title": "Sum & Product of Roots", "page": 6},
        ],
    },
    "deped-g10-t2-discriminant-radical-equations-m2": {
        "document_id": "slem-g9-q1-wk3-discriminant-roots",
        "start_page": 4,
        "end_page": 10,
        "sections": [
            {"title": "Computing the Discriminant", "page": 4},
        ],
    },
    "deped-g10-t2-discriminant-radical-equations-m3": {
        "document_id": "slem-g9-q1-wk3-discriminant-roots",
        "start_page": 6,
        "end_page": 10,
        "sections": [
            {"title": "Sum & Product of Roots", "page": 6},
        ],
    },
    "deped-g10-t2-discriminant-radical-equations-m4": {
        "document_id": "slem-g9-q2-wk8-radical-equations",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Overview", "page": 2},
            {"title": "Solving Radical Equations", "page": 6},
        ],
    },
    "deped-g10-t2-discriminant-radical-equations-m5": {
        "document_id": "slem-g9-q2-wk8-radical-equations",
        "start_page": 6,
        "end_page": 10,
        "sections": [
            {"title": "Radical Equations Leading to Quadratics", "page": 7},
        ],
    },
    # Weeks 3-5: Determining Quadratic Functions (verified Grade 9 Q1 Wk8 SLeM)
    "deped-g10-t2-determining-quadratic-functions": {
        "document_id": "slem-g9-q1-wk8-quadratic-function",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Finding the Equation of a Quadratic Function", "page": 2},
        ],
    },
    # Weeks 3-4: Equations Reducible to Quadratics (shared Grade 9 Q1 Wk4 SLeM)
    "deped-g10-t2-reducible-to-quadratics": {
        "document_id": "slem-g9-q1-wk4-transformable-quadratics",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Equations Transformable to Quadratics", "page": 2},
        ],
    },
    # Weeks 6-10: Coordinate Geometry of Circles (verified Grade 10 Q2 Wk8 SLeM)
    "deped-g10-t2-coordinate-geometry-circles": {
        "document_id": "slem-g10-q2-wk8-equation-of-circle",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Center-Radius & General Form", "page": 2},
        ],
    },

    # =========================================================================
    # GRADE 10 — THIRD TERM
    # =========================================================================
    # Weeks 7-8: Central & Inscribed Angles (verified Grade 10 Q2 Wk4 SLeM)
    "deped-g10-t3-circle-theorems": {
        "document_id": "slem-g10-q2-wk4-arcs-inscribed-angles",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Arcs & Inscribed Angles", "page": 2},
        ],
    },
    # Weeks 7-9: Chords, Secants & Tangents (verified Grade 10 Q2 Wk5 SLeM)
    "deped-g10-t3-chords-secants-tangents": {
        "document_id": "slem-g10-q2-wk5-tangents-secants",
        "start_page": 1,
        "end_page": 10,
        "sections": [
            {"title": "Tangents & Secants", "page": 4},
            {"title": "Segments Formed by Chords, Secants & Tangents", "page": 6},
        ],
    },
    # Weeks 9-10: Areas of Sectors & Segments (shared Grade 10 Q2 Wk5 SLeM, starting at p.8)
    "deped-g10-t3-sectors-and-segments": {
        "document_id": "slem-g10-q2-wk5-tangents-secants",
        "start_page": 8,
        "end_page": 10,
        "sections": [
            {"title": "Segments & Sectors of a Circle", "page": 8},
        ],
    },

    # =========================================================================
    # VERIFIED DEPED TEACHING MODULES FILLING PREVIOUSLY MISSING TOPICS
    # =========================================================================
    # --- Grade 7 (2 filled) ---
    "deped-g7-t2-volumes-of-solids": {
        "document_id": "deped-g6-q4-mod2-volumes",
        "start_page": 7,
        "end_page": 21,
        "relevant_pages": "Lesson 1 (pp. 7–12) & Lesson 2 Word Problems (pp. 18–21)",
        "explanation_summary": (
            "Explains volume formulas for cylinders and rectangular/square pyramids with "
            "worked examples and four-step word problem solutions."
        ),
        "sections": [
            {"title": "Lesson 1: Volume of Cylinders & Pyramids", "page": 7},
            {"title": "Worked Examples", "page": 9},
            {"title": "Lesson 2: Word Problems", "page": 18},
        ],
    },
    "deped-g7-t3-scientific-notation-probability": {
        "document_id": "deped-g7-q1-mod10-scientific-notation",
        "start_page": 7,
        "end_page": 15,
        "relevant_pages": "Lesson 1: Scientific Notation (pp. 7–15)",
        "explanation_summary": (
            "Explains how to write very large and very small numbers in scientific notation "
            "and convert scientific notation back to standard form step-by-step."
        ),
        "sections": [
            {"title": "Lesson 1: Scientific Notation", "page": 7},
            {"title": "Steps & Worked Examples", "page": 9},
            {"title": "Converting to Standard Form", "page": 13},
        ],
    },

    # --- Grade 8 (5 filled; shares Volumes module without duplicating) ---
    "deped-g8-t2-volumes-pyramids-cones-spheres": {
        "document_id": "deped-g6-q4-mod2-volumes",
        "start_page": 9,
        "end_page": 23,
        "relevant_pages": "Pyramids, Cones & Spheres (pp. 9–12, 18–23)",
        "explanation_summary": (
            "Explains how to compute volumes of pyramids, cones, and spheres with step-by-step "
            "worked examples and real-world container applications."
        ),
        "sections": [
            {"title": "Volume of Pyramids", "page": 9},
            {"title": "Volume of Cones & Spheres", "page": 10},
            {"title": "Word Problems", "page": 18},
        ],
    },
    "deped-g8-t2-pythagorean-theorem": {
        "document_id": "deped-g9-q3-mod15-pythagorean-theorem",
        "start_page": 7,
        "end_page": 15,
        "relevant_pages": "Lesson 1: The Pythagorean Theorem (pp. 7–15)",
        "explanation_summary": (
            "Explains the Pythagorean Theorem (a² + b² = c²) with worked examples for finding "
            "unknown legs, hypotenuses, and real-world distances."
        ),
        "sections": [
            {"title": "Lesson 1: Pythagorean Theorem", "page": 7},
            {"title": "Worked Examples", "page": 10},
        ],
    },
    "deped-g8-t2-triangle-inequalities": {
        "document_id": "deped-g8-q4-mod1-triangle-inequalities",
        "start_page": 9,
        "end_page": 21,
        "relevant_pages": "Lesson 1: Theorems on Triangle Inequalities (pp. 9–21)",
        "explanation_summary": (
            "Explains side-angle relationships, Exterior Angle Inequality, and the Triangle "
            "Inequality Theorem with worked diagrams and examples."
        ),
        "sections": [
            {"title": "Lesson 1: Triangle Inequalities", "page": 9},
            {"title": "Theorems & Worked Examples", "page": 12},
        ],
    },
    "deped-g8-t3-measures-of-variability": {
        "document_id": "deped-g7-q4-mod5-measures-variability",
        "start_page": 8,
        "end_page": 18,
        "relevant_pages": "Lesson 1: Range, Average Deviation, Variance & SD (pp. 8–18)",
        "explanation_summary": (
            "Explains how to calculate range, mean/average deviation, variance, and standard "
            "deviation for ungrouped data with step-by-step tables."
        ),
        "sections": [
            {"title": "Lesson 1: Measures of Variability", "page": 8},
            {"title": "Concept & Worked Solutions", "page": 10},
        ],
    },
    "deped-g8-t3-counting-principle-probability": {
        "document_id": "deped-g8-q4-mod7-counting-methods",
        "start_page": 8,
        "end_page": 17,
        "relevant_pages": "Lesson 1: Counting Techniques & Fundamental Counting Principle (pp. 8–17)",
        "explanation_summary": (
            "Explains systematic listing, tables, tree diagrams, and the Fundamental Counting "
            "Principle with worked multi-stage counting examples."
        ),
        "sections": [
            {"title": "Lesson 1: Counting Methods", "page": 8},
            {"title": "Fundamental Counting Principle", "page": 13},
        ],
    },

    # --- Grade 9 (all 14 previously missing modules filled) ---
    "deped-g9-t1-parallelograms-transversals": {
        "document_id": "deped-g9-q3-mod1-parallelogram-conditions",
        "start_page": 7,
        "end_page": 14,
        "relevant_pages": "Lesson 1: Conditions for a Parallelogram (pp. 7–14)",
        "explanation_summary": (
            "Explains the theorems and conditions proving a quadrilateral is a parallelogram "
            "using opposite sides, opposite angles, and diagonals."
        ),
        "sections": [
            {"title": "Lesson 1: Conditions for a Parallelogram", "page": 7},
            {"title": "Parallelogram Theorems", "page": 9},
        ],
    },
    "deped-g9-t1-parallelograms-transversals-m2": {
        "document_id": "deped-g9-q3-mod2-parallelogram-properties",
        "start_page": 8,
        "end_page": 13,
        "relevant_pages": "Lesson 1: Opposite Sides & Opposite Angles (pp. 8–13)",
        "explanation_summary": (
            "Explains how to equate congruent opposite sides and opposite angles in "
            "parallelograms to solve for unknown variables."
        ),
        "sections": [
            {"title": "Opposite Sides & Angles", "page": 10},
            {"title": "Worked Algebraic Examples", "page": 11},
        ],
    },
    "deped-g9-t1-parallelograms-transversals-m3": {
        "document_id": "deped-g9-q3-mod2-parallelogram-properties",
        "start_page": 14,
        "end_page": 18,
        "relevant_pages": "Consecutive Angles & Bisecting Diagonals (pp. 14–18)",
        "explanation_summary": (
            "Explains supplementary consecutive angles and bisecting diagonals of "
            "parallelograms with step-by-step worked solutions."
        ),
        "sections": [
            {"title": "Consecutive Angles", "page": 14},
            {"title": "Bisecting Diagonals", "page": 15},
        ],
    },
    "deped-g9-t1-parallelograms-transversals-m4": {
        "document_id": "deped-g9-q3-mod5-special-parallelograms",
        "start_page": 6,
        "end_page": 12,
        "relevant_pages": "Lesson 1: Rectangles, Rhombuses & Squares (pp. 6–12)",
        "explanation_summary": (
            "Explains and proves the diagonal and angle properties of special parallelograms "
            "(rectangles, rhombuses, and squares)."
        ),
        "sections": [
            {"title": "Lesson 1: Special Parallelograms", "page": 6},
            {"title": "Theorems & Proofs", "page": 8},
        ],
    },
    "deped-g9-t1-parallelograms-transversals-m5": {
        "document_id": "deped-g9-q3-mod6-midline-theorem",
        "start_page": 6,
        "end_page": 12,
        "relevant_pages": "Lesson 1: Midline Theorem (pp. 6–12)",
        "explanation_summary": (
            "Explains and proves the Triangle Midline Theorem and demonstrates how to find "
            "midsegment and parallel base lengths."
        ),
        "sections": [
            {"title": "Lesson 1: Midline Theorem", "page": 6},
            {"title": "Proof & Examples", "page": 7},
        ],
    },
    "deped-g9-t2-kite-properties": {
        "document_id": "deped-g9-q3-mod7-trapezoids-kites",
        "start_page": 7,
        "end_page": 23,
        "relevant_pages": "Trapezoids (pp. 7–16) & Kites (pp. 17–23)",
        "explanation_summary": (
            "Explains and proves theorems on trapezoids, trapezoid medians, isosceles "
            "trapezoids, and kites (perpendicular and bisecting diagonals) with worked solutions."
        ),
        "sections": [
            {"title": "Trapezoids & Medians", "page": 7},
            {"title": "Worked Trapezoid Examples", "page": 15},
            {"title": "Kite Theorems & Examples", "page": 17},
        ],
    },
    "deped-g9-t2-triangle-congruence": {
        "document_id": "deped-g8-q3-mod4-triangle-congruence",
        "start_page": 9,
        "end_page": 24,
        "relevant_pages": "Lesson 1: SAS, ASA & SSS Congruence Postulates (pp. 9–24)",
        "explanation_summary": (
            "Explains congruent triangles and the SAS, ASA, and SSS Triangle Congruence "
            "Postulates with clear diagrams and worked examples."
        ),
        "sections": [
            {"title": "Lesson 1: Congruence Postulates", "page": 9},
            {"title": "SAS, ASA & SSS Explanations", "page": 13},
        ],
    },
    "deped-g9-t3-compound-probability": {
        "document_id": "deped-g10-q3-mod29-compound-events",
        "start_page": 8,
        "end_page": 20,
        "relevant_pages": "Lesson 1: Compound Events, Union & Intersection (pp. 8–20)",
        "explanation_summary": (
            "Explains sample spaces, Venn diagrams, and the union and intersection of "
            "compound events with worked probability examples."
        ),
        "sections": [
            {"title": "Lesson 1: Compound Events", "page": 8},
            {"title": "Venn Diagrams & Union/Intersection", "page": 13},
        ],
    },
    "deped-g9-t3-triangle-theorems": {
        "document_id": "deped-g9-q3-mod13-special-right-triangles",
        "start_page": 8,
        "end_page": 14,
        "relevant_pages": "Lesson 1: Special Right Triangle Theorems (pp. 8–14)",
        "explanation_summary": (
            "Explains and proves the 45°-45°-90° and 30°-60°-90° Special Right Triangle "
            "Theorems with step-by-step side-length calculations."
        ),
        "sections": [
            {"title": "Lesson 1: Special Right Triangles", "page": 8},
            {"title": "30-60-90 & 45-45-90 Theorems", "page": 10},
        ],
    },
    "deped-g9-t3-right-triangle-trig": {
        "document_id": "deped-g9-q4-mod1-trig-sohcahtoa",
        "start_page": 7,
        "end_page": 13,
        "relevant_pages": "Lesson 1: Trigonometric Ratios SOH-CAH-TOA (pp. 7–13)",
        "explanation_summary": (
            "Explains opposite, adjacent, and hypotenuse sides and how to compute sine, "
            "cosine, and tangent ratios in right triangles."
        ),
        "sections": [
            {"title": "Lesson 1: SOH-CAH-TOA", "page": 7},
            {"title": "Summary & Examples", "page": 10},
        ],
    },
    "deped-g9-t3-right-triangle-trig-m2": {
        "document_id": "deped-g9-q4-mod1-trig-sohcahtoa",
        "start_page": 8,
        "end_page": 13,
        "relevant_pages": "Primary Trig Ratios Examples & Practice (pp. 8–13)",
        "explanation_summary": (
            "Walks through computing primary trigonometric ratios (sin, cos, tan) in "
            "right triangles with worked solutions."
        ),
        "sections": [
            {"title": "Worked Ratios", "page": 8},
            {"title": "Generalization", "page": 10},
        ],
    },
    "deped-g9-t3-right-triangle-trig-m3": {
        "document_id": "deped-g9-q4-mod2-trig-reciprocal",
        "start_page": 7,
        "end_page": 14,
        "relevant_pages": "Lesson 1: Cosecant, Secant & Cotangent (pp. 7–14)",
        "explanation_summary": (
            "Explains the reciprocal trigonometric ratios (csc, sec, cot) with step-by-step "
            "worked right-triangle examples."
        ),
        "sections": [
            {"title": "Lesson 1: Reciprocal Ratios", "page": 7},
            {"title": "Worked Examples", "page": 9},
        ],
    },
    "deped-g9-t3-right-triangle-trig-m4": {
        "document_id": "deped-g9-q4-mod3-trig-special-angles",
        "start_page": 7,
        "end_page": 20,
        "relevant_pages": "Lesson 1: Special Angles 30°, 45°, 60° (pp. 7–20)",
        "explanation_summary": (
            "Explains how to derive and evaluate exact trigonometric values for 30°, 45°, "
            "and 60° special angles with worked solutions."
        ),
        "sections": [
            {"title": "Lesson 1: Special Angles", "page": 7},
            {"title": "Exact Values & Examples", "page": 13},
        ],
    },
    "deped-g9-t3-right-triangle-trig-m5": {
        "document_id": "deped-g9-q4-mod6-right-triangle-problems",
        "start_page": 8,
        "end_page": 18,
        "relevant_pages": "Lesson 1: Right Triangle & Elevation/Depression Problems (pp. 8–18)",
        "explanation_summary": (
            "Explains how to solve real-world right triangle problems including angles of "
            "elevation and depression with labeled diagrams and solutions."
        ),
        "sections": [
            {"title": "Lesson 1: Solving Right Triangles", "page": 8},
            {"title": "Worked Word Problems", "page": 10},
        ],
    },

    # --- Grade 10 (6 filled; shares Mod29 with Grade 9 without duplicating) ---
    "deped-g10-t1-oblique-triangles": {
        "document_id": "deped-g9-q4-mod9-oblique-triangles",
        "start_page": 8,
        "end_page": 17,
        "relevant_pages": "Lesson 1: Oblique Triangles — Laws of Sines & Cosines (pp. 8–17)",
        "explanation_summary": (
            "Explains when and how to apply the Law of Sines and Law of Cosines to solve "
            "oblique triangle problems with step-by-step worked examples."
        ),
        "sections": [
            {"title": "Lesson 1: Oblique Triangles", "page": 8},
            {"title": "Illustrative Examples", "page": 10},
        ],
    },
    "deped-g10-t3-probability-events": {
        "document_id": "deped-g10-q3-mod30-mutually-exclusive",
        "start_page": 8,
        "end_page": 20,
        "relevant_pages": "Lesson 1: Mutually Exclusive & Inclusive Events (pp. 8–20)",
        "explanation_summary": (
            "Explains mutually exclusive vs. non-mutually exclusive events and the Addition "
            "Rule P(A ∪ B) with worked examples."
        ),
        "sections": [
            {"title": "Lesson 1: Mutually Exclusive Events", "page": 8},
            {"title": "Addition Rule & Examples", "page": 10},
        ],
    },
    "deped-g10-t3-probability-events-m2": {
        "document_id": "deped-g10-q3-mod29-compound-events",
        "start_page": 8,
        "end_page": 20,
        "relevant_pages": "Lesson 1: Sample Spaces, Union & Intersection (pp. 8–20)",
        "explanation_summary": (
            "Explains sample spaces, Venn diagrams, and union/intersection of compound "
            "events with step-by-step examples."
        ),
        "sections": [
            {"title": "Lesson 1: Compound Events", "page": 8},
            {"title": "Union & Intersection", "page": 13},
        ],
    },
    "deped-g10-t3-probability-events-m3": {
        "document_id": "deped-g10-q3-mod30-mutually-exclusive",
        "start_page": 10,
        "end_page": 20,
        "relevant_pages": "Addition Rule P(A ∪ B) & Worked Examples (pp. 10–20)",
        "explanation_summary": (
            "Demonstrates how to apply P(A ∪ B) = P(A) + P(B) for disjoint events and "
            "subtract P(A ∩ B) for overlapping events."
        ),
        "sections": [
            {"title": "Addition Rule Concepts", "page": 10},
            {"title": "Worked Card & Number Examples", "page": 12},
        ],
    },
    "deped-g10-t3-probability-events-m4": {
        "document_id": "deped-g10-q3-mod31-independent-dependent",
        "start_page": 8,
        "end_page": 13,
        "relevant_pages": "Lesson 1: Independent Events (pp. 8–13)",
        "explanation_summary": (
            "Explains independent events and the Multiplication Rule P(A and B) = P(A)·P(B) "
            "for draws with replacement, coins, and dice."
        ),
        "sections": [
            {"title": "Lesson 1: Independent & Dependent Events", "page": 8},
            {"title": "Independent Events Examples", "page": 11},
        ],
    },
    "deped-g10-t3-probability-events-m5": {
        "document_id": "deped-g10-q3-mod31-independent-dependent",
        "start_page": 14,
        "end_page": 19,
        "relevant_pages": "Dependent Events Without Replacement (pp. 14–19)",
        "explanation_summary": (
            "Explains dependent events and conditional probability when drawing without "
            "replacement, with worked tables and word problems."
        ),
        "sections": [
            {"title": "Draws Without Replacement", "page": 14},
            {"title": "Word Problems", "page": 18},
        ],
    },

    # =========================================================================
    # REVISED K-10 (MATATAG) & SHS DEPED LR PORTAL MATERIALS (6 TOPICS FILLED)
    # =========================================================================
    "deped-g7-t1-financial-planning": {
        "document_id": "deped-g7-q1-wk5-financial-planning",
        "start_page": 3,
        "end_page": 20,
        "relevant_pages": "Discounts, Commission, Sales Tax & Simple Interest (pp. 3–20)",
        "explanation_summary": (
            "Applies percentage concepts to real-world money problems including discounts, "
            "markdowns, commission, sales tax, simple interest, and financial planning."
        ),
        "sections": [
            {"title": "Discounts & Sales Price", "page": 3},
            {"title": "Commission & Sales Tax", "page": 10},
            {"title": "Simple Interest & Money Problems", "page": 15},
        ],
    },
    "deped-g7-t1-rates-and-speed": {
        "document_id": "deped-g7-q1-wk6-rates-and-speed",
        "start_page": 10,
        "end_page": 25,
        "relevant_pages": "Rates & Unit Rates (pp. 10–20) & Speed Problems (pp. 21–25)",
        "explanation_summary": (
            "Covers identifying and computing rates, unit rates, and solving distance, "
            "rate, and speed word problems with guided activities."
        ),
        "sections": [
            {"title": "Financial Planning Review", "page": 3},
            {"title": "Identifying & Computing Rates", "page": 10},
            {"title": "Solving Rate & Speed Problems", "page": 21},
        ],
    },
    "deped-g8-t2-consumer-mathematics": {
        "document_id": "deped-g8-q2-wk8-consumer-mathematics",
        "start_page": 3,
        "end_page": 8,
        "relevant_pages": "Financial Planning & Consumer Math Activities (pp. 3–8)",
        "explanation_summary": (
            "Applies financial problem-solving to earning money, profit and loss, "
            "best-value buys, and installment plans."
        ),
        "sections": [
            {"title": "Recall Financial Planning", "page": 3},
            {"title": "Profit, Loss, Best Buys & Installment Plans", "page": 4},
            {"title": "Financial Problem-Solving Scenarios", "page": 5},
        ],
    },
    "deped-g10-t1-geometric-transformations": {
        "document_id": "deped-g10-q1-wk4-geometric-transformations",
        "start_page": 3,
        "end_page": 16,
        "relevant_pages": "Cartesian Plane, Translations, Reflections & Rotations (pp. 3–16)",
        "explanation_summary": (
            "Explains rigid geometric transformations on the Cartesian plane—translations, "
            "reflections, and rotations—with coordinate rules, diagrams, and worked examples."
        ),
        "sections": [
            {"title": "Cartesian Plane Review", "page": 5},
            {"title": "Translations", "page": 8},
            {"title": "Reflections", "page": 12},
            {"title": "Rotations", "page": 14},
        ],
    },
    "deped-g10-t1-absolute-value": {
        "document_id": "deped-g10-q1-wk8-absolute-value",
        "start_page": 3,
        "end_page": 16,
        "relevant_pages": "Absolute Value Equations (pp. 5–9) & Inequalities (pp. 10–16)",
        "explanation_summary": (
            "Explains step-by-step methods for solving linear and non-linear absolute value "
            "equations and inequalities, expressing solutions in interval and set notation."
        ),
        "sections": [
            {"title": "Solving Absolute Value Equations", "page": 6},
            {"title": "Solving Absolute Value Inequalities", "page": 10},
            {"title": "Interval Notation & Worked Examples", "page": 11},
        ],
    },
    "deped-g10-t3-financial-mathematics": {
        "document_id": "deped-shs-q2-mod6-financial-math",
        "start_page": 8,
        "end_page": 23,
        "relevant_pages": "Simple Interest (pp. 8–14) & Compound Interest (pp. 15–23)",
        "explanation_summary": (
            "Explains simple interest (I = Prt), compound interest (F = P(1 + i)^n), "
            "maturity value, present value, and comparing simple vs. compound interest "
            "with formula tables and worked examples."
        ),
        "sections": [
            {"title": "Simple Interest Definitions & Formulas", "page": 10},
            {"title": "Compound Interest & Worked Examples", "page": 15},
            {"title": "Simple vs. Compound Interest", "page": 18},
        ],
    },
}


def resolve_document_path(document_id):
    """Return an existing verified Path for `document_id`, or None if missing."""
    doc = VERIFIED_PDF_DOCUMENTS.get(document_id)
    if not doc:
        return None
    primary = LEARNING_MATERIALS_ROOT / doc["relative_path"]
    if primary.is_file():
        return primary
    fallback_rel = doc.get("fallback_repo_path")
    if fallback_rel:
        fallback = REPO_ROOT / fallback_rel
        if fallback.is_file():
            return fallback
    return None


def verify_document_file(document_id):
    """Verify a registered PDF exists on disk, has PDF magic bytes, and matches SHA-256."""
    doc = VERIFIED_PDF_DOCUMENTS.get(document_id)
    if not doc:
        return False, "Unregistered document_id", None
    path = resolve_document_path(document_id)
    if path is None:
        return False, f"File missing for {document_id}", None
    raw = path.read_bytes()
    if not raw.startswith(b"%PDF-"):
        return False, f"Invalid PDF header for {document_id}", path
    digest = hashlib.sha256(raw).hexdigest()
    expected_sha = doc.get("sha256")
    if expected_sha and digest != expected_sha:
        return False, f"SHA-256 mismatch for {document_id}", path
    return True, "verified", path


def get_pdf_attachment(package_id):
    """Return public PDF metadata for an inventory package_id."""
    attachment = PACKAGE_PDF_ATTACHMENTS.get(package_id)
    if not attachment:
        return {
            "available": False,
            "status_label": PDF_UNAVAILABLE_LABEL,
            "document_id": None,
            "filename": None,
            "page_count": 0,
            "start_page": 1,
            "end_page": 0,
            "size_bytes": 0,
            "sections": [],
            "document_attribution": None,
        }
    doc = VERIFIED_PDF_DOCUMENTS.get(attachment["document_id"])
    path = resolve_document_path(attachment["document_id"]) if doc else None
    if not doc or path is None:
        return {
            "available": False,
            "status_label": PDF_UNAVAILABLE_LABEL,
            "document_id": attachment["document_id"],
            "filename": None,
            "page_count": 0,
            "start_page": 1,
            "end_page": 0,
            "size_bytes": 0,
            "sections": [],
            "document_attribution": None,
        }
    return {
        "available": True,
        "status_label": PDF_AVAILABLE_LABEL,
        "document_id": doc["document_id"],
        "filename": doc["download_filename"],
        "page_count": doc["page_count"],
        "start_page": attachment.get("start_page", 1),
        "end_page": attachment.get("end_page", doc["page_count"]),
        "size_bytes": doc.get("size_bytes") or path.stat().st_size,
        "sections": [dict(s) for s in attachment.get("sections", [])],
        "document_attribution": {
            "original_title": doc["original_title"],
            "original_grade": doc["original_grade"],
            "original_quarter": doc["original_quarter"],
            "original_edition": doc["original_edition"],
            "issuer": doc["issuer"],
            "source_url": doc.get("source_url") or DEPED_LR_PORTAL_URL,
            "relevant_pages": attachment.get("relevant_pages")
            or f"pp. {attachment.get('start_page', 1)}–{attachment.get('end_page', doc['page_count'])}",
            "explanation_summary": attachment.get("explanation_summary")
            or doc.get("explanation_summary")
            or "",
        },
    }


def verify_all_attached_pdfs():
    """Validate every registered PDF attachment (for automated checks and tests)."""
    errors = []
    for pkg_id, attachment in PACKAGE_PDF_ATTACHMENTS.items():
        doc_id = attachment.get("document_id")
        ok, reason, _ = verify_document_file(doc_id)
        if not ok:
            errors.append(f"{pkg_id}: {reason}")
            continue
        doc = VERIFIED_PDF_DOCUMENTS[doc_id]
        start_page = attachment.get("start_page", 1)
        end_page = attachment.get("end_page", doc["page_count"])
        if not (1 <= start_page <= doc["page_count"]):
            errors.append(f"{pkg_id}: invalid start_page {start_page}")
        if not (start_page <= end_page <= doc["page_count"]):
            errors.append(f"{pkg_id}: invalid end_page {end_page}")
    return errors
