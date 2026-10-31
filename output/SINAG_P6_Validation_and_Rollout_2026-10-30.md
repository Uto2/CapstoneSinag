# P6 validation and controlled rollout

30 October 2026. Status: validation in progress; no production deployment or wide-release approval claimed.

This is performance stage P6, separate from the older feature Phase 6. The preceding [P5 evidence](SINAG_P5_Rendering_Followup_2026-10-30.md) still contains unresolved teacher tail/frame stalls and does not establish physical tap-to-pixel targets.

## Changes

The shared screen-refresh hook now invalidates outstanding screen callbacks immediately on background/inactive transitions, refreshes once when active again, and ignores duplicate active events. A route focused while the app is backgrounded waits until foreground before starting work. Cleanup on blur/unmount remains in place. This affects student and teacher screens that use the shared hook; it does not alter grading, reward policy or the durable outbox.

`sinag_shared/scripts/test-read-refresh.cjs` reproduces the original background-cancellation failure and verifies the correction, foreground refresh, duplicate suppression and hidden-route behavior.

## Real HTTP workflow regression

`api/tests_performance_rollout.py` starts a disposable Django test server on loopback and passes generated test credentials to the Node bridge through stdin. It enforces in-memory SQLite before creating fixtures. No fixture records, schema migrations or benchmark writes go to Supabase; test credentials/tokens are never written to reports or fixtures.

`sinag_shared/scripts/test-rollout-http.cjs` loads the production student/teacher API, TanStack read policy, session scope and student queue modules with actual Axios HTTP. Native storage is an in-memory host substitute, so this is API/adapter integration coverage, not physical SecureStore/disk/render proof.

The integrated scenario passed:

1. Teacher/student login; student warms an empty unpublished curriculum.
2. Teacher publishes and assigns; explicit student refresh sees the new curriculum/homework. Cross-device changes are not represented as instant push invalidation of another app's fresh memory cache.
3. A real run starts. A simulated student transport failure leaves its stable answer event pending in the production outbox; server observations remain zero.
4. Student B cannot see or replay Student A's queued answer. Returning to A retains the work.
5. Reconnection replays through real Django grading. Only a matching server receipt clears the outbox. Replaying the same event leaves exactly one interaction.
6. Finalization updates the student's cached curriculum progress and the teacher's completed-homework analytics.
7. Expired student/teacher access tokens refresh through real server endpoints.
8. A teacher term lock blocks a new student start despite a warm cache. The denied module read purges cached display data.
9. Student B has its own zero completion and cannot read A's report; another school's student cannot start the activity. Another teacher cannot read the first class's analytics.

## Verification matrix

| Area | Local integration/regression | Installed Android |
|---|---|---|
| Authorization, assignment, completion and results | New real HTTP workflow passed; full suite rerun pending | Prior view-only checks passed; full mutation flow with dedicated pilot test records remains open |
| Account/session cache isolation | Production adapter and outbox checks passed, including real HTTP account changes | Physical account-switch/outbox check still requires separate operator test sessions |
| Offline pending/replay/error separation | Production outbox replay passed against Django; existing phase 0/4/5 client checks passed | Connectivity/recovery smoke check pending updated APKs |
| Background/foreground/blur | New lifecycle regression passed | Updated APK smoke check pending |
| Student/teacher types and existing client checks | Both type checks and all existing app scripts passed before packaging; affected checks rerun for the hook | Updated native builds in progress |
| Performance comparison | P5 same-phone traces and thirty-sample comparisons recorded | Teacher tail/frame work still open; no broad latency acceptance |
| PostgreSQL-specific/concurrency coverage | Seven existing checks skipped in SQLite | Separate staging/isolated PostgreSQL verification required |

## Commands

From `D:\Sinag`:

```powershell
# In-memory SQLite; includes the new loopback HTTP test when both apps have npm ci.
.\sinag_backend\venv\Scripts\python.exe sinag_backend/scripts/test_learning_flow.py

node sinag_shared/scripts/test-read-refresh.cjs
node sinag_shared/scripts/test-journey-metrics.cjs
node sinag_shared/scripts/test-android-performance.cjs
```

Run each app's TypeScript and existing `scripts/test-*.cjs` checks as described in README. The HTTP integration needs loopback sockets; a sandbox that denies local networking must explicitly allow that test rather than accepting a skipped/failed workflow as a pass.

## Controlled rollout and rollback

Use the isolated APKs for operator checks first. Keep cached display data distinct from server-confirmed grades and results. Cold/expired-cache failures must remain explicit, and pending submissions must retain their original owner/event IDs.

Before expanding to a tester group: use approved dedicated class/accounts for a complete native teacher publish/assign → student answer/complete → teacher results walk-through; test logout/account switching with pending work, refresh/reconnect and access revocation; run the isolated PostgreSQL checks; review P5 tail stalls and record tester acceptance. Do not interpret the local HTTP bridge as completion of those device/operational gates.

Rollback is an application-build rollback with the same package/signing identity, retaining app data. No database migration was introduced in this batch. Internal APK archives and hashes are under ignored `output/android-performance/<run>/archive/`. Verify package/hash/signature before installation; never uninstall, clear storage or discard pending answers to conduct rollback. `EXPO_PUBLIC_DISABLE_READ_CACHE` is a display-read diagnostic bypass, not a switch for disabling ownership, server validation or the durable outbox. Snapshot tooling explicitly compiles and records the internal cache switch because environment-only comparison variants previously proved ineffective.

No repository push, public distribution, production migration or production configuration change is part of this validation batch.
