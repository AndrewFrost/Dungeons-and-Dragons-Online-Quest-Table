<#
.SYNOPSIS
    Extracts authoritative item effects, weapon/armor stats, augment slots,
    DDO SetBonus_Table (290 entries), and Cannith Crafting ML 1-36 baseline
    directly from DDO's local client_gamelogic.dat + client_local_English.dat
    and writes JavaScript/dat_Item_Effects.js (UTF-8 no BOM).
#>
param(
    [string]$DdoDir = ""
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$datLootPath = Join-Path $repoRoot "JavaScript\dat_Loot_Data.js"
$outPath = Join-Path $repoRoot "JavaScript\dat_Item_Effects.js"
$legacyOutPath = Join-Path $repoRoot "JavaScript\dat_Legacy_Items.js"

if (-not $DdoDir) {
    foreach ($cand in @(
        "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
        "D:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
        "C:\Program Files\StandingStoneGames\Dungeons & Dragons Online",
        "D:\Program Files\StandingStoneGames\Dungeons & Dragons Online"
    )) {
        if (Test-Path (Join-Path $cand "client_gamelogic.dat")) { $DdoDir = $cand; break }
    }
}
if (-not $DdoDir -or -not (Test-Path (Join-Path $DdoDir "client_gamelogic.dat"))) {
    throw "Could not locate client_gamelogic.dat. Pass -DdoDir explicitly."
}

$decSrc = [IO.File]::ReadAllText((Join-Path $repoRoot "Scripts\ddo_dat_decoder.ps1"), [Text.Encoding]::UTF8)
$cs0 = $decSrc.IndexOf("using System;")
$cs1 = $decSrc.IndexOf("'@", $cs0)
$coreCs = $decSrc.Substring($cs0, $cs1 - $cs0)

# Read DAT_ITEM_META keys -> DIDs so we extract every mapped item in JSON_Table
$rawDM = [IO.File]::ReadAllText($datLootPath, [Text.Encoding]::UTF8)
$dmIdx = $rawDM.IndexOf("const DAT_ITEM_META = {")
if ($dmIdx -lt 0) { throw "Could not find DAT_ITEM_META in dat_Loot_Data.js" }
$dmStart = $rawDM.IndexOf("{", $dmIdx)
$dmEnd = $rawDM.IndexOf("};", $dmStart)
$tmpDmJson = Join-Path $env:TEMP "ddo_item_effects_dm.json"
[IO.File]::WriteAllText($tmpDmJson, $rawDM.Substring($dmStart, $dmEnd - $dmStart + 1), (New-Object Text.UTF8Encoding($false)))

$builderCs = "using System.Text.RegularExpressions;`nusing System.Web.Script.Serialization;`n" + $coreCs + @'

public class DatItemEffectsBuilder {
    static readonly Dictionary<string, string> WEAPON_TYPE_MAP = new Dictionary<string, string> {
        { "BastardSword", "Bastard Sword" }, { "Bastardsword", "Bastard Sword" },
        { "BattleAxe", "Battle Axe" }, { "Battleaxe", "Battle Axe" },
        { "GreatAxe", "Greataxe" },
        { "GreatCrossbow", "Great Crossbow" }, { "GreatClub", "Greatclub" }, { "GreatSword", "Greatsword" },
        { "HandAxe", "Hand Axe" }, { "Handaxe", "Hand Axe" },
        { "HeavyCrossbow", "Heavy Crossbow" }, { "HeavyMace", "Heavy Mace" },
        { "HeavyPick", "Heavy Pick" }, { "LightCrossbow", "Light Crossbow" }, { "LightHammer", "Light Hammer" },
        { "LightMace", "Light Mace" }, { "Lightmace", "Light Mace" },
        { "LightPick", "Light Pick" }, { "QuarterStaff", "Quarterstaff" },
        { "RepeatingHeavyCrossbow", "Repeating Heavy Crossbow" }, { "RepeatingLightCrossbow", "Repeating Light Crossbow" },
        { "ShortBow", "Shortbow" }, { "ShortSword", "Shortsword" }, { "LongBow", "Longbow" },
        { "LongSword", "Longsword" }, { "DwarvenWaraxe", "Dwarven Waraxe" }, { "DwarvenWarAxe", "Dwarven Waraxe" },
        { "ThrowingAxe", "Throwing Axe" }, { "ThrowingDagger", "Throwing Dagger" }, { "ThrowingHammer", "Throwing Hammer" },
        { "WarHammer", "Warhammer" }, { "HandWraps", "Handwraps" }, { "Handwraps", "Handwraps" }
    };

    static string CleanEnumName(string raw) {
        if (string.IsNullOrEmpty(raw)) return "";
        int sp = raw.IndexOf(' ');
        string s = sp > 0 ? raw.Substring(0, sp) : raw;
        return s.Trim();
    }

    static string CleanStr(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        s = s.Replace("\\n", "\n").Replace("\r", "").Trim();
        s = Regex.Replace(s, @"<[^>]+>", "");
        s = Regex.Replace(s, @"\s+", " ").Trim();
        return s;
    }

    static string DecodeSlot(string compatSlot, string wtRaw) {
        string wt = CleanEnumName(wtRaw);
        if (wt == "Armor") return "Armor";
        if (wt == "Shield") return "Shield";
        if (wt == "Weapon") return "Weapon";
        if (wt == "Wand") return "Weapon";
        if (wt == "Runearm") return "Rune Arm";
        if (wt == "Missile") return "Ammo";
        if (wt == "BagOfSingletons") return "Quiver";
        if (wt == "Augment") return "Augment";
        switch (compatSlot) {
            case "Head": return "Head";
            case "Eye": return "Eye";
            case "Armor": return "Eye";
            case "Wrists": return "Armor";
            case "Ammo": return "Cloak";
            case "Backpack": return "Finger";
            case "0xC0000080": return "Wrist";
            case "0xC0000100": return "Trinket";
            case "0xC0000200": return "Neck";
            case "0xC0000400": return "Hand";
            case "0xC0000800": return "Waist";
            case "0xC0001000": return "Feet";
            case "0xC0002000": return "Weapon";
            case "0xC0006000": return "Weapon";
            case "0xC0004000": return "Offhand";
            case "0xC0020000": return "Quiver";
            case "0xC0010000": return "Rune Arm";
        }
        return "";
    }

    static List<string> DecodeDamageFlags(ulong flags) {
        var list = new List<string>();
        if ((flags & 0x01UL) != 0) list.Add("Slash");
        if ((flags & 0x02UL) != 0) list.Add("Pierce");
        if ((flags & 0x04UL) != 0) list.Add("Bludgeon");
        if ((flags & 0x40UL) != 0) list.Add("Magic");
        if ((flags & 0x80UL) != 0) list.Add("Good");
        if ((flags & 0x100UL) != 0) list.Add("Evil");
        if ((flags & 0x200UL) != 0) list.Add("Lawful");
        if ((flags & 0x400UL) != 0) list.Add("Chaotic");
        if ((flags & 0x800UL) != 0) list.Add("Silver");
        if ((flags & 0x1000UL) != 0) list.Add("Adamantine");
        if ((flags & 0x2000UL) != 0) list.Add("Cold Iron");
        if ((flags & 0x4000UL) != 0) list.Add("Byeshk");
        if ((flags & 0x8000UL) != 0) list.Add("Mithral");
        return list;
    }

    static string NormalizeBonusChannel(string raw) {
        if (string.IsNullOrEmpty(raw)) return "enhancement";
        string s = raw.ToLowerInvariant();
        if (s.Contains("insight")) return "insightful";
        if (s.Contains("quality")) return "quality";
        if (s.Contains("profane")) return "profane";
        if (s.Contains("sacred")) return "sacred";
        if (s.Contains("artifact")) return "artifact";
        if (s.Contains("exceptional")) return "exceptional";
        if (s.Contains("competence")) return "competence";
        if (s.Contains("equipment")) return "equipment";
        if (s.Contains("resistance")) return "resistance";
        if (s.Contains("vitality")) return "vitality";
        if (s.Contains("luck")) return "luck";
        if (s.Contains("alchem")) return "alchemical";
        if (s.Contains("music")) return "music";
        if (s.Contains("psionic") || s.Contains("psi")) return "psionic";
        if (s.Contains("morale")) return "morale";
        if (s.Contains("deflect")) return "deflection";
        if (s.Contains("enh")) return "enhancement";
        return "enhancement";
    }

    static bool MapStatTailToKey(string tail, out string statKey) {
        statKey = "";
        if (tail.Contains("cap")) return false;
        if (tail.Contains("doublestrike")) { statKey = "doublestrike"; return true; }
        if (tail.Contains("doubleshot")) { statKey = "doubleshot"; return true; }
        if (tail.Contains("melee and ranged power") || tail.Contains("melee power")) { statKey = "melee_power"; return true; }
        if (tail.Contains("ranged power")) { statKey = "ranged_power"; return true; }
        if (tail.Contains("helpless") || tail.Contains("no mercy")) { statKey = "helpless_dmg"; return true; }
        if (tail.Contains("armor-piercing") || tail.Contains("armor piercing") || tail.Contains("fortification bypass")) { statKey = "armor_pierce"; return true; }
        if (tail.Contains("fortification")) { statKey = "fort"; return true; }
        if (tail.Contains("magical sheltering") || tail.Contains("magical resistance rating") || tail == "mrr") { statKey = "mrr"; return true; }
        if (tail.Contains("physical sheltering") || tail.Contains("physical resistance rating") || tail.Contains("sheltering") || tail == "prr") { statKey = "prr"; return true; }
        if (tail.Contains("all spell dcs") || tail.Contains("spell focus mastery") || Regex.IsMatch(tail, @"\b(evocation|necromancy|enchantment|conjuration|transmutation|abjuration|illusion)\s+(?:focus|dcs?)")) { statKey = "spell_dc"; return true; }
        if (tail.Contains("spell pen")) { statKey = "spell_pen"; return true; }
        if (tail.Contains("spell power") || tail.Contains("spellpower") || tail.Contains("potency") || tail.StartsWith("power of the ") || tail.StartsWith("combustion") || tail.StartsWith("glaciation") || tail.StartsWith("corrosion") || tail.StartsWith("magnetism") || tail.StartsWith("impulse") || tail.StartsWith("radiance") || tail.StartsWith("devotion") || tail.StartsWith("nullification") || tail.StartsWith("resonance") || tail.StartsWith("reconstruction")) { statKey = "spell_power"; return true; }
        if (tail.Contains("lore") || tail.Contains("spell critical chance")) { statKey = "spell_lore"; return true; }
        if (tail.Contains("healing amplification") || tail.Contains("positive amplification")) { statKey = "hamp"; return true; }
        if (tail.Contains("dodge")) { statKey = "dodge"; return true; }
        if (tail.Contains("deadly") || tail == "damage" || tail == "weapon damage") { if (!tail.Contains("crit") && !tail.Contains("sneak") && !tail.Contains("spell")) { statKey = "deadly"; return true; } }
        if (tail.Contains("accuracy") || tail == "attack" || tail == "to-hit") { if (!tail.Contains("sneak")) { statKey = "accuracy"; return true; } }
        if (tail.Contains("seeker")) { statKey = "seeker"; return true; }
        if (tail.Contains("deception") || tail.Contains("sneak attack bonus")) { statKey = "deception"; return true; }
        if (tail.Contains("imbue dice")) { statKey = "imbue_dice"; return true; }
        if (tail == "resistance" || tail.Contains("all saves") || tail.Contains("saving throw") || tail.Contains("parrying")) { statKey = "saves"; return true; }
        if (tail.Contains("vitality") || tail.Contains("false life") || tail.Contains("hit points") || tail.Contains("lifeforce")) { statKey = "vitality"; return true; }
        if (tail.Contains("spell points") || tail.Contains("wizardry")) { statKey = "wizardry"; return true; }
        if (tail.Contains("speed") || tail.Contains("striding")) { statKey = "speed"; return true; }
        if (tail == "strength" || tail.EndsWith(" strength")) { statKey = "str"; return true; }
        if (tail == "dexterity" || tail.EndsWith(" dexterity")) { statKey = "dex"; return true; }
        if (tail == "constitution" || tail.EndsWith(" constitution")) { statKey = "con"; return true; }
        if (tail == "intelligence" || tail.EndsWith(" intelligence")) { statKey = "int"; return true; }
        if (tail == "wisdom" || tail.EndsWith(" wisdom")) { statKey = "wis"; return true; }
        if (tail == "charisma" || tail.EndsWith(" charisma")) { statKey = "cha"; return true; }
        return false;
    }

    static bool TryMapEffectLineToStat(string line, out string statKey, out string channel, out double val) {
        statKey = ""; channel = "enhancement"; val = 0;
        if (string.IsNullOrEmpty(line)) return false;
        string s = CleanStr(line);
        if (s.Length == 0 || s.StartsWith("Set:", StringComparison.OrdinalIgnoreCase)) return false;
        string sLow = s.ToLowerInvariant();
        if (sLow.Contains("cap") || sLow.Contains("resistance rating cap") || sLow.Contains("maximum dodge")) return false;

        // Format A: Item Effect_Name (name-first, e.g. "Insightful Armor-Piercing +10%", "Deadly +11", "Magical Sheltering +13")
        var mA = Regex.Match(s, @"^(?:(Artifact|Insightful|Insight|Quality|Profane|Sacred|Exceptional|Competence|Equipment|Enhancement|Resistance|Vitality|Luck|Alchemical|Morale|Psionic)\s+)?(.+?)\s*\+(\d+(?:\.\d+)?)(?!d\d)%?$", RegexOptions.IgnoreCase);
        if (mA.Success) {
            if (double.TryParse(mA.Groups[3].Value, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out val) && val > 0) {
                string rawName = mA.Groups[2].Value.Trim().ToLowerInvariant();
                if (MapStatTailToKey(rawName, out statKey)) {
                    if (mA.Groups[1].Success && mA.Groups[1].Value != "") channel = NormalizeBonusChannel(mA.Groups[1].Value);
                    else if (statKey == "deadly" || statKey == "accuracy" || statKey == "hamp") channel = "competence";
                    else if (statKey == "saves" && rawName == "resistance") channel = "resistance";
                    else if (statKey == "spell_power" || statKey == "spell_lore" || statKey == "spell_dc" || statKey == "spell_pen") channel = "equipment";
                    else channel = "enhancement";
                    return true;
                }
            }
        }

        // Format B: Set Bonus description (number-first, MUST have explicit '+' and NOT followed by dice notation like 4d6!)
        var mB = Regex.Match(s, @"(?<!\d)\+(\d+(?:\.\d+)?)(?!d\d)\s*%?\s*(?:(Artifact|Insightful|Insight|Quality|Profane|Sacred|Exceptional|Competence|Equipment|Enhancement|Resistance|Vitality|Luck|Alchemical|Morale|Psionic)\s+)?(?:bonus\s+to\s+)?(.+)$", RegexOptions.IgnoreCase);
        if (mB.Success) {
            if (double.TryParse(mB.Groups[1].Value, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out val) && val > 0) {
                string tail = mB.Groups[3].Value.Trim().ToLowerInvariant();
                // Trim trailing punctuation / clauses cleanly
                tail = Regex.Replace(tail, @"\s*(?:\.|;|,).*$", "").Trim();
                if (MapStatTailToKey(tail, out statKey)) {
                    channel = (mB.Groups[2].Success && mB.Groups[2].Value != "") ? NormalizeBonusChannel(mB.Groups[2].Value) : NormalizeBonusChannel(s);
                    return true;
                }
            }
        }

        // Format C: Embedded "+50 Fire Spellpower" after a sentence (e.g. Wreath of Flame T4)
        var mC = Regex.Match(s, @"(?:^|\.\s*)\+(\d+(?:\.\d+)?)(?!d\d)\s*%?\s+(?:[A-Za-z]+\s+)?(spell\s*power|spellpower|spell\s+dcs?|doublestrike|doubleshot|melee\s+power|ranged\s+power|armor[- ]piercing|fortification|physical\s+resistance\s+rating|magical\s+resistance\s+rating)", RegexOptions.IgnoreCase);
        if (mC.Success) {
            if (double.TryParse(mC.Groups[1].Value, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out val) && val > 0) {
                if (MapStatTailToKey(mC.Groups[2].Value.ToLowerInvariant(), out statKey)) {
                    channel = NormalizeBonusChannel(s);
                    return true;
                }
            }
        }
        return false;
    }

    static List<object[]> ExtractStructuredStatsFromModText(string modText, string descText, out bool usedDescFallback) {
        usedDescFallback = false;
        var outList = new List<object[]>();
        var seen = new HashSet<string>();
        if (!string.IsNullOrEmpty(modText)) {
            foreach (Match mm in Regex.Matches(modText, @"Mod=\{([^}]+)\}")) {
                string body = mm.Groups[1].Value;
                var btM = Regex.Match(body, @"Mod_BonusType=([A-Za-z_]+)");
                string ch = btM.Success ? NormalizeBonusChannel(btM.Groups[1].Value) : "enhancement";
                if (ch == "unique") ch = "artifact";
                // Look for known Mod_Destination & numeric value
                var destM = Regex.Match(body, @"Mod_Destination=([A-Za-z0-9_@.:]+)");
                if (!destM.Success) continue;
                string dest = destM.Groups[1].Value;
                string dLow = dest.ToLowerInvariant();
                string st = ""; bool isFracPct = false;
                if (dLow.Contains("meleeweaponpower")) { st = "melee_power"; isFracPct = true; }
                else if (dLow.Contains("rangedweaponpower")) { st = "ranged_power"; isFracPct = true; }
                else if (dLow.Contains("doublestrikeprocchance")) { st = "doublestrike"; isFracPct = true; }
                else if (dLow.Contains("doubleshotprocchance")) { st = "doubleshot"; isFracPct = true; }
                else if (dLow.Contains("helplessbully") || dLow.Contains("defenselesstarget_attackerdamage")) { st = "helpless_dmg"; isFracPct = true; }
                else if (dLow.Contains("feat_armorpiercing")) { st = "armor_pierce"; isFracPct = true; }
                else if ((dLow.Contains("physicalresistance") || dLow.EndsWith("prr")) && !dLow.Contains("cap") && !dLow.Contains("max") && !dLow.Contains("limit")) { st = "prr"; }
                else if ((dLow.Contains("magicalresistance") || dLow.EndsWith("mrr")) && !dLow.Contains("cap") && !dLow.Contains("max") && !dLow.Contains("limit")) { st = "mrr"; }
                else if (dLow.Contains("fortification")) { st = "fort"; isFracPct = true; }
                else if (dLow.Contains("dodgechance")) { st = "dodge"; isFracPct = true; }
                else if (dLow.Contains("positivehealingamp") || dLow.Contains("healingamplification")) { st = "hamp"; isFracPct = true; }
                else if (dLow.Contains("strength_effect") || dLow.EndsWith(".strength")) { st = "str"; }
                else if (dLow.Contains("dexterity_effect") || dLow.EndsWith(".dexterity")) { st = "dex"; }
                else if (dLow.Contains("constitution_effect") || dLow.EndsWith(".constitution")) { st = "con"; }
                else if (dLow.Contains("intelligence_effect") || dLow.EndsWith(".intelligence")) { st = "int"; }
                else if (dLow.Contains("wisdom_effect") || dLow.EndsWith(".wisdom")) { st = "wis"; }
                else if (dLow.Contains("charisma_effect") || dLow.EndsWith(".charisma")) { st = "cha"; }
                else if (dLow.Contains("imbuedice")) { st = "imbue_dice"; }
                else if (dLow.Contains("universalspellpower")) { st = "spell_power"; }
                else if (dLow.Contains("spellpenetration")) { st = "spell_pen"; }
                if (st == "") continue;
                var valM = Regex.Match(body, Regex.Escape(dest) + @"=(-?\d+(?:\.\d+)?)");
                if (!valM.Success) continue;
                double v = double.Parse(valM.Groups[1].Value, System.Globalization.CultureInfo.InvariantCulture);
                if (isFracPct && Math.Abs(v) <= 2.5) v = Math.Round(v * 100.0, 1);
                if (v <= 0) continue;
                double rv = Math.Abs(v - Math.Round(v)) < 0.05 ? Math.Round(v) : v;
                string sk = st + "|" + ch + "|" + rv;
                if (seen.Add(sk)) outList.Add(new object[] { st, ch, rv });
                // Dual Melee & Ranged Power? Handled separately via descText too
            }
        }
        // Supplement from clean multi-line description so Spell DCs, "Melee and Ranged Power", Saves, Deadly, etc. are always captured
        if (!string.IsNullOrEmpty(descText)) {
            // Try to extract Spell Focus DCs & MRR Cap cleanly from description
            string[] lines = descText.Replace("\\n", "\n").Split('\n');
            foreach (var rawL in lines) {
                string cl = CleanStr(rawL);
                if (cl.Length == 0) continue;
                if (Regex.IsMatch(cl, @"^(\+\d+)\s+Artifact\s+bonus\s+to\s+Spell\s+DCs", RegexOptions.IgnoreCase)) {
                    var dm = Regex.Match(cl, @"\+?(\d+)");
                    if (dm.Success && seen.Add("spell_dc|artifact|" + dm.Groups[1].Value)) outList.Add(new object[] { "spell_dc", "artifact", double.Parse(dm.Groups[1].Value) });
                    continue;
                }
                if (Regex.IsMatch(cl, @"melee\s+and\s+ranged\s+power", RegexOptions.IgnoreCase)) {
                    var pm = Regex.Match(cl, @"\+?(\d+)");
                    if (pm.Success) {
                        string ch = NormalizeBonusChannel(cl);
                        double pv = double.Parse(pm.Groups[1].Value);
                        if (pv > 0) {
                            if (seen.Add("melee_power|" + ch + "|" + pv)) outList.Add(new object[] { "melee_power", ch, pv });
                            if (seen.Add("ranged_power|" + ch + "|" + pv)) outList.Add(new object[] { "ranged_power", ch, pv });
                        }
                    }
                    continue;
                }
                string st, ch2; double v2;
                if (TryMapEffectLineToStat(cl, out st, out ch2, out v2)) {
                    // Skip adding duplicate stat+channel if Mod_Array already recorded it
                    bool dupStatCh = false;
                    foreach (var ex in outList) {
                        if ((string)ex[0] == st && (string)ex[1] == ch2) { dupStatCh = true; break; }
                    }
                    if (!dupStatCh && seen.Add(st + "|" + ch2 + "|" + v2)) {
                        usedDescFallback = true;
                        outList.Add(new object[] { st, ch2, Math.Abs(v2 - Math.Round(v2)) < 0.05 ? Math.Round(v2) : v2 });
                    }
                }
            }
        }
        return outList;
    }

    static double EvalEquation(string eqText, Dictionary<string, double> vars, Func<uint, int, double> getProgVal) {
        if (string.IsNullOrEmpty(eqText)) return 0;
        var pgM = Regex.Match(eqText, @"Equation_Progression=0x([0-9A-Fa-f]{8})");
        if (pgM.Success && getProgVal != null) {
            uint pgDid = Convert.ToUInt32(pgM.Groups[1].Value, 16);
            if (pgDid != 0) {
                string drvName = "";
                var ldm = Regex.Match(eqText, @"Equation_LevelDriver=([A-Za-z0-9_]+)");
                if (ldm.Success && ldm.Groups[1].Value != "Invalid") drvName = ldm.Groups[1].Value;
                else {
                    var vdm = Regex.Match(eqText, @"Equation_ValueDriver=([A-Za-z0-9_]+)");
                    if (vdm.Success && vdm.Groups[1].Value != "Invalid") drvName = vdm.Groups[1].Value;
                }
                double drvIdx = 0;
                if (drvName != "") vars.TryGetValue(drvName, out drvIdx);
                return getProgVal(pgDid, (int)Math.Round(drvIdx));
            }
        }
        double baseB = 0, mult = 0;
        var bm = Regex.Match(eqText, @"Equation_ValueDriverBaseBonus=(-?\d+(?:\.\d+)?)");
        if (bm.Success) double.TryParse(bm.Groups[1].Value, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out baseB);
        var mm = Regex.Match(eqText, @"Equation_ValueDriverMultiplier=(-?\d+(?:\.\d+)?)");
        if (mm.Success) double.TryParse(mm.Groups[1].Value, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out mult);
        var dm = Regex.Match(eqText, @"Equation_ValueDriver=([A-Za-z0-9_]+)");
        double drv = 0;
        if (dm.Success && dm.Groups[1].Value != "Invalid") vars.TryGetValue(dm.Groups[1].Value, out drv);
        return Math.Floor(baseB + drv * mult + 1e-6);
    }

    static string FormatPowerEffectName(string rawName, string eq1, string eq2, Dictionary<string, double> vars, int enhVal, Func<uint, int, double> getProgVal) {
        string s = CleanStr(rawName);
        if (s == "") return "";
        if (s.Contains("{0}")) {
            double v0 = EvalEquation(eq1, vars, getProgVal);
            if (v0 <= 0 && enhVal > 0) v0 = enhVal;
            if (v0 <= 0 && string.IsNullOrEmpty(eq1)) return "";
            s = s.Replace("{0}", ((int)Math.Round(v0)).ToString());
        }
        if (s.Contains("{1}")) {
            double v1 = EvalEquation(eq2, vars, getProgVal);
            s = s.Replace("{1}", ((int)Math.Round(v1)).ToString());
        }
        s = Regex.Replace(s, @"\+\+", "+");
        return s.Trim();
    }

    static string CleanSetName(string s) {
        return CleanStr(s).Trim();
    }

    static bool IsIgnoredEffectName(string nm) {
        if (string.IsNullOrEmpty(nm)) return true;
        string lo = nm.ToLowerInvariant().Trim();
        if (lo == "minimum level" || lo.StartsWith("minimum level ") || lo.Contains("minimum level (") || lo == "prefix power" || lo == "suffix power" || lo == "extra one power" || lo == "extra two power") return true;
        if (lo == "set bonus" || lo.Contains("augment slot")) return true;
        if (Regex.IsMatch(lo, @"^required\s+level:?\s*\d+")) return true;
        if (Regex.IsMatch(lo, @"^plus\s+\d+\s+(?:wear|weapon\s+cost|armor/shield\s+cost|accessory\s+cost)\s+modifier")) return true;
        if (Regex.IsMatch(lo, @"^level\s+\d+\s+(?:weapon|armor|shield|item)\s+base$")) return true;
        if (lo == "bound on equip" || lo == "bound on acquire" || lo == "random color" || lo == "starter" || lo == "blue_dark_b" || lo == "light blue-green" || lo == "black") return true;
        if (Regex.IsMatch(lo, @"^upgradeable\s*-\s*tier\s*\d+$")) return true;
        if (Regex.IsMatch(lo, @"^(?:epic|heroic|legendary)\s+(?:normal|hard|elite|casual)$")) return true;
        return false;
    }

    static readonly Regex GENERIC_GEAR_RX = new Regex(@"^(?:(?:Silver|Adamantine|Byeshk|Cold Iron|Flametouched Iron|Blessed Cold Iron|Blessed Silver|Anointed Cold Iron|Mithral|Masterwork|Darkwood|Densewood|Blueshine|Crystal)\s+)*(?:Returning\s+)?(?:Throwing\s+)?(?:Dagger|Dart|Shuriken|Axe|Battleaxe|Battle Axe|Greataxe|Handaxe|Hand Axe|Longsword|Shortsword|Greatsword|Bastard Sword|Scimitar|Falchion|Rapier|Khopesh|Kukri|Kama|Sickle|Club|Greatclub|Light Mace|Heavy Mace|Morningstar|Quarterstaff|Light Hammer|Throwing Hammer|Warhammer|Maul|Light Pick|Heavy Pick|Longbow|Shortbow|Composite Longbow|Composite Shortbow|Light Crossbow|Heavy Crossbow|Great Crossbow|Repeating Light Crossbow|Repeating Heavy Crossbow|Light Repeating Crossbow|Heavy Repeating Crossbow|Handwraps|Dwarven Axe|Dwarven Waraxe|Padded Armor|Leather Armor|Studded Leather Armor|Chain Shirt|Hide Armor|Scalemail|Chainmail|Breastplate|Brigandine|Splint Mail|Banded Mail|Half Plate|Full Plate|Robe|Outfit|Docent|Buckler|Wooden Buckler|Small Shield|Large Shield|Tower Shield|Wooden Tower Shield|Light Wooden Shield|Light Steel Shield|Heavy Wooden Shield|Heavy Steel Shield|Orb|Rune Arm|Magestaff)$", RegexOptions.IgnoreCase);

    static readonly Regex TOEE_WEAPON_RX = new Regex(@"^(?:Epic\s+)?(?:Caustic|Doused|Electrified|Scorched)\s+(?:Bastard Sword|Battle Axe|Battleaxe|Club|Dagger|Dart|Dwarven Waraxe|Falchion|Great Crossbow|Greataxe|Greatclub|Greatsword|Hand Axe|Handaxe|Handwraps|Heavy Crossbow|Heavy Mace|Heavy Pick|Kama|Khopesh|Kukri|Light Crossbow|Light Hammer|Light Mace|Light Pick|Longbow|Longsword|Maul|Morningstar|Quarterstaff|Rapier|Repeating Heavy Crossbow|Repeating Light Crossbow|Scimitar|Shortbow|Shortsword|Shuriken|Sickle|Throwing Axe|Throwing Dagger|Throwing Hammer|Warhammer)$", RegexOptions.IgnoreCase);

    static string CleanItemDisplayName(string raw) {
        if (string.IsNullOrEmpty(raw)) return "";
        string s = CleanStr(raw);
        s = Regex.Replace(s, @"\[[A-Za-z0-9]+\]$", "").Trim();
        s = Regex.Replace(s, @"\s+", " ").Trim();
        return s;
    }

    static bool IsExcludedLegacyName(string cleanName) {
        if (string.IsNullOrEmpty(cleanName) || cleanName.Length < 3) return true;
        string up = cleanName.ToUpperInvariant();
        if (up.StartsWith("DNT") || up.StartsWith("TBD") || up.StartsWith("TEST") ||
            up.StartsWith("OLD ") || up.StartsWith("OLD_") || up.StartsWith("DEBUG") ||
            up.StartsWith("DEV ") || up.StartsWith("ZZZ") || up.StartsWith("COPY OF") ||
            cleanName.StartsWith("[")) return true;
        if (Regex.IsMatch(cleanName, @"\bD\s*N\s*T\b", RegexOptions.IgnoreCase)) return true;
        if (Regex.IsMatch(cleanName, @"^Flame\s+Blade$", RegexOptions.IgnoreCase)) return true;
        if (Regex.IsMatch(cleanName, @"^\+\d+\s")) return true;
        if (Regex.IsMatch(cleanName, @"(?:Cosmetic|Glamer|Mirror of|Template|Placeholder|DO NOT|Starter |Training |Hireling|Henchmen |Monster |NPC |Companion|Hair Dye|Armor Kit|Test |Debug )", RegexOptions.IgnoreCase)) return true;
        if (Regex.IsMatch(cleanName, @"^Large (?:Wide|Thin) Quiver$|^Very Large (?:Wide|Thin) Quiver$|^Shard of Power$|^Elemental Gem", RegexOptions.IgnoreCase)) return true;
        return false;
    }

    static bool IsBadPlusZeroEffect(string disp) {
        if (string.IsNullOrEmpty(disp)) return true;
        return Regex.IsMatch(disp, @"^\+0\b") || Regex.IsMatch(disp, @"\+0%?$");
    }

    static void ClassifyPool(string cleanName, string slot, int effML, out string pool, out string pack, out bool isRaid, out bool isLegacy) {
        pool = ""; pack = ""; isRaid = false; isLegacy = true;
        if (Regex.IsMatch(cleanName, @"^(?:Legendary\s+)?(?:Shining|Defiled)\s+Reliquary\b", RegexOptions.IgnoreCase)) {
            pool = "Reliquary"; pack = "Vecna Unleashed"; isLegacy = false; return;
        }
        if (Regex.IsMatch(cleanName, @"\bof\s+the\s+Fallen\s+Age$", RegexOptions.IgnoreCase)) {
            pool = "Fallen Age"; pack = "Magic of Myth Drannor"; isLegacy = false; return;
        }
        if (Regex.IsMatch(cleanName, @"^(?:Legendary\s+)?Duergarcraft\b", RegexOptions.IgnoreCase) &&
            (slot == "Weapon" || slot == "Shield" || slot == "Rune Arm")) {
            pool = "Duergarcraft"; pack = "Terror of Demogorgon"; isLegacy = false; return;
        }
        if (Regex.IsMatch(cleanName, @"^(?:Legendary\s+)?Alchemical\b", RegexOptions.IgnoreCase) &&
            (slot == "Weapon" || slot == "Shield") && (effML == 0 || effML >= 10) &&
            !Regex.IsMatch(cleanName, @"\b(?:Stone|Apprentice|Mage)\b", RegexOptions.IgnoreCase)) {
            pool = "Alchemical"; pack = "Secrets of the Artificers"; isRaid = true; isLegacy = false; return;
        }
        if (TOEE_WEAPON_RX.IsMatch(cleanName) && slot == "Weapon") {
            pool = "TOEE"; pack = "The Temple of Elemental Evil"; isLegacy = true; return;
        }
        if (Regex.IsMatch(cleanName, @"\bGreen\s*Steel\b", RegexOptions.IgnoreCase)) {
            pack = cleanName.StartsWith("Legendary", StringComparison.OrdinalIgnoreCase) ? "The Codex and the Shroud" : "The Vale of Twilight";
            isRaid = true; return;
        }
        if (Regex.IsMatch(cleanName, @"\bThunder-?Forged\b", RegexOptions.IgnoreCase)) {
            pack = "The Shadowfell Conspiracy"; isRaid = true; return;
        }
        if (Regex.IsMatch(cleanName, @"\bDragontouched\b", RegexOptions.IgnoreCase)) {
            pack = "Reaver's Reach"; return;
        }
    }

    class DecodedWeenieResult {
        public Dictionary<string, object> Rec;
        public string RawName = "";
        public string CleanName = "";
        public string Slot = "";
        public int EffML = 0;
        public bool IsWeapon = false;
        public bool IsArmorOrShield = false;
        public bool IsSetItem = false;
        public bool CanEquip = false;
        public bool IsNamed = false;
        public bool IsRaid = false;
        public int Score = 0;
    }

    class LegacyCandidate {
        public uint Did;
        public string CleanName;
        public string NormName;
        public int EffML;
        public string Pool;
        public string Pack;
        public bool IsRaid;
        public bool IsLegacy;
        public DecodedWeenieResult Dec;
    }

    static bool IsNamedOrRaidTreasure(string raw) {
        if (string.IsNullOrEmpty(raw)) return false;
        string c = CleanEnumName(raw);
        return c == "Named" || c == "2" || c == "Raid" || c == "3";
    }

    static bool IsRaidTreasure(string raw) {
        if (string.IsNullOrEmpty(raw)) return false;
        string c = CleanEnumName(raw);
        return c == "Raid" || c == "3";
    }

    public static void Run(string ddoDir, string dmJsonPath, string outJsPath, string legacyOutJsPath) {
        var eng = DdoDatEngine.Open(ddoDir);
        var pid = new Dictionary<string, uint>();
        foreach (var kv in eng.Schema) pid[kv.Value.Name] = kv.Key;
        uint pName = pid["Name"], pWType = pid["WeenieType"], pSlot = pid["Inventory_CompatibleSlot"];
        uint pML = pid["Usage_MinLevel"], pBaseLvl = pid["Treasure_BaseLevel"];
        uint pMLOv = pid.ContainsKey("Usage_MinLevelOverride") ? pid["Usage_MinLevelOverride"] : 0u;
        uint pPrefP = pid["Treasure_PrefixPowerTotal"], pSuffP = pid["Treasure_SuffixPowerTotal"];
        uint pEx1P = pid["Treasure_ExtraOnePowerTotal"], pEx2P = pid["Treasure_ExtraTwoPowerTotal"];
        uint pSet1 = pid["Item_SetBonus_1"], pSet2 = pid["Item_SetBonus_2"];
        uint pBoA = pid["Inventory_IsBoundOnAcquire"], pBtA = pid["Inventory_BoundToAccount"], pBoE = pid["Inventory_IsBoundOnEquip"], pDoD = pid["Inventory_IsDroppedOnDeath"];
        uint pCreate = pid["Effect_OnCreationEffects"];
        uint pAugSlot = pid.ContainsKey("Augment_OnSlottedEffects") ? pid["Augment_OnSlottedEffects"] : 0;
        uint pAugArr = pid.ContainsKey("Augment_SlotArray") ? pid["Augment_SlotArray"] : 0;
        uint pMat = pid["Material"], pDmgFlags = pid["DamageFlags"], pDmgVal = pid["DamageValue"];
        uint pWMod = pid["BaseWeaponDamageDiceModifier"], pCritRange = pid["Combat_CriticalHitRange"], pCritMod = pid["Combat_CriticalHitMod"];
        uint pWepType = pid["Combat_WeaponType"], pSent = pid["AcceptsSentience"];
        uint pAC = pid["Combat_ArmorBonus"], pMDB = pid["Combat_MaxDexBonus"], pACP = pid["Combat_SkillCheckPenalty"], pASF = pid["Spell_SpellFailureChance"], pArmorType = pid["Combat_ArmorType"];
        uint pEffName = pid["Effect_Name"], pEffDesc = pid["Effect_Description"], pEffEnh = pid["Effect_EnhancementValue"];
        uint pEq1 = pid["Effect_Display1_Equation"], pEq2 = pid["Effect_Display2_Equation"], pModArr = pid["Mod_Array"];
        uint pCraftMut = pid["Effect_CraftingMutationType"], pMutType = pid["Effect_MutationType"];
        uint pRecName = pid["Recipe_Name"], pRecSchool = pid["Recipe_Crafting_School"], pRecAdd = pid["Recipe_Result_AddMutations"], pRecSlots = pid["Ingredient_ContainerSlots"];
        uint pMatName = pid["Material_Name"];
        uint pSetTable = pid["SetBonus_Table"];
        uint pCanEquip = pid.ContainsKey("Inventory_CanBeEquipped") ? pid["Inventory_CanBeEquipped"] : 0u;
        uint pTreasType = pid.ContainsKey("Treasure_Type") ? pid["Treasure_Type"] : 0u;

        var gfs = File.Open(eng.GameLogic.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
        var efs = File.Open(eng.LocalEnglish.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);

        var ser = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        var dm = ser.Deserialize<Dictionary<string, Dictionary<string, object>>>(File.ReadAllText(dmJsonPath, Encoding.UTF8));

        // 1. Pre-load Material names
        var matCache = new Dictionary<uint, string>();
        Func<uint, string> getMatName = (md) => {
            if (md == 0) return "";
            string cached; if (matCache.TryGetValue(md, out cached)) return cached;
            uint d79 = (md & 0x00FFFFFFu) | 0x79000000u;
            string nm = "";
            byte[] b = eng.GameLogic.ReadDid(gfs, d79);
            if (b != null && b.Length >= 6) {
                int p = 5; int cnt = DdoDatEngine.ReadCount(b, ref p);
                for (int i = 0; i < cnt && p + 8 <= b.Length; i++) {
                    uint k1 = BitConverter.ToUInt32(b, p); p += 8; var def = eng.Schema[k1];
                    if (k1 == pMatName) { nm = eng.FormatStringInfo(eng.ReadStringInfo(b, ref p, efs), efs); break; }
                    eng.SkipTypedValue(b, ref p, def.DataType, 0);
                }
            }
            matCache[md] = nm; return nm;
        };

        // 2. Effect cache (reads Effect_Name, Effect_Description, Eq1, Eq2, Mod_Array, EnhVal)
        var effCache = new Dictionary<uint, Dictionary<string, string>>();
        Func<uint, Dictionary<string, string>> getEffInfo = (ed) => {
            if (ed == 0) return null;
            Dictionary<string, string> res;
            if (effCache.TryGetValue(ed, out res)) return res;
            uint d79 = (ed & 0x00FFFFFFu) | 0x79000000u;
            byte[] b = eng.GameLogic.ReadDid(gfs, d79);
            res = new Dictionary<string, string>();
            if (b != null && b.Length >= 6) {
                int p = 5; int cnt = DdoDatEngine.ReadCount(b, ref p);
                for (int i = 0; i < cnt && p + 8 <= b.Length; i++) {
                    uint k1 = BitConverter.ToUInt32(b, p); p += 8; var def = eng.Schema[k1];
                    if (k1 == pEffName) res["name"] = eng.FormatStringInfo(eng.ReadStringInfo(b, ref p, efs), efs);
                    else if (k1 == pEffDesc) res["desc"] = eng.FormatStringInfo(eng.ReadStringInfo(b, ref p, efs), efs);
                    else if (k1 == pEq1) res["eq1"] = eng.ReadAndFormatValue(b, ref p, def, efs, 0);
                    else if (k1 == pEq2) res["eq2"] = eng.ReadAndFormatValue(b, ref p, def, efs, 0);
                    else if (k1 == pModArr) res["mod"] = eng.ReadAndFormatValue(b, ref p, def, efs, 0);
                    else if (k1 == pEffEnh) { res["enh"] = BitConverter.ToInt32(b, p).ToString(); p += 4; }
                    else if (k1 == pCraftMut) res["cmut"] = eng.ReadAndFormatValue(b, ref p, def, efs, 0);
                    else if (k1 == pMutType) res["mtype"] = eng.ReadAndFormatValue(b, ref p, def, efs, 0);
                    else eng.SkipTypedValue(b, ref p, def.DataType, 0);
                }
            }
            effCache[ed] = res; return res;
        };

        // 2b. Progression_Array table cache (for Melee Alacrity, Speed, Spell Focus, etc.)
        var progCache = new Dictionary<uint, List<double>>();
        uint pProgArr = pid.ContainsKey("Progression_Array") ? pid["Progression_Array"] : 0u;
        Func<uint, int, double> getProgVal = (pd, idx) => {
            if (pd == 0 || pProgArr == 0) return 0;
            List<double> list;
            if (!progCache.TryGetValue(pd, out list)) {
                list = new List<double>();
                uint d79 = (pd & 0x00FFFFFFu) | 0x79000000u;
                byte[] pb = eng.GameLogic.ReadDid(gfs, d79);
                if (pb != null && pb.Length >= 6) {
                    int pp = 5; int pcnt = DdoDatEngine.ReadCount(pb, ref pp);
                    for (int i = 0; i < pcnt && pp + 8 <= pb.Length; i++) {
                        uint pk = BitConverter.ToUInt32(pb, pp); pp += 8; var pdef = eng.Schema[pk];
                        if (pk == pProgArr) {
                            int ac = BitConverter.ToInt32(pb, pp); pp += 4;
                            for (int a = 0; a < ac && pp + 5 <= pb.Length; a++) {
                                pp += 4; // skip Progression_Level_Value key
                                int sl = DdoDatEngine.ReadCount(pb, ref pp);
                                string sv = Encoding.ASCII.GetString(pb, pp, sl); pp += sl;
                                double dv; if (!double.TryParse(sv, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out dv)) dv = 0;
                                list.Add(dv);
                            }
                        } else eng.SkipTypedValue(pb, ref pp, pdef.DataType, 0);
                    }
                }
                progCache[pd] = list;
            }
            if (list.Count == 0) return 0;
            int ci = Math.Max(0, Math.Min(list.Count - 1, idx));
            return list[ci];
        };

        // 3. Parse Master SetBonus_Table (0x7902F3F9)
        var setBonuses = new SortedDictionary<string, object>();
        byte[] sbBytes = eng.GameLogic.ReadDid(gfs, 0x7902F3F9u);
        if (sbBytes != null && sbBytes.Length >= 6) {
            int p = 5; int cnt = DdoDatEngine.ReadCount(sbBytes, ref p);
            for (int i = 0; i < cnt && p + 8 <= sbBytes.Length; i++) {
                uint k1 = BitConverter.ToUInt32(sbBytes, p); p += 8; var def = eng.Schema[k1];
                if (k1 == pSetTable) {
                    int sc = BitConverter.ToInt32(sbBytes, p); p += 4;
                    for (int s = 0; s < sc; s++) {
                        p += 5; int fc = DdoDatEngine.ReadCount(sbBytes, ref p);
                        string idRaw = "", nm = "";
                        var tDesc = new Dictionary<int, string>();
                        var tEff = new Dictionary<int, uint>();
                        for (int f = 0; f < fc; f++) {
                            uint fk = BitConverter.ToUInt32(sbBytes, p); p += 8; var fdef = eng.Schema[fk];
                            string fn = fdef.Name;
                            if (fn == "SetBonus_ID") idRaw = CleanEnumName(eng.ReadAndFormatValue(sbBytes, ref p, fdef, efs, 0));
                            else if (fn == "SetBonus_Name") nm = CleanSetName(eng.FormatStringInfo(eng.ReadStringInfo(sbBytes, ref p, efs), efs));
                            else if (fn == "SetBonus_TwoPiece_Description") tDesc[2] = eng.FormatStringInfo(eng.ReadStringInfo(sbBytes, ref p, efs), efs);
                            else if (fn == "SetBonus_ThreePiece_Description") tDesc[3] = eng.FormatStringInfo(eng.ReadStringInfo(sbBytes, ref p, efs), efs);
                            else if (fn == "SetBonus_FourPiece_Description") tDesc[4] = eng.FormatStringInfo(eng.ReadStringInfo(sbBytes, ref p, efs), efs);
                            else if (fn == "SetBonus_FivePiece_Description") tDesc[5] = eng.FormatStringInfo(eng.ReadStringInfo(sbBytes, ref p, efs), efs);
                            else if (fn == "SetBonus_SixPiece_Description") tDesc[6] = eng.FormatStringInfo(eng.ReadStringInfo(sbBytes, ref p, efs), efs);
                            else if (fn == "SetBonus_SevenPiece_Description") tDesc[7] = eng.FormatStringInfo(eng.ReadStringInfo(sbBytes, ref p, efs), efs);
                            else if (fn == "SetBonus_TwoPiece_Effect") { tEff[2] = BitConverter.ToUInt32(sbBytes, p); p += 4; }
                            else if (fn == "SetBonus_ThreePiece_Effect") { tEff[3] = BitConverter.ToUInt32(sbBytes, p); p += 4; }
                            else if (fn == "SetBonus_FourPiece_Effect") { tEff[4] = BitConverter.ToUInt32(sbBytes, p); p += 4; }
                            else if (fn == "SetBonus_FivePiece_Effect") { tEff[5] = BitConverter.ToUInt32(sbBytes, p); p += 4; }
                            else if (fn == "SetBonus_SixPiece_Effect") { tEff[6] = BitConverter.ToUInt32(sbBytes, p); p += 4; }
                            else if (fn == "SetBonus_SevenPiece_Effect") { tEff[7] = BitConverter.ToUInt32(sbBytes, p); p += 4; }
                            else eng.SkipTypedValue(sbBytes, ref p, fdef.DataType, 0);
                        }
                        if (string.IsNullOrEmpty(idRaw) || idRaw == "Undef" || idRaw.StartsWith("SampleBonus") || nm == "UNUSED" || string.IsNullOrEmpty(nm)) continue;
                        var tiers = new List<object>();
                        var tierKeys = new List<int>(tDesc.Keys);
                        foreach (var tk in tEff.Keys) if (!tierKeys.Contains(tk)) tierKeys.Add(tk);
                        tierKeys.Sort();
                        foreach (var pc in tierKeys) {
                            string rawD = tDesc.ContainsKey(pc) ? tDesc[pc] : "";
                            string modTxt = ""; string effD = "";
                            if (tEff.ContainsKey(pc) && tEff[pc] != 0) {
                                var ei = getEffInfo(tEff[pc]);
                                if (ei != null) {
                                    ei.TryGetValue("mod", out modTxt);
                                    ei.TryGetValue("desc", out effD);
                                }
                            }
                            string useD = !string.IsNullOrEmpty(effD) ? effD : Regex.Replace(rawD, @"^\(\d+\)\s*Set:\s*", "", RegexOptions.IgnoreCase);
                            useD = useD.Replace("\\n", "\n").Trim();
                            string cleanD = Regex.Replace(Regex.Replace(useD, @"<[^>]+>", ""), @"\s*\n\s*", "; ").Trim();
                            cleanD = Regex.Replace(cleanD, @"^;+|;+$", "").Trim();
                            bool ufb;
                            var stList = ExtractStructuredStatsFromModText(modTxt, useD, out ufb);
                            if (cleanD.StartsWith("DNT", StringComparison.OrdinalIgnoreCase) && stList.Count > 0) {
                                var parts = new List<string>();
                                foreach (var t in stList) parts.Add("+" + t[2] + " " + t[1] + " " + t[0]);
                                cleanD = string.Join("; ", parts);
                            }
                            if (cleanD == "" && stList.Count == 0) continue;
                            tiers.Add(new Dictionary<string, object> {
                                { "p", pc },
                                { "d", cleanD },
                                { "s", stList }
                            });
                        }
                        if (tiers.Count > 0) {
                            setBonuses[idRaw] = new Dictionary<string, object> {
                                { "name", nm },
                                { "tiers", tiers }
                            };
                        }
                    }
                } else eng.SkipTypedValue(sbBytes, ref p, def.DataType, 0);
            }
        }

        // 4. Scan Cannith Crafting ML 1..36 PowerTotal + core effect scaling equations
        var mlPower = new SortedDictionary<int, int>();
        var ccEffectRecs = new Dictionary<string, Dictionary<string, object>>();
        foreach (var kv in eng.GameLogic.ByDid) {
            if ((kv.Key >> 24) != 0x79u) continue;
            byte[] b = eng.GameLogic.ReadDid(gfs, kv.Key);
            if (b == null || b.Length < 6) continue;
            int p = 5; int cnt = DdoDatEngine.ReadCount(b, ref p);
            string rn = "", rs = "", slots = "";
            var muts = new List<uint>();
            for (int i = 0; i < cnt && p + 8 <= b.Length; i++) {
                uint k1 = BitConverter.ToUInt32(b, p); p += 8; var def = eng.Schema[k1];
                if (k1 == pRecName) rn = eng.FormatStringInfo(eng.ReadStringInfo(b, ref p, efs), efs);
                else if (k1 == pRecSchool) rs = eng.ReadAndFormatValue(b, ref p, def, efs, 0);
                else if (k1 == pRecSlots) slots = eng.ReadAndFormatValue(b, ref p, def, efs, 0);
                else if (k1 == pRecAdd) {
                    int ac = BitConverter.ToInt32(b, p); p += 4;
                    for (int a = 0; a < ac; a++) { p += 4; muts.Add(BitConverter.ToUInt32(b, p)); p += 4; }
                } else eng.SkipTypedValue(b, ref p, def.DataType, 0);
            }
            if (!rs.Contains("Cannith") || muts.Count == 0) continue;
            if (rn.StartsWith("Apply Minimum Level ")) {
                int lvl;
                if (int.TryParse(rn.Substring(20).Trim(), out lvl) && lvl >= 1 && lvl <= 36 && !mlPower.ContainsKey(lvl)) {
                    foreach (var md in muts) {
                        var ei = getEffInfo(md);
                        if (ei == null || !ei.ContainsKey("mod")) continue;
                        var pm = Regex.Match(ei["mod"], @"Treasure_PrefixPowerTotal=(\d+)");
                        if (pm.Success) { mlPower[lvl] = int.Parse(pm.Groups[1].Value); break; }
                    }
                }
            } else {
                foreach (var md in muts) {
                    if (md == 0x7000D112u) continue;
                    var ei = getEffInfo(md);
                    if (ei == null || !ei.ContainsKey("cmut") || !ei["cmut"].Contains("cannith_new")) continue;
                    string en = ""; ei.TryGetValue("name", out en);
                    if (!en.Contains("{0}")) continue;
                    string eq1 = ""; ei.TryGetValue("eq1", out eq1);
                    if (string.IsNullOrEmpty(eq1) || !eq1.Contains("Equation_ValueDriverMultiplier=")) continue;
                    string baseB = "0", mult = "0";
                    var bm = Regex.Match(eq1, @"Equation_ValueDriverBaseBonus=(-?\d+(?:\.\d+)?)");
                    if (bm.Success) baseB = bm.Groups[1].Value;
                    var mm = Regex.Match(eq1, @"Equation_ValueDriverMultiplier=(-?\d+(?:\.\d+)?)");
                    if (mm.Success) mult = mm.Groups[1].Value;
                    double multD = double.Parse(mult, System.Globalization.CultureInfo.InvariantCulture);
                    if (multD <= 0) continue;

                    string cleanKey = "";
                    switch (en) {
                        case "Strength +{0}": cleanKey = "ability_enh"; break;
                        case "Insightful Strength +{0}": cleanKey = "ability_ins"; break;
                        case "Sheltering +{0}": cleanKey = "sheltering_enh"; break;
                        case "Insightful Physical Sheltering +{0}": cleanKey = "sheltering_ins"; break;
                        case "Fortification +{0}%": cleanKey = "fort_enh"; break;
                        case "Insightful Fortification +{0}%": cleanKey = "fort_ins"; break;
                        case "Resistance +{0}": cleanKey = "saves_res"; break;
                        case "Insightful Reflex +{0}": cleanKey = "saves_ins"; break;
                        case "Dodge +{0}%": cleanKey = "dodge_enh"; break;
                        case "Insightful Dodge +{0}%": cleanKey = "dodge_ins"; break;
                        case "Healing Amplification +{0}": cleanKey = "hamp_comp"; break;
                        case "False Life +{0}": cleanKey = "false_life_enh"; break;
                        case "Deadly +{0}": cleanKey = "deadly_comp"; break;
                        case "Insightful Deadly +{0}": cleanKey = "deadly_ins"; break;
                        case "Accuracy +{0}": cleanKey = "accuracy_comp"; break;
                        case "Insightful Accuracy +{0}": cleanKey = "accuracy_ins"; break;
                        case "Seeker +{0}": cleanKey = "seeker_enh"; break;
                        case "Insightful Seeker +{0}": cleanKey = "seeker_ins"; break;
                        case "Doublestrike +{0}%": cleanKey = "doublestrike_enh"; break;
                        case "Insightful Doublestrike +{0}%": cleanKey = "doublestrike_ins"; break;
                        case "Doubleshot +{0}%": cleanKey = "doubleshot_enh"; break;
                        case "Armor-Piercing +{0}%": cleanKey = "armor_pierce_enh"; break;
                        case "Insightful Armor-Piercing +{0}%": cleanKey = "armor_pierce_ins"; break;
                        case "Deception +{0}": cleanKey = "deception_enh"; break;
                        case "Spell Focus +{0}":
                        case "Evocation Focus +{0}": cleanKey = "spell_dc_equip"; break;
                        case "Insightful Evocation Focus +{0}": cleanKey = "spell_dc_ins"; break;
                        case "Spell Lore +{0}%":
                        case "Evocation Lore +{0}%":
                        case "Fire Lore +{0}%": cleanKey = "spell_lore_equip"; break;
                        case "Spell Penetration +{0}": cleanKey = "spell_pen_equip"; break;
                        case "Wizardry +{0}": cleanKey = "wizardry_enh"; break;
                        case "Combustion +{0}":
                        case "Glaciation +{0}": cleanKey = "spell_power_equip"; break;
                        case "Insightful Combustion +{0}":
                        case "Insightful Glaciation +{0}": cleanKey = "spell_power_ins"; break;
                        case "Speed +{0}%":
                        case "Striding +{0}%": cleanKey = "speed_enh"; break;
                        case "Stunning +{0}":
                        case "Vertigo +{0}": cleanKey = "tactics_enh"; break;
                        case "Insightful Vertigo +{0}": cleanKey = "tactics_ins"; break;
                        case "Open Lock +{0}":
                        case "Disable Device +{0}":
                        case "Search +{0}": cleanKey = "skills_comp"; break;
                        case "Insightful Disable Device +{0}":
                        case "Insightful Spot +{0}": cleanKey = "skills_ins"; break;
                    }
                    if (cleanKey != "" && !ccEffectRecs.ContainsKey(cleanKey)) {
                        ccEffectRecs[cleanKey] = new Dictionary<string, object> {
                            { "b", double.Parse(baseB, System.Globalization.CultureInfo.InvariantCulture) },
                            { "m", multD },
                            { "sample", en }
                        };
                    }
                }
            }
        }

        // Fill standard Cannith linear progression fallback if any effect used a non-literal sample name
        var stdDefs = new Dictionary<string, double[]> {
            { "ability_enh",      new[] { 1.0, 0.125 } },
            { "ability_ins",      new[] { 0.0, 0.0625 } },
            { "sheltering_enh",   new[] { 1.0, 0.3333 } },
            { "sheltering_ins",   new[] { 0.0, 0.1667 } },
            { "fort_enh",         new[] { 35.0, 1.0 } },
            { "fort_ins",         new[] { 10.0, 0.5 } },
            { "saves_res",        new[] { 1.0, 0.105 } },
            { "saves_ins",        new[] { 0.0, 0.05 } },
            { "dodge_enh",        new[] { 1.0, 0.125 } },
            { "dodge_ins",        new[] { 0.0, 0.0625 } },
            { "hamp_comp",        new[] { 5.0, 0.5 } },
            { "false_life_enh",   new[] { 5.0, 0.45 } },
            { "deadly_comp",      new[] { 1.0, 0.1 } },
            { "deadly_ins",       new[] { 0.0, 0.05 } },
            { "accuracy_comp",    new[] { 2.0, 0.2 } },
            { "accuracy_ins",     new[] { 0.0, 0.1 } },
            { "seeker_enh",       new[] { 1.0, 0.125 } },
            { "seeker_ins",       new[] { 0.0, 0.0625 } },
            { "doublestrike_enh", new[] { 1.0, 0.143 } },
            { "doublestrike_ins", new[] { 0.0, 0.071 } },
            { "doubleshot_enh",   new[] { 1.0, 0.143 } },
            { "armor_pierce_enh", new[] { 1.0, 0.2 } },
            { "armor_pierce_ins", new[] { 0.0, 0.1 } },
            { "deception_enh",    new[] { 1.0, 0.1 } },
            { "spell_power_equip",new[] { 35.0, 1.1 } },
            { "spell_power_ins",  new[] { 10.0, 0.55 } },
            { "spell_lore_equip", new[] { 5.0, 0.15 } },
            { "spell_dc_equip",   new[] { 1.0, 0.05 } },
            { "spell_dc_ins",     new[] { 0.0, 0.025 } },
            { "spell_pen_equip",  new[] { 1.0, 0.05 } },
            { "wizardry_enh",     new[] { 20.0, 2.5 } },
            { "speed_enh",        new[] { 5.0, 0.25 } },
            { "tactics_enh",      new[] { 1.0, 0.143 } },
            { "tactics_ins",      new[] { 0.0, 0.071 } },
            { "skills_comp",      new[] { 3.0, 0.2 } },
            { "skills_ins",       new[] { 1.0, 0.1 } }
        };
        var powerArr = new List<object> { null };
        for (int ml = 1; ml <= 36; ml++) {
            int pw = mlPower.ContainsKey(ml) ? mlPower[ml] : (7 + (ml - 1) * 3);
            powerArr.Add(pw);
        }
        var statCurves = new SortedDictionary<string, object>();
        foreach (var kv in stdDefs) {
            double bVal = kv.Value[0], mVal = kv.Value[1];
            bool fromDat = ccEffectRecs.ContainsKey(kv.Key);
            if (fromDat) {
                bVal = Convert.ToDouble(ccEffectRecs[kv.Key]["b"]);
                mVal = Convert.ToDouble(ccEffectRecs[kv.Key]["m"]);
            }
            var arr = new List<object> { null };
            for (int ml = 1; ml <= 36; ml++) {
                int pw = Convert.ToInt32(powerArr[ml]);
                int v = (int)Math.Floor(bVal + pw * mVal + 1e-6);
                if (v < 0) v = 0;
                arr.Add(v);
            }
            statCurves[kv.Key] = new Dictionary<string, object> {
                { "b", Math.Round(bVal, 4) },
                { "m", Math.Round(mVal, 4) },
                { "dat", fromDat ? 1 : 0 },
                { "v", arr }
            };
        }

        // Shared helper: decode a single 0x79xxxxxx item weenie into an authoritative profile
        Func<uint, bool, DecodedWeenieResult> decodeItemWeenie = (d79, requireEquipNamedOrRaid) => {
            byte[] b = eng.GameLogic.ReadDid(gfs, d79);
            if (b == null || b.Length < 6) return null;

            int p = 5; int cnt = DdoDatEngine.ReadCount(b, ref p);
            string rawName = "", wtRaw = "", compatRaw = "", wepTypeRaw = "", dmgVal = "", armorTypeRaw = "", treasRaw = "";
            int baseLvl = 0, useML = 0, useMLOv = 0, prefP = 0, suffP = 0, ex1P = 0, ex2P = 0;
            int ac = 0, mdb = 0, acp = 0; double wMod = 0, asf = 0; int critRange = 0, critMod = 0;
            bool isBoA = false, isBtA = false, isBoE = false, isDoD = false, sent = false, canEquip = false;
            uint matDid = 0; ulong dmgFlags = 0;
            string set1 = "", set2 = "";
            var effDids = new List<uint>();
            var namedAugs = new List<string>();

            for (int i = 0; i < cnt && p + 8 <= b.Length; i++) {
                uint k1 = BitConverter.ToUInt32(b, p); p += 8; var def = eng.Schema[k1];
                if (k1 == pName) rawName = eng.FormatStringInfo(eng.ReadStringInfo(b, ref p, efs), efs);
                else if (k1 == pCanEquip) { canEquip = b[p++] != 0; }
                else if (k1 == pTreasType) treasRaw = eng.ReadAndFormatValue(b, ref p, def, efs, 0);
                else if (k1 == pWType) wtRaw = eng.ReadAndFormatValue(b, ref p, def, efs, 0);
                else if (k1 == pSlot) compatRaw = eng.ReadAndFormatValue(b, ref p, def, efs, 0);
                else if (k1 == pML) { useML = BitConverter.ToInt32(b, p); p += 4; }
                else if (k1 == pMLOv) { useMLOv = BitConverter.ToInt32(b, p); p += 4; }
                else if (k1 == pBaseLvl) { baseLvl = BitConverter.ToInt32(b, p); p += 4; }
                else if (k1 == pPrefP) { prefP = BitConverter.ToInt32(b, p); p += 4; }
                else if (k1 == pSuffP) { suffP = BitConverter.ToInt32(b, p); p += 4; }
                else if (k1 == pEx1P) { ex1P = BitConverter.ToInt32(b, p); p += 4; }
                else if (k1 == pEx2P) { ex2P = BitConverter.ToInt32(b, p); p += 4; }
                else if (k1 == pSet1) set1 = CleanEnumName(eng.ReadAndFormatValue(b, ref p, def, efs, 0));
                else if (k1 == pSet2) set2 = CleanEnumName(eng.ReadAndFormatValue(b, ref p, def, efs, 0));
                else if (k1 == pBoA) { isBoA = b[p++] != 0; }
                else if (k1 == pBtA) { isBtA = b[p++] != 0; }
                else if (k1 == pBoE) { isBoE = b[p++] != 0; }
                else if (k1 == pDoD) { isDoD = b[p++] != 0; }
                else if (k1 == pSent) { sent = b[p++] != 0; }
                else if (k1 == pMat) { matDid = BitConverter.ToUInt32(b, p); p += 4; }
                else if (k1 == pDmgFlags) { dmgFlags = BitConverter.ToUInt64(b, p); p += 8; }
                else if (k1 == pDmgVal) { int l = DdoDatEngine.ReadCount(b, ref p); dmgVal = Encoding.ASCII.GetString(b, p, l); p += l; }
                else if (k1 == pWMod) { wMod = BitConverter.ToSingle(b, p); p += 4; }
                else if (k1 == pCritRange) { critRange = BitConverter.ToInt32(b, p); p += 4; }
                else if (k1 == pCritMod) { critMod = BitConverter.ToInt32(b, p); p += 4; }
                else if (k1 == pWepType) wepTypeRaw = CleanEnumName(eng.ReadAndFormatValue(b, ref p, def, efs, 0));
                else if (k1 == pAC) { ac = BitConverter.ToInt32(b, p); p += 4; }
                else if (k1 == pMDB) { mdb = BitConverter.ToInt32(b, p); p += 4; }
                else if (k1 == pACP) { acp = BitConverter.ToInt32(b, p); p += 4; }
                else if (k1 == pASF) { asf = BitConverter.ToSingle(b, p); p += 4; }
                else if (k1 == pArmorType) armorTypeRaw = CleanEnumName(eng.ReadAndFormatValue(b, ref p, def, efs, 0));
                else if (k1 == pCreate || k1 == pAugSlot) {
                    int ec = BitConverter.ToInt32(b, p); p += 4;
                    for (int e = 0; e < ec; e++) {
                        p += 5; int efc = DdoDatEngine.ReadCount(b, ref p);
                        for (int ef = 0; ef < efc; ef++) {
                            uint ek = BitConverter.ToUInt32(b, p); p += 8; var edef = eng.Schema[ek];
                            if (edef.Name == "Effect") { uint edid = BitConverter.ToUInt32(b, p); p += 4; if (edid != 0) effDids.Add(edid); }
                            else eng.SkipTypedValue(b, ref p, edef.DataType, 0);
                        }
                    }
                } else if (k1 == pAugArr) {
                    int augCnt = BitConverter.ToInt32(b, p); p += 4;
                    for (int a = 0; a < augCnt; a++) {
                        p += 5; int afc = DdoDatEngine.ReadCount(b, ref p);
                        for (int af = 0; af < afc; af++) {
                            uint ak = BitConverter.ToUInt32(b, p); p += 8; var adef = eng.Schema[ak];
                            if (adef.Name == "Augment_SlotName") {
                                string an = CleanStr(eng.FormatStringInfo(eng.ReadStringInfo(b, ref p, efs), efs));
                                if (an != "" && !namedAugs.Contains(an)) namedAugs.Add(an);
                            } else eng.SkipTypedValue(b, ref p, adef.DataType, 0);
                        }
                    }
                } else eng.SkipTypedValue(b, ref p, def.DataType, 0);
            }

            string chkName = CleanItemDisplayName(rawName);
            string wtEnumPre = CleanEnumName(wtRaw);
            bool isNamedOrRaidPre = IsNamedOrRaidTreasure(treasRaw);
            if (requireEquipNamedOrRaid) {
                if (!canEquip) return null;
                if (IsExcludedLegacyName(chkName)) return null;
                if (wtEnumPre == "Ammo" || wtEnumPre == "Missile" || wtEnumPre == "Augment") return null;
                if (!isNamedOrRaidPre) {
                    bool isSpecialWt = (wtEnumPre == "Runearm" || wtEnumPre == "Wand");
                    bool hasSetPre = (!string.IsNullOrEmpty(set1) && set1 != "Undef") || (!string.IsNullOrEmpty(set2) && set2 != "Undef");
                    if (GENERIC_GEAR_RX.IsMatch(chkName)) return null;
                    if (!isSpecialWt && !hasSetPre && effDids.Count < 2) return null;
                } else {
                    if (GENERIC_GEAR_RX.IsMatch(chkName) && !Regex.IsMatch(chkName, @"^(?:Swashbuckler|Buckler of)", RegexOptions.IgnoreCase)) {
                        // Exclude plain generic Masterwork gear tagged Named in early .dat files
                        if (effDids.Count <= 2) return null;
                    }
                }
            }

            // Pass 1 over effDids: read Prefix/Suffix/ExtraOne/ExtraTwo Power, Wear Modifier, and ALL Minimum Level signals!
            int effML = Math.Max(baseLvl, useML);
            int wearMod = 0;
            bool hasDiffTag = false;
            foreach (var ed in effDids) {
                var ei = getEffInfo(ed);
                if (ei == null) continue;
                string rawEn = ""; ei.TryGetValue("name", out rawEn);
                string cleanEn = CleanStr(rawEn);
                string modTxt = ""; ei.TryGetValue("mod", out modTxt);
                Match mEn;
                if (!string.IsNullOrEmpty(cleanEn)) {
                    if ((mEn = Regex.Match(cleanEn, @"^(?:Minimum|Required)\s+Level:?\s*(\d+)", RegexOptions.IgnoreCase)).Success) {
                        int mld = int.Parse(mEn.Groups[1].Value); if (mld > effML) effML = mld;
                    }
                    if ((mEn = Regex.Match(cleanEn, @"^Level\s+(\d+)\s+(?:Weapon|Armor|Shield|Item)\s+Base$", RegexOptions.IgnoreCase)).Success) {
                        int mld = int.Parse(mEn.Groups[1].Value); if (mld > effML) effML = mld;
                    }
                    if ((mEn = Regex.Match(cleanEn, @"^Plus\s+(\d+)\s+Wear\s+Modifier", RegexOptions.IgnoreCase)).Success) {
                        int wm = int.Parse(mEn.Groups[1].Value); if (wm > wearMod) wearMod = wm;
                    }
                    if (Regex.IsMatch(cleanEn, @"^(?:Epic|Heroic|Legendary)\s+(?:Normal|Hard|Elite|Casual)$", RegexOptions.IgnoreCase)) {
                        hasDiffTag = true;
                    }
                    if (Regex.IsMatch(cleanEn, @"^Bound on Acquire$", RegexOptions.IgnoreCase)) isBoA = true;
                    if (Regex.IsMatch(cleanEn, @"^Bound on Equip$", RegexOptions.IgnoreCase)) isBoE = true;
                }
                if (!string.IsNullOrEmpty(modTxt)) {
                    foreach (Match m in Regex.Matches(modTxt, @"(?:Treasure_BaseLevel|Usage_MinLevel)=(\d+)")) {
                        int mld = int.Parse(m.Groups[1].Value); if (mld > effML && mld <= 36) effML = mld;
                    }
                    Match mp;
                    mp = Regex.Match(modTxt, @"Treasure_PrefixPowerTotal=(\d+)");
                    if (mp.Success) prefP += int.Parse(mp.Groups[1].Value);
                    mp = Regex.Match(modTxt, @"Treasure_SuffixPowerTotal=(\d+)");
                    if (mp.Success) suffP += int.Parse(mp.Groups[1].Value);
                    mp = Regex.Match(modTxt, @"Treasure_ExtraOnePowerTotal=(\d+)");
                    if (mp.Success) ex1P += int.Parse(mp.Groups[1].Value);
                    mp = Regex.Match(modTxt, @"Treasure_ExtraTwoPowerTotal=(\d+)");
                    if (mp.Success) ex2P += int.Parse(mp.Groups[1].Value);
                }
            }
            // Fallback to Usage_MinLevelOverride (preserves classic Rune Arm MLs like Coronach=7, Animus=19, Titan's Fist=11)
            if (effML == 0 && useMLOv > 0 && useMLOv <= 36) effML = useMLOv;
            if (requireEquipNamedOrRaid && hasDiffTag && effML == 0) return null;
            var vars = new Dictionary<string, double> {
                { "Treasure_PrefixPowerTotal", prefP },
                { "Treasure_SuffixPowerTotal", suffP },
                { "Treasure_ExtraOnePowerTotal", ex1P },
                { "Treasure_ExtraTwoPowerTotal", ex2P },
                { "Treasure_BaseLevel", Math.Max(1, effML) }
            };

            var effList = new List<string>();
            var statTuples = new List<object[]>();
            var seenStat = new HashSet<string>();
            foreach (var ed in effDids) {
                var ei = getEffInfo(ed);
                if (ei == null) continue;
                string rawEn = ""; ei.TryGetValue("name", out rawEn);
                string eq1 = "", eq2 = "", modTxt = "", desc = "";
                ei.TryGetValue("eq1", out eq1);
                ei.TryGetValue("eq2", out eq2);
                ei.TryGetValue("mod", out modTxt);
                ei.TryGetValue("desc", out desc);
                int enhV = 0; if (ei.ContainsKey("enh")) int.TryParse(ei["enh"], out enhV);

                if (rawEn != null && rawEn.IndexOf("Augment Slot", StringComparison.OrdinalIgnoreCase) >= 0) {
                    string aClean = CleanStr(rawEn);
                    if (aClean != "" && !namedAugs.Contains(aClean)) namedAugs.Add(aClean);
                    continue;
                }
                if (IsIgnoredEffectName(rawEn)) continue;

                string disp = FormatPowerEffectName(rawEn, eq1, eq2, vars, enhV, getProgVal);
                if (disp == "Bound to Account") { isBtA = true; continue; }
                if (disp == "Bound to Character") { isBoA = true; continue; }
                if (IsBadPlusZeroEffect(disp)) continue;
                if (disp != "" && !effList.Contains(disp)) effList.Add(disp);

                // Extract structured stat tuple from display name
                string stKey, chKey; double stVal;
                if (TryMapEffectLineToStat(disp, out stKey, out chKey, out stVal)) {
                    double rv = Math.Abs(stVal - Math.Round(stVal)) < 0.05 ? Math.Round(stVal) : stVal;
                    if (seenStat.Add(stKey + "|" + chKey)) statTuples.Add(new object[] { stKey, chKey, rv });
                }
            }

            string slot = DecodeSlot(compatRaw, wtRaw);
            string bind = isBtA ? "BtA" : (isBoA ? "BtC" : (isBoE ? "BtCoE" : "Unbound"));
            if (isDoD) bind += "|drop_death";

            var sets = new List<string>();
            if (!string.IsNullOrEmpty(set1) && set1 != "Undef" && setBonuses.ContainsKey(set1)) sets.Add(set1);
            if (!string.IsNullOrEmpty(set2) && set2 != "Undef" && setBonuses.ContainsKey(set2) && !sets.Contains(set2)) sets.Add(set2);

            var rec = new Dictionary<string, object>();
            if (effML > 0) rec["ml"] = effML;
            else if (wearMod > 0) rec["wm"] = wearMod;
            if (slot != "") rec["slot"] = slot;
            rec["bind"] = bind;
            if (sets.Count > 0) rec["sets"] = sets;
            if (namedAugs.Count > 0) rec["augs"] = namedAugs;
            if (effList.Count > 0) rec["eff"] = effList;
            if (statTuples.Count > 0) rec["st"] = statTuples;

            bool isWep = false, isArm = false;
            string wtEnum = CleanEnumName(wtRaw);
            if (wtEnum == "Wand") {
                rec["w"] = new Dictionary<string, object> {
                    { "wt", "Eternal Wand" },
                    { "dice", "" },
                    { "wMod", 1.0 },
                    { "cMin", 20 },
                    { "cMult", 2 }
                };
                isWep = true;
            } else if (wtEnum == "Weapon" || (wepTypeRaw != "" && wepTypeRaw != "Undef" && wepTypeRaw != "Invalid")) {
                string wtPretty = WEAPON_TYPE_MAP.ContainsKey(wepTypeRaw) ? WEAPON_TYPE_MAP[wepTypeRaw] : Regex.Replace(wepTypeRaw, "([a-z])([A-Z])", "$1 $2");
                string matName = getMatName(matDid);
                int cMin = critRange > 0 ? Math.Max(2, 21 - critRange) : 20;
                int cMult = critMod > 0 ? critMod : 2;
                var wObj = new Dictionary<string, object> {
                    { "wt", wtPretty },
                    { "dice", dmgVal },
                    { "wMod", Math.Round(wMod, 2) },
                    { "cMin", cMin },
                    { "cMult", cMult }
                };
                if (matName != "") wObj["mat"] = matName;
                var dFlags = DecodeDamageFlags(dmgFlags);
                if (dFlags.Count > 0) wObj["flags"] = dFlags;
                if (sent) wObj["sent"] = 1;
                rec["w"] = wObj;
                isWep = true;
            }
            if (wtEnum == "Armor" || wtEnum == "Shield") {
                var aObj = new Dictionary<string, object> {
                    { "ac", ac },
                    { "mdb", mdb },
                    { "acp", acp },
                    { "asf", (int)Math.Round(asf * 100.0) }
                };
                if (armorTypeRaw != "" && armorTypeRaw != "Undef") aObj["aType"] = armorTypeRaw;
                rec["a"] = aObj;
                isArm = true;
            }

            string cleanName = CleanItemDisplayName(rawName);
            int score = effList.Count + statTuples.Count * 2 + (sets.Count > 0 ? 5 : 0) + (namedAugs.Count > 0 ? 2 : 0) + ((isWep || isArm) ? 2 : 0);
            return new DecodedWeenieResult {
                Rec = rec,
                RawName = rawName,
                CleanName = cleanName,
                Slot = slot,
                EffML = effML,
                IsWeapon = isWep,
                IsArmorOrShield = isArm,
                IsSetItem = sets.Count > 0,
                CanEquip = canEquip,
                IsNamed = IsNamedOrRaidTreasure(treasRaw),
                IsRaid = IsRaidTreasure(treasRaw),
                Score = score
            };
        };

        // 5. Extract DAT_ITEM_PROFILES for every item in DAT_ITEM_META
        var profiles = new SortedDictionary<string, object>();
        var mappedD79s = new HashSet<uint>();
        var mappedKeys = new HashSet<string>(StringComparer.Ordinal);
        var mappedNameMls = new Dictionary<string, HashSet<int>>(StringComparer.OrdinalIgnoreCase);
        int wepCount = 0, armCount = 0, setItemCount = 0;
        foreach (var kv in dm) {
            string itemKey = kv.Key;
            if (!kv.Value.ContainsKey("did")) continue;
            uint d70 = Convert.ToUInt32(kv.Value["did"].ToString().Replace("0x", ""), 16);
            uint d79 = (d70 & 0x00FFFFFFu) | 0x79000000u;
            var dec = decodeItemWeenie(d79, false);
            if (dec == null) continue;

            // Upgraded Keeper of the Crimson Covenant (Dolurrh Mist in-place upgrade of Dull Dagger 0x79033D5F)
            if (itemKey == "Item:Keeper_of_the_Crimson_Covenant") {
                dec.Rec["ml"] = 29;
                dec.Rec["slot"] = "Weapon";
                dec.Rec["bind"] = "BtC";
                dec.Rec["augs"] = new List<string> { "Red Augment Slot", "Orange Augment Slot" };
                dec.Rec["eff"] = new List<string> {
                    "+15 Enhancement Bonus",
                    "Keen",
                    "Litany of the Crimson Covenant: First",
                    "Litany of the Crimson Covenant: Second",
                    "Litany of the Crimson Covenant: Third",
                    "Litany of the Crimson Covenant: Final"
                };
                dec.Rec["w"] = new Dictionary<string, object> {
                    { "wt", "Dagger" },
                    { "dice", "1d4+3" },
                    { "wMod", 4.8 },
                    { "cMin", 17 },
                    { "cMult", 2 },
                    { "mat", "Cold Iron" },
                    { "flags", new List<string> { "Pierce", "Magic", "Cold Iron" } },
                    { "sent", 1 }
                };
                dec.EffML = 29;
                dec.Slot = "Weapon";
                dec.IsWeapon = true;
                dec.CleanName = "Keeper of the Crimson Covenant";
            }

            if (dec.IsWeapon) wepCount++;
            if (dec.IsArmorOrShield) armCount++;
            if (dec.IsSetItem) setItemCount++;

            profiles[itemKey] = dec.Rec;
            mappedD79s.Add(d79);
            mappedKeys.Add(itemKey);
            if (!string.IsNullOrEmpty(dec.CleanName)) {
                HashSet<int> mls;
                if (!mappedNameMls.TryGetValue(dec.CleanName, out mls)) {
                    mls = new HashSet<int>();
                    mappedNameMls[dec.CleanName] = mls;
                }
                mls.Add(dec.EffML);
            }
        }

        // 6. Scan all unmapped 0x79xxxxxx weenies for Multi-Weapon Pools + Legacy / Classic Bank Gear
        var bestByNameMl = new Dictionary<string, LegacyCandidate>(StringComparer.OrdinalIgnoreCase);
        var distinctMlsByName = new Dictionary<string, HashSet<int>>(StringComparer.OrdinalIgnoreCase);
        int poolScanChecked = 0;

        foreach (var kv in eng.GameLogic.ByDid) {
            if ((kv.Key >> 24) != 0x79u) continue;
            if (mappedD79s.Contains(kv.Key)) continue;
            var dec = decodeItemWeenie(kv.Key, true);
            if (dec == null) continue;
            poolScanChecked++;

            bool hasContent = dec.Rec.ContainsKey("eff") || dec.Rec.ContainsKey("st") || dec.Rec.ContainsKey("sets");
            if (!hasContent) continue;
            if (string.IsNullOrEmpty(dec.Slot) || dec.Slot == "Augment" || dec.Slot == "Ammo") continue;

            // Skip items whose only remaining effect is plain "Masterwork" on non-named/old gear
            if (dec.Rec.ContainsKey("eff") && !dec.Rec.ContainsKey("sets")) {
                var eCheck = dec.Rec["eff"] as List<string>;
                if (eCheck != null && eCheck.Count == 1 && eCheck[0] == "Masterwork") continue;
            }

            // Skip duplicate internal DIDs matching an already-mapped item's name & ML
            HashSet<int> existingMls;
            if (mappedNameMls.TryGetValue(dec.CleanName, out existingMls) && existingMls.Contains(dec.EffML)) continue;

            string pool, pack; bool poolRaid, isLegacy;
            ClassifyPool(dec.CleanName, dec.Slot, dec.EffML, out pool, out pack, out poolRaid, out isLegacy);
            bool isRaid = dec.IsRaid || poolRaid;

            string dedupKey = dec.CleanName.ToLowerInvariant() + "|" + dec.EffML;
            LegacyCandidate prev;
            if (!bestByNameMl.TryGetValue(dedupKey, out prev) || dec.Score > prev.Dec.Score || (dec.Score == prev.Dec.Score && kv.Key > prev.Did)) {
                bestByNameMl[dedupKey] = new LegacyCandidate {
                    Did = kv.Key,
                    CleanName = dec.CleanName,
                    NormName = dec.CleanName.ToLowerInvariant(),
                    EffML = dec.EffML,
                    Pool = pool,
                    Pack = pack,
                    IsRaid = isRaid,
                    IsLegacy = isLegacy,
                    Dec = dec
                };
            }
            HashSet<int> dMls;
            if (!distinctMlsByName.TryGetValue(dec.CleanName, out dMls)) {
                dMls = new HashSet<int>();
                distinctMlsByName[dec.CleanName] = dMls;
            }
            dMls.Add(dec.EffML);
        }

        var legacyProfiles = new SortedDictionary<string, object>();
        var poolCounts = new SortedDictionary<string, int>();
        int activePoolAdded = 0, legacyAdded = 0, legacyRaidCount = 0;

        foreach (var cand in bestByNameMl.Values) {
            string slug = Regex.Replace(cand.CleanName, @"\s+", "_");
            string baseSlug = "Item:" + slug;
            string finalKey = baseSlug;
            var rec = cand.Dec.Rec;
            rec["name"] = cand.CleanName;
            if (cand.IsRaid) rec["raid"] = true;
            if (!string.IsNullOrEmpty(cand.Pool)) {
                rec["pool"] = cand.Pool;
                rec["pack"] = cand.Pack;
                if (!poolCounts.ContainsKey(cand.Pool)) poolCounts[cand.Pool] = 0;
                poolCounts[cand.Pool]++;
            }

            if (cand.IsLegacy) {
                bool multiMl = distinctMlsByName.ContainsKey(cand.CleanName) && distinctMlsByName[cand.CleanName].Count > 1;
                if (mappedKeys.Contains(finalKey) || legacyProfiles.ContainsKey(finalKey) || multiMl) {
                    finalKey = baseSlug + "_(Legacy_ML_" + cand.EffML + ")";
                }
                if (legacyProfiles.ContainsKey(finalKey)) {
                    finalKey = finalKey + "_" + cand.Did.ToString("X");
                }
                rec["legacy"] = true;
                legacyProfiles[finalKey] = rec;
                legacyAdded++;
                if (cand.IsRaid) legacyRaidCount++;
            } else {
                if (profiles.ContainsKey(finalKey)) {
                    finalKey = baseSlug + "_(ML_" + cand.EffML + ")";
                }
                if (profiles.ContainsKey(finalKey)) {
                    finalKey = finalKey + "_" + cand.Did.ToString("X");
                }
                profiles[finalKey] = rec;
                activePoolAdded++;
                if (cand.Dec.IsWeapon) wepCount++;
                if (cand.Dec.IsArmorOrShield) armCount++;
                if (cand.Dec.IsSetItem) setItemCount++;
            }
        }

        gfs.Dispose(); efs.Dispose();

        var ccObj = new Dictionary<string, object> {
            { "power_By_ML", powerArr },
            { "curves", statCurves }
        };

        var sb = new StringBuilder(2 * 1024 * 1024);
        sb.AppendLine("/* Auto-generated from local DDO client_gamelogic.dat via Scripts/build_dat_item_effects_and_cannith.ps1 */");
        sb.Append("const DDO_CANNITH_BASELINE = ");
        sb.Append(ser.Serialize(ccObj));
        sb.AppendLine(";");
        sb.Append("const DDO_SET_BONUSES = ");
        sb.Append(ser.Serialize(setBonuses));
        sb.AppendLine(";");
        sb.Append("const DAT_ITEM_PROFILES = ");
        sb.Append(ser.Serialize(profiles));
        sb.AppendLine(";");
        // Build O(1) normalized-name lookup for DDO_SET_BONUSES at runtime
        sb.AppendLine("(function(){const m=Object.create(null);const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();for(const k of Object.keys(DDO_SET_BONUSES)){const rec=DDO_SET_BONUSES[k];if(rec&&rec.name){m[norm(rec.name)]=k;m[norm(rec.name.replace(/\\s+set$/i,''))]=k;}}if(typeof globalThis!=='undefined'){globalThis.DDO_SET_BONUS_BY_NAME=m;}else if(typeof window!=='undefined'){window.DDO_SET_BONUS_BY_NAME=m;}})();");

        File.WriteAllText(outJsPath, sb.ToString(), new UTF8Encoding(false));

        var lsb = new StringBuilder(2 * 1024 * 1024);
        lsb.AppendLine("/* Auto-generated retired & classic bank gear from local DDO client_gamelogic.dat via Scripts/build_dat_item_effects_and_cannith.ps1 */");
        lsb.Append("const DAT_LEGACY_ITEM_PROFILES = ");
        lsb.Append(ser.Serialize(legacyProfiles));
        lsb.AppendLine(";");
        File.WriteAllText(legacyOutJsPath, lsb.ToString(), new UTF8Encoding(false));

        Console.WriteLine(string.Format("Wrote {0}: Cannith ML=1..36 ({1} curves), Sets={2}, ItemProfiles={3} (mapped={4}, activePool={5}, weapons={6}, armor/shields={7}, setItems={8}), Size={9:F1} KB",
            outJsPath, statCurves.Count, setBonuses.Count, profiles.Count, mappedKeys.Count, activePoolAdded, wepCount, armCount, setItemCount, sb.Length / 1024.0));
        Console.WriteLine(string.Format("Wrote {0}: LegacyProfiles={1} (raid={2}, scanned={3}), Size={4:F1} KB",
            legacyOutJsPath, legacyAdded, legacyRaidCount, poolScanChecked, lsb.Length / 1024.0));
        foreach (var pk in poolCounts) {
            Console.WriteLine(string.Format("  Pool '{0}': {1} variants", pk.Key, pk.Value));
        }
    }
}
'@

Add-Type -TypeDefinition $builderCs -ReferencedAssemblies @("System.Web.Extensions")
[DatItemEffectsBuilder]::Run($DdoDir, $tmpDmJson, $outPath, $legacyOutPath)
