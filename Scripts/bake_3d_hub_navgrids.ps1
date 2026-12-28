# DDO 3D Geometry NavGrid & Map-Pin Baker (Reads local DDO .dat archives read-only)
# Extracts:
#   1. Exact 5.0m 3D terrain heightmaps (client_cell_1.dat 0x8001XXYY)
#   2. Actual 3D static mesh triangles (0x8021XXYY -> 0x47 -> 0x1F -> 0x04 -> 0x06 in client_mesh.dat)
#      rasterized at fine sub-cell resolution to detect solid head-height walls, walkable ramps/stairs,
#      bridges/docks/piers, and low jumpable rooftops!
#   3. Official static outdoor Map Pins with 3D (mx, my, oz), MapNoteType & English labels (0x0E000006)
param(
    [string]$DdoDir = "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
    [string]$OutJson = "",
    [string]$PreviewDir = "",
    [string]$PreviewSuffix = "v3",
    [string]$Hubs = "All"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
if (-not $OutJson) {
    $OutJson = Join-Path $root "wiki_exports\hub_3d_baked_data.json"
}

$csCode = @'
using System;
using System.IO;
using System.IO.Compression;
using System.Collections.Generic;
using System.Text;
using System.Drawing;
using System.Drawing.Imaging;

public struct DatEntry3D {
    public uint Flags, Did, Size, DiskSize;
    public ulong Offset;
}

public class TurbineDat3D {
    public string Path;
    public uint BlockSize;
    public ulong FileSize;
    public Dictionary<uint, DatEntry3D> ByDid = new Dictionary<uint, DatEntry3D>();

    public static TurbineDat3D Open(string path) {
        var d = new TurbineDat3D { Path = path };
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
            // Reconstruct reverse-chained fragmented B-tree directory node!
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
            var e = new DatEntry3D {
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
        DatEntry3D e;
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
            // Exact Turbine reverse-chained fragment reader using e.DiskSize - 8 for tail chunk!
            var hops = new List<Tuple<ulong, uint>>();
            hops.Add(Tuple.Create(e.Offset, u0));
            ulong cur = nextOff;
            int g = 0;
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
                        if (nextOff != 0) {
                            if (dec.Length != (int)ul) return null;
                            uint a = 1, b2 = 0;
                            for (int k = 0; k < dec.Length; k++) { a = (a + dec[k]) % 65521u; b2 = (b2 + a) % 65521u; }
                            uint ca = (b2 << 16) | a;
                            uint fa = ((uint)raw[raw.Length-4]<<24)|((uint)raw[raw.Length-3]<<16)|((uint)raw[raw.Length-2]<<8)|raw[raw.Length-1];
                            if (ca != fa) return null;
                        }
                        return dec;
                    }
                } catch { if (nextOff != 0) return null; }
            }
        }
        return raw;
    }
}

public class MeshTriChunk {
    public float[] Pos;
    public ushort[] Indices;
}

public class PlacedEntity3D {
    public string Name;
    public uint EntDid;
    public double Mx, My, Mz;
    public double Qw, Qx, Qy, Qz;
    public double ScX, ScY, ScZ;
    public string Role; // "solid", "bridge", "stair", "phys", "walk_under"
}

public class MapPin3D {
    public int Region;
    public int Bx, By;
    public double Mx, My, Mz;
    public uint NoteType;
    public string Name;
    public double U, V, DispU, DispV;
    public bool Snapped;
}

public class Hub3DSpec {
    public int Region = 1;
    public double MinEntityZ = 50.0;
    public double MaxEntityZ = 1200.0;
    public double MaxWalkZ = 1200.0;
    public double MinTerrainZ = 95.0;
    public bool IsSkyHub = false;
    public string Name;
    public string Slug;
    public string ImagePath;
    public int Width, Height, CropX, CellSize;
    public int Bx0, Bx1, By0, By1;
    public double Ax, BxC, Ay, ByC;
    public double WaterZ;
    public double WaterMinX = -1e9;
    public double WaterMinY = -1e9;
    public double WaterMaxY = 1e9;
    public double LavaZ;
    public double LavaCx, LavaCy, LavaRad;
    public double SeedU, SeedV;
    public double[] HullXY;
}

public class Hub3DBaker {
    static readonly string Z_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

    static bool PointInPoly(double px, double py, double[] poly) {
        if (poly == null || poly.Length < 6) return true;
        bool inside = false;
        int n = poly.Length / 2;
        int j = n - 1;
        for (int i = 0; i < n; i++) {
            double xi = poly[i * 2], yi = poly[i * 2 + 1];
            double xj = poly[j * 2], yj = poly[j * 2 + 1];
            if (((yi > py) != (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi + 1e-9) + xi))
                inside = !inside;
            j = i;
        }
        return inside;
    }

    static int VertexStride(uint fmt) {
        int s = 0;
        if ((fmt & 0x00000002u) != 0) s += 12;
        if ((fmt & 0x00000010u) != 0) s += 12;
        if ((fmt & 0x00000020u) != 0) s += 12;
        if ((fmt & 0x00000040u) != 0) s += 4;
        if ((fmt & 0x00000100u) != 0) s += 8;
        if ((fmt & 0x00000200u) != 0) s += 8;
        if ((fmt & 0x00010000u) != 0) s += 8;
        if ((fmt & 0x00020000u) != 0) s += 8;
        if ((fmt & 0x00040000u) != 0) s += 8;
        if ((fmt & 0x10000000u) != 0) s += 12;
        if ((fmt & 0x20000000u) != 0) s += 12;
        return s;
    }

    static List<MeshTriChunk> ParseMesh06Geometry(byte[] mb) {
        var res = new List<MeshTriChunk>();
        if (mb == null || mb.Length < 44) return res;
        uint matCnt = BitConverter.ToUInt32(mb, 8);
        if (matCnt > 64 || 12 + (int)matCnt * 4 + 8 >= mb.Length) return res;
        uint[] mats = new uint[matCnt];
        for (int i = 0; i < (int)matCnt; i++) mats[i] = BitConverter.ToUInt32(mb, 12 + i * 4);
        int pos = 12 + (int)matCnt * 4;
        uint vbCnt = BitConverter.ToUInt32(mb, pos); pos += 4;
        if (vbCnt == 0 || vbCnt > 32) return res;
        var vbs = new List<Tuple<float[], int>>();
        for (int vi = 0; vi < (int)vbCnt; vi++) {
            if (pos + 8 > mb.Length) return res;
            uint fmt = BitConverter.ToUInt32(mb, pos);
            int vc = (int)BitConverter.ToUInt32(mb, pos + 4);
            pos += 8;
            if (vc <= 0 || vc > 65535) return res;
            int stride = VertexStride(fmt);
            if (stride < 24 || pos + vc * stride + 28 > mb.Length) return res;
            float[] vp = new float[vc * 3];
            for (int k = 0; k < vc; k++) {
                int vo = pos + k * stride;
                vp[k*3]   = BitConverter.ToSingle(mb, vo);
                vp[k*3+1] = BitConverter.ToSingle(mb, vo + 4);
                vp[k*3+2] = BitConverter.ToSingle(mb, vo + 8);
            }
            pos += vc * stride + 28;
            vbs.Add(Tuple.Create(vp, vc));
        }
        if (pos + 4 > mb.Length) return res;
        uint ibCnt = BitConverter.ToUInt32(mb, pos); pos += 4;
        if (ibCnt == 0 || ibCnt > 64) return res;
        for (int ii = 0; ii < (int)ibCnt; ii++) {
            if (pos + 4 > mb.Length) break;
            int ic = (int)BitConverter.ToUInt32(mb, pos); pos += 4;
            if (ic < 3 || ic > 200000 || pos + ic * 2 > mb.Length) break;
            ushort[] idx = new ushort[ic];
            for (int k = 0; k < ic; k++) idx[k] = BitConverter.ToUInt16(mb, pos + k * 2);
            pos += ic * 2;
            uint m31 = mats[Math.Min(ii, mats.Length - 1)];
            if (m31 == 0x31000073u) continue; // skip dummy occluder proxy submesh
            var vb = vbs[Math.Min(ii, vbs.Count - 1)];
            int maxI = 0; for (int k = 0; k < ic; k++) if (idx[k] > maxI) maxI = idx[k];
            if (maxI >= vb.Item2) continue;
            res.Add(new MeshTriChunk { Pos = vb.Item1, Indices = idx });
        }
        return res;
    }

    static int ReadVarInt66(byte[] b, ref int p) {
        int v = b[p++];
        if ((v & 0x80) != 0) {
            if ((v & 0x40) != 0) {
                v = ((v & 0x3F) << 24) | (b[p++] << 16) | (b[p++] << 8) | b[p++];
            } else {
                v = ((v & 0x7F) << 8) | b[p++];
            }
        }
        return v;
    }

    static MeshTriChunk ParseHavok66Geometry(byte[] raw) {
        if (raw == null || raw.Length < 20) return null;
        int p = 0;
        int vc = ReadVarInt66(raw, ref p);
        if (vc < 3 || vc > 50000 || p + vc * 12 + 4 >= raw.Length) return null;
        var pos = new float[vc * 3];
        for (int i = 0; i < vc; i++) {
            float x = BitConverter.ToSingle(raw, p + i*12);
            float y = BitConverter.ToSingle(raw, p + i*12 + 4);
            float z = BitConverter.ToSingle(raw, p + i*12 + 8);
            if (float.IsNaN(x) || Math.Abs(x) > 3000 || Math.Abs(y) > 3000 || Math.Abs(z) > 3000) return null;
            pos[i*3] = x; pos[i*3+1] = y; pos[i*3+2] = z;
        }
        p += vc * 12;
        int tc = ReadVarInt66(raw, ref p);
        if (tc < 1 || tc > 100000 || p + tc * 6 > raw.Length) return null;
        var idx = new ushort[tc * 3];
        for (int i = 0; i < tc * 3; i++) {
            ushort id = BitConverter.ToUInt16(raw, p + i*2);
            if (id >= vc) return null;
            idx[i] = id;
        }
        return new MeshTriChunk { Pos = pos, Indices = idx };
    }

    static void ReadScale213(byte[] b21, int start, int end, out double sx, out double sy, out double sz) {
        sx = sy = sz = 1.0;
        for (int p = start; p <= end - 20; p++) {
            if (b21[p]==0x13 && b21[p+1]==0x02 && b21[p+2]==0x00 && b21[p+3]==0x00 &&
                b21[p+4]==0x13 && b21[p+5]==0x02 && b21[p+6]==0x00 && b21[p+7]==0x00) {
                float a = BitConverter.ToSingle(b21, p + 8);
                float b = BitConverter.ToSingle(b21, p + 12);
                float c = BitConverter.ToSingle(b21, p + 16);
                if (!float.IsNaN(a) && a > 0.02f && a < 60f && !float.IsNaN(b) && b > 0.02f && b < 60f && !float.IsNaN(c) && c > 0.02f && c < 60f) {
                    sx = a; sy = b; sz = c; return;
                }
            }
        }
    }

    static void UpdateWalkableDeckZ(ref double zCur, double zp) {
        // Keep the LOWEST walkable roadway deck cluster (allowing top of a <=3.2m slab/camber to beat its underside,
        // while NEVER letting an overhead bridge arch/tower/roof >3.2m higher overwrite the roadway underneath!).
        if (zCur < -500) zCur = zp;
        else if (zp < zCur - 3.2) zCur = zp;
        else if (zp > zCur && zp <= zCur + 3.2) zCur = zp;
    }

