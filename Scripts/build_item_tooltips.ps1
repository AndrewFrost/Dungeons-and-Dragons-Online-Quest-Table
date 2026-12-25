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
            if ($raw.ToUpperInvariant() -eq 'M') { return @("Magi (+100 Spell Points, Enhancement)") }
            $bt = Normalize-BonusType $p1 'Enhancement'
            if ($raw -match '^[IVXLCDM]+$') {
                $tier = [int](Convert-RomanToInt $raw)
                $sp = $tier * 25
                return @("Wizardry $($raw.ToUpperInvariant()) (+$sp Spell Points, $bt)")
            }
            $val = Format-SignedVal $raw
            return @("Wizardry $val Spell Points ($bt)")
        }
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
        'deathblock' { return @("Deathblock" + $(if ($p0) { " $(Convert-RomanToInt $p0)" } else { "" })) }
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
            if ($p0 -and $p0 -notmatch '^\d+$') { return @("$p0 False Life") }
            return @("False Life $(Format-SignedVal $p0) HP ($(Normalize-BonusType $p1 'Enhancement'))")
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
            if ($p1) { return @("$p1 $p0 Bane") }
            return @("$p0 Bane")
        }
        'bonus turning' {
            if ($p1) { return @("$p0 (+$(Convert-RomanToInt $p1) Turning)") }
            return @("$p0")
        }
        'good luck' { return @("Good Luck $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Luck'))") }
        'armor mastery' { return @("Armor Mastery $(Format-SignedVal $p0) ($(Normalize-BonusType $p1 'Enhancement'))") }
        'destruction' {
            if ($p0) { return @("$p0 Destruction") }
            return @("Destruction")
        }
        'vorpal' {
            if ($p0) { return @("$p0 Vorpal") }
            return @("Vorpal")
        }
        'maiming' {
            if ($p0) { return @("Maiming $(Convert-RomanToInt $p0)") }
            return @("Maiming")
        }
        'banishing' {
            if ($p0) { return @("$p0 Banishing") }
            return @("Banishing")
        }
        'blast' { return @("$p0 Blast $(Convert-RomanToInt $p1)") }
        'burst' { return @("$p0 Burst $(Convert-RomanToInt $p1)") }
        'acidic' { return @("Acidic $(Convert-RomanToInt $p0)") }
        'flaming' { return @("Flaming $(Convert-RomanToInt $p0)") }
        'bleeding' { return @("Bleeding $(Convert-RomanToInt $p0)") }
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
                return @("${tName}: $($pos -join ', ')")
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
        $lines = $block -split "`r?`n"
        foreach ($ln in $lines) {
            $t = $ln.Trim()
            if ($t -eq "" -or $t -eq "none" -or $t -eq "-") { continue }
            $item = if ($t -match '^[\*\#]+\s*(.+)$') { $matches[1].Trim() } else { $t }

            # If line is a pure {{Template|...}} (possibly multiple on one line), expand each separately
            $tmMatches = [regex]::Matches($item, '\{\{([^{}|]+)(?:\|([^{}]+))?\}\}')
            $stripped = ([regex]::Replace($item, '\{\{([^{}|]+)(?:\|([^{}]+))?\}\}', '')).Trim()
            if ($tmMatches.Count -gt 0 -and $stripped -eq '') {
                foreach ($tm in $tmMatches) {
                    $tName = $tm.Groups[1].Value
                    $argsArr = if ($tm.Groups[2].Success) { $tm.Groups[2].Value -split '\|' } else { @() }
                    $expanded = Expand-SingleTemplate $tName $argsArr
                    foreach ($e in $expanded) {
                        $cleanE = [System.Net.WebUtility]::HtmlDecode($e)
                        $cleanE = [regex]::Replace($cleanE, '\s+', ' ').Trim()
                        if ($cleanE -ne "" -and $out.Count -lt 24) {
                            [void]$out.Add($cleanE)
                        }
                    }
                }
                continue
            }

            # Mixed free text + inline templates
            $item = [regex]::Replace($item, '\{\{([^{}|]+)(?:\|([^{}]+))?\}\}', {
                param($x)
                $tName = $x.Groups[1].Value
                $argsArr = if ($x.Groups[2].Success) { $x.Groups[2].Value -split '\|' } else { @() }
                (Expand-SingleTemplate $tName $argsArr) -join '; '
            })
            $item = [regex]::Replace($item, '\[\[(?:[^|\]]*\|)?([^\]]+)\]\]', '$1')
            $item = [regex]::Replace($item, "'''?", '')
            $item = [System.Net.WebUtility]::HtmlDecode($item)
            $item = [regex]::Replace($item, '\s+', ' ').Trim()
            if ($item -ne "" -and $out.Count -lt 24) {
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
    if ($bind.ToLowerInvariant() -eq 'no' -or $bind.ToLowerInvariant() -eq 'none') { $bind = 'Unbound' }
    $setRaw = Get-SingleParam $c 'set'
    $set = [regex]::Replace($setRaw, '\[\[(?:[^|\]]*\|)?([^\]]+)\]\]', '$1').Trim()
    $enhs = Get-EnhancementsList $c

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

$json = ConvertTo-Json -InputObject $tooltips -Depth 4 -Compress
$jsOut = "/* Auto-generated from wiki_exports/master_items.json via Scripts/build_item_tooltips.ps1 */`nconst ITEM_TOOLTIPS = $json;"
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
