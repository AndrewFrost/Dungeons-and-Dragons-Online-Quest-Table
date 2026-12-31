# Targeted Hub & Wilderness NavGrid Arrival-Seed, Bridge & Cross-Zone Bleed-Through Repair
# Fixes blocked/isolated default_Arrival seeds, strips neighboring public-hub bleed-through pins on shared-terrain wildernesses,
# and carves minimal elevation-interpolated doorway thresholds & spanning bridges to all legitimate pin-bearing / landmass pockets.
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 134217728
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$zAlpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"

$manPath = Join-Path $repoRoot "JavaScript\hub_Map_Manifest.js"
$manRaw  = [IO.File]::ReadAllText($manPath, [Text.Encoding]::UTF8)
$manObj  = $ser.DeserializeObject($manRaw.Substring($manRaw.IndexOf('{'), $manRaw.LastIndexOf('}') - $manRaw.IndexOf('{') + 1))
$hubsMan = $manObj["hubs"]

# Known cross-zone bleed-through pins from adjacent separate public hubs (each has its own dedicated 100%-clean hub map!)
$bleedPortalDrop = @{
    "Cerulean Hills" = @(
        "The Cerulean Hills","To Shavarath","To the Codex War","The Twelve","The Keep on the Borderlands",
        "Saltmarsh","Temple of Elemental Evil","Airship Access","Outskirts of Myth Drannor","Wheloon Docks","Eveningstar"
    )
    "Korthos Island" = @("Stormreach")
    "King's Forest"  = @(
        "The King's Forest","Transport to King's Forest Outpost","The High Road","Hall of Heroes - Forgotten Realms",
        "Tethyamar Mining Outpost","Wheloon Docks","Gravenhollow (Terror of Demogorgon)","Eveningstar Cavern",
        "Mists of Ravenloft","The Chill of Ravenloft","Body and Mind","Harpers' Travelarium",
        "Transport to Eveningstar","The Storm Horns","The Thunder Peaks","To the Ruins of Myth Drannor"
    )
}
$bleedQuestDrop = @{
    "King's Forest" = @(
        "Dryad Grove: The Great Tree","Dryad Grove: Defenseless","Body and Mind",
        "Ruined Keep: The Sunset Ritual","Ruined Keep: The Daybreak Ritual","The Haunted Halls of Eveningstar"
    )
}
$bleedPoiDrop = @{
    "Cerulean Hills" = @("Beneath White Plume Mountain","Zarnoth the Vigilant")
    "Korthos Island" = @(
        "Hardcore Vendor","Wavecrest Tavern","Cleric Trainer","Paladin Trainer","Rogue Trainer","General Vendor",
        "Wizard Trainer","Monk Trainer","Barbarian, Cleric, Favored Soul & Paladin Trainers","Bard Trainer",
        "Bard, Druid, Monk, Rogue, Wizard & Warlock Trainers","Favored Soul Trainer","Alchemist Trainer"
    )
    "King's Forest" = @(
        "Festival Organizer","Ice Skate Vendor","Armor, Clothing, Jewelry & Weapon Pawn","General Vendor",
        "Eveningstar Crafting Hall","Terror of Demogorgon Bundle Item Vendor","Bard, Druid, and Ranger Trainers",
        "Cleric, Favored Soul, Monk and Paladin Trainers","Barbarian, Fighter, and Rogue Trainers",
        "Alchemist, Artificer, Sorcerer, Warlock and Wizard Trainers","Banks","The Fatespinner","Crafting Devices",
        "Battlemaster Dint","Auctioneer","Mail Boxes","The Lonesome Tankard","Reagent Vendor",
        "Myth Bundle Item Vendor","Villager Trader","Clerics of Amaunator Trader","Druid Trader",
        "Motes of Winter Collector","War Wizard Trader","Purple Dragon Knight Trader","Hireling Vendor"
    )
    "Isle of Dread" = @("Bartender","Hireling Vendor","General Vendor","Banks","Auctioneer","Mail Boxes")
    "Inspired Quarter" = @(
        "Airship Showroom","Garrison Felmar","The Scavenger's Warren","Wash Pynoptis","Goldscuttle",
        "Dagoward's Apothecary","Mail Boxes","Auctioneer","Miller Tarrigan's House","Eyegouger's Basement",
        "Kalimnal d'Kundarak","Hammer and Chain","Banker","Armor Broker"
    )
}

