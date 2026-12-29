# Roll out 2x Hi-Res Grid-Free Full-Shader 3D Ortho Renders + Tight Havok 0x66 Shadow Framing
# to all remaining 10 Tier-1 Hubs (Marketplace, Harbor, and House Kundarak are already Hi-Res!).
param(
    [string]$DdoDir = "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
    [string]$ArtDir = "",
    [string]$Hubs = "All",
    [switch]$IncludeFirst3
)

$ErrorActionPreference = "Stop"
if (-not $ArtDir) { throw "Specify -ArtDir pointing to the scratch/raw_dat_maps parent directory." }
if (-not (Test-Path $DdoDir)) { $DdoDir = "D:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online" }
$repoRoot  = Split-Path -Parent $PSScriptRoot
$rawMapDir = Join-Path $ArtDir "scratch\raw_dat_maps"
$mapsOut   = Join-Path $repoRoot "Images\Maps"
$scratchDir = Join-Path $ArtDir "scratch"

# Reuse proven Full-Shader helper classes from scratch/render_marketplace_fullshader.ps1 + render_3d_ortho_maps.ps1
$fsSrc = [IO.File]::ReadAllText((Join-Path $scratchDir "render_marketplace_fullshader.ps1"))
$rSrc  = [IO.File]::ReadAllText((Join-Path $scratchDir "render_3d_ortho_maps.ps1"))
$datHdr = $rSrc.Substring($rSrc.IndexOf("using System;"), $rSrc.IndexOf("public class Tex2D") - $rSrc.IndexOf("using System;"))
$csStart = $fsSrc.IndexOf("public class Tex2DFS {")
$csEnd   = $fsSrc.IndexOf("public static void RenderMarketplaceFullShader")
$helperClasses = $fsSrc.Substring($csStart, $csEnd - $csStart)

