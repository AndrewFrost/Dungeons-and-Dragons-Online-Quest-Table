# Extracts pin-free native 0x41 outdoor maps (tightly cropped & resized into Images/Maps/t2_<slug>.jpg),
# official 3D outdoor pins (0x0E000006/0x0E010000/0x0E010001 across Regions 1-4), and 3D terrain slope/elevation
# NavGrids (client_cell_1..4.dat) for 21 Tier 2 Public Hubs & Major Quest-Routing Wilderness Areas into
# JavaScript/tier2_Hub_Wild_Data.js.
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
        if (Test-Path (Join-Path $cand "client_surface.dat")) { $DdoDir = $cand; break }
    }
}
if (-not $DdoDir -or -not (Test-Path (Join-Path $DdoDir "client_surface.dat"))) {
    throw "Could not find DDO installation. Pass -DdoDir '<path>'."
}

$root = Split-Path -Parent $PSScriptRoot
$imgOutDir = Join-Path $root "Images\Maps"
$outJsPath = Join-Path $root "JavaScript\tier2_Hub_Wild_Data.js"
New-Item -ItemType Directory -Force -Path $imgOutDir | Out-Null

# Load canonical quest names from JSON_Table.js so official .dat door pins auto-match exact table quest names!
$jtRaw = [IO.File]::ReadAllText((Join-Path $root "JavaScript\JSON_Table.js"), [Text.Encoding]::UTF8)
$jtRows = ($jtRaw.Substring($jtRaw.IndexOf('let table_Body_Array = ') + 23).Trim().TrimEnd(';')) | ConvertFrom-Json
$questNameSet = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
$questNormMap = @{}
foreach ($r in $jtRows) {
    if ($r.adventure_Name -and $r.adventure_Type -notin @('Adventure Area','Non-Adventure')) {
        $qn = [string]$r.adventure_Name
        [void]$questNameSet.Add($qn)
        $nk = (($qn -replace '^The\s+', '') -replace "['\u2019]", '' -replace '[^A-Za-z0-9]+', ' ').Trim().ToLowerInvariant()
        if ($nk -and -not $questNormMap.ContainsKey($nk)) { $questNormMap[$nk] = $qn }
    }
}

$bakeSrc = [IO.File]::ReadAllText((Join-Path $root "Scripts\bake_3d_hub_navgrids.ps1"))
$i0 = $bakeSrc.IndexOf("using System;")
$i1 = $bakeSrc.IndexOf("public class Hub3DSpec")
$datCore = $bakeSrc.Substring($i0, $i1 - $i0)

$cs = "using System.Linq;`nusing System.Web.Script.Serialization;`n" + $datCore + @'

public class Tier2ZoneSpec {
    public string Key, Label, Slug, ZoneType, ParentHub;
    public int Region, Bx, By, Ox, Oy;
    public double Scale;
    public uint MapDid;
    public bool MountsAllowed = true;
}

public class Tier2BakedResult {
    public string Key, Label, Slug, ZoneType, ParentHub, ImageRel;
    public int Width, Height, CellSize, Cols, Rows;
    public double Ax, BxC, Ay, ByC, ZBase, ZStep, MinZ, MaxZ;
    public bool MountsAllowed;
    public List<string> GridRows = new List<string>();
    public List<string> ZRows = new List<string>();
    public List<MapPin3D> Pins = new List<MapPin3D>();
}

public class Tier2Baker {
    static readonly string Z_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    static char EncodeZ(double z, double zBase, double zStep) {
        int idx = (int)Math.Round((z - zBase) / zStep);
        if (idx < 0) idx = 0; if (idx >= 64) idx = 63;
        return Z_ALPHA[idx];
    }
    static string Clean(string nm) {
        return nm == null ? "" : nm.Replace("[n]","").Replace("[mn]","").Replace("[fn]","").Replace("[nf]","")
            .Replace("[vnf]","").Replace("[En]","").Replace("[e]","").Replace("\\q","\"").Trim();
    }
    static ImageCodecInfo GetJpegCodec() {
        foreach (var c in ImageCodecInfo.GetImageDecoders())
            if (c.FormatID == ImageFormat.Jpeg.Guid) return c;
        return null;
    }
    static Bitmap DecodeMap41(byte[] d) {
        if (d == null || d.Length < 32) return null;
        int len = BitConverter.ToInt32(d, 20);
        if (len <= 0 || 24 + len > d.Length) len = d.Length - 24;
        using (var ms = new MemoryStream(d, 24, len))
        using (var tmp = new Bitmap(ms)) return new Bitmap(tmp);
    }

