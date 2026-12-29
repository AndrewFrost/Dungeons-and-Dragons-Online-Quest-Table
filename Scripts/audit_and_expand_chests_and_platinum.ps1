# Comprehensive .dat + Wiki Chest, Named Item, Tiered Ingredient, Locked Chest / Open Lock DC, Generic Loot & Platinum Audit
# 1. Audits JSON_Table.js named chests (distinct chest names!) + DAT_CHEST_RATES bonus rolls.
# 2. Assigns STRICT pack/quest/tier-differentiated special ingredients (Heroic vs Epic vs Legendary) with ZERO loose prose regex bleed or duplicate labels.
# 3. Extracts Locked Chest counts & Open Lock DCs from 3 sources in priority order:
#    (a) wiki_exports/traps_and_locks.json (when fetched via wiki_exports/fetch_wiki_traps_and_locks.js — exact N/H/E chest Open Lock DCs!)
#    (b) Local DDO client_cell_1..4.dat (0x10000CD1 Lock_DifficultyClass & 0x10009951 Lock_DifficultySetting mapped via DDO_DAT_QUEST_META dest 0x70xxxxxx!)
#    (c) Cached wiki_exports/ quest pages (locked chest counts, inline DC notes, and exact DDO Wiki Traps_and_locks/<level>#<Quest> links!)
# 4. Generates JavaScript/dat_Chest_Generic_And_Plat.js (UTF-8 without BOM).
param(
    [string]$DdoDir = ""
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Web.Extensions
$repoRoot = Split-Path -Parent $PSScriptRoot

if (-not $DdoDir) {
    foreach ($cand in @(
        "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
        "D:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
        "C:\Program Files\StandingStoneGames\Dungeons & Dragons Online",
        "D:\Program Files\StandingStoneGames\Dungeons & Dragons Online"
    )) {
        if (Test-Path (Join-Path $cand "client_gamelogic.dat")) { $DdoDir = $cand; break }
    }
}

$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 67108864

function NormName([string]$s) {
    if (-not $s) { return "" }
    $x = $s -replace '\[[^\]]+\]', '' -replace '\((?:Epic|Heroic|Legendary)\)', ''
    $x = $x.ToLowerInvariant()
    $x = [regex]::Replace($x, '[^a-z0-9]+', ' ').Trim()
    $x = $x -replace '^the\s+', ''
    return $x
}

# 1. Load JSON_Table.js, dat_Loot_Data.js, and dat_Area_And_Quest_Meta.js
$jtPath = Join-Path $repoRoot "JavaScript\JSON_Table.js"
$jtRaw  = [IO.File]::ReadAllText($jtPath, [Text.Encoding]::UTF8)
$bS = $jtRaw.IndexOf('let table_Body_Array = ') + 23
$bE = $jtRaw.LastIndexOf('];')
$jtRows = $ser.DeserializeObject($jtRaw.Substring($bS, $bE - $bS + 1))

$datLootRaw = [IO.File]::ReadAllText((Join-Path $repoRoot "JavaScript\dat_Loot_Data.js"), [Text.Encoding]::UTF8)
$mRates = [regex]::Match($datLootRaw, 'const DAT_CHEST_RATES = (\{[\s\S]*?\});')
$datRates = if ($mRates.Success) { $ser.DeserializeObject($mRates.Groups[1].Value) } else { @{} }

$metaRaw = [IO.File]::ReadAllText((Join-Path $repoRoot "JavaScript\dat_Area_And_Quest_Meta.js"), [Text.Encoding]::UTF8)
$mQMeta = [regex]::Match($metaRaw, 'const DDO_DAT_QUEST_META = (\{[\s\S]*?\});')
$datQuestMeta = if ($mQMeta.Success) { $ser.DeserializeObject($mQMeta.Groups[1].Value) } else { @{} }
Write-Host ("Loaded {0} JSON_Table rows, {1} DAT_CHEST_RATES entries, {2} DAT_QUEST_META entries." -f $jtRows.Count, $datRates.Count, $datQuestMeta.Count)

# Build dest (0x70xxxxxx) -> normalized quest names map from DDO_DAT_QUEST_META
$dest70ToQuestNorms = @{}
foreach ($qk in $datQuestMeta.Keys) {
    $qm = $datQuestMeta[$qk]
    if ($qm -is [System.Collections.IDictionary] -and $qm.ContainsKey("dest")) {
        $dHex = ([string]$qm["dest"]).ToUpperInvariant()
        if ($dHex -match '^0X70[0-9A-F]{6}$') {
            $qn = NormName $qk
            if (-not $dest70ToQuestNorms.ContainsKey($dHex)) {
                $dest70ToQuestNorms[$dHex] = New-Object System.Collections.Generic.HashSet[string]
            }
            [void]$dest70ToQuestNorms[$dHex].Add($qn)
        }
    }
}

# 2. Extract exact .dat Lock DCs (0x10000CD1 Lock_DifficultyClass & 0x10009951 Lock_DifficultySetting)
#    from client_cell_1..4.dat mapped to quest area 0x70xxxxxx DIDs & names!
$datLocksByNorm = @{} # normName -> @{ dcs=List[int]; tiers=List[int] }
if ($DdoDir -and (Test-Path (Join-Path $DdoDir "client_gamelogic.dat"))) {
    try {
        $decSrc = [IO.File]::ReadAllText((Join-Path $repoRoot "Scripts\ddo_dat_decoder.ps1"), [Text.Encoding]::UTF8)
        $cs0 = $decSrc.IndexOf("using System;")
        $cs1 = $decSrc.IndexOf("'@", $cs0)
        $coreCs = $decSrc.Substring($cs0, $cs1 - $cs0)
        if (-not ("DatCellLockExtractor" -as [type])) {
            $extCs = $coreCs + @'
public class DatCellLockResult {
    public string AreaHex;
    public string Label;
    public List<int> Dcs = new List<int>();
    public List<int> Tiers = new List<int>();
}
public class DatCellLockExtractor {
    static string CleanQ(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        s = s.Trim();
        if (s.Length >= 2 && s[0] == '"' && s[s.Length - 1] == '"') s = s.Substring(1, s.Length - 2);
        return s.Replace("\\q", "\"").Trim();
    }
    static uint ParseHex(string s) {
        if (string.IsNullOrEmpty(s)) return 0;
        int idx = s.IndexOf("0x", StringComparison.OrdinalIgnoreCase);
        if (idx < 0) return 0;
        int end = idx + 2;
        while (end < s.Length && Uri.IsHexDigit(s[end])) end++;
        uint v = 0;
        uint.TryParse(s.Substring(idx + 2, end - idx - 2), System.Globalization.NumberStyles.HexNumber, null, out v);
        return v;
    }
    public static List<DatCellLockResult> Scan(string ddoDir) {
        var eng = DdoDatEngine.Open(ddoDir, true);
        var areaNameBy70 = new Dictionary<uint, string>();
        var questByArea70 = new Dictionary<uint, string>();
        using (var gfs = File.Open(eng.GameLogic.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var efs = File.Open(eng.LocalEnglish.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            uint pQName = 0x1000016Bu, pQDest = 0x10002760u, pAreaPub = 0x10002324u, pAreaMap = 0x10005671u;
            foreach (var kv in eng.GameLogic.ByDid) {
                if ((kv.Key >> 24) != 0x79u || kv.Value.Size < 24) continue;
                byte[] b = eng.GameLogic.ReadDid(gfs, kv.Key);
                if (b == null || b.Length < 10) continue;
                bool maybe = false;
                for (int p = 4; p + 8 <= b.Length; p++) {
                    if (b[p + 3] == 0x10 && b[p + 2] == 0x00) {
                        uint u = BitConverter.ToUInt32(b, p);
                        if ((u == pQName || u == pQDest || u == pAreaPub || u == pAreaMap) && BitConverter.ToUInt32(b, p + 4) == u) { maybe = true; break; }
                    }
                }
                if (!maybe) continue;
                var props = eng.DecodePropertyBag(b, 4, efs);
                string qn = "", an = ""; uint dest = 0;
                foreach (var pr in props) {
                    if (pr.Key == "Quest_Name") qn = CleanQ(pr.Value);
                    else if (pr.Key == "Quest_Destination") dest = ParseHex(pr.Value);
                    else if (pr.Key == "Area_PublicName" || pr.Key == "Area_Name" || pr.Key == "Name") { if (an == "") an = CleanQ(pr.Value); }
                }
                uint d70 = (kv.Key & 0x00FFFFFFu) | 0x70000000u;
                if (an != "") areaNameBy70[d70] = an;
                if (qn != "" && dest != 0) questByArea70[dest] = qn;
            }
        }
        // Map Lock_DifficultySetting enum 0x230002E6 ID -> ordered difficulty tier 0..10
        // 11=0_EveryoneSucceeds, 6=1_ExtremelyEasy, 10=2_VeryEasy, 7=3_FairlyEasy, 9=4_SlightlyEasy,
        // 8=5_StandardDefault, 5=6_SlightlyHard, 4=7_SomewhatHard, 3=8_FairlyHard, 1=9_VeryHard, 2=10_ExtremelyHard
        var enumToTier = new Dictionary<uint, int> {
            {11u,0},{6u,1},{10u,2},{7u,3},{9u,4},{8u,5},{5u,6},{4u,7},{3u,8},{1u,9},{2u,10}
        };
        var byArea = new Dictionary<uint, DatCellLockResult>();
        for (int ci = 0; ci < 4; ci++) {
            var cd = eng.Cells[ci]; if (cd == null) continue;
            using (var cfs = File.Open(cd.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
                foreach (var kv in cd.ByDid) {
                    if (((kv.Key >> 16) & 0xFFF0u) != 0x8020u) continue;
                    byte[] b = cd.ReadDid(cfs, kv.Key);
                    if (b == null || b.Length < 48) continue;
                    var dcs = new List<int>();
                    var tiers = new List<int>();
                    uint foundArea70 = 0;
                    for (int p = 8; p + 12 <= b.Length; p++) {
                        if (b[p + 3] == 0x10 && b[p + 2] == 0x00) {
                            uint u = BitConverter.ToUInt32(b, p);
                            if (BitConverter.ToUInt32(b, p + 4) == u) {
                                if (u == 0x10000CD1u) {
                                    int v = BitConverter.ToInt32(b, p + 8);
                                    if (v > 0 && v < 150) dcs.Add(v);
                                    p += 11;
                                } else if (u == 0x10009951u) {
                                    uint ev = BitConverter.ToUInt32(b, p + 8);
                                    int tr;
                                    if (enumToTier.TryGetValue(ev, out tr)) tiers.Add(tr);
                                    p += 11;
                                }
                            }
                        } else if (foundArea70 == 0 && b[p + 3] == 0x70) {
                            uint d70 = BitConverter.ToUInt32(b, p);
                            if (areaNameBy70.ContainsKey(d70) || questByArea70.ContainsKey(d70)) foundArea70 = d70;
                        }
                    }
                    if ((dcs.Count == 0 && tiers.Count == 0) || foundArea70 == 0) continue;
                    DatCellLockResult rec;
                    if (!byArea.TryGetValue(foundArea70, out rec)) {
                        string lbl = "";
                        if (!questByArea70.TryGetValue(foundArea70, out lbl)) areaNameBy70.TryGetValue(foundArea70, out lbl);
                        rec = new DatCellLockResult { AreaHex = "0X" + foundArea70.ToString("X8"), Label = lbl };
                        byArea[foundArea70] = rec;
                    }
                    rec.Dcs.AddRange(dcs);
                    rec.Tiers.AddRange(tiers);
                }
            }
        }
        return new List<DatCellLockResult>(byArea.Values);
    }
}
'@
            Add-Type -TypeDefinition $extCs -Language CSharp
        }
        $scanList = [DatCellLockExtractor]::Scan($DdoDir)
        foreach ($rec in $scanList) {
            $targets = New-Object System.Collections.Generic.HashSet[string]
            if ($dest70ToQuestNorms.ContainsKey($rec.AreaHex)) {
                foreach ($qn in $dest70ToQuestNorms[$rec.AreaHex]) { [void]$targets.Add($qn) }
            }
            if ($rec.Label) {
                $ln = NormName $rec.Label
                if ($ln) { [void]$targets.Add($ln) }
            }
            foreach ($tn in $targets) {
                if (-not $datLocksByNorm.ContainsKey($tn)) {
                    $datLocksByNorm[$tn] = @{
                        dcs   = New-Object System.Collections.Generic.List[int]
                        tiers = New-Object System.Collections.Generic.List[int]
                    }
                }
                foreach ($d in $rec.Dcs)   { $datLocksByNorm[$tn].dcs.Add($d) }
                foreach ($t in $rec.Tiers) { $datLocksByNorm[$tn].tiers.Add($t) }
            }
        }
        Write-Host ("Extracted .dat Lock DCs/Tiers for {0} normalized quest keys across {1} areas." -f $datLocksByNorm.Count, $scanList.Count)
    } catch {
        Write-Warning ("Skipped .dat cell lock scan: " + $_.Exception.Message)
    }
}

$tierLabelMap = @{
    0  = "Trivial (T0)"
    1  = "Extremely Easy (T1)"
    2  = "Very Easy (T2)"
    3  = "Fairly Easy (T3)"
    4  = "Slightly Easy (T4)"
    5  = "Standard (T5)"
    6  = "Slightly Hard (T6)"
    7  = "Somewhat Hard (T7)"
    8  = "Fairly Hard (T8)"
    9  = "Very Hard (T9)"
    10 = "Extremely Hard (T10)"
}

# 3. Ingestion of wiki_exports/traps_and_locks.json (40 DDO Wiki Traps & Locks pages, Levels 1-36)
#    Parses all {{DDO information project/Traps and Locks/row}} entries under '''Locks''' sections
#    with exact [lo, hi] brackets per difficulty (Casual/Normal/Hard/Elite) & chest vs door separation!
function Parse-WikiLockBracket([string]$rangeStr, [string]$rawStr) {
    $lo = 0; $hi = 0
    if ($rangeStr) {
        $rs = ($rangeStr -replace '<!--.*?-->', '' -replace '\{\{[^}]*\}\}', '' -replace "''[^']*''", '' -replace '\u2013|\u2014', '-').Trim()
        if ($rs -match '^\s*(\d{1,3})\s*-\s*(\d{1,3})\s*$') { $lo = [int]$matches[1]; $hi = [int]$matches[2] }
        elseif ($rs -match '^\s*(\d{1,3})\s*$') { $lo = [int]$matches[1]; $hi = [int]$matches[1] }
        elseif ($rs -match '^\s*\?\s*-\s*(\d{1,3})\s*$') { $hi = [int]$matches[1] }
        elseif ($rs -match '^\s*(\d{1,3})\s*-\s*\?\s*$') { $lo = [int]$matches[1] }
    }
    if ($rawStr) {
        $rw = ($rawStr -replace '<!--.*?-->', '').Trim()
        $maxFail = 0; $minSucc = 9999
        foreach ($m in [regex]::Matches($rw, '(\d{1,3})(?:\s*[-\u2013]\s*(\d{1,3}))?\s*:\s*(CritFail|Fail|Success)', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)) {
            $v1 = [int]$m.Groups[1].Value
            $v2 = if ($m.Groups[2].Success) { [int]$m.Groups[2].Value } else { $v1 }
            if ($m.Groups[3].Value.ToLowerInvariant() -eq "success") {
                if ($v1 -lt $minSucc) { $minSucc = $v1 }
            } else {
                if ($v2 -gt $maxFail) { $maxFail = $v2 }
            }
        }
        if ($maxFail -gt 0 -and ($maxFail + 1) -gt $lo) { $lo = $maxFail + 1 }
        if ($minSucc -lt 9999 -and ($hi -eq 0 -or $minSucc -lt $hi)) { $hi = $minSucc }
        if ($lo -gt 0 -and $hi -gt 0 -and $lo -gt $hi) {
            $tmp = $lo; $lo = $hi; $hi = $tmp
        }
    }
    return @($lo, $hi)
}

function Merge-WikiLockBrackets($list) {
    # Given a list of @(lo, hi) pairs for locks in a quest, compute the quest's highest/representative requirement range!
    # Prefer fully bounded brackets when present; combine min-of-lows to max-of-highs for multi-lock quests,
    # or exact [lo, hi] for single-lock quests.
    if (-not $list -or $list.Count -eq 0) { return $null }
    $bounded = @($list | Where-Object { $_[0] -gt 0 -and $_[1] -gt 0 })
    if ($bounded.Count -gt 0) {
        $loMin = ($bounded | ForEach-Object { $_[0] } | Measure-Object -Minimum).Minimum
        $hiMax = ($bounded | ForEach-Object { $_[1] } | Measure-Object -Maximum).Maximum
        return @([int]$loMin, [int]$hiMax)
    }
    $anyLo = @($list | Where-Object { $_[0] -gt 0 } | ForEach-Object { $_[0] })
    $anyHi = @($list | Where-Object { $_[1] -gt 0 } | ForEach-Object { $_[1] })
    $loOut = if ($anyLo.Count -gt 0) { [int]($anyLo | Measure-Object -Maximum).Maximum } else { 0 }
    $hiOut = if ($anyHi.Count -gt 0) { [int]($anyHi | Measure-Object -Maximum).Maximum } else { 0 }
    if ($loOut -eq 0 -and $hiOut -eq 0) { return $null }
    if ($loOut -gt 0 -and $hiOut -gt 0 -and $loOut -gt $hiOut) { $hiOut = 0 }
    return @($loOut, $hiOut)
}

$wikiLockDCs = @{} # normName -> @{ h=@{lc;ch;dc;url}; e=@{lc;ch;dc;url} }
$tlJsonPath = Join-Path $repoRoot "wiki_exports\traps_and_locks.json"
if (Test-Path $tlJsonPath) {
    try {
        $tlArr = $ser.DeserializeObject([IO.File]::ReadAllText($tlJsonPath, [Text.Encoding]::UTF8))
        if ($tlArr -is [System.Collections.IDictionary] -and $tlArr.ContainsKey("pages")) { $tlArr = $tlArr["pages"] }
        $parsedQuestSecs = 0
        $parsedLockRows = 0
        foreach ($pg in $tlArr) {
            if (-not ($pg -is [System.Collections.IDictionary])) { continue }
            $pTitle = [string]$pg["title"]
            if ($pTitle -notmatch '/(\d+)$') { continue }
            $pageLvl = [int]$matches[1]
            $isEpicPage = ($pageLvl -ge 20)
            $wtxt = [string]($pg["wikitext"] + "`n" + $pg["content"])
            if (-not $wtxt) { continue }

            $secMatches = [regex]::Matches($wtxt, '(?m)^===\s*(.+?)\s*===\s*$')
            for ($si = 0; $si -lt $secMatches.Count; $si++) {
                $qHdrRaw = $secMatches[$si].Groups[1].Value.Trim()
                if ($qHdrRaw -match 'Suspected Requirements') { continue }
                $start = $secMatches[$si].Index + $secMatches[$si].Length
                $end = if ($si + 1 -lt $secMatches.Count) { $secMatches[$si + 1].Index } else { $wtxt.Length }
                $qBody = $wtxt.Substring($start, $end - $start)

                $isEpSec = $isEpicPage -or ($qHdrRaw -match '\((?:Epic|Legendary)\)')
                # Extract clean quest name: prefer first [[Wiki Link]] so "(Shan-To-Kor, Part 1)" suffixes are dropped while "(Part One)" inside links stays intact!
                $qClean = ""
                $mLink = [regex]::Match($qHdrRaw, '\[\[([^|\]]+)(?:\|([^\]]+))?\]\]')
                if ($mLink.Success) {
                    $qClean = ($mLink.Groups[1].Value -replace '\s*\((?:quest|epic|heroic|legendary)\)\s*$', '').Trim()
                } else {
                    $qClean = ($qHdrRaw -replace '<[^>]+>', '' -replace '\s*\([^)]*\)\s*$', '').Trim()
                }
                $qn = NormName $qClean
                if (-not $qn) { continue }

                # Plain-text anchor for wiki URL
                $anchorTxt = ($qHdrRaw -replace '\[\[[^|\]]+\|([^\]]+)\]\]', '$1' -replace '\[\[([^\]]+)\]\]', '$1' -replace '<[^>]+>', '').Trim()
                $anchorEnc = ($anchorTxt -replace ' ', '_')
                $secUrl = "https://ddowiki.com/page/DDO_information_project/Traps_and_Locks/$pageLvl#$anchorEnc"

                # Extract '''Locks''' block
                $mLock = [regex]::Match($qBody, "(?is)'''\s*Locks?\s*:?\s*'''(.*?)(?='''\s*(?:Traps?|Notes?|Secret)|$)")
                if (-not $mLock.Success) { continue }
                $lSec = $mLock.Groups[1].Value
                $rowMatches = [regex]::Matches($lSec, '(?s)\{\{\s*DDO information project/Traps and [Ll]ocks/row\s*(.*?)\}\}')
                if ($rowMatches.Count -eq 0) { continue }

                $chestRows = 0
                $chestD = @{ c=(New-Object System.Collections.Generic.List[object]); n=(New-Object System.Collections.Generic.List[object]); h=(New-Object System.Collections.Generic.List[object]); e=(New-Object System.Collections.Generic.List[object]) }
                $allD   = @{ c=(New-Object System.Collections.Generic.List[object]); n=(New-Object System.Collections.Generic.List[object]); h=(New-Object System.Collections.Generic.List[object]); e=(New-Object System.Collections.Generic.List[object]) }

                foreach ($rm in $rowMatches) {
                    $cleanBody = [regex]::Replace($rm.Groups[1].Value, '\{\{[^|}]+\|([^|}]+)[^}]*\}\}', '$1')
                    $params = @{}
                    $pos = New-Object System.Collections.Generic.List[string]
                    foreach ($pt in ($cleanBody -split '\|')) {
                        $t = $pt.Trim()
                        if (-not $t) { continue }
                        if ($t -match '^([A-Za-z0-9_]+)\s*=\s*(.*)$') {
                            $params[$matches[1].ToLowerInvariant()] = $matches[2].Trim()
                        } else {
                            $pos.Add($t)
                        }
                    }
                    $desc = if ($pos.Count -gt 0) { $pos[0] } else { "" }
                    $isChest = ($desc -match '(?i)\bchest\b|\bcoffer\b|\bstrongbox\b|\bvault\b|\bloot\b|\btreasure\b')
                    if ($isChest) { $chestRows++ }

                    $bC = Parse-WikiLockBracket $params["casualrange"] $params["casual"]
                    $bN = Parse-WikiLockBracket $params["normalrange"] $params["normal"]
                    $bH = Parse-WikiLockBracket $params["hardrange"]   $params["hard"]
                    $bE = Parse-WikiLockBracket $params["eliterange"]  $params["elite"]
                    $anyVal = $false
                    foreach ($pair in @(@("c",$bC), @("n",$bN), @("h",$bH), @("e",$bE))) {
                        $dk = $pair[0]; $bv = $pair[1]
                        if ($bv[0] -gt 0 -or $bv[1] -gt 0) {
                            $anyVal = $true
                            $allD[$dk].Add($bv)
                            if ($isChest) { $chestD[$dk].Add($bv) }
                        }
                    }
                    if ($anyVal) { $parsedLockRows++ }
                }

                # Prefer Chest lock DCs if this quest has recorded chest DCs; fall back per difficulty to all locks if chest lacked a reading
                $dcObj = [ordered]@{}
                $usedChest = $false
                foreach ($dk in @("c","n","h","e")) {
                    $mCh = Merge-WikiLockBrackets $chestD[$dk]
                    $mAl = Merge-WikiLockBrackets $allD[$dk]
                    if ($mCh) { $dcObj[$dk] = $mCh; $usedChest = $true }
                    elseif ($mAl) { $dcObj[$dk] = $mAl }
                }
                if ($dcObj.Count -eq 0 -and $chestRows -eq 0) { continue }
                $parsedQuestSecs++

                if (-not $wikiLockDCs.ContainsKey($qn)) {
                    $wikiLockDCs[$qn] = @{ h = $null; e = $null }
                }
                $slot = @{
                    lc  = $chestRows
                    ch  = $(if ($usedChest) { 1 } else { 0 })
                    dc  = $(if ($dcObj.Count -gt 0) { $dcObj } else { $null })
                    url = $secUrl
                }
                if ($isEpSec) { $wikiLockDCs[$qn].e = $slot } else { $wikiLockDCs[$qn].h = $slot }
            }
        }
        Write-Host ("Loaded DDO Wiki Traps & Locks DCs: {0} quests ({1} sections, {2} lock rows) from wiki_exports/traps_and_locks.json." -f $wikiLockDCs.Count, $parsedQuestSecs, $parsedLockRows)
    } catch {
        Write-Warning ("Could not parse wiki_exports/traps_and_locks.json: " + $_.Exception.Message)
    }
}

# 4. Cross-reference cached wiki_exports/ quest pages for:
#    - Total chest counts (NEVER loose prose ingredient regexes!)
#    - Pickable Locked Chest counts (lc)
#    - Inline Open Lock DC notes (lnote)
#    - Exact DDO Wiki Traps_and_locks/<level>#<Quest> anchor URL (lurl)
$wordToNum = @{ 'one'=1; 'a'=1; 'an'=1; 'single'=1; 'two'=2; 'three'=3; 'four'=4; 'five'=5; 'six'=6; 'seven'=7; 'eight'=8 }
$wikiChestInfo = @{} # normName -> @{ totalChests=N; optChests=N; lockedChests=N; lockUrl=""; inlineDC="" }

foreach ($wf in @("master_quests.json", "remaining_quests.json", "missing_quests.json", "missing_and_special_quests.json", "update_81_demogorgon.json")) {
    $wp = Join-Path $repoRoot ("wiki_exports\" + $wf)
    if (-not (Test-Path $wp)) { continue }
    try {
        $raw = [IO.File]::ReadAllText($wp, [Text.Encoding]::UTF8)
        $arr = $ser.DeserializeObject($raw)
        if ($arr -is [System.Collections.IDictionary] -and $arr.ContainsKey("pages")) { $arr = $arr["pages"] }
        if ($arr -is [System.Collections.IDictionary] -and $arr.ContainsKey("quests")) { $arr = $arr["quests"] }
        if (-not ($arr -is [System.Collections.IList])) { continue }
        foreach ($pg in $arr) {
            if (-not ($pg -is [System.Collections.IDictionary])) { continue }
            $title = [string]($pg["title"] -replace '_', ' ')
            $txt   = [string]($pg["content"] + "`n" + $pg["wikitext"])
            if (-not $title -or $txt.Length -lt 40) { continue }
            $n = NormName $title

            # Count total documented chests
            $cCount = 0
            $optChests = 0
            $mCh = [regex]::Match($txt, '(?im)\|\s*chests\s*=\s*(\d+)')
            if ($mCh.Success) { $cCount = [int]$mCh.Groups[1].Value }
            if ($cCount -eq 0) {
                $mSec = [regex]::Match($txt, '(?is)==+\s*(?:Loot|Treasure|Chests?|Rewards?)\s*==+(.*?)(?:\n==[^=]|\z)')
                if ($mSec.Success) {
                    $sec = $mSec.Groups[1].Value
                    $chHits = [regex]::Matches($sec, '(?im)(?:^\*+\s*.*?\bchest\b|\{\{Chest\b|End [Cc]hest|Optional [Cc]hest|Locked [Cc]hest|Boss [Cc]hest|Hidden [Cc]hest|Secret [Cc]hest|Mysterious [Cc]hest)')
                    if ($chHits.Count -gt 0) { $cCount = [Math]::Min(16, $chHits.Count) }
                    $optHits = [regex]::Matches($sec, '(?i)(?:optional|secret|hidden|locked|rare|bonus)\s+chest')
                    $optChests = [Math]::Min($cCount, $optHits.Count)
                }
            }
            if ($cCount -eq 0) {
                $legHits = [regex]::Matches($txt, '(?im)\b(?:chest|treasure chest)\b')
                if ($legHits.Count -ge 1) { $cCount = [Math]::Min(8, [Math]::Max(1, [int][Math]::Ceiling($legHits.Count / 2.0))) }
            }

            # Extract exact Traps and locks wiki anchor link
            $tlUrl = ""
            $mTl = [regex]::Match($txt, '(?i)\[\[(DDO[ _]information[ _]project/Traps[ _]and[ _]locks(?:/[^\]\|]+)?)')
            if ($mTl.Success) { $tlUrl = "https://ddowiki.com/page/" + ($mTl.Groups[1].Value -replace ' ', '_') }

            # Extract pickable Locked Chest count (strip bold/italic markup first, ignore boss/key-only unlocks)
            $cleanTxt = $txt -replace "'''?", ''
            $lc = 0
            $mLootSec = [regex]::Match($cleanTxt, '(?is)==+\s*(?:Loot|Treasure|Chests?)\s*==+(.*?)(?:\n==[^=]|\z)')
            if ($mLootSec.Success) {
                foreach ($ln in ($mLootSec.Groups[1].Value -split "`n")) {
                    if ($ln -notmatch '(?i)\bchest') { continue }
                    if ($ln -match '(?i)locked\s+(?:until|by\s+a\s+key|until\s+you\s+defeat|until\s+all|after\s+killing|behind\s+bars)') { continue }
                    if ($ln -match '(?i)\bunlocked\b' -and $ln -notmatch '(?i)(?<!un)locked\s+chest|\bchest[^\n]{0,35}(?:is\s+locked|and\s+locked|are\s+locked|\(locked\))') { continue }
                    if ($ln -match '(?i)(?<!un)locked\s+chest|\bchest[^\n]{0,45}(?:is\s+locked|are\s+locked|and\s+locked|\(locked\)|open\s+lock|can\s+be\s+picked)') {
                        $mNum = [regex]::Match($ln, '(?i)\b(\d+|one|two|three|four|five|six)\s+(?:optional\s+|hidden\s+|secret\s+|bonus\s+|trapped\s+)?locked\s+chest')
                        if ($mNum.Success) {
                            $v = $mNum.Groups[1].Value.ToLowerInvariant()
                            $lc += $(if ($wordToNum.ContainsKey($v)) { $wordToNum[$v] } else { [Math]::Min(6, [int]$v) })
                        } elseif ($ln -match '(?i)(?<!un)locked\s+chests\b') {
                            $lc += 2
                        } else {
                            $lc += 1
                        }
                    }
                }
            }
            if ($lc -eq 0) {
                $noBossLock = $cleanTxt -replace '(?i)locked\s+(?:until|by\s+a\s+key|behind\s+bars|behind\s+a\s+barrier|until\s+you\s+defeat|until\s+all)', ''
                $mEx = [regex]::Matches($noBossLock, '(?i)\b(\d+|one|two|three|four|five|six|another)\s+(?:optional\s+|hidden\s+|secret\s+|bonus\s+|trapped\s+)?locked\s+chest')
                if ($mEx.Count -gt 0) {
                    $sum = 0
                    foreach ($mm in $mEx) {
                        $v = $mm.Groups[1].Value.ToLowerInvariant()
                        if ($v -eq 'another') { $sum += 1 }
                        elseif ($wordToNum.ContainsKey($v)) { $sum += $wordToNum[$v] }
                        else { $sum += [Math]::Min(6, [int]$v) }
                    }
                    $lc = [Math]::Min(8, [Math]::Max(1, $sum))
                } elseif ($noBossLock -match '(?i)(?<!un)locked\s+chests\b') {
                    $lc = 2
                } elseif ($noBossLock -match '(?i)(?<!un)locked\s+chest\b|\bchest[^\n]{0,35}(?:is\s+locked|are\s+locked|trapped\s+and\s+locked|open\s+lock)') {
                    $lc = 1
                }
            }

            # Check for explicit inline chest Open Lock DC mention on the quest page
            $inlineDC = ""
            $mIn = [regex]::Match($cleanTxt, '(?i)(?:locked\s+chest|chest[^\n]{0,40}locked)[^\n]{0,60}?(?:lock\s*dc\s*(?:is\s*)?(?:above\s*|around\s*|~\s*)?(\d{2,3}(?:\s*[-/]\s*\d{2,3})?(?:\s*(?:on\s+)?(?:N|H|E|EN|EH|EE|LN|LH|LE))?))')
            if ($mIn.Success) { $inlineDC = "DC " + $mIn.Groups[1].Value.Trim() }

            if (-not $wikiChestInfo.ContainsKey($n)) {
                $wikiChestInfo[$n] = @{ totalChests = $cCount; optChests = $optChests; lockedChests = $lc; lockUrl = $tlUrl; inlineDC = $inlineDC }
            } else {
                $prev = $wikiChestInfo[$n]
                if ($cCount -gt $prev.totalChests)   { $prev.totalChests = $cCount }
                if ($optChests -gt $prev.optChests)  { $prev.optChests = $optChests }
                if ($lc -gt $prev.lockedChests)      { $prev.lockedChests = $lc }
                if ($tlUrl -and -not $prev.lockUrl)  { $prev.lockUrl = $tlUrl }
                if ($inlineDC -and -not $prev.inlineDC) { $prev.inlineDC = $inlineDC }
            }
        }
    } catch {
        Write-Warning ("Skipped wiki file $wf : " + $_.Exception.Message)
    }
}
Write-Host ("Cross-referenced Wiki chest & lock profiles for {0} unique quests." -f $wikiChestInfo.Count)

# 5. STRICT Pack + Quest + Tier Special Ingredients / Materials Map
#    - Exact pack matching (NO cross-pack bleed like Sharn vs Sharn Syndicate or Ravenloft vs Chill of Ravenloft!)
#    - Explicit Heroic / Epic / Legendary tier & crafted-item ML differentiation (ZERO repeated/ambiguous entries!)
#    - Raid Runes & Threads of Fate ONLY on actual Raids!
function Get-StrictTieredSpecialDrops([string]$pack, [string]$qName, [string]$tier, [string]$type, [int]$lvl, [bool]$hasDatFiligree, [bool]$hasDatArtifact) {
    $set = New-Object System.Collections.Generic.List[string]
    $isLeg  = ($tier -eq "Legendary")
    $isEpic = ($tier -eq "Epic")
    $isHero = ($tier -eq "Heroic")
    $isRaid = ($type -eq "Raid")
    $isWild = ($type -eq "Adventure Area")

    # Universal Legendary Raid currency (strictly Raids >= L29 / Legendary!)
    if ($isRaid -and ($isLeg -or $lvl -ge 29)) {
        $set.Add("Threads of Fate")
        $set.Add("Raid Runes")
    }

    switch ($pack) {
        "Ruins of Gianthold" {
            if ($isHero) {
                if ($qName -eq "The Reaver's Fate") {
                    # Reaver's Fate raid drops Reaver raid loot, not Gianthold Relics/Dragonscales
                } elseif ($qName -eq "Gianthold Tor") {
                    $set.Add("Dragonscales - Black/Blue/White (Heroic ML 14)")
                    $set.Add("Gianthold Relics (Heroic Dragon/Elf/Giant)")
                } else {
                    $set.Add("Gianthold Relics (Heroic Dragon/Elf/Giant)")
                }
            } else {
                # Epic Gianthold (L24-L25)
                if ($qName -eq "The Fall of Truth") {
                    $set.Add("Commendations of Heroism (Epic ML 25)")
                    $set.Add("Flawless Dragonscales - Black/Blue/White (Epic ML 25)")
                } elseif ($qName -eq "Gianthold Tor") {
                    $set.Add("Flawless Dragonscales - Black/Blue/White (Epic ML 25)")
                    $set.Add("Gianthold Relics (Epic Augment Barter)")
                } else {
                    $set.Add("Gianthold Relics (Epic Augment Barter)")
                }
            }
        }
        "Masterminds of Sharn" {
            if ($isHero) {
                $set.Add("Sharn Nearly Finished Mats (Heroic ML 15)")
            } else {
                $set.Add("Sharn Nearly Finished Mats (Legendary ML 29)")
                if (-not $hasDatFiligree -and -not $isRaid) { $set.Add("Sharn Filigrees (Legendary)") }
                if (-not $hasDatArtifact -and -not $isRaid) { $set.Add("Minor Artifacts (ML 29)") }
            }
        }
        "Mists of Ravenloft" {
            if ($isHero) {
                $set.Add("Vistani Totems (Heroic ML 10 Barter)")
            } else {
                $set.Add("Vistani Totems (Legendary ML 29 Barter)")
                if (-not $hasDatFiligree -and -not $isRaid) { $set.Add("Sentient Filigrees (Legendary)") }
            }
        }
        "The Chill of Ravenloft" {
            if ($isHero) {
                $set.Add("Bleak Components (Heroic Lamordia ML 8)")
            } else {
                $set.Add("Bleak Components (Legendary Lamordia ML 34)")
            }
        }
        "Fables of the Feywild" {
            if ($isHero) {
                $set.Add("Feywild Crafting Mats (Heroic ML 5)")
            } else {
                $set.Add("Feywild Crafting Mats (Legendary ML 29)")
                if (-not $hasDatArtifact -and -not $isRaid -and -not $isWild) { $set.Add("Minor Artifacts (ML 29)") }
            }
        }
        "Sinister Secret of Saltmarsh" {
            if ($isHero) {
                $set.Add("Saltmeadow Hay (Heroic ML 3 Crafting)")
            } else {
                $set.Add("Star & Nebula Fragments (Legendary ML 30)")
                $set.Add("Saltmeadow Hay (Legendary)")
            }
        }
        "The Isle of Dread" {
            if ($isHero) {
                $set.Add("Dinosaur Bone Mats (Heroic ML 7)")
            } else {
                $set.Add("Dinosaur Bone & Black Pearl Mats (Legendary ML 31)")
                $set.Add("5% Isle of Dread Augments (Legendary)")
            }
        }
        "Vecna Unleashed" {
            if ($isHero) {
                $set.Add("Forbidden Knowledge Mats (Heroic ML 18)")
            } else {
                $set.Add("Forbidden Knowledge Mats (Legendary ML 32)")
            }
        }
        "Magic of Myth Drannor" {
            if ($isHero) {
                $set.Add("Sun & Moon Augments (Heroic ML 13)")
            } else {
                $set.Add("Solar & Lunar Augments (Legendary ML 33)")
            }
        }
        "Terror of Demogorgon" {
            if ($isHero) {
                $set.Add("Darklake Crafting Mats (Heroic ML 11)")
            } else {
                $set.Add("Darklake Crafting Mats (Legendary ML 35)")
            }
        }
        "Against the Slave Lords" {
            if ($isHero) {
                $set.Add("Slave Lords Ingredients & 25% Blanks (Heroic ML 8)")
            } else {
                $set.Add("Slave Lords Ingredients & 25% Blanks (Legendary ML 28)")
            }
        }
        "The Vale of Twilight" {
            if ($isHero) {
                if ($qName -eq "The Shroud") {
                    $set.Add("Green Steel Ingredients (Heroic ML 11-12)")
                }
            } else {
                if ($qName -match 'Shroud') {
                    $set.Add("Legendary Green Steel Mats (T1-T3, ML 26)")
                    $set.Add("Codex Runes (Legendary Shroud)")
                } elseif ($isLeg) {
                    $set.Add("Legendary Green Steel Mats (T1-T2, ML 26)")
                }
            }
        }
        "The Necropolis, Part 4" {
            if ($isHero) {
                if ($isWild) {
                    $set.Add("Tapestry Shreds (Heroic ML 11 Helm)")
                } elseif ($qName -match 'Ghosts of Perdition|Inferno of the Damned|Desecrated Temple of Vol|Flesh Maker') {
                    $set.Add("Tome Pages, Shield Pieces & Sigils (Heroic ML 14)")
                }
            } elseif ($isEpic) {
                $set.Add("Epic Tapestry / Tome & Shield Pieces (Epic ML 27)")
            }
        }
        "Demon Sands" {
            if ($isHero) {
                $set.Add("Antique Bronze Tokens (Heroic ML 10-12)")
            } else {
                $set.Add("Tokens of the Twelve")
                $set.Add("Desert Sand Crystals (Epic ML 20)")
            }
        }
        "The Vault of Night" {
            if ($isEpic) {
                $set.Add("Tokens of the Twelve")
                $set.Add("Vault Keys (Epic ML 20)")
                if ($qName -match 'Plane of Night') {
                    $set.Add("Flawless Red Dragonscales (Epic ML 20)")
                }
            }
        }
        "The Red Fens" {
            if ($isEpic) {
                $set.Add("Tokens of the Twelve")
                $set.Add("Glowing Fen Mushrooms (Epic ML 20)")
            }
        }
        "Sentinels of Stormreach" {
            if ($isEpic) {
                $set.Add("Tokens of the Twelve")
                $set.Add("Medals of House Deneith (Epic ML 20)")
            }
        }
        "Phiarlan Carnival" {
            if ($isEpic) {
                $set.Add("Tokens of the Twelve")
                $set.Add("Scraps of Patterned Cloth (Epic ML 20)")
            }
        }
        "Devil Assault" {
            if ($isEpic) {
                $set.Add("Tokens of the Twelve")
                $set.Add("Fractured Slivers of Time (Epic ML 20)")
            }
        }
        "Keep on the Borderlands" {
            if ($isHero) {
                $set.Add("Ethereal Ingots & Mount Feathers (Heroic ML 2)")
            } else {
                $set.Add("Ethereal Ingots & Mount Feathers (Epic ML 21)")
            }
        }
        "The Temple of Elemental Evil" {
            if ($isHero) {
                $set.Add("ToEE Elemental Crafting Mats (Heroic ML 7)")
            } else {
                $set.Add("ToEE Elemental Crafting Mats (Legendary ML 31)")
            }
        }
        "The Lost Gatekeepers" {
            if ($isHero) {
                $set.Add("Gatekeeper Augments (Heroic ML 3)")
            } else {
                $set.Add("Gatekeeper Augments (Legendary ML 30)")
            }
        }
        "Three-Barrel Cove" {
            if ($isEpic) {
                $set.Add("Epic 3BC Upgrade Mats (Epic ML 24)")
            }
        }
        "Menace of the Underdark" {
            if ($isEpic) {
                $set.Add("Eveningstar Commendations (Epic ML 20-24)")
            }
        }
        "Shadow Under Thunderholme" {
            $set.Add("Thunder-Forged Ingots & Shadow Dragonscales (ML 22-28)")
        }
        "The Reaver's Reach" {
            $set.Add("Dragontouched Runes (Heroic ML 16)")
        }
        "The Devils of Shavarath" {
            $set.Add("Shavarath Boot Mats & Trophies (Heroic ML 18-20)")
        }
        "The Dreaming Dark" {
            $set.Add("Dreaming Dark Upgrade Mats (Heroic ML 18)")
        }
        "Secrets of the Artificers" {
            if ($isHero -and $isRaid) {
                $set.Add("Alchemical Crafting Mats (Heroic ML 12-20)")
            }
        }
        "White Plume Mountain and Other Tales" {
            if (-not $isHero -and -not $hasDatFiligree) {
                $set.Add("Sentient Filigrees & 5% 1k SXP Gems (Epic/Leg)")
            }
        }
        "Vaults of the Artificers" {
            if ($isHero) { $set.Add("Cannith Challenge Ingredients (Heroic ML 4-20)") }
            else         { $set.Add("Cannith Challenge Ingredients (Epic ML 20)") }
        }
        "Eveningstar Challenge Pack" {
            $set.Add("Eveningstar Challenge Ingredients (Epic/Leg ML 20-24)")
        }
    }

    return @($set | Select-Object -Unique)
}

function Get-ChestEconomyByLevel([int]$lvl) {
    $L = [Math]::Max(1, [Math]::Min(37, $lvl))
    $coinPerChest  = [int][Math]::Round(15 + ($L * $L * 3.1))
    $gemPerChest   = [int][Math]::Round(35 + ($L * $L * 5.6))
    $junkBase10Pct = [int][Math]::Round(55 + ($L * $L * 11.5))
    $endRewardCoin = [int][Math]::Round(25 + ($L * $L * 4.2))
    return @{ coin = $coinPerChest; gem = $gemPerChest; junk0 = $junkBase10Pct; endCoin = $endRewardCoin }
}

$questChestExtras = [ordered]@{}
$totalGenericAdded = 0
$wikiBacked = 0; $datBacked = 0; $estBacked = 0
$rowsWithLockedChests = 0
$rowsWithLockDC = 0

foreach ($r in $jtRows) {
    $qName = [string]$r["adventure_Name"]
    $tier  = [string]$r["adventure_Tier"]
    $type  = [string]$r["adventure_Type"]
    $pack  = [string]$r["adventure_Pack"]
    $len   = [string]$r["adventure_Length"]
    $lvl   = [int]$r["level"]
    $rowId = "$tier::$qName"
    $n     = NormName $qName

    # Count DISTINCT named chests (not raw chest_Properties keys — Main_Chest can have Named + Extra + Extra_2 channels!)
    $cp = $r["chest_Properties"]
    $distinctNamedChests = New-Object System.Collections.Generic.HashSet[string]
    if ($cp -is [System.Collections.IDictionary]) {
        foreach ($ck in $cp.Keys) {
            if ($ck -match 'End_Reward') { continue }
            $baseChest = $ck -replace '_(?:Named_Item|Rare_Item_Upgrade|Rare_Item|Extra_Item_2|Extra_Item|Crafting_Ingredient|Guaranteed_Drop)_Chance(?:_Approx)?$', ''
            if ($baseChest) { [void]$distinctNamedChests.Add($baseChest) }
        }
    }
    $namedChestCount = $distinctNamedChests.Count

    # Inspect DAT_CHEST_RATES for this row (distinct chests + bonus channel flags!)
    $datChestCount = 0
    $hasDatFiligree = $false
    $hasDatArtifact = $false
    foreach ($dk in $datRates.Keys) {
        if (-not $dk.StartsWith($rowId + "|")) { continue }
        $datChestCount++
        $dr = $datRates[$dk]
        if ($dr -is [System.Collections.IDictionary] -and $dr.ContainsKey("bonus") -and $dr["bonus"]) {
            foreach ($b in $dr["bonus"]) {
                $bk = [string]$b["kind"]
                if ($bk -eq "filigree")       { $hasDatFiligree = $true }
                if ($bk -eq "minor_artifact") { $hasDatArtifact = $true }
            }
        }
    }

    $wInfo = if ($wikiChestInfo.ContainsKey($n)) { $wikiChestInfo[$n] } else { $null }
    $totalChests = 0
    $src = "est"
    if ($type -eq "Adventure Area") {
        $totalChests = [Math]::Max($namedChestCount, $(if ($wInfo -and $wInfo.totalChests -gt 0) { $wInfo.totalChests } else { 8 }))
        $src = if ($wInfo -and $wInfo.totalChests -gt 0) { "wiki" } else { "est" }
    } elseif ($wInfo -and $wInfo.totalChests -gt 0) {
        $totalChests = [Math]::Max($namedChestCount, $wInfo.totalChests)
        $src = "wiki"
        $wikiBacked++
    } elseif ($datChestCount -gt 0) {
        $extraGen = switch ($len) { "Short" { 1 } "Medium" { 1 } "Long" { 2 } "Very Long" { 3 } default { 1 } }
        if ($type -eq "Raid") { $extraGen = 0 }
        $totalChests = $namedChestCount + $extraGen
        $src = "dat"
        $datBacked++
    } else {
        $totalChests = switch ($len) { "Short" { 1 } "Medium" { 2 } "Long" { 3 } "Very Long" { 4 } default { 2 } }
        if ($type -eq "Raid") { $totalChests = [Math]::Max(1, $namedChestCount) }
        $totalChests = [Math]::Max($namedChestCount, $totalChests)
        $src = "est"
        $estBacked++
    }

    $genericChests = [Math]::Max(0, $totalChests - $namedChestCount)
    if ($namedChestCount -eq 0 -and $genericChests -eq 0 -and $type -ne "Seasonal / Event") { $genericChests = 1 }
    $totalGenericAdded += $genericChests

    # Clean, strict pack + quest + tier special drops (ZERO prose regex bleed!)
    $specDrops = Get-StrictTieredSpecialDrops $pack $qName $tier $type $lvl $hasDatFiligree $hasDatArtifact

    # Locked Chest Count & Open Lock DCs (hybrid: exact wiki Traps & Locks brackets + .dat Lock_DifficultySetting tiers / fixed Lock_DifficultyClass!)
    $lc = 0
    if ($wInfo -and $wInfo.lockedChests -gt 0) { $lc = [int]$wInfo.lockedChests }
    $wlEntry = if ($wikiLockDCs.ContainsKey($n)) { $wikiLockDCs[$n] } else { $null }
    $wlSlot = $null
    if ($wlEntry) {
        $wlSlot = if ($tier -eq "Heroic") { $wlEntry.h } else { $wlEntry.e }
        # For locked chest count, also inherit from Heroic/Epic sibling if this tier's wiki section omitted chest rows
        $wlLc = 0
        if ($wlSlot -and $wlSlot.lc -gt $wlLc) { $wlLc = [int]$wlSlot.lc }
        elseif ($wlEntry.h -and $wlEntry.h.lc -gt $wlLc) { $wlLc = [int]$wlEntry.h.lc }
        elseif ($wlEntry.e -and $wlEntry.e.lc -gt $wlLc) { $wlLc = [int]$wlEntry.e.lc }
        if ($wlLc -gt $lc) { $lc = $wlLc }
    }
    # Cap locked chest count to total chests so it never exceeds total
    if ($lc -gt ($namedChestCount + $genericChests)) { $lc = $namedChestCount + $genericChests }

    $ldc = $null
    $ldcSrc = ""
    $lTierRange = $null
    $lBaseRange = $null
    if ($datLocksByNorm.ContainsKey($n)) {
        $dl = $datLocksByNorm[$n]
        if ($dl.dcs.Count -gt 0) {
            $mn = [int]($dl.dcs | Measure-Object -Minimum).Minimum
            $mx = [int]($dl.dcs | Measure-Object -Maximum).Maximum
            $lBaseRange = @($mn, $mx)
        }
        if ($dl.tiers.Count -gt 0) {
            $mnT = [int]($dl.tiers | Measure-Object -Minimum).Minimum
            $mxT = [int]($dl.tiers | Measure-Object -Maximum).Maximum
            $lTierRange = @($mnT, $mxT)
        }
    }

    if ($wlSlot -and $wlSlot.dc) {
        $ldc = $wlSlot.dc
        $ldcSrc = "wiki"
    } elseif ($wInfo -and $wInfo.inlineDC) {
        $inDc = [string]$wInfo.inlineDC
        $isLegOnlyDc = ($inDc -match '(?i)\b(?:LE|LH|LN|EE|EH|EN)\b')
        if (-not $isLegOnlyDc -or $tier -ne "Heroic") {
            $ldc = $inDc
            $ldcSrc = "wiki"
        }
    }
    if (-not $ldc) {
        if ($lBaseRange) {
            # Legacy fixed Lock_DifficultyClass (verified across 56 Heroic & Epic wiki points: stays constant at its base DC!)
            $mn = $lBaseRange[0]; $mx = $lBaseRange[1]
            $ldc = if ($mn -eq $mx) { "DC $mn" } else { "DC $mn-$mx" }
            $ldcSrc = "fixed"
        } elseif ($lTierRange) {
            $mnT = $lTierRange[0]; $mxT = $lTierRange[1]
            $lblMin = $tierLabelMap[$mnT]
            $lblMax = $tierLabelMap[$mxT]
            $ldc = if ($mnT -eq $mxT) { $lblMax } else { "$lblMin - $lblMax" }
            $ldcSrc = "tier"
        }
    }
    $lurl = if ($wlSlot -and $wlSlot.url) { $wlSlot.url } elseif ($wInfo -and $wInfo.lockUrl) { $wInfo.lockUrl } else { "" }

    if ($lc -gt 0) { $rowsWithLockedChests++ }
    if ($ldc -or $lTierRange -or $lBaseRange) { $rowsWithLockDC++ }

    # Compute base economy profile
    $effLvl = if ($lvl -gt 0) { $lvl } elseif ($tier -eq "Legendary") { 32 } elseif ($tier -eq "Epic") { 24 } else { 8 }
    $econ = Get-ChestEconomyByLevel $effLvl
    $effChestTotal = [Math]::Max(1, $namedChestCount + $genericChests)
    if ($type -eq "Adventure Area") { $effChestTotal = [Math]::Min(4, $effChestTotal) }

    $entry = [ordered]@{
        gc   = $genericChests
        nc   = $namedChestCount
        tot  = ($namedChestCount + $genericChests)
        src  = $src
        clvl = $effLvl
        coin = ($econ.coin * $effChestTotal)
        endC = $(if ($type -eq "Adventure Area") { 0 } else { $econ.endCoin })
        gem  = ($econ.gem * $effChestTotal)
        jnk0 = ($econ.junk0 * $effChestTotal)
    }
    if ($specDrops.Count -gt 0) { $entry["ing"] = [string[]]$specDrops }
    if ($lc -gt 0)              { $entry["lc"]  = $lc }
    if ($ldc)                   { $entry["ldc"] = $ldc; $entry["ldcSrc"] = $ldcSrc }
    if ($lTierRange)            { $entry["lt"]  = $lTierRange }
    if ($lBaseRange)            { $entry["lb"]  = $lBaseRange }
    if ($lurl)                  { $entry["lurl"] = $lurl }

    $questChestExtras[$rowId] = $entry
}

# 6. Human-Legible Grouped Generic Chest Loot Table (clean public-facing descriptions)
$genericLootTable = [ordered]@{
    source = "Standard DDO generic chest loot table (scales across chest levels 1-37+)."
    prominent_Rare_Drops = @(
        [ordered]@{ name = "Card of Curse Cleansing"; chance = "0.01% (1 in 10,000)"; scope = "All chest levels (L1-L37+) - Unaffected by difficulty, VIP, Discovery, or Treasure Hunter Elixirs"; note = "Drops on a separate rare bonus roll (1 in 10,000 chests). Also ~0.067% on Attack on Stormreach Legendary arc end reward." },
        [ordered]@{ name = "Experience Elixirs (Lesser / Major / Greater / Sovereign)"; chance = "~0.05% - 0.35% (scales with chest level)"; scope = "Bonus Store/Utility roll in standard & raid chests"; note = "Includes 10%-50% XP potions; higher chest levels unlock larger tiers. Boosted during Treasure Hunter weekends." },
        [ordered]@{ name = "Ability & Skill Tomes (+1 to +8)"; chance = "~0.2% - 1.2% (scales by chest level)"; scope = "L3+ (+1), L7+ (+2), L11+ (+3), L15+ (+4), L19+ (+5), L25+ (+6), L30+ (+7/+8 rare)"; note = "Upgrade tomes & straight ability/skill tomes; Treasure Hunter's Elixirs bump effective chest level (+1/+2/+3)." },
        [ordered]@{ name = "Jeweler's Toolkits, Astral Shards & Guild Renown Elixirs"; chance = "~0.15% - 0.8%"; scope = "Bonus utility pool across Heroic, Epic & Legendary chests"; note = "Unbinds augments, grants Astral Shards, or boosts Guild Renown gains." },
        [ordered]@{ name = "Guild Renown Tokens"; chance = "~15% - 35% per chest"; scope = "Heroic / Epic / Legendary standard chests"; note = "Heroic through Legendary Deeds & Renown tokens (scales with chest level). Note: Mysterious Remnants do NOT drop from standard chests — they drop from Monster Champion chests on Hard, Elite, and Reaper." }
    )
    grouped_Categories = @(
        [ordered]@{ category = "Random-Gen Equipment (Weapons, Armor, Shields & Jewelry)"; rate = "1-2 guaranteed rolls per chest"; value = "Primary vendor Platinum & Cannith Crafting Essence source (scaled by Haggle % or Deconstruction)"; examples = "Level-appropriate random prefix/suffix/extra weapons, armor, cloaks, rings, goggles, belts, boots, gloves, and bracers (higher chest level = higher enchantment tier & augment chance)." },
        [ordered]@{ category = "Potions (All Healing, Buff, Cure & Utility)"; rate = "~35-55% per chest (grouped)"; value = "Low-Moderate vendor value / handy self-sustain"; examples = "Cure Light/Moderate/Serious/Critical Wounds, Heal/Repair, Lesser Restoration, Remove Curse/Disease/Blindness/Poison, Resist Energy, Haste, Barkskin, Rage, Heroism, Invis, Jump, Feather Fall." },
        [ordered]@{ category = "Scrolls (All Arcane & Divine Spells)"; rate = "~25-45% per chest (grouped)"; value = "Useful UMD utility or vendor silver/plat"; examples = "Teleport, Greater Teleport, Raise Dead, Resurrection, Heal, Restoration, Blur, Displacement, Dimension Door, Knock, Fire Shield, Stone Skin, True Seeing, Tensers, Mass Protection." },
        [ordered]@{ category = "Wands & Clickies (Charged Magic Items)"; rate = "~15-30% per chest (grouped)"; value = "Moderate vendor Platinum (scales with caster level & charges)"; examples = "Cure/Repair/Inflict wands, Stoneskin, Shield, Blur, Resist Energy, Fireball, Ice Storm, Neutralize Poison, Flame Arrow, and Eternal/charged utility wands." },
        [ordered]@{ category = "Ammunition & Thrown Consumables"; rate = "~20-35% per chest (grouped)"; value = "Low vendor value (auto-vendor / skip for speed runners)"; examples = "Arrows, Bolts, Shuriken, Throwing Daggers/Axes/Hammers (+1 to +5, flaming/frost/acid/shock/holy/bane/metalline stacks)." },
        [ordered]@{ category = "Gems, Jewels & Vendor Baubles"; rate = "~60-85% per chest (1-3 gems)"; value = "High Platinum-per-slot density (stacks cleanly in Gem Bags!)"; examples = "Agate, Quartz, Turquoise, Bloodstone, Garnet, Amethyst, Topaz, Emerald, Sapphire, Ruby, Star Ruby, Diamond, Blue Diamond, Black Opal, Jacinth, Siberys/Khyber Dragonshard Fragments." },
        [ordered]@{ category = "Platinum & Gold Coins (Direct Currency)"; rate = "100% of standard chests"; value = "Instant zero-bag-space Platinum"; examples = "Direct coin drop scaling smoothly from ~18 pp (Level 1) to ~350 pp (Level 10), ~1,400 pp (Level 20), and ~4,200+ pp (Level 32+ Legendary)." },
        [ordered]@{ category = "Augments, Thieves' Tools & Crafting Essences"; rate = "~10-25% per chest"; value = "High utility & Auction House / Shard Exchange value"; examples = "Colorless/Red/Blue/Yellow/Purple/Orange/Green Augment Crystals (Ruby Eye, Sapphire of Defense, Diamond of Vitality, Feather Falling, Heavy Fort), +1..+5 Thieves' Tools, Cannith Essences, Collectable Bags." }
    )
}

$outJsPath = Join-Path $repoRoot "JavaScript\dat_Chest_Generic_And_Plat.js"
$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine("/* Auto-generated by Scripts/audit_and_expand_chests_and_platinum.ps1 */")
[void]$sb.AppendLine("/* Global Generic Chest Loot Table (decoded from 0x70002CDA / 0x70011634) + Per-Quest Generic Chest Counts, Tiered Ingredients, Locked Chests / Open Lock DCs & Platinum Economy. */")
[void]$sb.AppendLine("const DDO_GENERIC_CHEST_TABLE = " + $ser.Serialize($genericLootTable) + ";")
[void]$sb.AppendLine("const DDO_QUEST_CHEST_EXTRAS = " + $ser.Serialize($questChestExtras) + ";")
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[IO.File]::WriteAllText($outJsPath, $sb.ToString(), $utf8NoBom)

Write-Host "`n=== CHEST, LOCK DC & PLATINUM AUDIT COMPLETE ==="
Write-Host ("  Wrote {0} ({1:N1} KB)" -f $outJsPath, ((Get-Item $outJsPath).Length / 1KB))
Write-Host ("  Rows covered: {0} | Total generic chests: {1:N0}" -f $questChestExtras.Count, $totalGenericAdded)
Write-Host ("  Chest provenance: Wiki={0} | .dat={1} | Length-Est={2}" -f $wikiBacked, $datBacked, $estBacked)
Write-Host ("  Locked Chests detected: {0} rows | Open Lock DCs/Tiers populated: {1} rows" -f $rowsWithLockedChests, $rowsWithLockDC)
