# One-click DDO Wiki fetcher for quests missing Base XP or Casual/Normal/Hard XP entries.
# Usage:
#   powershell -NoProfile -ExecutionPolicy Bypass -File Scripts/fetch_missing_wiki_xp.ps1
#   (Pass -DryRun to preview without modifying files, or -FromExport to apply wiki_exports/missing_xp_patch.json from the browser script offline)
param(
    [switch]$DryRun,
    [switch]$FromExport
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$tablePath = Join-Path $root 'JavaScript\JSON_Table.js'
$dxPath    = Join-Path $root 'JavaScript\difficulty_XP.js'
$outPatch  = Join-Path $root 'wiki_exports\missing_xp_patch.json'

# 1. Identify all non-wilderness rows missing DIFFICULTY_BASE_XP, with 0 XP, or with Heroic==Epic/Leg XP
$rawTable = [IO.File]::ReadAllText($tablePath, [Text.Encoding]::UTF8)
$rows = ($rawTable.Substring($rawTable.IndexOf('let table_Body_Array = ') + 23).Trim().TrimEnd(';')) | ConvertFrom-Json

$dxRaw = [IO.File]::ReadAllText($dxPath, [Text.Encoding]::UTF8)
$dxObj = ($dxRaw.Substring($dxRaw.IndexOf('const DIFFICULTY_BASE_XP = ') + 27).Trim().TrimEnd(';')) | ConvertFrom-Json

$heroicXpByName = @{}
foreach ($r in $rows) {
    if ($r.adventure_Tier -eq 'Heroic' -and $r.adventure_Type -notin @('Adventure Area','Non-Adventure','Challenge')) {
        $heroicXpByName[[string]$r.adventure_Name] = [int]$r.base_Experience
    }
}

$titleSet = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
$targetRows = New-Object System.Collections.ArrayList

# Always include the known Necropolis 4 Epic pages + Terror of the Demon Lords explicitly
foreach ($extra in @(
    'Desecrated Temple of Vol (epic)',
    "Flesh Maker's Laboratory (epic)",
    'Ghosts of Perdition (epic)',
    'Inferno of the Damned (epic)',
    'Terror of the Demon Lords'
)) { [void]$titleSet.Add($extra) }

foreach ($r in $rows) {
    if ($r.adventure_Type -in @('Adventure Area','Non-Adventure','Challenge')) { continue }
    $tier = [string]$r.adventure_Tier
    $name = [string]$r.adventure_Name
    $id   = "${tier}::${name}"
    $hasDx = ($null -ne $dxObj.PSObject.Properties[$id])
    $sameH = ($tier -ne 'Heroic' -and $heroicXpByName.ContainsKey($name) -and [int]$r.base_Experience -eq $heroicXpByName[$name] -and [int]$r.base_Experience -gt 0)
    $zeroX = ([int]$r.base_Experience -le 0)
    if (-not $hasDx -or $sameH -or $zeroX) {
        [void]$targetRows.Add($r)
        if ($r.adventure_Link -match 'ddowiki\.com/page/(.+)$') {
            $slug = [Uri]::UnescapeDataString(($matches[1] -replace '_', ' ')).Trim()
            if ($slug) { [void]$titleSet.Add($slug) }
        }
        [void]$titleSet.Add($name)
        if ($tier -eq 'Epic') { [void]$titleSet.Add("$name (epic)") }
    }
}

$allPages = New-Object System.Collections.ArrayList
$redirects = @{}

if ($FromExport) {
    if (-not (Test-Path $outPatch)) {
        throw "Export file not found: $outPatch. Run Scripts\fetch_missing_wiki_xp_browser.js in a ddowiki.com browser console and place missing_xp_patch.json in wiki_exports\."
    }
    $loaded = [IO.File]::ReadAllText($outPatch, [Text.Encoding]::UTF8) | ConvertFrom-Json
    if ($loaded.redirects) {
        foreach ($p in $loaded.redirects.PSObject.Properties) { $redirects[[string]$p.Name] = [string]$p.Value }
    }
    foreach ($pg in $loaded.pages) {
        [void]$allPages.Add([ordered]@{ title = [string]$pg.title; content = [string]$pg.content })
    }
    Write-Host ("Loaded {0} wiki pages from local export {1}." -f $allPages.Count, $outPatch)
} else {
    $titles = @($titleSet | Sort-Object)
    Write-Host ("Scanning DDO Wiki MediaWiki API for {0} page titles covering {1} target quest rows..." -f $titles.Count, $targetRows.Count)

    # 2. Fetch wikitext in polite 20-title batches via MediaWiki API
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $headers = @{ 'User-Agent' = 'DDO-Quest-Table-XP-Fetcher/1.0 (https://github.com/AndrewFrost/Dungeons-and-Dragons-Online-Quest-Table)' }
    $batchSize = 20

    for ($i = 0; $i -lt $titles.Count; $i += $batchSize) {
        $end = [Math]::Min($titles.Count - 1, $i + $batchSize - 1)
        $chunk = $titles[$i..$end]
        $joined = ($chunk | ForEach-Object { [Uri]::EscapeDataString($_) }) -join '%7C'
        $url = "https://ddowiki.com/api.php?action=query&prop=revisions&rvslots=main&rvprop=content&redirects=1&format=json&formatversion=2&titles=$joined"
        Write-Host ("  Batch {0}-{1} / {2}..." -f ($i + 1), ($end + 1), $titles.Count)
        $resp = Invoke-RestMethod -Uri $url -Headers $headers -Method Get -TimeoutSec 30
        if ($resp.query.redirects) {
            foreach ($rd in $resp.query.redirects) {
                if ($rd.from -and $rd.to) { $redirects[[string]$rd.from] = [string]$rd.to }
            }
        }
        if ($resp.query.pages) {
            foreach ($p in $resp.query.pages) {
                if ($p.missing -or -not $p.revisions) { continue }
                $content = [string]$p.revisions[0].slots.main.content
                if ($content) {
                    [void]$allPages.Add([ordered]@{ title = [string]$p.title; content = $content })
                }
            }
        }
        Start-Sleep -Milliseconds 350
    }

    # 3. Save clean export to wiki_exports/missing_xp_patch.json
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $outPatch) | Out-Null
    $exportObj = [ordered]@{
        generatedAt = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
        source      = 'ddowiki.com MediaWiki API'
        pageCount   = $allPages.Count
        redirects   = $redirects
        pages       = @($allPages)
    }
    $jsonOut = $exportObj | ConvertTo-Json -Depth 6
    [IO.File]::WriteAllText($outPatch, $jsonOut, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host ("Saved {0} wiki pages to {1}." -f $allPages.Count, $outPatch)
}

# 4. Parse Base XP (Casual / Normal / Hard / Elite) and patch missing/stale Elite Base XP in JSON_Table.js
$byTitle = @{}
$byLower = @{}
foreach ($p in $allPages) {
    $byTitle[$p.title] = $p.content
    $byLower[$p.title.ToLowerInvariant()] = $p.content
}
foreach ($rk in $redirects.Keys) {
    $to = $redirects[$rk]
    if ($byTitle.ContainsKey($to) -and -not $byTitle.ContainsKey($rk)) {
        $byTitle[$rk] = $byTitle[$to]
        $byLower[$rk.ToLowerInvariant()] = $byTitle[$to]
    }
}

$xpUpdates = @{}
Write-Host "`n=== Parsed Wiki Base XP Summary ==="
foreach ($r in $targetRows) {
    $tier = [string]$r.adventure_Tier
    $name = [string]$r.adventure_Name
    $id   = "${tier}::${name}"
    $c = $null
    if ($tier -eq 'Epic') {
        $epAlt = "$name (epic)"
        if ($byTitle.ContainsKey($epAlt)) { $c = $byTitle[$epAlt] }
        elseif ($byLower.ContainsKey($epAlt.ToLowerInvariant())) { $c = $byLower[$epAlt.ToLowerInvariant()] }
    }
    if (-not $c -and $r.adventure_Link -match 'ddowiki\.com/page/(.+)$') {
        $slug = [Uri]::UnescapeDataString(($matches[1] -replace '_', ' ')).Trim()
        if ($byTitle.ContainsKey($slug)) { $c = $byTitle[$slug] }
        elseif ($byLower.ContainsKey($slug.ToLowerInvariant())) { $c = $byLower[$slug.ToLowerInvariant()] }
    }
    if (-not $c -and $byTitle.ContainsKey($name)) { $c = $byTitle[$name] }
    if (-not $c -and $byLower.ContainsKey($name.ToLowerInvariant())) { $c = $byLower[$name.ToLowerInvariant()] }
    if (-not $c) { continue }

    $pfxList = if ($tier -eq 'Heroic') { @('') } elseif ($tier -eq 'Epic') { @('e', '') } else { @('l', 'e', '') }
    $el = $null; $hd = $null; $nm = $null; $cs = $null
    foreach ($pfx in $pfxList) {
        if ($null -eq $el -and $c -match "(?mi)^\s*\|\s*${pfx}elite\s*=\s*([0-9,]+)")  { $el = [int]($matches[1] -replace ',', '') }
        if ($null -eq $hd -and $c -match "(?mi)^\s*\|\s*${pfx}hard\s*=\s*([0-9,]+)")   { $hd = [int]($matches[1] -replace ',', '') }
        if ($null -eq $nm -and $c -match "(?mi)^\s*\|\s*${pfx}normal\s*=\s*([0-9,]+)") { $nm = [int]($matches[1] -replace ',', '') }
        if ($null -eq $cs -and $c -match "(?mi)^\s*\|\s*${pfx}casual\s*=\s*([0-9,]+)") { $cs = [int]($matches[1] -replace ',', '') }
        if ($null -ne $el -or $null -ne $nm) { break }
    }
    if ($null -ne $el -and $el -gt 0) {
        $cur = [int]$r.base_Experience
        $flag = if ($cur -ne $el) { "UPDATE ($cur -> $el)" } else { "OK ($cur)" }
        Write-Host ("  {0,-44} | C={1} N={2} H={3} E={4} | {5}" -f $id, $cs, $nm, $hd, $el, $flag)
        if ($cur -ne $el -and ($cur -le 0 -or ($tier -ne 'Heroic' -and $heroicXpByName.ContainsKey($name) -and $cur -eq $heroicXpByName[$name]))) {
            $xpUpdates[$id] = $el
        }
    }
}

if ($DryRun) {
    Write-Host ("`n[DryRun] Would update {0} Base XP entries in JSON_Table.js and rebuild difficulty_XP.js." -f $xpUpdates.Count)
    exit 0
}

if ($xpUpdates.Count -gt 0) {
    $prefixIdx = $rawTable.IndexOf('let table_Body_Array = [')
    $prefix = $rawTable.Substring(0, $prefixIdx)
    $body   = $rawTable.Substring($prefixIdx)
    $blocks = [regex]::Split($body, '(?<=\r?\n\})')
    $applied = 0
    for ($i = 0; $i -lt $blocks.Count; $i++) {
        $blk = $blocks[$i]
        $mT = [regex]::Match($blk, '"adventure_Tier"\s*:\s*"([^"]+)"')
        $mN = [regex]::Match($blk, '"adventure_Name"\s*:\s*"([^"]+)"')
        if (-not $mT.Success -or -not $mN.Success) { continue }
        $k = "$($mT.Groups[1].Value)::$([regex]::Unescape($mN.Groups[1].Value))"
        if ($xpUpdates.ContainsKey($k)) {
            $blocks[$i] = [regex]::Replace($blk, '("base_Experience"\s*:\s*)\d+', "`${1}$($xpUpdates[$k])", 1)
            $applied++
        }
    }
    [IO.File]::WriteAllText($tablePath, $prefix + ($blocks -join ''), (New-Object System.Text.UTF8Encoding($false)))
    Write-Host ("`nPatched {0} Base XP row(s) in JavaScript\JSON_Table.js." -f $applied)
}

Write-Host "`nRebuilding JavaScript\difficulty_XP.js..."
& (Join-Path $PSScriptRoot 'build_difficulty_xp.ps1')
Write-Host "`nAll done! Run Scripts/verify_project.ps1 or refresh the app to see updated XP."
