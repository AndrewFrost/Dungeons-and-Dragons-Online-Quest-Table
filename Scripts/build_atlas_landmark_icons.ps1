# Builds all 66 circular 96x96 World Atlas hub landmark sprites into Images/AtlasLandmarks/
# from official DDO Teleport destination medallions, Adventure Pack / Expansion emblems,
# iconic area assets, and high-craft supersampled custom fallbacks for unpacked F2P areas.
param(
    [string]$DdoDir = "",
    [string]$PreviewOutPath = ""
)
$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($DdoDir)) {
    $DdoDir = "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online"
    if (-not (Test-Path $DdoDir)) { $DdoDir = "C:\Program Files\StandingStoneGames\Dungeons & Dragons Online" }
}
$outDir = Join-Path $repoRoot "Images\AtlasLandmarks"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$cs = @'
using System;
using System.IO;
using System.IO.Compression;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public struct AtlasDatEnt {
    public uint Flags, Did, Size, DiskSize;
    public ulong Offset;
}

public class AtlasDatReader {
    public string ArchivePath;
    public uint BlockSize;
    public ulong FileSize;
    public Dictionary<uint, AtlasDatEnt> ByDid = new Dictionary<uint, AtlasDatEnt>();

    public static AtlasDatReader Open(string path) {
        var d = new AtlasDatReader { ArchivePath = path };
        using (var fs = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            byte[] h = new byte[512]; fs.Read(h, 0, 512);
            d.BlockSize = BitConverter.ToUInt32(h, 0x144);
            d.FileSize = (ulong)fs.Length;
            ulong root = BitConverter.ToUInt32(h, 0x160);
            d.Walk(fs, root, new HashSet<ulong>(), 0);
        }
        return d;
    }

    void Walk(FileStream fs, ulong off, HashSet<ulong> vis, int depth) {
        if (off == 0 || off >= FileSize || vis.Contains(off) || depth > 14) return;
        vis.Add(off);
        byte[] buf = new byte[0x99C]; fs.Position = (long)off;
        int got = fs.Read(buf, 0, buf.Length); if (got < 0x200) return;
        uint cnt = BitConverter.ToUInt32(buf, 0x1F8); if (cnt > 61) return;
        for (int i = 0; i < (int)cnt; i++) {
            int o = 0x1FC + i * 32;
            var e = new AtlasDatEnt {
                Flags = BitConverter.ToUInt32(buf, o), Did = BitConverter.ToUInt32(buf, o + 4),
                Offset = BitConverter.ToUInt32(buf, o + 8), Size = BitConverter.ToUInt32(buf, o + 12),
                DiskSize = BitConverter.ToUInt32(buf, o + 24)
            };
            if (e.Did != 0) ByDid[e.Did] = e;
        }
        uint c0 = BitConverter.ToUInt32(buf, 0x00C);
        if (c0 != 0 && c0 < FileSize) {
            for (int i = 0; i <= (int)cnt; i++) {
                uint co = BitConverter.ToUInt32(buf, 0x008 + i * 8 + 4);
                if (co != 0 && co < FileSize) Walk(fs, co, vis, depth + 1);
            }
        }
    }

    public byte[] ReadDid(FileStream fs, uint did) {
        AtlasDatEnt e;
        if (!ByDid.TryGetValue(did, out e)) return null;
        byte[] raw = new byte[e.Size];
        fs.Position = (long)e.Offset;
        byte[] bh = new byte[8]; fs.Read(bh, 0, 8);
        uint nextOff = BitConverter.ToUInt32(bh, 4);
        if (nextOff == 0) {
            fs.Read(raw, 0, (int)e.Size);
        } else {
            int pos = 0; uint cur = nextOff;
            int ch = (int)Math.Min((long)(BlockSize - 8), (long)e.Size);
            fs.Read(raw, pos, ch); pos += ch;
            int g = 0;
            while (pos < (int)e.Size && cur != 0 && cur < FileSize && g++ < 50000) {
                fs.Position = (long)cur; fs.Read(bh, 0, 8); cur = BitConverter.ToUInt32(bh, 4);
                ch = (int)Math.Min((long)(BlockSize - 8), (long)(e.Size - pos));
                fs.Read(raw, pos, ch); pos += ch;
            }
        }
        if (raw.Length >= 6 && raw[4] == 0x78 && (raw[5] == 0x9C || raw[5] == 0xDA || raw[5] == 0x01 || raw[5] == 0x5E)) {
            uint ul = BitConverter.ToUInt32(raw, 0);
            if (ul > 0 && ul < 50000000) {
                try {
                    using (var ms = new MemoryStream(raw, 6, raw.Length - 6))
                    using (var ds = new DeflateStream(ms, CompressionMode.Decompress))
                    using (var om = new MemoryStream((int)ul)) { ds.CopyTo(om); return om.ToArray(); }
                } catch {}
            }
        }
        return raw;
    }

