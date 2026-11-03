# Phase 6 — Wave 6A verification report

Date: 2026-11-02. Scope: Stage 4.1 / 4.3 / Phase 6 Wave 6A, local/isolated environments only.

**Status: Wave 6A implementation and local automated gates passed. Physical Android performance/device sign-off remains open.** No connected device was listed by ADB. No shared/production database was accessed or changed by the verification/migration commands. Wave 6B and Phase 7 have not started. No commit or push was performed.

## Delivered behavior

| Mode | Implemented interactions | Mirrored grader kinds |
|---|---|---|
| cartesian | Point dragging, two-point line and slope/intercept controls, vertex-plus-point parabola, centre/radius circle, half-plane shading with solid/dashed boundary and side toggles, intersection of two given lines, translation/rotation drag handles, reflections and degree rotation | point, line, parabola, circle, region, transform, intersection |
| geometry | Draggable vertices; regular 5/6/8/10-gons and irregular polygons; interior/exterior angle arcs; movable/rotatable protractor; compass-radius controls and bisector/perpendicular-bisector/perpendicular/parallel construction actions; right-triangle leg builder; congruence/similarity correspondence marks | angle, polygon, construction, congruence |
| chart | Native Gifted Charts bar/line/pie and cumulative histogram/ogive; SVG box-and-whisker; accessible value selection and numeric completion | value_read, chart_complete |
| stem_leaf | Native table with displayed key, row/leaf fields and leaf addition/removal | table_cells |
| number_line | 1D point placement, rational/integer numeric values, root approximation, open/closed/infinite endpoints and interval unions for inequalities/absolute-value tasks | point1d, interval |

The standalone circle mode is deferred; Cartesian circle plotting belongs to this wave. The other deferred modes are trig, tree, venn, solid3d and outcome_grid.

## Integration and safety

- The fixed/adaptive quest screens and teacher preview use the existing one-renderer host. Switching board modes reinitializes the board inside that renderer. Native charts/tables use no extra WebView; the existing engine stays hidden/prewarmed.
- Both bridge sides validate structured states/answers with nonce, sequence, direction, step identity and bounded schemas. The host rejects mismatched answer kinds and stale-step invalid-answer messages. Renderer termination restores structured snapshots. Answer synchronization occurs on completed interactions; debounced snapshots remain available for recovery.
- Numeric alternatives use labeled controls and support decimals, rational input and sqrt(2). Invalid field drafts clear submit readiness and cannot be bypassed by editing another field. Initial/default handle positions do not automatically record an answer.
- Schema enforcement: at most 40 givens, unique IDs, validated earlier-point references, bounded arrays/numbers, required nonempty alt text and numeric fallback, strict mode/kind matching, and whitelisted non-executable function expressions. Internal SVG text/textContent is used for labels. CSP, file/navigation restrictions and answer-key separation remain intact.
- Server and client graders compare mathematical objects: equivalent lines/parabolas, cyclic/reversed polygon ordering, canonical interval unions, boundary closure, and correspondence order where relevant. Invalid/degenerate answers produce errors or pending practice feedback, never fabricated credit.
- Assessment packs still omit private answer specs; offline assessment responses remain pending authoritative grading. Practice packs can use provisional local grading. Server replay/XP/mastery behavior is unchanged outside the widget grading dispatch.
- Teacher ordinary/remediation editing preserves structured answer specs and widget configurations. The Review Queue's single detail-sheet preview dispatches to the appropriate board/native chart.
- Migration **0047_structured_visual_answers** widens Interaction.normalized_answer from 128 to 8192 characters for bounded JSON responses. Text/expression input limits remain unchanged. It adds no fake completion or mastery data.

## Verification receipts

