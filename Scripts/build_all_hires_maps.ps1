# Canonical Unified DDO Hi-Res 3D Map Builder, Coverage Auditor & QA Pipeline
# Modes:
#   -Mode Audit           : Full .dat coverage audit of all 65+ Atlas hubs/wildernesses & 599 unique quests -> wiki_exports/map_coverage_audit.json
#   -Mode HubAnomalyCheck : 6-point Anomaly Pre-Pass across all mapped hub/wilderness chunks -> wiki_exports/hub_anomaly_report.json
#   -Mode StressTest      : Renders 28 stress-test quests (14 edge-case + 14 era calibration) + 5 hubs into preview dir + contact sheets
#   -Mode Hubs            : Batch renders public hubs & wildernesses (Phase 3)
#   -Mode Quests          : Batch renders quests by era/pack (Phase 4)
#   -Mode SyncQuestHubs   : Syncs parent_Hub / recall_Hub across all quest chunks & manifest from hub pins + fixed location parser
param(
    [ValidateSet("Audit", "HubAnomalyCheck", "StressTest", "Hubs", "Quests", "SyncQuestHubs")]
    [string]$Mode = "Audit",
    [string]$DdoDir = "",
    [string]$Batch = "All",
    [string]$Only = "",
    [string]$PreviewDir = "",
    [switch]$ContactSheet,
    [switch]$SkipExisting
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot "ddo_3d_map_renderer_core.ps1")

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 134217728

