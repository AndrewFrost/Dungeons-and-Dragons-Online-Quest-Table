# Generates JavaScript/monster_Manual.js powered by DDO Wiki's full Category:Bestiary export:
#   1) MONSTER_MANUAL_TYPES          (all 95 official Monster Manual entries from Prologue..Volume 9)
#   2) BESTIARY_SUBRACE_TO_MM        (display sub-race/race -> official Monster Manual family mapping)
#   3) DEFAULT_QUEST_MONSTER_KILLS   (official MM Exterminator kills per quest, tier-aware)
#   4) DEFAULT_QUEST_MONSTER_UNIQUES (exact non-rare Bestiary unique counts per official MM type)
#   5) DEFAULT_QUEST_OPTIONAL_UNIQUES(optional objective boss/rare unique counts per official MM type)
#   6) DEFAULT_QUEST_BESTIARY_ENEMIES(exact sub-race/race enemy roster per quest: kills, types, MM link, samples)
#   7) DEFAULT_QUEST_WIKI_DR         (exact stat-block DR, Magic -20% Mantle, Golem Energy Abs, Heals & Immunities)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

# 1. Load 95 official Monster Manual definitions
$mmPath = Join-Path $root 'wiki_exports\monster_manual_volumes.json'
$mmRaw = Get-Content $mmPath -Raw | ConvertFrom-Json

$mmTypes = New-Object System.Collections.ArrayList
$mmByLower = @{}
foreach ($p in $mmRaw.query.pages) {
    if ($p.missing -or -not $p.revisions) { continue }
    $c = $p.revisions[0].slots.main.content
    foreach ($m in [regex]::Matches($c, '\{\{Monster Manual/row\|([^}]+)\}\}')) {
        $kv = @{}
        foreach ($part in ($m.Groups[1].Value -split '\|')) {
            if ($part -match '^([^=]+)=(.*)$') { $kv[$matches[1].Trim()] = $matches[2].Trim() }
        }
        $vol = if ($kv.ContainsKey('volume') -and $kv['volume'] -match '\d+') { [int]$matches[0] } else { 0 }
        $name = $kv['monster']
        $group = $kv['group']
        $cHunt = if ($kv['cHunt'] -match '\d+') { [int]($kv['cHunt'] -replace '[^0-9]', '') } else { 0 }
        $cSlay = if ($kv['cSlay'] -match '\d+') { [int]($kv['cSlay'] -replace '[^0-9]', '') } else { 1200 }
        $obj = [ordered]@{ name = $name; group = $group; vol = $vol; cHunt = $cHunt; cSlay = $cSlay }
        [void]$mmTypes.Add($obj)
        $mmByLower[$name.ToLowerInvariant()] = $name
    }
}
$sortedTypes = @($mmTypes | Sort-Object { $_.vol }, { $_.name })

# Common wiki spelling variations in |MM type= -> canonical official MM name
$mmAlias = @{
    'hellhound' = 'Hell Hound'
    'hellhounds' = 'Hell Hound'
    'fleshrender' = 'Flesh Render'
    'drow elf' = 'Drow'
    'drow scorpion' = 'Scorrow'
    'living spell' = 'Living Spell'
    'spell' = 'Living Spell'
    'plant creature' = 'Monstrous Plant'
    'plant' = 'Monstrous Plant'
    'yuan-ti' = 'Yuan-ti'
    'muckman' = 'Mudman'
}

function Resolve-OfficialMM([string]$rawMm) {
    if (-not $rawMm) { return '' }
    $s = ($rawMm -replace '\[\[([^|\]]+\|)?([^\]]+)\]\]', '$2').Trim()
    if (-not $s) { return '' }
    if ($s -match '(?i)^(?:missing|event\s*only|unknown|none|n/a|bug|\?|-)') { return '' }
    $s = ($s -replace '\s*\(.*?\)\s*', ' ').Trim()
    $low = $s.ToLowerInvariant()
    if ($mmByLower.ContainsKey($low)) { return $mmByLower[$low] }
    if ($mmAlias.ContainsKey($low)) { return $mmAlias[$low] }
    return ''
}

function Clean-WikiLabel([string]$txt) {
    if (-not $txt) { return '' }
    $s = $txt -replace '\[\[([^|\]]+\|)?([^\]]+)\]\]', '$2'
    $s = $s -replace '\{\{[^}]+\}\}', ''
    $s = $s -replace '<[^>]+>', ''
    $s = ($s -replace '\s+', ' ').Trim()
    # Normalize minor spelling inconsistencies in sub-race labels
    if ($s -eq 'Hellhound') { $s = 'Hell Hound' }
    elseif ($s -eq 'Fleshrender') { $s = 'Flesh Render' }
    elseif ($s -eq 'Drow Elf') { $s = 'Drow' }
    return $s
}

# 2. Load quest wikitext solely for onslaught/conquest/aggression kill budgets
$wikiByTitle = @{}
$wikiByLower = @{}
foreach ($src in @('wiki_exports\master_quests.json','wiki_exports\update_81_demogorgon.json')) {
    $fp = Join-Path $root $src
    if (-not (Test-Path $fp)) { continue }
    $obj = Get-Content $fp -Raw | ConvertFrom-Json
    foreach ($p in $obj.pages) {
        if ($p.title -and $p.content) {
            $wikiByTitle[$p.title] = $p.content
            $wikiByLower[$p.title.ToLowerInvariant()] = $p.content
        }
    }
    if ($obj.redirects) {
        foreach ($prop in $obj.redirects.PSObject.Properties) {
            $to = [string]$prop.Value
            if ($wikiByTitle.ContainsKey($to) -and -not $wikiByTitle.ContainsKey($prop.Name)) {
                $wikiByTitle[$prop.Name] = $wikiByTitle[$to]
                $wikiByLower[$prop.Name.ToLowerInvariant()] = $wikiByTitle[$to]
            }
        }
    }
}
$msPath = Join-Path $root 'wiki_exports\missing_and_special_quests.json'
if (Test-Path $msPath) {
    $ms = Get-Content $msPath -Raw | ConvertFrom-Json
    foreach ($p in $ms.query.pages) {
        if (-not $p.missing -and $p.revisions) {
            $c = $p.revisions[0].slots.main.content
            $wikiByTitle[$p.title] = $c
            $wikiByLower[$p.title.ToLowerInvariant()] = $c
        }
    }
}

# 3. Load Bestiary monsters (6,473 parsed {{Monster}} entries)
$bestiaryPath = Join-Path $root 'wiki_exports\bestiary_monsters.json'
if (-not (Test-Path $bestiaryPath)) { throw "Missing $bestiaryPath" }
$bestiary = Get-Content $bestiaryPath -Raw | ConvertFrom-Json

