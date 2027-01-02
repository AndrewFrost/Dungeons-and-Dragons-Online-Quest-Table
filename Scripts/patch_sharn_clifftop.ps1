$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$sharnPath = Join-Path $repoRoot 'JavaScript\Map_Data\hubs\sharn.js'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 2147483647

$raw = [IO.File]::ReadAllText($sharnPath, [Text.Encoding]::UTF8)
$marker = '__ddoRegisterHubMapChunk("Sharn", '
$mIdx = $raw.IndexOf($marker)
if ($mIdx -lt 0) { throw "Could not find Sharn chunk registration marker in $sharnPath" }
$jStart = $mIdx + $marker.Length
$jEnd = $raw.LastIndexOf('); }')
if ($jEnd -le $jStart) { throw "Could not locate end of Sharn JSON payload" }
$jsonText = $raw.Substring($jStart, $jEnd - $jStart)
$hub = $ser.DeserializeObject($jsonText)

# 1. Mark Harbor portal on the Clifftop elevator as arrival_Only: true
$harborPatched = $false
foreach ($p in @($hub["portals"])) {
    if ($p["key"] -eq "Harbor") {
        $p["label"] = "Arrival from Harbor"
        $p["arrival_Only"] = $true
        $harborPatched = $true
    }
}
if (-not $harborPatched) { throw "Harbor portal not found in sharn.js" }

# 2. Decode RLE grid, zGrid, zTopGrid
$zAlpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
$ng = $hub["navGrid"]
$cs = [int]$ng["cellSize"]
$cols = [int]$ng["cols"]
$rows = [int]$ng["rows"]

function Decode-CellRow([string]$line, [int]$cols) {
    $out = New-Object 'char[]' $cols
    for ($k = 0; $k -lt $cols; $k++) { $out[$k] = '.' }
    if ($line.Length -eq $cols) {
        for ($k = 0; $k -lt $cols; $k++) { $out[$k] = $line[$k] }
        return ,$out
    }
    $x = 0; $i = 0; $len = $line.Length
    while ($i -lt $len -and $x -lt $cols) {
        $cnt = 0
        while ($i -lt $len -and $line[$i] -ge '0' -and $line[$i] -le '9') {
            $cnt = $cnt * 10 + ([int]$line[$i] - 48)
            $i++
        }
        if ($i -ge $len) { break }
        $ch = $line[$i++]
        $run = if ($cnt -gt 0) { $cnt } else { 1 }
        $end = [Math]::Min($cols, $x + $run)
        for (; $x -lt $end; $x++) { $out[$x] = $ch }
    }
    return ,$out
}

function Decode-ZRow([string]$line, [int]$cols) {
    $out = New-Object 'char[]' $cols
    for ($k = 0; $k -lt $cols; $k++) { $out[$k] = '.' }
    if ([string]::IsNullOrEmpty($line)) { return ,$out }
    if ($line.Length -eq $cols -and $line.IndexOf('~') -lt 0) {
        for ($k = 0; $k -lt $cols; $k++) { $out[$k] = $line[$k] }
        return ,$out
    }
    $x = 0; $i = 0; $len = $line.Length
    while ($i -lt $len -and $x -lt $cols) {
        $run = 1
        if ($line[$i] -eq '~') {
            $i++
            $cnt = 0
            while ($i -lt $len -and $line[$i] -ge '0' -and $line[$i] -le '9') {
                $cnt = $cnt * 10 + ([int]$line[$i] - 48)
                $i++
            }
            $run = if ($cnt -gt 0) { $cnt } else { 1 }
            if ($i -ge $len) { break }
        }
        $ch = $line[$i++]
        $end = [Math]::Min($cols, $x + $run)
        for (; $x -lt $end; $x++) { $out[$x] = $ch }
    }
    return ,$out
}

function Encode-CellRow([char[]]$arr) {
    $sb = New-Object System.Text.StringBuilder($arr.Length)
    $i = 0; $n = $arr.Length
    while ($i -lt $n) {
        $ch = $arr[$i]; $j = $i + 1
        while ($j -lt $n -and $arr[$j] -eq $ch) { $j++ }
        $cnt = $j - $i
        if ($cnt -ge 3) { [void]$sb.Append($cnt).Append($ch) }
        else { [void]$sb.Append($ch, $cnt) }
        $i = $j
    }
    return $sb.ToString()
}

