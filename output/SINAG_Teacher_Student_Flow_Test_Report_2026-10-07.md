# SINAG teacher/student flow test report

Follow-up 2026-10-08: F2 and F3 have been repaired with regression coverage; Home's completed state was confirmed in the rebuilt preview. The teacher mobile app now has lesson/activity authoring and AI review/history entry points using shared components and its own session. F1 remains a developer web-preview limitation; native confirmation acceptance still needs an actual device. Additional PostgreSQL, restore, Supabase inventory, live AI and production-template checks are recorded in [the Phase 8 implementation report](SINAG_Phase8_Implementation.md). Results below describe the original Oct 7 walkthrough and preserve its observed defects.

Completed 2026-10-07 (Asia/Taipei). Initial walkthrough and regression run: 2026-10-05; resumed build/account checks: 2026-10-07.

## Result

Product scope clarified by the user: the teacher product is a mobile app; a teacher browser product is not planned. The browser exports used below were developer test previews, not release targets.

The embedded teacher → student → teacher reporting → targeted practice → independent follow-up workflow completed successfully in the isolated browser/API environment. Two presentation defects remain (F2/F3). F1 is a limitation of the optional teacher web preview and is not evidence that native Android/iOS assignment is broken. The complete native mobile workflow remains unverified; this report is not a mobile rollout sign-off.

The main assessment recorded independent accuracy **2/3 (67%)**, **20 confirmed quest XP**, and **1/2 completed student assignments (50%)**. Practice included a wrong answer, a hint and a successful retry, without adding mastery evidence. The independent follow-up recorded **1/1 (100%)**, a descriptive **+33.3 percentage-point** comparison, and a mastery estimate below the 95% threshold. Final class completion was **3/4 (75%)**, accounting for assignments targeted only to Student A. Original assessment results and rewards remained unchanged.

## Environment and evidence boundaries

- Backend: real Django application, loopback port 8010, isolated SQLite database at `D:/Sinag/sinag_backend/dist/phase8-flow/smoke.sqlite3`, migrations applied locally.
- Browser: Codex in-app browser, student/embedded teacher on port 8085 and standalone teacher on port 8087. Test hosts rerouted API requests to the isolated backend.
- Initial browser walkthrough used the existing Phase 7 production exports. A fresh student export completed on 2026-10-07 and was used to recheck account switching, saved results and both student UI defects. Standalone teacher JavaScript matched the later Phase 8 export artifact byte-for-byte; its assignment failure is also present in current source.
- Synthetic teacher, two students and a class in School A; synthetic teacher/student in School B. Accounts and baseline curriculum fixtures were prepared directly in the isolated database. Teacher class creation and Student A invite-code enrollment were exercised through the browser; Student B enrollment and cross-school checks used HTTP APIs.
- Draft lesson/poll creation, edits and publication were exercised through teacher HTTP APIs. The main quiz originated through the generation API with a deterministic fixture and was edited to three known-answer steps. Browser approval, approved history, assignment, student reading/poll/assessment, review, reports and remediation were exercised through their screens.
- Gemini generation, hints and advisory explanations were deterministic fixtures. No live provider request, email delivery or shared Supabase classroom mutation was made.
- Source base commit: `27269027b166b3244a88fa2565ce5e6f831d6e37`, with the existing uncommitted phase implementation. The commit alone does not reproduce those uncommitted changes.

## Checks performed

| Scenario | Method | Result |
|---|---|---|
| Teacher login and Grade 7 class creation | Browser | Pass; class and invite code appeared. |
| Student joins using invite code; teacher roster updates | Browser | Pass. |
| Draft lesson/item and unassigned quiz unavailable to student | HTTP API | Pass; denied before publication/assignment. |
| Student cannot modify curriculum | HTTP API + regression suite | Pass; HTTP 403. |
| Other-school enrollment, analytics and arbitrary step submission | HTTP API | Pass; HTTP 403/404 without credit. |
| Quiz approval and approved-history retention | Embedded teacher browser + API verification | Pass; quiz reached private library and history. |
| Teacher app assigns homework in optional web preview | Browser + source inspection | **Preview limitation F1**; no confirmation/request. Native mobile behavior unverified. |
| Embedded teacher assigns timed homework | Browser + API verification | Pass; assessment mode, 900-second limit and due date persisted. |
| Reading and readiness poll completion | Student browser | Pass; module showed 2/2 completed and recorded completion badge. |
| Known correct and incorrect assessment answers | Student browser + server report | Pass; 2/3 first/independent accuracy, three confirmed responses. |
| Leave after one step, reload and reopen | Student browser + HTTP API | Pass; same attempt, next unanswered step and original expiration; timer resumed below 15:00. |
| Finalized rewards and identical-event replay | Browser report + HTTP API/ledger verification | Pass; 20 quest XP, no duplicate rewards. |
| Student report matches teacher analytics | Both browser interfaces + HTTP API | Pass; 2/3, one finalized run and 1/2 class completion; other student remained No evidence. |
| Submitted answer review | Browser + HTTP API | **Fail F2**; correct answer associations, incorrect presentation order. |
| Targeted plan drafts, approval and explicit release | Standalone teacher browser | Pass; both drafts approved before release. |
| Classmate cannot read/start targeted assignments or plan | HTTP API; rebuilt student Library | Pass; follow-up also denied to target until practice completed. |
| Practice wrong answer, hint and retry | Student browser + server observations | Pass; untimed retry, hint recorded, practice excluded from mastery evidence. |
| New-question independent follow-up | Student browser + teacher plan/report | Pass; 1/1 independent evidence, recorded comparison, no automatic mastery claim. |
| Final class analytics | HTTP API | Pass; independent accuracy 3/4 excludes practice; assignment completion 3/4. |
| Repeated note/poll completion | HTTP API/ledger | Pass; no duplicate module reward. |
| Original report after later practice/follow-up | HTTP API + rebuilt student browser | Pass; saved score and reward attribution unchanged. |
| Generate and reject another AI draft | Embedded teacher browser + HTTP API | Pass with fixture; rejected draft remained in history without a published quest. |
| Completed-module status on Home | Original and rebuilt student browser + HTTP API | **Fail F3**; Home says In Progress while API/Library confirm completion. |
| Student logout, B → A account switch, report ownership | Rebuilt student browser + HTTP API | Pass; B had no A progress/plan, A report unavailable to B, logout returned protected report to sign-in. |
| Standalone teacher logout/protected dashboard | Browser | Pass; protected dashboard returned to sign-in. |

