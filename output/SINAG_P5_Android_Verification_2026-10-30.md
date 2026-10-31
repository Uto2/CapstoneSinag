# P5 Android performance verification

Date: 30 October 2026. Status: in progress; no installed-app timing acceptance is claimed yet.

Latest rendering/readiness work: [P5 follow-up with per-section traces and repeated comparisons](SINAG_P5_Rendering_Followup_2026-10-30.md). This adds a windowed teacher curriculum list and opt-in diagnostics; it does not establish pixel-level navigation acceptance.

## Verified environment

- ADB now detects an authorized physical phone: **Infinix X695D**, Android 11 / API 30, arm64-v8a supported, 1080 × 2460 display. Device serials are omitted from reports.
- Android SDK platform/build tools 36 are installed. Android Studio's JDK 17 is available.
- The student and teacher Expo projects initially had no generated Android projects or package IDs. Separate ignored snapshots are generated for native performance testing.
- Internal packages are `ph.sinag.performance.student` and `ph.sinag.performance.teacher`; both APKs built, passed package/signature/profile verification and were installed. Ordinary apps and Expo Go are not replaced.
- The snapshot API endpoint is the reachable-PC configuration `http://192.168.254.110:8000/api/v1`. HTTP is enabled only in the isolated local-test manifest; this is not a production network configuration.

## Database network measurement

Five fresh PostgreSQL connections and three `SELECT 1` operations per connection completed successfully. No application records were read or written.

| Metric | Result |
|---|---:|
| Fresh connection median | 641.2 ms |
| Fresh connection range | 503.1–778.7 ms |
| Connected `SELECT 1` median, 15 samples | 71.0 ms |
| Connected `SELECT 1` range | 60.6–89.0 ms |
| Configured connection reuse | 0 seconds |

This confirms a meaningful backend-to-database network/connection cost. These are small exploratory samples, not endpoint p95 or phone navigation timings. The previous query reduction avoids repeated network round trips. Do not extrapolate these measurements into a guaranteed app response time.

Connection pooling/reuse should be evaluated with the intended server deployment and Supabase limits; Django's development server is not a valid substitute for that deployment. No production connection settings have been changed.

## Native build work

- The student native snapshot generated successfully after correcting the build helper's working directory for relative icon paths.
- Initial Gradle compilation reached native configuration, then stopped because no NDK was installed. NDK 27.1.12297006 and CMake 3.30.5 were obtained from Google's package catalog with archive checksum verification. Existing SDK license configuration is used; scripts do not auto-accept new licenses.
- The first SDK copy exhausted C:. Only that attempt's incomplete NDK version folder was removed; the verified complete toolchain now lives under ignored `D:\Sinag\.android-toolchain\sdk` with version-specific links in the existing SDK. About 2 GB was restored on C:. New Gradle caches/temp files use D:; original C: caches and existing SDK packages were retained. This 8 GB PC uses bounded Gradle/C++ workers during compilation.
- Teacher native generation reported that `expo-system-ui` was needed for the declared light interface. The SDK-matched module was installed in the teacher project; its UI design is retained.
- Performance snapshots use release-mode JavaScript, minification/resource shrinking, a shell-profileable manifest and local debug signing for internal testing. They are not Play Store releases or production signing credentials.
- Shared application code is copied into new snapshots; dependencies are linked locally. Private `.env` files, credentials, database snapshots and ordinary app data are not copied. The snapshot writes only its public API/cache flags.

## Reproducible tools

From `D:\Sinag`:

