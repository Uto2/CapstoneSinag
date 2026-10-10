# SINAG Phase 8 implementation and readiness

Work performed 2026-10-07–08. The feasible local fixes and preparation are complete. Field acceptance and production rollout are not complete. No new database migration is required for these changes, and this work did not alter shared Supabase curriculum, accounts or submissions.

## Changes

- Fixed Home continuation: selects only available, unlocked, unfinished modules with usable items. All completed shows **All caught up**; locked, empty, loading and failed-library states have separate messages and retry behavior. Account/focus changes discard stale results.
- Fixed submitted-answer review order. New runs save presentation order; review keeps frozen answer associations and rewards. Old matching-content runs recover current instructional order without changing their stored snapshot/hash. When edited legacy content prevents recovery, the screen identifies the missing original order instead of inventing it.
- Added lesson/activity management, AI homework creation and AI review/history entry points to the standalone **teacher mobile app**, reusing the existing teacher workspace and review components through `sinag_shared`. Each app supplies its own authenticated API/session. The existing class shell remains; approval still requires explicit assignment. Returning to the class refreshes homework.
- Fixed Gemini client lifetime: retain the SDK client until generation/embedding calls finish and then close it. A temporary client had closed its transport before the request could run. Success and failed generation are covered by regression tests; no fabricated draft is substituted.
- Added read-only curriculum inventory, redacted rollout checks, isolated recovery/report checks and an explicit live AI smoke helper.
- Made admin API deployment configurable: `VITE_API_URL` accepts a backend HTTPS origin; a production build without it uses same-origin `/api/v1` routing. Development keeps its local default. Added a production settings example, static collection destination, trusted-origin/proxy options and stricter production database TLS configuration.
- Preserved the current uncommitted application sources, shared teacher files, assets and lockfiles in an ignored local source archive. Extraction and per-file SHA-256 verification passed. This is distinct from a previous compatible deployment rollback.
- Prepared the curriculum inventory, manuscript reconciliation, proposed pilot plan and unpublished draft assessment forms. No pilot was recruited or started.

## Verification

| Check | Result / boundary |
|---|---|
| Full backend regression suite | **292 tests run; 285 passed, seven skipped** on disposable SQLite; no model changes/migrations missing; Django checks clean. PostgreSQL-specific cases are checked separately. |
| Dedicated PostgreSQL regression run | **15 tests passed**, including all seven completion, submission-event and AI workflow concurrency cases skipped by SQLite, plus the eight Phase 8 review/client-lifetime tests. Uses isolated `test_sinag_phase8_tests`, never the shared database. |
| Student and teacher TypeScript | Both `tsc --noEmit` pass. |
| Student client regressions | Phase 0, 4, 5, 6, 7, 8 and auth-storage checks pass. Phase 8 adds completed/locked/empty/loading/error Home cases. |
| Teacher client regressions | Phase 7, Phase 8 route-entry and auth-storage checks pass. |
| Admin checks | API-base configuration and Phase 7 account/race checks pass; production build passes. 618.89 kB main chunk produces a nonblocking size warning. |
| Expo exports | Student and teacher web and Android Hermes exports pass. Final teacher export includes authoring/review routes and refresh/navigation changes. Exports are bundles, not installed APKs or native device tests. |
| Production template | `check --deploy` has zero issues under synthetic production endpoints/key; static collection dry run passes. Real staging has not been deployed. |
| Supabase read-only audit, Oct 7 | Writes explicitly disabled; no pending migrations, including 0034; system checks clean. Counts: 19 users, 14 classes, 24 enrollments, two attempts, 53 interactions, 18 reward records, 46 curriculum chunks. Counts are not school-specific pilot completeness evidence. |
| Database recovery | Restored the Oct 5 public-schema dump into dedicated loopback PostgreSQL. Migration history/counts match the audited application data. Both finalized attempts reconstruct reports; owner reads return 200 and another student returns 404. API request transactions rolled back. Actual credentials/login, uploaded objects and complete Supabase platform recovery were not tested. |
| Live Gemini/RAG probe, Oct 7 | Passed after the client-lifetime fix: generic Fractions draft, two structurally valid steps, three retrieved Grade 7 source chunks. No learner data sent and nothing published. Teacher math/source-quality review not performed. |
| Browser workflow preview | Synthetic teacher authoring/generation/approval/history and completed Home label checked. Screenshot saved for Home. Current continuation's browser could not attach, so the final review-screen repeat and refreshed Approved → Homework navigation remain manual checks; API order tests and final bundles pass. |
| Devices | No attached phone/emulator or configured AVD found. Native confirmations, safe areas, accessibility, storage cold restart, airplane mode and CSV sharing remain pending. |

