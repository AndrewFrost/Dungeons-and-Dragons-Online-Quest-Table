param(
  [string]$InputJson = '',
  [string]$TablePath = 'JavaScript/JSON_Table.js',
  [switch]$Apply,
  [switch]$ValidateOnly
)

$ErrorActionPreference = 'Stop'
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)

$VALID_ITEM_TYPES = @(
  'Named_Equipment',
  'Non_Sentient_Equipment',
  'Augment',
  'Filigree',
  'Crafting_Ingredient',
  'Consumable',
  'Creature_Companion'
)
$VALID_DROP_TABLES = @(
  'Named_Item_Drop',
  'Rare_Item_Drop',
  'Extra_Item_Drop',
  'Extra_Item_Drop_2',
  'Ingredient_Drop',
  'Ingredient_Drop_2',
  'Filigree_Drop',
  'Creature_Companion_Drop'
)

function Get-WikiParam([string]$text, [string]$name) {
  $m = [regex]::Match($text, "(?mi)^[ \t]*\|[ \t]*$([regex]::Escape($name))[ \t]*=[ \t]*([^\r\n]*)$")
  if (-not $m.Success) { return '' }
  $v = ($m.Groups[1].Value -replace '<!--.*?-->', '' -replace '\[\[(?:[^|\]]+\|)?([^\]]+)\]\]', '$1' -replace "'''?", '').Trim()
  return [System.Net.WebUtility]::HtmlDecode($v)
}

function Get-WikiLink([string]$title) {
  $slug = $title.Replace(' ', '_')
  $enc = [System.Uri]::EscapeUriString($slug).Replace("'", '%27')
  return "https://ddowiki.com/page/$enc"
}

function Get-ItemTypeFromWikitext([string]$content) {
  if ($content -match '(?i)\{\{\s*Non-food') { return 'Non_Sentient_Equipment' }
  if ($content -match '(?i)\{\{\s*Item Augment') { return 'Augment' }
  if ($content -match '(?i)\{\{\s*Filigree|\|\s*type\s*=\s*Filigree') { return 'Filigree' }
  if ($content -match '(?i)\{\{\s*Creature companion|Category:Creature companions') { return 'Creature_Companion' }
  if ($content -match '(?i)\|\s*type\s*=\s*(Potion|Scroll|Elixir|Wand|Consumable)') { return 'Consumable' }
  if ($content -match '(?i)\{\{\s*Crafting ingredient|Category:Crafting ingredients') { return 'Crafting_Ingredient' }
  return 'Named_Equipment'
}

function Load-Table([string]$path) {
  $fullPath = (Resolve-Path $path).Path
  $bytes = [System.IO.File]::ReadAllBytes($fullPath)
  $hasBom = ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)
  $src = [System.Text.Encoding]::UTF8.GetString($bytes)
  $marker = 'let table_Body_Array = '
  $idx = $src.IndexOf($marker)
  if ($idx -lt 0) { throw "Could not find '$marker' in $path" }
  $jsonText = $src.Substring($idx + $marker.Length).Trim()
  if ($jsonText.EndsWith(';')) { $jsonText = $jsonText.Substring(0, $jsonText.Length - 1) }
  $rows = $jsonText | ConvertFrom-Json
  return @{ FullPath = $fullPath; HasBom = $hasBom; Src = $src; MarkerEnd = ($idx + $marker.Length); Rows = $rows }
}

