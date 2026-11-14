# SINAG Complete Testing Guide (From Zero) & Full 70-Module Answer Key

> [!IMPORTANT]
> **Full Detailed Reference Also Saved to Your Workspace:**
> In addition to this interactive guide, the complete 130 KB line-by-line document containing every single question of all 70 modules has been saved at [SINAG_Zero_to_Complete_Testing_Guide_and_Answer_Key.md](file:///D:/Sinag/SINAG_Zero_to_Complete_Testing_Guide_and_Answer_Key.md).

---

## Part 1: Starting From Zero (Full Onboarding Journey: Request → Admin → 1 Teacher & 1 Student)

### Yes — The Modules Automatically Work for Brand-New Schools & Classes!
Because all 14 DepEd curriculum skills (`MAT7`–`MAT10`) are stored globally in your Supabase Cloud database:
1. **The moment your new Teacher creates a Class**, SINAG automatically provisions the core **Slot 1/5 DepEd modules** for that grade (`5` modules in Grade 7, `3` modules in Grades 8, 9, and 10), complete with Lesson Guides, Concept Check Polls, and 5-Problem Quizzes (including the Visual Math Widgets).
2. **To load all 5/5 modules (`Slots 1–5`) in that brand-new class**, your new Teacher simply opens the class → goes to the **Curriculum** tab → and taps the **"Load 5/5 DepEd Curriculum Modules"** card once. That immediately populates all `25` modules (Grade 7) or `15` modules (Grades 8, 9, 10).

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

## Part 3: Master Answer Key Table (All 70 Modules at a Glance)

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

## Part 5: Detailed Question-by-Question Answer Key (All 70 Modules)

## Grade 7 Answer Key (`DEMO-G7`)

### G7 Term 1 · Slot 1/5 · `MAT7-T1-MG-W2` — Term 1 Module 1: Angles & Parallel Lines Cut by a Transversal
- **Quiz / Activity Title:** `DepEd SLM Assessment Quiz: Angles & Parallel Lines`
- **Concept Check Poll:** *When two parallel lines are cut by a transversal, which angle pair adds up to 180 degrees (supplementary) instead of always being equal?* → Select any option (e.g., `Same-side interior angles`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Transversal`** — *Choose the correct geometric term.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`Supplementary`** — *Select the relationship between same-side interior angles.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Complementary angles`** — *Add the two angle measures (35 + 55) and classify the pair.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`105°`** — *Use the Alternate Exterior Angles Theorem to find m(angle 4).*
  - **Problem 5:** **Step 1 [Type Answer]:** **`72`** — *Step 1: Since angle a and angle b form a linear pair (sum = 180 degrees), find the measure of angle b in degrees (enter number only).* | **Step 2 [Type Answer]:** **`108`** — *Step 2: Since angle e and angle a (108 degrees) are corresponding angles on parallel lines, find the measure of angle e in degrees (enter number only).*

### G7 Term 1 · Slot 2/5 · `MAT7-T1-MG-W2` — Term 1 Module 2: Complementary, Supplementary & Linear Pair Angles
- **Quiz / Activity Title:** `Assessment Quiz (2/5): Term 1 Module 2: Complementary, Supplementary & Linear Pair Angles`
- **Concept Check Poll:** *In Complementary, Supplementary & Linear Pair Angles, which statement best describes the core mathematical rule?* → Select any option (e.g., `Compute unknown angle measures using complementary (90°), supplementary (180°), and linear pair relationships.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`115`** — *Question 1 (Complementary, Supplementary & Linear Pair Angles — Module 2 pp. 4-9): Compute 180 - 65.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`115`** — *Question 2 (Complementary, Supplementary & Linear Pair Angles): Which value matches 180 - 65?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compute unknown angle measures using complementary (90°), supplementary (180°), and linear pair relationships.`** — *Question 3 (Complementary, Supplementary & Linear Pair Angles): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Complementary, Supplementary & Linear Pair Angles): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`115`** — *Question 5 (Complementary, Supplementary & Linear Pair Angles Verification Check): Re-enter the exact verified value for 180 - 65.*

### G7 Term 1 · Slot 3/5 · `MAT7-T1-MG-W2` — Term 1 Module 3: Vertical Angles & Intersecting Lines
- **Quiz / Activity Title:** `Assessment Quiz (3/5): Term 1 Module 3: Vertical Angles & Intersecting Lines`
- **Concept Check Poll:** *In Vertical Angles & Intersecting Lines, which statement best describes the core mathematical rule?* → Select any option (e.g., `Apply the Vertical Angles Theorem and algebraic expressions to find angle measures at intersecting lines.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`25`** — *Question 1 (Vertical Angles & Intersecting Lines — Module 2 pp. 10-14): Compute 3x = 75 -> x.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`25`** — *Question 2 (Vertical Angles & Intersecting Lines): Which value matches 3x = 75 -> x?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Apply the Vertical Angles Theorem and algebraic expressions to find angle measures at intersecting lines.`** — *Question 3 (Vertical Angles & Intersecting Lines): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Vertical Angles & Intersecting Lines): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`25`** — *Question 5 (Vertical Angles & Intersecting Lines Verification Check): Re-enter the exact verified value for 3x = 75 -> x.*

### G7 Term 1 · Slot 4/5 · `MAT7-T1-MG-W2` — Term 1 Module 4: Corresponding & Alternate Interior Angles on Parallel Lines
- **Quiz / Activity Title:** `Assessment Quiz (4/5): Term 1 Module 4: Corresponding & Alternate Interior Angles on Parallel Li`
- **Concept Check Poll:** *In Corresponding & Alternate Interior Angles on Parallel Lines, which statement best describes the core mathematical rule?* → Select any option (e.g., `Identify and equate corresponding and alternate interior angles formed by a transversal cutting parallel lines.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`112`** — *Question 1 (Corresponding & Alternate Interior Angles on Parallel Lines — Module 3 pp. 5-11): Compute Alternate interior angle to 112°.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`112`** — *Question 2 (Corresponding & Alternate Interior Angles on Parallel Lines): Which value matches Alternate interior angle to 112°?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Identify and equate corresponding and alternate interior angles formed by a transversal cutting parallel lines.`** — *Question 3 (Corresponding & Alternate Interior Angles on Parallel Lines): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Corresponding & Alternate Interior Angles on Parallel Lines): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`112`** — *Question 5 (Corresponding & Alternate Interior Angles on Parallel Lines Verification Check): Re-enter the exact verified value for Alternate interior angle to 112°.*

### G7 Term 1 · Slot 5/5 · `MAT7-T1-MG-W2` — Term 1 Module 5: Same-Side Interior Angles & Multi-Step Transversal Proofs
- **Quiz / Activity Title:** `Assessment Quiz (5/5): Term 1 Module 5: Same-Side Interior Angles & Multi-Step Transversal Proof`
- **Concept Check Poll:** *In Same-Side Interior Angles & Multi-Step Transversal Proofs, which statement best describes the core mathematical rule?* → Select any option (e.g., `Solve algebraic problems using supplementary same-side interior and exterior angles.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`52`** — *Question 1 (Same-Side Interior Angles & Multi-Step Transversal Proofs — Module 3 pp. 12-18): Compute 180 - 128.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`52`** — *Question 2 (Same-Side Interior Angles & Multi-Step Transversal Proofs): Which value matches 180 - 128?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Solve algebraic problems using supplementary same-side interior and exterior angles.`** — *Question 3 (Same-Side Interior Angles & Multi-Step Transversal Proofs): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Same-Side Interior Angles & Multi-Step Transversal Proofs): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`52`** — *Question 5 (Same-Side Interior Angles & Multi-Step Transversal Proofs Verification Check): Re-enter the exact verified value for 180 - 128.*

### G7 Term 1 · Slot 1/5 · `MAT7-T1-NA-W7` — Term 1 Module 2: Operations on Fractions & Rational Numbers
- **Quiz / Activity Title:** `DepEd SLM Assessment Quiz: Operations on Fractions`
- **Concept Check Poll:** *When dividing 7/4 by 7/8, what is the correct first step?* → Select any option (e.g., `Keep 7/4, change division to multiplication, and flip 7/8 to 8/7`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`7/12`** — *Find the LCD of 3 and 4, rewrite both fractions, and add.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`7/6`** — *Subtract 1/2 from 5/3 using their LCD.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`4/21`** — *Multiply numerator by numerator and denominator by denominator.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`2`** — *Multiply 7/4 by the reciprocal of 7/8 and simplify.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`15/2`** — *Step 1: Multiply 3 by 5/2 to find how many mL of medicine Janna takes in 1 full day (enter as a fraction like 15/2 or decimal 7.5).* | **Step 2 [Type Answer]:** **`8`** — *Step 2: Divide the 60 mL bottle by the daily total (15/2 mL) to find how many days the medicine will last.*

### G7 Term 1 · Slot 2/5 · `MAT7-T1-NA-W7` — Term 1 Module 2: Equivalent Fractions, Simplest Form & Comparing Rational Numbers
- **Quiz / Activity Title:** `Assessment Quiz (2/5): Term 1 Module 2: Equivalent Fractions, Simplest Form & Comparing Rational`
- **Concept Check Poll:** *In Equivalent Fractions, Simplest Form & Comparing Rational Numbers, which statement best describes the core mathematical rule?* → Select any option (e.g., `Reduce fractions to lowest terms using GCF and order rational numbers on the number line.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`3/4`** — *Question 1 (Equivalent Fractions, Simplest Form & Comparing Rational Numbers — Module 5 pp. 4-12): Compute Simplify 18/24.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`3/4`** — *Question 2 (Equivalent Fractions, Simplest Form & Comparing Rational Numbers): Which value matches Simplify 18/24?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Reduce fractions to lowest terms using GCF and order rational numbers on the number line.`** — *Question 3 (Equivalent Fractions, Simplest Form & Comparing Rational Numbers): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Equivalent Fractions, Simplest Form & Comparing Rational Numbers): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3/4`** — *Question 5 (Equivalent Fractions, Simplest Form & Comparing Rational Numbers Verification Check): Re-enter the exact verified value for Simplify 18/24.*

### G7 Term 1 · Slot 3/5 · `MAT7-T1-NA-W7` — Term 1 Module 3: Adding & Subtracting Similar and Dissimilar Fractions
- **Quiz / Activity Title:** `Assessment Quiz (3/5): Term 1 Module 3: Adding & Subtracting Similar and Dissimilar Fractions`
- **Concept Check Poll:** *In Adding & Subtracting Similar and Dissimilar Fractions, which statement best describes the core mathematical rule?* → Select any option (e.g., `Add and subtract fractions using the Least Common Denominator (LCD).`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`1/2`** — *Question 1 (Adding & Subtracting Similar and Dissimilar Fractions — Module 6 pp. 4-9): Compute 1/3 + 1/6.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`1/2`** — *Question 2 (Adding & Subtracting Similar and Dissimilar Fractions): Which value matches 1/3 + 1/6?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Add and subtract fractions using the Least Common Denominator (LCD).`** — *Question 3 (Adding & Subtracting Similar and Dissimilar Fractions): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Adding & Subtracting Similar and Dissimilar Fractions): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`1/2`** — *Question 5 (Adding & Subtracting Similar and Dissimilar Fractions Verification Check): Re-enter the exact verified value for 1/3 + 1/6.*

### G7 Term 1 · Slot 4/5 · `MAT7-T1-NA-W7` — Term 1 Module 4: Multiplying Fractions & Reciprocal Division
- **Quiz / Activity Title:** `Assessment Quiz (4/5): Term 1 Module 4: Multiplying Fractions & Reciprocal Division`
- **Concept Check Poll:** *In Multiplying Fractions & Reciprocal Division, which statement best describes the core mathematical rule?* → Select any option (e.g., `Multiply fractions by canceling common factors and divide fractions using reciprocals.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`3/2`** — *Question 1 (Multiplying Fractions & Reciprocal Division — Module 6 pp. 10-14): Compute (2/3) * (9/4).*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`3/2`** — *Question 2 (Multiplying Fractions & Reciprocal Division): Which value matches (2/3) * (9/4)?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Multiply fractions by canceling common factors and divide fractions using reciprocals.`** — *Question 3 (Multiplying Fractions & Reciprocal Division): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Multiplying Fractions & Reciprocal Division): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3/2`** — *Question 5 (Multiplying Fractions & Reciprocal Division Verification Check): Re-enter the exact verified value for (2/3) * (9/4).*

### G7 Term 1 · Slot 5/5 · `MAT7-T1-NA-W7` — Term 1 Module 5: Multi-Step Word Problems with Fractions & Mixed Numbers
- **Quiz / Activity Title:** `Assessment Quiz (5/5): Term 1 Module 5: Multi-Step Word Problems with Fractions & Mixed Numbers`
- **Concept Check Poll:** *In Multi-Step Word Problems with Fractions & Mixed Numbers, which statement best describes the core mathematical rule?* → Select any option (e.g., `Solve real-world sharing, recipe, and measurement problems involving mixed numbers.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`2`** — *Question 1 (Multi-Step Word Problems with Fractions & Mixed Numbers — Module 6 pp. 15-19): Compute 3/4 + 5/4.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`2`** — *Question 2 (Multi-Step Word Problems with Fractions & Mixed Numbers): Which value matches 3/4 + 5/4?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Solve real-world sharing, recipe, and measurement problems involving mixed numbers.`** — *Question 3 (Multi-Step Word Problems with Fractions & Mixed Numbers): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Multi-Step Word Problems with Fractions & Mixed Numbers): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`2`** — *Question 5 (Multi-Step Word Problems with Fractions & Mixed Numbers Verification Check): Re-enter the exact verified value for 3/4 + 5/4.*

### G7 Term 2 · Slot 1/5 · `MAT7-T2-MG-W3` — Term 2 Pilot Module: Approximating Measurement & Converting Units
- **Quiz / Activity Title:** `DepEd SLM Assessment Quiz: Approximating Measurement & Converting Units`
- **Concept Check Poll:** *Guided Practice (DepEd Q2 Modules 1 & 2): First estimate a reasonable length for a student's ballpen, then convert 1.25 m exactly into centimeters. Which pair is correct?* → Select any option (e.g., `Ballpen estimate: 15 cm (Module 1); Exact conversion: 1.25 m = 125 cm (Module 2)`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`2 m`** — *Compare 2 mm, 2 cm, 2 m, and 2 km against everyday physical benchmarks.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`500 mg`** — *Select the appropriate metric mass benchmark (mg, g, or kg) for a single medicine tablet.*
  - **Problem 3:** **Step 1 [Type Answer]:** **`125 cm`** — *Use 1 m = 100 cm to convert 1.25 m to centimeters and place 125 cm on the number line (or enter 125 in the numeric control).*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`10`** — *Convert 2.5 L to milliliters (1 L = 1000 mL), then divide by 250 mL per glass.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3500`** — *Step 1: Convert 3.5 kilograms (kg) of mangoes into grams (g) using 1 kg = 1000 g (enter number only).* | **Step 2 [Type Answer]:** **`60`** — *Step 2: Convert the 5-foot bamboo pole into inches (in) using 1 foot = 12 inches (enter number only).*

### G7 Term 2 · Slot 2/5 · `MAT7-T2-MG-W3` — Term 2 Module 2B: Estimating Length, Mass & Capacity with Benchmarks
- **Quiz / Activity Title:** `Assessment Quiz (2/5): Term 2 Module 2B: Estimating Length, Mass & Capacity with Benchmarks`
- **Concept Check Poll:** *Which everyday benchmark is closest to a mass of 1 kilogram (1 kg)?* → Select any option (e.g., `A standard 1-liter bottle of water or a small bag of rice`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`2 m`** — *DepEd Module 1 Benchmark Check #1: What is the most reasonable estimate for the height of a standard classroom door?*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`3 kg`** — *DepEd Module 1 Benchmark Check #2: Which is the best estimate for the mass of a newly born human baby?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`15 mL`** — *DepEd Module 1 Benchmark Check #3: What is the most reasonable estimate for the capacity of a standard kitchen soup spoon?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`19 cm`** — *DepEd Module 1 Benchmark Check #4: About how long is a standard unsharpened wooden pencil?*
  - **Problem 5:** **Step 1 [Multiple Choice]:** Select **`37 °C`** — *DepEd Module 1 Benchmark Check #5: What is a reasonable normal body temperature for a healthy Grade 7 student?*

### G7 Term 2 · Slot 3/5 · `MAT7-T2-MG-W3` — Term 2 Module 2C: Metric Place-Value Conversions (Length, Mass & Capacity)
- **Quiz / Activity Title:** `Assessment Quiz (3/5): Term 2 Module 2C: Metric Place-Value Conversions (Length, Mass & Capacity`
- **Concept Check Poll:** *When converting from a larger metric unit (like kilometers) to a smaller metric unit (like meters), how does the decimal point move?* → Select any option (e.g., `Move the decimal point to the right (multiply by a power of 10)`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`3600`** — *DepEd Module 2 Metric Practice #1: Convert 3.6 kilometers (km) to meters (m). Enter the exact number of meters.*
  - **Problem 2:** **Step 1 [Type Answer]:** **`4.5`** — *DepEd Module 2 Metric Practice #2: Convert 4,500 grams (g) to kilograms (kg). Enter the exact decimal value.*
  - **Problem 3:** **Step 1 [Type Answer]:** **`2750`** — *DepEd Module 2 Metric Practice #3: Convert 2.75 liters (L) to milliliters (mL). Enter the exact number of milliliters.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`85`** — *DepEd Module 2 Metric Practice #4: Convert 850 millimeters (mm) to centimeters (cm). Enter the exact number of centimeters.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`600`** — *DepEd Module 2 Metric Practice #5: Convert 0.6 kilograms (kg) to grams (g). Enter the exact number of grams.*

### G7 Term 2 · Slot 4/5 · `MAT7-T2-MG-W3` — Term 2 Module 2D: Customary-to-Metric, Time & Temperature Conversions
- **Quiz / Activity Title:** `Assessment Quiz (4/5): Term 2 Module 2D: Customary-to-Metric, Time & Temperature Conversions`
- **Concept Check Poll:** *Which conversion factor is exact when converting between inches and centimeters?* → Select any option (e.g., `1 inch = 2.54 centimeters`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`60`** — *Adapted DepEd Conversion #1: Convert 5 feet to inches (using 1 foot = 12 inches).*
  - **Problem 2:** **Step 1 [Type Answer]:** **`25.4`** — *Adapted DepEd Conversion #2: Convert 10 inches to centimeters (using 1 inch = 2.54 cm).*
  - **Problem 3:** **Step 1 [Type Answer]:** **`150`** — *Adapted DepEd Conversion #3: Convert 2.5 hours to minutes (using 1 hour = 60 minutes).*
  - **Problem 4:** **Step 1 [Type Answer]:** **`212`** — *Adapted DepEd Conversion #4: Convert 100 °C (boiling point of water) to degrees Fahrenheit using F = (9/5)C + 32.*
  - **Problem 5:** **Step 1 [Multiple Choice]:** Select **`110 lb`** — *Adapted DepEd Conversion #5: A sack of flour weighs 50 kilograms (kg). Using 1 kg = 2.2 pounds (lb), what is its weight in pounds?*

### G7 Term 2 · Slot 5/5 · `MAT7-T2-MG-W3` — Term 2 Module 2E: Multi-Step Real-World Measurement Word Problems
- **Quiz / Activity Title:** `Assessment Quiz (5/5): Term 2 Module 2E: Multi-Step Real-World Measurement Word Problems`
- **Concept Check Poll:** *Before adding 2.5 meters of cloth and 75 centimeters of cloth in a word problem, what must you do first?* → Select any option (e.g., `Convert both measurements to the same unit (e.g., both in centimeters or both in meters)`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`180`** — *DepEd Module 2 Word Problem #1: A dressmaker has 3 meters of fabric and uses 120 centimeters for a blouse. How many centimeters of fabric remain?*
  - **Problem 2:** **Step 1 [Type Answer]:** **`20`** — *DepEd Module 2 Word Problem #2: A sari-sari store repacks a 5-kilogram sack of sugar into 250-gram packs. How many 250-gram packs can be filled?*
  - **Problem 3:** **Step 1 [Type Answer]:** **`20`** — *DepEd Module 2 Word Problem #3: A water jug holds 4 liters of calamansi juice. How many 200-milliliter cups can it fill completely?*
  - **Problem 4:** **Step 1 [Type Answer]:** **`2300`** — *DepEd Module 2 Word Problem #4: A runner jogs 1.5 km in the morning and 800 m in the afternoon. How many meters did the runner jog in total?*
  - **Problem 5:** **Step 1 [Multiple Choice]:** Select **`60 minutes`** — *DepEd Module 2 Word Problem #5: A recipe requires 45 minutes of baking. If the cake is placed in the oven at 2:30 PM, and cools for 0.25 hours after baking, how many total minutes does baking plus cooling take?*

### G7 Term 2 · Slot 1/5 · `MAT7-T2-DP-W7` — Term 2 Module 1: Data Gathering & Frequency Distribution Tables
- **Quiz / Activity Title:** `DepEd SLM Assessment Quiz: Data Gathering & Frequency Tables`
- **Concept Check Poll:** *Steven quietly watched classmates enter the room and recorded whether each student sat in the front row or back row. Which data collection method did he use?* → Select any option (e.g., `Observation Method`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Frequency table`** — *Choose the correct statistical term.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`Interview Method`** — *Identify the data collection method.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Experiment Method`** — *Select the method where a researcher applies treatments (Recipe A vs. Recipe B) to compare outcomes.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`2`** — *Count the frequency of the score 25 in the list.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`25`** — *Step 1: Compute the range of the examination scores (Highest value minus Lowest value).* | **Step 2 [Type Answer]:** **`5`** — *Step 2: In the 20-student quiz dataset (21, 23, 19, 17, 12, 15, 15, 17, 17, 19, 23, 23, 21, 23, 25, 25, 21, 19, 19, 19), what is the frequency of the score 19?*

### G7 Term 2 · Slot 2/5 · `MAT7-T2-DP-W7` — Term 2 Module 2: Statistical Questions, Population vs. Sample & Data Types
- **Quiz / Activity Title:** `Assessment Quiz (2/5): Term 2 Module 2: Statistical Questions, Population vs. Sample & Data Type`
- **Concept Check Poll:** *In Statistical Questions, Population vs. Sample & Data Types, which statement best describes the core mathematical rule?* → Select any option (e.g., `Distinguish statistical from non-statistical questions and qualitative from quantitative data.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`25`** — *Question 1 (Statistical Questions, Population vs. Sample & Data Types — Module 1 pp. 4-13): Compute Sample size of 25 from 200.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`25`** — *Question 2 (Statistical Questions, Population vs. Sample & Data Types): Which value matches Sample size of 25 from 200?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Distinguish statistical from non-statistical questions and qualitative from quantitative data.`** — *Question 3 (Statistical Questions, Population vs. Sample & Data Types): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Statistical Questions, Population vs. Sample & Data Types): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`25`** — *Question 5 (Statistical Questions, Population vs. Sample & Data Types Verification Check): Re-enter the exact verified value for Sample size of 25 from 200.*

### G7 Term 2 · Slot 3/5 · `MAT7-T2-DP-W7` — Term 2 Module 3: Ungrouped Frequency Tables & Relative Frequency
- **Quiz / Activity Title:** `Assessment Quiz (3/5): Term 2 Module 3: Ungrouped Frequency Tables & Relative Frequency`
- **Concept Check Poll:** *In Ungrouped Frequency Tables & Relative Frequency, which statement best describes the core mathematical rule?* → Select any option (e.g., `Tally raw scores and compute relative frequency percentages.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`25`** — *Question 1 (Ungrouped Frequency Tables & Relative Frequency — Module 2 pp. 4-10): Compute Frequency 10 out of 40 in %.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`25`** — *Question 2 (Ungrouped Frequency Tables & Relative Frequency): Which value matches Frequency 10 out of 40 in %?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Tally raw scores and compute relative frequency percentages.`** — *Question 3 (Ungrouped Frequency Tables & Relative Frequency): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Ungrouped Frequency Tables & Relative Frequency): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`25`** — *Question 5 (Ungrouped Frequency Tables & Relative Frequency Verification Check): Re-enter the exact verified value for Frequency 10 out of 40 in %.*

### G7 Term 2 · Slot 4/5 · `MAT7-T2-DP-W7` — Term 2 Module 4: Grouped Frequency Distribution: Range, Class Width & Intervals
- **Quiz / Activity Title:** `Assessment Quiz (4/5): Term 2 Module 4: Grouped Frequency Distribution: Range, Class Width & Int`
- **Concept Check Poll:** *In Grouped Frequency Distribution: Range, Class Width & Intervals, which statement best describes the core mathematical rule?* → Select any option (e.g., `Compute range R = Max - Min and class width i for grouped frequency tables.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`55`** — *Question 1 (Grouped Frequency Distribution: Range, Class Width & Intervals — Module 2 pp. 11-15): Compute Range of 95 and 40.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`55`** — *Question 2 (Grouped Frequency Distribution: Range, Class Width & Intervals): Which value matches Range of 95 and 40?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compute range R = Max - Min and class width i for grouped frequency tables.`** — *Question 3 (Grouped Frequency Distribution: Range, Class Width & Intervals): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Grouped Frequency Distribution: Range, Class Width & Intervals): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`55`** — *Question 5 (Grouped Frequency Distribution: Range, Class Width & Intervals Verification Check): Re-enter the exact verified value for Range of 95 and 40.*

### G7 Term 2 · Slot 5/5 · `MAT7-T2-DP-W7` — Term 2 Module 5: Interpreting Frequency Tables & Cumulative Frequencies
- **Quiz / Activity Title:** `Assessment Quiz (5/5): Term 2 Module 5: Interpreting Frequency Tables & Cumulative Frequencies`
- **Concept Check Poll:** *In Interpreting Frequency Tables & Cumulative Frequencies, which statement best describes the core mathematical rule?* → Select any option (e.g., `Read class marks (midpoints) and cumulative frequencies from organized tables.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`15`** — *Question 1 (Interpreting Frequency Tables & Cumulative Frequencies — Module 2 pp. 16-18): Compute Midpoint of 10 and 20.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`15`** — *Question 2 (Interpreting Frequency Tables & Cumulative Frequencies): Which value matches Midpoint of 10 and 20?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Read class marks (midpoints) and cumulative frequencies from organized tables.`** — *Question 3 (Interpreting Frequency Tables & Cumulative Frequencies): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Interpreting Frequency Tables & Cumulative Frequencies): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`15`** — *Question 5 (Interpreting Frequency Tables & Cumulative Frequencies Verification Check): Re-enter the exact verified value for Midpoint of 10 and 20.*

### G7 Term 3 · Slot 1/5 · `MAT7-T3-NA-W3` — Term 3 Module 1: Solving Linear Equations in One Variable
- **Quiz / Activity Title:** `DepEd SLM Assessment Quiz: Solving Linear Equations`
- **Concept Check Poll:** *To isolate the variable x in the equation 6x - 4 = 20, what is the cleanest first step?* → Select any option (e.g., `Add 4 to both sides to get 6x = 24`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`5`** — *Isolate x using the Addition and Multiplication Properties of Equality.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`2`** — *Solve 12x - 14 = 10 for x.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`51 kg`** — *Set up n + (n + 3) = 105 and solve for Nina's weight n.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`37 cm`** — *Solve x + (x + 1) + (x + 2) = 108 and find the longest side x + 2.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`24`** — *Step 1: Add 4 to both sides of 6x - 4 = 20. What number is now on the right-hand side (equal to 6x)?* | **Step 2 [Type Answer]:** **`4`** — *Step 2: Divide both sides of 6x = 24 by 6 to find the value of x.*

### G7 Term 3 · Slot 2/5 · `MAT7-T3-NA-W3` — Term 3 Module 2: Translating Verbal Phrases into Algebraic Equations
- **Quiz / Activity Title:** `Assessment Quiz (2/5): Term 3 Module 2: Translating Verbal Phrases into Algebraic Equations`
- **Concept Check Poll:** *In Translating Verbal Phrases into Algebraic Equations, which statement best describes the core mathematical rule?* → Select any option (e.g., `Translate English/Filipino mathematical statements into one-variable equations.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`11`** — *Question 1 (Translating Verbal Phrases into Algebraic Equations — Module 8 pp. 4-12): Compute Solve x + 9 = 20.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`11`** — *Question 2 (Translating Verbal Phrases into Algebraic Equations): Which value matches Solve x + 9 = 20?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Translate English/Filipino mathematical statements into one-variable equations.`** — *Question 3 (Translating Verbal Phrases into Algebraic Equations): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Translating Verbal Phrases into Algebraic Equations): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`11`** — *Question 5 (Translating Verbal Phrases into Algebraic Equations Verification Check): Re-enter the exact verified value for Solve x + 9 = 20.*

### G7 Term 3 · Slot 3/5 · `MAT7-T3-NA-W3` — Term 3 Module 3: Addition & Multiplication Properties of Equality
- **Quiz / Activity Title:** `Assessment Quiz (3/5): Term 3 Module 3: Addition & Multiplication Properties of Equality`
- **Concept Check Poll:** *In Addition & Multiplication Properties of Equality, which statement best describes the core mathematical rule?* → Select any option (e.g., `Isolate variables in two-step linear equations ax + b = c.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5`** — *Question 1 (Addition & Multiplication Properties of Equality — Module 9 pp. 3-10): Compute Solve 4x - 7 = 13.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5`** — *Question 2 (Addition & Multiplication Properties of Equality): Which value matches Solve 4x - 7 = 13?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Isolate variables in two-step linear equations ax + b = c.`** — *Question 3 (Addition & Multiplication Properties of Equality): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Addition & Multiplication Properties of Equality): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5`** — *Question 5 (Addition & Multiplication Properties of Equality Verification Check): Re-enter the exact verified value for Solve 4x - 7 = 13.*

### G7 Term 3 · Slot 4/5 · `MAT7-T3-NA-W3` — Term 3 Module 4: Solving Equations with Variables on Both Sides & Literal Equations
- **Quiz / Activity Title:** `Assessment Quiz (4/5): Term 3 Module 4: Solving Equations with Variables on Both Sides & Literal`
- **Concept Check Poll:** *In Solving Equations with Variables on Both Sides & Literal Equations, which statement best describes the core mathematical rule?* → Select any option (e.g., `Collect variable terms on one side and isolate specified variables in formulas.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`6`** — *Question 1 (Solving Equations with Variables on Both Sides & Literal Equations — Module 9 pp. 11-15): Compute Solve 5x - 2 = 3x + 10.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`6`** — *Question 2 (Solving Equations with Variables on Both Sides & Literal Equations): Which value matches Solve 5x - 2 = 3x + 10?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Collect variable terms on one side and isolate specified variables in formulas.`** — *Question 3 (Solving Equations with Variables on Both Sides & Literal Equations): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Solving Equations with Variables on Both Sides & Literal Equations): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`6`** — *Question 5 (Solving Equations with Variables on Both Sides & Literal Equations Verification Check): Re-enter the exact verified value for Solve 5x - 2 = 3x + 10.*

### G7 Term 3 · Slot 5/5 · `MAT7-T3-NA-W3` — Term 3 Module 5: Linear Inequalities in One Variable & Sign-Flip Rule
- **Quiz / Activity Title:** `Assessment Quiz (5/5): Term 3 Module 5: Linear Inequalities in One Variable & Sign-Flip Rule`
- **Concept Check Poll:** *In Linear Inequalities in One Variable & Sign-Flip Rule, which statement best describes the core mathematical rule?* → Select any option (e.g., `Solve linear inequalities and reverse the inequality symbol when multiplying or dividing by a negative number.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`-5`** — *Question 1 (Linear Inequalities in One Variable & Sign-Flip Rule — Module 9 pp. 16-19): Compute Boundary of -2x < 10.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`-5`** — *Question 2 (Linear Inequalities in One Variable & Sign-Flip Rule): Which value matches Boundary of -2x < 10?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Solve linear inequalities and reverse the inequality symbol when multiplying or dividing by a negative number.`** — *Question 3 (Linear Inequalities in One Variable & Sign-Flip Rule): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Linear Inequalities in One Variable & Sign-Flip Rule): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`-5`** — *Question 5 (Linear Inequalities in One Variable & Sign-Flip Rule Verification Check): Re-enter the exact verified value for Boundary of -2x < 10.*

## Grade 8 Answer Key (`DEMO-G8`)

### G8 Term 1 · Slot 1/5 · `MAT8-T1-NA-W3` — Term 1 Module 1: Factoring Perfect Square & General Quadratic Trinomials
- **Quiz / Activity Title:** `DepEd SLM Assessment Quiz: Factoring Quadratic Trinomials`
- **Concept Check Poll:** *Why is 4x^2 - 20x - 25 NOT a perfect square trinomial?* → Select any option (e.g., `Its last term (-25) is negative, whereas the square of any real term must be positive (+25)`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`x^2 + 6x + 9`** — *Check that the first and last terms are positive perfect squares and the middle term is 2ab.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`(x - 3y)^2`** — *Use a^2 - 2ab + b^2 = (a - b)^2.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`(x + 8)(x - 12)`** — *Find two integers whose product is -96 and whose sum is -4.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`2x - 1`** — *Factor 6x^2 + x - 2 as (3x + 2)(width).*
  - **Problem 5:** **Step 1 [Type Answer]:** **`4`** — *Step 1: In b^2 + 6b + 8 = (b + 2)(b + k), enter the positive integer k.* | **Step 2 [Type Answer]:** **`2`** — *Step 2: In 2x^2 - 3x - 9 = (m*x + 3)(x - 3), enter the leading integer coefficient m.*

### G8 Term 1 · Slot 2/5 · `MAT8-T1-NA-W3` — Term 1 Module 2: Factoring by Greatest Common Monomial Factor (GCMF) & Difference of Squares
- **Quiz / Activity Title:** `Assessment Quiz (2/5): Term 1 Module 2: Factoring by Greatest Common Monomial Factor (GCMF) & Di`
- **Concept Check Poll:** *In Factoring by Greatest Common Monomial Factor (GCMF) & Difference of Squares, which statement best describes the core mathematical rule?* → Select any option (e.g., `Factor out the GCMF and factor a^2 - b^2 = (a - b)(a + b).`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`7`** — *Question 1 (Factoring by Greatest Common Monomial Factor (GCMF) & Difference of Squares — Module 1A pp. 4-14): Compute Positive root of x^2 - 49 = 0.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`7`** — *Question 2 (Factoring by Greatest Common Monomial Factor (GCMF) & Difference of Squares): Which value matches Positive root of x^2 - 49 = 0?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Factor out the GCMF and factor a^2 - b^2 = (a - b)(a + b).`** — *Question 3 (Factoring by Greatest Common Monomial Factor (GCMF) & Difference of Squares): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Factoring by Greatest Common Monomial Factor (GCMF) & Difference of Squares): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`7`** — *Question 5 (Factoring by Greatest Common Monomial Factor (GCMF) & Difference of Squares Verification Check): Re-enter the exact verified value for Positive root of x^2 - 49 = 0.*

### G8 Term 1 · Slot 3/5 · `MAT8-T1-NA-W3` — Term 1 Module 3: Factoring Perfect Square Trinomials (PST)
- **Quiz / Activity Title:** `Assessment Quiz (3/5): Term 1 Module 3: Factoring Perfect Square Trinomials (PST)`
- **Concept Check Poll:** *In Factoring Perfect Square Trinomials (PST), which statement best describes the core mathematical rule?* → Select any option (e.g., `Verify the middle term 2ab and factor a^2 ± 2ab + b^2 = (a ± b)^2.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5`** — *Question 1 (Factoring Perfect Square Trinomials (PST) — Module 1B pp. 4-9): Compute Constant k in (x + k)^2 = x^2 + 10x + 25.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5`** — *Question 2 (Factoring Perfect Square Trinomials (PST)): Which value matches Constant k in (x + k)^2 = x^2 + 10x + 25?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Verify the middle term 2ab and factor a^2 ± 2ab + b^2 = (a ± b)^2.`** — *Question 3 (Factoring Perfect Square Trinomials (PST)): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Factoring Perfect Square Trinomials (PST)): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5`** — *Question 5 (Factoring Perfect Square Trinomials (PST) Verification Check): Re-enter the exact verified value for Constant k in (x + k)^2 = x^2 + 10x + 25.*

### G8 Term 1 · Slot 4/5 · `MAT8-T1-NA-W3` — Term 1 Module 4: Factoring General Trinomials x^2 + bx + c (a = 1)
- **Quiz / Activity Title:** `Assessment Quiz (4/5): Term 1 Module 4: Factoring General Trinomials x^2 + bx + c (a = 1)`
- **Concept Check Poll:** *In Factoring General Trinomials x^2 + bx + c (a = 1), which statement best describes the core mathematical rule?* → Select any option (e.g., `Find factor pairs of c whose sum is b to factor monic quadratic trinomials.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5`** — *Question 1 (Factoring General Trinomials x^2 + bx + c (a = 1) — Module 1B pp. 10-14): Compute Larger number with sum 9 and product 20.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5`** — *Question 2 (Factoring General Trinomials x^2 + bx + c (a = 1)): Which value matches Larger number with sum 9 and product 20?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Find factor pairs of c whose sum is b to factor monic quadratic trinomials.`** — *Question 3 (Factoring General Trinomials x^2 + bx + c (a = 1)): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Factoring General Trinomials x^2 + bx + c (a = 1)): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5`** — *Question 5 (Factoring General Trinomials x^2 + bx + c (a = 1) Verification Check): Re-enter the exact verified value for Larger number with sum 9 and product 20.*

### G8 Term 1 · Slot 5/5 · `MAT8-T1-NA-W3` — Term 1 Module 5: Factoring Trinomials ax^2 + bx + c (a > 1) by AC Grouping
- **Quiz / Activity Title:** `Assessment Quiz (5/5): Term 1 Module 5: Factoring Trinomials ax^2 + bx + c (a > 1) by AC Groupin`
- **Concept Check Poll:** *In Factoring Trinomials ax^2 + bx + c (a > 1) by AC Grouping, which statement best describes the core mathematical rule?* → Select any option (e.g., `Use the AC method to split the middle term and factor by grouping.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`6`** — *Question 1 (Factoring Trinomials ax^2 + bx + c (a > 1) by AC Grouping — Module 1B pp. 15-18): Compute Product a*c for 2x^2 + 7x + 3.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`6`** — *Question 2 (Factoring Trinomials ax^2 + bx + c (a > 1) by AC Grouping): Which value matches Product a*c for 2x^2 + 7x + 3?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Use the AC method to split the middle term and factor by grouping.`** — *Question 3 (Factoring Trinomials ax^2 + bx + c (a > 1) by AC Grouping): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Factoring Trinomials ax^2 + bx + c (a > 1) by AC Grouping): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`6`** — *Question 5 (Factoring Trinomials ax^2 + bx + c (a > 1) by AC Grouping Verification Check): Re-enter the exact verified value for Product a*c for 2x^2 + 7x + 3.*

### G8 Term 2 · Slot 1/5 · `MAT8-T2-NA-W8` — Term 2 Module 1: Linear Equations in Two Variables & Slope of a Line
- **Quiz / Activity Title:** `DepEd SLM Assessment Quiz: Linear Equations & Slope`
- **Concept Check Poll:** *What is the slope of a horizontal line passing through (3, 2) and (-5, 2)?* → Select any option (e.g., `Zero (m = 0), because the vertical rise is 2 - 2 = 0`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`x - y = 11`** — *Identify the equation matching Ax + By = C.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`2`** — *Substitute y = 1 into 2x + 3y = 7 and solve for x.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`m = -A / B`** — *Solve Ax + By = C for y to see the coefficient of x.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`3/4`** — *Apply m = -A / B using A = 3 and B = -4.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`2`** — *Step 1: Compute the slope m of the line using m = (y2 - y1) / (x2 - x1).* | **Step 2 [Type Answer]:** **`(1, 3)`** — *Step 2: Plot the point (1, 3) on the line y = 2x + 1 (or enter X = 1, Y = 3 in the numeric controls).*

### G8 Term 2 · Slot 2/5 · `MAT8-T2-NA-W8` — Term 2 Module 2: Ordered Pairs, Solutions of Ax + By = C & Intercepts
- **Quiz / Activity Title:** `Assessment Quiz (2/5): Term 2 Module 2: Ordered Pairs, Solutions of Ax + By = C & Intercepts`
- **Concept Check Poll:** *In Ordered Pairs, Solutions of Ax + By = C & Intercepts, which statement best describes the core mathematical rule?* → Select any option (e.g., `Verify ordered-pair solutions and find x- and y-intercepts of linear equations.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`6`** — *Question 1 (Ordered Pairs, Solutions of Ax + By = C & Intercepts — Module 7 pp. 4-15): Compute x-intercept of 2x + 3y = 12.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`6`** — *Question 2 (Ordered Pairs, Solutions of Ax + By = C & Intercepts): Which value matches x-intercept of 2x + 3y = 12?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Verify ordered-pair solutions and find x- and y-intercepts of linear equations.`** — *Question 3 (Ordered Pairs, Solutions of Ax + By = C & Intercepts): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Ordered Pairs, Solutions of Ax + By = C & Intercepts): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`6`** — *Question 5 (Ordered Pairs, Solutions of Ax + By = C & Intercepts Verification Check): Re-enter the exact verified value for x-intercept of 2x + 3y = 12.*

### G8 Term 2 · Slot 3/5 · `MAT8-T2-NA-W8` — Term 2 Module 3: Slope of a Line from Two Points & Graphical Interpretation
- **Quiz / Activity Title:** `Assessment Quiz (3/5): Term 2 Module 3: Slope of a Line from Two Points & Graphical Interpretati`
- **Concept Check Poll:** *In Slope of a Line from Two Points & Graphical Interpretation, which statement best describes the core mathematical rule?* → Select any option (e.g., `Calculate slope m = (y2 - y1)/(x2 - x1) and classify positive, negative, zero, and undefined slopes.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`4`** — *Question 1 (Slope of a Line from Two Points & Graphical Interpretation — Module 8 pp. 4-16): Compute Slope through (1, 2) and (3, 10).*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`4`** — *Question 2 (Slope of a Line from Two Points & Graphical Interpretation): Which value matches Slope through (1, 2) and (3, 10)?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Calculate slope m = (y2 - y1)/(x2 - x1) and classify positive, negative, zero, and undefined slopes.`** — *Question 3 (Slope of a Line from Two Points & Graphical Interpretation): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Slope of a Line from Two Points & Graphical Interpretation): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`4`** — *Question 5 (Slope of a Line from Two Points & Graphical Interpretation Verification Check): Re-enter the exact verified value for Slope through (1, 2) and (3, 10).*

### G8 Term 2 · Slot 4/5 · `MAT8-T2-NA-W8` — Term 2 Module 4: Writing Equations of Lines: Slope-Intercept, Point-Slope & Two-Point Forms
- **Quiz / Activity Title:** `Assessment Quiz (4/5): Term 2 Module 4: Writing Equations of Lines: Slope-Intercept, Point-Slope`
- **Concept Check Poll:** *In Writing Equations of Lines: Slope-Intercept, Point-Slope & Two-Point Forms, which statement best describes the core mathematical rule?* → Select any option (e.g., `Determine the equation of a line y = mx + b from given geometric conditions.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`3`** — *Question 1 (Writing Equations of Lines: Slope-Intercept, Point-Slope & Two-Point Forms — Module 10 pp. 4-16): Compute y-intercept b of line with m = 2 through (1, 5).*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`3`** — *Question 2 (Writing Equations of Lines: Slope-Intercept, Point-Slope & Two-Point Forms): Which value matches y-intercept b of line with m = 2 through (1, 5)?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Determine the equation of a line y = mx + b from given geometric conditions.`** — *Question 3 (Writing Equations of Lines: Slope-Intercept, Point-Slope & Two-Point Forms): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Writing Equations of Lines: Slope-Intercept, Point-Slope & Two-Point Forms): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3`** — *Question 5 (Writing Equations of Lines: Slope-Intercept, Point-Slope & Two-Point Forms Verification Check): Re-enter the exact verified value for y-intercept b of line with m = 2 through (1, 5).*

### G8 Term 2 · Slot 5/5 · `MAT8-T2-NA-W8` — Term 2 Module 5: Modelling Rate-of-Change Word Problems with Linear Equations
- **Quiz / Activity Title:** `Assessment Quiz (5/5): Term 2 Module 5: Modelling Rate-of-Change Word Problems with Linear Equat`
- **Concept Check Poll:** *In Modelling Rate-of-Change Word Problems with Linear Equations, which statement best describes the core mathematical rule?* → Select any option (e.g., `Model linear cost, distance, and savings problems using y = mx + b.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`14`** — *Question 1 (Modelling Rate-of-Change Word Problems with Linear Equations — Module 10 pp. 12-16): Compute Value of y = 3x + 2 when x = 4.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`14`** — *Question 2 (Modelling Rate-of-Change Word Problems with Linear Equations): Which value matches Value of y = 3x + 2 when x = 4?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Model linear cost, distance, and savings problems using y = mx + b.`** — *Question 3 (Modelling Rate-of-Change Word Problems with Linear Equations): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Modelling Rate-of-Change Word Problems with Linear Equations): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`14`** — *Question 5 (Modelling Rate-of-Change Word Problems with Linear Equations Verification Check): Re-enter the exact verified value for Value of y = 3x + 2 when x = 4.*

### G8 Term 3 · Slot 1/5 · `MAT8-T3-NA-W2` — Term 3 Module 1: Solving Systems of Linear Equations in Two Variables
- **Quiz / Activity Title:** `DepEd SLM Assessment Quiz: Systems of Linear Equations`
- **Concept Check Poll:** *Why is the Elimination by Addition method ideal for the system x + y = 5 and x - y = 7?* → Select any option (e.g., `The y-terms (+y and -y) have opposite coefficients and cancel immediately when added`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Substitution`** — *Notice that the first equation is already solved for y in terms of x.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`x + y = 5 and x - y = 7`** — *Look for a pair of equations where one variable has opposite coefficients (+1 and -1).*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`x + 3(2x - 9) = 8`** — *Replace y in x + 3y = 8 with the entire binomial (2x - 9).*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`8`** — *Substitute x = 15 - y into 20x + 25y = 340 and solve for y.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3`** — *Step 1: Substitute x = 2y + 4 into x + 3y = 19 to get (2y + 4) + 3y = 19, and find the value of y.* | **Step 2 [Type Answer]:** **`10`** — *Step 2: Substitute y = 3 back into x = 2y + 4 to find the value of x.*

### G8 Term 3 · Slot 2/5 · `MAT8-T3-NA-W2` — Term 3 Module 2: Classifying Systems: Consistent Independent, Dependent & Inconsistent
- **Quiz / Activity Title:** `Assessment Quiz (2/5): Term 3 Module 2: Classifying Systems: Consistent Independent, Dependent &`
- **Concept Check Poll:** *In Classifying Systems: Consistent Independent, Dependent & Inconsistent, which statement best describes the core mathematical rule?* → Select any option (e.g., `Compare slope and y-intercept ratios to determine whether lines intersect, coincide, or are parallel.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`1`** — *Question 1 (Classifying Systems: Consistent Independent, Dependent & Inconsistent — Module 14 & 15 pp. 4-15): Compute Number of solutions for intersecting lines.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`1`** — *Question 2 (Classifying Systems: Consistent Independent, Dependent & Inconsistent): Which value matches Number of solutions for intersecting lines?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compare slope and y-intercept ratios to determine whether lines intersect, coincide, or are parallel.`** — *Question 3 (Classifying Systems: Consistent Independent, Dependent & Inconsistent): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Classifying Systems: Consistent Independent, Dependent & Inconsistent): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`1`** — *Question 5 (Classifying Systems: Consistent Independent, Dependent & Inconsistent Verification Check): Re-enter the exact verified value for Number of solutions for intersecting lines.*

### G8 Term 3 · Slot 3/5 · `MAT8-T3-NA-W2` — Term 3 Module 3: Solving Systems of Linear Equations by Substitution
- **Quiz / Activity Title:** `Assessment Quiz (3/5): Term 3 Module 3: Solving Systems of Linear Equations by Substitution`
- **Concept Check Poll:** *In Solving Systems of Linear Equations by Substitution, which statement best describes the core mathematical rule?* → Select any option (e.g., `Isolate one variable and substitute into the second equation to find the intersection point.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`3`** — *Question 1 (Solving Systems of Linear Equations by Substitution — Module 16 pp. 4-10): Compute Solve x if y = 2x and x + y = 9.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`3`** — *Question 2 (Solving Systems of Linear Equations by Substitution): Which value matches Solve x if y = 2x and x + y = 9?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Isolate one variable and substitute into the second equation to find the intersection point.`** — *Question 3 (Solving Systems of Linear Equations by Substitution): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Solving Systems of Linear Equations by Substitution): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3`** — *Question 5 (Solving Systems of Linear Equations by Substitution Verification Check): Re-enter the exact verified value for Solve x if y = 2x and x + y = 9.*

### G8 Term 3 · Slot 4/5 · `MAT8-T3-NA-W2` — Term 3 Module 4: Solving Systems of Linear Equations by Elimination
- **Quiz / Activity Title:** `Assessment Quiz (4/5): Term 3 Module 4: Solving Systems of Linear Equations by Elimination`
- **Concept Check Poll:** *In Solving Systems of Linear Equations by Elimination, which statement best describes the core mathematical rule?* → Select any option (e.g., `Add or subtract equations to eliminate a variable and solve for the ordered pair.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`7`** — *Question 1 (Solving Systems of Linear Equations by Elimination — Module 16 pp. 11-15): Compute Solve x if x + y = 10 and x - y = 4.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`7`** — *Question 2 (Solving Systems of Linear Equations by Elimination): Which value matches Solve x if x + y = 10 and x - y = 4?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Add or subtract equations to eliminate a variable and solve for the ordered pair.`** — *Question 3 (Solving Systems of Linear Equations by Elimination): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Solving Systems of Linear Equations by Elimination): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`7`** — *Question 5 (Solving Systems of Linear Equations by Elimination Verification Check): Re-enter the exact verified value for Solve x if x + y = 10 and x - y = 4.*

### G8 Term 3 · Slot 5/5 · `MAT8-T3-NA-W2` — Term 3 Module 5: Word Problems Involving Systems of Linear Equations (Number, Coin & Mixture)
- **Quiz / Activity Title:** `Assessment Quiz (5/5): Term 3 Module 5: Word Problems Involving Systems of Linear Equations (Num`
- **Concept Check Poll:** *In Word Problems Involving Systems of Linear Equations (Number, Coin & Mixture), which statement best describes the core mathematical rule?* → Select any option (e.g., `Model and solve two-unknown word problems using systems of linear equations.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`9`** — *Question 1 (Word Problems Involving Systems of Linear Equations (Number, Coin & Mixture) — Module 16 pp. 16-19): Compute Larger of two numbers with sum 15 and difference 3.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`9`** — *Question 2 (Word Problems Involving Systems of Linear Equations (Number, Coin & Mixture)): Which value matches Larger of two numbers with sum 15 and difference 3?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Model and solve two-unknown word problems using systems of linear equations.`** — *Question 3 (Word Problems Involving Systems of Linear Equations (Number, Coin & Mixture)): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Word Problems Involving Systems of Linear Equations (Number, Coin & Mixture)): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`9`** — *Question 5 (Word Problems Involving Systems of Linear Equations (Number, Coin & Mixture) Verification Check): Re-enter the exact verified value for Larger of two numbers with sum 15 and difference 3.*

## Grade 9 Answer Key (`DEMO-G9`)

### G9 Term 1 · Slot 1/5 · `MAT9-T1-MG-W2` — Term 1 Module 1: Parallel Lines, Transversals & Properties of Parallelograms
- **Quiz / Activity Title:** `DepEd SLM Assessment Quiz: Parallelograms & Transversals`
- **Concept Check Poll:** *Which statement is ALWAYS true for the diagonals of EVERY parallelogram?* → Select any option (e.g., `They bisect each other at their point of intersection`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Diagonals EG and FH bisect each other`** — *Choose the valid parallelogram diagonal theorem.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`100°`** — *Notice that angle HEF (at E) and angle FGH (at G) are opposite angles.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`EF = HG and EH = FG`** — *Identify the option stating that both pairs of OPPOSITE sides are congruent.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Diagonals are always congruent`** — *Identify the statement that holds only for rectangles/squares rather than all parallelograms.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`80`** — *Step 1: Consecutive angles HEF and EFG are supplementary. Find m(angle EFG) in degrees (enter number only).* | **Step 2 [Type Answer]:** **`14`** — *Step 2: If half-diagonal segment EM measures 7 cm, what is the full length of diagonal EG in centimeters?*

### G9 Term 1 · Slot 2/5 · `MAT9-T1-MG-W2` — Term 1 Module 2: Opposite Sides & Opposite Angles of a Parallelogram
- **Quiz / Activity Title:** `Assessment Quiz (2/5): Term 1 Module 2: Opposite Sides & Opposite Angles of a Parallelogram`
- **Concept Check Poll:** *In Opposite Sides & Opposite Angles of a Parallelogram, which statement best describes the core mathematical rule?* → Select any option (e.g., `Equate congruent opposite sides and opposite angles in parallelograms to solve for unknowns.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`68`** — *Question 1 (Opposite Sides & Opposite Angles of a Parallelogram — Module 1 pp. 4-10): Compute Opposite angle to 68° in a parallelogram.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`68`** — *Question 2 (Opposite Sides & Opposite Angles of a Parallelogram): Which value matches Opposite angle to 68° in a parallelogram?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Equate congruent opposite sides and opposite angles in parallelograms to solve for unknowns.`** — *Question 3 (Opposite Sides & Opposite Angles of a Parallelogram): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Opposite Sides & Opposite Angles of a Parallelogram): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`68`** — *Question 5 (Opposite Sides & Opposite Angles of a Parallelogram Verification Check): Re-enter the exact verified value for Opposite angle to 68° in a parallelogram.*

### G9 Term 1 · Slot 3/5 · `MAT9-T1-MG-W2` — Term 1 Module 3: Consecutive Angles & Bisecting Diagonals of a Parallelogram
- **Quiz / Activity Title:** `Assessment Quiz (3/5): Term 1 Module 3: Consecutive Angles & Bisecting Diagonals of a Parallelog`
- **Concept Check Poll:** *In Consecutive Angles & Bisecting Diagonals of a Parallelogram, which statement best describes the core mathematical rule?* → Select any option (e.g., `Use supplementary consecutive angles (sum = 180°) and bisecting diagonals.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`105`** — *Question 1 (Consecutive Angles & Bisecting Diagonals of a Parallelogram — Module 1 pp. 11-17): Compute Consecutive angle to 75° in a parallelogram.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`105`** — *Question 2 (Consecutive Angles & Bisecting Diagonals of a Parallelogram): Which value matches Consecutive angle to 75° in a parallelogram?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Use supplementary consecutive angles (sum = 180°) and bisecting diagonals.`** — *Question 3 (Consecutive Angles & Bisecting Diagonals of a Parallelogram): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Consecutive Angles & Bisecting Diagonals of a Parallelogram): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`105`** — *Question 5 (Consecutive Angles & Bisecting Diagonals of a Parallelogram Verification Check): Re-enter the exact verified value for Consecutive angle to 75° in a parallelogram.*

### G9 Term 1 · Slot 4/5 · `MAT9-T1-MG-W2` — Term 1 Module 4: Special Parallelograms: Rectangles, Rhombuses & Squares
- **Quiz / Activity Title:** `Assessment Quiz (4/5): Term 1 Module 4: Special Parallelograms: Rectangles, Rhombuses & Squares`
- **Concept Check Poll:** *In Special Parallelograms: Rectangles, Rhombuses & Squares, which statement best describes the core mathematical rule?* → Select any option (e.g., `Apply diagonal congruence in rectangles and perpendicular diagonals in rhombuses and squares.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`90`** — *Question 1 (Special Parallelograms: Rectangles, Rhombuses & Squares — Module 2 pp. 4-12): Compute Angle between diagonals of a rhombus in degrees.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`90`** — *Question 2 (Special Parallelograms: Rectangles, Rhombuses & Squares): Which value matches Angle between diagonals of a rhombus in degrees?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Apply diagonal congruence in rectangles and perpendicular diagonals in rhombuses and squares.`** — *Question 3 (Special Parallelograms: Rectangles, Rhombuses & Squares): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Special Parallelograms: Rectangles, Rhombuses & Squares): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`90`** — *Question 5 (Special Parallelograms: Rectangles, Rhombuses & Squares Verification Check): Re-enter the exact verified value for Angle between diagonals of a rhombus in degrees.*

### G9 Term 1 · Slot 5/5 · `MAT9-T1-MG-W2` — Term 1 Module 5: Midline Theorem & Trapezoid Median Problems
- **Quiz / Activity Title:** `Assessment Quiz (5/5): Term 1 Module 5: Midline Theorem & Trapezoid Median Problems`
- **Concept Check Poll:** *In Midline Theorem & Trapezoid Median Problems, which statement best describes the core mathematical rule?* → Select any option (e.g., `Compute segment lengths using the Triangle Midline Theorem and Trapezoid Median Theorem.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`9`** — *Question 1 (Midline Theorem & Trapezoid Median Problems — Module 2 pp. 13-18): Compute Midline length when parallel base is 18.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`9`** — *Question 2 (Midline Theorem & Trapezoid Median Problems): Which value matches Midline length when parallel base is 18?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compute segment lengths using the Triangle Midline Theorem and Trapezoid Median Theorem.`** — *Question 3 (Midline Theorem & Trapezoid Median Problems): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Midline Theorem & Trapezoid Median Problems): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`9`** — *Question 5 (Midline Theorem & Trapezoid Median Problems Verification Check): Re-enter the exact verified value for Midline length when parallel base is 18.*

### G9 Term 2 · Slot 1/5 · `MAT9-T2-NA-W9` — Term 2 Module 1: Solving Quadratic Equations by Factoring
- **Quiz / Activity Title:** `DepEd SLM Assessment Quiz: Solving Quadratic Equations`
- **Concept Check Poll:** *Before factoring 6x^2 - 30x = -36 to apply the Zero Product Property, what must you do first?* → Select any option (e.g., `Add 36 to both sides so the equation is in standard form 6x^2 - 30x + 36 = 0`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Zero Product Property`** — *Identify the algebraic property that justifies setting each factor equal to zero.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`(x + 5)^2`** — *Factor the perfect square trinomial x^2 + 10x + 25.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`{2, 3}`** — *Rewrite as 6x^2 - 30x + 36 = 0, divide by 6, and factor.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`width = 3 in, length = 8 in`** — *Solve w(w + 5) = 24 for positive width w and length w + 5.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`-3`** — *Step 1: Equate the first factor (x + 3) to zero and enter the negative root.* | **Step 2 [Type Answer]:** **`6`** — *Step 2: Equate the second factor (x - 6) to zero and enter the positive root.*

### G9 Term 2 · Slot 2/5 · `MAT9-T2-NA-W9` — Term 2 Module 2: Standard Form ax^2 + bx + c = 0 & Identifying Coefficients
- **Quiz / Activity Title:** `Assessment Quiz (2/5): Term 2 Module 2: Standard Form ax^2 + bx + c = 0 & Identifying Coefficien`
- **Concept Check Poll:** *In Standard Form ax^2 + bx + c = 0 & Identifying Coefficients, which statement best describes the core mathematical rule?* → Select any option (e.g., `Rewrite quadratic equations in standard form and identify a, b, and c.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`-7`** — *Question 1 (Standard Form ax^2 + bx + c = 0 & Identifying Coefficients — Module 1 pp. 4-14): Compute Coefficient b in 3x^2 - 7x + 2 = 0.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`-7`** — *Question 2 (Standard Form ax^2 + bx + c = 0 & Identifying Coefficients): Which value matches Coefficient b in 3x^2 - 7x + 2 = 0?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Rewrite quadratic equations in standard form and identify a, b, and c.`** — *Question 3 (Standard Form ax^2 + bx + c = 0 & Identifying Coefficients): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Standard Form ax^2 + bx + c = 0 & Identifying Coefficients): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`-7`** — *Question 5 (Standard Form ax^2 + bx + c = 0 & Identifying Coefficients Verification Check): Re-enter the exact verified value for Coefficient b in 3x^2 - 7x + 2 = 0.*

### G9 Term 2 · Slot 3/5 · `MAT9-T2-NA-W9` — Term 2 Module 3: Solving Quadratic Equations by Extracting Square Roots
- **Quiz / Activity Title:** `Assessment Quiz (3/5): Term 2 Module 3: Solving Quadratic Equations by Extracting Square Roots`
- **Concept Check Poll:** *In Solving Quadratic Equations by Extracting Square Roots, which statement best describes the core mathematical rule?* → Select any option (e.g., `Solve x^2 = k and (x - h)^2 = k by taking both positive and negative square roots.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`6`** — *Question 1 (Solving Quadratic Equations by Extracting Square Roots — Module 2 pp. 4-9): Compute Positive root of x^2 - 36 = 0.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`6`** — *Question 2 (Solving Quadratic Equations by Extracting Square Roots): Which value matches Positive root of x^2 - 36 = 0?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Solve x^2 = k and (x - h)^2 = k by taking both positive and negative square roots.`** — *Question 3 (Solving Quadratic Equations by Extracting Square Roots): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Solving Quadratic Equations by Extracting Square Roots): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`6`** — *Question 5 (Solving Quadratic Equations by Extracting Square Roots Verification Check): Re-enter the exact verified value for Positive root of x^2 - 36 = 0.*

### G9 Term 2 · Slot 4/5 · `MAT9-T2-NA-W9` — Term 2 Module 4: Zero-Product Property & Factoring Monic Quadratic Equations
- **Quiz / Activity Title:** `Assessment Quiz (4/5): Term 2 Module 4: Zero-Product Property & Factoring Monic Quadratic Equati`
- **Concept Check Poll:** *In Zero-Product Property & Factoring Monic Quadratic Equations, which statement best describes the core mathematical rule?* → Select any option (e.g., `Factor x^2 + bx + c = 0 and apply AB = 0 to find both roots.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`3`** — *Question 1 (Zero-Product Property & Factoring Monic Quadratic Equations — Module 2 pp. 10-15): Compute Larger root of x^2 - 5x + 6 = 0.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`3`** — *Question 2 (Zero-Product Property & Factoring Monic Quadratic Equations): Which value matches Larger root of x^2 - 5x + 6 = 0?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Factor x^2 + bx + c = 0 and apply AB = 0 to find both roots.`** — *Question 3 (Zero-Product Property & Factoring Monic Quadratic Equations): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Zero-Product Property & Factoring Monic Quadratic Equations): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3`** — *Question 5 (Zero-Product Property & Factoring Monic Quadratic Equations Verification Check): Re-enter the exact verified value for Larger root of x^2 - 5x + 6 = 0.*

### G9 Term 2 · Slot 5/5 · `MAT9-T2-NA-W9` — Term 2 Module 5: Area & Consecutive-Integer Word Problems Leading to Quadratics
- **Quiz / Activity Title:** `Assessment Quiz (5/5): Term 2 Module 5: Area & Consecutive-Integer Word Problems Leading to Quad`
- **Concept Check Poll:** *In Area & Consecutive-Integer Word Problems Leading to Quadratics, which statement best describes the core mathematical rule?* → Select any option (e.g., `Formulate and solve geometric area problems using factored quadratic equations.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`3`** — *Question 1 (Area & Consecutive-Integer Word Problems Leading to Quadratics — Module 2 pp. 16-18): Compute Positive root of x(x + 2) = 15.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`3`** — *Question 2 (Area & Consecutive-Integer Word Problems Leading to Quadratics): Which value matches Positive root of x(x + 2) = 15?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Formulate and solve geometric area problems using factored quadratic equations.`** — *Question 3 (Area & Consecutive-Integer Word Problems Leading to Quadratics): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Area & Consecutive-Integer Word Problems Leading to Quadratics): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`3`** — *Question 5 (Area & Consecutive-Integer Word Problems Leading to Quadratics Verification Check): Re-enter the exact verified value for Positive root of x(x + 2) = 15.*

### G9 Term 3 · Slot 1/5 · `MAT9-T3-MG-W6` — Term 3 Module 1: Right Triangle Trigonometric Ratios (SOH-CAH-TOA)
- **Quiz / Activity Title:** `DepEd SLM Assessment Quiz: Trigonometric Ratios (SOH-CAH-TOA)`
- **Concept Check Poll:** *In SOH-CAH-TOA, which ratio compares the Opposite leg to the Adjacent leg without using the hypotenuse?* → Select any option (e.g., `Tangent (tan = Opposite / Adjacent)`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Pythagorean Formula`** — *Choose the theorem relating the legs and hypotenuse of a right triangle.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`12/13`** — *Use SOH: sin(A) = Opposite / Hypotenuse.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`40/41`** — *Use CAH: cos(A) = Adjacent / Hypotenuse.*
  - **Problem 4:** **Step 1 [Type Answer]:** **`tan(A) = 3/4 = 0.75`** — *Use TOA relative to marked angle A: select ratio tan, enter Opposite = 3, Adjacent = 4, and value tan(A) = 0.75.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`15`** — *Step 1: Use the Pythagorean Theorem (17^2 = 8^2 + AC^2) to find the length of the adjacent leg AC.* | **Step 2 [Type Answer]:** **`15/17`** — *Step 2: Express cos(theta) = Adjacent / Hypotenuse in simplest fraction form.*

### G9 Term 3 · Slot 2/5 · `MAT9-T3-MG-W6` — Term 3 Module 2: Primary Trigonometric Ratios: Sine, Cosine & Tangent (SOH-CAH-TOA)
- **Quiz / Activity Title:** `Assessment Quiz (2/5): Term 3 Module 2: Primary Trigonometric Ratios: Sine, Cosine & Tangent (SO`
- **Concept Check Poll:** *In Primary Trigonometric Ratios: Sine, Cosine & Tangent (SOH-CAH-TOA), which statement best describes the core mathematical rule?* → Select any option (e.g., `Compute sin, cos, and tan in 3-4-5, 5-12-13, and 8-15-17 right triangles.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5/13`** — *Question 1 (Primary Trigonometric Ratios: Sine, Cosine & Tangent (SOH-CAH-TOA) — Module 1 pp. 4-11): Compute sin(A) when Opposite = 5 and Hypotenuse = 13.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5/13`** — *Question 2 (Primary Trigonometric Ratios: Sine, Cosine & Tangent (SOH-CAH-TOA)): Which value matches sin(A) when Opposite = 5 and Hypotenuse = 13?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compute sin, cos, and tan in 3-4-5, 5-12-13, and 8-15-17 right triangles.`** — *Question 3 (Primary Trigonometric Ratios: Sine, Cosine & Tangent (SOH-CAH-TOA)): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Primary Trigonometric Ratios: Sine, Cosine & Tangent (SOH-CAH-TOA)): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5/13`** — *Question 5 (Primary Trigonometric Ratios: Sine, Cosine & Tangent (SOH-CAH-TOA) Verification Check): Re-enter the exact verified value for sin(A) when Opposite = 5 and Hypotenuse = 13.*

### G9 Term 3 · Slot 3/5 · `MAT9-T3-MG-W6` — Term 3 Module 3: Reciprocal Ratios: Cosecant, Secant & Cotangent (CHO-SHA-CAO)
- **Quiz / Activity Title:** `Assessment Quiz (3/5): Term 3 Module 3: Reciprocal Ratios: Cosecant, Secant & Cotangent (CHO-SHA`
- **Concept Check Poll:** *In Reciprocal Ratios: Cosecant, Secant & Cotangent (CHO-SHA-CAO), which statement best describes the core mathematical rule?* → Select any option (e.g., `Compute csc, sec, and cot as reciprocals of sin, cos, and tan.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5/3`** — *Question 1 (Reciprocal Ratios: Cosecant, Secant & Cotangent (CHO-SHA-CAO) — Module 1 pp. 12-17): Compute sec(A) when cos(A) = 3/5.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5/3`** — *Question 2 (Reciprocal Ratios: Cosecant, Secant & Cotangent (CHO-SHA-CAO)): Which value matches sec(A) when cos(A) = 3/5?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compute csc, sec, and cot as reciprocals of sin, cos, and tan.`** — *Question 3 (Reciprocal Ratios: Cosecant, Secant & Cotangent (CHO-SHA-CAO)): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Reciprocal Ratios: Cosecant, Secant & Cotangent (CHO-SHA-CAO)): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5/3`** — *Question 5 (Reciprocal Ratios: Cosecant, Secant & Cotangent (CHO-SHA-CAO) Verification Check): Re-enter the exact verified value for sec(A) when cos(A) = 3/5.*

### G9 Term 3 · Slot 4/5 · `MAT9-T3-MG-W6` — Term 3 Module 4: Trigonometric Ratios of Special Angles (30°, 45°, 60°)
- **Quiz / Activity Title:** `Assessment Quiz (4/5): Term 3 Module 4: Trigonometric Ratios of Special Angles (30°, 45°, 60°)`
- **Concept Check Poll:** *In Trigonometric Ratios of Special Angles (30°, 45°, 60°), which statement best describes the core mathematical rule?* → Select any option (e.g., `Evaluate exact trigonometric expressions using 45°-45°-90° and 30°-60°-90° triangles.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`1`** — *Question 1 (Trigonometric Ratios of Special Angles (30°, 45°, 60°) — Module 2 pp. 4-15): Compute Exact value of tan(45°).*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`1`** — *Question 2 (Trigonometric Ratios of Special Angles (30°, 45°, 60°)): Which value matches Exact value of tan(45°)?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Evaluate exact trigonometric expressions using 45°-45°-90° and 30°-60°-90° triangles.`** — *Question 3 (Trigonometric Ratios of Special Angles (30°, 45°, 60°)): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Trigonometric Ratios of Special Angles (30°, 45°, 60°)): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`1`** — *Question 5 (Trigonometric Ratios of Special Angles (30°, 45°, 60°) Verification Check): Re-enter the exact verified value for Exact value of tan(45°).*

### G9 Term 3 · Slot 5/5 · `MAT9-T3-MG-W6` — Term 3 Module 5: Solving Right Triangles & Angles of Elevation and Depression
- **Quiz / Activity Title:** `Assessment Quiz (5/5): Term 3 Module 5: Solving Right Triangles & Angles of Elevation and Depres`
- **Concept Check Poll:** *In Solving Right Triangles & Angles of Elevation and Depression, which statement best describes the core mathematical rule?* → Select any option (e.g., `Apply trigonometric ratios to find unknown heights and distances in real-world elevation problems.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`20`** — *Question 1 (Solving Right Triangles & Angles of Elevation and Depression — Module 3 pp. 4-16): Compute Height of tree when distance is 20 m and tan(45°) = 1.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`20`** — *Question 2 (Solving Right Triangles & Angles of Elevation and Depression): Which value matches Height of tree when distance is 20 m and tan(45°) = 1?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Apply trigonometric ratios to find unknown heights and distances in real-world elevation problems.`** — *Question 3 (Solving Right Triangles & Angles of Elevation and Depression): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Solving Right Triangles & Angles of Elevation and Depression): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`20`** — *Question 5 (Solving Right Triangles & Angles of Elevation and Depression Verification Check): Re-enter the exact verified value for Height of tree when distance is 20 m and tan(45°) = 1.*

## Grade 10 Answer Key (`DEMO-G10`)

### G10 Term 1 · Slot 1/5 · `MAT10-T1-DP-W8` — Term 1 Module 1: Measures of Position (Quartiles, Deciles & Percentiles)
- **Quiz / Activity Title:** `DepEd SLM Assessment Quiz: Measures of Position`
- **Concept Check Poll:** *Before applying L = k(n + 1)/4 to find a quartile of raw ungrouped scores, what must you ALWAYS do first?* → Select any option (e.g., `Arrange all data values in ascending order from smallest to largest`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Percentile`** — *Choose the measure corresponding to 100 equal parts.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`50th percentile (P50)`** — *Match 2/4 of the distribution to the equivalent decile or percentile.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`6`** — *Order the 10 scores (3, 5, 6, 8, 9, 9, 9, 11, 14, 16) and locate L = (1/4)(10 + 1) = 2.75 (round up to 3rd position).*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Esmeralda scored higher than 99% of the examinees`** — *Interpret the meaning of the 99th percentile rank.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`2`** — *Step 1: Find the first quartile Q1 (located at position (1/4)(11 + 1) = 3rd value).* | **Step 2 [Type Answer]:** **`7`** — *Step 2: Read the third quartile Q3 from the box-and-whisker chart (located at position (3/4)(11 + 1) = 9th value).*

### G10 Term 1 · Slot 2/5 · `MAT10-T1-DP-W8` — Term 1 Module 2: Quartiles (Q1, Q2, Q3) & Interquartile Range of Ungrouped Data
- **Quiz / Activity Title:** `Assessment Quiz (2/5): Term 1 Module 2: Quartiles (Q1, Q2, Q3) & Interquartile Range of Ungroupe`
- **Concept Check Poll:** *In Quartiles (Q1, Q2, Q3) & Interquartile Range of Ungrouped Data, which statement best describes the core mathematical rule?* → Select any option (e.g., `Locate Q1, Q2, and Q3 using Mendenhall and Sincich rounding rules and compute IQR = Q3 - Q1.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`7`** — *Question 1 (Quartiles (Q1, Q2, Q3) & Interquartile Range of Ungrouped Data — Module 33 pp. 4-10): Compute IQR when Q1 = 4 and Q3 = 11.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`7`** — *Question 2 (Quartiles (Q1, Q2, Q3) & Interquartile Range of Ungrouped Data): Which value matches IQR when Q1 = 4 and Q3 = 11?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Locate Q1, Q2, and Q3 using Mendenhall and Sincich rounding rules and compute IQR = Q3 - Q1.`** — *Question 3 (Quartiles (Q1, Q2, Q3) & Interquartile Range of Ungrouped Data): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Quartiles (Q1, Q2, Q3) & Interquartile Range of Ungrouped Data): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`7`** — *Question 5 (Quartiles (Q1, Q2, Q3) & Interquartile Range of Ungrouped Data Verification Check): Re-enter the exact verified value for IQR when Q1 = 4 and Q3 = 11.*

### G10 Term 1 · Slot 3/5 · `MAT10-T1-DP-W8` — Term 1 Module 3: Deciles (D1-D9) of Ungrouped Data
- **Quiz / Activity Title:** `Assessment Quiz (3/5): Term 1 Module 3: Deciles (D1-D9) of Ungrouped Data`
- **Concept Check Poll:** *In Deciles (D1-D9) of Ungrouped Data, which statement best describes the core mathematical rule?* → Select any option (e.g., `Order observations and compute decile positions L = k(n + 1)/10.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5`** — *Question 1 (Deciles (D1-D9) of Ungrouped Data — Module 33 pp. 11-14): Compute Position of D5 when n = 9.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5`** — *Question 2 (Deciles (D1-D9) of Ungrouped Data): Which value matches Position of D5 when n = 9?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Order observations and compute decile positions L = k(n + 1)/10.`** — *Question 3 (Deciles (D1-D9) of Ungrouped Data): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Deciles (D1-D9) of Ungrouped Data): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5`** — *Question 5 (Deciles (D1-D9) of Ungrouped Data Verification Check): Re-enter the exact verified value for Position of D5 when n = 9.*

### G10 Term 1 · Slot 4/5 · `MAT10-T1-DP-W8` — Term 1 Module 4: Percentiles (P1-P99) & Percentile Rank Interpretation
- **Quiz / Activity Title:** `Assessment Quiz (4/5): Term 1 Module 4: Percentiles (P1-P99) & Percentile Rank Interpretation`
- **Concept Check Poll:** *In Percentiles (P1-P99) & Percentile Rank Interpretation, which statement best describes the core mathematical rule?* → Select any option (e.g., `Calculate percentiles L = k(n + 1)/100 and interpret NCAE and standardized test percentile ranks.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`50`** — *Question 1 (Percentiles (P1-P99) & Percentile Rank Interpretation — Module 33 pp. 15-18): Compute Equivalent percentile to Median Q2.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`50`** — *Question 2 (Percentiles (P1-P99) & Percentile Rank Interpretation): Which value matches Equivalent percentile to Median Q2?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Calculate percentiles L = k(n + 1)/100 and interpret NCAE and standardized test percentile ranks.`** — *Question 3 (Percentiles (P1-P99) & Percentile Rank Interpretation): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Percentiles (P1-P99) & Percentile Rank Interpretation): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`50`** — *Question 5 (Percentiles (P1-P99) & Percentile Rank Interpretation Verification Check): Re-enter the exact verified value for Equivalent percentile to Median Q2.*

### G10 Term 1 · Slot 5/5 · `MAT10-T1-DP-W8` — Term 1 Module 5: Box-and-Whisker Plots & Measures of Position in Grouped Tables
- **Quiz / Activity Title:** `Assessment Quiz (5/5): Term 1 Module 5: Box-and-Whisker Plots & Measures of Position in Grouped `
- **Concept Check Poll:** *In Box-and-Whisker Plots & Measures of Position in Grouped Tables, which statement best describes the core mathematical rule?* → Select any option (e.g., `Interpret five-number summaries [Min, Q1, Q2, Q3, Max] and cumulative frequency classes.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`28`** — *Question 1 (Box-and-Whisker Plots & Measures of Position in Grouped Tables — Module 34 pp. 4-16): Compute Range when Min = 12 and Max = 40.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`28`** — *Question 2 (Box-and-Whisker Plots & Measures of Position in Grouped Tables): Which value matches Range when Min = 12 and Max = 40?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Interpret five-number summaries [Min, Q1, Q2, Q3, Max] and cumulative frequency classes.`** — *Question 3 (Box-and-Whisker Plots & Measures of Position in Grouped Tables): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Box-and-Whisker Plots & Measures of Position in Grouped Tables): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`28`** — *Question 5 (Box-and-Whisker Plots & Measures of Position in Grouped Tables Verification Check): Re-enter the exact verified value for Range when Min = 12 and Max = 40.*

### G10 Term 2 · Slot 1/5 · `MAT10-T2-NA-W3` — Term 2 Module 1: Discriminant, Nature of Roots & Radical Equations
- **Quiz / Activity Title:** `DepEd SLM Assessment Quiz: Discriminant & Radical Equations`
- **Concept Check Poll:** *After isolating the square root in sqrt(5x + 4) + 6 = 4, you obtain sqrt(5x + 4) = -2. What can you conclude immediately?* → Select any option (e.g., `There is no real solution because a principal square root cannot equal a negative number (-2)`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`-16`** — *Evaluate b^2 - 4ac using a = 1, b = 2, and c = 5.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`Real, rational, and unequal`** — *Compute D = 9^2 - 4(4)(-13) = 81 + 208 = 289 = 17^2 and classify the roots.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`39`** — *Divide both sides by 2, square both sides, and solve for x.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`No real solution`** — *Isolate sqrt(5x + 4) on the left side and check whether a real root exists.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`49`** — *Step 1: Rewrite 5x^2 - 3x = 2 in standard form 5x^2 - 3x - 2 = 0 and compute D = (-3)^2 - 4(5)(-2).* | **Step 2 [Type Answer]:** **`3`** — *Step 2: In sqrt(5a + 1) + 2 = 6, subtract 2 to get sqrt(5a + 1) = 4, square both sides, and solve for a.*

### G10 Term 2 · Slot 2/5 · `MAT10-T2-NA-W3` — Term 2 Module 2: Computing the Discriminant D = b^2 - 4ac & Classifying Roots
- **Quiz / Activity Title:** `Assessment Quiz (2/5): Term 2 Module 2: Computing the Discriminant D = b^2 - 4ac & Classifying R`
- **Concept Check Poll:** *In Computing the Discriminant D = b^2 - 4ac & Classifying Roots, which statement best describes the core mathematical rule?* → Select any option (e.g., `Compute D = b^2 - 4ac and determine whether roots are real rational, real irrational, equal, or non-real.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`0`** — *Question 1 (Computing the Discriminant D = b^2 - 4ac & Classifying Roots — G9 Q1 Module 3 pp. 4-10 (SINAG Grade 10 Bridge)): Compute Discriminant of x^2 - 6x + 9 = 0.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`0`** — *Question 2 (Computing the Discriminant D = b^2 - 4ac & Classifying Roots): Which value matches Discriminant of x^2 - 6x + 9 = 0?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compute D = b^2 - 4ac and determine whether roots are real rational, real irrational, equal, or non-real.`** — *Question 3 (Computing the Discriminant D = b^2 - 4ac & Classifying Roots): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Computing the Discriminant D = b^2 - 4ac & Classifying Roots): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`0`** — *Question 5 (Computing the Discriminant D = b^2 - 4ac & Classifying Roots Verification Check): Re-enter the exact verified value for Discriminant of x^2 - 6x + 9 = 0.*

### G10 Term 2 · Slot 3/5 · `MAT10-T2-NA-W3` — Term 2 Module 3: Sum and Product of Roots (-b/a and c/a) & Reconstructing Quadratics
- **Quiz / Activity Title:** `Assessment Quiz (3/5): Term 2 Module 3: Sum and Product of Roots (-b/a and c/a) & Reconstructing`
- **Concept Check Poll:** *In Sum and Product of Roots (-b/a and c/a) & Reconstructing Quadratics, which statement best describes the core mathematical rule?* → Select any option (e.g., `Find the sum -b/a and product c/a of quadratic roots and form quadratic equations from given roots.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`8`** — *Question 1 (Sum and Product of Roots (-b/a and c/a) & Reconstructing Quadratics — G9 Q1 Module 4 pp. 4-14 (SINAG Grade 10 Bridge)): Compute Sum of roots of x^2 - 8x + 15 = 0.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`8`** — *Question 2 (Sum and Product of Roots (-b/a and c/a) & Reconstructing Quadratics): Which value matches Sum of roots of x^2 - 8x + 15 = 0?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Find the sum -b/a and product c/a of quadratic roots and form quadratic equations from given roots.`** — *Question 3 (Sum and Product of Roots (-b/a and c/a) & Reconstructing Quadratics): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Sum and Product of Roots (-b/a and c/a) & Reconstructing Quadratics): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`8`** — *Question 5 (Sum and Product of Roots (-b/a and c/a) & Reconstructing Quadratics Verification Check): Re-enter the exact verified value for Sum of roots of x^2 - 8x + 15 = 0.*

### G10 Term 2 · Slot 4/5 · `MAT10-T2-NA-W3` — Term 2 Module 4: Solving Radical Equations & Checking for Extraneous Solutions
- **Quiz / Activity Title:** `Assessment Quiz (4/5): Term 2 Module 4: Solving Radical Equations & Checking for Extraneous Solu`
- **Concept Check Poll:** *In Solving Radical Equations & Checking for Extraneous Solutions, which statement best describes the core mathematical rule?* → Select any option (e.g., `Isolate the radical, raise both sides to the index power, and verify roots in the original equation.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`13`** — *Question 1 (Solving Radical Equations & Checking for Extraneous Solutions — CO_Q2_Mathematics9_Module 9 pp. 5-12): Compute Solve sqrt(x + 3) = 4.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`13`** — *Question 2 (Solving Radical Equations & Checking for Extraneous Solutions): Which value matches Solve sqrt(x + 3) = 4?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Isolate the radical, raise both sides to the index power, and verify roots in the original equation.`** — *Question 3 (Solving Radical Equations & Checking for Extraneous Solutions): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Solving Radical Equations & Checking for Extraneous Solutions): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`13`** — *Question 5 (Solving Radical Equations & Checking for Extraneous Solutions Verification Check): Re-enter the exact verified value for Solve sqrt(x + 3) = 4.*

### G10 Term 2 · Slot 5/5 · `MAT10-T2-NA-W3` — Term 2 Module 5: Equations Reducible to Quadratics & Radical Word Problems
- **Quiz / Activity Title:** `Assessment Quiz (5/5): Term 2 Module 5: Equations Reducible to Quadratics & Radical Word Problem`
- **Concept Check Poll:** *In Equations Reducible to Quadratics & Radical Word Problems, which statement best describes the core mathematical rule?* → Select any option (e.g., `Solve quadratic-form equations and geometric/Pythagorean radical word problems.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`5`** — *Question 1 (Equations Reducible to Quadratics & Radical Word Problems — CO_Q2_Mathematics9_Module 9 pp. 13-17): Compute Solve sqrt(2x - 1) = 3.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`5`** — *Question 2 (Equations Reducible to Quadratics & Radical Word Problems): Which value matches Solve sqrt(2x - 1) = 3?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Solve quadratic-form equations and geometric/Pythagorean radical word problems.`** — *Question 3 (Equations Reducible to Quadratics & Radical Word Problems): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`SINAG adaptation based on DepEd material`** — *Question 4 (Equations Reducible to Quadratics & Radical Word Problems): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5`** — *Question 5 (Equations Reducible to Quadratics & Radical Word Problems Verification Check): Re-enter the exact verified value for Solve sqrt(2x - 1) = 3.*

### G10 Term 3 · Slot 1/5 · `MAT10-T3-DP-W2` — Term 3 Module 1: Probability of Mutually Exclusive & Independent Events
- **Quiz / Activity Title:** `DepEd SLM Assessment Quiz: Mutually Exclusive & Independent Events`
- **Concept Check Poll:** *When two cards are drawn one after another from a deck WITHOUT returning the first card, how are the two draws classified?* → Select any option (e.g., `Dependent events, because removing the first card changes the remaining deck from 52 to 51 cards`)
  - **Problem 1:** **Step 1 [Multiple Choice]:** Select **`Getting a number less than 3 or a multiple of 3`** — *Find the pair of outcome sets that have NO numbers in common.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`2/3`** — *List the prime numbers on a die {2, 3, 5}, combine with {4}, and divide by 6.*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`3/5`** — *Compute (7 + 5) / (8 + 7 + 5) and simplify.*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`1/4`** — *Multiply P(Tail) = 1/2 by P(prime on die) = 3/6.*
  - **Problem 5:** **Step 1 [Type Answer]:** **`5/8`** — *Step 1: What is the probability P(Green) of picking a green marble from the bag? Express in simplest fraction form.* | **Step 2 [Type Answer]:** **`5/16`** — *Step 2: Multiply P(Green) by P(Tail) = 1/2 to find P(Green and Tail) in simplest fraction form.*

### G10 Term 3 · Slot 2/5 · `MAT10-T3-DP-W2` — Term 3 Module 2: Sample Spaces, Union (A U B) & Intersection (A n B) of Events
- **Quiz / Activity Title:** `Assessment Quiz (2/5): Term 3 Module 2: Sample Spaces, Union (A U B) & Intersection (A n B) of E`
- **Concept Check Poll:** *In Sample Spaces, Union (A U B) & Intersection (A n B) of Events, which statement best describes the core mathematical rule?* → Select any option (e.g., `List sample space outcomes and identify union, intersection, and complement of events.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`6`** — *Question 1 (Sample Spaces, Union (A U B) & Intersection (A n B) of Events — Module 29 pp. 4-14): Compute Outcomes in rolling one fair die.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`6`** — *Question 2 (Sample Spaces, Union (A U B) & Intersection (A n B) of Events): Which value matches Outcomes in rolling one fair die?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`List sample space outcomes and identify union, intersection, and complement of events.`** — *Question 3 (Sample Spaces, Union (A U B) & Intersection (A n B) of Events): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Sample Spaces, Union (A U B) & Intersection (A n B) of Events): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`6`** — *Question 5 (Sample Spaces, Union (A U B) & Intersection (A n B) of Events Verification Check): Re-enter the exact verified value for Outcomes in rolling one fair die.*

### G10 Term 3 · Slot 3/5 · `MAT10-T3-DP-W2` — Term 3 Module 3: Mutually Exclusive vs. Inclusive Events: Addition Rule P(A U B)
- **Quiz / Activity Title:** `Assessment Quiz (3/5): Term 3 Module 3: Mutually Exclusive vs. Inclusive Events: Addition Rule P`
- **Concept Check Poll:** *In Mutually Exclusive vs. Inclusive Events: Addition Rule P(A U B), which statement best describes the core mathematical rule?* → Select any option (e.g., `Apply P(A U B) = P(A) + P(B) for disjoint events and subtract P(A n B) for overlapping events.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`1/3`** — *Question 1 (Mutually Exclusive vs. Inclusive Events: Addition Rule P(A U B) — Module 30 pp. 4-15): Compute P(2 or 5) on a fair 6-sided die in simplest fraction.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`1/3`** — *Question 2 (Mutually Exclusive vs. Inclusive Events: Addition Rule P(A U B)): Which value matches P(2 or 5) on a fair 6-sided die in simplest fraction?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Apply P(A U B) = P(A) + P(B) for disjoint events and subtract P(A n B) for overlapping events.`** — *Question 3 (Mutually Exclusive vs. Inclusive Events: Addition Rule P(A U B)): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Mutually Exclusive vs. Inclusive Events: Addition Rule P(A U B)): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`1/3`** — *Question 5 (Mutually Exclusive vs. Inclusive Events: Addition Rule P(A U B) Verification Check): Re-enter the exact verified value for P(2 or 5) on a fair 6-sided die in simplest fraction.*

### G10 Term 3 · Slot 4/5 · `MAT10-T3-DP-W2` — Term 3 Module 4: Independent Events & Multiplication Rule P(A and B) = P(A)P(B)
- **Quiz / Activity Title:** `Assessment Quiz (4/5): Term 3 Module 4: Independent Events & Multiplication Rule P(A and B) = P(`
- **Concept Check Poll:** *In Independent Events & Multiplication Rule P(A and B) = P(A)P(B), which statement best describes the core mathematical rule?* → Select any option (e.g., `Compute compound probabilities for independent experiments (with replacement, coins, and dice).`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`1/4`** — *Question 1 (Independent Events & Multiplication Rule P(A and B) = P(A)P(B) — Module 31 pp. 5-11): Compute P(Heads and Heads) on two fair coin tosses.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`1/4`** — *Question 2 (Independent Events & Multiplication Rule P(A and B) = P(A)P(B)): Which value matches P(Heads and Heads) on two fair coin tosses?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Compute compound probabilities for independent experiments (with replacement, coins, and dice).`** — *Question 3 (Independent Events & Multiplication Rule P(A and B) = P(A)P(B)): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Independent Events & Multiplication Rule P(A and B) = P(A)P(B)): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`1/4`** — *Question 5 (Independent Events & Multiplication Rule P(A and B) = P(A)P(B) Verification Check): Re-enter the exact verified value for P(Heads and Heads) on two fair coin tosses.*

### G10 Term 3 · Slot 5/5 · `MAT10-T3-DP-W2` — Term 3 Module 5: Dependent Events & Conditional Probability Without Replacement
- **Quiz / Activity Title:** `Assessment Quiz (5/5): Term 3 Module 5: Dependent Events & Conditional Probability Without Repla`
- **Concept Check Poll:** *In Dependent Events & Conditional Probability Without Replacement, which statement best describes the core mathematical rule?* → Select any option (e.g., `Adjust sample space denominators after each draw without replacement.`)
  - **Problem 1:** **Step 1 [Type Answer]:** **`51`** — *Question 1 (Dependent Events & Conditional Probability Without Replacement — Module 31 pp. 12-17): Compute Remaining cards after 1 card is drawn without replacement from 52.*
  - **Problem 2:** **Step 1 [Multiple Choice]:** Select **`51`** — *Question 2 (Dependent Events & Conditional Probability Without Replacement): Which value matches Remaining cards after 1 card is drawn without replacement from 52?*
  - **Problem 3:** **Step 1 [Multiple Choice]:** Select **`Adjust sample space denominators after each draw without replacement.`** — *Question 3 (Dependent Events & Conditional Probability Without Replacement): What is the primary learning objective of this module?*
  - **Problem 4:** **Step 1 [Multiple Choice]:** Select **`Official DepEd Self-Learning Module`** — *Question 4 (Dependent Events & Conditional Probability Without Replacement): How is this module's source material classified in SINAG?*
  - **Problem 5:** **Step 1 [Type Answer]:** **`51`** — *Question 5 (Dependent Events & Conditional Probability Without Replacement Verification Check): Re-enter the exact verified value for Remaining cards after 1 card is drawn without replacement from 52.*
