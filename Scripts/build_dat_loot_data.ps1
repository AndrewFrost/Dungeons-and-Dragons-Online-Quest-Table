<#
.SYNOPSIS
    Extracts authoritative loot tables, per-difficulty drop rates, PostAdder behavior,
    Mythic/Reaper mutation odds, Reaper Forge fragment crunching rules, and Sentient XP
    eligibility directly from DDO's local client_gamelogic.dat, generates JavaScript/dat_Loot_Data.js,
    and synchronizes JavaScript/JSON_Table.js chest rates, drop channels, item weights, and
    Non_Sentient_Equipment / ML fixes.
#>
param(
    [switch]$DryRun,
    [string]$DdoDir = "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online"
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$tablePath = Join-Path $repoRoot "JavaScript\JSON_Table.js"
$outDatJsPath = Join-Path $repoRoot "JavaScript\dat_Loot_Data.js"
$decSrc = [IO.File]::ReadAllText((Join-Path $repoRoot "Scripts\ddo_dat_decoder.ps1"))
$cs0 = $decSrc.IndexOf("using System;")
$cs1 = $decSrc.IndexOf("'@", $cs0)
$coreCs = $decSrc.Substring($cs0, $cs1 - $cs0)

$rawTable = [IO.File]::ReadAllText($tablePath, [System.Text.Encoding]::UTF8)
$marker = "let table_Body_Array = ["
$mIdx = $rawTable.IndexOf($marker)
if ($mIdx -lt 0) { throw "Could not find table_Body_Array in JSON_Table.js" }
$endIdx = $rawTable.LastIndexOf("]")
$tablePrefix = $rawTable.Substring(0, $mIdx + $marker.Length - 1)
$tableSuffix = $rawTable.Substring($endIdx + 1)
$jsonText = $rawTable.Substring($mIdx + $marker.Length - 1, $endIdx - ($mIdx + $marker.Length - 1) + 1)

$tmpDir = Join-Path $env:TEMP "ddo_loot_sync"
if (-not (Test-Path $tmpDir)) { New-Item -ItemType Directory -Path $tmpDir | Out-Null }
$tmpInJson = Join-Path $tmpDir "in_table.json"
$tmpOutTableJson = Join-Path $tmpDir "out_table.json"
$tmpOutDatJs = Join-Path $tmpDir "out_dat_loot_data.js"
[IO.File]::WriteAllText($tmpInJson, $jsonText, [System.Text.Encoding]::UTF8)

$builderCs = $coreCs + @'
public class DatItemRec {
    public uint Did;
    public string RawName = "", CleanName = "", NormName = "";
    public int BaseLevel, UsageML, UsageMLOv, UsageMLDes, EffML;
    public string WeenieType = "", TreasureType = "", CompatSlot = "";
    public bool IsMinorArtifact, HasSXPOv, IsFiligree;
    public int SXPOv;
    public string FiligreeSet = "";
    public string WeaponType = "";
}

public class TE_Sync {
    public int Pct;
    public List<uint> Entities = new List<uint>();
    public List<uint> Mutations = new List<uint>();
    public List<string> Quantities = new List<string>();
}

public class LT_Sync {
    public uint Did;
    public string PostAdder = "";
    public uint EasyDid, MedDid, HardDid;
    public Dictionary<string, List<TE_Sync>> Arrays = new Dictionary<string, List<TE_Sync>>();
}

public class LeafStat {
    public double Prob;
    public double RegProb;
    public double RareProb;
    public bool HasReaper29, HasReaper2B;
    public bool HasMythic;
    public int MythicBaseElitePct;
    public int MythicTier2SharePct;
    public string MythicSlot = "";
    public bool WrongSlotMythic;
    public double NonMythicSplitProb;
    public double MythicSplitProb;
    public int RollIndex = -1;
}

public class RollChannelEval {
    public int RollIndex;
    public double[] GateRates = new double[5]; // C, N, H, E, R
    public int PostAdderSign; // +1, 0, -1
    public bool IsSharnFiligree;
    public bool IsFiligreeRoll;
    public bool IsMinorArtifactRoll;
    public double RareSubRate; // e.g. 0.05 or 0.06 inside Roll 1
    public uint RareSubDid;
    public double[] MythicSplitRates; // null or [C,N,H,E,R] mythic-branch share if legacy [Non-Mythic|Mythic] wrapper
    public Dictionary<uint, LeafStat>[] DiffLeaves = new Dictionary<uint, LeafStat>[5];
}

public class DatLootDataBuilder {
    static readonly string[] DIFFS = new[] { "Casual", "Normal", "Hard", "Elite", "Reaper" };

    static readonly HashSet<string> SLOT_SPECIFIC_COMPAT = new HashSet<string> {
        "0xC0000400", // Gloves
        "0xC0000800", // Belt
        "0xC0001000", // Boots
        "Wrists",     // Armor (Body)
        "Ammo",       // Cloak
        "Armor",      // Goggles
        "0xC0000200", // Necklace
        "0xC0000080", // Bracers
        "Backpack"    // Ring
    };

    static readonly Dictionary<uint, Tuple<string, int, int>> MYTHIC_MUT_INFO = new Dictionary<uint, Tuple<string, int, int>> {
        // Universal modern Mythic tables (PA = Treasure_MythicDiceRollBonus): 33% EE, 10% Tier2 (+3/+4)
        { 0x70033868u, Tuple.Create("Head", 33, 10) },
        { 0x7003386Du, Tuple.Create("Bracers", 33, 10) },
        { 0x70033871u, Tuple.Create("Cloak", 33, 10) },
        { 0x70033873u, Tuple.Create("Belt", 33, 10) },
        { 0x70033874u, Tuple.Create("Goggles", 33, 10) },
        { 0x70033878u, Tuple.Create("Shield", 33, 10) },
        { 0x7003387Cu, Tuple.Create("Boots", 33, 10) },
        { 0x7003387Du, Tuple.Create("Gloves", 33, 10) },
        { 0x7003387Eu, Tuple.Create("Weapon", 33, 10) },
        { 0x7003387Fu, Tuple.Create("Necklace", 33, 10) },
        { 0x70033880u, Tuple.Create("Armor", 33, 10) },
        { 0x70033882u, Tuple.Create("Ring", 33, 10) },
        { 0x70033884u, Tuple.Create("Trinket", 33, 10) },
        // Legacy direct Mythic +1/+2/+3/+4 mutations (0x70027E68..0x70027E85)
        { 0x70027E68u, Tuple.Create("Legacy", 33, 10) },
        { 0x70027E69u, Tuple.Create("Legacy", 33, 10) },
        { 0x70027E6Au, Tuple.Create("Legacy", 33, 10) },
        { 0x70027E6Bu, Tuple.Create("Armor", 33, 10) },
        { 0x70027E6Cu, Tuple.Create("Legacy", 33, 10) },
        { 0x70027E6Du, Tuple.Create("Cloak", 33, 10) },
        { 0x70027E6Eu, Tuple.Create("Legacy", 33, 10) },
        { 0x70027E6Fu, Tuple.Create("Legacy", 33, 10) },
        { 0x70027E70u, Tuple.Create("Legacy", 33, 10) },
        { 0x70027E71u, Tuple.Create("Legacy", 33, 10) },
        { 0x70027E72u, Tuple.Create("Legacy", 33, 10) },
        { 0x70027E73u, Tuple.Create("Bracers", 33, 10) },
        { 0x70027E74u, Tuple.Create("Belt", 33, 10) },
        { 0x70027E75u, Tuple.Create("Weapon", 33, 10) },
        { 0x70027E76u, Tuple.Create("Shield", 33, 10) },
        { 0x70027E77u, Tuple.Create("Head", 33, 10) },
        { 0x70027E78u, Tuple.Create("Armor", 33, 10) },
        { 0x70027E79u, Tuple.Create("Shield", 33, 10) },
        { 0x70027E7Au, Tuple.Create("Weapon+4", 33, 100) },
        { 0x70027E7Bu, Tuple.Create("Shield+4", 33, 100) },
        { 0x70027E7Cu, Tuple.Create("Head+3", 33, 100) },
        { 0x70027E7Du, Tuple.Create("Armor+3", 33, 100) },
        { 0x70027E7Eu, Tuple.Create("Accessory", 33, 10) },
        { 0x70027E7Fu, Tuple.Create("Accessory+3", 33, 100) },
        { 0x70027E80u, Tuple.Create("Accessory", 33, 10) },
        { 0x70027E81u, Tuple.Create("Accessory", 33, 10) },
        { 0x70027E82u, Tuple.Create("Accessory", 33, 10) },
        { 0x70027E83u, Tuple.Create("Accessory", 33, 10) },
        { 0x70027E84u, Tuple.Create("Accessory", 33, 10) },
        { 0x70027E85u, Tuple.Create("Accessory", 33, 10) }
    };

    static readonly HashSet<uint> MYTHIC_OMITTED_LEGACY_ITEMS = new HashSet<uint> {
        0x700263CAu, // Cursed Blade of Jack Jibbers
        0x7000B1BEu, // Quiver of Alacrity (Heroic)
        0x700266BAu, // Epic Quiver of Alacrity (check exact DID dynamically too!)
        0x70028A78u, // Epic Dynamistic Quiver
        0x70024F70u, // Golem's Heart
        0x70024F71u, // Deconstructor
        0x70015567u  // The Disciplinator
    };

    static string CleanStr(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        s = s.Replace("\r", "").Replace("\n", " ").Trim();
        s = System.Text.RegularExpressions.Regex.Replace(s, @"\[[A-Za-z0-9]+\]$", "").Trim();
        return s;
    }

    static readonly Dictionary<string, string> ITEM_NAME_ALIASES = new Dictionary<string, string> {
        { "toxic sash of drysvayla", "toxic sash of drysvalya" },
        { "legendary toxic sash of drysvayla", "legendary toxic sash of drysvalya" },
        { "epic crisis plate", "legendary crisis plate" },
        { "legendary alchemical battleaxe", "legendary alchemical battle axe" },
        { "fellblade (longsword)", "fellblade" },
        { "sapphire of good luck +1 (named)", "sapphire of good luck +1" },
        { "duergarcraft weapon/shield", "duergarcraft longsword" },
        { "legendary duergarcraft weapon/shield", "legendary duergarcraft longsword" },
        { "drow bastard sword of the weapon master", "drow bastard sword" },
        { "drow dagger of the weapon master", "drow dagger" },
        { "drow greataxe of the weapon master", "drow greataxe" },
        { "drow khopesh of the weapon master", "drow khopesh" },
        { "drow light mace of the weapon master", "drow light mace" },
        { "drow longsword of the weapon master", "drow longsword" },
        { "drow maul of the weapon master", "drow maul" },
        { "drow quarterstaff of the weapon master", "drow quarterstaff" },
        { "drow rapier of the weapon master", "drow rapier" },
        { "drow scimitar of the weapon master", "drow scimitar" },
        { "drow shortsword of the weapon master", "drow shortsword" },
        { "drow warhammer of the weapon master", "drow warhammer" },
        { "duergar waraxe of the weapon master", "duergar waraxe" },
        { "keeper of the crimson covenant", "dull dagger" }
    };

    static string NormBase(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        s = CleanStr(s).ToLowerInvariant();
        s = s.Replace("\u2019", "'").Replace("\u2018", "'").Replace("`", "'");
        s = System.Text.RegularExpressions.Regex.Replace(s, @"\s*\((?:level\s+\d+|heroic|epic|legendary|myth\s+drannor|historic|angular|round|falchion|handwraps|long\s+range|close\s+range)\)\s*$", "");
        s = System.Text.RegularExpressions.Regex.Replace(s, @"\s+", " ").Trim();
        string alias;
        if (ITEM_NAME_ALIASES.TryGetValue(s, out alias)) return alias;
        return s;
    }

    static string ShortItemKey(string link) {
        if (string.IsNullOrEmpty(link)) return "";
        int idx = link.IndexOf("/page/");
        return idx >= 0 ? link.Substring(idx + 6) : link;
    }

    static List<TE_Sync> ParseTA(byte[] b, ref int p, DdoDatEngine eng) {
        var list = new List<TE_Sync>();
        int cnt = BitConverter.ToInt32(b, p); p += 4;
        for (int i = 0; i < cnt; i++) {
            p += 4; var te = new TE_Sync();
            p++; int fc = DdoDatEngine.ReadCount(b, ref p);
            for (int f = 0; f < fc; f++) {
                uint k1 = BitConverter.ToUInt32(b, p); p += 8; var fd = eng.Schema[k1];
                if (fd.Name == "Treasure_Percentile") { te.Pct = BitConverter.ToInt32(b, p); p += 4; }
                else if (fd.Name == "Treasure_Entity_Array") {
                    int ec = BitConverter.ToInt32(b, p); p += 4;
                    for (int e = 0; e < ec; e++) {
                        p += 5; int efc = DdoDatEngine.ReadCount(b, ref p); uint ed = 0; string qty = "1";
                        for (int ef = 0; ef < efc; ef++) {
                            uint ek = BitConverter.ToUInt32(b, p); p += 8; var efd = eng.Schema[ek];
                            if (efd.Name == "Treasure_Entity") { ed = BitConverter.ToUInt32(b, p); p += 4; }
                            else if (efd.Name == "Treasure_Quantity") { int l = DdoDatEngine.ReadCount(b, ref p); qty = Encoding.ASCII.GetString(b, p, l); p += l; }
                            else eng.SkipTypedValue(b, ref p, efd.DataType, 0);
                        }
                        if (ed != 0) { te.Entities.Add(ed); te.Quantities.Add(qty); }
                    }
                } else if (fd.Name == "Treasure_Mutation_Array") {
                    int mc = BitConverter.ToInt32(b, p); p += 4;
                    for (int m = 0; m < mc; m++) {
                        p += 5; int mfc = DdoDatEngine.ReadCount(b, ref p); uint md = 0;
                        for (int mf = 0; mf < mfc; mf++) {
                            uint mk = BitConverter.ToUInt32(b, p); p += 8; var mfd = eng.Schema[mk];
                            if (mfd.Name == "Treasure_Mutation") { md = BitConverter.ToUInt32(b, p); p += 4; }
                            else eng.SkipTypedValue(b, ref p, mfd.DataType, 0);
                        }
                        if (md != 0) te.Mutations.Add(md);
                    }
                } else eng.SkipTypedValue(b, ref p, fd.DataType, 0);
            }
            list.Add(te);
        }
        return list;
    }

    static List<List<Tuple<int, TE_Sync>>> SplitRolls(List<TE_Sync> arr) {
        var rolls = new List<List<Tuple<int, TE_Sync>>>();
        if (arr == null || arr.Count == 0) return rolls;
        var cur = new List<Tuple<int, TE_Sync>>(); int prev = 0;
        for (int i = 0; i < arr.Count; i++) {
            if (arr[i].Pct <= prev && cur.Count > 0) {
                // Ignore trailing 1% empty dummy entries (e.g. Demogorgon Pct=1 empty entry)
                rolls.Add(cur);
                cur = new List<Tuple<int, TE_Sync>>();
                prev = 0;
            }
            cur.Add(Tuple.Create(arr[i].Pct - prev, arr[i]));
            prev = arr[i].Pct;
        }
        if (cur.Count > 0) {
            if (cur.Count == 1 && cur[0].Item1 == 1 && cur[0].Item2.Entities.Count == 0) {
                // Skip Demogorgon trailing Pct=1 empty entry
            } else {
                rolls.Add(cur);
            }
        }
        return rolls;
    }

    static LT_Sync ResolveDiffSibling(LT_Sync lt, bool isEpic, string diff, Dictionary<uint, LT_Sync> lts) {
        if (!isEpic && lt.Arrays.Count == 1 && lt.Arrays.ContainsKey("Treasure_Array")) {
            uint target = 0;
            if (diff == "Hard" && lt.MedDid != 0 && lt.MedDid != lt.Did) target = lt.MedDid;
            else if ((diff == "Elite" || diff == "Reaper") && lt.HardDid != 0 && lt.HardDid != lt.Did) target = lt.HardDid;
            if (target != 0 && lts.ContainsKey(target)) return lts[target];
        }
        return lt;
    }

    static List<TE_Sync> GetArrForDiff(LT_Sync lt, bool isEpic, string diff, Dictionary<uint, LT_Sync> lts) {
        lt = ResolveDiffSibling(lt, isEpic, diff, lts);
        string[] order;
        if (!isEpic) {
            if (diff == "Casual") order = new[] { "Treasure_Array_Casual", "Treasure_Array" };
            else if (diff == "Normal") order = new[] { "Treasure_Array" };
            else if (diff == "Hard") order = new[] { "Treasure_Array_Hard", "Treasure_Array" };
            else if (diff == "Elite") order = new[] { "Treasure_Array_Elite", "Treasure_Array_Hard", "Treasure_Array" };
            else order = new[] { "Treasure_Array_Reaper", "Treasure_Array_Elite", "Treasure_Array_Hard", "Treasure_Array" };
        } else {
            if (diff == "Casual") order = new[] { "Treasure_Array_Epic_Casual", "Treasure_Array_Epic", "Treasure_Array" };
            else if (diff == "Normal") order = new[] { "Treasure_Array_Epic", "Treasure_Array" };
            else if (diff == "Hard") order = new[] { "Treasure_Array_Epic_Hard", "Treasure_Array_Epic", "Treasure_Array" };
            else if (diff == "Elite") order = new[] { "Treasure_Array_Epic_Elite", "Treasure_Array_Epic_Hard", "Treasure_Array_Epic", "Treasure_Array" };
            else order = new[] { "Treasure_Array_Epic_Reaper", "Treasure_Array_Epic_Elite", "Treasure_Array_Epic_Hard", "Treasure_Array_Epic", "Treasure_Array" };
        }
        foreach (var k in order) {
            List<TE_Sync> arr;
            if (lt.Arrays.TryGetValue(k, out arr) && arr.Count > 0) return arr;
        }
        return null;
    }

    static void EvalSubtree(uint td, bool isEpic, string diff, double namedBonus, double mult,
                            bool inh29, bool inh2B, bool inhMy, int inhMyBase, int inhMyT2, string inhMySlot,
                            bool fromMythicBranch, bool fromRareSub, int rollIdx,
                            Dictionary<uint, LT_Sync> lts, Dictionary<uint, DatItemRec> items,
                            Dictionary<uint, LeafStat> outMap, int depth) {
        if (depth > 8 || mult <= 1e-9) return;
        LT_Sync lt;
        if (!lts.TryGetValue(td, out lt)) return;
        var arr = GetArrForDiff(lt, isEpic, diff, lts);
        if (arr == null) return;
        var rolls = SplitRolls(arr);
        bool isLegacyMythicWrapper = (lt.PostAdder == "Treasure_MythicDiceRollBonus" && rolls.Count == 1 && rolls[0].Count == 2);

        foreach (var roll in rolls) {
            double add = (lt.PostAdder == "Treasure_NamedDiceRollBonus") ? namedBonus : 0.0;
            int cum = 0;
            for (int i = 0; i < roll.Count; i++) {
                int lo = cum;
                int hi = cum + roll[i].Item1;
                cum = hi;
                double uLo = Math.Max(0.0, Math.Min(100.0, lo - add));
                double uHi = (i == roll.Count - 1) ? 100.0 : Math.Max(0.0, Math.Min(100.0, hi - add));
                double p = Math.Max(0.0, (uHi - uLo) / 100.0);
                if (p <= 0) continue;
                var te = roll[i].Item2;
                bool r29 = inh29 || te.Mutations.Contains(0x7002DF29u);
                bool r2B = inh2B || te.Mutations.Contains(0x7002DF2Bu);
                bool my = inhMy;
                int myBase = inhMyBase, myT2 = inhMyT2;
                string mySlot = inhMySlot;
                foreach (uint m in te.Mutations) {
                    Tuple<string, int, int> mi;
                    if (MYTHIC_MUT_INFO.TryGetValue(m, out mi)) {
                        my = true; mySlot = mi.Item1;
                        if (mi.Item2 > myBase) myBase = mi.Item2;
                        if (mi.Item3 > myT2) myT2 = mi.Item3;
                    } else if (lts.ContainsKey(m) && lts[m].PostAdder == "Treasure_MythicDiceRollBonus") {
                        my = true; if (mySlot == "") mySlot = "Mythic";
                        if (33 > myBase) myBase = 33;
                        if (10 > myT2) myT2 = 10;
                    }
                }
                bool isMyBr = fromMythicBranch || (isLegacyMythicWrapper && i == 1);
                if (isLegacyMythicWrapper && i == 1) {
                    my = true;
                    myBase = roll[i].Item1; // exact wrapper % on this difficulty
                    if (myT2 == 0) myT2 = 10;
                }
                // Detect modern rare sub-table ONLY outside Mythic branches:
                // Last bucket (1..12%) pointing to a sub-table when roll has >= 2 non-empty buckets and preceding bucket is larger
                bool isRareBr = fromRareSub;
                if (!isRareBr && !fromMythicBranch && !isLegacyMythicWrapper && roll.Count >= 3 && i == roll.Count - 1 && roll[i].Item1 >= 1 && roll[i].Item1 <= 12 && te.Entities.Count == 1 && lts.ContainsKey(te.Entities[0])) {
                    uint cDid = te.Entities[0];
                    int prevNonEmptyPct = 0;
                    int nonEmptyCount = 0;
                    for (int k = 0; k < roll.Count - 1; k++) {
                        if (roll[k].Item2.Entities.Count > 0) { nonEmptyCount++; prevNonEmptyPct += roll[k].Item1; }
                    }
                    // True rare sub-tables (Myth Drannor 5%, Lamordia 6%, Demogorgon 6%) sit alongside regular named items (sum >= 50%)
                    // and are strictly smaller than the preceding bucket (excludes uniform 10x10% tables!)
                    int prevBktPct = (i > 0) ? roll[i - 1].Item1 : 0;
                    if (cDid != 0x7003244Du && cDid != 0x70036B11u && cDid != 0x7002FD33u && nonEmptyCount >= 1 && prevNonEmptyPct >= 50 && roll[i].Item1 < prevBktPct) {
                        isRareBr = true;
                    }
                }

                foreach (uint ed in te.Entities) {
                    if (lts.ContainsKey(ed)) {
                        // Override Tier2 Mythic % for known special tables (Sharn Raid 4%, WPM 20%, Family Recruit 14%)
                        int childT2 = myT2;
                        if (ed == 0x70031ECBu) childT2 = 4;
                        else if (ed == 0x700319A2u) childT2 = 20;
                        else if (ed == 0x70031EC7u) childT2 = 14;
                        EvalSubtree(ed, isEpic, diff, namedBonus, mult * p, r29, r2B, my, myBase, childT2, mySlot, isMyBr, isRareBr, rollIdx, lts, items, outMap, depth + 1);
                    } else if (items.ContainsKey(ed)) {
                        LeafStat ls;
                        if (!outMap.TryGetValue(ed, out ls)) { ls = new LeafStat { RollIndex = rollIdx }; outMap[ed] = ls; }
                        ls.Prob += mult * p;
                        if (isRareBr) ls.RareProb += mult * p; else ls.RegProb += mult * p;
                        if (r29) ls.HasReaper29 = true;
                        if (r2B) ls.HasReaper2B = true;
                        if (my) {
                            ls.HasMythic = true;
                            if (myBase > ls.MythicBaseElitePct) ls.MythicBaseElitePct = myBase;
                            if (myT2 > ls.MythicTier2SharePct) ls.MythicTier2SharePct = myT2;
                            if (mySlot != "") ls.MythicSlot = mySlot;
                        }
                        if (isMyBr) ls.MythicSplitProb += mult * p; else ls.NonMythicSplitProb += mult * p;
                        // Check Wrong-Slot Mythic (e.g., Main-Hand Weapon rolling Head Mythic)
                        if (mySlot == "Head" && items[ed].WeenieType.StartsWith("Weapon")) ls.WrongSlotMythic = true;
                    }
                }
            }
        }
    }

    static string ShortWT(string wt) {
        if (wt.StartsWith("Weapon")) return "W";
        if (wt.StartsWith("Armor")) return "A";
        if (wt.StartsWith("Shield")) return "S";
        if (wt.StartsWith("Clothing")) return "C";
        if (wt.StartsWith("Jewelry")) return "J";
        if (wt.StartsWith("Runearm")) return "R";
        if (wt.StartsWith("Missile")) return "M";
        if (wt.StartsWith("BagOfSingletons")) return "Q";
        if (wt.StartsWith("Augment")) return "G";
        if (wt.StartsWith("Potion")) return "P";
        if (wt.StartsWith("Wand")) return "D";
        if (wt.StartsWith("Ingredient")) return "I";
        return "";
    }

    static string ShortTT(string tt) {
        if (tt.StartsWith("Named")) return "N";
        if (tt.StartsWith("Raid")) return "R";
        if (tt.StartsWith("Random")) return "X";
        if (tt.StartsWith("Vendor")) return "V";
        return "";
    }

    static double ComputeReaperFragMult(DatItemRec rec, int useML, bool has29, bool has2B) {
        if (useML <= 2) return 0.0;
        if (!has29 && !has2B) return 0.0;
        if (!rec.TreasureType.StartsWith("Named") && !rec.TreasureType.StartsWith("Raid")) return 0.0;
        bool crunchWT = rec.WeenieType.StartsWith("Weapon") || rec.WeenieType.StartsWith("Armor") ||
                        rec.WeenieType.StartsWith("Shield") || rec.WeenieType.StartsWith("Clothing") ||
                        rec.WeenieType.StartsWith("Jewelry") || rec.WeenieType.StartsWith("Runearm");
        if (!crunchWT) return 0.0;
        if (rec.CompatSlot == "Head") {
            return has29 ? 2.0 : 0.75; // 2.0 if on 0x7002DF29 (+2 All Stats = 5 frags on 25%), 0.75 if broken on 0x7002DF2B
        }
        if (rec.WeenieType.StartsWith("Shield") || rec.WeenieType.StartsWith("Armor") || SLOT_SPECIFIC_COMPAT.Contains(rec.CompatSlot)) {
            return 2.0; // 75% * 1 + 25% * 5
        }
        return 0.75; // Weapons, Orbs, Trinkets, Runearms: 75% * 1 + 25% * 0 (0x70038274 fizzles)
    }

    static int ComputeStandardSXP(int ml) {
        if (ml <= 0) return 0;
        if (ml <= 20) return ml;
        if (ml <= 27) return ml * 5;
        return ml * 10;
    }

    static double Round4(double v) { return Math.Round(v, 4); }

    public static void Run(DdoDatEngine eng, string inTablePath, string outTablePath, string outDatJsPath, bool dryRun) {
        var gfs = File.Open(eng.GameLogic.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
        var efs = File.Open(eng.LocalEnglish.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
        try {
            var pid = new Dictionary<string, uint>();
            foreach (var kv in eng.Schema) pid[kv.Value.Name] = kv.Key;
            uint pName = pid["Name"], pML = pid["Usage_MinLevel"], pMLOv = pid["Usage_MinLevelOverride"], pMLDes = pid["Usage_MinLevelDesignerOverride"];
            uint pBaseLvl = pid["Treasure_BaseLevel"], pTType = pid["Treasure_Type"], pWType = pid["WeenieType"], pSlot = pid["Inventory_CompatibleSlot"];
            uint pMA = pid["IsMinorArtifact"], pSXPOv = pid["SentientXPOverride"], pFilSet = pid["SentientFiligreeSetBonus"];
            uint pWepType = pid.ContainsKey("Combat_WeaponType") ? pid["Combat_WeaponType"] : 0u;
            uint pPost = pid["Treasure_DieRoll_PostAdderProperty"];
            uint pBonusTreas = pid["Toggle.Creation@Entity::m_didEntityBonusTreasure"];
            uint pEasy = pid["Dungeon_EasyDifficulty"], pMed = pid["Dungeon_MediumDifficulty"], pHard = pid["Dungeon_HardDifficulty"];
            var taPids = new Dictionary<uint, string>();
            var rewardOvPids = new HashSet<uint>();
            foreach (var kv in eng.Schema) {
                if (kv.Value.Name.StartsWith("Treasure_Array")) taPids[kv.Key] = kv.Value.Name;
                else if (kv.Value.Name.Contains("RewardOverride")) rewardOvPids.Add(kv.Key);
            }

            var items = new Dictionary<uint, DatItemRec>();
            var itemsByNorm = new Dictionary<string, List<DatItemRec>>();
            var lts = new Dictionary<uint, LT_Sync>();
            var chestRoots = new HashSet<uint>();
            var questRewardTables = new HashSet<uint>();

            foreach (var kv in eng.GameLogic.ByDid) {
                if ((kv.Key >> 24) != 0x79u) continue;
                uint d70 = (kv.Key & 0x00FFFFFFu) | 0x70000000u;
                byte[] b = eng.GameLogic.ReadDid(gfs, kv.Key);
                if (b == null || b.Length < 6) continue;
                int p = 5; int cnt = DdoDatEngine.ReadCount(b, ref p);
                var it = new DatItemRec { Did = d70 };
                LT_Sync lt = null;
                for (int i = 0; i < cnt && p + 8 <= b.Length; i++) {
                    uint k1 = BitConverter.ToUInt32(b, p); p += 8; var def = eng.Schema[k1];
                    if (k1 == pName) it.RawName = eng.FormatStringInfo(eng.ReadStringInfo(b, ref p, efs), efs);
                    else if (k1 == pML) { it.UsageML = BitConverter.ToInt32(b, p); p += 4; }
                    else if (k1 == pMLOv) { it.UsageMLOv = BitConverter.ToInt32(b, p); p += 4; }
                    else if (k1 == pMLDes) { it.UsageMLDes = BitConverter.ToInt32(b, p); p += 4; }
                    else if (k1 == pBaseLvl) { it.BaseLevel = BitConverter.ToInt32(b, p); p += 4; }
                    else if (k1 == pTType) it.TreasureType = eng.ReadAndFormatValue(b, ref p, def, efs, 0);
                    else if (k1 == pWType) it.WeenieType = eng.ReadAndFormatValue(b, ref p, def, efs, 0);
                    else if (k1 == pSlot) it.CompatSlot = eng.ReadAndFormatValue(b, ref p, def, efs, 0);
                    else if (k1 == pMA) { it.IsMinorArtifact = b[p++] != 0; }
                    else if (k1 == pSXPOv) { it.HasSXPOv = true; it.SXPOv = BitConverter.ToInt32(b, p); p += 4; }
                    else if (k1 == pFilSet) { it.IsFiligree = true; it.FiligreeSet = eng.ReadAndFormatValue(b, ref p, def, efs, 0); }
                    else if (k1 == pWepType) it.WeaponType = eng.ReadAndFormatValue(b, ref p, def, efs, 0);
                    else if (k1 == pBonusTreas) { uint r = BitConverter.ToUInt32(b, p); p += 4; if (r != 0) chestRoots.Add(r); }
                    else if (rewardOvPids.Contains(k1)) { uint r = BitConverter.ToUInt32(b, p); p += 4; if (r != 0) questRewardTables.Add(r); }
                    else if (k1 == pEasy) { uint r = BitConverter.ToUInt32(b, p); p += 4; if (lt == null) lt = new LT_Sync { Did = d70 }; lt.EasyDid = r; }
                    else if (k1 == pMed) { uint r = BitConverter.ToUInt32(b, p); p += 4; if (lt == null) lt = new LT_Sync { Did = d70 }; lt.MedDid = r; }
                    else if (k1 == pHard) { uint r = BitConverter.ToUInt32(b, p); p += 4; if (lt == null) lt = new LT_Sync { Did = d70 }; lt.HardDid = r; }
                    else if (k1 == pPost) {
                        uint pp = BitConverter.ToUInt32(b, p); p += 4;
                        if (lt == null) lt = new LT_Sync { Did = d70 };
                        lt.PostAdder = eng.Schema.ContainsKey(pp) ? eng.Schema[pp].Name : ("0x" + pp.ToString("X8"));
                    } else if (taPids.ContainsKey(k1)) {
                        if (lt == null) lt = new LT_Sync { Did = d70 };
                        lt.Arrays[taPids[k1]] = ParseTA(b, ref p, eng);
                    } else eng.SkipTypedValue(b, ref p, def.DataType, 0);
                }
                if (lt != null && lt.Arrays.Count > 0) lts[d70] = lt;
                if (it.RawName != "") {
                    it.CleanName = CleanStr(it.RawName);
                    it.NormName = NormBase(it.RawName);
                    it.EffML = it.BaseLevel > 0 ? it.BaseLevel : (it.UsageML > 0 ? it.UsageML : 0);
                    items[d70] = it;
                    if (!itemsByNorm.ContainsKey(it.NormName)) itemsByNorm[it.NormName] = new List<DatItemRec>();
                    itemsByNorm[it.NormName].Add(it);
                }
            }

            // Parent links among loot tables
            var parents = new Dictionary<uint, HashSet<uint>>();
            foreach (var kv in lts) {
                foreach (var akv in kv.Value.Arrays) {
                    foreach (var te in akv.Value) {
                        foreach (uint ed in te.Entities) {
                            if (lts.ContainsKey(ed)) {
                                if (!parents.ContainsKey(ed)) parents[ed] = new HashSet<uint>();
                                parents[ed].Add(kv.Key);
                            }
                        }
                    }
                }
            }

            // Identify true root tables (chest weenie targets OR parentless tables)
            var rootTables = new List<uint>();
            foreach (uint td in lts.Keys) {
                if (chestRoots.Contains(td) || !parents.ContainsKey(td) || parents[td].Count == 0) {
                    rootTables.Add(td);
                }
            }

            // Pre-evaluate every root table at Reaper (Heroic & Epic) to index leaf items -> root tables
            var itemToRootsH = new Dictionary<uint, List<uint>>();
            var itemToRootsE = new Dictionary<uint, List<uint>>();
            var rootLeavesH = new Dictionary<uint, Dictionary<uint, LeafStat>>();
            var rootLeavesE = new Dictionary<uint, Dictionary<uint, LeafStat>>();

            // Global item mutation summary across all loot tables
            var globalItemReap29 = new HashSet<uint>();
            var globalItemReap2B = new HashSet<uint>();
            var globalItemMythic = new Dictionary<uint, Tuple<int, int, string>>();
            var globalItemWrongMythic = new HashSet<uint>();
            var globalItemMythicOmitted = new HashSet<uint>();

            foreach (uint rt in rootTables) {
                var lh = new Dictionary<uint, LeafStat>();
                EvalSubtree(rt, false, "Reaper", 0, 1.0, false, false, false, 0, 0, "", false, false, 0, lts, items, lh, 0);
                int nonFilH = 0;
                foreach (var lkv in lh) if (!items[lkv.Key].IsFiligree) nonFilH++;
                if (lh.Count > 0 && nonFilH <= 250) {
                    rootLeavesH[rt] = lh;
                    foreach (var lkv in lh) {
                        if (!items[lkv.Key].IsFiligree && !items[lkv.Key].WeenieType.StartsWith("Ingredient")) {
                            if (!itemToRootsH.ContainsKey(lkv.Key)) itemToRootsH[lkv.Key] = new List<uint>();
                            itemToRootsH[lkv.Key].Add(rt);
                        }
                        if (lkv.Value.HasReaper29) globalItemReap29.Add(lkv.Key);
                        if (lkv.Value.HasReaper2B) globalItemReap2B.Add(lkv.Key);
                        if (lkv.Value.HasMythic && !globalItemMythic.ContainsKey(lkv.Key))
                            globalItemMythic[lkv.Key] = Tuple.Create(lkv.Value.MythicBaseElitePct, lkv.Value.MythicTier2SharePct, lkv.Value.MythicSlot);
                        if (lkv.Value.WrongSlotMythic) globalItemWrongMythic.Add(lkv.Key);
                    }
                }
                var le = new Dictionary<uint, LeafStat>();
                EvalSubtree(rt, true, "Reaper", 0, 1.0, false, false, false, 0, 0, "", false, false, 0, lts, items, le, 0);
                int nonFilE = 0;
                foreach (var lkv in le) if (!items[lkv.Key].IsFiligree) nonFilE++;
                if (le.Count > 0 && nonFilE <= 250) {
                    rootLeavesE[rt] = le;
                    foreach (var lkv in le) {
                        if (!items[lkv.Key].IsFiligree && !items[lkv.Key].WeenieType.StartsWith("Ingredient")) {
                            if (!itemToRootsE.ContainsKey(lkv.Key)) itemToRootsE[lkv.Key] = new List<uint>();
                            itemToRootsE[lkv.Key].Add(rt);
                        }
                        if (lkv.Value.HasReaper29) globalItemReap29.Add(lkv.Key);
                        if (lkv.Value.HasReaper2B) globalItemReap2B.Add(lkv.Key);
                        if (lkv.Value.HasMythic && !globalItemMythic.ContainsKey(lkv.Key))
                            globalItemMythic[lkv.Key] = Tuple.Create(lkv.Value.MythicBaseElitePct, lkv.Value.MythicTier2SharePct, lkv.Value.MythicSlot);
                        if (lkv.Value.WrongSlotMythic) globalItemWrongMythic.Add(lkv.Key);
                    }
                }
            }

            // Detect ALL legacy [Non-Mythic | Mythic] omitted items automatically!
            var legacyWrapperOmittedByWrapper = new Dictionary<uint, Tuple<HashSet<uint>, double[]>>();
            foreach (var kv in lts) {
                var lt = kv.Value;
                if (lt.PostAdder != "Treasure_MythicDiceRollBonus") continue;
                var arrE = GetArrForDiff(lt, true, "Elite", lts);
                var arrH = GetArrForDiff(lt, false, "Elite", lts);
                foreach (bool isEp in new[] { false, true }) {
                    var arr = isEp ? arrE : arrH;
                    var rolls = SplitRolls(arr);
                    if (rolls.Count != 1 || rolls[0].Count != 2) continue;
                    var e0 = rolls[0][0].Item2.Entities;
                    var e1 = rolls[0][1].Item2.Entities;
                    if (e0.Count != 1 || e1.Count != 1 || !lts.ContainsKey(e0[0]) || !lts.ContainsKey(e1[0])) continue;
                    var l0 = new Dictionary<uint, LeafStat>();
                    var l1 = new Dictionary<uint, LeafStat>();
                    EvalSubtree(e0[0], isEp, "Elite", 0, 1.0, false, false, false, 0, 0, "", false, false, 0, lts, items, l0, 0);
                    EvalSubtree(e1[0], isEp, "Elite", 0, 1.0, false, false, false, 0, 0, "", false, false, 0, lts, items, l1, 0);
                    if (l0.Count == 0 || l1.Count == 0) continue;
                    // Check if any item is in l0 (Non-Mythic) but NOT in l1 (Mythic), while >=1 item IS shared between both!
                    int shared = 0;
                    var omitted = new HashSet<uint>();
                    foreach (uint d in l0.Keys) {
                        if (l1.ContainsKey(d)) shared++;
                        else if (items.ContainsKey(d) && !items[d].IsFiligree) omitted.Add(d);
                    }
                    if (shared >= 1 && omitted.Count > 0) {
                        double[] myRates = new double[5];
                        for (int di = 0; di < 5; di++) {
                            var dr = SplitRolls(GetArrForDiff(lt, isEp, DIFFS[di], lts));
                            myRates[di] = (dr.Count == 1 && dr[0].Count == 2) ? (dr[0][1].Item1 / 100.0) : 0.0;
                        }
                        foreach (uint od in omitted) globalItemMythicOmitted.Add(od);
                        legacyWrapperOmittedByWrapper[kv.Key] = Tuple.Create(omitted, myRates);
                    }
                }
            }

            // Load JSON_Table.js
            var ser = new System.Web.Script.Serialization.JavaScriptSerializer();
            ser.MaxJsonLength = int.MaxValue;
            var rows = (object[])ser.DeserializeObject(File.ReadAllText(inTablePath));

            var datItemMetaOut = new SortedDictionary<string, Dictionary<string, object>>();
            var datChestRatesOut = new SortedDictionary<string, Dictionary<string, object>>();

            int chestsMatched = 0, chestsUpdatedRates = 0, chestsFixedRare = 0, chestsFixedWeights = 0, chestsMovedExtra = 0;
            int itemsFixedType = 0, itemsFixedML = 0, itemsMatchedMeta = 0;
            int bonusMARollsAdded = 0, bonusFilRollsAdded = 0;
            var changeLog = new List<string>();

            // Helper: match a JSON item to its best .dat DatItemRec (optionally preferring items present in candidate leaf map)
            Func<Dictionary<string, object>, bool, Dictionary<uint, LeafStat>, DatItemRec> matchItem = (jIt, isEp, prefMap) => {
                string iName = jIt["item_Name"].ToString();
                string iType = jIt["item_Type"].ToString();
                int iML = Convert.ToInt32(jIt["item_Minimum_Level"]);
                string norm = NormBase(iName);
                List<DatItemRec> cands;
                if (!itemsByNorm.TryGetValue(norm, out cands)) return null;
                DatItemRec best = null; int bestSc = int.MinValue;
                foreach (var c in cands) {
                    int sc = 0;
                    if (prefMap != null && prefMap.ContainsKey(c.Did)) sc += 500;
                    if (isEp && itemToRootsE.ContainsKey(c.Did)) sc += 100;
                    if (!isEp && itemToRootsH.ContainsKey(c.Did)) sc += 100;
                    if (itemToRootsE.ContainsKey(c.Did) || itemToRootsH.ContainsKey(c.Did)) sc += 40;
                    if (c.TreasureType.StartsWith("Named") || c.TreasureType.StartsWith("Raid")) sc += 50;
                    if (c.EffML == iML && iML > 0) sc += 80;
                    else if (c.EffML > 0 && iML > 0) sc -= Math.Abs(c.EffML - iML) * 4;
                    if (iType == "Augment" && c.WeenieType.StartsWith("Augment")) sc += 60;
                    if (iType == "Named_Equipment" && !c.WeenieType.StartsWith("Ingredient") && !c.WeenieType.StartsWith("Augment")) sc += 40;
                    // Prefer exact name match including Heroic/Legendary tag if present
                    if (c.CleanName.Equals(iName, StringComparison.OrdinalIgnoreCase)) sc += 30;
                    if (sc > bestSc) { bestSc = sc; best = c; }
                }
                return best;
            };

            // Pass 1: Process every row in JSON_Table.js
            for (int rIdx = 0; rIdx < rows.Length; rIdx++) {
                var r = (Dictionary<string, object>)rows[rIdx];
                string tier = r["adventure_Tier"].ToString();
                string qName = r["adventure_Name"].ToString();
                string rowId = tier + "::" + qName;
                bool isEpic = (tier != "Heroic");
                var availObj = r.ContainsKey("available_Items") && r["available_Items"] != null ? (object[])r["available_Items"] : new object[0];
                var availList = new List<Dictionary<string, object>>();
                foreach (object io in availObj) availList.Add((Dictionary<string, object>)io);
                var cProps = r.ContainsKey("chest_Properties") && r["chest_Properties"] != null ? (Dictionary<string, object>)r["chest_Properties"] : new Dictionary<string, object>();

                // Group items by chest name (excluding End_Reward_Selection)
                var byChest = new Dictionary<string, List<Dictionary<string, object>>>();
                foreach (var it in availList) {
                    var drops = (object[])it["drops_From"];
                    foreach (object d in drops) {
                        string ds = d.ToString();
                        if (ds == "End_Reward_Selection") continue;
                        if (!byChest.ContainsKey(ds)) byChest[ds] = new List<Dictionary<string, object>>();
                        byChest[ds].Add(it);
                    }
                }

                var i2r = isEpic ? itemToRootsE : itemToRootsH;
                var rLeaves = isEpic ? rootLeavesE : rootLeavesH;

                foreach (var ckv in byChest) {
                    string chName = ckv.Key;
                    var chItems = ckv.Value;
                    // Focus on Named/Rare/Augment items in this chest to identify its .dat root chest table
                    var gearItems = chItems.FindAll(it => {
                        string tp = it["item_Type"].ToString();
                        return tp == "Named_Equipment" || tp == "Non_Sentient_Equipment" || tp == "Augment";
                    });
                    if (gearItems.Count == 0) continue;

                    var votes = new Dictionary<uint, int>();
                    foreach (var it in gearItems) {
                        string norm = NormBase(it["item_Name"].ToString());
                        int iML = Convert.ToInt32(it["item_Minimum_Level"]);
                        List<DatItemRec> cands;
                        if (!itemsByNorm.TryGetValue(norm, out cands)) continue;
                        var seen = new HashSet<uint>();
                        foreach (var c in cands) {
                            if (iML > 0 && c.EffML > 0 && Math.Abs(c.EffML - iML) > 8) continue;
                            List<uint> rts;
                            if (!i2r.TryGetValue(c.Did, out rts)) continue;
                            foreach (uint rt in rts) {
                                if (seen.Add(rt)) {
                                    if (!votes.ContainsKey(rt)) votes[rt] = 0;
                                    votes[rt]++;
                                }
                            }
                        }
                    }

                    uint bestRt = 0; double bestScore = 0;
                    foreach (var vk in votes) {
                        // Never match Quest End-Reward Override tables (unless also wired to an actual chest weenie!)
                        if (questRewardTables.Contains(vk.Key) && !chestRoots.Contains(vk.Key)) continue;
                        int minReq = gearItems.Count >= 3 ? Math.Max(2, (int)Math.Ceiling(gearItems.Count * 0.40)) : 1;
                        if (vk.Value < minReq) continue;
                        // Count non-filigree/non-ingredient leaves & reject QA/dev multi-drop dump chests (gearProbSum > 2.5!)
                        int leafGearCount = 0;
                        double gearProbSum = 0.0;
                        bool hasReapMut = false;
                        int sigGearCount = 0;
                        foreach (var lkv in rLeaves[vk.Key]) {
                            var rec = items[lkv.Key];
                            if (lkv.Value.HasReaper29 || lkv.Value.HasReaper2B) hasReapMut = true;
                            if (!rec.IsFiligree && !rec.WeenieType.StartsWith("Ingredient") && !rec.WeenieType.StartsWith("Cosmetic")) {
                                leafGearCount++;
                                if (lkv.Value.Prob >= 0.002) sigGearCount++;
                                gearProbSum += lkv.Value.Prob;
                            }
                        }
                        if (leafGearCount == 0 || leafGearCount > 200 || gearProbSum > 2.5) continue;
                        int effLeaves = Math.Max(vk.Value, sigGearCount > 0 ? sigGearCount : leafGearCount);
                        double jacc = (double)vk.Value / Math.Max(1, gearItems.Count + effLeaves - vk.Value);
                        // Strongly prefer tight pool Jaccard (excluding <0.2% trace deeds) and penalize bloated multi-quest/raid supersets
                        // (e.g. Tower of Despair 0x7000C5E5 overriding A New Invasion 0x7000C52A), while still preferring explicit Epic arrays,
                        // real chest-weenie targets, U34/Rework Reaper-wired tables, and newer rework DIDs!
                        var candLt = lts[vk.Key];
                        bool hasExplicitEpicArr = candLt.Arrays.ContainsKey("Treasure_Array_Epic") || candLt.Arrays.ContainsKey("Treasure_Array_Epic_Elite") || candLt.Arrays.ContainsKey("Treasure_Array_Epic_Reaper");
                        double tierBonus = (isEpic && hasExplicitEpicArr) ? 8.0 : 0.0;
                        double bloatPen = (effLeaves > Math.Max(gearItems.Count * 2, gearItems.Count + 6)) ? 10.0 : 0.0;
                        double didRecency = ((vk.Key & 0x00FFFFFFu) / 1000000.0);
                        double sc = vk.Value * 10.0 + jacc * 28.0 + tierBonus + (chestRoots.Contains(vk.Key) ? 6.0 : 0.0) + (hasReapMut ? 12.0 : 0.0) + didRecency - bloatPen;
                        if (sc > bestScore) { bestScore = sc; bestRt = vk.Key; }
                    }
                    if (bestRt == 0) continue;
                    chestsMatched++;

                    // Decompose bestRt into its independent rolls across all 5 difficulties!
                    var rootLt = lts[bestRt];
                    var eliteArr = GetArrForDiff(rootLt, isEpic, "Elite", lts);
                    var eliteRolls = SplitRolls(eliteArr);
                    if (eliteRolls.Count == 0) continue;

                    // Evaluate each top-level roll of bestRt independently across all 5 difficulties AND with +10% NamedBonus!
                    // Note: On difficulties where an array has fewer rolls (e.g. Heroic vs Epic), align by sub-table DID or roll index.
                    var rollLeafMaps = new List<Dictionary<uint, LeafStat>[]>(); // per roll -> [5 diffs]
                    var rollBonusMaps = new List<Dictionary<uint, LeafStat>>();  // per roll -> Elite +10% NamedBonus
                    var rollGateRates = new List<double[]>();                    // per roll -> [5 diffs] gate prob (1 - emptyPct)
                    var rollPostAdder = new List<int>();                         // per roll -> +1, 0, -1
                    var rollDirectEntities = new List<HashSet<uint>>();

                    // Pre-evaluate all 5 difficulties split by rolls
                    var diffRolls = new List<List<Tuple<int, TE_Sync>>>[5];
                    for (int di = 0; di < 5; di++) {
                        diffRolls[di] = SplitRolls(GetArrForDiff(rootLt, isEpic, DIFFS[di], lts));
                    }

                    // Determine max rolls across Elite/Reaper (prefer Reaper if more, else Elite)
                    var refRolls = diffRolls[4].Count >= diffRolls[3].Count ? diffRolls[4] : diffRolls[3];
                    int nRolls = refRolls.Count;

                    // Match each reference roll to the corresponding roll on each difficulty by primary child DID overlap
                    for (int ri = 0; ri < nRolls; ri++) {
                        var refEnts = new HashSet<uint>();
                        foreach (var bkt in refRolls[ri]) foreach (uint ed in bkt.Item2.Entities) refEnts.Add(ed);
                        rollDirectEntities.Add(refEnts);

                        var maps5 = new Dictionary<uint, LeafStat>[5];
                        var gates5 = new double[5];
                        Dictionary<uint, LeafStat> mapE10 = new Dictionary<uint, LeafStat>();
                        double gateE0 = 0, gateE10 = 0;

                        for (int di = 0; di < 5; di++) {
                            maps5[di] = new Dictionary<uint, LeafStat>();
                            // Find matching roll in diffRolls[di]
                            List<Tuple<int, TE_Sync>> mRoll = null;
                            foreach (var candRoll in diffRolls[di]) {
                                bool hit = false;
                                foreach (var bkt in candRoll) foreach (uint ed in bkt.Item2.Entities) if (refEnts.Contains(ed)) hit = true;
                                if (hit) { mRoll = candRoll; break; }
                            }
                            if (mRoll == null && ri < diffRolls[di].Count && diffRolls[di].Count == nRolls) mRoll = diffRolls[di][ri];
                            if (mRoll == null) { gates5[di] = 0; continue; }

                            // Compute gate rate (sum of non-empty buckets)
                            double g0 = 0;
                            for (int bi = 0; bi < mRoll.Count; bi++) {
                                if (mRoll[bi].Item2.Entities.Count > 0) g0 += mRoll[bi].Item1 / 100.0;
                            }
                            gates5[di] = g0;

                            // Evaluate this roll's subtree
                            int cum = 0;
                            for (int bi = 0; bi < mRoll.Count; bi++) {
                                double p = mRoll[bi].Item1 / 100.0;
                                cum += mRoll[bi].Item1;
                                if (p <= 0) continue;
                                var te = mRoll[bi].Item2;
                                bool r29 = te.Mutations.Contains(0x7002DF29u);
                                bool r2B = te.Mutations.Contains(0x7002DF2Bu);
                                bool my = false; int myB = 0, myT2 = 0; string myS = "";
                                foreach (uint m in te.Mutations) {
                                    Tuple<string, int, int> mi;
                                    if (MYTHIC_MUT_INFO.TryGetValue(m, out mi)) { my = true; myB = mi.Item2; myT2 = mi.Item3; myS = mi.Item1; }
                                }
                                foreach (uint ed in te.Entities) {
                                    if (lts.ContainsKey(ed)) EvalSubtree(ed, isEpic, DIFFS[di], 0, p, r29, r2B, my, myB, myT2, myS, false, false, ri, lts, items, maps5[di], 1);
                                    else if (items.ContainsKey(ed)) {
                                        LeafStat ls;
                                        if (!maps5[di].TryGetValue(ed, out ls)) { ls = new LeafStat { RollIndex = ri }; maps5[di][ed] = ls; }
                                        ls.Prob += p;
                                        if (r29) ls.HasReaper29 = true; if (r2B) ls.HasReaper2B = true;
                                        if (my) { ls.HasMythic = true; ls.MythicBaseElitePct = myB; ls.MythicTier2SharePct = myT2; ls.MythicSlot = myS; }
                                    }
                                }
                            }

                            // On Elite (di==3), also test +10% NamedBonus to detect PostAdder sign (+1, 0, -1)!
                            if (di == 3) {
                                gateE0 = g0;
                                double add = (rootLt.PostAdder == "Treasure_NamedDiceRollBonus") ? 10.0 : 0.0;
                                int c2 = 0;
                                for (int bi = 0; bi < mRoll.Count; bi++) {
                                    int lo = c2, hi = c2 + mRoll[bi].Item1; c2 = hi;
                                    double uLo = Math.Max(0.0, Math.Min(100.0, lo - add));
                                    double uHi = (bi == mRoll.Count - 1) ? 100.0 : Math.Max(0.0, Math.Min(100.0, hi - add));
                                    double p10 = Math.Max(0.0, (uHi - uLo) / 100.0);
                                    if (p10 <= 0) continue;
                                    var te = mRoll[bi].Item2;
                                    if (te.Entities.Count > 0) gateE10 += p10;
                                    foreach (uint ed in te.Entities) {
                                        if (lts.ContainsKey(ed)) EvalSubtree(ed, isEpic, "Elite", 10.0, p10, false, false, false, 0, 0, "", false, false, ri, lts, items, mapE10, 1);
                                        else if (items.ContainsKey(ed)) {
                                            LeafStat ls;
                                            if (!mapE10.TryGetValue(ed, out ls)) { ls = new LeafStat { RollIndex = ri }; mapE10[ed] = ls; }
                                            ls.Prob += p10;
                                        }
                                    }
                                }
                            }
                        }

                        // Determine effective total non-empty probability on Elite at +0 vs +10% (handles child-gated tables too!)
                        double sumE0 = 0, sumE10 = 0;
                        foreach (var lkv in maps5[3]) {
                            var rIt = items[lkv.Key];
                            if (!rIt.WeenieType.StartsWith("Ingredient") && !rIt.WeenieType.StartsWith("Cosmetic")) sumE0 += lkv.Value.Prob;
                        }
                        foreach (var lkv in mapE10) {
                            var rIt = items[lkv.Key];
                            if (!rIt.WeenieType.StartsWith("Ingredient") && !rIt.WeenieType.StartsWith("Cosmetic")) sumE10 += lkv.Value.Prob;
                        }
                        int paSign = 0;
                        if (sumE10 - sumE0 > 0.005) paSign = 1;
                        else if (sumE10 - sumE0 < -0.005) paSign = -1;
                        else if (rootLt.PostAdder == "Treasure_NamedDiceRollBonus" && gateE0 >= 0.999 && gates5[1] > 0 && gates5[1] < 0.999) paSign = 1;
                        else if (refEnts.Count == 1) {
                            foreach (uint ed in refEnts) {
                                if (lts.ContainsKey(ed) && lts[ed].PostAdder == "Treasure_NamedDiceRollBonus") paSign = 1;
                            }
                        }

                        rollLeafMaps.Add(maps5);
                        rollBonusMaps.Add(mapE10);
                        rollGateRates.Add(gates5);
                        rollPostAdder.Add(paSign);
                    }

                    // Match each JSON item in this chest to its DID and roll index!
                    var allEliteLeaves = new Dictionary<uint, LeafStat>();
                    for (int ri = 0; ri < nRolls; ri++) {
                        foreach (var kv in rollLeafMaps[ri][3]) if (!allEliteLeaves.ContainsKey(kv.Key)) allEliteLeaves[kv.Key] = kv.Value;
                        foreach (var kv in rollLeafMaps[ri][4]) if (!allEliteLeaves.ContainsKey(kv.Key)) allEliteLeaves[kv.Key] = kv.Value;
                    }

                    var itemToDid = new Dictionary<Dictionary<string, object>, DatItemRec>();
                    var rollNamedEquipHits = new Dictionary<int, int>();
                    var rollAugHits = new Dictionary<int, int>();
                    foreach (var it in chItems) {
                        string tp = it["item_Type"].ToString();
                        if (tp != "Named_Equipment" && tp != "Non_Sentient_Equipment" && tp != "Augment") continue;
                        var rec = matchItem(it, isEpic, allEliteLeaves);
                        if (rec != null) {
                            itemToDid[it] = rec;
                            bool isEq = (tp == "Named_Equipment" || tp == "Non_Sentient_Equipment");
                            for (int ri = 0; ri < nRolls; ri++) {
                                if (rollLeafMaps[ri][3].ContainsKey(rec.Did) || rollLeafMaps[ri][4].ContainsKey(rec.Did)) {
                                    if (isEq) {
                                        if (!rollNamedEquipHits.ContainsKey(ri)) rollNamedEquipHits[ri] = 0;
                                        rollNamedEquipHits[ri]++;
                                    } else {
                                        if (!rollAugHits.ContainsKey(ri)) rollAugHits[ri] = 0;
                                        rollAugHits[ri]++;
                                    }
                                }
                            }
                        }
                    }

                    // Helper to sum non-ingredient, non-filigree, non-cosmetic gear probability on a roll
                    Func<Dictionary<uint, LeafStat>, double> sumGearProb = (lmap) => {
                        double s = 0;
                        foreach (var kv in lmap) {
                            var rec = items[kv.Key];
                            if (rec.IsFiligree || rec.WeenieType.StartsWith("Ingredient") || rec.WeenieType.StartsWith("Cosmetic")) continue;
                            s += kv.Value.Prob;
                        }
                        return s;
                    };

                    // Identify Primary Roll: strongly prefer Roll 0 when it has Named_Equipment hits (e.g. Isle of Dread / Vecna / Skeletons in the Closet
                    // where Roll 0 is the 33%/66.7% Quest Named pool and Roll 3/4 is a 5-10% expansion-wide pool with more items!)
                    int primaryRoll = -1; double bestRollSc = -1;
                    for (int ri = 0; ri < nRolls; ri++) {
                        int eqH = rollNamedEquipHits.ContainsKey(ri) ? rollNamedEquipHits[ri] : 0;
                        int agH = rollAugHits.ContainsKey(ri) ? rollAugHits[ri] : 0;
                        if (eqH == 0 && agH == 0) continue;
                        double gRate = sumGearProb(rollLeafMaps[ri][3]);
                        double rSc = (eqH > 0 ? 1000.0 : 0.0) + (ri == 0 && eqH > 0 ? 300.0 : 0.0) + gRate * 250.0 + eqH * 10.0 + agH * 2.0;
                        if (rSc > bestRollSc) { bestRollSc = rSc; primaryRoll = ri; }
                    }
                    if (primaryRoll < 0) continue;

                    // Compute Primary Roll's EXACT 5-difficulty total non-empty drop probability (clean gate rate e.g. 0.1/0.1/0.16/0.33/0.33!)
                    // Any unlisted Sigils/Ingredients/Augments sharing Roll 1 are cleanly accounted for via `rep` (coverage fraction)!
                    double[] primRates = new double[5];
                    for (int di = 0; di < 5; di++) {
                        double sAll = 0;
                        foreach (var kv in rollLeafMaps[primaryRoll][di]) {
                            if (!items[kv.Key].IsFiligree) sAll += kv.Value.Prob;
                        }
                        primRates[di] = Round4(sAll);
                    }
                    int primPA = rollPostAdder[primaryRoll];

                    // Detect TRUE Rare sub-table inside primaryRoll!
                    // Include ALL non-filigree leaves in regSumE / rareSumE so `rare` matches exact .dat subtable % (e.g. 0.06 on Demogorgon)
                    // and `rep` scales down cleanly for unlisted Augments / Catalysts / Sigils!
                    double rareSumE = 0, regSumE = 0;
                    var rareDids = new HashSet<uint>();
                    var regDids = new HashSet<uint>();
                    foreach (var kv in rollLeafMaps[primaryRoll][3]) {
                        var rec = items[kv.Key];
                        if (rec.IsFiligree) continue;
                        if (kv.Value.RareProb > 0.0001 && kv.Value.RegProb <= 0.0001) {
                            rareSumE += kv.Value.Prob;
                            rareDids.Add(kv.Key);
                        } else {
                            regSumE += kv.Value.Prob;
                            regDids.Add(kv.Key);
                        }
                    }
                    double rareFrac = (rareSumE > 0.0001 && (rareSumE + regSumE) > 0.0001) ? Round4(rareSumE / (rareSumE + regSumE)) : 0.0;
                    if (rareFrac > 0.20) {
                        // Safety guard: no real Rare subtable is > 20% of the named pool; fold back into regular!
                        foreach (uint rd in rareDids) regDids.Add(rd);
                        regSumE += rareSumE;
                        rareDids.Clear();
                        rareSumE = 0;
                        rareFrac = 0;
                    }

                    // Check if any matched JSON items in this chest fall into rareDids vs regDids!
                    int jsonRareCount = 0;
                    foreach (var it in chItems) {
                        if (!itemToDid.ContainsKey(it)) continue;
                        uint d = itemToDid[it].Did;
                        if (rareDids.Contains(d)) jsonRareCount++;
                    }

                    // Build DAT_CHEST_RATES entry for this (rowId|chName)
                    var chChannels = new Dictionary<string, object>();
                    var chFlags = new List<string>();
                    var chItemOverrides = new Dictionary<string, object>();

                    // Check Reaper presence on primaryRoll
                    bool primHasReaper = false;
                    foreach (var kv in rollLeafMaps[primaryRoll][4]) {
                        if (kv.Value.HasReaper29 || kv.Value.HasReaper2B) { primHasReaper = true; break; }
                    }

                    // Check legacy Mythic-omitted items ACTUALLY INSIDE primaryRoll's own subtree!
                    // True iff at least one item in primaryRoll has MythicSplitProb > 0 AND at least one item has NonMythicSplitProb > 0 && MythicSplitProb == 0!
                    double[] legacyMythicSplit = null;
                    var primMyOmitted = new HashSet<uint>();
                    bool anyPrimHasMythicBranch = false;
                    foreach (var kv in rollLeafMaps[primaryRoll][3]) {
                        if (kv.Value.MythicSplitProb > 1e-6) anyPrimHasMythicBranch = true;
                    }
                    if (anyPrimHasMythicBranch) {
                        foreach (var kv in rollLeafMaps[primaryRoll][3]) {
                            var rec = items[kv.Key];
                            if (rec.IsFiligree || rec.WeenieType.StartsWith("Ingredient") || rec.WeenieType.StartsWith("Cosmetic")) continue;
                            if (kv.Value.NonMythicSplitProb > 1e-6 && kv.Value.MythicSplitProb <= 1e-6 && globalItemMythicOmitted.Contains(kv.Key)) {
                                primMyOmitted.Add(kv.Key);
                            }
                        }
                        if (primMyOmitted.Count > 0) {
                            legacyMythicSplit = new double[5];
                            for (int di = 0; di < 5; di++) {
                                double mSum = 0, tSum = 0;
                                foreach (var kv in rollLeafMaps[primaryRoll][di]) {
                                    var rec = items[kv.Key];
                                    if (rec.IsFiligree || rec.WeenieType.StartsWith("Ingredient") || rec.WeenieType.StartsWith("Cosmetic")) continue;
                                    mSum += kv.Value.MythicSplitProb;
                                    tSum += kv.Value.Prob;
                                }
                                legacyMythicSplit[di] = tSum > 1e-6 ? Round4(mSum / tSum) : 0.0;
                            }
                        }
                    }

                    // Check anomalies for chest flags
                    if (primPA == -1) chFlags.Add("inverted_postadder");
                    else if (primPA == 0 && primRates[3] > 0.001 && primRates[3] < 0.999) chFlags.Add("no_postadder");
                    if (primRates[2] + 0.005 < primRates[1]) chFlags.Add("hard_lt_normal");
                    if (primRates[4] + 0.005 < primRates[3]) chFlags.Add("reaper_lt_elite");
                    if (primRates[0] > primRates[1] + 0.005) chFlags.Add("casual_gt_normal");
                    if (bestRt == 0x7003E96Du || (bestRt >= 0x7003E900u && bestRt <= 0x7003E970u && diffRolls[4].Count < diffRolls[3].Count && !isEpic)) {
                        chFlags.Add("reaper_missing_gems");
                    }

                    // 1) Update JSON_Table.js chest_Properties + item drop_Table / drop_Table_Weight for primaryRoll!
                    // Only rewrite Named_Item_Chance if single-drop probability is sensible (0.01..1.0)
                    if (primRates[3] > 0.001 && primRates[3] <= 1.001) {
                        double oldRate = cProps.ContainsKey(chName + "_Named_Item_Chance") ? Convert.ToDouble(cProps[chName + "_Named_Item_Chance"]) : 0.0;
                        double newRate = Math.Min(1.0, primRates[3]);
                        if (Math.Abs(oldRate - newRate) > 0.005 || cProps.ContainsKey(chName + "_Named_Item_Chance_Approx")) {
                            cProps[chName + "_Named_Item_Chance"] = newRate;
                            if (cProps.ContainsKey(chName + "_Named_Item_Chance_Approx")) cProps.Remove(chName + "_Named_Item_Chance_Approx");
                            chestsUpdatedRates++;
                        }
                    }

                    // Account for unrepresented leaves in primaryRoll (e.g. Demogorgon's 34% Solar/Lunar Augments not listed in JSON_Table.js!)
                    double representedRegSumE = 0, representedRareSumE = 0;
                    foreach (var it in chItems) {
                        if (!itemToDid.ContainsKey(it)) continue;
                        uint d = itemToDid[it].Did;
                        if (regDids.Contains(d)) representedRegSumE += rollLeafMaps[primaryRoll][3][d].Prob;
                        if (rareDids.Contains(d)) representedRareSumE += rollLeafMaps[primaryRoll][3][d].Prob;
                    }
                    double regCoverage = (regSumE > 0.0001) ? Math.Min(1.0, representedRegSumE / regSumE) : 1.0;
                    double rareCoverage = (rareSumE > 0.0001) ? Math.Min(1.0, representedRareSumE / rareSumE) : 1.0;

                    // Fix Rare_Item_Drop channel & Rare_Item_Upgrade_Chance!
                    if (rareFrac > 0 && jsonRareCount > 0) {
                        cProps[chName + "_Rare_Item_Upgrade_Chance"] = rareFrac;
                        if (cProps.ContainsKey(chName + "_Rare_Item_Upgrade_Chance_Approx")) cProps.Remove(chName + "_Rare_Item_Upgrade_Chance_Approx");
                        chestsFixedRare++;
                        foreach (var it in chItems) {
                            if (!itemToDid.ContainsKey(it)) continue;
                            uint d = itemToDid[it].Did;
                            var dts = new List<string>();
                            foreach (object t in (object[])it["drop_Table"]) dts.Add(t.ToString());
                            if (rareDids.Contains(d) && !regDids.Contains(d)) {
                                // Exclusively rare in this chest!
                                var dfs = (object[])it["drops_From"];
                                if (dfs.Length == 1) {
                                    it["drop_Table"] = new object[] { "Rare_Item_Drop" };
                                } else if (!dts.Contains("Rare_Item_Drop")) {
                                    dts.Remove("Named_Item_Drop");
                                    dts.Add("Rare_Item_Drop");
                                    it["drop_Table"] = dts.ToArray();
                                }
                            }
                        }
                    } else if (cProps.ContainsKey(chName + "_Rare_Item_Upgrade_Chance")) {
                        // Check if any item actually uses Rare_Item_Drop in this chest; if none, remove the broken key!
                        bool anyRareTbl = false;
                        foreach (var it in chItems) {
                            foreach (object t in (object[])it["drop_Table"]) if (t.ToString() == "Rare_Item_Drop") anyRareTbl = true;
                        }
                        if (!anyRareTbl) {
                            cProps.Remove(chName + "_Rare_Item_Upgrade_Chance");
                            if (cProps.ContainsKey(chName + "_Rare_Item_Upgrade_Chance_Approx")) cProps.Remove(chName + "_Rare_Item_Upgrade_Chance_Approx");
                            chestsFixedRare++;
                        }
                    }

                    // Update exact drop_Table_Weight on single-chest items inside primaryRoll!
                    // IMPORTANT: If legacyMythicSplit != null, use NonMythicSplitProb as base weight so calculations.js applies mySplit cleanly with ZERO double-counting!
                    double nonMyRegSumE = 0;
                    if (legacyMythicSplit != null) {
                        foreach (uint rd in regDids) nonMyRegSumE += rollLeafMaps[primaryRoll][3][rd].NonMythicSplitProb;
                    }
                    bool anyWeightChanged = false;
                    foreach (var it in chItems) {
                        if (!itemToDid.ContainsKey(it)) continue;
                        uint d = itemToDid[it].Did;
                        var ls = rollLeafMaps[primaryRoll][3].ContainsKey(d) ? rollLeafMaps[primaryRoll][3][d] : (rollLeafMaps[primaryRoll][4].ContainsKey(d) ? rollLeafMaps[primaryRoll][4][d] : null);
                        if (ls == null) continue;
                        bool isRareItem = rareDids.Contains(d);
                        double itemNum = (legacyMythicSplit != null && !isRareItem && nonMyRegSumE > 1e-6) ? ls.NonMythicSplitProb : ls.Prob;
                        double poolDenom = isRareItem ? (rareSumE > 0 ? rareSumE : 1.0) : ((legacyMythicSplit != null && nonMyRegSumE > 1e-6) ? nonMyRegSumE : (regSumE > 0 ? regSumE : 1.0));
                        double relShare = itemNum / poolDenom;
                        // Integer weight (0.01% precision, 1..10000) so JSON_Table.js keeps exact integer drop_Table_Weight!
                        int cleanW = Math.Max(1, (int)Math.Round(relShare * 10000.0));
                        var dfs = (object[])it["drops_From"];
                        if (dfs.Length == 1) {
                            double prevW = Convert.ToDouble(it["drop_Table_Weight"]);
                            it["drop_Table_Weight"] = cleanW;
                            if (Math.Abs(prevW - cleanW) > 0.05) anyWeightChanged = true;
                        }
                        // Store exact item override if mythic-omitted in THIS chest or chest-specific reaper/weight quirk
                        string iKey = ShortItemKey(it["item_Link"].ToString());
                        var ov = new Dictionary<string, object>();
                        bool needOv = false;
                        if (primMyOmitted.Contains(d)) { ov["myEats"] = 1; needOv = true; }
                        // Chest-specific Reaper check (e.g., Mushroom Cap on 2B vs 29, or Summer Solstice missing Reaper)
                        if (rollLeafMaps[primaryRoll][4].ContainsKey(d)) {
                            var lsR = rollLeafMaps[primaryRoll][4][d];
                            double chRF = ComputeReaperFragMult(itemToDid[it], itemToDid[it].EffML > 0 ? itemToDid[it].EffML : Convert.ToInt32(it["item_Minimum_Level"]), lsR.HasReaper29, lsR.HasReaper2B);
                            double glRF = ComputeReaperFragMult(itemToDid[it], itemToDid[it].EffML > 0 ? itemToDid[it].EffML : Convert.ToInt32(it["item_Minimum_Level"]), globalItemReap29.Contains(d), globalItemReap2B.Contains(d));
                            if (Math.Abs(chRF - glRF) > 0.01) { ov["rf"] = chRF; needOv = true; }
                        }
                        if (dfs.Length > 1) { ov["w"] = cleanW; needOv = true; }
                        if (needOv && iKey != "") chItemOverrides[iKey] = ov;
                    }
                    // Normalize uniform single-chest pools back to integer 1, and reduce uneven integer weights by GCD so JSON stays crisp!
                    Func<int, int, int> gcdFn = (a, b) => { while (b != 0) { int t = a % b; a = b; b = t; } return Math.Max(1, a); };
                    foreach (string tblCheck in new[] { "Named_Item_Drop", "Rare_Item_Drop" }) {
                        var sub = chItems.FindAll(it => {
                            var dfs = (object[])it["drops_From"];
                            if (dfs.Length != 1) return false;
                            foreach (object t in (object[])it["drop_Table"]) if (t.ToString() == tblCheck) return true;
                            return false;
                        });
                        if (sub.Count >= 2) {
                            int w0 = Convert.ToInt32(sub[0]["drop_Table_Weight"]);
                            bool allSame = true;
                            int g = w0;
                            foreach (var sIt in sub) {
                                int wi = Convert.ToInt32(sIt["drop_Table_Weight"]);
                                if (Math.Abs(wi - w0) > 35) allSame = false;
                                g = gcdFn(g, wi);
                            }
                            if (allSame) foreach (var sIt in sub) sIt["drop_Table_Weight"] = 1;
                            else if (g > 1) foreach (var sIt in sub) sIt["drop_Table_Weight"] = Convert.ToInt32(sIt["drop_Table_Weight"]) / g;
                        } else if (sub.Count == 1) {
                            sub[0]["drop_Table_Weight"] = 1;
                        }
                    }
                    if (anyWeightChanged) chestsFixedWeights++;

                    var namedChObj = new Dictionary<string, object> {
                        { "r", primRates },
                        { "pa", primPA },
                        { "reap", primHasReaper ? 1 : 0 }
                    };
                    if (regCoverage < 0.96 && regCoverage > 0.05) {
                        // Scale down pool_Chance for Named_Item_Drop when unrepresented non-equipment leaves (e.g. Demogorgon Solar/Lunar Augments 34%) consume part of Roll 1!
                        namedChObj["rep"] = Round4(regCoverage);
                    }
                    if (rareFrac > 0) namedChObj["rare"] = rareFrac;
                    if (legacyMythicSplit != null) namedChObj["mySplit"] = new double[] { Round4(legacyMythicSplit[0]), Round4(legacyMythicSplit[1]), Round4(legacyMythicSplit[2]), Round4(legacyMythicSplit[3]), Round4(legacyMythicSplit[4]) };
                    chChannels["Named_Item_Drop"] = namedChObj;

                    if (rareFrac > 0 && jsonRareCount > 0) {
                        var rareChObj = new Dictionary<string, object> {
                            { "r", primRates },
                            { "pa", primPA },
                            { "reap", primHasReaper ? 1 : 0 },
                            { "rare", rareFrac }
                        };
                        if (rareCoverage < 0.96 && rareCoverage > 0.05) rareChObj["rep"] = Round4(rareCoverage);
                        chChannels["Rare_Item_Drop"] = rareChObj;
                    }

                    // 2) Inspect ALL OTHER ROLLS on bestRt (Slave Lords blanks, Demogorgon 20% Duergarcraft, Isle of Dread 5% Augments, Vecna 10% Weapons / 7% Tomes, Shared Minor Artifacts, Filigrees!)
                    var bonusRolls = new List<Dictionary<string, object>>();
                    for (int ri = 0; ri < nRolls; ri++) {
                        if (ri == primaryRoll) continue;
                        var mE = rollLeafMaps[ri][3];
                        var mR = rollLeafMaps[ri][4];
                        if (mE.Count == 0 && mR.Count == 0) continue;

                        // Classify this secondary roll FIRST so we know whether to sum gear or filigrees!
                        int filCount = 0, maCount = 0, equipCount = 0, augCount = 0;
                        double wSXP = 0, wRF = 0, wProbSum = 0;
                        bool anyReap = false;
                        bool isSharnFil = rollDirectEntities[ri].Contains(0x7003244Du);
                        int sampleML = 0;
                        foreach (var kv in mR.Count > 0 ? mR : mE) {
                            var rec = items[kv.Key];
                            if (rec.IsFiligree) { filCount++; continue; }
                            if (rec.WeenieType.StartsWith("Ingredient") || rec.WeenieType.StartsWith("Cosmetic")) continue;
                            if (rec.WeenieType.StartsWith("Augment")) { augCount++; continue; }
                            if (rec.IsMinorArtifact) maCount++;
                            equipCount++;
                            if (sampleML == 0 && rec.EffML > 0) sampleML = rec.EffML;
                            bool feedable = (!rec.HasSXPOv || rec.SXPOv > 0) && (rec.TreasureType.StartsWith("Named") || rec.TreasureType.StartsWith("Raid")) &&
                                            (rec.WeenieType.StartsWith("Weapon") || rec.WeenieType.StartsWith("Armor") || rec.WeenieType.StartsWith("Shield") || rec.WeenieType.StartsWith("Clothing") || rec.WeenieType.StartsWith("Jewelry") || rec.WeenieType.StartsWith("Runearm") || rec.WeenieType.StartsWith("Missile"));
                            int sxp = rec.HasSXPOv ? rec.SXPOv : (feedable ? ComputeStandardSXP(rec.EffML) : 0);
                            double rf = ComputeReaperFragMult(rec, rec.EffML, kv.Value.HasReaper29, kv.Value.HasReaper2B);
                            if (rf > 0) anyReap = true;
                            wSXP += sxp * kv.Value.Prob;
                            wRF += rf * kv.Value.Prob;
                            wProbSum += kv.Value.Prob;
                        }

                        // Skip pure ingredient/cosmetic rolls!
                        if (equipCount == 0 && augCount == 0 && filCount == 0) continue;

                        double[] rRates = new double[5];
                        for (int di = 0; di < 5; di++) {
                            double s = 0;
                            foreach (var kv in rollLeafMaps[ri][di]) {
                                var rec = items[kv.Key];
                                if (filCount > 0 && equipCount == 0) {
                                    // Pure Filigree roll: sum ONLY Filigree leaves (excludes Sentience Toolkit Augment!)
                                    if (rec.IsFiligree) s += kv.Value.Prob;
                                } else {
                                    // Gear/Augment roll: sum ONLY non-ingredient, non-filigree, non-cosmetic leaves!
                                    if (!rec.IsFiligree && !rec.WeenieType.StartsWith("Ingredient") && !rec.WeenieType.StartsWith("Cosmetic")) s += kv.Value.Prob;
                                }
                            }
                            rRates[di] = Round4(Math.Min(1.0, s));
                        }
                        if (rRates[3] <= 0 && rRates[4] <= 0 && rRates[1] <= 0) continue;
                        int rPA = rollPostAdder[ri];

                        // Check if items in THIS roll already exist in JSON chItems (excluding Ingredients!)
                        var matchingJsonItems = new List<Dictionary<string, object>>();
                        foreach (var it in chItems) {
                            string tp = it["item_Type"].ToString();
                            if (tp != "Named_Equipment" && tp != "Non_Sentient_Equipment" && tp != "Augment") continue;
                            if (itemToDid.ContainsKey(it) && (mE.ContainsKey(itemToDid[it].Did) || mR.ContainsKey(itemToDid[it].Did))) {
                                matchingJsonItems.Add(it);
                            } else if (it["item_Name"].ToString().IndexOf("Duergarcraft Weapon/Shield", StringComparison.OrdinalIgnoreCase) >= 0 && rollDirectEntities[ri].Contains(0x7003F8E9u)) {
                                matchingJsonItems.Add(it);
                            }
                        }

                        if (matchingJsonItems.Count > 0) {
                            // Map to Extra_Item_Drop! Move items out of Named_Item_Drop if they were mistakenly mixed in (e.g. Slave Lords blanks, Isle of Dread Augments, Vecna Weapons/Tomes!)
                            bool allAlreadyInPrimary = true;
                            foreach (var mit in matchingJsonItems) {
                                if (!itemToDid.ContainsKey(mit) || !rollLeafMaps[primaryRoll][3].ContainsKey(itemToDid[mit].Did)) allAlreadyInPrimary = false;
                            }
                            if (!allAlreadyInPrimary) {
                                string extraTbl = chChannels.ContainsKey("Extra_Item_Drop") ? (chChannels.ContainsKey("Extra_Item_Drop_2") ? "Extra_Item_Drop_3" : "Extra_Item_Drop_2") : "Extra_Item_Drop";
                                string extraKey = (extraTbl == "Extra_Item_Drop") ? "_Extra_Item_Chance" : (extraTbl == "Extra_Item_Drop_2" ? "_Extra_Item_2_Chance" : "_Extra_Item_3_Chance");
                                cProps[chName + extraKey] = rRates[3];
                                if (cProps.ContainsKey(chName + extraKey + "_Approx")) cProps.Remove(chName + extraKey + "_Approx");
                                foreach (var mit in matchingJsonItems) {
                                    var dfs = (object[])mit["drops_From"];
                                    if (dfs.Length == 1) {
                                        var dts = new List<string>();
                                        foreach (object t in (object[])mit["drop_Table"]) dts.Add(t.ToString());
                                        bool inPrim = itemToDid.ContainsKey(mit) && rollLeafMaps[primaryRoll][3].ContainsKey(itemToDid[mit].Did);
                                        if (!inPrim) {
                                            mit["drop_Table"] = new object[] { extraTbl };
                                            chestsMovedExtra++;
                                        } else if (!dts.Contains(extraTbl)) {
                                            dts.Add(extraTbl);
                                            mit["drop_Table"] = dts.ToArray();
                                        }
                                    }
                                }
                                chChannels[extraTbl] = new Dictionary<string, object> {
                                    { "r", rRates },
                                    { "pa", rPA },
                                    { "reap", anyReap ? 1 : 0 }
                                };
                            }
                        } else if (maCount > 0 && maCount == equipCount && wProbSum > 0) {
                            // Unlisted Expansion-Wide Minor Artifact bonus roll! (Sharn, Feywild, Saltmarsh, Dread, Vecna, Demogorgon, etc.)
                            double avgSxp = Math.Round(wSXP / wProbSum, 1);
                            double avgRf = Math.Round(wRF / wProbSum, 3);
                            bonusRolls.Add(new Dictionary<string, object> {
                                { "label", "Minor Artifact (ML " + sampleML + ", pool of " + maCount + ")" },
                                { "kind", "minor_artifact" },
                                { "r", rRates },
                                { "pa", rPA },
                                { "sxp", avgSxp },
                                { "rf", avgRf },
                                { "reap", anyReap ? 1 : 0 }
                            });
                            bonusMARollsAdded++;
                        } else if (equipCount >= 10 && wProbSum > 0 && wSXP > 0) {
                            // Unlisted Expansion-Wide Weapon/Equipment pool! (e.g. Demogorgon 20% Duergarcraft Weapons, Myth Drannor 20% Fallen Age Weapons, Vecna 10% Shining Reliquary Weapons!)
                            string eqLabel = rollDirectEntities[ri].Contains(0x7003F8E9u) ? ("Duergarcraft Weapon/Shield (ML " + sampleML + ")")
                                           : (rollDirectEntities[ri].Contains(0x7003B343u) ? ("Fallen Age Weapon (ML " + sampleML + ")")
                                           : (rollDirectEntities[ri].Contains(0x7003A629u) ? ("Shining Reliquary Weapon (ML " + sampleML + ")")
                                           : ("Bonus Equipment Pool (ML " + sampleML + ", " + equipCount + " items)")));
                            double avgSxp = Math.Round(wSXP / wProbSum, 1);
                            double avgRf = Math.Round(wRF / wProbSum, 3);
                            bonusRolls.Add(new Dictionary<string, object> {
                                { "label", eqLabel },
                                { "kind", "extra_equipment" },
                                { "r", rRates },
                                { "pa", rPA },
                                { "sxp", avgSxp },
                                { "rf", avgRf },
                                { "reap", anyReap ? 1 : 0 }
                            });
                        } else if (filCount > 0 && isEpic) {
                            // Filigree drop roll! (Sharn, Ravenloft, Modern 0x70036B11 which ALSO embeds a 5% 1,000 Sentient XP Gem!)
                            if (!cProps.ContainsKey(chName + "_Filigree_Chance")) {
                                double filGemSxp = 0.0;
                                if (rRates[3] > 0.001) {
                                    foreach (var kv in mE) {
                                        var frec = items[kv.Key];
                                        if (frec.HasSXPOv && frec.SXPOv > 0) filGemSxp += (kv.Value.Prob / rRates[3]) * frec.SXPOv;
                                    }
                                    filGemSxp = Math.Round(filGemSxp, 1);
                                }
                                string fLabel = isSharnFil ? "Sharn Filigree (8.75% Rare on EE)"
                                              : (filGemSxp > 0 ? ("Sentient Filigree (20% Rare) + " + Math.Round(filGemSxp) + " avg SXP Gem") : "Sentient Filigree (20% Rare)");
                                var fRoll = new Dictionary<string, object> {
                                    { "label", fLabel },
                                    { "kind", "filigree" },
                                    { "r", rRates },
                                    { "pa", rPA },
                                    { "sxp", filGemSxp },
                                    { "rf", 0 },
                                    { "reap", 0 }
                                };
                                if (isSharnFil) {
                                    fRoll["sharn"] = 1;
                                    if (!chFlags.Contains("sharn_rare_filigree_bug")) chFlags.Add("sharn_rare_filigree_bug");
                                }
                                bonusRolls.Add(fRoll);
                                bonusFilRollsAdded++;
                            }
                        }
                    }

                    // Store DAT_CHEST_RATES entry
                    var chestRec = new Dictionary<string, object> {
                        { "did", "0x" + bestRt.ToString("X8") },
                        { "ch", chChannels }
                    };
                    if (bonusRolls.Count > 0) chestRec["bonus"] = bonusRolls;
                    if (chItemOverrides.Count > 0) chestRec["items"] = chItemOverrides;
                    if (chFlags.Count > 0) chestRec["flags"] = chFlags;
                    datChestRatesOut[rowId + "|" + chName] = chestRec;
                }

                // Pass 1B: Sync item-level metadata & fix Non_Sentient_Equipment / clear ML errors across ALL items in this row!
                foreach (var it in availList) {
                    string iKey = ShortItemKey(it["item_Link"].ToString());
                    string iName = it["item_Name"].ToString();
                    string iType = it["item_Type"].ToString();
                    int iML = Convert.ToInt32(it["item_Minimum_Level"]);
                    var rec = matchItem(it, isEpic, null);

                    // Special case: Demogorgon synthetic Duergarcraft Weapon/Shield placeholder -> real .dat stats!
                    if (rec == null && iName.IndexOf("Duergarcraft Weapon/Shield", StringComparison.OrdinalIgnoreCase) >= 0) {
                        if (iKey != "" && !datItemMetaOut.ContainsKey(iKey)) {
                            datItemMetaOut[iKey] = new Dictionary<string, object> {
                                { "did", "0x7003F8E9" },
                                { "ml", isEpic ? 35 : 11 },
                                { "tt", "N" },
                                { "wt", "W" },
                                { "rf", 0.85 }, // ~41 weapons (0.75) + ~4 shields (2.0) average ~0.86
                                { "rTab", "2B" },
                                { "my", new object[] { 33, 10 } }
                            };
                        }
                        continue;
                    }

                    if (rec == null) continue;

                    // Fix Heroic Slave Lords blanks (SentientXPOverride == 0) -> Non_Sentient_Equipment
                    if (iType == "Named_Equipment" && rec.HasSXPOv && rec.SXPOv == 0) {
                        it["item_Type"] = "Non_Sentient_Equipment";
                        iType = "Non_Sentient_Equipment";
                        itemsFixedType++;
                        changeLog.Add("[TYPE->Non_Sentient] " + rowId + " \"" + iName + "\" (SentientXPOverride=0)");
                    }
                    // Fix Wheloon / Storm Horns Random Treasure_Type gear (0x70023Axx) -> Non_Sentient_Equipment (matches existing Wheloon end-rewards!)
                    if (iType == "Named_Equipment" && rec.Did >= 0x70023A00u && rec.Did <= 0x70023BFFu && rec.TreasureType.StartsWith("Random")) {
                        it["item_Type"] = "Non_Sentient_Equipment";
                        iType = "Non_Sentient_Equipment";
                        itemsFixedType++;
                        changeLog.Add("[TYPE->Non_Sentient] " + rowId + " \"" + iName + "\" (Wheloon/Storm Horns Random TT)");
                    }
                    // Fix genuine ML mismatches where Treasure_BaseLevel > 0 clearly disagrees with JSON ML (excluding old Runearm override quirks)
                    if (iType == "Named_Equipment" && rec.BaseLevel > 0 && iML > 0 && rec.BaseLevel != iML && rec.BaseLevel <= 36 && !rec.WeenieType.StartsWith("Runearm")) {
                        // Only fix if within same tier (don't overwrite Epic/Heroic variant mismatches)
                        bool sameTier = (iML < 20 && rec.BaseLevel < 20) || (iML >= 20 && rec.BaseLevel >= 20);
                        if (sameTier) {
                            changeLog.Add("[ML FIX] " + rowId + " \"" + iName + "\": " + iML + " -> " + rec.BaseLevel + " (0x" + rec.Did.ToString("X8") + ")");
                            it["item_Minimum_Level"] = rec.BaseLevel;
                            iML = rec.BaseLevel;
                            itemsFixedML++;
                        }
                    }

                    // Populate DAT_ITEM_META once per unique item_Short_Key!
                    if (iKey != "" && !datItemMetaOut.ContainsKey(iKey)) {
                        itemsMatchedMeta++;
                        bool has29 = globalItemReap29.Contains(rec.Did);
                        bool has2B = globalItemReap2B.Contains(rec.Did);
                        int useML = iML > 0 ? iML : rec.EffML;
                        double rf = ComputeReaperFragMult(rec, useML, has29, has2B);

                        // Exact Sentient XP feedability
                        object sxpVal = null;
                        if (rec.HasSXPOv) sxpVal = rec.SXPOv;
                        else if (iType == "Non_Sentient_Equipment" || rec.WeenieType.StartsWith("Wand") && !rec.TreasureType.StartsWith("Named") || rec.WeenieType.StartsWith("Potion") || rec.WeenieType.StartsWith("Augment") || rec.WeenieType.StartsWith("Ingredient") || rec.IsFiligree) {
                            sxpVal = 0;
                        } else if (iType == "Named_Equipment" && rec.TreasureType.StartsWith("Random")) {
                            // Classic Random-TT Runearms/Gem of Many Facets/Mysterious Ring
                            if (rec.Did >= 0x70023A00u && rec.Did <= 0x70023BFFu) sxpVal = 0;
                        }

                        var quirks = new List<string>();
                        if (rec.CompatSlot == "Head" && has2B && !has29) quirks.Add("broken_helm_reaper");
                        if (globalItemMythicOmitted.Contains(rec.Did)) quirks.Add("mythic_eats_item");
                        if (globalItemWrongMythic.Contains(rec.Did)) quirks.Add("wrong_slot_mythic");
                        if (rec.HasSXPOv && rec.SXPOv == 0) quirks.Add("sxp_override_0");
                        if (iType == "Named_Equipment" && rec.TreasureType.StartsWith("Random")) quirks.Add("random_treasure_type");
                        // Data-driven missing Reaper / missing Mythic detection on modern Legendary Named Equipment (ML >= 28)
                        // that actually drop in an Epic/Legendary .dat chest (excludes End-Reward-only / Crafting-only / Quivers / Wands)
                        bool crunchableEquip = rec.WeenieType.StartsWith("Weapon") || rec.WeenieType.StartsWith("Armor") ||
                                               rec.WeenieType.StartsWith("Shield") || rec.WeenieType.StartsWith("Clothing") ||
                                               rec.WeenieType.StartsWith("Jewelry") || rec.WeenieType.StartsWith("Runearm");
                        if (useML >= 28 && iType == "Named_Equipment" && crunchableEquip && itemToRootsE.ContainsKey(rec.Did)) {
                            if (!has29 && !has2B) quirks.Add("missing_reaper");
                            if (!globalItemMythic.ContainsKey(rec.Did)) quirks.Add("missing_mythic");
                        }

                        var meta = new Dictionary<string, object> {
                            { "did", "0x" + rec.Did.ToString("X8") },
                            { "ml", useML },
                            { "tt", ShortTT(rec.TreasureType) },
                            { "wt", ShortWT(rec.WeenieType) },
                            { "rf", rf }
                        };
                        if (sxpVal != null) meta["sxp"] = sxpVal;
                        if (rec.IsMinorArtifact) meta["ma"] = 1;
                        if (has29) meta["rTab"] = "29"; else if (has2B) meta["rTab"] = "2B";
                        if (globalItemMythic.ContainsKey(rec.Did)) {
                            var gm = globalItemMythic[rec.Did];
                            meta["my"] = new object[] { gm.Item1, gm.Item2 };
                        }
                        if (quirks.Count > 0) meta["q"] = quirks;
                        datItemMetaOut[iKey] = meta;
                    }
                }
            }

            Console.WriteLine("=== DAT LOOT BUILD SUMMARY ===");
            Console.WriteLine("Matched chests in DAT_CHEST_RATES:       " + datChestRatesOut.Count);
            Console.WriteLine("  Chests with updated Elite base rate:   " + chestsUpdatedRates);
            Console.WriteLine("  Chests with fixed Rare_Item_Drop:      " + chestsFixedRare);
            Console.WriteLine("  Chests with exact .dat item weights:   " + chestsFixedWeights);
            Console.WriteLine("  Items moved to Extra_Item_Drop:        " + chestsMovedExtra);
            Console.WriteLine("  Expansion Minor Artifact bonus rolls:  " + bonusMARollsAdded);
            Console.WriteLine("  Expansion Filigree bonus rolls:        " + bonusFilRollsAdded);
            Console.WriteLine("Matched unique items in DAT_ITEM_META:   " + datItemMetaOut.Count);
            Console.WriteLine("  Items fixed to Non_Sentient_Equipment: " + itemsFixedType);
            Console.WriteLine("  Items with ML fixed from .dat:         " + itemsFixedML);
            Console.WriteLine("\n--- ITEM TYPE & ML CHANGE LOG (" + changeLog.Count + ") ---");
            foreach (var l in changeLog) Console.WriteLine("  " + l);

            if (!dryRun) {
                var utf8NoBom = new UTF8Encoding(false);
                // Write updated JSON table data
                File.WriteAllText(outTablePath, ser.Serialize(rows), utf8NoBom);

                // Write JavaScript/dat_Loot_Data.js
                var sb = new StringBuilder();
                sb.AppendLine("/* Auto-generated from DDO client_gamelogic.dat via Scripts/build_dat_loot_data.ps1 */");
                sb.AppendLine("/* Exact per-difficulty chest drop rates, PostAdder flags, Mythic/Reaper mutation odds, Reaper Forge fragment rules, and Sentient XP overrides. */");
                sb.AppendLine("const DAT_LOOT_QUIRK_TEXT = {");
                sb.AppendLine("  \"broken_helm_reaper\": \"Wired to non-helmet Reaper table (0x7002DF2B): cannot naturally roll +2 All Ability Scores and fizzles 25% of Reaper hits blank (0.75 frags/hit; can still craft +2 All Stats at Reaper Forge).\",");
                sb.AppendLine("  \"mythic_eats_item\": \"Omitted from Mythic sub-pool: every Mythic hit removes this item from the pool (effective chance multiplied by Non-Mythic gate).\",");
                sb.AppendLine("  \"wrong_slot_mythic\": \"Wired to Head Mythic (+1/+3 PRR/MRR) instead of Weapon Mythic in game files.\",");
                sb.AppendLine("  \"missing_reaper\": \"No Reaper mutation attached in chest table (0% natural Reaper bonus / 0 Reaper Fragments).\",");
                sb.AppendLine("  \"missing_mythic\": \"No Mythic mutation attached in chest table (0% natural Mythic bonus).\",");
                sb.AppendLine("  \"sxp_override_0\": \"SentientXPOverride = 0 in game files (cannot be fed for Sentient XP).\",");
                sb.AppendLine("  \"random_treasure_type\": \"Tagged Treasure_Type = Random in game files (not crunchable at the Reaper Forge).\",");
                sb.AppendLine("  \"inverted_postadder\": \"Inverted loot table in game files: Normal (90%) > Hard (84%) > Elite/Reaper (67%), and Discovery/VIP/Reaper bonuses actively LOWER the drop rate!\",");
                sb.AppendLine("  \"no_postadder\": \"No Treasure_NamedDiceRollBonus PostAdder in game files: flat drop rate unaffected by Discovery Elixirs, VIP, Djinn, or Reaper Skulls.\",");
                sb.AppendLine("  \"hard_lt_normal\": \"Hard drop rate (16%) is lower than Normal (33%) in game files.\",");
                sb.AppendLine("  \"reaper_lt_elite\": \"Reaper difficulty drop rate is lower than Elite in game files.\",");
                sb.AppendLine("  \"casual_gt_normal\": \"Casual drop rate is higher than Normal in game files.\",");
                sb.AppendLine("  \"reaper_missing_gems\": \"Abyssal Gems roll omitted on Heroic Reaper difficulty in game files.\",");
                sb.AppendLine("  \"sharn_rare_filigree_bug\": \"Sharn Rare Filigrees: skewed 75% Tier A (10% Rare) / 25% Tier B (5% Rare) = 8.75% Rare on EE, and backwards Treasure_MythicDiceRollBonus shrinks Rare chance toward 0% as Mythic skull bonuses rise!\"");
                sb.AppendLine("};");
                sb.Append("const DAT_ITEM_META = ");
                sb.Append(ser.Serialize(datItemMetaOut));
                sb.AppendLine(";");
                sb.Append("const DAT_CHEST_RATES = ");
                sb.Append(ser.Serialize(datChestRatesOut));
                sb.AppendLine(";");
                File.WriteAllText(outDatJsPath, sb.ToString(), utf8NoBom);
            }
        } finally { gfs.Close(); efs.Close(); }
    }
}
'@

Add-Type -TypeDefinition $builderCs -Language CSharp -ReferencedAssemblies System.Web.Extensions
$eng = [DdoDatEngine]::Open($DdoDir)
[DatLootDataBuilder]::Run($eng, $tmpInJson, $tmpOutTableJson, $tmpOutDatJs, [bool]$DryRun)

if (-not $DryRun) {
    # Reformat JSON_Table.js in exact existing pretty-per-row style!
    Add-Type -AssemblyName System.Web.Extensions
    $ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
    $ser.MaxJsonLength = 2147483647
    $outRows = $ser.DeserializeObject([IO.File]::ReadAllText($tmpOutTableJson, [System.Text.Encoding]::UTF8))

    $keys = @(
        'completed','level','adventure_Tier','available_Adventure_Tiers','adventure_Name','adventure_Link',
        'adventure_Type','adventure_Length','location','location_Link','adventure_Pack','adventure_Pack_Link',
        'patron','chest_Properties','available_Items','saga_Contribution','saga_Link','saga_Experience',
        'base_Experience','experience_Modifiers','optional_Objectives','total_Experience','reaper_Experience',
        'total_Favor','available_Favor','collectables','average_Sentient_Experience','average_Reaper_Fragments',
        'custom_Weight','total_Weight','base_Time','travel_Time','total_Time','total_Weight_Over_Time',
        'damage_Reduction_Information','notes'
    )
    $sb = New-Object System.Text.StringBuilder
    [void]$sb.Append('[')
    for ($i = 0; $i -lt $outRows.Count; $i++) {
        if ($i -gt 0) { [void]$sb.Append(",`r`n") }
        $r = $outRows[$i]
        [void]$sb.Append("{`r`n")
        $first = $true
        foreach ($k in $keys) {
            if (-not $r.ContainsKey($k)) { continue }
            if (-not $first) { [void]$sb.Append(",`r`n") }
            $first = $false
            [void]$sb.Append("`t`"$k`": " + $ser.Serialize($r[$k]))
        }
        # Preserve any extra keys
        foreach ($k in $r.Keys) {
            if ($keys -contains $k) { continue }
            if (-not $first) { [void]$sb.Append(",`r`n") }
            $first = $false
            [void]$sb.Append("`t`"$k`": " + $ser.Serialize($r[$k]))
        }
        [void]$sb.Append("`r`n}")
    }
    [void]$sb.Append(']')

    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [IO.File]::WriteAllText($tablePath, $tablePrefix + $sb.ToString() + $tableSuffix, $utf8NoBom)
    Copy-Item $tmpOutDatJs $outDatJsPath -Force
    Write-Host "`nWrote JavaScript\JSON_Table.js and JavaScript\dat_Loot_Data.js successfully!"
}
