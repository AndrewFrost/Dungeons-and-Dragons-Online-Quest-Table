# Full-Featured Havok 0x66 3D Explorer v3 + Tight Wall-Hugging Shadow + Pin-Free Raw .dat Exterior
# Batch-frames all 13 hubs directly into Images/Maps/<slug>_3d_ortho.jpg and generates visual inspection montages.
param(
    [string]$DdoDir = "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
    [string]$ArtDir = "",
    [string]$RawMapDir = "",
    [string]$Hubs = "All"
)

$ErrorActionPreference = "Stop"
if (-not (Test-Path $DdoDir)) { $DdoDir = "D:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online" }
$repoRoot = Split-Path -Parent $PSScriptRoot
if (-not $ArtDir) { throw "Specify -ArtDir pointing to the directory containing ddo_3d_ortho_*_raw.png" }
if (-not $RawMapDir) { $RawMapDir = Join-Path $ArtDir "scratch\raw_dat_maps" }

$bakeSrc = [IO.File]::ReadAllText((Join-Path $repoRoot "Scripts\bake_3d_hub_navgrids.ps1"))
$i0 = $bakeSrc.IndexOf("using System;")
$i1 = $bakeSrc.IndexOf("public class Hub3DSpec")
$datClass = "using System.Linq;`nusing System.Runtime.InteropServices;`n" + $bakeSrc.Substring($i0, $i1 - $i0)

$cs = $datClass + @'
public class HavokHubCfg {
    public string Name, Slug;
    public int Region = 1;
    public int OutW, OutH;
    public double OrigW, OrigH;
    public int Bx0, Bx1, By0, By1;
    public double Ax, BxC, Ay, ByC;
    public double WaterZ = -1.0;
    public double WaterMinX = -1e9, WaterMaxX = 1e9, WaterMinY = -1e9, WaterMaxY = 1e9;
    public double MinEntityZ = 30.0, MaxEntityZ = 500.0, MaxWalkZ = 500.0;
    public bool IsSkyHub = false;
    public string RawDatMapFile;
    public int MapOrigBx, MapOrigBy;
    public double MapOrigPxX, MapOrigPxY, MapPxPerM = 1.5;
    public string RawOrthoPng, OutJpgPath, OutPngPreview;
    public double CellM = 1.6;
    public double[][] ExtraSeedsWorld;
}

public class HavokEntV3 {
    public string Role, Name; public uint Did; public double Mx, My, Mz;
    public double[] Q, Sc;
}

public class HavokAll13Framer {
    static int ReadVarInt66(byte[] b, ref int p) {
        int v = b[p++];
        if ((v & 0x80) != 0) {
            if ((v & 0x40) != 0) v = ((v & 0x3F) << 24) | (b[p++] << 16) | (b[p++] << 8) | b[p++];
            else v = ((v & 0x7F) << 8) | b[p++];
        }
        return v;
    }

    static Tuple<float[], ushort[]> ParseHavok66(byte[] raw) {
        if (raw == null || raw.Length < 20) return null;
        int p = 0; int vc = ReadVarInt66(raw, ref p);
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
        return Tuple.Create(pos, idx);
    }

