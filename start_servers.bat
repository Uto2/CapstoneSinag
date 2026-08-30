@echo off
echo Starting Sinag Backend...
start cmd /k "cd /d d:\Sinag\sinag_backend && venv\Scripts\python manage.py runserver"

echo Starting Sinag Admin Frontend...
start cmd /k "cd /d d:\Sinag\sinag_admin && npm run dev"

echo Servers are starting up!
