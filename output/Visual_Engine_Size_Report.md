# Phase 0 — visual engine feasibility measurements

Date: 1 November 2026. Master plan: revision 3.

Status: APK size spike passed; 20 supplementary device samples completed without
errors; 72 draft vectors validated. **Phase 0 is not fully signed off: the
required 3 GB device acceptance check remains pending.** No Phase 1 work started.

## Scope

Only Phase 0: disposable release APK experiment, actual APK comparison,
cold/pre-warmed device measurements, and draft shared BKT vectors. No migrations,
adaptive grading, production visual screens, Core Pool publication or class flags
are implemented or activated. Original artwork is retained.

Baseline source: commit `c9ceb0217ee7b6252b02016a8b47792b06cf6b30`.
Isolated project: `dist/ap/visual0/app`. Package: `ph.sinag.spike.visual0`.
Baseline and spike use ARM64 only, release mode, Hermes, minification/resource
shrinking, the same source snapshot and toolchain. The spike includes the small
measurement launcher in its delta. It retains the original router/screens and
artwork. This is not a production signing or release-readiness exercise.

## Device and metric definitions

Available phone: Infinix X695D, Android 11, reported MemTotal 7,805,268 KiB
(approximately 7.44 GiB usable, 8 GB-class). Android System WebView
156.0.8078.47. **This is not the required 3 GB device.** The user confirmed only
a different-RAM phone is available; its results are supplementary.

- Process-cold: force-stop the isolated app before each sample. OS/file caches
  remain warm; this is not a reboot-cold Chromium experiment.
- RN mount-to-READY: JS monotonic clock before WebView render through its READY
  callback, including native WebView creation, local page load and bridge delay.
- Page-ready: browser performance clock through scripts, JSXGraph initialization,
  font readiness and two animation frames. JSXGraph init is separately recorded.
- Pre-warmed reveal: reveal the already-ready WebView and record two RN animation
  frames. This estimates reveal scheduling; it does not prove physical
  tap-to-pixel latency. It must not be called a cold load or fresh page load.
- Completed 20 successful samples, retaining failures and raw results. No account
  login, backend requests, learning submissions or existing-app logout required.

## Measurement artifacts

Ignored local outputs: `dist/visual-phase0/base.apk`, `spike.apk`,
`asset-manifest.json`, `spike-package-lock.json`, `apk-analysis.json`,
`apkanalyzer-compare.txt`, `device-timings.json`.

The required `apkanalyzer apk compare` output is retained separately from ZIP
member statistics. APK file bytes include signing/alignment overhead. Vendor
assets inside the built APK must match their manifest SHA-256 hashes, and baseline
PNG/JPG/WebP entries must remain byte-identical.

Budget: report actual bytes against the visual-engine 2.5 MB budget. No Core Pool
content is included in this spike; its separate 1 MB budget is not tested. The
master plan's combined-budget wording is inconsistent, so this report does not
silently claim combined-upgrade acceptance.

## Measured APK size

| Metric | Bytes |
|---|---:|
| Baseline release APK | 46,645,330 |
| Spike release APK | 48,003,166 |
| Actual APK delta | **1,357,836** |
| Packaged engine files, compressed | 833,708 |
| Packaged engine files, uncompressed including manifest | 2,409,613 |
| Visual engine budget | 2,500,000 |

**Pass for this Phase 0 experiment:** 1.358 decimal MB / 1.295 MiB added, with
1,142,164 bytes remaining below the 2.5 decimal MB ceiling. Both APKs contain
only `arm64-v8a` native libraries. All 237 baseline PNG/JPG/WebP files are
byte-identical in the spike. All packaged engine files match their manifest
SHA-256 hashes. The spike build completed successfully in 15m 24s.

The exact command was `apkanalyzer apk compare --different-only base.apk
spike.apk`. Its root row confirms `46645330 48003166 1357836 /`.
Durable evidence: [APK analysis](visual_phase0/apk-analysis.json),
[raw APK comparison](visual_phase0/apkanalyzer-compare.txt), and
[vendor asset manifest](visual_phase0/asset-manifest.json).

These measurements include the diagnostic launcher and the imported native chart
component, but not the future full bridge, all widget modes, finished scratchpad
or Core Pool. Future phases must rerun the budget gate; this is a feasibility
pass, not a guarantee of the final feature size.

## Measured device timings

20 samples on the Infinix X695D; 0 recorded errors. p95 uses nearest rank
(`ceil(0.95 × 20)`, the 19th sorted sample), not an interpolated percentile.

