# Comprehensive repository verification script for DDO Quest Table.
# Run anytime before committing/pushing:
#   powershell -ExecutionPolicy Bypass -File Scripts\verify_project.ps1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$issues = New-Object System.Collections.ArrayList

Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 2147483647

$htmlPath = Join-Path $root 'index.html'
$cssPath  = Join-Path $root 'CSS\main.css'
$jsonPath = Join-Path $root 'JavaScript\JSON_Table.js'
$ttPath   = Join-Path $root 'JavaScript\item_Tooltips.js'
$grPath   = Join-Path $root 'JavaScript\game_Reference.js'
$gdPath   = Join-Path $root 'JavaScript\guides.js'

$html = [System.IO.File]::ReadAllText($htmlPath, [System.Text.Encoding]::UTF8)
$css  = [System.IO.File]::ReadAllText($cssPath, [System.Text.Encoding]::UTF8)
$jsFiles = Get-ChildItem (Join-Path $root 'JavaScript') -Filter '*.js' | Sort-Object Name

# 1. UTF-8 no BOM checks
$bomTargets = @((Get-Item $htmlPath), (Get-Item $cssPath)) + $jsFiles
foreach ($f in $bomTargets) {
    $b = [System.IO.File]::ReadAllBytes($f.FullName)
    if ($b.Length -ge 3 -and $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF) {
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
foreach ($tag in @('div','table','thead','tbody','select','script','button','label','span')) {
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

$loadedScripts = [regex]::Matches($html, '<script[^>]+src\s*=\s*["'']([^"'']+)["'']') | ForEach-Object { $_.Groups[1].Value }
foreach ($s in $loadedScripts) {
    if (-not (Test-Path (Join-Path $root ($s -replace '/', '\')))) {
        [void]$issues.Add("[MISSING SCRIPT] $s")
    }
}

# 5. JS code audit (delimiters, duplicate decls, DOM IDs, inline/dynamic event handlers)
$codeJs = $jsFiles | Where-Object { $_.Name -notin @('JSON_Table.js','dat_Loot_Data.js','dat_Quest_Givers.js','item_Tooltips.js','quest_Meta.js','monster_Manual.js','difficulty_XP.js','hub_Maps_3D_Data.js','tier2_Hub_Wild_Data.js','quest_Interior_Data.js','DDO_Audit_Location_ID_To_Adventure_Name_Map.js','DDO_Audit_Location_ID_To_Area_Name_Map.js','adventure_Name_To_DDO_Audit_Location_ID_Map.js') }
$declaredFuncs = New-Object 'System.Collections.Generic.HashSet[string]'
$topDecls = @{}
foreach ($jf in $codeJs) {
    $txt = [System.IO.File]::ReadAllText($jf.FullName, [System.Text.Encoding]::UTF8)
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
    $txt = [System.IO.File]::ReadAllText($jf.FullName, [System.Text.Encoding]::UTF8)
    foreach ($m in [regex]::Matches($txt, 'document\.getElementById\(\s*"([A-Za-z0-9_\-]+)"\s*\)')) {
        if (-not $createdIds.Contains($m.Groups[1].Value)) {
            [void]$issues.Add("[MISSING DOM ID] $($jf.Name) -> #$($m.Groups[1].Value)")
        }
    }
}

$builtins = @('event','this','window','document','Number','String','Boolean','Array','Math','console','setTimeout','clearTimeout','parseInt','parseFloat','confirm','alert','prompt','return','if','true','false','null','undefined')
foreach ($m in [regex]::Matches($html, '\b(?:onclick|onchange|oninput|onmouseover|onmouseout|onfocus|onblur|onkeydown|onsubmit)\s*=\s*"([^"]+)"')) {
    foreach ($fm in [regex]::Matches($m.Groups[1].Value, '(?<!\.)\b([A-Za-z_][A-Za-z0-9_]*)\s*\(')) {
        $fn = $fm.Groups[1].Value
        if ($builtins -notcontains $fn -and -not $declaredFuncs.Contains($fn)) {
            [void]$issues.Add("[MISSING HTML HANDLER] $fn()")
        }
    }
}
$jsHandlerPattern = '\b(?:onclick|onchange|oninput|onmouseover|onmouseout|onfocus|onblur|onkeydown|onsubmit)\s*=\s*\\"((?:[^\\"]|\\(?!"))*)\\"'
foreach ($jf in $codeJs) {
    $txt = [System.IO.File]::ReadAllText($jf.FullName, [System.Text.Encoding]::UTF8)
    foreach ($m in [regex]::Matches($txt, $jsHandlerPattern)) {
        foreach ($fm in [regex]::Matches($m.Groups[1].Value, '(?<!\.)\b([A-Za-z_][A-Za-z0-9_]*)\s*\(')) {
            $fn = $fm.Groups[1].Value
            if ($builtins -notcontains $fn -and -not $declaredFuncs.Contains($fn)) {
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

# 7. item_Tooltips.js JSON & 0 raw markup leftovers
$ttRaw = [System.IO.File]::ReadAllText($ttPath, [System.Text.Encoding]::UTF8)
$tt = $ser.DeserializeObject($ttRaw.Substring($ttRaw.IndexOf('{'), $ttRaw.LastIndexOf('}') - $ttRaw.IndexOf('{') + 1))
$ttLeftovers = 0
foreach ($kv in $tt.GetEnumerator()) {
    foreach ($e in $kv.Value['e']) {
        if ([string]$e -match '\{\{|\}\}|\[\[|\]\]|\|') { $ttLeftovers++ }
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

# 8. QUEST_CHAINS verbatim name verification (all chains regardless of field order)
$grRaw = [System.IO.File]::ReadAllText($grPath, [System.Text.Encoding]::UTF8)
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

# 9. Built-in sample guides verbatim row_ID, difficulty, and F2P pack verification
$gdRaw = [System.IO.File]::ReadAllText($gdPath, [System.Text.Encoding]::UTF8)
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

Write-Host "=== DDO Quest Table Verification Summary ==="
Write-Host "  JSON_Table rows   : $($rows.Count)"
Write-Host "  item_Tooltips     : $($tt.Count) entries ($ttLeftovers raw markup leftovers)"
Write-Host "  quest_Meta        : $qmCount quest giver/entrance entries"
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
