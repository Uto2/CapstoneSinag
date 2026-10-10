# SINAG mobile UI implementation

Implemented in the actual student and teacher Expo sources on October 10, 2026. Superseded concept galleries were removed during cleanup. The screenshots named `SINAG_UI_Actual_*` are rendered application evidence using disposable local accounts.

## What changed

- Learning screens use a softer cream, gold and burgundy SINAG palette. Teacher screens use the same warm surfaces with a brown accent. Original vector sun/book/path graphics and a short entrance transition replace harsh backgrounds and perpetual decoration. The entrance transition honors reduced-motion settings.
- Student navigation occupies normal layout space, owns the system bottom inset and hides for the keyboard. It no longer floats across cards. All six destinations retain recognizable outline icons. Long labels wrap on narrow screens.
- Home, Library and Skill Tree show actual trimester release metadata. Selecting a locked trimester only changes the view; it does not unlock content. Library distinguishes empty publication from completion.
- Skill Tree uses a compact, responsive learning path with explicit locked, available, in-progress and mastered states. Completion and the 95 percent mastery threshold remain separate.
- Module, reading, diagram, answering, scratchpad, hints, review, results, analytics, targeted practice, offline, join-class and account recovery surfaces received matching typography, spacing and controls. Quiz shortcuts scroll with the question; submission stays reachable. Scratchpad notes remain private working notes rather than grading evidence.
- Teacher dashboard, class roster, curriculum, homework, insights, review queue, remediation, access rules and account forms use the shared system. Content authoring and generation sheets account for the keyboard and scrolling. Approval history and the separate assignment action remain intact.
- Notices use styled, role-appropriate dialogs with the existing action callbacks. Shop and Profile notices retain their respective palettes.

## Preserved student designs

Shop keeps its original illustrated stall, shelves and cosmetics. Ranks keeps its original decorative frame, ribbons and artwork. Profile keeps its dark background, banner, avatar overlap and frame collection. Student login keeps its existing artwork, colors and composition. These screens received geometry/control polish rather than a replacement theme.

All 37 original image assets match their pre-implementation SHA-256 values. Every original hex color in the four protected screen sources remains present. See `SINAG_UI_Preservation_Checks.json`. These checks complement the sampled visual comparisons; they do not assert pixel-identical geometry.

Shop now renders the confirmed XP balance that previously had styles but no visible balance element. Unknown account/inventory data remains unavailable and disables purchasing. A failed account request does not become a zero balance.

## Backend compatibility

The student's module response now includes each module's `term_number` and the enrolled class's three release flags. Enrollment and role checks remain enforced. Two backend tests cover metadata consistency and denied access. There is no new database migration for this UI work. Restart Django to load the updated response, then reload the Expo apps.

The submission, timer, grading, mastery, event ledger, rewards, per-user offline storage and teacher publication policies from the earlier phases remain in place. No shared Supabase migration, record update or credential change was made by these UI checks.

## Verification

| Check | Result |
| --- | --- |
| Backend `scripts/test_learning_flow.py` | OK: 294 tests, 7 skipped |
| Student TypeScript `tsc --noEmit` | Passed |
| Teacher TypeScript `tsc --noEmit` | Passed |
| Student phase 0, 4, 5, 6, 7, 8 and auth-storage scripts | Passed |
| Teacher phase 7, 8 and auth-storage scripts | Passed |
| Student Expo web export | Passed; 36 generated routes including aliases/layout entries |
| Teacher Expo web export | Passed |
| Route source inventory | 40 screen sources compile; preserved aliases and wrappers remain intentional |
| Protected image/palette comparison | Passed |

Expo's generated-directory sandbox error was resolved by repeating the export with the approved filesystem permission. The final export completed successfully.

### Actual application smoke checks

The in-app browser rendered the real Expo exports at phone-sized viewports, including a measured student viewport of 320 by 740. The preview backend used a copied disposable SQLite database, local-only random account credentials and deterministic provider stubs. It did not contact shared Supabase or certify live Gemini availability.

Checked student login, Home, Library, real trimester release labels and locked empty state, Skill Tree, preserved Ranks, dark Profile/editor, Shop/product preview and confirmed balance. Checked a diagram/MCQ question, typed incorrect answer and retry, private scratchpad, and finalized practice results showing 10 confirmed quest XP and the recorded 92 percent mastery estimate. Practice did not add mastery evidence.

Checked teacher login/dashboard, roster, curriculum selector, AI quiz generation/busy state, pending queue, approval, retained approved history, homework library, weekly assignment sheet and successful separate assignment. The assignment appeared with its due date and pending student submissions. Checked Insights and student lesson reading. When the temporary preview service became unavailable, lesson generation kept the form open with an error and published nothing; this is an error-state check, not a diagnosis of the live AI service.

Runtime findings corrected during review: oversized button label height, fading tabs exposing another screen underneath, a truncated Skill Tree label, a narrow answer-review heading, timer contrast and teacher sheet close targets.

## Device acceptance still needed

Compilation and browser checks do not certify every state on a physical phone. The complete source inventory is in `SINAG_UI_Actual_Checks.json`; it explicitly distinguishes source/build coverage from sampled runtime checks.

On the intended Android/iOS devices, check system status/navigation insets, the answer and editor keyboard, portrait/landscape, enlarged OS text, reduced motion, TalkBack/VoiceOver, and native offline recovery. Also rerun the complete teacher/student flow against the configured environment when ready. The teacher remains a mobile app; the web export is a verification tool.

## Reproduce local checks

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe scripts\test_learning_flow.py

cd D:\Sinag\sinag_student
node node_modules/typescript/bin/tsc --noEmit
node scripts/test-phase0.cjs
node scripts/test-phase4.cjs
node scripts/test-phase5.cjs
node scripts/test-phase6.cjs
node scripts/test-phase7.cjs
node scripts/test-phase8.cjs
node scripts/test-auth-storage.cjs
node scripts/test-native-layout.cjs

cd D:\Sinag\sinag_teacher
node node_modules/typescript/bin/tsc --noEmit
node scripts/test-phase7.cjs
node scripts/test-phase8.cjs
node scripts/test-auth-storage.cjs
```

Optional bundle checks in each app directory:

```powershell
node node_modules/expo/bin/cli export --platform web --output-dir dist/mobile-ui-check
```

Saved screenshots include Home, Skill Tree, answering, results, Ranks, Shop, and the generation error form. All contain synthetic local test data.

## Android follow-up: Shop ScrollView

The first physical Android run reported React Native's ScrollView child-layout invariant. Shop's viewport still contained `alignItems` and `justifyContent` from its earlier View layout. These now live in `contentContainerStyle`; the obsolete 78-pixel bottom margin was also removed because the tab bar reserves its own space. Artwork, colors and purchasing behavior are unchanged.

Student TypeScript and `node scripts/test-native-layout.cjs` pass. The new check exercises the actual Shop component props with host/hook mocks in four dimension/font inputs and closed/open preview states, using the installed React Native invariant. It is not an Android device rendering test. Reload Expo and reopen Shop to verify on the device.
