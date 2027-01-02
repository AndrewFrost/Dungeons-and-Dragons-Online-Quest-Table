# Generates JavaScript/item_Tooltips.js from wiki_exports/master_items.json
# Decodes DDO Wiki enhancement templates into readable "Effect +Value (Bonus Type)" lines,
# keeping distinct channels separate (e.g. Enhancement Bonus vs. Implement Spell Power).
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$jsonTablePath = Join-Path $repoRoot "JavaScript\JSON_Table.js"
$masterItemsPath = Join-Path $repoRoot "wiki_exports\master_items.json"
$outPath = Join-Path $repoRoot "JavaScript\item_Tooltips.js"

function Convert-RomanToInt {
    param([string]$s)
    $t = $s.Trim().ToUpperInvariant()
    if ($t -notmatch '^[IVXLCDM]+$') { return $s }
    $map = @{ 'I'=1; 'V'=5; 'X'=10; 'L'=50; 'C'=100; 'D'=500; 'M'=1000 }
    $total = 0; $prev = 0
    for ($i = $t.Length - 1; $i -ge 0; $i--) {
        $v = $map[[string]$t[$i]]
        if ($v -lt $prev) { $total -= $v } else { $total += $v; $prev = $v }
    }
    return [string]$total
}

function Convert-IntToRoman {
    param([int]$n)
    if ($n -le 0 -or $n -gt 30) { return [string]$n }
    $vals = @(10,9,5,4,1)
    $syms = @('X','IX','V','IV','I')
    $res = ''
    for ($i = 0; $i -lt $vals.Count; $i++) {
        while ($n -ge $vals[$i]) { $res += $syms[$i]; $n -= $vals[$i] }
    }
    return $res
}

function Format-TitleWord {
    param([string]$s)
    $t = $s.Trim()
    if (-not $t) { return "" }
    return (Get-Culture).TextInfo.ToTitleCase($t.ToLowerInvariant())
}

function Normalize-BonusType {
    param([string]$raw, [string]$default = "")
    $t = $raw.Trim()
    $t = $t -replace '^type\s*=\s*', ''
    $t = $t -replace '^prefix\s*=\s*', ''
    $t = $t.Trim()
    if (-not $t) { return $default }
    switch -Regex ($t.ToLowerInvariant()) {
        '^ins(ight(ful)?)?$' { return 'Insightful' }
        '^qual(ity)?$' { return 'Quality' }
        '^exc(ept(ional)?)?$' { return 'Exceptional' }
        '^art(ifact)?$' { return 'Artifact' }
        '^prof(ane)?$' { return 'Profane' }
        '^sac(red)?$' { return 'Sacred' }
        '^enh(ance(ment)?)?$' { return 'Enhancement' }
        '^comp(etence)?$' { return 'Competence' }
        '^equip(ped|ment)?$' { return 'Equipment' }
        '^psi(onic)?$' { return 'Psionic' }
        '^res(istance)?$' { return 'Resistance' }
        '^luck$' { return 'Luck' }
        '^morale$' { return 'Morale' }
        '^feat$' { return 'Feat' }
        '^alchem(ical)?$' { return 'Alchemical' }
        '^music$' { return 'Music' }
        default { return (Get-Culture).TextInfo.ToTitleCase($t.ToLowerInvariant()) }
    }
}

$script:StatMap = @{
    'str'='Strength'; 'dex'='Dexterity'; 'con'='Constitution';
    'int'='Intelligence'; 'wis'='Wisdom'; 'cha'='Charisma'
}

$script:SkillMap = @{
    'ms'='Move Silently'; 'dd'='Disable Device'; 'ol'='Open Lock'; 'bal'='Balance';
    'diplo'='Diplomacy'; 'intim'='Intimidate'; 'umd'='Use Magic Device';
    'concentration'='Concentration'; 'hide'='Hide'; 'spot'='Spot'; 'search'='Search';
    'bluff'='Bluff'; 'haggle'='Haggle'; 'heal'='Heal'; 'jump'='Jump'; 'listen'='Listen';
    'perform'='Perform'; 'repair'='Repair'; 'swim'='Swim'; 'tumble'='Tumble';
    'spellcraft'='Spellcraft'; 'disable device'='Disable Device'; 'open lock'='Open Lock';
    'move silently'='Move Silently'; 'use magic device'='Use Magic Device';
    'int'='INT Skills'; 'dex'='DEX Skills'; 'charisma'='CHA Skills'; 'str'='STR Skills';
    'alluring'='Alluring Skills (CHA)'; 'astute'='Astute Skills (INT)';
    'nimble'='Nimble Skills (DEX)'; 'prudent'='Prudent Skills (WIS)';
    'mighty'='Mighty Skills (STR)'; 'shadow'='Hide & Move Silently';
    'silent moves'='Move Silently'
}

$script:SaveMap = @{
    'r'='Reflex'; 'reflex'='Reflex';
    'f'='Fortitude'; 'fort'='Fortitude'; 'fortitude'='Fortitude';
    'w'='Will'; 'will'='Will';
    'e'='Enchantment'; 'enchantment'='Enchantment';
    'illusion'='Illusion'; 'spell'='Spell'; 'curse'='Curse'
}

$script:SpellPowerHint = @{
    'combustion'='Fire'; 'corrosion'='Acid'; 'glaciation'='Cold'; 'magnetism'='Electric';
    'impulse'='Force'; 'kinetic'='Force'; 'radiance'='Light'; 'devotion'='Positive';
    'ardor'='Positive'; 'nullification'='Negative'; 'resonance'='Sonic';
    'reconstruction'='Repair'; 'potency'='All'; 'universal spell power'='Universal'
}

function Format-SignedVal {
    param([string]$v)
    $t = $v.Trim()
    if (-not $t) { return "" }
    $t = Convert-RomanToInt $t
    if ($t -match '^[+-]') { return $t }
    return "+$t"
}

