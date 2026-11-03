# SINAG Phase 8 rollout runbook

Scope: local pilot acceptance and future authorized rollout. **No shared Supabase operations were performed for this phase.** Do not run the staging/production section until that specific target and change window are authorized.

**Manual-testing follow-up (2026-11-03):** the approved Math workspace revision is tracked in `SINAG_Adaptive_Visual_Master_Plan.md`, Stage 3.8A. Grid rendering, dedicated working paper, discoverable question tools, exploration/calculator policy and local visual demonstrations remain planned. Include their device acceptance in rollout readiness; the earlier local automated closeout does not certify these additions.

## 1. Current local pilot

The isolated database is `D:\Sinag\sinag_backend\dist\local-preview.sqlite3`. Release 2 Angle Pairs has 8 Easy, 8 Medium and 6 Hard problems. All 276 catalogue micro-skills are active across 69 mapped topics; this does not mean 69 topics have complete published content. The existing local Grade 7 class has adaptive learning and struggle alerts enabled. The student bundle manifest matches Release 2.

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py prepare_local_pilot --settings=backend_core.local_preview_settings
.\venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000 --settings=backend_core.local_preview_settings
```

The preparation command verifies the exact database path, makes a SQLite backup under `dist`, preserves existing micro-skill parents, runs the release activation workflow and checks student grants. It does not reset credentials, alter existing learning evidence, or publish other catalogue topics. The local reviewer record signifies an engineering exercise, not production content approval. Existing local credentials remain in the private `sinag_backend/dist/local-preview-accounts.txt`; do not commit or paste that file.

On the phone use the PC LAN API address, not localhost. Sign into the local teacher/student accounts. Open **Phase 8 local pilot: Angle Pairs**. Connect once to sync the student publication/enrollment grant, disconnect, start bundled practice, answer, reconnect, and verify the server-confirmed result. Offline credit remains provisional until replay succeeds. Visual assessment answers whose private keys are server-only may remain pending offline; do not promise that every visual interaction grades offline.

For AI testing, choose Angle Pairs → geometry and Percentages → math_input in the teacher studio. Run `process_ai_jobs` with the same local settings, inspect both visual previews, repair any warnings, approve and release. A live AI check requires local indexed curriculum/provider configuration; automated acceptance uses mocked provider output and does not prove live AI quality.

## 2. Native Android build and size measurement

Use a separate build checkout/copy containing the current uncommitted implementation, shared folders and lockfiles. Keep native build output and credentials out of source control. Do not run `prebuild --clean` in the working checkout. Both current app manifests omit `android.package`; set distinct approved local test package IDs in the build copies before prebuild (for example `ph.sinag.pilot.student` and `ph.sinag.pilot.teacher`). Retain the existing release IDs for an actual upgrade; package/signing changes break update and storage continuity.

Prerequisites: JDK/Android SDK matching the pinned Expo SDK, an authorized device/emulator, and installed locked dependencies. No SDK upgrade is part of this rollout.

From each app folder in the build copy:

```powershell
node scripts/build-math-engine.mjs # student; teacher uses the shared student script below
# Teacher equivalent: node ../sinag_student/scripts/build-math-engine.mjs
node ../sinag_student/scripts/test-math-engine-size.cjs
node ../sinag_student/scripts/test-core-pool-size.cjs

# Set EXPO_PUBLIC_API_URL to the isolated local HTTPS/LAN API before bundling.
npx --no-install expo prebuild --platform android --no-install
Test-Path android/app/src/main/assets/math_engine/index.html
Test-Path android/app/src/main/assets/math_engine/manifest.json