```powershell
# Build one internal APK; the first run may download Gradle/Maven/native tools.
powershell -NoProfile -ExecutionPolicy Bypass -File sinag_shared/scripts/build-android-performance.ps1 -App student -ApiUrl http://192.168.254.110:8000/api/v1
powershell -NoProfile -ExecutionPolicy Bypass -File sinag_shared/scripts/build-android-performance.ps1 -App teacher -ApiUrl http://192.168.254.110:8000/api/v1

# Verify package, release/profile flags, signature and hash; install only the test app.
# Replace the path with the performance-build.json emitted by the successful build.
powershell -NoProfile -ExecutionPolicy Bypass -File sinag_shared/scripts/install-android-performance.ps1 -BuildMetadata '<path-to-performance-build.json>' -Install

# After installation, inspect only the selected performance package.
powershell -NoProfile -ExecutionPolicy Bypass -File sinag_shared/scripts/measure-android-performance.ps1 -App student -Mode Inspect

# Thirty process-cold activity launches; this stops only the test app's process.
powershell -NoProfile -ExecutionPolicy Bypass -File sinag_shared/scripts/measure-android-performance.ps1 -App student -Mode Startup -Repetitions 30

# Capture native frame counters while the operator navigates for 20 seconds.
powershell -NoProfile -ExecutionPolicy Bypass -File sinag_shared/scripts/measure-android-performance.ps1 -App student -Mode Frames -CaptureSeconds 20
```

Use the PC's current LAN address if it changes. Tools require the installed Android SDK and exactly one authorized device, or an explicit device selection. Generated native snapshots/logs are under ignored `dist/`; APKs and raw measurement reports are under ignored `output/android-performance/`. No tool automatically uninstalls an app or clears its data.

`-CacheDisabled` builds a comparison variant with read-cache bypass. That comparison isolates the caching effect; it is not the old pre-optimization backend. Keep API/data/device/network conditions equal.

