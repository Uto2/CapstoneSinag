@echo off
setlocal

rem Start every SINAG development service from paths relative to this file.
set "ROOT_DIR=%~dp0"
set "BACKEND_DIR=%ROOT_DIR%sinag_backend"
set "ADMIN_DIR=%ROOT_DIR%sinag_admin"
set "APPADMIN_DIR=%ROOT_DIR%sinag_appadmin"
set "MOBILE_DIR=%ROOT_DIR%sinag_student"
set "BACKEND_PYTHON=%BACKEND_DIR%\venv\Scripts\python.exe"
set "HAS_ERROR=0"

echo =========================================
echo Starting SINAG development servers
echo =========================================
echo.

if not exist "%BACKEND_DIR%\manage.py" (
    echo [ERROR] Django backend was not found.
    set "HAS_ERROR=1"
)

if not exist "%BACKEND_PYTHON%" (
    echo [ERROR] Backend virtual environment was not found.
    echo         Expected: "%BACKEND_PYTHON%"
    set "HAS_ERROR=1"
)

for %%P in ("%ADMIN_DIR%" "%APPADMIN_DIR%" "%MOBILE_DIR%") do (
    if not exist "%%~P\package.json" (
        echo [ERROR] Node project was not found: "%%~P"
        set "HAS_ERROR=1"
    )
    if not exist "%%~P\node_modules" (
        echo [ERROR] Dependencies are missing in: "%%~P"
        echo         Run npm install in that directory.
        set "HAS_ERROR=1"
    )
)

where npm.cmd >nul 2>nul
if errorlevel 1 (
    echo [ERROR] npm was not found. Install Node.js LTS and reopen this file.
    set "HAS_ERROR=1"
)

where npx.cmd >nul 2>nul
if errorlevel 1 (
    echo [ERROR] npx was not found. Install Node.js LTS and reopen this file.
    set "HAS_ERROR=1"
)

if "%HAS_ERROR%"=="1" (
    echo.
    echo Startup cancelled. Fix the errors above and try again.
    pause
    exit /b 1
)

echo [1/4] Django backend: http://localhost:8000
start "SINAG Backend" cmd /k "cd /d "%BACKEND_DIR%" && "%BACKEND_PYTHON%" manage.py runserver 0.0.0.0:8000"
powershell -NoProfile -ExecutionPolicy Bypass -File "%BACKEND_DIR%\start_ai_worker.ps1"

echo [2/4] School Admin: http://localhost:3001/school/login
start "SINAG School Admin" cmd /k "cd /d "%ADMIN_DIR%" && npm run dev"

echo [3/4] Staff sign in: http://localhost:3001
start "SINAG App Admin" cmd /k "cd /d "%APPADMIN_DIR%" && npm run dev"

echo [4/4] SINAG Mobile ^(Student + Teacher^): port 8081
start "SINAG Mobile" cmd /k "cd /d "%MOBILE_DIR%" && npx expo start --port 8081"

echo.
echo All SINAG server windows were launched.
exit /b 0
