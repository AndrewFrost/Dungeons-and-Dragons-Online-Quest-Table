$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$ddo  = "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online"

Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 67108864

# Load canonical quest names from JSON_Table.js
$jtTxt = [IO.File]::ReadAllText((Join-Path $root "JavaScript\JSON_Table.js"), [Text.Encoding]::UTF8)
$jtM = [regex]::Match($jtTxt, 'table_Body_Array\s*=\s*(\[[\s\S]*?\]);')
$jtRows = $ser.DeserializeObject($jtM.Groups[1].Value)
$jtNames = New-Object System.Collections.ArrayList
$seenJt = New-Object 'System.Collections.Generic.HashSet[string]'
foreach ($r in $jtRows) {
    $qn = [string]$r["adventure_Name"]
    if ($seenJt.Add($qn)) { [void]$jtNames.Add($qn) }
}
$tmpJt = Join-Path $env:TEMP "ddo_fix_jt_names.json"
[IO.File]::WriteAllText($tmpJt, ($jtNames | ConvertTo-Json -Compress), [Text.Encoding]::UTF8)

# Compile C# .dat door extractor
$decSrc = [IO.File]::ReadAllText((Join-Path $root "Scripts\ddo_dat_decoder.ps1"), [Text.Encoding]::UTF8)
$cs0 = $decSrc.IndexOf("using System;")
$cs1 = $decSrc.IndexOf("'@", $cs0)
$coreCs = $decSrc.Substring($cs0, $cs1 - $cs0)

$cs = "using System.Web.Script.Serialization;`nusing System.Text.RegularExpressions;`n" + $coreCs + @"
public class AuthoritativeDoorExtractor {
    static uint To70(uint did) { return (did & 0x00FFFFFFu) | 0x70000000u; }
    static string Norm(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        var sb = new StringBuilder(); bool prevSp = false;
        foreach (char c in s.ToLowerInvariant()) {
            if (c == '\'' || c == '\u2019' || c == '\u0060') continue;
            if (char.IsLetterOrDigit(c)) { sb.Append(c); prevSp = false; }
            else if (!prevSp && sb.Length > 0) { sb.Append(' '); prevSp = true; }
        }
        return sb.ToString().Trim();
    }

