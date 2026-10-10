# SINAG platform review and analytics proposal

**Review date:** October 2, 2026 (UTC+8)
**Repository:** `Uto2/CapstoneSinag`
**Reviewed branch:** `sinagImprovementsTesting`
**Latest commit:** `2726902` — Review & Master remedial architecture, LaTeX rendering, Victory UI
**Assessment:** Substantial integrated prototype; additional integration, data integrity, and access-control work is needed before a school pilot.

## 1. What SINAG is trying to achieve

The manuscript describes SINAG as an intelligent adaptive learning engine for foundational numeracy mastery among Grade 7–10 students in Philippine public schools. Its purpose is to identify learning gaps, estimate mastery per mathematical skill, provide appropriate practice and remediation, and give teachers actionable classroom insights.

The intended curriculum covers Number and Algebra, Measurement and Geometry, and Data and Probability. Gamification supports participation; it does not establish learning effectiveness on its own. The important product question is whether a student can demonstrate improved independent performance on the skills they previously struggled with.

The manuscript's objectives and workflow are the intended specification. Repository code establishes what is implemented. Neither source alone demonstrates successful deployment, complete curriculum coverage, or measured learning improvement.

**Primary context reviewed:** `sinag_manuscript&files/sinag_text.txt`, especially objectives/scope, student/teacher/admin workflows, software specifications, and module descriptions; `FDD.drawio.png` and `Student.drawio.png` were inspected visually. The text extraction was used for manuscript content rather than a page-by-page visual review of `SINAG.pdf`. The available MATATAG PDF and module images remain useful curriculum references; their presence is not proof that their full contents have been indexed and published in the running database.

## 2. How the platform currently fits together

| Component | Responsibility | Current implementation |
|---|---|---|
| `sinag_student` | Student learning and gamification | Expo/React Native: Home, Library, Learning Path, lessons, scaffolded quizzes, results, ranks, profile, shop. Also contains a substantial teacher workspace. |
| `sinag_teacher` | Separate teacher application | Expo/React Native: login, classes, roster, curriculum and quest controls. Its analytics tab remains a placeholder. |
| `sinag_admin` | School administration | React/Vite: accounts, imports, question bank, skills, curriculum ingestion, mastery analytics and system dashboards. |
| `sinag_appadmin` | Application-level administration | Separate React/Vite portal with superuser login and school/admin onboarding capabilities. |
| `sinag_backend` | Shared API and learning services | Django/DRF, authentication, classes, learning content, BKT, AI generation/review, gamification and telemetry. |
| PostgreSQL configuration | Central persistence | Settings support local PostgreSQL or Supabase-hosted PostgreSQL. The live connection and deployed migration state were not checked. |
| Gemini integration | Embeddings and text generation | Generates curriculum-grounded lessons, hints and quiz drafts; availability was not tested against the live service. |

```mermaid
flowchart LR
    A[App Admin: schools and admin onboarding] --> B[School Admin: accounts and curriculum]
    B --> C[Teacher: class, modules and published items]
    C --> D[Student: lesson and scaffolded quest]
    D --> E[Backend answer validation]
    E --> F[Interaction records]
    F --> G[BKT mastery estimate]
    E --> H[XP and completion records]
    G --> I[Teacher and admin analytics]
    G -. remediation signal .-> J[AI review and remedial content]
    K[Indexed curriculum chunks] --> J
```

The dashed link represents a partly integrated workflow: the backend returns a remediation signal, but the student quiz currently uses its own end-of-quest failed-topic list rather than enforcing the full manuscript remediation loop.

## 3. The actual student learning journey

1. **Account and access.** Student self-registration is disabled. Administrators provision accounts. First-login password change, role routing, stored sessions and password reset have implementation and test coverage.
2. **Class enrollment.** Students join a class using an invite code. The current module library selects the most recent enrollment, so the main student view is effectively centered on one selected class even though multiple enrollments can exist.
3. **Module discovery.** Teachers create modules associated with skills. Published modules contain notes, AI lessons, activities, links and polls. Home recommends a module; Library lists modules; Learning Path presents the same curriculum as connected nodes.
4. **Unlocking.** The main library checks a module's unlock date and completion of its prerequisite module. Completion means all its published items have progress records. This is separate from BKT mastery.
5. **Learning.** Students read lesson content, open resources, answer polls or launch a linked quest. Lesson reading includes stored scroll position and math-text preprocessing.
6. **Assessment.** A quest contains problems, each with scaffolded steps. A student enters text or chooses an option. The quiz sends `step_id`, `answer` and `used_hint` to `/bkt/interaction/`.
7. **Validation and mastery.** The backend checks the answer against the step's regular expression, stores an interaction, updates the student's skill mastery estimate, and awards XP for the first correct completion of that step.
8. **Review & Master.** Incorrect responses display the expected answer and allow advancement. Failed topics are collected and passed to Victory. A remedial screen can request an AI lesson afterward. This differs from the manuscript's retry-until-correct and mandatory remedial-quest loop.
9. **Completion and rewards.** Victory can mark a linked lesson activity complete. Completing all published module items awards a 50-XP bonus and a module achievement. Shop purchases spend `current_xp`; rankings also use that balance.

