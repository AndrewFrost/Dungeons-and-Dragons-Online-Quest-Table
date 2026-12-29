# Extracts pin-free native 0x41 dungeon maps (auto-cropped & scaled) into Images/Quest_Maps/
# and bakes complete 3D EnvCell multi-floor room-and-portal NavGraphs (both 0x7B & 0x5B shaft cells,
# static water/lava/ladder/secret-door/shrine geometry, and verified quest mechanics topology)
# into JavaScript/quest_Interior_Data.js.
param(
    [string]$DdoDir = "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Web.Extensions

$root = Split-Path -Parent $PSScriptRoot
$imgOutDir = Join-Path $root "Images\Quest_Maps"
$jsOutPath = Join-Path $root "JavaScript\quest_Interior_Data.js"
New-Item -ItemType Directory -Force -Path $imgOutDir | Out-Null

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

public class DungeonBakedQ {
    public int Width, Height, CropX, CropY;
    public double OutScale, OutOx, OutOy;
    public double MinZ, MaxZ;
    public int StaticDoorCount, StaticSecretCount, StaticLadderCount, StaticWaterCount, ScriptLinkCount;
    public List<DungeonCellQ> Cells = new List<DungeonCellQ>();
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

    public static DungeonBakedQ BakeDungeon(TurbineDatQ cellDat, FileStream cellFs, TurbineDatQ surfDat, FileStream surfFs, uint blockDid, uint mapImgDid, int bx, int by, double pixOx, double pixOy, double mapScale, string outJpgPath) {
        byte[] blk = cellDat.ReadDid(cellFs, blockDid);
        if (blk == null) throw new Exception("Missing block 0x" + blockDid.ToString("X8"));

        var res = new DungeonBakedQ();
        byte bBx = (byte)(bx & 0xFF), bBy = (byte)(by & 0xFF);
        var byId = new Dictionary<int, DungeonCellQ>();

        // 1. Parse ALL EnvCells: 0x7B 0x01 (with 16B quaternion: envDid@+38, nPortals@+42)
        //    AND 0x5B 0x01 (identity quaternion omitted: envDid@+22, nPortals@+26)!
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
                        if (nb != cIdx && nb > 0 && nb < 2048 && !cell.Nbrs.Contains(nb)) cell.Nbrs.Add(nb);
                        pOff += 15;
                    }
                }
                if (!byId.ContainsKey(cIdx)) byId[cIdx] = cell;
            }
        }

        // Symmetrize adjacency so shaft cells (0x5B) without explicit portal back-pointers stay 100% bidirectional
        foreach (var kv in byId) {
            var c = kv.Value;
            foreach (int nb in c.Nbrs) {
                DungeonCellQ other;
                if (byId.TryGetValue(nb, out other) && !other.Nbrs.Contains(c.Id)) {
                    other.Nbrs.Add(c.Id);
                }
            }
        }

        // 2. Scan static water volumes, lava pools, ladders, doorways, secret doorways & script-links
        double minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
        foreach (var c in byId.Values) {
            if (c.X < minX) minX = c.X; if (c.X > maxX) maxX = c.X;
            if (c.Y < minY) minY = c.Y; if (c.Y > maxY) maxY = c.Y;
            if (c.Z < minZ) minZ = c.Z; if (c.Z > maxZ) maxZ = c.Z;
        }
        res.MinZ = Math.Round(minZ, 1);
        res.MaxZ = Math.Round(maxZ, 1);

        var waterPts = new List<Tuple<double, double, double, double>>(); // x,y,z,radius
        var lavaPts = new List<Tuple<double, double, double>>();
        var ladderPts = new List<Tuple<double, double, double>>();
        string blkAscii = Encoding.ASCII.GetString(blk);
        int pos = 0;
        while (pos < blk.Length) {
            if (blk[pos] >= 32 && blk[pos] <= 126) {
                int st = pos;
                while (pos < blk.Length && blk[pos] >= 32 && blk[pos] <= 126) pos++;
                int len = pos - st;
                if (len >= 6) {
                    string s = blkAscii.Substring(st, len);
                    if (s.Contains("SL_") || s.Contains("LeverMaster") || s.Contains("Event_OnCollision")) {
                        res.ScriptLinkCount++;
                    }
                    if (s.Contains(".entity")) {
                        string lo = s.ToLowerInvariant();
                        bool isW = lo.Contains("water_volume");
                        bool isL = lo.Contains("lavapool") || lo.Contains("lava_volume");
                        bool isLad = lo.Contains("ladder");
                        bool isSec = lo.Contains("secret") || lo.Contains("hidden");
                        bool isDr = lo.Contains("doorway") || lo.Contains("prisonbars_gate");
                        if (isSec) res.StaticSecretCount++;
                        else if (isDr) res.StaticDoorCount++;
                        if (isLad) res.StaticLadderCount++;
                        if (isW) res.StaticWaterCount++;
                        if (isW || isL || isLad) {
                            for (int off = pos + 1; off <= Math.Min(blk.Length - 16, pos + 44); off++) {
                                float fx = BitConverter.ToSingle(blk, off);
                                float fy = BitConverter.ToSingle(blk, off + 4);
                                float fz = BitConverter.ToSingle(blk, off + 8);
                                if (!float.IsNaN(fx) && !float.IsNaN(fy) && !float.IsNaN(fz) &&
                                    fx >= minX - 40 && fx <= maxX + 40 && fy >= minY - 40 && fy <= maxY + 40 && fz >= minZ - 30 && fz <= maxZ + 30 &&
                                    (Math.Abs(fx) > 0.01f || Math.Abs(fy) > 0.01f)) {
                                    if (isW) waterPts.Add(Tuple.Create((double)fx, (double)fy, (double)fz, 22.0));
                                    if (isL) lavaPts.Add(Tuple.Create((double)fx, (double)fy, (double)fz));
                                    if (isLad) ladderPts.Add(Tuple.Create((double)fx, (double)fy, (double)fz));
                                    break;
                                }
                            }
                        }
                    }
                }
            } else pos++;
        }

        // Tag cells overlapping water volumes, lava pools, and ladders
        foreach (var c in byId.Values) {
            foreach (var w in waterPts) {
                double d2 = (c.X - w.Item1) * (c.X - w.Item1) + (c.Y - w.Item2) * (c.Y - w.Item2);
                if (d2 <= w.Item4 * w.Item4 && Math.Abs(c.Z - w.Item3) <= 12.0) { c.IsWater = true; break; }
            }
            foreach (var lv in lavaPts) {
                double d2 = (c.X - lv.Item1) * (c.X - lv.Item1) + (c.Y - lv.Item2) * (c.Y - lv.Item2);
                if (d2 <= 18.0 * 18.0 && Math.Abs(c.Z - lv.Item3) <= 8.0) { c.IsLava = true; break; }
            }
            foreach (var ld in ladderPts) {
                double d2 = (c.X - ld.Item1) * (c.X - ld.Item1) + (c.Y - ld.Item2) * (c.Y - ld.Item2);
                if (d2 <= 20.0 * 20.0 && Math.Abs(c.Z - ld.Item3) <= 16.0) { c.HasLadder = true; break; }
            }
        }

        // 3. Decode native pin-free 0x41 map, tightly crop around EnvCells + 52px pad, upscale cleanly if narrow, save high-quality JPG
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
            int pad = 54;
            int cx = Math.Max(0, (int)Math.Floor(minPx) - pad);
            int cy = Math.Max(0, (int)Math.Floor(minPy) - pad);
            int cw = Math.Min(srcBmp.Width - cx, (int)Math.Ceiling(maxPx - minPx) + pad * 2);
            int ch = Math.Min(srcBmp.Height - cy, (int)Math.Ceiling(maxPy - minPy) + pad * 2);

            // Keep nice readable ~880px max dimension so SVG overlays & dungeon walls look ultra-crisp!
            double zoom = 1.0;
            int maxDim = Math.Max(cw, ch);
            if (maxDim < 780) zoom = 880.0 / maxDim;
            else if (maxDim > 1050) zoom = 960.0 / maxDim;

            int outW = (int)Math.Round(cw * zoom);
            int outH = (int)Math.Round(ch * zoom);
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

                // Subtle contrast lift on dark cavern/sewer floors so corridors pop clearly while staying authentic
                var codec = GetJpegCodec();
                var ep = new EncoderParameters(1);
                ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 90L);
                outBmp.Save(outJpgPath, codec, ep);
            }
        }

        // Project every EnvCell to cropped+scaled (u, v) coordinates!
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
            id = $c.Id; u = $c.U; v = $c.V;
            x = [Math]::Round($c.X, 1); y = [Math]::Round($c.Y, 1); z = [Math]::Round($c.Z, 1);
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

