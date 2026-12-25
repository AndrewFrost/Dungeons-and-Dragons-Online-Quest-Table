# Idempotently adds Meridia (Non-Adventure), Seasonal/Event quests (hidden by default),
# and all 56 Wilderness Adventure Areas (Explorer, Rare, Slayer tiers) from
# wiki_exports/round2_events_mm.json into JavaScript/JSON_Table.js.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$tablePath = Join-Path $root 'JavaScript\JSON_Table.js'
$r2Path = Join-Path $root 'wiki_exports\round2_events_mm.json'

$r2 = Get-Content $r2Path -Raw | ConvertFrom-Json
$wPage = ($r2.query.pages | Where-Object { $_.title -eq 'Wilderness adventure area' }).revisions[0].slots.main.content
$wLines = $wPage -split "`r?`n"

$content = [IO.File]::ReadAllText($tablePath)
$eol = if ($content.Contains("`r`n")) { "`r`n" } else { "`n" }

# Existing pack -> link map from JSON_Table.js
$sIdx = $content.IndexOf('let table_Body_Array = ')
$existingRows = ($content.Substring($sIdx + 23).Trim().TrimEnd(';')) | ConvertFrom-Json
$packLinks = @{}
$existingIds = New-Object System.Collections.Generic.HashSet[string]
foreach ($er in $existingRows) {
    if ($er.adventure_Pack -and -not $packLinks.ContainsKey($er.adventure_Pack)) {
        $packLinks[$er.adventure_Pack] = [string]$er.adventure_Pack_Link
    }
    [void]$existingIds.Add("$($er.adventure_Tier)::$($er.adventure_Name)")
}

$packAlias = @{
    'The Borderlands'          = 'Keep on the Borderlands'
    'Isle of Dread'            = 'The Isle of Dread'
    'The Ruins of Gianthold'   = 'Ruins of Gianthold'
    'The Necropolis Part 4'    = 'The Necropolis, Part 4'
    'High Road of Shadows'     = 'The High Road of Shadows'
}

function Normalize-PackName($rawCell) {
    $clean = $rawCell -replace 'data-sort-value="[^"]*"\s*\|', ''
    $clean = $clean -replace '\{\{Cost\|[^}]+\}\}', ''
    $clean = $clean -replace "'''", ''
    $name = 'Free to Play'
    if ($clean -match '\[\[([^|\]]+\|)?([^\]]+)\]\]') {
        $name = $matches[2].Trim()
    }
    if ($packAlias.ContainsKey($name)) { $name = $packAlias[$name] }
    $link = if ($packLinks.ContainsKey($name)) { $packLinks[$name] } else { '' }
    return @{ Name = $name; Link = $link }
}

function Parse-IntClean($s) {
    $d = ($s -replace '[^0-9]', '')
    if ($d -eq '') { return 0 }
    return [int]$d
}

function Parse-SubTrackTotals($cell, $defaultLabel) {
    $res = New-Object System.Collections.ArrayList
    $clean = ($cell -replace '<br\s*/?>', "`n") -replace 'â‰ˆ|≈', ''
    $parts = ($clean -split "`n") | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' -and $_ -ne '-' -and $_ -ne '?' }
    if ($parts.Count -eq 0) { return @() }
    $labelMap = @{
        'E'  = 'Explorers'
        'G'  = 'Glyphs'
        'V'  = 'Visages'
        'EJ' = 'Elise Journals'
        'VJ' = 'Viktor Journals'
        'S'  = 'Stories'
        'R'  = 'Rares'
        'H'  = 'Hunts'
        'I'  = 'Rares'
    }
    foreach ($p in $parts) {
        if ($p -match '([0-9,]+)\s*\(([A-Za-z]+)\)') {
            $xp = Parse-IntClean $matches[1]
            $code = $matches[2]
            $lbl = if ($labelMap.ContainsKey($code)) { $labelMap[$code] } else { "$defaultLabel ($code)" }
            if ($xp -gt 0) { [void]$res.Add(@{ Title = $lbl; XP = $xp }) }
        } elseif ($p -match '([0-9,]+)') {
            $xp = Parse-IntClean $matches[1]
            if ($xp -gt 0) { [void]$res.Add(@{ Title = $defaultLabel; XP = $xp }) }
        }
    }
    return @($res)
}

