# Applies verified Base XP & Heroic level corrections to JavaScript/JSON_Table.js
# Sourced from local DDO .dat (client_gamelogic.dat Quest_CR) + wiki_exports/master_quests.json & remaining_quests.json.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$tablePath = Join-Path $root 'JavaScript\JSON_Table.js'

# 23 verified Epic/Legendary rows whose base_Experience had accidentally inherited the Heroic value
$xpFixes = @{
    "Epic::A Cabal for One"              = 13851
    "Epic::Gianthold Tor"                = 27417
    "Epic::Madstone Crater"              = 30077
    "Epic::The Prison of the Planes"     = 18240
    "Epic::Ghost of a Chance"            = 20805
    "Epic::Prove Your Worth"             = 22173
    "Epic::Old Grey Garl"                = 21352
    "Epic::The Legend of Two-Toed Tobias"= 26550
    "Epic::Devil Assault"                = 18142
    "Legendary::Assault on Summerfield"  = 18753
    "Legendary::Blockade Buster"         = 19522
    "Legendary::Diplomatic Impunity"     = 22087
    "Legendary::Eyes of Stone"           = 27987
    "Legendary::Frame Work"              = 23370
    "Legendary::Siegebreaker"            = 32347
    "Legendary::Undermine"               = 33630
    "Legendary::Burning Down the House"  = 18770
    "Legendary::Going Rogue"             = 17966
    "Legendary::The Final Draw"          = 18770
    "Legendary::Thrall of Duty"          = 27075
    "Legendary::Wish Upon a Card"        = 16358
    "Legendary::Turn the Page"           = 27217
    "Legendary::Vecna Unleashed"         = 27217
}

$levelFixes = @{
    "Heroic::The Promise of Fire" = 6
}

$raw = [IO.File]::ReadAllText($tablePath, [Text.Encoding]::UTF8)
$prefixIdx = $raw.IndexOf('let table_Body_Array = [')
if ($prefixIdx -lt 0) { throw "Could not find table_Body_Array in JSON_Table.js" }

# Patch cleanly per JSON row block so exact indentation, key order, and formatting are 100% preserved!
$prefix = $raw.Substring(0, $prefixIdx)
$body = $raw.Substring($prefixIdx)

# Split into row blocks by "\n}," boundary (preserving exact whitespace)
$blocks = [regex]::Split($body, '(?<=\r?\n\})')
$fixedXp = 0
$fixedLvl = 0
for ($i = 0; $i -lt $blocks.Count; $i++) {
    $blk = $blocks[$i]
    $mTier = [regex]::Match($blk, '"adventure_Tier"\s*:\s*"([^"]+)"')
    $mName = [regex]::Match($blk, '"adventure_Name"\s*:\s*"([^"]+)"')
    if (-not $mTier.Success -or -not $mName.Success) { continue }
    $tier = $mTier.Groups[1].Value
    $name = [regex]::Unescape($mName.Groups[1].Value)
    $key = "${tier}::${name}"
    if ($xpFixes.ContainsKey($key)) {
        $newXp = $xpFixes[$key]
        $mOld = [regex]::Match($blk, '"base_Experience"\s*:\s*(\d+)')
        if ($mOld.Success -and [int]$mOld.Groups[1].Value -ne $newXp) {
            $oldXp = $mOld.Groups[1].Value
            $blk = [regex]::Replace($blk, '("base_Experience"\s*:\s*)\d+', "`${1}$newXp", 1)
            $blocks[$i] = $blk
            $fixedXp++
            Write-Host ("  [XP ] {0,-42} {1,6} -> {2,6}" -f $key, $oldXp, $newXp)
        }
    }
    if ($levelFixes.ContainsKey($key)) {
        $newLvl = $levelFixes[$key]
        $mOldL = [regex]::Match($blk, '"level"\s*:\s*(\d+)')
        if ($mOldL.Success -and [int]$mOldL.Groups[1].Value -ne $newLvl) {
            $oldLvl = $mOldL.Groups[1].Value
            $blk = [regex]::Replace($blk, '("level"\s*:\s*)\d+', "`${1}$newLvl", 1)
            $blocks[$i] = $blk
            $fixedLvl++
            Write-Host ("  [LVL] {0,-42} L{1} -> L{2}" -f $key, $oldLvl, $newLvl)
        }
    }
}

$updated = $prefix + ($blocks -join '')
[IO.File]::WriteAllText($tablePath, $updated, (New-Object System.Text.UTF8Encoding($false)))
Write-Host ("Done: updated {0} Base XP rows and {1} Level row(s) in JavaScript\JSON_Table.js." -f $fixedXp, $fixedLvl)
