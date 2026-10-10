# SINAG prioritized coding roadmap

**Prepared:** October 2, 2026
**Basis:** [Platform review](D:/Sinag/output/SINAG_Platform_Review_2026-10-02.md), repository inspection and manuscript context.
**Purpose:** An implementation plan; the work below is proposed, not already completed.

## 1. Priority and release policy

| Priority | Meaning | Examples |
|---|---|---|
| P0 — Critical | Compromises access, records, grading, or an essential workflow | Cross-school data exposure, student content mutation, assignment failure, treating a request error as correct |
| P1 — High | Prevents a reliable learning loop or produces misleading outcomes | Missing attempt records, fabricated results, incomplete mastery gates, duplicate replay, disconnected homework completion |
| P2 — Medium | Improves teaching, operation and usability once the foundations work | Unified teacher analytics, content coverage reports, robust admin monitoring |
| P3 — Later | Polish and optional scale/expansion | Animation refinement, advanced recommendation models, vector-search scaling, additional devices/features |

**Coding order:** Phase 0 → Phase 1 → Phase 2 → Phase 3 → Phase 4 → Phase 5 → Phase 6 → Phase 7 → Phase 8 → Phase 9.

Phase numbers indicate dependency order, not equal effort. Each phase should finish with a working demonstration, meaningful regression checks and documented behavior. Security and correctness defects discovered later take priority over that phase's planned feature work. Do not assign a completion percentage or a calendar deadline until the chosen flow and task sizes are agreed.

**Pilot gate:** Phases 0–6 must pass their acceptance criteria, the teacher workflow selected for the pilot must work, required content must be audited, and Phase 8's pilot checks must be completed. Advanced dashboards and visual extras need not delay a limited pilot if essential teacher supervision is already available.

## 2. Proposed target learning flow

1. School provisions account → user changes temporary password → role and school access are verified.
2. Student joins/selects an enrolled class → sees published, teacher-released curriculum for that class.
3. Student studies a lesson → launches an available assessment/practice quest.
4. Backend checks enrollment, publication, release conditions and applicable prerequisite mastery → creates or resumes an attempt.
5. Student submits a step with an attempt ID and unique event ID → backend validates and records the answer once.
6. Confirmed grading updates eligible mastery evidence and awards eligible rewards once. Offline submissions remain **pending validation**.
7. Attempt finalization updates the linked activity and assignment status through one service → results show actual performance and recommendations.
8. Weak-skill evidence creates a review recommendation or remediation assignment → student practices approved material → new independent questions measure improvement.
9. Teacher sees confirmed observations, completion, missing evidence and sync freshness → can intervene.

**Keep these concepts separate:** reading completion, assessment submission, skill mastery, reward balance and assignment status. One should not silently stand in for another. A student may submit an assessment without mastering its skills; the result should say so accurately.

### Decisions to record before building the dependent phases

| Decision | Recommended starting policy | Why it matters |
|---|---|---|
| Canonical teacher experience | Use the richer embedded teacher workspace for the first integrated pilot; share its domain/API logic, then bring the standalone app to parity | Avoid blocking the pilot on two independently implemented interfaces. This is a recommendation, not an approved migration or deletion. |
| Assessment versus practice | Assessment records first submissions and gives review afterward; practice permits retries and worked examples | Avoid counting answer copying or retries as independent evidence. |
| Progression | Teacher term/date release governs availability; dependent assessed quests additionally require prerequisite mastery or an explicit teacher override | Replace the inconsistent mixture of completion locks and mastery claims. |
| Initial skill assessment | Allow an initial/root-skill assessment before mastery is known | Prevent prerequisite rules from blocking all first-time learners. |
| Offline grading | First deliver downloaded practice plus pending server validation; decide separately whether immediate local grading is required | A correct/incorrect result cannot be inferred from network failure. This does not satisfy a claim of fully offline BKT. |
| Remediation | Recommend or assign teacher-approved practice based on documented skill evidence; gate dependent mastery progression, not every screen | Support struggling students without an endless mandatory-loop deadlock. |
| Mastered status | Derive current estimated mastery from probability and label missing evidence separately; retain historical threshold crossings as separate achievements | Resolve the sticky mastered flag and dashboard disagreement. |
| Rewards and ranks | Rank by lifetime earned XP; use a separate spendable balance for cosmetics | Purchases should not reduce learning achievement. |
| Assessment grading | Deterministic validation for supported answer forms; ambiguous/unavailable grading stays unresolved | Avoid granting credit on AI or network failures. BKT probability is not an official exam grade. |

