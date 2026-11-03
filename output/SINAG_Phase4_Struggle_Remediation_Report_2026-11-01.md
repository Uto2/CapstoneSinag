# SINAG Adaptive Visual Engine — Phase 4 verification

Work started: 2026-11-01. Closeout: 2026-11-02 (Asia/Taipei).
Scope: Stage 2.7, Stage 2.8 and Phase 4 of SINAG_Adaptive_Visual_Master_Plan.md.
Status: Local implementation and automated verification complete. Shared/production rollout is not performed.

## Delivered

### Detection and access boundaries
- Server-side repeated-error, stagnation, scaffold-exhaustion and struggle-handoff detection runs inside the existing serialized adaptive submission transaction.
- Detection consumes the recorded micro-skill window and submission state. The insert checks both active-event debounce and the 24-hour dismissed cooldown in one SQL statement. Terminal enqueue uses one additional insert; the submission budget remains at most two extra queries.
- Per-attempt first-response error totals and the last four eligible before/after observations survive the bounded recent-observation window.
- The active partial unique index remains the final protection against duplicate active student/micro-skill alerts.
- Class.struggle_alerts_enabled suppresses detection and provider work for disabled classes.
- POST /api/v1/struggle-events/ requires confirmed, same-student, same-attempt, same-micro-skill interaction UUIDs and current learning access. Invalid/unconfirmed/foreign claims return 202 without storage. The server derives the trigger; it does not trust the claimed trigger. Old claims cannot reopen a resolved/dismissed event without newer evidence.
- GET /api/v1/struggle-events/ and its action endpoint are restricted to the owning class teacher. Teacher actions support seen, dismiss and queued drafting.

### Worker and remediation
- Finalizing an adaptive source run queues its struggle jobs. The worker also recovers open/seen events whose finalized run has no job. Teacher Draft now requests use the queue.
- Worker leases use SELECT FOR UPDATE SKIP LOCKED, a ten-minute lease, a maximum of three total attempts, and exponential retry delays (two then four minutes before the remaining attempts). Expired/stolen leases cannot commit results; exhausted leases fail explicitly.
- Stored provider errors contain the exception type only. No Gemini/RAG generation occurs in the submission transaction, and the generation entry point rejects an open transaction.
- Grounded generation uses the existing grade/domain-filtered MATATAG retrieval path, confirmed micro-skill evidence and exposed-question exclusions. Missing grounding stops before provider generation.
- Step 1 comprises a teacher-reviewed Markdown concept refresher plus four distinct problems (two Easy and two Medium), each with scaffold steps and a direct step, in untimed adaptive practice.
- Step 2 is one fresh Medium problem with one independent step and no supplied hints. Previously exposed/practice text is rejected; teachers still review mathematical quality and semantic novelty.
- Both drafts enter LessonReviewQueue as in_review. Teachers can inspect all problems and expected answers, edit the refresher/questions, reject, provide manual replacements, approve and release.
- Unreleased concept refreshers are hidden from students. Reviewed content fingerprints are checked before release. Existing assessment-review plans retain their fixed-mode behavior.
- An independent correct completed follow-up resolves its released event only when micro-skill P(L) is at least 0.70. This alert threshold does not replace the topic mastery/advancement policy.

### Mobile integration
- Shared teacher alerts use TanStack Query with 60-second polling and teacher/class-specific cache keys, show worker state and truthful errors, and expose draft/dismiss actions.
- Teacher dashboards display alert counts. Insights group whole-class reteach suggestions at 30% or more of enrollment, with a minimum of three distinct students.
- Teacher remediation shows the exact micro-skill and struggle origin. Both the general review queue and targeted practice screen handle in_review drafts and the full practice pack.
- Student targeted review shows the micro-skill and Step 1/Step 2 state, uses the released refresher instead of generating an unrelated lesson, and resumes unfinished adaptive practice. A topic-dependent refresh loop was removed.

## Schema and local database changes

Migration: sinag_core.0045_struggle_pipeline_guards.
- Adds one-job-per-struggle/kind uniqueness.
- Separates ordinary attempt/topic remediation uniqueness from attempt/micro-skill uniqueness, permitting more than one targeted micro-skill plan within a source run.
- Adds the in_review queue choice.

