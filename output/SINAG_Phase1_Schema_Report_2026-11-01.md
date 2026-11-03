# Phase 1 local completion report — 1 November 2026

**Steps 1–4 completed against isolated local databases.** Remote staging and
shared/production rollout are deliberately deferred by the owner. No Phase 2
engine work, shared database reads/writes, migrations, commit or push occurred.
This report supersedes the earlier checkpoint in this file.

## 1. Local curriculum verification

Checked all 66 master-plan topic groups against the actual local Grade 7–10
Three-Term BOW PDFs, dated April 17, 2026. Source filenames, SHA-256 fingerprints
and physical PDF page references are recorded in the catalogue and
[the complete topic audit](phase1_schema/Curriculum_Local_Audit.md).

Corrections include:
- Grade 7 unit conversions: Term 1 -> Term 2.
- Grade 7 integer concepts remain Term 2; arithmetic operations are a separate Term 3 group.
- Grade 8 graphing linear equations: Term 3 -> Term 2.
- Grade 9 similarity and variation: Term 2 -> Term 3.
- Grade 9 linear functions replace unsupported piecewise emphasis; trapezoid/kite
  properties replace the Term 2 parallelogram example (parallelograms remain Term 1).
- Grade 9 trigonometry is scoped to sine/cosine/tangent; other draft examples were
  adjusted to the BOW's actual scope.
- Added Grade 10 statistical report evaluation and determining quadratic functions.

The 2023 CG uses quarters: its quarters were not silently treated as terms.
Local verification does not certify the remote authenticity or current school
applicability of these copies. Teacher approval is still pending. This is a
micro-skill catalogue, not a claim that complete lessons/quizzes now exist.

## 2. Active seed catalogue and importer

`sinag_backend/sinag_core/fixtures/matatag_microskills.json` now has **276 entries
across 69 topic groups, four per topic**, all `is_active: true` as requested.
Names/codes and decompositions are explicitly SINAG-authored. `deped_code` is null
because no official competency identifiers were established. Each entry includes
source references, plan mapping history, and pending teacher-review status.
The former draft identifiers were reauthored; they had not been imported by this
work. No existing database micro-skill codes are renamed automatically.

Added `seed_microskills` management command with:
- Mandatory explicit topic-key -> existing Skill UUID mapping; example JSON included.
- Dry run by default; `--apply` is required for writes.
- Atomic, idempotent import preserving IDs.
- Grade/term validation and rejection of missing/duplicate parent mappings or
  attempts to move an existing code to another parent.
- No automatic parent creation, relabeling, or term migration.

All 276 entries were imported twice into disposable SQLite and PostgreSQL test
DBs with synthetic matching parent skills. Existing shared parent IDs were neither
read nor guessed. Future real parent mappings require review of topic meaning;
grade/term checks alone cannot establish semantic equivalence.

`0042` remains a conservative inactive historical metadata backfill. It does not
import the catalogue. Active catalogue rows do not enable adaptive classes,
publish lessons, grant mastery, or waive content review.

## 3. PostgreSQL row-lock correction

`api/completion.py::validate_attempt` now uses
`select_for_update(of=('self',))`. This locks the QuestAttempt row while reading
optional lesson/item/module joins, avoiding PostgreSQL's rejection of locking
the nullable side of an outer join. Existing caller class/student locks remain
in place, including hint handling. Access, content-version, deadline and evidence
checks are unchanged.

All four previously failing tests now pass:
- Duplicate transport produces one grade/reward.
- Concurrent final steps finalize and reward a module once.
- Concurrent remediation generation saves one active pair.
- Concurrent plan release creates one targeted pair.

## 4. Verification results

| Check | Result |
|---|---|
| Full isolated SQLite suite | **368 tests; OK, 7 skipped; 90.134 s** |
| Local PostgreSQL schema/backfill/catalogue + concurrency suite | **23 tests; OK, no skips; 9.780 s** |
| Schema/backfill/catalogue portion of PostgreSQL run | **16 tests passed** |
| PostgreSQL concurrency portion | **7 tests passed**, including all four prior failures |
| Migration drift and Django system checks | Passed; no changes detected |
| Migrations 0037–0042 | Applied successfully in disposable test databases |
| Existing PostgreSQL SQL review | Retained in `output/phase1_schema/0037.sql`–`0042.sql`; migration definitions unchanged this follow-up |
| Whitespace diff check | Passed (unrelated working-copy line-ending notices only) |
| Shared/production database | Not accessed or migrated |
| Remote staging | Skipped by owner instruction |

SQLite's seven skips are not reported as passes. PostgreSQL ran the dedicated
schema and concurrency labels, not the entire application suite. The expected
Forbidden/Unauthorized test logs verify access denial and are not failures.
Detailed local logs: `dist/phase1-full-final.log`, `dist/phase1-postgres-final.log`.
Initial sandbox loopback restrictions required running these local checks outside
the sandbox. The PostgreSQL target was only 127.0.0.1:55439, database `test_phase1`,
created/destroyed by Django; no application database credentials were used.

## Reproduce local checks

From `D:\Sinag\sinag_backend`:

```powershell
.\venv\Scripts\python.exe scripts\test_learning_flow.py
# Only with dedicated SINAG_TEST_PG_* pointing to an isolated local server:
.\venv\Scripts\python.exe scripts\test_learning_flow_postgres.py api.tests_adaptive_schema api.tests_phase1.ConcurrentCompletionTests api.tests_phase2.ConcurrentEventTests api.tests_phase6.ConcurrentAIWorkflowTests
```

Do not point the PostgreSQL test runner at the shared application server. Importer
usage and mapping requirements are documented in `fixtures/README_microskills.md`.

## Remaining boundaries

The requested local Phase 1 work is ready for the next decision. Remote staging,
real parent mapping/import, production migration lock-duration review, teacher
content approval and the deferred 3 GB device measurement remain separate tasks.
Existing regular FK/index creation may scan/lock populated tables; local test
success does not establish shared rollout duration. Deploy migrations before
running code that selects the new columns. No Phase 2 implementation was started.
Concurrent admin/app-admin edits were preserved.
