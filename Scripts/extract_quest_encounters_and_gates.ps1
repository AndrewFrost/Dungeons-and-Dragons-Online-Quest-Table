# Offline Zero-Shift DDO Quest Encounter Placement & Mechanical Gate DAG Extractor
# Enriches JavaScript/Map_Data/quests/*.js in place with:
#   1. True Zero-Shift Section-2 Link Graph mechanical gate wiring (Lever/LeverMaster -> Door, Encounter-Clear -> Door)
#      with exact Receiver<-Sender polarity, portal edge_Block reconstruction, zero-softlock & cycle-freedom guarantees.
#   2. Unified 5-Tier Spatial Monster & Combat-NPC Placement:
#      - Tier 1 (exact): 0x01 BecomeMonster / AttackPlayers=true combat NPCs + direct 0x01 Patrol/Trigger-linked 0x04 mobs
#      - Tier 2 (room):  Section-2 BFS (<=3 hops) to 0x01 static anchors across ALL 0x04 nodes (gens, triggers, patrols, doors, levers)
#      - Tier 3 (bracket): Generator/controller pack propagation + sequential 0x04 ID-bracketing (|dID|<=25) against ALL anchored 0x04 nodes
#      - Tier 4 (estimated): Connected 0x04 encounter clusters mapped along walkable room progression on 100%-0x04 dungeons
#   3. Clean public-facing monster rosters (resolved via dat_monsters_cache.json + strict copy-leak sanitizer).
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File Scripts\extract_quest_encounters_and_gates.ps1
#   powershell -ExecutionPolicy Bypass -File Scripts\extract_quest_encounters_and_gates.ps1 -PackFilter "f2p_korthos,f2p_harbor" -DryRun

param(
    [string]$DdoDir = "",
    [string]$PackFilter = "",
    [string]$Quests = "",
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot "ddo_3d_map_renderer_core.ps1")

Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 2147483647

$DdoPath = Resolve-DdoInstallDir $DdoDir
Write-Host "Opening DDO archives at $DdoPath ..."
$core = [DdoMapCoreEngine]::Open($DdoPath)

# Load map_coverage_audit.json for quest -> (region, primaryBlock) mapping
$auditPath = Join-Path $RepoRoot "wiki_exports\map_coverage_audit.json"
$auditObj = $ser.DeserializeObject([IO.File]::ReadAllText($auditPath, [Text.Encoding]::UTF8))
$questAuditByName = @{}
$questAuditByNorm = @{}
foreach ($qa in $auditObj["quests"]) {
    if ($qa["status"] -ne "OK" -or -not $qa["primaryBlock"]) { continue }
    $qn = [string]$qa["quest"]
    $questAuditByName[$qn] = $qa
    $nk = Normalize-DdoName $qn
    if ($nk -and -not $questAuditByNorm.ContainsKey($nk)) { $questAuditByNorm[$nk] = $qa }
}

# Load authoritative 6,098 monster display names from dat_monsters_cache.json
$monNames = New-Object 'System.Collections.Generic.Dictionary[string,string]' ([System.StringComparer]::OrdinalIgnoreCase)
$monCachePath = Join-Path $RepoRoot "wiki_exports\dat_monsters_cache.json"
if (Test-Path $monCachePath) {
    $mc = $ser.DeserializeObject([IO.File]::ReadAllText($monCachePath, [Text.Encoding]::UTF8))
    if ($mc -and $mc["monsters"] -is [System.Collections.IDictionary]) {
        $ti = [System.Globalization.CultureInfo]::InvariantCulture.TextInfo
        foreach ($mk in $mc["monsters"].Keys) {
            $k = ([string]$mk).Trim()
            if (-not $k -or $k.Length -lt 2) { continue }
            if (-not $monNames.ContainsKey($k)) { $monNames[$k] = $ti.ToTitleCase($k) }
        }
    }
    Write-Host ("Loaded {0} normalized monster display names from dat_monsters_cache.json" -f $monNames.Count)
}

# Load ALL world map pins (0x0E000006) indexed by "reg:bx:by" as plain tuples for Section-3 MapNote_StringInfo exact anchoring
$pinsByBlock = @{}
$allWorldPins = $core.GetAllWorldPins()
foreach ($wp in $allWorldPins) {
    if (-not $wp.LabelText) { continue }
    $pk = "{0}:{1}:{2}" -f [int]$wp.Region, [int]$wp.Lx, [int]$wp.Ly
    if (-not $pinsByBlock.ContainsKey($pk)) { $pinsByBlock[$pk] = New-Object System.Collections.ArrayList }
    [void]$pinsByBlock[$pk].Add($wp)
}
Write-Host ("Indexed {0} world map pins across {1} landblocks for MapNote anchoring" -f $allWorldPins.Count, $pinsByBlock.Count)
$did70NameCache = New-Object 'System.Collections.Generic.Dictionary[uint32,System.Collections.Generic.List[string]]'