### The BKT mechanism

`UserMastery` stores a separate record for each student and skill. Defaults are prior mastery 0.30, learning probability 0.10, slip probability 0.10 and guess probability 0.20. Each correct/incorrect observation updates the estimate through the standard posterior-plus-learning calculation implemented in `bkt_engine/utils.py`. The code marks a skill mastered at 0.95.

A direct numerical check of the current function produced **0.6927 → 0.9192 → 0.9828 → 0.9965 → 0.9993** for five consecutive correct observations starting from the defaults. This confirms the calculation executes; it does not validate the parameters against real learners. The endpoint accepts repeated observations on the same step, so repeated practice or request replay can also increase mastery. XP deduplication does not deduplicate mastery evidence.

The backend flags remediation after three consecutive failures or a mastery estimate below 0.40. `is_mastered` is set when the threshold is crossed and is not cleared when probability later falls. A consistent policy is needed for whether this means “ever mastered” or “currently mastered.”

## 4. Teacher, administrator and AI workflows

**Teachers** can manage classes, rosters, invite codes, term controls, curriculum modules, lesson items and quests. The teacher workspace inside `sinag_student` consumes class analytics and displays mastery data and struggling-skill indicators. The separate `sinag_teacher` app is less complete and shows “Analytics coming soon.” Maintaining both independently creates feature drift.

**School administrators** manage school accounts and content. The admin mastery screen consumes database-backed mastery estimates. Its green “Mastered” category starts at 80%, while the BKT engine uses 95%; those labels currently disagree.

**App administrators** use a separate superuser portal for higher-level onboarding. This is a more explicit role split than the manuscript's general administrator workflow.

**AI content** is retrieved from stored curriculum chunks and generated using Gemini. Current retrieval loads stored embeddings and performs cosine similarity in Python. It is not the FAISS implementation described in the manuscript. Teacher module AI drafts are saved as pending-review lesson items. Quiz templates have a separate review queue. There are also two approval implementations: the verification endpoint creates playable quest/problem/step records, while the teacher review-queue approval action primarily updates review status. These pathways need a single, tested publication contract.

The regular quiz path uses deterministic regex validation. An AI evaluation endpoint exists, but the reviewed student quiz does not call it. Do not describe every submitted answer as AI evaluated in a demonstration or manuscript revision.

## 5. Where SINAG currently stands

These are qualitative implementation statuses, not completion percentages.

| Area | Status | Practical meaning |
|---|---|---|
| Account provisioning and role-aware sessions | Implemented with meaningful test coverage | A strong foundation; live email and deployed authentication still require operational validation. |
| Classes, modules and lesson items | Substantially implemented | The main student curriculum is connected to teacher-created content; some alternate routes contain integration defects. |
| BKT calculation and interaction logging | Implemented | Real mastery estimates exist; evidence quality, replay protection and calibration remain unresolved. |
| Adaptive progression | Partial | Date/completion prerequisites exist; full term-plus-mastery enforcement and dynamic difficulty sequencing were not established. |
| RAG lessons, hints and drafts | Implemented integration | Requires indexed relevant content and a working AI service; no live retrieval-quality evaluation was performed. |
| Teacher analytics | Uneven | Richer in the teacher routes inside the student project; standalone teacher analytics is unfinished. |
| Student analytics | Prototype presentation | Fixed scores and topics currently appear in the analytics screen. |
| Offline support | Partial | Cached library/items and queued interaction requests exist; full offline quiz loading, grading and conflict-safe sync do not. |
| Gamification | Substantially implemented | XP, streaks, achievements, rankings and cosmetics are present, with accounting inconsistencies to resolve. |
| Operational analytics | Mixed real and placeholder data | Telemetry exists; several dashboard labels and calculations are misleading. |
| Curriculum completeness and learning effectiveness | Unverified | Requires database inventory, content audit, pilot measurements and assessment design. |
| Student UI | Recently refined locally | Learning screens and bottom navigation now follow Home's visual style. Those edits remain uncommitted. |