# Helper: extract normalized DR / Mantle / Energy Abs / Heals / Immunities from a Bestiary monster
# NOTE ON LEGACY DR/X CONVERSION: Older wiki pages using free-text "DR/..." or "{{DR|amount|type}}"
# are normalized to DDO's modern percentage DR system (-50% material/alignment, -25% physical or DR/-)
# and tagged internally with a subtle verification note so they can be reviewed in-game if needed.
$materialTokens = @('Adamantine','Silver','Cold Iron','Byeshk','Good','Evil','Lawful','Chaotic','Crystal','Epic','Mithral','Flamestouched Iron')
$specialBypassByTitle = @{
    'Xy''zzy'                       = 'Special bypass: Impervious to player damage/spells until weakened to 25% HP by her own Spawn (charmed Thaarak Hounds); permanent Lawful DR & all-elemental immunity afterward.'
    'The Relentless Killer'         = 'Special bypass: Heavy DR & elemental absorption — hit with any Light damage to suppress for several seconds.'
    'Toven d''Cannith'              = 'Special bypass: Immune to all damage while his Warforged Titans remain active — destroy both Titans simultaneously to drop his shield.'
    'Warforged Titan'               = 'Special bypass: Mostly invulnerable to direct damage — use the pillar/laser crystals to weaken & damage him.'
    'Vrock Abjuror'                 = 'Special bypass: High magic/ranged resistance (suppressed after a few hits); projects an Unbreakable Forcefield onto nearby Demons until slain.'
    'General Xanti''lar'            = 'Special bypass: Captive Elemental & Mephit minions grant heavy Stoneskin, Fire Shield, Regeneration & SR until slain.'
    'Aurgloroasa'                   = 'Special bypass: Rising Power — each living Cult Deathlord grants +20% all-damage resistance (up to 5).'
    'Arach''s Knight'               = 'Special bypass: Reactive Shielding — healed by Acid and specific spells depending on his hounds'' statuses.'
    'Shai'                          = 'Special bypass: Invulnerable ward while any Netherese Orb is active — destroy the Orbs first.'
    'Conjoined Abishai Devastator'  = 'Special bypass: Shifts elemental forms — healed by active form''s element; opposite element deals 150% damage and suppresses regen.'
    'Sor''jek Incanni'              = 'Special bypass (Legendary): Adamantine + Epic while unweakened; weakens to Adamantine once weakened.'
    'Crateos'                       = 'Special mechanic: Immune to Force, Light, and all Alignment damage — use physical or standard elemental damage.'
    'Vigilant Sword'                = 'Special mechanic: Healed by Force and varying elemental attacks — use physical/untyped damage.'
    'Ausha'                         = 'Special mechanic: Invulnerable to most damage while Whirlwind is active.'
    'Nishan'                        = 'Special mechanic: Invulnerable to most damage while Whirlwind is active.'
    'Anogoreth'                     = 'Special mechanic: Takes half damage from attacks; regeneration negated by Good damage.'
    'Strahd''s Animated Armor'      = 'Special mechanic: Healed by Negative energy (incl. Death Aura); immune to Pale Master Unholy Avatar.'
}
function Extract-MonsterSpecialNote($m) {
    $t = ([string]$m.title).Trim()
    if ($specialBypassByTitle.ContainsKey($t)) { return $specialBypassByTitle[$t] }
    $q = if ($m.qualities) { [string]$m.qualities } else { '' }
    $race = Clean-WikiLabel ([string]$m.race)
    if ($race -eq 'Helmed Horror' -and $q -match '(?i)corresponding\s+element') {
        return 'Special mechanic: Immune to Force and healed by its corresponding active elemental aura.'
    }
    if ($q -match '(?i)Troll\s+Regeneration\s*\(suppressed\s+by\s+Acid\s+or\s+Fire\)') {
        return 'Regeneration suppressed by Fire or Acid damage.'
    }
    if ($q -match '(?i)Good/Crystal') {
        return 'Crystal DR bypass: both Gem and Glass weapons count as Crystal.'
    }
    return ''
}

function Parse-DrTokenString([string]$rawArg, [scriptblock]$addDef, [string]$detailNote, [string]$tierScope) {
    if (-not $rawArg) { return }
    $rawParts = $rawArg -split '[/,+]|\band\b' | ForEach-Object { $_.Trim() } | Where-Object { $_ }
    $normParts = New-Object System.Collections.Generic.List[string]
    $hasUnbypass = $false
    foreach ($rp in $rawParts) {
        $low = $rp.ToLowerInvariant()
        if ($low -in @('magic','none','?','unknown','variable','varies')) { continue }
        if ($low -eq '-' -or $low -eq 'unbypassable') { $hasUnbypass = $true; continue }
        $mapped = switch -Regex ($low) {
            '^bludgeon'    { 'Bludgeon'; break }
            '^slash'       { 'Slashing'; break }
            '^pierc'       { 'Piercing'; break }
            '^adamant'     { 'Adamantine'; break }
            '^mithr[ai]l'  { 'Mithral'; break }
            '^silver'      { 'Silver'; break }
            '^cold\s*iron' { 'Cold Iron'; break }
            '^byeshk'      { 'Byeshk'; break }
            '^good'        { 'Good'; break }
            '^evil'        { 'Evil'; break }
            '^lawful'      { 'Lawful'; break }
            '^chaotic'     { 'Chaotic'; break }
            '^crystal'     { 'Crystal'; break }
            '^epic'        { 'Epic'; break }
            default        { '' }
        }
        if ($mapped -and -not $normParts.Contains($mapped)) { $normParts.Add($mapped) }
    }
    if ($normParts.Count -gt 0) {
        # Canonical order: Material -> Physical -> Alignment -> Epic
        $rank = @{ 'Adamantine'=1; 'Mithral'=2; 'Silver'=3; 'Cold Iron'=4; 'Byeshk'=5; 'Crystal'=6; 'Bludgeon'=7; 'Slashing'=8; 'Piercing'=9; 'Good'=10; 'Evil'=11; 'Lawful'=12; 'Chaotic'=13; 'Epic'=14 }
        $ordered = @($normParts | Sort-Object { if ($rank.ContainsKey($_)) { $rank[$_] } else { 99 } })
        $label = $ordered -join ' + '
        $isMat = $false
        foreach ($op in $ordered) { if ($materialTokens -contains $op) { $isMat = $true; break } }
        $dNote = $detailNote
        if ($ordered -contains 'Crystal' -and -not $dNote) {
            $dNote = '50% physical DR (bypass: ' + $label + ' — both Gem and Glass weapons count as Crystal)'
        }
        if ($isMat) { & $addDef $label 'mat' 50 $dNote $tierScope }
        else        { & $addDef $label 'phys' 25 $dNote $tierScope }
    }
    # Preserve DR/- even when combined in a dual-layer tag like Good/Silver/- or Bludgeon/-
    if ($hasUnbypass) {
        & $addDef 'DR/-' 'unbypass' 25 $detailNote $tierScope
    }
}