function Expand-SingleTemplate {
    param([string]$tNameRaw, [string[]]$argsList)
    $tName = ($tNameRaw -replace '_', ' ').Trim()
    $tl = $tName.ToLowerInvariant()
    # Separate positional vs named parameters cleanly
    $pos = New-Object System.Collections.ArrayList
    $named = @{}
    foreach ($a in $argsList) {
        $at = $a.Trim()
        if ($at -match '^([a-zA-Z0-9_ ]+?)=(.+)$' -and $tl -ne 'shield bashing') {
            $named[$matches[1].Trim().ToLowerInvariant()] = $matches[2].Trim()
        } else {
            [void]$pos.Add($at)
        }
    }
    $p0 = if ($pos.Count -gt 0) { [string]$pos[0] } else { "" }
    $p1 = if ($pos.Count -gt 1) { [string]$pos[1] } else { "" }
    $p2 = if ($pos.Count -gt 2) { [string]$pos[2] } else { "" }

    switch ($tl) {
        'ghostly' {
            if ($p0 -match 'enhanced') {
                return @('Enhanced Ghostly (Incorporeality Bypass, +15% Incorporeality [Enhancement], +5 Hide [Enhancement], +5 Move Silently [Enhancement])')
            }
            return @('Ghostly (Incorporeality Bypass, +10% Incorporeality [Enhancement], +5 Hide [Enhancement], +5 Move Silently [Enhancement])')
        }
        'enhancement bonus' {
            $prefix = $p0.ToLowerInvariant()
            $val = Format-SignedVal $p1
            $impl = if ($p2) { Format-SignedVal $p2 } else { "" }
            switch ($prefix) {
                'w'  { return @("Weapon Enhancement Bonus $val") }
                'a'  { return @("Armor Enhancement Bonus $val") }
                's'  { return @("Shield Enhancement Bonus $val") }
                'i'  {
                    $res = New-Object System.Collections.ArrayList
                    [void]$res.Add("Enhancement Bonus $val")
                    if ($impl) { [void]$res.Add("Implement Spell Power $impl (Implement)") }
                    return @($res)
                }
                'si' {
                    $res = New-Object System.Collections.ArrayList
                    [void]$res.Add("Shield Enhancement Bonus $val")
                    if ($impl) { [void]$res.Add("Implement Spell Power $impl (Implement)") }
                    return @($res)
                }
                default { return @("Enhancement Bonus $val") }
            }
        }
        'stat' {
            $stat = if ($script:StatMap.ContainsKey($p0.ToLowerInvariant())) { $script:StatMap[$p0.ToLowerInvariant()] } else { $p0 }
            $val = Format-SignedVal $p1
            $bt = Normalize-BonusType $p2 'Enhancement'
            return @("$stat $val ($bt)")
        }
        'skills' {
            $sk = if ($script:SkillMap.ContainsKey($p0.ToLowerInvariant())) { $script:SkillMap[$p0.ToLowerInvariant()] } else { $p0 }
            $val = Format-SignedVal $p1
            $bt = Normalize-BonusType $p2 'Competence'
            return @("$sk $val ($bt)")
        }
        'save' {
            $sv = if ($script:SaveMap.ContainsKey($p0.ToLowerInvariant())) { $script:SaveMap[$p0.ToLowerInvariant()] } else { $p0 }
            $val = Format-SignedVal $p1
            $bt = Normalize-BonusType $p2 'Resistance'
            return @("$sv Saves $val ($bt)")
        }
        'resistance' {
            $val = Format-SignedVal $p0
            $bt = Normalize-BonusType $p1 'Resistance'
            return @("All Saves $val ($bt)")
        }
        'spellpower' {
            $name = $p0
            $hint = $script:SpellPowerHint[$p0.ToLowerInvariant()]
            if ($hint -and $p0 -notmatch [regex]::Escape($hint) -and $p0.ToLowerInvariant() -ne 'universal spell power') { $name = "$p0 ($hint)" }
            $val = Format-SignedVal $p1
            $bt = Normalize-BonusType $p2 'Equipment'
            if ($name -match '^Power of ' -or $name -match 'Spell Power$') { return @("$name $val ($bt)") }
            return @("$name Spell Power $val ($bt)")
        }
        'spell power' {
            $name = $p0
            $hint = $script:SpellPowerHint[$p0.ToLowerInvariant()]
            if ($hint -and $p0 -notmatch [regex]::Escape($hint) -and $p0.ToLowerInvariant() -ne 'universal spell power') { $name = "$p0 ($hint)" }
            $val = Format-SignedVal $p1
            $bt = Normalize-BonusType $p2 'Equipment'
            if ($name -match '^Power of ' -or $name -match 'Spell Power$') { return @("$name $val ($bt)") }
            return @("$name Spell Power $val ($bt)")
        }
        'spelllore' {
            $val = if ($p1) { (Format-SignedVal $p1) + "%" } else { "" }
            $bt = Normalize-BonusType $p2 'Equipment'
            return @("$p0 Lore $val ($bt)")
        }
        'spell lore' {
            $val = if ($p1) { (Format-SignedVal $p1) + "%" } else { "" }
            $bt = Normalize-BonusType $p2 'Equipment'
            return @("$p0 Lore $val ($bt)")
        }
        'spell focus' {
            $val = Format-SignedVal $p1
            $btRaw = if ($p2) { $p2 } elseif ($named.ContainsKey('prefix')) { $named['prefix'] } else { '' }
            $bt = Normalize-BonusType $btRaw 'Equipment'
            $label = if ($p0 -match 'Focus$') { $p0 } elseif ($p0 -match 'Mastery') { 'Spell Focus Mastery' } else { "$p0 Focus" }
            return @("$label $val ($bt)")
        }
        'spellpen' {
            $val = Format-SignedVal $p0
            $btRaw = if ($p1) { $p1 } elseif ($named.ContainsKey('prefix')) { $named['prefix'] } else { '' }
            $bt = Normalize-BonusType $btRaw 'Equipment'
            return @("Spell Penetration $val ($bt)")
        }
        'sheltering' {
            $val = Format-SignedVal $p0
            if ($p0 -match '^3=(.+)$') {
                return @("Physical Sheltering ($($matches[1]))")
            }
            $bt = Normalize-BonusType $p1 'Enhancement'
            $kind = $p2.Trim()
            if ($kind -match 'physical') { return @("Physical Sheltering (PRR) $val ($bt)") }
            if ($kind -match 'magical') { return @("Magical Sheltering (MRR) $val ($bt)") }
            return @("Sheltering (PRR & MRR) $val ($bt)")
        }
        'healingamp' {
            $val = Format-SignedVal $p0
            $chRaw = $p1.ToLowerInvariant()
            $ch = switch -Regex ($chRaw) {
                '^r(epair)?$' { 'Repair Amplification' }
                '^n(egative)?$' { 'Negative Healing Amplification' }
                default { 'Positive Healing Amplification' }
            }
            $defBt = if ($ch -eq 'Positive Healing Amplification') { 'Competence' } else { 'Equipment' }
            $bt = Normalize-BonusType $p2 $defBt
            return @("$ch $val ($bt)")
        }
        'shield bashing' {
            $bt = if ($named.ContainsKey('type')) { Normalize-BonusType $named['type'] 'Enhancement' } else { 'Enhancement' }
            $v = $p0
            if ($p0 -match '^%=(.+)$') { $v = "+$($matches[1])%" }
            elseif ($p0 -match '^\+=(.+)$') { $v = "+$($matches[1])" }
            return @("Shield Bashing $v ($bt)")
        }
        'parrying' {
            $val = Format-SignedVal $p0
            $bt = Normalize-BonusType $p1 'Insightful'
            return @("Parrying $val ($bt AC & Saves)")
        }
        'wizardry' {
            $raw = $p0.Trim()
            if ($raw.ToUpperInvariant() -eq 'M' -or $raw.ToLowerInvariant() -eq 'magi') { return @("Magi (+100 Spell Points, Enhancement)") }
            if ($raw.ToUpperInvariant() -eq 'A' -or $raw.ToLowerInvariant() -eq 'archmagi') { return @("Archmagi (+200 Spell Points, Enhancement)") }
            $bt = Normalize-BonusType $(if ($p1) { $p1 } elseif ($named.ContainsKey('prefix')) { $named['prefix'] } else { '' }) 'Enhancement'
            if ($raw -match '^[IVXLCDM]+$') {
                $tier = [int](Convert-RomanToInt $raw)
                $sp = $tier * 25
                return @("Wizardry $($raw.ToUpperInvariant()) (+$sp Spell Points, $bt)")
            }
            $val = Format-SignedVal $raw
            return @("Wizardry $val Spell Points ($bt)")
        }
        'power' {
            $raw = $p0.Trim()
            $bt = Normalize-BonusType $p1 'Enhancement'
            $tierStr = Convert-RomanToInt $raw
            if ($tierStr -match '^\d+$') {
                $tier = [int]$tierStr
                $roman = Convert-IntToRoman $tier
                $sp = $tier * 10
                return @("Power $roman (+$sp Spell Points, $bt)")
            }
            return @("Power $raw ($bt Spell Points)")
        }
        'power store' { return @("Power Store (-10% Spell Point Cost)") }
        'protection' { return @("Protection $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Deflection'))") }
        'dmgpower' {
            $kind = Format-TitleWord $p0
            $val = Format-SignedVal $p1
            $bt = Normalize-BonusType $p2 'Enhancement'
            return @("$kind Power $val ($bt)")
        }
        'lifesealed' { return @("Lifesealed $(Format-SignedVal $p0)% (Deathblock & Negative Energy Absorption)") }
        'heightened awareness' { return @("Heightened Awareness $(Format-SignedVal $p0) (Insightful AC)") }
        'rune arm charge rate' { return @("Rune Arm Charge Rate $(Format-SignedVal $p0)% ($(Normalize-BonusType $p1 'Enhancement'))") }
        'enhanced ki' { return @("Enhanced Ki $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Enhancement'))") }
        'arcane casting dexterity' {
            switch ($p0.Trim().ToLowerInvariant()) {
                'lesser'  { return @("Lesser Arcane Casting Dexterity (-5% Arcane Spell Failure)") }
                'greater' { return @("Greater Arcane Casting Dexterity (-15% Arcane Spell Failure)") }
                default   { return @("Arcane Casting Dexterity (-10% Arcane Spell Failure)") }
            }
        }
        'heroism' {
            switch ($p0.Trim().ToLowerInvariant()) {
                'lesser'   { return @("Lesser Heroism (+1 Morale Attack, Saves & Skills)") }
                'improved' { return @("Improved Heroism (+3 Morale Attack, Saves & Skills)") }
                'greater'  { return @("Greater Heroism (+4 Morale Attack, Saves & Skills, Fear Immunity)") }
                'superior' { return @("Superior Heroism (+5 Morale Attack, Saves & Skills, Fear Immunity)") }
                default    { return @("Heroism (+2 Morale Attack, Saves & Skills)") }
            }
        }
        'axeblock' {
            $n = Convert-RomanToInt $p0
            if ($n -match '^\d+$') { return @("Axeblock $n (DR $([int]$n * 2)/Piercing or Bludgeoning)") }
            return @("Axeblock $p0")
        }
        'spearblock' {
            $n = Convert-RomanToInt $p0
            if ($n -match '^\d+$') { return @("Spearblock $n (DR $([int]$n * 2)/Slashing or Bludgeoning)") }
            return @("Spearblock $p0")
        }
        'hammerblock' {
            $n = Convert-RomanToInt $p0
            if ($n -match '^\d+$') { return @("Hammerblock $n (DR $([int]$n * 2)/Slashing or Piercing)") }
            return @("Hammerblock $p0")
        }
        'sacred' { return @("Sacred (+2 Turn Undead Level, Sacred)") }
        'hallowed' { return @("Hallowed (+2 Turn Undead Uses, Sacred)") }
        'eternal faith' { return @("Eternal Faith (+2 Turn Undead Level, Checks & Max HD, Sacred)") }
        'trueseeing' { return @("True Seeing (See Invisible, Ignore Blur/Displacement)") }
        'true seeing' { return @("True Seeing (See Invisible, Ignore Blur/Displacement)") }
        'freedom of movement' { return @("Freedom of Movement (Immunity to Hold, Slow, Web & Paralysis)") }
        'feather falling' { return @("Feather Falling (Slow Fall, No Falling Damage)") }
        'underwater action' { return @("Underwater Action (Breathe Underwater, No Swim Penalty)") }
        'relentlessfury' { return @("Relentless Fury (+5% Enhancement Damage for 30s on Kill)") }
        'ghost touch' { return @("Ghost Touch (Incorporeality Bypass)") }
        'eversight' { return @("Eversight (True Seeing, Blindness & Fear Immunity)") }
        'nearly finished' {
            if ($pos.Count -gt 0) {
                if ($named.ContainsKey('and')) { return @("Nearly Finished (Adds): $($pos -join ' + ')") }
                return @("Nearly Finished (Choose 1): $($pos -join ' / ')")
            }
            return @("Nearly Finished (Customizable Slot)")
        }
        'almost there' {
            if ($pos.Count -gt 0) {
                if ($named.ContainsKey('and')) { return @("Almost There (Adds): $($pos -join ' + ')") }
                return @("Almost There (Choose 1): $($pos -join ' / ')")
            }
            return @("Almost There (Customizable Slot)")
        }
        'popup' {
            foreach ($a in $pos) {
                if ($a -match '\[\[File:') { return @() }
            }
            if ($pos.Count -gt 0) {
                $lbl = [regex]::Replace($pos[0], '\[\[(?:[^|\]]*\|)?([^\]]+)\]\]', '$1')
                $lbl = [regex]::Replace($lbl, "'''?", '').Trim()
                if ($lbl) { return @($lbl) }
            }
            if ($named.ContainsKey('1')) {
                $lbl = [regex]::Replace($named['1'], '\[\[(?:[^|\]]*\|)?([^\]]+)\]\]', '$1')
                $lbl = [regex]::Replace($lbl, "'''?", '').Trim()
                if ($lbl) { return @($lbl) }
            }
            return @()
        }
        'collapsed effect' { return @() }
        'speed' {
            $val = if ($p0) { (Format-SignedVal $p0) + "%" } else { "" }
            $bt = Normalize-BonusType $p1 'Enhancement'
            if ($p2) {
                return @("Speed $val Move / +$($p2.Trim())% Attack ($bt)")
            }
            return @("Speed $val Move & Attack ($bt)")
        }
        'hp' {
            if ($p0 -match 'false life') {
                $val = Format-SignedVal $p1
                $bt = Normalize-BonusType $p2 'Enhancement'
                return @("False Life $val HP ($bt)")
            }
            if ($p0 -match 'vitality') {
                $val = Format-SignedVal $p1
                return @("Vitality $val HP (Vitality)")
            }
            return @("$p0" + $(if ($p1) { " " + (Format-SignedVal $p1) } else { "" }))
        }
        'fortification' { return @("Fortification $(Format-SignedVal $p0)% ($(Normalize-BonusType $p1 'Enhancement'))") }
        'accuracy' { return @("Accuracy $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Competence'))") }
        'seeker' { return @("Seeker $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Enhancement'))") }
        'deadly' { return @("Deadly $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Competence'))") }
        'dodge' { return @("Dodge $(Format-SignedVal $p0)% ($(Normalize-BonusType $p1 'Enhancement'))") }
        'doublestrike' { return @("Doublestrike $(Format-SignedVal $p0)% ($(Normalize-BonusType $p1 'Enhancement'))") }
        'doubleshot' { return @("Doubleshot $(Format-SignedVal $p0)% ($(Normalize-BonusType $p1 'Enhancement'))") }
        'armor-piercing' { return @("Armor-Piercing $(Format-SignedVal $p0)% ($(Normalize-BonusType $p1 'Enhancement'))") }
        'naturalarmor' { return @("Natural Armor $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Natural'))") }
        'protectionbonus' { return @("Protection $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Deflection'))") }
        'armorbonus' { return @("Armor Bonus $(Format-SignedVal $p0) (Armor)") }
        'spell resistance' { return @("Spell Resistance $(Convert-RomanToInt $p0) ($(Normalize-BonusType $p1 'Enhancement'))") }
        'absorption' { return @("$p0 Absorption $(Format-SignedVal $p1)% ($(Normalize-BonusType $p2 'Enhancement'))") }
        'elemental resistance' { return @("$p0 Resistance $(Format-SignedVal $p1) ($(Normalize-BonusType $p2 'Enhancement'))") }
        'proof' { return @("Proof Against $p0 $(Format-SignedVal $p1) ($(Normalize-BonusType $p2 'Enhancement'))") }
        'deception' {
            $bt = Normalize-BonusType $p1 'Enhancement'
            $parts = @()
            if ($p0 -and $p0 -ne 'yes') {
                $parts += "Deception $(Format-SignedVal $p0) (Sneak Attack Hit & Damage, $bt)"
            }
            if ($named.ContainsKey('bluff')) {
                $bl = $named['bluff']
                if ($bl -match 'improved') { $parts += "Improved Deception (Chance on hit to Bluff target for Sneak Attacks; Enhancement Bluff bonus)" }
                elseif ($bl -match 'yes') { $parts += "Deception Bluff Proc (Chance on hit to Bluff target for Sneak Attacks)" }
            }
            if ($parts.Count -eq 0) {
                $parts += "Deception ($bt)"
            }
            return $parts
        }
        'sneak attack bonus' { return @("Sneak Attack Bonus $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Enhancement'))") }
        'striding' { return @("Striding $(Format-SignedVal $p0)% (Enhancement Movement Speed)") }
        'armorpiercing' { return @("Armor-Piercing $(Format-SignedVal $p0)% ($(Normalize-BonusType $p1 'Enhancement'))") }
        'deathblock' {
            if ($p0) { return @("Deathblock $(Convert-RomanToInt $p0) (Immunity to Death Effects)") }
            return @("Deathblock (Immunity to Death Effects)")
        }
        'rough hide' { return @("Rough Hide $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Natural'))") }
        'axiomatic' { return @("Axiomatic" + $(if ($p0) { " $(Convert-RomanToInt $p0)" } else { "" })) }
        'anarchic' { return @("Anarchic" + $(if ($p0) { " $(Convert-RomanToInt $p0)" } else { "" })) }
        'alacrity' { return @("$p0 Alacrity $(Format-SignedVal $p1)% ($(Normalize-BonusType $p2 'Enhancement'))") }
        'vertigo' { return @("Vertigo (Trip DC) $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Enhancement'))") }
        'shield bonus' { return @("Shield Bonus $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Shield'))") }
        'dino slot' { return @("Dinosaur Bone Slot: $p0 ($p1)") }
        'coruscating' { return @("Coruscating $(Convert-RomanToInt $p0)") }
        'intensity' { return @("$p0 Intensity $(Format-SignedVal $p1)" + $(if ($p2) { " ($p2)" } else { "" })) }
        'false life' {
            $btRaw = if ($p1) { $p1 } elseif ($named.ContainsKey('prefix')) { $named['prefix'] } else { '' }
            $bt = Normalize-BonusType $btRaw 'Enhancement'
            $v0 = $p0.Trim().ToLowerInvariant()
            switch ($v0) {
                'lesser'   { return @("Lesser False Life (+5 HP, $bt)") }
                'improved' { return @("Improved False Life (+20 HP, $bt)") }
                'greater'  { return @("Greater False Life (+30 HP, $bt)") }
                'superior' { return @("Superior False Life (+40 HP, $bt)") }
                ''         { return @("False Life (+10 HP, $bt)") }
                default {
                    if ($p0 -match '^\d+$') { return @("False Life $(Format-SignedVal $p0) HP ($bt)") }
                    return @("$(Format-TitleWord $p0) False Life ($bt)")
                }
            }
        }
        'attack bonus' { return @("Attack Bonus $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Competence'))") }
        'poison' { return @("Poison" + $(if ($pos.Count -gt 0) { " ($($pos -join ', '))" } else { "" })) }
        'fiery' { return @("Fiery $(Convert-RomanToInt $p0)") }
        'chilling' { return @("Chilling $(Convert-RomanToInt $p0)") }
        'frost' { return @("Frost" + $(if ($p0) { " $(Convert-RomanToInt $p0)" } else { "" })) }
        'shock' { return @("Shock" + $(if ($p0) { " $(Convert-RomanToInt $p0)" } else { "" })) }
        'augmentation' { return @("Augmentation: $($pos -join ', ')") }
        'vulnerability' { return @("Vulnerability" + $(if ($p0) { " ($p0)" } else { "" })) }
        'bashing' { return @($(if ($p1) { "$p1 Bashing" } else { "Bashing" })) }
        'conditioning' { return @("Conditioning $(Format-SignedVal $p0)" + $(if ($p1) { " ($p1)" } else { "" })) }
        'immunity' { return @("Immunity: $p0") }
        'diversion' {
            $label = if ($p1) { "$p1 Diversion" } else { "Diversion" }
            $bt = Normalize-BonusType $p2 'Enhancement'
            return @("$label $(Format-SignedVal $p0)% ($bt)")
        }
        'incite' { return @("Incite $(Format-SignedVal $p0)% ($(Normalize-BonusType $p1 'Enhancement'))") }
        'assassinate' { return @("Assassinate DC $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Enhancement'))") }
        'stunning' { return @("Stunning DC $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Enhancement'))") }
        'shatter' { return @("Shatter DC $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Enhancement'))") }
        'tactics' { return @("$p0 $(Format-SignedVal $p1) ($(Normalize-BonusType $p2 'Enhancement'))") }
        'riposte' { return @("Riposte $(Format-SignedVal $p0) (Insightful AC & Saves)") }
        'magical efficiency' { return @("Magical Efficiency $(Format-SignedVal $p0)% (SP Cost Reduction)") }
        'efficient metamagic' { return @("Efficient $p0 $(Format-SignedVal $p1) SP") }
        'dr' { return @("DR $(Convert-RomanToInt $p0)/$p1") }
        'concealment' {
            switch -Regex ($p0.ToLowerInvariant()) {
                'dusk' { return @("Dusk (+10% Concealment)") }
                'blurry' { return @("Blurry (+20% Concealment)") }
                'lesser displacement' { return @("Lesser Displacement (+25% Concealment)") }
                default { return @("Concealment: $p0") }
            }
        }
        'clicky' {
            if ($p0) {
                $extra = @()
                if ($p1) { $extra += "CL $p1" }
                if ($p2) { $extra += "$p2/rest" }
                return @("Clicky: $p0" + $(if ($extra.Count -gt 0) { " ($($extra -join ', '))" } else { "" }))
            }
            return @("Clicky")
        }
        'augment' {
            if ($p1) { return @("$p0 Augment Slot ($p1)") }
            return @("$p0 Augment Slot")
        }
        'lamordia slot' { return @("Lamordia Slot: $p0 ($p1)") }
        'named item sets' { return @("Set: $p0") }
        'itemgrantedfeat' { return @("Grants Feat: $p0") }
        'mat' { return @("Material: $p0") }
        'nearly complete' {
            if ($p1) { return @("Customizable: $p0 ($p1)") }
            return @("Customizable: $p0")
        }
        'bane' {
            if ($p1) { return @("$(Format-TitleWord $p1) $p0 Bane") }
            return @("$p0 Bane")
        }
        'bonus turning' {
            if ($p1) { return @("$p0 (+$(Convert-RomanToInt $p1) Turning)") }
            return @("$p0")
        }
        'good luck' { return @("Good Luck $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Luck'))") }
        'armor mastery' { return @("Armor Mastery $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Enhancement'))") }
        'destruction' {
            if ($p0) { return @("$(Format-TitleWord $p0) Destruction") }
            return @("Destruction")
        }
        'vorpal' {
            if ($p0) { return @("$(Format-TitleWord $p0) Vorpal") }
            return @("Vorpal")
        }
        'maiming' {
            if ($p0) {
                $n = Convert-RomanToInt $p0
                if ($n -match '^\d+$') { return @("Maiming $n") }
                return @("$(Format-TitleWord $p0) Maiming")
            }
            return @("Maiming")
        }
        'banishing' {
            if ($p0) { return @("$(Format-TitleWord $p0) Banishing") }
            return @("Banishing")
        }
        'blast' {
            $n = Convert-RomanToInt $p1
            if ($n -match '^\d+$') { return @("$p0 Blast $n") }
            if ($p1) { return @("$(Format-TitleWord $p1) $p0 Blast") }
            return @("$p0 Blast")
        }
        'burst' {
            $n = Convert-RomanToInt $p1
            if ($n -match '^\d+$') { return @("$p0 Burst $n") }
            if ($p1) { return @("$(Format-TitleWord $p1) $p0 Burst") }
            return @("$p0 Burst")
        }
        'acidic' { return @("Acidic $(Convert-RomanToInt $p0)") }
        'flaming' { return @("Flaming $(Convert-RomanToInt $p0)") }
        'bleeding' {
            if ($p0) {
                $n = Convert-RomanToInt $p0
                if ($n -match '^\d+$') { return @("Bleeding $n") }
                return @("$(Format-TitleWord $p0) Bleeding")
            }
            return @("Bleeding")
        }
        'vampirism' {
            if ($p0) {
                $n = Convert-RomanToInt $p0
                if ($n -match '^\d+$') { return @("Vampirism $n") }
                return @("$(Format-TitleWord $p0) Vampirism")
            }
            return @("Vampirism")
        }
        'good' {
            if ($p0) { return @("$(Format-TitleWord $p0) Good") }
            return @("Good")
        }
        'reinforced fists' {
            if ($p0) { return @("$(Format-TitleWord $p0) Reinforced Fists") }
            return @("Reinforced Fists")
        }
        'marksmanship' {
            if ($p0) { return @("$(Format-TitleWord $p0) Marksmanship") }
            return @("Marksmanship")
        }
        'incineration' {
            if ($p0) { return @("$(Format-TitleWord $p0) Incineration") }
            return @("Incineration")
        }
        'paralyzing' {
            if ($p0) { return @("$(Format-TitleWord $p0) Paralyzing") }
            return @("Paralyzing")
        }
        'cursespewing' {
            if ($p0) { return @("$(Format-TitleWord $p0) Cursespewing") }
            return @("Cursespewing")
        }
        'disruption' {
            if ($p0) { return @("$(Format-TitleWord $p0) Disruption") }
            return @("Disruption")
        }
        'smiting' {
            if ($p0) { return @("$(Format-TitleWord $p0) Smiting") }
            return @("Smiting")
        }
        'roaring' {
            if ($p0) { return @("$(Format-TitleWord $p0) Roaring") }
            return @("Roaring")
        }
        'twilight' {
            if ($p0) { return @("$(Format-TitleWord $p0) Twilight") }
            return @("Twilight")
        }
        'regeneration' {
            if ($p0) { return @("$(Format-TitleWord $p0) Regeneration") }
            return @("Regeneration")
        }
        'boon of undeath' {
            if ($p0) { return @("$(Format-TitleWord $p0) Boon of Undeath") }
            return @("Boon of Undeath")
        }
        'demonic shield' {
            if ($p0) { return @("$(Format-TitleWord $p0) Demonic Shield") }
            return @("Demonic Shield")
        }
        'quelling strikes' {
            if ($p0) { return @("$(Format-TitleWord $p0) Quelling Strikes") }
            return @("Quelling Strikes")
        }
        'nimbleness' {
            if ($p0) { return @("$(Format-TitleWord $p0) Nimbleness") }
            return @("Nimbleness")
        }
        'stone prison' {
            if ($p0) { return @("$(Format-TitleWord $p0) Stone Prison") }
            return @("Stone Prison")
        }
        'slashing' { return @("Slashing $(Convert-RomanToInt $p0)") }
        'smashing' { return @("Smashing $(Convert-RomanToInt $p0)") }
        'stabbing' { return @("Stabbing $(Convert-RomanToInt $p0)") }
        'crushing' { return @("Crushing $(Convert-RomanToInt $p0)") }
        'electrifying' { return @("Electrifying $(Convert-RomanToInt $p0)") }
        'reverberating' { return @("Reverberating $(Convert-RomanToInt $p0)") }
        'jolting' { return @("Jolting $(Convert-RomanToInt $p0)") }
        'poisonous' { return @("Poisonous $(Convert-RomanToInt $p0)") }
        'unholy' { return @("Unholy $(Convert-RomanToInt $p0)") }
        'impactful' { return @("Impactful $(Convert-RomanToInt $p0)") }
        'freezing' { return @("Freezing $(Convert-RomanToInt $p0)") }
        'toxic' { return @("Toxic $(Convert-RomanToInt $p0)") }
        'wounding' { return @("Wounding $(Convert-RomanToInt $p0)") }
        'shield spikes' { return @("Shield Spikes $(Convert-RomanToInt $p0)") }
        'disintegrate' { return @("Disintegrate $(Convert-RomanToInt $p0)") }
        'dragon''s edge' { return @("Dragon's Edge $(Convert-RomanToInt $p0)") }
        'solar' { return @("Solar $(Convert-RomanToInt $p0)") }
        'sundering' { return @("Sundering $(Convert-RomanToInt $p0)") }
        'dazing' { return @("Dazing $(Convert-RomanToInt $p0)") }
        'heartseeker' { return @("Heartseeker $(Convert-RomanToInt $p0)") }
        'acid' { return @("Acid $(Convert-RomanToInt $p0)") }
        'bloodletter' { return @("Bloodletter $(Convert-RomanToInt $p0)") }
        'ribcracker' { return @("Ribcracker $(Convert-RomanToInt $p0)") }
        'shrieking' { return @("Shrieking" + $(if ($p0) { " $(Convert-RomanToInt $p0)" } else { "" })) }
        'eldritch' { return @("Eldritch $(Convert-RomanToInt $p0)") }
        'feeding' { return @("Feeding $(Convert-RomanToInt $p0)") }
        'draining' { return @("Draining $(Convert-RomanToInt $p0)") }
        'stumbling' { return @("Stumbling $(Convert-RomanToInt $p0)") }
        'natural bane' { return @("Natural Bane $(Convert-RomanToInt $p0)") }
        'humanoid bane' { return @("Humanoid Bane $(Convert-RomanToInt $p0)") }
        'energy siphon' { return @("Energy Siphon $(Convert-RomanToInt $p0)") }
        'gashing' { return @("Gashing $(Convert-RomanToInt $p0)") }
        'bludgeoning' { return @("Bludgeoning $(Convert-RomanToInt $p0)") }
        'piercing' { return @("Piercing $(Convert-RomanToInt $p0)") }
        'holy' {
            if ($p0) { return @("Holy $(Convert-RomanToInt $p0)") }
            return @("Holy")
        }
        'ghostbane' { return @("Ghostbane $(Convert-RomanToInt $p0)") }
        'destructive acid' { return @("Destructive Acid $(Convert-RomanToInt $p0)") }
        'impact' { return @("Impact" + $(if ($p0) { " $(Convert-RomanToInt $p0)" } else { "" })) }
        'keen' { return @("Keen" + $(if ($p0) { " $(Convert-RomanToInt $p0)" } else { "" })) }
        'guard' { return @("$p0 Guard" + $(if ($p1) { " $(Convert-RomanToInt $p1)" } else { "" })) }
        'upgradeableaugment' { return @("Upgradeable Augment ($p0)") }
        'upgradeableitem' { return @("Upgradeable ($p0)") }
        'cursed' { return @("Cursed: $p0") }
        'craftingeffects' { return @("Crafting: $p0") }
        'bind' { return @($pos -join ', ') }
        default {
            if ($pos.Count -gt 0) {
                $cleanPos = $pos | ForEach-Object { Convert-RomanToInt $_ }
                return @("${tName}: $($cleanPos -join ', ')")
            }
            return @($tName)
        }
    }
}

