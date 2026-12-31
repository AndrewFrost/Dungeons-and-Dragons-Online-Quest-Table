# Offline DDO Core Abilities, Weapon Attack Speeds & Base Weapon Catalog Extractor
# Generates JavaScript/combat_Ability_Data.js from local client_gamelogic.dat
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File Scripts\extract_core_abilities_and_weapons.ps1

param(
    [string]$DdoDir = ""
)

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
. "$repo\Scripts\ddo_3d_map_renderer_core.ps1"

$resolvedDir = Resolve-DdoInstallDir $DdoDir
$outPath = Join-Path $repo "JavaScript\combat_Ability_Data.js"

Add-Type -TypeDefinition @'
using System;
public static class AbilityExtractPreScan {
    public static bool HasPair(byte[] b, uint p) {
        if (b == null || b.Length < 12) return false;
        int lim = b.Length - 8;
        for (int i = 4; i <= lim; i++) {
            if (BitConverter.ToUInt32(b, i) == p && BitConverter.ToUInt32(b, i + 4) == p) return true;
        }
        return false;
    }
    public static int FindIntProp(byte[] b, uint p) {
        if (b == null || b.Length < 16) return -1;
        int lim = b.Length - 12;
        for (int i = 4; i <= lim; i++) {
            if (BitConverter.ToUInt32(b, i) == p && BitConverter.ToUInt32(b, i + 4) == p) {
                return BitConverter.ToInt32(b, i + 8);
            }
        }
        return -1;
    }
}
'@

function Strip-DdoRichText([string]$s) {
    if (-not $s) { return "" }
    $t = $s.Trim('"')
    $t = $t -replace '\\n', ' '
    $t = $t -replace '<[^>]+>', ''
    $t = $t -replace '</?rgb(?:=#[0-9A-Fa-f]+)?', ''
    $t = $t -replace '<[^>]*$', ''
    $t = $t -replace '\s+', ' '
    return $t.Trim()
}

function Parse-DiceAvg([string]$expr) {
    if (-not $expr) { return 0.0 }
    $s = $expr.Trim('"').Trim()
    if ($s -match '^(\d+)d(\d+)([+-]\d+)?$') {
        $n = [double]$Matches[1]; $d = [double]$Matches[2]
        $b = if ($Matches[3]) { [double]$Matches[3] } else { 0.0 }
        return $n * ($d + 1.0) / 2.0 + $b
    }
    if ($s -match '^-?\d+(\.\d+)?$') { return [double]$s }
    return 0.0
}

function Map-DamageFlagsToElem([string]$dfHex, [string]$descTxt) {
    $v = [uint64]0
    if ($dfHex -match '^0x([0-9A-Fa-f]+)$') {
        try { $v = [Convert]::ToUInt64($Matches[1], 16) } catch { $v = 0 }
    }
    # Bit indices from DamageFlags enum (bit = 1 << (enumVal - 1))
    # 1=Slash(0x1), 2=Pierce(0x2), 3=Bludgeon(0x4), 4=Acid(0x8), 5=Sonic(0x10), 6=Fire(0x20),
    # 7=Electric(0x40), 8=Cold(0x80), 9=Good(0x100), 10=Evil(0x200), 11=Law(0x400), 12=Chaos(0x800),
    # 17=Poison(0x10000), 20=Force(0x80000), 22=Light(0x200000), 23=Positive(0x400000),
    # 24=Negative(0x800000), 25=Repair(0x1000000), 26=Bane(0x2000000)
    if (($v -band 0x20) -ne 0) { return "fire" }
    if (($v -band 0x80) -ne 0) { return "cold" }
    if (($v -band 0x40) -ne 0) { return "electric" }
    if (($v -band 0x08) -ne 0) { return "acid" }
    if (($v -band 0x10) -ne 0) { return "sonic" }
    if (($v -band 0x200000) -ne 0) { return "light" }
    if (($v -band 0x80000) -ne 0) { return "force" }
    if (($v -band 0x400000) -ne 0) { return "positive" }
    if (($v -band 0x800000) -ne 0) { return "negative" }
    if (($v -band 0x1000000) -ne 0) { return "repair" }
    if (($v -band 0x10000) -ne 0) { return "poison" }
    if (($v -band 0x100) -ne 0) { return "good" }
    if (($v -band 0x400) -ne 0) { return "law" }
    if (($v -band 0x800) -ne 0) { return "chaos" }
    if (($v -band 0x200) -ne 0) { return "evil" }
    if (($v -band 0x2000000) -ne 0) { return "force" } # Bane / Untyped
    if (($v -band 0x07) -ne 0) { return "physical" }
    # Fallback from description
    if ($descTxt -match '(?i)\bfire\b') { return "fire" }
    if ($descTxt -match '(?i)\bcold\b|frost|ice\b') { return "cold" }
    if ($descTxt -match '(?i)\belectric|lightning') { return "electric" }
    if ($descTxt -match '(?i)\bacid\b') { return "acid" }
    if ($descTxt -match '(?i)\bsonic\b') { return "sonic" }
    if ($descTxt -match '(?i)\blight damage') { return "light" }
    if ($descTxt -match '(?i)\bforce damage|untyped') { return "force" }
    if ($descTxt -match '(?i)\bpositive energy|heal') { return "positive" }
    if ($descTxt -match '(?i)\bnegative energy') { return "negative" }
    if ($descTxt -match '(?i)\bpoison damage') { return "poison" }
    return "force"
}

function Read-BabTable($core, [uint32]$did79) {
    $pidMove = [uint32]0x1000301D
    $pidStand = [uint32]0x10000C10
    $b = $core.GameLogic.ReadDid($core.GlFs, $did79)
    $p = 5; $cnt = [int]$b[$p++]; if (($cnt -band 0x80) -ne 0) { $cnt = (($cnt -band 0x7F) -shl 8) -bor $b[$p++] }
    $standArr = @(); $moveArr = @()
    for ($i = 0; $i -lt $cnt; $i++) {
        $k1 = [BitConverter]::ToUInt32($b, $p); $p += 8
        if ($k1 -eq 0x10001B83) {
            $n = [BitConverter]::ToInt32($b, $p); $p += 4
            for ($j = 0; $j -lt $n; $j++) {
                $p += 5
                $fc = [int]$b[$p++]; if (($fc -band 0x80) -ne 0) { $fc = (($fc -band 0x7F) -shl 8) -bor $b[$p++] }
                $sv = 0.0; $mv = 0.0
                for ($f = 0; $f -lt $fc; $f++) {
                    $fk = [BitConverter]::ToUInt32($b, $p); $p += 8
                    $val = $core.Eng.ReadAndFormatValue($b, [ref]$p, $core.Eng.Schema[$fk], $core.LocFs, 0)
                    if ($fk -eq $pidStand) { $sv = [Math]::Round([double]$val, 6) }
                    elseif ($fk -eq $pidMove) { $mv = [Math]::Round([double]$val, 6) }
                }
                if ($j -le 26) { $standArr += $sv; $moveArr += $mv }
            }
        } else {
            $null = $core.Eng.ReadAndFormatValue($b, [ref]$p, $core.Eng.Schema[$k1], $core.LocFs, 0)
        }
    }
    return @{ stand = $standArr; move = $moveArr }
}

function Read-ActionTimingMeta($core, [uint32]$did79) {
    $res = @{ speed_Prop = "current_style"; anim_Sec = 0.0; action_Lock_Sec = 0.0; resets_Chain = $true; allows_ST = $null; has_Speed_Field = $false }
    if ($did79 -eq 0 -or -not $core.GameLogic.ByDid.ContainsKey($did79)) { return $res }
    $b = $core.GameLogic.ReadDid($core.GlFs, $did79)
    if ($null -eq $b -or $b.Length -lt 16) { return $res }
    $p = 4; if (-not $core.Eng.SkipPropertyBagBody($b, [ref]$p, 0)) { return $res }
    $bag = $core.Eng.DecodePropertyBag($b, 4, $core.LocFs)
    $m = @{}; foreach ($r in $bag) { $m[$r.Key] = $r.Value }

    if ($m.ContainsKey("Action@Action.m_eAnimationSpeedMultiplierProperty")) {
        $res.has_Speed_Field = $true
        $sp = "$($m['Action@Action.m_eAnimationSpeedMultiplierProperty'])"
        if ($sp -match 'Speed\.CurrentStyle') { $res.speed_Prop = "current_style" }
        elseif ($sp -match 'Speed\.OverallMelee') { $res.speed_Prop = "overall_melee" }
        elseif ($sp -match 'Speed\.OverallMissile|Speed\.Missile') { $res.speed_Prop = "overall_missile" }
        else { $res.speed_Prop = "fixed" }
    } else {
        $res.speed_Prop = "fixed"
    }
    if ($m.ContainsKey("Action.Attack@Action::m_fAnimationTime")) {
        $at = 0.0
        if ([double]::TryParse("$($m['Action.Attack@Action::m_fAnimationTime'])", [ref]$at) -and $at -gt 0.0) {
            $res.anim_Sec = [Math]::Round($at, 3)
        }
    }
    if ($m.ContainsKey("Action@Action.m_fCooldownDuration3")) {
        $c3 = 0.0
        if ([double]::TryParse("$($m['Action@Action.m_fCooldownDuration3'])", [ref]$c3) -and $c3 -gt 0.0) {
            $res.action_Lock_Sec = [Math]::Round($c3, 3)
        }
    }
    if ($m.ContainsKey("Action.Attack@Action::m_bIsChainAttack")) {
        $res.resets_Chain = ("$($m['Action.Attack@Action::m_bIsChainAttack'])" -ne "true")
    }
    if ($m.ContainsKey("Action_AllowsStrikeThrough")) {
        $res.allows_ST = ("$($m['Action_AllowsStrikeThrough'])" -eq "true")
    }
    return $res
}