function Extract-MonsterDefenses($m) {
    $defs = New-Object System.Collections.ArrayList
    $seen = New-Object 'System.Collections.Generic.HashSet[string]'
    $q = if ($m.qualities) { [string]$m.qualities } else { '' }
    $title = ([string]$m.title).Trim()
    $sub = Clean-WikiLabel ([string]$m.subrace)
    $race = Clean-WikiLabel ([string]$m.race)
    $specialNote = Extract-MonsterSpecialNote $m

    $addDef = {
        param([string]$bypass, [string]$kind, [int]$pct, [string]$detail, [string]$tierScope = '')
        $key = "$kind|$bypass|$tierScope"
        if ($seen.Add($key)) {
            [void]$defs.Add([PSCustomObject]@{ b = $bypass; k = $kind; p = $pct; d = $detail; ts = $tierScope })
        }
    }

    # A) Parse explicit {{Monster DR|...}} tags (omitting trivial Magic +1 weapon bypass)
    foreach ($dm in [regex]::Matches($q, '\{\{\s*Monster DR\s*\|([^}]+)\}\}')) {
        $rawArg = ($dm.Groups[1].Value -split '\|')[0].Trim()
        if (-not $rawArg) { continue }
        $ts = ''
        $dNote = ''
        if ($title -eq "Sor'jek Incanni" -and $rawArg -match '(?i)Epic|Adamantine') {
            $ts = 'legendary'
            $dNote = $specialNote
        } elseif ($title -eq "Xy'zzy" -and $rawArg -match '(?i)Epic|Lawful') {
            $dNote = $specialNote
        }
        Parse-DrTokenString $rawArg $addDef $dNote $ts
    }

    # A2) Legacy {{DR|amount|type}} and free-text DR/X entries (converted to modern % DR with internal verification note)
    $legacyNote = 'Converted from legacy wiki DR/X format to modern % DR — may need in-game verification.'
    foreach ($dm in [regex]::Matches($q, '\{\{\s*DR\s*\|([^}]+)\}\}')) {
        $pArgs = $dm.Groups[1].Value -split '\|'
        $rawArg = if ($pArgs.Count -ge 2) { $pArgs[1].Trim() } else { $pArgs[0].Trim() }
        Parse-DrTokenString $rawArg $addDef $legacyNote ''
    }
    $qNoTmpl = [regex]::Replace($q, '\{\{\s*(?:Monster\s+)?DR\s*\|[^}]*\}\}', '')
    $qNoTmplClean = [regex]::Replace($qNoTmpl, '\{\{\s*Xpcolors\|[^}]*\}\}', ' ')
    foreach ($fm in [regex]::Matches($qNoTmplClean, '(?i)\bDR\s*\d*\s*/\s*([A-Za-z\-][A-Za-z0-9\+\-\s,&/]{0,36}?)(?:[.;\r\n\|}<)]|$)')) {
        $rawF = $fm.Groups[1].Value.Trim()
        if ($rawF -match '^\d+$') { continue }
        # Handle "DR/Good and DR/Silver" as separate bypasses when explicit "and DR/" appears
        if ($rawF -match '(?i)^([A-Za-z\s]+?)\s+and\s+DR\s*/\s*([A-Za-z\s]+)$') {
            Parse-DrTokenString $matches[1].Trim() $addDef $legacyNote ''
            Parse-DrTokenString $matches[2].Trim() $addDef $legacyNote ''
        } else {
            Parse-DrTokenString $rawF $addDef $legacyNote ''
        }
    }

    # B) Dispellable Mantle of Invulnerability (+25 MRR -> Magic -20%)
    if ($q -match '(?i)Mantle\s+of\s+Invulnerability') {
        & $addDef 'Magic -20%' 'mantle' 20 '' ''
    }

    # C) Incorporeal / Ghost Touch (50%)
    if ($q -match '(?i)\bIncorporeal\b|\bGhost\s+Touch\b' -or $race -in @('Wraith','Shadow','Forgewraith','Quell','Ghost','Spectre','Poltergeist','Shade','Gallows Speaker')) {
        & $addDef 'Ghost Touch' 'incorp' 50 '' ''
    }

    # D) Elemental & Force Healing Absorptions (explicit wiki text first, then standard golem defaults)
    $explicitHeal = $false
    if ($q -match '(?i)(?:partially\s+|greatly\s+)?heal(?:ed|s)?\s+(?:by|from)\s+[^.;,\r\n]*\bfire\b|\bfire\s+(?:damage\s+)?heals') {
        & $addDef 'Fire Absorbs' 'absorb' 100 '' ''; $explicitHeal = $true
    }
    if ($q -match '(?i)(?:partially\s+|greatly\s+)?heal(?:ed|s)?\s+(?:by|from)\s+[^.;,\r\n]*\bacid\b|\bacid\s+(?:damage\s+)?heals') {
        & $addDef 'Acid Absorbs' 'absorb' 100 '' ''; $explicitHeal = $true
    }
    if ($q -match '(?i)(?:partially\s+|greatly\s+)?heal(?:ed|s)?\s+(?:by|from)\s+[^.;,\r\n]*\b(?:electr\w*|lightning)\b|\b(?:electr\w*|lightning)\s+(?:damage\s+)?heals') {
        & $addDef 'Elec Absorbs' 'absorb' 100 '' ''; $explicitHeal = $true
    }
    if ($q -match '(?i)(?:partially\s+|greatly\s+)?heal(?:ed|s)?\s+(?:by|from)\s+[^.;,\r\n]*\bcold\b|\bcold\s+(?:damage\s+)?heals') {
        & $addDef 'Cold Absorbs' 'absorb' 100 '' ''; $explicitHeal = $true
    }
    if ($q -match '(?i)(?:partially\s+|greatly\s+)?heal(?:ed|s)?\s+(?:by|from)\s+[^.;,\r\n]*\bpoison\b|\bpoison\s+(?:damage\s+)?heals') {
        & $addDef 'Poison Absorbs' 'absorb' 100 '' ''; $explicitHeal = $true
    }
    if ($q -match '(?i)(?:partially\s+|greatly\s+)?heal(?:ed|s)?\s+(?:by|from)\s+[^.;,\r\n]*\bforce\b|\bforce\s+(?:damage\s+)?heals') {
        & $addDef 'Force Absorbs' 'absorb' 100 $specialNote ''; $explicitHeal = $true
    }
    if ($q -match '(?i)healed\s+by\s+(?:current\s+form|(?:its\s+)?corresponding\s+element)|heals?\s+from\s+[^.;\r\n]*varying\s+elemental') {
        $elemHealNote = if ($specialNote) { $specialNote } else { 'Absorbs (healed by) its active/corresponding elemental form or aura.' }
        & $addDef 'Elem Absorbs' 'absorb' 100 $elemHealNote ''
        $explicitHeal = $true
    }
    if (-not $explicitHeal) {
        if ($sub -eq 'Iron Golem')      { & $addDef 'Fire Absorbs' 'absorb' 100 '' '' }
        elseif ($sub -eq 'Clay Golem')  { & $addDef 'Acid Absorbs' 'absorb' 100 '' '' }
        elseif ($sub -eq 'Flesh Golem') { & $addDef 'Elec Absorbs' 'absorb' 100 '' '' }
    }

    # E) Broad/All-Element Energy Absorption (~50% reduced spell damage — strictly nearly-all elements only, never 1-2 elements!)
    $isMagicWisp = ($race -eq "Will o' Wisp") -and ($title -ne "Vorkin's Ghost")
    $hasBroadMagicAbs = ($q -match '(?i)Immunity\s+to\s+Magic|Magic\s+Immunity|50%\s+(?:absorption|resistance)\s+to\s+all\s+elemental|large\s+amount\s+of\s+damage\s+reduction\s+and\s+elemental\s+absorption')
    if ($hasBroadMagicAbs -or $sub -in @('Iron Golem','Clay Golem','Flesh Golem','Stone Golem') -or $race -eq 'Arcane Ooze' -or $isMagicWisp) {
        $eNote = switch ($sub) {
            'Iron Golem'  { 'Iron Golem Energy Abs. (~50% spell reduction; Force, Untyped, Sonic & Rust bypass; Elec slows)' }
            'Clay Golem'  { 'Clay Golem Energy Abs. (~50% spell reduction; Force, Untyped & Disintegrate bypass; Cold slows)' }
            'Flesh Golem' { 'Flesh Golem Energy Abs. (~50% spell reduction; Force, Untyped & Sonic bypass; Fire & Cold slow)' }
            'Stone Golem' { 'Stone Golem Energy Abs. (~50% spell reduction; Force, Untyped, Sonic & Slow/Transmute bypass)' }
            default       {
                if ($specialNote) { $specialNote }
                elseif ($isMagicWisp) { "Will-o'-Wisp Magic/Energy Absorption (Imm. Elec/Acid, 50% Fire/Cold, Light/Sonic absorbed; Force bypasses & deals bonus damage)" }
                else { 'Broad Magic / Energy Absorption (~50% reduced damage from nearly all elemental spells; Force/Untyped/weapons bypass)' }
            }
        }
        & $addDef 'Energy Abs. -50%' 'spell' 50 $eNote ''
    }

    # F) Elemental, Force, Light, Sonic, Poison & Alignment Immunities
    # Parse each "Immune/Immunity to ..." segment safely by cutting off before resist/vuln/other traits
    $qClean = $q -replace '\[\[([^|\]]+\|)?([^\]]+)\]\]', '$2'
    $typeCleanLocal = Clean-WikiLabel ([string]$m.type)

    $immSegments = New-Object System.Collections.ArrayList
    foreach ($im in [regex]::Matches($qClean, '(?i)(?:(Epic|Legendary)\s*:\s*)?immun\w*\s+to\s+([^.;\r\n]+)')) {
        $tsSeg = ''
        if ($im.Groups[1].Value -match '(?i)Epic') { $tsSeg = 'epic_plus' }
        elseif ($im.Groups[1].Value -match '(?i)Legendary') { $tsSeg = 'legendary' }
        $seg = $im.Groups[2].Value
        $seg = $seg -replace '(?i)(?:,?\s*(?:resist|vulnerab|weak|spell\s+resist|dr\b|teleport|fast\s+heal|regeneration|see\s+invis|aura|evasion|sneak|true\s+see|blessing|elemental\s+traits|undead\s+traits|construct\s+traits|ooze\s+traits|inanimate|mind\s+block|airborne|heatwave|attacks\s+are|healed\s+by|heals\s+from|blur|may\s+summon|mantle|disintegrate|iron\s+golem|{{|C:Monsters)).*$', ''
        if ($seg.Trim()) { [void]$immSegments.Add([PSCustomObject]@{ text = $seg; ts = $tsSeg }) }
    }
    foreach ($segObj in $immSegments) {
        $seg = $segObj.text
        $tsSeg = $segObj.ts
        if ($seg -match '(?i)\ball\s+elemental\s+damage\b') {
            & $addDef 'Fire Immune' 'imm' 100 $specialNote $tsSeg
            & $addDef 'Cold Immune' 'imm' 100 $specialNote $tsSeg
            & $addDef 'Elec Immune' 'imm' 100 $specialNote $tsSeg
            & $addDef 'Acid Immune' 'imm' 100 $specialNote $tsSeg
        }
        if ($seg -match '(?i)\bfire\b') { & $addDef 'Fire Immune' 'imm' 100 '' $tsSeg }
        if ($seg -match '(?i)\bcold\b') { & $addDef 'Cold Immune' 'imm' 100 '' $tsSeg }
        if ($seg -match '(?i)\b(?:electr\w*|lightning)\b') { & $addDef 'Elec Immune' 'imm' 100 '' $tsSeg }
        if ($seg -match '(?i)\bacid\b') { & $addDef 'Acid Immune' 'imm' 100 '' $tsSeg }
        if ($seg -match '(?i)\bpoison\b') { & $addDef 'Poison Immune' 'imm' 100 '' $tsSeg }
        if ($seg -match '(?i)\bsonic\b') { & $addDef 'Sonic Immune' 'imm' 100 '' $tsSeg }
        if ($seg -match '(?i)\bforce\b') { & $addDef 'Force Immune' 'imm' 100 $specialNote $tsSeg }
        if ($seg -match '(?i)\blight\b') { & $addDef 'Light Immune' 'imm' 100 $specialNote $tsSeg }
        if ($seg -match '(?i)\balignment\s+damage\b') {
            & $addDef 'Align Immune' 'imm' 100 $specialNote $tsSeg
        } else {
            if ($seg -match '(?i)\bgood(?:\s+damage)?\b') { & $addDef 'Good Immune' 'imm' 100 '' $tsSeg }
            if ($seg -match '(?i)\bevil(?:\s+damage)?\b') { & $addDef 'Evil Immune' 'imm' 100 '' $tsSeg }
            if ($seg -match '(?i)\b(?:axiomatic|lawful(?:\s+damage)?)\b') { & $addDef 'Lawful Immune' 'imm' 100 '' $tsSeg }
            if ($seg -match '(?i)\b(?:anarchic|chaotic(?:\s+damage)?)\b') { & $addDef 'Chaotic Immune' 'imm' 100 '' $tsSeg }
        }
    }
    # Catch reversed "<Element> Immunity" phrasing as well
    if ($qClean -match '(?i)\bfire\s+immunit') { & $addDef 'Fire Immune' 'imm' 100 '' '' }
    if ($qClean -match '(?i)\bcold\s+immunit') { & $addDef 'Cold Immune' 'imm' 100 '' '' }
    if ($qClean -match '(?i)\b(?:electr\w*|lightning)\s+immunit') { & $addDef 'Elec Immune' 'imm' 100 '' '' }
    if ($qClean -match '(?i)\bacid\s+immunit') { & $addDef 'Acid Immune' 'imm' 100 '' '' }
    if ($qClean -match '(?i)\bpoison\s+immunit') { & $addDef 'Poison Immune' 'imm' 100 '' '' }
    if ($qClean -match '(?i)\bsonic\s+immunit') { & $addDef 'Sonic Immune' 'imm' 100 '' '' }
    if ($qClean -match '(?i)\bforce\s+immunit') { & $addDef 'Force Immune' 'imm' 100 $specialNote '' }
    if ($qClean -match '(?i)\blight\s+immunit') { & $addDef 'Light Immune' 'imm' 100 $specialNote '' }

    # Well-established baseline immunities when a monster's wiki qualities omitted them
    if ($race -in @('Fire Elemental','Efreet','Hell Hound','Hellhound','Salamander','Red Dragon','Devil') -or $sub -in @('Fire Giant','Fire Mephit','Fire Reaver','Red Abishai','Bearded Devil','Horned Devil','Orthon','Pit Fiend','Hellcat','Forgewraith')) {
        & $addDef 'Fire Immune' 'imm' 100 '' ''
    }
    if ($race -in @('Water Elemental','Ice Elemental','White Dragon','Lich','Wheep') -or $sub -in @('Frost Giant','Ice Mephit','Ice Flenser','Ice Spider','White Abishai')) {
        & $addDef 'Cold Immune' 'imm' 100 '' ''
    }
    if ($race -in @('Air Elemental','Blue Dragon','Demon','Lich','Eladrin','Bralani Eladrin','Ghaele Eladrin') -or $sub -in @('Blue Abishai','Dretch','Hezrou','Glabrezu','Marilith','Succubus','Flesh Render','Ice Flenser','Fire Reaver','Draegloth','Air Mephit')) {
        & $addDef 'Elec Immune' 'imm' 100 '' ''
    }
    if ($race -in @('Black Dragon','Yugoloth') -or $sub -in @('Black Abishai','Acid Mephit')) {
        & $addDef 'Acid Immune' 'imm' 100 '' ''
    }
    if ($typeCleanLocal -in @('Undead','Construct','Elemental','Ooze','Plant') -or $race -in @('Devil','Demon','Abishai','Yugoloth','Golem','Living Spell','Warforged','Iron Defender','Magefire Cannon','Warforged Titan','Animated Object')) {
        & $addDef 'Poison Immune' 'imm' 100 '' ''
    }

    # G) Collapse all-4 alignment immunities on one monster into Align Immune, and Absorption supersedes Immunity
    $alignFour = @('Good Immune','Evil Immune','Lawful Immune','Chaotic Immune')
    $alignHitCount = 0
    foreach ($d in $defs) { if ($d.k -eq 'imm' -and $alignFour -contains $d.b) { $alignHitCount++ } }
    if ($alignHitCount -eq 4) {
        $collapsed = New-Object System.Collections.ArrayList
        foreach ($d in $defs) {
            if ($d.k -eq 'imm' -and $alignFour -contains $d.b) { continue }
            [void]$collapsed.Add($d)
        }
        $defs = $collapsed
        & $addDef 'Align Immune' 'imm' 100 $specialNote ''
    }
    $healsMap = @{ 'Fire Absorbs'='Fire Immune'; 'Acid Absorbs'='Acid Immune'; 'Elec Absorbs'='Elec Immune'; 'Cold Absorbs'='Cold Immune'; 'Poison Absorbs'='Poison Immune'; 'Force Absorbs'='Force Immune' }
    $suppressed = New-Object 'System.Collections.Generic.HashSet[string]'
    foreach ($d in $defs) {
        if ($d.k -eq 'absorb' -and $healsMap.ContainsKey($d.b)) { [void]$suppressed.Add($healsMap[$d.b]) }
    }
    if ($suppressed.Count -gt 0) {
        $filtered = New-Object System.Collections.ArrayList
        foreach ($d in $defs) {
            if ($d.k -eq 'imm' -and $suppressed.Contains($d.b)) { continue }
            [void]$filtered.Add($d)
        }
        return $filtered
    }
    return $defs
}

