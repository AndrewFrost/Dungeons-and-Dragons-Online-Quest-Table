# Converts wiki_exports/hub_3d_baked_data.json + wiki_exports/hub_calibrations.json
# into JavaScript/hub_Maps_3D_Data.js (hydrating DDO_HUB_MAP_DATA with 3D NavGrids & pins
# for Marketplace, Harbor, House Jorasco, and The Twelve).
param(
    [string]$BakedJson = "",
    [string]$OutJs = ""
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Web.Extensions
$root = Split-Path -Parent $PSScriptRoot
if (-not $BakedJson) { $BakedJson = Join-Path $root "wiki_exports\hub_3d_baked_data.json" }
if (-not $OutJs) { $OutJs = Join-Path $root "JavaScript\hub_Maps_3D_Data.js" }
$calPath = Join-Path $root "wiki_exports\hub_calibrations.json"

$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 67108864
$baked = $ser.DeserializeObject([System.IO.File]::ReadAllText($BakedJson))
$calArr = $ser.DeserializeObject([System.IO.File]::ReadAllText($calPath))
$calByHub = @{}
foreach ($c in $calArr) { $calByHub[$c["hub"]] = $c }

function Find-Pin($pins, [string]$targetName) {
    $tLo = $targetName.ToLowerInvariant()
    foreach ($p in $pins) {
        if ([string]$p["name"] -ieq $targetName) { return $p }
    }
    foreach ($p in $pins) {
        if (([string]$p["name"]).ToLowerInvariant().Contains($tLo)) { return $p }
    }
    return $null
}

function Find-LocPortal($cal, [string]$name) {
    if (-not $cal -or -not $cal["loc_portals"]) { return $null }
    foreach ($lp in $cal["loc_portals"]) {
        if ([string]$lp["name"] -ieq $name) { return $lp }
    }
    return $null
}

function World-To-UV($hubBaked, [double]$mx, [double]$my) {
    $c = $hubBaked["calibration"]
    $ax = [double]$c["ax"]; $bx = [double]$c["bx"]; $ay = [double]$c["ay"]; $by = [double]$c["by"]
    $cropX = [double]$hubBaked["crop_X"]
    $u = ($mx - $bx) / $ax - $cropX
    $v = ($my - $by) / $ay
    return @{ u = [Math]::Round($u, 1); v = [Math]::Round($v, 1) }
}

function Make-Portal($key, $label, $kind, $u, $v, $dispU, $dispV, $oz) {
    $o = [ordered]@{ key = $key; label = $label; u = [Math]::Round([double]$u, 1); v = [Math]::Round([double]$v, 1); kind = $kind }
    if ($dispU -ne $null -and [Math]::Abs([double]$dispU - [double]$u) -gt 0.4) {
        $o["disp_U"] = [Math]::Round([double]$dispU, 1)
        $o["disp_V"] = [Math]::Round([double]$dispV, 1)
    }
    if ($oz -ne $null) { $o["oz"] = [Math]::Round([double]$oz, 1) }
    return $o
}

function Build-POIs($pins) {
    $pois = New-Object System.Collections.ArrayList
    $seen = New-Object 'System.Collections.Generic.HashSet[string]'
    foreach ($p in $pins) {
        $t = [uint32]$p["type"]
        $nm = [string]$p["name"]
        $cat = $null; $det = ""
        if ($t -eq 0x2000) { $cat = "Tavern"; $det = "Tavern — rest, food/drink, spirit binder & vendor." }
        elseif ($t -eq 0x1000) { $cat = "Trainers"; $det = "Class Trainer — level up and manage enhancements." }
        elseif ($t -eq 0x04000000) { $cat = "Bank"; $det = "Banker — character bank, shared bank & reincarnation cache." }
        elseif ($t -eq 0x00200000) { $cat = "Auction"; $det = "Auction House & Astral Shard Exchange." }
        elseif ($t -eq 0x00100000) { $cat = "Patron"; $det = "Favor Patron representative — collect favor rewards here." }
        elseif ($t -eq 0x00080000) { $cat = "Mailbox"; $det = "Mailbox — send and receive mail & auction returns." }
        elseif ($t -eq 0x00000800) { $cat = "Shops"; $det = "Vendor / Shop — sell junk loot and buy supplies." }
        elseif ($t -eq 0x00008000) { $cat = "Crafting"; $det = "Crafting Altar / Eldritch Device." }
        elseif ($t -eq 0x00400000) { $cat = "Hirelings"; $det = "Hireling Vendor — purchase hireling contracts." }
        elseif ($t -eq 0x00004000 -and ($nm -match "Ryo Silverbrow|Mantakhan|Giles Goodman|Wash Pynoptis|Goldscuttle|Verisgante")) {
            $cat = "Collector"
            $det = if ($nm -match "Ryo Silverbrow") { "Coin Lords Bag #2 NPC — trade Collapsed Portable Hole after talking to Montague Goudreau." } else { "Specialty Collectable / Turn-in NPC." }
        }
        if (-not $cat) { continue }
        $dedup = "$nm|$cat|$([int]([double]$p['u']/15))|$([int]([double]$p['v']/15))"
        if (-not $seen.Add($dedup)) { continue }
        [void]$pois.Add([ordered]@{
            name = $nm; category = $cat; u = [Math]::Round([double]$p["u"], 1); v = [Math]::Round([double]$p["v"], 1); r = 10; detail = $det
        })
    }
    return $pois
}

function Build-Quests($pins, $questMapList) {
    $out = New-Object System.Collections.ArrayList
    foreach ($qm in $questMapList) {
        $p = Find-Pin $pins $qm.pin
        if (-not $p) { Write-Warning "Pin not found for quest '$($qm.quest)' (pin='$($qm.pin)')"; continue }
        $q = [ordered]@{
            name = $qm.quest
            u = [Math]::Round([double]$p["u"], 1)
            v = [Math]::Round([double]$p["v"], 1)
            disp_U = [Math]::Round([double]$p["disp_U"], 1)
            disp_V = [Math]::Round([double]$p["disp_V"], 1)
            oz = [Math]::Round([double]$p["oz"], 1)
            kind = $qm.kind
        }
        [void]$out.Add($q)
    }
    return $out
}

# Build full Hub objects for Harbor, House Jorasco, and The Twelve + 3D NavGrid patch for Marketplace!
$hubPayloads = [ordered]@{}

# --- 1. Marketplace: keep verified curated quests/portals/POIs and upgrade navGrid to true 3D .dat NavGrid! ---
$mktB = $baked["Marketplace"]
$hubPayloads["Marketplace_NavGrid_Patch"] = [ordered]@{
    navGrid = $mktB["navGrid"]
    z_Range_Label = ("{0:F0}-{1:F0}m" -f $mktB["stats"]["zMin"], $mktB["stats"]["zMax"])
}

# --- 2. Harbor ---
$hrbB = $baked["Harbor"]; $hrbC = $calByHub["Harbor"]; $hrbPins = $hrbB["pins"]
$hrbPortals = New-Object System.Collections.ArrayList
$hrbLocDefs = @(
    @{ k="__Teleport__";       l="Teleport Spawn";      kind="teleport";   loc="Teleport Spawn";       pin=$null },
    @{ k="__Guild_Airship__";  l="Airship Tower";       kind="airship";    loc="Airship Tower";        pin="Airship Access" },
    @{ k="Marketplace";        l="Marketplace";         kind="hub";        loc="Marketplace";          pin=$null },
    @{ k="Korthos";            l="Korthos";             kind="hub";        loc="Korthos";              pin="Korthos" },
    @{ k="Waterworks";         l="Waterworks";          kind="wilderness"; loc="Waterworks";           pin="The Waterworks" },
    @{ k="Inspired Quarter";   l="Inspired Quarter";    kind="hub";        loc="Inspired Quarter";     pin=$null },
    @{ k="Spinner's Prison";   l="Spinner's Prison";    kind="hub";        loc="Spinner's Prison";     pin="The Spinner's Prison" },
    @{ k="Hut from Beyond";    l="Hut from Beyond";     kind="hub";        loc="Hut from Beyond";      pin="Hut from Beyond" },
    @{ k="Cerulean Hills";     l="Cerulean Hills";      kind="wilderness"; loc="Cerulean Hills";       pin=$null },
    @{ k="Three-Barrel Cove";  l="Three-Barrel Cove";   kind="hub";        loc="Three-Barrel Cove";    pin="Port Agent" },
    @{ k="Ataraxia's Haven";   l="Ataraxia's Haven";    kind="hub";        loc="Ataraxia's Haven";     pin="Port Agent" },
    @{ k="Lordsmarch Plaza";   l="Lordsmarch Plaza";    kind="hub";        loc="Lordsmarch Plaza";     pin="Lordsmarch Plaza" },
    @{ k="Gatekeeper's Grove"; l="Gatekeeper's Grove";  kind="hub";        loc="Gatekeeper's Grove";   pin=$null },
    @{ k="Isle of Dread";      l="Isle of Dread";       kind="hub";        loc="Isle of Dread (Entrance)"; pin="Isle of Dread" },
    @{ k="Sharn";              l="Sharn";               kind="hub";        loc="Sharn";                pin="Passage to Sharn" }
)
foreach ($d in $hrbLocDefs) {
    $lp = if ($d.loc) { Find-LocPortal $hrbC $d.loc } else { $null }
    $pp = if ($d.pin) { Find-Pin $hrbPins $d.pin } else { $null }
    if ($pp -and $d.pin -ne "Port Agent") {
        [void]$hrbPortals.Add((Make-Portal $d.k $d.l $d.kind $pp["u"] $pp["v"] $pp["disp_U"] $pp["disp_V"] $pp["oz"]))
    } elseif ($lp) {
        $uv = World-To-UV $hrbB ([double]$lp["mx"]) ([double]$lp["my"])
        $du = if ($pp) { $pp["disp_U"] } else { $uv.u }
        $dv = if ($pp) { $pp["disp_V"] } else { $uv.v }
        [void]$hrbPortals.Add((Make-Portal $d.k $d.l $d.kind $uv.u $uv.v $du $dv $lp["oz"]))
    } elseif ($pp) {
        [void]$hrbPortals.Add((Make-Portal $d.k $d.l $d.kind $pp["u"] $pp["v"] $pp["disp_U"] $pp["disp_V"] $pp["oz"]))
    }
}
$hrbQuestDefs = @(
    @{ quest="Arachnophobia";               pin="Jorn Family Crypt";            kind="door" },
    @{ quest="Bringing the Light";          pin="Gamblers' Den";                kind="door" },
    @{ quest="Durk's Got A Secret";         pin="Den of the Kobold Brothers";   kind="door" },
    @{ quest="Garrison's Missing Pack";     pin="The Scavenger's Warren";       kind="door" },
    @{ quest="Haverdasher";                 pin="Kalimnal d'Kundarak";          kind="npc"  },
    @{ quest="Protect Baudry's Interests";  pin="Cartamon's Shipping Warehouse";kind="door" },
    @{ quest="Retrieve the Stolen Goods";   pin="Cartamon's Shipping Warehouse";kind="door" },
    @{ quest="Stop Hazadill's Shipment";    pin="Cartamon's Shipping Warehouse";kind="door" },
    @{ quest="Recovering the Lost Tome";    pin="Fallowcrest Library";          kind="door" },
    @{ quest="Stealthy Repossession";       pin="Cultists' Shrine";             kind="door" },
    @{ quest="The Kobolds' New Ringleader"; pin="Guard Jung";                   kind="npc"  },
    @{ quest="The Miller's Debt";           pin="Miller Tarrigan's House";      kind="door" },
    @{ quest="The Smuggler's Warehouse";    pin="Osgood's Basement";            kind="door" },
    @{ quest="Walk the Butcher's Path";     pin="The Butcher's Path";           kind="door" },
    @{ quest="Information is Key";          pin="The Wayward Lobster";          kind="npc"  },
    @{ quest="Home Sweet Sewer";            pin="Scrag";                        kind="npc"  },
    @{ quest="Kobold Assault";              pin="Guard Crichton";               kind="npc"  },
    @{ quest="Sleeping with the Fishes";    pin="Aramond d'Lyrandar";           kind="npc"  },
    @{ quest="An Explosive Situation";      pin="Sharpwood's Warehouse";        kind="door" },
    @{ quest="Irestone Inlet";              pin="Niles Cage";                   kind="npc"  },
    @{ quest="Invaders!";                   pin="Waterworks - Side Entrance";   kind="door" },
    @{ quest="Dinosaur Crisis";             pin="Regina Vencyl";                kind="npc"  },
    @{ quest="Fear Factory";                pin="Blode's Curio Shop";           kind="door" },
    @{ quest="In The Flesh";                pin="Harborview Lofts";             kind="door" },
    @{ quest="Lost at Sea";                 pin="Issabet Tremont";              kind="npc"  },
    @{ quest="Missing";                     pin="Godwick Spurge";               kind="npc"  },
    @{ quest="Sinister Storage";            pin="Creative Objects Storage";     kind="door" },
    @{ quest="Servants of the Overlord";    pin="Felnis";                       kind="npc"  },
    @{ quest="The Lords of Dust";           pin="Lightbringer";                 kind="npc"  },
    @{ quest="The Spinner of Shadows";      pin="Orrex";                        kind="npc"  },
    @{ quest="Good Intentions";             pin="The Saltire District";         kind="door" }
)
$hubPayloads["Harbor"] = [ordered]@{
    id = "Harbor"; label = "The Harbor"; image = "Images/Maps/harbor.jpg";
    ortho_Image = "Images/Maps/harbor_3d_ortho.jpg";
    width = [int]$hrbB["width"]; height = [int]$hrbB["height"]; crop_X = [int]$hrbB["crop_X"]; crop_Y = 0;
    calibration = $hrbB["calibration"];
    z_Range_Label = ("{0:F0}-{1:F0}m" -f $hrbB["stats"]["zMin"], $hrbB["stats"]["zMax"]);
    attribution = "Map render (c) Standing Stone Games (via DDO Compendium) - 3D NavGrid & Pins from local .dat";
    default_Arrival = "__Teleport__";
    portals = $hrbPortals;
    pois = (Build-POIs $hrbPins);
    quests = (Build-Quests $hrbPins $hrbQuestDefs);
    navGrid = $hrbB["navGrid"]
}

# --- 3. House Jorasco ---
$jorB = $baked["House Jorasco"]; $jorC = $calByHub["House Jorasco"]; $jorPins = $jorB["pins"]
$jorPortals = New-Object System.Collections.ArrayList
$jorLocDefs = @(
    @{ k="__Teleporter__";    l="Stormreach Teleporter";  kind="teleporter"; loc="Stormreach Teleporter"; pin=$null },
    @{ k="__Guild_Airship__"; l="Airship Tower";          kind="airship";    loc="Airship Tower";         pin="Airship Access" },
    @{ k="Marketplace";       l="Marketplace";            kind="hub";        loc="Marketplace";           pin=$null },
    @{ k="Barovia";           l="Mists of Ravenloft";     kind="hub";        loc=$null;                   pin="Mists of Ravenloft" },
    @{ k="Lamordia";          l="The Chill of Ravenloft"; kind="hub";        loc=$null;                   pin="The Chill of Ravenloft" }
)
foreach ($d in $jorLocDefs) {
    $lp = if ($d.loc) { Find-LocPortal $jorC $d.loc } else { $null }
    $pp = if ($d.pin) { Find-Pin $jorPins $d.pin } else { $null }
    if ($pp) {
        [void]$jorPortals.Add((Make-Portal $d.k $d.l $d.kind $pp["u"] $pp["v"] $pp["disp_U"] $pp["disp_V"] $pp["oz"]))
    } elseif ($lp) {
        $uv = World-To-UV $jorB ([double]$lp["mx"]) ([double]$lp["my"])
        [void]$jorPortals.Add((Make-Portal $d.k $d.l $d.kind $uv.u $uv.v $uv.u $uv.v $lp["oz"]))
    }
}
$jorQuestDefs = @(
    @{ quest="Haunted Library";          pin="Haunted Library";           kind="door" },
    @{ quest="Mirra's Sleepless Nights"; pin="Parthilcar Tower Crypt";    kind="door" },
    @{ quest="The Enemy Within";         pin="The Lightfoot Residence";   kind="door" },
    @{ quest="The Graverobber";          pin="Thaddeus d'Jorasco";        kind="npc"  },
    @{ quest="Dead Predators";           pin="The Dead Halls";            kind="door" },
    @{ quest="Redwillow's Ruins";        pin="Jandul d'Jorasco";          kind="npc"  },
    @{ quest="Body and Mind";            pin="Body and Mind";             kind="door" },
    @{ quest="Into the Mists";           pin="Mists of Ravenloft";        kind="door" },
    @{ quest="The Xorian Cipher";        pin="The Xorian Cipher";         kind="door" },
    @{ quest="The Path to Madness";      pin="The Xorian Cipher";         kind="door" },
    @{ quest="Tempest's Spine";          pin="Tempest Spine";             kind="raid_npc" },
    @{ quest="Legendary Tempest's Spine";pin="Legendary Tempest's Spine"; kind="raid_npc" },
    @{ quest="Night Falls on Stormreach";pin="Bril Norgate";              kind="npc"  },
    @{ quest="Quarantine";               pin="Elsa d'Jorasco";            kind="npc"  },
    @{ quest="The Age of Rage";          pin="Urqhart Steadfast";         kind="npc"  },
    @{ quest="The Madness of Crowds";    pin="Dabny d'Jorasco";           kind="npc"  },
    @{ quest="Toxic Treatment";          pin="D'naria L'roshal";          kind="npc"  }
)
$hubPayloads["House Jorasco"] = [ordered]@{
    id = "House Jorasco"; label = "House Jorasco"; image = "Images/Maps/house_jorasco.jpg";
    ortho_Image = "Images/Maps/house_jorasco_3d_ortho.jpg";
    width = [int]$jorB["width"]; height = [int]$jorB["height"]; crop_X = [int]$jorB["crop_X"]; crop_Y = 0;
    calibration = $jorB["calibration"];
    z_Range_Label = ("{0:F0}-{1:F0}m" -f $jorB["stats"]["zMin"], $jorB["stats"]["zMax"]);
    attribution = "Map render (c) Standing Stone Games (via DDO Compendium) - 3D NavGrid & Pins from local .dat";
    default_Arrival = "__Teleporter__";
    portals = $jorPortals;
    pois = (Build-POIs $jorPins);
    quests = (Build-Quests $jorPins $jorQuestDefs);
    navGrid = $jorB["navGrid"]
}

# --- 4. The Twelve ---
$twlB = $baked["The Twelve"]; $twlC = $calByHub["The Twelve"]; $twlPins = $twlB["pins"]
$twlPortals = New-Object System.Collections.ArrayList
$twlLocDefs = @(
    @{ k="__Guild_Airship__";   l="Airship Access";          kind="airship";    loc=$null;                 pin="Airship Access" },
    @{ k="Marketplace";         l="Marketplace";             kind="hub";        loc="Marketplace";         pin=$null },
    @{ k="Lordsmarch Plaza";    l="Lordsmarch Plaza";        kind="hub";        loc="Lordsmarch Plaza";    pin="Lordsmarch Plaza" },
    @{ k="Tower of the Twelve"; l="Tower of the Twelve";     kind="hub";        loc="Tower of the Twelve"; pin=$null },
    @{ k="Hall of Heroes";      l="Hall of Heroes - Eberron";kind="hub";        loc=$null;                 pin="Hall of Heroes - Eberron" },
    @{ k="Vale of Twilight";    l="Vale of Twilight";        kind="wilderness"; loc=$null;                 pin="Vale of Twilight" }
)
foreach ($d in $twlLocDefs) {
    $lp = if ($d.loc) { Find-LocPortal $twlC $d.loc } else { $null }
    $pp = if ($d.pin) { Find-Pin $twlPins $d.pin } else { $null }
    if ($pp) {
        [void]$twlPortals.Add((Make-Portal $d.k $d.l $d.kind $pp["u"] $pp["v"] $pp["disp_U"] $pp["disp_V"] $pp["oz"]))
    } elseif ($lp) {
        $uv = World-To-UV $twlB ([double]$lp["mx"]) ([double]$lp["my"])
        [void]$twlPortals.Add((Make-Portal $d.k $d.l $d.kind $uv.u $uv.v $uv.u $uv.v $lp["oz"]))
    }
}
$twlQuestDefs = @(
    @{ quest="Subversion";           pin="Secure Storage Facility"; kind="door" },
    @{ quest="Palace of Stone";      pin="Durk the Deranged";       kind="npc"  },
    @{ quest="Terminal Delirium";    pin="Verona Jethro";           kind="npc"  },
    @{ quest="Fashion Madness";      pin="Kier d'Phiarlan";         kind="npc"  },
    @{ quest="Diplomatic Impunity";  pin="Smiley's Caravan";        kind="door" },
    @{ quest="Frame Work";           pin="Smiley's Caravan";        kind="door" },
    @{ quest="Eyes of Stone";        pin="Smiley's Caravan";        kind="door" },
    @{ quest="An Element of Chaos";  pin="Acid-Scar Caverns";       kind="door" },
    @{ quest="Seizing the Dawn";     pin="The Skyfall Coast";       kind="door" },
    @{ quest="Beautiful Nightmares"; pin="The Sleeping Spell Inn";  kind="door" }
)
$hubPayloads["The Twelve"] = [ordered]@{
    id = "The Twelve"; label = "The Twelve"; image = "Images/Maps/the_twelve.jpg";
    ortho_Image = "Images/Maps/the_twelve_3d_ortho.jpg";
    width = [int]$twlB["width"]; height = [int]$twlB["height"]; crop_X = [int]$twlB["crop_X"]; crop_Y = 0;
    calibration = $twlB["calibration"];
    z_Range_Label = ("{0:F0}-{1:F0}m" -f $twlB["stats"]["zMin"], $twlB["stats"]["zMax"]);
    attribution = "Map render (c) Standing Stone Games (via DDO Compendium) - 3D NavGrid & Pins from local .dat";
    default_Arrival = "Marketplace";
    portals = $twlPortals;
    pois = (Build-POIs $twlPins);
    quests = (Build-Quests $twlPins $twlQuestDefs);
    navGrid = $twlB["navGrid"]
}

# Serialize cleanly into JavaScript/hub_Maps_3D_Data.js (UTF-8 no BOM!)
$jsLines = New-Object System.Text.StringBuilder
[void]$jsLines.AppendLine("/* Auto-generated 3D .dat NavGrids & Calibrated Hub Pin Data (Scripts/bake_3d_hub_navgrids.ps1 + Scripts/build_hub_maps_3d_js.ps1) */")
[void]$jsLines.AppendLine("/* Pure abstract navigation geometry & coordinate metadata — zero proprietary binary assets. */")
[void]$jsLines.AppendLine("(function()")
[void]$jsLines.AppendLine("{")
[void]$jsLines.AppendLine("	if(typeof DDO_HUB_MAP_DATA === ""undefined"") { return; }")
$mktJson = ($hubPayloads["Marketplace_NavGrid_Patch"] | ConvertTo-Json -Depth 12 -Compress)
[void]$jsLines.AppendLine("	const _mkt_3D = " + $mktJson + ";")
[void]$jsLines.AppendLine("	if(DDO_HUB_MAP_DATA[""Marketplace""]) { DDO_HUB_MAP_DATA[""Marketplace""].navGrid = _mkt_3D.navGrid; DDO_HUB_MAP_DATA[""Marketplace""].z_Range_Label = _mkt_3D.z_Range_Label; }")
foreach ($hKey in @("Harbor", "House Jorasco", "The Twelve")) {
    $hJson = ($hubPayloads[$hKey] | ConvertTo-Json -Depth 12 -Compress)
    [void]$jsLines.AppendLine("	DDO_HUB_MAP_DATA[""" + $hKey + """] = " + $hJson + ";")
}
[void]$jsLines.AppendLine("})();")

[System.IO.File]::WriteAllText($OutJs, $jsLines.ToString(), (New-Object System.Text.UTF8Encoding($false)))
$kb = [Math]::Round((Get-Item $OutJs).Length / 1024.0, 1)
Write-Host ("Generated {0} ({1} KB) — Marketplace 3D NavGrid + Harbor ({2}q/{3}p/{4}poi), House Jorasco ({5}q/{6}p/{7}poi), The Twelve ({8}q/{9}p/{10}poi)" -f `
    $OutJs, $kb,
    $hubPayloads["Harbor"].quests.Count, $hubPayloads["Harbor"].portals.Count, $hubPayloads["Harbor"].pois.Count,
    $hubPayloads["House Jorasco"].quests.Count, $hubPayloads["House Jorasco"].portals.Count, $hubPayloads["House Jorasco"].pois.Count,
    $hubPayloads["The Twelve"].quests.Count, $hubPayloads["The Twelve"].portals.Count, $hubPayloads["The Twelve"].pois.Count)
