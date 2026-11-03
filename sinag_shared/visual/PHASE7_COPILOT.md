# Phase 7 local Co-Pilot guide

The API and worker must point to the **same isolated local database**. Do not use bare `manage.py` commands with the shared application's default database settings for this check.

## Local preview

Use the existing local preview database and teacher/class setup. It needs the intended active topic micro-skills and indexed local curriculum sources. A live generation also needs your configured AI provider credentials; keep them out of commands, reports and source control.

Start the API explicitly with isolated settings:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000 --settings=backend_core.local_preview_settings
```

Point the teacher app at that API (use the PC's LAN address on a phone). In the app:

1. Open your class, then the studio's AI quiz generator. Select **Generate tiered pool**.
2. Select a topic with active micro-skills, 1–5 problems per tier and a mapped visual mode, or plain text/MCQ. Submit once. A queued state confirms the request, not a completed draft.
3. Process queued jobs in another terminal using the same isolated settings:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py process_ai_jobs --settings=backend_core.local_preview_settings --limit 10
```

This command processes available leases and exits. It is not a persistent worker. Retryable failures wait for their backoff before a later invocation; processing can make live AI calls if credentials and sources are configured. It also handles eligible struggle-remediation jobs in that same local database.

4. When the job succeeds, open **AI Review Queue**. Inspect the warnings, all three tiers, distinct families, active micro-skill tags, mathematical answers and source context.
5. Use the visual preview detail sheet. Edit public configuration separately from private answers. For structured graders, the expected-answer field accepts JSON, such as `{"degrees":45}` for an angle; math-input expressions use expression text. Schema validation is authoritative at save/approval.
6. To remove a visual, select Text / Math Input or Multiple Choice and enter the replacement answer/options. An incomplete answer or missing micro-skill must block approval.
7. Approve only after reviewing the content. Module-targeted drafts publish into the selected module; other drafts enter the homework library and must be assigned to release them to students. Existing curriculum availability and adaptive enablement rules remain in effect.

A failed job publishes nothing. An unknown status after a network error is not a successful draft; retrying the same request preserves its identity. Fixed-quiz chat refinement is unavailable for adaptive drafts: use manual edits or request a new tiered pool.

## Automated local checks

These backend commands use an in-memory database and override the shared database configuration:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe scripts/test_learning_flow.py api.tests_ai_schema
.\venv\Scripts\python.exe scripts/test_learning_flow.py

cd D:\Sinag\sinag_student
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js src
node scripts/test-performance-screens.cjs

cd D:\Sinag\sinag_teacher
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js src
node scripts/test-ai-copilot.cjs
node scripts/test-visual-review.cjs
```

PostgreSQL-only tests require explicit `SINAG_TEST_PG_*` variables targeting a disposable local cluster. `scripts/test_learning_flow_postgres.py api.tests_ai_schema` creates and destroys `test_<SINAG_TEST_PG_NAME>`; never point it at the shared or production database. The complete final receipts and scope are in `output/SINAG_Phase7_AI_CoPilot_Report_2026-11-02.md`.