# Development device build; release variant is needed for performance measurements:
npx --no-install expo run:android --variant release
# Or build without launching a device after prebuild:
Push-Location android
.\gradlew.bat :app:assembleRelease
Pop-Location
```

`withMathEngineAssets.js` is registered in both apps and verifies/copies the shared manifest and assets at prebuild. Check `android/app/build/outputs/apk/release/` for the actual artifact; an unsigned APK needs configured signing before installation. A local release variant is not automatically an approved store-signed release. Expo documents local compilation and variants in its [CLI guide](https://docs.expo.dev/more/expo-cli/).

Compare equivalent ABI, minification, signing and build settings. Save a baseline APK and the current APK with their commit, SDK/JDK, asset-manifest hash and package version:

```powershell
$sinagAnalyzer = Join-Path $env:ANDROID_HOME 'cmdline-tools/latest/bin/apkanalyzer.bat'
& $sinagAnalyzer apk file-size .\base.apk
& $sinagAnalyzer apk file-size .\pilot.apk
& $sinagAnalyzer apk compare .\base.apk .\pilot.apk
& $sinagAnalyzer files list .\pilot.apk | Select-String 'assets/math_engine/'
Get-FileHash .\pilot.apk -Algorithm SHA256
```

These are Android's supported [APK Analyzer commands](https://developer.android.com/tools/apkanalyzer). The asset gate is ≤2.5 MiB budgeted visual engine and ≤1 MiB compressed Core Pool; it is not a measurement of native APK delta. Phase 8 did not produce a new release APK size or cold-start receipt.

## 3. Physical Android acceptance sheet

Record app hash/version, device model, physical RAM (exclude virtual RAM), Android/WebView versions, network, tester/date and pass/fail evidence. Run on both apps and specifically a real 3 GB device when available.

- Cold app/Chromium start versus pre-warmed engine: at least 20 samples each, median and p95. The <100 ms target applies only to pre-warmed loads; report actual cold latency.
- Geometry dragging/protractor, graph handles, Venn regions, solid rotation, chart/table controls and all six math keyboards fit the viewport and respond without navigation overlap.
- TalkBack names, focus order, reading of alt text, numeric fallback, large system text, contrast, minimum touch targets and Draw/Interact mode. A diagram must remain answerable without dragging.
- Background/resume, process kill, renderer recovery, rotation where supported, low-memory behavior and scratchpad persistence. Confirm one engine host per screen.
- Offline fresh start after grant sync, restart with queued work, rejection/retry visibility, revoked content, deadline/minimum-version handling, and reconnect reconciliation. Never award confirmed mastery/XP while pending.
- Two-account switch: the new account cannot see/replay the previous owner's cached assessments, scratchpad or queue. Use a second disposable student account; do not share passwords.
- Teacher: queued AI → review → edits → publish → correct class visibility; missing/failing AI produces a clear error. Student: D4 completion/unlock, hints/practice exclusion, struggle handoff, released Step 1/Step 2 and resolution.

Device checks are **open** until recorded; browser/component tests do not substitute for them.

## 4. Worker scheduling and observation

Local one-shot worker:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py process_ai_jobs --settings=backend_core.local_preview_settings --limit 10
```

It processes available jobs and exits. Schedule every minute using a service account and the same settings/database as the API. On Windows Task Scheduler: program is the absolute venv Python path; arguments are the absolute `manage.py` path, `process_ai_jobs --settings=backend_core.local_preview_settings --limit 10`; Start in is the backend folder. Repeat every minute indefinitely, choose **Do not start a new instance**, run hidden/noninteractively, and keep credentials in the service environment. For authorized hosted deployment, use the hosting scheduler/systemd timer with production settings, never `local_preview_settings`. Ensure the worker is actually running before accepting AI requests.

Lease length is 10 minutes; max attempts are 3, with exponential backoff. Monitor queued jobs older than 5 minutes, failed jobs, expired leases and sanitized error types. Pause workers during schema changes. Do not log prompts, student answers, tokens or raw provider errors.

For a limited pilot record: finalized adaptive attempts; cumulative `adaptive_state.selection_mismatch`; confirmed-interaction provisional correctness disagreements; open/released/resolved struggle counts; and job status/age/retry counts. Current client events include provisional correctness and pack identity, **not numerical client P(L)**. A numerical client/server P(L) divergence dashboard is therefore not yet established; shared-vector parity is available but is not live telemetry. Record this as an open pilot observation requirement. Hold the teacher feedback session before changing thresholds; keep strict D4 and evidence policy intact.

## 5. Migration findings (0037–0047)

Local PostgreSQL rehearsal used 2,000 synthetic pre-0037 steps, not a production-sized dataset. See `output/phase8-migration-audit/receipt.json` and the adjacent SQL files for individual timings and observed locks. 0042 backfilled all 2,000 step links/families and created four **inactive** unreviewed micro-skills. The complete 276-entry reviewed engineering catalogue is a separate explicit seed step.