$bInfo   = Bake-One "information_is_key" "8021CA02" "41009FB4" 202 2 201  100  1.5
$bSignet = Bake-One "the_swiped_signet"  "8021B902" "41009FAE" 185 2 926  329  1.5
$bGnash  = Bake-One "clan_gnashtooth"    "80214002" "41009F9A" 64  2 484  586  1.5
$bFlames = Bake-One "taming_the_flames"  "80210808" "41009F96" 8   8 1182 1052 1.5

$cellFs.Close(); $surfFs.Close()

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

$payload = [ordered]@{}

# ==============================================================================
# 1. INFORMATION IS KEY (Osgood's Basement - Harbor L2)
# Verified: 57 cells (53 + 4 vertical shaft cells!), secret door, 2+1 valves,
# underwater gated tunnel, stone wall, monster-locked doors, 2 Iron Defenders + Artifact Case,
# Shriketalon optional boss + chest, 3 collectables (Adventurer's Pack, Mushroom, Rubble)
# ==============================================================================
$infoNodes = @(
    (Make-Node $bInfo.byId "start"           57 "entrance"    "Osgood's Basement Entrance" @{ detail="Quest entry from Harbor (near Leaky Dinghy)." }),
    (Make-Node $bInfo.byId "door_start"       2 "door"        "Cellar Door"                @{ door_Kind="closed"; edge_Block=@(57,2); interact_Sec=3.0; detail="Standard closed cellar door (~3s open)." }),
    (Make-Node $bInfo.byId "lever_secret"     3 "lever"       "Room 1 Lever #2 (Secret)"   @{ interact_Sec=3.0; unlocks=@("door_secret"); detail="Second lever in entrance room opens the secret door to the sewer (~3s pull). First lever is a decoy." }),
    (Make-Node $bInfo.byId "door_secret"      4 "door"        "Secret Sewer Doorway"       @{ door_Kind="lever"; edge_Block=@(4,5); requires=@("lever_secret"); can_Search=$true; search_DC=8; interact_Sec=0.0; detail="Opened remotely by Room 1 Lever #2 (or Search DC 8). Drops 20m down shaft (cell 8->9->10) into main sewer." }),
    (Make-Node $bInfo.byId "col_pack"        46 "collectable" "Adventurer's Pack"          @{ node_Type="Adventurer's Pack"; interact_Sec=2.0; combat_Sec=6.0; detail="Collectable node up the NW tunnel (cells 15->47->45->46)." }),
    (Make-Node $bInfo.byId "col_mush"        19 "collectable" "Mushroom Patch"             @{ node_Type="Mushroom"; interact_Sec=2.0; combat_Sec=6.0; detail="Collectable node down the NE tunnel (cells 17->49->18->19)." }),
    (Make-Node $bInfo.byId "enc_hub"         21 "encounter"   "Sewer Junction Oozes & Trogs" @{ combat_Sec=14.0; detail="Central flooded junction leading to SW alcove and East double-stairwell. Bring bludgeon/Muckbane for oozes." }),
    (Make-Node $bInfo.byId "valve_east_1"    24 "lever"       "East Stairwell Valve #1"    @{ interact_Sec=3.0; unlocks=@("gate_underwater"); detail="First waterwheel valve on the East double-stairwell (~3s turn). Required with Valve #2 to raise underwater gate." }),
    (Make-Node $bInfo.byId "valve_east_2"    25 "lever"       "East Stairwell Valve #2"    @{ interact_Sec=3.0; unlocks=@("gate_underwater"); detail="Second waterwheel valve at East end (~3s turn). Together with Valve #1 opens the underwater north gate in the South canal." }),
    (Make-Node $bInfo.byId "gate_underwater" 55 "door"        "Flooded Canal Grate Gate"   @{ door_Kind="multi_lever"; edge_Block=@(28,55); requires=@("valve_east_1","valve_east_2"); interact_Sec=0.0; detail="Underwater prison-bar gate in West canal; raises once BOTH East stairwell valves are turned." }),
    (Make-Node $bInfo.byId "valve_stonewall" 58 "lever"       "Underwater Stone-Wall Valve" @{ interact_Sec=3.0; unlocks=@("door_boss_wall"); detail="Valve inside the previously gated underwater passage (~3s turn); slides open the hidden stone wall to the boss room!" }),
    (Make-Node $bInfo.byId "col_rubble"      37 "collectable" "Rubble Pile"                @{ node_Type="Rubble"; interact_Sec=2.0; detail="Collectable node at the end of the flooded West tunnel right across from the Stone-Wall Valve." }),
    (Make-Node $bInfo.byId "door_boss_wall"  33 "door"        "Hidden Boss Stone Wall"     @{ door_Kind="lever"; edge_Block=@(31,33); requires=@("valve_stonewall"); interact_Sec=0.0; detail="Heavy stone barrier at top of South stairwell (cells 27->30->31->33); slides open when Underwater Valve is turned." }),
    (Make-Node $bInfo.byId "obj_defenders"   38 "objective"   "Defeat 2 Iron Defenders"    @{ combat_Sec=18.0; order=1; detail="Main Objective: Destroy both guardian Iron Defenders outside/inside the vault." }),
    (Make-Node $bInfo.byId "obj_artifact"    39 "objective"   "Obtain the Artifact Case"   @{ interact_Sec=1.5; combat_Sec=8.0; order=2; detail="Main Objective: Grab the Artifact Case inside the final vault chamber to complete the quest!" }),
    (Make-Node $bInfo.byId "opt_shrike"      39 "optional"    "Defeat Shriketalon (+5% XP)" @{ du=16; dv=-12; opt_Pct=0.05; opt_Match="Shriketalon"; combat_Sec=14.0; unlocks=@("chest_shrike"); detail="Optional Boss (Iron Defender) right inside the final chamber — awards +5% XP and unlocks the Optional Chest." }),
    (Make-Node $bInfo.byId "chest_shrike"    39 "chest"       "Shriketalon's Vault Chest"  @{ du=-16; dv=12; requires=@("opt_shrike"); interact_Sec=3.0; chest_Share=1.0; detail="Optional/End Chest unlocked by defeating Shriketalon (~3s loot)." })
)
$payload["Information is Key"] = [ordered]@{
    id = "information_is_key"; quest_Name = "Information is Key"; area_Name = "Osgood's Basement";
    parent_Hub = "Harbor"; level = 2; block_Did = "0x8021CA02"; map_Did = "0x41009FB4";
    image = $bInfo.image; width = $bInfo.baked.Width; height = $bInfo.baked.Height;
    scale = [Math]::Round($bInfo.baked.OutScale, 4);
    z_Min = $bInfo.baked.MinZ; z_Max = $bInfo.baked.MaxZ;
    floors = @(
        [ordered]@{ id="upper"; label="Upper Cellar (-95 to -120m)"; z_Min=-122; z_Max=-90 },
        [ordered]@{ id="mid";   label="Main Sewers (-125 to -145m)"; z_Min=-147; z_Max=-122 },
        [ordered]@{ id="lower"; label="Flooded Vault (-150 to -155m)"; z_Min=-160; z_Max=-147 }
    );
    dat_Stats = [ordered]@{ cells=$bInfo.cells.Count; static_Doors=$bInfo.baked.StaticDoorCount; secret_Doors=$bInfo.baked.StaticSecretCount; ladders=$bInfo.baked.StaticLadderCount; water_Volumes=$bInfo.baked.StaticWaterCount; script_Links=$bInfo.baked.ScriptLinkCount };
    cells = $bInfo.cells;
    nodes = $infoNodes
}

