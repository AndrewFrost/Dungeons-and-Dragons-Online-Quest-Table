# Comprehensive repository verification script for DDO Quest Table.
# Run anytime before committing/pushing:
#   powershell -ExecutionPolicy Bypass -File Scripts\verify_project.ps1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$issues = New-Object System.Collections.ArrayList

Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 2147483647

# Fast 3-byte UTF-8 BOM probe (avoids reading multi-MB files twice)
function Test-HasUtf8Bom([string]$path) {
    $fs = [System.IO.File]::OpenRead($path)
    try {
        if ($fs.Length -lt 3) { return $false }
        $b = New-Object byte[] 3
        [void]$fs.Read($b, 0, 3)
        return ($b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF)
    } finally { $fs.Dispose() }
}

$htmlPath = Join-Path $root 'index.html'
$cssPath  = Join-Path $root 'CSS\main.css'
$jsonPath = Join-Path $root 'JavaScript\JSON_Table.js'
$ttPath   = Join-Path $root 'JavaScript\item_Tooltips.js'
$grPath   = Join-Path $root 'JavaScript\game_Reference.js'
$gdPath   = Join-Path $root 'JavaScript\guides.js'

$html = [System.IO.File]::ReadAllText($htmlPath, [System.Text.Encoding]::UTF8)
$css  = [System.IO.File]::ReadAllText($cssPath, [System.Text.Encoding]::UTF8)
$jsFiles = Get-ChildItem (Join-Path $root 'JavaScript') -Filter '*.js' | Sort-Object Name

# 1. UTF-8 no BOM checks (3-byte header read only)
$bomTargets = @((Get-Item $htmlPath), (Get-Item $cssPath)) + $jsFiles
foreach ($f in $bomTargets) {
    if (Test-HasUtf8Bom $f.FullName) {
        [void]$issues.Add("[BOM] $($f.Name) has UTF-8 BOM")
    }
}

# 2. PowerShell script syntax & hardcoded user path check
foreach ($ps in (Get-ChildItem (Join-Path $root 'Scripts') -Filter '*.ps1')) {
    $tokens = $null; $errs = $null
    [void][System.Management.Automation.Language.Parser]::ParseFile($ps.FullName, [ref]$tokens, [ref]$errs)
    if ($errs -and $errs.Count -gt 0) {
        [void]$issues.Add("[PS1 PARSE] $($ps.Name): $($errs[0].Message) (line $($errs[0].Extent.StartLineNumber))")
    }
    $psTxt = [System.IO.File]::ReadAllText($ps.FullName, [System.Text.Encoding]::UTF8)
    if ($ps.Name -ne 'verify_project.ps1' -and $psTxt -match 'C:\\Users\\') {
        [void]$issues.Add("[PS1 PATH] $($ps.Name) contains hardcoded personal path")
    }
}

# 3. CSS brace balance
$cssOpens  = ([regex]::Matches($css, '\{')).Count
$cssCloses = ([regex]::Matches($css, '\}')).Count
if ($cssOpens -ne $cssCloses) {
    [void]$issues.Add("[CSS] Unbalanced braces: opens=$cssOpens closes=$cssCloses")
}

# 4. HTML tag balance, unique IDs, and <script> checks
foreach ($tag in @('div','table','thead','tbody','select','script','button','label','span','template')) {
    $o = ([regex]::Matches($html, "(?i)<$tag(?:\s|>)")).Count
    $c = ([regex]::Matches($html, "(?i)</$tag>")).Count
    if ($o -ne $c) { [void]$issues.Add("[HTML TAG] <$tag> opens=$o closes=$c") }
}
$createdIds = New-Object 'System.Collections.Generic.HashSet[string]'
$htmlIdCounts = @{}
foreach ($m in [regex]::Matches($html, '\bid\s*=\s*"([^"]+)"')) {
    $id = $m.Groups[1].Value
    [void]$createdIds.Add($id)
    if (-not $htmlIdCounts.ContainsKey($id)) { $htmlIdCounts[$id] = 0 }
    $htmlIdCounts[$id]++
}
foreach ($kv in $htmlIdCounts.GetEnumerator()) {
    if ($kv.Value -gt 1) { [void]$issues.Add("[HTML DUP ID] #$($kv.Key) appears $($kv.Value)x") }
}