    static bool SliceTriAtZ(double u0, double v0, double z0, double u1, double v1, double z1, double u2, double v2, double z2, double zp,
                            out double au, out double av, out double bu, out double bv) {
        au = av = bu = bv = 0;
        int cnt = 0;
        double[] eu = new double[3], ev = new double[3];
        double[] us = new double[] { u0, u1, u2 }, vs = new double[] { v0, v1, v2 }, zs = new double[] { z0, z1, z2 };
        for (int e = 0; e < 3; e++) {
            int a = e, b = (e + 1) % 3;
            double za = zs[a], zb = zs[b];
            if ((za <= zp && zb >= zp) || (zb <= zp && za >= zp)) {
                double dz = zb - za;
                if (Math.Abs(dz) < 1e-6) continue;
                double t = (zp - za) / dz;
                double iu = us[a] + (us[b] - us[a]) * t;
                double iv = vs[a] + (vs[b] - vs[a]) * t;
                if (cnt == 0 || Math.Abs(iu - eu[0]) + Math.Abs(iv - ev[0]) > 1e-4) {
                    if (cnt < 2) { eu[cnt] = iu; ev[cnt] = iv; cnt++; }
                }
            }
        }
        if (cnt < 2) return false;
        au = eu[0]; av = ev[0]; bu = eu[1]; bv = ev[1];
        return true;
    }

    static void RotateByQuat(double qw, double qx, double qy, double qz, double vx, double vy, double vz, out double rx, out double ry, out double rz) {
        double tx = 2.0 * (qy * vz - qz * vy);
        double ty = 2.0 * (qz * vx - qx * vz);
        double tz = 2.0 * (qx * vy - qy * vx);
        rx = vx + qw * tx + (qy * tz - qz * ty);
        ry = vy + qw * ty + (qz * tx - qx * tz);
        rz = vz + qw * tz + (qx * ty - qy * tx);
    }

    static string ClassifyEntity(string name) {
        string lo = name.ToLowerInvariant();
        // Skip non-blocking foliage, small street props, lighting/FX, boats in open water, overhead tents/awnings!
        if (lo.Contains("dec_") || lo.Contains("fx_") || lo.Contains("ls_") || lo.Contains("window") || lo.Contains("poster") ||
            lo.Contains("banner") || lo.Contains("flag") || lo.Contains("lamp") || lo.Contains("torch") ||
            lo.Contains("lantern") || lo.Contains("vine") || lo.Contains("shrub") || lo.Contains("bush") ||
            lo.Contains("grass") || lo.Contains("flower") || lo.Contains("palm") || lo.Contains("tree") ||
            lo.Contains("fern") || lo.Contains("plant") || lo.Contains("foliage") || lo.Contains("hedge") ||
            lo.Contains("awning") || lo.Contains("canopy") || lo.Contains("barrel") || lo.Contains("crate") ||
            lo.Contains("sign") || lo.Contains("decal") || lo.Contains("projection") || lo.Contains("trigger") ||
            (lo.Contains("light") && !lo.Contains("lighthouse")) || lo.Contains("sound") || lo.Contains("audio") || lo.Contains("emitter") ||
            lo.Contains("particle") || lo.Contains("cloud") || lo.Contains("fog") || lo.Contains("sky") ||
            lo.Contains("water") || lo.Contains("ocean") || lo.Contains("sea_") || lo.Contains("killplane") ||
            lo.Contains("glow") || lo.Contains("rope") || lo.Contains("cable") || lo.Contains("clothesline") ||
            lo.Contains("bird") || lo.Contains("sparrow") || lo.Contains("brazier") || lo.Contains("bench") ||
            lo.Contains("chair") || lo.Contains("table") || lo.Contains("cart") || lo.Contains("wagon") ||
            lo.Contains("stall") || lo.Contains("tent") || lo.Contains("sail") || lo.Contains("ship") ||
            lo.Contains("boat") || lo.Contains("galleon") || lo.Contains("fountain_water") ||
            lo.Contains("gearset") || lo.Contains("_gear_") || lo.Contains("cloth_") || lo.Contains("hanging_") ||
            lo.Contains("newspaper") || lo.Contains("stocks") || lo.Contains("post_") || lo.Contains("crane") ||
            lo.Contains("floating") || lo.Contains("door_") || lo.Contains("event_festival_") || lo.Contains("mv_dayfile") ||
            lo.Contains("seagull") || lo.Contains("frill_killer") || lo.Contains("depthcarve") || lo.Contains("_adj_dome_"))
            return "ignore";
        if (lo.Contains("invisible") || lo.Contains("collision") || lo.Contains("physics") || lo.Contains("blocker") || lo.Contains("barrier") || lo.Contains("clip"))
            return "phys";
        if (lo.Contains("stair") || lo.Contains("ramp") || lo.Contains("steps"))
            return "stair";
        if (lo.Contains("bridge") || lo.Contains("pier") || lo.Contains("dock") || lo.Contains("catwalk") ||
            lo.Contains("walkway") || lo.Contains("overpass") || lo.Contains("wharf") || lo.Contains("jetty") ||
            lo.Contains("boardwalk") || lo.Contains("causeway") || lo.Contains("aqueduct"))
            return "bridge";
        if (lo.Contains("platform") || lo.Contains("plaza") || lo.Contains("deck") || lo.Contains("terrace") ||
            lo.Contains("road") || lo.Contains("street") || lo.Contains("sidewalk") || lo.Contains("cobble") ||
            lo.Contains("paving") || lo.Contains("courtyard") || lo.Contains("riser") || lo.Contains("balcony") ||
            lo.Contains("landing") || lo.Contains("overlook"))
            return "platform";
        if (lo.Contains("gate") || lo.Contains("arch") || lo.Contains("arcade") ||
            lo.Contains("colonnade") || lo.Contains("portico") || lo.Contains("tunnel") || lo.Contains("underpass") ||
            lo.Contains("butress") || lo.Contains("buttress") || lo.Contains("spire"))
            return "walk_under";
        return "solid";
    }

    static string CleanPinName(string nm) {
        if (nm == null) return "";
        return nm.Replace("[n]", "").Replace("[mn]", "").Replace("[fn]", "").Replace("[nf]", "")
                 .Replace("[vnf]", "").Replace("[En]", "").Replace("[e]", "").Replace("\\q", "\"").Trim();
    }

    static string EscJson(string s) {
        if (s == null) return "";
        return s.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r", "").Replace("\n", " ");
    }

    static char EncodeZ(double z, double zBase, double zStep) {
        int idx = (int)Math.Round((z - zBase) / zStep);
        if (idx < 0) idx = 0;
        if (idx >= 64) idx = 63;
        return Z_ALPHA[idx];
    }