These decisions should be aligned with the capstone manuscript. Do not silently change pedagogy while fixing a technical defect.

## 3. Phase 0 — Close access and integrity risks

**Priority:** P0. **Dependency:** None. **Deliverable:** Protected API boundaries and honest error states.

Tasks:

- Apply explicit teacher-only permissions to curriculum creation, editing, deletion, publishing and reordering. Keep student lesson/item access read-only. Cover standard viewset actions as well as custom actions.
- Scope ordinary school-admin mastery analytics to the admin's school; keep any platform aggregates restricted to the appropriate app-admin role.
- Validate enrollment, class ownership, published state and current release rules for step submissions, hints, polls, resource completion and activity completion. Resolve content through the student's authorized assignment/module context rather than accepting an arbitrary step UUID.
- Remove the quiz fallback that treats a thrown submission error as a correct answer. Distinguish grading errors from pending offline submissions. Never show a fabricated quiz as ordinary curriculum when loading fails.
- Stop presenting hardcoded scores/rewards as confirmed results while the real report is being built. Use unavailable/pending states during the transition.
- Remove credential-like values from README; rotate any actual exposed secrets and review history exposure. Never copy secrets into reports or test fixtures.
- Separate per-user offline cache/queue storage immediately. On logout/account switch, prevent the next user from replaying another user's submissions; retain or discard unsynced work under an explicit user-scoped policy.

**Acceptance:** Students cannot mutate learning content; teachers and school admins cannot access another school's protected records; unauthorized step/poll submissions are rejected; an API failure never awards credit; account switching cannot attribute another student's queued work to the new session.

**Tests:** Cross-role mutation matrix, cross-school analytics, unenrolled/published/unpublished step access, poll access, error-versus-pending frontend behavior and user-scoped storage.

**Primary files:** `api/views.py`, `bkt_engine/views.py`, `rag_engine/views.py`, `admin_engine/views.py`, student `quiz.tsx`, `api.ts`, `offlineSync.ts`.

## 4. Phase 1 — Repair broken assignments and completion

**Priority:** P0/P1. **Dependency:** Phase 0. **Deliverable:** One reliable assignment-to-submission flow.

Tasks:

- Replace invalid `classroom`/`classroom_id` enrollment queries with the actual `enrolled_class` relation. Query construction already confirmed the invalid names raise `FieldError`.
- Make assignment atomic: failed roster/progress creation must not leave the quest partly assigned.
- Audit the assignment lifecycle for adding students later, removing students, unassignment, due dates and assignment of the same content to multiple classes.
- Define the interim completion contract. An activity can be submitted with incorrect answers; skill mastery remains a separate outcome. Server validation must establish what was submitted before completion is accepted.
- Connect quest submission to `QuestProgress`, linked activity progress and teacher homework statistics. Do not let the Victory screen alone establish completion.
- Route polls and ordinary items through a shared module-completion check; ensure completing a poll as the last item still triggers the module reward exactly once.
- Make item completion and module rewards transaction-safe under retries and simultaneous requests. Use durable uniqueness for the reward, not only a pre-transaction existence check.
- Ensure the lesson/resource “complete” button records participation only; it must not imply mathematical mastery.

**Acceptance:** A teacher can assign content, every enrolled student can submit it, and homework/module progress agrees across student and teacher screens. Duplicate completion does not duplicate XP/badges. A failed assignment leaves no partial changes.

