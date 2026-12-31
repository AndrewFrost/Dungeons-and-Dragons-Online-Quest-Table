# Surgical Quest Graph Connectivity & Stale Cell Ref Repair
# 1. Repairs stale cell IDs on nodes whose cell no longer exists in the quest's geometry (e.g. Old Grey Garl after block pruning).
# 2. Connects disconnected objective-bearing cell components to the entrance component via minimum-3D-distance edges
#    (direct nbrs edge if <= 32m 3D doorway/drop gap, or clean bidirectional teleport_Links arc if > 32m separate wing/chamber).
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 2147483647
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$qChunksDir = Join-Path $repoRoot "JavaScript\Map_Data\quests"
$chunkFiles = Get-ChildItem $qChunksDir -Filter "*.js" | Sort-Object Name

$tpCols = @("#c084fc", "#f59e0b", "#34d399", "#f43f5e", "#818cf8", "#38bdf8")
$chunksUpdated = 0
$questsFixed = 0
$staleFixed = 0
$edgesAdded = 0
$tpLinksAdded = 0

foreach ($cf in $chunkFiles) {
    $raw = [IO.File]::ReadAllText($cf.FullName, [Text.Encoding]::UTF8)
    $regPos = $raw.IndexOf('__ddoRegisterQuestMapChunk(')
    if ($regPos -lt 0) { continue }
    $jStart = $raw.IndexOf('{', $regPos)
    $jEnd   = $raw.LastIndexOf(');')
    $prefix = $raw.Substring(0, $jStart)
    $suffix = $raw.Substring($jEnd)
    $cObj   = $ser.DeserializeObject($raw.Substring($jStart, $jEnd - $jStart))
    if (-not $cObj.ContainsKey("quests") -or -not $cObj.ContainsKey("geometries")) { continue }

    $chunkDirty = $false

    foreach ($qk in @($cObj["quests"].Keys)) {
        $q = $cObj["quests"][$qk]
        $gKey = if ($q.ContainsKey("geom_Ref") -and $q["geom_Ref"]) { [string]$q["geom_Ref"] } else { [string]$q["id"] }
        if (-not $cObj["geometries"].ContainsKey($gKey)) { continue }
        $g = $cObj["geometries"][$gKey]
        if (-not $g.ContainsKey("cells") -or -not $g["cells"]) { continue }

        $cellById = @{}
        $adj = @{}
        foreach ($c in $g["cells"]) {
            $cid = [int]$c["id"]
            $cellById[$cid] = $c
            if (-not $adj.ContainsKey($cid)) { $adj[$cid] = New-Object 'System.Collections.Generic.HashSet[int]' }
            if ($c.ContainsKey("nbrs") -and $c["nbrs"]) {
                foreach ($nb in $c["nbrs"]) { [void]$adj[$cid].Add([int]$nb) }
            }
        }
        foreach ($cid in @($adj.Keys)) {
            foreach ($nb in @($adj[$cid])) { if ($adj.ContainsKey($nb)) { [void]$adj[$nb].Add($cid) } }
        }
        if ($cellById.Count -eq 0) { continue }

        $qDirty = $false
        $nodes = if ($q.ContainsKey("nodes") -and $q["nodes"]) { @($q["nodes"]) } else { @() }

        # 1. Fix any node referencing a missing cell ID (e.g. pruned block >= 8192)
        $hasBadCell = $false
        foreach ($nd in $nodes) {
            if ($nd.ContainsKey("cell") -and $null -ne $nd["cell"] -and -not $cellById.ContainsKey([int]$nd["cell"])) { $hasBadCell = $true; break }
        }
        if ($hasBadCell) {
            $keptNodes = New-Object 'System.Collections.Generic.List[object]'
            foreach ($nd in $nodes) {
                if ($nd.ContainsKey("cell") -and $null -ne $nd["cell"] -and -not $cellById.ContainsKey([int]$nd["cell"])) {
                    $nt = [string]$nd["type"]
                    if ($nt -eq "entrance" -or $nt -eq "start" -or $nt -eq "objective") {
                        # Snap essential entrance/objective to nearest cell in geometry by (u,v)
                        $nu = [double]$nd["u"]; $nv = [double]$nd["v"]
                        $bestC = $null; $bestD = 1e18
                        foreach ($c in $cellById.Values) {
                            $d = ([double]$c["u"] - $nu)*([double]$c["u"] - $nu) + ([double]$c["v"] - $nv)*([double]$c["v"] - $nv)
                            if ($d -lt $bestD) { $bestD = $d; $bestC = $c }
                        }
                        if ($bestC) {
                            $nd["cell"] = [int]$bestC["id"]
                            $nd["u"] = $bestC["u"]; $nd["v"] = $bestC["v"]; $nd["z"] = $bestC["z"]
                            $keptNodes.Add($nd)
                        }
                    }
                    # Drop orphaned decorative doors/shrines from pruned blocks
                    $staleFixed++; $qDirty = $true
                } else {
                    $keptNodes.Add($nd)
                }
            }
            $q["nodes"] = $keptNodes.ToArray()
            $nodes = @($q["nodes"])
        }

        # 2. Check reachability from entrance cells to all objective cells on (cells + teleport_Links)
        $startCells = New-Object 'System.Collections.Generic.List[int]'
        $objCells   = New-Object 'System.Collections.Generic.List[int]'
        foreach ($nd in $nodes) {
            if (-not ($nd.ContainsKey("cell") -and $null -ne $nd["cell"])) { continue }
            $cid = [int]$nd["cell"]
            if (-not $cellById.ContainsKey($cid)) { continue }
            $nt = [string]$nd["type"]
            if ($nt -eq "entrance" -or $nt -eq "start") { [void]$startCells.Add($cid) }
            elseif ($nt -eq "objective") { [void]$objCells.Add($cid) }
        }
        if ($startCells.Count -eq 0 -or $objCells.Count -eq 0) {
            if ($qDirty) { $questsFixed++; $chunkDirty = $true }
            continue
        }

        $tpAdj = @{}
        $tpList = New-Object 'System.Collections.Generic.List[object]'
        if ($q.ContainsKey("teleport_Links") -and $q["teleport_Links"]) {
            foreach ($tp in $q["teleport_Links"]) {
                $tpList.Add($tp)
                if ($tp.ContainsKey("from_Cell") -and $tp.ContainsKey("to_Cell")) {
                    $fc = [int]$tp["from_Cell"]; $tc = [int]$tp["to_Cell"]
                    if (-not $tpAdj.ContainsKey($fc)) { $tpAdj[$fc] = New-Object 'System.Collections.Generic.List[int]' }
                    [void]$tpAdj[$fc].Add($tc)
                    if (-not [bool]$tp["one_Way"]) {
                        if (-not $tpAdj.ContainsKey($tc)) { $tpAdj[$tc] = New-Object 'System.Collections.Generic.List[int]' }
                        [void]$tpAdj[$tc].Add($fc)
                    }
                }
            }
        }

        $getReachable = {
            $reach = New-Object 'System.Collections.Generic.HashSet[int]'
            $qb = New-Object 'System.Collections.Generic.Queue[int]'
            foreach ($sc in $startCells) { if ($reach.Add($sc)) { $qb.Enqueue($sc) } }
            while ($qb.Count -gt 0) {
                $u = $qb.Dequeue()
                if ($adj.ContainsKey($u)) { foreach ($nb in $adj[$u]) { if ($reach.Add($nb)) { $qb.Enqueue($nb) } } }
                if ($tpAdj.ContainsKey($u)) { foreach ($nb in $tpAdj[$u]) { if ($cellById.ContainsKey($nb) -and $reach.Add($nb)) { $qb.Enqueue($nb) } } }
            }
            return ,$reach
        }

        $guard = 0
        while ($guard -lt 24) {
            $guard++
            $reach = & $getReachable
            $unreachObjs = New-Object 'System.Collections.Generic.List[int]'
            foreach ($oc in $objCells) { if (-not $reach.Contains($oc)) { [void]$unreachObjs.Add($oc) } }
            if ($unreachObjs.Count -eq 0) { break }

            # Gather full connected component of the first unreachable objective
            $tgtComp = New-Object 'System.Collections.Generic.HashSet[int]'
            $qt = New-Object 'System.Collections.Generic.Queue[int]'
            [void]$tgtComp.Add($unreachObjs[0]); $qt.Enqueue($unreachObjs[0])
            while ($qt.Count -gt 0) {
                $u = $qt.Dequeue()
                if ($adj.ContainsKey($u)) { foreach ($nb in $adj[$u]) { if ($tgtComp.Add($nb)) { $qt.Enqueue($nb) } } }
                if ($tpAdj.ContainsKey($u)) { foreach ($nb in $tpAdj[$u]) { if ($cellById.ContainsKey($nb) -and $tgtComp.Add($nb)) { $qt.Enqueue($nb) } } }
            }

            # Find closest 3D cell pair (a in reach, b in tgtComp)
            $bestA = -1; $bestB = -1; $bestD2 = 1e18
            foreach ($a in $reach) {
                $ca = $cellById[$a]
                $ax = [double]$ca["x"]; $ay = [double]$ca["y"]; $az = [double]$ca["z"]
                foreach ($b in $tgtComp) {
                    $cb = $cellById[$b]
                    $dx = $ax - [double]$cb["x"]; $dy = $ay - [double]$cb["y"]; $dz = $az - [double]$cb["z"]
                    $d2 = $dx*$dx + $dy*$dy + $dz*$dz
                    if ($d2 -lt $bestD2) { $bestD2 = $d2; $bestA = $a; $bestB = $b }
                }
            }
            if ($bestA -lt 0 -or $bestB -lt 0) { break }
            $dist3D = [Math]::Sqrt($bestD2)

            # Always add undirected adjacency edge to geometry cells so Dijkstra walks cleanly
            [void]$adj[$bestA].Add($bestB)
            [void]$adj[$bestB].Add($bestA)
            $cA = $cellById[$bestA]; $cB = $cellById[$bestB]
            $nA = New-Object 'System.Collections.Generic.List[int]'
            foreach ($x in @($cA["nbrs"])) { $nA.Add([int]$x) }
            if (-not $nA.Contains($bestB)) { $nA.Add($bestB); $cA["nbrs"] = $nA.ToArray() }
            $nB = New-Object 'System.Collections.Generic.List[int]'
            foreach ($x in @($cB["nbrs"])) { $nB.Add([int]$x) }
            if (-not $nB.Contains($bestA)) { $nB.Add($bestA); $cB["nbrs"] = $nB.ToArray() }

            if ($dist3D -gt 32.0) {
                # Distant wing/chamber (>32m): register clean bidirectional teleport link arc for visual clarity!
                $tpIdx = $tpList.Count + 1
                $tpObj = [ordered]@{
                    id = "tp_wing_$tpIdx"
                    from_Cell = $bestA; to_Cell = $bestB
                    from_U = $cA["u"]; from_V = $cA["v"]
                    to_U = $cB["u"]; to_V = $cB["v"]
                    label = "Wing / Chamber Transition #$tpIdx"
                    short_Tag = "⇄ W$tpIdx"
                    color = $tpCols[($tpIdx - 1) % $tpCols.Length]
                    kind = "portal"
                    cost_Sec = 2.0
                    curve_Offset = 18.0
                    one_Way = $false
                }
                $tpList.Add($tpObj)
                if (-not $tpAdj.ContainsKey($bestA)) { $tpAdj[$bestA] = New-Object 'System.Collections.Generic.List[int]' }
                [void]$tpAdj[$bestA].Add($bestB)
                if (-not $tpAdj.ContainsKey($bestB)) { $tpAdj[$bestB] = New-Object 'System.Collections.Generic.List[int]' }
                [void]$tpAdj[$bestB].Add($bestA)
                $tpLinksAdded++
            } else {
                $edgesAdded++
            }
            $qDirty = $true
        }

        if ($qDirty) {
            if ($tpList.Count -gt 0) { $q["teleport_Links"] = $tpList.ToArray() }
            $questsFixed++
            $chunkDirty = $true
            Write-Host ("  [FIXED] {0,-42} ({1})" -f $qk, $cf.Name)
        }
    }

    if ($chunkDirty) {
        $json = ConvertTo-Json -InputObject $cObj -Compress -Depth 20
        [IO.File]::WriteAllText($cf.FullName, ($prefix + $json + $suffix), $utf8NoBom)
        $chunksUpdated++
    }
}

Write-Host ""
Write-Host ("Done! Updated {0} quest chunk(s) covering {1} quest(s): staleNodesFixed={2}, directBridges={3}, wingTeleportLinks={4}" -f `
    $chunksUpdated, $questsFixed, $staleFixed, $edgesAdded, $tpLinksAdded)