The read-only database sample can be repeated separately:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe scripts\profile_database_latency.py --samples 5
```

## Measurement limits and remaining work

- The student APK rendered its original login UI, accepted the operator's login, and completed view-only checks across Home, Library, Skill Tree, Ranks, Profile, Shop and a module. No answers, purchases or completion mutations were performed.
- Thirty signed-out student process-cold launches measured a **1,069.5 ms median / 1,116 ms p95** activity draw. This is an optimized-build baseline; there is no equivalent pre-change APK measurement. The app was separately observed remaining functional after startup.
- Warm student navigation (three cycles / 18 tab selections, 33.8 seconds) produced **766 rendered frames, 128 marked janky (16.71%), 18 ms p95 and 38 ms p99** in `gfxinfo`. Each target tab had been observed selected, without the sampled blocking loading/error markers. Native frame diagnostics are exploratory and do not measure tap-to-content response time. Further rendering investigation remains open.
- After reconnection and operator login, the corrected teacher APK passed view-only Dashboard → class → Students / Content / Homework / Insights checks. Each section heading was observed without its section-error or pending marker. Three warm cycles / 12 tab selections over 23.89 seconds produced **1,283 frames, 547 marked janky (42.63%), 19 ms p95 and 25 ms p99** in `gfxinfo`. These counters identify a rendering follow-up; they are not navigation-response percentiles or proof of a before/after speedup. No publish/assign, term lock, roster edit, generated lesson approval or grading operation was performed.
- The teacher APK initially crashed on Android because its API adapter read `window.location.origin` whenever `window` existed. React Native defines `window` without a browser location. The adapter now checks the platform and optional location; a production-adapter regression reproduces that native environment. The first teacher timing file is explicitly marked invalid and its summary removed. The corrected APK rebuilt, installed and visibly rendered its login screen. An initial replacement startup collection stopped because the requested window diagnostic returned no foreground information on this Android version; that run remains rejected. The collector was corrected to use the working full window diagnostic before the subsequent accepted run below.
- Subsequent accepted teacher startup verification is complete: thirty signed-in process-cold launches, **230 ms median / 261 ms p95** activity draw, with a healthy foreground window after each launch and the signed-in dashboard observed at the end. Raw evidence: `measurements-20261030-214154`. These are activity-launch readings, not time to fresh class data; earlier rejected runs remain rejected.
- Startup collection uses Android `am start -W` activity-launch timing. It does not establish time to useful content; operating-system caches are not reset. Report missing readings as unavailable, not zero.
- Native frame counters cover an operator-controlled window. They do not prove JavaScript readiness, data freshness, independent mastery or learning outcomes.
- Authentication in each isolated app requires the operator's login. Do not copy tokens from Expo Go, request passwords in reports or erase unsynced work.
- The updated installed student APK also passed its module-opening check after the correct student session was established. The early screenshot visibly shows the cached module header with a smaller content-loading panel; the settled screenshot shows the content list without an error or remaining loader. The hierarchy sampled after the early screenshot already found content ready, so its `early_content_pending_observed=false` is not a claim that no loading panel appeared. These are functional captures, not a measured navigation-response percentile.
- The [rendering follow-up](SINAG_P5_Rendering_Followup_2026-10-30.md) completed thirty-cycle teacher comparisons and a verified student cache-on/bypass/restored comparison. Warm Library/Skill Tree JS readiness returned near 73–86 ms with caching versus 1.94–2.00 seconds in bypass. Caching is restored on the phone and in the default student test artifact. The windowed teacher list has lower observed median readiness/mount costs, while tail stalls remain.
- Remaining: physical tap-to-useful-content/cold-content measurement, further frame/tail investigation, account switching, backgrounding, offline and full mutation-flow checks on native builds.
- P5 and P6 remain open until installed-app measurements and authenticated flows have been evaluated. The earlier 300 ms warm-tab and 2-second first-content goals remain targets, not achieved results.

References: [Expo local release builds](https://docs.expo.dev/guides/local-app-production/), [React Native profiling](https://reactnative.dev/docs/profiling), [Android benchmark target configuration](https://developer.android.com/topic/performance/benchmarking/macrobenchmark-overview).

## Additional bottleneck found and fixed during P5

The student item-detail list used after opening a module still repeated policy/serializer queries. A synthetic published-note fixture measured **11 / 92 / 272 queries for 1 / 10 / 30 items**. It now uses **9 queries at each size** (about 97% fewer at 30 items), through the same request-scoped policy inputs used by the curriculum summary. Distinct generated quests may require additional review checks; the benchmark does not claim nine queries for every possible content mix.

Review outcomes are reused only within one request; submission/grading paths continue their own current authorization checks. Completion flags use the requesting student's evidence. New tests cover query growth, other students' completions, draft/unreviewed content, approved AI content, locked terms and another school's student. After the module-summary follow-up, the full backend suite passed **313 tests, 7 skipped**; no migration was introduced. New mobile read/screen checks and Android-tooling guard checks also passed.

The first module opening also exposed a full-screen wait for a header already present in the same student's curriculum cache. The screen now paints that metadata immediately while displaying an explicit content-loading state. Item actions wait for detail loading; a failed/denied request shows the error, and departed screens ignore late responses. The single-module summary resolves its current authorization policy once and joins related class/teacher/skill records, removing duplicate policy work without caching a write authorization decision.

Both corrected APKs rebuilt and installed successfully. The teacher replacement rendered the existing login UI; `sinag_teacher/src/app/index.tsx` and `app.json` have no working-tree diff. ADB temporarily reported the phone offline, interrupting the first student update attempt. USB reconnection and a restart of the PC's ADB service restored the authorized transport; authenticated teacher observation and the student update then succeeded. No account data was cleared.

After the student update, its retained session displayed a teacher dashboard. This is the student application's existing role-aware routing, separate from the standalone teacher package. That teacher session initially prevented student-account module verification; the test tools did not copy sessions between packages or silently log the operator out.

The later foreground check identified `host.exp.exponent` (Expo Go), explaining the session mismatch during handoff. Test navigation was withheld while that app was foreground. The exact installed Student Performance APK was then opened at its login screen; its login is separate from Expo Go. After the operator signed in there as a student, the final module check succeeded. Evidence: `student-module-20261030-202422/module-check.json`, `module-early.png` and `module-settled.png` under ignored `output/android-performance/`.

Raw evidence is ignored under `output/android-performance/`: student startup `measurements-20261030-151826`, student navigation `student-navigation-20261030-152736`, and the rejected teacher file `measurements-20261030-154402`. Screenshots can contain the operator's own class/profile data; keep those artifacts private and out of Git.

Teacher authenticated evidence: `teacher-navigation-20261030-155928/navigation.json` and sibling private screenshots/frame counters. The interrupted replacement startup file `measurements-20261030-154955` also remains invalid; a missing health diagnostic was not substituted with a successful result.
