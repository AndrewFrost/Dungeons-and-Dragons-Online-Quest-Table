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

# 3. Load Bestiary monsters (6,473 parsed {{Monster}} entries) & authoritative .dat monster cache
$bestiaryPath = Join-Path $root 'wiki_exports\bestiary_monsters.json'
if (-not (Test-Path $bestiaryPath)) { throw "Missing $bestiaryPath" }
$bestiary = Get-Content $bestiaryPath -Raw | ConvertFrom-Json

$datCachePath = Join-Path $root 'wiki_exports\dat_monsters_cache.json'
$datMonstersByNorm = @{}
$datCrBenchmarks = [ordered]@{}
if (Test-Path $datCachePath) {
    $datCacheObj = Get-Content $datCachePath -Raw | ConvertFrom-Json
    if ($datCacheObj.crBenchmarks) {
        foreach ($bp in $datCacheObj.crBenchmarks.PSObject.Properties) {
            $datCrBenchmarks[$bp.Name] = [ordered]@{
                hp   = [int]$bp.Value.hp
                ac   = [int]$bp.Value.ac
                fort = [int]$bp.Value.fort
                ref  = [int]$bp.Value.ref
                will = [int]$bp.Value.will
                sr   = [int]$bp.Value.sr
                bab  = if ($bp.Value.PSObject.Properties['bab']) { [int]$bp.Value.bab } else { [int]$bp.Name }
            }
        }
    }
    if ($datCacheObj.monsters) {
        foreach ($mp in $datCacheObj.monsters.PSObject.Properties) {
            $datMonstersByNorm[$mp.Name.ToLowerInvariant()] = $mp.Value
        }
    }
}

function Normalize-DatName([string]$s) {
    if (-not $s) { return '' }
    $x = $s -replace '\s*\([^)]*\)\s*', ' '
    $x = $x.Replace("'", '').Replace(([string][char]0x2019), '').Replace('-', ' ')
    return (($x -replace '\s+', ' ').Trim().ToLowerInvariant())
}

function Parse-TargetEliteCr([string]$crStr, [string]$tier, [double]$questLvl) {
    if ($crStr) {
        $keys = if ($tier -eq 'Heroic') { @('elite','hard','normal','casual','solo') }
                elseif ($tier -eq 'Legendary') { @('lelite','legendary','lhard','lnormal','eelite','epic','ehard','enormal') }
                else { @('eelite','epic','ehard','enormal','lelite','legendary','elite','normal') }
        foreach ($k in $keys) {
            if ($crStr -match ('(?i)(?:^|\|)\s*' + $k + '\s*=\s*(\d+(?:\.\d+)?)')) {
                return [double]$matches[1]
            }
        }
        if ($crStr -match '^\s*(\d+(?:\.\d+)?)\s*$') { return [double]$matches[1] }
    }
    if ($questLvl -gt 0) {
        return ($questLvl + $(if ($tier -eq 'Heroic') { 2.0 } else { 4.0 }))
    }
    return -1.0
}

function Test-SpeciesMatch([string]$datSpc, [string]$datGen, [string]$race, [string]$subrace) {
    $want = (($subrace + ' ' + $race) -replace '[^A-Za-z0-9]+', ' ').Trim().ToLowerInvariant()
    if (-not $want) { return $false }
    $have = (($datSpc + ' ' + $datGen) -replace '([a-z])([A-Z])', '$1 $2' -replace '[^A-Za-z0-9]+', ' ').Trim().ToLowerInvariant()
    if (-not $have) { return $false }
    foreach ($tok in ($want -split '\s+')) {
        if ($tok.Length -ge 3 -and $have.Contains($tok)) { return $true }
    }
    if ($want -match 'golem|warforged|construct|defender' -and $have -match 'construct|golem|warforged') { return $true }
    if ($want -match 'skeleton|zombie|lich|wraith|spectre|vampire|undead' -and $have -match 'undead|skeleton|zombie|lich|wraith|vampire') { return $true }
    if ($want -match 'devil|abishai|orthon|bearded|horned' -and $have -match 'devil|abishai|outsider') { return $true }
    if ($want -match 'demon|hezrou|dretch|marilith|vrock' -and $have -match 'demon|outsider') { return $true }
    return $false
}

function Lookup-DatMonster([string]$title, [string]$name, [string]$tier, [double]$targetCr = -1.0, [string]$race = '', [string]$subrace = '') {
    if ($datMonstersByNorm.Count -eq 0) { return $null }
    $bucket = $null
    foreach ($cand in @($title, $name)) {
        if (-not $cand) { continue }
        $nn = Normalize-DatName $cand
        if ($nn -and $datMonstersByNorm.ContainsKey($nn)) { $bucket = $datMonstersByNorm[$nn]; break }
    }
    if (-not $bucket) { return $null }
    # Prefer exact (Species + CR)-matched template from byCr (eliminates cross-subrace & cross-level contamination!)
    if ($bucket.PSObject.Properties['byCr'] -and $bucket.byCr -and $bucket.byCr.Count -gt 0) {
        $cands = @($bucket.byCr)
        if ($race -or $subrace) {
            $spcMatched = @($cands | Where-Object {
                $ds = if ($_.PSObject.Properties['species']) { [string]$_.species } else { '' }
                $dg = if ($_.PSObject.Properties['genus'])   { [string]$_.genus }   else { '' }
                Test-SpeciesMatch $ds $dg $race $subrace
            })
            if ($spcMatched.Count -gt 0) { $cands = $spcMatched }
        }
        $tierCands = if ($tier -eq 'Heroic') { @($cands | Where-Object { [double]$_.cr -le 24.0 }) }
                     else                    { @($cands | Where-Object { [double]$_.cr -ge 18.0 }) }
        if ($tierCands.Count -eq 0) { $tierCands = $cands }
        if ($targetCr -gt 0) {
            $best = $null
            $bestDist = 1e9
            foreach ($c in $tierCands) {
                $dist = [Math]::Abs([double]$c.cr - $targetCr)
                if ($dist -lt $bestDist) { $bestDist = $dist; $best = $c }
            }
            if ($best) { return $best }
        } else {
            return $tierCands[[int][Math]::Floor($tierCands.Count / 2)]
        }
    }
    $wantKey = if ($tier -eq 'Heroic') { 'H' } else { 'E' }
    if ($bucket.PSObject.Properties[$wantKey]) { return $bucket.$wantKey }
    if ($bucket.PSObject.Properties['H']) { return $bucket.H }
    if ($bucket.PSObject.Properties['E']) { return $bucket.E }
    return $null
}