function Encode-ZRow([char[]]$arr) {
    $sb = New-Object System.Text.StringBuilder($arr.Length)
    $i = 0; $n = $arr.Length
    while ($i -lt $n) {
        $ch = $arr[$i]; $j = $i + 1
        while ($j -lt $n -and $arr[$j] -eq $ch) { $j++ }
        $cnt = $j - $i
        if ($cnt -ge 4) { [void]$sb.Append('~').Append($cnt).Append($ch) }
        else { [void]$sb.Append($ch, $cnt) }
        $i = $j
    }
    return $sb.ToString()
}

$gridArr = @($ng["grid"])
$zArr = @($ng["zGrid"])
$ztArr = if ($ng.ContainsKey("zTopGrid") -and $ng["zTopGrid"]) { @($ng["zTopGrid"]) } else { $null }

$newGrid = New-Object System.Collections.ArrayList
$newZ = New-Object System.Collections.ArrayList
$newZt = if ($ztArr) { New-Object System.Collections.ArrayList } else { $null }

$clearedCount = 0
for ($r = 0; $r -lt $rows; $r++) {
    $cr = Decode-CellRow ([string]$gridArr[$r]) $cols
    $zr = Decode-ZRow ([string]$zArr[$r]) $cols
    $ztr = if ($ztArr) { Decode-ZRow ([string]$ztArr[$r]) $cols } else { $null }
    $v = ($r + 0.5) * $cs
    for ($c = 0; $c -lt $cols; $c++) {
        $u = ($c + 0.5) * $cs
        # Block the gated northern arch/stub & inaccessible NE cliff arc behind the two closed gates:
        #   st_ravenloft_gatebarovia_gates.entity at (342.7, 117.3) and (495.6, 118.0)
        $inBlockedNE = (($u -ge 342.0 -and $v -le 122.0) -or ($u -ge 488.0 -and $v -le 176.0))
        if ($inBlockedNE -and $cr[$c] -ne '.') {
            $cr[$c] = '.'
            $zr[$c] = '.'
            if ($ztr) { $ztr[$c] = '.' }
            $clearedCount++
        }
    }
    [void]$newGrid.Add((Encode-CellRow $cr))
    [void]$newZ.Add((Encode-ZRow $zr))
    if ($newZt) { [void]$newZt.Add((Encode-ZRow $ztr)) }
}

# Verify no quest/portal/POI pin lies inside the blocked NE region
foreach ($groupName in @("portals", "quests", "pois")) {
    foreach ($item in @($hub[$groupName])) {
        if (-not $item) { continue }
        $iu = [double]$item["u"]; $iv = [double]$item["v"]
        if (($iu -ge 342.0 -and $iv -le 122.0) -or ($iu -ge 488.0 -and $iv -le 176.0)) {
            $nm = if ($item.ContainsKey("name")) { $item["name"] } else { $item["label"] }
            throw "Blocked NE mask covers $groupName pin '$nm' at ($iu, $iv)!"
        }
    }
}

$ng["grid"] = $newGrid.ToArray()
$ng["zGrid"] = $newZ.ToArray()
if ($newZt) { $ng["zTopGrid"] = $newZt.ToArray() }

# 3. Add Sharn Bridge Lift (teleport) connecting Lower Bridge elevator (272.5, 202.5, z=620.8)
#    <-> Upper East Bridge deck (322.5, 192.5, z=653.0) so West->East routing uses the lift instead of fallback straight lines.
$hub["teleports"] = @(
    [ordered]@{
        from_U = 272.5
        from_V = 202.5
        to_U = 322.5
        to_V = 192.5
        cost_Sec = 3.5
        label = "Sharn Bridge Lift"
        bidirectional = $true
    }
)

$outJson = $ser.Serialize($hub)
$outJs = "/* On-demand 3D Hub Map Chunk: Sharn */`r`nif(typeof __ddoRegisterHubMapChunk === `"function`") { __ddoRegisterHubMapChunk(`"Sharn`", " + $outJson + "); }`r`n"
[IO.File]::WriteAllText($sharnPath, $outJs, $utf8NoBom)
Write-Host ("Patched sharn.js: Harbor=arrival_Only, cleared {0} NE cells, added Sharn Bridge Lift teleport." -f $clearedCount)
