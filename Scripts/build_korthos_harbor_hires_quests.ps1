# Hi-Res 3D Textured Ceiling-Culled Dungeon Map Renderer & .dat Entity/Link/Pin Extractor
# Upgrades ALL Korthos & Harbor Quest Interior Maps to crisp ~1800-2200px 3D Full-Shader
# orthographic floorplans built directly from 0x8021 EnvCell 3D room shells (0x01),
# 0x47 static dungeon props, 0x0E000006 dungeon map pins, and Object Links!
param(
    [string]$DdoDir = "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
    [string]$ArtDir = "",
    [string]$OnlySlug = "",
    [switch]$TestOnly
)

$ErrorActionPreference = "Stop"
if (-not $ArtDir) { throw "Specify -ArtDir pointing to the scratch renderer helper directory." }
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Web.Extensions

if (-not (Test-Path $DdoDir)) { $DdoDir = "D:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online" }
$repoRoot   = Split-Path -Parent $PSScriptRoot
$scratchDir = Join-Path $ArtDir "scratch"
$imgOutDir  = Join-Path $repoRoot "Images\Quest_Maps"
New-Item -ItemType Directory -Force -Path $imgOutDir | Out-Null

# Reuse full-shader texture/mesh decoders + DdoDatEngine core
$fsSrc  = [IO.File]::ReadAllText((Join-Path $scratchDir "render_marketplace_fullshader.ps1"))
$rSrc   = [IO.File]::ReadAllText((Join-Path $scratchDir "render_3d_ortho_maps.ps1"))
$datHdr = $rSrc.Substring($rSrc.IndexOf("using System;"), $rSrc.IndexOf("public class Tex2D") - $rSrc.IndexOf("using System;"))
$csStart = $fsSrc.IndexOf("public class Tex2DFS {")
$csEnd   = $fsSrc.IndexOf("public static void RenderMarketplaceFullShader")
$helperClasses = $fsSrc.Substring($csStart, $csEnd - $csStart)

$decSrc = [IO.File]::ReadAllText((Join-Path $repoRoot "Scripts\ddo_dat_decoder.ps1"), [Text.Encoding]::UTF8)
$dcs0 = $decSrc.IndexOf("public struct DdoDatEntry")
$dcs1 = $decSrc.IndexOf("'@", $dcs0)
$datEngineCs = $decSrc.Substring($dcs0, $dcs1 - $dcs0)