**Current stage:** SINAG has progressed beyond isolated mockups into an integrated prototype. The next milestone should be a reliable, measurable end-to-end pilot flow, rather than more screen coverage.

## 6. Findings that matter most

| Priority | Finding and evidence | Impact and recommended action |
|---|---|---|
| Before pilot | Student analytics hardcodes 90%, 18/20, +150 XP and topic mastery values (`quest/analytics.tsx`). Victory's backend also returns a fixed 150 XP (`api/views.py`, `victory_stats`). | Students can see results unrelated to their attempt. Build a server-backed attempt summary and show unavailable data honestly. |
| Before pilot | Quest assignment queries `Enrollment.objects.filter(classroom=...)`, and the student module viewset requests `classroom_id`; the model field is `enrolled_class`. | Both invalid field names were confirmed to raise `FieldError` while constructing queries, without executing a database query. Quest assignment saves the quest before the invalid enrollment query, so a partial state change is possible. Fix names and make assignment atomic. |
| Before pilot | Main module locking checks dates and prerequisite item completion, while direct quest/interaction routes do not establish the manuscript's double-lock policy. | Students may finish or access content without demonstrating prerequisite mastery. Enforce one server-side access policy for library, detail, interaction and completion endpoints. |
| Before pilot | BKT submission fetches a step by ID without checking class enrollment, publication or unlock state; polls also lack an enrollment check. Module/item viewsets expose standard mutations with only authenticated permissions and student-visible querysets. | Add explicit role and object permissions. The mutation concern is based on code inspection and needs targeted permission tests; it was not exploited against live data. |
| Before pilot | Admin mastery analytics queries all students despite accepting ordinary school admins. | The endpoint lacks school filtering. Enforce tenant scope and test cross-school isolation for every analytics endpoint. |
| Before pilot | Offline `{offline: true}` leaves `isCorrect` false and enters the incorrect-answer path; a thrown submission error is instead treated as correct. | Network failure changes apparent correctness. Use a separate pending-validation state and reconcile after sync. Never classify service errors as learning evidence. |
| Before pilot | Offline cache and queue keys are global rather than student-scoped. Queue replay has no server-recognized event ID, synchronization lock, or original observation timestamp contract. | Account switching and replay/concurrent queue operations can compromise data attribution and duplicate mastery updates. Partition storage and add an idempotent sync protocol. |
| High | Teacher homework analytics reads completed `QuestProgress`, but no completion-writing path was found in the reviewed gameplay flow; lesson-item completion is a separate record. | Homework completion can remain misleading. Define and implement one server-confirmed quest completion event. |
| High | Review queue approval and verification approval have different publication effects. | An “approved” quiz may not become playable through the route the teacher UI uses. Consolidate approval and publication, including re-approval behavior. |
| High | Remedial UI contains fallback factoring content and fixed GCF examples; returned `needs_remedial` is not used to drive the quiz flow. | Remediation is not consistently specific to the diagnosed gap. Link remediation to skill, failed step and attempt; validate outcomes afterward. |
| High | XP is both spendable balance and leaderboard score. | Buying a cosmetic can reduce rank despite unchanged learning achievement. Separate lifetime earned XP from spendable reward balance. |
| High | Admin “DAU history” counts users by their latest login date. “RAG queries today” counts answer interactions. Health returns fixed CPU/healthy status and approximate cost/rate values. | These are not defensible historical activity or service-health metrics. Use event-based activity, AI telemetry and actual service checks. |
| High | README contains credential-like database and SMTP values. | Remove secrets from documentation/history as appropriate and rotate any real exposed credentials. No credential values are reproduced in this report. |

Additional data-quality concerns: absent teacher mastery records are displayed as a 0.30 estimate rather than explicitly “not assessed”; the admin screen treats 80% as mastered; hint use is recorded but does not change the BKT observation model; answer display values are sent to clients before submission; and a completed poll creates a progress record before the separate completion endpoint checks the final module bonus, which can bypass that reward path. These deserve explicit policy and regression tests.

## 7. Proposed analytics: what SINAG should measure

### Student: “My learning progress”

The screen should answer: **What did I demonstrate, where do I need practice, and what should I do next?** Keep the current warm visual style, but populate every card from the recorded attempt.