# Pre-index Bestiary monsters by habitat (lower-cased) + build displayGroup -> MM map
$habIndex = @{}
$objDrIndex = @{}
$subraceMmVotes = @{}
$monsterCountIndexed = 0
$combatObjectives = @('Unstable Portal','Unstable Planar Gateway','Power Relay')

foreach ($m in $bestiary.monsters) {
    $raceClean = Clean-WikiLabel ([string]$m.race)
    $subClean  = Clean-WikiLabel ([string]$m.subrace)
    $typeClean = Clean-WikiLabel ([string]$m.type)
    $mTitle    = ([string]$m.title).Trim()
    if ($raceClean -eq 'Inanimate Object' -or ($typeClean -eq 'None' -and -not $subClean)) {
        # Combat-relevant portal/relay targets feed quest DR info only (never cluttering Monster Kills)
        if ($combatObjectives -contains $mTitle) {
            $oDefs = Extract-MonsterDefenses $m
            if ($oDefs.Count -gt 0) {
                foreach ($h in $m.habitats) {
                    if ($h.historical -and ([string]$h.historical -match '(?i)true|yes')) { continue }
                    $qName = ([string]$h.quest).Trim()
                    if (-not $qName) { continue }
                    $qLow = $qName.ToLowerInvariant()
                    if (-not $objDrIndex.ContainsKey($qLow)) { $objDrIndex[$qLow] = New-Object System.Collections.ArrayList }
                    [void]$objDrIndex[$qLow].Add([PSCustomObject]@{ name = $mTitle; defs = $oDefs })
                }
            }
        }
        continue
    }

    $dispGroup = if ($subClean) { $subClean } elseif ($raceClean) { $raceClean } elseif ($typeClean) { $typeClean } else { 'Other' }
    $mmOfficial = Resolve-OfficialMM ([string]$m.mmType)

    if ($mmOfficial) {
        if (-not $subraceMmVotes.ContainsKey($dispGroup)) { $subraceMmVotes[$dispGroup] = @{} }
        $subraceMmVotes[$dispGroup][$mmOfficial] = [int]$subraceMmVotes[$dispGroup][$mmOfficial] + 1
    }

    $isNamed = ([string]$m.named -match '(?i)^(yes|true|red|orange|purple|yellow)') -or ([string]$m.boss -match '(?i)^(yes|true|red|orange|purple|orange)')
    $isBoss  = ([string]$m.boss -match '(?i)^(yes|true|red|orange|purple)') -or ([string]$m.color -match '(?i)^(red|purple)')
    $isRare  = ([string]$m.rare -match '(?i)^(yes|true)')
    $defs    = Extract-MonsterDefenses $m
    $spNote  = Extract-MonsterSpecialNote $m

    foreach ($h in $m.habitats) {
        if ($h.historical -and ([string]$h.historical -match '(?i)true|yes')) { continue }
        $qName = ([string]$h.quest).Trim()
        if (-not $qName) { continue }
        $qLow = $qName.ToLowerInvariant()
        if (-not $habIndex.ContainsKey($qLow)) {
            $habIndex[$qLow] = New-Object System.Collections.ArrayList
        }
        $effCr = if ($h.cr) { [string]$h.cr } else { [string]$m.cr }
        $hNote = if ($h.note) { [string]$h.note } else { '' }
        [void]$habIndex[$qLow].Add([PSCustomObject]@{
            title       = $mTitle
            name        = if ($m.name) { [string]$m.name } else { $mTitle }
            group       = $dispGroup
            race        = $raceClean
            subrace     = $subClean
            mm          = $mmOfficial
            named       = $isNamed
            boss        = $isBoss
            rare        = $isRare
            note        = $hNote
            specialNote = $spNote
            cr          = $effCr
            defs        = $defs
        })
    }
    $monsterCountIndexed++
}

