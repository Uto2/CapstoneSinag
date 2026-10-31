param(
    [Parameter(Mandatory=$true)][ValidateSet('student','teacher')][string]$App,
    [ValidateSet('Inspect','Startup','Frames')][string]$Mode = 'Inspect',
    [ValidateRange(1,100)][int]$Repetitions = 30,
    [ValidateRange(5,60)][int]$CaptureSeconds = 20,
    [ValidateSet('unknown','signed-out','signed-in')][string]$SessionState = 'unknown',
    [string]$Serial,
    [string]$BuildMetadata
)
$ErrorActionPreference = 'Stop'
$repository = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
$adb = Join-Path $sdk 'platform-tools/adb.exe'
if (!(Test-Path -LiteralPath $adb)) { throw 'ADB not found. Set ANDROID_HOME to the installed SDK.' }
$devices = @(& $adb devices | Select-String '^([^\s]+)\s+device$' | ForEach-Object { $_.Matches[0].Groups[1].Value })
if ($Serial) { if ($devices -notcontains $Serial) { throw 'The selected device is not connected/authorized.' } }
elseif ($devices.Count -eq 1) { $Serial = $devices[0] }
else { throw 'Connect and authorize exactly one phone, or pass -Serial explicitly. No measurement was recorded.' }
function Invoke-Adb([string[]]$Arguments) {
    $result = & $adb -s $Serial @Arguments
    if ($LASTEXITCODE -ne 0) { throw 'An ADB command failed; no success result was substituted.' }
    return $result
}
$package = "ph.sinag.performance.$App"
$installed = Invoke-Adb @('shell','pm','list','packages',$package)
if ($installed -notcontains "package:$package") { throw 'Install the isolated performance APK first; ordinary apps and Expo Go are not targeted.' }
$details = @{}
foreach ($property in @('ro.product.model','ro.build.version.release','ro.build.version.sdk','ro.product.cpu.abilist')) {
    $details[$property] = (Invoke-Adb @('shell','getprop',$property) | Out-String).Trim()
}
$build = $null
if ($BuildMetadata) {
    $build = Get-Content -LiteralPath $BuildMetadata -Raw | ConvertFrom-Json
    if (!$build.apk_built -or !$build.internal_test_only -or $build.package_id -ne $package) { throw 'Build metadata does not describe a built APK for this performance app.' }
}
$result = [ordered]@{ captured_at = (Get-Date).ToUniversalTime().ToString('o'); package_id = $package; mode = $Mode;
    device = $details; build = $build; session_state = $SessionState; samples = @(); status = 'inspected'; note = 'No account data or device serial is included.' }
if ($Mode -ne 'Inspect') {
    $policy = Invoke-Adb @('shell','dumpsys','window','policy')
    if ($policy -match '^\s*showing=true\s*$') { throw 'Unlock the phone before measuring; no locked-screen result was accepted.' }
}
if ($Mode -eq 'Startup') {
    $result.note = 'Process-cold activity launch timings from am start -W. OS caches are not cleared; these are not time-to-useful-content or Macrobenchmark results.'
    $result.status = 'measured'
    for ($index = 1; $index -le $Repetitions; $index++) {
        Invoke-Adb @('shell','am','force-stop',$package) | Out-Null
        $launch = Invoke-Adb @('shell','am','start','-W','-n',"$package/.MainActivity")
        if (!($launch -match '^Status:\s+ok$')) { throw "Launch $index did not report success; measurement stopped." }
        $sample = [ordered]@{ iteration = $index }
        foreach ($metric in @('ThisTime','TotalTime','WaitTime')) {
            $match = $launch | Select-String "^${metric}:\s+(\d+)$"
            $sample[$metric] = if ($match) { [int]$match.Matches[0].Groups[1].Value } else { $null }
        }
        if ($null -eq $sample['TotalTime']) { throw 'Activity timing was unavailable; no zero was substituted.' }
        # Android can report an activity draw before a JavaScript startup crash.
        # Do not accept that short draw time as a successful app launch.
        Start-Sleep -Milliseconds 1500
        $focus = Invoke-Adb @('shell','dumpsys','window') | Select-String 'mCurrentFocus='
        if (!$focus -or !($focus -match [regex]::Escape("$package/$package.MainActivity")) -or $focus -match 'Application Error|Application Not Responding') {
            $result.status = 'invalid'
            $result.note = "Launch $index did not retain a healthy foreground window; timing acceptance stopped."
            $result.samples += $sample
            break
        }
        $result.samples += $sample
        Write-Output "Launch $index/$Repetitions`: TotalTime=$($sample['TotalTime']) ms"
    }
    $orderedTimes = @($result.samples | ForEach-Object { $_.TotalTime } | Sort-Object)
    $middle = [int][Math]::Floor($orderedTimes.Count / 2)
    $median = if ($orderedTimes.Count % 2 -eq 0) { ($orderedTimes[$middle-1] + $orderedTimes[$middle]) / 2.0 } else { $orderedTimes[$middle] }
    if ($result.status -eq 'measured') { $result.summary = @{ count = $orderedTimes.Count; median_total_time_ms = $median;
        p95_total_time_ms = $orderedTimes[[Math]::Ceiling(.95*$orderedTimes.Count)-1]; p95_interpretation = if ($orderedTimes.Count -lt 30) { 'Exploratory: fewer than 30 samples' } else { 'Activity launch only; useful-content timing remains separate' } }
    }
} elseif ($Mode -eq 'Frames') {
    Invoke-Adb @('shell','dumpsys','gfxinfo',$package,'reset') | Out-Null
    Write-Output "Navigate/scroll SINAG on the phone for the next $CaptureSeconds seconds. This collects native frame statistics, not learning outcomes."
    Start-Sleep -Seconds $CaptureSeconds
    $result.status = 'captured'
    $result.note = 'Native gfxinfo counters/framestats for the operator-controlled window; idle time and JS/content availability are not inferred.'
    $result.frame_statistics = @(Invoke-Adb @('shell','dumpsys','gfxinfo',$package,'framestats'))
}
$output = Join-Path $repository ('output/android-performance/measurements-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force -Path $output | Out-Null
$json = Join-Path $output "$App-$($Mode.ToLower()).json"
$result | ConvertTo-Json -Depth 15 | Set-Content -LiteralPath $json -Encoding utf8
Write-Output "Measurement report: $json"
if ($result.status -eq 'invalid') { throw $result.note }
