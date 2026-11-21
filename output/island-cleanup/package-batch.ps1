$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.IO.Compression.FileSystem
$folder = Join-Path $PSScriptRoot 'batch-2-no-water'
$files = @(Get-ChildItem -LiteralPath $folder -Filter '*.png')
if ($files.Count -ne 10) { throw "Expected 10 PNGs; found $($files.Count)" }
$preview = New-Object System.Drawing.Bitmap(1250, 540)
$graphics = [System.Drawing.Graphics]::FromImage($preview)
$graphics.Clear([System.Drawing.Color]::FromArgb(239,242,245))
$graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$font = New-Object System.Drawing.Font('Arial', 10)
$index = 0
foreach ($file in $files) {
  $image = [System.Drawing.Bitmap]::FromFile($file.FullName)
  try {
    if ($image.Width -ne 1024 -or $image.Height -ne 1024) { throw "Wrong dimensions: $($file.Name)" }
    if ($image.GetPixel(0,0).A -ne 0 -or $image.GetPixel(1023,1023).A -ne 0) { throw "Missing transparency: $($file.Name)" }
    $x = ($index % 5) * 250
    $y = [Math]::Floor($index / 5) * 270
    $graphics.DrawImage($image, [int]$x, [int]$y, 250, 250)
    $graphics.DrawString($file.BaseName.Replace('_',' '), $font, [System.Drawing.Brushes]::Black, [single]($x + 12), [single]($y + 248))
    Write-Output "$($file.Name): 1024x1024, transparent corners"
  } finally { $image.Dispose() }
  $index++
}
$preview.Save((Join-Path $PSScriptRoot 'batch-2-preview.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$graphics.Dispose()
$preview.Dispose()
$font.Dispose()
$zipPath = Join-Path $PSScriptRoot 'SINAG_Batch_2_Islands_11-20_No_Water.zip'
Compress-Archive -LiteralPath $files.FullName -DestinationPath $zipPath -Force
$archive = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
try {
  if ($archive.Entries.Count -ne 10) { throw 'Archive entry count mismatch' }
  Write-Output "Validated archive: $zipPath (10 PNGs)"
} finally { $archive.Dispose() }
