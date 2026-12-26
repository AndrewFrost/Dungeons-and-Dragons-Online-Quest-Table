# Extracts Quest Giver / Bestower / Entrance metadata into JavaScript/quest_Meta.js
# and populates the Quest Tags column (quest_Tags, col 37) in JavaScript/JSON_Table.js
# from local wiki_exports JSON files + curated high-signal DDO quest tags.
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 2147483647

function Clean-WikiText([string]$raw) {
    if (-not $raw) { return '' }
    $s = $raw
    $s = [regex]::Replace($s, '<!--[\s\S]*?-->', '')
    $s = [regex]::Replace($s, '<ref[^>]*>[\s\S]*?</ref>', '')
    $s = [regex]::Replace($s, '<br\s*/?>', ', ')
    $s = [regex]::Replace($s, '<[^>]+>', '')
    $s = [regex]::Replace($s, '\[\[[^\]\|]+\|([^\]]+)\]\]', '$1')
    $s = [regex]::Replace($s, '\[\[([^\]]+)\]\]', '$1')
    $s = [regex]::Replace($s, '\{\{[^\{\}]*\}\}', '')
    $s = $s -replace "'''?", ''
    $s = [regex]::Replace($s, '\s+', ' ').Trim()
    $s = $s.Trim(',', ';', ' ')
    return $s
}

function Parse-SingleLineField([string]$wt, [string]$field) {
    $m = [regex]::Match($wt, "(?mi)^[ \t]*\|[ \t]*$([regex]::Escape($field))[ \t]*=[ \t]*([^\r\n]*)")
    if ($m.Success) { return (Clean-WikiText $m.Groups[1].Value) }
    return ''
}

function Parse-MultiLineField([string]$wt, [string]$field) {
    $m = [regex]::Match($wt, "(?ms)^[ \t]*\|[ \t]*$([regex]::Escape($field))[ \t]*=[ \t]*(.*?)(?=\r?\n[ \t]*\|[ \t]*[a-zA-Z0-9 _\-]+[ \t]*=|\r?\n\}\})")
    if ($m.Success) { return $m.Groups[1].Value.Trim() }
    return ''
}

function Normalize-TitleKey([string]$name) {
    if (-not $name) { return '' }
    $k = $name.ToLower().Trim()
    $k = $k -replace '\s*\(quest\)$', ''
    $k = $k -replace '\s*\(epic\)$', ''
    $k = $k -replace '\s*\(legendary\)$', ''
    $k = $k -replace '[^a-z0-9]+', ' '
    return $k.Trim()
}

# Load all local wiki quest pages
$wikiFiles = @(
    'wiki_exports\master_quests.json',
    'wiki_exports\update_81_demogorgon.json',
    'wiki_exports\missing_and_special_quests.json',
    'wiki_exports\seasonal_events.json',
    'wiki_exports\round2_events_mm.json'
)

$wikiByNorm = @{}
foreach ($rel in $wikiFiles) {
    $fp = Join-Path $root $rel
    if (-not (Test-Path $fp)) { continue }
    $obj = $ser.DeserializeObject([IO.File]::ReadAllText($fp, [Text.Encoding]::UTF8))
    $pages = if ($obj -is [System.Collections.IDictionary] -and $obj.ContainsKey('pages')) {
        $obj['pages']
    } elseif ($obj -is [System.Collections.IDictionary] -and $obj.ContainsKey('query')) {
        $obj['query']['pages'].Values
    } else { @() }

    foreach ($p in $pages) {
        if (-not ($p -is [System.Collections.IDictionary])) { continue }
        $wt = [string]$p['content']
        if (-not $wt -and $p['wikitext']) { $wt = [string]$p['wikitext'] }
        if (-not $wt) { continue }
        $title = [string]$p['title']
        if (-not $title) { continue }
        $nk = Normalize-TitleKey $title
        if (-not $wikiByNorm.ContainsKey($nk)) {
            $wikiByNorm[$nk] = @{ title = $title; content = $wt }
        }
        $infName = Parse-SingleLineField $wt 'name'
        if ($infName) {
            $nk2 = Normalize-TitleKey $infName
            if ($nk2 -and -not $wikiByNorm.ContainsKey($nk2)) {
                $wikiByNorm[$nk2] = @{ title = $title; content = $wt }
            }
        }
    }
}

