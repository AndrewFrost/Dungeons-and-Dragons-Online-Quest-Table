# Quest Solver V2 — Offline Objective DAG, Combinational Gate & StateGraph Compiler
# Compiles live .dat 0x79 progression/optionals + Section-1/2/3 mechanical circuits + surgical quest_patches.json
# directly into JavaScript/Map_Data/quests/*.js without freezing any quest!
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File Scripts\compile_quest_solver_v2.ps1 -Quests "Heyton's Rest,Catastrophe,The Pit,The Crucible,The Shadow Crypt,Bastion of Power"
#   powershell -ExecutionPolicy Bypass -File Scripts\compile_quest_solver_v2.ps1 -PackFilter "f2p_korthos,f2p_marketplace"
#   powershell -ExecutionPolicy Bypass -File Scripts\compile_quest_solver_v2.ps1 -All

param(
    [string]$DdoDir = "",
    [string]$Quests = "",
    [string]$PackFilter = "",
    [switch]$All,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
. (Join-Path $RepoRoot "Scripts\ddo_3d_map_renderer_core.ps1")

Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 2147483647
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$DdoPath = Resolve-DdoInstallDir $DdoDir
Write-Host "Opening DDO archives at $DdoPath ..."
$core = [DdoMapCoreEngine]::Open($DdoPath)

# 1. Load coverage audit, quest_patches.json, and Wiki Objective titles
$auditPath = Join-Path $RepoRoot "wiki_exports\map_coverage_audit.json"
$auditObj = $ser.DeserializeObject([IO.File]::ReadAllText($auditPath, [Text.Encoding]::UTF8))
$qaByName = @{}; $qaByNorm = @{}
foreach ($qa in $auditObj["quests"]) {
    if ($qa["status"] -ne "OK") { continue }
    $qn = [string]$qa["quest"]
    $qaByName[$qn] = $qa
    $nk = [DdoMapCoreEngine]::NormalizeQuestKey($qn)
    if ($nk -and -not $qaByNorm.ContainsKey($nk)) { $qaByNorm[$nk] = $qa }
}

$patchPath = Join-Path $RepoRoot "Scripts\quest_patches.json"
$patchRoot = if (Test-Path $patchPath) { $ser.DeserializeObject([IO.File]::ReadAllText($patchPath, [Text.Encoding]::UTF8)) } else { @{} }
$patchMap  = if ($patchRoot.ContainsKey("patches") -and $patchRoot["patches"]) { $patchRoot["patches"] } else { @{} }

$kwCachePath = Join-Path $RepoRoot "wiki_exports\quest_script_keywords.json"
$kwCacheByQuest = if (Test-Path $kwCachePath) { $ser.DeserializeObject([IO.File]::ReadAllText($kwCachePath, [Text.Encoding]::UTF8)) } else { @{} }

$wikiObjByQuest = @{}
$mqPath = Join-Path $RepoRoot "wiki_exports\master_quests.json"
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
            $ov = ($ov -replace '\s+', ' ').Trim()
            if ($ov) { $olist[$oi] = $ov }
        }
        if ($olist.Count -gt 0) {
            $maxI = ($olist.Keys | Measure-Object -Maximum).Maximum
            $arr = New-Object string[] $maxI
            for ($k = 1; $k -le $maxI; $k++) { $arr[$k - 1] = if ($olist.ContainsKey($k)) { $olist[$k] } else { "" } }
            $nk = [DdoMapCoreEngine]::NormalizeQuestKey($pt)
            if ($nk) { $wikiObjByQuest[$nk] = $arr }
        }
    }
}

# 2. Build 0x79 Progression Index + Extended Condition/Optional/Trigger Decoder
Write-Host "Building 0x79 Progression & Optional Index..."
$progIdx = $core.BuildQuestProgressionIndex()

function Sanitize-V2Text {
    param([string]$s, [string]$fallback = "")
    if (-not $s) { return $fallback }
    $t = $s -replace '<[^>]+>', '' -replace '\\q', '"' -replace '\[[a-z]{1,4}\]', ''
    $t = $t -replace '(?i)\.dat\b|EnvCell|Havok|DBPC|FloorPuzzle_|0x[0-9A-Fa-f]{6,8}|client_[a-z_]+', ''
    $t = ($t -replace '\s+', ' ').Trim()
    if (-not $t) { return $fallback }
    return $t
}