    static bool SliceTriAtZ(double u0, double v0, double z0, double u1, double v1, double z1, double u2, double v2, double z2, double zp,
                            out double au, out double av, out double bu, out double bv) {
        au = av = bu = bv = 0;
        int cnt = 0;
        double[] eu = new double[2], ev = new double[2];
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

    static void UpdateWalkableDeckZ(ref double zCur, double zp) {
        if (zCur < -500) zCur = zp;
        else if (zp < zCur - 3.2) zCur = zp;
        else if (zp > zCur && zp <= zCur + 3.2) zCur = zp;
    }

    static void RotateByQuat(double qw, double qx, double qy, double qz, double vx, double vy, double vz, out double rx, out double ry, out double rz) {
        double tx = 2.0 * (qy * vz - qz * vy);
        double ty = 2.0 * (qz * vx - qx * vz);
        double tz = 2.0 * (qx * vy - qy * vx);
        rx = vx + qw * tx + (qy * tz - qz * ty);
        ry = vy + qw * ty + (qz * tx - qx * tz);
        rz = vz + qw * tz + (qx * ty - qy * tx);
    }

    static bool ReadScale213(byte[] b21, int start, int end, out double sx, out double sy, out double sz) {
        sx = sy = sz = 1.0;
        for (int p = start; p <= end - 20; p++) {
            if (b21[p]==0x13 && b21[p+1]==0x02 && b21[p+2]==0x00 && b21[p+3]==0x00 &&
                b21[p+4]==0x13 && b21[p+5]==0x02 && b21[p+6]==0x00 && b21[p+7]==0x00) {
                float a = BitConverter.ToSingle(b21, p + 8);
                float b = BitConverter.ToSingle(b21, p + 12);
                float c = BitConverter.ToSingle(b21, p + 16);
                if (!float.IsNaN(a) && a > 0.02f && a < 60f && !float.IsNaN(b) && b > 0.02f && b < 60f && !float.IsNaN(c) && c > 0.02f && c < 60f) {
                    sx = a; sy = b; sz = c; return true;
                }
            }
        }
        return false;
    }

    static string ClassifyRole(string ename) {
        string lo = ename.ToLowerInvariant();
        if (lo.Contains("water_physics") || lo.Contains("water_volume")) return "ignore";
        if (lo.Contains("invisible") || lo.Contains("collision") || lo.Contains("physics") ||
            lo.Contains("blocker") || lo.Contains("barrier") || lo.Contains("clip") || lo.Contains("killplane"))
            return "phys";
        if ((lo.Contains("light") && !lo.Contains("lighthouse")) || lo.Contains("fx_") || lo.Contains("ls_") || lo.Contains("sound") ||
            lo.Contains("audio") || lo.Contains("fog") || lo.Contains("sky") || lo.Contains("decal") ||
            lo.Contains("emitter") || lo.Contains("particle") || lo.Contains("glow") || lo.Contains("lensflare") ||
            lo.Contains("trigger") || lo.Contains("volume") || lo.Contains("occlud") || lo.Contains("nodraw") ||
            lo.Contains("proxy") || lo.Contains("tree") || lo.Contains("bush") || lo.Contains("foliage") ||
            lo.Contains("plant") || lo.Contains("shrub") || lo.Contains("grass") || lo.Contains("flower") ||
            lo.Contains("ivy") || lo.Contains("banner") || lo.Contains("flag") || lo.Contains("lamp") ||
            lo.Contains("torch") || lo.Contains("brazier") || lo.Contains("sign") || lo.Contains("rope") ||
            lo.Contains("chain") || lo.Contains("barrel") || lo.Contains("crate") || lo.Contains("box") ||
            lo.Contains("table") || lo.Contains("chair") || lo.Contains("bench") || lo.Contains("cart") ||
            lo.Contains("wagon") || lo.Contains("awning") || lo.Contains("canopy") || lo.Contains("market_tent") ||
            lo.Contains("stall") || lo.Contains("tent") || lo.Contains("sail") || lo.Contains("ship") ||
            lo.Contains("boat") || lo.Contains("galleon") || lo.Contains("fountain_water") ||
            lo.Contains("gearset") || lo.Contains("_gear_") || lo.Contains("cloth_") || lo.Contains("hanging_") ||
            lo.Contains("crane") || lo.Contains("floating") || lo.Contains("door_") || lo.Contains("event_festival_") ||
            lo.Contains("mv_dayfile") || lo.Contains("seagull") || lo.Contains("frill_killer") || lo.Contains("depthcarve"))
            return "ignore";
        if (lo.Contains("stair") || lo.Contains("ramp") || lo.Contains("steps")) return "stair";
        if (lo.Contains("bridge") || lo.Contains("pier") || lo.Contains("dock") || lo.Contains("catwalk") ||
            lo.Contains("walkway") || lo.Contains("overpass") || lo.Contains("wharf") || lo.Contains("jetty") ||
            lo.Contains("boardwalk") || lo.Contains("causeway") || lo.Contains("aqueduct")) return "bridge";
        if (lo.Contains("platform") || lo.Contains("plaza") || lo.Contains("deck") || lo.Contains("terrace") ||
            lo.Contains("road") || lo.Contains("street") || lo.Contains("sidewalk") || lo.Contains("cobble") ||
            lo.Contains("paving") || lo.Contains("courtyard") || lo.Contains("riser") || lo.Contains("balcony") ||
            lo.Contains("landing") || lo.Contains("overlook")) return "platform";
        if (lo.Contains("buttress") || lo.Contains("butress") || lo.Contains("spire"))
            return "walk_under";
        return "solid";
    }

    static double[,] ChamferDist(bool[,] mask, int H, int W) {
        var d = new double[H, W];
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) d[y, x] = mask[y, x] ? 0.0 : 9999.0;
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
            double v = d[y, x];
            if (x > 0) v = Math.Min(v, d[y, x - 1] + 1.0);
            if (y > 0) v = Math.Min(v, d[y - 1, x] + 1.0);
            if (x > 0 && y > 0) v = Math.Min(v, d[y - 1, x - 1] + 1.4142);
            if (x + 1 < W && y > 0) v = Math.Min(v, d[y - 1, x + 1] + 1.4142);
            d[y, x] = v;
        }
        for (int y = H - 1; y >= 0; y--) for (int x = W - 1; x >= 0; x--) {
            double v = d[y, x];
            if (x + 1 < W) v = Math.Min(v, d[y, x + 1] + 1.0);
            if (y + 1 < H) v = Math.Min(v, d[y + 1, x] + 1.0);
            if (x + 1 < W && y + 1 < H) v = Math.Min(v, d[y + 1, x + 1] + 1.4142);
            if (x > 0 && y + 1 < H) v = Math.Min(v, d[y + 1, x - 1] + 1.4142);
            d[y, x] = v;
        }
        return d;
    }

    static double[,] BoxBlur(double[,] src, int H, int W, int rad) {
        var tmp = new double[H, W];
        var dst = new double[H, W];
        for (int y = 0; y < H; y++) {
            double acc = 0; int cnt = 0;
            for (int x = 0; x <= Math.Min(W - 1, rad); x++) { acc += src[y, x]; cnt++; }
            for (int x = 0; x < W; x++) {
                tmp[y, x] = acc / cnt;
                int addX = x + rad + 1, remX = x - rad;
                if (addX < W) { acc += src[y, addX]; cnt++; }
                if (remX >= 0) { acc -= src[y, remX]; cnt--; }
            }
        }
        for (int x = 0; x < W; x++) {
            double acc = 0; int cnt = 0;
            for (int y = 0; y <= Math.Min(H - 1, rad); y++) { acc += tmp[y, x]; cnt++; }
            for (int y = 0; y < H; y++) {
                dst[y, x] = acc / cnt;
                int addY = y + rad + 1, remY = y - rad;
                if (addY < H) { acc += tmp[addY, x]; cnt++; }
                if (remY >= 0) { acc -= tmp[remY, x]; cnt--; }
            }
        }
        return dst;
    }

    static void SaveJpeg(Bitmap bmp, string path, long quality) {
        var enc = ImageCodecInfo.GetImageEncoders().First(c => c.FormatID == ImageFormat.Jpeg.Guid);
        using (var ep = new EncoderParameters(1)) {
            ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, quality);
            bmp.Save(path, enc, ep);
        }
    }

    public static void Run(string ddoDir, HavokHubCfg[] hubs) {
        var cellByReg = new Dictionary<int, TurbineDat3D>();
        var cellFsByReg = new Dictionary<int, FileStream>();
        foreach (int reg in new int[] { 1, 2 }) {
            string p = Path.Combine(ddoDir, "client_cell_" + reg + ".dat");
            if (File.Exists(p)) {
                var td = TurbineDat3D.Open(p);
                cellByReg[reg] = td;
                cellFsByReg[reg] = File.Open(td.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            }
        }
        var gen = TurbineDat3D.Open(Path.Combine(ddoDir, "client_general.dat"));
        var logic = TurbineDat3D.Open(Path.Combine(ddoDir, "client_gamelogic.dat"));
        var loc = TurbineDat3D.Open(Path.Combine(ddoDir, "client_local_English.dat"));

        try {
        using (var gFs = File.Open(gen.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var lFs = File.Open(logic.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {

            // Collect ALL outdoor Region 1-4 pin positions (0xFB + 0xDB + 0x9B) from 0x0E000006, 0x0E010000, 0x0E010001
            var pinsByReg = new Dictionary<int, List<double[]>>();
            for (int r = 1; r <= 4; r++) pinsByReg[r] = new List<double[]>();
            foreach (uint pinDid in new uint[] { 0x0E000006u, 0x0E010000u, 0x0E010001u }) {
                var b06 = gen.ReadDid(gFs, pinDid);
                if (b06 == null) continue;
                for (int i = 48; i <= b06.Length - 28; i++) {
                    if (b06[i+3] == 0x25 && b06[i+2] <= 0x05 && loc.ByDid.ContainsKey(BitConverter.ToUInt32(b06, i))) {
                        int pHit = -1;
                        int r0 = i - 0x3B;
                        for (int off = -3; off <= 3; off++) {
                            int p = r0 + off;
                            if (p >= 0 && p + 18 < b06.Length && b06[p] == 0xFB && b06[p+1] >= 1 && b06[p+1] <= 4) { pHit = p; break; }
                        }
                        if (pHit < 0) {
                            int rDB = i - 0x2B;
                            for (int off = -1; off <= 1; off++) {
                                int p = rDB + off;
                                if (p >= 0 && p + 18 < b06.Length && (b06[p] == 0xDB || b06[p] == 0x9B) && b06[p+1] >= 1 && b06[p+1] <= 4 && b06[p+4] == 0 && b06[p+5] == 0) {
                                    pHit = p; break;
                                }
                            }
                        }
                        if (pHit < 0) continue;
                        int reg = b06[pHit+1], bx = b06[pHit+2], by = b06[pHit+3];
                        float fx = BitConverter.ToSingle(b06, pHit+6), fy = BitConverter.ToSingle(b06, pHit+10), fz = BitConverter.ToSingle(b06, pHit+14);
                        if (!float.IsNaN(fx) && fx >= -10 && fx <= 170 && fy >= -10 && fy <= 170 && fz >= -50 && fz <= 800)
                            pinsByReg[reg].Add(new double[] { bx*160.0 + fx, by*160.0 + fy, fz });
                        i += 16;
                    }
                }
            }

            // Shared Havok 0x66 collision mesh cache across all 13 hubs!
            var meshCache = new Dictionary<uint, List<Tuple<float[], ushort[]>>>();
            var physCache = new Dictionary<uint, List<Tuple<float[], ushort[]>>>();
            Func<uint, bool, List<Tuple<float[], ushort[]>>> loadEnt = (d47, isPhys) => {
                var cache = isPhys ? physCache : meshCache;
                List<Tuple<float[], ushort[]>> list;
                if (cache.TryGetValue(d47, out list)) return list;
                list = new List<Tuple<float[], ushort[]>>();
                var b47 = logic.ReadDid(lFs, d47);
                if (b47 != null) {
                    var seen66 = new HashSet<uint>();
                    var seen04 = new HashSet<uint>();
                    for (int j = 4; j <= b47.Length - 4; j++) {
                        uint v1f = BitConverter.ToUInt32(b47, j);
                        if ((v1f >> 24) == 0x1F && gen.ByDid.ContainsKey(v1f)) {
                            var b1f = gen.ReadDid(gFs, v1f); if (b1f == null) continue;
                            for (int k = 4; k <= b1f.Length - 4; k++) {
                                uint v04 = BitConverter.ToUInt32(b1f, k);
                                if ((v04 >> 24) == 0x04 && gen.ByDid.ContainsKey(v04) && seen04.Add(v04)) {
                                    var b04 = gen.ReadDid(gFs, v04); if (b04 == null) continue;
                                    bool got66 = false;
                                    for (int m = 4; m <= b04.Length - 4; m++) {
                                        uint v66 = BitConverter.ToUInt32(b04, m);
                                        if ((v66 >> 24) == 0x66 && gen.ByDid.ContainsKey(v66) && seen66.Add(v66)) {
                                            var hk = ParseHavok66(gen.ReadDid(gFs, v66));
                                            if (hk != null) { list.Add(hk); got66 = true; }
                                        }
                                    }
                                    if (!got66 && isPhys && b04.Length >= 48) {
                                        int ap = b04.Length - 37;
                                        float x0 = BitConverter.ToSingle(b04, ap), y0 = BitConverter.ToSingle(b04, ap+4), z0 = BitConverter.ToSingle(b04, ap+8);
                                        float x1 = BitConverter.ToSingle(b04, ap+12), y1 = BitConverter.ToSingle(b04, ap+16), z1 = BitConverter.ToSingle(b04, ap+20);
                                        if (!float.IsNaN(x0) && !float.IsNaN(x1) && x0 < x1 && y0 < y1 && z0 < z1 &&
                                            Math.Abs(x0) <= 250 && Math.Abs(x1) <= 250 && Math.Abs(y0) <= 250 && Math.Abs(y1) <= 250 && Math.Abs(z0) <= 250 && Math.Abs(z1) <= 250) {
                                            list.Add(Tuple.Create(
                                                new float[] { x0,y0,z0, x1,y0,z0, x1,y1,z0, x0,y1,z0, x0,y0,z1, x1,y0,z1, x1,y1,z1, x0,y1,z1 },
                                                new ushort[] { 0,1,2, 0,2,3, 4,6,5, 4,7,6, 0,5,1, 0,4,5, 2,7,3, 2,6,7, 0,3,7, 0,7,4, 1,5,6, 1,6,2 }
                                            ));
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                cache[d47] = list;
                return list;
            };

            foreach (var hub in hubs) {
                var cell = cellByReg[hub.Region];
                var cFs = cellFsByReg[hub.Region];
                double spanX = Math.Abs(hub.Ax * hub.OrigW), spanY = Math.Abs(hub.Ay * hub.OrigH);
                int cols = (int)Math.Ceiling(spanX / hub.CellM);
                int rows = (int)Math.Ceiling(spanY / hub.CellM);
                double uPerCell = hub.OrigW / cols, vPerCell = hub.OrigH / rows;

                int nBx = hub.Bx1 - hub.Bx0 + 1, nBy = hub.By1 - hub.By0 + 1;
                int hmW = nBx * 32 + 1, hmH = nBy * 32 + 1;
                double[,] hm = new double[hmH, hmW];
                if (!hub.IsSkyHub) {
                    uint terrBase = 0x80000000u | ((uint)hub.Region << 16);
                    for (int dbx = 0; dbx < nBx; dbx++) for (int dby = 0; dby < nBy; dby++) {
                        var b00 = cell.ReadDid(cFs, terrBase | ((uint)(hub.Bx0 + dbx) << 8) | (uint)(hub.By0 + dby));
                        if (b00 == null) continue;
                        for (int lx = 0; lx <= 32; lx++) for (int ly = 0; ly <= 32; ly++)
                            hm[dby * 32 + ly, dbx * 32 + lx] = BitConverter.ToUInt16(b00, 0x10 + (lx * 33 + ly) * 2) / 32.7675;
                    }
                }
                double oxWorld = hub.Bx0 * 160.0, oyWorld = hub.By0 * 160.0;
                Func<double, double, double[]> sampleHM = (mx, my) => {
                    if (hub.IsSkyHub) return new double[] { -999, 0.0 };
                    double gxf = (mx - oxWorld) / 5.0, gyf = (my - oyWorld) / 5.0;
                    if (gxf < 0 || gxf >= hmW - 1 || gyf < 0 || gyf >= hmH - 1) return new double[] { -999, 9.9 };
                    int gx0 = (int)gxf, gy0 = (int)gyf; double fx = gxf - gx0, fy = gyf - gy0;
                    double z = hm[gy0, gx0]*(1-fx)*(1-fy) + hm[gy0, gx0+1]*fx*(1-fy) + hm[gy0+1, gx0]*(1-fx)*fy + hm[gy0+1, gx0+1]*fx*fy;
                    double dzx = ((hm[gy0, gx0+1] - hm[gy0, gx0]) + (hm[gy0+1, gx0+1] - hm[gy0+1, gx0])) * 0.1;
                    double dzy = ((hm[gy0+1, gx0] - hm[gy0, gx0]) + (hm[gy0+1, gx0+1] - hm[gy0, gx0+1])) * 0.1;
                    return new double[] { z, Math.Sqrt(dzx*dzx + dzy*dzy) };
                };

                double[,] zFloor = new double[rows, cols];
                double[,] slopeArr = new double[rows, cols];
                bool[,] isWater = new bool[rows, cols];
                bool[,] hasDeck = new bool[rows, cols];
                bool[,] hasStair = new bool[rows, cols];
                bool[,] physBlock = new bool[rows, cols];
                bool[,] wallBlock = new bool[rows, cols];
                bool[,] archSolid = new bool[rows, cols];
                double[,] zDeck = new double[rows, cols];

                for (int gy = 0; gy < rows; gy++) {
                    double my = hub.Ay * ((gy + 0.5) * vPerCell) + hub.ByC;
                    for (int gx = 0; gx < cols; gx++) {
                        double mx = hub.Ax * ((gx + 0.5) * uPerCell) + hub.BxC;
                        var hs = sampleHM(mx, my);
                        zFloor[gy, gx] = hs[0]; slopeArr[gy, gx] = hs[1]; zDeck[gy, gx] = -9999;
                        if (hub.WaterZ > 0 && mx >= hub.WaterMinX && mx <= hub.WaterMaxX && my >= hub.WaterMinY && my <= hub.WaterMaxY && hs[0] > -500 && hs[0] < hub.WaterZ)
                            isWater[gy, gx] = true;
                    }
                }

                var ents = new List<HavokEntV3>();
                int cntPhysEnt = 0, cntSolidEnt = 0;
                uint entBase = 0x80200000u | ((uint)hub.Region << 16);
                byte regHi = (byte)(hub.Region << 4);
                for (int bx = hub.Bx0; bx <= hub.Bx1; bx++) for (int by = hub.By0; by <= hub.By1; by++) {
                    var b21 = cell.ReadDid(cFs, entBase | ((uint)bx << 8) | (uint)by);
                    if (b21 == null) continue;
                    for (int i = 0; i <= b21.Length - 48; i++) {
                        if (b21[i+3] == 0x01 && (b21[i+2] & 0xF0) == regHi && b21[i+7] == 0x47) {
                            uint entDid = BitConverter.ToUInt32(b21, i + 4);
                            if (!logic.ByDid.ContainsKey(entDid)) continue;
                            float flx = BitConverter.ToSingle(b21, i + 8), fly = BitConverter.ToSingle(b21, i + 12), flz = BitConverter.ToSingle(b21, i + 16);
                            double qw = BitConverter.ToSingle(b21, i + 20), qx = BitConverter.ToSingle(b21, i + 24), qy = BitConverter.ToSingle(b21, i + 28), qz = BitConverter.ToSingle(b21, i + 32);
                            if (float.IsNaN(flx) || flx < -25 || flx > 185 || fly < -25 || fly > 185 || flz < hub.MinEntityZ - 40 || flz > hub.MaxEntityZ + 60) continue;
                            string ename = ""; int nameEnd = Math.Min(b21.Length, i + 120);
                            int lim = Math.Min(b21.Length - 7, i + 260);
                            for (int p = i + 36; p < lim; p++) {
                                if (b21[p]=='.' && b21[p+1]=='e' && b21[p+2]=='n' && b21[p+3]=='t' && b21[p+4]=='i' && b21[p+5]=='t' && b21[p+6]=='y') {
                                    int s = p; while (s > i + 36 && b21[s-1] >= 32 && b21[s-1] < 127) s--;
                                    ename = Encoding.ASCII.GetString(b21, s, p + 7 - s);
                                    if (ename.Length > 1 && (int)ename[0] == ename.Length - 1) ename = ename.Substring(1);
                                    nameEnd = p; break;
                                }
                            }
                            if (ename.Length == 0) continue;
                            string role = ClassifyRole(ename);
                            if (role == "ignore") { i += 36; continue; }
                            double scX, scY, scZ; ReadScale213(b21, i + 36, nameEnd, out scX, out scY, out scZ);
                            double ql = Math.Sqrt(qw*qw + qx*qx + qy*qy + qz*qz);
                            if (ql > 1e-5) { qw/=ql; qx/=ql; qy/=ql; qz/=ql; } else { qw=1; qx=qy=qz=0; }
                            ents.Add(new HavokEntV3 { Role = role, Name = ename, Did = entDid, Mx = bx*160.0 + flx, My = by*160.0 + fly, Mz = flz, Q = new double[] { qw, qx, qy, qz }, Sc = new double[] { scX, scY, scZ } });
                            if (role == "phys") cntPhysEnt++; else cntSolidEnt++;
                            i += 40;
                        }
                    }
                }

                int physCellHits = 0;
                for (int pass = 0; pass < 2; pass++) {
                    foreach (var ent in ents) {
                        string role = ent.Role;
                        string elo = ent.Name.ToLowerInvariant();
                        bool isWalkComplex = hub.IsSkyHub || elo.Contains("house_kundarak") || elo.Contains("knd_tower_a");
                        if (pass == 0 && (role == "phys" || role == "walk_under")) continue;
                        if (pass == 1 && (role == "bridge" || role == "platform" || role == "stair" || role == "walk_under") && !isWalkComplex) continue;
                        var chunks = loadEnt(ent.Did, role == "phys");
                        if (chunks.Count == 0) continue;
                        double entMinZ = 1e9;
                        if (pass == 1) {
                            foreach (var ch in chunks) {
                                int vc = ch.Item1.Length / 3;
                                for (int k = 0; k < vc; k++) {
                                    double rx, ry, rz; RotateByQuat(ent.Q[0], ent.Q[1], ent.Q[2], ent.Q[3], ch.Item1[k*3]*ent.Sc[0], ch.Item1[k*3+1]*ent.Sc[1], ch.Item1[k*3+2]*ent.Sc[2], out rx, out ry, out rz);
                                    if (ent.Mz + rz < entMinZ) entMinZ = ent.Mz + rz;
                                }
                            }
                        }

                        foreach (var ch in chunks) {
                            var pos = ch.Item1; var idx = ch.Item2; int vc = pos.Length / 3;
                            var su = new double[vc]; var sv = new double[vc]; var sz = new double[vc];
                            double minU = 1e9, maxU = -1e9, minV = 1e9, maxV = -1e9;
                            for (int k = 0; k < vc; k++) {
                                double rx, ry, rz; RotateByQuat(ent.Q[0], ent.Q[1], ent.Q[2], ent.Q[3], pos[k*3]*ent.Sc[0], pos[k*3+1]*ent.Sc[1], pos[k*3+2]*ent.Sc[2], out rx, out ry, out rz);
                                double pu = (ent.Mx + rx - hub.BxC) / hub.Ax;
                                double pv = (ent.My + ry - hub.ByC) / hub.Ay;
                                su[k] = pu; sv[k] = pv; sz[k] = ent.Mz + rz;
                                if (pu < minU) minU = pu; if (pu > maxU) maxU = pu;
                                if (pv < minV) minV = pv; if (pv > maxV) maxV = pv;
                            }
                            if (maxU < 0 || minU >= hub.OrigW || maxV < 0 || minV >= hub.OrigH) continue;
                            if (role != "phys" && !hub.IsSkyHub && ((maxU - minU) > hub.OrigW * 0.72 || (maxV - minV) > hub.OrigH * 0.72)) continue;

                            bool usePerEntDeck = (pass == 0 && (role == "bridge" || role == "stair"));
                            var entDeckMap = usePerEntDeck ? new Dictionary<int, double>() : null;
                            var entIsStairMap = usePerEntDeck ? new Dictionary<int, bool>() : null;

                            for (int ti = 0; ti + 2 < idx.Length; ti += 3) {
                                int i0 = idx[ti], i1 = idx[ti+1], i2 = idx[ti+2];
                                double u0 = su[i0], v0 = sv[i0], z0 = sz[i0];
                                double u1 = su[i1], v1 = sv[i1], z1 = sz[i1];
                                double u2 = su[i2], v2 = sv[i2], z2 = sz[i2];
                                double dx1 = (u1-u0)*hub.Ax, dy1 = (v1-v0)*hub.Ay, dz1 = z1-z0;
                                double dx2 = (u2-u0)*hub.Ax, dy2 = (v2-v0)*hub.Ay, dz2 = z2-z0;
                                double nx = dy1*dz2 - dz1*dy2, ny = dz1*dx2 - dx1*dz2, nz = dx1*dy2 - dy1*dx2;
                                double nl = Math.Sqrt(nx*nx + ny*ny + nz*nz);
                                if (nl < 0.04) continue;
                                double absNz = Math.Abs(nz) / nl;
                                double triMinZ = Math.Min(z0, Math.Min(z1, z2));
                                double triMaxZ = Math.Max(z0, Math.Max(z1, z2));

                                if (pass == 1 && absNz < 0.48) {
                                    if ((triMaxZ - triMinZ) < 1.45) continue;
                                    int cgx0 = Math.Max(0, (int)Math.Floor(Math.Min(u0, Math.Min(u1, u2)) / uPerCell));
                                    int cgx1 = Math.Min(cols - 1, (int)Math.Ceiling(Math.Max(u0, Math.Max(u1, u2)) / uPerCell));
                                    int cgy0 = Math.Max(0, (int)Math.Floor(Math.Min(v0, Math.Min(v1, v2)) / vPerCell));
                                    int cgy1 = Math.Min(rows - 1, (int)Math.Ceiling(Math.Max(v0, Math.Max(v1, v2)) / vPerCell));
                                    double zLo = 1e9, zHi = -1e9;
                                    for (int cgy = cgy0; cgy <= cgy1; cgy++) for (int cgx = cgx0; cgx <= cgx1; cgx++) {
                                        double zfC = (hasDeck[cgy, cgx] && zDeck[cgy, cgx] > zFloor[cgy, cgx]) ? zDeck[cgy, cgx] : (isWater[cgy, cgx] ? hub.WaterZ : zFloor[cgy, cgx]);
                                        if (zfC < -500) continue;
                                        if (zfC < zLo) zLo = zfC; if (zfC > zHi) zHi = zfC;
                                    }
                                    if (zLo > 1e8) continue;
                                    double slStart = Math.Max(triMinZ + 0.06, zLo + 0.45);
                                    double slEnd = Math.Min(triMaxZ - 0.06, zHi + 1.82);
                                    if (slStart > slEnd) continue;
                                    int nSl = Math.Max(1, Math.Min(28, (int)Math.Ceiling((slEnd - slStart) / 0.65) + 1));
                                    for (int sl = 0; sl < nSl; sl++) {
                                        double zp = (nSl == 1) ? ((slStart + slEnd) * 0.5) : (slStart + (slEnd - slStart) * sl / (nSl - 1));
                                        double au, av, bu, bv;
                                        if (!SliceTriAtZ(u0, v0, z0, u1, v1, z1, u2, v2, z2, zp, out au, out av, out bu, out bv)) continue;
                                        double segLen = Math.Sqrt((bu-au)*(bu-au) + (bv-av)*(bv-av));
                                        if (segLen < 0.7) continue;
                                        int nS = Math.Max(2, Math.Min(200, (int)Math.Ceiling(segLen / (uPerCell * 0.45))));
                                        for (int s = 0; s <= nS; s++) {
                                            double t = (double)s / nS;
                                            int gx = (int)((au + (bu - au)*t) / uPerCell);
                                            int gy = (int)((av + (bv - av)*t) / vPerCell);
                                            if (gx < 0 || gx >= cols || gy < 0 || gy >= rows) continue;
                                            double zf = (hasDeck[gy, gx] && zDeck[gy, gx] > zFloor[gy, gx]) ? zDeck[gy, gx] : (isWater[gy, gx] ? hub.WaterZ : zFloor[gy, gx]);
                                            if (zf < -500) continue;
                                            if (zp >= zf + 0.38 && zp <= zf + 1.85 && triMaxZ >= zf + 1.90) {
                                                if (role == "phys") {
                                                    if (!physBlock[gy, gx]) physCellHits++;
                                                    physBlock[gy, gx] = true;
                                                } else {
                                                    archSolid[gy, gx] = true;
                                                    if (triMaxZ > zf + 2.0) wallBlock[gy, gx] = true;
                                                }
                                            }
                                        }
                                    }
                                    continue;
                                }

                                if (absNz < 0.45) continue;
                                int gx0 = Math.Max(0, (int)Math.Floor(Math.Min(u0, Math.Min(u1, u2)) / uPerCell));
                                int gx1 = Math.Min(cols - 1, (int)Math.Ceiling(Math.Max(u0, Math.Max(u1, u2)) / uPerCell));
                                int gy0 = Math.Max(0, (int)Math.Floor(Math.Min(v0, Math.Min(v1, v2)) / vPerCell));
                                int gy1 = Math.Min(rows - 1, (int)Math.Ceiling(Math.Max(v0, Math.Max(v1, v2)) / vPerCell));
                                double area = (u1 - u0)*(v2 - v0) - (u2 - u0)*(v1 - v0);
                                if (Math.Abs(area) < 0.04) continue;
                                double invA = 1.0 / area;

                                for (int gy = gy0; gy <= gy1; gy++) {
                                    double cy = (gy + 0.5) * vPerCell;
                                    for (int gx = gx0; gx <= gx1; gx++) {
                                        double cx = (gx + 0.5) * uPerCell;
                                        double w0 = ((u1-cx)*(v2-cy) - (u2-cx)*(v1-cy)) * invA;
                                        double w1 = ((u2-cx)*(v0-cy) - (u0-cx)*(v2-cy)) * invA;
                                        double w2 = 1.0 - w0 - w1;
                                        if (w0 < -1e-3 || w1 < -1e-3 || w2 < -1e-3) continue;
                                        double zp = w0*z0 + w1*z1 + w2*z2;

                                        if (hub.IsSkyHub) {
                                            if (pass == 0) {
                                                if (zp >= hub.MinEntityZ && zp <= hub.MaxWalkZ) {
                                                    if (absNz < 0.90 && absNz >= 0.58) {
                                                        hasStair[gy, gx] = true; hasDeck[gy, gx] = true;
                                                        if (zp > zDeck[gy, gx]) zDeck[gy, gx] = zp;
                                                    } else if (absNz >= 0.85) {
                                                        hasDeck[gy, gx] = true;
                                                        if (zp > zFloor[gy, gx]) zFloor[gy, gx] = zp;
                                                        if (zp > zDeck[gy, gx]) zDeck[gy, gx] = zp;
                                                    }
                                                }
                                            } else if (role != "phys") {
                                                double zf = (zDeck[gy, gx] > -500) ? zDeck[gy, gx] : zFloor[gy, gx];
                                                if (zf > -500 && zp > zf + 2.0 && zp <= zf + 35.0) archSolid[gy, gx] = true;
                                            }
                                            continue;
                                        }

                                        double zg = zFloor[gy, gx];
                                        if (zg < -500) continue;
                                        double relG = zp - zg;
                                        bool aboveW = (!isWater[gy, gx] || hub.WaterZ <= 0 || zp > hub.WaterZ + 0.12);
                                        if (pass == 0) {
                                            if (isWalkComplex) {
                                                if (aboveW && relG >= -0.6 && relG <= 32.0) {
                                                    if (absNz < 0.88 && absNz >= 0.62) { hasStair[gy, gx] = true; hasDeck[gy, gx] = true; if (zp > zDeck[gy, gx]) zDeck[gy, gx] = zp; }
                                                    else if (absNz >= 0.85) { if (zp > zFloor[gy, gx]) zFloor[gy, gx] = zp; if (isWater[gy, gx] && zp > hub.WaterZ + 0.35) isWater[gy, gx] = false; }
                                                }
                                            } else if (role == "stair" || ((role == "bridge" || role == "platform") && absNz < 0.94 && absNz >= 0.62)) {
                                                if (aboveW && relG >= -0.6 && relG <= 45.0) {
                                                    if (usePerEntDeck) {
                                                        int ck = gy * cols + gx;
                                                        double curZ = entDeckMap.ContainsKey(ck) ? entDeckMap[ck] : -9999.0;
                                                        UpdateWalkableDeckZ(ref curZ, zp);
                                                        entDeckMap[ck] = curZ; entIsStairMap[ck] = true;
                                                    } else { hasStair[gy, gx] = true; hasDeck[gy, gx] = true; if (zp > zDeck[gy, gx]) zDeck[gy, gx] = zp; }
                                                }
                                            } else if (role == "bridge") {
                                                if (aboveW && relG >= -0.5 && relG <= 45.0) {
                                                    int ck = gy * cols + gx;
                                                    double curZ = entDeckMap.ContainsKey(ck) ? entDeckMap[ck] : -9999.0;
                                                    UpdateWalkableDeckZ(ref curZ, zp);
                                                    entDeckMap[ck] = curZ;
                                                    if (!entIsStairMap.ContainsKey(ck)) entIsStairMap[ck] = false;
                                                }
                                            } else if (role == "platform") {
                                                if (aboveW && absNz >= 0.85 && relG >= -0.5 && relG <= 32.0) {
                                                    if (zp > zFloor[gy, gx]) zFloor[gy, gx] = zp;
                                                    if (isWater[gy, gx] && zp > hub.WaterZ + 0.35) isWater[gy, gx] = false;
                                                }
                                            } else if (aboveW && absNz >= 0.88 && relG >= 0.05 && relG <= 2.3) {
                                                if (zp > zFloor[gy, gx]) zFloor[gy, gx] = zp;
                                            }
                                        } else {
                                            double zf = (hasDeck[gy, gx] && zDeck[gy, gx] > zFloor[gy, gx]) ? zDeck[gy, gx] : (isWater[gy, gx] ? hub.WaterZ : zFloor[gy, gx]);
                                            double relF = zp - zf;
                                            if (role == "phys") {
                                                if ((zp - entMinZ) >= 1.5 && entMinZ < zf + 1.65 && zp > zf + 1.85) {
                                                    if (!physBlock[gy, gx]) physCellHits++;
                                                    physBlock[gy, gx] = true;
                                                }
                                            } else if (relF > 2.0 && relF <= 28.0 && entMinZ < zf + 2.5) {
                                                archSolid[gy, gx] = true;
                                            }
                                        }
                                    }
                                }
                            }
                            if (usePerEntDeck && entDeckMap.Count > 0) {
                                foreach (var kv in entDeckMap) {
                                    int gy = kv.Key / cols, gx = kv.Key % cols;
                                    double dzp = kv.Value;
                                    hasDeck[gy, gx] = true;
                                    if (entIsStairMap[kv.Key]) hasStair[gy, gx] = true;
                                    if (dzp > zDeck[gy, gx]) zDeck[gy, gx] = dzp;
                                    if ((dzp - zFloor[gy, gx]) <= 3.5 && dzp > zFloor[gy, gx]) zFloor[gy, gx] = dzp;
                                }
                            }
                        }
                    }
                }

                double[,] zEff = new double[rows, cols];
                bool[,] passable = new bool[rows, cols];
                for (int gy = 0; gy < rows; gy++) for (int gx = 0; gx < cols; gx++) {
                    if (hub.IsSkyHub) {
                        if (hasDeck[gy, gx] && !physBlock[gy, gx]) { zEff[gy, gx] = zDeck[gy, gx]; passable[gy, gx] = true; }
                        else zEff[gy, gx] = -9999;
                        continue;
                    }
                    if (zFloor[gy, gx] < -500) { zEff[gy, gx] = -9999; continue; }
                    if (physBlock[gy, gx]) { zEff[gy, gx] = zFloor[gy, gx]; continue; }
                    if (hasDeck[gy, gx] && !wallBlock[gy, gx]) { zEff[gy, gx] = zDeck[gy, gx]; passable[gy, gx] = true; }
                    else if (isWater[gy, gx]) { zEff[gy, gx] = hub.WaterZ; passable[gy, gx] = true; }
                    else if (!wallBlock[gy, gx] && slopeArr[gy, gx] < 1.15) { zEff[gy, gx] = zFloor[gy, gx]; passable[gy, gx] = true; }
                    else { zEff[gy, gx] = zFloor[gy, gx]; }
                }

                var seeds = new List<int[]>();
                var regPins = pinsByReg[hub.Region];
                foreach (var p in regPins) {
                    double u = (p[0] - hub.BxC) / hub.Ax, v = (p[1] - hub.ByC) / hub.Ay;
                    if (u < 6 || u > hub.OrigW - 6 || v < 6 || v > hub.OrigH - 6) continue;
                    int gx = Math.Max(0, Math.Min(cols - 1, (int)(u / uPerCell)));
                    int gy = Math.Max(0, Math.Min(rows - 1, (int)(v / vPerCell)));
                    double zTol = hub.IsSkyHub ? 12.0 : 6.5;
                    if (passable[gy, gx] && Math.Abs(zEff[gy, gx] - p[2]) <= zTol) seeds.Add(new int[] { gx, gy });
                    else {
                        for (int r = 1; r <= 4; r++) {
                            bool fnd = false;
                            for (int dy = -r; dy <= r && !fnd; dy++) for (int dx = -r; dx <= r; dx++) {
                                int nx = gx + dx, ny = gy + dy;
                                if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && passable[ny, nx] && Math.Abs(zEff[ny, nx] - p[2]) <= zTol) {
                                    seeds.Add(new int[] { nx, ny }); fnd = true; break;
                                }
                            }
                            if (fnd) break;
                        }
                    }
                }
                if (hub.ExtraSeedsWorld != null) {
                    foreach (var es in hub.ExtraSeedsWorld) {
                        int gx = Math.Max(0, Math.Min(cols - 1, (int)(((es[0] - hub.BxC) / hub.Ax) / uPerCell)));
                        int gy = Math.Max(0, Math.Min(rows - 1, (int)(((es[1] - hub.ByC) / hub.Ay) / vPerCell)));
                        passable[gy, gx] = true; seeds.Add(new int[] { gx, gy });
                    }
                }

                int[,] d8 = new int[,] { {1,0},{-1,0},{0,1},{0,-1},{1,1},{-1,1},{1,-1},{-1,-1} };
                Func<int, int, int, int, double, bool> canStep = (ax, ay, bx, by, maxClimb) => {
                    if (!passable[ay, ax] || !passable[by, bx]) return false;
                    if (ax != bx && ay != by) {
                        if ((physBlock[ay, bx] || wallBlock[ay, bx]) && (physBlock[by, ax] || wallBlock[by, ax])) return false;
                    }
                    double dz = zEff[by, bx] - zEff[ay, ax];
                    if (dz < -45.0) return false;
                    if (dz <= 0) return true;
                    double allow = hub.IsSkyHub ? Math.Max(maxClimb, 4.5) : maxClimb;
                    if (hasStair[ay, ax] || hasStair[by, bx] || hasDeck[ay, ax] || hasDeck[by, bx]) allow = Math.Max(allow, 3.4);
                    if (isWater[ay, ax] && !isWater[by, bx] && !hasDeck[by, bx]) allow = Math.Min(allow, 1.8);
                    return dz <= allow;
                };

                bool[,] fwd = new bool[rows, cols]; var qF = new Queue<int>();
                foreach (var sd in seeds) { if (!fwd[sd[1], sd[0]]) { fwd[sd[1], sd[0]] = true; qF.Enqueue(sd[1] * cols + sd[0]); } }
                while (qF.Count > 0) {
                    int cur = qF.Dequeue(); int cy = cur / cols, cx = cur % cols;
                    for (int k = 0; k < 8; k++) {
                        int nx = cx + d8[k, 0], ny = cy + d8[k, 1];
                        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows || fwd[ny, nx]) continue;
                        if (canStep(cx, cy, nx, ny, 2.2)) { fwd[ny, nx] = true; qF.Enqueue(ny * cols + nx); }
                    }
                }
                bool[,] rev = new bool[rows, cols]; var qR = new Queue<int>();
                foreach (var sd in seeds) { if (!rev[sd[1], sd[0]]) { rev[sd[1], sd[0]] = true; qR.Enqueue(sd[1] * cols + sd[0]); } }
                while (qR.Count > 0) {
                    int cur = qR.Dequeue(); int cy = cur / cols, cx = cur % cols;
                    for (int k = 0; k < 8; k++) {
                        int nx = cx + d8[k, 0], ny = cy + d8[k, 1];
                        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows || rev[ny, nx]) continue;
                        if (canStep(nx, ny, cx, cy, 2.2)) { rev[ny, nx] = true; qR.Enqueue(ny * cols + nx); }
                    }
                }
                bool[,] play3D = new bool[rows, cols];
                int nSCC = 0;
                for (int gy = 0; gy < rows; gy++) for (int gx = 0; gx < cols; gx++) {
                    if (fwd[gy, gx] && rev[gy, gx]) { play3D[gy, gx] = true; nSCC++; }
                }

                // Sample RAW PIN-FREE .DAT MAP via exact 0x78 transform!
                int W = hub.OutW, H = hub.OutH;
                double uScale = hub.OrigW / W, vScale = hub.OrigH / H;
                byte[] rawDatRgb = new byte[W * H * 4];
                using (var srcRaw = new Bitmap(hub.RawDatMapFile)) {
                    int rw = srcRaw.Width, rh = srcRaw.Height;
                    var bdS = srcRaw.LockBits(new Rectangle(0, 0, rw, rh), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
                    byte[] sBytes = new byte[bdS.Stride * rh];
                    Marshal.Copy(bdS.Scan0, sBytes, 0, sBytes.Length);
                    srcRaw.UnlockBits(bdS);
                    double oxM = hub.MapOrigBx * 160.0, oyM = hub.MapOrigBy * 160.0;
                    for (int py = 0; py < H; py++) {
                        double my = hub.Ay * ((py + 0.5) * vScale) + hub.ByC;
                        double ry = hub.MapOrigPxY - (my - oyM) * hub.MapPxPerM;
                        int ry0 = Math.Max(0, Math.Min(rh - 1, (int)Math.Floor(ry)));
                        int ry1 = Math.Min(rh - 1, ry0 + 1);
                        double fy = Math.Max(0.0, Math.Min(1.0, ry - ry0));
                        bool outY = (ry < 0 || ry >= rh - 1);
                        for (int px = 0; px < W; px++) {
                            double mx = hub.Ax * ((px + 0.5) * uScale) + hub.BxC;
                            double rx = hub.MapOrigPxX + (mx - oxM) * hub.MapPxPerM;
                            int o = (py * W + px) * 4;
                            if (outY || rx < 0 || rx >= rw - 1) {
                                rawDatRgb[o] = 0; rawDatRgb[o+1] = 0; rawDatRgb[o+2] = 0; rawDatRgb[o+3] = 255;
                                continue;
                            }
                            int rx0 = Math.Max(0, Math.Min(rw - 1, (int)Math.Floor(rx)));
                            int rx1 = Math.Min(rw - 1, rx0 + 1);
                            double fx = Math.Max(0.0, Math.Min(1.0, rx - rx0));
                            int o00 = ry0 * bdS.Stride + rx0 * 4, o10 = ry0 * bdS.Stride + rx1 * 4;
                            int o01 = ry1 * bdS.Stride + rx0 * 4, o11 = ry1 * bdS.Stride + rx1 * 4;
                            for (int c = 0; c < 3; c++) {
                                double v = sBytes[o00+c]*(1-fx)*(1-fy) + sBytes[o10+c]*fx*(1-fy) + sBytes[o01+c]*(1-fx)*fy + sBytes[o11+c]*fx*fy;
                                rawDatRgb[o+c] = (byte)Math.Max(0, Math.Min(255, (int)v));
                            }
                            rawDatRgb[o+3] = 255;
                        }
                    }
                }

                double[,] mapLuma = new double[rows, cols];
                double[,] mapBlue = new double[rows, cols];
                for (int gy = 0; gy < rows; gy++) {
                    int py0 = Math.Max(0, (int)((gy * vPerCell) / vScale));
                    int py1 = Math.Min(H - 1, (int)(((gy + 1) * vPerCell) / vScale));
                    for (int gx = 0; gx < cols; gx++) {
                        int px0 = Math.Max(0, (int)((gx * uPerCell) / uScale));
                        int px1 = Math.Min(W - 1, (int)(((gx + 1) * uPerCell) / uScale));
                        double sL = 0, sB = 0; int cnt = 0;
                        for (int py = py0; py <= py1; py++) for (int px = px0; px <= px1; px++) {
                            int o = (py * W + px) * 4;
                            double b = rawDatRgb[o], g = rawDatRgb[o+1], r = rawDatRgb[o+2];
                            sL += 0.299*r + 0.587*g + 0.114*b;
                            sB += (b - 0.5*(r + g)); cnt++;
                        }
                        if (cnt > 0) { mapLuma[gy, gx] = sL / cnt; mapBlue[gy, gx] = sB / cnt; }
                    }
                }
                var smLuma = BoxBlur(mapLuma, rows, cols, 2);
                var smBlue = BoxBlur(mapBlue, rows, cols, 2);

                var extVals = new List<double>(); var intVals = new List<double>();
                bool[,] nearSeed = new bool[rows, cols];
                foreach (var sd in seeds) for (int dy = -4; dy <= 4; dy++) for (int dx = -4; dx <= 4; dx++) {
                    int nx = sd[0] + dx, ny = sd[1] + dy;
                    if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) nearSeed[ny, nx] = true;
                }
                for (int gy = 0; gy < rows; gy++) for (int gx = 0; gx < cols; gx++) {
                    if (nearSeed[gy, gx] && !isWater[gy, gx]) intVals.Add(smLuma[gy, gx]);
                    else if (!nearSeed[gy, gx] && !isWater[gy, gx] && (gx < cols/8 || gx > cols*7/8 || gy < rows/8 || gy > rows*7/8) && smBlue[gy, gx] < 5.0)
                        extVals.Add(smLuma[gy, gx]);
                }
                extVals.Sort(); intVals.Sort();
                double extP85 = extVals.Count > 10 ? extVals[(int)(extVals.Count * 0.85)] : 34.0;
                double extMed = extVals.Count > 10 ? extVals[extVals.Count / 2] : 25.0;
                double intMed = intVals.Count > 10 ? intVals[intVals.Count / 2] : 64.0;
                bool hasBlackVoidExt = (extMed < 6.0);
                double brightThresh = hasBlackVoidExt
                    ? Math.Max(14.0, Math.Min(36.0, intMed * 0.30))
                    : (hub.Name == "The Twelve"
                        ? Math.Max(extMed + 2.0, extMed * 0.78 + intMed * 0.22)
                        : (hub.Name == "House Cannith"
                            ? Math.Max(extMed + 3.0, extMed * 0.72 + intMed * 0.28)
                            : Math.Max(extP85 + 4.0, extMed * 0.62 + intMed * 0.38)));

                bool[,] mapBright = new bool[rows, cols];
                for (int gy = 0; gy < rows; gy++) for (int gx = 0; gx < cols; gx++)
                    if (smLuma[gy, gx] >= brightThresh || smBlue[gy, gx] >= 10.0) mapBright[gy, gx] = true;

                var distToBright = ChamferDist(mapBright, rows, cols);
                bool[,] brightFiltered3D = new bool[rows, cols];
                if (hub.Name == "Eveningstar") {
                    // Eveningstar has a complete 312-entity Havok 0x66 invisible barrier ring (st_des_fence_invisible_barrier)
                    // enclosing the exact playable village, waterfront, river & bridges; trust play3D directly without a pin-radius clamp!
                    for (int gy = 0; gy < rows; gy++) for (int gx = 0; gx < cols; gx++) {
                        if (play3D[gy, gx] && smLuma[gy, gx] >= 10.0) brightFiltered3D[gy, gx] = true;
                    }
                } else {
                    for (int gy = 0; gy < rows; gy++) for (int gx = 0; gx < cols; gx++) {
                        if (!play3D[gy, gx]) continue;
                        double maxD = (hub.Name == "The Twelve" || hub.Name == "House Cannith") ? 7.5 : ((hasDeck[gy, gx] || hasStair[gy, gx]) ? 4.5 : 2.2);
                        if (distToBright[gy, gx] <= maxD || nearSeed[gy, gx]) brightFiltered3D[gy, gx] = true;
                    }
                }
                bool[,] verifiedCore = new bool[rows, cols];
                var qCore = new Queue<int>();
                foreach (var sd in seeds) {
                    int sx = sd[0], sy = sd[1];
                    if (!verifiedCore[sy, sx]) { verifiedCore[sy, sx] = true; qCore.Enqueue(sy * cols + sx); }
                }
                while (qCore.Count > 0) {
                    int cur = qCore.Dequeue(); int cy = cur / cols, cx = cur % cols;
                    for (int k = 0; k < 8; k++) {
                        int nx = cx + d8[k, 0], ny = cy + d8[k, 1];
                        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows || verifiedCore[ny, nx]) continue;
                        if (brightFiltered3D[ny, nx]) { verifiedCore[ny, nx] = true; qCore.Enqueue(ny * cols + nx); }
                    }
                }
                var distToCore = ChamferDist(verifiedCore, rows, cols);
                bool[,] finalMask = new bool[rows, cols];
                var qM = new Queue<int>();
                for (int gy = 0; gy < rows; gy++) for (int gx = 0; gx < cols; gx++)
                    if (verifiedCore[gy, gx]) { finalMask[gy, gx] = true; qM.Enqueue(gy * cols + gx); }

                double maxLandShellCells = ((hasBlackVoidExt || hub.Name == "House Cannith") ? 13.0 : (hub.Name == "The Twelve" ? 7.0 : 6.5)) / hub.CellM;
                while (qM.Count > 0) {
                    int cur = qM.Dequeue(); int cy = cur / cols, cx = cur % cols;
                    for (int k = 0; k < 8; k++) {
                        int nx = cx + d8[k, 0], ny = cy + d8[k, 1];
                        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows || finalMask[ny, nx]) continue;
                        bool canJoin = false;
                        if (hub.Name == "Eveningstar") {
                            // Keep Eveningstar's playable boundary strictly locked to its Havok invisible barrier ring + touching building eaves/bridges!
                            if (!physBlock[ny, nx] && (archSolid[ny, nx] || hasDeck[ny, nx]) && distToCore[ny, nx] <= (4.2 / hub.CellM))
                                canJoin = true;
                        } else {
                            double bayMaxM = (hub.Name == "Harbor") ? 46.0 : ((hub.Name == "House Kundarak") ? 26.0 : 32.0);
                            bool isBlueBay = (smBlue[ny, nx] >= 10.0) && (distToCore[ny, nx] <= bayMaxM / hub.CellM);
                            if (isBlueBay) canJoin = true;
                            else if (hub.Name == "The Twelve" && play3D[ny, nx] && distToCore[ny, nx] <= 7.0 / hub.CellM && (hasDeck[ny, nx] || hasStair[ny, nx] || archSolid[ny, nx] || mapBright[ny, nx]))
                                canJoin = true;
                            else if (mapBright[ny, nx] && distToCore[ny, nx] <= maxLandShellCells && (hasBlackVoidExt || hub.Name == "House Cannith" || archSolid[ny, nx] || hasDeck[ny, nx] || smLuma[ny, nx] >= brightThresh + 6.0))
                                canJoin = true;
                            else if ((archSolid[ny, nx] || hasDeck[ny, nx]) && distToCore[ny, nx] <= ((hub.Name == "House Cannith" ? 11.0 : 3.4) / hub.CellM))
                                canJoin = true;
                        }
                        if (canJoin) { finalMask[ny, nx] = true; qM.Enqueue(ny * cols + nx); }
                    }
                }
                // Seal interior holes (dilate 2 -> flood outside -> erode 2)
                var dil = new bool[rows, cols];
                for (int gy = 0; gy < rows; gy++) for (int gx = 0; gx < cols; gx++) {
                    if (!finalMask[gy, gx]) continue;
                    for (int dy = -2; dy <= 2; dy++) for (int dx = -2; dx <= 2; dx++) {
                        int nx = gx + dx, ny = gy + dy;
                        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) dil[ny, nx] = true;
                    }
                }
                bool[,] outside = new bool[rows, cols]; var qOut = new Queue<int>();
                for (int gx = 0; gx < cols; gx++) {
                    if (!dil[0, gx]) { outside[0, gx] = true; qOut.Enqueue(gx); }
                    if (!dil[rows-1, gx]) { outside[rows-1, gx] = true; qOut.Enqueue((rows-1)*cols + gx); }
                }
                for (int gy = 0; gy < rows; gy++) {
                    if (!dil[gy, 0]) { outside[gy, 0] = true; qOut.Enqueue(gy*cols); }
                    if (!dil[gy, cols-1]) { outside[gy, cols-1] = true; qOut.Enqueue(gy*cols + cols - 1); }
                }
                while (qOut.Count > 0) {
                    int cur = qOut.Dequeue(); int cy = cur / cols, cx = cur % cols;
                    for (int k = 0; k < 4; k++) {
                        int nx = cx + d8[k, 0], ny = cy + d8[k, 1];
                        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows || outside[ny, nx] || dil[ny, nx]) continue;
                        outside[ny, nx] = true; qOut.Enqueue(ny * cols + nx);
                    }
                }
                for (int gy = 0; gy < rows; gy++) for (int gx = 0; gx < cols; gx++) {
                    if (finalMask[gy, gx]) continue;
                    bool allIn = true;
                    for (int dy = -2; dy <= 2 && allIn; dy++) for (int dx = -2; dx <= 2; dx++) {
                        int nx = gx + dx, ny = gy + dy;
                        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows || outside[ny, nx]) { allIn = false; break; }
                    }
                    if (allIn) finalMask[gy, gx] = true;
                }

                int nFinal = 0;
                for (int gy = 0; gy < rows; gy++) for (int gx = 0; gx < cols; gx++) if (finalMask[gy, gx]) nFinal++;

                byte[] orthoRgb = new byte[W * H * 4];
                using (var srcO = new Bitmap(hub.RawOrthoPng)) {
                    var bdO = srcO.LockBits(new Rectangle(0, 0, W, H), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
                    Marshal.Copy(bdO.Scan0, orthoRgb, 0, orthoRgb.Length);
                    srcO.UnlockBits(bdO);
                }

                // Composite High-Res Framed V4 (Tighter Wall-Hugging Shadow Boundaries!)
                var distOut = ChamferDist(finalMask, rows, cols);
                var smDist = BoxBlur(distOut, rows, cols, 1);
                byte[] newFramedRgb = new byte[W * H * 4];
                double transitionM = (hub.Name == "The Twelve") ? 3.0 : 2.1;
                double shadowStrength = (hub.Name == "The Twelve") ? 0.50 : 0.42;
                for (int py = 0; py < H; py++) {
                    double gyf = ((py + 0.5) * vScale) / vPerCell - 0.5;
                    int gy0 = Math.Max(0, Math.Min(rows - 1, (int)Math.Floor(gyf)));
                    int gy1 = Math.Min(rows - 1, gy0 + 1);
                    double fy = Math.Max(0.0, Math.Min(1.0, gyf - gy0));
                    for (int px = 0; px < W; px++) {
                        double gxf = ((px + 0.5) * uScale) / uPerCell - 0.5;
                        int gx0 = Math.Max(0, Math.Min(cols - 1, (int)Math.Floor(gxf)));
                        int gx1 = Math.Min(cols - 1, gx0 + 1);
                        double fx = Math.Max(0.0, Math.Min(1.0, gxf - gx0));
                        double dCells = smDist[gy0, gx0]*(1-fx)*(1-fy) + smDist[gy0, gx1]*fx*(1-fy)
                                      + smDist[gy1, gx0]*(1-fx)*fy + smDist[gy1, gx1]*fx*fy;
                        double dM = dCells * hub.CellM;
                        int o = (py * W + px) * 4;
                        double ob = orthoRgb[o], og = orthoRgb[o+1], orr = orthoRgb[o+2];
                        if (dM <= 0.25) {
                            newFramedRgb[o] = (byte)ob; newFramedRgb[o+1] = (byte)og; newFramedRgb[o+2] = (byte)orr; newFramedRgb[o+3] = 255;
                            continue;
                        }
                        double eb = rawDatRgb[o], eg = rawDatRgb[o+1], er = rawDatRgb[o+2];
                        // For hubs whose raw .dat map has pure black void outside the island/courtyard (Korthos, Lordsmarch, Gatekeeper's Grove, Sharn),
                        // use darkened muted 3D ortho scenery so the frame stays lush and contextual instead of pitch black!
                        double extR, extG, extB;
                        if (hasBlackVoidExt && (er + eg + eb) < 18.0) {
                            double lumO = 0.299*orr + 0.587*og + 0.114*ob;
                            extR = (orr * 0.62 + lumO * 0.38) * 0.32;
                            extG = (og  * 0.62 + lumO * 0.38) * 0.31;
                            extB = (ob  * 0.62 + lumO * 0.38) * 0.29;
                        } else if (hub.Name == "Eveningstar") {
                            // Eveningstar's raw .dat exterior is full-brightness daylight grass, so darken it to match the shadowed exterior style of all other hubs!
                            extR = er * 0.42; extG = eg * 0.44; extB = eb * 0.40;
                        } else if (hub.Name == "The Twelve") {
                            // The Twelve's raw .dat outer mountain slopes are bright olive parchment (L~43-53), so normalize exterior tone to match Stormreach wards (L~20-26)
                            extR = er * 0.52; extG = eg * 0.52; extB = eb * 0.50;
                        } else {
                            extR = Math.Min(255, er * 0.94);
                            extG = Math.Min(255, eg * 0.94);
                            extB = Math.Min(255, eb * 0.94);
                        }
                        double t = Math.Max(0.0, Math.Min(1.0, (dM - 0.25) / transitionM));
                        double smoothT = t * t * (3.0 - 2.0 * t);
                        double shBell = Math.Sin(Math.Min(1.0, (dM - 0.25) / (transitionM * 1.45)) * Math.PI);
                        double shadowMult = (dM < transitionM * 1.45) ? (1.0 - shadowStrength * shBell) : 1.0;
                        double fr = (orr * (1.0 - smoothT) + extR * smoothT) * shadowMult;
                        double fg = (og  * (1.0 - smoothT) + extG * smoothT) * shadowMult;
                        double fb = (ob  * (1.0 - smoothT) + extB * smoothT) * shadowMult;
                        newFramedRgb[o]   = (byte)Math.Max(0, Math.Min(255, (int)fb));
                        newFramedRgb[o+1] = (byte)Math.Max(0, Math.Min(255, (int)fg));
                        newFramedRgb[o+2] = (byte)Math.Max(0, Math.Min(255, (int)fr));
                        newFramedRgb[o+3] = 255;
                    }
                }
                using (var nBmp = new Bitmap(W, H, PixelFormat.Format32bppArgb)) {
                    var bdN = nBmp.LockBits(new Rectangle(0, 0, W, H), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
                    Marshal.Copy(newFramedRgb, 0, bdN.Scan0, newFramedRgb.Length);
                    nBmp.UnlockBits(bdN);
                    SaveJpeg(nBmp, hub.OutJpgPath, 92L);
                    if (!string.IsNullOrEmpty(hub.OutPngPreview)) nBmp.Save(hub.OutPngPreview, ImageFormat.Png);
                }
                Console.WriteLine(string.Format("  [V3] {0,-18} | {1}x{2} | seeds={3,3} phys={4,4} SCC={5,5} mask={6,5} ({7:F0}%) ext={8} -> {9}",
                    hub.Name, W, H, seeds.Count, physCellHits, nSCC, nFinal, 100.0 * nFinal / (rows * cols),
                    hasBlackVoidExt ? "3D-shadow" : "raw-.dat", Path.GetFileName(hub.OutJpgPath)));
            }
        }
        } finally {
            foreach (var fs in cellFsByReg.Values) fs.Dispose();
        }
    }
}
'@

Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Drawing
$mapsOut = Join-Path $repoRoot "Images\Maps"

$allCfgs = @(
    (New-Object HavokHubCfg -Property @{
        Name="Marketplace"; Slug="marketplace"; Region=1;
        OutW=1620; OutH=1390; OrigW=810.0; OrigH=695.0;
        Bx0=43; Bx1=48; By0=203; By1=208;
        Ax=0.51068; BxC=7124.74; Ay=-0.50288; ByC=33175.45;
        RawDatMapFile=(Join-Path $RawMapDir "map_0x41009FE1.jpg");
        MapOrigBx=45; MapOrigBy=206; MapOrigPxX=392.0; MapOrigPxY=504.0; MapPxPerM=1.5;
        RawOrthoPng=(Join-Path $ArtDir "ddo_3d_ortho_marketplace_v11_raw.png");
        OutJpgPath=(Join-Path $mapsOut "marketplace_3d_ortho.jpg");
        CellM=1.6; ExtraSeedsWorld=(,([double[]]@(7320.0, 32995.0)))
    }),
    (New-Object HavokHubCfg -Property @{
        Name="Harbor"; Slug="harbor"; Region=1;
        OutW=1550; OutH=1167; OrigW=1033.0; OrigH=778.0;
        Bx0=62; Bx1=66; By0=192; By1=196;
        Ax=0.66048; BxC=9979.01; Ay=-0.66430; ByC=31378.02;
        WaterZ=143.1;
        RawDatMapFile=(Join-Path $RawMapDir "map_0x41009FE2.jpg");
        MapOrigBx=64; MapOrigBy=194; MapOrigPxX=392.0; MapOrigPxY=504.0; MapPxPerM=1.5;
        RawOrthoPng=(Join-Path $ArtDir "ddo_3d_ortho_harbor_v11_raw.png");
        OutJpgPath=(Join-Path $mapsOut "harbor_3d_ortho.jpg");
        CellM=1.8
    }),
    (New-Object HavokHubCfg -Property @{
        Name="House Jorasco"; Slug="house_jorasco"; Region=1;
        OutW=1318; OutH=1108; OrigW=659.0; OrigH=554.0;
        Bx0=69; Bx1=73; By0=195; By1=199;
        Ax=0.61139; BxC=11196.59; Ay=-0.60307; ByC=31843.08;
        RawDatMapFile=(Join-Path $RawMapDir "map_0x41009FE6.jpg");
        MapOrigBx=71; MapOrigBy=198; MapOrigPxX=392.0; MapOrigPxY=504.0; MapPxPerM=1.5;
        RawOrthoPng=(Join-Path $ArtDir "ddo_3d_ortho_house_jorasco_v1_raw.png");
        OutJpgPath=(Join-Path $mapsOut "house_jorasco_3d_ortho.jpg");
        CellM=1.6
    }),
    (New-Object HavokHubCfg -Property @{
        Name="The Twelve"; Slug="the_twelve"; Region=1;
        OutW=1550; OutH=1167; OrigW=1033.0; OrigH=778.0;
        Bx0=52; Bx1=56; By0=183; By1=187;
        Ax=0.64938; BxC=8384.94; Ay=-0.63563; ByC=29931.99;
        RawDatMapFile=(Join-Path $RawMapDir "map_0x41009FE3.jpg");
        MapOrigBx=54; MapOrigBy=185; MapOrigPxX=392.0; MapOrigPxY=504.0; MapPxPerM=1.5;
        RawOrthoPng=(Join-Path $ArtDir "ddo_3d_ortho_the_twelve_v1_raw.png");
        OutJpgPath=(Join-Path $mapsOut "the_twelve_3d_ortho.jpg");
        CellM=1.8
    }),
    (New-Object HavokHubCfg -Property @{
        Name="House Phiarlan"; Slug="house_phiarlan"; Region=1;
        OutW=1318; OutH=1130; OrigW=659.0; OrigH=565.0;
        Bx0=72; Bx1=75; By0=193; By1=196;
        Ax=0.55721; BxC=11641.01; Ay=-0.55863; ByC=31340.74;
        RawDatMapFile=(Join-Path $RawMapDir "map_0x41009FE5.jpg");
        MapOrigBx=74; MapOrigBy=195; MapOrigPxX=391.0; MapOrigPxY=503.0; MapPxPerM=1.5;
        RawOrthoPng=(Join-Path $ArtDir "ddo_3d_ortho_house_phiarlan_v1_raw.png");
        OutJpgPath=(Join-Path $mapsOut "house_phiarlan_3d_ortho.jpg");
        CellM=1.6
    }),
    (New-Object HavokHubCfg -Property @{
        Name="House Deneith"; Slug="house_deneith"; Region=1;
        OutW=1546; OutH=1136; OrigW=859.0; OrigH=631.0;
        Bx0=67; Bx1=71; By0=192; By1=196;
        Ax=0.54661; BxC=10801.99; Ay=-0.55046; ByC=31268.21;
        WaterZ=141.0; WaterMinX=11200.0;
        RawDatMapFile=(Join-Path $RawMapDir "map_0x41009FE4.jpg");
        MapOrigBx=68; MapOrigBy=194; MapOrigPxX=392.0; MapOrigPxY=504.0; MapPxPerM=1.5;
        RawOrthoPng=(Join-Path $ArtDir "ddo_3d_ortho_house_deneith_v1_raw.png");
        OutJpgPath=(Join-Path $mapsOut "house_deneith_3d_ortho.jpg");
        CellM=1.6
    }),
    (New-Object HavokHubCfg -Property @{
        Name="House Kundarak"; Slug="house_kundarak"; Region=1;
        OutW=1514; OutH=1329; OrigW=1009.0; OrigH=886.0;
        Bx0=72; Bx1=76; By0=190; By1=193;
        Ax=0.55646; BxC=11583.01; Ay=-0.56512; ByC=30919.71;
        WaterZ=143.6; WaterMinX=11998.0; WaterMinY=30555.0; WaterMaxY=30815.0;
        RawDatMapFile=(Join-Path $RawMapDir "map_0x41009FE7.jpg");
        MapOrigBx=74; MapOrigBy=191; MapOrigPxX=904.0; MapOrigPxY=888.0; MapPxPerM=1.5;
        RawOrthoPng=(Join-Path $ArtDir "ddo_3d_ortho_house_kundarak_v1_raw.png");
        OutJpgPath=(Join-Path $mapsOut "house_kundarak_3d_ortho.jpg");
        CellM=1.8
    }),
    (New-Object HavokHubCfg -Property @{
        Name="House Cannith"; Slug="house_cannith"; Region=1;
        OutW=1460; OutH=1352; OrigW=859.0; OrigH=795.0;
        Bx0=88; Bx1=91; By0=197; By1=201;
        Ax=0.57503; BxC=14129.25; Ay=-0.57958; ByC=32114.45;
        IsSkyHub=$true; MinEntityZ=175.0; MaxEntityZ=900.0; MaxWalkZ=258.0;
        RawDatMapFile=(Join-Path $RawMapDir "map_0x410308D1.jpg");
        MapOrigBx=88; MapOrigBy=200; MapOrigPxX=392.0; MapOrigPxY=503.0; MapPxPerM=1.5;
        RawOrthoPng=(Join-Path $ArtDir "ddo_3d_ortho_house_cannith_v1_raw.png");
        OutJpgPath=(Join-Path $mapsOut "house_cannith_3d_ortho.jpg");
        CellM=1.8
    }),
    (New-Object HavokHubCfg -Property @{
        Name="Korthos"; Slug="korthos_village"; Region=1;
        OutW=1318; OutH=1076; OrigW=659.0; OrigH=538.0;
        Bx0=102; Bx1=105; By0=138; By1=140;
        Ax=0.42831; BxC=16492.83; Ay=-0.41923; ByC=22420.35;
        WaterZ=206.8; MinEntityZ=170.0;
        RawDatMapFile=(Join-Path $RawMapDir "map_0x41029274.jpg");
        MapOrigBx=103; MapOrigBy=139; MapOrigPxX=904.0; MapOrigPxY=888.0; MapPxPerM=1.5;
        RawOrthoPng=(Join-Path $ArtDir "ddo_3d_ortho_korthos_v1_raw.png");
        OutJpgPath=(Join-Path $mapsOut "korthos_village_3d_ortho.jpg");
        CellM=1.4
    }),
    (New-Object HavokHubCfg -Property @{
        Name="Lordsmarch Plaza"; Slug="lordsmarch"; Region=1;
        OutW=1116; OutH=1020; OrigW=279.0; OrigH=255.0;
        Bx0=74; Bx1=76; By0=218; By1=220;
        Ax=0.66667; BxC=11993.28; Ay=-0.68519; ByC=35205.87;
        RawDatMapFile=(Join-Path $RawMapDir "map_0x4102DF12.jpg");
        MapOrigBx=75; MapOrigBy=219; MapOrigPxX=392.0; MapOrigPxY=504.0; MapPxPerM=1.5;
        RawOrthoPng=(Join-Path $ArtDir "ddo_3d_ortho_lordsmarch_v1_raw.png");
        OutJpgPath=(Join-Path $mapsOut "lordsmarch_3d_ortho.jpg");
        CellM=1.0
    }),
    (New-Object HavokHubCfg -Property @{
        Name="Gatekeeper's Grove"; Slug="gatekeepers_grove"; Region=1;
        OutW=1148; OutH=1225; OrigW=459.0; OrigH=490.0;
        Bx0=165; Bx1=167; By0=177; By1=179;
        Ax=0.45413; BxC=26538.21; Ay=-0.47426; ByC=28660.83;
        RawDatMapFile=(Join-Path $RawMapDir "map_0x4104FCEA.jpg");
        MapOrigBx=166; MapOrigBy=178; MapOrigPxX=200.0; MapOrigPxY=400.0; MapPxPerM=1.25;
        RawOrthoPng=(Join-Path $ArtDir "ddo_3d_ortho_gatekeepers_grove_v1_raw.png");
        OutJpgPath=(Join-Path $mapsOut "gatekeepers_grove_3d_ortho.jpg");
        CellM=1.2
    }),
    (New-Object HavokHubCfg -Property @{
        Name="Sharn"; Slug="sharn"; Region=1;
        OutW=1522; OutH=1025; OrigW=609.0; OrigH=410.0;
        Bx0=195; Bx1=199; By0=234; By1=236;
        Ax=0.56800; BxC=31366.50; Ay=-0.58000; ByC=37791.00;
        IsSkyHub=$true; MinEntityZ=605.0; MaxEntityZ=700.0; MaxWalkZ=666.0;
        RawDatMapFile=(Join-Path $RawMapDir "map_0x4104AE72.jpg");
        MapOrigBx=196; MapOrigBy=235; MapOrigPxX=200.0; MapOrigPxY=400.0; MapPxPerM=1.25;
        RawOrthoPng=(Join-Path $ArtDir "ddo_3d_ortho_sharn_v1_raw.png");
        OutJpgPath=(Join-Path $mapsOut "sharn_3d_ortho.jpg");
        CellM=1.4
    }),
    (New-Object HavokHubCfg -Property @{
        Name="Eveningstar"; Slug="eveningstar"; Region=2;
        OutW=1482; OutH=1771; OrigW=1059.0; OrigH=1265.0;
        Bx0=124; Bx1=129; By0=129; By1=135;
        Ax=0.71070; BxC=19872.42; Ay=-0.70902; ByC=21570.19;
        WaterZ=188.6; MinEntityZ=150.0;
        RawDatMapFile=(Join-Path $RawMapDir "map_0x410376A9.jpg");
        MapOrigBx=126; MapOrigBy=131; MapOrigPxX=400.0; MapOrigPxY=800.0; MapPxPerM=1.25;
        RawOrthoPng=(Join-Path $ArtDir "ddo_3d_ortho_eveningstar_v1_raw.png");
        OutJpgPath=(Join-Path $mapsOut "eveningstar_3d_ortho.jpg");
        CellM=2.2
    })
)

if ($Hubs -ieq "All") {
    $runCfgs = [HavokHubCfg[]]$allCfgs
} else {
    $want = $Hubs -split "," | ForEach-Object { $_.Trim() }
    $runCfgs = [HavokHubCfg[]]($allCfgs | Where-Object { $want -contains $_.Name })
}

[HavokAll13Framer]::Run($DdoDir, $runCfgs)

# Generate 2 visual inspection montages (Part 1: hubs 1-7, Part 2: hubs 8-13)
function Build-Montage($cfgsList, $outPath, $title) {
    $cols = 4; $rows = [int][Math]::Ceiling($cfgsList.Count / 4.0)
    $cw = 520; $ch = 440
    $bmp = New-Object System.Drawing.Bitmap(($cols * $cw), ($rows * $ch + 44))
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.Clear([System.Drawing.Color]::FromArgb(14, 18, 28))
    $fHdr = New-Object System.Drawing.Font("Segoe UI", 16, [System.Drawing.FontStyle]::Bold)
    $fLbl = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold)
    $brBg = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(205, 10, 15, 28))
    $g.DrawString($title, $fHdr, [System.Drawing.Brushes]::LightGreen, 14, 10)
    for ($i = 0; $i -lt $cfgsList.Count; $i++) {
        $c = $cfgsList[$i]
        $cx = ($i % $cols) * $cw; $cy = 44 + [int][Math]::Floor($i / $cols) * $ch
        if (Test-Path $c.OutJpgPath) {
            $im = New-Object System.Drawing.Bitmap($c.OutJpgPath)
            $scale = [Math]::Min(($cw - 14.0) / $im.Width, ($ch - 38.0) / $im.Height)
            $dw = [int]($im.Width * $scale); $dh = [int]($im.Height * $scale)
            $dx = $cx + [int](($cw - $dw) / 2); $dy = $cy + 30 + [int](($ch - 34 - $dh) / 2)
            $g.DrawImage($im, $dx, $dy, $dw, $dh)
            $im.Dispose()
            $g.FillRectangle($brBg, $cx + 6, $cy + 4, $cw - 12, 24)
            $g.DrawString($c.Name, $fLbl, [System.Drawing.Brushes]::White, $cx + 12, $cy + 6)
        }
    }
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose(); $fHdr.Dispose(); $fLbl.Dispose(); $brBg.Dispose()
    Write-Host ("Saved montage: " + $outPath)
}

Build-Montage ($allCfgs[0..6]) (Join-Path $ArtDir "ddo_all13_havok_v3_part1.png") "All 13 Hubs Havok 0x66 Explorer v3 + Pin-Free .dat Exterior (Part 1: Stormreach Wards)"
Build-Montage ($allCfgs[7..12]) (Join-Path $ArtDir "ddo_all13_havok_v3_part2.png") "All 13 Hubs Havok 0x66 Explorer v3 + Pin-Free .dat Exterior (Part 2: Cannith, Korthos, Lordsmarch, Grove, Sharn, Eveningstar)"