$cs = $datHdr + "`n" + $datEngineCs + "`n" + $helperClasses + @'
    public class QuestRenderSpec {
        public string QuestName, Slug, ParentHub, AreaName;
        public int Level;
        public uint BlockDid, AreaDid;
        public bool IsOutdoor;
        public int OutBx0, OutBx1, OutBy0, OutBy1;
        public string OutJpgPath;
    }

    public class EnvCellSub01 {
        public uint Mat31Did;
        public float[] Pos;   // x,y,z
        public float[] Norm;  // nx,ny,nz (inward!)
        public float[] UV;    // u,v
        public ushort[] Tris; // triangle list indices
    }

    public class EnvCellMesh01 {
        public float[] Pos;
        public ushort[] Tris;
        public List<uint> Mat31Dids = new List<uint>();
        public List<EnvCellSub01> VisualSubs = new List<EnvCellSub01>();
        public float MinZ, MaxZ;
    }

    public class DungeonCellOut {
        public int Id;
        public double X, Y, Z, U, V;
        public bool Water, Lava, Ladder;
        public List<int> Nbrs = new List<int>();
    }

    public class DungeonNodeOut {
        public string Id, Type, Label, Note, DoorKind, PortalKind, OptMatch, RoomId;
        public int CellId, Order;
        public double U, V, X, Y, Z, CombatSec, InteractSec = -1.0, OptPct, OptShare = 1.0, ChestShare;
        public List<string> Requires = new List<string>();
        public List<string> Unlocks = new List<string>();
        public int[] EdgeBlock;
        public string TargetDoorId;
    }

    public class TeleportLinkOut {
        public string Id, Label, ShortTag, Color, Kind, Note;
        public int FromCell, ToCell;
        public double FromU, FromV, ToU, ToV, CostSec, CurveOffset;
        public bool OneWay;
        public string GateDoorId;
    }

    public class QuestBakeResult {
        public string QuestName, Slug, ParentHub, AreaName, ImagePath, BlockDidHex;
        public int Level, Width, Height;
        public double Scale, ZMin, ZMax;
        public int StaticDoors, SecretDoors, Ladders, WaterVolumes, ScriptLinks, Traps, Shrines, ChestHints;
        public List<DungeonCellOut> Cells = new List<DungeonCellOut>();
        public List<DungeonNodeOut> Nodes = new List<DungeonNodeOut>();
        public List<TeleportLinkOut> TeleportLinks = new List<TeleportLinkOut>();
        public List<Tuple<string, string, double, double>> Floors = new List<Tuple<string, string, double, double>>();
    }

    static int ReadCount01(byte[] b, ref int p) {
        int b0 = b[p++];
        if ((b0 & 0x80) == 0) return b0;
        if ((b0 & 0x40) == 0) return ((b0 & 0x3F) << 8) | b[p++];
        int b1 = b[p++], b2 = b[p++], b3 = b[p++];
        return ((b0 & 0x3F) << 24) | (b1 << 16) | (b3 << 8) | b2;
    }

    static int FvfStride01(uint fvf) {
        int s = 0;
        if ((fvf & 0x02u) != 0) s += 12; // XYZ
        if ((fvf & 0x10u) != 0) s += 12; // NORMAL
        if ((fvf & 0x40u) != 0) s += 4;  // DIFFUSE
        if ((fvf & 0x80u) != 0) s += 4;  // SPECULAR
        int texCnt = (int)((fvf >> 8) & 0x0Fu);
        s += texCnt * 8;
        if ((fvf & 0x10000000u) != 0) s += 12; // Tangent
        if ((fvf & 0x20000000u) != 0) s += 12; // Binormal
        return s;
    }

    static int FvfUvOffset01(uint fvf) {
        int off = 0;
        if ((fvf & 0x02u) != 0) off += 12;
        if ((fvf & 0x10u) != 0) off += 12;
        if ((fvf & 0x40u) != 0) off += 4;
        if ((fvf & 0x80u) != 0) off += 4;
        return off;
    }

    static EnvCellMesh01 ParseEnv01(byte[] b, DdoDatArchive gend) {
        if (b == null || b.Length < 32) return null;
        int p = 5;
        int vc = ReadCount01(b, ref p);
        if (vc < 3 || vc > 20000 || p + vc * 12 + 4 > b.Length) return null;
        float[] pos = new float[vc * 3];
        float mnZ = 1e9f, mxZ = -1e9f;
        for (int i = 0; i < vc; i++) {
            float x = BitConverter.ToSingle(b, p + i * 12);
            float y = BitConverter.ToSingle(b, p + i * 12 + 4);
            float z = BitConverter.ToSingle(b, p + i * 12 + 8);
            if (float.IsNaN(x) || Math.Abs(x) > 2000 || Math.Abs(y) > 2000 || Math.Abs(z) > 2000) return null;
            pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
            if (z < mnZ) mnZ = z; if (z > mxZ) mxZ = z;
        }
        p += vc * 12;
        int tc = ReadCount01(b, ref p);
        if (tc < 1 || tc > 40000 || p + tc * 6 > b.Length) return null;
        ushort[] tris = new ushort[tc * 3];
        for (int i = 0; i < tc * 3; i++) {
            ushort idx = BitConverter.ToUInt16(b, p + i * 2);
            if (idx >= vc) return null;
            tris[i] = idx;
        }
        var m = new EnvCellMesh01 { Pos = pos, Tris = tris, MinZ = mnZ, MaxZ = mxZ };
        int tailStart = p + tc * 6;

        // Parse embedded high-res textured Visual Geometry block (matches BOTH 00 00 78 01 and 00 00 01 headers: [0x01][00 00 00 00][ver 1..4][nMat 1..64][0x31xxxxxx]!)
        int hdr = -1;
        for (int j = tailStart; j + 21 <= b.Length; j++) {
            if (b[j] == 0x01 && b[j+1] == 0 && b[j+2] == 0 && b[j+3] == 0 && b[j+4] == 0) {
                uint ver = BitConverter.ToUInt32(b, j + 5);
                uint nMatCand = BitConverter.ToUInt32(b, j + 9);
                uint m0 = BitConverter.ToUInt32(b, j + 13);
                if (ver >= 1 && ver <= 4 && nMatCand >= 1 && nMatCand <= 64 && (m0 >> 24) == 0x31 && (m0 & 0x00FF0000u) == 0) {
                    hdr = j - 3; // q = hdr + 12 == j + 9 (nMat)
                    break;
                }
            }
        }
        if (hdr >= 0) {
            try {
                int q = hdr + 12;
                uint nMat = BitConverter.ToUInt32(b, q); q += 4;
                if (nMat > 0 && nMat <= 64 && q + (int)nMat * 4 + 4 <= b.Length) {
                    uint[] matDids = new uint[nMat];
                    for (uint mi = 0; mi < nMat; mi++) {
                        matDids[mi] = BitConverter.ToUInt32(b, q); q += 4;
                        if (matDids[mi] != 0x31000073u && gend.ByDid.ContainsKey(matDids[mi]) && !m.Mat31Dids.Contains(matDids[mi]))
                            m.Mat31Dids.Add(matDids[mi]);
                    }
                    uint nSub = BitConverter.ToUInt32(b, q); q += 4;
                    if (nSub > 0 && nSub <= 64) {
                        var vPosList = new List<float[]>();
                        var vNormList = new List<float[]>();
                        var vUvList = new List<float[]>();
                        var vCnts = new List<int>();
                        bool ok = true;
                        for (uint s = 0; s < nSub; s++) {
                            if (q + 8 > b.Length) { ok = false; break; }
                            uint fvf = BitConverter.ToUInt32(b, q);
                            int vCount = (int)BitConverter.ToUInt32(b, q + 4);
                            q += 8;
                            int stride = FvfStride01(fvf);
                            int uvOff = FvfUvOffset01(fvf);
                            bool hasNorm = ((fvf & 0x10u) != 0);
                            bool hasUv = (((fvf >> 8) & 0x0Fu) > 0);
                            if (stride < 12 || vCount <= 0 || vCount > 65535 || q + vCount * stride + 28 > b.Length) { ok = false; break; }
                            float[] vp = new float[vCount * 3];
                            float[] vn = new float[vCount * 3];
                            float[] vu = new float[vCount * 2];
                            for (int vi = 0; vi < vCount; vi++) {
                                int vo = q + vi * stride;
                                float vx = BitConverter.ToSingle(b, vo), vy = BitConverter.ToSingle(b, vo + 4), vz = BitConverter.ToSingle(b, vo + 8);
                                vp[vi*3] = vx; vp[vi*3+1] = vy; vp[vi*3+2] = vz;
                                if (vz < m.MinZ) m.MinZ = vz; if (vz > m.MaxZ) m.MaxZ = vz;
                                if (hasNorm) {
                                    vn[vi*3] = BitConverter.ToSingle(b, vo + 12);
                                    vn[vi*3+1] = BitConverter.ToSingle(b, vo + 16);
                                    vn[vi*3+2] = BitConverter.ToSingle(b, vo + 20);
                                } else { vn[vi*3+2] = 1f; }
                                if (hasUv) {
                                    vu[vi*2] = BitConverter.ToSingle(b, vo + uvOff);
                                    vu[vi*2+1] = BitConverter.ToSingle(b, vo + uvOff + 4);
                                }
                            }
                            vPosList.Add(vp); vNormList.Add(vn); vUvList.Add(vu); vCnts.Add(vCount);
                            q += vCount * stride + 28; // 24B AABB + 4B flags
                        }
                        if (ok && q + 4 <= b.Length) {
                            uint nIB = BitConverter.ToUInt32(b, q); q += 4;
                            var ibList = new List<ushort[]>();
                            if (nIB > 0 && nIB <= 64) {
                                for (uint s = 0; s < nIB; s++) {
                                    if (q + 4 > b.Length) { ok = false; break; }
                                    int ic = (int)BitConverter.ToUInt32(b, q); q += 4;
                                    if (ic < 0 || ic > 200000 || q + ic * 2 > b.Length) { ok = false; break; }
                                    ushort[] idxArr = new ushort[ic];
                                    for (int k = 0; k < ic; k++) idxArr[k] = BitConverter.ToUInt16(b, q + k * 2);
                                    ibList.Add(idxArr);
                                    q += ic * 2;
                                }
                            } else ok = false;

                            if (ok && ibList.Count > 0) {
                                // Try explicit draw-call table right after IBs: unk1(4), unk2(4), nDraws(4), [0x04, matIdx(4), vbIdx(4), ibIdx(4)]
                                bool parsedDraws = false;
                                if (q + 12 <= b.Length) {
                                    uint nDraws = BitConverter.ToUInt32(b, q + 8);
                                    if (nDraws > 0 && nDraws <= 64 && q + 12 + (int)nDraws * 13 <= b.Length && b[q + 12] == 0x04) {
                                        int dq = q + 12;
                                        bool dOk = true;
                                        var tmpSubs = new List<EnvCellSub01>();
                                        for (uint di = 0; di < nDraws; di++) {
                                            if (b[dq] != 0x04) { dOk = false; break; }
                                            uint mi = BitConverter.ToUInt32(b, dq + 1);
                                            uint vi = BitConverter.ToUInt32(b, dq + 5);
                                            uint ii = BitConverter.ToUInt32(b, dq + 9);
                                            dq += 13;
                                            if (mi >= nMat || vi >= nSub || ii >= nIB) { dOk = false; break; }
                                            if (matDids[mi] == 0x31000073u) continue; // Skip invisible portal/blocker plane!
                                            tmpSubs.Add(new EnvCellSub01 { Mat31Did = matDids[mi], Pos = vPosList[(int)vi], Norm = vNormList[(int)vi], UV = vUvList[(int)vi], Tris = ibList[(int)ii] });
                                        }
                                        if (dOk) { m.VisualSubs.AddRange(tmpSubs); parsedDraws = true; }
                                    }
                                }
                                if (!parsedDraws) {
                                    int cnt = Math.Min(vPosList.Count, ibList.Count);
                                    for (int s = 0; s < cnt; s++) {
                                        uint md = (s < matDids.Length) ? matDids[s] : matDids[0];
                                        if (md == 0x31000073u) continue;
                                        m.VisualSubs.Add(new EnvCellSub01 { Mat31Did = md, Pos = vPosList[s], Norm = vNormList[s], UV = vUvList[s], Tris = ibList[s] });
                                    }
                                }
                            }
                        }
                    }
                }
            } catch {}
        }
        return m;
    }

    public class DungeonLightPt {
        public double X, Y, Z, Range, Falloff, R, G, B, Gain;
    }

    static double[] ChamferDistByte(byte[] mask, int H, int W) {
        var d = new double[W * H];
        for (int i = 0; i < W * H; i++) d[i] = (mask[i] != 0) ? 0.0 : 9999.0;
        for (int y = 0; y < H; y++) {
            int ro = y * W;
            for (int x = 0; x < W; x++) {
                double v = d[ro + x];
                if (x > 0) v = Math.Min(v, d[ro + x - 1] + 1.0);
                if (y > 0) v = Math.Min(v, d[ro - W + x] + 1.0);
                if (x > 0 && y > 0) v = Math.Min(v, d[ro - W + x - 1] + 1.4142);
                if (x + 1 < W && y > 0) v = Math.Min(v, d[ro - W + x + 1] + 1.4142);
                d[ro + x] = v;
            }
        }
        for (int y = H - 1; y >= 0; y--) {
            int ro = y * W;
            for (int x = W - 1; x >= 0; x--) {
                double v = d[ro + x];
                if (x + 1 < W) v = Math.Min(v, d[ro + x + 1] + 1.0);
                if (y + 1 < H) v = Math.Min(v, d[ro + W + x] + 1.0);
                if (x + 1 < W && y + 1 < H) v = Math.Min(v, d[ro + W + x + 1] + 1.4142);
                if (x > 0 && y + 1 < H) v = Math.Min(v, d[ro + W + x - 1] + 1.4142);
                d[ro + x] = v;
            }
        }
        return d;
    }

    static void ApplyPronouncedDungeonWalls(
        byte[] finalRgb, byte[] rBuf, byte[] gBuf, byte[] bBuf, byte[] maskBuf, byte[] reachMask,
        double[] distOut, float[] zBuf, float[] floorZ, byte[] vertWallMask, int W, int H, double pxPerM, byte[] gammaLut)
    {
        double avgR = 0, avgG = 0, avgB = 0; int avgCnt = 0;
        for (int i = 0; i < W * H; i += 7) {
            if (maskBuf[i] == 1 || maskBuf[i] == 2) {
                avgR += rBuf[i]; avgG += gBuf[i]; avgB += bBuf[i]; avgCnt++;
            }
        }
        if (avgCnt > 0) { avgR /= avgCnt; avgG /= avgCnt; avgB /= avgCnt; }
        else { avgR = 112; avgG = 108; avgB = 100; }
        double baseWallR = avgR * 0.50 + 132.0 * 0.50;
        double baseWallG = avgG * 0.50 + 128.0 * 0.50;
        double baseWallB = avgB * 0.50 + 120.0 * 0.50;

        double innerCrevM = 0.24;
        double wallTopEndM = 1.05;
        double outerBevelM = 1.38;

        for (int py = 1; py < H - 1; py++) {
            int ro = py * W;
            for (int px = 1; px < W - 1; px++) {
                int idx = ro + px;
                if (reachMask[idx] != 0) {
                    bool edge1 = (reachMask[idx - 1] == 0 || reachMask[idx + 1] == 0 || reachMask[idx - W] == 0 || reachMask[idx + W] == 0);
                    if (edge1) {
                        int o = idx * 4;
                        finalRgb[o]     = (byte)(finalRgb[o] * 0.72);
                        finalRgb[o + 1] = (byte)(finalRgb[o + 1] * 0.72);
                        finalRgb[o + 2] = (byte)(finalRgb[o + 2] * 0.72);
                    }
                    continue;
                }
                double dM = distOut[idx] / pxPerM;
                if (dM > outerBevelM + 0.1) continue;

                double gx = distOut[idx + 1] - distOut[idx - 1];
                double gy = distOut[idx + W] - distOut[idx - W];
                double gl = Math.Sqrt(gx * gx + gy * gy);
                if (gl > 1e-4) { gx /= gl; gy /= gl; } else { gx = 0; gy = 0; }
                double bevelDot = -(gx * 0.707 + gy * 0.707);

                double wR = baseWallR, wG = baseWallG, wB = baseWallB;
                if (maskBuf[idx] != 0) {
                    wR = rBuf[idx] * 0.48 + baseWallR * 0.52;
                    wG = gBuf[idx] * 0.48 + baseWallG * 0.52;
                    wB = bBuf[idx] * 0.48 + baseWallB * 0.52;
                }
                double grain = 0.94 + 0.06 * Math.Sin(px * 0.72 + py * 0.31) * Math.Cos(py * 0.65 - px * 0.24);
                wR *= grain; wG *= grain; wB *= grain;

                double outR, outG, outB, alpha = 1.0;
                if (dM <= innerCrevM) {
                    double t = dM / innerCrevM;
                    double shade = 0.26 + 0.42 * t;
                    outR = wR * shade; outG = wG * shade; outB = wB * shade;
                    alpha = 0.92;
                } else if (dM <= wallTopEndM) {
                    double u = (dM - innerCrevM) / (wallTopEndM - innerCrevM);
                    double crest = (u < 0.30) ? (1.26 - u * 0.45) : (1.12 - (u - 0.30) * 0.38);
                    double dirLit = 1.0 + bevelDot * 0.28;
                    double mult = 0.68 * crest * dirLit;
                    outR = wR * mult; outG = wG * mult; outB = wB * mult;
                    alpha = (maskBuf[idx] == 0) ? 0.96 : (0.94 - u * 0.14);
                } else {
                    double u = (dM - wallTopEndM) / (outerBevelM - wallTopEndM);
                    double shade = 0.24 * (1.0 - 0.4 * u);
                    outR = wR * shade; outG = wG * shade; outB = wB * shade;
                    alpha = (1.0 - u) * 0.88;
                }

                if (vertWallMask != null && vertWallMask[idx] != 0 && dM > innerCrevM && dM < wallTopEndM) {
                    outR *= 1.10; outG *= 1.10; outB *= 1.10;
                }

                int bo = idx * 4;
                double curB = finalRgb[bo], curG = finalRgb[bo + 1], curR = finalRgb[bo + 2];
                byte nr = gammaLut[Math.Max(0, Math.Min(255, (int)outR))];
                byte ng = gammaLut[Math.Max(0, Math.Min(255, (int)outG))];
                byte nb = gammaLut[Math.Max(0, Math.Min(255, (int)outB))];
                finalRgb[bo]     = (byte)Math.Max(0, Math.Min(255, (int)(curB * (1.0 - alpha) + nb * alpha)));
                finalRgb[bo + 1] = (byte)Math.Max(0, Math.Min(255, (int)(curG * (1.0 - alpha) + ng * alpha)));
                finalRgb[bo + 2] = (byte)Math.Max(0, Math.Min(255, (int)(curR * (1.0 - alpha) + nr * alpha)));
            }
        }
    }

    static bool SkipDungeonVisualEntity(string name) {
        if (string.IsNullOrEmpty(name)) return false;
        string lo = name.ToLowerInvariant();
        if (lo.Contains("fx_") || lo.Contains("vfx") || lo.Contains("fog") || lo.Contains("emitter") || lo.Contains("particle") ||
            lo.Contains("sound") || lo.Contains("amb_") || lo.Contains("trigger") || lo.Contains("volume") || lo.Contains("spawn") ||
            lo.Contains("camera") || lo.Contains("portal_fx") || lo.Contains("ceiling") || lo.Contains("roof") || lo.Contains("sky") ||
            lo.Contains("cobweb") || lo.Contains("lightray") || lo.Contains("lightband") || lo.Contains("windowglow") ||
            lo.Contains("dec_ls_") || lo.Contains("ls_generic") || lo.Contains("halo") || lo.Contains("lensflare"))
            return true;
        return false;
    }

    static void SaveJpegQ(Bitmap bmp, string outPath, long quality) {
        ImageCodecInfo jpg = null;
        foreach (var c in ImageCodecInfo.GetImageEncoders()) if (c.FormatID == ImageFormat.Jpeg.Guid) { jpg = c; break; }
        if (jpg != null) {
            var ep = new EncoderParameters(1);
            ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, quality);
            bmp.Save(outPath, jpg, ep);
        } else bmp.Save(outPath, ImageFormat.Jpeg);
    }

    static string CleanLbl(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        s = s.Trim();
        if (s.Length >= 2 && s[0] == '"' && s[s.Length - 1] == '"') s = s.Substring(1, s.Length - 2);
        return s.Replace("\\q", "\"").Trim();
    }

    public static List<QuestBakeResult> BakeAllQuests(string ddoDir, QuestRenderSpec[] specs) {
        var results = new List<QuestBakeResult>();
        var eng  = DdoDatEngine.Open(ddoDir, true);
        var allPins = eng.ReadAllWorldMapPins();
        var pinsByArea = new Dictionary<uint, List<DdoMapPin>>();
        foreach (var pin in allPins) {
            if (pin.AreaDid == 0) continue;
            if (!pinsByArea.ContainsKey(pin.AreaDid)) pinsByArea[pin.AreaDid] = new List<DdoMapPin>();
            pinsByArea[pin.AreaDid].Add(pin);
        }

        var gend = DdoDatArchive.Open(Path.Combine(ddoDir, "client_general.dat"));
        var gdat = DdoDatArchive.Open(Path.Combine(ddoDir, "client_gamelogic.dat"));
        var mdat = DdoDatArchive.Open(Path.Combine(ddoDir, "client_mesh.dat"));
        var sdat = DdoDatArchive.Open(Path.Combine(ddoDir, "client_surface.dat"));
        var hdat = DdoDatArchive.Open(Path.Combine(ddoDir, "client_highres.dat"));
        string hauxPath = Path.Combine(ddoDir, "client_highres_aux_1.datx");
        var haux = File.Exists(hauxPath) ? DdoDatArchive.Open(hauxPath) : null;
        var cdat = DdoDatArchive.Open(Path.Combine(ddoDir, "client_cell_1.dat"));

        using (var gFs   = File.Open(gdat.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var genFs = File.Open(gend.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var mFs   = File.Open(mdat.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var sFs   = File.Open(sdat.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var hFs   = File.Open(hdat.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var hAuxFs = (haux != null) ? File.Open(haux.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite) : null)
        using (var cFs   = File.Open(cdat.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {

            var texCache = new Dictionary<uint, Tex2DFS>();
            Func<uint, Tex2DFS> loadTex40 = (d40) => {
                Tex2DFS t; if (texCache.TryGetValue(d40, out t)) return t;
                if (d40 == 0x40000000u || d40 == 0x4000000Fu) { texCache[d40] = null; return null; }
                var b40 = gend.ReadDid(genFs, d40);
                if (b40 != null && b40.Length >= 13) {
                    int mCnt = BitConverter.ToInt32(b40, 5);
                    if (mCnt > 0 && mCnt <= 16 && 9 + mCnt * 4 <= b40.Length) {
                        for (int k = 0; k < mCnt; k++) {
                            uint d41 = BitConverter.ToUInt32(b40, 9 + k * 4);
                            if ((d41 >> 24) != 0x41) continue;
                            byte[] raw41 = null;
                            if (hdat.ByDid.ContainsKey(d41)) raw41 = hdat.ReadDid(hFs, d41);
                            else if (haux != null && haux.ByDid.ContainsKey(d41)) raw41 = haux.ReadDid(hAuxFs, d41);
                            else if (sdat.ByDid.ContainsKey(d41)) raw41 = sdat.ReadDid(sFs, d41);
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
                var b31 = gend.ReadDid(genFs, d31);
                if (b31 != null) {
                    Tex2DFS bestDiff = null, bestNorm = null;
                    bool bestDiffExplicit = false, alphaTest = false;
                    for (int j = 4; j <= b31.Length - 4; j++) {
                        uint v30 = BitConverter.ToUInt32(b31, j);
                        if ((v30 >> 24) == 0x30 && gend.ByDid.ContainsKey(v30)) {
                            var b30 = gend.ReadDid(genFs, v30);
                            if (b30 == null) continue;
                            Tex2DFS diff = null, norm = null;
                            bool diffExp = false;
                            for (int k = 4; k <= b30.Length - 4; k++) {
                                uint v40 = BitConverter.ToUInt32(b30, k);
                                if ((v40 >> 24) != 0x40 || !gend.ByDid.ContainsKey(v40)) continue;
                                if (v40 == 0x40000000u || v40 == 0x4000000Fu) continue;
                                uint pid = (k >= 10) ? BitConverter.ToUInt32(b30, k - 10) : 0u;
                                var tx = loadTex40(v40);
                                if (tx == null) continue;
                                if (pid == 0x00000BB8u) { diff = tx; diffExp = true; }
                                else if (pid == 0x00000BC3u) { if (norm == null) norm = tx; }
                                else if (!diffExp && diff == null && !LooksLikeNormalMap(tx)) { diff = tx; }
                                else if (norm == null && LooksLikeNormalMap(tx)) { norm = tx; }
                            }
                            if (diff != null && (!bestDiffExplicit || (diffExp && (bestDiff == null || diff.W > bestDiff.W)))) {
                                bestDiff = diff;
                                bestDiffExplicit = diffExp;
                                if (norm != null) bestNorm = norm;
                                alphaTest = diff.IsDxt1Cutout;
                            } else if (norm != null && bestNorm == null) {
                                bestNorm = norm;
                            }
                        }
                    }
                    if (bestDiff != null) {
                        mi = new MatInfoFS { Diffuse = bestDiff, Normal = bestNorm, AlphaTest = alphaTest };
                    }
                }
                matCache[d31] = mi;
                return mi;
            };

            var envCache = new Dictionary<uint, EnvCellMesh01>();
            Func<uint, EnvCellMesh01> loadEnv01 = (d01) => {
                EnvCellMesh01 m; if (envCache.TryGetValue(d01, out m)) return m;
                m = ParseEnv01(gend.ReadDid(genFs, d01), gend);
                envCache[d01] = m;
                return m;
            };

            var entMeshCache = new Dictionary<uint, List<SubMeshFS>>();
            Func<uint, int, List<SubMeshFS>> loadEnt47 = null;
            loadEnt47 = (d47, depth) => {
                List<SubMeshFS> list; if (entMeshCache.TryGetValue(d47, out list)) return list;
                list = new List<SubMeshFS>();
                if (depth > 3) return list;
                var b47 = gdat.ReadDid(gFs, d47);
                if (b47 != null) {
                    var seen06 = new HashSet<uint>();
                    for (int j = 4; j <= b47.Length - 4; j++) {
                        uint v = BitConverter.ToUInt32(b47, j);
                        if ((v >> 24) == 0x1F && gend.ByDid.ContainsKey(v)) {
                            var b1f = gend.ReadDid(genFs, v); if (b1f == null) continue;
                            for (int k = 4; k <= b1f.Length - 4; k++) {
                                uint v04 = BitConverter.ToUInt32(b1f, k);
                                if ((v04 >> 24) == 0x04 && gend.ByDid.ContainsKey(v04)) {
                                    var b04 = gend.ReadDid(genFs, v04); if (b04 == null) continue;
                                    uint best06 = 0, bestSz = 0;
                                    for (int m = 4; m <= b04.Length - 4; m++) {
                                        uint v06 = BitConverter.ToUInt32(b04, m);
                                        if ((v06 >> 24) == 0x06 && mdat.ByDid.ContainsKey(v06) && mdat.ByDid[v06].Size > bestSz) {
                                            bestSz = mdat.ByDid[v06].Size; best06 = v06;
                                        }
                                    }
                                    if (best06 != 0 && seen06.Add(best06))
                                        list.AddRange(ParseMesh06(mdat.ReadDid(mFs, best06), loadMat31));
                                }
                            }
                        }
                    }
                    // Recurse into 0x07 child entities & parent 0x47 template (restores sarcophagi, breakables, puddles, bloodstains, lanterns!)
                    if (list.Count == 0 && depth < 3) {
                        var seenChild47 = new HashSet<uint>();
                        for (int j = 4; j <= b47.Length - 4; j++) {
                            uint v07 = BitConverter.ToUInt32(b47, j);
                            if ((v07 >> 24) == 0x07 && gdat.ByDid.ContainsKey(v07)) {
                                var b07 = gdat.ReadDid(gFs, v07);
                                if (b07 != null) {
                                    for (int q = 4; q <= b07.Length - 4; q++) {
                                        uint c47 = BitConverter.ToUInt32(b07, q);
                                        if ((c47 >> 24) == 0x47 && c47 != d47 && gdat.ByDid.ContainsKey(c47) && seenChild47.Add(c47))
                                            list.AddRange(loadEnt47(c47, depth + 1));
                                    }
                                }
                            }
                        }
                    }
                    if (list.Count == 0 && b47.Length >= 16) {
                        uint p47 = BitConverter.ToUInt32(b47, 12);
                        if ((p47 >> 24) == 0x47 && p47 != d47 && gdat.ByDid.ContainsKey(p47))
                            list.AddRange(loadEnt47(p47, depth + 1));
                    }
                }
                entMeshCache[d47] = list;
                return list;
            };

            double lx = -0.42, ly = 0.38, lz = 0.82;
            double llen = Math.Sqrt(lx*lx + ly*ly + lz*lz); lx /= llen; ly /= llen; lz /= llen;
            byte[] gammaLut = new byte[256];
            for (int gi = 0; gi < 256; gi++) gammaLut[gi] = (byte)Math.Max(0, Math.Min(255, (int)Math.Round(Math.Pow(gi / 255.0, 0.90) * 255.0)));

            foreach (var sp in specs) {
                byte[] blk = cdat.ReadDid(cFs, sp.BlockDid);
                if (blk == null || blk.Length < 48) { Console.WriteLine("  SKIP missing block: " + sp.QuestName); continue; }

                // Special-Case Hub-and-Spoke 6-Chamber Composite Renderer for Housekeeping (The Hut from Beyond)!
                if (sp.Slug == "housekeeping") {
                    var hkAllEnts = new List<Tuple<uint, double[], double[], string>>();
                    var hkAllLights = new List<DungeonLightPt>();
                    var hkEntOffs = new List<int>();
                    for (int i = 0; i <= blk.Length - 48; i++) {
                        if (blk[i+3] == 0x01 && (blk[i+2] & 0xF0) == 0x10 && blk[i+7] == 0x47) { hkEntOffs.Add(i); i += 40; }
                    }
                    for (int ei = 0; ei < hkEntOffs.Count; ei++) {
                        int i = hkEntOffs[ei];
                        int nextEnt = (ei + 1 < hkEntOffs.Count) ? Math.Min(hkEntOffs[ei + 1], i + 450) : Math.Min(blk.Length, i + 450);
                        uint did47 = BitConverter.ToUInt32(blk, i + 4);
                        if (!gdat.ByDid.ContainsKey(did47)) continue;
                        float ex = BitConverter.ToSingle(blk, i+8), ey = BitConverter.ToSingle(blk, i+12), ez = BitConverter.ToSingle(blk, i+16);
                        double qw = BitConverter.ToSingle(blk, i+20), qx = BitConverter.ToSingle(blk, i+24), qy = BitConverter.ToSingle(blk, i+28), qz = BitConverter.ToSingle(blk, i+32);
                        if (float.IsNaN(ex) || Math.Abs(ex) > 4000) continue;
                        string ename = ""; int nameEnd = Math.Min(nextEnt, i + 120);
                        int lim = Math.Min(nextEnt - 7, i + 260);
                        for (int p = i + 36; p < lim; p++) {
                            if (blk[p]=='.' && blk[p+1]=='e' && blk[p+2]=='n' && blk[p+3]=='t' && blk[p+4]=='i' && blk[p+5]=='t' && blk[p+6]=='y') {
                                int s = p; while (s > i + 36 && blk[s-1] >= 32 && blk[s-1] < 127) s--;
                                ename = Encoding.ASCII.GetString(blk, s, p + 7 - s); nameEnd = p; break;
                            }
                        }
                        string elo = ename.ToLowerInvariant();
                        uint lDiff = 0; float lRange = 0f, lFall = 0.25f; uint lInt = 1;
                        for (int q = i + 36; q <= nextEnt - 12; q++) {
                            uint id1 = BitConverter.ToUInt32(blk, q), id2 = BitConverter.ToUInt32(blk, q + 4);
                            if (id1 == id2 && id1 > 0) {
                                if (id1 == 0x00000009u) { lDiff = BitConverter.ToUInt32(blk, q + 8); q += 7; }
                                else if (id1 == 0x00000008u) { lRange = BitConverter.ToSingle(blk, q + 8); q += 7; }
                                else if (id1 == 0x0000000Au) { lInt = BitConverter.ToUInt32(blk, q + 8); q += 7; }
                                else if (id1 == 0x0000037Fu) { lFall = BitConverter.ToSingle(blk, q + 8); q += 7; }
                            }
                        }
                        if ((lDiff & 0x00FFFFFFu) != 0) {
                            hkAllLights.Add(new DungeonLightPt {
                                X=ex, Y=ey, Z=ez, Range=(lRange>1.5f && lRange<80f)?lRange:14.0, Falloff=Math.Max(0.05, Math.Min(2.0, lFall)),
                                R=((lDiff>>16)&255)/255.0, G=((lDiff>>8)&255)/255.0, B=(lDiff&255)/255.0, Gain=(lInt>=6)?1.15:0.90
                            });
                        } else if (elo.Contains("ls_os_skull") || elo.Contains("lantern") || elo.Contains("window_lit") || elo.Contains("firepit")) {
                            hkAllLights.Add(new DungeonLightPt { X=ex, Y=ey, Z=ez, Range=12.0, Falloff=0.25, R=0.95, G=0.52, B=0.26, Gain=0.58 });
                        }
                        if (elo.Contains("invisible_physics") || elo.Contains("invisible_barrier") || elo.Contains("fx_") || elo.Contains("fog") ||
                            elo.Contains("lightray") || elo.Contains("butterfly") || elo.Contains("windowglow") || elo.Contains("depth_mask") ||
                            elo.Contains("exit_mask") || elo.Contains("well_mask") || elo.Contains("roof_conical")) continue;
                        double sx = 1, sy = 1, sz = 1; TryExtractEntityScale(blk, i + 36, nameEnd, out sx, out sy, out sz);
                        double ql = Math.Sqrt(qw*qw + qx*qx + qy*qy + qz*qz);
                        if (ql > 1e-5) { qw /= ql; qx /= ql; qy /= ql; qz /= ql; } else { qw = 1; qx = qy = qz = 0; }
                        hkAllEnts.Add(Tuple.Create(did47, new double[] { ex, ey, ez, qw, qx, qy, qz }, new double[] { sx, sy, sz }, elo));
                    }

                    var hkMainEnvCells = new List<Tuple<uint, double[]>>();
                    for (int i = 0; i < blk.Length - 48; i++) {
                        byte b0 = blk[i];
                        if ((b0 == 0x7B || b0 == 0x5B) && blk[i+1] == 0x01 && blk[i+2] == 0xA2 && blk[i+3] == 0x04) {
                            float ox = BitConverter.ToSingle(blk, i + 6), oy = BitConverter.ToSingle(blk, i + 10), oz = BitConverter.ToSingle(blk, i + 14);
                            bool hasQ = ((b0 & 0x20) != 0);
                            double qw = 1, qx = 0, qy = 0, qz = 0;
                            if (hasQ) {
                                qw = BitConverter.ToSingle(blk, i+18); qx = BitConverter.ToSingle(blk, i+22);
                                qy = BitConverter.ToSingle(blk, i+26); qz = BitConverter.ToSingle(blk, i+30);
                                double ql = Math.Sqrt(qw*qw+qx*qx+qy*qy+qz*qz); if (ql>1e-5) { qw/=ql; qx/=ql; qy/=ql; qz/=ql; }
                            }
                            int didOff = hasQ ? (i + 38) : (i + 22);
                            uint envDid = BitConverter.ToUInt32(blk, didOff);
                            if ((envDid >> 24) != 0x01 || envDid == 0x0100019Eu) continue;
                            if (oz <= -225.0f) hkMainEnvCells.Add(Tuple.Create(envDid, new double[] { ox, oy, oz, qw, qx, qy, qz }));
                        }
                    }

                    int fullW = 1920, fullH = 1444;
                    double hkSvgScale = 1000.0 / (double)fullW;
                    int hkSvgW = 1000, hkSvgH = (int)Math.Round(fullH * hkSvgScale);

                    // Panel descriptor: [destX, destY, pW, pH, x0, x1, y0, y1, zMinCut, zMaxCut]
                    Func<string, string, Color, int, int, int, int, double, double, double, double, double, double, bool, Bitmap> renderHkPanel =
                        (pTitle, pSub, accentCol, dstX, dstY, pW, pH, rx0, rx1, ry0, ry1, zMinCut, zMaxCut, includeMainEnv) =>
                    {
                        double hkSpanX = rx1 - rx0, hkSpanY = ry1 - ry0;
                        double pPxPerM = Math.Min((pW - 28.0) / hkSpanX, (pH - 54.0) / hkSpanY);
                        double cxW = (rx0 + rx1) * 0.5, cyW = (ry0 + ry1) * 0.5;
                        Func<double, double> pToX = (wx) => pW * 0.5 + (wx - cxW) * pPxPerM;
                        Func<double, double> pToY = (wy) => 42.0 + (pH - 50.0) * 0.5 - (wy - cyW) * pPxPerM;

                        float[] pZ = new float[pW * pH];
                        byte[] pR = new byte[pW * pH], pG = new byte[pW * pH], pB = new byte[pW * pH], pM = new byte[pW * pH];
                        sbyte[] pNx = new sbyte[pW * pH], pNy = new sbyte[pW * pH], pNz = new sbyte[pW * pH];
                        for (int hi = 0; hi < pW * pH; hi++) { pZ[hi] = -1e9f; pR[hi]=14; pG[hi]=18; pB[hi]=26; pNz[hi]=127; }

                        if (includeMainEnv) {
                            foreach (var mc in hkMainEnvCells) {
                                var m01 = loadEnv01(mc.Item1); if (m01 == null) continue;
                                var mTr = mc.Item2;
                                foreach (var vs in m01.VisualSubs) {
                                    var mInfo = loadMat31(vs.Mat31Did); Tex2DFS dTex = (mInfo != null) ? mInfo.Diffuse : null;
                                    int nv = vs.Pos.Length / 3;
                                    double[] wxA = new double[nv], wyA = new double[nv], wzA = new double[nv], nxA = new double[nv], nyA = new double[nv], nzA = new double[nv], pxA = new double[nv], pyA = new double[nv];
                                    for (int vi = 0; vi < nv; vi++) {
                                        double rx, ry, rz, rnx, rny, rnz;
                                        RotateByQuat(mTr[3],mTr[4],mTr[5],mTr[6], vs.Pos[vi*3],vs.Pos[vi*3+1],vs.Pos[vi*3+2], out rx, out ry, out rz);
                                        RotateByQuat(mTr[3],mTr[4],mTr[5],mTr[6], vs.Norm[vi*3],vs.Norm[vi*3+1],vs.Norm[vi*3+2], out rnx, out rny, out rnz);
                                        wxA[vi]=mTr[0]+rx; wyA[vi]=mTr[1]+ry; wzA[vi]=mTr[2]+rz;
                                        nxA[vi]=rnx; nyA[vi]=rny; nzA[vi]=rnz;
                                        pxA[vi]=pToX(wxA[vi]); pyA[vi]=pToY(wyA[vi]);
                                    }
                                    int nt = vs.Tris.Length / 3;
                                    for (int ti = 0; ti < nt; ti++) {
                                        int ia=vs.Tris[ti*3], ib=vs.Tris[ti*3+1], ic=vs.Tris[ti*3+2]; if (ia>=nv||ib>=nv||ic>=nv) continue;
                                        double vnz = (nzA[ia]+nzA[ib]+nzA[ic])/3.0; if (vnz < 0.25) continue;
                                        double avgZ = (wzA[ia]+wzA[ib]+wzA[ic])/3.0; if (avgZ > zMaxCut || avgZ < zMinCut) continue;
                                        double ax=pxA[ia], ay=pyA[ia], bx=pxA[ib], by=pyA[ib], cx=pxA[ic], cy=pyA[ic];
                                        double area = (bx-ax)*(cy-ay) - (cx-ax)*(by-ay); if (Math.Abs(area) < 0.05) continue;
                                        int bx0 = Math.Max(0, (int)Math.Floor(Math.Min(ax, Math.Min(bx, cx))));
                                        int bx1 = Math.Min(pW-1, (int)Math.Ceiling(Math.Max(ax, Math.Max(bx, cx))));
                                        int by0 = Math.Max(0, (int)Math.Floor(Math.Min(ay, Math.Min(by, cy))));
                                        int by1 = Math.Min(pH-1, (int)Math.Ceiling(Math.Max(ay, Math.Max(by, cy))));
                                        double invA = 1.0 / area;
                                        for (int py = by0; py <= by1; py++) {
                                            double pyC = py + 0.5;
                                            for (int px = bx0; px <= bx1; px++) {
                                                double pxC = px + 0.5;
                                                double w0 = ((bx-pxC)*(cy-pyC) - (cx-pxC)*(by-pyC)) * invA;
                                                double w1 = ((cx-pxC)*(ay-pyC) - (ax-pxC)*(cy-pyC)) * invA;
                                                double w2 = 1.0 - w0 - w1;
                                                if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
                                                float zp = (float)(w0*wzA[ia] + w1*wzA[ib] + w2*wzA[ic]);
                                                int pidx = py * pW + px; if (zp <= pZ[pidx]) continue;
                                                double cr=108, cg=104, cb=98, ca=255;
                                                if (dTex != null) SampleTexBilinearRGBA(dTex, w0*vs.UV[ia*2]+w1*vs.UV[ib*2]+w2*vs.UV[ic*2], w0*vs.UV[ia*2+1]+w1*vs.UV[ib*2+1]+w2*vs.UV[ic*2+1], out cr, out cg, out cb, out ca);
                                                pZ[pidx]=zp; pM[pidx]=1;
                                                pR[pidx]=(byte)Math.Max(0,Math.Min(255,(int)cr)); pG[pidx]=(byte)Math.Max(0,Math.Min(255,(int)cg)); pB[pidx]=(byte)Math.Max(0,Math.Min(255,(int)cb));
                                                pNx[pidx]=0; pNy[pidx]=0; pNz[pidx]=127;
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        foreach (var ent in hkAllEnts) {
                            double[] eTr = ent.Item2, eSc = ent.Item3;
                            double ex = eTr[0], ey = eTr[1], ez = eTr[2];
                            if (ex < rx0 - 15 || ex > rx1 + 15 || ey < ry0 - 15 || ey > ry1 + 15) continue;
                            if (ez > zMaxCut || ez < zMinCut) continue;
                            if (includeMainEnv && (ent.Item4.Contains("ruin_interior_manor_wall") || ent.Item4.Contains("trans_cave_exit") || ent.Item4.Contains("trans_dungeonexit") || ent.Item4.Contains("treewall_facade") || ent.Item4.Contains("landmark_temple_ruin") || ex < -13.0)) continue;
                            if (!includeMainEnv && (ent.Item4.Contains("chapel_inner_dome") || ent.Item4.Contains("new_tower_round_mid_small") || (ent.Item4.Contains("tower_round_cap") && ez > zMaxCut - 2.0))) continue;
                            var meshes = loadEnt47(ent.Item1, 0); if (meshes.Count == 0) continue;
                            foreach (var sm in meshes) {
                                if (sm.Mat == null || sm.Mat.Diffuse == null) continue;
                                var dTex = sm.Mat.Diffuse;
                                int nv = sm.Pos.Length / 3;
                                double[] wxA = new double[nv], wyA = new double[nv], wzA = new double[nv], pxA = new double[nv], pyA = new double[nv];
                                for (int vi = 0; vi < nv; vi++) {
                                    double rx, ry, rz;
                                    RotateByQuat(eTr[3],eTr[4],eTr[5],eTr[6], sm.Pos[vi*3]*eSc[0],sm.Pos[vi*3+1]*eSc[1],sm.Pos[vi*3+2]*eSc[2], out rx, out ry, out rz);
                                    wxA[vi]=ex+rx; wyA[vi]=ey+ry; wzA[vi]=ez+rz;
                                    pxA[vi]=pToX(wxA[vi]); pyA[vi]=pToY(wyA[vi]);
                                }
                                for (int t = 0; t + 2 < sm.Indices.Length; t += 3) {
                                    int i0=sm.Indices[t], i1=sm.Indices[t+1], i2=sm.Indices[t+2];
                                    double ex1=wxA[i1]-wxA[i0], ey1=wyA[i1]-wyA[i0], ez1=wzA[i1]-wzA[i0];
                                    double ex2=wxA[i2]-wxA[i0], ey2=wyA[i2]-wyA[i0], ez2=wzA[i2]-wzA[i0];
                                    double tnx=ey1*ez2-ez1*ey2, tny=ez1*ex2-ex1*ez2, tnz=ex1*ey2-ey1*ex2;
                                    double tnl = Math.Sqrt(tnx*tnx+tny*tny+tnz*tnz); if (tnl < 1e-6) continue;
                                    tnx/=tnl; tny/=tnl; tnz/=tnl;
                                    if (tnz < 0.05) continue;
                                    double avgZ = (wzA[i0]+wzA[i1]+wzA[i2])/3.0;
                                    if (avgZ > zMaxCut) continue;
                                    double ax=pxA[i0], ay=pyA[i0], bx=pxA[i1], by=pyA[i1], cx=pxA[i2], cy=pyA[i2];
                                    double area = (bx-ax)*(cy-ay) - (cx-ax)*(by-ay); if (Math.Abs(area) < 0.05) continue;
                                    int bx0 = Math.Max(0, (int)Math.Floor(Math.Min(ax, Math.Min(bx, cx))));
                                    int bx1 = Math.Min(pW-1, (int)Math.Ceiling(Math.Max(ax, Math.Max(bx, cx))));
                                    int by0 = Math.Max(0, (int)Math.Floor(Math.Min(ay, Math.Min(by, cy))));
                                    int by1 = Math.Min(pH-1, (int)Math.Ceiling(Math.Max(ay, Math.Max(by, cy))));
                                    double invA = 1.0 / area;
                                    for (int py = by0; py <= by1; py++) {
                                        double pyC = py + 0.5;
                                        for (int px = bx0; px <= bx1; px++) {
                                            double pxC = px + 0.5;
                                            double w0 = ((bx-pxC)*(cy-pyC) - (cx-pxC)*(by-pyC)) * invA;
                                            double w1 = ((cx-pxC)*(ay-pyC) - (ax-pxC)*(cy-pyC)) * invA;
                                            double w2 = 1.0 - w0 - w1;
                                            if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
                                            float zp = (float)(w0*wzA[i0] + w1*wzA[i1] + w2*wzA[i2]);
                                            int pidx = py * pW + px; if (zp <= pZ[pidx]) continue;
                                            double cr, cg, cb, ca;
                                            SampleTexBilinearRGBA(dTex, w0*sm.UV[i0*2]+w1*sm.UV[i1*2]+w2*sm.UV[i2*2], w0*sm.UV[i0*2+1]+w1*sm.UV[i1*2+1]+w2*sm.UV[i2*2+1], out cr, out cg, out cb, out ca);
                                            if (sm.Mat.AlphaTest && ca < 95.0) continue;
                                            pZ[pidx]=zp; pM[pidx]=1;
                                            pR[pidx]=(byte)Math.Max(0,Math.Min(255,(int)cr)); pG[pidx]=(byte)Math.Max(0,Math.Min(255,(int)cg)); pB[pidx]=(byte)Math.Max(0,Math.Min(255,(int)cb));
                                            pNx[pidx]=(sbyte)Math.Max(-127,Math.Min(127,(int)(tnx*127))); pNy[pidx]=(sbyte)Math.Max(-127,Math.Min(127,(int)(tny*127))); pNz[pidx]=(sbyte)Math.Max(-127,Math.Min(127,(int)(tnz*127)));
                                        }
                                    }
                                }
                            }
                        }

                        float[] accR = new float[pW*pH], accG = new float[pW*pH], accB = new float[pW*pH];
                        foreach (var lp in hkAllLights) {
                            if (lp.X < rx0 - 20 || lp.X > rx1 + 20 || lp.Y < ry0 - 20 || lp.Y > ry1 + 20) continue;
                            double effR = Math.Max(10.0, Math.Min(32.0, lp.Range * 1.35)), invR = 1.0 / effR;
                            int lpx0 = Math.Max(0, (int)Math.Floor(pToX(lp.X - effR))), lpx1 = Math.Min(pW-1, (int)Math.Ceiling(pToX(lp.X + effR)));
                            int lpy0 = Math.Max(0, (int)Math.Floor(pToY(lp.Y + effR))), lpy1 = Math.Min(pH-1, (int)Math.Ceiling(pToY(lp.Y - effR)));
                            for (int py = lpy0; py <= lpy1; py++) {
                                double wy = cyW + (42.0 + (pH - 50.0) * 0.5 - (py + 0.5)) / pPxPerM, dy = lp.Y - wy;
                                for (int px = lpx0; px <= lpx1; px++) {
                                    int pidx = py * pW + px; if (pM[pidx] == 0) continue;
                                    double wx = cxW + ((px + 0.5) - pW * 0.5) / pPxPerM, dx = lp.X - wx;
                                    double d2 = dx*dx + dy*dy; if (d2 >= effR*effR) continue;
                                    double u = 1.0 - Math.Sqrt(d2) * invR; float w = (float)(u * u * lp.Gain);
                                    accR[pidx] += (float)(lp.R * w); accG[pidx] += (float)(lp.G * w); accB[pidx] += (float)(lp.B * w);
                                }
                            }
                        }

                        byte[] rgb = new byte[pW * pH * 4];
                        for (int py = 0; py < pH; py++) {
                            for (int px = 0; px < pW; px++) {
                                int pidx = py * pW + px, o = pidx * 4;
                                if (pM[pidx] == 0) { rgb[o]=24; rgb[o+1]=17; rgb[o+2]=12; rgb[o+3]=255; continue; }
                                double ndl = Math.Max(0.2, (-0.42*pNx[pidx] + 0.38*pNy[pidx] + 0.82*pNz[pidx]) / 127.0);
                                double litR = 0.44 + 0.24 * ndl + (accR[pidx] / (1.0 + accR[pidx] * 0.6)) * 1.05;
                                double litG = 0.44 + 0.24 * ndl + (accG[pidx] / (1.0 + accG[pidx] * 0.6)) * 1.05;
                                double litB = 0.46 + 0.24 * ndl + (accB[pidx] / (1.0 + accB[pidx] * 0.6)) * 1.05;
                                rgb[o]   = gammaLut[Math.Max(0, Math.Min(255, (int)(pB[pidx] * litB)))];
                                rgb[o+1] = gammaLut[Math.Max(0, Math.Min(255, (int)(pG[pidx] * litG)))];
                                rgb[o+2] = gammaLut[Math.Max(0, Math.Min(255, (int)(pR[pidx] * litR)))];
                                rgb[o+3] = 255;
                            }
                        }
                        var pDistOut = ChamferDistByte(pM, pH, pW);
                        ApplyPronouncedDungeonWalls(rgb, pR, pG, pB, pM, pM, pDistOut, pZ, pZ, null, pW, pH, pPxPerM, gammaLut);

                        var bmp = new Bitmap(pW, pH, PixelFormat.Format32bppArgb);
                        var bd = bmp.LockBits(new Rectangle(0, 0, pW, pH), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
                        Marshal.Copy(rgb, 0, bd.Scan0, rgb.Length);
                        bmp.UnlockBits(bd);
                        using (var g = Graphics.FromImage(bmp)) {
                            g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
                            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;
                            using (var br = new SolidBrush(Color.FromArgb(215, 11, 16, 26))) g.FillRectangle(br, 2, 2, pW - 4, 36);
                            using (var accentBr = new SolidBrush(accentCol)) g.FillRectangle(accentBr, 2, 2, 5, 36);
                            using (var pen = new Pen(Color.FromArgb(145, accentCol.R, accentCol.G, accentCol.B), 2f)) g.DrawRectangle(pen, 1, 1, pW - 3, pH - 3);
                            using (var ft = new Font("Segoe UI", 12.5f, FontStyle.Bold))
                            using (var fs = new Font("Segoe UI", 9.5f, FontStyle.Regular))
                            using (var tb = new SolidBrush(Color.FromArgb(241, 245, 249)))
                            using (var sb = new SolidBrush(Color.FromArgb(176, 194, 218))) {
                                g.DrawString(pTitle, ft, tb, 14, 4);
                                SizeF sz = g.MeasureString(pTitle, ft);
                                if (!string.IsNullOrEmpty(pSub)) g.DrawString(pSub, fs, sb, 14 + sz.Width + 6, 8);
                            }
                        }
                        return bmp;
                    };

                    // Hub-and-Spoke 6-Chamber Layout: Main Hut (Top-Center) -> Soul Fog Chamber (Dead-Center) -> 4 Branching Mind Chambers (NW, NE, SW, SE)!
                    // Panel boxes: [dx, dy, pw, ph, rx0, rx1, ry0, ry1]
                    double[,] pDef = new double[,] {
                        {  680,  22, 560, 500,  -14,  18,  -11,   31 }, // 0: Main Hut (Top-Center)
                        {  680, 662, 560, 520,  -32,  32, -182, -118 }, // 1: Soul Fog Chamber (Dead-Center)
                        {   24, 316, 560, 520, -156, -92,  -68,   -4 }, // 2: NW Capstone's Mind (Library & Mirrors)
                        { 1336, 316, 560, 520,   78, 170,  -92,    2 }, // 3: NE Lily's Mind (Dining Hall & Chapel)
                        {   24, 900, 560, 520, -168, -88, -294, -214 }, // 4: SW Thel's Mind (Graveyard & Tombs)
                        { 1336, 900, 560, 520,   75, 165, -300, -200 }  // 5: SE Foxpaw's Mind (Track & Bridge Maze)
                    };
                    Func<int, double, double, double[]> hkToSvg = (pIdx, wx, wy) => {
                        double dxP = pDef[pIdx,0], dyP = pDef[pIdx,1], pW = pDef[pIdx,2], pH = pDef[pIdx,3];
                        double px0 = pDef[pIdx,4], px1 = pDef[pIdx,5], py0 = pDef[pIdx,6], py1 = pDef[pIdx,7];
                        double pPxPerM = Math.Min((pW - 28.0) / (px1 - px0), (pH - 54.0) / (py1 - py0));
                        double cxW = (px0 + px1) * 0.5, cyW = (py0 + py1) * 0.5;
                        double px = dxP + pW * 0.5 + (wx - cxW) * pPxPerM;
                        double py = dyP + 42.0 + (pH - 50.0) * 0.5 - (wy - cyW) * pPxPerM;
                        return new double[] { Math.Round(px * hkSvgScale, 1), Math.Round(py * hkSvgScale, 1) };
                    };

                    using (var full = new Bitmap(fullW, fullH, PixelFormat.Format24bppRgb))
                    using (var g = Graphics.FromImage(full)) {
                        g.Clear(Color.FromArgb(10, 14, 22));
                        using (var pMain = renderHkPanel("Main Hut", "Entrance & Hags' End Fight",           Color.FromArgb(56, 189, 248),  680,  22, 560, 500,  -14,  18,  -11,   31, -240, -222, true))
                        using (var pFog  = renderHkPanel("Soul Fog", "Center Hub",                            Color.FromArgb(192, 132, 252), 680, 662, 560, 520,  -32,  32, -182, -118, -295, -252, false))
                        using (var pNW   = renderHkPanel("Capstone's Mind", "NW · Library & Mirrors",        Color.FromArgb(245, 158, 11),   24, 316, 560, 520, -156, -92,  -68,   -4, -305, -260, false))
                        using (var pNE   = renderHkPanel("Lily's Mind", "NE · Dining Hall & Chapel",         Color.FromArgb(34, 197, 94),  1336, 316, 560, 520,   78, 170,  -92,    2, -335, -245, false))
                        using (var pSW   = renderHkPanel("Thel's Mind", "SW · Graveyard & Tombs",            Color.FromArgb(244, 63, 94),    24, 900, 560, 520, -168, -88, -294, -214, -295, -241, false))
                        using (var pSE   = renderHkPanel("Foxpaw's Mind", "SE · Track & Bridge Maze",        Color.FromArgb(129, 140, 248),1336, 900, 560, 520,   75, 165, -300, -200, -355, -230, false)) {
                            g.DrawImage(pMain,  680,  22);
                            g.DrawImage(pFog,   680, 662);
                            g.DrawImage(pNW,     24, 316);
                            g.DrawImage(pNE,   1336, 316);
                            g.DrawImage(pSW,     24, 900);
                            g.DrawImage(pSE,   1336, 900);
                        }
                        SaveJpegQ(full, sp.OutJpgPath, 90L);
                    }

                    // Build exact multi-chamber hub-and-spoke cells, nodes & teleport links!
                    var hkCells = new List<DungeonCellOut>();
                    var hkCellById = new Dictionary<int, DungeonCellOut>();
                    Action<int, int, double, double, double, int[]> addHkCell = (cid, pIdx, wx, wy, vz, nbrs) => {
                        var uv = hkToSvg(pIdx, wx, wy);
                        var c = new DungeonCellOut { Id = cid, X = Math.Round(wx, 1), Y = Math.Round(wy, 1), Z = vz, U = uv[0], V = uv[1], Nbrs = new List<int>(nbrs) };
                        hkCells.Add(c); hkCellById[cid] = c;
                    };

                    // Room 0: Main Hut (virtual Z=10) — Entry Spine {1,2,3} separate from Post-Escape Boss Spine {4,5,6,7}
                    addHkCell(1, 0,  -5.0,  14.0, 10, new int[] { 2 });           // West Hut Door (Entrance)
                    addHkCell(2, 0,  -0.2,  14.8, 10, new int[] { 1, 3 });        // Hags' Ritual Circle (Trap trigger)
                    addHkCell(3, 0,  -0.4,  -5.0, 10, new int[] { 2, 11 });       // SW Trap Departure (One-way -> 11!)
                    addHkCell(4, 0,   5.2,  -5.0, 10, new int[] { 5 });           // SE Seam Return Landing (from 12!)
                    addHkCell(5, 0,   6.2,  15.6, 10, new int[] { 4, 6, 7 });     // Hags End Fight (Center-East Ritual)
                    addHkCell(6, 0,  12.0,  23.2, 10, new int[] { 5 });           // Main End Chest
                    addHkCell(7, 0,  12.0,   7.2, 10, new int[] { 5 });           // Bonus Solace Chest (All 4 Initiates)

                    // Room 1: Soul Fog Chamber (virtual Z=20) — Dead-Center Hub!
                    addHkCell(10, 1,   0.0, -150.0, 20, new int[] { 11, 12, 13, 14, 15, 16 }); // Soul Fog Center
                    addHkCell(11, 1,  -9.5, -124.0, 20, new int[] { 10, 12, 13 });             // Top-Left Arrival from Hags' Trap (no back edge to 3!)
                    addHkCell(12, 1,   9.5, -124.0, 20, new int[] { 10, 11, 14, 4 });          // Top-Right Bag Seam Exit (One-way -> 4, gated!)
                    addHkCell(13, 1, -21.0, -135.5, 20, new int[] { 10, 11, 15, 20 });         // NW Initiate: Capstone <-> 20
                    addHkCell(14, 1,  21.0, -135.5, 20, new int[] { 10, 12, 16, 30 });         // NE Initiate: Lily     <-> 30
                    addHkCell(15, 1, -21.0, -164.5, 20, new int[] { 10, 13, 16, 40 });         // SW Initiate: Thel     <-> 40
                    addHkCell(16, 1,  21.0, -164.5, 20, new int[] { 10, 14, 15, 50 });         // SE Initiate: Foxpaw   <-> 50

                    // Room 2: NW Capstone's Mind (virtual Z=30)
                    addHkCell(20, 2,  -97.5,  -38.0, 30, new int[] { 13, 21 });
                    addHkCell(21, 2, -124.0,  -38.0, 30, new int[] { 20, 22 });
                    addHkCell(22, 2, -137.0,  -50.0, 30, new int[] { 21 });

                    // Room 3: NE Lily's Mind (virtual Z=40)
                    addHkCell(30, 3,   88.0,  -45.0, 40, new int[] { 14, 31 });
                    addHkCell(31, 3,  120.5,  -42.5, 40, new int[] { 30 });

                    // Room 4: SW Thel's Mind (virtual Z=50)
                    addHkCell(40, 4,  -95.0, -254.0, 50, new int[] { 15, 41, 42 });
                    addHkCell(41, 4, -127.0, -254.0, 50, new int[] { 40, 42 });
                    addHkCell(42, 4, -112.0, -240.0, 50, new int[] { 40, 41 });

                    // Room 5: SE Foxpaw's Mind (virtual Z=60)
                    addHkCell(50, 5,   86.0, -238.0, 60, new int[] { 16, 51 });
                    addHkCell(51, 5,  115.5, -242.5, 60, new int[] { 50, 52 });
                    addHkCell(52, 5,  145.5, -257.5, 60, new int[] { 51 });

                    Func<int, DungeonNodeOut, DungeonNodeOut> bindCell = (cid, nd) => {
                        var c = hkCellById[cid];
                        nd.CellId = cid; nd.U = c.U; nd.V = c.V; nd.X = c.X; nd.Y = c.Y; nd.Z = c.Z;
                        return nd;
                    };

                    var hkNodes = new List<DungeonNodeOut> {
                        // Main Hut Nodes
                        bindCell(1,  new DungeonNodeOut { Id="ent_hut", Type="entrance", Label="Quest Entrance (Hut Door)", Note="Enter the Hut from Beyond from the Harbor. Proceed east to the green ritual circle to confront Agnes, Beatrice, and Cadence.", RoomId="main_hut" }),
                        bindCell(2,  new DungeonNodeOut { Id="obj_hags_trap", Type="objective", Order=1, CombatSec=5, InteractSec=1, Label="Confront the Hags (Ritual Circle)", Note="Approaching the three hags triggers their spell — you are teleported one-way down into the Soul Fog Chamber.", RoomId="main_hut" }),
                        bindCell(3,  new DungeonNodeOut { Id="port_hut_trap", Type="portal", PortalKind="trap", Label="Hags' Trap → Soul Fog Chamber", Note="One-way transition down into the Soul Fog Chamber after confronting the hags.", RoomId="main_hut" }),
                        bindCell(4,  new DungeonNodeOut { Id="port_hut_return", Type="portal", PortalKind="seam", Label="Seam Return → Main Hut End Fight", Note="Emerges back inside the Main Hut after tearing the Bag Seam in the Soul Fog Chamber.", RoomId="main_hut" }),
                        bindCell(5,  new DungeonNodeOut { Id="obj_hags_boss", Type="objective", Order=4, CombatSec=32, Label="Defeat the Hags (End Fight)", Note="Interrupt the ritual and defeat Agnes, Beatrice, and Cadence. Any initiates you helped find solace join to assist you!", Requires=new List<string>{"obj_tear_seam"}, Unlocks=new List<string>{"chest_main"}, RoomId="main_hut" }),
                        bindCell(6,  new DungeonNodeOut { Id="chest_main", Type="chest", ChestShare=0.55, Label="Main End Chest", Note="Guaranteed end chest after defeating the three hags (33% Named Item chance on Elite+).", Requires=new List<string>{"obj_hags_boss"}, RoomId="main_hut" }),
                        bindCell(7,  new DungeonNodeOut { Id="chest_opt_solace", Type="chest", ChestShare=0.45, Label="Initiates' Solace Chest (Optional)", Note="Spawns alongside the Main Chest when all 4 initiates have been helped find solace (33% Named Item chance on Elite+).", Requires=new List<string>{"obj_hags_boss","opt_capstone_solace","opt_thel_solace","opt_foxpaw_solace"}, RoomId="main_hut" }),

                        // Soul Fog Chamber Nodes
                        bindCell(11, new DungeonNodeOut { Id="port_fog_arrival", Type="portal", PortalKind="trap", Label="Soul Fog Arrival", Note="You arrive here inside the Soul Bag. Speak to any initiate around the chamber to enter their mindscape.", RoomId="soul_fog" }),
                        bindCell(12, new DungeonNodeOut { Id="obj_tear_seam", Type="objective", Order=3, InteractSec=2.5, Label="Tear Bag Seam (Return to Main Hut)", Note="Appears once you help at least 1 initiate find solace. Tear the seam immediately for a fast speedrun, or help all 4 initiates first for +120% Optional XP & the Bonus Chest!", Requires=new List<string>{"obj_first_mind"}, Unlocks=new List<string>{"door_bag_seam"}, RoomId="soul_fog" }),
                        bindCell(12, new DungeonNodeOut { Id="door_bag_seam", Type="door", DoorKind="encounter", InteractSec=0, EdgeBlock=new int[]{12,4}, Label="Bag Seam Escape Gate", Note="Unlocks as soon as at least 1 initiate has been helped and you tear the Bag Seam.", Requires=new List<string>{"obj_tear_seam"}, RoomId="soul_fog" }),
                        bindCell(13, new DungeonNodeOut { Id="port_fog_capstone", Type="portal", PortalKind="initiate_nw", Label="Capstone (NW → Library & Mirrors)", Note="Speak with Capstone to enter their Library & 3x3 Mirror Puzzle mindscape (NW).", RoomId="soul_fog" }),
                        bindCell(14, new DungeonNodeOut { Id="port_fog_lily", Type="portal", PortalKind="initiate_ne", Label="Lily Hargrove (NE → Dining Chapel)", Note="Speak with Lily to enter her Dining Hall mindscape (NE). Fastest 1-room clear for unlocking the Bag Seam!", RoomId="soul_fog" }),
                        bindCell(15, new DungeonNodeOut { Id="port_fog_thel", Type="portal", PortalKind="initiate_sw", Label="Thel Shattertusk (SW → Graveyard)", Note="Speak with Thel to enter his Graveyard mindscape (SW) and optionally win the Battle of Wits.", RoomId="soul_fog" }),
                        bindCell(16, new DungeonNodeOut { Id="port_fog_foxpaw", Type="portal", PortalKind="initiate_se", Label="Foxpaw (SE → Track & Bridge Maze)", Note="Speak with Foxpaw to enter his Track & Bridge puzzle mindscape (SE).", RoomId="soul_fog" }),

                        // NW: Capstone's Mind
                        bindCell(20, new DungeonNodeOut { Id="port_capstone_exit", Type="portal", PortalKind="initiate_nw", Label="Return → Soul Fog Chamber", Note="Returns directly to Capstone in the Soul Fog Chamber.", RoomId="capstone" }),
                        bindCell(21, new DungeonNodeOut { Id="opt_capstone_solace", Type="optional", OptMatch="initiates find solace", OptPct=0.40, OptShare=0.333, CombatSec=16, InteractSec=8, Label="Help Capstone (3×3 Mirror Puzzle)", Note="Align mirrors in Capstone's Library to help Capstone find solace (1 of 3 remaining initiates for +120% Optional XP & Bonus Chest).", Unlocks=new List<string>{"opt_mirror_boons"}, RoomId="capstone" }),
                        bindCell(22, new DungeonNodeOut { Id="opt_mirror_boons", Type="optional", OptMatch="mirror puzzle", OptPct=0.14, InteractSec=6, Label="Opt: Take Both Mirror Boons (+14% XP)", Note="Secret Optional: claim both boons from Capstone's mirror puzzle before returning to the Soul Fog Chamber.", Requires=new List<string>{"opt_capstone_solace"}, RoomId="capstone" }),

                        // NE: Lily's Mind (Fastest mandatory 1st Mind Chamber!)
                        bindCell(30, new DungeonNodeOut { Id="port_lily_exit", Type="portal", PortalKind="initiate_ne", Label="Return → Soul Fog Chamber", Note="Returns directly to Lily in the Soul Fog Chamber.", RoomId="lily" }),
                        bindCell(31, new DungeonNodeOut { Id="obj_first_mind", Type="objective", Order=2, CombatSec=22, InteractSec=3, Label="Help Lily: Tea Table & Family (1st Solace)", Note="Any 1 of the 4 initiates unlocks the Bag Seam escape — Lily's Dining Hall is the fastest pure-combat clear, then return to Soul Fog to either tear the seam or chain the other 3 rooms!", Unlocks=new List<string>{"obj_tear_seam"}, RoomId="lily" }),

                        // SW: Thel's Mind
                        bindCell(40, new DungeonNodeOut { Id="port_thel_exit", Type="portal", PortalKind="initiate_sw", Label="Return → Soul Fog Chamber", Note="Returns directly to Thel in the Soul Fog Chamber.", RoomId="thel" }),
                        bindCell(41, new DungeonNodeOut { Id="opt_thel_solace", Type="optional", OptMatch="initiates find solace", OptPct=0.40, OptShare=0.333, CombatSec=26, Label="Help Thel (Graveyard Undead Waves)", Note="Clear the undead ancestor waves in Thel's Graveyard to help Thel find solace (part of +120% Optional XP & Bonus Chest).", RoomId="thel" }),
                        bindCell(42, new DungeonNodeOut { Id="opt_battle_wits", Type="optional", OptMatch="battle of wits", OptPct=0.04, InteractSec=5, Label="Opt: Win the Battle of Wits (+4% XP)", Note="Quick Bluff/Diplomacy dialogue optional with Thel Shattertusk (+4% XP).", RoomId="thel" }),

                        // SE: Foxpaw's Mind
                        bindCell(50, new DungeonNodeOut { Id="port_foxpaw_exit", Type="portal", PortalKind="initiate_se", Label="Return → Soul Fog Chamber", Note="Returns directly to Foxpaw in the Soul Fog Chamber.", RoomId="foxpaw" }),
                        bindCell(51, new DungeonNodeOut { Id="opt_foxpaw_solace", Type="optional", OptMatch="initiates find solace", OptPct=0.40, OptShare=0.333, CombatSec=12, InteractSec=16, Label="Help Foxpaw (Track & Bridge Maze)", Note="Navigate Foxpaw's One-Track Mind maze to help Foxpaw find solace (part of +120% Optional XP & Bonus Chest).", Unlocks=new List<string>{"opt_foxpaw_5puzzles"}, RoomId="foxpaw" }),
                        bindCell(52, new DungeonNodeOut { Id="opt_foxpaw_5puzzles", Type="optional", OptMatch="five puzzles", OptPct=0.34, InteractSec=26, Label="Opt: Solve 5 Mind Puzzles (+34% XP)", Note="Complete five tile/track puzzles across Foxpaw's maze before returning to Soul Fog (+34% XP).", Requires=new List<string>{"opt_foxpaw_solace"}, RoomId="foxpaw" })
                    };

                    Func<string, int, int, string, string, string, string, double, double, bool, string, TeleportLinkOut> mkTp =
                        (id, fc, tc, lbl, tag, col, kind, cost, curve, oneWay, gateId) => {
                            var a = hkCellById[fc]; var b = hkCellById[tc];
                            return new TeleportLinkOut {
                                Id = id, FromCell = fc, ToCell = tc, FromU = a.U, FromV = a.V, ToU = b.U, ToV = b.V,
                                Label = lbl, ShortTag = tag, Color = col, Kind = kind, CostSec = cost, CurveOffset = curve,
                                OneWay = oneWay, GateDoorId = gateId
                            };
                        };

                    var hkTeleports = new List<TeleportLinkOut> {
                        mkTp("tp_hut_to_fog",   3, 11, "Hags' Ritual Trap → Soul Fog Chamber (One-Way)",           "⚡ Trap ↓",     "#c084fc", "trap",        2.0,  34, true,  ""),
                        mkTp("tp_fog_to_hut",  12,  4, "Tear Bag Seam → Main Hut End Fight (After 1+ Initiate)",   "⚡ Seam ↑",     "#34d399", "seam",        2.5,  34, true,  "door_bag_seam"),
                        mkTp("tp_fog_capstone",13, 20, "Capstone NPC ⇄ Capstone's Mind (Library & Mirrors)",       "⇄ Capstone",    "#f59e0b", "initiate_nw", 1.5, -18, false, ""),
                        mkTp("tp_fog_lily",    14, 30, "Lily NPC ⇄ Lily's Mind (Dining Hall & Chapel)",            "⇄ Lily",        "#22c55e", "initiate_ne", 1.5,  18, false, ""),
                        mkTp("tp_fog_thel",    15, 40, "Thel NPC ⇄ Thel's Mind (Graveyard & Tombs)",               "⇄ Thel",        "#f43f5e", "initiate_sw", 1.5,  18, false, ""),
                        mkTp("tp_fog_foxpaw",  16, 50, "Foxpaw NPC ⇄ Foxpaw's Mind (Track & Bridge Maze)",         "⇄ Foxpaw",      "#818cf8", "initiate_se", 1.5, -18, false, "")
                    };

                    var hkFloors = new List<Tuple<string, string, double, double>> {
                        Tuple.Create("main_hut", "Top: Main Hut (Entrance & End Fight)",      5.0, 15.0),
                        Tuple.Create("soul_fog", "Center: Soul Fog Chamber (Hub)",           15.0, 25.0),
                        Tuple.Create("capstone", "NW: Capstone's Mind (Library & Mirrors)",  25.0, 35.0),
                        Tuple.Create("lily",     "NE: Lily's Mind (Dining Hall & Chapel)",   35.0, 45.0),
                        Tuple.Create("thel",     "SW: Thel's Mind (Graveyard & Tombs)",      45.0, 55.0),
                        Tuple.Create("foxpaw",   "SE: Foxpaw's Mind (Track & Bridge Maze)",  55.0, 65.0)
                    };

                    results.Add(new QuestBakeResult {
                        QuestName = sp.QuestName, Slug = sp.Slug, ParentHub = sp.ParentHub, AreaName = sp.AreaName,
                        Level = sp.Level, BlockDidHex = "0x" + sp.BlockDid.ToString("X8"),
                        ImagePath = "Images/Quest_Maps/" + sp.Slug + ".jpg",
                        Width = hkSvgW, Height = hkSvgH, Scale = 4.0, ZMin = 10.0, ZMax = 60.0,
                        StaticDoors = 1, SecretDoors = 0, Ladders = 0, WaterVolumes = 0, ScriptLinks = 6, Traps = 0, Shrines = 0, ChestHints = 2,
                        Cells = hkCells, Nodes = hkNodes, TeleportLinks = hkTeleports, Floors = hkFloors
                    });
                    Console.WriteLine(string.Format("  [6-ROOM HUB] {0,-35} | {1}x{2}px | 6 chambers · 6 teleport links · {3} nodes -> {4}.jpg",
                        sp.QuestName, fullW, fullH, hkNodes.Count, sp.Slug));
                    continue;
                }

                byte bBx = (byte)((sp.BlockDid >> 8) & 0xFF);
                byte bBy = (byte)(sp.BlockDid & 0xFF);

                // 1. Parse ALL EnvCells with full Position + Quaternion + 0x01 Mesh + Portals
                var cellList = new List<Tuple<int, double, double, double, double, double, double, double>>();
                var cellEnvDids = new Dictionary<int, uint>();
                var byId = new Dictionary<int, DungeonCellOut>();
                var envTransform = new Dictionary<int, double[]>(); // [x,y,z,qw,qx,qy,qz]

                for (int i = 0; i < blk.Length - 48; i++) {
                    byte b0 = blk[i];
                    if ((b0 == 0x7B || b0 == 0x5B) && blk[i + 1] == 0x01 && blk[i + 2] == bBx && blk[i + 3] == bBy) {
                        int cIdx = BitConverter.ToUInt16(blk, i + 4);
                        float ox = BitConverter.ToSingle(blk, i + 6), oy = BitConverter.ToSingle(blk, i + 10), oz = BitConverter.ToSingle(blk, i + 14);
                        if (float.IsNaN(ox) || Math.Abs(ox) > 4000 || Math.Abs(oy) > 4000 || Math.Abs(oz) > 4000) continue;
                        bool hasQ = ((b0 & 0x20) != 0);
                        double qw = 1, qx = 0, qy = 0, qz = 0;
                        if (hasQ) {
                            qw = BitConverter.ToSingle(blk, i + 18); qx = BitConverter.ToSingle(blk, i + 22);
                            qy = BitConverter.ToSingle(blk, i + 26); qz = BitConverter.ToSingle(blk, i + 30);
                            double ql = Math.Sqrt(qw*qw + qx*qx + qy*qy + qz*qz);
                            if (ql > 1e-5) { qw /= ql; qx /= ql; qy /= ql; qz /= ql; } else { qw = 1; qx = qy = qz = 0; }
                        }
                        int didOff = hasQ ? (i + 38) : (i + 22);
                        int pCountOff = didOff + 4;
                        if (pCountOff + 4 > blk.Length) continue;
                        uint envDid = BitConverter.ToUInt32(blk, didOff);
                        if ((envDid >> 24) != 0x01) continue;
                        uint nPortals = BitConverter.ToUInt32(blk, pCountOff);
                        if (nPortals > 40) continue;

                        if (!byId.ContainsKey(cIdx)) {
                            var cell = new DungeonCellOut { Id = cIdx, X = ox, Y = oy, Z = oz };
                            int pOff = pCountOff + 4;
                            if (pOff + nPortals * 15 <= blk.Length) {
                                for (uint p = 0; p < nPortals; p++) {
                                    int nb = BitConverter.ToUInt16(blk, pOff + 4);
                                    if (nb != cIdx && nb > 0 && nb < 4096 && !cell.Nbrs.Contains(nb)) cell.Nbrs.Add(nb);
                                    pOff += 15;
                                }
                            }
                            byId[cIdx] = cell;
                            cellEnvDids[cIdx] = envDid;
                            envTransform[cIdx] = new double[] { ox, oy, oz, qw, qx, qy, qz };
                        }
                    }
                }
                if (byId.Count == 0) { Console.WriteLine("  SKIP 0 EnvCells: " + sp.QuestName); continue; }
                // Symmetrize portals
                foreach (var c in byId.Values) foreach (int nb in c.Nbrs) {
                    DungeonCellOut o; if (byId.TryGetValue(nb, out o) && !o.Nbrs.Contains(c.Id)) o.Nbrs.Add(c.Id);
                }

                // 1B. Filter out stray/dev disconnected EnvCells — keep playable portal components (containing Entrance/Pin OR >= 3 cells)
                var pinCoords = new List<double[]>();
                if (sp.AreaDid != 0 && pinsByArea.ContainsKey(sp.AreaDid)) {
                    foreach (var pin in pinsByArea[sp.AreaDid]) pinCoords.Add(new double[] { pin.X, pin.Y, pin.Z });
                }
                var playableCellIds = new HashSet<int>();
                var visitedComp = new HashSet<int>();
                var allComps = new List<List<int>>();
                foreach (int startCid in byId.Keys) {
                    if (visitedComp.Contains(startCid)) continue;
                    var comp = new List<int>();
                    var cq = new Queue<int>();
                    cq.Enqueue(startCid); visitedComp.Add(startCid);
                    while (cq.Count > 0) {
                        int u = cq.Dequeue(); comp.Add(u);
                        foreach (int nb in byId[u].Nbrs) {
                            if (byId.ContainsKey(nb) && visitedComp.Add(nb)) cq.Enqueue(nb);
                        }
                    }
                    allComps.Add(comp);
                }
                int largestCompSz = 0;
                foreach (var comp in allComps) if (comp.Count > largestCompSz) largestCompSz = comp.Count;
                foreach (var comp in allComps) {
                    bool hasPin = false;
                    foreach (int cid in comp) {
                        var c = byId[cid];
                        foreach (var pc in pinCoords) {
                            double dx = c.X - pc[0], dy = c.Y - pc[1];
                            if (dx*dx + dy*dy < 25.0 * 25.0) { hasPin = true; break; }
                        }
                        if (hasPin) break;
                    }
                    if (comp.Count == largestCompSz || comp.Count >= 3 || hasPin) {
                        foreach (int cid in comp) playableCellIds.Add(cid);
                    }
                }
                if (playableCellIds.Count > 0 && playableCellIds.Count < byId.Count) {
                    var rem = new List<int>();
                    foreach (int cid in byId.Keys) if (!playableCellIds.Contains(cid)) rem.Add(cid);
                    foreach (int cid in rem) byId.Remove(cid);
                }

                // 2. Collect ALL 0x01 room shell meshes in world space to find exact tight bounding box!
                double minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
                var cellWorldVerts = new Dictionary<int, double[]>();
                var cellRoomFloorZ = new Dictionary<int, double>();
                var cellRoomCeilZ  = new Dictionary<int, double>();
                foreach (var kv in byId) {
                    int cid = kv.Key;
                    var tr = envTransform[cid];
                    var m01 = loadEnv01(cellEnvDids[cid]);
                    if (m01 == null) {
                        if (tr[0] - 8 < minX) minX = tr[0] - 8; if (tr[0] + 8 > maxX) maxX = tr[0] + 8;
                        if (tr[1] - 8 < minY) minY = tr[1] - 8; if (tr[1] + 8 > maxY) maxY = tr[1] + 8;
                        if (tr[2] < minZ) minZ = tr[2]; if (tr[2] > maxZ) maxZ = tr[2];
                        continue;
                    }
                    int nv = m01.Pos.Length / 3;
                    double[] wv = new double[nv * 3];
                    double rMinZ = 1e9, rMaxZ = -1e9;
                    for (int vi = 0; vi < nv; vi++) {
                        double rx, ry, rz;
                        RotateByQuat(tr[3], tr[4], tr[5], tr[6], m01.Pos[vi*3], m01.Pos[vi*3+1], m01.Pos[vi*3+2], out rx, out ry, out rz);
                        double wx = tr[0] + rx, wy = tr[1] + ry, wz = tr[2] + rz;
                        wv[vi*3] = wx; wv[vi*3+1] = wy; wv[vi*3+2] = wz;
                        if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
                        if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
                        if (wz < rMinZ) rMinZ = wz; if (wz > rMaxZ) rMaxZ = wz;
                    }
                    // Also include visual submesh bounds!
                    foreach (var vs in m01.VisualSubs) {
                        int vnv = vs.Pos.Length / 3;
                        for (int vi = 0; vi < vnv; vi++) {
                            double rx, ry, rz;
                            RotateByQuat(tr[3], tr[4], tr[5], tr[6], vs.Pos[vi*3], vs.Pos[vi*3+1], vs.Pos[vi*3+2], out rx, out ry, out rz);
                            double wx = tr[0] + rx, wy = tr[1] + ry, wz = tr[2] + rz;
                            if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
                            if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
                            if (wz < rMinZ) rMinZ = wz; if (wz > rMaxZ) rMaxZ = wz;
                        }
                    }
                    cellWorldVerts[cid] = wv;
                    cellRoomFloorZ[cid] = rMinZ;
                    cellRoomCeilZ[cid]  = rMaxZ;
                    if (rMinZ < minZ) minZ = rMinZ; if (rMaxZ > maxZ) maxZ = rMaxZ;
                }

                // 3. Determine Hi-Res canvas dimensions (target ~1600-2200px max side, min 1100px for crisp zoom!)
                double spanX = Math.Max(20.0, maxX - minX);
                double spanY = Math.Max(20.0, maxY - minY);
                double padM = Math.Max(5.0, Math.Min(14.0, Math.Max(spanX, spanY) * 0.05));
                double wMinX = minX - padM, wMaxX = maxX + padM;
                double wMinY = minY - padM, wMaxY = maxY + padM;
                double worldW = wMaxX - wMinX, worldH = wMaxY - wMinY;
                double maxSidePx = Math.Max(1400.0, Math.Min(2200.0, Math.Max(worldW, worldH) * 6.5));
                double pxPerM = maxSidePx / Math.Max(worldW, worldH);
                int W = Math.Max(900, Math.Min(2200, (int)Math.Round(worldW * pxPerM)));
                int H = Math.Max(700, Math.Min(2200, (int)Math.Round(worldH * pxPerM)));
                double svgScale = 1000.0 / (double)W;
                int svgW = 1000;
                int svgH = Math.Max(400, (int)Math.Round(H * svgScale));

                Func<double, double> toPxX = (wx) => (wx - wMinX) * pxPerM;
                Func<double, double> toPxY = (wy) => (wMaxY - wy) * pxPerM;
                Func<double, double> toSvgU = (wx) => Math.Round((wx - wMinX) * pxPerM * svgScale, 1);
                Func<double, double> toSvgV = (wy) => Math.Round((wMaxY - wy) * pxPerM * svgScale, 1);

                // 4. Allocate Hi-Res Deferred Render Buffers (Albedo + Packed World Normal + Z + Reachability Mask!)
                float[] zBuf = new float[W * H];
                float[] floorZ = new float[W * H];
                byte[] rBuf = new byte[W * H], gBuf = new byte[W * H], bBuf = new byte[W * H];
                sbyte[] nxBuf = new sbyte[W * H], nyBuf = new sbyte[W * H], nzBuf = new sbyte[W * H];
                byte[] maskBuf = new byte[W * H];   // 0=void, 1=floor, 2=wall/outer, 3=prop, 4=water/lava
                byte[] floorMask = new byte[W * H]; // 1 = walkable floor surface (from 0x01 visual floors + walkable 0x47 bridges/stairs/platforms)
                byte[] vertWallMask = new byte[W * H]; // 1 = real 0x01 vertical dungeon wall silhouette edge
                for (int i = 0; i < W * H; i++) {
                    zBuf[i] = -1e9f; floorZ[i] = -1e9f;
                    rBuf[i] = 10; gBuf[i] = 13; bBuf[i] = 19;
                    nzBuf[i] = 127;
                }

                // Extract real in-game dungeon ambient & fog colors directly from 0x8021xxxx block properties!
                // 0x4B = InteriorAmbientLight, 0x9DA = InteriorUpperAmbientLight, 0x9DB = InteriorLowerAmbientLight, 0x48 = InteriorFogColor (D3DCOLOR ARGB!)
                double dAmbR = -1, dAmbG = -1, dAmbB = -1, dFogR = 0, dFogG = 0, dFogB = 0;
                bool hasUpAmb = false, hasLoAmb = false;
                double upR = 0, upG = 0, upB = 0, loR = 0, loG = 0, loB = 0;
                for (int q = 0; q <= blk.Length - 12; q++) {
                    uint id1 = BitConverter.ToUInt32(blk, q), id2 = BitConverter.ToUInt32(blk, q + 4);
                    if (id1 == id2 && id1 > 0) {
                        if (id1 == 0x0000004Bu) {
                            uint argb = BitConverter.ToUInt32(blk, q + 8);
                            if ((argb & 0x00FFFFFFu) != 0) { dAmbR = ((argb >> 16) & 255) / 255.0; dAmbG = ((argb >> 8) & 255) / 255.0; dAmbB = (argb & 255) / 255.0; }
                            q += 7;
                        } else if (id1 == 0x000009DAu) {
                            uint argb = BitConverter.ToUInt32(blk, q + 8);
                            upR = ((argb >> 16) & 255) / 255.0; upG = ((argb >> 8) & 255) / 255.0; upB = (argb & 255) / 255.0; hasUpAmb = true; q += 7;
                        } else if (id1 == 0x000009DBu) {
                            uint argb = BitConverter.ToUInt32(blk, q + 8);
                            loR = ((argb >> 16) & 255) / 255.0; loG = ((argb >> 8) & 255) / 255.0; loB = (argb & 255) / 255.0; hasLoAmb = true; q += 7;
                        } else if (id1 == 0x00000048u) {
                            uint argb = BitConverter.ToUInt32(blk, q + 8);
                            dFogR = ((argb >> 16) & 255) / 255.0; dFogG = ((argb >> 8) & 255) / 255.0; dFogB = (argb & 255) / 255.0; q += 7;
                        }
                    }
                }
                if (dAmbR < 0) {
                    if (hasUpAmb || hasLoAmb) {
                        dAmbR = (upR + loR) * 0.5; dAmbG = (upG + loG) * 0.5; dAmbB = (upB + loB) * 0.5;
                    } else { dAmbR = 0.08; dAmbG = 0.08; dAmbB = 0.09; }
                }

                // 5. PASS 1A: Rasterize EVERY 0x01 EnvCell High-Res Textured Visual Mesh (Floors + Steep Wall Thickness for Hub-Style Shadowed Exterior!)
                double zRange = Math.Max(1.0, maxZ - minZ);
                int[] pixelCellId = new int[W * H];
                for (int i = 0; i < W * H; i++) pixelCellId[i] = -1;
                foreach (var kv in byId) {
                    int cid = kv.Key;
                    if (!cellWorldVerts.ContainsKey(cid)) continue;
                    var tr = envTransform[cid];
                    var m01 = loadEnv01(cellEnvDids[cid]);
                    if (m01 == null) continue;
                    double roomFloorZ = cellRoomFloorZ[cid], roomCeilZ = cellRoomCeilZ[cid];
                    double roomHeight = Math.Max(1.0, roomCeilZ - roomFloorZ);

                    if (m01.VisualSubs.Count > 0) {
                        foreach (var vs in m01.VisualSubs) {
                            var mi = loadMat31(vs.Mat31Did);
                            Tex2DFS dTex = (mi != null) ? mi.Diffuse : null;
                            Tex2DFS nTex = (mi != null) ? mi.Normal : null;
                            int nv = vs.Pos.Length / 3;
                            double[] wxA = new double[nv], wyA = new double[nv], wzA = new double[nv];
                            double[] nxA = new double[nv], nyA = new double[nv], nzA = new double[nv];
                            double[] pxA = new double[nv], pyA = new double[nv];
                            for (int vi = 0; vi < nv; vi++) {
                                double rx, ry, rz, rnx, rny, rnz;
                                RotateByQuat(tr[3], tr[4], tr[5], tr[6], vs.Pos[vi*3], vs.Pos[vi*3+1], vs.Pos[vi*3+2], out rx, out ry, out rz);
                                RotateByQuat(tr[3], tr[4], tr[5], tr[6], vs.Norm[vi*3], vs.Norm[vi*3+1], vs.Norm[vi*3+2], out rnx, out rny, out rnz);
                                double wx = tr[0] + rx, wy = tr[1] + ry, wz = tr[2] + rz;
                                wxA[vi] = wx; wyA[vi] = wy; wzA[vi] = wz;
                                nxA[vi] = rnx; nyA[vi] = rny; nzA[vi] = rnz;
                                pxA[vi] = toPxX(wx); pyA[vi] = toPxY(wy);
                            }
                            int nt = vs.Tris.Length / 3;
                            for (int ti = 0; ti < nt; ti++) {
                                int ia = vs.Tris[ti*3], ib = vs.Tris[ti*3+1], ic = vs.Tris[ti*3+2];
                                if (ia >= nv || ib >= nv || ic >= nv) continue;
                                double vnx = (nxA[ia] + nxA[ib] + nxA[ic]) / 3.0;
                                double vny = (nyA[ia] + nyA[ib] + nyA[ic]) / 3.0;
                                double vnz = (nzA[ia] + nzA[ib] + nzA[ic]) / 3.0;
                                double vnl = Math.Sqrt(vnx*vnx + vny*vny + vnz*vnz);
                                if (vnl > 1e-5) { vnx /= vnl; vny /= vnl; vnz /= vnl; }

                                double avgZ = (wzA[ia] + wzA[ib] + wzA[ic]) / 3.0;
                                // Record real 0x01 vertical wall silhouettes (|vnz| < 0.25) so our 3D beveled stone walls snap to true masonry geometry!
                                if (Math.Abs(vnz) < 0.25 && avgZ < roomCeilZ - 0.8) {
                                    int[] eA = { ia, ib, ic }, eB = { ib, ic, ia };
                                    for (int eiW = 0; eiW < 3; eiW++) {
                                        double sx0 = pxA[eA[eiW]], sy0 = pyA[eA[eiW]], sx1 = pxA[eB[eiW]], sy1 = pyA[eB[eiW]];
                                        double wLen = Math.Sqrt((sx1 - sx0)*(sx1 - sx0) + (sy1 - sy0)*(sy1 - sy0));
                                        if (wLen < 1.0 || wLen > 450.0) continue;
                                        int wSteps = (int)Math.Ceiling(wLen);
                                        for (int stW = 0; stW <= wSteps; stW++) {
                                            int wpx = (int)Math.Round(sx0 + (sx1 - sx0) * stW / wSteps);
                                            int wpy = (int)Math.Round(sy0 + (sy1 - sy0) * stW / wSteps);
                                            if (wpx >= 0 && wpx < W && wpy >= 0 && wpy < H) vertWallMask[wpy * W + wpx] = 1;
                                        }
                                    }
                                }
                                // Discard downward-facing ceilings & arched vaults (vnz < 0.04).
                                // Real DDO walkable slope physics: vnz >= 0.64 (~50 deg max walkable slope); 0.04..0.64 is steep wall/rock cliff framing!
                                if (vnz < 0.04) continue;
                                bool isWalkFloor = (vnz >= 0.64);
                                if (!isWalkFloor && roomHeight > 3.6 && avgZ > roomCeilZ - 1.4) continue;

                                double x0 = pxA[ia], y0 = pyA[ia], z0 = wzA[ia];
                                double x1 = pxA[ib], y1 = pyA[ib], z1 = wzA[ib];
                                double x2 = pxA[ic], y2 = pyA[ic], z2 = wzA[ic];
                                double area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
                                if (Math.Abs(area) < 0.05) continue;

                                int bx0 = Math.Max(0, (int)Math.Floor(Math.Min(x0, Math.Min(x1, x2))));
                                int bx1 = Math.Min(W - 1, (int)Math.Ceiling(Math.Max(x0, Math.Max(x1, x2))));
                                int by0 = Math.Max(0, (int)Math.Floor(Math.Min(y0, Math.Min(y1, y2))));
                                int by1 = Math.Min(H - 1, (int)Math.Ceiling(Math.Max(y0, Math.Max(y1, y2))));
                                double invA = 1.0 / area;
                                double u0 = vs.UV[ia*2], v0 = vs.UV[ia*2+1];
                                double u1 = vs.UV[ib*2], v1 = vs.UV[ib*2+1];
                                double u2 = vs.UV[ic*2], v2 = vs.UV[ic*2+1];

                                for (int py = by0; py <= by1; py++) {
                                    double cy = py + 0.5;
                                    for (int px = bx0; px <= bx1; px++) {
                                        double cx = px + 0.5;
                                        double w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) * invA;
                                        double w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) * invA;
                                        double w2 = 1.0 - w0 - w1;
                                        if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
                                        float zp = (float)(w0 * z0 + w1 * z1 + w2 * z2);
                                        int idx = py * W + px;
                                        // Within the same EnvCell, never let an upper cave-wall rim/overhang (>3.8m higher) overwrite the walkable floor beneath it!
                                        if (pixelCellId[idx] == cid && floorMask[idx] == 1 && (zp - floorZ[idx]) > 3.8f) continue;
                                        if (!isWalkFloor && floorMask[idx] == 1 && (zp - floorZ[idx]) > 2.2f) continue;
                                        if (zp <= zBuf[idx]) continue;

                                        double uu = w0 * u0 + w1 * u1 + w2 * u2;
                                        double vv = w0 * v0 + w1 * v1 + w2 * v2;
                                        double cr = 108, cg = 104, cb = 98, ca = 255;
                                        if (dTex != null) SampleTexBilinearRGBA(dTex, uu, vv, out cr, out cg, out cb, out ca);
                                        double pnx = vnx, pny = vny, pnz = vnz;
                                        if (nTex != null) {
                                            double nr, ng, nb, na;
                                            SampleTexBilinearRGBA(nTex, uu, vv, out nr, out ng, out nb, out na);
                                            double tnxM = (nr / 127.5) - 1.0, tnyM = (ng / 127.5) - 1.0;
                                            pnx += tnxM * 0.65; pny += tnyM * 0.65;
                                            double pnl = Math.Sqrt(pnx*pnx + pny*pny + pnz*pnz);
                                            if (pnl > 1e-5) { pnx /= pnl; pny /= pnl; pnz /= pnl; }
                                        }
                                        zBuf[idx] = zp;
                                        if (isWalkFloor) { floorZ[idx] = zp; floorMask[idx] = 1; maskBuf[idx] = 1; }
                                        else { maskBuf[idx] = 2; }
                                        pixelCellId[idx] = cid;
                                        rBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cr));
                                        gBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cg));
                                        bBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cb));
                                        nxBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(pnx * 127.0)));
                                        nyBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(pny * 127.0)));
                                        nzBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(pnz * 127.0)));
                                    }
                                }
                            }
                        }
                    } else {
                        // Fallback to collision shell if an EnvCell has no embedded VisualSubs
                        var wv = cellWorldVerts[cid];
                        Tex2DFS roomTex = null;
                        foreach (uint d31 in m01.Mat31Dids) {
                            var mi = loadMat31(d31);
                            if (mi != null && mi.Diffuse != null && mi.Diffuse.W >= 16) { roomTex = mi.Diffuse; break; }
                        }
                        int nt = m01.Tris.Length / 3;
                        for (int ti = 0; ti < nt; ti++) {
                            int ia = m01.Tris[ti*3], ib = m01.Tris[ti*3+1], ic = m01.Tris[ti*3+2];
                            double wx0 = wv[ia*3], wy0 = wv[ia*3+1], wz0 = wv[ia*3+2];
                            double wx1 = wv[ib*3], wy1 = wv[ib*3+1], wz1 = wv[ib*3+2];
                            double wx2 = wv[ic*3], wy2 = wv[ic*3+1], wz2 = wv[ic*3+2];
                            double ex1 = wx1 - wx0, ey1 = wy1 - wy0, ez1 = wz1 - wz0;
                            double ex2 = wx2 - wx0, ey2 = wy2 - wy0, ez2 = wz2 - wz0;
                            double tnx = ey1*ez2 - ez1*ey2, tny = ez1*ex2 - ex1*ez2, tnz = ex1*ey2 - ey1*ex2;
                            double tnl = Math.Sqrt(tnx*tnx + tny*tny + tnz*tnz);
                            if (tnl < 1e-6) continue;
                            tnx /= tnl; tny /= tnl; tnz /= tnl;
                            double avgZ = (wz0 + wz1 + wz2) / 3.0;
                            if (tnz < 0.30) continue;
                            if (roomHeight > 3.4 && avgZ > roomCeilZ - 1.35) continue;
                            double x0 = toPxX(wx0), y0 = toPxY(wy0), x1 = toPxX(wx1), y1 = toPxY(wy1), x2 = toPxX(wx2), y2 = toPxY(wy2);
                            double area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
                            if (Math.Abs(area) < 0.08) continue;
                            int bx0 = Math.Max(0, (int)Math.Floor(Math.Min(x0, Math.Min(x1, x2))));
                            int bx1 = Math.Min(W - 1, (int)Math.Ceiling(Math.Max(x0, Math.Max(x1, x2))));
                            int by0 = Math.Max(0, (int)Math.Floor(Math.Min(y0, Math.Min(y1, y2))));
                            int by1 = Math.Min(H - 1, (int)Math.Ceiling(Math.Max(y0, Math.Max(y1, y2))));
                            double invA = 1.0 / area;
                            for (int py = by0; py <= by1; py++) {
                                double cy = py + 0.5;
                                for (int px = bx0; px <= bx1; px++) {
                                    double cx = px + 0.5;
                                    double w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) * invA;
                                    double w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) * invA;
                                    double w2 = 1.0 - w0 - w1;
                                    if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
                                    float zp = (float)(w0 * wz0 + w1 * wz1 + w2 * wz2);
                                    int idx = py * W + px;
                                    if (zp <= zBuf[idx]) continue;
                                    double cr = 108, cg = 104, cb = 98, ca = 255;
                                    if (roomTex != null) SampleTexBilinearRGBA(roomTex, (w0*wx0+w1*wx1+w2*wx2)*0.22, (w0*wy0+w1*wy1+w2*wy2)*0.22, out cr, out cg, out cb, out ca);
                                    zBuf[idx] = zp; floorZ[idx] = zp; floorMask[idx] = 1; maskBuf[idx] = 1;
                                    rBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cr));
                                    gBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cg));
                                    bBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cb));
                                    nxBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(tnx * 127.0)));
                                    nyBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(tny * 127.0)));
                                    nzBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(tnz * 127.0)));
                                }
                            }
                        }
                    }
                }

                // 6. PASS 2: Collect Static Entities (0x47), REAL Point Lights (0x08/0x09/0x0A/0x37F), Interactive Mechanics, Walkable Floors & Props/Breakables!
                int nDoors = 0, nSecret = 0, nLadders = 0, nWater = 0, nTraps = 0, nShrines = 0, nChestHints = 0;
                var detectedNodes = new List<DungeonNodeOut>();
                var seenNodePos = new HashSet<string>();
                var waterVols = new List<double[]>(); // [ex, ey, ez, qw, qx, qy, qz, halfW, halfL, vhFull]
                var invisBarriers = new List<double[]>(); // [ex, ey, ez, qw, qx, qy, qz, sx, sy, sz] real .dat invisible physics barriers!
                var decorProps = new List<Tuple<uint, double[], double[], string, int>>();
                var floorProps = new List<Tuple<uint, double[], double[], string, int>>();
                var pointLights = new List<DungeonLightPt>();

                Func<double, double, double, int> nearestCell = (px, py, pz) => {
                    int best = -1; double bestD = 1e18;
                    foreach (var c in byId.Values) {
                        double d = (c.X - px)*(c.X - px) + (c.Y - py)*(c.Y - py) + (c.Z - pz)*(c.Z - pz)*2.5;
                        if (d < bestD) { bestD = d; best = c.Id; }
                    }
                    return best;
                };

                // Pre-scan exact 0x47 instance offsets so we read exact per-instance light properties without spilling into the next entity!
                var entOffsets = new List<int>();
                for (int i = 0; i <= blk.Length - 48; i++) {
                    if (blk[i+3] == 0x01 && (blk[i+2] & 0xF0) == 0x10 && blk[i+7] == 0x47) {
                        entOffsets.Add(i);
                        i += 40;
                    }
                }

                for (int ei = 0; ei < entOffsets.Count; ei++) {
                    int i = entOffsets[ei];
                    int nextEnt = (ei + 1 < entOffsets.Count) ? Math.Min(entOffsets[ei + 1], i + 450) : Math.Min(blk.Length, i + 450);
                    uint did47 = BitConverter.ToUInt32(blk, i + 4);
                    if (!gdat.ByDid.ContainsKey(did47)) continue;
                    float ex = BitConverter.ToSingle(blk, i + 8), ey = BitConverter.ToSingle(blk, i + 12), ez = BitConverter.ToSingle(blk, i + 16);
                    double qw = BitConverter.ToSingle(blk, i + 20), qx = BitConverter.ToSingle(blk, i + 24), qy = BitConverter.ToSingle(blk, i + 28), qz = BitConverter.ToSingle(blk, i + 32);
                    if (float.IsNaN(ex) || Math.Abs(ex) > 4000 || Math.Abs(ey) > 4000 || Math.Abs(ez) > 4000) continue;
                    if (ex < wMinX - 25 || ex > wMaxX + 25 || ey < wMinY - 25 || ey > wMaxY + 25) continue;

                    string ename = ""; int nameEnd = Math.Min(nextEnt, i + 120);
                    int lim = Math.Min(nextEnt - 7, i + 260);
                    for (int p = i + 36; p < lim; p++) {
                        if (blk[p]=='.' && blk[p+1]=='e' && blk[p+2]=='n' && blk[p+3]=='t' && blk[p+4]=='i' && blk[p+5]=='t' && blk[p+6]=='y') {
                            int s = p; while (s > i + 36 && blk[s-1] >= 32 && blk[s-1] < 127) s--;
                            ename = Encoding.ASCII.GetString(blk, s, p + 7 - s); nameEnd = p; break;
                        }
                    }
                    string elo = ename.ToLowerInvariant();
                    int nc = nearestCell(ex, ey, ez);

                    // Extract real in-game Point Light properties (0x08=LightRange, 0x09=LightDiffuse ARGB, 0x0A=Intensity, 0x37F=Falloff) BEFORE visual filtering!
                    uint lDiff = 0; float lRange = 0f, lFall = 0.25f; uint lInt = 1;
                    for (int q = i + 36; q <= nextEnt - 12; q++) {
                        uint id1 = BitConverter.ToUInt32(blk, q), id2 = BitConverter.ToUInt32(blk, q + 4);
                        if (id1 == id2 && id1 > 0) {
                            if (id1 == 0x00000009u) { lDiff = BitConverter.ToUInt32(blk, q + 8); q += 7; }
                            else if (id1 == 0x00000008u) { lRange = BitConverter.ToSingle(blk, q + 8); q += 7; }
                            else if (id1 == 0x0000000Au) { lInt = BitConverter.ToUInt32(blk, q + 8); q += 7; }
                            else if (id1 == 0x0000037Fu) { lFall = BitConverter.ToSingle(blk, q + 8); q += 7; }
                        }
                    }
                    if ((lDiff & 0x00FFFFFFu) != 0) {
                        double lr = ((lDiff >> 16) & 255) / 255.0;
                        double lg = ((lDiff >> 8) & 255) / 255.0;
                        double lb = (lDiff & 255) / 255.0;
                        double rng = (lRange > 1.5f && lRange < 80f) ? (double)lRange : 10.5;
                        double gain = (lInt >= 6) ? 1.10 : ((lInt >= 2) ? 0.90 : 0.72);
                        pointLights.Add(new DungeonLightPt { X = ex, Y = ey, Z = ez, Range = rng, Falloff = Math.Max(0.05, Math.Min(2.0, lFall)), R = lr, G = lg, B = lb, Gain = gain });
                    } else if (elo.Contains("restarea_firepit") || elo.Contains("shrine")) {
                        pointLights.Add(new DungeonLightPt { X = ex, Y = ey, Z = ez + 1.2, Range = 11.0, Falloff = 0.25, R = 0.08, G = 0.72, B = 0.94, Gain = 0.95 });
                    } else if (elo.Contains("ls_") || elo.Contains("tavern_lantern")) {
                        double lr = 1.0, lg = 0.68, lb = 0.28;
                        if (elo.Contains("blue")) { lr = 0.22; lg = 0.68; lb = 1.0; }
                        else if (elo.Contains("purple")) { lr = 0.74; lg = 0.34; lb = 0.96; }
                        else if (elo.Contains("green")) { lr = 0.24; lg = 0.80; lb = 0.44; }
                        else if (elo.Contains("red")) { lr = 0.96; lg = 0.26; lb = 0.20; }
                        pointLights.Add(new DungeonLightPt { X = ex, Y = ey, Z = ez, Range = 9.5, Falloff = 0.28, R = lr, G = lg, B = lb, Gain = 0.62 });
                    }

                    // Classify interactive dungeon objects directly from exact 3D .dat entity placement!
                    string posKey = ((int)Math.Round(ex / 3.0)) + "," + ((int)Math.Round(ey / 3.0)) + "," + ((int)Math.Round(ez / 3.0));
                    if (elo.Contains("water_volume")) {
                        nWater++;
                        if (byId.ContainsKey(nc)) byId[nc].Water = true;
                        double vw = 10.0, vl = 10.0, vh = 4.0;
                        var wm = System.Text.RegularExpressions.Regex.Match(elo, @"(\d+)x(\d+)y_?(\d+)z");
                        if (wm.Success) {
                            vw = double.Parse(wm.Groups[1].Value);
                            vl = double.Parse(wm.Groups[2].Value);
                            vh = double.Parse(wm.Groups[3].Value);
                        }
                        double wsx = 1.0, wsy = 1.0, wsz = 1.0;
                        TryExtractEntityScale(blk, i + 36, nameEnd, out wsx, out wsy, out wsz);
                        double qlW = Math.Sqrt(qw*qw + qx*qx + qy*qy + qz*qz);
                        if (qlW > 1e-5) { qw /= qlW; qx /= qlW; qy /= qlW; qz /= qlW; } else { qw = 1; qx = qy = qz = 0; }
                        // Exact DDO Entity_Monitors bounds: XY centered [-W/2..+W/2], Z spans [ez - H*sz .. ez + 0.0]!
                        waterVols.Add(new double[] { ex, ey, ez, qw, qx, qy, qz, vw * 0.5 * wsx, vl * 0.5 * wsy, vh * wsz });
                        continue;
                    } else if (elo.Contains("lava_volume") || elo.Contains("magma")) {
                        if (byId.ContainsKey(nc)) byId[nc].Lava = true;
                    } else if (elo.Contains("ladder")) {
                        nLadders++;
                        if (byId.ContainsKey(nc)) byId[nc].Ladder = true;
                    } else if (elo.Contains("shrine") || elo.Contains("restpoint")) {
                        nShrines++;
                        if (seenNodePos.Add("shrine:" + posKey)) {
                            string kind = elo.Contains("res") ? "Resurrection Shrine" : "Rest Shrine";
                            detectedNodes.Add(new DungeonNodeOut { Id = "shrine_" + nShrines, Type = "shrine", Label = kind, Note = "Shrine", CellId = nc, X = ex, Y = ey, Z = ez, U = toSvgU(ex), V = toSvgV(ey) });
                        }
                    } else if (elo.Contains("secret") || elo.Contains("sdoor") || elo.Contains("hidden_door")) {
                        nSecret++;
                        if (seenNodePos.Add("sdoor:" + posKey)) {
                            detectedNodes.Add(new DungeonNodeOut { Id = "sdoor_" + nSecret, Type = "door", DoorKind = "secret", Label = "Secret Door", Note = "Secret Door", CellId = nc, X = ex, Y = ey, Z = ez, U = toSvgU(ex), V = toSvgV(ey) });
                        }
                    } else if ((elo.Contains("door") || elo.Contains("gate") || elo.Contains("portcullis")) && !elo.Contains("frame") && !elo.Contains("arch") && !elo.Contains("jamb")) {
                        nDoors++;
                        if (seenNodePos.Add("door:" + posKey) && nDoors <= 24) {
                            detectedNodes.Add(new DungeonNodeOut { Id = "door_" + nDoors, Type = "door", DoorKind = "closed", Label = "Door / Gate", Note = "Door / Gate", CellId = nc, X = ex, Y = ey, Z = ez, U = toSvgU(ex), V = toSvgV(ey) });
                        }
                    } else if (elo.Contains("lever") || elo.Contains("valve") || elo.Contains("wheel") || elo.Contains("switch")) {
                        if (seenNodePos.Add("lever:" + posKey)) {
                            detectedNodes.Add(new DungeonNodeOut { Id = "lever_" + (detectedNodes.Count + 1), Type = "lever", Label = elo.Contains("valve") ? "Valve" : (elo.Contains("wheel") ? "Wheel" : "Lever"), Note = "Lever / Mechanism", CellId = nc, X = ex, Y = ey, Z = ez, U = toSvgU(ex), V = toSvgV(ey) });
                        }
                    } else if (elo.Contains("trap") || elo.Contains("trp_") || elo.Contains("mine_")) {
                        nTraps++;
                        if (seenNodePos.Add("trap:" + posKey) && nTraps <= 20) {
                            detectedNodes.Add(new DungeonNodeOut { Id = "trap_" + nTraps, Type = "trap", Label = "Trap Hazard", Note = "Trap Hazard", CellId = nc, X = ex, Y = ey, Z = ez, U = toSvgU(ex), V = toSvgV(ey) });
                        }
                    } else if (elo.Contains("chest") || elo.Contains("coffer") || elo.Contains("strongbox")) {
                        nChestHints++;
                        if (seenNodePos.Add("chest:" + posKey)) {
                            detectedNodes.Add(new DungeonNodeOut { Id = "chest_" + nChestHints, Type = "chest", Label = "Treasure Chest", Note = "Treasure Chest", CellId = nc, X = ex, Y = ey, Z = ez, U = toSvgU(ex), V = toSvgV(ey) });
                        }
                    }

                    // Capture REAL .dat invisible physics barriers (st_shared_invisible_physics / fence_invisible_barrier) so BFS stops at exact in-game playable borders!
                    if (elo.Contains("invisible_physics") || elo.Contains("invisible_barrier")) {
                        double bsx = 1, bsy = 1, bsz = 1;
                        TryExtractEntityScale(blk, i + 36, nameEnd, out bsx, out bsy, out bsz);
                        double bql = Math.Sqrt(qw*qw + qx*qx + qy*qy + qz*qz);
                        if (bql > 1e-5) { qw /= bql; qx /= bql; qy /= bql; qz /= bql; } else { qw = 1; qx = qy = qz = 0; }
                        invisBarriers.Add(new double[] { ex, ey, ez, qw, qx, qy, qz, bsx, bsy, bsz });
                        continue;
                    }
                    // Filter non-playable ceiling/fx/invisible-physics props (KEEP all crates, barrels, tar breakables, sarcophagi, coffins, vases, urns, wall masonry & rock framing!)
                    bool isSlideRamp = (elo.Contains("slide") || elo.Contains("downslope"));
                    if (ename.Length > 0 && SkipDungeonVisualEntity(ename)) continue;
                    if (elo.Contains("arch") || elo.Contains("beam") || elo.Contains("rafter") || elo.Contains("banner") ||
                        elo.Contains("chandelier") || elo.Contains("hanging") || elo.Contains("web") || elo.Contains("curtain") ||
                        elo.Contains("stalactite") || (!isSlideRamp && elo.Contains("waterfall")) ||
                        elo.Contains("waterdrip") || elo.Contains("splash") || elo.Contains("chain_super") || elo.Contains("chain_long")) {
                        continue;
                    }
                    // Large cavern boss platforms (dripstone_large, platform_mroom) ARE core playable arena floors (e.g. Collaborator boss arena!)
                    bool isCoreWalkable = (isSlideRamp || elo.Contains("bridge") || elo.Contains("stair") || elo.Contains("ramp") ||
                                           elo.Contains("walkway") || elo.Contains("grate") || elo.Contains("floor") ||
                                           elo.Contains("platform_dripstone") || elo.Contains("platform_mroom"));
                    bool isLedgeOrPlat  = (elo.Contains("platform") || elo.Contains("ledge") || elo.Contains("riser"));
                    if (byId.ContainsKey(nc) && cellRoomCeilZ.ContainsKey(nc)) {
                        double cCeil = cellRoomCeilZ[nc], cFloor = cellRoomFloorZ[nc];
                        if (cCeil - cFloor > 3.4 && ez > cCeil - 1.35) continue;
                        // High decorative cavern wall ledges/rocks floating >5.2m above the room floor are NEVER walkable floors!
                        if (!isCoreWalkable && (cCeil - cFloor) > 6.0 && ez > cFloor + 5.2) continue;
                    }
                    double sx = 1, sy = 1, sz = 1;
                    TryExtractEntityScale(blk, i + 36, nameEnd, out sx, out sy, out sz);
                    double ql = Math.Sqrt(qw*qw + qx*qx + qy*qy + qz*qz);
                    if (ql > 1e-5) { qw /= ql; qx /= ql; qy /= ql; qz /= ql; } else { qw = 1; qx = qy = qz = 0; }
                    var trArr = new double[] { ex, ey, ez, qw, qx, qy, qz };
                    var scArr = new double[] { sx, sy, sz };

                    bool isWalkableStruct = (isCoreWalkable || isLedgeOrPlat);
                    if (isWalkableStruct) floorProps.Add(Tuple.Create(did47, trArr, scArr, elo, nc));
                    else decorProps.Add(Tuple.Create(did47, trArr, scArr, elo, nc));
                }

                // 6A. PASS 1B: Rasterize Walkable 0x47 Floor Structures (Bridges, Platforms, Stairs, Grates) BEFORE Reachable Flood-Fill!
                Action<List<Tuple<uint, double[], double[], string, int>>, byte[], bool> rasterPropList = (plist, clipMask, markFloor) => {
                    foreach (var pr in plist) {
                        var meshes = loadEnt47(pr.Item1, 0);
                        if (meshes.Count == 0) continue;
                        double[] tr = pr.Item2, sc = pr.Item3;
                        double ex = tr[0], ey = tr[1], ez = tr[2], qw = tr[3], qx = tr[4], qy = tr[5], qz = tr[6];
                        double sx = sc[0], sy = sc[1], sz = sc[2];
                        int nc = pr.Item5;
                        double ceilCut = (byId.ContainsKey(nc) && cellRoomCeilZ.ContainsKey(nc) && (cellRoomCeilZ[nc] - cellRoomFloorZ[nc]) > 3.5)
                            ? (cellRoomCeilZ[nc] - 1.35) : 1e9;

                        foreach (var sm in meshes) {
                            if (sm.Mat == null || sm.Mat.Diffuse == null) continue;
                            var dTex = sm.Mat.Diffuse;
                            var nTex = sm.Mat.Normal;
                            int nv = sm.Pos.Length / 3;
                            double[] wxA = new double[nv], wyA = new double[nv], wzA = new double[nv];
                            double[] pxA = new double[nv], pyA = new double[nv];
                            double minPx = 1e9, maxPx = -1e9, minPy = 1e9, maxPy = -1e9;
                            for (int vi = 0; vi < nv; vi++) {
                                double rx, ry, rz;
                                RotateByQuat(qw, qx, qy, qz, sm.Pos[vi*3]*sx, sm.Pos[vi*3+1]*sy, sm.Pos[vi*3+2]*sz, out rx, out ry, out rz);
                                double wx = ex + rx, wy = ey + ry, wz = ez + rz;
                                wxA[vi] = wx; wyA[vi] = wy; wzA[vi] = wz;
                                double pu = toPxX(wx), pv = toPxY(wy);
                                pxA[vi] = pu; pyA[vi] = pv;
                                if (pu < minPx) minPx = pu; if (pu > maxPx) maxPx = pu;
                                if (pv < minPy) minPy = pv; if (pv > maxPy) maxPy = pv;
                            }
                            if (maxPx < 0 || minPx >= W || maxPy < 0 || minPy >= H) continue;
                            if (!markFloor && ((maxPx - minPx) > W * 0.45 || (maxPy - minPy) > H * 0.45)) continue;

                            for (int t = 0; t + 2 < sm.Indices.Length; t += 3) {
                                int i0 = sm.Indices[t], i1 = sm.Indices[t+1], i2 = sm.Indices[t+2];
                                double ex1 = wxA[i1] - wxA[i0], ey1 = wyA[i1] - wyA[i0], ez1 = wzA[i1] - wzA[i0];
                                double ex2 = wxA[i2] - wxA[i0], ey2 = wyA[i2] - wyA[i0], ez2 = wzA[i2] - wzA[i0];
                                double tnx = ey1*ez2 - ez1*ey2, tny = ez1*ex2 - ex1*ez2, tnz = ex1*ey2 - ey1*ex2;
                                double tnl = Math.Sqrt(tnx*tnx + tny*tny + tnz*tnz);
                                if (tnl < 1e-6) continue;
                                tnx /= tnl; tny /= tnl; tnz /= tnl;
                                if (markFloor && tnz < 0.52) continue;
                                if (!markFloor && tnz < -0.10) continue;
                                double avgZ = (wzA[i0] + wzA[i1] + wzA[i2]) / 3.0;
                                if (avgZ > ceilCut) continue;

                                double x0 = pxA[i0], y0 = pyA[i0], z0 = wzA[i0];
                                double x1 = pxA[i1], y1 = pyA[i1], z1 = wzA[i1];
                                double x2 = pxA[i2], y2 = pyA[i2], z2 = wzA[i2];
                                double area = (x1 - x0)*(y2 - y0) - (x2 - x0)*(y1 - y0);
                                if (Math.Abs(area) < 0.08) continue;
                                int bxP0 = Math.Max(0, (int)Math.Floor(Math.Min(x0, Math.Min(x1, x2))));
                                int bxP1 = Math.Min(W - 1, (int)Math.Ceiling(Math.Max(x0, Math.Max(x1, x2))));
                                int byP0 = Math.Max(0, (int)Math.Floor(Math.Min(y0, Math.Min(y1, y2))));
                                int byP1 = Math.Min(H - 1, (int)Math.Ceiling(Math.Max(y0, Math.Max(y1, y2))));
                                double invA = 1.0 / area;
                                double u0 = sm.UV[i0*2], v0 = sm.UV[i0*2+1], u1 = sm.UV[i1*2], v1 = sm.UV[i1*2+1], u2 = sm.UV[i2*2], v2 = sm.UV[i2*2+1];

                                for (int py = byP0; py <= byP1; py++) {
                                    double cy = py + 0.5;
                                    for (int px = bxP0; px <= bxP1; px++) {
                                        int idx = py * W + px;
                                        if (clipMask != null && clipMask[idx] == 0) continue;
                                        double cx = px + 0.5;
                                        double w0 = ((x1 - cx)*(y2 - cy) - (x2 - cx)*(y1 - cy)) * invA;
                                        double w1 = ((x2 - cx)*(y0 - cy) - (x0 - cx)*(y2 - cy)) * invA;
                                        double w2 = 1.0 - w0 - w1;
                                        if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
                                        float zp = (float)(w0*z0 + w1*z1 + w2*z2);
                                        if (markFloor && floorMask[idx] == 1 && (zp - floorZ[idx]) > 4.8f &&
                                            !pr.Item4.Contains("bridge") && !pr.Item4.Contains("stair") && !pr.Item4.Contains("ramp") &&
                                            !pr.Item4.Contains("slide") && !pr.Item4.Contains("downslope") && !pr.Item4.Contains("walkway") &&
                                            !pr.Item4.Contains("platform_dripstone") && !pr.Item4.Contains("platform_mroom")) continue;
                                        // Do NOT let overhead archways/lintels/door-headers (decorProps floating >2.3m above walkable floor) draw dark horizontal bars across walkable corridors!
                                        if (!markFloor && floorMask[idx] == 1 && (zp - floorZ[idx]) > 2.3f && ez > floorZ[idx] + 1.4f) continue;
                                        if (zp <= zBuf[idx]) continue;
                                        double uu = w0*u0 + w1*u1 + w2*u2, vv = w0*v0 + w1*v1 + w2*v2;
                                        double cr, cg, cb, ca;
                                        SampleTexBilinearRGBA(dTex, uu, vv, out cr, out cg, out cb, out ca);
                                        if ((sm.Mat.AlphaTest || pr.Item4.StartsWith("dec_")) && ca < 95.0) continue;
                                        double pnx = tnx, pny = tny, pnz = Math.Max(0.25, tnz);
                                        if (nTex != null) {
                                            double nr, ng, nb, na;
                                            SampleTexBilinearRGBA(nTex, uu, vv, out nr, out ng, out nb, out na);
                                            pnx += ((nr / 127.5) - 1.0) * 0.55; pny += ((ng / 127.5) - 1.0) * 0.55;
                                            double pnl = Math.Sqrt(pnx*pnx + pny*pny + pnz*pnz);
                                            if (pnl > 1e-5) { pnx /= pnl; pny /= pnl; pnz /= pnl; }
                                        }
                                        zBuf[idx] = zp;
                                        if (markFloor) { floorZ[idx] = zp; floorMask[idx] = 1; maskBuf[idx] = 1; }
                                        else { maskBuf[idx] = 3; }
                                        rBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cr));
                                        gBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cg));
                                        bBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cb));
                                        nxBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(pnx * 127.0)));
                                        nyBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(pny * 127.0)));
                                        nzBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(pnz * 127.0)));
                                    }
                                }
                            }
                        }
                    }
                };
                rasterPropList(floorProps, null, true);

                // 6B. PASS 1C: Exact DDO Water Depth Pre-Evaluation (Needed for Underwater Swim Physics!)
                // Exact DDO Entity_Monitors Z bounds: waterTopZ = ez (Monitor_BoxMax.Z = 0.00!), waterBotZ = ez - vh (Monitor_BoxMin.Z = -H)!
                float[] waterDepthM = new float[W * H]; // Real depth in meters below exact water surface (0 = dry!)
                foreach (var wv in waterVols) {
                    double ex = wv[0], ey = wv[1], ez = wv[2];
                    double qw = wv[3], qx = wv[4], qy = wv[5], qz = wv[6];
                    double hw = wv[7], hl = wv[8], vhFull = wv[9];
                    double waterTopZ = ez;
                    double waterBotZ = ez - vhFull - 0.8;
                    double maxR = Math.Sqrt(hw*hw + hl*hl) + 1.0;
                    int px0 = Math.Max(0, (int)Math.Floor(toPxX(ex - maxR)));
                    int px1 = Math.Min(W - 1, (int)Math.Ceiling(toPxX(ex + maxR)));
                    int py0 = Math.Max(0, (int)Math.Floor(toPxY(ey + maxR)));
                    int py1 = Math.Min(H - 1, (int)Math.Ceiling(toPxY(ey - maxR)));
                    for (int py = py0; py <= py1; py++) {
                        double wy = wMaxY - (py + 0.5) / pxPerM;
                        for (int px = px0; px <= px1; px++) {
                            int idx = py * W + px;
                            if (maskBuf[idx] == 0) continue;
                            float zchk = (floorZ[idx] > -1e8f) ? floorZ[idx] : zBuf[idx];
                            if (zchk >= waterTopZ - 0.04 || zchk < waterBotZ) continue;
                            double wx = wMinX + (px + 0.5) / pxPerM;
                            double lxP, lyP, lzP;
                            RotateByQuat(qw, -qx, -qy, -qz, wx - ex, wy - ey, 0.0, out lxP, out lyP, out lzP);
                            if (Math.Abs(lxP) <= hw && Math.Abs(lyP) <= hl) {
                                float depM = (float)(waterTopZ - zchk);
                                if (depM > waterDepthM[idx]) waterDepthM[idx] = depM;
                            }
                        }
                    }
                }

                // 6C. PASS 1D: True 2.5D DDO Physics Reachability Pass (Walkable Slope <=50 deg, Step/Jump/Ledge-Grab, Swim, Ladders & Solid Wall Blocking!)
                // First identify physics-reachable EnvCells from entrance/valid interior sub-components (excluding isolated unreachable high ceiling/ledge cells!)
                var portalComps = new List<List<int>>();
                var seenCell = new HashSet<int>();
                foreach (var cid in byId.Keys) {
                    if (!seenCell.Add(cid)) continue;
                    var comp = new List<int>();
                    var cq = new Queue<int>();
                    cq.Enqueue(cid);
                    while (cq.Count > 0) {
                        int u = cq.Dequeue();
                        comp.Add(u);
                        foreach (int nb in byId[u].Nbrs) {
                            if (byId.ContainsKey(nb) && seenCell.Add(nb)) cq.Enqueue(nb);
                        }
                    }
                    portalComps.Add(comp);
                }
                portalComps.Sort((a, b) => b.Count.CompareTo(a.Count));

                // Mark EVERY EnvCell whose floor falls inside any water_volume box (not just the single nearestCell to the volume center!)
                var submergedCells = new HashSet<int>();
                foreach (var kv in byId) {
                    int cid = kv.Key;
                    double cxW = kv.Value.X, cyW = kv.Value.Y;
                    double cFlZ = cellRoomFloorZ.ContainsKey(cid) ? cellRoomFloorZ[cid] : kv.Value.Z;
                    foreach (var wv in waterVols) {
                        double ex = wv[0], ey = wv[1], ez = wv[2];
                        double qw = wv[3], qx = wv[4], qy = wv[5], qz = wv[6];
                        double hw = wv[7], hl = wv[8], vhFull = wv[9];
                        if (cFlZ >= ez - 0.5 || cFlZ < ez - vhFull - 1.2) continue;
                        double lxP, lyP, lzP;
                        RotateByQuat(qw, -qx, -qy, -qz, cxW - ex, cyW - ey, 0.0, out lxP, out lyP, out lzP);
                        if (Math.Abs(lxP) <= hw + 4.0 && Math.Abs(lyP) <= hl + 4.0) {
                            submergedCells.Add(cid);
                            kv.Value.Water = true;
                            break;
                        }
                    }
                }

                // Note: st_shared_invisible_physics* entities in DDO include walkable invisible ramps, balcony railings, and dynamic trigger floors
                // (e.g. Housekeeping, Misery's Peak, Dread Sea Scrolls), so do NOT stamp them as solid 2D walls across all Z heights!
                // True impassable walls/cliffs/ledges are enforced directly by the 2.5D slope + height-delta pixel flood-fill below.
                var reachableCells = new HashSet<int>();
                var ladderCells = new HashSet<int>();
                foreach (var kv in byId) if (kv.Value.Ladder) ladderCells.Add(kv.Key);
                var nodeCellSet = new HashSet<int>();
                foreach (var dn in detectedNodes) nodeCellSet.Add(dn.CellId);
                Func<int, int, bool> isBlockedDeadEndWaterCave = (uCid, nbCid) => {
                    // Only treat a deep submerged drop (>7.5m, no ladder) as an unreachable monster-spawn sea cave
                    // when (1) it leads to ZERO dry rooms and ZERO interactive quest nodes, AND (2) an actual .dat invisible barrier sits at its mouth!
                    var vis = new HashSet<int>();
                    var q = new Queue<int>();
                    vis.Add(nbCid); q.Enqueue(nbCid);
                    while (q.Count > 0) {
                        int cur = q.Dequeue();
                        if (!submergedCells.Contains(cur)) return false; // Leads to a playable dry room (e.g. Garrison's Missing Pack, Misery's Peak!)
                        if (nodeCellSet.Contains(cur)) return false;     // Contains a playable chest/crest/lever/shrine (e.g. Dread Sea Scrolls!)
                        foreach (int w in byId[cur].Nbrs) {
                            if (w != uCid && byId.ContainsKey(w) && vis.Add(w)) q.Enqueue(w);
                        }
                    }
                    // Verify an actual .dat invisible physics barrier guards the mouth of this submerged dead-end cave!
                    foreach (int sc in vis) {
                        double sxW = byId[sc].X, syW = byId[sc].Y;
                        foreach (var ib in invisBarriers) {
                            double dxB = ib[0] - sxW, dyB = ib[1] - syW;
                            if (dxB*dxB + dyB*dyB <= 15.0 * 15.0) return true;
                        }
                    }
                    return false;
                };
                for (int ci = 0; ci < portalComps.Count; ci++) {
                    var comp = portalComps[ci];
                    if (ci > 0 && comp.Count < 2) continue; // Ignore isolated 1-cell unreachable scenery/vault rooms!
                    // Choose best start seed inside this component (prefer Entrance pin / detected Start / dry floor cell)
                    int seedCid = -1;
                    foreach (var pc in pinCoords) {
                        int nc = nearestCell(pc[0], pc[1], 0);
                        if (comp.Contains(nc)) { seedCid = nc; break; }
                    }
                    if (seedCid < 0) {
                        comp.Sort();
                        foreach (int cCand in comp) {
                            int px = (int)Math.Round(toPxX(byId[cCand].X)), py = (int)Math.Round(toPxY(byId[cCand].Y));
                            if (px >= 0 && px < W && py >= 0 && py < H && waterDepthM[py * W + px] < 0.5f) {
                                seedCid = cCand; break;
                            }
                        }
                        if (seedCid < 0) seedCid = comp[0];
                    }
                    var cq = new Queue<int>();
                    reachableCells.Add(seedCid);
                    cq.Enqueue(seedCid);
                    while (cq.Count > 0) {
                        int u = cq.Dequeue();
                        double uFl = cellRoomFloorZ.ContainsKey(u) ? cellRoomFloorZ[u] : byId[u].Z;
                        foreach (int nb in byId[u].Nbrs) {
                            if (!byId.ContainsKey(nb) || reachableCells.Contains(nb)) continue;
                            double nFl = cellRoomFloorZ.ContainsKey(nb) ? cellRoomFloorZ[nb] : byId[nb].Z;
                            // Block diving >7.5m down into a barrier-sealed underwater dead-end spawn cave (e.g. Collaborator's sea cave!)
                            if ((uFl - nFl) > 7.5 && submergedCells.Contains(nb) && !ladderCells.Contains(nb) && isBlockedDeadEndWaterCave(u, nb)) continue;
                            reachableCells.Add(nb);
                            cq.Enqueue(nb);
                        }
                    }
                }

                // Pixel-level 2.5D physics flood-fill strictly over walkable floorMask==1 pixels in reachableCells (strict 1px 4-neighbor, NO wall hopping!)
                byte[] reachMask = new byte[W * H];
                var rQueue = new Queue<int>();
                Action<double, double, int> seedReachAt = (wx, wy, reqCid) => {
                    int sxP = (int)Math.Round(toPxX(wx)), syP = (int)Math.Round(toPxY(wy));
                    int bestIdx = -1, bestDist = 999999;
                    int sRad = Math.Max(8, (int)Math.Round(3.0 * pxPerM));
                    for (int dy = -sRad; dy <= sRad; dy += 2) {
                        int py = syP + dy; if (py < 0 || py >= H) continue;
                        for (int dx = -sRad; dx <= sRad; dx += 2) {
                            int px = sxP + dx; if (px < 0 || px >= W) continue;
                            int idx = py * W + px;
                            if (floorMask[idx] == 1 && (reqCid < 0 || pixelCellId[idx] == reqCid || pixelCellId[idx] < 0)) {
                                int d2 = dx*dx + dy*dy;
                                if (d2 < bestDist) { bestDist = d2; bestIdx = idx; }
                            }
                        }
                    }
                    if (bestIdx >= 0 && reachMask[bestIdx] == 0) {
                        reachMask[bestIdx] = 1;
                        rQueue.Enqueue(bestIdx);
                    }
                };
                foreach (int rcid in reachableCells) {
                    var c = byId[rcid];
                    seedReachAt(c.X, c.Y, rcid);
                }
                foreach (var dn in detectedNodes) {
                    if (reachableCells.Contains(dn.CellId)) seedReachAt(dn.X, dn.Y, dn.CellId);
                }

                // Strict 4-neighbor 1-pixel physics flood-fill: walkable step/ramp (<=1.65m up), flat jump/ledge-grab (<=5.6m up), Feather Fall drops, or swim!
                int[] ddx = new int[] { 1, -1, 0, 0 };
                int[] ddy = new int[] { 0, 0, 1, -1 };
                while (rQueue.Count > 0) {
                    int cur = rQueue.Dequeue();
                    int cx = cur % W, cy = cur / W;
                    float cz = floorZ[cur];
                    bool curSwim = (waterDepthM[cur] > 0.6f);
                    for (int d = 0; d < 4; d++) {
                        int nx = cx + ddx[d], ny = cy + ddy[d];
                        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
                        int nIdx = ny * W + nx;
                        if (reachMask[nIdx] != 0 || floorMask[nIdx] == 0) continue;
                        int nCid = pixelCellId[nIdx];
                        if (nCid >= 0 && !reachableCells.Contains(nCid)) continue;
                        float dz = floorZ[nIdx] - cz;
                        bool flatLedge = (nzBuf[nIdx] >= 102); // ~36 deg or flatter for ledge grab
                        bool nSwim = (waterDepthM[nIdx] > 0.6f);
                        bool canStep = (dz <= 1.65f) || (dz <= 5.60f && flatLedge) || (curSwim && nSwim);
                        if (canStep) {
                            reachMask[nIdx] = 1;
                            rQueue.Enqueue(nIdx);
                        }
                    }
                }

                // Keep ALL surrounding walls, rock faces, cliffs, and exterior props so unreachable dungeon scenery renders textured in hub-style shadow (no artificial 6.5m cutoff)!
                byte[] outerPropMask = new byte[W * H];
                for (int idx = 0; idx < W * H; idx++) outerPropMask[idx] = 1;

                // 6D. PASS 2A: Rasterize ALL Interior Props, Breakables, Crates, Barrels, Sarcophagi, Plus Surrounding Wall/Rock Framing!
                rasterPropList(decorProps, outerPropMask, false);

                // Compute exact Chamfer distance outside playable reachMask!
                var distOut = ChamferDistByte(reachMask, H, W);

                // 6E. PASS 2B: Re-check water depth after decor props (so dry platforms/rocks sticking ABOVE waterTopZ stay DRY!)
                for (int idx = 0; idx < W * H; idx++) waterDepthM[idx] = 0f;
                foreach (var wv in waterVols) {
                    double ex = wv[0], ey = wv[1], ez = wv[2];
                    double qw = wv[3], qx = wv[4], qy = wv[5], qz = wv[6];
                    double hw = wv[7], hl = wv[8], vhFull = wv[9];
                    double waterTopZ = ez;
                    double waterBotZ = ez - vhFull - 0.8;
                    double maxR = Math.Sqrt(hw*hw + hl*hl) + 1.0;
                    int px0 = Math.Max(0, (int)Math.Floor(toPxX(ex - maxR)));
                    int px1 = Math.Min(W - 1, (int)Math.Ceiling(toPxX(ex + maxR)));
                    int py0 = Math.Max(0, (int)Math.Floor(toPxY(ey + maxR)));
                    int py1 = Math.Min(H - 1, (int)Math.Ceiling(toPxY(ey - maxR)));
                    for (int py = py0; py <= py1; py++) {
                        double wy = wMaxY - (py + 0.5) / pxPerM;
                        for (int px = px0; px <= px1; px++) {
                            int idx = py * W + px;
                            if (maskBuf[idx] == 0) continue;
                            float zchk = zBuf[idx]; // Use final zBuf so dry rocks/platforms/bridges above water surface stay 100% DRY!
                            if (zchk >= waterTopZ - 0.04 || zchk < waterBotZ) continue;
                            double wx = wMinX + (px + 0.5) / pxPerM;
                            double lxP, lyP, lzP;
                            RotateByQuat(qw, -qx, -qy, -qz, wx - ex, wy - ey, 0.0, out lxP, out lyP, out lzP);
                            if (Math.Abs(lxP) <= hw && Math.Abs(lyP) <= hl) {
                                float depM = (float)(waterTopZ - zchk);
                                if (depM > waterDepthM[idx]) waterDepthM[idx] = depM;
                                maskBuf[idx] = 4;
                            }
                        }
                    }
                }

                // 7. PASS 3: Deferred Real In-Game Dungeon Point-Lighting + Ambient + Contact AO + Hub-Style Exterior Shadowing!
                // Deduplicate coincident point lights (within 0.9m) keeping the strongest/widest emitter
                var dedupLights = new List<DungeonLightPt>();
                pointLights.Sort((a, b) => (b.Range * b.Gain).CompareTo(a.Range * a.Gain));
                foreach (var lp in pointLights) {
                    bool dup = false;
                    foreach (var exL in dedupLights) {
                        double dx = lp.X - exL.X, dy = lp.Y - exL.Y, dz = lp.Z - exL.Z;
                        if (dx*dx + dy*dy + dz*dz < 0.85 * 0.85) { dup = true; break; }
                    }
                    if (!dup) dedupLights.Add(lp);
                }

                float[] accLR = new float[W * H], accLG = new float[W * H], accLB = new float[W * H];
                foreach (var lp in dedupLights) {
                    double effR = Math.Max(6.5, Math.Min(26.0, lp.Range * 1.15));
                    int px0 = Math.Max(0, (int)Math.Floor(toPxX(lp.X - effR)));
                    int px1 = Math.Min(W - 1, (int)Math.Ceiling(toPxX(lp.X + effR)));
                    int py0 = Math.Max(0, (int)Math.Floor(toPxY(lp.Y + effR)));
                    int py1 = Math.Min(H - 1, (int)Math.Ceiling(toPxY(lp.Y - effR)));
                    double invR = 1.0 / effR;
                    double lcr = lp.R * lp.Gain, lcg = lp.G * lp.Gain, lcb = lp.B * lp.Gain;
                    for (int py = py0; py <= py1; py++) {
                        double wy = wMaxY - (py + 0.5) / pxPerM;
                        double dy = lp.Y - wy;
                        double dy2 = dy * dy;
                        int rowOff = py * W;
                        for (int px = px0; px <= px1; px++) {
                            int idx = rowOff + px;
                            if (maskBuf[idx] == 0) continue;
                            double wx = wMinX + (px + 0.5) / pxPerM;
                            double dx = lp.X - wx;
                            double dz = (lp.Z - zBuf[idx]) * 0.55;
                            double d2 = dx * dx + dy2 + dz * dz;
                            if (d2 >= effR * effR) continue;
                            double lDist = Math.Sqrt(d2);
                            double u = 1.0 - lDist * invR;
                            double atten = u * u / (1.0 + lp.Falloff * lDist * 0.14);
                            double nrmX = nxBuf[idx] / 127.0, nrmY = nyBuf[idx] / 127.0, nrmZ = nzBuf[idx] / 127.0;
                            double dzL = Math.Max(2.2, lp.Z - zBuf[idx]);
                            double dL = Math.Sqrt(dx * dx + dy2 + dzL * dzL);
                            double ndl = Math.Max(0.30, (nrmX * dx + nrmY * dy + nrmZ * dzL) / Math.Max(0.1, dL));
                            float wL = (float)(atten * ndl);
                            accLR[idx] += (float)(lcr * wL);
                            accLG[idx] += (float)(lcg * wL);
                            accLB[idx] += (float)(lcb * wL);
                        }
                    }
                }

                // Compute authentic dark dungeon ambient base (true .dat ambient/fog hue + clean tactical readability floor!)
                bool hasPointLights = (dedupLights.Count >= 4);
                double baseAmbR = hasPointLights ? (0.20 + dAmbR * 0.85 + dFogR * 0.12) : (0.38 + dAmbR * 0.70);
                double baseAmbG = hasPointLights ? (0.20 + dAmbG * 0.85 + dFogG * 0.12) : (0.38 + dAmbG * 0.70);
                double baseAmbB = hasPointLights ? (0.21 + dAmbB * 0.85 + dFogB * 0.12) : (0.40 + dAmbB * 0.70);
                double outerFadeEndPx = Math.Max(12.0, 6.2 * pxPerM);

                byte[] finalRgb = new byte[W * H * 4];
                for (int py = 0; py < H; py++) {
                    for (int px = 0; px < W; px++) {
                        int idx = py * W + px;
                        byte mk = maskBuf[idx];
                        int o = idx * 4;
                        if (mk == 0) {
                            finalRgb[o] = 19; finalRgb[o + 1] = 13; finalRgb[o + 2] = 10; finalRgb[o + 3] = 255;
                            continue;
                        }
                        double nrmX = nxBuf[idx] / 127.0, nrmY = nyBuf[idx] / 127.0, nrmZ = nzBuf[idx] / 127.0;
                        double ndlFill = Math.Max(0.0, nrmX * lx + nrmY * ly + nrmZ * lz);

                        // 8-way Contact AO grounding props, crates, sarcophagi, steps & walls!
                        float zc = zBuf[idx];
                        double occ = 0.0;
                        for (int dy = -2; dy <= 2; dy += 2) {
                            int ny = py + dy; if (ny < 0 || ny >= H) continue;
                            for (int dx = -2; dx <= 2; dx += 2) {
                                if (dx == 0 && dy == 0) continue;
                                int nx = px + dx; if (nx < 0 || nx >= W) continue;
                                int nIdx = ny * W + nx;
                                if (maskBuf[nIdx] > 0) {
                                    float dz = zBuf[nIdx] - zc;
                                    if (dz > 0.45f) occ += Math.Min(1.0, (dz - 0.45f) * 0.28);
                                }
                            }
                        }
                        double aoMult = 1.0 - Math.Min(0.34, occ * 0.048);

                        // Soft filmic tone-mapped point-light contribution + authentic ambient + subtle unlit-playable-room readability lift!
                        double pR = accLR[idx], pG = accLG[idx], pB = accLB[idx];
                        double reachLift = (reachMask[idx] != 0) ? 0.09 : 0.0;
                        double litR = baseAmbR + reachLift + 0.17 * ndlFill + (pR / (1.0 + pR * 0.55)) * 1.28;
                        double litG = baseAmbG + reachLift + 0.17 * ndlFill + (pG / (1.0 + pG * 0.55)) * 1.28;
                        double litB = baseAmbB + reachLift + 0.18 * ndlFill + (pB / (1.0 + pB * 0.55)) * 1.28;

                        double rr = rBuf[idx] * litR * aoMult;
                        double gg = gBuf[idx] * litG * aoMult;
                        double bb = bBuf[idx] * litB * aoMult;

                        // Apply exact DDO 3-band water depth shading (ankle 0..0.5m, wading 0.5..1.0m, swim >1.0m) with organic ripple & shoreline foam!
                        if (waterDepthM[idx] > 0.04f) {
                            double dm = waterDepthM[idx];
                            double wxW = wMinX + (px + 0.5) / pxPerM, wyW = wMaxY - (py + 0.5) / pxPerM;
                            double w1 = Math.Sin(wxW * 0.45 + Math.Sin(wyW * 0.35) * 1.6) * 0.5 + Math.Cos(wyW * 0.52 - wxW * 0.28) * 0.5;
                            double aW = (dm < 0.50) ? (0.18 + (dm / 0.50) * 0.14)
                                      : (dm < 1.00) ? (0.32 + ((dm - 0.50) / 0.50) * 0.16)
                                      : Math.Min(0.74, 0.48 + ((dm - 1.00) / 5.5) * 0.26);
                            double foam = (dm < 0.28) ? ((1.0 - dm / 0.28) * 16.0) : 0.0;
                            double wLight = Math.Max(0.32, Math.Min(1.18, (litR + litG + litB) / 3.0 + 0.18));
                            double wr = (16.0 + w1 * 3.0 + foam + pR * 24.0) * wLight;
                            double wg = (66.0 + w1 * 5.0 + foam + pG * 32.0) * wLight;
                            double wb = (104.0 + w1 * 7.0 + foam * 0.8 + pB * 44.0) * wLight;
                            rr = rr * (1.0 - aW) + wr * aW;
                            gg = gg * (1.0 - aW) + wg * aW;
                            bb = bb * (1.0 - aW) + wb * aW;
                        }

                        // Hub-style soft shadow ONLY outside the sculpted 3D wall rim (beyond 0.95m!) so playable perimeter walls stay crisp & sculpted!
                        if (reachMask[idx] == 0) {
                            double dM = distOut[idx] / pxPerM;
                            if (dM > 0.95) {
                                double curLum = rr * 0.299 + gg * 0.587 + bb * 0.114;
                                double texR = rr, texG = gg, texB = bb;
                                if (curLum < 44.0) {
                                    double baseLift = Math.Max(0.52, baseAmbR + 0.18 * ndlFill);
                                    double ar = rBuf[idx] * baseLift * aoMult;
                                    double ag = gBuf[idx] * baseLift * aoMult;
                                    double ab = bBuf[idx] * baseLift * aoMult;
                                    if (waterDepthM[idx] > 0.04f) {
                                        double dm = waterDepthM[idx];
                                        double aW = Math.Min(0.68, 0.26 + dm * 0.10);
                                        ar = ar * (1.0 - aW) + 20.0 * aW;
                                        ag = ag * (1.0 - aW) + 60.0 * aW;
                                        ab = ab * (1.0 - aW) + 94.0 * aW;
                                    }
                                    texR = Math.Max(rr, ar);
                                    texG = Math.Max(gg, ag);
                                    texB = Math.Max(bb, ab);
                                }
                                double lum = texR * 0.299 + texG * 0.587 + texB * 0.114;
                                double extR = (texR * 0.64 + lum * 0.36) * 0.48;
                                double extG = (texG * 0.64 + lum * 0.36) * 0.47;
                                double extB = (texB * 0.64 + lum * 0.36) * 0.45;
                                double t = Math.Max(0.0, Math.Min(1.0, (dM - 0.95) / 1.4));
                                double smoothT = t * t * (3.0 - 2.0 * t);
                                rr = rr * (1.0 - smoothT) + extR * smoothT;
                                gg = gg * (1.0 - smoothT) + extG * smoothT;
                                bb = bb * (1.0 - smoothT) + extB * smoothT;
                            }
                        }

                        finalRgb[o]     = gammaLut[Math.Max(0, Math.Min(255, (int)bb))];
                        finalRgb[o + 1] = gammaLut[Math.Max(0, Math.Min(255, (int)gg))];
                        finalRgb[o + 2] = gammaLut[Math.Max(0, Math.Min(255, (int)rr))];
                        finalRgb[o + 3] = 255;
                    }
                }

                // Apply Pronounced 3D Beveled Masonry Walls around playable dungeon boundaries!
                ApplyPronouncedDungeonWalls(finalRgb, rBuf, gBuf, bBuf, maskBuf, reachMask, distOut, zBuf, floorZ, vertWallMask, W, H, pxPerM, gammaLut);

                using (var bmp = new Bitmap(W, H, PixelFormat.Format32bppArgb)) {
                    var bd = bmp.LockBits(new Rectangle(0, 0, W, H), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
                    Marshal.Copy(finalRgb, 0, bd.Scan0, finalRgb.Length);
                    bmp.UnlockBits(bd);
                    SaveJpegQ(bmp, sp.OutJpgPath, 88L);
                }

                // 8. Integrate 0x0E000006 Exact World Map Pins inside this quest Area (deduplicated by label + 6m cell)!
                int entranceCell = -1;
                if (sp.AreaDid != 0 && pinsByArea.ContainsKey(sp.AreaDid)) {
                    int pIdx = 0;
                    var seenPin = new HashSet<string>();
                    foreach (var pin in pinsByArea[sp.AreaDid]) {
                        string pl = CleanLbl(pin.LabelText);
                        if (string.IsNullOrEmpty(pl)) continue;
                        // Skip generic decorative or non-spatial notes if outside dungeon bounds
                        if (pin.X < wMinX - 15 || pin.X > wMaxX + 15 || pin.Y < wMinY - 15 || pin.Y > wMaxY + 15) continue;
                        string pk = pl.ToLowerInvariant() + "|" + ((int)Math.Round(pin.X / 6.0)) + "|" + ((int)Math.Round(pin.Y / 6.0));
                        if (!seenPin.Add(pk)) continue;
                        int nc = nearestCell(pin.X, pin.Y, pin.Z);
                        if (nc < 0) continue;
                        string plLo = pl.ToLowerInvariant();
                        string nType = "objective";
                        if (plLo.Contains("entrance") || plLo.Contains("exit") || plLo.Contains("portal out") || plLo.Contains("way out")) {
                            nType = "entrance";
                            if (entranceCell < 0) entranceCell = nc;
                        } else if (plLo.Contains("shrine")) nType = "shrine";
                        else if (plLo.Contains("chest")) nType = "chest";
                        else if (plLo.Contains("lever") || plLo.Contains("valve") || plLo.Contains("wheel")) nType = "lever";
                        else if (plLo.Contains("secret")) nType = "door";
                        else if (plLo.Contains("optional") || plLo.Contains("rare") || plLo.Contains("bonus")) nType = "optional";
                        pIdx++;
                        if (pIdx > 22) continue;
                        detectedNodes.Add(new DungeonNodeOut {
                            Id = "pin_" + pIdx, Type = nType, Label = pl,
                            Note = "In-Game Map Marker",
                            DoorKind = (nType == "door") ? "secret" : "",
                            CellId = nc, X = pin.X, Y = pin.Y, Z = pin.Z,
                            U = toSvgU(pin.X), V = toSvgV(pin.Y)
                        });
                    }
                }

                // Count Script-Links in block
                int nLinks = 0;
                for (int k = 0; k < blk.Length - 6; k++) {
                    if (blk[k]=='L' && blk[k+1]=='i' && blk[k+2]=='n' && blk[k+3]=='k' && blk[k+4]==' ' && blk[k+5]=='[') nLinks++;
                }

                // Compute start & boss cells cleanly if no pin set entrance
                var sortedCells = new List<DungeonCellOut>(byId.Values);
                sortedCells.Sort((a, b) => a.Id.CompareTo(b.Id));
                foreach (var c in sortedCells) {
                    c.U = toSvgU(c.X); c.V = toSvgV(c.Y);
                    c.X = Math.Round(c.X, 1); c.Y = Math.Round(c.Y, 1); c.Z = Math.Round(c.Z, 1);
                }
                if (entranceCell < 0) entranceCell = sortedCells[0].Id;

                // BFS farthest cell from entrance -> boss/end objective!
                var dist = new Dictionary<int, int>();
                var qBfs = new Queue<int>();
                dist[entranceCell] = 0; qBfs.Enqueue(entranceCell);
                int bossCell = entranceCell, maxD = 0;
                while (qBfs.Count > 0) {
                    int u = qBfs.Dequeue();
                    int du = dist[u];
                    if (du > maxD) { maxD = du; bossCell = u; }
                    foreach (int nb in byId[u].Nbrs) {
                        if (!dist.ContainsKey(nb) && byId.ContainsKey(nb)) { dist[nb] = du + 1; qBfs.Enqueue(nb); }
                    }
                }

                // Ensure entrance & boss objective nodes exist
                bool hasStart = false, hasObj = false;
                foreach (var dn in detectedNodes) { if (dn.Type == "entrance" || dn.Type == "start") hasStart = true; if (dn.Type == "objective") hasObj = true; }
                if (!hasStart) {
                    var sc = byId[entranceCell];
                    detectedNodes.Insert(0, new DungeonNodeOut { Id = "start", Type = "entrance", Label = "Quest Entrance", Note = "Quest Entrance", CellId = sc.Id, X = sc.X, Y = sc.Y, Z = sc.Z, U = sc.U, V = sc.V });
                }
                if (!hasObj) {
                    var bc = byId[bossCell];
                    detectedNodes.Add(new DungeonNodeOut { Id = "obj_final", Type = "objective", Label = "Final Objective / End Chest", Note = "Final Objective Chamber", CellId = bc.Id, X = bc.X, Y = bc.Y, Z = bc.Z, U = bc.U, V = bc.V });
                }

                // Auto-cluster floors cleanly by Z span
                var floors = new List<Tuple<string, string, double, double>>();
                double zSpan = maxZ - minZ;
                if (zSpan > 18.0) {
                    double step = zSpan / 3.0;
                    floors.Add(Tuple.Create("upper", string.Format("Upper Level ({0:F0}m to {1:F0}m)", minZ + 2*step, maxZ), Math.Round(minZ + 2*step - 2, 1), Math.Round(maxZ + 4, 1)));
                    floors.Add(Tuple.Create("mid",   string.Format("Middle Level ({0:F0}m to {1:F0}m)", minZ + step, minZ + 2*step), Math.Round(minZ + step - 2, 1), Math.Round(minZ + 2*step + 2, 1)));
                    floors.Add(Tuple.Create("lower", string.Format("Lower Level ({0:F0}m to {1:F0}m)", minZ, minZ + step), Math.Round(minZ - 4, 1), Math.Round(minZ + step + 2, 1)));
                } else if (zSpan > 7.5) {
                    double mid = (minZ + maxZ) * 0.5;
                    floors.Add(Tuple.Create("upper", string.Format("Upper Level ({0:F0}m to {1:F0}m)", mid, maxZ), Math.Round(mid - 1.5, 1), Math.Round(maxZ + 4, 1)));
                    floors.Add(Tuple.Create("lower", string.Format("Lower Level ({0:F0}m to {1:F0}m)", minZ, mid), Math.Round(minZ - 4, 1), Math.Round(mid + 1.5, 1)));
                } else {
                    floors.Add(Tuple.Create("main", string.Format("Main Floor ({0:F0}m)", (minZ + maxZ)*0.5), Math.Round(minZ - 5, 1), Math.Round(maxZ + 5, 1)));
                }

                var qr = new QuestBakeResult {
                    QuestName = sp.QuestName, Slug = sp.Slug, ParentHub = sp.ParentHub, AreaName = sp.AreaName,
                    Level = sp.Level, BlockDidHex = "0x" + sp.BlockDid.ToString("X8"),
                    ImagePath = "Images/Quest_Maps/" + sp.Slug + ".jpg",
                    Width = svgW, Height = svgH, Scale = Math.Round(pxPerM * svgScale, 3),
                    ZMin = Math.Round(minZ, 1), ZMax = Math.Round(maxZ, 1),
                    StaticDoors = nDoors, SecretDoors = nSecret, Ladders = nLadders, WaterVolumes = nWater,
                    ScriptLinks = nLinks, Traps = nTraps, Shrines = nShrines, ChestHints = nChestHints,
                    Cells = sortedCells, Nodes = detectedNodes, Floors = floors
                };
                results.Add(qr);
                Console.WriteLine(string.Format("  [3D HI-RES] {0,-36} | {1}x{2}px | cells={3,3} doors={4,2} sec={5} shrn={6} trap={7} nodes={8,2} -> {9}.jpg",
                    sp.QuestName, W, H, sortedCells.Count, nDoors, nSecret, nShrines, nTraps, detectedNodes.Count, sp.Slug));
            }
        }
        return results;
    }
}
'@

