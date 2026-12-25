# Idempotently adds The Grotto, Refugee Toll, The Threnal Arena, and updates all 14 revamped
# Temple of Elemental Evil rows (collectables + named optional/bonus chests) in JavaScript/JSON_Table.js.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$tablePath = Join-Path $root 'JavaScript\JSON_Table.js'
$content = [IO.File]::ReadAllText($tablePath)

# 1. Update revamped ToEE collectables & optional/bonus named chests surgically
$toeeConfig = @{
    'ToEE: First Level and Earth Temple' = @{
        collectables = 4
        extraChests  = [ordered]@{}
        extraDrops   = @()
    }
    'ToEE: Lower Temple Complex' = @{
        collectables = 13
        extraChests  = [ordered]@{}
        extraDrops   = @()
    }
    'Temple of Elemental Evil: Water Node' = @{
        collectables = 8
        extraChests  = [ordered]@{ 'Optional4_Named_Item_Chance' = 0.33 }
        extraDrops   = @('Optional4')
    }
    'Temple of Elemental Evil: Fire Node' = @{
        collectables = 4
        extraChests  = [ordered]@{ 'Optional4_Named_Item_Chance' = 0.33; 'Optional4_Named_Item_Chance_Approx' = $true }
        extraDrops   = @('Optional4')
    }
    'ToEE: Earth Node' = @{
        collectables = 4
        extraChests  = [ordered]@{ 'Optional4_Named_Item_Chance' = 0.33 }
        extraDrops   = @('Optional4')
    }
    'ToEE: Air Node' = @{
        collectables = 4
        extraChests  = [ordered]@{
            'Optional4_Named_Item_Chance'        = 0.33
            'Optional4_Named_Item_Chance_Approx' = $true
            'Optional5_Named_Item_Chance'        = 0.33
            'Tempest_Bonus_Chest_Named_Item_Chance'        = 0.33
            'Tempest_Bonus_Chest_Named_Item_Chance_Approx' = $true
        }
        extraDrops   = @('Optional4', 'Optional5', 'Tempest_Bonus_Chest')
    }
    'ToEE: Depths of the Temple' = @{
        collectables = 8
        extraChests  = [ordered]@{
            'Optional5_Named_Item_Chance' = 0.33
            'Optional6_Named_Item_Chance' = 0.33
        }
        extraDrops   = @('Optional5', 'Optional6')
    }
}