    public static Bitmap DecodeTexture41(byte[] b) {
        if (b == null || b.Length < 24) return null;
        int w = BitConverter.ToInt32(b, 8), h = BitConverter.ToInt32(b, 12);
        uint fmt = BitConverter.ToUInt32(b, 16);
        if (w <= 0 || h <= 0 || w > 2048 || h > 2048) return null;
        var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb);
        int off = 24;
        byte[] bgra = new byte[w * h * 4];
        if (fmt == 0x15 || fmt == 0x16) {
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
                int p = off + (y * w + x) * 4; if (p + 3 >= b.Length) break;
                int q = (y * w + x) * 4;
                bgra[q] = b[p]; bgra[q+1] = b[p+1]; bgra[q+2] = b[p+2]; bgra[q+3] = (fmt == 0x16) ? (byte)255 : b[p+3];
            }
        } else if (fmt == 0x14) {
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
                int p = off + (y * w + x) * 3; if (p + 2 >= b.Length) break;
                int q = (y * w + x) * 4;
                bgra[q] = b[p]; bgra[q+1] = b[p+1]; bgra[q+2] = b[p+2]; bgra[q+3] = 255;
            }
        } else if (fmt == 0x31545844 || fmt == 0x33545844 || fmt == 0x35545844) {
            bool isDxt1 = (fmt == 0x31545844), isDxt3 = (fmt == 0x33545844);
            int bw = (w + 3) / 4, bh = (h + 3) / 4, bsz = isDxt1 ? 8 : 16;
            for (int by = 0; by < bh; by++) for (int bx = 0; bx < bw; bx++) {
                int bo = off + (by * bw + bx) * bsz; if (bo + bsz > b.Length) break;
                byte[] alphas = new byte[16]; for (int k = 0; k < 16; k++) alphas[k] = 255;
                int cOff = bo;
                if (isDxt3) {
                    for (int k = 0; k < 16; k++) alphas[k] = (byte)(((b[bo + k/2] >> ((k%2)*4)) & 0xF) * 17);
                    cOff = bo + 8;
                } else if (!isDxt1) {
                    byte a0 = b[bo], a1 = b[bo+1]; byte[] lut = new byte[8]; lut[0] = a0; lut[1] = a1;
                    if (a0 > a1) { for (int k = 1; k <= 6; k++) lut[k+1] = (byte)(((7-k)*a0 + k*a1)/7); }
                    else { for (int k = 1; k <= 4; k++) lut[k+1] = (byte)(((5-k)*a0 + k*a1)/5); lut[6] = 0; lut[7] = 255; }
                    ulong bits = 0; for (int k = 0; k < 6; k++) bits |= ((ulong)b[bo+2+k]) << (8*k);
                    for (int k = 0; k < 16; k++) alphas[k] = lut[(int)((bits >> (3*k)) & 7)];
                    cOff = bo + 8;
                }
                ushort c0 = BitConverter.ToUInt16(b, cOff), c1 = BitConverter.ToUInt16(b, cOff+2);
                uint idx = BitConverter.ToUInt32(b, cOff+4);
                int[,] col = new int[4,4];
                col[0,0] = ((c0>>11)&31)*255/31; col[0,1] = ((c0>>5)&63)*255/63; col[0,2] = (c0&31)*255/31; col[0,3] = 255;
                col[1,0] = ((c1>>11)&31)*255/31; col[1,1] = ((c1>>5)&63)*255/63; col[1,2] = (c1&31)*255/31; col[1,3] = 255;
                if (!isDxt1 || c0 > c1) {
                    for (int c=0; c<3; c++) { col[2,c] = (2*col[0,c]+col[1,c])/3; col[3,c] = (col[0,c]+2*col[1,c])/3; }
                    col[2,3] = 255; col[3,3] = 255;
                } else {
                    for (int c=0; c<3; c++) { col[2,c] = (col[0,c]+col[1,c])/2; col[3,c] = 0; }
                    col[2,3] = 255; col[3,3] = 0;
                }
                for (int py=0; py<4; py++) for (int px=0; px<4; px++) {
                    int gx = bx*4+px, gy = by*4+py; if (gx >= w || gy >= h) continue;
                    int ci = (int)((idx >> (2*(py*4+px))) & 3);
                    int q = (gy * w + gx) * 4;
                    bgra[q]   = (byte)col[ci,2]; bgra[q+1] = (byte)col[ci,1]; bgra[q+2] = (byte)col[ci,0];
                    bgra[q+3] = (byte)(isDxt1 ? col[ci,3] : alphas[py*4+px]);
                }
            }
        } else { bmp.Dispose(); return null; }
        var bd = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
        Marshal.Copy(bgra, 0, bd.Scan0, bgra.Length);
        bmp.UnlockBits(bd);
        return bmp;
    }
}

public static class AtlasSpriteBuilder {
    const int OUT_SZ = 96;

