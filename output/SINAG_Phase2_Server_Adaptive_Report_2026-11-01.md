# Phase 2 server adaptive engine — local verification

Date: 1 November 2026. Scope: Stage 2 server engine only. No shared/production
DB connection, migration, deployment, client runtime, AI worker or Core Pool work.

## Implementation

- `bkt_engine/tiers.py`: versioned Easy/Medium/Hard priors, validated full-precision
  MCQ floor, independent default policy and asymmetric opt-in hint weighting.
  Fixed grading retains its prior format-aware rounding.
- `bkt_engine/adaptive.py`: pure placement, cautious resume, promotions/demotions,
  scaffold state, weakest-micro-skill selection, deterministic ties, strict D4,
  and terminal reasons. Input states are copied rather than mutated.
- `bkt_engine/runtime.py`: transactional ORM adapter called inside the existing
  class/student-locked submission transaction; server grading, dual BKT tracks,
  pending scaffold order, practice retry, exposure/family checks, server hint
  counts, replay receipts, once-per-skill mastery bonus, prerequisite unlock diff.
- Adaptive pool snapshots include tier/family/presentation/micro-skill tags.
  Start validates one direct step and at most six scaffolds per problem, active
  same-topic micro-skills, class flag, configuration and fresh candidate supply.
- `api/completion.py`: fixed all-steps completion preserved; adaptive completion
  uses the authoritative terminal reason. Explicit finalize handles elapsed time.
- Reports include adaptive state, tier path, micro probabilities, eligible/Hard
  counts, served rather than whole-pool denominator, and attributable bonus XP.
- Mastery status/prerequisite readers honor the adaptive evidence gate, so a raw
  probability above .95 from Easy-only answers cannot silently unlock a path.
  Existing fixed-model records continue using their existing threshold behavior.
- Client provisional JSON is stored only for audit, never used as a grade or
  probability. Structured visual grading belongs to the later visual-engine phase.

## Specification decisions made explicit

1. Strict approved D4 takes precedence over section 2.5's contradictory Medium
   fallback: Hard independent correct evidence is always required.
2. Pool exhaustion below the minimum ends as `pool_exhausted`, without Fast-Track
   or fabricated questions. A completely exhausted pool is rejected at start.
3. PRNG contract: SHA256 of UTF-8 `attempt_id + decimal served_count`, first four
   bytes big endian, xorshift32 (13,17,5), zero seed fallback 0x6D2B79F5; sorted
   candidate IDs; unsigned output modulo candidate count. This pins server
   behavior for the forthcoming TypeScript implementation.
4. Different fresh direct choices inside the pool are accepted and counted as
   selection mismatches. This is not permission to replay an exposed family,
   skip pending scaffold steps, submit arbitrary scaffolds or escape the pool.
5. The shared 72-vector file now has executable decisions rather than unresolved
   placeholders. Python parity is tested; TypeScript parity awaits Phase 3.

## Configuration and limits

Adaptive behavior requires both QuestLine.delivery_mode='adaptive' and the class
adaptive flag. Existing classes remain disabled. Existing fixed quests use the
old submission branch. Local test setup explicitly configures the class policy
for the opt-in hint-weighted case. No teacher-facing policy editor was added;
existing model choice metadata/UI still lists the pre-adaptive policies, so the
new policy is currently a programmatic configuration for isolated testing.

Review fingerprints remain mandatory for topic evidence. Practice, scaffolds,
previously seen steps/families and unreviewed content only update diagnostics.
Hint-weighted observations can update topic estimates but never count as
independent evidence for promotion or D4. Topic priors remain hand-set, not fitted.

Struggle terminal state is implemented; StruggleEvent creation, debounce,
remediation jobs and alerts belong to Phase 4 and are not implemented here.
Deadline expiry rejects new grading; the explicit finalize route records timeout.
No background timeout scheduler was added. Offline-started envelopes belong to
Stage 2B, not this phase.

## Verification

- Targeted local PostgreSQL: **56 tests, all passed, 11.992 seconds**. Includes
  schema/backfill/catalogue, performance, adaptive HTTP/pure functions, adaptive
  duplicate transport race and the existing seven concurrency tests.
- Query-budget check: ordinary first independent wrong-answer submission adds
  at most **three SQL queries** over fixed mode, on SQLite and PostgreSQL.
  This does not measure terminal reward/unlock branches, production latency or
  historical-exposure row volume. History scans remain a scaling consideration.
- Existing curriculum query-count and performance checks pass.
- Full isolated SQLite: **388 tests; OK, 8 skipped; 83.006 seconds**. The new
  adaptive concurrency test is skipped on SQLite and passes on PostgreSQL.
- Migration drift/system checks passed; no new migration was required.
- Diff whitespace check passed.

Logs: `dist/phase2-full-final.log`, `dist/phase2-postgres-final.log`.
All database fixtures were disposable; the shared database was not accessed.
Other in-progress admin/appadmin changes were preserved. No commit or push.

## Reproduce

From D:\Sinag\sinag_backend:

```powershell
.\venv\Scripts\python.exe scripts\test_learning_flow.py
# Only with SINAG_TEST_PG_* configured for a disposable isolated local server:
.\venv\Scripts\python.exe scripts\test_learning_flow_postgres.py api.tests_adaptive_bkt api.tests_adaptive_schema api.tests_performance api.tests_phase1.ConcurrentCompletionTests api.tests_phase2.ConcurrentEventTests api.tests_phase6.ConcurrentAIWorkflowTests
```

Phase 3, real content approval, remote staging and production rollout remain
separate decisions. Local regression success is not a mobile/offline pilot result.