# Curated high-confidence tag sets (canonical quest names, case-insensitive match)
$curated = @{
    'Dual Entrance' = @(
        'Desert Caravan', 'Captive of the Hidden God', 'Into the Mists', 'Beyond the Rift'
    )
    'Tile Puzzle' = @(
        'The Shroud', 'The Legendary Shroud', 'Haunted Library', 'Monastery of the Scorpion',
        'Desecrated Temple of Vol', "The Reaver's Fate", 'The Twilight Forge', 'Through a Mirror Darkly',
        'White Plume Mountain', 'Ghost of a Chance', 'The Curse of Strahd', 'Spies in the House',
        'Tomb of the Tormented', 'The Shadow Crypt', 'The Pit', 'A Study in Sable', 'Treason',
        'The Price of Freedom', 'The Chamber of Raiyum'
    )
    'Heavy Swim' = @(
        'The Crucible', 'Let Sleeping Dust Lie', 'The Sunken Sewer', 'Hiding in Plain Sight',
        'Into the Deep', 'Stealer of Souls', 'Swim at Your Own Risk',
        'The Temple of Elemental Evil: Water Node', 'ToEE: Water Node', 'Deep Demise'
    )
    'Heavy Traps' = @(
        'The Proof is in the Poison', 'Proof is in the Poison', 'Spies in the House', 'The Pit',
        'A Cabal for One', 'Slave Pits of the Undercity', 'The Crucible', 'The House of Rusted Blades',
        'Tomb of the Blighted', 'Prove Your Worth', 'The Swiped Signet', 'The Haunted Halls of Eveningstar',
        'White Plume Mountain', "The Archons' Trial", 'Good Intentions', 'A Small Problem'
    )
    'Escort / Protect' = @(
        'Hold for Reinforcements', 'Escort the Expedition', 'The Faithful Departed', 'The Rescue',
        'Gladewatch Outpost Defense', "Protect Baudry's Interests", 'A Small Problem', 'Freshen the Air',
        'The Last Stand', 'Defend Haverdasher', 'The Devils of Shavarath', 'An Explosive Situation'
    )
    'Auto-Fail' = @(
        'Let Sleeping Dust Lie', 'The Faithful Departed', 'Hold for Reinforcements', 'The Rescue',
        'Gladewatch Outpost Defense', "In the Demon's Den", 'The Last Stand', "Protect Baudry's Interests",
        'The Tracker''s Trap', 'Stealthy Repossession'
    )
    'Stealth / No-Kill' = @(
        'Stealthy Repossession', 'Let Sleeping Dust Lie', 'Under the Cover of Darkness',
        'Shadow of a Doubt', 'A Lesson in Deception', 'Through a Mirror Darkly'
    )
    'Platforming' = @(
        'The Pit', 'Prove Your Worth', 'Spies in the House', 'The Coalescence Chamber',
        'The Crucible', 'White Plume Mountain', 'Haunted Library', 'Stealer of Souls',
        'Tomb of the Shadow King', 'The Twilight Forge', 'What Goes Up'
    )
    'Multi-Player' = @(
        'The Xorian Cipher', 'Tomb of the Burning Heart', 'Tomb of the Shadow Lord',
        'The Twilight Forge', 'The Titan Awakes', 'Ascension Chamber', 'The Mark of Death',
        'The Crucible', 'The Vault of Night', 'Plane of Night', 'Too Hot to Handle',
        'Killing Time', 'Skeletons in the Closet', 'The Curse of Strahd', "Old Baba's Hut",
        'The Dryad and the Demigod', 'Caught in the Web', 'The Fall of Truth', 'Defiler of the Just'
    )
    'Darkness' = @(
        'Rainbow in the Dark', 'The Shadow Crypt', 'Tomb of the Shadow Guard',
        'Tomb of the Shadow King', 'Tomb of the Shadow Knight', 'Tomb of the Shadow Lord',
        'The Mask of Deception'
    )
    'Often Skipped' = @(
        'The Crucible', 'The Pit', 'The Coalescence Chamber', 'Prove Your Worth',
        'Tomb of the Tormented', 'The Faithful Departed', 'Hold for Reinforcements',
        'The Proof is in the Poison', 'Proof is in the Poison', 'The Xorian Cipher',
        'Rest for the Restless', 'The Newcomers', 'Escort the Expedition', 'In Need of Supplies',
        'The Rescue', 'The Library of Threnal', 'Bring Me the Head of Ghola-Fan!',
        'Slavers of the Shrieking Mines', 'The Twilight Forge', 'The Titan Awakes',
        'Stealer of Souls', 'Let Sleeping Dust Lie', 'The Sunken Sewer', 'Hiding in Plain Sight',
        'Caverns of Korromar', 'Ghost of a Chance', 'Tomb of the Forbidden', 'Tomb of the Blighted',
        'Tomb of the Unhallowed', 'Schemes of the Enemy', 'Power Play', 'Blown to Bits',
        'Gladewatch Outpost Defense', 'Kobold Assault', 'Devil Assault', 'In the Flesh',
        'Dreams of Insanity', 'The Haunted Halls of Eveningstar', 'A Study in Sable',
        'The Price of Freedom', 'Too Hot to Handle', 'Temple of Elemental Evil Part One',
        'Temple of Elemental Evil Part Two'
    )
}