There were **26 successful explicit flow checkpoints** in the ignored HTTP/ledger driver. These supplement the browser observations; they are not 26 independently automated UI tests.

## Defects and recommended repair order

### F1 — Optional preview limitation: teacher web export cannot assign homework

Reproduce in the developer browser preview of `sinag_teacher`: open a class → Homework, locate an approved available quiz and click its plus/Assign action. No confirmation opens and the quiz remains unassigned. The embedded teacher's explicit assignment modal works in its browser preview.

Cause: [class screen](D:/Sinag/sinag_teacher/src/app/class/[classId].tsx:132) uses `Alert.alert` with the actual API call in a button callback. Installed `react-native-web` implements `Alert.alert` as an empty method. The nearby unassign confirmation uses the same mechanism; its failure is inferred from source, not separately reproduced in the browser during this run.

Scope correction: no teacher web feature or replacement confirmation component is required for the planned mobile-only product based on this finding. Verify cancel, confirm, successful assignment, failure/retry and unassignment in the actual teacher app on Android/iOS. Native confirmation behavior was not tested here and must not be labeled passed or failed based on the web result.

### F2 — P2: submitted answer review labels steps in UUID order

Reproduce: finish a three-step assessment in the order `1 + 1`, `2 + 2`, `3 + 3`; open Submitted answer review. This run displayed `3 + 3`, `1 + 1`, `2 + 2` as Steps 1–3. Correctness and expected answers remained attached to their actual step IDs, so the observed grading totals were correct.

Cause: [quest snapshot](D:/Sinag/sinag_backend/api/completion.py:17) deliberately orders stored rows by primary key; [review response](D:/Sinag/sinag_backend/api/views.py:887) emits that order, while the frontend labels by array position.

Recommended repair: present recorded review rows in the instructional problem/step order. Preserve the saved snapshot and content version for historical attempts; changing canonical hash ordering could invalidate attempts. Include a multi-step regression case whose UUID order differs from instructional order. This ordering comes from the shared backend response; its native presentation should also be checked.

### F3 — P2: Home presents a completed module as In Progress

Reproduce: finish all published items in the only available module, then return to Home. Library/module/API confirm completion and the badge appears, but Continue Learning displays `In Progress · 2/2 items`.

Cause: [Home selection](<D:/Sinag/sinag_student/src/app/(tabs)/index.tsx:77>) falls back to the first module even when every module is complete; [label](<D:/Sinag/sinag_student/src/app/(tabs)/index.tsx:99>) treats any positive completed count as In Progress.

Recommended repair: show the existing All caught up state when no available unfinished module remains, or explicitly label a completed module as a review option. Also respect unavailable/locked modules in the fallback path. The same React Native source selects and labels the module; native visual behavior remains to be checked.

## Automated validation

- `sinag_backend/scripts/test_learning_flow.py`: **284 tests run, 277 passed, seven skipped**, no failures; no missing model migrations or Django system-check issues. The skipped cases require PostgreSQL. Expected 401/403 health-route logs were permission checks.
- Student `test-phase0.cjs`, `test-phase4.cjs`, `test-phase5.cjs`, `test-phase6.cjs`, `test-phase7.cjs`, `test-auth-storage.cjs`: passed. These cover grading versus pending/errors, durable downloads/queues, replay, account isolation, deadlines, practice/assessment distinctions, reports and analytics contracts.
- Teacher `test-phase7.cjs` and `test-auth-storage.cjs`: passed.
- Student and teacher `tsc --noEmit`: passed, exit 0.
- Fresh student production web export on continuation: passed, **36 static routes**, exit 0. The color-environment warning did not stop the build.

Automated unit/API checks passed but did not catch the optional web-preview confirmation limitation or the presentation defects. Those findings came from the browser walkthrough. Web build success is an engineering check, not proof that the native app works or a requirement to release a teacher browser product.

## Rollout checks still outside this result

Live Supabase flow on the deployed configuration, real Gemini/RAG availability and generated mathematics/source quality, PostgreSQL concurrency cases for this run, physical Android/iOS Expo behavior, device offline/airplane-mode/account-switch behavior, browser CSV downloads, supported admin provisioning UI, curriculum completeness and recovery/rollback remain separate checks. Offline error/pending behavior was covered by client/API tests, not a fresh physical-device walkthrough here.

No application implementation, production permission, shared account password or shared classroom content was changed in this test task. New work consists of this report, screenshots, ignored local test fixtures/helpers and generated web artifacts. Test records were retained only in the isolated local database for reproducing the findings. Temporary test servers are stopped at completion.


## Evidence retention

The old phase screenshots and temporary preview files were removed during the 2026-10-10 cleanup. This report remains a dated record of the walkthrough and its findings. Current rendered UI samples and device limitations are in [the mobile UI implementation report](SINAG_Mobile_UI_Implementation.md).
