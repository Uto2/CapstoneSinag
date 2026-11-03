# Install current standalone SINAG Android apps

These internal release APKs are named SINAG Student Performance and SINAG Teacher Performance. They run without Expo Go/Metro. They call http://192.168.254.110:8000/api/v1; Django, not the APK, connects to Supabase. Phone and PC must be on the same reachable network. No database passwords are included in APKs.

## Start the backend
```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000 --settings=backend_core.settings
```
Only start this if another backend is not already running. Private .env must have USE_CLOUD_DB=True. Do not use local_preview_settings for Supabase.

## Install the already-built APKs over USB
Enable Developer options and USB debugging, connect the phone, unlock it and accept its debugging prompt. Then:
```powershell
cd D:\Sinag
powershell -NoProfile -ExecutionPolicy Bypass -File .\sinag_shared\scripts\install-android-performance.ps1 -BuildMetadata .\dist\ap\s0bed40e2\app\performance-build.json -Install
powershell -NoProfile -ExecutionPolicy Bypass -File .\sinag_shared\scripts\install-android-performance.ps1 -BuildMetadata .\dist\ap\t40602329\app\performance-build.json -Install
```
Review any Android security installation prompts yourself. Scripts verify signature, package, artifact hash and source-verification receipt, then update in place without clearing data. Do not uninstall to work around a failed update: that can delete unsynced work.

Alternatively copy the APK onto the phone and open it from Files. Allow installation from that file manager if you choose, then Install/Update. APK paths:
- D:\Sinag\output\android-performance\s0bed40e2\sinag-student-performance.apk
- D:\Sinag\output\android-performance\t40602329\sinag-teacher-performance.apk

## Rebuild after source changes
Requires the existing Node dependencies, Android SDK, JDK and prepared native snapshots on this PC.
```powershell
cd D:\Sinag
node sinag_shared/scripts/refresh-android-performance.cjs dist/ap/s0bed40e2/app/performance-build.json
powershell -NoProfile -ExecutionPolicy Bypass -File .\sinag_shared\scripts\build-android-performance.ps1 -App student -ApiUrl http://192.168.254.110:8000/api/v1 -ResumeMetadata .\dist\ap\s0bed40e2\app\performance-build.json -JourneyMetrics
node sinag_shared/scripts/refresh-android-performance.cjs dist/ap/t40602329/app/performance-build.json
powershell -NoProfile -ExecutionPolicy Bypass -File .\sinag_shared\scripts\build-android-performance.ps1 -App teacher -ApiUrl http://192.168.254.110:8000/api/v1 -ResumeMetadata .\dist\ap\t40602329\app\performance-build.json -JourneyMetrics
```
Then run installation commands above. If the PC IP changes, create a build for the new API URL; these resume commands require the existing URL.

## After installing
Open each app from Android's app drawer. Use Supabase student/teacher accounts. Old local-preview sessions may expire or fail; sign in to the correct environment. Preserve unsynced local work for review rather than clearing storage. Installing/updating is not a full end-to-end acceptance test. Actions now reach shared Supabase records.
