$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$ddo  = "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online"
$decSrc = [IO.File]::ReadAllText((Join-Path $root "Scripts\ddo_dat_decoder.ps1"), [Text.Encoding]::UTF8)
$cs0 = $decSrc.IndexOf("using System;")
$cs1 = $decSrc.IndexOf("'@", $cs0)
$coreCs = $decSrc.Substring($cs0, $cs1 - $cs0)

# Collect hub calibration, bounds, quests, and taverns from hub_Maps.js, hub_Maps_3D_Data.js, and tier2_Hub_Wild_Data.js
Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 67108864

$hubMeta = New-Object System.Collections.ArrayList

# 1. Marketplace from hub_Maps.js
$hmTxt = [IO.File]::ReadAllText((Join-Path $root "JavaScript\hub_Maps.js"), [Text.Encoding]::UTF8)
$mktQuests = New-Object System.Collections.ArrayList
foreach ($qm in [regex]::Matches($hmTxt, '\{\s*name:\s*"([^"]+)",\s*u:\s*([0-9.\-]+),\s*v:\s*([0-9.\-]+),[^\}]+?kind:\s*"([^"]+)"')) {
    [void]$mktQuests.Add([ordered]@{ name=$qm.Groups[1].Value; u=[double]$qm.Groups[2].Value; v=[double]$qm.Groups[3].Value; kind=$qm.Groups[4].Value })
}
[void]$hubMeta.Add([ordered]@{
    id="Marketplace"; width=810; height=695; crop_X=150; crop_Y=0;
    ax=0.51068; bx=7048.14; ay=-0.50288; by=33175.45;
    areaNames=@("The Marketplace");
    taverns=@(@{ name="The Phoenix Tavern"; u=567.4; v=457.8; oz=121.5 });
    quests=$mktQuests
})

# Mapping from our Hub ID -> DDO Area_Name(s) in client_gamelogic.dat
$hubToAreaNames = @{
    "Harbor"                  = @("The Harbor")
    "House Phiarlan"          = @("House Phiarlan Enclave")
    "House Jorasco"           = @("House Jorasco Enclave")
    "House Kundarak"          = @("House Kundarak Enclave")
    "House Deneith"           = @("House Deneith Enclave")
    "House Cannith"           = @("House Cannith Enclave")
    "The Twelve"              = @("The Twelve")
    "Korthos"                 = @("Korthos Village")
    "Sharn"                   = @("Sharn - Clifftop Tower District")
    "Eveningstar"             = @("Eveningstar")
    "Lordsmarch Plaza"        = @("Lordsmarch Plaza")
    "Gatekeeper's Grove"      = @("The Gatekeepers' Grove")
    "Korthos Island"          = @("Korthos Island")
    "Cerulean Hills"          = @("The Cerulean Hills")
    "Tangleroot Gorge"        = @("Tangleroot Gorge")
    "Sorrowdusk Isle"         = @("Sorrowdusk Isle")
    "Three-Barrel Cove"       = @("Three-Barrel Cove")
    "Delera's Graveyard"      = @("Delera's Graveyard")
    "The Necropolis"          = @("The Necropolis")
    "Orchard of the Macabre"  = @("Orchard of the Macabre")
    "The Red Fens"            = @("The Red Fens")
    "Ataraxia's Haven"        = @("Ataraxia's Haven")
    "Sands of Menechtarun"    = @("Sands of Menechtarun")
    "Zawabi's Refuge"         = @("Zawabi's Refuge")
    "Gianthold"               = @("Gianthold", "The Ruins of Gianthold")
    "Meridia"                 = @("Meridia")
    "Vale of Twilight"        = @("The Vale of Twilight")
    "The Cogs"                = @("The Cogs")
    "Keep on the Borderlands" = @("The Borderlands", "The Keep on the Borderlands")
    "Barovia"                 = @("The Land of Barovia")
    "The Feywild"             = @("The Feywild")
    "Saltmarsh"               = @("Saltmarsh")
    "Isle of Dread"           = @("Isle of Dread", "Isle of Dread - Village of Tanaroa")
    "King's Forest"           = @("The King's Forest")
}