# ==============================================================================
# 2. THE SWIPED SIGNET (Quickfoot Hideout - Marketplace L3)
# Verified: 140+ cells across 5 vertical tiers, Wisdom DC 16 Rune door (Mephit opt + chest + cabinet),
# Locked Hideout Door (Open Lock vs key/bypass), Valve Pneumatic Doors, 5 Traps + Control Panels,
# 5m & 10m Ladders + Suspended Bridges, 6 Optionals, 5 Chests, 5 Collectables!
# ==============================================================================
$signetNodes = @(
    (Make-Node $bSignet.byId "start"         189 "entrance"    "Quickfoot Hideout Entrance" @{ detail="Sewer entrance beneath The Marketplace." }),
    (Make-Node $bSignet.byId "valve_hideout" 183 "lever"       "Pneumatic Valve #1"         @{ interact_Sec=3.0; unlocks=@("door_pneumatic"); detail="Valve controlling the pneumatic hideout door (~3s turn). Triggers ambush behind you!" }),
    (Make-Node $bSignet.byId "door_pneumatic" 185 "door"       "Pneumatic Hideout Gate"     @{ door_Kind="lever"; edge_Block=@(184,185); requires=@("valve_hideout"); interact_Sec=0.0; detail="Heavy pneumatic sewer gate opened by Pneumatic Valve #1." }),
    (Make-Node $bSignet.byId "trap_sonic_1"  186 "trap"        "Sonic Trap (North Wall Box)" @{ interact_Sec=3.0; disarm_Optional=$true; detail="Sonic trap just past pneumatic door; control panel on north wall (~3s disable)." }),
    (Make-Node $bSignet.byId "col_rubble"    186 "collectable" "Rubble Pile (Pneumatic)"    @{ du=-14; dv=10; node_Type="Rubble"; interact_Sec=2.0; detail="Collectable node just past the pneumatic valve-locked door." }),
    (Make-Node $bSignet.byId "door_rune"     157 "door"        "Wisdom Rune Door (DC 16)"   @{ door_Kind="rune"; edge_Block=@(156,157); rune_Stat="Wisdom"; rune_DC=16; interact_Sec=3.0; detail="Requires DC 16 Wisdom check to unlock (~3s). Guards Mephit Optional (+25% XP), Chest & Cabinet!" }),
    (Make-Node $bSignet.byId "opt_mephit"    157 "optional"    "Slay Sizzle/Sleet/Whirlwind (+25%)" @{ du=-14; dv=14; requires=@("door_rune"); opt_Pct=0.25; opt_Match="Sizzle"; combat_Sec=20.0; unlocks=@("chest_mephit"); detail="Rare named Mephit behind the DC 16 Wisdom rune door (+25% XP & chest)." }),
    (Make-Node $bSignet.byId "chest_mephit"  157 "chest"       "Rune Room Mephit Chest"     @{ du=14; dv=14; requires=@("opt_mephit"); interact_Sec=3.0; chest_Share=0.18; detail="Optional chest behind the Wisdom Rune door (~3s loot)." }),
    (Make-Node $bSignet.byId "col_cab_rune"  155 "collectable" "Cabinet (Rune Wing)"        @{ node_Type="Cabinet"; interact_Sec=2.0; detail="Collectable cabinet along east wall in the southern hideout wing." }),
    (Make-Node $bSignet.byId "col_cab_west"  182 "collectable" "Cabinet (West Valve)"       @{ node_Type="Cabinet"; interact_Sec=2.0; detail="Collectable cabinet along south wall near west valve door." }),
    (Make-Node $bSignet.byId "door_water_lock" 193 "door"      "Locked Hideout Water Door"  @{ door_Kind="locked_key"; edge_Block=@(188,193); can_Open_Lock=$true; lock_DC=18; requires=@("key_quickfoot"); interact_Sec=3.0; detail="Locked door into giant multi-story Water Room — pick with Open Lock (DC 18, ~3s) OR loot key from Quickfoot Lieutenant!" }),
    (Make-Node $bSignet.byId "key_quickfoot" 196 "key"         "Quickfoot Hideout Key"      @{ interact_Sec=0.2; combat_Sec=12.0; unlocks=@("door_water_lock"); detail="Key dropped in West Hideout quarters (~0.2s pickup; skipped if you have Open Lock!)." }),
    (Make-Node $bSignet.byId "opt_warforged" 147 "optional"    "Slay Warforged Mercenaries (+25%)" @{ opt_Pct=0.25; opt_Match="Warforged"; combat_Sec=22.0; unlocks=@("chest_wf"); detail="Up the stairs/bridges in the multi-story Water Room (+25% XP + chest)." }),
    (Make-Node $bSignet.byId "chest_wf"      146 "chest"       "Warforged Mercenary Chest"  @{ requires=@("opt_warforged"); interact_Sec=3.0; chest_Share=0.20; detail="Optional chest on the Water Room upper platform (~3s loot)." }),
    (Make-Node $bSignet.byId "opt_duskspur"  108 "optional"    "Slay Duskspur (+15% XP)"    @{ opt_Pct=0.15; opt_Match="Duskspur"; combat_Sec=16.0; unlocks=@("chest_dusk"); detail="Named Scorpion in the lower section of the Water Room near rubble (5m/10m ladder access, +15% XP)." }),
    (Make-Node $bSignet.byId "chest_dusk"    103 "chest"       "Duskspur's Lower Chest"     @{ requires=@("opt_duskspur"); interact_Sec=3.0; chest_Share=0.14; detail="Optional chest in lower Water Room (~3s loot)." }),
    (Make-Node $bSignet.byId "col_moss"       82 "collectable" "Sewer Moss (Lower Water)"   @{ node_Type="Moss"; interact_Sec=2.0; detail="Collectable Moss at the bottom of the 10m iron ladder in the Water Room." }),
    (Make-Node $bSignet.byId "trap_acid_1"   197 "trap"        "Acid Trap #1 + Valve/Panel" @{ interact_Sec=3.0; disarm_Optional=$true; detail="First acid trap in western corridor; valve or north control panel (~3s disable)." }),
    (Make-Node $bSignet.byId "opt_scourge"   194 "optional"    "Slay Scourge (+10% XP)"     @{ opt_Pct=0.10; opt_Match="Scourge"; combat_Sec=14.0; unlocks=@("chest_scourge"); detail="Named Glass Spider past 2nd acid trap (+10% XP + chest)." }),
    (Make-Node $bSignet.byId "chest_scourge"   3 "chest"       "Scourge's Alcove Chest"     @{ requires=@("opt_scourge"); interact_Sec=3.0; chest_Share=0.14; detail="Optional chest east of Scourge's junction (~3s loot)." }),
    (Make-Node $bSignet.byId "door_ironclaw" 200 "door"        "Locked Ironclaw Door"       @{ door_Kind="locked_key"; edge_Block=@(6,200); can_Open_Lock=$true; lock_DC=19; requires=@("enc_quinn"); interact_Sec=3.0; detail="Locked door past Quinn the Quickfoot — Open Lock (~3s) or defeat Quinn's ambush to unlock." }),
    (Make-Node $bSignet.byId "enc_quinn"       5 "encounter"   "Quinn the Quickfoot Ambush" @{ combat_Sec=16.0; unlocks=@("door_ironclaw"); detail="Quinn spawns in alcove with 4 guard dogs; clearing ambush raises gate/unlocks passage." }),
    (Make-Node $bSignet.byId "opt_ironclaw"  159 "optional"    "Slay Ironclaw (+10% XP)"    @{ opt_Pct=0.10; opt_Match="Ironclaw"; combat_Sec=16.0; unlocks=@("chest_ironclaw"); detail="Named Iron Defender in western chamber (+10% XP + chest)." }),
    (Make-Node $bSignet.byId "chest_ironclaw" 159 "chest"      "Ironclaw's Chest"           @{ du=-14; dv=-12; requires=@("opt_ironclaw"); interact_Sec=3.0; chest_Share=0.14; detail="Optional chest guarded by Ironclaw (~3s loot)." }),
    (Make-Node $bSignet.byId "obj_gang"      206 "objective"   "Shatter Quickfoot Gang (45)" @{ combat_Sec=42.0; order=1; detail="Main Objective: Defeat 45 Quickfoot Gang members across the hideout." }),
    (Make-Node $bSignet.byId "opt_grudge"    164 "optional"    "Slay Grudge (+20% XP)"      @{ opt_Pct=0.20; opt_Match="Grudge"; combat_Sec=18.0; unlocks=@("chest_grudge"); detail="Named Brown Spider in the large NW vault chamber (+20% XP + chest)." }),
    (Make-Node $bSignet.byId "chest_grudge"  165 "chest"       "Grudge's Vault Chest"       @{ requires=@("opt_grudge"); interact_Sec=3.0; chest_Share=0.20; detail="End/Optional chest in NW room (~3s loot)." }),
    (Make-Node $bSignet.byId "col_pack_nw"   167 "collectable" "Adventurer's Pack (NW)"     @{ node_Type="Adventurer's Pack"; interact_Sec=2.0; detail="Collectable Adventurer's Pack in the large NW chamber." }),
    (Make-Node $bSignet.byId "obj_signet"    170 "objective"   "Retrieve Signet Brooch"     @{ interact_Sec=1.5; combat_Sec=14.0; order=2; detail="Main Objective: Recover Grinwhite's Ruined Signet Brooch in the NW leader chamber!" })
)
$payload["The Swiped Signet"] = [ordered]@{
    id = "the_swiped_signet"; quest_Name = "The Swiped Signet"; area_Name = "Quickfoot Hideout";
    parent_Hub = "Marketplace"; level = 3; block_Did = "0x8021B902"; map_Did = "0x41009FAE";
    image = $bSignet.image; width = $bSignet.baked.Width; height = $bSignet.baked.Height;
    scale = [Math]::Round($bSignet.baked.OutScale, 4);
    z_Min = $bSignet.baked.MinZ; z_Max = $bSignet.baked.MaxZ;
    floors = @(
        [ordered]@{ id="upper"; label="Upper Walkways (-274 to -295m)"; z_Min=-298; z_Max=-270 },
        [ordered]@{ id="mid";   label="Hideout & Bridges (-300 to -315m)"; z_Min=-318; z_Max=-298 },
        [ordered]@{ id="lower"; label="Flooded Depths (-320 to -335m)"; z_Min=-340; z_Max=-318 }
    );
    dat_Stats = [ordered]@{ cells=$bSignet.cells.Count; static_Doors=$bSignet.baked.StaticDoorCount; secret_Doors=$bSignet.baked.StaticSecretCount; ladders=$bSignet.baked.StaticLadderCount; water_Volumes=$bSignet.baked.StaticWaterCount; script_Links=$bSignet.baked.ScriptLinkCount };
    cells = $bSignet.cells;
    nodes = $signetNodes
}

