# Complete .dat Puzzle Atlas Generator (Scans all 4 client_cell_*.dat archives + client_gamelogic.dat)
# Classifies every DDO quest puzzle as STATIC vs DYNAMIC/RANDOMIZED and exports JavaScript/dat_Puzzle_Atlas.js
param(
    [string]$DdoDir = "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online"
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path $DdoDir)) { $DdoDir = "D:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online" }
if (-not (Test-Path $DdoDir)) { throw "DDO directory not found: $DdoDir" }

$decSrc = [IO.File]::ReadAllText((Join-Path $repoRoot "Scripts\ddo_dat_decoder.ps1"), [Text.Encoding]::UTF8)
$cs0 = $decSrc.IndexOf("using System;")
$cs1 = $decSrc.IndexOf("'@", $cs0)
$coreCs = $decSrc.Substring($cs0, $cs1 - $cs0)

$cs = $coreCs + @'
public class DatPuzzleAtlasBuilder {
    public class BlockPuzzleInfo {
        public uint BlockDid;
        public string QuestName;
        public string AreaName;
        public int FloorTiles;
        public int NonZeroRot;
        public int SelfPower;
        public int AutoLinkless;
        public int WireLinks;
        public int DoorOutputs;
        public int Wheels;
        public int Balance;
        public int BalancePremade;
        public int Randomize;
        public int Sequence;
        public int Memory;
        public bool HasMirror;
        public bool HasLights;
    }

    static string CleanQ(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        s = s.Trim();
        if (s.Length >= 2 && s[0] == '"' && s[s.Length - 1] == '"') s = s.Substring(1, s.Length - 2);
        return s.Replace("\\q", "\"").Trim();
    }
    static uint ParseHex(string s) {
        if (string.IsNullOrEmpty(s)) return 0;
        int idx = s.IndexOf("0x", StringComparison.OrdinalIgnoreCase);
        if (idx < 0) return 0;
        int end = idx + 2;
        while (end < s.Length && Uri.IsHexDigit(s[end])) end++;
        uint v = 0;
        uint.TryParse(s.Substring(idx + 2, end - idx - 2), System.Globalization.NumberStyles.HexNumber, null, out v);
        return v;
    }