| Check | Result | Receipt |
|---|---|---|
| Full isolated SQLite regression | **447 tests; 12 skipped; no failures**, 108.553 seconds | `Phase6A_Final_SQLite_Verification.txt` |
| Isolated PostgreSQL regression/concurrency selection | **84 passed**, 33.528 seconds | `Phase6A_Final_Postgres_Verification.txt` |
| Shared grader vectors | **175/175 in Python and TypeScript**, 17 kinds (16 structured + expression); includes the original 70 and five additional Unicode normalization regressions | SQLite receipt and `Phase6A_Client_Verification.txt` |
| Widget schema vectors | Node/browser/Python valid and invalid configurations, mode matching, limits, references and whitelisted expression cases passed | Client/SQLite receipts |
| Client script sweep | **30 scripts passed**, two optional browser scripts skipped in the blanket loop and passed explicitly below. Both apps' TypeScript and import lint passed; **36 commands, zero failures** | `Phase6A_Client_Verification.txt` |
| Final host hardening | Structured snapshot recovery, all mode dispatch, kind/owner/step isolation, stale invalid-answer rejection, readonly and one-renderer checks passed with native mocks | `Phase6A_Final_Host_Verification.txt` |
| Native charts/inputs | Component mocks verify six chart styles, stem-leaf, chart completion data, readonly, accessible numeric fields, rational/root parsing and invalid-draft credit prevention | `test-wave6-native.cjs` in client receipt |
| Real Chromium board verification | **13 unique board answer kinds**, visible SVG at **366 x 280** inside a 390 px viewport, controls, actual pointer drag, restoration, readonly, stale step rejection and literal-label injection checks | `Phase6A_Final_Browser.txt`, `Phase6A_Browser_Verification.json`, `Phase6A_Math_Renderer.png` |
| Existing math_input browser regression | All **six keypads** still visible; fraction serialization, fonts and readonly passed | `Phase6A_MathInput_Browser.txt`, `Phase6A_MathInput_Browser_Verification.json` |
| Teacher review | All 16 structured kinds preserve config/private specs in ordinary and remediation round trips | Teacher visual review in client receipt |
| Student Android + web export | Final export completed with exit 0 | `Phase6A_Final_Student_Export.txt` |
| Teacher Android + web export | Final export completed with exit 0 | `Phase6A_Final_Teacher_Export.txt` |
| Size/integrity | Native/web manifest byte/hash validation and budget passed | `Phase6A_Asset_Verification.txt` |
| Scoped supply-chain/license gate | Both passed with unchanged vendor versions and strict reviewed MIT assets | `Phase6A_Gate_sinag_student.json`, `Phase6A_Gate_sinag_teacher.json` |
| Migration | SQL reviewed against isolated SQLite, applied in SQLite/PostgreSQL test databases and the isolated persistent local preview | `Phase6A_Migration_0047_SQL.txt`, `Phase6A_Local_Preview_Migration.txt` |

The earlier `Phase6A_SQLite_Verification.txt` is an intermediate failed run that had loaded the previous normalization code before five new Unicode vectors were added. The encoding regression was corrected and the final full receipt above passes those cases. It is not hidden or counted as a success.

PostgreSQL ran the visual-engine/wave6, adaptive BKT/pack, core-pool and struggle suites plus existing phase1/2/6 concurrency classes. Django created/destroyed only `test_phase3b` on the dedicated 127.0.0.1:55440 cluster, then the cluster was stopped. SQLite's runner explicitly replaces the configured database with :memory:. The persistent migration used `--settings=backend_core.local_preview_settings`, whose DB is `sinag_backend/dist/local-preview.sqlite3`.

The final frontend-only stale-error guard was followed by host tests, both TypeScript checks and refreshed exports. No backend code changed after the final SQLite/PostgreSQL receipts.

## Size and dependencies

Native manifest: `07fa3a54e98033e0f844640e08e41843a82074f141c32757ed76c670b1387cce`.
Web manifest: `9fefedaca5828a144e2a024581b0b32c3e7e78282752322e3ce5e6656262ede4`.

