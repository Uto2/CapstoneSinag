@echo off
setlocal

rem Start every SINAG development service from paths relative to this file.
set "ROOT_DIR=%~dp0"
set "BACKEND_DIR=%ROOT_DIR%sinag_backend"
set "ADMIN_DIR=%ROOT_DIR%sinag_admin"
set "APPADMIN_DIR=%ROOT_DIR%sinag_appadmin"
set "STUDENT_DIR=%ROOT_DIR%sinag_student"
set "TEACHER_DIR=%ROOT_DIR%sinag_teacher"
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

for %%P in ("%ADMIN_DIR%" "%APPADMIN_DIR%" "%STUDENT_DIR%" "%TEACHER_DIR%") do (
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

echo [1/5] Django backend: http://localhost:8000
start "SINAG Backend" "%ComSpec%" /k "cd /d ""%BACKEND_DIR%"" && ""%BACKEND_PYTHON%"" manage.py runserver 0.0.0.0:8000"

echo [2/5] School Admin: http://localhost:3000
start "SINAG School Admin" "%ComSpec%" /k "cd /d ""%ADMIN_DIR%"" && npm.cmd run dev"

echo [3/5] App Admin: http://localhost:3001
start "SINAG App Admin" "%ComSpec%" /k "cd /d ""%APPADMIN_DIR%"" && npm.cmd run dev"

echo [4/5] Student Expo: port 8081
start "SINAG Student" "%ComSpec%" /k "cd /d ""%STUDENT_DIR%"" && npx.cmd expo start --port 8081"

echo [5/5] Teacher Expo: port 8082
start "SINAG Teacher" "%ComSpec%" /k "cd /d ""%TEACHER_DIR%"" && npx.cmd expo start --port 8082"

echo.
echo All SINAG server windows were launched.
exit /b 0
