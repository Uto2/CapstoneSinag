# SINAG Phase 8 manual checklist

Prepared on 2026-10-05 from the current workspace and official deployment documentation. This is an instruction checklist, not a claim that the checks have passed. Migration 0034 has been confirmed successful by the user's terminal output.

Product scope corrected on 2026-10-07: the teacher product is the mobile app, not a planned browser version. Teacher/student Expo web previews below are optional developer checks. Required teacher/student rollout checks use the actual mobile apps on the intended Android/iOS devices; the school admin browser interface remains separate.

Progress update 2026-10-08: read-only Supabase/migration checks, local application-dump recovery, local regressions, a live generic AI draft probe and a source-archive extraction check have passed. See [the implementation report](SINAG_Phase8_Implementation.md) for evidence and limits. Device acceptance, teacher content review, controlled Supabase application flow and actual staging/rollback checks remain pending.

Use named test accounts and classes. Use a separate staging/test database for publishing, submissions and recovery experiments; keep the current shared database smoke test limited to approved test records. A local frontend can still write to Supabase when its Django backend uses the cloud database.

For each scenario record: date, build/commit or source snapshot, device/browser, test account role, class/assignment/attempt reference, expected result, actual result and Pass/Fail/Blocked. Keep credentials and identifiable student data out of screenshots and reports.

## 1. Verify the updated application against Supabase

1. Open the backend's local environment configuration. Confirm `USE_CLOUD_DB=True` and that `SUPABASE_DB_HOST`, `SUPABASE_DB_NAME`, `SUPABASE_DB_USER`, `SUPABASE_DB_PASSWORD` and `SUPABASE_DB_PORT` identify the intended project. Do not paste their secret values into a report.
2. In a terminal run:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py showmigrations sinag_core
.\venv\Scripts\python.exe manage.py migrate --check
.\venv\Scripts\python.exe manage.py check
```

Expect `[X] 0034_insight_telemetry_provenance`, a successful migration check with no pending migrations, and no Django system-check issues. These commands do not apply new migrations.

3. Start the local backend and leave its terminal open:

```powershell
.\venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

4. For the actual teacher/student mobile checks, use the device/LAN setup in section 5. Start the school admin browser app with the command below. The student and teacher `--web` commands are optional desktop test previews only:

```powershell
# Optional student / embedded teacher developer preview
cd D:\Sinag\sinag_student
node node_modules/expo/bin/cli start --web --port 8081 --clear
```

```powershell
# Optional teacher app developer preview; not a planned browser product
cd D:\Sinag\sinag_teacher
node node_modules/expo/bin/cli start --web --port 8082 --clear
```

```powershell
# School admin web
cd D:\Sinag\sinag_admin
node node_modules/vite/bin/vite.js --port 3000 --strictPort
```

5. Open the student and teacher apps on the target devices and `http://localhost:3000` for the school admin. If doing the optional desktop previews, open `http://localhost:8081` and `http://localhost:8082`. Sign in with the corresponding test roles; remembered credentials are not proof that the app restored the right session. A browser preview does not verify native confirmations, storage, rendering or device behavior.
6. In the teacher mobile app, compare confirmed answers, independent correct/denominator, assignment completion and remediation results with the student's recorded run. Select 7D, 30D and custom dates. A period without answers must display missing evidence, not 0% performance. Current assignments are explicitly current and need not change with performance dates. Comparing optional developer previews is supplementary.
7. As the school admin, inspect Dashboard and BKT Analytics. Confirm only your school is represented. Export each permitted CSV in Chrome/Edge, open it and compare period and denominators with the screen. Infrastructure Health may correctly be restricted; do not change account permissions just to make it green.
8. Log out and reload a protected page. It must return to sign-in without showing the previous user's data.

Pass when the updated UI loads against the intended database, values reconcile, filters change the selected performance data, and role/school boundaries hold. A database-connected screen alone does not prove Gemini, RAG or BKT live health.

## 2. Audit curriculum and reconcile the manuscript