$htmlNoComments = [regex]::Replace($html, '<!--[\s\S]*?-->', '')
$loadedScripts = [regex]::Matches($htmlNoComments, '<script[^>]+src\s*=\s*["'']([^"'']+)["'']') | ForEach-Object { $_.Groups[1].Value }
foreach ($s in $loadedScripts) {
    if (-not (Test-Path (Join-Path $root ($s -replace '/', '\')))) {
        [void]$issues.Add("[MISSING SCRIPT] $s")
    }
}

# 5. JS code audit — read each code JS file ONCE and cache text!
$dataJsNames = @(
    'JSON_Table.js','dat_Loot_Data.js','dat_Item_Effects.js','dat_Legacy_Items.js','dat_Quest_Givers.js','dat_Area_And_Quest_Meta.js',
    'dat_Chest_Generic_And_Plat.js','dat_Puzzle_Atlas.js','item_Tooltips.js','quest_Meta.js',
    'monster_Manual.js','monster_Bestiary_Details.js','difficulty_XP.js',
    'hub_Map_Manifest.js','quest_Map_Manifest.js',
    'DDO_Audit_Location_ID_To_Adventure_Name_Map.js',
    'DDO_Audit_Location_ID_To_Area_Name_Map.js',
    'adventure_Name_To_DDO_Audit_Location_ID_Map.js'
)
$codeJs = @($jsFiles | Where-Object { $_.Name -notin $dataJsNames })
$codeJsText = @{}
$declaredFuncs = New-Object 'System.Collections.Generic.HashSet[string]'
$topDecls = @{}
foreach ($jf in $codeJs) {
    $txt = [System.IO.File]::ReadAllText($jf.FullName, [System.Text.Encoding]::UTF8)
    $codeJsText[$jf.Name] = $txt
    if ($txt -match '(?m)^\s*debugger\b') { [void]$issues.Add("[JS DEBUGGER] $($jf.Name)") }

    foreach ($m in [regex]::Matches($txt, '(?m)^(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(')) {
        $fn = $m.Groups[1].Value
        [void]$declaredFuncs.Add($fn)
        if ($topDecls.ContainsKey($fn)) { [void]$issues.Add("[JS DUP DECL] $fn in $($topDecls[$fn]) and $($jf.Name)") }
        else { $topDecls[$fn] = $jf.Name }
    }
    foreach ($m in [regex]::Matches($txt, '(?m)^(?:let|const)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=')) {
        $vn = $m.Groups[1].Value
        if ($topDecls.ContainsKey($vn)) { [void]$issues.Add("[JS DUP DECL] $vn in $($topDecls[$vn]) and $($jf.Name)") }
        else { $topDecls[$vn] = $jf.Name }
    }
    foreach ($m in [regex]::Matches($txt, '\bid\s*=\s*\\?"([A-Za-z0-9_\-]+)')) { [void]$createdIds.Add($m.Groups[1].Value) }
    foreach ($m in [regex]::Matches($txt, '\.id\s*=\s*"([A-Za-z0-9_\-]+)')) { [void]$createdIds.Add($m.Groups[1].Value) }
}

foreach ($jf in $codeJs) {
    $txt = $codeJsText[$jf.Name]
    foreach ($m in [regex]::Matches($txt, 'document\.getElementById\(\s*"([A-Za-z0-9_\-]+)"\s*\)')) {
        if (-not $createdIds.Contains($m.Groups[1].Value)) {
            [void]$issues.Add("[MISSING DOM ID] $($jf.Name) -> #$($m.Groups[1].Value)")
        }
    }
}

$builtins = New-Object 'System.Collections.Generic.HashSet[string]'
foreach ($b in @('event','this','window','document','Number','String','Boolean','Array','Math','console','setTimeout','clearTimeout','parseInt','parseFloat','confirm','alert','prompt','return','if','true','false','null','undefined')) {
    [void]$builtins.Add($b)
}
foreach ($m in [regex]::Matches($htmlNoComments, '\b(?:onclick|onchange|oninput|onmouseover|onmouseout|onfocus|onblur|onkeydown|onsubmit)\s*=\s*"([^"]+)"')) {
    foreach ($fm in [regex]::Matches($m.Groups[1].Value, '(?<!\.)\b([A-Za-z_][A-Za-z0-9_]*)\s*\(')) {
        $fn = $fm.Groups[1].Value
        if (-not $builtins.Contains($fn) -and -not $declaredFuncs.Contains($fn)) {
            [void]$issues.Add("[MISSING HTML HANDLER] $fn()")
        }
    }
}
$jsHandlerPattern = '\b(?:onclick|onchange|oninput|onmouseover|onmouseout|onfocus|onblur|onkeydown|onsubmit)\s*=\s*\\"((?:[^\\"]|\\(?!"))*)\\"'
foreach ($jf in $codeJs) {
    $txt = $codeJsText[$jf.Name]
    foreach ($m in [regex]::Matches($txt, $jsHandlerPattern)) {
        foreach ($fm in [regex]::Matches($m.Groups[1].Value, '(?<!\.)\b([A-Za-z_][A-Za-z0-9_]*)\s*\(')) {
            $fn = $fm.Groups[1].Value
            if (-not $builtins.Contains($fn) -and -not $declaredFuncs.Contains($fn)) {
                [void]$issues.Add("[MISSING JS HANDLER] $($jf.Name) -> $fn()")
            }
        }
    }
}

# 6. JSON_Table.js integrity (weights, chests, optional bounds, orphans, non-literal *_Main_Chest)
$jRaw = [System.IO.File]::ReadAllText($jsonPath, [System.Text.Encoding]::UTF8)
$m = 'let table_Body_Array = ['
$rows = $ser.DeserializeObject($jRaw.Substring($jRaw.IndexOf($m) + $m.Length - 1, $jRaw.LastIndexOf(']') - ($jRaw.IndexOf($m) + $m.Length - 1) + 1))
$rowMap = @{}
$nameSet = New-Object 'System.Collections.Generic.HashSet[string]'
foreach ($r in $rows) {
    $rid = "$($r['adventure_Tier'])::$($r['adventure_Name'])"
    $rowMap[$rid] = $r
    [void]$nameSet.Add([string]$r['adventure_Name'])

    $cp = $r['chest_Properties']
    $usedChests = New-Object 'System.Collections.Generic.HashSet[string]'
    foreach ($it in $r['available_Items']) {
        $w = [double]$it['drop_Table_Weight']
        if ($w -ne [math]::Floor($w) -or $w -le 0) { [void]$issues.Add("[WEIGHT] $rid -> $($it['item_Name']) weight=$w") }
        foreach ($df in $it['drops_From']) {
            [void]$usedChests.Add([string]$df)
            if ($df -ne 'Main_Chest' -and $df -like '*_Main_Chest') {
                [void]$issues.Add("[CHEST NAME] $rid -> $df should be *_Bonus_Chest or OptionalN")
            }
            if ($df -match '^Optional(\d+)$' -and ([int]$Matches[1] -ge $r['optional_Objectives'].Count)) {
                [void]$issues.Add("[BAD OPT IDX] $rid -> $df")
            }
        }
    }
    foreach ($k in $cp.Keys) {
        if ($k -like 'end_Reward_*') { continue }
        if ($k -match '^(.+?)_(?:Named_Item|Rare_Item_Upgrade|Extra_Item|Extra_Item_2|Extra_Item_3|Ingredient|Ingredient_2|Filigree|Creature_Companion)_Chance$') {
            if (-not $usedChests.Contains($Matches[1]) -and [double]$cp[$k] -gt 0) {
                [void]$issues.Add("[ORPHAN CHEST KEY] $rid -> $k")
            }
        }
    }
}

# 7. item_Tooltips.js JSON & 0 raw markup leftovers (supports both inline strings and ITEM_EFFECT_POOL interning)
$ttRaw = [System.IO.File]::ReadAllText($ttPath, [System.Text.Encoding]::UTF8)
$ttPool = $null
$poolIdx = $ttRaw.IndexOf('const ITEM_EFFECT_POOL = [')
if ($poolIdx -ge 0) {
    $poolStart = $ttRaw.IndexOf('[', $poolIdx)
    $poolEnd = $ttRaw.IndexOf("];", $poolStart)
    if ($poolEnd -gt $poolStart) {
        $ttPool = $ser.DeserializeObject($ttRaw.Substring($poolStart, $poolEnd - $poolStart + 1))
    }
}
$ttVarIdx = $ttRaw.IndexOf('const ITEM_TOOLTIPS = {')
if ($ttVarIdx -lt 0) { $ttVarIdx = $ttRaw.IndexOf('ITEM_TOOLTIPS') }
$ttObjStart = $ttRaw.IndexOf('{', [Math]::Max(0, $ttVarIdx))
$iifeIdx    = $ttRaw.IndexOf("(function()", $ttObjStart)
$ttObjEnd   = if ($iifeIdx -gt $ttObjStart) { $ttRaw.LastIndexOf('}', $iifeIdx) } else { $ttRaw.LastIndexOf('}') }
$tt = $ser.DeserializeObject($ttRaw.Substring($ttObjStart, $ttObjEnd - $ttObjStart + 1))
$ttLeftovers = 0
if ($null -ne $ttPool) {
    foreach ($ps in $ttPool) { if ([string]$ps -match '\{\{|\}\}|\[\[|\]\]|\|') { $ttLeftovers++ } }
}
foreach ($kv in $tt.GetEnumerator()) {
    foreach ($e in $kv.Value['e']) {
        if ($e -is [string] -and $e -match '\{\{|\}\}|\[\[|\]\]|\|') { $ttLeftovers++ }
    }
}
if ($ttLeftovers -gt 0) { [void]$issues.Add("[TOOLTIPS] $ttLeftovers raw wiki markup leftovers") }

# 7b. quest_Meta.js JSON integrity
$qmPath = Join-Path $root 'JavaScript\quest_Meta.js'
$qmCount = 0
if (Test-Path $qmPath) {
    $qmRaw = [System.IO.File]::ReadAllText($qmPath, [System.Text.Encoding]::UTF8)
    $qm = $ser.DeserializeObject($qmRaw.Substring($qmRaw.IndexOf('{'), $qmRaw.LastIndexOf('}') - $qmRaw.IndexOf('{') + 1))
    $qmCount = $qm.Count
} else {
    [void]$issues.Add("[MISSING FILE] JavaScript/quest_Meta.js")
}

# 8. QUEST_CHAINS verbatim name verification (reuse cached text)
$grRaw = $codeJsText['game_Reference.js']
$qcStart = $grRaw.IndexOf('const QUEST_CHAINS = [')
$qcEnd   = $grRaw.IndexOf('];', $qcStart)
$qcBlock = $grRaw.Substring($qcStart, $qcEnd - $qcStart + 2)
$chainCount = ([regex]::Matches($qcBlock, '\bid:\s*"[^"]+"')).Count
foreach ($arrM in [regex]::Matches($qcBlock, '(?:prereqs|targets):\s*\[([^\]]*)\]')) {
    foreach ($qm in [regex]::Matches($arrM.Groups[1].Value, '"([^"]+)"')) {
        if (-not $nameSet.Contains($qm.Groups[1].Value)) {
            [void]$issues.Add("[QUEST_CHAINS] Missing quest '$($qm.Groups[1].Value)'")
        }
    }
}

# 9. Built-in sample guides verbatim row_ID, difficulty, and F2P pack verification (reuse cached text)
$gdRaw = $codeJsText['guides.js']
$bStart = $gdRaw.IndexOf('const BUILTIN_SAMPLE_QUEST_GUIDES = [')
$bEnd   = $gdRaw.IndexOf('];', $bStart)
$bBlock = $gdRaw.Substring($bStart, $bEnd - $bStart + 2)
$gMatches = [regex]::Matches($bBlock, 'id:\s*"([^"]+)"[\s\S]*?steps:\s*\[([\s\S]*?)\]\s*\}')
$sampleStepsTotal = 0
foreach ($gm in $gMatches) {
    $gid = $gm.Groups[1].Value
    foreach ($sm in [regex]::Matches($gm.Groups[2].Value, '\{\s*row_ID:\s*"([^"]+)"([^\}]*)\}')) {
        $sampleStepsTotal++
        $rid = $sm.Groups[1].Value
        if (-not $rowMap.ContainsKey($rid)) { [void]$issues.Add("[SAMPLE GUIDE] $gid missing row_ID $rid"); continue }
        $row = $rowMap[$rid]
        if ($gid -eq 'sample_f2p_heroic_1_20' -and $row['adventure_Pack'] -ne 'Free to Play') {
            [void]$issues.Add("[SAMPLE F2P] $rid is '$($row['adventure_Pack'])'")
        }
        if ($sm.Groups[2].Value -match 'difficulty:\s*"([^"]+)"') {
            $diff = $Matches[1]
            if ($diff -match '^R\d+$' -and $row['adventure_Type'] -eq 'Reaper Unavailable') {
                [void]$issues.Add("[SAMPLE DIFF] $gid -> $rid uses $diff on Reaper Unavailable")
            }
        }
    }
}

# 10. Compiled C# Map Manifest, Chunk, Graph, Image, Orphan & Copy-Leak Validator (~15x faster than PS loops!)
$leakPattern = '(?i)\.dat\b|EnvCell|Havok|DBPC|Quest_LengthMins|Randomize\s*=\s*0|Puzzle_Randomize|FloorPuzzle_|rot overrides|Auto-Linkless|Scripts/|Scripts\\|\.ps1\b|0x(?:70|78|79|80|41|47|25|23|28|34|0E|1000)[0-9a-f]{4,6}|client_(?:gamelogic|general|cell|map|surface|highres|mesh|local_English)'
$rawTagPattern = '(?i)\[(?:e|en|n|m|f|p|pl|mn|fn|nf|vnf|mp|fp|np)\]'

if (-not ('DdoMapVerifierFast' -as [type])) {
    Add-Type -ReferencedAssemblies 'System.Web.Extensions' -TypeDefinition @'
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

public class MapVerifySummary {
    public int HubManCount;
    public int QuestManCount;
    public int MapImgChecked;
    public int QuestGraphsChecked;
    public List<string> Issues = new List<string>();
    public HashSet<string> ValidHubKeys = new HashSet<string>(StringComparer.Ordinal);
}

public static class DdoMapVerifierFast {
    static bool HasBom(string path) {
        using (var fs = File.OpenRead(path)) {
            if (fs.Length < 3) return false;
            byte[] b = new byte[3];
            fs.Read(b, 0, 3);
            return b[0] == 0xEF && b[1] == 0xBB && b[2] == 0xBF;
        }
    }

    static string GetStr(IDictionary d, string k) {
        if (d == null || !d.Contains(k) || d[k] == null) return "";
        return d[k].ToString();
    }

    static bool GetBool(IDictionary d, string k, bool defVal) {
        if (d == null || !d.Contains(k) || d[k] == null) return defVal;
        if (d[k] is bool) return (bool)d[k];
        bool b; return bool.TryParse(d[k].ToString(), out b) ? b : defVal;
    }

    static int GetInt(object o) {
        if (o == null) return 0;
        if (o is int) return (int)o;
        return Convert.ToInt32(o);
    }

    static void CheckText(string val, string ctx, Regex rxLeak, Regex rxRaw, List<string> issues) {
        if (string.IsNullOrEmpty(val)) return;
        if (rxLeak.IsMatch(val)) issues.Add("[UI COPY LEAK] " + ctx + " -> " + val);
        if (rxRaw.IsMatch(val)) issues.Add("[RAW LOC TAG] " + ctx + " -> " + val);
    }

    static bool ImageExists(string relPath, string root, HashSet<string> hubImgsOnDisk, HashSet<string> questImgsOnDisk) {
        if (string.IsNullOrEmpty(relPath)) return true;
        string norm = relPath.Replace('\\', '/');
        if (norm.StartsWith("Images/Maps/", StringComparison.OrdinalIgnoreCase)) {
            string leaf = norm.Substring("Images/Maps/".Length);
            if (leaf.IndexOf('/') < 0) return hubImgsOnDisk.Contains(leaf);
        } else if (norm.StartsWith("Images/Quest_Maps/", StringComparison.OrdinalIgnoreCase)) {
            string leaf = norm.Substring("Images/Quest_Maps/".Length);
            if (leaf.IndexOf('/') < 0) return questImgsOnDisk.Contains(leaf);
        }
        return File.Exists(Path.Combine(root, relPath.Replace('/', '\\')));
    }

    public static MapVerifySummary Run(string root, string leakPat, string rawPat) {
        var res = new MapVerifySummary();
        var rxLeak = new Regex(leakPat, RegexOptions.Compiled);
        var rxRaw  = new Regex(rawPat, RegexOptions.Compiled);
        var ser = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };

        var validArchetypes = new HashSet<string>(new[] { "boss_kill","sequential_chain","parallel_trials","item_retrieval","slayer_quota","wave_arena","escort","explore_only" });
        var validConfidences = new HashSet<string>(new[] { "verified","objective_guided","explore_only" });

        // Pre-scan image and chunk directories ONCE (avoids 2,100+ Test-Path syscalls!)
        var hubImgsOnDisk   = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var questImgsOnDisk = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var hubChunksOnDisk = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var qChunksOnDisk   = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        string hubImgsDir = Path.Combine(root, @"Images\Maps");
        if (Directory.Exists(hubImgsDir)) foreach (var f in Directory.GetFiles(hubImgsDir)) hubImgsOnDisk.Add(Path.GetFileName(f));
        string qImgsDir = Path.Combine(root, @"Images\Quest_Maps");
        if (Directory.Exists(qImgsDir)) foreach (var f in Directory.GetFiles(qImgsDir)) questImgsOnDisk.Add(Path.GetFileName(f));
        string hubChunksDir = Path.Combine(root, @"JavaScript\Map_Data\hubs");
        if (Directory.Exists(hubChunksDir)) foreach (var f in Directory.GetFiles(hubChunksDir, "*.js")) hubChunksOnDisk.Add(Path.GetFileName(f));
        string qChunksDir = Path.Combine(root, @"JavaScript\Map_Data\quests");
        if (Directory.Exists(qChunksDir)) foreach (var f in Directory.GetFiles(qChunksDir, "*.js")) qChunksOnDisk.Add(Path.GetFileName(f));

        var refHubChunks = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var refHubImgs   = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var refQChunks   = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var refQImgs     = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var hubQuestPins = new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase);

        // --- 10a. Hub Manifest & Hub Chunks ---
        string hubManPath = Path.Combine(root, @"JavaScript\hub_Map_Manifest.js");
        if (!File.Exists(hubManPath)) { res.Issues.Add("[MISSING FILE] JavaScript/hub_Map_Manifest.js"); }
        else {
            string hmRaw = File.ReadAllText(hubManPath, Encoding.UTF8);
            int s = hmRaw.IndexOf('{'), e = hmRaw.LastIndexOf('}');
            if (s < 0 || e <= s) res.Issues.Add("[BAD JSON] JavaScript/hub_Map_Manifest.js");
            else {
                var hmObj = ser.DeserializeObject(hmRaw.Substring(s, e - s + 1)) as IDictionary;
                var hubs = (hmObj != null && hmObj.Contains("hubs")) ? hmObj["hubs"] as IDictionary : null;
                if (hubs != null) {
                    res.HubManCount = hubs.Count;
                    foreach (DictionaryEntry de in hubs) res.ValidHubKeys.Add(de.Key.ToString());
                    foreach (DictionaryEntry de in hubs) {
                        string hk = de.Key.ToString();
                        var he = de.Value as IDictionary;
                        string chRel = GetStr(he, "chunk");
                        if (!string.IsNullOrEmpty(chRel) && chRel.IndexOf('/') < 0) chRel = "JavaScript/Map_Data/hubs/" + chRel + (chRel.EndsWith(".js") ? "" : ".js");
                        string chLeaf = Path.GetFileName(chRel);
                        refHubChunks.Add(chLeaf);

                        string hImg = GetStr(he, "image");
                        if (!string.IsNullOrEmpty(hImg)) {
                            if (hImg.IndexOf('/') < 0) hImg = "Images/Maps/" + hImg;
                            refHubImgs.Add(Path.GetFileName(hImg));
                            if (!ImageExists(hImg, root, hubImgsOnDisk, questImgsOnDisk))
                                res.Issues.Add("[MISSING MANIFEST HUB IMAGE] " + hk + " -> " + hImg);
                        }

                        string chFull = Path.Combine(root, chRel.Replace('/', '\\'));
                        if (!hubChunksOnDisk.Contains(chLeaf) && !File.Exists(chFull)) {
                            res.Issues.Add("[MISSING HUB CHUNK] " + hk + " -> " + chRel); continue;
                        }
                        if (HasBom(chFull)) res.Issues.Add("[BOM] " + chRel + " has UTF-8 BOM");
                        string ct = File.ReadAllText(chFull, Encoding.UTF8);
                        int rp = ct.IndexOf("__ddoRegisterHubMapChunk(");
                        int pIdx = (rp >= 0) ? ct.IndexOf('{', rp) : -1;
                        int pEnd = ct.LastIndexOf(");");
                        if (pIdx < 0 || pEnd <= pIdx) { res.Issues.Add("[BAD HUB CHUNK] " + chRel); continue; }
                        var cObj = ser.DeserializeObject(ct.Substring(pIdx, pEnd - pIdx)) as IDictionary;
                        if (cObj == null) continue;

                        foreach (string ifld in new[] { "image", "ortho_Image" }) {
                            string iv = GetStr(cObj, ifld);
                            if (!string.IsNullOrEmpty(iv)) {
                                res.MapImgChecked++;
                                refHubImgs.Add(Path.GetFileName(iv));
                                if (!ImageExists(iv, root, hubImgsOnDisk, questImgsOnDisk))
                                    res.Issues.Add("[MISSING HUB IMAGE] " + hk + " (" + ifld + ") -> " + iv);
                            }
                        }
                        CheckText(GetStr(cObj, "attribution"), "Hub " + hk + ".attribution", rxLeak, rxRaw, res.Issues);
                        CheckText(GetStr(cObj, "label"), "Hub " + hk + ".label", rxLeak, rxRaw, res.Issues);
                        var portals = cObj.Contains("portals") ? cObj["portals"] as IList : null;
                        if (portals != null) foreach (object pto in portals) { var pt = pto as IDictionary; if (pt != null) CheckText(GetStr(pt, "label"), "Hub " + hk + " portal", rxLeak, rxRaw, res.Issues); }
                        var pois = cObj.Contains("pois") ? cObj["pois"] as IList : null;
                        if (pois != null) foreach (object poo in pois) {
                            var po = poo as IDictionary; if (po == null) continue;
                            CheckText(GetStr(po, "name"), "Hub " + hk + " poi.name", rxLeak, rxRaw, res.Issues);
                            CheckText(GetStr(po, "detail"), "Hub " + hk + " poi.detail", rxLeak, rxRaw, res.Issues);
                        }
                        var hqs = cObj.Contains("quests") ? cObj["quests"] as IList : null;
                        if (hqs != null) foreach (object hqo in hqs) {
                            var hq = hqo as IDictionary;
                            if (hq == null) continue;
                            string hqName = GetStr(hq, "name");
                            CheckText(hqName, "Hub " + hk + " quest", rxLeak, rxRaw, res.Issues);
                            string pinKey = GetStr(hq, "map_Key");
                            if (string.IsNullOrEmpty(pinKey)) pinKey = hqName;
                            if (!string.IsNullOrEmpty(pinKey)) {
                                HashSet<string> hostSet;
                                if (!hubQuestPins.TryGetValue(pinKey, out hostSet)) {
                                    hostSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                                    hubQuestPins[pinKey] = hostSet;
                                }
                                hostSet.Add(hk);
                            }
                        }
                    }
                }
            }
        }

        // --- 10b. Quest Manifest & Quest Chunks ---
        string questManPath = Path.Combine(root, @"JavaScript\quest_Map_Manifest.js");
        if (!File.Exists(questManPath)) { res.Issues.Add("[MISSING FILE] JavaScript/quest_Map_Manifest.js"); }
        else {
            string qmRaw = File.ReadAllText(questManPath, Encoding.UTF8);
            int s = qmRaw.IndexOf('{'), e = qmRaw.LastIndexOf('}');
            if (s < 0 || e <= s) res.Issues.Add("[BAD JSON] JavaScript/quest_Map_Manifest.js");
            else {
                var qmObj = ser.DeserializeObject(qmRaw.Substring(s, e - s + 1)) as IDictionary;
                var quests = (qmObj != null && qmObj.Contains("quests")) ? qmObj["quests"] as IDictionary : null;
                var aliases = (qmObj != null && qmObj.Contains("aliases")) ? qmObj["aliases"] as IDictionary : null;
                if (quests != null) {
                    res.QuestManCount = quests.Count;
                    if (aliases != null) {
                        foreach (DictionaryEntry ae in aliases) {
                            string tgt = ae.Value != null ? ae.Value.ToString() : "";
                            if (!quests.Contains(tgt)) res.Issues.Add("[BAD QUEST ALIAS] '" + ae.Key + "' -> missing '" + tgt + "'");
                        }
                    }
                    var checkedChunks = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                    foreach (DictionaryEntry qeEntry in quests) {
                        string qk = qeEntry.Key.ToString();
                        var qe = qeEntry.Value as IDictionary;
                        string chRel = GetStr(qe, "chunk");
                        if (!string.IsNullOrEmpty(chRel) && chRel.IndexOf('/') < 0) chRel = "JavaScript/Map_Data/quests/" + chRel + (chRel.EndsWith(".js") ? "" : ".js");
                        string chLeaf = Path.GetFileName(chRel);
                        refQChunks.Add(chLeaf);

                        string geomId = GetStr(qe, "geom_Id");
                        if (string.IsNullOrEmpty(geomId)) geomId = GetStr(qe, "id");
                        string qImg = GetStr(qe, "image");
                        if (string.IsNullOrEmpty(qImg) && !string.IsNullOrEmpty(geomId)) qImg = "Images/Quest_Maps/" + geomId + ".webp";
                        if (!string.IsNullOrEmpty(qImg)) {
                            refQImgs.Add(Path.GetFileName(qImg));
                            if (!ImageExists(qImg, root, hubImgsOnDisk, questImgsOnDisk))
                                res.Issues.Add("[MISSING MANIFEST QUEST IMAGE] " + qk + " -> " + qImg);
                        }
                        if (qe.Contains("floor_Images") && qe["floor_Images"] is IEnumerable) {
                            foreach (object fio in (IEnumerable)qe["floor_Images"]) {
                                string fi = fio != null ? fio.ToString() : "";
                                if (string.IsNullOrEmpty(fi)) continue;
                                refQImgs.Add(Path.GetFileName(fi));
                                if (!ImageExists(fi, root, hubImgsOnDisk, questImgsOnDisk))
                                    res.Issues.Add("[MISSING MANIFEST FLOOR IMAGE] " + qk + " -> " + fi);
                            }
                        } else if (qe.Contains("floor_Count") && qe["floor_Count"] != null && !string.IsNullOrEmpty(geomId)) {
                            int fc = GetInt(qe["floor_Count"]);
                            for (int fi = 1; fi <= fc; fi++) {
                                string fImg = "Images/Quest_Maps/" + geomId + "_f" + fi + ".webp";
                                refQImgs.Add(Path.GetFileName(fImg));
                                if (!ImageExists(fImg, root, hubImgsOnDisk, questImgsOnDisk))
                                    res.Issues.Add("[MISSING MANIFEST FLOOR IMAGE] " + qk + " -> " + fImg);
                            }
                        }
                        foreach (string hfld in new[] { "parent_Hub", "recall_Hub" }) {
                            string hv = GetStr(qe, hfld);
                            if (!string.IsNullOrEmpty(hv) && res.ValidHubKeys.Count > 0 && !res.ValidHubKeys.Contains(hv))
                                res.Issues.Add("[BAD QUEST HUB TARGET] " + qk + "." + hfld + " -> '" + hv + "' not in hub manifest");
                        }
                        string qParentHub = GetStr(qe, "parent_Hub");
                        HashSet<string> hostingHubs;
                        if (hubQuestPins.TryGetValue(qk, out hostingHubs) && hostingHubs.Count > 0 && !hostingHubs.Contains(qParentHub)) {
                            res.Issues.Add("[QUEST PARENT HUB DRIFT] " + qk + ".parent_Hub = '" + qParentHub + "', but entrance pin is hosted on [" + string.Join(", ", hostingHubs) + "]");
                        }

                        string chFull = Path.Combine(root, chRel.Replace('/', '\\'));
                        if (!qChunksOnDisk.Contains(chLeaf) && !File.Exists(chFull)) {
                            res.Issues.Add("[MISSING QUEST CHUNK] " + qk + " -> " + chRel); continue;
                        }
                        if (!checkedChunks.Add(chRel)) continue;

                        if (HasBom(chFull)) res.Issues.Add("[BOM] " + chRel + " has UTF-8 BOM");
                        string ct = File.ReadAllText(chFull, Encoding.UTF8);
                        int rp = ct.IndexOf("__ddoRegisterQuestMapChunk(");
                        int pIdx = (rp >= 0) ? ct.IndexOf('{', rp) : -1;
                        int pEnd = ct.LastIndexOf(");");
                        if (pIdx < 0 || pEnd <= pIdx) { res.Issues.Add("[BAD QUEST CHUNK] " + chRel); continue; }
                        var cObj = ser.DeserializeObject(ct.Substring(pIdx, pEnd - pIdx)) as IDictionary;
                        if (cObj == null) continue;

                        var geomCellAdj = new Dictionary<string, Dictionary<int, HashSet<int>>>();
                        var geoms = cObj.Contains("geometries") ? cObj["geometries"] as IDictionary : null;
                        if (geoms != null) {
                            foreach (DictionaryEntry ge in geoms) {
                                string gk = ge.Key.ToString();
                                var g = ge.Value as IDictionary;
                                if (g == null) continue;
                                string gImg = GetStr(g, "image");
                                if (!string.IsNullOrEmpty(gImg)) {
                                    res.MapImgChecked++;
                                    refQImgs.Add(Path.GetFileName(gImg));
                                    if (!ImageExists(gImg, root, hubImgsOnDisk, questImgsOnDisk))
                                        res.Issues.Add("[MISSING QUEST IMAGE] " + chRel + " (" + gk + ") -> " + gImg);
                                }
                                var adj = new Dictionary<int, HashSet<int>>();
                                var cellsObj = g.Contains("cells") ? g["cells"] as IList : null;
                                if (cellsObj != null) {
                                    if (cellsObj.Count <= 1) res.Issues.Add("[DEGENERATE GEOM] " + chRel + " (" + gk + ") has <=1 cell");
                                    foreach (object co in cellsObj) {
                                        int cid = 0; IEnumerable nbrs = null;
                                        var cd = co as IDictionary;
                                        if (cd != null) {
                                            cid = GetInt(cd["id"]);
                                            if (cd.Contains("nbrs")) nbrs = cd["nbrs"] as IEnumerable;
                                        } else {
                                            // Compact positional tuple: [id, u, v, x, y, z, nbrs] OR [id, u, v, z, nbrs]
                                            var ca = co as IList;
                                            if (ca != null && ca.Count >= 5) {
                                                cid = GetInt(ca[0]);
                                                nbrs = (ca.Count >= 7 ? ca[6] : ca[4]) as IEnumerable;
                                            }
                                        }
                                        HashSet<int> set;
                                        if (!adj.TryGetValue(cid, out set)) { set = new HashSet<int>(); adj[cid] = set; }
                                        if (nbrs != null) foreach (object nb in nbrs) set.Add(GetInt(nb));
                                    }
                                    // Undirected symmetry
                                    var keysSnap = new List<int>(adj.Keys);
                                    foreach (int cid in keysSnap) {
                                        foreach (int nb in new List<int>(adj[cid])) {
                                            HashSet<int> nset;
                                            if (adj.TryGetValue(nb, out nset)) nset.Add(cid);
                                        }
                                    }
                                }
                                geomCellAdj[gk] = adj;

                                if (g.Contains("navMesh")) {
                                    var nm = g["navMesh"] as IDictionary;
                                    if (nm == null) {
                                        res.Issues.Add("[BAD NAVMESH] " + chRel + " (" + gk + ") navMesh is not an object");
                                    } else {
                                        var nmPolys = nm.Contains("polys") ? nm["polys"] as IList : null;
                                        var nmEdges = nm.Contains("edges") ? nm["edges"] as IList : null;
                                        var nmLinks = nm.Contains("links") ? nm["links"] as IList : null;
                                        var nmDoors = nm.Contains("doors") ? nm["doors"] as IList : null;
                                        var nmPockets = nm.Contains("pockets") ? nm["pockets"] as IList : null;
                                        int nP = nmPolys != null ? nmPolys.Count : 0;
                                        int nD = nmDoors != null ? nmDoors.Count : 0;
                                        if (nP == 0 || nmPockets == null || nmPockets.Count == 0)
                                            res.Issues.Add("[BAD NAVMESH] " + chRel + " (" + gk + ") missing polys or pockets");
                                        if (nmEdges != null) {
                                            foreach (object eo in nmEdges) {
                                                var ea = eo as IList;
                                                if (ea == null || ea.Count < 2) { res.Issues.Add("[BAD NAVMESH] " + chRel + " (" + gk + ") malformed edge"); break; }
                                                int pa = GetInt(ea[0]), pb = GetInt(ea[1]);
                                                int di = ea.Count >= 3 ? GetInt(ea[2]) : -1;
                                                if (pa < 0 || pa >= nP || pb < 0 || pb >= nP || di >= nD) {
                                                    res.Issues.Add("[BAD NAVMESH] " + chRel + " (" + gk + ") out-of-range edge (" + pa + "," + pb + ",d=" + di + ")"); break;
                                                }
                                            }
                                        }
                                        if (nmLinks != null) {
                                            foreach (object lo in nmLinks) {
                                                var la = lo as IList;
                                                if (la == null || la.Count < 10) { res.Issues.Add("[BAD NAVMESH] " + chRel + " (" + gk + ") malformed off-mesh link"); break; }
                                                int pa = GetInt(la[0]), pb = GetInt(la[1]);
                                                if (pa < 0 || pa >= nP || pb < 0 || pb >= nP) {
                                                    res.Issues.Add("[BAD NAVMESH] " + chRel + " (" + gk + ") out-of-range off-mesh link (" + pa + "," + pb + ")"); break;
                                                }
                                            }
                                        }
                                    }
                                }

                                var floors = g.Contains("floors") ? g["floors"] as IList : null;
                                if (floors != null) {
                                    foreach (object flo in floors) {
                                        var fl = flo as IDictionary; if (fl == null) continue;
                                        CheckText(GetStr(fl, "label"), "Floor " + chRel + "/" + gk, rxLeak, rxRaw, res.Issues);
                                        string fi = GetStr(fl, "image");
                                        if (!string.IsNullOrEmpty(fi)) {
                                            res.MapImgChecked++;
                                            refQImgs.Add(Path.GetFileName(fi));
                                            if (!ImageExists(fi, root, hubImgsOnDisk, questImgsOnDisk))
                                                res.Issues.Add("[MISSING FLOOR IMAGE] " + chRel + " (" + gk + ") -> " + fi);
                                        }
                                    }
                                }
                            }
                        }

                        var cQuests = cObj.Contains("quests") ? cObj["quests"] as IDictionary : null;
                        if (cQuests != null) {
                            foreach (DictionaryEntry cqe in cQuests) {
                                string cqk = cqe.Key.ToString();
                                var cq = cqe.Value as IDictionary;
                                if (cq == null) continue;
                                res.QuestGraphsChecked++;
                                if (cq.Contains("hires_3d") && !GetBool(cq, "hires_3d", true))
                                    res.Issues.Add("[STALE LEGACY QUEST] " + chRel + " -> '" + cqk + "' has hires_3d=false");
                                CheckText(GetStr(cq, "area_Name"), "Quest " + cqk + ".area_Name", rxLeak, rxRaw, res.Issues);

                                string gKey = GetStr(cq, "geom_Ref");
                                if (string.IsNullOrEmpty(gKey)) gKey = GetStr(cq, "id");
                                Dictionary<int, HashSet<int>> gAdj = null;
                                if (!geomCellAdj.TryGetValue(gKey, out gAdj))
                                    res.Issues.Add("[MISSING GEOM REF] " + chRel + " -> '" + cqk + "' references missing geom '" + gKey + "'");

                                var tpPairs = new HashSet<long>();
                                var tpAdjQ = new Dictionary<int, List<int>>();
                                var tps = cq.Contains("teleport_Links") ? cq["teleport_Links"] as IList : null;
                                if (tps != null) {
                                    foreach (object tpo in tps) {
                                        var tp = tpo as IDictionary; if (tp == null) continue;
                                        CheckText(GetStr(tp, "label"), "Quest " + cqk + " tp", rxLeak, rxRaw, res.Issues);
                                        if (tp.Contains("from_Cell") && tp.Contains("to_Cell") && tp["from_Cell"] != null && tp["to_Cell"] != null) {
                                            int fc = GetInt(tp["from_Cell"]), tc = GetInt(tp["to_Cell"]);
                                            tpPairs.Add(((long)fc << 32) | (uint)tc);
                                            tpPairs.Add(((long)tc << 32) | (uint)fc);
                                            List<int> l1; if (!tpAdjQ.TryGetValue(fc, out l1)) { l1 = new List<int>(); tpAdjQ[fc] = l1; } l1.Add(tc);
                                            if (!GetBool(tp, "one_Way", false)) {
                                                List<int> l2; if (!tpAdjQ.TryGetValue(tc, out l2)) { l2 = new List<int>(); tpAdjQ[tc] = l2; } l2.Add(fc);
                                            }
                                        }
                                    }
                                }

                                var nodeByIdQ = new Dictionary<string, IDictionary>();
                                var startCellsQ = new List<int>();
                                var objNodesQ = new List<IDictionary>();
                                var nodes = cq.Contains("nodes") ? cq["nodes"] as IList : null;
                                if (nodes == null || nodes.Count == 0) {
                                    res.Issues.Add("[ZERO NODES QUEST] " + chRel + " -> '" + cqk + "' has 0 nodes");
                                } else {
                                    foreach (object ndo in nodes) {
                                        var nd = ndo as IDictionary; if (nd == null) continue;
                                        string nid = GetStr(nd, "id");
                                        if (!string.IsNullOrEmpty(nid)) nodeByIdQ[nid] = nd;
                                        CheckText(GetStr(nd, "label"), "Quest " + cqk + " node.label", rxLeak, rxRaw, res.Issues);
                                        CheckText(GetStr(nd, "detail"), "Quest " + cqk + " node.detail", rxLeak, rxRaw, res.Issues);
                                        CheckText(GetStr(nd, "note"), "Quest " + cqk + " node.note", rxLeak, rxRaw, res.Issues);
                                        string nt = GetStr(nd, "type");
                                        if (nd.Contains("cell") && nd["cell"] != null) {
                                            int ncid = GetInt(nd["cell"]);
                                            if (gAdj != null && gAdj.Count > 0 && !gAdj.ContainsKey(ncid))
                                                res.Issues.Add("[BAD NODE CELL] Quest '" + cqk + "' node '" + nid + "' references missing cell " + ncid);
                                            if (nt == "entrance" || nt == "start") startCellsQ.Add(ncid);
                                        }
                                        if (nt == "objective") objNodesQ.Add(nd);
                                        if (nt == "door" && gAdj != null && gAdj.Count > 0) {
                                            var ePairs = new List<IList>();
                                            var eb1 = nd.Contains("edge_Block") ? nd["edge_Block"] as IList : null;
                                            if (eb1 != null && eb1.Count == 2) ePairs.Add(eb1);
                                            var ebs = nd.Contains("edge_Blocks") ? nd["edge_Blocks"] as IList : null;
                                            if (ebs != null) foreach (object epo in ebs) { var ep = epo as IList; if (ep != null && ep.Count == 2) ePairs.Add(ep); }
                                            foreach (var ep in ePairs) {
                                                int ea = GetInt(ep[0]), eb = GetInt(ep[1]);
                                                HashSet<int> eaSet;
                                                bool okEdge = gAdj.TryGetValue(ea, out eaSet) && gAdj.ContainsKey(eb) &&
                                                              (eaSet.Contains(eb) || tpPairs.Contains(((long)ea << 32) | (uint)eb));
                                                if (!okEdge) res.Issues.Add("[BAD DOOR EDGE] Quest '" + cqk + "' door '" + nid + "' edge_Block [" + ea + "," + eb + "] not adjacent in cells");
                                            }
                                        }
                                    }

                                    var depGraph = new Dictionary<string, List<string>>();
                                    foreach (object ndo in nodes) {
                                        var nd = ndo as IDictionary; if (nd == null) continue;
                                        string nid = GetStr(nd, "id");
                                        var dList = new List<string>();
                                        foreach (string rf in new[] { "requires", "requires_Any" }) {
                                            var arr = nd.Contains(rf) ? nd[rf] as IEnumerable : null;
                                            if (arr != null) foreach (object rido in arr) {
                                                string rs = rido != null ? rido.ToString() : "";
                                                if (!nodeByIdQ.ContainsKey(rs)) res.Issues.Add("[BAD NODE REF] Quest '" + cqk + "' node '" + nid + "'." + rf + " -> missing '" + rs + "'");
                                                else dList.Add(rs);
                                            }
                                        }
                                        var unl = nd.Contains("unlocks") ? nd["unlocks"] as IEnumerable : null;
                                        if (unl != null) foreach (object uido in unl) {
                                            string us = uido != null ? uido.ToString() : "";
                                            if (!nodeByIdQ.ContainsKey(us)) res.Issues.Add("[BAD NODE REF] Quest '" + cqk + "' node '" + nid + "'.unlocks -> missing '" + us + "'");
                                        }
                                        if (dList.Count > 0) depGraph[nid] = dList;
                                    }
                                    if (depGraph.Count > 0) {
                                        var color = new Dictionary<string, int>();
                                        bool cycleFound = false;
                                        foreach (string startN in depGraph.Keys) {
                                            if (color.ContainsKey(startN)) continue;
                                            var stack = new Stack<Tuple<string, int>>();
                                            stack.Push(Tuple.Create(startN, 0));
                                            while (stack.Count > 0 && !cycleFound) {
                                                var top = stack.Pop(); string curN = top.Item1; int idxN = top.Item2;
                                                if (idxN == 0) color[curN] = 1;
                                                List<string> nbrsD;
                                                if (depGraph.TryGetValue(curN, out nbrsD) && idxN < nbrsD.Count) {
                                                    stack.Push(Tuple.Create(curN, idxN + 1));
                                                    string nxt = nbrsD[idxN];
                                                    int cNxt; color.TryGetValue(nxt, out cNxt);
                                                    if (cNxt == 1) { res.Issues.Add("[PREREQ CYCLE] Quest '" + cqk + "' has circular dependency involving '" + curN + "' -> '" + nxt + "'"); cycleFound = true; break; }
                                                    else if (cNxt == 0 && depGraph.ContainsKey(nxt)) stack.Push(Tuple.Create(nxt, 0));
                                                } else color[curN] = 2;
                                            }
                                        }
                                    }
                                    if (gAdj != null && gAdj.Count > 0 && startCellsQ.Count > 0 && objNodesQ.Count > 0) {
                                        var reachQ = new HashSet<int>();
                                        var qBfs = new Queue<int>();
                                        foreach (int scid in startCellsQ) if (gAdj.ContainsKey(scid) && reachQ.Add(scid)) qBfs.Enqueue(scid);
                                        while (qBfs.Count > 0) {
                                            int u = qBfs.Dequeue();
                                            HashSet<int> nbs;
                                            if (gAdj.TryGetValue(u, out nbs)) foreach (int nb in nbs) if (reachQ.Add(nb)) qBfs.Enqueue(nb);
                                            List<int> tns;
                                            if (tpAdjQ.TryGetValue(u, out tns)) foreach (int nb in tns) if (gAdj.ContainsKey(nb) && reachQ.Add(nb)) qBfs.Enqueue(nb);
                                        }
                                        foreach (var on in objNodesQ) {
                                            if (on.Contains("cell") && on["cell"] != null) {
                                                int oc = GetInt(on["cell"]);
                                                if (!reachQ.Contains(oc)) res.Issues.Add("[UNREACHABLE OBJ] Quest '" + cqk + "' objective '" + GetStr(on, "id") + "' (cell " + oc + ") unreachable from entrance");
                                            }
                                        }
                                    }
                                }

                                if (GetBool(cq, "curated", false))
                                    res.Issues.Add("[LEGACY CURATED] Quest '" + cqk + "' still has obsolete curated=true lock (migrate to quest_patches.json / custom_Layout)");

                                var cg = cq.Contains("completion_Graph") ? cq["completion_Graph"] as IDictionary : null;
                                if (cg != null) {
                                    string arch = GetStr(cg, "archetype"), conf = GetStr(cg, "confidence");
                                    if (!validArchetypes.Contains(arch)) res.Issues.Add("[BAD ARCHETYPE] Quest '" + cqk + "' archetype='" + arch + "'");
                                    if (!validConfidences.Contains(conf)) res.Issues.Add("[BAD CONFIDENCE] Quest '" + cqk + "' confidence='" + conf + "'");
                                    if (cg.Contains("conditions") && cg["conditions"] != null) {
                                        var cEnum = cg["conditions"] is IList
                                            ? (IList)cg["conditions"] : new object[] { cg["conditions"] };
                                        foreach (object cco in cEnum) {
                                            var cc = cco as IDictionary;
                                            if (cc == null) continue;
                                            CheckText(GetStr(cc, "label"), "Quest " + cqk + " condition", rxLeak, rxRaw, res.Issues);
                                            string cnid = GetStr(cc, "node_Id");
                                            if (!string.IsNullOrEmpty(cnid) && !nodeByIdQ.ContainsKey(cnid))
                                                res.Issues.Add("[BAD COND NODE] Quest '" + cqk + "' condition node_Id='" + cnid + "' missing from nodes");
                                        }
                                    }
                                }
                                var qOpts = cq.Contains("quest_Optionals") ? cq["quest_Optionals"] as IList : null;
                                if (qOpts != null) foreach (object qoo in qOpts) {
                                    var qo = qoo as IDictionary; if (qo == null) continue;
                                    CheckText(GetStr(qo, "title"), "Quest " + cqk + " opt.title", rxLeak, rxRaw, res.Issues);
                                    CheckText(GetStr(qo, "note"), "Quest " + cqk + " opt.note", rxLeak, rxRaw, res.Issues);
                                }
                            }
                        }
                    }
                }
            }
        }

        // --- 10c. Orphaned chunks / map images ---
        foreach (string f in hubChunksOnDisk) if (!refHubChunks.Contains(f)) res.Issues.Add("[ORPHAN HUB CHUNK] JavaScript/Map_Data/hubs/" + f);
        foreach (string f in qChunksOnDisk) if (!refQChunks.Contains(f)) res.Issues.Add("[ORPHAN QUEST CHUNK] JavaScript/Map_Data/quests/" + f);
        foreach (string f in hubImgsOnDisk) if (f.EndsWith(".webp", StringComparison.OrdinalIgnoreCase) && !refHubImgs.Contains(f)) res.Issues.Add("[ORPHAN HUB IMAGE] Images/Maps/" + f);
        foreach (string f in questImgsOnDisk) if (f.EndsWith(".webp", StringComparison.OrdinalIgnoreCase) && !refQImgs.Contains(f)) res.Issues.Add("[ORPHAN QUEST IMAGE] Images/Quest_Maps/" + f);

        return res;
    }
}
'@
}

$mv = [DdoMapVerifierFast]::Run($root, $leakPattern, $rawTagPattern)
$hubManCount = $mv.HubManCount
$questManCount = $mv.QuestManCount
$mapImgChecked = $mv.MapImgChecked
$questGraphsChecked = $mv.QuestGraphsChecked
$validHubKeys = $mv.ValidHubKeys
foreach ($mi in $mv.Issues) { [void]$issues.Add($mi) }

# Verify DDO_QUEST_SPECIAL_EXIT_RULES hub targets in quest_Interior_Maps.js (reuse cached text)
if ($codeJsText.ContainsKey('quest_Interior_Maps.js') -and $validHubKeys.Count -gt 0) {
    $qimRaw = $codeJsText['quest_Interior_Maps.js']
    $erStart = $qimRaw.IndexOf('const DDO_QUEST_SPECIAL_EXIT_RULES = {')
    $erEnd   = if ($erStart -ge 0) { $qimRaw.IndexOf("`n};", $erStart) } else { -1 }
    if ($erStart -ge 0 -and $erEnd -gt $erStart) {
        $erBlk = $qimRaw.Substring($erStart, $erEnd - $erStart + 3)
        foreach ($hm in [regex]::Matches($erBlk, '(?:door_Hub|recall_Hub|exit_Hub)\s*:\s*"([^"]+)"')) {
            $tgtH = $hm.Groups[1].Value
            if (-not $validHubKeys.Contains($tgtH)) {
                [void]$issues.Add("[BAD EXIT RULE HUB] DDO_QUEST_SPECIAL_EXIT_RULES -> '$tgtH' not in hub manifest")
            }
        }
    }
}

# Scan index.html, UI JS string literals & dat_Puzzle_Atlas notes for internal leaks (reusing cached JS text!)
if ($htmlNoComments -match $leakPattern) {
    [void]$issues.Add("[UI COPY LEAK] index.html matched '$($Matches[0])'")
}
$paPath = Join-Path $root 'JavaScript\dat_Puzzle_Atlas.js'
if (Test-Path $paPath) {
    $paRaw = [IO.File]::ReadAllText($paPath, [Text.Encoding]::UTF8)
    $paObj = $ser.DeserializeObject($paRaw.Substring($paRaw.IndexOf('{'), $paRaw.LastIndexOf('}') - $paRaw.IndexOf('{') + 1))
    if ($paObj['meta']['engineNotes'] -match $leakPattern) { [void]$issues.Add("[UI COPY LEAK] dat_Puzzle_Atlas.meta.engineNotes") }
    foreach ($pq in $paObj['quests']) {
        if ($pq['note'] -match $leakPattern) { [void]$issues.Add("[UI COPY LEAK] dat_Puzzle_Atlas '$($pq['quest'])' note -> $($pq['note'])") }
    }
}
$rxLeakCompiled = New-Object Regex($leakPattern, [System.Text.RegularExpressions.RegexOptions]::Compiled)
$rxStrLit       = New-Object Regex('"(?:[^"\\]|\\.)*"|''(?:[^''\\]|\\.)*''|`(?:[^`\\]|\\.)*`', [System.Text.RegularExpressions.RegexOptions]::Compiled)
foreach ($jf in $codeJs) {
    $txt = $codeJsText[$jf.Name]
    if (-not $rxLeakCompiled.IsMatch($txt)) { continue } # Fast path: skip line-by-line scan if file has zero potential leak matches!
    $lines = $txt -split "`r?`n"
    for ($li = 0; $li -lt $lines.Length; $li++) {
        $tr = $lines[$li].Trim()
        if ($tr.StartsWith('//') -or $tr.StartsWith('/*') -or $tr.StartsWith('*')) { continue }
        if (-not $rxLeakCompiled.IsMatch($lines[$li])) { continue }
        foreach ($qm in $rxStrLit.Matches($lines[$li])) {
            if ($rxLeakCompiled.IsMatch($qm.Value)) {
                [void]$issues.Add("[UI COPY LEAK] $($jf.Name):$($li+1) -> $($qm.Value)")
            }
        }
    }
}

Write-Host "=== DDO Quest Table Verification Summary ==="
Write-Host "  JSON_Table rows   : $($rows.Count)"
Write-Host "  item_Tooltips     : $($tt.Count) entries ($ttLeftovers raw markup leftovers)"
Write-Host "  quest_Meta        : $qmCount quest giver/entrance entries"
Write-Host "  Map Manifests     : $hubManCount hubs + $questManCount quests ($mapImgChecked verified map images, $questGraphsChecked quest graphs)"
Write-Host "  JS code modules   : $($codeJs.Count) ($($declaredFuncs.Count) functions, $($topDecls.Count) top-level decls)"
Write-Host "  HTML unique IDs   : $($htmlIdCounts.Count)"
Write-Host "  CSS braces        : $cssOpens / $cssCloses"
Write-Host "  QUEST_CHAINS      : $chainCount chains"
Write-Host "  Sample Guides     : $($gMatches.Count) guides ($sampleStepsTotal verified steps)"
Write-Host "  TOTAL ISSUES      : $($issues.Count)"
if ($issues.Count -gt 0) {
    foreach ($iss in $issues) { Write-Host "  [FAIL] $iss" }
    exit 1
}
Write-Host "ALL CHECKS PASSED (0 errors)"