    public static List<Tier2BakedResult> BakeAll(string ddoDir, Tier2ZoneSpec[] specs, string imgOutDir) {
        var gen  = TurbineDat3D.Open(Path.Combine(ddoDir, "client_general.dat"));
        var loc  = TurbineDat3D.Open(Path.Combine(ddoDir, "client_local_English.dat"));
        var surf = TurbineDat3D.Open(Path.Combine(ddoDir, "client_surface.dat"));
        var cellByReg = new Dictionary<int, TurbineDat3D>();
        var cellFsByReg = new Dictionary<int, FileStream>();
        for (int r = 1; r <= 4; r++) {
            string p = Path.Combine(ddoDir, "client_cell_" + r + ".dat");
            if (File.Exists(p)) {
                cellByReg[r] = TurbineDat3D.Open(p);
                cellFsByReg[r] = File.Open(p, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            }
        }

        var results = new List<Tier2BakedResult>();
        try {
        using (var gFs = File.Open(gen.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var eFs = File.Open(loc.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var sFs = File.Open(surf.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {

            // 1. Load ALL outdoor 0x0E000006/0x0E010000/0x0E010001 pins (Regions 1-4)
            var strCache = new Dictionary<uint, Dictionary<uint, string>>();
            var allPins = new List<MapPin3D>();
            var seen = new HashSet<string>();
            foreach (uint pinDid in new uint[] { 0x0E000006u, 0x0E010000u, 0x0E010001u }) {
                var b06 = gen.ReadDid(gFs, pinDid);
                if (b06 == null || b06.Length < 100) continue;
                for (int i = 64; i <= b06.Length - 28; i++) {
                    if (b06[i+3] == 0x25 && b06[i+2] <= 0x05) {
                        uint td = BitConverter.ToUInt32(b06, i);
                        if (!loc.ByDid.ContainsKey(td)) continue;
                        int pHit = -1;
                        for (int off = -3; off <= 3; off++) {
                            int p = i - 0x3B + off;
                            if (p >= 0 && p + 18 < b06.Length && ((b06[p] == 0xFB) || (b06[p] == 0xBB && b06[p+4]==0 && b06[p+5]==0)) && b06[p+1] >= 1 && b06[p+1] <= 4) { pHit = p; break; }
                        }
                        if (pHit < 0) {
                            for (int off = -1; off <= 1; off++) {
                                int p = i - 0x2B + off;
                                if (p >= 0 && p + 18 < b06.Length && (b06[p] == 0xDB || b06[p] == 0x9B) && b06[p+1] >= 1 && b06[p+1] <= 4 && b06[p+4]==0 && b06[p+5]==0) {
                                    float tfx = BitConverter.ToSingle(b06, p+6), tfy = BitConverter.ToSingle(b06, p+10), tfz = BitConverter.ToSingle(b06, p+14);
                                    if (!float.IsNaN(tfx) && tfx >= -10 && tfx <= 170 && tfy >= -10 && tfy <= 170 && tfz >= -100 && tfz <= 900) { pHit = p; break; }
                                }
                            }
                        }
                        if (pHit < 0) continue;
                        int reg = b06[pHit+1], bx = b06[pHit+2], by = b06[pHit+3];
                        float fx = BitConverter.ToSingle(b06, pHit+6), fy = BitConverter.ToSingle(b06, pHit+10), fz = BitConverter.ToSingle(b06, pHit+14);
                        uint ntype = BitConverter.ToUInt32(b06, i+15), tok = BitConverter.ToUInt32(b06, i-4);
                        Dictionary<uint, string> tbl;
                        if (!strCache.TryGetValue(td, out tbl)) {
                            tbl = new Dictionary<uint, string>();
                            var tb = loc.ReadDid(eFs, td);
                            if (tb != null) for (int p = 8; p <= tb.Length - 14; p++) {
                                if (BitConverter.ToUInt32(tb, p+4)==0 && BitConverter.ToUInt32(tb, p+8)>=1 && BitConverter.ToUInt32(tb, p+8)<=4) {
                                    int q = p+12; int cl = tb[q++]; if ((cl & 0x80)!=0 && q<tb.Length) cl = ((cl & 0x7F)<<8)|tb[q++];
                                    if (cl >= 2 && cl <= 140 && q + cl*2 <= tb.Length) {
                                        var cs = new StringBuilder(cl); bool ok = true;
                                        for (int k=0;k<cl;k++) { ushort ch = BitConverter.ToUInt16(tb, q+k*2); if (ch<9||ch>0x2600){ok=false;break;} cs.Append((char)ch); }
                                        if (ok) { uint t = BitConverter.ToUInt32(tb, p); if (!tbl.ContainsKey(t)) tbl[t] = cs.ToString(); p = q + cl*2 - 1; }
                                    }
                                }
                            }
                            strCache[td] = tbl;
                        }
                        string nm; if (!tbl.TryGetValue(tok, out nm)) { i += 16; continue; }
                        string cn = Clean(nm);
                        double pmx = bx*160.0 + fx, pmy = by*160.0 + fy;
                        string dk = reg + "|" + ntype + "|" + (int)Math.Round(pmx) + "|" + (int)Math.Round(pmy) + "|" + cn;
                        if (seen.Add(dk)) {
                            allPins.Add(new MapPin3D { Region=reg, Bx=bx, By=by, Mx=pmx, My=pmy, Mz=fz, NoteType=ntype, Name=cn });
                        }
                        i += 16;
                    }
                }
            }

            // 2. Bake each Tier 2 Hub / Wilderness Area
            var codec = GetJpegCodec();
            foreach (var sp in specs) {
                var imgB = surf.ReadDid(sFs, sp.MapDid);
                if (imgB == null) continue;
                using (var srcBmp = DecodeMap41(imgB)) {
                    if (srcBmp == null) continue;
                    int iw = srcBmp.Width, ih = srcBmp.Height;

                    // Project pins onto full native image
                    var zonePins = new List<MapPin3D>();
                    foreach (var p in allPins) {
                        if (p.Region != sp.Region) continue;
                        double px = sp.Ox + (p.Mx - sp.Bx * 160.0) * sp.Scale;
                        double py = sp.Oy - (p.My - sp.By * 160.0) * sp.Scale;
                        if (px >= 12 && px <= iw - 12 && py >= 12 && py <= ih - 12) {
                            zonePins.Add(new MapPin3D {
                                Region=p.Region, Bx=p.Bx, By=p.By, Mx=p.Mx, My=p.My, Mz=p.Mz,
                                NoteType=p.NoteType, Name=p.Name, U=px, V=py, DispU=px, DispV=py
                            });
                        }
                    }

                    // Crop tightly if image is huge (e.g. >1200px) around pins + 18% margin, else keep full map
                    int cx = 0, cy = 0, cw = iw, ch = ih;
                    if (zonePins.Count >= 4 && Math.Max(iw, ih) > 1250) {
                        double minU = zonePins.Min(p => p.U), maxU = zonePins.Max(p => p.U);
                        double minV = zonePins.Min(p => p.V), maxV = zonePins.Max(p => p.V);
                        double padX = Math.Max(220, (maxU - minU) * 0.16);
                        double padY = Math.Max(220, (maxV - minV) * 0.16);
                        cx = Math.Max(0, (int)Math.Floor(minU - padX));
                        cy = Math.Max(0, (int)Math.Floor(minV - padY));
                        int x2 = Math.Min(iw, (int)Math.Ceiling(maxU + padX));
                        int y2 = Math.Min(ih, (int)Math.Ceiling(maxV + padY));
                        if (x2 - cx >= 400 && y2 - cy >= 400) { cw = x2 - cx; ch = y2 - cy; }
                    }

                    // Resize cleanly to <= 960px max dimension for instant crisp browser loading
                    double zoom = 1.0;
                    int maxD = Math.Max(cw, ch);
                    if (maxD > 960) zoom = 960.0 / maxD;
                    else if (maxD < 640) zoom = 760.0 / maxD;
                    int outW = Math.Max(240, (int)Math.Round(cw * zoom));
                    int outH = Math.Max(240, (int)Math.Round(ch * zoom));

                    string outJpg = Path.Combine(imgOutDir, "t2_" + sp.Slug + ".jpg");
                    using (var outBmp = new Bitmap(outW, outH, PixelFormat.Format24bppRgb))
                    using (var g = Graphics.FromImage(outBmp)) {
                        g.Clear(Color.FromArgb(15, 23, 42));
                        g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                        g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;
                        g.DrawImage(srcBmp, new Rectangle(0, 0, outW, outH), new Rectangle(cx, cy, cw, ch), GraphicsUnit.Pixel);
                        var ep = new EncoderParameters(1);
                        ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 84L);
                        outBmp.Save(outJpg, codec, ep);
                    }

                    // Compute exact cropped+scaled world<->pixel calibration:
                    // u = (px - cx)*zoom = (ox - cx)*zoom + (mx - bx*160)*(scale*zoom)
                    // => mx = bx*160 + (u - (ox - cx)*zoom) / (scale*zoom) = ax*u + bxC
                    double effScale = sp.Scale * zoom;
                    double ax = 1.0 / effScale;
                    double bxC = sp.Bx * 160.0 - ((sp.Ox - cx) * zoom) / effScale;
                    double ay = -1.0 / effScale;
                    double byC = sp.By * 160.0 + ((sp.Oy - cy) * zoom) / effScale;

                    foreach (var p in zonePins) {
                        p.U = Math.Round((p.U - cx) * zoom, 1);
                        p.V = Math.Round((p.V - cy) * zoom, 1);
                        p.DispU = p.U; p.DispV = p.V;
                    }

                    // 3. Build real 3D Terrain Slope & Elevation NavGrid (~120x100 cells) from client_cell_R.dat!
                    int csPx = Math.Max(6, (int)Math.Ceiling(Math.Max(outW, outH) / 112.0));
                    int cols = (int)Math.Ceiling(outW / (double)csPx);
                    int rows = (int)Math.Ceiling(outH / (double)csPx);
                    char[,] grid = new char[rows, cols];
                    double[,] zG = new double[rows, cols];
                    var hmCache = new Dictionary<uint, byte[]>();
                    TurbineDat3D cDat = cellByReg.ContainsKey(sp.Region) ? cellByReg[sp.Region] : null;
                    FileStream cFs = cellFsByReg.ContainsKey(sp.Region) ? cellFsByReg[sp.Region] : null;
                    uint terrBase = 0x80000000u | ((uint)sp.Region << 16);

                    Func<double, double, double> sampleZ = (mx, my) => {
                        if (cDat == null || cFs == null) return 150.0;
                        int lbX = (int)Math.Floor(mx / 160.0), lbY = (int)Math.Floor(my / 160.0);
                        if (lbX < 0 || lbX > 255 || lbY < 0 || lbY > 255) return -9999.0;
                        uint td = terrBase | ((uint)lbX << 8) | (uint)lbY;
                        byte[] b00;
                        if (!hmCache.TryGetValue(td, out b00)) {
                            b00 = cDat.ReadDid(cFs, td);
                            hmCache[td] = b00;
                        }
                        if (b00 == null || b00.Length < 0x10 + 33*33*2) return -9999.0;
                        double lx = Math.Max(0, Math.Min(31.999, (mx - lbX*160.0) / 5.0));
                        double ly = Math.Max(0, Math.Min(31.999, (my - lbY*160.0) / 5.0));
                        int ix = (int)lx, iy = (int)ly;
                        double fx = lx - ix, fy = ly - iy;
                        double z00 = BitConverter.ToUInt16(b00, 0x10 + (ix*33 + iy)*2) / 32.7675;
                        double z10 = BitConverter.ToUInt16(b00, 0x10 + ((ix+1)*33 + iy)*2) / 32.7675;
                        double z01 = BitConverter.ToUInt16(b00, 0x10 + (ix*33 + (iy+1))*2) / 32.7675;
                        double z11 = BitConverter.ToUInt16(b00, 0x10 + ((ix+1)*33 + (iy+1))*2) / 32.7675;
                        return z00*(1-fx)*(1-fy) + z10*fx*(1-fy) + z01*(1-fx)*fy + z11*fx*fy;
                    };

                    double minZ = 1e9, maxZ = -1e9;
                    for (int gy = 0; gy < rows; gy++) {
                        double vv = (gy + 0.5) * csPx;
                        double my = ay * vv + byC;
                        for (int gx = 0; gx < cols; gx++) {
                            double uu = (gx + 0.5) * csPx;
                            double mx = ax * uu + bxC;
                            double z = sampleZ(mx, my);
                            zG[gy, gx] = z;
                            if (z < -500 || z < 1.0) { grid[gy, gx] = '.'; continue; }
                            double zx = sampleZ(mx + 5.0, my), zy = sampleZ(mx, my + 5.0);
                            double slope = (zx > -500 && zy > -500) ? Math.Sqrt((zx-z)*(zx-z) + (zy-z)*(zy-z)) / 5.0 : 0.0;
                            if (slope > 1.25) grid[gy, gx] = '.';
                            else if (slope > 0.60) grid[gy, gx] = 'r';
                            else grid[gy, gx] = 'o';
                            if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
                        }
                    }
                    if (minZ > 1e8) { minZ = 100; maxZ = 150; }
                    // Ensure all zone pins sit on walkable cells & remain connected!
                    foreach (var p in zonePins) {
                        int px = Math.Max(0, Math.Min(cols - 1, (int)(p.U / csPx)));
                        int py = Math.Max(0, Math.Min(rows - 1, (int)(p.V / csPx)));
                        for (int dy = -1; dy <= 1; dy++)
                            for (int dx = -1; dx <= 1; dx++) {
                                int nx = px + dx, ny = py + dy;
                                if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && grid[ny, nx] == '.') {
                                    grid[ny, nx] = 'o';
                                    if (zG[ny, nx] < -500) zG[ny, nx] = p.Mz;
                                }
                            }
                    }

                    double zBase = Math.Floor(minZ);
                    double zSpan = Math.Max(1.0, maxZ - zBase);
                    double zStep = Math.Max(0.5, Math.Ceiling((zSpan / 62.0) * 4.0) / 4.0);

                    var res = new Tier2BakedResult {
                        Key=sp.Key, Label=sp.Label, Slug=sp.Slug, ZoneType=sp.ZoneType, ParentHub=sp.ParentHub,
                        ImageRel="Images/Maps/t2_" + sp.Slug + ".jpg",
                        Width=outW, Height=outH, CellSize=csPx, Cols=cols, Rows=rows,
                        Ax=Math.Round(ax, 5), BxC=Math.Round(bxC, 2), Ay=Math.Round(ay, 5), ByC=Math.Round(byC, 2),
                        ZBase=zBase, ZStep=zStep, MinZ=Math.Round(minZ, 1), MaxZ=Math.Round(maxZ, 1),
                        MountsAllowed=sp.MountsAllowed, Pins=zonePins
                    };
                    for (int gy = 0; gy < rows; gy++) {
                        var rc = new char[cols]; var zc = new char[cols];
                        for (int gx = 0; gx < cols; gx++) {
                            rc[gx] = grid[gy, gx];
                            zc[gx] = (grid[gy, gx] == '.' || zG[gy, gx] < -500) ? '.' : EncodeZ(zG[gy, gx], zBase, zStep);
                        }
                        res.GridRows.Add(new string(rc));
                        res.ZRows.Add(new string(zc));
                    }
                    results.Add(res);
                }
            }
        }
        } finally {
            foreach (var fs in cellFsByReg.Values) fs.Dispose();
        }
        return results;
    }
}
'@

Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Drawing,System.Web.Extensions,System.Core

$specs = @(
    (New-Object Tier2ZoneSpec -Property @{ Key="Korthos Island";         Label="Korthos Island (Wilderness)";    Slug="korthos_island";    ZoneType="Wilderness"; ParentHub="Korthos";            Region=1; Bx=103; By=138; Ox=904;  Oy=888;  Scale=1.5;  MapDid=[uint32]0x41029273 }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Cerulean Hills";         Label="The Cerulean Hills";             Slug="cerulean_hills";    ZoneType="Wilderness"; ParentHub="Harbor";             Region=1; Bx=164; By=175; Ox=600;  Oy=800;  Scale=1.25; MapDid=[uint32]0x4100C93D }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Three-Barrel Cove";      Label="Three-Barrel Cove";              Slug="three_barrel_cove"; ZoneType="Wilderness"; ParentHub="House Deneith";      Region=1; Bx=88;  By=91;  Ox=904;  Oy=888;  Scale=1.5;  MapDid=[uint32]0x4100A072 }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Tangleroot Gorge";       Label="Tangleroot Gorge";               Slug="tangleroot_gorge";  ZoneType="Wilderness"; ParentHub="House Phiarlan";     Region=1; Bx=12;  By=122; Ox=392;  Oy=504;  Scale=1.5;  MapDid=[uint32]0x4100A07A }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Sorrowdusk Isle";        Label="Sorrowdusk Isle";                Slug="sorrowdusk_isle";   ZoneType="Wilderness"; ParentHub="House Deneith";      Region=1; Bx=30;  By=131; Ox=904;  Oy=888;  Scale=1.5;  MapDid=[uint32]0x41009EA6 }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Ataraxia's Haven";       Label="Ataraxia's Haven";               Slug="ataraxias_haven";   ZoneType="Wilderness"; ParentHub="Marketplace";        Region=1; Bx=116; By=71;  Ox=904;  Oy=888;  Scale=1.5;  MapDid=[uint32]0x4100D36E }),
    (New-Object Tier2ZoneSpec -Property @{ Key="The Necropolis";         Label="The Necropolis";                 Slug="necropolis";        ZoneType="Hub";        ParentHub="House Jorasco";      Region=1; Bx=145; By=251; Ox=904;  Oy=888;  Scale=1.5;  MapDid=[uint32]0x4100A2D6 }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Orchard of the Macabre"; Label="Orchard of the Macabre";         Slug="orchard_macabre";   ZoneType="Wilderness"; ParentHub="The Necropolis";     Region=1; Bx=145; By=251; Ox=904;  Oy=888;  Scale=1.5;  MapDid=[uint32]0x4101F1B7 }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Gianthold";              Label="Ruins of Gianthold";             Slug="gianthold";         ZoneType="Wilderness"; ParentHub="Marketplace";        Region=1; Bx=141; By=69;  Ox=800;  Oy=1200; Scale=1.25; MapDid=[uint32]0x4100CB9F }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Zawabi's Refuge";        Label="Zawabi's Refuge";                Slug="zawabis_refuge";    ZoneType="Hub";        ParentHub="Marketplace";        Region=1; Bx=180; By=61;  Ox=392;  Oy=504;  Scale=1.5;  MapDid=[uint32]0x4100BEC7 }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Sands of Menechtarun";   Label="Sands of Menechtarun";           Slug="sands_menechtarun"; ZoneType="Wilderness"; ParentHub="Zawabi's Refuge";    Region=1; Bx=182; By=74;  Ox=904;  Oy=888;  Scale=1.5;  MapDid=[uint32]0x4100B6AB }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Meridia";                Label="Meridia";                        Slug="meridia";           ZoneType="Hub";        ParentHub="The Twelve";         Region=1; Bx=129; By=132; Ox=392;  Oy=504;  Scale=1.5;  MapDid=[uint32]0x4101F849 }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Vale of Twilight";       Label="Vale of Twilight";               Slug="vale_of_twilight";  ZoneType="Wilderness"; ParentHub="Meridia";            Region=1; Bx=126; By=134; Ox=904;  Oy=888;  Scale=1.5;  MapDid=[uint32]0x4101F8E6 }),
    (New-Object Tier2ZoneSpec -Property @{ Key="The Cogs";               Label="The Cogs (Sharn Wilderness)";    Slug="the_cogs";          ZoneType="Wilderness"; ParentHub="Sharn";              Region=1; Bx=189; By=100; Ox=800;  Oy=1000; Scale=1.25; MapDid=[uint32]0x41047CC8 }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Sharn Cliffside Docks";  Label="Sharn Cliffside Docks";          Slug="sharn_docks";       ZoneType="Hub";        ParentHub="Sharn";              Region=1; Bx=193; By=234; Ox=200;  Oy=600;  Scale=1.25; MapDid=[uint32]0x4104B3CC }),
    (New-Object Tier2ZoneSpec -Property @{ Key="King's Forest";          Label="The King's Forest";              Slug="kings_forest";      ZoneType="Wilderness"; ParentHub="Eveningstar";        Region=2; Bx=123; By=125; Ox=1200; Oy=2000; Scale=1.25; MapDid=[uint32]0x41036C5A }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Barovia";                Label="The Land of Barovia (Ravenloft)";Slug="barovia";           ZoneType="Wilderness"; ParentHub="House Jorasco";      Region=2; Bx=75;  By=106; Ox=3200; Oy=2200; Scale=1.25; MapDid=[uint32]0x41045105 }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Keep on the Borderlands";Label="The Borderlands (Wilderness)";   Slug="borderlands";       ZoneType="Wilderness"; ParentHub="Gatekeeper's Grove"; Region=3; Bx=50;  By=206; Ox=800;  Oy=1200; Scale=1.25; MapDid=[uint32]0x4104C5F5 }),
    (New-Object Tier2ZoneSpec -Property @{ Key="The Feywild";            Label="The Feywild";                    Slug="feywild";           ZoneType="Wilderness"; ParentHub="House Phiarlan";     Region=3; Bx=62;  By=210; Ox=1400; Oy=2000; Scale=1.25; MapDid=[uint32]0x410519A7 }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Saltmarsh";              Label="Saltmarsh";                      Slug="saltmarsh";         ZoneType="Wilderness"; ParentHub="Gatekeeper's Grove"; Region=3; Bx=58;  By=181; Ox=1400; Oy=1200; Scale=1.25; MapDid=[uint32]0x41053C06 }),
    (New-Object Tier2ZoneSpec -Property @{ Key="Isle of Dread";          Label="Isle of Dread";                  Slug="isle_of_dread";     ZoneType="Wilderness"; ParentHub="Harbor";             Region=4; Bx=48;  By=76;  Ox=1200; Oy=2200; Scale=1.25; MapDid=[uint32]0x4105578A })
)

