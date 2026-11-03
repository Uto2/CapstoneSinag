$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
& .\venv\Scripts\python.exe scripts\setup_local_preview.py
if ($LASTEXITCODE -ne 0) { throw 'Local setup failed.' }
Write-Host 'LOCAL PREVIEW ONLY: dist/local-preview.sqlite3. No Supabase connection.'
& .\venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000 --settings=backend_core.local_preview_settings
