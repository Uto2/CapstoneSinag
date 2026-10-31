# SINAG adaptive learning implementation — 31 October 2026

## Implemented

- Curriculum skill responses distinguish `mastery_p: null` / `not_assessed` from a real zero. Existing mastery values are not recalculated.
- Skill Tree no longer infers mastery from completed modules. Old cached responses without the new status show mastery unavailable until refreshed.
- Eligible live BKT submissions use the saved question format/options and record effective guess probability, baseline guess probability and `format-aware-guess-v1`. Replays retain their original receipt. Invalid parameters roll back the interaction and mastery changes; no answer credit is awarded.
- Evaluation reads saved assessment formats where present and identifies recorded-model versus heuristic counterfactual results.
- Observation-only evidence summaries count distinct problems separately from independent steps. The read-only class audit does not enforce a new threshold or relock existing students.
- Dedicated `/api/v1/classes/my-recommendations/` returns per-skill guidance and a primary recommendation. It selects released module activities, prioritizes valid in-progress runs, avoids calling previously exposed questions fresh, and filters unreviewed generated items. Home and Skill Tree use the same component/read cache; the tree highlights the primary skill and node details show their own action.
- Recommendation loading/failure is independent of curriculum content. Current recommendation scope is module-based: resume, fresh assessment, continue learning, blocked or teacher review needed. It does not yet rank standalone homework or remediation plans, assemble diagnostic quizzes, or implement question-family novelty detection.
- A teacher can explicitly grant a time-limited instruction exemption from the Learning access rules screen using a recorded assessment. Existing revocation/history controls apply.
- Placement grants require a published target with a published prerequisite, a finalized current-content assessment for that student/class, all prerequisite-skill answers correct and independent, at least three distinct problems, recorded and current mastery >=95%, and teacher attestation of coverage. The three-problem rule is a pilot guardrail, not empirical validation of mastery.
- Placement exempts only `prerequisite_incomplete`. Term releases, enrollment, school boundaries, publication, and skill mastery gates remain enforced. It creates no lesson-progress rows or completion rewards. Changes to prerequisite identity/skill, target skill, publication, ownership, expiry or revocation invalidate access where applicable. The supporting assessment is preserved as historical evidence; later edits do not retroactively rewrite it. Teachers should revoke and reassess if requirements change within the same skill.
- Module detail shortcuts cannot open cached item metadata while full content is still loading. The hardcoded +50 XP completion claim was removed.

## Existing-content pilot audit

Read-only queries against the configured database selected **Grade 7 Charity**:

| Skill | Published distinct problems | Published steps |
|---|---:|---:|
| Fractions | 5 | 6 |
| Angles & Parallel Lines | 6 | 9 |
| Isolating Variables | 5 | 6 |

The class also has Data Collection and Frequency Distribution Tables. None of Charity's six modules currently has a module prerequisite, and its class skill-prerequisite graph has no edges. These are independent curriculum topics, not evidence of a pedagogically valid chain. No artificial prerequisites were inserted.

The hypothetical three-problem audit found three mastery records without traceable eligible class-local evidence (`legacy_unverified` for this audit), and no candidate-ready records. Mastery is global per student/skill, so missing class-local evidence does not prove absence of evidence in another class.

Published question text includes worked/scaffolded instructions and embedded solution guidance. Publication counts alone do not establish independent diagnostic quality, family diversity, MATATAG provenance, or sufficient subskill coverage. Existing content can exercise recommendations; automatic placement is not enabled. A teacher must review coverage and configure a meaningful successor prerequisite before using manual placement. No shared content, student records, gates or mastery were changed by the audit.

## Migration and startup

Migration **0035_placement_evidence** adds nullable supporting-attempt linkage and JSON evidence to learning access overrides. Existing records are preserved. It was tested in disposable SQLite, **not applied to Supabase**.

Apply before starting the updated backend against the shared database:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py migrate
```

Restart Django and reload the Expo student/teacher apps. Student Shop, Ranks, Profile and Login designs were not changed in this work. No new native dependency or APK installation is required by these changes.

## Verification commands

Verified locally: full backend suite **339 tests, 7 skips** after placement support; final practice-recommendation correction then passed **27 targeted backend tests**. Student and teacher TypeScript checks passed. Adaptive mastery presentation, recommendation UI, performance screens, cache isolation and Phase 0/2/3 submission checks passed. The final targeted run adds one new practice-mode case beyond the full-suite count. No physical Android rollout test was performed for this change.

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe scripts\test_learning_flow.py

cd D:\Sinag\sinag_student
node node_modules/typescript/bin/tsc --noEmit
node scripts/test-adaptive-mastery.cjs
node scripts/test-recommendations.cjs
node scripts/test-performance.cjs
node scripts/test-performance-screens.cjs
node scripts/test-phase0.cjs

cd D:\Sinag\sinag_teacher
node node_modules/typescript/bin/tsc --noEmit
```

The curriculum test retains its <=10-query fixture ceiling and equal query counts at 1 and 30 modules. The dedicated recommendation fixture remains <=15 queries with equal counts at 1 and 30 modules. These are SQL-count checks, not production latency guarantees; authentication costs, history size and PostgreSQL execution plans require separate measurement.

Backend coverage includes cross-role/school rejection, replay, null/zero state, malformed model configuration rollback, unreviewed items, active/expired exposed assessments, bounded queries, placement provenance, changed prerequisites, expiry, revocation and bulk/individual policy parity. UI harnesses test recommendation pending/error/empty states, valid destination routing and late-response cleanup; they are not physical Android visual tests.

## Remaining rollout gates

1. Apply 0035 to the shared environment and smoke-test updated student/teacher screens.
2. Teacher review of pilot diagnostic suitability, question families/subskills and a real prerequisite path. Do not label current scaffolded questions as validated diagnostics automatically.
3. Enable evidence-based progression only after reviewing audit impact; current normal progression remains the existing 95% policy.
4. Extend recommendations to explicit diagnostic configuration and approved targeted remediation/standalone homework, with bounded queries and valid destinations.
5. Real PostgreSQL query-plan/latency checks and physical Android layout/connectivity checks.

## Rollback

Deploy the prior application revision if needed; leave additive migration 0035 in place so audit evidence is preserved. Revoke test/pilot placement grants through access-rule history. Do not reverse the migration after recording placement evidence without first preserving those records. Historical BKT updates are not silently recomputed when code is rolled back.