| Metric | Median ms | p95 ms | Min–max ms |
|---|---:|---:|---:|
| Process-cold RN mount to engine READY | **659.5** | **678.6** | 640.5–683.1 |
| Browser page ready (scripts, fonts, board, frames) | 487.6 | 511.2 | 476.1–513.5 |
| JSXGraph board initialization only | 91.4 | 92.3 | 89.4–95.2 |
| Pre-warmed reveal, RN two-frame estimate | **29.0** | **55.7** | 21.4–61.0 |
| Android activity `am start -W` TotalTime | 1,158.5 | 1,183.0 | 1,137–1,194 |

Every sample confirmed fonts ready and JSXGraph 1.14.2. The final phone screenshot
was inspected: the coordinate axes, point A, KaTeX formula and native chart were
visible. MathLive was loaded, but its interactive keyboard/input was not exercised;
that belongs to the later visual foundation phase.

Raw evidence: [20 device samples](visual_phase0/device-timings.json) and
[statistical summary](visual_phase0/timing-summary.json). The local screenshot is
`dist/visual-phase0/device-screen.png`. No individual student data is present.

Interpretation: retaining a prepared WebView is promising on this device. A
sub-100 ms cold-engine claim is unsupported. The cold result falls below 800 ms
on this **8 GB-class device**, but cannot establish the plan's 3 GB target.
The warm reveal result is below 100 ms for all 20 RN estimates; physical
tap-to-pixel timing, complex boards, keyboard interaction and low-memory renderer
recovery were not measured here. Activity launch and engine readiness have
different start points and must not be added together or treated as identical.

## Phase 0 checklist and boundary

- [x] D1–D7 retained as recorded in revision 3; no policy was activated.
- [x] Disposable baseline and spike release APKs built; required apkanalyzer
  comparison run; actual size, asset integrity and artwork preservation recorded.
- [x] Cold/pre-warmed experiment completed on the available phone (supplementary).
- [ ] Repeat the cold/pre-warmed experiment on the specified 3 GB Android device.
- [x] At least 40 shared BKT draft cases: 72 delivered and fixture checks passed.

No production app source, production package manifest/lockfile, database rows,
migrations, mastery rules, release flags or artwork were changed by this work.
The separate `SINAG Visual Phase 0` app remains installed for repeat testing.
No commits, pushes or deployments were performed. Other concurrent workspace
changes were left untouched.

## Draft BKT vectors

`sinag_shared/adaptive/bkt_vectors.json` contains 72 draft cases: 18 BKT updates,
15 MCQ floors, 7 placements, 4 promotions, 4 demotions, 6 hint-policy cases,
8 Fast-Track cases, 6 seed digests, 2 selection cases, 1 scaffold case and
1 terminal conflict. `check-vectors.cjs` passes fixture integrity, independent
arithmetic and digest checks. **No client/server adaptive engine parity is
claimed.** No Phase 2 engine was implemented.

Open specifications, retained explicitly in the draft:

1. D4 requires a Hard correct answer; section 2.5 allows two Medium correct
   answers when the pool has no Hard questions. These give different results.
2. SHA-256 seed derivation alone does not define PRNG algorithm, candidate order,
   digest byte order or sampling. Seed serialization is a draft, not a ratified
   selection protocol.
3. Pool exhaustion below four items conflicts with the minimum-length rule.
4. Guess rounding must be reconciled: current helper rounds to four decimals,
   while the plan's equations specify unrounded `1/k`.

## Build observations

Pinned copied vendors: JSXGraph 1.14.2, KaTeX 0.19.1, MathLive 0.111.1.
The copied asset files total 2,405,009 raw bytes before the manifest. Native
packages are selected by Expo SDK 57 inside the isolated copy only. The baseline
build completed in 18m 45s and warned about Gradle metaspace on the build PC;
this is not a phone memory measurement.

The experimental npm audit returned 29 advisories (12 high, 1 critical,
14 moderate, 2 low). The named copied vendors, WebView and gifted-charts had no
direct advisory entries in that audit. This is not a clean dependency-security
gate: transitive/tooling/runtime applicability still needs review. No automated
dependency fixes or production lockfile changes were made. Raw advisory output
is retained at `dist/phase0-spike-audit.json`.

## Source references

- [Android APK Analyzer](https://developer.android.google.cn/tools/apkanalyzer?hl=en)
- [JSXGraph source and dual license](https://github.com/jsxgraph/jsxgraph/blob/main/README.md?plain=1)
- [MathLive local asset configuration](https://cortexjs.io/mathfield/guides/integration/)

Reproduction instructions and experiment templates are under
`sinag_shared/spikes/phase0/`. Production dependencies were not changed. An npm
junction setup error required restoring the student `node_modules` from its
unchanged lockfile; restoration and student TypeScript validation succeeded.