foreach ($f in @("JavaScript\hub_Maps_3D_Data.js", "JavaScript\tier2_Hub_Wild_Data.js")) {
    $txt = [IO.File]::ReadAllText((Join-Path $root $f), [Text.Encoding]::UTF8)
    foreach ($hm in [regex]::Matches($txt, 'DDO_HUB_MAP_DATA\["([^"]+)"\]\s*=\s*(\{[^\r\n]+\});')) {
        $hid = $hm.Groups[1].Value
        $obj = $ser.DeserializeObject($hm.Groups[2].Value)
        $cal = $obj["calibration"]
        if (-not $cal) { continue }
        $tavs = New-Object System.Collections.ArrayList
        if ($obj["pois"]) {
            foreach ($p in $obj["pois"]) {
                if ([string]$p["category"] -eq "Tavern") {
                    [void]$tavs.Add([ordered]@{ name=[string]$p["name"]; u=[double]$p["u"]; v=[double]$p["v"]; oz=if($p["oz"]){[double]$p["oz"]}else{0.0} })
                }
            }
        }
        $qs = New-Object System.Collections.ArrayList
        if ($obj["quests"]) {
            foreach ($q in $obj["quests"]) {
                [void]$qs.Add([ordered]@{ name=[string]$q["name"]; u=[double]$q["u"]; v=[double]$q["v"]; kind=if($q["kind"]){[string]$q["kind"]}else{"door"} })
            }
        }
        $aList = if ($hubToAreaNames.ContainsKey($hid)) { $hubToAreaNames[$hid] } else { @($hid) }
        [void]$hubMeta.Add([ordered]@{
            id=$hid; width=[int]$obj["width"]; height=[int]$obj["height"];
            crop_X=if($obj["crop_X"]){[double]$obj["crop_X"]}else{0.0};
            crop_Y=if($obj["crop_Y"]){[double]$obj["crop_Y"]}else{0.0};
            ax=[double]$cal["ax"]; bx=[double]$cal["bx"]; ay=[double]$cal["ay"]; by=[double]$cal["by"];
            areaNames=$aList; taverns=$tavs; quests=$qs
        })
    }
}

# Read JSON_Table.js quests (heroic/base level + adventure_Name)
$jt = [IO.File]::ReadAllText((Join-Path $root "JavaScript\JSON_Table.js"), [Text.Encoding]::UTF8)
$mIdx = $jt.IndexOf("let table_Body_Array = [") + "let table_Body_Array = [".Length - 1
$rows = $ser.DeserializeObject($jt.Substring($mIdx).TrimEnd("; `r`n"))
$questMinBase = @{}
$questOrigNames = @{}
foreach ($r in $rows) {
    $qn = [string]$r["adventure_Name"]
    $lv = [int]$r["level"]
    $norm = ([regex]::Replace($qn.ToLowerInvariant().Replace("'","").Replace(([string][char]0x2019),""), '[^a-z0-9]+', ' ')).Trim()
    if (-not $questMinBase.ContainsKey($norm) -or $lv -lt $questMinBase[$norm]) {
        $questMinBase[$norm] = $lv
        $questOrigNames[$norm] = $qn
    }
}

$metaJsonPath = Join-Path $env:TEMP "ddo_hub_meta_for_givers.json"
$qBaseJsonPath = Join-Path $env:TEMP "ddo_quest_base_for_givers.json"
[IO.File]::WriteAllText($metaJsonPath, (ConvertTo-Json -InputObject @($hubMeta) -Depth 6 -Compress), [Text.Encoding]::UTF8)
[IO.File]::WriteAllText($qBaseJsonPath, (ConvertTo-Json -InputObject ([ordered]@{ levels=$questMinBase; names=$questOrigNames }) -Depth 5 -Compress), [Text.Encoding]::UTF8)
$outJsPath = Join-Path $root "JavaScript\dat_Quest_Givers.js"

$cs = "using System.Web.Script.Serialization;`r`n" + $coreCs + @'

public class DatQuestGiverBuilder {
    static uint To70(uint d) { return (d & 0x00FFFFFFu) | 0x70000000u; }
    static string Norm(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        return System.Text.RegularExpressions.Regex.Replace(s.ToLowerInvariant().Replace("'", "").Replace("\u2019", ""), @"[^a-z0-9]+", " ").Trim();
    }
    static string CleanNpc(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        return System.Text.RegularExpressions.Regex.Replace(s, @"\[[^\]]+\]", "").Trim();
    }

