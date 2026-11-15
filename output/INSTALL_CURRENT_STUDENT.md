# Install the current SINAG Student APK

Built 14 November 2026. App name is SINAG Student Performance.

Connect USB, enable USB debugging, unlock the phone and accept its debugging prompt. Run in PowerShell:

```powershell
cd D:\Sinag
$env:ANDROID_HOME = 'C:\Users\cydel\AppData\Local\Android\Sdk'
powershell -NoProfile -ExecutionPolicy Bypass -File .\sinag_shared\scripts\install-android-performance.ps1 -BuildMetadata .\dist\ap\s0bed40e2\app\performance-build.json -Install
```

Review Android installation prompts on the phone. Open SINAG Student Performance afterward. The installer updates in place and retains app data.

The APK includes its JavaScript and math assets, so Metro and Expo Go are unnecessary. Online requests use `http://172.20.10.5:8000/api/v1`. Keep phone and PC on the same reachable network. If Django is stopped, run:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000 --settings=backend_core.settings
```

The backend database follows its configured settings. A changed PC IP requires an updated API address in a rebuilt APK.

APK file: `D:\Sinag\output\android-performance\s0bed40e2\sinag-student-performance.apk`.
You can also copy it to the phone and open it in Files to Install/Update.
