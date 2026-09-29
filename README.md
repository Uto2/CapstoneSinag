# SINAG Development Repository

Welcome to the **SINAG** repository! This is the master codebase for the MATATAG-aligned, RAG + BKT powered math tutoring platform.

## 🚀 Branch: `sinagImprovementsTesting`
You are currently viewing the `sinagImprovementsTesting` branch, which contains a massive overhaul of the Student Curriculum UI, API endpoints, Game mechanics, and Offline Syncing.

---

## 🛠️ Step-by-Step Setup Guide

Follow this guide to get the system running perfectly on your local machine using our new **Cloud Database (Supabase)**.

### 1. Prerequisites
Ensure you have the following installed:
*   **Python (3.10+)**: Make sure to check **"Add Python to PATH"** during installation.
*   **Node.js (v18+)**: Includes `npm`, required for the React frontend and Expo mobile app.
*   **Git**: To clone and switch branches.
*   **Expo Go App**: Installed on your physical Android/iOS phone.

### 2. Pulling this Branch
Open your terminal and clone the repository, then checkout the testing branch:
```bash
git clone https://github.com/Uto2/CapstoneSinag.git
cd CapstoneSinag
git checkout sinagImprovementsTesting
```
*(If you already cloned it, simply run `git fetch` and `git checkout sinagImprovementsTesting`)*

### 3. Setting Up the Backend
We are now using a Cloud PostgreSQL database (Supabase) to keep everyone in sync without needing local database installations!

1. **Navigate to backend and create a virtual environment:**
   ```bash
   cd sinag_backend
   python -m venv venv
   ```
2. **Activate the virtual environment:**
   *   Windows: `venv\Scripts\activate`
   *   Mac/Linux: `source venv/bin/activate`
3. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```
4. **Configure your `.env` file:**
   Create a `.env` file inside `sinag_backend` and paste the following credentials:
   ```ini
   # Database Toggle (True = Supabase, False = Local Postgres)
   USE_CLOUD_DB=True

   # Supabase Credentials (Cloud)
   SUPABASE_DB_NAME=postgres
   SUPABASE_DB_USER=postgres
   SUPABASE_DB_PASSWORD=EhKzeiKRQ9UK7NYk
   SUPABASE_DB_HOST=db.fhdoixlapvbgbzjspbeb.supabase.co
   SUPABASE_DB_PORT=5432

   SECRET_KEY=django-insecure-super-secret-key-change-me-in-production
   DEBUG=True
   GEMINI_API_KEY=your_gemini_api_key

   # SMTP Settings
   EMAIL_HOST_USER=cynoreply3@gmail.com
   EMAIL_HOST_PASSWORD=whzn fvmi ohcj rtql
   DEFAULT_FROM_EMAIL=SINAG Learning <noreply@sinag.edu>
   RAG_MIN_RELEVANCE_SCORE=0.1
   ```
5. **Start the backend server:**
   *(You do NOT need to run migrations or seed the database! Since we are using a cloud database, it's already migrated and seeded!)*
   ```bash
   python manage.py runserver 0.0.0.0:8000
   ```

### 4. Running the Student Mobile App
Leave the backend running, open a **new terminal window**, and start the Expo app:

1. **Navigate to the student folder:**
   ```bash
   cd sinag_student
   ```
2. **Install node modules:**
   ```bash
   npm install
   ```
3. **Start the app:**
   ```bash
   npm start
   ```
4. **Test on your phone:** Connect your phone and PC to the same Wi-Fi network. Open the Expo Go app and scan the QR code printed in the terminal.
5. **Login as a student:**
   *   **Username:** `LRN-999999998795`
   *   **Password:** `pazzword`

---

## 📊 Current State of the Code (What, Where, How)

**What we built:**
*   **Curriculum Engine (Backend):** We transformed the API (`api/views.py`) to support locked modules, prerequisites, and dynamic module loading.
*   **Skill Tree UI (Frontend):** We built a dynamic, gamified "Skill Tree" in the student app (`sinag_student/src/app/(tabs)/skill-tree.tsx`) complete with SVG curved connecting paths (`CurriculumPathNode.tsx`) and progress rings.
*   **AI Lesson Reader:** We built a custom Markdown + LaTeX reader (`lesson.tsx`) that renders AI-generated math formulas perfectly and saves your scroll position!
*   **Smart Quizzes:** The quiz screen (`quiz.tsx`) now evaluates free-text math answers by sending them to the BKT Engine, triggering remedial loops if the student struggles.
*   **Offline Sync:** We added Axios interceptors (`api.ts`) and AsyncStorage (`offlineSync.ts`) so students can still view their curriculum and submit quizzes while offline.

**Where to find the new code:**
*   **Backend:** `sinag_backend/api/views.py` (Endpoints), `sinag_core/models.py` (New Curriculum Models).
*   **Frontend UI:** `sinag_student/src/app/curriculum/`, `sinag_student/src/app/quest/`, and `sinag_student/src/components/`.

**How it works:**
The student opens the app and hits `GET /classes/my-lesson-modules/`. The backend evaluates their BKT profile and calculates which modules are unlocked. The app renders these modules using dynamic SVG curves. When a student clicks a module, they can read lessons, take polls, or complete quizzes. Everything is tracked via `LessonItemProgress` and tied into the gamification engine (XP and badges).

---

## ⚠️ Important Note
**The UI needs improvements.** 
While the underlying mechanics, API connections, state management, and offline caching are 100% functional and robust, the styling (colors, margins, visual hierarchy) is still in a draft state. Future development should focus heavily on polishing the aesthetics to make it look truly premium.

---

## 📝 Final Summary
The `sinagImprovementsTesting` branch represents a monumental leap forward for the SINAG platform. We have successfully ripped out the old, static library system and replaced it with a dynamic, gamified, BKT-driven skill tree. The backend and frontend are fully integrated with our AI capabilities, LaTeX rendering, and offline syncing. All developers should pull this branch and test the flow end-to-end to verify the mechanics before we focus on the final UI polish.