    // Applies crisp anti-aliased circular clip + subtle dark inner rim so every icon seats cleanly inside its colored node circle!
    static Bitmap FinalizeCircular(Bitmap raw96, bool boostContrast) {
        var dst = new Bitmap(OUT_SZ, OUT_SZ, PixelFormat.Format32bppArgb);
        var sbd = raw96.LockBits(new Rectangle(0, 0, OUT_SZ, OUT_SZ), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
        byte[] srcBuf = new byte[OUT_SZ * OUT_SZ * 4];
        Marshal.Copy(sbd.Scan0, srcBuf, 0, srcBuf.Length);
        raw96.UnlockBits(sbd);
        byte[] dstBuf = new byte[OUT_SZ * OUT_SZ * 4];
        float cx = (OUT_SZ - 1) / 2f, cy = (OUT_SZ - 1) / 2f;
        float rad = OUT_SZ * 0.485f;
        for (int y = 0; y < OUT_SZ; y++) {
            for (int x = 0; x < OUT_SZ; x++) {
                float dx = x - cx, dy = y - cy;
                float dist = (float)Math.Sqrt(dx * dx + dy * dy);
                if (dist > rad + 1.0f) continue;
                int o = (y * OUT_SZ + x) * 4;
                float b = srcBuf[o], g = srcBuf[o + 1], r = srcBuf[o + 2];
                if (boostContrast) {
                    r = Math.Max(0, Math.Min(255, (r - 120f) * 1.12f + 132f));
                    g = Math.Max(0, Math.Min(255, (g - 120f) * 1.12f + 132f));
                    b = Math.Max(0, Math.Min(255, (b - 120f) * 1.12f + 132f));
                }
                if (dist > rad - 2.3f) {
                    float rimT = Math.Max(0f, Math.Min(1f, (dist - (rad - 2.3f)) / 2.3f));
                    r = r * (1f - 0.62f * rimT) + 12f * (0.62f * rimT);
                    g = g * (1f - 0.62f * rimT) + 18f * (0.62f * rimT);
                    b = b * (1f - 0.62f * rimT) + 32f * (0.62f * rimT);
                }
                float aa = Math.Max(0f, Math.Min(1f, rad + 0.6f - dist));
                dstBuf[o] = (byte)b; dstBuf[o + 1] = (byte)g; dstBuf[o + 2] = (byte)r;
                dstBuf[o + 3] = (byte)Math.Round(255f * aa);
            }
        }
        var dbd = dst.LockBits(new Rectangle(0, 0, OUT_SZ, OUT_SZ), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
        Marshal.Copy(dstBuf, 0, dbd.Scan0, dstBuf.Length);
        dst.UnlockBits(dbd);
        return dst;
    }

    // Mode:
    //  "tp36"   : 36x36 Teleport/Greater TP circular medallion (crops inside 2.5px square gold frame)
    //  "gp36"   : 36x36 Modern Expansion/Pack Guest Pass (crops x=2..29, y=2..29 — cleanly removes both gold border & bottom-right Guest Pass corner badge!)
    //  "sq36"   : 36x36 Iconic DDO square portrait/emblem (crops inside 3px border)
    //  "vig105" : 105x105 Official Adventure Pack circular vignette (zoomed 1.18x on dark backing so art fills full circle edge-to-edge)
    //  "obj105" : 105x105 Official Expansion Teleport item artwork (trimmed transparent margin onto dark radial-gradient medallion)
    public static Bitmap ProcessDatTexture(Bitmap src, string mode) {
        var work = new Bitmap(OUT_SZ, OUT_SZ, PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(work)) {
            g.SmoothingMode = SmoothingMode.HighQuality;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.CompositingQuality = CompositingQuality.HighQuality;
            g.Clear(Color.FromArgb(14, 21, 35));

            if (mode == "tp36") {
                var sr = new RectangleF(3.0f, 3.0f, src.Width - 6.0f, src.Height - 6.0f);
                g.DrawImage(src, new RectangleF(0, 0, OUT_SZ, OUT_SZ), sr, GraphicsUnit.Pixel);
                return FinalizeCircular(work, false);
            }
            else if (mode == "gp36") {
                // Shifts 1px up-left and zooms in slightly so the bottom-right Guest Pass corner triangle is 100% outside the circular mask!
                var sr = new RectangleF(2.5f, 2.5f, src.Width - 8.5f, src.Height - 8.5f);
                g.DrawImage(src, new RectangleF(0, 0, OUT_SZ, OUT_SZ), sr, GraphicsUnit.Pixel);
                return FinalizeCircular(work, true);
            }
            else if (mode == "sq36") {
                var sr = new RectangleF(4.4f, 4.4f, src.Width - 8.8f, src.Height - 8.8f);
                g.DrawImage(src, new RectangleF(0, 0, OUT_SZ, OUT_SZ), sr, GraphicsUnit.Pixel);
                return FinalizeCircular(work, true);
            }
            else if (mode == "sq36_tight") {
                // Tighter crop for inner-bordered square emblems (Gold Cog, Harper Pin)
                var sr = new RectangleF(5.5f, 5.5f, src.Width - 11.0f, src.Height - 11.0f);
                g.DrawImage(src, new RectangleF(0, 0, OUT_SZ, OUT_SZ), sr, GraphicsUnit.Pixel);
                return FinalizeCircular(work, false);
            }
            else if (mode == "vig105") {
                // Soft-edged circular 105x105 adventure pack art: zoom in cleanly onto center 76x76 so zero dark blurry halo remains!
                float pad = src.Width * 0.135f;
                var sr = new RectangleF(pad, pad, src.Width - pad * 2f, src.Height - pad * 2f);
                g.DrawImage(src, new RectangleF(0, 0, OUT_SZ, OUT_SZ), sr, GraphicsUnit.Pixel);
                return FinalizeCircular(work, true);
            }
            else if (mode == "vig105_wide") {
                // Slightly wider crop (10% pad) for edge-to-edge landscapes/medallions
                float pad = src.Width * 0.095f;
                var sr = new RectangleF(pad, pad, src.Width - pad * 2f, src.Height - pad * 2f);
                g.DrawImage(src, new RectangleF(0, 0, OUT_SZ, OUT_SZ), sr, GraphicsUnit.Pixel);
                return FinalizeCircular(work, true);
            }
            else if (mode == "tp105") {
                // Native 105x105 classic Stormreach ward emblem (transparent background) on crisp midnight medallion
                g.Clear(Color.FromArgb(12, 16, 26));
                int minX = src.Width, minY = src.Height, maxX = -1, maxY = -1;
                for (int y = 0; y < src.Height; y++) for (int x = 0; x < src.Width; x++) {
                    if (src.GetPixel(x, y).A > 28) {
                        if (x < minX) minX = x; if (y < minY) minY = y;
                        if (x > maxX) maxX = x; if (y > maxY) maxY = y;
                    }
                }
                if (maxX < minX) { minX = 0; minY = 0; maxX = src.Width - 1; maxY = src.Height - 1; }
                int cw = maxX - minX + 1, ch = maxY - minY + 1;
                float avail = OUT_SZ * 0.87f;
                float sc = Math.Min(avail / cw, avail / ch);
                float dw = cw * sc, dh = ch * sc;
                g.DrawImage(src, new RectangleF((OUT_SZ - dw) / 2f, (OUT_SZ - dh) / 2f, dw, dh), new RectangleF(minX, minY, cw, ch), GraphicsUnit.Pixel);
                return FinalizeCircular(work, false);
            }
            else if (mode == "vig105_left") {
                // Left-biased crop for Three-Barrel Cove so the pirate galleon sits dead-center!
                var sr = new RectangleF(4f, 16f, 72f, 72f);
                g.DrawImage(src, new RectangleF(0, 0, OUT_SZ, OUT_SZ), sr, GraphicsUnit.Pixel);
                return FinalizeCircular(work, true);
            }
            else if (mode == "obj105" || mode == "obj105_fire" || mode == "obj105_jungle") {
                // Rich radial backdrop + centered trimmed 105x105 object/creature portrait
                using (var gp = new GraphicsPath()) {
                    gp.AddEllipse(-8, -8, OUT_SZ + 16, OUT_SZ + 16);
                    using (var pgb = new PathGradientBrush(gp)) {
                        if (mode == "obj105_fire") {
                            pgb.CenterColor = Color.FromArgb(128, 42, 18);
                            pgb.SurroundColors = new[] { Color.FromArgb(24, 10, 14) };
                        } else if (mode == "obj105_jungle") {
                            pgb.CenterColor = Color.FromArgb(234, 179, 58);
                            pgb.SurroundColors = new[] { Color.FromArgb(16, 72, 46) };
                        } else {
                            pgb.CenterColor = Color.FromArgb(46, 59, 86);
                            pgb.SurroundColors = new[] { Color.FromArgb(12, 18, 30) };
                        }
                        g.FillRectangle(pgb, 0, 0, OUT_SZ, OUT_SZ);
                    }
                }
                int minX = src.Width, minY = src.Height, maxX = -1, maxY = -1;
                for (int y = 0; y < src.Height; y++) for (int x = 0; x < src.Width; x++) {
                    if (src.GetPixel(x, y).A > 28) {
                        if (x < minX) minX = x; if (y < minY) minY = y;
                        if (x > maxX) maxX = x; if (y > maxY) maxY = y;
                    }
                }
                if (maxX < minX) { minX = 0; minY = 0; maxX = src.Width - 1; maxY = src.Height - 1; }
                int cw = maxX - minX + 1, ch = maxY - minY + 1;
                float avail = (mode == "obj105_fire" || mode == "obj105_jungle") ? (OUT_SZ * 0.90f) : (OUT_SZ * 0.78f);
                float sc = Math.Min(avail / cw, avail / ch);
                float dw = cw * sc, dh = ch * sc;
                g.DrawImage(src, new RectangleF((OUT_SZ - dw) / 2f, (OUT_SZ - dh) / 2f, dw, dh), new RectangleF(minX, minY, cw, ch), GraphicsUnit.Pixel);
                return FinalizeCircular(work, false);
            }
            else if (mode == "artfile") {
                // Full-bleed square painterly source image cropped slightly (4% margin) to circular medallion
                float pad = src.Width * 0.04f;
                var sr = new RectangleF(pad, pad, src.Width - pad * 2f, src.Height - pad * 2f);
                g.DrawImage(src, new RectangleF(0, 0, OUT_SZ, OUT_SZ), sr, GraphicsUnit.Pixel);
                return FinalizeCircular(work, false);
            }
        }
        return FinalizeCircular(work, false);
    }

    // High-craft 2x-supersampled (192->96) custom emblems for the 10 unpacked/F2P hubs without dedicated .dat pack/teleport medallions
    public static Bitmap RenderCustomEmblem(string kind) {
        int S = 192;
        using (var hi = new Bitmap(S, S, PixelFormat.Format32bppArgb))
        using (var g = Graphics.FromImage(hi)) {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;

            Action<Color, Color> fillRadial = (cIn, cOut) => {
                using (var gp = new GraphicsPath()) {
                    gp.AddEllipse(-16, -16, S + 32, S + 32);
                    using (var pgb = new PathGradientBrush(gp)) {
                        pgb.CenterColor = cIn;
                        pgb.SurroundColors = new[] { cOut };
                        g.FillRectangle(pgb, 0, 0, S, S);
                    }
                }
            };

            if (kind == "guild_airship") {
                // Golden Eberron Sky-Galleon + radiant cyan elemental fire-ring + cream sails against twilight sky
                fillRadial(Color.FromArgb(30, 58, 118), Color.FromArgb(10, 18, 42));
                // Glowing cyan elemental propulsion ring (back half)
                using (var pGlow = new Pen(Color.FromArgb(120, 56, 189, 248), 14f))
                using (var pRing = new Pen(Color.FromArgb(255, 125, 211, 252), 5.5f)) {
                    g.DrawArc(pGlow, 24, 58, 144, 72, 190, 160);
                    g.DrawArc(pRing, 24, 58, 144, 72, 190, 160);
                }
                // Cream billowing sails (3-masted schooner silhouette)
                using (var sailBr = new LinearGradientBrush(new Point(40, 26), new Point(150, 108), Color.FromArgb(255, 251, 235), Color.FromArgb(253, 230, 138)))
                using (var mastPen = new Pen(Color.FromArgb(146, 64, 14), 4.5f)) {
                    g.DrawLine(mastPen, 72, 105, 72, 34);
                    g.DrawLine(mastPen, 104, 108, 104, 24);
                    g.DrawLine(mastPen, 132, 104, 132, 46);
                    g.FillPolygon(sailBr, new[] { new PointF(72, 36), new PointF(96, 68), new PointF(72, 92), new PointF(50, 74) });
                    g.FillPolygon(sailBr, new[] { new PointF(104, 28), new PointF(132, 66), new PointF(104, 96), new PointF(80, 74) });
                    g.FillPolygon(sailBr, new[] { new PointF(132, 48), new PointF(156, 76), new PointF(132, 96) });
                }
                // Rich sculpted golden-oak hull
                using (var hullBr = new LinearGradientBrush(new Point(0, 92), new Point(0, 144), Color.FromArgb(245, 158, 11), Color.FromArgb(120, 53, 15)))
                using (var hullPen = new Pen(Color.FromArgb(254, 240, 138), 3f)) {
                    var hull = new[] { new PointF(28, 100), new PointF(164, 98), new PointF(142, 134), new PointF(56, 134) };
                    g.FillPolygon(hullBr, hull);
                    g.DrawPolygon(hullPen, hull);
                }
                // Elemental ring front half wrapping around hull!
                using (var pGlow = new Pen(Color.FromArgb(150, 56, 189, 248), 13f))
                using (var pRing = new Pen(Color.FromArgb(255, 224, 242, 254), 5.0f)) {
                    g.DrawArc(pGlow, 24, 58, 144, 72, 15, 150);
                    g.DrawArc(pRing, 24, 58, 144, 72, 15, 150);
                }
            }
            else if (kind == "hall_of_heroes" || kind == "hall_of_heroes_fr") {
                bool isFR = (kind == "hall_of_heroes_fr");
                fillRadial(isFR ? Color.FromArgb(22, 78, 99) : Color.FromArgb(124, 45, 18),
                           isFR ? Color.FromArgb(10, 26, 46) : Color.FromArgb(48, 16, 12));
                Color cMain = isFR ? Color.FromArgb(186, 230, 253) : Color.FromArgb(253, 224, 71);
                Color cAcc  = isFR ? Color.FromArgb(56, 189, 248)  : Color.FromArgb(245, 158, 11);
                // Radiant sunburst behind heroic archway
                using (var sunPen = new Pen(Color.FromArgb(120, cAcc), 4f)) {
                    for (int a = 0; a < 12; a++) {
                        double rad = a * Math.PI / 6.0;
                        g.DrawLine(sunPen, 96, 86, 96 + (float)Math.Cos(rad) * 74f, 86 + (float)Math.Sin(rad) * 74f);
                    }
                }
                // Heroic winged arch & marble pillars
                using (var br = new SolidBrush(cMain))
                using (var pOut = new Pen(Color.FromArgb(20, 24, 38), 3f)) {
                    // Left & right stylized wings
                    var lw = new[] { new PointF(76, 84), new PointF(22, 54), new PointF(34, 80), new PointF(26, 96), new PointF(44, 108), new PointF(76, 104) };
                    var rw = new[] { new PointF(116, 84), new PointF(170, 54), new PointF(158, 80), new PointF(166, 96), new PointF(148, 108), new PointF(116, 104) };
                    g.FillPolygon(br, lw); g.DrawPolygon(pOut, lw);
                    g.FillPolygon(br, rw); g.DrawPolygon(pOut, rw);
                    // Central Heroic Portal Arch + Pillars + Steps
                    using (var archBr = new SolidBrush(isFR ? Color.FromArgb(14, 165, 233) : Color.FromArgb(251, 191, 36))) {
                        g.FillPie(archBr, 62, 46, 68, 72, 180, 180);
                        g.FillRectangle(archBr, 62, 82, 68, 62);
                    }
                    g.FillRectangle(br, 56, 76, 14, 68);
                    g.FillRectangle(br, 122, 76, 14, 68);
                    g.FillRectangle(br, 46, 142, 100, 14);
                    // Crown star atop arch
                    g.FillPolygon(br, new[] { new PointF(96, 22), new PointF(104, 42), new PointF(122, 46), new PointF(106, 56), new PointF(96, 72), new PointF(86, 56), new PointF(70, 46), new PointF(88, 42) });
                }
            }
            else if (kind == "korthos") {
                // Snowy Korthos Lighthouse + golden beacon + glacial ice crystal against arctic night sky
                fillRadial(Color.FromArgb(30, 64, 118), Color.FromArgb(10, 22, 48));
                // Sweeping golden lighthouse beam
                using (var beam = new LinearGradientBrush(new Point(84, 54), new Point(182, 34), Color.FromArgb(210, 254, 240, 138), Color.FromArgb(0, 254, 240, 138))) {
                    g.FillPolygon(beam, new[] { new PointF(84, 54), new PointF(186, 24), new PointF(186, 86) });
                }
                // Snowy cliff base
                using (var snowBr = new LinearGradientBrush(new Point(0, 115), new Point(0, 188), Color.FromArgb(241, 245, 249), Color.FromArgb(148, 163, 184))) {
                    g.FillPolygon(snowBr, new[] { new PointF(8, 164), new PointF(44, 124), new PointF(112, 128), new PointF(158, 146), new PointF(188, 178), new PointF(8, 188) });
                }
                // Jagged glowing ice crystal (Misery's Peak / Mindflayer crystal) on right
                using (var iceBr = new LinearGradientBrush(new Point(116, 78), new Point(156, 152), Color.FromArgb(186, 230, 253), Color.FromArgb(14, 116, 144)))
                using (var icePen = new Pen(Color.FromArgb(224, 242, 254), 2.5f)) {
                    var cr = new[] { new PointF(136, 74), new PointF(158, 112), new PointF(146, 152), new PointF(122, 148), new PointF(116, 108) };
                    g.FillPolygon(iceBr, cr); g.DrawPolygon(icePen, cr);
                }
                // Korthos stone lighthouse tower
                using (var twBr = new LinearGradientBrush(new Point(54, 52), new Point(98, 142), Color.FromArgb(248, 250, 252), Color.FromArgb(100, 116, 139)))
                using (var roofBr = new SolidBrush(Color.FromArgb(185, 28, 28))) {
                    g.FillPolygon(twBr, new[] { new PointF(64, 62), new PointF(90, 62), new PointF(98, 144), new PointF(56, 144) });
                    g.FillRectangle(new SolidBrush(Color.FromArgb(254, 240, 138)), 66, 46, 22, 16);
                    g.FillPolygon(roofBr, new[] { new PointF(77, 26), new PointF(96, 46), new PointF(58, 46) });
                }
            }
            else if (kind == "searing_heights") {
                // Volcanic obsidian crags erupting with molten lava rivers & fiery amber sky
                fillRadial(Color.FromArgb(180, 56, 12), Color.FromArgb(46, 12, 10));
                // Glowing magma sky halo
                using (var sunBr = new SolidBrush(Color.FromArgb(170, 251, 146, 60))) g.FillEllipse(sunBr, 48, 20, 96, 96);
                // Jagged volcanic obsidian mountains
                using (var mtBr = new LinearGradientBrush(new Point(0, 42), new Point(0, 180), Color.FromArgb(68, 40, 36), Color.FromArgb(20, 12, 14))) {
                    g.FillPolygon(mtBr, new[] { new PointF(6, 174), new PointF(52, 82), new PointF(78, 104), new PointF(96, 44), new PointF(116, 44), new PointF(146, 102), new PointF(186, 174), new PointF(6, 190) });
                }
                // Molten lava eruption plume & glowing magma rivers
                using (var lavaBr = new LinearGradientBrush(new Point(96, 30), new Point(96, 170), Color.FromArgb(254, 240, 138), Color.FromArgb(234, 88, 12))) {
                    g.FillPolygon(lavaBr, new[] { new PointF(96, 24), new PointF(114, 48), new PointF(108, 90), new PointF(134, 158), new PointF(112, 162), new PointF(96, 112), new PointF(76, 164), new PointF(56, 158), new PointF(84, 88), new PointF(80, 48) });
                }
            }
            else if (kind == "black_anvil") {
                // Dark forged iron Anvil + molten orange sparks against deep emerald forest backdrop
                fillRadial(Color.FromArgb(22, 92, 54), Color.FromArgb(10, 32, 22));
                // Pine silhouette trees behind anvil
                using (var pineBr = new SolidBrush(Color.FromArgb(16, 54, 34))) {
                    g.FillPolygon(pineBr, new[] { new PointF(40, 26), new PointF(66, 98), new PointF(14, 98) });
                    g.FillPolygon(pineBr, new[] { new PointF(152, 26), new PointF(178, 98), new PointF(126, 98) });
                    g.FillPolygon(pineBr, new[] { new PointF(96, 18), new PointF(126, 94), new PointF(66, 94) });
                }
                // Molten amber forge glow behind anvil top
                using (var glowBr = new SolidBrush(Color.FromArgb(180, 249, 115, 22))) g.FillEllipse(glowBr, 56, 56, 80, 52);
                // Classic Blacksmith Anvil silhouette in dark forged steel + bright metallic bevel
                using (var anvBr = new LinearGradientBrush(new Point(0, 74), new Point(0, 156), Color.FromArgb(100, 116, 139), Color.FromArgb(15, 23, 42)))
                using (var anvPen = new Pen(Color.FromArgb(226, 232, 240), 3.2f)) {
                    var anv = new[] {
                        new PointF(24, 88), new PointF(56, 78), new PointF(154, 78), new PointF(154, 102),
                        new PointF(132, 112), new PointF(134, 134), new PointF(156, 152), new PointF(42, 152),
                        new PointF(62, 134), new PointF(64, 112), new PointF(24, 98)
                    };
                    g.FillPolygon(anvBr, anv);
                    g.DrawPolygon(anvPen, anv);
                }
                // Bright golden-orange forge sparks!
                using (var spBr = new SolidBrush(Color.FromArgb(254, 240, 138))) {
                    g.FillEllipse(spBr, 84, 52, 10, 10); g.FillEllipse(spBr, 106, 44, 8, 8);
                    g.FillEllipse(spBr, 70, 62, 7, 7);   g.FillEllipse(spBr, 120, 58, 9, 9);
                }
            }
            else if (kind == "ataraxia") {
                // Tropical turquoise lagoon cove, cascading waterfall cliffs & lush green palm tree
                fillRadial(Color.FromArgb(56, 189, 248), Color.FromArgb(12, 74, 110));
                // Warm golden sun
                using (var sunBr = new SolidBrush(Color.FromArgb(254, 240, 138))) g.FillEllipse(sunBr, 118, 26, 40, 40);
                // Mossy island cliff on left
                using (var clBr = new LinearGradientBrush(new Point(0, 50), new Point(0, 146), Color.FromArgb(34, 197, 94), Color.FromArgb(20, 83, 45))) {
                    g.FillPolygon(clBr, new[] { new PointF(10, 146), new PointF(16, 62), new PointF(76, 56), new PointF(92, 146) });
                }
                // Cascading white-cyan waterfall
                using (var wfBr = new LinearGradientBrush(new Point(58, 56), new Point(78, 148), Color.FromArgb(240, 249, 255), Color.FromArgb(56, 189, 248))) {
                    g.FillRectangle(wfBr, 58, 58, 22, 88);
                }
                // Tropical turquoise lagoon water
                using (var seaBr = new LinearGradientBrush(new Point(0, 136), new Point(0, 190), Color.FromArgb(34, 211, 238), Color.FromArgb(14, 116, 144))) {
                    g.FillRectangle(seaBr, 0, 138, S, 54);
                }
                // Arching palm tree on right
                using (var trPen = new Pen(Color.FromArgb(120, 53, 15), 8f) { StartCap = LineCap.Round, EndCap = LineCap.Round }) {
                    g.DrawBezier(trPen, 142, 148, 136, 118, 126, 94, 118, 76);
                }
                using (var frPen = new Pen(Color.FromArgb(22, 163, 74), 7f) { StartCap = LineCap.Round, EndCap = LineCap.Round }) {
                    g.DrawBezier(frPen, 118, 76, 96, 62, 84, 72, 78, 86);
                    g.DrawBezier(frPen, 118, 76, 108, 50, 126, 44, 142, 54);
                    g.DrawBezier(frPen, 118, 76, 142, 62, 156, 76, 162, 92);
                    g.DrawBezier(frPen, 118, 76, 132, 82, 142, 96, 140, 110);
                }
            }
            else if (kind == "eveningstar_cavern") {
                // Dark subterranean stone cave arch framing a glowing swirling cyan-indigo planar rift portal!
                fillRadial(Color.FromArgb(49, 46, 129), Color.FromArgb(12, 15, 32));
                // Glowing portal aura inside arch
                using (var gp = new GraphicsPath()) {
                    gp.AddEllipse(44, 34, 104, 132);
                    using (var pgb = new PathGradientBrush(gp)) {
                        pgb.CenterColor = Color.FromArgb(224, 242, 254);
                        pgb.SurroundColors = new[] { Color.FromArgb(124, 58, 237) };
                        g.FillEllipse(pgb, 44, 34, 104, 132);
                    }
                }
                // Swirling vortex arcs
                using (var pSwirl = new Pen(Color.FromArgb(200, 56, 189, 248), 5f)) {
                    g.DrawArc(pSwirl, 60, 54, 72, 88, 20, 220);
                    g.DrawArc(pSwirl, 74, 70, 44, 54, 200, 220);
                }
                // Jagged cavern rock frame around perimeter
                using (var rkBr = new SolidBrush(Color.FromArgb(30, 41, 59)))
                using (var rkPen = new Pen(Color.FromArgb(100, 116, 139), 3f)) {
                    var cave = new GraphicsPath();
                    cave.AddRectangle(new Rectangle(0, 0, S, S));
                    cave.AddPolygon(new[] {
                        new PointF(50, 158), new PointF(46, 98), new PointF(58, 52), new PointF(96, 36),
                        new PointF(134, 52), new PointF(146, 98), new PointF(142, 158)
                    });
                    cave.FillMode = FillMode.Alternate;
                    g.FillPath(rkBr, cave);
                    g.DrawPolygon(rkPen, new[] {
                        new PointF(50, 158), new PointF(46, 98), new PointF(58, 52), new PointF(96, 36),
                        new PointF(134, 52), new PointF(146, 98), new PointF(142, 158)
                    });
                }
            }
            else if (kind == "sschindylryn") {
                // Iconic Drow City of Portals: tall twisted violet-obsidian spires & glowing magenta/silver web-crescent!
                fillRadial(Color.FromArgb(107, 33, 168), Color.FromArgb(20, 8, 36));
                // Glowing pale violet moon
                using (var mnBr = new SolidBrush(Color.FromArgb(233, 213, 255))) g.FillEllipse(mnBr, 58, 26, 76, 76);
                using (var cutBr = new SolidBrush(Color.FromArgb(88, 28, 135))) g.FillEllipse(cutBr, 74, 22, 68, 68);
                // Three gothic needle-sharp Drow stalagmite spires
                using (var spBr = new LinearGradientBrush(new Point(0, 32), new Point(0, 180), Color.FromArgb(59, 7, 100), Color.FromArgb(15, 6, 28)))
                using (var spPen = new Pen(Color.FromArgb(216, 180, 254), 2.8f)) {
                    var s1 = new[] { new PointF(34, 174), new PointF(50, 68), new PointF(68, 174) };
                    var s2 = new[] { new PointF(72, 178), new PointF(96, 34), new PointF(120, 178) };
                    var s3 = new[] { new PointF(124, 174), new PointF(142, 74), new PointF(158, 174) };
                    g.FillPolygon(spBr, s1); g.DrawPolygon(spPen, s1);
                    g.FillPolygon(spBr, s2); g.DrawPolygon(spPen, s2);
                    g.FillPolygon(spBr, s3); g.DrawPolygon(spPen, s3);
                }
                // Glowing purple Drow portal windows
                using (var wBr = new SolidBrush(Color.FromArgb(232, 121, 249))) {
                    g.FillEllipse(wBr, 90, 92, 12, 22);
                    g.FillEllipse(wBr, 46, 114, 8, 14);
                    g.FillEllipse(wBr, 138, 118, 8, 14);
                }
            }
            else if (kind == "hut_from_beyond") {
                // Iconic Baba Yaga / Hut from Beyond: crooked witch cottage on two golden chicken legs in starry planar void!
                fillRadial(Color.FromArgb(88, 28, 135), Color.FromArgb(15, 10, 32));
                // Starlight sparkles
                using (var stBr = new SolidBrush(Color.FromArgb(254, 240, 138))) {
                    g.FillEllipse(stBr, 34, 42, 7, 7); g.FillEllipse(stBr, 152, 46, 8, 8);
                    g.FillEllipse(stBr, 44, 136, 6, 6); g.FillEllipse(stBr, 148, 124, 6, 6);
                }
                // Two unmistakable chicken legs beneath the hut!
                using (var legPen = new Pen(Color.FromArgb(245, 158, 11), 6.5f) { StartCap = LineCap.Round, EndCap = LineCap.Round }) {
                    g.DrawLine(legPen, 76, 116, 68, 152);
                    g.DrawLine(legPen, 68, 152, 54, 160); g.DrawLine(legPen, 68, 152, 68, 164); g.DrawLine(legPen, 68, 152, 82, 159);
                    g.DrawLine(legPen, 116, 116, 124, 152);
                    g.DrawLine(legPen, 124, 152, 110, 159); g.DrawLine(legPen, 124, 152, 124, 164); g.DrawLine(legPen, 124, 152, 138, 160);
                }
                // Timber cabin body
                using (var cabBr = new LinearGradientBrush(new Point(52, 72), new Point(140, 122), Color.FromArgb(146, 64, 14), Color.FromArgb(69, 26, 3)))
                using (var cabPen = new Pen(Color.FromArgb(253, 230, 138), 2.8f)) {
                    var cab = new[] { new PointF(58, 76), new PointF(134, 72), new PointF(130, 120), new PointF(62, 120) };
                    g.FillPolygon(cabBr, cab); g.DrawPolygon(cabPen, cab);
                }
                // Warm glowing mystical cottage window
                using (var winBr = new SolidBrush(Color.FromArgb(254, 240, 138))) {
                    g.FillRectangle(winBr, 85, 86, 22, 22);
                    using (var muPen = new Pen(Color.FromArgb(120, 53, 15), 2.5f)) {
                        g.DrawLine(muPen, 96, 86, 96, 108);
                        g.DrawLine(muPen, 85, 97, 107, 97);
                    }
                }
                // Steep crooked witch-hat thatched roof
                using (var rfBr = new LinearGradientBrush(new Point(40, 26), new Point(154, 82), Color.FromArgb(109, 40, 217), Color.FromArgb(46, 16, 101)))
                using (var rfPen = new Pen(Color.FromArgb(216, 180, 254), 3f)) {
                    var rf = new[] { new PointF(98, 22), new PointF(152, 78), new PointF(40, 82) };
                    g.FillPolygon(rfBr, rf); g.DrawPolygon(rfPen, rf);
                }
            }

            // Downsample 192->96 with HighQualityBicubic and apply exact circular medallion mask!
            var down = new Bitmap(OUT_SZ, OUT_SZ, PixelFormat.Format32bppArgb);
            using (var gd = Graphics.FromImage(down)) {
                gd.InterpolationMode = InterpolationMode.HighQualityBicubic;
                gd.SmoothingMode = SmoothingMode.HighQuality;
                gd.DrawImage(hi, 0, 0, OUT_SZ, OUT_SZ);
            }
            return FinalizeCircular(down, false);
        }
    }

    public static void BuildVerificationSheet(List<Tuple<string, string, string, Bitmap>> items, string outPng) {
        int cols = 11, rows = (items.Count + cols - 1) / cols;
        int cw = 116, ch = 112;
        using (var sheet = new Bitmap(cols * cw, rows * ch))
        using (var g = Graphics.FromImage(sheet)) {
            g.Clear(Color.FromArgb(236, 223, 194)); // Parchment atlas canvas preview!
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            var f1 = new Font("Segoe UI", 7.4f, FontStyle.Bold);
            var brTxt = new SolidBrush(Color.FromArgb(30, 41, 59));
            var penGrid = new Pen(Color.FromArgb(180, 155, 110));
            for (int i = 0; i < items.Count; i++) {
                int cx = (i % cols) * cw, cy = (i / cols) * ch;
                g.DrawRectangle(penGrid, cx + 1, cy + 1, cw - 2, ch - 2);
                string nodeType = items[i].Item3;
                float ncx = cx + cw / 2f, ncy = cy + 44f, nr = 27f;
                Color fill = Color.FromArgb(37, 99, 235), stroke = Color.FromArgb(30, 58, 138);
                if (nodeType == "wilderness") { fill = Color.FromArgb(22, 163, 74); stroke = Color.FromArgb(20, 83, 45); }
                else if (nodeType == "condensed") { fill = Color.FromArgb(13, 148, 136); stroke = Color.FromArgb(17, 94, 89); }
                else if (nodeType == "airship") { fill = Color.FromArgb(217, 119, 6); stroke = Color.FromArgb(254, 240, 138); }
                if (nodeType == "condensed") {
                    using (var p2 = new Pen(Color.FromArgb(15, 118, 110), 3f))
                        g.DrawEllipse(p2, ncx - (nr + 5), ncy - (nr + 5), (nr + 5) * 2, (nr + 5) * 2);
                }
                using (var fb = new SolidBrush(fill)) g.FillEllipse(fb, ncx - nr, ncy - nr, nr * 2, nr * 2);
                using (var ps = new Pen(stroke, 2.8f)) g.DrawEllipse(ps, ncx - nr, ncy - nr, nr * 2, nr * 2);
                float ir = nr - 4.5f;
                g.DrawImage(items[i].Item4, ncx - ir, ncy - ir, ir * 2, ir * 2);
                var sf = new StringFormat { Alignment = StringAlignment.Center };
                g.DrawString(items[i].Item1, f1, brTxt, new RectangleF(cx + 3, cy + 79, cw - 6, 30), sf);
            }
            sheet.Save(outPng, ImageFormat.Png);
        }
    }
}
'@

Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Drawing

$surf = [AtlasDatReader]::Open((Join-Path $ddoDir "client_surface.dat"))
$fs   = [IO.File]::Open($surf.ArchivePath, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)

# Complete 66-Hub Sprite Specification (id, filename, nodeType, mode, didOrFile)
$srcArtDir = Join-Path $outDir "Sources"
$specs = @(
    # --- Priority 1: Official DDO Teleport & Greater Teleport Destination Medallions (7 native 105x105 + 8 native 36x36) ---
    @("Marketplace",              "marketplace",              "public",     "tp105",  0x41009826),
    @("Harbor",                   "harbor",                   "public",     "tp105",  0x41009822),
    @("House Phiarlan",           "house_phiarlan",           "public",     "tp105",  0x41009D98),
    @("House Jorasco",            "house_jorasco",            "public",     "tp105",  0x41009B5F),
    @("House Kundarak",           "house_kundarak",           "public",     "tp105",  0x41009823),
    @("House Deneith",            "house_deneith",            "public",     "tp105",  0x41009824),
    @("House Cannith",            "house_cannith",            "public",     "tp36",   0x41030A10),
    @("The Twelve",               "the_twelve",               "public",     "tp105",  0x41009DCD),
    @("Gatekeeper's Grove",       "gatekeepers_grove",        "public",     "tp36",   0x4104FE52),
    @("The Portable Hole",        "the_portable_hole",        "public",     "tp36",   0x4100AD5C),
    @("The Necropolis",           "the_necropolis",           "condensed",  "tp36",   0x41030A0C),
    @("Vale of Twilight",         "vale_of_twilight",         "condensed",  "tp36",   0x41030A0D),
    @("Sands of Menechtarun",     "sands_of_menechtarun",     "condensed",  "tp36",   0x41030A08),
    @("Restless Isles",           "restless_isles",           "condensed",  "tp36",   0x41030A09),
    @("Gianthold",                "gianthold",                "condensed",  "tp36",   0x41030A0B),

    # --- Priority 1/2: Sharn Docks Boarding Pass & Official 105x105 Expansion/Area Circular Vignettes ---
    @("Sharn Cliffside Docks",    "sharn_cliffside_docks",    "public",     "obj105", 0x4104B46B),
    @("Myth Drannor",             "myth_drannor",             "condensed",  "artfile", "myth_drannor.png"),
    @("The Darklake",             "the_darklake",             "condensed",  "vig105", 0x4106145C),
    @("Lamordia",                 "lamordia",                 "condensed",  "vig105", 0x4105DBAE),
    @("Barovia",                  "barovia",                  "condensed",  "vig105", 0x41042421),
    @("Isle of Dread",            "isle_of_dread",            "condensed",  "obj105_jungle", 0x41054BCD),
    @("Keep on the Borderlands",  "keep_on_the_borderlands",  "condensed",  "artfile", "keep_on_the_borderlands.png"),
    @("Wheloon",                  "wheloon",                  "condensed",  "artfile", "wheloon.png"),
    @("Storm Horns",              "storm_horns",              "wilderness", "vig105", 0x4103AFA4),
    @("Sharn",                    "sharn",                    "public",     "artfile", "sharn.png"),
    @("The Cogs",                 "the_cogs",                 "condensed",  "vig105", 0x410478FB),
    @("Thunderholme",             "thunderholme",             "condensed",  "obj105_fire", 0x41060857),

    # --- Priority 2: Official 105x105 Clean Adventure Pack & Public Hub Medallions ---
    @("Sorrowdusk Isle",          "sorrowdusk_isle",          "condensed",  "vig105", 0x4102B4E6),
    @("Tangleroot Gorge",         "tangleroot_gorge",         "condensed",  "vig105", 0x4102B4E8),
    @("Ruins of Threnal",         "ruins_of_threnal",         "condensed",  "vig105", 0x4102B4DE),
    @("Reaver's Refuge",          "reavers_refuge",           "condensed",  "vig105", 0x4102B4DA),
    @("Delera's Graveyard",       "deleras_graveyard",        "public",     "vig105", 0x4102B4D2),
    @("The Catacombs",            "the_catacombs",            "public",     "vig105", 0x4102B447),
    @("Cannith Manufactury",      "cannith_manufactury",      "condensed",  "vig105", 0x41030593),
    @("Steam Tunnels",            "steam_tunnels",            "condensed",  "vig105", 0x4102B4E2),
    @("Lordsmarch Plaza",         "lordsmarch_plaza",         "public",     "vig105", 0x4102E895),
    @("Tower of the Twelve",      "tower_of_the_twelve",      "public",     "vig105", 0x4102F7C6),
    @("Inspired Quarter",         "inspired_quarter",         "condensed",  "vig105", 0x4102C19F),
    @("The Red Fens",             "the_red_fens",             "wilderness", "vig105", 0x4102D083),
    @("Shavarath (Amrath)",       "shavarath_amrath",         "condensed",  "vig105", 0x4102B4E4),
    @("Three-Barrel Cove",        "three_barrel_cove",        "condensed",  "vig105_left", 0x4102B4EA),
    @("The High Road",            "the_high_road",            "wilderness", "vig105", 0x4103AB33),
    @("King's Forest",            "kings_forest",             "wilderness", "vig105", 0x410390A6),
    @("Eveningstar",              "eveningstar",              "public",     "vig105", 0x41031FD4),
    @("Eveningstar Cavern",       "eveningstar_cavern",       "public",     "vig105", 0x41032B38),
    @("Sschindylryn",             "sschindylryn",             "wilderness", "vig105", 0x41032B27),
    @("__Guild_Airship__",        "guild_airship",            "airship",    "vig105_wide", 0x4103E6F7),
    @("Hall of Heroes",           "hall_of_heroes",           "public",     "vig105_wide", 0x4103DC49),
    @("Hall of Heroes (FR)",      "hall_of_heroes_fr",        "public",     "vig105_wide", 0x4103DC4A),
    @("Korthos",                  "korthos",                  "condensed",  "vig105", 0x4102949C),
    @("Cerulean Hills",           "cerulean_hills",           "wilderness", "vig105", 0x4102BF21),
    @("Searing Heights",          "searing_heights",          "wilderness", "vig105", 0x41054330),
    @("Black Anvil Forest",       "black_anvil_forest",       "wilderness", "vig105_wide", 0x4102C62A),

    # --- Priority 2b: Official Crisp Modern Pack Emblems (where 36x36 emblem pops better than dark cavern vignette) ---
    @("Morgrave University",      "morgrave_university",      "condensed",  "gp36",   0x410596DB),
    @("Temple of Elemental Evil", "temple_of_elemental_evil", "public",     "gp36",   0x41059311),
    @("Saltmarsh",                "saltmarsh",                "condensed",  "gp36",   0x41059318),
    @("The Feywild",              "the_feywild",              "condensed",  "gp36",   0x4105930C),
    @("Court of the Wild Hunt",   "court_of_the_wild_hunt",   "public",     "gp36",   0x4105930F),
    @("Tethyamar",                "tethyamar",                "public",     "gp36",   0x4105930B),

    # --- Priority 3: Iconic Official DDO Monster / Companion Pet Portraits ---
    @("The Underdark",            "the_underdark",            "wilderness", "sq36",   0x4103201F),
    @("The Demonweb",             "the_demonweb",             "wilderness", "sq36",   0x4103202B),
    @("Spinner's Prison",         "spinners_prison",          "public",     "sq36",   0x4103B0F6),
    @("Waterworks",               "waterworks",               "condensed",  "sq36",   0x4103390F),
    @("The Subterrane",           "the_subterrane",           "condensed",  "sq36",   0x4103B2A9),

    # --- Priority 4: Painterly DDO-Style Medallion & Official Cottage Interior ---
    @("Ataraxia's Haven",         "ataraxias_haven",          "wilderness", "artfile", "ataraxias_haven.png"),
    @("Hut from Beyond",          "hut_from_beyond",          "public",     "vig105", 0x4104CDC5)
)

$previewList = New-Object 'System.Collections.Generic.List[System.Tuple[string,string,string,System.Drawing.Bitmap]]'
try {
    foreach ($sp in $specs) {
        $id = $sp[0]; $fname = $sp[1]; $ntype = $sp[2]; $mode = $sp[3]; $arg = $sp[4]
        if ($mode -eq "custom") {
            $outBmp = [AtlasSpriteBuilder]::RenderCustomEmblem([string]$arg)
        } elseif ($mode -eq "artfile") {
            $srcBmp = [System.Drawing.Bitmap]::FromFile((Join-Path $srcArtDir ([string]$arg)))
            $outBmp = [AtlasSpriteBuilder]::ProcessDatTexture($srcBmp, "artfile")
            $srcBmp.Dispose()
        } else {
            $rawBytes = $surf.ReadDid($fs, [uint32]$arg)
            $srcBmp   = [AtlasDatReader]::DecodeTexture41($rawBytes)
            if ($null -eq $srcBmp) { throw "Failed to decode 0x$($arg.ToString('X8')) for $id" }
            $outBmp = [AtlasSpriteBuilder]::ProcessDatTexture($srcBmp, $mode)
            $srcBmp.Dispose()
        }
        $cwebp = Join-Path $PSScriptRoot ".tools\cwebp.exe"
        if (Test-Path $cwebp) {
            $tmpPng = Join-Path ([IO.Path]::GetTempPath()) ("atlas_" + $fname + ".png")
            $outBmp.Save($tmpPng, [System.Drawing.Imaging.ImageFormat]::Png)
            $outPath = Join-Path $outDir ($fname + ".webp")
            & $cwebp -quiet -q 84 -alpha_q 95 $tmpPng -o $outPath
            Remove-Item -Force -ErrorAction SilentlyContinue $tmpPng
        } else {
            $outPath = Join-Path $outDir ($fname + ".png")
            $outBmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
        }
        $previewList.Add([Tuple]::Create($id, $fname, $ntype, $outBmp))
    }
    if (-not [string]::IsNullOrWhiteSpace($PreviewOutPath)) {
        [AtlasSpriteBuilder]::BuildVerificationSheet($previewList, $PreviewOutPath)
        Write-Host ("Preview sheet saved to {0}" -f $PreviewOutPath)
    }
    Write-Host ("Exported {0} circular 96x96 sprites to {1}" -f $previewList.Count, $outDir)
} finally {
    $fs.Dispose()
    foreach ($it in $previewList) { $it.Item4.Dispose() }
}