    public static List<BlockPuzzleInfo> ScanAll(DdoDatEngine eng) {
        var areaNameBy70 = new Dictionary<uint, string>();
        var questByArea70 = new Dictionary<uint, string>();

        using (var gfs = File.Open(eng.GameLogic.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var efs = File.Open(eng.LocalEnglish.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            uint pQName = 0x1000016Bu, pQDest = 0x10002760u, pAreaPub = 0x10002324u, pAreaMap = 0x10005671u;
            foreach (var kv in eng.GameLogic.ByDid) {
                if ((kv.Key >> 24) != 0x79u || kv.Value.Size < 24) continue;
                byte[] b = eng.GameLogic.ReadDid(gfs, kv.Key);
                if (b == null || b.Length < 10) continue;
                bool maybe = false;
                for (int p = 4; p + 8 <= b.Length; p++) {
                    if (b[p + 3] == 0x10 && b[p + 2] == 0x00) {
                        uint u = BitConverter.ToUInt32(b, p);
                        if ((u == pQName || u == pQDest || u == pAreaPub || u == pAreaMap) && BitConverter.ToUInt32(b, p + 4) == u) { maybe = true; break; }
                    }
                }
                if (!maybe) continue;
                var raw = eng.DecodePropertyBag(b, 4, efs);
                if (raw.Count == 0) continue;
                bool isArea = false; string an = "", qn = ""; uint dest70 = 0;
                foreach (var pkv in raw) {
                    if (pkv.Key.StartsWith("Area_")) isArea = true;
                    if (pkv.Key == "Area_Name" || (pkv.Key == "Name" && an == "")) an = CleanQ(pkv.Value);
                    if (pkv.Key == "Quest_Name") qn = CleanQ(pkv.Value);
                    if (pkv.Key == "Quest_DestinationAreaDID") dest70 = ParseHex(pkv.Value);
                }
                if (isArea && an != "") areaNameBy70[(kv.Key & 0x00FFFFFFu) | 0x70000000u] = an;
                if (dest70 != 0 && qn != "" && !questByArea70.ContainsKey(dest70)) questByArea70[dest70] = qn;
            }
        }

        eng.EnsureCells();
        var list = new List<BlockPuzzleInfo>();
        uint pidRandStart = 0x1000C5D1u;
        uint pidAutoLinkless = 0x100057EEu;
        uint pidRotOff = 0x100019AEu;
        uint pidSelfPow = 0x100019B1u;
        uint pidWheelRot = 0x10001B37u;
        uint pidWheelCol = 0x1000533Fu;
        uint pidBalPremade = 0x1000C66Fu;
        uint pidBalNum = 0x1000C5CCu;
        uint pidSeqLen = 0x1000ACE5u;
        uint pidMemOv = 0x1000DB10u;

        byte[] sigWire = Encoding.ASCII.GetBytes("FloorPuzzle_SL_");
        byte[] sigPowDoor = Encoding.ASCII.GetBytes("SL_WhilePowered");

        for (int ci = 0; ci < 4; ci++) {
            var cd = eng.Cells[ci];
            if (cd == null) continue;
            using (var cfs = File.Open(cd.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
                foreach (var kv in cd.ByDid) {
                    if (((kv.Key >> 16) & 0xFFF0u) != 0x8020u) continue;
                    byte[] b = cd.ReadDid(cfs, kv.Key);
                    if (b == null || b.Length < 48) continue;

                    int nFloorTile = 0, nNonZeroRot = 0, nWheel = 0, nRand = 0, nAutoLink = 0, nSelfPow = 0;
                    int nBalance = 0, nPremade = 0, nSeq = 0, nMem = 0, nWire = 0, nDoorOut = 0;
                    uint foundArea70 = 0;

                    for (int p = 0; p + 12 <= b.Length; p++) {
                        if (b[p + 3] == 0x10 && b[p + 2] == 0x00) {
                            uint pid = BitConverter.ToUInt32(b, p);
                            if (BitConverter.ToUInt32(b, p + 4) == pid) {
                                if (pid == pidRotOff) {
                                    nFloorTile++;
                                    uint rv = BitConverter.ToUInt32(b, p + 8);
                                    if (rv == 90 || rv == 180 || rv == 270) nNonZeroRot++;
                                }
                                else if (pid == pidSelfPow) nSelfPow++;
                                else if (pid == pidAutoLinkless) nAutoLink++;
                                else if (pid == pidWheelRot || pid == pidWheelCol) nWheel++;
                                else if (pid == pidRandStart) nRand++;
                                else if (pid == pidBalNum) nBalance++;
                                else if (pid == pidBalPremade) nPremade++;
                                else if (pid == pidSeqLen) nSeq++;
                                else if (pid == pidMemOv) nMem++;
                            }
                        } else if (foundArea70 == 0 && b[p + 3] == 0x70) {
                            uint d70 = BitConverter.ToUInt32(b, p);
                            if (areaNameBy70.ContainsKey(d70)) foundArea70 = d70;
                        }
                    }

                    bool hasMirror = false, hasLights = false, hasPuzzleStr = false;
                    for (int p = 0; p + 15 < b.Length; p++) {
                        byte c0 = b[p];
                        if (c0 == (byte)'F' && b[p + 1] == (byte)'l' && b[p + 5] == (byte)'P' && b[p + 11] == (byte)'_') {
                            bool ok = true;
                            for (int k = 0; k < sigWire.Length; k++) if (b[p + k] != sigWire[k]) { ok = false; break; }
                            if (ok) nWire++;
                        } else if (c0 == (byte)'S' && b[p + 1] == (byte)'L' && b[p + 2] == (byte)'_' && b[p + 3] == (byte)'W') {
                            bool ok = true;
                            for (int k = 0; k < sigPowDoor.Length; k++) if (b[p + k] != sigPowDoor[k]) { ok = false; break; }
                            if (ok) nDoorOut++;
                        } else if ((c0 == (byte)'p' || c0 == (byte)'P') && (b[p+1] == (byte)'u' || b[p+1] == (byte)'U') && (b[p+2] == (byte)'z' || b[p+2] == (byte)'Z') && (b[p+3] == (byte)'z' || b[p+3] == (byte)'Z')) {
                            hasPuzzleStr = true;
                        } else if ((c0 == (byte)'m' || c0 == (byte)'M') && (b[p+1] == (byte)'i' || b[p+1] == (byte)'I') && (b[p+2] == (byte)'r' || b[p+2] == (byte)'R') && (b[p+3] == (byte)'r' || b[p+3] == (byte)'R') && (b[p+4] == (byte)'o' || b[p+4] == (byte)'O') && (b[p+5] == (byte)'r' || b[p+5] == (byte)'R')) {
                            int s0 = Math.Max(0, p - 12);
                            string sub = Encoding.ASCII.GetString(b, s0, Math.Min(32, b.Length - s0)).ToLowerInvariant();
                            if (sub.Contains("puzzle") || sub.Contains("light") || sub.Contains("beam") || sub.Contains("laser") || sub.Contains("prism")) hasMirror = true;
                        } else if ((c0 == (byte)'l' || c0 == (byte)'L') && (b[p+1] == (byte)'i' || b[p+1] == (byte)'I') && (b[p+2] == (byte)'g' || b[p+2] == (byte)'G') && (b[p+3] == (byte)'h' || b[p+3] == (byte)'H') && (b[p+4] == (byte)'t' || b[p+4] == (byte)'T')) {
                            int s0 = Math.Max(0, p - 6);
                            string sub = Encoding.ASCII.GetString(b, s0, Math.Min(28, b.Length - s0)).ToLowerInvariant();
                            if (sub.Contains("lights_out") || sub.Contains("light_puzzle") || sub.Contains("lighttile")) hasLights = true;
                        }
                    }

                    if (nFloorTile == 0 && nWheel == 0 && nRand == 0 && nAutoLink == 0 && nBalance == 0 && nSeq == 0 && nMem == 0 && nWire == 0 && !hasMirror && !hasLights && !hasPuzzleStr)
                        continue;

                    string qName = (foundArea70 != 0 && questByArea70.ContainsKey(foundArea70)) ? questByArea70[foundArea70] : "";
                    string aName = (foundArea70 != 0 && areaNameBy70.ContainsKey(foundArea70)) ? areaNameBy70[foundArea70] : "";
                    list.Add(new BlockPuzzleInfo {
                        BlockDid = kv.Key, QuestName = qName, AreaName = aName,
                        FloorTiles = nFloorTile, NonZeroRot = nNonZeroRot, SelfPower = nSelfPow, AutoLinkless = nAutoLink,
                        WireLinks = nWire, DoorOutputs = nDoorOut, Wheels = nWheel, Balance = nBalance,
                        BalancePremade = nPremade, Randomize = nRand, Sequence = nSeq, Memory = nMem,
                        HasMirror = hasMirror, HasLights = hasLights
                    });
                }
            }
        }
        return list;
    }
}
'@

if (-not ("DatPuzzleAtlasBuilder" -as [type])) {
    Add-Type -TypeDefinition $cs -ReferencedAssemblies @("System.Core")
}
Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 100000000

Write-Host "Loading quest metadata from JSON_Table.js..."
$tblText = [IO.File]::ReadAllText((Join-Path $repoRoot "JavaScript\JSON_Table.js"), [Text.Encoding]::UTF8)
$a0 = $tblText.IndexOf("let table_Body_Array =")
$b0 = $tblText.IndexOf("[", $a0)
$b1 = $tblText.IndexOf("];", $b0)
$tableRows = $ser.DeserializeObject($tblText.Substring($b0, $b1 - $b0 + 1))

$questMeta = @{}
foreach ($r in $tableRows) {
    $qn = [string]$r["adventure_Name"]
    if (-not $qn) { continue }
    $k = $qn.ToLowerInvariant()
    $lvl = [int]$r["level"]
    $tier = [string]$r["adventure_Tier"]
    if (-not $questMeta.ContainsKey($k)) {
        $questMeta[$k] = @{
            quest = $qn
            hub   = [string]$r["location"]
            pack  = [string]$r["adventure_Pack"]
            levels = (New-Object System.Collections.ArrayList)
            tags  = (New-Object "System.Collections.Generic.HashSet[string]")
        }
    }
    $lbl = if ($tier -eq "Epic") { "E$lvl" } elseif ($tier -eq "Legendary") { "L$lvl" } else { "H$lvl" }
    if (-not $questMeta[$k].levels.Contains($lbl)) { [void]$questMeta[$k].levels.Add($lbl) }
    $qtags = $r["quest_Tags"]
    if ($qtags) { foreach ($t in $qtags) { [void]$questMeta[$k].tags.Add([string]$t) } }
}

Write-Host "Scanning all 4 client_cell_*.dat archives for puzzle blocks..."
$eng = [DdoDatEngine]::Open($DdoDir, $true)
$blocks = [DatPuzzleAtlasBuilder]::ScanAll($eng)
Write-Host ("Scanned " + $blocks.Count + " puzzle blocks.")

# Filter out dev/QA/hub-ambient blocks and aggregate by quest name
$excludeNames = @(
    "Test Jasons", "qa test", "Test D3-2", "Stormreach", "The Harbor", "The Marketplace",
    "House Deneith Enclave", "Phoenix Tavern", "Saltmarsh", "Festival Games", "Lordsmarch Bank",
    "Research Facility"
)
$excludeSet = New-Object "System.Collections.Generic.HashSet[string]" ([System.StringComparer]::OrdinalIgnoreCase)
foreach ($ex in $excludeNames) { [void]$excludeSet.Add($ex) }

# Known authoritative gameplay overrides for randomized / special puzzle quests whose RNG is server-scripted
$knownOverrides = @{
    "the shroud" = @{ cls = "dynamic"; ptype = "Lights-Out Grid"; solver = "lights"; preset = "shroud_4"; note = "Part 3 spawns randomized 3x3, 4x4, and 5x5 orthogonal Lights-Out floor puzzles (server-seeded each instance). Use GF(2) Lights-Out Solver." }
    "the codex war" = @{ cls = "dynamic"; ptype = "Lights-Out Grid"; solver = "lights"; preset = "shroud_4"; note = "Legendary Shroud Part 3 randomized 3x3/4x4/5x5 Lights-Out grids. Use GF(2) Lights-Out Solver." }
    "rainbow in the dark" = @{ cls = "dynamic"; ptype = "Lights-Out Grid"; solver = "lights"; preset = "rainbow_4"; note = "Randomized 4x4 orthogonal Lights-Out tile grid in side chamber. Use GF(2) Lights-Out Solver." }
    "running with the devils" = @{ cls = "dynamic"; ptype = "Lights-Out Grid"; solver = "lights"; preset = "devils_4"; note = "Randomized 4x4 orthogonal Lights-Out tile room. Use GF(2) Lights-Out Solver." }
    "ghost of a chance" = @{ cls = "hybrid"; ptype = "Floor Tile + Lights-Out"; solver = "lights"; preset = "ghost_3"; note = "Contains BOTH static light-pipe circuits (369 .dat tile props) AND a randomized 3x3 Lights-Out floor room (use GF(2) Solver)." }
    "acute delirium" = @{ cls = "dynamic"; ptype = "Lights-Out Grid"; solver = "lights"; preset = "delirium_5"; note = "Randomized 5x5 Lights-Out tile puzzle. Use GF(2) Lights-Out Solver." }
    "the reaver's fate" = @{ cls = "dynamic"; ptype = "Mastermind Code"; solver = "reaver"; preset = ""; note = "Server-randomized 4-rune / 6-color Mastermind code (1,296 combinations). Minimax solver guarantees solve in <= 4-5 pulls." }
    "monastery of the scorpion" = @{ cls = "hybrid"; ptype = "Tile Path + Light Pipes"; solver = "monastery"; preset = ""; note = "Contains static floor-tile circuits (94 .dat tile props) plus Sannyasi's dynamic 5x5 end-boss floor-rune grid (use Monastery Solver)." }
    "in the flesh" = @{ cls = "dynamic"; ptype = "Rune Wheel (Randomized)"; solver = ""; preset = ""; note = "5 randomized rune wheels / color lock combinations seeded per instance." }
    "oghma's song" = @{ cls = "dynamic"; ptype = "Floor Tile (Randomized)"; solver = ""; preset = ""; note = "Dynamic tile/musical puzzle seeded per instance (38 tile props, 70 auto-linkless)." }
    "the pit" = @{ cls = "static"; ptype = "Vertical Valves & Pipes"; solver = "guides"; preset = "The Pit"; note = "100% Static layout: Security Center + Furnaces 1, 2, 3 + Main Breaker (50 floor-tile + 6 wheel props in .dat). Fixed optimal solve path." }
    "the crucible" = @{ cls = "static"; ptype = "Maze Switches & Wheel"; solver = "guides"; preset = "The Crucible"; note = "100% Static 4-gate maze switch order (NE -> NW -> SW -> SE), Agility beam, Instinct corridor, and underwater Endurance valves." }
    "the shadow crypt" = @{ cls = "static"; ptype = "Color Gear Routing"; solver = "guides"; preset = "The Shadow Crypt"; note = "100% Static RGB color-wing portal graph; 8 gears needed in 1 continuous loop." }
    "the lords of dust" = @{ cls = "static"; ptype = "Floor Rune Path"; solver = "guides"; preset = "The Lords of Dust"; note = "Symbol printed above doorway sets the safe column; corridor 2 jump-skippable on outer trim with Jump 40 + FF." }
    "the xorian cipher" = @{ cls = "static"; ptype = "Floor Pipes & 4-Plate Room"; solver = "guides"; preset = "The Xorian Cipher"; note = "Static 4-pressure-plate vault + 73 fixed floor-tile puzzle properties (.dat)." }
    "the storehouse's secret" = @{ cls = "static"; ptype = "Floor Tile (Pipe/Light)"; solver = "guides"; preset = "The Storehouse's Secret"; note = "Static Korthos cellar floor-tile circuit (wired 0x04 graph + 1 self-powering source + 4 rotated tiles -> opens gate)." }
    "redemption" = @{ cls = "static"; ptype = "Floor Tile (Pipe/Light)"; solver = "guides"; preset = "Redemption"; note = "Static Korthos temple floor-tile circuit (26 tile props, 6 power sources in .dat, 0 randomization)." }
    "stopping the sahuagin" = @{ cls = "static"; ptype = "Floor Tile (Pipe/Light)"; solver = "guides"; preset = "Stopping the Sahuagin"; note = "Static Sahuagin shrine light-pipe puzzle (50 tile props, 16 power sources in .dat, 0 randomization)." }
    "the tide turns" = @{ cls = "static"; ptype = "Floor Tile (Pipe/Light)"; solver = "guides"; preset = "The Tide Turns"; note = "Static Sentinels light-tile room + wall-valve corridor (14 tile props, 11 power sources in .dat)." }
    "housekeeping" = @{ cls = "static"; ptype = "Floor Tile (Pipe/Light)"; solver = "guides"; preset = "Housekeeping"; note = "Static Sharn auto-linkless floor-tile vault puzzle (13 tile props, 2 power sources, 35 auto-linkless in .dat)." }
    "under the big top" = @{ cls = "static"; ptype = "Rune Wheel"; solver = "guides"; preset = "Under the Big Top"; note = "Static Phiarlan Carnival rune wheels across 4 dungeon blocks (76 total wheel props in .dat, 0 randomization)." }
    "the vault of night" = @{ cls = "static"; ptype = "Floor Tile + Rune Wheel"; solver = "guides"; preset = "The Vault of Night"; note = "Static Von5 vault puzzle wings (231 floor-tile props, 8 sources, 3 wheels in .dat)." }
    "the haunted halls of eveningstar" = @{ cls = "static"; ptype = "Floor Tile (Pipe/Light)"; solver = "guides"; preset = "The Haunted Halls of Eveningstar"; note = "Static floor-tile circuit (30 tile props, 36 auto-linkless in .dat)." }
    "the devil's details" = @{ cls = "static"; ptype = "Floor Tile (Pipe/Light)"; solver = "guides"; preset = "The Devil's Details"; note = "Static auto-linkless floor-tile puzzle (70 tile props, 2 sources, 42 auto-linkless in .dat)." }
    "the final enemy" = @{ cls = "static"; ptype = "Floor Tile (Pipe/Light)"; solver = "guides"; preset = "The Final Enemy"; note = "Static Saltmarsh 5x5 tile circuit (25 tile props, 25 sources/auto-linkless in .dat)." }
    "old baba's hut" = @{ cls = "static"; ptype = "Floor Tile (Large Multi-Room)"; solver = ""; preset = ""; note = "Static multi-wing floor-tile circuits (1,089 tile props, 6 power sources, 310 auto-linkless in .dat)." }
    "project nemesis" = @{ cls = "static"; ptype = "Floor Tile (Pipe/Light)"; solver = ""; preset = ""; note = "Static Sharn raid floor-tile rooms (102 tile props, 28 power sources, 146 auto-linkless in .dat)." }
    "halls of shan-to-kor" = @{ cls = "dynamic"; ptype = "Balance / Scale"; solver = ""; preset = ""; note = "Explicit Puzzle_Randomize@Startup=8 with Balance/Scale mechanics in .dat." }
    "the bark and the blade" = @{ cls = "dynamic"; ptype = "Balance / Scale"; solver = ""; preset = ""; note = "Explicit Puzzle_Randomize@Startup=1 with Balance/Scale puzzle in .dat." }
    "law and order" = @{ cls = "dynamic"; ptype = "Floor Tile (Randomized)"; solver = ""; preset = ""; note = "Explicit Puzzle_Randomize@Startup=2 on auto-linkless floor-tile puzzle in .dat." }
    "seizing the dawn" = @{ cls = "dynamic"; ptype = "Scripted (Randomized)"; solver = ""; preset = ""; note = "Explicit Puzzle_Randomize@Startup=1 in .dat." }
    "the dryad and the demigod" = @{ cls = "dynamic"; ptype = "Raid Mechanic (Randomized)"; solver = ""; preset = ""; note = "Explicit Puzzle_Randomize@Startup across 4 raid blocks in .dat." }
    "the ruins of thunderholme" = @{ cls = "static"; ptype = "Mirror / Prism"; solver = ""; preset = ""; note = "Static mirror/light-beam alignment puzzle in Thunderholme." }
    "the fetid wedding" = @{ cls = "static"; ptype = "Mirror / Prism"; solver = ""; preset = ""; note = "Mirror/light-beam puzzle in Saltmarsh." }
    "records of the past" = @{ cls = "static"; ptype = "Floor Tile + Mirror"; solver = ""; preset = ""; note = "Static floor-tile (136 props) + mirror beam puzzle in .dat." }
}

$agg = @{}
foreach ($blk in $blocks) {
    $rawName = if ($blk.QuestName) { $blk.QuestName } elseif ($blk.AreaName) { $blk.AreaName } else { "" }
    if (-not $rawName) { continue }
    if ($excludeSet.Contains($rawName)) { continue }
    if ($rawName -match "^Block 0x|^Test |qa test") { continue }

    $k = $rawName.ToLowerInvariant()
    if (-not $agg.ContainsKey($k)) {
        $agg[$k] = @{
            quest = $rawName
            blocks = (New-Object System.Collections.ArrayList)
            tiles = 0; nzRot = 0; pow = 0; auto = 0; wire = 0; doors = 0
            wheels = 0; bal = 0; balPre = 0; rnd = 0; seq = 0; mem = 0
            mir = $false; lights = $false
        }
    }
    $a = $agg[$k]
    [void]$a.blocks.Add(("0x" + $blk.BlockDid.ToString("X8")))
    $a.tiles += $blk.FloorTiles
    $a.nzRot += $blk.NonZeroRot
    $a.pow += $blk.SelfPower
    $a.auto += $blk.AutoLinkless
    $a.wire += $blk.WireLinks
    $a.doors += $blk.DoorOutputs
    $a.wheels += $blk.Wheels
    $a.bal += $blk.Balance
    $a.balPre += $blk.BalancePremade
    $a.rnd += $blk.Randomize
    $a.seq += $blk.Sequence
    $a.mem += $blk.Memory
    if ($blk.HasMirror) { $a.mir = $true }
    if ($blk.HasLights) { $a.lights = $true }
}

# Ensure every known override quest (like Shroud, Reaver's Fate, Shadow Crypt, Rainbow in the Dark, etc.) is included even if its puzzle is 100% server-scripted!
foreach ($ok in $knownOverrides.Keys) {
    if (-not $agg.ContainsKey($ok)) {
        $disp = if ($questMeta.ContainsKey($ok)) { $questMeta[$ok].quest } else { (Get-Culture).TextInfo.ToTitleCase($ok) }
        $agg[$ok] = @{
            quest = $disp
            blocks = (New-Object System.Collections.ArrayList)
            tiles = 0; nzRot = 0; pow = 0; auto = 0; wire = 0; doors = 0
            wheels = 0; bal = 0; balPre = 0; rnd = 0; seq = 0; mem = 0
            mir = $false; lights = $false
        }
    }
}

$entries = New-Object System.Collections.ArrayList
$cntStatic = 0; $cntDynamic = 0; $cntHybrid = 0; $cntVerify = 0

foreach ($k in ($agg.Keys | Sort-Object)) {
    $a = $agg[$k]
    $qm = if ($questMeta.ContainsKey($k)) { $questMeta[$k] } else { $null }
    $ov = if ($knownOverrides.ContainsKey($k)) { $knownOverrides[$k] } else { $null }

    # Determine puzzle type
    $ptype = "Scripted / Mixed"
    if ($a.tiles -gt 0 -or $a.auto -gt 0 -or $a.wire -gt 0) {
        if ($a.wheels -gt 0) { $ptype = "Floor Tile + Rune Wheel" }
        elseif ($a.mir) { $ptype = "Floor Tile + Mirror" }
        else { $ptype = "Floor Tile (Pipe/Light)" }
    } elseif ($a.wheels -gt 0) {
        $ptype = "Rune Wheel"
    } elseif ($a.bal -gt 0) {
        $ptype = "Balance / Scale"
    } elseif ($a.seq -gt 0 -or $a.mem -gt 0) {
        $ptype = "Memory / Sequence"
    } elseif ($a.mir) {
        $ptype = "Mirror / Prism"
    } elseif ($a.lights) {
        $ptype = "Lights-Out Grid"
    }

    # Determine static vs dynamic classification
    $cls = "verify"
    if ($a.rnd -gt 0 -or $a.lights -or $a.seq -gt 0 -or $a.mem -gt 0) {
        $cls = "dynamic"
    } elseif ($a.tiles -gt 0 -or $a.wheels -gt 0 -or $a.balPre -gt 0 -or $a.wire -gt 0 -or $a.auto -gt 0) {
        $cls = "static"
    }

    $solver = ""
    $preset = ""
    $note = ""
    if ($ov) {
        $cls = $ov.cls
        $ptype = $ov.ptype
        $solver = $ov.solver
        $preset = $ov.preset
        $note = $ov.note
    } else {
        # Auto-generate crisp telemetry note from .dat properties
        $parts = New-Object System.Collections.ArrayList
        if ($a.tiles -gt 0) { [void]$parts.Add("$($a.tiles) tile rot overrides ($($a.nzRot) pre-rotated)") }
        if ($a.pow -gt 0) { [void]$parts.Add("$($a.pow) power sources") }
        if ($a.auto -gt 0) { [void]$parts.Add("Auto-Linkless grid ($($a.auto))") }
        elseif ($a.wire -gt 0) { [void]$parts.Add("$($a.wire) explicit wire links") }
        if ($a.doors -gt 0) { [void]$parts.Add("$($a.doors) powered door outputs") }
        if ($a.wheels -gt 0) { [void]$parts.Add("$($a.wheels) rune wheel overrides") }
        if ($a.bal -gt 0) { [void]$parts.Add("$($a.bal) balance scale objects") }
        if ($a.rnd -gt 0) { [void]$parts.Add("Puzzle_Randomize@Startup=$($a.rnd)") }
        if ($a.mir) { [void]$parts.Add("mirror/light-beam entity") }
        if ($parts.Count -eq 0) { [void]$parts.Add("Scripted/trigger puzzle entity detected in .dat block") }
        $note = ($parts -join " | ")
    }

    if ($cls -eq "static") { $cntStatic++ }
    elseif ($cls -eq "dynamic") { $cntDynamic++ }
    elseif ($cls -eq "hybrid") { $cntHybrid++ }
    else { $cntVerify++ }

    $hub = if ($qm) { $qm.hub } else { "Event / Other" }
    $pack = if ($qm) { $qm.pack } else { "" }
    $lvls = if ($qm -and $qm.levels.Count -gt 0) { ($qm.levels -join " / ") } else { "-" }

    $blkSet = New-Object "System.Collections.Generic.HashSet[string]"
    $blkArr = New-Object "System.Collections.Generic.List[string]"
    foreach ($bid in $a.blocks) { if ($blkSet.Add([string]$bid)) { $blkArr.Add([string]$bid) } }

    $obj = [ordered]@{
        quest   = [string]$a.quest
        hub     = [string]$hub
        pack    = [string]$pack
        levels  = [string]$lvls
        cls     = [string]$cls
        ptype   = [string]$ptype
        tiles   = [int]$a.tiles
        nzRot   = [int]$a.nzRot
        pow     = [int]$a.pow
        auto    = [int]$a.auto
        wire    = [int]$a.wire
        doors   = [int]$a.doors
        wheels  = [int]$a.wheels
        rnd     = [int]$a.rnd
        blocks  = $blkArr.ToArray()
        solver  = [string]$solver
        preset  = [string]$preset
        note    = [string]$note
    }
    [void]$entries.Add($obj)
}

$outObj = [ordered]@{
    meta = [ordered]@{
        scannedBlocks = $blocks.Count
        totalQuests   = $entries.Count
        staticCount   = $cntStatic
        dynamicCount  = $cntDynamic
        hybridCount   = $cntHybrid
        verifyCount   = $cntVerify
        engineNotes   = "Static floor-tile puzzles store deterministic FloorPuzzle_RotationalOffset (0/90/180/270), FloorPuzzle_SelfPowering, and FloorPuzzle_AutomaticLinkless_Enabled / wire links in client_cell_1..4.dat with Puzzle_Randomize@Startup=0. Dynamic puzzles explicitly set Puzzle_Randomize@Startup (0x1000C5D1) or use server-seeded Lights-Out / Mastermind / Balance / Sequence generators."
    }
    quests = $entries
}

$json = ($outObj | ConvertTo-Json -Depth 6 -Compress)
$outPath = Join-Path $repoRoot "JavaScript\dat_Puzzle_Atlas.js"
$jsContent = "/* Auto-generated from all 4 DDO client_cell_*.dat archives + client_gamelogic.dat via Scripts/build_dat_puzzle_atlas.ps1 */`n" +
             "const DDO_DAT_PUZZLE_ATLAS = " + $json + ";`n"
[IO.File]::WriteAllText($outPath, $jsContent, (New-Object System.Text.UTF8Encoding($false)))
$kb = [math]::Round((Get-Item $outPath).Length / 1024.0, 1)
Write-Host ("Wrote $outPath ($kb KB): $($entries.Count) quests | Static=$cntStatic | Dynamic=$cntDynamic | Hybrid=$cntHybrid | Scripted/Verify=$cntVerify")