function Get-SingleParam {
    param([string]$content, [string]$name)
    $pattern = '(?m)^[ \t]*\|[ \t]*' + [regex]::Escape($name) + '[ \t]*=[ \t]*(.*)$'
    $m = [regex]::Match($content, $pattern)
    if (-not $m.Success) { return "" }
    $val = [regex]::Replace($m.Groups[1].Value, '<!--[\s\S]*?-->', '').Trim()
    return $val
}

function Get-EnhancementsList {
    param([string]$content)
    $m = [regex]::Match($content, '(?ms)^[ \t]*\|[ \t]*(?:enhancements|enchantments)[ \t]*=[ \t]*(.*?)(?=^[ \t]*\|[ \t]*[a-zA-Z0-9_ ]+[ \t]*=|^\}\})')
    $out = New-Object System.Collections.ArrayList
    if ($m.Success) {
        $block = [regex]::Replace($m.Groups[1].Value, '<!--[\s\S]*?-->', '')
        # Clean wikilinks [[Target|Label]] before template arg splitting so pipes inside links never split template args
        $block = [regex]::Replace($block, '\[\[File:[^\]]+\]\]', '')
        $block = [regex]::Replace($block, '\[\[(?:[^|\]]*\|)?([^\]]+)\]\]', '$1')
        $block = [regex]::Replace($block, '(?mi)^\s*\{\{\s*Collapsed effect\s*$', '')
        $block = [regex]::Replace($block, '(?m)^\s*\|\s*([\*\#])', '$1')
        $block = [regex]::Replace($block, '(?m)^\s*\}\}\s*$', '')
        $lines = $block -split "`r?`n"
        foreach ($ln in $lines) {
            $t = $ln.Trim()
            if ($t -eq "" -or $t -eq "none" -or $t -eq "-" -or $t -match '^\|[a-zA-Z0-9_]+\s*$') { continue }
            $item = if ($t -match '^[\*\#]+\s*(.+)$') { $matches[1].Trim() } else { $t }
            if ($item -match '^\|\s*([\*\#]+\s*)?(.+)$' -and $item -notmatch '\{\{') { $item = $matches[2].Trim() }

            $topExpandedList = $null
            for ($pass = 0; $pass -lt 3; $pass++) {
                $tmMatches = [regex]::Matches($item, '\{\{([^{}|]+)(?:\|([^{}]*))?\}\}')
                if ($tmMatches.Count -eq 0) { break }
                $stripped = ([regex]::Replace($item, '\{\{([^{}|]+)(?:\|([^{}]*))?\}\}', '')).Trim()
                if ($stripped -eq '' -and $item -notmatch '\{\{[^{}]*\{\{') {
                    $topExpandedList = New-Object System.Collections.ArrayList
                    foreach ($tm in $tmMatches) {
                        $tName = $tm.Groups[1].Value
                        $argsArr = if ($tm.Groups[2].Success) { $tm.Groups[2].Value -split '\|' } else { @() }
                        foreach ($e in (Expand-SingleTemplate $tName $argsArr)) {
                            if ($e) { [void]$topExpandedList.Add($e) }
                        }
                    }
                    break
                }
                $item = [regex]::Replace($item, '\{\{([^{}|]+)(?:\|([^{}]*))?\}\}', {
                    param($x)
                    $tName = $x.Groups[1].Value
                    $argsArr = if ($x.Groups[2].Success) { $x.Groups[2].Value -split '\|' } else { @() }
                    (Expand-SingleTemplate $tName $argsArr) -join '; '
                })
            }

            if ($null -ne $topExpandedList) {
                foreach ($e in $topExpandedList) {
                    $cleanE = [regex]::Replace($e, '\[\[File:[^\]]+\]\]', '')
                    $cleanE = [regex]::Replace($cleanE, '\[\[(?:[^|\]]*\|)?([^\]]+)\]\]', '$1')
                    $cleanE = [System.Net.WebUtility]::HtmlDecode($cleanE)
                    $cleanE = [regex]::Replace($cleanE, '\s+', ' ').Trim()
                    if ($cleanE -ne "" -and $out.Count -lt 24) {
                        [void]$out.Add($cleanE)
                    }
                }
                continue
            }

            $item = [regex]::Replace($item, '\[\[File:[^\]]+\]\]', '')
            $item = [regex]::Replace($item, '\[\[(?:[^|\]]*\|)?([^\]]+)\]\]', '$1')
            $item = [regex]::Replace($item, "'''?", '')
            $item = [regex]::Replace($item, '<[^>]+>', '')
            $item = [System.Net.WebUtility]::HtmlDecode($item)
            $item = [regex]::Replace($item, '\s+', ' ').Trim()
            if ($item -ne "" -and $item -ne "|" -and $out.Count -lt 24) {
                [void]$out.Add($item)
            }
        }
    }
    # Fallback for augments/items that document their slotted bonus in |description=
    if ($out.Count -eq 0) {
        $dm = [regex]::Match($content, '(?m)^[ \t]*\|[ \t]*description[ \t]*=[ \t]*(.*)$')
        if ($dm.Success) {
            $desc = [regex]::Replace($dm.Groups[1].Value, '<!--[\s\S]*?-->', '')
            $desc = [regex]::Replace($desc, '\[\[(?:[^|\]]*\|)?([^\]]+)\]\]', '$1')
            $desc = [regex]::Replace($desc, "'''?", '')
            $desc = [System.Net.WebUtility]::HtmlDecode($desc).Trim()
            if ($desc -match '(Slotted Effect:\s*[^\r\n]+)') {
                [void]$out.Add($matches[1].Trim())
            }
        }
    }
    return @($out)
}