function Normalize-AreaKey($rawAreaCell) {
    $c = $rawAreaCell -replace '<small>.*?</small>', ''
    $c = $c -replace '<sup>.*?</sup>', ''
    $tierHint = ''
    if ($c -match '(?i)\(heroic\)') { $tierHint = 'heroic' }
    elseif ($c -match '(?i)\(epic\)') { $tierHint = 'epic' }
    elseif ($c -match '(?i)\(legendary\)') { $tierHint = 'legendary' }
    $name = ''
    if ($c -match '\[\[([^|\]]+)(?:\|([^\]]+))?\]\]') {
        $name = if ($matches[2]) { $matches[2] } else { $matches[1] }
    }
    $name = ($name -replace '(?i)\s*\((heroic|epic|legendary|wilderness)\)', '').Trim()
    $name = ($name -replace '^The Land of Barovia$', 'Barovia')
    $name = ($name -replace '^Land of Lamordia$', 'Lamordia')
    $name = ($name -replace '^Lamordia$', 'Lamordia')
    return ($name.ToLowerInvariant() + '|' + $tierHint)
}

# Parse T2 (Slayer table) lines 233..356
$slayerBuckets = @{} # key -> list of tracks
$slayerTiers = @('10','25','50','100','200','400','750','1,500','3,000','5,000','7,500')
$buf = New-Object System.Collections.ArrayList
$t2RawRows = New-Object System.Collections.ArrayList
for ($i = 232; $i -lt 356; $i++) {
    $ln = $wLines[$i].Trim()
    if ($ln -match '^\|-') {
        if ($buf.Count -gt 0) { [void]$t2RawRows.Add(($buf -join ' || ')); $buf.Clear() }
    } elseif ($ln -match '^\|[^}]') {
        [void]$buf.Add($ln.Substring(1).Trim())
    }
}
if ($buf.Count -gt 0) { [void]$t2RawRows.Add(($buf -join ' || ')); $buf.Clear() }

foreach ($rStr in $t2RawRows) {
    $cells = ($rStr -split '\|\|') | ForEach-Object { $_.Trim() }
    if ($cells.Count -lt 12) { continue }
    $areaCell = $cells[0]
    $subTrack = ''
    if ($areaCell -match '<br\s*/?>(.+)$') {
        $tail = $matches[1].Trim()
        if ($tail -notmatch '^\[\[') { $subTrack = ($tail -replace '<[^>]+>', '').Trim() }
    }
    $key = Normalize-AreaKey $areaCell
    $milestones = New-Object System.Collections.ArrayList
    for ($t = 0; $t -lt 11; $t++) {
        $cell = $cells[1 + $t]
        if ($cell -eq '-' -or $cell -eq '?' -or $cell -eq '') { continue }
        $label = $slayerTiers[$t]
        if ($cell -match '\(([^)]+)\)') { $label = $matches[1].Trim() }
        $cleanCell = $cell -replace 'data-sort-value=[^|]+\|', ''
        $cleanCell = $cleanCell -replace '<br\s*/?>.*$', ''
        $xp = Parse-IntClean $cleanCell
        if ($xp -gt 0) {
            [void]$milestones.Add(@{ Label = $label; XP = $xp; Kills = $slayerTiers[$t] })
        }
    }
    if ($milestones.Count -gt 0) {
        if (-not $slayerBuckets.ContainsKey($key)) { $slayerBuckets[$key] = New-Object System.Collections.ArrayList }
        [void]$slayerBuckets[$key].Add(@{ SubTrack = $subTrack; Milestones = @($milestones) })
    }
}

# Parse T1 (Explorer/Rare table) lines 44..229
$t1RawRows = New-Object System.Collections.ArrayList
for ($i = 43; $i -lt 229; $i++) {
    $ln = $wLines[$i].Trim()
    if ($ln -match '^\|-') {
        if ($buf.Count -gt 0) { [void]$t1RawRows.Add(($buf -join ' || ')); $buf.Clear() }
    } elseif ($ln -match '^\|[^}]') {
        [void]$buf.Add($ln.Substring(1).Trim())
    }
}
if ($buf.Count -gt 0) { [void]$t1RawRows.Add(($buf -join ' || ')); $buf.Clear() }