    public static string ExtractDoorsJson(string ddoDir, string jtNamesPath) {
        var ser = new JavaScriptSerializer(); ser.MaxJsonLength = 67108864;
        var namesRaw = (object[])ser.DeserializeObject(File.ReadAllText(jtNamesPath));
        var jtByNorm = new Dictionary<string, string>();
        foreach (object o in namesRaw) {
            string qn = (string)o;
            string nk = Norm(qn);
            if (!jtByNorm.ContainsKey(nk)) jtByNorm[nk] = qn;
        }

        var eng = DdoDatEngine.Open(ddoDir, false);
        using (var gfs = File.Open(eng.GameLogic.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var efs = File.Open(eng.LocalEnglish.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            var nameBy70 = new Dictionary<uint, string>();
            var areaNameBy70 = new Dictionary<uint, string>();
            var tpQuestsByObj70 = new Dictionary<uint, List<uint>>();
            var sqToDqList = new Dictionary<uint, List<uint>>();
            var isRaidBy70 = new HashSet<uint>();

            foreach (var kv in eng.GameLogic.ByDid) {
                if ((kv.Key >> 24) != 0x79) continue;
                byte[] b = eng.GameLogic.ReadDid(gfs, kv.Key);
                if (b == null || b.Length < 12) continue;
                var props = eng.DecodePropertyBag(b, 4, efs);
                uint w70 = To70(kv.Key);
                string nm = "", qnm = "", anm = "";
                bool isRaid = false;
                var tpQs = new List<uint>(); var chDqs = new List<uint>();
                foreach (var p in props) {
                    if (p.Key == "Name") { if (nm == "") nm = p.Value.Trim('"'); }
                    else if (p.Key == "Quest_Name") qnm = p.Value.Trim('"');
                    else if (p.Key == "Area_Name") anm = p.Value.Trim('"');
                    else if (p.Key == "Quest_IsRaid" && p.Value == "true") isRaid = true;
                    else if (p.Key == "Teleport_QuestList" || p.Key == "Teleport_DefaultQuest" || p.Key == "Teleport_Quest") {
                        foreach (Match m in Regex.Matches(p.Value, @"0x70[0-9A-Fa-f]{6}")) {
                            uint qd = Convert.ToUInt32(m.Value.Substring(2), 16);
                            if (!tpQs.Contains(qd)) tpQs.Add(qd);
                        }
                    }
                    else if (p.Key.StartsWith("Quest_Chapter_")) {
                        foreach (Match m in Regex.Matches(p.Value, @"Quest_GoalAdvancer=(0x70[0-9A-Fa-f]{6}); Quest_GoalAdvancementType=""dungeon quest""")) {
                            uint dq = Convert.ToUInt32(m.Groups[1].Value.Substring(2), 16);
                            if (!chDqs.Contains(dq)) chDqs.Add(dq);
                        }
                    }
                }
                string bestNm = !string.IsNullOrEmpty(qnm) ? qnm : (!string.IsNullOrEmpty(anm) ? anm : nm);
                if (!string.IsNullOrEmpty(bestNm)) nameBy70[w70] = bestNm;
                if (!string.IsNullOrEmpty(anm)) areaNameBy70[w70] = anm;
                if (isRaid) isRaidBy70.Add(w70);
                if (tpQs.Count > 0) tpQuestsByObj70[w70] = tpQs;
                if (chDqs.Count > 0) sqToDqList[w70] = chDqs;
            }

            Func<uint, List<Tuple<string, bool>>> ResolveReal = (uint qDid) => {
                var res = new List<Tuple<string, bool>>();
                var seen = new HashSet<string>();
                string n1 = nameBy70.ContainsKey(qDid) ? nameBy70[qDid] : "";
                if (jtByNorm.ContainsKey(Norm(n1)) && seen.Add(jtByNorm[Norm(n1)]))
                    res.Add(Tuple.Create(jtByNorm[Norm(n1)], isRaidBy70.Contains(qDid)));
                if (sqToDqList.ContainsKey(qDid)) {
                    foreach (uint dq in sqToDqList[qDid]) {
                        string n2 = nameBy70.ContainsKey(dq) ? nameBy70[dq] : "";
                        if (jtByNorm.ContainsKey(Norm(n2)) && seen.Add(jtByNorm[Norm(n2)]))
                            res.Add(Tuple.Create(jtByNorm[Norm(n2)], isRaidBy70.Contains(dq)));
                    }
                }
                return res;
            };

            // Group all physical Teleport_Quest* doors by exact Area_Name
            var byArea = new Dictionary<string, List<Dictionary<string, object>>>(StringComparer.OrdinalIgnoreCase);
            var seenDoorQuest = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var pin in eng.ReadAllWorldMapPins()) {
                string aNm = areaNameBy70.ContainsKey(pin.AreaDid) ? areaNameBy70[pin.AreaDid] : "";
                if (string.IsNullOrEmpty(aNm)) continue;
                uint o70 = To70(pin.MapNoteDid);
                if (!tpQuestsByObj70.ContainsKey(o70)) continue;
                double mx = pin.Lx * 160.0 + pin.X;
                double my = pin.Ly * 160.0 + pin.Y;
                double mz = pin.Z;
                foreach (uint qd in tpQuestsByObj70[o70]) {
                    foreach (var t in ResolveReal(qd)) {
                        string dk = aNm + "|" + t.Item1;
                        if (!seenDoorQuest.Add(dk)) continue;
                        if (!byArea.ContainsKey(aNm)) byArea[aNm] = new List<Dictionary<string, object>>();
                        byArea[aNm].Add(new Dictionary<string, object> {
                            { "name", t.Item1 },
                            { "mx", Math.Round(mx, 2) },
                            { "my", Math.Round(my, 2) },
                            { "mz", Math.Round(mz, 1) },
                            { "isRaid", t.Item2 }
                        });
                    }
                }
            }
            return ser.Serialize(byArea);
        }
    }
}
"@

Add-Type -TypeDefinition $cs -ReferencedAssemblies @("System.Web.Extensions.dll") -Language CSharp
$doorsJson = [AuthoritativeDoorExtractor]::ExtractDoorsJson($ddo, $tmpJt)
Remove-Item $tmpJt -ErrorAction SilentlyContinue
$doorsByArea = $ser.DeserializeObject($doorsJson)

# ==============================================================================
# PART 1: Fix Tier-1 Hubs in JavaScript\hub_Maps_3D_Data.js
# ==============================================================================
$t1Path = Join-Path $root "JavaScript\hub_Maps_3D_Data.js"
$t1Txt = [IO.File]::ReadAllText($t1Path, [Text.Encoding]::UTF8)

$t1Removals = @{
    "Korthos"          = @("Stopping the Sahuagin", "Necromancer's Doom", "Sacrifices", "Redemption", "Misery's Peak");
    "Eveningstar"      = @("Detour", "Rest Stop", "Lost in the Swamp", "A Stay at the Inn", "The End of the Road");
    "The Twelve"       = @("Fashion Madness");
    "Lordsmarch Plaza" = @("Diplomatic Impunity")
}
$t1ContainingMeta = @{
    "Korthos|The Collaborator"                 = @{ area="The Wavecrest Tavern"; loads=1; walk=4 };
    "House Deneith|The Bounty Hunter"          = @{ area="Anvilfire Inn"; loads=1; walk=5; newKind="npc" };
    "House Deneith|Stormcleave Outpost"        = @{ area="Anvilfire Inn"; loads=1; walk=5; newKind="npc" };
    "House Deneith|Stromvauld's Mine"          = @{ area="Anvilfire Inn"; loads=1; walk=5; newKind="npc" };
    "The Twelve|The Lord of Eyes"              = @{ area="The Tower of the Twelve"; loads=1; walk=6 };
    "The Twelve|The Lord of Stone"             = @{ area="The Tower of the Twelve"; loads=1; walk=6 };
    "House Jorasco|Dreams of Insanity"         = @{ area="The Pool of Reflection"; loads=1; walk=4 };
    "House Phiarlan|Faithful Departed"         = @{ area="The Shrouded Vale"; loads=1; walk=5 };
    "House Phiarlan|The Spawn of Whisperdoom"  = @{ area="Jungle Clearing"; loads=1; walk=4 };
    "House Kundarak|Made to Order"             = @{ area="Black Anvil Forest"; loads=1; walk=12 };
    "House Kundarak|A Relic of a Sovereign Past" = @{ area="Black Anvil Forest"; loads=1; walk=12 };
    "House Kundarak|The Jungle of Khyber"      = @{ area="Blackheart Encampment"; loads=1; walk=5 };
    "Lordsmarch Plaza|Blockade Buster"         = @{ area="Lordsmarch Palace"; loads=1; walk=6 };
    "Lordsmarch Plaza|Undermine"               = @{ area="Lordsmarch Palace"; loads=1; walk=6 };
    "House Cannith|Schemes of the Enemy"       = @{ area="House Cannith Manufactury"; loads=1; walk=25; moveToPortal="Cannith Manufactury"; newKind="door" };
    "House Cannith|Power Play"                 = @{ area="House Cannith Manufactury"; loads=1; walk=25; moveToPortal="Cannith Manufactury"; newKind="door" };
    "House Cannith|Blown to Bits"              = @{ area="House Cannith Manufactury"; loads=1; walk=25; moveToPortal="Cannith Manufactury"; newKind="door" };
    "House Cannith|The Lord Of Blades"         = @{ area="House Cannith Manufactury"; loads=1; walk=35; moveToPortal="Cannith Manufactury"; newKind="door" };
    "House Cannith|The Master Artificer"       = @{ area="House Cannith Manufactury"; loads=1; walk=35; moveToPortal="Cannith Manufactury"; newKind="door" }
}

$t1Log = New-Object System.Collections.ArrayList
$t1New = [regex]::Replace($t1Txt, '(DDO_HUB_MAP_DATA\["([^"]+)"\]\s*=\s*)(\{[^\r\n]+\})(;)', {
    param($m)
    $hub = $m.Groups[2].Value
    $obj = $ser.DeserializeObject($m.Groups[3].Value)
    $qs = $obj["quests"]
    if (-not $qs) { return $m.Value }

    $portalByLabel = @{}
    if ($obj["portals"]) {
        foreach ($p in $obj["portals"]) { $portalByLabel[[string]$p["label"]] = $p }
    }

    $remSet = if ($t1Removals.ContainsKey($hub)) { $t1Removals[$hub] } else { @() }
    $newQs = New-Object System.Collections.ArrayList
    $changed = $false

    foreach ($q in $qs) {
        $qn = [string]$q["name"]
        if ($remSet -contains $qn) {
            [void]$t1Log.Add("  [T1 REMOVE] $hub :: $qn (wilderness/other-hub quest, NPC stays in Quest Givers)")
            $changed = $true
            continue
        }
        if ($hub -eq "Eveningstar" -and $qn -eq "The Druid's Curse" -and $q["kind"] -ne "door") {
            $q["kind"] = "door"
            [void]$t1Log.Add("  [T1 KIND]   Eveningstar :: The Druid's Curse -> kind=door")
            $changed = $true
        }
        $ck = "$hub|$qn"
        if ($t1ContainingMeta.ContainsKey($ck)) {
            $cm = $t1ContainingMeta[$ck]
            $q["containing_Area"] = $cm.area
            $q["indoor_Loads"] = $cm.loads
            $q["indoor_Walk_Sec"] = $cm.walk
            if ($cm.ContainsKey("newKind")) { $q["kind"] = $cm.newKind }
            if ($cm.ContainsKey("moveToPortal") -and $portalByLabel.ContainsKey($cm.moveToPortal)) {
                $tp = $portalByLabel[$cm.moveToPortal]
                $q["u"] = $tp["u"]; $q["v"] = $tp["v"]
                if ($tp.ContainsKey("oz")) { $q["oz"] = $tp["oz"] }
            }
            [void]$t1Log.Add("  [T1 INDOOR] $hub :: $qn -> containing_Area='$($cm.area)' (+$($cm.loads) load, $($cm.walk)s walk)")
            $changed = $true
        }
        [void]$newQs.Add($q)
    }
    if (-not $changed) { return $m.Value }
    $obj["quests"] = $newQs.ToArray()
    return $m.Groups[1].Value + $ser.Serialize($obj) + $m.Groups[4].Value
})

[IO.File]::WriteAllText($t1Path, $t1New, (New-Object System.Text.UTF8Encoding($false)))
Write-Output "=== TIER-1 HUB FIXES APPLIED ($($t1Log.Count) changes) ==="
$t1Log | ForEach-Object { Write-Output $_ }

# ==============================================================================
# PART 2: Authoritative .dat Door Rebuild for ALL Tier-2 Hubs/Wildernesses
# ==============================================================================
$t2AreaMap = @{
    "Korthos Island"          = @("Korthos Island");
    "Cerulean Hills"          = @("The Cerulean Hills");
    "Three-Barrel Cove"       = @("Three-Barrel Cove");
    "Tangleroot Gorge"        = @("Tangleroot Gorge");
    "Sorrowdusk Isle"         = @("Sorrowdusk Isle");
    "Ataraxia's Haven"        = @("Ataraxia's Haven");
    "The Necropolis"          = @("The Necropolis");
    "Orchard of the Macabre"  = @("Orchard of the Macabre");
    "Gianthold"               = @("Gianthold", "Ruins of Gianthold");
    "Zawabi's Refuge"         = @("Zawabi's Refuge");
    "Sands of Menechtarun"    = @("Sands of Menechtarun");
    "Meridia"                 = @("Meridia");
    "Vale of Twilight"        = @("Vale of Twilight");
    "The Cogs"                = @("The Cogs");
    "Sharn Cliffside Docks"   = @("Sharn - Cliffside Docks District");
    "King's Forest"           = @("The King's Forest", "King's Forest");
    "Barovia"                 = @("The Land of Barovia");
    "Keep on the Borderlands" = @("The Borderlands");
    "The Feywild"             = @("The Feywild");
    "Saltmarsh"               = @("Saltmarsh");
    "Isle of Dread"           = @("Isle of Dread", "Isle of Dread - Village of Tanaroa")
}

$t2Path = Join-Path $root "JavaScript\tier2_Hub_Wild_Data.js"
$t2Txt = [IO.File]::ReadAllText($t2Path, [Text.Encoding]::UTF8)
$t2Log = New-Object System.Collections.ArrayList

$t2New = [regex]::Replace($t2Txt, '(DDO_HUB_MAP_DATA\["([^"]+)"\]\s*=\s*)(\{[^\r\n]+\})(;)', {
    param($m)
    $hub = $m.Groups[2].Value
    if (-not $t2AreaMap.ContainsKey($hub)) { return $m.Value }
    $obj = $ser.DeserializeObject($m.Groups[3].Value)
    $cal = $obj["calibration"]
    $ax = [double]$cal["ax"]; $bx = [double]$cal["bx"]
    $ay = [double]$cal["ay"]; $by = [double]$cal["by"]
    $cx = [double]$obj["crop_X"]; $cy = [double]$obj["crop_Y"]
    $W = [double]$obj["width"]; $H = [double]$obj["height"]

    # Build authoritative physical door list from exact Area_Name(s)
    $authList = New-Object System.Collections.ArrayList
    $authNames = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)

    foreach ($aNm in $t2AreaMap[$hub]) {
        if (-not $doorsByArea.ContainsKey($aNm)) { continue }
        foreach ($d in $doorsByArea[$aNm]) {
            $qn = [string]$d["name"]
            $u = [Math]::Round(([double]$d["mx"] - $bx) / $ax - $cx, 1)
            $v = [Math]::Round(([double]$d["my"] - $by) / $ay - $cy, 1)
            $oz = [Math]::Round([double]$d["mz"], 1)
            if ($u -lt 4 -or $u -gt ($W - 4) -or $v -lt 4 -or $v -gt ($H - 4)) { continue }
            if (-not $authNames.Add($qn)) { continue }
            $entry = [ordered]@{
                name = $qn; u = $u; v = $v; z = 0; oz = $oz;
                kind = $(if ($d["isRaid"]) { "raid_npc" } else { "door" })
            }
            [void]$authList.Add($entry)
        }
    }

    # Preserve genuine NPC-only / non-leaked quest pins that have NO door anywhere in another area (e.g. Meridia raids/NPCs, Zawabi raid, Barovia Strahd/etc.)
    $oldQs = if ($obj["quests"]) { $obj["quests"] } else { @() }
    # Build set of all quests that have a physical door in OTHER areas
    foreach ($oq in $oldQs) {
        $qn = [string]$oq["name"]
        if ($authNames.Contains($qn)) { continue }
        # Check if this quest has an authoritative door in ANY OTHER area (if so, it's a leaked neighbor-zone door -> drop!)
        $inOtherArea = $false
        foreach ($ak in $doorsByArea.Keys) {
            if ($t2AreaMap[$hub] -contains $ak) { continue }
            foreach ($od in $doorsByArea[$ak]) {
                if ([string]$od["name"] -eq $qn) { $inOtherArea = $true; break }
            }
            if ($inOtherArea) { break }
        }
        # Also drop Saltmarsh mislabeled "Down You Go" on Marsh Shipwreck, Gianthold stale alias "Maze of Madness", and non-table chain placeholders
        if ($hub -eq "Saltmarsh" -and $qn -eq "Down You Go") { continue }
        if ($hub -eq "Gianthold" -and $qn -eq "Maze of Madness") { continue }
        if ($hub -eq "Tangleroot Gorge" -and $qn -eq "Assault on Splinterskull") { continue }
        if ($hub -eq "Sorrowdusk Isle" -and $qn -eq "The Cult of the Six") { continue }
        if (-not $inOtherArea) {
            [void]$authList.Add($oq)
            [void]$authNames.Add($qn)
        }
    }

    # Ensure shared multi-quest dungeon doors include all JSON_Table chapters/quests that enter through that exact door
    if ($hub -eq "Three-Barrel Cove" -and (-not $authNames.Contains("Guard Duty"))) {
        [void]$authList.Add([ordered]@{ name="Guard Duty"; u=775.3; v=722.4; z=0; oz=201.0; kind="npc"; containing_Area="The Salty Wench Tavern"; indoor_Loads=1; indoor_Walk_Sec=5 })
        [void]$authNames.Add("Guard Duty")
    }
    if ($hub -eq "Barovia" -and (-not $authNames.Contains("Ravens' Bane"))) {
        [void]$authList.Add([ordered]@{ name="Ravens' Bane"; u=375.7; v=281.6; z=0; oz=99.5; kind="door" })
        [void]$authNames.Add("Ravens' Bane")
    }
    if ($hub -eq "Tangleroot Gorge") {
        foreach ($extraSp in @("The Last Move: Yarkuch's Last Stand", "The Last Move: The Way to Yarkuch", "The Deadly Package: Agent of the Darguul", "Doom of the Witch-doctor: Zulkash, Herald of Woe")) {
            if (-not $authNames.Contains($extraSp)) {
                [void]$authList.Add([ordered]@{ name=$extraSp; u=188.3; v=772.0; z=0; oz=166.9; kind="door" })
                [void]$authNames.Add($extraSp)
            }
        }
    }

    # Report delta
    $oldCount = $oldQs.Count
    $newCount = $authList.Count
    [void]$t2Log.Add(("  [T2 SYNC] {0,-24} : {1,2} -> {2,2} exact .dat pins" -f $hub, $oldCount, $newCount))

    $obj["quests"] = $authList.ToArray()
    return $m.Groups[1].Value + $ser.Serialize($obj) + $m.Groups[4].Value
})

[IO.File]::WriteAllText($t2Path, $t2New, (New-Object System.Text.UTF8Encoding($false)))
Write-Output "`n=== TIER-2 HUB / WILDERNESS EXACT .DAT DOOR SYNC ($($t2Log.Count) hubs) ==="
$t2Log | ForEach-Object { Write-Output $_ }