function Normalize-WikiKey {
    param([string]$linkOrTitle)
    $k = $linkOrTitle -replace '^https://ddowiki\.com/page/', ''
    $k = [System.Uri]::UnescapeDataString($k)
    $k = $k -replace '_', ' '
    $k = $k -replace '^Item:', ''
    return $k.Trim().ToLowerInvariant()
}

# Collect unique item links from JSON_Table.js
$jsText = [System.IO.File]::ReadAllText($jsonTablePath, [System.Text.Encoding]::UTF8)
$mArr = [regex]::Match($jsText, 'let table_Body_Array = (\[[\s\S]*\]);')
$rows = ConvertFrom-Json $mArr.Groups[1].Value
$neededLinks = @{}
foreach ($r in $rows) {
    foreach ($it in $r.available_Items) {
        if ($it.item_Link) { $neededLinks[$it.item_Link] = $true }
    }
}
Write-Output ("Unique item links in JSON_Table.js: " + $neededLinks.Count)

# Index master_items.json pages & redirects
$mi = ConvertFrom-Json ([System.IO.File]::ReadAllText($masterItemsPath, [System.Text.Encoding]::UTF8))
$pageByKey = @{}
foreach ($p in $mi.pages) {
    if ($p.missing -or -not $p.content) { continue }
    $k = Normalize-WikiKey $p.title
    if (-not $pageByKey.ContainsKey($k)) { $pageByKey[$k] = $p }
}
if ($mi.redirects) {
    foreach ($rd in $mi.redirects) {
        $fromK = Normalize-WikiKey $rd.from
        $toK = Normalize-WikiKey $rd.to
        if (-not $pageByKey.ContainsKey($fromK) -and $pageByKey.ContainsKey($toK)) {
            $pageByKey[$fromK] = $pageByKey[$toK]
        }
    }
}

