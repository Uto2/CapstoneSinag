# Phase 8 — local pilot acceptance and rollout readiness

**Status: local engineering scope complete; production release is not authorized or certified.** Shared/production Supabase was not accessed. No commit/push or live Gemini call was performed. Existing unrelated working-tree changes were preserved.

## Local preview preparation

- Prepared only `sinag_backend/dist/local-preview.sqlite3`, with an automatic pre-change SQLite backup under `sinag_backend/dist`.
- Seeded and verified **276 active catalogue micro-skills across 69 topic mappings**, retaining existing topic parents and the separate synthetic addition preview. The total number of micro-skills in the database can therefore exceed 276.
- Exercised `activate_core_pool` against the refined **Release 2 Angle Pairs** fixture: **8 Easy / 8 Medium / 6 Hard** problems. Fingerprints match the exported release, and the student's bundled manifest hashes match the active local release.
- Enabled the existing local Grade 7 preview class and published **Phase 8 local pilot: Angle Pairs**. The existing local student received an owner-scoped publication/enrollment grant with HTTP 200.
- Added a repeatable, exact-path-guarded command: `manage.py prepare_local_pilot --settings=backend_core.local_preview_settings`. It does not reset passwords or create fabricated progress. Existing private local credentials remain in `dist/local-preview-accounts.txt` and were not printed or copied into this report.
- Local app-admin activation is an engineering workflow exercise, not human curriculum sign-off for production. The other 68 topic mappings are not claims of complete published modules.

Receipt: `phase8-local-pilot/receipt.json`; explicit mapping: `phase8-local-pilot/microskill-mapping.json`.

## Integrated acceptance test

`api/tests_phase8_pilot.py` exercises one connected lifecycle through actual API permissions, management commands, grading, evidence policy, worker leases, review actions, finalization and rewards:

1. A student cannot enable class adaptive flags; the class teacher enables adaptive learning and struggle alerts.
2. Seed the real 276-entry catalogue, build the real 22-problem Release 2 fixture, activate it with a disposable app admin, add Core Pool practice through the teacher endpoint and publish the activity.
3. Queue Co-Pilot geometry and math-input pools asynchronously; run `process_ai_jobs`, confirm `in_review`, approve and publish to their modules. Angle Pairs uses geometry; Percentages uses math input, respecting the topic-mode mapping.
4. Sync the student's Core Pool grant, accept/replay a client-created offline-attempt envelope and answer the server-selected fresh problems. Assert `origin='offline_started'`, strict D4 conditions, real mastery, positive bonus XP, prerequisite unlock and one-time reward posting. Every interaction is replayed to verify idempotence.
5. Start and answer both visual quest modes, verify private answer specs are absent from the student pack, and confirm real server visual grades.
6. A second learner gives valid-but-incorrect visual answers and scaffold answers. Actual submissions trigger a micro-skill struggle event and finalize the handoff. No AI is called inside submission.
7. The worker drafts the two-step remediation; the teacher edits the refresher, approves both queue entries and releases the plan. The student completes practice and the fresh independent follow-up. Practice contributes no topic mastery evidence, and the event resolves only after the independent correct follow-up and actual micro-skill P(L) ≥0.70.

Only provider responses are mocked. Mastery, eligibility, selection, rewards and finalization are not patched. Test-authentication shortcuts avoid interactive login; this is API/worker integration acceptance, not a full handset UI session. Co-Pilot mock questions establish schema/lifecycle behavior, not production-quality family diversity.

The offline envelope/replay is exercised by the backend lifecycle. Durable phone-like storage, event reservation, first-start-offline, queue ordering and account isolation are additionally exercised by existing client scripts. Visual assessment answers with server-private specifications may remain pending offline; this test does not pretend all visual grades are locally available.

## Integration fixes found

- `ClassSerializer` omitted `adaptive_engine_enabled` and `struggle_alerts_enabled`, making teacher API activation ineffective. Both fields are now exposed through the existing teacher-only, owner-scoped class endpoint. Default class adaptive behavior remains disabled.
- The old real-HTTP adapter test hard-required SQLite. Its guard now also permits only the explicitly named disposable PostgreSQL test database at `127.0.0.1:55440`, retaining the shared-database refusal. It passes on both backends.
- The migration audit initially left its two probe connections open; cleanup was corrected, the verified synthetic audit database was removed, and the entire audit was rerun successfully. No application database was involved.

## Migration/deploy audit

`scripts/audit_phase8_migrations.py` uses hardcoded loopback connection settings and a disposable `phase8_migration_audit` database. It creates a 0036 schema, seeds 2,000 synthetic legacy steps, applies 0037–0047 sequentially, captures SQL and held relation locks, verifies backfill/index constraints, then drops the audit database.

