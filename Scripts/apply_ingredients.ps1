# Idempotently adds confirmed pack-wide Crafting_Ingredient entries and Ingredient_Drop channels
# to JavaScript/JSON_Table.js based on wiki_exports/crafting_pages.json.
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$jsPath = Join-Path $repoRoot "JavaScript\JSON_Table.js"
$utf8 = [System.Text.UTF8Encoding]::new($false)

$jsText = [System.IO.File]::ReadAllText($jsPath, [System.Text.Encoding]::UTF8)
$mArr = [regex]::Match($jsText, 'let table_Body_Array = (\[[\s\S]*\]);')
if (-not $mArr.Success) { throw "Could not find table_Body_Array in JSON_Table.js" }
$rows = ConvertFrom-Json $mArr.Groups[1].Value

function Make-Ingredient {
    param([string]$name, [string]$link, [string]$note = "")
    $obj = [ordered]@{
        item_Name = $name
        item_Link = $link
        item_Minimum_Level = 1
        item_Type = "Crafting_Ingredient"
        drops_From = @("Main_Chest")
        drop_Table = @("Ingredient_Drop")
        drop_Table_Weight = 1
    }
    if ($note) { $obj["item_Note"] = $note }
    return [pscustomobject]$obj
}

$rules = @(
    @{
        Label = "Demon Sands (Epic)"
        Match = { param($r) $r.adventure_Pack -eq "Demon Sands" -and $r.adventure_Tier -eq "Epic" }
        Items = @(Make-Ingredient "Desert Sand Crystal" "https://ddowiki.com/page/Item:Desert_Sand_Crystal" "Update 50 Epic Crafting ingredient (drops in end chest)")
    },
    @{
        Label = "The Vault of Night (Epic)"
        Match = { param($r) $r.adventure_Pack -eq "The Vault of Night" -and $r.adventure_Tier -eq "Epic" }
        Items = @(Make-Ingredient "Vault Key" "https://ddowiki.com/page/Item:Vault_Key" "Update 50 Epic Crafting ingredient (drops in end chest)")
    },
    @{
        Label = "Sentinels of Stormreach (Epic)"
        Match = { param($r) $r.adventure_Pack -eq "Sentinels of Stormreach" -and $r.adventure_Tier -eq "Epic" }
        Items = @(Make-Ingredient "Medal of House Deneith" "https://ddowiki.com/page/Item:Medal_of_House_Deneith" "Update 50 Epic Crafting ingredient (drops in end chest)")
    },
    @{
        Label = "Phiarlan Carnival (Epic)"
        Match = { param($r) $r.adventure_Pack -eq "Phiarlan Carnival" -and $r.adventure_Tier -eq "Epic" }
        Items = @(Make-Ingredient "Scrap of Patterned Cloth" "https://ddowiki.com/page/Item:Scrap_of_Patterned_Cloth" "Update 50 Epic Crafting ingredient (drops in end chest)")
    },
    @{
        Label = "The Red Fens (Epic)"
        Match = { param($r) $r.adventure_Pack -eq "The Red Fens" -and $r.adventure_Tier -eq "Epic" }
        Items = @(Make-Ingredient "Glowing Fen Mushroom" "https://ddowiki.com/page/Item:Glowing_Fen_Mushroom" "Update 50 Epic Crafting ingredient (drops in end chest)")
    },
    @{
        Label = "The Chronoscope (Epic)"
        Match = { param($r) $r.adventure_Name -match "Chronoscope" -and $r.adventure_Tier -eq "Epic" }
        Items = @(Make-Ingredient "Fractured Sliver of Time" "https://ddowiki.com/page/Item:Fractured_Sliver_of_Time" "Update 50 Epic Crafting ingredient (drops in end chest)")
    },
    @{
        Label = "Web of Chaos (Epic)"
        Match = { param($r) $r.adventure_Name -in @("The Lords of Dust","Servants of the Overlord","The Spinner of Shadows","Beyond the Rift") -and $r.adventure_Tier -eq "Epic" }
        Items = @(Make-Ingredient "Crystallized Spiderweb" "https://ddowiki.com/page/Item:Crystallized_Spiderweb" "Update 50 Epic Crafting ingredient (drops in end chest)")
    },
    @{
        Label = "Sinister Secret of Saltmarsh (Epic/Legendary)"
        Match = { param($r) $r.adventure_Pack -eq "Sinister Secret of Saltmarsh" -and $r.adventure_Tier -in @("Epic","Legendary") }
        Items = @(Make-Ingredient "Saltmeadow Hay" "https://ddowiki.com/page/Item:Saltmeadow_Hay" "Update 50 Epic/Legendary Saltmarsh Crafting ingredient (quest end chests & wilderness rares)")
    },
    @{
        Label = "The Isle of Dread (Legendary quests)"
        Match = { param($r) $r.adventure_Pack -eq "The Isle of Dread" -and $r.adventure_Tier -eq "Legendary" -and $r.adventure_Type -ne "Raid" }
        Items = @(Make-Ingredient "Dinosaur Bone Components" "https://ddowiki.com/page/Dinosaur_Bone_crafting" "Drops in all quest & wilderness chests: Fossilized Ankylosaur Rib, Pteranodon Vertebrae, Raptor Claw, Triceratops Horn (Tyrannosaurus Tooth is wilderness-only)")
    },
    @{
        Label = "Skeletons in the Closet (Legendary raid)"
        Match = { param($r) $r.adventure_Name -eq "Skeletons in the Closet" }
        Items = @(
            (Make-Ingredient "Dinosaur Bone Components" "https://ddowiki.com/page/Dinosaur_Bone_crafting" "Fossilized Ankylosaur Rib, Pteranodon Vertebrae, Raptor Claw, Triceratops Horn"),
            (Make-Ingredient "Black Pearl" "https://ddowiki.com/page/Item:Black_Pearl" "Dinosaur Bone Crafting rare raid ingredient (raid & special wilderness encounter chests)")
        )
    },
    @{
        Label = "Mists of Ravenloft (Legendary)"
        Match = { param($r) $r.adventure_Pack -eq "Mists of Ravenloft" -and $r.adventure_Tier -eq "Legendary" }
        Items = @(Make-Ingredient "Vistani Totem" "https://ddowiki.com/page/Item:Vistani_Totem" "Drops in Legendary Mists of Ravenloft quest & rare chests; turn in to Osah Lukresh for Barovian/Macabre/Morninglord's/Nightmother's weaponry")
    },
    @{
        Label = "LGS Flagging Quests"
        Match = { param($r) $r.adventure_Tier -eq "Legendary" -and $r.adventure_Name -in @("To Curse the Sky","Creeping Death") }
        Items = @(
            (Make-Ingredient "Codex Rune" "https://ddowiki.com/page/Item:Codex_Rune" "Legendary Green Steel crafting currency (end chests)"),
            (Make-Ingredient "Legendary Green Steel Ingredients (T1-T2)" "https://ddowiki.com/page/Legendary_Green_Steel_items" "Tier 1 & Tier 2 Legendary Green Steel ingredients (end chest)")
        )
    },
    @{
        Label = "The Legendary Shroud"
        Match = { param($r) $r.adventure_Name -eq "The Legendary Shroud" }
        Items = @(
            (Make-Ingredient "Codex Rune" "https://ddowiki.com/page/Item:Codex_Rune" "Legendary Green Steel crafting currency (Shroud Part 5 chests)"),
            (Make-Ingredient "Legendary Green Steel Ingredients (T1-T3)" "https://ddowiki.com/page/Legendary_Green_Steel_items" "Tier 1-2 (Parts 1, 2, 3, 5) & Tier 3 (end chest)")
        )
    },
    @{
        Label = "Slave Lords - Slave Pits of the Undercity"
        Match = { param($r) $r.adventure_Name -eq "Slave Pits of the Undercity" }
        Items = @(Make-Ingredient "Slave Lords Ingredients (Part 1)" "https://ddowiki.com/page/Slave_Lords_Crafting" "Common: Broken Shackle | Uncommon: Shattered Symbol of the Slave Lords | Rare: Statuette of the Gods, Slave Master's Bust (small chests & end chest)")
    },
    @{
        Label = "Slave Lords - Secret of the Slavers' Stockade"
        Match = { param($r) $r.adventure_Name -eq "Secret of the Slavers' Stockade" }
        Items = @(Make-Ingredient "Slave Lords Ingredients (Part 2)" "https://ddowiki.com/page/Slave_Lords_Crafting" "Common: Chain Links | Uncommon: Frayed Leather | Rare: Statuette of the Gods, Slave Master's Bust (small chests & end chest)")
    },
    @{
        Label = "Slave Lords - Assault on the Aerie"
        Match = { param($r) $r.adventure_Name -eq "Assault on the Aerie of the Slave Lords" }
        Items = @(Make-Ingredient "Slave Lords Ingredients (Part 3)" "https://ddowiki.com/page/Slave_Lords_Crafting" "Common: Broken Collar | Uncommon: Staff Splinter | Rare: Statuette of the Gods, Slave Master's Bust (small chests & end chest)")
    },
    @{
        Label = "Green Steel - Running with the Devils"
        Match = { param($r) $r.adventure_Tier -eq "Heroic" -and $r.adventure_Name -eq "Running with the Devils" }
        Items = @(Make-Ingredient "Green Steel Ingredients (Battle)" "https://ddowiki.com/page/Raw_Green_Steel_ingredients" "Drops in quest & Vale chests: Shavarath Stone of Battle, Bitterscrub Fungus, Glistening Pebbles")
    },
    @{
        Label = "Green Steel - Ritual Sacrifice"
        Match = { param($r) $r.adventure_Tier -eq "Heroic" -and $r.adventure_Name -eq "Ritual Sacrifice" }
        Items = @(Make-Ingredient "Green Steel Ingredients (Might)" "https://ddowiki.com/page/Raw_Green_Steel_ingredients" "Drops in quest & Vale chests: Shavarath Stone of Might, Bitterscrub Fungus, Lammanian Lily Petals")
    },
    @{
        Label = "Green Steel - Let Sleeping Dust Lie"
        Match = { param($r) $r.adventure_Tier -eq "Heroic" -and $r.adventure_Name -eq "Let Sleeping Dust Lie" }
        Items = @(Make-Ingredient "Green Steel Ingredients (Strategy)" "https://ddowiki.com/page/Raw_Green_Steel_ingredients" "Drops in quest & Vale chests: Shavarath Stone of Strategy, Chipmunk Funk, Locust Husk")
    },
    @{
        Label = "Green Steel - Rainbow in the Dark"
        Match = { param($r) $r.adventure_Tier -eq "Heroic" -and $r.adventure_Name -eq "Rainbow in the Dark" }
        Items = @(Make-Ingredient "Green Steel Ingredients (Foresight)" "https://ddowiki.com/page/Raw_Green_Steel_ingredients" "Drops in quest & Vale chests: Shavarath Stone of Foresight, Glistening Pebbles, Green Briar Twigs")
    },
    @{
        Label = "Green Steel - The Coalescence Chamber"
        Match = { param($r) $r.adventure_Tier -eq "Heroic" -and $r.adventure_Name -eq "The Coalescence Chamber" }
        Items = @(Make-Ingredient "Green Steel Ingredients (Victory)" "https://ddowiki.com/page/Raw_Green_Steel_ingredients" "Drops in quest & Vale chests: Shavarath Stone of Victory, Chipmunk Funk, Green Briar Twigs")
    },
    @{
        Label = "Green Steel - The Shroud"
        Match = { param($r) $r.adventure_Tier -eq "Heroic" -and $r.adventure_Name -eq "The Shroud" }
        Items = @(Make-Ingredient "Green Steel Ingredients (Shroud)" "https://ddowiki.com/page/Green_Steel_items" "Tier 1-3 Green Steel raw ingredients & Shards of Power (Parts 1-5)")
    },
    @{
        Label = "Tokens of the Twelve (Epic Eberron)"
        Match = {
            param($r)
            $r.adventure_Tier -eq "Epic" -and $r.adventure_Name -in @(
                "The Chamber of Raiyum", "An Offering of Blood", "Chains of Flame", "Against the Demon Queen", "Zawabi's Revenge",
                "Tharashk Arena", "The Prisoner", "The Jungle of Khyber", "Haywire Foundry", "The Vault of Night", "Plane of Night", "Spies in the House",
                "Bargain of Blood", "The Black Loch", "Storm the Beaches", "The Tide Turns",
                "A Small Problem", "Partycrashers", "The Snitch", "Under the Big Top",
                "Fathom the Depths", "The Claw of Vulkoor", "The Last Stand", "Into the Deep",
                "The Chronoscope", "Devil Assault",
                "The Lords of Dust", "Servants of the Overlord", "The Spinner of Shadows"
            )
        }
        Items = @(Make-Ingredient "Token of the Twelve" "https://ddowiki.com/page/Item:Token_of_the_Twelve" "Epic Eberron end chest; drop quantity/fragments scale by difficulty (Normal/Hard/Elite)")
    }
)