function Classify-DangerCategories([string[]]$spells, [string[]]$effects) {
    $cats = @{}
    $addCat = {
        param([string]$cat, [string]$srcName)
        if (-not $cats.ContainsKey($cat)) { $cats[$cat] = New-Object System.Collections.Generic.List[string] }
        if ($srcName -and -not $cats[$cat].Contains($srcName)) { $cats[$cat].Add($srcName) }
    }
    foreach ($sp in $spells) {
        if (-not $sp) { continue }
        if ($sp -match '(?i)Eladar') { & $addCat 'dot_elec' $sp }
        if ($sp -match '(?i)Niac''s\s+Biting') { & $addCat 'dot_cold' $sp }
        if ($sp -match '(?i)Burning\s+Blood') { & $addCat 'dot_fire_acid' $sp }
        if ($sp -match '(?i)Melf''s\s+Acid|Black\s+Dragon\s+Bolt|Creeping\s+Doom') { & $addCat 'dot_acid' $sp }
        if ($sp -match '(?i)Divine\s+Punishment') { & $addCat 'dot_light' $sp }
        if ($sp -match '(?i)Enervation|Energy\s+Drain') { & $addCat 'dot_neg' $sp }
        if ($sp -match '(?i)Ray\s+of\s+Enfeeblement|Symbol\s+of\s+Weakness|Waves\s+of\s+Exhaustion|Ray\s+of\s+Exhaustion|Feeblemind') { & $addCat 'stat_drain' $sp }
        if ($sp -match '(?i)Mummy''s\s+Curse|Cursed\s+Wound') { & $addCat 'cursed_wounds' $sp }
        if ($sp -match '(?i)Anti-?Magic|Mordenkainen''s\s+Disjunction') { & $addCat 'antimagic' $sp }
    }
    foreach ($ef in $effects) {
        if (-not $ef) { continue }
        if ($ef -match '(?i)Bleeding\s+Wound|^Bleeding$|Slicing\s+Blow|Hamstring|Ripped\s+Throat|Mauled|Howler\s+Quills|Bleed\s+Damage|Gaping\s+Wound|Deep\s+Rake|Shot\s+Wound|Vistani\s+Blood') { & $addCat 'dot_bleed' $ef }
        if ($ef -match '(?i)Negative\s+Level|Energy\s+Drain|Enervation') { & $addCat 'dot_neg' $ef }
        if ($ef -match '(?i)Strength\s+Damage|Taint\s+of\s+Shadow|Constitution\s+Damage|Feeblemind') { & $addCat 'stat_drain' $ef }
        if ($ef -match '(?i)Cursed\s+Wound|Mummy''s\s+Curse') { & $addCat 'cursed_wounds' $ef }
        if ($ef -match '(?i)Anti-?Magic|Antimagic') { & $addCat 'antimagic' $ef }
    }
    return $cats
}

function Convert-DatMonsterToDefs($datM, [string]$specialNote) {
    $defs = New-Object System.Collections.ArrayList
    $seen = New-Object 'System.Collections.Generic.HashSet[string]'
    $addDef = {
        param([string]$bypass, [string]$kind, [int]$pct, [string]$detail)
        $key = "$kind|$bypass"
        if ($seen.Add($key)) {
            [void]$defs.Add([PSCustomObject]@{ b = $bypass; k = $kind; p = $pct; d = $detail; ts = '' })
        }
    }

    # 1. DR (with exact capitalized AND vs OR + Physical -20% / -25%)
    if ($datM.dr) {
        $drProps = @($datM.dr.PSObject.Properties)
        $comboParts = New-Object 'System.Collections.Generic.HashSet[string]'
        foreach ($dp in $drProps) {
            if ($dp.Name -match ' AND ') {
                foreach ($seg in ($dp.Name -split ' AND ')) { [void]$comboParts.Add($seg.Trim()) }
            }
        }
        foreach ($dp in $drProps) {
            $lbl = [string]$dp.Name
            $val = [int]$dp.Value
            if ($lbl -match '^Physical\s*-(\d+)%$') {
                $pPct = [int]$matches[1]
                & $addDef ("Physical -" + $pPct + "%") 'unbypass' $pPct ''
                continue
            }
            # Skip redundant single part if same monster already has it inside an AND combo
            if (($lbl -notmatch ' AND | OR ') -and $comboParts.Contains($lbl)) { continue }
            $isMat = $false
            foreach ($mt in $materialTokens) { if ($lbl -match ('(?i)\b' + [regex]::Escape($mt) + '\b')) { $isMat = $true; break } }
            # Standard prose is generated dynamically by get_Standard_DR_Note_For_Pill on the client
            if ($isMat) { & $addDef $lbl 'mat' 50 '' }
            else        { & $addDef $lbl 'phys' 25 '' }
        }
    }

    # 2. Incorporeal / Ghost Touch
    if ($datM.incorp -and [int]$datM.incorp -gt 0) {
        & $addDef 'Ghost Touch' 'incorp' 50 ''
    }

    # 3. Mantle of Invulnerability
    if ($datM.effects) {
        foreach ($ef in $datM.effects) {
            if ([string]$ef -eq 'Mantle of Invulnerability') {
                & $addDef 'Magic -20%' 'mantle' 20 ''
            }
        }
    }

    # 4. Exact Elemental Absorptions (with real % from .dat!)
    $absElems = New-Object 'System.Collections.Generic.HashSet[string]'
    if ($datM.abs) {
        foreach ($ap in $datM.abs.PSObject.Properties) {
            $el = [string]$ap.Name
            $pct = [int]$ap.Value
            [void]$absElems.Add($el)
            & $addDef ($el + ' Absorption') 'absorb' $pct ''
        }
    }

    # 5. Broad Energy Absorption (Iron/Clay Golem -65%, Arcane Ooze -50%, Flesh Golem -25%)
    if ($datM.eAbs -and [int]$datM.eAbs -ge 25) {
        $eaPct = [int]$datM.eAbs
        $eaNote = if ($datM.sr -and [int]$datM.sr -ge 900) { "Broad spell/energy damage reduction (-" + $eaPct + "% to almost all spell & elemental damage types). Also immune to Spell-Resistance-checked spells (SR " + [int]$datM.sr + ")." } else { '' }
        & $addDef ('Energy Absorption -' + $eaPct + '%') 'spell' $eaPct $eaNote
    }

    # 6. Exact Immunities (Absorption strictly supersedes same-element Immunity; all-4 Align collapses to Alignment Immunity)
    if ($datM.imm) {
        $immList = New-Object System.Collections.Generic.List[string]
        foreach ($im in $datM.imm) {
            $el = [string]$im
            if (-not $absElems.Contains($el)) { $immList.Add($el) }
        }
        $hasAll4Align = ($immList.Contains('Good') -and $immList.Contains('Evil') -and $immList.Contains('Lawful') -and $immList.Contains('Chaotic'))
        if ($hasAll4Align) {
            & $addDef 'Alignment Immunity' 'imm' 100 ''
        }
        foreach ($el in $immList) {
            if ($hasAll4Align -and $el -in @('Good','Evil','Lawful','Chaotic')) { continue }
            & $addDef ($el + ' Immunity') 'imm' 100 ''
        }
    }

    return ,$defs
}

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
        $sepWord = if ($rawArg -match '\+|\band\b') { ' AND ' } elseif ($rawArg -match '/') { ' OR ' } else { ' AND ' }
        $label = $ordered -join $sepWord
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
        & $addDef 'Physical -25%' 'unbypass' 25 $detailNote $tierScope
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
        if ($seg -match '(?i)\bpoison\s+damage\b') { & $addDef 'Poison Immune' 'imm' 100 '' $tsSeg }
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
    if ($qClean -match '(?i)\bpoison\s+damage\s+immunit') { & $addDef 'Poison Immune' 'imm' 100 '' '' }
    if ($qClean -match '(?i)\bsonic\s+immunit') { & $addDef 'Sonic Immune' 'imm' 100 '' '' }
    if ($qClean -match '(?i)\bforce\s+immunit') { & $addDef 'Force Immune' 'imm' 100 $specialNote '' }
    if ($qClean -match '(?i)\blight\s+immunit') { & $addDef 'Light Immune' 'imm' 100 $specialNote '' }

    # Well-established baseline immunities when a monster's wiki qualities omitted them (Poison damage immunity comes strictly from .dat Poison_DamageVulnerability == 0.0!)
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
    return ,$defs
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
$defaultDangersById   = [ordered]@{}
$defaultDangerTagsById= [ordered]@{}
$defaultCombatMetricsById = [ordered]@{}