if (-not ("QuestPlacementExtractorV8" -as [type])) {
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

public class MobPercV1 {
    public string SeeTier = "";   // Training, Low, Med, High, All
    public int SeeVal = 0;        // AI_SeeingAbility_Value (Spot)
    public bool AllAround = false;
    public bool TrueSeeing = false;
    public string HearTier = "";  // Training, VLow, Low, Med, High, VHigh, All
    public int HearVal = 0;       // AI_HearingAbility_Value (Listen)
    public bool IgnoresNoise = false;
    public bool WideDetect = false;
    public bool DeepDetect = false;
    public int EntranceRangeM = 0; // 0=default, 5..40=meters, -1=ManualTrigger
    public bool TriggerFriends = false;
    public int LeashM = 0;         // 0=default, >0=meters, -1=unlimited
    public bool IsTurret = false;
    public bool IsAsleep = false;
    public bool HideOnDetect = false;
}

public class Static01EntV2 {
    public uint Inst;
    public float X, Y, Z;
    public uint Did47;
    public string EName;
    public string LinkLabel;
    public string Role;
    public bool IsPatrolStart;
}

public class HeaderBlockLinkV2 {
    public uint FromBlock;
    public uint ToBlock;
    public uint LinkType;
    public ulong EntityKey;
}

public class PosAnchorV2 {
    public double X, Y, Z;
    public string Precision; // exact, room, bracket
}

public class MobItemV2 {
    public ulong Key;
    public int EntityType;
    public uint Inst;
    public uint GenInst;
    public string RawName;
    public string CleanName;
    public bool IsBoss;
    public bool IsAmbush;
    public bool IsOptional;
    public bool IsEpicOnly;
    public bool IsHeroicOnly;
    public bool IsHardPlus;
    public bool IsElitePlus;
    public bool IsAutoScaling;
    public bool IsDoorSpawn;
    public bool IsWaveMob;
    public bool IsExcludeConquest;
    public string ContentPhase;
    public bool IsTurret;
    public bool IsAsleep;
    public bool HasPackLink;
    public bool IsManualAmbush;
    public bool IsLongLeash;
    public bool IsNoReaper;
    public string SeeTier = "";
    public int SeeVal;
    public bool AllAround;
    public bool TrueSeeing;
    public string HearTier = "";
    public int HearVal;
    public bool IgnoresNoise;
    public bool WideDetect;
    public bool DeepDetect;
    public int EntranceRangeM;
    public int LeashM;
    public bool HideOnDetect;
    public bool IsSec3Behav;
    public bool IsSec1Combat01;
    public bool IsEncMap;
    public bool IsGateKeeper;
    public List<ulong> UnlocksDoorKeys = new List<ulong>();
    public string Precision; // exact, room, bracket, unlocalized
    public bool HasPos;
    public double X, Y, Z;
    public int ClusterId;
}

public class GateWireV2 {
    public ulong SrcKey;
    public ulong DstKey;
    public double SrcX, SrcY, SrcZ;
    public double DstX, DstY, DstZ;
    public string SrcPrec;
    public string DstPrec;
    public string Kind; // lever, encounter
    public bool IsMulti;
}

public class BlockExtractV2 {
    public List<Static01EntV2> Entities01 = new List<Static01EntV2>();
    public Dictionary<ulong, PosAnchorV2> NodePos = new Dictionary<ulong, PosAnchorV2>();
    public List<MobItemV2> Mobs = new List<MobItemV2>();
    public List<GateWireV2> LeverDoorWires = new List<GateWireV2>();
    public List<HeaderBlockLinkV2> HeaderBlockLinks = new List<HeaderBlockLinkV2>();
    public uint BlockDid;
    public int Bx, By;
    public int RawLinkCount;
    public int ClassicLinkCount;
    public int Sec1Patrol04Count;
    public int Sec1Combat01Count;
    public int CrossSeamStubs;
    public int NoReaperMobCount;
    public int MapNoteAnchorCount;
    public int TeleportAnchorCount;
    public int BlockLinkBridgedCount;
    public int Direct70MobCount;
    public int Sec3BehavMobCount;
    public int EncMapMobCount;
    public int TotalMnMobs;
    public int TotalCombatNpcs;
    public int TotalBecomeMonster;
    public int TotalEpicOnly;
    public int TotalHeroicOnly;
    public int TotalHardPlus;
    public int TotalElitePlus;
    public int TotalAutoScaling;
    public int TotalDoorSpawn;
    public int StoryPhaseNpcCount;
    public int DebugLeversFilteredCount;
    public int PersistOpenGateCount;
    public int WaveGenCount;
    public int Link0BRescuedCount;
    public int GenNameInheritedCount;
    public int DeepBfsAnchorCount;
    public int Bracket01AnchorCount;
    public int DaGreen;
    public int DaYellow;
    public int DaOrange;
    public int DaRed;
    public bool DaDisabled;
    // Room-assignment nudges + Section-3 script-keyword export
    public int ControllerHubCount;
    public Dictionary<ulong, List<ulong>> Adj;
    public Dictionary<ulong, string> NodeNames = new Dictionary<ulong, string>();
}

public delegate bool SkipBagDel(byte[] b, ref int p, int depth);
public delegate List<KeyValuePair<string, string>> DecodeBagDel(byte[] b, int off, FileStream locFs);
public delegate List<KeyValuePair<string, string>> FlattenBagDel(byte[] b, int start, HashSet<string> filter, FileStream fs);

// 2026-12-31: Section-3 script-graph keyword emitters (DungeonEvent_ScriptedEventKeyword inside Entity_InstanceScriptTable),
// resolved to the nearest physically-localized linked node (lever / relay / monster generator / NPC).
public class ScriptKwV1 {
    public ulong Key;
    public string Keyword;
    public string Via = "";      // weenie name of the nearest named physical neighbour (e.g. mn_mephit_..._fire.wc)
    public string Kind = "";     // kill | interact | talk | script
    public int Hops = -1;
    public bool HasPos;
    public double X, Y, Z;
    public string Precision = "";
    public List<string> Targets = new List<string>();
}

public static class QuestPlacementExtractorV8 {
    // Distinct-partner threshold for blocking non-generator 0x04 script-controller hubs during BFS anchoring.
    // Validated via hold-out A/B over 11,379 exact-linked nodes across 1,211 landblocks (2026-12-31):
    // HubThreshold=8 cut median error 6.1m->5.5m & mean 15.6m->14.9m while centroid outperformed all cluster/medoid alternatives.
    public const int HubThreshold = 8;
    static readonly Regex RxLink = new Regex(@"^Link \[([^\]]+)\] to \[([^\]]+)\]", RegexOptions.Compiled);
    static readonly Regex RxLeak = new Regex(@"(?i)\.dat\b|EnvCell|Havok|DBPC|Quest_LengthMins|Randomize\s*=\s*0|Puzzle_Randomize|FloorPuzzle_|rot overrides|Auto-Linkless|Scripts/|Scripts\\|\.ps1\b|0x(?:70|78|79|80|41|47|25|23|28|34|0E|1000)[0-9a-f]{4,6}|client_(?:gamelogic|general|cell|map|surface|highres|mesh|local_English)|\[(?:e|en|n|m|f|p|pl|mn|fn|nf|vnf|mp|fp|np)\]", RegexOptions.Compiled);
    static readonly Regex RxDid70 = new Regex(@"0x70[0-9A-Fa-f]{6}", RegexOptions.Compiled);
    static readonly Regex RxEncProf = new Regex(@"EncounterProfile_EncounterID=([A-Za-z0-9_]+)", RegexOptions.Compiled);
    static readonly Regex RxPinTag = new Regex(@"\[[a-z]{1,4}\]", RegexOptions.IgnoreCase | RegexOptions.Compiled);
    static readonly Regex RxEpicGen = new Regex(@"(?i)\(epic only\)|_?epic_?only|Generator_Epic|Epic[\s_]+Generator", RegexOptions.Compiled);
    static readonly Regex RxHeroicGen = new Regex(@"(?i)\(heroic only\)|_?heroic_?only|Generator_Heroic", RegexOptions.Compiled);
    static readonly Regex RxHardGen = new Regex(@"(?i)(?:^|_)hard(?:\.wc|\b)", RegexOptions.Compiled);
    static readonly Regex RxEliteGen = new Regex(@"(?i)(?:^|_)elite(?:\.wc|\b)", RegexOptions.Compiled);
    static readonly Regex RxAutoScaleGen = new Regex(@"(?i)AutoScaling|Generator_Scaling", RegexOptions.Compiled);
    static readonly Regex RxWaveGen = new Regex(@"(?i)Generator_Wave|WaveGenerator", RegexOptions.Compiled);
    static readonly Regex RxDebugLever = new Regex(@"(?i)(admin_?lever|debug_?lever|qa_?lever|test_?lever|lever_?debug|lever_?admin|dev_?lever)", RegexOptions.Compiled);
    static readonly Regex RxNonCombatMn = new Regex(@"(?i)(_npc_|_cow\b|rolling_boulder|yarn_?ball|inanimateobject|pet_?food|bonfire_?toggle|milk_?fountain|mn_altar_|_devourer_altar|^mn_(?:1mx\d+m|gothic_[ab]|stair_post|connecter))", RegexOptions.Compiled);
    static readonly Regex RxDeadOrPropGenLabel = new Regex(@"(?i)\((?:dead\b|corpse\b|altars?\b|hints?\b|duplicate\s+chest\b|barriers?\b|forcefield\b)", RegexOptions.Compiled);
    static readonly Regex RxNonCombatEncProfile = new Regex(@"(?i)(?:^|_)(null|empty|none|traps?|bag|chest|treasure|shrine|collect|puzzle|door|gate|prop|decor|journal|note|rest|npc|ally|friendly|flavor|vendor)(?:$|_|\d)", RegexOptions.Compiled);

    static readonly Regex RxNonMobGenTarget = new Regex(@"(?i)(?:^(?:int_|it_|eq_|wp_|st_|dec_|fx_|sc_|ls_|obj_|trp_|trig|trigger|patrol|generator|encounter|lever|door|gate|chest|shrine|restpoint|collect|portal|telep|light|sound|snd_|music|water|lava|crate|barrel|urn|vase|box|break|note|sign|book|scroll|altar|pillar|statue|brazier|torch|fire|flame|trap|mine_|puzzle|crest|key|socket|rune|rubble|debris|marker|placeholder|controller|monitor|blood_chest|treasure|loot|waypoint|nav|valve|switch|button|wheel|spike|jet|steam|pipe|bridge|ladder|platform|spawner|effect|dmtext|dm_|vo_|audio_|cinematic|cutscene|narrator|cam_|camera|dummy|helper|proxy|invis_|invisible|barrier|forcefield|telepad|spawnpoint|sacrificed_)|controlpanel|control_panel|volumetrigger|volume_trigger|trap_box|trapbox|bear_trap|beartrap|bonfire_?toggle|pet_?food|yarn_?ball|milk_?fountain|dmtext|trigger_volume|voiceover|_corpse|_dead_|_prop\b|_sign\b|_note\b|null_?panel|playersinwarroom|mousetrap|\bvolume\b)", RegexOptions.Compiled);
    static readonly Regex RxPropNpc = new Regex(@"(?i)(_note|_sign|_scroll|_book|_tome|_altar|_rock|_plaque|_coffin|_bench|_cache|_wardstone|_poster|_fountain|_checkpoint|_inkwell|_signpost|_notice|_letter|_journal|_diary|_corpse|_dead_|_pile|_shrine|_portal|_mists|_ground|_cauldron|_table|_chair|_door|_gate|_lever|_puzzle|_chest|_crate|_barrel|_gem|_crystal|_orb|_statue|_pillar|_banner|_brazier|_egg|_nest|_web|_mushroom|_flower|_tree|_bush|_skull|_bone|_spear|_cart|_wagon|_boat|_ship|_trap|_bomb|_keg|_fire|_flame|_pool|_well|_rubble|_debris|_anchor|_ritual|_controller|_placeholder|_warning|_page|_paper|_map|_ledger|_key|_crest|_socket|_eye_of_|_magic_mouth|_tablet|_time_anchor|_steed|_ox\b|_horse|_rat\b|_cat\b|_dog\b|_chicken|_pig|_cow|_sheep|_bird|_crow|_raven|_pigeon|_frog|_fish|_rift|_records|_treasure|_log\b|_blood|_trailmarker|_wine|_feeder|_mold|_elevator|_music_stand|_debug|_hood|_bedroll|_mask|_optional|_collect|controlpanel|control_panel|volumetrigger|dmtext|sacrificed_|^it_)", RegexOptions.Compiled);
    static readonly Regex RxStoryAlly = new Regex(@"(?i)(patron|guest|prisoner|captive|refugee|villager|townie|citizen|peasant|farmer|child|boy|girl|merchant|vendor|shopkeeper|bartender|innkeeper|tavern|servant|maid|butler|cook|waiter|noble|student|faculty|professor|scholar|librarian|archivist|jury|judge|lawyer|clerk|mayor|priest|cleric|monk|healer|scout|messenger|guide|ally|wounded|injured|survivor|ghost|spirit|soul|strummer|musician|bard|dancer|performer|watchman|initiate|harper|coinlord|silverflame|sailor|crew|worker|miner|smith|engineer|doctor|nurse|patient|custodian|fashionista|client|customer|father|mother|sister|brother|wife|husband|slave|beggar|spectator|snitch|pixie|parrot|elise|dorris|jeets|cellimas|talbron|coyle|velah|harry|oseerz|veil|arden|arno|oriphaun|vizeran|toven|otto|oceanus|foxpaw|bitterblood|cantemir|myrtle|victor|haverdasher|greigur|vaunt)", RegexOptions.Compiled);
    static readonly Regex RxBossTag = new Regex(@"(?i)(?:^|_|\s)(boss|chief|chieftain|captain|general|commander|warlord|overlord|lord|lady|king|queen|prince|princess|avatar|high_?priest|archmage|dragon|dracolich|lich|marilith|pit_?fiend|beholder|mind_?flayer|matron|elder|master|baron|duke|count|strahd|juiblex|velah|suulomades|horoth|arraitrikos|lailat|malicia|sorjek|truthful|abbott|cinnis|mentau|cholthulzz|brakash|grundok|bronkarz|madooroh|named|champion|rednamed|mini_?boss|sub_?boss)(?:$|_|\s)", RegexOptions.Compiled);

    static readonly HashSet<string> DropTokens = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
        "mn", "npc", "sqst", "qst", "shared", "flavor", "mob", "gen", "wc", "entity", "optional", "opt",
        "stormreach", "harbor", "marketplace", "korthos", "sharn", "ravenloft", "barovia", "feywild",
        "saltmarsh", "lamordia", "darklake", "vecna", "myth", "drannor", "gianthold", "necropolis",
        "necro", "underdark", "wheloon", "eveningstar", "vale", "twilight", "amrath", "shavarath",
        "meridia", "orchard", "sands", "menechtarun", "tangleroot", "sorrowdusk", "delera", "deleras",
        "catacombs", "waterworks", "three", "barrel", "cove", "borderlands", "dread", "isle",
        "demonlords", "house", "kundarak", "jorasco", "phiarlan", "deneith", "cannith", "twelve",
        "the", "pit", "shadow", "crypt", "crucible", "coalescence", "chamber", "lords", "dust",
        "e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8", "e9", "e10", "e11", "e12",
        "config1", "config2", "config3", "config4", "wave1", "wave2", "wave3", "v1", "v2", "v3",
        "cr0", "cr1", "cr2", "cr3", "cr4", "cr5", "cr6", "cr7", "cr8", "cr9", "cr10", "cr12", "cr15", "cr20",
        "easy", "normal", "hard", "elite", "epic", "legendary", "heroic", "casual", "solo", "raid",
        "default", "base", "generic", "basic", "standard", "custom", "special", "scripted", "spawn", "ambush",
        "spider1", "spider2", "spider3", "xdas", "das", "u42", "u44", "u46", "u48", "u50", "u55", "u60", "u66", "u70",
        "fey1", "kf1", "kgf", "dw1", "ud1", "fr", "of", "2a", "2b", "2c", "sharn1", "sharn2", "sharn2a", "sharn2b", "sharn2c", "rl1", "rl2",
        "soul", "club", "hideout", "rally", "intro", "capstone", "mini7", "raid1", "raid2", "gerarddryden",
        "melee", "ranged", "caster", "bruiser", "jumpy", "hefty", "2h", "1h", "twf", "swf", "female", "male",
        "npe", "pax", "kittydragon", "shav", "fortress", "assault", "mobile", "miniboss", "subboss", "huge", "large", "medium", "small",
        "a", "b", "c", "d", "01", "02", "03", "04", "05", "06", "1", "2", "3", "4", "5", "6"
    };

    static readonly Dictionary<string, string> CleanAliases = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
        { "koboldthrower", "Kobold Thrower" },
        { "koboldshaman", "Kobold Shaman" },
        { "koboldwarrior", "Kobold Warrior" },
        { "koboldscout", "Kobold Scout" },
        { "koboldarcher", "Kobold Archer" },
        { "bugbeargrundok", "Grundok" },
        { "slime black", "Black Pudding" },
        { "slime ochre", "Ochre Jelly" },
        { "slime gray", "Gray Ooze" },
        { "ooze gray", "Gray Ooze" },
        { "ooze ochre", "Ochre Jelly" },
        { "ooze gelatinous", "Gelatinous Cube" },
        { "gelatinouscube", "Gelatinous Cube" },
        { "rustmonster rust", "Rust Monster" },
        { "rustmonster", "Rust Monster" },
        { "devil orthon", "Orthon" },
        { "bearded devil", "Bearded Devil" },
        { "devil bearded", "Bearded Devil" },
        { "horned devil", "Horned Devil" },
        { "devil horned", "Horned Devil" },
        { "zombie human", "Zombie" },
        { "juibless devotee", "Juiblex Devotee" },
        { "juibless preacher", "Juiblex Preacher" },
        { "avatar juiblex", "Avatar of Juiblex" },
        { "spectre shadow", "Shadow" },
        { "wolf worg umbral", "Umbral Worg" },
        { "wolf worg", "Worg" },
        { "elemental fire large", "Large Fire Elemental" },
        { "elemental fire", "Fire Elemental" },
        { "elemental water", "Water Elemental" },
        { "elemental earth", "Earth Elemental" },
        { "elemental air", "Air Elemental" },
        { "crystal shroud crystal", "Crystal" },
        { "st crystal shroud crystal", "Crystal" },
        { "drifting maurader", "Drifting Marauder" },
        { "human priest death", "Death Priest" }
    };

    public static string SanitizePublic(string s, string fallback) {
        if (string.IsNullOrWhiteSpace(s)) return fallback;
        string t = RxLeak.Replace(s, "").Trim();
        t = Regex.Replace(t, @"\s{2,}", " ").Trim(' ', '-', '_', '.', ',');
        return string.IsNullOrEmpty(t) ? fallback : t;
    }

    public static string CleanMonsterName(string raw, Dictionary<string, string> monCache) {
        if (string.IsNullOrWhiteSpace(raw)) return "Dungeon Enemy";
        string s = raw.Trim();
        s = Regex.Replace(s, @"\.(?:wc|entity)\b", "", RegexOptions.IgnoreCase);
        s = Regex.Replace(s, @"\([^)]*\)", "").Trim();
        s = Regex.Replace(s, @"(?i)\banimatedobject\b", "Animated");
        string rawLo = Regex.Replace(s.ToLowerInvariant().Replace('_', ' ').Replace('-', ' '), @"\s+", " ").Trim();

        string ali;
        if (CleanAliases.TryGetValue(s, out ali)) return ali;
        if (CleanAliases.TryGetValue(rawLo, out ali)) return ali;

        var rawToks = Regex.Split(s, @"[^A-Za-z0-9']+").Where(x => x.Length > 0).ToList();
        var kept = new List<string>();
        foreach (string tk in rawToks) {
            string tl = tk.ToLowerInvariant();
            if (DropTokens.Contains(tl)) continue;
            if (Regex.IsMatch(tl, @"^(?:cr|e|lvl|tier|cfg|grp|pack|room|area|wing|floor)\d+[a-z]?$")) continue;
            if (Regex.IsMatch(tl, @"^\d+$")) continue;
            if (kept.Count > 0 && string.Equals(kept[kept.Count - 1], tk, StringComparison.OrdinalIgnoreCase)) continue;
            kept.Add(tk);
        }
        if (kept.Count == 0) return "Dungeon Enemy";

        string fullJoin = string.Join(" ", kept).ToLowerInvariant();
        if (CleanAliases.TryGetValue(fullJoin, out ali)) return ali;
        string hit;
        if (monCache != null) {
            if (monCache.TryGetValue(fullJoin, out hit)) return SanitizePublic(hit, "Dungeon Enemy");
            if (kept.Count >= 3) {
                string sub3 = string.Join(" ", kept.Skip(kept.Count - 3)).ToLowerInvariant();
                if (monCache.TryGetValue(sub3, out hit)) return SanitizePublic(hit, "Dungeon Enemy");
                string first3 = string.Join(" ", kept.Take(3)).ToLowerInvariant();
                if (monCache.TryGetValue(first3, out hit)) return SanitizePublic(hit, "Dungeon Enemy");
            }
            if (kept.Count >= 2) {
                string sub2 = string.Join(" ", kept.Skip(kept.Count - 2)).ToLowerInvariant();
                if (monCache.TryGetValue(sub2, out hit)) return SanitizePublic(hit, "Dungeon Enemy");
                string rev2 = (kept[kept.Count - 1] + " " + kept[0]).ToLowerInvariant();
                if (monCache.TryGetValue(rev2, out hit)) return SanitizePublic(hit, "Dungeon Enemy");
                string first2 = string.Join(" ", kept.Take(2)).ToLowerInvariant();
                if (monCache.TryGetValue(first2, out hit)) return SanitizePublic(hit, "Dungeon Enemy");
            }
        }
        if (kept.Count > 3) kept = kept.Skip(Math.Max(0, kept.Count - 3)).ToList();
        string title = CultureInfo.InvariantCulture.TextInfo.ToTitleCase(string.Join(" ", kept).ToLowerInvariant());
        title = Regex.Replace(title, @"(?i)^(Kobold|Goblin|Hobgoblin|Bugbear|Sahuagin|Skeleton|Zombie|Spider|Troglodyte|Gnoll|Minotaur|Drow|Orc|Ogre|Troll|Golem|Wight|Ghoul|Vampire|Mummy|Mephit|Elemental|Gargoyle|Demon|Devil)([a-z]{3,})$", "$1 $2");
        title = CultureInfo.InvariantCulture.TextInfo.ToTitleCase(title.ToLowerInvariant());
        return SanitizePublic(title, "Dungeon Enemy");
    }

    static string ReadPrecedingLinkName(byte[] blk, int markerPos, int minStart) {
        int strEnd = markerPos - 4;
        if (strEnd < 2) return "";
        int p = strEnd;
        while (p > minStart && blk[p - 1] >= 32 && blk[p - 1] <= 126) p--;
        int maxLen = strEnd - p;
        for (int len = Math.Min(maxLen, 320); len >= 1; len--) {
            int s = strEnd - len;
            if (len < 128) {
                if (s - 1 >= minStart && blk[s - 1] == len) return Encoding.ASCII.GetString(blk, s, len);
            } else {
                if (s - 2 >= minStart && (blk[s - 2] & 0x80) != 0 && (((blk[s - 2] & 0x7F) << 8) | blk[s - 1]) == len)
                    return Encoding.ASCII.GetString(blk, s, len);
            }
        }
        return "";
    }

    static string NormPinName(string s) {
        if (string.IsNullOrWhiteSpace(s)) return "";
        string t = RxPinTag.Replace(s.Trim().Trim('"'), "");
        t = Regex.Replace(t.ToLowerInvariant(), @"[^a-z0-9]+", " ").Trim();
        return t;
    }

    static string CleanGeneratorSpeciesName(string genLabel, Dictionary<string, string> monCache) {
        if (string.IsNullOrWhiteSpace(genLabel) || monCache == null) return "";
        string s = genLabel.Trim();
        s = Regex.Replace(s, @"\.(?:wc|entity)\b", "", RegexOptions.IgnoreCase);
        s = Regex.Replace(s, @"(?i)^(?:Wave)?Generator(?:Controller)?(?:_AL)?(?:_AutoLimited)?(?:_AutoScaling)?(?:_AutoActivate\d+m)?(?:_Simple|_Scaling|_Wave)?", "");
        s = Regex.Replace(s, @"(?i)(?:_?(?:epic|heroic)_?only|_hard|_elite|_normal|_casual|_night|_day|group|pack|monsters?|spawns?|triggers?|sarcophagi|random)", " ");
        s = Regex.Replace(s, @"(?i)\b(?:cr\d+(?:\.\d+)?|e\d+|rt\d+|ex\d+)\b", " ");
        var toks = Regex.Split(s, @"[^A-Za-z]+").Where(x => x.Length >= 3).ToList();
        var ban = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
            "fore", "aft", "crew", "treasure", "note", "notes", "backup", "food", "maze", "popcorn", "rare",
            "boss", "intro", "end", "start", "mid", "room", "hall", "wing", "north", "south", "east", "west",
            "left", "right", "upper", "lower", "main", "side", "extra", "wave", "waves", "ambush", "patrol",
            "trap", "traps", "door", "gate", "chest", "shrine", "puzzle", "gem", "ice", "slide", "cluster",
            "pair", "jump", "fall", "combatarea", "meter", "meters", "controller", "generator", "gen", "link"
        };
        var kept = new List<string>();
        foreach (string tk in toks) {
            string tl = tk.ToLowerInvariant();
            if (ban.Contains(tl) || DropTokens.Contains(tl)) continue;
            // Split CamelCase tokens like IronDefenders -> Iron, Defenders
            var sub = Regex.Split(tk, @"(?<=[a-z])(?=[A-Z])");
            foreach (string st in sub) {
                string stl = st.ToLowerInvariant();
                if (stl.Length >= 3 && !ban.Contains(stl) && !DropTokens.Contains(stl)) kept.Add(st);
            }
        }
        if (kept.Count == 0 || kept.Count > 3) return "";
        Func<string, string> singularize = (w) => {
            string wl = w.ToLowerInvariant();
            if (wl.EndsWith("ies") && wl.Length > 4) return wl.Substring(0, wl.Length - 3) + "y";
            if (wl.EndsWith("ves") && wl.Length > 4) return wl.Substring(0, wl.Length - 3) + "f";
            if (wl.EndsWith("s") && !wl.EndsWith("ss") && wl.Length > 4) return wl.Substring(0, wl.Length - 1);
            return wl;
        };
        string full = string.Join(" ", kept).ToLowerInvariant();
        string fullSing = string.Join(" ", kept.Select(singularize));
        string hit;
        if (monCache.TryGetValue(full, out hit)) return SanitizePublic(hit, "");
        if (monCache.TryGetValue(fullSing, out hit)) return SanitizePublic(hit, "");
        if (kept.Count >= 2) {
            string last1 = singularize(kept[kept.Count - 1]);
            string first1 = singularize(kept[0]);
            if (monCache.ContainsKey(last1) && monCache.ContainsKey(first1)) {
                return SanitizePublic(CultureInfo.InvariantCulture.TextInfo.ToTitleCase(fullSing), "");
            }
            if (monCache.TryGetValue(last1, out hit)) return SanitizePublic(hit, "");
            if (monCache.TryGetValue(first1, out hit)) return SanitizePublic(hit, "");
        }
        return "";
    }

    static string CleanEncounterProfileName(string rawEnum, Dictionary<string, string> monCache) {
        if (string.IsNullOrWhiteSpace(rawEnum)) return "";
        string s = Regex.Replace(rawEnum.Trim(), @"\s*\(\d+\)\s*$", "");
        if (RxNonCombatEncProfile.IsMatch(s)) return "";
        s = Regex.Replace(s, @"^re_", "", RegexOptions.IgnoreCase);
        var rawToks = Regex.Split(s, @"[^A-Za-z0-9]+").Where(x => x.Length > 0).ToList();
        var drop = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
            "re", "standalone", "jared", "toee", "node", "rl1", "rl2", "sharn", "ruins", "orchard",
            "new", "old", "castles", "mixed", "light", "heavy", "med", "medium", "small", "large",
            "start", "end", "mid", "forest", "woods", "eastern", "western", "northern", "southern",
            "town", "bar", "ship", "room", "hall", "wing", "corridor", "bridge", "lower", "upper",
            "rare", "enc", "encounter", "pack", "group", "mob", "mobs", "saltmarsh", "feywild",
            "u25", "u28", "u31", "u32", "u37", "u42", "u46", "u48", "u50", "u55", "u60"
        };
        var kept = new List<string>();
        foreach (string tk in rawToks) {
            string tl = tk.ToLowerInvariant();
            if (drop.Contains(tl) || DropTokens.Contains(tl) || Regex.IsMatch(tl, @"^\d+$")) continue;
            if (kept.Count > 0 && string.Equals(kept[kept.Count - 1], tk, StringComparison.OrdinalIgnoreCase)) continue;
            kept.Add(tk);
        }
        if (kept.Count == 0) return "";
        string joined = string.Join(" ", kept).ToLowerInvariant();
        string hit;
        if (monCache != null) {
            if (monCache.TryGetValue(joined, out hit)) return SanitizePublic(hit, "");
            if (kept.Count >= 2) {
                string sub2 = string.Join(" ", kept.Skip(kept.Count - 2)).ToLowerInvariant();
                if (monCache.TryGetValue(sub2, out hit)) return SanitizePublic(hit, "");
                string first2 = string.Join(" ", kept.Take(2)).ToLowerInvariant();
                if (monCache.TryGetValue(first2, out hit)) return SanitizePublic(hit, "");
            }
            string last1 = kept[kept.Count - 1].ToLowerInvariant();
            if (last1.EndsWith("s") && last1.Length > 4 && monCache.TryGetValue(last1.Substring(0, last1.Length - 1), out hit))
                return SanitizePublic(hit, "");
            if (monCache.TryGetValue(last1, out hit)) return SanitizePublic(hit, "");
        }
        if (kept.Count > 3) kept = kept.Skip(Math.Max(0, kept.Count - 3)).ToList();
        return SanitizePublic(CultureInfo.InvariantCulture.TextInfo.ToTitleCase(string.Join(" ", kept).ToLowerInvariant()), "");
    }

    static List<string> ResolveDid70Mobs(uint did70, Func<uint, string[]> readDid70Kv, Dictionary<uint, List<string>> cache, Dictionary<string, string> monCache, int depth) {
        List<string> cached;
        if (cache.TryGetValue(did70, out cached)) return cached;
        var outList = new List<string>();
        cache[did70] = outList;
        if (readDid70Kv == null || depth > 2) return outList;
        string[] kvFlat = readDid70Kv(did70);
        if (kvFlat == null || kvFlat.Length < 1) return outList;
        uint cls = uint.Parse(kvFlat[0]);
        string nm = "";
        bool isAttackable = (cls == 0x0499u);
        bool notHostile = false;
        var childDids = new List<uint>();
        var seenProf = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        for (int ki = 1; ki + 1 < kvFlat.Length; ki += 2) {
            string k = kvFlat[ki], v = kvFlat[ki + 1];
            if (k == "Name" || k == "Name_Qualified") {
                if (string.IsNullOrEmpty(nm)) nm = v.Trim('"').Trim();
            } else if (k == "NPC_AttackPlayers" && v.Equals("false", StringComparison.OrdinalIgnoreCase)) {
                notHostile = true;
            } else if (k == "NPC_IsPotentialPlayerTarget" && v.Equals("false", StringComparison.OrdinalIgnoreCase)) {
                notHostile = true;
            } else if (cls == 0x0AD4u && k == "Profile_List") {
                foreach (Match pm in RxEncProf.Matches(v)) {
                    string cn = CleanEncounterProfileName(pm.Groups[1].Value, monCache);
                    if (!string.IsNullOrEmpty(cn) && outList.Count < 3 && seenProf.Add(cn)) outList.Add(cn);
                }
            } else if (k.IndexOf("Generator_Wave", StringComparison.OrdinalIgnoreCase) >= 0 ||
                       k.IndexOf("Profile_", StringComparison.OrdinalIgnoreCase) >= 0 ||
                       k.IndexOf("Entity_Profile", StringComparison.OrdinalIgnoreCase) >= 0 ||
                       k.IndexOf("Monster", StringComparison.OrdinalIgnoreCase) >= 0) {
                foreach (Match dm in RxDid70.Matches(v)) {
                    uint cd = Convert.ToUInt32(dm.Value.Substring(2), 16);
                    if (cd != did70 && childDids.Count < 8) childDids.Add(cd);
                }
            }
        }
        if (isAttackable && !notHostile && !string.IsNullOrEmpty(nm) && nm.Length >= 2 &&
            !Regex.IsMatch(nm, @"(?i)^(DNT|TBD|Generator|Trigger|Volume|Placeholder|Null|Lever|Door|Gate|Chest|Shrine|Trap|Portal|Marker|Controller)")) {
            outList.Add(RxPinTag.Replace(nm, "").Trim());
        } else if (outList.Count == 0 && childDids.Count > 0 && depth < 2) {
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (uint cd in childDids) {
                foreach (string cn in ResolveDid70Mobs(cd, readDid70Kv, cache, monCache, depth + 1)) {
                    if (outList.Count < 6 && seen.Add(cn)) outList.Add(cn);
                }
            }
        }
        return outList;
    }

    static string NormPercKey(string s) {
        if (string.IsNullOrWhiteSpace(s)) return "";
        s = Regex.Replace(s, @"\s*\([^)]*\)\s*", " ");
        s = s.Replace("'", "").Replace("\u2019", "").Replace("-", " ");
        return Regex.Replace(s, @"\s+", " ").Trim().ToLowerInvariant();
    }

    static string ParseSeeTier(string pv) {
        if (string.IsNullOrWhiteSpace(pv)) return "";
        if (pv.StartsWith("AllSeeing", StringComparison.OrdinalIgnoreCase) || pv == "2") return "All";
        if (pv.StartsWith("High", StringComparison.OrdinalIgnoreCase) || pv == "5") return "High";
        if (pv.StartsWith("Medium", StringComparison.OrdinalIgnoreCase) || pv == "3") return "Med";
        if (pv.StartsWith("Low", StringComparison.OrdinalIgnoreCase) || pv == "4") return "Low";
        if (pv.StartsWith("Training", StringComparison.OrdinalIgnoreCase) || pv == "1") return "Training";
        return "";
    }

    static string ParseHearTier(string pv) {
        if (string.IsNullOrWhiteSpace(pv)) return "";
        if (pv.StartsWith("AllHearing", StringComparison.OrdinalIgnoreCase) || pv == "5") return "All";
        if (pv.StartsWith("VeryHigh", StringComparison.OrdinalIgnoreCase) || pv == "6") return "VHigh";
        if (pv.StartsWith("High", StringComparison.OrdinalIgnoreCase) || pv == "4") return "High";
        if (pv.StartsWith("Medium", StringComparison.OrdinalIgnoreCase) || pv == "2") return "Med";
        if (pv.StartsWith("VeryLow", StringComparison.OrdinalIgnoreCase) || pv == "7") return "VLow";
        if (pv.StartsWith("Low", StringComparison.OrdinalIgnoreCase) || pv == "3") return "Low";
        if (pv.StartsWith("Training", StringComparison.OrdinalIgnoreCase) || pv == "1") return "Training";
        return "";
    }

    static int ParseEntranceRangeM(string pv) {
        if (string.IsNullOrWhiteSpace(pv) || pv.StartsWith("Invalid", StringComparison.OrdinalIgnoreCase) || pv == "0") return 0;
        if (pv.IndexOf("ManualTrigger", StringComparison.OrdinalIgnoreCase) >= 0 || pv == "8") return -1;
        if (pv.StartsWith("05_", StringComparison.OrdinalIgnoreCase) || pv == "1") return 5;
        if (pv.StartsWith("10_", StringComparison.OrdinalIgnoreCase) || pv == "3") return 10;
        if (pv.StartsWith("15_", StringComparison.OrdinalIgnoreCase) || pv == "7") return 15;
        if (pv.StartsWith("20_", StringComparison.OrdinalIgnoreCase) || pv == "6") return 20;
        if (pv.StartsWith("25_", StringComparison.OrdinalIgnoreCase) || pv == "4") return 25;
        if (pv.StartsWith("30_", StringComparison.OrdinalIgnoreCase) || pv == "2") return 30;
        if (pv.StartsWith("40_", StringComparison.OrdinalIgnoreCase) || pv == "5") return 40;
        var m = Regex.Match(pv, @"(\d+)_Meters");
        if (m.Success) return int.Parse(m.Groups[1].Value);
        return 0;
    }

    static MobPercV1 LookupTemplatePerc(string cleanName, Dictionary<string, MobPercV1> tmplPerc) {
        if (tmplPerc == null || string.IsNullOrWhiteSpace(cleanName)) return null;
        string nk = NormPercKey(cleanName);
        MobPercV1 p;
        if (tmplPerc.TryGetValue(nk, out p)) return p;
        var toks = nk.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
        if (toks.Length >= 3) {
            if (tmplPerc.TryGetValue(toks[toks.Length - 2] + " " + toks[toks.Length - 1], out p)) return p;
            if (tmplPerc.TryGetValue(toks[0] + " " + toks[1], out p)) return p;
            if (tmplPerc.TryGetValue(toks[toks.Length - 1] + " " + toks[0], out p)) return p;
        }
        if (toks.Length >= 2) {
            if (tmplPerc.TryGetValue(toks[toks.Length - 1] + " " + toks[0], out p)) return p;
            if (tmplPerc.TryGetValue(toks[toks.Length - 1], out p)) return p;
            if (tmplPerc.TryGetValue(toks[0], out p)) return p;
        }
        return null;
    }

    // Fast pure-C# scanner (~2.5s) indexing all 0x79 monster templates in client_gamelogic.dat for baseline AI perception/aggro properties.
    struct MiniEnt79 { public uint Did, Size, DiskSize; public ulong Off; }
    static Dictionary<uint, MiniEnt79> OpenMiniDat(string path, out uint bs, out ulong fsz) {
        var map = new Dictionary<uint, MiniEnt79>(4096);
        using (var fs = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            byte[] h = new byte[512]; fs.Read(h, 0, 512);
            bs = BitConverter.ToUInt32(h, 0x144); fsz = (ulong)fs.Length;
            WalkMiniDat(fs, BitConverter.ToUInt32(h, 0x160), 0x99C, bs, fsz, new HashSet<ulong>(), map, 0);
        }
        return map;
    }
    static void WalkMiniDat(FileStream fs, ulong off, uint szHint, uint bs, ulong fsz, HashSet<ulong> vis, Dictionary<uint, MiniEnt79> map, int depth) {
        if (off == 0 || off >= fsz || !vis.Add(off) || depth > 24) return;
        byte[] b = new byte[0x99C]; fs.Position = (long)off;
        byte[] bh = new byte[8]; if (fs.Read(bh, 0, 8) < 8) return;
        uint hu0 = BitConverter.ToUInt32(bh, 0), hnx = BitConverter.ToUInt32(bh, 4);
        if (hnx == 0 && hu0 == 0) { if (fs.Read(b, 8, 0x994) < 0x1F8) return; }
        else if (hnx == 0 && hu0 > 0 && hu0 < 64 && szHint >= 8 + hu0 * 8) {
            int fp = (int)(szHint - 8 - hu0 * 8), tc = Math.Min(fp, 0x994);
            if (tc > 0) fs.Read(b, 8, tc);
            byte[] et = new byte[hu0 * 8]; fs.Position = (long)(off + szHint - hu0 * 8); fs.Read(et, 0, et.Length);
            int pos = 8 + tc;
            for (int e = 0; e < (int)hu0 && pos < 0x99C; e++) {
                uint esz = BitConverter.ToUInt32(et, e * 8), eoff = BitConverter.ToUInt32(et, e * 8 + 4);
                int need = Math.Min((int)esz, 0x99C - pos);
                if (need > 0 && eoff < fsz) { fs.Position = eoff; fs.Read(b, pos, need); pos += need; }
            }
        } else {
            var hops = new List<Tuple<ulong, uint>> { Tuple.Create(off, hu0) };
            ulong cur = hnx; int g = 0;
            while (cur != 0 && cur < fsz && g++ < 64) {
                fs.Position = (long)cur; if (fs.Read(bh, 0, 8) < 8) break;
                hops.Add(Tuple.Create(cur, BitConverter.ToUInt32(bh, 0))); cur = BitConverter.ToUInt32(bh, 4);
            }
            if (hops.Count < 2 || hops[hops.Count - 1].Item2 != 0) return;
            int tailLen = (int)((szHint > 8 ? szHint : bs) - 8), nonHead = tailLen;
            for (int i = 1; i < hops.Count - 1; i++) nonHead += (int)hops[i - 1].Item2 - 8;
            int headLen = 0x994 - nonHead; if (tailLen <= 0 || headLen <= 0 || headLen > 0x994) return;
            int pos = 8;
            for (int i = hops.Count - 1; i >= 0; i--) {
                int len = (i == hops.Count - 1) ? headLen : (i == 0 ? tailLen : (int)hops[i - 1].Item2 - 8);
                if (len <= 0 || pos + len > b.Length) return;
                fs.Position = (long)hops[i].Item1 + 8; fs.Read(b, pos, len); pos += len;
            }
        }
        uint cnt = BitConverter.ToUInt32(b, 0x1F8); if (cnt > 62) return;
        for (int i = 0; i < (int)cnt; i++) {
            int o = 0x1FC + i * 32;
            var e = new MiniEnt79 { Did = BitConverter.ToUInt32(b, o + 4), Off = BitConverter.ToUInt32(b, o + 8), Size = BitConverter.ToUInt32(b, o + 12), DiskSize = BitConverter.ToUInt32(b, o + 24) };
            if (e.Did != 0 && e.Size > 0 && e.Size < 50000000) map[e.Did] = e;
        }
        if (BitConverter.ToUInt32(b, 0x00C) != 0) {
            for (int i = 0; i <= (int)cnt; i++) {
                uint cs = BitConverter.ToUInt32(b, 0x008 + i * 8), co = BitConverter.ToUInt32(b, 0x008 + i * 8 + 4);
                if (co != 0 && co < fsz) WalkMiniDat(fs, co, cs, bs, fsz, vis, map, depth + 1);
            }
        }
    }
    static byte[] ReadMiniDat(FileStream fs, MiniEnt79 e, uint bs, ulong fsz) {
        byte[] raw = new byte[e.Size]; fs.Position = (long)e.Off;
        byte[] bh = new byte[8]; fs.Read(bh, 0, 8);
        uint u0 = BitConverter.ToUInt32(bh, 0), nx = BitConverter.ToUInt32(bh, 4);
        if (nx == 0 && u0 == 0) fs.Read(raw, 0, (int)e.Size);
        else if (nx == 0 && u0 > 0) {
            long tblOff = (long)e.Off + (long)e.DiskSize - 8L * u0;
            int firstLen = (int)((long)e.DiskSize - 8L - 8L * u0), pos = 0;
            if (firstLen > 0) { int c = Math.Min(firstLen, raw.Length); fs.Read(raw, 0, c); pos += c; }
            byte[] tbl = new byte[u0 * 8]; fs.Position = tblOff; fs.Read(tbl, 0, tbl.Length);
            for (int k = 0; k < (int)u0 && pos < raw.Length; k++) {
                uint esz = BitConverter.ToUInt32(tbl, k * 8), eoff = BitConverter.ToUInt32(tbl, k * 8 + 4);
                fs.Position = eoff; int take = Math.Min((int)esz, raw.Length - pos); fs.Read(raw, pos, take); pos += take;
            }
        } else {
            var hops = new List<Tuple<ulong, uint>> { Tuple.Create(e.Off, u0) };
            ulong cur = nx; int g = 0;
            while (cur != 0 && cur < fsz && g++ < 512) {
                fs.Position = (long)cur; if (fs.Read(bh, 0, 8) < 8) break;
                hops.Add(Tuple.Create(cur, BitConverter.ToUInt32(bh, 0))); cur = BitConverter.ToUInt32(bh, 4);
            }
            if (hops.Count < 2 || hops[hops.Count - 1].Item2 != 0) return null;
            int tailLen = (int)((e.DiskSize > 8 ? e.DiskSize : bs) - 8); long nonHead = tailLen;
            for (int i = 1; i < hops.Count - 1; i++) nonHead += (long)hops[i - 1].Item2 - 8;
            long headLen = (long)e.Size - nonHead; if (tailLen <= 0 || headLen <= 0 || headLen > e.Size) return null;
            int pos = 0;
            for (int i = hops.Count - 1; i >= 0; i--) {
                int len = (i == hops.Count - 1) ? (int)headLen : (i == 0 ? tailLen : (int)(hops[i - 1].Item2 - 8));
                if (len <= 0 || pos + len > raw.Length) return null;
                fs.Position = (long)hops[i].Item1 + 8; fs.Read(raw, pos, len); pos += len;
            }
        }
        if (raw.Length >= 10 && raw[4] == 0x78 && (raw[5] == 0x9C || raw[5] == 0xDA || raw[5] == 0x01 || raw[5] == 0x5E)) {
            uint ul = BitConverter.ToUInt32(raw, 0);
            if (ul > 0 && ul < 64 * 1024 * 1024) {
                try {
                    using (var ms = new MemoryStream(raw, 6, raw.Length - 6))
                    using (var ds = new DeflateStream(ms, CompressionMode.Decompress))
                    using (var om = new MemoryStream((int)ul)) { ds.CopyTo(om); return om.ToArray(); }
                } catch { }
            }
        }
        return raw;
    }

    static Dictionary<uint, string> ParseLocTbl25(byte[] b) {
        var dict = new Dictionary<uint, string>();
        if (b == null || b.Length < 10) return dict;
        int q = 9;
        int b0 = b[q++];
        int cnt = ((b0 & 0x80) == 0) ? b0 : (((b0 & 0x40) == 0) ? (((b0 & 0x3F) << 8) | b[q++]) : (((b0 & 0x3F) << 24) | (b[q++] << 16) | (b[q + 1] << 8) | b[q]));
        if ((b0 & 0xC0) == 0xC0) q += 2;
        for (int i = 0; i < cnt && q + 12 <= b.Length; i++) {
            uint tok = BitConverter.ToUInt32(b, q); q += 8;
            int nPieces = BitConverter.ToInt32(b, q); q += 4;
            var sb = new StringBuilder();
            for (int k = 0; k < nPieces && q < b.Length; k++) {
                int lb0 = b[q++];
                int cl = ((lb0 & 0x80) == 0) ? lb0 : (((lb0 & 0x3F) << 8) | b[q++]);
                if (cl > 0 && q + cl * 2 <= b.Length) {
                    if (k == 0) sb.Append(Encoding.Unicode.GetString(b, q, cl * 2));
                    q += cl * 2;
                }
            }
            if (q + 4 > b.Length) break;
            int nVars = BitConverter.ToInt32(b, q); q += 4 + nVars * 4;
            if (q >= b.Length) break;
            byte hasNames = b[q++];
            if (hasNames != 0 && q + 4 <= b.Length) {
                int nn = BitConverter.ToInt32(b, q); q += 4;
                for (int n = 0; n < nn && q < b.Length; n++) {
                    int nb0 = b[q++];
                    int nl = ((nb0 & 0x80) == 0) ? nb0 : (((nb0 & 0x3F) << 8) | b[q++]);
                    q += nl * 2;
                }
            }
            string s = Regex.Replace(sb.ToString(), @"\[[^\]]+\]", "").Trim();
            if (s.Length >= 2 && !dict.ContainsKey(tok)) dict[tok] = s;
        }
        return dict;
    }

    public static Dictionary<string, MobPercV1> BuildTemplatePerceptionCache(string ddoDir) {
        var result = new Dictionary<string, MobPercV1>(StringComparer.OrdinalIgnoreCase);
        string glPath = Path.Combine(ddoDir, "client_gamelogic.dat");
        string locPath = Path.Combine(ddoDir, "client_local_English.dat");
        if (!File.Exists(glPath) || !File.Exists(locPath)) return result;

        uint glBs, locBs; ulong glSz, locSz;
        var glIdx = OpenMiniDat(glPath, out glBs, out glSz);
        var locIdx = OpenMiniDat(locPath, out locBs, out locSz);
        var locTables = new Dictionary<uint, Dictionary<uint, string>>();
        string[] seeArr = new[] { "", "Training", "All", "Med", "Low", "High" };
        string[] hearArr = new[] { "", "Training", "Med", "Low", "High", "All", "VHigh", "VLow" };
        int[] entArr = new[] { 0, 5, 30, 10, 25, 40, 20, 15, -1 };

        // Accumulate per normalized name (take median SeeVal/HearVal and strongest/modal traits)
        var accSeeVals = new Dictionary<string, List<int>>(StringComparer.OrdinalIgnoreCase);
        var accHearVals = new Dictionary<string, List<int>>(StringComparer.OrdinalIgnoreCase);
        var accSeeTier = new Dictionary<string, Dictionary<string, int>>(StringComparer.OrdinalIgnoreCase);
        var accHearTier = new Dictionary<string, Dictionary<string, int>>(StringComparer.OrdinalIgnoreCase);
        var accCounts = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        var accAv = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        var accTs = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        var accIn = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        var accTu = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        var accHd = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        var accEr = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        var accLd = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);

        using (var gFs = File.Open(glPath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var lFs = File.Open(locPath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            Func<byte[], string> getName = (byte[] bb) => {
                for (int p = 4; p + 22 <= bb.Length; p++) {
                    uint p1 = BitConverter.ToUInt32(bb, p);
                    if ((p1 == 0x1000048Du || p1 == 0x10001A56u || p1 == 0x0000011Cu) && BitConverter.ToUInt32(bb, p + 4) == p1) {
                        for (int s = 8; s <= 14 && p + s + 8 <= bb.Length; s++) {
                            if (bb[p + s + 7] == 0x25) {
                                uint tok = BitConverter.ToUInt32(bb, p + s);
                                uint d25 = BitConverter.ToUInt32(bb, p + s + 4);
                                Dictionary<uint, string> tbl;
                                if (!locTables.TryGetValue(d25, out tbl)) {
                                    MiniEnt79 le;
                                    tbl = locIdx.TryGetValue(d25, out le) ? ParseLocTbl25(ReadMiniDat(lFs, le, locBs, locSz)) : new Dictionary<uint, string>();
                                    locTables[d25] = tbl;
                                }
                                string nm;
                                if (tbl.TryGetValue(tok, out nm) && nm.Length >= 2) return nm;
                            }
                        }
                    }
                }
                return "";
            };

            foreach (var kv in glIdx) {
                if ((kv.Key >> 24) != 0x79) continue;
                var b = ReadMiniDat(gFs, kv.Value, glBs, glSz);
                if (b == null || b.Length < 40) continue;
                int se = 0, he = 0, sv = 0, hv = 0, er = 0, ld = 0;
                bool av = false, ts = false, ignN = false, tu = false, hd = false, hasSee = false;
                for (int i = 4; i + 12 <= b.Length; i++) {
                    uint p1 = BitConverter.ToUInt32(b, i);
                    if (BitConverter.ToUInt32(b, i + 4) != p1) continue;
                    if (p1 == 0x10000E29u) { se = BitConverter.ToInt32(b, i + 8); hasSee = true; }
                    else if (p1 == 0x1000131Au) { float f = BitConverter.ToSingle(b, i + 8); if (f > 0 && f < 500) sv = (int)Math.Round(f); }
                    else if (p1 == 0x100029CCu) { if (b[i + 8] != 0) av = true; }
                    else if (p1 == 0x10000E2Au) { he = BitConverter.ToInt32(b, i + 8); }
                    else if (p1 == 0x1000131Bu) { float f = BitConverter.ToSingle(b, i + 8); if (f > 0 && f < 500) hv = (int)Math.Round(f); }
                    else if (p1 == 0x10002A39u) { if (b[i + 8] != 0) ignN = true; }
                    else if (p1 == 0x100030BCu) { float f = BitConverter.ToSingle(b, i + 8); if (!float.IsNaN(f) && !float.IsInfinity(f)) ld = (f <= 0f || f >= 80f) ? -1 : (int)Math.Round(f); }
                    else if (p1 == 0x1000D07Au) { if (b[i + 8] != 0) ld = -1; }
                    else if (p1 == 0x10000881u) { int ev = BitConverter.ToInt32(b, i + 8); if (ev > 0 && ev < entArr.Length) er = entArr[ev]; }
                    else if (p1 == 0x10000E4Bu) { if (b[i + 8] != 0) tu = true; }
                    else if (p1 == 0x1000660Eu) { if (b[i + 8] != 0) hd = true; }
                    else if (p1 == 0x10002DFCu) { if (b[i + 8] != 0) ts = true; }
                    i += 7;
                }
                if (!hasSee) continue;
                string rawNm = getName(b);
                if (rawNm.Length < 2) continue;
                string nk = NormPercKey(rawNm);
                if (nk.Length < 2) continue;

                int c; accCounts.TryGetValue(nk, out c); accCounts[nk] = c + 1;
                if (sv > 0) { List<int> l; if (!accSeeVals.TryGetValue(nk, out l)) { l = new List<int>(); accSeeVals[nk] = l; } l.Add(sv); }
                if (hv > 0) { List<int> l; if (!accHearVals.TryGetValue(nk, out l)) { l = new List<int>(); accHearVals[nk] = l; } l.Add(hv); }
                if (se > 0 && se < seeArr.Length && seeArr[se].Length > 0) {
                    Dictionary<string, int> d; if (!accSeeTier.TryGetValue(nk, out d)) { d = new Dictionary<string, int>(); accSeeTier[nk] = d; }
                    int tc; d.TryGetValue(seeArr[se], out tc); d[seeArr[se]] = tc + 1;
                }
                if (he > 0 && he < hearArr.Length && hearArr[he].Length > 0) {
                    Dictionary<string, int> d; if (!accHearTier.TryGetValue(nk, out d)) { d = new Dictionary<string, int>(); accHearTier[nk] = d; }
                    int tc; d.TryGetValue(hearArr[he], out tc); d[hearArr[he]] = tc + 1;
                }
                if (av) { int x; accAv.TryGetValue(nk, out x); accAv[nk] = x + 1; }
                if (ts) { int x; accTs.TryGetValue(nk, out x); accTs[nk] = x + 1; }
                if (ignN) { int x; accIn.TryGetValue(nk, out x); accIn[nk] = x + 1; }
                if (tu) { int x; accTu.TryGetValue(nk, out x); accTu[nk] = x + 1; }
                if (hd) { int x; accHd.TryGetValue(nk, out x); accHd[nk] = x + 1; }
                if (er != 0 && !accEr.ContainsKey(nk)) accEr[nk] = er;
                if (ld != 0 && !accLd.ContainsKey(nk)) accLd[nk] = ld;
            }
        }

        foreach (var kv in accCounts) {
            string nk = kv.Key; int n = kv.Value;
            var mp = new MobPercV1();
            Dictionary<string, int> stD;
            if (accSeeTier.TryGetValue(nk, out stD) && stD.Count > 0) mp.SeeTier = stD.OrderByDescending(x => x.Value).First().Key;
            Dictionary<string, int> htD;
            if (accHearTier.TryGetValue(nk, out htD) && htD.Count > 0) mp.HearTier = htD.OrderByDescending(x => x.Value).First().Key;
            List<int> svL;
            if (accSeeVals.TryGetValue(nk, out svL) && svL.Count > 0) { svL.Sort(); mp.SeeVal = svL[svL.Count / 2]; }
            List<int> hvL;
            if (accHearVals.TryGetValue(nk, out hvL) && hvL.Count > 0) { hvL.Sort(); mp.HearVal = hvL[hvL.Count / 2]; }
            int cntHit;
            if (accAv.TryGetValue(nk, out cntHit) && cntHit * 2 >= n) mp.AllAround = true;
            if (accTs.TryGetValue(nk, out cntHit) && cntHit * 2 >= n) mp.TrueSeeing = true;
            if (accIn.TryGetValue(nk, out cntHit) && cntHit * 2 >= n) mp.IgnoresNoise = true;
            if (accTu.TryGetValue(nk, out cntHit) && cntHit * 2 >= n) mp.IsTurret = true;
            if (accHd.TryGetValue(nk, out cntHit) && cntHit * 2 >= n) mp.HideOnDetect = true;
            if (accEr.TryGetValue(nk, out cntHit)) mp.EntranceRangeM = cntHit;
            if (accLd.TryGetValue(nk, out cntHit)) mp.LeashM = cntHit;
            result[nk] = mp;
        }
        return result;
    }

    public static BlockExtractV2 ExtractBlock(byte[] blk, int reg, int bx, int by,
        SkipBagDel skipBagFn, DecodeBagDel decodeBagFn, FileStream locFs,
        Func<uint, string[]> readDid70Fn,
        double[] pinX, double[] pinY, double[] pinZ, string[] pinLbl,
        Dictionary<uint, List<string>> did70Cache,
        Dictionary<string, string> monCache,
        Dictionary<string, MobPercV1> tmplPerc = null)
    {
        var res = new BlockExtractV2();
        if (blk == null || blk.Length < 64) return res;
        res.Bx = bx; res.By = by;
        res.BlockDid = 0x80200000u | (((uint)reg & 0xFu) << 16) | (((uint)bx & 0xFFu) << 8) | ((uint)by & 0xFFu);

        // 0. Parse Header BlockLinks Table (ver==3 && blk[12]==1 -> count x 24B cross-landblock seam links!)
        if (blk.Length >= 40 && BitConverter.ToUInt32(blk, 4) == 3u && blk[12] == 1) {
            int blCnt = blk[13];
            if (blCnt > 0 && blCnt <= 250 && (14 + blCnt * 24) <= blk.Length) {
                uint f0 = BitConverter.ToUInt32(blk, 18), t0 = BitConverter.ToUInt32(blk, 22);
                if (f0 == res.BlockDid || t0 == res.BlockDid) {
                    for (int bi = 0; bi < blCnt; bi++) {
                        int bo = 14 + bi * 24;
                        uint fb = BitConverter.ToUInt32(blk, bo + 4);
                        uint tb = BitConverter.ToUInt32(blk, bo + 8);
                        uint lt = BitConverter.ToUInt32(blk, bo + 12);
                        uint eLow = BitConverter.ToUInt32(blk, bo + 16);
                        uint eHi = BitConverter.ToUInt32(blk, bo + 20);
                        uint eType = eHi >> 24;
                        if ((eType == 1u || eType == 4u) && eLow > 0 && eLow <= 0x100000) {
                            res.HeaderBlockLinks.Add(new HeaderBlockLinkV2 {
                                FromBlock = fb, ToBlock = tb, LinkType = lt,
                                EntityKey = ((ulong)eType << 32) | eLow
                            });
                        }
                    }
                }
            }
        }

        uint sig24 = (((uint)reg & 0xFu) << 20) | (((uint)bx & 0xFFu) << 12) | (((uint)by & 0xFFu) << 4);
        uint hi01 = 0x01000000u | sig24;
        uint hi04 = 0x04000000u | sig24;

        // Collect BOTH Modern (0x040FFFF0) AND Classic (0x04000000) Section-2 links!
        // IMPORTANT: BOTH formats store the ASCII link name BEFORE the marker (preceding [u32 linkIdx][marker][sI][sH][dI][dH][u32 linkType])!
        var allLinkRecs = new List<Tuple<int, bool, uint, uint, uint, uint, uint>>(); // (markerPos, isClassic, sI, sH, dI, dH, linkType)
        int firstAnyLink = -1, lastAnyLink = -1;

        for (int i = 4; i <= blk.Length - 24; i++) {
            uint m = BitConverter.ToUInt32(blk, i);
            if (m == 0x040FFFF0u) {
                uint sI = BitConverter.ToUInt32(blk, i + 4), sH = BitConverter.ToUInt32(blk, i + 8);
                uint dI = BitConverter.ToUInt32(blk, i + 12), dH = BitConverter.ToUInt32(blk, i + 16);
                uint lt = (i + 24 <= blk.Length) ? BitConverter.ToUInt32(blk, i + 20) : 0u;
                if (firstAnyLink < 0) firstAnyLink = i;
                lastAnyLink = i + 24;
                allLinkRecs.Add(Tuple.Create(i, false, sI, sH, dI, dH, lt));
                i += 20;
            } else if (m == 0x04000000u && i + 24 <= blk.Length) {
                uint linkIdx = BitConverter.ToUInt32(blk, i - 4);
                if (linkIdx == 0 || linkIdx > 100000) continue;
                uint sH = BitConverter.ToUInt32(blk, i + 8);
                uint dH = BitConverter.ToUInt32(blk, i + 16);
                if ((sH == hi01 || sH == hi04) && (dH == hi01 || dH == hi04)) {
                    uint sI = BitConverter.ToUInt32(blk, i + 4);
                    uint dI = BitConverter.ToUInt32(blk, i + 12);
                    if (sI == 0 || sI > 0x100000 || dI == 0 || dI > 0x100000) continue;
                    uint lt = BitConverter.ToUInt32(blk, i + 20);
                    if (firstAnyLink < 0) firstAnyLink = i;
                    lastAnyLink = i + 24;
                    allLinkRecs.Add(Tuple.Create(i, true, sI, sH, dI, dH, lt));
                    res.ClassicLinkCount++;
                    i += 23;
                }
            }
        }
        res.RawLinkCount = allLinkRecs.Count;
        int sec1End = (firstAnyLink > 0) ? Math.Max(0, firstAnyLink - 24) : blk.Length;
        int sec3Start = (lastAnyLink > 0) ? lastAnyLink : blk.Length;

        // 1. Parse Section 1 (0x01 exact static entities + exact 0x04 PatrolPoint/BossSpawnPoint/dw_patrol/GoBack waypoints!)
        var ent01Map = new Dictionary<uint, Static01EntV2>();
        for (int p = 4; p <= sec1End - 24; p++) {
            uint hv = BitConverter.ToUInt32(blk, p);
            if (hv == hi04) {
                uint inst04 = BitConverter.ToUInt32(blk, p - 4);
                uint n4b = BitConverter.ToUInt32(blk, p + 4);
                bool isSpecial04 = (n4b == 0x47000311u || n4b == 0x470030D2u || n4b == 0x470035F1u || n4b == 0x47002E59u);
                if (inst04 > 0 && inst04 <= 0x100000 && isSpecial04) {
                    float px = BitConverter.ToSingle(blk, p + 8), py = BitConverter.ToSingle(blk, p + 12), pz = BitConverter.ToSingle(blk, p + 16);
                    if (!float.IsNaN(px) && Math.Abs(px) <= 8000 && Math.Abs(py) <= 8000 && Math.Abs(pz) <= 8000) {
                        ulong k4p = (4UL << 32) | inst04;
                        if (!res.NodePos.ContainsKey(k4p)) {
                            res.NodePos[k4p] = new PosAnchorV2 { X = px, Y = py, Z = pz, Precision = "exact" };
                            res.Sec1Patrol04Count++;
                        }
                    }
                }
                continue;
            }
            if (hv == hi01) {
                uint inst = BitConverter.ToUInt32(blk, p - 4);
                if (inst == 0 || inst > 0x100000 || ent01Map.ContainsKey(inst)) continue;
                uint n4 = BitConverter.ToUInt32(blk, p + 4);
                bool is47 = ((n4 >> 24) == 0x47u);
                float x = BitConverter.ToSingle(blk, is47 ? p + 8 : p + 4);
                float y = BitConverter.ToSingle(blk, is47 ? p + 12 : p + 8);
                float z = BitConverter.ToSingle(blk, is47 ? p + 16 : p + 12);
                if (float.IsNaN(x) || Math.Abs(x) > 8000 || Math.Abs(y) > 8000 || Math.Abs(z) > 8000) continue;
                string ename = "";
                int lim = Math.Min(sec1End, p + 260);
                int st = p + 20;
                if (lim > st + 8) {
                    var m = Regex.Match(Encoding.ASCII.GetString(blk, st, lim - st), @"[A-Za-z0-9_]+\.entity");
                    if (m.Success) ename = m.Value;
                }
                string elo = ename.ToLowerInvariant();
                string role = "other";
                if ((is47 && (n4 == 0x47000311u || n4 == 0x470030D2u || n4 == 0x470035F1u || n4 == 0x47002E59u)) || elo.Contains("patrol") || elo.Contains("bossspawnpoint")) role = "patrol";
                else if ((is47 && n4 == 0x4700004Du) || elo.Contains("levermaster")) role = "levermaster";
                else if (Regex.IsMatch(elo, @"(?:^|_)(?:int_)?(?:lever|valve|switch|button|wheel|crank|pulley|rune|pedestal)(?:_|\.)")) role = "lever";
                else if ((elo.Contains("door") || elo.Contains("gate") || elo.Contains("portcullis")) && !elo.Contains("frame") && !elo.Contains("jamb") && !elo.Contains("trim")) role = "door";
                else if (elo.Contains("trigger")) role = "trigger";
                else if (elo.Contains("trap") || elo.Contains("trp_")) role = "trap";
                else if (elo.Contains("chest") || elo.Contains("coffer")) role = "chest";
                else if (elo.Contains("shrine") || elo.Contains("restpoint")) role = "shrine";
                else if (elo.StartsWith("npc_")) role = "npc";

                bool isPatStart = false;
                if (role == "patrol" && p >= 24) {
                    int ps0 = Math.Max(0, p - 64);
                    string preTag = Encoding.ASCII.GetString(blk, ps0, (p - 4) - ps0);
                    if (preTag.IndexOf("_start", StringComparison.OrdinalIgnoreCase) >= 0) isPatStart = true;
                }

                var e = new Static01EntV2 { Inst = inst, X = x, Y = y, Z = z, Did47 = is47 ? n4 : 0u, EName = ename, LinkLabel = "", Role = role, IsPatrolStart = isPatStart };
                ent01Map[inst] = e;
                res.Entities01.Add(e);
                res.NodePos[(1UL << 32) | inst] = new PosAnchorV2 { X = x, Y = y, Z = z, Precision = "exact" };
            }
        }

        // 2. Full Section-3 Tail Property Bag Decode (AI_BehaviorStateOnStartup, Combat Flags, MapNote_StringInfo, Direct 0x70 Generator DIDs, Dungeon Alert Overrides, & Behavior True Seeing!)
        var atkTrue = new HashSet<ulong>();
        var atkFalse = new HashSet<ulong>();
        var notTargetable = new HashSet<ulong>();
        var attacksMonsters = new HashSet<ulong>();
        var hasTownie = new HashSet<ulong>();
        var aiStartMonster = new HashSet<ulong>();
        var aiStartNpc = new HashSet<ulong>();
        var aiStartFriendly = new HashSet<ulong>();
        var turretNodes = new HashSet<ulong>();
        var asleepNodes = new HashSet<ulong>();
        var packLinkNodes = new HashSet<ulong>();
        var manualAmbushNodes = new HashSet<ulong>();
        var longLeashNodes = new HashSet<ulong>();
        var noReaperNodes = new HashSet<ulong>();
        var sec3MobCand04 = new HashSet<uint>();
        var sec3MobCand01 = new HashSet<uint>();
        var sec3Patrol04 = new HashSet<uint>();
        var sec3NonMob04 = new HashSet<uint>();
        var sec3NonMob01 = new HashSet<uint>();
        var mapNote04 = new Dictionary<ulong, string>();
        var tpDest01 = new Dictionary<string, List<uint>>(StringComparer.OrdinalIgnoreCase);
        var tpDest04 = new Dictionary<ulong, string>();
        var genDirectDids04 = new Dictionary<uint, List<uint>>();
        var encMap04 = new Dictionary<uint, string>();
        var sec3BossNodes = new HashSet<ulong>();
        var sec3IsGen04 = new HashSet<uint>();
        var waveGens04 = new HashSet<uint>();
        var autoScale04 = new HashSet<uint>();
        var excludeConquest04 = new HashSet<uint>();
        var sec3EpicGen04 = new HashSet<uint>();
        var sec3HeroicGen04 = new HashSet<uint>();
        var sec3HardGen04 = new HashSet<uint>();
        var sec3EliteGen04 = new HashSet<uint>();
        var contentPhaseNodes = new Dictionary<ulong, string>();
        var hiddenOrUnusableActivators = new HashSet<ulong>();
        var sec3Perc = new Dictionary<ulong, MobPercV1>();
        Func<ulong, MobPercV1> getSec3Perc = (k) => {
            MobPercV1 p;
            if (!sec3Perc.TryGetValue(k, out p)) { p = new MobPercV1(); sec3Perc[k] = p; }
            return p;
        };

        if (sec3Start < blk.Length - 12 && skipBagFn != null && decodeBagFn != null) {
            int q = sec3Start;
            while (q <= blk.Length - 12) {
                uint h = BitConverter.ToUInt32(blk, q);
                if (h == hi01 || h == hi04) {
                    uint inst = BitConverter.ToUInt32(blk, q - 4);
                    if (inst > 0 && inst <= 0x100000) {
                        int bagStart = q + 4;
                        int bagEnd = bagStart;
                        if (bagStart < blk.Length && skipBagFn(blk, ref bagEnd, 0) && bagEnd > bagStart + 2) {
                            ulong key = ((ulong)(h >> 24) << 32) | inst;
                            var props = decodeBagFn(blk, bagStart, locFs);
                            bool bagHasPatrolTrue = false;
                            bool bagHasMonsterLink = false;
                            bool bagHasDetectBark = false;
                            bool gInactNormal = false, gInactHard = false, gInactElite = false, gInactEpic = false;
                            foreach (var pr in props) {
                                string pk = pr.Key, pv = pr.Value;
                                if (pk == "NPC_AttackPlayers") {
                                    if (pv.Equals("true", StringComparison.OrdinalIgnoreCase)) atkTrue.Add(key);
                                    else if (pv.Equals("false", StringComparison.OrdinalIgnoreCase)) atkFalse.Add(key);
                                } else if (pk == "NPC_IsPotentialPlayerTarget" && pv.Equals("false", StringComparison.OrdinalIgnoreCase)) {
                                    notTargetable.Add(key);
                                } else if (pk == "NPC_AttackMonsters" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                    attacksMonsters.Add(key);
                                } else if (pk == "Townie.Anim@NPC.m_eEmote") {
                                    if (!string.IsNullOrEmpty(pv) && !pv.StartsWith("Invalid", StringComparison.OrdinalIgnoreCase) && pv != "0") hasTownie.Add(key);
                                } else if (h == hi04) {
                                    if (pk == "AI_BehaviorStateOnStartup") {
                                        if (pv.StartsWith("Monster", StringComparison.OrdinalIgnoreCase) || pv == "2") { aiStartMonster.Add(key); sec3MobCand04.Add(inst); }
                                        else if (pv.StartsWith("NPC", StringComparison.OrdinalIgnoreCase) || pv == "5" || pv == "6") aiStartNpc.Add(key);
                                        else if (pv.StartsWith("Defender", StringComparison.OrdinalIgnoreCase) || pv.StartsWith("Neutral", StringComparison.OrdinalIgnoreCase) || pv == "1" || pv == "3" || pv == "8") aiStartFriendly.Add(key);
                                    } else if (pk == "AI_TurretAttacker" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        turretNodes.Add(key); sec3MobCand04.Add(inst); getSec3Perc(key).IsTurret = true;
                                    } else if (pk == "BehaviorState_Asleep" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        asleepNodes.Add(key); sec3MobCand04.Add(inst); getSec3Perc(key).IsAsleep = true;
                                    } else if (pk == "AI_Entrance_TriggerFriendsToEnter" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        packLinkNodes.Add(key); sec3MobCand04.Add(inst); getSec3Perc(key).TriggerFriends = true;
                                    } else if (pk == "AI_EntranceRange" && !pv.StartsWith("Invalid", StringComparison.OrdinalIgnoreCase) && pv != "0") {
                                        sec3MobCand04.Add(inst);
                                        int erm = ParseEntranceRangeM(pv);
                                        if (erm != 0) getSec3Perc(key).EntranceRangeM = erm;
                                        if (erm == -1) manualAmbushNodes.Add(key);
                                    } else if (pk == "AI_EntranceType" && !pv.StartsWith("Invalid", StringComparison.OrdinalIgnoreCase) && pv != "0") {
                                        sec3MobCand04.Add(inst);
                                    } else if (pk == "AI.Behavior@NPC::m_fLeashDistance") {
                                        sec3MobCand04.Add(inst);
                                        double ld;
                                        if (double.TryParse(pv, NumberStyles.Float, CultureInfo.InvariantCulture, out ld)) {
                                            if (ld <= 0.0 || ld >= 80.0) { longLeashNodes.Add(key); getSec3Perc(key).LeashM = -1; }
                                            else getSec3Perc(key).LeashM = (int)Math.Round(ld);
                                        }
                                    } else if (pk == "AI.Behavior@NPC::IgnoreAreaLeashDistance" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        longLeashNodes.Add(key); sec3MobCand04.Add(inst); getSec3Perc(key).LeashM = -1;
                                    } else if (pk == "AI_HideOnEnemyDetect" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        sec3MobCand04.Add(inst); getSec3Perc(key).HideOnDetect = true;
                                    } else if (pk == "NPC_NoReaperSummons" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        noReaperNodes.Add(key); sec3MobCand04.Add(inst);
                                    } else if (pk == "AI.Detection@NPC.m_bIgnoresNoiseEvents" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        sec3MobCand04.Add(inst); getSec3Perc(key).IgnoresNoise = true;
                                    } else if (pk == "AI.Combat@NPC.m_bUseWideDetect" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        sec3MobCand04.Add(inst); getSec3Perc(key).WideDetect = true;
                                    } else if (pk == "AI.Combat@NPC.m_bUseDeepDetect" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        sec3MobCand04.Add(inst); getSec3Perc(key).DeepDetect = true;
                                    } else if (pk == "AI_SeeingAbility" && !pv.StartsWith("Invalid", StringComparison.OrdinalIgnoreCase) && pv != "0") {
                                        sec3MobCand04.Add(inst);
                                        string st = ParseSeeTier(pv); if (st.Length > 0) getSec3Perc(key).SeeTier = st;
                                    } else if (pk == "AI_SeeingAbility_Value") {
                                        double sv; if (double.TryParse(pv, NumberStyles.Float, CultureInfo.InvariantCulture, out sv) && sv > 0 && sv < 500) getSec3Perc(key).SeeVal = (int)Math.Round(sv);
                                    } else if (pk == "AI_SeeingAbility_AllAroundVision" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        sec3MobCand04.Add(inst); getSec3Perc(key).AllAround = true;
                                    } else if (pk == "AI_HearingAbility" && !pv.StartsWith("Invalid", StringComparison.OrdinalIgnoreCase) && pv != "0") {
                                        string ht = ParseHearTier(pv); if (ht.Length > 0) getSec3Perc(key).HearTier = ht;
                                    } else if (pk == "AI_HearingAbility_Value") {
                                        double hv; if (double.TryParse(pv, NumberStyles.Float, CultureInfo.InvariantCulture, out hv) && hv > 0 && hv < 500) getSec3Perc(key).HearVal = (int)Math.Round(hv);
                                    } else if (pk == "Combat_HasTrueSeeing" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        getSec3Perc(key).TrueSeeing = true;
                                    } else if (pk == "AI_KeyObject_OnDetectPlayer" && !pv.StartsWith("Invalid", StringComparison.OrdinalIgnoreCase) && pv != "0") {
                                        sec3MobCand04.Add(inst);
                                    } else if (pk == "AI_ContentPhase" && pv != "0") {
                                        // Preserved for story/multi-location NPC placement tracking (Ep 4: dialogue phase selector, not a standalone combat flag!)
                                        contentPhaseNodes[key] = pv;
                                    } else if (pk == "AI_Movement_IdleWander" && pv.Equals("false", StringComparison.OrdinalIgnoreCase)) {
                                        sec3MobCand04.Add(inst);
                                    } else if (pk == "Render_LODClass" && pv.IndexOf("Farview", StringComparison.OrdinalIgnoreCase) >= 0) {
                                        sec3BossNodes.Add(key);
                                    } else if ((pk == "Teleport_Destination" || pk == "Teleport_ExitPosition") && !string.IsNullOrWhiteSpace(pv)) {
                                        string tnorm = pv.Trim().Trim('"').Trim();
                                        if (tnorm.Length >= 3) tpDest04[key] = tnorm;
                                    } else if (pk == "Patrol_AI_Patrol" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        bagHasPatrolTrue = true;
                                    } else if (pk == "Entity_InstanceScriptTable" && pv.IndexOf("MonsterLinkStart", StringComparison.OrdinalIgnoreCase) >= 0) {
                                        bagHasMonsterLink = true;
                                    } else if ((pk == "ActionDialog.OnDetect.i_StringList" || pk == "ActionDialog.OnDeath.i_StringList" ||
                                                pk == "ActionDialog.OnMediumHealth.i_StringList" || pk == "ActionDialog.OnLowHealth.i_StringList" ||
                                                pk == "ActionDialog.OnHighHealth.i_StringList" || pk == "ActionDialog.OnAnyPlayerDeath.i_StringList" ||
                                                pk == "ActionDialog.OnMyTargetPlayerDeath.i_StringList" || pk == "ActionDialog.OnAggroAgainstDefenders.i_StringList" ||
                                                pk == "ActionDialog.OnEntrance.i_StringList") && pv.IndexOf("ActionDialog.i_String=", StringComparison.OrdinalIgnoreCase) >= 0) {
                                        bagHasDetectBark = true;
                                    } else if ((pk == "Music_IsBossMob" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) || (pk == "Monster_Unique_Type" && pv.IndexOf("Boss", StringComparison.OrdinalIgnoreCase) >= 0)) {
                                        sec3BossNodes.Add(key); sec3MobCand04.Add(inst);
                                    } else if (pk == "MapNote_StringInfo" && !string.IsNullOrEmpty(pv)) {
                                        string nlbl = NormPinName(pv);
                                        if (nlbl.Length >= 2) mapNote04[key] = nlbl;
                                    } else if (pk == "EncounterEntityMap_Output_EncounterID" && !string.IsNullOrEmpty(pv)) {
                                        encMap04[inst] = pv;
                                    } else if (pk == "Generator_Waves" || pk.StartsWith("Generator_Waves_", StringComparison.OrdinalIgnoreCase) ||
                                               pk == "Generator_Wave_Entity" || pk == "Generator_Wave_List" ||
                                               pk == "Generator_ProfileDID" || pk == "Generator_Entity_Profile" ||
                                               pk == "Generator_Entity_Settings" || pk == "Profile_Entity_Current" ||
                                               pk.StartsWith("Generator_Default_Profile", StringComparison.OrdinalIgnoreCase)) {
                                        if (pk.StartsWith("Generator_Wave", StringComparison.OrdinalIgnoreCase)) { waveGens04.Add(inst); sec3IsGen04.Add(inst); }
                                        else if (pk.StartsWith("Generator_Default_Profile", StringComparison.OrdinalIgnoreCase) || pk == "Generator_ProfileDID") sec3IsGen04.Add(inst);
                                        foreach (Match dm in RxDid70.Matches(pv)) {
                                            uint d70 = Convert.ToUInt32(dm.Value.Substring(2), 16);
                                            List<uint> dl;
                                            if (!genDirectDids04.TryGetValue(inst, out dl)) { dl = new List<uint>(); genDirectDids04[inst] = dl; }
                                            if (!dl.Contains(d70) && dl.Count < 8) dl.Add(d70);
                                        }
                                    } else if (pk == "Generator_IsWaveGenerator" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        waveGens04.Add(inst); sec3IsGen04.Add(inst);
                                    } else if ((pk == "Generator_Random_AutoScaling" || pk == "Generator_Wave_AutoScaling") && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        autoScale04.Add(inst); sec3IsGen04.Add(inst);
                                    } else if (pk == "Generator_IsAGenerator" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        sec3IsGen04.Add(inst);
                                    } else if (pk == "Generator_ActiveInDungeonLayers") {
                                        sec3IsGen04.Add(inst);
                                    } else if ((pk == "Generator_ExcludeInCountForConquest" || pk == "Generator_DontIncludeInCount") && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        excludeConquest04.Add(inst);
                                    } else if (pk == "Generator_IsInactiveOnNormal" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        gInactNormal = true; sec3IsGen04.Add(inst);
                                    } else if (pk == "Generator_IsInactiveOnHard" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        gInactHard = true; sec3IsGen04.Add(inst);
                                    } else if (pk == "Generator_IsInactiveOnElite" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        gInactElite = true; sec3IsGen04.Add(inst);
                                    } else if (pk == "Generator_IsInactiveOnEpic" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        gInactEpic = true; sec3IsGen04.Add(inst);
                                    } else if (pk == "Dungeon_Alert_Threshold_1_Green") {
                                        int v; if (int.TryParse(pv, out v) && v > 0) res.DaGreen = v;
                                        sec3NonMob04.Add(inst);
                                    } else if (pk == "Dungeon_Alert_Threshold_2_Yellow") {
                                        int v; if (int.TryParse(pv, out v) && v > 0) res.DaYellow = v;
                                        sec3NonMob04.Add(inst);
                                    } else if (pk == "Dungeon_Alert_Threshold_3_Orange") {
                                        int v; if (int.TryParse(pv, out v) && v > 0) res.DaOrange = v;
                                        sec3NonMob04.Add(inst);
                                    } else if (pk == "Dungeon_Alert_Threshold_4_Red") {
                                        int v; if (int.TryParse(pv, out v) && v > 0) res.DaRed = v;
                                        sec3NonMob04.Add(inst);
                                    } else if (pk == "Dungeon_Alert_OnAggroChange" && pv == "0") {
                                        res.DaDisabled = true; sec3NonMob04.Add(inst);
                                    } else if (pk.IndexOf("NeverSelectable", StringComparison.OrdinalIgnoreCase) >= 0 && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        hiddenOrUnusableActivators.Add(key);
                                    } else if (pk == "Render_Draw" && pv.Equals("false", StringComparison.OrdinalIgnoreCase)) {
                                        hiddenOrUnusableActivators.Add(key);
                                    } else if (pk == "Usage_CanBeUsed" && pv.Equals("false", StringComparison.OrdinalIgnoreCase)) {
                                        hiddenOrUnusableActivators.Add(key);
                                        sec3NonMob04.Add(inst);
                                    } else if (pk == "Toggle_State" || pk == "Toggle_IsLocked" || pk == "Toggle_OneShot" || pk == "Usage_CanBeUsed" ||
                                               pk.StartsWith("Toggle.Creation@", StringComparison.OrdinalIgnoreCase) ||
                                               pk.StartsWith("Trap.", StringComparison.OrdinalIgnoreCase) ||
                                               pk.StartsWith("Trigger_", StringComparison.OrdinalIgnoreCase) ||
                                               pk.StartsWith("Portal_", StringComparison.OrdinalIgnoreCase) ||
                                               pk.StartsWith("Chest_", StringComparison.OrdinalIgnoreCase) ||
                                               pk.StartsWith("Shrine_", StringComparison.OrdinalIgnoreCase) ||
                                               pk == "Encounter_RespawnDelay" || pk == "Encounter_MaxNumInstances") {
                                        sec3NonMob04.Add(inst);
                                    }
                                } else if (h == hi01) {
                                    // Exact-coordinate 0x01 Section-3 Behavior True Seeing + Player Trigger tagging!
                                    if (pk == "Trigger_ValidObjectTypes" && pv.IndexOf("Player", StringComparison.OrdinalIgnoreCase) >= 0) {
                                        Static01EntV2 e1;
                                        if (ent01Map.TryGetValue(inst, out e1) && e1.Role == "other") e1.Role = "trigger";
                                        sec3NonMob01.Add(inst);
                                    } else if (pk == "AI_BehaviorStateOnStartup") {
                                        if (pv.StartsWith("Monster", StringComparison.OrdinalIgnoreCase) || pv == "2") { aiStartMonster.Add(key); sec3MobCand01.Add(inst); }
                                        else if (pv.StartsWith("NPC", StringComparison.OrdinalIgnoreCase) || pv == "5" || pv == "6") aiStartNpc.Add(key);
                                        else if (pv.StartsWith("Defender", StringComparison.OrdinalIgnoreCase) || pv.StartsWith("Neutral", StringComparison.OrdinalIgnoreCase) || pv == "1" || pv == "3" || pv == "8") aiStartFriendly.Add(key);
                                    } else if (pk == "AI_EntranceRange" && !pv.StartsWith("Invalid", StringComparison.OrdinalIgnoreCase) && pv != "0") {
                                        sec3MobCand01.Add(inst);
                                        int erm = ParseEntranceRangeM(pv);
                                        if (erm != 0) getSec3Perc(key).EntranceRangeM = erm;
                                        if (erm == -1) manualAmbushNodes.Add(key);
                                    } else if (pk == "AI_Entrance_TriggerFriendsToEnter" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        packLinkNodes.Add(key); sec3MobCand01.Add(inst); getSec3Perc(key).TriggerFriends = true;
                                    } else if (pk == "AI_TurretAttacker" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        turretNodes.Add(key); sec3MobCand01.Add(inst); getSec3Perc(key).IsTurret = true;
                                    } else if (pk == "BehaviorState_Asleep" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        asleepNodes.Add(key); sec3MobCand01.Add(inst); getSec3Perc(key).IsAsleep = true;
                                    } else if (pk == "AI_SeeingAbility" && !pv.StartsWith("Invalid", StringComparison.OrdinalIgnoreCase) && pv != "0") {
                                        string st = ParseSeeTier(pv); if (st.Length > 0) getSec3Perc(key).SeeTier = st;
                                    } else if (pk == "AI_SeeingAbility_Value") {
                                        double sv; if (double.TryParse(pv, NumberStyles.Float, CultureInfo.InvariantCulture, out sv) && sv > 0 && sv < 500) getSec3Perc(key).SeeVal = (int)Math.Round(sv);
                                    } else if (pk == "AI_SeeingAbility_AllAroundVision" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        getSec3Perc(key).AllAround = true;
                                    } else if (pk == "AI_HearingAbility" && !pv.StartsWith("Invalid", StringComparison.OrdinalIgnoreCase) && pv != "0") {
                                        string ht = ParseHearTier(pv); if (ht.Length > 0) getSec3Perc(key).HearTier = ht;
                                    } else if (pk == "AI_HearingAbility_Value") {
                                        double hv; if (double.TryParse(pv, NumberStyles.Float, CultureInfo.InvariantCulture, out hv) && hv > 0 && hv < 500) getSec3Perc(key).HearVal = (int)Math.Round(hv);
                                    } else if (pk == "AI.Detection@NPC.m_bIgnoresNoiseEvents" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        getSec3Perc(key).IgnoresNoise = true;
                                    } else if (pk == "AI.Combat@NPC.m_bUseWideDetect" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        getSec3Perc(key).WideDetect = true;
                                    } else if (pk == "AI.Combat@NPC.m_bUseDeepDetect" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        getSec3Perc(key).DeepDetect = true;
                                    } else if (pk == "AI.Behavior@NPC::m_fLeashDistance") {
                                        double ld;
                                        if (double.TryParse(pv, NumberStyles.Float, CultureInfo.InvariantCulture, out ld)) {
                                            if (ld <= 0.0 || ld >= 80.0) { longLeashNodes.Add(key); getSec3Perc(key).LeashM = -1; }
                                            else getSec3Perc(key).LeashM = (int)Math.Round(ld);
                                        }
                                    } else if (pk == "AI.Behavior@NPC::IgnoreAreaLeashDistance" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        longLeashNodes.Add(key); getSec3Perc(key).LeashM = -1;
                                    } else if (pk == "AI_HideOnEnemyDetect" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        getSec3Perc(key).HideOnDetect = true;
                                    } else if (pk == "Combat_HasTrueSeeing" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        getSec3Perc(key).TrueSeeing = true;
                                    } else if (pk == "Patrol_AI_Patrol" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        sec3MobCand01.Add(inst);
                                    } else if (pk == "NPC_NoReaperSummons" && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        noReaperNodes.Add(key); sec3MobCand01.Add(inst);
                                    } else if ((pk == "ActionDialog.OnDetect.i_StringList" || pk == "ActionDialog.OnDeath.i_StringList" ||
                                                pk == "ActionDialog.OnLowHealth.i_StringList" || pk == "ActionDialog.OnMediumHealth.i_StringList") && pv.IndexOf("ActionDialog.i_String=", StringComparison.OrdinalIgnoreCase) >= 0) {
                                        sec3MobCand01.Add(inst);
                                    } else if (pk == "Teleport_Destination" || pk == "Teleport_ExitPosition") {
                                        string tnorm = (pv ?? "").Trim().Trim('"').Trim();
                                        if (tnorm.Length >= 3 && ent01Map.ContainsKey(inst)) {
                                            List<uint> tl; if (!tpDest01.TryGetValue(tnorm, out tl)) { tl = new List<uint>(); tpDest01[tnorm] = tl; }
                                            if (!tl.Contains(inst)) tl.Add(inst);
                                        }
                                        sec3NonMob01.Add(inst);
                                    } else if (pk == "AI_ContentPhase" && pv != "0") {
                                        contentPhaseNodes[key] = pv;
                                    } else if (pk.IndexOf("NeverSelectable", StringComparison.OrdinalIgnoreCase) >= 0 && pv.Equals("true", StringComparison.OrdinalIgnoreCase)) {
                                        hiddenOrUnusableActivators.Add(key);
                                    } else if (pk == "Render_Draw" && pv.Equals("false", StringComparison.OrdinalIgnoreCase)) {
                                        hiddenOrUnusableActivators.Add(key);
                                    } else if (pk == "Usage_CanBeUsed" && pv.Equals("false", StringComparison.OrdinalIgnoreCase)) {
                                        hiddenOrUnusableActivators.Add(key);
                                        sec3NonMob01.Add(inst);
                                    } else if (pk == "Toggle_State" || pk == "Toggle_IsLocked" || pk == "Usage_CanBeUsed" ||
                                               pk.StartsWith("Trap.", StringComparison.OrdinalIgnoreCase) ||
                                               pk.StartsWith("Trigger_", StringComparison.OrdinalIgnoreCase) ||
                                               pk.StartsWith("Portal_", StringComparison.OrdinalIgnoreCase) ||
                                               pk.StartsWith("Teleport_", StringComparison.OrdinalIgnoreCase) ||
                                               pk.StartsWith("Patrol_Node_", StringComparison.OrdinalIgnoreCase)) {
                                        sec3NonMob01.Add(inst);
                                    }
                                }
                            }
                            if (h == hi04) {
                                if (bagHasPatrolTrue || bagHasDetectBark || bagHasMonsterLink) {
                                    if (bagHasPatrolTrue || bagHasMonsterLink) sec3Patrol04.Add(inst);
                                    sec3MobCand04.Add(inst);
                                }
                                if (gInactEpic && !gInactNormal) sec3HeroicGen04.Add(inst);
                                else if (gInactNormal && gInactHard && gInactElite && !gInactEpic) sec3EpicGen04.Add(inst);
                                else if (gInactNormal && gInactHard && !gInactElite) sec3EliteGen04.Add(inst);
                                else if (gInactNormal && !gInactHard) sec3HardGen04.Add(inst);
                            }
                            q = bagEnd + 4;
                            continue;
                        }
                    }
                }
                q++;
            }
        }

        // Cross-match Section-3 0x04 MapNote_StringInfo against 0x0E000006 world-map pins for brand-new exact 3D anchors!
        if (mapNote04.Count > 0 && pinLbl != null && pinLbl.Length > 0) {
            var pinByNorm = new Dictionary<string, List<int>>();
            for (int pi = 0; pi < pinLbl.Length; pi++) {
                string nl = NormPinName(pinLbl[pi]);
                if (nl.Length < 2) continue;
                List<int> pl; if (!pinByNorm.TryGetValue(nl, out pl)) { pl = new List<int>(); pinByNorm[nl] = pl; }
                pl.Add(pi);
            }
            foreach (var kv in mapNote04) {
                if (res.NodePos.ContainsKey(kv.Key)) continue;
                List<int> matches;
                if (pinByNorm.TryGetValue(kv.Value, out matches) && matches.Count == 1) {
                    int mi0 = matches[0];
                    res.NodePos[kv.Key] = new PosAnchorV2 { X = pinX[mi0], Y = pinY[mi0], Z = pinZ[mi0], Precision = "exact" };
                    res.MapNoteAnchorCount++;
                }
            }
        }

        // Cross-match Section-3 0x04 Teleport_Destination / Teleport_ExitPosition strings against exact-coord 0x01 markers!
        if (tpDest04.Count > 0 && tpDest01.Count > 0) {
            foreach (var kv in tpDest04) {
                if (res.NodePos.ContainsKey(kv.Key)) continue;
                List<uint> m01;
                if (tpDest01.TryGetValue(kv.Value, out m01) && m01.Count > 0 && m01.Count <= 3) {
                    var pts = m01.Where(id => ent01Map.ContainsKey(id)).Select(id => ent01Map[id]).ToList();
                    if (pts.Count > 0) {
                        res.NodePos[kv.Key] = new PosAnchorV2 {
                            X = pts.Average(e => (double)e.X),
                            Y = pts.Average(e => (double)e.Y),
                            Z = pts.Average(e => (double)e.Z),
                            Precision = "exact"
                        };
                        res.TeleportAnchorCount++;
                    }
                }
            }
        }

        // 3. Parse ALL Section-2 Links (Modern 0x040FFFF0 + Classic 0x04000000, Exact Receiver(sk) <- Sender(dk) polarity!)
        var adjAll = new Dictionary<ulong, List<ulong>>();
        var adj04 = new Dictionary<uint, List<uint>>();
        var all04Keys = new HashSet<uint>();
        var direct01 = new Dictionary<ulong, List<Tuple<uint, string>>>();
        var mnRawName = new Dictionary<uint, string>();
        var mnGen04 = new Dictionary<uint, uint>();
        var mnEpic04 = new HashSet<uint>(sec3EpicGen04);
        var mnHeroic04 = new HashSet<uint>(sec3HeroicGen04);
        var mnHard04 = new HashSet<uint>(sec3HardGen04);
        var mnElite04 = new HashSet<uint>(sec3EliteGen04);
        var doorSpawn04 = new HashSet<uint>();
        var genToMobs04 = new Dictionary<uint, HashSet<uint>>();
        var gen0BChildren = new Dictionary<uint, List<uint>>();
        var genLabels04 = new Dictionary<uint, string>();
        var classicGenChild04 = new Dictionary<uint, uint>();
        var nonMobNamed04 = new HashSet<uint>();
        var npcRawName = new Dictionary<ulong, string>();
        var npcToGens04 = new Dictionary<ulong, HashSet<uint>>();
        var bmTargets = new HashSet<ulong>();
        var onDeathNodes = new HashSet<ulong>();
        var genHasMn = new HashSet<uint>();

        // Gate wiring maps: SENDER -> RECEIVER (normalized from Turbine's Receiver=sk, Sender=dk!)
        var activatorToDoor = new Dictionary<ulong, HashSet<ulong>>();     // lever/switch -> door
        var activatorToLm = new Dictionary<ulong, HashSet<ulong>>();       // lever/switch -> LeverMaster
        var lmToDoor = new Dictionary<ulong, HashSet<ulong>>();            // LeverMaster -> door
        var encToDoor = new Dictionary<ulong, HashSet<ulong>>();           // generator/mob -> door
        var encToLm = new Dictionary<ulong, HashSet<ulong>>();             // generator/mob -> LeverMaster

        Action<Dictionary<ulong, HashSet<ulong>>, ulong, ulong> addDir = (map, fromK, toK) => {
            if (fromK == toK) return;
            HashSet<ulong> hs; if (!map.TryGetValue(fromK, out hs)) { hs = new HashSet<ulong>(); map[fromK] = hs; }
            hs.Add(toK);
        };

        Action<ulong, ulong> addAdj = (u, v) => {
            List<ulong> lu; if (!adjAll.TryGetValue(u, out lu)) { lu = new List<ulong>(); adjAll[u] = lu; } lu.Add(v);
            List<ulong> lv; if (!adjAll.TryGetValue(v, out lv)) { lv = new List<ulong>(); adjAll[v] = lv; } lv.Add(u);
            if ((u >> 32) == 4UL) all04Keys.Add((uint)u);
            if ((v >> 32) == 4UL) all04Keys.Add((uint)v);
            if ((u >> 32) == 4UL && (v >> 32) == 4UL) {
                uint ui = (uint)u, vi = (uint)v;
                List<uint> a1; if (!adj04.TryGetValue(ui, out a1)) { a1 = new List<uint>(); adj04[ui] = a1; } a1.Add(vi);
                List<uint> a2; if (!adj04.TryGetValue(vi, out a2)) { a2 = new List<uint>(); adj04[vi] = a2; } a2.Add(ui);
            }
        };

        Action<uint, uint, uint, uint, uint, string> processLink = (sI, sH, dI, dH, linkType, lName) => {
            uint sT = sH >> 24, dT = dH >> 24;
            // Cross-landblock half-null stub (e.g. Under the Big Top seam links: s=04xxxx -> d=00000000:0000 "Link [mn_...wc] to [Generator...]")
            if ((sT == 4 && dH == 0) || (dT == 4 && sH == 0)) {
                uint localInst = (sT == 4) ? sI : dI;
                if (localInst > 0 && localInst <= 0x100000) {
                    var ms = RxLink.Match(lName);
                    if (ms.Success) {
                        string la0 = ms.Groups[1].Value.Trim();
                        string lb0 = ms.Groups[2].Value.Trim();
                        bool isGenP = lb0.IndexOf("Generator", StringComparison.OrdinalIgnoreCase) >= 0;
                        if (la0.StartsWith("mn_", StringComparison.OrdinalIgnoreCase) || (isGenP && la0.Length >= 3 && !RxNonMobGenTarget.IsMatch(la0))) {
                            if (!mnRawName.ContainsKey(localInst)) {
                                mnRawName[localInst] = la0;
                                all04Keys.Add(localInst);
                                if (RxEpicGen.IsMatch(lb0) || RxEpicGen.IsMatch(la0)) mnEpic04.Add(localInst);
                                if (RxHeroicGen.IsMatch(lb0) || RxHeroicGen.IsMatch(la0)) mnHeroic04.Add(localInst);
                                if (RxHardGen.IsMatch(lb0)) mnHard04.Add(localInst);
                                if (RxEliteGen.IsMatch(lb0)) mnElite04.Add(localInst);
                                if (RxAutoScaleGen.IsMatch(lb0)) autoScale04.Add(localInst);
                                if (RxWaveGen.IsMatch(lb0)) waveGens04.Add(localInst);
                                res.CrossSeamStubs++;
                            }
                        }
                    }
                }
                return;
            }
            if ((sT != 1 && sT != 4) || (dT != 1 && dT != 4)) return;
            ulong sk = ((ulong)sT << 32) | sI; // Receiver / Parent
            ulong dk = ((ulong)dT << 32) | dI; // Sender / Child
            addAdj(sk, dk);
            if (linkType == 0x0Bu && sT == 4 && dT == 4) {
                if (!classicGenChild04.ContainsKey(dI)) classicGenChild04[dI] = sI;
                List<uint> g0b; if (!gen0BChildren.TryGetValue(sI, out g0b)) { g0b = new List<uint>(); gen0BChildren[sI] = g0b; }
                if (!g0b.Contains(dI)) g0b.Add(dI);
            }
            if (sT == 4 && !string.IsNullOrEmpty(lName) && lName.IndexOf("generator", StringComparison.OrdinalIgnoreCase) >= 0 && !RxLink.IsMatch(lName)) {
                if (!genLabels04.ContainsKey(sI)) genLabels04[sI] = lName;
            }

            if (sT == 1 && dT == 4 && ent01Map.ContainsKey(sI)) {
                List<Tuple<uint, string>> dl; if (!direct01.TryGetValue(dk, out dl)) { dl = new List<Tuple<uint, string>>(); direct01[dk] = dl; }
                dl.Add(Tuple.Create(sI, lName));
                if (lName.IndexOf("Patrol", StringComparison.OrdinalIgnoreCase) >= 0 && ent01Map[sI].Role == "other") ent01Map[sI].Role = "patrol";
                else if ((lName.IndexOf("Trigger", StringComparison.OrdinalIgnoreCase) >= 0 || lName.IndexOf("OnCollision", StringComparison.OrdinalIgnoreCase) >= 0) && ent01Map[sI].Role == "other") ent01Map[sI].Role = "trigger";
            } else if (dT == 1 && sT == 4 && ent01Map.ContainsKey(dI)) {
                List<Tuple<uint, string>> dl; if (!direct01.TryGetValue(sk, out dl)) { dl = new List<Tuple<uint, string>>(); direct01[sk] = dl; }
                dl.Add(Tuple.Create(dI, lName));
                if (lName.IndexOf("Patrol", StringComparison.OrdinalIgnoreCase) >= 0 && ent01Map[dI].Role == "other") ent01Map[dI].Role = "patrol";
                else if ((lName.IndexOf("Trigger", StringComparison.OrdinalIgnoreCase) >= 0 || lName.IndexOf("OnCollision", StringComparison.OrdinalIgnoreCase) >= 0) && ent01Map[dI].Role == "other") ent01Map[dI].Role = "trigger";
            }

            string lLo = lName.ToLowerInvariant();
            if (lLo.Contains("becomemonster")) { bmTargets.Add(sk); bmTargets.Add(dk); }
            if (lLo.Contains("sl_ondeath") || lLo.Contains("onlastentityunbound")) { onDeathNodes.Add(dk); onDeathNodes.Add(sk); }

            bool isEncTrigger = lLo.Contains("onlastentityunbound") || lLo.Contains("sl_ondeath");
            bool isPersistOpen = lLo.Contains("sl_toggle_persistantopen") || lLo.Contains("sl_toggle_persistentopen");
            bool isToggleDoor = lLo.Contains("sl_toggle_open") || lLo.Contains("sl_toggle_unlock") || lLo.Contains("sl_toggle_lock") || isPersistOpen;
            bool isLmSet = lLo.Contains("sl_levermaster_set_");
            bool isLmOut = lLo.Contains("levermaster_onopen") || lLo.Contains("sl_whilepoweredopen_");
            if (lLo.Contains("sl_toggle_onopen_activate") && sT == 4) {
                doorSpawn04.Add(sI);
            }
            if (RxDebugLever.IsMatch(lName)) {
                hiddenOrUnusableActivators.Add(dk);
                hiddenOrUnusableActivators.Add(sk);
            }

            if (isEncTrigger && isToggleDoor) {
                addDir(encToDoor, dk, sk);
                if (isPersistOpen) res.PersistOpenGateCount++;
            } else if (isEncTrigger && isLmSet) {
                addDir(encToLm, dk, sk);
            } else if (isLmOut && isToggleDoor) {
                addDir(lmToDoor, dk, sk);
                if (isPersistOpen) res.PersistOpenGateCount++;
            } else if ((lLo.Contains("sl_onactivate_") || lLo.Contains("sl_toggle_onopen_")) && isLmSet) {
                addDir(activatorToLm, dk, sk);
            } else if ((lLo.Contains("sl_onactivate_") || lLo.Contains("sl_toggle_onopen_")) && isToggleDoor) {
                addDir(activatorToDoor, dk, sk);
                if (isPersistOpen) res.PersistOpenGateCount++;
            }

            var m = RxLink.Match(lName);
            if (m.Success) {
                string la = m.Groups[1].Value.Trim();
                string lb = m.Groups[2].Value.Trim();
                if (!res.NodeNames.ContainsKey(dk)) res.NodeNames[dk] = la;   // child / spawned weenie
                if (!res.NodeNames.ContainsKey(sk)) res.NodeNames[sk] = lb;   // parent / generator
                if (dT == 1 && ent01Map.ContainsKey(dI) && string.IsNullOrEmpty(ent01Map[dI].LinkLabel)) ent01Map[dI].LinkLabel = la;
                if (sT == 1 && ent01Map.ContainsKey(sI) && string.IsNullOrEmpty(ent01Map[sI].LinkLabel)) ent01Map[sI].LinkLabel = lb;

                bool isGenParent = lb.IndexOf("Generator", StringComparison.OrdinalIgnoreCase) >= 0;
                bool isEpic = RxEpicGen.IsMatch(lb) || RxEpicGen.IsMatch(la);
                bool isHeroic = RxHeroicGen.IsMatch(lb) || RxHeroicGen.IsMatch(la);
                bool isHardG = isGenParent && RxHardGen.IsMatch(lb);
                bool isEliteG = isGenParent && RxEliteGen.IsMatch(lb);
                bool isAutoScG = isGenParent && RxAutoScaleGen.IsMatch(lb);
                bool isWaveG = isGenParent && RxWaveGen.IsMatch(lb);
                if (sT == 4 && isGenParent) {
                    if (!genLabels04.ContainsKey(sI)) genLabels04[sI] = lb;
                    if (isWaveG) waveGens04.Add(sI);
                    if (isAutoScG) autoScale04.Add(sI);
                    if (isEpic) mnEpic04.Add(sI);
                    if (isHeroic) mnHeroic04.Add(sI);
                    if (isHardG) mnHard04.Add(sI);
                    if (isEliteG) mnElite04.Add(sI);
                }
                if (dT == 4) {
                    if (isEpic) mnEpic04.Add(dI);
                    if (isHeroic) mnHeroic04.Add(dI);
                    if (isHardG) mnHard04.Add(dI);
                    if (isEliteG) mnElite04.Add(dI);
                    if (isAutoScG) autoScale04.Add(dI);
                    if (la.StartsWith("mn_", StringComparison.OrdinalIgnoreCase)) {
                        if (RxNonCombatMn.IsMatch(la) || RxDeadOrPropGenLabel.IsMatch(lb)) {
                            nonMobNamed04.Add(dI);
                            if (sT == 4 && RxDeadOrPropGenLabel.IsMatch(lb)) nonMobNamed04.Add(sI);
                        } else {
                            if (!mnRawName.ContainsKey(dI)) mnRawName[dI] = la;
                            if (sT == 4) {
                                mnGen04[dI] = sI; genHasMn.Add(sI);
                                HashSet<uint> gs; if (!genToMobs04.TryGetValue(sI, out gs)) { gs = new HashSet<uint>(); genToMobs04[sI] = gs; }
                                gs.Add(dI);
                            }
                        }
                    } else if (la.StartsWith("npc_", StringComparison.OrdinalIgnoreCase)) {
                        if (!npcRawName.ContainsKey(dk)) npcRawName[dk] = la;
                        if (sT == 4 && isGenParent) {
                            HashSet<uint> ns; if (!npcToGens04.TryGetValue(dk, out ns)) { ns = new HashSet<uint>(); npcToGens04[dk] = ns; }
                            ns.Add(sI);
                        }
                    } else if (isGenParent && la.Length >= 3 && !RxNonMobGenTarget.IsMatch(la)) {
                        if (!mnRawName.ContainsKey(dI)) mnRawName[dI] = la;
                        if (sT == 4) {
                            mnGen04[dI] = sI; genHasMn.Add(sI);
                            HashSet<uint> gs; if (!genToMobs04.TryGetValue(sI, out gs)) { gs = new HashSet<uint>(); genToMobs04[sI] = gs; }
                            gs.Add(dI);
                        }
                    } else if (RxNonMobGenTarget.IsMatch(la) || RxPropNpc.IsMatch(la)) {
                        nonMobNamed04.Add(dI);
                    }
                    if (sT == 4 && (isGenParent || RxNonMobGenTarget.IsMatch(lb))) {
                        nonMobNamed04.Add(sI);
                    }
                } else if (dT == 1 && la.StartsWith("npc_", StringComparison.OrdinalIgnoreCase)) {
                    if (!npcRawName.ContainsKey(dk)) npcRawName[dk] = la;
                }
            }
        };

        for (int li = 0; li < allLinkRecs.Count; li++) {
            var lr = allLinkRecs[li];
            int mp = lr.Item1;
            int minStart = (li == 0) ? Math.Max(0, mp - 340) : Math.Max(0, allLinkRecs[li - 1].Item1 + 24);
            string lName = ReadPrecedingLinkName(blk, mp, minStart);
            processLink(lr.Item3, lr.Item4, lr.Item5, lr.Item6, lr.Item7, lName);
        }
        res.Adj = adjAll;
        foreach (uint gk in genDirectDids04.Keys) all04Keys.Add(gk);
        foreach (uint mk in sec3MobCand04) all04Keys.Add(mk);
        foreach (uint ek in encMap04.Keys) all04Keys.Add(ek);
        foreach (ulong mk in mapNote04.Keys) if ((mk >> 32) == 4UL) all04Keys.Add((uint)mk);

        foreach (var e in res.Entities01) {
            if (e.Role == "npc") {
                ulong k1 = (1UL << 32) | e.Inst;
                if (!npcRawName.ContainsKey(k1)) npcRawName[k1] = e.EName;
            }
        }

        // 4. UNIFIED LOCALIZATION OF ALL 0x04 NODES (Mobs + Generators + Triggers + Levers + Doors + Controllers!)
        // Detect Global Quest Controllers / Multi-Room Hubs (nodes fanning out to >=3 distinct combat generators or >=16 mobs across >=2 generators)
        // so Pass 4A BFS NEVER collapses an entire dungeon onto one quest-start trigger, shared Altar parent, or dialogue NPC!
        var globalHubNodes = new HashSet<ulong>();
        foreach (var gkvLbl in genLabels04) {
            if (RxDeadOrPropGenLabel.IsMatch(gkvLbl.Value)) globalHubNodes.Add((4UL << 32) | gkvLbl.Key);
        }
        foreach (var akv in adjAll) {
            ulong hubK = akv.Key;
            if ((hubK >> 32) == 4UL && genToMobs04.ContainsKey((uint)hubK)) continue;
            var adjList = akv.Value;
            if (adjList.Count < 3) continue;
            var distinctGens = new HashSet<uint>();
            int directMobs = 0;
            foreach (ulong nb in adjList) {
                if ((nb >> 32) != 4UL) continue;
                uint n4 = (uint)nb;
                if (genToMobs04.ContainsKey(n4)) {
                    distinctGens.Add(n4);
                    directMobs += genToMobs04[n4].Count;
                } else if (mnGen04.ContainsKey(n4)) {
                    distinctGens.Add(mnGen04[n4]);
                    directMobs++;
                } else {
                    List<ulong> nb2s;
                    if (adjAll.TryGetValue(nb, out nb2s)) {
                        foreach (ulong nb2 in nb2s) {
                            if (nb2 == hubK || (nb2 >> 32) != 4UL) continue;
                            uint n42 = (uint)nb2;
                            if (genToMobs04.ContainsKey(n42)) distinctGens.Add(n42);
                            else if (mnGen04.ContainsKey(n42)) distinctGens.Add(mnGen04[n42]);
                        }
                    }
                }
            }
            if (distinctGens.Count >= 3 || (distinctGens.Count >= 2 && directMobs >= 16)) {
                globalHubNodes.Add(hubK);
            }
        }

        // Non-combat script-controller hubs (LeverMasters, quest-start/finish relays, DMText fan-outs):
        // A 0x04 node wired to >= HubThreshold distinct partners that is not itself a mob generator is an abstract
        // controller; BFS must not route through it or unrelated objects inherit the same faraway anchor.
        foreach (var akv in adjAll) {
            ulong hk = akv.Key;
            if ((hk >> 32) != 4UL || globalHubNodes.Contains(hk)) continue;
            uint hInst = (uint)hk;
            if (genToMobs04.ContainsKey(hInst) || mnGen04.ContainsKey(hInst) || genLabels04.ContainsKey(hInst) || sec3IsGen04.Contains(hInst)) continue;
            if (akv.Value.Distinct().Count() >= HubThreshold) { globalHubNodes.Add(hk); res.ControllerHubCount++; }
        }

        Func<string, int> rolePrio = (r) => {
            if (r == "patrol") return 1;
            if (r == "trigger") return 2;
            if (r == "door" || r == "lever" || r == "levermaster") return 3;
            if (r == "trap" || r == "chest" || r == "shrine") return 4;
            return 5;
        };
        var bracket01Pos = new Dictionary<uint, PosAnchorV2>();

        // Tier-2/3 link-graph estimator (BFS <= 3 hops to 0x01 statics / exact 0x04 / bracketed 0x01)
        Func<ulong, PosAnchorV2> bfsEstimate = (k4) => {
            var vis = new HashSet<ulong> { k4 };
            var q = new Queue<Tuple<ulong, int>>();
            q.Enqueue(Tuple.Create(k4, 0));
            var found01 = new List<Tuple<Static01EntV2, int>>();
            var foundExact04 = new List<Tuple<PosAnchorV2, int>>();
            var foundBracket01 = new List<Tuple<PosAnchorV2, int>>();
            while (q.Count > 0) {
                var cur = q.Dequeue();
                if (cur.Item2 >= 3) continue;
                List<ulong> nbs; if (!adjAll.TryGetValue(cur.Item1, out nbs)) continue;
                foreach (ulong nb in nbs) {
                    if (!vis.Add(nb)) continue;
                    if (globalHubNodes.Contains(nb)) continue;
                    if ((nb >> 32) == 1UL) {
                        Static01EntV2 e1;
                        PosAnchorV2 b1;
                        if (ent01Map.TryGetValue((uint)nb, out e1)) found01.Add(Tuple.Create(e1, cur.Item2 + 1));
                        else if (cur.Item2 < 2 && bracket01Pos.TryGetValue((uint)nb, out b1)) foundBracket01.Add(Tuple.Create(b1, cur.Item2 + 1));
                    } else {
                        PosAnchorV2 ex04;
                        if (res.NodePos.TryGetValue(nb, out ex04) && ex04.Precision == "exact") foundExact04.Add(Tuple.Create(ex04, cur.Item2 + 1));
                        q.Enqueue(Tuple.Create(nb, cur.Item2 + 1));
                    }
                }
            }
            if (found01.Count > 0) {
                int minH = found01.Min(x => x.Item2);
                var bestAtHop = found01.Where(x => x.Item2 == minH).OrderBy(x => rolePrio(x.Item1.Role)).ToList();
                int bestR = rolePrio(bestAtHop[0].Item1.Role);
                var chosen = bestAtHop.Where(x => rolePrio(x.Item1.Role) == bestR).Take(4).ToList();
                string precLbl = (minH >= 4) ? "bracket" : (((minH == 1 && bestR <= 2) || (minH == 2 && bestR == 1)) ? "exact" : "room");
                if (minH >= 4) res.DeepBfsAnchorCount++;
                return new PosAnchorV2 { X = chosen.Average(x => (double)x.Item1.X), Y = chosen.Average(x => (double)x.Item1.Y), Z = chosen.Average(x => (double)x.Item1.Z), Precision = precLbl };
            }
            if (foundExact04.Count > 0) {
                int minH = foundExact04.Min(x => x.Item2);
                var chosen = foundExact04.Where(x => x.Item2 == minH).Take(4).ToList();
                string precLbl = (minH >= 4) ? "bracket" : ((minH == 1) ? "exact" : "room");
                if (minH >= 4) res.DeepBfsAnchorCount++;
                return new PosAnchorV2 { X = chosen.Average(x => x.Item1.X), Y = chosen.Average(x => x.Item1.Y), Z = chosen.Average(x => x.Item1.Z), Precision = precLbl };
            }
            if (foundBracket01.Count > 0) {
                int minH = foundBracket01.Min(x => x.Item2);
                var chosen = foundBracket01.Where(x => x.Item2 == minH).Take(3).ToList();
                return new PosAnchorV2 { X = chosen.Average(x => x.Item1.X), Y = chosen.Average(x => x.Item1.Y), Z = chosen.Average(x => x.Item1.Z), Precision = "bracket" };
            }
            return null;
        };

        // Pass 4A: Direct 0x01/0x04 exact patrol/trigger/MapNote (Tier 1), BFS <= 3 hops (Tier 2 room), & BFS 4..6 hops + missing-0x01 |dID|<=2 (Tier 3 bracket)!
        var sortedEnt01Ids = ent01Map.Keys.OrderBy(x => x).ToList();
        if (sortedEnt01Ids.Count > 0) {
            foreach (ulong ak in adjAll.Keys) {
                if ((ak >> 32) != 1UL) continue;
                uint i1 = (uint)ak;
                if (ent01Map.ContainsKey(i1) || bracket01Pos.ContainsKey(i1)) continue;
                int lo = 0, hi = sortedEnt01Ids.Count - 1, pos = sortedEnt01Ids.Count;
                while (lo <= hi) { int mid = (lo + hi) >> 1; if (sortedEnt01Ids[mid] >= i1) { pos = mid; hi = mid - 1; } else lo = mid + 1; }
                uint pId = (pos > 0) ? sortedEnt01Ids[pos - 1] : 0u;
                uint nId = (pos < sortedEnt01Ids.Count) ? sortedEnt01Ids[pos] : 0u;
                long dp = (pos > 0) ? ((long)i1 - (long)pId) : 999999;
                long dn = (pos < sortedEnt01Ids.Count) ? ((long)nId - (long)i1) : 999999;
                if (Math.Min(dp, dn) <= 2) {
                    var refE = (dp <= dn) ? ent01Map[pId] : ent01Map[nId];
                    bracket01Pos[i1] = new PosAnchorV2 { X = refE.X, Y = refE.Y, Z = refE.Z, Precision = "bracket" };
                    res.Bracket01AnchorCount++;
                }
            }
        }

        foreach (uint inst04 in all04Keys) {
            ulong k4 = (4UL << 32) | inst04;
            if (res.NodePos.ContainsKey(k4) || globalHubNodes.Contains(k4)) continue;
            List<Tuple<uint, string>> d1;
            if (direct01.TryGetValue(k4, out d1)) {
                var exactPts = d1.Where(x => ent01Map.ContainsKey(x.Item1) && !globalHubNodes.Contains((1UL << 32) | x.Item1) && (ent01Map[x.Item1].Role == "patrol" || ent01Map[x.Item1].Role == "trigger")).ToList();
                if (exactPts.Count > 0) {
                    var startPts = exactPts.Where(x => ent01Map[x.Item1].IsPatrolStart).ToList();
                    var pick = (startPts.Count > 0 ? startPts : exactPts).OrderBy(x => x.Item1).Take(startPts.Count > 0 ? 1 : 3).ToList();
                    res.NodePos[k4] = new PosAnchorV2 {
                        X = pick.Average(x => (double)ent01Map[x.Item1].X),
                        Y = pick.Average(x => (double)ent01Map[x.Item1].Y),
                        Z = pick.Average(x => (double)ent01Map[x.Item1].Z),
                        Precision = "exact"
                    };
                    continue;
                }
            }
            var estN = bfsEstimate(k4);
            if (estN != null) res.NodePos[k4] = estN;
        }
        // Pass 4A.5: Same-Generator Sibling Propagation (siblings inside the same generator inherit its valid local anchor!)
        foreach (var gkv in genToMobs04) {
            uint gid = gkv.Key;
            ulong gk4 = (4UL << 32) | gid;
            PosAnchorV2 gp;
            if (!res.NodePos.TryGetValue(gk4, out gp)) {
                var anchSibs = gkv.Value.Where(m => res.NodePos.ContainsKey((4UL << 32) | m)).Select(m => res.NodePos[(4UL << 32) | m]).ToList();
                if (anchSibs.Count > 0) {
                    gp = new PosAnchorV2 {
                        X = anchSibs.Average(a => a.X), Y = anchSibs.Average(a => a.Y), Z = anchSibs.Average(a => a.Z),
                        Precision = anchSibs.Any(a => a.Precision == "exact") ? "room" : anchSibs[0].Precision
                    };
                    res.NodePos[gk4] = gp;
                }
            }
            if (gp != null) {
                foreach (uint m in gkv.Value) {
                    ulong mk = (4UL << 32) | m;
                    if (!res.NodePos.ContainsKey(mk)) {
                        res.NodePos[mk] = new PosAnchorV2 { X = gp.X, Y = gp.Y, Z = gp.Z, Precision = gp.Precision == "exact" ? "room" : gp.Precision };
                    }
                }
            }
        }

        // Pass 4B: Tight Same-Room 0x04 Instance-ID Bracketing
        // Two-sided ONLY when both bracketing anchors sit in the same room/wing (<= 22m apart, dp<=6 & dn<=6)
        // AND neither anchor is an abstract DMText/hint/forcefield/barrier script (nonMobNamed04)!
        // One-sided (<= 3 IDs) applies ONLY to non-combat static props (doors/levers), NEVER copying a faraway prop onto a separate combat generator!
        var anchored04Ids = all04Keys.Where(id => res.NodePos.ContainsKey((4UL << 32) | id) && !globalHubNodes.Contains((4UL << 32) | id) && !nonMobNamed04.Contains(id)).OrderBy(id => id).ToList();
        Func<uint, uint, bool> diffCombatGen = (aId, bId) => {
            uint ga = mnGen04.ContainsKey(aId) ? mnGen04[aId] : (genToMobs04.ContainsKey(aId) ? aId : 0u);
            uint gb = mnGen04.ContainsKey(bId) ? mnGen04[bId] : (genToMobs04.ContainsKey(bId) ? bId : 0u);
            return (ga != 0u && gb != 0u && ga != gb);
        };
        if (anchored04Ids.Count > 0) {
            foreach (uint inst04 in all04Keys) {
                ulong k4 = (4UL << 32) | inst04;
                if (res.NodePos.ContainsKey(k4) || globalHubNodes.Contains(k4)) continue;
                bool isCombatNode = mnRawName.ContainsKey(inst04) || genToMobs04.ContainsKey(inst04) || sec3MobCand04.Contains(inst04);
                int lo = 0, hi = anchored04Ids.Count - 1, pos = anchored04Ids.Count;
                while (lo <= hi) {
                    int mid = (lo + hi) >> 1;
                    if (anchored04Ids[mid] >= inst04) { pos = mid; hi = mid - 1; } else lo = mid + 1;
                }
                uint prevId = (pos > 0) ? anchored04Ids[pos - 1] : 0u;
                uint nextId = (pos < anchored04Ids.Count) ? anchored04Ids[pos] : 0u;
                long dp = (pos > 0 && !diffCombatGen(inst04, prevId)) ? ((long)inst04 - (long)prevId) : 999999;
                long dn = (pos < anchored04Ids.Count && !diffCombatGen(inst04, nextId)) ? ((long)nextId - (long)inst04) : 999999;
                if (dp <= 6 && dn <= 6) {
                    var pA = res.NodePos[(4UL << 32) | prevId];
                    var pB = res.NodePos[(4UL << 32) | nextId];
                    double spanAB = Math.Sqrt((pA.X - pB.X)*(pA.X - pB.X) + (pA.Y - pB.Y)*(pA.Y - pB.Y));
                    if (spanAB <= 22.0 && Math.Abs(pA.Z - pB.Z) <= 8.0) {
                        bool bothHighPrec = (pA.Precision != "bracket" && pB.Precision != "bracket");
                        string tierLbl = (bothHighPrec && (dp + dn <= 6) && (Math.Min(dp, dn) <= 2)) ? "room" : "bracket";
                        double t = (double)dp / (double)(dp + dn);
                        res.NodePos[k4] = new PosAnchorV2 { X = pA.X + (pB.X - pA.X) * t, Y = pA.Y + (pB.Y - pA.Y) * t, Z = pA.Z + (pB.Z - pA.Z) * t, Precision = tierLbl };
                    }
                } else if (!isCombatNode && dp <= 3) {
                    var pA = res.NodePos[(4UL << 32) | prevId];
                    res.NodePos[k4] = new PosAnchorV2 { X = pA.X, Y = pA.Y, Z = pA.Z, Precision = (pA.Precision != "bracket" && dp == 1) ? "room" : "bracket" };
                } else if (!isCombatNode && dn <= 3) {
                    var pB = res.NodePos[(4UL << 32) | nextId];
                    res.NodePos[k4] = new PosAnchorV2 { X = pB.X, Y = pB.Y, Z = pB.Z, Precision = (pB.Precision != "bracket" && dn == 1) ? "room" : "bracket" };
                }
            }
        }

        // 5. Resolve Lever -> Door & Encounter -> Door wires (direct 1-hop OR 2-hop via LeverMaster! Exclude invisible Admin/QA Debug Levers!)
        var seenLW = new HashSet<string>();
        Action<ulong, ulong, bool> emitLeverWire = (srcK, dstK, isMulti) => {
            if (srcK == dstK) return;
            if (hiddenOrUnusableActivators.Contains(srcK)) { res.DebugLeversFilteredCount++; return; }
            if ((srcK >> 32) == 1UL) {
                Static01EntV2 e1s;
                if (ent01Map.TryGetValue((uint)srcK, out e1s) && (RxDebugLever.IsMatch(e1s.EName ?? "") || RxDebugLever.IsMatch(e1s.LinkLabel ?? ""))) {
                    res.DebugLeversFilteredCount++; return;
                }
            }
            PosAnchorV2 sp, dp;
            if (!res.NodePos.TryGetValue(srcK, out sp) || !res.NodePos.TryGetValue(dstK, out dp)) return;
            // Skip trivial self-room toggles where src & dst are < 1.5m apart (e.g. door toggling its own visual state)
            double d2 = (sp.X - dp.X)*(sp.X - dp.X) + (sp.Y - dp.Y)*(sp.Y - dp.Y) + (sp.Z - dp.Z)*(sp.Z - dp.Z);
            if (d2 < 2.25) return;
            string wk = srcK.ToString("X") + "->" + dstK.ToString("X");
            if (!seenLW.Add(wk)) return;
            res.LeverDoorWires.Add(new GateWireV2 {
                SrcKey = srcK, DstKey = dstK,
                SrcX = sp.X, SrcY = sp.Y, SrcZ = sp.Z, SrcPrec = sp.Precision,
                DstX = dp.X, DstY = dp.Y, DstZ = dp.Z, DstPrec = dp.Precision,
                Kind = "lever", IsMulti = isMulti
            });
        };

        foreach (var kv in activatorToDoor) foreach (ulong dK in kv.Value) emitLeverWire(kv.Key, dK, false);
        foreach (var kv in activatorToLm) {
            foreach (ulong lmK in kv.Value) {
                HashSet<ulong> dSet;
                if (lmToDoor.TryGetValue(lmK, out dSet)) foreach (ulong dK in dSet) emitLeverWire(kv.Key, dK, true);
            }
        }

        // Pre-resolve parent generator species names (from 0x70 profiles, sibling mn_ mobs, & descriptive renamed generators)
        // AND rescue plain lt=0x0B "Link" children of confirmed combat generators BEFORE Encounter->Door gate wiring!
        var parentGenSpecies = new Dictionary<uint, List<string>>();
        foreach (var kv in genDirectDids04) {
            var rNames = new List<string>();
            var seenR = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (uint d70 in kv.Value) {
                foreach (string rn in ResolveDid70Mobs(d70, readDid70Fn, did70Cache, monCache, 0)) {
                    string sc = SanitizePublic(rn, "");
                    if (!string.IsNullOrEmpty(sc) && rNames.Count < 4 && seenR.Add(sc)) rNames.Add(sc);
                }
            }
            if (rNames.Count > 0) parentGenSpecies[kv.Key] = rNames;
        }
        foreach (var kv in genToMobs04) {
            if (parentGenSpecies.ContainsKey(kv.Key)) continue;
            var sNames = new List<string>();
            var seenS = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (uint mid in kv.Value) {
                string raw;
                if (mnRawName.TryGetValue(mid, out raw)) {
                    string cn = CleanMonsterName(raw, monCache);
                    if (!string.IsNullOrEmpty(cn) && cn != "Dungeon Enemy" && sNames.Count < 3 && seenS.Add(cn)) sNames.Add(cn);
                }
            }
            if (sNames.Count > 0) parentGenSpecies[kv.Key] = sNames;
        }
        foreach (var kv in genLabels04) {
            if (parentGenSpecies.ContainsKey(kv.Key)) continue;
            string gn = CleanGeneratorSpeciesName(kv.Value, monCache);
            if (!string.IsNullOrEmpty(gn)) parentGenSpecies[kv.Key] = new List<string> { gn };
        }

        // Identify confirmed combat lt=0x0B generators and rescue all their valid non-prop/non-friendly children!
        var rescued0BSet = new HashSet<uint>();
        var genHasRealChildren = new HashSet<uint>();
        foreach (var kv in gen0BChildren) {
            uint gid = kv.Key;
            var chList = kv.Value;
            if (chList.Count == 0 || chList.Count > 60) continue;
            int nCombat = 0, nNonMob = 0, nFriendly = 0;
            foreach (uint ch in chList) {
                ulong kch = (4UL << 32) | ch;
                bool isNm = nonMobNamed04.Contains(ch) || sec3NonMob04.Contains(ch);
                bool isFr = attacksMonsters.Contains(kch) || atkFalse.Contains(kch) || notTargetable.Contains(kch) || hasTownie.Contains(kch) ||
                            ((aiStartNpc.Contains(kch) || aiStartFriendly.Contains(kch)) && !bmTargets.Contains(kch) && !atkTrue.Contains(kch));
                if (isNm) nNonMob++;
                if (isFr) nFriendly++;
                if (mnRawName.ContainsKey(ch) || (sec3MobCand04.Contains(ch) && !isNm && !isFr && !npcRawName.ContainsKey(kch))) nCombat++;
            }
            bool isCombat0BGen = (nFriendly == 0) && (genHasMn.Contains(gid) || parentGenSpecies.ContainsKey(gid) || (nCombat > 0 && nNonMob == 0));
            if (!isCombat0BGen) continue;
            HashSet<uint> gmSet;
            if (!genToMobs04.TryGetValue(gid, out gmSet)) { gmSet = new HashSet<uint>(); genToMobs04[gid] = gmSet; }
            foreach (uint ch in chList) {
                ulong kch = (4UL << 32) | ch;
                if (nonMobNamed04.Contains(ch) || sec3NonMob04.Contains(ch) || npcRawName.ContainsKey(kch)) continue;
                if (attacksMonsters.Contains(kch) || atkFalse.Contains(kch) || notTargetable.Contains(kch) || hasTownie.Contains(kch)) continue;
                if ((aiStartNpc.Contains(kch) || aiStartFriendly.Contains(kch)) && !bmTargets.Contains(kch) && !atkTrue.Contains(kch)) continue;
                gmSet.Add(ch);
                genHasRealChildren.Add(gid);
                if (!mnRawName.ContainsKey(ch) && !sec3MobCand04.Contains(ch)) rescued0BSet.Add(ch);
            }
        }
        res.WaveGenCount = waveGens04.Count;

        // Resolve Encounter (generator or mob) -> Door keys (1-hop or 2-hop via LeverMaster)
        var mobUnlocksDoors = new Dictionary<uint, HashSet<ulong>>();
        Action<ulong, ulong> registerEncDoor = (genOrMobK, doorK) => {
            if ((genOrMobK >> 32) != 4UL) return;
            uint src04 = (uint)genOrMobK;
            var linkedMobs = new List<uint>();
            HashSet<uint> gm;
            if (genToMobs04.TryGetValue(src04, out gm)) linkedMobs.AddRange(gm);
            else if (mnRawName.ContainsKey(src04)) linkedMobs.Add(src04);
            foreach (uint mid in linkedMobs) {
                HashSet<ulong> ms; if (!mobUnlocksDoors.TryGetValue(mid, out ms)) { ms = new HashSet<ulong>(); mobUnlocksDoors[mid] = ms; }
                ms.Add(doorK);
            }
        };
        foreach (var kv in encToDoor) foreach (ulong dK in kv.Value) registerEncDoor(kv.Key, dK);
        foreach (var kv in encToLm) {
            foreach (ulong lmK in kv.Value) {
                HashSet<ulong> dSet;
                if (lmToDoor.TryGetValue(lmK, out dSet)) foreach (ulong dK in dSet) registerEncDoor(kv.Key, dK);
            }
        }

        // 6. Build confirmed Monster + Combat-NPC items with positions from unified NodePos!
        var items = new List<MobItemV2>();
        var itemByKey = new Dictionary<ulong, MobItemV2>();

        foreach (var kv in mnRawName) {
            uint mid = kv.Key;
            ulong k4 = (4UL << 32) | mid;
            string raw = kv.Value;
            bool isBm = bmTargets.Contains(k4);
            bool isAtk = atkTrue.Contains(k4);
            bool isGk = mobUnlocksDoors.ContainsKey(mid);
            // Filter confirmed non-combat story creatures (e.g. friendly cows, Murph the Rat, Edmund, rolling yarn ball) that start in NPC state with no BecomeMonster/AttackPlayers!
            if (aiStartNpc.Contains(k4) && !isBm && !isAtk && !isGk && RxNonCombatMn.IsMatch(raw)) continue;
            string clean = CleanMonsterName(raw, monCache);
            uint gId = mnGen04.ContainsKey(mid) ? mnGen04[mid] : 0u;
            bool isEpic = mnEpic04.Contains(mid) || (gId != 0 && mnEpic04.Contains(gId));
            bool isHeroic = mnHeroic04.Contains(mid) || (gId != 0 && mnHeroic04.Contains(gId));
            bool isHardP = mnHard04.Contains(mid) || (gId != 0 && mnHard04.Contains(gId));
            bool isEliteP = mnElite04.Contains(mid) || (gId != 0 && mnElite04.Contains(gId));
            bool isAutoSc = autoScale04.Contains(mid) || (gId != 0 && autoScale04.Contains(gId));
            bool isDoorSp = doorSpawn04.Contains(mid) || (gId != 0 && doorSpawn04.Contains(gId));
            bool isWave = waveGens04.Contains(mid) || (gId != 0 && waveGens04.Contains(gId));
            bool isExCq = excludeConquest04.Contains(mid) || (gId != 0 && excludeConquest04.Contains(gId));
            string cpVal; contentPhaseNodes.TryGetValue(k4, out cpVal);
            var it = new MobItemV2 {
                Key = k4, EntityType = 4, Inst = mid,
                GenInst = gId,
                RawName = raw, CleanName = clean,
                IsBoss = sec3BossNodes.Contains(k4) || RxBossTag.IsMatch(raw) || RxBossTag.IsMatch(clean),
                IsAmbush = isBm,
                IsOptional = raw.IndexOf("_optional", StringComparison.OrdinalIgnoreCase) >= 0 || raw.IndexOf("_opt_", StringComparison.OrdinalIgnoreCase) >= 0,
                IsEpicOnly = isEpic,
                IsHeroicOnly = isHeroic,
                IsHardPlus = isHardP,
                IsElitePlus = isEliteP,
                IsAutoScaling = isAutoSc,
                IsDoorSpawn = isDoorSp,
                IsWaveMob = isWave,
                IsExcludeConquest = isExCq,
                ContentPhase = cpVal ?? "",
                IsTurret = turretNodes.Contains(k4),
                IsAsleep = asleepNodes.Contains(k4),
                HasPackLink = packLinkNodes.Contains(k4),
                IsManualAmbush = manualAmbushNodes.Contains(k4),
                IsLongLeash = longLeashNodes.Contains(k4),
                IsNoReaper = noReaperNodes.Contains(k4),
                Precision = "unlocalized"
            };
            if (it.IsNoReaper) res.NoReaperMobCount++;
            PosAnchorV2 pa;
            if (res.NodePos.TryGetValue(k4, out pa)) {
                it.HasPos = true; it.X = pa.X; it.Y = pa.Y; it.Z = pa.Z; it.Precision = pa.Precision;
            } else if (it.GenInst != 0 && res.NodePos.TryGetValue((4UL << 32) | it.GenInst, out pa)) {
                it.HasPos = true; it.X = pa.X; it.Y = pa.Y; it.Z = pa.Z; it.Precision = pa.Precision;
            }
            HashSet<ulong> ud;
            if (mobUnlocksDoors.TryGetValue(mid, out ud)) { it.IsGateKeeper = true; it.UnlocksDoorKeys.AddRange(ud); }
            items.Add(it); itemByKey[k4] = it; res.TotalMnMobs++;
            if (it.IsAmbush) res.TotalBecomeMonster++;
            if (it.IsEpicOnly) res.TotalEpicOnly++;
            if (it.IsHeroicOnly) res.TotalHeroicOnly++;
            if (it.IsHardPlus) res.TotalHardPlus++;
            if (it.IsElitePlus) res.TotalElitePlus++;
            if (it.IsAutoScaling) res.TotalAutoScaling++;
            if (it.IsDoorSpawn) res.TotalDoorSpawn++;
        }

        // Direct 0x70 Generator_Waves / Generator_Entity_Settings / Profile_Entity_Current (incl. 0x0AD4 weighted tables!) resolution (when no mn_ OR rescued lt=0x0B children already populated that generator!)
        foreach (var kv in genDirectDids04) {
            uint gid = kv.Key;
            if (genToMobs04.ContainsKey(gid) || genHasRealChildren.Contains(gid)) continue;
            ulong gk4 = (4UL << 32) | gid;
            if (itemByKey.ContainsKey(gk4)) continue;
            List<string> resolvedNames;
            if (!parentGenSpecies.TryGetValue(gid, out resolvedNames) || resolvedNames.Count == 0) continue;
            PosAnchorV2 gpa;
            bool hasGp = res.NodePos.TryGetValue(gk4, out gpa);
            int subIdx = 0;
            foreach (string rn in resolvedNames) {
                subIdx++;
                string clean = SanitizePublic(rn, "Dungeon Enemy");
                ulong synthK = (4UL << 32) | (gid + (uint)(subIdx * 0x100000));
                var it = new MobItemV2 {
                    Key = synthK, EntityType = 4, Inst = gid, GenInst = gid,
                    RawName = rn, CleanName = clean,
                    IsBoss = sec3BossNodes.Contains(gk4) || RxBossTag.IsMatch(clean),
                    IsAmbush = bmTargets.Contains(gk4),
                    IsEpicOnly = mnEpic04.Contains(gid),
                    IsHeroicOnly = mnHeroic04.Contains(gid),
                    IsHardPlus = mnHard04.Contains(gid),
                    IsElitePlus = mnElite04.Contains(gid),
                    IsAutoScaling = autoScale04.Contains(gid),
                    IsDoorSpawn = doorSpawn04.Contains(gid),
                    IsWaveMob = waveGens04.Contains(gid),
                    IsExcludeConquest = excludeConquest04.Contains(gid),
                    IsTurret = turretNodes.Contains(gk4),
                    IsAsleep = asleepNodes.Contains(gk4),
                    HasPackLink = packLinkNodes.Contains(gk4),
                    IsManualAmbush = manualAmbushNodes.Contains(gk4),
                    IsLongLeash = longLeashNodes.Contains(gk4),
                    Precision = hasGp ? gpa.Precision : "unlocalized",
                    HasPos = hasGp,
                    X = hasGp ? gpa.X : 0, Y = hasGp ? gpa.Y : 0, Z = hasGp ? gpa.Z : 0
                };
                HashSet<ulong> ud;
                if (mobUnlocksDoors.TryGetValue(gid, out ud)) { it.IsGateKeeper = true; it.UnlocksDoorKeys.AddRange(ud); }
                items.Add(it); if (subIdx == 1) itemByKey[gk4] = it; res.Direct70MobCount++; res.TotalMnMobs++;
                if (it.IsEpicOnly) res.TotalEpicOnly++;
                if (it.IsHeroicOnly) res.TotalHeroicOnly++;
                if (it.IsHardPlus) res.TotalHardPlus++;
                if (it.IsElitePlus) res.TotalElitePlus++;
                if (it.IsAutoScaling) res.TotalAutoScaling++;
                if (it.IsDoorSpawn) res.TotalDoorSpawn++;
            }
        }

        foreach (var kv in npcRawName) {
            ulong nk = kv.Key;
            if (itemByKey.ContainsKey(nk)) continue;
            string raw = kv.Value;
            bool isBm = bmTargets.Contains(nk);
            bool isAtk = atkTrue.Contains(nk);
            bool isFriendly = atkFalse.Contains(nk);
            bool isTownie = hasTownie.Contains(nk);
            bool isAiMon = aiStartMonster.Contains(nk);
            bool isAiNpc = aiStartNpc.Contains(nk);
            bool sharesGen = false; uint firstGen = 0;
            HashSet<uint> ngs;
            if (npcToGens04.TryGetValue(nk, out ngs)) {
                foreach (uint g in ngs) { if (firstGen == 0) firstGen = g; if (genHasMn.Contains(g)) { sharesGen = true; break; } }
            }
            bool isOnDeath = onDeathNodes.Contains(nk);
            bool confirmedCombat = isBm || isAtk || isAiMon ||
                (!isAiNpc && !isFriendly && !isTownie && !RxPropNpc.IsMatch(raw) && !RxStoryAlly.IsMatch(raw) && (sharesGen || isOnDeath));
            if (!confirmedCombat) continue;

            int et = (int)(nk >> 32);
            uint inst = (uint)(nk & 0xFFFFFFFFUL);
            string clean = CleanMonsterName(raw, monCache);
            var it = new MobItemV2 {
                Key = nk, EntityType = et, Inst = inst, GenInst = firstGen,
                RawName = raw, CleanName = clean,
                IsBoss = sec3BossNodes.Contains(nk) || RxBossTag.IsMatch(raw) || RxBossTag.IsMatch(clean),
                IsAmbush = isBm,
                IsOptional = raw.IndexOf("_optional", StringComparison.OrdinalIgnoreCase) >= 0,
                IsEpicOnly = (et == 4 && mnEpic04.Contains(inst)),
                IsTurret = turretNodes.Contains(nk),
                IsAsleep = asleepNodes.Contains(nk),
                HasPackLink = packLinkNodes.Contains(nk),
                IsManualAmbush = manualAmbushNodes.Contains(nk),
                IsLongLeash = longLeashNodes.Contains(nk),
                Precision = "unlocalized"
            };
            PosAnchorV2 pa;
            if (res.NodePos.TryGetValue(nk, out pa)) {
                it.HasPos = true; it.X = pa.X; it.Y = pa.Y; it.Z = pa.Z; it.Precision = pa.Precision;
            }
            items.Add(it); itemByKey[nk] = it; res.TotalCombatNpcs++;
            if (isBm) res.TotalBecomeMonster++;
            if (it.IsEpicOnly) res.TotalEpicOnly++;
        }

        // Section-3 Monster-Behavior True Seeing + Unnamed lt=0x0B Combat-Generator Child Rescue (w/ parent generator 0x70 / sibling species inheritance!)
        var sec3And0B = new HashSet<uint>(sec3MobCand04);
        foreach (uint r0b in rescued0BSet) sec3And0B.Add(r0b);
        var genChildSeq = new Dictionary<uint, int>();
        foreach (uint mid in sec3And0B.OrderBy(x => x)) {
            ulong k4 = (4UL << 32) | mid;
            if (itemByKey.ContainsKey(k4)) continue;
            if (npcRawName.ContainsKey(k4)) continue; // already evaluated & rejected as non-combat NPC
            if (nonMobNamed04.Contains(mid) || sec3NonMob04.Contains(mid)) continue;
            if (atkFalse.Contains(k4) || notTargetable.Contains(k4) || attacksMonsters.Contains(k4) || hasTownie.Contains(k4)) continue;
            if ((aiStartNpc.Contains(k4) || aiStartFriendly.Contains(k4)) && !bmTargets.Contains(k4) && !atkTrue.Contains(k4)) continue;

            uint cGen = 0u;
            classicGenChild04.TryGetValue(mid, out cGen);
            string clean = "";
            List<string> pNames;
            if (cGen != 0 && parentGenSpecies.TryGetValue(cGen, out pNames) && pNames.Count > 0) {
                int cSeq; genChildSeq.TryGetValue(cGen, out cSeq); genChildSeq[cGen] = cSeq + 1;
                clean = pNames[cSeq % pNames.Count];
                res.GenNameInheritedCount++;
            } else {
                clean = "Dungeon Enemy";
                if (turretNodes.Contains(k4)) clean = "Stationary Ranged";
                else if (asleepNodes.Contains(k4)) clean = "Sleeping Guard";
                else if (sec3Patrol04.Contains(mid)) clean = "Patrolling Enemy";
                else if (manualAmbushNodes.Contains(k4) || bmTargets.Contains(k4)) clean = "Ambush Enemy";
            }

            bool isFrom0B = rescued0BSet.Contains(mid) && !sec3MobCand04.Contains(mid);
            var it = new MobItemV2 {
                Key = k4, EntityType = 4, Inst = mid, GenInst = cGen,
                RawName = clean, CleanName = clean,
                IsBoss = sec3BossNodes.Contains(k4) || RxBossTag.IsMatch(clean),
                IsAmbush = bmTargets.Contains(k4),
                IsEpicOnly = mnEpic04.Contains(mid) || (cGen != 0 && mnEpic04.Contains(cGen)),
                IsHeroicOnly = mnHeroic04.Contains(mid) || (cGen != 0 && mnHeroic04.Contains(cGen)),
                IsHardPlus = mnHard04.Contains(mid) || (cGen != 0 && mnHard04.Contains(cGen)),
                IsElitePlus = mnElite04.Contains(mid) || (cGen != 0 && mnElite04.Contains(cGen)),
                IsAutoScaling = autoScale04.Contains(mid) || (cGen != 0 && autoScale04.Contains(cGen)),
                IsDoorSpawn = doorSpawn04.Contains(mid) || (cGen != 0 && doorSpawn04.Contains(cGen)),
                IsWaveMob = waveGens04.Contains(mid) || (cGen != 0 && waveGens04.Contains(cGen)),
                IsExcludeConquest = excludeConquest04.Contains(mid) || (cGen != 0 && excludeConquest04.Contains(cGen)),
                ContentPhase = contentPhaseNodes.ContainsKey(k4) ? contentPhaseNodes[k4] : "",
                IsTurret = turretNodes.Contains(k4),
                IsAsleep = asleepNodes.Contains(k4),
                HasPackLink = packLinkNodes.Contains(k4),
                IsManualAmbush = manualAmbushNodes.Contains(k4),
                IsLongLeash = longLeashNodes.Contains(k4),
                IsNoReaper = noReaperNodes.Contains(k4),
                IsSec3Behav = true,
                Precision = "unlocalized"
            };
            if (it.IsNoReaper) res.NoReaperMobCount++;
            PosAnchorV2 pa;
            if (res.NodePos.TryGetValue(k4, out pa)) {
                it.HasPos = true; it.X = pa.X; it.Y = pa.Y; it.Z = pa.Z; it.Precision = pa.Precision;
            } else if (cGen != 0 && res.NodePos.TryGetValue((4UL << 32) | cGen, out pa)) {
                it.HasPos = true; it.X = pa.X; it.Y = pa.Y; it.Z = pa.Z; it.Precision = pa.Precision;
            }
            HashSet<ulong> ud;
            if (mobUnlocksDoors.TryGetValue(mid, out ud)) { it.IsGateKeeper = true; it.UnlocksDoorKeys.AddRange(ud); }
            else if (cGen != 0 && mobUnlocksDoors.TryGetValue(cGen, out ud)) { it.IsGateKeeper = true; it.UnlocksDoorKeys.AddRange(ud); }
            items.Add(it); itemByKey[k4] = it;
            if (isFrom0B) res.Link0BRescuedCount++; else res.Sec3BehavMobCount++;
            res.TotalMnMobs++;
            if (it.IsAmbush) res.TotalBecomeMonster++;
            if (it.IsEpicOnly) res.TotalEpicOnly++;
            if (it.IsHeroicOnly) res.TotalHeroicOnly++;
            if (it.IsHardPlus) res.TotalHardPlus++;
            if (it.IsElitePlus) res.TotalElitePlus++;
            if (it.IsAutoScaling) res.TotalAutoScaling++;
            if (it.IsDoorSpawn) res.TotalDoorSpawn++;
        }

        // Exact-Coordinate 0x01 Section-3 Behavior True Seeing (mobs/ambushers stored directly in Section 1 with exact X,Y,Z!)
        foreach (uint m01 in sec3MobCand01) {
            ulong k1 = (1UL << 32) | m01;
            if (itemByKey.ContainsKey(k1) || npcRawName.ContainsKey(k1) || sec3NonMob01.Contains(m01)) continue;
            if (atkFalse.Contains(k1) || notTargetable.Contains(k1) || attacksMonsters.Contains(k1) || hasTownie.Contains(k1)) continue;
            if ((aiStartNpc.Contains(k1) || aiStartFriendly.Contains(k1)) && !bmTargets.Contains(k1) && !atkTrue.Contains(k1)) continue;
            Static01EntV2 e1;
            if (!ent01Map.TryGetValue(m01, out e1)) continue;
            if (e1.Role == "patrol" || e1.Role == "trigger" || e1.Role == "door" || e1.Role == "lever" || e1.Role == "levermaster" || e1.Role == "trap" || e1.Role == "chest" || e1.Role == "shrine") continue;
            if (!string.IsNullOrEmpty(e1.EName) && (RxNonMobGenTarget.IsMatch(e1.EName) || RxPropNpc.IsMatch(e1.EName))) continue;
            string clean = !string.IsNullOrEmpty(e1.EName) ? CleanMonsterName(e1.EName, monCache) : (turretNodes.Contains(k1) ? "Stationary Ranged" : "Ambush Enemy");
            if (string.IsNullOrEmpty(clean) || clean == "Dungeon Enemy") clean = turretNodes.Contains(k1) ? "Stationary Ranged" : "Ambush Enemy";
            var it = new MobItemV2 {
                Key = k1, EntityType = 1, Inst = m01, GenInst = 0u,
                RawName = string.IsNullOrEmpty(e1.EName) ? clean : e1.EName, CleanName = clean,
                IsBoss = sec3BossNodes.Contains(k1),
                IsAmbush = bmTargets.Contains(k1) || manualAmbushNodes.Contains(k1),
                IsTurret = turretNodes.Contains(k1),
                IsManualAmbush = manualAmbushNodes.Contains(k1),
                IsNoReaper = noReaperNodes.Contains(k1),
                IsSec1Combat01 = true,
                Precision = "exact",
                HasPos = true, X = e1.X, Y = e1.Y, Z = e1.Z
            };
            if (it.IsNoReaper) res.NoReaperMobCount++;
            items.Add(it); itemByKey[k1] = it; res.Sec1Combat01Count++; res.TotalCombatNpcs++;
        }

        // EncounterEntityMap_Output_EncounterID recovery (deduplicated per encounter tag on modern randomized encounter quests when no mn_/Direct70/Sec3 mob already covers that slot!)
        if (encMap04.Count > 0) {
            var seenEncTag = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            foreach (var kv in encMap04.OrderBy(x => x.Key)) {
                uint eid = kv.Key;
                ulong k4 = (4UL << 32) | eid;
                if (itemByKey.ContainsKey(k4) || nonMobNamed04.Contains(eid) || sec3NonMob04.Contains(eid)) continue;
                string cn = CleanEncounterProfileName(kv.Value, monCache);
                if (string.IsNullOrEmpty(cn)) continue;
                int cnt; seenEncTag.TryGetValue(kv.Value, out cnt);
                if (cnt >= 3) continue; // cap repeated zone-table tags per encounter ID
                seenEncTag[kv.Value] = cnt + 1;
                var it = new MobItemV2 {
                    Key = k4, EntityType = 4, Inst = eid, GenInst = eid,
                    RawName = cn, CleanName = cn,
                    IsEncMap = true,
                    Precision = "unlocalized"
                };
                PosAnchorV2 pa;
                if (res.NodePos.TryGetValue(k4, out pa)) {
                    it.HasPos = true; it.X = pa.X; it.Y = pa.Y; it.Z = pa.Z; it.Precision = pa.Precision;
                }
                items.Add(it); itemByKey[k4] = it; res.EncMapMobCount++; res.TotalMnMobs++;
            }
        }

        // Assign distinct per-generator ClusterId for remaining unlocalized 0x04 mobs (Tier 4 chamber distribution)
        // Group strictly by GenInst first so separate hallway/room generators NEVER collapse through a shared dialogue NPC or Altar controller!
        var unloc = items.Where(x => !x.HasPos).OrderBy(x => x.GenInst != 0 ? x.GenInst : x.Inst).ThenBy(x => x.Inst).ToList();
        var visU = new HashSet<uint>();
        int nextCl = 1;
        var clByGen = new Dictionary<uint, int>();
        var clByInst = new Dictionary<uint, int>();
        foreach (var it in unloc) {
            if (it.EntityType != 4) { it.ClusterId = nextCl++; continue; }
            if (it.GenInst != 0) {
                int gcid;
                if (!clByGen.TryGetValue(it.GenInst, out gcid)) { gcid = nextCl++; clByGen[it.GenInst] = gcid; }
                it.ClusterId = gcid;
                continue;
            }
            if (clByInst.ContainsKey(it.Inst)) { it.ClusterId = clByInst[it.Inst]; continue; }
            int cid = nextCl++;
            var qq = new Queue<uint>();
            qq.Enqueue(it.Inst); visU.Add(it.Inst);
            while (qq.Count > 0) {
                uint u = qq.Dequeue();
                clByInst[u] = cid;
                List<uint> nbs;
                if (adj04.TryGetValue(u, out nbs)) foreach (uint nb in nbs) {
                    if (globalHubNodes.Contains((4UL << 32) | nb)) continue;
                    if (visU.Add(nb)) qq.Enqueue(nb);
                }
            }
            it.ClusterId = cid;
        }

        // Count non-combat multi-phase story NPCs (AI_ContentPhase != 0 not admitted as combat mobs) so future NPC/objective locator retains them cleanly!
        foreach (var cpKv in contentPhaseNodes) {
            if (!itemByKey.ContainsKey(cpKv.Key)) res.StoryPhaseNpcCount++;
        }

        // Populate per-enemy perception/aggro fields: start from 0x79 species template defaults, then apply Section-3 instance overrides!
        foreach (var it in items) {
            var tp = LookupTemplatePerc(it.CleanName, tmplPerc);
            if (tp != null) {
                it.SeeTier = tp.SeeTier;
                it.SeeVal = tp.SeeVal;
                it.AllAround = tp.AllAround;
                it.TrueSeeing = tp.TrueSeeing;
                it.HearTier = tp.HearTier;
                it.HearVal = tp.HearVal;
                it.IgnoresNoise = tp.IgnoresNoise;
                it.WideDetect = tp.WideDetect;
                it.DeepDetect = tp.DeepDetect;
                if (it.EntranceRangeM == 0) it.EntranceRangeM = tp.EntranceRangeM;
                if (it.LeashM == 0) it.LeashM = tp.LeashM;
                if (tp.LeashM == -1) it.IsLongLeash = true;
                if (tp.IsTurret) it.IsTurret = true;
                if (tp.IsAsleep) it.IsAsleep = true;
                if (tp.HideOnDetect) it.HideOnDetect = true;
            }
            MobPercV1 sp = null;
            if (!sec3Perc.TryGetValue(it.Key, out sp) && it.GenInst != 0) {
                sec3Perc.TryGetValue((4UL << 32) | it.GenInst, out sp);
            }
            if (sp != null) {
                if (!string.IsNullOrEmpty(sp.SeeTier)) it.SeeTier = sp.SeeTier;
                if (sp.SeeVal > 0) it.SeeVal = sp.SeeVal;
                if (sp.AllAround) it.AllAround = true;
                if (sp.TrueSeeing) it.TrueSeeing = true;
                if (!string.IsNullOrEmpty(sp.HearTier)) it.HearTier = sp.HearTier;
                if (sp.HearVal > 0) it.HearVal = sp.HearVal;
                if (sp.IgnoresNoise) it.IgnoresNoise = true;
                if (sp.WideDetect) it.WideDetect = true;
                if (sp.DeepDetect) it.DeepDetect = true;
                if (sp.EntranceRangeM != 0) { it.EntranceRangeM = sp.EntranceRangeM; if (sp.EntranceRangeM == -1) it.IsManualAmbush = true; }
                if (sp.TriggerFriends) it.HasPackLink = true;
                if (sp.LeashM != 0) { it.LeashM = sp.LeashM; if (sp.LeashM == -1) it.IsLongLeash = true; }
                if (sp.IsTurret) it.IsTurret = true;
                if (sp.IsAsleep) it.IsAsleep = true;
                if (sp.HideOnDetect) it.HideOnDetect = true;
            }
        }

        res.Mobs = items;
        return res;
    }

    public static bool IsReachableWithoutEdge(int startCell, int targetCell, Dictionary<int, List<int>> cellAdj, HashSet<long> blockedEdges) {
        if (startCell == targetCell) return true;
        if (!cellAdj.ContainsKey(startCell) || !cellAdj.ContainsKey(targetCell)) return false;
        var vis = new HashSet<int> { startCell };
        var q = new Queue<int>();
        q.Enqueue(startCell);
        while (q.Count > 0) {
            int u = q.Dequeue();
            List<int> nbs; if (!cellAdj.TryGetValue(u, out nbs)) continue;
            foreach (int v in nbs) {
                long ek = ((long)Math.Min(u, v) << 32) | (uint)Math.Max(u, v);
                if (blockedEdges != null && blockedEdges.Contains(ek)) continue;
                if (v == targetCell) return true;
                if (vis.Add(v)) q.Enqueue(v);
            }
        }
        return false;
    }

    public static bool WouldCreateCycle(string fromId, string toId, Dictionary<string, HashSet<string>> reqGraph) {
        if (fromId == toId) return true;
        var vis = new HashSet<string> { toId };
        var q = new Queue<string>();
        q.Enqueue(toId);
        while (q.Count > 0) {
            string cur = q.Dequeue();
            HashSet<string> deps; if (!reqGraph.TryGetValue(cur, out deps)) continue;
            foreach (string d in deps) {
                if (d == fromId) return true;
                if (vis.Add(d)) q.Enqueue(d);
            }
        }
        return false;
    }

    // V6 Multi-Block Quest Merger with Automatic Local vs. World (bx*160, by*160) Alignment + Header BlockLinks Cross-Seam Stitching!
    public static List<ScriptKwV1> ScriptKeywords(byte[] blk, BlockExtractV2 ext, int reg, int bx, int by, SkipBagDel skip, FlattenBagDel flatten) {
        var outL = new List<ScriptKwV1>();
        if (blk == null || ext == null || skip == null || flatten == null) return outL;
        uint sig24 = (((uint)reg & 0xF) << 20) | (((uint)bx & 0xFF) << 12) | (((uint)by & 0xFF) << 4);
        uint hi01 = 0x01000000u | sig24, hi04 = 0x04000000u | sig24;
        int sec3 = -1;
        for (int i = 4; i <= blk.Length - 24; i++) {
            uint m = BitConverter.ToUInt32(blk, i);
            if (m == 0x040FFFF0u) { sec3 = i + 24; i += 20; }
            else if (m == 0x04000000u) {
                uint sH = BitConverter.ToUInt32(blk, i + 8), dH = BitConverter.ToUInt32(blk, i + 16);
                if ((sH == hi01 || sH == hi04) && (dH == hi01 || dH == hi04)) { sec3 = i + 24; i += 23; }
            }
        }
        if (sec3 < 0) return outL;
        var filt = new HashSet<string> { "DungeonEvent_ScriptedEventKeyword", "DungeonEvent_SourceKeyword", "LinkTarget_Name" };
        var adj = ext.Adj ?? new Dictionary<ulong, List<ulong>>();
        Func<ulong, bool> isControllerName = (k) => { string n; return ext.NodeNames.TryGetValue(k, out n) && (n.IndexOf("Generator", StringComparison.OrdinalIgnoreCase) >= 0 || n.IndexOf("LeverMaster", StringComparison.OrdinalIgnoreCase) >= 0 || n.IndexOf("DMText", StringComparison.OrdinalIgnoreCase) >= 0); };
        Func<string, string> kindOf = (n) => {
            if (string.IsNullOrEmpty(n)) return "script";
            string lo = n.ToLowerInvariant();
            if (lo.StartsWith("mn_")) return "kill";
            if (lo.StartsWith("npc_")) return "talk";
            return "interact";
        };
        int q = sec3;
        while (q <= blk.Length - 12) {
            uint inst = BitConverter.ToUInt32(blk, q), h = BitConverter.ToUInt32(blk, q + 4);
            if ((h == hi01 || h == hi04) && inst > 0 && inst <= 0x100000) {
                int be = q + 8; bool ok = false;
                try { ok = skip(blk, ref be, 0); } catch { ok = false; }
                if (ok && be > q + 10) {
                    List<KeyValuePair<string, string>> leaves = null;
                    try { leaves = flatten(blk, q + 8, filt, null); } catch { leaves = null; }
                    if (leaves != null) {
                        var kws = leaves.Where(l => l.Key != "LinkTarget_Name").Select(l => l.Value.Trim('"')).Where(s => s.Length >= 2).Distinct().ToList();
                        var tgts = leaves.Where(l => l.Key == "LinkTarget_Name").Select(l => l.Value.Trim('"')).Distinct().Take(12).ToList();
                        ulong key = ((ulong)(h >> 24) << 32) | inst;
                        foreach (string kw in kws) {
                            var rec = new ScriptKwV1 { Key = key, Keyword = kw, Targets = tgts };
                            // BFS over Section-2 links: nearest localized node; never route THROUGH controller hubs (>= 6 partners)
                            var vis = new HashSet<ulong> { key };
                            var frontier = new List<ulong> { key };
                            string nearestName = "";
                            PosAnchorV2 p0;
                            PosAnchorV2 weakSelf = null;
                            if (ext.NodePos.TryGetValue(key, out p0)) {
                                if (p0.Precision == "exact" || p0.Precision == "room") { rec.HasPos = true; rec.X = p0.X; rec.Y = p0.Y; rec.Z = p0.Z; rec.Precision = p0.Precision; rec.Hops = 0; }
                                else weakSelf = p0;   // ID-bracket guess: only used if no better-localized linked node exists
                            }
                            for (int hop = 1; hop <= 4 && frontier.Count > 0; hop++) {
                                var next = new List<ulong>();
                                PosAnchorV2 bestP = null; ulong bestK = 0; int bestScore = int.MaxValue;
                                foreach (ulong f in frontier) {
                                    List<ulong> nbs; if (!adj.TryGetValue(f, out nbs)) continue;
                                    if (f != key && nbs.Distinct().Count() >= 6) continue;
                                    foreach (ulong nb in nbs) {
                                        if (!vis.Add(nb)) continue;
                                        next.Add(nb);
                                        string nm; bool named = ext.NodeNames.TryGetValue(nb, out nm) && !isControllerName(nb);
                                        if (named && nearestName.Length == 0) nearestName = nm;
                                        PosAnchorV2 pa;
                                        if (!rec.HasPos && ext.NodePos.TryGetValue(nb, out pa)) {
                                            int sc = (pa.Precision == "exact" ? 0 : (pa.Precision == "room" ? 1 : 2)) + (named ? 0 : 3);
                                            if (sc < bestScore) { bestScore = sc; bestP = pa; bestK = nb; }
                                        }
                                    }
                                }
                                if (!rec.HasPos && bestP != null && (bestP.Precision == "exact" || bestP.Precision == "room" || weakSelf == null)) { rec.HasPos = true; rec.X = bestP.X; rec.Y = bestP.Y; rec.Z = bestP.Z; rec.Precision = bestP.Precision; rec.Hops = hop; }
                                if (rec.HasPos && nearestName.Length > 0) break;
                                frontier = next;
                            }
                            if (!rec.HasPos && weakSelf != null) { rec.HasPos = true; rec.X = weakSelf.X; rec.Y = weakSelf.Y; rec.Z = weakSelf.Z; rec.Precision = weakSelf.Precision; rec.Hops = 0; }
                            rec.Via = nearestName; rec.Kind = kindOf(nearestName);
                            outL.Add(rec);
                        }
                    }
                    q = be; continue;
                }
            }
            q++;
        }
        return outL;
    }

    public static BlockExtractV2 MergeBlocksForQuest(List<BlockExtractV2> blockExts, double gMinX, double gMaxX, double gMinY, double gMaxY) {
        var merged = new BlockExtractV2();
        if (blockExts == null || blockExts.Count == 0) return merged;
        bool isFallbackGeom = (gMaxX - gMinX < 1.0 && gMaxY - gMinY < 1.0);
        int nB = blockExts.Count;
        var offX = new double[nB];
        var offY = new double[nB];
        var fitsGeom = new bool[nB];
        var idxByDid = new Dictionary<uint, int>();

        for (int i = 0; i < nB; i++) {
            var b = blockExts[i];
            idxByDid[b.BlockDid] = i;
            double wx0 = b.Bx * 160.0, wy0 = b.By * 160.0;
            if (isFallbackGeom) {
                offX[i] = (nB > 1) ? wx0 : 0.0;
                offY[i] = (nB > 1) ? wy0 : 0.0;
                fitsGeom[i] = false;
                continue;
            }
            int hitsLocal = 0, hitsWorld = 0;
            int lim = Math.Min(b.Entities01.Count, 250);
            for (int j = 0; j < lim; j++) {
                var e = b.Entities01[j];
                if (e.X >= gMinX - 45.0 && e.X <= gMaxX + 45.0 && e.Y >= gMinY - 45.0 && e.Y <= gMaxY + 45.0) hitsLocal++;
                if ((e.X + wx0) >= gMinX - 45.0 && (e.X + wx0) <= gMaxX + 45.0 && (e.Y + wy0) >= gMinY - 45.0 && (e.Y + wy0) <= gMaxY + 45.0) hitsWorld++;
            }
            if (hitsLocal == 0 && hitsWorld == 0) {
                foreach (var pa in b.NodePos.Values.Take(100)) {
                    if (pa.X >= gMinX - 45.0 && pa.X <= gMaxX + 45.0 && pa.Y >= gMinY - 45.0 && pa.Y <= gMaxY + 45.0) hitsLocal++;
                    if ((pa.X + wx0) >= gMinX - 45.0 && (pa.X + wx0) <= gMaxX + 45.0 && (pa.Y + wy0) >= gMinY - 45.0 && (pa.Y + wy0) <= gMaxY + 45.0) hitsWorld++;
                }
            }
            bool boxWorldHit = (wx0 + 160.0 + 45.0 >= gMinX && wx0 - 45.0 <= gMaxX && wy0 + 160.0 + 45.0 >= gMinY && wy0 - 45.0 <= gMaxY);
            if (hitsWorld > hitsLocal || (hitsWorld == 0 && hitsLocal == 0 && boxWorldHit && (gMinX > 260.0 || gMinY > 260.0))) {
                offX[i] = wx0; offY[i] = wy0; fitsGeom[i] = (hitsWorld > 0 || boxWorldHit);
            } else {
                offX[i] = 0.0; offY[i] = 0.0; fitsGeom[i] = (hitsLocal > 0 || i == 0);
            }
        }

        // Cross-block Header BlockLinks seam anchor table: (minDid, maxDid, linkType) -> list of anchored world positions!
        var seamAnchors = new Dictionary<string, List<PosAnchorV2>>();
        if (nB > 1) {
            for (int i = 0; i < nB; i++) {
                var b = blockExts[i];
                if (!fitsGeom[i]) continue;
                foreach (var hbl in b.HeaderBlockLinks) {
                    if (!idxByDid.ContainsKey(hbl.FromBlock) || !idxByDid.ContainsKey(hbl.ToBlock)) continue;
                    PosAnchorV2 pa;
                    if (b.NodePos.TryGetValue(hbl.EntityKey, out pa)) {
                        uint loD = Math.Min(hbl.FromBlock, hbl.ToBlock), hiD = Math.Max(hbl.FromBlock, hbl.ToBlock);
                        string sk = loD.ToString("X8") + ":" + hiD.ToString("X8") + ":" + hbl.LinkType.ToString("X");
                        List<PosAnchorV2> lst;
                        if (!seamAnchors.TryGetValue(sk, out lst)) { lst = new List<PosAnchorV2>(); seamAnchors[sk] = lst; }
                        lst.Add(new PosAnchorV2 { X = pa.X + offX[i], Y = pa.Y + offY[i], Z = pa.Z, Precision = "room" });
                    }
                }
            }
        }

        int clusterBase = 0;
        for (int i = 0; i < nB; i++) {
            var b = blockExts[i];
            ulong bMask = ((ulong)(uint)(i + 1)) << 40;
            double ox = offX[i], oy = offY[i];
            bool fit = fitsGeom[i];

            var localSeamPos = new Dictionary<ulong, PosAnchorV2>();
            if (seamAnchors.Count > 0) {
                foreach (var hbl in b.HeaderBlockLinks) {
                    if (!idxByDid.ContainsKey(hbl.FromBlock) || !idxByDid.ContainsKey(hbl.ToBlock)) continue;
                    if (b.NodePos.ContainsKey(hbl.EntityKey)) continue;
                    uint loD = Math.Min(hbl.FromBlock, hbl.ToBlock), hiD = Math.Max(hbl.FromBlock, hbl.ToBlock);
                    string sk = loD.ToString("X8") + ":" + hiD.ToString("X8") + ":" + hbl.LinkType.ToString("X");
                    List<PosAnchorV2> lst;
                    if (seamAnchors.TryGetValue(sk, out lst) && lst.Count > 0 && !localSeamPos.ContainsKey(hbl.EntityKey)) {
                        localSeamPos[hbl.EntityKey] = new PosAnchorV2 {
                            X = lst.Average(a => a.X), Y = lst.Average(a => a.Y), Z = lst.Average(a => a.Z), Precision = "room"
                        };
                    }
                }
            }

            foreach (var kv in b.NodePos) {
                if (fit) merged.NodePos[bMask | kv.Key] = new PosAnchorV2 { X = kv.Value.X + ox, Y = kv.Value.Y + oy, Z = kv.Value.Z, Precision = kv.Value.Precision };
            }
            if (fit) {
                foreach (var lw in b.LeverDoorWires) {
                    merged.LeverDoorWires.Add(new GateWireV2 {
                        SrcKey = bMask | lw.SrcKey, DstKey = bMask | lw.DstKey,
                        SrcX = lw.SrcX + ox, SrcY = lw.SrcY + oy, SrcZ = lw.SrcZ, SrcPrec = lw.SrcPrec,
                        DstX = lw.DstX + ox, DstY = lw.DstY + oy, DstZ = lw.DstZ, DstPrec = lw.DstPrec,
                        Kind = lw.Kind, IsMulti = lw.IsMulti
                    });
                }
            }
            int maxCl = 0;
            foreach (var m in b.Mobs) {
                if (m.ClusterId > maxCl) maxCl = m.ClusterId;
                var cm = new MobItemV2 {
                    Key = bMask | m.Key, EntityType = m.EntityType, Inst = m.Inst, GenInst = m.GenInst,
                    RawName = m.RawName, CleanName = m.CleanName,
                    IsBoss = m.IsBoss, IsAmbush = m.IsAmbush, IsOptional = m.IsOptional,
                    IsEpicOnly = m.IsEpicOnly, IsHeroicOnly = m.IsHeroicOnly, IsHardPlus = m.IsHardPlus, IsElitePlus = m.IsElitePlus,
                    IsAutoScaling = m.IsAutoScaling, IsDoorSpawn = m.IsDoorSpawn,
                    IsWaveMob = m.IsWaveMob, IsExcludeConquest = m.IsExcludeConquest, ContentPhase = m.ContentPhase,
                    IsTurret = m.IsTurret, IsAsleep = m.IsAsleep, HasPackLink = m.HasPackLink,
                    IsManualAmbush = m.IsManualAmbush, IsLongLeash = m.IsLongLeash, IsNoReaper = m.IsNoReaper,
                    SeeTier = m.SeeTier, SeeVal = m.SeeVal, AllAround = m.AllAround, TrueSeeing = m.TrueSeeing,
                    HearTier = m.HearTier, HearVal = m.HearVal, IgnoresNoise = m.IgnoresNoise,
                    WideDetect = m.WideDetect, DeepDetect = m.DeepDetect,
                    EntranceRangeM = m.EntranceRangeM, LeashM = m.LeashM, HideOnDetect = m.HideOnDetect,
                    IsSec3Behav = m.IsSec3Behav, IsSec1Combat01 = m.IsSec1Combat01, IsEncMap = m.IsEncMap,
                    IsGateKeeper = m.IsGateKeeper,
                    Precision = m.Precision, HasPos = m.HasPos, X = m.X, Y = m.Y, Z = m.Z,
                    ClusterId = clusterBase + m.ClusterId
                };
                foreach (ulong dk in m.UnlocksDoorKeys) cm.UnlocksDoorKeys.Add(bMask | dk);
                if (cm.HasPos && fit) {
                    cm.X += ox; cm.Y += oy;
                } else if (!cm.HasPos) {
                    PosAnchorV2 sp;
                    if (localSeamPos.TryGetValue(m.Key, out sp) || (m.GenInst != 0 && localSeamPos.TryGetValue((4UL << 32) | m.GenInst, out sp))) {
                        cm.HasPos = true; cm.X = sp.X; cm.Y = sp.Y; cm.Z = sp.Z; cm.Precision = "room";
                        merged.BlockLinkBridgedCount++;
                    }
                } else if (!fit) {
                    cm.HasPos = false; cm.Precision = "unlocalized";
                }
                merged.Mobs.Add(cm);
            }
            clusterBase += maxCl + 1;

            if (b.DaDisabled) merged.DaDisabled = true;
            if (b.DaGreen > 0 && merged.DaGreen == 0) { merged.DaGreen = b.DaGreen; merged.DaYellow = b.DaYellow; merged.DaOrange = b.DaOrange; merged.DaRed = b.DaRed; }
            merged.NoReaperMobCount += b.NoReaperMobCount;
            merged.WaveGenCount += b.WaveGenCount;
            merged.StoryPhaseNpcCount += b.StoryPhaseNpcCount;
            merged.DebugLeversFilteredCount += b.DebugLeversFilteredCount;
            merged.PersistOpenGateCount += b.PersistOpenGateCount;
        }
        return merged;
    }
}
'@
}

