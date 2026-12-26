# Imports raw DDO /loc portal coordinates from wiki_exports\portal_locs.txt
# into DDO_BUILTIN_PORTAL_COORDS in JavaScript\game_Reference.js.
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File Scripts\import_portal_locs.ps1
#   powershell -ExecutionPolicy Bypass -File Scripts\import_portal_locs.ps1 -InputPath wiki_exports\portal_locs.txt -DryRun
param(
    [string]$InputPath = "wiki_exports\portal_locs.txt",
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$inFull = if ([System.IO.Path]::IsPathRooted($InputPath)) { $InputPath } else { Join-Path $root $InputPath }
$grPath = Join-Path $root 'JavaScript\game_Reference.js'

if (-not (Test-Path $inFull)) {
    Write-Host "Input file not found: $inFull"
    Write-Host "Copy wiki_exports\portal_locs_template.txt to wiki_exports\portal_locs.txt and paste raw DDO /loc lines beside any portals you collect."
    exit 1
}

Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 2147483647

$grText = [System.IO.File]::ReadAllText($grPath, [System.Text.Encoding]::UTF8)

# Load travel node rules from game_Reference.js so zone & portal names normalize identically to the app
$ruleMatches = [regex]::Matches($grText, '\{ pattern: /([^/]+)/i,\s+node: "([^"]+)" \}')
$nodeRules = @()
foreach ($m in $ruleMatches) {
    $nodeRules += [pscustomobject]@{ Pattern = $m.Groups[1].Value; Node = $m.Groups[2].Value }
}

function Resolve-TravelNode([string]$raw) {
    $c = $raw.Trim()
    if (-not $c) { return "" }
    foreach ($r in $nodeRules) {
        if ($c -imatch $r.Pattern) { return $r.Node }
    }
    return $c
}

function Normalize-PortalKey([string]$rawLabel) {
    $c = $rawLabel.Trim()
    if ($c -imatch '^(teleport(\s*spawn|\s*arrival)?|d12|bind)$') { return '__Teleport__' }
    if ($c -imatch '^(stormreach\s*)?teleporter$') { return '__Teleporter__' }
    if ($c -imatch '^(guild\s*)?airship(\s*tower|\s*dock|\s*portal)?$') { return '__Guild_Airship__' }
    if ($c -imatch '^(default|center|main(\s*entrance|\s*spawn)?)$') { return '__Default__' }
    $stripped = ($c -ireplace '\s+(gate|entrance|door|portal|npc|guide|ferry|ramp|exit)$', '').Trim()
    $mapped = Resolve-TravelNode $stripped
    if ($mapped -and $mapped -ne $stripped) { return $mapped }
    return (Resolve-TravelNode $c)
}

$lines = [System.IO.File]::ReadAllLines($inFull, [System.Text.Encoding]::UTF8)
$zones = [ordered]@{}
$curZone = ""
$parsedCount = 0
$skipped = 0

for ($i = 0; $i -lt $lines.Count; $i++) {
    $line = $lines[$i].Trim()
    if (-not $line -or $line.StartsWith('//')) { continue }
    if ($line.StartsWith('#') -or ($line.StartsWith('[') -and $line.EndsWith(']'))) {
        $zRaw = ($line -replace '^#+\s*', '') -replace '^\[|\]$', ''
        $curZone = Resolve-TravelNode $zRaw
        continue
    }
    if (-not $curZone) { $skipped++; continue }
    $ci = $line.IndexOf(':')
    if ($ci -le 0) { $skipped++; continue }
    $label = $line.Substring(0, $ci).Trim()
    $locPart = $line.Substring($ci + 1).Trim()
    if (-not $locPart -or $locPart -notmatch 'ox-?\d') { continue } # blank template slot

    $lx = if ($locPart -match '\blx(-?\d+)') { [double]$Matches[1] } else { 0 }
    $ly = if ($locPart -match '\bly(-?\d+)') { [double]$Matches[1] } else { 0 }
    if ($locPart -notmatch '\box(-?\d+(?:\.\d+)?)') { $skipped++; continue }
    $ox = [double]$Matches[1]
    if ($locPart -notmatch '\boy(-?\d+(?:\.\d+)?)') { $skipped++; continue }
    $oy = [double]$Matches[1]
    $oz = if ($locPart -match '\boz(-?\d+(?:\.\d+)?)') { [double]$Matches[1] } else { 0 }
    $rNum = if ($locPart -match '\br(\d+)') { [int]$Matches[1] } else { 1 }

    $pKey = Normalize-PortalKey $label
    if (-not $zones.Contains($curZone)) { $zones[$curZone] = [ordered]@{} }
    $zones[$curZone][$pKey] = [ordered]@{
        label = $label
        r     = $rNum
        lx    = [int]$lx
        ly    = [int]$ly
        ox    = $ox
        oy    = $oy
        oz    = $oz
        x     = [math]::Round(($lx * 20.0) + $ox, 2)
        y     = [math]::Round(($ly * 20.0) + $oy, 2)
        z     = [math]::Round($oz, 2)
    }
    $parsedCount++
}

Write-Host "Parsed $parsedCount portal /loc coordinates across $($zones.Count) zone(s) (skipped $skipped)."
foreach ($zk in $zones.Keys) {
    $pm = $zones[$zk]
    $pKeys = @($pm.Keys)
    $maxD = 0.0; $maxPair = ""
    for ($a = 0; $a -lt $pKeys.Count; $a++) {
        for ($b = $a + 1; $b -lt $pKeys.Count; $b++) {
            $pa = $pm[$pKeys[$a]]; $pb = $pm[$pKeys[$b]]
            $d = [math]::Sqrt([math]::Pow($pb.x - $pa.x, 2) + [math]::Pow($pb.y - $pa.y, 2)) + 0.5 * [math]::Abs($pb.z - $pa.z)
            if ($d -gt $maxD) { $maxD = $d; $maxPair = "$($pKeys[$a]) <-> $($pKeys[$b])" }
        }
    }
    Write-Host ("  {0}: {1} portals (max span: {2:N1}m via {3})" -f $zk, $pKeys.Count, $maxD, $maxPair)
}

if ($DryRun) {
    Write-Host "DryRun specified; no files modified."
    exit 0
}

$jsonStr = $ser.Serialize($zones)
$pattern = '(?s)const DDO_BUILTIN_PORTAL_COORDS = \{.*?\};'
if ($grText -notmatch $pattern) {
    throw "Could not find DDO_BUILTIN_PORTAL_COORDS block in JavaScript\game_Reference.js"
}
$updated = [regex]::Replace($grText, $pattern, ('const DDO_BUILTIN_PORTAL_COORDS = ' + $jsonStr + ';'), 1)
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($grPath, $updated, $utf8NoBom)
Write-Host "Updated DDO_BUILTIN_PORTAL_COORDS in JavaScript\game_Reference.js."
