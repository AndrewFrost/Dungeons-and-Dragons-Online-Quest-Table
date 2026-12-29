# Converts wiki_exports/hub_3d_baked_data.json + wiki_exports/hub_calibrations.json
# into JavaScript/hub_Maps_3D_Data.js (hydrating DDO_HUB_MAP_DATA with 3D NavGrids & exact .dat pins
# for all 13 hubs: Marketplace, Harbor, House Jorasco, The Twelve, House Phiarlan, House Deneith,
# House Kundarak, House Cannith, Korthos, Lordsmarch Plaza, Gatekeeper's Grove, Sharn, and Eveningstar).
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

function Find-Pin($pins, [string]$targetName, [string]$preferKind = "") {
    if (-not $targetName) { return $null }
    $tLo = $targetName.ToLowerInvariant()
    if ($preferKind -eq "door") {
        foreach ($p in $pins) {
            if ([uint32]$p["type"] -eq 0x80 -and [string]$p["name"] -ieq $targetName) { return $p }
        }
    }
    foreach ($p in $pins) {
        if ([string]$p["name"] -ieq $targetName) { return $p }
    }
    if ($preferKind -eq "door") {
        foreach ($p in $pins) {
            if ([uint32]$p["type"] -eq 0x80 -and ([string]$p["name"]).ToLowerInvariant().Contains($tLo)) { return $p }
        }
    }
    foreach ($p in $pins) {
        if (([string]$p["name"]).ToLowerInvariant().Contains($tLo)) { return $p }
    }
    return $null
}

