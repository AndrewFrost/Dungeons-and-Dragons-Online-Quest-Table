# Extracts authoritative monster stat blocks, spellbooks, on-hit/passive effects,
# peer-CR P90 benchmarks, and .dat-grounded Racial & Subtype trait links directly from
# local DDO .dat archives (read-only) into wiki_exports/dat_monsters_cache.json.
param(
    [string]$DdoDir = ""
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

if (-not $DdoDir) {
    foreach ($cand in @(
        "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
        "D:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
        "C:\Program Files\StandingStoneGames\Dungeons & Dragons Online"
    )) {
        if (Test-Path (Join-Path $cand "client_gamelogic.dat")) { $DdoDir = $cand; break }
    }
}
if (-not $DdoDir -or -not (Test-Path (Join-Path $DdoDir "client_gamelogic.dat"))) {
    throw "Could not find DDO installation containing client_gamelogic.dat. Pass -DdoDir '<path>'."
}

$bestiaryPath = Join-Path $root "wiki_exports\bestiary_monsters.json"
$outCachePath = Join-Path $root "wiki_exports\dat_monsters_cache.json"

Add-Type -AssemblyName System.Web.Extensions

$cs = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

public struct DatEnt { public uint Flags, Did, Size, DiskSize; public ulong Offset; }
public class DdoDatReader {
    public string Path;
    public uint BlockSize;
    public ulong FileSize;
    public Dictionary<uint, DatEnt> ByDid = new Dictionary<uint, DatEnt>();

    public static DdoDatReader Open(string p) {
        var d = new DdoDatReader { Path = p };
        using (var fs = File.Open(p, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            byte[] h = new byte[512]; fs.Read(h, 0, 512);
            d.BlockSize = BitConverter.ToUInt32(h, 0x144); d.FileSize = (ulong)fs.Length;
            d.Walk(fs, BitConverter.ToUInt32(h, 0x160), 0x99C, new HashSet<ulong>(), 0);
        }
        return d;
    }

    void Walk(FileStream fs, ulong off, uint szHint, HashSet<ulong> vis, int depth) {
        if (off == 0 || off >= FileSize || vis.Contains(off) || depth > 20) return;
        vis.Add(off);
        byte[] b = new byte[0x99C];
        fs.Position = (long)off;
        byte[] bh = new byte[8];
        if (fs.Read(bh, 0, 8) < 8) return;
        uint hu0 = BitConverter.ToUInt32(bh, 0), hnx = BitConverter.ToUInt32(bh, 4);
        if (hnx == 0) {
            if (fs.Read(b, 8, 0x994) < 0x1F8) return;
        } else {
            var hops = new List<Tuple<ulong, uint>>();
            hops.Add(Tuple.Create(off, hu0));
            ulong cur = hnx; int g = 0;
            while (cur != 0 && cur < FileSize && g++ < 32) {
                fs.Position = (long)cur;
                if (fs.Read(bh, 0, 8) < 8) break;
                hops.Add(Tuple.Create(cur, BitConverter.ToUInt32(bh, 0)));
                cur = BitConverter.ToUInt32(bh, 4);
            }
            if (hops.Count < 2 || hops[hops.Count - 1].Item2 != 0) return;
            int tailLen = (int)((szHint > 8 ? szHint : BlockSize) - 8);
            int nonHead = tailLen;
            for (int i = 1; i < hops.Count - 1; i++) nonHead += (int)hops[i - 1].Item2 - 8;
            int headLen = 0x994 - nonHead;
            if (tailLen <= 0 || headLen <= 0 || headLen > 0x994) return;
            int pos = 8;
            for (int i = hops.Count - 1; i >= 0; i--) {
                int len = (i == hops.Count - 1) ? headLen : (i == 0 ? tailLen : (int)hops[i - 1].Item2 - 8);
                if (len <= 0 || pos + len > b.Length) return;
                fs.Position = (long)hops[i].Item1 + 8;
                fs.Read(b, pos, len);
                pos += len;
            }
        }
        uint cnt = BitConverter.ToUInt32(b, 0x1F8); if (cnt > 62) return;
        for (int i = 0; i < (int)cnt; i++) {
            int o = 0x1FC + i * 32;
            var e = new DatEnt { Flags = BitConverter.ToUInt32(b, o), Did = BitConverter.ToUInt32(b, o + 4), Offset = BitConverter.ToUInt32(b, o + 8), Size = BitConverter.ToUInt32(b, o + 12), DiskSize = BitConverter.ToUInt32(b, o + 24) };
            if (e.Did != 0 && e.Size > 0 && e.Size < 50000000) ByDid[e.Did] = e;
        }
        if (BitConverter.ToUInt32(b, 0x00C) != 0) {
            for (int i = 0; i <= (int)cnt; i++) {
                uint cs = BitConverter.ToUInt32(b, 0x008 + i * 8);
                uint co = BitConverter.ToUInt32(b, 0x008 + i * 8 + 4);
                if (co != 0 && co < FileSize) Walk(fs, co, cs, vis, depth + 1);
            }
        }
    }

    public byte[] Read(FileStream fs, uint did) {
        DatEnt e; if (!ByDid.TryGetValue(did, out e) || e.Size == 0 || e.Size > 50000000) return null;
        byte[] raw = new byte[e.Size];
        fs.Position = (long)e.Offset;
        byte[] bh = new byte[8]; fs.Read(bh, 0, 8);
        uint u0 = BitConverter.ToUInt32(bh, 0), nx = BitConverter.ToUInt32(bh, 4);
        if (nx == 0) {
            fs.Read(raw, 0, (int)e.Size);
        } else {
            var hops = new List<Tuple<ulong, uint>>();
            hops.Add(Tuple.Create(e.Offset, u0));
            ulong cur = nx; int g = 0;
            while (cur != 0 && cur < FileSize && g++ < 256) {
                fs.Position = (long)cur;
                if (fs.Read(bh, 0, 8) < 8) break;
                hops.Add(Tuple.Create(cur, BitConverter.ToUInt32(bh, 0)));
                cur = BitConverter.ToUInt32(bh, 4);
            }
            bool okChain = false;
            if (hops.Count >= 2 && hops[hops.Count - 1].Item2 == 0) {
                int tailLen = (int)((e.DiskSize > 8 ? e.DiskSize : BlockSize) - 8);
                long nonHeadSum = tailLen;
                bool validLens = (tailLen > 0 && tailLen <= (int)e.Size);
                for (int i = 1; i < hops.Count - 1 && validLens; i++) {
                    long pl = (long)hops[i - 1].Item2 - 8;
                    if (pl <= 0 || pl > e.Size) { validLens = false; break; }
                    nonHeadSum += pl;
                }
                long headLen = (long)e.Size - nonHeadSum;
                if (validLens && headLen > 0 && headLen <= (long)e.Size) {
                    int pos = 0;
                    for (int i = hops.Count - 1; i >= 0; i--) {
                        int len = (i == hops.Count - 1) ? (int)headLen : (i == 0 ? tailLen : (int)(hops[i - 1].Item2 - 8));
                        fs.Position = (long)hops[i].Item1 + 8;
                        fs.Read(raw, pos, len);
                        pos += len;
                    }
                    okChain = (pos == (int)e.Size);
                }
            }
            if (!okChain) return null;
        }
        if (raw.Length >= 10 && raw[4] == 0x78 && (raw[5] == 0x9C || raw[5] == 0xDA || raw[5] == 0x01 || raw[5] == 0x5E)) {
            uint ul = BitConverter.ToUInt32(raw, 0);
            if (ul > 0 && ul < 64 * 1024 * 1024) {
                try {
                    using (var ms = new MemoryStream(raw, 6, raw.Length - 6))
                    using (var ds = new DeflateStream(ms, CompressionMode.Decompress))
                    using (var outMs = new MemoryStream((int)ul)) {
                        ds.CopyTo(outMs);
                        return outMs.ToArray();
                    }
                } catch { }
            }
        }
        return raw;
    }
}

public class DdoMonsterDatExtractor {
    static Dictionary<uint, string> ParsePropTable(byte[] raw) {
        var pn = new Dictionary<uint, string>();
        int pos = 16;
        for (int i = 0; i < 64 && i + 8 < raw.Length; i++) {
            if (raw[i] == 7 && Encoding.ASCII.GetString(raw, i + 1, 7) == "Invalid") { pos = i - 4; break; }
        }
        while (pos + 5 <= raw.Length) {
            uint pid = BitConverter.ToUInt32(raw, pos);
            int len = raw[pos + 4];
            if (len >= 1 && len <= 120 && pos + 5 + len <= raw.Length) {
                bool ok = true;
                for (int k = 0; k < len; k++) { byte c = raw[pos + 5 + k]; if (c < 32 || c > 126) { ok = false; break; } }
                if (ok) { if (!pn.ContainsKey(pid)) pn[pid] = Encoding.ASCII.GetString(raw, pos + 5, len); pos += 5 + len; continue; }
            }
            pos++;
        }
        return pn;
    }

    static Dictionary<uint, string> ParseEnumMapper(byte[] b) {
        var d = new Dictionary<uint, string>();
        if (b == null || b.Length < 16) return d;
        int pos = 4;
        while (pos + 6 <= b.Length) {
            int len = b[pos + 4];
            if (len >= 2 && len <= 80 && pos + 5 + len <= b.Length) {
                bool ok = true; int alpha = 0;
                for (int k = 0; k < len; k++) {
                    byte c = b[pos + 5 + k];
                    if (c < 32 || c > 126) { ok = false; break; }
                    if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')) alpha++;
                }
                if (ok && alpha >= 2) {
                    uint id = BitConverter.ToUInt32(b, pos);
                    if (!d.ContainsKey(id)) d[id] = Encoding.ASCII.GetString(b, pos + 5, len);
                    pos += 5 + len;
                    continue;
                }
            }
            pos++;
        }
        return d;
    }

    static Dictionary<uint, byte[]> _lCache = new Dictionary<uint, byte[]>();
    static string ReadStrToken(DdoDatReader ldat, FileStream lFs, uint token, uint did25) {
        if ((did25 >> 24) != 0x25 || !ldat.ByDid.ContainsKey(did25)) return "";
        byte[] b;
        if (!_lCache.TryGetValue(did25, out b)) { b = ldat.Read(lFs, did25); _lCache[did25] = b; }
        if (b == null || b.Length < 16) return "";
        byte t0 = (byte)(token & 0xFF), t1 = (byte)((token >> 8) & 0xFF), t2 = (byte)((token >> 16) & 0xFF), t3 = (byte)((token >> 24) & 0xFF);
        for (int p = 4; p + 12 < b.Length; p++) {
            if (b[p] == t0 && b[p + 1] == t1 && b[p + 2] == t2 && b[p + 3] == t3) {
                for (int d = 4; d <= 16; d++) {
                    if (p + d + 2 >= b.Length) break;
                    int chars = b[p + d];
                    if (chars >= 2 && chars < 200 && p + d + 1 + chars * 2 <= b.Length) {
                        bool ok = true; var sb = new StringBuilder();
                        for (int c = 0; c < chars; c++) {
                            ushort u = BitConverter.ToUInt16(b, p + d + 1 + c * 2);
                            if (u < 9 || u > 0x2500) { ok = false; break; }
                            sb.Append((u >= 32 && u < 127) ? (char)u : ' ');
                        }
                        if (ok && sb.ToString().Trim().Length >= 2) return sb.ToString().Trim();
                    }
                }
            }
        }
        return "";
    }

    static string GetPropStr(byte[] bb, uint targetPid, DdoDatReader ldat, FileStream lFs) {
        for (int p = 4; p + 18 <= bb.Length; p++) {
            uint v1 = BitConverter.ToUInt32(bb, p);
            if (v1 == targetPid && v1 == BitConverter.ToUInt32(bb, p + 4)) {
                for (int s = 8; s <= 14 && p + s + 8 <= bb.Length; s++) {
                    if (bb[p + s + 7] == 0x25) {
                        string nm = ReadStrToken(ldat, lFs, BitConverter.ToUInt32(bb, p + s), BitConverter.ToUInt32(bb, p + s + 4));
                        if (nm.Length > 0) return nm;
                    }
                }
            }
        }
        return "";
    }

    static string GetNameAny(byte[] bb, DdoDatReader ldat, FileStream lFs) {
        if (bb == null) return "";
        foreach (uint pid in new uint[] { 0x1000048Du, 0x10001A56u, 0x0000011Cu }) {
            string s = GetPropStr(bb, pid, ldat, lFs);
            if (s.Length > 0) return Regex.Replace(s, @"\[[^\]]+\]", "").Trim();
        }
        return "";
    }

    static string NormName(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        s = Regex.Replace(s, @"\s*\([^)]*\)\s*", " ");
        s = s.Replace("'", "").Replace("\u2019", "").Replace("-", " ");
        s = Regex.Replace(s, @"\s+", " ").Trim().ToLowerInvariant();
        return s;
    }

    static int AbilMod(int score) {
        if (score <= 0) return 0;
        return (int)Math.Floor((score - 10.0) / 2.0);
    }

    static double Percentile(List<int> sorted, double p) {
        if (sorted.Count == 0) return 0;
        double idx = p * (sorted.Count - 1);
        int lo = (int)Math.Floor(idx), hi = (int)Math.Ceiling(idx);
        if (lo == hi) return sorted[lo];
        return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
    }

    static readonly Dictionary<string, int> DrPartRank = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase) {
        {"Adamantine",1},{"Mithral",2},{"Silver",3},{"Cold Iron",4},{"Byeshk",5},{"Crystal",6},
        {"Bludgeon",7},{"Slashing",8},{"Piercing",9},{"Good",10},{"Evil",11},{"Lawful",12},{"Chaotic",13},{"Epic",14}
    };

    static List<string> DecodeDrMaskParts(ulong mask) {
        // Ignore Magic (bit 18) per design rule
        mask &= ~(1UL << 18);
        var parts = new List<string>();
        if (mask == 0) return parts;
        if ((mask & (1UL << 25)) != 0) { parts.Add("DR/-"); return parts; }
        if ((mask & (1UL << 13)) != 0) parts.Add("Adamantine");
        if ((mask & (1UL << 14)) != 0) parts.Add("Mithral");
        if ((mask & (1UL << 12)) != 0) parts.Add("Silver");
        if ((mask & (1UL << 15)) != 0) parts.Add("Cold Iron");
        if ((mask & (1UL << 35)) != 0) parts.Add("Byeshk");
        if ((mask & (1UL << 38)) != 0) parts.Add("Crystal");
        if ((mask & (1UL << 2)) != 0)  parts.Add("Bludgeon");
        if ((mask & (1UL << 0)) != 0)  parts.Add("Slashing");
        if ((mask & (1UL << 1)) != 0)  parts.Add("Piercing");
        if ((mask & (1UL << 8)) != 0)  parts.Add("Good");
        if ((mask & (1UL << 9)) != 0)  parts.Add("Evil");
        if ((mask & (1UL << 10)) != 0) parts.Add("Lawful");
        if ((mask & (1UL << 11)) != 0) parts.Add("Chaotic");
        if ((mask & (1UL << 17)) != 0) parts.Add("Epic");
        return parts;
    }

    static readonly Regex DangerSpellRx = new Regex(
        @"^(Eladar|Niac's Biting|Burning Blood|Melf's Acid|Black Dragon Bolt|Creeping Doom|Divine Punishment|" +
        @"Enervation|Energy Drain|Negative Energy|Ray of Enfeeblement|Symbol of Weakness|Waves of Exhaustion|Ray of Exhaustion|Feeblemind|" +
        @"Bestow Curse|Mummy's Curse|Cursed Wound|Anti-?Magic|Mordenkainen's Disjunction|Greater Dispel Magic|" +
        @"Hold Person|Hold Monster|Greater Command|Power Word|Finger of Death|Destruction|Slay Living|Wail of the Banshee|Implosion|Circle of Death|Phantasmal Killer|Trap the Soul|" +
        @"Disintegrate|Flesh to Stone|Sunburst|Searing Light|Blade Barrier|Cometfall|Meteor Swarm|Polar Ray|Horrid Wilting|Symbol of Death|Symbol of Stunning|Earthgrab|Cyclonic Blast|Chain Lightning|Delayed Blast Fireball|Otto's|Dominate|Fear|Web|Sleet Storm|Cloudkill|Acid Fog|Solid Fog|Incendiary Cloud|Mind Fog|Death Ward|True Seeing|Displacement|Globe of Invulnerability|Mantle of Invulnerability)",
        RegexOptions.IgnoreCase);

    static readonly Regex DangerEffRx = new Regex(
        @"(Bleeding Wound|Bleeding$|Slicing Blow|Hamstring|Severe Hamstring|Ripped Throat|Mauled|Howler Quills|Bleed Damage|Gaping Wound|Deep Rake|Shot Wound|Vistani Blood of Vengeance|" +
        @"Negative Level|Energy Drain|Enervation|Strength Damage|Taint of Shadow|Constitution Damage|Cursed Wound|Mummy's Curse|" +
        @"Anti-?Magic|Mantle of Invulnerability|Earthgrab|Poison:|Drow Weapon Poison|Feeblemind|Petrify|Zombie Explosion|Fast Healing|Regeneration|Deathblock|Spell Point Regeneration)",
        RegexOptions.IgnoreCase);

    static readonly HashSet<string> TanarriNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
        "Marilith","Balor","Hezrou","Vrock","Jarilith","Glabrezu","Babau","Quasit","Dretch","Lailat","Demon Queen","Shadow Demon","Bulezau","Chasme","Rutterkin","Nalfeshnee","Goristro","Molydeus","Sibriex"
    };

    class RawMon {
        public uint Did; public string Name, GenusName, SpeciesName;
        public double CR; public int Lvl, IsBoss, Incorp;
        public int HpMean, HpMin, HpMax, AC, Fort, Ref, Will, SR, Fortif, PRR, MRR, Eva, SneakImm, GhostTouch, TrueSeeing;
        public int BAB, CL; public float SpMult;
        public List<string> DrList = new List<string>();       // e.g. "Silver AND Good", "Silver OR Good", "Adamantine", "Physical -20%", "Physical -25%"
        public Dictionary<string, int> DrVals = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        public HashSet<string> Imm = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        public Dictionary<string, int> Abs = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        public Dictionary<string, int> Red = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        public Dictionary<string, int> Vuln = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        public Dictionary<string, int> Res50 = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        public int EnergyAbsPct = 0; // e.g. 65 for Iron/Clay Golem, 50 for Arcane Ooze, 25 for Flesh Golem
        public HashSet<string> Spells = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        public HashSet<string> Effects = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        public HashSet<string> RacialLinks = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    }

    public static void Run(string ddoDir, string bestiaryPath, string outCachePath) {
        var genDat = DdoDatReader.Open(Path.Combine(ddoDir, "client_general.dat"));
        var gdat = DdoDatReader.Open(Path.Combine(ddoDir, "client_gamelogic.dat"));
        var ldat = DdoDatReader.Open(Path.Combine(ddoDir, "client_local_English.dat"));

        Dictionary<uint, string> spcEnum, genEnum, trEnum;
        using (var fs = File.Open(genDat.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            spcEnum = ParseEnumMapper(genDat.Read(fs, 0x2300000Au));
            genEnum = ParseEnumMapper(genDat.Read(fs, 0x230000A7u));
            trEnum = ParseEnumMapper(genDat.Read(fs, 0x230000B5u));
        }

        // Load Bestiary monster names so we only export matched monsters to the JSON cache (plus full benchmarks!)
        var ser = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        var bestRoot = ser.Deserialize<Dictionary<string, object>>(File.ReadAllText(bestiaryPath, Encoding.UTF8));
        var bestList = bestRoot["monsters"] as System.Collections.ArrayList;
        var wantedExact = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var wantedNorm = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (Dictionary<string, object> bm in bestList) {
            string t = bm.ContainsKey("title") && bm["title"] != null ? bm["title"].ToString().Trim() : "";
            string n = bm.ContainsKey("name") && bm["name"] != null ? bm["name"].ToString().Trim() : t;
            if (t.Length > 0) {
                wantedExact.Add(t);
                wantedExact.Add(Regex.Replace(t, @"\s*\([^)]*\)\s*$", "").Trim());
                wantedNorm.Add(NormName(t));
            }
            if (n.Length > 0) { wantedExact.Add(n); wantedNorm.Add(NormName(n)); }
        }

        var allMons = new List<RawMon>();
        int racialLinkedCount = 0;

        using (var gFs = File.Open(gdat.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var lFs = File.Open(ldat.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            var pn = ParsePropTable(gdat.Read(gFs, 0x34000000u));

            var spellNameCache = new Dictionary<uint, string>();
            Func<uint, string> resolveSpell = (uint d70) => {
                string res;
                if (spellNameCache.TryGetValue(d70, out res)) return res;
                res = "";
                uint d79 = 0x79000000u | (d70 & 0x00FFFFFFu);
                if (gdat.ByDid.ContainsKey(d79)) {
                    var sb = gdat.Read(gFs, d79);
                    if (sb != null && sb.Length >= 16) {
                        for (int j = 4; j + 12 <= sb.Length; j++) {
                            if (BitConverter.ToUInt32(sb, j) == 0x100011CBu && BitConverter.ToUInt32(sb, j + 4) == 0x100011CBu) {
                                uint m70 = BitConverter.ToUInt32(sb, j + 8);
                                uint m79 = 0x79000000u | (m70 & 0x00FFFFFFu);
                                if (gdat.ByDid.ContainsKey(m79)) res = GetNameAny(gdat.Read(gFs, m79), ldat, lFs);
                                break;
                            }
                        }
                        if (res.Length == 0) res = GetNameAny(sb, ldat, lFs);
                    }
                }
                spellNameCache[d70] = res;
                return res;
            };

            var effNameCache = new Dictionary<uint, string>();
            Func<uint, string> resolveEff = (uint d70) => {
                string res;
                if (effNameCache.TryGetValue(d70, out res)) return res;
                res = "";
                uint d79 = 0x79000000u | (d70 & 0x00FFFFFFu);
                if (gdat.ByDid.ContainsKey(d79)) res = GetNameAny(gdat.Read(gFs, d79), ldat, lFs);
                effNameCache[d70] = res;
                return res;
            };

            var vulnPids = new Dictionary<string, string>();
            var resistPids = new Dictionary<string, string>();
            foreach (var pkv in pn) {
                string nm = pkv.Value;
                if (nm.EndsWith("_DamageVulnerability")) {
                    string el = nm.Substring(0, nm.Length - "_DamageVulnerability".Length);
                    if (el == "Electricity") el = "Electric";
                    else if (el == "Slash") el = "Slashing";
                    else if (el == "Pierce") el = "Piercing";
                    else if (el == "Bludgeon") el = "Bludgeon";
                    vulnPids[nm] = el;
                } else if (nm.EndsWith("_DamageResistance")) {
                    string el = nm.Substring(0, nm.Length - "_DamageResistance".Length);
                    if (el == "Electricity") el = "Electric";
                    resistPids[nm] = el;
                }
            }

            foreach (var kv in gdat.ByDid) {
                if ((kv.Key >> 24) != 0x79) continue;
                var bb = gdat.Read(gFs, kv.Key);
                if (bb == null || bb.Length < 100) continue;
                bool hasCR = false;
                for (int i = 4; i + 12 <= bb.Length; i++) {
                    if (BitConverter.ToUInt32(bb, i) == 0x10001A6Bu && BitConverter.ToUInt32(bb, i + 4) == 0x10001A6Bu) { hasCR = true; break; }
                }
                if (!hasCR) continue;
                string cleanNm = GetNameAny(bb, ldat, lFs).Trim();
                if (cleanNm.Length == 0) continue;

                float cr = -1, fortifF = 0, spMult = 1f;
                int lvl = 0, con = 10, dex = 10, wis = 10, acInnate = 0, sr = 0, fortBase = 0, refBase = 0, willBase = 0, prr = 0, mrr = 0, bab = 0, casterLvl = 0;
                int eva = 0, impEva = 0, sneakImm = 0, ghost = 0, trueSee = 0;
                uint genus = 0, species = 0, traits = 0;
                bool hasCon = false, hasDex = false, hasWis = false;
                string hd = "";
                var drFlags = new List<ulong>();
                var drVals = new List<int>();
                var vulnsMap = new Dictionary<string, float>(StringComparer.OrdinalIgnoreCase);
                var resMap = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
                var spellSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                var effSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

                for (int i = 4; i + 12 <= bb.Length; i++) {
                    uint p1 = BitConverter.ToUInt32(bb, i);
                    if (BitConverter.ToUInt32(bb, i + 4) != p1) continue;
                    string pnm;
                    if (!pn.TryGetValue(p1, out pnm)) { i += 7; continue; }
                    int iv = BitConverter.ToInt32(bb, i + 8);
                    uint uv = BitConverter.ToUInt32(bb, i + 8);
                    float fv = BitConverter.ToSingle(bb, i + 8);

                    if (p1 == 0x10001A6Bu) cr = fv;
                    else if (p1 == 0x10001585u) lvl = iv;
                    else if (p1 == 0x10000854u) bab = iv;
                    else if (p1 == 0x100008B4u) casterLvl = iv;
                    else if (p1 == 0x10006CDAu) { if (!float.IsNaN(fv) && !float.IsInfinity(fv) && fv >= 0.5f && fv <= 25f) spMult = fv; }
                    else if (p1 == 0x1000053Au) { con = iv; hasCon = true; }
                    else if (p1 == 0x1000053Bu) { dex = iv; hasDex = true; }
                    else if (p1 == 0x1000053Du) { wis = iv; hasWis = true; }
                    else if (p1 == 0x100008B9u) acInnate = iv;
                    else if (p1 == 0x10000E84u) fortBase = iv;
                    else if (p1 == 0x10000E90u) refBase = iv;
                    else if (p1 == 0x10000E8Fu) willBase = iv;
                    else if (p1 == 0x100008A3u) sr = iv;
                    else if (p1 == 0x100072C2u) prr = iv;
                    else if (p1 == 0x10009F19u) mrr = iv;
                    else if (p1 == 0x10000B24u) fortifF = (fv > 0.001f && fv < 10f) ? fv : (iv > 0 && iv <= 500 ? iv / 100f : 0f);
                    else if (p1 == 0x10001167u && iv > 0) eva = 1;
                    else if (p1 == 0x100011A5u && iv > 0) impEva = 1;
                    else if (p1 == 0x100012BFu && bb[i + 8] != 0) sneakImm = 1;
                    else if (p1 == 0x100037A8u && bb[i + 8] != 0) ghost = 1;
                    else if (p1 == 0x10002DFCu && bb[i + 8] != 0) trueSee = 1;
                    else if (p1 == 0x10000ABCu) genus = uv;
                    else if (p1 == 0x10000ABDu) species = uv;
                    else if (p1 == 0x10000ABEu) traits = uv;
                    else if (p1 == 0x1000080Fu) {
                        int sl = bb[i + 8];
                        if (sl >= 2 && sl <= 32 && i + 9 + sl <= bb.Length) hd = Encoding.ASCII.GetString(bb, i + 9, sl);
                    }
                    else if (p1 == 0x1000088Cu && i + 16 <= bb.Length) {
                        drFlags.Add(BitConverter.ToUInt64(bb, i + 8));
                        i += 15;
                        continue;
                    }
                    else if (p1 == 0x1000088Du) drVals.Add(iv);
                    else if (p1 == 0x1000191Eu) {
                        int cnt = iv;
                        if (cnt > 0 && cnt < 60 && i + 12 + cnt * 8 <= bb.Length) {
                            for (int k = 0; k < cnt; k++) {
                                uint d70 = BitConverter.ToUInt32(bb, i + 12 + k * 8 + 4);
                                if ((d70 >> 24) == 0x70) {
                                    string sn = resolveSpell(d70);
                                    if (sn.Length > 0) {
                                        if (sn.Equals("True Seeing", StringComparison.OrdinalIgnoreCase)) trueSee = 1;
                                        if (DangerSpellRx.IsMatch(sn)) spellSet.Add(sn);
                                    }
                                }
                            }
                        }
                    }
                    else if (p1 == 0x10000919u && (uv >> 24) == 0x70) {
                        string en = resolveEff(uv);
                        if (en.Length > 0) {
                            if (en.Equals("True Seeing", StringComparison.OrdinalIgnoreCase)) trueSee = 1;
                            if (en.IndexOf("Ghost Touch", StringComparison.OrdinalIgnoreCase) >= 0) ghost = 1;
                            if (en.Equals("Mantle of Invulnerability", StringComparison.OrdinalIgnoreCase)) effSet.Add("Mantle of Invulnerability");
                            else if (DangerEffRx.IsMatch(en)) effSet.Add(en);
                        }
                    }
                    else if (vulnPids.ContainsKey(pnm)) {
                        if (!float.IsNaN(fv) && !float.IsInfinity(fv) && fv >= -25.0f && fv <= 50.0f) {
                            vulnsMap[vulnPids[pnm]] = fv;
                        }
                    }
                    else if (resistPids.ContainsKey(pnm)) {
                        if (iv >= 50 && iv < 10000) resMap[resistPids[pnm]] = iv;
                    }
                    i += 7;
                }

                // Compute HP from HitDice (1dX+Y or flat integer) + CON mod * Level
                // Note: DDO encodes CR/Level Hit-Dice scaling directly inside the 1dX+Y HitDice string
                // (verified against live Elite Orc Footman 1D336+1008 + CON*19 = 1199-1534 HP, avg 1367).
                int hpMin = 0, hpMax = 0, hpMean = 0;
                int cm = (hasCon && con > 0 && lvl > 0) ? (AbilMod(con) * lvl) : 0;
                var hm = Regex.Match(hd, @"^(\d+)[dD](\d+)([+-]\d+)?");
                if (hm.Success) {
                    int cnt = int.Parse(hm.Groups[1].Value), sides = int.Parse(hm.Groups[2].Value);
                    int bon = hm.Groups[3].Success ? int.Parse(hm.Groups[3].Value) : 0;
                    hpMin = Math.Max(1, cnt + bon + cm);
                    hpMax = Math.Max(1, cnt * sides + bon + cm);
                    hpMean = (int)Math.Round((hpMin + hpMax) / 2.0);
                } else {
                    var hmFlat = Regex.Match(hd, @"^(\d+)$");
                    if (hmFlat.Success) {
                        int flatVal;
                        if (int.TryParse(hmFlat.Groups[1].Value, out flatVal) && flatVal >= 10 && flatVal <= 500000 && !(cr < 1.0f && flatVal > 500)) {
                            hpMin = Math.Max(1, flatVal + cm);
                            hpMax = hpMin;
                            hpMean = hpMin;
                        }
                    }
                }

                string spcName = spcEnum.ContainsKey(species) ? spcEnum[species] : "";
                // Decode primary Genus name from bitmask (bit k corresponds to enum k+1 in 0x230000A7)
                string genName = "";
                bool isUndeadGenus = (genus & (1u << 10)) != 0
                    || species == 2 || species == 5 || species == 6 || species == 7 || species == 14
                    || species == 49 || species == 55 || species == 58 || species == 60 || species == 106;
                bool isConstructGenus = (genus & (1u << 19)) != 0 || species == 8 || species == 11 || species == 115;
                bool isElementalGenus = ((genus & ((1u << 3) | (1u << 23) | (1u << 26) | (1u << 27))) != 0)
                    || spcName.EndsWith("Elemental", StringComparison.OrdinalIgnoreCase);
                bool isOozeGenus = spcName.Contains("Ooze") || spcName.Contains("Slime") || spcName.Contains("Pudding") || spcName.Contains("GelatinousCube") || spcName.Contains("Jelly");
                for (int bit = 0; bit < 32; bit++) {
                    if ((genus & (1u << bit)) != 0 && genEnum.ContainsKey((uint)(bit + 1))) {
                        genName = genEnum[(uint)(bit + 1)];
                        break;
                    }
                }
                if (genName == "LivingConstruct") isConstructGenus = false;
                if (genName.StartsWith("Undead")) isUndeadGenus = true;

                bool isNoInt = (traits & (1u << 29)) != 0;
                bool isFireTrait = (traits & (1u << 2)) != 0;
                bool isColdTrait = (traits & (1u << 5)) != 0;
                bool isBaatezu = (traits & (1u << 3)) != 0 || species == 9;
                bool isTanarri = (traits & (1u << 24)) != 0 || (species == 17 && TanarriNames.Any(t => cleanNm.IndexOf(t, StringComparison.OrdinalIgnoreCase) >= 0));
                bool isIncorp = (traits & (1u << 19)) != 0;
                int fortifPct = (int)Math.Round(fortifF * 100.0);
                if (fortifPct < 0 || fortifPct > 1000) fortifPct = 0;

                var m = new RawMon {
                    Did = kv.Key, Name = cleanNm, GenusName = genName, SpeciesName = spcName,
                    CR = Math.Round(cr, 2), Lvl = lvl,
                    IsBoss = ((traits & 1u) != 0) ? 1 : 0,
                    Incorp = isIncorp ? 1 : 0,
                    HpMin = hpMin, HpMax = hpMax, HpMean = hpMean,
                    AC = 10 + acInnate + (hasDex ? AbilMod(dex) : 0),
                    Fort = fortBase + (hasCon ? AbilMod(con) : 0),
                    Ref = refBase + (hasDex ? AbilMod(dex) : 0),
                    Will = willBase + (hasWis ? AbilMod(wis) : 0),
                    SR = sr, Fortif = fortifPct, PRR = prr, MRR = mrr,
                    BAB = bab, CL = casterLvl > 0 ? casterLvl : lvl, SpMult = spMult,
                    Eva = impEva == 1 ? 2 : (eva == 1 ? 1 : 0),
                    SneakImm = sneakImm, GhostTouch = ghost, TrueSeeing = trueSee,
                    Spells = spellSet, Effects = effSet
                };

                // Exact AND vs OR DR decoding from 64-bit DamageReductionFlags!
                var bypassRows = new List<Tuple<List<string>, int>>();
                int nd = Math.Min(drFlags.Count, drVals.Count);
                for (int k = 0; k < nd; k++) {
                    if (drVals[k] <= 0) continue;
                    var parts = DecodeDrMaskParts(drFlags[k]);
                    if (parts.Count == 0) continue;
                    if (parts.Count == 1 && parts[0] == "DR/-") {
                        m.DrList.Add("Physical -25%");
                        int curV; m.DrVals.TryGetValue("Physical -25%", out curV);
                        if (drVals[k] > curV) m.DrVals["Physical -25%"] = drVals[k];
                    } else {
                        bypassRows.Add(Tuple.Create(parts, drVals[k]));
                    }
                }
                if (bypassRows.Count >= 2) {
                    // Separate single-bit DR rows on the same monster -> AND (all active simultaneously, e.g. Adamantine AND Bludgeon!)
                    var singles = bypassRows.Where(x => x.Item1.Count == 1).ToList();
                    var multis = bypassRows.Where(x => x.Item1.Count >= 2).ToList();
                    var uniqSingles = singles.Select(x => x.Item1[0]).Distinct(StringComparer.OrdinalIgnoreCase)
                        .OrderBy(x => DrPartRank.ContainsKey(x) ? DrPartRank[x] : 99).ToList();
                    if (uniqSingles.Count >= 2) {
                        string lbl = string.Join(" AND ", uniqSingles);
                        int maxV = singles.Max(x => x.Item2);
                        m.DrList.Add(lbl);
                        m.DrVals[lbl] = maxV;
                    } else if (uniqSingles.Count == 1) {
                        m.DrList.Add(uniqSingles[0]);
                        m.DrVals[uniqSingles[0]] = singles.Max(x => x.Item2);
                    }
                    foreach (var mb in multis) {
                        var ord = mb.Item1.Distinct(StringComparer.OrdinalIgnoreCase)
                            .OrderBy(x => DrPartRank.ContainsKey(x) ? DrPartRank[x] : 99).ToList();
                        string lbl = string.Join(" OR ", ord);
                        m.DrList.Add(lbl);
                        int cv; m.DrVals.TryGetValue(lbl, out cv);
                        if (mb.Item2 > cv) m.DrVals[lbl] = mb.Item2;
                    }
                } else if (bypassRows.Count == 1) {
                    var br = bypassRows[0];
                    var ord = br.Item1.Distinct(StringComparer.OrdinalIgnoreCase)
                        .OrderBy(x => DrPartRank.ContainsKey(x) ? DrPartRank[x] : 99).ToList();
                    string lbl = ord.Count >= 2 ? string.Join(" OR ", ord) : ord[0];
                    m.DrList.Add(lbl);
                    m.DrVals[lbl] = br.Item2;
                }

                // Physical -20% (Elementals & creatures with Slash/Pierce/Bludgeon = 0.80)
                float vS = 1f, vP = 1f, vB = 1f;
                bool hS = vulnsMap.TryGetValue("Slashing", out vS);
                bool hP = vulnsMap.TryGetValue("Piercing", out vP);
                bool hB = vulnsMap.TryGetValue("Bludgeon", out vB);
                if (hS && hP && hB && vS > 0.05f && vS <= 0.85f && vP > 0.05f && vP <= 0.85f && vB > 0.05f && vB <= 0.85f) {
                    int pct = (int)Math.Round((1.0 - vS) * 100.0);
                    string pLbl = "Physical -" + pct + "%";
                    if (!m.DrList.Contains(pLbl)) m.DrList.Add(pLbl);
                    m.DrVals[pLbl] = pct;
                }

                // Explicit elemental/alignment/force/sonic/light + contextual Negative/Positive/Rust damage interactions
                var skipElems = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
                    "Slashing","Piercing","Bludgeon","Positive","Negative","Repair","Rust","Bane","Untyped","Fall","Drown","Trap"
                };
                var explicitRedList = new List<Tuple<string, int>>();
                foreach (var vkv in vulnsMap) {
                    float f = vkv.Value;
                    if (Math.Abs(f - 1.0f) <= 0.005f) continue;
                    // Contextual damage vulnerabilities on Positive (Undead ONLY — ignores living Heal Amp!),
                    // Negative (non-Undead ONLY — captures Rudus Caskrage 10x / +900% in Project Nemesis!),
                    // and Rust (Constructs ONLY)!
                    if (vkv.Key.Equals("Negative", StringComparison.OrdinalIgnoreCase)) {
                        if (!isUndeadGenus && f > 1.05f && f <= 50f) m.Vuln["Negative"] = (int)Math.Round(f * 100.0);
                        continue;
                    }
                    if (vkv.Key.Equals("Positive", StringComparison.OrdinalIgnoreCase)) {
                        if (isUndeadGenus && f > 1.05f && f <= 50f) m.Vuln["Positive"] = (int)Math.Round(f * 100.0);
                        continue;
                    }
                    if (vkv.Key.Equals("Rust", StringComparison.OrdinalIgnoreCase)) {
                        if (isConstructGenus && f > 1.05f && f <= 50f) m.Vuln["Rust"] = (int)Math.Round(f * 100.0);
                        continue;
                    }
                    if (skipElems.Contains(vkv.Key)) continue;
                    if (f < -0.005f) m.Abs[vkv.Key] = (int)Math.Round(-f * 100.0);
                    else if (Math.Abs(f) <= 0.005f) m.Imm.Add(vkv.Key);
                    else if (f < 0.995f) {
                        int pct = (int)Math.Round((1.0 - f) * 100.0);
                        m.Red[vkv.Key] = pct;
                        explicitRedList.Add(Tuple.Create(vkv.Key, pct));
                    }
                    else if (f > 1.05f) m.Vuln[vkv.Key] = (int)Math.Round(f * 100.0);
                }
                // Broad Energy Absorption (>= 5 spell/elemental types reduced by same >=25%, e.g. Golems & Arcane Ooze)
                if (explicitRedList.Count >= 5) {
                    var topG = explicitRedList.GroupBy(x => x.Item2).OrderByDescending(g => g.Count()).First();
                    if (topG.Count() >= 5 && topG.Key >= 25) m.EnergyAbsPct = topG.Key;
                }
                foreach (var rkv in resMap) m.Res50[rkv.Key] = rkv.Value;

                // === INTERNAL .DAT RACIAL & SUBTYPE TRAIT LINKER ===
                // Links innate Genus / Species / Creature_Traits immunities & traits WITHOUT overriding explicit stat-block overrides!
                // NOTE: Poison_DamageVulnerability is explicitly set on 41,327/41,330 CR templates (0.0 = truly immune to Poison damage;
                // 1.0 = takes normal Poison damage, e.g. Zombies/Vampires/Spectres who are only immune to poison status effects).
                // Therefore we NEVER infer Poison damage immunity from Genus/Species — only explicit Poison_DamageVulnerability == 0.0 applies!
                Func<string, bool> isElemUnsetOrOne = (string el) => {
                    float fv0;
                    if (!vulnsMap.TryGetValue(el, out fv0)) return true;
                    return Math.Abs(fv0 - 1.0f) <= 0.005f;
                };
                bool linkedAny = false;
                if (isUndeadGenus) {
                    if (m.Fortif == 0) { m.Fortif = 100; m.RacialLinks.Add("Undead:100%Fort"); linkedAny = true; }
                    if (isNoInt && m.SneakImm == 0) { m.SneakImm = 1; m.RacialLinks.Add("MindlessUndead:SneakImm"); linkedAny = true; }
                }
                if (isConstructGenus) {
                    if (m.Fortif == 0) { m.Fortif = 100; m.RacialLinks.Add("Construct:100%Fort"); linkedAny = true; }
                    if (isNoInt && m.SneakImm == 0) { m.SneakImm = 1; m.RacialLinks.Add("Construct:SneakImm"); linkedAny = true; }
                }
                if (isOozeGenus) {
                    if (m.Fortif == 0) { m.Fortif = 100; m.RacialLinks.Add("Ooze:100%Fort"); linkedAny = true; }
                    if (m.SneakImm == 0) { m.SneakImm = 1; m.RacialLinks.Add("Ooze:SneakImm"); linkedAny = true; }
                }
                if (isElementalGenus) {
                    if (m.Fortif == 0) { m.Fortif = 100; m.RacialLinks.Add("Elemental:100%Fort"); linkedAny = true; }
                    if (m.SneakImm == 0) { m.SneakImm = 1; m.RacialLinks.Add("Elemental:SneakImm"); linkedAny = true; }
                }
                if (species == 6) { // Skeleton
                    if (isElemUnsetOrOne("Cold") && !m.Abs.ContainsKey("Cold") && !m.Vuln.ContainsKey("Cold") && !isFireTrait) {
                        m.Imm.Add("Cold"); m.RacialLinks.Add("Skeleton:ColdImm"); linkedAny = true;
                    }
                }
                if (isFireTrait) {
                    if (isElemUnsetOrOne("Fire") && !m.Abs.ContainsKey("Fire")) { m.Imm.Add("Fire"); m.RacialLinks.Add("FireSubtype:FireImm"); linkedAny = true; }
                    if (isElemUnsetOrOne("Cold") && !m.Imm.Contains("Cold") && !m.Abs.ContainsKey("Cold")) { m.Vuln["Cold"] = 200; m.RacialLinks.Add("FireSubtype:ColdVuln200"); linkedAny = true; }
                }
                if (isColdTrait) {
                    if (isElemUnsetOrOne("Cold") && !m.Abs.ContainsKey("Cold")) { m.Imm.Add("Cold"); m.RacialLinks.Add("ColdSubtype:ColdImm"); linkedAny = true; }
                    if (isElemUnsetOrOne("Fire") && !m.Imm.Contains("Fire") && !m.Abs.ContainsKey("Fire")) { m.Vuln["Fire"] = 200; m.RacialLinks.Add("ColdSubtype:FireVuln200"); linkedAny = true; }
                }
                if (isBaatezu) {
                    if (isElemUnsetOrOne("Fire") && !m.Abs.ContainsKey("Fire") && !isColdTrait) { m.Imm.Add("Fire"); m.RacialLinks.Add("Devil:FireImm"); linkedAny = true; }
                }
                if (isTanarri) {
                    if (isElemUnsetOrOne("Electric") && !m.Abs.ContainsKey("Electric")) { m.Imm.Add("Electric"); m.RacialLinks.Add("Demon:ElecImm"); linkedAny = true; }
                }
                // Beholder-kin Antimagic Cone
                if (Regex.IsMatch(cleanNm, @"\b(Beholder|Doomsphere|Gauth|Eye Tyrant|Elder Orb|Death Tyrant)\b", RegexOptions.IgnoreCase) || spcName.Equals("Beholder", StringComparison.OrdinalIgnoreCase)) {
                    m.Effects.Add("Antimagic Cone (Beholder)");
                    m.RacialLinks.Add("Beholder:Antimagic");
                    linkedAny = true;
                }
                // Ensure Absorption always supersedes same-element Immunity
                foreach (var ak in m.Abs.Keys) m.Imm.Remove(ak);
                if (linkedAny) racialLinkedCount++;

                allMons.Add(m);
            }
        }

        // 2. Compute exact Peer-CR P90 benchmarks (CR 1..45) across ALL templates
        var crBench = new Dictionary<string, object>();
        for (int crInt = 1; crInt <= 45; crInt++) {
            double lo = crInt - 0.5, hi = crInt + 0.5;
            var sub = allMons.Where(x => x.CR >= lo && x.CR < hi && x.HpMean > 5).ToList();
            if (sub.Count < 15) sub = allMons.Where(x => x.CR >= crInt - 1.5 && x.CR <= crInt + 1.5 && x.HpMean > 5).ToList();
            if (sub.Count == 0) continue;
            var hps = sub.Select(x => x.HpMean).OrderBy(x => x).ToList();
            var acs = sub.Select(x => x.AC).OrderBy(x => x).ToList();
            var frt = sub.Select(x => x.Fort).OrderBy(x => x).ToList();
            var rfx = sub.Select(x => x.Ref).OrderBy(x => x).ToList();
            var wll = sub.Select(x => x.Will).OrderBy(x => x).ToList();
            var srs = sub.Where(x => x.SR > 0 && x.SR < 500).Select(x => x.SR).OrderBy(x => x).ToList();
            var bbs = sub.Where(x => x.BAB > 0).Select(x => x.BAB).OrderBy(x => x).ToList();
            crBench[crInt.ToString()] = new Dictionary<string, int> {
                {"hp", (int)Math.Round(Percentile(hps, 0.90))},
                {"ac", (int)Math.Round(Percentile(acs, 0.90))},
                {"fort", (int)Math.Round(Percentile(frt, 0.90))},
                {"ref", (int)Math.Round(Percentile(rfx, 0.90))},
                {"will", (int)Math.Round(Percentile(wll, 0.90))},
                {"sr", srs.Count > 0 ? (int)Math.Round(Percentile(srs, 0.90)) : 0},
                {"bab", bbs.Count > 0 ? (int)Math.Round(Percentile(bbs, 0.90)) : crInt}
            };
        }

        // 3. Aggregate matched Bestiary monsters by NormName + Tier (H: CR <= 22, E: CR >= 18)
        var byNorm = new Dictionary<string, List<RawMon>>(StringComparer.OrdinalIgnoreCase);
        foreach (var m in allMons) {
            string nn = NormName(m.Name);
            if (!wantedExact.Contains(m.Name) && !wantedNorm.Contains(nn)) continue;
            List<RawMon> l;
            if (!byNorm.TryGetValue(nn, out l)) { l = new List<RawMon>(); byNorm[nn] = l; }
            l.Add(m);
        }

        Func<List<RawMon>, Dictionary<string, object>> summarizeBucket = (List<RawMon> list) => {
            // Exact average + min/max range across templates in this CR bucket, including natural HitDice [HpMin..HpMax]!
            var withHp = list.Where(x => x.HpMean > 5).OrderBy(x => x.CR).ThenBy(x => x.HpMean).ToList();
            var src = withHp.Count > 0 ? withHp : list.OrderBy(x => x.CR).ToList();
            var mid = src[src.Count / 2];
            int hpAvg = (int)Math.Round(src.Average(x => x.HpMean));
            int hpMin = src.Min(x => x.HpMin > 0 ? x.HpMin : x.HpMean);
            int hpMax = src.Max(x => x.HpMax > 0 ? x.HpMax : x.HpMean);
            int acAvg = (int)Math.Round(src.Average(x => x.AC));
            int acMin = src.Min(x => x.AC);
            int acMax = src.Max(x => x.AC);
            int fAvg = (int)Math.Round(src.Average(x => x.Fort));
            int fMin = src.Min(x => x.Fort);
            int fMax = src.Max(x => x.Fort);
            int rAvg = (int)Math.Round(src.Average(x => x.Ref));
            int rMin = src.Min(x => x.Ref);
            int rMax = src.Max(x => x.Ref);
            int wAvg = (int)Math.Round(src.Average(x => x.Will));
            int wMin = src.Min(x => x.Will);
            int wMax = src.Max(x => x.Will);
            double crAvg = Math.Round(src.Average(x => x.CR), 1);

            var drMap = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            foreach (var r in list) {
                foreach (var kv in r.DrVals) {
                    int cv; drMap.TryGetValue(kv.Key, out cv);
                    if (kv.Value > cv) drMap[kv.Key] = kv.Value;
                }
            }
            var immSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var absMap = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            var redMap = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            var vulnMap = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            var res50Map = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            var spSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var efSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            int babAvg = (int)Math.Round(src.Average(x => x.BAB));
            int clMax = list.Max(x => x.CL);
            double spMultMax = Math.Round(list.Max(x => (double)x.SpMult), 2);
            int maxEAbs = 0;
            int maxSR = 0, maxPRR = 0, maxMRR = 0, maxEva = 0, anySneak = 0, anyGhost = 0, anyTS = 0, anyIncorp = 0;
            int fortifAvg = (int)Math.Round(src.Average(x => x.Fortif));
            int minFortif = src.Min(x => x.Fortif);
            int maxFortif = src.Max(x => x.Fortif);

            foreach (var r in list) {
                if (r.SR > maxSR) maxSR = r.SR;
                if (r.PRR > maxPRR) maxPRR = r.PRR;
                if (r.MRR > maxMRR) maxMRR = r.MRR;
                if (r.Eva > maxEva) maxEva = r.Eva;
                if (r.SneakImm > 0) anySneak = 1;
                if (r.GhostTouch > 0) anyGhost = 1;
                if (r.TrueSeeing > 0) anyTS = 1;
                if (r.Incorp > 0) anyIncorp = 1;
                if (r.EnergyAbsPct > maxEAbs) maxEAbs = r.EnergyAbsPct;
                foreach (var im in r.Imm) immSet.Add(im);
                foreach (var ab in r.Abs) { int cv; absMap.TryGetValue(ab.Key, out cv); if (ab.Value > cv) absMap[ab.Key] = ab.Value; }
                foreach (var rd in r.Red) { int cv; redMap.TryGetValue(rd.Key, out cv); if (rd.Value > cv) redMap[rd.Key] = rd.Value; }
                foreach (var vl in r.Vuln) { int cv; vulnMap.TryGetValue(vl.Key, out cv); if (vl.Value > cv) vulnMap[vl.Key] = vl.Value; }
                foreach (var rs in r.Res50) { int cv; res50Map.TryGetValue(rs.Key, out cv); if (rs.Value > cv) res50Map[rs.Key] = rs.Value; }
                foreach (var sp in r.Spells) spSet.Add(sp);
                foreach (var ef in r.Effects) efSet.Add(ef);
            }
            foreach (var ak in absMap.Keys) immSet.Remove(ak);

            var d = new Dictionary<string, object>();
            d["cr"] = crAvg;
            d["hp"] = hpAvg;
            if (hpMax > hpMin && hpMin > 0) { d["hpMin"] = hpMin; d["hpMax"] = hpMax; }
            d["ac"] = acAvg;
            if (acMax > acMin) { d["acMin"] = acMin; d["acMax"] = acMax; }
            d["fort"] = fAvg;
            d["ref"] = rAvg;
            d["will"] = wAvg;
            if (fMax > fMin || rMax > rMin || wMax > wMin) {
                d["svMin"] = new int[] { fMin, rMin, wMin };
                d["svMax"] = new int[] { fMax, rMax, wMax };
            }
            d["fortif"] = fortifAvg; // explicitly includes 0!
            if (maxFortif > minFortif) { d["ftMin"] = minFortif; d["ftMax"] = maxFortif; }
            if (anySneak > 0) d["sneakImm"] = 1;
            if (maxSR > 0) d["sr"] = maxSR;
            if (maxPRR > 0) d["prr"] = maxPRR;
            if (maxMRR > 0) d["mrr"] = maxMRR;
            if (maxEva > 0) d["eva"] = maxEva; // 1=Evasion, 2=Improved Evasion
            if (anyGhost > 0) d["ghostTouch"] = 1;
            if (anyTS > 0) d["trueSeeing"] = 1;
            if (anyIncorp > 0) d["incorp"] = 1;
            if (babAvg > 0) d["bab"] = babAvg;
            if (clMax > 0) d["cl"] = clMax;
            if (spMultMax > 1.05) d["spMult"] = spMultMax;
            if (drMap.Count > 0) d["dr"] = drMap;
            if (immSet.Count > 0) d["imm"] = immSet.OrderBy(x => x).ToList();
            if (absMap.Count > 0) d["abs"] = absMap;
            if (maxEAbs > 0) d["eAbs"] = maxEAbs;
            if (vulnMap.Count > 0) d["vuln"] = vulnMap;
            if (res50Map.Count > 0) d["res50"] = res50Map;
            if (spSet.Count > 0) d["spells"] = spSet.OrderBy(x => x).ToList();
            if (efSet.Count > 0) d["effects"] = efSet.OrderBy(x => x).ToList();
            if (!string.IsNullOrEmpty(mid.GenusName)) d["genus"] = mid.GenusName;
            if (!string.IsNullOrEmpty(mid.SpeciesName)) d["species"] = mid.SpeciesName;
            return d;
        };

        var monstersOut = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
        foreach (var kv in byNorm) {
            var hList = kv.Value.Where(x => x.CR <= 22).ToList();
            var eList = kv.Value.Where(x => x.CR >= 18).ToList();
            var entry = new Dictionary<string, object>();
            if (hList.Count > 0) entry["H"] = summarizeBucket(hList);
            if (eList.Count > 0) entry["E"] = summarizeBucket(eList);
            if (entry.Count == 0) entry["H"] = summarizeBucket(kv.Value);
            // Group by (CR, SpeciesName) to eliminate cross-subrace name collisions (e.g. Mentau Human vs Mentau Flesh Golem, Quartermaster Devil vs Warforged)!
            var byCr = kv.Value
                .GroupBy(x => ((x.CR < 1.0 ? Math.Round(x.CR, 2) : Math.Round(x.CR, 0)).ToString("G") + "|" + (x.SpeciesName ?? "")))
                .OrderBy(g => g.First().CR).ThenBy(g => g.First().SpeciesName)
                .Select(g => summarizeBucket(g.ToList()))
                .ToList();
            if (byCr.Count > 0) entry["byCr"] = byCr;
            monstersOut[kv.Key] = entry;
        }

        var rootOut = new Dictionary<string, object> {
            {"generatedAt", DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ")},
            {"totalDatTemplates", allMons.Count},
            {"racialLinkedTemplates", racialLinkedCount},
            {"matchedBestiaryNormNames", monstersOut.Count},
            {"crBenchmarks", crBench},
            {"monsters", monstersOut}
        };

        string json = ser.Serialize(rootOut);
        File.WriteAllText(outCachePath, json, new UTF8Encoding(false));
        Console.WriteLine(string.Format("Extracted {0:N0} .dat monster templates ({1:N0} racial/subtype-linked) -> {2:N0} matched Bestiary keys ({3:F1} KB)",
            allMons.Count, racialLinkedCount, monstersOut.Count, json.Length / 1024.0));
    }
}
'@

Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Core,System.Web.Extensions
[DdoMonsterDatExtractor]::Run($DdoDir, $bestiaryPath, $outCachePath)