$core = [DdoMapCoreEngine]::Open($resolvedDir)
try {
    Write-Host "1. Extracting Weapon Combat Styles & BAB Speed Tables..."
    $styleSpecs = [ordered]@{
        "1hand"          = @{ label="1-Handed / SWF";             babDid=0x79002890; stand=@(0.38,0.43,0.50,0.68);      move=@(0.45,0.32);     mode="melee";  reach=2.0; arc=90;  st=0; oh=0;    optReset=2 }
        "shield"         = @{ label="Sword & Board (Shield)";     babDid=0x79002892; stand=@(0.33,0.43,0.50,0.68);      move=@(0.45,0.32);     mode="melee";  reach=2.0; arc=90;  st=0; oh=0;    optReset=2 }
        "twf"            = @{ label="Two-Weapon Fighting (Dual)"; babDid=0x79002891; stand=@(0.33,0.45,0.73,0.62);      move=@(0.50,0.40);     mode="melee";  reach=2.0; arc=90;  st=0; oh=0.80; optReset=2 }
        "thf_sword"      = @{ label="2H Sword / Falchion";        babDid=0x79002893; stand=@(0.625,0.625,0.625,0.625);  move=@(0.625,0.625);   mode="melee";  reach=2.0; arc=90;  st=1; oh=0;    optReset=4 }
        "thf_axe"        = @{ label="2H Greataxe / Maul";         babDid=0x7900288F; stand=@(0.625,0.625,0.625,0.625);  move=@(0.625,0.625);   mode="melee";  reach=2.0; arc=90;  st=1; oh=0;    optReset=4 }
        "staff"          = @{ label="Quarterstaff (2H)";          babDid=0x79002894; stand=@(0.50,0.50,0.75,0.75);      move=@(0.41,0.35);     mode="melee";  reach=2.0; arc=90;  st=1; oh=0;    optReset=2 }
        "handwraps"      = @{ label="Monk / Handwraps";           babDid=0x79026F67; stand=@(0.33,0.45,0.40,0.60);      move=@(0.45,0.31);     mode="melee";  reach=2.0; arc=90;  st=0; oh=0.80; optReset=3 }
        "claw"           = @{ label="Shifter / Claw";             babDid=0x79026F67; stand=@(0.445,0.445,0.445,0.445);  move=@(0.445,0.445);   mode="melee";  reach=2.0; arc=90;  st=0; oh=0.80; optReset=4 }
        "unarmed"        = @{ label="Non-Monk Unarmed";           babDid=0x79002890; stand=@(0.33,0.33,1.20,0.60);      move=@(0.35,0.35);     mode="melee";  reach=2.0; arc=90;  st=0; oh=0;    optReset=2 }
        "wolf"           = @{ label="Druid Wolf / Winter Wolf";   babDid=0x79030207; stand=@(0.39,0.39,0.39,0.75);      move=@(0.45,0.32);     mode="melee";  reach=2.0; arc=90;  st=0; oh=0;    optReset=3 }
        "bear"           = @{ label="Druid Bear / Dire Bear";     babDid=0x79030206; stand=@(0.38,0.38,0.446,0.77);     move=@(0.45,0.32);     mode="melee";  reach=2.0; arc=90;  st=1; oh=0;    optReset=3 }
        "bow"            = @{ label="Longbow / Shortbow";         babDid=0x79004919; stand=@(0.80);                     move=@(0.80);          mode="ranged"; reach=45.0; arc=45; st=0; oh=0; optReset=0; deadZone=0.30 }
        "xbow_heavy"     = @{ label="Heavy / Light / Great Xbow"; babDid=0x7900491A; stand=@(0.35);                     move=@(0.35);          mode="ranged"; reach=45.0; arc=45; st=0; oh=0; optReset=0; deadZone=0.30; reloadBase=0.95; rapidReload=0.65; rapidShotReload=0.10 }
        "xbow_repeating" = @{ label="Repeating Crossbow (3-Bolt)";babDid=0x79005C70; stand=@(0.39,0.39,0.55);           move=@(0.39,0.39,0.55);mode="ranged"; reach=45.0; arc=45; st=0; oh=0; optReset=0; deadZone=0.30; reloadBase=1.40; rapidReload=0.40; rapidShotReload=0.07; burst=3 }
        "xbow_dual"      = @{ label="Inquisitive Dual Crossbow";  babDid=0x7900491A; stand=@(0.35,0.35);                move=@(0.35,0.35);     mode="ranged"; reach=45.0; arc=45; st=0; oh=0; optReset=0; deadZone=0.30; reloadBase=0.80; rapidReload=0.20; rapidShotReload=0.05; burst=2 }
        "thrown"         = @{ label="Thrown (Dagger/Dart/Shuri)"; babDid=0x79004918; stand=@(2.083);                    move=@(2.083);         mode="ranged"; reach=30.0; arc=45; st=0; oh=0; optReset=0 }
        "eldritch_blast" = @{ label="Warlock Eldritch Blast";     babDid=0x790285BF; stand=@(1.10);                     move=@(1.10);          mode="spell";  reach=36.0; arc=120; st=0; oh=0; optReset=0 }
    }
    $weaponProfilesOut = [ordered]@{}
    foreach ($kv in $styleSpecs.GetEnumerator()) {
        $sp = $kv.Value
        $babTbl = Read-BabTable $core ([uint32]$sp.babDid)
        $entry = [ordered]@{
            label = $sp.label
            mode  = $sp.mode
            stand_Chain = $sp.stand
            move_Chain  = $sp.move
            bab_Stand   = $babTbl.stand
            bab_Move    = $babTbl.move
            reach_M     = $sp.reach
            arc_Deg     = $sp.arc
            strikethrough_Base = ($sp.st -eq 1)
            offhand_Base = $sp.oh
            optimal_Reset_Step = $sp.optReset
        }
        if ($sp.ContainsKey("deadZone"))        { $entry["dead_Zone_Sec"] = $sp.deadZone }
        if ($sp.ContainsKey("reloadBase"))      { $entry["reload_Base_Sec"] = $sp.reloadBase }
        if ($sp.ContainsKey("rapidReload"))     { $entry["rapid_Reload_Bonus"] = $sp.rapidReload }
        if ($sp.ContainsKey("rapidShotReload")) { $entry["rapid_Shot_Reload"] = $sp.rapidShotReload }
        if ($sp.ContainsKey("burst"))           { $entry["burst_Shots"] = $sp.burst }
        $weaponProfilesOut[$kv.Key] = $entry
    }

    Write-Host "2. Extracting Base Weapon Profiles (Combat_WeaponType)..."
    $wepSampleList = @(
        @("Longsword",0x79005E7B,"1hand"), @("Rapier",0x790011DD,"1hand"), @("Scimitar",0x790011A9,"1hand"),
        @("Khopesh",0x790011ED,"1hand"), @("Bastard Sword",0x79005E74,"1hand"), @("Dwarven Waraxe",0x790011EA,"1hand"),
        @("Battleaxe",0x79003B1F,"1hand"), @("Warhammer",0x790011DE,"1hand"), @("Heavy Pick",0x79001199,"1hand"),
        @("Heavy Mace",0x79005EF9,"1hand"), @("Morningstar",0x79001194,"1hand"), @("Club",0x79006F39,"1hand"),
        @("Dagger",0x79005EF7,"twf"), @("Kukri",0x790011D9,"twf"), @("Shortsword",0x79005E81,"twf"),
        @("Handaxe",0x790041D6,"twf"), @("Light Pick",0x79003B06,"twf"), @("Light Hammer",0x790011E4,"twf"),
        @("Light Mace",0x790011D6,"twf"), @("Sickle",0x790011DC,"twf"), @("Kama",0x790011DB,"twf"),
        @("Falchion",0x790011CA,"thf_sword"), @("Greatsword",0x79005E78,"thf_sword"), @("Greataxe",0x79003B04,"thf_axe"),
        @("Maul",0x79000B31,"thf_axe"), @("Greatclub",0x7900119E,"thf_axe"), @("Quarterstaff",0x79006551,"staff"),
        @("Handwraps",0x7902505B,"handwraps"),
        @("Longbow",0x79005EF0,"bow"), @("Shortbow",0x79005EF1,"bow"),
        @("Great Crossbow",0x79001202,"xbow_heavy"), @("Heavy Crossbow",0x790011F9,"xbow_heavy"), @("Light Crossbow",0x790011FA,"xbow_heavy"),
        @("Repeating Heavy Crossbow",0x79001215,"xbow_repeating"), @("Repeating Light Crossbow",0x79001205,"xbow_repeating"),
        @("Shuriken",0x790072DB,"thrown"), @("Dart",0x790072D3,"thrown"), @("Throwing Hammer",0x790079C7,"thrown")
    )
    $weaponCatalog = @()
    foreach ($ws in $wepSampleList) {
        $b = $core.GameLogic.ReadDid($core.GlFs, [uint32]$ws[1])
        $bag = $core.Eng.DecodePropertyBag($b, 4, $core.LocFs)
        $m = @{}; foreach ($r in $bag) { $m[$r.Key] = $r.Value }
        $dv = if ($m["DamageValue"]) { $m["DamageValue"].Trim('"') } else { "1d6" }
        $cr = if ($m["Combat_CriticalHitRange"]) { [int]$m["Combat_CriticalHitRange"] } else { 1 }
        $cm = if ($m["Combat_CriticalHitMod"]) { [int]$m["Combat_CriticalHitMod"] } else { 2 }
        $df = $m["DamageFlags"]
        $dt = switch ($df) { "0x0000000000000001" { "Slashing" } "0x0000000000000002" { "Piercing" } "0x0000000000000004" { "Bludgeoning" } default { "Physical" } }
        $isLight = ($m["Combat_TwoWeaponOffHandBonus"] -eq "2")
        $weaponCatalog += [ordered]@{
            name = $ws[0]
            dice = $dv
            base_Avg = [Math]::Round((Parse-DiceAvg $dv), 2)
            crit_Min = (21 - $cr)
            crit_Mult = $cm
            dmg_Type = $dt
            light = $isLight
            style = $ws[2]
        }
    }

    Write-Host "3. Extracting Player Spellbook Spells & Core Active Martial/Ranged/Epic Abilities..."
    $classMap = @{
        "0x7000000B" = "Sor"; "0x7000000E" = "Wiz"; "0x7000006C" = "Brd"; "0x7000006D" = "Clr"
        "0x7000006F" = "Pal"; "0x70000070" = "Rgr"; "0x70000071" = "Rog"; "0x70006BF5" = "Mnk"
        "0x7000C5CE" = "FvS"; "0x7000C5DA" = "Wlk"; "0x700148CE" = "Art"; "0x70016ADB" = "Drd"
        "0x7001B1A3" = "Epic"; "0x70032AFE" = "Alc"; "0x7003C5FD" = "DrgD"; "0x7003DF36" = "ATrk"
    }

    $pidActName = [uint32]0x10001A56
    $pidSpSpd   = [uint32]0x100011E3
    $pidSpArr   = ($core.Eng.Schema.Values | Where-Object { $_.Name -eq "Spell_Array" }).Id

    $abilitiesById = [ordered]@{}

    # --- PASS A: Player Spells (GenericSpellAction with Spell_Speed + Spell_Array) ---
    $spellBestByName = @{}
    foreach ($kv in $core.GameLogic.ByDid.GetEnumerator()) {
        if (($kv.Key -shr 24) -ne 0x79) { continue }
        $b = $core.GameLogic.ReadDid($core.GlFs, $kv.Key)
        if ($b.Length -lt 450 -or $b.Length -gt 2400) { continue }
        if (-not [AbilityExtractPreScan]::HasPair($b, $pidSpSpd)) { continue }
        if (-not [AbilityExtractPreScan]::HasPair($b, $pidSpArr)) { continue }
        $p = 4; if (-not $core.Eng.SkipPropertyBagBody($b, [ref]$p, 0)) { continue }
        $bag = $core.Eng.DecodePropertyBag($b, 4, $core.LocFs)
        $m = @{}; foreach ($r in $bag) { $m[$r.Key] = $r.Value }

        $nm = if ($m["Action@Action.m_siName"]) { $m["Action@Action.m_siName"].Trim('"').Trim() } else { "" }
        if (-not $nm -or $nm.Length -lt 2) { continue }
        $cdTimer = "$($m['Action@Action.m_eCooldownTimer1'])"
        if ($cdTimer -match '(?i)_mn@|Monster|Beholder|Dragon|Trap|Boss|NPC|Epic_|PastLife') { continue }
        $rng = if ($m["Action@Action.m_fMaxRange"]) { [double]$m["Action@Action.m_fMaxRange"] } else { 30.0 }
        if ($rng -gt 95.0) { continue } # monster long-range clones
        $spCost = if ($m["Spell_SPCostOverride"]) { [int]$m["Spell_SPCostOverride"] } else { -1 }
        if ($spCost -eq 777 -or $spCost -eq 1500) { continue } # internal granted wrappers (handled via feat/SLA pass)

        # Resolve Spell_Array -> classes & min spell level
        $spArrRaw = "$($m['Spell_Array'])"
        $spDids = [regex]::Matches($spArrRaw, '0x70[0-9A-Fa-f]{6}') | ForEach-Object { $_.Value }
        $clsList = New-Object System.Collections.Generic.HashSet[string]
        $minLvl = 99
        foreach ($sd in $spDids) {
            $d79 = ([uint32](([Convert]::ToUInt32($sd, 16) -band 0x00FFFFFF) -bor 0x79000000))
            if (-not $core.GameLogic.ByDid.ContainsKey($d79)) { continue }
            $bs = $core.GameLogic.ReadDid($core.GlFs, $d79)
            $ps = 4; if (-not $core.Eng.SkipPropertyBagBody($bs, [ref]$ps, 0)) { continue }
            $sbag = $core.Eng.DecodePropertyBag($bs, 4, $core.LocFs)
            $sc = ($sbag | Where-Object { $_.Key -eq "Spell_Class" } | Select-Object -First 1).Value
            $sl = ($sbag | Where-Object { $_.Key -eq "Spell_Level" } | Select-Object -First 1).Value
            if ($sc -and $classMap.ContainsKey($sc)) {
                $null = $clsList.Add($classMap[$sc])
                if ($sl) { $sli = [int]$sl; if ($sli -ge 1 -and $sli -lt $minLvl) { $minLvl = $sli } }
            }
        }
        if ($clsList.Count -eq 0) { continue }
        if ($minLvl -eq 99) { $minLvl = 1 }
        if ($spCost -lt 0) { $spCost = [Math]::Max(2, $minLvl * 5) }

        $descRaw = Strip-DdoRichText "$($m['Action@Action.m_siDescription'])"
        $isHarmful = ($m["Action@Action.m_bIsHarmful"] -eq "true")
        $castType = "$($m['Spell_CastType'])"
        $isHealSpell = ($nm -match '(?i)^(Cure |Mass Cure|Heal$|Mass Heal|Reconstruct|Repair |Mass Repair|Harm$|Death Aura|Lesser Death Aura|Negative Energy Burst|Regenerate|Panacea)')
        $isInstakill = ($descRaw -match '(?i)attempts to slay|instant death|death effect|slay one|causes one nearby enemy to die|kill them outright|wail of the banshee|implosion|finger of death|circle of death|destruction|slay living|undeath to death|pk|phantasmal killer|power word: kill')
        $isCC = (-not $isHarmful -or $descRaw -match '(?i)paralyz|helpless|hold monster|hold person|irresistible dance|dancing sphere|entangle|web\b|color spray|fascinate|stunned for|blinded|dazed') -and ($nm -match '(?i)Hold|Dance|Web|Color Spray|Soundburst|Greater Command|Hypnotic|Glitterdust|Flesh to Stone|Symbol of Persuasion|Mass Frog|Burst of Glacial')

        if (-not $isHarmful -and -not $isHealSpell -and -not $isCC) { continue }

        # Inspect Effect_OnSpellEffects (following m_didAuxiliaryAction if present!)
        $effSource = $m
        $auxRaw = "$($m['Action@Action.m_didAuxiliaryAction'])"
        if ($auxRaw -match '^0x70([0-9A-Fa-f]{6})$') {
            $aux79 = [Convert]::ToUInt32("0x79" + $Matches[1], 16)
            if ($core.GameLogic.ByDid.ContainsKey($aux79)) {
                $ba = $core.GameLogic.ReadDid($core.GlFs, $aux79)
                $pa = 4; if ($core.Eng.SkipPropertyBagBody($ba, [ref]$pa, 0)) {
                    $abag = $core.Eng.DecodePropertyBag($ba, 4, $core.LocFs)
                    $am = @{}; foreach ($r in $abag) { $am[$r.Key] = $r.Value }
                    if ($am["Effect_OnSpellEffects"]) { $effSource = $am }
                }
            }
        }
        $effListRaw = "$($effSource['Effect_OnSpellEffects'])"
        $effDids = [regex]::Matches($effListRaw, '0x70[0-9A-Fa-f]{6}') | ForEach-Object { $_.Value }

        $bestBaseAvg = 0.0; $bestPerCL = 0.0; $bestInterval = 1; $bestDid = [uint32]0
        $saveType = "None"; $saveRes = "None"; $tickSec = 0.0; $isPersist = $false
        $effDmgFlags = "$($effSource['DamageFlags'])"
        if (-not $effDmgFlags) { $effDmgFlags = "$($m['DamageFlags'])" }

        foreach ($ed in $effDids) {
            $e79 = ([uint32](([Convert]::ToUInt32($ed, 16) -band 0x00FFFFFF) -bor 0x79000000))
            if (-not $core.GameLogic.ByDid.ContainsKey($e79)) { continue }
            $be = $core.GameLogic.ReadDid($core.GlFs, $e79)
            $pe = 4; if (-not $core.Eng.SkipPropertyBagBody($be, [ref]$pe, 0)) { continue }
            $ebag = $core.Eng.DecodePropertyBag($be, 4, $core.LocFs)
            $em = @{}; foreach ($r in $ebag) { $em[$r.Key] = $r.Value }
            $enm = "$($em['Effect_Name'])"
            if ($enm -match '(?i)Water Subtype|Plants|Undead Only|Immunity') { continue }
            if ($em["Effect_Interval"] -and [double]$em["Effect_Interval"] -gt 0) {
                $tickSec = [double]$em["Effect_Interval"]
                $isPersist = $true
            }
            if ($em["Spell_SaveType"] -and $em["Spell_SaveType"] -notmatch 'Undef|Invalid') {
                if ($em["Spell_SaveType"] -match 'Reflex') { $saveType = "Ref" }
                elseif ($em["Spell_SaveType"] -match 'Fortitude') { $saveType = "Fort" }
                elseif ($em["Spell_SaveType"] -match 'Will') { $saveType = "Will" }
            }
            if ($em["Spell_SaveResult"]) {
                if ($em["Spell_SaveResult"] -match 'Half') { $saveRes = "Half" }
                elseif ($em["Spell_SaveResult"] -match 'Negate') { $saveRes = "Negates" }
            }
            $deq = "$($em['DamageEquation'])"
            if ($deq -and $e79 -ge $bestDid) {
                $bVal = 0.0; $lVal = 0.0; $lInt = 1
                if ($deq -match 'Equation_BaseValue="([^"]+)"') { $bVal += Parse-DiceAvg $Matches[1] }
                if ($deq -match 'Equation_BaseBonus=(-?\d+(\.\d+)?)') { $bVal += [double]$Matches[1] }
                if ($deq -match 'Equation_LevelValue="([^"]+)"') { $lVal += Parse-DiceAvg $Matches[1] }
                if ($deq -match 'Equation_LevelBonus=(-?\d+(\.\d+)?)') { $lVal += [double]$Matches[1] }
                if ($deq -match 'Equation_LevelInterval=(\d+)') { $lInt = [Math]::Max(1, [int]$Matches[1]) }
                if ($bVal -gt 0 -or $lVal -gt 0) {
                    $bestDid = $e79
                    $bestBaseAvg = $bVal
                    $bestPerCL = $lVal / $lInt
                    $bestInterval = $lInt
                    if ($em["DamageFlags"]) { $effDmgFlags = "$($em['DamageFlags'])" }
                }
            }
        }

        # Cross-check live modern damage text ("X to Y <elem> damage per [N] caster level" or "1d6+N ... per caster level")
        # Only override when the spell actually has a damage/heal effect equation (prevents debuffs like Bestow Curse from matching stray text)
        if ($bestBaseAvg -gt 0 -or $bestPerCL -gt 0 -or $isHealSpell) {
            if ($descRaw -match '(\d+)\s+to\s+(\d+)\s+(?:points\s+of\s+)?(?:[a-z]+\s+){0,3}damage\s+(?:per|for\s+every)\s+(?:(\d+)\s+)?caster\s+level') {
                $lo = [double]$Matches[1]; $hi = [double]$Matches[2]
                $div = if ($Matches[3]) { [double]$Matches[3] } else { 1.0 }
                $txtPerCL = (($lo + $hi) / 2.0) / $div
                if ($txtPerCL -gt 0 -and $txtPerCL -le 35.0) { $bestPerCL = $txtPerCL; $bestBaseAvg = 0.0 }
            } elseif ($descRaw -match '(\d+d\d+(?:\+\d+)?)\s+(?:[a-z]+\s+){0,2}damage\s+per\s+(?:(\d+)\s+)?caster\s+level') {
                $div = if ($Matches[2]) { [double]$Matches[2] } else { 1.0 }
                $txtPerCL = (Parse-DiceAvg $Matches[1]) / $div
                if ($txtPerCL -gt 0 -and $txtPerCL -le 35.0) { $bestPerCL = $txtPerCL; $bestBaseAvg = 0.0 }
            }
        }

        if ($bestBaseAvg -le 0 -and $bestPerCL -le 0 -and -not $isInstakill -and -not $isCC) { continue }
        if ($bestPerCL -gt 35.0) { continue } # filter non-standard trap/monster scaling artifacts
        if ($descRaw -match '(?i)\bDNT\b') { continue }
        if ($nm -match '(?i)^(Bestow Curse|Time Bomb|Myconid Cloud|Curse|Doom|Crushing Despair|Feeblemind|Symbol of Fear|Bane|Bless|Blood Sacrifice|Blood Feast|Air Elemental Knockdown|Aura of Flame|Boulder Toss|Alarphon''s Staff:)') { continue }

        $mcl = if ($m["Spell_MaxCasterLevel"] -and [int]$m["Spell_MaxCasterLevel"] -gt 0) { [int]$m["Spell_MaxCasterLevel"] } else { 20 }
        $cdSec = if ($m["Action@Action.m_fCooldownDuration1"] -and [double]$m["Action@Action.m_fCooldownDuration1"] -gt 0) { [double]$m["Action@Action.m_fCooldownDuration1"] } else { [Math]::Max(2.0, $minLvl * 0.75) }
        $castSpd = if ($m["Spell_Speed"] -and [double]$m["Spell_Speed"] -gt 0) { [double]$m["Spell_Speed"] } else { 1.1 }
        $spMult = if ($m["Spell_DamageMod_PowerMultiplier"] -and [double]$m["Spell_DamageMod_PowerMultiplier"] -gt 0) { [double]$m["Spell_DamageMod_PowerMultiplier"] } else { 1.0 }
        $elem = Map-DamageFlagsToElem $effDmgFlags $descRaw
        $hasMaxTargetsEq = ($null -ne $m["Spell_MaxTargets_Equation"] -and "$($m['Spell_MaxTargets_Equation'])" -ne "")
        $isAoE = ($castType -match 'AOE') -or ($auxRaw -match '^0x70') -or $hasMaxTargetsEq -or ($descRaw -match '(?i)area|cone|radius|explod|all enemies|nearby enemies|multiple targets|ball of|wall of|ring of|chain|burst|spray|wave|storm|cloud|meteor|geyser|column|emanates|line of')
        if ($nm -match '(?i)^(Iceberg|Thunderstroke|Deific Vengeance|Necrotic Ray|Polar Ray|Scorching Ray|Magic Missile|Sonic Blast|Searing Light|Niac''s Cold Ray|Shocking Grasp|Chill Touch|Produce Flame|Nimbus of Light|Disrupt Undead|Moon''s Shadow|Zero Degree Comet|Ruin|Greater Ruin|Improved Harm|Harm|Heal|Cure |Repair |Reconstruct|Disintegrate|Finger of Death|Destruction|Slay Living|Divine Punishment|Niac''s Biting Cold|Eladar''s Electric Surge|Burning Blood|Melf''s Acid Arrow|Force Missiles)$') {
            $isAoE = $false
        }
        $isChordKite = ($nm -match '(?i)^Blade Barrier$')
        if ($isChordKite) { $elem = "force"; $isAoE = $true }
        if ($isChordKite -or $nm -match '(?i)Wall of Fire|Ice Storm|Acid Rain|Incendiary Cloud|Cloudkill|Storm of Vengeance|Death Aura|Implosion|Wail of the Banshee|Divine Punishment|Niac''s Biting Cold|Eladar''s Electric Surge') {
            $isPersist = $true
            if ($tickSec -le 0) { $tickSec = 2.0 }
        }
        $hits = 1
        if ($nm -match '(?i)^Meteor Swarm$') { $hits = 4; $bestPerCL = 4.5; $elem = "fire"; $isAoE = $true }
        elseif ($nm -match '(?i)^Delayed Blast Fireball$') { $isAoE = $true; $elem = "fire"; if ($spCost -eq 0) { $spCost = 35 }; if ($cdSec -lt 3) { $cdSec = 6.0 } }
        elseif ($nm -match '(?i)^Fireball$|^Ball Lightning$|^Chain Lightning$|^Acid Blast$|^Acid Well$|^Flame Strike$|^Cometfall$|^Sunburst$|^Horrid Wilting$|^Wail of the Banshee$|^Circle of Death$|^Cone of Cold$|^Otiluke''s Freezing Sphere$|^Acid Fog$|^Incendiary Cloud$|^Ice Storm$|^Wall of Fire$|^Energy Burst$|^Dragon Breath$|^Fire Storm$|^Sunbeam$|^Lightning Bolt$|^Burning Hands$|^Prismatic Spray$|^Greater Shout$|^Shout$|^Soundburst$|^Holy Smite$|^Chaos Hammer$|^Order''s Wrath$|^Unholy Blight$') { $isAoE = $true }
        elseif ($nm -match '(?i)^Magic Missile$') { $hits = 5 }
        elseif ($nm -match '(?i)^Force Missiles$') { $hits = 4 }
        elseif ($nm -match '(?i)^Chain Missiles$') { $hits = 10; $isAoE = $true }
        elseif ($nm -match '(?i)^Scorching Ray$') { $hits = 3 }

        # Metamagic flags
        $mmRaw = "$($m['Spell_MetamagicFlags'])"
        $metas = @()
        if ($mmRaw -match 'Empower' -or $bestPerCL -gt 0) { $metas += "E"; $metas += "M"; $metas += "I" }
        if ($mmRaw -match 'Maximize' -and $isHealSpell) { $metas += "H" }
        if ($mmRaw -match 'Embolden') { $metas += "B" }
        if ($mmRaw -match 'Enlarge') { $metas += "L" }
        $metas += "Q"
        $metas = @($metas | Select-Object -Unique)

        $cat = if ($isHealSpell) { "spell_heal" } elseif ($isInstakill) { "spell_ik" } elseif ($isCC -and $bestPerCL -le 2.0) { "spell_cc" } else { "spell_nuke" }
        $school = "$($m['Spell_School'])" -replace '\s*\|.*$',''
        if (-not $school -or $school -match '^0x' -or $school -eq 'InnateAttack') { $school = "Special" }

        # Score candidate to deduplicate multiple versions of the same spell (prefer richer class list + non-zero cd + valid damage)
        $score = $clsList.Count * 10 + $(if ($cdSec -gt 0) { 20 } else { 0 }) + $(if ($bestPerCL -gt 0 -or $bestBaseAvg -gt 0) { 15 } else { 0 }) - $(if ($spCost -eq 0) { 5 } else { 0 })
        if (-not $spellBestByName.ContainsKey($nm) -or $score -gt $spellBestByName[$nm].Score) {
            $spObj = [ordered]@{
                id = ("sp_" + ($nm.ToLower() -replace '[^a-z0-9]+','_').Trim('_'))
                name = $nm
                cat = $cat
                school = $school
                classes = @($clsList | Sort-Object)
                lvl = $minLvl
                sp = $spCost
                cd = [Math]::Round($cdSec, 2)
                cast_Spd = [Math]::Round($castSpd, 2)
                mcl = $mcl
                elem = $elem
                save = $saveType
                save_Res = $saveRes
                aoe = $isAoE
                persist = $isPersist
                chord_Kite = $isChordKite
                tick_Sec = $tickSec
                hits = $hits
                base_Avg = [Math]::Round($bestBaseAvg, 2)
                per_CL = [Math]::Round($bestPerCL, 2)
                sp_Mult = $spMult
                metas = ($metas -join "")
                rng_M = [Math]::Round($rng, 1)
                desc = $(if ($descRaw.Length -gt 140) { $descRaw.Substring(0, 140) + "..." } else { $descRaw })
            }
            # Stamp verified stacking DoT & CC/Debuff channel metadata
            if ($nm -match '(?i)^Niac''s Biting Cold$') {
                $spObj["persist"] = $true; $spObj["tick_Sec"] = 2.0; $spObj["dot_Max_Stacks"] = 5; $spObj["dot_Dur_Sec"] = 16; $spObj["shared_Channel"] = $false
            } elseif ($nm -match '(?i)^Eladar''s Electric Surge$') {
                $spObj["persist"] = $true; $spObj["tick_Sec"] = 2.0; $spObj["dot_Max_Stacks"] = 5; $spObj["dot_Dur_Sec"] = 16; $spObj["shared_Channel"] = $false
            } elseif ($nm -match '(?i)^Divine Punishment$') {
                $spObj["persist"] = $true; $spObj["tick_Sec"] = 2.0; $spObj["dot_Max_Stacks"] = 3; $spObj["dot_Dur_Sec"] = 16; $spObj["shared_Channel"] = $true
            } elseif ($nm -match '(?i)^Arcane Pulse$') {
                $spObj["persist"] = $true; $spObj["tick_Sec"] = 2.0; $spObj["dot_Max_Stacks"] = 5; $spObj["dot_Dur_Sec"] = 16; $spObj["shared_Channel"] = $true
            } elseif ($nm -match '(?i)^Burning Blood$') {
                $spObj["persist"] = $true; $spObj["tick_Sec"] = 2.0; $spObj["dot_Max_Stacks"] = 5; $spObj["dot_Dur_Sec"] = 10; $spObj["shared_Channel"] = $false
            } elseif ($nm -match '(?i)^Enveloping Swarm$') {
                $spObj["persist"] = $true; $spObj["tick_Sec"] = 2.0; $spObj["dot_Max_Stacks"] = 5; $spObj["dot_Dur_Sec"] = 16; $spObj["shared_Channel"] = $false
            }
            if ($nm -match '(?i)^(Hold Monster|Mass Hold Monster|Hold Person|Mass Hold Person|Soundburst|Burst of Glacial Wrath|Greater Color Spray|Color Spray)$') {
                $spObj["debuff_Applies"] = @("helpless")
            }
            $spellBestByName[$nm] = @{ Score = $score; Obj = $spObj }
        }
    }

    foreach ($kv in ($spellBestByName.GetEnumerator() | Sort-Object Key)) {
        $abilitiesById[$kv.Value.Obj.id] = $kv.Value.Obj
    }
    Write-Host ("  Extracted {0} deduplicated player spells!" -f $spellBestByName.Count)

    # --- PASS B: Core Martial, Ranged, SLA, Epic Strike & Boost Abilities (Live-Verified Engine Timing & Flags!) ---
    $curatedSpecs = @(
        # Weapon Melee Strikes & Cleaves (live speed_Prop, action_Lock_Sec, allows_ST, resets_Chain read directly from DID)
        @{ id="atk_cleave";              did=0x79009FA2; name="Cleave";                           cat="melee_strike"; mode="melee"; aoe=$true;  maxT=25; hits=1; st=$false; plusW=0;   dmgPct=0.20; critT=0;  critM=0; cd=5;  cdGrp="cleave";      sp=0; animDef=0.68; desc="Weapon Melee Cleave (+20% damage, wide arc, scales with attack speed, 5s CD)." },
        @{ id="atk_great_cleave";        did=0x79009FA4; name="Great Cleave";                     cat="melee_strike"; mode="melee"; aoe=$true;  maxT=25; hits=1; st=$false; plusW=0;   dmgPct=0.40; critT=0;  critM=2; cd=5;  cdGrp="gcleave";     sp=0; animDef=0.68; desc="Weapon Melee Cleave (+40% damage, +2 crit mult, scales with attack speed, 5s CD)." },
        @{ id="atk_whirlwind";           did=0x79009FA6; name="Whirlwind Attack";                 cat="melee_strike"; mode="melee"; aoe=$true;  maxT=25; hits=2; st=$false; plusW=0;   dmgPct=0.20; critT=0;  critM=0; cd=5;  cdGrp="wwa";         sp=0; animDef=0.82; desc="360-degree weapon double cleave (+20% damage, 2 hits, scales with attack speed, 5s CD)." },
        @{ id="atk_supreme_cleave";      did=0x790197AD; name="Supreme Cleave";                   cat="melee_strike"; mode="melee"; aoe=$true;  maxT=25; hits=1; st=$false; plusW=1;   dmgPct=0.20; critT=0;  critM=0; cd=3;  cdGrp="scleave";     sp=0; animDef=0.68; desc="Barbarian 360-degree cleave (+1[W], +20% damage, scales with style speed, 3s CD)." },
        @{ id="atk_avenging_cleave";     did=0x79026976; name="Avenging / Exalted Cleave";        cat="melee_strike"; mode="melee"; aoe=$true;  maxT=25; hits=1; st=$false; plusW=2;   dmgPct=0.20; critT=1;  critM=0; cd=5;  cdGrp="pal_cleave";  sp=0; animDef=0.68; desc="Paladin enhancement cleave (+2[W], scales with style speed, 5s CD)." },
        @{ id="atk_smite_evil";          did=0x7900F0B9; name="Smite Evil";                       cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$true;  plusW=0;   dmgPct=0.25; critT=1;  critM=1; cd=6;  cdGrp="smite";       sp=0; animDef=0.68; desc="Paladin Weapon Smite (+CHA bonus damage/hit, Strikethrough enabled, scales with style speed, 6s CD)." },
        @{ id="atk_cleave_unarmed";      did=0x79009FA3; name="Cleave (Unarmed / Monk)";          cat="melee_strike"; mode="melee"; aoe=$true;  maxT=25; hits=1; st=$false; plusW=0;   dmgPct=0.20; critT=0;  critM=0; cd=5;  cdGrp="cleave";      sp=0; animDef=0.72; desc="Unarmed Cleave (+20% damage, fixed animation speed — does not scale with Haste Boost, 5s CD)." },
        @{ id="atk_great_cleave_unarmed";did=0x79009FA5; name="Great Cleave (Unarmed / Monk)";    cat="melee_strike"; mode="melee"; aoe=$true;  maxT=25; hits=1; st=$false; plusW=0;   dmgPct=0.40; critT=0;  critM=2; cd=5;  cdGrp="gcleave";     sp=0; animDef=0.72; desc="Unarmed Great Cleave (+40% damage, +2 crit mult, fixed animation speed, 5s CD)." },
        @{ id="atk_whirlwind_unarmed";   did=0x79009FA7; name="Whirlwind Attack (Unarmed / Monk)";cat="melee_strike"; mode="melee"; aoe=$true;  maxT=25; hits=2; st=$false; plusW=0;   dmgPct=0.20; critT=0;  critM=0; cd=5;  cdGrp="wwa";         sp=0; animDef=0.84; desc="Unarmed 360-degree double cleave (+20% damage, 2 hits, fixed animation speed, 5s CD)." },
        @{ id="atk_smite_evil_unarmed";  did=0x79011C1D; name="Smite Evil (Unarmed)";             cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$true;  plusW=0;   dmgPct=0.25; critT=1;  critM=1; cd=6;  cdGrp="smite";       sp=0; animDef=0.72; desc="Unarmed Smite Evil (Strikethrough enabled, fixed animation speed, 6s CD)." },
        @{ id="atk_trip";                did=0x7900F0B5; name="Improved Trip";                    cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$true;  plusW=0;   dmgPct=0.0;  critT=0;  critM=0; cd=10; cdGrp="trip";        sp=0; animDef=0.72; cc=1; desc="Melee knockdown (Strikethrough enabled, fixed animation speed, 10s CD)." },
        @{ id="atk_stunning_blow";       did=0x7900F0B3; name="Stunning Blow";                    cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$true;  plusW=0;   dmgPct=0.0;  critT=0;  critM=0; cd=10; cdGrp="stun";        sp=0; animDef=0.72; cc=1; debuffs=@("helpless"); desc="Melee Helpless stun (Strikethrough enabled, fixed speed, +50%/+25% helpless burst, 10s CD)." },
        @{ id="atk_sunder";              did=0x7900F0B0; name="Sunder";                           cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$true;  plusW=0;   dmgPct=0.0;  critT=0;  critM=0; cd=10; cdGrp="sunder";      sp=0; animDef=0.72; desc="Tactical armor sunder (-10% AC, Strikethrough enabled, fixed animation speed, 10s CD)." },
        @{ id="atk_improved_sunder";     did=0x7900F0B2; name="Improved Sunder";                  cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$true;  plusW=0;   dmgPct=0.0;  critT=0;  critM=0; cd=10; cdGrp="sunder";      sp=0; animDef=0.72; debuffs=@("improved_sunder"); desc="Tactical debuff (-25% Fortification & -10% AC for 12s, Strikethrough enabled, fixed speed, 10s CD)." },
        @{ id="atk_jade_strike";         did=0x7901E100; name="Jade Strike";                      cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$false; plusW=1;   dmgPct=0.10; critT=0;  critM=0; cd=15; cdGrp="jade";        sp=0; animDef=0.72; debuffs=@("jade_strike"); desc="Shintao Monk strike (+10% physical damage taken & -25% Fortification for 30s, stacks with Vulnerable, 15s CD)." },
        @{ id="atk_stunning_fist";       did=0x790095B9; name="Stunning Fist";                    cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$false; plusW=0;   dmgPct=0.0;  critT=0;  critM=0; cd=6;  cdGrp="stun_fist";   sp=0; animDef=0.72; cc=1; debuffs=@("helpless"); desc="Monk Helpless stun (fixed animation speed, 6s CD)." },
        @{ id="atk_shield_bash";         did=0x790056C2; name="Shield Bash";                      cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$false; plusW=0;   dmgPct=0.0;  critT=0;  critM=0; cd=1;  cdGrp="shield_bash"; sp=0; animDef=0.83; desc="Active Shield Bash (0.83s fixed animation speed, does not scale with attack speed)." },
        @{ id="atk_improved_feint";      did=0x79000C4B; name="Improved Feint";                   cat="melee_strike"; mode="melee"; aoe=$true;  maxT=8;  hits=1; st=$false; plusW=0;   dmgPct=0.0;  critT=0;  critM=0; cd=6;  cdGrp="feint";       sp=0; animDef=0.85; debuffs=@("sneak_enable"); desc="AoE melee Bluff enabling Sneak Attack (fixed animation speed, 1.0s action lock, 6s CD)." },
        @{ id="atk_shiv";                did=0x7901807F; name="Shiv (Assassin)";                  cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$false; plusW=3;   dmgPct=0.0;  critT=0;  critM=0; cd=12; cdGrp="shiv";        sp=0; animDef=0.68; debuffs=@("sneak_enable"); desc="Rogue melee strike (+3[W], Bluffs target to enable Sneak Attack for 4s, 12s CD)." },
        @{ id="atk_spring_attack";       did=0x7900034E; name="Spring Attack";                    cat="melee_strike"; mode="melee"; aoe=$true;  maxT=12; hits=1; st=$false; plusW=2;   dmgPct=0.0;  critT=0;  critM=0; cd=12; cdGrp="spring_atk";  sp=0; animDef=0.85; desc="Leap-cleave gap closer (fixed animation speed, 1.0s action lock, 12s CD)." },
        @{ id="atk_quick_cutter";        did=0x79035FE9; name="Quick Cutter (Epic Strike)";       cat="melee_strike"; mode="melee"; aoe=$true;  maxT=10; hits=2; st=$false; plusW=0;   dmgPct=0.30; critT=3;  critM=0; cd=8;  cdGrp="epic_strike"; sp=0; animDef=0.78; desc="Epic Strike: 360-degree double cleave (+30% damage, +3 crit threat, scales with melee speed, 8s CD)." },
        @{ id="atk_adrenaline";          did=0x7903499E; name="Adrenaline (Epic Strike)";         cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$true;  plusW=0;   dmgPct=0.75; critT=16; critM=0; cd=9;  cdGrp="epic_strike"; sp=0; animDef=0.30; desc="Epic Strike: Next melee attack deals +75% damage and +16 crit threat (0.2s action lock, 9s CD)." },
        @{ id="atk_boulders_might";      did=0x79032894; name="Boulder's Might (Epic Strike)";    cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$true;  plusW=5;   dmgPct=0.25; critT=2;  critM=2; cd=12; cdGrp="epic_strike"; sp=0; animDef=0.72; desc="Fury Epic Strike: High-multiplier single/Strikethrough smash (+5[W], +2 crit threat & mult, 12s CD)." },
        @{ id="atk_great_leveler";       did=0x79034AAE; name="The Great Leveler (Epic Strike)";  cat="melee_strike"; mode="melee"; aoe=$true;  maxT=20; hits=1; st=$false; plusW=5;   dmgPct=0.50; critT=2;  critM=1; cd=15; cdGrp="epic_strike"; sp=0; animDef=1.30; desc="Heavy AoE knockdown cleave (1.30s fixed animation speed — avoid firing during Haste Boost, 15s CD)." },
        @{ id="atk_alpha_strike";        did=0x79030478; name="Alpha Strike (Animal Form)";       cat="melee_strike"; mode="melee"; aoe=$true;  maxT=25; hits=2; st=$false; plusW=2;   dmgPct=0.25; critT=1;  critM=1; cd=12; cdGrp="alpha";       sp=0; animDef=0.82; desc="Animal Form AoE double strike (fixed animation speed, roots during swing, 12s CD)." },
        @{ id="atk_shred";               did=0x790183CC; name="Shred (Animal Form)";              cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$true;  plusW=3;   dmgPct=0.0;  critT=0;  critM=0; cd=6;  cdGrp="shred";       sp=0; animDef=0.72; desc="Bear/Wolf strike (+3[W], Strikethrough enabled, fixed animation speed, 6s CD)." },
        @{ id="atk_maul";                did=0x790183CE; name="Maul (Bear Form)";                 cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$true;  plusW=4;   dmgPct=0.15; critT=1;  critM=1; cd=12; cdGrp="maul";        sp=0; animDef=0.75; desc="Bear Form heavy strike (+4[W], Strikethrough enabled, fixed animation speed, 12s CD)." },
        @{ id="atk_impale";              did=0x79019567; name="Impale (Animal Form)";             cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=1; st=$true;  plusW=5;   dmgPct=0.10; critT=0;  critM=0; cd=12; cdGrp="impale";      sp=0; animDef=0.75; desc="Animal Form bleed strike (+5[W], Strikethrough enabled, fixed animation speed, 12s CD)." },
        @{ id="atk_relentless_onslaught";did=0x7901A3E6; name="Relentless Onslaught (Animal)";    cat="melee_strike"; mode="melee"; aoe=$false; maxT=1;  hits=3; st=$true;  plusW=3;   dmgPct=0.15; critT=0;  critM=0; cd=60; cdGrp="onslaught";   sp=0; animDef=0.95; desc="Animal Form multi-strike flurry (Strikethrough enabled, fixed animation speed, 60s CD)." },
        @{ id="atk_dance_of_death";      did=0x79021216; name="Dance of Death (TWF AoE)";         cat="boost_buff";   mode="melee"; aoe=$true;  maxT=4;  hits=1; st=$true;  plusW=0;   dmgPct=0.0;  critT=0;  critM=0; cd=30; cdGrp="dod"; dur=10; stBonus=2.0; sp=0; animDef=0.35; desc="10s buff: Dual-wielding basic attacks gain 200% Strikethrough (30s CD)." },

        # Ranged Strikes
        @{ id="rng_manyshot";       did=0x7900034F; name="Manyshot";                   cat="ranged_strike"; mode="ranged"; aoe=$false; maxT=1;  hits=3; st=$false; plusW=0; dmgPct=0.0;  critT=2;  critM=2; cd=8;  cdGrp="manyshot";    sp=0; animDef=0.95; desc="Bow Attack: Fire 3 arrows in quick succession (+2 crit threat, +2 crit mult, scales with bow speed, 8s CD)." },
        @{ id="rng_sniper_shot";    did=0x7901F6B1; name="Sniper Shot";                cat="ranged_strike"; mode="ranged"; aoe=$false; maxT=1;  hits=1; st=$false; plusW=0; dmgPct=0.20; critT=2;  critM=2; cd=6;  cdGrp="sniper";      sp=0; animDef=0.72; debuffs=@("sneak_enable"); desc="Ranged Attack: +4 to-hit, +20% damage, +2 crit threat & mult, applies Bluff/Sneak (6s CD)." },
        @{ id="rng_hunts_end";      did=0x79035ED9; name="Hunt's End (Epic Strike)";   cat="ranged_strike"; mode="ranged"; aoe=$false; maxT=1;  hits=1; st=$false; plusW=0; dmgPct=2.50; critT=20; critM=0; cd=9;  cdGrp="epic_strike"; sp=0; animDef=0.72; desc="Epic Strike: Single decisive shot (+250% damage, auto-crit threat, scales with ranged speed, 9s CD)." },
        @{ id="rng_shoot_later";    did=0x79031C6D; name="Shoot Later (Inquisitive)";  cat="ranged_strike"; mode="ranged"; aoe=$true;  maxT=12; hits=1; st=$false; plusW=0; dmgPct=0.20; critT=1;  critM=1; cd=15; cdGrp="shoot_later"; sp=0; animDef=0.72; desc="Inquisitive AoE Crossbow blast around target (15s CD)." },
        @{ id="rng_diving_shot";    did=0x79030C44; name="Diving Attack Shot";         cat="ranged_strike"; mode="ranged"; aoe=$false; maxT=1;  hits=1; st=$false; plusW=0; dmgPct=0.20; critT=0;  critM=0; cd=12; cdGrp="falcon_bird"; sp=0; animDef=0.72; desc="Falconry ranged attack with Blind/Expose Weakness (12s CD)." },
        @{ id="rng_coord_shot";     did=0x79030C56; name="Coordinated Shot";           cat="ranged_strike"; mode="ranged"; aoe=$true;  maxT=12; hits=1; st=$false; plusW=0; dmgPct=0.25; critT=0;  critM=0; cd=25; cdGrp="falcon_aoe";  sp=0; animDef=0.72; desc="Falconry AoE ranged strike (25s CD)." },

        # Iconic SLAs, Debuff SLAs, Persistent Rings & Epic Spells
        @{ id="sla_ring_shadowblades"; did=0x79034853; name="Ring of Shadowblades";    cat="sla_nuke"; elem="force"; school="Illusion"; lvl=12; sp=25; cd=25; castSpd=1.2; mcl=20; save="Will"; saveRes="Half"; aoe=$true; persist=$true; chordKite=$true; tickSec=1.0; hits=1; baseAvg=0; perCL=5.5; spMult=1.0; metas="EMIQB"; rngM=30; freeMeta=$true; dur=15; desc="Feydark SLA: Persistent 1d6+2/CL Force blade ring (continuous exit-removable ward, free metamagics, 25s CD)." },
        @{ id="sla_improved_scorch";   did=0x79031CC8; name="Improved Scorch (Tiefling)"; cat="sla_nuke"; elem="fire"; school="Evocation"; lvl=2; sp=10; cd=12; castSpd=1.5; mcl=20; save="None"; saveRes="None"; aoe=$false; persist=$false; chordKite=$false; tickSec=0; hits=1; baseAvg=0; perCL=3.5; spMult=1.0; metas="EMIQ"; rngM=30; freeMeta=$true; dur=20; debuffs=@("elem_strip"); desc="Tiefling SLA: Strips Fire immunity and applies +5% Fire vulnerability for 20s (12s CD)." },
        @{ id="sla_taint_the_aura";    did=0x7902847D; name="Taint the Aura (Soul Eater)"; cat="sla_nuke"; elem="force"; school="Necromancy"; lvl=6; sp=0; cd=8; castSpd=1.4; mcl=20; save="None"; saveRes="None"; aoe=$false; persist=$true; chordKite=$false; tickSec=2.0; hits=1; baseAvg=12; perCL=1.5; spMult=1.0; metas=""; rngM=30; freeMeta=$true; dur=10; debuffs=@("taint_aura"); desc="Warlock Soul Eater debuff: Applies stacking -2 PRR & -2 MRR up to 5 stacks (-10 PRR/MRR, stacks with Dust/Ash/Ooze)." },
        @{ id="sla_arcane_bolt";       did=0x79010E51; name="Arcane Bolt (SLA)";       cat="sla_nuke"; elem="force"; school="Evocation"; lvl=1; sp=2;  cd=2;  castSpd=1.3; mcl=25; save="Ref";  saveRes="Half"; aoe=$false; persist=$false; chordKite=$false; tickSec=0; hits=1; baseAvg=0; perCL=5.5; spMult=1.0; metas="EMIQB"; rngM=60; freeMeta=$true; desc="Archmage SLA: 3-8 (1d6+2)/CL Force bolt, 2s CD, free metamagics." },
        @{ id="sla_arcane_blast";      did=0x79010E52; name="Arcane Blast (SLA)";      cat="sla_nuke"; elem="force"; school="Evocation"; lvl=3; sp=6;  cd=2;  castSpd=1.3; mcl=20; save="Ref";  saveRes="Half"; aoe=$true;  persist=$false; chordKite=$false; tickSec=0; hits=1; baseAvg=0; perCL=7.5; spMult=1.0; metas="EMIQB"; rngM=30; freeMeta=$true; desc="Archmage SLA: 5-10/CL Force AoE blast, 2s CD, free metamagics." },
        @{ id="sla_sonic_blast";       did=0x7902666E; name="Sonic Blast (SLA)";       cat="sla_nuke"; elem="sonic"; school="Evocation"; lvl=1; sp=4;  cd=4;  castSpd=1.3; mcl=20; save="Will"; saveRes="Half"; aoe=$false; persist=$false; chordKite=$false; tickSec=0; hits=1; baseAvg=0; perCL=4.5; spMult=1.0; metas="EMIQB"; rngM=60; freeMeta=$true; desc="Spellsinger SLA: 2-7/CL Sonic + stun, 4s CD, free metamagics." },
        @{ id="sla_eldritch_blast";    did=0x79028045; name="Eldritch Blast (Auto)";   cat="sla_nuke"; elem="force"; school="Evocation"; lvl=1; sp=0;  cd=0.9;castSpd=1.4; mcl=30; save="None"; saveRes="None"; aoe=$true;  persist=$false; chordKite=$false; tickSec=0; hits=1; baseAvg=0; perCL=4.8; spMult=1.7; metas="Q";     rngM=36; freeMeta=$true; desc="Warlock 0-SP continuous blast (1.7x Spell Power multiplier, Cone/Chain AoE capable)." },
        @{ id="epic_ruin";             did=0x790210BE; name="Ruin (Epic Feat)";        cat="sla_nuke"; elem="force"; school="Evocation"; lvl=27;sp=75; cd=15; castSpd=0.9; mcl=35; save="None"; saveRes="None"; aoe=$false; persist=$false; chordKite=$false; tickSec=0; hits=1; baseAvg=500; perCL=0; spMult=1.0; metas="EMIQ";  rngM=30; freeMeta=$false; desc="500 base untyped single-target nuke, no save (75 SP, 15s CD)." },
        @{ id="epic_greater_ruin";     did=0x790295C6; name="Greater Ruin (Epic Feat)";cat="sla_nuke"; elem="force"; school="Evocation"; lvl=30;sp=150;cd=15; castSpd=0.9; mcl=35; save="None"; saveRes="None"; aoe=$false; persist=$false; chordKite=$false; tickSec=0; hits=1; baseAvg=1000;perCL=0; spMult=1.0; metas="EMIQ";  rngM=30; freeMeta=$false; desc="1000 base untyped single-target nuke, no save (150 SP, 15s CD)." },
        @{ id="epic_dragon_breath";    did=0x79035F74; name="Dragon Breath (Epic Strike)"; cat="sla_nuke"; elem="fire"; school="Evocation"; lvl=20; sp=25; cd=12; castSpd=1.2; mcl=30; save="Ref"; saveRes="Half"; aoe=$true; persist=$false; chordKite=$false; tickSec=0; hits=1; baseAvg=0; perCL=26.5; spMult=1.0; metas="EMIQB"; rngM=15; freeMeta=$false; cdGrp="epic_strike"; desc="Draconic Epic Strike: Massive elemental cone nuke (12s CD)." },
        @{ id="sla_cantrip_bolt";      did=0x79000674; name="Cantrip Bolt (0 SP)";     cat="sla_nuke"; elem="fire";  school="Evocation"; lvl=1; sp=0;  cd=1.2;castSpd=1.5; mcl=34; save="None"; saveRes="None"; aoe=$false; persist=$false; chordKite=$false; tickSec=0; hits=1; baseAvg=0; perCL=4.5; spMult=0.75; metas="Q";    rngM=30; freeMeta=$true; desc="0-SP Cantrip filler scaled by character level at 75% Spell Power." },

        # Action Boosts
        @{ id="boost_haste";           did=0x79003D28; name="Action Boost: Haste (+30%)"; cat="boost_buff"; mode="all"; cd=30; dur=20; atkSpdBonus=0.30; sp=0; animDef=0.35; desc="+30% Action Boost melee & ranged attack speed for 20s (30s CD)." },
        @{ id="boost_power";           did=0x79003D28; name="Action Boost: Power (+30)";  cat="boost_buff"; mode="all"; cd=30; dur=20; powerBonus=30;    sp=0; animDef=0.35; desc="+30 Melee / Ranged / Spell Power for 20s (30s CD)." }
    )

    foreach ($cs in $curatedSpecs) {
        $obj = [ordered]@{
            id   = $cs.id
            name = $cs.name
            cat  = $cs.cat
            cd   = $cs.cd
            sp   = $cs.sp
            desc = $cs.desc
        }
        foreach ($k in @("mode","aoe","maxT","hits","st","plusW","dmgPct","critT","critM","cdGrp","cc","dur","stBonus","atkSpdBonus","powerBonus","elem","school","lvl","castSpd","mcl","save","saveRes","persist","chordKite","tickSec","baseAvg","perCL","spMult","metas","rngM","freeMeta","debuffs")) {
            if ($cs.ContainsKey($k)) {
                $jsKey = switch ($k) {
                    "maxT"        { "max_Targets" }
                    "st"          { "strikethrough" }
                    "plusW"       { "plus_W" }
                    "dmgPct"      { "dmg_Bonus_Pct" }
                    "critT"       { "crit_Threat_Add" }
                    "critM"       { "crit_Mult_Add" }
                    "cdGrp"       { "cd_Group" }
                    "stBonus"     { "st_Bonus" }
                    "atkSpdBonus" { "atk_Spd_Bonus" }
                    "powerBonus"  { "power_Bonus" }
                    "castSpd"     { "cast_Spd" }
                    "saveRes"     { "save_Res" }
                    "chordKite"   { "chord_Kite" }
                    "tickSec"     { "tick_Sec" }
                    "baseAvg"     { "base_Avg" }
                    "perCL"       { "per_CL" }
                    "spMult"      { "sp_Mult" }
                    "rngM"        { "rng_M" }
                    "freeMeta"    { "free_Meta" }
                    "debuffs"     { "debuff_Applies" }
                    default       { $k }
                }
                $obj[$jsKey] = $cs[$k]
            }
        }
        # Read live engine timing/Strikethrough/chain-reset flags from action record
        if ($cs.cat -in @("melee_strike", "ranged_strike", "boost_buff")) {
            $tm = Read-ActionTimingMeta $core ([uint32]$cs.did)
            $obj["speed_Prop"] = $tm.speed_Prop
            $obj["anim_Sec"] = if ($tm.anim_Sec -gt 0.0) { $tm.anim_Sec } elseif ($cs.ContainsKey("animDef")) { $cs.animDef } else { 0.68 }
            $obj["action_Lock_Sec"] = $tm.action_Lock_Sec
            $obj["resets_Chain"] = $tm.resets_Chain
            $obj["allows_ST"] = if ($null -ne $tm.allows_ST) { $tm.allows_ST } elseif ($cs.ContainsKey("st")) { [bool]$cs.st } else { $false }
        }
        $abilitiesById[$cs.id] = $obj
    }

    # --- PASS C: Auto-Extract Public Fixed-Speed Martial/Tactical Actions Catalog ---
    Write-Host "4. Scanning Fixed-Speed (Non-Scaling) Active Combat Actions..."
    $pidSpdProp = ($core.Eng.Schema.Values | Where-Object { $_.Name -eq "Action@Action.m_eAnimationSpeedMultiplierProperty" }).Id
    $pidAnimTm  = ($core.Eng.Schema.Values | Where-Object { $_.Name -eq "Action.Attack@Action::m_fAnimationTime" }).Id
    $fixedByName = @{}
    foreach ($kv in $core.GameLogic.ByDid.GetEnumerator()) {
        if (($kv.Key -shr 24) -ne 0x79) { continue }
        $b = $core.GameLogic.ReadDid($core.GlFs, $kv.Key)
        if ($null -eq $b -or $b.Length -lt 80 -or $b.Length -gt 6000) { continue }
        if (-not [AbilityExtractPreScan]::HasPair($b, $pidActName)) { continue }
        if (-not [AbilityExtractPreScan]::HasPair($b, $pidSpdProp)) { continue }
        if (-not [AbilityExtractPreScan]::HasPair($b, $pidAnimTm)) { continue }
        $p = 4; if (-not $core.Eng.SkipPropertyBagBody($b, [ref]$p, 0)) { continue }
        $bag = $core.Eng.DecodePropertyBag($b, 4, $core.LocFs)
        $m = @{}; foreach ($r in $bag) { $m[$r.Key] = $r.Value }
        $spd = "$($m['Action@Action.m_eAnimationSpeedMultiplierProperty'])"
        if ($spd -notmatch '^Invalid') { continue }
        if ("$($m['Action.Attack@Action::m_bIsChainAttack'])" -eq "true") { continue }
        if ($m.ContainsKey("Spell_Array")) { continue }
        $cdT1 = "$($m['Action@Action.m_eCooldownTimer1'])"
        if ($cdT1 -match '(?i)_mn@|Monster|Beholder|Dragon|Trap|Boss|NPC') { continue }
        $nm = if ($m["Action@Action.m_siName"]) { $m["Action@Action.m_siName"].Trim('"').Trim() } else { "" }
        if (-not $nm -or $nm.Length -lt 3 -or $nm -match '(?i)\bDNT\b|Test|Monster|^Attack$') {
            if ($kv.Key -eq 0x790056C2) { $nm = "Shield Bash" } else { continue }
        }
        # Disambiguate Unarmed variants of weapon feats
        if ($kv.Key -in @(0x79009FA3, 0x79009FA5, 0x79009FA7, 0x79011C1D)) { $nm = "$nm (Unarmed)" }
        $at = 0.0; [void][double]::TryParse("$($m['Action.Attack@Action::m_fAnimationTime'])", [ref]$at)
        $c3 = 0.0; [void][double]::TryParse("$($m['Action@Action.m_fCooldownDuration3'])", [ref]$c3)
        $st = ("$($m['Action_AllowsStrikeThrough'])" -eq "true")
        $prev = $fixedByName[$nm]
        if ($null -eq $prev -or $at -gt $prev.anim_Sec -or ($st -and -not $prev.allows_ST) -or $c3 -gt $prev.action_Lock_Sec) {
            $fixedByName[$nm] = [ordered]@{
                name = $nm
                anim_Sec = [Math]::Round($at, 3)
                action_Lock_Sec = [Math]::Round($c3, 3)
                allows_ST = $st
            }
        }
    }
    $fixedSpeedCatalog = @($fixedByName.Values | Sort-Object { $_.name })
    Write-Host ("  Cataloged {0} unique fixed-speed active combat actions!" -f $fixedSpeedCatalog.Count)

    # --- PASS D: Authoritative Party/Raid Debuff Channels & Epic Destiny Mantles ---
    $debuffChannels = [ordered]@{
        vulnerable = [ordered]@{
            id = "vulnerable"; name = "Universal Vulnerability"; short_Label = "Vulnerable (+20%)"
            category = "vuln"; max_Stacks = 20; dur_Sec = 3; proc_Prob = 1.0; icd_Sec = 1.0; icd_Scope = "source_entity"
            boss_Immune = $false
            mods = [ordered]@{ all_Dmg_Pct_Per_Stack = 1 }
            stacks_With_Note = "Stacks multiplicatively with Elemental Vulnerability and Jade Strike; all universal Vulnerable procs share one 20-stack cap."
            collision_Sources = @("Fetters of Unreality", "Legendary Vacuum", "Dino Bone Vacuum", "Elemental Words", "Debilitating Arrows", "Air Savant Electric Vulnerability")
            item_Effect_Patterns = @("Fetters of Unreality", "Legendary Vacuum", "Vulnerability (Fetters")
        }
        elem_vuln = [ordered]@{
            id = "elem_vuln"; name = "Elemental Vulnerability"; short_Label = "Elem Vuln (+20%)"
            category = "vuln"; max_Stacks = 20; dur_Sec = 3; proc_Prob = 1.0; icd_Sec = 1.0; icd_Scope = "source_entity"
            boss_Immune = $false
            mods = [ordered]@{ elem_Dmg_Pct_Per_Stack = 1 }
            stacks_With_Note = "Stacks multiplicatively with Universal Vulnerability; collides only with same-element 20-stack item procs."
            collision_Sources = @("Vulnerability (Fire)", "Vulnerability (Cold)", "Vulnerability (Acid)", "Vulnerability (Electric)")
            item_Effect_Patterns = @("Vulnerability (Acid)", "Vulnerability (Cold)", "Vulnerability (Fire)", "Vulnerability (Electric)")
        }
        dust = [ordered]@{
            id = "dust"; name = "Legendary Dust (-35 PRR)"; short_Label = "Dust (-35 PRR)"
            category = "prr_mrr"; max_Stacks = 5; dur_Sec = 12; proc_Prob = 0.50; icd_Sec = 0.0; icd_Scope = "global"
            boss_Immune = $false
            mods = [ordered]@{ prr_Per_Stack = -7; heal_Amp_Per_Stack = -20 }
            stacks_With_Note = "0s ICD (ramps fast even on 5s trash). Stacks with Ooze, Shattered Device, and Taint the Aura; LGS Dust and Dino Meltclaw/Dust share one channel."
            collision_Sources = @("LGS Dust", "Dino Bone Dust", "Dino Meltclaw", "Soul Tear", "Miserable Acid", "Polycurse")
            item_Effect_Patterns = @("Legendary Dust", "Meltclaw", "Soul Tear")
        }
        ash = [ordered]@{
            id = "ash"; name = "Legendary Ash (-21 MRR)"; short_Label = "Ash (-21 MRR)"
            category = "prr_mrr"; max_Stacks = 3; dur_Sec = 12; proc_Prob = 0.50; icd_Sec = 0.0; icd_Scope = "global"
            boss_Immune = $false
            mods = [ordered]@{ mrr_Per_Stack = -7; univ_SP_Per_Stack = -20 }
            stacks_With_Note = "0s ICD. Stacks with Ooze, Shattered Device, and Taint the Aura; LGS Ash, Dino Flameclaw, and Mind Tear share one channel."
            collision_Sources = @("LGS Ash", "Dino Bone Ash", "Dino Flameclaw", "Mind Tear", "Miserable Flames", "Polycurse")
            item_Effect_Patterns = @("Legendary Ash", "Flameclaw", "Mind Tear")
        }
        ooze = [ordered]@{
            id = "ooze"; name = "Legendary Ooze (-10 PRR/MRR)"; short_Label = "Ooze (-10 PRR/MRR)"
            category = "prr_mrr"; max_Stacks = 1; dur_Sec = 12; proc_Prob = 1.0; icd_Sec = 0.0; icd_Scope = "global"
            boss_Immune = $false
            mods = [ordered]@{ prr_Per_Stack = -10; mrr_Per_Stack = -10 }
            stacks_With_Note = "100% proc on hit or spell. Stacks with Dust, Ash, Shattered Device, and Taint the Aura; LGS Ooze and Dino Ooze apply the exact same debuff."
            collision_Sources = @("LGS Ooze", "Dino Bone Ooze", "Melted Armor")
            item_Effect_Patterns = @("Legendary Ooze", "Melted Armor")
        }
        shattered_device = [ordered]@{
            id = "shattered_device"; name = "Shattered Device (-10 PRR/MRR)"; short_Label = "Shattered (-10 PRR/MRR)"
            category = "prr_mrr"; max_Stacks = 1; dur_Sec = 10; proc_Prob = 1.0; icd_Sec = 0.0; icd_Scope = "global"
            boss_Immune = $false
            mods = [ordered]@{ prr_Per_Stack = -10; mrr_Per_Stack = -10 }
            stacks_With_Note = "4-piece Filigree set debuff. Stacks with Dust, Ash, Ooze, and Taint the Aura."
            collision_Sources = @("Shattered Device (4pc Filigree)")
            item_Effect_Patterns = @("Shattered Device")
        }
        taint_aura = [ordered]@{
            id = "taint_aura"; name = "Taint the Aura (-10 PRR/MRR)"; short_Label = "Taint Aura (-10 PRR/MRR)"
            category = "prr_mrr"; max_Stacks = 5; dur_Sec = 10; proc_Prob = 1.0; icd_Sec = 2.0; icd_Scope = "global"
            boss_Immune = $false
            mods = [ordered]@{ prr_Per_Stack = -2; mrr_Per_Stack = -2 }
            stacks_With_Note = "Warlock Soul Eater mark debuff. Stacks with Dust, Ash, Ooze, and Shattered Device."
            collision_Sources = @("Warlock Soul Eater: Taint the Aura")
            item_Effect_Patterns = @()
        }
        class_shred = [ordered]@{
            id = "class_shred"; name = "Class / Destiny Armor Shred"; short_Label = "Class Shred (-10 PRR)"
            category = "prr_mrr"; max_Stacks = 1; dur_Sec = 15; proc_Prob = 1.0; icd_Sec = 0.0; icd_Scope = "active"
            boss_Immune = $false
            mods = [ordered]@{ prr_Per_Stack = -10 }
            stacks_With_Note = "Distinct class and destiny PRR/MRR penalties (Melt Armor, Caustic, Voltaic, Expose Weakness, Shredded) stack with Dust/Ash/Ooze/Shattered."
            collision_Sources = @("Melt Armor", "Caustic / Voltaic", "Expose Weakness", "Shredded")
            item_Effect_Patterns = @()
        }
        armor_destruction = [ordered]@{
            id = "armor_destruction"; name = "Armor Destruction (-15% Fort / -15 AC)"; short_Label = "Imp. Destruction (-15% Fort)"
            category = "fort"; max_Stacks = 15; dur_Sec = 20; proc_Prob = 1.0; icd_Sec = 1.0; icd_Scope = "source_entity"
            boss_Immune = $false
            mods = [ordered]@{ fort_Per_Stack = -1; ac_Per_Stack = -1 }
            stacks_With_Note = "Stacks additively with Improved Sunder, Jade Strike, and Condemnation; Improved Destruction, Destruction, Breaching, and Eagle Claw share one 15-stack cap."
            collision_Sources = @("Improved Destruction", "Destruction", "Destructive Arrows", "Breaching", "Eagle Claw Strike", "Earth Savant Core 4", "Law of the Divine")
            item_Effect_Patterns = @("Improved Destruction", "Destruction")
        }
        improved_sunder = [ordered]@{
            id = "improved_sunder"; name = "Improved Sunder (-25% Fort / -10% AC)"; short_Label = "Imp. Sunder (-25% Fort)"
            category = "fort"; max_Stacks = 1; dur_Sec = 12; proc_Prob = 1.0; icd_Sec = 0.0; icd_Scope = "active"
            boss_Immune = $false
            mods = [ordered]@{ fort_Per_Stack = -25; ac_Pct = -10 }
            stacks_With_Note = "Stacks with Armor Destruction, Jade Strike, and Condemnation."
            collision_Sources = @("Improved Sunder (Tactical Feat)", "Sundered")
            item_Effect_Patterns = @("Sundering")
        }
        jade_strike = [ordered]@{
            id = "jade_strike"; name = "Jade Strike (+10% Phys / -25% Fort)"; short_Label = "Jade Strike (+10% Phys)"
            category = "fort"; max_Stacks = 1; dur_Sec = 30; proc_Prob = 1.0; icd_Sec = 2.0; icd_Scope = "active"
            boss_Immune = $false
            mods = [ordered]@{ phys_Dmg_Pct = 10; fort_Per_Stack = -25 }
            stacks_With_Note = "Stacks multiplicatively with Universal Vulnerability and additively with Sunder, Destruction, and Condemnation."
            collision_Sources = @("Shintao Monk: Jade Strike")
            item_Effect_Patterns = @()
        }
        condemnation = [ordered]@{
            id = "condemnation"; name = "Condemnation (+10% Light / -10% Fort x5)"; short_Label = "Condemnation (-50% Fort)"
            category = "fort"; max_Stacks = 5; dur_Sec = 20; proc_Prob = 0.10; icd_Sec = 0.0; icd_Scope = "global"
            boss_Immune = $false
            mods = [ordered]@{ light_Dmg_Pct_Per_Stack = 10; fort_Per_Stack = -10 }
            stacks_With_Note = "Favored Soul Angel of Vengeance stackable debuff. Stacks with Improved Sunder, Armor Destruction, and Jade Strike."
            collision_Sources = @("Angel of Vengeance: Condemnation")
            item_Effect_Patterns = @()
        }
        elem_strip = [ordered]@{
            id = "elem_strip"; name = "Elemental Immunity Strip (+5% to +15%)"; short_Label = "Elem Immunity Strip"
            category = "elem"; max_Stacks = 1; dur_Sec = 20; proc_Prob = 1.0; icd_Sec = 0.0; icd_Scope = "active"
            boss_Immune = $false
            mods = [ordered]@{ strips_Immunity = $true; elem_Dmg_Pct = 5 }
            stacks_With_Note = "Removes target elemental immunity and adds vulnerability (Improved Scorch +5%, Savant Awakening +15%)."
            collision_Sources = @("Tiefling Improved Scorch", "Sorcerer Savant Awakening", "Alchemist Bombardier", "Druid Season's Herald")
            item_Effect_Patterns = @()
        }
        sneak_enable = [ordered]@{
            id = "sneak_enable"; name = "Sneak Attack Enablement (Tank / Bluff / Deception)"; short_Label = "Tank / Bluff (Sneak)"
            category = "utility"; max_Stacks = 1; dur_Sec = 6; proc_Prob = 1.0; icd_Sec = 0.0; icd_Scope = "active"
            boss_Immune = $false
            mods = [ordered]@{ enables_Sneak = $true }
            stacks_With_Note = "Unlocks 150% MP/RP Sneak Attack packet. Redundant on gear or rotation if a party tank reliably holds aggro or target is Blind/Helpless."
            collision_Sources = @("Party Tank Aggro", "Improved Deception", "Deception Bluff Proc", "Shiv", "Sniper Shot", "Improved Feint", "Blinding")
            item_Effect_Patterns = @("Improved Deception", "Deception Bluff Proc")
        }
        helpless = [ordered]@{
            id = "helpless"; name = "Helplessness (Stun / Hold / Freeze)"; short_Label = "Helpless CC"
            category = "cc"; max_Stacks = 1; dur_Sec = 6; proc_Prob = 1.0; icd_Sec = 0.0; icd_Scope = "active"
            boss_Immune = $true
            mods = [ordered]@{ helpless_Elite_Pct = 50; helpless_Reaper_Pct = 25 }
            stacks_With_Note = "Red/purple bosses are immune. Applies +50% base damage (+25% in Reaper) plus player Helpless damage bonuses."
            collision_Sources = @("Stunning Blow", "Stunning Fist", "Mass Hold Monster", "Burst of Glacial Wrath", "Soundburst", "Jade Tomb")
            item_Effect_Patterns = @()
        }
    }

    $destinyMantles = [ordered]@{
        none = [ordered]@{ id = "none"; name = "None"; icd_Sec = 0.0; per_Element_ICD = $false; scaling = "none"; note = "No Epic Destiny Mantle proc active." }
        primal_avatar = [ordered]@{
            id = "primal_avatar"; name = "Primal Avatar (Sky / Heart / Thorn)"
            icd_Sec = 5.0; per_Element_ICD = $true; scaling = "spell_power_100"
            elements = @("cold", "electric", "sonic", "fire", "light", "acid", "poison", "force")
            note = "Each element tracks its own independent 5.0s ICD; interleaving 2-3 matching elements multiplies mantle DPS."
        }
        shiradi = [ordered]@{
            id = "shiradi"; name = "Shiradi Champion (Prism / Stay)"
            icd_Sec = 0.10; per_Element_ICD = $false; scaling = "ranged_or_spell_power"
            note = "Ultra-short 0.1s ICD rewards multi-hit packets (Magic/Chain Missiles, Scorching Ray, Meteor Swarm, Dual Crossbow, Manyshot, Shuriken)."
        }
        shadowdancer = [ordered]@{
            id = "shadowdancer"; name = "Shadowdancer (Shadowform)"
            icd_Sec = 0.50; per_Element_ICD = $false; scaling = "melee_or_ranged_power"
            note = "0.5s ICD untyped/sneak bonus damage proc; pairs well with high-hit-rate TWF/SWF/Inquisitive chains."
        }
        draconic = [ordered]@{
            id = "draconic"; name = "Draconic Incarnation (Dragon Heritage)"
            icd_Sec = 5.0; per_Element_ICD = $false; scaling = "spell_power_100"
            note = "5.0s ICD elemental DoT proc scaling at 100% matching Spell Power."
        }
        fury = [ordered]@{
            id = "fury"; name = "Fury of the Wild (Mantle of Fury)"
            icd_Sec = 3.0; per_Element_ICD = $false; scaling = "melee_power_100"
            note = "Physical burst and Adrenaline synergy for single-target and Strikethrough melee."
        }
        dreadnought = [ordered]@{
            id = "dreadnought"; name = "Legendary Dreadnought (Dread Mantle)"
            icd_Sec = 5.0; per_Element_ICD = $false; scaling = "melee_or_ranged_power"
            note = "Sustained physical power, Action Boost uptime, and tactical DC/crit support."
        }
        grandmaster = [ordered]@{
            id = "grandmaster"; name = "Grandmaster of Flowers (Serenity)"
            icd_Sec = 3.0; per_Element_ICD = $false; scaling = "melee_power_100"
            note = "Ki generation, Light/Force weapon imbue scaling, and melee mobility/Strikethrough support."
        }
    }

    # Exact Metamagic Table
    $metamagicTable = [ordered]@{
        E = [ordered]@{ name="Empower Spell";         sp_Add=15; sp_Power=75;  speed_Mult=1.0; dc_Add=0 }
        M = [ordered]@{ name="Maximize Spell";        sp_Add=20; sp_Power=100; speed_Mult=1.0; dc_Add=0 }
        I = [ordered]@{ name="Intensify Spell";       sp_Add=15; sp_Power=125; speed_Mult=1.0; dc_Add=0 }
        H = [ordered]@{ name="Empower Healing";       sp_Add=10; sp_Power=75;  speed_Mult=1.0; dc_Add=0 }
        Q = [ordered]@{ name="Quicken Spell";         sp_Add=10; sp_Power=0;   speed_Mult=2.0; dc_Add=0 }
        B = [ordered]@{ name="Embolden Spell";        sp_Add=10; sp_Power=0;   speed_Mult=1.0; dc_Add=2 }
        L = [ordered]@{ name="Enlarge Spell";         sp_Add=10; sp_Power=0;   speed_Mult=1.0; dc_Add=0; range_Mult=2.0 }
        X = [ordered]@{ name="Extend Spell";          sp_Add=10; sp_Power=0;   speed_Mult=1.0; dc_Add=0; dur_Mult=2.0 }
    }

    # Write clean, compact, zero-internal-ID JS data file
    $sb = New-Object System.Text.StringBuilder
    $null = $sb.AppendLine("/* DDO Weapon Attack Profiles, Base Weapon Catalog, Metamagics, Core Abilities, Debuff Channels & Destiny Mantles */")
    $null = $sb.AppendLine("/* Auto-generated offline dataset — public-facing game mechanics reference */")
    $null = $sb.AppendLine("")
    $null = $sb.Append("const DDO_WEAPON_ATTACK_PROFILES = ")
    $null = $sb.Append(($weaponProfilesOut | ConvertTo-Json -Depth 6 -Compress))
    $null = $sb.AppendLine(";")
    $null = $sb.AppendLine("")
    $null = $sb.Append("const DDO_BASE_WEAPON_CATALOG = ")
    $null = $sb.Append(($weaponCatalog | ConvertTo-Json -Depth 4 -Compress))
    $null = $sb.AppendLine(";")
    $null = $sb.AppendLine("")
    $null = $sb.Append("const DDO_METAMAGIC_TABLE = ")
    $null = $sb.Append(($metamagicTable | ConvertTo-Json -Depth 4 -Compress))
    $null = $sb.AppendLine(";")
    $null = $sb.AppendLine("")
    $null = $sb.Append("const DDO_DEBUFF_CHANNELS = ")
    $null = $sb.Append(($debuffChannels | ConvertTo-Json -Depth 5 -Compress))
    $null = $sb.AppendLine(";")
    $null = $sb.AppendLine("")
    $null = $sb.Append("const DDO_DESTINY_MANTLES = ")
    $null = $sb.Append(($destinyMantles | ConvertTo-Json -Depth 5 -Compress))
    $null = $sb.AppendLine(";")
    $null = $sb.AppendLine("")
    $null = $sb.Append("const DDO_FIXED_SPEED_ACTIONS = ")
    $null = $sb.Append(($fixedSpeedCatalog | ConvertTo-Json -Depth 4 -Compress))
    $null = $sb.AppendLine(";")
    $null = $sb.AppendLine("")
    $null = $sb.Append("const DDO_CORE_ABILITIES = ")
    $null = $sb.Append(($abilitiesById | ConvertTo-Json -Depth 5 -Compress))
    $null = $sb.AppendLine(";")

    [System.IO.File]::WriteAllText($outPath, $sb.ToString(), (New-Object System.Text.UTF8Encoding($false)))
    $szKb = [Math]::Round((Get-Item $outPath).Length / 1KB, 1)
    Write-Host ("`nSUCCESS! Wrote {0} ({1} KB):" -f $outPath, $szKb)
    Write-Host ("  - Weapon Combat Styles : {0}" -f $weaponProfilesOut.Count)
    Write-Host ("  - Base Weapon Profiles : {0}" -f $weaponCatalog.Count)
    Write-Host ("  - Debuff Channels      : {0}" -f $debuffChannels.Count)
    Write-Host ("  - Destiny Mantles      : {0}" -f $destinyMantles.Count)
    Write-Host ("  - Fixed-Speed Actions  : {0}" -f $fixedSpeedCatalog.Count)
    Write-Host ("  - Core Player Abilities: {0} ({1} spells + {2} martial/ranged/SLA/epic/boosts)" -f $abilitiesById.Count, $spellBestByName.Count, $curatedSpecs.Count)

    # Print category breakdown + top 15 spells by per_CL for instant QA!
    $catCounts = @{}
    foreach ($v in $abilitiesById.Values) {
        $c = $v.cat; if (-not $catCounts.ContainsKey($c)) { $catCounts[$c] = 0 }; $catCounts[$c]++
    }
    Write-Host "  Category Breakdown:"
    $catCounts.GetEnumerator() | Sort-Object Key | ForEach-Object { Write-Host ("    {0,-16}: {1}" -f $_.Key, $_.Value) }
    Write-Host "`n  Top 15 Offensive Spells by Damage/CL (QA check):"
    $abilitiesById.Values | Where-Object { $_.cat -eq "spell_nuke" -and $_.per_CL -gt 0 } | Sort-Object { $_.per_CL * $_.hits } -Descending | Select-Object -First 15 | ForEach-Object {
        Write-Host ("    {0,-28} L{1} | {2,-8} | {3,5:F1}/CL x{4} (MCL {5,2}) | {6,2} SP | {7,4:F1}s CD | spd={8} | aoe={9} | save={10}" -f $_.name, $_.lvl, $_.elem, $_.per_CL, $_.hits, $_.mcl, $_.sp, $_.cd, $_.cast_Spd, $_.aoe, $_.save)
    }
} finally {
    $core.Dispose()
}
