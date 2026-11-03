# Phase 5 — Visual Engine Foundation: local closeout

Date: 2026-11-02. Scope: Stage 3 / Phase 5, local and isolated environments only.
Status: **local engineering closeout complete under the user's revised dependency/license gate**. Phase 6 has not started. Shared/production Supabase was not migrated, queried by the verification runners, or modified. No commit or push was performed. Native rollout validation below remains separately outstanding.

This report supersedes the earlier open checkpoint in this file. Earlier logs remain historical evidence; the `Phase5_Closeout_*` receipts below are the final results.

## Implemented


- Both apps: Expo-compatible WebView/linear-gradient dependencies, Gifted Charts, and exact dev-only pins JSXGraph 1.14.2, KaTeX 0.19.1, MathLive 0.111.1. Vendor imports are blocked through ESLint and Metro. Existing student artwork was preserved.
- Shared asset builder: pinned version checks, MIT notices, woff2-only shared font set, per-file SHA-256/byte manifest, verified/idempotent Expo asset-copy plugin, Android asset directory and secondary iOS resource-folder wiring. Both apps register the plugin.
- Native host: one persistent prewarmed engine per fixed/adaptive quest, strict file navigation and file-access settings, JSON-only bridge injection, nonce/sequence/type/schema/64 KB validation, timeout fallback, renderer-crash recovery, per-step snapshots and stale-account/step rejection. Renderer stays outside scroll/list renderers; a lint test enforces the current entry points.
- Web-only fallback: opaque `sandbox="allow-scripts"` iframe, source/nonce validation and isolated MathLive keyboard. Web CSS embeds pinned woff2 bytes to avoid opaque-origin font failures; native CSP remains unchanged. Both retain `default-src 'none'; connect-src 'none'`. Web alone allows data fonts. Web assets have their own verified manifest.
- Scratchpad: SVG/reanimated live path driven by gesture worklets, 3 pen colours, 40% highlighter, stroke eraser, RDP simplification, bounded long strokes, 300-stroke merging, 50 undo/redo entries, grid, Draw/Interact, explicit clear confirmation and owner/attempt/step-scoped local storage. No drawing data is submitted or graded.
- `math_input`: six keypad categories, KaTeX trust disabled, text-only external labels, numeric/plain-input fallback, strict backend widget/answer validation and LaTeX denylist. Publication, snapshots, fixed submissions, adaptive replay, review fingerprints and content versions incorporate widget content correctly.
- Teacher review queue: a single detail-sheet renderer; editing preserves widget configuration, answer specifications, tolerance and variables. Generic type toggles cannot silently convert a widget step.
- Assessment packs exclude widget answer specs. Offline assessment answers stay pending; practice grading is provisional. Unsupported expressions do not award credit. Final rewards/mastery remain server-authoritative.

## Final consolidated verification