$bakedList = [Tier2Baker]::BakeAll($DdoDir, $specs, $imgOutDir)

# Curated map-door label -> canonical JSON_Table quest name aliases for wilderness doors whose interior name differs!
$doorAliasToQuest = @{
    "Heyton Family Crypt"                     = "Heyton's Rest"
    "Village Storehouse"                      = "The Storehouse's Secret"
    "Decrepit Catacombs"                      = "Necromancer's Doom"
    "Underground Complex"                     = "Sacrifices"
    "Cannith Aqueduct"                        = "Stopping the Sahuagin"
    "Abandoned Cannith Manufactury"           = "The Cannith Crystal"
    "Hargrove Family Farm"                    = "The Captives"
    "Bonebite Hideout"                        = "Where There's Smoke..."
    "Rackam's Trial"                          = "Prove Your Worth"
    "Garl's Tomb"                             = "Old Grey Garl"
    "Fire Caves"                              = "The Legend of Two-Toed Tobias"
    "Outer Splinterskull Fortress"            = "Assault on Splinterskull"
    "The Iron Mines"                          = "The Grey Moon's Den: Extermination"
    "Sorrowdusk Temple"                       = "The Cult of the Six"
    "Smuggler's Hollow"                       = "Reclamation"
    "Mineshaft IV"                            = "Sykros' Jewel"
    "The Black Mausoleum"                     = "Litany of the Dead"
    "Aurum Lair"                              = "A Cabal for One"
    "Minotaur Lair"                           = "Madstone Crater"
    "Rakshasa Lair"                           = "The Crucible"
    "Troll Lair"                              = "Trial by Fire"
    "Orc Lair"                                = "Feast or Famine"
    "Hobgoblin Lair"                          = "Maze of Madness"
    "Gianthold Tor"                           = "Gianthold Tor"
    "Madstone Crater"                         = "Madstone Crater"
    "The Crucible"                            = "The Crucible"
    "Tomb of the Wizard-King"                 = "The Chamber of Raiyum"
    "The Burning City"                        = "Chains of Flame"
    "Tomb of the Astrologer"                  = "Purge the Fallen Shrine"
    "Tomb of the Physician"                   = "Maraud the Mines"
    "Firebrand Mines"                         = "Maraud the Mines"
    "Fallen Shrine"                           = "Purge the Fallen Shrine"
    "Court of Lailat"                         = "Against the Demon Queen"
    "Vulkoor Spiral"                          = "An Offering of Blood"
    "Vulkoorim Creche"                        = "Raid the Vulkoorim"
    "Den of Obscurity"                        = "Rainbow in the Dark"
    "Eladrin Stronghold"                      = "Running with the Devils"
    "Crimson Foot Hive"                       = "The Coalescence Chamber"
    "To the Fallen Temple"                    = "Ritual Sacrifice"
    "Twilight Canyon"                         = "Let Sleeping Dust Lie"
    "The Depths - Temple Excavation"          = "Ruinous Schemes"
    "Wraithcallers' Temple"                   = "The Wraithcallers"
    "Alcorin's Forge - Arcsteel Foundry"      = "Smash and Burn"
    "Hazardous Prototype Repository"          = "Roll Call"
    "Boromar Smugglers' Safehouse"            = "Security Detail"
    "Alcorin's Forge - Construct Maintenance" = "Scavenger Hunt"
    "Malfunctioning Lava Forge"               = "The Magma Must Flow"
    "Sewer Access Point"                      = "Thralls of the Fungus Lord"
    "The Haunted House"                       = "The Haunting of Saltmarsh"
    "Marsh Shipwreck"                         = "Down You Go"
    "Lizardfolk Lair"                         = "Danger at Dunwater"
    "Sahuagin Fortress"                       = "The Final Enemy"
    "Thousand Teeth's Lair"                   = "Back to Basics"
    "Crabbers' Cove"                          = "Swim at Your Own Risk"
    "Ruined Tower Basement"                   = "What Sleeps Below"
    "The Treasury"                            = "Treasure Hunt"
    "Gnoll Caves"                             = "Caged Beast"
    "Temple of Evil Chaos"                    = "Total Chaos"
    "Shunned Cavern"                          = "Watch Your Step"
    "Kobold Caves"                            = "Violent Delights"
    "Bugbear Caves"                           = "The Bugbear Bandits"
    "Orc Caves"                               = "Obstructing the Orcs"
    "Hobgoblin Caves"                         = "The Hobgoblin Horde"
    "The Wizard of Wines"                     = "A Raven at the Door"
    "The Abbey of Saint Markovia"             = "Mad Tea Party"
    "Yester Hill"                             = "Wrath of the Earth"
    "The Amber Temple"                        = "Sealed in Amber"
    "Argynvostholt"                           = "Oath of Vengeance"
    "The Ruins of Berez"                      = "Old Baba's Hut"
    "Wachterhaus"                             = "Ravens' Bane"
    "Old Bonegrinder"                         = "Fresh-baked Dreams"
    "Castle Ravenloft"                        = "An Invitation to Dinner"
    "Castle Ravenloft, Servant's Door"        = "The Curse of Strahd"
    "Deep Glen Graveyard"                     = "The Unquiet Graves"
    "Midler Farmhouse"                        = "Impossible Demands"
    "Eveningstar War Hospital"                = "Murder By Night"
    "Dank Cave"                               = "The Riddle"
    "The Eveningstar Well"                    = "Don't Drink the Water"
    "Thorngap"                                = "Thorn and Paw"
    "Uthe Lodge"                              = "Overgrowth"
    "Stonelands Crevasse"                     = "Search and Rescue"
    "Finding Dorris"                          = "Finding Dorris"
}