# Majority-vote BESTIARY_SUBRACE_TO_MM map (only for sub-races/races that consistently map to an official MM entry)
$subraceToMm = [ordered]@{}
foreach ($g in ($subraceMmVotes.Keys | Sort-Object)) {
    $top = $subraceMmVotes[$g].GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 1
    if ($top -and $top.Value -ge 1) {
        $subraceToMm[$g] = $top.Key
    }
}

# 4. Load JSON_Table.js quests
$tablePath = Join-Path $root 'JavaScript\JSON_Table.js'
$tableTxt = [IO.File]::ReadAllText($tablePath)
$sIdx = $tableTxt.IndexOf('let table_Body_Array = ')
$rows = ($tableTxt.Substring($sIdx + 23).Trim().TrimEnd(';')) | ConvertFrom-Json

$defaultKillsById     = [ordered]@{}
$defaultUniquesById   = [ordered]@{}
$defaultOptUniquesById= [ordered]@{}
$defaultBestiaryById  = [ordered]@{}
$defaultWikiDrById    = [ordered]@{}
$defaultKillTotalsById= [ordered]@{}

$matchedBestiaryQuests = 0
$totalBestiaryGroups = 0
$totalWikiDrPills = 0
$optUniqueMapped = 0

$drKindOrder = @{ 'mantle'=0; 'absorb'=1; 'spell'=2; 'mat'=3; 'incorp'=4; 'imm'=5; 'unbypass'=6; 'phys'=7 }

