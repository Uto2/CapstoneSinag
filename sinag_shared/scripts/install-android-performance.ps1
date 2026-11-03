param([Parameter(Mandatory=$true)][string]$BuildMetadata, [switch]$Install)
$ErrorActionPreference = 'Stop'
$metadata = Get-Content -LiteralPath $BuildMetadata -Raw | ConvertFrom-Json
if (!$metadata.internal_test_only -or !$metadata.apk_built -or $metadata.package_id -notmatch '^ph\.sinag\.performance\.(student|teacher)$') {
    throw 'Only a successfully built, isolated SINAG performance APK can be used.'
}
if (!$metadata.verified_bundle_sha256) { throw 'Rebuild with application source verification before installing this test APK.' }
$apk = (Resolve-Path -LiteralPath $metadata.apk_path).Path
if ((Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash -ne $metadata.sha256) { throw 'APK hash differs from its build metadata.' }
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
$tools = Join-Path $sdk 'build-tools/36.0.0'
$badging = & (Join-Path $tools 'aapt.exe') dump badging $apk
if ($LASTEXITCODE -ne 0 -or !($badging -match "^package: name='$([regex]::Escape($metadata.package_id))'")) { throw 'APK package identity did not match metadata.' }
if ($badging -match 'application-debuggable') { throw 'Performance APK must not be debuggable.' }
$manifest = & (Join-Path $tools 'aapt.exe') dump xmltree $apk AndroidManifest.xml
if ($LASTEXITCODE -ne 0 -or !($manifest -match 'E: profileable')) { throw 'The performance APK is not shell-profileable.' }
$previousJavaHome = $env:JAVA_HOME
try {
    if (Test-Path -LiteralPath 'C:\Program Files\Android\Android Studio\jbr\bin\java.exe') { $env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr' }
    & (Join-Path $tools 'apksigner.bat') verify $apk
    if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed.' }
} finally { $env:JAVA_HOME = $previousJavaHome }
Write-Output "Verified internal APK: $($metadata.package_id) (non-debuggable, profileable, signature/hash checked)."
if ($Install) {
    $adb = Join-Path $sdk 'platform-tools/adb.exe'
    $devices = @(& $adb devices | Select-String '^([^\s]+)\s+device$' | ForEach-Object { $_.Matches[0].Groups[1].Value })
    if ($devices.Count -ne 1) { throw 'Connect exactly one authorized phone before installation.' }
    & $adb -s $devices[0] install -r $apk
    if ($LASTEXITCODE -ne 0) { throw 'Installation did not succeed. No app data was cleared and no app was uninstalled.' }
    Write-Output 'Installed the isolated performance app; existing app data was retained.'
}
