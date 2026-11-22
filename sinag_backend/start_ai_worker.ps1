$workerRoot = $PSScriptRoot
$workerPython = Join-Path $workerRoot 'venv\Scripts\python.exe'
$existingWorkers = Get-CimInstance Win32_Process -Filter "Name = 'python.exe'" | Where-Object { $_.CommandLine -like '*manage.py watch_ai_jobs*' }
foreach ($proc in $existingWorkers) {
    Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
}
Start-Process -FilePath $workerPython -ArgumentList @('manage.py', 'watch_ai_jobs') -WorkingDirectory $workerRoot -WindowStyle Hidden