$renderCs = $datHdr + $helperClasses + @'
    public class HubRenderCfgV2 {
        public string Name, Slug, OutRawPng;
        public int Region = 1;
        public int OutW, OutH;
        public double OrigW, OrigH;
        public int Bx0, Bx1, By0, By1;
        public double Ax, BxC, Ay, ByC;
        public double MinEntityZ = 30.0, MaxEntityZ = 280.0, MinTerrainZ = 30.0;
        public double WaterZ = -1.0;
        public double WaterMinX = -1e9, WaterMaxX = 1e9, WaterMinY = -1e9, WaterMaxY = 1e9;
        public double LavaZ = -1.0, LavaCx = 0.0, LavaCy = 0.0, LavaRad = 0.0;
        public double CanopyCutAboveGround = -1.0;
        public double CanopyMaxGroundZ = 1e9;
    }

    public static void RenderHubsFullShaderAllRegions(string ddoDir, HubRenderCfgV2[] cfgs) {
        var gend = DatArchiveOrtho.Open(Path.Combine(ddoDir, "client_general.dat"));
        var gdat = DatArchiveOrtho.Open(Path.Combine(ddoDir, "client_gamelogic.dat"));
        var mdat = DatArchiveOrtho.Open(Path.Combine(ddoDir, "client_mesh.dat"));
        var sdat = DatArchiveOrtho.Open(Path.Combine(ddoDir, "client_surface.dat"));
        var hdat = DatArchiveOrtho.Open(Path.Combine(ddoDir, "client_highres.dat"));

        var cellDats = new Dictionary<int, DatArchiveOrtho>();
        var cellFss  = new Dictionary<int, FileStream>();
        foreach (var cfg in cfgs) {
            int r = (cfg.Region >= 1 && cfg.Region <= 4) ? cfg.Region : 1;
            if (!cellDats.ContainsKey(r)) {
                var cd = DatArchiveOrtho.Open(Path.Combine(ddoDir, "client_cell_" + r + ".dat"));
                cellDats[r] = cd;
                cellFss[r]  = File.Open(cd.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            }
        }

        try {
        using (var gFs = File.Open(gdat.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var genFs = File.Open(gend.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var mFs = File.Open(mdat.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var sFs = File.Open(sdat.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var hFs = File.Open(hdat.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {

            var texCache = new Dictionary<uint, Tex2DFS>();
            Func<uint, Tex2DFS> loadTex40 = (d40) => {
                Tex2DFS t; if (texCache.TryGetValue(d40, out t)) return t;
                var b40 = gend.Read(genFs, d40);
                if (b40 != null && b40.Length >= 13) {
                    int mCnt = BitConverter.ToInt32(b40, 5);
                    if (mCnt > 0 && mCnt <= 16 && 9 + mCnt * 4 <= b40.Length) {
                        for (int k = 0; k < mCnt; k++) {
                            uint d41 = BitConverter.ToUInt32(b40, 9 + k * 4);
                            if ((d41 >> 24) != 0x41) continue;
                            byte[] raw41 = null;
                            if (hdat.ByDid.ContainsKey(d41)) raw41 = hdat.Read(hFs, d41);
                            else if (sdat.ByDid.ContainsKey(d41)) raw41 = sdat.Read(sFs, d41);
                            var dec = DecodeSurface(raw41);
                            if (dec != null) { t = dec; break; }
                        }
                    }
                }
                texCache[d40] = t;
                return t;
            };

            var matCache = new Dictionary<uint, MatInfoFS>();
            Func<uint, MatInfoFS> loadMat31 = (d31) => {
                MatInfoFS mi; if (matCache.TryGetValue(d31, out mi)) return mi;
                if (d31 == 0x31000073u) { matCache[d31] = null; return null; }
                var b31 = gend.Read(genFs, d31);
                if (b31 != null) {
                    for (int j = 4; j <= b31.Length - 4; j++) {
                        uint v30 = BitConverter.ToUInt32(b31, j);
                        if ((v30 >> 24) == 0x30 && gend.ByDid.ContainsKey(v30)) {
                            var b30 = gend.Read(genFs, v30);
                            if (b30 == null) continue;
                            Tex2DFS diff = null, norm = null, spec = null, emis = null;
                            bool alphaTest = false;
                            for (int k = 4; k <= b30.Length - 14; k++) {
                                uint prop = BitConverter.ToUInt32(b30, k);
                                if (prop == 0x00000FA7u || prop == 0x00000FA2u || prop == 0x00000FA1u) {
                                    uint ptype = BitConverter.ToUInt32(b30, k + 4);
                                    if ((ptype & 0xFFFF) == 0x0FA0u && k + 14 <= b30.Length && BitConverter.ToUInt32(b30, k + 10) != 0)
                                        alphaTest = true;
                                }
                            }
                            for (int k = 4; k <= b30.Length - 4; k++) {
                                uint v40 = BitConverter.ToUInt32(b30, k);
                                if ((v40 >> 24) != 0x40 || !gend.ByDid.ContainsKey(v40)) continue;
                                if (v40 == 0x4000000Fu) { diff = null; break; }
                                uint pid = (k >= 10) ? BitConverter.ToUInt32(b30, k - 10) : 0u;
                                var tx = loadTex40(v40);
                                if (tx == null) continue;
                                if (pid == 0x00000BB8u || (diff == null && !LooksLikeNormalMap(tx))) { if (diff == null) diff = tx; }
                                else if (pid == 0x00000BC3u || LooksLikeNormalMap(tx)) { if (norm == null) norm = tx; }
                                else if (pid == 0x00000BC5u) { if (spec == null) spec = tx; }
                                else if (pid == 0x00000BCAu) { if (emis == null) emis = tx; }
                            }
                            if (diff != null) {
                                mi = new MatInfoFS { Diffuse = diff, Normal = norm, Specular = spec, Emissive = emis, AlphaTest = alphaTest || diff.IsDxt1Cutout };
                                break;
                            }
                        }
                    }
                }
                matCache[d31] = mi;
                return mi;
            };

            var entMeshCache = new Dictionary<uint, List<SubMeshFS>>();
            Func<uint, int, List<SubMeshFS>> loadEnt47Rec = null;
            loadEnt47Rec = (d47, depth) => {
                List<SubMeshFS> list; if (entMeshCache.TryGetValue(d47, out list)) return list;
                list = new List<SubMeshFS>();
                if (depth > 4) return list;
                var b47 = gdat.Read(gFs, d47);
                if (b47 != null) {
                    var seen06 = new HashSet<uint>();
                    for (int j = 4; j <= b47.Length - 4; j++) {
                        uint v = BitConverter.ToUInt32(b47, j);
                        if ((v >> 24) == 0x1F && gend.ByDid.ContainsKey(v)) {
                            var b1f = gend.Read(genFs, v); if (b1f == null) continue;
                            for (int k = 4; k <= b1f.Length - 4; k++) {
                                uint v04 = BitConverter.ToUInt32(b1f, k);
                                if ((v04 >> 24) == 0x04 && gend.ByDid.ContainsKey(v04)) {
                                    var b04 = gend.Read(genFs, v04); if (b04 == null) continue;
                                    uint best06 = 0, bestSz = 0;
                                    for (int m = 4; m <= b04.Length - 4; m++) {
                                        uint v06 = BitConverter.ToUInt32(b04, m);
                                        if ((v06 >> 24) == 0x06 && mdat.ByDid.ContainsKey(v06) && mdat.ByDid[v06].Size > bestSz) {
                                            bestSz = mdat.ByDid[v06].Size; best06 = v06;
                                        }
                                    }
                                    if (best06 != 0 && seen06.Add(best06))
                                        list.AddRange(ParseMesh06(mdat.Read(mFs, best06), loadMat31));
                                }
                            }
                        }
                    }
                    if (list.Count == 0 && depth < 3) {
                        var seenChild47 = new HashSet<uint>();
                        for (int j = 4; j <= b47.Length - 4; j++) {
                            uint v07 = BitConverter.ToUInt32(b47, j);
                            if ((v07 >> 24) == 0x07 && gdat.ByDid.ContainsKey(v07)) {
                                var b07 = gdat.Read(gFs, v07);
                                if (b07 != null) {
                                    for (int q = 4; q <= b07.Length - 4; q++) {
                                        uint c47 = BitConverter.ToUInt32(b07, q);
                                        if ((c47 >> 24) == 0x47 && c47 != d47 && gdat.ByDid.ContainsKey(c47) && seenChild47.Add(c47))
                                            list.AddRange(loadEnt47Rec(c47, depth + 1));
                                    }
                                }
                            }
                        }
                    }
                    if (list.Count == 0 && b47.Length >= 16) {
                        uint p47 = BitConverter.ToUInt32(b47, 12);
                        if ((p47 >> 24) == 0x47 && p47 != d47 && gdat.ByDid.ContainsKey(p47))
                            list.AddRange(loadEnt47Rec(p47, depth + 1));
                    }
                }
                entMeshCache[d47] = list;
                return list;
            };

            var tDefsByReg = new Dictionary<int, Dictionary<uint, TerrainLayerFS>>();
            foreach (int r in cellDats.Keys) {
                tDefsByReg[r] = ParseRegionTerrainTable(gend.Read(genFs, 0x19000000u + (uint)(r - 1)));
                if (tDefsByReg[r].ContainsKey(0) && tDefsByReg[r][0].Tex == null)
                    tDefsByReg[r][0].Tex = loadTex40(tDefsByReg[r][0].Tex40);
            }

            double lx = -0.48, ly = 0.44, lz = 0.76;
            double llen = Math.Sqrt(lx*lx + ly*ly + lz*lz); lx /= llen; ly /= llen; lz /= llen;
            double hx = lx, hy = ly, hz = lz + 1.0;
            double hlen = Math.Sqrt(hx*hx + hy*hy + hz*hz); hx /= hlen; hy /= hlen; hz /= hlen;
            byte[] gammaLut = new byte[256];
            for (int gi = 0; gi < 256; gi++) gammaLut[gi] = (byte)Math.Max(0, Math.Min(255, (int)Math.Round(Math.Pow(gi / 255.0, 0.88) * 255.0)));

            foreach (var cfg in cfgs) {
                int reg = (cfg.Region >= 1 && cfg.Region <= 4) ? cfg.Region : 1;
                var cdat = cellDats[reg];
                var cFs  = cellFss[reg];
                var tDefs = tDefsByReg[reg];
                TerrainLayerFS baseGrass = tDefs.ContainsKey(0) ? tDefs[0] : null;

                int W = cfg.OutW, H = cfg.OutH;
                int bx0 = cfg.Bx0, bx1 = cfg.Bx1, by0 = cfg.By0, by1 = cfg.By1;
                int nBx = bx1 - bx0 + 1, nBy = by1 - by0 + 1;
                int hmW = nBx * 32 + 1, hmH = nBy * 32 + 1;
                double[,] hm = new double[hmH, hmW];
                for (int y = 0; y < hmH; y++) for (int x = 0; x < hmW; x++) hm[y, x] = -1e6;
                var splats = new List<Tuple<TerrainLayerFS, byte[]>>[nBy, nBx];

                for (int dbx = 0; dbx < nBx; dbx++) for (int dby = 0; dby < nBy; dby++) {
                    uint did00 = 0x80000000u | ((uint)reg << 16) | ((uint)(bx0 + dbx) << 8) | (uint)(by0 + dby);
                    var b00 = cdat.Read(cFs, did00); if (b00 == null || b00.Length < 4460) continue;
                    for (int x = 0; x <= 32; x++) for (int y = 0; y <= 32; y++)
                        hm[dby * 32 + y, dbx * 32 + x] = BitConverter.ToUInt16(b00, 0x10 + (x * 33 + y) * 2) / 32.7675;

                    var slist = new List<Tuple<TerrainLayerFS, byte[]>>();
                    int recStart = -1; int nLayers = 0;
                    for (int cand = 4450; cand <= Math.Min(4500, b00.Length - 24); cand++) {
                        uint nL = BitConverter.ToUInt32(b00, cand - 4);
                        if (nL < 1 || nL > 48 || cand + (int)nL * 17 > b00.Length) continue;
                        uint l0 = BitConverter.ToUInt32(b00, cand), s0 = BitConverter.ToUInt32(b00, cand + 4);
                        if (!(l0 < 512 && (s0 == 0 || (s0 >> 24) == 0x41))) continue;
                        int validRecs = 1;
                        for (int ck = 1; ck < Math.Min(4, (int)nL); ck++) {
                            uint lk = BitConverter.ToUInt32(b00, cand + ck * 17), sk = BitConverter.ToUInt32(b00, cand + ck * 17 + 4);
                            if (lk < 512 && (sk == 0 || (sk >> 24) == 0x41)) validRecs++;
                        }
                        if (validRecs == Math.Min(4, (int)nL)) { recStart = cand; nLayers = (int)nL; break; }
                    }
                    if (recStart > 0) {
                        for (int k = 0; k < nLayers && recStart + k * 17 + 8 <= b00.Length; k++) {
                            uint lid = BitConverter.ToUInt32(b00, recStart + k * 17);
                            uint splatDid = BitConverter.ToUInt32(b00, recStart + k * 17 + 4);
                            if (lid >= 512 || !tDefs.ContainsKey(lid)) continue;
                            var ldef = tDefs[lid];
                            if (ldef.Tex == null && ldef.Tex40 != 0) ldef.Tex = loadTex40(ldef.Tex40);
                            if (ldef.Tex == null) continue;
                            if (splatDid == 0) { slist.Add(Tuple.Create(ldef, (byte[])null)); continue; }
                            if ((splatDid >> 24) != 0x41 || !sdat.ByDid.ContainsKey(splatDid)) continue;
                            var sb = sdat.Read(sFs, splatDid);
                            if (sb != null && sb.Length >= 24 + 16384 && BitConverter.ToInt32(sb, 8) == 128 && BitConverter.ToInt32(sb, 12) == 128 && BitConverter.ToUInt32(sb, 16) == 0x1Cu) {
                                byte[] mask = new byte[16384];
                                Buffer.BlockCopy(sb, 24, mask, 0, 16384);
                                slist.Add(Tuple.Create(ldef, mask));
                            }
                        }
                    }
                    splats[dby, dbx] = slist;
                }

                float[] zBuf = new float[W * H];
                byte[] rBuf = new byte[W * H], gBuf = new byte[W * H], bBuf = new byte[W * H];
                for (int i = 0; i < W * H; i++) zBuf[i] = -1e9f;

                double oxW = bx0 * 160.0, oyW = by0 * 160.0;
                double uScale = cfg.OrigW / (double)W, vScale = cfg.OrigH / (double)H;
                double pxPerM = 1.0 / (Math.Abs(cfg.Ax) * uScale);

                double[,] vnx = new double[hmH, hmW], vny = new double[hmH, hmW], vnz = new double[hmH, hmW];
                for (int gy = 0; gy < hmH; gy++) {
                    int ym = Math.Max(0, gy - 1), yp = Math.Min(hmH - 1, gy + 1);
                    for (int gx = 0; gx < hmW; gx++) {
                        int xm = Math.Max(0, gx - 1), xp = Math.Min(hmW - 1, gx + 1);
                        double dzx = (hm[gy, xp] - hm[gy, xm]) / Math.Max(5.0, (xp - xm) * 5.0);
                        double dzy = (hm[yp, gx] - hm[ym, gx]) / Math.Max(5.0, (yp - ym) * 5.0);
                        double nx = -dzx, ny = -dzy, nz = 1.0, nl = Math.Sqrt(nx*nx + ny*ny + nz*nz);
                        vnx[gy, gx] = nx / nl; vny[gy, gx] = ny / nl; vnz[gy, gx] = nz / nl;
                    }
                }

                for (int py = 0; py < H; py++) {
                    double my = cfg.Ay * ((py + 0.5) * vScale) + cfg.ByC;
                    double gyf = (my - oyW) / 5.0; if (gyf < 0 || gyf >= hmH - 1) continue;
                    int gy0 = (int)gyf; double fy = gyf - gy0;
                    int dby = Math.Max(0, Math.Min(nBy - 1, (int)((my - oyW) / 160.0)));
                    double ly01 = ((my - oyW) - dby * 160.0) / 160.0;
                    for (int px = 0; px < W; px++) {
                        double mx = cfg.Ax * ((px + 0.5) * uScale) + cfg.BxC;
                        double gxf = (mx - oxW) / 5.0; if (gxf < 0 || gxf >= hmW - 1) continue;
                        int gx0 = (int)gxf; double fx = gxf - gx0;
                        double z = hm[gy0, gx0]*(1-fx)*(1-fy) + hm[gy0, gx0+1]*fx*(1-fy) + hm[gy0+1, gx0]*(1-fx)*fy + hm[gy0+1, gx0+1]*fx*fy;
                        double cr = 110, cg = 120, cb = 92, da = 255;
                        if (baseGrass != null && baseGrass.Tex != null) {
                            SampleTexBilinearRGBA(baseGrass.Tex, mx * baseGrass.ScaleX, my * baseGrass.ScaleY, out cr, out cg, out cb, out da);
                            cr *= baseGrass.TintR; cg *= baseGrass.TintG; cb *= baseGrass.TintB;
                        }
                        int idx = py * W + px;
                        if (z < cfg.MinTerrainZ || z > cfg.MaxEntityZ) {
                            double flatShade = 0.70 + 0.72 * lz;
                            zBuf[idx] = -1e6f;
                            rBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)(cr * flatShade)));
                            gBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)(cg * flatShade)));
                            bBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)(cb * flatShade)));
                            continue;
                        }
                        double nx = vnx[gy0, gx0]*(1-fx)*(1-fy) + vnx[gy0, gx0+1]*fx*(1-fy) + vnx[gy0+1, gx0]*(1-fx)*fy + vnx[gy0+1, gx0+1]*fx*fy;
                        double ny = vny[gy0, gx0]*(1-fx)*(1-fy) + vny[gy0, gx0+1]*fx*(1-fy) + vny[gy0+1, gx0]*(1-fx)*fy + vny[gy0+1, gx0+1]*fx*fy;
                        double nz = vnz[gy0, gx0]*(1-fx)*(1-fy) + vnz[gy0, gx0+1]*fx*(1-fy) + vnz[gy0+1, gx0]*(1-fx)*fy + vnz[gy0+1, gx0+1]*fx*fy;
                        double nlen = Math.Sqrt(nx*nx + ny*ny + nz*nz); if (nlen > 1e-6) { nx /= nlen; ny /= nlen; nz /= nlen; }

                        int dbx = Math.Max(0, Math.Min(nBx - 1, (int)((mx - oxW) / 160.0)));
                        double lx01 = ((mx - oxW) - dbx * 160.0) / 160.0;
                        var slist = splats[dby, dbx];
                        if (slist != null) {
                            for (int si = 0; si < slist.Count; si++) {
                                double a = (slist[si].Item2 == null) ? 1.0 : SampleSplatBilinear(slist[si].Item2, lx01, ly01);
                                if (a <= 0.005) continue;
                                var ld = slist[si].Item1;
                                double lr, lg, lb, la;
                                SampleTexBilinearRGBA(ld.Tex, mx * ld.ScaleX, my * ld.ScaleY, out lr, out lg, out lb, out la);
                                lr *= ld.TintR; lg *= ld.TintG; lb *= ld.TintB;
                                cr = cr * (1.0 - a) + lr * a; cg = cg * (1.0 - a) + lg * a; cb = cb * (1.0 - a) + lb * a;
                            }
                        }
                        double ndl = Math.Max(0.0, nx*lx + ny*ly + nz*lz);
                        double shade = 0.56 + 0.80 * ndl;
                        double tr = cr * shade, tg = cg * shade, tb = cb * shade;
                        double finalZ = z;

                        if (cfg.WaterZ > 0 && z < cfg.WaterZ && mx >= cfg.WaterMinX && mx <= cfg.WaterMaxX && my >= cfg.WaterMinY && my <= cfg.WaterMaxY) {
                            double depth = cfg.WaterZ - z;
                            double wAlpha = Math.Min(0.90, 0.30 + depth * 0.085);
                            // Domain-warped multi-octave organic water shimmer (eliminates periodic sin*cos checkerboard grid!)
                            double wx1 = mx * 0.17 + Math.Sin(my * 0.13 + mx * 0.05) * 2.4;
                            double wy1 = my * 0.19 + Math.Cos(mx * 0.11 - my * 0.07) * 2.4;
                            double w1 = Math.Sin(wx1 + wy1 * 0.63) * 0.50 + Math.Sin(wx1 * 1.93 - wy1 * 1.41 + Math.Sin(wy1 * 0.71) * 1.8) * 0.30 + Math.Cos(wx1 * 3.17 + wy1 * 2.53) * 0.20;
                            double shoreFoam = (depth < 0.75) ? ((1.0 - depth / 0.75) * 13.0) : 0.0;
                            double depthDark = Math.Min(28.0, depth * 1.65);
                            double wr = 22.0 + w1 * 4.0 - depthDark * 0.35 + shoreFoam;
                            double wg = 74.0 + w1 * 6.0 - depthDark * 0.90 + shoreFoam * 0.9;
                            double wb = 112.0 + w1 * 7.5 - depthDark * 0.75 + shoreFoam * 0.7;
                            tr = tr * (1.0 - wAlpha) + wr * wAlpha;
                            tg = tg * (1.0 - wAlpha) + wg * wAlpha;
                            tb = tb * (1.0 - wAlpha) + wb * wAlpha;
                            finalZ = cfg.WaterZ;
                        }
                        if (cfg.LavaZ > 0 && z < cfg.LavaZ) {
                            double dl = Math.Sqrt((mx - cfg.LavaCx) * (mx - cfg.LavaCx) + (my - cfg.LavaCy) * (my - cfg.LavaCy));
                            if (cfg.LavaRad <= 0 || dl <= cfg.LavaRad) {
                                double depth = Math.Min(6.0, cfg.LavaZ - z);
                                double n1 = Math.Sin(mx * 0.13 + Math.Cos(my * 0.11) * 2.1) * Math.Cos(my * 0.14 - Math.Sin(mx * 0.09) * 1.9);
                                double n2 = Math.Sin(mx * 0.31 - my * 0.27 + n1 * 1.6) * Math.Cos(mx * 0.23 + my * 0.34);
                                double heat = Math.Max(0.0, Math.Min(1.0, 0.56 + 0.16 * n1 + 0.10 * n2 + Math.Min(0.22, depth * 0.055)));
                                double lvr = 218 + 37 * heat;
                                double lvg = 88 + 138 * Math.Pow(heat, 1.35);
                                double lvb = 14 + 48 * Math.Pow(heat, 2.6);
                                double edgeBlend = Math.Min(1.0, depth / 0.65);
                                tr = tr * (1.0 - edgeBlend) + lvr * edgeBlend;
                                tg = tg * (1.0 - edgeBlend) + lvg * edgeBlend;
                                tb = tb * (1.0 - edgeBlend) + lvb * edgeBlend;
                                finalZ = cfg.LavaZ;
                            }
                        }
                        zBuf[idx] = (float)finalZ;
                        rBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)tr));
                        gBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)tg));
                        bBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)tb));
                    }
                }

                // PASS 2: Rasterize 3D Static Meshes with Full-Shader Mip-0 Diffuse + Normal + Specular + Emissive
                for (int bx = bx0; bx <= bx1; bx++) for (int by = by0; by <= by1; by++) {
                    uint did21 = 0x80200000u | ((uint)reg << 16) | ((uint)bx << 8) | (uint)by;
                    var b21 = cdat.Read(cFs, did21); if (b21 == null || b21.Length < 48) continue;
                    for (int i = 0; i <= b21.Length - 48; i++) {
                        if (!(b21[i+3] == 0x01 && (b21[i+2] & 0xF0) == (byte)(reg << 4) && b21[i+7] == 0x47)) continue;
                        uint did47 = BitConverter.ToUInt32(b21, i + 4);
                        if (!gdat.ByDid.ContainsKey(did47)) { i += 40; continue; }
                        float ex = BitConverter.ToSingle(b21, i + 8), ey = BitConverter.ToSingle(b21, i + 12), ez = BitConverter.ToSingle(b21, i + 16);
                        double qw = BitConverter.ToSingle(b21, i + 20), qx = BitConverter.ToSingle(b21, i + 24), qy = BitConverter.ToSingle(b21, i + 28), qz = BitConverter.ToSingle(b21, i + 32);
                        if (float.IsNaN(ex) || ex < -30 || ex > 190 || ey < -30 || ey > 190 || ez < cfg.MinEntityZ || ez > cfg.MaxEntityZ) { i += 40; continue; }

                        string ename = ""; int nameEnd = Math.Min(b21.Length, i + 120);
                        int lim = Math.Min(b21.Length - 7, i + 260);
                        for (int p = i + 36; p < lim; p++) {
                            if (b21[p]=='.' && b21[p+1]=='e' && b21[p+2]=='n' && b21[p+3]=='t' && b21[p+4]=='i' && b21[p+5]=='t' && b21[p+6]=='y') {
                                int s = p; while (s > i + 36 && b21[s-1] >= 32 && b21[s-1] < 127) s--;
                                ename = Encoding.ASCII.GetString(b21, s, p + 7 - s); nameEnd = p; break;
                            }
                        }
                        if (ename.Length > 0 && ShouldSkipVisualEntity(ename)) { i += 40; continue; }
                        if (ename.Length == 0 && ((did47 >= 0x47002B80u && did47 <= 0x47002C80u) || did47 == 0x470003E6u)) { i += 40; continue; }
                        string eloName = ename.ToLowerInvariant();
                        bool isFol = IsFoliageEntity(ename) || eloName.Contains("banyon") || eloName.Contains("foliage_roof");
                        bool isTreeCanopy = (eloName.Contains("banyon") || eloName.Contains("oak_tree") || eloName.Contains("foliage_roof") ||
                                             eloName.Contains("hanging_bloom") ||
                                             (eloName.Contains("tree") && !eloName.Contains("fallentree") && !eloName.Contains("stump") && !eloName.Contains("root")));
                        double sx = 1.0, sy = 1.0, sz = 1.0;
                        TryExtractEntityScale(b21, i + 36, nameEnd, out sx, out sy, out sz);

                        var meshes = loadEnt47Rec(did47, 0);
                        if (meshes.Count == 0) { i += 40; continue; }

                        double qn = qw*qw + qx*qx + qy*qy + qz*qz;
                        double ql = Math.Sqrt(qn);
                        if (ql > 1e-5) { qw /= ql; qx /= ql; qy /= ql; qz /= ql; } else { qw = 1; qx = qy = qz = 0; }
                        double wx0 = bx * 160.0 + ex, wy0 = by * 160.0 + ey, wz0 = ez;

                        foreach (var sm in meshes) {
                            if (sm.Mat == null || sm.Mat.Diffuse == null) continue;
                            var dTex = sm.Mat.Diffuse; var nTex = sm.Mat.Normal; var sTex = sm.Mat.Specular; var eTex = sm.Mat.Emissive;
                            bool hasA = (sm.Mat.AlphaTest || isFol) && dTex.HasAlpha;
                            int nv = sm.Pos.Length / 3;
                            double[] tx = new double[nv], ty = new double[nv], tz = new double[nv], pxA = new double[nv], pyA = new double[nv];
                            double minPx = 1e9, maxPx = -1e9, minPy = 1e9, maxPy = -1e9;
                            for (int vi = 0; vi < nv; vi++) {
                                double vx = sm.Pos[vi*3] * sx, vy = sm.Pos[vi*3+1] * sy, vz = sm.Pos[vi*3+2] * sz;
                                double rx, ry, rz;
                                RotateByQuat(qw, qx, qy, qz, vx, vy, vz, out rx, out ry, out rz);
                                double wx = wx0 + rx, wy = wy0 + ry, wz = wz0 + rz;
                                tx[vi] = wx; ty[vi] = wy; tz[vi] = wz;
                                double pu = ((wx - cfg.BxC) / cfg.Ax) / uScale;
                                double pv = ((wy - cfg.ByC) / cfg.Ay) / vScale;
                                pxA[vi] = pu; pyA[vi] = pv;
                                if (pu < minPx) minPx = pu; if (pu > maxPx) maxPx = pu;
                                if (pv < minPy) minPy = pv; if (pv > maxPy) maxPy = pv;
                            }
                            if (maxPx < 0 || minPx >= W || maxPy < 0 || minPy >= H) continue;
                            if ((maxPx - minPx) > W * 0.75 || (maxPy - minPy) > H * 0.75) continue;
                            int nt = sm.Indices.Length / 3;
                            for (int ti = 0; ti < nt; ti++) {
                                int ia = sm.Indices[ti*3], ib = sm.Indices[ti*3+1], ic = sm.Indices[ti*3+2];
                                double x0 = pxA[ia], y0 = pyA[ia], z0 = tz[ia];
                                double x1 = pxA[ib], y1 = pyA[ib], z1 = tz[ib];
                                double x2 = pxA[ic], y2 = pyA[ic], z2 = tz[ic];
                                if (cfg.CanopyCutAboveGround > 0 && isTreeCanopy) {
                                    double triMx = (tx[ia] + tx[ib] + tx[ic]) / 3.0;
                                    double triMy = (ty[ia] + ty[ib] + ty[ic]) / 3.0;
                                    double triMz = (z0 + z1 + z2) / 3.0;
                                    int tgx = Math.Max(0, Math.Min(hmW - 1, (int)Math.Round((triMx - oxW) / 5.0)));
                                    int tgy = Math.Max(0, Math.Min(hmH - 1, (int)Math.Round((triMy - oyW) / 5.0)));
                                    double localGZ = hm[tgy, tgx];
                                    if (localGZ > -1e5 && localGZ <= cfg.CanopyMaxGroundZ && triMz > localGZ + cfg.CanopyCutAboveGround) continue;
                                }
                                double area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
                                if (Math.Abs(area) < 0.05) continue;
                                double ex1 = tx[ib] - tx[ia], ey1 = ty[ib] - ty[ia], ez1 = tz[ib] - tz[ia];
                                double ex2 = tx[ic] - tx[ia], ey2 = ty[ic] - ty[ia], ez2 = tz[ic] - tz[ia];
                                double tnx = ey1 * ez2 - ez1 * ey2, tny = ez1 * ex2 - ex1 * ez2, tnz = ex1 * ey2 - ey1 * ex2;
                                double tnlen = Math.Sqrt(tnx*tnx + tny*tny + tnz*tnz);
                                if (tnlen < 1e-6) continue;
                                tnx /= tnlen; tny /= tnlen; tnz /= tnlen;
                                if (tnz < 0) { tnx = -tnx; tny = -tny; tnz = -tnz; }
                                if (tnz < 0.08 && !isFol) continue;

                                int bxP0 = Math.Max(0, (int)Math.Floor(Math.Min(x0, Math.Min(x1, x2))));
                                int bxP1 = Math.Min(W - 1, (int)Math.Ceiling(Math.Max(x0, Math.Max(x1, x2))));
                                int byP0 = Math.Max(0, (int)Math.Floor(Math.Min(y0, Math.Min(y1, y2))));
                                int byP1 = Math.Min(H - 1, (int)Math.Ceiling(Math.Max(y0, Math.Max(y1, y2))));
                                double invA = 1.0 / area;
                                double u0 = sm.UV[ia*2], v0 = sm.UV[ia*2+1], u1 = sm.UV[ib*2], v1 = sm.UV[ib*2+1], u2 = sm.UV[ic*2], v2 = sm.UV[ic*2+1];

                                double ttx = 1, tty = 0, ttz = 0, btx = 0, bty = 1, btz = 0;
                                if (nTex != null && !isFol) {
                                    double du1 = u1 - u0, dv1 = v1 - v0, du2 = u2 - u0, dv2 = v2 - v0;
                                    double det = du1 * dv2 - du2 * dv1;
                                    if (Math.Abs(det) > 1e-6) {
                                        double idet = 1.0 / det;
                                        ttx = (dv2 * ex1 - dv1 * ex2) * idet; tty = (dv2 * ey1 - dv1 * ey2) * idet; ttz = (dv2 * ez1 - dv1 * ez2) * idet;
                                        double tl = Math.Sqrt(ttx*ttx + tty*tty + ttz*ttz);
                                        if (tl > 1e-6) { ttx /= tl; tty /= tl; ttz /= tl; }
                                        btx = tny * ttz - tnz * tty; bty = tnz * ttx - tnx * ttz; btz = tnx * tty - tny * ttx;
                                    }
                                }
                                double vcr = 1.0, vcg = 1.0, vcb = 1.0;
                                if (sm.VCol != null) {
                                    uint cA = sm.VCol[ia], cB = sm.VCol[ib], cC = sm.VCol[ic];
                                    vcr = (((cA>>16)&255) + ((cB>>16)&255) + ((cC>>16)&255)) / (3.0 * 255.0);
                                    vcg = (((cA>>8)&255) + ((cB>>8)&255) + ((cC>>8)&255)) / (3.0 * 255.0);
                                    vcb = ((cA&255) + (cB&255) + (cC&255)) / (3.0 * 255.0);
                                    if (vcr + vcg + vcb < 0.15) { vcr = vcg = vcb = 1.0; }
                                    else { vcr = 0.55 + 0.45 * vcr; vcg = 0.55 + 0.45 * vcg; vcb = 0.55 + 0.45 * vcb; }
                                }
                                for (int py = byP0; py <= byP1; py++) {
                                    double cy = py + 0.5;
                                    for (int px = bxP0; px <= bxP1; px++) {
                                        double cx = px + 0.5;
                                        double w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) * invA;
                                        double w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) * invA;
                                        double w2 = 1.0 - w0 - w1;
                                        if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
                                        float zp = (float)(w0 * z0 + w1 * z1 + w2 * z2);
                                        int idx = py * W + px;
                                        if (zp <= zBuf[idx]) continue;

                                        double uu = w0 * u0 + w1 * u1 + w2 * u2, vv = w0 * v0 + w1 * v1 + w2 * v2;
                                        double cr, cg, cb, ca;
                                        SampleTexBilinearRGBA(dTex, uu, vv, out cr, out cg, out cb, out ca);
                                        if (hasA && ca < (isFol ? 102.0 : 112.0)) continue;
                                        bool isWaterDummy = (dTex.W <= 8 && dTex.H <= 8 && cr > 235.0 && cg > 235.0 && cb > 235.0 && ename.ToLowerInvariant().Contains("water"));
                                        if (isWaterDummy) {
                                            double wr = 44.0, wg = 118.0, wb = 148.0, wa = 0.56;
                                            zBuf[idx] = zp;
                                            rBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)(rBuf[idx]*(1-wa) + wr*wa)));
                                            gBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)(gBuf[idx]*(1-wa) + wg*wa)));
                                            bBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)(bBuf[idx]*(1-wa) + wb*wa)));
                                            continue;
                                        }
                                        double pnx = tnx, pny = tny, pnz = tnz;
                                        if (nTex != null && !isFol) {
                                            double nr, ng, nb, na;
                                            SampleTexBilinearRGBA(nTex, uu, vv, out nr, out ng, out nb, out na);
                                            double nxTS = ((nr / 127.5) - 1.0) * 1.35, nyTS = ((ng / 127.5) - 1.0) * 1.35, nzTS = Math.Max(0.15, (nb / 127.5) - 1.0);
                                            pnx = ttx * nxTS + btx * nyTS + tnx * nzTS;
                                            pny = tty * nxTS + bty * nyTS + tny * nzTS;
                                            pnz = ttz * nxTS + btz * nyTS + tnz * nzTS;
                                            double pnl = Math.Sqrt(pnx*pnx + pny*pny + pnz*pnz);
                                            if (pnl > 1e-5) { pnx /= pnl; pny /= pnl; pnz /= pnl; }
                                        }
                                        double ndl = Math.Max(0.0, pnx*lx + pny*ly + pnz*lz);
                                        double skyFill = 0.50 + 0.50 * Math.Max(0.0, pnz);
                                        double diffR = isFol ? (0.84 + 0.58 * Math.Max(0.35, ndl)) : (0.50 * skyFill + 0.86 * ndl);
                                        double diffG = isFol ? (0.86 + 0.56 * Math.Max(0.35, ndl)) : (0.52 * skyFill + 0.84 * ndl);
                                        double diffB = isFol ? (0.82 + 0.54 * Math.Max(0.35, ndl)) : (0.58 * skyFill + 0.78 * ndl);
                                        double outR = cr * vcr * diffR, outG = cg * vcg * diffG, outB = cb * vcb * diffB;
                                        if (!isFol && (sTex != null || nTex != null)) {
                                            double ndh = Math.Max(0.0, pnx*hx + pny*hy + pnz*hz);
                                            double specPow = Math.Pow(ndh, 24.0);
                                            if (sTex != null) {
                                                double sr, sg, sb, sa;
                                                SampleTexBilinearRGBA(sTex, uu, vv, out sr, out sg, out sb, out sa);
                                                outR += sr * specPow * 0.55; outG += sg * specPow * 0.55; outB += sb * specPow * 0.52;
                                            } else {
                                                double sAmt = specPow * 18.0;
                                                outR += sAmt; outG += sAmt * 0.96; outB += sAmt * 0.88;
                                            }
                                        }
                                        if (eTex != null) {
                                            double er, eg, eb, ea;
                                            SampleTexBilinearRGBA(eTex, uu, vv, out er, out eg, out eb, out ea);
                                            if (er + eg + eb > 20.0 && er + eg + eb < 680.0 && er >= eb * 1.15) {
                                                outR += er * 0.55; outG += eg * 0.50; outB += eb * 0.35;
                                            }
                                        }
                                        zBuf[idx] = zp;
                                        rBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)outR));
                                        gBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)outG));
                                        bBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)outB));
                                    }
                                }
                            }
                        }
                        i += 40;
                    }
                }

                // PASS 3: Directional Sun Shadows + 8-Way Contact AO
                int aoR = Math.Max(2, (int)Math.Round(pxPerM * 0.45));
                int shStep = Math.Max(2, (int)Math.Round(pxPerM * 0.45));
                int shMax = Math.Max(16, (int)Math.Round(pxPerM * 5.2));
                int[,] aoDirs = new int[,] { {-aoR,0},{aoR,0},{0,-aoR},{0,aoR},{-aoR,-aoR},{aoR,-aoR},{-aoR,aoR},{aoR,aoR} };
                byte[] finalRgb = new byte[W * H * 4];
                for (int py = 0; py < H; py++) {
                    for (int px = 0; px < W; px++) {
                        int idx = py * W + px;
                        float zc = zBuf[idx];
                        double sunVis = 1.0, aoVis = 1.0;
                        if (zc > -1e5f) {
                            double maxOcc = 0.0;
                            for (int step = shStep; step <= shMax; step += shStep) {
                                int rx = px - step, ry = py - (int)(step * 0.88);
                                if (rx < 0 || ry < 0) break;
                                float dz = zBuf[ry * W + rx] - zc;
                                float thresh = (float)((step / pxPerM) * 1.85);
                                if (dz > thresh) {
                                    double soft = Math.Min(0.34, (dz - thresh) * 0.042);
                                    if (soft > maxOcc) maxOcc = soft;
                                }
                            }
                            sunVis = 1.0 - maxOcc;
                            double occSum = 0.0;
                            for (int d = 0; d < 8; d++) {
                                int nx = px + aoDirs[d, 0], ny = py + aoDirs[d, 1];
                                if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
                                float dz = zBuf[ny * W + nx] - zc;
                                if (dz > 0.9f) occSum += Math.Min(1.0, (dz - 0.9f) * 0.22);
                            }
                            aoVis = 1.0 - Math.Min(0.24, occSum * 0.032);
                        }
                        double mult = sunVis * aoVis;
                        double coolB = (sunVis < 0.95) ? (1.0 + (1.0 - sunVis) * 0.16) : 1.0;
                        int o = idx * 4;
                        finalRgb[o]     = gammaLut[Math.Max(0, Math.Min(255, (int)(bBuf[idx] * mult * coolB)))];
                        finalRgb[o + 1] = gammaLut[Math.Max(0, Math.Min(255, (int)(gBuf[idx] * mult * (0.98 + 0.02 * coolB))))];
                        finalRgb[o + 2] = gammaLut[Math.Max(0, Math.Min(255, (int)(rBuf[idx] * mult)))];
                        finalRgb[o + 3] = 255;
                    }
                }
                using (var bmp = new Bitmap(W, H, PixelFormat.Format32bppArgb)) {
                    var bd = bmp.LockBits(new Rectangle(0, 0, W, H), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
                    Marshal.Copy(finalRgb, 0, bd.Scan0, finalRgb.Length);
                    bmp.UnlockBits(bd);
                    bmp.Save(cfg.OutRawPng, ImageFormat.Png);
                }
                Console.WriteLine(string.Format("Rendered {0,-18} Hi-Res Full-Shader: {1}x{2} ({3:F3} m/px)", cfg.Name, W, H, 1.0/pxPerM));
            }
        }
        } finally {
            foreach (var fs in cellFss.Values) fs.Dispose();
        }
    }
}
'@

