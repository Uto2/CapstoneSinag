@echo off
setlocal

rem Resolve every project path relative to this script, regardless of where the
rem repository was cloned or which drive it is on.
set "ROOT_DIR=%~dp0"
set "BACKEND_DIR=%ROOT_DIR%sinag_backend"
set "ADMIN_DIR=%ROOT_DIR%sinag_admin"
set "STUDENT_DIR=%ROOT_DIR%sinag_student"
set "TEACHER_DIR=%ROOT_DIR%sinag_teacher"
set "BACKEND_PYTHON=%BACKEND_DIR%\venv\Scripts\python.exe"
set "HAS_ERROR=0"

echo =========================================
echo Starting SINAG development servers
echo Project: %ROOT_DIR%
echo =========================================
echo.

if not exist "%BACKEND_DIR%\manage.py" (
    echo [ERROR] Backend not found: "%BACKEND_DIR%"
    set "HAS_ERROR=1"
)

if not exist "%BACKEND_PYTHON%" (
    echo [ERROR] Backend virtual environment not found.
    echo         Run: cd /d "%BACKEND_DIR%" ^&^& python -m venv venv ^&^& venv\Scripts\python -m pip install -r requirements.txt
    set "HAS_ERROR=1"
)

if not exist "%ADMIN_DIR%\package.json" (
    echo [ERROR] Admin app not found: "%ADMIN_DIR%"
    set "HAS_ERROR=1"
)

if not exist "%STUDENT_DIR%\package.json" (
    echo [ERROR] Student app not found: "%STUDENT_DIR%"
    set "HAS_ERROR=1"
)

where npm.cmd >nul 2>nul
if errorlevel 1 (
    echo [ERROR] npm was not found. Install Node.js LTS and reopen this script.
    set "HAS_ERROR=1"
)

where npx.cmd >nul 2>nul
if errorlevel 1 (
    echo [ERROR] npx was not found. Install Node.js LTS and reopen this script.
    set "HAS_ERROR=1"
)

if "%HAS_ERROR%"=="1" (
    echo.
    echo Startup cancelled. Fix the errors above and try again.
    pause
    exit /b 1
)

echo [1/3] Starting Django backend on http://localhost:8000 ...
start "SINAG Backend" "%ComSpec%" /k "cd /d ""%BACKEND_DIR%"" && ""%BACKEND_PYTHON%"" manage.py runserver 0.0.0.0:8000"

echo [2/3] Starting admin dashboard ...
start "SINAG Admin" "%ComSpec%" /k "cd /d ""%ADMIN_DIR%"" && npm.cmd run dev"

echo [3/3] Starting student Expo app ...
start "SINAG Student" "%ComSpec%" /k "cd /d ""%STUDENT_DIR%"" && npx.cmd expo start"

rem The integration branch currently has no tracked teacher package. If one is
rem added later, start it automatically without requiring another script edit.
if exist "%TEACHER_DIR%\package.json" (
    echo [optional] Starting teacher app ...
    start "SINAG Teacher" "%ComSpec%" /k "cd /d ""%TEACHER_DIR%"" && npm.cmd run start"
)

echo.
echo Server windows launched successfully.
exit /b 0
