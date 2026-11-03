# Integration audit and repairs — 3 November 2026

This follow-up preserves the user's UI work and uses isolated databases only. No Supabase change, commit or push.

## Repairs
- Quest API explicitly exposes delivery_mode. Download preparation branches on adaptive delivery before fixed-content validation. An empty fixed quest does not become adaptive merely because it has a skill ID. Existing class/assignment context is retained.
- Learner triage is a separate pure function with missing/invalid evidence handling. Fewer than five independent observations is labeled limited evidence; this conservative UI minimum is not a validated educational diagnosis. Unknown mastery is excluded from averages, zero is retained, and missing mastery cannot default to on-track. Priority reflects independent accuracy, not any historical incorrect answer. Labels explicitly avoid certifying mastery; server 95% mastery policy is unchanged.
- The teacher can cancel a queued request through an owner-authorized, transaction-locked endpoint before editing. Running generation returns 409 and is retained. A failed cancellation retains the existing job. No API call is described as cancelled until the server confirms it.
- Verified native fallback placement in StepCard and Math Studio. The host hides failed WebView content and presents a notice; independent numeric/native controls remain available. This is not evidence that Expo Go embeds the standalone HTML assets.

## Verification
- Targeted SQLite: 27 tests passed, two PostgreSQL-only tests skipped.
- Isolated PostgreSQL: 42 tests passed, including worker/approval concurrency, cancellation, adaptive packs and query budgets.
- Student and teacher TypeScript passed.
- Offline restart/account-isolation/replay suite passed, including explicit adaptive preparation without static problems and rejecting empty fixed quests.
- Added learner-priority boundary tests and cancellation-failure UI test; passed.
- Existing visual host, native chart, scratchpad and Math Studio component tests passed. These are mocks and do not prove physical touch behavior.
- Full SQLite regression passed (485 tests, 14 skips); the additional explicit delivery-mode contract test also passed. Refreshed standalone Android release build succeeded in 6m28s (21 executed tasks, 609 cached). Installation succeeded after user-reviewed Play Protect approval, but device inspection found the Math Studio route missing. Source-map inspection proved this APK bundled an older 30 October snapshot. That build is NOT accepted as current-code device verification. A corrected build with isolated Metro caches and source-map checks is in progress; consult Integration_Fixes_SQLite.txt and Integration_Student_APK_Corrected.txt for receipts.

## Remaining acceptance
- Physical Android rendering, touch, accessibility, offline launch and replay on the refreshed APK.
- One successful live AI draft through review/publication. The prior provider failure remains unresolved; no live success is claimed here.
- Fresh teacher APK/device acceptance and final verification receipt before a separately authorized remote rollout.

## Native build provenance correction
- The previous APK hash stayed unchanged despite snapshot refresh. Its source map referenced `dist/android-performance/2026-10-30T06-48-27-852Z-0dff03`, not the intended `dist/ap/s0bed40e2` snapshot.
- Added snapshot/revision-specific Metro cache isolation; Expo export disables automatic cache reset in CI mode.
- Added a fail-closed bundle source check rejecting foreign snapshots or source text differing from the build inputs. Packaging also compares the embedded bundle SHA-256 with the verified generated bundle. Installation requires that verification receipt.
- Tooling regression checks cover stale source text, foreign snapshot rejection and idempotent configuration. Physical-device acceptance remains open until the corrected APK is installed and exercised.
