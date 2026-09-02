@echo off
echo Starting Sinag Backend (Mobile-Ready)...
start cmd /k "cd /d d:\Sinag\sinag_backend && venv\Scripts\python manage.py runserver 0.0.0.0:8000"

echo Starting Sinag Admin Frontend...
start cmd /k "cd /d d:\Sinag\sinag_admin && npm run dev"

echo Starting Sinag Student Expo Server...
start cmd /k "cd /d d:\Sinag\sinag_student && npx expo start"

echo Servers are starting up!
