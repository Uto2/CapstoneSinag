# P5 rendering and readiness follow-up

30 October 2026. Status: rendering and cache comparison batch complete; broader P5/P6 acceptance remains open. This supplements the [main verification report](SINAG_P5_Android_Verification_2026-10-30.md).

## Evidence and interpretation

The connected Infinix X695D reports active display mode 1 at **90 Hz**, with an 11,111,111 ns SurfaceFlinger refresh period. Its frame budget is approximately **11.1 ms**. Earlier 18–20 ms frame percentiles therefore exceed this device's active budget. The display configuration was read, not changed.

Separate eight-second teacher captures in the same observed class produced:

| Section | Attached native views | Frame p95 | Frame p99 |
|---|---:|---:|---:|
| Students | 82 | Unavailable | Unavailable |
| Content | 320 | 20 ms | 61 ms |
| Homework | 60 | 10 ms | 10 ms |
| Insights | 102 | 10 ms | 36 ms |

The Students capture selected an already active tab and rendered no frames; Android's empty-histogram sentinel was discarded. This is not proof of zero rendering latency. Other rows are exploratory captures, not repeated journey latency benchmarks.

The Content Perfetto trace contains a **62.98 ms** `MountItemDispatcher::mountViews` slice on teacher UI thread 6589, with a nested **35.68 ms** update-state batch of 115 instructions. These identify UI mounting work worth reducing. The trace importer also reports vendor scheduling-state errors (`task_state_invalid`); no CPU scheduling conclusion is drawn from those entries. Traces are kept locally and were not uploaded. Android documents that `gfxinfo` can cover only part of an app's rendering; native diagnostics and readiness measurements must be interpreted separately. [Android rendering guidance](https://developer.android.com/topic/performance/vitals/render), [Perfetto tracing](https://perfetto.dev/docs/getting-started/system-tracing).

Raw captures: ignored `output/android-performance/teacher-sections-20261030-203540/`.

## Implemented changes under verification

- Teacher Content uses a `SectionList` of skill rows instead of mounting all curriculum rows inside one `ScrollView`. It begins with two rows, uses bounded batches and indexes modules by skill once per data change. Term controls, order, module/item actions, review behavior and colors remain in place. Locked terms contribute no content rows.
- Opt-in `EXPO_PUBLIC_JOURNEY_METRICS=true` measures fixed, identifier-free journey names. It times the JavaScript press handler through primary content readiness and two animation-frame opportunities. It does **not** include native input dispatch before that handler or establish actual pixel presentation. Blur, cancellation and superseded samples cannot produce a completed reading. Ordinary builds leave it disabled.
- Native build tooling now declares shared TypeScript and the snapshot `.env` as bundle-task inputs. Previously Gradle could reuse a bundle after only a sibling shared file changed. The first diagnostic package lacked the marker and its failed run was rejected; the corrected compiled bundle was checked for the marker before measurements restarted.

The experimental shell accessibility timing probe was killed on this handset and yielded no accepted measurements. No device protection was disabled to run it. JavaScript readiness and native frame traces are the supported measures in this batch.

## Validation

Both app type checks passed. Controlled production-component checks verify all thirty skill rows remain ordered, locked terms stay empty, initial mounting is bounded and an item control retains its original server action and item ID. Journey-metric checks cover disabled mode, frame scheduling, cancellation, supersession, blur and allowed output fields. Backend code and schema have not changed in this batch; the preceding full backend suite was 313 tests with seven skips.

## Comparison results

The instrumented baseline completed thirty roster/content navigation cycles. Roster: median **87.9 ms**, p95 **1,697.9 ms**. Content: median **259.1 ms**, p95 **1,864 ms**. Raw evidence: `output/android-performance/journeys-teacher-20261030-204732/journeys.json`.

For these teacher hooks, readiness waits for the section request/refresh to finish even when retained content is already visible. These numbers therefore describe **section-settled JavaScript readiness**, not first usable content, a blank-screen wait or pixel presentation.

The revised installed APK completed the matching thirty cycles (`journeys-teacher-20261030-205257`):

| Section-settled JS metric | Before | Windowed |
|---|---:|---:|
| Roster median | 87.9 ms | 85.2 ms |
| Roster p95 | 1,697.9 ms | 1,531 ms |
| Content median | 259.1 ms | 207.3 ms |
| Content p95 | 1,864 ms | 1,920.5 ms |

Content's observed median is about 20% lower; its p95 is slightly worse. This is one sequential comparison, not randomized repeated experiments or a guaranteed improvement for every phone/class/network. Long refresh-inclusive outliers remain unresolved. Native scroll checks also reached all three trimester headers and the footer in two swipes, without operating any edit/publish/lock controls (`teacher-scroll-20261030-205540/scroll.json`).

The revised Content trace (`teacher-sections-20261030-205141`) produced the following exploratory comparison:

| Content diagnostic | Original list | Windowed list |
|---|---:|---:|
| Attached native views | 320 | 279 |
| Longest UI mount batch | 62.98 ms | 28.98 ms |
| Longest teacher `Choreographer#doFrame` slice | 120.39 ms | 91.23 ms |
| Native frame p95 | 20 ms | 10 ms |
| Native frame p99 | 61 ms | 97 ms |

