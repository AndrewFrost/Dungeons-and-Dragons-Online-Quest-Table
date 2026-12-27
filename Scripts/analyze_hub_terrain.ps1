# Automated DDO Hub Map Terrain Analyzer (Multi-Z Weighted Navigation Grid)
# Usage: powershell -ExecutionPolicy Bypass -File Scripts\analyze_hub_terrain.ps1 -Hub Marketplace
param(
    [string]$Hub = "Marketplace",
    [int]$CellSize = 10,
    [string]$PreviewOut = ""
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$imgMap = @{
    "Marketplace" = Join-Path $root "Images\Maps\marketplace.jpg"
}
if (-not $imgMap.ContainsKey($Hub)) { throw "Hub '$Hub' not yet configured in analyze_hub_terrain.ps1" }
$imgPath = $imgMap[$Hub]
if (-not (Test-Path $imgPath)) { throw "Missing map image: $imgPath" }

$bmp = New-Object System.Drawing.Bitmap($imgPath)
$W = $bmp.Width
$H = $bmp.Height
$cols = [int][Math]::Ceiling($W / [double]$CellSize)
$rows = [int][Math]::Ceiling($H / [double]$CellSize)

# Fast pixel lock
$rect = New-Object System.Drawing.Rectangle(0, 0, $W, $H)
$bd = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$stride = $bd.Stride
$buf = New-Object byte[] ($stride * $H)
[System.Runtime.InteropServices.Marshal]::Copy($bd.Scan0, $buf, 0, $buf.Length)
$bmp.UnlockBits($bd)

# Extract ALL hub quest, portal, AND service/NPC POI coordinates from JavaScript/hub_Maps.js (NPCs stand in passable terrain!)
$hubJs = [System.IO.File]::ReadAllText((Join-Path $root "JavaScript\hub_Maps.js"))
$anchors = New-Object System.Collections.ArrayList
foreach ($m in [regex]::Matches($hubJs, '\{\s*(?:key|name)\s*:\s*"([^"]+)"[^\}]+?\bu\s*:\s*([0-9.]+)\s*,\s*v\s*:\s*([0-9.]+)')) {
    [void]$anchors.Add([PSCustomObject]@{
        Label = $m.Groups[1].Value
        U = [double]$m.Groups[2].Value
        V = [double]$m.Groups[3].Value
    })
}

# Step 1 & 2: Classify every cell (cols x rows) using HSV/RGB DDO terrain heuristics (ignoring saturated map UI icons)
$grid = New-Object 'char[,]' $rows, $cols
$rawScore = New-Object 'double[,]' $rows, $cols

for ($gy = 0; $gy -lt $rows; $gy++) {
    $y0 = $gy * $CellSize
    $y1 = [Math]::Min($H - 1, $y0 + $CellSize - 1)
    for ($gx = 0; $gx -lt $cols; $gx++) {
        $x0 = $gx * $CellSize
        $x1 = [Math]::Min($W - 1, $x0 + $CellSize - 1)

        $nValid = 0
        $nRoof = 0
        $nDark = 0
        $nWater = 0
        $nOpen = 0
        $nStoneBridge = 0
        $sumLum = 0.0

        for ($py = $y0; $py -le $y1; $py++) {
            $rowOff = $py * $stride
            for ($px = $x0; $px -le $x1; $px++) {
                $idx = $rowOff + $px * 3
                $b = [int]$buf[$idx]
                $g = [int]$buf[$idx + 1]
                $r = [int]$buf[$idx + 2]

                $maxC = [Math]::Max($r, [Math]::Max($g, $b))
                $minC = [Math]::Min($r, [Math]::Min($g, $b))
                $delta = $maxC - $minC
                $sat = if ($maxC -gt 0) { $delta / [double]$maxC } else { 0.0 }
                $lum = (0.299 * $r + 0.587 * $g + 0.114 * $b) / 255.0

                # Ignore bright saturated map UI icons (yellow quest chalices/doors, green compasses, blue/cyan trainer/pawn icons, bright red raid icons)
                $isUiIcon = ($sat -gt 0.58 -and $maxC -gt 135) -or ($g -gt 150 -and $g -gt $r + 35 -and $g -gt $b + 35) -or ($b -gt 150 -and $b -gt $r + 45)
                if ($isUiIcon) { continue }

                $nValid++
                $sumLum += $lum

                # Detect DDO terracotta / burnt-orange building roofs (calibrated midpoint between warm tan cobble & rust roofs)
                $isTerracotta = ($r -gt $g + 18) -and ($r -gt $b + 34) -and ($sat -gt 0.29) -and ($lum -gt 0.12) -and ($lum -lt 0.60)
                # Detect dark interior walls / deep cliff shadows
                $isDarkWall = ($lum -lt 0.155)
                # Detect swimmable teal/blue water
                $isWater = ($b -gt $r + 14) -and ($g -gt $r + 8) -and ($sat -gt 0.20) -and ($lum -lt 0.55)
                # Detect pale neutral grey stone (bridges/plazas)
                $isPaleStone = ($lum -gt 0.42) -and ($sat -lt 0.22)

                if ($isDarkWall) { $nDark++ }
                elseif ($isTerracotta) { $nRoof++ }
                elseif ($isWater) { $nWater++ }
                elseif ($isPaleStone) { $nStoneBridge++; $nOpen++ }
                else { $nOpen++ }
            }
        }

        if ($nValid -lt 8) {
            $grid[$gy, $gx] = 'o'
            continue
        }
        $avgLum = $sumLum / $nValid
        $roofFrac = $nRoof / [double]$nValid
        $darkFrac = $nDark / [double]$nValid
        $waterFrac = $nWater / [double]$nValid
        $blockedFrac = $roofFrac + $darkFrac
        $rawScore[$gy, $gx] = $blockedFrac

        if ($waterFrac -ge 0.45) {
            $grid[$gy, $gx] = 'w'
        } elseif ($darkFrac -ge 0.56 -and $avgLum -lt 0.19) {
            # Very dark tall masonry walls / deep sheer cliffs stay truly impassable
            $grid[$gy, $gx] = '.'
        } elseif ($roofFrac -ge 0.44 -or ($blockedFrac -ge 0.62 -and $roofFrac -ge 0.25)) {
            # Interior warm terracotta / lower building roofs are jumpable ('j', Z=1 climbable at high Jump) rather than absolute walls!
            $grid[$gy, $gx] = 'j'
        } elseif ($darkFrac -ge 0.62) {
            $grid[$gy, $gx] = '.'
        } else {
            $grid[$gy, $gx] = 'o'
        }
    }
}

# Step 2b: Hub-specific playable hull & major Z-layer architectural features (Bridges, Tent Platform, Ramps/Stairs)
if ($Hub -eq "Marketplace") {
    # Outer playable curtain-wall polygon (excludes surrounding decorative Stormreach parchment)
    $hull = @(
        @(275, 92), @(422, 95), @(456, 152), @(535, 198), @(604, 240), @(708, 286),
        @(716, 405), @(612, 435), @(608, 520), @(538, 535), @(470, 588), @(345, 588),
        @(235, 578), @(166, 540), @(155, 465), @(106, 435), @(108, 378), @(160, 362),
        @(150, 298), @(162, 200), @(212, 145)
    )
    function Test-PointInPoly([double]$px, [double]$py, $poly) {
        $inside = $false
        $n = $poly.Count
        $j = $n - 1
        for ($i = 0; $i -lt $n; $i++) {
            $xi = [double]$poly[$i][0]; $yi = [double]$poly[$i][1]
            $xj = [double]$poly[$j][0]; $yj = [double]$poly[$j][1]
            if ((($yi -gt $py) -ne ($yj -gt $py)) -and ($px -lt ($xj - $xi) * ($py - $yi) / ($yj - $yi + 1e-9) + $xi)) {
                $inside = -not $inside
            }
            $j = $i
        }
        return $inside
    }
    for ($gy = 0; $gy -lt $rows; $gy++) {
        $cy = ($gy + 0.5) * $CellSize
        for ($gx = 0; $gx -lt $cols; $gx++) {
            $cx = ($gx + 0.5) * $CellSize
            if (-not (Test-PointInPoly $cx $cy $hull)) {
                $grid[$gy, $gx] = '.'
            }
        }
    }

    # Open the central Market Bazaar Tent interior & ring (red striped canvas roof looked terracotta to HSV!)
    # AND define Marketplace's real multi-Z-layer bridges/platforms:
            #   'b' = Z=1 elevated platform (one-way drop-down to Z=0)
            #   'u' = Z=1 overpass WITH Z=0 walkable street underneath (can walk under on Z=0, cross on top on Z=1, or drop off Z=1 -> Z=0!)
            #   's' = Two-way Stairs / Ramp linking Z=0 <-> Z=1
    for ($gy = 0; $gy -lt $rows; $gy++) {
        $cy = ($gy + 0.5) * $CellSize
        for ($gx = 0; $gx -lt $cols; $gx++) {
            $cx = ($gx + 0.5) * $CellSize

            # 1. Central Bazaar Tent Raised Platform (Z=1, circle cx=433, cy=350, r=46)
            # AND surrounding open elevated terraced apron (r=46..74: walkable/jumpable 'j' ring!)
            $dTent = [Math]::Sqrt(($cx - 433.0)*($cx - 433.0) + ($cy - 350.0)*($cy - 350.0))
            if ($dTent -le 46.0) {
                $grid[$gy, $gx] = 'b'
            } elseif ($dTent -le 74.0) {
                # Open stepped terrace ring around the Marketplace Tent — easily jumped onto from surrounding plazas!
                $grid[$gy, $gx] = 'j'
            }

            # 2. West Stone Overpass Bridge (Z=1 overpass WITH Z=0 walkable underpass street below!)
            if ($cx -ge 232 -and $cx -le 378 -and $cy -ge 338 -and $cy -le 362) {
                $grid[$gy, $gx] = 'u'
            }
            if (($cx -ge 210 -and $cx -lt 232 -and $cy -ge 336 -and $cy -le 366) -or
                ($cx -gt 372 -and $cx -le 394 -and $cy -ge 336 -and $cy -le 366)) {
                $grid[$gy, $gx] = 's'
            }

            # 3. North Stone Overpass Bridge (Z=1 overpass with Z=0 underpass beneath!)
            if ($cx -ge 412 -and $cx -le 436 -and $cy -ge 235 -and $cy -le 298) {
                $grid[$gy, $gx] = 'u'
            }
            if (($cx -ge 410 -and $cx -le 438 -and $cy -ge 218 -and $cy -lt 235) -or
                ($cx -ge 410 -and $cx -le 440 -and $cy -gt 298 -and $cy -le 312)) {
                $grid[$gy, $gx] = 's'
            }

            # 4. South Stone Overpass Bridge (Z=1 overpass with Z=0 underpass beneath!)
            if ($cx -ge 428 -and $cx -le 446 -and $cy -ge 400 -and $cy -le 474) {
                $grid[$gy, $gx] = 'u'
            }
            if (($cx -ge 424 -and $cx -le 450 -and $cy -ge 390 -and $cy -lt 400) -or
                ($cx -ge 424 -and $cx -le 450 -and $cy -gt 474 -and $cy -le 492)) {
                $grid[$gy, $gx] = 's'
            }

            # 5. East Bazaar Stairs (connects Bazaar Tent East Z=1 <-> East Street / Freshen / Redfang Z=0)
            if ($cx -ge 474 -and $cx -le 496 -and $cy -ge 340 -and $cy -le 368) {
                $grid[$gy, $gx] = 's'
            }

            # 6. Clear the walkable NE archway passage into Catacombs/Cannith courtyard
            if ($cx -ge 544 -and $cx -le 584 -and $cy -ge 312 -and $cy -le 346) {
                $grid[$gy, $gx] = 'o'
            }
            # 7. Clear open street plazas (Class Trainers, Sane Asylum west lane, NW terrace ramp, Jorasco NE ramp, East Stairs landing, East Boulevard to Phoenix, SE alcove interior)
            if (($cx -ge 372 -and $cx -le 465 -and $cy -ge 500 -and $cy -le 565) -or
                ($cx -ge 115 -and $cx -le 195 -and $cy -ge 395 -and $cy -le 422) -or
                ($cx -ge 195 -and $cx -le 265 -and $cy -ge 155 -and $cy -le 235) -or
                ($cx -ge 458 -and $cx -le 516 -and $cy -ge 215 -and $cy -le 282) -or
                ($cx -ge 496 -and $cx -le 518 -and $cy -ge 340 -and $cy -le 372) -or
                ($cx -ge 522 -and $cx -le 552 -and $cy -ge 382 -and $cy -le 460) -or
                ($cx -ge 550 -and $cx -le 595 -and $cy -ge 470 -and $cy -le 518)) {
                if ($grid[$gy, $gx] -eq '.' -or $grid[$gy, $gx] -eq 'j') { $grid[$gy, $gx] = 'o' }
            }

            # 8. True tall insurmountable interior obstacles:
            # 8a. Tall Marketplace Bank building facade (west of West Bridge ramp)
            if (($cx -ge 198 -and $cx -le 224 -and $cy -ge 366 -and $cy -le 394) -or
                ($cx -ge 182 -and $cx -le 208 -and $cy -ge 298 -and $cy -le 332)) {
                $grid[$gy, $gx] = '.'
            }
            # 8b. Solid stone octagonal perimeter towers
            $dTowerSE  = [Math]::Sqrt(($cx - 492.0)*($cx - 492.0) + ($cy - 515.0)*($cy - 515.0))
            $dTowerNE  = [Math]::Sqrt(($cx - 588.0)*($cx - 588.0) + ($cy - 424.0)*($cy - 424.0))
            $dTowerSW1 = [Math]::Sqrt(($cx - 297.0)*($cx - 297.0) + ($cy - 565.0)*($cy - 565.0))
            $dTowerSW2 = [Math]::Sqrt(($cx - 220.0)*($cx - 220.0) + ($cy - 565.0)*($cy - 565.0))
            if ($dTowerSE -le 20.0 -or $dTowerNE -le 22.0 -or $dTowerSW1 -le 17.0 -or $dTowerSW2 -le 17.0) { $grid[$gy, $gx] = '.' }

            # 8c. Southeastern tucked corner (MIA / Sunken Sewer / Covered Culvert / Steam Tunnels):
            # Walled off on its NORTH side (y=458..469, x=550..612) and WEST side (x=530..549, y=480..528),
            # with ONLY the east-to-west stairs near the north side on the west (x=520..555, y=468..479) open!
            if (($cx -ge 550 -and $cx -le 612 -and $cy -ge 458 -and $cy -le 469) -or
                ($cx -ge 530 -and $cx -le 549 -and $cy -ge 480 -and $cy -le 528)) {
                $grid[$gy, $gx] = '.'
            }
            if ($cx -ge 520 -and $cx -le 555 -and $cy -ge 468 -and $cy -le 479) {
                $grid[$gy, $gx] = 'o'
            }

            # 8d. Proof is in the Poison sunken enclosure:
            # Closed off on WEST (x=312..328, y=496..552), SOUTH (y=540..558, x=316..372), EAST (x=360..374, y=492..546),
            # plus inner divider just north of Proof door (x=340..358, y=500..516).
            # Open ONLY along the northern path from near Devil Assault (x=330..348, y=482..499) -> south to quest giver (x=330..339, y=500..538) -> east (x=330..358, y=530..539) -> north to Proof entrance (x=340..358, y=518..532)!
            if (($cx -ge 312 -and $cx -le 328 -and $cy -ge 496 -and $cy -le 552) -or
                ($cx -ge 316 -and $cx -le 372 -and $cy -ge 540 -and $cy -le 558) -or
                ($cx -ge 360 -and $cx -le 374 -and $cy -ge 492 -and $cy -le 546) -or
                ($cx -ge 340 -and $cx -le 358 -and $cy -ge 500 -and $cy -le 516)) {
                $grid[$gy, $gx] = '.'
            }
            if (($cx -ge 330 -and $cx -le 348 -and $cy -ge 482 -and $cy -le 499) -or
                ($cx -ge 330 -and $cx -le 339 -and $cy -ge 500 -and $cy -le 539) -or
                ($cx -ge 330 -and $cx -le 358 -and $cy -ge 530 -and $cy -le 539) -or
                ($cx -ge 340 -and $cx -le 358 -and $cy -ge 518 -and $cy -le 532)) {
                $grid[$gy, $gx] = 'o'
            }
        }
    }
}

# Step 3: Ensure every calibrated quest, portal, AND service/NPC POI sits in passable terrain (never blocked!)
foreach ($a in $anchors) {
    $gx = [Math]::Max(0, [Math]::Min($cols - 1, [int][Math]::Floor($a.U / $CellSize)))
    $gy = [Math]::Max(0, [Math]::Min($rows - 1, [int][Math]::Floor($a.V / $CellSize)))
    if ($grid[$gy, $gx] -eq '.' -or $grid[$gy, $gx] -eq 'j') {
        $grid[$gy, $gx] = 'o'
    }
    foreach ($d in @(@(1,0),@(-1,0),@(0,1),@(0,-1))) {
        $nx = $gx + $d[0]; $ny = $gy + $d[1]
        if ($nx -ge 0 -and $nx -lt $cols -and $ny -ge 0 -and $ny -lt $rows -and $grid[$ny, $nx] -eq '.') {
            # Preserve explicit solid enclosure walls around SE corner & Proof is in the Poison!
            $ncx = ($nx + 0.5) * $CellSize; $ncy = ($ny + 0.5) * $CellSize
            $isHardWall = ($Hub -eq "Marketplace") -and (
                ($ncx -ge 550 -and $ncx -le 612 -and $ncy -ge 458 -and $ncy -le 469) -or
                ($ncx -ge 530 -and $ncx -le 549 -and $ncy -ge 480 -and $ncy -le 528) -or
                ($ncx -ge 312 -and $ncx -le 328 -and $ncy -ge 496 -and $ncy -le 552) -or
                ($ncx -ge 316 -and $ncx -le 372 -and $ncy -ge 540 -and $ncy -le 558) -or
                ($ncx -ge 360 -and $ncx -le 374 -and $ncy -ge 492 -and $ncy -le 546) -or
                ($ncx -ge 340 -and $ncx -le 358 -and $ncy -ge 500 -and $ncy -le 516)
            )
            if (-not $isHardWall -and $rawScore[$ny, $nx] -lt 0.80) { $grid[$ny, $nx] = 'o' }
        }
    }
}

# Step 4: Morphological clean-up (fill 1-cell isolated pinholes inside walkable streets, remove isolated 1-cell floating dots)
$copy = $grid.Clone()
for ($gy = 1; $gy -lt $rows - 1; $gy++) {
    for ($gx = 1; $gx -lt $cols - 1; $gx++) {
        $c = $copy[$gy, $gx]
        $openNb = 0
        for ($dy = -1; $dy -le 1; $dy++) {
            for ($dx = -1; $dx -le 1; $dx++) {
                if ($dx -eq 0 -and $dy -eq 0) { continue }
                $ny = $gy + $dy; $nx = $gx + $dx
                if ($copy[$ny, $nx] -ne '.') { $openNb++ }
            }
        }
        if ($c -eq '.' -and $openNb -ge 7) { $grid[$gy, $gx] = 'o' }
        elseif ($c -eq 'o' -and $openNb -le 1) { $grid[$gy, $gx] = '.' }
    }
}

# Step 5: Connected-component flood-fill from main arrival anchor so unreachable pockets become '.'
$seedX = [int][Math]::Floor(410 / $CellSize)
$seedY = [int][Math]::Floor(550 / $CellSize)
$visited = New-Object 'bool[,]' $rows, $cols
$q = New-Object 'System.Collections.Generic.Queue[int]'
if ($grid[$seedY, $seedX] -eq '.') { $grid[$seedY, $seedX] = 'o' }
$visited[$seedY, $seedX] = $true
$q.Enqueue($seedY * $cols + $seedX)
while ($q.Count -gt 0) {
    $cur = $q.Dequeue()
    $cy = [int][Math]::Floor($cur / $cols)
    $cx = $cur % $cols
    foreach ($d in @(@(1,0),@(-1,0),@(0,1),@(0,-1),@(1,1),@(-1,1),(1,-1),(-1,-1))) {
        $nx = $cx + $d[0]; $ny = $cy + $d[1]
        if ($nx -ge 0 -and $nx -lt $cols -and $ny -ge 0 -and $ny -lt $rows -and -not $visited[$ny, $nx] -and $grid[$ny, $nx] -ne '.') {
            $visited[$ny, $nx] = $true
            $q.Enqueue($ny * $cols + $nx)
        }
    }
}
for ($gy = 0; $gy -lt $rows; $gy++) {
    for ($gx = 0; $gx -lt $cols; $gx++) {
        if ($grid[$gy, $gx] -ne '.' -and -not $visited[$gy, $gx]) {
            $grid[$gy, $gx] = '.'
        }
    }
}

# Step 6: Tag soft wall-buffer cells 'r' (weight 1.25) on Z=0 cells orthogonally touching a wall '.'
$snap = $grid.Clone()
for ($gy = 1; $gy -lt $rows - 1; $gy++) {
    for ($gx = 1; $gx -lt $cols - 1; $gx++) {
        if ($snap[$gy, $gx] -ne 'o') { continue }
        $py1 = $gy - 1; $py2 = $gy + 1; $px1 = $gx - 1; $px2 = $gx + 1
        $touchesWall = ($snap[$py1,$gx] -eq '.' -or $snap[$py2,$gx] -eq '.' -or $snap[$gy,$px1] -eq '.' -or $snap[$gy,$px2] -eq '.')
        if ($touchesWall) { $grid[$gy, $gx] = 'r' }
    }
}

# Stats
$counts = @{ '.' = 0; 'o' = 0; 'r' = 0; 'w' = 0; 'b' = 0; 'u' = 0; 's' = 0; 'j' = 0 }
$gridLines = New-Object System.Collections.ArrayList
for ($gy = 0; $gy -lt $rows; $gy++) {
    $sb = New-Object System.Text.StringBuilder
    for ($gx = 0; $gx -lt $cols; $gx++) {
        $ch = [string]$grid[$gy, $gx]
        $counts[$ch]++
        [void]$sb.Append($ch)
    }
    [void]$gridLines.Add($sb.ToString())
}
$walkableTotal = $counts['o'] + $counts['r'] + $counts['w'] + $counts['b'] + $counts['u'] + $counts['s'] + $counts['j']
$multiZNodes = $walkableTotal + $counts['u'] + $counts['s']
Write-Host "Hub: $Hub | Image: ${W}x${H} | Grid: ${cols}x${rows} (cell=${CellSize}px)"
Write-Host "Walkable/Jumpable cells: $walkableTotal (Z-expanded nodes: $multiZNodes)"
Write-Host "Breakdown: open(o)=$($counts['o']) buffer(r)=$($counts['r']) jumpable(j)=$($counts['j']) raised(b)=$($counts['b']) overpass+underpass(u)=$($counts['u']) stairs(s)=$($counts['s']) water(w)=$($counts['w']) blocked(.)=$($counts['.'])"

# Verify every anchor is still reachable
$unreach = 0
foreach ($a in $anchors) {
    $gx = [Math]::Max(0, [Math]::Min($cols - 1, [int][Math]::Floor($a.U / $CellSize)))
    $gy = [Math]::Max(0, [Math]::Min($rows - 1, [int][Math]::Floor($a.V / $CellSize)))
    if ($grid[$gy, $gx] -eq '.') {
        Write-Host "  WARNING: Unreachable anchor $($a.Label) at ($($a.U), $($a.V)) -> cell ($gx,$gy)"
        $unreach++
    }
}
Write-Host "Anchors checked: $($anchors.Count) | Unreachable: $unreach"

# Write compact JSON payload for embedding into JavaScript/hub_Maps.js
$outJson = [PSCustomObject]@{
    hub = $Hub
    cellSize = $CellSize
    cols = $cols
    rows = $rows
    walkableNodes = $multiZNodes
    grid = $gridLines
}
$jsonOutPath = Join-Path $root "wiki_exports\navgrid_$($Hub.ToLower()).json"
$outJson | ConvertTo-Json -Depth 4 | Set-Content -Path $jsonOutPath -Encoding UTF8
Write-Host "Saved navgrid to $jsonOutPath"

# Optional preview PNG rendered directly with GDI+
if ($PreviewOut) {
    $vis = New-Object System.Drawing.Bitmap($W, $H)
    $gVis = [System.Drawing.Graphics]::FromImage($vis)
    $gVis.DrawImage($bmp, 0, 0, $W, $H)

    $brushes = @{
        '.' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(140, 220, 38, 38))   # Red = blocked roof/wall
        'o' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(62, 34, 197, 94))    # Soft Green = open Z=0
        'r' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(52, 134, 239, 172))  # Light Green = wall-buffer Z=0
        'w' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(115, 14, 165, 233))  # Blue = water
        'b' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(135, 34, 211, 238))  # Cyan = Z=1 platform (1-way drop)
        'u' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(145, 168, 85, 247))  # Violet = Z=1 overpass + Z=0 underpass
        's' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(185, 250, 204, 21))  # Bright Gold = 2-way Stairs/Ramp
        'j' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(110, 249, 115, 22))  # Amber-Orange = Jumpable Terrace / Low Roof (Z=1)
    }
    $gridPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(35, 255, 255, 255), 1)

    for ($gy = 0; $gy -lt $rows; $gy++) {
        for ($gx = 0; $gx -lt $cols; $gx++) {
            $ch = [string]$grid[$gy, $gx]
            $rx = $gx * $CellSize; $ry = $gy * $CellSize
            $gVis.FillRectangle($brushes[$ch], $rx, $ry, $CellSize, $CellSize)
            if ($ch -ne '.') {
                $gVis.DrawRectangle($gridPen, $rx, $ry, $CellSize, $CellSize)
            }
        }
    }

    # Draw anchors
    $qBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
    $qPen = New-Object System.Drawing.Pen([System.Drawing.Color]::Black, 2)
    foreach ($a in $anchors) {
        $gVis.FillEllipse($qBrush, [float]($a.U - 3.5), [float]($a.V - 3.5), 7, 7)
        $gVis.DrawEllipse($qPen, [float]($a.U - 3.5), [float]($a.V - 3.5), 7, 7)
    }

    $gVis.Dispose()
    $vis.Save($PreviewOut, [System.Drawing.Imaging.ImageFormat]::Png)
    $vis.Dispose()
    Write-Host "Saved visual terrain preview to $PreviewOut"
}
$bmp.Dispose()
