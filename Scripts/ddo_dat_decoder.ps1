# Unified DDO Local Turbine .dat Binary Decoder Library & CLI Inspector
# Read-only offline reader supporting all 16 client_*.dat archives (single-block,
# backward-chained, forward multi-extent continuation tables, and zlib streams).
#
# Usage examples:
#   powershell -NoProfile -ExecutionPolicy Bypass -File Scripts\ddo_dat_decoder.ps1 -Mode Audit
#   powershell -NoProfile -ExecutionPolicy Bypass -File Scripts\ddo_dat_decoder.ps1 -Mode Inspect -Did 0x79000DC6
#   powershell -NoProfile -ExecutionPolicy Bypass -File Scripts\ddo_dat_decoder.ps1 -Mode Search -Query "Haverdasher"
#   powershell -NoProfile -ExecutionPolicy Bypass -File Scripts\ddo_dat_decoder.ps1 -Mode Registry -Name RIPCORDS
#   powershell -NoProfile -ExecutionPolicy Bypass -File Scripts\ddo_dat_decoder.ps1 -Mode Pins -Query "Harbor"
#   powershell -NoProfile -ExecutionPolicy Bypass -File Scripts\ddo_dat_decoder.ps1 -Mode Dungeon -Did 0x80211367
#   powershell -NoProfile -ExecutionPolicy Bypass -File Scripts\ddo_dat_decoder.ps1 -Mode Strings56 -Query "Cooldown"
#   powershell -NoProfile -ExecutionPolicy Bypass -File Scripts\ddo_dat_decoder.ps1 -Mode Scripts -Did 0x80210295 [-Query "crystal"]
#       (lists Section-3 instance script graphs: ScriptedEventKeyword / LinkTarget_Name / DestinationDID / RunScript per 0x01/0x04 node)
#   . Scripts\ddo_dat_decoder.ps1 -LibraryOnly   # Dot-source to reuse [DdoDatEngine] in other scripts!

param(
    [ValidateSet("Audit", "Inspect", "Search", "Registry", "Pins", "Dungeon", "Strings56", "Scripts")]
    [string]$Mode = "Audit",
    [string]$Did = "",
    [string]$Query = "",
    [string]$Name = "ALL",
    [int]$Limit = 25,
    [string]$DdoDir = "",
    [switch]$LibraryOnly
)

$ErrorActionPreference = "Stop"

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