$matchedBestiaryQuests = 0
$totalBestiaryGroups = 0
$totalWikiDrPills = 0
$optUniqueMapped = 0
$totalDangerQuests = 0

$drKindOrder = @{ 'mantle'=0; 'absorb'=1; 'spell'=2; 'mat'=3; 'incorp'=4; 'imm'=5; 'unbypass'=6; 'phys'=7; 'vuln'=8 }
$dangerCatOrder = @('dot_elec','dot_cold','dot_fire_acid','dot_acid','dot_light','dot_neg','dot_bleed','stat_drain','cursed_wounds','antimagic')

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
    $questVulnAgg = @{}       # elem -> @{ max = int; sources = List<string> }
    $questDangerAgg = @{}     # cat -> @{ monsters = @{}; sources = List<string>; spells = List<string>; maxCl = int; maxSm = double }
    $cmHpRatios = New-Object System.Collections.Generic.List[double]
    $cmAcRatios = New-Object System.Collections.Generic.List[double]
    $cmSvRatios = New-Object System.Collections.Generic.List[double]
    $cmBabRatios = New-Object System.Collections.Generic.List[double]
    $cmMaxSpMult = 1.0
    $cmSaveOrDie = 0
    $cmHardCC = 0
    $cmBurstAoE = 0
    $cmHighDefCount = 0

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
                datMatches = New-Object System.Collections.ArrayList
                groupVulns = @{}
                groupDangers = @{}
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

        # Authoritative (Species + CR)-matched .dat stat block + racial/subtype lookup for this monster & quest tier!
        $targetCr = Parse-TargetEliteCr $qm.cr $tier ([double]$r.level)
        $datM = Lookup-DatMonster $qm.title $qm.name $tier $targetCr $qm.race $qm.subrace
        $srcLabel = if ($isOptLike) { "Optional/Rare: $($qm.name)" } elseif ($qm.boss) { "$($qm.name) (Boss)" } else { $qm.group }
        $effDefs = $qm.defs

        if ($datM) {
            [void]$g.datMatches.Add($datM)
            $datDefs = Convert-DatMonsterToDefs $datM $qm.specialNote
            # Keep wiki-only Mantle of Invulnerability or special boss mechanics if .dat applies them via script
            foreach ($wd in $qm.defs) {
                if ($wd.ts -eq 'legendary' -and $tier -ne 'Legendary') { continue }
                if ($wd.ts -eq 'epic_plus' -and $tier -eq 'Heroic') { continue }
                if ($wd.k -eq 'mantle' -or ($wd.b -eq 'Elem Absorbs') -or ($qm.specialNote -and $wd.k -in @('absorb','imm') -and $qm.title -in @("Xy'zzy",'Vigilant Sword',"Strahd's Animated Armor",'Crateos'))) {
                    $dup = $false
                    foreach ($dd in $datDefs) { if ($dd.k -eq $wd.k -and $dd.b -eq $wd.b) { $dup = $true; break } }
                    if (-not $dup) { [void]$datDefs.Add($wd) }
                }
            }
            $effDefs = $datDefs

            # Aggregate exact .dat vulnerabilities (for the single Vulnerability icon & hover!)
            if ($datM.vuln) {
                foreach ($vp in $datM.vuln.PSObject.Properties) {
                    $vEl = [string]$vp.Name
                    $vPct = [int]$vp.Value
                    if ($vPct -gt 105) {
                        if (-not $g.groupVulns.ContainsKey($vEl) -or $vPct -gt [int]$g.groupVulns[$vEl]) { $g.groupVulns[$vEl] = $vPct }
                        if (-not $questVulnAgg.ContainsKey($vEl)) {
                            $questVulnAgg[$vEl] = [PSCustomObject]@{ max = $vPct; sources = New-Object System.Collections.Generic.List[string] }
                        } elseif ($vPct -gt $questVulnAgg[$vEl].max) {
                            $questVulnAgg[$vEl].max = $vPct
                        }
                        if ($questVulnAgg[$vEl].sources.Count -lt 6 -and -not $questVulnAgg[$vEl].sources.Contains($srcLabel)) {
                            $questVulnAgg[$vEl].sources.Add($srcLabel)
                        }
                    }
                }
            }

            # Aggregate objective .dat Combat Difficulty metrics vs peer-CR P90 benchmarks!
            $crBKey = [string][Math]::Max(1, [Math]::Min(45, [int][Math]::Round([double]$datM.cr)))
            if ($datCrBenchmarks.Contains($crBKey)) {
                $bn = $datCrBenchmarks[$crBKey]
                if ($bn.hp -gt 0 -and $datM.hp -and [int]$datM.hp -gt 5) { $cmHpRatios.Add([double]$datM.hp / [double]$bn.hp) }
                if ($bn.ac -gt 0 -and $datM.ac -and [int]$datM.ac -gt 0) { $cmAcRatios.Add([double]$datM.ac / [double]$bn.ac) }
                $bnSv = ($bn.fort + $bn.ref + $bn.will) / 3.0
                if ($bnSv -gt 1.0) { $cmSvRatios.Add(([int]$datM.fort + [int]$datM.ref + [int]$datM.will) / (3.0 * $bnSv)) }
                if ($bn.bab -gt 0 -and $datM.PSObject.Properties['bab'] -and [int]$datM.bab -gt 0) { $cmBabRatios.Add([double]$datM.bab / [double]$bn.bab) }
            }
            if ($datM.PSObject.Properties['spMult'] -and [double]$datM.spMult -gt $cmMaxSpMult) { $cmMaxSpMult = [double]$datM.spMult }
            if (($datM.PSObject.Properties['sr'] -and [int]$datM.sr -ge 25) -or ($datM.PSObject.Properties['eAbs'] -and [int]$datM.eAbs -ge 25) -or ($datM.PSObject.Properties['prr'] -and [int]$datM.prr -ge 20)) { $cmHighDefCount++ }

            # Aggregate dangerous spells & on-hit effects into Quest Dangers per ACTUAL enemy type (not broad group)!
            $spArr = if ($datM.spells) { @($datM.spells | ForEach-Object { [string]$_ }) } else { @() }
            $efArr = if ($datM.effects) { @($datM.effects | ForEach-Object { [string]$_ }) } else { @() }
            foreach ($sp in $spArr) {
                if ($sp -match '(?i)Finger of Death|Destruction|Slay Living|Wail of the Banshee|Implosion|Phantasmal Killer|Circle of Death|Trap the Soul|Power Word') { $cmSaveOrDie++; break }
            }
            foreach ($sp in $spArr) {
                if ($sp -match '(?i)Hold Person|Hold Monster|Greater Command|Symbol of Stunning|Otto''s|Flesh to Stone|Earthgrab|Dominate|Web') { $cmHardCC++; break }
            }
            foreach ($sp in $spArr) {
                if ($sp -match '(?i)Disintegrate|Cyclonic Blast|Blade Barrier|Cometfall|Meteor Swarm|Horrid Wilting|Polar Ray|Sunburst') { $cmBurstAoE++; break }
            }
            $dCats = Classify-DangerCategories $spArr $efArr
            $monCl = if ($datM.PSObject.Properties['cl'] -and [int]$datM.cl -gt 0) { [int]$datM.cl } else { [int][Math]::Max(1, [Math]::Round([double]$datM.cr)) }
            $monSm = if ($datM.PSObject.Properties['spMult'] -and [double]$datM.spMult -gt 1.0) { [double]$datM.spMult } else { 1.0 }
            $cleanMonName = ($qm.name -replace '\s*\((?:Eberron|Forgotten Realms|monster|enemy)\)\s*$', '').Trim()
            if (-not $cleanMonName) { $cleanMonName = $qm.name }
            $monDangerLabel = if ($isOptLike) { "Optional/Rare: $cleanMonName" } elseif ($qm.boss) { "$cleanMonName (Boss)" } else { $cleanMonName }
            $monUniqueKey = $qm.title.ToLowerInvariant()
            foreach ($ck in $dCats.Keys) {
                if (-not $g.groupDangers.ContainsKey($ck)) { $g.groupDangers[$ck] = New-Object System.Collections.Generic.List[string] }
                foreach ($sn in $dCats[$ck]) { if (-not $g.groupDangers[$ck].Contains($sn)) { $g.groupDangers[$ck].Add($sn) } }
                if (-not $questDangerAgg.ContainsKey($ck)) {
                    $questDangerAgg[$ck] = [PSCustomObject]@{
                        monsters = @{}
                        sources  = New-Object System.Collections.Generic.List[string]
                        spells   = New-Object System.Collections.Generic.List[string]
                        maxCl    = $monCl
                        maxSm    = $monSm
                    }
                } else {
                    if ($monCl -gt $questDangerAgg[$ck].maxCl) { $questDangerAgg[$ck].maxCl = $monCl }
                    if ($monSm -gt $questDangerAgg[$ck].maxSm) { $questDangerAgg[$ck].maxSm = $monSm }
                }
                if (-not $questDangerAgg[$ck].monsters.ContainsKey($monUniqueKey)) {
                    $questDangerAgg[$ck].monsters[$monUniqueKey] = [PSCustomObject]@{
                        group   = $qm.group
                        isNamed = [bool]$qm.named
                        isOpt   = [bool]$isOptLike
                        label   = $monDangerLabel
                    }
                }
                if ($questDangerAgg[$ck].sources.Count -lt 10 -and -not $questDangerAgg[$ck].sources.Contains($monDangerLabel)) {
                    $questDangerAgg[$ck].sources.Add($monDangerLabel)
                }
                foreach ($sn in $dCats[$ck]) {
                    if ($questDangerAgg[$ck].spells.Count -lt 8 -and -not $questDangerAgg[$ck].spells.Contains($sn)) {
                        $questDangerAgg[$ck].spells.Add($sn)
                    }
                }
            }
        }

        # Aggregate defenses (both per-group and quest-wide!)
        foreach ($d in $effDefs) {
            if ($d.ts -eq 'legendary' -and $tier -ne 'Legendary') { continue }
            if ($d.ts -eq 'epic_plus' -and $tier -eq 'Heroic') { continue }
            $normB = [string]$d.b
            if ($normB -eq 'DR/-') { $normB = 'Physical -25%' }
            $normB = $normB -replace '\bElec\b', 'Electric' -replace '\bElem\b', 'Elemental' -replace '\bAlign\b', 'Alignment'
            $normB = $normB -replace '\bAbsorbs$', 'Absorption' -replace '\bImmune$', 'Immunity' -replace 'Energy Abs\.\s*-?50%', 'Energy Absorption -50%'
            $dk = "$($d.k)|$normB"
            if (-not $g.groupDr.ContainsKey($dk)) {
                $g.groupDr[$dk] = [PSCustomObject]@{ b = $normB; k = $d.k; p = [int]$d.p; d = $d.d }
            } else {
                if ([int]$d.p -gt $g.groupDr[$dk].p) { $g.groupDr[$dk].p = [int]$d.p }
                if ($d.d -and -not $g.groupDr[$dk].d) { $g.groupDr[$dk].d = $d.d }
            }
            if (-not $drAgg.ContainsKey($dk)) {
                $drAgg[$dk] = [PSCustomObject]@{
                    b = $normB; k = $d.k; p = [int]$d.p; d = $d.d
                    sources = New-Object System.Collections.Generic.List[string]
                }
            }
            $rec = $drAgg[$dk]
            if ([int]$d.p -gt $rec.p) { $rec.p = [int]$d.p }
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
    $groupKillMeta = @{}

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
        $groupKillMeta[$g.group] = [PSCustomObject]@{
            regKills = [double]$regKills
            regCount = [int][Math]::Max(1, $g.regCount)
            estK     = [double]$estK
        }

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
        if ($g.groupVulns.Count -gt 0) {
            $vParts = @($g.groupVulns.GetEnumerator() | Sort-Object Value -Descending | ForEach-Object { "$($_.Key) +$(([int]$_.Value) - 100)%" })
            $vMax = ($g.groupVulns.Values | Measure-Object -Maximum).Maximum
            $g.groupDr['vuln|Vulnerability'] = [PSCustomObject]@{ b = 'Vulnerability'; k = 'vuln'; p = ([int]$vMax - 100); d = ($vParts -join ', ') }
        }
        if ($g.groupDr.Count -gt 0) {
            $gHealsPairs = @{ 'Fire Absorption'='Fire Immunity'; 'Acid Absorption'='Acid Immunity'; 'Electric Absorption'='Electric Immunity'; 'Cold Absorption'='Cold Immunity'; 'Poison Absorption'='Poison Immunity'; 'Force Absorption'='Force Immunity' }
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
        # Attach authoritative .dat stat summary with full averages + [min, max] ranges for rich Monster Hover Tooltips!
        if ($g.datMatches.Count -gt 0) {
            $dmList = @($g.datMatches)
            $crVals = @($dmList | ForEach-Object { [double]$_.cr })
            $avgCrRaw = ($crVals | Measure-Object -Average).Average
            $avgCr = if ($avgCrRaw -lt 1.0) { [Math]::Round($avgCrRaw, 2) } else { [Math]::Round($avgCrRaw, 1) }
            $minCr = [double]($crVals | Measure-Object -Minimum).Minimum
            $maxCr = [double]($crVals | Measure-Object -Maximum).Maximum

            $hpEntries = @($dmList | Where-Object { $_.hp -and [int]$_.hp -gt 5 })
            $avgHp = if ($hpEntries.Count -gt 0) { [int][Math]::Round((($hpEntries | ForEach-Object { [int]$_.hp }) | Measure-Object -Average).Average) } else { 0 }
            $minHp = if ($hpEntries.Count -gt 0) { [int](($hpEntries | ForEach-Object { if ($_.hpMin -and [int]$_.hpMin -gt 0) { [int]$_.hpMin } else { [int]$_.hp } }) | Measure-Object -Minimum).Minimum } else { 0 }
            $maxHp = if ($hpEntries.Count -gt 0) { [int](($hpEntries | ForEach-Object { if ($_.hpMax -and [int]$_.hpMax -gt 0) { [int]$_.hpMax } else { [int]$_.hp } }) | Measure-Object -Maximum).Maximum } else { 0 }

            $acVals = @($dmList | ForEach-Object { [int]$_.ac })
            $avgAc = [int][Math]::Round(($acVals | Measure-Object -Average).Average)
            $minAc = [int](($dmList | ForEach-Object { if ($_.PSObject.Properties['acMin']) { [int]$_.acMin } else { [int]$_.ac } }) | Measure-Object -Minimum).Minimum
            $maxAc = [int](($dmList | ForEach-Object { if ($_.PSObject.Properties['acMax']) { [int]$_.acMax } else { [int]$_.ac } }) | Measure-Object -Maximum).Maximum

            $fAvg = [int][Math]::Round((($dmList | ForEach-Object { [int]$_.fort }) | Measure-Object -Average).Average)
            $rAvg = [int][Math]::Round((($dmList | ForEach-Object { [int]$_.ref })  | Measure-Object -Average).Average)
            $wAvg = [int][Math]::Round((($dmList | ForEach-Object { [int]$_.will }) | Measure-Object -Average).Average)
            $fMin = [int](($dmList | ForEach-Object { if ($_.PSObject.Properties['svMin']) { [int]$_.svMin[0] } else { [int]$_.fort } }) | Measure-Object -Minimum).Minimum
            $fMax = [int](($dmList | ForEach-Object { if ($_.PSObject.Properties['svMax']) { [int]$_.svMax[0] } else { [int]$_.fort } }) | Measure-Object -Maximum).Maximum
            $rMin = [int](($dmList | ForEach-Object { if ($_.PSObject.Properties['svMin']) { [int]$_.svMin[1] } else { [int]$_.ref } })  | Measure-Object -Minimum).Minimum
            $rMax = [int](($dmList | ForEach-Object { if ($_.PSObject.Properties['svMax']) { [int]$_.svMax[1] } else { [int]$_.ref } })  | Measure-Object -Maximum).Maximum
            $wMin = [int](($dmList | ForEach-Object { if ($_.PSObject.Properties['svMin']) { [int]$_.svMin[2] } else { [int]$_.will } }) | Measure-Object -Minimum).Minimum
            $wMax = [int](($dmList | ForEach-Object { if ($_.PSObject.Properties['svMax']) { [int]$_.svMax[2] } else { [int]$_.will } }) | Measure-Object -Maximum).Maximum

            $ftAvg = [int][Math]::Round((($dmList | ForEach-Object { [int]$_.fortif }) | Measure-Object -Average).Average)
            $ftMin = [int](($dmList | ForEach-Object { if ($_.PSObject.Properties['ftMin']) { [int]$_.ftMin } else { [int]$_.fortif } }) | Measure-Object -Minimum).Minimum
            $ftMax = [int](($dmList | ForEach-Object { if ($_.PSObject.Properties['ftMax']) { [int]$_.ftMax } else { [int]$_.fortif } }) | Measure-Object -Maximum).Maximum

            $st = [ordered]@{
                cr = $avgCr
                hp = $avgHp
                ac = $avgAc
                sv = @($fAvg, $rAvg, $wAvg)
                ft = $ftAvg
            }
            if ($maxCr -gt $minCr) { $st['crR'] = @($minCr, $maxCr) }
            if ($maxHp -gt $minHp -and $minHp -gt 0) { $st['hr'] = @($minHp, $maxHp) }
            if ($maxAc -gt $minAc) { $st['aR'] = @($minAc, $maxAc) }
            if ($fMax -gt $fMin -or $rMax -gt $rMin -or $wMax -gt $wMin) {
                $st['sR'] = @(@($fMin, $fMax), @($rMin, $rMax), @($wMin, $wMax))
            }
            if ($ftMax -gt $ftMin) { $st['fR'] = @($ftMin, $ftMax) }
            if ($dmList | Where-Object { $_.sneakImm -and [int]$_.sneakImm -gt 0 }) { $st['si'] = 1 }

            $srVals  = @($dmList | ForEach-Object { if ($_.sr)  { [int]$_.sr }  else { 0 } })
            $prrVals = @($dmList | ForEach-Object { if ($_.prr) { [int]$_.prr } else { 0 } })
            $mrrVals = @($dmList | ForEach-Object { if ($_.mrr) { [int]$_.mrr } else { 0 } })
            $maxSr   = [int]($srVals  | Measure-Object -Maximum).Maximum
            $minSr   = [int]($srVals  | Measure-Object -Minimum).Minimum
            $maxPrr  = [int]($prrVals | Measure-Object -Maximum).Maximum
            $minPrr  = [int]($prrVals | Measure-Object -Minimum).Minimum
            $maxMrr  = [int]($mrrVals | Measure-Object -Maximum).Maximum
            $minMrr  = [int]($mrrVals | Measure-Object -Minimum).Minimum
            $maxEva  = [int](($dmList | ForEach-Object { if ($_.eva) { [int]$_.eva } else { 0 } } | Measure-Object -Maximum).Maximum)
            if ($maxSr -gt 0) {
                $st['sr'] = if ($maxSr -ge 900) { $maxSr } else { [int][Math]::Round(($srVals | Measure-Object -Average).Average) }
                if ($maxSr -gt $minSr) { $st['srR'] = @($minSr, $maxSr) }
            }
            if ($maxPrr -gt 0) {
                $st['pr'] = [int][Math]::Round(($prrVals | Measure-Object -Average).Average)
                if ($maxPrr -gt $minPrr) { $st['prR'] = @($minPrr, $maxPrr) }
            }
            if ($maxMrr -gt 0) {
                $st['mr'] = [int][Math]::Round(($mrrVals | Measure-Object -Average).Average)
                if ($maxMrr -gt $minMrr) { $st['mrR'] = @($minMrr, $maxMrr) }
            }
            if ($maxEva -gt 0) { $st['ev'] = $maxEva }
            if ($dmList | Where-Object { $_.ghostTouch -and [int]$_.ghostTouch -gt 0 }) { $st['gt'] = 1 }
            if ($dmList | Where-Object { $_.trueSeeing -and [int]$_.trueSeeing -gt 0 }) { $st['ts'] = 1 }

            $gRes50 = [ordered]@{}
            foreach ($dm in $dmList) {
                if ($dm.res50) {
                    foreach ($rp in $dm.res50.PSObject.Properties) {
                        $rv = [int]$rp.Value
                        if (-not $gRes50.Contains($rp.Name) -or $rv -gt $gRes50[$rp.Name]) { $gRes50[$rp.Name] = $rv }
                    }
                }
            }
            if ($gRes50.Count -gt 0) { $st['r5'] = $gRes50 }

            $hzList = New-Object System.Collections.Generic.List[string]
            foreach ($dm in $dmList) {
                if ($dm.spells) { foreach ($sp in $dm.spells) { $ss = [string]$sp; if ($ss -and -not $hzList.Contains($ss)) { $hzList.Add($ss) } } }
                if ($dm.effects) { foreach ($ef in $dm.effects) { $es = [string]$ef; if ($es -and -not $hzList.Contains($es)) { $hzList.Add($es) } } }
            }
            if ($hzList.Count -gt 0) { $st['hz'] = @($hzList | Select-Object -First 16) }
            if ($g.groupVulns.Count -gt 0) {
                $vuOrd = [ordered]@{}
                foreach ($kv in ($g.groupVulns.GetEnumerator() | Sort-Object Value -Descending)) { $vuOrd[$kv.Key] = ([int]$kv.Value - 100) }
                $st['vu'] = $vuOrd
            }
            $item['st'] = $st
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

    # Add single quest-wide Vulnerability summary card into DEFAULT_QUEST_WIKI_DR
    if ($questVulnAgg.Count -gt 0) {
        $vParts = @($questVulnAgg.GetEnumerator() | Sort-Object { $_.Value.max } -Descending | ForEach-Object { "$($_.Key) +$(([int]$_.Value.max) - 100)%" })
        $vMax = ($questVulnAgg.Values | ForEach-Object { $_.max } | Measure-Object -Maximum).Maximum
        $vSrcs = New-Object System.Collections.Generic.List[string]
        foreach ($ve in $questVulnAgg.Values) {
            foreach ($s in $ve.sources) { if ($vSrcs.Count -lt 8 -and -not $vSrcs.Contains($s)) { $vSrcs.Add($s) } }
        }
        $drAgg['vuln|Vulnerability'] = [PSCustomObject]@{ b = 'Vulnerability'; k = 'vuln'; p = ([int]$vMax - 100); d = ($vParts -join ', '); sources = $vSrcs }
    }

    # Sort & store exact .dat + Wiki DR / Mantle / Energy Abs / Heals / Immunities / Vulnerability
    if ($drAgg.Count -gt 0) {
        $qHealsPairs = @{ 'Fire Absorption'='Fire Immunity'; 'Acid Absorption'='Acid Immunity'; 'Electric Absorption'='Electric Immunity'; 'Cold Absorption'='Cold Immunity'; 'Poison Absorption'='Poison Immunity'; 'Force Absorption'='Force Immunity' }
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

    # Build Quest Dangers column data + Heavy-Hazard auto-tags using per-ACTUAL-monster-type kill weights!
    if ($questDangerAgg.Count -gt 0) {
        $getMonKillWeight = {
            param($monRec)
            if ($monRec.isOpt -or $monRec.isNamed) { return 1.0 }
            if ($groupKillMeta.ContainsKey($monRec.group)) {
                $gm = $groupKillMeta[$monRec.group]
                if ($gm.regKills -gt 0) { return ($gm.regKills / [double]$gm.regCount) }
                return [Math]::Min(1.0, $gm.estK)
            }
            return 1.0
        }
        $qDangersList = New-Object System.Collections.ArrayList
        $dotCatCount = 0
        $dotMonUnion = @{}
        $qAutoTags = New-Object System.Collections.Generic.List[string]

        foreach ($ck in $dangerCatOrder) {
            if (-not $questDangerAgg.ContainsKey($ck)) { continue }
            $da = $questDangerAgg[$ck]
            $kSum = 0.0
            $regTypeHits = 0
            foreach ($mkv in $da.monsters.GetEnumerator()) {
                $mRec = $mkv.Value
                $kSum += (& $getMonKillWeight $mRec)
                if (-not $mRec.isOpt -and -not $mRec.isNamed) { $regTypeHits++ }
                if ($ck -like 'dot_*' -and -not $dotMonUnion.ContainsKey($mkv.Key)) {
                    $dotMonUnion[$mkv.Key] = $mRec
                }
            }
            $sharePct = if ($sumDispKills -gt 0 -and $kSum -gt 0) { [Math]::Min(100, [Math]::Max(1, [int][Math]::Round(100.0 * $kSum / [double]$sumDispKills))) } else { 0 }
            $isHeavy = ($sharePct -ge 35) -or ($regTypeHits -ge 3 -and $sharePct -ge 25)
            if ($ck -like 'dot_*') { $dotCatCount++ }
            $dObj = [ordered]@{
                k = $ck
                s = @($da.spells)
                e = @($da.sources)
            }
            if ($isHeavy) { $dObj['h'] = 1 }
            if ($sharePct -gt 0) { $dObj['p'] = $sharePct }
            if ($da.maxCl -gt 0) { $dObj['cl'] = [int]$da.maxCl }
            if ($da.maxSm -gt 1.05) { $dObj['sm'] = [Math]::Round([double]$da.maxSm, 2) }
            [void]$qDangersList.Add($dObj)

            if ($ck -eq 'stat_drain' -and $isHeavy) { $qAutoTags.Add('Heavy Stat Drain') }
            elseif ($ck -eq 'cursed_wounds' -and ($isHeavy -or $sharePct -ge 20)) { $qAutoTags.Add('Heavy Cursed Wounds') }
            elseif ($ck -eq 'dot_neg') { $qAutoTags.Add('Negative Levels') }
        }
        $dotKillSum = 0.0
        foreach ($mRec in $dotMonUnion.Values) { $dotKillSum += (& $getMonKillWeight $mRec) }
        $dotSharePct = if ($sumDispKills -gt 0 -and $dotKillSum -gt 0) { [Math]::Min(100, [Math]::Max(1, [int][Math]::Round(100.0 * $dotKillSum / [double]$sumDispKills))) } else { 0 }
        if (($dotSharePct -ge 35) -or ($dotCatCount -ge 3 -and $dotSharePct -ge 25)) {
            $qAutoTags.Insert(0, 'Heavy DoTs')
        }
        if ($qDangersList.Count -gt 0) {
            $defaultDangersById[$qid] = @($qDangersList)
            $totalDangerQuests++
        }
        if ($qAutoTags.Count -gt 0) {
            $defaultDangerTagsById[$qid] = @($qAutoTags | Select-Object -Unique)
        }
    }

    # Export objective .dat + Wiki Combat Difficulty metrics for this quest!
    $cmShrines = -1
    $cmTraps = 0
    $cmEnv = 0
    $cmFail = 0
    if ($cWiki) {
        if ($cWiki -match '(?mi)^\s*\|\s*shrines\s*=\s*(\d+)') { $cmShrines = [int]$matches[1] }
        elseif ($cWiki -match '(?mi)^\s*\|\s*shrines\s*=\s*none') { $cmShrines = 0 }
        else {
            $shMatches = [regex]::Matches($cWiki, '(?i)rest\s+shrine')
            if ($shMatches.Count -gt 0) { $cmShrines = [Math]::Min(12, $shMatches.Count) }
        }
        if ($cWiki -match '(?i)unavoidable\s+trap|no\s+control\s+box|spinning\s+blade|deadly\s+trap|force\s+trap|trap\s+gauntlet') { $cmTraps = 2 }
        elseif ($cWiki -match '(?i)disable\s+device|control\s+box|acid\s+jet|fire\s+jet|spike\s+trap|dart\s+trap|lightning\s+trap') { $cmTraps = 1 }
        if ($cWiki -match '(?i)underwater|swim\s+through|lava\s+pit|fall\s+into\s+lava') { $cmEnv = 1 }
        if ($cWiki -match '(?i)instant\s+fail|auto-?fail|quest\s+will\s+fail|keep\s+.{1,25}\s+alive') { $cmFail = 1 }
    }
    $cmObj = [ordered]@{}
    if ($cmHpRatios.Count -gt 0)  { $cmObj['hpR'] = [Math]::Round(($cmHpRatios | Measure-Object -Average).Average, 2) }
    if ($cmAcRatios.Count -gt 0)  { $cmObj['acR'] = [Math]::Round(($cmAcRatios | Measure-Object -Average).Average, 2) }
    if ($cmSvRatios.Count -gt 0)  { $cmObj['svR'] = [Math]::Round(($cmSvRatios | Measure-Object -Average).Average, 2) }
    if ($cmBabRatios.Count -gt 0) { $cmObj['bbR'] = [Math]::Round(($cmBabRatios | Measure-Object -Average).Average, 2) }
    if ($cmMaxSpMult -gt 1.05)    { $cmObj['spM'] = [Math]::Round($cmMaxSpMult, 2) }
    if ($cmSaveOrDie -gt 0)       { $cmObj['sd']  = $cmSaveOrDie }
    if ($cmHardCC -gt 0)          { $cmObj['cc']  = $cmHardCC }
    if ($cmBurstAoE -gt 0)        { $cmObj['br']  = $cmBurstAoE }
    if ($cmHighDefCount -gt 0)    { $cmObj['hd']  = $cmHighDefCount }
    if ($cmShrines -ge 0)         { $cmObj['sh']  = $cmShrines }
    if ($cmTraps -gt 0)           { $cmObj['tr']  = $cmTraps }
    if ($cmEnv -gt 0)             { $cmObj['env'] = 1 }
    if ($cmFail -gt 0)            { $cmObj['fm']  = 1 }
    if ($cmObj.Count -gt 0) { $defaultCombatMetricsById[$qid] = $cmObj }
}

# Split heavy per-group stat blocks (`st`) and full monster name arrays (`n`) into lazy-loaded monster_Bestiary_Details.js
$bestiarySlimById = [ordered]@{}
$bestiaryDetailsById = [ordered]@{}
foreach ($qk in $defaultBestiaryById.Keys) {
    $slimArr = New-Object System.Collections.ArrayList
    $detMap = [ordered]@{}
    foreach ($ent in $defaultBestiaryById[$qk]) {
        $slim = [ordered]@{ g = $ent['g']; k = $ent['k']; u = $ent['u']; mm = $ent['mm'] }
        if ($ent.Contains('o'))  { $slim['o']  = $ent['o'] }
        if ($ent.Contains('nt')) { $slim['nt'] = $ent['nt'] }
        if ($ent.Contains('dr')) { $slim['dr'] = $ent['dr'] }
        $det = [ordered]@{}
        if ($ent.Contains('st')) {
            $slim['hs'] = 1
            if ($ent['st'].Contains('si')) { $slim['si'] = 1 }
            $det['st'] = $ent['st']
        }
        if ($ent.Contains('n')) { $det['n'] = $ent['n'] }
        if ($det.Count -gt 0) { $detMap[$ent['g']] = $det }
        [void]$slimArr.Add($slim)
    }
    $bestiarySlimById[$qk] = @($slimArr)
    if ($detMap.Count -gt 0) { $bestiaryDetailsById[$qk] = $detMap }
}

$jsOut = New-Object System.Text.StringBuilder
[void]$jsOut.AppendLine("/* Auto-generated from DDO .dat monster cache + Wiki Monster Manual & Bestiary via Scripts/build_monster_manual.ps1 */")
[void]$jsOut.AppendLine("const MONSTER_MANUAL_TYPES = " + ($sortedTypes | ConvertTo-Json -Compress -Depth 4) + ";")
[void]$jsOut.AppendLine("const BESTIARY_SUBRACE_TO_MM = " + ($subraceToMm | ConvertTo-Json -Compress -Depth 3) + ";")
[void]$jsOut.AppendLine("const DAT_CR_P90_BENCHMARKS = " + ($datCrBenchmarks | ConvertTo-Json -Compress -Depth 4) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_MONSTER_KILLS = " + ($defaultKillsById | ConvertTo-Json -Compress -Depth 4) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_MONSTER_UNIQUES = " + ($defaultUniquesById | ConvertTo-Json -Compress -Depth 4) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_OPTIONAL_UNIQUES = " + ($defaultOptUniquesById | ConvertTo-Json -Compress -Depth 5) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_BESTIARY_ENEMIES = " + ($bestiarySlimById | ConvertTo-Json -Compress -Depth 6) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_KILL_TOTALS = " + ($defaultKillTotalsById | ConvertTo-Json -Compress -Depth 3) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_WIKI_DR = " + ($defaultWikiDrById | ConvertTo-Json -Compress -Depth 5) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_DANGERS = " + ($defaultDangersById | ConvertTo-Json -Compress -Depth 5) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_DANGER_TAGS = " + ($defaultDangerTagsById | ConvertTo-Json -Compress -Depth 4) + ";")
[void]$jsOut.AppendLine("const DEFAULT_QUEST_COMBAT_METRICS = " + ($defaultCombatMetricsById | ConvertTo-Json -Compress -Depth 4) + ";")

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$outPath = Join-Path $root 'JavaScript\monster_Manual.js'
[IO.File]::WriteAllText($outPath, $jsOut.ToString(), $utf8NoBom)

$detJs = New-Object System.Text.StringBuilder
[void]$detJs.AppendLine("/* Auto-generated lazy-loaded monster stat blocks & type rosters via Scripts/build_monster_manual.ps1 */")
[void]$detJs.AppendLine("const DEFAULT_QUEST_BESTIARY_DETAILS = " + ($bestiaryDetailsById | ConvertTo-Json -Compress -Depth 6) + ";")
[void]$detJs.AppendLine("(function(){if(typeof DEFAULT_QUEST_BESTIARY_ENEMIES==='undefined'){return;}const D=DEFAULT_QUEST_BESTIARY_DETAILS,Q=Object.keys(D);for(let i=0;i<Q.length;i++){const arr=DEFAULT_QUEST_BESTIARY_ENEMIES[Q[i]];if(!Array.isArray(arr)){continue;}const dm=D[Q[i]];for(let j=0;j<arr.length;j++){const d=dm[arr[j].g];if(d){if(d.st){arr[j].st=d.st;}if(d.n){arr[j].n=d.n;}}}}window._monster_Bestiary_Details_Hydrated=true;})();")
$detPath = Join-Path $root 'JavaScript\monster_Bestiary_Details.js'
[IO.File]::WriteAllText($detPath, $detJs.ToString(), $utf8NoBom)

$kb = [Math]::Round((Get-Item $outPath).Length / 1KB, 1)
$detKb = [Math]::Round((Get-Item $detPath).Length / 1KB, 1)
Write-Host "Built JavaScript\monster_Manual.js ($kb KB) + JavaScript\monster_Bestiary_Details.js ($detKb KB): $($sortedTypes.Count) MM types | $monsterCountIndexed Bestiary monsters | $matchedBestiaryQuests quests | $totalBestiaryGroups enemy groups | $totalWikiDrPills DR/Imm/Vuln pills | $totalDangerQuests danger-tagged quests | $optUniqueMapped optional uniques"
foreach ($sq in @('Heroic::Stopping the Sahuagin','Heroic::Dirty Laundry','Heroic::Caged Beast','Epic::Caged Beast','Epic::Defiler of the Just','Heroic::Sealed in Amber','Heroic::Haywire Foundry','Heroic::The Lords of Dust')) {
    $be = if ($defaultBestiaryById.Contains($sq)) { ($defaultBestiaryById[$sq] | ForEach-Object { "$($_.g):~$($_.k)($($_.u)t$(if($_.mm){",MM=$($_.mm)"}))" }) -join ', ' } else { 'NONE' }
    $dr = if ($defaultWikiDrById.Contains($sq)) { ($defaultWikiDrById[$sq] | ForEach-Object { $_.b }) -join ', ' } else { 'NONE' }
    Write-Host "  $sq`n    Enemies: $be`n    DR/Imm:  $dr"
}
