# Manual acceptance fixes — 3 November 2026

Scope: fixes and usability integration after Phases 1–8. Only isolated tests and `sinag_backend/dist/local-preview.sqlite3` are authorized. Shared Supabase has not been migrated or modified.

## Changes

- Verified the local Grade 7 three-term BOW PDF against the micro-skill catalogue hash, extracted 8,494 characters, and—with explicit approval—indexed 13 chunks using Gemini embeddings. All 13 embeddings are in local preview only.
- Teacher tiered-pool status now distinguishes waiting for a worker, retrying, missing curriculum, provider failure, and an actual review-ready draft. Returning to the studio retains failed-job visibility. The worker reports leases separately from successes and supports `--kind tiered_pool` to avoid processing student remediation during diagnostics.
- Provider errors are classified without saving raw provider messages, credentials or prompts. Live Gemini rejected the old `gemini-2.5-flash` for this account with HTTP 404. The local preview default now uses provider-recommended `gemini-3.8-flash`; shared defaults are unchanged. Its replacement job exhausted three attempts with temporary provider errors. **Live AI generation/review remains unconfirmed. No substitute draft was fabricated.**
- Scratchpad defaults to opaque working paper with an expandable question reference. Annotation is optional. Paper and annotation have separate per-owner/run/step drawing keys, preserving existing annotation data. The grid uses unfilled, independent segments with square spacing in screen pixels.
- Library has a Math Studio entry containing explicitly ungraded, interactive demonstrations, numeric alternatives, isolated exploration state, real reset behavior, and one persistent math engine.
- A bounded arithmetic calculator supports arithmetic, parentheses, percentages, powers and square roots. It does not execute JavaScript or submit answers. In-assessment use is disabled by default and controlled by the class teacher. Owner/quest-bound permission expires after five minutes; missing/expired policy denies access. This is an in-app policy, not a claim that external calculators can be prevented.
- Added additive migration `0048_class_calculator_policy`; applied only to local preview. Adaptive packs carry stable policy metadata; a separate authenticated endpoint refreshes permission. Core grants carry policy for offline starts. Existing packs without policy deny calculator use.
- Foreground content refresh warms authorized Core Pool files while connected. Offline learning has a manual preparation/readiness check and an Expo Go explanation. Ordinary teacher activities still require downloads; bundled practice still requires a same-owner authorized class grant.
- Android snapshot creation now copies and fingerprints plugins/public assets. Snapshot refresh also copies math-engine files into the generated Android assets directory.

## Verification status

Passed targeted checks: AI status and review workflow tests; calculator role/access/expiry tests; adaptive pack stability; query budgets; student/teacher TypeScript; existing client suites; scratchpad geometry/storage tests; Math Studio component tests; size gates; headless Chromium math input/keyboard checks. Native-host tests are component mocks, not device evidence.

Full SQLite/PostgreSQL final receipts and standalone Android build/device checks are being completed. Earlier full runs caught and then prompted correction of a policy timestamp stability regression; restricted SQLite runs also encountered sandbox temporary-file/loopback access errors. Do not treat those earlier failed runs as final green receipts.

## Manual checks once the final APK is installed

1. Start the backend with `--settings=backend_core.local_preview_settings` and use the same PC LAN address in the app. Supabase-only accounts are not local-preview accounts.
2. Student → Library → Math Studio: drag points/angle handles, enter numeric values, switch tools and reset. These are demonstrations, not curriculum evidence.
3. Open a quest → scratchpad: show/hide question reference, draw, show the grid, undo/redo, close/reopen, and verify paper versus annotation drawings remain separate.
4. Teacher → class curriculum → in-app assessment calculator: verify default disabled, then enable explicitly for a test class. Student calculator should require current permission; after expiry without reconnection it must close/deny access.
5. Student → Offline learning → Prepare and check bundled practice while connected. Only after the topic reports ready, disconnect and open it. Reconnect and confirm pending answers before accepting grades or XP.
6. Teacher → tiered pool: request a draft once. Run the local worker command below. A processed lease is not proof of a successful generation. Only a succeeded job should offer a ready draft in the review queue.

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py process_ai_jobs --settings=backend_core.local_preview_settings --kind tiered_pool --limit 1
```

No remote rollout is authorized by this report. The connected phone still needs final touch/rendering and airplane-mode evidence before these fixes can be called device-verified.
