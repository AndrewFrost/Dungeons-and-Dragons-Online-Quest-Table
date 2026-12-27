# Automated DDO Hub Map Terrain Analyzer (Multi-Z Weighted Navigation Grid)
# Supports all 13 cropped Compendium hub maps individually or via `-Hub All`.
# Usage:
#   powershell -ExecutionPolicy Bypass -File Scripts\analyze_hub_terrain.ps1 -Hub Marketplace
#   powershell -ExecutionPolicy Bypass -File Scripts\analyze_hub_terrain.ps1 -Hub All -PreviewDir <outDir>
param(
    [string]$Hub = "Marketplace",
    [int]$CellSize = 0,
    [string]$PreviewOut = "",
    [string]$PreviewDir = "",
    [string]$CalibrationsPath = ""
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
if (-not $CalibrationsPath) {
    $CalibrationsPath = Join-Path $root "wiki_exports\hub_calibrations.json"
}

$calList = @()
if (Test-Path $CalibrationsPath) {
    $calList = Get-Content $CalibrationsPath -Raw | ConvertFrom-Json
}
$calByHub = @{}
foreach ($c in $calList) { $calByHub[$c.hub] = $c }

$hubDefs = [ordered]@{
    "Marketplace" = @{
        slug = "marketplace"; img = "Images\Maps\marketplace.jpg"; cell = 10; style = "parchment";
        seed = @(410, 550);
        hull = @(
            @(275, 92), @(422, 95), @(456, 152), @(535, 198), @(604, 240), @(708, 286),
            @(716, 405), @(612, 435), @(608, 520), @(538, 535), @(470, 588), @(345, 588),
            @(235, 578), @(166, 540), @(155, 465), @(106, 435), @(108, 378), @(160, 362),
            @(150, 298), @(162, 200), @(212, 145)
        )
    }
    "Harbor" = @{
        slug = "harbor"; img = "Images\Maps\harbor.jpg"; cell = 12; style = "parchment_water";
        seed = @(515, 560);
        hull = @(
            @(540, 26), @(755, 26), @(855, 70), @(988, 95), @(992, 685), @(870, 715),
            @(715, 720), @(655, 745), @(430, 705), @(380, 625), @(370, 495), @(340, 445),
            @(348, 385), @(368, 305), @(415, 248), @(475, 215), @(530, 140)
        )
    }
    "Eveningstar" = @{
        slug = "eveningstar"; img = "Images\Maps\eveningstar.jpg"; cell = 14; style = "woodland_river";
        seed = @(395, 575);
        hull = @(
            @(18, 220), @(245, 205), @(530, 175), @(685, 65), @(865, 95), @(1035, 140),
            @(1020, 310), @(855, 360), @(760, 560), @(705, 860), @(620, 1025), @(495, 1075),
            @(330, 1090), @(205, 1035), @(45, 960), @(15, 660), @(15, 390)
        )
    }
    "The Twelve" = @{
        slug = "the_twelve"; img = "Images\Maps\the_twelve.jpg"; cell = 12; style = "twelve_lava";
        seed = @(525, 215);
        hull = @(
            @(385, 75), @(595, 75), @(715, 165), @(810, 285), @(775, 435), @(665, 555),
            @(485, 605), @(320, 565), @(165, 525), @(160, 465), @(220, 330), @(305, 195), @(370, 130)
        )
    }
    "House Jorasco" = @{
        slug = "house_jorasco"; img = "Images\Maps\house_jorasco.jpg"; cell = 10; style = "jorasco_canals";
        seed = @(315, 355);
        hull = @(
            @(290, 4), @(368, 4), @(450, 28), @(518, 128), @(495, 215), @(455, 275), @(530, 305),
            @(612, 378), @(605, 460), @(530, 515), @(342, 522), @(230, 480), @(62, 412),
            @(60, 260), @(122, 192), @(230, 232), @(232, 155)
        )
    }
    "House Phiarlan" = @{
        slug = "house_phiarlan"; img = "Images\Maps\house_phiarlan.jpg"; cell = 10; style = "parchment";
        seed = @(310, 290);
        hull = @(
            @(265, 16), @(345, 16), @(465, 95), @(538, 172), @(628, 278), @(625, 418),
            @(492, 495), @(365, 515), @(142, 522), @(85, 468), @(85, 360), @(48, 245),
            @(62, 130), @(145, 78), @(242, 72)
        )
    }
    "House Kundarak" = @{
        slug = "house_kundarak"; img = "Images\Maps\house_kundarak.jpg"; cell = 12; style = "kundarak_chasm";
        seed = @(355, 610);
        hull = @(
            @(452, 115), @(735, 108), @(915, 125), @(945, 285), @(895, 460), @(800, 525),
            @(625, 505), @(555, 565), @(548, 675), @(455, 705), @(370, 775), @(172, 775),
            @(165, 640), @(212, 545), @(210, 395), @(302, 295), @(378, 308), @(415, 225)
        )
    }
    "House Deneith" = @{
        slug = "house_deneith"; img = "Images\Maps\house_deneith.jpg"; cell = 12; style = "deneith_water";
        seed = @(325, 460);
        hull = @(
            @(165, 45), @(325, 38), @(395, 185), @(465, 115), @(710, 108), @(795, 145),
            @(845, 165), @(845, 280), @(760, 345), @(665, 360), @(475, 468), @(465, 565),
            @(215, 575), @(125, 505), @(125, 355), @(30, 305), @(35, 205), @(115, 185)
        )
    }
    "House Cannith" = @{
        slug = "house_cannith"; img = "Images\Maps\house_cannith.jpg"; cell = 12; style = "parchment";
        seed = @(345, 345);
        hull = @(
            @(395, 58), @(585, 72), @(672, 155), @(688, 355), @(685, 588), @(595, 672),
            @(315, 672), @(232, 610), @(158, 512), @(155, 232), @(252, 128)
        )
    }
    "Korthos" = @{
        slug = "korthos_village"; img = "Images\Maps\korthos_village.jpg"; cell = 10; style = "void_water";
        seed = @(275, 320);
        hull = $null
    }
    "Sharn" = @{
        slug = "sharn"; img = "Images\Maps\sharn.jpg"; cell = 10; style = "sharn_void";
        seed = @(155, 200);
        hull = $null
    }
    "Lordsmarch Plaza" = @{
        slug = "lordsmarch"; img = "Images\Maps\lordsmarch.jpg"; cell = 6; style = "lordsmarch_void";
        seed = @(140, 128);
        hull = $null
    }
    "Gatekeeper's Grove" = @{
        slug = "gatekeepers_grove"; img = "Images\Maps\gatekeepers_grove.jpg"; cell = 8; style = "grove_void";
        seed = @(242, 195);
        hull = $null
    }
}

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

function Get-DistToSeg([double]$px, [double]$py, [double]$x1, [double]$y1, [double]$x2, [double]$y2) {
    $dx = $x2 - $x1; $dy = $y2 - $y1
    $l2 = $dx * $dx + $dy * $dy
    if ($l2 -le 1e-6) { return [Math]::Sqrt(($px - $x1)*($px - $x1) + ($py - $y1)*($py - $y1)) }
    $t = [Math]::Max(0.0, [Math]::Min(1.0, (($px - $x1)*$dx + ($py - $y1)*$dy) / $l2))
    $projX = $x1 + $t * $dx; $projY = $y1 + $t * $dy
    return [Math]::Sqrt(($px - $projX)*($px - $projX) + ($py - $projY)*($py - $projY))
}

function Analyze-SingleHub([string]$hubName, [int]$overrideCell, [string]$outPng) {
    if (-not $hubDefs.Contains($hubName)) { throw "Hub '$hubName' not configured in analyze_hub_terrain.ps1" }
    $def = $hubDefs[$hubName]
    $cs = if ($overrideCell -gt 0) { $overrideCell } else { [int]$def.cell }
    $imgPath = Join-Path $root $def.img
    if (-not (Test-Path $imgPath)) { throw "Missing map image: $imgPath" }

    $bmp = New-Object System.Drawing.Bitmap($imgPath)
    $W = $bmp.Width
    $H = $bmp.Height
    $cols = [int][Math]::Ceiling($W / [double]$cs)
    $rows = [int][Math]::Ceiling($H / [double]$cs)

    $rect = New-Object System.Drawing.Rectangle(0, 0, $W, $H)
    $bd = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $stride = $bd.Stride
    $buf = New-Object byte[] ($stride * $H)
    [System.Runtime.InteropServices.Marshal]::Copy($bd.Scan0, $buf, 0, $buf.Length)
    $bmp.UnlockBits($bd)

    # Collect anchors (passable doors, gates, exits, raids, NPCs)
    $anchors = New-Object System.Collections.ArrayList
    if ($hubName -eq "Marketplace") {
        $hubJs = [System.IO.File]::ReadAllText((Join-Path $root "JavaScript\hub_Maps.js"))
        foreach ($m in [regex]::Matches($hubJs, '\{\s*(?:key|name)\s*:\s*"([^"]+)"[^\}]+?\bu\s*:\s*([0-9.]+)\s*,\s*v\s*:\s*([0-9.]+)')) {
            [void]$anchors.Add([PSCustomObject]@{ Label = $m.Groups[1].Value; U = [double]$m.Groups[2].Value; V = [double]$m.Groups[3].Value })
        }
    } elseif ($calByHub.ContainsKey($hubName)) {
        $c = $calByHub[$hubName]
        foreach ($field in @("detected_doors", "detected_raids", "detected_exits", "detected_gates")) {
            $arr = $c.$field
            if ($arr) {
                $idx = 0
                foreach ($pt in $arr) {
                    $idx++
                    [void]$anchors.Add([PSCustomObject]@{ Label = "$field#$idx"; U = [double]$pt.u; V = [double]$pt.v })
                }
            }
        }
    }

    $style = [string]$def.style
    $grid = New-Object 'char[,]' $rows, $cols
    $rawScore = New-Object 'double[,]' $rows, $cols

    # Step 1: Pixel-level HSV/RGB DDO terrain classification per cell
    for ($gy = 0; $gy -lt $rows; $gy++) {
        $y0 = $gy * $cs
        $y1 = [Math]::Min($H - 1, $y0 + $cs - 1)
        for ($gx = 0; $gx -lt $cols; $gx++) {
            $x0 = $gx * $cs
            $x1 = [Math]::Min($W - 1, $x0 + $cs - 1)

            $nValid = 0; $nRoof = 0; $nDark = 0; $nVoid = 0; $nWater = 0; $nLava = 0; $nOpen = 0
            $sumLum = 0.0

            for ($py = $y0; $py -le $y1; $py++) {
                $rowOff = $py * $stride
                for ($px = $x0; $px -le $x1; $px++) {
                    $idx = $rowOff + $px * 3
                    $b = [int]$buf[$idx]; $g = [int]$buf[$idx + 1]; $r = [int]$buf[$idx + 2]

                    $maxC = [Math]::Max($r, [Math]::Max($g, $b))
                    $minC = [Math]::Min($r, [Math]::Min($g, $b))
                    $delta = $maxC - $minC
                    $sat = if ($maxC -gt 0) { $delta / [double]$maxC } else { 0.0 }
                    $lum = (0.299 * $r + 0.587 * $g + 0.114 * $b) / 255.0

                    # Detect Lava in The Twelve STRICTLY within the central lava moat pool surrounding the Tower
                    if ($style -eq "twelve_lava" -and $px -ge 428 -and $px -le 596 -and $py -ge 268 -and $py -le 452 -and $r -gt 155 -and $g -gt 65 -and $b -lt 95 -and ($r - $b) -gt 85) {
                        $nValid++; $sumLum += $lum; $nLava++
                        continue
                    }

                    # Ignore bright saturated map UI icons (quest doors, green compasses, blue trainers, purple alters, red raids)
                    $isUiIcon = ($sat -gt 0.58 -and $maxC -gt 135) -or ($g -gt 150 -and $g -gt $r + 35 -and $g -gt $b + 35) -or ($b -gt 150 -and $b -gt $r + 45)
                    if ($isUiIcon) { continue }

                    $nValid++
                    $sumLum += $lum

                    if ($lum -lt 0.055) { $nVoid++; $nDark++; continue }

                    $isTerracotta = ($r -gt $g + 18) -and ($r -gt $b + 34) -and ($sat -gt 0.29) -and ($lum -gt 0.12) -and ($lum -lt 0.60)
                    $isDarkWall = ($lum -lt 0.155)
                    $isWater = $false

                    if ($style -eq "parchment_water" -or $style -eq "deneith_water" -or $style -eq "kundarak_chasm") {
                        # Harbor bay / Kundarak / Deneith cool slate-teal sea water
                        $isWater = ($b -gt $r + 4) -and ($g -gt $r + 2) -and ($lum -gt 0.10) -and ($lum -lt 0.62)
                    } elseif ($style -eq "jorasco_canals") {
                        # Bright cyan NE hot-spring pools OR dark slate-blue Jorasco canals
                        $isWater = (($b -gt $r + 12) -and ($g -gt $r + 8) -and ($lum -lt 0.72)) -or (($b -gt $r + 4) -and ($lum -gt 0.06) -and ($lum -lt 0.22))
                    } elseif ($style -eq "woodland_river") {
                        # Eveningstar dark slate-green/teal river (including shaded banks)
                        $isWater = ($b -ge $r - 4) -and ($g -gt $r + 2) -and ($lum -gt 0.045) -and ($lum -lt 0.31) -and ($g -lt 88)
                    } elseif ($style -eq "void_water") {
                        # Korthos cove teal-grey water (east basin)
                        $isWater = ($px -gt 375 -and $py -gt 215 -and $py -lt 415) -and ($b -ge $r) -and ($g -gt $r + 1) -and ($lum -gt 0.12) -and ($lum -lt 0.45)
                    } else {
                        $isWater = ($b -gt $r + 14) -and ($g -gt $r + 8) -and ($sat -gt 0.20) -and ($lum -lt 0.55)
                    }

                    if ($isWater) { $nWater++ }
                    elseif ($isDarkWall) { $nDark++ }
                    elseif ($isTerracotta) { $nRoof++ }
                    else { $nOpen++ }
                }
            }

            if ($nValid -lt 6) {
                $grid[$gy, $gx] = 'o'
                continue
            }
            $avgLum = $sumLum / $nValid
            $roofFrac = $nRoof / [double]$nValid
            $darkFrac = $nDark / [double]$nValid
            $voidFrac = $nVoid / [double]$nValid
            $waterFrac = $nWater / [double]$nValid
            $lavaFrac = $nLava / [double]$nValid
            $blockedFrac = $roofFrac + $darkFrac
            $rawScore[$gy, $gx] = $blockedFrac

            if ($lavaFrac -ge 0.24) {
                $grid[$gy, $gx] = 'l'
            } elseif ($style -like "*void" -and ($voidFrac -ge 0.42 -or $avgLum -lt 0.085)) {
                $grid[$gy, $gx] = '.'
            } elseif ($waterFrac -ge 0.42) {
                $grid[$gy, $gx] = 'w'
            } elseif ($style -eq "twelve_lava") {
                # Shaded green hills inside the crater rim are walkable; only solid cliff/void is blocked
                if ($darkFrac -ge 0.90 -and $avgLum -lt 0.075) { $grid[$gy, $gx] = '.' }
                elseif ($roofFrac -ge 0.48) { $grid[$gy, $gx] = 'j' }
                else { $grid[$gy, $gx] = 'o' }
            } elseif ($style -eq "jorasco_canals") {
                if ($darkFrac -ge 0.68 -and $avgLum -lt 0.14) { $grid[$gy, $gx] = '.' }
                elseif ($roofFrac -ge 0.46 -or ($blockedFrac -ge 0.66 -and $roofFrac -ge 0.28)) { $grid[$gy, $gx] = 'j' }
                else { $grid[$gy, $gx] = 'o' }
            } elseif ($style -eq "grove_void") {
                # Gatekeeper's Grove: steep dark rock rim blocked; green canopy & forest floor open!
                if ($darkFrac -ge 0.65 -and $avgLum -lt 0.13) { $grid[$gy, $gx] = '.' }
                else { $grid[$gy, $gx] = 'o' }
            } elseif ($style -eq "lordsmarch_void") {
                if ($darkFrac -ge 0.48 -and $avgLum -lt 0.14) { $grid[$gy, $gx] = '.' }
                else { $grid[$gy, $gx] = 'o' }
            } elseif ($darkFrac -ge 0.56 -and $avgLum -lt 0.19) {
                $grid[$gy, $gx] = '.'
            } elseif ($roofFrac -ge 0.44 -or ($blockedFrac -ge 0.62 -and $roofFrac -ge 0.25)) {
                $grid[$gy, $gx] = 'j'
            } elseif ($darkFrac -ge 0.64) {
                $grid[$gy, $gx] = '.'
            } else {
                $grid[$gy, $gx] = 'o'
            }
        }
    }

    # Step 2: Apply outer playable hull polygon if defined
    if ($def.hull) {
        $hull = $def.hull
        for ($gy = 0; $gy -lt $rows; $gy++) {
            $cy = ($gy + 0.5) * $cs
            for ($gx = 0; $gx -lt $cols; $gx++) {
                $cx = ($gx + 0.5) * $cs
                if (-not (Test-PointInPoly $cx $cy $hull)) {
                    $grid[$gy, $gx] = '.'
                }
            }
        }
    }

    # Step 2b: Hub-specific architectural features (Bridges, Overpasses, Stairs, Water Canals, Lava, Domes, Walls)
    if ($hubName -eq "Marketplace") {
        for ($gy = 0; $gy -lt $rows; $gy++) {
            $cy = ($gy + 0.5) * $cs
            for ($gx = 0; $gx -lt $cols; $gx++) {
                $cx = ($gx + 0.5) * $cs
                $dTent = [Math]::Sqrt(($cx - 433.0)*($cx - 433.0) + ($cy - 350.0)*($cy - 350.0))
                if ($dTent -le 46.0) { $grid[$gy, $gx] = 'b' }
                elseif ($dTent -le 74.0) { $grid[$gy, $gx] = 'j' }

                if ($cx -ge 232 -and $cx -le 378 -and $cy -ge 338 -and $cy -le 362) { $grid[$gy, $gx] = 'u' }
                if (($cx -ge 210 -and $cx -lt 232 -and $cy -ge 336 -and $cy -le 366) -or ($cx -gt 372 -and $cx -le 394 -and $cy -ge 336 -and $cy -le 366)) { $grid[$gy, $gx] = 's' }
                if ($cx -ge 412 -and $cx -le 436 -and $cy -ge 235 -and $cy -le 298) { $grid[$gy, $gx] = 'u' }
                if (($cx -ge 410 -and $cx -le 438 -and $cy -ge 218 -and $cy -lt 235) -or ($cx -ge 410 -and $cx -le 440 -and $cy -gt 298 -and $cy -le 312)) { $grid[$gy, $gx] = 's' }
                if ($cx -ge 428 -and $cx -le 446 -and $cy -ge 400 -and $cy -le 474) { $grid[$gy, $gx] = 'u' }
                if (($cx -ge 424 -and $cx -le 450 -and $cy -ge 390 -and $cy -lt 400) -or ($cx -ge 424 -and $cx -le 450 -and $cy -gt 474 -and $cy -le 492)) { $grid[$gy, $gx] = 's' }
                if ($cx -ge 474 -and $cx -le 496 -and $cy -ge 340 -and $cy -le 368) { $grid[$gy, $gx] = 's' }
                if ($cx -ge 544 -and $cx -le 584 -and $cy -ge 312 -and $cy -le 346) { $grid[$gy, $gx] = 'o' }
                if (($cx -ge 372 -and $cx -le 465 -and $cy -ge 500 -and $cy -le 565) -or
                    ($cx -ge 115 -and $cx -le 195 -and $cy -ge 395 -and $cy -le 422) -or
                    ($cx -ge 195 -and $cx -le 265 -and $cy -ge 155 -and $cy -le 235) -or
                    ($cx -ge 458 -and $cx -le 516 -and $cy -ge 215 -and $cy -le 282) -or
                    ($cx -ge 496 -and $cx -le 518 -and $cy -ge 340 -and $cy -le 372) -or
                    ($cx -ge 522 -and $cx -le 552 -and $cy -ge 382 -and $cy -le 460) -or
                    ($cx -ge 550 -and $cx -le 595 -and $cy -ge 470 -and $cy -le 518)) {
                    if ($grid[$gy, $gx] -eq '.' -or $grid[$gy, $gx] -eq 'j') { $grid[$gy, $gx] = 'o' }
                }
                if (($cx -ge 198 -and $cx -le 224 -and $cy -ge 366 -and $cy -le 394) -or
                    ($cx -ge 182 -and $cx -le 208 -and $cy -ge 298 -and $cy -le 332)) { $grid[$gy, $gx] = '.' }
                $dTowerSE  = [Math]::Sqrt(($cx - 492.0)*($cx - 492.0) + ($cy - 515.0)*($cy - 515.0))
                $dTowerNE  = [Math]::Sqrt(($cx - 588.0)*($cx - 588.0) + ($cy - 424.0)*($cy - 424.0))
                $dTowerSW1 = [Math]::Sqrt(($cx - 297.0)*($cx - 297.0) + ($cy - 565.0)*($cy - 565.0))
                $dTowerSW2 = [Math]::Sqrt(($cx - 220.0)*($cx - 220.0) + ($cy - 565.0)*($cy - 565.0))
                if ($dTowerSE -le 20.0 -or $dTowerNE -le 22.0 -or $dTowerSW1 -le 17.0 -or $dTowerSW2 -le 17.0) { $grid[$gy, $gx] = '.' }
                if (($cx -ge 550 -and $cx -le 612 -and $cy -ge 458 -and $cy -le 469) -or
                    ($cx -ge 530 -and $cx -le 549 -and $cy -ge 480 -and $cy -le 528)) { $grid[$gy, $gx] = '.' }
                if ($cx -ge 520 -and $cx -le 555 -and $cy -ge 468 -and $cy -le 479) { $grid[$gy, $gx] = 'o' }
                if (($cx -ge 312 -and $cx -le 328 -and $cy -ge 496 -and $cy -le 552) -or
                    ($cx -ge 316 -and $cx -le 372 -and $cy -ge 540 -and $cy -le 558) -or
                    ($cx -ge 360 -and $cx -le 374 -and $cy -ge 492 -and $cy -le 546) -or
                    ($cx -ge 340 -and $cx -le 358 -and $cy -ge 500 -and $cy -le 516)) { $grid[$gy, $gx] = '.' }
                if (($cx -ge 330 -and $cx -le 348 -and $cy -ge 482 -and $cy -le 499) -or
                    ($cx -ge 330 -and $cx -le 339 -and $cy -ge 500 -and $cy -le 539) -or
                    ($cx -ge 330 -and $cx -le 358 -and $cy -ge 530 -and $cy -le 539) -or
                    ($cx -ge 340 -and $cx -le 358 -and $cy -ge 518 -and $cy -le 532)) { $grid[$gy, $gx] = 'o' }
            }
        }
    } elseif ($hubName -eq "Harbor") {
        for ($gy = 0; $gy -lt $rows; $gy++) {
            $cy = ($gy + 0.5) * $cs
            for ($gx = 0; $gx -lt $cols; $gx++) {
                $cx = ($gx + 0.5) * $cs
                # Canal bridges (West & East Harbor canal footbridges: overpass Z=1 + swimmable canal Z=0)
                if (($cx -ge 416 -and $cx -le 440 -and $cy -ge 468 -and $cy -le 526) -or
                    ($cx -ge 545 -and $cx -le 568 -and $cy -ge 466 -and $cy -le 535)) {
                    $grid[$gy, $gx] = 'u'
                }
                # Airship tower ramp & platform
                if ($cx -ge 368 -and $cx -le 430 -and $cy -ge 405 -and $cy -le 465) {
                    $grid[$gy, $gx] = 'o'
                }
                # Lighthouse causeway bridge + island grass
                if (($cx -ge 685 -and $cx -le 798 -and $cy -ge 598 -and $cy -le 622) -or
                    ($cx -ge 778 -and $cx -le 808 -and $cy -ge 555 -and $cy -le 615)) {
                    $grid[$gy, $gx] = 'o'
                }
                $dLight = [Math]::Sqrt(($cx - 808.0)*($cx - 808.0) + ($cy - 542.0)*($cy - 542.0))
                if ($dLight -le 18.0) { $grid[$gy, $gx] = '.' } # Lighthouse tower itself
                elseif ($dLight -le 42.0 -and $grid[$gy, $gx] -ne 'o') { $grid[$gy, $gx] = 'o' }
                # Open wooden harbor piers, dock ramps & inner shaded courtyard lanes
                if (($cx -ge 605 -and $cx -le 626 -and $cy -ge 318 -and $cy -le 472) -or
                    ($cx -ge 605 -and $cx -le 745 -and $cy -ge 320 -and $cy -le 342) -or
                    ($cx -ge 605 -and $cx -le 750 -and $cy -ge 440 -and $cy -le 462) -or
                    ($cx -ge 458 -and $cx -le 516 -and $cy -ge 395 -and $cy -le 430)) {
                    $grid[$gy, $gx] = 'o'
                }
            }
        }
    } elseif ($hubName -eq "Eveningstar") {
        for ($gy = 0; $gy -lt $rows; $gy++) {
            $cy = ($gy + 0.5) * $cs
            for ($gx = 0; $gx -lt $cols; $gx++) {
                $cx = ($gx + 0.5) * $cs
                # Main NE stone bridge across Eveningstar River (555,485 -> 808,240)
                if ((Get-DistToSeg $cx $cy 555 485 808 240) -le 26.0) { $grid[$gy, $gx] = 'u' }
                # South wooden bridge to Eveningstar Cavern (388,940 -> 392,1025)
                if ((Get-DistToSeg $cx $cy 388 940 392 1025) -le 18.0) { $grid[$gy, $gx] = 'o' }
                # North river ford / stepping stones (175,215 -> 185,320)
                if ((Get-DistToSeg $cx $cy 175 215 185 320) -le 18.0) { $grid[$gy, $gx] = 'o' }
                # Open main dirt roads NE/NW/S
                if ((Get-DistToSeg $cx $cy 808 240 1010 155) -le 24.0 -or
                    (Get-DistToSeg $cx $cy 808 240 770 95) -le 22.0 -or
                    (Get-DistToSeg $cx $cy 480 250 755 245) -le 20.0) {
                    if ($grid[$gy, $gx] -eq '.') { $grid[$gy, $gx] = 'o' }
                }
            }
        }
    } elseif ($hubName -eq "The Twelve") {
        for ($gy = 0; $gy -lt $rows; $gy++) {
            $cy = ($gy + 0.5) * $cs
            for ($gx = 0; $gx -lt $cols; $gx++) {
                $cx = ($gx + 0.5) * $cs
                # Central Tower of the Twelve Island platform (dry ground inside the lava pool)
                $dTwr = [Math]::Sqrt(($cx - 520.0)*($cx - 520.0) + ($cy - 384.0)*($cy - 384.0))
                if ($dTwr -le 34.0) { $grid[$gy, $gx] = 'o' }
                # North stone bridge over lava moat (the ONLY safe bridge across the lava pool)
                if ($cx -ge 506 -and $cx -le 528 -and $cy -ge 272 -and $cy -le 365) { $grid[$gy, $gx] = 'u' }
                # Open NW Airship Tower courtyard + SW/East walkways outside the lava pool
                if (($cx -ge 395 -and $cx -le 485 -and $cy -ge 135 -and $cy -le 245) -or
                    (Get-DistToSeg $cx $cy 178 510 390 375) -le 16.0 -or
                    (Get-DistToSeg $cx $cy 605 330 788 282) -le 16.0) {
                    if ($grid[$gy, $gx] -ne 'l' -and $grid[$gy, $gx] -ne 'u') { $grid[$gy, $gx] = 'o' }
                }
            }
        }
    } elseif ($hubName -eq "House Jorasco") {
        for ($gy = 0; $gy -lt $rows; $gy++) {
            $cy = ($gy + 0.5) * $cs
            for ($gx = 0; $gx -lt $cols; $gx++) {
                $cx = ($gx + 0.5) * $cs
                # 1. Northern tip open alcove (connects top quest & raid entrances into northern gardens)
                if ($cx -ge 302 -and $cx -le 360 -and $cy -ge 12 -and $cy -le 84) {
                    $grid[$gy, $gx] = 'o'
                }
                # 2. Central-east neck connecting northern Jorasco to southern plaza (clear overly aggressive eastern blockage)
                if (($cx -ge 372 -and $cx -le 456 -and $cy -ge 195 -and $cy -le 305) -or
                    ($cx -ge 348 -and $cx -le 425 -and $cy -ge 255 -and $cy -le 322)) {
                    if ($grid[$gy, $gx] -eq '.') { $grid[$gy, $gx] = 'o' }
                }
                # 3. Western area near Marketplace: open far-west alcove, open north east-west path, open Marketplace courtyard,
                #    and a clean blocking peninsula ~4 cells east of the Marketplace gate (gx=20..21) filling north 8 cells above it (gy=34..42)
                if (($cx -ge 76 -and $cx -le 198 -and $cy -ge 266 -and $cy -le 436)) {
                    if ($grid[$gy, $gx] -eq '.') { $grid[$gy, $gx] = 'o' }
                }
                if ($cx -ge 198 -and $cx -le 219 -and $cy -ge 340 -and $cy -le 436) {
                    $grid[$gy, $gx] = '.'
                }
                # 4. Main bridges crossing Jorasco canals
                if ((Get-DistToSeg $cx $cy 435 340 525 352) -le 18.0 -or
                    (Get-DistToSeg $cx $cy 355 245 385 288) -le 16.0 -or
                    (Get-DistToSeg $cx $cy 285 258 312 290) -le 14.0 -or
                    (Get-DistToSeg $cx $cy 425 462 468 462) -le 15.0) {
                    $grid[$gy, $gx] = 'u'
                }
            }
        }
    } elseif ($hubName -eq "House Phiarlan") {
        for ($gy = 0; $gy -lt $rows; $gy++) {
            $cy = ($gy + 0.5) * $cs
            for ($gx = 0; $gx -lt $cols; $gx++) {
                $cx = ($gx + 0.5) * $cs
                # Giant Amphitheater / Bogwater dome center on East (outer rim jumpable 'j', inner center blocked '.')
                $dDome = [Math]::Sqrt(($cx - 498.0)*($cx - 498.0) + ($cy - 344.0)*($cy - 344.0))
                if ($dDome -le 56.0) { $grid[$gy, $gx] = '.' }
                elseif ($dDome -le 82.0) { $grid[$gy, $gx] = 'j' }
                # Open northern path to The Necropolis portal
                if ($cx -ge 288 -and $cx -le 318 -and $cy -ge 20 -and $cy -le 115) { $grid[$gy, $gx] = 'o' }
            }
        }
    } elseif ($hubName -eq "House Kundarak") {
        for ($gy = 0; $gy -lt $rows; $gy++) {
            $cy = ($gy + 0.5) * $cs
            for ($gx = 0; $gx -lt $cols; $gx++) {
                $cx = ($gx + 0.5) * $cs
                # Ravine connecting bridges between Lower Western Bank/Plaza & Upper Eastern Ward
                if ((Get-DistToSeg $cx $cy 458 430 568 380) -le 18.0 -or
                    (Get-DistToSeg $cx $cy 472 475 568 422) -le 16.0 -or
                    (Get-DistToSeg $cx $cy 528 485 605 425) -le 16.0 -or
                    (Get-DistToSeg $cx $cy 675 280 770 250) -le 20.0) {
                    $grid[$gy, $gx] = 'u'
                }
            }
        }
    } elseif ($hubName -eq "House Deneith") {
        for ($gy = 0; $gy -lt $rows; $gy++) {
            $cy = ($gy + 0.5) * $cs
            for ($gx = 0; $gx -lt $cols; $gx++) {
                $cx = ($gx + 0.5) * $cs
                # Bridges over central ravine + Airship ramp + East pier + North hill gate lane
                if ((Get-DistToSeg $cx $cy 212 375 215 300) -le 16.0 -or
                    (Get-DistToSeg $cx $cy 318 372 292 295) -le 16.0 -or
                    (Get-DistToSeg $cx $cy 455 210 515 245) -le 16.0 -or
                    (Get-DistToSeg $cx $cy 725 222 815 222) -le 15.0) {
                    $grid[$gy, $gx] = 'u'
                }
                if ($cx -ge 445 -and $cx -le 480 -and $cy -ge 155 -and $cy -le 215) { $grid[$gy, $gx] = 'o' }
            }
        }
    } elseif ($hubName -eq "House Cannith") {
        for ($gy = 0; $gy -lt $rows; $gy++) {
            $cy = ($gy + 0.5) * $cs
            for ($gx = 0; $gx -lt $cols; $gx++) {
                $cx = ($gx + 0.5) * $cs
                # Central Manufactury tall forge dome
                $dForge = [Math]::Sqrt(($cx - 560.0)*($cx - 560.0) + ($cy - 348.0)*($cy - 348.0))
                if ($dForge -le 64.0) { $grid[$gy, $gx] = '.' }
                # Open industrial bridge ramps around central plaza
                if ((Get-DistToSeg $cx $cy 310 340 445 340) -le 22.0) { $grid[$gy, $gx] = 'o' }
            }
        }
    } elseif ($hubName -eq "Sharn") {
        for ($gy = 0; $gy -lt $rows; $gy++) {
            $cy = ($gy + 0.5) * $cs
            for ($gx = 0; $gx -lt $cols; $gx++) {
                $cx = ($gx + 0.5) * $cs
                # Mask strictly to Sharn's playable floating decks: West Plaza tower, Clifftop Ring tower, central skybridge, & east Airship pier
                $dWest = [Math]::Sqrt(($cx - 128.0)*($cx - 128.0) + ($cy - 196.0)*($cy - 196.0))
                $dEast = [Math]::Sqrt(($cx - 420.0)*($cx - 420.0) + ($cy - 190.0)*($cy - 190.0))
                $inBridge = ($cx -ge 218 -and $cx -le 322 -and $cy -ge 162 -and $cy -le 228)
                $inAirPier = ($cx -ge 515 -and $cx -le 596 -and $cy -ge 168 -and $cy -le 224)
                if ($dWest -gt 108.0 -and $dEast -gt 128.0 -and -not $inBridge -and -not $inAirPier) {
                    $grid[$gy, $gx] = '.'
                    continue
                }
                # Central purple Clifftop Spire dome is solid impassable core; circular concourse ring around it is open!
                $dSpire = [Math]::Sqrt(($cx - 420.0)*($cx - 420.0) + ($cy - 188.0)*($cy - 188.0))
                if ($dSpire -le 74.0) { $grid[$gy, $gx] = '.' }
                elseif ($dSpire -le 114.0 -and $grid[$gy, $gx] -eq '.') { $grid[$gy, $gx] = 'o' }
                if ($inBridge -or $inAirPier) { $grid[$gy, $gx] = 'o' }
            }
        }
    } elseif ($hubName -eq "Gatekeeper's Grove") {
        for ($gy = 0; $gy -lt $rows; $gy++) {
            $cy = ($gy + 0.5) * $cs
            for ($gx = 0; $gx -lt $cols; $gx++) {
                $cx = ($gx + 0.5) * $cs
                # Open NW Airship / vendor clearing
                if ($cx -ge 138 -and $cx -le 215 -and $cy -ge 66 -and $cy -le 138) { $grid[$gy, $gx] = 'o' }
                # Two dark ponds flanking the east ToEE bridge
                $dP1 = [Math]::Sqrt(($cx - 325.0)*($cx - 325.0) + ($cy - 105.0)*($cy - 105.0))
                $dP2 = [Math]::Sqrt(($cx - 325.0)*($cx - 325.0) + ($cy - 195.0)*($cy - 195.0))
                if ($dP1 -le 32.0 -or $dP2 -le 30.0) { $grid[$gy, $gx] = 'w' }
                # East stone bridge to ToEE
                if ($cx -ge 290 -and $cx -le 410 -and $cy -ge 128 -and $cy -le 162) { $grid[$gy, $gx] = 'o' }
            }
        }
    }

    # Step 3: Ensure every anchor sits in passable terrain (NPCs/doors stand in passable terrain!)
    foreach ($a in $anchors) {
        $gx = [Math]::Max(0, [Math]::Min($cols - 1, [int][Math]::Floor($a.U / $cs)))
        $gy = [Math]::Max(0, [Math]::Min($rows - 1, [int][Math]::Floor($a.V / $cs)))
        if ($grid[$gy, $gx] -eq '.' -or $grid[$gy, $gx] -eq 'j') { $grid[$gy, $gx] = 'o' }
        foreach ($d in @(@(1,0),@(-1,0),@(0,1),@(0,-1))) {
            $nx = $gx + $d[0]; $ny = $gy + $d[1]
            if ($nx -ge 0 -and $nx -lt $cols -and $ny -ge 0 -and $ny -lt $rows -and $grid[$ny, $nx] -eq '.') {
                $ncx = ($nx + 0.5) * $cs; $ncy = ($ny + 0.5) * $cs
                $isHardWall = ($hubName -eq "Marketplace") -and (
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

    # Step 4: Morphological clean-up
    $copy = $grid.Clone()
    for ($gy = 1; $gy -lt $rows - 1; $gy++) {
        for ($gx = 1; $gx -lt $cols - 1; $gx++) {
            $c = $copy[$gy, $gx]
            $openNb = 0
            for ($dy = -1; $dy -le 1; $dy++) {
                for ($dx = -1; $dx -le 1; $dx++) {
                    if ($dx -eq 0 -and $dy -eq 0) { continue }
                    if ($copy[($gy + $dy), ($gx + $dx)] -ne '.') { $openNb++ }
                }
            }
            if ($c -eq '.' -and $openNb -ge 7) { $grid[$gy, $gx] = 'o' }
            elseif ($c -eq 'o' -and $openNb -le 1) { $grid[$gy, $gx] = '.' }
        }
    }

    # Step 5: Connected-component flood-fill from main arrival seed
    $seedX = [Math]::Max(0, [Math]::Min($cols - 1, [int][Math]::Floor($def.seed[0] / $cs)))
    $seedY = [Math]::Max(0, [Math]::Min($rows - 1, [int][Math]::Floor($def.seed[1] / $cs)))
    $visited = New-Object 'bool[,]' $rows, $cols
    $q = New-Object 'System.Collections.Generic.Queue[int]'
    if ($grid[$seedY, $seedX] -eq '.') { $grid[$seedY, $seedX] = 'o' }
    $visited[$seedY, $seedX] = $true
    $q.Enqueue($seedY * $cols + $seedX)
    while ($q.Count -gt 0) {
        $cur = $q.Dequeue()
        $cy = [int][Math]::Floor($cur / $cols)
        $cx = $cur % $cols
        foreach ($d in @(@(1,0),@(-1,0),@(0,1),@(0,-1),@(1,1),@(-1,1),@(1,-1),@(-1,-1))) {
            $nx = $cx + $d[0]; $ny = $cy + $d[1]
            if ($nx -ge 0 -and $nx -lt $cols -and $ny -ge 0 -and $ny -lt $rows -and -not $visited[$ny, $nx] -and $grid[$ny, $nx] -ne '.') {
                $visited[$ny, $nx] = $true
                $q.Enqueue($ny * $cols + $nx)
            }
        }
    }
    for ($gy = 0; $gy -lt $rows; $gy++) {
        for ($gx = 0; $gx -lt $cols; $gx++) {
            if ($grid[$gy, $gx] -ne '.' -and -not $visited[$gy, $gx]) { $grid[$gy, $gx] = '.' }
        }
    }

    # Step 6: Tag soft wall-buffer cells 'r' on Z=0 cells orthogonally touching a wall '.'
    $snap = $grid.Clone()
    for ($gy = 1; $gy -lt $rows - 1; $gy++) {
        for ($gx = 1; $gx -lt $cols - 1; $gx++) {
            if ($snap[$gy, $gx] -ne 'o') { continue }
            $touchesWall = ($snap[($gy - 1), $gx] -eq '.' -or $snap[($gy + 1), $gx] -eq '.' -or $snap[$gy, ($gx - 1)] -eq '.' -or $snap[$gy, ($gx + 1)] -eq '.')
            if ($touchesWall) { $grid[$gy, $gx] = 'r' }
        }
    }

    $counts = @{ '.' = 0; 'o' = 0; 'r' = 0; 'w' = 0; 'b' = 0; 'u' = 0; 's' = 0; 'j' = 0; 'l' = 0 }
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
    $walkableTotal = $counts['o'] + $counts['r'] + $counts['w'] + $counts['b'] + $counts['u'] + $counts['s'] + $counts['j'] + $counts['l']
    $multiZNodes = $walkableTotal + $counts['u'] + $counts['s']

    $unreach = 0
    foreach ($a in $anchors) {
        $gx = [Math]::Max(0, [Math]::Min($cols - 1, [int][Math]::Floor($a.U / $cs)))
        $gy = [Math]::Max(0, [Math]::Min($rows - 1, [int][Math]::Floor($a.V / $cs)))
        if ($grid[$gy, $gx] -eq '.') { $unreach++ }
    }
    Write-Host ("{0,-20} | {1}x{2} ({3}x{4} @{5}px) | nodes={6,4} | o={7} r={8} w={9} l={10} j={11} u={12} b={13} s={14} | anchors={15}/{16}" -f `
        $hubName, $W, $H, $cols, $rows, $cs, $multiZNodes, $counts['o'], $counts['r'], $counts['w'], $counts['l'], $counts['j'], $counts['u'], $counts['b'], $counts['s'], ($anchors.Count - $unreach), $anchors.Count)

    $outJson = [PSCustomObject]@{
        hub = $hubName
        slug = $def.slug
        image = $def.img.Replace('\','/')
        width = $W
        height = $H
        cellSize = $cs
        cols = $cols
        rows = $rows
        walkableNodes = $multiZNodes
        waterCells = $counts['w']
        lavaCells = $counts['l']
        grid = $gridLines
    }
    $jsonOutPath = Join-Path $root "wiki_exports\navgrid_$($def.slug).json"
    [System.IO.File]::WriteAllText($jsonOutPath, ($outJson | ConvertTo-Json -Depth 4), (New-Object System.Text.UTF8Encoding($false)))

    if ($outPng) {
        $hdrH = 34
        $vis = New-Object System.Drawing.Bitmap($W, ($H + $hdrH))
        $gVis = [System.Drawing.Graphics]::FromImage($vis)
        $gVis.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $gVis.Clear([System.Drawing.Color]::FromArgb(15, 23, 42))
        $gVis.DrawImage($bmp, 0, $hdrH, $W, $H)

        $brushes = @{
            '.' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(128, 220, 38, 38))
            'o' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(58, 34, 197, 94))
            'r' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(46, 134, 239, 172))
            'w' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(132, 14, 165, 233))
            'b' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(135, 34, 211, 238))
            'u' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(148, 168, 85, 247))
            's' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(185, 250, 204, 21))
            'j' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(115, 249, 115, 22))
            'l' = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(165, 250, 204, 21))
        }
        $gridPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(26, 255, 255, 255), 1)
        for ($gy = 0; $gy -lt $rows; $gy++) {
            for ($gx = 0; $gx -lt $cols; $gx++) {
                $ch = [string]$grid[$gy, $gx]
                $rx = $gx * $cs; $ry = $hdrH + ($gy * $cs)
                $gVis.FillRectangle($brushes[$ch], $rx, $ry, $cs, $cs)
                if ($ch -ne '.') { $gVis.DrawRectangle($gridPen, $rx, $ry, $cs, $cs) }
            }
        }
        # Draw detected POI/door anchors
        $qBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
        $qPen = New-Object System.Drawing.Pen([System.Drawing.Color]::Black, 1.5)
        foreach ($a in $anchors) {
            $gVis.FillEllipse($qBrush, [float]($a.U - 3.0), [float]($hdrH + $a.V - 3.0), 6, 6)
            $gVis.DrawEllipse($qPen, [float]($a.U - 3.0), [float]($hdrH + $a.V - 3.0), 6, 6)
        }
        # Header title & compact legend
        $titleFont = New-Object System.Drawing.Font("Segoe UI", 10, [System.Drawing.FontStyle]::Bold)
        $subFont = New-Object System.Drawing.Font("Segoe UI", 8.5, [System.Drawing.FontStyle]::Regular)
        $txtBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(241, 245, 249))
        $subBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(148, 163, 184))
        $lavaTag = if ($counts['l'] -gt 0) { " | Lava=$($counts['l'])" } else { "" }
        $gVis.DrawString("$hubName  -  $multiZNodes nodes (${cols}x${rows} @${cs}px) | Water=$($counts['w'])$lavaTag | Jump=$($counts['j']) | Bridges=$($counts['u']) | Anchors=$($anchors.Count - $unreach)/$($anchors.Count)", $titleFont, $txtBrush, 8, 4)
        $lavaLeg = if ($counts['l'] -gt 0) { "  Yellow=Lava(5.5x slow)" } else { "  Gold=Stairs" }
        $gVis.DrawString("Green=Open  Blue=Water(Swim/Mount)  Orange=Jumpable Roof  Purple=Bridge/Overpass$lavaLeg  Red=Wall/Void", $subFont, $subBrush, 8, 19)

        $gVis.Dispose()
        $vis.Save($outPng, [System.Drawing.Imaging.ImageFormat]::Png)
        $vis.Dispose()
    }
    $bmp.Dispose()
}

if ($Hub -eq "All") {
    foreach ($k in $hubDefs.Keys) {
        $png = if ($PreviewDir) { Join-Path $PreviewDir ("navgrid_preview_" + $hubDefs[$k].slug + "_v2.png") } else { "" }
        Analyze-SingleHub -hubName $k -overrideCell $CellSize -outPng $png
    }
} else {
    $png = $PreviewOut
    if (-not $png -and $PreviewDir -and $hubDefs.Contains($Hub)) {
        $png = Join-Path $PreviewDir ("navgrid_preview_" + $hubDefs[$Hub].slug + "_v1.png")
    }
    Analyze-SingleHub -hubName $Hub -overrideCell $CellSize -outPng $png
}
