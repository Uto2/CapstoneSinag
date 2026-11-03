param(
    [Parameter(Mandatory=$true)][ValidateSet('student','teacher')][string]$App,
    [Parameter(Mandatory=$true)][string]$ApiUrl,
    [string]$Architecture = 'arm64-v8a',
    [string]$ResumeMetadata,
    [switch]$CacheDisabled,
    [switch]$JourneyMetrics,
    [switch]$PrepareOnly
)
$ErrorActionPreference = 'Stop'
if ($Architecture -notmatch '^(arm64-v8a|armeabi-v7a|x86_64)(,(arm64-v8a|armeabi-v7a|x86_64))*$') { throw 'Unsupported Android ABI list.' }
$repository = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$prepareScript = Join-Path $PSScriptRoot 'prepare-android-performance.cjs'
$nodeExe = (Get-Command node -ErrorAction Stop).Source
$sdkPath = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
$jdkPath = 'C:\Program Files\Android\Android Studio\jbr'
if (!(Test-Path -LiteralPath (Join-Path $sdkPath 'platform-tools/adb.exe'))) { throw 'Android SDK not found. Set ANDROID_HOME to its installed folder.' }
if (!(Test-Path -LiteralPath (Join-Path $jdkPath 'bin/java.exe'))) {
    if ($env:JAVA_HOME) { $jdkPath = $env:JAVA_HOME } else { throw 'Set JAVA_HOME to an installed JDK supported by the Expo Android toolchain.' }
}
$prepareArguments = @($prepareScript, '--app', $App, '--api-url', $ApiUrl)
if ($CacheDisabled) { $prepareArguments += '--cache-disabled' }
if ($JourneyMetrics) { $prepareArguments += '--journey-metrics' }
if ($ResumeMetadata) {
    $metadataPath = (Resolve-Path -LiteralPath $ResumeMetadata).Path
    $snapshot = Get-Content -LiteralPath $metadataPath -Raw | ConvertFrom-Json
    $allowedRoot = Join-Path $repository 'dist'
    if (!$metadataPath.StartsWith($allowedRoot + '\', [StringComparison]::OrdinalIgnoreCase) -or
        !$snapshot.internal_test_only -or !$snapshot.native_prepared -or
        (Split-Path $metadataPath -Parent) -ne $snapshot.project -or
        $snapshot.package_id -ne "ph.sinag.performance.$App" -or
        $snapshot.api_url -ne $ApiUrl.TrimEnd('/') -or $snapshot.cache_disabled -ne [bool]$CacheDisabled -or [bool]$snapshot.journey_metrics -ne [bool]$JourneyMetrics) {
        throw 'Resume metadata does not match the isolated app/API/cache/diagnostic configuration.'
    }
    $snapshot | Add-Member -NotePropertyName metadata_path -NotePropertyValue $metadataPath -Force
    $snapshot | Add-Member -NotePropertyName expo_cli -NotePropertyValue (Join-Path $snapshot.source_project 'node_modules/expo/bin/cli') -Force
    Write-Output 'Resuming the retained native snapshot; no app data or native outputs are cleared.'
} else {
    $snapshotJson = & $nodeExe @prepareArguments
    if ($LASTEXITCODE -ne 0) { throw 'Performance snapshot preparation failed.' }
    $snapshot = $snapshotJson | ConvertFrom-Json
}
$previousJavaHome = $env:JAVA_HOME
$previousAndroidHome = $env:ANDROID_HOME
$previousCi = $env:CI
$previousApiUrl = $env:EXPO_PUBLIC_API_URL
$previousCacheFlag = $env:EXPO_PUBLIC_DISABLE_READ_CACHE
$previousTimingFlag = $env:EXPO_PUBLIC_PERFORMANCE_LOGS
$previousJourneyFlag = $env:EXPO_PUBLIC_JOURNEY_METRICS
$previousNodeEnvironment = $env:NODE_ENV
$previousGradleHome = $env:GRADLE_USER_HOME
$previousTemp = $env:TEMP
$previousTmp = $env:TMP
try {
    $env:JAVA_HOME = $jdkPath
    $env:ANDROID_HOME = $sdkPath
    $env:CI = '1'
    $env:GRADLE_USER_HOME = Join-Path $repository '.android-toolchain/gradle'
    $env:TEMP = Join-Path $repository '.android-toolchain/tmp'
    $env:TMP = $env:TEMP
    New-Item -ItemType Directory -Force -Path $env:GRADLE_USER_HOME,$env:TEMP | Out-Null
    $env:NODE_ENV = 'production'
    $env:EXPO_PUBLIC_API_URL = $snapshot.api_url
    $env:EXPO_PUBLIC_DISABLE_READ_CACHE = ([string]$snapshot.cache_disabled).ToLowerInvariant()
    $env:EXPO_PUBLIC_PERFORMANCE_LOGS = 'false'
    $env:EXPO_PUBLIC_JOURNEY_METRICS = ([string][bool]$snapshot.journey_metrics).ToLowerInvariant()
    if (!$ResumeMetadata) {
        Write-Output "Generating isolated native project: $($snapshot.project)"
        Push-Location $snapshot.project
        try {
            & $nodeExe $snapshot.expo_cli prebuild . --platform android --no-install --template $snapshot.template --skip-dependency-update 'react-native,react'
            if ($LASTEXITCODE -ne 0) { throw 'Expo native generation failed; the snapshot has been retained for diagnosis.' }
        } finally { Pop-Location }
    }
    & $nodeExe $prepareScript --finalize $snapshot.metadata_path --sdk $sdkPath | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Native performance configuration failed.' }
    Write-Output "Metadata: $($snapshot.metadata_path)"
    if ($PrepareOnly) { return }
    Push-Location (Join-Path $snapshot.project 'android')
    try {
        & .\gradlew.bat :app:assembleRelease --console=plain --no-daemon --max-workers=1 "-PreactNativeArchitectures=$Architecture"
        if ($LASTEXITCODE -ne 0) { throw 'Android compilation failed; generated files/logs are retained.' }
    } finally { Pop-Location }
    & $nodeExe (Join-Path $PSScriptRoot 'verify-android-bundle.cjs') $snapshot.metadata_path
    if ($LASTEXITCODE -ne 0) { throw 'Bundled application source verification failed; APK will not be accepted.' }
    $apk = Join-Path $snapshot.project 'android/app/build/outputs/apk/release/app-release.apk'
    if (!(Test-Path -LiteralPath $apk)) { throw 'Gradle returned success but the release APK was not found.' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $bundlePath = Join-Path $snapshot.project 'android/app/build/generated/assets/react/release/index.android.bundle'
    $bundleHash = (Get-FileHash -LiteralPath $bundlePath -Algorithm SHA256).Hash
    $zip = [System.IO.Compression.ZipFile]::OpenRead($apk)
    try {
        $entry = $zip.GetEntry('assets/index.android.bundle')
        if (!$entry) { throw 'APK has no embedded application bundle.' }
        $stream = $entry.Open()
        $hasher = [System.Security.Cryptography.SHA256]::Create()
        try { $embeddedHash = [BitConverter]::ToString($hasher.ComputeHash($stream)).Replace('-', '') }
        finally { $stream.Dispose(); $hasher.Dispose() }
        if ($embeddedHash -ne $bundleHash) { throw 'Packaged APK bundle differs from the verified generated bundle.' }
    } finally { $zip.Dispose() }
    $artifactDirectory = Join-Path $repository ('output/android-performance/' + (Split-Path (Split-Path $snapshot.project -Parent) -Leaf))
    New-Item -ItemType Directory -Force -Path $artifactDirectory | Out-Null
    $artifact = Join-Path $artifactDirectory "sinag-$App-performance.apk"
    Copy-Item -LiteralPath $apk -Destination $artifact
    $metadata = Get-Content -LiteralPath $snapshot.metadata_path -Raw | ConvertFrom-Json
    $metadata.apk_built = $true
    $metadata | Add-Member -NotePropertyName verified_bundle_sha256 -NotePropertyValue $bundleHash -Force
    $metadata | Add-Member -NotePropertyName apk_path -NotePropertyValue $artifact -Force
    $metadata | Add-Member -NotePropertyName sha256 -NotePropertyValue (Get-FileHash -LiteralPath $artifact -Algorithm SHA256).Hash -Force
    $metadata | Add-Member -NotePropertyName architecture -NotePropertyValue $Architecture -Force
    $metadata | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $snapshot.metadata_path -Encoding utf8
    Copy-Item -LiteralPath $snapshot.metadata_path -Destination (Join-Path $artifactDirectory 'performance-build.json')
    Write-Output "Internal performance APK: $artifact"
} finally {
    $env:JAVA_HOME = $previousJavaHome
    $env:ANDROID_HOME = $previousAndroidHome
    $env:CI = $previousCi
    $env:EXPO_PUBLIC_API_URL = $previousApiUrl
    $env:EXPO_PUBLIC_DISABLE_READ_CACHE = $previousCacheFlag
    $env:EXPO_PUBLIC_PERFORMANCE_LOGS = $previousTimingFlag
    $env:EXPO_PUBLIC_JOURNEY_METRICS = $previousJourneyFlag
    $env:NODE_ENV = $previousNodeEnvironment
    $env:GRADLE_USER_HOME = $previousGradleHome
    $env:TEMP = $previousTemp
    $env:TMP = $previousTmp
}