if (-not ("DdoFullShaderRenderer" -as [type])) {
    Add-Type -TypeDefinition $renderCs -ReferencedAssemblies System.Drawing
}

$renderCfgs = @(
    (New-Object DdoFullShaderRenderer+HubRenderCfgV2 -Property @{
        Name="Marketplace"; Slug="marketplace"; Region=1;
        OutRawPng=(Join-Path $scratchDir "hires_marketplace_raw.png");
        OutW=2835; OutH=2432; OrigW=810.0; OrigH=695.0;
        Bx0=43; Bx1=48; By0=203; By1=208;
        Ax=0.51068; BxC=7124.74; Ay=-0.50288; ByC=33175.45;
        MinEntityZ=30.0; MaxEntityZ=215.0; MinTerrainZ=30.0
    }),
    (New-Object DdoFullShaderRenderer+HubRenderCfgV2 -Property @{
        Name="Harbor"; Slug="harbor"; Region=1;
        OutRawPng=(Join-Path $scratchDir "hires_harbor_raw.png");
        OutW=3100; OutH=2334; OrigW=1033.0; OrigH=778.0;
        Bx0=62; Bx1=66; By0=192; By1=196;
        Ax=0.66048; BxC=9979.01; Ay=-0.66430; ByC=31378.02;
        WaterZ=143.1; MinEntityZ=30.0; MaxEntityZ=280.0; MinTerrainZ=30.0
    }),
    (New-Object DdoFullShaderRenderer+HubRenderCfgV2 -Property @{
        Name="House Kundarak"; Slug="house_kundarak"; Region=1;
        OutRawPng=(Join-Path $scratchDir "hires_kundarak_raw.png");
        OutW=2800; OutH=2458; OrigW=1009.0; OrigH=886.0;
        Bx0=72; Bx1=76; By0=190; By1=193;
        Ax=0.55646; BxC=11583.01; Ay=-0.56512; ByC=30919.71;
        WaterZ=143.6; WaterMinX=11998.0; WaterMinY=30555.0; WaterMaxY=30815.0;
        MinEntityZ=30.0; MaxEntityZ=320.0; MinTerrainZ=30.0
    }),
    (New-Object DdoFullShaderRenderer+HubRenderCfgV2 -Property @{
        Name="House Jorasco"; Slug="house_jorasco"; Region=1;
        OutRawPng=(Join-Path $scratchDir "hires_house_jorasco_raw.png");
        OutW=2372; OutH=1994; OrigW=659.0; OrigH=554.0;
        Bx0=68; Bx1=74; By0=194; By1=200;
        Ax=0.61139; BxC=11196.59; Ay=-0.60307; ByC=31843.08;
        MinEntityZ=30.0; MaxEntityZ=280.0; MinTerrainZ=30.0
    }),
    (New-Object DdoFullShaderRenderer+HubRenderCfgV2 -Property @{
        Name="The Twelve"; Slug="the_twelve"; Region=1;
        OutRawPng=(Join-Path $scratchDir "hires_the_twelve_raw.png");
        OutW=2790; OutH=2100; OrigW=1033.0; OrigH=778.0;
        Bx0=51; Bx1=57; By0=182; By1=188;
        Ax=0.64938; BxC=8384.94; Ay=-0.63563; ByC=29931.99;
        LavaZ=133.8; LavaCx=8718.0; LavaCy=29700.0; LavaRad=68.0;
        MinEntityZ=30.0; MaxEntityZ=320.0; MinTerrainZ=30.0
    }),
    (New-Object DdoFullShaderRenderer+HubRenderCfgV2 -Property @{
        Name="House Phiarlan"; Slug="house_phiarlan"; Region=1;
        OutRawPng=(Join-Path $scratchDir "hires_house_phiarlan_raw.png");
        OutW=2372; OutH=2034; OrigW=659.0; OrigH=565.0;
        Bx0=71; Bx1=76; By0=192; By1=197;
        Ax=0.55721; BxC=11641.01; Ay=-0.55863; ByC=31340.74;
        MinEntityZ=30.0; MaxEntityZ=280.0; MinTerrainZ=30.0
    }),
    (New-Object DdoFullShaderRenderer+HubRenderCfgV2 -Property @{
        Name="House Deneith"; Slug="house_deneith"; Region=1;
        OutRawPng=(Join-Path $scratchDir "hires_house_deneith_raw.png");
        OutW=2577; OutH=1893; OrigW=859.0; OrigH=631.0;
        Bx0=66; Bx1=71; By0=192; By1=196;
        Ax=0.54661; BxC=10801.99; Ay=-0.55046; ByC=31268.21;
        WaterZ=141.0; WaterMinX=11200.0;
        MinEntityZ=30.0; MaxEntityZ=280.0; MinTerrainZ=30.0
    }),
    (New-Object DdoFullShaderRenderer+HubRenderCfgV2 -Property @{
        Name="House Cannith"; Slug="house_cannith"; Region=1;
        OutRawPng=(Join-Path $scratchDir "hires_house_cannith_raw.png");
        OutW=2491; OutH=2305; OrigW=859.0; OrigH=795.0;
        Bx0=87; Bx1=92; By0=197; By1=202;
        Ax=0.57503; BxC=14129.25; Ay=-0.57958; ByC=32114.45;
        MinEntityZ=150.0; MaxEntityZ=950.0; MinTerrainZ=90.0
    }),
    (New-Object DdoFullShaderRenderer+HubRenderCfgV2 -Property @{
        Name="Korthos"; Slug="korthos_village"; Region=1;
        OutRawPng=(Join-Path $scratchDir "hires_korthos_village_raw.png");
        OutW=2240; OutH=1829; OrigW=659.0; OrigH=538.0;
        Bx0=102; Bx1=105; By0=138; By1=140;
        Ax=0.42831; BxC=16492.83; Ay=-0.41923; ByC=22420.35;
        WaterZ=207.8; MinEntityZ=160.0; MaxEntityZ=340.0; MinTerrainZ=160.0
    }),
    (New-Object DdoFullShaderRenderer+HubRenderCfgV2 -Property @{
        Name="Lordsmarch Plaza"; Slug="lordsmarch"; Region=1;
        OutRawPng=(Join-Path $scratchDir "hires_lordsmarch_raw.png");
        OutW=1674; OutH=1530; OrigW=279.0; OrigH=255.0;
        Bx0=74; Bx1=76; By0=218; By1=220;
        Ax=0.66667; BxC=11993.28; Ay=-0.68519; ByC=35205.87;
        MinEntityZ=30.0; MaxEntityZ=280.0; MinTerrainZ=30.0
    }),
    (New-Object DdoFullShaderRenderer+HubRenderCfgV2 -Property @{
        Name="Gatekeeper's Grove"; Slug="gatekeepers_grove"; Region=1;
        OutRawPng=(Join-Path $scratchDir "hires_gatekeepers_grove_raw.png");
        OutW=1836; OutH=1960; OrigW=459.0; OrigH=490.0;
        Bx0=165; Bx1=167; By0=177; By1=179;
        Ax=0.45413; BxC=26538.21; Ay=-0.47426; ByC=28660.83;
        MinEntityZ=30.0; MaxEntityZ=216.0; MinTerrainZ=30.0;
        CanopyCutAboveGround=3.2; CanopyMaxGroundZ=199.0
    }),
    (New-Object DdoFullShaderRenderer+HubRenderCfgV2 -Property @{
        Name="Sharn"; Slug="sharn"; Region=1;
        OutRawPng=(Join-Path $scratchDir "hires_sharn_raw.png");
        OutW=2314; OutH=1558; OrigW=609.0; OrigH=410.0;
        Bx0=195; Bx1=199; By0=234; By1=236;
        Ax=0.56800; BxC=31366.50; Ay=-0.58000; ByC=37791.00;
        MinEntityZ=450.0; MaxEntityZ=695.0; MinTerrainZ=200.0
    }),
    (New-Object DdoFullShaderRenderer+HubRenderCfgV2 -Property @{
        Name="Eveningstar"; Slug="eveningstar"; Region=2;
        OutRawPng=(Join-Path $scratchDir "hires_eveningstar_raw.png");
        OutW=2542; OutH=3036; OrigW=1059.0; OrigH=1265.0;
        Bx0=124; Bx1=129; By0=129; By1=135;
        Ax=0.71070; BxC=19872.42; Ay=-0.70902; ByC=21570.19;
        WaterZ=188.6; MinEntityZ=120.0; MaxEntityZ=900.0; MinTerrainZ=140.0
    })
)