foreach ($r in $rows) {
    if ($r.adventure_Type -in @('Non-Adventure','Adventure Area')) { continue }
    $name = [string]$r.adventure_Name
    $tier = [string]$r.adventure_Tier
    $qid  = "${tier}::${name}"

    $rawSlug = if ($r.adventure_Link) { ([string]$r.adventure_Link -replace '^https://ddowiki\.com/page/', '') -replace '_', ' ' } else { '' }
    $slug = if ($rawSlug) { [Uri]::UnescapeDataString($rawSlug) } else { '' }

    # Prefer tier-specific Bestiary habitat first, then exact quest title / wiki slug
    $cands = New-Object System.Collections.Generic.List[string]
    if ($tier -eq 'Legendary') {
        $cands.Add("$name (Legendary)")
        if (-not ($name -match '^Legendary\s')) { $cands.Add("Legendary $name") }
    } elseif ($tier -eq 'Epic') {
        $cands.Add("$name (Epic)")
        if (-not ($name -match '^Epic\s')) { $cands.Add("Epic $name") }
    }
    $cands.Add($name)
    if ($slug) { $cands.Add($slug) }
    $cands.Add("$name (quest)")
    $stripped = $name -replace '^(?:Epic|Legendary)\s+', ''
    if ($stripped -ne $name) { $cands.Add($stripped) }
    if ($slug) {
        $slugStripped = $slug -replace '\s*\((?:quest|epic|legendary)\)$', ''
        if ($slugStripped -ne $slug) { $cands.Add($slugStripped) }
    }

    $habKey = $null
    foreach ($cand in $cands) {
        if (-not $cand) { continue }
        $cl = $cand.ToLowerInvariant()
        if ($habIndex.ContainsKey($cl)) { $habKey = $cl; break }
    }
    if (-not $habKey) { continue }

    # Filter monsters for this tier (excluding Epic/Legendary-only spawns from Heroic quests)
    $rawEntries = $habIndex[$habKey]
    $seenTitle = New-Object 'System.Collections.Generic.HashSet[string]'
    $questMonsters = New-Object System.Collections.ArrayList
    foreach ($e in $rawEntries) {
        if (-not $seenTitle.Add($e.title.ToLowerInvariant())) { continue }
        $noteLow = $e.note.ToLowerInvariant()
        if ($tier -eq 'Heroic' -and $noteLow -match '\b(?:epic|legendary)\s+only\b|\bon\s+(?:epic|legendary)\b') { continue }
        if ($tier -ne 'Heroic' -and $noteLow -match '\bheroic\s+only\b|\bon\s+heroic\b') { continue }

        if ($tier -eq 'Heroic' -and $e.cr) {
            $hasHeroicCr = $e.cr -match '(?i)(?:^|\|)\s*(?:solo|casual|normal|hard|elite)\s*=\s*\d'
            $hasEpicCr   = $e.cr -match '(?i)(?:^|\|)\s*(?:ecasual|enormal|ehard|eelite|epic|lcasual|lnormal|lhard|lelite|legendary)\s*=\s*\d'
            if ($hasEpicCr -and -not $hasHeroicCr) { continue }
        }
        [void]$questMonsters.Add($e)
    }
    if ($questMonsters.Count -eq 0) { continue }
    $matchedBestiaryQuests++

    # Determine estimated total typical kills from quest wiki onslaught / conquest / aggression or length
    $cWiki = $null
    if ($wikiByTitle.ContainsKey($name)) { $cWiki = $wikiByTitle[$name] }
    elseif ($wikiByLower.ContainsKey($name.ToLowerInvariant())) { $cWiki = $wikiByLower[$name.ToLowerInvariant()] }
    elseif ($slug -and $wikiByLower.ContainsKey($slug.ToLowerInvariant())) { $cWiki = $wikiByLower[$slug.ToLowerInvariant()] }

    $estTotal = 0
    $conqRaw = 0
    $onslRaw = 0
    if ($cWiki) {
        if ($cWiki -match '(?mi)^\s*\|\s*conquest\s*=\s*(\d+)') { $conqRaw = [int]$matches[1] }
        if ($cWiki -match '(?mi)^\s*\|\s*onslaught\s*=\s*(\d+)') { $onslRaw = [int]$matches[1] }
        if ($onslRaw -gt 0) { $estTotal = $onslRaw }
        elseif ($conqRaw -gt 0) { $estTotal = [int][Math]::Round($conqRaw * 0.67) }
        elseif ($cWiki -match '(?mi)^\s*\|\s*aggression\s*=\s*(\d+)') { $estTotal = [int]$matches[1] * 2 }
    }
    if ($estTotal -le 0) {
        switch ($r.adventure_Length) {
            'Short'     { $estTotal = 16 }
            'Medium'    { $estTotal = 28 }
            'Long'      { $estTotal = 44 }
            'Very Long' { $estTotal = 68 }
            default     { $estTotal = 24 }
        }
    }

    # Group spawning monsters by display sub-category (sub-race else race)
    $groups = [ordered]@{}
    $namedTotal = 0
    $regVariantWeightSum = 0
    $drAgg = @{}

    foreach ($qm in $questMonsters) {
        $isOptLike = $qm.rare -or ($qm.note -match '(?i)\b(?:optional|rare)\b')
        if (-not $groups.Contains($qm.group)) {
            $groups[$qm.group] = [PSCustomObject]@{
                group = $qm.group
                regCount = 0
                namedCount = 0
                optCount = 0
                baseTypes = 0
                mmVotes = @{}
                groupDr = @{}
                specialNotes = New-Object System.Collections.Generic.List[string]
                samples = New-Object System.Collections.Generic.List[string]
                bossSamples = New-Object System.Collections.Generic.List[string]
            }
        }
        $g = $groups[$qm.group]
        if ($isOptLike) {
            $g.optCount++
        } else {
            $g.baseTypes++
            if ($qm.named) { $g.namedCount++; $namedTotal++ }
            else           { $g.regCount++; $regVariantWeightSum++ }
        }
        if ($qm.mm) { $g.mmVotes[$qm.mm] = [int]$g.mmVotes[$qm.mm] + 1 }
        if ($qm.specialNote -and -not $g.specialNotes.Contains($qm.specialNote)) {
            $g.specialNotes.Add($qm.specialNote)
        }
        if ($qm.boss -or $qm.named) {
            if (-not $g.bossSamples.Contains($qm.name)) { $g.bossSamples.Add($qm.name) }
        } else {
            if (-not $g.samples.Contains($qm.name)) { $g.samples.Add($qm.name) }
        }

        # Aggregate exact wiki DR / Mantle / Energy Abs / Heals / Immunities (both per-group and quest-wide!)
        $srcLabel = if ($isOptLike) { "Optional/Rare: $($qm.name)" } elseif ($qm.boss) { "$($qm.name) (Boss)" } else { $qm.group }
        foreach ($d in $qm.defs) {
            if ($d.ts -eq 'legendary' -and $tier -ne 'Legendary') { continue }
            if ($d.ts -eq 'epic_plus' -and $tier -eq 'Heroic') { continue }
            $dk = "$($d.k)|$($d.b)"
            if (-not $g.groupDr.ContainsKey($dk)) {
                $g.groupDr[$dk] = [PSCustomObject]@{ b = $d.b; k = $d.k; p = $d.p; d = $d.d }
            } elseif ($d.d -and -not $g.groupDr[$dk].d) {
                $g.groupDr[$dk].d = $d.d
            }
            if (-not $drAgg.ContainsKey($dk)) {
                $drAgg[$dk] = [PSCustomObject]@{
                    b = $d.b; k = $d.k; p = $d.p; d = $d.d
                    sources = New-Object System.Collections.Generic.List[string]
                }
            }
            $rec = $drAgg[$dk]
            if ($d.d -and -not $rec.d) { $rec.d = $d.d }
            if ($rec.sources.Count -lt 6 -and -not $rec.sources.Contains($srcLabel)) {
                $rec.sources.Add($srcLabel)
            }
        }
    }

    # Include combat-objective portals/relays in quest-wide DR (without cluttering Monster Kills)
    if ($objDrIndex.ContainsKey($habKey)) {
        foreach ($obj in $objDrIndex[$habKey]) {
            $srcLabel = "$($obj.name) (Objective)"
            foreach ($d in $obj.defs) {
                $dk = "$($d.k)|$($d.b)"
                if (-not $drAgg.ContainsKey($dk)) {
                    $drAgg[$dk] = [PSCustomObject]@{
                        b = $d.b; k = $d.k; p = $d.p; d = $d.d
                        sources = New-Object System.Collections.Generic.List[string]
                    }
                }
                $rec = $drAgg[$dk]
                if ($d.d -and -not $rec.d) { $rec.d = $d.d }
                if ($rec.sources.Count -lt 6 -and -not $rec.sources.Contains($srcLabel)) {
                    $rec.sources.Add($srcLabel)
                }
            }
        }
    }

    # Distribute estimated typical kills across verified enemy groups
    $remBudget = [Math]::Max(0, $estTotal - $namedTotal)
    $isBossHeavyQuest = ($regVariantWeightSum -gt 0 -and $namedTotal -ge ($regVariantWeightSum * 3))
    $bestiaryList = New-Object System.Collections.ArrayList
    $mmKillMap = [ordered]@{}
    $mmUniqMap = [ordered]@{}

    foreach ($g in $groups.Values) {
        $regKills = if ($regVariantWeightSum -gt 0 -and $g.regCount -gt 0) {
            $rawShare = [int][Math]::Max($g.regCount, [Math]::Round($remBudget * ($g.regCount / $regVariantWeightSum)))
            if ($isBossHeavyQuest) {
                $capPerReg = [int][Math]::Max(4, [Math]::Round($estTotal / [Math]::Max(3, $groups.Count)))
                [Math]::Min($rawShare, $capPerReg)
            } else { $rawShare }
        } else { 0 }
        $estK = $regKills + $g.namedCount
        if ($estK -le 0 -and $g.optCount -gt 0) { $estK = 1 }

        $topMm = if ($g.mmVotes.Count -gt 0) { ($g.mmVotes.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 1).Key } else { '' }

        # Build complete list of all matching enemy entries in this quest (named/bosses first, then standard/optional)
        $sampList = New-Object System.Collections.Generic.List[string]
        foreach ($bs in $g.bossSamples) { if (-not $sampList.Contains($bs)) { $sampList.Add($bs) } }
        foreach ($rs in $g.samples)     { if (-not $sampList.Contains($rs)) { $sampList.Add($rs) } }

        $item = [ordered]@{
            g  = $g.group
            k  = $estK
            u  = $g.baseTypes
            mm = $topMm
        }
        if ($g.optCount -gt 0) { $item['o'] = $g.optCount }
        if ($sampList.Count -gt 0) { $item['n'] = @($sampList) }
        if ($g.specialNotes.Count -gt 0) { $item['nt'] = ($g.specialNotes -join ' | ') }
        if ($g.groupDr.Count -gt 0) {
            $gHealsPairs = @{ 'Fire Absorbs'='Fire Immune'; 'Acid Absorbs'='Acid Immune'; 'Elec Absorbs'='Elec Immune'; 'Cold Absorbs'='Cold Immune'; 'Poison Absorbs'='Poison Immune'; 'Force Absorbs'='Force Immune' }
            foreach ($hk in $gHealsPairs.Keys) {
                if ($g.groupDr.ContainsKey("absorb|$hk")) { $g.groupDr.Remove("imm|$($gHealsPairs[$hk])") }
            }
            $sortedGdr = @($g.groupDr.Values | Sort-Object -Property @{Expression={ if ($drKindOrder.ContainsKey($_.k)) { $drKindOrder[$_.k] } else { 9 } };Ascending=$true}, @{Expression={ $_.p };Descending=$true}, @{Expression={ $_.b };Ascending=$true})
            $drTuples = New-Object System.Collections.ArrayList
            foreach ($gd in $sortedGdr) {
                if ($gd.d) { [void]$drTuples.Add(@($gd.b, $gd.k, $gd.p, $gd.d)) }
                else       { [void]$drTuples.Add(@($gd.b, $gd.k, $gd.p)) }
            }
            $item['dr'] = @($drTuples)
        }
        [void]$bestiaryList.Add($item)

        # Roll up official MM kills & exact non-rare unique types into official Monster Manual maps
        if ($topMm) {
            $mmKillMap[$topMm] = [int]$mmKillMap[$topMm] + $estK
            if ($g.baseTypes -gt 0) {
                $mmUniqMap[$topMm] = [int]$mmUniqMap[$topMm] + $g.baseTypes
            }
        }
    }

    # Sort Bestiary groups: largest kill count desc, then MM entries first, then alphabetical (cap at 24)
    $sortedBestiary = @($bestiaryList | Sort-Object -Property @{Expression={ $_.k };Descending=$true}, @{Expression={ if ($_.mm) { 1 } else { 0 } };Descending=$true}, @{Expression={ $_.g };Ascending=$true} | Select-Object -First 24)
    $defaultBestiaryById[$qid] = $sortedBestiary
    $totalBestiaryGroups += $sortedBestiary.Count

    # Export [estTypicalSum, estMaxTotal, wikiConquestRaw] for quest-level Total & Max kill display
    $sumDispKills = 0
    foreach ($sb in $sortedBestiary) { $sumDispKills += [int]$sb.k }
    $estMaxTotal = if ($conqRaw -gt 0) { [int][Math]::Round($conqRaw / 0.8) } elseif ($onslRaw -gt 0) { [int][Math]::Round($onslRaw * 1.6) } else { [int][Math]::Round([Math]::Max($estTotal, $sumDispKills) * 1.45) }
    $estMaxTotal = [Math]::Max($estMaxTotal, $sumDispKills)
    $defaultKillTotalsById[$qid] = @($sumDispKills, $estMaxTotal, $conqRaw)

    if ($mmKillMap.Count -gt 0) {
        $sortedMmKills = [ordered]@{}
        foreach ($kv in ($mmKillMap.GetEnumerator() | Sort-Object Value -Descending)) {
            $sortedMmKills[$kv.Key] = $kv.Value
        }
        $defaultKillsById[$qid] = $sortedMmKills
    }
    if ($mmUniqMap.Count -gt 0) {
        $defaultUniquesById[$qid] = $mmUniqMap
    }

    # Match optional objectives directly against actual Bestiary enemies in this quest (by monster title, sub-race, or race)
    $optUniques = [ordered]@{}
    if ($r.optional_Objectives -and $r.optional_Objectives.Count -gt 0) {
        for ($oi = 0; $oi -lt $r.optional_Objectives.Count; $oi++) {
            $oTitle = [string]$r.optional_Objectives[$oi].title
            if (-not $oTitle) { continue }
            $oLow = $oTitle.ToLowerInvariant()
            $matchedMm = $null
            # 1) Direct match against an actual named/rare monster name in this quest!
            foreach ($qm in $questMonsters) {
                if (-not $qm.mm) { continue }
                $cleanM = ($qm.name -replace '\s*\(.*?\)$', '').Trim()
                if ($cleanM.Length -ge 4 -and $oLow.Contains($cleanM.ToLowerInvariant())) {
                    $matchedMm = $qm.mm; break
                }
            }
            # 2) Fallback: match sub-race/race/MM name mentioned in a kill-verb optional
            if (-not $matchedMm -and $oLow -match '\b(kill|slay|defeat|destroy|eliminate|vanquish|assassinate|hunt|dispatch|execute|end|stop|crush|clear|put down)\b') {
                foreach ($qm in $questMonsters) {
                    if (-not $qm.mm) { continue }
                    if (($qm.group.Length -ge 4 -and $oLow.Contains($qm.group.ToLowerInvariant())) -or ($qm.mm.Length -ge 4 -and $oLow.Contains($qm.mm.ToLowerInvariant()))) {
                        $matchedMm = $qm.mm; break
                    }
                }
            }
            if ($matchedMm) {
                $optUniques["$oi"] = @{ $matchedMm = 1 }
                $optUniqueMapped++
            }
        }
    }
    if ($optUniques.Count -gt 0) { $defaultOptUniquesById[$qid] = $optUniques }

    # Sort & store exact Wiki DR / Mantle / Energy Abs / Heals / Immunities (Heals supersedes same-element Imm.)
    if ($drAgg.Count -gt 0) {
        $qHealsPairs = @{ 'Fire Absorbs'='Fire Immune'; 'Acid Absorbs'='Acid Immune'; 'Elec Absorbs'='Elec Immune'; 'Cold Absorbs'='Cold Immune'; 'Poison Absorbs'='Poison Immune'; 'Force Absorbs'='Force Immune' }
        foreach ($hk in $qHealsPairs.Keys) {
            $immKey = "imm|$($qHealsPairs[$hk])"
            if ($drAgg.ContainsKey("absorb|$hk") -and $drAgg.ContainsKey($immKey)) {
                $drAgg.Remove($immKey)
            }
        }
        $sortedDr = @($drAgg.Values | Sort-Object -Property @{Expression={ if ($drKindOrder.ContainsKey($_.k)) { $drKindOrder[$_.k] } else { 9 } };Ascending=$true}, @{Expression={ $_.p };Descending=$true}, @{Expression={ $_.b };Ascending=$true})
        $drOut = New-Object System.Collections.ArrayList
        foreach ($d in $sortedDr) {
            $eOut = [ordered]@{ b = $d.b; k = $d.k; p = $d.p; s = ($d.sources -join ', ') }
            if ($d.d) { $eOut['d'] = $d.d }
            [void]$drOut.Add($eOut)
        }
        $defaultWikiDrById[$qid] = @($drOut)
        $totalWikiDrPills += $drOut.Count
    }
}