function Test-Table($tableInfo) {
  $rows = $tableInfo.Rows
  $errors = 0
  $warnings = 0
  $typeCounts = @{}
  $nonIntWeights = 0

  if ($tableInfo.HasBom) {
    Write-Host "ERROR: $TablePath starts with a UTF-8 BOM" -ForegroundColor Red
    $errors++
  }

  foreach ($q in $rows) {
    if (-not $q.adventure_Name -or -not $q.adventure_Tier -or $null -eq $q.level) {
      Write-Host "ERROR: Row missing name/tier/level" -ForegroundColor Red
      $errors++
      continue
    }
    $cp = $q.chest_Properties
    foreach ($it in $q.available_Items) {
      if (-not $it.item_Name -or -not $it.item_Type -or -not $it.drops_From -or -not $it.drop_Table) {
        Write-Host "ERROR: $($q.adventure_Tier) $($q.level) $($q.adventure_Name) -> missing item field on '$($it.item_Name)'" -ForegroundColor Red
        $errors++
      }
      if ($it.item_Type -notin $VALID_ITEM_TYPES) {
        Write-Host "ERROR: $($q.adventure_Tier) $($q.level) $($q.adventure_Name) -> unknown item_Type '$($it.item_Type)' on '$($it.item_Name)'" -ForegroundColor Red
        $errors++
      } else {
        $typeCounts[$it.item_Type] = ($typeCounts[$it.item_Type] -as [int]) + 1
      }
      foreach ($dt in $it.drop_Table) {
        if ($dt -notin $VALID_DROP_TABLES) {
          Write-Host "ERROR: $($q.adventure_Tier) $($q.level) $($q.adventure_Name) -> unknown drop_Table '$dt' on '$($it.item_Name)'" -ForegroundColor Red
          $errors++
        }
      }
      $tableToSuffix = @{
        'Named_Item_Drop'         = '_Named_Item_Chance'
        'Rare_Item_Drop'          = '_Rare_Item_Upgrade_Chance'
        'Extra_Item_Drop'         = '_Extra_Item_Chance'
        'Extra_Item_Drop_2'       = '_Extra_Item_2_Chance'
        'Ingredient_Drop'         = '_Ingredient_Chance'
        'Ingredient_Drop_2'       = '_Ingredient_2_Chance'
        'Filigree_Drop'           = '_Filigree_Chance'
        'Creature_Companion_Drop' = '_Creature_Companion_Chance'
      }
      foreach ($df in $it.drops_From) {
        if ($df -eq 'End_Reward_Selection') {
          if (-not $cp -or -not ($cp.PSObject.Properties.Name -contains 'end_Reward_Item_Chance')) {
            Write-Host "ERROR: $($q.adventure_Tier) $($q.level) $($q.adventure_Name) -> missing chest_Properties.end_Reward_Item_Chance" -ForegroundColor Red
            $errors++
          }
        } else {
          foreach ($dt in $it.drop_Table) {
            $suf = $tableToSuffix[$dt]
            if ($suf -and (-not $cp -or -not ($cp.PSObject.Properties.Name -contains "${df}${suf}"))) {
              Write-Host "ERROR: $($q.adventure_Tier) $($q.level) $($q.adventure_Name) -> missing chest_Properties.${df}${suf}" -ForegroundColor Red
              $errors++
            }
          }
        }
        if ($df -match '^Optional(\d+)$') {
          $oi = [int]$Matches[1]
          if ($oi -lt 0 -or $oi -ge $q.optional_Objectives.Count) {
            Write-Host "ERROR: $($q.adventure_Tier) $($q.level) $($q.adventure_Name) -> out-of-bounds '$df' (optional_Objectives count=$($q.optional_Objectives.Count))" -ForegroundColor Red
            $errors++
          }
        }
      }
      if ($null -eq $it.drop_Table_Weight -or [double]$it.drop_Table_Weight -le 0) {
        Write-Host "ERROR: $($q.adventure_Tier) $($q.level) $($q.adventure_Name) -> invalid drop_Table_Weight '$($it.drop_Table_Weight)' on '$($it.item_Name)'" -ForegroundColor Red
        $errors++
      } elseif ([double]$it.drop_Table_Weight -ne [Math]::Floor([double]$it.drop_Table_Weight)) {
        $nonIntWeights++
      }
    }
  }

  Write-Host "=== Validation Summary ==="
  Write-Host "Rows: $($rows.Count) | Errors: $errors | Non-integer weights: $nonIntWeights"
  $typeCounts.GetEnumerator() | Sort-Object Name | ForEach-Object { Write-Host ("  {0}: {1}" -f $_.Key, $_.Value) }
  if ($errors -gt 0) { exit 1 }
}

$table = Load-Table $TablePath
Test-Table $table
if ($ValidateOnly -or -not $InputJson) { exit 0 }