if ($Hubs -ne "All") {
    $want = $Hubs -split "," | ForEach-Object { $_.Trim() }
    $renderCfgs = @($renderCfgs | Where-Object { $want -contains $_.Name })
}
Write-Host ("=== PASS A: Rendering {0} Tier-1 Hub(s) at ~2x Hi-Res Full-Shader ===" -f $renderCfgs.Count)
[DdoFullShaderRenderer]::RenderHubsFullShaderAllRegions($DdoDir, [DdoFullShaderRenderer+HubRenderCfgV2[]]$renderCfgs)

Write-Host "`n=== PASS B: Framing all 10 Hi-Res Hubs with Tight Havok 0x66 Shadow Borders ==="
$bakeSrc = [IO.File]::ReadAllText((Join-Path $repoRoot "Scripts\bake_3d_hub_navgrids.ps1"))
$datClass = "using System.Linq;`nusing System.Runtime.InteropServices;`n" + $bakeSrc.Substring($bakeSrc.IndexOf("using System;"), $bakeSrc.IndexOf("public class Hub3DSpec") - $bakeSrc.IndexOf("using System;"))
$frSrc = [IO.File]::ReadAllText((Join-Path $repoRoot "Scripts\frame_all_13_hubs_havok_v3.ps1"))
$sIdx = $frSrc.IndexOf("public class HavokHubCfg {")
$eIdx = $frSrc.LastIndexOf("'@", $frSrc.IndexOf("Add-Type -TypeDefinition"))
$csBody = $frSrc.Substring($sIdx, $eIdx - $sIdx).Replace("SaveJpeg(nBmp, hub.OutJpgPath, 92L);", "SaveJpeg(nBmp, hub.OutJpgPath, 88L);")
if (-not ("HavokAll13Framer" -as [type])) {
    Add-Type -TypeDefinition ($datClass + "`n" + $csBody) -ReferencedAssemblies System.Drawing
}

