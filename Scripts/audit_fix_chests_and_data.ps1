# Idempotently cleans non-Main *_Main_Chest names -> *_Bonus_Chest (or OptionalN),
# fixes cross-tier optional chest parity & optional items placed on Main_Chest,
# populates Heroic White Plume Mountain's ML 9 named items, updates Partycrashers collectables,
# fixes Relic of a Sovereign Past Opt4 typo, and fills Terror of Demogorgon saga_Experience.
$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$tablePath = Join-Path $repoRoot 'JavaScript\JSON_Table.js'
$raw = [System.IO.File]::ReadAllText($tablePath, [System.Text.Encoding]::UTF8)

$marker = 'let table_Body_Array = ['
$mIdx = $raw.IndexOf($marker)
if ($mIdx -lt 0) { throw 'Could not find table_Body_Array' }
$prefix = $raw.Substring(0, $mIdx + $marker.Length - 1)
$endIdx = $raw.LastIndexOf(']')
$suffix = $raw.Substring($endIdx + 1)
$jsonText = $raw.Substring($mIdx + $marker.Length - 1, $endIdx - ($mIdx + $marker.Length - 1) + 1)

Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 2147483647
$rows = $ser.DeserializeObject($jsonText)

function Rename-ChestInRow($row, [string]$oldChest, [string]$newChest) {
    $changed = $false
    $cp = $row['chest_Properties']
    $keysToMove = @($cp.Keys | Where-Object { $_.StartsWith("${oldChest}_") })
    foreach ($k in $keysToMove) {
        $nk = $newChest + $k.Substring($oldChest.Length)
        if (-not $cp.ContainsKey($nk)) { $cp[$nk] = $cp[$k] }
        [void]$cp.Remove($k)
        $changed = $true
    }
    foreach ($it in $row['available_Items']) {
        $df = $it['drops_From']
        $newDf = New-Object System.Collections.ArrayList
        foreach ($d in $df) {
            $mapped = if ($d -eq $oldChest) { $changed = $true; $newChest } else { $d }
            if (-not $newDf.Contains($mapped)) { [void]$newDf.Add($mapped) }
        }
        $it['drops_From'] = @($newDf)
    }
    return $changed
}

function Ensure-ItemOnChest($row, [string]$itemName, [string]$chestName, [double]$chance, [bool]$removeMain = $false) {
    $cp = $row['chest_Properties']
    $key = "${chestName}_Named_Item_Chance"
    if (-not $cp.ContainsKey($key)) { $cp[$key] = $chance }
    foreach ($it in $row['available_Items']) {
        if ($it['item_Name'] -eq $itemName) {
            $df = New-Object System.Collections.ArrayList
            foreach ($d in $it['drops_From']) {
                if ($removeMain -and $d -eq 'Main_Chest') { continue }
                if (-not $df.Contains($d)) { [void]$df.Add($d) }
            }
            if (-not $df.Contains($chestName)) { [void]$df.Add($chestName) }
            $it['drops_From'] = @($df)
        }
    }
}

$renamedChests = 0
$parityFixes = 0
$miscFixes = 0