$jsOut = New-Object System.Text.StringBuilder
[void]$jsOut.AppendLine("/* Auto-generated from DDO Wiki Monster Manual + Category:Bestiary (6,473 monsters) via Scripts/build_monster_manual.ps1 */")
[void]$jsOut.AppendLine("const MONSTER_MANUAL_TYPES = " + ($sortedTypes | ConvertTo-Json -Compress -Depth 4) + ";")
[void]$jsOut.AppendLine("const BESTIARY_SUBRACE_TO_MM = " + ($subraceToMm | ConvertTo-Json -Compress -Depth 3) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_MONSTER_KILLS = " + ($defaultKillsById | ConvertTo-Json -Compress -Depth 4) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_MONSTER_UNIQUES = " + ($defaultUniquesById | ConvertTo-Json -Compress -Depth 4) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_OPTIONAL_UNIQUES = " + ($defaultOptUniquesById | ConvertTo-Json -Compress -Depth 5) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_BESTIARY_ENEMIES = " + ($defaultBestiaryById | ConvertTo-Json -Compress -Depth 5) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_KILL_TOTALS = " + ($defaultKillTotalsById | ConvertTo-Json -Compress -Depth 3) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_WIKI_DR = " + ($defaultWikiDrById | ConvertTo-Json -Compress -Depth 5) + ";")

