# SINAG Teacher

The teacher-facing Expo application for SINAG. It connects to the Django REST API and lets authenticated teachers create classes and manage their class rosters.

## Current Features

- Teacher-only JWT authentication
- Secure login persistence with Expo SecureStore
- Protected teacher routes
- Active-class dashboard
- Class creation with an automatically generated invite code
- Class roster viewing
- Manual enrollment of students from the teacher's school
- Safe removal of students from a class without deleting their accounts
- Invite-code regeneration
- Logout

Curriculum, quest assignment, and analytics are represented in the class workspace and are planned for a later implementation.

## Requirements

- Node.js and npm
- Expo Go on the mobile device
- Python backend dependencies installed in `sinag_backend/venv`
- PostgreSQL configured for the SINAG backend
- Phone and development computer connected to the same local network

## Install Dependencies

From the repository root:

```powershell
cd sinag_teacher
npm.cmd install
```

## Start the Backend

The backend must listen on all network interfaces so a physical phone can reach it:

```powershell
cd C:\Users\honey\Desktop\SINAG_CODE\CapstoneSinag\sinag_backend
.\venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000
```

Keep this terminal open while using the application.

To verify the backend from the development computer, open:

```text
http://127.0.0.1:8000/api/v1/health/
```

To verify it from a phone, replace the address with the computer's IPv4 address. For the current development network:

```text
http://192.168.254.100:8000/api/v1/health/
```

The phone must be able to open this address before mobile login can work.

## Run with Expo Go

Open another terminal:

```powershell
cd C:\Users\honey\Desktop\SINAG_CODE\CapstoneSinag\sinag_teacher
npx.cmd expo start --clear --lan
```

Then:

1. Open Expo Go on the phone.
2. Scan the QR code displayed by Expo.
3. Wait for the application bundle to load.
4. Enter a teacher account's username and password.

### Development Teacher Account

```text
Username: teacher1
Password: SinagTeacher123!
```

This account is intended only for local development. Change or remove the password before using the project in a shared or production environment.

## Teacher Workflow

```text
Teacher Login
    -> Active Classes Dashboard
    -> Create or Select a Class
    -> Class Workspace
    -> View Roster
    -> Add or Remove Students
```

Only classes owned by the authenticated teacher are returned by the backend. Eligible students are restricted to active student accounts from the same school that are not already enrolled in the selected class.

## API Connection

The API client is located at `src/lib/api.ts`.

When running through Expo, it reads Expo's development host address and connects to port `8000` automatically. Its fallback address is intended for the Android emulator:

```text
http://10.0.2.2:8000/api/v1
```

Teacher access and refresh tokens are stored separately from student tokens using these SecureStore keys:

```text
teacher_access_token
teacher_refresh_token
```

## Validation

Run the teacher application type check:

```powershell
cd sinag_teacher
npm.cmd run typecheck
```

Run the backend checks and teacher roster tests:

```powershell
cd sinag_backend
.\venv\Scripts\python.exe manage.py check
.\venv\Scripts\python.exe manage.py test api.tests_teacher_roster
```

## Troubleshooting

### The app opens, but login fails

- Confirm Django is running with `0.0.0.0:8000`.
- Open the health-check URL from the phone's browser.
- Confirm the phone and computer use the same local network.
- Temporarily disable a phone VPN or mobile data.
- Allow Python through Windows Firewall on private networks.
- Restart Expo with `npx.cmd expo start --clear --lan`.

### No students appear in Add Students

The database must contain active users with the `student` role. Their school must match the logged-in teacher's school, and they must not already be enrolled in the selected class.

### Pylance cannot resolve Django imports

Select this interpreter in VS Code:

```text
sinag_backend\venv\Scripts\python.exe
```

Then run `Developer: Reload Window` from the VS Code command palette.

## Main Project Structure

```text
sinag_teacher/
|-- src/
|   |-- app/
|   |   |-- index.tsx             # Teacher login
|   |   |-- dashboard.tsx         # Active classes
|   |   |-- class/[classId].tsx   # Class roster workspace
|   |   `-- _layout.tsx           # Authentication routing
|   |-- context/AuthContext.tsx   # Teacher session state
|   `-- lib/api.ts                # Django API client
|-- app.json
|-- package.json
`-- tsconfig.json
```
