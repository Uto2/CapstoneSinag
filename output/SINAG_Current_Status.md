# SINAG current status and verification

Consolidated on 2026-10-10 during workspace cleanup. This replaces the incremental Phase 0–7 implementation reports. The original roadmap and platform review remain historical planning references; current rollout limits are in the Phase 8 documents.

## Implemented phases

| Phase | Delivered behavior |
| --- | --- |
| 0: permissions and honest errors | Teacher-only content mutation, school/owner-scoped records, authorized submission context, honest pending/error states and per-user offline isolation. |
| 1: assignments and completion | Explicit assignment/release, run-specific completion, persistent quest deadline and server-confirmed rewards. Approval retains AI content in history and requires a separate assignment action. |
| 2: attempts and event integrity | Stable submission identities, server event receipts, attempt reconciliation and attributed rewards; errors do not award credit. |
| 3: progression and evidence | 95% mastery threshold. Only the first independent assessment answer to an unseen step updates mastery; practice, hints, retries and reviewed answers remain graded without new mastery evidence. Release/prerequisite rules and bounded answer validation are enforced. |
| 4: student reports | Explicit owned attempt identity, recorded metrics and ledger rewards, null versus zero evidence, separate pending/rejected work and account-safe refresh. |
| 5: offline recovery | Durable user-scoped downloads/outbox, ordered replay and recovery, content/access/deadline checks, storage errors and explicit retry/discard behavior. Grading and mastery remain server-authoritative. |
| 6: AI and remediation | Grounded generation with teacher review, retained approval history, explicit publication/assignment, and fixed source/follow-up comparisons. No static invented lesson replaces failed generation. |
| 7: teacher/admin insights | Shared evidence definitions, authorized class/school scope, receipt-time periods, real telemetry provenance and account-safe exports. Infrastructure status needs a verified probe; unavailable does not mean proven offline. |
| 8: readiness and mobile UI | Correct Home continuation and saved answer order, shared teacher mobile authoring/review, Gemini client lifetime fix and rollout preparation. Latest mobile UI uses SINAG light graphics, compact controls and inset-aware navigation while preserving Shop, Ranks, Profile and login themes. |

## Current handoff

- [Mobile UI implementation and device limits](SINAG_Mobile_UI_Implementation.md)
- [Final UI scope and protected designs](SINAG_Mobile_UI_Final_Plan.md)
- [Phase 8 implementation and readiness](SINAG_Phase8_Implementation.md)
- [Manual rollout checklist](SINAG_Phase8_Manual_Checklist.md)
- [Manuscript reconciliation](SINAG_Phase8_Manuscript_Reconciliation.md)
- [Proposed pilot and assessment preparation](SINAG_Phase8_Pilot_Plan.md)

Existing migrations remain required. Apply `manage.py migrate` against the intended environment when deploying; never delete or renumber past migrations. The latest UI and this cleanup introduce no schema migration.

## Repeatable local checks

These scripts remain active even though their filenames contain phase numbers. The backend runner uses a disposable SQLite test database. PostgreSQL-only concurrency checks require the separate runner with explicitly configured isolated test database credentials.

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe scripts\test_learning_flow.py

cd D:\Sinag\sinag_student
node node_modules/typescript/bin/tsc --noEmit
node scripts/test-phase0.cjs
node scripts/test-phase4.cjs
node scripts/test-phase5.cjs
node scripts/test-phase6.cjs
node scripts/test-phase7.cjs
node scripts/test-phase8.cjs
node scripts/test-auth-storage.cjs
node scripts/test-native-layout.cjs

cd D:\Sinag\sinag_teacher
node node_modules/typescript/bin/tsc --noEmit
node scripts/test-phase7.cjs
node scripts/test-phase8.cjs
node scripts/test-auth-storage.cjs