function Find-LocPortal($cal, [string]$name) {
    if (-not $cal -or -not $cal["loc_portals"] -or -not $name) { return $null }
    $nLo = $name.ToLowerInvariant()
    foreach ($lp in $cal["loc_portals"]) {
        if ([string]$lp["name"] -ieq $name) { return $lp }
    }
    foreach ($lp in $cal["loc_portals"]) {
        if (([string]$lp["name"]).ToLowerInvariant().Contains($nLo)) { return $lp }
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

function Make-Portal($key, $label, $kind, $u, $v, $dispU, $dispV, $oz, $arrivalOnly = $false) {
    $o = [ordered]@{ key = $key; label = $label; u = [Math]::Round([double]$u, 1); v = [Math]::Round([double]$v, 1); kind = $kind }
    if ($dispU -ne $null -and [Math]::Abs([double]$dispU - [double]$u) -gt 0.4) {
        $o["disp_U"] = [Math]::Round([double]$dispU, 1)
        $o["disp_V"] = [Math]::Round([double]$dispV, 1)
    }
    if ($oz -ne $null) { $o["oz"] = [Math]::Round([double]$oz, 1) }
    if ($arrivalOnly) { $o["arrival_Only"] = $true }
    return $o
}

$trainerShortMap = @{
    "Alchemist"="Alc"; "Artificer"="Art"; "Barbarian"="Brb"; "Bard"="Brd"; "Cleric"="Clr";
    "Druid"="Drd"; "Favored Soul"="FvS"; "Fighter"="Ftr"; "Monk"="Mnk"; "Paladin"="Pal";
    "Ranger"="Rgr"; "Rogue"="Rog"; "Sorcerer"="Sor"; "Warlock"="Wlk"; "Wizard"="Wiz"; "Epic"="Epic"
}

function Build-POIs($pins, [string]$hubId = "") {
    # Verified real in-game NPC names from client_gamelogic.dat (0x79xxxxxx)
    $realAuctioneerByHub = @{
        "Harbor"         = "Fenom Freshwater (Auctioneer)"
        "House Phiarlan" = "Serif d'Phiarlan (Auctioneer)"
        "House Deneith"  = "Thalandain d'Deneith (Auctioneer)"
        "House Kundarak" = "Claus d'Kundarak (Auctioneer)"
        "House Cannith"  = "Mala d'Cannith (Auctioneer)"
        "The Twelve"     = "Nomicon of the Twelve (Auctioneer)"
    }
    $realBankerByHub = @{
        "Harbor"        = "Brax Goldthumb (Banker)"
        "House Cannith" = "Vigo Silverthumb (Banker)"
    }
    $pois = New-Object System.Collections.ArrayList
    $seen = New-Object 'System.Collections.Generic.HashSet[string]'
    $twelveAltarNames = @(
        "Altar of Invasion (Green Steel Tier 1)",
        "Altar of Subjugation (Green Steel Tier 2)",
        "Altar of Devastation (Green Steel Tier 3)",
        "Eldritch Crafting Device (Tower Courtyard)"
    )
    $twelveAltarIdx = 0
    foreach ($p in $pins) {
        $t = [uint32]$p["type"]
        $nm = [string]$p["name"]
        $cat = $null; $det = ""; $trCls = $null; $trShort = $null
        # Korthos already has all 13 individual class trainer pins; drop redundant overlapping cluster pins
        if ($hubId -eq "Korthos" -and $t -eq 0x1000 -and $nm -match "Trainers$") { continue }
        if ($t -eq 0x2000) { $cat = "Tavern"; $det = "Tavern - rest, food/drink, spirit binder & vendor." }
        elseif ($t -eq 0x1000 -or $nm -match "Trainer$|Fatespinner") {
            $cat = "Trainers"
            if ($nm -match "Fatespinner") {
                $trCls = "Epic"; $trShort = "Epic"
                $det = "Epic Level Trainer (L21-L36) & Epic Destinies manager."
            } elseif ($nm -match "^(Alchemist|Artificer|Barbarian|Bard|Cleric|Druid|Favored Soul|Fighter|Monk|Paladin|Ranger|Rogue|Sorcerer|Warlock|Wizard)\s+Trainer") {
                $trCls = $Matches[1]; $trShort = $trainerShortMap[$trCls]
                $det = "$trCls Class Trainer - level up and manage enhancements."
                # Disambiguate House Kundarak's two separate Rogue Trainers (West terrace vs South plaza)
                if ($hubId -eq "House Kundarak" -and $trCls -eq "Rogue") {
                    if ([double]$p["u"] -lt 350) { $nm = "Rogue Trainer (West Terrace)" }
                    else { $nm = "Rogue Trainer (South Plaza)" }
                }
            } else {
                $det = "Class / Feat Trainer - level up and manage enhancements."
            }
        }
        elseif ($t -eq 0x04000000) {
            $cat = "Bank"; $det = "Banker - character bank, shared bank & reincarnation cache."
            if ($nm -eq "Banker" -and $realBankerByHub.ContainsKey($hubId)) { $nm = $realBankerByHub[$hubId] }
        }
        elseif ($t -eq 0x00200000 -or $t -eq 0x00200800) {
            $cat = "Auction"; $det = "Auction House & Astral Shard Exchange."
            if ($nm -eq "Auctioneer" -and $realAuctioneerByHub.ContainsKey($hubId)) { $nm = $realAuctioneerByHub[$hubId] }
        }
        elseif ($t -eq 0x00100000) { $cat = "Patron"; $det = "Favor Patron representative - collect favor rewards here." }
        elseif ($t -eq 0x00080000) { $cat = "Mailbox"; $det = "Mailbox - send and receive mail & auction returns." }
        elseif ($t -eq 0x00000800 -or $t -eq 0x00040000) {
            # Reclassify non-shop NPCs that DDO still flags with MapNote_Type=Vendor (0x800) but lack a buy/sell Shop_Array in client_gamelogic.dat
            if ($nm -match '(?i)Hardcore Vendor') {
                $cat = "Event / Rewards"; $det = "Hardcore League seasonal reward & challenge turn-in NPC (Mortality — does not buy or sell platinum items)."
            } elseif ($nm -match '(?i)Bundle Item Vendor') {
                $cat = "Event / Rewards"; $det = "Expansion Collector's / Ultimate Bundle item claim NPC (does not buy or sell items)."
            } elseif ($nm -match '(?i)Festival Organizer|Ice Skate|Ned Chilblain') {
                $cat = "Event / Rewards"; $det = "Seasonal Festival / Ice Games NPC (does not buy or sell regular items)."
            } elseif ($nm -match '(?i)Clarence Makegood|Griswold Tull|Terrale Alamir|Dinwyn Nutting') {
                $cat = "Collector"; $det = "House Cannith Challenge Barter Vendor — trades challenge ingredients (does not buy or sell platinum items)."
            } elseif ($nm -match '(?i)Annabelle d''Jorasco|Fingalar d''Phiarlan') {
                $cat = "Patron"; $det = "House Favor Buff NPC — grants temporary House buffs via dialogue (does not buy or sell items)."
            } elseif ($nm -match '(?i)Hireling') {
                $cat = "Hirelings"; $det = "Hireling Vendor — purchase hireling contracts."
            } elseif ($nm -match '(?i)Barkeep') {
                $cat = "Tavern"; $det = "Tavern Barkeep — sells tavern food/drink & buys junk loot."
            } else {
                $cat = "Shops"; $det = "Vendor / Shop — sell junk loot and buy supplies."
            }
        }
        elseif ($t -eq 0x00008000) {
            $cat = "Crafting"; $det = "Crafting Altar / Eldritch Device."
            if ($hubId -eq "The Twelve" -and $nm -eq "Crafting Devices") {
                if ([double]$p["v"] -lt 405) {
                    $nm = "Eldritch Crafting Device (Tower Courtyard)"
                    $det = "Eldritch Device / Altar near the Tower of the Twelve entrance."
                } else {
                    $nm = $twelveAltarNames[[Math]::Min(2, $twelveAltarIdx)]
                    $twelveAltarIdx++
                    $det = "The Twelve Shroud / Green Steel & Epic Crafting Altar by the lava pool."
                }
            }
        }
        elseif ($t -eq 0x00400000) { $cat = "Hirelings"; $det = "Hireling Vendor - purchase hireling contracts." }
        elseif ($t -eq 0x00004000 -and ($nm -match "Ryo Silverbrow|Mantakhan|Giles Goodman|Wash Pynoptis|Goldscuttle|Verisgante|Collector|Trader|Randall Lyric|Herb|Tangleroot|Tear of Dhakaan|Schism|Motes|Daily Challenge|Purple Dragon|Amaunator|Druid Trader|War Wizard|Villager Trader|Gudby|Mela")) {
            $cat = "Collector"
            $det = if ($nm -match "Ryo Silverbrow") { "Coin Lords Bag #2 NPC - trade Collapsed Portable Hole after talking to Montague Goudreau." } else { "Specialty Collectable / Turn-in NPC." }
        }
        if (-not $cat) { continue }
        $dedup = "$nm|$cat|$([int]([double]$p['u']/14))|$([int]([double]$p['v']/14))"
        if (-not $seen.Add($dedup)) { continue }
        $obj = [ordered]@{
            name = $nm; category = $cat; u = [Math]::Round([double]$p["u"], 1); v = [Math]::Round([double]$p["v"], 1); r = 10; detail = $det
        }
        if ($trCls) { $obj["trainer_Class"] = $trCls; $obj["class_Short"] = $trShort }
        [void]$pois.Add($obj)
    }
    # Add Jeanselme Brucetius (The Twelve Patron inside Tower of the Twelve, verified from client_gamelogic.dat)
    if ($hubId -eq "The Twelve") {
        $twr = Find-Pin $pins "Tower of the Twelve"
        if ($twr) {
            [void]$pois.Add([ordered]@{
                name = "Jeanselme Brucetius (The Twelve Patron)"
                category = "Patron"
                u = [Math]::Round([double]$twr["u"] + 8.0, 1)
                v = [Math]::Round([double]$twr["v"] - 6.0, 1)
                r = 10
                detail = "The Twelve Favor Patron (inside the Tower of the Twelve) - Large Ingredients Bag at 100 favor."
            })
        }
    }
    return $pois
}

function Build-Quests($pins, $questMapList) {
    $out = New-Object System.Collections.ArrayList
    foreach ($qm in $questMapList) {
        $p = Find-Pin $pins $qm.pin $qm.kind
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

function Resolve-Portals($hubBaked, $hubCal, $hubPins, $locDefs) {
    $list = New-Object System.Collections.ArrayList
    foreach ($d in $locDefs) {
        $arrOnly = [bool]($d.ContainsKey("arrival_Only") -and $d["arrival_Only"])
        $lp = if ($d.loc) { Find-LocPortal $hubCal $d.loc } else { $null }
        $pp = if ($d.pin) { Find-Pin $hubPins $d.pin } else { $null }
        if ($d.ContainsKey("u") -and $d.ContainsKey("v") -and -not $pp -and -not $lp) {
            [void]$list.Add((Make-Portal $d.k $d.l $d.kind $d.u $d.v $d.u $d.v $d.oz $arrOnly))
        } elseif ($pp -and $d.pin -ne "Port Agent" -and (-not $d.ContainsKey("preferLoc") -or -not $d.preferLoc)) {
            [void]$list.Add((Make-Portal $d.k $d.l $d.kind $pp["u"] $pp["v"] $pp["disp_U"] $pp["disp_V"] $pp["oz"] $arrOnly))
        } elseif ($lp) {
            $uv = World-To-UV $hubBaked ([double]$lp["mx"]) ([double]$lp["my"])
            $du = if ($pp) { $pp["disp_U"] } else { $uv.u }
            $dv = if ($pp) { $pp["disp_V"] } else { $uv.v }
            [void]$list.Add((Make-Portal $d.k $d.l $d.kind $uv.u $uv.v $du $dv $lp["oz"] $arrOnly))
        } elseif ($pp) {
            [void]$list.Add((Make-Portal $d.k $d.l $d.kind $pp["u"] $pp["v"] $pp["disp_U"] $pp["disp_V"] $pp["oz"] $arrOnly))
        }
    }
    return $list
}

function Make-HubPayload($id, $label, $img, $orthoImg, $defArrival, $hubBaked, $portals, $pois, $quests) {
    # Compute 3D calibrated door_Min (run time from default arrival portal to each quest door)
    $arrP = $null
    foreach ($pr in $portals) { if ($pr["key"] -eq $defArrival) { $arrP = $pr; break } }
    if (-not $arrP -and $portals.Count -gt 0) { $arrP = $portals[0] }
    $cal = $hubBaked["calibration"]
    $ax = [Math]::Abs([double]$cal["ax"]); $ay = [Math]::Abs([double]$cal["ay"])
    if ($arrP) {
        foreach ($q in $quests) {
            $dx = ([double]$q["u"] - [double]$arrP["u"]) * $ax
            $dy = ([double]$q["v"] - [double]$arrP["v"]) * $ay
            $distM = [Math]::Sqrt($dx * $dx + $dy * $dy) * 1.22
            # 7.2 m/s typical buffed/mounted urban run speed + 3s entry click -> minutes
            $q["door_Min"] = [Math]::Round([Math]::Max(0.05, ($distM / 7.2 + 3.0) / 60.0), 2)
        }
    }
    return [ordered]@{
        id = $id; label = $label; image = $img; ortho_Image = $orthoImg;
        width = [int]$hubBaked["width"]; height = [int]$hubBaked["height"]; crop_X = [int]$hubBaked["crop_X"]; crop_Y = 0;
        calibration = $hubBaked["calibration"];
        z_Range_Label = ("{0:F0}-{1:F0}m" -f $hubBaked["stats"]["zMin"], $hubBaked["stats"]["zMax"]);
        attribution = "Map render (c) Standing Stone Games - 3D Orthographic Render, NavGrid & Pins from local .dat";
        default_Arrival = $defArrival;
        portals = $portals;
        pois = $pois;
        quests = $quests;
        navGrid = $hubBaked["navGrid"]
    }
}

$hubPayloads = [ordered]@{}

# --- 1. Marketplace (Upgrade existing curated Marketplace with true 3D NavGrid!) ---
$mktB = $baked["Marketplace"]
$hubPayloads["Marketplace_NavGrid_Patch"] = [ordered]@{
    navGrid = $mktB["navGrid"]
    z_Range_Label = ("{0:F0}-{1:F0}m" -f $mktB["stats"]["zMin"], $mktB["stats"]["zMax"])
}

# --- 2. Harbor ---
$hrbB = $baked["Harbor"]; $hrbC = $calByHub["Harbor"]; $hrbPins = $hrbB["pins"]
$hrbPortals = Resolve-Portals $hrbB $hrbC $hrbPins @(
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
    @{ k="Gatekeeper's Grove"; l="Gatekeeper's Grove";  kind="hub";        loc="Gatekeeper's Grove";   pin="The Gatekeepers' Grove" },
    @{ k="Isle of Dread";      l="Isle of Dread";       kind="hub";        loc="Isle of Dread (Entrance)"; pin="Isle of Dread" },
    @{ k="Sharn";              l="Sharn";               kind="hub";        loc="Sharn";                pin="Passage to Sharn" }
)
$hrbQuests = Build-Quests $hrbPins @(
    @{ quest="Arachnophobia";               pin="Jorn Family Crypt";            kind="door" },
    @{ quest="Bringing the Light";          pin="Gamblers' Den";                kind="door" },
    @{ quest="Durk's Got A Secret";         pin="Den of the Kobold Brothers";   kind="door" },
    @{ quest="Garrison's Missing Pack";     pin="The Scavenger's Warren";       kind="door" },
    @{ quest="Grim and Barett";             pin="Gatekeepers' Hostel";          kind="door" },
    @{ quest="Haverdasher";                 pin="Eyegouger's Basement";         kind="door" },
    @{ quest="Hiding in Plain Sight";       pin="Cartamon's Shipping Warehouse";kind="door" },
    @{ quest="Housekeeping";                pin="Hut from Beyond";              kind="door" },
    @{ quest="Protect Baudry's Interests";  pin="Cartamon's Shipping Warehouse";kind="door" },
    @{ quest="Retrieve the Stolen Goods";   pin="Hazadill's Shipping Warehouse";kind="door" },
    @{ quest="Stop Hazadill's Shipment";    pin="Hazadill's Shipping Warehouse";kind="door" },
    @{ quest="Recovering the Lost Tome";    pin="Fallowcrest Library";          kind="door" },
    @{ quest="Stealthy Repossession";       pin="Cultists' Shrine";             kind="door" },
    @{ quest="The Kobolds' New Ringleader"; pin="Bonebite Hideout";             kind="door" },
    @{ quest="The Miller's Debt";           pin="Miller Tarrigan's House";      kind="door" },
    @{ quest="The Smuggler's Warehouse";    pin="Smuggler's Warehouse";         kind="door" },
    @{ quest="Walk the Butcher's Path";     pin="The Butcher's Path";           kind="door" },
    @{ quest="Information is Key";          pin="Osgood's Basement";            kind="door" },
    @{ quest="Home Sweet Sewer";            pin="Scrag's Sewer";                kind="door" },
    @{ quest="Kobold Assault";              pin="Guard Crichton";               kind="npc"  },
    @{ quest="Sleeping with the Fishes";    pin="Aramond d'Lyrandar";           kind="npc"  },
    @{ quest="An Explosive Situation";      pin="Sharpwood's Warehouse";        kind="door" },
    @{ quest="Irestone Inlet";              pin="Niles Cage";                   kind="npc"  },
    @{ quest="Invaders!";                   pin="Waterworks - Side Entrance";   kind="door" },
    @{ quest="Dinosaur Crisis";             pin="Regina Vencyl";                kind="npc"  },
    @{ quest="Fear Factory";                pin="Blode's Curio Shop";           kind="door" },
    @{ quest="In The Flesh";                pin="Harborview Lofts";             kind="door" },
    @{ quest="Lost at Sea";                 pin="Issabet Tremont";              kind="npc"  },
    @{ quest="Missing";                     pin="The Saltire District";         kind="door" },
    @{ quest="Sinister Storage";            pin="Creative Objects Storage";     kind="door" },
    @{ quest="Servants of the Overlord";    pin="Felnis";                       kind="npc"  },
    @{ quest="The Lords of Dust";           pin="Cultist Base";                 kind="door" },
    @{ quest="The Spinner of Shadows";      pin="Orrex";                        kind="npc"  },
    @{ quest="Good Intentions";             pin="Orben Romblemore";             kind="npc"  }
)
$hubPayloads["Harbor"] = Make-HubPayload "Harbor" "The Harbor" "Images/Maps/harbor_3d_ortho.jpg" "Images/Maps/harbor_3d_ortho.jpg" "__Teleport__" $hrbB $hrbPortals (Build-POIs $hrbPins "Harbor") $hrbQuests

# --- 3. House Jorasco ---
$jorB = $baked["House Jorasco"]; $jorC = $calByHub["House Jorasco"]; $jorPins = $jorB["pins"]
$jorPortals = Resolve-Portals $jorB $jorC $jorPins @(
    @{ k="__Teleporter__";    l="Stormreach Teleporter";  kind="teleporter"; loc="Stormreach Teleporter"; pin=$null },
    @{ k="__Guild_Airship__"; l="Airship Tower";          kind="airship";    loc="Airship Tower";         pin="Airship Access" },
    @{ k="Marketplace";       l="Marketplace";            kind="hub";        loc="Marketplace";           pin=$null },
    @{ k="Barovia";           l="Mists of Ravenloft";     kind="hub";        loc=$null;                   pin="Mists of Ravenloft" },
    @{ k="Lamordia";          l="The Chill of Ravenloft"; kind="hub";        loc=$null;                   pin="The Chill of Ravenloft" }
)
$jorQuests = Build-Quests $jorPins @(
    @{ quest="Haunted Library";          pin="Haunted Library";                        kind="door" },
    @{ quest="Mirra's Sleepless Nights"; pin="Parthilcar Tower Crypt";                 kind="door" },
    @{ quest="The Enemy Within";         pin="Parthilcar Tower Crypt";                 kind="door" },
    @{ quest="The Graverobber";          pin="The Lightfoot Residence";                kind="door" },
    @{ quest="Dead Predators";           pin="The Dead Halls";                         kind="door" },
    @{ quest="Dreams of Insanity";       pin="Gate of Nightmares - Pool of Reflection";kind="door" },
    @{ quest="Redwillow's Ruins";        pin="Redwillow's Ruins";                      kind="door" },
    @{ quest="Body and Mind";            pin="Body and Mind";                          kind="door" },
    @{ quest="Into the Mists";           pin="Mists of Ravenloft";                     kind="door" },
    @{ quest="The Xorian Cipher";        pin="The Xorian Cipher";                      kind="door" },
    @{ quest="The Path to Madness";      pin="The Xorian Cipher";                      kind="door" },
    @{ quest="Tempest's Spine";          pin="Tempest Spine";                          kind="raid_npc" },
    @{ quest="Legendary Tempest's Spine";pin="Legendary Tempest's Spine";              kind="raid_npc" },
    @{ quest="Night Falls on Stormreach";pin="Bril Norgate";                           kind="npc"  },
    @{ quest="Quarantine";               pin="Elsa d'Jorasco";                         kind="npc"  },
    @{ quest="The Age of Rage";          pin="Urqhart Steadfast";                      kind="npc"  },
    @{ quest="The Madness of Crowds";    pin="Dabny d'Jorasco";                        kind="npc"  },
    @{ quest="Toxic Treatment";          pin="D'naria L'roshal";                       kind="npc"  }
)
$hubPayloads["House Jorasco"] = Make-HubPayload "House Jorasco" "House Jorasco" "Images/Maps/house_jorasco_3d_ortho.jpg" "Images/Maps/house_jorasco_3d_ortho.jpg" "__Teleporter__" $jorB $jorPortals (Build-POIs $jorPins "House Jorasco") $jorQuests

# --- 4. The Twelve ---
$twlB = $baked["The Twelve"]; $twlC = $calByHub["The Twelve"]; $twlPins = $twlB["pins"]
$twlPortals = Resolve-Portals $twlB $twlC $twlPins @(
    @{ k="__Guild_Airship__";   l="Airship Access";          kind="airship";    loc=$null;                 pin="Airship Access" },
    @{ k="Marketplace";         l="Marketplace";             kind="hub";        loc="Marketplace";         pin="Stormreach Market" },
    @{ k="Lordsmarch Plaza";    l="Lordsmarch Plaza";        kind="hub";        loc="Lordsmarch Plaza";    pin="Lordsmarch Plaza" },
    @{ k="Tower of the Twelve"; l="Tower of the Twelve";     kind="hub";        loc="Tower of the Twelve"; pin=$null },
    @{ k="Hall of Heroes";      l="Hall of Heroes - Eberron";kind="hub";        loc=$null;                 pin="Hall of Heroes - Eberron" },
    @{ k="Vale of Twilight";    l="Vale of Twilight";        kind="wilderness"; loc=$null;                 pin="Vale of Twilight" }
)
$twlQuests = Build-Quests $twlPins @(
    @{ quest="Acid Wit";               pin="Acid-Scar Caverns";       kind="door" },
    @{ quest="Subversion";             pin="Secure Storage Facility"; kind="door" },
    @{ quest="Mired in Kobolds";       pin="Smiley's Caravan";        kind="door" },
    @{ quest="Delirium";               pin="The Sleeping Spell Inn";  kind="door" },
    @{ quest="Acute Delirium";         pin="The Sleeping Spell Inn";  kind="door" },
    @{ quest="Terminal Delirium";      pin="The Sleeping Spell Inn";  kind="door" },
    @{ quest="Palace of Stone";        pin="Durk the Deranged";       kind="npc"  },
    @{ quest="Fashion Madness";        pin="Kier d'Phiarlan";         kind="npc"  },
    @{ quest="Diplomatic Impunity";    pin="The Skyfall Coast";       kind="door" },
    @{ quest="Another Man's Treasure"; pin="Bimbog Jabyt";            kind="npc"  },
    @{ quest="The Price of Freedom";   pin="Dorris";                  kind="npc"  },
    @{ quest="Kind of a Big Deal";     pin="Nymue Elethiel";          kind="npc"  },
    @{ quest="Memory Lapse";           pin="Tara Fenwyth";            kind="npc"  },
    @{ quest="The Lord of Eyes";       pin="Tower of the Twelve";     kind="door" },
    @{ quest="The Lord of Stone";      pin="Tower of the Twelve";     kind="door" }
)
$hubPayloads["The Twelve"] = Make-HubPayload "The Twelve" "The Twelve" "Images/Maps/the_twelve_3d_ortho.jpg" "Images/Maps/the_twelve_3d_ortho.jpg" "Marketplace" $twlB $twlPortals (Build-POIs $twlPins "The Twelve") $twlQuests

# --- 5. House Phiarlan ---
$phiB = $baked["House Phiarlan"]; $phiC = $calByHub["House Phiarlan"]; $phiPins = $phiB["pins"]
$phiPortals = Resolve-Portals $phiB $phiC $phiPins @(
    @{ k="__Teleporter__";    l="Stormreach Teleporter"; kind="teleporter"; loc="Stormreach Teleporter"; pin="Stormreach Teleporter" },
    @{ k="__Guild_Airship__"; l="Airship Tower";         kind="airship";    loc="Airship Tower";         pin="Airship Access" },
    @{ k="The Necropolis";    l="The Necropolis";        kind="hub";        loc="The Necropolis";        pin="Necropolis" },
    @{ k="Ruins of Threnal";  l="The Ruins of Threnal";  kind="wilderness"; loc=$null;                   pin="The Ruins of Threnal" },
    @{ k="Marketplace";       l="Marketplace";           kind="hub";        loc=$null;                   pin="Stormreach Market" },
    @{ k="Tangleroot Gorge";  l="Tangleroot Gorge";      kind="wilderness"; loc=$null;                   pin="Tangleroot Gorge" }
)
$phiQuests = Build-Quests $phiPins @(
    @{ quest="A Small Problem";           pin="Mammoth Valley";                        kind="door" },
    @{ quest="Anniversary Party";         pin="Phiarlan Chapterhouse - Illusionarium"; kind="door" },
    @{ quest="Caged Trolls";              pin="Caged Trolls";                          kind="door" },
    @{ quest="Desert Caravan";            pin="The Broken Highway";                    kind="door" },
    @{ quest="Faithful Departed";         pin="The Shrouded Vale";                     kind="door" },
    @{ quest="Gwylan's Stand";            pin="Coralay d'Phiarlan";                    kind="npc"  },
    @{ quest="Partycrashers";             pin="Phiarlan Chapterhouse";                 kind="door" },
    @{ quest="Purge the Heretics";        pin="Hidden Chapel";                         kind="door" },
    @{ quest="Rest for the Restless";     pin="Vault of the Restless";                 kind="door" },
    @{ quest="The Church and the Cult";   pin="Temple of Vol";                         kind="door" },
    @{ quest="The Snitch";                pin="Golden Wing Side Entrance";             kind="door" },
    @{ quest="The Spawn of Whisperdoom";  pin="Jungle Clearing";                       kind="door" },
    @{ quest="The Tear of Dhakaan";       pin="Arzag-Khor Sewers";                     kind="door" },
    @{ quest="Under the Big Top";         pin="The Traveling Troubadours";             kind="door" }
)
$hubPayloads["House Phiarlan"] = Make-HubPayload "House Phiarlan" "House Phiarlan" "Images/Maps/house_phiarlan_3d_ortho.jpg" "Images/Maps/house_phiarlan_3d_ortho.jpg" "__Teleporter__" $phiB $phiPortals (Build-POIs $phiPins "House Phiarlan") $phiQuests

# --- 6. House Deneith ---
$denB = $baked["House Deneith"]; $denC = $calByHub["House Deneith"]; $denPins = $denB["pins"]
$denPortals = Resolve-Portals $denB $denC $denPins @(
    @{ k="__Teleporter__";    l="Stormreach Teleporter"; kind="teleporter"; loc="Stormreach Teleporter"; pin=$null },
    @{ k="__Guild_Airship__"; l="Airship Tower";         kind="airship";    loc="Airship Tower";         pin="Airship Access" },
    @{ k="Marketplace";       l="Marketplace";           kind="hub";        loc="Marketplace";           pin=$null },
    @{ k="Sorrowdusk Isle";   l="Sorrowdusk Isle";       kind="wilderness"; loc=$null; pin="Tyn d'Deneith" },
    @{ k="Ataraxia's Haven";  l="Ataraxia's Haven";      kind="hub";        loc=$null; pin="Evi Joss" },
    @{ k="Searing Heights";   l="Searing Heights";       kind="wilderness"; loc=$null; pin=$null; u=460.0; v=154.0; oz=158.0 }
)
$denQuests = Build-Quests $denPins @(
    @{ quest="The Depths of Despair";  pin="Depths of Despair";    kind="door" },
    @{ quest="The Depths of Darkness"; pin="Depths of Darkness";   kind="door" },
    @{ quest="The Depths of Discord";  pin="Depths of Discord";    kind="door" },
    @{ quest="The Depths of Doom";     pin="Depths of Doom";       kind="door" },
    @{ quest="The Bounty Hunter";      pin="Anvilfire Inn";        kind="door" },
    @{ quest="Stormcleave Outpost";    pin="Anvilfire Inn";        kind="door" },
    @{ quest="Stromvauld's Mine";      pin="Anvilfire Inn";        kind="door" },
    @{ quest="The Pit";                pin="The Pit";              kind="door" },
    @{ quest="The Black Loch";         pin="Tyn d'Deneith";        kind="npc"  },
    @{ quest="The Tide Turns";         pin="Sentinels Tower";      kind="door" },
    @{ quest="Spies in the House";     pin="The Blood Road";       kind="door" },
    @{ quest="Storm the Beaches";      pin="Planning Headquarters";kind="door" }
)
$hubPayloads["House Deneith"] = Make-HubPayload "House Deneith" "House Deneith" "Images/Maps/house_deneith_3d_ortho.jpg" "Images/Maps/house_deneith_3d_ortho.jpg" "__Teleporter__" $denB $denPortals (Build-POIs $denPins "House Deneith") $denQuests

# --- 7. House Kundarak ---
$kndB = $baked["House Kundarak"]; $kndC = $calByHub["House Kundarak"]; $kndPins = $kndB["pins"]
$kndPortals = Resolve-Portals $kndB $kndC $kndPins @(
    @{ k="__Guild_Airship__";  l="Airship Tower";         kind="airship";    loc="Airship Tower";      pin="Airship Access" },
    @{ k="Marketplace";        l="Marketplace";           kind="hub";        loc="Marketplace";        pin="Stormreach Market" },
    @{ k="__Teleporter__";     l="Stormreach Teleporter"; kind="teleporter"; loc=$null;                pin="Stormreach Teleporter" },
    @{ k="Black Anvil Forest"; l="Black Anvil Forest";    kind="wilderness"; loc="Black Anvil Forest"; pin="Black Anvil Forest" },
    @{ k="The Red Fens";       l="The Red Fens";          kind="wilderness"; loc=$null;                pin="The Red Fens" },
    @{ k="Ataraxia's Haven";   l="Ataraxia's Haven";      kind="hub";        loc=$null;                pin="Port Agent" }
)
$kndQuests = Build-Quests $kndPins @(
    @{ quest="The Lair of Summoning";        pin="Lair of Summoning";        kind="door" },
    @{ quest="Ruined Halls";                 pin="Ruined Halls";             kind="door" },
    @{ quest="The Forgotten Caverns";        pin="Forgotten Caverns";        kind="door" },
    @{ quest="Haywire Foundry";              pin="Haywire Foundry";          kind="door" },
    @{ quest="The Chamber of Insanity";      pin="Chamber of Insanity";      kind="door" },
    @{ quest="Taming the Flames";            pin="Scorched Caverns";         kind="door" },
    @{ quest="Caverns of Korromar";          pin="Ulfgar d'Kundarak";        kind="npc"  },
    @{ quest="Tharashk Arena";               pin="Tharashk Arena";           kind="door" },
    @{ quest="The Prisoner";                 pin="Mistress Orphne's Haven";  kind="door" },
    @{ quest="Gateway to Khyber";            pin="Clipse";                   kind="npc"  },
    @{ quest="The Jungle of Khyber";         pin="Clipse";                   kind="npc"  },
    @{ quest="The Vault of Night";           pin="Vault of Night";           kind="raid_npc" },
    @{ quest="Plane of Night";               pin="Vault of Night";           kind="raid_npc" },
    @{ quest="Going Rogue";                  pin="Xeirdri the Gentle";       kind="npc"  },
    @{ quest="Wish Upon a Card";             pin="Irsed the Bright";         kind="npc"  },
    @{ quest="Burning Down the House";       pin="Runnei the Eager";         kind="npc"  },
    @{ quest="Thrall of Duty";               pin="Iornax the Tireless";      kind="npc"  },
    @{ quest="The Final Draw";               pin="Klurgo";                   kind="npc"  },
    @{ quest="Made to Order";                pin="Black Anvil Forest";       kind="door" },
    @{ quest="A Relic of a Sovereign Past";  pin="Black Anvil Forest";       kind="door" }
)
$hubPayloads["House Kundarak"] = Make-HubPayload "House Kundarak" "House Kundarak" "Images/Maps/house_kundarak_3d_ortho.jpg" "Images/Maps/house_kundarak_3d_ortho.jpg" "__Guild_Airship__" $kndB $kndPortals (Build-POIs $kndPins "House Kundarak") $kndQuests

# --- 8. House Cannith ---
$canB = $baked["House Cannith"]; $canC = $calByHub["House Cannith"]; $canPins = $canB["pins"]
$canPortals = Resolve-Portals $canB $canC $canPins @(
    @{ k="Marketplace";              l="The Marketplace";         kind="hub";        loc=$null; pin="The Marketplace" },
    @{ k="House Cannith Manufactury";l="Cannith Manufactury";     kind="wilderness"; loc=$null; pin="House Cannith Manufactury" },
    @{ k="__Teleporter__";           l="Stormreach Teleporter";   kind="teleporter"; loc=$null; pin=$null; u=356.0; v=255.0; oz=210.0 }
)
$canQuests = Build-Quests $canPins @(
    @{ quest="Schemes of the Enemy";      pin="Lena d'Cannith";                           kind="npc"  },
    @{ quest="Power Play";                pin="Harlan d'Cannith";                         kind="npc"  },
    @{ quest="Blown to Bits";             pin="Marcus d'Cannith";                         kind="npc"  },
    @{ quest="Brothers of the Forge";     pin="Talbron Tewn";                             kind="npc"  },
    @{ quest="Multitude of Menace";       pin="Magewright's Hall";                        kind="door" },
    @{ quest="The Lord Of Blades";        pin="Kenneth d'Cannith";                        kind="raid_npc" },
    @{ quest="Legendary Lord of Blades";  pin="Kenneth d'Cannith";                        kind="raid_npc" },
    @{ quest="The Master Artificer";      pin="Vesper d'Cannith";                         kind="raid_npc" },
    @{ quest="Legendary Master Artificer";pin="Vesper d'Cannith";                         kind="raid_npc" },
    @{ quest="Dr. Rushmore's Mansion: Behind the Door";       pin="Mansion: Behind the Door";                  kind="challenge" },
    @{ quest="Dr. Rushmore's Mansion: Moving Targets";        pin="Mansion: Moving Targets";                   kind="challenge" },
    @{ quest="Dr. Rushmore's Mansion: Moving Targets - EPIC"; pin="Mansion: Moving Targets - EPIC";            kind="challenge" },
    @{ quest="Dr. Rushmore's Mansion: Picture Portals";       pin="Mansion: Picture Portals";                  kind="challenge" },
    @{ quest="Dr. Rushmore's Mansion: Picture Portals - EPIC";pin="Mansion: Picture Portals - EPIC";           kind="challenge" },
    @{ quest="Extraplanar Palace: Buying Time";               pin="Extraplanar Mining: Buying Time";           kind="challenge" },
    @{ quest="Extraplanar Palace: Buying Time - EPIC";        pin="Extraplanar Mining: Buying Time - EPIC";    kind="challenge" },
    @{ quest="Extraplanar Palace: Labor Shortage";            pin="Extraplanar Mining: Labor Shortage";        kind="challenge" },
    @{ quest="Extraplanar Palace: Labor Shortage - EPIC";     pin="Extraplanar Mining: Labor Shortage - EPIC"; kind="challenge" },
    @{ quest="Extraplanar Palace: The Dragon's Hoard";        pin="Extraplanar Mining: The Dragon's Hoard";    kind="challenge" },
    @{ quest="Extraplanar Palace: The Dragon's Hoard - EPIC"; pin="Extraplanar Mining: The Dragon's Hoard - EPIC"; kind="challenge" },
    @{ quest="Kobold Island: Kobold Chaos";                   pin="Kobold Island: Kobold Chaos";               kind="challenge" },
    @{ quest="Kobold Island: Short Cuts";                     pin="Kobold Island: Short Cuts";                 kind="challenge" },
    @{ quest="Kobold Island: Short Cuts - EPIC";              pin="Kobold Island: Short Cuts - EPIC";          kind="challenge" },
    @{ quest="Kobold Island: The Disruptor";                  pin="Kobold Island: The Disruptor";              kind="challenge" },
    @{ quest="Kobold Island: The Disruptor - EPIC";           pin="Kobold Island: The Disruptor - EPIC";       kind="challenge" },
    @{ quest="Lava Caves: Circles of Power";                  pin="Lava Caves: Circles of Power";              kind="challenge" },
    @{ quest="Lava Caves: Colossal Crystals";                 pin="Lava Caves: Colossal Crystals";             kind="challenge" },
    @{ quest="Lava Caves: Colossal Crystals - EPIC";          pin="Lava Caves: Colossal Crystals - EPIC";      kind="challenge" },
    @{ quest="Lava Caves: Time is Money";                     pin="Lava Caves: Time is Money";                 kind="challenge" },
    @{ quest="Lava Caves: Time is Money - EPIC";              pin="Lava Caves: Time is Money - EPIC";          kind="challenge" }
)
$hubPayloads["House Cannith"] = Make-HubPayload "House Cannith" "House Cannith" "Images/Maps/house_cannith_3d_ortho.jpg" "Images/Maps/house_cannith_3d_ortho.jpg" "Marketplace" $canB $canPortals (Build-POIs $canPins "House Cannith") $canQuests

# --- 9. Korthos (Korthos Village) ---
$korB = $baked["Korthos"]; $korC = $calByHub["Korthos"]; $korPins = $korB["pins"]
$korPortals = Resolve-Portals $korB $korC $korPins @(
    @{ k="Harbor";         l="Stormreach Harbor (Ship)"; kind="hub";        loc=$null; pin="Stormreach" },
    @{ k="Korthos Island"; l="Korthos Island (Wilderness)"; kind="wilderness"; loc=$null; pin="Korthos Island" }
)
$korQuests = Build-Quests $korPins @(
    @{ quest="Heyton's Rest";           pin="Heyton Family Crypt"; kind="door" },
    @{ quest="The Storehouse's Secret"; pin="Village Storehouse";  kind="door" },
    @{ quest="The Collaborator";        pin="Wavecrest Tavern";    kind="door" },
    @{ quest="The Cannith Crystal";     pin="Korthos Hall";        kind="door" },
    @{ quest="Stopping the Sahuagin";   pin="Wavecrest Tavern";    kind="npc"  },
    @{ quest="Necromancer's Doom";      pin="Handsome Wilm";       kind="npc"  },
    @{ quest="Sacrifices";              pin="Viggie Storr";        kind="npc"  },
    @{ quest="Redemption";              pin="Ursa Jernsvard";      kind="npc"  },
    @{ quest="Misery's Peak";           pin="Rinar d'Thuranni";    kind="npc"  }
)
$hubPayloads["Korthos"] = Make-HubPayload "Korthos" "Korthos Village" "Images/Maps/korthos_village_3d_ortho.jpg" "Images/Maps/korthos_village_3d_ortho.jpg" "Harbor" $korB $korPortals (Build-POIs $korPins "Korthos") $korQuests

# --- 10. Lordsmarch Plaza ---
$lmpB = $baked["Lordsmarch Plaza"]; $lmpC = $calByHub["Lordsmarch Plaza"]; $lmpPins = $lmpB["pins"]
$lmpPortals = Resolve-Portals $lmpB $lmpC $lmpPins @(
    @{ k="Marketplace";      l="The Marketplace";   kind="hub"; loc="Marketplace"; pin="The Marketplace" },
    @{ k="Harbor";           l="The Harbor";        kind="hub"; loc="Harbor";      pin="The Harbor" },
    @{ k="The Twelve";       l="The Twelve";        kind="hub"; loc="The Twelve";  pin="The Twelve" },
    @{ k="Lordsmarch Palace";l="Lordsmarch Palace"; kind="hub"; loc=$null;         pin="Lordsmarch Palace" }
)
$lmpQuests = Build-Quests $lmpPins @(
    @{ quest="Assault on Summerfield"; pin="Summerfield District";      kind="door" },
    @{ quest="Siegebreaker";           pin="Temple Ruins";              kind="door" },
    @{ quest="Fashion Madness";        pin="Fashion Show Staging Area"; kind="door" },
    @{ quest="Blockade Buster";        pin="Lordsmarch Palace";         kind="npc"  },
    @{ quest="Undermine";              pin="Lordsmarch Palace";         kind="npc"  },
    @{ quest="Eye Know Whodunnit";     pin="Alban Kimble";              kind="npc"  },
    @{ quest="Diplomatic Impunity";    pin="Naleen Lassite";            kind="npc"  },
    @{ quest="Frame Work";             pin="Gavin Northus";             kind="npc"  },
    @{ quest="Eyes of Stone";          pin="Tollis Kalmor";             kind="npc"  },
    @{ quest="An Element of Chaos";    pin="Thaddeus Donbury";          kind="npc"  },
    @{ quest="Seizing the Dawn";       pin="Falin d'Phiarlan";          kind="npc"  },
    @{ quest="Beautiful Nightmares";   pin="Electa Poole";              kind="npc"  }
)
$hubPayloads["Lordsmarch Plaza"] = Make-HubPayload "Lordsmarch Plaza" "Lordsmarch Plaza" "Images/Maps/lordsmarch_3d_ortho.jpg" "Images/Maps/lordsmarch_3d_ortho.jpg" "Marketplace" $lmpB $lmpPortals (Build-POIs $lmpPins "Lordsmarch Plaza") $lmpQuests

# --- 11. Gatekeeper's Grove ---
$gkgB = $baked["Gatekeeper's Grove"]; $gkgC = $calByHub["Gatekeeper's Grove"]; $gkgPins = $gkgB["pins"]
$gkgPortals = Resolve-Portals $gkgB $gkgC $gkgPins @(
    @{ k="__Teleport__";             l="Teleport Spawn (1-way)"; kind="teleport";   loc="Teleport Spawn";        pin=$null; arrival_Only=$true },
    @{ k="__Teleporter__";           l="Stormreach Teleporter";  kind="teleporter"; loc="Stormreach Teleporter"; pin=$null },
    @{ k="__Guild_Airship__";        l="Airship Access";         kind="airship";    loc=$null;                   pin="Airship Access" },
    @{ k="Harbor";                   l="The Harbor";             kind="hub";        loc="Harbor";                pin="The Harbor" },
    @{ k="The Twelve";               l="The Twelve";             kind="hub";        loc=$null;                   pin="The Twelve" },
    @{ k="Temple of Elemental Evil"; l="Temple of Elemental Evil";kind="wilderness";loc=$null;                   pin="Temple of Elemental Evil" },
    @{ k="Keep on the Borderlands";  l="Keep on the Borderlands";kind="hub";        loc=$null;                   pin="The Keep on the Borderlands" },
    @{ k="Saltmarsh";                l="Saltmarsh";              kind="hub";        loc=$null;                   pin="Saltmarsh" },
    @{ k="Eveningstar";              l="Eveningstar";            kind="hub";        loc=$null;                   pin="Eveningstar" },
    @{ k="Wheloon";                  l="Wheloon Docks";          kind="hub";        loc="Wheloon Docks";         pin="Wheloon Docks" },
    @{ k="Shavarath (Amrath)";       l="To Shavarath";           kind="hub";        loc=$null;                   pin="To Shavarath" }
)
$gkgQuests = Build-Quests $gkgPins @(
    @{ quest="White Plume Mountain";                  pin="Beneath White Plume Mountain"; kind="door" },
    @{ quest="Slave Pits of the Undercity";           pin="Against the Slave Lords";      kind="door" },
    @{ quest="Secret of the Slavers' Stockade";       pin="Against the Slave Lords";      kind="door" },
    @{ quest="Assault on the Aerie of the Slave Lords";pin="Against the Slave Lords";     kind="door" },
    @{ quest="Tavern Brawl";                          pin="Orinus Arundul";               kind="npc"  }
)
$hubPayloads["Gatekeeper's Grove"] = Make-HubPayload "Gatekeeper's Grove" "Gatekeeper's Grove" "Images/Maps/gatekeepers_grove_3d_ortho.jpg" "Images/Maps/gatekeepers_grove_3d_ortho.jpg" "__Teleporter__" $gkgB $gkgPortals (Build-POIs $gkgPins "Gatekeeper's Grove") $gkgQuests

# --- 12. Sharn (Clifftop Tower District) ---
$shnB = $baked["Sharn"]; $shnC = $calByHub["Sharn"]; $shnPins = $shnB["pins"]
$shnPortals = Resolve-Portals $shnB $shnC $shnPins @(
    @{ k="__Teleport__";          l="Teleport (Clifftop District)";      kind="teleport"; loc="Teleport Spawn (Clifftop District)";      pin=$null },
    @{ k="__Teleport_Alt__";      l="Teleport (Drunken Dragon Tavern)";  kind="teleport"; loc="Teleport Spawn (Drunken Dragon Tavern)";  pin=$null },
    @{ k="__Guild_Airship__";     l="Airship Tower";                     kind="airship";  loc="Airship Tower (Entrance)";                pin="Airship Access" },
    @{ k="The Cogs";              l="The Cogs";                          kind="hub";      loc="The Cogs";                                pin="The Cogs" },
    @{ k="Morgrave University";   l="To Morgrave University";            kind="hub";      loc="Morgrave University";                     pin="To Morgrave University" },
    @{ k="Sharn Cliffside Docks"; l="Sharn Cliffside Docks";             kind="hub";      loc=$null;                                     pin="Sharn - Cliffside Docks District" },
    @{ k="Harbor";                l="Passage to Harbor";                 kind="hub";      loc="Harbor";                                  pin=$null }
)
$shnQuests = Build-Quests $shnPins @(
    @{ quest="A Sharn Welcome";                pin="Anton Westmore";    kind="npc" },
    @{ quest="Red Rain";                       pin="Zeleth Crowspire";  kind="npc" },
    @{ quest="Best Laid Plans";                pin="Vyn Erathal";       kind="npc" },
    @{ quest="The Same Old Song";              pin="Savia Potellas";    kind="npc" },
    @{ quest="Just Business";                  pin="Edwin Tremont";     kind="npc" },
    @{ quest="No Refunds";                     pin="Celwyn Ulth";       kind="npc" },
    @{ quest="House of Pain";                  pin="Muldan Heartsun";   kind="npc" },
    @{ quest="Reach for the Sky";              pin="Jix Boromar";       kind="npc" },
    @{ quest="Blown Deadline";                 pin="Dunwich Mornathan"; kind="npc" },
    @{ quest="Kill Ten Rats";                  pin="Frelda Brumlyn";    kind="npc" },
    @{ quest="Horde of the Illithid Controller";pin="Tassinith";        kind="npc" },
    @{ quest="Astral Ambush";                  pin="Viryn Starglen";    kind="npc" },
    @{ quest="Pilgrims' Peril";                pin="Rular Brigmore";    kind="npc" },
    @{ quest="Stolen Power";                   pin="Carronade";         kind="npc" }
)
$hubPayloads["Sharn"] = Make-HubPayload "Sharn" "Sharn (Clifftop)" "Images/Maps/sharn_3d_ortho.jpg" "Images/Maps/sharn_3d_ortho.jpg" "__Teleport__" $shnB $shnPortals (Build-POIs $shnPins "Sharn") $shnQuests

# --- 13. Eveningstar ---
$estB = $baked["Eveningstar"]; $estC = $calByHub["Eveningstar"]; $estPins = $estB["pins"]
$estPortals = Resolve-Portals $estB $estC $estPins @(
    @{ k="__Teleport__";       l="Key to Eveningstar Spawn";   kind="teleport";   loc="Teleport Spawn";     pin=$null },
    @{ k="Hall of Heroes (FR)";l="Hall of Heroes (FR)";        kind="hub";        loc="Hall of Heroes";     pin=$null },
    @{ k="Eveningstar Cavern"; l="Eveningstar Cavern";         kind="hub";        loc="Eveningstar Cavern"; pin=$null },
    @{ k="King's Forest";      l="The King's Forest";          kind="wilderness"; loc="King's Forest";      pin="The King's Forest" },
    @{ k="The High Road";      l="The High Road";              kind="wilderness"; loc="The High Road";      pin="The High Road" },
    @{ k="Wheloon";            l="Wheloon Docks";              kind="hub";        loc="Wheloon";            pin="Wheloon Docks" },
    @{ k="Storm Horns";        l="The Storm Horns";            kind="wilderness"; loc="Storm Horns";        pin="The Storm Horns" },
    @{ k="Tethyamar";          l="Tethyamar Mining Outpost";   kind="hub";        loc="Tethyamar";          pin="Tethyamar Mining Outpost" },
    @{ k="Thunderholme";       l="The Thunder Peaks";          kind="wilderness"; loc="Thunderholme";       pin="The Thunder Peaks" },
    @{ k="Myth Drannor";       l="To the Ruins of Myth Drannor";kind="hub";       loc="Myth Drannor";       pin="To the Ruins of Myth Drannor" },
    @{ k="Barovia";            l="Mists of Ravenloft";         kind="hub";        loc=$null;                pin="Mists of Ravenloft" },
    @{ k="Lamordia";           l="The Chill of Ravenloft";     kind="hub";        loc=$null;                pin="The Chill of Ravenloft" }
)
$estQuests = Build-Quests $estPins @(
    @{ quest="The Haunted Halls of Eveningstar"; pin="The Haunted Halls of Eveningstar"; kind="door" },
    @{ quest="The Battle for Eveningstar";       pin="Garwyn Thane";                     kind="npc"  },
    @{ quest="Murder By Night";                  pin="Eveningstar War Hospital";         kind="door" },
    @{ quest="The Riddle";                       pin="Dank Cave";                        kind="door" },
    @{ quest="Don't Drink the Water";            pin="The Eveningstar Well";             kind="door" },
    @{ quest="Thorn and Paw";                    pin="Thorngap";                         kind="door" },
    @{ quest="Outbreak";                         pin="Eveningstar War Hospital";         kind="door" },
    @{ quest="Overgrowth";                       pin="Uthe Lodge";                       kind="door" },
    @{ quest="The Druid's Curse";                pin="Tarim Inavule";                    kind="npc"  },
    @{ quest="Detour";                           pin="Tibalt Dormen";                    kind="npc"  },
    @{ quest="Rest Stop";                        pin="Freda Gambosi";                    kind="npc"  },
    @{ quest="Lost in the Swamp";                pin="Eradin Krall";                     kind="npc"  },
    @{ quest="A Stay at the Inn";                pin="Kordo Sweetspire";                 kind="npc"  },
    @{ quest="The End of the Road";              pin="Olyn Araphyr";                     kind="npc"  },
    @{ quest="A Study in Sable";                 pin="Winne Harker";                     kind="npc"  },
    @{ quest="Escape Plan";                      pin="Barthold Moncrief";                kind="npc"  },
    @{ quest="Search and Rescue";                pin="Stonelands Crevasse";              kind="door" },
    @{ quest="Mask of Deception";                pin="Hamish Graymoor";                  kind="npc"  },
    @{ quest="Disciples of Shar";                pin="Abella Toth";                      kind="npc"  },
    @{ quest="Toil and Trouble";                 pin="Jarra Morand";                     kind="npc"  },
    @{ quest="Dryad Grove: Defenseless";         pin="Dryad Grove: Defenseless";         kind="challenge" },
    @{ quest="Dryad Grove: The Great Tree";      pin="Dryad Grove: The Great Tree";      kind="challenge" },
    @{ quest="Ruined Keep: The Daybreak Ritual"; pin="Ruined Keep: The Daybreak Ritual"; kind="challenge" },
    @{ quest="Ruined Keep: The Sunset Ritual";   pin="Ruined Keep: The Sunset Ritual";   kind="challenge" },
    @{ quest="Into the Mists";                   pin="Mists of Ravenloft";               kind="door" }
)
$hubPayloads["Eveningstar"] = Make-HubPayload "Eveningstar" "Eveningstar" "Images/Maps/eveningstar_3d_ortho.jpg" "Images/Maps/eveningstar_3d_ortho.jpg" "__Teleport__" $estB $estPortals (Build-POIs $estPins "Eveningstar") $estQuests

# Serialize cleanly into JavaScript/hub_Maps_3D_Data.js (UTF-8 no BOM!)
$jsLines = New-Object System.Text.StringBuilder
[void]$jsLines.AppendLine("/* Auto-generated 3D .dat NavGrids & Calibrated Hub Pin Data (Scripts/bake_3d_hub_navgrids.ps1 + Scripts/build_hub_maps_3d_js.ps1) */")
[void]$jsLines.AppendLine("/* Pure abstract navigation geometry & coordinate metadata - zero proprietary binary assets. */")
[void]$jsLines.AppendLine("(function()")
[void]$jsLines.AppendLine("{")
[void]$jsLines.AppendLine("	if(typeof DDO_HUB_MAP_DATA === ""undefined"") { return; }")
$mktJson = ($hubPayloads["Marketplace_NavGrid_Patch"] | ConvertTo-Json -Depth 12 -Compress)
[void]$jsLines.AppendLine("	const _mkt_3D = " + $mktJson + ";")
[void]$jsLines.AppendLine("	if(DDO_HUB_MAP_DATA[""Marketplace""]) { DDO_HUB_MAP_DATA[""Marketplace""].navGrid = _mkt_3D.navGrid; DDO_HUB_MAP_DATA[""Marketplace""].z_Range_Label = _mkt_3D.z_Range_Label; }")

$exportKeys = @(
    "Harbor", "House Jorasco", "The Twelve",
    "House Phiarlan", "House Deneith", "House Kundarak", "House Cannith",
    "Korthos", "Lordsmarch Plaza", "Gatekeeper's Grove", "Sharn", "Eveningstar"
)
foreach ($hKey in $exportKeys) {
    $hJson = ($hubPayloads[$hKey] | ConvertTo-Json -Depth 12 -Compress)
    $escKey = $hKey.Replace("\", "\\").Replace("""", "\""")
    [void]$jsLines.AppendLine("	DDO_HUB_MAP_DATA[""" + $escKey + """] = " + $hJson + ";")
}
[void]$jsLines.AppendLine("})();")

[System.IO.File]::WriteAllText($OutJs, $jsLines.ToString(), (New-Object System.Text.UTF8Encoding($false)))
$kb = [Math]::Round((Get-Item $OutJs).Length / 1024.0, 1)
Write-Host ("Generated {0} ({1} KB) across 13 live 3D hubs:" -f $OutJs, $kb)
foreach ($hKey in $exportKeys) {
    $hp = $hubPayloads[$hKey]
    Write-Host ("  - {0,-20}: {1,2} quests | {2,2} portals | {3,2} POIs | z={4}" -f $hKey, $hp.quests.Count, $hp.portals.Count, $hp.pois.Count, $hp.z_Range_Label)
}