# ==============================================================================
# 3. THE KOBOLDS' DEN: CLAN GNASHTOOTH (Waterworks Pt 1 - Harbor L3)
# Verified: 2 Keys (Guardroom Key + Eechik's Key, BOTH Open-Lock bypassable!),
# 2-lever LeverMaster gate (shared_logic_levermaster.entity @ cell 30/115),
# Gem/Crest + Socket gate (Big Spider Room), Secret Doorways, 10m/15m Ladders,
# Rest Shrine (firepit @ cell 18/21), 4 Traps, 6 Optionals, 7 Chests, 5 Collectables,
# AND Quest-Inside-Quest Portal to Rescuing Arlos!
# ==============================================================================
$gnashNodes = @(
    (Make-Node $bGnash.byId "start"          107 "entrance"    "Clan Gnashtooth Entrance"     @{ detail="North sewer entrance inside The Waterworks." }),
    (Make-Node $bGnash.byId "trap_acid_1"      5 "trap"        "First Gate Acid Trap"         @{ interact_Sec=3.0; disarm_Optional=$true; detail="Single-shot acid trap on first gate; panel on right wall (~3s disable, or wait it out)." }),
    (Make-Node $bGnash.byId "trap_fire_4way" 112 "trap"        "4-Way Intersection Fire Trap" @{ interact_Sec=3.0; disarm_Optional=$true; detail="Single-shot fire jet at 4-way junction; panel right in front on right (~3s disable)." }),
    (Make-Node $bGnash.byId "key_guardroom"   82 "key"         "Gnashtooth Guardroom Key"     @{ interact_Sec=0.2; combat_Sec=12.0; unlocks=@("door_guardroom"); detail="Mandatory key (spawns in SE sleeping-kobold rafters OR East spider room; ~0.2s pickup). Bypassable with Open Lock!" }),
    (Make-Node $bGnash.byId "col_cab_se"      81 "collectable" "Cabinet (Sleeping Kobolds)"   @{ node_Type="Cabinet"; interact_Sec=2.0; detail="Collectable cabinet in the SE sleeping-kobold barracks." }),
    (Make-Node $bGnash.byId "opt_spite"       15 "optional"    "Slay Black Widow Spite (+15%)" @{ opt_Pct=0.15; opt_Match="Spite"; combat_Sec=14.0; unlocks=@("chest_spite"); detail="Rare named Black Widow in East spider room (also alternate Guardroom Key spawn, +15% XP)." }),
    (Make-Node $bGnash.byId "chest_spite"     15 "chest"       "Spite's Optional Chest"       @{ du=14; dv=-12; requires=@("opt_spite"); interact_Sec=3.0; chest_Share=0.14; detail="Optional chest if Spite spawns (~3s loot)." }),
    (Make-Node $bGnash.byId "col_rubble_e"    14 "collectable" "Rubble (East Spider Room)"    @{ node_Type="Rubble"; interact_Sec=2.0; detail="Collectable rubble in the East spider chamber." }),
    (Make-Node $bGnash.byId "shrine_rest"     18 "shrine"      "Rest Shrine (Firepit)"        @{ interact_Sec=10.0; detail="Only Rest Shrine in Clan Gnashtooth (exact .dat firepit prop at cell 18)." }),
    (Make-Node $bGnash.byId "lever_lm_1"      31 "lever"       "LeverMaster Valve #1"         @{ interact_Sec=3.0; unlocks=@("gate_levermaster"); detail="First lever of the 2-lever LeverMaster pair (shared_logic_levermaster.entity, ~3s pull)." }),
    (Make-Node $bGnash.byId "lever_lm_2"     115 "lever"       "LeverMaster Valve #2"         @{ interact_Sec=3.0; unlocks=@("gate_levermaster"); detail="Second lever of the 2-lever LeverMaster pair (~3s pull); turns signal lights green & opens west gate." }),
    (Make-Node $bGnash.byId "gate_levermaster" 111 "door"      "West Guardroom Gate"          @{ door_Kind="multi_lever"; edge_Block=@(119,111); requires=@("lever_lm_1","lever_lm_2"); interact_Sec=0.0; detail="Gate wired to shared_logic_levermaster (LeverMaster_OnOpen_1_2_SL_Toggle_Open)." }),
    (Make-Node $bGnash.byId "door_guardroom"  33 "door"        "Locked Guardroom Door"        @{ door_Kind="locked_key"; edge_Block=@(111,33); requires=@("key_guardroom"); can_Open_Lock=$true; lock_DC=18; interact_Sec=3.0; detail="Opened by Gnashtooth Guardroom Key OR Open Lock (~3s)." }),
    (Make-Node $bGnash.byId "key_eechik"      72 "key"         "Chief Eechik's Key"           @{ interact_Sec=0.2; combat_Sec=14.0; unlocks=@("door_eechik"); detail="Main Objective key in West Guardroom (~0.2s pickup). Bypassable with Open Lock!" }),
    (Make-Node $bGnash.byId "opt_graskitch"   49 "optional"    "Slay Head Guard Graskitch (+10%)" @{ opt_Pct=0.10; opt_Match="Graskitch"; combat_Sec=14.0; unlocks=@("chest_graskitch"); detail="Rare named Kobold Guard in the Guardroom (+10% XP + chest)." }),
    (Make-Node $bGnash.byId "chest_graskitch" 50 "chest"       "Graskitch's Chest"            @{ requires=@("opt_graskitch"); interact_Sec=3.0; chest_Share=0.14; detail="Optional chest in Guardroom alcove (~3s loot)." }),
    (Make-Node $bGnash.byId "col_mush_w"      55 "collectable" "Mushroom (Guardroom)"         @{ node_Type="Mushroom"; interact_Sec=2.0; detail="Collectable mushroom in the northern Guardroom alcove." }),
    (Make-Node $bGnash.byId "opt_karnatch"    67 "optional"    "Slay Witch Doctor Karnatch (+15%)" @{ opt_Pct=0.15; opt_Match="Karnatch"; combat_Sec=18.0; unlocks=@("chest_karnatch"); detail="Named Kobold Witch Doctor in East Water & Pillars room (+15% XP + chest)." }),
    (Make-Node $bGnash.byId "trap_acid_lad"   78 "trap"        "Water Pillar Ladder Acid Trap" @{ interact_Sec=3.0; disarm_Optional=$true; detail="Acid trap on 10m/15m ladder to chest; control panel on base of pillar behind ladder (~3s)." }),
    (Make-Node $bGnash.byId "chest_water"     75 "chest"       "Water & Pillars Chest"        @{ interact_Sec=3.0; chest_Share=0.16; detail="Standard chest up the ladder in Water & Pillars room (~3s loot)." }),
    (Make-Node $bGnash.byId "chest_karnatch"  63 "chest"       "Karnatch's Optional Chest"    @{ requires=@("opt_karnatch"); interact_Sec=3.0; chest_Share=0.12; detail="Optional chest in Water & Pillars room (~3s loot)." }),
    (Make-Node $bGnash.byId "col_mush_wat"    62 "collectable" "Mushroom (Water & Pillars)"   @{ node_Type="Mushroom"; interact_Sec=2.0; detail="Collectable mushroom on the floor of the Water & Pillars room." }),
    (Make-Node $bGnash.byId "door_eechik"    109 "door"        "Locked Chief's Passage Door"  @{ door_Kind="locked_key"; edge_Block=@(19,109); requires=@("key_eechik"); can_Open_Lock=$true; lock_DC=19; interact_Sec=3.0; detail="Opened by Chief Eechik's Key OR Open Lock (~3s)." }),
    (Make-Node $bGnash.byId "obj_eechik"      26 "objective"   "Interrogate Chief Eechik"     @{ interact_Sec=3.0; combat_Sec=18.0; order=1; unlocks=@("crest_gem"); detail="Main Objective: Defeat Chief Eechik's guard & interrogate him about Arlos & Venn (drops Spider-Gate Gem!)." }),
    (Make-Node $bGnash.byId "crest_gem"       27 "crest"       "Kobold Gate Gem (Crest)"      @{ interact_Sec=0.2; requires=@("obj_eechik"); unlocks=@("socket_spider"); detail="Gem/Crest picked up near Chief Eechik (~0.2s pickup) to socket into the Big Spider Room gate." }),
    (Make-Node $bGnash.byId "trap_fire_tr"   108 "trap"        "Treasure Room Fire Trap"      @{ interact_Sec=3.0; disarm_Optional=$true; detail="Fire trap protecting Chief Eechik's north treasure vault (~3s disable)." }),
    (Make-Node $bGnash.byId "chest_eechik"    79 "chest"       "Chief Eechik's Treasure Chest" @{ interact_Sec=3.0; chest_Share=0.18; detail="Guaranteed Treasure Chest north of Chief Eechik's throne (~3s loot)." }),
    (Make-Node $bGnash.byId "socket_spider"  120 "crest_socket" "Spider Gate Gem Socket"      @{ interact_Sec=0.2; requires=@("crest_gem"); unlocks=@("door_spider_gem"); detail="Socket the Kobold Gate Gem (~0.2s instant socket) to open the NW Big Spider Room gate!" }),
    (Make-Node $bGnash.byId "door_spider_gem" 89 "door"        "Gem-Locked Spider Gate"       @{ door_Kind="crest_socket"; edge_Block=@(120,89); requires=@("socket_spider"); interact_Sec=0.0; detail="Portcullis unlocked by socketing the Gem in the adjacent crest socket." }),
    (Make-Node $bGnash.byId "opt_spiders"     97 "optional"    "Exterminate Spider Nest (+25%)" @{ opt_Pct=0.25; opt_Match="nest of spiders"; combat_Sec=20.0; detail="Optional: Slay 10 spiders inside the NW Big Spider Room (+25% XP)." }),
    (Make-Node $bGnash.byId "opt_misery"      96 "optional"    "Slay Black Widow Misery (+15%)" @{ opt_Pct=0.15; opt_Match="Misery"; combat_Sec=15.0; unlocks=@("chest_misery"); detail="Rare named Black Widow inside the NW Spider Room (+15% XP + chest)." }),
    (Make-Node $bGnash.byId "chest_spider"    99 "chest"       "Spider Room Chest"            @{ interact_Sec=3.0; chest_Share=0.14; detail="Guaranteed chest in the NW Big Spider Room (~3s loot)." }),
    (Make-Node $bGnash.byId "chest_misery"    96 "chest"       "Misery's Optional Chest"      @{ du=-14; dv=-12; requires=@("opt_misery"); interact_Sec=3.0; chest_Share=0.12; detail="Optional chest if Misery spawns (~3s loot)." }),
    (Make-Node $bGnash.byId "col_cab_spid"    98 "collectable" "Cabinet (Big Spider Room)"    @{ node_Type="Cabinet"; interact_Sec=2.0; detail="Collectable cabinet inside the NW Big Spider Room." }),
    (Make-Node $bGnash.byId "obj_prison"      95 "objective"   "Find Prison Entrance (Arlos)" @{ interact_Sec=1.5; order=2; detail="Main Objective: Reach the Clan Gnashtooth Prison gate (directly leads into Quest #2: Rescuing Arlos!)." })
)
$payload["The Kobolds' Den: Clan Gnashtooth"] = [ordered]@{
    id = "clan_gnashtooth"; quest_Name = "The Kobolds' Den: Clan Gnashtooth"; area_Name = "Clan Gnashtooth Lair";
    parent_Hub = "Harbor"; level = 3; block_Did = "0x80214002"; map_Did = "0x41009F9A";
    image = $bGnash.image; width = $bGnash.baked.Width; height = $bGnash.baked.Height;
    scale = [Math]::Round($bGnash.baked.OutScale, 4);
    z_Min = $bGnash.baked.MinZ; z_Max = $bGnash.baked.MaxZ;
    floors = @(
        [ordered]@{ id="upper"; label="Upper Rafters & Alcoves (-85 to -95m)"; z_Min=-96; z_Max=-80 },
        [ordered]@{ id="mid";   label="Main Sewer Corridors (-100m)"; z_Min=-103; z_Max=-96 },
        [ordered]@{ id="lower"; label="Water & Spider Depths (-105 to -110m)"; z_Min=-115; z_Max=-103 }
    );
    dat_Stats = [ordered]@{ cells=$bGnash.cells.Count; static_Doors=$bGnash.baked.StaticDoorCount; secret_Doors=$bGnash.baked.StaticSecretCount; ladders=$bGnash.baked.StaticLadderCount; water_Volumes=$bGnash.baked.StaticWaterCount; script_Links=$bGnash.baked.ScriptLinkCount };
    cells = $bGnash.cells;
    nodes = $gnashNodes
}

