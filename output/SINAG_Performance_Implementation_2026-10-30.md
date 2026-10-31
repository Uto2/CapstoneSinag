# SINAG performance implementation and retest guide

30 October 2026. Builds on the approved [performance plan](SINAG_Mobile_Performance_Plan_2026-10-30.md) and [initial review](SINAG_Performance_Review_2026-10-30.md).

## Implemented

- **Backend:** request-scoped bulk inputs for curriculum availability, including unpublished ancestors, prerequisite graphs, mastery evidence, completions and individual overrides. The existing central policy continues to make the decisions. Teacher class lists select their teacher and aggregate enrollment counts. Assignment serializer fields share one scoped lookup.
- **Shared mobile reads:** TanStack Query supplies in-memory freshness, concurrent request deduplication and garbage collection. A session adapter isolates every cache by account/session epoch; responses cannot cross account changes. Cached values omit Axios authorization/config objects. Reads expire after 30 seconds by default; class lists/catalog use 60 seconds. This does not cache quiz grading or replace durable downloaded content/submission storage.
- **Mutation behavior:** successful writes invalidate display reads. A concurrently superseded GET can repeat once, safely, to obtain current data. Generic writes are not automatically retried. Logout clears read caches; class joining clears the previous class snapshot. Definitive access failures purge cached display data.
- **Student:** Home, Library and Skill Tree share curriculum reads. Profile and achievements reuse shared reads; leaderboard keys distinguish ranking scope; the Shop catalog can reuse its response while balance/inventory reads for purchasing remain direct. Existing banners, frames, artwork, colors and layouts are retained.
- **Loading:** loaded content stays visible during eligible refreshes. Library renders curriculum before slower homework completes, with separate pending/error states. Teacher class header does not wait for roster/curriculum; the workspace loads roster or curriculum/skills when its tab is selected. Active screens refresh on navigation focus and app foreground. Late responses are guarded after blur, route/account changes or newer requests.
- **Smaller responses:** student homework listings opt into `?summary=1`, omitting nested problems/steps/hints. Existing full responses remain compatible. `/modules/<id>/student-summary/` returns one authorized module header/progress summary, avoiding a class-wide response just to locate one module. The existing downloaded library can supply an offline header if that new route was not previously visited; a denial or online-required request cannot use that fallback.
- **Diagnostics:** optional sanitized backend timing/query counts and `Server-Timing` headers; optional mobile read timings and a cache-bypass flag. Benchmark fixtures use synthetic, in-memory SQLite only.
- **P5 rendering follow-up:** teacher Content now windows skill rows through a `SectionList`, retaining term/order/actions and the existing style. Fixed-name opt-in journey diagnostics and a collector record JS section readiness separately from native frame traces. See the [same-phone comparisons and limits](SINAG_P5_Rendering_Followup_2026-10-30.md).

## Measured query changes

| Endpoint | Fixture | Before | After | Reduction |
|---|---|---:|---:|---:|
| Student curriculum | 10 modules | 46 | 9 | 80% |
| Student curriculum | 30 modules | 126 | 9 | 93% |
| Teacher class list | 10 classes | 21 | 1 | 95% |
| Teacher class list | 30 classes | 61 | 1 | 98% |

The optimized basic curriculum stays at 9 queries for 1, 10 and 30 modules; class lists stay at 1. Query-budget tests guard against row-by-row SQL growth, and parity tests compare bulk decisions with individual policy decisions across locks, prerequisites, cycles, completions and overrides. These counts exclude authentication/middleware and do not establish live PostgreSQL or Android response times. Single local timing samples are not a release latency benchmark.

## Local verification

- Backend learning-flow suite: **310 tests, OK, 7 skipped**. Existing PostgreSQL-specific/concurrency verification remains separate.
- Student and teacher TypeScript checks: passed.
- Student phase 0/4/5/6/7/8, auth-storage and native-layout checks: passed.
- Teacher phase 7/8 and auth-storage checks: passed.
- New performance checks in both apps: concurrent GET deduplication, freshness, forced refresh, stale reads, mutation races/invalidation, scope filters, denied access, account ABA, logout, diagnostic bypass and production API adapters. Student checks also cover offline module-header fallback and online-required/denied rejection.
- New controlled screen checks: Library remains usable while homework waits/fails; teacher header renders while roster waits; pending sections do not claim empty results; roster entry avoids unrelated curriculum reads; late Library responses cannot update an inactive screen. These use production components with controlled host/hook/network mocks, not a physical Android renderer.
- Android JavaScript/Hermes exports in both apps: passed. Exports are not installed APKs and do not prove frame rate, startup latency or release-device acceptance.

