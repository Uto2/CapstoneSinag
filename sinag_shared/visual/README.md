# SINAG math engine â€” Phase 5

The source of truth is `sinag_shared/math_engine/`. The native hosts and bridge live
in `sinag_shared/visual/`; both apps re-export them. Vendor packages are exact dev
pins and must never be imported into React Native source.

## Build and use locally

From `D:\Sinag\sinag_student` after installing both apps' lockfile dependencies:

```powershell
node scripts/build-math-engine.mjs
npm run test:visual
node node_modules/typescript/bin/tsc --noEmit
```

The builder verifies the three exact vendor versions, copies their MIT notices,
keeps only the shared woff2 fonts, and hashes every asset. It also produces web
variants for both apps. Web embeds the same pinned woff2 bytes in CSS because an
opaque iframe cannot load HTTP fonts without CORS. Only the web CSP adds
`font-src 'self' data:`; native CSP remains `font-src 'self'`. Both retain
`default-src 'none'` and `connect-src 'none'`.

The Expo plugin copies the verified native assets during prebuild into
`android/app/src/main/assets/math_engine/`. **A rebuilt native app is required:**
Expo Go and a JavaScript-only update do not install custom Android asset folders.
Use the project's existing development/release build procedure with this plugin.
Do not reuse a production application identity for an isolated test build.
The iOS resource-copy path is implemented but still needs an Xcode/device check.

## Supported content

A problem's `visual_widget_config` must validate as schema 1 with a supported mode,
with alt text and `numeric_fallback: true`. The step uses `step_type: 'widget'`
and a private mode-matched `answer_spec`. The server validates these at publication
and when creating the attempt snapshot. Changing a widget answer/config invalidates
its reviewed fingerprint/content version. Old text-only quests are not converted.

Six keypad layouts exist: basic, fractions, exponents_radicals, inequalities,
trigonometry, scientific_notation. The bounded grader supports exact rational
polynomials, numeric square roots/trigonometric functions, scientific notation,
and normalized equations/inequalities. Powers are integer -8 through 8; variables
are x/y/z; symbolic denominators and symbolic function identities are unsupported.
It does not execute submitted expressions. Unsupported input produces an error,
not correctness or rewards. Numeric trig uses radians.

Assessment packs never include widget answer specifications: offline answers stay
pending server grading. Practice packs may include the specification and show
provisional feedback. XP/mastery/unlocks remain authoritative on the server.

Each quest mounts one persistent renderer outside its scroll/list item renderers.
The host prewarms it, changes steps with INIT/SET_STATE, and restores state after
renderer termination using a new nonce. The scratchpad is a separate native SVG
overlay and its owner/attempt/step-scoped data is never submitted or graded.

## Checks

```powershell
# Student
node scripts/test-bridge-protocol.cjs
node scripts/test-math-engine-host.cjs
node scripts/test-math-engine-size.cjs
node scripts/test-visual-graders.cjs
node scripts/test-scratchpad.cjs
node scripts/test-native-layout.cjs
# Optional real browser; temporary profile, loopback test assets only
$env:CHROME_EXE='C:\Program Files\Google\Chrome\Application\chrome.exe'
node scripts/test-math-engine-browser.cjs

# Teacher, from its folder
node scripts/test-visual-review.cjs
node node_modules/typescript/bin/tsc --noEmit
```

`test-math-engine-size.cjs` checks compressed assets plus a conservative 1 MiB
native/bundle reserve against 2.5 MiB. It is **not** an actual APK delta measurement.
The browser check is optional in the blanket script loop (explicit SKIP without
CHROME_EXE); its final run and a physical Android check must be recorded separately.

See `output/SINAG_Phase5_Visual_Engine_Report_2026-11-02.md` for verification limits,
the scoped audit/license policy and deferred native rollout checks. Phase 6 is not started.

The scoped supply-chain gate is `npm run check:visual-supply-chain` in each app.
See `security/README.md` for the immutable advisory baseline, scoped license
exceptions and strict MIT vendor byte/notice verification. The final real Chromium
run verified all six keypads at 390 x 267 pixels without horizontal overflow.


## Wave 6A

`cartesian`, `geometry`, `number_line`, `chart` and `stem_leaf` are now supported.
Graph modes use the one existing WebView; charts and tables render natively while
that WebView remains hidden/prewarmed. Full contracts, limitations and example
configurations are documented in `WAVE6A.md`. Wave 6B is not implemented.