**Tests:** Assignment rollback, newly enrolled student, last-item poll, repeated/concurrent completion, unassignment, due-date behavior and student completion reflected in teacher analytics. Introduce attempt-aware finalization in Phase 2 rather than creating a second permanent completion system.

## 5. Phase 2 — Build the assessment and reward data foundation

**Priority:** P1. **Dependency:** Phase 1. **Deliverable:** Auditable attempts, events and reward accounting.

Tasks:

- Introduce `QuestAssignment` or an equivalent class-content association so assigning shared content does not mutate the reusable quest into a single-class resource.
- Introduce `QuestAttempt`: student, authorized class/assignment, quest, linked item, content version, start/end and explicit lifecycle state.
- Add unique submission event IDs and attempt attribution to interaction records; record original occurrence time and server receipt time. Keep first submission, later retry and duplicate transport distinguishable.
- Add a server-side attempt finalizer. It validates required steps and produces submitted/awaiting-validation/finalized states, then updates assignment/activity records atomically.
- Persist mastery before/after values and the parameter/evidence policy version for each eligible observation.
- Add a reward ledger with unique source keys. Separate lifetime earned XP and spendable balance; migrate shop/rank reads and writes to their intended values.
- Associate hints with a student, attempt and step. Avoid treating a hint from an earlier step as assistance on the next step.
- Define assessment timer behavior. The current timer reaching zero does not establish expiry/submission; implement authoritative deadlines for assessments and a clear untimed practice policy.
- Consolidate first-attempt accuracy, assisted accuracy and earned rewards in shared backend aggregation services.

**Migration policy:** Use additive schema changes first. Preserve existing content/progress and current balances. Historic `current_xp` cannot reconstruct lifetime earnings after spending; record an opening balance with documented uncertainty rather than inventing historical rewards. Keep legacy interactions as legacy/unattributed evidence until a defensible migration is possible. Do not manufacture past attempt scores.

**Acceptance:** Every new answer belongs to an authorized attempt; submitting the same event twice creates one observation/reward; results can be regenerated from stored records; a purchase reduces spendable balance without reducing lifetime rank.

**Tests:** Duplicate event IDs, mismatched student/attempt/step, parallel submissions, hint attribution, repeat attempts, timer expiry, finalization retries and reward migration invariants. Use PostgreSQL to validate concurrency-sensitive behavior in addition to isolated unit tests.

## 6. Phase 3 — Correct progression and answer flow

**Priority:** P1. **Dependency:** Phase 2 and recorded pedagogy decisions. **Deliverable:** Consistent access and assessment behavior.

Tasks:

- Create one server-side availability policy used by module summaries, detail loading, quest launch, interactions and finalization. Return a stable reason such as term locked, scheduled release, prerequisite not mastered or unpublished.
- Define prerequisite skills and validate the graph against cycles/missing references. Avoid requiring mastery of the skill currently being initially assessed.
- Allow controlled teacher overrides with a recorded reason; do not implement frontend-only unlocks.
- Split assessment and practice behavior. Practice can retry; assessment preserves first-response evidence and shows worked answers at the appropriate review stage.
- Stop sending answer-revealing fields before they are needed in assessed mode. Provide post-submission feedback through a scoped response.
- Normalize supported numeric/text answer forms and test equivalent answers. Retain validated patterns for existing content; reject unsafe/invalid patterns. Do not introduce unrestricted symbolic evaluation as a shortcut.
- Make mastery status and thresholds consistent across the engine and dashboards; show “not assessed” for missing records.
- Define evidence eligibility so replay, repeated memorized answers and heavily assisted steps do not silently count as independent mastery evidence. Version this policy and later evaluate its educational validity.
- Explain locking and next actions in the UI. Completion should say “submitted” or “completed”; reserve “mastered” for its defined criterion.

**Acceptance:** A locked quest cannot be bypassed through a direct API request; legitimate first-time learning remains accessible; grades depend on answer evidence, not connectivity; students receive a clear reason and next action when progression is blocked.

