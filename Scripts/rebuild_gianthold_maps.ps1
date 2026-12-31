# Rebuild Gianthold (Ruins of Gianthold Wilderness, 0x70006EB0) and Gianthold Camp (Public Camp, 0x70007274)
# with cleanly separated 3D physics, full-height Camp NavGrid, sealed Public Camp enclosure inside Wilderness,
# exact Gianthold Farshifter jump points (Storm's Eye / Storm's Fist / Storm's Heart), and Stormreaver's Inner
# Sanctum mapped strictly as the Reaver's Fate / Fall of Truth raid entrance in Gianthold Camp (not a public hub).
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 2147483647

. (Join-Path $PSScriptRoot "ddo_3d_map_renderer_core.ps1")
$DdoDir = "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online"
$core = [DdoMapCoreEngine]::Open($DdoDir)
$areasByDid70 = $core.BuildFullAreaLandblockIndex()

$cwebp = $null # Use Convert-PngToWebP built into ddo_3d_map_renderer_core.ps1!

function Snap-And-Carve-Pin {
    param(
        [char[]]$grid,
        [char[]]$zgrid,
        [int]$cols, [int]$rows, [int]$cs,
        [double]$u, [double]$v, [double]$oz,
        [double]$zBase, [double]$zStep,
        [int]$maxRadius = 8
    )
    $gx = [Math]::Max(0, [Math]::Min($cols - 1, [int][Math]::Floor($u / $cs)))
    $gy = [Math]::Max(0, [Math]::Min($rows - 1, [int][Math]::Floor($v / $cs)))
    if ($grid[$gy * $cols + $gx] -ne '.') { return @{ gx=$gx; gy=$gy; carved=$false } }

    $bestD = 9999.0; $bx = -1; $by = -1
    for ($r = 1; $r -le $maxRadius; $r++) {
        for ($dy = -$r; $dy -le $r; $dy++) {
            for ($dx = -$r; $dx -le $r; $dx++) {
                $nx = $gx + $dx; $ny = $gy + $dy
                if ($nx -lt 0 -or $nx -ge $cols -or $ny -lt 0 -or $ny -ge $rows) { continue }
                if ($grid[$ny * $cols + $nx] -eq '.') { continue }
                $d = [Math]::Sqrt($dx*$dx + $dy*$dy)
                if ($d -lt $bestD) { $bestD = $d; $bx = $nx; $by = $ny }
            }
        }
        if ($bx -ge 0) { break }
    }
    if ($bx -lt 0) { return @{ gx=$gx; gy=$gy; carved=$false; failed=$true } }
    $zCodeChars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'
    $steps = [Math]::Max(1, [int][Math]::Ceiling($bestD * 2))
    $srcZCh = $zgrid[$by * $cols + $bx]
    for ($s = 0; $s -le $steps; $s++) {
        $t = $s / [double]$steps
        $cx = [int][Math]::Round($bx + ($gx - $bx) * $t)
        $cy = [int][Math]::Round($by + ($gy - $by) * $t)
        if ($cx -ge 0 -and $cx -lt $cols -and $cy -ge 0 -and $cy -lt $rows) {
            $idx = $cy * $cols + $cx
            if ($grid[$idx] -eq '.') {
                $grid[$idx] = 'o'
                $zi = if ($oz -gt -500) {
                    [Math]::Max(0, [Math]::Min(63, [int][Math]::Round(($oz - $zBase) / [Math]::Max(0.05, $zStep))))
                } else { 0 }
                $zgrid[$idx] = if ($oz -gt -500) { $zCodeChars[$zi] } else { $srcZCh }
            }
        }
    }
    return @{ gx=$gx; gy=$gy; carved=$true; dist=$bestD }
}

function Compute-Reach-Flat([char[]]$grid, [int]$cols, [int]$rows, [int]$sx, [int]$sy) {
    $vis = New-Object bool[] ($rows * $cols)
    $q = New-Object 'System.Collections.Generic.Queue[int]'
    $dr = @(-1,1,0,0,-1,-1,1,1); $dc = @(0,0,-1,1,-1,1,-1,1)
    if ($sx -ge 0 -and $sx -lt $cols -and $sy -ge 0 -and $sy -lt $rows -and $grid[$sy * $cols + $sx] -ne '.') {
        $vis[$sy * $cols + $sx] = $true; $q.Enqueue($sy * $cols + $sx)
    }
    while ($q.Count -gt 0) {
        $cur = $q.Dequeue(); $cy = [int][Math]::Floor($cur / $cols); $cx = $cur % $cols
        for ($k = 0; $k -lt 8; $k++) {
            $nx = $cx + $dc[$k]; $ny = $cy + $dr[$k]
            if ($nx -ge 0 -and $nx -lt $cols -and $ny -ge 0 -and $ny -lt $rows) {
                $ni = $ny * $cols + $nx
                if (-not $vis[$ni] -and $grid[$ni] -ne '.') {
                    $vis[$ni] = $true; $q.Enqueue($ni)
                }
            }
        }
    }
    return ,$vis
}