$updatedToee = 0
$blockPattern = '(?s)\{\r?\n\t"completed":.*?\r?\n\}'
$content = [regex]::Replace($content, $blockPattern, {
    param($m)
    $block = $m.Value
    if ($block -notmatch '"adventure_Name":\s*"([^"]+)"') { return $block }
    $advName = $matches[1]
    if (-not $toeeConfig.ContainsKey($advName)) { return $block }
    $cfg = $toeeConfig[$advName]

    # Update collectables
    $block = [regex]::Replace($block, '"collectables":\s*\d+', "`"collectables`": $($cfg.collectables)")

    # Update chest_Properties
    if ($cfg.extraChests.Count -gt 0 -and $block -match '("chest_Properties":\s*)(\{[^\r\n]*\})') {
        $cpPrefix = $matches[1]
        $cpJson = $matches[2]
        $cpObj = $cpJson | ConvertFrom-Json
        $orderedCp = [ordered]@{}
        foreach ($prop in $cpObj.PSObject.Properties) { $orderedCp[$prop.Name] = $prop.Value }
        foreach ($ek in $cfg.extraChests.Keys) { $orderedCp[$ek] = $cfg.extraChests[$ek] }
        $parts = New-Object System.Collections.ArrayList
        foreach ($k in $orderedCp.Keys) {
            $v = $orderedCp[$k]
            if ($v -is [bool]) { $vStr = if ($v) { 'true' } else { 'false' } }
            else { $vStr = [string]$v }
            [void]$parts.Add("`"$k`": $vStr")
        }
        $newCpLine = $cpPrefix + '{' + ($parts -join ', ') + '}'
        $block = [regex]::Replace($block, '"chest_Properties":\s*\{[^\r\n]*\}', [System.Text.RegularExpressions.MatchEvaluator]{ param($x) $newCpLine })
    }

    # Add extra chest drops_From to each Main_Chest item in available_Items
    if ($cfg.extraDrops.Count -gt 0) {
        $extraDropsList = $cfg.extraDrops
        $block = [regex]::Replace($block, '"drops_From":\s*\[([^\]]*)\]', {
            param($dm)
            $inner = $dm.Groups[1].Value
            $existing = New-Object System.Collections.ArrayList
            foreach ($qm in [regex]::Matches($inner, '"([^"]+)"')) {
                [void]$existing.Add($qm.Groups[1].Value)
            }
            if ($existing -contains 'Main_Chest') {
                foreach ($ed in $extraDropsList) {
                    if ($existing -notcontains $ed) { [void]$existing.Add($ed) }
                }
            }
            $joined = ($existing | ForEach-Object { "`"$_`"" }) -join ', '
            return "`"drops_From`": [$joined]"
        })
    }

    $script:updatedToee++
    return $block
})

# 2. Insert The Grotto, Refugee Toll, and The Threnal Arena if not already present
$eol = if ($content.Contains("`r`n")) { "`r`n" } else { "`n" }

$newEntries = @(
    @{
        Name = 'The Grotto'
        Json = @"
{
	"completed": false,
	"level": 1,
	"adventure_Tier": "Heroic",
	"available_Adventure_Tiers": "Heroic",
	"adventure_Name": "The Grotto",
	"adventure_Link": "https://ddowiki.com/page/The_Grotto",
	"adventure_Type": "Solo Quest",
	"adventure_Length": "Medium",
	"location": "Shipwreck Shore",
	"location_Link": "https://ddowiki.com/page/Shipwreck_Shore",
	"adventure_Pack": "Free to Play",
	"adventure_Pack_Link": "https://ddowiki.com/page/Guide_to_Free_to_Play",
	"patron": "None",
	"chest_Properties": {},
	"available_Items": [],
	"saga_Contribution": "-",
	"saga_Link": "",
	"saga_Experience": 0,
	"base_Experience": 304,
	"experience_Modifiers": [0, 0.2, 0.2, 0.25, 0.1, 0.1, 0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
	"optional_Objectives": [{"title": "Use the Rest Shrine", "value": 0, "experience": 0, "included": false}],
	"total_Experience": 0,
	"reaper_Experience": 0,
	"total_Favor": 0,
	"available_Favor": 0,
	"collectables": 0,
	"average_Sentient_Experience": 0,
	"average_Reaper_Fragments": 0,
	"custom_Weight": 0,
	"total_Weight": 0,
	"base_Time": {"Default": 4},
	"travel_Time": {"Default": 0.5},
	"total_Time": 0,
	"total_Weight_Over_Time": 0,
	"damage_Reduction_Information": "-",
	"notes": "Korthos tutorial quest. Skipping via Jeets grants 850 flat XP and starter gear."
}
"@
    },
    @{
        Name = 'Refugee Toll'
        Json = @"
{
	"completed": false,
	"level": 1,
	"adventure_Tier": "Heroic",
	"available_Adventure_Tiers": "Heroic",
	"adventure_Name": "Refugee Toll",
	"adventure_Link": "https://ddowiki.com/page/Refugee_Toll",
	"adventure_Type": "Non-Adventure",
	"adventure_Length": "Short",
	"location": "The Harbor",
	"location_Link": "https://ddowiki.com/page/The_Harbor",
	"adventure_Pack": "Free to Play",
	"adventure_Pack_Link": "https://ddowiki.com/page/Guide_to_Free_to_Play",
	"patron": "None",
	"chest_Properties": {},
	"available_Items": [],
	"saga_Contribution": "-",
	"saga_Link": "",
	"saga_Experience": 0,
	"base_Experience": 500,
	"experience_Modifiers": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
	"optional_Objectives": [],
	"total_Experience": 0,
	"reaper_Experience": 0,
	"total_Favor": 0,
	"available_Favor": 0,
	"collectables": 0,
	"average_Sentient_Experience": 0,
	"average_Reaper_Fragments": 0,
	"custom_Weight": 0,
	"total_Weight": 0,
	"base_Time": {"Default": 0.5},
	"travel_Time": {"Default": 0.5},
	"total_Time": 0,
	"total_Weight_Over_Time": 0,
	"damage_Reduction_Information": "-",
	"notes": "Available to levels 1-4 only (Harbor Guard on Lighthouse Island). Instant dialog check: Bluff 11, Diplomacy 12, Haggle 5 + 1cp, or Intimidate 10."
}
"@
    },
    @{
        Name = 'The Threnal Arena'
        Json = @"
{
	"completed": false,
	"level": 9,
	"adventure_Tier": "Heroic",
	"available_Adventure_Tiers": "Heroic",
	"adventure_Name": "The Threnal Arena",
	"adventure_Link": "https://ddowiki.com/page/The_Threnal_Arena",
	"adventure_Type": "Non-Adventure",
	"adventure_Length": "Short",
	"location": "Ruins of Threnal",
	"location_Link": "https://ddowiki.com/page/Ruins_of_Threnal",
	"adventure_Pack": "The Ruins of Threnal",
	"adventure_Pack_Link": "https://ddowiki.com/page/The_Ruins_of_Threnal",
	"patron": "None",
	"chest_Properties": {},
	"available_Items": [],
	"saga_Contribution": "-",
	"saga_Link": "",
	"saga_Experience": 0,
	"base_Experience": 1514,
	"experience_Modifiers": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
	"optional_Objectives": [],
	"total_Experience": 0,
	"reaper_Experience": 0,
	"total_Favor": 0,
	"available_Favor": 0,
	"collectables": 0,
	"average_Sentient_Experience": 0,
	"average_Reaper_Fragments": 0,
	"custom_Weight": 0,
	"total_Weight": 0,
	"base_Time": {"Default": 3},
	"travel_Time": {"Default": 1},
	"total_Time": 0,
	"total_Weight_Over_Time": 0,
	"damage_Reduction_Information": "-",
	"notes": "Bestowed by Threnal Ceremonial Blade from Secure the Area. 3 quick aberration wave challenges (448 + 505 + 561 = 1514 base XP)."
}
"@
    }
)

$addedCount = 0
$toPrepend = New-Object System.Collections.ArrayList
foreach ($entry in $newEntries) {
    $escaped = [regex]::Escape($entry.Name)
    if ($content -notmatch "`"adventure_Name`":\s*`"$escaped`"") {
        $normJson = ($entry.Json.Trim() -replace "\r?\n", $eol)
        [void]$toPrepend.Add($normJson)
        $addedCount++
    }
}

if ($toPrepend.Count -gt 0) {
    $anchor = 'let table_Body_Array = ['
    $idx = $content.IndexOf($anchor)
    if ($idx -lt 0) { throw 'Could not find table_Body_Array anchor' }
    $insertPos = $idx + $anchor.Length
    $insertBlock = ($toPrepend -join (',' + $eol)) + ',' + $eol
    $content = $content.Substring(0, $insertPos) + $insertBlock + $content.Substring($insertPos)
}

[IO.File]::WriteAllText($tablePath, $content, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Updated ToEE rows: $updatedToee | Added new rows: $addedCount"
