# Generates JavaScript/monster_Manual.js containing:
#   1) MONSTER_MANUAL_TYPES (all 95 Monster Manual entries from Prologue..Volume 9)
#   2) DEFAULT_QUEST_MONSTER_KILLS (auto-estimated Exterminator kills per quest)
#   3) DEFAULT_QUEST_MONSTER_UNIQUES (auto-estimated Character Hunter base unique variants per quest)
#   4) DEFAULT_QUEST_OPTIONAL_UNIQUES (auto-estimated Character Hunter unique boss/monster kills per optional objective)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

$mmPath = Join-Path $root 'wiki_exports\monster_manual_volumes.json'
$mmRaw = Get-Content $mmPath -Raw | ConvertFrom-Json

$mmTypes = New-Object System.Collections.ArrayList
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
        [void]$mmTypes.Add([ordered]@{
            name  = $name
            group = $group
            vol   = $vol
            cHunt = $cHunt
            cSlay = $cSlay
        })
    }
}

$sortedTypes = @($mmTypes | Sort-Object { $_.vol }, { $_.name })

# Build word-boundary regexes (longest / multi-word names first so e.g. "Fire Giant" beats "Giant", "Earth Elemental" matches cleanly)
$synonymMap = @{
    'Human'            = @('human','humans','bandit','bandits','cultist','cultists','pirate','pirates','mercenary','mercenaries','assassin','assassins','smuggler','smugglers','ruffian','ruffians','thug','thugs')
    'Rat'              = @('rat','rats','dire rat','dire rats')
    'Sahuagin'         = @('sahuagin')
    'Skeleton'         = @('skeleton','skeletons','skeletal')
    'Spider'           = @('spider','spiders','arachnid')
    'Bat'              = @('bat','bats','dire bat')
    'Bugbear'          = @('bugbear','bugbears')
    'Halfling'         = @('halfling','halflings')
    'Hobgoblin'        = @('hobgoblin','hobgoblins')
    'Kobold'           = @('kobold','kobolds')
    'Rust Monster'     = @('rust monster','rust monsters')
    'Scorpion'         = @('scorpion','scorpions')
    'Troglodyte'       = @('troglodyte','troglodytes')
    'Troll'            = @('troll','trolls')
    'Zombie'           = @('zombie','zombies')
    'Earth Elemental'  = @('earth elemental','earth elementals')
    'Elf'              = @('elf','elves','elven')
    'Gargoyle'         = @('gargoyle','gargoyles')
    'Ghoul'            = @('ghoul','ghouls')
    'Mephit'           = @('mephit','mephits')
    'Minotaur'         = @('minotaur','minotaurs')
    'Ooze'             = @('ooze','oozes','slime','gelatinous cube','pudding','ochre jelly')
    'Warforged'        = @('warforged','bladesworn')
    'Wolf'             = @('wolf','wolves','worg','worgs','winter wolf')
    'Wraith'           = @('wraith','wraiths')
    'Beholder'         = @('beholder','beholders','doomsphere')
    'Dwarf'            = @('dwarf','dwarves','duergar')
    'Fiendish Lion'    = @('fiendish lion','fiendish lions')
    'Fire Elemental'   = @('fire elemental','fire elementals')
    'Flesh Golem'      = @('flesh golem','flesh golems')
    'Ghast'            = @('ghast','ghasts')
    'Hezrou'           = @('hezrou')
    'Hill Giant'       = @('hill giant','hill giants')
    'Orthon'           = @('orthon','orthons')
    'Rakshasa'         = @('rakshasa','rakshasas')
    'Abishai'          = @('abishai')
    'Air Elemental'    = @('air elemental','air elementals')
    'Clay Golem'       = @('clay golem','clay golems')
    'Efreet'           = @('efreet','efreeti')
    'Horned Devil'     = @('horned devil','horned devils')
    'Lion'             = @('lion','lions')
    'Mind Flayer'      = @('mind flayer','mind flayers','illithid','illithids')
    'Mummy'            = @('mummy','mummies')
    'Orc'              = @('orc','orcs')
    'Stone Golem'      = @('stone golem','stone golems')
    'Gnoll'            = @('gnoll','gnolls')
    'Hellcat'          = @('hellcat','hellcats')
    'Ice Flenser'      = @('ice flenser','ice flensers')
    'Iron Golem'       = @('iron golem','iron golems')
    'Lich'             = @('lich','liches')
    'Ogre'             = @('ogre','ogres')
    'Scorrow'          = @('scorrow')
    'Succubus'         = @('succubus','succubi')
    'Warforged Titan'  = @('warforged titan')
    'Water Elemental'  = @('water elemental','water elementals')
    'Bearded Devil'    = @('bearded devil','bearded devils','barbazu')
    'Dragon'           = @('dragon','dragons','wyrm')
    'Flesh Render'     = @('flesh render','flesh renders')
    'Hell Hound'       = @('hell hound','hell hounds','hellhound','hellhounds')
    'Iron Defender'    = @('iron defender','iron defenders','homunculus')
    'Mudman'           = @('mudman','mudmen')
    'Quori'            = @('quori','dream reaver','mind sunderer')
    'Shadow'           = @('shadow','shadows','shadowfiend')
    'Tiefling'         = @('tiefling','tieflings')
    'Yugoloth'         = @('yugoloth','yugoloths','nycaloth','arcanaloth','mezzoloth')
    'Bear'             = @('bear','bears','dire bear')
    'Draegloth'        = @('draegloth')
    'Dretch'           = @('dretch','dretches')
    'Drider'           = @('drider','driders')
    'Drow'             = @('drow')
    'Glabrezu'         = @('glabrezu')
    'Monstrous Plant'  = @('monstrous plant','shambling mound','blight','twig blight','vine blight','myconid')
    'Purple Worm'      = @('purple worm','purple worms')
    'Werewolf'         = @('werewolf','werewolves','lycanthrope')
    'Yuan-ti'          = @('yuan-ti','yuanti')
    'Animated Object'  = @('animated object','animated armor','living armor','broom','rug of smothering')
    'Forgewraith'      = @('forgewraith','forgewraiths')
    'Gnome'            = @('gnome','gnomes')
    'Goblin'           = @('goblin','goblins')
    'Griffon'          = @('griffon','griffons')
    'Harpy'            = @('harpy','harpies')
    'Living Spell'     = @('living spell','living spells','living meteor','living burning','living fireball','living lightning')
    'Marilith'         = @('marilith','mariliths')
    'Satyr'            = @('satyr','satyrs')
    'Wight'            = @('wight','wights')
    'Eladrin'          = @('eladrin','ghaele','bralani')
    'Fire Giant'       = @('fire giant','fire giants')
    'Fire Reaver'      = @('fire reaver','fire reavers')
    'Hyena'            = @('hyena','hyenas')
    'Magefire Cannon'  = @('magefire cannon','magefire cannons')
    'Mimic'            = @('mimic','mimics')
    'Owlbear'          = @('owlbear','owlbears')
    'Quell'            = @('quell','quells')
    'Raven'            = @('raven','ravens')
    'Wheep'            = @('wheep','wheeps')
}