1. Choose the exact pilot grade, term and skills with the teacher. Pilot completeness is measured against that scope; a Grade 7 pilot does not imply Grades 8–10 are complete.
2. Create an inventory with one row per planned skill/module: grade, term, skill, prerequisite, lesson, assessment, approved practice, independent follow-up, question count, answer-review text, source document, indexing status, publication/release status, reviewer and defect.
3. Compare it with:
   - `D:/Sinag/sinag_manuscript&files/sinag_text.txt`
   - `D:/Sinag/sinag_manuscript&files/MATATAG_Math_Grades_7_10_Complete.pdf`
   - `D:/Sinag/sinag_manuscript&files/FDD.drawio.png`
   - `D:/Sinag/sinag_manuscript&files/Student.drawio.png`
4. Inspect teacher curriculum, approved questions and the admin curriculum documents. Flag empty quests, missing skills, inconsistent prerequisites, unreviewed math, missing answers/feedback, inaccessible diagrams and missing or incorrectly labeled sources. The teacher must review correctness, not merely whether a question can render.
5. Run the existing read-only content audit:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py audit_answer_patterns
.\venv\Scripts\python.exe manage.py audit_curriculum_readiness --grade 7
```

Blocking issues must be repaired before releasing affected quests. Missing answer-review texts are a separate content gap; zero blocking issues does not mean the whole curriculum is complete. This audit currently checks stored steps across the configured database, so identify which findings affect the pilot scope.

6. Test retrieval preview with the actual grade/domain and representative topics. Returned sources must match the intended scope; irrelevant/missing context must remain unavailable. Automated retrieval evaluation also exists, but needs teacher-labeled JSON cases before `manage.py evaluate_curriculum_retrieval <cases-file>` can be used. It calls the embedding provider and may incur provider usage. Ingestion/index replacement changes data and is a separate operation.
7. Make a feature comparison table: manuscript claim, current implementation, evidence, and status (`implemented and verified`, `partial`, `planned`, `removed`). Check onboarding, approval versus assignment, release rules, 95% mastery, offline pending states, attempts/rewards, teacher supervision and analytics. Update prose and diagrams to describe verified behavior; keep planned features labeled planned.

Pass when every pilot skill has reviewed usable content, prerequisite/release behavior is correct, sources are usable, and the manuscript distinguishes working features from planned scope.

## 3. Walk through the complete teacher/student flow

Perform this walkthrough in the actual student and teacher mobile apps on the intended devices. API tests and optional browser previews supplement it; they do not replace native app acceptance.

1. Prepare test teacher/student/admin accounts for School A and School B, plus two students in the pilot class. For provisioning tests use the normal supported admin flow; do not reset working demo accounts with seed commands.
2. Have School A's teacher create a named test class. Have Student A join it using its invite code. Check the class appears only where authorized.
3. Create a lesson/assessment draft. Confirm it is unavailable to students while unpublished or unreleased. Review its math, answers, skill and source attribution; publish and assign explicitly.
4. For an AI quiz, approve it in the review queue and check it appears in the private library. Approval alone is not homework assignment: explicitly assign the approved quiz to the test class.
5. As Student A, read the lesson and start the assignment. Record its assignment/attempt reference. Submit a known correct answer and a known wrong answer. Verify grading and feedback against the teacher-reviewed key.
6. Leave after one step, reload and reopen. The same attempt, saved progress and applicable deadline must remain. If timed, leaving must not grant a fresh timer.
7. Complete it. Check the student report's first/independent correct and denominators, completion state and actual rewards. Reload/reopen: finalized credit and rewards must not duplicate. Compare teacher analytics and assignment completion with that recorded run.
8. Use a recorded weak skill to open a targeted remediation plan. Review/approve practice and follow-up, then explicitly release to Student A. Student B must not receive that targeted assignment. Practice must finish before the independent follow-up unlocks. Follow-up pending/insufficient evidence must not look like completed improvement or automatic mastery.
9. Attempt the corresponding protected class/module with another school's test account. Confirm actual API denial (403/404 as applicable), not merely absence of a navigation button. Student content mutations and unpublished access are also covered by the regression suite.
10. As an independent regression check run:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe scripts\test_learning_flow.py
```