$questDir = Join-Path $RepoRoot "JavaScript\Map_Data\quests"
$chunkFiles = @(Get-ChildItem $questDir -Filter "*.js" | Sort-Object Name)
if ($PackFilter) {
    $allowSet = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    foreach ($pf in ($PackFilter -split ',')) { [void]$allowSet.Add(($pf.Trim() -replace '\.js$','')) }
    $chunkFiles = @($chunkFiles | Where-Object { $allowSet.Contains($_.BaseName) })
}
$questFilterSet = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
if ($Quests) {
    foreach ($qf in ($Quests -split ',')) { $t = $qf.Trim(); if ($t) { [void]$questFilterSet.Add($t) } }
}

$tmplPerc = [QuestPlacementExtractorV8]::BuildTemplatePerceptionCache($DdoPath)
Write-Host ("Loaded {0} monster species perception templates from client_gamelogic.dat" -f $tmplPerc.Count)

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$blockExtractCache = @{}

$statQuests = 0; $statEnriched = 0; $statCustomLayout = 0; $statNoBlock = 0
$statTotalMobs = 0; $statExact = 0; $statRoom = 0; $statBracket = 0; $statEst = 0; $statAmbush = 0
$statEpicOnly = 0; $statHeroicOnly = 0; $statHardPlus = 0; $statElitePlus = 0; $statAutoScaling = 0; $statDoorSpawn = 0; $statStoryPhaseNpcs = 0; $statDebugLeversFiltered = 0; $statPersistOpenGates = 0; $statWaveGens = 0; $statLink0BRescued = 0; $statGenNameInherited = 0; $statDeepBfs = 0; $statBracket01 = 0
$statClassicLinks = 0; $statSec1Patrol04 = 0; $statSec1Combat01 = 0; $statCrossSeam = 0; $statNoReaper = 0; $statMapNoteAnchors = 0; $statTeleportAnchors = 0; $statBlockLinkBridged = 0; $statMultiBlockQuests = 0; $statSecondaryBlocksScanned = 0; $statDirect70 = 0
$statSec3Behav = 0; $statEncMap = 0; $statCustomDaQuests = 0; $statDaDisabledQuests = 0
$statEncPins = 0; $statLeverPinsAdded = 0; $statLeverGatesWired = 0; $statEncGatesWired = 0; $statQuestsWithGates = 0
$statControllerHubs = 0; $statTier4PoolExtended = 0; $statKwQuests = 0; $statKwTotal = 0; $statKwAnchored = 0