$compiledMatchers = New-Object System.Collections.ArrayList
foreach ($t in $sortedTypes) {
    $terms = if ($synonymMap.ContainsKey($t.name)) { $synonymMap[$t.name] } else { @($t.name.ToLowerInvariant()) }
    $escTerms = ($terms | ForEach-Object { [regex]::Escape($_) }) -join '|'
    $rx = New-Object System.Text.RegularExpressions.Regex("(?i)\b(?:$escTerms)\b", [System.Text.RegularExpressions.RegexOptions]::Compiled)
    [void]$compiledMatchers.Add(@{ Name = $t.name; Rx = $rx; cSlay = $t.cSlay; cHunt = $t.cHunt })
}

$optKillVerbRx = [regex]::new('(?i)\b(kill|slay|defeat|destroy|eliminate|vanquish|assassinate|hunt|dispatch|execute|end|stop|crush|clear|exterminate|wipe out)\b', [System.Text.RegularExpressions.RegexOptions]::Compiled)
$optNonMonsterObjectRx = [regex]::new('(?i)\b(armory|shrine|supply|supplies|crate|crates|barrel|barrels|altar|altars|egg|eggs|portal|portals|crystal|crystals|statue|statues|door|doors|gate|gates|banner|banners|totem|totems|web|webs|machine|generator|device|obelisk|mirror|pillar|pillars|relic|focus|ward|wards|tome|book|scroll|cauldron|brazier|bell|cannon|catapult|ballista|barricade|trap|traps|seal|seals|urn|urns|mirror|mirrors|phylactery|artifact|device|mechanism|crystal|conduit|rune|runes|beacon|spire|engine|lock|chest|box|urn|vial|jar|idol|symbol|sigil|effigy|sarcophagus|coffin|nest|hive|egg sac|webbing)\b', [System.Text.RegularExpressions.RegexOptions]::Compiled)
$optBossNounRx = [regex]::new('(?i)\b(boss|named|champion|chief|chieftain|leader|captain|lord|lady|queen|king|warden|shaman|witch doctor|necromancer|priest|priestess|mage|wizard|sorcerer|warlord|commander|general|overseer|master|lieutenant|enforcer|guardian|alpha|matriarch|patriarch|broodmother|elder|archmage|executioner|butcher|ravager|smasher|stalker|hunter|assassin|slayer|knight|paladin|assassin|herald|avatar|demigod|high priest)\b', [System.Text.RegularExpressions.RegexOptions]::Compiled)
$specialNamedBossFamily = @{
    'muck'          = 'Ooze'
    'miasma'        = 'Ooze'
    'bloodknuckles' = 'Ogre'
    'rhakmel'       = 'Kobold'
    'madooroh'      = 'Ogre'
    'bronkarz'      = 'Ogre'
    'grundok'       = 'Hobgoblin'
    'brakhash'      = 'Hobgoblin'
    'zizoo'         = 'Kobold'
    'rakhat'        = 'Kobold'
    'kiv nerl'      = 'Sahuagin'
    'graymurk'      = 'Bugbear'
    'kisslor'       = 'Kobold'
    'drenyl'        = 'Sahuagin'
    'jacoby'        = 'Human'
    'drexelhand'    = 'Human'
    'r''zzix'       = 'Beholder'
    'maldetto'      = 'Human'
    'irk'           = 'Goblin'
    'gish'          = 'Hobgoblin'
    'scrappy'       = 'Warforged'
    'animatic'      = 'Warforged'
    'strahd'        = 'Vampire'
    'baba'          = 'Human'
    'velah'         = 'Dragon'
    'harry'         = 'Horned Devil'
    'arraetrikos'   = 'Horned Devil'
    'sulu'          = 'Horned Devil'
    'suulomades'    = 'Horned Devil'
    'horoth'        = 'Horned Devil'
    'lailat'        = 'Marilith'
    'sor''jek'      = 'Lich'
    'mentau'        = 'Flesh Golem'
    'vol'           = 'Lich'
    'cholthulzz'    = 'Beholder'
    'doomsphere'    = 'Beholder'
    'cinnis'        = 'Lich'
    'high priest'   = 'Sahuagin'
}
$variantQualifierRx = [regex]::new('(?i)\b(warrior|archer|shaman|thrower|sentry|guard|captain|champion|chief|chieftain|witch doctor|necromancer|priest|priestess|cleric|mage|wizard|sorcerer|warlock|caster|spellcaster|fighter|barbarian|rogue|assassin|brute|scout|hunter|stalker|sniper|adept|initiate|cultist|elder|alpha|matriarch|patriarch|knight|paladin|enforcer|raider|berserker|skirmisher|slayer|reaver|devourer|mystic|acolyte|zealot|fanatic|marauder|cutthroat|pirate|bandit|thug|sellsword|mercenary|soldier|trooper|sentinel|warden|overseer|lieutenant|commander|warlord|executioner|butcher|ravager|dire|fiendish|frenzied|corrupted|blighted|dread|ancient|frost|fire|ice|storm|shadow|blood|iron|flame|acid|arcane|infernal|abyssal|spectral|skeletal|undead|zombie|ghoul|wight)\b', [System.Text.RegularExpressions.RegexOptions]::Compiled)
$mainObjBossRx = [regex]::new('(?mi)^\s*\|\s*(?:objective_\d+|chest)\s*=(.+)$', [System.Text.RegularExpressions.RegexOptions]::Compiled)