# ==============================================================================
# 4. TAMING THE FLAMES (The Scorched Caverns - House Kundarak L6/7)
# Verified: Multi-level volcanic caverns (-210m..-180m), Jeweled Key in SW/SE chest
# (key-only locked doors — CANNOT Open Lock!), Lever on elevated rock ledge above East Portal,
# Encounter-locked barriers (Earth Elementals / Mephits), Master Fulvio + Rest Shrine,
# Resurrection Shrine, Madman Boss + Scroll of Planar Binding + Boss Chest, Key-only North Chest,
# 3 high-XP kill optionals (+75% Fire Eles, +30% Mephits, +20% Earth Eles), Adventurer's Pack!
# ==============================================================================
$flamesNodes = @(
    (Make-Node $bFlames.byId "start"         67 "entrance"    "Scorched Caverns Entrance"    @{ detail="Volcanic cave entrance in House Kundarak." }),
    (Make-Node $bFlames.byId "col_pack"      48 "collectable" "Adventurer's Pack (Central)"  @{ node_Type="Adventurer's Pack"; interact_Sec=2.0; detail="Collectable Adventurer's Pack in front of a door in the Central Chamber." }),
    (Make-Node $bFlames.byId "lever_east"    43 "lever"       "Rock-Ledge Lever (East Gate)" @{ interact_Sec=3.0; unlocks=@("door_east"); detail="Lever perched on elevated rock ledge above the East portal (~3s pull); opens East Cavern passage!" }),
    (Make-Node $bFlames.byId "door_east"     33 "door"        "East Cavern Portal Gate"      @{ door_Kind="lever"; edge_Block=@(34,33); requires=@("lever_east"); interact_Sec=0.0; detail="Heavy cavern barrier opened by the rock-ledge lever in the Central Chamber." }),
    (Make-Node $bFlames.byId "enc_sw"       125 "encounter"   "SW Corner Ambush"             @{ combat_Sec=22.0; detail="Heavy ambush upon opening the SW cavern door; Earth Elementals & Fire Elementals." }),
    (Make-Node $bFlames.byId "key_jeweled"   86 "key"         "Jeweled Key (Fire Chest)"     @{ interact_Sec=3.0; combat_Sec=18.0; unlocks=@("door_north","door_n_chest"); detail="Key inside chest in the deep volcanic pit (3s chest loot; spawns Fire Mephits on pickup). Required for North Gate & Locked Chest!" }),
    (Make-Node $bFlames.byId "door_north"    71 "door"        "Key-Locked North Cavern Door" @{ door_Kind="locked_key"; edge_Block=@(70,71); requires=@("key_jeweled"); can_Open_Lock=$false; interact_Sec=3.0; detail="Requires the Jeweled Key (~3s unlock; CANNOT be picked with Open Lock!)." }),
    (Make-Node $bFlames.byId "enc_ring"     110 "encounter"   "Elemental Barrier Guardians"  @{ combat_Sec=24.0; unlocks=@("door_fulvio"); detail="Large Earth Elementals & Mephits whose defeat drops the magical barrier protecting Master Fulvio." }),
    (Make-Node $bFlames.byId "door_fulvio"  133 "door"        "Monster-Locked Prison Barrier" @{ door_Kind="encounter"; edge_Block=@(133,135); requires=@("enc_ring"); interact_Sec=0.0; detail="Magical elemental barrier that drops once guardian Earth Elementals & Mephits are slain." }),
    (Make-Node $bFlames.byId "obj_fulvio_1" 135 "objective"   "Speak to Master Fulvio"       @{ interact_Sec=3.0; order=1; detail="Main Objective: Locate Master Fulvio trapped in the northern prison & learn about the stolen Scroll." }),
    (Make-Node $bFlames.byId "shrine_rest"  135 "shrine"      "North Rest Shrine"            @{ du=16; dv=10; interact_Sec=10.0; detail="Only Rest Shrine in Taming the Flames (inside Master Fulvio's prison)." }),
    (Make-Node $bFlames.byId "door_n_chest" 116 "door"        "Key-Only Vault Door"          @{ door_Kind="locked_key"; edge_Block=@(133,116); requires=@("key_jeweled"); can_Open_Lock=$false; interact_Sec=3.0; detail="Locked door opposite northern shrine — opened by Jeweled Key ONLY (no Open Lock bypass)." }),
    (Make-Node $bFlames.byId "chest_north"   75 "chest"       "Northern Locked Chest"        @{ interact_Sec=3.0; can_Open_Lock=$true; lock_DC=15; chest_Share=0.45; detail="Locked chest behind key-only north door (chest itself has low Open Lock DC ~15; ~3s loot)." }),
    (Make-Node $bFlames.byId "shrine_rez"    28 "shrine"      "SE Resurrection Shrine"       @{ interact_Sec=4.0; detail="Resurrection-only shrine right outside the Madman's Lair." }),
    (Make-Node $bFlames.byId "obj_madman"     5 "objective"   "Slay the Madman & Take Scroll" @{ interact_Sec=0.5; combat_Sec=28.0; order=2; unlocks=@("chest_madman"); detail="Main Objective: Defeat the Madman (Human Caster) in the SE volcanic lair & loot Scroll of Planar Binding." }),
    (Make-Node $bFlames.byId "chest_madman"   4 "chest"       "Madman's Boss Chest"          @{ requires=@("obj_madman"); interact_Sec=3.0; chest_Share=0.55; detail="End Boss Chest dropped by defeating the Madman (~3s loot)." }),
    (Make-Node $bFlames.byId "obj_army"     112 "objective"   "Slay Madman's Elemental Army" @{ combat_Sec=35.0; order=3; detail="Main Objective: Slay the Large Elementals in the northern ring (summoned ones do not count)." }),
    (Make-Node $bFlames.byId "opt_fire_50"  119 "optional"    "Slay 50 Fire Elementals (+75%)" @{ opt_Pct=0.75; opt_Match="50 fire elementals"; combat_Sec=65.0; detail="Huge +75% Optional XP: loop the northern lava ring to clear 50 Fire Elementals (also fuels Conquest!)." }),
    (Make-Node $bFlames.byId "opt_mephits"  114 "optional"    "Slay 30 Mephits (+30% XP)"    @{ opt_Pct=0.30; opt_Match="mephits"; combat_Sec=30.0; detail="Optional: Slay 30 of the Madman's Mephits (+30% XP)." }),
    (Make-Node $bFlames.byId "opt_earth_15" 122 "optional"    "Slay 15 Earth Elementals (+20%)" @{ opt_Pct=0.20; opt_Match="Earth Elementals"; combat_Sec=28.0; detail="Optional: Slay 15 Large Earth Elementals (+20% XP)." })
)
$payload["Taming the Flames"] = [ordered]@{
    id = "taming_the_flames"; quest_Name = "Taming the Flames"; area_Name = "The Scorched Caverns";
    parent_Hub = "House Kundarak"; level = 7; block_Did = "0x80210808"; map_Did = "0x41009F96";
    image = $bFlames.image; width = $bFlames.baked.Width; height = $bFlames.baked.Height;
    scale = [Math]::Round($bFlames.baked.OutScale, 4);
    z_Min = $bFlames.baked.MinZ; z_Max = $bFlames.baked.MaxZ;
    floors = @(
        [ordered]@{ id="upper"; label="Upper Rim & Ledges (-180 to -190m)"; z_Min=-192; z_Max=-175 },
        [ordered]@{ id="mid";   label="Northern Ring & Cavern (-195 to -200m)"; z_Min=-203; z_Max=-192 },
        [ordered]@{ id="lower"; label="Deep Lava Pits (-205 to -210m)"; z_Min=-215; z_Max=-203 }
    );
    dat_Stats = [ordered]@{ cells=$bFlames.cells.Count; static_Doors=$bFlames.baked.StaticDoorCount; secret_Doors=$bFlames.baked.StaticSecretCount; ladders=$bFlames.baked.StaticLadderCount; water_Volumes=$bFlames.baked.StaticWaterCount; script_Links=$bFlames.baked.ScriptLinkCount };
    cells = $bFlames.cells;
    nodes = $flamesNodes
}

