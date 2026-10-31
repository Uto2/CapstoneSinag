# Install only the versions required by the current native performance build.
# Uses Google's catalog/checksums and an already accepted SDK license.
param([string]$SdkPath = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android/Sdk' }))
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$repository = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$cache = Join-Path $repository 'dist/android-toolchain'
$localSdk = Join-Path $repository '.android-toolchain/sdk'
New-Item -ItemType Directory -Force -Path $cache | Out-Null
$catalogPath = Join-Path $cache 'repository.xml'
Invoke-WebRequest -UseBasicParsing -Uri 'https://dl.google.com/android/repository/repository2-1.xml' -OutFile $catalogPath
[xml]$catalog = Get-Content -LiteralPath $catalogPath -Raw
foreach ($package in @('ndk;27.1.12297006','cmake;3.30.5')) {
    $kind, $version = $package.Split(';')
    $sdkEntry = Join-Path $SdkPath "$kind/$version"
    $destination = Join-Path $localSdk "$kind/$version"
    if (Test-Path -LiteralPath (Join-Path $sdkEntry 'source.properties')) { Write-Output "Already installed: $package"; continue }
    if (Test-Path -LiteralPath $sdkEntry) { throw "Incomplete/existing toolchain folder needs inspection: $sdkEntry" }
    $entry = $catalog.SelectNodes("//*[local-name()='remotePackage']") | Where-Object { $_.path -eq $package } | Select-Object -First 1
    if (!$entry) { throw "Google's catalog has no entry for $package" }
    $license = [string]$entry.'uses-license'.ref
    if ($license -ne 'android-sdk-license' -or !(Test-Path -LiteralPath (Join-Path $SdkPath "licenses/$license"))) {
        throw 'The required SDK license has not already been accepted. Review it in Android Studio before proceeding.'
    }
    $archive = $entry.archives.archive | Where-Object { $_.'host-os' -eq 'windows' } | Select-Object -First 1
    $relative = [string]$archive.complete.url
    if ($relative -notmatch '^[a-zA-Z0-9._-]+\.zip$') { throw 'Unexpected SDK archive path.' }
    $expectedHash = ([string]$archive.complete.checksum).Trim()
    if ($expectedHash -notmatch '^[0-9a-fA-F]{40}$') { throw 'Missing SHA-1 checksum in the official catalog.' }
    $zip = Join-Path $cache $relative
    if (!(Test-Path -LiteralPath $zip) -or (Get-FileHash -LiteralPath $zip -Algorithm SHA1).Hash -ne $expectedHash) {
        Write-Output "Downloading $package from Google ($([Math]::Round([double]$archive.complete.size / 1MB)) MiB)."
        $partial = "$zip.partial"
        Invoke-WebRequest -UseBasicParsing -Uri "https://dl.google.com/android/repository/$relative" -OutFile $partial
        if ((Get-FileHash -LiteralPath $partial -Algorithm SHA1).Hash -ne $expectedHash) { throw 'SDK download checksum mismatch; nothing was installed.' }
        Move-Item -LiteralPath $partial -Destination $zip -Force
    }
    $extract = Get-ChildItem -LiteralPath $cache -Directory -Filter "extract-$kind-$version-*" | Select-Object -First 1 -ExpandProperty FullName
    if (!$extract) {
        $extract = Join-Path $cache ("extract-$kind-$version-" + [guid]::NewGuid().ToString('N').Substring(0,8))
        New-Item -ItemType Directory -Path $extract | Out-Null
        Write-Output "Extracting verified archive: $package"
        & tar.exe -xf $zip -C $extract
        if ($LASTEXITCODE -ne 0) { throw 'SDK archive extraction failed.' }
    }
    $content = if (Test-Path -LiteralPath (Join-Path $extract 'source.properties')) { $extract } else {
        Get-ChildItem -LiteralPath $extract -Directory | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'source.properties') } | Select-Object -First 1 -ExpandProperty FullName
    }
    if (!$content -or !(Select-String -LiteralPath (Join-Path $content 'source.properties') -Pattern "^Pkg.Revision\s*=\s*$([regex]::Escape($version))\s*$")) {
        throw 'Extracted SDK package version did not match the requested version.'
    }
    $sourceAbsolute = (Resolve-Path -LiteralPath $content).Path
    $destinationAbsolute = [IO.Path]::GetFullPath($destination)
    if (!$sourceAbsolute.StartsWith([IO.Path]::GetFullPath($cache) + '\', [StringComparison]::OrdinalIgnoreCase) -or
        !$destinationAbsolute.StartsWith([IO.Path]::GetFullPath($localSdk) + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Toolchain move escaped its intended workspace folders.' }
    if (Test-Path -LiteralPath $destinationAbsolute) { throw 'Toolchain destination already exists; refusing to overwrite it.' }
    New-Item -ItemType Directory -Force -Path (Split-Path $destinationAbsolute -Parent) | Out-Null
    Move-Item -LiteralPath $sourceAbsolute -Destination $destinationAbsolute
    New-Item -ItemType Directory -Force -Path (Split-Path $sdkEntry -Parent) | Out-Null
    New-Item -ItemType Junction -Path $sdkEntry -Target $destinationAbsolute | Out-Null
    Write-Output "Installed: $package"
}