$tooltips = [ordered]@{}
$matched = 0
foreach ($link in ($neededLinks.Keys | Sort-Object)) {
    $norm = Normalize-WikiKey $link
    if (-not $pageByKey.ContainsKey($norm)) { continue }
    $page = $pageByKey[$norm]
    $c = $page.content

    $type = Get-SingleParam $c 'type'
    $slot = Get-SingleParam $c 'slot'
    $hand = Get-SingleParam $c 'hand'
    $damage = Get-SingleParam $c 'damage'
    if (-not $damage) { $damage = Get-SingleParam $c 'dmg' }
    $crit = Get-SingleParam $c 'crit'
    $ac = Get-SingleParam $c 'ac'
    $sb = Get-SingleParam $c 'sb'
    $bindRaw = Get-SingleParam $c 'bind'
    $bind = [regex]::Replace($bindRaw, '\{\{Bind\|([^}]+)\}\}', { param($x) $x.Groups[1].Value -replace '\|', ', ' })
    $bind = [regex]::Replace($bind, '\[\[(?:[^|\]]*\|)?([^\]]+)\]\]', '$1').Trim()
    $bind = [regex]::Replace($bind, '\bbtc\b', 'BtC', 'IgnoreCase')
    $bind = [regex]::Replace($bind, '\bbta\b', 'BtA', 'IgnoreCase')
    $bind = [regex]::Replace($bind, '\bboa\b', 'BoA', 'IgnoreCase')
    $bind = [regex]::Replace($bind, '\bboe\b', 'BoE', 'IgnoreCase')
    # Clean noisy wiki Bind template leftovers (e.g. "no, , 1", "no, , drops=death")
    $bind = [regex]::Replace($bind, ',\s*drops=death', ' (drops on death)', 'IgnoreCase')
    $bind = [regex]::Replace($bind, '\bno\s*,\s*,?\s*1?\b', 'Unbound', 'IgnoreCase')
    $bind = [regex]::Replace($bind, '(,\s*){2,}', ', ').Trim(' ', ',')
    if (-not $bind -or $bind.ToLowerInvariant() -eq 'no' -or $bind.ToLowerInvariant() -eq 'none') { $bind = 'Unbound' }
    $setRaw = Get-SingleParam $c 'set'
    $set = [regex]::Replace($setRaw, '\[\[(?:[^|\]]*\|)?([^\]]+)\]\]', '$1').Trim()
    $enhs = @(Get-EnhancementsList $c)
    # Fix lowercase "blue Augment Slot" casing typo across all items
    for ($ei = 0; $ei -lt $enhs.Count; $ei++) {
        $enhs[$ei] = [regex]::Replace([string]$enhs[$ei], '\bblue Augment Slot\b', 'Blue Augment Slot')
    }

    $entry = [ordered]@{}
    if ($type) { $entry["t"] = [System.Net.WebUtility]::HtmlDecode($type) }
    if ($slot) { $entry["s"] = $slot }
    elseif ($hand) { $entry["s"] = $hand }
    if ($bind) { $entry["b"] = $bind }
    if ($damage) {
        $dmgText = $damage
        if ($crit) { $dmgText += " ($crit)" }
        $entry["d"] = $dmgText
    }
    if ($ac -and $ac -ne '+0' -and $ac -ne '0') { $entry["ac"] = $ac }
    elseif ($sb -and $sb -ne '+0' -and $sb -ne '0') { $entry["sb"] = $sb }
    if ($set) { $entry["set"] = $set }
    if ($enhs.Count -gt 0) { $entry["e"] = @($enhs) }

    if ($entry.Count -gt 0) {
        $shortKey = $link -replace '^https://ddowiki\.com/page/', ''
        $tooltips[$shortKey] = $entry
        $matched++
    }
}