- These are normal transactional migrations, not a zero-downtime/concurrent-index rollout. `AccessExclusiveLock` and other relation locks were observed. A live reader blocked the DDL probe until its 250 ms lock timeout.
- 0040 and 0045 create partial unique indexes. Inspect duplicate data before proceeding; do not delete conflicts automatically. All rehearsed indexes/constraints validated successfully.
- 0042 scans metadata and performs per-group/per-problem updates, so time and memory can grow materially on real data. Rehearse on a sanitized staging restore of representative size.
- 0047 changes the answer column to 8,192 characters; do not reverse it after longer visual answers exist.
- 0042's reverse is a no-op for the backfill. Reversing the schema is not a safe recovery strategy after evidence is recorded. Prefer stopping the pilot, rolling forward with a fix, or restoring a verified backup into a separate target.

Development settings produced six deploy warnings (HTTPS/HSTS/cookies/debug/secret). A synthetic hardened configuration passed `check --deploy` locally. That does not certify the future host, TLS proxy, service secrets or production environment. Django recommends checking the actual production configuration before release in its [deployment checklist](https://docs.djangoproject.com/en/6.0/howto/deployment/checklist/).

## 6. Authorized staging, then authorized production

**Approval gate:** confirm project identity, separate staging target, recovery owner, maintenance window, secret rotation status and intended code/artifact hashes. Do not point the test runners at Supabase. Do not import local-preview identities or reuse the engineering reviewer record as production content approval.

1. Freeze the release code and preserve the previous deployable artifact. Inventory actual `django_migrations`, row counts, published assignments, release manifests and pending queues. Confirm the target host with the owner without printing passwords. Pause AI workers and place the API in maintenance/read-only mode; finish or deliberately defer active student runs and queued sync. Drain long-lived DB sessions before DDL.
2. Configure protected process/service variables: `USE_CLOUD_DB=True`, the target's `SUPABASE_DB_HOST/PORT/NAME/USER/PASSWORD`, `SINAG_DB_SSLMODE=require`, strong `SECRET_KEY`, `SINAG_DEBUG=False`, explicit `ALLOWED_HOSTS`, HTTPS origins, secure cookies, and trusted-proxy handling only for your known proxy. Use the Supabase direct endpoint or session pooler, not transaction pooling for migration/backup operations. Keep secret values out of shell history.
3. Make a pre-change application backup with a compatible PostgreSQL client. Choose a **new** filename outside the repo. Password is prompted; `--password` is a flag, not followed by the password. Supabase recommends manual exports for free projects, and database dumps do not contain Storage object bytes: back those up separately. See [Supabase backup scope](https://supabase.com/docs/guides/platform/backups).

```powershell
# Target variables below are non-secret identifiers supplied for the approved environment.
$sinagBackupDir = 'D:\SinagBackups'
New-Item -ItemType Directory -Force -Path $sinagBackupDir | Out-Null
$sinagDump = Join-Path $sinagBackupDir ('sinag-public-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump')
if (Test-Path -LiteralPath $sinagDump) { throw 'Refusing to overwrite a backup' }
$env:PGSSLMODE = 'require'
pg_dump --host=$sinagDbHost --port=$sinagDbPort --username=$sinagDbUser --dbname=postgres --schema=public --format=custom --file=$sinagDump --password --verbose
if ($LASTEXITCODE -ne 0) { throw 'Backup failed; do not migrate' }
pg_restore --list $sinagDump
if ($LASTEXITCODE -ne 0) { throw 'Archive unreadable; do not migrate' }
Get-FileHash -LiteralPath $sinagDump -Algorithm SHA256
```

This `public` archive is an **application-schema backup**, including Django migration history. It is not a complete Supabase project disaster-recovery package. Inventory auth/storage metadata, roles, RLS, functions/extensions, Vault/external secret configuration and Storage files. If those are used, follow Supabase's [managed project backup/restore procedure](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) in addition; do not blindly restore managed schemas or system roles into a new project. Keep encrypted off-machine copies with restricted access and retention.

4. Prove restoration into an **empty isolated recovery database** first. Use an explicit recovery hostname/database and an account with permission to create the application objects. Never run this against the source database; do not add `--clean` to make a conflict disappear.

```powershell
pg_restore --host=$sinagRestoreHost --port=$sinagRestorePort --username=$sinagRestoreUser --dbname=$sinagRestoreDatabase --no-owner --no-acl --exit-on-error --single-transaction --password $sinagDump
if ($LASTEXITCODE -ne 0) { throw 'Recovery rehearsal failed; stop rollout' }
```

Inventory required extension/schema dependencies before restore, compare table counts and `django_migrations`, and smoke-test authentication and learning data with outbound email/AI disabled. Archive listing alone is not a restore test. PostgreSQL documents custom archives and restoration controls in [pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html).

5. In the **authorized staging** service environment, execute the reviewed release code:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py check --deploy --fail-level WARNING
.\venv\Scripts\python.exe manage.py showmigrations sinag_core
.\venv\Scripts\python.exe manage.py migrate --plan
# Review SQL for every pending migration before executing the plan:
37..47 | ForEach-Object { .\venv\Scripts\python.exe manage.py sqlmigrate sinag_core ('{0:D4}' -f $_) }

# Stop rather than waiting indefinitely on active traffic. Tune statement timeout from staging timings.
$env:PGOPTIONS = '-c lock_timeout=5s -c statement_timeout=300000'
.\venv\Scripts\python.exe manage.py migrate --noinput
if ($LASTEXITCODE -ne 0) { throw 'Migration stopped; inspect the last applied migration before retry' }
.\venv\Scripts\python.exe manage.py check --deploy --fail-level WARNING
.\venv\Scripts\python.exe manage.py migrate --check
Remove-Item Env:PGOPTIONS
```

Review the whole plan, including any older prerequisites or newer migrations in the selected release. Never use `--fake` to bypass a failure. Individual migrations are atomic, but earlier successful migrations remain committed if a later one fails. Inspect logs, blockers and applied state before deciding to retry.

6. Map the catalogue to **existing staging topics** using a reviewed complete JSON mapping. Run `seed_microskills --mapping <reviewed-file>` as a dry run, then repeat with `--apply`. Do not assume local UUIDs match remote rows. Inspect every conflict and migrated inactive tag; do not automatically reparent evidence or activate ambiguous metadata.
7. Import/review intended Core Pool content for that target. Build it with its actual server UUIDs and a new release number using `build_core_pool --release <N> --topics <quest-uuid> --output <empty-output-folder>`. Have the actual app admin review the exact content/fingerprints, then `activate_core_pool --release <N> --reviewer <approved-app-admin>`. Rebuild matching mobile bundle assets for that release. Local Release 2 assets cannot simply be pointed at a different database with different IDs.
8. Deploy the matching API/mobile artifacts, resume workers, and enable `adaptive_engine_enabled` and `struggle_alerts_enabled` for only 1–2 approved classes through the class teacher's authenticated PATCH endpoint. Recheck publication/enrollment grants, offline reconciliation, visual grading, review approval, rewards, unlocks and remediation with dedicated staging accounts. Do not enable every class by bulk update.
9. Obtain separate production go-ahead after staging migration, recovery and device evidence is reviewed. Repeat steps 1–8 with a fresh production backup and the exact production environment. Gradually reopen writes and monitor errors/queue delay/locks. Keep the baseline artifact and backup until the agreed observation period closes.

## 7. Stop and rollback criteria

Stop on incorrect target identity, failed backup/restore, schema drift, invalid indexes, lock timeout, cross-account evidence, invented credit, duplicated rewards, unusable numeric fallback, or sustained AI failures. Disable pilot class flags, stop workers and preserve queued work for reconciliation. Do not erase unsynced work, mutate released content or reverse the schema casually.

For code-only problems, use the previous artifact only if it is compatible with the expanded schema and content versions. Otherwise retain maintenance mode and roll forward. If data recovery is necessary, restore the verified pre-change package into a separate approved target, validate it and switch configuration deliberately. Quantify data submitted since backup and reconcile rather than silently losing it. Schema reversal or overwriting production requires a separate reviewed recovery action.
