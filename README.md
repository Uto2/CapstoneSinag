# SINAG Development Repository

Welcome to the **SINAG** repository! This is the master codebase for the MATATAG-aligned, RAG + BKT powered math tutoring platform.

If you have just cloned this repository to your local machine, follow this exact step-by-step guide to get everything running perfectly from 0 to 100%.

---

##  Phase 1: Install Software Prerequisites
Before touching the code, ensure your computer has the "Holy Trinity" of backend development installed:

1. **Python (3.10 or higher)**
   - Download from: [python.org/downloads](https://www.python.org/downloads/)
   - **CRITICAL:** When installing on Windows, you MUST check the box that says **"Add Python to PATH"** before clicking Install.

2. **Node.js (v18 or higher)**
   - Download from: [nodejs.org](https://nodejs.org/) (Get the LTS version)
   - This includes `npm`, which is required for the React frontend.

3. **PostgreSQL**
   - Download from: [postgresql.org/download](https://www.postgresql.org/download/)
   - During installation, it will ask you to set a password for the default `postgres` user. **Write this password down!**
   - Make sure **pgAdmin 4** is checked during installation (this is the UI we use to view the database).

---

##  Phase 2: Create the Database
SINAG needs a blank database to store its data.
1. Open the **pgAdmin 4** app you just installed.
2. Enter your master password to log in.
3. On the left sidebar, expand `Servers` > `PostgreSQL 16` (or your version).
4. Right-click on `Databases` > `Create` > `Database...`
5. Name the database **`sinag_db`** and click Save. 
*(Leave pgAdmin open if you want to watch the tables magically appear later!)*

---

##  Phase 3: Setup the Django Backend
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
   ```

6. **Migrate and Load the Database Dump:**
   *(This builds all the tables in Postgres and instantly loads all the admin accounts, math problems, and AI Vectors!)*
   ```bash
   python manage.py migrate
   python manage.py loaddata db_dump.json
   ```

7. **Start the Backend Server:**
   ```bash
   python manage.py runserver
   ```
    *The backend is now live at http://127.0.0.1:8000! Leave this terminal running.*

---

##  Phase 4: Setup the React Admin Dashboard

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

##  The Daily Developer Workflow
Once you have done the massive setup above, you **NEVER** have to do it again! 

From tomorrow onwards, whenever you want to work on the code, all you have to do is double-click the **`start_servers.bat`** file located in the main folder. It will automatically boot up both the backend and frontend simultaneously!
