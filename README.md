# SINAG Development Repository

Welcome to the **SINAG** repository! This is the master codebase for the MATATAG-aligned, RAG + BKT powered math tutoring platform.

If you have just cloned this repository to your local machine (specifically the `sinagStudent` branch), follow this exact step-by-step guide to get everything running perfectly from 0 to 100%.

---

## 🛠️ Phase 1: Install Software Prerequisites
Before touching the code, ensure your computer has the following tools installed:

1. **Python (3.10 or higher)**
   - Download from: [python.org/downloads](https://www.python.org/downloads/)
   - **CRITICAL:** When installing on Windows, you MUST check the box that says **"Add Python to PATH"** before clicking Install.

2. **Node.js (v18 or higher)**
   - Download from: [nodejs.org](https://nodejs.org/) (Get the LTS version)
   - This includes `npm`, which is required for the React frontend and Expo mobile app.

3. **PostgreSQL**
   - Download from: [postgresql.org/download](https://www.postgresql.org/download/)
   - During installation, it will ask you to set a password for the default `postgres` user. **Write this password do wn!**
   - Make sure **pgAdmin 4** is checked during installation (this is the UI we use to view the database).

4. **Expo Go (For testing the mobile app)**
   - Download the **Expo Go** app from the Google Play Store (Android) or App Store (iOS) on your physical mobile phone.

---

## 🗄️ Phase 2: Create the Database
SINAG needs a blank database to store its data.
1. Open the **pgAdmin 4** app you just installed.
2. Enter your master password to log in.
3. On the left sidebar, expand `Servers` > `PostgreSQL 16` (or your version).
4. Right-click on `Databases` > `Create` > `Database...`
5. Name the database **`sinag_db`** and click Save. 
*(Leave pgAdmin open if you want to watch the tables magically appear later!)*

---

## ⚙️ Phase 3: Setup the Django Backend
Open your terminal (Command Prompt, PowerShell, or VS Code Terminal) and follow these exact commands:

1. **Navigate to the backend folder:**
   ```bash
   cd sinag_backend
   ```

2. **Create a Python Virtual Environment:**
   *(This isolates our Python packages so they don't mess up your computer).*
   ```bash
   python -m venv venv
   ```

3. **Activate the Virtual Environment:**
   - On Windows (Command Prompt): `venv\Scripts\activate`
   - On Windows (PowerShell): `.\venv\Scripts\Activate.ps1`
   - On Mac/Linux: `source venv/bin/activate`
   *(You should now see `(venv)` at the start of your terminal line).*

4. **Install all Backend Dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

5. **Configure your Secret API Keys:**
   - In the `sinag_backend` folder, create a new text file and name it exactly **`.env`**.
   - Open `.env` and paste this inside (replace `your_postgres_password` and the Gemini key!):
   ```ini
   DB_NAME=sinag_db
   DB_USER=postgres
   DB_PASSWORD=your_postgres_password
   DB_HOST=localhost
   DB_PORT=5432
   GEMINI_API_KEY=your_actual_gemini_api_key_from_google
   
   # SMTP Settings (Required for Forgot Password flow)
   # Create a Gmail App Password: https://myaccount.google.com/apppasswords
   EMAIL_HOST_USER=your_email@gmail.com
   EMAIL_HOST_PASSWORD=your_16_character_app_password
   ```

6. **Migrate and Seed the Database:**
   *(This builds all the tables in Postgres and instantly populates the Admin account and initial math problems!)*
   ```bash
   python manage.py migrate
   python seed.py
   python manage.py seed_demo_accounts
   ```

   `seed_demo_accounts` creates the shared App Admin, School Admin, Teacher, and Student demo accounts and enrolls the student in the demo classroom. It can be run again after pulling updates. The fixture stores password hashes. Each developer runs this command against their own local PostgreSQL database.

   | Local demo account | Username | Password |
   | --- | --- | --- |
   | App Admin | `appadmin` | `SinagAppAdmin!2026` |
   | School Admin | `demo_schooladmin` | `SinagSchoolAdmin!2026` |
   | Teacher | `edu-990001` | `pazzword` |
   | Student | `LRN-999999998795` | `pazzword` |

7. **Start the Backend Server (Crucial for Mobile App):**
   ```bash
   python manage.py runserver 0.0.0.0:8000
   ```
   *(Running it on `0.0.0.0:8000` is absolutely required so your physical phone on the same Wi-Fi can talk to the backend! Leave this terminal running.)*

---

## 💻 Phase 4: Setup the React Admin Dashboard (Web)

1. Open a **SECOND** terminal window (keep the backend one running!).
2. Navigate to the admin folder:
   ```bash
   cd sinag_admin
   ```
3. Install the Node packages:
   ```bash
   npm install
   ```
4. Start the Admin server:
   ```bash
   npm run dev
   ```
   *The admin dashboard is now live at http://localhost:5173!*

*(You can now log in using Username: `admin` / Password: `admin123`)*

---

## 📱 Phase 5: Setup the Student App (Mobile)

1. Open a **THIRD** terminal window.
2. Navigate to the student app folder:
   ```bash
   cd sinag_student
   ```
3. Install the React Native / Expo packages:
   ```bash
   npm install
   ```
4. Start the Expo Development Server:
   ```bash
   npx expo start -c
   ```
5. **Testing on your Phone:**
   - Ensure your phone and your computer are connected to the **EXACT SAME Wi-Fi NETWORK**.
   - Open the **Expo Go** app on your phone.
   - Scan the large QR code that appears in your terminal.
   - The app will build and open on your phone!
   - Log in with `admin` / `admin123` to test the backend API connection.

---

## 🚀 The Daily Developer Workflow
Once you have done the massive setup above, you **NEVER** have to do it again! 

From tomorrow onwards, whenever you want to work on the code, all you have to do is double-click the **`start_servers.bat`** file located in the main folder. It will automatically boot up both the backend and frontend simultaneously!

---

## 🛠️ Recent Updates (Phase: Student App Polish)
We've made significant progress bridging the math logic and backend APIs!
- **Digital Scratchpad (mathjs):** Hooked up the Scratchpad Modal to `mathjs` for real-time algebraic equivalence checking (e.g., matching $x+y$ and $y+x$).
- **BKT & Gamification Integration:** Successfully wired the `/api/v1/bkt/interaction/` endpoint to the frontend. Submitting answers now automatically awards XP and updates student mastery parameters instantly on the dashboard!
- **Auth Flow Overhaul:** Completely rewrote the Expo Router navigation logic for logging out to use declarative routing and safe state wiping, eliminating the notorious "white screen" and "frozen dashboard" zombie states.
- **UI Polish:** Added elegant cross-fade transitions for the bottom tab navigation.
- **Secure Password Reset:** Implemented a full 3-step OTP email-based "Forgot Password" flow for both the Admin Web Dashboard and the Student Mobile App, complete with dynamic SMTP configuration and an expiring 6-digit verification code.
- *Note for future devs: Needs improvements, functions, and maybe UI will be added kung need, pang8 pa karon.*