- Raw assets: **2,443,030 bytes**.
- Compressed assets plus manifest: **848,831 bytes**.
- Conservative native/bundle reserve: **1,048,576 bytes**.
- Total budgeted: **1,897,407 / 2,621,440 bytes — passed**.

This is the existing deterministic asset gate with a reserve, not an apkanalyzer measurement of the integrated release APK delta. Gifted Charts is now used by the native mode; its real native/bundle cost still belongs in that future before/after measurement.

No dependency upgrade was introduced in Wave 6A. Expo stays SDK 57 and vendor pins remain JSXGraph 1.14.2, KaTeX 0.19.1 and MathLive 0.111.1. Fresh full npm audits remain at student 32 affected packages (11 high, zero critical) and teacher 27 (9 high, zero critical). Existing approved SDK/Markdown/tooling advisories are still present. The gate passed **zero net-new concrete advisories/new vulnerable visual dependencies**, not zero overall vulnerabilities. Reviewed MIT notices/vendor hashes remain enforced. Audit receipts are `Phase6A_sinag_student_Full_Audit.json` and `Phase6A_sinag_teacher_Full_Audit.json`.

The student export retains the existing non-fatal @noble/hashes/crypto.js package-exports fallback warning. Both exports still completed. No forced audit fixes, SDK upgrade, cloud build, deployment or shared migration was performed.

## Grading scope and remaining sign-off

- Polygon grading matches authored vertices up to cyclic/reversed ordering. For a numeric polygon-angle-sum response use math_input; this wave does not infer a classification goal from arbitrary vertices.
- Construction grading verifies the chosen construction and resulting line, not a proof or the sequence of compass operations. Transformation grading verifies corresponding final points, not gesture history.
- Charts' labeled/public data are authored givens. Expected answers remain in private specs; authors must not put hidden targets in `initial` or public chart data.
- Physical Android testing/performance sign-off is **pending**, because ADB listed no connected device. Native component/host mocks and Android Hermes exports are not a substitute for device painting, gestures, accessibility services, rotation, low-memory recovery and timing measurements.
- Integrated release APK delta, iOS/Xcode validation and the previously deferred 3 GB cold/prewarmed timing remain outstanding. The complete Phase 6 checkbox remains open for Wave 6B plus device sign-off.
- Existing curriculum was not converted or automatically published. Test/example configs are in `sinag_shared/adaptive/widget_vectors.json`; widgets appear on app questions that carry reviewed, validated configurations. AI Co-Pilot authoring remains Phase 7.

## Reproduce without touching shared data

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe scripts/test_learning_flow.py
# Optional only for the isolated local preview; never omit this settings override:
.\venv\Scripts\python.exe manage.py migrate --settings=backend_core.local_preview_settings

cd D:\Sinag\sinag_student
node scripts/build-math-engine.mjs
npm run test:visual
node node_modules/typescript/bin/tsc --noEmit
$env:CHROME_EXE='C:\Program Files\Google\Chrome\Application\chrome.exe'
node scripts/test-wave6-browser.cjs
$env:MATH_ENGINE_RECEIPT_PREFIX='Phase6A_MathInput'
node scripts/test-math-engine-browser.cjs
$env:SINAG_VISUAL_RECEIPT_PREFIX='Phase6A_Gate'
npm run check:visual-supply-chain

cd D:\Sinag\sinag_teacher
node scripts/test-visual-review.cjs
node node_modules/typescript/bin/tsc --noEmit
npm run check:visual-supply-chain
```

PostgreSQL must use the dedicated SINAG_TEST_PG_* local configuration and the same labels recorded in the receipt; never reuse application Supabase credentials. Expo Go cannot gain the packaged Android math asset folder through a JavaScript reload; native visual validation needs a fresh isolated development/release build with the asset plugin.

Detailed authoring/answer contracts and library references: `sinag_shared/visual/WAVE6A.md`.