function Read-JsJsonObject {
    param([string]$Path, [string]$Marker)
    $raw = [IO.File]::ReadAllText($Path, [Text.Encoding]::UTF8)
    $idx = if ($Marker) { $raw.IndexOf($Marker) } else { 0 }
    if ($idx -lt 0) { throw "Marker '$Marker' not found in $Path" }
    $start = $raw.IndexOf('{', $idx)
    if ($start -lt 0) { throw "Opening '{' not found after '$Marker' in $Path" }
    # Track balanced braces respecting strings
    $depth = 0; $inStr = $false; $qChar = [char]0; $esc = $false; $end = -1
    for ($i = $start; $i -lt $raw.Length; $i++) {
        $c = $raw[$i]
        if ($inStr) {
            if ($esc) { $esc = $false; continue }
            if ($c -eq '\') { $esc = $true; continue }
            if ($c -eq $qChar) { $inStr = $false }
            continue
        }
        if ($c -eq '"' -or $c -eq "'") { $inStr = $true; $qChar = $c; continue }
        if ($c -eq '{') { $depth++ }
        elseif ($c -eq '}') { $depth--; if ($depth -eq 0) { $end = $i; break } }
    }
    if ($end -lt 0) { throw "Unclosed JSON object in $Path" }
    return $ser.DeserializeObject($raw.Substring($start, $end - $start + 1))
}

function Read-JsonTableRows {
    $jtPath = Join-Path $repoRoot "JavaScript\JSON_Table.js"
    $jtRaw  = [IO.File]::ReadAllText($jtPath, [Text.Encoding]::UTF8)
    $bS = $jtRaw.IndexOf('let table_Body_Array = ') + 23
    $bE = $jtRaw.LastIndexOf('];')
    return $ser.DeserializeObject($jtRaw.Substring($bS, $bE - $bS + 1))
}

function Read-HubChunkPayload {
    param([string]$ChunkPath)
    $ct = [IO.File]::ReadAllText($ChunkPath, [Text.Encoding]::UTF8)
    $regIdx = $ct.IndexOf('__ddoRegisterHubMapChunk(')
    $j0 = $ct.IndexOf('{', $regIdx)
    $j1 = $ct.LastIndexOf(');')
    return $ser.DeserializeObject($ct.Substring($j0, $j1 - $j0))
}

# ============================================================================
# MODE: HubAnomalyCheck (6-Point Pre-Pass on All Currently Mapped Hubs/Wilds)
# ============================================================================
if ($Mode -eq "HubAnomalyCheck") {
    Write-Host "=== MODE: HubAnomalyCheck (6-Point Anomaly Pre-Pass on All Mapped Hubs & Wildernesses) ==="
    $hubMan = Read-JsJsonObject -Path (Join-Path $repoRoot "JavaScript\hub_Map_Manifest.js") -Marker "const DDO_HUB_MAP_MANIFEST ="
    $jtRows = Read-JsonTableRows
    $zAlpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"

    # Index JSON_Table playable quests by normalized location name
    $questsByLocNorm = @{}
    foreach ($r in $jtRows) {
        if ([string]$r["adventure_Type"] -in @("Adventure Area", "Non-Adventure")) { continue }
        $loc = [string]$r["location"]
        $qn  = [string]$r["adventure_Name"]
        if (-not $loc -or -not $qn) { continue }
        $ln = Normalize-DdoName $loc
        if (-not $questsByLocNorm.ContainsKey($ln)) { $questsByLocNorm[$ln] = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase) }
        [void]$questsByLocNorm[$ln].Add($qn)
    }

    $report = New-Object System.Collections.ArrayList
    $totalFlags = 0
    foreach ($hk in $hubMan["hubs"].Keys) {
        $meta = $hubMan["hubs"][$hk]
        $chunkRel = [string]$meta["chunk"]
        $chunkAbs = Join-Path $repoRoot ($chunkRel -replace '/', '\')
        $hub = Read-HubChunkPayload -ChunkPath $chunkAbs
        $imgRel = [string]$hub["image"]
        $imgAbs = Join-Path $repoRoot ($imgRel -replace '/', '\')

        $ng = $hub["navGrid"]
        $rows = if ($ng -and $ng["grid"]) { @($ng["grid"]) } else { @() }
        $zRows = if ($ng -and $ng["zGrid"]) { @($ng["zGrid"]) } else { @() }
        $nR = $rows.Count
        $nC = if ($nR -gt 0) { ([string]$rows[0]).Length } else { 0 }
        $W = [double]$hub["width"]; $H = [double]$hub["height"]
        $zBase = if ($ng -and $null -ne $ng["zBase"]) { [double]$ng["zBase"] } else { 0.0 }
        $zStep = if ($ng -and $null -ne $ng["zStep"]) { [double]$ng["zStep"] } else { 1.0 }

        # Build 2D walkable array & BFS from default_Arrival (exact hub_Maps.js legend: '.' = blocked, o/r/w/b/u/s/j/l = walkable!)
        $walk = New-Object 'bool[,]' $nR, $nC
        $walkCount = 0
        for ($gy = 0; $gy -lt $nR; $gy++) {
            $line = [string]$rows[$gy]
            for ($gx = 0; $gx -lt $nC; $gx++) {
                $ch = $line[$gx]
                if ($ch -ne '.' -and $ch -ne '#' -and $ch -ne ' ') { $walk[$gy, $gx] = $true; $walkCount++ }
            }
        }

        $portals = if ($hub["portals"]) { @($hub["portals"]) } else { @() }
        $quests  = if ($hub["quests"])  { @($hub["quests"]) }  else { @() }
        $pois    = if ($hub["pois"])    { @($hub["pois"]) }    else { @() }
        $defArr  = [string]$hub["default_Arrival"]

        # Seed BFS from default_Arrival portal (or first walkable portal)
        $seedPt = $null
        foreach ($p in $portals) {
            if ([string]$p["key"] -eq $defArr) { $seedPt = $p; break }
        }
        if (-not $seedPt -and $portals.Count -gt 0) { $seedPt = $portals[0] }
        $reach = New-Object 'bool[,]' $nR, $nC
        $reachCount = 0
        if ($seedPt -and $nR -gt 0 -and $nC -gt 0 -and $W -gt 0 -and $H -gt 0) {
            $su = [double]$seedPt["u"]; $sv = [double]$seedPt["v"]
            $sgx = [Math]::Max(0, [Math]::Min($nC - 1, [int][Math]::Floor(($su / $W) * $nC)))
            $sgy = [Math]::Max(0, [Math]::Min($nR - 1, [int][Math]::Floor(($sv / $H) * $nR)))
            # Snap seed up to 4 cells if needed
            if (-not $walk[$sgy, $sgx]) {
                $found = $false
                for ($rad = 1; $rad -le 5 -and -not $found; $rad++) {
                    for ($dy = -$rad; $dy -le $rad -and -not $found; $dy++) {
                        for ($dx = -$rad; $dx -le $rad; $dx++) {
                            $nx = $sgx + $dx; $ny = $sgy + $dy
                            if ($nx -ge 0 -and $nx -lt $nC -and $ny -ge 0 -and $ny -lt $nR -and $walk[$ny, $nx]) {
                                $sgx = $nx; $sgy = $ny; $found = $true; break
                            }
                        }
                    }
                }
            }
            if ($walk[$sgy, $sgx]) {
                # Build optional in-hub teleport bridges (hub.teleports OR navGrid.teleport_Links, e.g. Guild Airship Top Deck <-> Cargo Hold)
                $tpAdj = @{}
                $tpSources = New-Object System.Collections.ArrayList
                if ($hub.ContainsKey("teleports") -and $hub["teleports"]) { foreach ($x in @($hub["teleports"])) { [void]$tpSources.Add($x) } }
                if ($ng -and $ng.ContainsKey("teleport_Links") -and $ng["teleport_Links"]) { foreach ($x in @($ng["teleport_Links"])) { [void]$tpSources.Add($x) } }
                foreach ($tpl in $tpSources) {
                    $fx = [Math]::Max(0, [Math]::Min($nC - 1, [int][Math]::Floor(([double]$tpl["from_U"] / $W) * $nC)))
                    $fy = [Math]::Max(0, [Math]::Min($nR - 1, [int][Math]::Floor(([double]$tpl["from_V"] / $H) * $nR)))
                    $tx = [Math]::Max(0, [Math]::Min($nC - 1, [int][Math]::Floor(([double]$tpl["to_U"] / $W) * $nC)))
                    $ty = [Math]::Max(0, [Math]::Min($nR - 1, [int][Math]::Floor(([double]$tpl["to_V"] / $H) * $nR)))
                    $fId = $fy * $nC + $fx; $tId = $ty * $nC + $tx
                    if (-not $tpAdj.ContainsKey($fId)) { $tpAdj[$fId] = New-Object 'System.Collections.Generic.List[int]' }
                    [void]$tpAdj[$fId].Add($tId)
                    $isBidir = if ($tpl.ContainsKey("bidirectional")) { [bool]$tpl["bidirectional"] } else { -not [bool]$tpl["one_Way"] }
                    if ($isBidir) {
                        if (-not $tpAdj.ContainsKey($tId)) { $tpAdj[$tId] = New-Object 'System.Collections.Generic.List[int]' }
                        [void]$tpAdj[$tId].Add($fId)
                    }
                }
                $qBfs = New-Object 'System.Collections.Generic.Queue[int]'
                $reach[$sgy, $sgx] = $true; $qBfs.Enqueue($sgy * $nC + $sgx)
                $dx8 = @(1,-1,0,0,1,-1,1,-1); $dy8 = @(0,0,1,-1,1,1,-1,-1)
                while ($qBfs.Count -gt 0) {
                    $cur = $qBfs.Dequeue(); $cy = [int][Math]::Floor($cur / $nC); $cx = $cur % $nC
                    $reachCount++
                    if ($tpAdj.ContainsKey($cur)) {
                        foreach ($tid in $tpAdj[$cur]) {
                            $ty = [int][Math]::Floor($tid / $nC); $tx = $tid % $nC
                            if ($walk[$ty, $tx] -and -not $reach[$ty, $tx]) { $reach[$ty, $tx] = $true; $qBfs.Enqueue($tid) }
                        }
                    }
                    for ($k = 0; $k -lt 8; $k++) {
                        $nx = $cx + $dx8[$k]; $ny = $cy + $dy8[$k]
                        if ($nx -ge 0 -and $nx -lt $nC -and $ny -ge 0 -and $ny -lt $nR -and $walk[$ny, $nx] -and -not $reach[$ny, $nx]) {
                            $reach[$ny, $nx] = $true; $qBfs.Enqueue($ny * $nC + $nx)
                        }
                    }
                }
            }
        }

        $oobPins = New-Object System.Collections.ArrayList
        $blockedPins = New-Object System.Collections.ArrayList
        $unreachPins = New-Object System.Collections.ArrayList
        $zMismatchPins = New-Object System.Collections.ArrayList
        $badDefaultArrival = ($portals.Count -gt 0 -and -not (@($portals | Where-Object { [string]$_["key"] -eq $defArr }).Count -gt 0))
        $checkPinList = {
            param($list, $kind)
            foreach ($item in $list) {
                $nm = if ($item["name"]) { [string]$item["name"] } elseif ($item["label"]) { [string]$item["label"] } else { [string]$item["key"] }
                $u = [double]$item["u"]; $v = [double]$item["v"]
                if ($u -lt 0 -or $u -gt $W -or $v -lt 0 -or $v -gt $H) { [void]$oobPins.Add("${kind}:$nm"); continue }
                if ($nR -eq 0 -or $nC -eq 0) { continue }
                $gx = [Math]::Max(0, [Math]::Min($nC - 1, [int][Math]::Floor(($u / $W) * $nC)))
                $gy = [Math]::Max(0, [Math]::Min($nR - 1, [int][Math]::Floor(($v / $H) * $nR)))
                # Check 3x3 neighborhood for walkability/reachability (accounts for doors right on wall edges)
                $anyW = $false; $anyR = $false
                for ($dy = -1; $dy -le 1; $dy++) {
                    for ($dx = -1; $dx -le 1; $dx++) {
                        $nx = $gx + $dx; $ny = $gy + $dy
                        if ($nx -ge 0 -and $nx -lt $nC -and $ny -ge 0 -and $ny -lt $nR) {
                            if ($walk[$ny, $nx]) { $anyW = $true }
                            if ($reach[$ny, $nx]) { $anyR = $true }
                        }
                    }
                }
                if (-not $anyW) { [void]$blockedPins.Add("${kind}:$nm") }
                elseif ($reachCount -gt 0 -and -not $anyR) { [void]$unreachPins.Add("${kind}:$nm") }

                if ($null -ne $item["oz"] -and $zRows.Count -eq $nR) {
                    $oz = [double]$item["oz"]
                    $zc = ([string]$zRows[$gy])[$gx]
                    $zi = $zAlpha.IndexOf($zc)
                    if ($zi -ge 0) {
                        $gz = $zBase + $zi * $zStep
                        if ([Math]::Abs($oz - $gz) -gt 8.0) {
                            [void]$zMismatchPins.Add(("{0}:{1}(oz={2:F1},gz={3:F1})" -f $kind, $nm, $oz, $gz))
                        }
                    }
                }
            }
        }
        & $checkPinList $portals "portal"
        & $checkPinList $quests  "quest"
        & $checkPinList $pois    "poi"

        # Check missing JSON_Table quests whose location directly equals this hub key or label
        $mappedQSet = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
        foreach ($q in $quests) { [void]$mappedQSet.Add((Normalize-DdoName ([string]$q["name"]))) }
        $missingTableQuests = @()
        foreach ($candLoc in @($hk, [string]$hub["label"]) | Select-Object -Unique) {
            $ln = Normalize-DdoName $candLoc
            if ($questsByLocNorm.ContainsKey($ln)) {
                foreach ($tq in $questsByLocNorm[$ln]) {
                    if (-not $mappedQSet.Contains((Normalize-DdoName $tq))) {
                        $missingTableQuests += $tq
                    }
                }
            }
        }

        $imgKb = if (Test-Path $imgAbs) { [Math]::Round((Get-Item $imgAbs).Length / 1KB, 1) } else { -1 }
        $isHires = [bool]$meta["hires_3d"]
        $flags = @()
        if ($badDefaultArrival) { $flags += "BAD_DEF_ARR" }
        if ($oobPins.Count -gt 0) { $flags += "OOB($($oobPins.Count))" }
        if ($blockedPins.Count -gt 0) { $flags += "BLOCKED($($blockedPins.Count))" }
        if ($unreachPins.Count -gt 0) { $flags += "UNREACH($($unreachPins.Count))" }
        if ($zMismatchPins.Count -gt 0) { $flags += "Z_DIFF($($zMismatchPins.Count))" }
        if ($missingTableQuests.Count -gt 0) { $flags += "MISS_Q($($missingTableQuests.Count))" }
        if (-not $isHires) { $flags += "TIER2_UPGRADE_CANDIDATE" }
        if ($flags.Count -gt 0) { $totalFlags++ }

        $entry = [ordered]@{
            hub = $hk
            tier = if ($isHires) { "Tier1_3D" } else { "Tier2_0x41" }
            grid = "${nC}x${nR}"
            walkCells = $walkCount
            reachPct = if ($walkCount -gt 0) { [Math]::Round(100.0 * $reachCount / $walkCount, 1) } else { 0 }
            portals = $portals.Count
            quests = $quests.Count
            pois = $pois.Count
            imgKb = $imgKb
            oobPins = @($oobPins)
            blockedPins = @($blockedPins)
            unreachPins = @($unreachPins)
            zMismatchPins = @($zMismatchPins)
            missingTableQuests = $missingTableQuests
            flags = $flags
        }
        [void]$report.Add($entry)
        $flagTxt = if ($flags.Count -gt 0) { $flags -join ", " } else { "CLEAN" }
        Write-Host ("  {0,-28} [{1,-10}] reach={2,5:N1}% P={3,2} Q={4,2} POI={5,2} | {6}" -f $hk, $entry.tier, $entry.reachPct, $portals.Count, $quests.Count, $pois.Count, $flagTxt)
    }

    $outPath = Join-Path $repoRoot "wiki_exports\hub_anomaly_report.json"
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $outPath) | Out-Null
    [IO.File]::WriteAllText($outPath, ($report | ConvertTo-Json -Depth 10), $utf8NoBom)
    Write-Host ("`nSaved Hub Anomaly Pre-Pass Report -> {0} ({1} hubs audited)" -f $outPath, $report.Count)
    return
}

# ============================================================================
# Open Local DDO Archives for Audit / StressTest / Hubs / Quests
# ============================================================================
$DdoDir = Resolve-DdoInstallDir $DdoDir
Write-Host ("Opening DDO archives from: {0}" -f $DdoDir)
$core = [DdoMapCoreEngine]::Open($DdoDir)

try {

# ============================================================================
# MODE: Audit (Full Coverage Across All 65+ Atlas Hubs/Wildernesses & 599 Quests)
# ============================================================================
if ($Mode -eq "Audit") {
    Write-Host "=== MODE: Audit (Scanning All 4 Regions, Areas, Landblocks, Maps & Quests) ==="
    $areasByDid70 = $core.BuildFullAreaLandblockIndex()
    $maps78 = $core.ReadAllGameMapConfigs78()
    Write-Host ("  Indexed {0} Areas and {1} 0x78 GameMap configs across Regions 1-4." -f $areasByDid70.Count, $maps78.Count)

    # Index Areas by normalized name (preferring areas with actual landblocks!)
    $areasByNorm = @{}
    foreach ($a in $areasByDid70.Values) {
        $n = Normalize-DdoName $a.Name
        if (-not $n) { continue }
        if (-not $areasByNorm.ContainsKey($n)) { $areasByNorm[$n] = New-Object System.Collections.ArrayList }
        [void]$areasByNorm[$n].Add($a)
    }

    # Read 0x79 Quest objects directly for live Quest_DestinationAreaDID lookup (catches any missing from dat_Area_And_Quest_Meta.js!)
    $datQuestsByNorm = @{}
    foreach ($kv in $core.GameLogic.ByDid.GetEnumerator()) {
        if (($kv.Key -shr 24) -ne 0x79 -or $kv.Value.Size -lt 24) { continue }
        $b = $core.GameLogic.ReadDid($core.GlFs, $kv.Key)
        if (-not $b -or $b.Length -lt 10) { continue }
        $p = 4
        if (-not $core.Eng.SkipPropertyBagBody($b, [ref]$p, 0)) { continue }
        $bag = $core.Eng.DecodePropertyBag($b, 4, $core.LocFs)
        $qn = ""; $dest = ""; $isDng = $false
        foreach ($pk in $bag) {
            if ($pk.Key -eq "Quest_Name") { $qn = [DdoMapCoreEngine]::CleanPinLabel($pk.Value) }
            elseif ($pk.Key -eq "Quest_DestinationAreaDID") { $dest = $pk.Value }
            elseif ($pk.Key -eq "Quest_IsDungeonQuest" -and $pk.Value -eq "true") { $isDng = $true }
        }
        if (-not $qn) { continue }
        $nn = Normalize-DdoName $qn
        if (-not $nn) { continue }
        $d70 = [uint32]0
        if ($dest -match '0x([0-9A-Fa-f]{8})') { $d70 = [Convert]::ToUInt32($Matches[1], 16) }
        if ($d70 -ne 0) {
            if (-not $datQuestsByNorm.ContainsKey($nn) -or $isDng) {
                $datQuestsByNorm[$nn] = @{ qDid = $kv.Key; dest70 = $d70; isDng = $isDng }
            }
        }
    }

    # Also read existing dat_Area_And_Quest_Meta.js as secondary lookup
    $metaJs = Read-JsJsonObject -Path (Join-Path $repoRoot "JavaScript\dat_Area_And_Quest_Meta.js") -Marker "const DDO_DAT_QUEST_META ="
    $jtRows = Read-JsonTableRows
    $questMan = Read-JsJsonObject -Path (Join-Path $repoRoot "JavaScript\quest_Map_Manifest.js") -Marker "const DDO_QUEST_MAP_MANIFEST ="
    $hubMan   = Read-JsJsonObject -Path (Join-Path $repoRoot "JavaScript\hub_Map_Manifest.js") -Marker "const DDO_HUB_MAP_MANIFEST ="

    # Deduplicate playable quests from JSON_Table.js (599 unique names)
    $uniqueQuests = [ordered]@{}
    $wildernessRows = [ordered]@{}
    foreach ($r in $jtRows) {
        $qn = [string]$r["adventure_Name"]
        $at = [string]$r["adventure_Type"]
        if (-not $qn -or $at -eq "Non-Adventure") { continue }
        if ($at -eq "Adventure Area") {
            if (-not $wildernessRows.Contains($qn)) { $wildernessRows[$qn] = $r }
            continue
        }
        if (-not $uniqueQuests.Contains($qn)) {
            $uniqueQuests[$qn] = $r
        } elseif ([string]$r["adventure_Tier"] -eq "Heroic") {
            $uniqueQuests[$qn] = $r
        }
    }

    # Explicit verified Area DID overrides for Seasonal / Challenge / Special entries!
    $manualAreaDidOverrides = @{
        "dryad grove: the great tree" = [uint32]0x7001A4ED
        "dryad grove: defenseless" = [uint32]0x7001A4ED
        "the dryad's grove" = [uint32]0x7001A4ED
        "defenseless" = [uint32]0x7001A4ED
        "under new ravagement" = [uint32]0x7002871D
        "haverdashed" = [uint32]0x70028712
        "the snitch and the lich" = [uint32]0x70028717
        "getting ahead in lordsmarch palace" = [uint32]0x7002871C
        "resurrection chamber" = [uint32]0x7002F7C6
        "grave work" = [uint32]0x7003003E
        "the snowpeaks" = [uint32]0x70028D1E
        "the court of strahd" = [uint32]0x7002E82E
        "the night revels: graveyard shift" = [uint32]0x700036A7
        "smashing pumpkins" = [uint32]0x7003003F
        "eternity unleashed" = [uint32]0x7003003D
        "shop 'til you drop" = [uint32]0x70028719
        "the kobolds' newest ringleader" = [uint32]0x7002871A
    }

    # Manual fallback Area Name hints for Challenges / Night Revels / edge naming mismatches
    $manualAreaNameHints = @{
        "the lord of blades" = "Lord of Blades"
        "the master artificer" = "The Master Artificer"
        "lava caves: time is money" = "Lava Caves"
        "lava caves: colossal crystals" = "Lava Caves"
        "lava caves: circles of power" = "Lava Caves"
        "kobold island: short cuts" = "Kobold Island"
        "kobold island: disrupting the cannon" = "Kobold Island"
        "kobold island: the kobold chaos" = "Kobold Island"
        "extraplanar palace: buying time" = "Extraplanar Palace"
        "extraplanar palace: labor shortage" = "Extraplanar Palace"
        "extraplanar palace: dragon's hoard" = "Extraplanar Palace"
        "rushmore's mansion: moving targets" = "Rushmore's Mansion"
        "rushmore's mansion: picture portals" = "Rushmore's Mansion"
        "rushmore's mansion: behind the door" = "Rushmore's Mansion"
        "the ring of fire" = "Ring of Fire"
        "fighting with fire" = "Ring of Fire"
        "the sunset ritual" = "Sunset Ritual"
        "daybreak" = "Daybreak"
        "great expectations" = "Great Expectations"
    }

    $analyzedAreas = New-Object 'System.Collections.Generic.HashSet[uint32]'
    $questAuditList = New-Object System.Collections.ArrayList
    $sharedAreaGroups = @{}
    $policyCounts = @{}
    $regionCounts = @{}
    $resolvedCount = 0; $missingCount = 0

    foreach ($qn in $uniqueQuests.Keys) {
        $row = $uniqueQuests[$qn]
        $nn  = Normalize-DdoName $qn
        $loQ = $qn.ToLowerInvariant()
        $d70 = [uint32]0
        $qDid = [uint32]0

        # 0) Verified seasonal/challenge explicit Area DID override
        if ($manualAreaDidOverrides.ContainsKey($loQ)) {
            $d70 = $manualAreaDidOverrides[$loQ]
        }
        # 1) Direct live 0x79 Quest_DestinationAreaDID
        if ($d70 -eq 0 -and $datQuestsByNorm.ContainsKey($nn)) {
            $cand70 = [uint32]$datQuestsByNorm[$nn].dest70
            if ($areasByDid70.ContainsKey($cand70) -and $areasByDid70[$cand70].Landblocks.Count -gt 0) {
                $d70 = $cand70
                $qDid = [uint32]$datQuestsByNorm[$nn].qDid
            }
        }
        # 2) Existing dat_Area_And_Quest_Meta.js
        if ($d70 -eq 0 -and $metaJs.ContainsKey($qn) -and $metaJs[$qn]["dest"]) {
            $ds = [string]$metaJs[$qn]["dest"]
            if ($ds -match '0x([0-9A-Fa-f]{8})') { $d70 = [Convert]::ToUInt32($Matches[1], 16) }
        }
        # 3) Exact or normalized Area_Name match (including challenge/event hints)
        if ($d70 -eq 0) {
            $tryNames = @($nn)
            $loQ = $qn.ToLowerInvariant()
            if ($manualAreaNameHints.ContainsKey($loQ)) { $tryNames += (Normalize-DdoName $manualAreaNameHints[$loQ]) }
            if ($qn -match ':') { $tryNames += (Normalize-DdoName ($qn -split ':')[0]); $tryNames += (Normalize-DdoName ($qn -split ':')[1]) }
            foreach ($tn in $tryNames) {
                if ($areasByNorm.ContainsKey($tn)) {
                    $best = $areasByNorm[$tn] | Sort-Object { $_.Landblocks.Count } -Descending | Select-Object -First 1
                    if ($best) { $d70 = $best.AreaDid70; break }
                }
            }
            # Substring match fallback for seasonal/challenge areas
            if ($d70 -eq 0 -and $nn.Length -ge 6) {
                foreach ($ak in $areasByNorm.Keys) {
                    if ($ak.Contains($nn) -or $nn.Contains($ak)) {
                        $cand = $areasByNorm[$ak] | Where-Object { $_.Landblocks.Count -gt 0 -and -not $_.IsPublic } | Select-Object -First 1
                        if ($cand) { $d70 = $cand.AreaDid70; break }
                    }
                }
            }
        }

        $area = if ($d70 -ne 0 -and $areasByDid70.ContainsKey($d70)) { $areasByDid70[$d70] } else { $null }
        if ($area -and $analyzedAreas.Add($d70)) {
            $core.AnalyzeAreaGeometry($area)
        }

        $status = "NO_DEST"; $policy = "NO_GEOM"; $reg = 0; $blkHex = ""; $blkList = @(); $m78Hex = ""; $m41Hex = ""
        $envCells = 0; $tBlks = 0; $zSpan = 0; $spX = 0; $spY = 0; $comps = 0; $gapM = 0; $ovR = 0; $pins = 0; $aName = ""
        if ($area) {
            $aName = $area.Name
            $reg = $area.Region
            $envCells = $area.TotalEnvCells
            $tBlks = $area.TerrainBlockCount
            $zSpan = if ($area.ZMax -gt $area.ZMin) { [Math]::Round($area.ZMax - $area.ZMin, 1) } else { 0 }
            $spX = $area.SpanX; $spY = $area.SpanY
            $comps = $area.ComponentCount; $gapM = $area.MaxComponentGapM; $ovR = $area.VerticalOverlapRatio
            $pins = $area.PinCount
            $policy = $area.RecommendedPolicy
            $blkList = @($area.Landblocks | ForEach-Object { "0x802{0:X5}" -f $_ })
            $blkHex = if ($area.BestInteriorBlockDid -ne 0) { "0x{0:X8}" -f $area.BestInteriorBlockDid } elseif ($blkList.Count -gt 0) { $blkList[0] } else { "" }
            $m78 = if ($area.IntMap78 -ne 0) { $area.IntMap78 } else { $area.ExtMap78 }
            if ($m78 -ne 0) {
                $m78Hex = "0x{0:X8}" -f $m78
                if ($maps78.ContainsKey($m78) -and $maps78[$m78].Map41Did -ne 0) { $m41Hex = "0x{0:X8}" -f $maps78[$m78].Map41Did }
            }
            if ($area.Landblocks.Count -gt 0) {
                $status = "OK"; $resolvedCount++
                $akHex = "0x{0:X8}" -f $d70
                if (-not $sharedAreaGroups.ContainsKey($akHex)) { $sharedAreaGroups[$akHex] = New-Object System.Collections.ArrayList }
                [void]$sharedAreaGroups[$akHex].Add($qn)
            } else { $status = "NO_GEOM"; $missingCount++ }
        } else { $missingCount++ }

        $policyCounts[$policy] = ($policyCounts[$policy] + 1)
        $rk = "R$reg"
        $regionCounts[$rk] = ($regionCounts[$rk] + 1)

        [void]$questAuditList.Add([ordered]@{
            quest = $qn
            slug = Make-CleanSlug $qn
            pack = [string]$row["adventure_Pack"]
            location = [string]$row["location"]
            level = [int]$row["level"]
            type = [string]$row["adventure_Type"]
            mappedNow = [bool]($questMan["quests"].ContainsKey($qn) -or $questMan["aliases"].ContainsKey($qn))
            status = $status
            policy = $policy
            region = $reg
            destArea = if ($d70 -ne 0) { "0x{0:X8}" -f $d70 } else { "" }
            areaName = $aName
            primaryBlock = $blkHex
            blockCount = $blkList.Count
            blocks = if ($blkList.Count -le 20) { $blkList } else { @($blkList | Select-Object -First 20) }
            minBx = if ($area) { $area.MinBx } else { 0 }; maxBx = if ($area) { $area.MaxBx } else { 0 }
            minBy = if ($area) { $area.MinBy } else { 0 }; maxBy = if ($area) { $area.MaxBy } else { 0 }
            terrainBlocks = $tBlks
            envCells = $envCells
            pins = $pins
            zSpan = $zSpan
            spanX = $spX; spanY = $spY
            components = $comps
            maxCompGapM = $gapM
            overlapRatio = $ovR
            map78 = $m78Hex
            map41 = $m41Hex
        })
    }

    # Audit ALL Public Spaces + Wilderness Areas (all 0x79 areas where IsPublic OR matches Wilderness/Atlas!)
    $hubAuditList = New-Object System.Collections.ArrayList
    $publicAndWildAreas = $areasByDid70.Values | Where-Object {
        $_.Landblocks.Count -gt 0 -and ($_.IsPublic -or $_.ExtMap78 -ne 0 -or $wildernessRows.Contains($_.Name))
    } | Sort-Object Name
    foreach ($a in $publicAndWildAreas) {
        if ($analyzedAreas.Add($a.AreaDid70)) { $core.AnalyzeAreaGeometry($a) }
        $m78 = if ($a.ExtMap78 -ne 0) { $a.ExtMap78 } else { $a.IntMap78 }
        $m41Hex = ""; $mScale = 1.5; $mBx = 0; $mBy = 0; $mPx = 0; $mPy = 0
        if ($m78 -ne 0 -and $maps78.ContainsKey($m78)) {
            $mc = $maps78[$m78]
            if ($mc.Map41Did -ne 0) { $m41Hex = "0x{0:X8}" -f $mc.Map41Did }
            $mScale = $mc.Scale; $mBx = $mc.BlockOffsetX; $mBy = $mc.BlockOffsetY; $mPx = $mc.PixelOffsetX; $mPy = $mc.PixelOffsetY
        }
        [void]$hubAuditList.Add([ordered]@{
            areaDid = "0x{0:X8}" -f $a.AreaDid70
            name = $a.Name
            slug = Make-CleanSlug $a.Name
            isPublic = $a.IsPublic
            canWarp = $a.CanWarp
            isWilderness = [bool]$wildernessRows.Contains($a.Name)
            region = $a.Region
            policy = $a.RecommendedPolicy
            blockCount = $a.Landblocks.Count
            terrainBlocks = $a.TerrainBlockCount
            envCells = $a.TotalEnvCells
            minBx = $a.MinBx; maxBx = $a.MaxBx; minBy = $a.MinBy; maxBy = $a.MaxBy
            primaryBlock = if ($a.BestInteriorBlockDid -ne 0) { "0x{0:X8}" -f $a.BestInteriorBlockDid } else { "" }
            blocks = if ($a.Landblocks.Count -le 24) { @($a.Landblocks | ForEach-Object { "0x802{0:X5}" -f $_ }) } else { @() }
            pins = $a.PinCount
            zSpan = if ($a.ZMax -gt $a.ZMin) { [Math]::Round($a.ZMax - $a.ZMin, 1) } else { 0 }
            map78 = if ($m78 -ne 0) { "0x{0:X8}" -f $m78 } else { "" }
            map41 = $m41Hex
            mapScale = $mScale; mapBx = $mBx; mapBy = $mBy; mapPx = $mPx; mapPy = $mPy
        })
    }

    $sharedOut = [ordered]@{}
    foreach ($k in $sharedAreaGroups.Keys) {
        if ($sharedAreaGroups[$k].Count -ge 2) { $sharedOut[$k] = @($sharedAreaGroups[$k]) }
    }

    $auditDoc = [ordered]@{
        generatedAt = (Get-Date).ToString("o")
        summary = [ordered]@{
            totalUniqueQuests = $questAuditList.Count
            resolvedQuests = $resolvedCount
            missingQuests = $missingCount
            sharedAreaGroups = $sharedOut.Count
            totalPublicAndWildernessAreas = $hubAuditList.Count
            byPolicy = $policyCounts
            byRegion = $regionCounts
        }
        sharedAreas = $sharedOut
        quests = @($questAuditList)
        hubsAndWildernesses = @($hubAuditList)
    }
    $outPath = Join-Path $repoRoot "wiki_exports\map_coverage_audit.json"
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $outPath) | Out-Null
    [IO.File]::WriteAllText($outPath, ($auditDoc | ConvertTo-Json -Depth 10), $utf8NoBom)

    Write-Host "`n=== FULL COVERAGE AUDIT SUMMARY ==="
    Write-Host ("  Unique Playable Quests : {0} (Resolved={1}, Missing={2})" -f $questAuditList.Count, $resolvedCount, $missingCount)
    Write-Host ("  Shared-Area Groups     : {0}" -f $sharedOut.Count)
    Write-Host ("  Public & Wild Areas    : {0}" -f $hubAuditList.Count)
    Write-Host ("  By Policy : " + (($policyCounts.GetEnumerator() | Sort-Object Value -Descending | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join ", "))
    Write-Host ("  By Region : " + (($regionCounts.GetEnumerator() | Sort-Object Name | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join ", "))
    if ($missingCount -gt 0) {
        Write-Host "`n  Unresolved Quests:"
        $questAuditList | Where-Object { $_.status -ne "OK" } | ForEach-Object {
            Write-Host ("    - {0} ({1}, {2}) -> {3}" -f $_.quest, $_.pack, $_.type, $_.status)
        }
    }
    Write-Host ("`nSaved full audit -> {0}" -f $outPath)
    return
}

# ============================================================================
# MODE: StressTest (28 Quests + 5 Hubs/Wildernesses + 4 Visual Contact Sheets)
# ============================================================================
if ($Mode -eq "StressTest") {
    $auditPath = Join-Path $repoRoot "wiki_exports\map_coverage_audit.json"
    if (-not (Test-Path $auditPath)) {
        throw "Run -Mode Audit first so wiki_exports/map_coverage_audit.json exists!"
    }
    $audit = [IO.File]::ReadAllText($auditPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
    $qByName = @{}
    foreach ($q in $audit.quests) { $qByName[$q.quest.ToLowerInvariant()] = $q }
    $hByName = @{}
    foreach ($h in $audit.hubsAndWildernesses) { $hByName[$h.name.ToLowerInvariant()] = $h }

    if (-not $PreviewDir) {
        $PreviewDir = Join-Path $repoRoot "wiki_exports\phase2_stress_test"
    }
    New-Item -ItemType Directory -Force -Path $PreviewDir | Out-Null
    $qPngDir = Join-Path $PreviewDir "quests"
    $hPngDir = Join-Path $PreviewDir "hubs"
    New-Item -ItemType Directory -Force -Path $qPngDir | Out-Null
    New-Item -ItemType Directory -Force -Path $hPngDir | Out-Null

    $edgeQuests = @(
        "The Pit",
        "The Coalescence Chamber",
        "Spies in the House",
        "The Shadow Crypt",
        "The Xorian Cipher",
        "The Crucible",
        "Rainbow in the Dark",
        "Devil Assault",
        "Plane of Night",
        "The Shroud",
        "Irestone Inlet",
        "Tempest's Spine",
        "What Goes Up",
        "An Invitation to Dinner"
    )
    $eraQuests = @(
        "The Tear of Dhakaan",
        "Running with the Devils",
        "Partycrashers",
        "Impossible Demands",
        "The Haunted Halls of Eveningstar",
        "Slave Pits of the Undercity",
        "Best Laid Plans",
        "A Frosty Reception",
        "The Haunting of Saltmarsh",
        "Bullywugs and Booby Traps",
        "Grand Theft Aureon",
        "Times Long Past",
        "Snowfall and Sunlight",
        "Stealing from Sorcere"
    )
    $stressHubs = @(
        @{ label="Morgrave University (Upper Commons)"; areaQuery="Morgrave University - Upper Commons"; slug="st_morgrave_upper"; isSky=$true; maxPx=2000; canopy=3.6 },
        @{ label="Ruins of Myth Drannor"; areaQuery="Ruins of Myth Drannor"; slug="st_myth_drannor_ruins"; isSky=$false; maxPx=2600; canopy=3.2 },
        @{ label="Lamordia (Wilderness)"; areaQuery="Lamordia"; slug="st_lamordia"; isSky=$false; maxPx=2600; canopy=3.4 },
        @{ label="Gravenhollow (Cavern Hub)"; areaQuery="Gravenhollow"; slug="st_gravenhollow"; isSky=$false; maxPx=2000; canopy=3.4 },
        @{ label="The Darklake (Wilderness)"; areaQuery="The Darklake"; slug="st_darklake"; isSky=$false; maxPx=2200; canopy=3.4 },
        @{ label="Barovia (Tier-2 Upgrade Prototype)"; areaQuery="The Land of Barovia"; slug="st_barovia"; isSky=$false; maxPx=2800; canopy=3.2 }
    )

    $onlyList = if ($Only) { @($Only -split ',' | ForEach-Object { $_.Trim().ToLowerInvariant() } | Where-Object { $_ }) } else { @() }
    $qaSummary = New-Object System.Collections.ArrayList

    $renderOneQuest = {
        param([string]$qName, [string]$groupTag)
        $slug = Make-CleanSlug $qName
        if ($onlyList.Count -gt 0 -and ($onlyList -notcontains $slug) -and ($onlyList -notcontains $qName.ToLowerInvariant())) { return $null }
        $qa = $qByName[$qName.ToLowerInvariant()]
        if (-not $qa -or $qa.status -ne "OK") {
            Write-Warning ("  SKIP unresolved stress quest: {0}" -f $qName)
            return $null
        }
        $outPng = Join-Path $qPngDir ($slug + ".png")
        $outWebp = Join-Path $qPngDir ($slug + ".webp")
        $areaDid = [Convert]::ToUInt32($qa.destArea.Substring(2), 16)
        $reg = [int]$qa.region
        $floorsOut = @()

        if ($qa.policy -in @("OUTDOOR_TERRAIN", "SKY_STRUCTURES") -or ($qa.envCells -le 2)) {
            $isSkyQ = ($qa.policy -eq "SKY_STRUCTURES" -or $qa.terrainBlocks -eq 0)
            $ospec = New-Object OutdoorRenderSpec -Property @{
                Key = $qName; Label = $qName; Slug = $slug; ZoneType = "Quest"; ParentHub = $qa.location;
                Region = $reg; AreaDid70 = $areaDid;
                Bx0 = [int]$qa.minBx; Bx1 = [int]$qa.maxBx; By0 = [int]$qa.minBy; By1 = [int]$qa.maxBy;
                IsSkyHub = $isSkyQ; MinEntityZ = -600.0; MaxEntityZ = 1600.0;
                MaxSidePx = 2000; CanopyCutAboveGround = 3.4; AutoCropToPlayable = $true;
                OutPngPath = $outPng
            }
            $ores = $core.RenderOutdoorZone($ospec)
            $wq = if ($ores.OrigW -ge 2400 -or $ores.OrigH -ge 2400) { 80 } else { 84 }
            Convert-PngToWebP -PngPath $outPng -WebpPath $outWebp -Quality $wq -KeepPng
            $wKb = [Math]::Round((Get-Item $outWebp).Length / 1KB, 1)
            $lbl = ("{0} | OUTDOOR R{1} {2}x{3} ({4} KB)" -f $qName, $reg, $ores.OrigW, $ores.OrigH, $wKb)
            Write-Host ("  [OUTDOOR]   {0,-36} | R{1} {2}x{3} | walk={4} | {5} KB | warn={6}" -f $qName, $reg, $ores.OrigW, $ores.OrigH, $ores.WalkableCells, $wKb, ($ores.QaWarnings -join ';'))
            [void]$qaSummary.Add([ordered]@{ group=$groupTag; name=$qName; slug=$slug; region=$reg; policy="OUTDOOR"; px="$($ores.OrigW)x$($ores.OrigH)"; webpKb=$wKb; warnings=@($ores.QaWarnings) })
            return @{ png=$outPng; label=$lbl; floors=@() }
        } else {
            # Collect block DIDs (prefer all interior blocks containing EnvCells)
            $blkDids = New-Object System.Collections.Generic.List[uint32]
            if ($qa.primaryBlock) { $blkDids.Add([Convert]::ToUInt32($qa.primaryBlock.Substring(2), 16)) }
            if ($qa.blocks -and $qa.blocks.Count -gt 0) {
                foreach ($bh in $qa.blocks) {
                    $u = [Convert]::ToUInt32($bh.Substring(2), 16)
                    if (-not $blkDids.Contains($u)) { $blkDids.Add($u) }
                }
            }
            $ispec = New-Object InteriorRenderSpec -Property @{
                Key = $qName; Label = $qName; Slug = $slug; ParentHub = $qa.location; AreaName = $qa.areaName;
                Level = [int]$qa.level; Region = $reg; AreaDid70 = $areaDid;
                BlockDids = $blkDids.ToArray(); IsHubMode = $false;
                IsWaveArena = ($qName -in @("Devil Assault", "Kobold Assault"));
                MaxSidePx = 2000; OutPngDir = $qPngDir; OutBasePngPath = $outPng
            }
            $ires = $core.RenderInteriorZone($ispec)
            if (-not (Test-Path $outPng)) {
                Write-Warning ("  FAILED (0 EnvCells): {0}" -f $qName)
                return $null
            }
            Convert-PngToWebP -PngPath $outPng -WebpPath $outWebp -KeepPng
            $wKb = [Math]::Round((Get-Item $outWebp).Length / 1KB, 1)
            foreach ($fl in $ires.Floors) {
                if ($fl.ImagePngPath -and (Test-Path $fl.ImagePngPath)) {
                    $fWebp = [IO.Path]::ChangeExtension($fl.ImagePngPath, ".webp")
                    Convert-PngToWebP -PngPath $fl.ImagePngPath -WebpPath $fWebp -KeepPng
                    $floorsOut += @{ png=$fl.ImagePngPath; label=("$qName — $($fl.Label)") }
                }
            }
            $tag = if ($ires.IsMultiPocket) { "POCKET($($ires.Floors.Count))" } elseif ($ires.IsMultiFloor) { "FLOOR($($ires.Floors.Count))" } else { "INT" }
            $lbl = ("{0} | {1} R{2} {3}x{4} ({5} KB, c={6}%, L={7})" -f $qName, $tag, $reg, $ires.PixelW, $ires.PixelH, $wKb, $ires.CoveragePct, $ires.MeanLuma)
            Write-Host ("  [{0,-10}] {1,-36} | R{2} {3}x{4} | cells={5,3} cov={6,4}% lum={7,4} | {8,5} KB | warn={9}" -f $tag, $qName, $reg, $ires.PixelW, $ires.PixelH, $ires.Cells.Count, $ires.CoveragePct, $ires.MeanLuma, $wKb, ($ires.QaWarnings -join ';'))
            [void]$qaSummary.Add([ordered]@{ group=$groupTag; name=$qName; slug=$slug; region=$reg; policy=$tag; px="$($ires.PixelW)x$($ires.PixelH)"; cells=$ires.Cells.Count; floors=$floorsOut.Count; cov=$ires.CoveragePct; luma=$ires.MeanLuma; webpKb=$wKb; warnings=@($ires.QaWarnings) })
            return @{ png=$outPng; label=$lbl; floors=$floorsOut }
        }
    }

    Write-Host "`n=== STRESS TEST GROUP A: 14 Hard Edge-Case Quests ==="
    $edgeImgs = @(); $edgeLbls = @(); $floorImgs = @(); $floorLbls = @()
    foreach ($qn in $edgeQuests) {
        $r = & $renderOneQuest $qn "EdgeCase"
        if ($r) {
            $edgeImgs += $r.png; $edgeLbls += $r.label
            foreach ($fl in $r.floors) { $floorImgs += $fl.png; $floorLbls += $fl.label }
        }
    }

    Write-Host "`n=== STRESS TEST GROUP B: 14 Chronological Era Calibration Quests (2006-2026) ==="
    $eraImgs = @(); $eraLbls = @()
    foreach ($qn in $eraQuests) {
        $r = & $renderOneQuest $qn "EraSample"
        if ($r) {
            $eraImgs += $r.png; $eraLbls += $r.label
            foreach ($fl in $r.floors) { $floorImgs += $fl.png; $floorLbls += $fl.label }
        }
    }

    Write-Host "`n=== STRESS TEST GROUP C: 5 Modern Hubs & Wildernesses ==="
    $hubImgs = @(); $hubLbls = @()
    foreach ($hc in $stressHubs) {
        if ($onlyList.Count -gt 0 -and ($onlyList -notcontains $hc.slug) -and ($onlyList -notcontains $hc.areaQuery.ToLowerInvariant())) { continue }
        $ha = $hByName[$hc.areaQuery.ToLowerInvariant()]
        if (-not $ha) {
            # Fallback fuzzy match inside audited hubs/wildernesses
            $ha = $audit.hubsAndWildernesses | Where-Object { $_.name -like "*$($hc.areaQuery)*" } | Sort-Object blockCount -Descending | Select-Object -First 1
        }
        if (-not $ha) { Write-Warning ("  SKIP hub not found in audit: {0}" -f $hc.areaQuery); continue }
        $outPng = Join-Path $hPngDir ($hc.slug + ".png")
        $outWebp = Join-Path $hPngDir ($hc.slug + ".webp")
        $areaDid = [Convert]::ToUInt32($ha.areaDid.Substring(2), 16)
        $reg = [int]$ha.region

        if ($ha.envCells -gt 20 -and ($ha.blockCount -le 2 -or $ha.terrainBlocks -eq 0)) {
            # Subterranean cavern hub!
            $blkDids = New-Object System.Collections.Generic.List[uint32]
            if ($ha.blocks -and $ha.blocks.Count -gt 0) {
                foreach ($bh in $ha.blocks) { $blkDids.Add([Convert]::ToUInt32($bh.Substring(2), 16)) }
            } elseif ($ha.primaryBlock) {
                $blkDids.Add([Convert]::ToUInt32($ha.primaryBlock.Substring(2), 16))
            }
            $ispec = New-Object InteriorRenderSpec -Property @{
                Key = $hc.label; Label = $hc.label; Slug = $hc.slug; AreaName = $ha.name;
                Region = $reg; AreaDid70 = $areaDid; BlockDids = $blkDids.ToArray();
                IsHubMode = $true; MaxSidePx = $hc.maxPx; OutPngDir = $hPngDir; OutBasePngPath = $outPng
            }
            $ires = $core.RenderInteriorZone($ispec)
            Convert-PngToWebP -PngPath $outPng -WebpPath $outWebp -KeepPng
            $wKb = [Math]::Round((Get-Item $outWebp).Length / 1KB, 1)
            $lbl = ("{0} | CAVERN R{1} {2}x{3} ({4} KB, pins={5})" -f $hc.label, $reg, $ires.PixelW, $ires.PixelH, $wKb, $ires.HubPins.Count)
            Write-Host ("  [CAVERN HUB] {0,-36} | R{1} {2}x{3} | cells={4} pins={5} | {6} KB" -f $hc.label, $reg, $ires.PixelW, $ires.PixelH, $ires.Cells.Count, $ires.HubPins.Count, $wKb)
            $hubImgs += $outPng; $hubLbls += $lbl
            [void]$qaSummary.Add([ordered]@{ group="Hub"; name=$hc.label; slug=$hc.slug; region=$reg; policy="CAVERN_HUB"; px="$($ires.PixelW)x$($ires.PixelH)"; pins=$ires.HubPins.Count; webpKb=$wKb; warnings=@($ires.QaWarnings) })
        } else {
            $ospec = New-Object OutdoorRenderSpec -Property @{
                Key = $hc.label; Label = $hc.label; Slug = $hc.slug; ZoneType = if ($ha.isWilderness) { "Wilderness" } else { "Hub" };
                Region = $reg; AreaDid70 = $areaDid;
                Bx0 = [int]$ha.minBx; Bx1 = [int]$ha.maxBx; By0 = [int]$ha.minBy; By1 = [int]$ha.maxBy;
                IsSkyHub = [bool]$hc.isSky; MaxSidePx = [int]$hc.maxPx; CanopyCutAboveGround = [double]$hc.canopy;
                AutoCropToPlayable = $true; OutPngPath = $outPng
            }
            $ores = $core.RenderOutdoorZone($ospec)
            $wq = if ($ores.OrigW -ge 2400 -or $ores.OrigH -ge 2400) { 80 } else { 84 }
            Convert-PngToWebP -PngPath $outPng -WebpPath $outWebp -Quality $wq -KeepPng
            $wKb = [Math]::Round((Get-Item $outWebp).Length / 1KB, 1)
            $lbl = ("{0} | OUTDOOR R{1} {2}x{3} ({4} KB, pins={5})" -f $hc.label, $reg, $ores.OrigW, $ores.OrigH, $wKb, $ores.TotalPins)
            Write-Host ("  [OUTDR HUB]  {0,-36} | R{1} {2}x{3} | walk={4} pins={5} | {6} KB | warn={7}" -f $hc.label, $reg, $ores.OrigW, $ores.OrigH, $ores.WalkableCells, $ores.TotalPins, $wKb, ($ores.QaWarnings -join ';'))
            $hubImgs += $outPng; $hubLbls += $lbl
            [void]$qaSummary.Add([ordered]@{ group="Hub"; name=$hc.label; slug=$hc.slug; region=$reg; policy="OUTDOOR_HUB"; px="$($ores.OrigW)x$($ores.OrigH)"; pins=$ores.TotalPins; walk=$ores.WalkableCells; webpKb=$wKb; warnings=@($ores.QaWarnings) })
        }
        $core.ClearAssetCaches()
    }

    if ($ContactSheet) {
        if ($edgeImgs.Count -gt 0)  { [DdoMapCoreEngine]::BuildContactSheet($edgeImgs, $edgeLbls, (Join-Path $PreviewDir "sheet_1_edge_case_quests.png"), 4, 480, 380) }
        if ($eraImgs.Count -gt 0)   { [DdoMapCoreEngine]::BuildContactSheet($eraImgs, $eraLbls, (Join-Path $PreviewDir "sheet_2_era_calibration_quests.png"), 4, 480, 380) }
        if ($floorImgs.Count -gt 0) {
            # Showcase the 6 iconic multi-floor dungeons on Sheet 3 at crisp readable size!
            $sfImgs = @(); $sfLbls = @()
            for ($fi = 0; $fi -lt $floorImgs.Count; $fi++) {
                if ($floorLbls[$fi] -match '^(The Pit|The Coalescence Chamber|Spies in the House|The Shadow Crypt|What Goes Up|An Invitation to Dinner)') {
                    $sfImgs += $floorImgs[$fi]; $sfLbls += $floorLbls[$fi]
                }
            }
            if ($sfImgs.Count -eq 0) { $sfImgs = $floorImgs | Select-Object -First 24; $sfLbls = $floorLbls | Select-Object -First 24 }
            [DdoMapCoreEngine]::BuildContactSheet($sfImgs, $sfLbls, (Join-Path $PreviewDir "sheet_3_multifloor_slices.png"), 4, 480, 380)
        }
        if ($hubImgs.Count -gt 0)   { [DdoMapCoreEngine]::BuildContactSheet($hubImgs, $hubLbls, (Join-Path $PreviewDir "sheet_4_hubs_wildernesses.png"), 3, 620, 500) }
        Write-Host "`nGenerated Contact Sheets in: $PreviewDir"
    }

    $qaPath = Join-Path $PreviewDir "stress_test_qa.json"
    [IO.File]::WriteAllText($qaPath, ($qaSummary | ConvertTo-Json -Depth 8), $utf8NoBom)
    Write-Host "Saved Stress-Test QA -> $qaPath"
    return
}

# ============================================================================
# Shared Helpers for Production -Mode Hubs & -Mode Quests
# ============================================================================
$script:PublicLeakRegex = '(?i)\.dat\b|EnvCell|Havok|DBPC|Quest_LengthMins|Randomize\s*=\s*0|rot overrides|Auto-Linkless|Scripts/|Scripts\\|\.ps1\b|0x(?:70|78|79|80|41|47|25|23|28|34|0E)[0-9a-f]{4,6}|client_(?:gamelogic|general|cell|surface|highres|mesh)'

function Sanitize-PublicLabel {
    param([string]$Text, [string]$Fallback = "")
    if (-not $Text) { return $Fallback }
    $s = [regex]::Replace($Text, '\[(?:e|en|n|m|f|p|pl|mn|fn|nf|nm|vnf|vmn|mp|fp|np|nfs|mns|fns|vm|vf|vn|ns|ms|fs)\]', '', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
    $s = $s -replace '<[^>]+>', ''
    $s = [regex]::Replace($s, '\s+', ' ').Trim()
    if ($s -match $script:PublicLeakRegex) { return $Fallback }
    return $s
}

function Build-PaginatedContactSheets {
    param(
        [string[]]$ImagePaths,
        [string[]]$Labels,
        [string]$OutDir,
        [string]$Prefix,
        [int]$PerSheet = 20,
        [int]$Cols = 4,
        [int]$ThumbW = 460,
        [int]$ThumbH = 360
    )
    if (-not $ImagePaths -or $ImagePaths.Count -eq 0) { return @() }
    New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
    $made = @()
    $page = 1
    for ($i = 0; $i -lt $ImagePaths.Count; $i += $PerSheet) {
        $end = [Math]::Min($ImagePaths.Count - 1, $i + $PerSheet - 1)
        $subI = @($ImagePaths[$i..$end])
        $subL = @($Labels[$i..$end])
        $outP = Join-Path $OutDir ("{0}_p{1}.png" -f $Prefix, $page)
        [DdoMapCoreEngine]::BuildContactSheet($subI, $subL, $outP, $Cols, $ThumbW, $ThumbH)
        $made += $outP
        $page++
    }
    return $made
}

function Classify-HubPoiCategory {
    param([string]$Label)
    $lo = $Label.ToLowerInvariant()
    if ($lo -match '\b(taverns?|inns?|pub|flagon|bar|saloon|cantina|canteen|feasting hall|alehouse|refectory)\b|blood on the vine|blue water|snapping line|leaky dinghy|wayward lobster|wavecrest|salty wench|rusty nail|bogwater|hammersmith|phoenix|golden wing|drowning sorrows|open palm|anvilfire|blessed rest|ever full|one-eared|rook''s gambit|adept''s rest') { return "Tavern" }
    if ($lo -match '\btrainers?\b|fatespinner') { return "Trainers" }
    if ($lo -match '\bbanks?\b|\bbankers?\b|kundarak bank|vaults? of kundarak') { return "Bank" }
    if ($lo -match '\bauction\b|auctioneer') { return "Auction" }
    if ($lo -match '\bmailboxes?\b|\bmail\s*boxes?\b|\bmail\b') { return "Mailbox" }
    if ($lo -match '\bshrines?\b|spirit binder|resurrection|rest shrine') { return "Shrine" }
    if ($lo -match '\bcraft|altar|forge\b|cannith crafting|stone of change|eldritch device|barter box|essence') { return "Crafting" }
    if ($lo -match '\bcollectors?\b|collectable|relic') { return "Collector" }
    if ($lo -match '\bhirelings?\b|servant contracts?|adventurer contracts?') { return "Hirelings" }
    if ($lo -match '\bpawn\b|pawnbroker') { return "Pawn" }
    if ($lo -match '\bsaga\b') { return "Saga" }
    if ($lo -match '\bpatron\b|favor|hardcore|event|reward') { return "Patron" }
    if ($lo -match '\bvendors?\b|\bmerchants?\b|\bshops?\b|\btraders?\b|\bbrokers?\b|\bsmith\b|\barmorer\b|\bapothecary\b|\bgeneral\b|\bspell\b|\bscroll\b|\bpotion\b|\bwand\b|\bweapon\b|\barmor\b|\bbartender\b|\bbarkeep\b|\bproprietress\b|\bquartermaster\b|\bstables?\b') { return "Shops" }
    return ""
}

function Resolve-PortalTargetKey {
    param([string]$Label, [string]$CurrentHubKey)
    $lo = $Label.ToLowerInvariant()
    if ($lo -match 'guild airship|airship access|airship dock|airship tower|airship captain') { return "__Guild_Airship__" }
    if ($lo -match 'teleporter|farshifter|guide to ') { return "__Teleporter__" }
    $map = @(
        @('marketplace', 'Marketplace'),
        @('harbor', 'Harbor'),
        @('house jorasco', 'House Jorasco'),
        @('house phiarlan', 'House Phiarlan'),
        @('house deneith', 'House Deneith'),
        @('house kundarak', 'House Kundarak'),
        @('house cannith', 'House Cannith'),
        @('cannith manufactury', 'Cannith Manufactury'),
        @('tower of the twelve', 'Tower of the Twelve'),
        @('the twelve', 'The Twelve'),
        @('lordsmarch', 'Lordsmarch Plaza'),
        @('gatekeeper', "Gatekeeper's Grove"),
        @('korthos island', 'Korthos Island'),
        @('korthos village', 'Korthos'),
        @('cerulean hills', 'Cerulean Hills'),
        @('waterworks', 'Waterworks'),
        @('catacombs', 'The Catacombs'),
        @('steam tunnels', 'Steam Tunnels'),
        @('delera', "Delera's Graveyard"),
        @('subterrane', 'The Subterrane'),
        @('inspired quarter', 'Inspired Quarter'),
        @('forgotten dreams', 'Isle of Forgotten Dreams'),
        @('spinner', "Spinner's Prison"),
        @('searing heights', 'Searing Heights'),
        @('black anvil', 'Black Anvil Forest'),
        @('red fens', 'The Red Fens'),
        @('ataraxia', "Ataraxia's Haven"),
        @('barrel''s bottom|barrels bottom', "Barrel's Bottom"),
        @('three-barrel cove|three barrel cove', 'Three-Barrel Cove'),
        @('tangleroot', 'Tangleroot Gorge'),
        @('sorrowdusk', 'Sorrowdusk Isle'),
        @('threnal', 'Ruins of Threnal'),
        @('orchard of the macabre', 'Orchard of the Macabre'),
        @('necropolis', 'The Necropolis'),
        @('ruins of gianthold', 'Gianthold'),
        @('gianthold', 'Gianthold Camp'),
        @('zawabi', "Zawabi's Refuge"),
        @('menechtarun', 'Sands of Menechtarun'),
        @('meridia', 'Meridia'),
        @('vale of twilight', 'Vale of Twilight'),
        @('restless isles|foothold', 'Restless Isles'),
        @('reaver''s refuge|reavers refuge', "Reaver's Refuge"),
        @('siber atoll', 'Siber Atoll'),
        @('devil battlefield', 'Devil Battlefield'),
        @('amrath|shavarath', 'Shavarath (Amrath)'),
        @('sharn.*dock|cliffside dock', 'Sharn Cliffside Docks'),
        @('the cogs', 'The Cogs'),
        @('alcorin', "Alcorin's Forge"),
        @('morgrave.*lower|lower quad', 'Morgrave Lower Quad'),
        @('morgrave', 'Morgrave University'),
        @('sharn|clifftop', 'Sharn'),
        @('eveningstar cavern', 'Eveningstar Cavern'),
        @('eveningstar', 'Eveningstar'),
        @('king''s forest|kings forest', "King's Forest"),
        @('high road', 'The High Road'),
        @('wheloon prison', 'Wheloon Prison'),
        @('wheloon', 'Wheloon'),
        @('storm horns', 'Storm Horns'),
        @('thunder peaks', 'The Thunder Peaks'),
        @('thunderholme', 'Thunderholme'),
        @('underdark', 'The Underdark'),
        @('sschindylryn', 'Sschindylryn'),
        @('demonweb', 'The Demonweb'),
        @('tethyamar', 'Tethyamar'),
        @('hall of heroes.*forgotten|forgotten realms.*hall', 'Hall of Heroes (FR)'),
        @('hall of heroes', 'Hall of Heroes'),
        @('barovia|krezk|vallaki', 'Barovia'),
        @('ludendorf', 'Ludendorf City Hall'),
        @('lamordia', 'Lamordia'),
        @('ruins of myth drannor', 'Ruins of Myth Drannor'),
        @('myth drannor', 'Myth Drannor'),
        @('gravenhollow', 'Gravenhollow'),
        @('darklake', 'The Darklake'),
        @('borderlands', 'Keep on the Borderlands'),
        @('saltmarsh', 'Saltmarsh'),
        @('wynwood', 'Wynwood Hall'),
        @('court of the wild hunt', 'Court of the Wild Hunt'),
        @('feywild', 'The Feywild'),
        @('tanaroa', 'Village of Tanaroa'),
        @('isle of dread', 'Isle of Dread'),
        @('hut from beyond', 'Hut from Beyond'),
        @('portable hole', 'The Portable Hole'),
        @('elemental evil|temple grounds', 'Temple of Elemental Evil')
    )
    foreach ($pair in $map) {
        if ($lo -match $pair[0]) {
            if ($pair[1] -ne $CurrentHubKey) { return $pair[1] }
        }
    }
    return ""
}

function Compress-GridRowRLE {
    param([string]$Row)
    if ([string]::IsNullOrEmpty($Row)) { return $Row }
    $sb = New-Object System.Text.StringBuilder($Row.Length)
    $i = 0; $n = $Row.Length
    while ($i -lt $n) {
        $ch = $Row[$i]; $j = $i + 1
        while ($j -lt $n -and $Row[$j] -eq $ch) { $j++ }
        $cnt = $j - $i
        if ($cnt -ge 3) { [void]$sb.Append($cnt).Append($ch) }
        else { [void]$sb.Append($ch, $cnt) }
        $i = $j
    }
    return $sb.ToString()
}

function Compress-ZRowRLE {
    param([string]$Row)
    if ([string]::IsNullOrEmpty($Row)) { return $Row }
    $sb = New-Object System.Text.StringBuilder($Row.Length)
    $i = 0; $n = $Row.Length
    while ($i -lt $n) {
        $ch = $Row[$i]; $j = $i + 1
        while ($j -lt $n -and $Row[$j] -eq $ch) { $j++ }
        $cnt = $j - $i
        if ($cnt -ge 4 -and -not ($ch -ge '0' -and $ch -le '9')) { [void]$sb.Append('~').Append($cnt).Append($ch) }
        else { [void]$sb.Append($ch, $cnt) }
        $i = $j
    }
    return $sb.ToString()
}

function Rebuild-HubMapManifest {
    $hubManPath = Join-Path $repoRoot "JavaScript\hub_Map_Manifest.js"
    $oldMan = Read-JsJsonObject -Path $hubManPath -Marker "const DDO_HUB_MAP_MANIFEST ="
    $oldDoorMin = if ($oldMan.ContainsKey("door_Min") -and $oldMan["door_Min"]) { $oldMan["door_Min"] } else { @{} }
    $regionOrder = @(
        "Stormreach Wards",
        "Eberron Hubs & Wildernesses",
        "Sharn & Khorvaire",
        "Oerth & Feywild",
        "Domains of Dread",
        "Forgotten Realms",
        "Underdark & Planar"
    )
    $hubsDir = Join-Path $repoRoot "JavaScript\Map_Data\hubs"
    $hubEntries = [ordered]@{}
    $uvStubs    = [ordered]@{}
    $doorMin    = [ordered]@{}
    foreach ($dk in $oldDoorMin.Keys) { $doorMin[$dk] = $oldDoorMin[$dk] }

    # Preserve Tier-1 order first, then all others alphabetically by chunk
    $tier1Order = @("Marketplace","Harbor","House Jorasco","The Twelve","House Phiarlan","House Deneith","House Kundarak","House Cannith","Korthos","Lordsmarch Plaza","Gatekeeper's Grove","Sharn","Eveningstar")
    $loadedByKey = @{}
    foreach ($cf in (Get-ChildItem $hubsDir -Filter "*.js" | Sort-Object Name)) {
        $ct = [IO.File]::ReadAllText($cf.FullName, [Text.Encoding]::UTF8)
        $mK = [regex]::Match($ct, '__ddoRegisterHubMapChunk\("([^"]+)"')
        if (-not $mK.Success) { continue }
        $hk = $mK.Groups[1].Value -replace '\\u0027', "'"
        $obj = Read-HubChunkPayload -ChunkPath $cf.FullName
        $loadedByKey[$hk] = @{ chunkRel = ("JavaScript/Map_Data/hubs/" + $cf.Name); data = $obj }
    }
    $orderedKeys = New-Object System.Collections.ArrayList
    foreach ($tk in $tier1Order) { if ($loadedByKey.ContainsKey($tk)) { [void]$orderedKeys.Add($tk) } }
    foreach ($ok in ($loadedByKey.Keys | Sort-Object)) { if (-not $orderedKeys.Contains($ok)) { [void]$orderedKeys.Add($ok) } }

    foreach ($hk in $orderedKeys) {
        $rec = $loadedByKey[$hk]
        $h = $rec.data
        $qArr = if ($h.ContainsKey("quests") -and $h["quests"]) { @($h["quests"]) } else { @() }
        $pArr = if ($h.ContainsKey("portals") -and $h["portals"]) { @($h["portals"]) } else { @() }
        $defArr = if ($h.ContainsKey("default_Arrival") -and $h["default_Arrival"]) { [string]$h["default_Arrival"] } else { "__Teleport__" }
        $regGrp = if ($h.ContainsKey("region_Group") -and $h["region_Group"]) { [string]$h["region_Group"] } else { "Eberron Hubs & Wildernesses" }
        $zType  = if ($h.ContainsKey("zone_Type") -and $h["zone_Type"]) { [string]$h["zone_Type"] } else { "Hub" }
        $pHub   = if ($h.ContainsKey("parent_Hub") -and $h["parent_Hub"]) { [string]$h["parent_Hub"] } else { "" }
        $is3d   = if ($h.ContainsKey("hires_3d")) { [bool]$h["hires_3d"] } else { $true }
        $slugBase = [IO.Path]::GetFileNameWithoutExtension($rec.chunkRel)
        $defImg = "Images/Maps/${slugBase}_3d_ortho.webp"
        $hEnt = [ordered]@{ chunk = ([IO.Path]::GetFileName($rec.chunkRel)) }
        if ($h["label"] -and ([string]$h["label"]) -ne $hk) { $hEnt["label"] = [string]$h["label"] }
        if ($zType -ne "Hub") { $hEnt["zone_Type"] = $zType }
        if ($pHub) { $hEnt["parent_Hub"] = $pHub }
        if ($regGrp -and $regGrp -ne "Other") { $hEnt["region_Group"] = $regGrp }
        if ($defArr -ne "__Teleport__") { $hEnt["default_Arrival"] = $defArr }
        if ($qArr.Count -gt 0) { $hEnt["quest_Count"] = $qArr.Count }
        if (-not $is3d) { $hEnt["hires_3d"] = $false }
        $imgVal = if ($h["image"]) { [string]$h["image"] } else { "" }
        if ($imgVal -and $imgVal -ne $defImg) { $hEnt["image"] = $imgVal }
        $hubEntries[$hk] = $hEnt
        # Build arrival + quest UV stub (with m_Per_U and __Teleport__/__Teleport_Alt__ for lazy pre-chunk routing!)
        $arrPt = $null
        $tpPts = [ordered]@{}
        foreach ($p in $pArr) {
            $pk = [string]$p["key"]
            if ($pk -eq $defArr -and -not $arrPt) { $arrPt = $p }
            if ($pk -in @("__Teleport__", "__Teleport_Alt__") -and -not $tpPts.Contains($pk)) {
                $tpPts[$pk] = @([Math]::Round([double]$p["u"], 1), [Math]::Round([double]$p["v"], 1))
            }
        }
        if (-not $arrPt -and $pArr.Count -gt 0) { $arrPt = $pArr[0] }
        $mPerU = if ($h.ContainsKey("calibration") -and $h["calibration"] -and $null -ne $h["calibration"]["ax"]) { [Math]::Round([Math]::Abs([double]$h["calibration"]["ax"]), 4) } elseif ($h.ContainsKey("meters_Per_Px") -and $null -ne $h["meters_Per_Px"]) { [Math]::Round([Math]::Abs([double]$h["meters_Per_Px"]), 4) } else { 0.55 }
        $qStub = [ordered]@{}
        foreach ($q in $qArr) {
            $qnLo = ([string]$q["name"]).ToLowerInvariant()
            if (-not $qnLo) { continue }
            $qStub[$qnLo] = @([Math]::Round([double]$q["u"], 1), [Math]::Round([double]$q["v"], 1))
            if ($q.ContainsKey("door_Min") -and $null -ne $q["door_Min"]) {
                $doorMin[$qnLo] = [Math]::Round([double]$q["door_Min"], 2)
            }
        }
        if ($arrPt -or $qStub.Count -gt 0) {
            $arrXY = if ($arrPt) { @([Math]::Round([double]$arrPt["u"], 1), [Math]::Round([double]$arrPt["v"], 1)) } else { @(0, 0) }
            $stubRec = [ordered]@{ arrival = $arrXY; m_Per_U = $mPerU; quests = $qStub }
            if ($tpPts.Count -gt 0) { $stubRec["teleports"] = $tpPts }
            $uvStubs[$hk] = $stubRec
        }
    }

    $manDoc = [ordered]@{
        version = 1
        region_Order = $regionOrder
        hubs = $hubEntries
        door_Min = $doorMin
        uv_Stubs = $uvStubs
    }
    $jsOut = "/* Lightweight Upfront Hub & Wilderness Map Manifest (Full NavGrids & Pins lazy-loaded on demand) */`r`nconst DDO_HUB_MAP_MANIFEST = " + ($manDoc | ConvertTo-Json -Depth 16 -Compress) + ";`r`n"
    [IO.File]::WriteAllText($hubManPath, $jsOut, $utf8NoBom)
    Write-Host ("Rebuilt JavaScript/hub_Map_Manifest.js ({0} hubs, {1} uv_Stubs)" -f $hubEntries.Count, $uvStubs.Count)
}

function Get-NormalizedParentHub {
    param([string]$LocationRaw, [string]$PackRaw)
    $loc = ([string]$LocationRaw).Trim()
    $lo  = $loc.ToLowerInvariant()
    if (-not $lo) { return "Marketplace" }
    $directMap = @{
        "the harbor" = "Harbor"; "harbor" = "Harbor";
        "the marketplace" = "Marketplace"; "marketplace" = "Marketplace";
        "korthos village" = "Korthos"; "korthos" = "Korthos"; "shipwreck shore" = "Korthos";
        "korthos island" = "Korthos Island";
        "cerulean hills" = "Cerulean Hills"; "the cerulean hills" = "Cerulean Hills";
        "the waterworks" = "Waterworks"; "waterworks" = "Waterworks";
        "the catacombs" = "The Catacombs"; "catacombs" = "The Catacombs";
        "delera's graveyard" = "Delera's Graveyard";
        "the steam tunnels" = "Steam Tunnels"; "steam tunnels" = "Steam Tunnels";
        "three-barrel cove" = "Three-Barrel Cove"; "barrel's bottom" = "Barrel's Bottom";
        "tangleroot gorge" = "Tangleroot Gorge"; "outer splinterskull" = "Outer Splinterskull";
        "sorrowdusk isle" = "Sorrowdusk Isle"; "sorrowdusk temple" = "Sorrowdusk Temple";
        "ruins of threnal" = "Ruins of Threnal"; "the ruins of threnal" = "Ruins of Threnal";
        "ataraxia's haven" = "Ataraxia's Haven";
        "searing heights" = "Searing Heights";
        "the red fens" = "The Red Fens"; "red fens" = "The Red Fens";
        "black anvil forest" = "Black Anvil Forest";
        "the necropolis" = "The Necropolis"; "necropolis" = "The Necropolis";
        "orchard of the macabre" = "Orchard of the Macabre";
        "ruins of gianthold" = "Gianthold"; "ruins of gianthold (heroic)" = "Gianthold"; "ruins of gianthold (epic)" = "Gianthold"; "gianthold" = "Gianthold";
        "sands of menechtarun" = "Sands of Menechtarun"; "menechtarun" = "Sands of Menechtarun"; "zawabi's refuge" = "Zawabi's Refuge";
        "restless isles" = "Restless Isles"; "the restless isles" = "Restless Isles"; "volcano's mouth" = "Volcano's Mouth";
        "vale of twilight" = "Vale of Twilight"; "meridia" = "Meridia";
        "the subterrane" = "The Subterrane"; "the subterrane - central" = "The Subterrane"; "the subterrane - east" = "The Subterrane - East";
        "reaver's refuge" = "Reaver's Refuge"; "siber atoll" = "Siber Atoll";
        "aussircaex's valley" = "Aussircaex's Valley"; "eerie forest" = "Eerie Forest"; "mount reysalon" = "Mount Reysalon"; "soami gardens" = "Soami Gardens";
        "amrath" = "Shavarath (Amrath)"; "devil battlefield" = "Devil Battlefield"; "shavarath" = "Shavarath (Amrath)";
        "the inspired quarter" = "Inspired Quarter"; "inspired quarter" = "Inspired Quarter";
        "house cannith" = "House Cannith"; "house cannith manufactury" = "Cannith Manufactury"; "cannith manufactury" = "Cannith Manufactury";
        "house deneith" = "House Deneith"; "house jorasco" = "House Jorasco"; "house kundarak" = "House Kundarak"; "house phiarlan" = "House Phiarlan";
        "the twelve" = "The Twelve"; "tower of the twelve" = "Tower of the Twelve"; "the tower of the twelve" = "Tower of the Twelve"; "lordsmarch plaza" = "Lordsmarch Plaza";
        "gatekeeper's grove" = "Gatekeeper's Grove"; "the gatekeepers' grove" = "Gatekeeper's Grove";
        "sharn" = "Sharn"; "sharn clifftop" = "Sharn"; "upper dura" = "Sharn"; "the cogs" = "The Cogs";
        "sharn docks" = "Sharn Cliffside Docks"; "sharn cliffside docks" = "Sharn Cliffside Docks"; "the sharn docks" = "Sharn Cliffside Docks"; "cliffside docks district" = "Sharn Cliffside Docks";
        "morgrave university" = "Morgrave University"; "morgrave lower quad" = "Morgrave Lower Quad";
        "eveningstar" = "Eveningstar"; "eveningstar cavern" = "Eveningstar Cavern"; "eveningstar - cavern" = "Eveningstar Cavern";
        "delera's tomb" = "Delera's Graveyard"; "threnal" = "Ruins of Threnal";
        "king's forest" = "King's Forest"; "the king's forest" = "King's Forest";
        "the underdark" = "The Underdark"; "underdark" = "The Underdark";
        "sschindylryn" = "Sschindylryn"; "the demonweb" = "The Demonweb"; "demonweb" = "The Demonweb";
        "the high road" = "The High Road"; "high road of shadows" = "The High Road";
        "wheloon" = "Wheloon"; "wheloon prison" = "Wheloon Prison"; "wheloon docks" = "Wheloon";
        "the storm horns" = "Storm Horns"; "storm horns" = "Storm Horns";
        "thunderholme" = "Thunderholme"; "the ruins of thunderholme" = "Thunderholme"; "the thunder peaks" = "The Thunder Peaks";
        "tethyamar" = "Tethyamar"; "tethyamar mining outpost" = "Tethyamar";
        "barovia" = "Barovia"; "the land of barovia" = "Barovia"; "land of barovia" = "Barovia";
        "keep on the borderlands" = "Keep on the Borderlands"; "the borderlands" = "Keep on the Borderlands";
        "the feywild" = "The Feywild"; "feywild" = "The Feywild"; "wynwood hall" = "Wynwood Hall"; "court of the wild hunt" = "Court of the Wild Hunt";
        "saltmarsh" = "Saltmarsh";
        "isle of dread" = "Isle of Dread"; "the isle of dread" = "Isle of Dread"; "isle of dread (wilderness)" = "Isle of Dread"; "village of tanaroa" = "Village of Tanaroa";
        "myth drannor" = "Myth Drannor"; "ruins of myth drannor" = "Ruins of Myth Drannor"; "outskirts of myth drannor" = "Myth Drannor";
        "lamordia" = "Lamordia"; "land of lamordia" = "Lamordia"; "ludendorf city hall" = "Ludendorf City Hall";
        "the darklake" = "The Darklake"; "darklake" = "The Darklake"; "gravenhollow" = "Gravenhollow";
        "hut from beyond" = "Hut from Beyond"; "the hut from beyond" = "Hut from Beyond";
        "temple of elemental evil" = "Temple of Elemental Evil"; "spinner's prison" = "Spinner's Prison";
        "smuggler's rest" = "Smuggler's Rest"; "hall of heroes" = "Hall of Heroes"
    }
    if ($directMap.ContainsKey($lo)) { return $directMap[$lo] }
    $sortedKeys = @($directMap.Keys | Sort-Object Length -Descending)
    # Split hierarchical "Parent - Subzone" strings and resolve RIGHT-TO-LEFT (most-specific subzone first!)
    $parts = @($lo -split '\s+-\s+')
    if ($parts.Count -gt 1) {
        for ($pi = $parts.Count - 1; $pi -ge 0; $pi--) {
            $seg = $parts[$pi].Trim()
            if (-not $seg) { continue }
            if ($directMap.ContainsKey($seg)) { return $directMap[$seg] }
            $segClean = ($seg -replace '\s*\([^)]*\)\s*$', '').Trim()
            if ($segClean -and $directMap.ContainsKey($segClean)) { return $directMap[$segClean] }
            foreach ($k in $sortedKeys) {
                if ($seg -like "*$k*") { return $directMap[$k] }
            }
        }
    }
    foreach ($k in $sortedKeys) {
        if ($lo -like "*$k*") { return $directMap[$k] }
    }
    return $loc
}

function Get-RecallHubForParent {
    param([string]$ParentHub)
    $recallMap = @{
        "Korthos Island" = "Korthos";
        "Cerulean Hills" = "Harbor";
        "Waterworks" = "Harbor";
        "The Catacombs" = "Marketplace";
        "Steam Tunnels" = "Marketplace";
        "The Subterrane" = "Marketplace";
        "The Subterrane - East" = "Marketplace";
        "Searing Heights" = "Marketplace";
        "Delera's Graveyard" = "House Jorasco";
        "Tangleroot Gorge" = "House Phiarlan";
        "Outer Splinterskull" = "House Phiarlan";
        "Ruins of Threnal" = "House Phiarlan";
        "The Southern Ruins" = "House Phiarlan";
        "Sorrowdusk Isle" = "House Deneith";
        "Sorrowdusk Temple" = "House Deneith";
        "Three-Barrel Cove" = "Barrel's Bottom";
        "Ataraxia's Haven" = "House Kundarak";
        "The Red Fens" = "House Kundarak";
        "Black Anvil Forest" = "House Kundarak";
        "Orchard of the Macabre" = "The Necropolis";
        "Gianthold" = "Gianthold Camp";
        "Sands of Menechtarun" = "Zawabi's Refuge";
        "Vale of Twilight" = "Meridia";
        "Restless Isles (Wilderness)" = "Restless Isles";
        "Volcano's Mouth" = "Restless Isles";
        "Devil Battlefield" = "Shavarath (Amrath)";
        "Cannith Manufactury" = "House Cannith";
        "Artificer Workshops" = "House Cannith";
        "Research Facility" = "House Cannith";
        "The Cogs" = "Sharn";
        "King's Forest" = "Eveningstar";
        "The High Road" = "Eveningstar";
        "Wheloon Prison" = "Wheloon";
        "Storm Horns" = "Eveningstar";
        "The Underdark" = "Eveningstar";
        "Sschindylryn" = "Eveningstar";
        "The Demonweb" = "Eveningstar Cavern";
        "Thunderholme" = "The Thunder Peaks";
        "Ruins of Myth Drannor" = "Myth Drannor";
        "Lamordia" = "Ludendorf City Hall";
        "The Darklake" = "Gravenhollow";
        "The Feywild" = "Wynwood Hall";
        "Isle of Dread" = "Village of Tanaroa";
        "Aussircaex's Valley" = "Reaver's Refuge";
        "Eerie Forest" = "Reaver's Refuge";
        "Mount Reysalon" = "Reaver's Refuge";
        "Soami Gardens" = "Reaver's Refuge"
    }
    if ($recallMap.ContainsKey($ParentHub)) { return $recallMap[$ParentHub] }
    return $ParentHub
}

function Get-QuestBatchName {
    param([string]$Pack, [string]$QuestName, [string]$Type, [int]$Level)
    $p = ([string]$Pack).ToLowerInvariant()
    $q = ([string]$QuestName).ToLowerInvariant()
    $t = ([string]$Type).ToLowerInvariant()
    if ($t -eq "challenge" -or $p -match 'challenge|revels|crystal cove|snowpeaks|anniversary|mabar|festivult|night revels' -or $q -match 'dryad grove:|ruined keep:|lava caves:|kobold island:|extraplanar palace:|rushmore|night revels|snowpeaks|under new ravagement|haverdashed|snitch and the lich|getting ahead in lordsmarch|resurrection chamber|grave work') {
        return "Batch5_Challenges_Seasonal"
    }
    if ($p -match 'borderlands|lost gatekeepers|feywild|saltmarsh|isle of dread|vecna|morgrave|myth drannor|chill of ravenloft|lamordia|darklake|tavern tales|grip of the hidden hand|peril of the planar eyes|hunter and hunted|sinister secret|slice of life|dragonlord|magic of myth|underdark.*darklake') {
        return "Batch4_Modern_2020_2026"
    }
    if ($p -match 'menace of the underdark|shadowfell|wheloon|storm horns|high road|thunderholme|haunted halls|tethyamar|mists of ravenloft|ravenloft|masterminds of sharn|sharn|soul splitter|cogs|dragonblood|archons|devil''s gambit|devils gambit|against the slave lords|white plume|temple of elemental evil|elemental evil') {
        return "Batch3_FR_Ravenloft_Sharn"
    }
    if ($p -eq "free to play" -or $p -match 'catacombs|shan-to-kor|tangleroot|delera|three-barrel|sorrowdusk|threnal|vault of night|necropolis|red fens|sentinels|carnival|phiarlan|restless|sands|demon sands|gianthold') {
        return "Batch1_ClassicEberron"
    }
    return "Batch2_MidHighEberron"
}

function Get-QuestPackChunkSlug {
    param([string]$Pack, [string]$ParentHub)
    if ($Pack -eq "Free to Play") {
        $hSlug = Make-CleanSlug $ParentHub
        if ($hSlug -in @("korthos","korthos_island")) { return "f2p_korthos" }
        if ($hSlug -in @("harbor","waterworks","cerulean_hills","smugglers_rest")) { return "f2p_harbor" }
        if ($hSlug -in @("marketplace","steam_tunnels","searing_heights","the_subterrane")) { return "f2p_marketplace" }
        if ($hSlug -in @("house_deneith","house_jorasco","house_kundarak","house_phiarlan","the_twelve","house_cannith","lordsmarch_plaza","gatekeepers_grove","eveningstar")) { return ("f2p_" + $hSlug) }
        return "f2p_eberron"
    }
    $ps = Make-CleanSlug $Pack
    if (-not $ps) { $ps = "misc_quests" }
    return $ps
}

function Convert-OutdoorResultToQuestCells {
    param($Ores, [string]$QuestName)
    # Build a clean ~60..140 waypoint cell graph + nodes directly from OutdoorBakeResult so outdoor quests route cleanly in Quest Interior Viewer!
    $rows = @($Ores.GridRows); $zRows = @($Ores.ZRows)
    $nR = $rows.Count; $nC = if ($nR -gt 0) { ([string]$rows[0]).Length } else { 0 }
    $W = [double]$Ores.Width; $H = [double]$Ores.Height
    $svgScale = if ($W -gt 0) { 1000.0 / $W } else { 1.0 }
    $svgW = 1000; $svgH = [Math]::Max(400, [int][Math]::Round($H * $svgScale))
    $step = [Math]::Max(2, [int][Math]::Ceiling([Math]::Max($nC, $nR) / 14.0))
    $zAlpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"

    $cells = New-Object System.Collections.ArrayList
    $idByKey = @{}
    $nextId = 1
    for ($gy = [int]($step / 2); $gy -lt $nR; $gy += $step) {
        for ($gx = [int]($step / 2); $gx -lt $nC; $gx += $step) {
            # Pick nearest walkable cell inside [gy..gy+step, gx..gx+step]
            $bestX = -1; $bestY = -1; $bestCh = '.'
            for ($dy = 0; $dy -lt $step -and $bestX -lt 0; $dy++) {
                $ny = $gy + $dy; if ($ny -ge $nR) { continue }
                $ln = [string]$rows[$ny]
                for ($dx = 0; $dx -lt $step; $dx++) {
                    $nx = $gx + $dx; if ($nx -ge $nC) { continue }
                    $ch = $ln[$nx]
                    if ($ch -ne '.' -and $ch -ne '#' -and $ch -ne ' ') { $bestX = $nx; $bestY = $ny; $bestCh = $ch; break }
                }
            }
            if ($bestX -lt 0) { continue }
            $u = [Math]::Round((($bestX + 0.5) * $Ores.CellSize) * $svgScale, 1)
            $v = [Math]::Round((($bestY + 0.5) * $Ores.CellSize) * $svgScale, 1)
            $wx = [Math]::Round($Ores.Ax * (($bestX + 0.5) * $Ores.CellSize) + $Ores.BxC, 1)
            $wy = [Math]::Round($Ores.Ay * (($bestY + 0.5) * $Ores.CellSize) + $Ores.ByC, 1)
            $wz = [double]$Ores.ZBase
            if ($zRows.Count -eq $nR) {
                $zc = ([string]$zRows[$bestY])[$bestX]
                $zi = $zAlpha.IndexOf($zc)
                if ($zi -ge 0) { $wz = [Math]::Round($Ores.ZBase + $zi * $Ores.ZStep, 1) }
            }
            $cid = $nextId++
            $gk = "$([int][Math]::Floor($gx/$step)),$([int][Math]::Floor($gy/$step))"
            $idByKey[$gk] = $cid
            $cObj = [ordered]@{ id = $cid; u = $u; v = $v; x = $wx; y = $wy; z = $wz; nbrs = (New-Object System.Collections.ArrayList) }
            if ($bestCh -eq 'w') { $cObj["water"] = $true }
            if ($bestCh -eq 'l') { $cObj["lava"] = $true }
            [void]$cells.Add($cObj)
        }
    }
    if ($cells.Count -eq 0) {
        [void]$cells.Add([ordered]@{ id = 1; u = 500.0; v = [Math]::Round($svgH * 0.5, 1); x = 0.0; y = 0.0; z = 0.0; nbrs = @() })
    } else {
        $cellById = @{}
        foreach ($c in $cells) { $cellById[$c["id"]] = $c }
        foreach ($gk in $idByKey.Keys) {
            $ab = $gk -split ','; $ix = [int]$ab[0]; $iy = [int]$ab[1]; $cid = $idByKey[$gk]
            foreach ($d in @(@(1,0),@(-1,0),@(0,1),@(0,-1),@(1,1),@(-1,1),@(1,-1),@(-1,-1))) {
                $nk = "$($ix+$d[0]),$($iy+$d[1])"
                if ($idByKey.ContainsKey($nk)) {
                    $nid = $idByKey[$nk]
                    if ($cellById[$cid]["nbrs"] -notcontains $nid) { [void]$cellById[$cid]["nbrs"].Add($nid) }
                }
            }
        }
    }
    $nearestOutdoorCell = {
        param([double]$tu, [double]$tv)
        $bId = $cells[0]["id"]; $bD = 1e18
        foreach ($c in $cells) {
            $d = ($c["u"] - $tu) * ($c["u"] - $tu) + ($c["v"] - $tv) * ($c["v"] - $tv)
            if ($d -lt $bD) { $bD = $d; $bId = $c["id"] }
        }
        return $bId
    }
    $nodes = New-Object System.Collections.ArrayList
    $hasEnt = $false; $hasObj = $false; $pi = 0; $seenP = New-Object 'System.Collections.Generic.HashSet[string]'
    foreach ($pin in $Ores.Pins) {
        $lbl = Sanitize-PublicLabel $pin.Name ""
        if (-not $lbl) { continue }
        $pu = [Math]::Round($pin.U * $svgScale, 1); $pv = [Math]::Round($pin.V * $svgScale, 1)
        if ($pu -lt 0 -or $pu -gt $svgW -or $pv -lt 0 -or $pv -gt $svgH) { continue }
        $pk = $lbl.ToLowerInvariant() + "|" + [int][Math]::Round($pu / 20) + "|" + [int][Math]::Round($pv / 20)
        if (-not $seenP.Add($pk)) { continue }
        $lo = $lbl.ToLowerInvariant()
        $nt = "objective"
        if ($lo -match 'entrance|exit|portal out|way out|harbor|landing|dock|ship') { $nt = "entrance" }
        elseif ($lo -match 'shrine') { $nt = "shrine" }
        elseif ($lo -match 'chest') { $nt = "chest" }
        elseif ($lo -match 'optional|rare|bonus') { $nt = "optional" }
        $nc = & $nearestOutdoorCell $pu $pv
        $pi++
        if ($pi -le 24) {
            if ($nt -eq "entrance") { $hasEnt = $true }
            elseif ($nt -eq "objective") { $hasObj = $true }
            [void]$nodes.Add([ordered]@{ id = "pin_$pi"; type = $nt; label = $lbl; cell = $nc; u = $pu; v = $pv; z = [Math]::Round($pin.Mz, 1); detail = "In-Game Map Marker" })
        }
    }
    if (-not $hasEnt) {
        $c0 = $cells[0]
        $nodes.Insert(0, [ordered]@{ id = "start"; type = "entrance"; label = "Quest Entrance"; cell = $c0["id"]; u = $c0["u"]; v = $c0["v"]; z = $c0["z"]; detail = "Quest Entrance" })
    }
    if (-not $hasObj) {
        $cLast = $cells[$cells.Count - 1]
        [void]$nodes.Add([ordered]@{ id = "obj_final"; type = "objective"; label = "Final Objective / End Chest"; cell = $cLast["id"]; u = $cLast["u"]; v = $cLast["v"]; z = $cLast["z"]; detail = "Final Objective" })
    }
    return @{
        svgW = $svgW; svgH = $svgH; scale = [Math]::Round($Ores.PxPerM * $svgScale, 3)
        zMin = [Math]::Round($Ores.MinZ, 1); zMax = [Math]::Round($Ores.MaxZ, 1)
        cells = @($cells); nodes = @($nodes)
    }
}

function Rebuild-QuestMapManifest {
    $qManPath = Join-Path $repoRoot "JavaScript\quest_Map_Manifest.js"
    $jtRows   = Read-JsonTableRows
    $qDir     = Join-Path $repoRoot "JavaScript\Map_Data\quests"

    $packOrderList = New-Object System.Collections.ArrayList
    $questsOut     = [ordered]@{}
    $aliasesOut    = [ordered]@{}
    $normIndex     = [ordered]@{}

    $loadedChunks = Get-ChildItem $qDir -Filter "*.js" | Sort-Object Name
    foreach ($cf in $loadedChunks) {
        $ct = [IO.File]::ReadAllText($cf.FullName, [Text.Encoding]::UTF8)
        $idx = $ct.IndexOf('__ddoRegisterQuestMapChunk(')
        if ($idx -lt 0) { continue }
        $j0 = $ct.IndexOf('{', $idx); $j1 = $ct.LastIndexOf(');')
        $payload = $ser.DeserializeObject($ct.Substring($j0, $j1 - $j0))
        if (-not $payload -or -not $payload.ContainsKey("quests")) { continue }
        $chRel = "JavaScript/Map_Data/quests/" + $cf.Name
        foreach ($qk in ($payload["quests"].Keys | Sort-Object)) {
            $q = $payload["quests"][$qk]
            $pack = if ($q.ContainsKey("pack") -and $q["pack"]) { [string]$q["pack"] } else { "Other" }
            $pHub = if ($q.ContainsKey("parent_Hub") -and $q["parent_Hub"]) { [string]$q["parent_Hub"] } else { "Marketplace" }
            $grp  = if ($pack -eq "Free to Play") { "Free to Play — $pHub" } else { $pack }
            if (-not $packOrderList.Contains($grp)) { [void]$packOrderList.Add($grp) }
            $geomId = if ($q.ContainsKey("geom_Ref") -and $q["geom_Ref"]) { [string]$q["geom_Ref"] } else { [string]$q["id"] }
            $areaNm = if ($q.ContainsKey("area_Name") -and $q["area_Name"]) { [string]$q["area_Name"] } else { $qk }
            $is3d   = if ($q.ContainsKey("hires_3d")) { [bool]$q["hires_3d"] } else { $true }
            $gObj = if ($payload.ContainsKey("geometries") -and $payload["geometries"] -and $payload["geometries"].ContainsKey($geomId)) { $payload["geometries"][$geomId] } else { $null }
            $qImg = if ($gObj -and $gObj.ContainsKey("image") -and $gObj["image"]) { [string]$gObj["image"] } else { "Images/Quest_Maps/$geomId.webp" }
            $flImgs = @()
            if ($gObj -and $gObj.ContainsKey("floors") -and $gObj["floors"]) {
                foreach ($fl in $gObj["floors"]) {
                    if ($fl -and $fl.ContainsKey("image") -and $fl["image"]) { $flImgs += [string]$fl["image"] }
                }
            }
            $qEnt = [ordered]@{
                id = [string]$q["id"]
                parent_Hub = $pHub
                pack = $pack
                group = $grp
                level = if ($q.ContainsKey("level")) { [int]$q["level"] } else { 1 }
                chunk = ([IO.Path]::GetFileName($chRel))
            }
            if ($areaNm -and $areaNm -ne $qk) { $qEnt["area_Name"] = $areaNm }
            $recHub = if ($q.ContainsKey("recall_Hub") -and $q["recall_Hub"]) { [string]$q["recall_Hub"] } else { (Get-RecallHubForParent $pHub) }
            if ($recHub -and $recHub -ne $pHub) { $qEnt["recall_Hub"] = $recHub }
            if ($geomId -and $geomId -ne [string]$q["id"]) { $qEnt["geom_Id"] = $geomId }
            if ($qImg -and $qImg -ne ("Images/Quest_Maps/$geomId.webp")) { $qEnt["image"] = $qImg }
            if (-not $is3d) { $qEnt["hires_3d"] = $false }
            if ($flImgs.Count -gt 1) {
                $stdFloors = $true
                for ($fi = 0; $fi -lt $flImgs.Count; $fi++) {
                    if ($flImgs[$fi] -ne ("Images/Quest_Maps/${geomId}_f$($fi+1).webp")) { $stdFloors = $false; break }
                }
                if ($stdFloors) { $qEnt["floor_Count"] = $flImgs.Count }
                else { $qEnt["floor_Images"] = $flImgs }
            } elseif ($flImgs.Count -eq 1) {
                $qEnt["floor_Images"] = $flImgs
            }
            $questsOut[$qk] = $qEnt
            $n1 = Normalize-DdoName $qk
            if ($n1 -and -not $normIndex.Contains($n1)) { $normIndex[$n1] = $qk }
        }
    }
    # Second pass: register area_Name aliases in norm_Index ONLY when they don't shadow a canonical quest name (e.g. "The Shroud" vs "The Codex War")!
    foreach ($qk in $questsOut.Keys) {
        $n2 = Normalize-DdoName ([string]$questsOut[$qk]["area_Name"])
        if ($n2 -and -not $normIndex.Contains($n2)) { $normIndex[$n2] = $qk }
    }

    # Preserve classic known spelling aliases pointing to canonical quest names
    $knownAliases = @{
        "The Halls of Shan-To-Kor" = "Halls of Shan-To-Kor"
        "Chamber of Insanity" = "The Chamber of Insanity"
        "Forgotten Caverns" = "The Forgotten Caverns"
        "Lair of Summoning" = "The Lair of Summoning"
        "The Cloven-jaw Scourge: The Caverns of Shaagh" = "The Cloven-jaw Scourge: Caverns of Shaagh"
        "Freshen the Air" = "Freshen The Air"
        "The Kobold's New Ringleader" = "The Kobolds' New Ringleader"
        "The Kobolds' Den: Rescuing Arlos" = "The Kobold's Den: Rescuing Arlos"
    }
    foreach ($ak in $knownAliases.Keys) {
        if ($questsOut.Contains($knownAliases[$ak]) -and -not $questsOut.Contains($ak)) {
            $aliasesOut[$ak] = $knownAliases[$ak]
        }
    }
    # Auto-add Heroic/Epic/Legendary & challenge '- EPIC' JSON_Table aliases pointing to canonical quest
    foreach ($r in $jtRows) {
        $rn = [string]$r["adventure_Name"]
        if (-not $rn -or $questsOut.Contains($rn) -or $aliasesOut.Contains($rn)) { continue }
        $nn = Normalize-DdoName $rn
        if ($nn -and $normIndex.Contains($nn)) {
            $tgt = $normIndex[$nn]
            if ($questsOut.Contains($tgt)) { $aliasesOut[$rn] = $tgt }
        }
    }

    $manDoc = [ordered]@{
        version = 1
        pack_Order = @($packOrderList)
        quests = $questsOut
        aliases = $aliasesOut
    }
    $jsOut = "/* Lightweight Upfront Quest Map Manifest & Alias Registry (Full 3D floorplans & cells lazy-loaded by pack) */`r`nconst DDO_QUEST_MAP_MANIFEST = " + ($manDoc | ConvertTo-Json -Depth 16 -Compress) + ";`r`n"
    [IO.File]::WriteAllText($qManPath, $jsOut, $utf8NoBom)
    Write-Host ("Rebuilt JavaScript/quest_Map_Manifest.js ({0} quests, {1} aliases, {2} packs)" -f $questsOut.Count, $aliasesOut.Count, $packOrderList.Count)
}

# ============================================================================
# MODE: SyncQuestHubs (Sync parent_Hub / recall_Hub from hub pins + fixed resolver)
# ============================================================================
if ($Mode -eq "SyncQuestHubs") {
    Write-Host "=== MODE: SyncQuestHubs ==="
    $hubMan = Read-JsJsonObject -Path (Join-Path $repoRoot "JavaScript\hub_Map_Manifest.js") -Marker "const DDO_HUB_MAP_MANIFEST ="
    $validHubs = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal)
    $hubParentOf = @{}
    foreach ($hk in $hubMan["hubs"].Keys) {
        [void]$validHubs.Add([string]$hk)
        $he = $hubMan["hubs"][$hk]
        $hubParentOf[[string]$hk] = if ($he -and $he.ContainsKey("parent_Hub") -and $he["parent_Hub"]) { [string]$he["parent_Hub"] } else { "" }
    }

    # Build quest -> hosting hub(s) from all hub map chunks
    $questToHubs = @{}
    $hubDir = Join-Path $repoRoot "JavaScript\Map_Data\hubs"
    $hubRegRx = New-Object System.Text.RegularExpressions.Regex('__ddoRegisterHubMapChunk\(\s*("(?:\\.|[^"\\])*")\s*,')
    foreach ($hf in (Get-ChildItem $hubDir -Filter "*.js" | Sort-Object Name)) {
        $ht = [IO.File]::ReadAllText($hf.FullName, [Text.Encoding]::UTF8)
        $m = $hubRegRx.Match($ht)
        if (-not $m.Success) { continue }
        $hKey = [string]$ser.DeserializeObject($m.Groups[1].Value)
        $hPayload = Read-HubChunkPayload -ChunkPath $hf.FullName
        if (-not $hPayload) { continue }
        $pairs = New-Object System.Collections.ArrayList
        if ($hPayload.ContainsKey("hubs") -and $hPayload["hubs"] -is [System.Collections.IDictionary]) {
            foreach ($sk in $hPayload["hubs"].Keys) { [void]$pairs.Add(@{ key = [string]$sk; obj = $hPayload["hubs"][$sk] }) }
        } else {
            [void]$pairs.Add(@{ key = $hKey; obj = $hPayload })
        }
        foreach ($pair in $pairs) {
            $pk = $pair.key
            $po = $pair.obj
            if (-not $validHubs.Contains($pk) -or -not ($po -is [System.Collections.IDictionary]) -or -not $po.ContainsKey("quests") -or -not $po["quests"]) { continue }
            foreach ($qo in $po["quests"]) {
                if (-not ($qo -is [System.Collections.IDictionary])) { continue }
                $qn = ""
                foreach ($fld in @("map_Key", "name", "key", "label")) {
                    if ($qo.ContainsKey($fld) -and $qo[$fld]) { $qn = [string]$qo[$fld]; break }
                }
                if (-not $qn) { continue }
                if (-not $questToHubs.ContainsKey($qn)) { $questToHubs[$qn] = New-Object System.Collections.ArrayList }
                if (-not $questToHubs[$qn].Contains($pk)) { [void]$questToHubs[$qn].Add($pk) }
            }
        }
    }

    $qMeta = Read-JsJsonObject -Path (Join-Path $repoRoot "JavaScript\quest_Meta.js") -Marker "const QUEST_GIVER_META ="
    $jtRows = Read-JsonTableRows
    $jtLocByName = @{}
    foreach ($r in $jtRows) {
        $rn = [string]$r["adventure_Name"]
        $rl = [string]$r["location"]
        if ($rn -and $rl -and -not $jtLocByName.ContainsKey($rn)) { $jtLocByName[$rn] = $rl }
    }

    $qDir = Join-Path $repoRoot "JavaScript\Map_Data\quests"
    $totalUpdated = 0
    $chunksDirty = 0
    $unmappedHubWarnings = 0

    foreach ($cf in (Get-ChildItem $qDir -Filter "*.js" | Sort-Object Name)) {
        $ct = [IO.File]::ReadAllText($cf.FullName, [Text.Encoding]::UTF8)
        $regIdx = $ct.IndexOf('__ddoRegisterQuestMapChunk(')
        if ($regIdx -lt 0) { continue }
        $j0 = $ct.IndexOf('{', $regIdx)
        $j1 = $ct.LastIndexOf(');')
        if ($j0 -lt 0 -or $j1 -le $j0) { continue }
        $payload = $ser.DeserializeObject($ct.Substring($j0, $j1 - $j0))
        if (-not $payload -or -not $payload.ContainsKey("quests") -or -not ($payload["quests"] -is [System.Collections.IDictionary])) { continue }

        $dirty = $false
        $slug = [IO.Path]::GetFileNameWithoutExtension($cf.Name)
        foreach ($qk in @($payload["quests"].Keys | Sort-Object)) {
            $q = $payload["quests"][$qk]
            if (-not ($q -is [System.Collections.IDictionary])) { continue }
            $curP = if ($q.ContainsKey("parent_Hub") -and $q["parent_Hub"]) { [string]$q["parent_Hub"] } else { "" }
            $curR = if ($q.ContainsKey("recall_Hub") -and $q["recall_Hub"]) { [string]$q["recall_Hub"] } else { "" }
            $metaE = if ($qMeta -and $qMeta.ContainsKey($qk) -and $qMeta[$qk] -is [System.Collections.IDictionary] -and $qMeta[$qk].ContainsKey("e")) { [string]$qMeta[$qk]["e"] } else { "" }
            $jtLoc = if ($jtLocByName.ContainsKey($qk)) { [string]$jtLocByName[$qk] } else { "" }

            $targetP = $curP
            if ($questToHubs.ContainsKey($qk) -and $questToHubs[$qk].Count -eq 1) {
                $targetP = [string]$questToHubs[$qk][0]
            } elseif ($questToHubs.ContainsKey($qk) -and $questToHubs[$qk].Count -gt 1) {
                $pins = @($questToHubs[$qk])
                $metaNorm = if ($metaE) { Get-NormalizedParentHub -LocationRaw $metaE -PackRaw "" } else { "" }
                if ($metaNorm -and $pins -contains $metaNorm) {
                    $targetP = $metaNorm
                } else {
                    # Prefer a more specific sub-hub whose parent_Hub is also among the hosting hubs
                    $subPick = $null
                    foreach ($ph in $pins) {
                        $pp = if ($hubParentOf.ContainsKey($ph)) { [string]$hubParentOf[$ph] } else { "" }
                        if ($pp -and $pins -contains $pp) { $subPick = $ph; break }
                    }
                    if ($subPick) { $targetP = $subPick }
                    elseif ($curP -and $pins -contains $curP) { $targetP = $curP }
                    else { $targetP = [string]$pins[0] }
                }
            } else {
                # Unpinned quest: resolve via QUEST_GIVER_META.e first, else JSON_Table location
                $cand = ""
                if ($metaE) {
                    $mNorm = Get-NormalizedParentHub -LocationRaw $metaE -PackRaw ""
                    if ($mNorm -and $validHubs.Contains($mNorm)) { $cand = $mNorm }
                }
                if (-not $cand -and $jtLoc) {
                    $jNorm = Get-NormalizedParentHub -LocationRaw $jtLoc -PackRaw ""
                    if ($jNorm -and $validHubs.Contains($jNorm)) { $cand = $jNorm }
                }
                if ($cand -and (($curP -eq "Marketplace" -and $cand -ne "Marketplace") -or (-not $curP) -or (-not $validHubs.Contains($curP)))) {
                    $targetP = $cand
                }
            }

            if ($targetP -and -not $validHubs.Contains($targetP)) {
                Write-Warning ("Unmapped target hub '{0}' for quest '{1}'" -f $targetP, $qk)
                $unmappedHubWarnings++
                continue
            }

            $expectedR = if ($targetP) { Get-RecallHubForParent $targetP } else { "" }
            $needRUpdate = ((-not $curR) -or ($curR -eq "Marketplace" -and $expectedR -ne "Marketplace") -or ($targetP -ne $curP))
            if ($targetP -and ($targetP -ne $curP -or ($expectedR -and $needRUpdate -and $curR -ne $expectedR))) {
                $newR = if ($needRUpdate) { $expectedR } else { $curR }
                Write-Host ("  [{0}] {1}: {2}/{3} -> {4}/{5}" -f $slug, $qk, $curP, $curR, $targetP, $newR)
                $q["parent_Hub"] = $targetP
                $q["recall_Hub"] = $newR
                $dirty = $true
                $totalUpdated++
            }
        }

        if ($dirty) {
            $jsonBody = $ser.Serialize($payload)
            $jsOut = "/* On-demand 3D Quest Map Pack Chunk: $slug */`r`nif(typeof __ddoRegisterQuestMapChunk === `"function`") { __ddoRegisterQuestMapChunk(" + $ser.Serialize($slug) + ", " + $jsonBody + "); }`r`n"
            [IO.File]::WriteAllText($cf.FullName, $jsOut, $utf8NoBom)
            $chunksDirty++
        }
    }

    Rebuild-QuestMapManifest
    Write-Host ("SyncQuestHubs complete: updated {0} quest(s) across {1} chunk(s) (warnings: {2})" -f $totalUpdated, $chunksDirty, $unmappedHubWarnings)
    return
}

# ============================================================================
# MODE: Hubs (Phase 3A Tier-2 Upgrades + Phase 3B Unmapped Atlas & Sub-Zones)
# ============================================================================
if ($Mode -eq "Hubs") {
    Write-Host ("=== MODE: Hubs (Batch={0}, Only={1}, SkipExisting={2}) ===" -f $Batch, $Only, $SkipExisting)
    $areasByDid70 = $core.BuildFullAreaLandblockIndex()
    $jtRows = Read-JsonTableRows
    $jtQuestByNorm = @{}
    $jtQuestTypeByNorm = @{}
    foreach ($r in $jtRows) {
        $qn = [string]$r["adventure_Name"]; $at = [string]$r["adventure_Type"]
        if (-not $qn -or $at -in @("Adventure Area","Non-Adventure")) { continue }
        $nn = Normalize-DdoName $qn
        if ($nn -and -not $jtQuestByNorm.ContainsKey($nn)) {
            $jtQuestByNorm[$nn] = $qn; $jtQuestTypeByNorm[$nn] = $at
        }
    }

    # Phase 3A: All 21 Existing Tier-2 Hubs & Wildernesses
    $tier2Specs = @(
        @{ key="Korthos Island";            areaDid=0x7000B569; maxPx=3200; canopy=3.4; isSky=$false; forceCavern=$false; waterZ=209.2 },
        @{ key="Cerulean Hills";            areaDid=0x70007434; maxPx=3400; canopy=3.4; isSky=$false; forceCavern=$false },
        @{ key="Three-Barrel Cove";         areaDid=0x70002B01; maxPx=3600; canopy=3.4; isSky=$false; forceCavern=$false },
        @{ key="Tangleroot Gorge";          areaDid=0x700026DA; maxPx=3200; canopy=3.4; isSky=$false; forceCavern=$false },
        @{ key="Sorrowdusk Isle";           areaDid=0x700033EE; maxPx=3600; canopy=3.4; isSky=$false; forceCavern=$false },
        @{ key="Ataraxia's Haven";          areaDid=0x70007C19; maxPx=3400; canopy=3.4; isSky=$false; forceCavern=$false; waterZ=207.2 },
        @{ key="The Necropolis";            areaDid=0x70005ABB; maxPx=3200; canopy=3.4; isSky=$false; forceCavern=$false },
        @{ key="Orchard of the Macabre";    areaDid=0x70007BE2; maxPx=3600; canopy=3.2; isSky=$false; forceCavern=$false },
        @{ key="Gianthold";                 areaDid=0x70006EB0; maxPx=3800; canopy=3.4; isSky=$false; forceCavern=$false },
        @{ key="Zawabi's Refuge";           areaDid=0x700060F5; maxPx=3000; canopy=3.6; isSky=$false; forceCavern=$false },
        @{ key="Sands of Menechtarun";      areaDid=0x700060EA; maxPx=4096; canopy=3.4; isSky=$false; forceCavern=$false },
        @{ key="Meridia";                   areaDid=0x70008551; maxPx=2800; canopy=3.6; isSky=$false; forceCavern=$false },
        @{ key="Vale of Twilight";          areaDid=0x70008550; maxPx=3800; canopy=3.4; isSky=$false; forceCavern=$false },
        @{ key="The Cogs";                  areaDid=0x70030E8D; maxPx=3800; canopy=3.6; isSky=$false; forceCavern=$false; minTerrainZ=20.0; maxEntityZ=222.0; navCellPx=5; maxDeckAboveTerrain=220.0 },
        @{ key="Sharn Cliffside Docks";     areaDid=0x70031B19; maxPx=3200; canopy=3.6; isSky=$false; forceCavern=$false },
        @{ key="King's Forest";             areaDid=0x70017E9D; maxPx=4096; canopy=3.2; isSky=$false; forceCavern=$false; bx0=120; bx1=127; by0=119; by1=132 },
        @{ key="Barovia";                   areaDid=0x7002E828; maxPx=4096; canopy=3.2; isSky=$false; forceCavern=$false },
        @{ key="Keep on the Borderlands";   areaDid=0x70032EE0; maxPx=3800; canopy=3.4; isSky=$false; forceCavern=$false; bx0=46; bx1=54; by0=200; by1=209; waterZ=249.6 },
        @{ key="The Feywild";               areaDid=0x70033BC9; maxPx=3800; canopy=3.8; isSky=$false; forceCavern=$false; waterZ=651.4 },
        @{ key="Saltmarsh";                 areaDid=0x700357A5; maxPx=3800; canopy=3.4; isSky=$false; forceCavern=$false },
        @{ key="Isle of Dread";             areaDid=0x70036E46; maxPx=4096; canopy=3.4; isSky=$false; forceCavern=$false; bx0=42; bx1=55; by0=68; by1=85; waterZ=102.2; autoCrop=$false }
    )

    # Phase 3B: All Remaining Unmapped World Atlas Hubs & Distinct Playable Sub-Zones
    $unmappedSpecs = @(
        # Sharn & Khorvaire
        @{ key="Morgrave University";        label="Morgrave University (Upper Commons)"; areaDid=0x70039E4C; zoneType="Hub";        parentHub="Sharn";                 regGrp="Sharn & Khorvaire";           isSky=$true;  forceCavern=$false; maxPx=2800 },
        @{ key="Morgrave Lower Quad";        label="Morgrave University (Lower Quad)";    areaDid=0x70039531; zoneType="Hub";        parentHub="Morgrave University";   regGrp="Sharn & Khorvaire";           isSky=$false; forceCavern=$true;  maxPx=2600 },
        @{ key="Alcorin's Forge";            label="Alcorin's Forge (Cogs Staging)";      areaDid=0x70032164; zoneType="Hub";        parentHub="The Cogs";              regGrp="Sharn & Khorvaire";           isSky=$false; forceCavern=$false; maxPx=2600 },
        # Stormreach Wards & Inner Sub-Zones
        @{ key="Hall of Heroes";             label="Hall of Heroes (Eberron)";            areaDid=0x70023AFD; zoneType="Hub";        parentHub="Marketplace";           regGrp="Stormreach Wards";            isSky=$false; forceCavern=$true;  maxPx=2600 },
        @{ key="Delera's Graveyard";         label="Delera's Graveyard";                  areaDid=0x700036A7; zoneType="Hub";        parentHub="House Jorasco";         regGrp="Stormreach Wards";            isSky=$false; forceCavern=$false; maxPx=3000 },
        @{ key="The Catacombs";              label="The Catacombs";                       areaDid=0x700028F7; zoneType="Hub";        parentHub="Marketplace";           regGrp="Stormreach Wards";            isSky=$false; forceCavern=$true;  maxPx=2400 },
        @{ key="Waterworks";                 label="The Waterworks";                      areaDid=0x70002946; zoneType="Wilderness"; parentHub="Harbor";                regGrp="Stormreach Wards";            isSky=$false; forceCavern=$true;  maxPx=2800 },
        @{ key="Steam Tunnels";              label="The Steam Tunnels";                   areaDid=0x70002C0E; zoneType="Wilderness"; parentHub="Marketplace";           regGrp="Stormreach Wards";            isSky=$false; forceCavern=$true;  maxPx=2600 },
        @{ key="The Subterrane";             label="The Subterrane (Central)";            areaDid=0x700095A4; zoneType="Wilderness"; parentHub="Marketplace";           regGrp="Stormreach Wards";            isSky=$false; forceCavern=$true;  maxPx=3072 },
        @{ key="The Subterrane - East";      label="The Subterrane (East)";               areaDid=0x700095A5; zoneType="Wilderness"; parentHub="The Subterrane";        regGrp="Stormreach Wards";            isSky=$false; forceCavern=$true;  maxPx=2800 },
        @{ key="Cannith Manufactury";        label="House Cannith Manufactury";           areaDid=0x700148FF; zoneType="Wilderness"; parentHub="House Cannith";         regGrp="Stormreach Wards";            isSky=$false; forceCavern=$true;  maxPx=3072 },
        @{ key="Artificer Workshops";        label="Artificer Workshops (Cannith)";       areaDid=0x70015588; zoneType="Wilderness"; parentHub="Cannith Manufactury";   regGrp="Stormreach Wards";            isSky=$false; forceCavern=$true;  maxPx=2800 },
        @{ key="Research Facility";          label="Research Facility (Cannith)";         areaDid=0x70015634; zoneType="Wilderness"; parentHub="Cannith Manufactury";   regGrp="Stormreach Wards";            isSky=$false; forceCavern=$true;  maxPx=2800 },
        @{ key="Tower of the Twelve";        label="Tower of the Twelve";                 areaDid=0x700146EE; zoneType="Hub";        parentHub="The Twelve";            regGrp="Stormreach Wards";            isSky=$false; forceCavern=$true;  maxPx=2600 },
        @{ key="Inspired Quarter";           label="The Inspired Quarter";                areaDid=0x7000D609; zoneType="Hub";        parentHub="Harbor";                regGrp="Stormreach Wards";            isSky=$false; forceCavern=$false; maxPx=2800 },
        @{ key="Isle of Forgotten Dreams";   label="Isle of Forgotten Dreams";            areaDid=0x7000D725; zoneType="Hub";        parentHub="Inspired Quarter";      regGrp="Stormreach Wards";            isSky=$false; forceCavern=$false; maxPx=2800 },
        @{ key="Smuggler's Rest";            label="Smuggler's Rest (Crystal Cove)";      areaDid=0x70011B86; zoneType="Wilderness"; parentHub="Harbor";                regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=3200 },
        # Eberron Hubs & Wildernesses
        @{ key="Searing Heights";            label="Searing Heights";                     areaDid=0x70007F83; zoneType="Wilderness"; parentHub="Marketplace";           regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=3400 },
        @{ key="Black Anvil Forest";         label="Black Anvil Forest";                  areaDid=0x70003C9F; zoneType="Wilderness"; parentHub="House Kundarak";        regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=3000 },
        @{ key="The Red Fens";               label="The Red Fens";                        areaDid=0x7000EB33; zoneType="Wilderness"; parentHub="House Kundarak";        regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=3600 },
        @{ key="Spinner's Prison";           label="The Spinner's Prison";                areaDid=0x7001B430; zoneType="Hub";        parentHub="Harbor";                regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$true;  maxPx=2800 },
        @{ key="Ruins of Threnal";           label="The Ruins of Threnal";                areaDid=0x700033E3; zoneType="Wilderness"; parentHub="House Phiarlan";        regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=3400 },
        @{ key="The Southern Ruins";         label="The Southern Ruins (Threnal)";        areaDid=0x700033D4; zoneType="Wilderness"; parentHub="Ruins of Threnal";      regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$true;  maxPx=2600 },
        @{ key="Outer Splinterskull";        label="Outer Splinterskull Fortress";        areaDid=0x7000240E; zoneType="Wilderness"; parentHub="Tangleroot Gorge";      regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$true;  maxPx=2800 },
        @{ key="Sorrowdusk Temple";          label="Sorrowdusk Temple";                   areaDid=0x700033DA; zoneType="Wilderness"; parentHub="Sorrowdusk Isle";       regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$true;  maxPx=2800 },
        @{ key="Gianthold Camp";             label="Gianthold (Public Camp)";             areaDid=0x70007274; zoneType="Hub";        parentHub="Gianthold";             regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=2800 },
        @{ key="Barrel's Bottom";            label="Barrel's Bottom (3BC Camp)";          areaDid=0x700251F3; zoneType="Hub";        parentHub="Three-Barrel Cove";     regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=2800 },
        @{ key="Village of Tanaroa";         label="Isle of Dread - Village of Tanaroa";  areaDid=0x70036E6E; zoneType="Hub";        parentHub="Isle of Dread";         regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=3000 },
        @{ key="Restless Isles";             label="The Foothold (Restless Isles Hub)";   areaDid=0x700057D5; zoneType="Hub";        parentHub="Marketplace";           regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=2600 },
        @{ key="Restless Isles (Wilderness)";label="Restless Isles (Wilderness)";         areaDid=0x700057D6; zoneType="Wilderness"; parentHub="Restless Isles";        regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=3600 },
        @{ key="Volcano's Mouth";            label="Volcano's Mouth (Restless Isles)";    areaDid=0x700060BC; zoneType="Hub";        parentHub="Restless Isles";        regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=2400 },
        @{ key="Reaver's Refuge";            label="Reaver's Refuge";                     areaDid=0x7000BA79; zoneType="Hub";        parentHub="Marketplace";           regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$true;  maxPx=2800 },
        @{ key="Siber Atoll";                label="Siber Atoll (Reaver's Landing)";      areaDid=0x7000BA76; zoneType="Hub";        parentHub="Reaver's Refuge";       regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=2400 },
        @{ key="Aussircaex's Valley";        label="Aussircaex's Valley";                 areaDid=0x7000BFC1; zoneType="Wilderness"; parentHub="Reaver's Refuge";       regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=3600 },
        @{ key="Eerie Forest";               label="Eerie Forest";                        areaDid=0x7000BFBD; zoneType="Wilderness"; parentHub="Reaver's Refuge";       regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=3200 },
        @{ key="Mount Reysalon";             label="Mount Reysalon";                      areaDid=0x7000BFBF; zoneType="Wilderness"; parentHub="Reaver's Refuge";       regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=3600 },
        @{ key="Soami Gardens";              label="Soami Gardens";                       areaDid=0x7000BAEE; zoneType="Wilderness"; parentHub="Reaver's Refuge";       regGrp="Eberron Hubs & Wildernesses"; isSky=$false; forceCavern=$false; maxPx=3200 },
        @{ key="Shavarath (Amrath)";         label="Amrath (Shavarath)";                  areaDid=0x7000C14E; zoneType="Hub";        parentHub="Tower of the Twelve";   regGrp="Underdark & Planar";          isSky=$true;  forceCavern=$false; bx0=152; bx1=153; by0=21; by1=23; minTerrainZ=-350; minEntityZ=-350; maxEntityZ=-140; maxPx=2800 },
        @{ key="Devil Battlefield";          label="Devil Battlefield (Shavarath)";       areaDid=0x7000C152; zoneType="Wilderness"; parentHub="Shavarath (Amrath)";    regGrp="Underdark & Planar";          isSky=$false; forceCavern=$false; maxPx=3600 },
        @{ key="Tower Cave";                 label="Tower Cave (Shavarath)";              areaDid=0x7000CBFF; zoneType="Hub";        parentHub="Devil Battlefield";     regGrp="Underdark & Planar";          isSky=$false; forceCavern=$true;  maxPx=2200 },
        # Oerth & Feywild
        @{ key="Temple of Elemental Evil";   label="Temple Grounds (Elemental Evil)";     areaDid=0x70026D59; zoneType="Hub";        parentHub="Gatekeeper's Grove";    regGrp="Oerth & Feywild";             isSky=$false; forceCavern=$false; maxPx=3000 },
        @{ key="Wynwood Hall";               label="Wynwood Hall (Feywild Hub)";          areaDid=0x70034B9F; zoneType="Hub";        parentHub="The Feywild";           regGrp="Oerth & Feywild";             isSky=$false; forceCavern=$false; maxPx=3000 },
        @{ key="Court of the Wild Hunt";     label="Court of the Wild Hunt";              areaDid=0x70034BA0; zoneType="Hub";        parentHub="The Feywild";           regGrp="Oerth & Feywild";             isSky=$false; forceCavern=$false; maxPx=2600 },
        # Domains of Dread
        @{ key="Blood on the Vine Tavern";   label="Blood on the Vine Tavern (Barovia)";  areaDid=0x7002ECE3; zoneType="Hub";        parentHub="Barovia";               regGrp="Domains of Dread";            isSky=$false; forceCavern=$true;  maxPx=2000 },
        @{ key="Blue Water Inn";             label="Blue Water Inn (Vallaki)";            areaDid=0x7002ECE2; zoneType="Hub";        parentHub="Barovia";               regGrp="Domains of Dread";            isSky=$false; forceCavern=$true;  maxPx=2200 },
        @{ key="van Richten's Tower";        label="van Richten's Tower (Barovia)";       areaDid=0x7002ECE1; zoneType="Hub";        parentHub="Barovia";               regGrp="Domains of Dread";            isSky=$false; forceCavern=$true;  maxPx=2200 },
        @{ key="Lamordia";                   label="Lamordia (Wilderness)";               areaDid=0x7003C4E1; zoneType="Wilderness"; parentHub="Ludendorf City Hall";   regGrp="Domains of Dread";            isSky=$false; forceCavern=$false; maxPx=3800 },
        @{ key="Ludendorf City Hall";        label="Ludendorf City Hall (Lamordia Hub)";  areaDid=0x7003CA05; zoneType="Hub";        parentHub="Lamordia";              regGrp="Domains of Dread";            isSky=$false; forceCavern=$true;  maxPx=2600 },
        # Forgotten Realms
        @{ key="Hall of Heroes (FR)";        label="Hall of Heroes (Forgotten Realms)";   areaDid=0x70023AFE; zoneType="Hub";        parentHub="Eveningstar";           regGrp="Forgotten Realms";            isSky=$false; forceCavern=$true;  maxPx=2600 },
        @{ key="Eveningstar Cavern";         label="Eveningstar Cavern";                  areaDid=0x7001AFB4; zoneType="Hub";        parentHub="Eveningstar";           regGrp="Forgotten Realms";            isSky=$false; forceCavern=$true;  maxPx=2600 },
        @{ key="The High Road";              label="The High Road of Shadows";            areaDid=0x7001C775; zoneType="Wilderness"; parentHub="Eveningstar";           regGrp="Forgotten Realms";            isSky=$false; forceCavern=$false; maxPx=3600 },
        @{ key="Wheloon";                    label="Wheloon Docks";                       areaDid=0x70020505; zoneType="Hub";        parentHub="Eveningstar";           regGrp="Forgotten Realms";            isSky=$false; forceCavern=$false; maxPx=2400 },
        @{ key="Wheloon Prison";             label="Wheloon Prison";                      areaDid=0x7001E89D; zoneType="Wilderness"; parentHub="Wheloon";               regGrp="Forgotten Realms";            isSky=$false; forceCavern=$false; maxPx=3400 },
        @{ key="Storm Horns";                label="The Storm Horns";                     areaDid=0x7001F0CA; zoneType="Wilderness"; parentHub="Eveningstar";           regGrp="Forgotten Realms";            isSky=$false; forceCavern=$false; maxPx=4096 },
        @{ key="The Thunder Peaks";          label="The Thunder Peaks";                   areaDid=0x70024E55; zoneType="Hub";        parentHub="Eveningstar";           regGrp="Forgotten Realms";            isSky=$false; forceCavern=$false; maxPx=2600 },
        @{ key="Thunderholme";               label="The Ruins of Thunderholme";           areaDid=0x700245DA; zoneType="Wilderness"; parentHub="The Thunder Peaks";     regGrp="Forgotten Realms";            isSky=$false; forceCavern=$true;  maxPx=3072 },
        @{ key="Myth Drannor";               label="Outskirts of Myth Drannor";           areaDid=0x7003AF49; zoneType="Hub";        parentHub="Eveningstar";           regGrp="Forgotten Realms";            isSky=$false; forceCavern=$false; maxPx=2800 },
        @{ key="Ruins of Myth Drannor";      label="Ruins of Myth Drannor";               areaDid=0x7003AF37; zoneType="Wilderness"; parentHub="Myth Drannor";          regGrp="Forgotten Realms";            isSky=$false; forceCavern=$false; maxPx=4096 },
        @{ key="Tethyamar";                  label="Tethyamar Mining Outpost";            areaDid=0x7002E8D9; zoneType="Hub";        parentHub="Eveningstar";           regGrp="Forgotten Realms";            isSky=$false; forceCavern=$true;  maxPx=2600 },
        # Underdark & Planar
        @{ key="The Underdark";              label="The Underdark";                       areaDid=0x70018333; zoneType="Wilderness"; parentHub="Eveningstar Cavern";    regGrp="Underdark & Planar";          isSky=$false; forceCavern=$false; maxPx=4096 },
        @{ key="Sschindylryn";               label="Sschindylryn";                        areaDid=0x7001ADEF; zoneType="Wilderness"; parentHub="The Underdark";         regGrp="Underdark & Planar";          isSky=$false; forceCavern=$false; maxPx=4096 },
        @{ key="The Demonweb";               label="The Demonweb";                        areaDid=0x70018326; zoneType="Wilderness"; parentHub="Eveningstar Cavern";    regGrp="Underdark & Planar";          isSky=$false; forceCavern=$true;  maxPx=3072 },
        @{ key="Gravenhollow";               label="Gravenhollow (Darklake Library Hub)"; areaDid=0x7003E605; zoneType="Hub";        parentHub="The Darklake";          regGrp="Underdark & Planar";          isSky=$false; forceCavern=$true;  maxPx=2600 },
        @{ key="The Darklake";               label="The Darklake";                        areaDid=0x7003ED4D; zoneType="Wilderness"; parentHub="Gravenhollow";          regGrp="Underdark & Planar";          isSky=$false; forceCavern=$false; maxPx=3600 },
        @{ key="The Portable Hole";          label="The Portable Hole";                   areaDid=0x7000602A; zoneType="Hub";        parentHub="Marketplace";           regGrp="Underdark & Planar";          isSky=$false; forceCavern=$true;  maxPx=2400 },
        @{ key="Hut from Beyond";            label="The Hut from Beyond";                 areaDid=0x70035149; zoneType="Hub";        parentHub="Harbor";                regGrp="Underdark & Planar";          isSky=$false; forceCavern=$true;  maxPx=2000 }
    )

    $selectedSpecs = @()
    if ($Batch -eq "Tier2") { $selectedSpecs = $tier2Specs }
    elseif ($Batch -eq "Unmapped") { $selectedSpecs = $unmappedSpecs }
    else { $selectedSpecs = $tier2Specs + $unmappedSpecs }

    $onlyList = if ($Only) { @($Only -split ',' | ForEach-Object { $_.Trim().ToLowerInvariant() } | Where-Object { $_ }) } else { @() }
    $mapsDir   = Join-Path $repoRoot "Images\Maps"
    $hubJsDir  = Join-Path $repoRoot "JavaScript\Map_Data\hubs"
    $csDir     = Join-Path $repoRoot "wiki_exports\contact_sheets"
    New-Item -ItemType Directory -Force -Path $mapsDir | Out-Null
    New-Item -ItemType Directory -Force -Path $hubJsDir | Out-Null
    New-Item -ItemType Directory -Force -Path $csDir | Out-Null

    $sheetImgs = New-Object System.Collections.ArrayList
    $sheetLbls = New-Object System.Collections.ArrayList
    $hubQaLog  = New-Object System.Collections.ArrayList

    foreach ($hs in $selectedSpecs) {
        $hk = [string]$hs.key
        $slug = Make-CleanSlug $hk
        if ($onlyList.Count -gt 0 -and ($onlyList -notcontains $slug) -and ($onlyList -notcontains $hk.ToLowerInvariant())) { continue }
        $chunkPath = Join-Path $hubJsDir ($slug + ".js")
        $oldHub = if (Test-Path $chunkPath) { Read-HubChunkPayload -ChunkPath $chunkPath } else { $null }
        if ($SkipExisting -and $oldHub -and [bool]$oldHub["hires_3d"]) {
            Write-Host ("  [SKIP] {0} (already hires_3d)" -f $hk)
            continue
        }

        $areaDid = [uint32]$hs.areaDid
        if (-not $areasByDid70.ContainsKey($areaDid)) {
            Write-Warning ("  MISSING Area DID 0x{0:X8} for hub {1}" -f $areaDid, $hk)
            continue
        }
        $area = $areasByDid70[$areaDid]
        $core.AnalyzeAreaGeometry($area)
        $reg = $area.Region
        if ($reg -lt 1 -or $reg -gt 4) { Write-Warning ("  SKIP invalid region for {0}" -f $hk); continue }

        $imgFile = $slug + "_3d_ortho.webp"
        $imgRel  = "Images/Maps/" + $imgFile
        $outWebp = Join-Path $mapsDir $imgFile
        $tmpPng  = Join-Path $csDir ("hub_" + $slug + ".png")
        $useCavern = [bool]$hs.forceCavern -or ($area.TotalEnvCells -gt 15 -and $area.Landblocks.Count -le 2 -and $area.TerrainBlockCount -eq 0)

        $W = 0; $H = 0; $calAx = 1.0; $calBx = 0.0; $calAy = -1.0; $calBy = 0.0
        $ngObj = $null; $freshPins = @(); $zRangeLbl = ""; $qaWarns = @()
        $origW = 0; $origH = 0

        if ($useCavern) {
            $blkDids = New-Object System.Collections.Generic.List[uint32]
            if ($area.BestInteriorBlockDid -ne 0) {
                $blkDids.Add($area.BestInteriorBlockDid)
            } else {
                foreach ($pk in $area.Landblocks) {
                    $ed = [uint32]([uint64]0x80200000L -bor [uint64]$pk)
                    if (-not $blkDids.Contains($ed)) { $blkDids.Add($ed); break }
                }
            }
            $ispec = New-Object InteriorRenderSpec -Property @{
                Key = $hk; Label = $hk; Slug = $slug; AreaName = $area.Name;
                Region = $reg; AreaDid70 = $areaDid; BlockDids = $blkDids.ToArray();
                IsHubMode = $true; MaxSidePx = [int]$hs.maxPx; TargetPxPerM = 5.0;
                OutPngDir = $csDir; OutBasePngPath = $tmpPng
            }
            $ires = $core.RenderInteriorZone($ispec)
            if (-not (Test-Path $tmpPng)) { Write-Warning ("  FAILED cavern hub {0} (0 EnvCells)" -f $hk); continue }
            $W = $ires.Width; $H = $ires.Height; $origW = $ires.PixelW; $origH = $ires.PixelH
            $calAx = $ires.Ax; $calBx = $ires.BxC; $calAy = $ires.Ay; $calBy = $ires.ByC
            $zRangeLbl = ("{0:F0}m .. {1:F0}m" -f $ires.ZMin, $ires.ZMax)
            $freshPins = @($ires.HubPins)
            $qaWarns   = @($ires.QaWarnings)
            $ngObj = [ordered]@{
                cellSize = $ires.CellSize; cols = $ires.Cols; rows = $ires.Rows;
                zBase = $ires.ZBase; zStep = $ires.ZStep; is3D = $true;
                grid = @($ires.GridRows); zGrid = @($ires.ZRows)
            }
            Convert-PngToWebP -PngPath $tmpPng -WebpPath $outWebp -Quality 84 -MaxSizeKB 2400 -FallbackMaxSide 2400 -KeepPng:$ContactSheet
        } else {
            $canopy = if ($hs.ContainsKey("canopy")) { [double]$hs.canopy } else { 3.4 }
            $hasBoxOv = ($hs.ContainsKey("bx0") -and $hs.ContainsKey("bx1") -and $hs.ContainsKey("by0") -and $hs.ContainsKey("by1"))
            $ospec = New-Object OutdoorRenderSpec -Property @{
                Key = $hk; Label = $hk; Slug = $slug;
                ZoneType = if ($oldHub -and $oldHub["zone_Type"]) { [string]$oldHub["zone_Type"] } elseif ($hs.ContainsKey("zoneType")) { [string]$hs.zoneType } else { "Wilderness" };
                Region = $reg; AreaDid70 = $areaDid;
                Bx0 = if ($hasBoxOv) { [int]$hs.bx0 } else { $area.MinBx };
                Bx1 = if ($hasBoxOv) { [int]$hs.bx1 } else { $area.MaxBx };
                By0 = if ($hasBoxOv) { [int]$hs.by0 } else { $area.MinBy };
                By1 = if ($hasBoxOv) { [int]$hs.by1 } else { $area.MaxBy };
                AllowedLandblocks = if ($hasBoxOv) { $null } else { $area.Landblocks.ToArray() };
                WaterZ = if ($hs.ContainsKey("waterZ")) { [double]$hs.waterZ } else { [double]::NaN };
                MinTerrainZ = if ($hs.ContainsKey("minTerrainZ")) { [double]$hs.minTerrainZ } else { -200.0 };
                MinEntityZ = if ($hs.ContainsKey("minEntityZ")) { [double]$hs.minEntityZ } else { -200.0 };
                MaxEntityZ = if ($hs.ContainsKey("maxEntityZ")) { [double]$hs.maxEntityZ } else { 1400.0 };
                IsSkyHub = [bool]$hs.isSky; MaxSidePx = [int]$hs.maxPx; TargetPxPerM = 5.0;
                NavCellPxOverride = if ($hs.ContainsKey("navCellPx")) { [int]$hs.navCellPx } else { 0 };
                MaxDeckAboveTerrain = if ($hs.ContainsKey("maxDeckAboveTerrain")) { [double]$hs.maxDeckAboveTerrain } else { 45.0 };
                CanopyCutAboveGround = $canopy; AutoCropToPlayable = if ($hs.ContainsKey("autoCrop")) { [bool]$hs.autoCrop } else { $true };
                OutPngPath = $tmpPng
            }
            $ores = $core.RenderOutdoorZone($ospec)
            if (-not (Test-Path $tmpPng)) { Write-Warning ("  FAILED outdoor hub {0}" -f $hk); continue }
            $W = $ores.Width; $H = $ores.Height; $origW = $ores.OrigW; $origH = $ores.OrigH
            $calAx = $ores.Ax; $calBx = $ores.BxC; $calAy = $ores.Ay; $calBy = $ores.ByC
            $zRangeLbl = ("{0:F0}m .. {1:F0}m" -f $ores.MinZ, $ores.MaxZ)
            $freshPins = @($ores.Pins)
            $qaWarns   = @($ores.QaWarnings)
            $rleGrid = @($ores.GridRows | ForEach-Object { Compress-GridRowRLE $_ })
            $rleZ    = @($ores.ZRows    | ForEach-Object { Compress-ZRowRLE $_ })
            $ngObj = [ordered]@{
                cellSize = $ores.CellSize; cols = $ores.Cols; rows = $ores.Rows;
                zBase = $ores.ZBase; zStep = $ores.ZStep; is3D = $true;
                grid = $rleGrid; zGrid = $rleZ
            }
            if ($ores.ZTopRows -and $ores.ZTopRows.Count -gt 0 -and ($ores.ZTopRows | Where-Object { $_ -and $_ -match '[^ .]' }).Count -gt 0) {
                $ngObj["zTopGrid"] = @($ores.ZTopRows | ForEach-Object { Compress-ZRowRLE $_ })
            }
            Convert-PngToWebP -PngPath $tmpPng -WebpPath $outWebp -Quality 82 -MaxSizeKB 2600 -FallbackMaxSide 2400 -KeepPng:$ContactSheet
        }

        # Index freshly extracted .dat pins by normalized name
        $freshByNorm = @{}
        foreach ($fp in $freshPins) {
            $fl = Sanitize-PublicLabel $fp.Name ""
            if (-not $fl) { continue }
            $fn = Normalize-DdoName $fl
            if ($fn -and -not $freshByNorm.ContainsKey($fn)) {
                $freshByNorm[$fn] = $fp
            }
        }

        # Helper to re-project old (u,v) via old calibration -> world (mx,my) -> new (u,v)
        $reprojectOldPin = {
            param($oldPin, [string]$matchName)
            $mn = Normalize-DdoName $matchName
            if ($mn -and $freshByNorm.ContainsKey($mn)) {
                $fp = $freshByNorm[$mn]
                if ($fp.U -ge 4 -and $fp.U -le ($W - 4) -and $fp.V -ge 4 -and $fp.V -le ($H - 4)) {
                    return @{ u = [Math]::Round($fp.U, 1); v = [Math]::Round($fp.V, 1); oz = [Math]::Round($fp.Mz, 1) }
                }
            }
            if ($oldHub -and $oldHub.ContainsKey("calibration") -and $oldHub["calibration"] -and [Math]::Abs($calAx) -gt 1e-6 -and [Math]::Abs($calAy) -gt 1e-6) {
                $oc = $oldHub["calibration"]
                $ocx = if ($oldHub.ContainsKey("crop_X")) { [double]$oldHub["crop_X"] } else { 0.0 }
                $ocy = if ($oldHub.ContainsKey("crop_Y")) { [double]$oldHub["crop_Y"] } else { 0.0 }
                $mx = [double]$oc["ax"] * ([double]$oldPin["u"] + $ocx) + [double]$oc["bx"]
                $my = [double]$oc["ay"] * ([double]$oldPin["v"] + $ocy) + [double]$oc["by"]
                $nu = [Math]::Max(10.0, [Math]::Min($W - 10.0, ($mx - $calBx) / $calAx))
                $nv = [Math]::Max(10.0, [Math]::Min($H - 10.0, ($my - $calBy) / $calAy))
                $noz = if ($oldPin.ContainsKey("oz") -and $null -ne $oldPin["oz"]) { [Math]::Round([double]$oldPin["oz"], 1) } else { $null }
                return @{ u = [Math]::Round($nu, 1); v = [Math]::Round($nv, 1); oz = $noz }
            }
            return @{ u = [Math]::Round($W * 0.5, 1); v = [Math]::Round($H * 0.5, 1); oz = $null }
        }

        $portalsOut = New-Object System.Collections.ArrayList
        $questsOut  = New-Object System.Collections.ArrayList
        $poisOut    = New-Object System.Collections.ArrayList
        $seenQuestN = New-Object 'System.Collections.Generic.HashSet[string]'
        $seenPoiN   = New-Object 'System.Collections.Generic.HashSet[string]'
        $seenPortK  = New-Object 'System.Collections.Generic.HashSet[string]'

        # Curated world-coordinate overrides for portals with no 0x0E map pin in .dat (e.g. verified 0x01 telepad!)
        $curatedPortalWorldOverrides = @{
            "Devil Battlefield|Shavarath (Amrath)" = @{ wx = 22222.2; wy = 3457.5; wz = 167.8; label = "Portal to Amrath (Shavarath)" }
            "The Cogs|Sharn" = @{ wx = 30012.0; wy = 15983.9; wz = 166.2; label = "Return to Sharn (Upper Cogs Lift)" }
        }
        # Curated removal of bogus legacy portal keys when upgrading an existing hub
        $curatedPortalRemoveKeys = @{
            "Sharn Cliffside Docks" = @("__Entry__")
        }
        # Curated verified .dat portals to inject even when upgrading an existing hub (idempotent by key)
        $curatedPortalWorldAdditions = @{
            "Sharn Cliffside Docks" = @(
                @{ key = "Sharn";        wx = 31004.69; wy = 37620.03; wz = 66.81; kind = "hub";        label = "Cliffside Lift to Sharn Clifftop"; default_Arrival = $true }
                @{ key = "Harbor";       wx = 30991.25; wy = 37587.66; wz = 66.85; kind = "airship";    label = "Airship Passage to Stormreach Harbor" }
                @{ key = "__Teleport__"; wx = 30991.32; wy = 37587.72; wz = 66.85; kind = "teleporter"; label = "Sharn Boarding Pass (Lower Docks)" }
            )
            "The Cogs" = @(
                @{ key = "Alcorin's Forge"; wx = 30144.3; wy = 15838.5; wz = 169.5; kind = "hub"; label = "Alcorin's Forge (Raid Staging)" }
            )
        }
        # Curated verified .dat quests sharing an elevator/lift portal (with readable disp_U/disp_V fan-out)
        $curatedQuestWorldAdditions = @{
            "Sharn Cliffside Docks" = @(
                @{ name = "The Underlane Assignment"; wx = 31036.9; wy = 37514.1; wz = 67.9; kind = "door"; du = -18.0; dv = -16.0 }
                @{ name = "Members Only";             wx = 31036.9; wy = 37514.1; wz = 67.9; kind = "door"; du =  18.0; dv = -16.0 }
                @{ name = "Safety in Numbers";        wx = 31036.9; wy = 37514.1; wz = 67.9; kind = "door"; du = -18.0; dv =  16.0 }
                @{ name = "The Offshore Account";     wx = 31036.9; wy = 37514.1; wz = 67.9; kind = "door"; du =  18.0; dv =  16.0 }
            )
        }
        $removeSet = New-Object 'System.Collections.Generic.HashSet[string]'
        if ($curatedPortalRemoveKeys.ContainsKey($hk)) {
            foreach ($rk in $curatedPortalRemoveKeys[$hk]) { [void]$removeSet.Add([string]$rk) }
        }
        $seenPortKeysExact = New-Object 'System.Collections.Generic.HashSet[string]'
        $curatedDefArr = $null

        # 1) If upgrading an existing Tier-2 hub, preserve all curated portals, quests & POIs first!
        if ($oldHub) {
            foreach ($op in @($oldHub["portals"])) {
                if (-not $op) { continue }
                $pKey = [string]$op["key"]
                if ($removeSet.Contains($pKey)) { continue }
                $lbl = Sanitize-PublicLabel ([string]$op["label"]) $pKey
                $ovKey = "$hk|$pKey"
                if ($curatedPortalWorldOverrides.ContainsKey($ovKey) -and [Math]::Abs($calAx) -gt 1e-6 -and [Math]::Abs($calAy) -gt 1e-6) {
                    $ov = $curatedPortalWorldOverrides[$ovKey]
                    $pt = @{
                        u = [Math]::Round([Math]::Max(10.0, [Math]::Min($W - 10.0, ($ov.wx - $calBx) / $calAx)), 1)
                        v = [Math]::Round([Math]::Max(10.0, [Math]::Min($H - 10.0, ($ov.wy - $calBy) / $calAy)), 1)
                        oz = [Math]::Round([double]$ov.wz, 1)
                    }
                    if ($ov.label) { $lbl = $ov.label }
                } else {
                    $pt  = & $reprojectOldPin $op $lbl
                }
                $pRec = [ordered]@{ key = $pKey; label = $lbl; u = $pt.u; v = $pt.v; kind = if ($op["kind"]) { [string]$op["kind"] } else { "hub" } }
                if ($null -ne $pt.oz) { $pRec["oz"] = $pt.oz }
                if ($op.ContainsKey("arrival_Only") -and [bool]$op["arrival_Only"]) { $pRec["arrival_Only"] = $true }
                [void]$portalsOut.Add($pRec)
                [void]$seenPortK.Add((Normalize-DdoName $lbl))
                [void]$seenPortKeysExact.Add($pKey)
            }
            foreach ($oq in @($oldHub["quests"])) {
                if (-not $oq) { continue }
                $qName = Sanitize-PublicLabel ([string]$oq["name"]) ""
                if (-not $qName) { continue }
                $pt = & $reprojectOldPin $oq $qName
                $qRec = [ordered]@{ name = $qName; u = $pt.u; v = $pt.v; disp_U = $pt.u; disp_V = $pt.v; kind = if ($oq["kind"]) { [string]$oq["kind"] } else { "door" } }
                if ($null -ne $pt.oz) { $qRec["oz"] = $pt.oz }
                if ($oq.ContainsKey("door_Min") -and $null -ne $oq["door_Min"]) { $qRec["door_Min"] = $oq["door_Min"] }
                [void]$questsOut.Add($qRec)
                [void]$seenQuestN.Add((Normalize-DdoName $qName))
            }
            foreach ($oi in @($oldHub["pois"])) {
                if (-not $oi) { continue }
                $iName = Sanitize-PublicLabel ([string]$oi["name"]) ""
                if (-not $iName) { continue }
                $pt = & $reprojectOldPin $oi $iName
                $iNorm = Normalize-DdoName $iName
                $iPoiKey = $iNorm + "|" + [int][Math]::Round($pt.u / 25) + "|" + [int][Math]::Round($pt.v / 25)
                if ($seenPoiN.Add($iPoiKey)) {
                    $iRec = [ordered]@{ name = $iName; category = [string]$oi["category"]; u = $pt.u; v = $pt.v; r = 10; detail = Sanitize-PublicLabel ([string]$oi["detail"]) $iName }
                    [void]$poisOut.Add($iRec)
                }
            }
        }

        # 1B) Inject curated verified .dat portals & shared-lift quests (idempotent)
        if ([Math]::Abs($calAx) -gt 1e-6 -and [Math]::Abs($calAy) -gt 1e-6) {
            if ($curatedPortalWorldAdditions.ContainsKey($hk)) {
                foreach ($pa in $curatedPortalWorldAdditions[$hk]) {
                    if ($pa.ContainsKey("default_Arrival") -and [bool]$pa.default_Arrival) { $curatedDefArr = [string]$pa.key }
                    if ($seenPortKeysExact.Contains([string]$pa.key)) { continue }
                    $pu = [Math]::Round([Math]::Max(10.0, [Math]::Min($W - 10.0, ($pa.wx - $calBx) / $calAx)), 1)
                    $pv = [Math]::Round([Math]::Max(10.0, [Math]::Min($H - 10.0, ($pa.wy - $calBy) / $calAy)), 1)
                    $pz = [Math]::Round([double]$pa.wz, 1)
                    $pRec = [ordered]@{ key = [string]$pa.key; label = [string]$pa.label; u = $pu; v = $pv; oz = $pz; kind = [string]$pa.kind }
                    [void]$portalsOut.Add($pRec)
                    [void]$seenPortK.Add((Normalize-DdoName ([string]$pa.label)))
                    [void]$seenPortKeysExact.Add([string]$pa.key)
                }
            }
            if ($curatedQuestWorldAdditions.ContainsKey($hk)) {
                foreach ($qa in $curatedQuestWorldAdditions[$hk]) {
                    $qNorm = Normalize-DdoName ([string]$qa.name)
                    if (-not $seenQuestN.Add($qNorm)) { continue }
                    $qu = [Math]::Round([Math]::Max(10.0, [Math]::Min($W - 10.0, ($qa.wx - $calBx) / $calAx)), 1)
                    $qv = [Math]::Round([Math]::Max(10.0, [Math]::Min($H - 10.0, ($qa.wy - $calBy) / $calAy)), 1)
                    $du = if ($qa.ContainsKey("du")) { [double]$qa.du } else { 0.0 }
                    $dv = if ($qa.ContainsKey("dv")) { [double]$qa.dv } else { 0.0 }
                    $qRec = [ordered]@{
                        name = [string]$qa.name; u = $qu; v = $qv;
                        disp_U = [Math]::Round([Math]::Max(10.0, [Math]::Min($W - 10.0, $qu + $du)), 1);
                        disp_V = [Math]::Round([Math]::Max(10.0, [Math]::Min($H - 10.0, $qv + $dv)), 1);
                        oz = [Math]::Round([double]$qa.wz, 1); kind = [string]$qa.kind
                    }
                    [void]$questsOut.Add($qRec)
                }
            }
        }

        # 2) Harvest fresh .dat pins (adds newly discovered quests, portals & Town POIs like Feywild/Saltmarsh taverns/vendors!)
        foreach ($fp in $freshPins) {
            if ($fp.U -lt 4 -or $fp.U -gt ($W - 4) -or $fp.V -lt 4 -or $fp.V -gt ($H - 4)) { continue }
            $lbl = Sanitize-PublicLabel $fp.Name ""
            if (-not $lbl -or $lbl.Length -lt 2) { continue }
            $nn = Normalize-DdoName $lbl
            if (-not $nn) { continue }
            $uR = [Math]::Round($fp.U, 1); $vR = [Math]::Round($fp.V, 1); $zR = [Math]::Round($fp.Mz, 1)

            # Match playable quest from JSON_Table.js?
            if ($jtQuestByNorm.ContainsKey($nn)) {
                if ($seenQuestN.Add($nn)) {
                    $qReal = $jtQuestByNorm[$nn]
                    $qKind = if ($jtQuestTypeByNorm[$nn] -eq "Raid") { "raid" } else { "door" }
                    [void]$questsOut.Add([ordered]@{ name = $qReal; u = $uR; v = $vR; disp_U = $uR; disp_V = $vR; oz = $zR; kind = $qKind })
                }
                continue
            }
            # Match POI category?
            $poiCat = Classify-HubPoiCategory $lbl
            if ($poiCat) {
                $poiKey = $nn + "|" + [int][Math]::Round($uR / 25) + "|" + [int][Math]::Round($vR / 25)
                if ($seenPoiN.Add($poiKey)) {
                    [void]$poisOut.Add([ordered]@{ name = $lbl; category = $poiCat; u = $uR; v = $vR; r = 10; detail = "$lbl ($poiCat)" })
                }
                continue
            }
            # Match Portal / Zone Exit (only for unmapped hubs or genuinely new portals)?
            if (-not $oldHub) {
                $tKey = Resolve-PortalTargetKey -Label $lbl -CurrentHubKey $hk
                if ($tKey -or ($lbl -match '(?i)\b(exit|entrance|portal|gate|way to|return to|farshifter|teleporter|airship|dock|ferry|boat|ship|caravan)\b')) {
                    $pkKey = if ($tKey) { $tKey } else { $lbl }
                    $pkNorm = Normalize-DdoName $lbl
                    if ($seenPortK.Add($pkNorm)) {
                        $pKind = if ($pkKey -eq "__Guild_Airship__") { "airship" } elseif ($pkKey -eq "__Teleporter__") { "teleporter" } elseif ($lbl -match '(?i)wilderness|forest|hills|sands|vale|cove|isle|gorge|fens|heights|orchard|horns|road|underdark|darklake|barovia|lamordia|feywild|saltmarsh|battlefield|subterrane|waterworks|tunnels') { "wilderness" } else { "hub" }
                        [void]$portalsOut.Add([ordered]@{ key = $pkKey; label = $lbl; u = $uR; v = $vR; oz = $zR; kind = $pKind })
                    }
                    continue
                }
                # Remaining interesting landmarks in unmapped hubs
                if ($poisOut.Count -lt 22 -and $seenPoiN.Add($nn)) {
                    [void]$poisOut.Add([ordered]@{ name = $lbl; category = "Landmark"; u = $uR; v = $vR; r = 9; detail = "$lbl (Landmark)" })
                }
            }
        }

        # Guarantee at least one arrival portal
        $defArr = if ($curatedDefArr) { $curatedDefArr } elseif ($oldHub -and $oldHub["default_Arrival"] -and -not $removeSet.Contains([string]$oldHub["default_Arrival"])) { [string]$oldHub["default_Arrival"] } elseif ($portalsOut.Count -gt 0) { [string]$portalsOut[0]["key"] } else { "__Entry__" }
        if ($portalsOut.Count -eq 0) {
            # Find first walkable grid cell near center
            $au = [Math]::Round($W * 0.5, 1); $av = [Math]::Round($H * 0.5, 1)
            $gRows = @($ngObj["grid"])
            if ($gRows.Count -gt 0) {
                $bestD = 1e18; $cR = $gRows.Count * 0.5; $cC = ([string]$gRows[0]).Length * 0.5
                for ($gy = 0; $gy -lt $gRows.Count; $gy++) {
                    $ln = [string]$gRows[$gy]
                    for ($gx = 0; $gx -lt $ln.Length; $gx++) {
                        if ($ln[$gx] -ne '.' -and $ln[$gx] -ne '#') {
                            $d = ($gx - $cC)*($gx - $cC) + ($gy - $cR)*($gy - $cR)
                            if ($d -lt $bestD) { $bestD = $d; $au = [Math]::Round(($gx + 0.5) * $ngObj["cellSize"], 1); $av = [Math]::Round(($gy + 0.5) * $ngObj["cellSize"], 1) }
                        }
                    }
                }
            }
            $entryLbl = if ($hs.ContainsKey("parentHub") -and $hs.parentHub) { "Arrival from $($hs.parentHub)" } else { "Arrival / Entry Point" }
            $entryKey = if ($hs.ContainsKey("parentHub") -and $hs.parentHub) { [string]$hs.parentHub } else { "__Entry__" }
            $defArr = $entryKey
            [void]$portalsOut.Add([ordered]@{ key = $entryKey; label = $entryLbl; u = $au; v = $av; kind = "hub" })
        }

        $zTypeOut  = if ($oldHub -and $oldHub["zone_Type"]) { [string]$oldHub["zone_Type"] } elseif ($hs.ContainsKey("zoneType")) { [string]$hs.zoneType } else { "Wilderness" }
        $pHubOut   = if ($oldHub -and $oldHub.ContainsKey("parent_Hub")) { [string]$oldHub["parent_Hub"] } elseif ($hs.ContainsKey("parentHub")) { [string]$hs.parentHub } else { "" }
        $regGrpOut = if ($oldHub -and $oldHub["region_Group"]) { [string]$oldHub["region_Group"] } elseif ($hs.ContainsKey("regGrp")) { [string]$hs.regGrp } else { "Eberron Hubs & Wildernesses" }
        $lblOut    = if ($oldHub -and $oldHub["label"]) { Sanitize-PublicLabel ([string]$oldHub["label"]) $hk } elseif ($hs.ContainsKey("label")) { [string]$hs.label } else { $hk }
        $mountsOk  = if ($oldHub -and $oldHub.ContainsKey("mounts_Allowed")) { [bool]$oldHub["mounts_Allowed"] } else { (-not $useCavern) }

        # Remove superseded legacy t2_*.webp file if upgrading Tier-2!
        if ($oldHub -and $oldHub["image"] -and ([string]$oldHub["image"]) -ne $imgRel -and ([string]$oldHub["image"]) -like "Images/Maps/t2_*") {
            $oldImgAbs = Join-Path $repoRoot (([string]$oldHub["image"]) -replace '/', '\')
            if (Test-Path $oldImgAbs) { Remove-Item -Force $oldImgAbs }
        }

        $hubPayload = [ordered]@{
            key = $hk
            label = $lblOut
            zone_Type = $zTypeOut
            parent_Hub = $pHubOut
            region_Group = $regGrpOut
            image = $imgRel
            width = $W
            height = $H
            meters_Per_Px = [Math]::Round([Math]::Abs($calAx), 4)
            mounts_Allowed = $mountsOk
            default_Arrival = $defArr
            z_Range_Label = $zRangeLbl
            attribution = "Map (c) Standing Stone Games - Orthographic Terrain Map & Pins"
            calibration = [ordered]@{ ax = $calAx; bx = $calBx; ay = $calAy; by = $calBy }
            navGrid = $ngObj
            portals = @($portalsOut)
            pois = @($poisOut)
            quests = @($questsOut)
            hires_3d = $true
        }

        $chunkJs = "/* On-demand 3D Hub Map Chunk: $hk */`r`nif(typeof __ddoRegisterHubMapChunk === `"function`") { __ddoRegisterHubMapChunk(" + $ser.Serialize($hk) + ", " + $ser.Serialize($hubPayload) + "); }`r`n"
        [IO.File]::WriteAllText($chunkPath, $chunkJs, $utf8NoBom)

        $wKb = [Math]::Round((Get-Item $outWebp).Length / 1KB, 1)
        $kindTag = if ($useCavern) { "CAVERN" } elseif ($hs.isSky) { "SKYHUB" } else { "OUTDR" }
        $warnStr = if ($qaWarns.Count -gt 0) { $qaWarns -join ';' } else { "OK" }
        Write-Host ("  [{0,-6}] {1,-30} | R{2} {3,4}x{4,-4} | P={5,2} Q={6,2} POI={7,2} | {8,6} KB | {9}" -f $kindTag, $hk, $reg, $origW, $origH, $portalsOut.Count, $questsOut.Count, $poisOut.Count, $wKb, $warnStr)
        [void]$hubQaLog.Add([ordered]@{ hub=$hk; slug=$slug; kind=$kindTag; region=$reg; px="${origW}x${origH}"; portals=$portalsOut.Count; quests=$questsOut.Count; pois=$poisOut.Count; webpKb=$wKb; warnings=@($qaWarns) })
        if ($ContactSheet -and (Test-Path $tmpPng)) {
            [void]$sheetImgs.Add($tmpPng)
            [void]$sheetLbls.Add(("{0} | {1} R{2} {3}x{4} ({5} KB, P={6} Q={7})" -f $hk, $kindTag, $reg, $origW, $origH, $wKb, $portalsOut.Count, $questsOut.Count))
        }
        $core.ClearAssetCaches()
    }

    Rebuild-HubMapManifest
    $qaOutPath = Join-Path $repoRoot ("wiki_exports\hub_rollout_qa_{0}.json" -f $Batch.ToLowerInvariant())
    [IO.File]::WriteAllText($qaOutPath, (ConvertTo-Json -InputObject @($hubQaLog) -Depth 8), $utf8NoBom)
    if ($ContactSheet -and $sheetImgs.Count -gt 0) {
        $sheets = Build-PaginatedContactSheets -ImagePaths @($sheetImgs) -Labels @($sheetLbls) -OutDir $csDir -Prefix ("hubs_" + $Batch.ToLowerInvariant()) -PerSheet 12 -Cols 3 -ThumbW 600 -ThumbH 460
        Write-Host ("Generated {0} Hub Contact Sheet(s): {1}" -f $sheets.Count, ($sheets -join ", "))
        # Clean up temporary per-hub PNGs now that WebPs + Contact Sheets are saved
        foreach ($tp in $sheetImgs) { if (Test-Path $tp) { Remove-Item -Force $tp } }
    }
    return
}

# ============================================================================
# MODE: Quests (Phase 4 Batched Full Sweep Across All 599 Playable Quests)
# ============================================================================
if ($Mode -eq "Quests") {
    Write-Host ("=== MODE: Quests (Batch={0}, Only={1}, SkipExisting={2}) ===" -f $Batch, $Only, $SkipExisting)
    $auditPath = Join-Path $repoRoot "wiki_exports\map_coverage_audit.json"
    if (-not (Test-Path $auditPath)) { throw "Run -Mode Audit first!" }
    $audit  = [IO.File]::ReadAllText($auditPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
    $jtRows = Read-JsonTableRows
    $jtByName = @{}
    foreach ($r in $jtRows) {
        $qn = [string]$r["adventure_Name"]
        if (-not $qn) { continue }
        if (-not $jtByName.ContainsKey($qn) -or [string]$r["adventure_Tier"] -eq "Heroic") { $jtByName[$qn] = $r }
    }
    $patchPath = Join-Path $repoRoot "Scripts\quest_patches.json"
    $patchRoot = if (Test-Path $patchPath) { $ser.DeserializeObject([IO.File]::ReadAllText($patchPath, [Text.Encoding]::UTF8)) } else { @{} }
    $patchMap  = if ($patchRoot.ContainsKey("patches") -and $patchRoot["patches"]) { $patchRoot["patches"] } else { @{} }
    $areasByDid70 = $core.BuildFullAreaLandblockIndex()
    $maps78 = $core.ReadAllGameMapConfigs78()
    $progIndex = $core.BuildQuestProgressionIndex()
    Write-Host ("  Loaded 0x79 Progression Index ({0} keys)" -f $progIndex.Count)

    # Load clean human-readable objective_1..N from wiki_exports/master_quests.json & Lock DCs from traps_and_locks.json
    $wikiObjByQuest = @{}
    $mqPath = Join-Path $repoRoot "wiki_exports\master_quests.json"
    if (Test-Path $mqPath) {
        $mqRaw = $ser.DeserializeObject([IO.File]::ReadAllText($mqPath, [Text.Encoding]::UTF8))
        foreach ($pg in @($mqRaw["pages"])) {
            $pt = [string]$pg["title"]; $pc = [string]$pg["content"]
            if (-not $pt -or -not $pc) { continue }
            $ms = [regex]::Matches($pc, '\|\s*objective_(\d+)\s*=\s*([^\r\n]+)')
            if ($ms.Count -eq 0) { continue }
            $olist = @{}
            foreach ($m in $ms) {
                $oi = [int]$m.Groups[1].Value
                $ov = $m.Groups[2].Value -replace '\[\[[^|\]]+\|([^\]]+)\]\]', '$1' -replace '\[\[([^\]]+)\]\]', '$1' -replace "''+", '' -replace '<[^>]+>', ''
                $ov = Sanitize-PublicLabel ($ov.Trim()) ""
                if ($ov) { $olist[$oi] = $ov }
            }
            if ($olist.Count -gt 0) {
                $maxI = ($olist.Keys | Measure-Object -Maximum).Maximum
                $arr = New-Object string[] $maxI
                for ($k = 1; $k -le $maxI; $k++) { $arr[$k - 1] = if ($olist.ContainsKey($k)) { $olist[$k] } else { "" } }
                $nk = [DdoMapCoreEngine]::NormalizeQuestKey($pt)
                $wikiObjByQuest[$nk] = $arr
            }
        }
        Write-Host ("  Loaded Wiki Objective Titles ({0} quests)" -f $wikiObjByQuest.Count)
    }
    $wikiLocksByQuest = @{}
    $tlPath = Join-Path $repoRoot "wiki_exports\traps_and_locks.json"
    if (Test-Path $tlPath) {
        $tlRaw = $ser.DeserializeObject([IO.File]::ReadAllText($tlPath, [Text.Encoding]::UTF8))
        foreach ($pg in @($tlRaw["pages"])) {
            $wt = [string]$pg["wikitext"]
            if (-not $wt) { continue }
            $sects = [regex]::Split($wt, '(?m)^===\s*\[\[([^\]]+)\]\]\s*===')
            for ($si = 1; $si -lt $sects.Length - 1; $si += 2) {
                $qTitle = ($sects[$si] -replace '\|.*$', '').Trim()
                $qBody  = $sects[$si + 1]
                if ($qBody -match "'''Locks'''") {
                    $lkPart = $qBody.Substring($qBody.IndexOf("'''Locks'''"))
                    $dcs = New-Object 'System.Collections.Generic.HashSet[int]'
                    foreach ($dm in [regex]::Matches($lkPart, '(?i)(?:Normal|Hard|Elite)Range\s*=\s*(?:\?|\d+)\s*[-–]\s*(\d+)')) {
                        $dv = [int]$dm.Groups[1].Value
                        if ($dv -ge 4 -and $dv -le 120) { [void]$dcs.Add($dv) }
                    }
                    if ($dcs.Count -gt 0) {
                        $nk = [DdoMapCoreEngine]::NormalizeQuestKey($qTitle)
                        $wikiLocksByQuest[$nk] = @($dcs | Sort-Object)
                    }
                }
            }
        }
        Write-Host ("  Loaded Wiki Lock DCs ({0} quests)" -f $wikiLocksByQuest.Count)
    }

    $qImgDir = Join-Path $repoRoot "Images\Quest_Maps"
    $qJsDir  = Join-Path $repoRoot "JavaScript\Map_Data\quests"
    $csDir   = Join-Path $repoRoot "wiki_exports\contact_sheets"
    New-Item -ItemType Directory -Force -Path $qImgDir | Out-Null
    New-Item -ItemType Directory -Force -Path $qJsDir | Out-Null
    New-Item -ItemType Directory -Force -Path $csDir | Out-Null

    # Load all existing quest chunks into memory so incremental batches merge cleanly without wiping untouched quests!
    $chunksInMem = @{}
    $existingQuestObj = @{}
    foreach ($cf in (Get-ChildItem $qJsDir -Filter "*.js" | Sort-Object Name)) {
        $ct = [IO.File]::ReadAllText($cf.FullName, [Text.Encoding]::UTF8)
        $idx = $ct.IndexOf('__ddoRegisterQuestMapChunk(')
        if ($idx -lt 0) { continue }
        $j0 = $ct.IndexOf('{', $idx); $j1 = $ct.LastIndexOf(');')
        $slugC = [IO.Path]::GetFileNameWithoutExtension($cf.Name)
        $pl = $ser.DeserializeObject($ct.Substring($j0, $j1 - $j0))
        $chunksInMem[$slugC] = @{
            geometries = if ($pl.ContainsKey("geometries") -and $pl["geometries"]) { $pl["geometries"] } else { @{} }
            quests     = if ($pl.ContainsKey("quests") -and $pl["quests"]) { $pl["quests"] } else { @{} }
        }
        foreach ($qk in $chunksInMem[$slugC].quests.Keys) {
            $existingQuestObj[$qk] = @{ chunk = $slugC; data = $chunksInMem[$slugC].quests[$qk] }
        }
    }

    # Build canonical geom_Id per destArea across ALL 599 quests so shared-area quests always reuse 1 .webp!
    $geomByDestArea = @{}

    foreach ($qa in $audit.quests) {
        if ($qa.status -ne "OK" -or -not $qa.destArea) { continue }
        if (-not $geomByDestArea.ContainsKey($qa.destArea)) {
            # If any quest in this area already has a hires_3d geometry id, prefer its existing geom_Ref/id!
            $geomByDestArea[$qa.destArea] = $qa.slug
        }
        if ($existingQuestObj.ContainsKey($qa.quest) -and [bool]$existingQuestObj[$qa.quest].data["hires_3d"]) {
            $exQ = $existingQuestObj[$qa.quest].data
            $exG = if ($exQ.ContainsKey("geom_Ref") -and $exQ["geom_Ref"]) { [string]$exQ["geom_Ref"] } else { [string]$exQ["id"] }
            if ($exG) { $geomByDestArea[$qa.destArea] = $exG }
        }
    }

    # Cache rendered geometries in this run by destArea
    $renderedGeomByArea = @{}
    # Pre-seed already existing hires_3d geometries from loaded chunks (never pre-seed legacy 0x41 hires_3d=false geometries!)
    foreach ($ck in $chunksInMem.Keys) {
        $hiresGids = New-Object 'System.Collections.Generic.HashSet[string]'
        foreach ($qk in $chunksInMem[$ck].quests.Keys) {
            $qTmp = $chunksInMem[$ck].quests[$qk]
            if ([bool]$qTmp["hires_3d"]) {
                $gRef = if ($qTmp.ContainsKey("geom_Ref") -and $qTmp["geom_Ref"]) { [string]$qTmp["geom_Ref"] } else { [string]$qTmp["id"] }
                if ($gRef) { [void]$hiresGids.Add($gRef) }
            }
        }
        foreach ($gk in $chunksInMem[$ck].geometries.Keys) {
            if ($hiresGids.Contains($gk)) {
                $renderedGeomByArea["GID:" + $gk] = $chunksInMem[$ck].geometries[$gk]
            }
        }
    }

    $onlyList = if ($Only) { @($Only -split ',' | ForEach-Object { $_.Trim().ToLowerInvariant() } | Where-Object { $_ }) } else { @() }
    $dirtyChunks = New-Object 'System.Collections.Generic.HashSet[string]'
    $sheetImgs   = New-Object System.Collections.ArrayList
    $sheetLbls   = New-Object System.Collections.ArrayList
    $outlierImgs = New-Object System.Collections.ArrayList
    $outlierLbls = New-Object System.Collections.ArrayList
    $questQaLog  = New-Object System.Collections.ArrayList
    $renderCounter = 0

    # Custom multi-chamber composite layouts preserved unless explicitly requested via -Only
    $preserveCustomLayout = @($patchMap.Keys | Where-Object { $patchMap[$_].ContainsKey("custom_Layout") -and [bool]$patchMap[$_]["custom_Layout"] })

    $flushDirtyChunks = {
        foreach ($cs in $dirtyChunks) {
            $chPath = Join-Path $qJsDir ($cs + ".js")
            $pl = [ordered]@{ geometries = $chunksInMem[$cs].geometries; quests = $chunksInMem[$cs].quests }
            $jsonBody = $pl | ConvertTo-Json -Depth 16 -Compress
            $jsOut = "/* On-demand 3D Quest Map Pack Chunk: $cs */`r`nif(typeof __ddoRegisterQuestMapChunk === `"function`") { __ddoRegisterQuestMapChunk(" + ($cs | ConvertTo-Json -Compress) + ", " + $jsonBody + "); }`r`n"
            [IO.File]::WriteAllText($chPath, $jsOut, $utf8NoBom)
        }
    }

    foreach ($qa in $audit.quests) {
        $qName = [string]$qa.quest
        $slug  = [string]$qa.slug
        $qBatch = Get-QuestBatchName -Pack $qa.pack -QuestName $qName -Type $qa.type -Level ([int]$qa.level)
        if ($Batch -ne "All" -and $qBatch -ne $Batch) { continue }
        if ($onlyList.Count -gt 0 -and ($onlyList -notcontains $slug) -and ($onlyList -notcontains $qName.ToLowerInvariant())) { continue }
        if ($qa.status -ne "OK" -or -not $qa.destArea) {
            Write-Warning ("  SKIP unresolved quest: {0} ({1})" -f $qName, $qa.status)
            continue
        }
        if ($onlyList.Count -eq 0 -and $preserveCustomLayout -contains $qName -and $existingQuestObj.ContainsKey($qName)) {
            Write-Host ("  [KEEP]     {0,-40} (custom multi-chamber layout)" -f $qName)
            continue
        }
        if ($SkipExisting -and $existingQuestObj.ContainsKey($qName) -and [bool]$existingQuestObj[$qName].data["hires_3d"]) {
            continue
        }

        $areaDid = [Convert]::ToUInt32($qa.destArea.Substring(2), 16)
        $reg     = [int]$qa.region
        $pHub    = Get-NormalizedParentHub -LocationRaw $qa.location -PackRaw $qa.pack
        $recHub  = Get-RecallHubForParent $pHub
        $chSlug  = if ($existingQuestObj.ContainsKey($qName)) { $existingQuestObj[$qName].chunk } else { Get-QuestPackChunkSlug -Pack $qa.pack -ParentHub $pHub }
        $geomId  = $geomByDestArea[$qa.destArea]
        $qId     = if ($existingQuestObj.ContainsKey($qName) -and $existingQuestObj[$qName].data["id"]) { [string]$existingQuestObj[$qName].data["id"] } else { $slug }

        # Build quest_Optionals from JSON_Table.js (supports both canonical title/value/experience and legacy objective/xp_Pct/xp)
        $optList = New-Object System.Collections.ArrayList
        if ($jtByName.ContainsKey($qName) -and $jtByName[$qName]["optional_Objectives"]) {
            $oi = 0
            foreach ($oo in @($jtByName[$qName]["optional_Objectives"])) {
                $rawTitle = if ($oo.ContainsKey("title") -and $oo["title"]) { [string]$oo["title"] } else { [string]$oo["objective"] }
                $title = Sanitize-PublicLabel $rawTitle ""
                if (-not $title) { continue }
                $xpPct = if ($oo.ContainsKey("value") -and $null -ne $oo["value"]) { [int]$oo["value"] } elseif ($oo.ContainsKey("xp_Pct") -and $null -ne $oo["xp_Pct"]) { [int]$oo["xp_Pct"] } else { 0 }
                $xpRaw = if ($oo.ContainsKey("experience") -and $null -ne $oo["experience"]) { [int]$oo["experience"] } elseif ($oo.ContainsKey("xp") -and $null -ne $oo["xp"]) { [int]$oo["xp"] } else { 0 }
                $mKill = ($title -match '(?i)\b(\d{2,}|slay \d+|destroy \d+|kill \d+)\b')
                [void]$optList.Add([ordered]@{
                    id = "qopt_$oi"; title = $title; xp = $xpRaw; xp_Pct = $xpPct; multi_Kill = $mKill;
                    node_Id = ""; common_Along_Path = (-not $mKill); est_Sec = if ($mKill) { 24 } else { 14 };
                    note = "Quest optional (+${xpPct}% base XP) - toggle completion or ransack threshold on overlay."
                })
                $oi++
            }
        }

        $geomObj  = $null
        $nodesOut = $null
        $tpOut    = @()
        $qaWarns  = @()
        $compGraphOut = $null
        $pxLbl    = ""
        $wKb      = 0.0
        $tag      = "SHARED"
        $outWebp  = Join-Path $qImgDir ($geomId + ".webp")
        $tmpPng   = Join-Path $csDir ("q_" + $geomId + ".png")

        # Resolve 0x79 Progression DAG, Wiki Objectives, and Wiki Lock DCs for this quest!
        $normQK = [DdoMapCoreEngine]::NormalizeQuestKey($qName)
        $progInfo = $null
        if ($progIndex.ContainsKey($normQK)) { $progInfo = $progIndex[$normQK] }
        elseif ($areaDid -ne 0 -and $progIndex.ContainsKey("AREA:0x" + $areaDid.ToString("X8"))) { $progInfo = $progIndex["AREA:0x" + $areaDid.ToString("X8")] }
        $wikiObjs = if ($wikiObjByQuest.ContainsKey($normQK)) { $wikiObjByQuest[$normQK] } else { $null }
        if (-not $wikiObjs -and $qName -match '^Legendary\s+(.+)$') {
            $baseNK = [DdoMapCoreEngine]::NormalizeQuestKey($Matches[1])
            if ($wikiObjByQuest.ContainsKey($baseNK)) { $wikiObjs = $wikiObjByQuest[$baseNK] }
        }
        $wikiLks  = if ($wikiLocksByQuest.ContainsKey($normQK)) { [int[]]$wikiLocksByQuest[$normQK] } else { $null }
        $spawnTp  = if ($progInfo -and $progInfo.TeleportDest) { [string]$progInfo.TeleportDest } else { "" }

        $questRenderOverrides = @{
            "Members Only"         = @{ region = 1; isOutdoor = $false; blocks = @([uint32]0x8021420AL); areaName = "Cloudwrights' Club" }
            "Riding the Storm Out" = @{ region = 1; isOutdoor = $true; isSky = $false; bx0 = 247; bx1 = 249; by0 = 177; by1 = 179; areaDid = [uint32]0 }
            "Hayweird Foundry"     = @{ region = 1; isOutdoor = $false; areaDid = [uint32]0x7000538B; geomId = "hayweird_foundry_dungeon"; areaName = "Hayweird Foundry" }
        }
        $qOv = if ($questRenderOverrides.ContainsKey($qName)) { $questRenderOverrides[$qName] } else { $null }
        if ($qOv) {
            if ($qOv.ContainsKey("region"))  { $reg = [int]$qOv.region }
            if ($qOv.ContainsKey("areaDid")) { $areaDid = [uint32]$qOv.areaDid }
            if ($qOv.ContainsKey("geomId"))  { $geomId = [string]$qOv.geomId; $outWebp = Join-Path $qImgDir ($geomId + ".webp"); $tmpPng = Join-Path $csDir ("q_" + $geomId + ".png") }
        }

        # Reuse geometry if already rendered for this destArea (or pre-existing hires_3d geometry WITH non-empty nodes!)
        $reusedNodes = $null; $reusedTp = @()
        if (-not $qOv -and $SkipExisting -and $renderedGeomByArea.ContainsKey("GID:" + $geomId) -and (Test-Path $outWebp)) {
            if ($existingQuestObj.ContainsKey($qName) -and $existingQuestObj[$qName].data.ContainsKey("nodes") -and @($existingQuestObj[$qName].data["nodes"]).Count -gt 0) {
                $reusedNodes = @($existingQuestObj[$qName].data["nodes"])
                if ($existingQuestObj[$qName].data.ContainsKey("teleport_Links") -and $existingQuestObj[$qName].data["teleport_Links"]) { $reusedTp = @($existingQuestObj[$qName].data["teleport_Links"]) }
            } else {
                foreach ($ckS in $chunksInMem.Keys) {
                    foreach ($qkS in $chunksInMem[$ckS].quests.Keys) {
                        $qs = $chunksInMem[$ckS].quests[$qkS]
                        $gRefS = if ($qs.ContainsKey("geom_Ref") -and $qs["geom_Ref"]) { [string]$qs["geom_Ref"] } else { [string]$qs["id"] }
                        if ($gRefS -eq $geomId -and $qs.ContainsKey("nodes") -and @($qs["nodes"]).Count -gt 0) {
                            $reusedNodes = @($qs["nodes"])
                            if ($qs.ContainsKey("teleport_Links") -and $qs["teleport_Links"]) { $reusedTp = @($qs["teleport_Links"]) }
                            break
                        }
                    }
                    if ($reusedNodes) { break }
                }
            }
        }

        if (-not $qOv -and $renderedGeomByArea.ContainsKey($qa.destArea)) {
            $cached = $renderedGeomByArea[$qa.destArea]
            $geomObj  = $cached.geom
            $nodesOut = $cached.nodes
            $tpOut    = $cached.tp
            $compGraphOut = $cached.compGraph
            $pxLbl    = $cached.px
            $wKb      = $cached.kb
            $tag      = "SHARED"
        } elseif ($reusedNodes) {
            $geomObj  = $renderedGeomByArea["GID:" + $geomId]
            $nodesOut = $reusedNodes
            $tpOut    = $reusedTp
            $wKb      = [Math]::Round((Get-Item $outWebp).Length / 1KB, 1)
            $pxLbl    = "$($geomObj['width'])x$($geomObj['height'])"
            $tag      = "REUSE"
        } else {
            $isOutdoorQ = if ($qOv -and $qOv.ContainsKey("isOutdoor")) { [bool]$qOv.isOutdoor } else { ($qa.policy -in @("OUTDOOR_TERRAIN","SKY_STRUCTURES") -or ([int]$qa.envCells -le 2)) }
            if ($isOutdoorQ) {
                $area = if ($areaDid -ne 0 -and $areasByDid70.ContainsKey($areaDid)) { $areasByDid70[$areaDid] } else { $null }
                $isSkyQ = if ($qOv -and $qOv.ContainsKey("isSky")) { [bool]$qOv.isSky } else { ($qa.policy -eq "SKY_STRUCTURES" -or [int]$qa.terrainBlocks -eq 0) }
                $oBx0 = if ($qOv -and $qOv.ContainsKey("bx0")) { [int]$qOv.bx0 } else { [int]$qa.minBx }
                $oBx1 = if ($qOv -and $qOv.ContainsKey("bx1")) { [int]$qOv.bx1 } else { [int]$qa.maxBx }
                $oBy0 = if ($qOv -and $qOv.ContainsKey("by0")) { [int]$qOv.by0 } else { [int]$qa.minBy }
                $oBy1 = if ($qOv -and $qOv.ContainsKey("by1")) { [int]$qOv.by1 } else { [int]$qa.maxBy }
                $oAllowed = if ($qOv -and $qOv.ContainsKey("bx0")) { $null } elseif ($area) { $area.Landblocks.ToArray() } else { $null }
                $ospec = New-Object OutdoorRenderSpec -Property @{
                    Key = $qName; Label = $qName; Slug = $geomId; ZoneType = "Quest"; ParentHub = $pHub;
                    Region = $reg; AreaDid70 = $areaDid;
                    Bx0 = $oBx0; Bx1 = $oBx1; By0 = $oBy0; By1 = $oBy1;
                    AllowedLandblocks = $oAllowed;
                    IsSkyHub = $isSkyQ; MinEntityZ = -1200.0; MaxEntityZ = 4000.0;
                    MaxSidePx = 2800; TargetPxPerM = 5.0; CanopyCutAboveGround = 3.4; AutoCropToPlayable = $true;
                    OutPngPath = $tmpPng
                }
                $ores = $core.RenderOutdoorZone($ospec)
                if (-not (Test-Path $tmpPng)) {
                    Write-Warning ("  FAILED outdoor quest render: {0}" -f $qName)
                    continue
                }
                Convert-PngToWebP -PngPath $tmpPng -WebpPath $outWebp -Quality 84 -MaxSizeKB 1600 -FallbackMaxSide 2200 -KeepPng:$ContactSheet
                $wKb = [Math]::Round((Get-Item $outWebp).Length / 1KB, 1)
                $conv = Convert-OutdoorResultToQuestCells -Ores $ores -QuestName $qName
                $geomObj = [ordered]@{
                    image = "Images/Quest_Maps/$geomId.webp"
                    width = $conv.svgW; height = $conv.svgH; scale = $conv.scale
                    z_Min = $conv.zMin; z_Max = $conv.zMax
                    floors = @([ordered]@{ id = "main"; label = "Outdoor Area"; z_Min = ($conv.zMin - 10); z_Max = ($conv.zMax + 10) })
                    cells = $conv.cells
                }
                $nodesOut = $conv.nodes
                $qaWarns  = @($ores.QaWarnings)
                $pxLbl    = "$($ores.OrigW)x$($ores.OrigH)"
                $tag      = if ($isSkyQ) { "SKY" } else { "OUTDR" }
            } else {
                $blkDids = New-Object System.Collections.Generic.List[uint32]
                if ($qOv -and $qOv.ContainsKey("blocks")) {
                    foreach ($ub in $qOv.blocks) { $blkDids.Add([uint32]$ub) }
                } elseif ($qOv -and $qOv.ContainsKey("areaDid") -and $areasByDid70.ContainsKey([uint32]$qOv.areaDid)) {
                    $ovArea = $areasByDid70[[uint32]$qOv.areaDid]
                    $core.AnalyzeAreaGeometry($ovArea)
                    if ($ovArea.BestInteriorBlockDid -ne 0) { $blkDids.Add($ovArea.BestInteriorBlockDid) }
                    foreach ($pk in $ovArea.Landblocks) {
                        $u = [uint32]([uint64]0x80200000L -bor [uint64]$pk)
                        if (-not $blkDids.Contains($u)) { $blkDids.Add($u) }
                    }
                } else {
                    if ($qa.primaryBlock) { $blkDids.Add([Convert]::ToUInt32($qa.primaryBlock.Substring(2), 16)) }
                    if ($qa.blocks) {
                        foreach ($bh in $qa.blocks) {
                            $u = [Convert]::ToUInt32($bh.Substring(2), 16)
                            if (-not $blkDids.Contains($u)) { $blkDids.Add($u) }
                        }
                    }
                    # Prune unlinked staging blocks (e.g. Hound of Xoriat Subterrane run-in) and exact Night-Revels/Heroic-Epic clone blocks!
                    if ($blkDids.Count -ge 2 -and $core.CellByReg.ContainsKey($reg)) {
                        $cdQ = $core.CellByReg[$reg]; $cfQ = $core.CellFsByReg[$reg]
                        $areaQ = if ($areaDid -ne 0 -and $areasByDid70.ContainsKey($areaDid)) { $areasByDid70[$areaDid] } else { $null }
                        $m78Set = New-Object 'System.Collections.Generic.HashSet[int]'
                        $primary78Key = -1
                        if ($areaQ) {
                            foreach ($m78Id in @($areaQ.IntMap78, $areaQ.ExtMap78, $areaQ.Game2Map78, $areaQ.Game3Map78, $areaQ.Game4Map78)) {
                                if ($m78Id -ne 0 -and $maps78.ContainsKey($m78Id)) {
                                    $mc = $maps78[$m78Id]
                                    $mk = (($mc.BlockOffsetX -band 0xFF) -shl 8) -bor ($mc.BlockOffsetY -band 0xFF)
                                    [void]$m78Set.Add($mk)
                                    if ($primary78Key -lt 0 -and ($m78Id -eq $areaQ.IntMap78 -or $m78Id -eq $areaQ.ExtMap78)) { $primary78Key = $mk }
                                }
                            }
                        }
                        $bInfo = New-Object System.Collections.ArrayList
                        $anyLinked = $false; $anyIn78 = $false; $anyHasSpawn = $false
                        foreach ($bd in $blkDids) {
                            $bxB = [int](($bd -shr 8) -band 0xFF); $byB = [int]($bd -band 0xFF)
                            $bkB = ($bxB -shl 8) -bor $byB
                            $blkB = $cdQ.ReadDid($cfQ, $bd)
                            if (-not $blkB -or $blkB.Length -lt 48) { continue }
                            $cHitB = 0; $linkB = 0
                            [DdoMapCoreEngine]::CountBlockCellsAndLinks($blkB, $reg, $bxB, $byB, [ref]$cHitB, [ref]$linkB)
                            if ($cHitB -eq 0) { continue }
                            $in78 = $m78Set.Contains($bkB)
                            $hasSpawn = ($spawnTp -and $core.BlockContainsTelepad($reg, $bd, $spawnTp))
                            if ($linkB -gt 0) { $anyLinked = $true }
                            if ($in78) { $anyIn78 = $true }
                            if ($hasSpawn) { $anyHasSpawn = $true }
                            [void]$bInfo.Add([pscustomobject]@{ did=$bd; bx=$bxB; by=$byB; key=$bkB; cells=$cHitB; links=$linkB; in78=$in78; hasSpawn=$hasSpawn; isPrimary=($bkB -eq $primary78Key) })
                        }
                        if ($bInfo.Count -ge 2) {
                            # 1) Drop stray unlinked L=0 blocks (not in 0x78 and without spawn pad) whenever active linked blocks exist!
                            if ($anyLinked -or $anyHasSpawn) {
                                $bInfo = New-Object System.Collections.ArrayList @(, @($bInfo | Where-Object { $_.links -gt 0 -or $_.in78 -or $_.hasSpawn }))
                            }
                            # 2) Drop legacy R1 Korthos/old-prototype blocks in (4..6, 93..94) when a real 0x78/spawn block exists >50 blocks away!
                            if ($reg -eq 1 -and ($anyIn78 -or $anyHasSpawn) -and $bInfo.Count -ge 2) {
                                $p78 = $bInfo | Where-Object { $_.hasSpawn -or $_.in78 } | Select-Object -First 1
                                if ($p78 -and -not ($p78.bx -ge 4 -and $p78.bx -le 6 -and $p78.by -ge 93 -and $p78.by -le 94)) {
                                    $bInfo = New-Object System.Collections.ArrayList @(, @($bInfo | Where-Object { -not ($_.bx -ge 4 -and $_.bx -le 6 -and $_.by -ge 93 -and $_.by -le 94) }))
                                }
                            }
                            # 3) Drop Night Revels / Event duplicate blocks in (242..252, 194..196) whenever a primary spawn/0x78 block exists outside that range!
                            if ($reg -eq 1 -and ($anyHasSpawn -or $anyIn78) -and $bInfo.Count -ge 2) {
                                $nonEv = @($bInfo | Where-Object { -not ($_.bx -ge 242 -and $_.bx -le 252 -and $_.by -ge 194 -and $_.by -le 196) })
                                if ($nonEv.Count -ge 1 -and ($nonEv | Where-Object { $_.hasSpawn -or $_.in78 })) {
                                    $bInfo = New-Object System.Collections.ArrayList @(, $nonEv)
                                }
                            }
                            # 4) Deduplicate exact/near-identical clone blocks (Night Revels / Heroic-vs-Epic duplicates with |cA-cB| <= 3% and non-adjacent)!
                            if ($bInfo.Count -ge 2) {
                                $sortedB = @($bInfo | Sort-Object @{E={$_.hasSpawn};Descending=$true}, @{E={$_.isPrimary};Descending=$true}, @{E={$_.in78};Descending=$true}, @{E={$_.links};Descending=$true}, @{E={$_.cells};Descending=$true})
                                $dedupB = New-Object System.Collections.ArrayList
                                foreach ($candB in $sortedB) {
                                    $isClone = $false
                                    foreach ($keptB in $dedupB) {
                                        $tol = [Math]::Max(4, [int]($keptB.cells * 0.03))
                                        $manh = [Math]::Abs($candB.bx - $keptB.bx) + [Math]::Abs($candB.by - $keptB.by)
                                        if ([Math]::Abs($candB.cells - $keptB.cells) -le $tol -and $manh -ge 2) {
                                            $isClone = $true; break
                                        }
                                    }
                                    if (-not $isClone) { [void]$dedupB.Add($candB) }
                                }
                                if ($dedupB.Count -ge 1) { $bInfo = $dedupB }
                            }
                            if ($bInfo.Count -ge 1) {
                                $blkDids.Clear()
                                foreach ($kb in $bInfo) { $blkDids.Add([uint32]$kb.did) }
                            }
                        }
                    }
                }
                $intAreaName = if ($qOv -and $qOv.ContainsKey("areaName")) { [string]$qOv.areaName } else { Sanitize-PublicLabel $qa.areaName $qName }
                $ispec = New-Object InteriorRenderSpec -Property @{
                    Key = $qName; Label = $qName; Slug = $geomId; ParentHub = $pHub; AreaName = $intAreaName;
                    Level = [int]$qa.level; Region = $reg; AreaDid70 = $areaDid;
                    BlockDids = $blkDids.ToArray(); IsHubMode = $false;
                    IsWaveArena = ($qName -in @("Devil Assault","Kobold Assault","Haverdashed","Anniversary Party","Stand Your Ground"));
                    SpawnTelepad = $spawnTp; Progression = $progInfo; WikiObjectives = $wikiObjs; WikiLockDCs = $wikiLks;
                    MaxSidePx = 3072; TargetPxPerM = 5.0; OutPngDir = $csDir; OutBasePngPath = $tmpPng
                }
                $ires = $core.RenderInteriorZone($ispec)
                if (-not (Test-Path $tmpPng)) {
                    Write-Warning ("  FAILED interior quest (0 EnvCells): {0}" -f $qName)
                    continue
                }
                Convert-PngToWebP -PngPath $tmpPng -WebpPath $outWebp -Quality 84 -MaxSizeKB 1500 -FallbackMaxSide 2200 -KeepPng:$ContactSheet
                $wKb = [Math]::Round((Get-Item $outWebp).Length / 1KB, 1)

                $flOut = New-Object System.Collections.ArrayList
                foreach ($fl in $ires.Floors) {
                    $fRec = [ordered]@{ id = $fl.Id; label = Sanitize-PublicLabel $fl.Label $fl.Id; z_Min = $fl.ZMin; z_Max = $fl.ZMax }
                    if ($fl.ImagePngPath -and (Test-Path $fl.ImagePngPath)) {
                        $fWebpName = $geomId + "_" + $fl.Id + ".webp"
                        $fWebpAbs  = Join-Path $qImgDir $fWebpName
                        Convert-PngToWebP -PngPath $fl.ImagePngPath -WebpPath $fWebpAbs -Quality 72 -MaxSizeKB 350 -FallbackMaxSide 1600
                        $fRec["image"] = "Images/Quest_Maps/" + $fWebpName
                    }
                    [void]$flOut.Add($fRec)
                }
                $cellsArr = New-Object System.Collections.ArrayList
                foreach ($c in $ires.Cells) {
                    $flBits = 0
                    if ($c.Water)  { $flBits = $flBits -bor 1 }
                    if ($c.Lava)   { $flBits = $flBits -bor 2 }
                    if ($c.Ladder) { $flBits = $flBits -bor 4 }
                    if ($flBits -gt 0) {
                        [void]$cellsArr.Add(@($c.Id, $c.U, $c.V, $c.X, $c.Y, $c.Z, @($c.Nbrs), $flBits))
                    } else {
                        [void]$cellsArr.Add(@($c.Id, $c.U, $c.V, $c.X, $c.Y, $c.Z, @($c.Nbrs)))
                    }
                }
                $nodesArr = New-Object System.Collections.ArrayList
                foreach ($nd in $ires.Nodes) {
                    $lbl = Sanitize-PublicLabel $nd.Label "Marker"
                    $det = Sanitize-PublicLabel $nd.Note $lbl
                    $no = [ordered]@{ id = $nd.Id; type = $nd.Type; label = $lbl; cell = $nd.CellId; u = $nd.U; v = $nd.V; z = $nd.Z; detail = $det }
                    if ($nd.DoorKind) { $no["door_Kind"] = $nd.DoorKind }
                    if ($nd.Order -gt 0) { $no["order"] = [int]$nd.Order }
                    if ($nd.EdgeBlock -and $nd.EdgeBlock.Length -eq 2) { $no["edge_Block"] = @([int]$nd.EdgeBlock[0], [int]$nd.EdgeBlock[1]) }
                    if ($nd.EdgeBlocks -and $nd.EdgeBlocks.Count -gt 1) {
                        $ebList = New-Object System.Collections.ArrayList
                        foreach ($ep in $nd.EdgeBlocks) { if ($ep -and $ep.Length -eq 2) { [void]$ebList.Add(@([int]$ep[0], [int]$ep[1])) } }
                        if ($ebList.Count -gt 1) { $no["edge_Blocks"] = @($ebList) }
                    }
                    if ($nd.Requires -and $nd.Requires.Count -gt 0) { $no["requires"] = @($nd.Requires) }
                    if ($nd.RequiresAny -and $nd.RequiresAny.Count -gt 0) { $no["requires_Any"] = @($nd.RequiresAny) }
                    if ($nd.RequiresCount -gt 0) { $no["requires_Count"] = [int]$nd.RequiresCount }
                    if ($nd.Unlocks -and $nd.Unlocks.Count -gt 0) { $no["unlocks"] = @($nd.Unlocks) }
                    if ($nd.CanOpenLock) { $no["can_Open_Lock"] = $true }
                    if ($nd.LockDC -gt 0) { $no["lock_DC"] = [int]$nd.LockDC }
                    if ($nd.CanSearch) { $no["can_Search"] = $true }
                    if ($nd.SearchDC -gt 0) { $no["search_DC"] = [int]$nd.SearchDC }
                    if ($nd.RuneStat) { $no["rune_Stat"] = $nd.RuneStat }
                    if ($nd.RuneDC -gt 0) { $no["rune_DC"] = [int]$nd.RuneDC }
                    if ($nd.InteractSec -ge 0) { $no["interact_Sec"] = [Math]::Round($nd.InteractSec, 1) }
                    if ($nd.CombatSec -gt 0) { $no["combat_Sec"] = [Math]::Round($nd.CombatSec, 1) }
                    if ($nd.OptMatch) { $no["opt_Match"] = $nd.OptMatch }
                    if ($nd.OptPct -gt 0) { $no["opt_Pct"] = $nd.OptPct }
                    if ($nd.ChestShare -gt 0) { $no["chest_Share"] = $nd.ChestShare }
                    [void]$nodesArr.Add($no)
                }
                $condsOut = New-Object System.Collections.ArrayList
                foreach ($cc in $ires.CompletionConditions) {
                    $cLbl = Sanitize-PublicLabel $cc.Label ("Objective #" + $cc.Index)
                    $cRec = [ordered]@{ index = [int]$cc.Index; event = [string]$cc.EventId; label = $cLbl; count = [int]$cc.Count }
                    if ($cc.RevealedBy) { $cRec["revealed_By"] = [string]$cc.RevealedBy }
                    if ($cc.NodeId) { $cRec["node_Id"] = [string]$cc.NodeId }
                    [void]$condsOut.Add($cRec)
                }
                $mechOut = [ordered]@{
                    locked_Doors    = [int]$ires.Mechanics.LockedDoors
                    lever_Gates     = [int]$ires.Mechanics.LeverGates
                    encounter_Gates = [int]$ires.Mechanics.EncounterGates
                    trap_Systems    = [int]$ires.Mechanics.TrapSystems
                    secret_Doors    = [int]$ires.Mechanics.SecretDoors
                }
                if ($ires.Mechanics.LockDCs -and $ires.Mechanics.LockDCs.Count -gt 0) { $mechOut["lock_DCs"] = @($ires.Mechanics.LockDCs) }
                if ($ires.Mechanics.TrapTypes -and $ires.Mechanics.TrapTypes.Count -gt 0) { $mechOut["trap_Types"] = @($ires.Mechanics.TrapTypes) }
                $compGraphOut = [ordered]@{
                    archetype       = [string]$ires.CompletionArchetype
                    confidence      = [string]$ires.RouteConfidence
                    sequential      = [bool]$ires.CompletionSequential
                    must_Fulfill_All = [bool]$ires.CompletionMustFulfillAll
                    spawn_Verified  = [bool]$ires.SpawnVerified
                    conditions      = @($condsOut)
                    mechanics       = $mechOut
                }
                $tpArr = New-Object System.Collections.ArrayList
                foreach ($tp in $ires.TeleportLinks) {
                    [void]$tpArr.Add([ordered]@{
                        id = $tp.Id; from_Cell = $tp.FromCell; to_Cell = $tp.ToCell;
                        from_U = $tp.FromU; from_V = $tp.FromV; to_U = $tp.ToU; to_V = $tp.ToV;
                        label = Sanitize-PublicLabel $tp.Label "Portal"; short_Tag = $tp.ShortTag;
                        color = $tp.Color; kind = $tp.Kind; cost_Sec = $tp.CostSec; curve_Offset = $tp.CurveOffset; one_Way = $tp.OneWay
                    })
                }
                $geomObj = [ordered]@{
                    image = "Images/Quest_Maps/$geomId.webp"
                    width = $ires.Width; height = $ires.Height; scale = $ires.Scale
                    z_Min = $ires.ZMin; z_Max = $ires.ZMax
                    floors = @($flOut)
                    cells = @($cellsArr)
                }
                $nodesOut = @($nodesArr)
                $tpOut    = @($tpArr)
                $qaWarns  = @($ires.QaWarnings)
                $pxLbl    = "$($ires.PixelW)x$($ires.PixelH)"
                $tag      = if ($ires.IsMultiPocket) { "POCKET($($flOut.Count))" } elseif ($ires.IsMultiFloor) { "FLOOR($($flOut.Count))" } else { "INT" }
            }
            $renderedGeomByArea[$qa.destArea] = @{ geom = $geomObj; nodes = $nodesOut; tp = $tpOut; compGraph = $compGraphOut; px = $pxLbl; kb = $wKb }
            $renderedGeomByArea["GID:" + $geomId] = $geomObj
            $renderCounter++
            if (($renderCounter % 12) -eq 0) { $core.ClearAssetCaches() }
        }

        # Apply surgical additive quest patches AFTER automated extraction (never freezes a quest or replaces full node extraction)
        $extraMeta = @{}
        if ($patchMap.ContainsKey($qName)) {
            $qp = $patchMap[$qName]
            if ($qp.ContainsKey("custom_Layout") -and [bool]$qp["custom_Layout"]) {
                $extraMeta["custom_Layout"] = $true
            }
            if ($qp.ContainsKey("meta_Patch") -and $qp["meta_Patch"]) {
                foreach ($mk in $qp["meta_Patch"].Keys) {
                    if ($mk -eq "teleport_Links") { $tpOut = @($qp["meta_Patch"][$mk]) }
                    else { $extraMeta[$mk] = $qp["meta_Patch"][$mk] }
                }
            }
            if ($qp.ContainsKey("add_Edges") -and $qp["add_Edges"] -and $geomObj -and $geomObj["cells"]) {
                $cById = @{}
                foreach ($c in $geomObj["cells"]) {
                    if ($c -is [System.Collections.IDictionary]) { $cById[[int]$c["id"]] = $c }
                    elseif ($c -is [System.Collections.IList] -and $c.Count -ge 7) { $cById[[int]$c[0]] = $c }
                }
                foreach ($ep in $qp["add_Edges"]) {
                    if ($ep.Count -eq 2 -and $cById.ContainsKey([int]$ep[0]) -and $cById.ContainsKey([int]$ep[1])) {
                        $a = [int]$ep[0]; $b = [int]$ep[1]
                        foreach ($pair in @(@($a,$b), @($b,$a))) {
                            $cellObj = $cById[$pair[0]]; $nbrId = $pair[1]
                            if ($cellObj -is [System.Collections.IDictionary]) {
                                $kN = if ($cellObj.Contains("nbrs")) { "nbrs" } else { "neighbors" }
                                $nl = New-Object System.Collections.ArrayList; foreach ($x in @($cellObj[$kN])) { [void]$nl.Add([int]$x) }
                                if ($nl -notcontains $nbrId) { [void]$nl.Add($nbrId); $cellObj[$kN] = @($nl) }
                            } else {
                                $nl = New-Object System.Collections.ArrayList; foreach ($x in @($cellObj[6])) { [void]$nl.Add([int]$x) }
                                if ($nl -notcontains $nbrId) { [void]$nl.Add($nbrId); $cellObj[6] = @($nl) }
                            }
                        }
                    }
                }
            }
            if ($qp.ContainsKey("patch_Nodes") -and $qp["patch_Nodes"] -and $nodesOut) {
                $pNodes = $qp["patch_Nodes"]
                foreach ($nd in $nodesOut) {
                    $nid = [string]$nd["id"]
                    if ($pNodes.ContainsKey($nid)) {
                        foreach ($pk in $pNodes[$nid].Keys) { $nd[$pk] = $pNodes[$nid][$pk] }
                    }
                }
            }
            if ($qp.ContainsKey("add_Nodes") -and $qp["add_Nodes"]) {
                $seenIds = New-Object 'System.Collections.Generic.HashSet[string]'
                $mergedNodes = New-Object System.Collections.ArrayList
                foreach ($nd in $nodesOut) { [void]$seenIds.Add([string]$nd["id"]); [void]$mergedNodes.Add($nd) }
                $cById = @{}
                if ($geomObj -and $geomObj["cells"]) {
                    foreach ($c in $geomObj["cells"]) {
                        if ($c -is [System.Collections.IDictionary]) { $cById[[int]$c["id"]] = @{ u=$c["u"]; v=$c["v"]; z=$c["z"] } }
                        elseif ($c -is [System.Collections.IList] -and $c.Count -ge 6) { $cById[[int]$c[0]] = @{ u=$c[1]; v=$c[2]; z=$c[5] } }
                    }
                }
                foreach ($an in $qp["add_Nodes"]) {
                    $anId = [string]$an["id"]
                    if ($seenIds.Contains($anId)) { continue }
                    $nc = [ordered]@{}
                    foreach ($k in $an.Keys) { $nc[$k] = $an[$k] }
                    if ($nc.Contains("label")) { $nc["label"] = Sanitize-PublicLabel ([string]$nc["label"]) "Marker" }
                    if ($nc.Contains("detail")) { $nc["detail"] = Sanitize-PublicLabel ([string]$nc["detail"]) $nc["label"] }
                    if ($nc.Contains("cell") -and $cById.ContainsKey([int]$nc["cell"]) -and (-not $nc.Contains("u") -or -not $nc.Contains("v"))) {
                        $cc = $cById[[int]$nc["cell"]]
                        $nc["u"] = $cc.u; $nc["v"] = $cc.v
                        if (-not $nc.Contains("z")) { $nc["z"] = $cc.z }
                    }
                    [void]$seenIds.Add($anId); [void]$mergedNodes.Add($nc)
                }
                $nodesOut = @($mergedNodes)
            }
            if ($qp.ContainsKey("patch_Optionals") -and $qp["patch_Optionals"] -and $optList) {
                $pOpts = $qp["patch_Optionals"]
                foreach ($oo in $optList) {
                    $ot = ([string]$oo["title"]).ToLowerInvariant()
                    foreach ($sub in $pOpts.Keys) {
                        if ($ot.Contains($sub.ToLowerInvariant())) {
                            foreach ($pk in $pOpts[$sub].Keys) { $oo[$pk] = $pOpts[$sub][$pk] }
                        }
                    }
                }
            }
        }

        if (-not $chunksInMem.ContainsKey($chSlug)) {
            $chunksInMem[$chSlug] = @{ geometries = @{}; quests = @{} }
        }
        $chunksInMem[$chSlug].geometries[$geomId] = $geomObj
        $qEntry = [ordered]@{
            quest_Name = $qName
            id = $qId
            area_Name = Sanitize-PublicLabel $qa.areaName $qName
            parent_Hub = $pHub
            recall_Hub = $recHub
            pack = [string]$qa.pack
            level = [int]$qa.level
            geom_Ref = $geomId
            hires_3d = $true
            nodes = $nodesOut
            quest_Optionals = @($optList)
        }
        if ($tpOut -and $tpOut.Count -gt 0) { $qEntry["teleport_Links"] = $tpOut }
        if ($compGraphOut) {
            $qEntry["completion_Graph"] = $compGraphOut
        }
        foreach ($ek in $extraMeta.Keys) { $qEntry[$ek] = $extraMeta[$ek] }
        $chunksInMem[$chSlug].quests[$qName] = $qEntry
        [void]$dirtyChunks.Add($chSlug)

        $wTxt = if ($qaWarns.Count -gt 0) { $qaWarns -join ';' } else { "OK" }
        Write-Host ("  [{0,-9}] {1,-38} | R{2} {3,-10} | {4,6} KB | {5}" -f $tag, $qName, $reg, $pxLbl, $wKb, $wTxt)
        [void]$questQaLog.Add([ordered]@{ batch=$qBatch; quest=$qName; slug=$slug; geomId=$geomId; tag=$tag; region=$reg; px=$pxLbl; webpKb=$wKb; warnings=@($qaWarns) })

        if ($ContactSheet -and $tag -notin @("SHARED","REUSE") -and (Test-Path $tmpPng)) {
            $lblTile = ("{0} | {1} R{2} {3} ({4} KB)" -f $qName, $tag, $reg, $pxLbl, $wKb)
            [void]$sheetImgs.Add($tmpPng); [void]$sheetLbls.Add($lblTile)
            if ($qaWarns.Count -gt 0) { [void]$outlierImgs.Add($tmpPng); [void]$outlierLbls.Add($lblTile + " [" + $wTxt + "]") }
        }
        if ($renderCounter -gt 0 -and ($renderCounter % 30) -eq 0 -and $dirtyChunks.Count -gt 0) {
            & $flushDirtyChunks
            $dirtyChunks.Clear()
        }
    }

    # Write all remaining modified pack chunks cleanly (UTF-8 No BOM)
    if ($dirtyChunks.Count -gt 0) {
        & $flushDirtyChunks
        Write-Host ("Wrote {0} updated quest pack chunk(s)." -f $dirtyChunks.Count)
    }

    Rebuild-QuestMapManifest
    $qaOutPath = Join-Path $repoRoot ("wiki_exports\quest_rollout_qa_{0}.json" -f $Batch.ToLowerInvariant())
    [IO.File]::WriteAllText($qaOutPath, (ConvertTo-Json -InputObject @($questQaLog) -Depth 8), $utf8NoBom)

    if ($ContactSheet -and $sheetImgs.Count -gt 0) {
        $sheets = Build-PaginatedContactSheets -ImagePaths @($sheetImgs) -Labels @($sheetLbls) -OutDir $csDir -Prefix ("quests_" + $Batch.ToLowerInvariant()) -PerSheet 20 -Cols 4 -ThumbW 460 -ThumbH 350
        Write-Host ("Generated {0} Quest Contact Sheet(s): {1}" -f $sheets.Count, ($sheets -join ", "))
        if ($outlierImgs.Count -gt 0) {
            $os = Build-PaginatedContactSheets -ImagePaths @($outlierImgs) -Labels @($outlierLbls) -OutDir $csDir -Prefix ("quests_" + $Batch.ToLowerInvariant() + "_outliers") -PerSheet 16 -Cols 4 -ThumbW 480 -ThumbH 380
            Write-Host ("Generated {0} Outlier Contact Sheet(s): {1}" -f $os.Count, ($os -join ", "))
        }
        # Clean up temporary per-quest PNGs (contact sheets + final WebPs remain)
        foreach ($tp in $sheetImgs) { if (Test-Path $tp) { Remove-Item -Force $tp } }
    }
    return
}

Write-Host "Unknown mode: $Mode"

} finally {
    if ($core) { $core.Dispose() }
}