$jsOut = New-Object System.Text.StringBuilder
[void]$jsOut.AppendLine("/* Auto-generated by Scripts/build_tier2_hub_wild_maps.ps1: 21 Tier 2 Public Hubs & Major Wilderness Areas */")
[void]$jsOut.AppendLine("/* Pin-free native .dat maps, 3D terrain height/slope NavGrids & official 0x0E000006 3D pins (Regions 1-4). */")
[void]$jsOut.AppendLine("(function()")
[void]$jsOut.AppendLine("{")
[void]$jsOut.AppendLine("	if(typeof DDO_HUB_MAP_DATA === ""undefined"") { return; }")

foreach ($res in $bakedList) {
    $quests = New-Object System.Collections.ArrayList
    $portals = New-Object System.Collections.ArrayList
    $pois = New-Object System.Collections.ArrayList
    $seenQ = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    $seenP = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    $seenPoi = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)

    foreach ($p in $res.Pins) {
        $nm = [string]$p.Name
        $t  = [uint32]$p.NoteType
        $u  = [Math]::Round([double]$p.U, 1)
        $v  = [Math]::Round([double]$p.V, 1)
        $oz = [Math]::Round([double]$p.Mz, 1)

        # 1. Quest Entrance doors (0x80) or exact quest-named pins
        $matchedQuest = ""
        if ($doorAliasToQuest.ContainsKey($nm)) { $matchedQuest = $doorAliasToQuest[$nm] }
        elseif ($questNameSet.Contains($nm)) { $matchedQuest = $nm }
        else {
            $nk = (($nm -replace '^The\s+', '') -replace "['\u2019]", '' -replace '[^A-Za-z0-9]+', ' ').Trim().ToLowerInvariant()
            if ($nk -and $questNormMap.ContainsKey($nk)) { $matchedQuest = $questNormMap[$nk] }
        }
        if ($matchedQuest -and ($t -eq 0x80 -or $t -eq 0x4000 -or $t -eq 0x20000 -or $t -eq 0x02000000)) {
            if ($seenQ.Add($matchedQuest)) {
                [void]$quests.Add([ordered]@{ name=$matchedQuest; u=$u; v=$v; disp_U=$u; disp_V=$v; oz=$oz; kind="door" })
                continue
            }
        }

        # 2. Portals (Hub/Wilderness gates, Airships, Teleporters)
        if ($t -eq 0x02000000 -or $t -eq 0x08000000 -or $t -eq 0x10000 -or $t -eq 0x20000 -or $t -eq 0x11000) {
            $pKind = if ($nm -match '(?i)Airship') { "airship" } elseif ($nm -match '(?i)Teleporter|Guide|Teleport') { "teleporter" } elseif ($t -eq 0x08000000 -or $nm -match '(?i)Wilderness|Forest|Hills|Cove|Gorge|Isle|Orchard|Sands|Vale|Cogs|Borderlands|Barovia|Feywild|Saltmarsh|Dread') { "wilderness" } else { "hub" }
            $pKey = if ($pKind -eq "airship") { "__Guild_Airship__" } else { $nm }
            if ($seenP.Add($pKey + "|" + [int]($u/25) + "|" + [int]($v/25))) {
                [void]$portals.Add([ordered]@{ key=$pKey; label=$nm; u=$u; v=$v; oz=$oz; kind=$pKind })
                continue
            }
        }

        # 3. Services / POIs (Taverns, Trainers, Bank, Auction, Patron, Shrines, Shops)
        $cat = $null
        if ($t -eq 0x2000) { $cat = "Tavern" }
        elseif ($t -eq 0x1000 -or $nm -match '(?i)Trainer|Fatespinner') { $cat = "Trainers" }
        elseif ($t -eq 0x04000000) { $cat = "Bank" }
        elseif ($t -eq 0x00200000) { $cat = "Auction" }
        elseif ($t -eq 0x00100000) { $cat = "Patron" }
        elseif ($t -eq 0x00080000) { $cat = "Mailbox" }
        elseif ($t -eq 0x00008000) { $cat = "Crafting" }
        elseif ($t -eq 0x00000800 -or $t -eq 0x00040000) {
            if ($nm -match '(?i)Hardcore Vendor|Bundle Item Vendor|Festival Organizer|Ice Skate|Ned Chilblain') { $cat = "Event / Rewards" }
            elseif ($nm -match '(?i)Clarence Makegood|Griswold Tull|Terrale Alamir|Dinwyn Nutting') { $cat = "Collector" }
            elseif ($nm -match '(?i)Annabelle d''Jorasco|Fingalar d''Phiarlan') { $cat = "Patron" }
            elseif ($nm -match '(?i)Hireling') { $cat = "Hirelings" }
            elseif ($nm -match '(?i)Barkeep') { $cat = "Tavern" }
            else { $cat = "Shops" }
        }
        elseif ($t -eq 0x80) {
            # Unmatched dungeon/cave door still helpful as POI landmark!
            $cat = "Landmark"
        }
        if ($cat -and $seenPoi.Add("$nm|$cat|$([int]($u/18))|$([int]($v/18))")) {
            [void]$pois.Add([ordered]@{ name=$nm; category=$cat; u=$u; v=$v; r=9; detail="$nm ($cat)" })
        }
    }

    # Ensure every zone has a valid default Arrival portal (parent hub gate or central entry)
    $defArr = ""
    foreach ($pr in $portals) {
        if ($pr.key -ieq $res.ParentHub -or $pr.label -match [regex]::Escape($res.ParentHub)) { $defArr = $pr.key; break }
    }
    if (-not $defArr) {
        if ($portals.Count -gt 0) { $defArr = $portals[0].key }
        else {
            $defArr = "__Entry__"
            # Snap synthetic entry portal to the nearest walkable 'o' cell near bottom-center (never onto an impassable '.' cell!)
            $tx = [int](($res.Width * 0.5) / $res.CellSize)
            $ty = [int](($res.Height * 0.82) / $res.CellSize)
            $bestGx = $tx; $bestGy = $ty; $bestD = 1e9
            for ($gy = 0; $gy -lt $res.Rows; $gy++) {
                $rowStr = $res.GridRows[$gy]
                for ($gx = 0; $gx -lt $res.Cols; $gx++) {
                    if ($rowStr[$gx] -eq 'o') {
                        $d = ($gx - $tx)*($gx - $tx) + ($gy - $ty)*($gy - $ty)
                        if ($d -lt $bestD) { $bestD = $d; $bestGx = $gx; $bestGy = $gy }
                    }
                }
            }
            $eu = [Math]::Round(($bestGx + 0.5) * $res.CellSize, 1)
            $ev = [Math]::Round(($bestGy + 0.5) * $res.CellSize, 1)
            [void]$portals.Add([ordered]@{ key="__Entry__"; label=("Entry from " + $res.ParentHub); u=$eu; v=$ev; oz=$res.MinZ; kind="hub" })
        }
    }

    $hubObj = [ordered]@{
        key = $res.Key
        label = $res.Label
        zone_Type = $res.ZoneType
        parent_Hub = $res.ParentHub
        image = $res.ImageRel
        ortho_Image = $res.ImageRel
        width = $res.Width
        height = $res.Height
        meters_Per_Px = [Math]::Round([Math]::Abs($res.Ax), 4)
        mounts_Allowed = $res.MountsAllowed
        default_Arrival = $defArr
        z_Range_Label = ("{0:0}m .. {1:0}m" -f $res.MinZ, $res.MaxZ)
        attribution = "Pin-free native .dat map + 3D terrain NavGrid & official pins (Tier 2)"
        calibration = [ordered]@{ ax=$res.Ax; bx=$res.BxC; ay=$res.Ay; by=$res.ByC }
        navGrid = [ordered]@{
            cellSize = $res.CellSize; cols = $res.Cols; rows = $res.Rows;
            zBase = $res.ZBase; zStep = $res.ZStep; is3D = $true;
            grid = @($res.GridRows); zGrid = @($res.ZRows)
        }
        portals = @($portals)
        pois = @($pois)
        quests = @($quests)
    }

    $hJson = ($hubObj | ConvertTo-Json -Depth 10 -Compress)
    $escK = $res.Key.Replace("\", "\\").Replace("""", "\""")
    [void]$jsOut.AppendLine("	if(!DDO_HUB_MAP_DATA[""" + $escK + """]) { DDO_HUB_MAP_DATA[""" + $escK + """] = " + $hJson + "; }")
    Write-Host ("  - {0,-24} ({1,-10}): {2,3}x{3,-3} | {4,2} quests | {5,2} portals | {6,3} POIs | z={7}..{8}m" -f $res.Key, $res.ZoneType, $res.Width, $res.Height, $quests.Count, $portals.Count, $pois.Count, $res.MinZ, $res.MaxZ)
}

[void]$jsOut.AppendLine("})();")
[IO.File]::WriteAllText($outJsPath, $jsOut.ToString(), (New-Object System.Text.UTF8Encoding($false)))
$kb = [Math]::Round((Get-Item $outJsPath).Length / 1024.0, 1)
Write-Host ("Generated JavaScript\tier2_Hub_Wild_Data.js ({0} KB) across {1} Tier 2 Hubs & Wilderness Areas." -f $kb, $bakedList.Count)
