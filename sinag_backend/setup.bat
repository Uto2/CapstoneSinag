@echo off
setlocal
cd /d "%~dp0"

echo =========================================
echo SINAG Backend Initial Setup
echo =========================================

where py.exe >nul 2>nul
if not errorlevel 1 (
    set "PYTHON=py.exe"
) else (
    where python.exe >nul 2>nul
    if errorlevel 1 (
        echo [ERROR] Python was not found. Install Python 3.10 or newer.
        pause
        exit /b 1
    )
    set "PYTHON=python.exe"
)

if not exist "venv\Scripts\python.exe" (
    echo [1/3] Creating virtual environment...
    %PYTHON% -m venv venv || exit /b 1
) else (
    echo [1/3] Virtual environment already exists.
)

echo [2/3] Installing dependencies from requirements.txt...
"venv\Scripts\python.exe" -m pip install -r requirements.txt || exit /b 1

if not exist ".env" (
    echo.
    echo [ERROR] Create sinag_backend\.env with your own database and API credentials.
    echo         No passwords are embedded in this setup script.
    pause
    exit /b 1
)

echo [3/3] Checking configuration and applying migrations...
"venv\Scripts\python.exe" manage.py check || exit /b 1
"venv\Scripts\python.exe" manage.py migrate || exit /b 1

echo.
echo Setup complete.
pause