$curatedNorm = @{}
foreach ($tag in $curated.Keys) {
    $hs = New-Object 'System.Collections.Generic.HashSet[string]'
    foreach ($n in $curated[$tag]) { [void]$hs.Add((Normalize-TitleKey $n)) }
    $curatedNorm[$tag] = $hs
}

# Read JSON_Table.js
$jsonPath = Join-Path $root 'JavaScript\JSON_Table.js'
$raw = [IO.File]::ReadAllText($jsonPath, [Text.Encoding]::UTF8)

$colMarker = 'let column_Properties = ['
$arrMarker = 'let table_Body_Array = ['
$arrIdx = $raw.IndexOf($arrMarker)
if ($arrIdx -lt 0) { throw "Could not find table_Body_Array in JSON_Table.js" }

$prefix = $raw.Substring(0, $arrIdx)
$arrStart = $arrIdx + $arrMarker.Length - 1
$arrEnd = $raw.LastIndexOf(']')
$suffix = $raw.Substring($arrEnd + 1)

# Add quest_Tags column_Properties entry if not already present
if ($prefix -notmatch 'name:\s*"quest_Tags"') {
    $notesColPattern = '(?s)(\{\s*name:\s*"notes",\s*display_Name:\s*"Notes",[^\}]*\})\s*\]'
    $replacement = "`$1,`r`n{`r`n`tname: `"quest_Tags`",`r`n`tdisplay_Name: `"Tags`",`r`n`ttype: `"Alphabetical`",`r`n`tcalculated: false,`r`n`tvisible: true,`r`n`tascending: 1`r`n}`r`n]"
    $newPrefix = [regex]::Replace($prefix, $notesColPattern, $replacement, 1)
    if ($newPrefix -eq $prefix) { throw "Could not inject quest_Tags into column_Properties" }
    $prefix = $newPrefix
}

$rows = $ser.DeserializeObject($raw.Substring($arrStart, $arrEnd - $arrStart + 1))

$questMeta = New-Object 'System.Collections.Generic.SortedDictionary[string, object]'
$tagCounts = @{}
$matchedMetaCount = 0

