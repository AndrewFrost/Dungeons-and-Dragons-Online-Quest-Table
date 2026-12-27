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
    $raw = $rawLabel.Trim()
    $note = ""
    if ($raw -match '\(([^)]*)\)\s*$') { $note = $Matches[1].ToLower() }
    $c = ($raw -replace '\s*\([^)]*\)\s*$', '').Trim()
    if (-not $c) { return "" }

    $isArrival = ($note -imatch '\b(arrival|after exiting|exiting from|coming in|arriving)\b')
    $isAltTp   = ($note -imatch '\b(drunken dragon|alt|secondary|tavern)\b')

    if ($c -imatch '^(stormreach\s*)?teleporter$') { return '__Teleporter__' }
    if ($c -imatch '\bteleport(\s*spawn|\s*arrival(\s*location)?)?\b|^d12$|^bind$') {
        return $(if ($isAltTp) { '__Teleport_Alt__' } else { '__Teleport__' })
    }
    if ($c -imatch '^(guild\s*)?airship(\s*tower|\s*dock|\s*portal)?$') {
        return $(if ($isArrival) { '__Guild_Airship__::in' } else { '__Guild_Airship__' })
    }
    if ($c -imatch '^(default|center|main(\s*entrance|\s*spawn)?)$') { return '__Default__' }
    if ($c -imatch 'morgrave.*upper') { return 'Morgrave University::upper' }
    $stripped = ($c -ireplace '\s+(gate|entrance|door|portal|npc|guide|ferry|ramp|exit)$', '').Trim()
    $mapped = Resolve-TravelNode $stripped
    $baseKey = if ($mapped -and $mapped -ne $stripped) { $mapped } else { (Resolve-TravelNode $c) }
    return $(if ($isArrival) { "$baseKey::in" } else { $baseKey })
}

$lines = [System.IO.File]::ReadAllLines($inFull, [System.Text.Encoding]::UTF8)
$rawZones = [ordered]@{}
$curZone = ""
$skipped = 0
$warnings = @()

for ($i = 0; $i -lt $lines.Count; $i++) {
    $line = $lines[$i].Trim()
    if (-not $line -or $line.StartsWith('//')) { continue }
    if ($line.StartsWith('#') -or ($line.StartsWith('[') -and $line.EndsWith(']'))) {
        $zRaw = (($line -replace '^#+\s*', '') -replace '^\[|\]$', '') -replace '\s*\([^)]*\)\s*$', ''
        $curZone = Resolve-TravelNode $zRaw
        continue
    }
    if (-not $curZone) { $skipped++; continue }
    $ci = $line.IndexOf(':')
    $rawLabel = ""; $locPart = ""
    if ($ci -gt 0) {
        $rawLabel = $line.Substring(0, $ci).Trim()
        $locPart = $line.Substring($ci + 1).Trim()
    } elseif ($line -imatch '^(.*?)\s*((?:You|ou)\s+are\s+(?:on\s+server|at)\b.*)$') {
        $rawLabel = $Matches[1].Trim()
        $locPart = $Matches[2].Trim()
    } else {
        $skipped++; continue
    }
    $label = ($rawLabel -replace '\s*\([^)]*\)\s*$', '').Trim()
    if (-not $locPart -or $locPart -imatch '^(no\s+known|does\s+not\s+exist|none|n/a|skip|-)' -or $locPart -notmatch '\box-?\d') { continue }

    $lx = if ($locPart -match '\blx(-?\d+)') { [double]$Matches[1] } else { 0 }
    $ly = if ($locPart -match '\bly(-?\d+)') { [double]$Matches[1] } else { 0 }
    $areaI = if ($locPart -match '\bi(\d+)') { [int]$Matches[1] } else { $null }
    if ($locPart -notmatch '\box(-?\d+(?:\.\d+)?)') { $skipped++; continue }
    $ox = [double]$Matches[1]
    if ($locPart -notmatch '\boy(-?\d+(?:\.\d+)?)') { $skipped++; continue }
    $oy = [double]$Matches[1]
    $oz = if ($locPart -match '\boz(-?\d+(?:\.\d+)?)') { [double]$Matches[1] } else { 0 }
    $rNum = if ($locPart -match '\br(\d+)') { [int]$Matches[1] } else { 1 }

    # DDO/Turbine landblocks are 160m x 160m (8 x 8 cells of 20m); ox/oy are already 0..160m offsets inside the landblock
    $gx = [math]::Round(([math]::Floor($lx / 8.0) * 160.0) + $ox, 2)
    $gy = [math]::Round(([math]::Floor($ly / 8.0) * 160.0) + $oy, 2)
    $gz = [math]::Round($oz, 2)

    $pKey = Normalize-PortalKey $rawLabel
    if (-not $rawZones.Contains($curZone)) { $rawZones[$curZone] = [ordered]@{} }
    $rawZones[$curZone][$pKey] = [ordered]@{
        label  = $label
        r      = $rNum
        area_I = $areaI
        lx     = [int]$lx
        ly     = [int]$ly
        ox     = $ox
        oy     = $oy
        oz     = $oz
        x      = $gx
        y      = $gy
        z      = $gz
    }
}

# Validate each zone for wrong-side-of-door /loc entries (mismatched area i### or >2500m outlier)
$zones = [ordered]@{}
$parsedCount = 0
foreach ($zk in $rawZones.Keys) {
    $pm = $rawZones[$zk]
    $pKeys = @($pm.Keys)
    $areaCounts = @{}
    foreach ($pk in $pKeys) {
        $ai = $pm[$pk].area_I
        if ($null -ne $ai) {
            if (-not $areaCounts.ContainsKey($ai)) { $areaCounts[$ai] = 0 }
            $areaCounts[$ai]++
        }
    }
    $majorArea = $null; $majorCount = 0
    foreach ($ak in $areaCounts.Keys) {
        if ($areaCounts[$ak] -gt $majorCount) { $majorCount = $areaCounts[$ak]; $majorArea = $ak }
    }
    $xs = @($pKeys | ForEach-Object { [double]$pm[$_].x } | Sort-Object)
    $ys = @($pKeys | ForEach-Object { [double]$pm[$_].y } | Sort-Object)
    $medX = $xs[[math]::Floor($xs.Count / 2)]
    $medY = $ys[[math]::Floor($ys.Count / 2)]

    foreach ($pk in $pKeys) {
        $pt = $pm[$pk]
        if ($null -ne $majorArea -and $majorCount -ge 2 -and $null -ne $pt.area_I -and $pt.area_I -ne $majorArea) {
            $warnings += "WARNING: Skipped $zk -> $($pt.label) (area i$($pt.area_I) != zone majority i$majorArea — wrong side of door?)"
            continue
        }
        $distMed = [math]::Sqrt([math]::Pow($pt.x - $medX, 2) + [math]::Pow($pt.y - $medY, 2))
        if ($pKeys.Count -ge 3 -and $distMed -gt 2500.0) {
            $warnings += "WARNING: Skipped $zk -> $($pt.label) ($([math]::Round($distMed,0))m from zone median — wrong zone?)"
            continue
        }
        if (-not $zones.Contains($zk)) { $zones[$zk] = [ordered]@{} }
        $zones[$zk][$pk] = $pt
        $parsedCount++
    }
}

Write-Host "Parsed $parsedCount portal /loc coordinates across $($zones.Count) zone(s) (skipped $skipped, warnings $($warnings.Count))."
foreach ($w in $warnings) { Write-Host "  $w" }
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
