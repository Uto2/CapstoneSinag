@echo off
echo Starting Sinag Backend (Mobile-Ready)...
start cmd /k "cd /d d:\Sinag\sinag_backend && venv\Scripts\python manage.py runserver 0.0.0.0:8000"

echo Starting Sinag Admin Frontend...
start cmd /k "cd /d d:\Sinag\sinag_admin && npm run dev"

echo Starting Sinag Student Expo Server...
start cmd /k "cd /d d:\Sinag\sinag_student && npx expo start -c"

echo Starting Sinag Teacher Expo Server...
start cmd /k "cd /d d:\Sinag\sinag_teacher && npx expo start -c --port 8082"

echo Servers are starting up!