| Check | Final result | Receipt |
|---|---|---|
| Full isolated SQLite suite | 441 tests, 12 skipped, no failures; 160.152 seconds. Skips are not counted as passed tests. | `Phase5_Closeout_SQLite.txt` |
| Isolated PostgreSQL selection | 78 passed, 50.059 seconds. Visual/adaptive/pack/core-pool/struggle suites plus phase1/2/6 concurrency classes. | `Phase5_Closeout_Postgres.txt` |
| Student and teacher TypeScript | Both `tsc --noEmit` passed after leaf overrides. | `Phase5_Closeout_Client_Verification.txt` |
| Student and teacher ESLint | Both passed vendor import restrictions. | Same client receipt |
| All client test scripts | 28 passed; the browser script explicitly skipped in the blanket loop and passed separately below. Total loop: 33 commands including four type/lint checks, zero failures. | Same client receipt |
| BKT / expression parity | 72/72 BKT vectors and 70/70 expression vectors passed. | Same client receipt |
| Chromium final visible dimensions | All six keypads visible at 390 x 267 pixels, no horizontal overflow. Fraction input serialization, read-only state and fonts passed, no console errors. | `Phase5_Closeout_Browser.txt`, `Phase5_Browser_Verification.json`, `Phase5_Math_Renderer.png` |
| Student Android + web export | Completed, exit 0; Android Hermes and web/SSR assets persisted to workspace output. | `Phase5_Closeout_Student_Export.txt` |
| Teacher Android + web export | Completed, exit 0 after the same safe leaf updates. | `Phase5_Closeout_Teacher_Export.txt` |
| Audit/license gate | Both apps passed the revised baseline gate; strict MIT vendor notices and approved bytes verified. | `Phase5_Closeout_Gate_sinag_student.json`, `Phase5_Closeout_Gate_sinag_teacher.json` |
| Gate negative tests | Reject new advisory IDs at unchanged counts, severity changes, vulnerable visual dependencies, failed audits, unapproved license expressions/exceptions, changed MIT notices and changed/unknown vendor assets. | Client receipt: `test-visual-supply-chain.cjs` |
| Migration 0046 | Previously reviewed state-only/no-op SQL; exercised again in isolated test databases. No shared rollout. | `Phase5_Migration_0046_SQL.txt` |

SQLite uses the isolated runner's database override. PostgreSQL used the dedicated local cluster at 127.0.0.1:55440: Django created/destroyed `test_phase3b` and the cluster was stopped afterward. These receipts cover final application code; the subsequent changes were the dependency-policy gate, CI configuration and documentation.

All six browser layouts were checked: basic, fractions, exponents_radicals, inequalities, trigonometry and scientific_notation. This is a real headless Chromium test of the sandboxed web renderer, not a physical Android WebView measurement. The final custom keyboard-container sizing fix is verified.

The exports used workspace TEMP/TMP and output directories, local-only API URL, and approved execution outside the restrictive temporary-file sandbox. The earlier EPERM failures were not dismissed as passing exports. Student Metro still reports its existing `@noble/hashes/crypto.js` package-exports fallback warning; it does not prevent the completed export. A web/Hermes export is not an installed APK or device signoff.

## Scoped dependency and license closeout

Both apps remain Expo 57.0.19 / Expo Router 57.0.18. No SDK 58 upgrade or forced audit fix was performed.

The only changed versions among existing HEAD lockfile entries are:

| Transitive leaf | Previous | Pinned override |
|---|---|---|
| shell-quote | 1.10.0 | 1.12.0 |
| follow-redirects | 1.16.0 | 1.16.2 |

Both lockfiles resolve these overrides and installed versions match. Full client tests, both type/lint checks and both Android/web exports pass with them.

| Current audit | Production dependency tree | Including dev tools |
|---|---|---|
| Student | 27 affected packages: 2 low, 14 moderate, 11 high, 0 critical | 32: 2 low, 19 moderate, 11 high, 0 critical |
| Teacher | 22 affected packages: 2 low, 11 moderate, 9 high, 0 critical | 27: 2 low, 16 moderate, 9 high, 0 critical |

These are not zero-vulnerability trees. The revised gate accepts only documented pre-existing concrete SDK 57 / Markdown / tooling advisories and rejects net-new concrete advisories or newly vulnerable visual dependencies. Critical findings from the prior receipt are removed by the leaf overrides. Remaining high findings are recorded, not concealed or described as fixed.

The baseline was generated by auditing pre-Phase-5 HEAD lockfiles at commit `c9ceb0217ee7b6252b02016a8b47792b06cf6b30` in an isolated workspace folder. `sinag_shared/visual/security/audit-baseline.json` records original lock hashes and advisory identities/severities. It is not auto-refreshed. Five additional affected development-tool entries propagate the existing minimatch advisory GHSA-g3hv-75wg-m249; they are not five new concrete advisories. The proposed minimatch fix requires a major version change and is not forced here.

