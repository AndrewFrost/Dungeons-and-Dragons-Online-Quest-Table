# Rebuild Lower Necropolis (0x70005ABB), Upper Necropolis (0x7000D63E - new public hub),
# Orchard of the Macabre (0x70007BE2 - masked L-shaped public cutout), and Upper Necropolis medallion (0x4102B4D8).
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Drawing

. (Join-Path $PSScriptRoot "ddo_3d_map_renderer_core.ps1")
$DdoDir = Resolve-DdoInstallDir ""
$core = [DdoMapCoreEngine]::Open($DdoDir)
$areasByDid70 = $core.BuildFullAreaLandblockIndex()

$tmpDir = Join-Path $root "tmp_necropolis_rebuild"
if (-not (Test-Path $tmpDir)) { New-Item -ItemType Directory -Path $tmpDir | Out-Null }

# ==============================================================================
# HELPER FUNCTIONS (Matching rebuild_gianthold_maps.ps1 gold standard)
# ==============================================================================
function World-To-UV($res, [double]$wx, [double]$wy) {
    return @{
        u = [Math]::Round(($wx - $res.BxC) / $res.Ax, 1)
        v = [Math]::Round(($wy - $res.ByC) / $res.Ay, 1)
    }
}

function Snap-And-Carve-Pin {
    param(
        [char[]]$grid, [char[]]$zgrid,
        [int]$cols, [int]$rows, [int]$cs,
        [double]$u, [double]$v, [double]$oz,
        [double]$zBase, [double]$zStep,
        [int]$maxRadius = 14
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
                if (-not $vis[$ni] -and $grid[$ni] -ne '.') { $vis[$ni] = $true; $q.Enqueue($ni) }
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
        [char[]]$grid, [char[]]$zgrid,
        [int]$cols, [int]$rows, [int]$cs,
        [int]$seedGx, [int]$seedGy,
        [array]$targetCells,
        [int]$maxBridgeCells = 34,
        [array]$forbidBoxes = $null
    )
    $bridges = 0
    for ($pass = 0; $pass -lt 8; $pass++) {
        $vis = Compute-Reach-Flat $grid $cols $rows $seedGx $seedGy
        $missing = @($targetCells | Where-Object { -not $vis[$_.gy * $cols + $_.gx] })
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
                            if ($null -ne $forbidBoxes -and $forbidBoxes.Count -gt 0) {
                                $hitsForbid = $false
                                $chkSteps = [Math]::Max(2, [int][Math]::Ceiling($d * 2))
                                for ($csI = 1; $csI -lt $chkSteps; $csI++) {
                                    $ct = $csI / [double]$chkSteps
                                    $cxT = [int][Math]::Round($x + ($nx - $x) * $ct)
                                    $cyT = [int][Math]::Round($y + ($ny - $y) * $ct)
                                    foreach ($fb in $forbidBoxes) {
                                        if ($cxT -ge $fb[0] -and $cxT -le $fb[1] -and $cyT -ge $fb[2] -and $cyT -le $fb[3]) {
                                            $hitsForbid = $true; break
                                        }
                                    }
                                    if ($hitsForbid) { break }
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
        for ($x = 0; $x -lt $cols; $x++) { [void]$sb.Append($arr[$yOff + $x]) }
        $out[$y] = $sb.ToString()
    }
    return $out
}

function Rows-To-GridFlat([string[]]$rowStrs, [int]$rows, [int]$cols) {
    $arr = New-Object char[] ($rows * $cols)
    for ($y = 0; $y -lt $rows; $y++) {
        $s = $rowStrs[$y]; $yOff = $y * $cols
        for ($x = 0; $x -lt $cols; $x++) { $arr[$yOff + $x] = $s[$x] }
    }
    return ,$arr
}

function Pack-LB([int]$reg, [int]$bx, [int]$by) {
    return [uint32](($reg -shl 16) -bor ($bx -shl 8) -bor $by)
}

try {
# ==============================================================================
# 0. BUILD UPPER NECROPOLIS MEDALLION (Official DDO Black Mausoleum Sigil 0x4102B4D8)
# ==============================================================================
Write-Host "=== 0. Building Upper Necropolis Atlas Medallion (0x4102B4D8) ==="
$rawVig = $core.ReadSurface41([uint32]0x4102B4D8)
if (-not $rawVig) { throw "Could not read 0x4102B4D8 surface!" }
$srcBmp = [DdoMapCoreEngine]::DecodeMap41Bitmap($rawVig)
$medPng = Join-Path $tmpDir "upper_necropolis_medallion.png"
$medWebp = Join-Path $root "Images\AtlasLandmarks\upper_necropolis.webp"
$outBmp = New-Object System.Drawing.Bitmap 96, 96, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$gM = [System.Drawing.Graphics]::FromImage($outBmp)
$gM.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$gM.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gp = New-Object System.Drawing.Drawing2D.GraphicsPath
$gp.AddEllipse(1.0, 1.0, 94.0, 94.0)
$gM.SetClip($gp)
# Slight zoom crop (12% inset) so the golden Black Mausoleum sigil door fills the circular medallion cleanly!
$gM.DrawImage($srcBmp, (New-Object System.Drawing.Rectangle -8, -8, 112, 112))
$gM.ResetClip()
$penRim = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(200, 15, 23, 42)), 2.2
$gM.DrawEllipse($penRim, 1.1, 1.1, 93.8, 93.8)
$penRim.Dispose(); $gp.Dispose(); $gM.Dispose(); $srcBmp.Dispose()
$outBmp.Save($medPng, [System.Drawing.Imaging.ImageFormat]::Png)
$outBmp.Dispose()
Convert-PngToWebP -PngPath $medPng -WebpPath $medWebp -Quality 90 -MaxSizeKB 120 -FallbackMaxSide 96
Write-Host "  Saved medallion: $medWebp"

# ==============================================================================
# 1. RE-BAKE LOWER NECROPOLIS (0x70005ABB — 5 southern blocks, full NavGrid to House Phiarlan!)
# ==============================================================================
Write-Host "`n=== 1. Re-baking The Necropolis (Lower, 0x70005ABB) ==="
$lowBlocks = [uint32[]]@(
    (Pack-LB 1 147 246), (Pack-LB 1 147 247),
    (Pack-LB 1 148 245), (Pack-LB 1 148 246), (Pack-LB 1 148 247)
)
$lowPng  = Join-Path $tmpDir "the_necropolis_3d_ortho.png"
$lowWebp = Join-Path $root "Images\Maps\the_necropolis_3d_ortho.webp"
$lowSpec = New-Object OutdoorRenderSpec -Property @{
    Key = "The Necropolis"; Label = "The Necropolis (Lower)"; Slug = "the_necropolis";
    ZoneType = "Hub"; Region = 1; AreaDid70 = 0x70005ABB;
    Bx0 = 147; Bx1 = 148; By0 = 245; By1 = 247;
    AllowedLandblocks = $lowBlocks;
    IsSkyHub = $false; MaxSidePx = 3200; TargetPxPerM = 5.0; CanopyCutAboveGround = 3.2;
    AutoCropToPlayable = $true;
    NavCellPxOverride = 5;
    ExtraSeedsWorld = [double[][]]@(
        [double[]]@(23764.8, 39273.3),  # House Phiarlan Gate
        [double[]]@(23738.6, 39402.7),  # Teleport Spawn
        [double[]]@(23655.7, 39660.4)   # North Gate to Upper Necropolis
    );
    OutPngPath = $lowPng
}
$lRes = $core.RenderOutdoorZone($lowSpec)
Convert-PngToWebP -PngPath $lowPng -WebpPath $lowWebp -Quality 82 -MaxSizeKB 2600 -FallbackMaxSide 2400
Write-Host ("  Lower rendered: {0}x{1} (orig {2}x{3}), navGrid {4}x{5} cs={6} (covers {7}x{8}), ax={9:F5} bx={10:F2} ay={11:F5} by={12:F2}" -f `
    $lRes.Width, $lRes.Height, $lRes.OrigW, $lRes.OrigH, $lRes.Cols, $lRes.Rows, $lRes.CellSize, ($lRes.Cols*$lRes.CellSize), ($lRes.Rows*$lRes.CellSize), $lRes.Ax, $lRes.BxC, $lRes.Ay, $lRes.ByC)

$lGrid = Rows-To-GridFlat $lRes.GridRows $lRes.Rows $lRes.Cols
$lZGrid = Rows-To-GridFlat $lRes.ZRows $lRes.Rows $lRes.Cols

$lPhiUV  = World-To-UV $lRes 23764.8 39273.3
$lTpUV   = World-To-UV $lRes 23738.62 39402.68
$lFarUV  = World-To-UV $lRes 23737.7 39397.5
$lUppUV  = World-To-UV $lRes 23655.7 39660.4

$lowPortals = @(
    [ordered]@{ key="House Phiarlan";           label="House Phiarlan Gate";                            u=$lPhiUV.u; v=$lPhiUV.v; oz=1001.0; kind="hub" },
    [ordered]@{ key="__Teleport__";             label="Teleport Spawn (Lower Necropolis)";              u=$lTpUV.u;  v=$lTpUV.v;  oz=999.4;  kind="teleport" },
    [ordered]@{ key="__Necro_Farshifter_Up__";  label="Farshifter → Upper Necropolis (Gavonn Monthip)"; u=$lFarUV.u; v=$lFarUV.v; oz=999.7;  kind="hub"; dest_Hub="Upper Necropolis"; dest_Arrival="__Necro_Farshifter_Down__" },
    [ordered]@{ key="Upper Necropolis";         label="Upper Necropolis Gate (North Path)";             u=$lUppUV.u; v=$lUppUV.v; oz=1002.0; kind="hub" }
)

# Exact 15 Lower Necropolis Quests (Necro Parts 1, 2, 3 ONLY — zero Upper/Orchard bleed!)
$lowQuestDefs = @(
    @{ name="Tomb of the Crimson Heart";  wx=23657.7; wy=39438.9; z=1000.0 },
    @{ name="Tomb of the Sanguine Heart"; wx=23671.8; wy=39481.4; z=1001.4 },
    @{ name="Tomb of the Immortal Heart"; wx=23631.8; wy=39507.6; z=1006.4 },
    @{ name="Tomb of the Burning Heart";  wx=23599.5; wy=39479.8; z=1002.5 },
    @{ name="The Bloody Crypt";           wx=23634.1; wy=39484.9; z=1015.9 },
    @{ name="Tomb of the Shadow Knight";  wx=23710.6; wy=39499.3; z=999.8  },
    @{ name="The Shadow Crypt";           wx=23712.1; wy=39535.0; z=1006.4 },
    @{ name="Tomb of the Shadow King";    wx=23684.9; wy=39572.9; z=1001.9 },
    @{ name="Tomb of the Shadow Guard";   wx=23726.6; wy=39592.6; z=998.7  },
    @{ name="Tomb of the Shadow Lord";    wx=23740.2; wy=39544.5; z=1001.3 },
    @{ name="Tomb of the Forbidden";      wx=23616.8; wy=39564.7; z=1001.7 },
    @{ name="Tomb of the Unhallowed";     wx=23595.3; wy=39580.9; z=1004.6 },
    @{ name="Tomb of the Tormented";      wx=23592.5; wy=39611.5; z=1005.6 },
    @{ name="Tomb of the Blighted";       wx=23625.9; wy=39615.9; z=1005.0 },
    @{ name="The Cursed Crypt";           wx=23604.6; wy=39585.0; z=1009.0 }
)
$lowQuests = @()
foreach ($qd in $lowQuestDefs) {
    $uv = World-To-UV $lRes $qd.wx $qd.wy
    $lowQuests += [ordered]@{ name=$qd.name; u=$uv.u; v=$uv.v; oz=$qd.z; kind="door" }
}

# Clean Lower Necropolis POIs (services + key quest givers; zero Orchard/Upper bleed!)
$lowPoiDefs = @(
    @{ name="One Foot Inn";              cat="Tavern";      wx=23789.5; wy=39338.7; detail="One Foot Inn — Lower Necropolis tavern & rest area." },
    @{ name="Barkeep";                   cat="Tavern";      wx=23796.3; wy=39343.1; detail="Tavern Barkeep — sells tavern food/drink & buys junk loot." },
    @{ name="General Vendor";            cat="Shops";       wx=23783.6; wy=39340.8; detail="General Vendor — repairs gear & buys junk loot." },
    @{ name="Banker";                    cat="Bank";        wx=23755.7; wy=39311.2; detail="Outdoor Banker near One Foot Inn." },
    @{ name="Auctioneer";                cat="Auction";     wx=23760.7; wy=39311.0; detail="Outdoor Auctioneer near One Foot Inn." },
    @{ name="Mail Boxes";                cat="Mailbox";     wx=23795.9; wy=39328.6; detail="Mail Boxes outside One Foot Inn." },
    @{ name="Sir Pythias the Radiant";   cat="Quest Giver"; wx=23747.0; wy=39405.5; detail="Silver Flame Quest Giver (The Cursed Crypt)." },
    @{ name="Samir Sirka";               cat="Quest Giver"; wx=23747.8; wy=39401.1; detail="Silver Flame Quest Giver (Tomb of the Shadow King)." },
    @{ name="Kyriel Kallistae";          cat="Quest Giver"; wx=23752.0; wy=39404.6; detail="Silver Flame Quest Giver (Tomb of the Tormented)." },
    @{ name="Vikram Nanpoor";            cat="Quest Giver"; wx=23789.2; wy=39307.7; detail="Quest Giver (The Bloody Crypt & Scarab Turn-In)." },
    @{ name="Jakob Izakanos";            cat="Quest Giver"; wx=23764.9; wy=39324.7; detail="Silver Flame Amulet upgrade quest giver." },
    @{ name="Squire Rale";               cat="Quest Giver"; wx=23747.6; wy=39327.9; detail="Emerald Claw / Necropolis Part 1–3 quest giver." },
    @{ name="Loremistress Jinna";        cat="Quest Giver"; wx=23746.3; wy=39344.5; detail="Necropolis Part 2 quest giver (The Shadow Crypt)." },
    @{ name="Fram Redbones";             cat="Quest Giver"; wx=23753.8; wy=39329.7; detail="Necropolis quest giver." }
)
$lowPois = @()
foreach ($pd in $lowPoiDefs) {
    $uv = World-To-UV $lRes $pd.wx $pd.wy
    $lowPois += [ordered]@{ name=$pd.name; category=$pd.cat; u=$uv.u; v=$uv.v; r=9; detail=$pd.detail }
}

$lTargets = @()
foreach ($p in $lowPortals) {
    $sn = Snap-And-Carve-Pin -grid $lGrid -zgrid $lZGrid -cols $lRes.Cols -rows $lRes.Rows -cs $lRes.CellSize -u $p.u -v $p.v -oz $p.oz -zBase $lRes.ZBase -zStep $lRes.ZStep -maxRadius 16
    $lTargets += @{ name=$p.key; gx=$sn.gx; gy=$sn.gy }
}
foreach ($q in $lowQuests) {
    $sn = Snap-And-Carve-Pin -grid $lGrid -zgrid $lZGrid -cols $lRes.Cols -rows $lRes.Rows -cs $lRes.CellSize -u $q.u -v $q.v -oz $q.oz -zBase $lRes.ZBase -zStep $lRes.ZStep -maxRadius 16
    $lTargets += @{ name=$q.name; gx=$sn.gx; gy=$sn.gy }
}
$lSeed = Find-Largest-Component-Seed $lGrid $lRes.Cols $lRes.Rows
$lBridges = Ensure-Connected-To-Main -grid $lGrid -zgrid $lZGrid -cols $lRes.Cols -rows $lRes.Rows -cs $lRes.CellSize -seedGx $lSeed.gx -seedGy $lSeed.gy -targetCells $lTargets -maxBridgeCells 36
$lVis = Compute-Reach-Flat $lGrid $lRes.Cols $lRes.Rows $lSeed.gx $lSeed.gy
$lReachOk = ($lTargets | Where-Object { $lVis[$_.gy * $lRes.Cols + $_.gx] }).Count
Write-Host ("  Lower connectivity: {0}/{1} reachable in main component (bridges={2})" -f $lReachOk, $lTargets.Count, $lBridges)

$lowObj = [ordered]@{
    key = "The Necropolis"
    label = "The Necropolis (Lower)"
    zone_Type = "Hub"
    parent_Hub = "House Phiarlan"
    region_Group = "Eberron Hubs & Wildernesses"
    image = "Images/Maps/the_necropolis_3d_ortho.webp"
    ortho_Image = "Images/Maps/the_necropolis_3d_ortho.webp"
    width = $lRes.Width
    height = $lRes.Height
    meters_Per_Px = [Math]::Round([Math]::Abs($lRes.Ax), 3)
    mounts_Allowed = $true
    default_Arrival = "House Phiarlan"
    z_Range_Label = ("{0:F0}m .. {1:F0}m" -f $lRes.MinZ, $lRes.MaxZ)
    attribution = "Map (c) Standing Stone Games - Orthographic Terrain Map & Pins"
    calibration = [ordered]@{
        ax = [Math]::Round($lRes.Ax, 5); bx = [Math]::Round($lRes.BxC, 2)
        ay = [Math]::Round($lRes.Ay, 5); by = [Math]::Round($lRes.ByC, 2)
    }
    navGrid = [ordered]@{
        cellSize = $lRes.CellSize; cols = $lRes.Cols; rows = $lRes.Rows
        zBase = [Math]::Round($lRes.ZBase, 2); zStep = [Math]::Round($lRes.ZStep, 3); is3D = $true
        grid = @(GridFlat-To-Rows $lGrid $lRes.Rows $lRes.Cols)
        zGrid = @(GridFlat-To-Rows $lZGrid $lRes.Rows $lRes.Cols)
        zTopGrid = @()
    }
    portals = $lowPortals
    pois = $lowPois
    quests = $lowQuests
    hires_3d = $true
}
$lowJs = "/* On-demand 3D Hub Map Chunk: The Necropolis */`r`nif(typeof __ddoRegisterHubMapChunk === `"function`") { __ddoRegisterHubMapChunk(`"The Necropolis`", " + (ConvertTo-Json -InputObject $lowObj -Compress -Depth 20) + "); }`r`n"
[IO.File]::WriteAllText((Join-Path $root "JavaScript\Map_Data\hubs\the_necropolis.js"), $lowJs, $utf8NoBom)

# ==============================================================================
# 2. BUILD NEW UPPER NECROPOLIS (0x7000D63E — 2 northern citadel blocks: Ground Camp + Epic Terrace!)
# ==============================================================================
Write-Host "`n=== 2. Building Upper Necropolis (0x7000D63E) ==="
$uppBlocks = [uint32[]]@( (Pack-LB 1 147 248), (Pack-LB 1 147 249) )
$uppPng  = Join-Path $tmpDir "upper_necropolis_3d_ortho.png"
$uppWebp = Join-Path $root "Images\Maps\upper_necropolis_3d_ortho.webp"
$uppSpec = New-Object OutdoorRenderSpec -Property @{
    Key = "Upper Necropolis"; Label = "Upper Necropolis"; Slug = "upper_necropolis";
    ZoneType = "Hub"; Region = 1; AreaDid70 = 0x7000D63E;
    Bx0 = 147; Bx1 = 147; By0 = 248; By1 = 249;
    AllowedLandblocks = $uppBlocks;
    IsSkyHub = $false; MaxSidePx = 2800; TargetPxPerM = 5.0; CanopyCutAboveGround = 3.2;
    AutoCropToPlayable = $true;
    NavCellPxOverride = 5;
    ExtraSeedsWorld = [double[][]]@(
        [double[]]@(23645.9, 39722.1),  # South Gate from Lower Necropolis
        [double[]]@(23653.2, 39746.8),  # Heroic Main Camp / Dytiana Farshifter
        [double[]]@(23590.0, 39775.2),  # Black Mausoleum (Litany of the Dead)
        [double[]]@(23544.8, 39848.4),  # Upper Epic Camp
        [double[]]@(23617.4, 39858.9),  # Ascension Chamber / Mark of Death
        [double[]]@(23648.6, 39998.6)   # North Gate to Orchard of the Macabre
    );
    OutPngPath = $uppPng
}
$uRes = $core.RenderOutdoorZone($uppSpec)
Convert-PngToWebP -PngPath $uppPng -WebpPath $uppWebp -Quality 82 -MaxSizeKB 2600 -FallbackMaxSide 2400
Write-Host ("  Upper rendered: {0}x{1} (orig {2}x{3}), navGrid {4}x{5} cs={6} (covers {7}x{8}), ax={9:F5} bx={10:F2} ay={11:F5} by={12:F2}" -f `
    $uRes.Width, $uRes.Height, $uRes.OrigW, $uRes.OrigH, $uRes.Cols, $uRes.Rows, $uRes.CellSize, ($uRes.Cols*$uRes.CellSize), ($uRes.Rows*$uRes.CellSize), $uRes.Ax, $uRes.BxC, $uRes.Ay, $uRes.ByC)

$uGrid = Rows-To-GridFlat $uRes.GridRows $uRes.Rows $uRes.Cols
$uZGrid = Rows-To-GridFlat $uRes.ZRows $uRes.Rows $uRes.Cols

$uLowUV  = World-To-UV $uRes 23645.9 39722.1
$uFarUV  = World-To-UV $uRes 23653.2 39746.8
$uTpUV   = World-To-UV $uRes 23575.7 39785.6  # Exact necropolis-landscape-transport-top telepad (Greater TP / Airship landing!)
$uOrcUV  = World-To-UV $uRes 23648.6 39998.6

$uppPortals = @(
    [ordered]@{ key="The Necropolis";            label="Lower Necropolis Gate (South Path)";             u=$uLowUV.u; v=$uLowUV.v; oz=999.6;  kind="hub" },
    [ordered]@{ key="__Necro_Farshifter_Down__"; label="Farshifter → Lower Necropolis (Dytiana Ysianna)";u=$uFarUV.u; v=$uFarUV.v; oz=1000.5; kind="hub"; dest_Hub="The Necropolis"; dest_Arrival="__Teleport__" },
    [ordered]@{ key="__Teleport__";              label="Greater Teleport & Airship Drop-Off";            u=$uTpUV.u;  v=$uTpUV.v;  oz=1004.4; kind="teleport" },
    [ordered]@{ key="Orchard of the Macabre";    label="Orchard of the Macabre Gate (Heroic & Epic)";    u=$uOrcUV.u; v=$uOrcUV.v; oz=1050.5; kind="wilderness" }
)

$uLitUV  = World-To-UV $uRes 23590.0 39775.2
$uAbbUV  = World-To-UV $uRes 23615.0 39858.9
$uModUV  = World-To-UV $uRes 23620.0 39858.9
$uppQuests = @(
    [ordered]@{ name="Litany of the Dead"; u=$uLitUV.u; v=$uLitUV.v; oz=1010.0; kind="door" },
    [ordered]@{ name="Ascension Chamber";  u=$uAbbUV.u; v=$uAbbUV.v; oz=1051.9; kind="raid" },
    [ordered]@{ name="The Mark of Death";  u=$uModUV.u; v=$uModUV.v; oz=1051.9; kind="raid" }
)

$uppPoiDefs = @(
    # Ground Tier — Heroic Main Camp (z ~ 1000m)
    @{ name="Fountain of Necrotic Might (Heroic)"; cat="Crafting";    wx=23665.2; wy=39741.6; detail="Heroic Black Abbot raid & Masterwork Tapestry upgrade altar." },
    @{ name="Sir Rohine Stiedra";                  cat="Quest Giver"; wx=23622.0; wy=39754.8; detail="Heroic Quest Giver (Litany of the Dead & Ascension Chamber)." },
    @{ name="Bittany Devile";                      cat="Quest Giver"; wx=23618.3; wy=39752.5; detail="Heroic Quest Giver (Ghosts of Perdition)." },
    @{ name="Holton Kisane";                       cat="Quest Giver"; wx=23624.3; wy=39750.2; detail="Heroic Quest Giver (Desecrated Temple of Vol)." },
    @{ name="Lineya Ibane";                        cat="Quest Giver"; wx=23627.4; wy=39742.9; detail="Heroic Quest Giver (Inferno of the Damned)." },
    @{ name="Lowan Nilmani";                       cat="Quest Giver"; wx=23631.1; wy=39753.5; detail="Heroic Quest Giver (Flesh Maker's Laboratory)." },
    @{ name="Balkar Aislin (Tapestry Collector)";  cat="Shops";       wx=23668.5; wy=39763.5; detail="Exchanges 20 Tattered Tapestries for Minos Legens & helmets." },
    @{ name="Bilk Howland (Tome Collector)";       cat="Shops";       wx=23666.4; wy=39757.6; detail="Exchanges Tome of Untold Legends pages for named weapons." },
    @{ name="Racella Unary (Shield Collector)";    cat="Shops";       wx=23662.0; wy=39766.0; detail="Exchanges Shield of Legend fragments for named shields." },
    # Upper Terrace — Epic Camp (z ~ 1041m)
    @{ name="Fountain of Necrotic Might (Epic)";   cat="Crafting";    wx=23534.9; wy=39846.0; detail="Epic Orchard / Epic Tapestry Shreds upgrade altar." },
    @{ name="Agmont Juste (Epic)";                 cat="Quest Giver"; wx=23544.8; wy=39848.4; detail="Epic Orchard Arc & The Mark of Death raid quest giver." },
    @{ name="Birtran Kenworthy (Epic)";            cat="Quest Giver"; wx=23540.1; wy=39855.8; detail="Epic Quest Giver (Ghosts of Perdition — Epic)." },
    @{ name="Nesta Davir (Epic)";                  cat="Quest Giver"; wx=23541.4; wy=39839.6; detail="Epic Quest Giver (Desecrated Temple of Vol — Epic)." },
    @{ name="Paramis Tyl (Epic)";                  cat="Quest Giver"; wx=23548.1; wy=39859.5; detail="Epic Quest Giver (Flesh Maker's Laboratory — Epic)." },
    @{ name="Tengir Greathall (Epic)";             cat="Quest Giver"; wx=23553.8; wy=39851.1; detail="Epic Quest Giver (Inferno of the Damned — Epic)." },
    @{ name="Hamond Byre (Epic Transport)";        cat="Landmark";    wx=23559.5; wy=39849.2; detail="Epic Orchard transport & Silver Flame envoy on Upper Terrace." }
)
$uppPois = @()
foreach ($pd in $uppPoiDefs) {
    $uv = World-To-UV $uRes $pd.wx $pd.wy
    $uppPois += [ordered]@{ name=$pd.name; category=$pd.cat; u=$uv.u; v=$uv.v; r=9; detail=$pd.detail }
}

$uTargets = @()
foreach ($p in $uppPortals) {
    $sn = Snap-And-Carve-Pin -grid $uGrid -zgrid $uZGrid -cols $uRes.Cols -rows $uRes.Rows -cs $uRes.CellSize -u $p.u -v $p.v -oz $p.oz -zBase $uRes.ZBase -zStep $uRes.ZStep -maxRadius 18
    $uTargets += @{ name=$p.key; gx=$sn.gx; gy=$sn.gy }
}
foreach ($q in $uppQuests) {
    $sn = Snap-And-Carve-Pin -grid $uGrid -zgrid $uZGrid -cols $uRes.Cols -rows $uRes.Rows -cs $uRes.CellSize -u $q.u -v $q.v -oz $q.oz -zBase $uRes.ZBase -zStep $uRes.ZStep -maxRadius 18
    $uTargets += @{ name=$q.name; gx=$sn.gx; gy=$sn.gy }
}
$uSeed = Find-Largest-Component-Seed $uGrid $uRes.Cols $uRes.Rows
$uBridges = Ensure-Connected-To-Main -grid $uGrid -zgrid $uZGrid -cols $uRes.Cols -rows $uRes.Rows -cs $uRes.CellSize -seedGx $uSeed.gx -seedGy $uSeed.gy -targetCells $uTargets -maxBridgeCells 42
$uVis = Compute-Reach-Flat $uGrid $uRes.Cols $uRes.Rows $uSeed.gx $uSeed.gy
$uReachOk = ($uTargets | Where-Object { $uVis[$_.gy * $uRes.Cols + $_.gx] }).Count
Write-Host ("  Upper connectivity: {0}/{1} reachable in main component (bridges={2})" -f $uReachOk, $uTargets.Count, $uBridges)

$uppObj = [ordered]@{
    key = "Upper Necropolis"
    label = "Upper Necropolis"
    zone_Type = "Hub"
    parent_Hub = "The Necropolis"
    region_Group = "Eberron Hubs & Wildernesses"
    image = "Images/Maps/upper_necropolis_3d_ortho.webp"
    ortho_Image = "Images/Maps/upper_necropolis_3d_ortho.webp"
    width = $uRes.Width
    height = $uRes.Height
    meters_Per_Px = [Math]::Round([Math]::Abs($uRes.Ax), 3)
    mounts_Allowed = $true
    default_Arrival = "The Necropolis"
    z_Range_Label = ("{0:F0}m .. {1:F0}m" -f $uRes.MinZ, $uRes.MaxZ)
    attribution = "Map (c) Standing Stone Games - Orthographic Terrain Map & Pins"
    calibration = [ordered]@{
        ax = [Math]::Round($uRes.Ax, 5); bx = [Math]::Round($uRes.BxC, 2)
        ay = [Math]::Round($uRes.Ay, 5); by = [Math]::Round($uRes.ByC, 2)
    }
    navGrid = [ordered]@{
        cellSize = $uRes.CellSize; cols = $uRes.Cols; rows = $uRes.Rows
        zBase = [Math]::Round($uRes.ZBase, 2); zStep = [Math]::Round($uRes.ZStep, 3); is3D = $true
        grid = @(GridFlat-To-Rows $uGrid $uRes.Rows $uRes.Cols)
        zGrid = @(GridFlat-To-Rows $uZGrid $uRes.Rows $uRes.Cols)
        zTopGrid = @()
    }
    portals = $uppPortals
    pois = $uppPois
    quests = $uppQuests
    hires_3d = $true
}
$uppJs = "/* On-demand 3D Hub Map Chunk: Upper Necropolis */`r`nif(typeof __ddoRegisterHubMapChunk === `"function`") { __ddoRegisterHubMapChunk(`"Upper Necropolis`", " + (ConvertTo-Json -InputObject $uppObj -Compress -Depth 20) + "); }`r`n"
[IO.File]::WriteAllText((Join-Path $root "JavaScript\Map_Data\hubs\upper_necropolis.js"), $uppJs, $utf8NoBom)

# ==============================================================================
# 3. RE-BAKE ORCHARD OF THE MACABRE (0x70007BE2 — mask L-shaped Lower+Upper public cutout!)
# ==============================================================================
Write-Host "`n=== 3. Re-baking Orchard of the Macabre Wilderness (0x70007BE2) ==="
$orcArea = $areasByDid70[[uint32]0x70007BE2]
$core.AnalyzeAreaGeometry($orcArea)
$orcPng  = Join-Path $tmpDir "orchard_of_the_macabre_3d_ortho.png"
$orcPngMasked = Join-Path $tmpDir "orchard_of_the_macabre_3d_ortho_masked.png"
$orcWebp = Join-Path $root "Images\Maps\orchard_of_the_macabre_3d_ortho.webp"

# Seal Upper Necropolis (147,248..249) + West Lower (147,246..247) during RenderOutdoorZone:
# wx in [23520..23680], wy in [39200..39996] (leaves Orchard's north entry at wy=40003.9 completely open!).
# Then post-seal East Lower (148,245..247) [wx in 23680..23840, wy in 39200..39680] while keeping (148,248..249) Orchard swamp open!
$orcSpec = New-Object OutdoorRenderSpec -Property @{
    Key = "Orchard of the Macabre"; Label = "Orchard of the Macabre"; Slug = "orchard_of_the_macabre";
    ZoneType = "Wilderness"; Region = 1; AreaDid70 = 0x70007BE2;
    Bx0 = $orcArea.MinBx; Bx1 = $orcArea.MaxBx; By0 = $orcArea.MinBy; By1 = $orcArea.MaxBy;
    AllowedLandblocks = $orcArea.Landblocks.ToArray();
    IsSkyHub = $false; MaxSidePx = 3800; TargetPxPerM = 5.0; CanopyCutAboveGround = 3.2;
    AutoCropToPlayable = $true;
    NavCellPxOverride = 5;
    ExcludedWorldBox = [double[]]@(23520.0, 23680.0, 39200.0, 39996.0);
    ExtraSeedsWorld = [double[][]]@(
        [double[]]@(23648.6, 40003.9),  # True Upper Necropolis Gate
        [double[]]@(23289.3, 39549.5),  # Ghosts of Perdition
        [double[]]@(23287.1, 40296.0),  # Flesh Maker's Laboratory
        [double[]]@(24246.5, 40055.0),  # Inferno of the Damned
        [double[]]@(24079.8, 39427.7)   # Desecrated Temple of Vol
    );
    OutPngPath = $orcPng
}
$oRes = $core.RenderOutdoorZone($orcSpec)
Write-Host ("  Orchard rendered: {0}x{1} (orig {2}x{3}), navGrid {4}x{5} cs={6}, ax={7:F5} bx={8:F2} ay={9:F5} by={10:F2}" -f `
    $oRes.Width, $oRes.Height, $oRes.OrigW, $oRes.OrigH, $oRes.Cols, $oRes.Rows, $oRes.CellSize, $oRes.Ax, $oRes.BxC, $oRes.Ay, $oRes.ByC)

$oGrid = Rows-To-GridFlat $oRes.GridRows $oRes.Rows $oRes.Cols
$oZGrid = Rows-To-GridFlat $oRes.ZRows $oRes.Rows $oRes.Cols

# Seal East-Lower Necropolis (148,245..247) AND double-check Upper+West-Lower (147,246..249) in NavGrid!
$sealedCells = 0
for ($gy = 0; $gy -lt $oRes.Rows; $gy++) {
    $wy = $oRes.ByC + (($gy + 0.5) * $oRes.CellSize) * $oRes.Ay
    for ($gx = 0; $gx -lt $oRes.Cols; $gx++) {
        $wx = $oRes.BxC + (($gx + 0.5) * $oRes.CellSize) * $oRes.Ax
        $inCol147 = ($wx -ge 23518.0 -and $wx -le 23682.0 -and $wy -ge 39198.0 -and $wy -le 39996.0)
        $inLow148 = ($wx -ge 23678.0 -and $wx -le 23842.0 -and $wy -ge 39198.0 -and $wy -le 39682.0)
        if ($inCol147 -or $inLow148) {
            $idx = $gy * $oRes.Cols + $gx
            if ($oGrid[$idx] -ne '.') { $oGrid[$idx] = '.'; $oZGrid[$idx] = '.'; $sealedCells++ }
        }
    }
}
Write-Host "  Sealed $sealedCells extra public-cutout NavGrid cells in Orchard (Lower+Upper Necropolis strictly blocked)"

# Smooth feathered organic shadow mask on the L-shaped Lower+Upper Necropolis cutout in Orchard PNG (no hard rectangular edges!)
$oBmp = New-Object System.Drawing.Bitmap $orcPng
$oBmpCopy = New-Object System.Drawing.Bitmap $oBmp.Width, $oBmp.Height, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$gO = [System.Drawing.Graphics]::FromImage($oBmpCopy)
$gO.DrawImage($oBmp, 0, 0, $oBmp.Width, $oBmp.Height)
$oBmp.Dispose()
$scaleX = $oBmpCopy.Width / [double]$oRes.Width
$scaleY = $oBmpCopy.Height / [double]$oRes.Height
# Render L-shaped cutout onto a small 1/12-scale mask and upsample with HighQualityBicubic for a lush, organic feathered transition!
$mw = [Math]::Max(32, [int][Math]::Round($oBmpCopy.Width / 18.0))
$mh = [Math]::Max(32, [int][Math]::Round($oBmpCopy.Height / 18.0))
$mScaleX = $mw / [double]$oRes.Width
$mScaleY = $mh / [double]$oRes.Height
$maskSmall = New-Object System.Drawing.Bitmap $mw, $mh, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$gMask = [System.Drawing.Graphics]::FromImage($maskSmall)
$gMask.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$gMask.Clear([System.Drawing.Color]::Transparent)
$brMask = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(145, 10, 14, 20))
# Rect 1: Upper + West Lower (wx 23528..23676, wy 39205..39990)
$r1A = World-To-UV $oRes 23528.0 39990.0
$r1B = World-To-UV $oRes 23676.0 39205.0
$gMask.FillRectangle($brMask, [float]($r1A.u * $mScaleX), [float]($r1A.v * $mScaleY), [float](($r1B.u - $r1A.u) * $mScaleX), [float](($r1B.v - $r1A.v) * $mScaleY))
# Rect 2: East Lower (wx 23672..23834, wy 39205..39674)
$r2A = World-To-UV $oRes 23672.0 39674.0
$r2B = World-To-UV $oRes 23834.0 39205.0
$gMask.FillRectangle($brMask, [float]($r2A.u * $mScaleX), [float]($r2A.v * $mScaleY), [float](($r2B.u - $r2A.u) * $mScaleX), [float](($r2B.v - $r2A.v) * $mScaleY))
$brMask.Dispose(); $gMask.Dispose()
# Box-blur the small alpha mask 3 passes for silky-smooth organic canyon feathering!
for ($bp = 0; $bp -lt 3; $bp++) {
    $tmpM = New-Object System.Drawing.Bitmap $mw, $mh, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    for ($my = 0; $my -lt $mh; $my++) {
        for ($mx = 0; $mx -lt $mw; $mx++) {
            $sumA = 0; $cnt = 0
            for ($dy = -1; $dy -le 1; $dy++) {
                $yy = $my + $dy; if ($yy -lt 0 -or $yy -ge $mh) { continue }
                for ($dx = -1; $dx -le 1; $dx++) {
                    $xx = $mx + $dx; if ($xx -lt 0 -or $xx -ge $mw) { continue }
                    $sumA += $maskSmall.GetPixel($xx, $yy).A; $cnt++
                }
            }
            $a = [int][Math]::Round($sumA / [double]$cnt)
            $tmpM.SetPixel($mx, $my, [System.Drawing.Color]::FromArgb($a, 10, 14, 20))
        }
    }
    $maskSmall.Dispose()
    $maskSmall = $tmpM
}
$gO.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gO.DrawImage($maskSmall, 0, 0, $oBmpCopy.Width, $oBmpCopy.Height)
$maskSmall.Dispose(); $gO.Dispose()
$oBmpCopy.Save($orcPngMasked, [System.Drawing.Imaging.ImageFormat]::Png)
$oBmpCopy.Dispose()
Convert-PngToWebP -PngPath $orcPngMasked -WebpPath $orcWebp -Quality 82 -MaxSizeKB 2600 -FallbackMaxSide 2400

$oGateUV = World-To-UV $oRes 23648.6 40003.9
$orcPortals = @(
    [ordered]@{ key="Upper Necropolis"; label="Upper Necropolis Gate (Safe Hub)"; u=$oGateUV.u; v=$oGateUV.v; oz=1050.5; kind="hub" }
)

# Exact 4 Orchard of the Macabre Wilderness Quests ONLY!
$orcQuestDefs = @(
    @{ name="Ghosts of Perdition";      wx=23289.3; wy=39549.5; z=1040.9 },
    @{ name="Flesh Maker's Laboratory"; wx=23287.1; wy=40296.0; z=1030.7 },
    @{ name="Inferno of the Damned";    wx=24246.5; wy=40055.0; z=1044.3 },
    @{ name="Desecrated Temple of Vol"; wx=24079.8; wy=39427.7; z=1001.7 }
)
$orcQuests = @()
foreach ($qd in $orcQuestDefs) {
    $uv = World-To-UV $oRes $qd.wx $qd.wy
    $orcQuests += [ordered]@{ name=$qd.name; u=$uv.u; v=$uv.v; oz=$qd.z; kind="door" }
}
$orcPois = @()

$oTargets = @()
foreach ($p in $orcPortals) {
    $sn = Snap-And-Carve-Pin -grid $oGrid -zgrid $oZGrid -cols $oRes.Cols -rows $oRes.Rows -cs $oRes.CellSize -u $p.u -v $p.v -oz $p.oz -zBase $oRes.ZBase -zStep $oRes.ZStep -maxRadius 16
    $oTargets += @{ name=$p.key; gx=$sn.gx; gy=$sn.gy }
}
foreach ($q in $orcQuests) {
    $sn = Snap-And-Carve-Pin -grid $oGrid -zgrid $oZGrid -cols $oRes.Cols -rows $oRes.Rows -cs $oRes.CellSize -u $q.u -v $q.v -oz $q.oz -zBase $oRes.ZBase -zStep $oRes.ZStep -maxRadius 16
    $oTargets += @{ name=$q.name; gx=$sn.gx; gy=$sn.gy }
}

# Forbid any bridge from cutting through either half of the sealed Lower+Upper Necropolis cutout!
$fb1 = [int[]]@(
    [int][Math]::Floor(((23520.0 - $oRes.BxC) / $oRes.Ax) / $oRes.CellSize),
    [int][Math]::Ceiling(((23680.0 - $oRes.BxC) / $oRes.Ax) / $oRes.CellSize),
    [int][Math]::Floor(((39996.0 - $oRes.ByC) / $oRes.Ay) / $oRes.CellSize),
    [int][Math]::Ceiling(((39200.0 - $oRes.ByC) / $oRes.Ay) / $oRes.CellSize)
)
$fb2 = [int[]]@(
    [int][Math]::Floor(((23680.0 - $oRes.BxC) / $oRes.Ax) / $oRes.CellSize),
    [int][Math]::Ceiling(((23840.0 - $oRes.BxC) / $oRes.Ax) / $oRes.CellSize),
    [int][Math]::Floor(((39680.0 - $oRes.ByC) / $oRes.Ay) / $oRes.CellSize),
    [int][Math]::Ceiling(((39200.0 - $oRes.ByC) / $oRes.Ay) / $oRes.CellSize)
)
$oSeed = Find-Largest-Component-Seed $oGrid $oRes.Cols $oRes.Rows
$oBridges = Ensure-Connected-To-Main -grid $oGrid -zgrid $oZGrid -cols $oRes.Cols -rows $oRes.Rows -cs $oRes.CellSize -seedGx $oSeed.gx -seedGy $oSeed.gy -targetCells $oTargets -maxBridgeCells 42 -forbidBoxes @($fb1, $fb2)
$oVis = Compute-Reach-Flat $oGrid $oRes.Cols $oRes.Rows $oSeed.gx $oSeed.gy
$oReachOk = ($oTargets | Where-Object { $oVis[$_.gy * $oRes.Cols + $_.gx] }).Count
Write-Host ("  Orchard connectivity: {0}/{1} reachable in main component (bridges={2})" -f $oReachOk, $oTargets.Count, $oBridges)

$orcObj = [ordered]@{
    key = "Orchard of the Macabre"
    label = "Orchard of the Macabre"
    zone_Type = "Wilderness"
    parent_Hub = "Upper Necropolis"
    region_Group = "Eberron Hubs & Wildernesses"
    image = "Images/Maps/orchard_of_the_macabre_3d_ortho.webp"
    ortho_Image = "Images/Maps/orchard_of_the_macabre_3d_ortho.webp"
    width = $oRes.Width
    height = $oRes.Height
    meters_Per_Px = [Math]::Round([Math]::Abs($oRes.Ax), 3)
    mounts_Allowed = $true
    default_Arrival = "Upper Necropolis"
    z_Range_Label = ("{0:F0}m .. {1:F0}m" -f $oRes.MinZ, $oRes.MaxZ)
    attribution = "Map (c) Standing Stone Games - Orthographic Terrain Map & Pins"
    calibration = [ordered]@{
        ax = [Math]::Round($oRes.Ax, 5); bx = [Math]::Round($oRes.BxC, 2)
        ay = [Math]::Round($oRes.Ay, 5); by = [Math]::Round($oRes.ByC, 2)
    }
    navGrid = [ordered]@{
        cellSize = $oRes.CellSize; cols = $oRes.Cols; rows = $oRes.Rows
        zBase = [Math]::Round($oRes.ZBase, 2); zStep = [Math]::Round($oRes.ZStep, 3); is3D = $true
        grid = @(GridFlat-To-Rows $oGrid $oRes.Rows $oRes.Cols)
        zGrid = @(GridFlat-To-Rows $oZGrid $oRes.Rows $oRes.Cols)
        zTopGrid = @()
    }
    portals = $orcPortals
    pois = $orcPois
    quests = $orcQuests
    hires_3d = $true
}
$orcJs = "/* On-demand 3D Hub Map Chunk: Orchard of the Macabre */`r`nif(typeof __ddoRegisterHubMapChunk === `"function`") { __ddoRegisterHubMapChunk(`"Orchard of the Macabre`", " + (ConvertTo-Json -InputObject $orcObj -Compress -Depth 20) + "); }`r`n"
[IO.File]::WriteAllText((Join-Path $root "JavaScript\Map_Data\hubs\orchard_of_the_macabre.js"), $orcJs, $utf8NoBom)

Write-Host "`n=== ALL 3 NECROPOLIS MAPS & MEDALLION BUILT SUCCESSFULLY ==="
Write-Host ("  Lower Portals: " + (($lowPortals | ForEach-Object { "$($_.key)=($($_.u),$($_.v))" }) -join ', '))
Write-Host ("  Upper Portals: " + (($uppPortals | ForEach-Object { "$($_.key)=($($_.u),$($_.v))" }) -join ', '))
Write-Host ("  Orchard Portals: " + (($orcPortals | ForEach-Object { "$($_.key)=($($_.u),$($_.v))" }) -join ', '))

} finally {
    $core.Dispose()
    if (Test-Path $tmpDir) { Remove-Item -Recurse -Force $tmpDir -ErrorAction SilentlyContinue }
}