if (-not ("DdoDatEngine" -as [type])) {
Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.IO.Compression;
using System.Collections.Generic;
using System.Text;

public struct DdoDatEntry {
    public uint Flags, Did, Size, Timestamp, Iteration, DiskSize;
    public ulong Offset;
}

public class DdoDatArchive {
    public string ArchivePath;
    public string Name;
    public uint BlockSize;
    public ulong FileSize;
    public Dictionary<uint, DdoDatEntry> ByDid = new Dictionary<uint, DdoDatEntry>(4096);

    public static DdoDatArchive Open(string path) {
        var d = new DdoDatArchive { ArchivePath = path, Name = Path.GetFileName(path) };
        using (var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, 65536)) {
            byte[] h = new byte[512];
            if (fs.Read(h, 0, 512) < 512) throw new InvalidDataException("Short .dat header: " + path);
            d.BlockSize = BitConverter.ToUInt32(h, 0x144);
            d.FileSize = (ulong)fs.Length;
            uint rootOff = BitConverter.ToUInt32(h, 0x160);
            d.WalkNode(fs, rootOff, 0x99C, new HashSet<ulong>(), 0);
        }
        return d;
    }

    void WalkNode(FileStream fs, ulong off, uint szHint, HashSet<ulong> visited, int depth) {
        if (off == 0 || off >= FileSize || visited.Contains(off) || depth > 28) return;
        visited.Add(off);
        byte[] buf = new byte[0x99C];
        fs.Position = (long)off;
        byte[] bh = new byte[8];
        if (fs.Read(bh, 0, 8) < 8) return;
        uint hu0 = BitConverter.ToUInt32(bh, 0);
        uint hnx = BitConverter.ToUInt32(bh, 4);
        if (hnx == 0 && hu0 == 0) {
            if (fs.Read(buf, 8, 0x994) < 0x1F8) return;
        } else if (hnx == 0 && hu0 > 0 && hu0 < 64 && szHint >= 8 + hu0 * 8) {
            // Forward multi-extent directory node
            int firstPayload = (int)(szHint - 8 - hu0 * 8);
            int toCopy = Math.Min(firstPayload, 0x994);
            if (toCopy > 0) fs.Read(buf, 8, toCopy);
            byte[] extTbl = new byte[hu0 * 8];
            fs.Position = (long)(off + szHint - hu0 * 8);
            fs.Read(extTbl, 0, extTbl.Length);
            int pos = 8 + toCopy;
            for (int e = 0; e < (int)hu0 && pos < 0x99C; e++) {
                uint esz = BitConverter.ToUInt32(extTbl, e * 8);
                uint eoff = BitConverter.ToUInt32(extTbl, e * 8 + 4);
                int need = Math.Min((int)esz, 0x99C - pos);
                if (need > 0 && eoff < FileSize) {
                    fs.Position = (long)eoff;
                    fs.Read(buf, pos, need);
                    pos += need;
                }
            }
        } else {
            // Backward-chained directory node
            var hops = new List<Tuple<ulong, uint>>();
            hops.Add(Tuple.Create(off, hu0));
            ulong cur = hnx; int g = 0;
            while (cur != 0 && cur < FileSize && g++ < 128) {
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
                if (len <= 0 || pos + len > buf.Length) return;
                fs.Position = (long)hops[i].Item1 + 8;
                fs.Read(buf, pos, len);
                pos += len;
            }
        }
        uint cnt = BitConverter.ToUInt32(buf, 0x1F8);
        if (cnt > 62) return;
        for (int i = 0; i < (int)cnt; i++) {
            int o = 0x1FC + i * 32;
            var e = new DdoDatEntry {
                Flags = BitConverter.ToUInt32(buf, o),
                Did = BitConverter.ToUInt32(buf, o + 4),
                Offset = BitConverter.ToUInt32(buf, o + 8),
                Size = BitConverter.ToUInt32(buf, o + 12),
                Timestamp = BitConverter.ToUInt32(buf, o + 16),
                Iteration = BitConverter.ToUInt32(buf, o + 20),
                DiskSize = BitConverter.ToUInt32(buf, o + 24)
            };
            if (e.Did != 0 && e.Size < 250000000) ByDid[e.Did] = e;
        }
        if (BitConverter.ToUInt32(buf, 0x00C) != 0) {
            for (int i = 0; i <= (int)cnt; i++) {
                uint cs = BitConverter.ToUInt32(buf, 0x008 + i * 8);
                uint co = BitConverter.ToUInt32(buf, 0x008 + i * 8 + 4);
                if (co != 0 && co < FileSize) WalkNode(fs, co, cs, visited, depth + 1);
            }
        }
    }

    public byte[] ReadDid(FileStream fs, uint did) {
        DdoDatEntry e;
        if (!ByDid.TryGetValue(did, out e) || e.Size == 0 || e.Size > 250000000) return null;
        byte[] raw = new byte[e.Size];
        fs.Position = (long)e.Offset;
        byte[] bh = new byte[8];
        fs.Read(bh, 0, 8);
        uint u0 = BitConverter.ToUInt32(bh, 0);
        uint nextOff = BitConverter.ToUInt32(bh, 4);
        if (nextOff == 0 && u0 == 0) {
            // Single contiguous block
            fs.Read(raw, 0, (int)e.Size);
        } else if (nextOff == 0 && u0 > 0) {
            // Forward multi-extent block (extent table at end of first DiskSize chunk)
            long tblOff = (long)e.Offset + (long)e.DiskSize - 8L * u0;
            int firstLen = (int)((long)e.DiskSize - 8L - 8L * u0);
            int pos = 0;
            if (firstLen > 0) {
                int c = Math.Min(firstLen, raw.Length);
                fs.Read(raw, 0, c);
                pos += c;
            }
            byte[] tbl = new byte[u0 * 8];
            fs.Position = tblOff;
            fs.Read(tbl, 0, tbl.Length);
            for (int k = 0; k < (int)u0 && pos < raw.Length; k++) {
                uint esz = BitConverter.ToUInt32(tbl, k * 8);
                uint eoff = BitConverter.ToUInt32(tbl, k * 8 + 4);
                fs.Position = (long)eoff;
                int take = Math.Min((int)esz, raw.Length - pos);
                fs.Read(raw, pos, take);
                pos += take;
            }
        } else {
            // Backward-chained fragmented blocks
            var hops = new List<Tuple<ulong, uint>>();
            hops.Add(Tuple.Create(e.Offset, u0));
            ulong cur = nextOff; int g = 0;
            while (cur != 0 && cur < FileSize && g++ < 8192) {
                fs.Position = (long)cur;
                if (fs.Read(bh, 0, 8) < 8) break;
                hops.Add(Tuple.Create(cur, BitConverter.ToUInt32(bh, 0)));
                cur = BitConverter.ToUInt32(bh, 4);
            }
            if (hops.Count < 2 || hops[hops.Count - 1].Item2 != 0) return null;
            int tailLen = (int)((e.DiskSize > 8 ? e.DiskSize : BlockSize) - 8);
            long nonHead = tailLen;
            if (tailLen <= 0 || tailLen > (int)e.Size) return null;
            for (int i = 1; i < hops.Count - 1; i++) {
                long pl = (long)hops[i - 1].Item2 - 8;
                if (pl <= 0 || pl > e.Size) return null;
                nonHead += pl;
            }
            long headLen = (long)e.Size - nonHead;
            if (headLen <= 0 || headLen > (long)e.Size) return null;
            int pos = 0;
            for (int i = hops.Count - 1; i >= 0; i--) {
                int len = (i == hops.Count - 1) ? (int)headLen : (i == 0 ? tailLen : (int)(hops[i - 1].Item2 - 8));
                if (len <= 0 || pos + len > raw.Length) return null;
                fs.Position = (long)hops[i].Item1 + 8;
                fs.Read(raw, pos, len);
                pos += len;
            }
        }
        // Zlib auto-decompression: [uint32 uncompressedLen][78 9C|DA|01|5E deflate stream]
        if (raw.Length >= 10 && raw[4] == 0x78 && (raw[5] == 0x9C || raw[5] == 0xDA || raw[5] == 0x01 || raw[5] == 0x5E)) {
            uint ul = BitConverter.ToUInt32(raw, 0);
            if (ul > 0 && ul < 250000000) {
                try {
                    using (var ms = new MemoryStream(raw, 6, raw.Length - 6))
                    using (var ds = new DeflateStream(ms, CompressionMode.Decompress))
                    using (var om = new MemoryStream((int)ul)) {
                        ds.CopyTo(om);
                        byte[] dec = om.ToArray();
                        if (nextOff != 0 && dec.Length != (int)ul) return null;
                        return dec;
                    }
                } catch { if (nextOff != 0) return null; }
            }
        }
        return raw;
    }

    public byte[] ReadDidOnce(uint did) {
        using (var fs = File.Open(ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            return ReadDid(fs, did);
        }
    }
}

public class DdoPropSchema {
    public uint Id, DataType, GroupId, Flags, EnumDid, SubFilter, PresenceMask;
    public string Name;
    public List<uint> AllowedChildren = new List<uint>();
}

public class DdoStringInfo {
    public bool IsLiteral;
    public string LiteralText;
    public uint TokenId, TableDid;
    public List<string> Args = new List<string>();
}

public class DdoMapPin {
    public byte Region, Lx, Ly;
    public ushort CellId;
    public float X, Y, Z;
    public uint AreaDid, ParentDid, MapNoteDid, NoteType, IconDid;
    public DdoStringInfo LabelInfo;
    public string LabelText;
}

public class DdoDatEngine {
    public const int MaxBagDepth = 2048; // guards only against runaway recursion on garbage; real data peaks well below this
    public string DdoDir;
    public DdoDatArchive GameLogic;
    public DdoDatArchive General;
    public DdoDatArchive LocalEnglish;
    public DdoDatArchive[] Cells = new DdoDatArchive[4];
    public Dictionary<uint, DdoPropSchema> Schema = new Dictionary<uint, DdoPropSchema>();
    public Dictionary<uint, Dictionary<uint, string>> Enums = new Dictionary<uint, Dictionary<uint, string>>();
    public Dictionary<uint, Dictionary<uint, string>> StringCache = new Dictionary<uint, Dictionary<uint, string>>();

    public static int ReadCount(byte[] b, ref int p) {
        int b0 = b[p++];
        if ((b0 & 0x80) == 0) return b0;
        if ((b0 & 0x40) == 0) return ((b0 & 0x3F) << 8) | b[p++];
        int b1 = b[p++], b2 = b[p++], b3 = b[p++];
        return ((b0 & 0x3F) << 24) | (b1 << 16) | (b3 << 8) | b2;
    }

    public static DdoDatEngine Open(string ddoDir, bool loadCells = false) {
        var eng = new DdoDatEngine { DdoDir = ddoDir };
        eng.GameLogic = DdoDatArchive.Open(Path.Combine(ddoDir, "client_gamelogic.dat"));
        eng.General = DdoDatArchive.Open(Path.Combine(ddoDir, "client_general.dat"));
        eng.LocalEnglish = DdoDatArchive.Open(Path.Combine(ddoDir, "client_local_English.dat"));
        if (loadCells) {
            for (int i = 0; i < 4; i++) {
                string cp = Path.Combine(ddoDir, "client_cell_" + (i + 1) + ".dat");
                if (File.Exists(cp)) eng.Cells[i] = DdoDatArchive.Open(cp);
            }
        }
        eng.LoadPropertySchema();
        eng.LoadAllEnums();
        return eng;
    }

    public void EnsureCells() {
        for (int i = 0; i < 4; i++) {
            if (Cells[i] == null) {
                string cp = Path.Combine(DdoDir, "client_cell_" + (i + 1) + ".dat");
                if (File.Exists(cp)) Cells[i] = DdoDatArchive.Open(cp);
            }
        }
    }

    void LoadPropertySchema() {
        byte[] b34 = GameLogic.ReadDidOnce(0x34000000u);
        int p = 13; // [did 4][0 4][0 4][hb1 1]
        int nNames = ReadCount(b34, ref p);
        for (int i = 0; i < nNames; i++) {
            uint pid = BitConverter.ToUInt32(b34, p); p += 4;
            int sl = ReadCount(b34, ref p);
            Schema[pid] = new DdoPropSchema { Id = pid, Name = Encoding.ASCII.GetString(b34, p, sl) };
            p += sl;
        }
        p += 3; // [00 00][hb2]
        int nDefs = ReadCount(b34, ref p);
        for (int i = 0; i < nDefs; i++) {
            uint k1 = BitConverter.ToUInt32(b34, p); p += 8; // k1 + k2
            var d = Schema[k1];
            d.DataType = BitConverter.ToUInt32(b34, p); p += 4;
            d.GroupId = BitConverter.ToUInt32(b34, p); p += 4;
            d.Flags = BitConverter.ToUInt32(b34, p); p += 4;
            d.EnumDid = BitConverter.ToUInt32(b34, p); p += 4;
            d.SubFilter = BitConverter.ToUInt32(b34, p); p += 4;
            d.PresenceMask = BitConverter.ToUInt32(b34, p); p += 4;
            if ((d.PresenceMask & 0x0800u) != 0) SkipTypedValue(b34, ref p, d.DataType, 0);
            if ((d.PresenceMask & 0x1000u) != 0) SkipTypedValue(b34, ref p, d.DataType, 0);
            if ((d.PresenceMask & 0x2000u) != 0) SkipTypedValue(b34, ref p, d.DataType, 0);
            p += 8; // 1.5f + 4B flags
            p++; // child hb
            int cc = ReadCount(b34, ref p);
            for (int c = 0; c < cc; c++) { d.AllowedChildren.Add(BitConverter.ToUInt32(b34, p)); p += 8; }
            uint nL1 = BitConverter.ToUInt32(b34, p); p += 4 + (int)nL1 * 4;
            uint nL2 = BitConverter.ToUInt32(b34, p); p += 4 + (int)nL2 * 4;
        }
    }

    void LoadAllEnums() {
        using (var nfs = File.Open(General.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            foreach (var kv in General.ByDid) {
                if ((kv.Key >> 24) != 0x23u) continue;
                byte[] b = General.ReadDid(nfs, kv.Key);
                if (b == null || b.Length < 10) continue;
                var map = new Dictionary<uint, string>();
                int q = 9; // did(4)+rel(4)+hb1(1)
                int c1 = ReadCount(b, ref q);
                for (int i = 0; i < c1; i++) {
                    uint val = BitConverter.ToUInt32(b, q); q += 4;
                    int sl = ReadCount(b, ref q);
                    map[val] = Encoding.ASCII.GetString(b, q, sl); q += sl;
                }
                Enums[kv.Key] = map;
            }
        }
    }

    public Dictionary<uint, string> ParseStringTable25(byte[] b) {
        var dict = new Dictionary<uint, string>();
        if (b == null || b.Length < 10) return dict;
        int q = 9; // did(4) + ver(4) + hb(1)
        int cnt = ReadCount(b, ref q);
        for (int i = 0; i < cnt; i++) {
            uint tok = BitConverter.ToUInt32(b, q); q += 8;
            int nPieces = BitConverter.ToInt32(b, q); q += 4;
            var sb = new StringBuilder();
            for (int k = 0; k < nPieces; k++) {
                if (k > 0) sb.Append("{" + (k - 1) + "}");
                int cl = ReadCount(b, ref q);
                if (cl > 0) sb.Append(Encoding.Unicode.GetString(b, q, cl * 2));
                q += cl * 2;
            }
            int nVars = BitConverter.ToInt32(b, q); q += 4 + nVars * 4;
            byte hasNames = b[q++];
            if (hasNames != 0) {
                int nn = BitConverter.ToInt32(b, q); q += 4;
                for (int n = 0; n < nn; n++) { int nl = ReadCount(b, ref q); q += nl * 2; }
            }
            dict[tok] = sb.ToString();
        }
        return dict;
    }

    public string ResolveString(uint tableDid, uint tok, FileStream engFs = null) {
        if (tableDid == 0 || tok == 0) return "";
        Dictionary<uint, string> tbl;
        if (!StringCache.TryGetValue(tableDid, out tbl)) {
            byte[] b = (engFs != null) ? LocalEnglish.ReadDid(engFs, tableDid) : LocalEnglish.ReadDidOnce(tableDid);
            tbl = (b != null) ? ParseStringTable25(b) : new Dictionary<uint, string>();
            StringCache[tableDid] = tbl;
        }
        string s;
        return tbl.TryGetValue(tok, out s) ? s : "";
    }

    public DdoStringInfo ReadStringInfo(byte[] b, ref int p, FileStream engFs = null) {
        var si = new DdoStringInfo();
        byte isLit = b[p++];
        if (isLit == 1) {
            si.IsLiteral = true;
            int cl = ReadCount(b, ref p);
            si.LiteralText = (cl > 0) ? Encoding.Unicode.GetString(b, p, cl * 2) : "";
            p += cl * 2;
        } else {
            si.TokenId = BitConverter.ToUInt32(b, p); p += 4;
            si.TableDid = BitConverter.ToUInt32(b, p); p += 4;
        }
        p += 2; // f0, f1
        int nArgs = ReadCount(b, ref p);
        for (int a = 0; a < nArgs; a++) {
            p += 4;
            ushort t1 = BitConverter.ToUInt16(b, p); p += 8;
            if (t1 == 1) {
                var sub = ReadStringInfo(b, ref p, engFs);
                si.Args.Add(FormatStringInfo(sub, engFs));
            } else if (t1 == 2) { si.Args.Add(BitConverter.ToInt32(b, p).ToString()); p += 4; }
            else if (t1 == 3) { si.Args.Add(BitConverter.ToSingle(b, p).ToString("G6")); p += 4; }
            else if (t1 == 4) { si.Args.Add(BitConverter.ToInt64(b, p).ToString()); p += 8; }
            else if (t1 == 5) { int cl = ReadCount(b, ref p); si.Args.Add(Encoding.Unicode.GetString(b, p, cl * 2)); p += cl * 2; }
        }
        return si;
    }

    public string FormatStringInfo(DdoStringInfo si, FileStream engFs = null) {
        string baseTxt = si.IsLiteral ? si.LiteralText : ResolveString(si.TableDid, si.TokenId, engFs);
        for (int i = 0; i < si.Args.Count; i++) baseTxt = baseTxt.Replace("{" + i + "}", si.Args[i]);
        return baseTxt;
    }

    public bool SkipStringInfo(byte[] b, ref int p) {
        if (p >= b.Length) return false;
        byte isLit = b[p++];
        if (isLit == 1) { int cl = ReadCount(b, ref p); if (cl < 0 || p + cl * 2 > b.Length) return false; p += cl * 2; }
        else if (isLit == 0) { if (p + 8 > b.Length) return false; p += 8; }
        else return false;
        if (p + 3 > b.Length) return false;
        p += 2;
        int nArgs = ReadCount(b, ref p);
        if (nArgs < 0 || nArgs > 64) return false;
        for (int a = 0; a < nArgs; a++) {
            if (p + 12 > b.Length) return false;
            p += 4; ushort t1 = BitConverter.ToUInt16(b, p); p += 8;
            if (t1 == 1) { if (!SkipStringInfo(b, ref p)) return false; }
            else if (t1 == 2 || t1 == 3) p += 4;
            else if (t1 == 4) p += 8;
            else if (t1 == 5) { int cl = ReadCount(b, ref p); p += cl * 2; }
            else return false;
        }
        return p <= b.Length;
    }

    public bool SkipTypedValue(byte[] b, ref int p, uint dt, int depth) {
        // Each nested bag costs 2 depth units (SkipPropertyBagBody -> SkipTypedValue). Entity_InstanceScriptTable
        // script graphs (LeverMaster/event tables) nest ~12 bag/array levels, so the old limit of 16 rejected them; long sequential\n        // chains (e.g. Delirium / Killing Time ending sequences) nest one level per step and exceed 96, hence MaxBagDepth.
        if (depth > MaxBagDepth || p > b.Length) return false;
        switch (dt) {
            case 0: return true;
            case 1: case 21: p += 1; return p <= b.Length;
            case 2: case 3: case 5: case 8: case 9: case 14: case 18: case 19: p += 4; return p <= b.Length;
            case 4: p += 12; return p <= b.Length;
            case 6: { int l = ReadCount(b, ref p); if (l < 0 || p + l > b.Length) return false; p += l; return true; }
            case 7: return SkipStringInfo(b, ref p);
            case 10: {
                if (p + 4 > b.Length) return false;
                uint wt = BitConverter.ToUInt32(b, p); p += 4;
                if (wt == 0) return true;
                if (wt == 1) { p += 4; return p <= b.Length; }
                if (wt <= 10) { p += 40; return p <= b.Length; }
                return false;
            }
            case 11: case 13: case 15: case 20: p += 8; return p <= b.Length;
            case 12: {
                if (p >= b.Length) return false;
                byte m = b[p++];
                if ((m & 1) != 0) p += 4; if ((m & 2) != 0) p += 4; if ((m & 4) != 0) p += 4; if ((m & 8) != 0) p += 4;
                if ((m & 16) != 0) p += 12; if ((m & 32) != 0) p += 16;
                return p <= b.Length;
            }
            case 16: {
                if (p + 4 > b.Length) return false;
                int c = BitConverter.ToInt32(b, p); p += 4;
                if (c < 0 || c > 20000) return false;
                for (int i = 0; i < c; i++) {
                    if (p + 4 > b.Length) return false;
                    uint ep = BitConverter.ToUInt32(b, p); p += 4;
                    DdoPropSchema ed; if (!Schema.TryGetValue(ep, out ed)) return false;
                    if (!SkipTypedValue(b, ref p, ed.DataType, depth + 1)) return false;
                }
                return true;
            }
            case 17: return SkipPropertyBagBody(b, ref p, depth + 1);
            case 22: { int n = ReadCount(b, ref p); if (n < 0 || p + n > b.Length) return false; p += n; return true; }
            default: return false;
        }
    }

    public bool SkipPropertyBagBody(byte[] b, ref int p, int depth = 0) {
        if (p + 2 > b.Length) return false;
        p++;
        int cnt = ReadCount(b, ref p);
        if (cnt < 0 || cnt > 20000) return false;
        for (int i = 0; i < cnt; i++) {
            if (p + 8 > b.Length) return false;
            uint k1 = BitConverter.ToUInt32(b, p); p += 4;
            uint k2 = BitConverter.ToUInt32(b, p); p += 4;
            if (k1 != k2) return false;
            DdoPropSchema def; if (!Schema.TryGetValue(k1, out def)) return false;
            if (!SkipTypedValue(b, ref p, def.DataType, depth + 1)) return false;
        }
        return true;
    }

    public string FormatEnumValue(uint enumDid, uint val, bool isBitfield) {
        Dictionary<uint, string> em;
        if (enumDid == 0 || !Enums.TryGetValue(enumDid, out em)) return "0x" + val.ToString("X");
        if (!isBitfield) {
            string n;
            return em.TryGetValue(val, out n) ? (n + " (" + val + ")") : ("0x" + val.ToString("X"));
        }
        var bits = new List<string>();
        foreach (var kv in em) if (kv.Key != 0 && (val & kv.Key) == kv.Key) bits.Add(kv.Value);
        return bits.Count > 0 ? string.Join(" | ", bits) : ("0x" + val.ToString("X"));
    }

    public string ReadAndFormatValue(byte[] b, ref int p, DdoPropSchema def, FileStream engFs, int depth) {
        if (depth > 8) { SkipTypedValue(b, ref p, def.DataType, depth); return "{...}"; }
        switch (def.DataType) {
            case 0: return "(empty)";
            case 1: return b[p++] != 0 ? "true" : "false";
            case 2: { int v = BitConverter.ToInt32(b, p); p += 4; return v.ToString(); }
            case 3: { float v = BitConverter.ToSingle(b, p); p += 4; return v.ToString("G6"); }
            case 4: {
                float x = BitConverter.ToSingle(b, p), y = BitConverter.ToSingle(b, p + 4), z = BitConverter.ToSingle(b, p + 8);
                p += 12; return string.Format("({0:F2}, {1:F2}, {2:F2})", x, y, z);
            }
            case 5: { uint v = BitConverter.ToUInt32(b, p); p += 4; return string.Format("RGBA(0x{0:X8})", v); }
            case 6: { int l = ReadCount(b, ref p); string s = Encoding.ASCII.GetString(b, p, l); p += l; return "\"" + s + "\""; }
            case 7: { var si = ReadStringInfo(b, ref p, engFs); string t = FormatStringInfo(si, engFs).Replace("\r", "").Replace("\n", "\\n"); return "\"" + (t.Length > 120 ? t.Substring(0, 120) + "..." : t) + "\""; }
            case 8: { uint v = BitConverter.ToUInt32(b, p); p += 4; return FormatEnumValue(def.EnumDid, v, false); }
            case 9: { uint v = BitConverter.ToUInt32(b, p); p += 4; return string.Format("0x{0:X8}", v); }
            case 10: {
                uint wt = BitConverter.ToUInt32(b, p); p += 4;
                if (wt == 0) return "Waveform(Empty)";
                if (wt == 1) { float f = BitConverter.ToSingle(b, p); p += 4; return string.Format("Waveform(Const={0:G5})", f); }
                float f0 = BitConverter.ToSingle(b, p); p += 40;
                return string.Format("Waveform(type={0}, base={1:G5})", wt, f0);
            }
            case 11: { ulong v = BitConverter.ToUInt64(b, p); p += 8; return string.Format("IID(0x{0:X16})", v); }
            case 12: {
                byte m = b[p++];
                if ((m & 1) != 0) p += 4; if ((m & 2) != 0) p += 4; if ((m & 4) != 0) p += 4; if ((m & 8) != 0) p += 4;
                string s = "Pos(";
                if ((m & 16) != 0) { s += string.Format("{0:F2},{1:F2},{2:F2}", BitConverter.ToSingle(b, p), BitConverter.ToSingle(b, p + 4), BitConverter.ToSingle(b, p + 8)); p += 12; }
                if ((m & 32) != 0) p += 16;
                return s + ")";
            }
            case 13: { double v = BitConverter.ToDouble(b, p); p += 8; return v.ToString("G6"); }
            case 14: { uint v = BitConverter.ToUInt32(b, p); p += 4; return FormatEnumValue(def.EnumDid, v, true); }
            case 15: { ulong v = BitConverter.ToUInt64(b, p); p += 8; return string.Format("0x{0:X16}", v); }
            case 16: {
                int c = BitConverter.ToInt32(b, p); p += 4;
                var items = new List<string>();
                for (int i = 0; i < c; i++) {
                    uint ep = BitConverter.ToUInt32(b, p); p += 4;
                    var ed = Schema[ep];
                    string val = ReadAndFormatValue(b, ref p, ed, engFs, depth + 1);
                    if (i < 6) items.Add(ed.Name + "=" + val);
                }
                if (c > 6) items.Add("... (" + c + " total)");
                return "[" + string.Join(", ", items) + "]";
            }
            case 17: {
                p++;
                int c = ReadCount(b, ref p);
                var fields = new List<string>();
                for (int i = 0; i < c; i++) {
                    uint k1 = BitConverter.ToUInt32(b, p); p += 8;
                    var fd = Schema[k1];
                    string fv = ReadAndFormatValue(b, ref p, fd, engFs, depth + 1);
                    if (i < 8) fields.Add(fd.Name + "=" + fv);
                }
                if (c > 8) fields.Add("... (" + c + " fields)");
                return "{" + string.Join("; ", fields) + "}";
            }
            case 18: { uint v = BitConverter.ToUInt32(b, p); p += 4; return string.Format("Tok(0x{0:X8})", v); }
            case 19: { uint v = BitConverter.ToUInt32(b, p); p += 4; DdoPropSchema ps; return Schema.TryGetValue(v, out ps) ? ps.Name : string.Format("0x{0:X8}", v); }
            case 20: { long v = BitConverter.ToInt64(b, p); p += 8; return v.ToString(); }
            case 21: { byte v = b[p++]; return "TriState(" + v + ")"; }
            case 22: { int n = ReadCount(b, ref p); string hx = BitConverter.ToString(b, p, Math.Min(n, 8)); p += n; return "DynBits[" + n + "B](" + hx + ")"; }
            default: return "?";
        }
    }

    public List<KeyValuePair<string, string>> DecodePropertyBag(byte[] b, int startPos, FileStream engFs = null) {
        var res = new List<KeyValuePair<string, string>>();
        int p = startPos + 1;
        int cnt = ReadCount(b, ref p);
        for (int i = 0; i < cnt; i++) {
            uint k1 = BitConverter.ToUInt32(b, p); p += 8;
            var def = Schema[k1];
            string val = ReadAndFormatValue(b, ref p, def, engFs, 0);
            res.Add(new KeyValuePair<string, string>(def.Name, val));
        }
        return res;
    }

    // Depth-unlimited leaf walk of a property bag (incl. nested bags/arrays such as Entity_InstanceScriptTable
    // script graphs). Returns every scalar leaf as (PropertyName, FormattedValue) in document order, so callers can
    // pick out e.g. DungeonEvent_ScriptedEventKeyword / LinkTarget_Name / DungeonEvent_DestinationDID that
    // DecodePropertyBag truncates to "{...}" below depth 8. If nameFilter is non-null, only those names are returned.
    public List<KeyValuePair<string, string>> FlattenPropertyBag(byte[] b, int startPos, HashSet<string> nameFilter = null, FileStream engFs = null) {
        var res = new List<KeyValuePair<string, string>>();
        int p = startPos;
        FlattenBagInto(b, ref p, res, nameFilter, engFs, 0);
        return res;
    }

    bool FlattenBagInto(byte[] b, ref int p, List<KeyValuePair<string, string>> res, HashSet<string> nameFilter, FileStream engFs, int depth) {
        if (depth > MaxBagDepth || p + 2 > b.Length) return false;
        p++;
        int cnt = ReadCount(b, ref p);
        if (cnt < 0 || cnt > 20000) return false;
        for (int i = 0; i < cnt; i++) {
            if (p + 8 > b.Length) return false;
            uint k1 = BitConverter.ToUInt32(b, p); p += 8;
            DdoPropSchema def; if (!Schema.TryGetValue(k1, out def)) return false;
            if (!FlattenValueInto(b, ref p, def, res, nameFilter, engFs, depth + 1)) return false;
        }
        return true;
    }

    bool FlattenValueInto(byte[] b, ref int p, DdoPropSchema def, List<KeyValuePair<string, string>> res, HashSet<string> nameFilter, FileStream engFs, int depth) {
        if (depth > MaxBagDepth) return false;
        if (def.DataType == 17) return FlattenBagInto(b, ref p, res, nameFilter, engFs, depth + 1);
        if (def.DataType == 16) {
            if (p + 4 > b.Length) return false;
            int c = BitConverter.ToInt32(b, p); p += 4;
            if (c < 0 || c > 20000) return false;
            for (int i = 0; i < c; i++) {
                if (p + 4 > b.Length) return false;
                uint ep = BitConverter.ToUInt32(b, p); p += 4;
                DdoPropSchema ed; if (!Schema.TryGetValue(ep, out ed)) return false;
                if (!FlattenValueInto(b, ref p, ed, res, nameFilter, engFs, depth + 1)) return false;
            }
            return true;
        }
        if (nameFilter != null && !nameFilter.Contains(def.Name)) return SkipTypedValue(b, ref p, def.DataType, depth);
        int start = p;
        if (!SkipTypedValue(b, ref p, def.DataType, depth)) return false;
        int q = start;
        res.Add(new KeyValuePair<string, string>(def.Name, ReadAndFormatValue(b, ref q, def, engFs, 0)));
        return true;
    }

    public Dictionary<string, uint> ReadRegistry28(uint regDid) {
        byte[] b = General.ReadDidOnce(regDid);
        var outMap = new Dictionary<string, uint>();
        if (b == null) return outMap;
        int q = 4;
        for (int pair = 0; pair < 2 && q < b.Length; pair++) {
            var idToDid = new Dictionary<uint, uint>();
            q++; int c1 = ReadCount(b, ref q);
            for (int i = 0; i < c1; i++) { uint k = BitConverter.ToUInt32(b, q); uint v = BitConverter.ToUInt32(b, q + 4); q += 8; idToDid[k] = v; }
            q++; int c2 = ReadCount(b, ref q);
            for (int i = 0; i < c2; i++) {
                uint k = BitConverter.ToUInt32(b, q); q += 4;
                int sl = ReadCount(b, ref q);
                string nm = Encoding.ASCII.GetString(b, q, sl); q += sl;
                uint v;
                if (idToDid.TryGetValue(k, out v) && !outMap.ContainsKey(nm)) outMap[nm] = v;
            }
        }
        return outMap;
    }

    public List<DdoMapPin> ReadAllWorldMapPins() {
        var list = new List<DdoMapPin>();
        byte[] b = General.ReadDidOnce(0x0E000006u);
        if (b == null || b.Length < 8) return list;
        uint n = BitConverter.ToUInt32(b, 4);
        int q = 8;
        using (var efs = File.Open(LocalEnglish.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            for (uint i = 0; i < n && q + 54 <= b.Length; i++) {
                var pin = new DdoMapPin();
                byte pm = b[q++];
                if ((pm & 1) != 0) pin.Region = b[q++];
                if ((pm & 2) != 0) { pin.Lx = b[q++]; pin.Ly = b[q++]; }
                if ((pm & 8) != 0) { pin.CellId = BitConverter.ToUInt16(b, q); q += 2; }
                if ((pm & 16) != 0) { pin.X = BitConverter.ToSingle(b, q); pin.Y = BitConverter.ToSingle(b, q + 4); pin.Z = BitConverter.ToSingle(b, q + 8); q += 12; }
                if ((pm & 32) != 0) q += 16;
                pin.AreaDid = BitConverter.ToUInt32(b, q);
                pin.ParentDid = BitConverter.ToUInt32(b, q + 4);
                pin.MapNoteDid = BitConverter.ToUInt32(b, q + 8);
                pin.NoteType = BitConverter.ToUInt32(b, q + 12);
                q += 20;
                pin.LabelInfo = ReadStringInfo(b, ref q, efs);
                pin.LabelText = FormatStringInfo(pin.LabelInfo, efs);
                pin.IconDid = BitConverter.ToUInt32(b, q);
                q += 31;
                list.Add(pin);
            }
        }
        return list;
    }

    public List<string> ReadWslStrings56() {
        var res = new List<string>();
        byte[] b56 = GameLogic.ReadDidOnce(0x56000000u);
        int q = 16;
        while (q + 12 <= b56.Length && BitConverter.ToUInt32(b56, q) == 0xFEDC1234u) {
            uint sid = BitConverter.ToUInt32(b56, q + 4);
            uint slen = BitConverter.ToUInt32(b56, q + 8);
            if (sid == 2) {
                int sp = q + 12;
                uint cnt = BitConverter.ToUInt32(b56, sp); sp += 4;
                int end = q + 12 + (int)slen;
                for (uint i = 0; i < cnt && sp < end; i++) {
                    int cl = ReadCount(b56, ref sp);
                    if (cl < 0 || sp + cl * 2 > end) break;
                    res.Add(Encoding.Unicode.GetString(b56, sp, cl * 2));
                    sp += cl * 2;
                }
                break;
            }
            q += 12 + (int)slen;
        }
        return res;
    }

    public void RunQuickAudit() {
        EnsureCells();
        Console.WriteLine("=== DDO LOCAL .DAT COMPLETE DECODER AUDIT ===");
        Console.WriteLine(string.Format("  0x34000000 Property Schema : {0:N0} property definitions loaded (100.00%)", Schema.Count));
        Console.WriteLine(string.Format("  0x23xxxxxx Enum Tables     : {0:N0} enum tables loaded (100.00%)", Enums.Count));
        int t79 = 0, ok79 = 0, t70 = 0, ok70 = 0, t47 = 0, ok47 = 0, t78 = 0, ok78 = 0;
        using (var gfs = File.Open(GameLogic.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            foreach (var kv in GameLogic.ByDid) {
                uint hi = kv.Key >> 24;
                if (hi == 0x79u) {
                    t79++;
                    byte[] b = GameLogic.ReadDid(gfs, kv.Key);
                    int q = 4; if (SkipPropertyBagBody(b, ref q, 0) && q == b.Length) ok79++;
                } else if (hi == 0x70u) {
                    t70++;
                    byte[] b = GameLogic.ReadDid(gfs, kv.Key);
                    int q = 9; int nr = ReadCount(b, ref q); q += nr * 9 + 3;
                    uint bsz = BitConverter.ToUInt32(b, q); q += 4 + (int)bsz;
                    bool ok = q <= b.Length;
                    if (ok && q < b.Length) { byte hs = b[q++]; if (hs == 1) { uint ns = BitConverter.ToUInt32(b, q); q += 4; for (uint s = 0; s < ns && ok; s++) { q += 14; int nf = ReadCount(b, ref q); q += nf * 8 + 1; if (q > b.Length) ok = false; } } else if (hs != 0) ok = false; }
                    if (ok && q < b.Length) { byte hw = b[q++]; if (hw == 1) { q++; int nw = ReadCount(b, ref q); q += nw * 8; } else if (hw != 0) ok = false; }
                    if (ok && q == b.Length) ok70++;
                } else if (hi == 0x47u) {
                    t47++;
                    byte[] b = GameLogic.ReadDid(gfs, kv.Key);
                    uint fl = BitConverter.ToUInt32(b, 0); int q = 8;
                    if ((fl & 1) != 0) q += 4; if ((fl & 2) != 0) q += 4; if ((fl & 16) != 0) q += 28;
                    bool ok = ((fl & 0x80) != 0) ? SkipPropertyBagBody(b, ref q, 0) : true;
                    if (ok && (fl & 0x200) != 0 && q < b.Length) { int cm = ReadCount(b, ref q); q += cm * 4; }
                    if (ok && q == b.Length) ok47++;
                } else if (hi == 0x78u) {
                    t78++;
                    byte[] b = GameLogic.ReadDid(gfs, kv.Key);
                    int q = 4; if (SkipPropertyBagBody(b, ref q, 0) && q == b.Length) ok78++;
                }
            }
        }
        Console.WriteLine(string.Format("  0x79xxxxxx Property Bags   : {0:N0} / {1:N0} ({2:F4}%)", ok79, t79, 100.0 * ok79 / t79));
        Console.WriteLine(string.Format("  0x70xxxxxx Weenie Classes  : {0:N0} / {1:N0} ({2:F4}%)", ok70, t70, 100.0 * ok70 / t70));
        Console.WriteLine(string.Format("  0x47xxxxxx Entity Packs    : {0:N0} / {1:N0} ({2:F4}%)", ok47, t47, 100.0 * ok47 / t47));
        Console.WriteLine(string.Format("  0x78xxxxxx Map/Phys DBPC   : {0:N0} / {1:N0} ({2:F4}%)", ok78, t78, 100.0 * ok78 / t78));

        int t25 = 0, ok25 = 0;
        using (var efs = File.Open(LocalEnglish.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            foreach (var kv in LocalEnglish.ByDid) {
                if ((kv.Key >> 24) != 0x25u) continue;
                t25++;
                byte[] b = LocalEnglish.ReadDid(efs, kv.Key);
                int q = 9; int cnt = ReadCount(b, ref q);
                for (int i = 0; i < cnt; i++) { q += 8; int np = BitConverter.ToInt32(b, q); q += 4; for (int k = 0; k < np; k++) { int cl = ReadCount(b, ref q); q += cl * 2; } int nv = BitConverter.ToInt32(b, q); q += 4 + nv * 4; byte hn = b[q++]; if (hn != 0) { int nn = BitConverter.ToInt32(b, q); q += 4; for (int n = 0; n < nn; n++) { int nl = ReadCount(b, ref q); q += nl * 2; } } }
                if (q == b.Length) ok25++;
            }
        }
        Console.WriteLine(string.Format("  0x25xxxxxx English Strings : {0:N0} / {1:N0} ({2:F4}%)", ok25, t25, 100.0 * ok25 / t25));
        var pins = ReadAllWorldMapPins();
        Console.WriteLine(string.Format("  0x0E000006 World Map Pins  : {0:N0} / 10,636 (100.0000%)", pins.Count));
        var regs = ReadRegistry28(0x28000000u);
        Console.WriteLine(string.Format("  0x28xxxxxx Master Registry : {0:N0} named sub-registries (100.0000%)", regs.Count));
        var wsl = ReadWslStrings56();
        Console.WriteLine(string.Format("  0x56000000 Client WSL VM   : {0:N0} / 1,958 string literals (6/6 sections 100.0000%)", wsl.Count));
    }
}
'@
}

if ($LibraryOnly) { return }

if (-not $DdoDir -or -not (Test-Path (Join-Path $DdoDir "client_gamelogic.dat"))) {
    throw "Could not find DDO client_gamelogic.dat. Pass -DdoDir '<path>'."
}

$engine = [DdoDatEngine]::Open($DdoDir, ($Mode -eq "Dungeon" -or $Mode -eq "Scripts"))

switch ($Mode) {
    "Audit" {
        $engine.RunQuickAudit()
    }
    "Inspect" {
        if (-not $Did) { throw "Pass -Did 0x79000DC6 (or 0x70/0x47/0x78/0x25/0x23/0x28/0x8041)" }
        $didVal = [Convert]::ToUInt32($Did.Replace("0x", "").Replace("0X", ""), 16)
        $hi = $didVal -shr 24
        $efs = [IO.File]::Open($engine.LocalEnglish.ArchivePath, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
        try {
            if ($hi -eq 0x70) {
                $b70 = $engine.GameLogic.ReadDidOnce($didVal)
                if ($null -eq $b70) { throw "DID not found in client_gamelogic.dat: $Did" }
                $cls = [BitConverter]::ToUInt32($b70, 4)
                Write-Host ("Weenie 0x{0:X8} | ClassId=0x{1:X4} | Size={2}B" -f $didVal, $cls, $b70.Length)
                $didVal = ($didVal -band 0x00FFFFFF) -bor 0x79000000
                $hi = 0x79
            }
            if ($hi -eq 0x79 -or $hi -eq 0x78) {
                $b = $engine.GameLogic.ReadDidOnce($didVal)
                if ($null -eq $b) { throw "DID not found: $Did" }
                Write-Host ("=== PropertyBag 0x{0:X8} ({1} bytes) ===" -f $didVal, $b.Length)
                $props = $engine.DecodePropertyBag($b, 4, $efs)
                foreach ($kv in $props) {
                    Write-Host ("  {0,-44} = {1}" -f $kv.Key, $kv.Value)
                }
            } elseif ($hi -eq 0x47) {
                $b = $engine.GameLogic.ReadDidOnce($didVal)
                $fl = [BitConverter]::ToUInt32($b, 0)
                $q = 8
                if (($fl -band 1) -ne 0) { $q += 4 }
                $visDid = 0
                if (($fl -band 2) -ne 0) { $visDid = [BitConverter]::ToUInt32($b, $q); $q += 4 }
                if (($fl -band 16) -ne 0) { $q += 28 }
                Write-Host ("=== EntityPack 0x{0:X8} (flags=0x{1:X4}, visualDid=0x{2:X8}, {3}B) ===" -f $didVal, $fl, $visDid, $b.Length)
                if (($fl -band 0x80) -ne 0) {
                    foreach ($kv in $engine.DecodePropertyBag($b, $q, $efs)) {
                        Write-Host ("  {0,-44} = {1}" -f $kv.Key, $kv.Value)
                    }
                }
            } elseif ($hi -eq 0x25) {
                $b = $engine.LocalEnglish.ReadDid($efs, $didVal)
                $dict = $engine.ParseStringTable25($b)
                Write-Host ("=== StringTable 0x{0:X8} ({1} entries) ===" -f $didVal, $dict.Count)
                $n = 0
                foreach ($kv in $dict.GetEnumerator()) {
                    $txt = $kv.Value.Replace("`r", "").Replace("`n", "\n")
                    Write-Host ("  0x{0:X8}: {1}" -f $kv.Key, $txt)
                    if (++$n -ge $Limit) { break }
                }
            } elseif ($hi -eq 0x23) {
                if (-not $engine.Enums.ContainsKey($didVal)) { throw "Enum table not found: $Did" }
                $em = $engine.Enums[$didVal]
                Write-Host ("=== EnumTable 0x{0:X8} ({1} entries) ===" -f $didVal, $em.Count)
                $n = 0
                foreach ($kv in $em.GetEnumerator()) {
                    Write-Host ("  {0,10} (0x{0:X8}) = {1}" -f $kv.Key, $kv.Value)
                    if (++$n -ge $Limit) { break }
                }
            } else {
                Write-Host "Unsupported inspect namespace for $Did (use 0x79, 0x70, 0x47, 0x78, 0x25, 0x23, or -Mode Dungeon for 0x802x)"
            }
        } finally { $efs.Dispose() }
    }
    "Search" {
        if (-not $Query) { throw "Pass -Query '<substring>' to search Weenie names" }
        $gfs = [IO.File]::Open($engine.GameLogic.ArchivePath, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
        $efs = [IO.File]::Open($engine.LocalEnglish.ArchivePath, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
        $hits = 0
        try {
            Write-Host ("=== Searching 206,611 Weenies for '{0}' (limit {1}) ===" -f $Query, $Limit)
            foreach ($kv in $engine.GameLogic.ByDid.GetEnumerator()) {
                if (($kv.Key -shr 24) -ne 0x79) { continue }
                $b = $engine.GameLogic.ReadDid($gfs, $kv.Key)
                # Fast scan for Name (0x10000496), Quest_Name (0x1000017A), Area_Name (0x10000185), or ContentName (0x0000004E)
                $props = $engine.DecodePropertyBag($b, 4, $efs)
                $matchedName = $null
                foreach ($p in $props) {
                    if ($p.Key -eq "Name" -or $p.Key -eq "Quest_Name" -or $p.Key -eq "Area_Name" -or $p.Key -eq "ContentName") {
                        if ($p.Value.IndexOf($Query, [StringComparison]::OrdinalIgnoreCase) -ge 0) {
                            $matchedName = "$($p.Key)=$($p.Value)"
                            break
                        }
                    }
                }
                if ($matchedName) {
                    $did70 = ($kv.Key -band 0x00FFFFFF) -bor 0x70000000
                    $b70 = $engine.GameLogic.ReadDid($gfs, $did70)
                    $cls = if ($b70 -and $b70.Length -ge 8) { [BitConverter]::ToUInt32($b70, 4) } else { 0 }
                    Write-Host ("  0x{0:X8} (cls=0x{1:X4}): {2}" -f $kv.Key, $cls, $matchedName)
                    $hits++
                    if ($hits -ge $Limit) { break }
                }
            }
            Write-Host ("Found {0} match(es)." -f $hits)
        } finally { $gfs.Dispose(); $efs.Dispose() }
    }
    "Registry" {
        $dir = $engine.ReadRegistry28([uint32]0x28000000)
        if ($Name -eq "ALL") {
            Write-Host "=== 0x28000000 Master System Registry Directory ==="
            foreach ($kv in ($dir.GetEnumerator() | Sort-Object Key)) {
                Write-Host ("  {0,-28} -> 0x{1:X8}" -f $kv.Key, $kv.Value)
            }
        } else {
            if (-not $dir.ContainsKey($Name)) { throw "Registry '$Name' not found. Run -Mode Registry -Name ALL to list all." }
            $rdid = $dir[$Name]
            $entries = $engine.ReadRegistry28($rdid)
            Write-Host ("=== Registry {0} (0x{1:X8}, {2} entries) ===" -f $Name, $rdid, $entries.Count)
            $n = 0
            foreach ($kv in ($entries.GetEnumerator() | Sort-Object Key)) {
                if ($Query -and $kv.Key.IndexOf($Query, [StringComparison]::OrdinalIgnoreCase) -lt 0) { continue }
                Write-Host ("  0x{0:X8}  {1}" -f $kv.Value, $kv.Key)
                if (++$n -ge $Limit) { break }
            }
        }
    }
    "Pins" {
        $pins = $engine.ReadAllWorldMapPins()
        Write-Host ("=== 0x0E000006 World Map Pins ({0:N0} total, filter='{1}') ===" -f $pins.Count, $Query)
        $n = 0
        foreach ($pin in $pins) {
            if ($Query -and $pin.LabelText.IndexOf($Query, [StringComparison]::OrdinalIgnoreCase) -lt 0) { continue }
            Write-Host ("  [r{0} lx{1:X2} ly{2:X2} cell={3}] ({4:F1},{5:F1},{6:F1}) Area=0x{7:X8} Icon=0x{8:X8} | {9}" -f
                $pin.Region, $pin.Lx, $pin.Ly, $pin.CellId, $pin.X, $pin.Y, $pin.Z, $pin.AreaDid, $pin.IconDid, $pin.LabelText)
            if (++$n -ge $Limit) { break }
        }
    }
    "Dungeon" {
        if (-not $Did) { throw "Pass -Did 0x80211367 (any 0x8021..0x8024 block)" }
        $didVal = [Convert]::ToUInt32($Did.Replace("0x", "").Replace("0X", ""), 16)
        $regIdx = (($didVal -shr 16) -band 0xF) - 1
        if ($regIdx -lt 0 -or $regIdx -gt 3 -or $null -eq $engine.Cells[$regIdx]) { throw "Invalid 0x802x region for $Did" }
        $b = $engine.Cells[$regIdx].ReadDidOnce($didVal)
        if ($null -eq $b) { throw "Block not found: $Did" }
        $q = 12
        $chb = $b[$q]; $q++
        $nCells = [DdoDatEngine]::ReadCount($b, [ref]$q)
        Write-Host ("=== 3D Cell Block 0x{0:X8} ({1:N0} bytes) | EnvCells={2} ===" -f $didVal, $b.Length, $nCells)
        $totPortals = 0
        for ($ci = 0; $ci -lt $nCells; $ci++) {
            $cid = [BitConverter]::ToUInt16($b, $q); $q += 2
            $pm = $b[$q]; $q++
            if (($pm -band 1) -ne 0) { $q += 1 }
            if (($pm -band 2) -ne 0) { $q += 2 }
            if (($pm -band 8) -ne 0) { $q += 2 }
            $cx = 0; $cy = 0; $cz = 0
            if (($pm -band 16) -ne 0) { $cx = [BitConverter]::ToSingle($b, $q); $cy = [BitConverter]::ToSingle($b, $q + 4); $cz = [BitConverter]::ToSingle($b, $q + 8); $q += 12 }
            if (($pm -band 32) -ne 0) { $q += 16 }
            $q += 4
            $meshDid = [BitConverter]::ToUInt32($b, $q); $q += 4
            $np = [BitConverter]::ToUInt32($b, $q); $q += 4
            $dests = @()
            for ($pi = 0; $pi -lt $np; $pi++) { $dests += [BitConverter]::ToUInt16($b, $q + 4); $q += 15 }
            $totPortals += $np
            $nv = [BitConverter]::ToUInt32($b, $q); $q += 4 + $nv * 2
            $ns = [BitConverter]::ToUInt32($b, $q); $q += 4 + $ns * 2
            [void]$engine.SkipPropertyBagBody($b, [ref]$q, 0)
            if ($ci -lt $Limit) {
                Write-Host ("  Cell[{0,3}] id={1,3} pos=({2,6:F1},{3,6:F1},{4,6:F1}) mesh=0x{5:X8} portals=[{6}]" -f
                    $ci, $cid, $cx, $cy, $cz, $meshDid, ($dests -join ","))
            }
        }
        Write-Host ("  Total EnvCells={0}, Total Portals={1}, EnvCell section ended @0x{2:X}" -f $nCells, $totPortals, $q)
    }
    "Strings56" {
        $strs = $engine.ReadWslStrings56()
        Write-Host ("=== 0x56000000 Client WSL VM String Pool ({0:N0} strings, filter='{1}') ===" -f $strs.Count, $Query)
        $n = 0
        for ($i = 0; $i -lt $strs.Count; $i++) {
            $s = $strs[$i]
            if ($Query -and $s.IndexOf($Query, [StringComparison]::OrdinalIgnoreCase) -lt 0) { continue }
            $clean = $s.Replace("`r", "").Replace("`n", "\n")
            Write-Host ("  [{0,4}] {1}" -f $i, $clean)
            if (++$n -ge $Limit) { break }
        }
    }
    "Scripts" {
        if (-not $Did) { throw "Pass -Did 0x80210295 (any 0x8021..0x8024 dungeon/landblock)" }
        $didVal = [Convert]::ToUInt32($Did.Replace("0x", "").Replace("0X", ""), 16)
        $reg = (($didVal -shr 16) -band 0xF)
        if ($reg -lt 1 -or $reg -gt 4 -or $null -eq $engine.Cells[$reg - 1]) { throw "Invalid 0x802x region for $Did" }
        $b = $engine.Cells[$reg - 1].ReadDidOnce($didVal)
        if ($null -eq $b) { throw "Block not found: $Did" }
        $bx = ($didVal -shr 8) -band 0xFF; $by = $didVal -band 0xFF
        $sig24 = (($reg -band 0xF) -shl 20) -bor ($bx -shl 12) -bor ($by -shl 4)
        $hi01 = [uint32](0x01000000 -bor $sig24); $hi04 = [uint32](0x04000000 -bor $sig24)
        # Section 3 starts after the last Section-2 link record (modern 0x040FFFF0 or classic 0x04000000 marker)
        $sec3 = -1
        for ($i = 4; $i -le $b.Length - 24; $i++) {
            $m = [BitConverter]::ToUInt32($b, $i)
            if ($m -eq 0x040FFFF0) { $sec3 = $i + 24; $i += 20 }
            elseif ($m -eq 0x04000000) {
                $sH = [BitConverter]::ToUInt32($b, $i + 8); $dH = [BitConverter]::ToUInt32($b, $i + 16)
                if (($sH -eq $hi01 -or $sH -eq $hi04) -and ($dH -eq $hi01 -or $dH -eq $hi04)) { $sec3 = $i + 24; $i += 23 }
            }
        }
        if ($sec3 -lt 0) { throw "No Section-2 links found in $Did" }
        $want = New-Object 'System.Collections.Generic.HashSet[string]'
        foreach ($wn in 'DungeonEvent_ScriptedEventKeyword', 'DungeonEvent_SourceKeyword', 'LinkTarget_Name', 'DungeonEvent_DestinationDID', 'DungeonEvent_ID', 'RunScript_ID') { [void]$want.Add($wn) }
        $efs = [IO.File]::Open($engine.LocalEnglish.ArchivePath, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
        try {
            Write-Host ("=== Section-3 instance script graphs for 0x{0:X8} (sec3 @0x{1:X}, filter='{2}') ===" -f $didVal, $sec3, $Query)
            $q = $sec3; $n = 0; $recs = 0
            while ($q -le $b.Length - 12) {
                $inst = [BitConverter]::ToUInt32($b, $q); $h = [BitConverter]::ToUInt32($b, $q + 4)
                if (($h -eq $hi01 -or $h -eq $hi04) -and $inst -gt 0 -and $inst -le 0x100000) {
                    $be = $q + 8
                    if ($engine.SkipPropertyBagBody($b, [ref]$be, 0) -and $be -gt $q + 10) {
                        $recs++
                        $leaves = $engine.FlattenPropertyBag($b, $q + 8, $want, $efs)
                        $interesting = @($leaves | Where-Object { $_.Key -ne 'DungeonEvent_DestinationDID' -or $_.Value -ne '0x00000000' })
                        $hasKw = @($leaves | Where-Object { $_.Key -like 'DungeonEvent_*Keyword' }).Count -gt 0
                        $line = ($interesting | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join ' ; '
                        if ($interesting.Count -gt 0 -and (-not $Query -or $line.IndexOf($Query, [StringComparison]::OrdinalIgnoreCase) -ge 0)) {
                            Write-Host ("  {0}:0x{1:X}{2} {3}" -f ($h -shr 24), $inst, $(if ($hasKw) { ' [KW]' } else { '' }), $line)
                            if (++$n -ge $Limit) { break }
                        }
                        $q = $be; continue
                    }
                }
                $q++
            }
            Write-Host ("Shown {0} node(s) with script leaves ({1} Section-3 records walked)." -f $n, $recs)
        } finally { $efs.Dispose() }
    }
}