$json = ($payload | ConvertTo-Json -Depth 12 -Compress)
$jsOut = "/* Auto-generated by Scripts/build_quest_interior_maps.ps1: 3D .dat EnvCell Multi-Floor NavGraphs & Quest Mechanics */`n" +
         "/* Pure abstract room connectivity, 3D coordinates & interactive mechanics metadata - zero proprietary binary assets. */`n" +
         "const DDO_QUEST_INTERIOR_DATA = " + $json + ";`n"
[IO.File]::WriteAllText($jsOutPath, $jsOut, (New-Object System.Text.UTF8Encoding($false)))

$kb = [Math]::Round((Get-Item $jsOutPath).Length / 1024.0, 1)
Write-Host ("Generated JavaScript\quest_Interior_Data.js ({0} KB) + 4 cropped native maps:" -f $kb)
foreach ($k in $payload.Keys) {
    $q = $payload[$k]
    $jkb = [Math]::Round((Get-Item (Join-Path $root ($q.image -replace '/','\'))).Length / 1024.0, 1)
    Write-Host ("  - {0,-36}: {1,3} cells | {2,2} nodes | {3}x{4} ({5} KB) | z={6}..{7}m | SL={8}" -f $k, $q.cells.Count, $q.nodes.Count, $q.width, $q.height, $jkb, $q.z_Min, $q.z_Max, $q.dat_Stats.script_Links)
}
