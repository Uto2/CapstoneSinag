# SINAG

SINAG is a mathematics learning platform combining teacher-managed curriculum, server-graded quests, Bayesian Knowledge Tracing (BKT), teacher-reviewed AI support and gamified rewards. **Sinag** means a ray or beam of light in Filipino/Tagalog.

This guide describes the `sinagBeforeNewUI` branch as of **4 November 2026**. This branch incorporates the complete, verified functional baseline (Phase 8 adaptive BKT, visual math engine, full MATATAG micro-skills catalogue, offline practice synchronization, and Supabase migrations 0037–0048) together with the modern 2026 mobile UI redesign, navigation fixes, Turnstile security integration, and database cleanup. Fixed screens (Shop, Leaderboard, and Login) remain 100% preserved.

## Repository map

| Folder | Purpose |
| --- | --- |
| `sinag_backend` | Django REST API, PostgreSQL models/migrations, grading, BKT, RAG, permissions and reports |
| `sinag_student` | Student Expo/React Native mobile app, including embedded teacher routes |
| `sinag_teacher` | Dedicated teacher Expo/React Native mobile app |
| `sinag_shared` | Shared teacher workspace, review, insights and mobile UI components; keep beside both apps |
| `sinag_admin` | School administration web portal, at localhost:3001/school/ (internal dev server: 3002) |
| `sinag_appadmin` | Platform administration web portal, local port 3001 |
| `sinag_manuscript&files` | Manuscript and original project context |
| `output` | Current progress, pilot preparation, UI evidence and cleanup records |

Teacher and student products are mobile apps. Their optional web exports are engineering previews, not a separate teacher browser product.

## 1. Install prerequisites

The latest local checks used **Python 3.12.10**, **Node.js 24.15.0**, Django 6.1 and Google GenAI 2.20.0. Use Python 3.12 and Node 24 for the closest match. Install Git, npm and an Expo Go version compatible with the checked-in Expo SDK 57. Use a development build if your device's Expo Go does not support that SDK.

For local PostgreSQL or backup/restore, install PostgreSQL and its `psql`, `pg_dump`, `pg_restore` and `createdb` tools. PostgreSQL client tools must be compatible with the server version. Supabase users do not need a local database server merely to run Django, but they still need client tools for a manual dump.

Check installation in PowerShell:

```powershell
py -3.12 --version
node --version
npm --version
git --version
```

Commands below assume the checkout is `D:\Sinag`. Replace that path if you clone elsewhere. Virtual environment activation is optional; commands use its Python executable directly, avoiding PowerShell activation-policy issues.

## 2. Get the testing branch

For a new checkout:

```powershell
git clone --branch sinagBeforeNewUI https://github.com/Uto2/CapstoneSinag.git D:\Sinag
cd D:\Sinag
git status
```

For an existing checkout, save or commit local work before switching/pulling:

```powershell
cd D:\Sinag
git fetch origin
git switch sinagBeforeNewUI
git pull --ff-only origin sinagBeforeNewUI
```

Use `npm ci` below to install each app's checked-in lockfile. Keep all project folders together because both Expo apps import `sinag_shared`. Backend `requirements.txt` currently uses lower bounds; the versions above record the tested environment, rather than a fully pinned Python dependency lock.

## 3. Install the backend and configure its environment

```powershell
cd D:\Sinag\sinag_backend
py -3.12 -m venv venv
.\venv\Scripts\python.exe -m pip install --upgrade pip
.\venv\Scripts\python.exe -m pip install -r requirements.txt
```

For a **new** environment only, copy the template and edit it privately:

```powershell
Copy-Item .env.example .env
notepad .env
```

Keep an existing configured `.env`; do not overwrite it during updates. Supply private database, email and Gemini credentials through `.env` or deployment environment variables. No real passwords, API keys or database dumps belong in Git.

Generate a development secret, then store it privately as `SECRET_KEY`:

```powershell
.\venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(64))"
```

Use these common local settings, adding either database configuration from Step 4:

