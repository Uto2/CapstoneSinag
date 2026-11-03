# Phase 3B — local implementation and verification closeout

Date: 2026-11-01. This supersedes the earlier partial checkpoint in this file.
Scope: Phase 3B only. No Phase 4 implementation, shared Supabase connection, shared migration, deployment, commit or push was performed.

## Delivered

### 1. Live runner and first-start-offline
- quiz.tsx routes known Core Pool activities into the adaptive runner. loadAdaptiveRun resolves same-context remediation, teacher-download and Core Pool sources in that priority order.
- Foreground synchronization retrieves a dedicated, owner-bound grant endpoint. Grants are only issued for current enrollment, published/released activities, enabled adaptive classes and system-reviewed active releases. Grants contain state/prior summaries and hashes, not answer keys or question pools.
- Unknown/locked/expired contexts cannot start from bundled content. The Core Pool helper displays “Connect once to unlock your class topics”. Server permission failures invalidate the cached grant.
- Core Pool assets are read lazily through expo-asset/expo-file-system, SHA-256 verified and held in a two-file LRU. Full bundled question pools are not copied to the per-user progress store.
- Offline starts use expo-crypto UUIDv4. Event UUIDs are deterministically derived from attempt ID and a durably reserved index. Fixed/teacher runs retain their existing event-ID behavior.
- A per-user journal stores the checkpoint and pending envelope before the outbox enqueue. If interrupted between those writes, reopening repairs the envelope using the same attempt UUID. Answers cannot bypass an unconfirmed/rejected envelope. Pending work is retained on logout under its original owner.
- Server replay uses current access checks, claimed enrollment/start checks, the 14-day claim window, normal independent-family/D4 evidence rules and idempotent receipts. Offline timing is untimed and is not represented as a verified exam deadline.

### 2. Patch and revocation lifecycle
- build_core_pool exports replacement releases as immutable new rows/files. publish_core_patch attaches a reviewed replacement-release file to an older release after checking its SHA-256, release identity and <=150 KiB byte limit.
- Status includes patch metadata, revoked problem IDs and minimum app version. Patch bodies are served separately from metadata. Replacement rows are never inserted into an existing run's frozen snapshot; old runs skip revoked questions, while new teacher-linked replacement content uses its new UUIDs.
- TanStack Query foreground refresh uses a six-hour status staleTime. Patch downloads are hash checked and retained in a bounded two-patch system store, outside the three-user-download quota. Invalid size/hash/version and disallowed download locations are rejected. Evicted patches can be fetched again.
- Client resumes select another available question when the pending one is revoked. Server runs refresh their selection too. Saved answers to newly revoked questions receive idempotent excluded receipts with no XP, micro-skill update or topic update. These receipts are not counted as wrong answers in reports.
- Historical rewards/mastery already confirmed before a later revocation are not silently rewritten; this is prospective exclusion and skipping, not a retroactive regrading job.

### 3. System review provenance
- Additive migration 0044 adds reviewed_by/reviewed_at, immutable content fingerprints and patch metadata. 0043 was already applied locally, so it was not rewritten.
- An active app-admin (role admin plus is_superuser) explicitly activates a release after export. Fingerprints must still match every problem/step. Building/unreviewed/revoked releases cannot supply mastery-eligible Core Pool evidence.
- A reviewed Core Pool release qualifies across classrooms without pretending that each teacher authored/reviewed its questions. Normal class access, hint, prior exposure, family and D4 gates still apply.
- origin=offline_started appears in attempt reports and interaction evidence audit.

### 4. Lifecycle and concurrent mutation protection
- Release activation and ORM content mutations lock the same ordered QuestLine parents for the entire transaction. PostgreSQL tests cover both race orders.
- Model saves, deletion signals, queryset updates and bulk-insert guards protect released problems and steps. Bulk upserts are refused. Shipped quest instance edits are refused, and release bulk mutations/deletion are refused.
- Release membership, hashes and provenance cannot change after activation; releases cannot revert to building or be unrevoked. Revocation fields remain writable.
- Model validation errors become HTTP 400 validation responses rather than internal-server errors.
- These safeguards protect application/ORM operations; they do not claim to prevent a database owner from bypassing the application with raw SQL.

