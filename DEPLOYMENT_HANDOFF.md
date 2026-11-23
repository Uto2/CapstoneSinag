# SINAG Deployment & Continuation Handoff

> **For Antigravity CLI (`agy`) on another machine:** Read this file to resume seamlessly where we left off. **No secrets, passwords, or API keys are stored here** — all credentials live safely in Azure App Service Environment Variables, Vercel Project Environment Variables, or local untracked `.env` files.

---

## 1. Live Production Architecture ($0 Student Stack)

| Layer | Service & Region | Live URL / Resource | Source Branch |
| --- | --- | --- | --- |
| **Custom Domain & DNS** | Name.com (GitHub Student Pack, Auto-Renew OFF) | `sinagedu.app` | — |
| **Backend API + AI Worker** | Azure App Service Linux (Python 3.12, Basic B1, **Japan East**) | `https://api.sinagedu.app` (`sinagedu-api`) | `sinagAiTeacher` (GitHub Actions) |
| **Web Portals (Unified)** | Vercel Hobby (`Sinag / capstonesinag`) | `https://www.sinagedu.app` (`/`) & `https://www.sinagedu.app/school` | `sinagAiTeacher` (Auto-deploy) |
| **Database & RAG Vector Store** | Supabase Cloud (`ap-northeast-1`, Tokyo) | 36+ DepEd documents / 1,507 `gemini-embedding-2` chunks | Cloud |
| **Bot Protection** | Cloudflare Turnstile (Managed, Free) | Active on `sinagedu.app` & `www.sinagedu.app` | Azure + Vercel env vars |
| **Mobile App (Student + Teacher)** | Expo (`sinag_student`, React Native 0.88) | Ready for EAS `.apk` build when user requests | `sinagAiTeacher` |

### Verified Live Health Checks
- `GET https://api.sinagedu.app/health/` → `{"status": "ok", "service": "sinag-backend"}` (HTTPS Managed Cert active)
- `https://www.sinagedu.app` & `https://www.sinagedu.app/school` → Live with HTTPS, new `SinagNewLogo`, clean School Admin dashboard (no floating background watermark), and Cloudflare Turnstile working on login.

---

## 2. Completed Work Already on `sinagAiTeacher`

1. **AI Co-Pilot & Mobile Stability:**
   - Fixed 15s Axios timeout on AI drafting by upgrading AI routes to `120000ms` (`AI_REQUEST_TIMEOUT_MS` in `sinag_shared/teacherApi.ts`, `sinag_student`, `sinag_teacher`).
   - Added creation timestamps, relative freshness pills (`NEW · 6m ago`, `Today`), `reviewed_at`, and Newest/Oldest sort toggle in Review & Approval Studio (`sinag_shared/TeacherReviewQueue.tsx`, `sinag_backend/api/serializers.py`).
   - Fixed RN 0.88 Fabric touch freeze after closing nested modals via `ChoiceSheetHostModal` (`sinag_shared/MobileChoiceSheet.tsx`) and lazy-mounted `NoticeProvider` (`sinag_shared/mobileUI.tsx`).
   - Updated `sinag_backend/start_ai_worker.ps1` to stop stale local `watch_ai_jobs` workers before starting a fresh one.
2. **Cloud Deployment Setup (`eea4521`, `c7c3a5d`):**
   - Root `requirements.txt` + `sinag_backend/requirements.txt` (`gunicorn`, `whitenoise`), `sinag_backend/startup.sh` (activates Oryx `antenv`, runs `collectstatic` + `migrate`, starts auto-restarting `watch_ai_jobs` + Gunicorn).
   - Trimmed `.github/workflows/sinagaiteacher_sinagedu-api.yml` to deploy only `requirements.txt`, `sinag_backend/`, `sinag_shared/adaptive/`, and `sinag_shared/deped_offices.json`.
   - Optional OpenRouter LLM support already built into `sinag_backend/rag_engine/utils.py` & `sinag_backend/api/ai_jobs.py` (`OPENROUTER_API_KEY` + `SINAG_OPENROUTER_MODEL`, default `google/gemini-2.5-flash`; falls back automatically to Gemini when unset; embeddings remain on Gemini `gemini-embedding-2`).
   - Unified single Vercel static build via `vercel.json` + `scripts/build-web.mjs` (`dist_web/` for `sinag_appadmin`, `dist_web/school/` for `sinag_admin`).