foreach ($row in $rows) {
    $name = [string]$row['adventure_Name']
    $nk = Normalize-TitleKey $name
    $nkNoPrefix = Normalize-TitleKey ($name -replace '^(?:Legendary|Epic|Heroic)\s+', '')

    $wikiPage = $null
    if ($wikiByNorm.ContainsKey($nk)) { $wikiPage = $wikiByNorm[$nk] }
    elseif ($nkNoPrefix -and $wikiByNorm.ContainsKey($nkNoPrefix)) { $wikiPage = $wikiByNorm[$nkNoPrefix] }

    $tags = New-Object 'System.Collections.Generic.HashSet[string]'

    # Curated tags
    foreach ($tName in $curatedNorm.Keys) {
        if ($curatedNorm[$tName].Contains($nk) -or ($nkNoPrefix -and $curatedNorm[$tName].Contains($nkNoPrefix))) {
            [void]$tags.Add($tName)
        }
    }

    # Structural tags from row fields
    if ([string]$row['adventure_Length'] -eq 'Very Long') { [void]$tags.Add('Maze / Long') }
    if ([string]$row['adventure_Type'] -eq 'Challenge') { [void]$tags.Add('Timed') }

    if ($wikiPage) {
        $wt = [string]$wikiPage['content']
        $giver = Parse-SingleLineField $wt 'npc'
        $bestower = Parse-SingleLineField $wt 'bestower'
        $entrance = Parse-SingleLineField $wt 'entrance'
        $dungeon = Parse-SingleLineField $wt 'loc'
        $extreme = Parse-SingleLineField $wt 'extreme'
        $expectRaw = Parse-MultiLineField $wt 'expect'
        $trapsRaw = Parse-MultiLineField $wt 'traps'

        if (-not $questMeta.ContainsKey($name)) {
            $metaObj = @{}
            if ($giver -and $giver -notmatch '(?i)^(-|none|n/a)$') { $metaObj['g'] = $giver }
            if ($bestower -and $bestower -notmatch '(?i)^(-|none|n/a)$' -and $bestower -ne $giver) { $metaObj['b'] = $bestower }
            if ($entrance -and $entrance -notmatch '(?i)^(-|none|n/a)$') { $metaObj['e'] = $entrance }
            if ($dungeon -and $dungeon -notmatch '(?i)^(-|none|n/a)$' -and $dungeon -ne $entrance -and $dungeon -ne $name) { $metaObj['d'] = $dungeon }
            if ($metaObj.Count -gt 0) {
                $questMeta[$name] = $metaObj
                $matchedMetaCount++
            }
        }

        if ($extreme -match '(?i)^(yes|true|1)$') { [void]$tags.Add('Extreme Challenge') }

        if ($expectRaw) {
            # Strip optional-only lines before checking mandatory hazards
            $expectClean = Clean-WikiText $expectRaw
            if ($expectClean -match '(?i)tile puzzle|floor puzzle|light[- ]?up|rune wheel|valve puzzle|puzzle wheel') {
                [void]$tags.Add('Tile Puzzle')
            } elseif ($expectClean -match '(?i)\bpuzzle\b|riddle|cipher|mastermind|sudoku|memory puzzle') {
                if (-not $tags.Contains('Tile Puzzle')) { [void]$tags.Add('Puzzle') }
            }
            if ($expectClean -match '(?i)underwater|swim|submerged|water breathing') { [void]$tags.Add('Heavy Swim') }
            if ($expectClean -match '(?i)protect\s+(?:an?\s+)?npc|escort|defend\s+(?:an?\s+)?npc|must survive') { [void]$tags.Add('Escort / Protect') }
            if ($expectClean -match '(?i)quest fail|auto[- ]?fail|failure\s*\(|fails if') { [void]$tags.Add('Auto-Fail') }
            if ($expectClean -match '(?i)stealth|without being|avoid killing|no[- ]?kill|do not kill') { [void]$tags.Add('Stealth / No-Kill') }
            if ($expectClean -match '(?i)platform|air[- ]?jet|collapsible floor|jumping|jump check') { [void]$tags.Add('Platforming') }
            if ($expectClean -match '(?i)requires?\s+extra player|extra player\(s\)|simultaneously|multiple players' -and $expectClean -notmatch '(?i)optional[^\.\*]*extra player') {
                [void]$tags.Add('Multi-Player')
            }
            if ($expectClean -match '(?i)\bmaze\b|labyrinth') { [void]$tags.Add('Maze / Long') }
            if ($expectClean -match '(?i)time limit|timed\b|countdown|before time runs out') { [void]$tags.Add('Timed') }
            if ($expectClean -match '(?i)pitch[- ]?black|total darkness|\bdarkness\b') { [void]$tags.Add('Darkness') }
            if ($expectClean -match '(?i)\(\d{2,}\)\s*traps|many traps|heavy traps|random traps|deadly traps') { [void]$tags.Add('Heavy Traps') }
        }
        if ($trapsRaw) {
            $trapEntries = ([regex]::Matches($trapsRaw, '\{\{Trap\|')).Count
            if ($trapEntries -ge 5 -or $trapsRaw -match '(?i)very high number of|extremely deadly|wall of blades|gauntlet of traps|numerous.*traps') {
                [void]$tags.Add('Heavy Traps')
            }
        }
        if ($wt -match '\[\[Category:Quests with underwater combat') {
            [void]$tags.Add('Heavy Swim')
        }
    }

    # Avoid redundant Puzzle if Tile Puzzle is already tagged
    if ($tags.Contains('Tile Puzzle') -and $tags.Contains('Puzzle')) {
        [void]$tags.Remove('Puzzle')
    }

    $tagOrder = @('Extreme Challenge','Often Skipped','Dual Entrance','Tile Puzzle','Puzzle','Heavy Swim','Heavy Traps','Escort / Protect','Auto-Fail','Stealth / No-Kill','Platforming','Multi-Player','Maze / Long','Timed','Darkness')
    $orderedTags = New-Object System.Collections.ArrayList
    foreach ($t in $tagOrder) {
        if ($tags.Contains($t)) {
            [void]$orderedTags.Add($t)
            $tagCounts[$t] = [int]$tagCounts[$t] + 1
        }
    }
    $row['quest_Tags'] = $orderedTags.ToArray()
}