foreach ($r in $rows) {
    $rid = "$($r['adventure_Tier'])::$($r['adventure_Name'])"
    $cp = $r['chest_Properties']

    # 1. Special targeted renames first
    if ($rid -eq 'Epic::A Small Problem') {
        if (Rename-ChestInRow $r 'Brothers_Grim_Main_Chest' 'Optional0') { $renamedChests++ }
    }
    if ($rid -eq 'Legendary::Through the Tulgey Wood') {
        if (Rename-ChestInRow $r 'Secret_Second_Bonus_Chest' 'Diplomacy_Secret_Second_Bonus_Chest') { $renamedChests++ }
    }

    # 2. Rename ALL remaining non-literal *_Main_Chest chests -> *_Bonus_Chest
    #    (collapsing *_Bonus_Main_Chest -> *_Bonus_Chest cleanly)
    $oddNames = New-Object 'System.Collections.Generic.HashSet[string]'
    foreach ($k in @($cp.Keys)) {
        if ($k -notlike 'Main_Chest_*' -and $k -match '^(.+?_Main_Chest)_') {
            [void]$oddNames.Add($Matches[1])
        }
    }
    foreach ($it in $r['available_Items']) {
        foreach ($d in $it['drops_From']) {
            if ($d -ne 'Main_Chest' -and $d -like '*_Main_Chest') { [void]$oddNames.Add($d) }
        }
    }
    foreach ($oldC in $oddNames) {
        $newC = $oldC -replace '_Bonus_Main_Chest$', '_Bonus_Chest'
        $newC = $newC -replace '_Main_Chest$', '_Bonus_Chest'
        if (Rename-ChestInRow $r $oldC $newC) { $renamedChests++ }
    }

    # 3. Fix optional items previously placed on Main_Chest & cross-tier parity mismatches
    switch ($rid) {
        'Heroic::Stormcleave Outpost' {
            Ensure-ItemOnChest $r 'Onyxhorn' 'Optional0' 0.33 $true
            $parityFixes++
        }
        'Heroic::The Sane Asylum' {
            Ensure-ItemOnChest $r 'Sustaining Symbiont' 'Optional3' 0.33 $true
            $parityFixes++
        }
        'Heroic::Eyes of Stone' {
            foreach ($nm in @('Blade of Fury','Gorgon Armor','Gorgon Docent')) {
                Ensure-ItemOnChest $r $nm "Coin_Lords'_Bonus_Chest" 0.33 $true
            }
            $parityFixes++
        }
        'Heroic::This Old Haunt' {
            foreach ($it in $r['available_Items']) {
                if ($it['item_Type'] -eq 'Named_Equipment') {
                    Ensure-ItemOnChest $r $it['item_Name'] 'Wraith_Bonus_Chest' 0.33 $false
                }
            }
            $parityFixes++
        }
        'Epic::The Chronoscope' {
            Ensure-ItemOnChest $r 'Gem of Many Facets' 'Optional1' 0.33 $true
            Ensure-ItemOnChest $r 'Gem of Many Facets' 'Optional2' 0.33 $true
            $parityFixes++
        }
        'Epic::Under the Big Top' {
            Ensure-ItemOnChest $r "Kron'zek's Cruelty" 'Optional0' 0.33 $true
            Ensure-ItemOnChest $r 'Mask of Comedy' 'Optional1' 0.33 $true
            Ensure-ItemOnChest $r 'Mask of Comedy' 'Optional9' 0.33 $true
            $parityFixes++
        }
        'Legendary::A Frosty Reception' {
            foreach ($it in $r['available_Items']) {
                if ($it['item_Type'] -eq 'Named_Equipment') {
                    Ensure-ItemOnChest $r $it['item_Name'] 'Optional4' 0.33 $false
                }
            }
            $parityFixes++
        }
        'Legendary::Quid Pro Quo' {
            foreach ($it in $r['available_Items']) {
                if ($it['item_Type'] -eq 'Named_Equipment') {
                    Ensure-ItemOnChest $r $it['item_Name'] 'Optional3' 0.33 $false
                }
            }
            $parityFixes++
        }
        'Heroic::Frame Work' {
            foreach ($it in $r['available_Items']) {
                if ($it['item_Type'] -eq 'Named_Equipment') {
                    Ensure-ItemOnChest $r $it['item_Name'] 'Optional0' 0.33 $false
                }
            }
            $parityFixes++
        }
        'Heroic::Sunrise' {
            foreach ($it in $r['available_Items']) {
                if ($it['item_Type'] -eq 'Named_Equipment') {
                    Ensure-ItemOnChest $r $it['item_Name'] 'Optional5' 0.33 $false
                }
            }
            $parityFixes++
        }
        'Heroic::White Plume Mountain' {
            if (-not $r['available_Items'] -or $r['available_Items'].Count -eq 0) {
                $r['chest_Properties'] = @{
                    'Main_Chest_Named_Item_Chance' = 0.33
                    'Optional0_Named_Item_Chance' = 0.33
                    'Optional1_Named_Item_Chance' = 0.33
                    'Glass_Spheres_Bonus_Chest_Named_Item_Chance' = 0.33
                }
                $r['available_Items'] = @(
                    @{ item_Name='Echo of Blackrazor'; item_Link='https://ddowiki.com/page/Item:Echo_of_Blackrazor'; item_Minimum_Level=9; item_Type='Named_Equipment'; drops_From=@('Main_Chest'); drop_Table=@('Named_Item_Drop'); drop_Table_Weight=1 },
                    @{ item_Name='Echo of Wave'; item_Link='https://ddowiki.com/page/Item:Echo_of_Wave'; item_Minimum_Level=9; item_Type='Named_Equipment'; drops_From=@('Main_Chest'); drop_Table=@('Named_Item_Drop'); drop_Table_Weight=1 },
                    @{ item_Name='Echo of Whelm'; item_Link='https://ddowiki.com/page/Item:Echo_of_Whelm'; item_Minimum_Level=9; item_Type='Named_Equipment'; drops_From=@('Main_Chest'); drop_Table=@('Named_Item_Drop'); drop_Table_Weight=1 },
                    @{ item_Name='Crabshell Buckler'; item_Link='https://ddowiki.com/page/Item:Crabshell_Buckler'; item_Minimum_Level=9; item_Type='Named_Equipment'; drops_From=@('Main_Chest'); drop_Table=@('Named_Item_Drop'); drop_Table_Weight=1 },
                    @{ item_Name='Precision Lenses'; item_Link='https://ddowiki.com/page/Item:Precision_Lenses'; item_Minimum_Level=9; item_Type='Named_Equipment'; drops_From=@('Main_Chest','Optional0'); drop_Table=@('Named_Item_Drop'); drop_Table_Weight=1 },
                    @{ item_Name='Celestial Beacon'; item_Link='https://ddowiki.com/page/Item:Celestial_Beacon'; item_Minimum_Level=9; item_Type='Named_Equipment'; drops_From=@('Optional0'); drop_Table=@('Named_Item_Drop'); drop_Table_Weight=1 },
                    @{ item_Name='Inferno Sniper'; item_Link='https://ddowiki.com/page/Item:Inferno_Sniper'; item_Minimum_Level=9; item_Type='Named_Equipment'; drops_From=@('Optional0'); drop_Table=@('Named_Item_Drop'); drop_Table_Weight=1 },
                    @{ item_Name='Black Opal Bracers'; item_Link='https://ddowiki.com/page/Item:Black_Opal_Bracers'; item_Minimum_Level=9; item_Type='Named_Equipment'; drops_From=@('Optional1'); drop_Table=@('Named_Item_Drop'); drop_Table_Weight=1 },
                    @{ item_Name='Rose Quartz Sigil Stone'; item_Link='https://ddowiki.com/page/Item:Rose_Quartz_Sigil_Stone'; item_Minimum_Level=9; item_Type='Named_Equipment'; drops_From=@('Optional1'); drop_Table=@('Named_Item_Drop'); drop_Table_Weight=1 },
                    @{ item_Name='Gray Globe of Slime'; item_Link='https://ddowiki.com/page/Item:Gray_Globe_of_Slime'; item_Minimum_Level=9; item_Type='Named_Equipment'; drops_From=@('Glass_Spheres_Bonus_Chest'); drop_Table=@('Named_Item_Drop'); drop_Table_Weight=1; item_Note='Glass spheres room chest' }
                )
                $parityFixes++
            }
        }
        'Heroic::Partycrashers' {
            if ([int]$r['collectables'] -eq 0) { $r['collectables'] = 34; $miscFixes++ }
        }
        'Epic::Partycrashers' {
            if ([int]$r['collectables'] -eq 0) { $r['collectables'] = 34; $miscFixes++ }
        }
        'Heroic::A Relic of a Sovereign Past' {
            foreach ($o in $r['optional_Objectives']) {
                if ($o['title'] -like "*'#") {
                    $o['title'] = ($o['title'] -replace "'#$", '').Trim()
                    $miscFixes++
                }
            }
        }
    }

    # 4. Populate missing Terror of Demogorgon saga_Experience (12 quests: 46,000 Heroic / 276,000 Legendary True Elite)
    if ($r['saga_Contribution'] -eq 'Terror of Demogorgon (Heroic)' -and [double]$r['saga_Experience'] -eq 0) {
        $r['saga_Experience'] = 3833
        $miscFixes++
    } elseif ($r['saga_Contribution'] -eq 'Terror of Demogorgon (Legendary)' -and [double]$r['saga_Experience'] -eq 0) {
        $r['saga_Experience'] = 23000
        $miscFixes++
    }

    # 5. Remove orphaned chest_Properties chance keys where 0 items actually drop from that chest
    $usedChests = New-Object 'System.Collections.Generic.HashSet[string]'
    foreach ($it in $r['available_Items']) {
        foreach ($d in $it['drops_From']) { [void]$usedChests.Add([string]$d) }
    }
    foreach ($k in @($r['chest_Properties'].Keys)) {
        if ($k -like 'end_Reward_*') { continue }
        if ($k -match '^(.+?)_(?:Named_Item|Rare_Item_Upgrade|Extra_Item|Extra_Item_2|Ingredient|Ingredient_2|Filigree|Creature_Companion)_Chance$') {
            if (-not $usedChests.Contains($Matches[1])) {
                [void]$r['chest_Properties'].Remove($k)
                $miscFixes++
            }
        }
    }
}