$outPath = Join-Path $root 'JavaScript\monster_Manual.js'
[IO.File]::WriteAllText($outPath, $jsOut.ToString(), (New-Object System.Text.UTF8Encoding($false)))

$kb = [Math]::Round((Get-Item $outPath).Length / 1KB, 1)
Write-Host "Built JavaScript\monster_Manual.js: $($sortedTypes.Count) MM types | $monsterCountIndexed Bestiary monsters | $matchedBestiaryQuests quests | $totalBestiaryGroups enemy groups | $totalWikiDrPills DR/Immunity pills | $optUniqueMapped optional uniques | $kb KB"
foreach ($sq in @('Heroic::Stopping the Sahuagin','Heroic::Dirty Laundry','Heroic::Caged Beast','Epic::Caged Beast','Epic::Defiler of the Just','Heroic::Sealed in Amber','Heroic::Haywire Foundry','Heroic::The Lords of Dust')) {
    $be = if ($defaultBestiaryById.Contains($sq)) { ($defaultBestiaryById[$sq] | ForEach-Object { "$($_.g):~$($_.k)($($_.u)t$(if($_.mm){",MM=$($_.mm)"}))" }) -join ', ' } else { 'NONE' }
    $dr = if ($defaultWikiDrById.Contains($sq)) { ($defaultWikiDrById[$sq] | ForEach-Object { $_.b }) -join ', ' } else { 'NONE' }
    Write-Host "  $sq`n    Enemies: $be`n    DR/Imm:  $dr"
}
