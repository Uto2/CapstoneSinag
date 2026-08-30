@echo off
echo =========================================
echo SINAG Backend Initial Setup
echo =========================================
echo.

echo [1/4] Setting up Python Virtual Environment...
python -m venv venv
call venv\Scripts\activate.bat

echo.
echo [2/4] Installing Django and dependencies...
pip install django djangorestframework psycopg2 python-dotenv django-cors-headers

echo.
echo [3/4] Initializing Django Project (backend_core)...
django-admin startproject backend_core .

echo.
echo [4/4] Creating PostgreSQL Database (sinag_db)...
python -c "import psycopg2; from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT; conn = psycopg2.connect(dbname='postgres', user='postgres', password='qwerty123', host='localhost', port='5432'); conn.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT); cursor = conn.cursor(); cursor.execute('CREATE DATABASE sinag_db'); cursor.close(); conn.close(); print('Database sinag_db created successfully!')"

echo.
echo =========================================
echo Setup Complete! 
echo You can close this window now.
echo =========================================
pause
