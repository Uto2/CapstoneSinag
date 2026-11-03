# Phase 3 — Client adaptive runtime and packs

Date: 1 November 2026. Local/isolated implementation and automated verification.
No shared/production DB access, migration, deployment, commit or push.

## Delivered

- GET `/api/v1/quests/{id}/adaptive-pack/?attempt_id=<owned run>`: rechecks owned
  run, enrollment/release access, adaptive class flag and snapshot version.
  Returns explicit whitelisted pool/step fields, tier parameters, model/policy,
  micro-skill labels, state, owner/run identity and deterministic pack version.
- D2 PBKDF2-SHA256 answer keys: 20,000 iterations, 32-byte digest, stable per-run
  per-item salt. Hash helper brought forward from Phase 3B because Phase 3 packs
  require it. No assessment regex, answer display, answer spec or widget config
  is serialized in the pack. Practice includes widget configs/specs. Assessment
  widget config remains omitted until the later safe-presentation validator exists.
- TypeScript BKT/parameter resolver, pure tier machine, exact SHA256 big-endian
  xorshift32 selection, diagnostic struggle signals and provisional dual-track
  runtime. Server parameters come from packs, not hardcoded app priors.
- Local grader uses pinned `@noble/hashes@1.8.0`, asynchronous PBKDF2 and shared
  normalization. Exact hash matches are provisional; complete MCQ key sets can
  determine provisional wrong answers. Unsupported/nonmatching text stays pending
  server grading, since a regex or numerically equivalent form may accept it.
- Packs use existing serialized per-user download storage, quotas and leases.
  Explicit download and runner preparation save a server-started run. Checkpoints
  record provisional event IDs after durable queue submission; restart never
  assumes an uncheckpointed queued answer was applied. Unknown results and rejected
  entries stop progression pending synchronization. Revoked access invalidates cache.
- `quest/adaptive.tsx`: separate runner, durable write-ahead submission, session
  guards, saved-work resume, provisional feedback, server reconciliation, expired
  run finalization after synchronization, and confirmed-result navigation.
- Shared `StepCard.tsx` extracts the existing fixed answer controls with their
  original styling/handlers. Fixed quiz loading redirects only when the server
  explicitly identifies an adaptive run. Fixed grading/completion remains unchanged.
- Confirmed victory results show tier path, Fast-Track, skipped direct count and
  prerequisite unlock count. `AdaptiveCelebration` exposes an unlock callback and
  uses a reduced-motion-aware fade. No local event awards XP or unlocks a path.
- Server reporting now persists the skipped count and unlocked IDs for the final
  confirmed result. This is additive report data, not a new progression policy.

## Verification

| Check | Result |
|---|---|
| Student `tsc --noEmit` | Passed, including final timeout handling change |
| Teacher `tsc --noEmit` | Passed |
| Shared adaptive vectors | **72/72 passed**, every category handled |
| Additional client engine checks | Six-question promotion/Fast-Track + both tracks; owner mismatch; assessment redaction |
| Hashing | SHA256 seed vectors; PBKDF2 comparison with Node crypto; NFKC, Unicode minus/fraction slash; unknown text pending |
| All student `scripts/test-*.cjs` | **13 scripts passed** |
| All teacher `scripts/test-*.cjs` | **4 scripts passed** |
| Adaptive storage tests | Restart checkpoint, account isolation, disk failure, wrong owner, revocation passed |
| Full isolated SQLite backend | **392 tests; OK, 8 skipped; 83.720 s** |
| Targeted isolated PostgreSQL | **60 tests; all passed; 36.532 s** |
| Backend pack tests | Ownership/teacher denial, release/flag/content rejection, stable keys/version, D2 redaction, practice specs |
| Expo web export | Passed; `/quest/adaptive` emitted in `sinag_student/dist/phase3-check` |
| Drift/system checks | Passed; no migration needed |
| Whitespace diff check | Passed |

PostgreSQL ran pack, adaptive, schema, performance and existing concurrency suites,
including the adaptive duplicate-event race. SQLite skips are not reported as
passes. Logs are in `dist/phase3-{client,full,postgres,web}.log`.
The export was taken before the final timeout-handler adjustment; final TypeScript
checking passed after that adjustment. It is build evidence, not a visual/device test.

## Explicit limits / next validation

- 72/72 is parity with the shared finite specification cases, not proof of every
  possible queue, network, hint or state interleaving. Server replay remains final.
- No physical Android/iOS smoke test, UI screenshot review or PBKDF2 latency test
  was performed. No claim of device performance acceptance is made.
- No new in-run hint button or visual widget renderer is introduced here; those
  require their associated flows. Pack practice specs do not imply widget grading.
- Offline unknown text answers pause until server grading rather than guessing
  wrong. Confirmed and provisional selections can diverge; rejected queues remain
  available through the existing offline-work controls.
- The unlock callback is available to a later Skill Tree animation integration;
  this phase supplies the confirmed result fade and unlock count, not a new tree.
- Limits remain three downloads, 1 MB per row, 1.5 MB combined (conservative UTF-16
  estimate). They were not raised without representative pack/device measurement.
- Offline-started attempts, Core Pool releases and visual-engine integration remain
  Phase 3B/later work. Phase 3 uses authorized server-started attempts only.
- npm installation reported 29 dependency findings (2 low, 14 moderate, 12 high,
  1 critical), matching the prior recorded total. No broad dependency remediation
  was attempted; do not treat this as security release clearance.
- Local verification does not replace remote staging, teacher content review or
  the deferred low-memory Android check.

## Reproduce

```powershell
cd D:\Sinag\sinag_student
node node_modules/typescript/bin/tsc --noEmit
node scripts/test-adaptive-bkt.cjs
node scripts/test-phase5.cjs
Get-ChildItem scripts/test-*.cjs | ForEach-Object { node $_.FullName; if ($LASTEXITCODE -ne 0) { throw $_.Name } }

cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe scripts/test_learning_flow.py
# Dedicated local SINAG_TEST_PG_* only:
.\venv\Scripts\python.exe scripts/test_learning_flow_postgres.py api.tests_adaptive_pack api.tests_adaptive_bkt api.tests_adaptive_schema api.tests_performance api.tests_phase1.ConcurrentCompletionTests api.tests_phase2.ConcurrentEventTests api.tests_phase6.ConcurrentAIWorkflowTests
```

Do not run the PostgreSQL test command with shared application database credentials.
Other in-progress admin/appadmin changes were preserved. No next phase started.