```dotenv
SINAG_DEBUG=True
SECRET_KEY=replace-with-your-generated-private-secret
ALLOWED_HOSTS=localhost,127.0.0.1
ADMIN_WEB_URL=http://localhost:3001/school
SINAG_LOCAL_SCHOOL_ADMIN_HEALTH=False
SECURE_SSL_REDIRECT=False
SECURE_HSTS_SECONDS=0
RAG_MIN_RELEVANCE_SCORE=0.35
GEMINI_API_KEY=replace-with-your-private-provider-key
EMAIL_HOST_USER=replace-with-your-private-smtp-account
EMAIL_HOST_PASSWORD=replace-with-your-private-smtp-app-password
DEFAULT_FROM_EMAIL=SINAG Learning <noreply@sinag.edu>
```

The actual debug switch is **`SINAG_DEBUG`**, not `DEBUG`. SMTP is needed for invitation/password-reset delivery. Gemini credentials and reviewed source chunks are needed for live AI generation; missing provider configuration does not justify invented lessons or grading results.

## 4. Configure the database

Choose **one** database option. The mobile apps call Django; they do not receive PostgreSQL credentials or a Supabase service key.

### Option A: the team's existing Supabase project

1. Ask the project owner for the correct project and private database access. Use a separate development project/database when you need experimental writes.
2. In that project's dashboard, use **Connect** to obtain the PostgreSQL host, database, user and port. This is the database connection, not the Supabase REST URL or anon key.
3. For a network with IPv6, a direct connection is suitable. For IPv4-only access, use the **session pooler**. Copy the exact user from the connection details; a pooler user may include the project reference. Use the direct/session connection for this guide, rather than the transaction pooler. See [Supabase connection guidance](https://supabase.com/docs/guides/database/connecting-to-postgres).
4. Put those values in `sinag_backend/.env`:

```dotenv
USE_CLOUD_DB=True
SUPABASE_DB_NAME=postgres
SUPABASE_DB_USER=replace-with-the-exact-dashboard-user
SUPABASE_DB_PASSWORD=replace-with-your-private-database-password
SUPABASE_DB_HOST=replace-with-the-exact-dashboard-host
SUPABASE_DB_PORT=5432
SINAG_DB_SSLMODE=require
```

Use exactly `True` for `USE_CLOUD_DB`; the current setting compares that value literally. Do not guess the host/user or paste credentials into README, screenshots, terminal transcripts or commits.

If the project is new, creating it alone does not create SINAG's tables; apply the Django migrations in Step 5. If it is the existing shared project, retain its data and have the designated database operator apply updates. **Do not run seed commands to repair login on a shared database**: they may update existing accounts/classes.

### Option B: a separate local PostgreSQL database

1. Start your local PostgreSQL service.
2. Create a dedicated database interactively; enter the PostgreSQL password at the prompt:

```powershell
createdb --host=localhost --port=5432 --username=postgres --password sinag_db
```

If it already exists, keep it and proceed; do not drop/recreate it as an update step.

3. Configure `.env`:

```dotenv
USE_CLOUD_DB=False
DB_NAME=sinag_db
DB_USER=postgres
DB_PASSWORD=replace-with-your-private-local-password
DB_HOST=localhost
DB_PORT=5432
```

4. Apply Step 5. A fresh local database starts without your shared project's accounts or curriculum. Provision accounts/content in Step 6; migration does not import Supabase records.

## 5. Check and apply migrations

From the backend directory, with `.env` pointing at the intended database:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py check
.\venv\Scripts\python.exe manage.py showmigrations sinag_core
.\venv\Scripts\python.exe manage.py migrate --plan
.\venv\Scripts\python.exe manage.py migrate
```

`migrate` updates the configured database schema and runs migration data operations. Back up before applying changes to a shared environment. Keep every checked-in migration; do not create replacement migrations or use `--fake` as a setup shortcut.

Current `sinag_core` history runs through **0048_class_calculator_policy** (including 0037 micro-skills & difficulty tiers, 0038 adaptive delivery, 0039 interaction adaptive evidence, 0040 struggle events & AI jobs, 0041 visual widget config, 0042 backfill micro-skills, 0043 core pool releases, 0044 core pool review & patches, 0045 struggle pipeline guards, 0046 math input step type, 0047 structured visual answers, and 0048 class calculator policy). A fresh database applies the full chain; an updated database reports **No migrations to apply**.

All 12 migrations (0037–0048) have been applied and verified against the cloud Supabase database (`db.fhdoixlapvbgbzjspbeb.supabase.co:5432`) following a verified pre-migration custom-format backup (`D:\SinagBackups\sinag-public-20261103-153314.dump`, 476 TOC entries, SHA-256 `AF6306B7679E1D78A2314F7B7284CC3C0BC5C0500EAED88D6BF707C1048447ED`).

The safe isolated regression runner in Step 10 does **not** migrate or seed your configured Supabase database.

## 6. Provision accounts and curriculum

For a **fresh database**, create the platform administrator interactively:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py createsuperuser --username appadmin
```

Use your own email/password at the prompts. `appadmin` is a suggested new username, not a guaranteed existing account. If an account already exists, use its actual username; reset its password only when authorized:

```powershell
.\venv\Scripts\python.exe manage.py changepassword appadmin
```

Platform administrators authenticate with `is_superuser=True`. Ordinary school administrators have role `admin` and a school association. Teachers and students use their corresponding roles. Account names alone do not grant permissions.

Start the backend and App Admin portal below, then provision schools and school administrators through the portal. Invitation links use `ADMIN_WEB_URL` (localhost:3001/school locally); SMTP must work. Use the school portal's account-management flow for school-scoped teacher/student accounts. Django's `/admin/` remains an operator tool for inspecting/provisioning supported models. Existing team members should obtain their identifiers/passwords privately from the owner.

For a **disposable demo database only**, optional existing commands are:

```powershell
.\venv\Scripts\python.exe manage.py seed_demo_accounts
.\venv\Scripts\python.exe manage.py seed_gamification
```

The demo command updates the fixture's users/classroom; it is not an ordinary startup step and does not supply a complete curriculum. Review seeds before use on any environment with data. Never run the old `seed.py`/`seed_geometry.py` helpers as a shared-environment migration.

Teachers create classes, lessons/modules, quest steps and assignments through the mobile workspace. Add actual reviewed learning content; a clean schema is not a complete term. For optional RAG source ingestion into your intended development database:

```powershell
.\venv\Scripts\python.exe manage.py ingest_curriculum "D:\YourCurriculum\reviewed-source.pdf" --grade 7 --domain Algebra
.\venv\Scripts\python.exe manage.py audit_answer_patterns
.\venv\Scripts\python.exe manage.py audit_curriculum_readiness --grade 7
```

Ingestion writes documents/embeddings and calls the provider. Use the real reviewed file path and matching grade/domain; do not repeatedly ingest a shared corpus during startup. Audit commands report problems without changing content. Teacher review is still needed for mathematical correctness and assessment coverage.

## 7. Start Django

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000
```

Keep this terminal open. Local API reachability: `http://127.0.0.1:8000/api/v1/health/`. Django operator UI: `http://127.0.0.1:8000/admin/`. Most learning/admin endpoints require authentication and enforce role, school, enrollment and assignment access.

`runserver` is a development server. Binding to `0.0.0.0` makes it reachable from your LAN for device testing; use it on a trusted development network.

## 8. Start the student and teacher mobile apps

Use two more PowerShell terminals. Install once with `npm ci` in each app; repeat when its lockfile changes.

**Student:**

```powershell
cd D:\Sinag\sinag_student
npm ci
npx expo start --lan --port 8081
```

**Teacher:**

```powershell
cd D:\Sinag\sinag_teacher
npm ci
npx expo start --lan --port 8082
```

Keep PC and phones on the same Wi-Fi. Scan the corresponding QR code with Expo Go, or launch your compatible development build. Each app has its own login/session. Allow the required local Python/Node connections through Windows Firewall for the trusted network.

The app normally derives the backend host from Expo and calls port 8000. To set it explicitly, copy each app's `.env.example` to `.env`, then enter your PC's LAN IPv4 (find it with `ipconfig`):

```dotenv
EXPO_PUBLIC_API_URL=http://192.168.1.100:8000/api/v1
```

Replace `192.168.1.100`; it is an example. Include `/api/v1` for both Expo apps. A physical phone's `localhost` refers to the phone, not your PC. For Android emulator development the default fallback is `http://10.0.2.2:8000/api/v1`. An Expo tunnel does not automatically expose Django. Restart Expo after changing environment variables; use `npx expo start --clear --lan --port 8081` (8082 for teacher) when a stale bundle persists.

Only public configuration such as the API URL belongs in `EXPO_PUBLIC_*`; provider/database secrets stay on the backend.

## 9. Start the administration web portals

**School Admin**, new terminal:

```powershell
cd D:\Sinag\sinag_admin
npm ci
npm run dev
```

Open `http://localhost:3001/school/login` with both web dev servers running. Optional `VITE_API_URL` is the backend **origin only**, for example `http://127.0.0.1:8000`; school request paths already include `/api/v1`.

**App Admin**, another terminal:

```powershell
cd D:\Sinag\sinag_appadmin
npm ci
npm run dev
```

Open `http://localhost:3001`. Its local proxy forwards `/api` to port 8000. Optional `VITE_API_BASE_URL` is the backend origin. It accepts an existing Django superuser, not ordinary school-admin/teacher/student credentials.

System Health is platform-level information and normally restricted to app admins. The existing opt-in local school-admin preview requires `SINAG_DEBUG=True`, `SINAG_LOCAL_SCHOOL_ADMIN_HEALTH=True`, a school-admin account with a school, loopback requests and the port-3001 origin. Keep it disabled in production. **Unavailable** for Gemini/RAG/BKT means there is no verified live probe configured; it is not proof the engine is down. Database/API reachability and historical telemetry do not certify provider health.

## 10. Run automated local verification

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
node scripts/test-performance.cjs
node scripts/test-performance-screens.cjs
node ../sinag_shared/scripts/test-android-performance.cjs

cd D:\Sinag\sinag_teacher
node node_modules/typescript/bin/tsc --noEmit
node scripts/test-phase7.cjs
node scripts/test-phase8.cjs
node scripts/test-auth-storage.cjs
node scripts/test-performance.cjs

cd D:\Sinag\sinag_admin
node scripts/test-api-base.mjs
node scripts/test-health-status.mjs
node scripts/test-phase7.cjs
npm run build

cd D:\Sinag\sinag_appadmin
npm run build
```

Latest cleanup checkpoint: **294 backend tests, OK, seven PostgreSQL-specific skips; all 14 student/teacher/admin client scripts passed**. Expected `Forbidden`/`Unauthorized` logs come from permission-denial tests; check the final `OK` and exit status. TypeScript success normally prints nothing. The native-layout script checks Shop component props, not a physical Android render.

Performance checkpoint, October 30: **310 backend tests passed with seven skips**; student/teacher type checks and regression scripts passed, including new cache and controlled screen-loading checks. Both Android JavaScript/Hermes exports passed. These are local engineering checks; real-phone response-time targets and installed release-build profiling still require device measurements. See [performance implementation and retest guide](output/SINAG_Performance_Implementation_2026-10-30.md).

`test_learning_flow.py` uses a disposable in-memory SQLite database, checks for missing migrations and destroys its test database afterward. Seven concurrent transaction cases need the separate `scripts/test_learning_flow_postgres.py` runner. It requires private `SINAG_TEST_PG_NAME`, `USER`, `PASSWORD`, `HOST` and optional `PORT` environment variables and creates/destroys `test_<NAME>` on a dedicated test server. Never point it at the shared application database.

Optional bundle verification, run in each Expo app folder:

```powershell
node node_modules/expo/bin/cli export --platform web --output-dir dist/bundle-check
node node_modules/expo/bin/cli export --platform android --output-dir dist/android-check
```

These generate disposable bundles, not an installed APK or native-device acceptance. `dist` is ignored. Phase-named regression scripts remain required; do not delete them simply because implementation moved to another phase.

Optional repeatable query benchmark (synthetic in-memory SQLite only):

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe scripts\profile_learning_performance.py
```

The benchmark checks 1, 10 and 30 modules/classes without connecting to Supabase. Query counts exclude authentication and middleware. For optional request diagnostics, set `SINAG_PERFORMANCE_LOGS=True` in the private backend environment and restart Django; this enables sanitized timing/count logs and `Server-Timing` headers. Mobile `.env.example` files describe public timing and cache-bypass flags. Keep them off for ordinary use; restart Expo after changing them. No new database migration is required for this performance work.

## 11. Check the complete teacher/student flow on devices

1. Teacher signs in, creates/opens an owned class, and prepares reviewed published content with correct term/release settings.
2. Student signs in and enrolls in that class using its invitation code.
3. Teacher generates a grounded AI draft, reviews it in the queue, approves/rejects it, then explicitly assigns approved content. Approval history stays available; approval alone is not assignment.
4. Student sees only authorized/released work, starts a quest, answers one step, leaves and reopens. The same run/progress and server deadline must persist.
5. Student completes reading/poll/activity requirements and checks the finalized report: confirmed grades/rewards, unavailable versus zero evidence and first/independent accuracy remain distinct.
6. Teacher checks the matching student/class evidence and approved practice/follow-up. Completion is participation; BKT mastery is an estimate with a 95% threshold.
7. On a disposable test account, test offline submission, app restart and reconnect. Pending work must reconcile only after server acceptance; rejected work stays visibly separate.
8. Switch accounts with unsynced work: another user must never see/replay the first user's submissions. Check Shop, Ranks, Profile and login theme, keyboard clearance, safe areas, enlarged text, reduced motion and screen-reader controls.

Use [the manual checklist](output/SINAG_Phase8_Manual_Checklist.md) and [pilot plan](output/SINAG_Phase8_Pilot_Plan.md) for the remaining acceptance cases. Automated passing results do not replace these device checks.

## 12. Manual database backup and recovery

A manual PostgreSQL dump is usable without a dashboard backup feature. This example backs up the **public application schema only**; it is not a complete Supabase project backup. Storage objects, private environment files, signing material and other Supabase schemas/configuration require separate recovery arrangements. See [Supabase backup/restore guidance](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).

Use your exact direct/session connection details and compatible PostgreSQL client tools. From PowerShell, keep the dump outside the repository:

```powershell
New-Item -ItemType Directory -Force -Path D:\SinagBackups
$sinagDump = "D:\SinagBackups\sinag-$(Get-Date -Format 'yyyyMMdd-HHmmss').dump"
pg_dump --host="YOUR_DB_HOST" --port="5432" --username="YOUR_DB_USER" --dbname="postgres" --schema=public --format=custom --file="$sinagDump" --password --verbose
if ($LASTEXITCODE -ne 0) { throw 'Database dump failed' }
pg_restore --list "$sinagDump"
if ($LASTEXITCODE -ne 0) { throw 'Dump archive could not be read' }
Get-FileHash -LiteralPath $sinagDump -Algorithm SHA256
```

`--password` asks interactively; do not append the password to that flag. For local PostgreSQL, substitute your local host, user and `sinag_db` database. Enforce SSL for the Supabase connection using your client environment/configuration. Treat dump files as private learner/account data.

Listing a dump verifies archive readability, not recovery. Rehearse restore into a **new isolated local database**, never the shared application database:

```powershell
createdb --host=localhost --username=postgres --password sinag_restore_check
pg_restore --host=localhost --username=postgres --password --dbname=sinag_restore_check --no-owner --no-acl --exit-on-error "$sinagDump"
```

Then run the read-only recovery checks and report/ownership checks against that isolated copy using the rollout checklist. Review restore errors; do not assume a partial restore is valid. Preserve a known compatible previous deployable build for rollback; a current source ZIP alone is not that rollback build.

## Progress and current limits

Repository checkpoint (3 November 2026, `sinagBeforeNewUI` baseline): backend regression suite completed with **351 tests, 7 skipped**; student and teacher TypeScript checks, adaptive BKT, visual math engine, scratchpad regression checks, and performance client builds passed. This source checkpoint includes migrations through **0048** and the 276 MATATAG micro-skills catalogue. All migrations have been applied and verified on the cloud Supabase database, and Stages 1–4 repair-and-verification checks have passed on physical Android devices. This branch serves as the preserved pre-redesign baseline before the mobile UI modernization.

Reviewed-evidence follow-up (31 October 2026): migration **0036_reviewed_assessment_metadata** adds opt-in reviewed assessment metadata and observation audit records while preserving existing class policy defaults. Eighteen neutral pilot questions are prepared locally and remain unpublished/pending teacher review. No class was switched to the new policy and no shared migration was applied by this work. See [reviewed evidence checkpoint and teacher review steps](output/SINAG_Reviewed_Evidence_Progress_2026-10-31.md).

Adaptive learning update (31 October 2026): truthful unassessed mastery, recorded format-aware BKT guessing, a dedicated module recommendation service shared by Home/Skill Tree, and teacher-reviewed placement exemptions are implemented. Apply migration **0035_placement_evidence** before running this backend against an existing database. The migration has not been applied to shared Supabase by the implementation work. Automatic placement and a new evidence-based locking policy are not enabled. See [implementation, existing-content pilot audit and verification guide](output/SINAG_Adaptive_Learning_Implementation_2026-10-31.md) for scope and remaining rollout gates.

| Work | Current behavior |
| --- | --- |
| Phases 0–1 | Protected role/school/enrollment boundaries, honest errors, explicit assignment and attempt-specific completion |
| Phases 2–3 | Stable submission events/receipts, confirmed rewards, saved timers and conservative independent-first mastery evidence |
| Phases 4–5 | Owned attempt reports, real ledger rewards, per-user durable offline recovery and pending/rejected reconciliation |
| Phases 6–7 | Teacher-reviewed grounded AI, retained review history, explicit release and attributed follow-up/teacher/admin insights |
| Phase 8 preparation | Fixed continuation/review order and Gemini client lifetime; prepared manuscript reconciliation, audits, recovery evidence and a limited pilot proposal |
| Mobile UI, Oct 10 | SINAG light palette/graphics, compact controls, visible trimesters, inset-aware navigation and shared teacher surfaces; original Shop/Ranks/Profile/login themes, artwork, banners and frames preserved |
| Android Shop follow-up | ScrollView child alignment moved to `contentContainerStyle`; component-prop regression retained |
| Cleanup, Oct 10 | Removed 1,386 obsolete files (~269 MiB): legacy checks, old exports, prototypes and incremental reports; retained active tests, migrations, assets, backups and current evidence |
| Repository handoff | Expanded this guide and safe environment templates; removed hardcoded setup credentials and stopped tracking local Expo caches/database snapshots |
| Performance, Oct 30 | Bulk curriculum availability and class counts; per-session shared read caching; independent/lazy sections; lightweight homework and module summaries; timing/query/cache regression checks. Device and PostgreSQL timing verification remains open. |
| P5 follow-up, Oct 30 | Internal student/teacher release-mode APKs built and installed on Android 11. Student tabs/module and teacher Dashboard/class/Students/Content/Homework/Insights verified through view-only checks; startup/frame diagnostics collected. Native teacher startup crash fixed; existing login design retained. Module item-list queries reduced from 272 to 9 for 30 basic items; cached module-header loading improvement verified on the phone. 313 backend tests passed with 7 skips. Full latency, frame-outlier, controlled cache comparison and rollout acceptance remain open; see the [P5 evidence](output/SINAG_P5_Android_Verification_2026-10-30.md). |
| P5 rendering/cache verification, Oct 30 | Teacher curriculum now windows skill rows; all trimester sections remain reachable. Thirty-cycle Content median settled JS readiness: 259 → 207 ms, with p95 still around 1.9 s. Student same-source cache-on/bypass/restored runs show warm Library/Skill Tree median readiness around 73–86 ms with caching versus 1.94–2.00 s in bypass. Normal caching restored; diagnostic flags default off in source. These are JS readiness measurements, not physical tap-to-pixel acceptance; see [comparison report](output/SINAG_P5_Rendering_Followup_2026-10-30.md). |
| Phase 8 Adaptive BKT & Visual Math, Oct 31–Nov 2 | Migrations 0037–0048: MicroSkill catalogue, difficulty tiers, BKT adaptive runtime engine, Core Pool release packaging/verification, struggle detection, and interactive visual answer widgets (NumericVisualAnswer, Canvas, Angle Drag, Coordinate Plane). Verified across 351 unit tests. |
| Stages 1–4 Repair & Verification, Nov 3 | Stage 1: Scratchpad highlighter color selector fix and queued cancellation feedback with HTTP 409 worker race handling. Stage 2: Offline first-start bundled practice (Release 2) and downloaded activity offline sync verified on device. Stage 3: Gemini AI tiered pool draft generation diagnosed and fixed (gemini-3-flash-preview, compact schema, 90s timeout). Stage 4: Teacher AI review/publish and student adaptive completion victory screen redirection fix. All tests passed on phone. |
| Supabase Cloud Migration & Clean-up, Nov 3–4 | Full pre-migration pg_dump backup (sinag-public-20261103-153314.dump, 5.14 MB, 476 TOC entries), migrations 0037–0048 applied, all 276 DepEd MATATAG micro-skills seeded. Database cleaned of test artifacts; retained 24 official DepEd MATATAG Grade 7–10 Self-Learning Modules (SLMs). |
| Cloudflare Turnstile CAPTCHA, Nov 4 | Integrated Turnstile bot-protection challenge on School Admin (sinag_admin, /school/ on port 3001) and App Admin (sinag_appadmin, port 3001) login portals with backend verification (api/turnstile.py). |
| Teacher Command Center & Nav Repair, Nov 4 | Integrated 4-tab bottom navigation (Today, Classes, Review, Profile) with active workspace switcher between daily alerts/KPIs and full class roster management. Fixed screen duplication, stack key reset, and logout alert issues. Added automatic release of approved remediation plans upon final draft review. |
| Student 6-Tab Nav & RPG Skill Tree, Nov 4 | Restored 6 dedicated bottom tabs (Today, Library, Skill Tree, Ranks, Shop, Me) with non-overlapping labels. Preserved fixed Shop, Leaderboard, and Login designs. Separated Study Library (with Offline sync, Math studio sandbox, and Remedial practice tab) from the RPG Skill Tree (DAG constellation with SVG curved connectors and 4-tier strength words: New, Learning, Strong, Mastered). Today dashboard provides 1-tap direct launch for assigned teacher interventions. |
The approved mastery policy remains **95%**, with only the first independent answer to a previously unseen assessment step updating mastery. Practice, hints, retries and reviewed answers are graded without adding independent evidence. Failed requests never award credit; offline work remains pending until accepted by the server. Reports distinguish unknown evidence from a real zero score. BKT probabilities are not official school grades, and a before/after comparison alone does not prove learning impact.

Remaining priorities: teacher-confirmed pilot competencies/content and answer review; complete supported-device/accessibility/connectivity checks; controlled updated-app checks against approved Supabase test records; staging HTTPS/static/proxy/logging and private credential review; uploads recovery and compatible rollback rehearsal; limited pilot evaluation. The proposed pilot is a small Grade 7 Fractions trial, not proof of a complete trimester or Grades 7–10 coverage.

For deployment, start from `sinag_backend/.env.production.example`: disable debug/local previews, supply a strong private key, exact allowed hosts/CORS/trusted origins, database TLS and HTTPS settings. Supply each frontend's production API origin and serve static assets through a production server/reverse proxy. Run `scripts/check_production_template.py` as a local configuration check, then validate the actual staging environment. Do not use Django `runserver` or Vite development servers as production hosting.

Existing secret values in earlier commits are not erased by removing them from the latest tree. The owner should privately review/rotate any real previously exposed credentials; this update does not rewrite repository history or rotate external accounts.

## Current documentation

- [Consolidated status and analytics definitions](output/SINAG_Current_Status.md)
- [Mobile UI implementation and verification boundaries](output/SINAG_Mobile_UI_Implementation.md)
- [Protected UI scope](output/SINAG_Mobile_UI_Final_Plan.md)
- [Readiness and recorded rollout evidence](output/SINAG_Phase8_Implementation.md)
- [Manual rollout checklist](output/SINAG_Phase8_Manual_Checklist.md)
- [Manuscript reconciliation](output/SINAG_Phase8_Manuscript_Reconciliation.md)
- [Pilot plan](output/SINAG_Phase8_Pilot_Plan.md)
- [Cleanup manifest](output/SINAG_Cleanup_2026-10-10.json)

`output` evidence is dated, not continuous service monitoring. Some reports reference private local recovery archives that are intentionally not committed. Generated `.expo` state, `dist`, dependencies, private `.env` files and database snapshots stay local; templates, lockfiles, application assets and active tests belong in the repository.
