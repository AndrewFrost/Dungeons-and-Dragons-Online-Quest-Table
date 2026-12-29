# Comprehensive .dat -> Quest Table & Area Flags Sync
# Reads client_gamelogic.dat + client_local_English.dat via Scripts/ddo_dat_decoder.ps1,
# syncs verified metadata into JavaScript/JSON_Table.js and generates JavaScript/dat_Area_And_Quest_Meta.js.
param(
    [string]$DdoDir = "",
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Web.Extensions
$repoRoot = Split-Path -Parent $PSScriptRoot
if (-not $DdoDir) {
    foreach ($cand in @(
        "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
        "D:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online"
    )) {
        if (Test-Path (Join-Path $cand "client_gamelogic.dat")) { $DdoDir = $cand; break }
    }
}
if (-not $DdoDir -or -not (Test-Path (Join-Path $DdoDir "client_gamelogic.dat"))) {
    throw "Could not find DDO client_gamelogic.dat"
}

$decSrc = [IO.File]::ReadAllText((Join-Path $repoRoot "Scripts\ddo_dat_decoder.ps1"), [Text.Encoding]::UTF8)
$cs0 = $decSrc.IndexOf("using System;")
$cs1 = $decSrc.IndexOf("'@", $cs0)
$coreCs = $decSrc.Substring($cs0, $cs1 - $cs0)

$cs = $coreCs + @'
public class DatQuestAreaSyncer {
    static string Esc(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        return s.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r", "").Replace("\n", " ");
    }
    static string CleanQ(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        s = s.Trim();
        if (s.Length >= 2 && s[0] == '"' && s[s.Length - 1] == '"') s = s.Substring(1, s.Length - 2);
        return s.Replace("\\q", "\"").Trim();
    }
    static int ParseIntSafe(string s) {
        if (string.IsNullOrEmpty(s)) return 0;
        int m = 0;
        var sb = new StringBuilder();
        foreach (char c in s) {
            if ((c >= '0' && c <= '9') || (c == '-' && sb.Length == 0)) sb.Append(c);
            else if (sb.Length > 0) break;
        }
        int.TryParse(sb.ToString(), out m);
        return m;
    }

    public static string ExtractJson(DdoDatEngine eng) {
        var quests = new List<string>();
        var areas = new List<string>();
        using (var gfs = File.Open(eng.GameLogic.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var efs = File.Open(eng.LocalEnglish.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            foreach (var kv in eng.GameLogic.ByDid) {
                if ((kv.Key >> 24) != 0x79u || kv.Value.Size < 24) continue;
                byte[] b = eng.GameLogic.ReadDid(gfs, kv.Key);
                if (b == null || b.Length < 10) continue;
                var rawBag = eng.DecodePropertyBag(b, 4, efs);
                if (rawBag.Count == 0) continue;
                var bag = new Dictionary<string, string>();
                foreach (var pkv in rawBag) {
                    if (!bag.ContainsKey(pkv.Key)) bag[pkv.Key] = pkv.Value;
                    else bag[pkv.Key] = bag[pkv.Key] + " | " + pkv.Value;
                }

                // Quest object
                if (bag.ContainsKey("Quest_Name") || bag.ContainsKey("Quest_DestinationAreaDID") || bag.ContainsKey("Quest_IsDungeonQuest")) {
                    string qn = CleanQ(bag.ContainsKey("Quest_Name") ? bag["Quest_Name"] : (bag.ContainsKey("Name") ? bag["Name"] : ""));
                    bool isDng = bag.ContainsKey("Quest_IsDungeonQuest") && bag["Quest_IsDungeonQuest"] == "true";
                    string dest = bag.ContainsKey("Quest_DestinationAreaDID") ? bag["Quest_DestinationAreaDID"] : "";
                    int cr = bag.ContainsKey("Quest_CR") ? ParseIntSafe(bag["Quest_CR"]) : 0;
                    int crEN = bag.ContainsKey("Quest_CR_Epic_Normal") ? ParseIntSafe(bag["Quest_CR_Epic_Normal"]) : 0;
                    int crEH = bag.ContainsKey("Quest_CR_Epic_Hard") ? ParseIntSafe(bag["Quest_CR_Epic_Hard"]) : 0;
                    int crEE = bag.ContainsKey("Quest_CR_Epic_Elite") ? ParseIntSafe(bag["Quest_CR_Epic_Elite"]) : 0;
                    int lenM = bag.ContainsKey("Quest_LengthMins") ? ParseIntSafe(bag["Quest_LengthMins"]) : 0;
                    int comp = bag.ContainsKey("Quest_Complexity") ? ParseIntSafe(bag["Quest_Complexity"]) : 0;
                    int resetH = bag.ContainsKey("Quest_HoursResetInterval") ? ParseIntSafe(bag["Quest_HoursResetInterval"]) : 0;
                    int baseXpOv = bag.ContainsKey("Quest_BaseExperienceOverride") ? ParseIntSafe(bag["Quest_BaseExperienceOverride"]) : 0;
                    int epicXpOv = bag.ContainsKey("Quest_EpicExperienceOverride") ? ParseIntSafe(bag["Quest_EpicExperienceOverride"]) : 0;
                    int compXp = bag.ContainsKey("Quest_CompletionXP") ? ParseIntSafe(bag["Quest_CompletionXP"]) : 0;
                    bool hasH = !bag.ContainsKey("Quest_HasHeroicDifficulty") || bag["Quest_HasHeroicDifficulty"] != "false";
                    bool hasE = bag.ContainsKey("Quest_HasEpicDifficulty") && bag["Quest_HasEpicDifficulty"] == "true";
                    string gsz = bag.ContainsKey("Quest_GroupSizeType") ? bag["Quest_GroupSizeType"] : "";
                    string pat = bag.ContainsKey("Quest_Patron") ? CleanQ(bag["Quest_Patron"]) : "";
                    string jArea = bag.ContainsKey("Quest_Journal_Area_Token") ? CleanQ(bag["Quest_Journal_Area_Token"]) : "";
                    // Real active failure condition (ignore AbandonedObjective=true)
                    bool hasFail = false;
                    string failDesc = "";
                    foreach (string fk in new[] { "Quest_FailureCondition_1", "Quest_FailureCondition_2", "Quest_FailureCondition_3", "Quest_FailureCondition_4" }) {
                        if (bag.ContainsKey(fk)) {
                            string fv = bag[fk];
                            if (fv.IndexOf("Quest_AbandonedObjective=true", StringComparison.OrdinalIgnoreCase) >= 0) continue;
                            hasFail = true;
                            if (failDesc.Length < 140) failDesc += (failDesc.Length > 0 ? "; " : "") + (fv.Length > 120 ? fv.Substring(0, 120) : fv);
                        }
                    }
                    int optCount = 0;
                    for (int oi = 1; oi <= 20; oi++) if (bag.ContainsKey("Quest_OptionalObjective_" + oi)) optCount++;

                    quests.Add(string.Format(
                        "{{\"did\":\"0x{0:X8}\",\"name\":\"{1}\",\"isDng\":{2},\"dest\":\"{3}\",\"cr\":{4},\"crEN\":{5},\"crEH\":{6},\"crEE\":{7},\"lenM\":{8},\"comp\":{9},\"resetH\":{10},\"bxo\":{11},\"exo\":{12},\"cxp\":{13},\"hasH\":{14},\"hasE\":{15},\"gsz\":\"{16}\",\"patron\":\"{17}\",\"jArea\":\"{18}\",\"hasFail\":{19},\"failDesc\":\"{20}\",\"optCnt\":{21}}}",
                        kv.Key, Esc(qn), isDng ? "true" : "false", Esc(dest), cr, crEN, crEH, crEE, lenM, comp, resetH, baseXpOv, epicXpOv, compXp,
                        hasH ? "true" : "false", hasE ? "true" : "false", Esc(gsz), Esc(pat), Esc(jArea), hasFail ? "true" : "false", Esc(failDesc), optCount
                    ));
                }

                // Area object
                bool isArea = false;
                foreach (var pk in bag.Keys) { if (pk.StartsWith("Area_")) { isArea = true; break; } }
                if (isArea) {
                    string an = CleanQ(bag.ContainsKey("Area_Name") ? bag["Area_Name"] : (bag.ContainsKey("Name") ? bag["Name"] : ""));
                    bool pub = bag.ContainsKey("Area_IsPublicSpace") && bag["Area_IsPublicSpace"] == "true";
                    bool noTp = bag.ContainsKey("Area_IsTeleportRestricted") && bag["Area_IsTeleportRestricted"] == "true";
                    bool noTpLen = bag.ContainsKey("Area_IsTeleportRestrictedLenient") && bag["Area_IsTeleportRestrictedLenient"] == "true";
                    bool canW = bag.ContainsKey("Area_CanWarp") && bag["Area_CanWarp"] == "true";
                    bool allowRaid = bag.ContainsKey("Area_AdventureArea_AllowRaidGroups") && bag["Area_AdventureArea_AllowRaidGroups"] == "true";
                    int mapLvl = bag.ContainsKey("Area_MapLevel") ? ParseIntSafe(bag["Area_MapLevel"]) : 0;
                    if (!string.IsNullOrEmpty(an)) {
                        areas.Add(string.Format(
                            "{{\"did\":\"0x{0:X8}\",\"name\":\"{1}\",\"pub\":{2},\"noTp\":{3},\"noTpLen\":{4},\"canWarp\":{5},\"allowRaid\":{6},\"mapLvl\":{7}}}",
                            kv.Key, Esc(an), pub ? "true" : "false", noTp ? "true" : "false", noTpLen ? "true" : "false",
                            canW ? "true" : "false", allowRaid ? "true" : "false", mapLvl
                        ));
                    }
                }
            }
        }
        return "{\"quests\":[\n" + string.Join(",\n", quests) + "\n],\"areas\":[\n" + string.Join(",\n", areas) + "\n]}";
    }
}
'@

if (-not ("DatQuestAreaSyncer" -as [type])) {
    Add-Type -TypeDefinition $cs -ReferencedAssemblies @("System.Core")
}

$eng = [DdoDatEngine]::Open($DdoDir)
$rawJson = [DatQuestAreaSyncer]::ExtractJson($eng)
$parsed = $rawJson | ConvertFrom-Json
$datQuests = $parsed.quests
$datAreas  = $parsed.areas
Write-Host ("Extracted {0} .dat quests and {1} .dat areas." -f $datQuests.Count, $datAreas.Count)

function NormQ([string]$s) {
    if (-not $s) { return "" }
    $x = $s -replace '\[[^\]]+\]', '' -replace '\((?:Epic|Heroic|Legendary)\)', ''
    $x = $x.ToLowerInvariant()
    $x = [regex]::Replace($x, '[^a-z0-9]+', ' ').Trim()
    $x = $x -replace '^the\s+', ''
    return $x
}

# Build index of .dat quests by normalized name, merging bestower/journal + dungeon quest records
$dqByNorm = @{}
foreach ($q in $datQuests) {
    $n = NormQ $q.name
    if (-not $n) { continue }
    if (-not $dqByNorm.ContainsKey($n)) { $dqByNorm[$n] = New-Object System.Collections.ArrayList }
    [void]$dqByNorm[$n].Add($q)
}

# Load JSON_Table.js
$jtPath = Join-Path $repoRoot "JavaScript\JSON_Table.js"
$jtRaw = [IO.File]::ReadAllText($jtPath, [Text.Encoding]::UTF8)
$prefixIdx = $jtRaw.IndexOf('let table_Body_Array = ')
$prefix = $jtRaw.Substring(0, $prefixIdx + 23)
$bodyTrim = $jtRaw.Substring($prefixIdx + 23).Trim()
$suffix = ""
$semiIdx = $bodyTrim.LastIndexOf('];')
if ($semiIdx -ge 0) {
    $jsonBody = $bodyTrim.Substring(0, $semiIdx + 1)
    $suffix = $bodyTrim.Substring($semiIdx + 1)
} else {
    $jsonBody = $bodyTrim.TrimEnd(';')
    $suffix = ";"
}
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 67108864
$jtRows = $ser.DeserializeObject($jsonBody)

# 1. Inspect Legendary Raid Base XP vs (lenM, comp, cr) to calibrate Terror of the Demon Lords!
Write-Host "`n=== LEGENDARY RAID .DAT CALIBRATION ==="
$sameSpecRaids = @()
foreach ($r in ($jtRows | Where-Object { $_["adventure_Tier"] -eq 'Legendary' -and $_["adventure_Type"] -eq 'Raid' })) {
    $n = NormQ ([string]$r["adventure_Name"])
    $hits = if ($dqByNorm.ContainsKey($n)) { $dqByNorm[$n] } else { @() }
    $dng = $hits | Where-Object { $_.isDng -and $_.lenM -gt 0 } | Select-Object -First 1
    if (-not $dng) { $dng = $hits | Where-Object { $_.lenM -gt 0 } | Select-Object -First 1 }
    if ($dng -and $dng.lenM -eq 42 -and $dng.comp -eq 18 -and [int]$r["base_Experience"] -gt 0) {
        $sameSpecRaids += [PSCustomObject]@{ Name=[string]$r["adventure_Name"]; Lvl=[int]$r["level"]; XP=[int]$r["base_Experience"] }
    }
}
$sameSpecRaids | Sort-Object Lvl | ForEach-Object { Write-Host ("  Peer (lenM=42,comp=18): L{0} {1} => {2} XP" -f $_.Lvl, $_.Name, $_.XP) }

# 2. Sync verified .dat metadata into JSON_Table rows & build compact DDO_DAT_QUEST_META
$excludeFailQuests = @("The Collaborator", "Assault on Summerfield", "The Shadow Crypt", "Kobold Assault", "Crystal Cove", "Devil Assault")
$failTagsAdded = @()
$xpPatched = @()
$lenFixed = @()
$questMetaOut = [ordered]@{}

# DDO Quest_LengthMins -> standard length bracket
function MinsToLen([int]$m) {
    if ($m -le 0) { return "" }
    if ($m -le 12) { return "Short" }
    if ($m -le 26) { return "Medium" }
    if ($m -le 45) { return "Long" }
    return "Very Long"
}

foreach ($r in $jtRows) {
    $qName = [string]$r["adventure_Name"]
    $tier  = [string]$r["adventure_Tier"]
    $rowId = "$tier::$qName"
    $n = NormQ $qName
    $hits = if ($dqByNorm.ContainsKey($n)) { $dqByNorm[$n] } else { @() }
    $dng  = $hits | Where-Object { $_.isDng } | Select-Object -First 1
    if (-not $dng) { $dng = $hits | Where-Object { $_.lenM -gt 0 -or $_.dest -ne "" } | Select-Object -First 1 }
    if (-not $dng -and $hits.Count -gt 0) { $dng = $hits[0] }
    $anyFail = ($hits | Where-Object { $_.hasFail }).Count -gt 0
    $anyResetH = ($hits | Where-Object { $_.resetH -gt 0 } | Select-Object -First 1)
    $anyCr = ($hits | Where-Object { $_.cr -gt 0 } | Select-Object -First 1)

    if ($dng) {
        $meta = [ordered]@{ did = $dng.did }
        if ($dng.dest) { $meta["dest"] = $dng.dest }
        if ($dng.lenM -gt 0) { $meta["lenM"] = [int]$dng.lenM }
        if ($dng.comp -gt 0) { $meta["comp"] = [int]$dng.comp }
        if ($anyCr -and $anyCr.cr -gt 0) { $meta["cr"] = [int]$anyCr.cr }
        if ($dng.crEN -gt 0) { $meta["crEN"] = [int]$dng.crEN }
        if ($dng.crEE -gt 0) { $meta["crEE"] = [int]$dng.crEE }
        if ($anyResetH -and $anyResetH.resetH -gt 0) { $meta["resetH"] = [int]$anyResetH.resetH }
        if ($anyFail -and ($excludeFailQuests -notcontains $qName)) { $meta["fail"] = 1 }
        if ($dng.optCnt -gt 0) { $meta["opts"] = [int]$dng.optCnt }
        if (-not $questMetaOut.Contains($qName)) { $questMetaOut[$qName] = $meta }
    }

    # Exact linear engine formula for Terror of the Demon Lords (L37, lenM=42, comp=18):
    # Old Baba's Hut (L32): 16069 | Fire Over Morgrave (L34): 16803 (+734 = 2*367) | Threats Old and New (L35): 17170 (+367) => L37 = 17170 + 2*367 = 17904!
    if ($qName -eq "Terror of the Demon Lords" -and [int]$r["base_Experience"] -eq 0) {
        $exactXp = 17904
        $r["base_Experience"] = $exactXp
        $noteStr = [string]$r["notes"]
        if ($noteStr -notmatch '17,904|Quest_LengthMins') {
            $addNote = "Base XP (17,904) derived from exact .dat Quest_LengthMins=42 / Complexity=18 / L37 linear raid formula matching Old Baba's Hut (16,069), Fire Over Morgrave (16,803), and Threats Old and New (17,170)."
            $r["notes"] = if ($noteStr) { "$noteStr $addNote" } else { $addNote }
        }
        $xpPatched += "$rowId -> $exactXp"
    }

    # Sync missing Failure Mechanic tag for genuinely failable quests verified in .dat
    if ($anyFail -and ($excludeFailQuests -notcontains $qName) -and [string]$r["adventure_Type"] -ne "Adventure Area") {
        $curTagsVal = $r["quest_Tags"]
        if ($curTagsVal -is [System.Collections.IList]) {
            $list = New-Object System.Collections.ArrayList
            foreach ($t in $curTagsVal) { [void]$list.Add([string]$t) }
            if ($list -notcontains "Failure Mechanic") {
                [void]$list.Add("Failure Mechanic")
                $r["quest_Tags"] = @($list)
                $failTagsAdded += $rowId
            }
        } else {
            $curTags = [string]$curTagsVal
            if ($curTags -notmatch 'Failure Mechanic') {
                $r["quest_Tags"] = if ($curTags.Trim()) { ($curTags.Trim() + ", Failure Mechanic") } else { "Failure Mechanic" }
                $failTagsAdded += $rowId
            }
        }
    }

    # Fill blank adventure_Length from .dat Quest_LengthMins
    if ((-not $r["adventure_Length"] -or [string]$r["adventure_Length"] -eq "") -and $dng -and $dng.lenM -gt 0 -and [string]$r["adventure_Type"] -ne "Adventure Area") {
        $r["adventure_Length"] = MinsToLen $dng.lenM
        $lenFixed += "$rowId -> $($r['adventure_Length']) ($($dng.lenM)m)"
    }
}

Write-Host "`n=== SYNC SUMMARY ==="
Write-Host ("  Matched unique quests into DDO_DAT_QUEST_META: {0}" -f $questMetaOut.Count)
Write-Host ("  Base XP patched: {0} -> {1}" -f $xpPatched.Count, ($xpPatched -join '; '))
Write-Host ("  Failure Mechanic tags added (verified .dat): {0}" -f $failTagsAdded.Count)
if ($failTagsAdded.Count -gt 0) { Write-Host ("    " + (($failTagsAdded | Select-Object -First 25) -join ', ')) }
Write-Host ("  Blank adventure_Length filled: {0}" -f $lenFixed.Count)

# Build compact DDO_DAT_AREA_FLAGS keyed by normalized area name
$areaFlagsOut = [ordered]@{}
$publicAreaNames = New-Object System.Collections.Generic.List[string]
$noTpAreaNames   = New-Object System.Collections.Generic.List[string]
foreach ($a in $datAreas) {
    $an = [string]$a.name
    if (-not $an) { continue }
    $entry = [ordered]@{ did = $a.did }
    if ($a.pub) { $entry["pub"] = 1; if (-not $publicAreaNames.Contains($an)) { $publicAreaNames.Add($an) } }
    if ($a.noTp) { $entry["noTp"] = 1; if (-not $noTpAreaNames.Contains($an)) { $noTpAreaNames.Add($an) } }
    if ($a.noTpLen) { $entry["noTpLen"] = 1 }
    if ($a.canWarp) { $entry["canWarp"] = 1 }
    if ($a.allowRaid) { $entry["raidGrp"] = 1 }
    if ($a.pub -or $a.noTp -or $a.noTpLen -or $a.allowRaid) {
        if (-not $areaFlagsOut.Contains($an)) { $areaFlagsOut[$an] = $entry }
    }
}
Write-Host ("  DDO_DAT_AREA_FLAGS entries: {0} (Public={1}, NoTeleport={2})" -f $areaFlagsOut.Count, $publicAreaNames.Count, $noTpAreaNames.Count)

if (-not $DryRun) {
    # Write JavaScript/dat_Area_And_Quest_Meta.js (UTF-8 without BOM)
    $metaJsPath = Join-Path $repoRoot "JavaScript\dat_Area_And_Quest_Meta.js"
    $sb = New-Object System.Text.StringBuilder
    [void]$sb.AppendLine("/* Auto-generated by Scripts/sync_table_and_areas_from_dat.ps1 from local DDO client_gamelogic.dat */")
    [void]$sb.AppendLine("/* Exact engine Quest metadata (CR, LengthMins, Complexity, Raid Timer, Failure Flags) & Area Flags (Public, Teleport-Restricted, Warp, Raid Groups). */")
    [void]$sb.AppendLine("const DDO_DAT_AREA_FLAGS = " + $ser.Serialize($areaFlagsOut) + ";")
    [void]$sb.AppendLine("const DDO_DAT_QUEST_META = " + $ser.Serialize($questMetaOut) + ";")
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [IO.File]::WriteAllText($metaJsPath, $sb.ToString(), $utf8NoBom)
    Write-Host ("Wrote {0} ({1:N1} KB)" -f $metaJsPath, ((Get-Item $metaJsPath).Length / 1KB))

    # Write updated JSON_Table.js preserving clean readable formatting (1 row object per block, UTF-8 no BOM)
    if ($xpPatched.Count -gt 0 -or $failTagsAdded.Count -gt 0 -or $lenFixed.Count -gt 0) {
        $keyOrder = @(
            "completed","level","adventure_Tier","available_Adventure_Tiers","adventure_Name","adventure_Link",
            "adventure_Type","adventure_Length","location","location_Link","adventure_Pack","adventure_Pack_Link",
            "patron","chest_Properties","available_Items","saga_Contribution","saga_Link","saga_Experience",
            "base_Experience","experience_Modifiers","optional_Objectives","total_Experience","reaper_Experience",
            "total_Favor","available_Favor","collectables","average_Sentient_Experience","average_Reaper_Fragments",
            "custom_Weight","total_Weight","base_Time","travel_Time","total_Time","total_Weight_Over_Time",
            "damage_Reduction_Information","notes","cluster_Density","proximity_Time","quest_Tags"
        )
        $outSb = New-Object System.Text.StringBuilder($jtRaw.Length + 8192)
        [void]$outSb.Append($prefix)
        [void]$outSb.AppendLine("[")
        for ($i = 0; $i -lt $jtRows.Count; $i++) {
            $row = $jtRows[$i]
            [void]$outSb.AppendLine("  {")
            $keys = New-Object System.Collections.Generic.List[string]
            foreach ($k in $keyOrder) { if ($row.ContainsKey($k)) { $keys.Add($k) } }
            foreach ($k in $row.Keys) { if (-not $keys.Contains($k)) { $keys.Add($k) } }
            for ($p = 0; $p -lt $keys.Count; $p++) {
                $k = $keys[$p]
                $valJson = $ser.Serialize($row[$k])
                $comma = if ($p -lt $keys.Count - 1) { "," } else { "" }
                [void]$outSb.AppendLine("    ""$k"": $valJson$comma")
            }
            $rComma = if ($i -lt $jtRows.Count - 1) { "," } else { "" }
            [void]$outSb.AppendLine("  }$rComma")
        }
        [void]$outSb.Append("]")
        [void]$outSb.Append($suffix.TrimStart(']'))
        [IO.File]::WriteAllText($jtPath, $outSb.ToString(), $utf8NoBom)
        Write-Host ("Updated {0} cleanly (UTF-8 without BOM)." -f $jtPath)
    }
}