function Find-Largest-Component-Seed([char[]]$grid, [int]$cols, [int]$rows) {
    $seen = New-Object bool[] ($rows * $cols)
    $dr = @(-1,1,0,0,-1,-1,1,1); $dc = @(0,0,-1,1,-1,1,-1,1)
    $bestSz = 0; $bestX = 0; $bestY = 0
    for ($y = 0; $y -lt $rows; $y++) {
        for ($x = 0; $x -lt $cols; $x++) {
            $idx = $y * $cols + $x
            if ($seen[$idx] -or $grid[$idx] -eq '.') { continue }
            $q = New-Object 'System.Collections.Generic.Queue[int]'
            $seen[$idx] = $true; $q.Enqueue($idx); $sz = 0
            while ($q.Count -gt 0) {
                $cur = $q.Dequeue(); $sz++
                $cy = [int][Math]::Floor($cur / $cols); $cx = $cur % $cols
                for ($k = 0; $k -lt 8; $k++) {
                    $nx = $cx + $dc[$k]; $ny = $cy + $dr[$k]
                    if ($nx -ge 0 -and $nx -lt $cols -and $ny -ge 0 -and $ny -lt $rows) {
                        $ni = $ny * $cols + $nx
                        if (-not $seen[$ni] -and $grid[$ni] -ne '.') { $seen[$ni] = $true; $q.Enqueue($ni) }
                    }
                }
            }
            if ($sz -gt $bestSz) { $bestSz = $sz; $bestX = $x; $bestY = $y }
        }
    }
    return @{ gx=$bestX; gy=$bestY; size=$bestSz }
}

function Ensure-Connected-To-Main {
    param(
        [char[]]$grid,
        [char[]]$zgrid,
        [int]$cols, [int]$rows, [int]$cs,
        [int]$seedGx, [int]$seedGy,
        [array]$targetCells,
        [int]$maxBridgeCells = 34,
        [int[]]$forbidBox = $null
    )
    $bridges = 0
    for ($pass = 0; $pass -lt 6; $pass++) {
        $vis = Compute-Reach-Flat $grid $cols $rows $seedGx $seedGy
        $missing = @()
        foreach ($tc in $targetCells) {
            if (-not $vis[$tc.gy * $cols + $tc.gx]) { $missing += $tc }
        }
        if ($missing.Count -eq 0) { break }
        foreach ($tc in $missing) {
            if ($vis[$tc.gy * $cols + $tc.gx]) { continue }
            $tVis = Compute-Reach-Flat $grid $cols $rows $tc.gx $tc.gy
            $bestD = 9999.0; $ax = -1; $ay = -1; $bx = -1; $by = -1
            for ($y = 0; $y -lt $rows; $y++) {
                $yOff = $y * $cols
                for ($x = 0; $x -lt $cols; $x++) {
                    if (-not $tVis[$yOff + $x]) { continue }
                    for ($dy = -$maxBridgeCells; $dy -le $maxBridgeCells; $dy++) {
                        $ny = $y + $dy; if ($ny -lt 0 -or $ny -ge $rows) { continue }
                        $nyOff = $ny * $cols
                        for ($dx = -$maxBridgeCells; $dx -le $maxBridgeCells; $dx++) {
                            $nx = $x + $dx; if ($nx -lt 0 -or $nx -ge $cols) { continue }
                            if (-not $vis[$nyOff + $nx]) { continue }
                            $d = [Math]::Sqrt($dx*$dx + $dy*$dy)
                            if ($d -ge $bestD) { continue }
                            if ($null -ne $forbidBox -and $forbidBox.Length -eq 4) {
                                $hitsForbid = $false
                                $chkSteps = [Math]::Max(2, [int][Math]::Ceiling($d * 2))
                                for ($csI = 1; $csI -lt $chkSteps; $csI++) {
                                    $ct = $csI / [double]$chkSteps
                                    $cxT = [int][Math]::Round($x + ($nx - $x) * $ct)
                                    $cyT = [int][Math]::Round($y + ($ny - $y) * $ct)
                                    if ($cxT -ge $forbidBox[0] -and $cxT -le $forbidBox[1] -and $cyT -ge $forbidBox[2] -and $cyT -le $forbidBox[3]) {
                                        $hitsForbid = $true; break
                                    }
                                }
                                if ($hitsForbid) { continue }
                            }
                            $bestD = $d; $ax = $x; $ay = $y; $bx = $nx; $by = $ny
                        }
                    }
                }
            }
            if ($ax -ge 0) {
                $steps = [Math]::Max(1, [int][Math]::Ceiling($bestD * 2))
                $zA = $zgrid[$ay * $cols + $ax]; $zB = $zgrid[$by * $cols + $bx]
                for ($s = 1; $s -lt $steps; $s++) {
                    $t = $s / [double]$steps
                    $cx = [int][Math]::Round($ax + ($bx - $ax) * $t)
                    $cy = [int][Math]::Round($ay + ($by - $ay) * $t)
                    $ci = $cy * $cols + $cx
                    if ($grid[$ci] -eq '.') {
                        $grid[$ci] = 'o'
                        $zgrid[$ci] = if ($t -lt 0.5) { $zA } else { $zB }
                    }
                }
                $bridges++
                Write-Host ("  Bridged '{0}' ({1:F1} cells: ({2},{3})->({4},{5}))" -f $tc.name, $bestD, $ax, $ay, $bx, $by)
                $vis = Compute-Reach-Flat $grid $cols $rows $seedGx $seedGy
            } else {
                Write-Warning ("  Could not bridge '{0}' within {1} cells!" -f $tc.name, $maxBridgeCells)
            }
        }
    }
    return $bridges
}

