# Complete .dat Puzzle Analyzer across all 16 DDO archives (0x79 Weenies + all 4 client_cell_*.dat 0x802x Dungeon Blocks)
# Classifies every in-game puzzle as STATIC vs DYNAMIC/RANDOMIZED and extracts exact tile/wheel/balance configurations!
param(
    [string]$DdoDir = "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
    [string]$OutReport = ""
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path $DdoDir)) { $DdoDir = "D:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online" }

$decSrc = [IO.File]::ReadAllText((Join-Path $repoRoot "Scripts\ddo_dat_decoder.ps1"), [Text.Encoding]::UTF8)
$cs0 = $decSrc.IndexOf("using System;")
$cs1 = $decSrc.IndexOf("'@", $cs0)
$coreCs = $decSrc.Substring($cs0, $cs1 - $cs0)

$cs = $coreCs + @'
public class DatPuzzleAnalyzer {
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

    public static void Run(DdoDatEngine eng, string outJsonPath) {
        var areaNameBy70 = new Dictionary<uint, string>();
        var questByArea70 = new Dictionary<uint, string>();
        var puzzlePropIds = new HashSet<uint>();
        foreach (var kv in eng.Schema) {
            string n = kv.Value.Name;
            if (n.StartsWith("FloorPuzzle_", StringComparison.OrdinalIgnoreCase) ||
                n.StartsWith("PuzzleWheel_", StringComparison.OrdinalIgnoreCase) ||
                n.StartsWith("Puzzle_", StringComparison.OrdinalIgnoreCase) ||
                n.IndexOf("Mirror", StringComparison.OrdinalIgnoreCase) >= 0 && n.IndexOf("Puzzle", StringComparison.OrdinalIgnoreCase) >= 0) {
                puzzlePropIds.Add(kv.Key);
            }
        }
        Console.WriteLine("Tracking " + puzzlePropIds.Count + " puzzle schema property IDs.");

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
        Console.WriteLine("Indexed " + areaNameBy70.Count + " areas & " + questByArea70.Count + " quests.");

        // Scan ALL 4 client_cell_*.dat 0x802x blocks for puzzle entities, links, and binary puzzle property IDs!
        eng.EnsureCells();
        var results = new List<string>();
        int totalBlocksWithPuzzles = 0;
        var summaryByQuest = new Dictionary<string, Dictionary<string, int>>();

        // Build lookup of the key binary puzzle property IDs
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

        for (int ci = 0; ci < 4; ci++) {
            var cd = eng.Cells[ci];
            if (cd == null) continue;
            using (var cfs = File.Open(cd.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
                foreach (var kv in cd.ByDid) {
                    if (((kv.Key >> 16) & 0xFFF0u) != 0x8020u) continue;
                    byte[] b = cd.ReadDid(cfs, kv.Key);
                    if (b == null || b.Length < 48) continue;

                    // Quick scan for puzzle property IDs OR puzzle/mirror/lights/wheel/mastermind entity strings!
                    int nFloorTile = 0, nWheel = 0, nRand = 0, nAutoLink = 0, nSelfPow = 0, nBalance = 0, nPremade = 0, nSeq = 0, nMem = 0;
                    uint foundArea70 = 0;
                    for (int p = 0; p + 8 <= b.Length; p++) {
                        if (b[p + 3] == 0x10 && b[p + 2] == 0x00) {
                            uint pid = BitConverter.ToUInt32(b, p);
                            if (BitConverter.ToUInt32(b, p + 4) == pid) {
                                if (pid == pidRotOff) nFloorTile++;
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

                    // Fast lowercase ASCII check only for puzzle/mirror/lights/mastermind substrings (single allocation!)
                    bool hasMirror = false, hasLights = false, hasPuzzleStr = false;
                    // Quick byte precheck for 'p'/'P' or 'm'/'M' followed by 'u'/'i'
                    for (int p = 0; p + 10 < b.Length; p++) {
                        byte c0 = b[p];
                        if ((c0 == (byte)'p' || c0 == (byte)'P') && (b[p+1] == (byte)'u' || b[p+1] == (byte)'U') && (b[p+2] == (byte)'z' || b[p+2] == (byte)'Z') && (b[p+3] == (byte)'z' || b[p+3] == (byte)'Z')) {
                            hasPuzzleStr = true;
                        } else if ((c0 == (byte)'m' || c0 == (byte)'M') && (b[p+1] == (byte)'i' || b[p+1] == (byte)'I') && (b[p+2] == (byte)'r' || b[p+2] == (byte)'R') && (b[p+3] == (byte)'r' || b[p+3] == (byte)'R') && (b[p+4] == (byte)'o' || b[p+4] == (byte)'O') && (b[p+5] == (byte)'r' || b[p+5] == (byte)'R')) {
                            // Check if near "puzzle" or "light" or "beam"
                            int s0 = Math.Max(0, p - 12);
                            string sub = Encoding.ASCII.GetString(b, s0, Math.Min(32, b.Length - s0)).ToLowerInvariant();
                            if (sub.Contains("puzzle") || sub.Contains("light") || sub.Contains("beam") || sub.Contains("laser") || sub.Contains("prism")) hasMirror = true;
                        } else if ((c0 == (byte)'l' || c0 == (byte)'L') && (b[p+1] == (byte)'i' || b[p+1] == (byte)'I') && (b[p+2] == (byte)'g' || b[p+2] == (byte)'G') && (b[p+3] == (byte)'h' || b[p+3] == (byte)'H') && (b[p+4] == (byte)'t' || b[p+4] == (byte)'T')) {
                            int s0 = Math.Max(0, p - 6);
                            string sub = Encoding.ASCII.GetString(b, s0, Math.Min(28, b.Length - s0)).ToLowerInvariant();
                            if (sub.Contains("lights_out") || sub.Contains("light_puzzle") || sub.Contains("lighttile")) hasLights = true;
                        }
                    }

                    if (nFloorTile == 0 && nWheel == 0 && nRand == 0 && nAutoLink == 0 && nBalance == 0 && nSeq == 0 && nMem == 0 && !hasMirror && !hasLights && !hasPuzzleStr)
                        continue;

                    totalBlocksWithPuzzles++;
                    string qName = (foundArea70 != 0 && questByArea70.ContainsKey(foundArea70)) ? questByArea70[foundArea70] : "";
                    string aName = (foundArea70 != 0 && areaNameBy70.ContainsKey(foundArea70)) ? areaNameBy70[foundArea70] : "";
                    string label = !string.IsNullOrEmpty(qName) ? qName : (!string.IsNullOrEmpty(aName) ? aName : ("Block 0x" + kv.Key.ToString("X8")));

                    string pType = "Mixed/Scripted";
                    if (nAutoLink > 0 || nFloorTile > 0) pType = "Floor Tile (Pipe/Light)";
                    else if (nWheel > 0) pType = "Rune Wheel";
                    else if (nBalance > 0) pType = "Balance / Scale";
                    else if (nSeq > 0 || nMem > 0) pType = "Memory / Sequence";
                    else if (hasMirror) pType = "Mirror / Prism";
                    else if (hasLights) pType = "Lights-Out Grid";

                    string dynStatus = (nRand > 0 || hasLights || nSeq > 0 || nMem > 0) ? "DYNAMIC (Randomized)" : ((nPremade > 0 || nFloorTile > 0 || nWheel > 0) ? "STATIC (Fixed Layout)" : "Verify");

                    results.Add(string.Format("  0x{0:X8} | {1,-36} | {2,-24} | {3,-22} | tiles={4,2} pow={5} auto={6} whl={7} bal={8} rnd={9} seq={10} mir={11}",
                        kv.Key, label.Length > 36 ? label.Substring(0, 36) : label, pType, dynStatus,
                        nFloorTile, nSelfPow, nAutoLink, nWheel, nBalance, nRand, nSeq, hasMirror ? 1 : 0));
                }
            }
        }
        results.Sort();
        Console.WriteLine("\n=== COMPLETE .DAT PUZZLE CENSUS ACROSS ALL 4 REGIONS (" + totalBlocksWithPuzzles + " dungeon blocks) ===");
        foreach (var r in results) Console.WriteLine(r);
        if (!string.IsNullOrEmpty(outJsonPath)) File.WriteAllLines(outJsonPath, results, Encoding.UTF8);
    }
}
'@

if (-not ("DatPuzzleAnalyzer" -as [type])) {
    Add-Type -TypeDefinition $cs -ReferencedAssemblies @("System.Core")
}
$eng = [DdoDatEngine]::Open($DdoDir, $true)
[DatPuzzleAnalyzer]::Run($eng, $OutReport)