## Start the updated local apps

Dependencies and lockfiles now include `@tanstack/react-query` in both mobile apps. On this workstation they have been installed. Other team members should run `npm ci` in each app after receiving the changes.

1. Restart the existing Django development server using its normal private environment:

   ```powershell
   cd D:\Sinag\sinag_backend
   .\venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000
   ```

2. Restart student Expo in a second terminal:

   ```powershell
   cd D:\Sinag\sinag_student
   node node_modules/expo/bin/cli start --clear
   ```

3. Restart teacher Expo in a third terminal:

   ```powershell
   cd D:\Sinag\sinag_teacher
   node node_modules/expo/bin/cli start --clear
   ```

   Accept/select a separate free Metro port if the other app is already using the default port. Open each app's QR code in Expo Go on the Android phone. Use the PC LAN address for the API, on the same reachable network. Private API configuration is unchanged.

No new migration is introduced or required. No shared application records or credentials were changed by this work.

## Retest the experience on Android

1. Student: open Home, Library and Skill Tree; return between them several times within 30 seconds. Previously loaded data should appear without replacing the screen with a blocking spinner. Pull-to-refresh should still request current data.
2. Open a module, return, reopen, answer/complete an activity and revisit Library/Home. Progress must reflect the confirmed server result after refresh; pending/offline work remains pending.
3. View class and school rankings in rapid succession. The selected scope must match its rows; a late response must not replace the current scope.
4. Teacher: open the dashboard, a class, Students, Content and Insights. The class header should become available independently of slower sections. Return to the dashboard and reopen the class. Publish/lock/change content, then verify the student sees the updated state after refresh and the server rejects a newly forbidden action.
5. Test logout and another account, offline/reconnect and background/foreground. The next account must not see the previous user's cached data. Existing queued work stays owned by its original account.
6. Confirm Shop/Ranks/Profile/login designs are preserved; purchases and grading still require server confirmation.

Do not clear app storage to conduct this comparison if it contains unsynced learning work.

## Optional measurements

Run the safe backend benchmark:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe scripts\profile_learning_performance.py
```

Run new client checks:

```powershell
cd D:\Sinag\sinag_student
node scripts/test-performance.cjs
node scripts/test-performance-screens.cjs

cd D:\Sinag\sinag_teacher
node scripts/test-performance.cjs
```

For backend route timings set `SINAG_PERFORMANCE_LOGS=True` in the private environment, then restart Django. It logs route templates, status, app/SQL duration, query count and response bytes. It does not log SQL statements, parameters, bodies, credentials or student identifiers. Disable after diagnosis; profile middleware measures database time on the default connection and does not separately identify connection setup.

For mobile timing logs set `EXPO_PUBLIC_PERFORMANCE_LOGS=true`; for a read-cache comparison set `EXPO_PUBLIC_DISABLE_READ_CACHE=true`. Restart Expo with `--clear` after changes. These flags are public build settings, not secret storage; leave them unset/false for ordinary use. Do not interpret read-wrapper timing as navigation frame time.

## Remaining gates

P1 instrumentation and synthetic baselines, P2 backend optimization, and the core P3/P4 caching/loading changes are implemented. P5 has installed-app evidence on an Android 11 phone: authenticated view-only checks, native traces, repeated teacher comparisons, and a verified student cache-on/bypass/restored comparison with thirty samples per journey. Student warm JS readiness returned near 80 ms when caching was restored versus about two seconds in bypass; these are not physical tap-to-pixel measurements. The windowed teacher curriculum reduced observed median readiness and mount work, while tail stalls remain. See [current device evidence](SINAG_P5_Android_Verification_2026-10-30.md) and the [rendering follow-up](SINAG_P5_Rendering_Followup_2026-10-30.md). P5 acceptance and P6 remain open for tail/frame investigation, cold/pixel-level measurements and complete device/offline/account-switch/mutation rollout flows.

Next evidence should come from the same Android phone, class data and network, with at least 30 runs per key journey in an installed release build. Investigate rendering/images, database connection setup or pooling only if those measurements justify changes. No asset compression, UI redesign, native runtime tuning, production deployment, migration or shared database seeding was performed.