function GridFlat-To-Rows([char[]]$arr, [int]$rows, [int]$cols) {
    $out = New-Object string[] $rows
    for ($y = 0; $y -lt $rows; $y++) {
        $sb = New-Object System.Text.StringBuilder $cols
        $yOff = $y * $cols
        for ($x = 0; $x -lt $cols; $x++) {
            $ch = $arr[$yOff + $x]
            [void]$sb.Append($ch)
        }
        $out[$y] = $sb.ToString()
    }
    return $out
}

function Rows-To-GridFlat([string[]]$rowStrs, [int]$rows, [int]$cols) {
    $arr = New-Object char[] ($rows * $cols)
    for ($y = 0; $y -lt $rows; $y++) {
        $s = $rowStrs[$y]
        $yOff = $y * $cols
        for ($x = 0; $x -lt $cols; $x++) {
            $arr[$yOff + $x] = $s[$x]
        }
    }
    return ,$arr
}

$tmpDir = Join-Path $root "tmp_gianthold_rebuild"
if (-not (Test-Path $tmpDir)) { New-Item -ItemType Directory -Path $tmpDir | Out-Null }

# ==============================================================================
# 1. RE-BAKE GIANTHOLD (RUINS OF GIANTHOLD WILDERNESS, 0x70006EB0)
# ==============================================================================
Write-Host "=== 1. Re-baking Ruins of Gianthold Wilderness (0x70006EB0) ==="
$wildArea = $areasByDid70[[uint32]0x70006EB0]
$core.AnalyzeAreaGeometry($wildArea)
$wildPng  = Join-Path $tmpDir "gianthold_3d_ortho.png"
$wildWebp = Join-Path $root "Images\Maps\gianthold_3d_ortho.webp"

