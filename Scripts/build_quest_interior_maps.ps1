# Extracts pin-free native 0x41 dungeon maps (auto-cropped & scaled) into Images/Quest_Maps/
# and bakes 32 3D EnvCell multi-floor Quest Interior NavGraphs (5 flagship curated including
# The Pit's specialized 5-tier vertical schematic + 27 auto-baked Korthos/Harbor/Marketplace/House
# dungeons, with 0.2s collectable pickup & multi-kill optional classification) into
# JavaScript/quest_Interior_Data.js.
param(
    [string]$DdoDir = ""
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Web.Extensions

if (-not $DdoDir) {
    foreach ($cand in @(
        "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
        "D:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
        "C:\Program Files\StandingStoneGames\Dungeons & Dragons Online"
    )) {
        if (Test-Path (Join-Path $cand "client_cell_1.dat")) { $DdoDir = $cand; break }
    }
}
if (-not $DdoDir -or -not (Test-Path (Join-Path $DdoDir "client_cell_1.dat"))) {
    throw "Could not find DDO client_cell_1.dat. Pass -DdoDir '<path>'."
}

$root = Split-Path -Parent $PSScriptRoot
$imgOutDir = Join-Path $root "Images\Quest_Maps"
$jsOutPath = Join-Path $root "JavaScript\quest_Interior_Data.js"
New-Item -ItemType Directory -Force -Path $imgOutDir | Out-Null

# Load live JSON_Table.js rows so every quest gets its exact Optionals & Collectables counts!
$jtRaw = [IO.File]::ReadAllText((Join-Path $root "JavaScript\JSON_Table.js"), [Text.Encoding]::UTF8)
$jtRows = ($jtRaw.Substring($jtRaw.IndexOf('let table_Body_Array = ') + 23).Trim().TrimEnd(';')) | ConvertFrom-Json
$rowByQuestName = @{}
foreach ($r in $jtRows) {
    if ($r.adventure_Tier -eq 'Heroic' -and $r.adventure_Name) {
        $rowByQuestName[[string]$r.adventure_Name] = $r
    }
}

$cs = @'
using System;
using System.IO;
using System.IO.Compression;
using System.Collections.Generic;
using System.Text;
using System.Drawing;
using System.Drawing.Imaging;

public struct DatEntQ {
    public uint Flags, Did, Size, DiskSize;
    public ulong Offset;
}

public class TurbineDatQ {
    public string Path;
    public uint BlockSize;
    public ulong FileSize;
    public Dictionary<uint, DatEntQ> ByDid = new Dictionary<uint, DatEntQ>();

    public static TurbineDatQ Open(string path) {
        var d = new TurbineDatQ { Path = path };
        using (var fs = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            byte[] h = new byte[512];
            fs.Read(h, 0, 512);
            d.BlockSize = BitConverter.ToUInt32(h, 0x144);
            d.FileSize = (ulong)fs.Length;
            d.Walk(fs, BitConverter.ToUInt32(h, 0x160), 0x99C, new HashSet<ulong>(), 0);
        }
        return d;
    }

    void Walk(FileStream fs, ulong off, uint szHint, HashSet<ulong> vis, int depth) {
        if (off == 0 || off >= FileSize || vis.Contains(off) || depth > 20) return;
        vis.Add(off);
        byte[] buf = new byte[0x99C];
        fs.Position = (long)off;
        byte[] bh = new byte[8];
        if (fs.Read(bh, 0, 8) < 8) return;
        uint hu0 = BitConverter.ToUInt32(bh, 0), hnx = BitConverter.ToUInt32(bh, 4);
        if (hnx == 0) {
            if (fs.Read(buf, 8, 0x994) < 0x1F8) return;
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
            var e = new DatEntQ {
                Flags = BitConverter.ToUInt32(buf, o),
                Did = BitConverter.ToUInt32(buf, o + 4),
                Offset = BitConverter.ToUInt32(buf, o + 8),
                Size = BitConverter.ToUInt32(buf, o + 12),
                DiskSize = BitConverter.ToUInt32(buf, o + 24)
            };
            if (e.Did != 0 && e.Size < 50000000) ByDid[e.Did] = e;
        }
        if (BitConverter.ToUInt32(buf, 0x00C) != 0) {
            for (int i = 0; i <= (int)cnt; i++) {
                uint cs = BitConverter.ToUInt32(buf, 0x008 + i * 8);
                uint co = BitConverter.ToUInt32(buf, 0x008 + i * 8 + 4);
                if (co != 0 && co < FileSize) Walk(fs, co, cs, vis, depth + 1);
            }
        }
    }

    public byte[] ReadDid(FileStream fs, uint did) {
        DatEntQ e;
        if (!ByDid.TryGetValue(did, out e) || e.Size == 0 || e.Size > 50000000) return null;
        byte[] raw = new byte[e.Size];
        fs.Position = (long)e.Offset;
        byte[] bh = new byte[8];
        fs.Read(bh, 0, 8);
        uint u0 = BitConverter.ToUInt32(bh, 0);
        uint nextOff = BitConverter.ToUInt32(bh, 4);
        if (nextOff == 0) {
            fs.Read(raw, 0, (int)e.Size);
        } else {
            var hops = new List<Tuple<ulong, uint>>();
            hops.Add(Tuple.Create(e.Offset, u0));
            ulong cur = nextOff; int g = 0;
            while (cur != 0 && cur < FileSize && g++ < 256) {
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
        if (raw.Length >= 10 && raw[4] == 0x78 && (raw[5] == 0x9C || raw[5] == 0xDA || raw[5] == 0x01 || raw[5] == 0x5E)) {
            uint ul = BitConverter.ToUInt32(raw, 0);
            if (ul > 0 && ul < 50000000) {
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
}

public class DungeonCellQ {
    public int Id;
    public double X, Y, Z;
    public double U, V;
    public bool HasGeom;
    public bool IsWater;
    public bool IsLava;
    public bool HasLadder;
    public List<int> Nbrs = new List<int>();
}

public class DungeonPropQ {
    public string Kind; // "shrine", "secret_door", "lever", "entrance_hint"
    public int CellId;
    public string Name;
}

public class DungeonBakedQ {
    public int Width, Height, CropX, CropY;
    public double OutScale, OutOx, OutOy;
    public double MinZ, MaxZ;
    public int StaticDoorCount, StaticSecretCount, StaticLadderCount, StaticWaterCount, ScriptLinkCount;
    public int EntranceCellId, BossCellId, MidCellId;
    public List<DungeonCellQ> Cells = new List<DungeonCellQ>();
    public List<DungeonPropQ> DetectedProps = new List<DungeonPropQ>();
}

public class QuestBakerQ {
    public static Bitmap DecodeMap41(byte[] d) {
        if (d == null || d.Length < 32) return null;
        if (d[24] == 0xFF && d[25] == 0xD8) {
            int jlen = BitConverter.ToInt32(d, 20);
            if (jlen <= 0 || 24 + jlen > d.Length) jlen = d.Length - 24;
            using (var ms = new MemoryStream(d, 24, jlen))
            using (var tmp = new Bitmap(ms)) return new Bitmap(tmp);
        }
        if (d[24] == 0x89 && d[25] == 0x50) {
            int plen = BitConverter.ToInt32(d, 20);
            if (plen <= 0 || 24 + plen > d.Length) plen = d.Length - 24;
            using (var ms = new MemoryStream(d, 24, plen))
            using (var tmp = new Bitmap(ms)) return new Bitmap(tmp);
        }
        return null;
    }

    static ImageCodecInfo GetJpegCodec() {
        foreach (var c in ImageCodecInfo.GetImageDecoders())
            if (c.FormatID == ImageFormat.Jpeg.Guid) return c;
        return null;
    }

    static int NearestCell(Dictionary<int, DungeonCellQ> byId, double px, double py, double pz) {
        int best = -1; double bestD = 1e18;
        foreach (var kv in byId) {
            var c = kv.Value;
            double d = (c.X - px)*(c.X - px) + (c.Y - py)*(c.Y - py) + (c.Z - pz)*(c.Z - pz)*2.0;
            if (d < bestD) { bestD = d; best = kv.Key; }
        }
        return best;
    }

    public static DungeonBakedQ BakeDungeon(TurbineDatQ cellDat, FileStream cellFs, TurbineDatQ surfDat, FileStream surfFs, uint blockDid, uint mapImgDid, int bx, int by, double pixOx, double pixOy, double mapScale, string outJpgPath) {
        byte[] blk = cellDat.ReadDid(cellFs, blockDid);
        if (blk == null) throw new Exception("Missing block 0x" + blockDid.ToString("X8"));

        var res = new DungeonBakedQ();
        byte bBx = (byte)(bx & 0xFF), bBy = (byte)(by & 0xFF);
        var byId = new Dictionary<int, DungeonCellQ>();

        for (int i = 0; i < blk.Length - 48; i++) {
            byte b0 = blk[i];
            if ((b0 == 0x7B || b0 == 0x5B) && blk[i + 1] == 0x01 && blk[i + 2] == bBx && blk[i + 3] == bBy) {
                int cIdx = BitConverter.ToUInt16(blk, i + 4);
                float ox = BitConverter.ToSingle(blk, i + 6);
                float oy = BitConverter.ToSingle(blk, i + 10);
                float oz = BitConverter.ToSingle(blk, i + 14);
                if (float.IsNaN(ox) || float.IsNaN(oy) || float.IsNaN(oz)) continue;
                if (Math.Abs(ox) > 4000 || Math.Abs(oy) > 4000 || Math.Abs(oz) > 4000) continue;

                bool hasQuat = ((b0 & 0x20) != 0);
                int didOff = hasQuat ? (i + 38) : (i + 22);
                int pCountOff = didOff + 4;
                if (pCountOff + 4 > blk.Length) continue;
                uint envDid = BitConverter.ToUInt32(blk, didOff);
                if ((envDid >> 24) != 0x01) continue;
                uint nPortals = BitConverter.ToUInt32(blk, pCountOff);
                if (nPortals > 32) continue;
                var cell = new DungeonCellQ { Id = cIdx, X = ox, Y = oy, Z = oz, HasGeom = true };
                int pOff = pCountOff + 4;
                if (pOff + nPortals * 15 <= blk.Length) {
                    for (uint p = 0; p < nPortals; p++) {
                        int nb = BitConverter.ToUInt16(blk, pOff + 4);
                        if (nb != cIdx && nb > 0 && nb < 4096 && !cell.Nbrs.Contains(nb)) cell.Nbrs.Add(nb);
                        pOff += 15;
                    }
                }
                if (!byId.ContainsKey(cIdx)) byId[cIdx] = cell;
            }
        }
        if (byId.Count == 0) throw new Exception("No EnvCells in block 0x" + blockDid.ToString("X8"));

        foreach (var kv in byId) {
            var c = kv.Value;
            foreach (int nb in c.Nbrs) {
                DungeonCellQ other;
                if (byId.TryGetValue(nb, out other) && !other.Nbrs.Contains(c.Id)) other.Nbrs.Add(c.Id);
            }
        }

        double minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
        foreach (var c in byId.Values) {
            if (c.X < minX) minX = c.X; if (c.X > maxX) maxX = c.X;
            if (c.Y < minY) minY = c.Y; if (c.Y > maxY) maxY = c.Y;
            if (c.Z < minZ) minZ = c.Z; if (c.Z > maxZ) maxZ = c.Z;
        }
        res.MinZ = Math.Round(minZ, 1);
        res.MaxZ = Math.Round(maxZ, 1);

        var waterPts = new List<Tuple<double, double, double, double>>();
        var lavaPts = new List<Tuple<double, double, double>>();
        var ladderPts = new List<Tuple<double, double, double>>();
        var shrineCells = new HashSet<int>();
        var secretCells = new HashSet<int>();
        int entHintCell = -1;

        string blkAscii = Encoding.ASCII.GetString(blk);
        int pos = 0;
        while (pos < blk.Length) {
            if (blk[pos] >= 32 && blk[pos] <= 126) {
                int st = pos;
                while (pos < blk.Length && blk[pos] >= 32 && blk[pos] <= 126) pos++;
                int len = pos - st;
                if (len >= 6) {
                    string s = blkAscii.Substring(st, len);
                    if (s.Contains("SL_") || s.Contains("LeverMaster") || s.Contains("Event_OnCollision")) res.ScriptLinkCount++;
                    string lo = s.ToLowerInvariant();
                    if (entHintCell < 0 && (lo.Contains("entrance") || lo.Contains("entry") || lo.Contains("start_pad"))) {
                        for (int off = pos + 1; off <= Math.Min(blk.Length - 16, pos + 44); off++) {
                            float fx = BitConverter.ToSingle(blk, off), fy = BitConverter.ToSingle(blk, off+4), fz = BitConverter.ToSingle(blk, off+8);
                            if (!float.IsNaN(fx) && fx >= minX - 25 && fx <= maxX + 25 && fy >= minY - 25 && fy <= maxY + 25 && fz >= minZ - 20 && fz <= maxZ + 20 && (Math.Abs(fx) > 0.1f || Math.Abs(fy) > 0.1f)) {
                                entHintCell = NearestCell(byId, fx, fy, fz);
                                break;
                            }
                        }
                    }
                    if (s.Contains(".entity")) {
                        bool isW = lo.Contains("water_volume");
                        bool isL = lo.Contains("lavapool") || lo.Contains("lava_volume");
                        bool isLad = lo.Contains("ladder");
                        bool isSec = lo.Contains("secret") || lo.Contains("hidden");
                        bool isDr = lo.Contains("doorway") || lo.Contains("prisonbars_gate");
                        bool isShr = lo.Contains("shrine") || lo.Contains("firepit_rest");
                        if (isSec) res.StaticSecretCount++;
                        else if (isDr) res.StaticDoorCount++;
                        if (isLad) res.StaticLadderCount++;
                        if (isW) res.StaticWaterCount++;
                        if (isW || isL || isLad || isShr || isSec) {
                            for (int off = pos + 1; off <= Math.Min(blk.Length - 16, pos + 44); off++) {
                                float fx = BitConverter.ToSingle(blk, off), fy = BitConverter.ToSingle(blk, off+4), fz = BitConverter.ToSingle(blk, off+8);
                                if (!float.IsNaN(fx) && !float.IsNaN(fy) && !float.IsNaN(fz) &&
                                    fx >= minX - 40 && fx <= maxX + 40 && fy >= minY - 40 && fy <= maxY + 40 && fz >= minZ - 30 && fz <= maxZ + 30 &&
                                    (Math.Abs(fx) > 0.01f || Math.Abs(fy) > 0.01f)) {
                                    if (isW) waterPts.Add(Tuple.Create((double)fx, (double)fy, (double)fz, 22.0));
                                    if (isL) lavaPts.Add(Tuple.Create((double)fx, (double)fy, (double)fz));
                                    if (isLad) ladderPts.Add(Tuple.Create((double)fx, (double)fy, (double)fz));
                                    if (isShr) {
                                        int sc = NearestCell(byId, fx, fy, fz);
                                        if (sc >= 0 && shrineCells.Add(sc) && res.DetectedProps.Count < 8)
                                            res.DetectedProps.Add(new DungeonPropQ { Kind = "shrine", CellId = sc, Name = "Rest / Rez Shrine" });
                                    }
                                    if (isSec) {
                                        int sc = NearestCell(byId, fx, fy, fz);
                                        if (sc >= 0 && secretCells.Add(sc) && secretCells.Count <= 3)
                                            res.DetectedProps.Add(new DungeonPropQ { Kind = "secret_door", CellId = sc, Name = "Secret Door" });
                                    }
                                    break;
                                }
                            }
                        }
                    }
                }
            } else pos++;
        }

        foreach (var c in byId.Values) {
            foreach (var w in waterPts) {
                double d2 = (c.X - w.Item1)*(c.X - w.Item1) + (c.Y - w.Item2)*(c.Y - w.Item2);
                if (d2 <= w.Item4*w.Item4 && Math.Abs(c.Z - w.Item3) <= 12.0) { c.IsWater = true; break; }
            }
            foreach (var lv in lavaPts) {
                double d2 = (c.X - lv.Item1)*(c.X - lv.Item1) + (c.Y - lv.Item2)*(c.Y - lv.Item2);
                if (d2 <= 18.0*18.0 && Math.Abs(c.Z - lv.Item3) <= 8.0) { c.IsLava = true; break; }
            }
            foreach (var ld in ladderPts) {
                double d2 = (c.X - ld.Item1)*(c.X - ld.Item1) + (c.Y - ld.Item2)*(c.Y - ld.Item2);
                if (d2 <= 20.0*20.0 && Math.Abs(c.Z - ld.Item3) <= 16.0) { c.HasLadder = true; break; }
            }
        }

        // Find largest connected component & auto-pick Entrance / Mid / Boss cells via BFS diameter!
        var visited = new HashSet<int>();
        List<int> bestComp = new List<int>();
        foreach (int cid in byId.Keys) {
            if (visited.Contains(cid)) continue;
            var comp = new List<int>();
            var q = new Queue<int>();
            visited.Add(cid); q.Enqueue(cid);
            while (q.Count > 0) {
                int u = q.Dequeue(); comp.Add(u);
                foreach (int nb in byId[u].Nbrs) {
                    if (byId.ContainsKey(nb) && visited.Add(nb)) q.Enqueue(nb);
                }
            }
            if (comp.Count > bestComp.Count) bestComp = comp;
        }
        var compSet = new HashSet<int>(bestComp);
        int startCell = (entHintCell >= 0 && compSet.Contains(entHintCell)) ? entHintCell : -1;
        if (startCell < 0 && bestComp.Count > 0) {
            // Prefer degree-1 leaf cell with highest Z (typical dungeon entry stairwell/corridor)
            int bestLeaf = -1; double bestZ = -1e9;
            foreach (int cid in bestComp) {
                int deg = 0; foreach (int nb in byId[cid].Nbrs) if (compSet.Contains(nb)) deg++;
                if (deg == 1 && byId[cid].Z > bestZ) { bestZ = byId[cid].Z; bestLeaf = cid; }
            }
            if (bestLeaf >= 0) startCell = bestLeaf;
            else {
                bestComp.Sort();
                startCell = bestComp[0];
            }
        }
        // BFS from startCell to find furthest cell (Boss / End Chamber) & midpoint waypoint
        var dist = new Dictionary<int, int>();
        var parent = new Dictionary<int, int>();
        var bfs = new Queue<int>();
        if (startCell >= 0) {
            dist[startCell] = 0; bfs.Enqueue(startCell);
            while (bfs.Count > 0) {
                int u = bfs.Dequeue();
                foreach (int nb in byId[u].Nbrs) {
                    if (compSet.Contains(nb) && !dist.ContainsKey(nb)) {
                        dist[nb] = dist[u] + 1; parent[nb] = u; bfs.Enqueue(nb);
                    }
                }
            }
        }
        int farCell = startCell; int farD = -1;
        foreach (var kv in dist) { if (kv.Value > farD) { farD = kv.Value; farCell = kv.Key; } }
        var spine = new List<int>();
        int curS = farCell;
        while (curS != startCell && parent.ContainsKey(curS)) { spine.Add(curS); curS = parent[curS]; }
        spine.Add(startCell); spine.Reverse();
        res.EntranceCellId = startCell;
        res.BossCellId = farCell;
        res.MidCellId = (spine.Count >= 6) ? spine[spine.Count / 2] : -1;

        byte[] texBytes = surfDat.ReadDid(surfFs, mapImgDid);
        using (var srcBmp = DecodeMap41(texBytes)) {
            if (srcBmp == null) throw new Exception("Failed to decode 0x" + mapImgDid.ToString("X8"));
            double minPx = 1e9, maxPx = -1e9, minPy = 1e9, maxPy = -1e9;
            foreach (var c in byId.Values) {
                double px = pixOx + c.X * mapScale;
                double py = pixOy - c.Y * mapScale;
                if (px < minPx) minPx = px; if (px > maxPx) maxPx = px;
                if (py < minPy) minPy = py; if (py > maxPy) maxPy = py;
            }
            int pad = 50;
            int cx = Math.Max(0, (int)Math.Floor(minPx) - pad);
            int cy = Math.Max(0, (int)Math.Floor(minPy) - pad);
            int cw = Math.Min(srcBmp.Width - cx, Math.Max(120, (int)Math.Ceiling(maxPx - minPx) + pad * 2));
            int ch = Math.Min(srcBmp.Height - cy, Math.Max(120, (int)Math.Ceiling(maxPy - minPy) + pad * 2));

            double zoom = 1.0;
            int maxDim = Math.Max(cw, ch);
            if (maxDim < 720) zoom = 820.0 / maxDim;
            else if (maxDim > 960) zoom = 900.0 / maxDim;

            int outW = Math.Max(120, (int)Math.Round(cw * zoom));
            int outH = Math.Max(120, (int)Math.Round(ch * zoom));
            res.Width = outW; res.Height = outH;
            res.CropX = cx; res.CropY = cy;
            res.OutScale = mapScale * zoom;
            res.OutOx = (pixOx - cx) * zoom;
            res.OutOy = (pixOy - cy) * zoom;

            using (var outBmp = new Bitmap(outW, outH, PixelFormat.Format24bppRgb))
            using (var g = Graphics.FromImage(outBmp)) {
                g.Clear(Color.FromArgb(11, 15, 23));
                g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;
                g.DrawImage(srcBmp, new Rectangle(0, 0, outW, outH), new Rectangle(cx, cy, cw, ch), GraphicsUnit.Pixel);
                var codec = GetJpegCodec();
                var ep = new EncoderParameters(1);
                ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 84L);
                outBmp.Save(outJpgPath, codec, ep);
            }
        }

        var sortedIds = new List<int>(byId.Keys);
        sortedIds.Sort();
        foreach (int cid in sortedIds) {
            var c = byId[cid];
            c.U = Math.Round(res.OutOx + c.X * res.OutScale, 1);
            c.V = Math.Round(res.OutOy - c.Y * res.OutScale, 1);
            c.Nbrs.RemoveAll(nb => !byId.ContainsKey(nb));
            res.Cells.Add(c);
        }
        return res;
    }
}
'@

Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Drawing

$cellDat = [TurbineDatQ]::Open((Join-Path $ddoDir "client_cell_1.dat"))
$surfDat = [TurbineDatQ]::Open((Join-Path $ddoDir "client_surface.dat"))
$cellFs = [IO.File]::Open($cellDat.Path, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
$surfFs = [IO.File]::Open($surfDat.Path, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)

function Bake-One($id, $didHex, $mapHex, $bx, $by, $ox, $oy, $sc) {
    $jpgPath = Join-Path $imgOutDir ($id + ".jpg")
    $b = [QuestBakerQ]::BakeDungeon($cellDat, $cellFs, $surfDat, $surfFs, [Convert]::ToUInt32($didHex, 16), [Convert]::ToUInt32($mapHex, 16), $bx, $by, $ox, $oy, $sc, $jpgPath)
    $cellList = New-Object System.Collections.ArrayList
    $cellLookup = @{}
    foreach ($c in $b.Cells) {
        $co = [ordered]@{
            id = $c.Id; u = [Math]::Round($c.U, 0); v = [Math]::Round($c.V, 0);
            x = [Math]::Round($c.X, 0); y = [Math]::Round($c.Y, 0); z = [Math]::Round($c.Z, 0);
            nbrs = @($c.Nbrs)
        }
        if ($c.IsWater) { $co["water"] = $true }
        if ($c.IsLava)  { $co["lava"]  = $true }
        if ($c.HasLadder) { $co["ladder"] = $true }
        if (-not $c.HasGeom) { $co["shaft"] = $true }
        [void]$cellList.Add($co)
        $cellLookup[$c.Id] = $co
    }
    return @{ baked = $b; cells = $cellList; byId = $cellLookup; image = "Images/Quest_Maps/$id.jpg" }
}

function Make-Node($byId, $id, $cellId, $type, $label, $extra) {
    $c = $byId[$cellId]
    if (-not $c) { throw "Cell $cellId not found for node $id" }
    $du = if ($extra.ContainsKey("du")) { [double]$extra["du"] } else { 0.0 }
    $dv = if ($extra.ContainsKey("dv")) { [double]$extra["dv"] } else { 0.0 }
    $n = [ordered]@{
        id = $id; cell = $cellId; type = $type; label = $label;
        u = [Math]::Round([double]$c["u"] + $du, 1);
        v = [Math]::Round([double]$c["v"] + $dv, 1);
        z = [double]$c["z"]
    }
    foreach ($k in $extra.Keys) {
        if ($k -ne "du" -and $k -ne "dv") { $n[$k] = $extra[$k] }
    }
    return $n
}

# Classify quest optionals from JSON_Table.js per user's rule:
#   - Multi-kill / count-based optionals do NOT get spatial pins; instead we make an informed
#     along-path judgment call and expose them in the interactive In-Quest Optional Menu!
function Build-QuestOptionalsList([string]$questName, $spatialNodes) {
    $out = New-Object System.Collections.ArrayList
    $row = if ($rowByQuestName.ContainsKey($questName)) { $rowByQuestName[$questName] } else { $null }
    if (-not $row -or -not $row.optional_Objectives) { return $out }
    $idx = 0
    foreach ($opt in $row.optional_Objectives) {
        $title = ([string]$opt.title).Trim()
        if (-not $title) { continue }
        $xp = [int]($opt.experience)
        # Check if linked to an existing spatial node
        $linkedNodeId = ""
        if ($spatialNodes) {
            foreach ($sn in $spatialNodes) {
                if ($sn.type -eq "optional" -and $sn.opt_Match -and $title.ToLowerInvariant().Contains(([string]$sn.opt_Match).ToLowerInvariant())) {
                    $linkedNodeId = [string]$sn.id; break
                }
            }
        }
        $isMultiKill = $false
        $killCount = 0
        if ($title -match '(?i)\b(?:slay|kill|defeat|destroy|exterminate|smash|break|disarm|clear|hunt|rescue|free|collect|find)\s+(\d+)\b') {
            $killCount = [int]$matches[1]
            if ($killCount -ge 2) { $isMultiKill = $true }
        } elseif ($title -match '(?i)\b(\d+)\s+(?:kobold|goblin|orc|trog|troglodyte|spider|ooze|mephit|elemental|skeleton|zombie|sahuagin|undead|guard|bandit|pirate|cultist|rat|dog|wolf|scorpion|minotaur|hobgoblin|bugbear|ogre|troll|giant|wight|wraith|ghoul|gnoll|cult|crate|barrel|egg|web|shrine|valve|trap|enemy|monster)') {
            $killCount = [int]$matches[1]
            if ($killCount -ge 2) { $isMultiKill = $true }
        } elseif ($title -match '(?i)nest of spiders|all\s+(?:the\s+)?(?:spiders|kobolds|elementals|mephits|undead|enemies|guards|crates|shrines)') {
            $isMultiKill = $true
            $killCount = 10
        }
        # Informed judgment call for non-spatial/multi-kill optionals:
        # Commonly completed if low/moderate count along natural clearing (<=18) or strong XP ratio,
        # or if it's a single-boss/chest optional right along the main route; skipped by default if heavy grind (>=30 kills) or rare side-wing.
        $baseXp = [Math]::Max(1, [int]$row.base_Experience)
        $xpPct = [Math]::Round(($xp / $baseXp) * 100.0, 0)
        $commonAlongPath = $false
        $judgmentNote = ""
        if ($linkedNodeId) {
            $commonAlongPath = ($xpPct -ge 15)
            $judgmentNote = "Spatial optional pin on map (auto-routed by ΔWeight/ΔTime unless overridden)."
        } elseif ($isMultiKill) {
            if ($killCount -ge 35) {
                $commonAlongPath = ($xpPct -ge 60)
                $judgmentNote = if ($commonAlongPath) { "High-yield kill count ($killCount, +$xpPct% XP) — often completed via main loop clearing." } else { "Large kill count ($killCount) — usually skipped unless full-clearing for Conquest." }
            } elseif ($killCount -le 15 -or $xpPct -ge 20) {
                $commonAlongPath = $true
                $judgmentNote = "Commonly completed naturally along the main path (no separate detour pin)."
            } else {
                $commonAlongPath = $false
                $judgmentNote = "Moderate side-kill optional ($killCount) — typically skipped on fast runs unless clearing extra rooms."
            }
        } else {
            $commonAlongPath = ($xpPct -ge 15)
            $judgmentNote = if ($commonAlongPath) { "High-value optional (+$xpPct% base XP) — commonly completed." } else { "Situational optional (+$xpPct% base XP) — toggle to include or mark done." }
        }
        $estSec = if ($isMultiKill) { [Math]::Min(55, [Math]::Max(8, $killCount * 1.1)) } else { 14 }
        [void]$out.Add([ordered]@{
            id = "qopt_" + $idx
            title = $title
            xp = $xp
            xp_Pct = $xpPct
            multi_Kill = $isMultiKill
            node_Id = $linkedNodeId
            common_Along_Path = $commonAlongPath
            est_Sec = [Math]::Round($estSec, 0)
            note = $judgmentNote
        })
        $idx++
    }
    return $out
}

function Build-AutoFloors($minZ, $maxZ) {
    $span = $maxZ - $minZ
    if ($span -lt 18) {
        return @([ordered]@{ id="main"; label=("Main Level ({0}m .. {1}m)" -f [Math]::Round($minZ), [Math]::Round($maxZ)); z_Min=($minZ - 5); z_Max=($maxZ + 5) })
    } elseif ($span -lt 48) {
        $mid = [Math]::Round(($minZ + $maxZ) * 0.5)
        return @(
            [ordered]@{ id="upper"; label=("Upper Floor ({0}m .. {1}m)" -f $mid, [Math]::Round($maxZ)); z_Min=$mid; z_Max=($maxZ + 5) },
            [ordered]@{ id="lower"; label=("Lower Floor ({0}m .. {1}m)" -f [Math]::Round($minZ), $mid); z_Min=($minZ - 5); z_Max=$mid }
        )
    } else {
        $t1 = [Math]::Round($minZ + $span * 0.33)
        $t2 = [Math]::Round($minZ + $span * 0.67)
        return @(
            [ordered]@{ id="upper"; label=("Upper Tier ({0}m .. {1}m)" -f $t2, [Math]::Round($maxZ)); z_Min=$t2; z_Max=($maxZ + 5) },
            [ordered]@{ id="mid";   label=("Mid Tier ({0}m .. {1}m)" -f $t1, $t2); z_Min=$t1; z_Max=$t2 },
            [ordered]@{ id="lower"; label=("Lower Depths ({0}m .. {1}m)" -f [Math]::Round($minZ), $t1); z_Min=($minZ - 5); z_Max=$t1 }
        )
    }
}

$payload = [ordered]@{}

# ==============================================================================
# 1-4. FLAGSHIP CURATED QUESTS (with 0.2s collectables & kill-count optional rule!)
# ==============================================================================
$bInfo   = Bake-One "information_is_key" "8021CA02" "41009FB4" 202 2 201  100  1.5
$bSignet = Bake-One "the_swiped_signet"  "8021B902" "41009FAE" 185 2 926  329  1.5
$bGnash  = Bake-One "clan_gnashtooth"    "80214002" "41009F9A" 64  2 484  586  1.5
$bFlames = Bake-One "taming_the_flames"  "80210808" "41009F96" 8   8 1182 1052 1.5
$bPit    = Bake-One "the_pit"            "80215802" "4100A0AD" 88  2 366  278  1.5

# 1. Information is Key
$infoNodes = @(
    (Make-Node $bInfo.byId "start"           57 "entrance"    "Osgood's Basement Entrance" @{ detail="Quest entry from Harbor (near Leaky Dinghy)." }),
    (Make-Node $bInfo.byId "door_start"       2 "door"        "Cellar Door"                @{ door_Kind="closed"; edge_Block=@(57,2); interact_Sec=3.0; detail="Standard closed cellar door (~3s open)." }),
    (Make-Node $bInfo.byId "lever_secret"     3 "lever"       "Room 1 Lever #2 (Secret)"   @{ interact_Sec=3.0; unlocks=@("door_secret"); detail="Second lever in entrance room opens the secret door to the sewer (~3s pull). First lever is a decoy." }),
    (Make-Node $bInfo.byId "door_secret"      4 "door"        "Secret Sewer Doorway"       @{ door_Kind="lever"; edge_Block=@(4,5); requires=@("lever_secret"); can_Search=$true; search_DC=8; interact_Sec=0.0; detail="Opened remotely by Room 1 Lever #2 (or Search DC 8). Drops 20m down shaft into main sewer." }),
    (Make-Node $bInfo.byId "col_pack"        46 "collectable" "Adventurer's Pack"          @{ node_Type="Adventurer's Pack"; interact_Sec=0.2; combat_Sec=6.0; detail="Collectable node up the NW tunnel (0.2s pickup)." }),
    (Make-Node $bInfo.byId "col_mush"        19 "collectable" "Mushroom Patch"             @{ node_Type="Mushroom"; interact_Sec=0.2; combat_Sec=6.0; detail="Collectable node down the NE tunnel (0.2s pickup)." }),
    (Make-Node $bInfo.byId "enc_hub"         21 "encounter"   "Sewer Junction Oozes & Trogs" @{ combat_Sec=14.0; detail="Central flooded junction leading to SW alcove and East double-stairwell. Bring bludgeon/Muckbane for oozes." }),
    (Make-Node $bInfo.byId "valve_east_1"    24 "lever"       "East Stairwell Valve #1"    @{ interact_Sec=3.0; unlocks=@("gate_underwater"); detail="First waterwheel valve on the East double-stairwell (~3s turn)." }),
    (Make-Node $bInfo.byId "valve_east_2"    25 "lever"       "East Stairwell Valve #2"    @{ interact_Sec=3.0; unlocks=@("gate_underwater"); detail="Second waterwheel valve at East end (~3s turn). With Valve #1 opens underwater north gate." }),
    (Make-Node $bInfo.byId "gate_underwater" 55 "door"        "Flooded Canal Grate Gate"   @{ door_Kind="multi_lever"; edge_Block=@(28,55); requires=@("valve_east_1","valve_east_2"); interact_Sec=0.0; detail="Underwater prison-bar gate in West canal; raises once BOTH East valves are turned." }),
    (Make-Node $bInfo.byId "valve_stonewall" 58 "lever"       "Underwater Stone-Wall Valve" @{ interact_Sec=3.0; unlocks=@("door_boss_wall"); detail="Valve inside the gated underwater passage (~3s turn); opens hidden boss stone wall." }),
    (Make-Node $bInfo.byId "col_rubble"      37 "collectable" "Rubble Pile"                @{ node_Type="Rubble"; interact_Sec=0.2; detail="Collectable node at end of flooded West tunnel (0.2s pickup)." }),
    (Make-Node $bInfo.byId "door_boss_wall"  33 "door"        "Hidden Boss Stone Wall"     @{ door_Kind="lever"; edge_Block=@(31,33); requires=@("valve_stonewall"); interact_Sec=0.0; detail="Stone barrier at top of South stairwell; slides open when Underwater Valve is turned." }),
    (Make-Node $bInfo.byId "obj_defenders"   38 "objective"   "Defeat 2 Iron Defenders"    @{ combat_Sec=18.0; order=1; detail="Main Objective: Destroy both guardian Iron Defenders outside/inside the vault." }),
    (Make-Node $bInfo.byId "obj_artifact"    39 "objective"   "Obtain the Artifact Case"   @{ interact_Sec=1.5; combat_Sec=8.0; order=2; detail="Main Objective: Grab the Artifact Case inside the final vault chamber to complete the quest!" }),
    (Make-Node $bInfo.byId "opt_shrike"      39 "optional"    "Defeat Shriketalon (+5% XP)" @{ du=16; dv=-12; opt_Pct=0.05; opt_Match="Shriketalon"; combat_Sec=14.0; unlocks=@("chest_shrike"); detail="Optional Boss (Iron Defender) inside final chamber (+5% XP + chest)." }),
    (Make-Node $bInfo.byId "chest_shrike"    39 "chest"       "Shriketalon's Vault Chest"  @{ du=-16; dv=12; requires=@("opt_shrike"); interact_Sec=3.0; chest_Share=1.0; detail="Optional/End Chest unlocked by defeating Shriketalon (~3s loot)." })
)
$payload["Information is Key"] = [ordered]@{
    id="information_is_key"; quest_Name="Information is Key"; area_Name="Osgood's Basement";
    parent_Hub="Harbor"; level=2; curated=$true; block_Did="0x8021CA02"; map_Did="0x41009FB4";
    image=$bInfo.image; width=$bInfo.baked.Width; height=$bInfo.baked.Height; scale=[Math]::Round($bInfo.baked.OutScale, 4);
    z_Min=$bInfo.baked.MinZ; z_Max=$bInfo.baked.MaxZ;
    floors=@(
        [ordered]@{ id="upper"; label="Upper Cellar (-95 to -120m)"; z_Min=-122; z_Max=-90 },
        [ordered]@{ id="mid";   label="Main Sewers (-125 to -145m)"; z_Min=-147; z_Max=-122 },
        [ordered]@{ id="lower"; label="Flooded Vault (-150 to -155m)"; z_Min=-160; z_Max=-147 }
    );
    dat_Stats=[ordered]@{ cells=$bInfo.cells.Count; static_Doors=$bInfo.baked.StaticDoorCount; secret_Doors=$bInfo.baked.StaticSecretCount; ladders=$bInfo.baked.StaticLadderCount; water_Volumes=$bInfo.baked.StaticWaterCount; script_Links=$bInfo.baked.ScriptLinkCount };
    cells=$bInfo.cells; nodes=$infoNodes; quest_Optionals=(Build-QuestOptionalsList "Information is Key" $infoNodes)
}

# 2. The Swiped Signet
$signetNodes = @(
    (Make-Node $bSignet.byId "start"         189 "entrance"    "Quickfoot Hideout Entrance" @{ detail="Sewer entrance beneath The Marketplace." }),
    (Make-Node $bSignet.byId "valve_hideout" 183 "lever"       "Pneumatic Valve #1"         @{ interact_Sec=3.0; unlocks=@("door_pneumatic"); detail="Valve controlling pneumatic hideout door (~3s turn)." }),
    (Make-Node $bSignet.byId "door_pneumatic" 185 "door"       "Pneumatic Hideout Gate"     @{ door_Kind="lever"; edge_Block=@(184,185); requires=@("valve_hideout"); interact_Sec=0.0; detail="Heavy pneumatic sewer gate opened by Pneumatic Valve #1." }),
    (Make-Node $bSignet.byId "trap_sonic_1"  186 "trap"        "Sonic Trap (North Wall Box)" @{ interact_Sec=3.0; disarm_Optional=$true; detail="Sonic trap past pneumatic door; panel on north wall (~3s disable)." }),
    (Make-Node $bSignet.byId "col_rubble"    186 "collectable" "Rubble Pile (Pneumatic)"    @{ du=-14; dv=10; node_Type="Rubble"; interact_Sec=0.2; detail="Collectable rubble past pneumatic door (0.2s pickup)." }),
    (Make-Node $bSignet.byId "door_rune"     157 "door"        "Wisdom Rune Door (DC 16)"   @{ door_Kind="rune"; edge_Block=@(156,157); rune_Stat="Wisdom"; rune_DC=16; interact_Sec=3.0; detail="Requires DC 16 Wisdom (~3s). Guards Mephit Optional (+25% XP), Chest & Cabinet!" }),
    (Make-Node $bSignet.byId "opt_mephit"    157 "optional"    "Slay Sizzle/Sleet/Whirlwind (+25%)" @{ du=-14; dv=14; requires=@("door_rune"); opt_Pct=0.25; opt_Match="Sizzle"; combat_Sec=20.0; unlocks=@("chest_mephit"); detail="Rare named Mephit behind DC 16 Wisdom rune door (+25% XP & chest)." }),
    (Make-Node $bSignet.byId "chest_mephit"  157 "chest"       "Rune Room Mephit Chest"     @{ du=14; dv=14; requires=@("opt_mephit"); interact_Sec=3.0; chest_Share=0.18; detail="Optional chest behind Wisdom Rune door (~3s loot)." }),
    (Make-Node $bSignet.byId "col_cab_rune"  155 "collectable" "Cabinet (Rune Wing)"        @{ node_Type="Cabinet"; interact_Sec=0.2; detail="Collectable cabinet along east wall (0.2s pickup)." }),
    (Make-Node $bSignet.byId "col_cab_west"  182 "collectable" "Cabinet (West Valve)"       @{ node_Type="Cabinet"; interact_Sec=0.2; detail="Collectable cabinet along south wall near west valve (0.2s pickup)." }),
    (Make-Node $bSignet.byId "door_water_lock" 193 "door"      "Locked Hideout Water Door"  @{ door_Kind="locked_key"; edge_Block=@(188,193); can_Open_Lock=$true; lock_DC=18; requires=@("key_quickfoot"); interact_Sec=3.0; detail="Locked door into Water Room — Open Lock DC 18 (~3s) OR Quickfoot Key." }),
    (Make-Node $bSignet.byId "key_quickfoot" 196 "key"         "Quickfoot Hideout Key"      @{ interact_Sec=0.2; combat_Sec=12.0; unlocks=@("door_water_lock"); detail="Key dropped in West Hideout quarters (~0.2s pickup; skipped with Open Lock)." }),
    (Make-Node $bSignet.byId "opt_warforged" 147 "optional"    "Slay Warforged Mercenaries (+25%)" @{ opt_Pct=0.25; opt_Match="Warforged"; combat_Sec=22.0; unlocks=@("chest_wf"); detail="Up stairs/bridges in multi-story Water Room (+25% XP + chest)." }),
    (Make-Node $bSignet.byId "chest_wf"      146 "chest"       "Warforged Mercenary Chest"  @{ requires=@("opt_warforged"); interact_Sec=3.0; chest_Share=0.20; detail="Optional chest on Water Room upper platform (~3s loot)." }),
    (Make-Node $bSignet.byId "opt_duskspur"  108 "optional"    "Slay Duskspur (+15% XP)"    @{ opt_Pct=0.15; opt_Match="Duskspur"; combat_Sec=16.0; unlocks=@("chest_dusk"); detail="Named Scorpion in lower Water Room (+15% XP)." }),
    (Make-Node $bSignet.byId "chest_dusk"    103 "chest"       "Duskspur's Lower Chest"     @{ requires=@("opt_duskspur"); interact_Sec=3.0; chest_Share=0.14; detail="Optional chest in lower Water Room (~3s loot)." }),
    (Make-Node $bSignet.byId "col_moss"       82 "collectable" "Sewer Moss (Lower Water)"   @{ node_Type="Moss"; interact_Sec=0.2; detail="Collectable Moss at bottom of 10m iron ladder (0.2s pickup)." }),
    (Make-Node $bSignet.byId "trap_acid_1"   197 "trap"        "Acid Trap #1 + Valve/Panel" @{ interact_Sec=3.0; disarm_Optional=$true; detail="First acid trap in western corridor (~3s disable)." }),
    (Make-Node $bSignet.byId "opt_scourge"   194 "optional"    "Slay Scourge (+10% XP)"     @{ opt_Pct=0.10; opt_Match="Scourge"; combat_Sec=14.0; unlocks=@("chest_scourge"); detail="Named Glass Spider past 2nd acid trap (+10% XP + chest)." }),
    (Make-Node $bSignet.byId "chest_scourge"   3 "chest"       "Scourge's Alcove Chest"     @{ requires=@("opt_scourge"); interact_Sec=3.0; chest_Share=0.14; detail="Optional chest east of Scourge's junction (~3s loot)." }),
    (Make-Node $bSignet.byId "door_ironclaw" 200 "door"        "Locked Ironclaw Door"       @{ door_Kind="locked_key"; edge_Block=@(6,200); can_Open_Lock=$true; lock_DC=19; requires=@("enc_quinn"); interact_Sec=3.0; detail="Locked door past Quinn — Open Lock (~3s) or clear ambush." }),
    (Make-Node $bSignet.byId "enc_quinn"       5 "encounter"   "Quinn the Quickfoot Ambush" @{ combat_Sec=16.0; unlocks=@("door_ironclaw"); detail="Quinn spawns with 4 guard dogs; clearing ambush unlocks passage." }),
    (Make-Node $bSignet.byId "opt_ironclaw"  159 "optional"    "Slay Ironclaw (+10% XP)"    @{ opt_Pct=0.10; opt_Match="Ironclaw"; combat_Sec=16.0; unlocks=@("chest_ironclaw"); detail="Named Iron Defender in western chamber (+10% XP + chest)." }),
    (Make-Node $bSignet.byId "chest_ironclaw" 159 "chest"      "Ironclaw's Chest"           @{ du=-14; dv=-12; requires=@("opt_ironclaw"); interact_Sec=3.0; chest_Share=0.14; detail="Optional chest guarded by Ironclaw (~3s loot)." }),
    (Make-Node $bSignet.byId "obj_gang"      206 "objective"   "Shatter Quickfoot Gang (45)" @{ combat_Sec=42.0; order=1; detail="Main Objective: Defeat 45 Quickfoot Gang members across the hideout." }),
    (Make-Node $bSignet.byId "opt_grudge"    164 "optional"    "Slay Grudge (+20% XP)"      @{ opt_Pct=0.20; opt_Match="Grudge"; combat_Sec=18.0; unlocks=@("chest_grudge"); detail="Named Brown Spider in large NW vault chamber (+20% XP + chest)." }),
    (Make-Node $bSignet.byId "chest_grudge"  165 "chest"       "Grudge's Vault Chest"       @{ requires=@("opt_grudge"); interact_Sec=3.0; chest_Share=0.20; detail="End/Optional chest in NW room (~3s loot)." }),
    (Make-Node $bSignet.byId "col_pack_nw"   167 "collectable" "Adventurer's Pack (NW)"     @{ node_Type="Adventurer's Pack"; interact_Sec=0.2; detail="Collectable Adventurer's Pack in large NW chamber (0.2s pickup)." }),
    (Make-Node $bSignet.byId "obj_signet"    170 "objective"   "Retrieve Signet Brooch"     @{ interact_Sec=1.5; combat_Sec=14.0; order=2; detail="Main Objective: Recover Grinwhite's Ruined Signet Brooch in NW leader chamber!" })
)
$payload["The Swiped Signet"] = [ordered]@{
    id="the_swiped_signet"; quest_Name="The Swiped Signet"; area_Name="Quickfoot Hideout";
    parent_Hub="Marketplace"; level=3; curated=$true; block_Did="0x8021B902"; map_Did="0x41009FAE";
    image=$bSignet.image; width=$bSignet.baked.Width; height=$bSignet.baked.Height; scale=[Math]::Round($bSignet.baked.OutScale, 4);
    z_Min=$bSignet.baked.MinZ; z_Max=$bSignet.baked.MaxZ;
    floors=@(
        [ordered]@{ id="upper"; label="Upper Walkways (-274 to -295m)"; z_Min=-298; z_Max=-270 },
        [ordered]@{ id="mid";   label="Hideout & Bridges (-300 to -315m)"; z_Min=-318; z_Max=-298 },
        [ordered]@{ id="lower"; label="Flooded Depths (-320 to -335m)"; z_Min=-340; z_Max=-318 }
    );
    dat_Stats=[ordered]@{ cells=$bSignet.cells.Count; static_Doors=$bSignet.baked.StaticDoorCount; secret_Doors=$bSignet.baked.StaticSecretCount; ladders=$bSignet.baked.StaticLadderCount; water_Volumes=$bSignet.baked.StaticWaterCount; script_Links=$bSignet.baked.ScriptLinkCount };
    cells=$bSignet.cells; nodes=$signetNodes; quest_Optionals=(Build-QuestOptionalsList "The Swiped Signet" $signetNodes)
}

# 3. Clan Gnashtooth (multi-kill Spider Nest moved to In-Quest Optional Menu!)
$gnashNodes = @(
    (Make-Node $bGnash.byId "start"          107 "entrance"    "Clan Gnashtooth Entrance"     @{ detail="North sewer entrance inside The Waterworks." }),
    (Make-Node $bGnash.byId "trap_acid_1"      5 "trap"        "First Gate Acid Trap"         @{ interact_Sec=3.0; disarm_Optional=$true; detail="Single-shot acid trap on first gate (~3s disable)." }),
    (Make-Node $bGnash.byId "trap_fire_4way" 112 "trap"        "4-Way Intersection Fire Trap" @{ interact_Sec=3.0; disarm_Optional=$true; detail="Single-shot fire jet at 4-way junction (~3s disable)." }),
    (Make-Node $bGnash.byId "key_guardroom"   82 "key"         "Gnashtooth Guardroom Key"     @{ interact_Sec=0.2; combat_Sec=12.0; unlocks=@("door_guardroom"); detail="Mandatory key (~0.2s pickup). Bypassable with Open Lock!" }),
    (Make-Node $bGnash.byId "col_cab_se"      81 "collectable" "Cabinet (Sleeping Kobolds)"   @{ node_Type="Cabinet"; interact_Sec=0.2; detail="Collectable cabinet in SE sleeping-kobold barracks (0.2s pickup)." }),
    (Make-Node $bGnash.byId "opt_spite"       15 "optional"    "Slay Black Widow Spite (+15%)" @{ opt_Pct=0.15; opt_Match="Spite"; combat_Sec=14.0; unlocks=@("chest_spite"); detail="Rare named Black Widow in East spider room (+15% XP)." }),
    (Make-Node $bGnash.byId "chest_spite"     15 "chest"       "Spite's Optional Chest"       @{ du=14; dv=-12; requires=@("opt_spite"); interact_Sec=3.0; chest_Share=0.14; detail="Optional chest if Spite spawns (~3s loot)." }),
    (Make-Node $bGnash.byId "col_rubble_e"    14 "collectable" "Rubble (East Spider Room)"    @{ node_Type="Rubble"; interact_Sec=0.2; detail="Collectable rubble in East spider chamber (0.2s pickup)." }),
    (Make-Node $bGnash.byId "shrine_rest"     18 "shrine"      "Rest Shrine (Firepit)"        @{ interact_Sec=10.0; detail="Only Rest Shrine in Clan Gnashtooth (exact .dat firepit at cell 18)." }),
    (Make-Node $bGnash.byId "lever_lm_1"      31 "lever"       "LeverMaster Valve #1"         @{ interact_Sec=3.0; unlocks=@("gate_levermaster"); detail="First lever of 2-lever LeverMaster pair (~3s pull)." }),
    (Make-Node $bGnash.byId "lever_lm_2"     115 "lever"       "LeverMaster Valve #2"         @{ interact_Sec=3.0; unlocks=@("gate_levermaster"); detail="Second lever of 2-lever LeverMaster pair (~3s pull); opens west gate." }),
    (Make-Node $bGnash.byId "gate_levermaster" 111 "door"      "West Guardroom Gate"          @{ door_Kind="multi_lever"; edge_Block=@(119,111); requires=@("lever_lm_1","lever_lm_2"); interact_Sec=0.0; detail="Gate wired to shared_logic_levermaster." }),
    (Make-Node $bGnash.byId "door_guardroom"  33 "door"        "Locked Guardroom Door"        @{ door_Kind="locked_key"; edge_Block=@(111,33); requires=@("key_guardroom"); can_Open_Lock=$true; lock_DC=18; interact_Sec=3.0; detail="Opened by Guardroom Key OR Open Lock (~3s)." }),
    (Make-Node $bGnash.byId "key_eechik"      72 "key"         "Chief Eechik's Key"           @{ interact_Sec=0.2; combat_Sec=14.0; unlocks=@("door_eechik"); detail="Main Objective key in West Guardroom (~0.2s pickup). Bypassable with Open Lock!" }),
    (Make-Node $bGnash.byId "opt_graskitch"   49 "optional"    "Slay Head Guard Graskitch (+10%)" @{ opt_Pct=0.10; opt_Match="Graskitch"; combat_Sec=14.0; unlocks=@("chest_graskitch"); detail="Rare named Kobold Guard in Guardroom (+10% XP + chest)." }),
    (Make-Node $bGnash.byId "chest_graskitch" 50 "chest"       "Graskitch's Chest"            @{ requires=@("opt_graskitch"); interact_Sec=3.0; chest_Share=0.14; detail="Optional chest in Guardroom alcove (~3s loot)." }),
    (Make-Node $bGnash.byId "col_mush_w"      55 "collectable" "Mushroom (Guardroom)"         @{ node_Type="Mushroom"; interact_Sec=0.2; detail="Collectable mushroom in northern Guardroom alcove (0.2s pickup)." }),
    (Make-Node $bGnash.byId "opt_karnatch"    67 "optional"    "Slay Witch Doctor Karnatch (+15%)" @{ opt_Pct=0.15; opt_Match="Karnatch"; combat_Sec=18.0; unlocks=@("chest_karnatch"); detail="Named Kobold Witch Doctor in Water & Pillars room (+15% XP + chest)." }),
    (Make-Node $bGnash.byId "trap_acid_lad"   78 "trap"        "Water Pillar Ladder Acid Trap" @{ interact_Sec=3.0; disarm_Optional=$true; detail="Acid trap on 10m/15m ladder (~3s disable)." }),
    (Make-Node $bGnash.byId "chest_water"     75 "chest"       "Water & Pillars Chest"        @{ interact_Sec=3.0; chest_Share=0.16; detail="Standard chest up the ladder in Water & Pillars room (~3s loot)." }),
    (Make-Node $bGnash.byId "chest_karnatch"  63 "chest"       "Karnatch's Optional Chest"    @{ requires=@("opt_karnatch"); interact_Sec=3.0; chest_Share=0.12; detail="Optional chest in Water & Pillars room (~3s loot)." }),
    (Make-Node $bGnash.byId "col_mush_wat"    62 "collectable" "Mushroom (Water & Pillars)"   @{ node_Type="Mushroom"; interact_Sec=0.2; detail="Collectable mushroom on floor of Water & Pillars room (0.2s pickup)." }),
    (Make-Node $bGnash.byId "door_eechik"    109 "door"        "Locked Chief's Passage Door"  @{ door_Kind="locked_key"; edge_Block=@(19,109); requires=@("key_eechik"); can_Open_Lock=$true; lock_DC=19; interact_Sec=3.0; detail="Opened by Chief Eechik's Key OR Open Lock (~3s)." }),
    (Make-Node $bGnash.byId "obj_eechik"      26 "objective"   "Interrogate Chief Eechik"     @{ interact_Sec=3.0; combat_Sec=18.0; order=1; unlocks=@("crest_gem"); detail="Main Objective: Interrogate Chief Eechik (drops Spider-Gate Gem!)." }),
    (Make-Node $bGnash.byId "crest_gem"       27 "crest"       "Kobold Gate Gem (Crest)"      @{ interact_Sec=0.2; requires=@("obj_eechik"); unlocks=@("socket_spider"); detail="Gem/Crest picked up near Chief Eechik (~0.2s pickup)." }),
    (Make-Node $bGnash.byId "trap_fire_tr"   108 "trap"        "Treasure Room Fire Trap"      @{ interact_Sec=3.0; disarm_Optional=$true; detail="Fire trap protecting Chief Eechik's north vault (~3s disable)." }),
    (Make-Node $bGnash.byId "chest_eechik"    79 "chest"       "Chief Eechik's Treasure Chest" @{ interact_Sec=3.0; chest_Share=0.18; detail="Guaranteed Treasure Chest north of Chief Eechik (~3s loot)." }),
    (Make-Node $bGnash.byId "socket_spider"  120 "crest_socket" "Spider Gate Gem Socket"      @{ interact_Sec=0.2; requires=@("crest_gem"); unlocks=@("door_spider_gem"); detail="Socket the Kobold Gate Gem (~0.2s instant socket)!" }),
    (Make-Node $bGnash.byId "door_spider_gem" 89 "door"        "Gem-Locked Spider Gate"       @{ door_Kind="crest_socket"; edge_Block=@(120,89); requires=@("socket_spider"); interact_Sec=0.0; detail="Portcullis unlocked by socketing the Gem." }),
    (Make-Node $bGnash.byId "opt_misery"      96 "optional"    "Slay Black Widow Misery (+15%)" @{ opt_Pct=0.15; opt_Match="Misery"; combat_Sec=15.0; unlocks=@("chest_misery"); detail="Rare named Black Widow in NW Spider Room (+15% XP + chest)." }),
    (Make-Node $bGnash.byId "chest_spider"    99 "chest"       "Spider Room Chest"            @{ interact_Sec=3.0; chest_Share=0.14; detail="Guaranteed chest in NW Big Spider Room (~3s loot)." }),
    (Make-Node $bGnash.byId "chest_misery"    96 "chest"       "Misery's Optional Chest"      @{ du=-14; dv=-12; requires=@("opt_misery"); interact_Sec=3.0; chest_Share=0.12; detail="Optional chest if Misery spawns (~3s loot)." }),
    (Make-Node $bGnash.byId "col_cab_spid"    98 "collectable" "Cabinet (Big Spider Room)"    @{ node_Type="Cabinet"; interact_Sec=0.2; detail="Collectable cabinet inside NW Big Spider Room (0.2s pickup)." }),
    (Make-Node $bGnash.byId "obj_prison"      95 "objective"   "Find Prison Entrance (Arlos)" @{ interact_Sec=1.5; order=2; detail="Main Objective: Reach Clan Gnashtooth Prison gate (leads directly into Rescuing Arlos!)." })
)
$payload["The Kobolds' Den: Clan Gnashtooth"] = [ordered]@{
    id="clan_gnashtooth"; quest_Name="The Kobolds' Den: Clan Gnashtooth"; area_Name="Clan Gnashtooth Lair";
    parent_Hub="Harbor"; level=3; curated=$true; block_Did="0x80214002"; map_Did="0x41009F9A";
    image=$bGnash.image; width=$bGnash.baked.Width; height=$bGnash.baked.Height; scale=[Math]::Round($bGnash.baked.OutScale, 4);
    z_Min=$bGnash.baked.MinZ; z_Max=$bGnash.baked.MaxZ;
    floors=@(
        [ordered]@{ id="upper"; label="Upper Rafters & Alcoves (-85 to -95m)"; z_Min=-96; z_Max=-80 },
        [ordered]@{ id="mid";   label="Main Sewer Corridors (-100m)"; z_Min=-103; z_Max=-96 },
        [ordered]@{ id="lower"; label="Water & Spider Depths (-105 to -110m)"; z_Min=-115; z_Max=-103 }
    );
    dat_Stats=[ordered]@{ cells=$bGnash.cells.Count; static_Doors=$bGnash.baked.StaticDoorCount; secret_Doors=$bGnash.baked.StaticSecretCount; ladders=$bGnash.baked.StaticLadderCount; water_Volumes=$bGnash.baked.StaticWaterCount; script_Links=$bGnash.baked.ScriptLinkCount };
    cells=$bGnash.cells; nodes=$gnashNodes; quest_Optionals=(Build-QuestOptionalsList "The Kobolds' Den: Clan Gnashtooth" $gnashNodes)
}

# 4. Taming the Flames (multi-kill Fire/Mephit/Earth optionals moved cleanly to In-Quest Optional Menu — NO fake spatial pins!)
$flamesNodes = @(
    (Make-Node $bFlames.byId "start"         67 "entrance"    "Scorched Caverns Entrance"    @{ detail="Volcanic cave entrance in House Kundarak." }),
    (Make-Node $bFlames.byId "col_pack"      48 "collectable" "Adventurer's Pack (Central)"  @{ node_Type="Adventurer's Pack"; interact_Sec=0.2; detail="Collectable Adventurer's Pack in Central Chamber (0.2s pickup)." }),
    (Make-Node $bFlames.byId "lever_east"    43 "lever"       "Rock-Ledge Lever (East Gate)" @{ interact_Sec=3.0; unlocks=@("door_east"); detail="Lever perched on elevated rock ledge above East portal (~3s pull)." }),
    (Make-Node $bFlames.byId "door_east"     33 "door"        "East Cavern Portal Gate"      @{ door_Kind="lever"; edge_Block=@(34,33); requires=@("lever_east"); interact_Sec=0.0; detail="Heavy cavern barrier opened by Central rock-ledge lever." }),
    (Make-Node $bFlames.byId "enc_sw"       125 "encounter"   "SW Corner Ambush"             @{ combat_Sec=22.0; detail="Heavy ambush upon opening SW cavern door; Earth & Fire Elementals." }),
    (Make-Node $bFlames.byId "key_jeweled"   86 "key"         "Jeweled Key (Fire Chest)"     @{ interact_Sec=3.0; combat_Sec=18.0; unlocks=@("door_north","door_n_chest"); detail="Key inside deep volcanic pit chest (3s chest loot). Required for North Gate & Locked Chest!" }),
    (Make-Node $bFlames.byId "door_north"    71 "door"        "Key-Locked North Cavern Door" @{ door_Kind="locked_key"; edge_Block=@(70,71); requires=@("key_jeweled"); can_Open_Lock=$false; interact_Sec=3.0; detail="Requires Jeweled Key (~3s; CANNOT be picked with Open Lock!)." }),
    (Make-Node $bFlames.byId "enc_ring"     110 "encounter"   "Elemental Barrier Guardians"  @{ combat_Sec=24.0; unlocks=@("door_fulvio"); detail="Large Earth Elementals & Mephits guarding Master Fulvio's barrier." }),
    (Make-Node $bFlames.byId "door_fulvio"  133 "door"        "Monster-Locked Prison Barrier" @{ door_Kind="encounter"; edge_Block=@(133,135); requires=@("enc_ring"); interact_Sec=0.0; detail="Elemental barrier drops once guardian Elementals & Mephits fall." }),
    (Make-Node $bFlames.byId "obj_fulvio_1" 135 "objective"   "Speak to Master Fulvio"       @{ interact_Sec=3.0; order=1; detail="Main Objective: Locate Master Fulvio trapped in northern prison." }),
    (Make-Node $bFlames.byId "shrine_rest"  135 "shrine"      "North Rest Shrine"            @{ du=16; dv=10; interact_Sec=10.0; detail="Only Rest Shrine in Taming the Flames (inside Master Fulvio's prison)." }),
    (Make-Node $bFlames.byId "door_n_chest" 116 "door"        "Key-Only Vault Door"          @{ door_Kind="locked_key"; edge_Block=@(133,116); requires=@("key_jeweled"); can_Open_Lock=$false; interact_Sec=3.0; detail="Locked door opposite north shrine — Jeweled Key ONLY." }),
    (Make-Node $bFlames.byId "chest_north"   75 "chest"       "Northern Locked Chest"        @{ interact_Sec=3.0; can_Open_Lock=$true; lock_DC=15; chest_Share=0.45; detail="Locked chest behind key-only north door (~3s loot)." }),
    (Make-Node $bFlames.byId "shrine_rez"    28 "shrine"      "SE Resurrection Shrine"       @{ interact_Sec=4.0; detail="Resurrection shrine right outside Madman's Lair." }),
    (Make-Node $bFlames.byId "obj_madman"     5 "objective"   "Slay the Madman & Take Scroll" @{ interact_Sec=0.5; combat_Sec=28.0; order=2; unlocks=@("chest_madman"); detail="Main Objective: Defeat the Madman & loot Scroll of Planar Binding." }),
    (Make-Node $bFlames.byId "chest_madman"   4 "chest"       "Madman's Boss Chest"          @{ requires=@("obj_madman"); interact_Sec=3.0; chest_Share=0.55; detail="End Boss Chest dropped by the Madman (~3s loot)." }),
    (Make-Node $bFlames.byId "obj_army"     112 "objective"   "Slay Madman's Elemental Army" @{ combat_Sec=35.0; order=3; detail="Main Objective: Slay Large Elementals in the northern ring." })
)
$payload["Taming the Flames"] = [ordered]@{
    id="taming_the_flames"; quest_Name="Taming the Flames"; area_Name="The Scorched Caverns";
    parent_Hub="House Kundarak"; level=6; curated=$true; block_Did="0x80210808"; map_Did="0x41009F96";
    image=$bFlames.image; width=$bFlames.baked.Width; height=$bFlames.baked.Height; scale=[Math]::Round($bFlames.baked.OutScale, 4);
    z_Min=$bFlames.baked.MinZ; z_Max=$bFlames.baked.MaxZ;
    floors=@(
        [ordered]@{ id="upper"; label="Upper Rim & Ledges (-180 to -190m)"; z_Min=-192; z_Max=-175 },
        [ordered]@{ id="mid";   label="Northern Ring & Cavern (-195 to -200m)"; z_Min=-203; z_Max=-192 },
        [ordered]@{ id="lower"; label="Deep Lava Pits (-205 to -210m)"; z_Min=-215; z_Max=-203 }
    );
    dat_Stats=[ordered]@{ cells=$bFlames.cells.Count; static_Doors=$bFlames.baked.StaticDoorCount; secret_Doors=$bFlames.baked.StaticSecretCount; ladders=$bFlames.baked.StaticLadderCount; water_Volumes=$bFlames.baked.StaticWaterCount; script_Links=$bFlames.baked.ScriptLinkCount };
    cells=$bFlames.cells; nodes=$flamesNodes; quest_Optionals=(Build-QuestOptionalsList "Taming the Flames" $flamesNodes)
}

# 5. THE PIT (House Deneith L7) — 756 3D EnvCells + 5 Vertical Strata + Dedicated Multi-Layer Vertical Schematic!
# Pick representative valid cells in each verified Z stratum of 0x80215802
function Find-PitCell($byId, [double]$zMin, [double]$zMax, [double]$wantX, [double]$wantY) {
    $best = -1; $bestD = 1e18
    foreach ($k in $byId.Keys) {
        $c = $byId[$k]
        if ([double]$c.z -lt $zMin -or [double]$c.z -gt $zMax) { continue }
        $d = ([double]$c.x - $wantX)*([double]$c.x - $wantX) + ([double]$c.y - $wantY)*([double]$c.y - $wantY)
        if ($d -lt $bestD) { $bestD = $d; $best = $k }
    }
    if ($best -lt 0) { return ($byId.Keys | Select-Object -First 1) }
    return $best
}
$pitStart    = Find-PitCell $bPit.byId -190 -150 50 -50
$pitSec      = Find-PitCell $bPit.byId -215 -190 40 -60
$pitF1       = Find-PitCell $bPit.byId -225 -200 180 20
$pitF2       = Find-PitCell $bPit.byId -250 -220 -40 -140
$pitF3       = Find-PitCell $bPit.byId -270 -245 210 -150
$pitBreaker  = Find-PitCell $bPit.byId -285 -260 40 40
$pitShrine   = Find-PitCell $bPit.byId -215 -195 10 -40
$pitAvatar   = Find-PitCell $bPit.byId -350 -315 70 -50

$pitNodes = @(
    (Make-Node $bPit.byId "start"         $pitStart   "entrance"  "Pit Entry & Top Main Shaft"     @{ detail="Top of the 190m vertical Main Shaft (Z=-155m). Feather Fall recommended!" }),
    (Make-Node $bPit.byId "obj_sec"       $pitSec     "objective" "Security Center Control Room"   @{ interact_Sec=3.0; combat_Sec=18.0; order=1; detail="Flip color-coded wall runes (Blue=F1, Yellow=F2, Red=F3, Green=Main Breaker) to unlock each furnace!" }),
    (Make-Node $bPit.byId "shrine_sec"    $pitShrine  "shrine"    "Security Center Rest Shrine"    @{ interact_Sec=10.0; detail="Central Rest Shrine near Security Center hub." }),
    (Make-Node $bPit.byId "obj_furnace_1" $pitF1      "objective" "Furnace Room 1 (North Steam)"   @{ interact_Sec=6.0; combat_Sec=35.0; order=2; detail="Activate Valve 1->2->3 to vent steam jets & power up Furnace 1!" }),
    (Make-Node $bPit.byId "obj_furnace_2" $pitF2      "objective" "Furnace Room 2 (East Pipes)"    @{ interact_Sec=6.0; combat_Sec=40.0; order=3; detail="Navigate pipe ledges & ooze pipes to flip Furnace 2 valves (return to Security Center)." }),
    (Make-Node $bPit.byId "obj_furnace_3" $pitF3      "objective" "Furnace Room 3 (South Jets)"    @{ interact_Sec=9.0; combat_Sec=45.0; order=4; detail="Ride timed steam-jet pipes upward; flip top valves to complete Furnace 3." }),
    (Make-Node $bPit.byId "obj_breaker"   $pitBreaker "objective" "Main Breaker Room & Final Valve" @{ interact_Sec=9.0; combat_Sec=42.0; order=5; unlocks=@("chest_pit_end"); detail="Solve the 4-breaker switch sequence & turn final valve to restore Stormreach power!" }),
    (Make-Node $bPit.byId "chest_pit_end" $pitBreaker "chest"     "Main Breaker End Chest"         @{ du=14; dv=-12; requires=@("obj_breaker"); interact_Sec=3.0; chest_Share=0.6; detail="End chest unlocked after completing the Main Breaker sequence (~3s loot)." }),
    (Make-Node $bPit.byId "opt_juiblex"   $pitAvatar  "optional"  "Avatar of Juiblex (Bottom Pit)" @{ opt_Pct=0.35; opt_Match="Juiblex"; combat_Sec=30.0; unlocks=@("chest_juiblex"); detail="Optional Ooze Boss at the very bottom of the 190m Main Shaft (Z=-345m) + bonus chest!" }),
    (Make-Node $bPit.byId "chest_juiblex" $pitAvatar  "chest"     "Avatar of Juiblex Chest"        @{ du=14; dv=10; requires=@("opt_juiblex"); interact_Sec=3.0; chest_Share=0.4; detail="Optional chest at the bottom of the Main Shaft (~3s loot)." })
)
$payload["The Pit"] = [ordered]@{
    id="the_pit"; quest_Name="The Pit"; area_Name="The Pit (Vertical Geothermal Shaft)";
    parent_Hub="House Deneith"; level=7; curated=$true; schematic_Mode="pit_vertical";
    block_Did="0x80215802"; map_Did="0x4100A0AD";
    image=$bPit.image; width=$bPit.baked.Width; height=$bPit.baked.Height; scale=[Math]::Round($bPit.baked.OutScale, 4);
    z_Min=$bPit.baked.MinZ; z_Max=$bPit.baked.MaxZ;
    floors=@(
        [ordered]@{ id="L1_top";     label="L1: Entry & Security Hub (-155 to -198m)"; z_Min=-198; z_Max=-150 },
        [ordered]@{ id="L2_furn1";   label="L2: Upper Tier / Furnace 1 (-200 to -228m)"; z_Min=-228; z_Max=-198 },
        [ordered]@{ id="L3_furn2";   label="L3: Mid Tier / Furnace 2 & 3 (-230 to -258m)"; z_Min=-258; z_Max=-228 },
        [ordered]@{ id="L4_breaker"; label="L4: Lower Furnace & Breaker (-260 to -290m)"; z_Min=-290; z_Max=-258 },
        [ordered]@{ id="L5_abyss";   label="L5: Bottom Main Shaft / Juiblex (-295 to -345m)"; z_Min=-350; z_Max=-290 }
    );
    dat_Stats=[ordered]@{ cells=$bPit.cells.Count; static_Doors=$bPit.baked.StaticDoorCount; secret_Doors=$bPit.baked.StaticSecretCount; ladders=$bPit.baked.StaticLadderCount; water_Volumes=$bPit.baked.StaticWaterCount; script_Links=$bPit.baked.ScriptLinkCount };
    # Keep Pit cell payload lean (skip isolated non-connected fragments if huge)
    cells=$bPit.cells; nodes=$pitNodes; quest_Optionals=(Build-QuestOptionalsList "The Pit" $pitNodes)
}

# ==============================================================================
# 6-32. AUTO-BAKED 3D EARLY HEROIC QUESTS (Korthos, Harbor, Marketplace, Houses!)
# Exact .dat 0x78 map calibrations + 3D EnvCell multi-floor NavGraphs + auto Spine/Shrines/Secrets + live Optionals!
# ==============================================================================
$autoSpecs = @(
    @{ id="the_grotto";          q="The Grotto";                             a="The Grotto";                 hub="Korthos";        lvl=1; did="8021A4E3"; map="41029388"; bx=164; by=227; ox=1119; oy=1035; sc=1.5 },
    @{ id="heytons_rest";        q="Heyton's Rest";                          a="Heyton Family Crypt";        hub="Korthos";        lvl=1; did="80211008"; map="41009FAD"; bx=16;  by=8;   ox=507;  oy=490;  sc=1.5 },
    @{ id="storehouse_secret";   q="The Storehouse's Secret";                a="Village Storehouse";         hub="Korthos";        lvl=1; did="80210E08"; map="41009FAC"; bx=14;  by=8;   ox=509;  oy=362;  sc=1.5 },
    @{ id="miserys_peak";        q="Misery's Peak";                          a="Misery's Peak";              hub="Korthos";        lvl=2; did="8021ED08"; map="41029387"; bx=237; by=8;   ox=960;  oy=1529; sc=1.5 },
    @{ id="smugglers_warehouse"; q="The Smuggler's Warehouse";               a="Smuggler's Warehouse";       hub="Harbor";         lvl=2; did="80213202"; map="41009FA7"; bx=50;  by=2;   ox=635;  oy=293;  sc=1.5 },
    @{ id="butchers_path";       q="Walk the Butcher's Path";                a="The Butcher's Path";         hub="Harbor";         lvl=2; did="80214A02"; map="41009FA4"; bx=74;  by=2;   ox=1232; oy=1040; sc=1.5 },
    @{ id="millers_debt";        q="The Miller's Debt";                      a="Miller Tarrigan's House";    hub="Harbor";         lvl=2; did="8021C202"; map="41009FB6"; bx=194; by=2;   ox=1503; oy=468;  sc=1.5 },
    @{ id="kobolds_ringleader";  q="The Kobold's New Ringleader";            a="The Kobolds' Blockade";      hub="Harbor";         lvl=2; did="80213602"; map="41009FCA"; bx=54;  by=2;   ox=889;  oy=510;  sc=1.5 },
    @{ id="rescuing_arlos";      q="The Kobolds' Den: Rescuing Arlos";       a="Clan Gnashtooth Prison";     hub="Harbor";         lvl=3; did="80214402"; map="41009F9B"; bx=68;  by=2;   ox=462;  oy=238;  sc=1.5 },
    @{ id="where_theres_smoke";  q="Where There's Smoke...";                 a="Bonebite Hideout";           hub="Harbor";         lvl=3; did="80212002"; map="41009FBB"; bx=32;  by=2;   ox=512;  oy=201;  sc=1.5 },
    @{ id="sunken_sewer";        q="The Sunken Sewer";                       a="The Sunken Sewer";           hub="Marketplace";    lvl=3; did="80212202"; map="41009FC2"; bx=34;  by=2;   ox=536;  oy=-19;  sc=1.5 },
    @{ id="redfang_unruled";     q="Redfang the Unruled";                    a="Redfang's Nesting Grounds";  hub="Marketplace";    lvl=3; did="80210402"; map="41009FA9"; bx=4;   by=2;   ox=577;  oy=368;  sc=1.5 },
    @{ id="crypt_dryden";        q="The Crypt of Gerard Dryden";             a="The Catacombs";              hub="Marketplace";    lvl=3; did="80218202"; map="41009FC5"; bx=130; by=2;   ox=512;  oy=384;  sc=3.0 },
    @{ id="the_sanctuary";       q="The Sanctuary";                          a="The Sanctuary";              hub="Marketplace";    lvl=3; did="80217202"; map="41009FC8"; bx=114; by=2;   ox=532;  oy=373;  sc=1.5 },
    @{ id="freshen_the_air";     q="Freshen the Air";                        a="Troglodyte's Clutch";        hub="Marketplace";    lvl=4; did="8021BB02"; map="41009FA3"; bx=187; by=2;   ox=243;  oy=-133; sc=1.5 },
    @{ id="sacred_helm";         q="The Cloven-jaw Scourge: The Caverns of Shaagh"; a="Cloven-Jaw Stronghold"; hub="Marketplace"; lvl=4; did="80215602"; map="41009FCC"; bx=86;  by=2;   ox=942;  oy=1036; sc=1.5 },
    @{ id="halls_shan_to_kor";   q="The Halls of Shan-To-Kor";               a="The Halls of Shan-To-Kor";   hub="Marketplace";    lvl=5; did="80215A02"; map="41009FD8"; bx=90;  by=2;   ox=1187; oy=577;  sc=1.5 },
    @{ id="depths_darkness";     q="The Depths of Darkness";                 a="The Depths of Darkness";     hub="House Deneith";  lvl=4; did="80211808"; map="41009F98"; bx=24;  by=8;   ox=512;  oy=520;  sc=1.5 },
    @{ id="depths_despair";      q="The Depths of Despair";                  a="The Depths of Despair";      hub="House Deneith";  lvl=4; did="80211608"; map="41009F97"; bx=22;  by=8;   ox=377;  oy=485;  sc=1.5 },
    @{ id="depths_discord";      q="The Depths of Discord";                  a="The Depths of Discord";      hub="House Deneith";  lvl=5; did="80211E08"; map="41009F95"; bx=30;  by=8;   ox=445;  oy=543;  sc=1.5 },
    @{ id="depths_doom";         q="The Depths of Doom";                     a="The Depths of Doom";         hub="House Deneith";  lvl=5; did="80211C08"; map="41009FBE"; bx=28;  by=8;   ox=534;  oy=240;  sc=1.5 },
    @{ id="lair_of_summoning";   q="Lair of Summoning";                      a="Lair of Summoning";          hub="House Kundarak"; lvl=5; did="80212208"; map="4100A001"; bx=34;  by=8;   ox=1052; oy=510;  sc=1.5 },
    @{ id="chamber_of_insanity"; q="Chamber of Insanity";                    a="Chamber of Insanity";        hub="House Kundarak"; lvl=5; did="80211A08"; map="41009FA6"; bx=26;  by=8;   ox=441;  oy=289;  sc=1.5 },
    @{ id="forgotten_caverns";   q="Forgotten Caverns";                      a="Forgotten Caverns";          hub="House Kundarak"; lvl=6; did="80212408"; map="41009FBA"; bx=36;  by=8;   ox=512;  oy=507;  sc=1.5 },
    @{ id="ruined_halls";        q="Ruined Halls";                           a="Ruined Halls";               hub="House Kundarak"; lvl=6; did="80212008"; map="4100A000"; bx=32;  by=8;   ox=897;  oy=912;  sc=1.5 },
    @{ id="deleras_tomb";        q="The Mystery of Delera's Tomb";           a="Delera's Tomb";              hub="House Jorasco";  lvl=5; did="80213802"; map="41009FCB"; bx=56;  by=2;   ox=720;  oy=644;  sc=1.5 },
    @{ id="xorian_cipher";       q="The Xorian Cipher";                      a="The Xorian Cipher";          hub="House Jorasco";  lvl=8; did="80214E02"; map="41009FF7"; bx=78;  by=2;   ox=955;  oy=981;  sc=1.5 }
)

foreach ($sp in $autoSpecs) {
    try {
        $bk = Bake-One $sp.id $sp.did $sp.map $sp.bx $sp.by $sp.ox $sp.oy $sp.sc
        $b = $bk.baked
        $nodes = New-Object System.Collections.ArrayList
        if ($b.EntranceCellId -ge 0 -and $bk.byId.ContainsKey($b.EntranceCellId)) {
            [void]$nodes.Add((Make-Node $bk.byId "start" $b.EntranceCellId "entrance" "$($sp.a) Entrance" @{ detail="Detected 3D dungeon entry point." }))
        }
        $ord = 1
        if ($b.MidCellId -ge 0 -and $b.MidCellId -ne $b.EntranceCellId -and $b.MidCellId -ne $b.BossCellId -and $bk.byId.ContainsKey($b.MidCellId)) {
            [void]$nodes.Add((Make-Node $bk.byId "obj_mid" $b.MidCellId "objective" "Mid-Dungeon Objective / Wing" @{ combat_Sec=25.0; order=$ord; detail="Primary mid-dungeon progression hub along the 3D EnvCell spine." }))
            $ord++
        }
        if ($b.BossCellId -ge 0 -and $bk.byId.ContainsKey($b.BossCellId)) {
            [void]$nodes.Add((Make-Node $bk.byId "obj_end" $b.BossCellId "objective" "Final Objective / Boss Chamber" @{ interact_Sec=2.0; combat_Sec=30.0; order=$ord; unlocks=@("chest_end"); detail="Deepest connected chamber in the 3D EnvCell graph (end boss & quest completion)." }))
            [void]$nodes.Add((Make-Node $bk.byId "chest_end" $b.BossCellId "chest" "End Boss Chest" @{ du=14; dv=-10; requires=@("obj_end"); interact_Sec=3.0; chest_Share=1.0; detail="End quest chest (~3s loot)." }))
        }
        $pIdx = 0
        foreach ($dp in $b.DetectedProps) {
            if (-not $bk.byId.ContainsKey($dp.CellId)) { continue }
            $pIdx++
            if ($dp.Kind -eq "shrine") {
                [void]$nodes.Add((Make-Node $bk.byId ("shrine_" + $pIdx) $dp.CellId "shrine" "Rest / Rez Shrine" @{ interact_Sec=10.0; detail="Static shrine entity detected in local .dat cell #$($dp.CellId)." }))
            } elseif ($dp.Kind -eq "secret_door") {
                [void]$nodes.Add((Make-Node $bk.byId ("secret_" + $pIdx) $dp.CellId "door" "Secret Door" @{ door_Kind="secret"; can_Search=$true; search_DC=12; interact_Sec=3.0; detail="Static hidden/secret doorway detected in local .dat cell #$($dp.CellId)." }))
            }
        }
        $payload[$sp.q] = [ordered]@{
            id=$sp.id; quest_Name=$sp.q; area_Name=$sp.a; parent_Hub=$sp.hub; level=$sp.lvl; curated=$false;
            block_Did=("0x" + $sp.did); map_Did=("0x" + $sp.map);
            image=$bk.image; width=$b.Width; height=$b.Height; scale=[Math]::Round($b.OutScale, 4);
            z_Min=$b.MinZ; z_Max=$b.MaxZ;
            floors=(Build-AutoFloors $b.MinZ $b.MaxZ);
            dat_Stats=[ordered]@{ cells=$bk.cells.Count; static_Doors=$b.StaticDoorCount; secret_Doors=$b.StaticSecretCount; ladders=$b.StaticLadderCount; water_Volumes=$b.StaticWaterCount; script_Links=$b.ScriptLinkCount };
            cells=$bk.cells; nodes=@($nodes); quest_Optionals=(Build-QuestOptionalsList $sp.q $nodes)
        }
    } catch {
        Write-Warning ("Skipped $($sp.q): $_")
    }
}

$cellFs.Close(); $surfFs.Close()

$json = ($payload | ConvertTo-Json -Depth 12 -Compress)
$jsOut = "/* Auto-generated by Scripts/build_quest_interior_maps.ps1: 32 3D .dat EnvCell Multi-Floor Quest Interiors & Optionals */`n" +
         "/* Pure abstract room connectivity, 3D coordinates & interactive mechanics metadata - zero proprietary binary assets. */`n" +
         "const DDO_QUEST_INTERIOR_DATA = " + $json + ";`n"
[IO.File]::WriteAllText($jsOutPath, $jsOut, (New-Object System.Text.UTF8Encoding($false)))

$kb = [Math]::Round((Get-Item $jsOutPath).Length / 1024.0, 1)
Write-Host ("Generated JavaScript\quest_Interior_Data.js ({0} KB) across {1} 3D Quest Interiors:" -f $kb, $payload.Count)
foreach ($k in $payload.Keys) {
    $q = $payload[$k]
    Write-Host ("  - {0,-44}: {1,3} cells | {2,2} nodes | {3,2} opts | {4}x{5} | z={6}..{7}m" -f $k, $q.cells.Count, $q.nodes.Count, $q.quest_Optionals.Count, $q.width, $q.height, $q.z_Min, $q.z_Max)
}