# Determine per-row additions by row key
$additionsByRow = @{}
foreach ($rule in $rules) {
    $matchedCount = 0
    foreach ($r in $rows) {
        if (& $rule.Match $r) {
            $rk = "$($r.adventure_Tier)::$($r.adventure_Name)"
            $existingNames = @($r.available_Items | ForEach-Object { $_.item_Name })
            $toAdd = @($rule.Items | Where-Object { $existingNames -notcontains $_.item_Name })
            if ($toAdd.Count -gt 0) {
                if (-not $additionsByRow.ContainsKey($rk)) {
                    $additionsByRow[$rk] = New-Object System.Collections.ArrayList
                }
                foreach ($a in $toAdd) { [void]$additionsByRow[$rk].Add($a) }
                $matchedCount++
            }
        }
    }
    Write-Output ("Rule '{0}': {1} row(s) updated" -f $rule.Label, $matchedCount)
}

if ($additionsByRow.Count -eq 0) {
    Write-Output "No new ingredient entries to add (already up to date)."
    exit 0
}

# Surgically edit lines in JSON_Table.js to preserve exact formatting
$lines = $jsText -split "`r?`n"
$currTier = ""; $currName = ""
$newLines = New-Object System.Collections.ArrayList
$rowsPatched = 0
$itemsAdded = 0
for ($i = 0; $i -lt $lines.Count; $i++) {
    $ln = $lines[$i]
    if ($ln -match '"adventure_Tier":\s*"([^"]+)"') { $currTier = $matches[1] }
    elseif ($ln -match '"adventure_Name":\s*"((?:\\.|[^"\\])*)"') { $currName = ($matches[1] -replace '\\"', '"') }
    elseif ($ln -match '^(\s*"chest_Properties":\s*\{)(.*?)(\},?\s*)$') {
        $rk = "${currTier}::${currName}"
        if ($additionsByRow.ContainsKey($rk) -and $matches[2] -notmatch '"Main_Chest_Ingredient_Chance"') {
            $sep = if ($matches[2].Trim() -ne "") { ", " } else { "" }
            $ln = $matches[1] + $matches[2] + $sep + '"Main_Chest_Ingredient_Chance": 1' + $matches[3]
        }
    }
    elseif ($ln -match '^(\s*"available_Items":\s*\[)(.*?)(\],?\s*)$') {
        $rk = "${currTier}::${currName}"
        if ($additionsByRow.ContainsKey($rk)) {
            $list = $additionsByRow[$rk]
            $jsonParts = @($list | ForEach-Object { ConvertTo-Json -InputObject $_ -Depth 5 -Compress })
            $sep = if ($matches[2].Trim() -ne "") { ", " } else { "" }
            $ln = $matches[1] + $matches[2] + $sep + ($jsonParts -join ", ") + $matches[3]
            $rowsPatched++
            $itemsAdded += $list.Count
        }
    }
    [void]$newLines.Add($ln)
}

[System.IO.File]::WriteAllText($jsPath, ($newLines -join "`r`n"), $utf8)
Write-Output ("Patched $rowsPatched row(s), added $itemsAdded Crafting_Ingredient entries!")