$frameCfgs = [HavokHubCfg[]]@(
    (New-Object HavokHubCfg -Property @{ Name="Marketplace"; Slug="marketplace"; Region=1; OutW=2835; OutH=2432; OrigW=810.0; OrigH=695.0; Bx0=43; Bx1=48; By0=203; By1=208; Ax=0.51068; BxC=7124.74; Ay=-0.50288; ByC=33175.45; RawDatMapFile=(Join-Path $rawMapDir "map_0x41009FE1.jpg"); MapOrigBx=45; MapOrigBy=206; MapOrigPxX=392.0; MapOrigPxY=504.0; MapPxPerM=1.5; RawOrthoPng=(Join-Path $scratchDir "hires_marketplace_raw.png"); OutJpgPath=(Join-Path $mapsOut "marketplace_3d_ortho.jpg"); CellM=1.6; ExtraSeedsWorld=(,([double[]]@(7320.0, 32995.0))) }),
    (New-Object HavokHubCfg -Property @{ Name="Harbor"; Slug="harbor"; Region=1; OutW=3100; OutH=2334; OrigW=1033.0; OrigH=778.0; Bx0=62; Bx1=66; By0=192; By1=196; Ax=0.66048; BxC=9979.01; Ay=-0.66430; ByC=31378.02; WaterZ=143.1; RawDatMapFile=(Join-Path $rawMapDir "map_0x41009FE2.jpg"); MapOrigBx=64; MapOrigBy=194; MapOrigPxX=392.0; MapOrigPxY=504.0; MapPxPerM=1.5; RawOrthoPng=(Join-Path $scratchDir "hires_harbor_raw.png"); OutJpgPath=(Join-Path $mapsOut "harbor_3d_ortho.jpg"); CellM=1.8 }),
    (New-Object HavokHubCfg -Property @{ Name="House Kundarak"; Slug="house_kundarak"; Region=1; OutW=2800; OutH=2458; OrigW=1009.0; OrigH=886.0; Bx0=72; Bx1=76; By0=190; By1=193; Ax=0.55646; BxC=11583.01; Ay=-0.56512; ByC=30919.71; WaterZ=143.6; WaterMinX=11998.0; WaterMinY=30555.0; WaterMaxY=30815.0; RawDatMapFile=(Join-Path $rawMapDir "map_0x41009FE7.jpg"); MapOrigBx=74; MapOrigBy=191; MapOrigPxX=904.0; MapOrigPxY=888.0; MapPxPerM=1.5; RawOrthoPng=(Join-Path $scratchDir "hires_kundarak_raw.png"); OutJpgPath=(Join-Path $mapsOut "house_kundarak_3d_ortho.jpg"); CellM=1.8 }),
    (New-Object HavokHubCfg -Property @{ Name="House Jorasco"; Slug="house_jorasco"; Region=1; OutW=2372; OutH=1994; OrigW=659.0; OrigH=554.0; Bx0=69; Bx1=73; By0=195; By1=199; Ax=0.61139; BxC=11196.59; Ay=-0.60307; ByC=31843.08; RawDatMapFile=(Join-Path $rawMapDir "map_0x41009FE6.jpg"); MapOrigBx=71; MapOrigBy=198; MapOrigPxX=392.0; MapOrigPxY=504.0; MapPxPerM=1.5; RawOrthoPng=(Join-Path $scratchDir "hires_house_jorasco_raw.png"); OutJpgPath=(Join-Path $mapsOut "house_jorasco_3d_ortho.jpg"); CellM=1.6 }),
    (New-Object HavokHubCfg -Property @{ Name="The Twelve"; Slug="the_twelve"; Region=1; OutW=2790; OutH=2100; OrigW=1033.0; OrigH=778.0; Bx0=52; Bx1=56; By0=183; By1=187; Ax=0.64938; BxC=8384.94; Ay=-0.63563; ByC=29931.99; RawDatMapFile=(Join-Path $rawMapDir "map_0x41009FE3.jpg"); MapOrigBx=54; MapOrigBy=185; MapOrigPxX=392.0; MapOrigPxY=504.0; MapPxPerM=1.5; RawOrthoPng=(Join-Path $scratchDir "hires_the_twelve_raw.png"); OutJpgPath=(Join-Path $mapsOut "the_twelve_3d_ortho.jpg"); CellM=1.8 }),
    (New-Object HavokHubCfg -Property @{ Name="House Phiarlan"; Slug="house_phiarlan"; Region=1; OutW=2372; OutH=2034; OrigW=659.0; OrigH=565.0; Bx0=72; Bx1=75; By0=193; By1=196; Ax=0.55721; BxC=11641.01; Ay=-0.55863; ByC=31340.74; RawDatMapFile=(Join-Path $rawMapDir "map_0x41009FE5.jpg"); MapOrigBx=74; MapOrigBy=195; MapOrigPxX=391.0; MapOrigPxY=503.0; MapPxPerM=1.5; RawOrthoPng=(Join-Path $scratchDir "hires_house_phiarlan_raw.png"); OutJpgPath=(Join-Path $mapsOut "house_phiarlan_3d_ortho.jpg"); CellM=1.6 }),
    (New-Object HavokHubCfg -Property @{ Name="House Deneith"; Slug="house_deneith"; Region=1; OutW=2577; OutH=1893; OrigW=859.0; OrigH=631.0; Bx0=67; Bx1=71; By0=192; By1=196; Ax=0.54661; BxC=10801.99; Ay=-0.55046; ByC=31268.21; WaterZ=141.0; WaterMinX=11200.0; RawDatMapFile=(Join-Path $rawMapDir "map_0x41009FE4.jpg"); MapOrigBx=68; MapOrigBy=194; MapOrigPxX=392.0; MapOrigPxY=504.0; MapPxPerM=1.5; RawOrthoPng=(Join-Path $scratchDir "hires_house_deneith_raw.png"); OutJpgPath=(Join-Path $mapsOut "house_deneith_3d_ortho.jpg"); CellM=1.6 }),
    (New-Object HavokHubCfg -Property @{ Name="House Cannith"; Slug="house_cannith"; Region=1; OutW=2491; OutH=2305; OrigW=859.0; OrigH=795.0; Bx0=88; Bx1=91; By0=197; By1=201; Ax=0.57503; BxC=14129.25; Ay=-0.57958; ByC=32114.45; IsSkyHub=$true; MinEntityZ=175.0; MaxEntityZ=900.0; MaxWalkZ=258.0; RawDatMapFile=(Join-Path $rawMapDir "map_0x410308D1.jpg"); MapOrigBx=88; MapOrigBy=200; MapOrigPxX=392.0; MapOrigPxY=503.0; MapPxPerM=1.5; RawOrthoPng=(Join-Path $scratchDir "hires_house_cannith_raw.png"); OutJpgPath=(Join-Path $mapsOut "house_cannith_3d_ortho.jpg"); CellM=1.8 }),
    (New-Object HavokHubCfg -Property @{ Name="Korthos"; Slug="korthos_village"; Region=1; OutW=2240; OutH=1829; OrigW=659.0; OrigH=538.0; Bx0=102; Bx1=105; By0=138; By1=140; Ax=0.42831; BxC=16492.83; Ay=-0.41923; ByC=22420.35; WaterZ=206.8; MinEntityZ=170.0; RawDatMapFile=(Join-Path $rawMapDir "map_0x41029274.jpg"); MapOrigBx=103; MapOrigBy=139; MapOrigPxX=904.0; MapOrigPxY=888.0; MapPxPerM=1.5; RawOrthoPng=(Join-Path $scratchDir "hires_korthos_village_raw.png"); OutJpgPath=(Join-Path $mapsOut "korthos_village_3d_ortho.jpg"); CellM=1.4 }),
    (New-Object HavokHubCfg -Property @{ Name="Lordsmarch Plaza"; Slug="lordsmarch"; Region=1; OutW=1674; OutH=1530; OrigW=279.0; OrigH=255.0; Bx0=74; Bx1=76; By0=218; By1=220; Ax=0.66667; BxC=11993.28; Ay=-0.68519; ByC=35205.87; RawDatMapFile=(Join-Path $rawMapDir "map_0x4102DF12.jpg"); MapOrigBx=75; MapOrigBy=219; MapOrigPxX=392.0; MapOrigPxY=504.0; MapPxPerM=1.5; RawOrthoPng=(Join-Path $scratchDir "hires_lordsmarch_raw.png"); OutJpgPath=(Join-Path $mapsOut "lordsmarch_3d_ortho.jpg"); CellM=1.0 }),
    (New-Object HavokHubCfg -Property @{ Name="Gatekeeper's Grove"; Slug="gatekeepers_grove"; Region=1; OutW=1836; OutH=1960; OrigW=459.0; OrigH=490.0; Bx0=165; Bx1=167; By0=177; By1=179; Ax=0.45413; BxC=26538.21; Ay=-0.47426; ByC=28660.83; RawDatMapFile=(Join-Path $rawMapDir "map_0x4104FCEA.jpg"); MapOrigBx=166; MapOrigBy=178; MapOrigPxX=200.0; MapOrigPxY=400.0; MapPxPerM=1.25; RawOrthoPng=(Join-Path $scratchDir "hires_gatekeepers_grove_raw.png"); OutJpgPath=(Join-Path $mapsOut "gatekeepers_grove_3d_ortho.jpg"); CellM=1.2 }),
    (New-Object HavokHubCfg -Property @{ Name="Sharn"; Slug="sharn"; Region=1; OutW=2314; OutH=1558; OrigW=609.0; OrigH=410.0; Bx0=195; Bx1=199; By0=234; By1=236; Ax=0.56800; BxC=31366.50; Ay=-0.58000; ByC=37791.00; IsSkyHub=$true; MinEntityZ=605.0; MaxEntityZ=700.0; MaxWalkZ=666.0; RawDatMapFile=(Join-Path $rawMapDir "map_0x4104AE72.jpg"); MapOrigBx=196; MapOrigBy=235; MapOrigPxX=200.0; MapOrigPxY=400.0; MapPxPerM=1.25; RawOrthoPng=(Join-Path $scratchDir "hires_sharn_raw.png"); OutJpgPath=(Join-Path $mapsOut "sharn_3d_ortho.jpg"); CellM=1.4 }),
    (New-Object HavokHubCfg -Property @{ Name="Eveningstar"; Slug="eveningstar"; Region=2; OutW=2542; OutH=3036; OrigW=1059.0; OrigH=1265.0; Bx0=124; Bx1=129; By0=129; By1=135; Ax=0.71070; BxC=19872.42; Ay=-0.70902; ByC=21570.19; WaterZ=188.6; MinEntityZ=150.0; RawDatMapFile=(Join-Path $rawMapDir "map_0x410376A9.jpg"); MapOrigBx=126; MapOrigBy=131; MapOrigPxX=400.0; MapOrigPxY=800.0; MapPxPerM=1.25; RawOrthoPng=(Join-Path $scratchDir "hires_eveningstar_raw.png"); OutJpgPath=(Join-Path $mapsOut "eveningstar_3d_ortho.jpg"); CellM=1.4 })
)

if ($Hubs -ne "All") {
    $want = $Hubs -split "," | ForEach-Object { $_.Trim() }
    $frameCfgs = [HavokHubCfg[]]@($frameCfgs | Where-Object { $want -contains $_.Name })
}
[HavokAll13Framer]::Run($DdoDir, $frameCfgs)
Write-Host "`nALL 13 TIER-1 HUBS ARE NOW 2x HI-RES FULL-SHADER + TIGHT HAVOK 0x66 FRAMED!"
Get-ChildItem -Path $mapsOut -Filter "*_3d_ortho.jpg" | Sort-Object Name | Select-Object Name, @{N='KB';E={[math]::Round($_.Length/1KB,1)}} | Format-Table -AutoSize