if (-not (Test-Path $InputJson)) { throw "InputJson not found: $InputJson" }
$raw = Get-Content -Raw -Encoding UTF8 $InputJson | ConvertFrom-Json
$pages = if ($raw.query) { $raw.query.pages } else { $raw.pages }
$redirs = if ($raw.query) { $raw.query.redirects } else { $raw.redirects }

$existingKeys = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
$existingByKey = @{}
$existingByLink = @{}
$existingPacks = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
$existingSagas = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
foreach ($r in $table.Rows) {
  $k = "$($r.adventure_Tier)|$($r.adventure_Name)"
  [void]$existingKeys.Add($k)
  $existingByKey[$k] = $r
  if ($r.adventure_Link) {
    $normLink = [System.Uri]::UnescapeDataString(($r.adventure_Link -replace '^https://ddowiki\.com/page/', '')).Replace('_', ' ')
    $existingByLink["$($r.adventure_Tier)|$normLink"] = $r
  }
  if ($r.adventure_Pack) { [void]$existingPacks.Add($r.adventure_Pack) }
  if ($r.saga_Contribution -and $r.saga_Contribution -ne '-') {
    foreach ($s in ($r.saga_Contribution -split ',\s*')) {
      [void]$existingSagas.Add($s)
      [void]$existingSagas.Add(($s -replace '\s*\((Heroic|Epic|Legendary)\)\s*$', ''))
    }
  }
}

$questPages = @()
$itemPages = @{}
foreach ($p in $pages) {
  $c = if ($p.content) { $p.content } elseif ($p.revisions) { $p.revisions[0].slots.main.content } else { '' }
  if (-not $c) { continue }
  if ($p.title -like 'Item:*') {
    $itemPages[$p.title] = $c
  } elseif ($c -match '\{\{\s*Quest\b') {
    $questPages += [pscustomobject]@{ title = $p.title; content = $c }
  } else {
    $itemPages[$p.title] = $c
  }
}

Write-Host ""
Write-Host "=== Wiki Update Report ($InputJson) ==="
Write-Host "Quest pages found: $($questPages.Count) | Item pages found: $($itemPages.Count)"

$newPacks = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
$newSagas = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
$newRowsJson = @()