function Parse-FullQuest0x79 {
    param([uint32]$did79, [string[]]$wikiObjs)
    $b = $core.GameLogic.ReadDid($core.GlFs, $did79)
    if (-not $b -or $b.Length -lt 10) { return $null }
    $bag = $core.Eng.DecodePropertyBag($b, 4, $core.LocFs)
    $seq = $false; $mustAll = $true; $noReaper = $false; $tpDest = ""
    $conds = New-Object System.Collections.ArrayList
    $opts  = New-Object System.Collections.ArrayList
    $trigs = @{}

    foreach ($kv in $bag) {
        $k = $kv.Key; $v = [string]$kv.Value
        if ($k -eq "Quest_SequentiallyRevealsCompletionConditions") { $seq = ($v -eq "true") }
        elseif ($k -eq "Quest_MustFulfillAllCompletionConditions") { $mustAll = ($v -ne "false") }
        elseif ($k -eq "Quest_NoReaperXP") { $noReaper = ($v -eq "true") }
        elseif ($k -eq "Teleport_Destination") { $tpDest = $v.Trim().Trim('"') }
        elseif ($k -like "Quest_Trigger_*") {
            $tIdx = 0; [void][int]::TryParse($k.Substring(14), [ref]$tIdx)
            if ($tIdx -gt 0) {
                $mD = [regex]::Match($v, 'DungeonEvent_DestinationDID=(0x[0-9A-Fa-f]+)')
                $mKw = [regex]::Match($v, 'DungeonEvent_(?:SourceKeyword|ScriptedEventKeyword)="([^"]*)"')
                $mDm = [regex]::Match($v, 'DMText="([^"]*)"')
                $trigs[$tIdx] = [pscustomobject]@{
                    index = $tIdx
                    destDid = if ($mD.Success) { $mD.Groups[1].Value } else { "" }
                    keyword = if ($mKw.Success) { $mKw.Groups[1].Value } else { "" }
                    dmText  = if ($mDm.Success) { $mDm.Groups[1].Value } else { "" }
                }
            }
        }
        elseif ($k -like "Quest_CompletionCondition_*") {
            $cIdx = 0; [void][int]::TryParse($k.Substring(26), [ref]$cIdx)
            if ($cIdx -le 0) { continue }
            $mEv  = [regex]::Match($v, 'DungeonEvent_ID=([A-Za-z0-9_]+)')
            $mKw  = [regex]::Match($v, 'DungeonEvent_(?:SourceKeyword|ScriptedEventKeyword)="([^"]*)"')
            $mPr  = [regex]::Match($v, 'DungeonEvent_ProgressOverride="([^"]*)"')
            $mDes = [regex]::Match($v, 'DungeonEvent_DescriptionOverride="([^"]*)"')
            $mNum = [regex]::Match($v, 'DungeonEvent_Number=(\d+)')
            $mRev = [regex]::Match($v, 'Quest_RevealedBy=([A-Za-z0-9_]+)')
            $mDst = [regex]::Match($v, 'DungeonEvent_DestinationDID=(0x[0-9A-Fa-f]+)')
            $isAb = $v.Contains("Quest_AbandonedObjective=true")
            $isHd = $v.Contains("Quest_IsHiddenObjective=true")
            $evId = if ($mEv.Success) { $mEv.Groups[1].Value } else { "ScriptedEvent" }
            $kw   = if ($mKw.Success) { $mKw.Groups[1].Value } else { "" }
            $pr   = if ($mPr.Success) { Sanitize-V2Text $mPr.Groups[1].Value "" } else { "" }
            $des  = if ($mDes.Success) { Sanitize-V2Text $mDes.Groups[1].Value "" } else { "" }
            $cnt  = if ($mNum.Success) { [Math]::Max(1, [int]$mNum.Groups[1].Value) } else { 1 }
            $revRaw = if ($mRev.Success) { $mRev.Groups[1].Value } else { "" }
            $revNums = @()
            if ($revRaw -match 'Quest_CompletionCondition_(\d+)') { $revNums = @([int]$Matches[1]) }
            $lbl = if ($des -and $des.Length -ge 4) { $des }
                   elseif ($wikiObjs -and $cIdx -le $wikiObjs.Length -and $wikiObjs[$cIdx - 1]) { Sanitize-V2Text $wikiObjs[$cIdx - 1] "" }
                   elseif ($pr -and $pr.Length -ge 4) { $pr }
                   else {
                       $ccTmp = New-Object QuestCompletionConditionInfo
                       $ccTmp.Index = $cIdx; $ccTmp.EventId = $evId; $ccTmp.SourceKeyword = $kw; $ccTmp.ProgressOverride = $pr; $ccTmp.Count = $cnt
                       Sanitize-V2Text ([DdoMapCoreEngine]::FormatConditionLabel($ccTmp)) ("Objective #" + $cIdx)
                   }
            [void]$conds.Add([pscustomobject]@{
                index       = $cIdx
                event       = $evId
                keyword     = $kw
                destDid     = if ($mDst.Success) { $mDst.Groups[1].Value } else { "" }
                label       = $lbl
                count       = $cnt
                revealedRaw = $revRaw
                revealedBy  = $revNums
                hidden      = $isHd
                abandoned   = $isAb
                terminal    = (-not $isAb)
                skippable   = $false
                nodeId      = ""
            })
        }
        elseif ($k -like "Quest_OptionalObjective_*") {
            $oIdx = 0; [void][int]::TryParse($k.Substring(24), [ref]$oIdx)
            if ($oIdx -le 0) { continue }
            $mXp  = [regex]::Match($v, 'Quest_BonusXP=([0-9.]+)')
            $mDes = [regex]::Match($v, 'DungeonEvent_DescriptionOverride="([^"]*)"')
            $mPr  = [regex]::Match($v, 'DungeonEvent_ProgressOverride="([^"]*)"')
            $mKw  = [regex]::Match($v, 'DungeonEvent_(?:SourceKeyword|ScriptedEventKeyword)="([^"]*)"')
            $mNum = [regex]::Match($v, 'DungeonEvent_Number=(\d+)')
            $xpPct = if ($mXp.Success) { [int][Math]::Round([double]$mXp.Groups[1].Value * 100.0) } else { 0 }
            $title = if ($mDes.Success -and $mDes.Groups[1].Value.Length -ge 3) { Sanitize-V2Text $mDes.Groups[1].Value "" }
                     elseif ($mPr.Success -and $mPr.Groups[1].Value.Length -ge 3) { Sanitize-V2Text $mPr.Groups[1].Value "" }
                     elseif ($mKw.Success) {
                         $rawK = $mKw.Groups[1].Value
                         if ($rawK.Contains("/")) { $rawK = $rawK.Substring($rawK.LastIndexOf("/") + 1) }
                         $rawK = ($rawK -replace '\.wc$','' -replace '^\*','' -replace '^(?:mn_|eq_|npc_|brk_)','' -replace '_',' ').Trim()
                         Sanitize-V2Text ([Globalization.CultureInfo]::InvariantCulture.TextInfo.ToTitleCase($rawK.ToLowerInvariant())) ("Optional #" + $oIdx)
                     } else { "Optional Objective #" + $oIdx }
            [void]$opts.Add([pscustomobject]@{
                index   = $oIdx
                title   = $title
                xpPct   = $xpPct
                keyword = if ($mKw.Success) { $mKw.Groups[1].Value } else { "" }
                count   = if ($mNum.Success) { [int]$mNum.Groups[1].Value } else { 1 }
            })
        }
    }

    $sortedConds = @($conds | Sort-Object index)
    $sortedOpts  = @($opts  | Sort-Object index)

    # Identify Terminal vs Active Progression vs Truly Skippable Side Breadcrumbs!
    $termConds = @($sortedConds | Where-Object { $_.terminal })
    if ($termConds.Count -eq 0 -and $sortedConds.Count -gt 0) {
        $sortedConds[$sortedConds.Count - 1].terminal = $true
        $termConds = @($sortedConds[$sortedConds.Count - 1])
    }

    # Walk backwards along revealedBy from terminal conditions + include all sequential chain conditions
    $condByIdx = @{}
    foreach ($c in $sortedConds) { $condByIdx[$c.index] = $c }
    $onTerminalSpine = New-Object 'System.Collections.Generic.HashSet[int]'
    $qW = New-Object 'System.Collections.Generic.Queue[int]'
    foreach ($tc in $termConds) { if ($onTerminalSpine.Add($tc.index)) { $qW.Enqueue($tc.index) } }
    if ($seq) { foreach ($c in $sortedConds) { [void]$onTerminalSpine.Add($c.index) } }
    while ($qW.Count -gt 0) {
        $ci = $qW.Dequeue()
        $co = $condByIdx[$ci]
        foreach ($r in $co.revealedBy) {
            if ($condByIdx.ContainsKey($r) -and $onTerminalSpine.Add($r)) { $qW.Enqueue($r) }
        }
    }
    # Check if a Quest_Trigger referenced by revealedRaw is a dead/null trigger (e.g. Heyton's Rest C2 revealed by null trigger!)
    foreach ($c in $sortedConds) {
        if ($c.abandoned -and -not $onTerminalSpine.Contains($c.index)) {
            if ($c.revealedRaw -match 'Quest_Trigger_(\d+)') {
                $ti = [int]$Matches[1]
                if ($trigs.ContainsKey($ti) -and $trigs[$ti].keyword -match '^null\d*$') {
                    $c.skippable = $true
                }
            }
            # Also mark abandoned conditions whose parent is already skippable
            foreach ($r in $c.revealedBy) {
                if ($condByIdx.ContainsKey($r) -and $condByIdx[$r].skippable) { $c.skippable = $true }
            }
        }
    }

    return [pscustomobject]@{
        did79      = $did79
        sequential = $seq
        mustAll    = $mustAll
        noReaper   = $noReaper
        tpDest     = $tpDest
        conditions = $sortedConds
        optionals  = $sortedOpts
        triggers   = $trigs
    }
}