# Fallback & enrichment from local .dat DAT_ITEM_PROFILES (fills Heroic WPM, Calamitous weapons, Nickels, crafting ingredients!)
$datEffPath = Join-Path $repoRoot "JavaScript\dat_Item_Effects.js"
$datProfiles = @{}
$datSetBonuses = @{}
if (Test-Path $datEffPath) {
    $rawDE = [System.IO.File]::ReadAllText($datEffPath, [System.Text.Encoding]::UTF8)
    Add-Type -AssemblyName System.Web.Extensions
    $serDE = New-Object System.Web.Script.Serialization.JavaScriptSerializer
    $serDE.MaxJsonLength = [int]::MaxValue
    $sb0 = $rawDE.IndexOf("const DDO_SET_BONUSES = ")
    if ($sb0 -ge 0) {
        $sbStart = $rawDE.IndexOf("{", $sb0)
        $sbEnd = $rawDE.IndexOf(";`nconst DAT_ITEM_PROFILES", $sbStart)
        if ($sbEnd -lt 0) { $sbEnd = $rawDE.IndexOf(";`r`nconst DAT_ITEM_PROFILES", $sbStart) }
        if ($sbEnd -gt $sbStart) { $datSetBonuses = $serDE.DeserializeObject($rawDE.Substring($sbStart, $sbEnd - $sbStart)) }
    }
    $ip0 = $rawDE.IndexOf("const DAT_ITEM_PROFILES = ")
    if ($ip0 -ge 0) {
        $ipStart = $rawDE.IndexOf("{", $ip0)
        $ipEnd = $rawDE.IndexOf(";`n(function()", $ipStart)
        if ($ipEnd -lt 0) { $ipEnd = $rawDE.IndexOf(";`r`n(function()", $ipStart) }
        if ($ipEnd -gt $ipStart) { $datProfiles = $serDE.DeserializeObject($rawDE.Substring($ipStart, $ipEnd - $ipStart)) }
    }
}
$metaByLink = @{}
foreach ($r in $rows) {
    foreach ($it in $r.available_Items) {
        if ($it.item_Link -and -not $metaByLink.ContainsKey($it.item_Link)) {
            $metaByLink[$it.item_Link] = $it
        }
    }
}
$datFilled = 0
foreach ($link in ($neededLinks.Keys | Sort-Object)) {
    $shortKey = $link -replace '^https://ddowiki\.com/page/', ''
    $existing = if ($tooltips.Contains($shortKey)) { $tooltips[$shortKey] } else { $null }
    $hasEffs = ($null -ne $existing -and $existing.Contains("e") -and $existing["e"].Count -gt 0)
    if ($hasEffs) { continue }
    $prof = if ($datProfiles.ContainsKey($shortKey)) { $datProfiles[$shortKey] } else { $null }
    $meta = $metaByLink[$link]
    $entry = if ($null -ne $existing) { $existing } else { [ordered]@{} }
    if ($prof) {
        if (-not $entry.Contains("t")) {
            if ($prof.ContainsKey("w")) { $entry["t"] = [string]$prof["w"]["wt"] }
            elseif ($prof.ContainsKey("slot") -and $prof["slot"]) { $entry["t"] = [string]$prof["slot"] }
        }
        if (-not $entry.Contains("s") -and $prof.ContainsKey("slot") -and $prof["slot"]) { $entry["s"] = [string]$prof["slot"] }
        if (-not $entry.Contains("b") -and $prof.ContainsKey("bind") -and $prof["bind"]) {
            $entry["b"] = ([string]$prof["bind"]) -replace '\|drop_death', ' (drops on death)'
        }
        if (-not $entry.Contains("d") -and $prof.ContainsKey("w")) {
            $wo = $prof["w"]
            $wModStr = if ($wo["wMod"] -and [double]$wo["wMod"] -gt 0) { "$($wo['wMod'])" } else { "1" }
            $flStr = if ($wo.ContainsKey("flags") -and $wo["flags"].Count -gt 0) { " " + ($wo["flags"] -join ", ") } else { "" }
            $entry["d"] = "${wModStr}[$($wo['dice'])]$flStr ($($wo['cMin'])-20 / x$($wo['cMult']))"
        }
        if (-not $entry.Contains("ac") -and $prof.ContainsKey("a") -and [int]$prof["a"]["ac"] -gt 0) { $entry["ac"] = "+$($prof['a']['ac'])" }
        $effOut = New-Object System.Collections.ArrayList
        if ($prof.ContainsKey("eff")) {
            foreach ($ef in $prof["eff"]) {
                $es = [regex]::Replace([string]$ef, '\bblue Augment Slot\b', 'Blue Augment Slot')
                if ($es) { [void]$effOut.Add($es) }
            }
        }
        if ($prof.ContainsKey("sets")) {
            foreach ($sid in $prof["sets"]) {
                if ($datSetBonuses.ContainsKey($sid)) {
                    $sn = [string]$datSetBonuses[$sid]["name"]
                    if (-not $entry.Contains("set")) { $entry["set"] = $sn }
                    [void]$effOut.Add("Set: $sn")
                }
            }
        }
        if ($prof.ContainsKey("augs")) {
            foreach ($ag in $prof["augs"]) {
                $as = [regex]::Replace([string]$ag, '\bblue Augment Slot\b', 'Blue Augment Slot')
                if ($as) { [void]$effOut.Add($as) }
            }
        }
        if ($effOut.Count -gt 0) { $entry["e"] = @($effOut) }
    }
    if (-not $entry.Contains("t") -and $meta -and $meta.item_Type) {
        $entry["t"] = ([string]$meta.item_Type) -replace '_', ' '
    }
    if (-not $entry.Contains("e") -or $entry["e"].Count -eq 0) {
        if ($meta -and $meta.item_Type -eq "Crafting_Ingredient") {
            $entry["e"] = @("Crafting Ingredient (see wiki link for recipes)")
        } elseif ($meta -and $meta.item_Type -eq "Creature_Companion") {
            $entry["e"] = @("Cosmetic Creature Companion Certificate")
        } elseif ($shortKey -match "Duergarcraft_Weapon_or_Shield") {
            $entry["e"] = @("Random named Duergarcraft weapon or shield drop pool (Update 81)")
        } elseif ($shortKey -eq "Item:Cursed_Blade_of_Jack_Jibbers") {
            $entry["e"] = @("Clicky (1/rest): Self-Raise Dead as undead wraith for 1 min (10 min cooldown)")
        }
    }
    if ($entry.Count -gt 0) {
        if (-not $tooltips.Contains($shortKey)) { $matched++ }
        $tooltips[$shortKey] = $entry
        $datFilled++
    }
}
Write-Output ("DAT fallback enriched $datFilled items with missing/empty wiki tooltips.")