if (-not ("DdoFullShaderRenderer" -as [type])) {
    Add-Type -TypeDefinition $cs -ReferencedAssemblies @("System.Drawing", "System.Core")
}

# Build specs for ALL Korthos & Harbor quests from our resolved kh_dungeon_blocks.tsv + The Grotto + Where There's Smoke
function MakeSlug([string]$s) {
    $x = $s.ToLowerInvariant() -replace "['’]", "" -replace "[^a-z0-9]+", "_"
    return $x.Trim('_')
}

$allSpecs = @(
    # --- KORTHOS (10 quests) ---
    @{ q="The Grotto";                        hub="Korthos"; lvl=1; blk=[Convert]::ToUInt32("80212402", 16); area=[Convert]::ToUInt32("7000B564", 16); an="The Grotto"; slug="the_grotto" },
    @{ q="Heyton's Rest";                     hub="Korthos"; lvl=1; blk=[Convert]::ToUInt32("80211008", 16); area=[Convert]::ToUInt32("70002D8C", 16); an="Heyton Family Crypt"; slug="heytons_rest" },
    @{ q="The Storehouse's Secret";           hub="Korthos"; lvl=1; blk=[Convert]::ToUInt32("80210E08", 16); area=[Convert]::ToUInt32("70002D60", 16); an="Village Storehouse"; slug="storehouses_secret" },
    @{ q="The Cannith Crystal";               hub="Korthos"; lvl=1; blk=[Convert]::ToUInt32("8021C402", 16); area=[Convert]::ToUInt32("70003D07", 16); an="Korthos Hall"; slug="the_cannith_crystal" },
    @{ q="The Collaborator";                  hub="Korthos"; lvl=1; blk=[Convert]::ToUInt32("8021D62D", 16); area=[Convert]::ToUInt32("70002950", 16); an="The Wavecrest Tavern"; slug="the_collaborator" },
    @{ q="Stopping the Sahuagin";             hub="Korthos"; lvl=1; blk=[Convert]::ToUInt32("80211408", 16); area=[Convert]::ToUInt32("70002DD7", 16); an="Underground Complex"; slug="stopping_the_sahuagin" },
    @{ q="Necromancer's Doom";                hub="Korthos"; lvl=1; blk=[Convert]::ToUInt32("8021C602", 16); area=[Convert]::ToUInt32("70003D0B", 16); an="Decrepit Catacombs"; slug="necromancers_doom" },
    @{ q="Sacrifices";                        hub="Korthos"; lvl=1; blk=[Convert]::ToUInt32("80212C02", 16); area=[Convert]::ToUInt32("70002965", 16); an="Cannith Aqueduct"; slug="sacrifices" },
    @{ q="Redemption";                        hub="Korthos"; lvl=1; blk=[Convert]::ToUInt32("80211208", 16); area=[Convert]::ToUInt32("70002D8D", 16); an="Cannith Manufactury"; slug="redemption" },
    @{ q="Misery's Peak";                     hub="Korthos"; lvl=2; blk=[Convert]::ToUInt32("8021ED08", 16); area=[Convert]::ToUInt32("7000B566", 16); an="Misery's Peak"; slug="miserys_peak" },
    # --- HARBOR & WATERWORKS & HUT FROM BEYOND (25 quests) ---
    @{ q="Information is Key";                hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("8021CA02", 16); area=[Convert]::ToUInt32("70003D0C", 16); an="Osgood's Basement"; slug="information_is_key" },
    @{ q="The Miller's Debt";                 hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("8021C202", 16); area=[Convert]::ToUInt32("70003D0A", 16); an="Miller Tarrigan's House"; slug="millers_debt" },
    @{ q="Haverdasher";                       hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("8021C802", 16); area=[Convert]::ToUInt32("70003D0F", 16); an="Eyegouger's Basement"; slug="haverdasher" },
    @{ q="Bringing the Light";                hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("8021CC02", 16); area=[Convert]::ToUInt32("70003D0D", 16); an="Gamblers' Den"; slug="bringing_the_light" },
    @{ q="Durk's Got A Secret";               hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("80216402", 16); area=[Convert]::ToUInt32("7000298B", 16); an="Den of the Kobold Brothers"; slug="durks_got_a_secret" },
    @{ q="Garrison's Missing Pack";           hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("80211E02", 16); area=[Convert]::ToUInt32("70002972", 16); an="The Scavenger's Warren"; slug="garrisons_missing_pack" },
    @{ q="Recovering the Lost Tome";          hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("8021CE02", 16); area=[Convert]::ToUInt32("70003D0E", 16); an="Fallowcrest Library"; slug="recovering_the_lost_tome" },
    @{ q="The Kobolds' New Ringleader";       hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("80212002", 16); area=[Convert]::ToUInt32("70002945", 16); an="Bonebite Hideout"; slug="kobolds_ringleader" },
    @{ q="The Smuggler's Warehouse";          hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("80213202", 16); area=[Convert]::ToUInt32("70002975", 16); an="Smuggler's Warehouse"; slug="smugglers_warehouse" },
    @{ q="Walk the Butcher's Path";           hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("80214A02", 16); area=[Convert]::ToUInt32("7000298A", 16); an="The Butcher's Path"; slug="butchers_path" },
    @{ q="Stealthy Repossession";             hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("80214202", 16); area=[Convert]::ToUInt32("7000298C", 16); an="Cultists' Shrine"; slug="stealthy_repossession" },
    @{ q="Protect Baudry's Interests";        hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("80212A02", 16); area=[Convert]::ToUInt32("70003DF4", 16); an="Cartamon's Shipping Warehouse"; slug="protect_baudrys_interests" },
    @{ q="Stop Hazadill's Shipment";          hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("80213E02", 16); area=[Convert]::ToUInt32("70002966", 16); an="Hazadill's Shipping Warehouse"; slug="stop_hazadills_shipment" },
    @{ q="Retrieve the Stolen Goods";         hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("80213E02", 16); area=[Convert]::ToUInt32("70002966", 16); an="Hazadill's Shipping Warehouse"; slug="retrieve_the_stolen_goods" },
    @{ q="Arachnophobia";                     hub="Harbor";  lvl=2; blk=[Convert]::ToUInt32("8021FB08", 16); area=[Convert]::ToUInt32("70005864", 16); an="Jorn Family Crypt"; slug="arachnophobia" },
    @{ q="Home Sweet Sewer";                  hub="Harbor";  lvl=3; blk=[Convert]::ToUInt32("8021F908", 16); area=[Convert]::ToUInt32("70005865", 16); an="Scrag's Sewer"; slug="home_sweet_sewer" },
    @{ q="Housekeeping";                      hub="Harbor";  lvl=3; blk=[Convert]::ToUInt32("8021A204", 16); area=[Convert]::ToUInt32("700337E5", 16); an="The Hut from Beyond"; slug="housekeeping" },
    @{ q="Sleeping with the Fishes";          hub="Harbor";  lvl=3; blk=[Convert]::ToUInt32("8021E002", 16); area=[Convert]::ToUInt32("7003C738", 16); an="Stormreach Fish Market"; slug="sleeping_with_the_fishes" },
    @{ q="The Kobolds' Den: Clan Gnashtooth"; hub="Harbor";  lvl=3; blk=[Convert]::ToUInt32("80214002", 16); area=[Convert]::ToUInt32("70002947", 16); an="Clan Gnashtooth Lair"; slug="clan_gnashtooth" },
    @{ q="The Kobold's Den: Rescuing Arlos";  hub="Harbor";  lvl=3; blk=[Convert]::ToUInt32("80214402", 16); area=[Convert]::ToUInt32("70002948", 16); an="Clan Gnashtooth Prison"; slug="rescuing_arlos" },
    @{ q="An Explosive Situation";            hub="Harbor";  lvl=4; blk=[Convert]::ToUInt32("8021FD08", 16); area=[Convert]::ToUInt32("70005863", 16); an="Sharpwood's Warehouse"; slug="an_explosive_situation" },
    @{ q="Venn's Trail: Clan Tunnelworm";     hub="Harbor";  lvl=4; blk=[Convert]::ToUInt32("80214602", 16); area=[Convert]::ToUInt32("70002949", 16); an="Clan Tunnelworm Lair"; slug="clan_tunnelworm" },
    @{ q="Venn's Trail: Venn's Fate";         hub="Harbor";  lvl=4; blk=[Convert]::ToUInt32("80214802", 16); area=[Convert]::ToUInt32("7000294A", 16); an="Clan Tunnelworm Prison"; slug="venns_fate" },
    @{ q="Dread Sea Scrolls";                 hub="Harbor";  lvl=6; blk=[Convert]::ToUInt32("8021C704", 16); area=[Convert]::ToUInt32("70030EA1", 16); an="Northshore Wharves"; slug="dread_sea_scrolls" }
)