Typical frame costs and mount batches decreased in this capture, while the frame-histogram p99 worsened. The revised trace still has a **70.43 ms draw** slice. One pair of short traces does not establish a stable speedup or resolve all tail stalls; the outlier work remains open. The Content screenshot was visually checked against the existing layout. Other sections varied too (for example Homework p95 10 → 12 ms), another reason to retain repeated measurements and avoid a broad claim from one capture.

P5/P6 acceptance remains open for pixel-level tap-to-content timing, cold content journeys, further teacher tail/frame investigation, account switching/offline/full mutation flows and controlled rollout. The student warm cache-on/bypass/restored comparison is complete. No shared database fixtures or migrations were applied. Test automation did not edit curriculum, submit answers, publish/assign content, purchase items or operate term/roster controls. Normal operator logins and token refreshes remain part of using the apps.

## Student cache comparison

The cache-enabled installed student build completed thirty Library/Skill Tree cycles (`journeys-student-20261030-211843`). Library JS readiness: median **85.9 ms**, p95 **122.4 ms**. Skill Tree: median **75.1 ms**, p95 **99.7 ms**. These warm-read measurements are not physical tap-to-pixel timings; they include neither cold startup nor subsequent homework readiness in Library.

The purported environment-only bypass builds were rejected before installation because their APK hashes matched the cache-enabled APK despite the changed flag. Gradle had rerun the bundle task, and an explicit Metro reset still did not produce a changed policy. The precise env-transform cause is unresolved. The internal-build helper now compiles only that public cache switch to an explicit Boolean in the isolated `serverReads.ts` copy; the main source file is untouched. Metadata records `compiled_cache_enabled` and the generated adapter SHA-256 in addition to the source fingerprint. Tooling regression checks cover both values. The accepted comparison must have a changed compiled policy, not merely a changed metadata flag; no cache benefit is inferred from an ineffective variant.

The corrected bypass APK has a different package hash from the archived cache-enabled APK with the same source basis. Hermes disassembly confirms the student `SessionReads` constructor receives a cache-enabled Boolean of `true` in the baseline and `false` in the bypass. Evidence is kept in ignored `dist/perfetto-tools/cache-flag-bytecode-evidence.json`. The bypass installed successfully without clearing data and completed its thirty-cycle run; the cache-enabled APK was restored afterward.

The restarted bypass run completed successfully (`journeys-student-20261030-213542`), with thirty samples per journey. Its installed APK hash, source basis and curriculum-header fingerprint were checked against the cache-enabled run.

| Warm JS readiness | Cache enabled | Verified bypass | Cache restored |
|---|---:|---:|---:|
| Library median | 85.9 ms | 1,996.4 ms | 80.9 ms |
| Library p95 | 122.4 ms | 3,452.5 ms | 121.4 ms |
| Skill Tree median | 75.1 ms | 1,941.1 ms | 73.4 ms |
| Skill Tree p95 | 99.7 ms | 3,030.2 ms | 108.4 ms |

Caching substantially reduced repeat-navigation readiness in this sequential same-phone A/B/A comparison. All three runs have thirty samples per journey, the same source basis and matching curriculum-header fingerprints. The restored run (`journeys-student-20261030-213916`) also verified its installed APK hash and returned near the original cached timings. It does not eliminate the network cost of uncached/stale reads. Results are not cold-start, physical tap-to-pixel or population-wide latency claims; the listed Library marker covers curriculum readiness rather than the separate homework response. The phone and default student test artifact are left cache-enabled; the bypass APK is archived separately.

An interruption ended the initial verified bypass run after seventeen logged cycles; it has no accepted completed-run summary. The restarted reusable collector checkpoints samples and checks the installed base APK SHA-256 against its selected metadata before issuing navigation input. Partial runs remain marked running/failed and are not counted as a completed thirty-cycle benchmark.

Reproduce installed diagnostic journeys from `D:\Sinag` with an already signed-in test account:

```powershell
# Build with -JourneyMetrics, install the resulting isolated APK, then select
# the exact metadata for the installed variant. Do not use an Expo Go session.
.\sinag_backend\venv\Scripts\python.exe sinag_shared/scripts/measure-navigation-readiness.py student --cycles 30 --variant cache-enabled --build-metadata '<installed-build-performance-build.json>'
```

Use `teacher` for the roster/content comparison. The collector writes only sanitized timing/build summaries, plus local frame counters; it does not export screen text, passwords, raw tokens or student records. Expected control labels must be present before any navigation input is issued. The class/grade header is compared through a fingerprint rather than saved as text. Its default measured journeys do not grade, purchase, publish or modify records.

## Teacher startup completion

Thirty process-cold activity launches in the corrected, signed-in teacher APK completed with a **230 ms median / 261 ms p95** activity draw (`measurements-20261030-214154/teacher-startup.json`). Each accepted launch retained a healthy foreground window after the health check; the final UI hierarchy confirmed the signed-in class dashboard and no password login form. These measure activity drawing, not JavaScript readiness or fresh class data. They are not comparable to the signed-out student startup numbers as a product ranking, and do not establish cold-content acceptance. Earlier crash/failed-health diagnostic runs remain rejected.