This suite uses a disposable SQLite database; it does not test the currently running Supabase application. Skipped PostgreSQL concurrency cases need the dedicated PostgreSQL check described below.

Pass when provision/join/publish/assess/report/review/reassess works with honest pending/errors, correct ownership and no duplicate credit.

## 4. Demonstrate recovery and production readiness

1. Record the complete source/build snapshot, including current uncommitted changes and `D:/Sinag/sinag_shared`. Identify a previous known-working build. Keep dependency lockfiles with the release.
2. This project uses Supabase Free, so use a **manual logical backup** instead of relying on paid Dashboard backup/restore features. Supabase recommends manual exports for Free projects. PostgreSQL 18 tools are available on this PC; a backup of the SINAG application schema/data can be created with `pg_dump`, or the Supabase CLI guide can be followed for a broader Supabase project export. Record the backup scope explicitly: an application-schema dump is not a complete copy of Supabase Auth, Storage or platform configuration. Keep backups encrypted/access-controlled and outside Git. No paid upgrade is required to perform the manual application backup and local recovery rehearsal.
3. Back up uploaded PDFs/images and other file storage separately. Supabase database backups include Storage metadata, not the actual stored objects.
4. Restore the application backup into a **different, disposable local PostgreSQL database**, or use a separate test project if available, following the applicable restore procedure. A local restore avoids needing another paid Supabase environment. Do not overwrite the working shared project for an experiment. Disable outgoing emails/background jobs and use sandbox provider configuration on the restored copy. If recovering the full Supabase project rather than the Django application alone, validate the extra Auth/Storage/platform recovery steps separately.
5. Point a separate test backend at that restored copy. Verify migration history, record counts and representative users, assignments, attempts and reports; reopen the uploaded sources. Record backup age, restore duration and any expected missing data after the recovery point.
6. Rehearse rollback on the copy: stop writes, preserve current data, run the previous build against a compatible schema and smoke-test it. If schema rollback is required, validate the exact migration reversal and data-loss implications on the copy first. Do not blindly migrate the shared app back to 0033 or use `git reset` as a recovery plan.
7. Run concurrency checks only with dedicated `SINAG_TEST_PG_NAME`, `USER`, `PASSWORD`, `HOST` and optional `PORT` configured for an isolated PostgreSQL server:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe scripts\test_learning_flow_postgres.py
```

The script creates and destroys `test_<NAME>` and never inherits the application's database configuration. Do not aim it at a production/shared database server as a substitute for an isolated test environment.

8. In a separate staging deployment configure `SINAG_DEBUG=False`, `SINAG_LOCAL_SCHOOL_ADMIN_HEALTH=False`, a private strong `SECRET_KEY`, explicit `ALLOWED_HOSTS`/`CORS_ALLOWED_ORIGINS`, HTTPS, protected database/provider/email credentials, useful operational logs, health probes and a production WSGI/ASGI server. Run against those loaded settings:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py check --deploy
```

Review and resolve findings; an ordinary `manage.py check` is not a deployment security audit. Avoid changing a local HTTP development session to production TLS settings halfway through a walkthrough.

9. Admin API configuration now accepts `VITE_API_URL` as the backend HTTPS **origin without `/api/v1`**. A production build without this variable uses same-origin `/api/v1`; configure the reverse proxy accordingly. The development default remains `http://127.0.0.1:8000`. Student/teacher apps read `EXPO_PUBLIC_API_URL` including `/api/v1`; rebuild with the appropriate public API URL. Public frontend variables may contain endpoints, never database passwords or provider secrets. Provider status still needs actual probes, and usage estimates need operator-maintained pricing configuration. Production template and static collection checks pass, but do not substitute for the staging checks above.
10. Document who deploys, checks health, authorizes recovery and handles an incident; test student-record archiving/deletion/retention behavior on synthetic records before using it on real data.