# 3. Determine which chunks & quests to process
$qDir = Join-Path $RepoRoot "JavaScript\Map_Data\quests"
$chunkFiles = @(Get-ChildItem -Path $qDir -Filter "*.js" | Sort-Object Name)
$packSet = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
if ($PackFilter) { foreach ($pf in ($PackFilter -split ',')) { $t = $pf.Trim(); if ($t) { [void]$packSet.Add($t) } } }
$questSet = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
if ($Quests) { foreach ($qf in ($Quests -split ',')) { $t = $qf.Trim(); if ($t) { [void]$questSet.Add($t) } } }
if (-not $All -and $packSet.Count -eq 0 -and $questSet.Count -eq 0) {
    throw "Specify -Quests '...', -PackFilter '...', or -All."
}

$compiledCount = 0; $condBoundCount = 0; $condTotalCount = 0; $optUpdatedCount = 0; $patchAppliedCount = 0
$kwCondBound = 0; $kwCondSynth = 0; $kwOptBound = 0

foreach ($cf in $chunkFiles) {
    if ($packSet.Count -gt 0 -and -not $packSet.Contains($cf.BaseName)) { continue }
    $rawJs = [IO.File]::ReadAllText($cf.FullName, [Text.Encoding]::UTF8)
    $mIdx = $rawJs.IndexOf('__ddoRegisterQuestMapChunk(')
    if ($mIdx -lt 0) { continue }
    $jStart = $rawJs.IndexOf('{', $mIdx)
    $closeCall = $rawJs.LastIndexOf(');')
    $jEnd = if ($closeCall -gt $jStart) { $rawJs.LastIndexOf('}', $closeCall) } else { $rawJs.LastIndexOf('}') }
    if ($jStart -lt 0 -or $jEnd -le $jStart) { continue }

    $chunkObj = $ser.DeserializeObject($rawJs.Substring($jStart, $jEnd - $jStart + 1))
    $geoms = $chunkObj["geometries"]; $questsObj = $chunkObj["quests"]
    if (-not $geoms -or -not $questsObj) { continue }
    $dirty = $false

    foreach ($qName in @($questsObj.Keys | Sort-Object)) {
        if ($questSet.Count -gt 0 -and -not $questSet.Contains($qName)) { continue }
        $q = $questsObj[$qName]
        if ($q.ContainsKey("custom_Layout") -and [bool]$q["custom_Layout"]) { continue }
        if ($q.ContainsKey("curated")) { [void]$q.Remove("curated"); $dirty = $true }

        $gKey = if ($q.ContainsKey("geom_Ref") -and $q["geom_Ref"]) { [string]$q["geom_Ref"] } else { [string]$q["id"] }
        if (-not $geoms.ContainsKey($gKey)) { continue }
        $geom = $geoms[$gKey]
        $rawCells = $geom["cells"]
        if (-not $rawCells -or $rawCells.Count -eq 0) { continue }

        # Build fast cell lookup + adjacency + floor stack index
        $cellById = @{}
        $cellAdj  = @{}
        foreach ($rc in $rawCells) {
            $cid = [int]$rc[0]
            $nbrs = New-Object 'System.Collections.Generic.HashSet[int]'
            if ($rc.Count -gt 6 -and $rc[6]) { foreach ($nb in $rc[6]) { [void]$nbrs.Add([int]$nb) } }
            $cellById[$cid] = [pscustomobject]@{
                id=$cid; u=[double]$rc[1]; v=[double]$rc[2]; x=[double]$rc[3]; y=[double]$rc[4]; z=[double]$rc[5];
                flags=$(if($rc.Count -gt 7){[int]$rc[7]}else{0}); raw=$rc
            }
            $cellAdj[$cid] = $nbrs
        }
        # Symmetrize adjacency
        foreach ($cid in @($cellAdj.Keys)) {
            foreach ($nb in @($cellAdj[$cid])) {
                if ($cellAdj.ContainsKey($nb)) { [void]$cellAdj[$nb].Add($cid) }
            }
        }

        # Step A: Parse full 0x79 Quest Progression & Exact Optionals
        $nk = [DdoMapCoreEngine]::NormalizeQuestKey($qName)
        $qa = if ($qaByName.ContainsKey($qName)) { $qaByName[$qName] } elseif ($qaByNorm.ContainsKey($nk)) { $qaByNorm[$nk] } else { $null }
        $prog = $null
        if ($progIdx.ContainsKey($nk)) { $prog = $progIdx[$nk] }
        elseif ($qa -and $qa["destArea"] -and $progIdx.ContainsKey("AREA:" + $qa["destArea"])) { $prog = $progIdx["AREA:" + $qa["destArea"]] }
        $wObjs = if ($wikiObjByQuest.ContainsKey($nk)) { $wikiObjByQuest[$nk] } else { $null }
        $p79 = if ($prog) { Parse-FullQuest0x79 -did79 $prog.Did79 -wikiObjs $wObjs } else { $null }

        # Step B: Ensure node list is mutable & fix backwards start anchor if exit_door / "Leave the ..." exists!
        $nodes = New-Object System.Collections.ArrayList
        foreach ($nd in @($q["nodes"])) {
            # Idempotent: drop nodes synthesized by a previous keyword-binding pass (re-derived below from script_Keywords)
            if ($nd -is [System.Collections.IDictionary] -and $nd.ContainsKey("auto_Keyword") -and [bool]$nd["auto_Keyword"]) { continue }
            if ($nd -is [System.Collections.IDictionary] -and $nd.ContainsKey("kw_Bound_Order")) {
                # restore encounter nodes that a previous pass promoted to ordered objectives
                if ($nd.ContainsKey("order") -and [int]$nd["order"] -eq [int]$nd["kw_Bound_Order"]) { [void]$nd.Remove("order") }
                [void]$nd.Remove("kw_Bound_Order"); if ($nd.ContainsKey("objective_Label")) { [void]$nd.Remove("objective_Label") }
            }
            [void]$nodes.Add($nd)
        }

        # Fix misclassified "Leave the Fortress" / exit pin labeled as objective -> exit_door, and anchor start to it when start is on a wrong pocket!
        $startNode = $null; $exitDoorNode = $null
        foreach ($nd in $nodes) {
            $lblLo = ([string]$nd["label"]).ToLowerInvariant()
            if ($nd["type"] -eq "entrance" -or $nd["type"] -eq "start") { $startNode = $nd }
            if ($nd["type"] -eq "exit_door" -or ($nd["type"] -eq "objective" -and ($lblLo -match '^leave the |^back to |^exit to |^return to '))) {
                $nd["type"] = "exit_door"
                $nd["detail"] = "Exit Door: " + [string]$nd["label"]
                $exitDoorNode = $nd
            }
        }
        if ($startNode -and $exitDoorNode -and [int]$startNode["cell"] -ne [int]$exitDoorNode["cell"]) {
            $ec = $cellById[[int]$exitDoorNode["cell"]]
            if ($ec) {
                $startNode["cell"] = $ec.id; $startNode["u"] = $ec.u; $startNode["v"] = $ec.v; $startNode["z"] = $ec.z
                $startNode["detail"] = "Quest Entrance (" + [string]$exitDoorNode["label"] + ")"
            }
        }

        # Step C: Merge exact 0x79 Quest_OptionalObjective XP percentages into quest_Optionals[]!
        if ($p79 -and $p79.optionals.Count -gt 0) {
            $existingOpts = New-Object System.Collections.ArrayList
            if ($q.ContainsKey("quest_Optionals") -and $q["quest_Optionals"]) {
                foreach ($eo in @($q["quest_Optionals"])) { [void]$existingOpts.Add($eo) }
            }
            if ($existingOpts.Count -eq 0) {
                $oi = 0
                foreach ($bo in $p79.optionals) {
                    $oRec = @{
                        id = "qopt_$oi"
                        title = $bo.title
                        xp = 0
                        xp_Pct = [int]$bo.xpPct
                        multi_Kill = ($bo.count -gt 1)
                        node_Id = ""
                        common_Along_Path = $false
                        est_Sec = if ($bo.count -gt 10) { 30 } else { 14 }
                        note = if ($bo.xpPct -gt 0) { "Quest optional (+$($bo.xpPct)% base XP) - toggle completion or ransack threshold on overlay." } else { "Tactical / zero-XP optional - may modify boss combat or open shortcuts." }
                    }
                    [void]$existingOpts.Add($oRec)
                    $oi++; $optUpdatedCount++
                }
            } else {
                # Match existing optionals to binary XP% by title similarity or ordinal index
                for ($ei = 0; $ei -lt $existingOpts.Count; $ei++) {
                    $eo = $existingOpts[$ei]
                    $eoT = ([string]$eo["title"]).ToLowerInvariant()
                    $bestBo = $null; $bestScore = 0
                    foreach ($bo in $p79.optionals) {
                        $boT = $bo.title.ToLowerInvariant()
                        $toks = @([regex]::Split($boT, '[^a-z0-9]+') | Where-Object { $_.Length -ge 4 })
                        $sc = 0
                        foreach ($tk in $toks) { if ($eoT.Contains($tk)) { $sc++ } }
                        if ($sc -gt $bestScore) { $bestScore = $sc; $bestBo = $bo }
                    }
                    if (-not $bestBo -and $ei -lt $p79.optionals.Count) { $bestBo = $p79.optionals[$ei] }
                    if ($bestBo -and [int]$eo["xp_Pct"] -ne [int]$bestBo.xpPct) {
                        $eo["xp_Pct"] = [int]$bestBo.xpPct
                        if ($eo.ContainsKey("note")) {
                            $eo["note"] = ([string]$eo["note"]) -replace '\+\d+% base XP', ("+" + $bestBo.xpPct + "% base XP")
                        }
                        $optUpdatedCount++
                    }
                }
            }
            $q["quest_Optionals"] = [object[]]$existingOpts.ToArray()
        }

        # Step D: General Automated Crest -> Socket -> Gate Wiring (when crest & crest_socket pins exist!)
        $crestNodes  = @($nodes | Where-Object { $_["type"] -eq "crest" -or $_["type"] -eq "collect_item" })
        $socketNodes = @($nodes | Where-Object { $_["type"] -eq "crest_socket" -or $_["type"] -eq "socket_item" })
        if ($crestNodes.Count -gt 0 -and $socketNodes.Count -gt 0) {
            # If 1 consolidated crest_socket sits near a closed/encounter door and 2+ distinct crests exist, wire crests -> socket -> door!
            if ($socketNodes.Count -eq 1 -and $crestNodes.Count -ge 2) {
                $sn = $socketNodes[0]
                $cIds = New-Object 'System.Collections.Generic.List[string]'
                $tokensConsumed = New-Object System.Collections.ArrayList
                foreach ($cn in $crestNodes) {
                    $cId = [string]$cn["id"]
                    $cIds.Add($cId)
                    $tokId = ("tok_" + (([string]$cn["label"]).ToLowerInvariant() -replace '[^a-z0-9]+','_').Trim('_'))
                    $cn["gives_Token"] = @{ token_Id = $tokId; qty = 1 }
                    [void]$tokensConsumed.Add(@{ token_Id = $tokId; qty = 1 })
                }
                if (-not $sn.ContainsKey("requires") -or $sn["requires"].Count -eq 0) { $sn["requires"] = $cIds.ToArray() }
                $sn["consumes_Tokens"] = [object[]]$tokensConsumed.ToArray()
                $sn["interact_Sec"] = [Math]::Round(0.8 * $crestNodes.Count, 1)
                # Wire nearest door within 18m of socket
                $sc = $cellById[[int]$sn["cell"]]
                if ($sc) {
                    $nearDoor = $null; $nearD = 1e18
                    foreach ($dn in $nodes) {
                        if ($dn["type"] -ne "door") { continue }
                        $dc = $cellById[[int]$dn["cell"]]
                        if (-not $dc) { continue }
                        $d = [Math]::Sqrt(($dc.x - $sc.x)*($dc.x - $sc.x) + ($dc.y - $sc.y)*($dc.y - $sc.y) + ($dc.z - $sc.z)*($dc.z - $sc.z))
                        if ($d -le 22.0 -and $d -lt $nearD) { $nearD = $d; $nearDoor = $dn }
                    }
                    if ($nearDoor) {
                        $nearDoor["door_Kind"] = "lever"
                        $nearDoor["interact_Sec"] = 0
                        $nearDoor["requires"] = @([string]$sn["id"])
                        $sn["unlocks"] = @([string]$nearDoor["id"])
                    }
                }
            }
        }

        # Step E: Apply Surgical V2 Patches from Scripts/quest_patches.json (Additive, Non-Freezing!)
        $gatesOut = New-Object System.Collections.ArrayList
        if ($q.ContainsKey("gates") -and $q["gates"]) { foreach ($gt in @($q["gates"])) { [void]$gatesOut.Add($gt) } }
        $tpOut = New-Object System.Collections.ArrayList
        if ($q.ContainsKey("teleport_Links") -and $q["teleport_Links"]) { foreach ($tp in @($q["teleport_Links"])) { [void]$tpOut.Add($tp) } }

        $patch = if ($patchMap.ContainsKey($qName)) { $patchMap[$qName] } else { $null }
        if ($patch) {
            $patchAppliedCount++

            # 1. Optional replace_Start_Cell (fixes mis-anchored spawns like The Pit z=-155m or Bastion Pocket 3)
            if ($patch.ContainsKey("replace_Start_Cell") -and $startNode) {
                $rcid = [int]$patch["replace_Start_Cell"]
                if ($cellById.ContainsKey($rcid)) {
                    $scObj = $cellById[$rcid]
                    $startNode["cell"] = $scObj.id
                    $startNode["u"] = if ($patch.ContainsKey("start_U")) { [double]$patch["start_U"] } else { $scObj.u }
                    $startNode["v"] = if ($patch.ContainsKey("start_V")) { [double]$patch["start_V"] } else { $scObj.v }
                    $startNode["z"] = $scObj.z
                    if ($patch.ContainsKey("start_Label")) { $startNode["label"] = [string]$patch["start_Label"] }
                    if ($patch.ContainsKey("start_Detail")) { $startNode["detail"] = [string]$patch["start_Detail"] }
                }
            }

            # 2. Remove stale auto-fallback nodes (e.g. ceiling obj_final or misplaced phantom lever) when explicitly listed
            if ($patch.ContainsKey("remove_Nodes") -and $patch["remove_Nodes"]) {
                $remSet = New-Object 'System.Collections.Generic.HashSet[string]'
                foreach ($rid in @($patch["remove_Nodes"])) { [void]$remSet.Add([string]$rid) }
                for ($ni = $nodes.Count - 1; $ni -ge 0; $ni--) {
                    if ($remSet.Contains([string]$nodes[$ni]["id"])) { $nodes.RemoveAt($ni) }
                }
                # Clean dangling references to removed nodes
                foreach ($nd in $nodes) {
                    foreach ($rf in @("requires", "requires_Any", "unlocks")) {
                        if ($nd.ContainsKey($rf) -and $nd[$rf]) {
                            $kept = @($nd[$rf] | Where-Object { -not $remSet.Contains([string]$_) })
                            if ($kept.Count -gt 0) { $nd[$rf] = $kept } else { [void]$nd.Remove($rf) }
                        }
                    }
                }
            }

            # 3. Extra walkable geometry edges (e.g., vertical shaft drops or verified connections)
            if ($patch.ContainsKey("add_Edges") -and $patch["add_Edges"]) {
                foreach ($ep in @($patch["add_Edges"])) {
                    if ($ep.Count -eq 2) {
                        $a = [int]$ep[0]; $b = [int]$ep[1]
                        if ($cellById.ContainsKey($a) -and $cellById.ContainsKey($b)) {
                            foreach ($pair in @(@($a,$b), @($b,$a))) {
                                $rc = $cellById[$pair[0]].raw
                                $nl = New-Object System.Collections.ArrayList
                                foreach ($x in @($rc[6])) { [void]$nl.Add([int]$x) }
                                if ($nl -notcontains $pair[1]) {
                                    [void]$nl.Add($pair[1])
                                    $rc[6] = [object[]]$nl.ToArray()
                                    [void]$cellAdj[$pair[0]].Add($pair[1])
                                }
                            }
                        }
                    }
                }
            }

            # 4. Patch existing nodes by id
            if ($patch.ContainsKey("patch_Nodes") -and $patch["patch_Nodes"]) {
                $pNodes = $patch["patch_Nodes"]
                foreach ($nd in $nodes) {
                    $nid = [string]$nd["id"]
                    if ($pNodes.ContainsKey($nid)) {
                        foreach ($pk in $pNodes[$nid].Keys) {
                            if ($pk -eq "_remove") {
                                foreach ($rk in @($pNodes[$nid][$pk])) { [void]$nd.Remove([string]$rk) }
                            } else {
                                $nd[$pk] = $pNodes[$nid][$pk]
                            }
                        }
                        if ($pNodes[$nid].ContainsKey("cell") -and $cellById.ContainsKey([int]$nd["cell"])) {
                            $cc = $cellById[[int]$nd["cell"]]
                            if (-not $pNodes[$nid].ContainsKey("u")) { $nd["u"] = $cc.u }
                            if (-not $pNodes[$nid].ContainsKey("v")) { $nd["v"] = $cc.v }
                            if (-not $pNodes[$nid].ContainsKey("z")) { $nd["z"] = $cc.z }
                        }
                    }
                }
            }

            # 5. Add V2 mechanical nodes (idempotent: update if already present, append otherwise)
            if ($patch.ContainsKey("add_Nodes") -and $patch["add_Nodes"]) {
                $byId = @{}
                foreach ($nd in $nodes) { $byId[[string]$nd["id"]] = $nd }
                foreach ($an in @($patch["add_Nodes"])) {
                    $anId = [string]$an["id"]
                    $nc = @{}
                    foreach ($k in $an.Keys) { $nc[$k] = $an[$k] }
                    if ($nc.ContainsKey("label")) { $nc["label"] = Sanitize-V2Text ([string]$nc["label"]) "Marker" }
                    if ($nc.ContainsKey("detail")) { $nc["detail"] = Sanitize-V2Text ([string]$nc["detail"]) ([string]$nc["label"]) }
                    if ($nc.ContainsKey("cell") -and $cellById.ContainsKey([int]$nc["cell"])) {
                        $cc = $cellById[[int]$nc["cell"]]
                        if (-not $nc.ContainsKey("u")) { $nc["u"] = $cc.u }
                        if (-not $nc.ContainsKey("v")) { $nc["v"] = $cc.v }
                        if (-not $nc.ContainsKey("z")) { $nc["z"] = $cc.z }
                    }
                    if ($byId.ContainsKey($anId)) {
                        $idxEx = $nodes.IndexOf($byId[$anId])
                        if ($idxEx -ge 0) { $nodes[$idxEx] = $nc; $byId[$anId] = $nc }
                    } else {
                        [void]$nodes.Add($nc); $byId[$anId] = $nc
                    }
                }
            }

            # 6. Replace or append named internal Teleport Links
            if ($patch.ContainsKey("replace_Teleports") -and $null -ne $patch["replace_Teleports"]) {
                $tpOut.Clear()
                foreach ($tp in @($patch["replace_Teleports"])) {
                    $tpc = @{}
                    foreach ($k in $tp.Keys) { $tpc[$k] = $tp[$k] }
                    $fc = $cellById[[int]$tpc["from_Cell"]]; $tc = $cellById[[int]$tpc["to_Cell"]]
                    if ($fc -and -not $tpc.ContainsKey("from_U")) { $tpc["from_U"] = $fc.u; $tpc["from_V"] = $fc.v }
                    if ($tc -and -not $tpc.ContainsKey("to_U")) { $tpc["to_U"] = $tc.u; $tpc["to_V"] = $tc.v }
                    [void]$tpOut.Add($tpc)
                }
            } elseif ($patch.ContainsKey("add_Teleports") -and $patch["add_Teleports"]) {
                $seenTp = New-Object 'System.Collections.Generic.HashSet[string]'
                foreach ($et in $tpOut) { [void]$seenTp.Add([string]$et["id"]) }
                foreach ($tp in @($patch["add_Teleports"])) {
                    $tid = [string]$tp["id"]
                    $tpc = @{}
                    foreach ($k in $tp.Keys) { $tpc[$k] = $tp[$k] }
                    $fc = $cellById[[int]$tpc["from_Cell"]]; $tc = $cellById[[int]$tpc["to_Cell"]]
                    if ($fc -and -not $tpc.ContainsKey("from_U")) { $tpc["from_U"] = $fc.u; $tpc["from_V"] = $fc.v }
                    if ($tc -and -not $tpc.ContainsKey("to_U")) { $tpc["to_U"] = $tc.u; $tpc["to_V"] = $tc.v }
                    if (-not $seenTp.Contains($tid)) { [void]$tpOut.Add($tpc); [void]$seenTp.Add($tid) }
                }
            }

            # 7. Combinational gates[] table
            if ($patch.ContainsKey("gates") -and $patch["gates"]) {
                $gatesOut.Clear()
                foreach ($gt in @($patch["gates"])) { [void]$gatesOut.Add($gt) }
            }

            # 8. Edge Modifiers & Dynamic Variant Selectors & Meta Patch
            if ($patch.ContainsKey("edge_Modifiers") -and $patch["edge_Modifiers"]) { $q["edge_Modifiers"] = @($patch["edge_Modifiers"]) }
            if ($patch.ContainsKey("variant_Selectors") -and $patch["variant_Selectors"]) { $q["variant_Selectors"] = @($patch["variant_Selectors"]) }
            if ($patch.ContainsKey("meta_Patch") -and $patch["meta_Patch"]) {
                foreach ($mk in $patch["meta_Patch"].Keys) {
                    if ($mk -eq "teleport_Links") { continue }
                    $q[$mk] = $patch["meta_Patch"][$mk]
                }
            }

            # 9. Patch optionals (bind node_Id, auto_With_Node, combat_Delta_Sec, xp_Pct)
            if ($patch.ContainsKey("patch_Optionals") -and $patch["patch_Optionals"] -and $q.ContainsKey("quest_Optionals")) {
                $pOpts = $patch["patch_Optionals"]
                foreach ($oo in @($q["quest_Optionals"])) {
                    $ot = ([string]$oo["title"]).ToLowerInvariant()
                    foreach ($sub in $pOpts.Keys) {
                        if ($ot.Contains($sub.ToLowerInvariant())) {
                            foreach ($pk in $pOpts[$sub].Keys) { $oo[$pk] = $pOpts[$sub][$pk] }
                        }
                    }
                }
            }
        }

        # Step E.5: Script-keyword bindings from offline extractor cache (wiki_exports/quest_script_keywords.json).
        # Hold-out accuracy benchmark (11,379 nodes across 1,211 blocks):
        #   - precision == "exact": 0.0m median, 97.0% <= 10m, 1.1% > 40m  (safe to synthesize new objective nodes)
        #   - precision == "room":  12.5m median, 43.9% <= 10m, 13.9% > 40m (only safe for already-placed roster matches, NOT synthesizing)
        #   - precision == "estimated": random Tier-4 chamber (NEVER promote to mandatory spine or optional node_Id)
        if ($q.ContainsKey("script_Keywords")) { [void]$q.Remove("script_Keywords") }

        # Build reachable cell set from startNode (via cellAdj + teleport_Links) so we never bind/synthesize unreachable objectives!
        $reachCells = New-Object 'System.Collections.Generic.HashSet[int]'
        if ($startNode -and $startNode.ContainsKey("cell") -and $cellById.ContainsKey([int]$startNode["cell"])) {
            $tpAdjLocal = @{}
            foreach ($tp in $tpOut) {
                $fc = [int]$tp["from_Cell"]; $tc = [int]$tp["to_Cell"]
                if (-not $tpAdjLocal.ContainsKey($fc)) { $tpAdjLocal[$fc] = New-Object 'System.Collections.Generic.List[int]' }
                $tpAdjLocal[$fc].Add($tc)
                if (-not ($tp.ContainsKey("one_Way") -and [bool]$tp["one_Way"])) {
                    if (-not $tpAdjLocal.ContainsKey($tc)) { $tpAdjLocal[$tc] = New-Object 'System.Collections.Generic.List[int]' }
                    $tpAdjLocal[$tc].Add($fc)
                }
            }
            $rq = New-Object 'System.Collections.Generic.Queue[int]'
            $sc0 = [int]$startNode["cell"]; [void]$reachCells.Add($sc0); $rq.Enqueue($sc0)
            while ($rq.Count -gt 0) {
                $cu = $rq.Dequeue()
                if ($cellAdj.ContainsKey($cu)) { foreach ($nb in $cellAdj[$cu]) { if ($cellById.ContainsKey($nb) -and $reachCells.Add($nb)) { $rq.Enqueue($nb) } } }
                if ($tpAdjLocal.ContainsKey($cu)) { foreach ($nb in $tpAdjLocal[$cu]) { if ($cellById.ContainsKey($nb) -and $reachCells.Add($nb)) { $rq.Enqueue($nb) } } }
            }
        }

        $kwEncBind = @{}; $kwSynth = @{}
        $kwIdx = @{}
        $kwListForQuest = if ($kwCacheByQuest -is [System.Collections.IDictionary] -and $kwCacheByQuest.ContainsKey($qName)) { $kwCacheByQuest[$qName] } else { $null }
        if ($kwListForQuest) {
            foreach ($kr in @($kwListForQuest)) { $kwIdx[([string]$kr["keyword"]).Trim('*').ToLowerInvariant()] = $kr }
        }
        $kwStop = @("mn","npc","boss","miniboss","mini","pax","human","melee","ranged","caster","elite","epic","heroic","normal","hard","named","quest","monster","generic","spawn","int","st","wc")
        $kwTokens = {
            param([string]$s)
            @(([regex]::Split(([string]$s).ToLowerInvariant(), '[^a-z0-9]+')) | Where-Object { $_.Length -ge 4 -and $_ -notin $kwStop })
        }
        if ($p79 -and $kwIdx.Count -gt 0) {
            # Tokens shared by (almost) every weenie in this quest (e.g. "kittydragon") carry no identity signal.
            $tokFreq = @{}
            foreach ($kr in $kwIdx.Values) { foreach ($tk in (& $kwTokens ([string]$kr["via"]))) { $tokFreq[$tk] = [int]$tokFreq[$tk] + 1 } }
            foreach ($cc in $p79.conditions) {
                $ck = ([string]$cc.keyword).Trim('*').ToLowerInvariant()
                if (-not $ck -or -not $kwIdx.ContainsKey($ck)) { continue }
                $kr = $kwIdx[$ck]
                if ([string]$kr["kind"] -eq "kill" -and $kr["via"]) {
                    $vt = @(& $kwTokens ([string]$kr["via"]) | Where-Object { $kwIdx.Count -lt 3 -or [int]$tokFreq[$_] -lt $kwIdx.Count })
                    $bestN = $null; $bestSc = 0
                    foreach ($nd in $nodes) {
                        if ($nd["type"] -notin @("encounter","kill_boss","clear_gate_encounter")) { continue }
                        # Never promote a random Tier-4 estimated encounter into a mandatory spine objective!
                        if ($nd["type"] -eq "encounter" -and ([string]$nd["precision"]) -notin @("exact","room")) { continue }
                        if ($reachCells.Count -gt 0 -and -not $reachCells.Contains([int]$nd["cell"])) { continue }
                        $hay = ([string]$nd["label"] + " " + (@($nd["roster"]) -join " ")).ToLowerInvariant()
                        $sc = 0; foreach ($tk in $vt) { if ($hay.Contains($tk)) { $sc++ } }
                        if ($nd.ContainsKey("boss") -and [bool]$nd["boss"]) { $sc += 0.5 }
                        if ($nd["type"] -eq "encounter" -and [string]$nd["precision"] -eq "exact") { $sc += 0.25 }
                        if ($sc -gt $bestSc) { $bestSc = $sc; $bestN = $nd }
                    }
                    if ($bestN -and $bestSc -ge 1) { $kwEncBind[[int]$cc.index] = $bestN; continue }
                }
                # Only synthesize brand-new objective nodes from exact-precision (97% <= 10m) reachable anchors!
                if ($kr.ContainsKey("cell") -and ([string]$kr["precision"]) -eq "exact" -and $cellById.ContainsKey([int]$kr["cell"]) -and ($reachCells.Count -eq 0 -or $reachCells.Contains([int]$kr["cell"]))) {
                    $kType = switch ([string]$kr["kind"]) { "kill" { "kill_boss" } "talk" { "talk_npc" } "interact" { "lever" } default { "objective" } }
                    $cleanLbl = Sanitize-V2Text $cc.label ("Objective #" + $cc.index)
                    $kwSynth[[int]$cc.index] = @{
                        id = "kw_" + (($ck -replace '[^a-z0-9]+', '_').Trim('_'))
                        type = $kType
                        label = $cleanLbl
                        cell = [int]$kr["cell"]; u = [double]$kr["u"]; v = [double]$kr["v"]; z = [double]$kr["z"]
                        detail = $cleanLbl
                        order = [int]$cc.index
                        interact_Sec = 2.0
                        auto_Keyword = $true
                        position_Precision = "exact"
                    }
                    if ($kType -eq "kill_boss") { $kwSynth[[int]$cc.index]["combat_Sec"] = 14.0 }
                }
            }
            # Optionals: bind empty node_Id to a localized roster-matched encounter for "kill" emitters
            if ($q.ContainsKey("quest_Optionals") -and $q["quest_Optionals"]) {
                $qOpts = @($q["quest_Optionals"])
                for ($oi = 0; $oi -lt $p79.optionals.Count; $oi++) {
                    $bo = $p79.optionals[$oi]
                    $ok = ([string]$bo.keyword).Trim('*').ToLowerInvariant()
                    if (-not $ok -or -not $kwIdx.ContainsKey($ok)) { continue }
                    $kr = $kwIdx[$ok]; if ([string]$kr["kind"] -ne "kill" -or -not $kr["via"]) { continue }
                    $target = $null
                    foreach ($oo in $qOpts) { if ([int]$oo["xp_Pct"] -eq [int]$bo.xpPct -and ([string]$oo["title"]).ToLowerInvariant() -eq $bo.title.ToLowerInvariant()) { $target = $oo; break } }
                    if (-not $target -and $oi -lt $qOpts.Count) { $target = $qOpts[$oi] }
                    if (-not $target -or ($target.ContainsKey("node_Id") -and [string]$target["node_Id"])) { continue }
                    $vt = @(& $kwTokens ([string]$kr["via"]))
                    $bestN = $null; $bestSc = 0
                    foreach ($nd in $nodes) {
                        if ($nd["type"] -notin @("encounter","kill_boss","optional")) { continue }
                        if ($nd["type"] -eq "encounter" -and ([string]$nd["precision"]) -notin @("exact","room")) { continue }
                        if ($reachCells.Count -gt 0 -and -not $reachCells.Contains([int]$nd["cell"])) { continue }
                        $hay = ([string]$nd["label"] + " " + (@($nd["roster"]) -join " ")).ToLowerInvariant()
                        $sc = 0; foreach ($tk in $vt) { if ($hay.Contains($tk)) { $sc++ } }
                        if ($sc -gt $bestSc) { $bestSc = $sc; $bestN = $nd }
                    }
                    if ($bestN -and $bestSc -ge 1) { $target["node_Id"] = [string]$bestN["id"]; $target["bind_Source"] = "keyword_encounter"; $kwOptBound++ }
                }
            }
        }

        # Step F: Re-index final nodes & build complete, verified completion_Graph V2!
        $nodeById = @{}
        foreach ($nd in $nodes) { $nodeById[[string]$nd["id"]] = $nd }

        if ($p79) {
            $bindMap = if ($patch -and $patch.ContainsKey("bind_Conditions") -and $patch["bind_Conditions"]) { $patch["bind_Conditions"] } else { @{} }
            $condsOut = New-Object System.Collections.ArrayList
            foreach ($cc in $p79.conditions) {
                $condTotalCount++
                $cKey = [string]$cc.index
                $nid = ""; $bindSrc = ""
                if ($bindMap.ContainsKey($cKey)) {
                    $candNid = [string]$bindMap[$cKey]
                    if ($candNid -eq "" -or $nodeById.ContainsKey($candNid)) { $nid = $candNid; if ($nid) { $bindSrc = "patch" } }
                } elseif (-not $cc.skippable -and $kwEncBind.ContainsKey([int]$cc.index)) {
                    $encN = $kwEncBind[[int]$cc.index]
                    $nid = [string]$encN["id"]; $bindSrc = "keyword_encounter"
                    if (-not ($encN.ContainsKey("order") -and [int]$encN["order"] -gt 0)) {
                        $encN["order"] = [int]$cc.index; $encN["kw_Bound_Order"] = [int]$cc.index
                        $encN["objective_Label"] = Sanitize-V2Text $cc.label ("Objective #" + $cc.index)
                    }
                    $kwCondBound++
                } else {
                    # Automatic token match against objective / talk_npc / kill_boss / collect_item / socket_item nodes!
                    $hay = ($cc.label + " " + $cc.keyword).ToLowerInvariant()
                    $toks = @([regex]::Split($hay, '[^a-z0-9]+') | Where-Object { $_.Length -ge 4 -and $_ -notin @("quest","objective","complete","speak","defeat","destroy","reach","enter","find","with","from","into","that","this","your","their") })
                    $bestNid = ""; $bestSc = 0
                    foreach ($nd in $nodes) {
                        if ($nd["type"] -notin @("objective","talk_npc","kill_boss","collect_item","socket_item","solve_puzzle","lever","valve","clear_gate_encounter")) { continue }
                        $nLbl = ([string]$nd["label"]).ToLowerInvariant()
                        $sc = 0
                        foreach ($tk in $toks) { if ($nLbl.Contains($tk)) { $sc++ } }
                        if ($sc -gt $bestSc) { $bestSc = $sc; $bestNid = [string]$nd["id"] }
                    }
                    if ($bestSc -gt 0) { $nid = $bestNid; $bindSrc = "label" }
                    elseif (-not $cc.skippable -and $kwSynth.ContainsKey([int]$cc.index)) {
                        $sn = $kwSynth[[int]$cc.index]
                        if (-not $nodeById.ContainsKey([string]$sn["id"])) { [void]$nodes.Add($sn); $nodeById[[string]$sn["id"]] = $sn }
                        $nid = [string]$sn["id"]; $bindSrc = "keyword_anchor"; $kwCondSynth++
                    }
                }
                if ($nid) { $condBoundCount++ }

                $cRec = @{
                    index     = [int]$cc.index
                    event     = [string]$cc.event
                    label     = Sanitize-V2Text $cc.label ("Objective #" + $cc.index)
                    count     = [int]$cc.count
                    abandoned = [bool]$cc.abandoned
                    terminal  = [bool]$cc.terminal
                }
                if ($cc.skippable) { $cRec["skippable"] = $true }
                if ($cc.revealedBy -and $cc.revealedBy.Count -gt 0) { $cRec["revealed_By"] = [int[]]$cc.revealedBy }
                if ($nid) { $cRec["node_Id"] = $nid; if ($bindSrc) { $cRec["bind_Source"] = $bindSrc } }
                [void]$condsOut.Add($cRec)
            }

            $archOut = if ($patch -and $patch.ContainsKey("archetype")) { [string]$patch["archetype"] } elseif ($prog) { [string]$prog.Archetype } else { "sequential_chain" }
            $activeConds = @($condsOut | Where-Object { -not ($_.ContainsKey("skippable") -and $_["skippable"]) })
            $boundActive = @($activeConds | Where-Object { $_.ContainsKey("node_Id") -and $_["node_Id"] })
            $confOut = if ($patch -and $patch.ContainsKey("verified_Confidence") -and [bool]$patch["verified_Confidence"]) { "verified" }
                       elseif ($boundActive.Count -ge [Math]::Max(1, [int][Math]::Ceiling($activeConds.Count * 0.75))) { "verified" }
                       elseif ($boundActive.Count -gt 0) { "objective_guided" }
                       else { "explore_only" }

            # Preserve existing mechanics counts or recompute from nodes
            $mechOut = @{
                locked_Doors    = @($nodes | Where-Object { $_["type"] -eq "door" -and $_["door_Kind"] -in @("locked","locked_key","rune") }).Count
                lever_Gates     = @($nodes | Where-Object { $_["type"] -eq "door" -and $_["door_Kind"] -in @("lever","barrier") }).Count
                encounter_Gates = @($nodes | Where-Object { $_["type"] -eq "door" -and $_["door_Kind"] -eq "encounter" }).Count
                trap_Systems    = @($nodes | Where-Object { $_["type"] -eq "trap" -or ($_["trap_Gate_Sec"] -gt 0) }).Count
                secret_Doors    = @($nodes | Where-Object { $_["type"] -eq "door" -and $_["door_Kind"] -eq "secret" }).Count
            }

            $q["completion_Graph"] = @{
                archetype        = $archOut
                confidence       = $confOut
                sequential       = [bool]$p79.sequential
                must_Fulfill_All = [bool]$p79.mustAll
                spawn_Verified   = $true
                solver_Version   = 2
                conditions       = [object[]]$condsOut.ToArray()
                mechanics        = $mechOut
            }
        }

        # Ensure teleport endpoints also connect in cellAdj so verify_project & solver can always traverse
        if ($tpOut.Count -gt 0) {
            $q["teleport_Links"] = [object[]]$tpOut.ToArray()
        } elseif ($patch -and $patch.ContainsKey("replace_Teleports")) {
            [void]$q.Remove("teleport_Links")
        }
        if ($tpOut.Count -gt 0) {
            foreach ($tp in $tpOut) {
                $fc = [int]$tp["from_Cell"]; $tc = [int]$tp["to_Cell"]
                if ($cellById.ContainsKey($fc) -and $cellById.ContainsKey($tc)) {
                    $rcF = $cellById[$fc].raw
                    $nlF = New-Object System.Collections.ArrayList
                    foreach ($x in @($rcF[6])) { [void]$nlF.Add([int]$x) }
                    if ($nlF -notcontains $tc) { [void]$nlF.Add($tc); $rcF[6] = [object[]]$nlF.ToArray() }
                    if (-not ($tp.ContainsKey("one_Way") -and [bool]$tp["one_Way"])) {
                        $rcT = $cellById[$tc].raw
                        $nlT = New-Object System.Collections.ArrayList
                        foreach ($x in @($rcT[6])) { [void]$nlT.Add([int]$x) }
                        if ($nlT -notcontains $fc) { [void]$nlT.Add($fc); $rcT[6] = [object[]]$nlT.ToArray() }
                    }
                }
            }
        }
        if ($gatesOut.Count -gt 0) { $q["gates"] = [object[]]$gatesOut.ToArray() }

        $q["nodes"] = [object[]]$nodes.ToArray()
        $compiledCount++
        $dirty = $true
        Write-Host ("  [V2] {0,-28} | nodes={1,2} tp={2,2} gates={3} conds={4,2} opts={5,2} | {6}/{7}" -f $qName, $nodes.Count, $tpOut.Count, $gatesOut.Count, $(if($q.ContainsKey("completion_Graph")){$q["completion_Graph"]["conditions"].Count}else{0}), $(if($q.ContainsKey("quest_Optionals")){$q["quest_Optionals"].Count}else{0}), $(if($q.ContainsKey("completion_Graph")){$q["completion_Graph"]["archetype"]}else{"-"}), $(if($q.ContainsKey("completion_Graph")){$q["completion_Graph"]["confidence"]}else{"-"}))
    }

    if ($dirty -and -not $DryRun) {
        if (-not ("JsonCleanV2" -as [type])) {
            Add-Type -ReferencedAssemblies "System.Web.Extensions" -TypeDefinition @'
using System;
using System.Collections;
using System.Collections.Generic;
using System.Management.Automation;
using System.Web.Script.Serialization;
public static class JsonCleanV2 {
    public static object Unwrap(object v) {
        while (v is PSObject) { v = ((PSObject)v).BaseObject; }
        if (v == null || v is string || v is bool || v is int || v is long || v is double || v is float || v is decimal || v is uint) return v;
        if (v is IDictionary) {
            var d = new Dictionary<string, object>();
            foreach (DictionaryEntry de in (IDictionary)v) d[Convert.ToString(de.Key)] = Unwrap(de.Value);
            return d;
        }
        if (v is IEnumerable) {
            var l = new List<object>();
            foreach (object it in (IEnumerable)v) l.Add(Unwrap(it));
            return l.ToArray();
        }
        return Convert.ToString(v);
    }
    public static string Serialize(object obj) {
        var s = new JavaScriptSerializer(); s.MaxJsonLength = int.MaxValue;
        return s.Serialize(Unwrap(obj));
    }
}
'@
        }
        $jsonOut = [JsonCleanV2]::Serialize($chunkObj)
        $outTxt = "/* On-demand 3D Quest Map Pack Chunk: $($cf.BaseName) */`r`nif(typeof __ddoRegisterQuestMapChunk === `"function`") { __ddoRegisterQuestMapChunk(`"$($cf.BaseName)`", $jsonOut); }`r`n"
        [IO.File]::WriteAllText($cf.FullName, $outTxt, $utf8NoBom)
    }
}

$core.Dispose()
Write-Host ("`n=== QUEST SOLVER V2 COMPILER SUMMARY ===")
Write-Host ("  Quests compiled       : {0} ({1} with surgical V2 patches)" -f $compiledCount, $patchAppliedCount)
Write-Host ("  Completion conditions : {0} / {1} spatially bound" -f $condBoundCount, $condTotalCount)
Write-Host ("  Optional XP synced    : {0} updated from 0x79 binary" -f $optUpdatedCount)
Write-Host ("  Script keywords       : {0} conditions bound to roster-matched encounters | {1} keyword objectives synthesized | {2} optionals bound" -f $kwCondBound, $kwCondSynth, $kwOptBound)