**Tests:** Release dates, term locks, prerequisite outcomes, teacher overrides, graph validation, direct-link/API bypass, assessment/practice feedback timing, numeric equivalence and repeated-evidence rules.

## 7. Phase 4 — Replace example analytics with real reports

**Priority:** P1. **Dependency:** Phases 2–3. **Deliverable:** A truthful student attempt report and shared analytics definitions.

Tasks:

- Build a scoped attempt-results endpoint returning the attempt identity, state, graded-step count, first-attempt accuracy, independent accuracy, actual XP earned, skill observations and mastery changes.
- Pass attempt identity through Quiz → Victory → Analytics; refresh/reopening must reproduce the same recorded result.
- Replace hardcoded 90%, 18/20, topic mastery, badge claims and 150 XP. Only show a newly unlocked badge when its actual award event belongs to this result.
- Show pending offline observations separately and avoid mixing them into confirmed accuracy or mastery.
- Provide skill-specific “needs practice” cards with the evidence and an authorized next action. Do not infer detailed misconceptions from a generic incorrect flag alone.
- Standardize aggregate denominators, scopes, time windows, data timestamps and missing-data values. Publish these definitions for teacher/admin reuse.

**Acceptance:** Two students with different attempts receive different, accurate results. Reloading preserves them. A zero-question/partially graded attempt has an honest empty/pending state. Reported XP reconciles with the ledger.

**Tests:** Multi-student isolation, mixed correct/incorrect/hinted steps, zero denominators, partial sync, result regeneration, mastery snapshots and actual achievement attribution.

## 8. Phase 5 — Make offline learning and synchronization reliable

Local implementation and automated/browser verification completed on 2026-10-03. Earlier phase reports are consolidated in [current status](SINAG_Current_Status.md). Physical Android airplane-mode and cold-restart checks remain before pilot rollout; grading and BKT remain server-authoritative.

**Priority:** P1. **Dependency:** Phase 2 event contracts and Phase 4 pending-result handling. **Deliverable:** Recoverable offline work with reliable reconciliation.

Tasks:

- Download authorized lesson/quest content and required diagrams for explicit offline availability. Current caching of library/items does not establish complete offline quiz support.
- Choose durable storage appropriate to the agreed offline scope. AsyncStorage may support a limited queue; adopting SQLite should follow a clear need and migration design, not only the manuscript's name choice.
- Serialize queue writes and run one sync worker per user. Process events in a defined order; make server handling idempotent.
- Preserve new events created during a sync, stop on session changes, retain recoverable failures and surface permanent validation failures. Do not silently drop all 4xx failures.
- Associate events with content version and occurrence time. Define what happens if content is withdrawn or release/assignment state changes before reconnection.
- Distinguish local saved, syncing, confirmed and needs-attention states. Queued answers should never trigger an “incorrect” alert merely because they are queued.
- Reconcile result, completion and rewards after successful sync. Make app restart, connectivity flapping and retry safe.
- If immediate offline grading/BKT is a requirement, implement and test it as a separately versioned capability with an explicit server reconciliation policy; otherwise revise the manuscript to match pending server validation.

**Acceptance:** A downloaded activity survives airplane mode and app restart, syncs without duplicate observations/rewards, and produces the same authoritative result as the equivalent online event sequence under the documented policy.

**Tests:** Restart, simultaneous queue writes, repeated sync, token expiry, account switch, 4xx/5xx errors, interrupted finalization, reordered requests, changed content and expired assignment conditions.

## 9. Phase 6 — Complete AI publication and remediation

**Priority:** P1. **Dependency:** Phases 2–5. **Deliverable:** Approved practice connected to an observed learning gap.

Tasks:

- Consolidate module drafts, template review and verification publication around shared services and explicit draft → pending → approved/published or rejected states.
- Validate AI payloads, step answers/patterns, skill alignment, diagram data and reviewer authorization before publishing. Reject missing-answer/default-match-all assessment steps.
- Make approval atomic and idempotent so retry cannot publish duplicate quests/problems. Restrict the review queue to authorized school/class content or a clearly defined shared-content reviewer role.
- Record source curriculum IDs, retrieval scores and generation/configuration version. Filter retrieval appropriately by grade/domain and evaluate relevance on representative topics.
- Drive remediation from recorded attempt/skill evidence. Remove unrelated hardcoded factoring/GCF content from ordinary production flows; make generation failures visible and offer approved fallback content for the same skill.
- Add a remediation assignment/completion record and a later assessment with new questions. Reading generated text alone is not evidence that the gap is resolved.
- Give teachers control over high-impact generated assessments. Student hints and on-demand explanations need a defined content/safety policy, but not every low-impact explanation must wait on a manual review queue.

**Acceptance:** Teacher approval makes one usable, authorized learning item. A student recommended review receives content for the actual weak skill, and subsequent independent performance can be compared with the triggering attempt.

**Tests:** Approve twice, malformed payload, rejected/unreviewed content, cross-school reviewer, missing/relevant curriculum, AI timeout, wrong-grade retrieval and remediation-to-follow-up attribution.

## 10. Phase 7 — Finish teacher and administrator insights

**Priority:** P2, with essential teacher visibility required before pilot. **Dependency:** Phases 4–6. **Deliverable:** Useful, correctly scoped dashboards.

Tasks:

- Complete the canonical teacher workspace and share API/domain components with the second application before maintaining two competing analytics implementations.
- Show student-by-skill mastery, observation count, last activity/sync, first-attempt performance, assignments and remediation outcomes.
- Separate engagement risk from mathematical difficulty; show the rule/evidence behind an alert. Do not use low streak as proof of weak skill.
- Enable drill-down and assignment of approved practice. Keep missing/stale evidence distinguishable from poor performance.
- Replace admin fake CPU/health values and mislabeled RAG counts. Build activity history from immutable learning/login events rather than latest-login fields.
- Wire date filters to queries, calculate AI latency percentiles/success rates from actual telemetry and reconcile costs through maintained configuration/usage.
- Add correctly scoped CSV/report exports with metric definitions. An official E-Class Record export requires a reviewed grading policy; do not map BKT probability directly to an official grade.

**Acceptance:** Teacher totals reconcile with confirmed student attempts and assignments. School admins see only authorized records. Date filters change the selected data. Every dashboard metric has a documented source and denominator.

## 11. Phase 8 — Curriculum, deployment and pilot readiness

**Priority:** P1 release gate. **Dependency:** Essential learning phases and selected teacher workflow. **Deliverable:** A documented pilot-ready build and evaluation dataset.

Tasks:

- Inventory curriculum by grade, term, skill, prerequisite and content type. Identify missing lessons, empty quests, unsupported answer patterns and unindexed sources.
- Reconcile manuscript/FDD/student flow with implemented onboarding, retrieval, teacher apps, progression, offline behavior and analytics. Distinguish current features from planned scope.
- Replace obsolete manual test payloads and add a repeatable cross-role end-to-end scenario: provision → join → publish → assess → report → review → reassess.
- Run migration checks and API/database integration tests in a controlled PostgreSQL environment. Test backup/restore and deployment rollback before touching the shared cloud database.
- Use production configuration, dependency/version inventory, secrets management, HTTPS, operational logs and actual health checks. Audit privacy/access behavior and test deletion/archiving/retention policies appropriate to student records.
- Test on supported devices, smaller displays and the intended school connectivity conditions. Verify keyboard, safe areas, text contrast, screen-reader labels and accessible diagrams.
- Prepare equivalent pre/post and transfer assessments; record learner sample size, missing data and conditions. Assess BKT prediction calibration and evidence thresholds on held-out responses.
- Conduct teacher/student usability sessions and document pilot defects before broader deployment.