Pass when restoration actually works, the previous compatible build can be recovered, production configuration is reviewed, and recovery ownership/time/data-loss expectations are recorded.

## 5. Device, accessibility, connectivity and pilot evaluation

1. Use a physical Android phone and each other platform/display size in the planned pilot. Use an Expo client compatible with this project's SDK; a development build is appropriate when Expo Go is incompatible or cannot provide the required native functionality.
2. For trusted local LAN testing, put PC and phone on the same Wi-Fi. Find the PC's Wi-Fi IPv4 address using `ipconfig`. Restart Django on `0.0.0.0:8000` for that private LAN test, and allow only the needed Windows firewall access on the private network; do not disable the firewall or expose the development server publicly.
3. In each app's terminal set its API endpoint to that PC address before starting Expo; for example replace `<PC-IP>` below with the actual IPv4 address:

```powershell
cd D:\Sinag\sinag_student
$env:EXPO_PUBLIC_API_URL = 'http://<PC-IP>:8000/api/v1'
node node_modules/expo/bin/cli start --port 8081 --clear
```

Use the equivalent teacher folder/port 8082. Scan the QR code in the compatible client. This example is for trusted development only; use HTTPS in the deployed pilot. The phone's `localhost` refers to the phone, not your PC. A Metro tunnel alone does not tunnel the Django API. Remove the temporary endpoint override or change it back before later web/production builds.

4. Check keyboard overlap, safe areas, small screens, enlarged text, contrast, tap targets, loading/error states, diagram descriptions and the native CSV share sheet. Turn on TalkBack/VoiceOver where supported; on web use keyboard-only navigation and confirm focus/labels.
5. Download authorized learning material while online. Enable airplane mode, reopen the downloaded content and complete a practice/submission. It must remain pending server confirmation, without fabricated grading/rewards. Restart the app and confirm the pending work persists for its owner.
6. Reconnect: confirm replay, final grade/report reconciliation and one-time credit. Try interruption during synchronization and expired/revoked/changed assignments. Switch to Student B: Student A's queue and cached private content must not be replayed as Student B. If testing deadlines, the server must enforce the recorded deadline rather than the client's clock.
7. Ask a teacher to prepare equivalent pre/post assessments plus new transfer questions for the selected skills. Use different questions of comparable difficulty. Record independent answers separately from assisted/practice work.
8. Agree the pilot sample, school permissions and handling of learner data. Use anonymous IDs in evaluation reports. Record device/network conditions, dates, absences, unfinished attempts and missing evidence instead of turning them into zero scores.
9. Observe teachers/students attempting the main tasks. Record completion, time, errors and where they need help. Compare independent pre/post/transfer accuracy with denominators and completion/missing-data rates. Improvements in a small uncontrolled sample are descriptive, not proof of causality.
10. For BKT evaluation, use held-out responses/learners and the prediction made **before** observing each answer. Evaluate predicted answer correctness rather than treating mastery probability as an exam grade. This requires an evaluation dataset and analysis; it is not currently provided by a one-command dashboard check.

Pass when the intended devices and connectivity conditions support the full workflow, critical accessibility/usability defects are resolved, and evaluation is based on recorded independent evidence with limitations documented.

## Official references

- [Supabase backups](https://supabase.com/docs/guides/platform/backups): available backup methods, recovery and Storage-object limitations.
- [Supabase manual backup/restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore): exporting and restoring into another project.
- [Django deployment checklist](https://docs.djangoproject.com/en/6.0/howto/deployment/checklist/): production settings, HTTPS and `check --deploy`.
- [Expo device startup](https://docs.expo.dev/get-started/start-developing/): QR-code startup and LAN connectivity.
- [Expo environment setup](https://docs.expo.dev/get-started/set-up-your-environment/): physical devices, Expo Go and development builds.