| Metric | Definition | Data readiness |
|---|---|---|
| Attempt accuracy | Correct first submissions / graded first submissions in this attempt | Requires attempt boundaries and ordering; current interactions alone cannot reliably isolate an attempt. |
| Independent accuracy | Correct first submissions without a hint / first submissions without a hint | `used_hint` exists, but the UI must associate it with the correct step and attempt. |
| Skills practiced | Distinct skills with graded steps in the attempt | Existing skill relations support this after attempt attribution. |
| Mastery movement | Skill mastery estimate at attempt end minus estimate at start | Requires persisted before/after snapshots. Label as estimated mastery, not an exam grade. |
| XP earned | Server-recorded reward events for this attempt | Requires reward ledger; do not infer from current balance. |
| Review priorities | Skills with weak estimates or repeated first-attempt errors, with supporting examples | Existing observations support an initial rules-based version; maintain “not assessed” status. |
| Next action | Teacher-approved practice or remediation linked to the specific skill | Requires a recommendation/publication contract. |
| Sync status | Confirmed results versus pending offline submissions | Requires event IDs and reconciliation state. |

Suggested order: attempt summary, skills practiced, mastery changes, needs-practice cards, recommended next lesson, then rewards. Use “3 of 5 steps correct without hints” alongside a mastery estimate so students can distinguish observed performance from model output.

### Teacher: “Class learning insights”

Prioritize a student-by-skill heatmap with drill-down into recent evidence. Use a shared status scheme: **Not assessed**, **Needs support** (<0.40), **Developing** (0.40–<0.95), **Mastered** (>=0.95), with a separate stale-data flag. This is a proposed product policy aligned with existing engine thresholds, not a validated educational classification.

Show class coverage, common weak skills, independent accuracy, module completion, overdue assignments, last learning activity, and remediation outcomes. Separate **engagement risk** from **learning difficulty**: a low login streak does not establish a mathematical misconception. Show observation count and last sync time, and provide transparent reasons for intervention recommendations.

A teacher should be able to select a weak-skill cell, see first-attempt errors and hint usage, assign approved practice, and later compare performance on new questions for that skill.

### School and app administration

School dashboards should show their own adoption funnel, active-learning users, content coverage, student progress, and pending teacher review. App-level dashboards can show platform aggregates with appropriate authorization. Operational measures should include AI request count and success rate, p50/p95 latency, review backlog, indexed-content coverage, pending offline events and oldest queue age. AI cost must come from a maintained pricing/configuration source and actual usage records, not a fixed dashboard estimate.

### Research and capstone evaluation

The manuscript includes needs-assessment surveys and proposes pre/post assessments. Interest in the concept does not demonstrate improved numeracy. Measure matched pre/post performance on equivalent held-out items, independent transfer performance, remediation completion and subsequent improvement, usability, and offline reliability. Report sample size, missing data, assessment conditions and school population. Evaluate BKT predictions on later responses using calibration and prediction-error measures; the default parameters and 95% threshold are hypotheses to evaluate, not proof of diagnostic accuracy.

Do not convert BKT probability directly into an official grade. An E-Class Record export requires a reviewed assessment and grading policy; the reviewed code did not establish the manuscript's official export workflow.

## 8. Data needed for trustworthy analytics

The current models are a useful base but need stronger event attribution.

| Proposed record | Required information |
|---|---|
| Quest attempt | Student, school/class, quest, start/end, completion state and submitted item link |
| Interaction event | Unique client event ID, attempt ID, step, submission sequence, original observation time, server receipt time, hint use and grading state |
| Mastery update | Skill, prior/posterior probability, source interaction, parameter version and evidence count |
| Reward ledger | Earned/spent amount, reason, related attempt/item and unique reward key |
| Remediation assignment | Trigger skill/step, teacher-approved content, assigned/completed times and subsequent assessment |
| AI request/review | Endpoint, model/config version, retrieval document IDs/scores, latency, usage, success and reviewer/publication state |
| Learning activity event | Login and learning actions recorded over time, rather than only overwriting latest-login fields |

Existing interaction correctness and hint flags support aggregate counts now. Reliable attempt scores, historic mastery curves, time-on-task, offline freshness and reward reconciliation require additional recording. Analytics API responses should include their time window, scope, denominator, data freshness and missing-data state.

## 9. Recommended implementation sequence

1. **Make the pilot flow correct.** Repair enrollment-field errors; enforce role, school, publication and unlock permissions; make assignment/completion/rewards transactional and idempotent; reconcile `QuestProgress` with lesson-item progress.
2. **Make results truthful.** Add attempt IDs and result aggregation; replace fixed student analytics and Victory rewards; align mastery labels; distinguish pending/offline from graded results.
3. **Complete one teacher experience.** Choose the canonical teacher app, connect its analytics, consolidate AI approval/publication and share common functionality to avoid drift.
4. **Make offline processing reliable.** Add user-scoped caches, downloaded quest content, original event timestamps, queue concurrency protection, idempotent replay and a visible sync state. Decide whether grading remains server-side or a defined offline validator is required.
5. **Close the adaptive loop.** Use observed skill gaps to assign approved practice, measure subsequent independent responses, and enforce mastery progression consistently.
6. **Validate with a controlled pilot.** Inventory all Grade 7–10 content and indexed sources, assess answer patterns and AI grounding, run cross-role/offline scenarios, then collect learner outcomes and usability feedback.