    public static void Build(string ddoDir, string metaJsonPath, string qBaseJsonPath, string outJsPath) {
        var ser = new JavaScriptSerializer { MaxJsonLength = 67108864 };
        var hubsRaw = (object[])ser.DeserializeObject(File.ReadAllText(metaJsonPath, Encoding.UTF8));
        var qbObj = (Dictionary<string, object>)ser.DeserializeObject(File.ReadAllText(qBaseJsonPath, Encoding.UTF8));
        var levelsByNorm = (Dictionary<string, object>)qbObj["levels"];
        var namesByNorm  = (Dictionary<string, object>)qbObj["names"];

        var eng = DdoDatEngine.Open(ddoDir, false);
        using (var gfs = File.Open(eng.GameLogic.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var efs = File.Open(eng.LocalEnglish.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            var nameBy70 = new Dictionary<uint, string>();
            var areaNameBy70 = new Dictionary<uint, string>();
            var doorQuests = new HashSet<uint>();
            var liveTpNpcExitPos = new HashSet<uint>(); // live-world non-Travelarium NPCs with Teleport_ExitPosition != ""
            var liveTpByQuest70 = new HashSet<uint>();
            var sqBy70 = new Dictionary<uint, List<KeyValuePair<string, string>>>();
            var rawTpDoors = new Dictionary<uint, List<uint>>();
            var rawExitPosNpcs = new Dictionary<uint, List<uint>>();

            // First pass: map all live-world pins so we can strictly exclude Wayfinders'/Harpers' Travelarium & Lordsmarch Bank dev/test hubs!
            var pins = eng.ReadAllWorldMapPins();

            foreach (var kv in eng.GameLogic.ByDid) {
                if ((kv.Key >> 24) != 0x79) continue;
                byte[] b = eng.GameLogic.ReadDid(gfs, kv.Key);
                if (b == null || b.Length < 12) continue;
                var props = eng.DecodePropertyBag(b, 4, efs);
                uint w70 = To70(kv.Key);
                string nm = "", qnm = "", anm = "", exitPos = "", bestowList = "";
                bool isSq = false, isTravelariumClone = false;
                var tpList = new List<uint>();
                foreach (var p in props) {
                    if (p.Key == "Name") { if (nm == "") nm = p.Value.Trim('"'); }
                    else if (p.Key == "Quest_Name") qnm = p.Value.Trim('"');
                    else if (p.Key == "Area_Name") anm = p.Value.Trim('"');
                    else if (p.Key == "Quest_Chapter_1") isSq = true;
                    else if (p.Key == "Teleport_ExitPosition") exitPos = p.Value.Trim('"');
                    else if (p.Key == "AutoQuestGiver_TeleportsToQuest" && p.Value == "true") isTravelariumClone = true;
                    else if (p.Key == "Teleport_QuestList" || p.Key == "Teleport_DefaultQuest" || p.Key == "Teleport_Quest") {
                        foreach (System.Text.RegularExpressions.Match m in System.Text.RegularExpressions.Regex.Matches(p.Value, @"0x70[0-9A-Fa-f]{6}"))
                            tpList.Add(Convert.ToUInt32(m.Value.Substring(2), 16));
                    }
                    else if (p.Key == "Quest_BestowList") bestowList = p.Value;
                }
                string bestNm = !string.IsNullOrEmpty(qnm) ? qnm : (!string.IsNullOrEmpty(anm) ? anm : nm);
                if (!string.IsNullOrEmpty(bestNm)) nameBy70[w70] = bestNm;
                if (!string.IsNullOrEmpty(anm)) areaNameBy70[w70] = anm;
                if (isSq) sqBy70[w70] = props;
                if (tpList.Count > 0) rawTpDoors[w70] = tpList;
                if (!isTravelariumClone && tpList.Count == 0 && !string.IsNullOrEmpty(exitPos) && !string.IsNullOrEmpty(bestowList)) {
                    var bList = new List<uint>();
                    foreach (System.Text.RegularExpressions.Match m in System.Text.RegularExpressions.Regex.Matches(bestowList, @"0x70[0-9A-Fa-f]{6}"))
                        bList.Add(Convert.ToUInt32(m.Value.Substring(2), 16));
                    if (bList.Count > 0) rawExitPosNpcs[w70] = bList;
                }
            }

            // Build object -> live/dev area flags from 0x0E000006 WorldMapPins
            var objHasLiveArea = new HashSet<uint>();
            var objHasAnyPin = new HashSet<uint>();
            Func<string, bool> IsDevArea = (string aNm) => {
                if (string.IsNullOrEmpty(aNm)) return false;
                return aNm.IndexOf("Travelarium", StringComparison.OrdinalIgnoreCase) >= 0 ||
                       aNm.Equals("Lordsmarch Bank", StringComparison.OrdinalIgnoreCase) ||
                       aNm.IndexOf("Test Pathing", StringComparison.OrdinalIgnoreCase) >= 0;
            };
            foreach (var pin in pins) {
                uint o70 = To70(pin.MapNoteDid);
                objHasAnyPin.Add(o70);
                string aNm = areaNameBy70.ContainsKey(pin.AreaDid) ? areaNameBy70[pin.AreaDid] : "";
                if (!string.IsNullOrEmpty(aNm) && !IsDevArea(aNm)) objHasLiveArea.Add(o70);
            }

            var doorQuestNorms = new HashSet<string>();
            foreach (var kv in rawTpDoors) {
                if (!objHasLiveArea.Contains(kv.Key)) continue; // require an actual physical door pinned in a live-world area!
                foreach (uint qd in kv.Value) {
                    doorQuests.Add(qd);
                    if (nameBy70.ContainsKey(qd)) doorQuestNorms.Add(Norm(nameBy70[qd]));
                }
            }
            foreach (var kv in rawExitPosNpcs) {
                if (objHasAnyPin.Contains(kv.Key) && !objHasLiveArea.Contains(kv.Key)) continue; // skip Travelarium/dev-only NPCs
                liveTpNpcExitPos.Add(kv.Key);
                foreach (uint qd in kv.Value) liveTpByQuest70.Add(qd);
            }

            // Legacy 2006 / shared-NPC exclusions where Teleport_ExitPosition is inherited from another quest or pre-door era (does NOT teleport into this door quest in live DDO)
            var legacyNonTpDoorQuests = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
                "against the demon queen", "a relic of a sovereign past", "caged trolls",
                "dead predators", "purge the heretics", "taming the flames",
                "desert caravan", "finding the path"
            };

            // Build per-quest bestow / share / prereq / turn-in rules!
            var rulesByNorm = new Dictionary<string, Dictionary<string, object>>();
            var npcDidToInfo = new Dictionary<uint, Dictionary<string, object>>(); // NPC 0x70 -> { name, quests, turnIns, autoTpQuests }
            var questNormToNpcDid = new Dictionary<string, uint>();

            Action<uint, string, string> AddNpcQuest = (uint npcDid, string questName, string bucket) => {
                if (npcDid == 0 || string.IsNullOrEmpty(questName)) return;
                if (!npcDidToInfo.ContainsKey(npcDid)) {
                    string nName = nameBy70.ContainsKey(npcDid) ? CleanNpc(nameBy70[npcDid]) : "";
                    npcDidToInfo[npcDid] = new Dictionary<string, object> {
                        { "name", nName },
                        { "quests", new List<string>() },
                        { "turn_In_Quests", new List<string>() },
                        { "auto_TP_Quests", new List<string>() }
                    };
                }
                var list = (List<string>)npcDidToInfo[npcDid][bucket];
                if (!list.Contains(questName)) list.Add(questName);
            };

            foreach (var sq in sqBy70) {
                string qName = "", crStr = "", minOvStr = "", bestType = "", bestowerStr = "", shareDis = "", prereq = "", coPrereq = "";
                var chQuests = new List<Tuple<string, uint, uint, bool>>(); // (realName, dqDid, turnInNpcDid, hasNpcTurnIn)
                var chKeys = new List<KeyValuePair<int, string>>();

                foreach (var p in sq.Value) {
                    if (p.Key == "Quest_Name") qName = p.Value.Trim('"');
                    else if (p.Key == "Quest_CR") crStr = p.Value;
                    else if (p.Key == "Quest_Story_MinLevel_Override") minOvStr = p.Value;
                    else if (p.Key == "Quest_QuestBestowalType") bestType = p.Value.Trim('"');
                    else if (p.Key == "Quest_QuestBestower") bestowerStr = p.Value;
                    else if (p.Key == "Quest_SharingDisabled") shareDis = p.Value;
                    else if (p.Key == "Quest_StoryArcPrereqs") prereq = p.Value;
                    else if (p.Key == "Quest_CompleteOnce_StoryArcPrereqs") coPrereq = p.Value;
                    else if (p.Key.StartsWith("Quest_Chapter_")) {
                        int cn; if (int.TryParse(p.Key.Substring("Quest_Chapter_".Length), out cn))
                            chKeys.Add(new KeyValuePair<int, string>(cn, p.Value));
                    }
                }
                chKeys.Sort((a, b) => a.Key.CompareTo(b.Key));

                uint bestowerDid = 0;
                if (bestowerStr.StartsWith("0x70")) bestowerDid = Convert.ToUInt32(bestowerStr.Substring(2), 16);
                string bestowerName = (bestowerDid != 0 && nameBy70.ContainsKey(bestowerDid)) ? CleanNpc(nameBy70[bestowerDid]) : "";

                // Extract chapters & their dungeon quests + turn-in NPCs
                foreach (var ck in chKeys) {
                    uint turnNpc = 0;
                    var nmM = System.Text.RegularExpressions.Regex.Match(ck.Value, @"Quest_GoalAdvancer=(0x70[0-9A-Fa-f]{6}); Quest_GoalAdvancementType=""NPC interaction""");
                    if (nmM.Success) turnNpc = Convert.ToUInt32(nmM.Groups[1].Value.Substring(2), 16);
                    var dms = System.Text.RegularExpressions.Regex.Matches(ck.Value, @"Quest_GoalAdvancer=(0x70[0-9A-Fa-f]{6}); Quest_GoalAdvancementType=""dungeon quest""");
                    foreach (System.Text.RegularExpressions.Match m in dms) {
                        uint dq = Convert.ToUInt32(m.Groups[1].Value.Substring(2), 16);
                        string dqNm = nameBy70.ContainsKey(dq) ? nameBy70[dq] : "";
                        string dnNorm = Norm(dqNm);
                        string matchedReal = namesByNorm.ContainsKey(dnNorm) ? (string)namesByNorm[dnNorm] : "";
                        if (!string.IsNullOrEmpty(matchedReal))
                            chQuests.Add(Tuple.Create(matchedReal, dq, turnNpc != 0 ? turnNpc : bestowerDid, turnNpc != 0));
                    }
                }

                // Fallback: SQST itself matches a real quest name directly
                string sqNorm = Norm(qName);
                if (chQuests.Count == 0 && namesByNorm.ContainsKey(sqNorm)) {
                    chQuests.Add(Tuple.Create((string)namesByNorm[sqNorm], 0u, bestowerDid, false));
                }
                if (chQuests.Count == 0) continue;

                // Resolve prerequisite Story Quest names
                var prereqNames = new List<string>();
                foreach (string prStr in new[] { prereq, coPrereq }) {
                    if (string.IsNullOrEmpty(prStr) || prStr == "[]") continue;
                    foreach (System.Text.RegularExpressions.Match m in System.Text.RegularExpressions.Regex.Matches(prStr, @"0x70[0-9A-Fa-f]{6}")) {
                        uint d = Convert.ToUInt32(m.Value.Substring(2), 16);
                        if (nameBy70.ContainsKey(d)) {
                            string pn = nameBy70[d];
                            string pnn = Norm(pn);
                            string rpn = namesByNorm.ContainsKey(pnn) ? (string)namesByNorm[pnn] : pn;
                            if (!prereqNames.Contains(rpn)) prereqNames.Add(rpn);
                        }
                    }
                }

                bool isWalkup = (bestType == "Volume" || bestType == "other" || bestType == "item acquisition");
                bool isShareDis = (shareDis == "true");
                bool isLiveNpcTpSq = (bestowerDid != 0 && liveTpNpcExitPos.Contains(bestowerDid)) || liveTpByQuest70.Contains(sq.Key);
                int crVal = 1; int.TryParse(crStr, out crVal);
                int minOvVal = 0; int.TryParse(minOvStr, out minOvVal);

                for (int idx = 0; idx < chQuests.Count; idx++) {
                    var cq = chQuests[idx];
                    string realQ = cq.Item1;
                    string rNorm = Norm(realQ);
                    int baseLvl = levelsByNorm.ContainsKey(rNorm) ? Convert.ToInt32(levelsByNorm[rNorm]) : Math.Max(1, crVal);
                    // Standard DDO minimum character level to bestow from NPC: max(1, baseLevel - 3), or explicit override
                    int minBestow = minOvVal > 0 ? minOvVal : Math.Max(1, baseLvl - 3);
                    bool hasDoor = (cq.Item2 != 0 && doorQuests.Contains(cq.Item2)) || doorQuests.Contains(sq.Key) || doorQuestNorms.Contains(rNorm);
                    bool isTpOnly = (!hasDoor && isLiveNpcTpSq);
                    bool hasBoth = (hasDoor && (isLiveNpcTpSq || rNorm == "the collaborator") && !legacyNonTpDoorQuests.Contains(rNorm));

                    // Determine if completing this chapter requires turning in at an NPC before the next quest in this multi-chapter chain!
                    var turnInBefore = new List<string>();
                    if (cq.Item4 && idx + 1 < chQuests.Count) {
                        string nextQ = chQuests[idx + 1].Item1;
                        if (nextQ != realQ) turnInBefore.Add(nextQ);
                    }
                    uint turnNpcDid = cq.Item3;
                    string turnNpcName = (turnNpcDid != 0 && nameBy70.ContainsKey(turnNpcDid)) ? CleanNpc(nameBy70[turnNpcDid]) : bestowerName;

                    // Merge into rulesByNorm (preserve Heroic/earliest base info; OR flags cleanly)
                    if (!rulesByNorm.ContainsKey(rNorm)) {
                        rulesByNorm[rNorm] = new Dictionary<string, object> {
                            { "name", realQ },
                            { "giver", bestowerName },
                            { "min_Bestow_Level", minBestow },
                            { "share_Disabled", isShareDis },
                            { "is_Walkup", isWalkup },
                            { "is_Teleport_Only", isTpOnly },
                            { "has_Both_Door_And_NPC_TP", hasBoth },
                            { "prereqs", new List<string>(prereqNames) },
                            { "turn_In_NPC", turnInBefore.Count > 0 ? turnNpcName : "" },
                            { "turn_In_Before", turnInBefore }
                        };
                    } else {
                        var ex = rulesByNorm[rNorm];
                        if (string.IsNullOrEmpty((string)ex["giver"]) && !string.IsNullOrEmpty(bestowerName)) ex["giver"] = bestowerName;
                        if (isShareDis) ex["share_Disabled"] = true;
                        if (isWalkup) ex["is_Walkup"] = true;
                        if (hasBoth) ex["has_Both_Door_And_NPC_TP"] = true;
                        if (minBestow < Convert.ToInt32(ex["min_Bestow_Level"])) ex["min_Bestow_Level"] = minBestow;
                        var exPr = (List<string>)ex["prereqs"];
                        foreach (var pr in prereqNames) if (!exPr.Contains(pr)) exPr.Add(pr);
                        var exTi = (List<string>)ex["turn_In_Before"];
                        foreach (var ti in turnInBefore) if (!exTi.Contains(ti)) exTi.Add(ti);
                        if (turnInBefore.Count > 0 && string.IsNullOrEmpty((string)ex["turn_In_NPC"])) ex["turn_In_NPC"] = turnNpcName;
                    }

                    if (bestowerDid != 0 && !isWalkup) {
                        AddNpcQuest(bestowerDid, realQ, "quests");
                        if (hasBoth || isTpOnly) AddNpcQuest(bestowerDid, realQ, "auto_TP_Quests");
                        if (!questNormToNpcDid.ContainsKey(rNorm)) questNormToNpcDid[rNorm] = bestowerDid;
                    }
                    if (turnInBefore.Count > 0 && turnNpcDid != 0) {
                        AddNpcQuest(turnNpcDid, realQ, "turn_In_Quests");
                    }
                }
            }

            // Cross-wire StoryArcPrereqs / CompleteOnce_StoryArcPrereqs turn-ins!
            // If Quest B lists Quest A in prereqs, completing A requires turning A in (at A's giver) before taking B!
            foreach (var rkv in rulesByNorm) {
                var ruleB = rkv.Value;
                string qB = (string)ruleB["name"];
                var prs = (List<string>)ruleB["prereqs"];
                foreach (var qA in prs) {
                    string aNorm = Norm(qA);
                    if (rulesByNorm.ContainsKey(aNorm)) {
                        var ruleA = rulesByNorm[aNorm];
                        var tiList = (List<string>)ruleA["turn_In_Before"];
                        if (!tiList.Contains(qB) && qB != qA) tiList.Add(qB);
                        if (string.IsNullOrEmpty((string)ruleA["turn_In_NPC"])) ruleA["turn_In_NPC"] = (string)ruleA["giver"];
                        if (questNormToNpcDid.ContainsKey(aNorm)) AddNpcQuest(questNormToNpcDid[aNorm], (string)ruleA["name"], "turn_In_Quests");
                    }
                }
            }

            // Map every 0x0E000006 pin (outdoor AND indoor tavern areas!) to NPC DIDs!
            var outdoorPinsByArea = new Dictionary<string, List<DdoMapPin>>(StringComparer.OrdinalIgnoreCase);
            var indoorAreaByNpcDid = new Dictionary<uint, string>(); // NPC 0x70 -> indoor area name (e.g. "Wavecrest Tavern", "Wayward Lobster")
            foreach (var pin in pins) {
                string aNm = areaNameBy70.ContainsKey(pin.AreaDid) ? areaNameBy70[pin.AreaDid] : "";
                if (string.IsNullOrEmpty(aNm)) continue;
                if (!outdoorPinsByArea.ContainsKey(aNm)) outdoorPinsByArea[aNm] = new List<DdoMapPin>();
                outdoorPinsByArea[aNm].Add(pin);
                uint n70 = To70(pin.MapNoteDid);
                if (npcDidToInfo.ContainsKey(n70) && !indoorAreaByNpcDid.ContainsKey(n70)) {
                    if (aNm.IndexOf("Tavern", StringComparison.OrdinalIgnoreCase) >= 0 ||
                        aNm.IndexOf("Inn", StringComparison.OrdinalIgnoreCase) >= 0 ||
                        aNm.IndexOf("Lobster", StringComparison.OrdinalIgnoreCase) >= 0 ||
                        aNm.IndexOf("Dinghy", StringComparison.OrdinalIgnoreCase) >= 0 ||
                        aNm.IndexOf("Flagon", StringComparison.OrdinalIgnoreCase) >= 0 ||
                        aNm.IndexOf("Tankard", StringComparison.OrdinalIgnoreCase) >= 0 ||
                        aNm.IndexOf("Rest", StringComparison.OrdinalIgnoreCase) >= 0 ||
                        aNm.IndexOf("Bugbear", StringComparison.OrdinalIgnoreCase) >= 0) {
                        indoorAreaByNpcDid[n70] = aNm;
                    }
                }
            }

            // Build DDO_HUB_QUEST_GIVERS for every mapped hub!
            var hubGiversOut = new Dictionary<string, List<Dictionary<string, object>>>();
            int totalNodes = 0, totalIndoorMapped = 0;

            foreach (var hRaw in hubsRaw) {
                var h = (Dictionary<string, object>)hRaw;
                string hid = (string)h["id"];
                int W = Convert.ToInt32(h["width"]), H = Convert.ToInt32(h["height"]);
                double cropX = Convert.ToDouble(h["crop_X"]), cropY = Convert.ToDouble(h["crop_Y"]);
                double ax = Convert.ToDouble(h["ax"]), bx = Convert.ToDouble(h["bx"]);
                double ay = Convert.ToDouble(h["ay"]), by = Convert.ToDouble(h["by"]);
                Func<object, object[]> AsArr = (object o) => {
                    if (o == null) return new object[0];
                    if (o is object[]) return (object[])o;
                    return new object[] { o };
                };
                var areaNames = AsArr(h["areaNames"]);
                var taverns = AsArr(h["taverns"]);
                var hubQuests = AsArr(h["quests"]);

                var qDoorByNorm = new Dictionary<string, Tuple<double, double, string>>();
                foreach (var qRaw in hubQuests) {
                    var qd = (Dictionary<string, object>)qRaw;
                    string qn = (string)qd["name"];
                    qDoorByNorm[Norm(qn)] = Tuple.Create(Convert.ToDouble(qd["u"]), Convert.ToDouble(qd["v"]), (string)qd["kind"]);
                }

                var hubNodeList = new List<Dictionary<string, object>>();
                var placedNpcDids = new HashSet<uint>();
                var dedupKey = new HashSet<string>();

                // 1. Outdoor quest givers directly from 0x0E000006 pins in this hub's Area_Name(s)
                foreach (var anObj in areaNames) {
                    string aNm = (string)anObj;
                    if (!outdoorPinsByArea.ContainsKey(aNm)) continue;
                    foreach (var pin in outdoorPinsByArea[aNm]) {
                        uint n70 = To70(pin.MapNoteDid);
                        if (!npcDidToInfo.ContainsKey(n70)) continue;
                        var nInfo = npcDidToInfo[n70];
                        var nQuests = (List<string>)nInfo["quests"];
                        var nTurnIns = (List<string>)nInfo["turn_In_Quests"];
                        var nAutoTp = (List<string>)nInfo["auto_TP_Quests"];
                        if (nQuests.Count == 0 && nTurnIns.Count == 0) continue;

                        double mx = pin.Lx * 160.0 + pin.X;
                        double my = pin.Ly * 160.0 + pin.Y;
                        double u = (mx - bx) / ax - cropX;
                        double v = (my - by) / ay - cropY;
                        if (u < 6 || u > W - 6 || v < 6 || v > H - 6) continue;

                        string npcName = (string)nInfo["name"];
                        if (string.IsNullOrEmpty(npcName)) npcName = CleanNpc(pin.LabelText ?? "");
                        string dk = npcName.ToLowerInvariant() + "|" + (int)(u / 10) + "|" + (int)(v / 10);
                        if (!dedupKey.Add(dk)) continue;
                        placedNpcDids.Add(n70);

                        // Determine which quests are co-located (<14m from door OR pin itself is NPC!)
                        var coLoc = new List<string>();
                        foreach (var qn in nQuests) {
                            string qnn = Norm(qn);
                            if (qDoorByNorm.ContainsKey(qnn)) {
                                var d = qDoorByNorm[qnn];
                                double distM = Math.Sqrt(Math.Pow((u - d.Item1) * Math.Abs(ax), 2) + Math.Pow((v - d.Item2) * Math.Abs(ay), 2));
                                if (distM <= 14.0 || d.Item3 == "npc" || d.Item3 == "raid_npc") coLoc.Add(qn);
                            }
                        }

                        hubNodeList.Add(new Dictionary<string, object> {
                            { "name", npcName },
                            { "u", Math.Round(u, 1) },
                            { "v", Math.Round(v, 1) },
                            { "oz", Math.Round((double)pin.Z, 1) },
                            { "indoor_Tavern", "" },
                            { "quests", nQuests },
                            { "turn_In_Quests", nTurnIns },
                            { "auto_TP_Quests", nAutoTp },
                            { "co_Located_Quests", coLoc }
                        });
                        totalNodes++;
                    }
                }

                // 2. Indoor-tavern quest givers for quests belonging to this hub!
                foreach (var qRaw in hubQuests) {
                    var qd = (Dictionary<string, object>)qRaw;
                    string qn = (string)qd["name"];
                    string qnn = Norm(qn);
                    if (!questNormToNpcDid.ContainsKey(qnn)) continue;
                    uint n70 = questNormToNpcDid[qnn];
                    if (placedNpcDids.Contains(n70) || !indoorAreaByNpcDid.ContainsKey(n70)) continue;
                    string tavArea = indoorAreaByNpcDid[n70];
                    // Match to one of this hub's outdoor Tavern POIs
                    Dictionary<string, object> matchedTav = null;
                    foreach (var tRaw in taverns) {
                        var td = (Dictionary<string, object>)tRaw;
                        string tNm = (string)td["name"];
                        if (tNm.IndexOf(tavArea, StringComparison.OrdinalIgnoreCase) >= 0 ||
                            tavArea.IndexOf(tNm.Replace("The ", ""), StringComparison.OrdinalIgnoreCase) >= 0 ||
                            (tavArea.IndexOf("Lobster", StringComparison.OrdinalIgnoreCase) >= 0 && tNm.IndexOf("Lobster", StringComparison.OrdinalIgnoreCase) >= 0) ||
                            (tavArea.IndexOf("Dinghy", StringComparison.OrdinalIgnoreCase) >= 0 && tNm.IndexOf("Dinghy", StringComparison.OrdinalIgnoreCase) >= 0) ||
                            (tavArea.IndexOf("Wavecrest", StringComparison.OrdinalIgnoreCase) >= 0 && tNm.IndexOf("Wavecrest", StringComparison.OrdinalIgnoreCase) >= 0) ||
                            (tavArea.IndexOf("Anvilfire", StringComparison.OrdinalIgnoreCase) >= 0 && tNm.IndexOf("Anvilfire", StringComparison.OrdinalIgnoreCase) >= 0) ||
                            (tavArea.IndexOf("Phoenix", StringComparison.OrdinalIgnoreCase) >= 0 && tNm.IndexOf("Phoenix", StringComparison.OrdinalIgnoreCase) >= 0) ||
                            (tavArea.IndexOf("Golden Wing", StringComparison.OrdinalIgnoreCase) >= 0 && tNm.IndexOf("Golden Wing", StringComparison.OrdinalIgnoreCase) >= 0) ||
                            (tavArea.IndexOf("Hammer", StringComparison.OrdinalIgnoreCase) >= 0 && tNm.IndexOf("Hammer", StringComparison.OrdinalIgnoreCase) >= 0) ||
                            (tavArea.IndexOf("Flagon", StringComparison.OrdinalIgnoreCase) >= 0 && tNm.IndexOf("Flagon", StringComparison.OrdinalIgnoreCase) >= 0)) {
                            matchedTav = td; break;
                        }
                    }
                    if (matchedTav == null) continue;
                    placedNpcDids.Add(n70);
                    var nInfo = npcDidToInfo[n70];
                    string npcName = (string)nInfo["name"];
                    double tu = Convert.ToDouble(matchedTav["u"]) + 6.0;
                    double tv = Convert.ToDouble(matchedTav["v"]) - 6.0;
                    hubNodeList.Add(new Dictionary<string, object> {
                        { "name", npcName },
                        { "u", Math.Round(tu, 1) },
                        { "v", Math.Round(tv, 1) },
                        { "oz", Math.Round(Convert.ToDouble(matchedTav["oz"]), 1) },
                        { "indoor_Tavern", (string)matchedTav["name"] },
                        { "quests", (List<string>)nInfo["quests"] },
                        { "turn_In_Quests", (List<string>)nInfo["turn_In_Quests"] },
                        { "auto_TP_Quests", (List<string>)nInfo["auto_TP_Quests"] },
                        { "co_Located_Quests", new List<string>() }
                    });
                    totalNodes++;
                    totalIndoorMapped++;
                }

                if (hubNodeList.Count > 0) hubGiversOut[hid] = hubNodeList;
            }

            // Write JavaScript/dat_Quest_Givers.js (sanitized, human-clean public-facing data!)
            var sb = new StringBuilder();
            sb.AppendLine("/* Quest Bestower NPC Coordinates, Minimum Bestow Levels, Sharing Rules & Chain Turn-In Dependencies */");
            sb.Append("const DDO_QUEST_BESTOW_RULES = ");
            sb.Append(ser.Serialize(rulesByNorm));
            sb.AppendLine(";");
            sb.Append("const DDO_HUB_QUEST_GIVERS = ");
            sb.Append(ser.Serialize(hubGiversOut));
            sb.AppendLine(";");
            File.WriteAllText(outJsPath, sb.ToString(), new UTF8Encoding(false));

            Console.WriteLine(string.Format("Generated JavaScript/dat_Quest_Givers.js: {0} quest rules, {1} hubs, {2} Quest-Giver NPC nodes ({3} mapped via indoor Tavern doors)",
                rulesByNorm.Count, hubGiversOut.Count, totalNodes, totalIndoorMapped));
            foreach (var kv in hubGiversOut)
                Console.WriteLine(string.Format("  {0,-24} : {1,2} Quest-Giver NPC nodes", kv.Key, kv.Value.Count));
        }
    }
}
'@
Add-Type -TypeDefinition $cs -ReferencedAssemblies @("System.Web.Extensions.dll") -Language CSharp
[DatQuestGiverBuilder]::Build($ddo, $metaJsonPath, $qBaseJsonPath, $outJsPath)
Remove-Item $metaJsonPath, $qBaseJsonPath -ErrorAction SilentlyContinue
