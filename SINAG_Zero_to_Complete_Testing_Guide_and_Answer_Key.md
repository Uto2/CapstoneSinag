# SINAG Complete Testing Guide (From Zero) & Full 115-Module Answer Key

> [!IMPORTANT]
> **Full Detailed Reference Also Saved to Your Workspace:**
> In addition to this interactive guide, the complete 130 KB line-by-line document containing every single question of all 115 modules has been saved at [SINAG_Zero_to_Complete_Testing_Guide_and_Answer_Key.md](file:///D:/Sinag/SINAG_Zero_to_Complete_Testing_Guide_and_Answer_Key.md).

---

## Part 1: Starting From Zero (Full Onboarding Journey: Request → Admin → 1 Teacher & 1 Student)

### Yes — The Modules Automatically Work for Brand-New Schools & Classes!
Because all 59 DepEd Trimester BOW curriculum skills (`MAT7`–`MAT10`, with 276 active MATATAG micro-skills) are stored globally in your Supabase Cloud database:
1. **The moment your new Teacher creates a Class**, SINAG automatically provisions the core **Slot 1/5 DepEd modules** for that grade (`5` modules in Grade 7, `3` modules in Grades 8, 9, and 10), complete with Lesson Guides, Concept Check Polls, and 5-Problem Quizzes (including the Visual Math Widgets).
2. **Full 115-Module Curriculum Coverage (`Slots 1–5` + All Remaining BOW Topics):** When the full Trimester BOW catalogue is seeded in the database, new or upgraded classes receive **37** modules (Grade 7), **26** modules (Grade 8), **25** modules (Grade 9), and **27** modules (Grade 10) — keeping the `5/5` deep showcase packages on the 14 core topics while providing 1 complete playable module for every single remaining DepEd Three-Term BOW topic (`115` total).

---

### Step 0: Start the 4 Terminals (Backend + Admin/Landing + Teacher + Student)

1. **Terminal 1 — Backend API (`http://localhost:8000`)**
   ```powershell
   cd D:\Sinag\sinag_backend
   .\venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000
   ```
2. **Terminal 2 — Landing Page, App Admin & School Admin (`http://localhost:8080`)**
   ```powershell
   cd D:\Sinag\sinag_admin
   npx expo start --web --port 8080
   ```
3. **Terminal 3 — Teacher Portal (`http://localhost:8081`)**
   ```powershell
   cd D:\Sinag\sinag_teacher
   npx expo start --web --port 8081
   ```
4. **Terminal 4 — Student Portal (`http://localhost:8082`)**
   ```powershell
   cd D:\Sinag\sinag_student
   npx expo start --web --port 8082
   ```

---

### Step 1: The "From Literally Zero" Onboarding Flow (Step-by-Step)

1. **Request to Join SINAG (Landing Page — `http://localhost:8080`)**
   - Open the Landing Page and click **Request Access / Partner Your School**.
   - Fill in your test school name, region, and your real Gmail address (`sikmab3@gmail.com`) as the School Admin contact email, then submit the request.
2. **Approve the School Request in App Admin (`http://localhost:8080`)**
   - Sign in to the **App Admin Portal** with:
     - **Username:** `appadmin`
     - **Password:** `SinagAppAdmin!2026`
   - Open **Onboarding Requests**, find your school request, and click **Approve**.
   - **Check your Gmail (`sikmab3@gmail.com`):** You will receive the new **SINAG Yellow Book Logo** onboarding email containing your new **School Admin username** and **temporary password**.
3. **Sign In as School Admin & Create 1 Teacher + 1 Student (`http://localhost:8080`)**
   - Sign in to the **School Admin Portal** using the username and temporary password from your email, then set your permanent password on first login.
   - **Create 1 Teacher Account:**
     - Enter your teacher's name, email (you can use `sikmab3+teacher@gmail.com` so it lands in the same Gmail inbox!), and assign **Grades 7, 8, 9, and 10**.
     - Copy the generated Teacher ID (`edu-...`) and temporary password (or read them from the email sent to your inbox).
   - **Create 1 Student Account:**
     - Enter your student's name, 12-digit LRN, and email (`sikmab3+student@gmail.com`).
     - Copy the generated Student LRN (`LRN-...`) and temporary password.
4. **Sign In as Your New Teacher & Create Your Class (`http://localhost:8081`)**
   - Sign in to the **Teacher Portal** (`http://localhost:8081`) with your new `edu-...` account, set your new password on first login, and click **Create Class** (choose Grade 7, 8, 9, or 10).
   - **What happens automatically:** Your new class is created with an **Invite Code** and already has the **Slot 1/5 DepEd Starter Modules** loaded!
   - **Unlock Terms & Load 5/5 Modules:**
     - Open your new class → go to the **Curriculum** tab.
     - Tap **"Load 5/5 DepEd Curriculum Modules"** to expand every topic in that class to all **5/5 slots** (`25` modules for Grade 7, or `15` modules for Grades 8, 9, 10).
     - Tap **UNLOCK TERM** on **Trimester 2** and **Trimester 3** if you want your student to test Trimester 2 and 3 modules right away.
   - **Enroll Your Student:** Either add your student from the **Roster** tab (`Add Students`), or copy the class **Invite Code** so the student can join directly.
5. **Sign In as Your New Student (`http://localhost:8082`)**
   - Sign in to the **Student Portal** (`http://localhost:8082`) with your new `LRN-...` account, set your password on first login, and join the class (if not already enrolled via Roster).
   - All modules and quizzes in that class use the exact same **Master Answer Key** in Part 3 below!

---

### Optional Shortcut: Pre-Seeded Demo Accounts (If You Ever Want to Skip Onboarding)

| Portal | Username / ID | Password |
| :--- | :--- | :--- |
| **App Admin Portal** (`http://localhost:8080`) | `appadmin` | `SinagAppAdmin!2026` |
| **School Admin Portal** (`http://localhost:8080`) | `demo_schooladmin` | `SinagDemo2026!` |
| **Teacher Portal** (`http://localhost:8081`) | `edu-990001` | `SinagDemo2026!` |
| **Student Portal** (`http://localhost:8082`) | `LRN-999999998795` *(or `999999998795`)* | `SinagDemo2026!` |

---

## Part 2: Step-by-Step Feature Testing Checklist (What to Test & Note Down)

Use this checklist as you test from start to finish. As you go through each step, jot down any UI/UX or content improvements you want, and share your notes with me when you're ready!

### Phase A — Teacher Portal (`edu-990001`)

1. **Dashboard & Pilot Classrooms Across Grades 7–10**
   - **What to do:** Sign in to the Teacher Portal (`edu-990001` / `SinagDemo2026!`). Verify you see the pilot classes across all 4 grade levels:
     - `Rizal` (`7LXUWO`) — Grade 7 (`25` modules)
     - `Grade 7 - Rizal (5/5 Pilot)` (`DEMO-G7`) — Grade 7 (`25` modules: 5 topics × 5 slots)
     - `Grade 8 - Rizal (5/5 Pilot)` (`DEMO-G8`) — Grade 8 (`15` modules: 3 topics × 5 slots)
     - `Grade 9 - Rizal (5/5 Pilot)` (`DEMO-G9`) — Grade 9 (`15` modules: 3 topics × 5 slots)
     - `Grade 10 - Rizal (5/5 Pilot)` (`DEMO-G10`) — Grade 10 (`15` modules: 3 topics × 5 slots)
   - **What to check:** Class cards, invite codes, module counts.

2. **Compact Topic Pickers (Mobile-Friendly Chooser Sheet)**
   - **What to do:** Open **`Grade 7 - Rizal (5/5 Pilot)`** (`DEMO-G7`).
   - Visit **Lesson Creator / Modules**, **Math Studio**, **Tiered Question Pool**, **Review Queue**, **Insights**, and **Access Rules**.
   - Tap any **Topic / Skill** selector or filter field.
   - **What to check:** Instead of a wall of chips pushing the screen down, a clean single-row selector (`CompactChoiceField`) opens a searchable bottom sheet (`MobileChoiceSheet`) with `All` + Trimester filters (`T1`, `T2`, `T3`) and clear topic names.

3. **5/5 Curriculum Modules & Teacher Activity Preview Modal**
   - **What to do:** Inside **`Grade 7 - Rizal (5/5 Pilot)`**, scroll through the modules list.
   - Expand **Term 2 Pilot Module: Approximating Measurement & Converting Units** (Slot 1/5) and its companion modules **2B, 2C, 2D, and 2E** (Slots 2/5 to 5/5).
   - Tap the **Lesson Guide** item (`note`), **Concept Check** item (`poll`), and **Assessment Quiz** item (`activity`).
   - **What to check:**
     - Tapping an **Assessment Quiz** item in the Teacher workspace opens the **Teacher Activity Preview Modal** showing all 5 problems, their step-by-step instructions, expected answers, and a live read-only preview of any **Visual Widget**.
     - Check that each module clearly states whether it is an **Official DepEd Self-Learning Module** or a **SINAG adaptation based on DepEd material**.

---

### Phase B — Student Portal (`LRN-999999998795`)

4. **Student Home & Switching Classes (Grades 7–10)**
   - **What to do:** Sign in to the Student Portal (`LRN-999999998795` / `SinagDemo2026!`).
   - Use the class switcher on the Home / Modules tab to switch between **Grade 7 (`DEMO-G7`)**, **Grade 8 (`DEMO-G8`)**, **Grade 9 (`DEMO-G9`)**, and **Grade 10 (`DEMO-G10`)**.
   - **What to check:** Verify the RPG bottom navigation (`Home`, `Skill Tree`, `Shop`, `Ranks`, `Me`) remains intact and smooth.

5. **Testing a Full Module Flow (Lesson Note → Poll → 5-Problem Quiz)**
   - **What to do:** In **Grade 7 (`DEMO-G7`)**, open **Term 2 Pilot Module: Approximating Measurement & Converting Units** (`MAT7-T2-MG-W3`, Slot 1/5):
     1. **Item 1 (Lesson Guide Note):** Read the worked examples (estimating length/mass/capacity + metric/customary unit conversions) and tap **Complete / Mark as Read**. Notice that **no answer-key page numbers** are leaked to students.
     2. **Item 2 (Concept Check Poll):** Select `Ballpen estimate: 15 cm (Module 1); Exact conversion: 1.25 m = 125 cm (Module 2)` and submit.
     3. **Item 3 (Assessment Quiz):** Complete the 5 problems (including the interactive **Number Line** visual question in Problem 3 — see exact answers below!).

6. **Testing All 4 Graded Visual Math Widgets (Grades 7, 8, 9, and 10)**
   - **Grade 7 Visual (`number_line`):**
     - **Class:** `Grade 7 - Rizal (5/5 Pilot)` (`DEMO-G7`)
     - **Module:** `Term 2 Pilot Module: Approximating Measurement & Converting Units` (Slot 1/5)
     - **Problem 3:** Convert `1.25 m` to centimeters → Tap **`125`** on the `0–200 cm` number line (or enter `125` in the numeric box) and submit.
   - **Grade 8 Visual (`cartesian`):**
     - **Class:** `Grade 8 - Rizal (5/5 Pilot)` (`DEMO-G8`)
     - **Module:** `Term 2 Module 1: Linear Equations in Two Variables & Slope of a Line` (Slot 1/5)
     - **Problem 5:**
       - **Step 1:** Enter slope **`2`**
       - **Step 2 (Visual Cartesian Plane):** Plot **`(1, 3)`** on the grid for $y = 2x + 1$ (or set `X = 1`, `Y = 3`) and submit.
   - **Grade 9 Visual (`trig`):**
     - **Class:** `Grade 9 - Rizal (5/5 Pilot)` (`DEMO-G9`)
     - **Module:** `Term 3 Module 1: Right Triangle Trigonometric Ratios (SOH-CAH-TOA)` (Slot 1/5)
     - **Problem 4 (Visual Right Triangle):** Relative to marked angle $A$, select ratio **`tan`**, enter `Opposite = 3`, `Adjacent = 4`, and value **`0.75`** (or `3/4`) and submit.
   - **Grade 10 Visual (`chart`):**
     - **Class:** `Grade 10 - Rizal (5/5 Pilot)` (`DEMO-G10`)
     - **Module:** `Term 1 Module 1: Measures of Position (Quartiles, Deciles & Percentiles)` (Slot 1/5)
     - **Problem 5:**
       - **Step 1:** Enter first quartile $Q_1 =$ **`2`**
       - **Step 2 (Visual Box-and-Whisker Chart):** Read upper quartile $Q_3 =$ **`7`** from the chart `[1, 2, 5, 7, 9]` and submit.

7. **Testing the Skill Tree (`Skill Tree` Tab) & Subskill Recommendations**
   - **What to do:** Tap the **Skill Tree** tab in the bottom bar.
   - Tap any skill node to open its detail sheet.
   - **What to check:**
     - **Server-Enforced Prerequisites (`required_skills`)** show solid bridge lines and appear under **`PREREQUISITE SKILLS (REQUIRED FOR ACCESS)`** (with `(Trimester X)` if cross-term).
     - **Topic Grouping (`parent_skill_id`)** shows a dotted teal line (`#0D9488`) and appears under **`TOPIC GROUPING / RECOMMENDED SEQUENCE`** (*"Recommended sequence — does not lock access"*).
     - If a student misses 2+ unit-estimation or unit-conversion steps, the recommendation card suggests focused practice without revoking earned access.

---

## Part 3: Master Answer Key Table (70 Core Showcase Modules; see Part 6 for the 45 Additional BOW Topic Modules)

> [!TIP]
> **How the 70 Quizzes Are Structured:**
> - **Slot 1/5 Modules (14 Core Modules):** Each has 5 distinct problems (Problems 1–4 are single-step Multiple Choice or Visual; Problem 5 is a 2-step scaffolded problem).
> - **Slots 2/5 to 5/5 Modules (56 Expansion Modules):**
>   - **Grade 7 Measurement (`MAT7-T2-MG-W3` Slots 2–5: Modules 2B, 2C, 2D, 2E):** Each has 5 custom measurement problems (all 5 answers are listed directly in the table below).
>   - **All Other Slots 2–5 Modules:** Each has a 5-question verification quiz where:
>     - **Problem 1 (Type Answer):** Enter the core target value (shown in the **P1** column).
>     - **Problem 2 (Multiple Choice):** Select the same target value (**P2** column).
>     - **Problem 3 (Multiple Choice):** Select the module's learning objective sentence (**P3** column).
>     - **Problem 4 (Multiple Choice):** Select the Authorship Classification (**P4** column: `Official DepEd Self-Learning Module` or `SINAG adaptation based on DepEd material`).
>     - **Problem 5 (Type Answer):** Re-enter the same target value from Problem 1 (**P5** column).

| Grade | Term | Code | Slot | Module Title | P1 | P2 | P3 | P4 | P5 |
| :---: | :---: | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| **G7** | T1 | `MAT7-T1-MG-W2` | **1/5** | Angles & Parallel Lines Cut by a Transversal | `Transversal` | `Supplementary` | `Complementary angles` | `105°` | Step 1: `72` · Step 2: `108` |
| **G7** | T1 | `MAT7-T1-MG-W2` | **2/5** | Complementary, Supplementary & Linear Pair Angles | `115` | `115` | *Compute unknown angle measures...* | `Official DepEd Self-Learning Module` | `115` |
| **G7** | T1 | `MAT7-T1-MG-W2` | **3/5** | Vertical Angles & Intersecting Lines | `25` | `25` | *Apply the Vertical Angles Theorem...* | `Official DepEd Self-Learning Module` | `25` |
| **G7** | T1 | `MAT7-T1-MG-W2` | **4/5** | Corresponding & Alternate Interior Angles | `112` | `112` | *Identify and equate corresponding...* | `SINAG adaptation based on DepEd material` | `112` |
| **G7** | T1 | `MAT7-T1-MG-W2` | **5/5** | Same-Side Interior Angles & Multi-Step Proofs | `52` | `52` | *Solve algebraic problems using...* | `SINAG adaptation based on DepEd material` | `52` |
| **G7** | T1 | `MAT7-T1-NA-W7` | **1/5** | Operations on Fractions & Rational Numbers | `7/12` | `7/6` | `4/21` | `2` | Step 1: `15/2` (or `7.5`) · Step 2: `8` |
| **G7** | T1 | `MAT7-T1-NA-W7` | **2/5** | Equivalent Fractions, Simplest Form & Comparing | `3/4` | `3/4` | *Reduce fractions to lowest terms...* | `Official DepEd Self-Learning Module` | `3/4` |
| **G7** | T1 | `MAT7-T1-NA-W7` | **3/5** | Adding & Subtracting Similar/Dissimilar Fractions | `1/2` | `1/2` | *Add and subtract fractions using...* | `Official DepEd Self-Learning Module` | `1/2` |
| **G7** | T1 | `MAT7-T1-NA-W7` | **4/5** | Multiplying Fractions & Reciprocal Division | `3/2` | `3/2` | *Multiply fractions by canceling...* | `SINAG adaptation based on DepEd material` | `3/2` |
| **G7** | T1 | `MAT7-T1-NA-W7` | **5/5** | Multi-Step Word Problems with Fractions | `2` | `2` | *Solve real-world sharing, recipe...* | `SINAG adaptation based on DepEd material` | `2` |
| **G7** | T2 | `MAT7-T2-MG-W3` | **1/5** | **Pilot: Approximating Measurement & Converting Units** | `2 m` | `500 mg` | **Visual `number_line`:** `125` | `10` | Step 1: `3500` · Step 2: `60` |
| **G7** | T2 | `MAT7-T2-MG-W3` | **2/5** | **Module 2B: Estimating Length, Mass & Capacity** | `2 m` | `3 kg` | `15 mL` | `19 cm` | `37 °C` |
| **G7** | T2 | `MAT7-T2-MG-W3` | **3/5** | **Module 2C: Metric Place-Value Conversions** | `3600` | `4.5` | `2750` | `85` | `600` |
| **G7** | T2 | `MAT7-T2-MG-W3` | **4/5** | **Module 2D: Customary-to-Metric, Time & Temp** | `60` | `25.4` | `150` | `212` | `110 lb` |
| **G7** | T2 | `MAT7-T2-MG-W3` | **5/5** | **Module 2E: Multi-Step Measurement Word Problems** | `180` | `20` | `20` | `2300` | `60 minutes` |
| **G7** | T2 | `MAT7-T2-DP-W7` | **1/5** | Data Gathering & Frequency Distribution Tables | `Frequency table` | `Interview Method` | `Experiment Method` | `2` | Step 1: `25` · Step 2: `5` |
| **G7** | T2 | `MAT7-T2-DP-W7` | **2/5** | Statistical Questions, Population vs. Sample | `25` | `25` | *Distinguish statistical from...* | `Official DepEd Self-Learning Module` | `25` |
| **G7** | T2 | `MAT7-T2-DP-W7` | **3/5** | Ungrouped Frequency Tables & Relative Frequency | `25` | `25` | *Tally raw scores and compute...* | `Official DepEd Self-Learning Module` | `25` |
| **G7** | T2 | `MAT7-T2-DP-W7` | **4/5** | Grouped Frequency Distribution: Range & Width | `55` | `55` | *Compute range R = Max - Min...* | `SINAG adaptation based on DepEd material` | `55` |
| **G7** | T2 | `MAT7-T2-DP-W7` | **5/5** | Interpreting Frequency Tables & Cumulative Freq | `15` | `15` | *Read class marks (midpoints)...* | `SINAG adaptation based on DepEd material` | `15` |
| **G7** | T3 | `MAT7-T3-NA-W3` | **1/5** | Solving Linear Equations in One Variable | `5` | `2` | `51 kg` | `37 cm` | Step 1: `24` · Step 2: `4` |
| **G7** | T3 | `MAT7-T3-NA-W3` | **2/5** | Translating Verbal Phrases into Equations | `11` | `11` | *Translate English/Filipino...* | `Official DepEd Self-Learning Module` | `11` |
| **G7** | T3 | `MAT7-T3-NA-W3` | **3/5** | Addition & Multiplication Properties of Equality | `5` | `5` | *Isolate variables in two-step...* | `Official DepEd Self-Learning Module` | `5` |
| **G7** | T3 | `MAT7-T3-NA-W3` | **4/5** | Equations with Variables on Both Sides | `6` | `6` | *Collect variable terms on one...* | `SINAG adaptation based on DepEd material` | `6` |
| **G7** | T3 | `MAT7-T3-NA-W3` | **5/5** | Linear Inequalities in One Variable | `-5` | `-5` | *Solve linear inequalities and...* | `SINAG adaptation based on DepEd material` | `-5` |
| **G8** | T1 | `MAT8-T1-NA-W3` | **1/5** | Factoring Perfect Square & General Trinomials | `x^2 + 6x + 9` | `(x - 3y)^2` | `(x + 8)(x - 12)` | `2x - 1` | Step 1: `4` · Step 2: `2` |
| **G8** | T1 | `MAT8-T1-NA-W3` | **2/5** | Factoring by GCMF & Difference of Squares | `7` | `7` | *Factor out the GCMF and factor...* | `Official DepEd Self-Learning Module` | `7` |
| **G8** | T1 | `MAT8-T1-NA-W3` | **3/5** | Factoring Perfect Square Trinomials (PST) | `5` | `5` | *Verify the middle term 2ab...* | `Official DepEd Self-Learning Module` | `5` |
| **G8** | T1 | `MAT8-T1-NA-W3` | **4/5** | Factoring General Trinomials x^2 + bx + c | `5` | `5` | *Find factor pairs of c whose...* | `SINAG adaptation based on DepEd material` | `5` |
| **G8** | T1 | `MAT8-T1-NA-W3` | **5/5** | Factoring Trinomials ax^2 + bx + c by AC Grouping | `6` | `6` | *Use the AC method to split...* | `SINAG adaptation based on DepEd material` | `6` |
| **G8** | T2 | `MAT8-T2-NA-W8` | **1/5** | **Linear Equations in Two Variables & Slope** | `x - y = 11` | `2` | `m = -A / B` | `3/4` | Step 1: `2` · **Step 2 Visual `cartesian`: `(1, 3)`** |
| **G8** | T2 | `MAT8-T2-NA-W8` | **2/5** | Ordered Pairs, Solutions of Ax + By = C | `6` | `6` | *Verify ordered-pair solutions...* | `Official DepEd Self-Learning Module` | `6` |
| **G8** | T2 | `MAT8-T2-NA-W8` | **3/5** | Slope of a Line from Two Points | `4` | `4` | *Calculate slope m = (y2 - y1)...* | `Official DepEd Self-Learning Module` | `4` |
| **G8** | T2 | `MAT8-T2-NA-W8` | **4/5** | Writing Equations of Lines | `3` | `3` | *Determine the equation of a line...* | `Official DepEd Self-Learning Module` | `3` |
| **G8** | T2 | `MAT8-T2-NA-W8` | **5/5** | Modelling Rate-of-Change Word Problems | `14` | `14` | *Model linear cost, distance...* | `SINAG adaptation based on DepEd material` | `14` |
| **G8** | T3 | `MAT8-T3-NA-W2` | **1/5** | Solving Systems of Linear Equations | `Substitution` | `x + y = 5 and x - y = 7` | `x + 3(2x - 9) = 8` | `8` | Step 1: `3` · Step 2: `10` |
| **G8** | T3 | `MAT8-T3-NA-W2` | **2/5** | Classifying Systems: Independent, Dependent | `1` | `1` | *Compare slope and y-intercept...* | `Official DepEd Self-Learning Module` | `1` |
| **G8** | T3 | `MAT8-T3-NA-W2` | **3/5** | Solving Systems by Substitution | `3` | `3` | *Isolate one variable and...* | `Official DepEd Self-Learning Module` | `3` |
| **G8** | T3 | `MAT8-T3-NA-W2` | **4/5** | Solving Systems by Elimination | `7` | `7` | *Add or subtract equations to...* | `Official DepEd Self-Learning Module` | `7` |
| **G8** | T3 | `MAT8-T3-NA-W2` | **5/5** | Word Problems Involving Systems | `9` | `9` | *Model and solve two-unknown...* | `SINAG adaptation based on DepEd material` | `9` |
| **G9** | T1 | `MAT9-T1-MG-W2` | **1/5** | Parallel Lines, Transversals & Parallelograms | `Diagonals EG and FH bisect each other` | `100°` | `EF = HG and EH = FG` | `Diagonals are always congruent` | Step 1: `80` · Step 2: `14` |
| **G9** | T1 | `MAT9-T1-MG-W2` | **2/5** | Opposite Sides & Opposite Angles | `68` | `68` | *Equate congruent opposite sides...* | `Official DepEd Self-Learning Module` | `68` |
| **G9** | T1 | `MAT9-T1-MG-W2` | **3/5** | Consecutive Angles & Bisecting Diagonals | `105` | `105` | *Use supplementary consecutive...* | `Official DepEd Self-Learning Module` | `105` |
| **G9** | T1 | `MAT9-T1-MG-W2` | **4/5** | Special Parallelograms: Rectangles, Rhombuses | `90` | `90` | *Apply diagonal congruence in...* | `Official DepEd Self-Learning Module` | `90` |
| **G9** | T1 | `MAT9-T1-MG-W2` | **5/5** | Midline Theorem & Trapezoid Median | `9` | `9` | *Compute segment lengths using...* | `SINAG adaptation based on DepEd material` | `9` |
| **G9** | T2 | `MAT9-T2-NA-W9` | **1/5** | Solving Quadratic Equations by Factoring | `Zero Product Property` | `(x + 5)^2` | `{2, 3}` | `width = 3 in, length = 8 in` | Step 1: `-3` · Step 2: `6` |
| **G9** | T2 | `MAT9-T2-NA-W9` | **2/5** | Standard Form ax^2 + bx + c = 0 | `-7` | `-7` | *Rewrite quadratic equations in...* | `Official DepEd Self-Learning Module` | `-7` |
| **G9** | T2 | `MAT9-T2-NA-W9` | **3/5** | Solving Quadratics by Extracting Square Roots | `6` | `6` | *Solve x^2 = k and (x - h)^2 = k...* | `Official DepEd Self-Learning Module` | `6` |
| **G9** | T2 | `MAT9-T2-NA-W9` | **4/5** | Zero-Product Property & Factoring Quadratics | `3` | `3` | *Factor x^2 + bx + c = 0 and...* | `Official DepEd Self-Learning Module` | `3` |
| **G9** | T2 | `MAT9-T2-NA-W9` | **5/5** | Area & Consecutive-Integer Quadratic Problems | `3` | `3` | *Formulate and solve geometric...* | `SINAG adaptation based on DepEd material` | `3` |
| **G9** | T3 | `MAT9-T3-MG-W6` | **1/5** | **Right Triangle Trigonometric Ratios (SOH-CAH-TOA)** | `Pythagorean Formula` | `12/13` | `40/41` | **Visual `trig`: `tan`, Opp=`3`, Adj=`4`, Val=`0.75`** | Step 1: `15` · Step 2: `15/17` |
| **G9** | T3 | `MAT9-T3-MG-W6` | **2/5** | Primary Trig Ratios: Sine, Cosine & Tangent | `5/13` | `5/13` | *Compute sin, cos, and tan in...* | `Official DepEd Self-Learning Module` | `5/13` |
| **G9** | T3 | `MAT9-T3-MG-W6` | **3/5** | Reciprocal Ratios: Csc, Sec & Cot | `5/3` | `5/3` | *Compute csc, sec, and cot as...* | `Official DepEd Self-Learning Module` | `5/3` |
| **G9** | T3 | `MAT9-T3-MG-W6` | **4/5** | Trig Ratios of Special Angles (30°, 45°, 60°) | `1` | `1` | *Evaluate exact trigonometric...* | `Official DepEd Self-Learning Module` | `1` |
| **G9** | T3 | `MAT9-T3-MG-W6` | **5/5** | Solving Right Triangles & Elevation/Depression | `20` | `20` | *Apply trigonometric ratios to...* | `Official DepEd Self-Learning Module` | `20` |
| **G10** | T1 | `MAT10-T1-DP-W8` | **1/5** | **Measures of Position (Quartiles, Deciles, Percentiles)** | `Percentile` | `50th percentile (P50)` | `6` | `Esmeralda scored higher than 99% of the examinees` | Step 1: `2` · **Step 2 Visual `chart`: `7`** |
| **G10** | T1 | `MAT10-T1-DP-W8` | **2/5** | Quartiles (Q1, Q2, Q3) & Interquartile Range | `7` | `7` | *Locate Q1, Q2, and Q3 using...* | `Official DepEd Self-Learning Module` | `7` |
| **G10** | T1 | `MAT10-T1-DP-W8` | **3/5** | Deciles (D1-D9) of Ungrouped Data | `5` | `5` | *Order observations and compute...* | `Official DepEd Self-Learning Module` | `5` |
| **G10** | T1 | `MAT10-T1-DP-W8` | **4/5** | Percentiles (P1-P99) & Percentile Rank | `50` | `50` | *Calculate percentiles L = k(n+1)/100...* | `Official DepEd Self-Learning Module` | `50` |
| **G10** | T1 | `MAT10-T1-DP-W8` | **5/5** | Box-and-Whisker Plots & Grouped Tables | `28` | `28` | *Interpret five-number summaries...* | `SINAG adaptation based on DepEd material` | `28` |
| **G10** | T2 | `MAT10-T2-NA-W3` | **1/5** | Discriminant, Nature of Roots & Radical Equations | `-16` | `Real, rational, and unequal` | `39` | `No real solution` | Step 1: `49` · Step 2: `3` |
| **G10** | T2 | `MAT10-T2-NA-W3` | **2/5** | Computing the Discriminant D = b^2 - 4ac | `0` | `0` | *Compute D = b^2 - 4ac and...* | `SINAG adaptation based on DepEd material` | `0` |
| **G10** | T2 | `MAT10-T2-NA-W3` | **3/5** | Sum and Product of Roots (-b/a and c/a) | `8` | `8` | *Find the sum -b/a and product...* | `SINAG adaptation based on DepEd material` | `8` |
| **G10** | T2 | `MAT10-T2-NA-W3` | **4/5** | Solving Radical Equations & Extraneous Roots | `13` | `13` | *Isolate the radical, raise both...* | `Official DepEd Self-Learning Module` | `13` |
| **G10** | T2 | `MAT10-T2-NA-W3` | **5/5** | Equations Reducible to Quadratics & Word Problems | `5` | `5` | *Solve quadratic-form equations...* | `SINAG adaptation based on DepEd material` | `5` |
| **G10** | T3 | `MAT10-T3-DP-W2` | **1/5** | Probability of Mutually Exclusive & Independent Events | `Getting a number less than 3 or a multiple of 3` | `2/3` | `3/5` | `1/4` | Step 1: `5/8` · Step 2: `5/16` |
| **G10** | T3 | `MAT10-T3-DP-W2` | **2/5** | Sample Spaces, Union & Intersection of Events | `6` | `6` | *List sample space outcomes and...* | `Official DepEd Self-Learning Module` | `6` |
| **G10** | T3 | `MAT10-T3-DP-W2` | **3/5** | Mutually Exclusive vs. Inclusive: Addition Rule | `1/3` | `1/3` | *Apply P(A U B) = P(A) + P(B)...* | `Official DepEd Self-Learning Module` | `1/3` |
| **G10** | T3 | `MAT10-T3-DP-W2` | **4/5** | Independent Events & Multiplication Rule | `1/4` | `1/4` | *Compute compound probabilities...* | `Official DepEd Self-Learning Module` | `1/4` |
| **G10** | T3 | `MAT10-T3-DP-W2` | **5/5** | Dependent Events & Conditional Probability | `51` | `51` | *Adjust sample space denominators...* | `Official DepEd Self-Learning Module` | `51` |

---

## Part 4: Note-Taking Template (Copy & Paste Back to Chat When Done)

While you are testing, feel free to copy this template and fill in any notes you want me to fix or refine next:

```markdown
### My Testing Notes
1. **Teacher App UI / Navigation:**
   - 
2. **Teacher Topic Pickers & Activity Preview:**
   - 
3. **Student App Home / Lesson Notes / Polls:**
   - 
4. **Student Quizzes & Visual Math Widgets (Grades 7–10):**
   - 
5. **Skill Tree & Recommendations:**
   - 
```

---

## Part 5: Detailed Question-by-Question Answer Key (70 Showcase 5/5 Modules)

## Grade 7 Answer Key (`DEMO-G7`)

### G7 Term 1 · Slot 1/5 · `MAT7-T1-MG-W2` — Term 1 Module 1: Angles & Parallel Lines Cut by a Transversal
- **Quiz / Activity Title:** `Angles & Parallel Lines Quiz`
- **Concept Check Poll:** *When two parallel lines are cut by a transversal, which angle pair adds up to 180 degrees (supplementary) instead of always being equal?* → Select any option (e.g., `Same-side interior angles`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Transversal`** — *Choose the correct geometric term.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`Supplementary`** — *Select the relationship between same-side interior angles.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Complementary angles`** — *Add the two angle measures (35 + 55) and classify the pair.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`105°`** — *Use the Alternate Exterior Angles Theorem to find m(angle 4).*
  - **Problem 5:** **Step 1 [Type Answer]:** **`72`** — *Step 1: Since angle a and angle b form a linear pair (sum = 180 degrees), find the measure of angle b in degrees (enter number only).* | **Step 2 [Type Answer]:** **`108`** — *Step 2: Since angle e and angle a (108 degrees) are corresponding angles on parallel lines, find the measure of angle e in degrees (enter number only).*

### G7 Term 1 · Slot 2/5 · `MAT7-T1-MG-W2` — Term 1 Module 2: Complementary, Supplementary & Linear Pair Angles
- **Quiz / Activity Title:** `Complementary, Supplementary & Linear Pair Angles Quiz`
- **Concept Check Poll:** *In Complementary, Supplementary & Linear Pair Angles, which statement best describes the core mathematical rule?* → Select any option (e.g., `Compute unknown angle measures using complementary (90°), supplementary (180°), and linear pair relationships.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`115`** — *Compute 180 - 65.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`115`** — *Which value matches 180 - 65?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compute unknown angle measures using complementary (90°), supplementary (180°), and linear pair relationships.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`115`** — *Re-enter the exact verified value for 180 - 65.*

### G7 Term 1 · Slot 3/5 · `MAT7-T1-MG-W2` — Term 1 Module 3: Vertical Angles & Intersecting Lines
- **Quiz / Activity Title:** `Vertical Angles & Intersecting Lines Quiz`
- **Concept Check Poll:** *In Vertical Angles & Intersecting Lines, which statement best describes the core mathematical rule?* → Select any option (e.g., `Apply the Vertical Angles Theorem and algebraic expressions to find angle measures at intersecting lines.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`25`** — *Compute 3x = 75 -> x.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`25`** — *Which value matches 3x = 75 -> x?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Apply the Vertical Angles Theorem and algebraic expressions to find angle measures at intersecting lines.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`25`** — *Re-enter the exact verified value for 3x = 75 -> x.*

### G7 Term 1 · Slot 4/5 · `MAT7-T1-MG-W2` — Term 1 Module 4: Corresponding & Alternate Interior Angles on Parallel Lines
- **Quiz / Activity Title:** `Corresponding & Alternate Interior Angles on Parallel Lines Quiz`
- **Concept Check Poll:** *In Corresponding & Alternate Interior Angles on Parallel Lines, which statement best describes the core mathematical rule?* → Select any option (e.g., `Identify and equate corresponding and alternate interior angles formed by a transversal cutting parallel lines.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`112`** — *Compute Alternate interior angle to 112°.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`112`** — *Which value matches Alternate interior angle to 112°?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Identify and equate corresponding and alternate interior angles formed by a transversal cutting parallel lines.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`112`** — *Re-enter the exact verified value for Alternate interior angle to 112°.*

### G7 Term 1 · Slot 5/5 · `MAT7-T1-MG-W2` — Term 1 Module 5: Same-Side Interior Angles & Multi-Step Transversal Proofs
- **Quiz / Activity Title:** `Same-Side Interior Angles & Multi-Step Transversal Proofs Quiz`
- **Concept Check Poll:** *In Same-Side Interior Angles & Multi-Step Transversal Proofs, which statement best describes the core mathematical rule?* → Select any option (e.g., `Solve algebraic problems using supplementary same-side interior and exterior angles.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`52`** — *Compute 180 - 128.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`52`** — *Which value matches 180 - 128?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Solve algebraic problems using supplementary same-side interior and exterior angles.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`52`** — *Re-enter the exact verified value for 180 - 128.*

### G7 Term 1 · Slot 1/5 · `MAT7-T1-NA-W7` — Term 1 Module 2: Operations on Fractions & Rational Numbers
- **Quiz / Activity Title:** `Operations on Fractions Quiz`
- **Concept Check Poll:** *When dividing 7/4 by 7/8, what is the correct first step?* → Select any option (e.g., `Keep 7/4, change division to multiplication, and flip 7/8 to 8/7`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`7/12`** — *Find the LCD of 3 and 4, rewrite both fractions, and add.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`7/6`** — *Subtract 1/2 from 5/3 using their LCD.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`4/21`** — *Multiply numerator by numerator and denominator by denominator.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`2`** — *Multiply 7/4 by the reciprocal of 7/8 and simplify.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`15/2`** — *Step 1: Multiply 3 by 5/2 to find how many mL of medicine Janna takes in 1 full day (enter as a fraction like 15/2 or decimal 7.5).* | **Step 2 [Type Answer]:** **`8`** — *Step 2: Divide the 60 mL bottle by the daily total (15/2 mL) to find how many days the medicine will last.*

### G7 Term 1 · Slot 2/5 · `MAT7-T1-NA-W7` — Term 1 Module 2: Equivalent Fractions, Simplest Form & Comparing Rational Numbers
- **Quiz / Activity Title:** `Equivalent Fractions, Simplest Form & Comparing Rational Numbers Quiz`
- **Concept Check Poll:** *In Equivalent Fractions, Simplest Form & Comparing Rational Numbers, which statement best describes the core mathematical rule?* → Select any option (e.g., `Reduce fractions to lowest terms using GCF and order rational numbers on the number line.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`3/4`** — *Compute Simplify 18/24.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`3/4`** — *Which value matches Simplify 18/24?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Reduce fractions to lowest terms using GCF and order rational numbers on the number line.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3/4`** — *Re-enter the exact verified value for Simplify 18/24.*

### G7 Term 1 · Slot 3/5 · `MAT7-T1-NA-W7` — Term 1 Module 3: Adding & Subtracting Similar and Dissimilar Fractions
- **Quiz / Activity Title:** `Adding & Subtracting Similar and Dissimilar Fractions Quiz`
- **Concept Check Poll:** *In Adding & Subtracting Similar and Dissimilar Fractions, which statement best describes the core mathematical rule?* → Select any option (e.g., `Add and subtract fractions using the Least Common Denominator (LCD).`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`1/2`** — *Compute 1/3 + 1/6.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`1/2`** — *Which value matches 1/3 + 1/6?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Add and subtract fractions using the Least Common Denominator (LCD).`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`1/2`** — *Re-enter the exact verified value for 1/3 + 1/6.*

### G7 Term 1 · Slot 4/5 · `MAT7-T1-NA-W7` — Term 1 Module 4: Multiplying Fractions & Reciprocal Division
- **Quiz / Activity Title:** `Multiplying Fractions & Reciprocal Division Quiz`
- **Concept Check Poll:** *In Multiplying Fractions & Reciprocal Division, which statement best describes the core mathematical rule?* → Select any option (e.g., `Multiply fractions by canceling common factors and divide fractions using reciprocals.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`3/2`** — *Compute (2/3) * (9/4).*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`3/2`** — *Which value matches (2/3) * (9/4)?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Multiply fractions by canceling common factors and divide fractions using reciprocals.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3/2`** — *Re-enter the exact verified value for (2/3) * (9/4).*

### G7 Term 1 · Slot 5/5 · `MAT7-T1-NA-W7` — Term 1 Module 5: Multi-Step Word Problems with Fractions & Mixed Numbers
- **Quiz / Activity Title:** `Multi-Step Word Problems with Fractions & Mixed Numbers Quiz`
- **Concept Check Poll:** *In Multi-Step Word Problems with Fractions & Mixed Numbers, which statement best describes the core mathematical rule?* → Select any option (e.g., `Solve real-world sharing, recipe, and measurement problems involving mixed numbers.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`2`** — *Compute 3/4 + 5/4.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`2`** — *Which value matches 3/4 + 5/4?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Solve real-world sharing, recipe, and measurement problems involving mixed numbers.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`2`** — *Re-enter the exact verified value for 3/4 + 5/4.*

### G7 Term 2 · Slot 1/5 · `MAT7-T2-MG-W3` — Term 2 Pilot Module: Approximating Measurement & Converting Units
- **Quiz / Activity Title:** `Approximating Measurement & Converting Units Quiz`
- **Concept Check Poll:** *Guided Practice (DepEd Q2 Modules 1 & 2): First estimate a reasonable length for a student's ballpen, then convert 1.25 m exactly into centimeters. Which pair is correct?* → Select any option (e.g., `Ballpen estimate: 15 cm (Module 1); Exact conversion: 1.25 m = 125 cm (Module 2)`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`2 m`** — *Compare 2 mm, 2 cm, 2 m, and 2 km against everyday physical benchmarks.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`500 mg`** — *Select the appropriate metric mass benchmark (mg, g, or kg) for a single medicine tablet.*
  - **Problem 3:** **Step 1 [Type Answer]:** **`125 cm`** — *Use 1 m = 100 cm to convert 1.25 m to centimeters and place 125 cm on the number line (or enter 125 in the numeric control).*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`10`** — *Convert 2.5 L to milliliters (1 L = 1000 mL), then divide by 250 mL per glass.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3500`** — *Step 1: Convert 3.5 kilograms (kg) of mangoes into grams (g) using 1 kg = 1000 g (enter number only).* | **Step 2 [Type Answer]:** **`60`** — *Step 2: Convert the 5-foot bamboo pole into inches (in) using 1 foot = 12 inches (enter number only).*

### G7 Term 2 · Slot 2/5 · `MAT7-T2-MG-W3` — Term 2 Module 2B: Estimating Length, Mass & Capacity with Benchmarks
- **Quiz / Activity Title:** `Estimating Length, Mass & Capacity with Benchmarks Quiz`
- **Concept Check Poll:** *Which everyday benchmark is closest to a mass of 1 kilogram (1 kg)?* → Select any option (e.g., `A standard 1-liter bottle of water or a small bag of rice`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`2 m`** — *What is the most reasonable estimate for the height of a standard classroom door?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`3 kg`** — *Which is the best estimate for the mass of a newly born human baby?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`15 mL`** — *What is the most reasonable estimate for the capacity of a standard kitchen soup spoon?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`19 cm`** — *About how long is a standard unsharpened wooden pencil?*
  - **Problem 5:** **Step 1 [Multiple Choice]:** Select **`37 °C`** — *What is a reasonable normal body temperature for a healthy Grade 7 student?*

### G7 Term 2 · Slot 3/5 · `MAT7-T2-MG-W3` — Term 2 Module 2C: Metric Place-Value Conversions (Length, Mass & Capacity)
- **Quiz / Activity Title:** `Metric Place-Value Conversions (Length, Mass & Capacity) Quiz`
- **Concept Check Poll:** *When converting from a larger metric unit (like kilometers) to a smaller metric unit (like meters), how does the decimal point move?* → Select any option (e.g., `Move the decimal point to the right (multiply by a power of 10)`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`3600`** — *Convert 3.6 kilometers (km) to meters (m). Enter the exact number of meters.*
  - **Problem 2:** **Step 1 [Type Answer]:** **`4.5`** — *Convert 4,500 grams (g) to kilograms (kg). Enter the exact decimal value.*
  - **Problem 3:** **Step 1 [Type Answer]:** **`2750`** — *Convert 2.75 liters (L) to milliliters (mL). Enter the exact number of milliliters.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`85`** — *Convert 850 millimeters (mm) to centimeters (cm). Enter the exact number of centimeters.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`600`** — *Convert 0.6 kilograms (kg) to grams (g). Enter the exact number of grams.*

### G7 Term 2 · Slot 4/5 · `MAT7-T2-MG-W3` — Term 2 Module 2D: Customary-to-Metric, Time & Temperature Conversions
- **Quiz / Activity Title:** `Customary-to-Metric, Time & Temperature Conversions Quiz`
- **Concept Check Poll:** *Which conversion factor is exact when converting between inches and centimeters?* → Select any option (e.g., `1 inch = 2.54 centimeters`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`60`** — *Convert 5 feet to inches (using 1 foot = 12 inches).*
  - **Problem 2:** **Step 1 [Type Answer]:** **`25.4`** — *Convert 10 inches to centimeters (using 1 inch = 2.54 cm).*
  - **Problem 3:** **Step 1 [Type Answer]:** **`150`** — *Convert 2.5 hours to minutes (using 1 hour = 60 minutes).*
  - **Problem 4:** **Step 1 [Type Answer]:** **`212`** — *Convert 100 °C (boiling point of water) to degrees Fahrenheit using F = (9/5)C + 32.*
  - **Problem 5:** **Step 1 [Multiple Choice]:** Select **`110 lb`** — *A sack of flour weighs 50 kilograms (kg). Using 1 kg = 2.2 pounds (lb), what is its weight in pounds?*

### G7 Term 2 · Slot 5/5 · `MAT7-T2-MG-W3` — Term 2 Module 2E: Multi-Step Real-World Measurement Word Problems
- **Quiz / Activity Title:** `Multi-Step Real-World Measurement Word Problems Quiz`
- **Concept Check Poll:** *Before adding 2.5 meters of cloth and 75 centimeters of cloth in a word problem, what must you do first?* → Select any option (e.g., `Convert both measurements to the same unit (e.g., both in centimeters or both in meters)`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`180`** — *A dressmaker has 3 meters of fabric and uses 120 centimeters for a blouse. How many centimeters of fabric remain?*
  - **Problem 2:** **Step 1 [Type Answer]:** **`20`** — *A sari-sari store repacks a 5-kilogram sack of sugar into 250-gram packs. How many 250-gram packs can be filled?*
  - **Problem 3:** **Step 1 [Type Answer]:** **`20`** — *A water jug holds 4 liters of calamansi juice. How many 200-milliliter cups can it fill completely?*
  - **Problem 4:** **Step 1 [Type Answer]:** **`2300`** — *A runner jogs 1.5 km in the morning and 800 m in the afternoon. How many meters did the runner jog in total?*
  - **Problem 5:** **Step 1 [Multiple Choice]:** Select **`60 minutes`** — *A recipe requires 45 minutes of baking. If the cake is placed in the oven at 2:30 PM, and cools for 0.25 hours after baking, how many total minutes does baking plus cooling take?*

### G7 Term 2 · Slot 1/5 · `MAT7-T2-DP-W7` — Term 2 Module 1: Data Gathering & Frequency Distribution Tables
- **Quiz / Activity Title:** `Data Gathering & Frequency Tables Quiz`
- **Concept Check Poll:** *Steven quietly watched classmates enter the room and recorded whether each student sat in the front row or back row. Which data collection method did he use?* → Select any option (e.g., `Observation Method`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Frequency table`** — *Choose the correct statistical term.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`Interview Method`** — *Identify the data collection method.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Experiment Method`** — *Select the method where a researcher applies treatments (Recipe A vs. Recipe B) to compare outcomes.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`2`** — *Count the frequency of the score 25 in the list.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`25`** — *Step 1: Compute the range of the examination scores (Highest value minus Lowest value).* | **Step 2 [Type Answer]:** **`5`** — *Step 2: In the 20-student quiz dataset (21, 23, 19, 17, 12, 15, 15, 17, 17, 19, 23, 23, 21, 23, 25, 25, 21, 19, 19, 19), what is the frequency of the score 19?*

### G7 Term 2 · Slot 2/5 · `MAT7-T2-DP-W7` — Term 2 Module 2: Statistical Questions, Population vs. Sample & Data Types
- **Quiz / Activity Title:** `Statistical Questions, Population vs. Sample & Data Types Quiz`
- **Concept Check Poll:** *In Statistical Questions, Population vs. Sample & Data Types, which statement best describes the core mathematical rule?* → Select any option (e.g., `Distinguish statistical from non-statistical questions and qualitative from quantitative data.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`25`** — *Compute Sample size of 25 from 200.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`25`** — *Which value matches Sample size of 25 from 200?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Distinguish statistical from non-statistical questions and qualitative from quantitative data.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`25`** — *Re-enter the exact verified value for Sample size of 25 from 200.*

### G7 Term 2 · Slot 3/5 · `MAT7-T2-DP-W7` — Term 2 Module 3: Ungrouped Frequency Tables & Relative Frequency
- **Quiz / Activity Title:** `Ungrouped Frequency Tables & Relative Frequency Quiz`
- **Concept Check Poll:** *In Ungrouped Frequency Tables & Relative Frequency, which statement best describes the core mathematical rule?* → Select any option (e.g., `Tally raw scores and compute relative frequency percentages.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`25`** — *Compute Frequency 10 out of 40 in %.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`25`** — *Which value matches Frequency 10 out of 40 in %?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Tally raw scores and compute relative frequency percentages.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`25`** — *Re-enter the exact verified value for Frequency 10 out of 40 in %.*

### G7 Term 2 · Slot 4/5 · `MAT7-T2-DP-W7` — Term 2 Module 4: Grouped Frequency Distribution: Range, Class Width & Intervals
- **Quiz / Activity Title:** `Grouped Frequency Distribution: Range, Class Width & Intervals Quiz`
- **Concept Check Poll:** *In Grouped Frequency Distribution: Range, Class Width & Intervals, which statement best describes the core mathematical rule?* → Select any option (e.g., `Compute range R = Max - Min and class width i for grouped frequency tables.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`55`** — *Compute Range of 95 and 40.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`55`** — *Which value matches Range of 95 and 40?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compute range R = Max - Min and class width i for grouped frequency tables.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`55`** — *Re-enter the exact verified value for Range of 95 and 40.*

### G7 Term 2 · Slot 5/5 · `MAT7-T2-DP-W7` — Term 2 Module 5: Interpreting Frequency Tables & Cumulative Frequencies
- **Quiz / Activity Title:** `Interpreting Frequency Tables & Cumulative Frequencies Quiz`
- **Concept Check Poll:** *In Interpreting Frequency Tables & Cumulative Frequencies, which statement best describes the core mathematical rule?* → Select any option (e.g., `Read class marks (midpoints) and cumulative frequencies from organized tables.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`15`** — *Compute Midpoint of 10 and 20.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`15`** — *Which value matches Midpoint of 10 and 20?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Read class marks (midpoints) and cumulative frequencies from organized tables.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`15`** — *Re-enter the exact verified value for Midpoint of 10 and 20.*

### G7 Term 3 · Slot 1/5 · `MAT7-T3-NA-W3` — Term 3 Module 1: Solving Linear Equations in One Variable
- **Quiz / Activity Title:** `Solving Linear Equations Quiz`
- **Concept Check Poll:** *To isolate the variable x in the equation 6x - 4 = 20, what is the cleanest first step?* → Select any option (e.g., `Add 4 to both sides to get 6x = 24`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`5`** — *Isolate x using the Addition and Multiplication Properties of Equality.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`2`** — *Solve 12x - 14 = 10 for x.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`51 kg`** — *Set up n + (n + 3) = 105 and solve for Nina's weight n.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`37 cm`** — *Solve x + (x + 1) + (x + 2) = 108 and find the longest side x + 2.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`24`** — *Step 1: Add 4 to both sides of 6x - 4 = 20. What number is now on the right-hand side (equal to 6x)?* | **Step 2 [Type Answer]:** **`4`** — *Step 2: Divide both sides of 6x = 24 by 6 to find the value of x.*

### G7 Term 3 · Slot 2/5 · `MAT7-T3-NA-W3` — Term 3 Module 2: Translating Verbal Phrases into Algebraic Equations
- **Quiz / Activity Title:** `Translating Verbal Phrases into Algebraic Equations Quiz`
- **Concept Check Poll:** *In Translating Verbal Phrases into Algebraic Equations, which statement best describes the core mathematical rule?* → Select any option (e.g., `Translate English/Filipino mathematical statements into one-variable equations.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`11`** — *Compute Solve x + 9 = 20.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`11`** — *Which value matches Solve x + 9 = 20?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Translate English/Filipino mathematical statements into one-variable equations.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`11`** — *Re-enter the exact verified value for Solve x + 9 = 20.*

### G7 Term 3 · Slot 3/5 · `MAT7-T3-NA-W3` — Term 3 Module 3: Addition & Multiplication Properties of Equality
- **Quiz / Activity Title:** `Addition & Multiplication Properties of Equality Quiz`
- **Concept Check Poll:** *In Addition & Multiplication Properties of Equality, which statement best describes the core mathematical rule?* → Select any option (e.g., `Isolate variables in two-step linear equations ax + b = c.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5`** — *Compute Solve 4x - 7 = 13.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5`** — *Which value matches Solve 4x - 7 = 13?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Isolate variables in two-step linear equations ax + b = c.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5`** — *Re-enter the exact verified value for Solve 4x - 7 = 13.*

### G7 Term 3 · Slot 4/5 · `MAT7-T3-NA-W3` — Term 3 Module 4: Solving Equations with Variables on Both Sides & Literal Equations
- **Quiz / Activity Title:** `Solving Equations with Variables on Both Sides & Literal Equations Quiz`
- **Concept Check Poll:** *In Solving Equations with Variables on Both Sides & Literal Equations, which statement best describes the core mathematical rule?* → Select any option (e.g., `Collect variable terms on one side and isolate specified variables in formulas.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`6`** — *Compute Solve 5x - 2 = 3x + 10.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`6`** — *Which value matches Solve 5x - 2 = 3x + 10?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Collect variable terms on one side and isolate specified variables in formulas.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`6`** — *Re-enter the exact verified value for Solve 5x - 2 = 3x + 10.*

### G7 Term 3 · Slot 5/5 · `MAT7-T3-NA-W3` — Term 3 Module 5: Linear Inequalities in One Variable & Sign-Flip Rule
- **Quiz / Activity Title:** `Linear Inequalities in One Variable & Sign-Flip Rule Quiz`
- **Concept Check Poll:** *In Linear Inequalities in One Variable & Sign-Flip Rule, which statement best describes the core mathematical rule?* → Select any option (e.g., `Solve linear inequalities and reverse the inequality symbol when multiplying or dividing by a negative number.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`-5`** — *Compute Boundary of -2x < 10.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`-5`** — *Which value matches Boundary of -2x < 10?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Solve linear inequalities and reverse the inequality symbol when multiplying or dividing by a negative number.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`-5`** — *Re-enter the exact verified value for Boundary of -2x < 10.*

## Grade 8 Answer Key (`DEMO-G8`)

### G8 Term 1 · Slot 1/5 · `MAT8-T1-NA-W3` — Term 1 Module 1: Factoring Perfect Square & General Quadratic Trinomials
- **Quiz / Activity Title:** `Factoring Quadratic Trinomials Quiz`
- **Concept Check Poll:** *Why is 4x^2 - 20x - 25 NOT a perfect square trinomial?* → Select any option (e.g., `Its last term (-25) is negative, whereas the square of any real term must be positive (+25)`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`x^2 + 6x + 9`** — *Check that the first and last terms are positive perfect squares and the middle term is 2ab.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`(x - 3y)^2`** — *Use a^2 - 2ab + b^2 = (a - b)^2.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`(x + 8)(x - 12)`** — *Find two integers whose product is -96 and whose sum is -4.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`2x - 1`** — *Factor 6x^2 + x - 2 as (3x + 2)(width).*
  - **Problem 5:** **Step 1 [Type Answer]:** **`4`** — *Step 1: In b^2 + 6b + 8 = (b + 2)(b + k), enter the positive integer k.* | **Step 2 [Type Answer]:** **`2`** — *Step 2: In 2x^2 - 3x - 9 = (m*x + 3)(x - 3), enter the leading integer coefficient m.*

### G8 Term 1 · Slot 2/5 · `MAT8-T1-NA-W3` — Term 1 Module 2: Factoring by Greatest Common Monomial Factor (GCMF) & Difference of Squares
- **Quiz / Activity Title:** `Factoring by Greatest Common Monomial Factor (GCMF) & Difference of Squares Quiz`
- **Concept Check Poll:** *In Factoring by Greatest Common Monomial Factor (GCMF) & Difference of Squares, which statement best describes the core mathematical rule?* → Select any option (e.g., `Factor out the GCMF and factor a^2 - b^2 = (a - b)(a + b).`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`7`** — *Compute Positive root of x^2 - 49 = 0.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`7`** — *Which value matches Positive root of x^2 - 49 = 0?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Factor out the GCMF and factor a^2 - b^2 = (a - b)(a + b).`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`7`** — *Re-enter the exact verified value for Positive root of x^2 - 49 = 0.*

### G8 Term 1 · Slot 3/5 · `MAT8-T1-NA-W3` — Term 1 Module 3: Factoring Perfect Square Trinomials (PST)
- **Quiz / Activity Title:** `Factoring Perfect Square Trinomials (PST) Quiz`
- **Concept Check Poll:** *In Factoring Perfect Square Trinomials (PST), which statement best describes the core mathematical rule?* → Select any option (e.g., `Verify the middle term 2ab and factor a^2 ± 2ab + b^2 = (a ± b)^2.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5`** — *Compute Constant k in (x + k)^2 = x^2 + 10x + 25.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5`** — *Which value matches Constant k in (x + k)^2 = x^2 + 10x + 25?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Verify the middle term 2ab and factor a^2 ± 2ab + b^2 = (a ± b)^2.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5`** — *Re-enter the exact verified value for Constant k in (x + k)^2 = x^2 + 10x + 25.*

### G8 Term 1 · Slot 4/5 · `MAT8-T1-NA-W3` — Term 1 Module 4: Factoring General Trinomials x^2 + bx + c (a = 1)
- **Quiz / Activity Title:** `Factoring General Trinomials x^2 + bx + c (a = 1) Quiz`
- **Concept Check Poll:** *In Factoring General Trinomials x^2 + bx + c (a = 1), which statement best describes the core mathematical rule?* → Select any option (e.g., `Find factor pairs of c whose sum is b to factor monic quadratic trinomials.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5`** — *Compute Larger number with sum 9 and product 20.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5`** — *Which value matches Larger number with sum 9 and product 20?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Find factor pairs of c whose sum is b to factor monic quadratic trinomials.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5`** — *Re-enter the exact verified value for Larger number with sum 9 and product 20.*

### G8 Term 1 · Slot 5/5 · `MAT8-T1-NA-W3` — Term 1 Module 5: Factoring Trinomials ax^2 + bx + c (a > 1) by AC Grouping
- **Quiz / Activity Title:** `Factoring Trinomials ax^2 + bx + c (a > 1) by AC Grouping Quiz`
- **Concept Check Poll:** *In Factoring Trinomials ax^2 + bx + c (a > 1) by AC Grouping, which statement best describes the core mathematical rule?* → Select any option (e.g., `Use the AC method to split the middle term and factor by grouping.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`6`** — *Compute Product a*c for 2x^2 + 7x + 3.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`6`** — *Which value matches Product a*c for 2x^2 + 7x + 3?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Use the AC method to split the middle term and factor by grouping.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`6`** — *Re-enter the exact verified value for Product a*c for 2x^2 + 7x + 3.*

### G8 Term 2 · Slot 1/5 · `MAT8-T2-NA-W8` — Term 2 Module 1: Linear Equations in Two Variables & Slope of a Line
- **Quiz / Activity Title:** `Linear Equations & Slope Quiz`
- **Concept Check Poll:** *What is the slope of a horizontal line passing through (3, 2) and (-5, 2)?* → Select any option (e.g., `Zero (m = 0), because the vertical rise is 2 - 2 = 0`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`x - y = 11`** — *Identify the equation matching Ax + By = C.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`2`** — *Substitute y = 1 into 2x + 3y = 7 and solve for x.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`m = -A / B`** — *Solve Ax + By = C for y to see the coefficient of x.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`3/4`** — *Apply m = -A / B using A = 3 and B = -4.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`2`** — *Step 1: Compute the slope m of the line using m = (y2 - y1) / (x2 - x1).* | **Step 2 [Type Answer]:** **`(1, 3)`** — *Step 2: Plot the point (1, 3) on the line y = 2x + 1 (or enter X = 1, Y = 3 in the numeric controls).*

### G8 Term 2 · Slot 2/5 · `MAT8-T2-NA-W8` — Term 2 Module 2: Ordered Pairs, Solutions of Ax + By = C & Intercepts
- **Quiz / Activity Title:** `Ordered Pairs, Solutions of Ax + By = C & Intercepts Quiz`
- **Concept Check Poll:** *In Ordered Pairs, Solutions of Ax + By = C & Intercepts, which statement best describes the core mathematical rule?* → Select any option (e.g., `Verify ordered-pair solutions and find x- and y-intercepts of linear equations.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`6`** — *Compute x-intercept of 2x + 3y = 12.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`6`** — *Which value matches x-intercept of 2x + 3y = 12?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Verify ordered-pair solutions and find x- and y-intercepts of linear equations.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`6`** — *Re-enter the exact verified value for x-intercept of 2x + 3y = 12.*

### G8 Term 2 · Slot 3/5 · `MAT8-T2-NA-W8` — Term 2 Module 3: Slope of a Line from Two Points & Graphical Interpretation
- **Quiz / Activity Title:** `Slope of a Line from Two Points & Graphical Interpretation Quiz`
- **Concept Check Poll:** *In Slope of a Line from Two Points & Graphical Interpretation, which statement best describes the core mathematical rule?* → Select any option (e.g., `Calculate slope m = (y2 - y1)/(x2 - x1) and classify positive, negative, zero, and undefined slopes.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`4`** — *Compute Slope through (1, 2) and (3, 10).*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`4`** — *Which value matches Slope through (1, 2) and (3, 10)?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Calculate slope m = (y2 - y1)/(x2 - x1) and classify positive, negative, zero, and undefined slopes.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`4`** — *Re-enter the exact verified value for Slope through (1, 2) and (3, 10).*

### G8 Term 2 · Slot 4/5 · `MAT8-T2-NA-W8` — Term 2 Module 4: Writing Equations of Lines: Slope-Intercept, Point-Slope & Two-Point Forms
- **Quiz / Activity Title:** `Writing Equations of Lines: Slope-Intercept, Point-Slope & Two-Point Forms Quiz`
- **Concept Check Poll:** *In Writing Equations of Lines: Slope-Intercept, Point-Slope & Two-Point Forms, which statement best describes the core mathematical rule?* → Select any option (e.g., `Determine the equation of a line y = mx + b from given geometric conditions.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`3`** — *Compute y-intercept b of line with m = 2 through (1, 5).*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`3`** — *Which value matches y-intercept b of line with m = 2 through (1, 5)?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Determine the equation of a line y = mx + b from given geometric conditions.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3`** — *Re-enter the exact verified value for y-intercept b of line with m = 2 through (1, 5).*

### G8 Term 2 · Slot 5/5 · `MAT8-T2-NA-W8` — Term 2 Module 5: Modelling Rate-of-Change Word Problems with Linear Equations
- **Quiz / Activity Title:** `Modelling Rate-of-Change Word Problems with Linear Equations Quiz`
- **Concept Check Poll:** *In Modelling Rate-of-Change Word Problems with Linear Equations, which statement best describes the core mathematical rule?* → Select any option (e.g., `Model linear cost, distance, and savings problems using y = mx + b.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`14`** — *Compute Value of y = 3x + 2 when x = 4.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`14`** — *Which value matches Value of y = 3x + 2 when x = 4?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Model linear cost, distance, and savings problems using y = mx + b.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`14`** — *Re-enter the exact verified value for Value of y = 3x + 2 when x = 4.*

### G8 Term 3 · Slot 1/5 · `MAT8-T3-NA-W2` — Term 3 Module 1: Solving Systems of Linear Equations in Two Variables
- **Quiz / Activity Title:** `Systems of Linear Equations Quiz`
- **Concept Check Poll:** *Why is the Elimination by Addition method ideal for the system x + y = 5 and x - y = 7?* → Select any option (e.g., `The y-terms (+y and -y) have opposite coefficients and cancel immediately when added`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Substitution`** — *Notice that the first equation is already solved for y in terms of x.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`x + y = 5 and x - y = 7`** — *Look for a pair of equations where one variable has opposite coefficients (+1 and -1).*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`x + 3(2x - 9) = 8`** — *Replace y in x + 3y = 8 with the entire binomial (2x - 9).*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`8`** — *Substitute x = 15 - y into 20x + 25y = 340 and solve for y.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3`** — *Step 1: Substitute x = 2y + 4 into x + 3y = 19 to get (2y + 4) + 3y = 19, and find the value of y.* | **Step 2 [Type Answer]:** **`10`** — *Step 2: Substitute y = 3 back into x = 2y + 4 to find the value of x.*

### G8 Term 3 · Slot 2/5 · `MAT8-T3-NA-W2` — Term 3 Module 2: Classifying Systems: Consistent Independent, Dependent & Inconsistent
- **Quiz / Activity Title:** `Classifying Systems: Consistent Independent, Dependent & Inconsistent Quiz`
- **Concept Check Poll:** *In Classifying Systems: Consistent Independent, Dependent & Inconsistent, which statement best describes the core mathematical rule?* → Select any option (e.g., `Compare slope and y-intercept ratios to determine whether lines intersect, coincide, or are parallel.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`1`** — *Compute Number of solutions for intersecting lines.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`1`** — *Which value matches Number of solutions for intersecting lines?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compare slope and y-intercept ratios to determine whether lines intersect, coincide, or are parallel.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`1`** — *Re-enter the exact verified value for Number of solutions for intersecting lines.*

### G8 Term 3 · Slot 3/5 · `MAT8-T3-NA-W2` — Term 3 Module 3: Solving Systems of Linear Equations by Substitution
- **Quiz / Activity Title:** `Solving Systems of Linear Equations by Substitution Quiz`
- **Concept Check Poll:** *In Solving Systems of Linear Equations by Substitution, which statement best describes the core mathematical rule?* → Select any option (e.g., `Isolate one variable and substitute into the second equation to find the intersection point.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`3`** — *Compute Solve x if y = 2x and x + y = 9.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`3`** — *Which value matches Solve x if y = 2x and x + y = 9?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Isolate one variable and substitute into the second equation to find the intersection point.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3`** — *Re-enter the exact verified value for Solve x if y = 2x and x + y = 9.*

### G8 Term 3 · Slot 4/5 · `MAT8-T3-NA-W2` — Term 3 Module 4: Solving Systems of Linear Equations by Elimination
- **Quiz / Activity Title:** `Solving Systems of Linear Equations by Elimination Quiz`
- **Concept Check Poll:** *In Solving Systems of Linear Equations by Elimination, which statement best describes the core mathematical rule?* → Select any option (e.g., `Add or subtract equations to eliminate a variable and solve for the ordered pair.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`7`** — *Compute Solve x if x + y = 10 and x - y = 4.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`7`** — *Which value matches Solve x if x + y = 10 and x - y = 4?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Add or subtract equations to eliminate a variable and solve for the ordered pair.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`7`** — *Re-enter the exact verified value for Solve x if x + y = 10 and x - y = 4.*

### G8 Term 3 · Slot 5/5 · `MAT8-T3-NA-W2` — Term 3 Module 5: Word Problems Involving Systems of Linear Equations (Number, Coin & Mixture)
- **Quiz / Activity Title:** `Word Problems Involving Systems of Linear Equations (Number, Coin & Mixture) Quiz`
- **Concept Check Poll:** *In Word Problems Involving Systems of Linear Equations (Number, Coin & Mixture), which statement best describes the core mathematical rule?* → Select any option (e.g., `Model and solve two-unknown word problems using systems of linear equations.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`9`** — *Compute Larger of two numbers with sum 15 and difference 3.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`9`** — *Which value matches Larger of two numbers with sum 15 and difference 3?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Model and solve two-unknown word problems using systems of linear equations.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`9`** — *Re-enter the exact verified value for Larger of two numbers with sum 15 and difference 3.*

## Grade 9 Answer Key (`DEMO-G9`)

### G9 Term 1 · Slot 1/5 · `MAT9-T1-MG-W2` — Term 1 Module 1: Parallel Lines, Transversals & Properties of Parallelograms
- **Quiz / Activity Title:** `Parallelograms & Transversals Quiz`
- **Concept Check Poll:** *Which statement is ALWAYS true for the diagonals of EVERY parallelogram?* → Select any option (e.g., `They bisect each other at their point of intersection`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Diagonals EG and FH bisect each other`** — *Choose the valid parallelogram diagonal theorem.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`100°`** — *Notice that angle HEF (at E) and angle FGH (at G) are opposite angles.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`EF = HG and EH = FG`** — *Identify the option stating that both pairs of OPPOSITE sides are congruent.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Diagonals are always congruent`** — *Identify the statement that holds only for rectangles/squares rather than all parallelograms.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`80`** — *Step 1: Consecutive angles HEF and EFG are supplementary. Find m(angle EFG) in degrees (enter number only).* | **Step 2 [Type Answer]:** **`14`** — *Step 2: If half-diagonal segment EM measures 7 cm, what is the full length of diagonal EG in centimeters?*

### G9 Term 1 · Slot 2/5 · `MAT9-T1-MG-W2` — Term 1 Module 2: Opposite Sides & Opposite Angles of a Parallelogram
- **Quiz / Activity Title:** `Opposite Sides & Opposite Angles of a Parallelogram Quiz`
- **Concept Check Poll:** *In Opposite Sides & Opposite Angles of a Parallelogram, which statement best describes the core mathematical rule?* → Select any option (e.g., `Equate congruent opposite sides and opposite angles in parallelograms to solve for unknowns.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`68`** — *Compute Opposite angle to 68° in a parallelogram.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`68`** — *Which value matches Opposite angle to 68° in a parallelogram?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Equate congruent opposite sides and opposite angles in parallelograms to solve for unknowns.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`68`** — *Re-enter the exact verified value for Opposite angle to 68° in a parallelogram.*

### G9 Term 1 · Slot 3/5 · `MAT9-T1-MG-W2` — Term 1 Module 3: Consecutive Angles & Bisecting Diagonals of a Parallelogram
- **Quiz / Activity Title:** `Consecutive Angles & Bisecting Diagonals of a Parallelogram Quiz`
- **Concept Check Poll:** *In Consecutive Angles & Bisecting Diagonals of a Parallelogram, which statement best describes the core mathematical rule?* → Select any option (e.g., `Use supplementary consecutive angles (sum = 180°) and bisecting diagonals.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`105`** — *Compute Consecutive angle to 75° in a parallelogram.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`105`** — *Which value matches Consecutive angle to 75° in a parallelogram?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Use supplementary consecutive angles (sum = 180°) and bisecting diagonals.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`105`** — *Re-enter the exact verified value for Consecutive angle to 75° in a parallelogram.*

### G9 Term 1 · Slot 4/5 · `MAT9-T1-MG-W2` — Term 1 Module 4: Special Parallelograms: Rectangles, Rhombuses & Squares
- **Quiz / Activity Title:** `Special Parallelograms: Rectangles, Rhombuses & Squares Quiz`
- **Concept Check Poll:** *In Special Parallelograms: Rectangles, Rhombuses & Squares, which statement best describes the core mathematical rule?* → Select any option (e.g., `Apply diagonal congruence in rectangles and perpendicular diagonals in rhombuses and squares.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`90`** — *Compute Angle between diagonals of a rhombus in degrees.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`90`** — *Which value matches Angle between diagonals of a rhombus in degrees?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Apply diagonal congruence in rectangles and perpendicular diagonals in rhombuses and squares.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`90`** — *Re-enter the exact verified value for Angle between diagonals of a rhombus in degrees.*

### G9 Term 1 · Slot 5/5 · `MAT9-T1-MG-W2` — Term 1 Module 5: Midline Theorem & Trapezoid Median Problems
- **Quiz / Activity Title:** `Midline Theorem & Trapezoid Median Problems Quiz`
- **Concept Check Poll:** *In Midline Theorem & Trapezoid Median Problems, which statement best describes the core mathematical rule?* → Select any option (e.g., `Compute segment lengths using the Triangle Midline Theorem and Trapezoid Median Theorem.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`9`** — *Compute Midline length when parallel base is 18.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`9`** — *Which value matches Midline length when parallel base is 18?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compute segment lengths using the Triangle Midline Theorem and Trapezoid Median Theorem.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`9`** — *Re-enter the exact verified value for Midline length when parallel base is 18.*

### G9 Term 2 · Slot 1/5 · `MAT9-T2-NA-W9` — Term 2 Module 1: Solving Quadratic Equations by Factoring
- **Quiz / Activity Title:** `Solving Quadratic Equations Quiz`
- **Concept Check Poll:** *Before factoring 6x^2 - 30x = -36 to apply the Zero Product Property, what must you do first?* → Select any option (e.g., `Add 36 to both sides so the equation is in standard form 6x^2 - 30x + 36 = 0`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Zero Product Property`** — *Identify the algebraic property that justifies setting each factor equal to zero.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`(x + 5)^2`** — *Factor the perfect square trinomial x^2 + 10x + 25.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`{2, 3}`** — *Rewrite as 6x^2 - 30x + 36 = 0, divide by 6, and factor.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`width = 3 in, length = 8 in`** — *Solve w(w + 5) = 24 for positive width w and length w + 5.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`-3`** — *Step 1: Equate the first factor (x + 3) to zero and enter the negative root.* | **Step 2 [Type Answer]:** **`6`** — *Step 2: Equate the second factor (x - 6) to zero and enter the positive root.*

### G9 Term 2 · Slot 2/5 · `MAT9-T2-NA-W9` — Term 2 Module 2: Standard Form ax^2 + bx + c = 0 & Identifying Coefficients
- **Quiz / Activity Title:** `Standard Form ax^2 + bx + c = 0 & Identifying Coefficients Quiz`
- **Concept Check Poll:** *In Standard Form ax^2 + bx + c = 0 & Identifying Coefficients, which statement best describes the core mathematical rule?* → Select any option (e.g., `Rewrite quadratic equations in standard form and identify a, b, and c.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`-7`** — *Compute Coefficient b in 3x^2 - 7x + 2 = 0.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`-7`** — *Which value matches Coefficient b in 3x^2 - 7x + 2 = 0?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Rewrite quadratic equations in standard form and identify a, b, and c.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`-7`** — *Re-enter the exact verified value for Coefficient b in 3x^2 - 7x + 2 = 0.*

### G9 Term 2 · Slot 3/5 · `MAT9-T2-NA-W9` — Term 2 Module 3: Solving Quadratic Equations by Extracting Square Roots
- **Quiz / Activity Title:** `Solving Quadratic Equations by Extracting Square Roots Quiz`
- **Concept Check Poll:** *In Solving Quadratic Equations by Extracting Square Roots, which statement best describes the core mathematical rule?* → Select any option (e.g., `Solve x^2 = k and (x - h)^2 = k by taking both positive and negative square roots.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`6`** — *Compute Positive root of x^2 - 36 = 0.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`6`** — *Which value matches Positive root of x^2 - 36 = 0?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Solve x^2 = k and (x - h)^2 = k by taking both positive and negative square roots.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`6`** — *Re-enter the exact verified value for Positive root of x^2 - 36 = 0.*

### G9 Term 2 · Slot 4/5 · `MAT9-T2-NA-W9` — Term 2 Module 4: Zero-Product Property & Factoring Monic Quadratic Equations
- **Quiz / Activity Title:** `Zero-Product Property & Factoring Monic Quadratic Equations Quiz`
- **Concept Check Poll:** *In Zero-Product Property & Factoring Monic Quadratic Equations, which statement best describes the core mathematical rule?* → Select any option (e.g., `Factor x^2 + bx + c = 0 and apply AB = 0 to find both roots.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`3`** — *Compute Larger root of x^2 - 5x + 6 = 0.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`3`** — *Which value matches Larger root of x^2 - 5x + 6 = 0?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Factor x^2 + bx + c = 0 and apply AB = 0 to find both roots.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3`** — *Re-enter the exact verified value for Larger root of x^2 - 5x + 6 = 0.*

### G9 Term 2 · Slot 5/5 · `MAT9-T2-NA-W9` — Term 2 Module 5: Area & Consecutive-Integer Word Problems Leading to Quadratics
- **Quiz / Activity Title:** `Area & Consecutive-Integer Word Problems Leading to Quadratics Quiz`
- **Concept Check Poll:** *In Area & Consecutive-Integer Word Problems Leading to Quadratics, which statement best describes the core mathematical rule?* → Select any option (e.g., `Formulate and solve geometric area problems using factored quadratic equations.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`3`** — *Compute Positive root of x(x + 2) = 15.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`3`** — *Which value matches Positive root of x(x + 2) = 15?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Formulate and solve geometric area problems using factored quadratic equations.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3`** — *Re-enter the exact verified value for Positive root of x(x + 2) = 15.*

### G9 Term 3 · Slot 1/5 · `MAT9-T3-MG-W6` — Term 3 Module 1: Right Triangle Trigonometric Ratios (SOH-CAH-TOA)
- **Quiz / Activity Title:** `Right Triangle Trigonometric Ratios Quiz`
- **Concept Check Poll:** *In SOH-CAH-TOA, which ratio compares the Opposite leg to the Adjacent leg without using the hypotenuse?* → Select any option (e.g., `Tangent (tan = Opposite / Adjacent)`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Pythagorean Formula`** — *Choose the theorem relating the legs and hypotenuse of a right triangle.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`12/13`** — *Use SOH: sin(A) = Opposite / Hypotenuse.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`40/41`** — *Use CAH: cos(A) = Adjacent / Hypotenuse.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`tan(A) = 3/4 = 0.75`** — *Use TOA relative to marked angle A: select ratio tan, enter Opposite = 3, Adjacent = 4, and value tan(A) = 0.75.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`15`** — *Step 1: Use the Pythagorean Theorem (17^2 = 8^2 + AC^2) to find the length of the adjacent leg AC.* | **Step 2 [Type Answer]:** **`15/17`** — *Step 2: Express cos(theta) = Adjacent / Hypotenuse in simplest fraction form.*

### G9 Term 3 · Slot 2/5 · `MAT9-T3-MG-W6` — Term 3 Module 2: Primary Trigonometric Ratios: Sine, Cosine & Tangent (SOH-CAH-TOA)
- **Quiz / Activity Title:** `Primary Trigonometric Ratios: Sine, Cosine & Tangent (SOH-CAH-TOA) Quiz`
- **Concept Check Poll:** *In Primary Trigonometric Ratios: Sine, Cosine & Tangent (SOH-CAH-TOA), which statement best describes the core mathematical rule?* → Select any option (e.g., `Compute sin, cos, and tan in 3-4-5, 5-12-13, and 8-15-17 right triangles.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5/13`** — *Compute sin(A) when Opposite = 5 and Hypotenuse = 13.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5/13`** — *Which value matches sin(A) when Opposite = 5 and Hypotenuse = 13?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compute sin, cos, and tan in 3-4-5, 5-12-13, and 8-15-17 right triangles.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5/13`** — *Re-enter the exact verified value for sin(A) when Opposite = 5 and Hypotenuse = 13.*

### G9 Term 3 · Slot 3/5 · `MAT9-T3-MG-W6` — Term 3 Module 3: Reciprocal Ratios: Cosecant, Secant & Cotangent (CHO-SHA-CAO)
- **Quiz / Activity Title:** `Reciprocal Ratios: Cosecant, Secant & Cotangent (CHO-SHA-CAO) Quiz`
- **Concept Check Poll:** *In Reciprocal Ratios: Cosecant, Secant & Cotangent (CHO-SHA-CAO), which statement best describes the core mathematical rule?* → Select any option (e.g., `Compute csc, sec, and cot as reciprocals of sin, cos, and tan.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5/3`** — *Compute sec(A) when cos(A) = 3/5.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5/3`** — *Which value matches sec(A) when cos(A) = 3/5?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compute csc, sec, and cot as reciprocals of sin, cos, and tan.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5/3`** — *Re-enter the exact verified value for sec(A) when cos(A) = 3/5.*

### G9 Term 3 · Slot 4/5 · `MAT9-T3-MG-W6` — Term 3 Module 4: Trigonometric Ratios of Special Angles (30°, 45°, 60°)
- **Quiz / Activity Title:** `Trigonometric Ratios of Special Angles (30°, 45°, 60°) Quiz`
- **Concept Check Poll:** *In Trigonometric Ratios of Special Angles (30°, 45°, 60°), which statement best describes the core mathematical rule?* → Select any option (e.g., `Evaluate exact trigonometric expressions using 45°-45°-90° and 30°-60°-90° triangles.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`1`** — *Compute Exact value of tan(45°).*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`1`** — *Which value matches Exact value of tan(45°)?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Evaluate exact trigonometric expressions using 45°-45°-90° and 30°-60°-90° triangles.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`1`** — *Re-enter the exact verified value for Exact value of tan(45°).*

### G9 Term 3 · Slot 5/5 · `MAT9-T3-MG-W6` — Term 3 Module 5: Solving Right Triangles & Angles of Elevation and Depression
- **Quiz / Activity Title:** `Solving Right Triangles & Angles of Elevation and Depression Quiz`
- **Concept Check Poll:** *In Solving Right Triangles & Angles of Elevation and Depression, which statement best describes the core mathematical rule?* → Select any option (e.g., `Apply trigonometric ratios to find unknown heights and distances in real-world elevation problems.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`20`** — *Compute Height of tree when distance is 20 m and tan(45°) = 1.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`20`** — *Which value matches Height of tree when distance is 20 m and tan(45°) = 1?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Apply trigonometric ratios to find unknown heights and distances in real-world elevation problems.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`20`** — *Re-enter the exact verified value for Height of tree when distance is 20 m and tan(45°) = 1.*

## Grade 10 Answer Key (`DEMO-G10`)

### G10 Term 1 · Slot 1/5 · `MAT10-T1-DP-W8` — Term 1 Module 1: Measures of Position (Quartiles, Deciles & Percentiles)
- **Quiz / Activity Title:** `Measures of Position Quiz`
- **Concept Check Poll:** *Before applying L = k(n + 1)/4 to find a quartile of raw ungrouped scores, what must you ALWAYS do first?* → Select any option (e.g., `Arrange all data values in ascending order from smallest to largest`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Percentile`** — *Choose the measure corresponding to 100 equal parts.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`50th percentile (P50)`** — *Match 2/4 of the distribution to the equivalent decile or percentile.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`6`** — *Order the 10 scores (3, 5, 6, 8, 9, 9, 9, 11, 14, 16) and locate L = (1/4)(10 + 1) = 2.75 (round up to 3rd position).*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Esmeralda scored higher than 99% of the examinees`** — *Interpret the meaning of the 99th percentile rank.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`2`** — *Step 1: Find the first quartile Q1 (located at position (1/4)(11 + 1) = 3rd value).* | **Step 2 [Type Answer]:** **`7`** — *Step 2: Read the third quartile Q3 from the box-and-whisker chart (located at position (3/4)(11 + 1) = 9th value).*

### G10 Term 1 · Slot 2/5 · `MAT10-T1-DP-W8` — Term 1 Module 2: Quartiles (Q1, Q2, Q3) & Interquartile Range of Ungrouped Data
- **Quiz / Activity Title:** `Quartiles (Q1, Q2, Q3) & Interquartile Range of Ungrouped Data Quiz`
- **Concept Check Poll:** *In Quartiles (Q1, Q2, Q3) & Interquartile Range of Ungrouped Data, which statement best describes the core mathematical rule?* → Select any option (e.g., `Locate Q1, Q2, and Q3 using Mendenhall and Sincich rounding rules and compute IQR = Q3 - Q1.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`7`** — *Compute IQR when Q1 = 4 and Q3 = 11.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`7`** — *Which value matches IQR when Q1 = 4 and Q3 = 11?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Locate Q1, Q2, and Q3 using Mendenhall and Sincich rounding rules and compute IQR = Q3 - Q1.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`7`** — *Re-enter the exact verified value for IQR when Q1 = 4 and Q3 = 11.*

### G10 Term 1 · Slot 3/5 · `MAT10-T1-DP-W8` — Term 1 Module 3: Deciles (D1-D9) of Ungrouped Data
- **Quiz / Activity Title:** `Deciles (D1-D9) of Ungrouped Data Quiz`
- **Concept Check Poll:** *In Deciles (D1-D9) of Ungrouped Data, which statement best describes the core mathematical rule?* → Select any option (e.g., `Order observations and compute decile positions L = k(n + 1)/10.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5`** — *Compute Position of D5 when n = 9.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5`** — *Which value matches Position of D5 when n = 9?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Order observations and compute decile positions L = k(n + 1)/10.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5`** — *Re-enter the exact verified value for Position of D5 when n = 9.*

### G10 Term 1 · Slot 4/5 · `MAT10-T1-DP-W8` — Term 1 Module 4: Percentiles (P1-P99) & Percentile Rank Interpretation
- **Quiz / Activity Title:** `Percentiles (P1-P99) & Percentile Rank Interpretation Quiz`
- **Concept Check Poll:** *In Percentiles (P1-P99) & Percentile Rank Interpretation, which statement best describes the core mathematical rule?* → Select any option (e.g., `Calculate percentiles L = k(n + 1)/100 and interpret NCAE and standardized test percentile ranks.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`50`** — *Compute Equivalent percentile to Median Q2.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`50`** — *Which value matches Equivalent percentile to Median Q2?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Calculate percentiles L = k(n + 1)/100 and interpret NCAE and standardized test percentile ranks.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`50`** — *Re-enter the exact verified value for Equivalent percentile to Median Q2.*

### G10 Term 1 · Slot 5/5 · `MAT10-T1-DP-W8` — Term 1 Module 5: Box-and-Whisker Plots & Measures of Position in Grouped Tables
- **Quiz / Activity Title:** `Box-and-Whisker Plots & Measures of Position in Grouped Tables Quiz`
- **Concept Check Poll:** *In Box-and-Whisker Plots & Measures of Position in Grouped Tables, which statement best describes the core mathematical rule?* → Select any option (e.g., `Interpret five-number summaries [Min, Q1, Q2, Q3, Max] and cumulative frequency classes.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`28`** — *Compute Range when Min = 12 and Max = 40.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`28`** — *Which value matches Range when Min = 12 and Max = 40?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Interpret five-number summaries [Min, Q1, Q2, Q3, Max] and cumulative frequency classes.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`28`** — *Re-enter the exact verified value for Range when Min = 12 and Max = 40.*

### G10 Term 2 · Slot 1/5 · `MAT10-T2-NA-W3` — Term 2 Module 1: Discriminant, Nature of Roots & Radical Equations
- **Quiz / Activity Title:** `Discriminant & Radical Equations Quiz`
- **Concept Check Poll:** *After isolating the square root in sqrt(5x + 4) + 6 = 4, you obtain sqrt(5x + 4) = -2. What can you conclude immediately?* → Select any option (e.g., `There is no real solution because a principal square root cannot equal a negative number (-2)`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`-16`** — *Evaluate b^2 - 4ac using a = 1, b = 2, and c = 5.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`Real, rational, and unequal`** — *Compute D = 9^2 - 4(4)(-13) = 81 + 208 = 289 = 17^2 and classify the roots.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`39`** — *Divide both sides by 2, square both sides, and solve for x.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`No real solution`** — *Isolate sqrt(5x + 4) on the left side and check whether a real root exists.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`49`** — *Step 1: Rewrite 5x^2 - 3x = 2 in standard form 5x^2 - 3x - 2 = 0 and compute D = (-3)^2 - 4(5)(-2).* | **Step 2 [Type Answer]:** **`3`** — *Step 2: In sqrt(5a + 1) + 2 = 6, subtract 2 to get sqrt(5a + 1) = 4, square both sides, and solve for a.*

### G10 Term 2 · Slot 2/5 · `MAT10-T2-NA-W3` — Term 2 Module 2: Computing the Discriminant D = b^2 - 4ac & Classifying Roots
- **Quiz / Activity Title:** `Computing the Discriminant D = b^2 - 4ac & Classifying Roots Quiz`
- **Concept Check Poll:** *In Computing the Discriminant D = b^2 - 4ac & Classifying Roots, which statement best describes the core mathematical rule?* → Select any option (e.g., `Compute D = b^2 - 4ac and determine whether roots are real rational, real irrational, equal, or non-real.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`0`** — *Compute Discriminant of x^2 - 6x + 9 = 0.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`0`** — *Which value matches Discriminant of x^2 - 6x + 9 = 0?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compute D = b^2 - 4ac and determine whether roots are real rational, real irrational, equal, or non-real.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`0`** — *Re-enter the exact verified value for Discriminant of x^2 - 6x + 9 = 0.*

### G10 Term 2 · Slot 3/5 · `MAT10-T2-NA-W3` — Term 2 Module 3: Sum and Product of Roots (-b/a and c/a) & Reconstructing Quadratics
- **Quiz / Activity Title:** `Sum and Product of Roots (-b/a and c/a) & Reconstructing Quadratics Quiz`
- **Concept Check Poll:** *In Sum and Product of Roots (-b/a and c/a) & Reconstructing Quadratics, which statement best describes the core mathematical rule?* → Select any option (e.g., `Find the sum -b/a and product c/a of quadratic roots and form quadratic equations from given roots.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`8`** — *Compute Sum of roots of x^2 - 8x + 15 = 0.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`8`** — *Which value matches Sum of roots of x^2 - 8x + 15 = 0?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Find the sum -b/a and product c/a of quadratic roots and form quadratic equations from given roots.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`8`** — *Re-enter the exact verified value for Sum of roots of x^2 - 8x + 15 = 0.*

### G10 Term 2 · Slot 4/5 · `MAT10-T2-NA-W3` — Term 2 Module 4: Solving Radical Equations & Checking for Extraneous Solutions
- **Quiz / Activity Title:** `Solving Radical Equations & Checking for Extraneous Solutions Quiz`
- **Concept Check Poll:** *In Solving Radical Equations & Checking for Extraneous Solutions, which statement best describes the core mathematical rule?* → Select any option (e.g., `Isolate the radical, raise both sides to the index power, and verify roots in the original equation.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`13`** — *Compute Solve sqrt(x + 3) = 4.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`13`** — *Which value matches Solve sqrt(x + 3) = 4?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Isolate the radical, raise both sides to the index power, and verify roots in the original equation.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`13`** — *Re-enter the exact verified value for Solve sqrt(x + 3) = 4.*

### G10 Term 2 · Slot 5/5 · `MAT10-T2-NA-W3` — Term 2 Module 5: Equations Reducible to Quadratics & Radical Word Problems
- **Quiz / Activity Title:** `Equations Reducible to Quadratics & Radical Word Problems Quiz`
- **Concept Check Poll:** *In Equations Reducible to Quadratics & Radical Word Problems, which statement best describes the core mathematical rule?* → Select any option (e.g., `Solve quadratic-form equations and geometric/Pythagorean radical word problems.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5`** — *Compute Solve sqrt(2x - 1) = 3.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5`** — *Which value matches Solve sqrt(2x - 1) = 3?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Solve quadratic-form equations and geometric/Pythagorean radical word problems.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5`** — *Re-enter the exact verified value for Solve sqrt(2x - 1) = 3.*

### G10 Term 3 · Slot 1/5 · `MAT10-T3-DP-W2` — Term 3 Module 1: Probability of Mutually Exclusive & Independent Events
- **Quiz / Activity Title:** `Mutually Exclusive & Independent Events Quiz`
- **Concept Check Poll:** *When two cards are drawn one after another from a deck WITHOUT returning the first card, how are the two draws classified?* → Select any option (e.g., `Dependent events, because removing the first card changes the remaining deck from 52 to 51 cards`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Getting a number less than 3 or a multiple of 3`** — *Find the pair of outcome sets that have NO numbers in common.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`2/3`** — *List the prime numbers on a die {2, 3, 5}, combine with {4}, and divide by 6.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`3/5`** — *Compute (7 + 5) / (8 + 7 + 5) and simplify.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`1/4`** — *Multiply P(Tail) = 1/2 by P(prime on die) = 3/6.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5/8`** — *Step 1: What is the probability P(Green) of picking a green marble from the bag? Express in simplest fraction form.* | **Step 2 [Type Answer]:** **`5/16`** — *Step 2: Multiply P(Green) by P(Tail) = 1/2 to find P(Green and Tail) in simplest fraction form.*

### G10 Term 3 · Slot 2/5 · `MAT10-T3-DP-W2` — Term 3 Module 2: Sample Spaces, Union (A U B) & Intersection (A n B) of Events
- **Quiz / Activity Title:** `Sample Spaces, Union (A U B) & Intersection (A n B) of Events Quiz`
- **Concept Check Poll:** *In Sample Spaces, Union (A U B) & Intersection (A n B) of Events, which statement best describes the core mathematical rule?* → Select any option (e.g., `List sample space outcomes and identify union, intersection, and complement of events.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`6`** — *Compute Outcomes in rolling one fair die.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`6`** — *Which value matches Outcomes in rolling one fair die?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`List sample space outcomes and identify union, intersection, and complement of events.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`6`** — *Re-enter the exact verified value for Outcomes in rolling one fair die.*

### G10 Term 3 · Slot 3/5 · `MAT10-T3-DP-W2` — Term 3 Module 3: Mutually Exclusive vs. Inclusive Events: Addition Rule P(A U B)
- **Quiz / Activity Title:** `Mutually Exclusive vs. Inclusive Events: Addition Rule P(A U B) Quiz`
- **Concept Check Poll:** *In Mutually Exclusive vs. Inclusive Events: Addition Rule P(A U B), which statement best describes the core mathematical rule?* → Select any option (e.g., `Apply P(A U B) = P(A) + P(B) for disjoint events and subtract P(A n B) for overlapping events.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`1/3`** — *Compute P(2 or 5) on a fair 6-sided die in simplest fraction.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`1/3`** — *Which value matches P(2 or 5) on a fair 6-sided die in simplest fraction?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Apply P(A U B) = P(A) + P(B) for disjoint events and subtract P(A n B) for overlapping events.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`1/3`** — *Re-enter the exact verified value for P(2 or 5) on a fair 6-sided die in simplest fraction.*

### G10 Term 3 · Slot 4/5 · `MAT10-T3-DP-W2` — Term 3 Module 4: Independent Events & Multiplication Rule P(A and B) = P(A)P(B)
- **Quiz / Activity Title:** `Independent Events & Multiplication Rule P(A and B) = P(A)P(B) Quiz`
- **Concept Check Poll:** *In Independent Events & Multiplication Rule P(A and B) = P(A)P(B), which statement best describes the core mathematical rule?* → Select any option (e.g., `Compute compound probabilities for independent experiments (with replacement, coins, and dice).`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`1/4`** — *Compute P(Heads and Heads) on two fair coin tosses.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`1/4`** — *Which value matches P(Heads and Heads) on two fair coin tosses?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compute compound probabilities for independent experiments (with replacement, coins, and dice).`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`1/4`** — *Re-enter the exact verified value for P(Heads and Heads) on two fair coin tosses.*

### G10 Term 3 · Slot 5/5 · `MAT10-T3-DP-W2` — Term 3 Module 5: Dependent Events & Conditional Probability Without Replacement
- **Quiz / Activity Title:** `Dependent Events & Conditional Probability Without Replacement Quiz`
- **Concept Check Poll:** *In Dependent Events & Conditional Probability Without Replacement, which statement best describes the core mathematical rule?* → Select any option (e.g., `Adjust sample space denominators after each draw without replacement.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`51`** — *Compute Remaining cards after 1 card is drawn without replacement from 52.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`51`** — *Which value matches Remaining cards after 1 card is drawn without replacement from 52?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Adjust sample space denominators after each draw without replacement.`** — *What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`51`** — *Re-enter the exact verified value for Remaining cards after 1 card is drawn without replacement from 52.*

---

## Part 6: Additional 45 DepEd Three-Term BOW Topic Modules (1/1 Modules Across Grades 7–10)

> [!NOTE]
> **Option A Trimester BOW Expansion (+45 Topics = 115 Modules Total):**
> Alongside the 70 deep `5/5` modules in Part 5 (`25` G7 + `15` G8 + `15` G9 + `15` G10), every remaining DepEd Three-Term BOW topic across Grades 7–10 now has 1 complete playable module (`12` G7 + `11` G8 + `10` G9 + `12` G10 = `45` new modules), bringing class totals to **Grade 7: 37**, **Grade 8: 26**, **Grade 9: 25**, **Grade 10: 27**.

## Grade 7 Additional BOW Topic Modules (12 Topics)

### G7 Term 1 · Topic Module 1/1 · `MAT7-T1-MG-W1` — Term 1 Module 3: Polygons (5, 6, 8, and 10 Sides)
- **Quiz / Activity Title:** `Convex & Regular Polygons Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q3_Mathematics 7_Module 4: Polygons, Module 4 pp. 4-16*)
- **Concept Check Poll:** *Which property guarantees that a hexagon is BOTH convex and regular?* → Select any option (e.g., `All 6 sides are congruent and all 6 interior angles measure 120 degrees`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Octagon`** — *What is the name of a polygon that has 8 sides?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`Regular polygon`** — *A polygon has all sides equal in length and all interior angles equal in measure. How is it classified?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Non-convex`** — *A 6-sided polygon has one interior angle measuring 215 degrees. Is the polygon convex or non-convex?*
  - **Problem 4:** **Step 1 [Type Answer]:** **`10`** — *How many sides does a regular decagon have?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`13`** — *A regular pentagon has a perimeter of 65 cm. What is the length of one of its sides in cm?*

### G7 Term 1 · Topic Module 1/1 · `MAT7-T1-MG-W4` — Term 1 Module 4: Polygon Angles
- **Quiz / Activity Title:** `Interior & Exterior Polygon Angles Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q3_Mathematics 7_Module 5: Angles of a Polygon, Module 5 pp. 4-17*)
- **Concept Check Poll:** *As the number of sides of a regular polygon increases, what happens to each exterior angle?* → Select any option (e.g., `It gets smaller because 360 degrees is divided among more vertices`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`540`** — *What is the sum of the interior angles of a pentagon (5-sided polygon) in degrees?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`360 degrees`** — *What is the sum of the exterior angles of any convex decagon (10-sided polygon), taking one at each vertex?*
  - **Problem 3:** **Step 1 [Type Answer]:** **`120`** — *Find the measure of each interior angle of a regular hexagon (6 sides) in degrees.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`45`** — *What is the measure of one exterior angle of a regular octagon (8 sides) in degrees?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`10`** — *Each exterior angle of a regular polygon measures 36 degrees. How many sides does the polygon have?*

### G7 Term 1 · Topic Module 1/1 · `MAT7-T1-NA-W5` — Term 1 Module 5: Percentages
- **Quiz / Activity Title:** `Percentage Increase & Decrease Quiz`
- **Authorship Classification:** `SINAG adaptation based on DepEd material` (*DepEd Grade 7 Three-Term BOW (MAT7-T1-NA-W5), BOW PDF p. 3*)
- **Concept Check Poll:** *To compute percentage increase accurately, which value goes in the denominator?* → Select any option (e.g., `The original starting value before the change`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`40`** — *What is 25% of 160?*
  - **Problem 2:** **Step 1 [Type Answer]:** **`20`** — *A bookstore increases the price of a notebook from PHP 50 to PHP 60. Find the percentage increase (enter the number only).*
  - **Problem 3:** **Step 1 [Type Answer]:** **`15`** — *Class attendance dropped from 40 learners yesterday to 34 learners today. What is the percentage decrease (enter the number only)?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`PHP 960`** — *A jacket priced at PHP 1,200 is on a 20% discount. What is the sale price?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`560`** — *A calculator costs PHP 500 before a 12% Value-Added Tax (VAT). Find the total price in pesos after adding 12% VAT.*

### G7 Term 1 · Topic Module 1/1 · `MAT7-T1-NA-W6B` — Term 1 Module 6: Financial Planning
- **Quiz / Activity Title:** `Discounts, Commission & Sales Tax Quiz`
- **Authorship Classification:** `SINAG adaptation based on DepEd material` (*DepEd Grade 7 Three-Term BOW (MAT7-T1-NA-W6B), BOW PDF pp. 3-4*)
- **Concept Check Poll:** *If weekly expenses exceed weekly allowance, which budget adjustment creates a positive savings balance?* → Select any option (e.g., `Trim non-essential variable expenses until Expenses < Allowance`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`170`** — *A student receives a weekly allowance of PHP 750 and spends PHP 580 on food and fare. How much budget balance in pesos is left for savings?*
  - **Problem 2:** **Step 1 [Type Answer]:** **`8400`** — *A family earns PHP 24,000 a month and allocates 35% for food. How many pesos are budgeted for food?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`PHP 2,000`** — *A sales agent earns a 5% commission on PHP 40,000 worth of appliance sales. How much commission does the agent earn?*
  - **Problem 4:** **Step 1 [Type Answer]:** **`300`** — *Carlo wants to save PHP 1,800 in 6 weeks for a school project. How much must he save in pesos each week?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`400`** — *Ella deposits PHP 5,000 into a savings account at 4% simple annual interest. How much total simple interest in pesos does she earn after 2 years?*

### G7 Term 1 · Topic Module 1/1 · `MAT7-T1-NA-W8` — Term 1 Module 7: Rates and Speed
- **Quiz / Activity Title:** `Unit Rates & Speed Problems Quiz`
- **Authorship Classification:** `SINAG adaptation based on DepEd material` (*DepEd Grade 7 Three-Term BOW (MAT7-T1-NA-W8), BOW PDF p. 4*)
- **Concept Check Poll:** *To find travel time t when given total distance d and average speed r, which equation should you use?* → Select any option (e.g., `t = d / r`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`35`** — *Six notebooks cost PHP 210. What is the unit price of 1 notebook in pesos?*
  - **Problem 2:** **Step 1 [Type Answer]:** **`60`** — *A bus travels 180 km in 3 hours. What is its average speed in km/h?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`45 km`** — *If a cyclist rides at a constant speed of 18 km/h for 2.5 hours, how far does the cyclist travel?*
  - **Problem 4:** **Step 1 [Type Answer]:** **`4.5`** — *How many hours will it take a delivery van moving at 50 km/h to travel 225 km?*
  - **Problem 5:** **Step 1 [Multiple Choice]:** Select **`Brand B at PHP 85 per liter`** — *Brand A sells 4 liters of cooking oil for PHP 360, while Brand B sells 5 liters for PHP 425. Which brand has the lower unit price, and what is that unit price?*

### G7 Term 1 · Topic Module 1/1 · `MAT7-T1-NA-W9` — Term 1 Module 8: Roots and Irrational Numbers
- **Quiz / Activity Title:** `Square Roots, Cube Roots & Irrational Numbers Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q1_Mathematics 7_Module 7 & Module 8: Principal Roots and Irrational Numbers, Module 7-8 pp. 4-18*)
- **Concept Check Poll:** *How can you estimate which two whole numbers contain sqrt(30) without a calculator?* → Select any option (e.g., `Compare 30 against nearby perfect squares 25 (5^2) and 36 (6^2)`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`12`** — *Find the principal square root of 144.*
  - **Problem 2:** **Step 1 [Type Answer]:** **`3`** — *Find the cube root of 27.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`sqrt(15)`** — *Which of the following numbers is irrational?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`7 and 8`** — *Between which two consecutive integers does sqrt(52) lie?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`15`** — *A square garden has an area of 225 square meters. Find the length of one side of the garden in meters.*

### G7 Term 2 · Topic Module 1/1 · `MAT7-T2-MG-W4` — Term 2 Module 3: Volumes of Solids (Cylinders and Pyramids)
- **Quiz / Activity Title:** `Volume of Cylinders & Pyramids Quiz`
- **Authorship Classification:** `SINAG adaptation based on DepEd material` (*DepEd Grade 7 Three-Term BOW (MAT7-T2-MG-W4), BOW PDF pp. 5-6*)
- **Concept Check Poll:** *Why does the pyramid volume formula include the fraction 1/3?* → Select any option (e.g., `Three congruent pyramids of the same base and height fill one matching prism`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`V = pi * r^2 * h`** — *What formula gives the volume V of a cylinder with radius r and height h?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`90 * pi cm^3`** — *A cylinder has radius 3 cm and height 10 cm. In terms of pi, what is its volume?*
  - **Problem 3:** **Step 1 [Type Answer]:** **`60`** — *Find the volume in cubic centimeters of a square pyramid with base side length 6 cm and height 5 cm.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`72`** — *A rectangular pyramid has base length 8 m, base width 3 m, and height 9 m. Find its volume in cubic meters.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`785`** — *Using pi = 3.14, find the volume in cubic centimeters of a tin can with radius 5 cm and height 10 cm.*

### G7 Term 2 · Topic Module 1/1 · `MAT7-T2-NA-W5` — Term 2 Module 4: Sets and Venn Diagrams
- **Quiz / Activity Title:** `Sets, Subsets & Venn Diagrams Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q1_Mathematics 7_Module 1 & Module 2: Sets and Venn Diagrams, Module 1-2 pp. 4-19*)
- **Concept Check Poll:** *When filling a two-circle Venn diagram for a class survey, which region should you fill first?* → Select any option (e.g., `The overlapping center region (students who belong to BOTH sets)`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`{1, 2, 3, 4, 5}`** — *Given A = {1, 2, 3} and B = {3, 4, 5}, what is the union A U B?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`{4, 8}`** — *Given P = {2, 4, 6, 8} and Q = {4, 8, 12}, what is the intersection of P and Q?*
  - **Problem 3:** **Step 1 [Type Answer]:** **`8`** — *How many subsets does a 3-element set C = {a, b, c} have?*
  - **Problem 4:** **Step 1 [Type Answer]:** **`11`** — *Out of 30 students, 18 like Math, 15 like Science, and 7 like both subjects. How many students like ONLY Math?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`6`** — *In a survey of 40 learners, 22 play basketball, 18 play volleyball, and 6 play both sports. How many learners play NEITHER sport?*

### G7 Term 2 · Topic Module 1/1 · `MAT7-T2-NA-W6` — Term 2 Module 5: Integers and the Number Line
- **Quiz / Activity Title:** `Comparing & Ordering Integers Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q1_Mathematics 7_Module 3: Absolute Value and Integers on the Number Line, Module 3 pp. 4-15*)
- **Concept Check Poll:** *Why is -2 greater than -9?* → Select any option (e.g., `-2 lies further to the right (closer to 0) on the number line than -9`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`-15`** — *Which signed integer represents a scuba diver descending 15 meters below sea level?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`-8 < -3`** — *Which comparison statement is TRUE?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`-7, -2, 0, 4, 9`** — *Arrange the integers -7, 4, 0, -2, and 9 from least to greatest.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`5`** — *On a number line, you start at -4 and move 9 units to the right. What integer do you land on?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`11`** — *City A recorded -6 degrees C at dawn while City B recorded +5 degrees C. How many degrees C warmer was City B than City A?*

### G7 Term 3 · Topic Module 1/1 · `MAT7-T3-NA-W1` — Term 3 Module 2: Integer Operations and GEMDAS
- **Quiz / Activity Title:** `Operations on Integers & GEMDAS Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q1_Mathematics 7_Module 4: Fundamental Operations on Integers, Module 4 pp. 4-18*)
- **Concept Check Poll:** *In the expression 20 - 12 / 3 + 2, which operation must be performed FIRST according to GEMDAS?* → Select any option (e.g., `Division (12 / 3)`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5`** — *Evaluate: -9 + 14.*
  - **Problem 2:** **Step 1 [Type Answer]:** **`14`** — *Evaluate: 6 - (-8).*
  - **Problem 3:** **Step 1 [Type Answer]:** **`35`** — *Evaluate: (-7) * (-5).*
  - **Problem 4:** **Step 1 [Type Answer]:** **`16`** — *Evaluate: |-12| + |-4|.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`114`** — *Evaluate using GEMDAS: 3 * (4 + 2)^2 - 18 / (-3).*

### G7 Term 3 · Topic Module 1/1 · `MAT7-T3-NA-W2` — Term 3 Module 3: Algebraic Expressions
- **Quiz / Activity Title:** `Evaluating Algebraic Expressions Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q2_Mathematics 7_Module 4: Algebraic Expressions, Module 4 pp. 4-16*)
- **Concept Check Poll:** *Why does '6 less than x' translate to x - 6 instead of 6 - x?* → Select any option (e.g., `'Less than' takes 6 away FROM x, placing x first`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`-11`** — *In the algebraic expression 7x - 11, which term is the constant?*
  - **Problem 2:** **Step 1 [Type Answer]:** **`17`** — *Evaluate the algebraic expression 4x + 5 when x = 3.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`2n - 6`** — *Which algebraic expression represents 'six less than twice a number n'?*
  - **Problem 4:** **Step 1 [Type Answer]:** **`17`** — *Evaluate 2a^2 - 3b when a = 4 and b = 5.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`165`** — *A taxi charges a PHP 45 flag-down fee plus PHP 15 per kilometer traveled. Using 45 + 15k, find the total fare in pesos for a k = 8 km trip.*

### G7 Term 3 · Topic Module 1/1 · `MAT7-T3-DP-W8` — Term 3 Module 4: Scientific Notation and Experimental Probability
- **Quiz / Activity Title:** `Scientific Notation & Simple Probability Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q1_Mathematics 7_Module 9 (Scientific Notation) & CO_Q4_Mathematics 8_Module 6 (Experimental Probability), Module 9 pp. 4-15; G8 Q4 Module 6 pp. 4-14*)
- **Concept Check Poll:** *Which number is properly written in standard scientific notation (a * 10^n with 1 <= a < 10)?* → Select any option (e.g., `6.2 x 10^5`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`4.5 x 10^6`** — *Write 4,500,000 in scientific notation.*
  - **Problem 2:** **Step 1 [Type Answer]:** **`32000`** — *Convert 3.2 x 10^4 into standard ordinary number form.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`8 x 10^8`** — *Multiply (2 x 10^3) by (4 x 10^5) and express the product in scientific notation.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`23/40`** — *A fair coin was tossed 40 times and landed Heads 23 times. Express the experimental probability (relative frequency) of Heads as a simplified fraction.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`50`** — *A spinner landed on blue 15 times out of 60 spins. Based on this experimental probability, how many times is it expected to land on blue in 200 spins?*

## Grade 8 Additional BOW Topic Modules (11 Topics)

### G8 Term 1 · Topic Module 1/1 · `MAT8-T1-DP-W1` — Term 1 Module 2: Measures of Central Tendency
- **Quiz / Activity Title:** `Mean, Median & Mode of Ungrouped Data Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q4_Mathematics 7_Module 4: Measures of Central Tendency, Module 4 pp. 4-18*)
- **Concept Check Poll:** *When a dataset has an extreme outlier (like one PHP 500,000 income among ten PHP 15,000 incomes), which measure best represents a typical score?* → Select any option (e.g., `Median (it resists extreme outliers)`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`12`** — *Find the mean of the quiz scores: 8, 12, 10, 14, 16.*
  - **Problem 2:** **Step 1 [Type Answer]:** **`11`** — *Find the median of the ordered dataset: 5, 9, 11, 14, 20.*
  - **Problem 3:** **Step 1 [Type Answer]:** **`16`** — *Find the median of the even-sized dataset: 6, 10, 14, 18, 22, 25.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`11`** — *Identify the mode of the data values: 7, 11, 9, 11, 13, 7, 11, 8.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`96`** — *Maria has scores of 84, 88, 90, and 92 on four tests. What score must she get on the fifth test so her mean score is 90?*

### G8 Term 1 · Topic Module 1/1 · `MAT8-T1-NA-W2` — Term 1 Module 3: Polynomial Operations
- **Quiz / Activity Title:** `Operations on Monomials & Polynomials Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q2_Mathematics 7_Module 5: Operations on Polynomials, Module 5 pp. 4-19*)
- **Concept Check Poll:** *What happens to the exponents when multiplying 3x^4 by 2x^5?* → Select any option (e.g., `Multiply coefficients (6) and add exponents (4 + 5 = 9) -> 6x^9`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`7x^2 - 4x + 4`** — *Simplify: (5x^2 + 3x - 2) + (2x^2 - 7x + 6).*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`12x^8`** — *Multiply the monomials: (4x^3)(3x^5).*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`3y^5`** — *Divide (18y^7) by (6y^2), where y != 0.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`x^2 + 3x - 10`** — *Expand the product: (x + 5)(x - 2).*
  - **Problem 5:** **Step 1 [Type Answer]:** **`4`** — *When (6x + 9) is subtracted from (10x + 4), the result is ax + b. What is the value of a?*

### G8 Term 1 · Topic Module 1/1 · `MAT8-T1-NA-W5` — Term 1 Module 4: Rational Algebraic Expressions
- **Quiz / Activity Title:** `Simplifying & Operating on Rational Expressions Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q1_Mathematics 8_Module 3 & Module 4: Rational Algebraic Expressions, Module 3-4 pp. 4-18*)
- **Concept Check Poll:** *Why is it INCORRECT to simplify (x + 4) / x to 1 + 4 = 5?* → Select any option (e.g., `x is a term being added in the numerator, not a common factor of the whole numerator`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`4`** — *What value of x is excluded from the domain of 5 / (x - 4) because it makes the denominator zero?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`x - 3`** — *Simplify (x^2 - 9) / (x + 3) for x != -3.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`7 / (2x)`** — *Add the rational expressions: (2 / x) + (3 / 2x), where x != 0.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`2/3`** — *Multiply (3a / 4) * (8 / 9a) for a != 0 and express in lowest terms.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`11`** — *Evaluate the simplified rational expression (x^2 - 16) / (x - 4) when x = 7.*

### G8 Term 1 · Topic Module 1/1 · `MAT8-T1-NA-W7` — Term 1 Module 5: Sequences and the Coordinate Plane
- **Quiz / Activity Title:** `Sequences, Distance & Midpoint Formula Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q1_Mathematics 8_Module 5 (Rectangular Coordinate System) & CO_Q1_Mathematics 10_Module 1 (Sequences), G8 Q1 Module 5 pp. 4-16; G10 Q1 Module 1 pp. 4-15*)
- **Concept Check Poll:** *If a point has a negative x-coordinate and a positive y-coordinate, where does it lie?* → Select any option (e.g., `Quadrant II (left and up)`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`29`** — *Find the next term in the arithmetic sequence: 5, 11, 17, 23, ...*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`Quadrant II`** — *In which quadrant of the Cartesian plane does the point (-4, 7) lie?*
  - **Problem 3:** **Step 1 [Type Answer]:** **`5`** — *Find the distance between the points A(1, 2) and B(4, 6).*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`(4, 6)`** — *Find the midpoint of the segment joining P(2, 8) and Q(6, 4).*
  - **Problem 5:** **Step 1 [Type Answer]:** **`96`** — *A geometric sequence starts with 3, 6, 12, 24, ... Find the 6th term of the sequence.*

### G8 Term 2 · Topic Module 1/1 · `MAT8-T2-MG-W1` — Term 2 Module 2: Volumes of Pyramids, Cones, and Spheres
- **Quiz / Activity Title:** `Volume of Pyramids, Cones & Spheres Quiz`
- **Authorship Classification:** `SINAG adaptation based on DepEd material` (*DepEd Grade 8 Three-Term BOW (MAT8-T2-MG-W1), BOW PDF p. 5*)
- **Concept Check Poll:** *What happens to the volume of a sphere if its radius is doubled?* → Select any option (e.g., `It becomes 8 times as large (since 2^3 = 8)`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`56`** — *A triangular pyramid has a base area of 24 cm^2 and a perpendicular height of 7 cm. Find its volume in cubic centimeters.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`12 * pi cm^3`** — *A cone has radius 3 cm and height 4 cm. What is its volume in terms of pi?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`36 * pi cm^3`** — *A sphere has radius 3 cm. Find its volume in terms of pi.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`36`** — *A rectangular pyramid has a volume of 120 cm^3 and a perpendicular height of 10 cm. What is the area of its base in cm^2?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`376.8`** — *Using pi = 3.14, find the volume in cubic centimeters of a cone with radius 6 cm and height 10 cm.*

### G8 Term 2 · Topic Module 1/1 · `MAT8-T2-MG-W3` — Term 2 Module 3: Pythagorean Theorem and Its Converse
- **Quiz / Activity Title:** `Pythagorean Theorem & Right Triangles Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q3_Mathematics 9_Module 8: The Pythagorean Theorem, Module 8 pp. 4-16*)
- **Concept Check Poll:** *In any right triangle, which side is ALWAYS the longest side c in a^2 + b^2 = c^2?* → Select any option (e.g., `The hypotenuse opposite the 90-degree right angle`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`10`** — *A right triangle has legs of lengths 6 cm and 8 cm. Find the length of the hypotenuse in cm.*
  - **Problem 2:** **Step 1 [Type Answer]:** **`12`** — *A right triangle has hypotenuse 13 m and one leg of length 5 m. Find the length of the other leg in meters.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`7, 24, 25`** — *Which set of side lengths forms a right triangle?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Obtuse triangle`** — *A triangle has side lengths 5 cm, 6 cm, and 9 cm. Compare c^2 with a^2 + b^2 to classify the triangle.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`15`** — *A 17-foot ladder leans against a vertical wall with its base 8 feet from the wall. How high up the wall in feet does the ladder reach?*

### G8 Term 2 · Topic Module 1/1 · `MAT8-T2-MG-W5` — Term 2 Module 4: Triangle Inequalities
- **Quiz / Activity Title:** `Triangle Inequality & Hinge Theorem Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q4_Mathematics 8_Module 1 & Module 2: Inequalities in Triangles, Module 1-2 pp. 4-18*)
- **Concept Check Poll:** *Why can segments of lengths 4 cm, 5 cm, and 10 cm NEVER form a triangle?* → Select any option (e.g., `4 + 5 = 9 is less than 10, so the two shorter sides cannot meet`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`4 cm, 5 cm, 10 cm`** — *Which set of three side lengths CANNOT form a triangle?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5 cm < x < 19 cm`** — *Two sides of a triangle measure 7 cm and 12 cm. Between what two lengths must the third side x lie?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Angle B, Angle C, Angle A`** — *In triangle ABC, AB = 9, BC = 12, and AC = 7. List the angles from SMALLEST to LARGEST.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`PR`** — *In triangle PQR, angle P = 45 degrees, angle Q = 80 degrees, and angle R = 55 degrees. Which side is the longest?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`22`** — *Two sides of a triangle have lengths 8 cm and 15 cm. What is the largest possible integer length (in cm) of the third side?*

### G8 Term 2 · Topic Module 1/1 · `MAT8-T2-NA-W6` — Term 2 Module 5: Consumer Mathematics
- **Quiz / Activity Title:** `Profit, Loss & Best-Value Pricing Quiz`
- **Authorship Classification:** `SINAG adaptation based on DepEd material` (*DepEd Grade 8 Three-Term BOW (MAT8-T2-NA-W6), BOW PDF pp. 6-7*)
- **Concept Check Poll:** *When comparing two package sizes of the same product, what gives the fairest price comparison?* → Select any option (e.g., `Dividing each package's price by its unit weight or item count`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`1020`** — *Ana earns PHP 85 per hour as a part-time tutor. How much does she earn in pesos for 12 hours of tutoring?*
  - **Problem 2:** **Step 1 [Type Answer]:** **`450`** — *A fruit vendor buys a crate of mangoes for PHP 1,400 and sells all of them for PHP 1,850. How much profit in pesos did the vendor make?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Pack Y at PHP 42 per bar`** — *Soap Pack X has 3 bars for PHP 135, while Pack Y has 5 bars for PHP 210. Which pack is the better buy and at what cost per bar?*
  - **Problem 4:** **Step 1 [Type Answer]:** **`9500`** — *A tablet can be purchased on installment with a PHP 2,000 down payment plus 6 monthly payments of PHP 1,250 each. What is the total installment price in pesos?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`1200`** — *A shopkeeper buys shirts at PHP 250 each and sells 20 shirts at PHP 310 each. What is the total net profit in pesos?*

### G8 Term 3 · Topic Module 1/1 · `MAT8-T3-NA-W4` — Term 3 Module 2: Linear Inequalities in Two Variables
- **Quiz / Activity Title:** `Linear Inequalities in Two Variables Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q2_Mathematics 8_Module 1 & Module 2: Linear Inequalities in Two Variables, Module 1-2 pp. 4-17*)
- **Concept Check Poll:** *Why does graphing 2x + y < 6 require a DASHED line rather than a solid line?* → Select any option (e.g., `Ordered pairs directly on 2x + y = 6 do not satisfy the strict '< 6' condition`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`(3, 2)`** — *Which ordered pair is a solution of 2x + y > 7?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`Dashed line`** — *When graphing y < 3x - 4, what type of boundary line is drawn?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Above the boundary line`** — *To graph y >= 2x + 1, you draw a solid boundary line and shade which half-plane?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`5x + 25y >= 500`** — *A bakery sells pandesal for PHP 5 each (x) and ensaymada for PHP 25 each (y). Which inequality models earning at least PHP 500?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5`** — *If (4, k) lies on the boundary line 3x + 2y = 22 of 3x + 2y <= 22, find the value of k.*

### G8 Term 3 · Topic Module 1/1 · `MAT8-T3-DP-W6` — Term 3 Module 3: Measures of Variability
- **Quiz / Activity Title:** `Range, Mean Deviation & Standard Deviation Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q4_Mathematics 7_Module 5: Measures of Variability, Module 5 pp. 4-18*)
- **Concept Check Poll:** *Two basketball teams both average 72 points per game, but Team X has standard deviation 2 and Team Y has standard deviation 14. Which team is more consistent?* → Select any option (e.g., `Team X (smaller standard deviation means scores stay closer to 72)`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`18`** — *Find the range of the dataset: 12, 19, 7, 25, 16.*
  - **Problem 2:** **Step 1 [Type Answer]:** **`2`** — *The values 4, 6, 8, and 10 have a mean of 7. Find their mean absolute deviation (MAD).*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Section A`** — *Section A has standard deviation 1.8 and Section B has standard deviation 5.4 on the same quiz. Which section has more consistent (less spread out) scores?*
  - **Problem 4:** **Step 1 [Type Answer]:** **`2`** — *Find the population standard deviation of the dataset 2, 2, 6, 6 (mean = 4).*
  - **Problem 5:** **Step 1 [Type Answer]:** **`93`** — *The lowest score in a class is 64 and the range of scores is 29. What is the highest score?*

### G8 Term 3 · Topic Module 1/1 · `MAT8-T3-DP-W8` — Term 3 Module 4: Counting Principle and Probability
- **Quiz / Activity Title:** `Fundamental Counting Principle & Probability Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q4_Mathematics 8_Module 6, 7 & 8: Fundamental Counting Principle and Probability, Module 6-8 pp. 4-19*)
- **Concept Check Poll:** *Why does tossing a coin 3 times produce 8 outcomes instead of 6?* → Select any option (e.g., `Each toss multiplies choices by 2: 2 * 2 * 2 = 8`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`12`** — *A canteen offers 4 main dishes and 3 drinks. How many different 1-dish and 1-drink meal combinations can be formed?*
  - **Problem 2:** **Step 1 [Type Answer]:** **`12`** — *How many total outcomes are in the sample space when a fair coin is tossed once and a 6-sided die is rolled once?*
  - **Problem 3:** **Step 1 [Type Answer]:** **`1/2`** — *A card is drawn at random from cards numbered 1 through 10. What is the probability of drawing an even number, in simplest fraction form?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`1/8`** — *When a fair coin is tossed 3 times, what is the probability of getting all 3 Heads (HHH)?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`125`** — *A 3-digit locker code uses the digits 1, 2, 3, 4, 5 with repetition allowed. How many different 3-digit codes are possible?*

## Grade 9 Additional BOW Topic Modules (10 Topics)

### G9 Term 1 · Topic Module 1/1 · `MAT9-T1-MG-W1` — Term 1 Module 2: Geometric Constructions
- **Quiz / Activity Title:** `Lines, Segments & Geometric Constructions Quiz`
- **Authorship Classification:** `SINAG adaptation based on DepEd material` (*DepEd Grade 9 Three-Term BOW (MAT9-T1-MG-W1), BOW PDF pp. 2-3*)
- **Concept Check Poll:** *Why must the compass opening exceed half the segment length when constructing a perpendicular bisector?* → Select any option (e.g., `So the two arcs drawn from each endpoint intersect above and below the segment`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Ray`** — *Which geometric figure has one fixed endpoint and extends infinitely in one direction?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`AB and CD are congruent (equal in length)`** — *In geometric diagrams, what do identical tick marks on segments AB and CD indicate?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Greater than half the length of segment XY`** — *In a compass-and-straightedge perpendicular bisector construction of segment XY, what must be true about the compass width?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Corresponding angles`** — *To construct a line parallel to line l through an external point P, which angle relationship is commonly copied at point P?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`17`** — *Line m is the perpendicular bisector of segment PQ, intersecting PQ at midpoint M. If PQ = 34 cm, find PM in cm.*

### G9 Term 1 · Topic Module 1/1 · `MAT9-T1-NA-W5` — Term 1 Module 3: Relations and Functions
- **Quiz / Activity Title:** `Relations, Functions & Domain and Range Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q2_Mathematics 8_Module 3 & Module 4: Relations and Functions, Module 3-4 pp. 4-17*)
- **Concept Check Poll:** *Why is the relation {(1, 4), (1, 9), (2, 5)} NOT a function?* → Select any option (e.g., `The single input x = 1 is paired with two different outputs (4 and 9)`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`{(1, 5), (2, 8), (3, 5)}`** — *Which set of ordered pairs represents a function?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`{2, 4, 6, 8}`** — *Find the domain of the relation {(2, 7), (4, 9), (6, 11), (8, 9)}.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`{-3, 0, 5}`** — *What is the range of the relation {(1, -3), (2, 0), (3, -3), (4, 5)}?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`The graph represents a function`** — *If every vertical line intersects a graph at most once, what does the vertical line test show?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`165`** — *A bike rental charges PHP 40 plus PHP 25 per hour, modeled by f(h) = 40 + 25h. Evaluate f(5).*

### G9 Term 1 · Topic Module 1/1 · `MAT9-T1-NA-W7` — Term 1 Module 4: Linear and Piecewise Functions
- **Quiz / Activity Title:** `Linear & Piecewise Functions Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q2_Mathematics 8_Module 5 & Module 6: Linear Functions, Module 5-6 pp. 4-18*)
- **Concept Check Poll:** *In the function C(n) = 150n + 300 (cost for n shirts), what does 150 represent?* → Select any option (e.g., `The slope / additional cost per shirt`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`11`** — *Given the linear function f(x) = 3x - 7, evaluate f(6).*
  - **Problem 2:** **Step 1 [Type Answer]:** **`5`** — *Find the zero (x-intercept) of the linear function f(x) = 2x - 10.*
  - **Problem 3:** **Step 1 [Type Answer]:** **`500`** — *A water tank drains according to V(t) = 500 - 15t liters after t minutes. What is the initial volume in liters at t = 0?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Slope = -4, y-intercept = 9`** — *What are the slope and y-intercept of g(x) = -4x + 9?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`130`** — *A piecewise parking fee charges f(x) = 50 for x <= 2 hours, and f(x) = 50 + 20(x - 2) for x > 2 hours. Find f(6).*

### G9 Term 2 · Topic Module 1/1 · `MAT9-T2-MG-W3` — Term 2 Module 2: Properties of Kites
- **Quiz / Activity Title:** `Properties & Area of a Kite Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q3_Mathematics 9_Module 5: Trapezoids and Kites, Module 5 pp. 10-18*)
- **Concept Check Poll:** *Which diagonal property distinguishes a kite from an ordinary quadrilateral?* → Select any option (e.g., `The diagonals always intersect at a 90-degree angle`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`90 degrees (perpendicular)`** — *At what angle do the two diagonals of any kite intersect?*
  - **Problem 2:** **Step 1 [Type Answer]:** **`70`** — *Find the area in cm^2 of a kite whose diagonals measure d1 = 10 cm and d2 = 14 cm.*
  - **Problem 3:** **Step 1 [Type Answer]:** **`13`** — *A kite has a perimeter of 42 cm and two short congruent sides of length 8 cm each. Find the length of each long side in cm.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Diagonal KT bisects diagonal IE`** — *In kite KITE where KI = KE and TI = TE, which statement is ALWAYS true?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`16`** — *The area of a kite is 96 cm^2 and one diagonal is 12 cm long. Find the length of the other diagonal in cm.*

### G9 Term 2 · Topic Module 1/1 · `MAT9-T2-MG-W5` — Term 2 Module 3: Triangle Congruence
- **Quiz / Activity Title:** `Triangle Congruence Postulates & CPCTC Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q3_Mathematics 8_Module 2 to Module 6: Triangle Congruence, Module 2-6 pp. 4-19*)
- **Concept Check Poll:** *Why does knowing three angles (AAA) NOT prove two triangles are congruent?* → Select any option (e.g., `Triangles with equal angles can still be scaled up or down in different sizes`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`SSS`** — *Which congruence postulate proves two triangles are congruent when all three pairs of corresponding sides are congruent?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`HL (Hypotenuse-Leg)`** — *Two right triangles have congruent hypotenuses and one pair of congruent legs. Which theorem proves them congruent?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`DF`** — *Given triangle ABC is congruent to triangle DEF, which side corresponds to AC?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`AAA`** — *Which combination does NOT guarantee triangle congruence in general?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5`** — *Triangle PQR is congruent to triangle XYZ. If PQ = 3x + 5 and XY = 20, find x.*

### G9 Term 3 · Topic Module 1/1 · `MAT9-T3-MG-W1` — Term 3 Module 2: Triangle Similarity
- **Quiz / Activity Title:** `Triangle Similarity Theorems & Scale Factor Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q3_Mathematics 9_Module 6 & Module 7: Similarity of Triangles, Module 6-7 pp. 4-18*)
- **Concept Check Poll:** *How many pairs of congruent angles are sufficient to conclude two triangles are similar by AA?* → Select any option (e.g., `2 pairs (because the third angle pair must then automatically match to reach 180 degrees)`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`AA Similarity Theorem`** — *If two angles of triangle ABC are congruent to two angles of triangle DEF, which theorem establishes similarity?*
  - **Problem 2:** **Step 1 [Type Answer]:** **`3`** — *Triangle ABC is similar to triangle DEF. If AB = 6 cm corresponds to DE = 18 cm, what is the scale factor from ABC to DEF?*
  - **Problem 3:** **Step 1 [Type Answer]:** **`21`** — *Triangle ABC is similar to triangle DEF with AB = 4, BC = 7, and DE = 12. Find EF.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SSS Similarity (all side pairs have equal ratio 1:3)`** — *Triangle 1 has sides 3, 4, 5 and Triangle 2 has sides 9, 12, 15. Why are they similar?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`9`** — *A 1.5-meter pole casts a 2-meter shadow at the same time a nearby tree casts a 12-meter shadow. How tall is the tree in meters?*

### G9 Term 3 · Topic Module 1/1 · `MAT9-T3-NA-W3` — Term 3 Module 3: Direct, Inverse, Joint, and Combined Variation
- **Quiz / Activity Title:** `Direct, Inverse & Joint Variation Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q2_Mathematics 9_Module 1 to Module 4: Variation, Module 1-4 pp. 4-18*)
- **Concept Check Poll:** *In inverse variation (xy = k with k > 0), what happens to y if x is tripled?* → Select any option (e.g., `y becomes one-third as large so the product xy stays constant`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`y = 5x`** — *Which equation represents direct variation where y varies directly as x?*
  - **Problem 2:** **Step 1 [Type Answer]:** **`4`** — *If y varies directly as x and y = 24 when x = 6, find the constant of variation k.*
  - **Problem 3:** **Step 1 [Type Answer]:** **`45`** — *Suppose y varies directly as x. If y = 15 when x = 3, find y when x = 9.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`36`** — *If w varies inversely as t, and w = 12 when t = 3, find the constant of variation k.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`36`** — *If y varies jointly as x and z, and y = 30 when x = 2 and z = 5, find y when x = 4 and z = 3.*

### G9 Term 3 · Topic Module 1/1 · `MAT9-T3-MG-W4` — Term 3 Module 4: Triangle Theorems
- **Quiz / Activity Title:** `Isosceles, Midline & Bisector Triangle Theorems Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q3_Mathematics 8_Module 7 & CO_Q3_Mathematics 9_Module 4: Triangle Theorems, Module 4 & 7 pp. 4-16*)
- **Concept Check Poll:** *In an isosceles triangle, which pair of angles MUST always be equal?* → Select any option (e.g., `The two base angles opposite the two congruent legs`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`13`** — *In triangle ABC, segment MN joins the midpoints of AB and BC. If AC = 26 cm, find the length of midsegment MN in cm.*
  - **Problem 2:** **Step 1 [Type Answer]:** **`70`** — *In isosceles triangle PQR with PQ = PR, vertex angle P measures 40 degrees. Find the measure of base angle Q in degrees.*
  - **Problem 3:** **Step 1 [Type Answer]:** **`19`** — *Point D lies on the perpendicular bisector of segment AB. If DA = 19 cm, what is the length DB in cm?*
  - **Problem 4:** **Step 1 [Type Answer]:** **`23`** — *A midsegment of a triangle has length 11.5 cm. What is the length of the third side parallel to it in cm?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`11`** — *In isosceles triangle ABC (AB = AC), angle B = 5x + 10 degrees and angle C = 65 degrees. Find x.*

### G9 Term 3 · Topic Module 1/1 · `MAT9-T3-DP-W8` — Term 3 Module 5: Statistical Data Analysis
- **Quiz / Activity Title:** `Interpreting Graphs & Misleading Data Quiz`
- **Authorship Classification:** `SINAG adaptation based on DepEd material` (*DepEd Grade 9 Three-Term BOW (MAT9-T3-DP-W8), BOW PDF p. 9*)
- **Concept Check Poll:** *What is the first quick check to verify whether a bar chart's bar heights show true relative size?* → Select any option (e.g., `Check whether the vertical frequency axis starts cleanly at 0 with uniform scale steps`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`A truncated y-axis exaggerates small visual differences`** — *A bar chart comparing 51 and 53 starts its vertical axis at 50 instead of 0, making the bar for 53 look three times taller. Why is this graph misleading?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`25 visitors`** — *A bar graph shows daily library visitors: Monday = 40, Tuesday = 55, Wednesday = 65, Thursday = 45. What was the increase from Monday to Wednesday?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Pie chart percentages must sum to 100%, not 110%`** — *A pie chart shows brand shares of 45%, 35%, and 30%. Why is this statistical graphic flawed?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`4 times as large`** — *Doubling both the width and height of a bar in a pictogram to represent double the value makes its 2D area look how many times as large?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`25`** — *A school chart records Year 1 = 120 notebooks and Year 2 = 150 notebooks, though a truncated axis makes Year 2 look double. What is the ACTUAL percentage increase from 120 to 150 (enter the number only)?*

### G9 Term 3 · Topic Module 1/1 · `MAT9-T3-DP-W9` — Term 3 Module 6: Compound Probability
- **Quiz / Activity Title:** `Simple & Compound Events Probability Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q3_Mathematics 10_Module 6: Union and Intersection of Events, Module 6 pp. 4-16*)
- **Concept Check Poll:** *In two rolls of a fair 6-sided die, why are (2, 5) and (5, 2) counted as two distinct outcomes?* → Select any option (e.g., `Order matters in the ordered pair (Die 1, Die 2), giving 36 equally likely outcomes`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Rolling a 4 on a die AND getting Heads on a coin`** — *Which of the following describes a compound event?*
  - **Problem 2:** **Step 1 [Type Answer]:** **`36`** — *Two fair 6-sided dice are rolled simultaneously. How many total ordered pairs are in the sample space?*
  - **Problem 3:** **Step 1 [Type Answer]:** **`6`** — *When rolling two fair 6-sided dice, how many ordered pairs have a sum of 7?*
  - **Problem 4:** **Step 1 [Type Answer]:** **`1/6`** — *What is the probability of rolling a sum of 7 with two fair 6-sided dice, in simplest fraction form?*
  - **Problem 5:** **Step 1 [Multiple Choice]:** Select **`3/4`** — *A fair coin is flipped twice. What is the probability of getting AT LEAST one Head?*

## Grade 10 Additional BOW Topic Modules (12 Topics)

### G10 Term 1 · Topic Module 1/1 · `MAT10-T1-MG-W1` — Term 1 Module 2: Oblique Triangles (Law of Sines and Law of Cosines)
- **Quiz / Activity Title:** `Law of Sines & Law of Cosines Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q4_Mathematics 9_Module 7, 8 & 9: Law of Sines and Law of Cosines, Module 7-9 pp. 4-18*)
- **Concept Check Poll:** *Why does the Law of Cosines work smoothly for SAS triangles when the Law of Sines cannot start right away?* → Select any option (e.g., `In SAS you know two sides and the included angle, but zero opposite angle-side pairs needed by Law of Sines`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Law of Sines`** — *When given two angles and one side (AAS or ASA) of an oblique triangle, which law should you apply first?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`Law of Cosines`** — *When given all three side lengths (SSS) of an oblique triangle with no angles yet, which law finds an angle?*
  - **Problem 3:** **Step 1 [Type Answer]:** **`16`** — *In triangle ABC, angle A = 30 degrees (sin 30 = 0.5), side a = 10, and sin B = 0.8. Use a / sin A = b / sin B to find side b.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`7`** — *In triangle ABC, side b = 5, side c = 8, and angle A = 60 degrees (cos 60 = 0.5). Find side a using the Law of Cosines.*
  - **Problem 5:** **Step 1 [Multiple Choice]:** Select **`SSA (two sides and a non-included angle)`** — *In which given case can the Law of Sines produce zero, one, or two triangles (the ambiguous case)?*

### G10 Term 1 · Topic Module 1/1 · `MAT10-T1-MG-W3` — Term 1 Module 3: Geometric Transformations
- **Quiz / Activity Title:** `Translation, Reflection & Rotation Quiz`
- **Authorship Classification:** `SINAG adaptation based on DepEd material` (*DepEd Grade 10 Three-Term BOW (MAT10-T1-MG-W3), BOW PDF p. 3*)
- **Concept Check Poll:** *When a point is reflected across the x-axis, which coordinate changes sign?* → Select any option (e.g., `Only the y-coordinate changes sign: (x, y) -> (x, -y)`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`(7, 3)`** — *Point P(3, -2) is translated 4 units right and 5 units up. What are the coordinates of the image P'?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`(5, 4)`** — *Point Q(5, -4) is reflected across the x-axis. What are the coordinates of Q'?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`(6, 2)`** — *Point R(-6, 2) is reflected across the y-axis. What are the coordinates of R'?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`(-5, 3)`** — *Point A(3, 5) is rotated 90 degrees counterclockwise about the origin using (x, y) -> (-y, x). What is A'?*
  - **Problem 5:** **Step 1 [Multiple Choice]:** Select **`180-degree rotation about the origin`** — *A transformation maps M(2, -7) to M'(-2, 7). Which single rotation about the origin produces this mapping?*

### G10 Term 1 · Topic Module 1/1 · `MAT10-T1-NA-W5` — Term 1 Module 4: Quadratic Inequalities
- **Quiz / Activity Title:** `Solving Quadratic Inequalities Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q1_Mathematics 9_Module 6 & Module 7: Quadratic Inequalities, Module 6-7 pp. 4-18*)
- **Concept Check Poll:** *After finding the roots 2 and 3 of x^2 - 5x + 6 = 0, why do we test a value inside each interval?* → Select any option (e.g., `To verify whether the middle interval or the two outer intervals satisfy the inequality sign`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`2 and 3`** — *What are the boundary roots of the quadratic inequality x^2 - 5x + 6 <= 0?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`Positive (+6 > 0)`** — *Test x = 0 in (x - 2)(x - 3) > 0. What is the value and sign of the product at x = 0?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`-3 < x < 3`** — *Solve x^2 - 9 < 0.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`x <= 1 or x >= 5`** — *Solve (x - 1)(x - 5) >= 0.*
  - **Problem 5:** **Step 1 [Multiple Choice]:** Select **`(1, 2)`** — *Which point satisfies the two-variable quadratic inequality y > x^2 - 4?*

### G10 Term 1 · Topic Module 1/1 · `MAT10-T1-NA-W6` — Term 1 Module 5: Absolute Value Equations and Inequalities
- **Quiz / Activity Title:** `Absolute Value Equations & Inequalities Quiz`
- **Authorship Classification:** `SINAG adaptation based on DepEd material` (*DepEd Grade 10 Three-Term BOW (MAT10-T1-NA-W6), BOW PDF p. 3*)
- **Concept Check Poll:** *Why does |2x + 1| = -4 have NO real solution?* → Select any option (e.g., `An absolute value represents distance and can never equal a negative number`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`2`** — *How many real solutions does |x - 3| = 5 have?*
  - **Problem 2:** **Step 1 [Type Answer]:** **`11`** — *Find the larger solution of |x - 4| = 7.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`-3 < x < 7`** — *Which compound inequality represents |x - 2| < 5?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`x <= -6 or x >= 6`** — *Solve |x| >= 6.*
  - **Problem 5:** **Step 1 [Multiple Choice]:** Select **`No real solution`** — *What is the solution set of |2x + 1| = -4?*

### G10 Term 1 · Topic Module 1/1 · `MAT10-T1-DP-W9` — Term 1 Module 6: Statistical Plots (Cumulative Histograms and Ogives)
- **Quiz / Activity Title:** `Cumulative Frequency & Ogive Plots Quiz`
- **Authorship Classification:** `SINAG adaptation based on DepEd material` (*DepEd Grade 10 Three-Term BOW (MAT10-T1-DP-W9), BOW PDF p. 4*)
- **Concept Check Poll:** *Why can an ogive (less-than cumulative frequency graph) NEVER slope downward as you read left to right?* → Select any option (e.g., `Each higher boundary includes all earlier counts plus any new non-negative frequencies`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`16`** — *In a five-number summary, Min = 14, Q1 = 22, Median = 30, Q3 = 38, and Max = 50. Find the interquartile range IQR = Q3 - Q1.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`50%`** — *In a box-and-whisker plot, what percentage of the observations fall inside the central box between Q1 and Q3?*
  - **Problem 3:** **Step 1 [Type Answer]:** **`20`** — *Class intervals have frequencies: 0-9 (4), 10-19 (7), 20-29 (9), 30-39 (5). What is the cumulative frequency through 20-29?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Never decreases (stays flat or rises to total sample size N)`** — *What does an ogive (less-than cumulative frequency polygon) always do from left to right?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`18`** — *An ogive of 40 student quiz scores passes through (70, 14) and (80, 32). How many students scored strictly above 70 and at most 80?*

### G10 Term 2 · Topic Module 1/1 · `MAT10-T2-NA-W1` — Term 2 Module 2: Equations Reducible to Quadratics
- **Quiz / Activity Title:** `Equations Reducible to Quadratic Form Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q1_Mathematics 9_Module 4: Equations Transformable to Quadratic Equations, Module 4 pp. 4-16*)
- **Concept Check Poll:** *After solving u^2 - 5u + 4 = 0 for u in x^4 - 5x^2 + 4 = 0, why must you NOT stop at u = 1 and u = 4?* → Select any option (e.g., `Because u = x^2, so you must still solve x^2 = 1 and x^2 = 4 to recover x`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`u = x^2`** — *To transform x^4 - 5x^2 + 4 = 0 into quadratic form u^2 - 5u + 4 = 0, what substitution should you let u equal?*
  - **Problem 2:** **Step 1 [Type Answer]:** **`4`** — *After substituting u = x^2 into x^4 - 5x^2 + 4 = 0, we get u^2 - 5u + 4 = 0. What is the larger solution for u?*
  - **Problem 3:** **Step 1 [Type Answer]:** **`3`** — *Given u = x^2 and substituted roots u = 4 and u = 9, find the largest real root x.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`2`** — *Solve (x + 1)^2 - 5(x + 1) + 6 = 0 by letting u = x + 1, and enter the larger value of x.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`9`** — *Solve x - sqrt(x) - 6 = 0 using u = sqrt(x) >= 0. Enter the valid real root x.*

### G10 Term 2 · Topic Module 1/1 · `MAT10-T2-NA-W5` — Term 2 Module 3: Determining Quadratic Functions
- **Quiz / Activity Title:** `Finding Quadratic Equations from Zeros & Graphs Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q1_Mathematics 9_Module 8, 9 & 10: Equations of Quadratic Functions, Module 8-10 pp. 4-18*)
- **Concept Check Poll:** *When a parabola's graph clearly shows its vertex (h, k) and one other point (x, y), which form finds its equation fastest?* → Select any option (e.g., `Vertex form f(x) = a(x - h)^2 + k`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`f(x) = x^2 - 7x + 10`** — *A quadratic function has zeros r1 = 2 and r2 = 5 with leading coefficient a = 1. Write the function in standard form.*
  - **Problem 2:** **Step 1 [Type Answer]:** **`3`** — *A quadratic function of the form f(x) = a*x^2 passes through (2, 12). Find the value of a.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`f(x) = 2(x - 1)^2 - 4`** — *A parabola has vertex (1, -4) and opens upward with a = 2. Which equation represents it?*
  - **Problem 4:** **Step 1 [Type Answer]:** **`2`** — *A parabola with equation f(x) = a(x - 2)^2 + 1 passes through (4, 9). Find a.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`36`** — *A rectangular garden has perimeter 24 m so its area is A(w) = -w^2 + 12w. What is the maximum possible area in square meters?*

### G10 Term 2 · Topic Module 1/1 · `MAT10-T2-MG-W8` — Term 2 Module 4: Coordinate Geometry of Circles
- **Quiz / Activity Title:** `Center-Radius & General Form of a Circle Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q2_Mathematics 10_Module 8 & Module 9: Equation of a Circle, Module 8-9 pp. 4-18*)
- **Concept Check Poll:** *In (x - h)^2 + (y - k)^2 = r^2, what are the center and radius of (x + 5)^2 + (y - 1)^2 = 36?* → Select any option (e.g., `Center (-5, 1) and radius 6`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Center (3, -2), radius 5`** — *Find the center and radius of the circle (x - 3)^2 + (y + 2)^2 = 25.*
  - **Problem 2:** **Step 1 [Type Answer]:** **`7`** — *A circle has equation (x + 1)^2 + (y - 4)^2 = 49. Find its radius.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`x^2 + y^2 - 4x - 2y - 4 = 0`** — *Expand (x - 2)^2 + (y - 1)^2 = 9 into general form.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`4`** — *Complete the square on x^2 + y^2 - 6x + 4y - 3 = 0 to find the circle's radius.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5`** — *A circle has diameter endpoints at A(1, 2) and B(7, 10). Find the radius of the circle.*

### G10 Term 3 · Topic Module 1/1 · `MAT10-T3-NA-W1` — Term 3 Module 2: Financial Mathematics (Simple and Compound Interest)
- **Quiz / Activity Title:** `Simple Interest, Compound Interest & Depreciation Quiz`
- **Authorship Classification:** `SINAG adaptation based on DepEd material` (*DepEd Grade 10 Three-Term BOW (MAT10-T3-NA-W1), BOW PDF p. 8*)
- **Concept Check Poll:** *Why does compound interest earn more than simple interest at the same rate after Year 1?* → Select any option (e.g., `Interest earned in earlier periods earns additional interest in later periods`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`11800`** — *Principal P = PHP 10,000 is invested at 6% simple annual interest. Find the total maturity amount in pesos after 3 years using A = P(1 + rt).*
  - **Problem 2:** **Step 1 [Type Answer]:** **`12100`** — *PHP 10,000 is invested at 10% annual interest compounded yearly for 2 years. Find the final amount in pesos using A = P(1 + r)^t.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compounded monthly`** — *For the same principal and nominal annual rate of 8%, which schedule yields the highest final balance after 1 year?*
  - **Problem 4:** **Step 1 [Type Answer]:** **`25600`** — *A laptop bought for PHP 40,000 depreciates by 20% each year using V = P(1 - r)^t. Find its value in pesos after 2 years.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`820`** — *At 5% compounded annually, PHP 8,000 grows for 2 years to A = 8,000(1.05)^2. How much compound interest (A - P) in pesos was earned?*

### G10 Term 3 · Topic Module 1/1 · `MAT10-T3-MG-W4` — Term 3 Module 3: Circle Theorems (Central and Inscribed Angles)
- **Quiz / Activity Title:** `Central Angles, Inscribed Angles & Arcs Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q2_Mathematics 10_Module 3 & Module 4: Chords, Arcs, Central and Inscribed Angles, Module 3-4 pp. 4-18*)
- **Concept Check Poll:** *If a central angle and an inscribed angle intercept the exact same arc on a circle, how do they compare?* → Select any option (e.g., `The inscribed angle is half as large as the central angle`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`76`** — *In a circle, central angle AOB intercepts minor arc AB measuring 76 degrees. Find the measure of central angle AOB in degrees.*
  - **Problem 2:** **Step 1 [Type Answer]:** **`42`** — *An inscribed angle intercepts an arc measuring 84 degrees. Find the measure of the inscribed angle in degrees.*
  - **Problem 3:** **Step 1 [Type Answer]:** **`90`** — *Triangle PQR is inscribed in a circle such that side PR is a diameter. Find the measure of angle Q in degrees.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`70`** — *An inscribed angle measures 35 degrees. Find the degree measure of its intercepted arc.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`12`** — *Two inscribed angles ABC and ADC intercept the same arc AC. If angle ABC = 4x + 8 degrees and angle ADC = 56 degrees, find x.*

### G10 Term 3 · Topic Module 1/1 · `MAT10-T3-MG-W6` — Term 3 Module 4: Chords, Secants, and Tangents
- **Quiz / Activity Title:** `Chords, Secants & Tangent Segments Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q2_Mathematics 10_Module 5 & Module 6: Secants, Tangents, and Segments of a Circle, Module 5-6 pp. 4-18*)
- **Concept Check Poll:** *In the Two-Secants Power Theorem from an external point P, which two lengths do you multiply on each secant?* → Select any option (e.g., `The external segment times the ENTIRE secant length (outer + chord)`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`6`** — *Two chords AB and CD intersect inside a circle at point E. If AE = 4, EB = 9, and CE = 6, find ED.*
  - **Problem 2:** **Step 1 [Type Answer]:** **`15`** — *From external point P, tangent segments PA and PB touch a circle at A and B. If PA = 15 cm, find PB in cm.*
  - **Problem 3:** **Step 1 [Type Answer]:** **`12`** — *From external point P, two secants pass through a circle: the first has external part 4 and total secant length 9; the second has external part 3. Find the TOTAL length of the second secant.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`40`** — *Two secants meet outside a circle, intercepting a far arc of 130 degrees and a near arc of 50 degrees. Find the exterior angle formed by the secants in degrees.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`8`** — *Tangent PT and secant PBA share external point P. If external segment PB = 4 cm and total secant length PA = 16 cm, find tangent length PT in cm.*

### G10 Term 3 · Topic Module 1/1 · `MAT10-T3-MG-W8` — Term 3 Module 5: Areas of Sectors and Segments of a Circle
- **Quiz / Activity Title:** `Area of Circle Sectors & Segments Quiz`
- **Authorship Classification:** `Official DepEd Self-Learning Module` (*CO_Q2_Mathematics 10_Module 5: Area of a Sector and Segment of a Circle, Module 5 pp. 4-15*)
- **Concept Check Poll:** *What is the key geometric difference between a circular SECTOR and a circular SEGMENT?* → Select any option (e.g., `A sector reaches to the circle center between two radii, while a segment is cut off by a chord and an arc`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Sector of a circle`** — *Which region of a circle is bounded by an arc and the two radii connecting the arc's endpoints to the center?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`6 * pi cm^2`** — *A circle has radius 6 cm and a central angle of 60 degrees. Find the area of the sector in terms of pi.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`16 * pi cm^2`** — *Find the area of a quarter-circle sector (90-degree central angle) of radius 8 cm in terms of pi.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`10.26`** — *A sector of a circle has area 28.26 cm^2, and the central triangle inside the sector has area 18 cm^2. Find the area of the circular segment in cm^2.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`78.5`** — *Using pi = 3.14, find the area in cm^2 of a 90-degree sector with radius 10 cm.*
