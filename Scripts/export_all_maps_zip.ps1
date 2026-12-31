# Offline Batch Map ZIP Exporter for local file:/// users
# Packages all hi-res 3D Hub, Wilderness, and Quest WebP maps into a single uncompressed (STORE) ZIP archive.
# Matches browser ZIP folder layout: Hubs/, Quests/, and Quests/Floors/.
# Usage:
#   powershell -ExecutionPolicy Bypass -File Scripts\export_all_maps_zip.ps1 [-OutZip "path\to\maps.zip"]
param(
    [string]$OutZip = ""
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$repoRoot = Split-Path -Parent $PSScriptRoot
if (-not $OutZip) {
    $OutZip = Join-Path $repoRoot "ddo_all_hires_3d_maps.zip"
} else {
    $OutZip = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutZip)
}

$mapsDir  = Join-Path $repoRoot "Images\Maps"
$questDir = Join-Path $repoRoot "Images\Quest_Maps"
if (-not (Test-Path $mapsDir) -and -not (Test-Path $questDir)) {
    throw "Map image directories not found under $repoRoot\Images\"
}

$hubMaps   = if (Test-Path $mapsDir)  { @(Get-ChildItem $mapsDir  -Filter "*.webp" -File | Sort-Object Name) } else { @() }
$questMaps = if (Test-Path $questDir) { @(Get-ChildItem $questDir -Filter "*.webp" -File | Sort-Object Name) } else { @() }
if (($hubMaps.Count + $questMaps.Count) -eq 0) {
    throw "No .webp map files found to package."
}

$outParent = Split-Path -Parent $OutZip
if ($outParent -and -not (Test-Path $outParent)) {
    New-Item -ItemType Directory -Force -Path $outParent | Out-Null
}

$tmpZip = $OutZip + ".tmp"
if (Test-Path -LiteralPath $tmpZip) { Remove-Item -LiteralPath $tmpZip -Force }

$zip = $null
try {
    $zip = [System.IO.Compression.ZipFile]::Open($tmpZip, [System.IO.Compression.ZipArchiveMode]::Create)
    foreach ($f in $hubMaps) {
        [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, ("Hubs/" + $f.Name), [System.IO.Compression.CompressionLevel]::NoCompression)
    }
    foreach ($f in $questMaps) {
        $entryPath = if ($f.Name -match '_f\d+\.webp$') { "Quests/Floors/" + $f.Name } else { "Quests/" + $f.Name }
        [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $entryPath, [System.IO.Compression.CompressionLevel]::NoCompression)
    }
    $zip.Dispose()
    $zip = $null
    Move-Item -LiteralPath $tmpZip -Destination $OutZip -Force
} catch {
    if ($zip) { $zip.Dispose() }
    if (Test-Path -LiteralPath $tmpZip) { Remove-Item -LiteralPath $tmpZip -Force -ErrorAction SilentlyContinue }
    throw
}

$mb = [Math]::Round((Get-Item -LiteralPath $OutZip).Length / 1MB, 1)
Write-Host ("Created {0} ({1} hubs + {2} quests/floors = {3} MB)" -f $OutZip, $hubMaps.Count, $questMaps.Count, $mb)
