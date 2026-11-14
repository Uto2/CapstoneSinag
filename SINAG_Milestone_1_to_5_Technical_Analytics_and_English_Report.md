# SINAG Curriculum & Experience Plan — Complete Technical Report (With Code Analytics) & Pure English Explanation

---

## PART I: SUPER-DETAILED TECHNICAL & CODE ANALYTICS REPORT

### 1. Executive Codebase & Repository Analytics

Across the execution of **Milestones 1 through 5** of [`SINAG_Curriculum_and_Experience_Plan.md`](file:///D:/Sinag/SINAG_Curriculum_and_Experience_Plan.md), the codebase was expanded and hardened across the Django/DRF backend (`sinag_backend`), the shared React Native/TypeScript UI library (`sinag_shared`), the Student mobile/web app (`sinag_student`), the Teacher mobile/web app (`sinag_teacher`), and the Admin/Onboarding portals (`sinag_admin`, `sinag_appadmin`).

#### 1.1 High-Level Git & Code Volume Metrics
| Metric | Value | Notes |
| :--- | :--- | :--- |
| **Tracked Files Modified (`git diff`)** | `65` files | `+5,283` insertions / `-1,734` deletions (net `+3,549` lines in tracked files) |
| **New Production & Test Modules Created** | `9` core files | `3,705` lines of new Python, TypeScript, and HTML template code |
| **Total Active Lines in Touched Curriculum/UI Modules** | `16,892` LOC | Across the 15 primary backend & frontend files listed in Section 1.2 |
| **Automated Backend Tests Executed** | `54` tests | `100%` pass rate (`0` failures, `0` errors) |
| **Answer-Pattern & Grading Step Audit** | `989` steps | `0` blocking issues (`manage.py audit_answer_patterns`) |
| **Frontend TypeScript & Visual Engine Suites** | `4` suites | Student & Teacher `tsc --noEmit` (`0` errors) + `test:visual` (`100%` pass) |
| **Database Query Budget (`MyLessonModulesView`)** | `<= 15` queries | Subskill error detection added `0` extra SQL queries via annotated bulk `Count` |

#### 1.2 File-by-File Code Analytics Table
| Layer | File | Total LOC | Role & Key Technical Additions |
| :--- | :--- | :---: | :--- |
| **Backend (Curriculum)** | [`curriculum_inventory.py`](file:///D:/Sinag/sinag_backend/sinag_core/curriculum_inventory.py) | `1,022` | 14-topic `STARTER_CURRICULUM_INVENTORY`, `MEASUREMENT_SEQUENCE_CLASSIFICATION`, `FIVE_MODULE_COVERAGE_SHEET` (`70` slots), `public_source_metadata()` stripping `answer_key_pages`, and validation helpers. |
| **Backend (Curriculum)** | [`deped_starter_modules.py`](file:///D:/Sinag/sinag_backend/sinag_core/deped_starter_modules.py) | `3,466` | 14 Slot 1/5 starter specs, Grade 7 Measurement pilot (`MAT7-T2-MG-W3`), graded visual steps across Grades 7–10, SHA-256 content fingerprinting (`_starter_item_hash`), and non-destructive `provision_starter_modules_for_class()` / `upgrade_starter_packages_for_class()`. |
| **Backend (Curriculum)** | [`deped_expansion_modules.py`](file:///D:/Sinag/sinag_backend/sinag_core/deped_expansion_modules.py) | `767` | Milestone 5 expansion engine: `ALL_TOPIC_EXPANSION_BLUEPRINTS`, `G7_MEASUREMENT_EXPANSION_SLOTS` (Modules 2B–2E), and `DEPED_EXPANSION_STARTER_MODULES` (`56` Slot 2–5 module specs). |
| **Backend (API)** | [`views_curriculum.py`](file:///D:/Sinag/sinag_backend/api/views_curriculum.py) | `963` | `MyLessonModulesView` emitting `required_skills_detail` (`enforced_by_server=True`, with cross-term `term_number`) and `parent_skill_detail` (`relationship="topic_grouping"`, `enforced_by_server=False`). |
| **Backend (API)** | [`views_classroom.py`](file:///D:/Sinag/sinag_backend/api/views_classroom.py) | `578` | `ClassroomViewSet.starter_packages` (`GET`/`POST` `/api/v1/classes/<id>/starter-packages/`) returning `inventory`, `coverage_sheet` (`5/5`), and applying non-destructive 5-module upgrades. |
| **Backend (Adaptive)** | [`recommendations.py`](file:///D:/Sinag/sinag_backend/api/recommendations.py) | `165` | Zero-extra-query subskill struggle detection (`Count('interactions', filter=...)`) emitting `recommended_focus` (`M7-Q2-M1-ESTIMATION` vs. `M7-Q2-M2-CONVERSION`, `keep_earned_access=True`). |
| **Backend (Emails)** | [`email_branding.py`](file:///D:/Sinag/sinag_backend/api/email_branding.py) + 4 HTML templates | `403` | `attach_sinag_logo()` inline MIME `Content-ID: <sinag_logo>` attachment + unified Landing Page card templates (`base_email.html`, `password_reset.html`, `school_invitation.html`, `teacher_welcome.html`). |
| **Backend (Seeds)** | [`seed_demo_accounts.py`](file:///D:/Sinag/sinag_backend/sinag_core/management/commands/seed_demo_accounts.py) | `94` | Added `--seed-pilot-curriculum` flag to provision all 14 BOW skills and 5/5 modules (`DEMO-G7` to `DEMO-G10` + `7LXUWO`) on local PostgreSQL and Supabase Cloud. |
| **Backend (Tests)** | [`tests_milestone4_integration.py`](file:///D:/Sinag/sinag_backend/api/tests_milestone4_integration.py) + [`tests_starter_curriculum_pilot.py`](file:///D:/Sinag/sinag_backend/api/tests_starter_curriculum_pilot.py) | `911` | End-to-end automated integration tests covering inventory validation, answer-key stripping, non-destructive upgrades, Skill Tree separation, subskill recommendations, G7–G10 visual grading + replay idempotency, and 5/5 expansion provisioning. |
| **Frontend (Shared UI)** | [`MobileChoiceSheet.tsx`](file:///D:/Sinag/sinag_shared/MobileChoiceSheet.tsx) | `786` | Reusable `CompactChoiceField` and `MobileChoiceSheet` with search input, trimester filter pills (`All`, `T1`, `T2`, `T3`), and selected state badges. |
| **Frontend (Visual Math)** | [`NumericVisualAnswer.tsx`](file:///D:/Sinag/sinag_shared/visual/NumericVisualAnswer.tsx) + [`visual_topic_modes.json`](file:///D:/Sinag/sinag_shared/adaptive/visual_topic_modes.json) | `2,202` | Approved `number_line` (G7) and `cartesian` (G8) modes; dynamic `board.bbox` (`[0, 20, 200, -20]`) and `board.snap_size` (`25`) support on `point1d` and `interval` number lines. |
| **Frontend (Teacher)** | [`TeacherClassWorkspace.tsx`](file:///D:/Sinag/sinag_shared/TeacherClassWorkspace.tsx) + [`TeacherReviewQueue.tsx`](file:///D:/Sinag/sinag_shared/TeacherReviewQueue.tsx) | `5,780` | Compact topic choosers, Teacher Activity Preview Modal with live read-only `MathEngineView`, `VISUAL WIDGET` badges in Review Queue, and 1-click `"Load 5/5 DepEd Curriculum Modules"` action card. |
| **Frontend (Student)** | [`skill-tree.tsx`](file:///D:/Sinag/sinag_student/src/app/%28tabs%29/skill-tree.tsx) | `1,532` | Visual and textual separation of `PREREQUISITE SKILLS (REQUIRED FOR ACCESS)` (solid gold/crimson bridges) vs. `TOPIC GROUPING / RECOMMENDED SEQUENCE` (dotted teal `#0D9488` line). |

---

### 2. Curriculum & Database Content Analytics (The 70-Module `5/5` Matrix)

#### 2.1 Grade-by-Grade & Slot-by-Slot Quantitative Breakdown
| Grade Level | Demo Class Code | Official BOW Topics | Slots per Topic | Total Modules (`LessonModule`) | Total Items (`LessonItem`) | Total Quiz Problems (`Problem`) | Total Graded Steps (`ScaffoldedStep`) | Graded Visual Widget Included |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Grade 7** | `DEMO-G7` & `7LXUWO` | `5` | `5/5` | **`25`** | `75` (`25` notes, `25` polls, `25` quizzes) | `125` | `130` | `number_line` (`point1d`: `1.25 m = 125 cm`) |
| **Grade 8** | `DEMO-G8` | `3` | `5/5` | **`15`** | `45` (`15` notes, `15` polls, `15` quizzes) | `75` | `78` | `cartesian` (`point`: `(1, 3)` on $y = 2x + 1$) |
| **Grade 9** | `DEMO-G9` | `3` | `5/5` | **`15`** | `45` (`15` notes, `15` polls, `15` quizzes) | `75` | `78` | `trig` (`trig_ratio`: $\tan(A) = 3/4 = 0.75$) |
| **Grade 10** | `DEMO-G10` | `3` | `5/5` | **`15`** | `45` (`15` notes, `15` polls, `15` quizzes) | `75` | `78` | `chart` (`value_read`: Box Plot $Q_3 = 7$) |
| **TOTAL** | **All 4 Grades** | **`14` Topics** | **`5/5` (`100%`)** | **`70` Modules** | **`210` Items** | **`350` Problems** | **`364` Steps** | **All 4 Grades Covered (`4/4`)** |

#### 2.2 Authorship & Source Provenance Analytics Across All 70 Slots
Every single module slot in [`FIVE_MODULE_COVERAGE_SHEET`](file:///D:/Sinag/sinag_backend/sinag_core/deped_expansion_modules.py#L645-L688) carries machine-readable provenance metadata:
- **`50` of `70` Slots (`71.4%`) — `authorship_type: "deped_original"` (`"Official DepEd Self-Learning Module"`)**:
  - Directly backed by specific DepEd Central Office Quarter SLMs with exact module numbers and page ranges (`source_pages`), while stripping `answer_key_pages` from student-facing API payloads.
- **`20` of `70` Slots (`28.6%`) — `authorship_type: "sinag_adaptation"` (`"SINAG adaptation based on DepEd material"`)**:
  - Explicitly fills the `official_module_gap` where DepEd published only 2 or 3 standalone SLM booklets for a competency, ensuring every topic reaches `5/5` modules without misrepresenting SINAG-authored adaptations as raw DepEd booklets.
- **`70` of `70` Slots (`100%`) — `weekly_guide_paired: True`**:
  - Pairs the DepEd MATATAG / Three-Term BOW Weekly Curriculum Guide as teacher/curriculum metadata without double-counting weekly guides as student-facing modules.

---

### 3. Architectural Flow & Milestone-by-Milestone Code Breakdown

```mermaid
flowchart TD
    subgraph M1["Milestone 1: Unified Branded Emails"]
        E1["views_auth.py / onboarding.py / views.py"] --> E2["email_branding.py (attach_sinag_logo CID)"]
        E2 --> E3["base_email.html + Landing Page Styling"]
    end

    subgraph M2["Milestone 2: Compact Mobile Topic Chooser"]
        U1["6 Teacher Screens"] --> U2["CompactChoiceField (Single-Row Trigger)"]
        U2 --> U3["MobileChoiceSheet (Search + T1/T2/T3 Filter)"]
    end

    subgraph M3_M5["Milestones 3 & 5: 5/5 Curriculum Inventory & Non-Destructive Provisioning"]
        C1["STARTER_CURRICULUM_INVENTORY (14 Topics)"] --> C2["FIVE_MODULE_COVERAGE_SHEET (70 Slots: 5/5)"]
        C2 --> C3["provision_starter_modules_for_class()"]
        C3 --> C4["SHA-256 Content Hash Check (Preserves Teacher Edits & Student History)"]
    end

    subgraph M4["Milestone 4: Skill Tree Clarity, Subskill Recommendations & Visual Math"]
        S1["MyLessonModulesView (<= 15 SQL Queries)"] --> S2["required_skills_detail (Enforced) vs. parent_skill_detail (Topic Grouping)"]
        S1 --> S3["recommendations.py (0-Extra-Query Subskill Struggle Detection)"]
        V1["NumericVisualAnswer.tsx (number_line / cartesian / trig / chart)"] --> V2["POST /api/v1/quests/<id>/answer/ (Idempotent BKT & XP Grading)"]
    end
```

#### 3.1 Milestone 1: Unified Landing-Page Transactional Emails
- **Files**: [`email_branding.py`](file:///D:/Sinag/sinag_backend/api/email_branding.py#L1-L55), [`base_email.html`](file:///D:/Sinag/sinag_backend/api/templates/api/email/base_email.html#L1-L131), [`password_reset.html`](file:///D:/Sinag/sinag_backend/api/templates/api/email/password_reset.html#L1-L48), [`school_invitation.html`](file:///D:/Sinag/sinag_backend/admin_engine/templates/admin_engine/email/school_invitation.html#L1-L89), [`teacher_welcome.html`](file:///D:/Sinag/sinag_backend/admin_engine/templates/admin_engine/email/teacher_welcome.html#L1-L80).
- **Technical Mechanism**:
  - `attach_sinag_logo(message)` reads [`D:\Sinag\output\logos\sinag-book-logo.png`](file:///D:/Sinag/output/logos/sinag-book-logo.png), attaches it as an inline `MIMEImage` with header `Content-ID: <sinag_logo>`, and sets `mixed_subtype = "related"` so Gmail and Outlook render `<img src="cid:sinag_logo">` immediately without external image blocking.
  - All 3 email senders (`RequestPasswordResetView` in [`views_auth.py`](file:///D:/Sinag/sinag_backend/api/views_auth.py), school onboarding approval in [`onboarding.py`](file:///D:/Sinag/sinag_backend/admin_engine/onboarding.py), and teacher account creation in [`views.py`](file:///D:/Sinag/sinag_backend/admin_engine/views.py)) inherit from `base_email.html` with warm cream surfaces (`#FFFDF9`), gold borders (`#FDE68A`), dark espresso headers (`#451A03`), and high-contrast credential callouts.

#### 3.2 Milestone 2: Shared Mobile Topic Chooser (`MobileChoiceSheet.tsx`)
- **Files**: [`MobileChoiceSheet.tsx`](file:///D:/Sinag/sinag_shared/MobileChoiceSheet.tsx#L1-L786) (`786` LOC), integrated across [`TeacherClassWorkspace.tsx`](file:///D:/Sinag/sinag_shared/TeacherClassWorkspace.tsx), [`math-tools.tsx`](file:///D:/Sinag/sinag_student/src/app/math-tools.tsx), [`TeacherTieredPool.tsx`](file:///D:/Sinag/sinag_shared/TeacherTieredPool.tsx), [`TeacherReviewQueue.tsx`](file:///D:/Sinag/sinag_shared/TeacherReviewQueue.tsx), [`TeacherAccessRulesScreen.tsx`](file:///D:/Sinag/sinag_shared/TeacherAccessRulesScreen.tsx), and [`TeacherInsights.tsx`](file:///D:/Sinag/sinag_shared/TeacherInsights.tsx).
- **Technical Mechanism**:
  - Replaced multi-row horizontal/wrapped chip walls with `CompactChoiceField`, which displays the currently selected skill, its trimester badge (`Trimester 1/2/3`), and item count in a single `52px` row.
  - Tapping opens `MobileChoiceSheet` with instant client-side substring search, trimester filter pills (`All`, `T1`, `T2`, `T3`), and accessible radio selection.

#### 3.3 Milestone 3: Curriculum Inventory, Grade 7 Measurement Pilot & Safe Class Upgrades
- **Files**: [`curriculum_inventory.py`](file:///D:/Sinag/sinag_backend/sinag_core/curriculum_inventory.py#L1-L855), [`deped_starter_modules.py`](file:///D:/Sinag/sinag_backend/sinag_core/deped_starter_modules.py#L480-L680), [`tests_starter_curriculum_pilot.py`](file:///D:/Sinag/sinag_backend/api/tests_starter_curriculum_pilot.py#L1-L344).
- **Technical Mechanism**:
  - Built `deped-g7-t2-measurement-units` (`MAT7-T2-MG-W3`) combining DepEd Grade 7 Quarter 2 Module 1 (*Approximating Measurement*, `M7-Q2-M1-ESTIMATION`) and Module 2 (*Converting Measurements*, `M7-Q2-M2-CONVERSION`) into a 5-part learning sequence (`cited_reading`, `worked_example`, `guided_practice`, `fresh_assessment`, `evidence_based_next_step`) mapped to 4 active `MicroSkill` records (`g7_t2_convert_metric_length_units`, `g7_t2_convert_metric_mass_units`, `g7_t2_convert_metric_capacity_units`, `g7_t2_convert_measures_across_si_and_customary_systems`).
  - `_starter_item_hash()` computes a canonical SHA-256 digest of each starter note, poll, and quest problem list. During `upgrade_starter_packages_for_class()`, any item whose current hash differs from `starter_content_hash` is recognized as teacher-edited and added to `preserved_teacher_edits` untouched; any quest with `QuestAttempt` or `Interaction` rows (`_quest_has_history()`) is added to `preserved_student_history` untouched.

#### 3.4 Milestone 4: Skill Tree Separation, Subskill Recommendations & Graded Visual Math (Grades 7–10)
- **Files**: [`views_curriculum.py`](file:///D:/Sinag/sinag_backend/api/views_curriculum.py#L792-L876), [`skill-tree.tsx`](file:///D:/Sinag/sinag_student/src/app/%28tabs%29/skill-tree.tsx#L120-L520), [`recommendations.py`](file:///D:/Sinag/sinag_backend/api/recommendations.py#L70-L165), [`NumericVisualAnswer.tsx`](file:///D:/Sinag/sinag_shared/visual/NumericVisualAnswer.tsx#L738-L802), [`visual_topic_modes.json`](file:///D:/Sinag/sinag_shared/adaptive/visual_topic_modes.json#L1-L484), [`tests_milestone4_integration.py`](file:///D:/Sinag/sinag_backend/api/tests_milestone4_integration.py#L1-L567).
- **Technical Mechanism**:
  1. **Skill Tree Prerequisites vs. Topic Grouping**:
     - `MyLessonModulesView` queries `ClassSkillPrerequisite` (`enforced_by_server=True`) separately from `Skill.parent_skill_id` (`relationship="topic_grouping"`, `enforced_by_server=False`).
     - In [`skill-tree.tsx`](file:///D:/Sinag/sinag_student/src/app/%28tabs%29/skill-tree.tsx), solid prerequisite bridges and `PREREQUISITE SKILLS (REQUIRED FOR ACCESS)` are rendered only for `required_skills_detail`, whereas `parent_skill_detail` renders a dotted teal line (`#0D9488`) and a separate `TOPIC GROUPING / RECOMMENDED SEQUENCE` card (*"Recommended sequence — does not lock access"*).
  2. **Zero-Extra-Query Subskill Recommendations**:
     - In [`recommendations.py`](file:///D:/Sinag/sinag_backend/api/recommendations.py#L70-L158), `ScaffoldedStep.objects.filter(...).annotate(student_wrong_count=Count('interactions', filter=Q(interactions__student=user, interactions__is_correct=False)))` piggybacks on the single bulk step query.
     - When `student_wrong_count >= 2` on `M7-Q2-M1-ESTIMATION` or `M7-Q2-M2-CONVERSION`, the API attaches `recommended_focus` (`focus_area`, `next_step="practice_then_fresh_question"`, `keep_earned_access=True`) while keeping total view queries at `<= 15`.
  3. **End-to-End Visual Answers (Grades 7–10)**:
     - Updated `Point1DLine` and `IntervalLine` in [`NumericVisualAnswer.tsx`](file:///D:/Sinag/sinag_shared/visual/NumericVisualAnswer.tsx#L738-L802) to derive `min`, `max`, and `step` from `config.board?.bbox` and `config.board?.snap_size`, plus adding a `125` quick-tick chip and accessible numeric input for `[0, 20, 200, -20]`.
     - Verified server grading (`grade_visual_answer` in `api/visual_Config.py`) and replay idempotency across all 4 grades:
       - **Grade 7 (`MAT7-T2-MG-W3` P3)**: `number_line` (`point1d`, `expected={"value": 125}`).
       - **Grade 8 (`MAT8-T2-NA-W8` P5 Step 2)**: `cartesian` (`point`, `expected={"point": [1, 3]}`).
       - **Grade 9 (`MAT9-T3-MG-W6` P4)**: `trig` (`trig_ratio`, `expected={"ratio": "tan", "opposite_side": "BC", "adjacent_side": "AC", "value": 0.75}`).
       - **Grade 10 (`MAT10-T1-DP-W8` P5 Step 2)**: `chart` (`value_read`, `expected={"value": 7}`).

#### 3.5 Milestone 5: 5-Module Per Topic Expansion (`70` Modules) & One-Click Class Provisioning
- **Files**: [`deped_expansion_modules.py`](file:///D:/Sinag/sinag_backend/sinag_core/deped_expansion_modules.py#L1-L767), [`curriculum_inventory.py`](file:///D:/Sinag/sinag_backend/sinag_core/curriculum_inventory.py#L945-L1022), [`views_classroom.py`](file:///D:/Sinag/sinag_backend/api/views_classroom.py#L281-L345), [`TeacherClassWorkspace.tsx`](file:///D:/Sinag/sinag_shared/TeacherClassWorkspace.tsx#L964-L988).
- **Technical Mechanism**:
  - Built `FIVE_MODULE_COVERAGE_SHEET` (`14` topics × `5` slots = `70` slots, `coverage_label="5/5"`) and `DEPED_EXPANSION_STARTER_MODULES` (`56` Slot 2–5 modules).
  - For Grade 7 Measurement (`MAT7-T2-MG-W3`), authored 4 dedicated expansion modules (`Module 2B: Estimating Length, Mass & Capacity with Benchmarks`, `Module 2C: Metric Place-Value Conversions`, `Module 2D: Customary-to-Metric, Time & Temperature Conversions`, and `Module 2E: Multi-Step Real-World Measurement Word Problems`) that align 1-to-1 with the 4 `MEASUREMENT_SEQUENCE_CLASSIFICATION` stages.
  - Added a 1-click **"Load 5/5 DepEd Curriculum Modules"** card in [`TeacherClassWorkspace.tsx`](file:///D:/Sinag/sinag_shared/TeacherClassWorkspace.tsx#L1278-L1296) calling `POST /api/v1/classes/<id>/starter-packages/` with `{"apply": true, "include_measurement_pilot": true, "include_five_module_expansion": true}` so any newly created class can expand from `1/5` to `5/5` modules right from the Teacher UI.

---

## PART II: PURE ENGLISH EXPLANATION (No Technical Jargon)

### What We Built, Why It Matters, and How It Works in Everyday Terms

Think of SINAG before these 5 milestones as a house with a strong foundation (the adaptive math engine, the RPG student world, and the teacher studio), but with a few practical pain points for real schools:
1. **System emails** looked plain and didn't match the warm, welcoming SINAG landing page.
2. **Selecting math topics on a phone** required scrolling past a crowded wall of buttons.
3. **Curriculum coverage** only had **1 starter module per topic** (and Grade 7 was missing its Measurement & Unit Conversion lesson), whereas teachers need a full week-by-week sequence of **5 modules per topic**.
4. **The Student Skill Tree** used the same connecting lines for "recommended order" and "strictly locked prerequisites," making students wonder why some connected skills were open while others were locked.
5. **Interactive visual math questions** (number lines, coordinate grids, right triangles, and box plots) existed in the code, but needed to be wired into real Grade 7–10 lessons that teachers can preview and students can solve for credit.

Here is what we accomplished across the 5 milestones in plain English:

#### 1. Professional School Emails That Match Your Brand (Milestone 1)
- **What changed:** Every email SINAG sends—whether a school principal is approved to join SINAG, a teacher or student receives their login credentials, or someone resets their password—now uses the exact same warm cream-and-gold design as your Landing Page, complete with the **SINAG Yellow Book Logo** embedded directly inside the email.
- **Why it matters:** When a school administrator or teacher opens their inbox, the email looks trustworthy, official, and unmistakably part of SINAG, even if their email app blocks external internet images.

#### 2. Clean, Phone-Friendly Topic Pickers for Teachers (Milestone 2)
- **What changed:** Instead of showing dozens of topic buttons all at once on small phone screens, every Teacher screen (Lesson Creator, Math Studio, Question Pool, Review Queue, Insights, and Access Rules) now uses a single compact selector bar. Tapping it opens a clean slide-up sheet where teachers can search by keyword or filter by Trimester (`T1`, `T2`, `T3`).
- **Why it matters:** Teachers can manage classes and create quizzes comfortably with one hand on a mobile phone without endless scrolling.

#### 3. Official DepEd Source Tracking & Grade 7 Measurement Lesson (Milestone 3)
- **What changed:**
  - We catalogued the exact DepEd Self-Learning Modules (SLMs) behind every topic across Grades 7–10, including which original DepEd Quarter each module came from and which SINAG Trimester it belongs to.
  - We built the complete **Grade 7 Term 2 Measurement & Unit Conversion** lesson package (teaching students how to estimate everyday lengths, weights, and capacities, and how to convert between metric and customary units).
  - We ensured that **answer-key page numbers are hidden from students** so learners cannot simply look up the answers in the back of a PDF, while **protecting teacher edits and student grades** whenever a class is upgraded with new SINAG content.

#### 4. Clear Skill Tree Connections, Smart Practice Advice & Visual Math Across Grades 7–10 (Milestone 4)
- **What changed:**
  - **Clearer Skill Tree:** In the Student Skill Tree, **solid gold/red bridges** now mean *"Required Prerequisite — you must master this first to unlock the next skill,"* while **dotted teal lines** mean *"Recommended Topic Grouping — we suggest doing these in order, but it does not lock you out."*
  - **Smart Subskill Coaching:** Instead of splitting one topic into four tiny locked nodes on the map, SINAG watches *which part* of a topic a student is struggling with. For example, in Grade 7 Measurement, if a student repeatedly misses **estimation** questions vs. **unit conversion** questions, SINAG tells them specifically which sub-skill to practice next—without taking away the access they already earned.
  - **Interactive Visual Quizzes for Grades 7, 8, 9, and 10:** Students don't just type numbers or pick A/B/C/D anymore—every grade level now has an interactive visual math problem graded automatically by the server:
    - **Grade 7:** Placing converted measurements (`1.25 m = 125 cm`) on an interactive **Number Line**.
    - **Grade 8:** Plotting coordinates `(1, 3)` for a linear equation on a **Cartesian Coordinate Grid**.
    - **Grade 9:** Identifying the opposite and adjacent sides of a **Right Triangle** to find $\tan(A) = 3/4$.
    - **Grade 10:** Reading the upper quartile ($Q_3 = 7$) directly from a **Box-and-Whisker Statistical Chart**.
  - **Teacher Activity Preview:** Teachers can now tap any quiz inside their class workspace to see a popup preview of all 5 questions, the answer key, and the live visual widget before assigning or unlocking it.

#### 5. Full 5-Module Sequence for Every Topic (`70` Modules Total) & Ready-to-Use Cloud Setup (Milestone 5)
- **What changed:**
  - Every single curriculum topic across Grades 7, 8, 9, and 10 was expanded from 1 module to a **complete 5-module sequence (`5/5` coverage)**—giving SINAG **70 complete learning modules** (`25` in Grade 7, `15` in Grade 8, `15` in Grade 9, and `15` in Grade 10), containing **210 lesson items** and **350 quiz problems** in total.
  - Every module is honestly labeled as either an **"Official DepEd Self-Learning Module"** or a **"SINAG adaptation based on DepEd material"** (for topics where DepEd only printed 2 or 3 booklets).
  - All 70 modules are live on your **Supabase Cloud** database right now, and we also added a one-click **"Load 5/5 DepEd Curriculum Modules"** button inside the Teacher's Curriculum tab so that even when you create a brand-new school, teacher, and class from scratch, the teacher can load all 5 modules per topic with a single tap.