The first analytics milestone should be a real quest report for a single student and attempt. It forces the platform to resolve assessment, reward and completion consistency before larger dashboards depend on those records.

## 10. Verification performed and limits

- Parsed **104 backend Python files** successfully for syntax.
- Ran the existing Django tests for `api`, `admin_engine` and `sinag_core`: **39 tests passed**. The run used an isolated in-memory SQLite database and an in-memory email backend; it did not modify the cloud database or send live email.
- Ran the standalone teacher TypeScript check: **passed**.
- Checked BKT's numerical progression directly without database access.
- Earlier in this chat, the updated student project passed TypeScript and a production web export. The later navigation edit also passed TypeScript.

The existing tests primarily cover accounts, sessions, school scoping in selected routes, rankings, profile cosmetics, streaks, RAG context guards and demo seeding. Passing them does not cover the newly identified gameplay/assignment/offline/analytics gaps. Some root-level manual test scripts still submit the older `is_correct` payload instead of `answer`; they should not be treated as current API regression coverage.

This was a source review and isolated verification, not a live production audit. No measured student outcomes, database population counts, live AI quality/availability, deployed migration state, end-to-end device session, real concurrency behavior or complete curriculum mapping were established. No functional code changes were made as part of this review.

## 11. Evidence map

| Topic | Repository evidence |
|---|---|
| Objectives, scope, manuscript workflow | [SINAG text](<D:/Sinag/sinag_manuscript&files/sinag_text.txt>), lines 351–415 and 1463–1525 |
| Intended modules and flow | [Functional decomposition](<D:/Sinag/sinag_manuscript&files/FDD.drawio.png>), [Student flow](<D:/Sinag/sinag_manuscript&files/Student.drawio.png>) |
| Learning/content/mastery/event models | [Core models](<D:/Sinag/sinag_backend/sinag_core/models.py>), especially `LessonModule`, `LessonItemProgress`, `QuestProgress`, `UserMastery`, `Interaction` |
| Class analytics and assignment | [API views](<D:/Sinag/sinag_backend/api/views.py>), `analytics` at line 434 and `assign_quest` at line 525 |
| Library locks and completion | [API views](<D:/Sinag/sinag_backend/api/views.py>), `MyLessonModulesView` at line 1064, completion at line 1162 and polls at line 1232 |
| Answer validation and BKT | [BKT endpoint](<D:/Sinag/sinag_backend/bkt_engine/views.py>), [BKT calculation](<D:/Sinag/sinag_backend/bkt_engine/utils.py>) |
| Student quiz/results/remediation | [Quiz](<D:/Sinag/sinag_student/src/app/quest/quiz.tsx>), [Analytics](<D:/Sinag/sinag_student/src/app/quest/analytics.tsx>), [Victory](<D:/Sinag/sinag_student/src/app/quest/victory.tsx>), [Remediation](<D:/Sinag/sinag_student/src/app/quest/remedial-sandbox.tsx>) |
| Offline cache and replay | [Student API](<D:/Sinag/sinag_student/src/lib/api.ts>), [Offline queue](<D:/Sinag/sinag_student/src/lib/offlineSync.ts>) |
| AI retrieval/generation/publication | [RAG functions](<D:/Sinag/sinag_backend/rag_engine/utils.py>), [RAG endpoints](<D:/Sinag/sinag_backend/rag_engine/views.py>), [Verification](<D:/Sinag/sinag_backend/verification_engine/views.py>) |
| Teacher feature drift | [Embedded teacher workspace](<D:/Sinag/sinag_student/src/app/teacher/class/[classId].tsx>), [Standalone teacher workspace](<D:/Sinag/sinag_teacher/src/app/class/[classId].tsx>) |
| Admin metrics and scoping | [Admin backend](<D:/Sinag/sinag_backend/admin_engine/views.py>), [Mastery dashboard](<D:/Sinag/sinag_admin/src/pages/AnalyticsPage.jsx>), [Admin dashboard](<D:/Sinag/sinag_admin/src/pages/DashboardPage.jsx>) |