### 5. Pilot and content-size gate
- Refined Angle Pairs pilot: 22 questions, 8 Easy / 8 Medium / 6 Hard, tagged to four active catalogue micro-skills.
- Distinct families cover definitions, pair selection, ray relationships, counterexamples, ratios/differences, reflex angles, bisectors, feasibility, fractional equations and simultaneous angle relationships. They are no longer merely numbered variants of four calculations.
- SINAG-authored content, not official DepEd test questions. Human content review is still required before activation.
- Seed uses new v2 quest/problem IDs. Local release 2 was exported and bundled but remains BUILDING. Earlier preview data was not deleted or published.
- test-core-pool-size.cjs fails above 1,048,576 compressed bytes. npm run test:core-pool runs integrity/cache tests and this size gate.
- Measured DEFLATE content: 5,137 bytes. This is not an APK delta or phone performance measurement.

## Verification evidence
- Full isolated SQLite suite: 410 tests, OK, 10 skipped, 117.751 seconds. See Phase3B_SQLite_Verification.txt.
- Final isolated PostgreSQL api.tests_core_pool: 18 tests, OK, 0 skipped, 4.035 seconds. Includes activation-first/edit-first races, complete offline Fast-Track replay, system review, expired claims, access, exports, patch validation and revocation receipts. See Phase3B_Postgres_Verification.txt.
- Final targeted SQLite pack/report/Core Pool checks: 46 tests, OK, 2 PostgreSQL-only skips. See Phase3B_Final_Targeted_Verification.txt.
- Student and teacher tsc --noEmit passed.
- Student scripts passed: core-pool, core-pool-size, phase5, adaptive-bkt (72/72), phase0, phase4, phase6, phase7, phase8, auth-storage, performance, performance-screens, adaptive-mastery, recommendations.
- Phase5 production-module tests cover first-start-offline without a server-issued run, restart recovery, durable envelope repair, event reservation, ownership, minimum version, revocation skip, six-hour status caching, bounded patches and quota separation.
- Expo web export succeeded at sinag_student/dist/phase3b-check. This verifies bundling/static rendering, not Android native rendering.
- sqlmigrate 0044 output recorded in Phase3B_Migration_0044_SQL.txt. Migration applied only to local preview SQLite; PostgreSQL test DB was created/destroyed by the runner. Disposable PostgreSQL cluster stopped after verification.
- Working diff whitespace check passed. Unrelated admin/app-admin edits preserved.

## Local testing and rollout boundaries
1. Restart the local preview backend with sinag_backend/start_local_preview.ps1 (it selects local_preview_settings explicitly). Do not substitute the default settings command if Supabase must remain untouched.
2. Restart the student Expo bundler after adding expo-crypto. Custom development APKs need a rebuild if the module is not already present. Expo Go support depends on the matching SDK.
3. The refined pilot is deliberately not active or automatically linked/published. Review sinag_core/fixtures/core_pool_pilot.json; then an authorized app-admin can use activate_core_pool --release 2 --reviewer <local-app-admin-username> with --settings=backend_core.local_preview_settings.
4. In an adaptive-enabled local class, create/select a module with the pilot skill, choose Add SINAG adaptive practice, review and publish the draft. The teacher action links stable server IDs; it does not clone bundled questions.
5. Sign into the student app and synchronize class access online, without starting the activity. Turn off connectivity, open the activity, answer, leave/reopen, then reconnect. Check server-confirmed results and the offline origin audit.
6. Test revocation/patch and account switching on a physical phone before rollout. This session did not perform an Android device smoke test or a fresh APK size comparison.
7. Shared Supabase migration/activation remains a separate explicitly authorized rollout. No pilot content has been certified by a human or published by this work.

Phase 3B engineering and requested local automated checks are complete. Human content approval, physical-device smoke testing and shared rollout remain distinct release checks. Phase 4 has not started.