# Intern repeated enhancement strings (>= 2 occurrences) into ITEM_EFFECT_POOL to slash file size & parse time
$effFreq = @{}
foreach ($k in $tooltips.Keys) {
    $ent = $tooltips[$k]
    if ($ent.Contains("e")) {
        foreach ($eff in $ent["e"]) {
            $effFreq[$eff] = [int]$effFreq[$eff] + 1
        }
    }
}
$poolList = @($effFreq.GetEnumerator() | Where-Object { $_.Value -ge 2 } | Sort-Object -Property @{Expression={ $_.Value };Descending=$true}, @{Expression={ $_.Key };Ascending=$true} | ForEach-Object { $_.Key })
$poolIdx = @{}
for ($pi = 0; $pi -lt $poolList.Count; $pi++) { $poolIdx[$poolList[$pi]] = $pi }

foreach ($k in $tooltips.Keys) {
    $ent = $tooltips[$k]
    if ($ent.Contains("e")) {
        $compact = New-Object System.Collections.ArrayList
        foreach ($eff in $ent["e"]) {
            if ($poolIdx.ContainsKey($eff)) { [void]$compact.Add($poolIdx[$eff]) }
            else { [void]$compact.Add($eff) }
        }
        $ent["e"] = @($compact)
    }
}

$poolJson = ConvertTo-Json -InputObject $poolList -Depth 2 -Compress
$json = ConvertTo-Json -InputObject $tooltips -Depth 4 -Compress
$hydrateJs = "(function(){const P=ITEM_EFFECT_POOL,K=Object.keys(ITEM_TOOLTIPS);for(let i=0;i<K.length;i++){const e=ITEM_TOOLTIPS[K[i]].e;if(e){for(let j=0;j<e.length;j++){if(typeof e[j]==='number'){e[j]=P[e[j]];}}}}})();"
$jsOut = "/* Auto-generated from wiki_exports/master_items.json via Scripts/build_item_tooltips.ps1 */`nconst ITEM_EFFECT_POOL = $poolJson;`nconst ITEM_TOOLTIPS = $json;`n$hydrateJs"
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
[System.IO.File]::WriteAllText($outPath, $jsOut, $utf8NoBom)

$fi = Get-Item $outPath
$ms = New-Object System.IO.MemoryStream
$gz = New-Object System.IO.Compression.GZipStream($ms, [System.IO.Compression.CompressionMode]::Compress)
$bytes = [System.IO.File]::ReadAllBytes($fi.FullName)
$gz.Write($bytes, 0, $bytes.Length); $gz.Close()
$gzKB = $ms.ToArray().Length / 1KB
$ms.Dispose()
Write-Output ("Generated item_Tooltips.js: $matched / $($neededLinks.Count) items matched | {0:N1} KB raw | {1:N1} KB gz" -f ($fi.Length / 1KB), $gzKB)