# Seal off the exact Gianthold Public Camp + Northern Tor Amphitheater enclosure (lx=0x8E, ly=0x47..0x48):
# South Camp Gate sits at W=(22851.5, 11360.8) [Public side] / W=(22850.9, 11357.0) [Wilderness side]!
# So sealing wy >= 11363.0 inside wx in [22718.0 .. 22882.0] cleanly separates the entire Public Camp & Tor amphitheater
# while leaving the South Wilderness Gate at wy=11357.0 completely open and connected to the wilderness canyon trails!
$wildSpec = New-Object OutdoorRenderSpec -Property @{
    Key = "Gianthold"; Label = "Ruins of Gianthold"; Slug = "gianthold";
    ZoneType = "Wilderness"; Region = $wildArea.Region; AreaDid70 = 0x70006EB0;
    Bx0 = $wildArea.MinBx; Bx1 = $wildArea.MaxBx; By0 = $wildArea.MinBy; By1 = $wildArea.MaxBy;
    AllowedLandblocks = $wildArea.Landblocks.ToArray();
    IsSkyHub = $false; MaxSidePx = 3800; TargetPxPerM = 5.0; CanopyCutAboveGround = 3.4;
    AutoCropToPlayable = $true;
    NavCellPxOverride = 5;
    ExcludedWorldBox = [double[]]@(22718.0, 22882.0, 11363.0, 11690.0);
    OutPngPath = $wildPng
}
$wRes = $core.RenderOutdoorZone($wildSpec)
Convert-PngToWebP -PngPath $wildPng -WebpPath $wildWebp -Quality 82 -MaxSizeKB 2600 -FallbackMaxSide 2400
Write-Host ("  Wilderness rendered: {0}x{1} (orig {2}x{3}), navGrid {4}x{5} cs={6}, ax={7:F5} bx={8:F2} ay={9:F5} by={10:F2}" -f `
    $wRes.Width, $wRes.Height, $wRes.OrigW, $wRes.OrigH, $wRes.Cols, $wRes.Rows, $wRes.CellSize, $wRes.Ax, $wRes.BxC, $wRes.Ay, $wRes.ByC)

function World-To-UV($res, [double]$wx, [double]$wy) {
    return @{
        u = [Math]::Round(($wx - $res.BxC) / $res.Ax, 1)
        v = [Math]::Round(($wy - $res.ByC) / $res.Ay, 1)
    }
}

$wGrid = Rows-To-GridFlat $wRes.GridRows $wRes.Rows $wRes.Cols
$wZGrid = Rows-To-GridFlat $wRes.ZRows $wRes.Rows $wRes.Cols

# Build clean Wilderness Portals (South Camp Gate + 3 Gianthold Farshifter Jump Points!)
$wGateUV = World-To-UV $wRes (0x8E * 160.0 + 130.9) (0x46 * 160.0 + 157.0)
$wEyeUV  = World-To-UV $wRes (0x8C * 160.0 + 139.1) (0x46 * 160.0 + 123.2)
$wFistUV = World-To-UV $wRes (0x90 * 160.0 + 9.8)   (0x47 * 160.0 + 118.4)
$wHrtUV  = World-To-UV $wRes (0x8E * 160.0 + 53.5)  (0x44 * 160.0 + 27.9)

$wildPortals = @(
    [ordered]@{ key="Gianthold Camp";         label="Gianthold (Public Camp Gate)";       u=$wGateUV.u; v=$wGateUV.v; oz=224.8; kind="hub" },
    [ordered]@{ key="__Farshift_Stormeye__";  label="Storm's Eye Encampment (Farshifter)";u=$wEyeUV.u;  v=$wEyeUV.v;  oz=229.7; kind="teleporter"; farshift_Id="stormeye" },
    [ordered]@{ key="__Farshift_Stormfist__"; label="Storm's Fist Encampment (Farshifter)";u=$wFistUV.u;v=$wFistUV.v; oz=223.5; kind="teleporter"; farshift_Id="stormfist" },
    [ordered]@{ key="__Farshift_Stormheart__";label="Storm's Heart Encampment (Farshifter)";u=$wHrtUV.u;v=$wHrtUV.v;  oz=166.8; kind="teleporter"; farshift_Id="stormheart" }
)

# Exact 9 Ruins of Gianthold wilderness quests from 0x0E000006 Area 0x70006EB0 pins (NO Gianthold Tor — Tor is in Public Camp!)
$wildQuestDefs = @(
    @{ name="Foundation of Discord";    lx=0x8B; ly=0x48; x=20.3;  y=96.6;  z=195.3; territory="stormeye" },
    @{ name="The Prison of the Planes"; lx=0x8C; ly=0x47; x=116.3; y=104.8; z=214.2; territory="stormeye" },
    @{ name="A Cry for Help";           lx=0x8D; ly=0x48; x=130.2; y=68.1;  z=164.7; territory="stormeye" },
    @{ name="Feast or Famine";          lx=0x8F; ly=0x48; x=123.8; y=96.9;  z=182.4; territory="stormfist" },
    @{ name="The Crucible";             lx=0x90; ly=0x48; x=12.3;  y=121.0; z=203.3; territory="stormfist" },
    @{ name="A Cabal for One";          lx=0x90; ly=0x48; x=104.4; y=80.0;  z=182.0; territory="stormfist" },
    @{ name="The Maze of Madness";      lx=0x8D; ly=0x43; x=72.5;  y=68.1;  z=141.7; territory="stormheart" },
    @{ name="Trial by Fire";            lx=0x8E; ly=0x43; x=34.9;  y=46.9;  z=164.5; territory="stormheart" },
    @{ name="Madstone Crater";          lx=0x8F; ly=0x43; x=113.6; y=84.5;  z=151.9; territory="stormheart" }
)
$wildQuests = @()
foreach ($qd in $wildQuestDefs) {
    $uv = World-To-UV $wRes ($qd.lx * 160.0 + $qd.x) ($qd.ly * 160.0 + $qd.y)
    $wildQuests += [ordered]@{ name=$qd.name; u=$uv.u; v=$uv.v; oz=$qd.z; kind="door" }
}

# Clean Wilderness Landmarks ONLY (NO public camp Bank/Auction/Mail/Tavern/Vendors!)
$wildPoiDefs = @(
    @{ name="Storm's Eye Territory";  cat="Landmark"; lx=0x8C; ly=0x46; x=139.1; y=123.2; detail="Storm's Eye Giant Territory — unlocks Storm's Eye on Gianthold Farshifter (Heroic & Epic)." },
    @{ name="Storm's Fist Territory"; cat="Landmark"; lx=0x90; ly=0x47; x=9.8;   y=118.4; detail="Storm's Fist Giant Territory — unlocks Storm's Fist on Gianthold Farshifter (Heroic & Epic)." },
    @{ name="Storm's Heart Territory";cat="Landmark"; lx=0x8E; ly=0x44; x=53.5;  y=27.9;  detail="Storm's Heart Giant Territory — unlocks Storm's Heart on Gianthold Farshifter (Heroic & Epic)." },
    @{ name="Fields of Immolation";   cat="Landmark"; lx=0x8C; ly=0x45; x=23.7;  y=122.2; detail="Wilderness Explorer landmark in western Ruins of Gianthold." },
    @{ name="Madstone Source";        cat="Landmark"; lx=0x8F; ly=0x43; x=74.2;  y=47.6;  detail="Wilderness Explorer landmark outside Madstone Crater." },
    @{ name="Crucible Stronghold";    cat="Landmark"; lx=0x90; ly=0x48; x=12.5;  y=83.6;  detail="Wilderness Explorer landmark approaching The Crucible." },
    @{ name="Orrery Prison";          cat="Landmark"; lx=0x8C; ly=0x47; x=94.5;  y=107.5; detail="Wilderness Explorer landmark outside The Prison of the Planes." }
)
$wildPois = @()
foreach ($pd in $wildPoiDefs) {
    $uv = World-To-UV $wRes ($pd.lx * 160.0 + $pd.x) ($pd.ly * 160.0 + $pd.y)
    $wildPois += [ordered]@{ name=$pd.name; category=$pd.cat; u=$uv.u; v=$uv.v; r=10; detail=$pd.detail }
}

# Carve doorway thresholds & verify 100% single-component connectivity across all 4 portals + 9 quests!
$wTargets = @()
foreach ($p in $wildPortals) {
    $sn = Snap-And-Carve-Pin -grid $wGrid -zgrid $wZGrid -cols $wRes.Cols -rows $wRes.Rows -cs $wRes.CellSize -u $p.u -v $p.v -oz $p.oz -zBase $wRes.ZBase -zStep $wRes.ZStep -maxRadius 14
    $wTargets += @{ name=$p.key; gx=$sn.gx; gy=$sn.gy }
}
foreach ($q in $wildQuests) {
    $sn = Snap-And-Carve-Pin -grid $wGrid -zgrid $wZGrid -cols $wRes.Cols -rows $wRes.Rows -cs $wRes.CellSize -u $q.u -v $q.v -oz $q.oz -zBase $wRes.ZBase -zStep $wRes.ZStep -maxRadius 14
    $wTargets += @{ name=$q.name; gx=$sn.gx; gy=$sn.gy }
}
$wMainSeed = Find-Largest-Component-Seed $wGrid $wRes.Cols $wRes.Rows
Write-Host ("  Wilderness main component seed: ({0},{1}) size={2}" -f $wMainSeed.gx, $wMainSeed.gy, $wMainSeed.size)
# Forbid any doorway/connectivity bridge from cutting across the sealed Public Camp enclosure!
$campBoxGx0 = [int][Math]::Floor(((22718.0 - $wRes.BxC) / $wRes.Ax) / $wRes.CellSize)
$campBoxGx1 = [int][Math]::Ceiling(((22882.0 - $wRes.BxC) / $wRes.Ax) / $wRes.CellSize)
$campBoxGy0 = [int][Math]::Floor(((11690.0 - $wRes.ByC) / $wRes.Ay) / $wRes.CellSize)
$campBoxGy1 = [int][Math]::Ceiling(((11363.0 - $wRes.ByC) / $wRes.Ay) / $wRes.CellSize)
$wBridges = Ensure-Connected-To-Main -grid $wGrid -zgrid $wZGrid -cols $wRes.Cols -rows $wRes.Rows -cs $wRes.CellSize -seedGx $wMainSeed.gx -seedGy $wMainSeed.gy -targetCells $wTargets -maxBridgeCells 36 -forbidBox ([int[]]@($campBoxGx0, $campBoxGx1, $campBoxGy0, $campBoxGy1))
$wVisFinal = Compute-Reach-Flat $wGrid $wRes.Cols $wRes.Rows $wMainSeed.gx $wMainSeed.gy
$wReachOk = ($wTargets | Where-Object { $wVisFinal[$_.gy * $wRes.Cols + $_.gx] }).Count
Write-Host ("  Wilderness pin doorway/connectivity check complete: {0}/{1} reachable in main component (bridges={2})" -f $wReachOk, $wTargets.Count, $wBridges)

$wildObj = [ordered]@{
    key = "Gianthold"
    label = "Ruins of Gianthold"
    zone_Type = "Wilderness"
    parent_Hub = "Gianthold Camp"
    region_Group = "Eberron Hubs & Wildernesses"
    image = "Images/Maps/gianthold_3d_ortho.webp"
    ortho_Image = "Images/Maps/gianthold_3d_ortho.webp"
    width = $wRes.Width
    height = $wRes.Height
    meters_Per_Px = [Math]::Round([Math]::Abs($wRes.Ax), 3)
    mounts_Allowed = $true
    default_Arrival = "Gianthold Camp"
    z_Range_Label = ("{0:F0}m .. {1:F0}m" -f $wRes.MinZ, $wRes.MaxZ)
    attribution = "Map (c) Standing Stone Games - Orthographic Terrain Map & Pins"
    calibration = [ordered]@{
        ax = [Math]::Round($wRes.Ax, 5); bx = [Math]::Round($wRes.BxC, 2)
        ay = [Math]::Round($wRes.Ay, 5); by = [Math]::Round($wRes.ByC, 2)
    }
    navGrid = [ordered]@{
        cellSize = $wRes.CellSize; cols = $wRes.Cols; rows = $wRes.Rows
        zBase = [Math]::Round($wRes.ZBase, 2); zStep = [Math]::Round($wRes.ZStep, 3); is3D = $true
        grid = @(GridFlat-To-Rows $wGrid $wRes.Rows $wRes.Cols)
        zGrid = @(GridFlat-To-Rows $wZGrid $wRes.Rows $wRes.Cols)
        zTopGrid = @()
    }
    portals = $wildPortals
    pois = $wildPois
    quests = $wildQuests
    hires_3d = $true
}
$wildJs = "/* On-demand 3D Hub Map Chunk: Gianthold */`r`nif(typeof __ddoRegisterHubMapChunk === `"function`") { __ddoRegisterHubMapChunk(`"Gianthold`", " + (ConvertTo-Json -InputObject $wildObj -Compress -Depth 20) + "); }`r`n"
[IO.File]::WriteAllText((Join-Path $root "JavaScript\Map_Data\hubs\gianthold.js"), $wildJs, $utf8NoBom)

# ==============================================================================
# 2. RE-BAKE GIANTHOLD CAMP (PUBLIC ENCLAVE, 0x70007274)
# ==============================================================================
Write-Host "`n=== 2. Re-baking Gianthold (Public Camp, 0x70007274) ==="
$campArea = $areasByDid70[[uint32]0x70007274]
$core.AnalyzeAreaGeometry($campArea)
$campPng  = Join-Path $tmpDir "gianthold_camp_3d_ortho.png"
$campWebp = Join-Path $root "Images\Maps\gianthold_camp_3d_ortho.webp"

$campSpec = New-Object OutdoorRenderSpec -Property @{
    Key = "Gianthold Camp"; Label = "Gianthold (Public Camp)"; Slug = "gianthold_camp";
    ZoneType = "Hub"; Region = $campArea.Region; AreaDid70 = 0x70007274;
    Bx0 = $campArea.MinBx; Bx1 = $campArea.MaxBx; By0 = $campArea.MinBy; By1 = $campArea.MaxBy;
    AllowedLandblocks = $campArea.Landblocks.ToArray();
    IsSkyHub = $false; MaxSidePx = 2800; TargetPxPerM = 5.0; CanopyCutAboveGround = 3.4;
    AutoCropToPlayable = $true;
    OutPngPath = $campPng
}
$cRes = $core.RenderOutdoorZone($campSpec)
Convert-PngToWebP -PngPath $campPng -WebpPath $campWebp -Quality 82 -MaxSizeKB 2600 -FallbackMaxSide 2400
Write-Host ("  Camp rendered: {0}x{1} (orig {2}x{3}), navGrid {4}x{5} cs={6} (covers {7}x{8}), ax={9:F5} bx={10:F2} ay={11:F5} by={12:F2}" -f `
    $cRes.Width, $cRes.Height, $cRes.OrigW, $cRes.OrigH, $cRes.Cols, $cRes.Rows, $cRes.CellSize, ($cRes.Cols*$cRes.CellSize), ($cRes.Rows*$cRes.CellSize), $cRes.Ax, $cRes.BxC, $cRes.Ay, $cRes.ByC)

$cGrid = Rows-To-GridFlat $cRes.GridRows $cRes.Rows $cRes.Cols
$cZGrid = Rows-To-GridFlat $cRes.ZRows $cRes.Rows $cRes.Cols

$cGateUV   = World-To-UV $cRes (0x8E * 160.0 + 131.5) (0x47 * 160.0 + 0.8)
$cFarUV    = World-To-UV $cRes (0x8E * 160.0 + 77.0)  (0x47 * 160.0 + 120.3)
$cMktUV    = World-To-UV $cRes (0x8E * 160.0 + 122.2) (0x47 * 160.0 + 106.2)
$cTorUV    = World-To-UV $cRes (0x8E * 160.0 + 44.5)  (0x48 * 160.0 + 77.5)
$cSanctUV  = World-To-UV $cRes (0x8E * 160.0 + 78.0)  (0x48 * 160.0 + 44.2)

$campPortals = @(
    [ordered]@{ key="Marketplace";            label="Stormreach Market";                   u=$cMktUV.u;  v=$cMktUV.v;  oz=225.0; kind="hub" },
    [ordered]@{ key="__Gianthold_Farshifter__";label="Gianthold Farshifter (Narkonk)";     u=$cFarUV.u;  v=$cFarUV.v;  oz=222.7; kind="teleporter"; farshifter_Hub="Gianthold" },
    [ordered]@{ key="Gianthold";              label="Ruins of Gianthold (Wilderness Gate)";u=$cGateUV.u; v=$cGateUV.v; oz=220.2; kind="wilderness" }
)

# Gianthold Tor + The Reaver's Fate & The Fall of Truth (Stormreaver's Inner Sanctum raid door — NOT a public hub!)
$campQuests = @(
    [ordered]@{ name="Gianthold Tor";     u=$cTorUV.u;   v=$cTorUV.v;   oz=266.4; kind="door" },
    [ordered]@{ name="The Reaver's Fate"; u=$cSanctUV.u; v=$cSanctUV.v; oz=256.9; kind="raid_npc" },
    [ordered]@{ name="The Fall of Truth"; u=$cSanctUV.u; v=$cSanctUV.v; oz=256.9; kind="raid_npc" }
)

# Clean Public Camp POIs directly from $cRes.Pins (Area 0x70007274)
$campPois = @()
$skipNames = @("Gianthold Farshifter", "Ruins of Gianthold", "Stormreach Market", "Gianthold Tor", "Stormreaver's Inner Sanctum")
$seenCampPois = New-Object 'System.Collections.Generic.HashSet[string]'
foreach ($cp in ($cRes.Pins | Sort-Object Name)) {
    $cleanName = ($cp.Name -replace '\[[a-z]+\]$', '').Trim()
    if (-not $cleanName -or ($skipNames -contains $cleanName) -or -not $seenCampPois.Add($cleanName.ToLower())) { continue }
    $uP = [Math]::Round([double]$cp.U, 1); $vP = [Math]::Round([double]$cp.V, 1)
    if ($uP -lt 2 -or $uP -gt ($cRes.Width - 2) -or $vP -lt 2 -or $vP -gt ($cRes.Height - 2)) { continue }
    $cat = switch -Regex ($cleanName) {
        'Bank'          { 'Bank'; break }
        'Auction'       { 'Auction'; break }
        'Mail'          { 'Mailbox'; break }
        'Hireling'      { 'Hirelings'; break }
        'Morksarn|Barkeep' { 'Tavern'; break }
        'Vendor|Quartermaster' { 'Shops'; break }
        'Monument'      { 'Crafting'; break }
        'Armec|Regnak|Rukts' { 'Crafting'; break }
        default         { 'Quest Giver' }
    }
    $campPois += [ordered]@{ name=$cleanName; category=$cat; u=$uP; v=$vP; r=9; detail="$cleanName ($cat)" }
}

$cTargets = @()
foreach ($p in $campPortals) {
    $sn = Snap-And-Carve-Pin -grid $cGrid -zgrid $cZGrid -cols $cRes.Cols -rows $cRes.Rows -cs $cRes.CellSize -u $p.u -v $p.v -oz $p.oz -zBase $cRes.ZBase -zStep $cRes.ZStep -maxRadius 14
    $cTargets += @{ name=$p.key; gx=$sn.gx; gy=$sn.gy }
}
foreach ($q in $campQuests) {
    $sn = Snap-And-Carve-Pin -grid $cGrid -zgrid $cZGrid -cols $cRes.Cols -rows $cRes.Rows -cs $cRes.CellSize -u $q.u -v $q.v -oz $q.oz -zBase $cRes.ZBase -zStep $cRes.ZStep -maxRadius 14
    $cTargets += @{ name=$q.name; gx=$sn.gx; gy=$sn.gy }
}
$cMainSeed = Find-Largest-Component-Seed $cGrid $cRes.Cols $cRes.Rows
Write-Host ("  Camp main component seed: ({0},{1}) size={2}" -f $cMainSeed.gx, $cMainSeed.gy, $cMainSeed.size)
$cBridges = Ensure-Connected-To-Main -grid $cGrid -zgrid $cZGrid -cols $cRes.Cols -rows $cRes.Rows -cs $cRes.CellSize -seedGx $cMainSeed.gx -seedGy $cMainSeed.gy -targetCells $cTargets -maxBridgeCells 28
$cVisFinal = Compute-Reach-Flat $cGrid $cRes.Cols $cRes.Rows $cMainSeed.gx $cMainSeed.gy
$cReachOk = ($cTargets | Where-Object { $cVisFinal[$_.gy * $cRes.Cols + $_.gx] }).Count
Write-Host ("  Camp pin doorway/connectivity check complete: {0}/{1} reachable in main component (bridges={2})" -f $cReachOk, $cTargets.Count, $cBridges)

$campObj = [ordered]@{
    key = "Gianthold Camp"
    label = "Gianthold (Public Camp)"
    zone_Type = "Hub"
    parent_Hub = "Gianthold"
    region_Group = "Eberron Hubs & Wildernesses"
    image = "Images/Maps/gianthold_camp_3d_ortho.webp"
    ortho_Image = "Images/Maps/gianthold_camp_3d_ortho.webp"
    width = $cRes.Width
    height = $cRes.Height
    meters_Per_Px = [Math]::Round([Math]::Abs($cRes.Ax), 3)
    mounts_Allowed = $true
    default_Arrival = "Marketplace"
    z_Range_Label = ("{0:F0}m .. {1:F0}m" -f $cRes.MinZ, $cRes.MaxZ)
    attribution = "Map (c) Standing Stone Games - Orthographic Terrain Map & Pins"
    calibration = [ordered]@{
        ax = [Math]::Round($cRes.Ax, 5); bx = [Math]::Round($cRes.BxC, 2)
        ay = [Math]::Round($cRes.Ay, 5); by = [Math]::Round($cRes.ByC, 2)
    }
    navGrid = [ordered]@{
        cellSize = $cRes.CellSize; cols = $cRes.Cols; rows = $cRes.Rows
        zBase = [Math]::Round($cRes.ZBase, 2); zStep = [Math]::Round($cRes.ZStep, 3); is3D = $true
        grid = @(GridFlat-To-Rows $cGrid $cRes.Rows $cRes.Cols)
        zGrid = @(GridFlat-To-Rows $cZGrid $cRes.Rows $cRes.Cols)
        zTopGrid = @()
    }
    portals = $campPortals
    pois = $campPois
    quests = $campQuests
    hires_3d = $true
}
$campJs = "/* On-demand 3D Hub Map Chunk: Gianthold Camp */`r`nif(typeof __ddoRegisterHubMapChunk === `"function`") { __ddoRegisterHubMapChunk(`"Gianthold Camp`", " + (ConvertTo-Json -InputObject $campObj -Compress -Depth 20) + "); }`r`n"
[IO.File]::WriteAllText((Join-Path $root "JavaScript\Map_Data\hubs\gianthold_camp.js"), $campJs, $utf8NoBom)

# ==============================================================================
# 3. UPDATE JavaScript/hub_Map_Manifest.js FOR BOTH GIANTHOLD ENTRIES
# ==============================================================================
Write-Host "`n=== 3. Updating JavaScript/hub_Map_Manifest.js ==="
$manPath = Join-Path $root "JavaScript\hub_Map_Manifest.js"
$manRaw = [IO.File]::ReadAllText($manPath, [Text.Encoding]::UTF8)
$mMan = [regex]::Match($manRaw, '(?s)^(.*?const DDO_HUB_MAP_MANIFEST = )(\{.*\})(;\s*)$')
if (-not $mMan.Success) { throw "Could not parse hub_Map_Manifest.js" }
$manObj = $ser.DeserializeObject($mMan.Groups[2].Value)

foreach ($upd in @(
    @{ k="Gianthold";      obj=$wildObj; img="Images/Maps/gianthold_3d_ortho.webp";      chunk="JavaScript/Map_Data/hubs/gianthold.js" },
    @{ k="Gianthold Camp"; obj=$campObj; img="Images/Maps/gianthold_camp_3d_ortho.webp"; chunk="JavaScript/Map_Data/hubs/gianthold_camp.js" }
)) {
    $o = $upd.obj
    $manObj["hubs"][$upd.k] = [ordered]@{
        key = $o.key; label = $o.label; zone_Type = $o.zone_Type; parent_Hub = $o.parent_Hub;
        region_Group = $o.region_Group; chunk = $upd.chunk; image = $upd.img;
        width = $o.width; height = $o.height; default_Arrival = $o.default_Arrival;
        quest_Count = $o.quests.Count; portal_Count = $o.portals.Count; hires_3d = $true
    }
    if ($manObj.ContainsKey("uv_Stubs") -and $manObj["uv_Stubs"] -is [System.Collections.IDictionary]) {
        $pMap = [ordered]@{}
        foreach ($p in $o.portals) { $pMap[$p.key] = @($p.u, $p.v) }
        $qMap = [ordered]@{}
        foreach ($q in $o.quests) { $qMap[$q.name.ToLower()] = @($q.u, $q.v) }
        $arrP = $o.portals | Where-Object { $_.key -eq $o.default_Arrival } | Select-Object -First 1
        if (-not $arrP) { $arrP = $o.portals[0] }
        $manObj["uv_Stubs"][$upd.k] = [ordered]@{
            width = $o.width; height = $o.height; mpp = $o.meters_Per_Px;
            arrival = @($arrP.u, $arrP.v); portals = $pMap; quests = $qMap
        }
    }
}
$manOut = $mMan.Groups[1].Value + (ConvertTo-Json -InputObject $manObj -Compress -Depth 20) + ";`r`n"
[IO.File]::WriteAllText($manPath, $manOut, $utf8NoBom)

# Clean up tmp dir
Remove-Item -Recurse -Force $tmpDir -ErrorAction SilentlyContinue
Write-Host "DONE! Rebuilt Gianthold Wilderness & Gianthold Camp cleanly."