License checks cover 749 student and 646 teacher installed production-classified entries, plus explicit dev-only bundled engines. The approved policy includes MPL-2.0, BlueOak-1.0.0, CC0-1.0 and Python-2.0. Existing fit-image metadata and other existing ambiguous/browser-data entries have exact package/version exceptions. Bundled JSXGraph, KaTeX and MathLive have a separate strict MIT rule: exact pins, metadata, MIT grant and notice hashes, complete vendor inventory and approved asset hashes. JSXGraph's dual-license distribution selects its MIT branch. Broader app exceptions cannot relax vendor requirements.

The new `.github/workflows/visual-phase5.yml` runs live full audits, license/vendor checks, gate rejection tests, visual tests, TypeScript and import lint. No database credentials are used by that workflow. Its YAML was parsed locally and its gate/test commands passed locally; **the GitHub-hosted workflow has not been run or pushed**. Future registry advisories can cause a later run to fail and require review.

Policy details and reproduction: `sinag_shared/visual/security/README.md`.

## Size and integrity

Native manifest: `3a4327192c80a5af7edb01d3fc79c87e482846248d0ceef9210e04865fa9ac4f`.
Web manifest: `251a3680ce7e8e04285885ea6d6883d2682bda5d8026fb84fcb762607323b09f`.

- Raw assets: 2,414,846 bytes.
- Compressed assets plus manifest: 837,489 bytes.
- Conservative native/app-bundle reserve: 1,048,576 bytes.
- Budgeted total: **1,886,065 / 2,621,440 bytes — passed**.

Both web variants and native files pass SHA-256/byte checks. This deterministic asset gate is not an actual before/after release APK size measurement.

## Separately deferred rollout checks

- Install a fresh Android development/release build containing the asset plugin; exercise keypad, drawing, eraser, grid, step reopen, rotation, small screens, process recovery and account switching on device. Expo Go alone does not install these native asset files.
- Measure the integrated Phase 5 APK size delta. The earlier Phase 0 spike is not substituted for this final build.
- Complete iOS/Xcode resource-loading validation.
- Perform the already-deferred 3 GB device cold/prewarmed timing test.
- Remote/staging/production deployment and migration verification remain outside this local authorization.

These are not falsely counted as completed. The requested three Phase 5 closeout items are complete; Phase 6 can be considered next when explicitly authorized.

## Reproduce locally

```powershell
cd D:\Sinag\sinag_student
npm run check:visual-supply-chain
node scripts/test-visual-supply-chain.cjs
npm run test:visual
node node_modules/typescript/bin/tsc --noEmit
$env:CHROME_EXE='C:\Program Files\Google\Chrome\Application\chrome.exe'
node scripts/test-math-engine-browser.cjs
$env:EXPO_OFFLINE='1'
$env:EXPO_PUBLIC_API_URL='http://127.0.0.1:8000/api/v1'
$env:TEMP='D:\Sinag\sinag_student\dist\phase5-closeout-temp'
$env:TMP=$env:TEMP
New-Item -ItemType Directory -Force -Path $env:TEMP | Out-Null
node node_modules/expo/bin/cli export --platform android --platform web --max-workers 2 --output-dir dist/phase5-closeout-export

cd D:\Sinag\sinag_teacher
npm run check:visual-supply-chain
node node_modules/typescript/bin/tsc --noEmit
npm run test:visual

cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe scripts/test_learning_flow.py
```

For PostgreSQL, configure SINAG_TEST_PG_* only for the dedicated disposable local server, then run `scripts/test_learning_flow_postgres.py` with `api.tests_visual_engine api.tests_adaptive_bkt api.tests_adaptive_pack api.tests_core_pool api.tests_struggle api.tests_phase1.ConcurrentCompletionTests api.tests_phase2.ConcurrentEventTests api.tests_phase6.ConcurrentAIWorkflowTests`. Never substitute shared application database credentials. No shared migration is required for this local closeout.