if ($OnlySlug) {
    $allSpecs = @($allSpecs | Where-Object { $_.slug -eq $OnlySlug })
} elseif ($TestOnly) {
    $allSpecs = $allSpecs | Where-Object { $_.q -in @("Heyton's Rest", "The Collaborator", "Information is Key", "The Smuggler's Warehouse", "Durk's Got A Secret") }
}

$specObjs = foreach ($s in $allSpecs) {
    New-Object DdoFullShaderRenderer+QuestRenderSpec -Property @{
        QuestName = $s.q; Slug = $s.slug; ParentHub = $s.hub; AreaName = $s.an; Level = $s.lvl;
        BlockDid = $s.blk; AreaDid = $s.area; OutJpgPath = (Join-Path $imgOutDir ($s.slug + ".jpg"))
    }
}

Write-Host ("=== Rendering {0} Korthos & Harbor Hi-Res 3D Textured Quest Interior Maps ===" -f $specObjs.Count)
$baked = [DdoFullShaderRenderer]::BakeAllQuests($DdoDir, [DdoFullShaderRenderer+QuestRenderSpec[]]$specObjs)
Write-Host ("Completed {0} Hi-Res 3D quest maps!" -f $baked.Count)

if ($TestOnly) { return }

# Merge into existing JavaScript/quest_Interior_Data.js (preserving Marketplace/House Deneith/Jorasco/Kundarak & The Pit!)
$qiPath = Join-Path $repoRoot "JavaScript\quest_Interior_Data.js"
$qiRaw  = [IO.File]::ReadAllText($qiPath, [Text.Encoding]::UTF8)
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 67108864
$jStart = $qiRaw.IndexOf('{')
$jEnd   = $qiRaw.LastIndexOf('}')
$existing = $ser.DeserializeObject($qiRaw.Substring($jStart, $jEnd - $jStart + 1))