3. **Branding Refresh (`f237277`, `59df659`):**
   - Replaced all web logos & favicons (`sinag_appadmin` + `sinag_admin`) with smooth anti-aliased icons extracted from `output/logos/SinagNewLogo.jpg`, and removed the floating background orb watermark from `sinag_admin/src/components/SinagSolarBackdrop.jsx`.
   - Generated seamless full-bleed `1024×1024` mobile app icons & safe-zone Android adaptive icons, transparent stacked logos, and a 60fps native-driver **animated logo splash screen** (`sinag_student/src/components/AppSplash.tsx` + smooth fade-scale handoff in `sinag_student/src/app/_layout.tsx`).
4. **Team Branch Merge (`b902583` — `AppVol2.5_BKTUPDATE`):**
   - Safely merged all 5 commits from `origin/AppVol2.5_BKTUPDATE` (BKT mastery calibration, deduplicated multi-step updates, offline quiz download on `/quest/topic`, splash preloading `isHydrating`, compressed island/badge PNGs, Teacher Heatmap screen, achievements, migration `0061_remove_existing_poll_items.py`, 6 new DepEd PDFs) while preserving 100% of Azure/Vercel configs, OpenRouter support, and new SINAG branding.
   - Fixed 2 RN 0.88 TypeScript `Modal.onRequestClose` return-type errors in `sinag_shared/TeacherDashboardScreen.tsx` & `TeacherProfileScreen.tsx`.
5. **Pre-Flight Mobile EAS Config (Ready, Build Not Yet Run):**
   - Added `app.sinagedu.mobile` package/bundle ID in `sinag_student/app.json`, created `sinag_student/eas.json` (`preview` & `production` APK profiles with `EXPO_PUBLIC_API_URL=https://api.sinagedu.app/api/v1`) and `.easignore`.
   - Enforced LF line endings on `sinag_shared/math_engine/**` (and `public/math_engine/**`) via `.gitattributes` so `withMathEngineAssets.cjs` SHA-256 integrity checks pass during Android EAS prebuild.

---

## 3. Critical Rules & Solved Gotchas (Do Not Break!)

- **Git Branch & Author:** `sinagAiTeacher` is the GitHub default branch and Production Branch on both **Azure** and **Vercel**. Pushing to `origin/sinagAiTeacher` automatically deploys to live Azure & Vercel. Use author `Uto2 <Sikmab3@gmail.com>`.
- **Azure Startup Command:** Must remain relative: `bash sinag_backend/startup.sh` (Oryx extracts to `/tmp/<hash>/`, NOT `/home/site/wwwroot/`).
- **Web API URL (`VITE_API_URL`):** Must be exact HTTPS origin **without** `/api/v1` (`https://api.sinagedu.app`).
- **Mobile API URL (`EXPO_PUBLIC_API_URL`):** Must **include** `/api/v1` (`https://api.sinagedu.app/api/v1`).
- **Turnstile Frontend Flag:** `VITE_TURNSTILE_ENABLED` in Vercel must be strictly lowercase `'true'` under **Project (`Sinag / capstonesinag`) → Settings → Environment Variables** (Config/public visibility, Production checked).
- **System Status Page (`/school` → System Health):** Showing *"Platform-Level Telemetry Scope"* for a School Admin is intentional RBAC (`403 Restricted`); only Platform Superadmins (`is_superuser`) view cross-school server telemetry.
- **Protected Assets:** Never delete PDFs in `sinag_backend/learning_materials/`, never commit `.env` files or `sinag_backend/db.sqlite3`, and maintain Dark/Light mode + responsive compatibility in `sinag_admin` and `sinag_appadmin`.
- **Windows Shell:** PowerShell 5.1 uses `;` (not `&&`).

---

## 4. Next Steps (Wait for User Command Before Running!)

1. **Build Standalone Android `.apk` (`sinag_student` — Student + Teacher):**
   - Do **not** trigger EAS build until the user says to proceed.
   - When requested: sign in to Expo (`npx eas-cli login`), link project (`npx eas-cli init`), and build APK (`npx eas-cli build -p android --profile production`) inside `sinag_student/`.
2. **Host `.apk` & Add Download Button to `sinagedu.app`:**
   - Upload the built `.apk` to **GitHub Releases** on `Uto2/CapstoneSinag` ($0).
   - Add a **Download Android App (.apk)** button + scannable QR code on the `sinag_appadmin` landing page (`https://www.sinagedu.app`).
3. **Optional Before Capstone Defense:**
   - Add `OPENROUTER_API_KEY` + `SINAG_OPENROUTER_MODEL=google/gemini-2.5-flash` in Azure App Service Environment Variables for higher AI quota (no code rebuild needed).
   - Delete any temporary local scratch files containing env exports on the desktop PC.