Local test helpers, recovered database and release archive are ignored build/test artifacts. Dump contents and provider/database credentials are not copied into this report. A remaining shared-account login block was removed from README and stale readiness claims were corrected. README history keyword inspection found potentially credential-related sections in 14 revisions, without printing their values; private history review and external rotation remain unconfirmed.

## Curriculum and pilot decision

Recommend a **small Grade 7 foundational Fractions trial**, subject to teacher agreement on competency codes and class content. The initial 2–3 skill suggestion is not yet supported: Isolating Variables lacks assessment steps/published content, Angles & Parallel Lines lacks a published lesson, and several other entries are test skills. Across the database, 22 of 29 steps lack answer-review text. Four Fractions steps have review text, but this does not prove sufficient difficulty coverage or math correctness for a class.

Use [the inventory](SINAG_Phase8_Curriculum_Inventory.csv), [manuscript reconciliation](SINAG_Phase8_Manuscript_Reconciliation.md) and [pilot plan](SINAG_Phase8_Pilot_Plan.md). Draft pre/post/transfer questions are local preparation only; a teacher must review them before publication. Do not claim a complete term, Grades 7–10 coverage, calibrated predictions or demonstrated learning improvement.

## Remaining work in order

1. Teacher confirms the pilot class/competencies, reviews its mathematics and sources, and supplies sufficient assessment/review content. Keep demo/test skills outside the pilot.
2. Run the complete teacher/student flow on actual supported phones: authoring, review, explicit assignment, native confirmations, saved timer, results, targeted follow-up, accessibility and native CSV share. Follow the device cases in the pilot plan.
3. Run a controlled updated-app walkthrough against approved Supabase test records and verify real production endpoint/probe behavior. The read-only audit, synthetic preview and one live AI request supplement this test.
4. In staging, verify HTTPS/proxy/static serving/logs and privately confirm secret rotation. Back up and restore uploaded files separately. Identify a previous compatible deployable build and rehearse rollback; the current source ZIP and public-schema dump do not establish that rollback.
5. Agree operator/incident and learner-data retention responsibilities, then conduct the limited pilot and evaluate independent pre/post/transfer evidence, usability and missing-data rates. BKT evaluation needs saved pre-response parameters and a defined held-out dataset.

## Local commands

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe scripts\test_learning_flow.py
.\venv\Scripts\python.exe scripts\check_production_template.py
# Read-only content inventory against the database currently configured:
.\venv\Scripts\python.exe manage.py audit_curriculum_readiness --grade 7

cd D:\Sinag\sinag_student
node node_modules/typescript/bin/tsc --noEmit
node scripts/test-phase8.cjs

cd D:\Sinag\sinag_teacher
node node_modules/typescript/bin/tsc --noEmit
```

The database dump remains at `D:/SinagBackups/sinag-20261005-205705.dump` (929,462 bytes; SHA-256 `BBA8D1027D11ABF05828B9A6EDA7BBA9BF2C2C99A51A1AFFF994015322C7EE0A`). Source recovery artifact location and digest are in [phase8-source-archive.json](phase8-source-archive.json). Recover private environment files, uploads and signing material through a separate controlled process; they are excluded from the source archive.

Evidence files: `phase8-shared-audit.json`, `phase8-recovery-audit.json`, `phase8-recovery-smoke.json`, `phase8-live-ai.json`, `phase8-production-template-check.json`, `phase8-release-inventory.json` and `phase8-source-archive.json`. These reports describe the recorded checks, not ongoing availability monitoring.