SQL was reviewed in Phase4_Migration_0045_SQL.txt. Migration 0045 was applied to the explicit local SQLite preview database at sinag_backend/dist/local-preview.sqlite3. PostgreSQL migration application was verified in the disposable test database. No shared Supabase database was migrated or queried for this work.

## Verification evidence

| Check | Result | Evidence |
|---|---|---|
| Full isolated SQLite regression | 433 tests; OK, 12 skipped | Phase4_SQLite_Full_Verification.txt |
| Final targeted SQLite regression: struggle, performance and existing remediation | 74 tests; OK, 5 skipped | Phase4_Final_Targeted_Verification.txt |
| Isolated PostgreSQL: struggle and performance | 37 tests; OK, no skips | Phase4_Postgres_Verification.txt |
| Student and teacher TypeScript | Both passed, no emit | Phase4_Client_Verification.txt |
| All student/teacher client scripts | 20 scripts passed | Phase4_Client_Verification.txt |
| Migration consistency | No model changes missing a migration | SQLite verification logs |
| Local preview migration | 0045 applied successfully | Phase4_Local_Migration.txt |
| Scoped whitespace check | git diff --check passed | Working-tree check |

PostgreSQL tests include actual concurrent worker connections, skipping a locked job and claiming distinct jobs. Live submission tests cover all four triggers, no provider calls, cooldown/feature flags and the query ceiling. Review/release tests cover edited notes and answers, hidden unreviewed content, untimed practice, fresh assessment and automatic resolution. Client tests include all four editable problems, independent follow-up shape, owner/class query keys, 60-second polling, error states and new/resumed/completed routing.

SQLite skips are not counted as passed concurrency coverage. The Phase 4 PostgreSQL concurrency checks were run separately. An initial sandboxed run failed on temporary-file permissions and a local HTTP socket; rerunning with access to the isolated test fixtures passed. The final logs above are the authoritative results.

The disposable PostgreSQL server at 127.0.0.1:55440 was stopped after verification. Unrelated admin/app-admin UI edits were preserved. No commits or pushes were performed.

## Local operating instructions

Use explicit local settings for preview commands; do not replace them with an unqualified migrate or worker command while shared rollout remains unapproved.

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py migrate --settings=backend_core.local_preview_settings
.\venv\Scripts\python.exe scripts\test_learning_flow.py
```

The migration is already applied locally; rerunning the explicit local migration is idempotent.

When ready to exercise live AI drafting against local preview data, process one bounded batch:

```powershell
.\venv\Scripts\python.exe manage.py process_ai_jobs --settings=backend_core.local_preview_settings --limit 10
```

This worker command can call the configured Gemini provider and needs locally indexed curriculum plus valid provider configuration. It was not run against live Gemini as part of the automated checks. Jobs are processed by a scheduled invocation, not a permanently running service. No scheduler was installed; deployment should invoke the command once per minute with the approved environment settings.

Manual local smoke check:
1. Use an enrolled student in an adaptive-enabled class with struggle alerts enabled. Answer two first responses incorrectly on the same micro-skill and finalize the run.
2. Open that class teacher's dashboard. Confirm a named micro-skill alert and queued job; other teachers must not see it.
3. Process a local worker batch. With successful grounding/provider output, confirm both drafts in review. If unavailable, confirm a truthful queued/failed state instead of fabricated content.
4. Review every problem, answer and concept note; edit if needed. Approve both drafts, then release the plan.
5. As the student, open targeted review. Complete/resume untimed Step 1, then complete Step 2 independently. Confirm Step 2 stays locked until practice completion.
6. Confirm the event resolves only with an independent correct response and micro-skill P(L) >= 0.70. Test dismiss/cooldown and class-wide grouping with separate local test students.

## Limits and next gate
- Provider outputs were mocked for deterministic pipeline tests; retrieval failure and transaction guards were tested. This is not evidence of live Gemini availability, curriculum sufficiency or pedagogical quality.
- Physical Android visual/accessibility checks and a real teacher-reviewed generation session remain rollout checks.
- The worker scheduler and shared/production migration are not deployed. Phase 5 has not started.
