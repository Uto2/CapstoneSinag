# Phase 0 only: disposable visual-engine experiment

These files are experiment tooling, not production app integration. Run only in
an isolated copy under `dist/ap/visual0/app`. Do not install dependencies through
a node_modules junction: the copy must have its own real dependency directory.

Compare baseline and spike from the same source, ABI, Gradle settings and release
signing configuration. The baseline retains the app plus a placeholder experiment
route, without WebView/vendor dependencies. The spike adds a standalone measurement
entry, vendor asset config plugin, WebView and chart dependencies. Both retain the
original app/screens/artwork. The spike entry can open the original app; no login
is needed for timing. Launcher overhead is included in the measured delta.

Device protocol: force-stop the experiment app before each cold sample. Record
RN mount-to-READY, page time and JSXGraph init separately. Reveal the already
ready WebView for pre-warmed samples; never describe reveal time as cold load.
Record at least 20 samples, device RAM/model/OS/WebView version, errors and raw
results. A different-RAM phone is supplementary, not a 3 GB acceptance pass.

Draft BKT vectors are specifications for later Python/TS implementations, not
proof that an adaptive engine exists or that policies have been validated.

## Reproduction

1. Use `sinag_shared/scripts/prepare-android-performance.cjs` to create a fresh
   ignored student snapshot. Unlink its `node_modules` junction **before** npm:
   `node -e "require('fs').unlinkSync('node_modules')"` from the snapshot directory.
   Assert that no junction remains, then `npm ci` there. Never delete through it.
2. Set the isolated package to `ph.sinag.spike.visual0`, name to
   `SINAG Visual Phase 0`, scheme to `sinagvisualphase0`. Keep all existing assets.
3. Run Expo prebuild using an absolute Windows path to its local `template.tgz`;
   run the existing preparation script's `--finalize` on this snapshot metadata.
4. Assemble release with `--max-workers=1 -PreactNativeArchitectures=arm64-v8a`,
   using the existing local Android SDK, JDK and workspace Gradle cache.
5. Run `build-spike.ps1` in a separate PowerShell process. It saves baseline APK,
   installs spike-only dependencies, builds/copies assets via the config plugin,
   and saves the spike APK. The script is for a fresh snapshot, not repeated use.
6. Run `apkanalyzer apk compare --different-only base.apk spike.apk`; retain the
   unedited output, APK SHA-256 hashes and ZIP member size breakdown.
7. Install only `ph.sinag.spike.visual0` on the test phone, then run
   `measure-device.py`. It records 20 process-cold launches and warmed reveals.
   It does not log into SINAG or send submissions. Keep the phone unlocked.

APK outputs and raw device logs stay under ignored `dist/visual-phase0`.
`output/Visual_Engine_Size_Report.md` is the durable report.