# Re-serialize JSON_Table.js in exact existing one-object-per-line style
$sb = New-Object System.Text.StringBuilder
[void]$sb.Append($prefix)
[void]$sb.Append("let table_Body_Array = [")
for ($i = 0; $i -lt $rows.Count; $i++) {
    $r = $rows[$i]
    if ($i -gt 0) { [void]$sb.Append(",`r`n") }
    [void]$sb.Append("{`r`n")
    $keys = @(
        'completed','level','adventure_Tier','available_Adventure_Tiers','adventure_Name','adventure_Link',
        'adventure_Type','adventure_Length','location','location_Link','adventure_Pack','adventure_Pack_Link',
        'patron','chest_Properties','available_Items','saga_Contribution','saga_Link','saga_Experience',
        'base_Experience','experience_Modifiers','optional_Objectives','total_Experience','reaper_Experience',
        'total_Favor','available_Favor','collectables','average_Sentient_Experience','average_Reaper_Fragments',
        'custom_Weight','proximity_Score','total_Weight','base_Time','travel_Time','total_Time','total_Weight_Over_Time',
        'damage_Reduction_Information','notes','quest_Tags'
    )
    $allKeys = New-Object System.Collections.ArrayList
    foreach ($k in $keys) { if ($r.ContainsKey($k)) { [void]$allKeys.Add($k) } }
    foreach ($k in $r.Keys) { if (-not $allKeys.Contains($k)) { [void]$allKeys.Add($k) } }

    for ($ki = 0; $ki -lt $allKeys.Count; $ki++) {
        $k = $allKeys[$ki]
        $comma = if ($ki -lt $allKeys.Count - 1) { ',' } else { '' }
        [void]$sb.Append("`t`"$k`": " + $ser.Serialize($r[$k]) + $comma + "`r`n")
    }
    [void]$sb.Append("}")
}
[void]$sb.Append("]")
[void]$sb.Append($suffix)
[IO.File]::WriteAllText($jsonPath, $sb.ToString(), $utf8NoBom)

# Write JavaScript/quest_Meta.js
$metaPath = Join-Path $root 'JavaScript\quest_Meta.js'
$metaJs = "/* Auto-generated Quest Giver, Bestower, Entrance & Dungeon quick-reference extracted from DDO Wiki exports */`nconst QUEST_GIVER_META = " + $ser.Serialize($questMeta) + ";`n"
[IO.File]::WriteAllText($metaPath, $metaJs, $utf8NoBom)

Write-Host "=== Quest Tags & Metadata Build Summary ==="
Write-Host "  Rows updated in JSON_Table.js : $($rows.Count)"
Write-Host "  Unique quests in quest_Meta.js: $($questMeta.Count) ($([Math]::Round((Get-Item $metaPath).Length / 1KB, 1)) KB)"
Write-Host "  Tag breakdown:"
$tagCounts.GetEnumerator() | Sort-Object Value -Descending | ForEach-Object {
    Write-Host ("    {0,-20}: {1}" -f $_.Key, $_.Value)
}