# Offline compiler cache for Section-3 script keywords (kept out of public client JS chunks to avoid +730 KB bloat & raw internal IDs)
$kwCachePath = Join-Path $RepoRoot "wiki_exports\quest_script_keywords.json"
$kwCacheOut = @{}
if (($PackFilter -or $questFilterSet.Count -gt 0) -and (Test-Path $kwCachePath)) {
    $prevKw = $ser.DeserializeObject([IO.File]::ReadAllText($kwCachePath, [Text.Encoding]::UTF8))
    if ($prevKw -is [System.Collections.IDictionary]) {
        foreach ($pk in $prevKw.Keys) { $kwCacheOut[[string]$pk] = $prevKw[$pk] }
    }
}

$skipBagFn = [System.Delegate]::CreateDelegate([SkipBagDel], $core.Eng, "SkipPropertyBagBody")
$decodeBagFn = [System.Delegate]::CreateDelegate([DecodeBagDel], $core.Eng, "DecodePropertyBag")
$flattenFn = [System.Delegate]::CreateDelegate([FlattenBagDel], $core.Eng, "FlattenPropertyBag")
$blockKwCache = @{}
$readDid70Fn = [System.Func[uint32,string[]]]{
    param([uint32]$d70)
    $d79 = ([uint32](($d70 -band 0x00FFFFFF) -bor 0x79000000))
    if (-not $core.GameLogic.ByDid.ContainsKey($d79)) { return $null }
    $b79 = $core.GameLogic.ReadDid($core.GlFs, $d79)
    if (-not $b79 -or $b79.Length -lt 8) { return $null }
    $cls = [uint32]0
    if ($core.GameLogic.ByDid.ContainsKey($d70)) {
        $b70 = $core.GameLogic.ReadDid($core.GlFs, $d70)
        if ($b70 -and $b70.Length -ge 8) { $cls = [BitConverter]::ToUInt32($b70, 4) }
    }
    $sp = 4
    if (-not $core.Eng.SkipPropertyBagBody($b79, [ref]$sp, 0)) { return $null }
    $bag = $core.Eng.DecodePropertyBag($b79, 4, $core.LocFs)
    $flat = New-Object 'System.Collections.Generic.List[string]'
    $flat.Add($cls.ToString())
    foreach ($pr in $bag) { $flat.Add($pr.Key); $flat.Add($pr.Value) }
    return $flat.ToArray()
}