# Load quest wiki texts from master_quests + missing_and_special_quests + update_81_demogorgon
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

$tablePath = Join-Path $root 'JavaScript\JSON_Table.js'
$tableTxt = [IO.File]::ReadAllText($tablePath)
$sIdx = $tableTxt.IndexOf('let table_Body_Array = ')
$rows = ($tableTxt.Substring($sIdx + 23).Trim().TrimEnd(';')) | ConvertFrom-Json

$defaultKillsById = [ordered]@{}
$defaultUniquesById = [ordered]@{}
$defaultOptUniquesById = [ordered]@{}
$matchedQuests = 0
$optUniqueMapped = 0

foreach ($r in $rows) {
    if ($r.adventure_Type -in @('Non-Adventure','Adventure Area')) { continue }
    $name = [string]$r.adventure_Name
    $tier = [string]$r.adventure_Tier
    $c = $null
    if ($wikiByTitle.ContainsKey($name)) { $c = $wikiByTitle[$name] }
    elseif ($wikiByLower.ContainsKey($name.ToLowerInvariant())) { $c = $wikiByLower[$name.ToLowerInvariant()] }
    if (-not $c -and $r.adventure_Link) {
        $slug = ([string]$r.adventure_Link -replace '^https://ddowiki\.com/page/', '') -replace '_', ' '
        $slug = [Uri]::UnescapeDataString($slug)
        if ($wikiByTitle.ContainsKey($slug)) { $c = $wikiByTitle[$slug] }
        elseif ($wikiByLower.ContainsKey($slug.ToLowerInvariant())) { $c = $wikiByLower[$slug.ToLowerInvariant()] }
    }
    if (-not $c) { continue }
    if ($c -match '(?mi)^\s*\|\s*nomonsters\s*=\s*true') { continue }

    # Estimate typical kills per run from onslaught / conquest / aggression or quest length
    $estTotal = 0
    if ($c -match '(?mi)^\s*\|\s*onslaught\s*=\s*(\d+)') { $estTotal = [int]$matches[1] }
    elseif ($c -match '(?mi)^\s*\|\s*conquest\s*=\s*(\d+)') { $estTotal = [int][Math]::Round([int]$matches[1] * 0.67) }
    elseif ($c -match '(?mi)^\s*\|\s*aggression\s*=\s*(\d+)') { $estTotal = [int]$matches[1] * 2 }
    else {
        switch ($r.adventure_Length) {
            'Short'     { $estTotal = 16 }
            'Medium'    { $estTotal = 28 }
            'Long'      { $estTotal = 44 }
            'Very Long' { $estTotal = 68 }
            default     { $estTotal = 24 }
        }
    }
    if ($estTotal -le 0) { continue }

    # Strip boilerplate metadata/external links/categories before scanning monster mentions
    $scanTxt = $c -replace '(?si)\|\s*(?:external|mappic|loadingpic|collectable\d+|npcreward|verified_nodes)\s*=[^\n]*', ''
    $scanTxt = $scanTxt -replace '\[\[Category:[^\]]+\]\]', ''
    $scanTxt = $scanTxt -replace '\{\{OnYouTube\|[^}]+\}\}', ''

    $hits = New-Object System.Collections.ArrayList
    foreach ($cm in $compiledMatchers) {
        $cnt = $cm.Rx.Matches($scanTxt).Count
        if ($cnt -gt 0) {
            # Avoid false positives on generic words ("shadow", "raven", "human", "elf", "dwarf", "dragon", "bear") if only mentioned once
            if ($cnt -eq 1 -and $cm.Name -in @('Shadow','Raven','Human','Elf','Dwarf','Halfling','Gnome','Bear','Lion','Dragon')) {
                continue
            }
            # Weight rarer boss-like creatures lower than main trash mobs
            $weight = if ($cm.cSlay -le 240) { [Math]::Min($cnt, 1) }
                      elseif ($cm.cSlay -le 600) { [Math]::Min($cnt, 2) }
                      else { [Math]::Min($cnt, 8) }
            [void]$hits.Add([PSCustomObject]@{ Name = $cm.Name; Rx = $cm.Rx; Count = $cnt; Weight = $weight; cSlay = $cm.cSlay; cHunt = $cm.cHunt })
        }
    }

    if ($hits.Count -eq 0) { continue }
    $topHits = @($hits | Sort-Object -Property @{Expression='Count';Descending=$true}, @{Expression='cSlay';Descending=$true} | Select-Object -First 4)
    $sumW = ($topHits | Measure-Object -Property Weight -Sum).Sum
    if ($sumW -le 0) { continue }

    $killMap = [ordered]@{}
    $uniqueMap = [ordered]@{}
    $primaryFamily = $topHits[0].Name

    # Count distinct main-path named bosses from objective_* and chest lines
    $mainBossByFamily = @{}
    $seenBossTokens = New-Object 'System.Collections.Generic.HashSet[string]'
    foreach ($bm in $mainObjBossRx.Matches($c)) {
        $lineTxt = $bm.Groups[1].Value
        if (-not $optKillVerbRx.IsMatch($lineTxt) -and $lineTxt -notmatch '(?i)\b(?:defeating|killing|slaying|boss|leader|brother)\b') { continue }
        $bossFam = $null
        $lowLine = $lineTxt.ToLowerInvariant()
        foreach ($bk in $specialNamedBossFamily.Keys) {
            if ($lowLine.Contains($bk)) { $bossFam = $specialNamedBossFamily[$bk]; break }
        }
        if (-not $bossFam) {
            foreach ($cm in $compiledMatchers) {
                if ($cm.Rx.IsMatch($lineTxt)) { $bossFam = $cm.Name; break }
            }
        }
        if (-not $bossFam -and -not $optNonMonsterObjectRx.IsMatch($lineTxt)) {
            if ($lineTxt -match '(?i)\b(?:defeat|defeating|kill|killing|slay|slaying)\s+(?:the\s+)?(?:\[\[([^|\]]+)|([A-Z][A-Za-z''\-]{2,}(?:\s+[A-Z][A-Za-z''\-]{2,})?))') {
                $tok = if ($matches[1]) { $matches[1].Trim() } else { $matches[2].Trim() }
                if ($tok -and $seenBossTokens.Add($tok.ToLowerInvariant())) {
                    $bossFam = $primaryFamily
                }
            }
        }
        if ($bossFam) {
            $dedupKey = "$bossFam::$($lineTxt.Trim().ToLowerInvariant())"
            if ($seenBossTokens.Add($dedupKey)) {
                $mainBossByFamily[$bossFam] = ([int]$mainBossByFamily[$bossFam]) + 1
            }
        }
    }

    foreach ($h in $topHits) {
        $k = [int][Math]::Max(1, [Math]::Round($estTotal * ($h.Weight / $sumW)))
        if ($h.cSlay -le 240) { $k = [Math]::Min($k, 2) }
        elseif ($h.cSlay -le 600) { $k = [Math]::Min($k, 5) }
        $killMap[$h.Name] = $k

        # Count distinct named variant qualifiers appearing near this monster family in the wiki text
        $foundVariants = New-Object 'System.Collections.Generic.HashSet[string]'
        foreach ($mm in $h.Rx.Matches($scanTxt)) {
            $wStart = [Math]::Max(0, $mm.Index - 28)
            $wLen = [Math]::Min($scanTxt.Length - $wStart, $mm.Length + 56)
            $win = $scanTxt.Substring($wStart, $wLen)
            foreach ($vm in $variantQualifierRx.Matches($win)) {
                [void]$foundVariants.Add($vm.Groups[1].Value.ToLowerInvariant())
            }
            if ($foundVariants.Count -ge 7) { break }
        }

        # Estimate abundant distinct trash variants + default named bosses on the main path
        $abundantU = if ($k -ge 55 -and $h.cHunt -ge 45) { 6 }
                     elseif ($k -ge 35 -and $h.cHunt -ge 30) { 5 }
                     elseif ($k -ge 20 -and $h.cHunt -ge 18) { 4 }
                     elseif ($k -ge 10 -and $h.cHunt -ge 10) { 3 }
                     elseif ($k -ge 4 -and $h.cHunt -ge 5) { 2 }
                     else { 1 }
        $u = [Math]::Max($abundantU, [Math]::Min(7, $foundVariants.Count))
        $bossBonus = [Math]::Min(3, [int]$mainBossByFamily[$h.Name])
        $u = $u + $bossBonus
        $maxCapU = [Math]::Max(1, [Math]::Min(9, [int][Math]::Ceiling($h.cHunt * 0.35)))
        $u = [Math]::Min($u, $maxCapU)
        $uniqueMap[$h.Name] = $u
    }
    # Include any default named boss whose family wasn't in topHits (e.g. Bloodknuckles = Ogre in Ringleader, Jacoby = Human in Collaborator)
    foreach ($bf in $mainBossByFamily.Keys) {
        if (-not $uniqueMap.Contains($bf)) {
            $uniqueMap[$bf] = [Math]::Min(3, [int]$mainBossByFamily[$bf])
        }
    }

    # Parse optional objectives for named boss / unique monster kills
    $optUniques = [ordered]@{}
    if ($r.optional_Objectives -and $r.optional_Objectives.Count -gt 0) {
        for ($oi = 0; $oi -lt $r.optional_Objectives.Count; $oi++) {
            $oTitle = [string]$r.optional_Objectives[$oi].title
            if (-not $oTitle) { continue }
            $hasKillVerb = $optKillVerbRx.IsMatch($oTitle)
            $hasBossNoun = $optBossNounRx.IsMatch($oTitle)
            if (-not $hasKillVerb -and -not $hasBossNoun) { continue }
            # Skip non-monster inanimate object destruction unless a monster type is directly named
            $directFamily = $null
            foreach ($cm in $compiledMatchers) {
                if ($cm.Rx.IsMatch($oTitle)) {
                    $directFamily = $cm.Name
                    break
                }
            }
            if (-not $directFamily) {
                $lowTitle = $oTitle.ToLowerInvariant()
                foreach ($bk in $specialNamedBossFamily.Keys) {
                    if ($lowTitle.Contains($bk)) {
                        $directFamily = $specialNamedBossFamily[$bk]
                        break
                    }
                }
            }
            if (-not $directFamily -and $optNonMonsterObjectRx.IsMatch($oTitle)) { continue }
            # Skip "kill X monsters" trash-count optionals unless boss/named/unique monster is indicated
            if (-not $directFamily -and -not $hasBossNoun -and $oTitle -match '(?i)\b(?:kill|slay|defeat)\s+\d+\s+(?:enemies|monsters|foes|creatures|mobs)\b') { continue }

            $chosenFamily = $directFamily
            if (-not $chosenFamily) {
                # Try to extract named boss token after verb (e.g. "Kill Madooroh", "Defeat Graymurk") and look near it in wiki text
                if ($oTitle -match '(?i)\b(?:kill|slay|defeat|destroy|eliminate|vanquish|assassinate|hunt)\s+(?:the\s+)?([A-Z][A-Za-z''\-]{2,}(?:\s+[A-Z][A-Za-z''\-]{2,})?)') {
                    $bossToken = $matches[1].Trim()
                    $bIdx = $scanTxt.IndexOf($bossToken, [System.StringComparison]::OrdinalIgnoreCase)
                    if ($bIdx -ge 0) {
                        $wStart = [Math]::Max(0, $bIdx - 90)
                        $wLen = [Math]::Min($scanTxt.Length - $wStart, 220)
                        $window = $scanTxt.Substring($wStart, $wLen)
                        foreach ($cm in $compiledMatchers) {
                            if ($cm.Rx.IsMatch($window)) {
                                $chosenFamily = $cm.Name
                                break
                            }
                        }
                    }
                }
            }
            if (-not $chosenFamily) {
                # Only attribute to primary family if the optional looks like a specific named boss or champion
                if ($hasBossNoun -or $oTitle -match '(?i)\b(?:kill|slay|defeat|eliminate|assassinate|vanquish)\s+(?:the\s+)?[A-Z][a-z''\-]{2,}') {
                    $chosenFamily = $primaryFamily
                }
            }
            if ($chosenFamily) {
                $optUniques[[string]$oi] = @{ $chosenFamily = 1 }
                $optUniqueMapped++
            }
        }
    }

    if ($killMap.Count -gt 0) {
        $qid = "${tier}::${name}"
        $defaultKillsById[$qid] = $killMap
        $defaultUniquesById[$qid] = $uniqueMap
        if ($optUniques.Count -gt 0) {
            $defaultOptUniquesById[$qid] = $optUniques
        }
        $matchedQuests++
    }
}