$waterChannelHubs = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
foreach ($wh in @("Three-Barrel Cove","Isle of Dread","The Red Fens","Sorrowdusk Isle","Ataraxia's Haven","Smuggler's Rest","Restless Isles (Wilderness)")) {
    [void]$waterChannelHubs.Add($wh)
}

function Is-WalkChar([char]$ch) { return ($ch -ne '.' -and $ch -ne '#' -and $ch -ne ' ') }

function Encode-ZChar([double]$zVal, [double]$zBase, [double]$zStep) {
    if ($zStep -le 0.0001) { return 'A' }
    $idx = [int][Math]::Round(($zVal - $zBase) / $zStep)
    if ($idx -lt 0) { $idx = 0 } elseif ($idx -ge $zAlpha.Length) { $idx = $zAlpha.Length - 1 }
    return $zAlpha[$idx]
}

function Decode-ZChar([char]$zc, [double]$zBase, [double]$zStep, [double]$fallback) {
    $zi = $zAlpha.IndexOf($zc)
    if ($zi -lt 0) { return $fallback }
    return ($zBase + $zi * $zStep)
}

$fixedHubs = 0
$totalBridges = 0
$totalThresholds = 0
$totalSnappedPortals = 0
$totalStrippedBleed = 0

foreach ($hk in ($hubsMan.Keys | Sort-Object)) {
    if ($hk -eq "__Guild_Airship__") { continue }
    $chRel = [string]$hubsMan[$hk]["chunk"]
    $chAbs = Join-Path $repoRoot ($chRel -replace '/', '\')
    $raw   = [IO.File]::ReadAllText($chAbs, [Text.Encoding]::UTF8)
    $regPos = $raw.IndexOf('__ddoRegisterHubMapChunk(')
    $jStart = $raw.IndexOf('{', $regPos)
    $jEnd   = $raw.LastIndexOf(');')
    $prefix = $raw.Substring(0, $jStart)
    $suffix = $raw.Substring($jEnd)
    $hub    = $ser.DeserializeObject($raw.Substring($jStart, $jEnd - $jStart))

    $ng = $hub["navGrid"]
    if (-not $ng -or -not $ng["grid"] -or @($ng["grid"]).Count -eq 0) { continue }
    $rows  = @($ng["grid"])
    $zRows = if ($ng["zGrid"] -and @($ng["zGrid"]).Count -eq $rows.Count) { @($ng["zGrid"]) } else { $null }
    $nR    = $rows.Count
    $nC    = ([string]$rows[0]).Length
    $W     = [double]$hub["width"]
    $H     = [double]$hub["height"]
    $zBase = if ($null -ne $ng["zBase"]) { [double]$ng["zBase"] } else { 0.0 }
    $zStep = if ($null -ne $ng["zStep"]) { [double]$ng["zStep"] } else { 1.0 }
    $defArr = [string]$hub["default_Arrival"]

    $modified = $false
    $hBleed = 0; $hSnap = 0; $hThresh = 0; $hBridge = 0

    # 1. Strip verified cross-zone bleed-through pins from adjacent separate public hubs
    $unwrapObj = { param($o) if ($o -is [psobject]) { return $o.BaseObject } return $o }
    if ($bleedPortalDrop.ContainsKey($hk) -and $hub["portals"]) {
        $dropSet = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
        foreach ($d in $bleedPortalDrop[$hk]) { [void]$dropSet.Add($d) }
        $kept = New-Object 'System.Collections.Generic.List[object]'
        foreach ($p in $hub["portals"]) {
            $lbl = [string]$p["label"]; $pk = [string]$p["key"]
            if ($pk -ne $defArr -and ($dropSet.Contains($lbl) -or $dropSet.Contains($pk))) {
                $hBleed++; $modified = $true
            } else { $kept.Add((& $unwrapObj $p)) }
        }
        $hub["portals"] = $kept.ToArray()
    }
    if ($bleedQuestDrop.ContainsKey($hk) -and $hub["quests"]) {
        $dropSet = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
        foreach ($d in $bleedQuestDrop[$hk]) { [void]$dropSet.Add($d) }
        $kept = New-Object 'System.Collections.Generic.List[object]'
        foreach ($q in $hub["quests"]) {
            if ($dropSet.Contains([string]$q["name"])) { $hBleed++; $modified = $true }
            else { $kept.Add((& $unwrapObj $q)) }
        }
        $hub["quests"] = $kept.ToArray()
    }
    if ($bleedPoiDrop.ContainsKey($hk) -and $hub["pois"]) {
        $dropSet = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
        foreach ($d in $bleedPoiDrop[$hk]) { [void]$dropSet.Add($d) }
        $kept = New-Object 'System.Collections.Generic.List[object]'
        foreach ($po in $hub["pois"]) {
            if ($dropSet.Contains([string]$po["name"])) { $hBleed++; $modified = $true }
            else { $kept.Add((& $unwrapObj $po)) }
        }
        $hub["pois"] = $kept.ToArray()
    }

    # Mutable char grids
    $grid = New-Object 'char[,]' $nR, $nC
    $zGridArr = if ($zRows) { New-Object 'char[,]' $nR, $nC } else { $null }
    $walkSumZ = 0.0; $walkZCnt = 0
    for ($y = 0; $y -lt $nR; $y++) {
        $ln = [string]$rows[$y]
        $zl = if ($zRows) { [string]$zRows[$y] } else { $null }
        for ($x = 0; $x -lt $nC; $x++) {
            $grid[$y,$x] = $ln[$x]
            if ($zGridArr) {
                $zc = if ($x -lt $zl.Length) { $zl[$x] } else { '.' }
                $zGridArr[$y,$x] = $zc
                if ((Is-WalkChar $ln[$x]) -and $zc -ne '.') {
                    $walkSumZ += (Decode-ZChar $zc $zBase $zStep $zBase)
                    $walkZCnt++
                }
            }
        }
    }
    $meanZ = if ($walkZCnt -gt 0) { $walkSumZ / $walkZCnt } else { $zBase }

    $dx8 = @(1,-1,0,0,1,-1,1,-1); $dy8 = @(0,0,1,-1,1,1,-1,-1)

    $computeComponents = {
        $comp = New-Object 'int[,]' $nR, $nC
        $sizes = New-Object 'System.Collections.Generic.List[int]'
        $sizes.Add(0)
        $cellsByComp = New-Object 'System.Collections.Generic.List[object]'
        $cellsByComp.Add($null)
        for ($y = 0; $y -lt $nR; $y++) {
            for ($x = 0; $x -lt $nC; $x++) {
                if (-not (Is-WalkChar $grid[$y,$x]) -or $comp[$y,$x] -ne 0) { continue }
                $cid = $sizes.Count
                $clist = New-Object 'System.Collections.Generic.List[int]'
                $q = New-Object 'System.Collections.Generic.Queue[int]'
                $comp[$y,$x] = $cid; $q.Enqueue($y * $nC + $x)
                while ($q.Count -gt 0) {
                    $cur = $q.Dequeue(); $cy = [int][Math]::Floor($cur / $nC); $cx = $cur % $nC
                    $clist.Add($cur)
                    for ($k = 0; $k -lt 8; $k++) {
                        $nx = $cx + $dx8[$k]; $ny = $cy + $dy8[$k]
                        if ($nx -ge 0 -and $nx -lt $nC -and $ny -ge 0 -and $ny -lt $nR -and $comp[$ny,$nx] -eq 0 -and (Is-WalkChar $grid[$ny,$nx])) {
                            $comp[$ny,$nx] = $cid; $q.Enqueue($ny * $nC + $nx)
                        }
                    }
                }
                $sizes.Add($clist.Count)
                $cellsByComp.Add($clist)
            }
        }
        $mainCid = 1; $mainSz = 0; $totW = 0
        for ($i = 1; $i -lt $sizes.Count; $i++) {
            $totW += $sizes[$i]
            if ($sizes[$i] -gt $mainSz) { $mainSz = $sizes[$i]; $mainCid = $i }
        }
        return @{ comp = $comp; sizes = $sizes; cells = $cellsByComp; mainCid = $mainCid; mainSz = $mainSz; totalWalk = $totW }
    }

    $carveLine = {
        param([int]$x0, [int]$y0, [int]$x1, [int]$y1, [char]$fillCh, [double]$zA, [double]$zB)
        $steps = [Math]::Max(1, [Math]::Max([Math]::Abs($x1 - $x0), [Math]::Abs($y1 - $y0)))
        $prevX = $x0; $prevY = $y0
        for ($s = 0; $s -le $steps; $s++) {
            $t = [double]$s / $steps
            $cx = [int][Math]::Round($x0 + ($x1 - $x0) * $t)
            $cy = [int][Math]::Round($y0 + ($y1 - $y0) * $t)
            if ($cx -lt 0 -or $cx -ge $nC -or $cy -lt 0 -or $cy -ge $nR) { continue }
            $zHere = $zA + ($zB - $zA) * $t
            # Ensure 4-connected step so diagonal corner checks in hub_Maps.js never block!
            if ($s -gt 0 -and $cx -ne $prevX -and $cy -ne $prevY) {
                if (-not (Is-WalkChar $grid[$prevY, $cx]) -and -not (Is-WalkChar $grid[$cy, $prevX])) {
                    $grid[$prevY, $cx] = $fillCh
                    if ($zGridArr) { $zGridArr[$prevY, $cx] = Encode-ZChar $zHere $zBase $zStep }
                }
            }
            if (-not (Is-WalkChar $grid[$cy, $cx])) {
                $grid[$cy, $cx] = $fillCh
                if ($zGridArr) { $zGridArr[$cy, $cx] = Encode-ZChar $zHere $zBase $zStep }
            }
            $prevX = $cx; $prevY = $cy
        }
    }

    $cInfo = & $computeComponents
    if ($cInfo.totalWalk -eq 0) { continue }

    # 2. Snap edge-clamped synthetic default_Arrival portals sitting in empty outer void onto nearest main-component cell!
    $portals = if ($hub["portals"]) { @($hub["portals"]) } else { @() }
    $seedPt = $null
    foreach ($p in $portals) { if ([string]$p["key"] -eq $defArr) { $seedPt = $p; break } }
    if (-not $seedPt -and $portals.Count -gt 0) { $seedPt = $portals[0] }
    if ($seedPt) {
        $pu = [double]$seedPt["u"]; $pv = [double]$seedPt["v"]
        $pgx = [Math]::Max(0, [Math]::Min($nC - 1, [int][Math]::Floor(($pu / $W) * $nC)))
        $pgy = [Math]::Max(0, [Math]::Min($nR - 1, [int][Math]::Floor(($pv / $H) * $nR)))
        $isEdgeStub = ($pu -le 18.0 -or $pu -ge ($W - 18.0) -or $pv -le 18.0 -or $pv -ge ($H - 18.0))
        $nearAny = $false
        for ($dy = -4; $dy -le 4 -and -not $nearAny; $dy++) {
            for ($dx = -4; $dx -le 4; $dx++) {
                $nx = $pgx + $dx; $ny = $pgy + $dy
                if ($nx -ge 0 -and $nx -lt $nC -and $ny -ge 0 -and $ny -lt $nR -and (Is-WalkChar $grid[$ny,$nx])) { $nearAny = $true; break }
            }
        }
        if ($isEdgeStub -and -not $nearAny) {
            # Find nearest cell on primary walkable component
            $bestX = -1; $bestY = -1; $bestD2 = 1e18
            foreach ($flat in $cInfo.cells[$cInfo.mainCid]) {
                $cy = [int][Math]::Floor($flat / $nC); $cx = $flat % $nC
                $d2 = ($cx - $pgx)*($cx - $pgx) + ($cy - $pgy)*($cy - $pgy)
                if ($d2 -lt $bestD2) { $bestD2 = $d2; $bestX = $cx; $bestY = $cy }
            }
            if ($bestX -ge 0) {
                $nu = [Math]::Round((($bestX + 0.5) / $nC) * $W, 1)
                $nv = [Math]::Round((($bestY + 0.5) / $nR) * $H, 1)
                $seedPt["u"] = $nu; $seedPt["v"] = $nv
                if ($seedPt.ContainsKey("disp_U")) { $seedPt["disp_U"] = $nu }
                if ($seedPt.ContainsKey("disp_V")) { $seedPt["disp_V"] = $nv }
                $hSnap++; $modified = $true
            }
        }
    }

    # 3. Carve clean doorway thresholds for any blocked pin (portal / quest / POI) with 0 walkable cells in its 3x3 neighborhood
    $allPins = New-Object System.Collections.ArrayList
    foreach ($p in @($hub["portals"])) { [void]$allPins.Add($p) }
    foreach ($q in @($hub["quests"]))  { [void]$allPins.Add($q) }
    foreach ($po in @($hub["pois"]))   { [void]$allPins.Add($po) }

    foreach ($pin in $allPins) {
        $u = [double]$pin["u"]; $v = [double]$pin["v"]
        if ($u -lt 0 -or $u -gt $W -or $v -lt 0 -or $v -gt $H) { continue }
        $gx = [Math]::Max(0, [Math]::Min($nC - 1, [int][Math]::Floor(($u / $W) * $nC)))
        $gy = [Math]::Max(0, [Math]::Min($nR - 1, [int][Math]::Floor(($v / $H) * $nR)))
        $anyW = $false
        for ($dy = -1; $dy -le 1 -and -not $anyW; $dy++) {
            for ($dx = -1; $dx -le 1; $dx++) {
                $nx = $gx + $dx; $ny = $gy + $dy
                if ($nx -ge 0 -and $nx -lt $nC -and $ny -ge 0 -and $ny -lt $nR -and (Is-WalkChar $grid[$ny,$nx])) { $anyW = $true; break }
            }
        }
        if (-not $anyW) {
            # Connect to nearest walkable cell (preferring primary component if close, else nearest walkable cell overall)
            $bestX = -1; $bestY = -1; $bestD2 = 1e18
            for ($y = 0; $y -lt $nR; $y++) {
                for ($x = 0; $x -lt $nC; $x++) {
                    if (-not (Is-WalkChar $grid[$y,$x])) { continue }
                    $d2 = ($x - $gx)*($x - $gx) + ($y - $gy)*($y - $gy)
                    # Slight preference for primary component
                    if ($cInfo.comp[$y,$x] -eq $cInfo.mainCid) { $d2 *= 0.85 }
                    if ($d2 -lt $bestD2) { $bestD2 = $d2; $bestX = $x; $bestY = $y }
                }
            }
            if ($bestX -ge 0) {
                $zTgt = if ($zGridArr) { Decode-ZChar $zGridArr[$bestY,$bestX] $zBase $zStep $meanZ } else { $meanZ }
                $zPin = if ($null -ne $pin["oz"]) { [double]$pin["oz"] } else { $zTgt }
                $chUse = if ([Math]::Abs($zPin - $zTgt) -gt 2.5) { 's' } else { 'o' }
                & $carveLine $gx $gy $bestX $bestY $chUse $zPin $zTgt
                $hThresh++; $modified = $true
            }
        }
    }

    # Recompute components after doorway threshold carving
    $cInfo = & $computeComponents

    # 4. Identify all target components that MUST connect to the main walkable graph:
    #    - mainCid (largest component)
    #    - seed component (default_Arrival)
    #    - every component touching ANY portal, quest, or POI pin (3x3 neighborhood)
    #    - every substantial landmass (>= 3% of total walkable cells) so large split zones (Tangleroot/Red Fens/Zawabi/etc.) connect!
    $mustConnect = New-Object 'System.Collections.Generic.HashSet[int]'
    [void]$mustConnect.Add($cInfo.mainCid)
    foreach ($pin in $allPins) {
        $u = [double]$pin["u"]; $v = [double]$pin["v"]
        if ($u -lt 0 -or $u -gt $W -or $v -lt 0 -or $v -gt $H) { continue }
        $gx = [Math]::Max(0, [Math]::Min($nC - 1, [int][Math]::Floor(($u / $W) * $nC)))
        $gy = [Math]::Max(0, [Math]::Min($nR - 1, [int][Math]::Floor(($v / $H) * $nR)))
        $pinComp = 0
        for ($dy = -1; $dy -le 1 -and $pinComp -eq 0; $dy++) {
            for ($dx = -1; $dx -le 1; $dx++) {
                $nx = $gx + $dx; $ny = $gy + $dy
                if ($nx -ge 0 -and $nx -lt $nC -and $ny -ge 0 -and $ny -lt $nR -and $cInfo.comp[$ny,$nx] -gt 0) {
                    $pinComp = $cInfo.comp[$ny,$nx]; break
                }
            }
        }
        if ($pinComp -gt 0) { [void]$mustConnect.Add($pinComp) }
    }
    $minLandmass = [Math]::Max(25, [int]($cInfo.totalWalk * 0.03))
    for ($ci = 1; $ci -lt $cInfo.sizes.Count; $ci++) {
        if ($cInfo.sizes[$ci] -ge $minLandmass) { [void]$mustConnect.Add($ci) }
    }

    if ($mustConnect.Count -gt 1) {
        # Precompute boundary cells for each target component (massive speedup over full cell pairs!)
        $bndByComp = @{}
        foreach ($cid in $mustConnect) {
            $blist = New-Object 'System.Collections.Generic.List[int]'
            foreach ($flat in $cInfo.cells[$cid]) {
                $cy = [int][Math]::Floor($flat / $nC); $cx = $flat % $nC
                $isBnd = $false
                for ($k = 0; $k -lt 4; $k++) {
                    $nx = $cx + $dx8[$k]; $ny = $cy + $dy8[$k]
                    if ($nx -lt 0 -or $nx -ge $nC -or $ny -lt 0 -or $ny -ge $nR -or -not (Is-WalkChar $grid[$ny,$nx])) { $isBnd = $true; break }
                }
                if ($isBnd) { $blist.Add($flat) }
            }
            if ($blist.Count -eq 0) { $blist = $cInfo.cells[$cid] }
            # Cap sample to <= 350 evenly spaced boundary cells for fast O(B1*B2) pairing
            if ($blist.Count -gt 350) {
                $sub = New-Object 'System.Collections.Generic.List[int]'
                $stride = [double]$blist.Count / 350.0
                for ($si = 0; $si -lt 350; $si++) { $sub.Add($blist[[int]($si * $stride)]) }
                $blist = $sub
            }
            $bndByComp[$cid] = $blist
        }

        # Prim's Minimum Spanning Bridge: connect closest remaining target component to the connected set!
        $connected = New-Object 'System.Collections.Generic.HashSet[int]'
        [void]$connected.Add($cInfo.mainCid)
        $remaining = New-Object 'System.Collections.Generic.List[int]'
        foreach ($cid in $mustConnect) { if ($cid -ne $cInfo.mainCid) { $remaining.Add($cid) } }

        while ($remaining.Count -gt 0) {
            $bestRemIdx = -1; $bestDist2 = 1e18
            $bAx = 0; $bAy = 0; $bBx = 0; $bBy = 0
            for ($ri = 0; $ri -lt $remaining.Count; $ri++) {
                $rcid = $remaining[$ri]
                $rBnd = $bndByComp[$rcid]
                foreach ($ccid in $connected) {
                    $cBnd = $bndByComp[$ccid]
                    foreach ($f1 in $rBnd) {
                        $y1 = [int][Math]::Floor($f1 / $nC); $x1 = $f1 % $nC
                        foreach ($f2 in $cBnd) {
                            $y2 = [int][Math]::Floor($f2 / $nC); $x2 = $f2 % $nC
                            $d2 = ($x1 - $x2)*($x1 - $x2) + ($y1 - $y2)*($y1 - $y2)
                            if ($d2 -lt $bestDist2) {
                                $bestDist2 = $d2; $bestRemIdx = $ri
                                $bAx = $x1; $bAy = $y1; $bBx = $x2; $bBy = $y2
                            }
                        }
                    }
                }
            }
            if ($bestRemIdx -lt 0) { break }
            $addCid = $remaining[$bestRemIdx]
            $remaining.RemoveAt($bestRemIdx)
            [void]$connected.Add($addCid)

            $zA = if ($zGridArr) { Decode-ZChar $zGridArr[$bAy,$bAx] $zBase $zStep $meanZ } else { $meanZ }
            $zB = if ($zGridArr) { Decode-ZChar $zGridArr[$bBy,$bBx] $zBase $zStep $meanZ } else { $meanZ }
            $bridgeLen = [Math]::Sqrt($bestDist2)
            $useWater = ($waterChannelHubs.Contains($hk) -and $bridgeLen -ge 4.0 -and [Math]::Abs($zB - $zA) -le 2.5)
            $chBr = if ($useWater) { 'w' } elseif ([Math]::Abs($zB - $zA) -gt 2.5) { 's' } else { 'o' }
            & $carveLine $bAx $bAy $bBx $bBy $chBr $zA $zB
            $hBridge++; $modified = $true
        }
    }

    if ($modified) {
        # Serialize updated grid & zGrid back into hub chunk (UTF-8 No BOM)
        $outGrid = New-Object string[] $nR
        for ($y = 0; $y -lt $nR; $y++) {
            $sb = New-Object System.Text.StringBuilder $nC
            for ($x = 0; $x -lt $nC; $x++) { $gch = $grid[$y,$x]; [void]$sb.Append($gch) }
            $outGrid[$y] = $sb.ToString()
        }
        $ng["grid"] = [string[]]$outGrid
        if ($zGridArr) {
            $outZ = New-Object string[] $nR
            for ($y = 0; $y -lt $nR; $y++) {
                $sb = New-Object System.Text.StringBuilder $nC
                for ($x = 0; $x -lt $nC; $x++) { $zch = $zGridArr[$y,$x]; [void]$sb.Append($zch) }
                $outZ[$y] = $sb.ToString()
            }
            $ng["zGrid"] = [string[]]$outZ
        }
        $json = ConvertTo-Json -InputObject $hub -Compress -Depth 20
        [IO.File]::WriteAllText($chAbs, ($prefix + $json + $suffix), $utf8NoBom)
        $fixedHubs++
        $totalBridges += $hBridge
        $totalThresholds += $hThresh
        $totalSnappedPortals += $hSnap
        $totalStrippedBleed += $hBleed
        Write-Host ("  [FIXED] {0,-28} | snap={1} bleed={2,2} thresh={3,2} bridges={4,2}" -f $hk, $hSnap, $hBleed, $hThresh, $hBridge)
    }
}

Write-Host ""
Write-Host ("Done! Updated {0} hub chunk(s): snappedPortals={1}, strippedBleedPins={2}, doorwayThresholds={3}, spanningBridges={4}" -f `
    $fixedHubs, $totalSnappedPortals, $totalStrippedBleed, $totalThresholds, $totalBridges)