# Serialize rows back in exact pretty-per-row format
$sb = New-Object System.Text.StringBuilder
[void]$sb.Append('[')
for ($i = 0; $i -lt $rows.Count; $i++) {
    if ($i -gt 0) { [void]$sb.Append(",`r`n") }
    $r = $rows[$i]
    [void]$sb.Append("{`r`n")
    $keys = @(
        'completed','level','adventure_Tier','available_Adventure_Tiers','adventure_Name','adventure_Link',
        'adventure_Type','adventure_Length','location','location_Link','adventure_Pack','adventure_Pack_Link',
        'patron','chest_Properties','available_Items','saga_Contribution','saga_Link','saga_Experience',
        'base_Experience','experience_Modifiers','optional_Objectives','total_Experience','reaper_Experience',
        'total_Favor','available_Favor','collectables','average_Sentient_Experience','average_Reaper_Fragments',
        'custom_Weight','total_Weight','base_Time','travel_Time','total_Time','total_Weight_Over_Time',
        'damage_Reduction_Information','notes'
    )
    $first = $true
    foreach ($k in $keys) {
        if (-not $r.ContainsKey($k)) { continue }
        if (-not $first) { [void]$sb.Append(",`r`n") }
        $first = $false
        $valJson = $ser.Serialize($r[$k])
        [void]$sb.Append("`t`"$k`": $valJson")
    }
    foreach ($k in $r.Keys) {
        if ($keys -contains $k) { continue }
        if (-not $first) { [void]$sb.Append(",`r`n") }
        $first = $false
        $valJson = $ser.Serialize($r[$k])
        [void]$sb.Append("`t`"$k`": $valJson")
    }
    [void]$sb.Append("`r`n}")
}
[void]$sb.Append(']')

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($tablePath, $prefix + $sb.ToString() + $suffix, $utf8NoBom)
Write-Host "Chest & Data Audit applied: renamedChests=$renamedChests, parityFixes=$parityFixes, miscFixes=$miscFixes"