function Format-RowJson($obj) {
    $sb = New-Object System.Text.StringBuilder
    [void]$sb.Append("{`n")
    $cols = @(
        'completed','level','adventure_Tier','available_Adventure_Tiers','adventure_Name','adventure_Link',
        'adventure_Type','adventure_Length','location','location_Link','adventure_Pack','adventure_Pack_Link',
        'patron','chest_Properties','available_Items','saga_Contribution','saga_Link','saga_Experience',
        'base_Experience','experience_Modifiers','optional_Objectives','total_Experience','reaper_Experience',
        'total_Favor','available_Favor','collectables','average_Sentient_Experience','average_Reaper_Fragments',
        'custom_Weight','total_Weight','base_Time','travel_Time','total_Time','total_Weight_Over_Time',
        'damage_Reduction_Information','notes'
    )
    for ($ci = 0; $ci -lt $cols.Count; $ci++) {
        $k = $cols[$ci]
        $v = $obj[$k]
        $comma = if ($ci -lt $cols.Count - 1) { ',' } else { '' }
        if ($k -eq 'chest_Properties') {
            $j = if ($v.Count -eq 0) { '{}' } else { ($v | ConvertTo-Json -Compress) }
        } elseif ($k -eq 'available_Items') {
            $j = '[]'
        } elseif ($k -eq 'experience_Modifiers') {
            $j = '[' + ($v -join ', ') + ']'
        } elseif ($k -eq 'optional_Objectives') {
            $opParts = New-Object System.Collections.ArrayList
            foreach ($o in $v) {
                $oJson = ConvertTo-Json $o -Compress
                [void]$opParts.Add($oJson)
            }
            $j = '[' + ($opParts -join ', ') + ']'
        } elseif ($k -eq 'base_Time' -or $k -eq 'travel_Time') {
            $j = ConvertTo-Json $v -Compress
        } elseif ($v -is [bool]) {
            $j = if ($v) { 'true' } else { 'false' }
        } elseif ($v -is [int] -or $v -is [double] -or $v -is [decimal]) {
            $j = [string]$v
        } else {
            $j = ConvertTo-Json ([string]$v) -Compress
        }
        [void]$sb.Append("`t`"$k`": $j$comma`n")
    }
    [void]$sb.Append("}")
    return ($sb.ToString() -replace "\r?\n", $eol)
}

$entriesToAppend = New-Object System.Collections.ArrayList
$wildernessAdded = 0

# Build tier map for available_Adventure_Tiers across wilderness areas
$wildernessTiersByName = @{}
$parsedT1 = New-Object System.Collections.ArrayList
foreach ($rStr in $t1RawRows) {
    $normStr = $rStr -replace '\|\|\|', ' || '
    $cells = ($normStr -split '\|\|') | ForEach-Object { $_.Trim() }
    if ($cells.Count -lt 12) { continue }
    $areaCell = $cells[0]
    $wikiSlug = ''; $dispName = ''
    if ($areaCell -match '\[\[([^|\]]+)(?:\|([^\]]+))?\]\]') {
        $wikiSlug = $matches[1].Trim()
        $dispName = if ($matches[2]) { $matches[2].Trim() } else { $wikiSlug }
    } else { continue }
    $cleanDisp = ($dispName -replace '(?i)\s*\((heroic|epic|legendary|wilderness)\)', '').Trim()
    $levelCell = $cells[2] -replace '<sup>.*?</sup>', ''
    $lvl = 1; $lvlRange = ''
    if ($levelCell -match '(\d+)\s*\(([^)]+)\)') { $lvl = [int]$matches[1]; $lvlRange = $matches[2].Trim() }
    elseif ($levelCell -match '(\d+)') { $lvl = [int]$matches[1] }

    $tier = if ($areaCell -match '(?i)\(legendary\)' -or $lvl -ge 30) { 'Legendary' }
            elseif ($areaCell -match '(?i)\(epic\)' -or $lvl -ge 21) { 'Epic' }
            else { 'Heroic' }

    $advName = "$cleanDisp (Wilderness)"
    if (-not $wildernessTiersByName.ContainsKey($advName)) { $wildernessTiersByName[$advName] = New-Object System.Collections.ArrayList }
    if ($wildernessTiersByName[$advName] -notcontains $tier) { [void]$wildernessTiersByName[$advName].Add($tier) }

    [void]$parsedT1.Add(@{
        AreaCell  = $areaCell
        WikiSlug  = $wikiSlug
        CleanDisp = $cleanDisp
        AdvName   = $advName
        Tier      = $tier
        Level     = $lvl
        LevelRange = $lvlRange
        ExpTotalCell = $cells[6]
        RareTotalCell = $cells[10]
        PackInfo  = (Normalize-PackName $cells[11])
    })
}

foreach ($w in $parsedT1) {
    $rowId = "$($w.Tier)::$($w.AdvName)"
    if ($existingIds.Contains($rowId)) { continue }

    $opts = New-Object System.Collections.ArrayList
    $expSubs = Parse-SubTrackTotals $w.ExpTotalCell 'Explorers'
    foreach ($es in $expSubs) {
        [void]$opts.Add([ordered]@{ title = $es.Title; value = 0; flat_Experience = $es.XP; experience = 0; included = $true })
    }
    $rareSubs = Parse-SubTrackTotals $w.RareTotalCell 'Rares'
    foreach ($rs in $rareSubs) {
        [void]$opts.Add([ordered]@{ title = $rs.Title; value = 0; flat_Experience = $rs.XP; experience = 0; included = $true })
    }

    # Match slayer tracks
    $normBase = ($w.CleanDisp -replace '^The Land of Barovia$', 'Barovia' -replace '^Land of Lamordia$', 'Lamordia').ToLowerInvariant()
    $tierKey = $w.Tier.ToLowerInvariant()
    $tracks = $null
    if ($slayerBuckets.ContainsKey("$normBase|$tierKey")) { $tracks = $slayerBuckets["$normBase|$tierKey"] }
    elseif ($w.Tier -eq 'Heroic' -and $slayerBuckets.ContainsKey("$normBase|")) { $tracks = $slayerBuckets["$normBase|"] }
    elseif ($w.Tier -eq 'Epic' -and $slayerBuckets.ContainsKey("$normBase|")) { $tracks = $slayerBuckets["$normBase|"] }

    $extraNotes = New-Object System.Collections.ArrayList
    if ($w.LevelRange) { [void]$extraNotes.Add("Level range: $($w.LevelRange).") }
    if ($w.CleanDisp -eq 'The Subterrane - East') {
        $tracks = $null
        [void]$extraNotes.Add('Shares Slayer track with The Subterrane - Central.')
    } elseif ($w.CleanDisp -in @('Soami Gardens','Mount Reysalon','Eerie Forest')) {
        $tracks = $null
        [void]$extraNotes.Add("Shares Slayer track with Aussircaex's Valley (Reaver's Reach).")
    }

    if ($tracks -and $tracks.Count -gt 0) {
        # Check if multiple tracks have identical milestone XP (group cleanly) vs distinct special tracks
        $standardTracks = @($tracks | Where-Object { $_.SubTrack -notmatch 'Dragon|Slave' })
        $specialTracks  = @($tracks | Where-Object { $_.SubTrack -match 'Dragon|Slave' })

        if ($standardTracks.Count -gt 0) {
            $nStd = $standardTracks.Count
            $refTrack = $standardTracks[0]
            if ($nStd -gt 1) {
                $tNames = ($standardTracks | ForEach-Object { $_.SubTrack }) -join ', '
                [void]$extraNotes.Add("Includes $nStd parallel slayer tracks ($tNames).")
            }
            foreach ($ms in $refTrack.Milestones) {
                $lbl = if ($nStd -gt 1) { "Slayer $($ms.Label) (x$nStd)" } else { "Slayer $($ms.Label)" }
                $inc = ($ms.Kills -in @('10','25','50','100'))
                [void]$opts.Add([ordered]@{ title = $lbl; value = 0; flat_Experience = ($ms.XP * $nStd); experience = 0; included = $inc })
            }
        }
        foreach ($st in $specialTracks) {
            foreach ($ms in $st.Milestones) {
                $lbl = "$($st.SubTrack): $($ms.Label)"
                $inc = ($ms.Kills -in @('10','25'))
                [void]$opts.Add([ordered]@{ title = $lbl; value = 0; flat_Experience = $ms.XP; experience = 0; included = $inc })
            }
        }
    } elseif ($w.CleanDisp -eq 'The Darklake') {
        [void]$extraNotes.Add('Update 81 wilderness area (Explorer/Rare/Slayer XP TBD on DDO Wiki).')
    }

    $availTiers = ($wildernessTiersByName[$w.AdvName] -join ', ')
    $wikiLink = 'https://ddowiki.com/page/' + ($w.WikiSlug -replace ' ', '_')
    $estTime = if ($w.Tier -eq 'Heroic') { 12 } elseif ($w.Tier -eq 'Epic') { 18 } else { 20 }

    $rowObj = @{
        completed = $false
        level = $w.Level
        adventure_Tier = $w.Tier
        available_Adventure_Tiers = $availTiers
        adventure_Name = $w.AdvName
        adventure_Link = $wikiLink
        adventure_Type = 'Adventure Area'
        adventure_Length = 'Long'
        location = $w.CleanDisp
        location_Link = $wikiLink
        adventure_Pack = $w.PackInfo.Name
        adventure_Pack_Link = $w.PackInfo.Link
        patron = 'None'
        chest_Properties = @{}
        available_Items = @()
        saga_Contribution = '-'
        saga_Link = ''
        saga_Experience = 0
        base_Experience = 0
        experience_Modifiers = @(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0)
        optional_Objectives = @($opts)
        total_Experience = 0
        reaper_Experience = 0
        total_Favor = 0
        available_Favor = 0
        collectables = 0
        average_Sentient_Experience = 0
        average_Reaper_Fragments = 0
        custom_Weight = 0
        total_Weight = 0
        base_Time = [ordered]@{ Default = $estTime }
        travel_Time = [ordered]@{ Default = 1 }
        total_Time = 0
        total_Weight_Over_Time = 0
        damage_Reduction_Information = '-'
        notes = if ($extraNotes.Count -gt 0) { $extraNotes -join ' ' } else { '-' }
    }
    [void]$entriesToAppend.Add((Format-RowJson $rowObj))
    [void]$existingIds.Add($rowId)
    $wildernessAdded++
}

# Add Meridia (Non-Adventure) + Seasonal/Event Quests (hidden by default via adventure_Type = 'Seasonal / Event')
$specialDefs = @(
    @{
        tier='Heroic'; avail='Heroic'; level=12; name='Meridia'; link='https://ddowiki.com/page/Meridia_(quest)'
        type='Non-Adventure'; length='Short'; loc='The Vale of Twilight'; locLink='https://ddowiki.com/page/The_Vale_of_Twilight'
        pack='The Vale of Twilight'; packLink=$packLinks['The Vale of Twilight']; baseXP=1000; baseTime=2; travelTime=1
        opts=@(); notes='Flagging quest to enter The Vale of Twilight (levels 12+). Talk to Gustavine Kyerrh in Tower of the Twelve, then Aaseamah Screven in Meridia.'
    },
    @{
        tier='Heroic'; avail='Heroic'; level=1; name='The Court of Strahd'; link='https://ddowiki.com/page/The_Court_of_Strahd_(quest)'
        type='Seasonal / Event'; length='Short'; loc='Korthos Village'; locLink='https://ddowiki.com/page/The_Court_of_Strahd'
        pack='Free to Play'; packLink=$packLinks['Free to Play']; baseXP=240; baseTime=3; travelTime=0.5
        opts=@(); notes='Temporary Update 82 event intro quest (Oct 2026 - Feb 2027). Speak to Escher in Korthos, Delera''s Graveyard, or Eveningstar.'
    },
    @{
        tier='Heroic'; avail='Heroic, Epic'; level=10; name='Anniversary Party'; link='https://ddowiki.com/page/Anniversary_Party_(20th)'
        type='Seasonal / Event'; length='Medium'; loc='House Phiarlan'; locLink='https://ddowiki.com/page/Anniversary_Party'
        pack='Free to Play'; packLink=$packLinks['Free to Play']; baseXP=2400; baseTime=6; travelTime=1
        opts=@(
            [ordered]@{ title='Defeat +Severlin'; value=0.25; experience=0; included=$false },
            [ordered]@{ title='Defeat +Cordovan'; value=0.25; experience=0; included=$false },
            [ordered]@{ title='Defeat +Steelstar'; value=0.25; experience=0; included=$false },
            [ordered]@{ title='Defeat Avatar of +Kintani'; value=0.25; experience=0; included=$false }
        )
        notes='Scalable seasonal challenge (levels 1-39): 240 XP per level (shown at level 10). Rewards Party Favors.'
    },
    @{
        tier='Epic'; avail='Heroic, Epic'; level=25; name='Anniversary Party'; link='https://ddowiki.com/page/Anniversary_Party_(20th)'
        type='Seasonal / Event'; length='Medium'; loc='House Phiarlan'; locLink='https://ddowiki.com/page/Anniversary_Party'
        pack='Free to Play'; packLink=$packLinks['Free to Play']; baseXP=6000; baseTime=6; travelTime=1
        opts=@(
            [ordered]@{ title='Defeat +Severlin'; value=0.25; experience=0; included=$false },
            [ordered]@{ title='Defeat +Cordovan'; value=0.25; experience=0; included=$false },
            [ordered]@{ title='Defeat +Steelstar'; value=0.25; experience=0; included=$false },
            [ordered]@{ title='Defeat Avatar of +Kintani'; value=0.25; experience=0; included=$false }
        )
        notes='Scalable seasonal challenge (levels 1-39): 240 XP per level (shown at level 25; up to 9,360 at level 39). Rewards Party Favors.'
    },
    @{
        tier='Heroic'; avail='Heroic, Epic'; level=10; name='Crystal Cove'; link='https://ddowiki.com/page/Crystal_Cove'
        type='Seasonal / Event'; length='Long'; loc="Smuggler's Rest"; locLink='https://ddowiki.com/page/Treasure_of_Crystal_Cove'
        pack='Free to Play'; packLink=$packLinks['Free to Play']; baseXP=2200; baseTime=20; travelTime=1
        opts=@(); notes='Seasonal 20-min fixed challenge (levels 1-41). Requires Treasure Compass; awards Green Dragonshards & Stolen Gems.'
    },
    @{
        tier='Epic'; avail='Heroic, Epic'; level=25; name='Crystal Cove'; link='https://ddowiki.com/page/Crystal_Cove'
        type='Seasonal / Event'; length='Long'; loc="Smuggler's Rest"; locLink='https://ddowiki.com/page/Treasure_of_Crystal_Cove'
        pack='Free to Play'; packLink=$packLinks['Free to Play']; baseXP=9500; baseTime=20; travelTime=1
        opts=@(); notes='Seasonal 20-min fixed challenge (levels 1-41; up to 17,760 XP). Requires Treasure Compass; awards Green Dragonshards & Stolen Gems.'
    },
    @{
        tier='Heroic'; avail='Heroic'; level=1; name='The Snowpeaks'; link='https://ddowiki.com/page/Snowpeaks_Festival'
        type='Seasonal / Event'; length='Short'; loc='The Harbor'; locLink='https://ddowiki.com/page/Snowpeaks_Festival'
        pack='Free to Play'; packLink=$packLinks['Free to Play']; baseXP=0; baseTime=2; travelTime=0.5
        opts=@(); notes='Winter Snowpeaks Festival slide challenge (requires Frozen Key). Collect up to 91 coins + end chest (3d4 Bronze, 2d4 Silver, 1d4 Gold Coins).'
    }
)

# Add all 10 active Night Revels challenges (Heroic L10 + Epic L25 representative entries)
$nrChallenges = @(
    @{ name="The Night Revels - Delera's Graveyard"; link="https://ddowiki.com/page/The_Night_Revels_-_Delera%27s_Graveyard"; hRate=100; eRate=240; ing='Darkest Chocolate & Night Revels Keys (no key required)' },
    @{ name='Eternity Unleashed'; link='https://ddowiki.com/page/Eternity_Unleashed'; hRate=130; eRate=312; ing='Spectral Dragon Scales & Chocolate' },
    @{ name='Grave Work'; link='https://ddowiki.com/page/Grave_Work'; hRate=130; eRate=312; ing='Spooky Caramel & Chocolate' },
    @{ name='Hayweird Foundry'; link='https://ddowiki.com/page/Hayweird_Foundry'; hRate=100; eRate=240; ing='Sinister Almonds & Chocolate' },
    @{ name='Getting Ahead in Lordsmarch Palace'; link='https://ddowiki.com/page/Getting_Ahead_in_Lordsmarch_Palace'; hRate=110; eRate=264; ing='Cursed Cinnamon & Chocolate' },
    @{ name="The Kobolds' Newest Ringleader"; link='https://ddowiki.com/page/The_Kobolds%27_Newest_Ringleader'; hRate=100; eRate=240; ing='Rotten Apples & Chocolate' },
    @{ name='The Snitch and the Lich'; link='https://ddowiki.com/page/The_Snitch_and_the_Lich'; hRate=110; eRate=264; ing='Sinister Almonds & Chocolate' },
    @{ name='Under New Ravagement'; link='https://ddowiki.com/page/Under_New_Ravagement'; hRate=100; eRate=240; ing='Cursed Cinnamon & Chocolate' },
    @{ name='Resurrection Chamber'; link='https://ddowiki.com/page/Resurrection_Chamber'; hRate=130; eRate=312; ing='Spooky Caramel & Chocolate' },
    @{ name='Haverdashed'; link='https://ddowiki.com/page/Haverdashed'; hRate=60; eRate=120; ing='Rotten Apples & Chocolate (very quick)' }
)

foreach ($nr in $nrChallenges) {
    $specialDefs += @{
        tier='Heroic'; avail='Heroic, Epic'; level=10; name=$nr.name; link=$nr.link
        type='Seasonal / Event'; length='Short'; loc="Delera's Graveyard"; locLink='https://ddowiki.com/page/The_Night_Revels'
        pack='Free to Play'; packLink=$packLinks['Free to Play']; baseXP=($nr.hRate * 10); baseTime=4; travelTime=0.5
        opts=@(); notes="Night Revels Halloween challenge (levels 7-41): $($nr.hRate) x LVL Heroic XP (shown at L10). Rewards: $($nr.ing)."
    }
    $specialDefs += @{
        tier='Epic'; avail='Heroic, Epic'; level=25; name=$nr.name; link=$nr.link
        type='Seasonal / Event'; length='Short'; loc="Delera's Graveyard"; locLink='https://ddowiki.com/page/The_Night_Revels'
        pack='Free to Play'; packLink=$packLinks['Free to Play']; baseXP=($nr.eRate * 25); baseTime=4; travelTime=0.5
        opts=@(); notes="Night Revels Halloween challenge (levels 7-41): $($nr.eRate) x LVL Epic XP (shown at L25). Rewards: $($nr.ing)."
    }
}

$specialAdded = 0
foreach ($sd in $specialDefs) {
    $rowId = "$($sd.tier)::$($sd.name)"
    if ($existingIds.Contains($rowId)) { continue }
    $rowObj = @{
        completed = $false
        level = $sd.level
        adventure_Tier = $sd.tier
        available_Adventure_Tiers = $sd.avail
        adventure_Name = $sd.name
        adventure_Link = $sd.link
        adventure_Type = $sd.type
        adventure_Length = $sd.length
        location = $sd.loc
        location_Link = $sd.locLink
        adventure_Pack = $sd.pack
        adventure_Pack_Link = $sd.packLink
        patron = 'None'
        chest_Properties = @{}
        available_Items = @()
        saga_Contribution = '-'
        saga_Link = ''
        saga_Experience = 0
        base_Experience = $sd.baseXP
        experience_Modifiers = @(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0)
        optional_Objectives = $sd.opts
        total_Experience = 0
        reaper_Experience = 0
        total_Favor = 0
        available_Favor = 0
        collectables = 0
        average_Sentient_Experience = 0
        average_Reaper_Fragments = 0
        custom_Weight = 0
        total_Weight = 0
        base_Time = [ordered]@{ Default = $sd.baseTime }
        travel_Time = [ordered]@{ Default = $sd.travelTime }
        total_Time = 0
        total_Weight_Over_Time = 0
        damage_Reduction_Information = '-'
        notes = $sd.notes
    }
    [void]$entriesToAppend.Add((Format-RowJson $rowObj))
    [void]$existingIds.Add($rowId)
    $specialAdded++
}

if ($entriesToAppend.Count -gt 0) {
    $closePos = $content.LastIndexOf('];')
    if ($closePos -lt 0) { throw 'Could not find closing ]; in JSON_Table.js' }
    $before = $content.Substring(0, $closePos).TrimEnd()
    $after = $content.Substring($closePos)
    $newContent = $before + ',' + $eol + ($entriesToAppend -join (',' + $eol)) + $eol + $after
    [IO.File]::WriteAllText($tablePath, $newContent, (New-Object System.Text.UTF8Encoding($false)))
}

Write-Host "Added Wilderness Areas: $wildernessAdded | Added Meridia & Seasonal/Event rows: $specialAdded | Total appended: $($entriesToAppend.Count)"