Write-Host ("Processing {0} quest pack chunks (DryRun={1})..." -f $chunkFiles.Count, $DryRun.IsPresent)

foreach ($cf in $chunkFiles) {
    $rawJs = [IO.File]::ReadAllText($cf.FullName, [Text.Encoding]::UTF8)
    $mIdx = $rawJs.IndexOf('__ddoRegisterQuestMapChunk(')
    if ($mIdx -lt 0) { continue }
    $jStart = $rawJs.IndexOf('{', $mIdx)
    $closeCall = $rawJs.LastIndexOf(');')
    $jEnd = if ($closeCall -gt $jStart) { $rawJs.LastIndexOf('}', $closeCall) } else { $rawJs.LastIndexOf('}') }
    if ($jStart -lt 0 -or $jEnd -le $jStart) { continue }

    $chunkObj = $ser.DeserializeObject($rawJs.Substring($jStart, $jEnd - $jStart + 1))
    $geoms = $chunkObj["geometries"]
    $questsObj = $chunkObj["quests"]
    if (-not $geoms -or -not $questsObj) { continue }

    $chunkDirty = $false

    foreach ($qName in @($questsObj.Keys | Sort-Object)) {
        if ($questFilterSet.Count -gt 0 -and -not $questFilterSet.Contains($qName)) { continue }
        $statQuests++
        $q = $questsObj[$qName]
        $isCustomLayout = ($q.ContainsKey("custom_Layout") -and [bool]$q["custom_Layout"])
        if ($isCustomLayout) { $statCustomLayout++ }
        if ($q.ContainsKey("curated")) { [void]$q.Remove("curated"); $chunkDirty = $true }

        $qa = $null
        if ($questAuditByName.ContainsKey($qName)) { $qa = $questAuditByName[$qName] }
        else {
            $nk = Normalize-DdoName $qName
            if ($questAuditByNorm.ContainsKey($nk)) { $qa = $questAuditByNorm[$nk] }
        }
        if (-not $qa) { $statNoBlock++; continue }

        $reg = [int]$qa["region"]
        if (-not $core.CellByReg.ContainsKey($reg)) { $statNoBlock++; continue }

        $gKey = if ($q.ContainsKey("geom_Ref") -and $q["geom_Ref"]) { [string]$q["geom_Ref"] } else { [string]$q["id"] }
        if (-not $geoms.ContainsKey($gKey)) { continue }
        $geom = $geoms[$gKey]
        $rawCells = $geom["cells"]
        if (-not $rawCells -or $rawCells.Count -eq 0) { continue }

        $gWidth = [double]$geom["width"]; $gHeight = [double]$geom["height"]
        $gScale = if ($geom.ContainsKey("scale") -and [double]$geom["scale"] -gt 0.01) { [double]$geom["scale"] } else { 2.0 }

        $cellList = New-Object System.Collections.ArrayList
        $cellById = @{}
        $cellAdj = New-Object 'System.Collections.Generic.Dictionary[int,System.Collections.Generic.List[int]]'
        $gMinX = 1e18; $gMaxX = -1e18; $gMinY = 1e18; $gMaxY = -1e18; $gMinZ = 1e18; $gMaxZ = -1e18
        foreach ($rc in $rawCells) {
            if ($rc -is [System.Collections.IList]) {
                $cid = [int]$rc[0]; $cu = [double]$rc[1]; $cv = [double]$rc[2]
                $cx = [double]$rc[3]; $cy = [double]$rc[4]; $cz = [double]$rc[5]
                $nbrs = New-Object 'System.Collections.Generic.List[int]'
                if ($rc.Count -gt 6 -and $rc[6]) { foreach ($nb in $rc[6]) { $nbrs.Add([int]$nb) } }
                $cObj = [pscustomobject]@{ id=$cid; u=$cu; v=$cv; x=$cx; y=$cy; z=$cz; nbrs=$nbrs }
                [void]$cellList.Add($cObj); $cellById[$cid] = $cObj; $cellAdj[$cid] = $nbrs
                if ($cx -lt $gMinX) { $gMinX = $cx }; if ($cx -gt $gMaxX) { $gMaxX = $cx }
                if ($cy -lt $gMinY) { $gMinY = $cy }; if ($cy -gt $gMaxY) { $gMaxY = $cy }
                if ($cz -lt $gMinZ) { $gMinZ = $cz }; if ($cz -gt $gMaxZ) { $gMaxZ = $cz }
            } elseif ($rc -is [System.Collections.IDictionary]) {
                $cid = [int]$rc["id"]; $cu = [double]$rc["u"]; $cv = [double]$rc["v"]
                $cx = [double]$rc["x"]; $cy = [double]$rc["y"]; $cz = [double]$rc["z"]
                $nbrs = New-Object 'System.Collections.Generic.List[int]'
                if ($rc["nbrs"]) { foreach ($nb in $rc["nbrs"]) { $nbrs.Add([int]$nb) } }
                $cObj = [pscustomobject]@{ id=$cid; u=$cu; v=$cv; x=$cx; y=$cy; z=$cz; nbrs=$nbrs }
                [void]$cellList.Add($cObj); $cellById[$cid] = $cObj; $cellAdj[$cid] = $nbrs
                if ($cx -lt $gMinX) { $gMinX = $cx }; if ($cx -gt $gMaxX) { $gMaxX = $cx }
                if ($cy -lt $gMinY) { $gMinY = $cy }; if ($cy -gt $gMaxY) { $gMaxY = $cy }
                if ($cz -lt $gMinZ) { $gMinZ = $cz }; if ($cz -gt $gMaxZ) { $gMaxZ = $cz }
            }
        }
        if ($cellList.Count -eq 0) { continue }

        # V6 Multi-Block Extraction: scan primaryBlock + ALL secondary blocks[] for this quest!
        $blkDids = New-Object 'System.Collections.Generic.List[uint32]'
        $seenBd = New-Object 'System.Collections.Generic.HashSet[uint32]'
        $pBd = [Convert]::ToUInt32(([string]$qa["primaryBlock"]).Substring(2), 16)
        if ($seenBd.Add($pBd)) { $blkDids.Add($pBd) }
        if ($qa.ContainsKey("blocks") -and $qa["blocks"]) {
            foreach ($bs in $qa["blocks"]) {
                if (-not $bs) { continue }
                $bVal = [Convert]::ToUInt32(([string]$bs).Substring(2), 16)
                if ($seenBd.Add($bVal)) { $blkDids.Add($bVal) }
            }
        }
        if ($blkDids.Count -gt 1) { $statMultiBlockQuests++; $statSecondaryBlocksScanned += ($blkDids.Count - 1) }

        $blockExts = New-Object 'System.Collections.Generic.List[BlockExtractV2]'
        $questKwBlocks = New-Object System.Collections.ArrayList
        foreach ($bd in $blkDids) {
            $cacheKey = "${reg}:${bd}"
            $bExt = $null
            if ($blockExtractCache.ContainsKey($cacheKey)) {
                $bExt = $blockExtractCache[$cacheKey]
            } else {
                $bx = [int](($bd -shr 8) -band 0xFF); $by = [int]($bd -band 0xFF)
                $effReg = $reg; $effBd = $bd
                $blk = $core.CellByReg[$effReg].ReadDid($core.CellFsByReg[$effReg], $effBd)
                if (-not $blk) {
                    foreach ($altR in @(1, 2, 3, 4)) {
                        if (-not $core.CellByReg.ContainsKey($altR)) { continue }
                        $candBd = [uint32](([int64]0x80200000L) -bor ([int64]($altR -shl 16)) -bor ([int64]($bd -band 0xFFFF)))
                        if ($core.CellByReg[$altR].ByDid.ContainsKey($candBd)) {
                            $blk = $core.CellByReg[$altR].ReadDid($core.CellFsByReg[$altR], $candBd)
                            if ($blk) { $effReg = $altR; $effBd = $candBd; break }
                        }
                    }
                }
                if ($blk) {
                    $bPinKey = "${effReg}:${bx}:${by}"
                    $pxArr = $null; $pyArr = $null; $pzArr = $null; $plArr = $null
                    if ($pinsByBlock.ContainsKey($bPinKey)) {
                        $bpl = $pinsByBlock[$bPinKey]
                        $nP = $bpl.Count
                        $pxArr = New-Object double[] $nP; $pyArr = New-Object double[] $nP
                        $pzArr = New-Object double[] $nP; $plArr = New-Object string[] $nP
                        for ($pi = 0; $pi -lt $nP; $pi++) {
                            $pxArr[$pi] = [double]$bpl[$pi].X; $pyArr[$pi] = [double]$bpl[$pi].Y
                            $pzArr[$pi] = [double]$bpl[$pi].Z; $plArr[$pi] = [string]$bpl[$pi].LabelText
                        }
                    }
                    $bExt = [QuestPlacementExtractorV8]::ExtractBlock($blk, $effReg, $bx, $by, $skipBagFn, $decodeBagFn, $core.LocFs, $readDid70Fn, $pxArr, $pyArr, $pzArr, $plArr, $did70NameCache, $monNames, $tmplPerc)
                    $statClassicLinks += $bExt.ClassicLinkCount
                    $statSec1Patrol04 += $bExt.Sec1Patrol04Count
                    $statSec1Combat01 += $bExt.Sec1Combat01Count
                    $statCrossSeam += $bExt.CrossSeamStubs
                    $statNoReaper += $bExt.NoReaperMobCount
                    $statMapNoteAnchors += $bExt.MapNoteAnchorCount
                    $statTeleportAnchors += $bExt.TeleportAnchorCount
                    $statDirect70 += $bExt.Direct70MobCount
                    $statSec3Behav += $bExt.Sec3BehavMobCount
                    $statEncMap += $bExt.EncMapMobCount
                    $statLink0BRescued += $bExt.Link0BRescuedCount
                    $statGenNameInherited += $bExt.GenNameInheritedCount
                    $statDeepBfs += $bExt.DeepBfsAnchorCount
                    $statBracket01 += $bExt.Bracket01AnchorCount
                    $statWaveGens += $bExt.WaveGenCount
                    $statStoryPhaseNpcs += $bExt.StoryPhaseNpcCount
                    $statDebugLeversFiltered += $bExt.DebugLeversFilteredCount
                    $statPersistOpenGates += $bExt.PersistOpenGateCount
                    $statControllerHubs += $bExt.ControllerHubCount
                }
                $blockExtractCache[$cacheKey] = $bExt
                if ($bExt -and $blk) {
                    $kwL = [QuestPlacementExtractorV8]::ScriptKeywords($blk, $bExt, $effReg, $bx, $by, $skipBagFn, $flattenFn)
                    $blockKwCache[$cacheKey] = [pscustomobject]@{ bx = $bx; by = $by; kws = $kwL }
                }
            }
            if ($bExt) { $blockExts.Add($bExt) }
            if ($blockKwCache.ContainsKey($cacheKey)) { [void]$questKwBlocks.Add($blockKwCache[$cacheKey]) }
        }
        if ($blockExts.Count -eq 0) { $statNoBlock++; continue }
        $ext = [QuestPlacementExtractorV8]::MergeBlocksForQuest($blockExts, $gMinX, $gMaxX, $gMinY, $gMaxY)
        $statBlockLinkBridged += $ext.BlockLinkBridgedCount
        # Ensure cellAdj is undirected for clean reachability checks
        foreach ($cObj in $cellList) {
            foreach ($nb in @($cObj.nbrs)) {
                if ($cellAdj.ContainsKey($nb) -and -not $cellAdj[$nb].Contains($cObj.id)) { $cellAdj[$nb].Add($cObj.id) }
            }
        }
        if ($q.ContainsKey("teleport_Links") -and $q["teleport_Links"]) {
            foreach ($tp in $q["teleport_Links"]) {
                $fc = [int]$tp["from_Cell"]; $tc = [int]$tp["to_Cell"]
                if ($cellAdj.ContainsKey($fc) -and $cellAdj.ContainsKey($tc)) {
                    if (-not $cellAdj[$fc].Contains($tc)) { $cellAdj[$fc].Add($tc) }
                    if (-not ($tp.ContainsKey("one_Way") -and [bool]$tp["one_Way"])) {
                        if (-not $cellAdj[$tc].Contains($fc)) { $cellAdj[$tc].Add($fc) }
                    }
                }
            }
        }

        # Idempotent cleanup: strip any previous auto-generated enc_* / autolever_* nodes
        $existingNodes = New-Object System.Collections.ArrayList
        $strippedIds = New-Object 'System.Collections.Generic.HashSet[string]'
        foreach ($nd in $q["nodes"]) {
            $nid = [string]$nd["id"]
            if (-not $isCustomLayout -and (($nid -match '^enc_\d+$' -and $nd["type"] -eq "encounter") -or ($nid -match '^autolever_\d+$' -and $nd["type"] -eq "lever"))) {
                [void]$strippedIds.Add($nid)
                continue
            }
            [void]$existingNodes.Add($nd)
        }
        if ($strippedIds.Count -gt 0) {
            foreach ($nd in $existingNodes) {
                $hadStrippedReq = $false
                foreach ($rf in @("requires", "requires_Any", "unlocks")) {
                    if (([System.Collections.IDictionary]$nd).Contains($rf) -and $nd[$rf]) {
                        $keptList = New-Object 'System.Collections.Generic.List[string]'
                        foreach ($item in $nd[$rf]) {
                            $sv = [string]$item
                            if ($strippedIds.Contains($sv)) { if ($rf -eq "requires") { $hadStrippedReq = $true } }
                            else { $keptList.Add($sv) }
                        }
                        if ($keptList.Count -gt 0) { $nd[$rf] = $keptList.ToArray() } else { [void]$nd.Remove($rf) }
                    }
                }
                if ($hadStrippedReq -and $nd["type"] -eq "door" -and -not (([System.Collections.IDictionary]$nd).Contains("requires"))) {
                    $nd["door_Kind"] = "closed"
                    $nd["interact_Sec"] = 3.0
                    $nd["label"] = "Door / Gate"
                    $nd["detail"] = "Door / Gate"
                }
            }
        }

        $startCell = $cellList[0].id
        $doorNodes = New-Object System.Collections.ArrayList
        $leverNodes = New-Object System.Collections.ArrayList
        $reqGraph = New-Object 'System.Collections.Generic.Dictionary[string,System.Collections.Generic.HashSet[string]]'
        foreach ($nd in $existingNodes) {
            $nid = [string]$nd["id"]
            if (($nd["type"] -eq "entrance" -or $nd["type"] -eq "start") -and $nd.ContainsKey("cell")) { $startCell = [int]$nd["cell"] }
            elseif ($nd["type"] -eq "door") { [void]$doorNodes.Add($nd) }
            elseif ($nd["type"] -eq "lever") { [void]$leverNodes.Add($nd) }
            foreach ($rf in @("requires", "requires_Any")) {
                if ($nd.ContainsKey($rf) -and $nd[$rf]) {
                    if (-not $reqGraph.ContainsKey($nid)) { $reqGraph[$nid] = New-Object 'System.Collections.Generic.HashSet[string]' }
                    foreach ($r in $nd[$rf]) { [void]$reqGraph[$nid].Add([string]$r) }
                }
            }
        }

        # Detect pocket-remapped Z coordinates (e.g., Bastion of Power: geom Z in [10..30] while raw .dat world Z is [-628..-444]!)
        $isPocketRemappedZ = $false
        $worldZMin = 1e18; $worldZMax = -1e18; $worldZCnt = 0
        foreach ($mb0 in $ext.Mobs) {
            if ($mb0.HasPos) {
                if ($mb0.Z -lt $worldZMin) { $worldZMin = $mb0.Z }
                if ($mb0.Z -gt $worldZMax) { $worldZMax = $mb0.Z }
                $worldZCnt++
            }
        }
        if ($worldZCnt -eq 0) {
            foreach ($e01 in $ext.Entities01) {
                if ($e01.Z -lt $worldZMin) { $worldZMin = $e01.Z }
                if ($e01.Z -gt $worldZMax) { $worldZMax = $e01.Z }
                $worldZCnt++
            }
        }
        if ($worldZCnt -gt 0 -and ($worldZMax -lt ($gMinZ - 40.0) -or $worldZMin -gt ($gMaxZ + 40.0))) {
            $isPocketRemappedZ = $true
        }
        $distinctPocketZs = @($cellList | ForEach-Object { [Math]::Round($_.z, 0) } | Sort-Object -Unique)

        # Pre-index vertical floor stacks so mobs/triggers snap to the walkable floor cell rather than ceiling air cells above it!
        $floorZAtXY = @{}
        foreach ($c in $cellList) {
            $xyk = ("{0}:{1}" -f [int][Math]::Round($c.x / 4.0), [int][Math]::Round($c.y / 4.0))
            if (-not $floorZAtXY.ContainsKey($xyk) -or $c.z -lt $floorZAtXY[$xyk]) { $floorZAtXY[$xyk] = $c.z }
        }

        # Compute exact per-pocket/per-Z-band local px/m scale & bounding box directly from adjacent cells!
        # Fixes multi-pocket composite maps (e.g. Bastion of Power: pocket scale=2.08 vs geom.scale=4.286) so
        # lifting the +/-12px cell-center clamp projects exact enemies to true sub-pixel coordinates!
        $localScaleByBand = @{}
        $pocketBBoxByBand = @{}
        $bandRatios = @{}
        foreach ($c in $cellList) {
            $bk = if ($isPocketRemappedZ) { [int][Math]::Round($c.z / 5.0) * 5 } else { 0 }
            if (-not $pocketBBoxByBand.ContainsKey($bk)) {
                $pocketBBoxByBand[$bk] = [pscustomobject]@{ uMin=$c.u; uMax=$c.u; vMin=$c.v; vMax=$c.v }
            } else {
                $bb = $pocketBBoxByBand[$bk]
                if ($c.u -lt $bb.uMin) { $bb.uMin = $c.u }; if ($c.u -gt $bb.uMax) { $bb.uMax = $c.u }
                if ($c.v -lt $bb.vMin) { $bb.vMin = $c.v }; if ($c.v -gt $bb.vMax) { $bb.vMax = $c.v }
            }
            if (-not $bandRatios.ContainsKey($bk)) { $bandRatios[$bk] = New-Object 'System.Collections.Generic.List[double]' }
            foreach ($nb in $c.nbrs) {
                if (-not $cellById.ContainsKey($nb)) { continue }
                $o = $cellById[$nb]
                if ($isPocketRemappedZ -and [Math]::Abs($o.z - $c.z) -gt 4.0) { continue }
                $dx = $o.x - $c.x; $dy = $o.y - $c.y
                $du = $o.u - $c.u; $dv = $o.v - $c.v
                if ([Math]::Abs($dx) -ge 2.0 -and [Math]::Abs($du) -lt 250.0) {
                    $r = $du / $dx
                    if ($r -gt 0.25 -and $r -lt 20.0) { $bandRatios[$bk].Add($r) }
                }
                if ([Math]::Abs($dy) -ge 2.0 -and [Math]::Abs($dv) -lt 250.0) {
                    $r = -$dv / $dy
                    if ($r -gt 0.25 -and $r -lt 20.0) { $bandRatios[$bk].Add($r) }
                }
            }
        }
        foreach ($bk in $bandRatios.Keys) {
            $rl = $bandRatios[$bk]
            if ($rl.Count -gt 0) {
                $rl.Sort()
                $localScaleByBand[$bk] = $rl[[int][Math]::Floor($rl.Count / 2)]
            } else {
                $localScaleByBand[$bk] = $gScale
            }
        }

        $snapWorldToMap = {
            param([double]$wx, [double]$wy, [double]$wz, [bool]$unclamped = $false)
            $bestC = $cellList[0]; $bestD = 1e18
            if ($isPocketRemappedZ) {
                # Map world Z linearly onto pocket Z bands, then match primarily by XY + pocket band
                $targetPZ = $gMinZ
                if ($worldZMax -gt $worldZMin + 1.0 -and $distinctPocketZs.Count -gt 1) {
                    $frac = [Math]::Max(0.0, [Math]::Min(1.0, ($wz - $worldZMin) / ($worldZMax - $worldZMin)))
                    $pIdx = [int][Math]::Round($frac * ($distinctPocketZs.Count - 1))
                    $targetPZ = [double]$distinctPocketZs[$pIdx]
                }
                foreach ($c in $cellList) {
                    $dx = $c.x - $wx; $dy = $c.y - $wy; $dzp = $c.z - $targetPZ
                    $d = $dx*$dx + $dy*$dy + $dzp*$dzp * 0.6
                    if ($d -lt $bestD) { $bestD = $d; $bestC = $c }
                }
                $bk = [int][Math]::Round($bestC.z / 5.0) * 5
                $lScale = if ($localScaleByBand.ContainsKey($bk)) { [double]$localScaleByBand[$bk] } else { $gScale }
                $maxOff = if ($unclamped) { [Math]::Max(36.0, $lScale * 22.0) } else { 18.0 }
                $du = [Math]::Max(-$maxOff, [Math]::Min($maxOff, ($wx - $bestC.x) * $lScale))
                $dv = [Math]::Max(-$maxOff, [Math]::Min($maxOff, -($wy - $bestC.y) * $lScale))
                $uLo = 8.0; $uHi = $gWidth - 8.0; $vLo = 8.0; $vHi = $gHeight - 8.0
                if ($pocketBBoxByBand.ContainsKey($bk)) {
                    $bb = $pocketBBoxByBand[$bk]
                    $uLo = [Math]::Max($uLo, $bb.uMin - 24.0); $uHi = [Math]::Min($uHi, $bb.uMax + 24.0)
                    $vLo = [Math]::Max($vLo, $bb.vMin - 24.0); $vHi = [Math]::Min($vHi, $bb.vMax + 24.0)
                }
                $pu = [Math]::Round([Math]::Max($uLo, [Math]::Min($uHi, $bestC.u + $du)), 1)
                $pv = [Math]::Round([Math]::Max($vLo, [Math]::Min($vHi, $bestC.v + $dv)), 1)
                $xyDist = [Math]::Sqrt(($bestC.x - $wx)*($bestC.x - $wx) + ($bestC.y - $wy)*($bestC.y - $wy))
                return [pscustomobject]@{ cell=$bestC.id; u=$pu; v=$pv; z=[Math]::Round($bestC.z, 1); dist=$xyDist; cObj=$bestC; lScale=$lScale }
            }
            foreach ($c in $cellList) {
                $dx = $c.x - $wx; $dy = $c.y - $wy; $dz = $c.z - $wz
                $xyk = ("{0}:{1}" -f [int][Math]::Round($c.x / 4.0), [int][Math]::Round($c.y / 4.0))
                $ceilPen = if ($floorZAtXY.ContainsKey($xyk) -and ($c.z - $floorZAtXY[$xyk]) -ge 7.5 -and ($c.z - $floorZAtXY[$xyk]) -le 24.0 -and $c.nbrs.Count -le 5) { 45.0 } else { 0.0 }
                $d = $dx*$dx + $dy*$dy + $dz*$dz * 2.5 + $ceilPen
                if ($d -lt $bestD) { $bestD = $d; $bestC = $c }
            }
            $lScale = if ($localScaleByBand.ContainsKey(0)) { [double]$localScaleByBand[0] } else { $gScale }
            $maxOff = if ($unclamped) { [Math]::Max(40.0, $lScale * 22.0) } else { 18.0 }
            $du = [Math]::Max(-$maxOff, [Math]::Min($maxOff, ($wx - $bestC.x) * $lScale))
            $dv = [Math]::Max(-$maxOff, [Math]::Min($maxOff, -($wy - $bestC.y) * $lScale))
            $pu = [Math]::Round([Math]::Max(8.0, [Math]::Min($gWidth - 8.0, $bestC.u + $du)), 1)
            $pv = [Math]::Round([Math]::Max(8.0, [Math]::Min($gHeight - 8.0, $bestC.v + $dv)), 1)
            return [pscustomobject]@{ cell=$bestC.id; u=$pu; v=$pv; z=[Math]::Round($bestC.z, 1); dist=[Math]::Sqrt($bestD); cObj=$bestC; lScale=$lScale }
        }

        # Reconstruct exact portal edge_Block [cellA, cellB] for a door node from geom.cells if missing!
        $ensureDoorEdgeBlock = {
            param($doorNode)
            if (([System.Collections.IDictionary]$doorNode).Contains("edge_Block") -and $doorNode["edge_Block"] -and $doorNode["edge_Block"].Count -eq 2) {
                $a = [int]$doorNode["edge_Block"][0]; $b = [int]$doorNode["edge_Block"][1]
                if ($cellAdj.ContainsKey($a) -and $cellAdj[$a].Contains($b)) { return @($a, $b) }
            }
            $dc = [int]$doorNode["cell"]
            if (-not $cellById.ContainsKey($dc)) { return $null }
            $cA = $cellById[$dc]
            $du0 = [double]$doorNode["u"]; $dv0 = [double]$doorNode["v"]
            $bestNb = -1; $bestDist = 1e18
            foreach ($nb in $cA.nbrs) {
                if (-not $cellById.ContainsKey($nb)) { continue }
                $cB = $cellById[$nb]
                $mu = 0.5 * ($cA.u + $cB.u); $mv = 0.5 * ($cA.v + $cB.v)
                $dd = [Math]::Sqrt(($mu - $du0)*($mu - $du0) + ($mv - $dv0)*($mv - $dv0))
                if ($dd -lt $bestDist) { $bestDist = $dd; $bestNb = $nb }
            }
            if ($bestNb -ge 0 -and $bestDist -le 48.0) {
                $doorNode["edge_Block"] = @($dc, $bestNb)
                return @($dc, $bestNb)
            }
            return $null
        }

        # Find nearest existing node (door or lever) to world coords (wx, wy, wz)
        $findNearestNode = {
            param([double]$wx, [double]$wy, [double]$wz, [System.Collections.ArrayList]$candNodes, [double]$maxPx)
            if ($candNodes.Count -eq 0) { return $null }
            $sn = & $snapWorldToMap $wx $wy $wz
            if ($sn.dist -gt 35.0) { return $null }
            $bestN = $null; $bestD = 1e18
            foreach ($cn in $candNodes) {
                $du = [double]$cn["u"] - $sn.u; $dv = [double]$cn["v"] - $sn.v
                $dz = if ($isPocketRemappedZ) { [Math]::Abs([double]$cn["z"] - $sn.z) } else { [Math]::Abs([double]$cn["z"] - $wz) }
                $dPx = [Math]::Sqrt($du*$du + $dv*$dv)
                if ($dPx -le $maxPx -and $dz -le 12.0) {
                    $sc = $dPx + $dz * 2.0
                    if ($sc -lt $bestD) { $bestD = $sc; $bestN = $cn }
                }
            }
            return $bestN
        }

        # Rescuing unlocalized GateKeepers only when their unlocked door has a true localized anchor!
        # All other genuinely unknown-location enemies stay "unlocalized" (shown in the Unlocalized Quest Enemies HUD drawer
        # and modeled via traversed-area expectation instead of burning pack slots on fake Tier-4 guesses!).
        foreach ($mbGk in $ext.Mobs) {
            if (-not $mbGk.HasPos -and $mbGk.UnlocksDoorKeys.Count -gt 0) {
                foreach ($dk in $mbGk.UnlocksDoorKeys) {
                    $dPos = $null
                    if ($ext.NodePos.TryGetValue([uint64]$dk, [ref]$dPos)) {
                        $mbGk.X = $dPos.X; $mbGk.Y = $dPos.Y; $mbGk.Z = $dPos.Z
                        $mbGk.HasPos = $true; $mbGk.Precision = "room"
                        break
                    }
                }
            }
        }

        $qExact = 0; $qRoom = 0; $qBracket = 0; $qEst = 0; $qAmbush = 0; $qOptMobs = 0; $qEpicOnly = 0; $qHeroicOnly = 0; $qHardPlus = 0; $qElitePlus = 0; $qAutoScaling = 0; $qDoorSpawn = 0; $qTurret = 0; $qAsleep = 0; $qPackLink = 0; $qManualAmbush = 0; $qLongLeash = 0; $qNoReaper = 0
        $speciesCounts = @{}
        foreach ($mb in $ext.Mobs) {
            $statTotalMobs++
            if (-not $mb.HasPos) { $mb.Precision = "unlocalized" }
            switch ($mb.Precision) {
                "exact"   { $qExact++; $statExact++ }
                "room"    { $qRoom++; $statRoom++ }
                "bracket" { $qBracket++; $statBracket++ }
                default   { $qEst++; $statEst++ }
            }
            if ($mb.IsAmbush) { $qAmbush++; $statAmbush++ }
            if ($mb.IsOptional) { $qOptMobs++ }
            if ($mb.IsEpicOnly) { $qEpicOnly++; $statEpicOnly++ }
            if ($mb.IsHeroicOnly) { $qHeroicOnly++; $statHeroicOnly++ }
            if ($mb.IsHardPlus) { $qHardPlus++; $statHardPlus++ }
            if ($mb.IsElitePlus) { $qElitePlus++; $statElitePlus++ }
            if ($mb.IsAutoScaling) { $qAutoScaling++; $statAutoScaling++ }
            if ($mb.IsDoorSpawn) { $qDoorSpawn++; $statDoorSpawn++ }
            if ($mb.IsTurret) { $qTurret++ }
            if ($mb.IsAsleep) { $qAsleep++ }
            if ($mb.HasPackLink) { $qPackLink++ }
            if ($mb.IsManualAmbush) { $qManualAmbush++ }
            if ($mb.IsLongLeash) { $qLongLeash++ }
            if ($mb.IsNoReaper) { $qNoReaper++ }
            $speciesCounts[$mb.CleanName] = [int]$speciesCounts[$mb.CleanName] + 1
        }

        # Size-scaled clustering of ALL localized enemies (exact / room / bracket) into crisp spatial Encounter Packs (14m XY / 6m Z).
        # Unlocalized enemies NEVER burn pack slots, and progressive nearest-pair merging ensures large quests NEVER drop localized enemies!
        $packs = New-Object System.Collections.ArrayList
        $localizedMobs = @($ext.Mobs | Where-Object { $_.HasPos -and $_.Precision -ne "unlocalized" } | Sort-Object @{Expression={$_.IsGateKeeper};Descending=$true}, @{Expression={$_.IsBoss};Descending=$true}, @{Expression={$_.Precision -eq "exact"};Descending=$true}, GenInst, Inst)
        $unlocalizedMobs = New-Object System.Collections.ArrayList
        foreach ($mbU in $ext.Mobs) {
            if (-not $mbU.HasPos -or $mbU.Precision -eq "unlocalized") { [void]$unlocalizedMobs.Add($mbU) }
        }
        $snapCacheByKey = @{}
        foreach ($mb in $localizedMobs) {
            $sn = & $snapWorldToMap $mb.X $mb.Y $mb.Z $true
            if ($sn.dist -gt 48.0) {
                # Way outside rendered dungeon geometry: demote cleanly to unlocalized instead of dropping or pinning off-map
                $mb.HasPos = $false; $mb.Precision = "unlocalized"
                [void]$unlocalizedMobs.Add($mb)
                $qEst++; $statEst++
                continue
            }
            $snapCacheByKey[$mb.Key] = $sn
            $gateSig = if ($mb.UnlocksDoorKeys.Count -gt 0) { ($mb.UnlocksDoorKeys | Sort-Object) -join "," } else { "" }
            $placed = $false
            foreach ($pk in $packs) {
                if ($pk.gateSig -ne $gateSig) { continue }
                if ($pk.isOpt -ne $mb.IsOptional) { continue }
                if ($pk.isEpicOnly -ne $mb.IsEpicOnly) { continue }
                if ($mb.GenInst -ne 0 -and $pk.genInst -ne 0 -and $pk.genInst -ne $mb.GenInst -and $pk.mobs.Count -ge 8) { continue }
                $dx = $pk.wx - $mb.X; $dy = $pk.wy - $mb.Y; $dz = [Math]::Abs($pk.wz - $mb.Z)
                if (($dx*$dx + $dy*$dy) -le 196.0 -and $dz -le 6.0) {
                    $n0 = $pk.mobs.Count
                    $pk.wx = ($pk.wx * $n0 + $mb.X) / ($n0 + 1)
                    $pk.wy = ($pk.wy * $n0 + $mb.Y) / ($n0 + 1)
                    $pk.wz = ($pk.wz * $n0 + $mb.Z) / ($n0 + 1)
                    [void]$pk.mobs.Add($mb)
                    $placed = $true; break
                }
            }
            if (-not $placed) {
                $ml = New-Object System.Collections.ArrayList
                [void]$ml.Add($mb)
                [void]$packs.Add([pscustomobject]@{
                    wx=$mb.X; wy=$mb.Y; wz=$mb.Z; gateSig=$gateSig; isOpt=$mb.IsOptional; isEpicOnly=$mb.IsEpicOnly;
                    clusterId=$mb.ClusterId; genInst=$mb.GenInst;
                    unlocksDoorKeys=@($mb.UnlocksDoorKeys); mobs=$ml
                })
            }
        }

        # Size-scaled soft cap: 18..64 localized packs scaled by dungeon cell count; progressively merge closest compatible pairs (NEVER drop localized enemies!)
        $maxLocalizedPacks = [int][Math]::Max(18, [Math]::Min(64, [Math]::Round(12.0 + [Math]::Sqrt($cellList.Count) * 2.2)))
        if ($packs.Count -gt $maxLocalizedPacks) {
            foreach ($mergeR in @(20.0, 28.0, 38.0, 52.0)) {
                $r2 = $mergeR * $mergeR
                while ($packs.Count -gt $maxLocalizedPacks) {
                    $bestI = -1; $bestJ = -1; $bestD2 = 1e18
                    for ($i = 0; $i -lt $packs.Count; $i++) {
                        $pi = $packs[$i]
                        for ($j = $i + 1; $j -lt $packs.Count; $j++) {
                            $pj = $packs[$j]
                            if ($pi.gateSig -ne $pj.gateSig) { continue }
                            if ($pi.isOpt -ne $pj.isOpt -or $pi.isEpicOnly -ne $pj.isEpicOnly) { continue }
                            if ([Math]::Abs($pi.wz - $pj.wz) -gt 6.5) { continue }
                            $dx = $pi.wx - $pj.wx; $dy = $pi.wy - $pj.wy
                            $d2 = $dx*$dx + $dy*$dy
                            if ($d2 -le $r2 -and $d2 -lt $bestD2) {
                                $bestD2 = $d2; $bestI = $i; $bestJ = $j
                            }
                        }
                    }
                    if ($bestI -lt 0) { break }
                    $pa = $packs[$bestI]; $pb = $packs[$bestJ]
                    $na = $pa.mobs.Count; $nb = $pb.mobs.Count; $nt = $na + $nb
                    $pa.wx = ($pa.wx * $na + $pb.wx * $nb) / $nt
                    $pa.wy = ($pa.wy * $na + $pb.wy * $nb) / $nt
                    $pa.wz = ($pa.wz * $na + $pb.wz * $nb) / $nt
                    foreach ($mMove in $pb.mobs) { [void]$pa.mobs.Add($mMove) }
                    $packs.RemoveAt($bestJ)
                }
                if ($packs.Count -le $maxLocalizedPacks) { break }
            }
        }

        # Compact perception/aggro serializers & human-friendly enemy pluralizer
        $seeTierRank = @{ ""=0; Training=1; Low=2; Med=3; High=4; All=5 }
        $hearTierRank = @{ ""=0; Training=1; VLow=2; Low=3; Med=4; High=5; VHigh=6; All=7 }

        $pluralizeEnemy = {
            param([string]$nm, [int]$cnt)
            if ($cnt -le 1 -or [string]::IsNullOrWhiteSpace($nm)) { return $nm }
            $w = $nm.Trim()
            if ($w -match '(?i)(?:s|men|kin|folk|spawn|swarm|undead|vermin|offspring|ranged|enemy|guard)$') {
                if ($w -match '(?i)enemy$') { return ($w -replace '(?i)enemy$', 'Enemies') }
                if ($w -match '(?i)guard$') { return ($w + 's') }
                if ($w -match '(?i)(?:ss|sh|ch|x|z)$') { return ($w + 'es') }
                return $w
            }
            if ($w -match '(?i)wolf$') { return ($w -replace '(?i)wolf$', 'Wolves') }
            if ($w -match '(?i)thief$') { return ($w -replace '(?i)thief$', 'Thieves') }
            if ($w -match '(?i)elf$') { return ($w -replace '(?i)elf$', 'Elves') }
            if ($w -match '(?i)(?:human|shaman)$') { return ($w + 's') }
            if ($w -match '(?i)(?:footman|watchman|marksman|swordsman|bowman|guardsman|henchman|madman|militiaman|lizardman|beastman|fisherman|woman)$') { return ($w -replace '(?i)man$', 'men') }
            if ($w -match '(?i)lich$') { return ($w + 'es') }
            if ($w -match '(?i)(?:ch|sh|x|z)$') { return ($w + 'es') }
            if ($w -match '(?i)[^aeiou]y$') { return ($w.Substring(0, $w.Length - 1) + 'ies') }
            return ($w + 's')
        }

        $buildMobPerc = {
            param($mb)
            $p = [ordered]@{}
            if ($mb.SeeTier) { $p["st"] = $mb.SeeTier }
            if ($mb.SeeVal -gt 0) { $p["sv"] = [int]$mb.SeeVal }
            if ($mb.AllAround) { $p["av"] = 1 }
            if ($mb.TrueSeeing) { $p["ts"] = 1 }
            if ($mb.HearTier) { $p["ht"] = $mb.HearTier }
            if ($mb.HearVal -gt 0) { $p["hv"] = [int]$mb.HearVal }
            if ($mb.IgnoresNoise) { $p["in"] = 1 }
            if ($mb.WideDetect) { $p["wd"] = 1 }
            if ($mb.DeepDetect) { $p["dd"] = 1 }
            if ($mb.EntranceRangeM -ne 0) { $p["er"] = [int]$mb.EntranceRangeM }
            if ($mb.HasPackLink) { $p["tf"] = 1 }
            if ($mb.LeashM -ne 0) { $p["ld"] = [int]$mb.LeashM }
            elseif ($mb.IsLongLeash) { $p["ld"] = -1 }
            if ($mb.IsTurret) { $p["tu"] = 1 }
            if ($mb.IsAsleep) { $p["sl"] = 1 }
            if ($mb.HideOnDetect) { $p["hd"] = 1 }
            return $p
        }

        $buildAggPerc = {
            param($mobList)
            $bestSt = ""; $maxSv = 0; $bestHt = ""; $maxHv = 0
            $cntAv = 0; $cntTs = 0; $cntIn = 0; $cntWd = 0; $cntDd = 0
            $maxEr = 0; $cntMan = 0; $cntTf = 0; $cntTu = 0; $cntSl = 0; $cntHd = 0
            $bestLd = 0
            foreach ($m in $mobList) {
                if ($m.SeeTier -and $seeTierRank[$m.SeeTier] -gt $seeTierRank[$bestSt]) { $bestSt = $m.SeeTier }
                if ($m.SeeVal -gt $maxSv) { $maxSv = [int]$m.SeeVal }
                if ($m.HearTier -and $hearTierRank[$m.HearTier] -gt $hearTierRank[$bestHt]) { $bestHt = $m.HearTier }
                if ($m.HearVal -gt $maxHv) { $maxHv = [int]$m.HearVal }
                if ($m.AllAround) { $cntAv++ }
                if ($m.TrueSeeing) { $cntTs++ }
                if ($m.IgnoresNoise) { $cntIn++ }
                if ($m.WideDetect) { $cntWd++ }
                if ($m.DeepDetect) { $cntDd++ }
                if ($m.EntranceRangeM -gt $maxEr) { $maxEr = [int]$m.EntranceRangeM }
                elseif ($m.EntranceRangeM -eq -1 -or $m.IsManualAmbush) { $cntMan++ }
                if ($m.HasPackLink) { $cntTf++ }
                if ($m.IsTurret) { $cntTu++ }
                if ($m.IsAsleep) { $cntSl++ }
                if ($m.HideOnDetect) { $cntHd++ }
                if ($m.LeashM -eq -1 -or $m.IsLongLeash) { $bestLd = -1 }
                elseif ($m.LeashM -gt 0 -and $bestLd -ne -1 -and ($bestLd -eq 0 -or $m.LeashM -gt $bestLd)) { $bestLd = [int]$m.LeashM }
            }
            $ap = [ordered]@{}
            if ($bestSt) { $ap["st"] = $bestSt }
            if ($maxSv -gt 0) { $ap["sv"] = $maxSv }
            if ($cntAv -gt 0) { $ap["av"] = $cntAv }
            if ($cntTs -gt 0) { $ap["ts"] = $cntTs }
            if ($bestHt) { $ap["ht"] = $bestHt }
            if ($maxHv -gt 0) { $ap["hv"] = $maxHv }
            if ($cntIn -gt 0) { $ap["in"] = $cntIn }
            if ($cntWd -gt 0) { $ap["wd"] = $cntWd }
            if ($cntDd -gt 0) { $ap["dd"] = $cntDd }
            if ($maxEr -gt 0) { $ap["er"] = $maxEr }
            if ($cntMan -gt 0) { $ap["man"] = $cntMan }
            if ($cntTf -gt 0) { $ap["tf"] = $cntTf }
            if ($bestLd -ne 0) { $ap["ld"] = $bestLd }
            if ($cntTu -gt 0) { $ap["tu"] = $cntTu }
            if ($cntSl -gt 0) { $ap["sl"] = $cntSl }
            if ($cntHd -gt 0) { $ap["hd"] = $cntHd }
            return $ap
        }

        # Safe mechanical gate wire helper (reconstructs edge_Block + guarantees reachability & zero cycles!)
        $wiredLeverCount = 0; $wiredEncCount = 0
        $tryWireGate = {
            param($srcNode, $doorNode, [string]$gateKind)
            if ($isCustomLayout -or $null -eq $srcNode -or $null -eq $doorNode) { return $false }
            $sid = [string]$srcNode["id"]; $did = [string]$doorNode["id"]
            if ($sid -eq $did) { return $false }
            $eb = & $ensureDoorEdgeBlock $doorNode
            if (-not $eb) { return $false }
            $blocked = New-Object 'System.Collections.Generic.HashSet[long]'
            [void]$blocked.Add(([int64][Math]::Min($eb[0],$eb[1]) -shl 32) -bor [uint32][Math]::Max($eb[0],$eb[1]))
            if (([System.Collections.IDictionary]$doorNode).Contains("edge_Blocks") -and $doorNode["edge_Blocks"]) {
                foreach ($ep in $doorNode["edge_Blocks"]) {
                    if ($ep -and $ep.Count -eq 2) {
                        $a = [int]$ep[0]; $b = [int]$ep[1]
                        [void]$blocked.Add(([int64][Math]::Min($a,$b) -shl 32) -bor [uint32][Math]::Max($a,$b))
                    }
                }
            }
            $srcCell = [int]$srcNode["cell"]
            if (-not [QuestPlacementExtractorV8]::IsReachableWithoutEdge($startCell, $srcCell, $cellAdj, $blocked)) { return $false }
            if ([QuestPlacementExtractorV8]::WouldCreateCycle($did, $sid, $reqGraph)) { return $false }

            if (-not $reqGraph.ContainsKey($did)) { $reqGraph[$did] = New-Object 'System.Collections.Generic.HashSet[string]' }
            [void]$reqGraph[$did].Add($sid)

            $dReqs = New-Object 'System.Collections.Generic.List[string]'
            if (([System.Collections.IDictionary]$doorNode).Contains("requires") -and $doorNode["requires"]) { foreach ($r in $doorNode["requires"]) { $dReqs.Add([string]$r) } }
            if ($dReqs.Contains($sid)) { return $false } # Already wired
            $dReqs.Add($sid)
            $doorNode["requires"] = $dReqs.ToArray()

            $sUnl = New-Object 'System.Collections.Generic.List[string]'
            if (([System.Collections.IDictionary]$srcNode).Contains("unlocks") -and $srcNode["unlocks"]) { foreach ($u in $srcNode["unlocks"]) { $sUnl.Add([string]$u) } }
            if (-not $sUnl.Contains($did)) { $sUnl.Add($did) }
            $srcNode["unlocks"] = $sUnl.ToArray()

            if ($gateKind -eq "encounter") {
                $doorNode["door_Kind"] = "encounter"
                $doorNode["interact_Sec"] = 0
                $doorNode["label"] = "Encounter-Sealed Gate"
                $doorNode["detail"] = "Unlocks automatically once linked combat encounter is cleared"
            } else {
                $doorNode["door_Kind"] = if ($dReqs.Count -ge 2) { "multi_lever" } else { "lever" }
                $doorNode["interact_Sec"] = 0
                $doorNode["label"] = if ($dReqs.Count -ge 2) { "Multi-Lever Gate" } else { "Lever-Controlled Gate" }
                $doorNode["detail"] = "Opened remotely by linked dungeon lever or switch"
            }
            return $true
        }

        # 1. Wire Lever -> Door gates (matching existing door/lever pins OR emitting clean autolever pins for exact/room activators!)
        $autoLeverIdx = 0
        if (-not $isCustomLayout -and $ext.LeverDoorWires.Count -gt 0 -and $doorNodes.Count -gt 0) {
            foreach ($lw in $ext.LeverDoorWires) {
                $dn = & $findNearestNode $lw.DstX $lw.DstY $lw.DstZ $doorNodes 45.0
                if (-not $dn) { continue }
                $ln = & $findNearestNode $lw.SrcX $lw.SrcY $lw.SrcZ $leverNodes 28.0
                if (-not $ln -and ($lw.SrcPrec -eq "exact" -or $lw.SrcPrec -eq "room")) {
                    $snL = & $snapWorldToMap $lw.SrcX $lw.SrcY $lw.SrcZ $true
                    if ($snL.dist -le 22.0) {
                        $autoLeverIdx++
                        $ln = [ordered]@{
                            id = "autolever_$autoLeverIdx"
                            type = "lever"
                            label = if ($lw.IsMulti) { "Gate Switch" } else { "Gate Lever" }
                            cell = $snL.cell
                            u = $snL.u
                            v = $snL.v
                            z = $snL.z
                            interact_Sec = 3.0
                            detail = "Interactive dungeon lever/switch controlling linked gate"
                        }
                        if (& $tryWireGate $ln $dn "lever") {
                            [void]$existingNodes.Add($ln)
                            [void]$leverNodes.Add($ln)
                            $wiredLeverCount++; $statLeverGatesWired++; $statLeverPinsAdded++
                        }
                        continue
                    }
                }
                if ($ln) {
                    if (& $tryWireGate $ln $dn "lever") { $wiredLeverCount++; $statLeverGatesWired++ }
                }
            }
        }

        # 2. Emit clean localized Encounter Pack nodes + wire Encounter -> Door gates + record mob->pack map!
        $mobToPackId = @{}
        if (-not $isCustomLayout -and $packs.Count -gt 0) {
            $encIdx = 0
            foreach ($pk in $packs) {
                $encIdx++
                $encId = "enc_$encIdx"
                $sn = & $snapWorldToMap $pk.wx $pk.wy $pk.wz $true
                $spMap = @{}
                $hasBoss = $false; $hasAmbush = $false; $hasPackLink = $false; $hasLongLeash = $false
                $pkTurrets = 0; $pkAsleep = 0; $pkManualAmbush = 0
                $bestPrec = "bracket"
                $precRank = @{ exact=1; room=2; bracket=3; unlocalized=4 }
                foreach ($mb in $pk.mobs) {
                    $mobToPackId[$mb.Key] = $encId
                    $spMap[$mb.CleanName] = [int]$spMap[$mb.CleanName] + 1
                    if ($mb.IsBoss) { $hasBoss = $true }
                    if ($mb.IsAmbush) { $hasAmbush = $true }
                    if ($mb.IsTurret) { $pkTurrets++ }
                    if ($mb.IsAsleep) { $pkAsleep++ }
                    if ($mb.HasPackLink) { $hasPackLink = $true }
                    if ($mb.IsManualAmbush) { $pkManualAmbush++ }
                    if ($mb.IsLongLeash) { $hasLongLeash = $true }
                    if ($precRank[$mb.Precision] -lt $precRank[$bestPrec]) { $bestPrec = $mb.Precision }
                }
                $topSp = @($spMap.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 4)
                $rosterList = New-Object 'System.Collections.Generic.List[string]'
                foreach ($spKv in $topSp) { $rosterList.Add(("{0}× {1}" -f [int]$spKv.Value, [string]$spKv.Key)) }
                $rosterArr = $rosterList.ToArray()
                $leadName = [string]$topSp[0].Key
                $mCnt = $pk.mobs.Count

                $lbl = if ($hasBoss) { "$leadName" + $(if ($mCnt -gt 1) { " (+$($mCnt - 1))" } else { "" }) }
                       elseif ($hasAmbush) { "Ambush: $leadName" + $(if ($mCnt -gt 1) { " ($mCnt)" } else { "" }) }
                       elseif ($pk.gateSig -ne "") { "Gate Guardians ($mCnt)" }
                       elseif ($pk.isEpicOnly) { "Epic Pack: $leadName ($mCnt)" }
                       else { "$leadName Pack ($mCnt)" }
                $lbl = [QuestPlacementExtractorV8]::SanitizePublic($lbl, "Combat Pack ($mCnt)")

                $precText = switch ($bestPrec) {
                    "exact"   { if ($hasAmbush) { "Exact ambush location" } else { "Exact patrol/trigger location" } }
                    "room"    { "Room-anchored encounter" }
                    default   { "Room-cluster encounter" }
                }
                $detParts = New-Object System.Collections.ArrayList
                [void]$detParts.Add($precText)
                if ($pk.isEpicOnly) { [void]$detParts.Add("Epic/Legendary only") }
                if ($pk.isOpt) { [void]$detParts.Add("Optional/Skippable") }
                if ($pkTurrets -gt 0) { [void]$detParts.Add("$pkTurrets stationary ranged") }
                if ($pkAsleep -gt 0) { [void]$detParts.Add("$pkAsleep sleeping") }
                if ($hasPackLink) { [void]$detParts.Add("linked squad pull") }
                $enemyWord = if ($mCnt -eq 1) { "enemy" } else { "enemies" }
                [void]$detParts.Add("$mCnt ${enemyWord}: " + ($rosterArr -join ", "))
                $det = [QuestPlacementExtractorV8]::SanitizePublic(($detParts -join " · "), "Combat Encounter")

                $cSec = [Math]::Round([Math]::Min(45.0, (4.0 + $mCnt * 2.2 + $(if ($hasBoss) { 12.0 } else { 0.0 }))), 1)
                $pkPerc = & $buildAggPerc $pk.mobs

                $eNode = [ordered]@{
                    id = $encId
                    type = "encounter"
                    label = $lbl
                    cell = $sn.cell
                    u = $sn.u
                    v = $sn.v
                    z = $sn.z
                    combat_Sec = $cSec
                    precision = $bestPrec
                    mob_Count = $mCnt
                    roster = $rosterArr
                    detail = $det
                }
                if ($hasBoss) { $eNode["boss"] = $true }
                if ($hasAmbush) { $eNode["ambush"] = $true }
                if ($pk.isOpt) { $eNode["optional_Pack"] = $true }
                if ($pk.isEpicOnly) { $eNode["epic_Only"] = $true }
                if ($pkTurrets -gt 0) { $eNode["turret_Count"] = $pkTurrets }
                if ($pkAsleep -gt 0) { $eNode["asleep_Count"] = $pkAsleep }
                if ($hasPackLink) { $eNode["pack_Link"] = $true }
                if ($pkManualAmbush -gt 0 -and $pkManualAmbush * 2 -ge $mCnt) { $eNode["manual_Ambush"] = $true }
                if ($hasLongLeash) { $eNode["long_Leash"] = $true }
                if ($pkPerc.Count -gt 0) { $eNode["perc"] = $pkPerc }

                if ($pk.unlocksDoorKeys.Count -gt 0 -and $doorNodes.Count -gt 0) {
                    foreach ($dk in $pk.unlocksDoorKeys) {
                        $dPos = $null
                        if ($ext.NodePos.TryGetValue([uint64]$dk, [ref]$dPos)) {
                            $dn = & $findNearestNode $dPos.X $dPos.Y $dPos.Z $doorNodes 48.0
                            if ($dn) {
                                # If encounter was anchored directly onto the door's far side, ensure it sits on the start-reachable front side of the gate!
                                $ebCheck = & $ensureDoorEdgeBlock $dn
                                if ($ebCheck) {
                                    $blkTmp = New-Object 'System.Collections.Generic.HashSet[long]'
                                    [void]$blkTmp.Add(([int64][Math]::Min($ebCheck[0],$ebCheck[1]) -shl 32) -bor [uint32][Math]::Max($ebCheck[0],$ebCheck[1]))
                                    if (-not [QuestPlacementExtractorV8]::IsReachableWithoutEdge($startCell, [int]$eNode["cell"], $cellAdj, $blkTmp)) {
                                        foreach ($candC in $ebCheck) {
                                            if ([QuestPlacementExtractorV8]::IsReachableWithoutEdge($startCell, [int]$candC, $cellAdj, $blkTmp)) {
                                                $eNode["cell"] = [int]$candC
                                                if ($cellById.ContainsKey([int]$candC)) {
                                                    $eNode["u"] = [Math]::Round($cellById[[int]$candC].u, 1)
                                                    $eNode["v"] = [Math]::Round($cellById[[int]$candC].v, 1)
                                                }
                                                break
                                            }
                                        }
                                    }
                                }
                                if (& $tryWireGate $eNode $dn "encounter") { $wiredEncCount++; $statEncGatesWired++ }
                            }
                        }
                    }
                }

                [void]$existingNodes.Add($eNode)
                $statEncPins++
            }
        }

        # 3. Build compact 3-tier Enemy Layer (exact individual pins, room/generator conglomerates, unlocalized roster, DA thresholds)
        $exactPinList = New-Object System.Collections.ArrayList
        $roomGroupList = New-Object System.Collections.ArrayList
        if (-not $isCustomLayout -and $ext.Mobs.Count -gt 0) {
            # Tier 1: Individual pins for exact-localized enemies & bosses at true unclamped coordinates!
            $roomCandidates = New-Object System.Collections.ArrayList
            $exIdx = 0
            foreach ($mb in $localizedMobs) {
                if (-not $mb.HasPos -or -not $snapCacheByKey.ContainsKey($mb.Key)) { continue }
                if ($mb.Precision -eq "exact") {
                    $exIdx++
                    $sn = $snapCacheByKey[$mb.Key]
                    $mp = & $buildMobPerc $mb
                    $rec = [ordered]@{
                        id = "ex_$exIdx"
                        n  = [QuestPlacementExtractorV8]::SanitizePublic($mb.CleanName, "Dungeon Enemy")
                        u  = $sn.u
                        v  = $sn.v
                        z  = $sn.z
                        x  = [Math]::Round($mb.X, 1)
                        y  = [Math]::Round($mb.Y, 1)
                        c  = [int]$sn.cell
                    }
                    if ($mb.IsBoss) { $rec["b"] = 1 }
                    if ($mb.IsAmbush) { $rec["am"] = 1 }
                    if ($mb.IsOptional) { $rec["op"] = 1 }
                    if ($mb.IsEpicOnly) { $rec["ep"] = 1 }
                    if ($mb.IsHeroicOnly) { $rec["hr"] = 1 }
                    if ($mb.IsHardPlus) { $rec["hp"] = 1 }
                    if ($mb.IsElitePlus) { $rec["el"] = 1 }
                    if ($mb.IsGateKeeper) { $rec["gk"] = 1 }
                    if ($mobToPackId.ContainsKey($mb.Key)) { $rec["pk"] = $mobToPackId[$mb.Key] }
                    if ($mp.Count -gt 0) { $rec["p"] = $mp }
                    [void]$exactPinList.Add($rec)
                } else {
                    [void]$roomCandidates.Add($mb)
                }
            }

            # Tier 2: Room conglomerates grouped by shared generator or tight room anchor (<= 6m XY / 5m Z)
            $rmClusters = New-Object System.Collections.ArrayList
            foreach ($mb in $roomCandidates) {
                $placedR = $false
                foreach ($rc in $rmClusters) {
                    $sameGen = ($mb.GenInst -ne 0 -and $rc.genInst -eq $mb.GenInst)
                    $dx = $rc.wx - $mb.X; $dy = $rc.wy - $mb.Y; $dz = [Math]::Abs($rc.wz - $mb.Z)
                    $nearPos = (($dx*$dx + $dy*$dy) -le 36.0 -and $dz -le 5.0)
                    if ($sameGen -or $nearPos) {
                        $n0 = $rc.mobs.Count
                        $rc.wx = ($rc.wx * $n0 + $mb.X) / ($n0 + 1)
                        $rc.wy = ($rc.wy * $n0 + $mb.Y) / ($n0 + 1)
                        $rc.wz = ($rc.wz * $n0 + $mb.Z) / ($n0 + 1)
                        [void]$rc.mobs.Add($mb)
                        $placedR = $true; break
                    }
                }
                if (-not $placedR) {
                    $ml = New-Object System.Collections.ArrayList
                    [void]$ml.Add($mb)
                    [void]$rmClusters.Add([pscustomobject]@{ wx=$mb.X; wy=$mb.Y; wz=$mb.Z; genInst=$mb.GenInst; mobs=$ml })
                }
            }
            $rmIdx = 0
            foreach ($rc in $rmClusters) {
                $sn = & $snapWorldToMap $rc.wx $rc.wy $rc.wz $true
                # Promote solo named bosses to individual pins (clearly marked prec="room") or keep room conglomerates clean!
                if ($rc.mobs.Count -eq 1 -and $rc.mobs[0].IsBoss) {
                    $mb = $rc.mobs[0]
                    $exIdx++
                    $mp = & $buildMobPerc $mb
                    $rec = [ordered]@{
                        id   = "ex_$exIdx"
                        n    = [QuestPlacementExtractorV8]::SanitizePublic($mb.CleanName, "Boss Enemy")
                        u    = $sn.u
                        v    = $sn.v
                        z    = $sn.z
                        x    = [Math]::Round($mb.X, 1)
                        y    = [Math]::Round($mb.Y, 1)
                        c    = [int]$sn.cell
                        b    = 1
                        prec = $mb.Precision
                    }
                    if ($mb.IsAmbush) { $rec["am"] = 1 }
                    if ($mb.IsOptional) { $rec["op"] = 1 }
                    if ($mb.IsGateKeeper) { $rec["gk"] = 1 }
                    if ($mobToPackId.ContainsKey($mb.Key)) { $rec["pk"] = $mobToPackId[$mb.Key] }
                    if ($mp.Count -gt 0) { $rec["p"] = $mp }
                    [void]$exactPinList.Add($rec)
                    continue
                }
                $rmIdx++
                $spCnt = @{}; $spBoss = @{}
                $bCnt = 0; $amCnt = 0; $opCnt = 0; $gkAny = $false
                $precBest = "bracket"
                $pkRef = ""
                foreach ($m in $rc.mobs) {
                    $cn = [QuestPlacementExtractorV8]::SanitizePublic($m.CleanName, "Dungeon Enemy")
                    $spCnt[$cn] = [int]$spCnt[$cn] + 1
                    if ($m.IsBoss) { $bCnt++; $spBoss[$cn] = $true }
                    if ($m.IsAmbush) { $amCnt++ }
                    if ($m.IsOptional) { $opCnt++ }
                    if ($m.IsGateKeeper) { $gkAny = $true }
                    if ($m.Precision -eq "room") { $precBest = "room" }
                    if (-not $pkRef -and $mobToPackId.ContainsKey($m.Key)) { $pkRef = $mobToPackId[$m.Key] }
                }
                $orderedSp = @($spCnt.GetEnumerator() | Sort-Object @{Expression={$spBoss.ContainsKey($_.Key)};Descending=$true}, Value -Descending)
                $spTuples = New-Object System.Collections.ArrayList
                $lblBits = New-Object System.Collections.ArrayList
                $sIdx = 0; $extraSp = 0
                foreach ($kv in $orderedSp) {
                    $sIdx++
                    [void]$spTuples.Add(@([string]$kv.Key, [int]$kv.Value))
                    if ($sIdx -le 3) {
                        $plName = & $pluralizeEnemy ([string]$kv.Key) ([int]$kv.Value)
                        [void]$lblBits.Add(("{0} {1}" -f [int]$kv.Value, $plName))
                    } else {
                        $extraSp += [int]$kv.Value
                    }
                }
                if ($extraSp -gt 0) { [void]$lblBits.Add("+$extraSp more") }
                $rmLbl = [QuestPlacementExtractorV8]::SanitizePublic(($lblBits -join ", "), ("$($rc.mobs.Count) Dungeon Enemies"))
                $rmPerc = & $buildAggPerc $rc.mobs
                $rmRec = [ordered]@{
                    id   = "rm_$rmIdx"
                    u    = $sn.u
                    v    = $sn.v
                    z    = $sn.z
                    x    = [Math]::Round($rc.wx, 1)
                    y    = [Math]::Round($rc.wy, 1)
                    c    = [int]$sn.cell
                    prec = $precBest
                    rad  = if ($precBest -eq "room") { 13 } else { 19 }
                    cnt  = [int]$rc.mobs.Count
                    lbl  = $rmLbl
                    sp   = $spTuples.ToArray()
                }
                if ($bCnt -gt 0) { $rmRec["b"] = $bCnt }
                if ($amCnt -gt 0) { $rmRec["am"] = $amCnt }
                if ($opCnt -eq $rc.mobs.Count) { $rmRec["op"] = 1 }
                if ($gkAny) { $rmRec["gk"] = 1 }
                if ($pkRef) { $rmRec["pk"] = $pkRef }
                if ($rmPerc.Count -gt 0) { $rmRec["p"] = $rmPerc }
                [void]$roomGroupList.Add($rmRec)
            }

            # Tier 3: Distinct Unlocalized Quest Enemies summary + per-species tactical breakdown
            $unlocBySp = @{}
            $uBoss = 0; $uTurret = 0; $uAsleep = 0; $uLinked = 0; $uAmbush = 0; $uLongLeash = 0
            foreach ($um in $unlocalizedMobs) {
                $cn = [QuestPlacementExtractorV8]::SanitizePublic($um.CleanName, "Dungeon Enemy")
                if (-not $unlocBySp.ContainsKey($cn)) {
                    $unlocBySp[$cn] = New-Object System.Collections.ArrayList
                }
                [void]$unlocBySp[$cn].Add($um)
                if ($um.IsBoss) { $uBoss++ }
                if ($um.IsTurret) { $uTurret++ }
                if ($um.IsAsleep) { $uAsleep++ }
                if ($um.HasPackLink) { $uLinked++ }
                if ($um.IsAmbush -or $um.IsManualAmbush) { $uAmbush++ }
                if ($um.IsLongLeash -or $um.LeashM -eq -1) { $uLongLeash++ }
            }
            $unlocSpeciesArr = New-Object System.Collections.ArrayList
            foreach ($ukv in ($unlocBySp.GetEnumerator() | Sort-Object @{Expression={(@($_.Value | Where-Object {$_.IsBoss}).Count -gt 0)};Descending=$true}, @{Expression={$_.Value.Count};Descending=$true})) {
                $ml = $ukv.Value
                $up = & $buildAggPerc $ml
                $spB = @($ml | Where-Object { $_.IsBoss }).Count
                $spAm = @($ml | Where-Object { $_.IsAmbush -or $_.IsManualAmbush }).Count
                $spEp = @($ml | Where-Object { $_.IsEpicOnly }).Count
                $spRec = [ordered]@{
                    n = [string]$ukv.Key
                    k = [int]$ml.Count
                }
                if ($spB -gt 0) { $spRec["b"] = $spB }
                if ($spAm -gt 0) { $spRec["am"] = $spAm }
                if ($spEp -gt 0) { $spRec["ep"] = $spEp }
                if ($up.Count -gt 0) { $spRec["p"] = $up }
                [void]$unlocSpeciesArr.Add($spRec)
            }

            $daObj = [ordered]@{}
            if ($ext.DaDisabled) { $daObj["disabled"] = $true }
            if ($ext.DaGreen -gt 0) {
                $daG = $ext.DaGreen
                $daY = if ($ext.DaYellow -gt 0) { $ext.DaYellow } else { $daG + 4 }
                $daO = if ($ext.DaOrange -gt 0) { $ext.DaOrange } else { $daY + 4 }
                $daR = if ($ext.DaRed -gt 0)    { $ext.DaRed }    else { $daO + 4 }
                $daObj["custom"] = $true
                $daObj["thresholds"] = @($daG, $daY, $daO, $daR)
            }

            $enemyLayerObj = [ordered]@{
                exact = $exactPinList.ToArray()
                rooms = $roomGroupList.ToArray()
                unlocalized = [ordered]@{
                    cnt            = [int]$unlocalizedMobs.Count
                    boss_Cnt       = $uBoss
                    turret_Cnt     = $uTurret
                    asleep_Cnt     = $uAsleep
                    linked_Cnt     = $uLinked
                    ambush_Cnt     = $uAmbush
                    long_Leash_Cnt = $uLongLeash
                    species        = $unlocSpeciesArr.ToArray()
                }
            }
            if ($daObj.Count -gt 0) { $enemyLayerObj["da"] = $daObj }
            $q["enemy_Layer"] = $enemyLayerObj
            $chunkDirty = $true
        } elseif ($q.ContainsKey("enemy_Layer")) {
            [void]$q.Remove("enemy_Layer")
            $chunkDirty = $true
        }

        if ($wiredLeverCount -gt 0 -or $wiredEncCount -gt 0) { $statQuestsWithGates++ }

        $q["nodes"] = $existingNodes.ToArray()
        if ($ext.Mobs.Count -gt 0 -or $wiredLeverCount -gt 0 -or $wiredEncCount -gt 0) {
            $topSpList = New-Object 'System.Collections.Generic.List[string]'
            foreach ($spKv in ($speciesCounts.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 6)) {
                $topSpList.Add(("{0}× {1}" -f [int]$spKv.Value, [string]$spKv.Key))
            }
            $topSpeciesAll = $topSpList.ToArray()
            $encSum = [ordered]@{
                total_Mobs        = $ext.Mobs.Count
                pack_Count        = $packs.Count
                exact_Mobs        = $qExact
                room_Mobs         = $qRoom
                bracket_Mobs      = $qBracket
                estimated_Mobs    = $unlocalizedMobs.Count
                unlocalized_Mobs  = $unlocalizedMobs.Count
                exact_Pin_Count   = $exactPinList.Count
                room_Group_Count  = $roomGroupList.Count
                ambush_Mobs       = $qAmbush
                optional_Mobs     = $qOptMobs
                wired_Lever_Gates = $wiredLeverCount
                wired_Enc_Gates   = $wiredEncCount
                top_Species       = $topSpeciesAll
            }
            if ($qEpicOnly -gt 0)      { $encSum["epic_Only_Mobs"]     = $qEpicOnly }
            if ($qHeroicOnly -gt 0)    { $encSum["heroic_Only_Mobs"]   = $qHeroicOnly }
            if ($qHardPlus -gt 0)      { $encSum["hard_Plus_Mobs"]     = $qHardPlus }
            if ($qElitePlus -gt 0)     { $encSum["elite_Plus_Mobs"]    = $qElitePlus }
            if ($qAutoScaling -gt 0)   { $encSum["auto_Scaling_Mobs"]  = $qAutoScaling }
            if ($qDoorSpawn -gt 0)     { $encSum["door_Spawn_Mobs"]    = $qDoorSpawn }
            if ($ext.StoryPhaseNpcCount -gt 0) { $encSum["story_Phase_Npcs"] = $ext.StoryPhaseNpcCount }
            if ($ext.WaveGenCount -gt 0) { $encSum["wave_Gen_Count"]   = $ext.WaveGenCount }
            if ($qTurret -gt 0)        { $encSum["turret_Mobs"]        = $qTurret }
            if ($qAsleep -gt 0)        { $encSum["asleep_Mobs"]        = $qAsleep }
            if ($qPackLink -gt 0)      { $encSum["pack_Link_Mobs"]     = $qPackLink }
            if ($qManualAmbush -gt 0)  { $encSum["manual_Ambush_Mobs"] = $qManualAmbush }
            if ($qLongLeash -gt 0)     { $encSum["long_Leash_Mobs"]    = $qLongLeash }
            if ($qNoReaper -gt 0)      { $encSum["no_Reaper_Mobs"]     = $qNoReaper }
            if ($ext.DaDisabled)       { $encSum["da_Disabled"]        = $true; $statDaDisabledQuests++ }
            if ($ext.DaGreen -gt 0) {
                $daG = $ext.DaGreen
                $daY = if ($ext.DaYellow -gt 0) { $ext.DaYellow } else { $daG + 4 }
                $daO = if ($ext.DaOrange -gt 0) { $ext.DaOrange } else { $daY + 4 }
                $daR = if ($ext.DaRed -gt 0)    { $ext.DaRed }    else { $daO + 4 }
                $encSum["da_Thresholds"] = @($daG, $daY, $daO, $daR)
                $statCustomDaQuests++
            }
            $q["encounter_Summary"] = $encSum
            $statEnriched++
            $chunkDirty = $true
        }

        # Export Section-3 script-graph keyword emitters to offline cache (wiki_exports/quest_script_keywords.json) so
        # compile_quest_solver_v2.ps1 can bind 0x79 conditions automatically without shipping raw internal IDs in client JS.
        if ($q.ContainsKey("script_Keywords")) { [void]$q.Remove("script_Keywords"); $chunkDirty = $true }
        $kwOut = New-Object System.Collections.ArrayList
        $kwSeen = @{}
        foreach ($kb in $questKwBlocks) {
            foreach ($kr in $kb.kws) {
                $kwKey = $kr.Keyword.ToLowerInvariant()
                if ($kwSeen.ContainsKey($kwKey)) { continue }
                $rec = [ordered]@{ keyword = $kr.Keyword; emitter = ('{0}:0x{1:X}' -f ($kr.Key -shr 32), ($kr.Key -band [uint64]4294967295)); kind = $kr.Kind }
                if ($kr.Via) { $rec["via"] = ($kr.Via -replace '\.wc$', '') }
                if ($kr.HasPos) {
                    # Same local-vs-world block offset ambiguity as MergeBlocksForQuest: keep whichever snaps closer to geometry.
                    $snA = & $snapWorldToMap $kr.X $kr.Y $kr.Z $true
                    $snB = & $snapWorldToMap ($kr.X + $kb.bx * 160.0) ($kr.Y + $kb.by * 160.0) $kr.Z $true
                    $sn = if ($snB.dist -lt $snA.dist) { $snB } else { $snA }
                    if ($sn.dist -le 45.0) {
                        $rec["cell"] = [int]$sn.cell; $rec["u"] = $sn.u; $rec["v"] = $sn.v; $rec["z"] = $sn.z
                        $rec["precision"] = $kr.Precision; $rec["hops"] = $kr.Hops
                        $statKwAnchored++
                    }
                }
                [void]$kwOut.Add($rec); $kwSeen[$kwKey] = $true; $statKwTotal++
            }
        }
        if ($kwOut.Count -gt 0) { $kwCacheOut[$qName] = $kwOut.ToArray(); $statKwQuests++ }
        elseif ($kwCacheOut.ContainsKey($qName)) { [void]$kwCacheOut.Remove($qName) }
    }

    if ($chunkDirty -and -not $DryRun) {
        $jsonOut = $ser.Serialize($chunkObj)
        $outTxt = "/* On-demand 3D Quest Map Pack Chunk: $($cf.BaseName) */`r`nif(typeof __ddoRegisterQuestMapChunk === `"function`") { __ddoRegisterQuestMapChunk(`"$($cf.BaseName)`", $jsonOut); }`r`n"
        [IO.File]::WriteAllText($cf.FullName, $outTxt, $utf8NoBom)
    }
}