$sb = New-Object System.Text.StringBuilder
[void]$sb.Append("/* Auto-generated by Scripts/build_monster_manual.ps1 from DDO Wiki Monster Manual volumes + quest pages */`n")
[void]$sb.Append("const MONSTER_MANUAL_TYPES = ")
[void]$sb.Append((ConvertTo-Json $sortedTypes -Depth 4 -Compress))
[void]$sb.Append(";`n")
[void]$sb.Append("const DEFAULT_QUEST_MONSTER_KILLS = {")
$firstQ = $true
foreach ($qid in $defaultKillsById.Keys) {
    if (-not $firstQ) { [void]$sb.Append(",") }
    $firstQ = $false
    $escQ = ($qid -replace '\\', '\\' -replace '"', '\"')
    $kmJson = ConvertTo-Json $defaultKillsById[$qid] -Compress
    [void]$sb.Append("`"$escQ`":$kmJson")
}
[void]$sb.Append("};`n")
[void]$sb.Append("const DEFAULT_QUEST_MONSTER_UNIQUES = {")
$firstU = $true
foreach ($qid in $defaultUniquesById.Keys) {
    if (-not $firstU) { [void]$sb.Append(",") }
    $firstU = $false
    $escQ = ($qid -replace '\\', '\\' -replace '"', '\"')
    $umJson = ConvertTo-Json $defaultUniquesById[$qid] -Compress
    [void]$sb.Append("`"$escQ`":$umJson")
}
[void]$sb.Append("};`n")
[void]$sb.Append("const DEFAULT_QUEST_OPTIONAL_UNIQUES = {")
$firstO = $true
foreach ($qid in $defaultOptUniquesById.Keys) {
    if (-not $firstO) { [void]$sb.Append(",") }
    $firstO = $false
    $escQ = ($qid -replace '\\', '\\' -replace '"', '\"')
    $ouJson = ConvertTo-Json $defaultOptUniquesById[$qid] -Depth 4 -Compress
    [void]$sb.Append("`"$escQ`":$ouJson")
}
[void]$sb.Append("};`n")

$outPath = Join-Path $root 'JavaScript\monster_Manual.js'
[IO.File]::WriteAllText($outPath, $sb.ToString(), (New-Object System.Text.UTF8Encoding($false)))
$kb = [Math]::Round((Get-Item $outPath).Length / 1024.0, 1)
Write-Host "Built JavaScript\monster_Manual.js: $($sortedTypes.Count) MM types | $matchedQuests quests | $optUniqueMapped optional boss uniques | $kb KB"
$defaultKillsById.Keys | Where-Object { $_ -match 'Collaborator|Ringleader|Durk|Just Business|Caverns of Korromar|Shadow Crypt' } | Select-Object -First 8 | ForEach-Object {
    $ouStr = if ($defaultOptUniquesById.Contains($_)) { ConvertTo-Json $defaultOptUniquesById[$_] -Depth 4 -Compress } else { '{}' }
    Write-Host "  $_ => Kills=$(ConvertTo-Json $defaultKillsById[$_] -Compress) | BaseUniq=$(ConvertTo-Json $defaultUniquesById[$_] -Compress) | OptUniq=$ouStr"
}