foreach ($qp in $questPages) {
  $c = $qp.content
  $name = Get-WikiParam $c 'name'
  if (-not $name) { $name = $qp.title }
  $heroicLv = Get-WikiParam $c 'level'
  $epicLv = Get-WikiParam $c 'epic'
  $legLv = Get-WikiParam $c 'legendary'
  $pack = Get-WikiParam $c 'adpack'
  if (-not $pack) { $pack = 'Free to Play' }
  $patron = Get-WikiParam $c 'patron'
  $saga = Get-WikiParam $c 'saga1'
  $duration = Get-WikiParam $c 'duration'
  $loc = Get-WikiParam $c 'entrance'
  $favor = Get-WikiParam $c 'favor'
  $normXp = Get-WikiParam $c 'elite'
  if (-not ($normXp -match '^\d+$')) { $normXp = Get-WikiParam $c 'normal' }
  $lNormXp = Get-WikiParam $c 'lelite'
  if (-not ($lNormXp -match '^\d+$')) { $lNormXp = Get-WikiParam $c 'lnormal' }
  $eNormXp = Get-WikiParam $c 'eelite'
  if (-not ($eNormXp -match '^\d+$')) { $eNormXp = Get-WikiParam $c 'enormal' }
  $raid = Get-WikiParam $c 'raid'
  $unique = Get-WikiParam $c 'unique'
  $chestTxt = if ($c -match '(?ms)^\s*\|\s*chest\s*=\s*(.*?)(?=^\s*\|\s*[a-zA-Z0-9_ ]+\s*=|^\s*\}\}|\z)') { $Matches[1].Trim() } else { '' }

  if (-not $existingPacks.Contains($pack)) { [void]$newPacks.Add($pack) }
  if ($saga -and -not $existingSagas.Contains($saga)) { [void]$newSagas.Add($saga) }

  $tiers = @()
  if ($heroicLv -match '^\d+$') { $tiers += @{ tier='Heroic'; lv=[int]$heroicLv; xp=$(if ($normXp -match '^\d+$') { [int]$normXp } else { 0 }) } }
  if ($epicLv -match '^\d+$') { $tiers += @{ tier='Epic'; lv=[int]$epicLv; xp=$(if ($eNormXp -match '^\d+$') { [int]$eNormXp } else { 0 }) } }
  if ($legLv -match '^\d+$') { $tiers += @{ tier='Legendary'; lv=[int]$legLv; xp=$(if ($lNormXp -match '^\d+$') { [int]$lNormXp } else { 0 }) } }
  $availTiers = ($tiers | ForEach-Object { $_.tier }) -join ', '

  $opts = @()
  for ($n = 1; $n -le 20; $n++) {
    $ot = Get-WikiParam $c "optional_$n"
    $op = Get-WikiParam $c "opt_percent_$n"
    if ($ot) {
      $val = if ($op -match '^\d+(\.\d+)?$') { [Math]::Round(([double]$op / 100.0), 4) } else { 0 }
      $opts += [ordered]@{ title=$ot; value=$val; experience=0; included=$false }
    }
  }

  foreach ($t in $tiers) {
    $key = "$($t.tier)|$name"
    $linkKey = "$($t.tier)|$($qp.title)"
    $ex = if ($existingByKey.ContainsKey($key)) { $existingByKey[$key] } elseif ($existingByLink.ContainsKey($linkKey)) { $existingByLink[$linkKey] } else { $null }
    if ($null -ne $ex) {
      $diffs = @()
      if ([int]$ex.level -ne $t.lv) { $diffs += "level $($ex.level) -> $($t.lv)" }
      if ($t.xp -gt 0 -and [int]$ex.base_Experience -ne $t.xp) { $diffs += "base_XP $($ex.base_Experience) -> $($t.xp)" }
      if ($ex.available_Items.Count -eq 0 -and $unique -match '(?i)yes|true') { $diffs += "wiki unique=yes but 0 items" }
      if ($diffs.Count -gt 0) {
        Write-Host "DIFF  : $($t.tier) $($t.lv) | $name -> $($diffs -join '; ')" -ForegroundColor Yellow
      } else {
        Write-Host "MATCH : $($t.tier) $($t.lv) | $name"
      }
    } else {
      Write-Host "NEW   : $($t.tier) $($t.lv) | $name (pack=$pack, favor=$favor, xp=$($t.xp), opts=$($opts.Count), unique=$unique)" -ForegroundColor Green
      $totalFavor = if ($favor -match '^\d+$') { [int]$favor * 3 } else { 0 }
      $sagaText = if ($saga) { "$saga ($($t.tier))" } else { '-' }
      $sagaLink = if ($saga) { Get-WikiLink "$saga ($($t.tier))" } else { '' }
      $packLink = if ($pack -eq 'Free to Play') { 'https://ddowiki.com/page/Guide_to_Free_to_Play' } else { Get-WikiLink $pack }
      $advType = if ($raid -match '(?i)true|yes') { 'Raid' } else { 'Standard' }

      # Match any exported Item: pages whose |quest= equals this quest name
      $matchedItems = @()
      foreach ($kv in $itemPages.GetEnumerator()) {
        $iq = Get-WikiParam $kv.Value 'quest'
        if ($iq -ieq $name -or $iq -ieq $qp.title) {
          $iName = Get-WikiParam $kv.Value 'name'
          if (-not $iName) { $iName = ($kv.Key -replace '^Item:', '') }
          $iMlRaw = Get-WikiParam $kv.Value 'minlevel'
          $iMl = if ($iMlRaw -match '^\d+$') { [int]$iMlRaw } else { 0 }
          $iType = Get-ItemTypeFromWikitext $kv.Value
          $matchedItems += [ordered]@{
            item_Name = $iName
            item_Link = Get-WikiLink $kv.Key
            item_Minimum_Level = $iMl
            item_Type = $iType
            drops_From = @('Main_Chest')
            drop_Table = @('Named_Item_Drop')
            drop_Table_Weight = 1
          }
        }
      }

      if ($chestTxt -match '(?i)optional|secret|locked|bonus|rare') {
        Write-Host "  REVIEW: chest wording mentions special/optional chests — verify drops_From manually" -ForegroundColor Cyan
      }

      $cp = [ordered]@{}
      if ($matchedItems.Count -gt 0) {
        $cp['Main_Chest_Named_Item_Chance'] = 0.33
        $cp['Main_Chest_Extra_Item_Chance'] = 0
        $cp['Main_Chest_Rare_Item_Upgrade_Chance'] = 0
      }

      $newRowsJson += [ordered]@{
        completed = $false
        level = $t.lv
        adventure_Tier = $t.tier
        available_Adventure_Tiers = $availTiers
        adventure_Name = $name
        adventure_Link = Get-WikiLink $qp.title
        adventure_Type = $advType
        adventure_Length = $(if ($duration) { $duration } else { 'Medium' })
        location = $loc
        location_Link = ''
        adventure_Pack = $pack
        adventure_Pack_Link = $packLink
        patron = $patron
        chest_Properties = $cp
        available_Items = $matchedItems
        saga_Contribution = $sagaText
        saga_Link = $sagaLink
        saga_Experience = 0
        base_Experience = $t.xp
        experience_Modifiers = @(0, 0.2, 0.2, 0, 0.1, 0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
        optional_Objectives = $opts
        total_Experience = 0
        reaper_Experience = 0
        total_Favor = $totalFavor
        available_Favor = 0
        collectables = 0
        average_Sentient_Experience = 0
        average_Reaper_Fragments = 0
        custom_Weight = 0
        total_Weight = 0
        base_Time = [ordered]@{ Default = 10 }
        travel_Time = [ordered]@{ Default = 1 }
        total_Time = 0
        total_Weight_Over_Time = 0
        damage_Reduction_Information = '-'
        notes = '-'
      }
    }
  }
}

if ($newPacks.Count -gt 0) {
  Write-Host "`nREMINDER: New adventure pack(s) detected (re-run generate_Static_HTML.js for filters): $(($newPacks | Sort-Object) -join ', ')" -ForegroundColor Cyan
}
if ($newSagas.Count -gt 0) {
  Write-Host "REMINDER: New saga(s) detected (re-run generate_Static_HTML.js for filters): $(($newSagas | Sort-Object) -join ', ')" -ForegroundColor Cyan
}

if ($newRowsJson.Count -gt 0) {
  if ($Apply) {
    $nl = if ($table.Src.Contains("`r`n")) { "`r`n" } else { "`n" }
    $prefix = $table.Src.Substring(0, $table.MarkerEnd)
    $endIdx = $table.Src.LastIndexOf(']')
    $bodyBeforeEnd = $table.Src.Substring($table.MarkerEnd, $endIdx - $table.MarkerEnd).TrimEnd()
    $blocks = foreach ($nr in $newRowsJson) {
      $lines = @('{')
      $keys = @($nr.Keys)
      for ($ki = 0; $ki -lt $keys.Count; $ki++) {
        $prop = $keys[$ki]
        $comma = if ($ki -lt $keys.Count - 1) { ',' } else { '' }
        $v = $nr[$prop]
        if ($prop -in @('available_Items','optional_Objectives','experience_Modifiers') -and ($null -eq $v -or @($v).Count -eq 0)) {
          $valJson = '[]'
        } elseif ($prop -in @('available_Items','optional_Objectives','experience_Modifiers')) {
          $valJson = ConvertTo-Json -InputObject @($v) -Depth 6 -Compress
        } else {
          $valJson = ConvertTo-Json -InputObject $v -Depth 6 -Compress
        }
        $lines += "`t`"$prop`": $valJson$comma"
      }
      $lines += '}'
      $lines -join $nl
    }
    $newSrc = $prefix + $bodyBeforeEnd + ",$nl" + ($blocks -join ",$nl") + '];'
    [System.IO.File]::WriteAllText($table.FullPath, $newSrc, $utf8NoBom)
    Write-Host "`nAPPLIED: Appended $($newRowsJson.Count) new quest row(s) to $TablePath. Remember to add DDO Audit location IDs if applicable." -ForegroundColor Green
    $recheck = Load-Table $TablePath
    Test-Table $recheck
  } else {
    Write-Host "`nDry run complete ($($newRowsJson.Count) new row(s) ready). Re-run with -Apply to append them." -ForegroundColor Yellow
  }
}