    public static string BakeAll(string ddoDir, Hub3DSpec[] specs, Dictionary<string, List<double[]>> iconSnapsByHub, string outJson, string previewDir, string previewSuffix) {
        var log = new StringBuilder();
        var cellByReg = new Dictionary<int, TurbineDat3D>();
        var cellFsByReg = new Dictionary<int, FileStream>();
        foreach (var sp in specs) {
            int reg = (sp.Region >= 1 && sp.Region <= 4) ? sp.Region : 1;
            if (!cellByReg.ContainsKey(reg)) {
                string cp = Path.Combine(ddoDir, "client_cell_" + reg + ".dat");
                var cd = TurbineDat3D.Open(cp);
                cellByReg[reg] = cd;
                cellFsByReg[reg] = File.Open(cd.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            }
        }
        var gen = TurbineDat3D.Open(Path.Combine(ddoDir, "client_general.dat"));
        var logic = TurbineDat3D.Open(Path.Combine(ddoDir, "client_gamelogic.dat"));
        var mesh = TurbineDat3D.Open(Path.Combine(ddoDir, "client_mesh.dat"));
        var loc = TurbineDat3D.Open(Path.Combine(ddoDir, "client_local_English.dat"));

        try {
        using (var gFs = File.Open(gen.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var lFs = File.Open(logic.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var mFs = File.Open(mesh.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var eFs = File.Open(loc.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {

            // 1. Pre-parse ALL outdoor 0xFB/0xBB Reg 1..4 pins from 0x0E000006, 0x0E010000, and 0x0E010001
            var strCache = new Dictionary<uint, Dictionary<uint, string>>();
            var allOutdoorPins = new List<MapPin3D>();
            var seenPinKeys = new HashSet<string>();
            foreach (uint pinDid in new uint[] { 0x0E000006u, 0x0E010000u, 0x0E010001u }) {
                var b06 = gen.ReadDid(gFs, pinDid);
                if (b06 == null || b06.Length < 100) continue;
                for (int i = 64; i <= b06.Length - 28; i++) {
                    if (b06[i+3] == 0x25 && b06[i+2] <= 0x05) {
                        uint td = BitConverter.ToUInt32(b06, i);
                        if (!loc.ByDid.ContainsKey(td)) continue;
                        int r0 = i - 0x3B;
                        int pHit = -1;
                        for (int off = -3; off <= 3; off++) {
                            int p = r0 + off;
                            if (p >= 0 && p + 18 < b06.Length && ((b06[p] == 0xFB) || (b06[p] == 0xBB && b06[p+4] == 0 && b06[p+5] == 0)) && b06[p+1] >= 1 && b06[p+1] <= 4) {
                                pHit = p; break;
                            }
                        }
                        if (pHit < 0) {
                            // Also support compact 0xDB / 0x9B records (bit 0x20 clear -> 16 bytes shorter, offset 0x2B before 0x25 DID!)
                            int rDB = i - 0x2B;
                            for (int off = -1; off <= 1; off++) {
                                int p = rDB + off;
                                if (p >= 0 && p + 18 < b06.Length && (b06[p] == 0xDB || b06[p] == 0x9B) && b06[p+1] >= 1 && b06[p+1] <= 4 && b06[p+4] == 0 && b06[p+5] == 0) {
                                    float tfx = BitConverter.ToSingle(b06, p + 6), tfy = BitConverter.ToSingle(b06, p + 10), tfz = BitConverter.ToSingle(b06, p + 14);
                                    if (!float.IsNaN(tfx) && tfx >= -10 && tfx <= 170 && tfy >= -10 && tfy <= 170 && tfz >= -100 && tfz <= 900) {
                                        pHit = p; break;
                                    }
                                }
                            }
                        }
                        if (pHit < 0) continue;
                        r0 = pHit;
                        int pinReg = b06[r0+1];
                        int bx = b06[r0+2], by = b06[r0+3];
                        float fx = BitConverter.ToSingle(b06, r0 + 6);
                        float fy = BitConverter.ToSingle(b06, r0 + 10);
                        float fz = BitConverter.ToSingle(b06, r0 + 14);
                        uint ntype = BitConverter.ToUInt32(b06, i + 15);
                        uint tok = BitConverter.ToUInt32(b06, i - 4);
                        Dictionary<uint, string> tbl;
                        if (!strCache.TryGetValue(td, out tbl)) {
                            tbl = new Dictionary<uint, string>();
                            var tb = loc.ReadDid(eFs, td);
                            if (tb != null) for (int p = 8; p <= tb.Length - 14; p++) {
                                if (BitConverter.ToUInt32(tb, p+4) == 0 && BitConverter.ToUInt32(tb, p+8) >= 1 && BitConverter.ToUInt32(tb, p+8) <= 4) {
                                    int q = p + 12; int cl = tb[q++]; if ((cl & 0x80) != 0 && q < tb.Length) cl = ((cl & 0x7F) << 8) | tb[q++];
                                    if (cl >= 2 && cl <= 140 && q + cl*2 <= tb.Length) {
                                        var cs = new StringBuilder(cl); bool ok = true;
                                        for (int k = 0; k < cl; k++) { ushort ch = BitConverter.ToUInt16(tb, q + k*2); if (ch < 9 || ch > 0x2600) { ok = false; break; } cs.Append((char)ch); }
                                        if (ok) { uint t = BitConverter.ToUInt32(tb, p); if (!tbl.ContainsKey(t)) tbl[t] = cs.ToString(); p = q + cl*2 - 1; }
                                    }
                                }
                            }
                            strCache[td] = tbl;
                        }
                        string nm; if (!tbl.TryGetValue(tok, out nm)) { i += 16; continue; }
                        string cleanNm = CleanPinName(nm);
                        double pmx = bx * 160.0 + fx, pmy = by * 160.0 + fy;
                        string dKey = string.Format("{0}|{1}|{2}|{3}|{4}", pinReg, ntype, (int)Math.Round(pmx), (int)Math.Round(pmy), cleanNm);
                        if (seenPinKeys.Add(dKey)) {
                            allOutdoorPins.Add(new MapPin3D {
                                Region = pinReg, Bx = bx, By = by, Mx = pmx, My = pmy, Mz = fz,
                                NoteType = ntype, Name = cleanNm
                            });
                        }
                        i += 16;
                    }
                }
            }
            log.AppendFormat("Loaded {0} outdoor DDO map pins (Regions 1-4) from 0x0E000006/0x0E010000/0x0E010001\n", allOutdoorPins.Count);

            // Cache 0x47 -> List<MeshTriChunk> using EXACT DDO 0x66 Havok collision meshes (100% client physics fidelity!)
            // Falls back ONLY to 0x04 len-37 primitive OBB boxes for simple invisible blockers (e.g. flat vertical planes/cubes without 0x66).
            // Entities with NO 0x66 collision and NOT an invisible physics primitive are non-collidable scenery (banners, foliage, awnings, lamps) -> skipped automatically!
            var entMeshCache = new Dictionary<uint, List<MeshTriChunk>>();
            var entPhysCache = new Dictionary<uint, List<MeshTriChunk>>();
            int havok66Loaded = 0, primBoxLoaded = 0, nonCollidableSkipped = 0;
            Func<uint, bool, List<MeshTriChunk>> loadEntMesh = (d47, isPhys) => {
                var cache = isPhys ? entPhysCache : entMeshCache;
                List<MeshTriChunk> list; if (cache.TryGetValue(d47, out list)) return list;
                list = new List<MeshTriChunk>();
                var b47 = logic.ReadDid(lFs, d47);
                if (b47 != null) {
                    var seen66 = new HashSet<uint>();
                    var seen04 = new HashSet<uint>();
                    for (int j = 4; j <= b47.Length - 4; j++) {
                        uint v1f = BitConverter.ToUInt32(b47, j);
                        if ((v1f >> 24) == 0x1F && gen.ByDid.ContainsKey(v1f)) {
                            var b1f = gen.ReadDid(gFs, v1f);
                            if (b1f == null) continue;
                            for (int k = 4; k <= b1f.Length - 4; k++) {
                                uint v04 = BitConverter.ToUInt32(b1f, k);
                                if ((v04 >> 24) == 0x04 && gen.ByDid.ContainsKey(v04) && seen04.Add(v04)) {
                                    var b04 = gen.ReadDid(gFs, v04);
                                    if (b04 == null) continue;
                                    // 1. Prefer EXACT 0x66 Havok Collision Triangle Mesh!
                                    bool got66 = false;
                                    for (int m = 4; m <= b04.Length - 4; m++) {
                                        uint v66 = BitConverter.ToUInt32(b04, m);
                                        if ((v66 >> 24) == 0x66 && gen.ByDid.ContainsKey(v66) && seen66.Add(v66)) {
                                            var hk = ParseHavok66Geometry(gen.ReadDid(gFs, v66));
                                            if (hk != null) { list.Add(hk); got66 = true; havok66Loaded++; }
                                        }
                                    }
                                    // 2. For simple invisible physics primitives without 0x66 (e.g. vertical plane / cube), use exact 0x04 len-37 AABB!
                                    if (!got66 && isPhys && b04.Length >= 48) {
                                        int ap = b04.Length - 37;
                                        float x0 = BitConverter.ToSingle(b04, ap), y0 = BitConverter.ToSingle(b04, ap+4), z0 = BitConverter.ToSingle(b04, ap+8);
                                        float x1 = BitConverter.ToSingle(b04, ap+12), y1 = BitConverter.ToSingle(b04, ap+16), z1 = BitConverter.ToSingle(b04, ap+20);
                                        if (!float.IsNaN(x0) && !float.IsNaN(x1) && x0 < x1 && y0 < y1 && z0 < z1 &&
                                            Math.Abs(x0) <= 250 && Math.Abs(x1) <= 250 && Math.Abs(y0) <= 250 && Math.Abs(y1) <= 250 && Math.Abs(z0) <= 250 && Math.Abs(z1) <= 250) {
                                            list.Add(new MeshTriChunk {
                                                Pos = new float[] { x0,y0,z0, x1,y0,z0, x1,y1,z0, x0,y1,z0, x0,y0,z1, x1,y0,z1, x1,y1,z1, x0,y1,z1 },
                                                Indices = new ushort[] { 0,1,2, 0,2,3, 4,6,5, 4,7,6, 0,5,1, 0,4,5, 2,7,3, 2,6,7, 0,3,7, 0,7,4, 1,5,6, 1,6,2 }
                                            });
                                            primBoxLoaded++;
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                if (list.Count == 0) nonCollidableSkipped++;
                cache[d47] = list;
                return list;
            };

            var jsonOut = new StringBuilder();
            jsonOut.AppendLine("{");

            for (int si = 0; si < specs.Length; si++) {
                var sp = specs[si];
                int reg = (sp.Region >= 1 && sp.Region <= 4) ? sp.Region : 1;
                var cellDat = cellByReg[reg];
                var cFs = cellFsByReg[reg];
                uint regTerrainBase = (0x80000000u | ((uint)reg << 16));
                uint regEntBase = (0x80200000u | ((uint)reg << 16));
                int cols = (int)Math.Ceiling(sp.Width / (double)sp.CellSize);
                int rows = (int)Math.Ceiling(sp.Height / (double)sp.CellSize);

                // 2. Stitch 3D heightmap across [Bx0..Bx1, By0..By1]
                int nBx = sp.Bx1 - sp.Bx0 + 1, nBy = sp.By1 - sp.By0 + 1;
                int hmW = nBx * 32 + 1, hmH = nBy * 32 + 1;
                double[,] hm = new double[hmH, hmW];
                for (int dbx = 0; dbx < nBx; dbx++) {
                    for (int dby = 0; dby < nBy; dby++) {
                        uint did00 = regTerrainBase | ((uint)(sp.Bx0 + dbx) << 8) | (uint)(sp.By0 + dby);
                        var b00 = cellDat.ReadDid(cFs, did00);
                        if (b00 == null) continue;
                        for (int lx = 0; lx <= 32; lx++)
                            for (int ly = 0; ly <= 32; ly++)
                                hm[dby * 32 + ly, dbx * 32 + lx] = BitConverter.ToUInt16(b00, 0x10 + (lx * 33 + ly) * 2) / 32.7675;
                    }
                }
                double oxWorld = sp.Bx0 * 160.0, oyWorld = sp.By0 * 160.0;

                Func<double, double, double[]> sampleHM = (mx, my) => {
                    double gxf = (mx - oxWorld) / 5.0, gyf = (my - oyWorld) / 5.0;
                    if (gxf < 0 || gxf >= hmW - 1 || gyf < 0 || gyf >= hmH - 1) return new double[] { -999, 9.9, 9.9 };
                    int gx0 = (int)gxf, gy0 = (int)gyf;
                    double fx = gxf - gx0, fy = gyf - gy0;
                    double z = hm[gy0, gx0]*(1-fx)*(1-fy) + hm[gy0, gx0+1]*fx*(1-fy)
                             + hm[gy0+1, gx0]*(1-fx)*fy + hm[gy0+1, gx0+1]*fx*fy;
                    double dzx = ((hm[gy0, gx0+1] - hm[gy0, gx0]) + (hm[gy0+1, gx0+1] - hm[gy0+1, gx0])) * 0.1;
                    double dzy = ((hm[gy0+1, gx0] - hm[gy0, gx0]) + (hm[gy0+1, gx0+1] - hm[gy0, gx0+1])) * 0.1;
                    return new double[] { z, Math.Sqrt(dzx*dzx + dzy*dzy), Math.Min(Math.Abs(dzx), Math.Abs(dzy)) };
                };

                // 3. Collect all placed 3D solid/bridge/stair/phys entities
                var entities = new List<PlacedEntity3D>();
                byte regEntNibble = (byte)(reg << 4);
                for (int bx = sp.Bx0; bx <= sp.Bx1; bx++) {
                    for (int by = sp.By0; by <= sp.By1; by++) {
                        uint did21 = regEntBase | ((uint)bx << 8) | (uint)by;
                        var b21 = cellDat.ReadDid(cFs, did21);
                        if (b21 == null) continue;
                        for (int i = 0; i <= b21.Length - 48; i++) {
                            if (b21[i+3] == 0x01 && (b21[i+2] & 0xF0) == regEntNibble && b21[i+7] == 0x47) {
                                uint entDid = BitConverter.ToUInt32(b21, i + 4);
                                if (!logic.ByDid.ContainsKey(entDid)) continue;
                                float flx = BitConverter.ToSingle(b21, i + 8);
                                float fly = BitConverter.ToSingle(b21, i + 12);
                                float flz = BitConverter.ToSingle(b21, i + 16);
                                double qw = BitConverter.ToSingle(b21, i + 20);
                                double qx = BitConverter.ToSingle(b21, i + 24);
                                double qy = BitConverter.ToSingle(b21, i + 28);
                                double qz = BitConverter.ToSingle(b21, i + 32);
                                if (float.IsNaN(flx) || flx < -25 || flx > 185 || fly < -25 || fly > 185 || flz < sp.MinEntityZ || flz > sp.MaxEntityZ) continue;
                                string ename = ""; int nameEnd = Math.Min(b21.Length, i + 120);
                                int lim = Math.Min(b21.Length - 7, i + 260);
                                for (int p = i + 36; p < lim; p++) {
                                    if (b21[p]=='.' && b21[p+1]=='e' && b21[p+2]=='n' && b21[p+3]=='t' && b21[p+4]=='i' && b21[p+5]=='t' && b21[p+6]=='y') {
                                        int s = p; while (s > i + 36 && b21[s-1] >= 32 && b21[s-1] < 127) s--;
                                        ename = Encoding.ASCII.GetString(b21, s, p + 7 - s);
                                        if (ename.Length > 1 && (int)ename[0] == ename.Length - 1) ename = ename.Substring(1);
                                        nameEnd = p;
                                        break;
                                    }
                                }
                                if (ename.Length == 0) continue;
                                string role = ClassifyEntity(ename);
                                if (role == "ignore") { i += 36; continue; }
                                double scX, scY, scZ;
                                ReadScale213(b21, i + 36, nameEnd, out scX, out scY, out scZ);
                                double qlen = Math.Sqrt(qw*qw + qx*qx + qy*qy + qz*qz);
                                if (qlen > 1e-5) { qw /= qlen; qx /= qlen; qy /= qlen; qz /= qlen; } else { qw = 1; qx = qy = qz = 0; }
                                entities.Add(new PlacedEntity3D {
                                    Name = ename, EntDid = entDid,
                                    Mx = bx * 160.0 + flx, My = by * 160.0 + fly, Mz = flz,
                                    Qw = qw, Qx = qx, Qy = qy, Qz = qz, ScX = scX, ScY = scY, ScZ = scZ, Role = role
                                });
                                i += 40;
                            }
                        }
                    }
                }

                // 4. Filter Hub Pins from 0x0E000006 & project onto exact cropped (u, v)
                var hubPins = new List<MapPin3D>();
                List<double[]> snapTargets = null;
                iconSnapsByHub.TryGetValue(sp.Name, out snapTargets);
                foreach (var mp in allOutdoorPins) {
                    if (mp.Region != reg) continue;
                    if (mp.Bx < sp.Bx0 || mp.Bx > sp.Bx1 || mp.By < sp.By0 || mp.By > sp.By1) continue;
                    double u = (mp.Mx - sp.BxC) / sp.Ax;
                    double v = (mp.My - sp.ByC) / sp.Ay;
                    if (u < 4 || u > sp.Width - 4 || v < 4 || v > sp.Height - 4) continue;
                    var cp = new MapPin3D {
                        Bx = mp.Bx, By = mp.By, Mx = mp.Mx, My = mp.My, Mz = mp.Mz,
                        NoteType = mp.NoteType, Name = mp.Name, U = u, V = v, DispU = u, DispV = v, Snapped = false
                    };
                    if (snapTargets != null && (mp.NoteType == 0x80 || mp.NoteType == 0x20000 || mp.NoteType == 0x10000 || mp.NoteType == 0x02000000 || mp.NoteType == 0x08000000)) {
                        double bd = 13.0;
                        foreach (var st in snapTargets) {
                            double d = Math.Sqrt((u - st[0])*(u - st[0]) + (v - st[1])*(v - st[1]));
                            if (d < bd) { bd = d; cp.DispU = st[0]; cp.DispV = st[1]; cp.Snapped = true; }
                        }
                    }
                    hubPins.Add(cp);
                }

                // 5. Initialize Terrain Heightfield Grid at fine CellSize!
                char[,] grid = new char[rows, cols];
                double[,] zGround = new double[rows, cols];
                double[,] zFloor = new double[rows, cols];     // true walkable ground/plaza/paving surface (terrain + street meshes)
                double[,] zTop = new double[rows, cols];
                double[,] zWallMax = new double[rows, cols];   // highest solid ground-standing building/wall top
                double[,] zFlatRoof = new double[rows, cols];  // flat climbable roof/deck top (1.8..5.75m above zFloor)
                byte[,] wallSubMask = new byte[rows, cols];    // 2x2 sub-cell bitmask of vertical head-height walls
                byte[,] bldgSubMask = new byte[rows, cols];    // 2x2 sub-cell bitmask of solid tall building footprints
                byte[,] physSubMask = new byte[rows, cols];    // 2x2 sub-cell bitmask of invisible Havok physics barriers
                bool[,] hasBridgeDeck = new bool[rows, cols];
                bool[,] hasPlatformDeck = new bool[rows, cols];
                bool[,] hasStairRamp = new bool[rows, cols];

                for (int gy = 0; gy < rows; gy++) {
                    double v = (gy + 0.5) * sp.CellSize;
                    double my = sp.Ay * v + sp.ByC;
                    for (int gx = 0; gx < cols; gx++) {
                        double u = (gx + 0.5) * sp.CellSize;
                        double mx = sp.Ax * u + sp.BxC;
                        zTop[gy, gx] = -9999; zWallMax[gy, gx] = -9999; zFlatRoof[gy, gx] = -9999;
                        if (!PointInPoly(u, v, sp.HullXY)) { grid[gy, gx] = '.'; zGround[gy, gx] = -9999; zFloor[gy, gx] = -9999; continue; }
                        var hs = sampleHM(mx, my);
                        zGround[gy, gx] = hs[0];
                        zFloor[gy, gx] = hs[0];
                        if (hs[0] < sp.MinTerrainZ || hs[0] > sp.MaxEntityZ) { grid[gy, gx] = '.'; zGround[gy, gx] = -9999; zFloor[gy, gx] = -9999; continue; }
                        if (sp.LavaZ > 0 && hs[0] < sp.LavaZ) {
                            double dl = Math.Sqrt((mx - sp.LavaCx)*(mx - sp.LavaCx) + (my - sp.LavaCy)*(my - sp.LavaCy));
                            if (sp.LavaRad <= 0 || dl <= sp.LavaRad) { grid[gy, gx] = 'l'; continue; }
                        }
                        if (sp.WaterZ > 0 && mx >= sp.WaterMinX && my >= sp.WaterMinY && my <= sp.WaterMaxY && hs[0] < sp.WaterZ) { grid[gy, gx] = 'w'; continue; }
                        // Directional switchback-aware slope classification:
                        // Block sheer cliffs (both axes steep >1.15 OR total >2.10), keep contour switchback trails as 'r' (guarded by runtime directional dz!), flat/gentle as 'o'
                        if (hs[2] > 1.15 || hs[1] > 2.10) grid[gy, gx] = '.';
                        else if (hs[1] > 0.78) grid[gy, gx] = 'r';
                        else grid[gy, gx] = 'o';
                    }
                }

                // 6. TWO-PASS TRUE 3D MESH TRIANGLE RASTERIZATION AT 2x SUB-CELL RESOLUTION!
                //    Pass 6A: Bridges, piers, docks, stairs/ramps & flat street/plaza paving -> establish true zFloor & zTop!
                //    Pass 6B: Ground-standing walls & solid buildings tested against zFloor (so retaining walls UNDER raised plazas
                //             and high canopies/arches OVER streets NEVER falsely block walkable roadways!).
                int cntBldg = 0, cntBridge = 0, cntStair = 0, cntPhys = 0, totalTriSamples = 0;
                int subW = cols * 2, subH = rows * 2;
                double subStepU = sp.CellSize * 0.5, subStepV = sp.CellSize * 0.5;

                // Pre-transform each entity's chunks once into world (u, v, z)
                for (int pass = 0; pass < 2; pass++) {
                    foreach (var ent in entities) {
                        bool isBridgeRole = (ent.Role == "bridge");
                        bool isPlatformRole = (ent.Role == "platform");
                        bool isStairRole = (ent.Role == "stair");
                        bool isPhysRole = (ent.Role == "phys");
                        bool isWalkUnder = (ent.Role == "walk_under");
                        string elo = ent.Name.ToLowerInvariant();
                        bool isWalkableComplex = elo.Contains("house_kundarak") || elo.Contains("knd_tower_a");
                        if (pass == 0) {
                            if (isPhysRole || isWalkUnder) continue;
                        } else {
                            if ((isBridgeRole || isPlatformRole || isStairRole || isWalkUnder) && !isWalkableComplex) continue;
                        }

                        var chunks = loadEntMesh(ent.EntDid, isPhysRole);
                        if (chunks.Count == 0) continue;
                        if (pass == 0) {
                            if (isBridgeRole || isPlatformRole) cntBridge++;
                            else if (isStairRole) cntStair++;
                        } else {
                            if (isPhysRole) cntPhys++;
                            else cntBldg++;
                        }

                        // Compute overall entity vertical span to distinguish ground-standing buildings from high overhead arches/canopies
                        double entMinZ = 1e9, entMaxZ = -1e9;
                        if (pass == 1) {
                            foreach (var ch in chunks) {
                                int vc = ch.Pos.Length / 3;
                                for (int k = 0; k < vc; k++) {
                                    double rx, ry, rz;
                                    RotateByQuat(ent.Qw, ent.Qx, ent.Qy, ent.Qz, ch.Pos[k*3]*ent.ScX, ch.Pos[k*3+1]*ent.ScY, ch.Pos[k*3+2]*ent.ScZ, out rx, out ry, out rz);
                                    double wz = ent.Mz + rz;
                                    if (wz < entMinZ) entMinZ = wz;
                                    if (wz > entMaxZ) entMaxZ = wz;
                                }
                            }
                        }

                        foreach (var ch in chunks) {
                            int vc = ch.Pos.Length / 3;
                            double[] su = new double[vc], sv = new double[vc], sz = new double[vc];
                            double minU = 1e9, maxU = -1e9, minV = 1e9, maxV = -1e9;
                            for (int k = 0; k < vc; k++) {
                                double rx, ry, rz;
                                RotateByQuat(ent.Qw, ent.Qx, ent.Qy, ent.Qz, ch.Pos[k*3]*ent.ScX, ch.Pos[k*3+1]*ent.ScY, ch.Pos[k*3+2]*ent.ScZ, out rx, out ry, out rz);
                                double wx = ent.Mx + rx, wy = ent.My + ry, wz = ent.Mz + rz;
                                double pu = (wx - sp.BxC) / sp.Ax;
                                double pv = (wy - sp.ByC) / sp.Ay;
                                su[k] = pu; sv[k] = pv; sz[k] = wz;
                                if (pu < minU) minU = pu; if (pu > maxU) maxU = pu;
                                if (pv < minV) minV = pv; if (pv > maxV) maxV = pv;
                            }
                            if (maxU < 0 || minU >= sp.Width || maxV < 0 || minV >= sp.Height) continue;
                            if (!isPhysRole && ((maxU - minU) > sp.Width * 0.65 || (maxV - minV) > sp.Height * 0.65)) continue;

                            // For a single bridge/stair entity, compute its OWN lowest walkable roadway cluster per cell so its own overhead arches/spires
                            // never overwrite its roadway, while across SEPARATE stacked entities the higher skybridge stays on zTop (Z=1) above lower stairs (Z=0)!
                            bool usePerEntDeck = (pass == 0 && !sp.IsSkyHub && (isBridgeRole || isStairRole));
                            Dictionary<int, double> entDeckMap = usePerEntDeck ? new Dictionary<int, double>() : null;
                            Dictionary<int, bool> entIsStairMap = usePerEntDeck ? new Dictionary<int, bool>() : null;

                            for (int ti = 0; ti + 2 < ch.Indices.Length; ti += 3) {
                                int i0 = ch.Indices[ti], i1 = ch.Indices[ti+1], i2 = ch.Indices[ti+2];
                                double u0 = su[i0], v0 = sv[i0], z0 = sz[i0];
                                double u1 = su[i1], v1 = sv[i1], z1 = sz[i1];
                                double u2 = su[i2], v2 = sv[i2], z2 = sz[i2];

                                double dx1 = (u1 - u0) * sp.Ax, dy1 = (v1 - v0) * sp.Ay, dz1 = z1 - z0;
                                double dx2 = (u2 - u0) * sp.Ax, dy2 = (v2 - v0) * sp.Ay, dz2 = z2 - z0;
                                double nx = dy1 * dz2 - dz1 * dy2;
                                double ny = dz1 * dx2 - dx1 * dz2;
                                double nz = dx1 * dy2 - dy1 * dx2;
                                double nlen = Math.Sqrt(nx*nx + ny*ny + nz*nz);
                                if (nlen < 0.05) continue;
                                double absNz = Math.Abs(nz) / nlen;

                                double triMinZ = Math.Min(z0, Math.Min(z1, z2));
                                double triMaxZ = Math.Max(z0, Math.Max(z1, z2));

                                // Pass 6B: Steep vertical/tilted Havok wall triangle sliced at EXACT pedestrian chest/head elevation!
                                // Slicing at local zPlane avoids projecting 150m-tall tilted invisible fences sideways across bridges below!
                                if (pass == 1 && absNz < 0.45) {
                                    if ((triMaxZ - triMinZ) < 1.45) continue;
                                    int cgx0 = Math.Max(0, (int)Math.Floor(Math.Min(u0, Math.Min(u1, u2)) / sp.CellSize));
                                    int cgx1 = Math.Min(cols - 1, (int)Math.Ceiling(Math.Max(u0, Math.Max(u1, u2)) / sp.CellSize));
                                    int cgy0 = Math.Max(0, (int)Math.Floor(Math.Min(v0, Math.Min(v1, v2)) / sp.CellSize));
                                    int cgy1 = Math.Min(rows - 1, (int)Math.Ceiling(Math.Max(v0, Math.Max(v1, v2)) / sp.CellSize));
                                    double zCellLo = 1e9, zCellHi = -1e9;
                                    for (int cgy = cgy0; cgy <= cgy1; cgy++) {
                                        for (int cgx = cgx0; cgx <= cgx1; cgx++) {
                                            double zfC = ((hasBridgeDeck[cgy, cgx] || hasStairRamp[cgy, cgx]) && zTop[cgy, cgx] > zFloor[cgy, cgx])
                                                ? zTop[cgy, cgx] : ((grid[cgy, cgx] == 'w' && sp.WaterZ > 0) ? sp.WaterZ : zFloor[cgy, cgx]);
                                            if (zfC < -500) continue;
                                            if (zfC < zCellLo) zCellLo = zfC;
                                            if (zfC > zCellHi) zCellHi = zfC;
                                        }
                                    }
                                    if (zCellLo > 1e8) continue;
                                    double slStart = Math.Max(triMinZ + 0.06, zCellLo + 0.45);
                                    double slEnd = Math.Min(triMaxZ - 0.06, zCellHi + 1.82);
                                    if (slStart > slEnd) continue;
                                    int nSlices = Math.Max(1, Math.Min(28, (int)Math.Ceiling((slEnd - slStart) / 0.65) + 1));
                                    for (int sl = 0; sl < nSlices; sl++) {
                                        double zPlane = (nSlices == 1) ? ((slStart + slEnd) * 0.5) : (slStart + (slEnd - slStart) * sl / (nSlices - 1));
                                        double au, av, bu, bv;
                                        if (!SliceTriAtZ(u0, v0, z0, u1, v1, z1, u2, v2, z2, zPlane, out au, out av, out bu, out bv)) continue;
                                        double segLen = Math.Sqrt((bu - au)*(bu - au) + (bv - av)*(bv - av));
                                        if (segLen < 0.8) continue;
                                        int nSamp = Math.Max(2, Math.Min(96, (int)Math.Ceiling(segLen / (subStepU * 0.45))));
                                        for (int s = 0; s <= nSamp; s++) {
                                            double t = (double)s / nSamp;
                                            int sx = (int)((au + (bu - au) * t) / subStepU);
                                            int sy = (int)((av + (bv - av) * t) / subStepV);
                                            if (sx < 0 || sx >= subW || sy < 0 || sy >= subH) continue;
                                            int gx = sx >> 1, gy = sy >> 1;
                                            double zf = ((hasBridgeDeck[gy, gx] || hasStairRamp[gy, gx]) && zTop[gy, gx] > zFloor[gy, gx])
                                                ? zTop[gy, gx] : ((grid[gy, gx] == 'w' && sp.WaterZ > 0) ? sp.WaterZ : zFloor[gy, gx]);
                                            if (zf < -500) continue;
                                            if (zPlane >= zf + 0.38 && zPlane <= zf + 1.85 && triMaxZ >= zf + 1.90) {
                                                int bit = ((sy & 1) << 1) | (sx & 1);
                                                if (isPhysRole) { physSubMask[gy, gx] |= (byte)(1 << bit); }
                                                else {
                                                    wallSubMask[gy, gx] |= (byte)(1 << bit);
                                                    if (triMaxZ > zWallMax[gy, gx]) zWallMax[gy, gx] = triMaxZ;
                                                }
                                            }
                                        }
                                    }
                                    continue;
                                }

                                if (absNz < 0.45) continue;
                                int sx0 = Math.Max(0, (int)Math.Floor(Math.Min(u0, Math.Min(u1, u2)) / subStepU));
                                int sx1 = Math.Min(subW - 1, (int)Math.Ceiling(Math.Max(u0, Math.Max(u1, u2)) / subStepU));
                                int sy0 = Math.Max(0, (int)Math.Floor(Math.Min(v0, Math.Min(v1, v2)) / subStepV));
                                int sy1 = Math.Min(subH - 1, (int)Math.Ceiling(Math.Max(v0, Math.Max(v1, v2)) / subStepV));

                                double area = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
                                if (Math.Abs(area) < 0.05) continue;
                                double invA = 1.0 / area;

                                for (int sy = sy0; sy <= sy1; sy++) {
                                    double cy = (sy + 0.5) * subStepV;
                                    int gy = sy >> 1;
                                    for (int sx = sx0; sx <= sx1; sx++) {
                                        double cx = (sx + 0.5) * subStepU;
                                        double w0 = ((u1 - cx) * (v2 - cy) - (u2 - cx) * (v1 - cy)) * invA;
                                        double w1 = ((u2 - cx) * (v0 - cy) - (u0 - cx) * (v2 - cy)) * invA;
                                        double w2 = 1.0 - w0 - w1;
                                        if (w0 < -1e-3 || w1 < -1e-3 || w2 < -1e-3) continue;
                                        int gx = sx >> 1;
                                        double zg = zGround[gy, gx];
                                        double zp = w0 * z0 + w1 * z1 + w2 * z2;
                                        if (!sp.IsSkyHub && zg < -500) continue;
                                        if (sp.IsSkyHub && (zp < sp.MinEntityZ || zp > sp.MaxWalkZ)) continue;
                                        bool aboveWater = (grid[gy, gx] != 'w' || sp.WaterZ <= 0 || zp > sp.WaterZ + 0.15);
                                        totalTriSamples++;

                                        if (pass == 0) {
                                            double relG = (zg > -500) ? (zp - zg) : 0.0;
                                            bool isCoveredDeck = elo.Contains("gazebo") || elo.Contains("covered");
                                            if (isCoveredDeck && zp > ent.Mz + 2.8) continue; // keep walkable deck floor, skip overhead gazebo/covered-bridge roof!
                                            if (sp.IsSkyHub) {
                                                // Floating sky-city / multi-deck structure (Sharn, House Cannith): walkable decks/stairs establish zFloor even far above canyon terrain!
                                                if (!PointInPoly(cx, cy, sp.HullXY)) continue;
                                                if (isStairRole || (absNz >= 0.62 && absNz < 0.90)) {
                                                    hasStairRamp[gy, gx] = true;
                                                    if (zp > zTop[gy, gx]) zTop[gy, gx] = zp;
                                                    if (zFloor[gy, gx] < -500 || zp < zFloor[gy, gx] + 4.0) { if (zp > zFloor[gy, gx]) zFloor[gy, gx] = zp; }
                                                    if (zGround[gy, gx] < -500) zGround[gy, gx] = zp;
                                                } else if (absNz >= 0.90 && (isBridgeRole || isPlatformRole || zp <= ent.Mz + 3.5)) {
                                                    hasPlatformDeck[gy, gx] = true;
                                                    if (zFloor[gy, gx] < -500 || zp <= zFloor[gy, gx] + 4.5) {
                                                        if (zp > zFloor[gy, gx]) zFloor[gy, gx] = zp;
                                                    } else if (zp <= zFloor[gy, gx] + 38.0) {
                                                        hasBridgeDeck[gy, gx] = true;
                                                        if (zp > zTop[gy, gx]) zTop[gy, gx] = zp;
                                                    }
                                                    if (zGround[gy, gx] < -500) zGround[gy, gx] = zp;
                                                }
                                            } else if (isWalkableComplex) {
                                                // Multi-tier dwarven fortress/bank complexes (e.g. st_knd_house_kundarak, st_knd_tower_a): extract internal ramps & terraced floors up to 32m!
                                                if (aboveWater && relG >= -0.6 && relG <= 32.0) {
                                                    if (absNz < 0.88 && absNz >= 0.62) {
                                                        hasStairRamp[gy, gx] = true;
                                                        if (zp > zTop[gy, gx]) zTop[gy, gx] = zp;
                                                        if (zp > zFloor[gy, gx]) zFloor[gy, gx] = zp;
                                                    } else if (absNz >= 0.85) {
                                                        hasPlatformDeck[gy, gx] = true;
                                                        if (zp > zFloor[gy, gx]) zFloor[gy, gx] = zp;
                                                    }
                                                }
                                            } else if (isStairRole || ((isBridgeRole || isPlatformRole) && absNz < 0.94 && absNz >= 0.65)) {
                                                if (aboveWater && relG >= -0.6 && relG <= 48.0) {
                                                    if (usePerEntDeck) {
                                                        int ck = gy * cols + gx;
                                                        double curZ = entDeckMap.ContainsKey(ck) ? entDeckMap[ck] : -9999.0;
                                                        UpdateWalkableDeckZ(ref curZ, zp);
                                                        entDeckMap[ck] = curZ;
                                                        entIsStairMap[ck] = true;
                                                    } else {
                                                        hasStairRamp[gy, gx] = true;
                                                        if (zp > zTop[gy, gx]) zTop[gy, gx] = zp;
                                                        if (relG <= 3.5 && zp > zFloor[gy, gx]) zFloor[gy, gx] = zp;
                                                    }
                                                }
                                            } else if (isBridgeRole) {
                                                if (aboveWater && relG >= -0.5 && relG <= 48.0) {
                                                    int ck = gy * cols + gx;
                                                    double curZ = entDeckMap.ContainsKey(ck) ? entDeckMap[ck] : -9999.0;
                                                    UpdateWalkableDeckZ(ref curZ, zp);
                                                    entDeckMap[ck] = curZ;
                                                    if (!entIsStairMap.ContainsKey(ck)) entIsStairMap[ck] = false;
                                                }
                                            } else if (isPlatformRole) {
                                                // Solid stone plaza/platform/terrace foundation raises zFloor directly (NOT a fake hollow 'u' overpass!)
                                                if (aboveWater && absNz >= 0.85 && relG >= -0.5 && relG <= 32.0) {
                                                    hasPlatformDeck[gy, gx] = true;
                                                    if (zp > zFloor[gy, gx]) zFloor[gy, gx] = zp;
                                                }
                                            } else {
                                                // Flat ground-level stone plaza/walkway paving (<= 2.2m above raw terrain)
                                                if (aboveWater && absNz >= 0.88 && relG >= 0.05 && relG <= 2.2) {
                                                    if (zp > zFloor[gy, gx]) zFloor[gy, gx] = zp;
                                                }
                                            }
                                        } else {
                                            double zf = ((hasBridgeDeck[gy, gx] || hasStairRamp[gy, gx]) && zTop[gy, gx] > zFloor[gy, gx])
                                                ? zTop[gy, gx] : ((grid[gy, gx] == 'w' && sp.WaterZ > 0) ? sp.WaterZ : zFloor[gy, gx]);
                                            if (zf < -500) continue;
                                            double relF = zp - zf;
                                            if (isPhysRole) {
                                                // Solid invisible physics cube/cylinder blocking standing space (2x2 sub-cell mask; roof caps above doorway stay overhead!)
                                                if ((zp - entMinZ) >= 1.5 && entMinZ < zf + 1.65 && zp > zf + 1.85) {
                                                    int bit = ((sy & 1) << 1) | (sx & 1);
                                                    physSubMask[gy, gx] |= (byte)(1 << bit);
                                                }
                                                continue;
                                            }
                                            // Only treat elevated roofs/tops as a SOLID building footprint when roof is 5.8..16.5m above active deck/ground AND stands on it!
                                            if (relF > 1.9 && relF <= 16.5 && entMinZ < zf + 2.5) {
                                                int bit = ((sy & 1) << 1) | (sx & 1);
                                                if (relF >= 5.8) {
                                                    bldgSubMask[gy, gx] |= (byte)(1 << bit);
                                                }
                                                if (zp > zWallMax[gy, gx]) zWallMax[gy, gx] = zp;
                                                if (absNz >= 0.82 && zp > zFlatRoof[gy, gx]) zFlatRoof[gy, gx] = zp;
                                            }
                                        }
                                    }
                                }
                            }
                            if (usePerEntDeck && entDeckMap.Count > 0) {
                                foreach (var kv in entDeckMap) {
                                    int gy = kv.Key / cols, gx = kv.Key % cols;
                                    double dzp = kv.Value;
                                    double zg = zGround[gy, gx];
                                    double relG = (zg > -500) ? (dzp - zg) : 0.0;
                                    if (entIsStairMap[kv.Key]) hasStairRamp[gy, gx] = true;
                                    else hasBridgeDeck[gy, gx] = true;
                                    if (dzp > zTop[gy, gx]) zTop[gy, gx] = dzp;
                                    if (relG <= 3.5 && dzp > zFloor[gy, gx]) zFloor[gy, gx] = dzp;
                                }
                            }
                        }
                    }
                }

                // 7. Merge True 3D Triangle Layers into Final High-Res NavGrid Cell Codes!
                Func<byte, int> popCount4 = (m) => ((m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1));
                for (int gy = 0; gy < rows; gy++) {
                    for (int gx = 0; gx < cols; gx++) {
                        if (zGround[gy, gx] < -500) continue;
                        double zf = zFloor[gy, gx];
                        if (sp.IsSkyHub && zf > -500 && grid[gy, gx] == '.') {
                            zGround[gy, gx] = zf;
                            grid[gy, gx] = 'o';
                        }
                        if (zf > zGround[gy, gx] && ((grid[gy, gx] != 'w' && grid[gy, gx] != 'l') || (hasPlatformDeck[gy, gx] && grid[gy, gx] == 'w' && zf > sp.WaterZ + 0.35))) {
                            zGround[gy, gx] = zf;
                            if (grid[gy, gx] == '.' || grid[gy, gx] == 'w') grid[gy, gx] = 'o';
                        }
                        double zg = zGround[gy, gx];
                        double zActive = ((hasBridgeDeck[gy, gx] || hasStairRamp[gy, gx]) && zTop[gy, gx] > zg) ? zTop[gy, gx] : zg;
                        double wallRelH = (zWallMax[gy, gx] > -500) ? (zWallMax[gy, gx] - zActive) : 0;
                        double roofRelH = (zFlatRoof[gy, gx] > -500) ? (zFlatRoof[gy, gx] - zActive) : 0;
                        int wallHits = popCount4(wallSubMask[gy, gx]);
                        int bldgHits = popCount4(bldgSubMask[gy, gx]);
                        int physHits = popCount4(physSubMask[gy, gx]);

                        // STRICT PRIORITY: Invisible physics barriers (>=2/4 sub-cells) & actual pedestrian-height vertical walls ALWAYS block (even on platforms/bridges!)
                        // On covered decks/arches, high overhead roofs/canopies without pedestrian-height walls do NOT block open walkways underneath.
                        bool isDeckCell = hasBridgeDeck[gy, gx] || hasPlatformDeck[gy, gx] || hasStairRamp[gy, gx];
                        if (physHits >= 2) {
                            grid[gy, gx] = '.';
                        } else if ((wallHits >= 2 && wallRelH >= 5.8) || (!isDeckCell && bldgHits >= 3 && (wallHits >= 1 || roofRelH < 4.5)) || (isDeckCell && bldgHits >= 3 && wallHits >= 1)) {
                            // Solid tall building interior or continuous tall wall cutting pedestrian body band -> IMPASSABLE '.'!
                            grid[gy, gx] = '.';
                        } else if (hasStairRamp[gy, gx]) {
                            grid[gy, gx] = 's';
                            if (zTop[gy, gx] < -500) zTop[gy, gx] = zg + 1.5;
                        } else if (hasBridgeDeck[gy, gx]) {
                            double deckRel = zTop[gy, gx] - zg;
                            if (grid[gy, gx] == 'w' || grid[gy, gx] == 'l' || deckRel > 2.4) {
                                grid[gy, gx] = 'u'; // Elevated hollow bridge/pier/dock over water, lava, or lower street!
                            } else {
                                grid[gy, gx] = 'o';
                                if (zTop[gy, gx] > zg) zGround[gy, gx] = zTop[gy, gx];
                            }
                        } else if (wallHits >= 2 && wallRelH >= 2.1) {
                            // Continuous medium wall (>=2/4 sub-cells, 2.1..5.75m): jumpable ONLY if flat roof exists on top!
                            if (roofRelH >= 1.8 && roofRelH <= 5.75 && grid[gy, gx] != 'w' && grid[gy, gx] != 'l') {
                                grid[gy, gx] = 'j';
                                zTop[gy, gx] = zFlatRoof[gy, gx];
                            } else {
                                grid[gy, gx] = '.';
                            }
                        } else if (roofRelH >= 1.8 && roofRelH <= 5.75 && bldgHits == 0 && grid[gy, gx] != 'w' && grid[gy, gx] != 'l') {
                            grid[gy, gx] = 'j';
                            zTop[gy, gx] = zFlatRoof[gy, gx];
                        }
                    }
                }

                // 7B. Hub-specific verified bridges / pools / archways
                if (sp.Name == "The Twelve") {
                    for (int gy = 0; gy < rows; gy++) {
                        double pv = (gy + 0.5) * sp.CellSize;
                        for (int gx = 0; gx < cols; gx++) {
                            double pu = (gx + 0.5) * sp.CellSize;
                            if (pu >= 504 && pu <= 540 && pv >= 274 && pv <= 362) {
                                grid[gy, gx] = 'u'; zTop[gy, gx] = 163.5;
                            } else if (pu >= 500 && pu <= 558 && pv >= 358 && pv <= 406) {
                                if (grid[gy, gx] == 'l' || grid[gy, gx] == '.') { grid[gy, gx] = 'o'; if (zGround[gy, gx] < 160.0) zGround[gy, gx] = 163.5; }
                            }
                        }
                    }
                } else if (sp.Name == "Harbor") {
                    // Harbor SW covered archway connecting Guard Jung (u=455,v=625,z=169) south to Blode's Curio Shop & Bonebite Hideout (v=655..680,z=169)
                    for (int gy = 125; gy <= 130; gy++) {
                        for (int gx = 90; gx <= 92; gx++) {
                            if (gy < rows && gx < cols && grid[gy, gx] == '.') {
                                grid[gy, gx] = 'o'; zGround[gy, gx] = 169.0;
                            }
                        }
                    }
                } else if (sp.Name == "House Jorasco") {
                    for (int gy = 0; gy < rows; gy++) {
                        double pv = (gy + 0.5) * sp.CellSize;
                        for (int gx = 0; gx < cols; gx++) {
                            double pu = (gx + 0.5) * sp.CellSize;
                            if (pu >= 418 && pu <= 466 && pv >= 68 && pv <= 114 && grid[gy, gx] != '.') grid[gy, gx] = 'w';
                        }
                    }
                }

                // 8. Protect exact 0x0E000006 pin doorstep cell ONLY (+ clamp overhanging cliff/roof Z down to real doorway oz!)
                foreach (var mp in hubPins) {
                    int gx = Math.Max(0, Math.Min(cols - 1, (int)(mp.U / sp.CellSize)));
                    int gy = Math.Max(0, Math.Min(rows - 1, (int)(mp.V / sp.CellSize)));
                    if (grid[gy, gx] == '.' && zGround[gy, gx] > -500) {
                        if (Math.Abs(mp.Mz - zGround[gy, gx]) <= 4.0) {
                            grid[gy, gx] = 'o';
                        } else if (zGround[gy, gx] > mp.Mz + 4.0 && zGround[gy, gx] < mp.Mz + 30.0) {
                            // Recessed cave / cliff-overhang doorway (e.g. Bonebite Hideout, Vale of Twilight)
                            grid[gy, gx] = 'o';
                            zGround[gy, gx] = mp.Mz;
                        } else if (mp.Mz > zGround[gy, gx] + 4.0 && mp.Mz < zGround[gy, gx] + 35.0) {
                            grid[gy, gx] = 'b';
                            zTop[gy, gx] = mp.Mz;
                        }
                    } else if (grid[gy, gx] != '.' && zGround[gy, gx] > mp.Mz + 4.5 && zGround[gy, gx] < mp.Mz + 30.0) {
                        zGround[gy, gx] = mp.Mz;
                    }
                    // If recessed doorway/cave entrance has no walkable neighbor at matching elevation, bridge ONLY to the single closest same-elevation neighbor!
                    if (grid[gy, gx] != '.') {
                        bool hasWalkNb = false;
                        int bestNx = -1, bestNy = -1; double bestDz = 4.0;
                        for (int dy = -1; dy <= 1; dy++) {
                            for (int dx = -1; dx <= 1; dx++) {
                                if (dx == 0 && dy == 0) continue;
                                int nx = gx + dx, ny = gy + dy;
                                if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
                                if (grid[ny, nx] != '.' && zGround[ny, nx] > -500 && Math.Abs(zGround[ny, nx] - mp.Mz) <= 4.5) { hasWalkNb = true; break; }
                                if (grid[ny, nx] == '.' && zGround[ny, nx] > -500) {
                                    double dz = Math.Abs(zGround[ny, nx] - mp.Mz);
                                    if (dz < bestDz) { bestDz = dz; bestNx = nx; bestNy = ny; }
                                }
                            }
                            if (hasWalkNb) break;
                        }
                        if (!hasWalkNb && bestNx >= 0) grid[bestNy, bestNx] = 'o';
                    }
                }

                // 9. Z-aware connected-component flood-fill (4-connected) & trapped doorway/terrace reconnection
                int[,] d4 = new int[,] { {1,0},{-1,0},{0,1},{0,-1} };
                int[,] d8 = new int[,] { {1,0},{-1,0},{0,1},{0,-1},{1,1},{-1,1},{1,-1},{-1,-1} };
                Func<int, int, double> CellZ = (gx, gy) => {
                    char ch = grid[gy, gx];
                    if ((ch == 'u' || ch == 's' || ch == 'b') && zTop[gy, gx] > -500) return zTop[gy, gx];
                    return zGround[gy, gx];
                };
                int[,] compId = new int[rows, cols];
                for (int gy = 0; gy < rows; gy++) for (int gx = 0; gx < cols; gx++) compId[gy, gx] = -1;
                var compSizes = new List<int>();
                var compCells = new List<List<int>>();
                var qBFS = new Queue<int>();
                for (int gy = 0; gy < rows; gy++) {
                    for (int gx = 0; gx < cols; gx++) {
                        if (grid[gy, gx] == '.' || compId[gy, gx] >= 0) continue;
                        int cid = compSizes.Count, cnt = 0;
                        var cells = new List<int>();
                        compId[gy, gx] = cid; qBFS.Enqueue(gy * cols + gx);
                        while (qBFS.Count > 0) {
                            int cur = qBFS.Dequeue(); cnt++; cells.Add(cur);
                            int cy = cur / cols, cx = cur % cols;
                            double czG = zGround[cy, cx], czT = zTop[cy, cx];
                            for (int d = 0; d < 4; d++) {
                                int nx = cx + d4[d,0], ny = cy + d4[d,1];
                                if (nx < 0 || nx >= cols || ny < 0 || ny >= rows || compId[ny, nx] >= 0 || grid[ny, nx] == '.') continue;
                                double nzG = zGround[ny, nx], nzT = zTop[ny, nx];
                                bool zOk = (czG > -500 && nzG > -500 && Math.Abs(czG - nzG) <= 5.6)
                                    || (czT > -500 && nzG > -500 && Math.Abs(czT - nzG) <= 5.6)
                                    || (czG > -500 && nzT > -500 && Math.Abs(czG - nzT) <= 5.6)
                                    || (czT > -500 && nzT > -500 && Math.Abs(czT - nzT) <= 5.6);
                                if (!zOk) continue;
                                compId[ny, nx] = cid; qBFS.Enqueue(ny * cols + nx);
                            }
                        }
                        compSizes.Add(cnt);
                        compCells.Add(cells);
                    }
                }
                int mainCid = -1, mainCnt = -1;
                for (int ci = 0; ci < compSizes.Count; ci++) { if (compSizes[ci] > mainCnt) { mainCnt = compSizes[ci]; mainCid = ci; } }

                // Reconnect any pin trapped in a recessed doorway/terrace pocket (<=240 cells) across a narrow Z-matched threshold!
                if (mainCid >= 0) {
                    foreach (var mp in hubPins) {
                        int px = Math.Max(0, Math.Min(cols - 1, (int)(mp.U / sp.CellSize)));
                        int py = Math.Max(0, Math.Min(rows - 1, (int)(mp.V / sp.CellSize)));
                        int pc = compId[py, px];
                        if (pc == mainCid) continue;
                        if (pc >= 0 && compSizes[pc] > 240) continue;
                        int bestSx = px, bestSy = py, bestTx = -1, bestTy = -1;
                        double bestScore = 1e9;
                        var srcList = (pc >= 0 && compCells[pc].Count > 0) ? compCells[pc] : new List<int> { py * cols + px };
                        foreach (int sc in srcList) {
                            int sx = sc % cols, sy = sc / cols;
                            double sz = (grid[sy, sx] != '.' && CellZ(sx, sy) > -500) ? CellZ(sx, sy) : mp.Mz;
                            for (int dy = -6; dy <= 6; dy++) {
                                for (int dx = -6; dx <= 6; dx++) {
                                    int tx = sx + dx, ty = sy + dy;
                                    if (tx < 0 || tx >= cols || ty < 0 || ty >= rows || compId[ty, tx] != mainCid) continue;
                                    double tz = CellZ(tx, ty);
                                    double dist = Math.Sqrt(dx * dx + dy * dy);
                                    double maxDz = Math.Max(5.4, dist * 2.4);
                                    if (tz < -500 || Math.Abs(tz - sz) > maxDz) continue;
                                    double score = dist + Math.Abs(tz - sz) * 0.35;
                                    if (dist <= 6.2 && score < bestScore) { bestScore = score; bestSx = sx; bestSy = sy; bestTx = tx; bestTy = ty; }
                                }
                            }
                        }
                        if (bestTx >= 0) {
                            double zA = (grid[bestSy, bestSx] != '.' && CellZ(bestSx, bestSy) > -500) ? CellZ(bestSx, bestSy) : mp.Mz;
                            double zB = CellZ(bestTx, bestTy);
                            int cx = bestSx, cy = bestSy;
                            int totSteps = Math.Max(1, Math.Abs(bestTx - bestSx) + Math.Abs(bestTy - bestSy));
                            int guardSteps = 0;
                            while ((cx != bestTx || cy != bestTy) && guardSteps++ < 16) {
                                if (Math.Abs(bestTx - cx) >= Math.Abs(bestTy - cy)) cx += Math.Sign(bestTx - cx);
                                else cy += Math.Sign(bestTy - cy);
                                double t = Math.Min(1.0, (double)guardSteps / totSteps);
                                double zInterp = zA + (zB - zA) * t;
                                if (grid[cy, cx] == '.') {
                                    grid[cy, cx] = 's';
                                    zGround[cy, cx] = zInterp;
                                    zTop[cy, cx] = zInterp;
                                }
                                compId[cy, cx] = mainCid;
                            }
                            if (pc >= 0) {
                                foreach (int sc in compCells[pc]) compId[sc / cols, sc % cols] = mainCid;
                            }
                        }
                    }
                }

                // Final playable flood-fill from verified hub portal/quest seeds (plus fallback SeedU/SeedV if walkable)
                bool[,] vis = new bool[rows, cols];
                qBFS.Clear();
                int sGx = Math.Max(0, Math.Min(cols - 1, (int)(sp.SeedU / sp.CellSize)));
                int sGy = Math.Max(0, Math.Min(rows - 1, (int)(sp.SeedV / sp.CellSize)));
                if (grid[sGy, sGx] != '.') { vis[sGy, sGx] = true; qBFS.Enqueue(sGy * cols + sGx); }
                foreach (var mp in hubPins) {
                    int gx = Math.Max(0, Math.Min(cols - 1, (int)(mp.U / sp.CellSize)));
                    int gy = Math.Max(0, Math.Min(rows - 1, (int)(mp.V / sp.CellSize)));
                    if (grid[gy, gx] != '.' && !vis[gy, gx]) { vis[gy, gx] = true; qBFS.Enqueue(gy * cols + gx); }
                }
                if (qBFS.Count == 0) { grid[sGy, sGx] = 'o'; vis[sGy, sGx] = true; qBFS.Enqueue(sGy * cols + sGx); }
                while (qBFS.Count > 0) {
                    int cur = qBFS.Dequeue();
                    int cy = cur / cols, cx = cur % cols;
                    for (int d = 0; d < 8; d++) {
                        int nx = cx + d8[d,0], ny = cy + d8[d,1];
                        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows || vis[ny, nx]) continue;
                        if (grid[ny, nx] == '.') continue;
                        vis[ny, nx] = true; qBFS.Enqueue(ny * cols + nx);
                    }
                }

                // Clamp submerged seabed Z and exclude decorative ultra-high spire roofs (>25m above ground) so all 64 Z-levels serve crisp playable elevation (~1m step)!
                double zClampFloor = (sp.WaterZ > 0) ? (sp.WaterZ - 4.0) : -9999;
                int walkCount = 0;
                double minValidZ = 1e9, maxGroundZ = -1e9, maxValidZ = -1e9;
                for (int gy = 0; gy < rows; gy++) {
                    for (int gx = 0; gx < cols; gx++) {
                        if (!vis[gy, gx]) { grid[gy, gx] = '.'; continue; }
                        walkCount++;
                        if (zGround[gy, gx] > -500) {
                            if (zClampFloor > -500 && zGround[gy, gx] < zClampFloor) zGround[gy, gx] = zClampFloor;
                            if (zGround[gy, gx] < minValidZ) minValidZ = zGround[gy, gx];
                            if (zGround[gy, gx] > maxGroundZ) maxGroundZ = zGround[gy, gx];
                        }
                    }
                }
                maxValidZ = maxGroundZ;
                for (int gy = 0; gy < rows; gy++) {
                    for (int gx = 0; gx < cols; gx++) {
                        char ch = grid[gy, gx];
                        if ((ch == 'u' || ch == 'b' || ch == 'j' || ch == 's') && zTop[gy, gx] > -500) {
                            if (zClampFloor > -500 && zTop[gy, gx] < zClampFloor) zTop[gy, gx] = zClampFloor;
                            if (zTop[gy, gx] <= maxGroundZ + 22.0 && zTop[gy, gx] > maxValidZ) maxValidZ = zTop[gy, gx];
                        }
                    }
                }

                int pinsReachable = 0;
                foreach (var mp in hubPins) {
                    int gx = Math.Max(0, Math.Min(cols - 1, (int)(mp.U / sp.CellSize)));
                    int gy = Math.Max(0, Math.Min(rows - 1, (int)(mp.V / sp.CellSize)));
                    bool ok = false;
                    for (int dy = -3; dy <= 3 && !ok; dy++)
                        for (int dx = -3; dx <= 3; dx++) {
                            int nx = gx + dx, ny = gy + dy;
                            if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && grid[ny, nx] != '.') { ok = true; break; }
                        }
                    if (ok) pinsReachable++;
                }

                double zBase = Math.Floor(minValidZ);
                double zSpan = Math.Max(1.0, maxValidZ - zBase);
                double zStep = Math.Max(0.5, Math.Ceiling((zSpan / 62.0) * 4.0) / 4.0);

                double bxUncropped = sp.BxC - sp.Ax * sp.CropX;
                jsonOut.AppendFormat("  \"{0}\": {{\n", EscJson(sp.Name));
                jsonOut.AppendFormat("    \"slug\": \"{0}\", \"width\": {1}, \"height\": {2}, \"crop_X\": {3},\n", sp.Slug, sp.Width, sp.Height, sp.CropX);
                jsonOut.AppendFormat("    \"calibration\": {{ \"ax\": {0:F5}, \"bx\": {1:F2}, \"ay\": {2:F5}, \"by\": {3:F2} }},\n", sp.Ax, bxUncropped, sp.Ay, sp.ByC);
                jsonOut.AppendFormat("    \"stats\": {{ \"walkableCells\": {0}, \"zMin\": {1:F1}, \"zMax\": {2:F1}, \"buildings\": {3}, \"bridges\": {4}, \"stairs\": {5}, \"physWalls\": {6}, \"pinsTotal\": {7}, \"pinsReachable\": {8}, \"triSamples\": {9} }},\n",
                    walkCount, minValidZ, maxValidZ, cntBldg, cntBridge, cntStair, cntPhys, hubPins.Count, pinsReachable, totalTriSamples);
                jsonOut.AppendFormat("    \"navGrid\": {{\n      \"cellSize\": {0}, \"cols\": {1}, \"rows\": {2}, \"zBase\": {3:F1}, \"zStep\": {4:F2}, \"is3D\": true,\n", sp.CellSize, cols, rows, zBase, zStep);
                jsonOut.AppendLine("      \"grid\": [");
                for (int gy = 0; gy < rows; gy++) {
                    var rowChars = new char[cols];
                    for (int gx = 0; gx < cols; gx++) rowChars[gx] = grid[gy, gx];
                    jsonOut.AppendFormat("        \"{0}\"{1}\n", new string(rowChars), (gy < rows - 1 ? "," : ""));
                }
                jsonOut.AppendLine("      ],");
                jsonOut.AppendLine("      \"zGrid\": [");
                for (int gy = 0; gy < rows; gy++) {
                    var zc = new char[cols];
                    for (int gx = 0; gx < cols; gx++) zc[gx] = (grid[gy, gx] == '.' || zGround[gy, gx] < -500) ? '.' : EncodeZ(zGround[gy, gx], zBase, zStep);
                    jsonOut.AppendFormat("        \"{0}\"{1}\n", new string(zc), (gy < rows - 1 ? "," : ""));
                }
                jsonOut.AppendLine("      ],");
                jsonOut.AppendLine("      \"zTopGrid\": [");
                for (int gy = 0; gy < rows; gy++) {
                    var zc = new char[cols];
                    for (int gx = 0; gx < cols; gx++) {
                        char ch = grid[gy, gx];
                        zc[gx] = ((ch == 'u' || ch == 'b' || ch == 'j' || ch == 's') && zTop[gy, gx] > -500) ? EncodeZ(zTop[gy, gx], zBase, zStep) : '.';
                    }
                    jsonOut.AppendFormat("        \"{0}\"{1}\n", new string(zc), (gy < rows - 1 ? "," : ""));
                }
                jsonOut.AppendLine("      ]");
                jsonOut.AppendLine("    },");
                jsonOut.AppendLine("    \"pins\": [");
                for (int pi = 0; pi < hubPins.Count; pi++) {
                    var mp = hubPins[pi];
                    jsonOut.AppendFormat("      {{ \"name\": \"{0}\", \"type\": {1}, \"u\": {2:F1}, \"v\": {3:F1}, \"disp_U\": {4:F1}, \"disp_V\": {5:F1}, \"mx\": {6:F1}, \"my\": {7:F1}, \"oz\": {8:F1}, \"snapped\": {9} }}{10}\n",
                        EscJson(mp.Name), mp.NoteType, mp.U, mp.V, mp.DispU, mp.DispV, mp.Mx, mp.My, mp.Mz, mp.Snapped ? "true" : "false", (pi < hubPins.Count - 1 ? "," : ""));
                }
                jsonOut.AppendLine("    ]");
                jsonOut.AppendFormat("  }}{0}\n", (si < specs.Length - 1 ? "," : ""));

                log.AppendFormat("[3D-HI-RES] {0,-14} | {1}x{2} (cs={3}px) | walk={4,5} | z=[{5:F1}..{6:F1}m] (step={7:F2}m) | bldg={8} br={9} st={10} phys={11} | pins={12}/{13} | tris={14}\n",
                    sp.Name, cols, rows, sp.CellSize, walkCount, minValidZ, maxValidZ, zStep, cntBldg, cntBridge, cntStair, cntPhys, pinsReachable, hubPins.Count, totalTriSamples);

                if (!string.IsNullOrEmpty(previewDir) && File.Exists(sp.ImagePath)) {
                    Directory.CreateDirectory(previewDir);
                    using (var srcBmp = new Bitmap(sp.ImagePath))
                    using (var dstBmp = new Bitmap(sp.Width, sp.Height, PixelFormat.Format32bppArgb))
                    using (var g = Graphics.FromImage(dstBmp)) {
                        g.DrawImage(srcBmp, 0, 0, sp.Width, sp.Height);
                        for (int gy = 0; gy < rows; gy++) {
                            for (int gx = 0; gx < cols; gx++) {
                                char c = grid[gy, gx];
                                Color col;
                                if (c == '.') col = Color.FromArgb(115, 220, 38, 38);
                                else if (c == 'o') col = Color.FromArgb(55, 34, 197, 94);
                                else if (c == 'r') col = Color.FromArgb(45, 134, 239, 172);
                                else if (c == 'w') col = Color.FromArgb(95, 14, 165, 233);
                                else if (c == 'u') col = Color.FromArgb(120, 168, 85, 247);
                                else if (c == 's') col = Color.FromArgb(150, 250, 204, 21);
                                else if (c == 'j') col = Color.FromArgb(115, 249, 115, 22);
                                else if (c == 'b') col = Color.FromArgb(125, 34, 211, 238);
                                else col = Color.FromArgb(145, 234, 179, 8);
                                using (var br = new SolidBrush(col))
                                    g.FillRectangle(br, gx * sp.CellSize, gy * sp.CellSize, sp.CellSize, sp.CellSize);
                            }
                        }
                        string outPng = Path.Combine(previewDir, "navgrid_3d_" + sp.Slug + "_" + previewSuffix + ".png");
                        dstBmp.Save(outPng, ImageFormat.Png);
                    }
                }
            }

            log.AppendFormat("Havok Collision Cache: 0x66 meshes={0}, 0x04 prim boxes={1}, non-collidable skipped={2}\n", havok66Loaded, primBoxLoaded, nonCollidableSkipped);
            jsonOut.AppendLine("}");
            File.WriteAllText(outJson, jsonOut.ToString(), new UTF8Encoding(false));
        }
        } finally {
            foreach (var fs in cellFsByReg.Values) fs.Dispose();
        }
        return log.ToString();
    }
}
'@

Add-Type -TypeDefinition $csCode -ReferencedAssemblies System.Drawing

$calPath = Join-Path $root "wiki_exports\hub_calibrations.json"
$iconSnaps = New-Object 'System.Collections.Generic.Dictionary[string, System.Collections.Generic.List[double[]]]'
if (Test-Path $calPath) {
    $calArr = Get-Content $calPath -Raw | ConvertFrom-Json
    foreach ($c in $calArr) {
        $lst = New-Object 'System.Collections.Generic.List[double[]]'
        foreach ($fld in @("detected_doors", "detected_raids", "detected_exits", "detected_gates")) {
            if ($c.$fld) {
                foreach ($pt in $c.$fld) { $lst.Add([double[]]@([double]$pt.u, [double]$pt.v)) }
            }
        }
        $iconSnaps[$c.hub] = $lst
    }
}

$allSpecs = @(
    (New-Object Hub3DSpec -Property @{
        Name="Marketplace"; Slug="marketplace"; ImagePath=(Join-Path $root "Images\Maps\marketplace_3d_ortho.jpg");
        Width=810; Height=695; CropX=150; CellSize=5;
        Bx0=0x2C; Bx1=0x2F; By0=0xCC; By1=0xCF;
        Ax=0.51068; BxC=7124.74; Ay=-0.50288; ByC=33175.45;
        WaterZ=0; LavaZ=0; SeedU=410; SeedV=550;
        HullXY=[double[]]@(275,92, 422,95, 456,152, 535,198, 604,240, 718,286, 726,405, 622,435, 616,520, 538,535, 470,588, 345,588, 235,578, 166,540, 155,465, 100,435, 102,378, 155,362, 146,298, 156,200, 212,145)
    }),
    (New-Object Hub3DSpec -Property @{
        Name="Harbor"; Slug="harbor"; ImagePath=(Join-Path $root "Images\Maps\harbor_3d_ortho.jpg");
        Width=1033; Height=778; CropX=151; CellSize=5;
        Bx0=0x3E; Bx1=0x42; By0=0xC0; By1=0xC4;
        Ax=0.66048; BxC=9979.01; Ay=-0.66430; ByC=31378.02;
        WaterZ=143.1; LavaZ=0; SeedU=648; SeedV=552;
        HullXY=[double[]]@(540,26, 755,26, 855,70, 988,95, 992,685, 870,715, 715,720, 655,745, 430,705, 380,625, 370,495, 340,445, 348,385, 368,305, 415,248, 475,215, 530,140)
    }),
    (New-Object Hub3DSpec -Property @{
        Name="House Jorasco"; Slug="house_jorasco"; ImagePath=(Join-Path $root "Images\Maps\house_jorasco_3d_ortho.jpg");
        Width=659; Height=554; CropX=151; CellSize=6;
        Bx0=0x45; Bx1=0x49; By0=0xC3; By1=0xC7;
        Ax=0.61139; BxC=11196.59; Ay=-0.60307; ByC=31843.08;
        WaterZ=0; LavaZ=0; SeedU=315; SeedV=355;
        HullXY=[double[]]@(290,4, 368,4, 450,28, 518,128, 495,215, 455,275, 530,305, 612,378, 605,460, 530,515, 342,522, 230,480, 62,412, 60,260, 122,192, 230,232, 232,155)
    }),
    (New-Object Hub3DSpec -Property @{
        Name="The Twelve"; Slug="the_twelve"; ImagePath=(Join-Path $root "Images\Maps\the_twelve_3d_ortho.jpg");
        Width=1033; Height=778; CropX=151; CellSize=6;
        Bx0=0x34; Bx1=0x38; By0=0xB7; By1=0xBB;
        Ax=0.64938; BxC=8384.94; Ay=-0.63563; ByC=29931.99;
        WaterZ=0; LavaZ=133.8; LavaCx=8718.0; LavaCy=29700.0; LavaRad=68.0; SeedU=525; SeedV=215;
        HullXY=[double[]]@(385,75, 595,75, 715,165, 810,285, 775,435, 665,555, 485,605, 320,565, 165,525, 160,465, 220,330, 305,195, 370,130)
    }),
    (New-Object Hub3DSpec -Property @{
        Name="House Phiarlan"; Slug="house_phiarlan"; ImagePath=(Join-Path $root "Images\Maps\house_phiarlan_3d_ortho.jpg");
        Width=659; Height=565; CropX=151; CellSize=5;
        Bx0=72; Bx1=75; By0=193; By1=196;
        Ax=0.55721; BxC=11641.01; Ay=-0.55863; ByC=31340.74;
        WaterZ=0; LavaZ=0; SeedU=305; SeedV=260;
        HullXY=[double[]]@(110,10, 485,10, 560,120, 625,250, 610,435, 465,520, 120,535, 60,430, 45,250, 65,95)
    }),
    (New-Object Hub3DSpec -Property @{
        Name="House Deneith"; Slug="house_deneith"; ImagePath=(Join-Path $root "Images\Maps\house_deneith_3d_ortho.jpg");
        Width=859; Height=631; CropX=151; CellSize=6;
        Bx0=67; Bx1=71; By0=192; By1=196;
        Ax=0.54661; BxC=10801.99; Ay=-0.55046; ByC=31268.21;
        WaterZ=141.0; WaterMinX=11200.0; LavaZ=0; SeedU=330; SeedV=455;
        HullXY=[double[]]@(45,70, 775,65, 845,215, 780,355, 515,430, 465,595, 130,590, 95,380, 28,310)
    }),
    (New-Object Hub3DSpec -Property @{
        Name="House Kundarak"; Slug="house_kundarak"; ImagePath=(Join-Path $root "Images\Maps\house_kundarak_3d_ortho.jpg");
        Width=1009; Height=886; CropX=151; CellSize=6;
        Bx0=72; Bx1=76; By0=190; By1=193;
        Ax=0.55646; BxC=11583.01; Ay=-0.56512; ByC=30919.71;
        WaterZ=143.6; WaterMinX=11998.0; WaterMinY=30555.0; WaterMaxY=30815.0; LavaZ=0; SeedU=425; SeedV=520;
        HullXY=[double[]]@(410,120, 880,120, 915,335, 855,510, 655,545, 585,685, 455,685, 360,645, 225,650, 200,565, 235,440, 315,345)
    }),
    (New-Object Hub3DSpec -Property @{
        Name="House Cannith"; Slug="house_cannith"; ImagePath=(Join-Path $root "Images\Maps\house_cannith_3d_ortho.jpg");
        Width=859; Height=795; CropX=151; CellSize=6;
        Bx0=88; Bx1=91; By0=197; By1=201;
        Ax=0.57503; BxC=14129.25; Ay=-0.57958; ByC=32114.45;
        MinEntityZ=175.0; MaxEntityZ=900.0; MaxWalkZ=258.0; MinTerrainZ=175.0; IsSkyHub=$true;
        WaterZ=0; LavaZ=0; SeedU=305; SeedV=350;
        HullXY=[double[]]@(155,155, 495,120, 665,245, 675,565, 515,675, 215,660, 145,515)
    }),
    (New-Object Hub3DSpec -Property @{
        Name="Korthos"; Slug="korthos_village"; ImagePath=(Join-Path $root "Images\Maps\korthos_village_3d_ortho.jpg");
        Width=659; Height=538; CropX=151; CellSize=5;
        Bx0=102; Bx1=105; By0=138; By1=140;
        Ax=0.42831; BxC=16492.83; Ay=-0.41923; ByC=22420.35;
        MinEntityZ=170.0; MinTerrainZ=180.0;
        WaterZ=206.8; LavaZ=0; SeedU=265; SeedV=315;
        HullXY=[double[]]@(75,70, 565,120, 610,415, 365,485, 255,485, 130,415, 60,295)
    }),
    (New-Object Hub3DSpec -Property @{
        Name="Lordsmarch Plaza"; Slug="lordsmarch"; ImagePath=(Join-Path $root "Images\Maps\lordsmarch_3d_ortho.jpg");
        Width=279; Height=255; CropX=151; CellSize=3;
        Bx0=74; Bx1=76; By0=218; By1=220;
        Ax=0.66667; BxC=11993.28; Ay=-0.68519; ByC=35205.87;
        WaterZ=0; LavaZ=0; SeedU=135; SeedV=125;
        HullXY=[double[]]@(10,20, 260,20, 260,242, 10,242)
    }),
    (New-Object Hub3DSpec -Property @{
        Name="Gatekeeper's Grove"; Slug="gatekeepers_grove"; ImagePath=(Join-Path $root "Images\Maps\gatekeepers_grove_3d_ortho.jpg");
        Width=459; Height=490; CropX=151; CellSize=4;
        Bx0=165; Bx1=167; By0=177; By1=179;
        Ax=0.45413; BxC=26538.21; Ay=-0.47426; ByC=28660.83;
        WaterZ=0; LavaZ=0; SeedU=250; SeedV=200;
        HullXY=[double[]]@(65,30, 420,40, 445,255, 345,455, 135,455, 35,280)
    }),
    (New-Object Hub3DSpec -Property @{
        Name="Sharn"; Slug="sharn"; ImagePath=(Join-Path $root "Images\Maps\sharn_3d_ortho.jpg");
        Width=609; Height=410; CropX=151; CellSize=5;
        Bx0=195; Bx1=199; By0=234; By1=236;
        Ax=0.56800; BxC=31366.50; Ay=-0.58000; ByC=37791.00;
        MinEntityZ=605.0; MaxEntityZ=700.0; MaxWalkZ=666.0; MinTerrainZ=605.0; IsSkyHub=$true;
        WaterZ=0; LavaZ=0; SeedU=470; SeedV=270;
        HullXY=[double[]]@(18,45, 598,45, 598,375, 18,375)
    }),
    (New-Object Hub3DSpec -Property @{
        Name="Eveningstar"; Slug="eveningstar"; ImagePath=(Join-Path $root "Images\Maps\eveningstar_3d_ortho.jpg");
        Region=2; Width=1059; Height=1265; CropX=151; CellSize=8;
        Bx0=124; Bx1=129; By0=129; By1=135;
        Ax=0.71070; BxC=19872.42; Ay=-0.70902; ByC=21570.19;
        MinEntityZ=150.0; MinTerrainZ=155.0;
        WaterZ=188.6; LavaZ=0; SeedU=400; SeedV=580;
        HullXY=[double[]]@(85,125, 920,125, 920,420, 725,940, 520,1150, 345,1150, 120,975, 85,540)
    })
)

if ($Hubs -ieq "All") {
    $runSpecs = [Hub3DSpec[]]$allSpecs
} else {
    $wantSet = $Hubs -split "," | ForEach-Object { $_.Trim() }
    $runSpecs = [Hub3DSpec[]]($allSpecs | Where-Object { $wantSet -contains $_.Name })
}
Write-Output ([Hub3DBaker]::BakeAll($DdoDir, $runSpecs, $iconSnaps, $OutJson, $PreviewDir, $PreviewSuffix))