cd D:\Sinag\sinag_admin
node scripts/test-api-base.mjs
node scripts/test-health-status.mjs
node scripts/test-phase7.cjs
```

Optional Expo exports are disposable verification outputs, not installed apps. Rebuild only when needed: `node node_modules/expo/bin/cli export --platform web --output-dir dist/bundle-check` from each app directory.

The recorded UI checkpoint ran 294 backend tests with seven PostgreSQL-specific skips. Local compilation/regressions do not certify physical-device behavior, current shared-environment service health, curriculum quality or learning impact. Check dated evidence and rerun when code/environment changes.

## Retained attempt metric definitions

The following definitions are preserved from the Phase 4 report so removal of incremental reports does not remove the analytics contract.

These definitions are the basis for subsequent teacher/admin reporting; their aggregate screens have not been rebuilt in Phase 4.

| Metric | Definition / denominator | Missing data |
|---|---|---|
| Scope | One authenticated student's explicit attempt, quest, original class/assignment/item context | Unauthorized context is rejected |
| Required steps | Distinct step IDs captured at attempt start | An empty captured list means zero, not a guessed question count |
| Answered steps | Distinct required steps with an owned stored interaction | May include an unverified legacy interaction; separate from graded steps |
| Confirmed response | Owned required-step interaction with an event ID, matching Boolean grading receipt, recorded XP and known evidence eligibility or a historical mastery snapshot | Unknown/mismatched observations are excluded and counted as unverified |
| Graded steps | Distinct required steps with at least one confirmed response | Unanswered/unverified required steps remain ungraded |
| First-response accuracy | Correct confirmed first responses / confirmed first responses; first response uses the saved per-step submission index, then server timestamp/ID for ties | Null if denominator is zero. A later practice retry never replaces an earlier wrong first response. An unverified first response is not replaced by a later confirmed one |
| Independent accuracy | Correct first responses marked `mastery_eligible=True` / first responses marked eligible | Null if no eligible evidence. Eligibility is never inferred for legacy observations |
| Assisted accuracy | Correct confirmed hinted first responses / confirmed hinted first responses | Null if no assisted first responses |
| Mastery before/after | First/last saved observation probabilities for that skill in this run | Null where no estimate was recorded; never substituted with today's live UserMastery |
| Mastery change | Sum of `after - before` for eligible observations in this run | Null if eligibility/snapshots are unknown. Known excluded observations add zero. Interleaving with other runs is explicitly flagged; end minus start can include other evidence and is not used as this run's change |
| Mastery threshold | 0.95; only the approved first independent answer to an unseen assessment step supplies evidence | Practice, hints and previously seen/reviewed steps remain graded but excluded from mastery updates |
| Earned XP | Attributed step ledger earnings + attributed module ledger earnings | Unknown attribution is null, not fabricated zero or content's advertised XP |
| Hint cost | Owned run hint-event costs verified against matching debit receipts | Unknown/missing hint receipt makes this component unavailable |
| Net balance change | Run step + module earnings minus verified hint costs | Null if any required component is unavailable; unrelated purchases/opening balances are excluded |
| New badge | A newly created owned UserAchievement award ID explicitly recorded in this run's module reward metadata | Historical/current badge ownership alone never establishes a new award |
| Needs practice | A confirmed incorrect first response or saved mastery estimate below 95% | No detailed misconception is inferred; absent evidence is not a low score |
| Pending / needs attention | Current owner's local, unacknowledged attempt events; disjoint pending and rejected/legacy-event sets | Queue-read failure is unknown, not zero pending work; no local event enters server accuracy/mastery/XP |
| Time window | Attempt start through its last recorded response, completion, hint or attributed reward | `started_at`, `completed_at`, `data_through_at`, `generated_at` are server ISO timestamps; UI uses local time |

Numerical observations and attributed rewards remain attached to their run when later attempts change live mastery, balance or step reward settings. Quest/skill/badge names are current display labels. Recommendations are re-evaluated against current access. `module_complete` is the current participation state of the module; another activity can change that flag, but its reward/badge is not attributed to this attempt. A report refresh is not itself an attempt or reward event.

## Retained teacher/admin metric definitions

| Metric | Source and denominator |
|---|---|
| Confirmed observations | Server interactions proven by accepted events for authorized class attempts. Unconfirmed/legacy interactions are excluded. Practice observations are included here. |
| First assessment accuracy | First confirmed response per assessment step across its run, including assisted responses. Retries and practice are excluded. Correct responses / recorded first assessment responses. |
| Independent accuracy | First assessment responses eligible under the Phase 3 independent-first policy. Hints, retries, practice and reviewed answers do not add independent evidence. Correct eligible responses / eligible responses. |
| Current mastery | Current learner-wide BKT probability, separate from class evidence and completion. Missing mastery is not assessed; the 95% threshold is unchanged. |
| Historical admin mastery | For bounded periods, the last confirmed saved estimate accepted inside that period. A later live estimate is not substituted. ALL displays current estimates. |
| Current completion | Completed active student-assignment pairs / active assigned pairs. A finalized server attempt must match the current assignment content version. Legacy progress alone cannot confirm completion. Targeted assignments count only for their student. No assignments means unavailable. |
| Finalized runs in period | Finalized attempts whose completion timestamp falls inside the selected period. This differs deliberately from current assignment completion. |
| Last class activity | Latest recorded class attempt start, confirmed answer receipt or lesson-item completion. Last password login and last answer receipt are displayed separately. Unuploaded work cannot be observed by the server and remains unknown. |
| Engagement check | More than seven days since recorded class activity; no recorded activity is unknown. This is a teacher check-in suggestion, not a diagnosis. |
| Mathematics review | At least one independent assessment error in the selected period. No independent evidence is unknown. This is descriptive evidence, not a causal diagnosis. |
| Remediation comparison | Independent correct / denominator in the fixed source and finalized follow-up runs. Pending and insufficient evidence remain distinct. Percentage-point change does not establish mastery or prove the intervention caused improvement. Practice does not supply the comparison's independent evidence. |
| Daily active users | Distinct scoped users per server-local day with a recorded password login, attempt start, confirmed answer receipt or item completion. Refreshing a token does not create a login. |
| AI requests / success | Recorded generation telemetry, not student answer count or all provider API operations. Success means valid parsed output, not a guarantee that the mathematics is correct. |
| Latency | Actual recorded request duration, including failures with valid latency. p50/p95 use nearest-rank percentiles across all requests in the period, not only the latest 100 samples. Empty measurements are unavailable. |
| Cost | Optional configured usage estimate from reported model/token data. A full-period total requires pricing for every recorded request. Otherwise the known subtotal and priced/unpriced coverage are separate. Estimates are not provider bills. |

Performance periods use **server receipt/acceptance time**, never a student's client clock. Day ranges use the backend timezone, currently Asia/Manila. Start/end dates are inclusive local days, implemented with an exclusive next-day bound. Custom ranges must be ordered, at most 366 days, and end no later than today. Health 1H/24H ranges are rolling windows; 7D is seven server-local calendar days.

Teacher assignment completion, current mastery, activity recency and fixed remediation comparisons are current snapshots, explicitly labeled separately from selected-period performance counts. The same assessment's retry is not reclassified as a first response merely because its earlier response falls outside the selected period.

Teacher records require owned classes and authorized enrollment. Ordinary school-admin learning and activity data stays scoped to their school; administrators without a school are rejected. School login history additionally requires the event's school snapshot, preventing a transferred user from importing another school's old login history. Platform telemetry/corpus aggregates remain restricted to the existing app-admin authority or already authorized local development preview.

## Workspace cleanup, 2026-10-10

Removed 10 unused root-level backend checks, their nine compiled caches, superseded Phase 0–7 reports, prototype galleries, old screenshots, disposable preview helpers and generated exports. This removed 1,386 files totaling 269.28 MiB. The [cleanup manifest](SINAG_Cleanup_2026-10-10.json) records exact targets and checks.

Active regression scripts, migrations, application assets/dependencies, current pilot/UI evidence, existing recovery databases and the source archive remain. Incremental reports were consolidated here, including the metric definitions above. Existing release inventories and archives are dated historical evidence, not hashes of the cleaned current checkout.

Post-cleanup verification passed: 294 backend tests with seven PostgreSQL-specific skips, eight student client scripts, three teacher scripts and three admin scripts. All 344 preserved application/test/asset files matched their pre-deletion SHA-256 values; retained documentation links resolve. No production database or external provider test was run for this cleanup.