# Load JSON_Table.js rows for optionals + collectables metadata
$jtRaw = [IO.File]::ReadAllText((Join-Path $repoRoot "JavaScript\JSON_Table.js"), [Text.Encoding]::UTF8)
$bS = $jtRaw.IndexOf('let table_Body_Array = ') + 23
$bE = $jtRaw.LastIndexOf('];')
$jtRows = $ser.DeserializeObject($jtRaw.Substring($bS, $bE - $bS + 1))
$rowByName = @{}
foreach ($r in $jtRows) {
    if ($r["adventure_Tier"] -eq "Heroic" -and $r["adventure_Name"]) {
        $rowByName[[string]$r["adventure_Name"]] = $r
    }
}

foreach ($qr in $baked) {
    # Build quest_Optionals directly from JSON_Table row
    $qOpts = New-Object System.Collections.ArrayList
    $row = $rowByName[$qr.QuestName]
    if (-not $row -and $qr.QuestName -eq "The Kobolds' New Ringleader") { $row = $rowByName["The Kobold's New Ringleader"] }
    if (-not $row -and $qr.QuestName -eq "The Kobold's Den: Rescuing Arlos") { $row = $rowByName["The Kobolds' Den: Rescuing Arlos"] }
    if ($row -and $row["optional_Objectives"]) {
        $baseXp = [Math]::Max(1, [int]$row["base_Experience"])
        $oi = 0
        foreach ($oo in $row["optional_Objectives"]) {
            $title = [string]$oo["title"]
            if (-not $title) { continue }
            $xp = [int]$oo["experience"]
            $xpPct = if ($oo["value"] -and [double]$oo["value"] -gt 0) { [int][Math]::Round([double]$oo["value"] * 100) } else { [int][Math]::Round(($xp / $baseXp) * 100) }
            $isMulti = ($title -match '\b(?:slay|kill|defeat|destroy|smash|break|clear|free|rescue|collect|find)\s+\d+|\bnest of|\ball\b')
            $common = ($xpPct -ge 15) -or ($oo["included"] -eq $true)
            $matchedNodeIds = @()
            foreach ($nd in $qr.Nodes) {
                if ($nd.Type -eq "optional" -and $nd.OptMatch -and $title.ToLowerInvariant().Contains($nd.OptMatch.ToLowerInvariant())) {
                    $matchedNodeIds += $nd.Id
                }
            }
            $optObj = [ordered]@{
                id = "qopt_$oi"
                title = $title
                xp = $xp
                xp_Pct = $xpPct
                multi_Kill = [bool]($isMulti -and $matchedNodeIds.Count -eq 0)
                node_Id = $(if ($matchedNodeIds.Count -eq 1) { $matchedNodeIds[0] } else { "" })
                common_Along_Path = [bool]$common
                est_Sec = $(if ($isMulti) { 24 } else { 14 })
                note = $(if ($matchedNodeIds.Count -gt 0) { "Pinned directly on map (+$xpPct% base XP) - toggle here or click the pin to override routing." } elseif ($isMulti) { "Multi-kill optional (+$xpPct% base XP) - override on map overlay to force include/skip." } else { "Quest optional (+$xpPct% base XP) - toggle completion or ransack threshold on overlay." })
            }
            if ($matchedNodeIds.Count -gt 1) { $optObj["node_Ids"] = @($matchedNodeIds) }
            [void]$qOpts.Add($optObj)
            $oi++
        }
    }

    # Build clean cell, node & teleport link arrays
    $cellsArr = foreach ($c in $qr.Cells) {
        $co = [ordered]@{ id = $c.Id; u = $c.U; v = $c.V; x = $c.X; y = $c.Y; z = $c.Z; nbrs = @($c.Nbrs) }
        if ($c.Water) { $co["water"] = $true }
        if ($c.Lava) { $co["lava"] = $true }
        if ($c.Ladder) { $co["ladder"] = $true }
        $co
    }
    $nodesArr = foreach ($n in $qr.Nodes) {
        $no = [ordered]@{ id = $n.Id; type = $n.Type; label = $n.Label; cell = $n.CellId; u = $n.U; v = $n.V; z = $n.Z; detail = $n.Note }
        if ($n.DoorKind) { $no["door_Kind"] = $n.DoorKind }
        if ($n.PortalKind) { $no["portal_Kind"] = $n.PortalKind }
        if ($n.RoomId) { $no["room_Id"] = $n.RoomId }
        if ($n.Order -gt 0) { $no["order"] = $n.Order }
        if ($n.CombatSec -gt 0) { $no["combat_Sec"] = $n.CombatSec }
        if ($n.InteractSec -ge 0) { $no["interact_Sec"] = $n.InteractSec }
        if ($n.OptMatch) { $no["opt_Match"] = $n.OptMatch }
        if ($n.OptPct -gt 0) { $no["opt_Pct"] = $n.OptPct }
        if ($n.OptShare -gt 0 -and $n.OptShare -lt 0.999) { $no["opt_Share"] = $n.OptShare }
        if ($n.ChestShare -gt 0) { $no["chest_Share"] = $n.ChestShare }
        if ($n.Requires -and $n.Requires.Count -gt 0) { $no["requires"] = @($n.Requires) }
        if ($n.Unlocks -and $n.Unlocks.Count -gt 0) { $no["unlocks"] = @($n.Unlocks) }
        if ($n.EdgeBlock -and $n.EdgeBlock.Length -eq 2) { $no["edge_Block"] = @($n.EdgeBlock) }
        $no
    }
    $tpLinksArr = foreach ($tp in $qr.TeleportLinks) {
        $to = [ordered]@{
            id = $tp.Id; from_Cell = $tp.FromCell; to_Cell = $tp.ToCell;
            from_U = $tp.FromU; from_V = $tp.FromV; to_U = $tp.ToU; to_V = $tp.ToV;
            label = $tp.Label; short_Tag = $tp.ShortTag; color = $tp.Color; kind = $tp.Kind;
            cost_Sec = $tp.CostSec; curve_Offset = $tp.CurveOffset; one_Way = [bool]$tp.OneWay
        }
        if ($tp.GateDoorId) { $to["gate_Door_Id"] = $tp.GateDoorId }
        $to
    }
    $floorsArr = foreach ($f in $qr.Floors) {
        [ordered]@{ id = $f.Item1; label = $f.Item2; z_Min = $f.Item3; z_Max = $f.Item4 }
    }

    # Upgrade image + cells + full .dat geometry cleanly for all 34 Korthos/Harbor quests!
    $entry = [ordered]@{
        id = $qr.Slug
        quest_Name = $qr.QuestName
        area_Name = $qr.AreaName
        parent_Hub = $qr.ParentHub
        level = $qr.Level
        curated = ($qr.QuestName -in @("Housekeeping", "Information is Key", "The Kobolds' Den: Clan Gnashtooth", "Heyton's Rest", "The Smuggler's Warehouse", "Misery's Peak"))
        hires_3d = $true
        block_Did = $qr.BlockDidHex
        image = $qr.ImagePath
        width = $qr.Width
        height = $qr.Height
        scale = $qr.Scale
        z_Min = $qr.ZMin
        z_Max = $qr.ZMax
        floors = @($floorsArr)
        dat_Stats = [ordered]@{
            cells = $qr.Cells.Count
            static_Doors = $qr.StaticDoors
            secret_Doors = $qr.SecretDoors
            ladders = $qr.Ladders
            water_Volumes = $qr.WaterVolumes
            script_Links = $qr.ScriptLinks
            traps = $qr.Traps
            shrines = $qr.Shrines
            chest_Hints = $qr.ChestHints
        }
        cells = @($cellsArr)
        nodes = @($nodesArr)
        quest_Optionals = @($qOpts)
    }
    if ($tpLinksArr -and @($tpLinksArr).Count -gt 0) {
        $entry["teleport_Links"] = @($tpLinksArr)
        $entry["multi_Chamber_Mode"] = "hub_spoke"
    }

    # Remove old spelling duplicate if any
    if ($qr.QuestName -eq "The Kobolds' New Ringleader" -and $existing.ContainsKey("The Kobold's New Ringleader")) { $existing.Remove("The Kobold's New Ringleader") }
    if ($qr.QuestName -eq "The Kobold's Den: Rescuing Arlos" -and $existing.ContainsKey("The Kobolds' Den: Rescuing Arlos")) { $existing.Remove("The Kobolds' Den: Rescuing Arlos") }
    $existing[$qr.QuestName] = $entry
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$header = "/* Auto-generated by Scripts/build_quest_interior_maps.ps1 + Scripts/build_korthos_harbor_hires_quests.ps1: $($existing.Count) 3D .dat Multi-Floor Quest Interiors (Korthos & Harbor upgraded to Hi-Res 3D Ceiling-Culled Textured Floorplans!) */`r`n"
$outText = $header + "const DDO_QUEST_INTERIOR_DATA = " + $ser.Serialize($existing) + ";`r`n"
[IO.File]::WriteAllText($qiPath, $outText, $utf8NoBom)
Write-Host ("Updated {0} with {1} total quest interiors ({2:N1} KB)!" -f $qiPath, $existing.Count, ((Get-Item $qiPath).Length / 1KB))
