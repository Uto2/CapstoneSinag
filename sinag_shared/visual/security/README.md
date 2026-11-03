# Phase 5 supply-chain policy

This gate implements the approved Phase 5 closeout exception: stay on Expo SDK 57,
retain reviewed pre-existing SDK/Markdown/tooling advisories, and reject new
concrete advisories or newly vulnerable visual-engine dependencies. It is not a
claim that the entire application dependency tree has zero vulnerabilities.

Run `npm run check:visual-supply-chain` from each mobile app. The command performs
a live full `npm audit` (including the dev-only engines that become shipped assets)
and verifies installed licenses and bundled vendor bytes. An unavailable or failed
audit fails the gate. A saved audit JSON can be passed to the shared CLI only for
reproducing a dated receipt; CI always requests a fresh audit.

`audit-baseline.json` records advisory identity plus severity from the pre-Phase-5
HEAD lockfiles, their commit and SHA-256 hashes. It is deliberately not regenerated
by a build. New IDs or severity changes fail even if aggregate counts decrease.
Visual dependency traversal covers dependencies and optional dependencies, not the
app's existing React/Expo peer dependency tree. Vendor findings always fail;
other affected visual dependency nodes must match their reviewed baseline version.

The five additional affected development-tool entries after adding ESLint inherit
the existing minimatch advisory GHSA-g3hv-75wg-m249. They do not represent five new
advisories. Minimatch 10.2.6 is retained: the advertised fix is a major version 11
change. The application does not upgrade Expo/Router to 58 or force audit fixes.
Safe leaf overrides are shell-quote 1.12.0 and follow-redirects 1.16.2 in both apps.

`license-policy.json` permits the project's standard license expressions and the
explicitly approved MPL-2.0, BlueOak-1.0.0, CC0-1.0 and Python-2.0 terms. Existing
non-standard fit-image metadata and existing browser-data/BSD/Unlicense entries
have package/version-specific exceptions, not blanket permissions. Preserve
upstream notices and attribution. 

Bundled JSXGraph, KaTeX and MathLive are separately pinned to reviewed MIT terms.
JSXGraph offers MIT OR LGPL; this distribution selects MIT and includes LICENSE.MIT.
The gate verifies package metadata/version, exact notice hashes, MIT grant text,
the complete vendor file inventory and each asset's approved hash. The KaTeX CSS
hash covers the reviewed woff2-only transformation. Unknown assets or changed
vendor bytes fail. Broader app license exceptions cannot relax this vendor rule.

To change policy: review the new advisory/license/source, document scope and reason,
update only the affected entry, and run the negative gate tests, asset build,
size/integrity checks, both apps' TypeScript/tests and exports. Never blanket-copy
the current audit into the baseline. Registry results can change after this dated
closeout, so a later CI failure needs a fresh review.

The GitHub workflow is source-controlled but has not been executed remotely in this
local closeout. Action syntax follows the official
[checkout](https://github.com/actions/checkout),
[setup-node](https://github.com/actions/setup-node) and
[upload-artifact](https://github.com/actions/upload-artifact) documentation.