**Acceptance:** The pilot's curriculum is complete and reviewed, the defined online/offline flow passes on target devices, teacher supervision works, deployment recovery is demonstrated, and evaluation measures reflect real recorded performance.

## 12. Phase 9 — Polish and optional expansion

**Priority:** P3. **Dependency:** Reliable pilot workflow. **Deliverable:** Improvements supported by user feedback.

- Refine layout, loading/empty/error states, typography, icon consistency and interaction feedback where usability testing identifies problems.
- Consolidate duplicated UI/domain code incrementally; preserve functionality and existing user changes.
- Optimize database queries and vector retrieval when measured latency/volume warrants it. FAISS or another search index should solve an observed scale problem, not replace working retrieval solely to match a diagram.
- Consider richer recommendations, more devices or advanced visualization after core educational outcomes are measured.
- Preserve the user's existing visual exclusions: ranks, profile and shop screen redesigns are outside this roadmap's cosmetic work unless explicitly requested. Their backend accounting/access fixes can still be necessary for system correctness.

## 13. Delivery structure and checkpoints

Suggested reviewable change sets:

| Order | Change set | Demonstration |
|---|---|---|
| 1 | Role/school permissions and authorized content access | Rejected cross-role/cross-school requests |
| 2 | Network/pending states and per-user local storage | Failed request receives no false grade |
| 3 | Enrollment queries, atomic assignment and completion | Teacher assignment reflected in student and teacher views |
| 4 | Attempt/event/reward schema with compatibility | One event submitted twice changes records once |
| 5 | Central progression and assessment policy | Direct request cannot bypass a lock |
| 6 | Real Victory/Analytics endpoint and screens | Report generated from a recorded attempt |
| 7 | Download/sync/reconciliation | Same attempt survives offline restart |
| 8 | Unified AI review and skill-linked remediation | Approved practice followed by measurable reassessment |
| 9 | Canonical teacher dashboard and admin metrics | Totals reconcile with recorded attempts |
| 10 | Pilot curriculum, deployment and evaluation | Complete controlled demonstration and readiness record |

Add regression tests for real defects and behavioral boundaries; avoid tests that only mirror visual styling. The previously passing 39 backend tests are a baseline, not coverage of all these risks. Keep cloud migrations, credentials rotation, deployment and other operational changes as concrete, separately reviewable actions when required. Preserve all existing uncommitted UI work during implementation.

### Recommended first coding slice

Start with **Phase 0 permissions + submission error handling**, then **Phase 1 enrollment/assignment fixes**. These changes have the highest immediate benefit and establish a trustworthy path for the later attempt report. Do not start by adding more charts to the current data model.

## 14. Main implementation references

- [Core models](D:/Sinag/sinag_backend/sinag_core/models.py)
- [Learning/class API](D:/Sinag/sinag_backend/api/views.py)
- [BKT submission](D:/Sinag/sinag_backend/bkt_engine/views.py)
- [BKT calculation](D:/Sinag/sinag_backend/bkt_engine/utils.py)
- [Administrative metrics](D:/Sinag/sinag_backend/admin_engine/views.py)
- [AI generation](D:/Sinag/sinag_backend/rag_engine/views.py)
- [AI verification](D:/Sinag/sinag_backend/verification_engine/views.py)
- [Student quiz](D:/Sinag/sinag_student/src/app/quest/quiz.tsx)
- [Student analytics](D:/Sinag/sinag_student/src/app/quest/analytics.tsx)
- [Offline queue](D:/Sinag/sinag_student/src/lib/offlineSync.ts)
- [Student API](D:/Sinag/sinag_student/src/lib/api.ts)
- [Embedded teacher workspace](<D:/Sinag/sinag_student/src/app/teacher/class/[classId].tsx>)
- [Standalone teacher workspace](<D:/Sinag/sinag_teacher/src/app/class/[classId].tsx>)
- [Manuscript text](<D:/Sinag/sinag_manuscript&files/sinag_text.txt>)
