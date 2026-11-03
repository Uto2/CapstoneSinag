param()
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
function Set-PrivateEnv([string]$path, [hashtable]$values) {
    $content = if (Test-Path -LiteralPath $path) { [IO.File]::ReadAllText($path) } else { '' }
    foreach ($name in $values.Keys) {
        $pattern = '(?m)^' + [regex]::Escape($name) + '=.*$'
        $line = $name + '=' + $values[$name]
        if ([regex]::IsMatch($content, $pattern)) {
            $replacement = $line
            $content = [regex]::Replace($content, $pattern, [System.Text.RegularExpressions.MatchEvaluator]{ param($match) $replacement })
        } else { $content = $content.TrimEnd() + "`n" + $line + "`n" }
    }
    [IO.File]::WriteAllText($path, $content, [Text.UTF8Encoding]::new($false))
}
$siteKey = (Read-Host 'Paste the Turnstile Site Key').Trim()
$secureKey = Read-Host 'Paste the Turnstile Secret Key (hidden)' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
try {
    $secretKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer).Trim()
    if ($siteKey -notmatch '^[A-Za-z0-9_-]{10,200}$' -or $secretKey -notmatch '^[A-Za-z0-9_-]{10,200}$') { throw 'Key format is invalid. No files were changed.' }
    foreach ($relative in @('sinag_backend/.env','sinag_admin/.env.local','sinag_appadmin/.env.local')) {
        git -C $repoRoot check-ignore --quiet -- $relative
        if ($LASTEXITCODE -ne 0) { throw "Private configuration is not Git-ignored: $relative" }
    }
    foreach ($app in @('sinag_admin','sinag_appadmin')) {
        Set-PrivateEnv (Join-Path $repoRoot "$app/.env.local") @{ VITE_TURNSTILE_ENABLED='true'; VITE_TURNSTILE_SITE_KEY=$siteKey }
    }
    Set-PrivateEnv (Join-Path $repoRoot 'sinag_backend/.env') @{ TURNSTILE_ENABLED='true'; TURNSTILE_SECRET_KEY=$secretKey; TURNSTILE_ALLOWED_HOSTNAMES='localhost,127.0.0.1' }
    Write-Host 'Local Turnstile configuration saved. Restart Django and both Vite servers. No database changes made.'
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $secretKey = $null
}