| Migration | Local elapsed ms |
|---|---:|
| 0037 | 257.26 |
| 0038 | 369.29 |
| 0039 | 264.67 |
| 0040 | 408.18 |
| 0041 | 105.45 |
| 0042 | 1,929.90 |
| 0043 | 391.59 |
| 0044 | 227.03 |
| 0045 | 253.83 |
| 0046 | 73.52 |
| 0047 | 186.39 |

Total measured forward migration time: **4,467.11 ms**, excluding setup, SQL rendering and backup operations. These are local synthetic timings, not a Supabase downtime estimate.

- All 2,000 step/family backfills matched expectations. Four legacy-tag micro-skills remained inactive pending review.
- All resulting indexes and constraints were valid. Partial unique indexes for active struggle events and remediation scope had the expected predicates.
- Ordinary DDL acquired `AccessExclusiveLock` and other locks. A reader blocked an ALTER TABLE probe until the configured 250 ms timeout (observed 259.27 ms). These migrations require traffic/session planning; they are not concurrent-index zero-downtime migrations.
- Default development configuration reports `security.W004/W008/W009/W012/W016/W018`. A synthetic hardened deployment profile passed `check --deploy --fail-level WARNING` with zero findings. Future actual service/proxy/TLS settings still need their own check.
- Migration 0042 can scale with historical metadata volume and has a no-op reverse backfill; reversing 0047 after longer answers exist is unsafe. Recovery guidance favors a tested restore or forward repair.

Receipts: `phase8-migration-audit/receipt.json`, individual `*.sql` files, `Phase8_Migration_Audit.txt`.

## Final consolidated verification

| Gate | Result | Receipt |
|---|---|---|
| Full SQLite backend suite | **481 tests, OK; 14 PostgreSQL-only skips; no migration drift** | `Phase8_SQLite.txt` |
| Full PostgreSQL backend suite | **481 tests, OK; no skips**, including real HTTP adapters and all concurrency/Phase 8 tests | `Phase8_Postgres.txt` |
| Student + teacher TypeScript, ESLint, every client test script | **38 commands, all passed; no skipped scripts** | `Phase8_Client.txt`, `Phase8_Client_Results.json` |
| Headless Chromium | MathLive six keypads, Wave 6A and Wave 6B visual interaction suites passed in the client run | `Phase8_Client.txt` |
| Visual asset size | **857,414 compressed bytes**, plus 1,048,576-byte native/bundle reserve = **1,905,990 / 2,621,440 bytes** | `Phase8_Client.txt` |
| Core Pool compressed size | **5,137 / 1,048,576 bytes** | `Phase8_Client.txt` |
| Live supply-chain/license gates | Both passed: **zero net-new concrete advisories**, no newly vulnerable visual dependencies, approved baseline exceptions and strict MIT vendor verification | `Phase8_Student_Supply_Chain.txt`, `Phase8_Teacher_Supply_Chain.txt`, `Phase8_Supply_Chain_sinag_student.json`, `Phase8_Supply_Chain_sinag_teacher.json` |
| Scoped whitespace checks | Passed | Terminal receipt |

The existing SDK/Markdown advisory baseline is still present; passing means no newly introduced advisory, not zero total vulnerabilities. No dependency upgrade or forced audit fix was performed. The PostgreSQL suite creates/destroys `test_phase8_full`; the local cluster was stopped after verification.

## Ready next / still open

The local preview is ready for interactive teacher/student testing. Follow `PHASE8_ROLLOUT_RUNBOOK.md` for native build/measurement, touch/TalkBack/3 GB checks, worker scheduling, backup/restore, migration order and rollback decisions.

Open before production sign-off:

- A fresh release APK and measured APK delta; physical Android touch/TalkBack/resume/offline testing, including the deferred real 3 GB device.
- Live AI/retrieval quality and teacher review of genuine problem-family diversity, content completeness and visual correctness.
- Teacher feedback and observation over a real limited pilot. No threshold tuning was performed.
- Operational telemetry: attempt selection mismatch, correctness disagreements, struggle volume and job failures are inspectable. Current client payloads do **not** report numerical client P(L), so a live numerical divergence monitor is still an open requirement; vector parity does not replace it.
- Authorized staging recovery rehearsal and migration on representative data, actual hardened deployment checks, scheduler installation, then separate production approval. No Supabase backup, restore, migration or rollout has been executed in this phase.

Local tests are green; these open items are release gates, not reasons to claim a production pilot has already occurred.