if (-not $DryRun) {
    $kwDir = Split-Path -Parent $kwCachePath
    if (-not (Test-Path $kwDir)) { [void](New-Item -ItemType Directory -Force -Path $kwDir) }
    [IO.File]::WriteAllText($kwCachePath, $ser.Serialize($kwCacheOut), $utf8NoBom)
}

$core.Dispose()

$locMobs = $statExact + $statRoom + $statBracket
$locPct = if ($statTotalMobs -gt 0) { [Math]::Round(100.0 * $locMobs / $statTotalMobs, 1) } else { 0 }
Write-Host "`n=== ZERO-SHIFT QUEST ENCOUNTER PLACEMENT & GATE-DAG EXTRACTION SUMMARY (V8 BOB HESS ENGINE SIGNALS) ==="
Write-Host ("  Quests processed        : {0} ({1} enriched, {2} multi-block w/ +{3} secondary blocks scanned, {4} custom-layout preserved, {5} no interior block)" -f $statQuests, $statEnriched, $statMultiBlockQuests, $statSecondaryBlocksScanned, $statCustomLayout, $statNoBlock)
Write-Host ("  Total enemies extracted : {0} ({1} ambush/BecomeMonster, {2} epic-only, {3} heroic-only, {4} hard+, {5} elite+, {6} auto-scaling, {7} door-spawn, {8} no-reaper, {9} wave gens)" -f $statTotalMobs, $statAmbush, $statEpicOnly, $statHeroicOnly, $statHardPlus, $statElitePlus, $statAutoScaling, $statDoorSpawn, $statNoReaper, $statWaveGens)
Write-Host ("  V8 Engine Hygiene       : story-phase NPCs preserved={0} | debug/hidden levers filtered={1} | PersistantOpen gates={2}" -f $statStoryPhaseNpcs, $statDebugLeversFiltered, $statPersistOpenGates)
Write-Host ("  Blind-spot recoveries   : classic 0x04000000 links={0} | Sec1 0x04 patrols={1} | Sec1 exact 0x01 mobs={2} | Cross-seam stubs={3} | Header BlockLinks bridged={4} | MapNote anchors={5} | Teleport anchors={6} | Direct 0x70/0x0AD4 mobs={7} | Sec3 True-Seeing mobs={8} | lt=0x0B rescued={9} | Parent-named={10} | Deep-BFS(4-6)={11} | Missing-0x01 bracket={12} | EncMap mobs={13}" -f $statClassicLinks, $statSec1Patrol04, $statSec1Combat01, $statCrossSeam, $statBlockLinkBridged, $statMapNoteAnchors, $statTeleportAnchors, $statDirect70, $statSec3Behav, $statLink0BRescued, $statGenNameInherited, $statDeepBfs, $statBracket01, $statEncMap)
Write-Host ("  Dungeon Alert overrides : {0} quests with custom G/Y/O/R thresholds | {1} quests with DA disabled (OnAggroChange=0)" -f $statCustomDaQuests, $statDaDisabledQuests)
Write-Host ("    Tier 1 (Exact Patrol/Trigger/MapNote) : {0,6} ({1,4:F1}%)" -f $statExact, $(if($statTotalMobs -gt 0){100.0*$statExact/$statTotalMobs}else{0}))
Write-Host ("    Tier 2 (Room-Anchored BFS <=3)        : {0,6} ({1,4:F1}%)" -f $statRoom, $(if($statTotalMobs -gt 0){100.0*$statRoom/$statTotalMobs}else{0}))
Write-Host ("    Tier 3 (0x04 ID-Bracketed <=25)       : {0,6} ({1,4:F1}%)" -f $statBracket, $(if($statTotalMobs -gt 0){100.0*$statBracket/$statTotalMobs}else{0}))
Write-Host ("    --> Anchored / Bracketed Subtotal     : {0,6} ({1,4:F1}%)" -f $locMobs, $locPct)
Write-Host ("    Unlocalized (HUD Drawer + Area Math)  : {0,6} ({1,4:F1}%)" -f $statEst, $(if($statTotalMobs -gt 0){100.0*$statEst/$statTotalMobs}else{0}))
Write-Host ("  Localized pack pins     : {0} (+ {1} wired gate-lever pins)" -f $statEncPins, $statLeverPinsAdded)
Write-Host ("  Mechanical gates wired  : {0} lever->door + {1} encounter->door across {2} quests" -f $statLeverGatesWired, $statEncGatesWired, $statQuestsWithGates)
Write-Host ("  Room-assignment nudges  : controller hubs blocked={0}" -f $statControllerHubs)
Write-Host ("  Script keywords cache   : {0} keywords across {1} quests ({2} anchored) -> wiki_exports/quest_script_keywords.json" -f $statKwTotal, $statKwQuests, $statKwAnchored)
