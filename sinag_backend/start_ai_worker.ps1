$workerRoot = $PSScriptRoot
$workerPython = Join-Path $workerRoot 'venv\Scripts\python.exe'
$existingWorker = Get-CimInstance Win32_Process -Filter "Name = 'python.exe'" | Where-Object { $_.CommandLine -like '*manage.py watch_ai_jobs*' }
if (-not $existingWorker) {
    Start-Process -FilePath $workerPython -ArgumentList @('manage.py', 'watch_ai_jobs') -WorkingDirectory $workerRoot -WindowStyle Hidden
}
