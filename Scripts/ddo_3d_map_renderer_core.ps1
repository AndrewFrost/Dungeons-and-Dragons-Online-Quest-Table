# Unified Self-Contained DDO 3D Map Renderer, Coverage Auditor & QA Core Library
# Zero external scratch/-ArtDir dependencies. Reads all 4 DDO regions (client_cell_1..4.dat,
# client_map_1..4.dat, client_general.dat, client_gamelogic.dat, client_local_English.dat,
# client_mesh.dat, client_surface.dat, client_highres.dat, client_highres_aux_*.datx).
#
# Dot-source this file from Scripts/build_all_hires_maps.ps1:
#   . (Join-Path $PSScriptRoot "ddo_3d_map_renderer_core.ps1")

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Web.Extensions

$script:CoreRepoRoot = Split-Path -Parent $PSScriptRoot
$script:CwebpExePath = Join-Path $PSScriptRoot ".tools\cwebp.exe"

function Resolve-DdoInstallDir {
    param([string]$DdoDir = "")
    if ($DdoDir -and (Test-Path (Join-Path $DdoDir "client_gamelogic.dat"))) { return $DdoDir }
    foreach ($cand in @(
        "C:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
        "D:\Program Files (x86)\StandingStoneGames\Dungeons & Dragons Online",
        "C:\Program Files\StandingStoneGames\Dungeons & Dragons Online",
        "D:\Program Files\StandingStoneGames\Dungeons & Dragons Online"
    )) {
        if (Test-Path (Join-Path $cand "client_gamelogic.dat")) { return $cand }
    }
    throw "Could not find DDO installation (client_gamelogic.dat). Pass -DdoDir '<path>'."
}

function Convert-PngToWebP {
    param(
        [Parameter(Mandatory=$true)][string]$PngPath,
        [Parameter(Mandatory=$true)][string]$WebpPath,
        [int]$Quality = 84,
        [int]$Method = 5,
        [int]$MaxSizeKB = 2800,
        [int]$FallbackMaxSide = 2400,
        [switch]$KeepPng
    )
    if (-not (Test-Path $script:CwebpExePath)) {
        throw "Missing cwebp.exe at $script:CwebpExePath"
    }
    $outDir = Split-Path -Parent $WebpPath
    if ($outDir -and -not (Test-Path $outDir)) { New-Item -ItemType Directory -Force -Path $outDir | Out-Null }

    $runCwebp = {
        param([string]$srcPng, [string]$dstWebp, [int]$q, [int]$m)
        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = $script:CwebpExePath
        $psi.Arguments = "-quiet -q $q -m $m -sharp_yuv -af -mt `"$srcPng`" -o `"$dstWebp`""
        $psi.UseShellExecute = $false
        $psi.RedirectStandardError = $true
        $psi.CreateNoWindow = $true
        $proc = $null
        try {
            $proc = [System.Diagnostics.Process]::Start($psi)
            $err = $proc.StandardError.ReadToEnd()
            $proc.WaitForExit()
            return @{ code = $proc.ExitCode; err = $err }
        } finally {
            if ($proc) { $proc.Dispose() }
        }
    }

    $r1 = & $runCwebp $PngPath $WebpPath $Quality $Method
    $needResize = ($r1.code -ne 0 -or -not (Test-Path $WebpPath))
    if (-not $needResize -and $MaxSizeKB -gt 0) {
        $kb = (Get-Item $WebpPath).Length / 1KB
        if ($kb -gt $MaxSizeKB) {
            # Step 1 fallback: quality step-down to 78
            $r2 = & $runCwebp $PngPath $WebpPath ([Math]::Min(78, $Quality - 4)) $Method
            if ($r2.code -eq 0 -and (Test-Path $WebpPath)) {
                $kb2 = (Get-Item $WebpPath).Length / 1KB
                if ($kb2 -gt $MaxSizeKB) { $needResize = $true }
            } else { $needResize = $true }
        }
    }
    if ($needResize) {
        # Step 2 fallback: cleanly downscale PNG to FallbackMaxSide and encode at q=78
        $tmpPng = [IO.Path]::ChangeExtension($PngPath, ".fb.png")
        $img = $null; $bmp = $null; $g = $null
        try {
            $img = [System.Drawing.Image]::FromFile($PngPath)
            $sc = [Math]::Min(1.0, $FallbackMaxSide / [double][Math]::Max($img.Width, $img.Height))
            $nw = [Math]::Max(256, [int][Math]::Round($img.Width * $sc))
            $nh = [Math]::Max(256, [int][Math]::Round($img.Height * $sc))
            $bmp = New-Object System.Drawing.Bitmap($nw, $nh, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
            $g = [System.Drawing.Graphics]::FromImage($bmp)
            $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $g.DrawImage($img, 0, 0, $nw, $nh)
            $g.Dispose(); $g = $null
            $img.Dispose(); $img = $null
            $bmp.Save($tmpPng, [System.Drawing.Imaging.ImageFormat]::Png)
            $bmp.Dispose(); $bmp = $null
            $r3 = & $runCwebp $tmpPng $WebpPath 78 $Method
            if ($r3.code -ne 0 -or -not (Test-Path $WebpPath)) {
                throw "cwebp fallback failed ($($r3.code)) for $PngPath : $($r3.err)"
            }
        } finally {
            if ($g) { $g.Dispose() }
            if ($bmp) { $bmp.Dispose() }
            if ($img) { $img.Dispose() }
            if (Test-Path $tmpPng) { Remove-Item -Force $tmpPng }
        }
    }
    if (-not $KeepPng -and (Test-Path $PngPath)) {
        Remove-Item -Force $PngPath
    }
}

function Make-CleanSlug {
    param([string]$Text)
    if (-not $Text) { return "unknown" }
    $s = $Text.ToLowerInvariant() -replace "['\u2019]", "" -replace "[^a-z0-9]+", "_"
    return $s.Trim('_')
}

function Normalize-DdoName {
    param([string]$Text)
    if (-not $Text) { return "" }
    $s = $Text -replace '\[[^\]]+\]', '' -replace '\((?:Epic|Heroic|Legendary)\)', ''
    $s = $s -replace '^(?:Legendary|Epic)\s+', ''
    $s = $s.ToLowerInvariant() -replace "['\u2019]", ""
    $s = [regex]::Replace($s, '[^a-z0-9]+', ' ').Trim()
    $s = $s -replace '^the\s+', ''
    return $s
}

if (-not ("DdoMapCoreEngine" -as [type])) {
    $decPath = Join-Path $PSScriptRoot "ddo_dat_decoder.ps1"
    $decSrc  = [IO.File]::ReadAllText($decPath, [Text.Encoding]::UTF8)
    $dcs0 = $decSrc.IndexOf("using System;")
    $dcs1 = $decSrc.IndexOf("'@", $dcs0)
    $datBaseCs = $decSrc.Substring($dcs0, $dcs1 - $dcs0)

    $coreCs = @"
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
"@ + "`n" + $datBaseCs + @'

// ============================================================================
// [RETIREMENT_FLAG] Baked-in Compass Rose & Scale Bar elements are permanently
// retired for all basemap renders (Hub, Wilderness & Quest). All .webp outputs
// stay 100% HUD-free so the UI renders a toggleable side-by-side SVG overlay
// (render_Map_Compass_Scale_Overlay_SVG) and downloads can stamp them on demand
// via <canvas> without duplicating stored map files.
// ============================================================================
// 1. Self-Contained Texture, Material, Terrain, Mesh06, Env01 & Havok66 Layer
// ============================================================================

public class Tex2DFS {
    public int W, H;
    public byte[] RGBA; // R,G,B,A
    public bool HasAlpha;
    public bool IsDxt1Cutout;
}

public class MatInfoFS {
    public Tex2DFS Diffuse, Normal, Specular, Emissive;
    public bool AlphaTest;
}

public class SubMeshFS {
    public float[] Pos;
    public float[] UV;
    public uint[] VCol;
    public ushort[] Indices;
    public MatInfoFS Mat;
}

public class TerrainLayerFS {
    public uint LayerId;
    public string Name;
    public uint Tex40;
    public double ScaleX = 0.1, ScaleY = 0.1;
    public double TintR = 1.0, TintG = 1.0, TintB = 1.0;
    public Tex2DFS Tex;
}

public class EnvCellSub01 {
    public uint Mat31Did;
    public float[] Pos;
    public float[] Norm;
    public float[] UV;
    public ushort[] Tris;
}

public class EnvCellMesh01 {
    public float[] Pos;
    public ushort[] Tris;
    public List<uint> Mat31Dids = new List<uint>();
    public List<EnvCellSub01> VisualSubs = new List<EnvCellSub01>();
    public float MinZ, MaxZ;
}

public class DungeonLightPt {
    public double X, Y, Z, Range, Falloff, R, G, B, Gain;
}

public class GameMapConfig78 {
    public uint Did78;
    public uint Map41Did;
    public int BlockOffsetX, BlockOffsetY;
    public int PixelOffsetX, PixelOffsetY;
    public double Scale = 1.5;
    public bool FogOfWar;
}

public class AreaAuditInfo {
    public uint AreaDid70;
    public uint AreaDid79;
    public string Name;
    public bool IsPublic;
    public bool CanWarp;
    public uint ExtMap78;
    public uint IntMap78;
    public uint Game2Map78;
    public uint Game3Map78;
    public uint Game4Map78;
    public int Region;
    public List<uint> Landblocks = new List<uint>(); // packed (reg<<16)|(bx<<8)|by
    public int TerrainBlockCount;
    public int InteriorBlockCount;
    public int TotalEnvCells;
    public int PinCount;
    public double ZMin = 1e9, ZMax = -1e9;
    public double SpanX, SpanY;
    public int MinBx = 999, MaxBx = -1, MinBy = 999, MaxBy = -1;
    public uint BestInteriorBlockDid;
    public int BestInteriorCellCount;
    public int ComponentCount;
    public double MaxComponentGapM;
    public double VerticalOverlapRatio;
    public string RecommendedPolicy;
}

public class QuestAuditRecord {
    public string QuestName;
    public string Slug;
    public uint QuestDid79;
    public uint DestAreaDid70;
    public string AreaName;
    public int Region;
    public uint PrimaryBlockDid;
    public int BlockCount;
    public int TerrainBlocks;
    public int EnvCells;
    public int PinCount;
    public double ZSpan;
    public double SpanX, SpanY;
    public int Components;
    public double MaxCompGapM;
    public double OverlapRatio;
    public string Policy;
    public string Status; // OK, SHARED_AREA, NO_DEST, NO_GEOM
    public uint Map41Did;
    public uint Map78Did;
}

public class OutdoorRenderSpec {
    public string Key, Label, Slug, ZoneType, ParentHub;
    public int Region = 1;
    public int Bx0, Bx1, By0, By1;
    public uint AreaDid70;
    public uint Map41Did;
    public int MapOrigBx, MapOrigBy;
    public double MapOrigPxX, MapOrigPxY, MapPxPerM = 1.5;
    public double WaterZ = double.NaN;
    public double WaterMinX = -1e9, WaterMaxX = 1e9, WaterMinY = -1e9, WaterMaxY = 1e9;
    public double LavaZ = double.NaN, LavaCx = 0.0, LavaCy = 0.0, LavaRad = 0.0;
    public double MinEntityZ = -200.0, MaxEntityZ = 1400.0, MinTerrainZ = -200.0, MaxWalkZ = double.NaN;
    public bool IsSkyHub = false;
    public double CanopyCutAboveGround = 3.6;
    public double CanopyMaxGroundZ = 1e9;
    public int MaxSidePx = 3200;
    public double TargetPxPerM = 5.0; // 0.20 m/px super-hi-res default!
    public double CellM = 2.0;
    public bool AutoCropToPlayable = true;
    public string OutPngPath;
    public double[][] ExtraSeedsWorld;
    public uint[] AllowedLandblocks; // optional packed (reg<<16)|(bx<<8)|by list to prevent outlier boxes from scanning unrelated areas!
    public int NavCellPxOverride = 0; // optional exact NavGrid cellSize override (in SVG px)
    public double MaxDeckAboveTerrain = 45.0; // max height above terrain (and allows chasm decks >60m when terrain Z is void)
    public double[] ExcludedWorldBox; // optional [minX, maxX, minY, maxY] world-meter enclosure sealed off from NavGrid & playable flood-fill (e.g. embedded Public Camp inside a Wilderness)
}

public class OutdoorPinOut {
    public string Name, Kind;
    public uint NoteType;
    public double Mx, My, Mz, U, V, DispU, DispV;
    public bool Snapped;
}

public class OutdoorBakeResult {
    public string Key, Label, Slug, ZoneType, ParentHub, OutPngPath;
    public int Region, Width, Height, OrigW, OrigH, CellSize, Cols, Rows;
    public double Ax, BxC, Ay, ByC, ZBase, ZStep, MinZ, MaxZ;
    public double PxPerM;
    public int WalkableCells, TotalPins, UnreachablePins;
    public List<string> GridRows = new List<string>();
    public List<string> ZRows = new List<string>();
    public List<string> ZTopRows = new List<string>();
    public List<OutdoorPinOut> Pins = new List<OutdoorPinOut>();
    public List<string> QaWarnings = new List<string>();
}

public class QuestCompletionConditionInfo {
    public int Index;
    public string EventId = "";
    public string SourceKeyword = "";
    public string ProgressOverride = "";
    public int Count = 1;
    public string RevealedBy = "";
    public bool IsHidden = false;
    public bool IsAbandoned = false;
    public string NodeId = "";
    public string Label = "";
}

public class QuestProgressionInfo {
    public uint Did79;
    public string QuestName = "";
    public uint DestAreaDid70;
    public string TeleportDest = "";
    public bool Sequential = false;
    public bool MustFulfillAll = true;
    public string Archetype = "explore_only";
    public List<QuestCompletionConditionInfo> Conditions = new List<QuestCompletionConditionInfo>();
}

public class QuestMechanicsSummary {
    public int LockedDoors;
    public int LeverGates;
    public int EncounterGates;
    public int TrapSystems;
    public int SecretDoors;
    public List<int> LockDCs = new List<int>();
    public List<string> TrapTypes = new List<string>();
}

public class InteriorRenderSpec {
    public string Key, Label, Slug, ParentHub, AreaName;
    public int Level;
    public int Region = 1;
    public uint AreaDid70;
    public uint[] BlockDids; // 1 or more 0x802RXXYY blocks
    public bool IsHubMode = false;
    public bool IsWaveArena = false;
    public string SpawnTelepad = "";
    public QuestProgressionInfo Progression = null;
    public string[] WikiObjectives = null;
    public int[] WikiLockDCs = null;
    public int WikiSearchDC = 0;
    public bool SkipImageRender = false;
    public int MaxSidePx = 3072;
    public double TargetPxPerM = 5.0; // 0.20 m/px super-hi-res default!
    public string OutPngDir;
    public string OutBasePngPath;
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
    public List<string> RequiresAny = new List<string>();
    public int RequiresCount = 0;
    public List<string> Unlocks = new List<string>();
    public int[] EdgeBlock;
    public List<int[]> EdgeBlocks = new List<int[]>();
    public bool CanOpenLock = false;
    public int LockDC = 0;
    public bool CanSearch = false;
    public int SearchDC = 0;
    public string RuneStat = "";
    public int RuneDC = 0;
    public string TargetDoorId;
}

public class TeleportLinkOut {
    public string Id, Label, ShortTag, Color, Kind, Note;
    public int FromCell, ToCell;
    public double FromU, FromV, ToU, ToV, CostSec, CurveOffset;
    public bool OneWay;
    public string GateDoorId;
}

public class FloorSliceOut {
    public string Id, Label, ImagePngPath, ImageRelWebp;
    public double ZMin, ZMax;
}

public class InteriorBakeResult {
    public string Key, Label, Slug, ParentHub, AreaName, OutBasePngPath, ImageRelWebp;
    public int Region, Level, Width, Height, PixelW, PixelH;
    public double Scale, ZMin, ZMax, CoveragePct, MeanLuma;
    public bool IsMultiPocket, IsMultiFloor, IsHubMode;
    public int StaticDoors, SecretDoors, Ladders, WaterVolumes, ScriptLinks, Traps, Shrines, ChestHints;
    public bool SpawnVerified = false;
    public string SpawnLabel = "";
    public string CompletionArchetype = "";
    public string RouteConfidence = "";
    public bool CompletionSequential = false;
    public bool CompletionMustFulfillAll = true;
    public QuestMechanicsSummary Mechanics = new QuestMechanicsSummary();
    public List<QuestCompletionConditionInfo> CompletionConditions = new List<QuestCompletionConditionInfo>();
    public List<DungeonCellOut> Cells = new List<DungeonCellOut>();
    public List<DungeonNodeOut> Nodes = new List<DungeonNodeOut>();
    public List<TeleportLinkOut> TeleportLinks = new List<TeleportLinkOut>();
    public List<FloorSliceOut> Floors = new List<FloorSliceOut>();
    // Hub-mode NavGrid fields (populated when IsHubMode == true for subterranean hubs!)
    public int CellSize, Cols, Rows;
    public double Ax, BxC, Ay, ByC, ZBase, ZStep;
    public List<string> GridRows = new List<string>();
    public List<string> ZRows = new List<string>();
    public List<OutdoorPinOut> HubPins = new List<OutdoorPinOut>();
    public List<string> QaWarnings = new List<string>();
}

public class DdoMapCoreEngine : IDisposable {
    public string DdoDir;
    public DdoDatEngine Eng;
    public DdoDatArchive Gen, GameLogic, LocalEng, MeshDat, SurfDat, HighResDat;
    public List<DdoDatArchive> HighResAux = new List<DdoDatArchive>();
    public Dictionary<int, DdoDatArchive> CellByReg = new Dictionary<int, DdoDatArchive>();
    public Dictionary<int, DdoDatArchive> MapByReg  = new Dictionary<int, DdoDatArchive>();

    public FileStream GenFs, GlFs, LocFs, MeshFs, SurfFs, HrFs;
    public List<FileStream> HrAuxFs = new List<FileStream>();
    public Dictionary<int, FileStream> CellFsByReg = new Dictionary<int, FileStream>();
    public Dictionary<int, FileStream> MapFsByReg  = new Dictionary<int, FileStream>();

    private Dictionary<uint, Tex2DFS> _texCache = new Dictionary<uint, Tex2DFS>();
    private Dictionary<uint, MatInfoFS> _matCache = new Dictionary<uint, MatInfoFS>();
    private Dictionary<uint, EnvCellMesh01> _envCache = new Dictionary<uint, EnvCellMesh01>();
    private Dictionary<uint, List<SubMeshFS>> _entMeshCache = new Dictionary<uint, List<SubMeshFS>>();
    private Dictionary<uint, List<Tuple<float[], ushort[]>>> _havokCache = new Dictionary<uint, List<Tuple<float[], ushort[]>>>();
    private Dictionary<uint, List<Tuple<float[], ushort[]>>> _havokPhysCache = new Dictionary<uint, List<Tuple<float[], ushort[]>>>();
    private Dictionary<int, Dictionary<uint, TerrainLayerFS>> _terrainByReg = new Dictionary<int, Dictionary<uint, TerrainLayerFS>>();
    private List<DdoMapPin> _allPins;

    static readonly string Z_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const double VOID_Z = -5000.0;

    public static DdoMapCoreEngine Open(string ddoDir) {
        var core = new DdoMapCoreEngine { DdoDir = ddoDir };
        try {
            core.Eng = DdoDatEngine.Open(ddoDir, true);
            core.Gen = core.Eng.General;
            core.GameLogic = core.Eng.GameLogic;
            core.LocalEng = core.Eng.LocalEnglish;
            core.MeshDat = DdoDatArchive.Open(Path.Combine(ddoDir, "client_mesh.dat"));
            core.SurfDat = DdoDatArchive.Open(Path.Combine(ddoDir, "client_surface.dat"));
            core.HighResDat = DdoDatArchive.Open(Path.Combine(ddoDir, "client_highres.dat"));

            foreach (string aux in Directory.GetFiles(ddoDir, "client_highres_aux_*.datx").OrderBy(x => x)) {
                var ad = DdoDatArchive.Open(aux);
                core.HighResAux.Add(ad);
                core.HrAuxFs.Add(File.Open(aux, FileMode.Open, FileAccess.Read, FileShare.ReadWrite));
            }
            for (int r = 1; r <= 4; r++) {
                string cp = Path.Combine(ddoDir, "client_cell_" + r + ".dat");
                if (File.Exists(cp)) {
                    core.CellByReg[r] = (core.Eng != null && core.Eng.Cells != null && r - 1 < core.Eng.Cells.Length && core.Eng.Cells[r - 1] != null)
                        ? core.Eng.Cells[r - 1]
                        : DdoDatArchive.Open(cp);
                    core.CellFsByReg[r] = new FileStream(cp, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, 65536);
                }
                string mp = Path.Combine(ddoDir, "client_map_" + r + ".dat");
                if (File.Exists(mp)) {
                    core.MapByReg[r] = DdoDatArchive.Open(mp);
                    core.MapFsByReg[r] = new FileStream(mp, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, 65536);
                }
            }
            core.GenFs  = File.Open(core.Gen.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            core.GlFs   = File.Open(core.GameLogic.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            core.LocFs  = File.Open(core.LocalEng.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            core.MeshFs = File.Open(core.MeshDat.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            core.SurfFs = File.Open(core.SurfDat.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            core.HrFs   = File.Open(core.HighResDat.ArchivePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            return core;
        } catch {
            core.Dispose();
            throw;
        }
    }

    public void Dispose() {
        if (GenFs != null) GenFs.Dispose();
        if (GlFs != null) GlFs.Dispose();
        if (LocFs != null) LocFs.Dispose();
        if (MeshFs != null) MeshFs.Dispose();
        if (SurfFs != null) SurfFs.Dispose();
        if (HrFs != null) HrFs.Dispose();
        foreach (var fs in HrAuxFs) fs.Dispose();
        foreach (var fs in CellFsByReg.Values) fs.Dispose();
        foreach (var fs in MapFsByReg.Values) fs.Dispose();
    }

    public void ClearAssetCaches() {
        // Soft cache cap: preserve warm shared textures/meshes across zones until caches grow large (~512 MB budget)
        bool overBudget = (_texCache.Count > 600 || _envCache.Count > 2400 || _entMeshCache.Count > 2400 || GC.GetTotalMemory(false) > 750L * 1024 * 1024);
        if (!overBudget) return;
        _texCache.Clear();
        _matCache.Clear();
        _envCache.Clear();
        _entMeshCache.Clear();
        _havokCache.Clear();
        _havokPhysCache.Clear();
        foreach (var regTbl in _terrainByReg.Values) {
            foreach (var ldef in regTbl.Values) ldef.Tex = null;
        }
    }

    public static void CountBlockCellsAndLinks(byte[] blk, int reg, int bx, int by, out int cHit, out int linkHit) {
        cHit = 0; linkHit = 0;
        if (blk == null || blk.Length < 48) return;
        byte rB = (byte)reg, xB = (byte)bx, yB = (byte)by;
        int len48 = blk.Length - 48;
        for (int i = 0; i < len48; i++) {
            if (((blk[i] & 0x9F) == 0x1B) && blk[i + 1] == rB && blk[i + 2] == xB && blk[i + 3] == yB) { cHit++; i += 20; }
        }
        int len6 = blk.Length - 6;
        for (int k = 0; k < len6; k++) {
            if (blk[k] == 76 && blk[k + 1] == 105 && blk[k + 2] == 110 && blk[k + 3] == 107 && blk[k + 4] == 32 && blk[k + 5] == 91) linkHit++;
        }
    }

    // ---- Surface & Texture Decoding (DXT1, DXT3, DXT5, BGRA, BGR, A8, JPEG/PNG) ----
    static void UnpackRgb565(ushort c, out int r, out int g, out int b) {
        r = ((c >> 11) & 31) * 255 / 31;
        g = ((c >> 5) & 63) * 255 / 63;
        b = (c & 31) * 255 / 31;
    }

    public static Tex2DFS DecodeSurface(byte[] raw) {
        if (raw == null || raw.Length < 28) return null;
        int w = BitConverter.ToInt32(raw, 8);
        int h = BitConverter.ToInt32(raw, 12);
        uint fmt = BitConverter.ToUInt32(raw, 16);
        int dlen = BitConverter.ToInt32(raw, 20);
        int off = 24;

        // Native JPEG or PNG embedded map
        if (off + 4 <= raw.Length && ((raw[off] == 0xFF && raw[off + 1] == 0xD8) || (raw[off] == 0x89 && raw[off + 1] == 0x50))) {
            int len = (dlen > 0 && off + dlen <= raw.Length) ? dlen : (raw.Length - off);
            try {
                using (var ms = new MemoryStream(raw, off, len))
                using (var bmp = new Bitmap(ms)) {
                    int bw = bmp.Width, bh = bmp.Height;
                    var rgba = new byte[bw * bh * 4];
                    var bd = bmp.LockBits(new Rectangle(0, 0, bw, bh), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
                    byte[] tmp = new byte[bd.Stride * bh];
                    Marshal.Copy(bd.Scan0, tmp, 0, tmp.Length);
                    bmp.UnlockBits(bd);
                    for (int y = 0; y < bh; y++) {
                        int srow = y * bd.Stride, drow = y * bw * 4;
                        for (int x = 0; x < bw; x++) {
                            rgba[drow + x*4]     = tmp[srow + x*4 + 2];
                            rgba[drow + x*4 + 1] = tmp[srow + x*4 + 1];
                            rgba[drow + x*4 + 2] = tmp[srow + x*4];
                            rgba[drow + x*4 + 3] = tmp[srow + x*4 + 3];
                        }
                    }
                    return new Tex2DFS { W = bw, H = bh, RGBA = rgba, HasAlpha = false };
                }
            } catch { return null; }
        }

        if (w <= 0 || h <= 0 || w > 4096 || h > 4096) return null;
        byte[] outRgba = new byte[w * h * 4];
        bool hasAlpha = false, isDxt1Cutout = false;

        if (fmt == 0x31545844u) { // DXT1
            int bxCnt = Math.Max(1, (w + 3) / 4), byCnt = Math.Max(1, (h + 3) / 4);
            if (off + bxCnt * byCnt * 8 > raw.Length) return null;
            int[] cr = new int[4], cg = new int[4], cb = new int[4], ca = new int[4];
            int p = off;
            for (int by = 0; by < byCnt; by++) {
                for (int bx = 0; bx < bxCnt; bx++) {
                    ushort c0 = BitConverter.ToUInt16(raw, p);
                    ushort c1 = BitConverter.ToUInt16(raw, p + 2);
                    uint bits = BitConverter.ToUInt32(raw, p + 4);
                    p += 8;
                    UnpackRgb565(c0, out cr[0], out cg[0], out cb[0]); ca[0] = 255;
                    UnpackRgb565(c1, out cr[1], out cg[1], out cb[1]); ca[1] = 255;
                    if (c0 > c1) {
                        cr[2] = (2*cr[0] + cr[1]) / 3; cg[2] = (2*cg[0] + cg[1]) / 3; cb[2] = (2*cb[0] + cb[1]) / 3; ca[2] = 255;
                        cr[3] = (cr[0] + 2*cr[1]) / 3; cg[3] = (cg[0] + 2*cg[1]) / 3; cb[3] = (cb[0] + 2*cb[1]) / 3; ca[3] = 255;
                    } else {
                        cr[2] = (cr[0] + cr[1]) / 2; cg[2] = (cg[0] + cg[1]) / 2; cb[2] = (cb[0] + cb[1]) / 2; ca[2] = 255;
                        cr[3] = 0; cg[3] = 0; cb[3] = 0; ca[3] = 0;
                    }
                    for (int py = 0; py < 4; py++) {
                        int dy = by * 4 + py; if (dy >= h) continue;
                        for (int px = 0; px < 4; px++) {
                            int dx = bx * 4 + px; if (dx >= w) continue;
                            int code = (int)((bits >> (2 * (py * 4 + px))) & 3u);
                            int o = (dy * w + dx) * 4;
                            outRgba[o] = (byte)cr[code]; outRgba[o+1] = (byte)cg[code]; outRgba[o+2] = (byte)cb[code]; outRgba[o+3] = (byte)ca[code];
                            if (ca[code] == 0) { hasAlpha = true; isDxt1Cutout = true; }
                        }
                    }
                }
            }
        } else if (fmt == 0x33545844u) { // DXT3
            int bxCnt = Math.Max(1, (w + 3) / 4), byCnt = Math.Max(1, (h + 3) / 4);
            if (off + bxCnt * byCnt * 16 > raw.Length) return null;
            int[] cr = new int[4], cg = new int[4], cb = new int[4];
            int p = off;
            for (int by = 0; by < byCnt; by++) {
                for (int bx = 0; bx < bxCnt; bx++) {
                    ulong aBits = BitConverter.ToUInt64(raw, p);
                    ushort c0 = BitConverter.ToUInt16(raw, p + 8);
                    ushort c1 = BitConverter.ToUInt16(raw, p + 10);
                    uint bits = BitConverter.ToUInt32(raw, p + 12);
                    p += 16;
                    UnpackRgb565(c0, out cr[0], out cg[0], out cb[0]);
                    UnpackRgb565(c1, out cr[1], out cg[1], out cb[1]);
                    cr[2] = (2*cr[0] + cr[1]) / 3; cg[2] = (2*cg[0] + cg[1]) / 3; cb[2] = (2*cb[0] + cb[1]) / 3;
                    cr[3] = (cr[0] + 2*cr[1]) / 3; cg[3] = (cg[0] + 2*cg[1]) / 3; cb[3] = (cb[0] + 2*cb[1]) / 3;
                    for (int py = 0; py < 4; py++) {
                        int dy = by * 4 + py; if (dy >= h) continue;
                        for (int px = 0; px < 4; px++) {
                            int dx = bx * 4 + px; if (dx >= w) continue;
                            int idx = py * 4 + px;
                            int code = (int)((bits >> (2 * idx)) & 3u);
                            int a4 = (int)((aBits >> (4 * idx)) & 0xFu);
                            int a = a4 * 17;
                            if (a < 250) hasAlpha = true;
                            int o = (dy * w + dx) * 4;
                            outRgba[o] = (byte)cr[code]; outRgba[o+1] = (byte)cg[code]; outRgba[o+2] = (byte)cb[code]; outRgba[o+3] = (byte)a;
                        }
                    }
                }
            }
        } else if (fmt == 0x35545844u) { // DXT5
            int bxCnt = Math.Max(1, (w + 3) / 4), byCnt = Math.Max(1, (h + 3) / 4);
            if (off + bxCnt * byCnt * 16 > raw.Length) return null;
            int[] cr = new int[4], cg = new int[4], cb = new int[4], al = new int[8];
            int p = off;
            for (int by = 0; by < byCnt; by++) {
                for (int bx = 0; bx < bxCnt; bx++) {
                    al[0] = raw[p]; al[1] = raw[p + 1];
                    if (al[0] > al[1]) {
                        for (int k = 1; k <= 6; k++) al[k + 1] = ((7 - k)*al[0] + k*al[1]) / 7;
                    } else {
                        for (int k = 1; k <= 4; k++) al[k + 1] = ((5 - k)*al[0] + k*al[1]) / 5;
                        al[6] = 0; al[7] = 255;
                    }
                    ulong aIdx = (ulong)raw[p+2] | ((ulong)raw[p+3]<<8) | ((ulong)raw[p+4]<<16) |
                                 ((ulong)raw[p+5]<<24) | ((ulong)raw[p+6]<<32) | ((ulong)raw[p+7]<<40);
                    ushort c0 = BitConverter.ToUInt16(raw, p + 8);
                    ushort c1 = BitConverter.ToUInt16(raw, p + 10);
                    uint bits = BitConverter.ToUInt32(raw, p + 12);
                    p += 16;
                    UnpackRgb565(c0, out cr[0], out cg[0], out cb[0]);
                    UnpackRgb565(c1, out cr[1], out cg[1], out cb[1]);
                    cr[2] = (2*cr[0] + cr[1]) / 3; cg[2] = (2*cg[0] + cg[1]) / 3; cb[2] = (2*cb[0] + cb[1]) / 3;
                    cr[3] = (cr[0] + 2*cr[1]) / 3; cg[3] = (cg[0] + 2*cg[1]) / 3; cb[3] = (cb[0] + 2*cb[1]) / 3;
                    for (int py = 0; py < 4; py++) {
                        int dy = by * 4 + py; if (dy >= h) continue;
                        for (int px = 0; px < 4; px++) {
                            int dx = bx * 4 + px; if (dx >= w) continue;
                            int idx = py * 4 + px;
                            int code = (int)((bits >> (2 * idx)) & 3u);
                            int ac = (int)((aIdx >> (3 * idx)) & 7u);
                            int a = al[ac];
                            if (a < 250) hasAlpha = true;
                            int o = (dy * w + dx) * 4;
                            outRgba[o] = (byte)cr[code]; outRgba[o+1] = (byte)cg[code]; outRgba[o+2] = (byte)cb[code]; outRgba[o+3] = (byte)a;
                        }
                    }
                }
            }
        } else if (fmt == 0x15u || fmt == 0x16u) { // A8R8G8B8 / X8R8G8B8 (BGRA bytes)
            if (off + w * h * 4 > raw.Length) return null;
            for (int i = 0; i < w * h; i++) {
                int s = off + i * 4, d = i * 4;
                outRgba[d] = raw[s + 2]; outRgba[d + 1] = raw[s + 1]; outRgba[d + 2] = raw[s];
                byte a = (fmt == 0x15u) ? raw[s + 3] : (byte)255;
                outRgba[d + 3] = a;
                if (a < 250) hasAlpha = true;
            }
        } else if (fmt == 0x14u) { // R8G8B8 (BGR bytes)
            if (off + w * h * 3 > raw.Length) return null;
            for (int i = 0; i < w * h; i++) {
                int s = off + i * 3, d = i * 4;
                outRgba[d] = raw[s + 2]; outRgba[d + 1] = raw[s + 1]; outRgba[d + 2] = raw[s]; outRgba[d + 3] = 255;
            }
        } else if (fmt == 0x1Cu) { // A8
            if (off + w * h > raw.Length) return null;
            for (int i = 0; i < w * h; i++) {
                byte v = raw[off + i];
                int d = i * 4;
                outRgba[d] = v; outRgba[d + 1] = v; outRgba[d + 2] = v; outRgba[d + 3] = v;
            }
            hasAlpha = true;
        } else {
            return null;
        }
        return new Tex2DFS { W = w, H = h, RGBA = outRgba, HasAlpha = hasAlpha, IsDxt1Cutout = isDxt1Cutout };
    }

    public static Bitmap DecodeMap41Bitmap(byte[] raw) {
        if (raw == null || raw.Length < 32) return null;
        int off = 24;
        if ((raw[off] == 0xFF && raw[off + 1] == 0xD8) || (raw[off] == 0x89 && raw[off + 1] == 0x50)) {
            int len = BitConverter.ToInt32(raw, 20);
            if (len <= 0 || off + len > raw.Length) len = raw.Length - off;
            try {
                using (var ms = new MemoryStream(raw, off, len))
                using (var tmp = new Bitmap(ms)) return new Bitmap(tmp);
            } catch { return null; }
        }
        var tx = DecodeSurface(raw);
        if (tx == null) return null;
        var bmp = new Bitmap(tx.W, tx.H, PixelFormat.Format32bppArgb);
        var bd = bmp.LockBits(new Rectangle(0, 0, tx.W, tx.H), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
        byte[] bgra = new byte[tx.W * tx.H * 4];
        for (int i = 0; i < tx.W * tx.H; i++) {
            int o = i * 4;
            bgra[o] = tx.RGBA[o + 2]; bgra[o + 1] = tx.RGBA[o + 1]; bgra[o + 2] = tx.RGBA[o]; bgra[o + 3] = tx.RGBA[o + 3];
        }
        Marshal.Copy(bgra, 0, bd.Scan0, bgra.Length);
        bmp.UnlockBits(bd);
        return bmp;
    }

    public static void SampleTexBilinearRGBA(Tex2DFS t, double u, double v, out double r, out double g, out double b, out double a) {
        u = u - Math.Floor(u);
        v = v - Math.Floor(v);
        double fx = u * t.W - 0.5, fy = v * t.H - 0.5;
        int x0 = (int)Math.Floor(fx), y0 = (int)Math.Floor(fy);
        double wx = fx - x0, wy = fy - y0;
        int ix0 = ((x0 % t.W) + t.W) % t.W, ix1 = (ix0 + 1) % t.W;
        int iy0 = ((y0 % t.H) + t.H) % t.H, iy1 = (iy0 + 1) % t.H;
        int o00 = (iy0 * t.W + ix0) * 4, o10 = (iy0 * t.W + ix1) * 4;
        int o01 = (iy1 * t.W + ix0) * 4, o11 = (iy1 * t.W + ix1) * 4;
        double w00 = (1 - wx) * (1 - wy), w10 = wx * (1 - wy), w01 = (1 - wx) * wy, w11 = wx * wy;
        byte[] d = t.RGBA;
        r = d[o00]*w00 + d[o10]*w10 + d[o01]*w01 + d[o11]*w11;
        g = d[o00+1]*w00 + d[o10+1]*w10 + d[o01+1]*w01 + d[o11+1]*w11;
        b = d[o00+2]*w00 + d[o10+2]*w10 + d[o01+2]*w01 + d[o11+2]*w11;
        a = d[o00+3]*w00 + d[o10+3]*w10 + d[o01+3]*w01 + d[o11+3]*w11;
    }

    public static double SampleSplatBilinear(byte[] mask, int sw, int sh, double lx01, double ly01) {
        double fx = Math.Max(0.0, Math.Min(sw - 1.0, lx01 * (sw - 1.0)));
        double fy = Math.Max(0.0, Math.Min(sh - 1.0, ly01 * (sh - 1.0)));
        int x0 = Math.Min(sw - 2, (int)fx), y0 = Math.Min(sh - 2, (int)fy);
        double wx = fx - x0, wy = fy - y0;
        double v00 = mask[y0 * sw + x0], v10 = mask[y0 * sw + x0 + 1];
        double v01 = mask[(y0 + 1) * sw + x0], v11 = mask[(y0 + 1) * sw + x0 + 1];
        return ((v00*(1-wx) + v10*wx)*(1-wy) + (v01*(1-wx) + v11*wx)*wy) / 255.0;
    }

    public static bool LooksLikeNormalMap(Tex2DFS t) {
        if (t == null || t.W < 8 || t.H < 8) return false;
        long sumR = 0, sumG = 0, sumB = 0; int cnt = 0;
        int step = Math.Max(1, (t.W * t.H) / 256);
        for (int i = 0; i < t.W * t.H; i += step) {
            int o = i * 4;
            sumR += t.RGBA[o]; sumG += t.RGBA[o+1]; sumB += t.RGBA[o+2]; cnt++;
        }
        if (cnt == 0) return false;
        double ar = sumR / (double)cnt, ag = sumG / (double)cnt, ab = sumB / (double)cnt;
        return (ab > 195.0 && ar > 95.0 && ar < 165.0 && ag > 95.0 && ag < 165.0 && ab > ar + 45.0 && ab > ag + 45.0);
    }

    public static void RotateByQuat(double qw, double qx, double qy, double qz, double vx, double vy, double vz, out double rx, out double ry, out double rz) {
        double tx = 2.0 * (qy * vz - qz * vy);
        double ty = 2.0 * (qz * vx - qx * vz);
        double tz = 2.0 * (qx * vy - qy * vx);
        rx = vx + qw * tx + (qy * tz - qz * ty);
        ry = vy + qw * ty + (qz * tx - qx * tz);
        rz = vz + qw * tz + (qx * ty - qy * tx);
    }

    public static bool TryExtractEntityScale(byte[] b21, int start, int end, out double sx, out double sy, out double sz) {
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

    public static bool ShouldSkipVisualEntity(string name) {
        if (string.IsNullOrEmpty(name)) return false;
        string lo = name.ToLowerInvariant();
        if (lo.Contains("invisible") || lo.Contains("collision") || lo.Contains("physics") ||
            (lo.Contains("blocker") && !lo.Contains("rock_blocker") && !lo.Contains("stone_blocker") && !lo.Contains("wall_blocker")) ||
            lo.Contains("barrier") || lo.Contains("clip") || lo.Contains("killplane") || lo.Contains("trigger") ||
            lo.Contains("volume") || lo.Contains("occlud") || lo.Contains("nodraw") || lo.Contains("proxy") ||
            lo.Contains("fx_") || lo.Contains("vfx") || lo.Contains("fog") || lo.Contains("emitter") || lo.Contains("particle") ||
            lo.Contains("sound") || lo.Contains("audio") || lo.Contains("amb_") || lo.Contains("camera") ||
            lo.Contains("cloud") || lo.Contains("skybox") || lo.Contains("skydome") || lo.Contains("sky_dome") || lo.Contains("sky_plane") ||
            lo.Contains("lensflare") || lo.Contains("halo") ||
            lo.Contains("lightray") || lo.Contains("lightband") || lo.Contains("windowglow") || lo.Contains("glow") ||
            lo.Contains("dec_ls_") || lo.Contains("ls_generic") || lo.Contains("frill_killer") || lo.Contains("depthcarve") || lo.Contains("depth_plane") ||
            lo.Contains("mv_dayfile") || lo.Contains("spawn") || lo.Contains("portal_fx") ||
            lo.Contains("dvl_landmark_pipe") ||
            (lo.Contains("light") && !lo.Contains("lighthouse") && !lo.Contains("lantern") && !lo.Contains("street")))
            return true;
        return false;
    }

    public static bool IsWalkableTreeStructure(string name) {
        if (string.IsNullOrEmpty(name)) return false;
        string lo = name.ToLowerInvariant();
        if (lo.Contains("foliage") || lo.Contains("canopy") || lo.Contains("leaf") || lo.Contains("leaves") ||
            lo.Contains("fern") || lo.Contains("flower") || lo.Contains("grass") || lo.Contains("vine"))
            return false;
        return lo.Contains("pixie_tree") || lo.Contains("twisty_trunk") || lo.Contains("twisty_branch") ||
               lo.Contains("twisty_spiral") || lo.Contains("twisty_root") || lo.Contains("twisty_log") ||
               lo.Contains("tree_tunnel") || lo.Contains("treehouse") || lo.Contains("roothouse") ||
               lo.Contains("stump_house") || lo.Contains("great_tree") || lo.Contains("tree_bridge") ||
               lo.Contains("tree_path") || lo.Contains("tree_deck") || lo.Contains("tree_condo") || lo.Contains("tree_pod");
    }

    public static bool IsFoliageEntity(string name) {
        if (string.IsNullOrEmpty(name)) return false;
        if (IsWalkableTreeStructure(name)) return false;
        string lo = name.ToLowerInvariant();
        return lo.Contains("tree") || lo.Contains("bush") || lo.Contains("shrub") || lo.Contains("foliage") ||
               lo.Contains("plant") || lo.Contains("fern") || lo.Contains("vine") || lo.Contains("ivy") ||
               lo.Contains("grass") || lo.Contains("flower") || lo.Contains("hedge") || lo.Contains("palm") ||
               lo.Contains("canopy") || lo.Contains("leaf") || lo.Contains("leaves") || lo.Contains("pine") ||
               lo.Contains("birch") || lo.Contains("willow") || lo.Contains("cypress") || lo.Contains("banyon");
    }

    // ---- Exact Region Terrain Table 0x19000000..0x19000003 Parser (verified 70-byte tail!) ----
    public static Dictionary<uint, TerrainLayerFS> ParseRegionTerrainTable(byte[] b) {
        var map = new Dictionary<uint, TerrainLayerFS>();
        if (b == null || b.Length < 80) return map;
        uint cnt = BitConverter.ToUInt32(b, 4);
        int p = 8;
        for (uint i = 0; i < cnt && p + 75 <= b.Length; i++) {
            uint lid = BitConverter.ToUInt32(b, p); p += 4;
            int slen = b[p++];
            if (slen < 0 || slen > 140 || p + slen + 70 > b.Length) break;
            string nm = Encoding.ASCII.GetString(b, p, slen); p += slen;
            uint tex40 = BitConverter.ToUInt32(b, p + 4);
            float sx = BitConverter.ToSingle(b, p + 8);
            float sy = BitConverter.ToSingle(b, p + 12);
            double tr = 1.0, tg = 1.0, tb = 1.0;
            byte cb = b[p + 54], cg = b[p + 55], cr = b[p + 56], ca = b[p + 57];
            if (ca == 0xFF && (cr + cg + cb) > 15) {
                tr = cr / 255.0; tg = cg / 255.0; tb = cb / 255.0;
            }
            p += 70;
            if ((tex40 >> 24) == 0x40 && !map.ContainsKey(lid)) {
                map[lid] = new TerrainLayerFS {
                    LayerId = lid, Name = nm, Tex40 = tex40,
                    ScaleX = (float.IsNaN(sx) || sx <= 0.001f || sx > 20f) ? 0.1 : sx,
                    ScaleY = (float.IsNaN(sy) || sy <= 0.001f || sy > 20f) ? 0.1 : sy,
                    TintR = tr, TintG = tg, TintB = tb
                };
            }
        }
        return map;
    }

    public bool HasSurface41(uint d41) {
        if ((d41 >> 24) != 0x41u) return false;
        if (HighResDat.ByDid.ContainsKey(d41)) return true;
        for (int i = 0; i < HighResAux.Count; i++) {
            if (HighResAux[i].ByDid.ContainsKey(d41)) return true;
        }
        return SurfDat.ByDid.ContainsKey(d41);
    }

    public byte[] ReadSurface41(uint d41) {
        if (HighResDat.ByDid.ContainsKey(d41)) return HighResDat.ReadDid(HrFs, d41);
        for (int i = 0; i < HighResAux.Count; i++) {
            if (HighResAux[i].ByDid.ContainsKey(d41)) return HighResAux[i].ReadDid(HrAuxFs[i], d41);
        }
        if (SurfDat.ByDid.ContainsKey(d41)) return SurfDat.ReadDid(SurfFs, d41);
        return null;
    }

    public Tex2DFS LoadTex40(uint d40) {
        Tex2DFS t;
        if (_texCache.TryGetValue(d40, out t)) return t;
        if (d40 == 0x40000000u || d40 == 0x4000000Fu) { _texCache[d40] = null; return null; }
        var b40 = Gen.ReadDid(GenFs, d40);
        if (b40 != null && b40.Length >= 13) {
            int mCnt = BitConverter.ToInt32(b40, 5);
            if (mCnt > 0 && mCnt <= 16 && 9 + mCnt * 4 <= b40.Length) {
                for (int k = 0; k < mCnt; k++) {
                    uint d41 = BitConverter.ToUInt32(b40, 9 + k * 4);
                    if ((d41 >> 24) != 0x41) continue;
                    var dec = DecodeSurface(ReadSurface41(d41));
                    if (dec != null) { t = dec; break; }
                }
            }
        }
        _texCache[d40] = t;
        return t;
    }

    public MatInfoFS LoadMat31(uint d31) {
        MatInfoFS mi;
        if (_matCache.TryGetValue(d31, out mi)) return mi;
        if (d31 == 0x31000073u) { _matCache[d31] = null; return null; }
        var b31 = Gen.ReadDid(GenFs, d31);
        if (b31 != null) {
            Tex2DFS bestDiff = null, bestNorm = null, bestSpec = null, bestEmis = null;
            bool bestDiffExplicit = false, alphaTest = false;
            for (int j = 4; j <= b31.Length - 4; j++) {
                uint v30 = BitConverter.ToUInt32(b31, j);
                if ((v30 >> 24) == 0x30 && Gen.ByDid.ContainsKey(v30)) {
                    var b30 = Gen.ReadDid(GenFs, v30);
                    if (b30 == null) continue;
                    Tex2DFS diff = null, norm = null, spec = null, emis = null;
                    bool diffExp = false, aTest = false;
                    for (int k = 4; k <= b30.Length - 14; k++) {
                        uint prop = BitConverter.ToUInt32(b30, k);
                        if (prop == 0x00000FA7u || prop == 0x00000FA2u || prop == 0x00000FA1u) {
                            uint ptype = BitConverter.ToUInt32(b30, k + 4);
                            if ((ptype & 0xFFFF) == 0x0FA0u && k + 14 <= b30.Length && BitConverter.ToUInt32(b30, k + 10) != 0)
                                aTest = true;
                        }
                    }
                    for (int k = 4; k <= b30.Length - 4; k++) {
                        uint v40 = BitConverter.ToUInt32(b30, k);
                        if ((v40 >> 24) != 0x40 || !Gen.ByDid.ContainsKey(v40)) continue;
                        if (v40 == 0x40000000u || v40 == 0x4000000Fu) continue;
                        uint pid = (k >= 10) ? BitConverter.ToUInt32(b30, k - 10) : 0u;
                        var tx = LoadTex40(v40);
                        if (tx == null) continue;
                        if (pid == 0x00000BB8u) { diff = tx; diffExp = true; }
                        else if (pid == 0x00000BC3u) { if (norm == null) norm = tx; }
                        else if (pid == 0x00000BC5u) { if (spec == null) spec = tx; }
                        else if (pid == 0x00000BCAu) { if (emis == null) emis = tx; }
                        else if (!diffExp && diff == null && !LooksLikeNormalMap(tx)) { diff = tx; }
                        else if (norm == null && LooksLikeNormalMap(tx)) { norm = tx; }
                    }
                    if (diff != null && (!bestDiffExplicit || (diffExp && (bestDiff == null || diff.W > bestDiff.W)))) {
                        bestDiff = diff; bestDiffExplicit = diffExp;
                        if (norm != null) bestNorm = norm;
                        if (spec != null) bestSpec = spec;
                        if (emis != null) bestEmis = emis;
                        alphaTest = aTest || diff.IsDxt1Cutout;
                    } else if (norm != null && bestNorm == null) bestNorm = norm;
                }
            }
            if (bestDiff != null) {
                mi = new MatInfoFS { Diffuse = bestDiff, Normal = bestNorm, Specular = bestSpec, Emissive = bestEmis, AlphaTest = alphaTest };
            }
        }
        _matCache[d31] = mi;
        return mi;
    }

    static int Mesh06VertexStride(uint fmt) {
        int s = 0;
        if ((fmt & 0x00000002u) != 0) s += 12; // XYZ
        if ((fmt & 0x00000010u) != 0) s += 12; // Normal
        if ((fmt & 0x00000020u) != 0) s += 4;  // PSize / extra4
        if ((fmt & 0x00000040u) != 0) s += 4;  // Diffuse VCol
        if ((fmt & 0x00000080u) != 0) s += 4;  // Specular
        int nUv = (int)((fmt >> 8) & 0x0Fu);
        s += nUv * 8;
        int nBone = (int)((fmt >> 16) & 0x0Fu);
        if (nBone > 0) s += (nBone == 1 ? 8 : (nBone == 2 ? 16 : (nBone == 3 ? 16 : 24)));
        if ((fmt & 0x10000000u) != 0) s += 12; // Tangent
        if ((fmt & 0x20000000u) != 0) s += 12; // Binormal
        return s;
    }

    public List<SubMeshFS> ParseMesh06(byte[] mb) {
        var res = new List<SubMeshFS>();
        if (mb == null || mb.Length < 44) return res;
        uint matCnt = BitConverter.ToUInt32(mb, 8);
        if (matCnt > 64 || 12 + (int)matCnt * 4 + 8 >= mb.Length) return res;
        uint[] mats = new uint[matCnt];
        for (int i = 0; i < (int)matCnt; i++) mats[i] = BitConverter.ToUInt32(mb, 12 + i * 4);
        int pos = 12 + (int)matCnt * 4;
        uint vbCnt = BitConverter.ToUInt32(mb, pos); pos += 4;
        if (vbCnt == 0 || vbCnt > 32) return res;
        var vbs = new List<Tuple<float[], float[], uint[], int>>();
        for (int vi = 0; vi < (int)vbCnt; vi++) {
            if (pos + 8 > mb.Length) return res;
            uint fmt = BitConverter.ToUInt32(mb, pos);
            int vc = (int)BitConverter.ToUInt32(mb, pos + 4);
            pos += 8;
            if (vc <= 0 || vc > 65535) return res;
            int stride = Mesh06VertexStride(fmt);
            // Fallback stride probe if vbCnt == 1 and computed stride doesn't align with ibCnt
            if (vbCnt == 1 && (pos + vc * stride + 32 > mb.Length || BitConverter.ToUInt32(mb, pos + vc * stride + 28) == 0 || BitConverter.ToUInt32(mb, pos + vc * stride + 28) > 64)) {
                foreach (int cand in new int[] { 56, 60, 64, 68, 72, 80, 48, 44, 40, 36, 32 }) {
                    int q = pos + vc * cand + 28;
                    if (q + 8 <= mb.Length) {
                        uint ibc = BitConverter.ToUInt32(mb, q);
                        uint ic0 = BitConverter.ToUInt32(mb, q + 4);
                        if (ibc >= 1 && ibc <= 32 && ic0 >= 3 && ic0 <= 120000 && q + 8 + (int)ic0 * 2 <= mb.Length) {
                            stride = cand; break;
                        }
                    }
                }
            }
            if (stride < 24 || pos + vc * stride + 28 > mb.Length) return res;
            int vcolOff = -1;
            int uvOff = 12;
            if ((fmt & 0x00000010u) != 0) uvOff += 12;
            if ((fmt & 0x00000020u) != 0) uvOff += 4;
            if ((fmt & 0x00000040u) != 0) { vcolOff = uvOff; uvOff += 4; }
            if ((fmt & 0x00000080u) != 0) uvOff += 4;
            bool hasUv = (((fmt >> 8) & 0x0Fu) > 0) && (uvOff + 8 <= stride);

            float[] vp = new float[vc * 3];
            float[] vu = new float[vc * 2];
            uint[] vcArr = (vcolOff >= 0 && vcolOff + 4 <= stride) ? new uint[vc] : null;
            for (int k = 0; k < vc; k++) {
                int vo = pos + k * stride;
                vp[k*3]   = BitConverter.ToSingle(mb, vo);
                vp[k*3+1] = BitConverter.ToSingle(mb, vo + 4);
                vp[k*3+2] = BitConverter.ToSingle(mb, vo + 8);
                if (vcArr != null) vcArr[k] = BitConverter.ToUInt32(mb, vo + vcolOff);
                if (hasUv) {
                    vu[k*2]   = BitConverter.ToSingle(mb, vo + uvOff);
                    vu[k*2+1] = BitConverter.ToSingle(mb, vo + uvOff + 4);
                }
            }
            pos += vc * stride + 28;
            vbs.Add(Tuple.Create(vp, vu, vcArr, vc));
        }
        if (pos + 4 > mb.Length) return res;
        uint ibCnt = BitConverter.ToUInt32(mb, pos); pos += 4;
        if (ibCnt == 0 || ibCnt > 64) return res;
        var ibs = new List<ushort[]>();
        for (int ii = 0; ii < (int)ibCnt; ii++) {
            if (pos + 4 > mb.Length) break;
            int ic = (int)BitConverter.ToUInt32(mb, pos); pos += 4;
            if (ic < 0 || ic > 200000 || pos + ic * 2 > mb.Length) break;
            ushort[] idx = new ushort[ic];
            for (int k = 0; k < ic; k++) idx[k] = BitConverter.ToUInt16(mb, pos + k * 2);
            pos += ic * 2;
            ibs.Add(idx);
        }
        // Check optional explicit draw table after IBs
        bool usedDraws = false;
        if (pos + 12 <= mb.Length) {
            uint nDraws = BitConverter.ToUInt32(mb, pos + 8);
            if (nDraws > 0 && nDraws <= 64 && pos + 12 + (int)nDraws * 13 <= mb.Length && mb[pos + 12] == 0x04) {
                int dq = pos + 12; bool ok = true;
                var tmp = new List<SubMeshFS>();
                for (uint di = 0; di < nDraws; di++) {
                    if (mb[dq] != 0x04) { ok = false; break; }
                    uint mi = BitConverter.ToUInt32(mb, dq + 1);
                    uint vi = BitConverter.ToUInt32(mb, dq + 5);
                    uint ii = BitConverter.ToUInt32(mb, dq + 9);
                    dq += 13;
                    if (mi >= mats.Length || vi >= vbs.Count || ii >= ibs.Count) { ok = false; break; }
                    uint m31 = mats[mi];
                    if (m31 == 0x31000073u) continue;
                    var vb = vbs[(int)vi]; var ib = ibs[(int)ii];
                    if (ib.Length < 3) continue;
                    int maxI = 0; for (int k = 0; k < ib.Length; k++) if (ib[k] > maxI) maxI = ib[k];
                    if (maxI >= vb.Item4) continue;
                    tmp.Add(new SubMeshFS { Pos = vb.Item1, UV = vb.Item2, VCol = vb.Item3, Indices = ib, Mat = LoadMat31(m31) });
                }
                if (ok && tmp.Count > 0) { res.AddRange(tmp); usedDraws = true; }
            }
        }
        if (!usedDraws) {
            for (int ii = 0; ii < ibs.Count; ii++) {
                uint m31 = mats[Math.Min(ii, mats.Length - 1)];
                if (m31 == 0x31000073u) continue;
                var vb = vbs[Math.Min(ii, vbs.Count - 1)];
                var ib = ibs[ii];
                if (ib.Length < 3) continue;
                int maxI = 0; for (int k = 0; k < ib.Length; k++) if (ib[k] > maxI) maxI = ib[k];
                if (maxI >= vb.Item4) continue;
                res.Add(new SubMeshFS { Pos = vb.Item1, UV = vb.Item2, VCol = vb.Item3, Indices = ib, Mat = LoadMat31(m31) });
            }
        }
        return res;
    }

    public List<SubMeshFS> LoadEnt47Meshes(uint d47, int depth = 0) {
        List<SubMeshFS> list;
        if (_entMeshCache.TryGetValue(d47, out list)) return list;
        list = new List<SubMeshFS>();
        if (depth > 3) return list;
        var b47 = GameLogic.ReadDid(GlFs, d47);
        if (b47 != null) {
            var seen06 = new HashSet<uint>();
            for (int j = 4; j <= b47.Length - 4; j++) {
                uint v = BitConverter.ToUInt32(b47, j);
                if ((v >> 24) == 0x1F && Gen.ByDid.ContainsKey(v)) {
                    var b1f = Gen.ReadDid(GenFs, v); if (b1f == null) continue;
                    for (int k = 4; k <= b1f.Length - 4; k++) {
                        uint v04 = BitConverter.ToUInt32(b1f, k);
                        if ((v04 >> 24) == 0x04 && Gen.ByDid.ContainsKey(v04)) {
                            var b04 = Gen.ReadDid(GenFs, v04); if (b04 == null) continue;
                            uint best06 = 0, bestSz = 0;
                            for (int m = 4; m <= b04.Length - 4; m++) {
                                uint v06 = BitConverter.ToUInt32(b04, m);
                                if ((v06 >> 24) == 0x06 && MeshDat.ByDid.ContainsKey(v06) && MeshDat.ByDid[v06].Size > bestSz) {
                                    bestSz = MeshDat.ByDid[v06].Size; best06 = v06;
                                }
                            }
                            if (best06 != 0 && seen06.Add(best06))
                                list.AddRange(ParseMesh06(MeshDat.ReadDid(MeshFs, best06)));
                        }
                    }
                }
            }
            if (list.Count == 0 && depth < 3) {
                var seenChild47 = new HashSet<uint>();
                for (int j = 4; j <= b47.Length - 4; j++) {
                    uint v07 = BitConverter.ToUInt32(b47, j);
                    if ((v07 >> 24) == 0x07 && GameLogic.ByDid.ContainsKey(v07)) {
                        var b07 = GameLogic.ReadDid(GlFs, v07);
                        if (b07 != null) {
                            for (int q = 4; q <= b07.Length - 4; q++) {
                                uint c47 = BitConverter.ToUInt32(b07, q);
                                if ((c47 >> 24) == 0x47 && c47 != d47 && GameLogic.ByDid.ContainsKey(c47) && seenChild47.Add(c47))
                                    list.AddRange(LoadEnt47Meshes(c47, depth + 1));
                            }
                        }
                    }
                }
            }
            if (list.Count == 0 && b47.Length >= 16) {
                uint p47 = BitConverter.ToUInt32(b47, 12);
                if ((p47 >> 24) == 0x47 && p47 != d47 && GameLogic.ByDid.ContainsKey(p47))
                    list.AddRange(LoadEnt47Meshes(p47, depth + 1));
            }
        }
        _entMeshCache[d47] = list;
        return list;
    }

    static int ReadVarInt66(byte[] b, ref int p) {
        int v = b[p++];
        if ((v & 0x80) != 0) {
            if ((v & 0x40) != 0) v = ((v & 0x3F) << 24) | (b[p++] << 16) | (b[p++] << 8) | b[p++];
            else v = ((v & 0x7F) << 8) | b[p++];
        }
        return v;
    }

    public static Tuple<float[], ushort[]> ParseHavok66(byte[] raw) {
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

    public List<Tuple<float[], ushort[]>> LoadEnt47Havok(uint d47, bool isPhys) {
        var cache = isPhys ? _havokPhysCache : _havokCache;
        List<Tuple<float[], ushort[]>> list;
        if (cache.TryGetValue(d47, out list)) return list;
        list = new List<Tuple<float[], ushort[]>>();
        var b47 = GameLogic.ReadDid(GlFs, d47);
        if (b47 != null) {
            var seen66 = new HashSet<uint>();
            var seen04 = new HashSet<uint>();
            for (int j = 4; j <= b47.Length - 4; j++) {
                uint v1f = BitConverter.ToUInt32(b47, j);
                if ((v1f >> 24) == 0x1F && Gen.ByDid.ContainsKey(v1f)) {
                    var b1f = Gen.ReadDid(GenFs, v1f); if (b1f == null) continue;
                    for (int k = 4; k <= b1f.Length - 4; k++) {
                        uint v04 = BitConverter.ToUInt32(b1f, k);
                        if ((v04 >> 24) == 0x04 && Gen.ByDid.ContainsKey(v04) && seen04.Add(v04)) {
                            var b04 = Gen.ReadDid(GenFs, v04); if (b04 == null) continue;
                            bool got66 = false;
                            for (int m = 4; m <= b04.Length - 4; m++) {
                                uint v66 = BitConverter.ToUInt32(b04, m);
                                if ((v66 >> 24) == 0x66 && Gen.ByDid.ContainsKey(v66) && seen66.Add(v66)) {
                                    var hk = ParseHavok66(Gen.ReadDid(GenFs, v66));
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
        if ((fvf & 0x02u) != 0) s += 12;
        if ((fvf & 0x10u) != 0) s += 12;
        if ((fvf & 0x40u) != 0) s += 4;
        if ((fvf & 0x80u) != 0) s += 4;
        s += (int)((fvf >> 8) & 0x0Fu) * 8;
        if ((fvf & 0x10000000u) != 0) s += 12;
        if ((fvf & 0x20000000u) != 0) s += 12;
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

    public EnvCellMesh01 LoadEnv01(uint d01) {
        EnvCellMesh01 m;
        if (_envCache.TryGetValue(d01, out m)) return m;
        byte[] b = Gen.ReadDid(GenFs, d01);
        m = ParseEnv01(b, Gen);
        _envCache[d01] = m;
        return m;
    }

    public static EnvCellMesh01 ParseEnv01(byte[] b, DdoDatArchive gend) {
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
        int hdr = -1;
        for (int j = tailStart; j + 21 <= b.Length; j++) {
            if (b[j] == 0x01 && b[j+1] == 0 && b[j+2] == 0 && b[j+3] == 0 && b[j+4] == 0) {
                uint ver = BitConverter.ToUInt32(b, j + 5);
                uint nMatCand = BitConverter.ToUInt32(b, j + 9);
                uint m0 = BitConverter.ToUInt32(b, j + 13);
                if (ver >= 1 && ver <= 4 && nMatCand >= 1 && nMatCand <= 64 && (m0 >> 24) == 0x31 && (m0 & 0x00FF0000u) == 0) {
                    hdr = j - 3; break;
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
                            float[] vp = new float[vCount * 3], vn = new float[vCount * 3], vu = new float[vCount * 2];
                            for (int vi = 0; vi < vCount; vi++) {
                                int vo = q + vi * stride;
                                float vx = BitConverter.ToSingle(b, vo), vy = BitConverter.ToSingle(b, vo + 4), vz = BitConverter.ToSingle(b, vo + 8);
                                vp[vi*3] = vx; vp[vi*3+1] = vy; vp[vi*3+2] = vz;
                                if (vz < m.MinZ) m.MinZ = vz; if (vz > m.MaxZ) m.MaxZ = vz;
                                if (hasNorm) { vn[vi*3] = BitConverter.ToSingle(b, vo+12); vn[vi*3+1] = BitConverter.ToSingle(b, vo+16); vn[vi*3+2] = BitConverter.ToSingle(b, vo+20); }
                                else vn[vi*3+2] = 1f;
                                if (hasUv) { vu[vi*2] = BitConverter.ToSingle(b, vo + uvOff); vu[vi*2+1] = BitConverter.ToSingle(b, vo + uvOff + 4); }
                            }
                            vPosList.Add(vp); vNormList.Add(vn); vUvList.Add(vu);
                            q += vCount * stride + 28;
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
                                    ibList.Add(idxArr); q += ic * 2;
                                }
                            } else ok = false;
                            if (ok && ibList.Count > 0) {
                                bool parsedDraws = false;
                                if (q + 12 <= b.Length) {
                                    uint nDraws = BitConverter.ToUInt32(b, q + 8);
                                    if (nDraws > 0 && nDraws <= 64 && q + 12 + (int)nDraws * 13 <= b.Length && b[q + 12] == 0x04) {
                                        int dq = q + 12; bool dOk = true;
                                        var tmpSubs = new List<EnvCellSub01>();
                                        for (uint di = 0; di < nDraws; di++) {
                                            if (b[dq] != 0x04) { dOk = false; break; }
                                            uint mi = BitConverter.ToUInt32(b, dq + 1);
                                            uint vi = BitConverter.ToUInt32(b, dq + 5);
                                            uint ii = BitConverter.ToUInt32(b, dq + 9);
                                            dq += 13;
                                            if (mi >= nMat || vi >= nSub || ii >= nIB) { dOk = false; break; }
                                            if (matDids[mi] == 0x31000073u) continue;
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

    public Dictionary<uint, TerrainLayerFS> GetTerrainTable(int reg) {
        Dictionary<uint, TerrainLayerFS> tbl;
        if (!_terrainByReg.TryGetValue(reg, out tbl)) {
            // Verified in client_general.dat: 0x19000000=R1 (Eberron), 0x19000001=R2 (FR), 0x19000002=R4 (Feywild/IoD/Lamordia), 0x19000003=R3 (Keep/Saltmarsh)!
            uint tblDid = (reg == 3) ? 0x19000003u : ((reg == 4) ? 0x19000002u : (0x19000000u + (uint)(reg - 1)));
            tbl = ParseRegionTerrainTable(Gen.ReadDid(GenFs, tblDid));
            _terrainByReg[reg] = tbl;
        }
        if (tbl.ContainsKey(0) && tbl[0].Tex == null && tbl[0].Tex40 != 0) tbl[0].Tex = LoadTex40(tbl[0].Tex40);
        return tbl;
    }

    // ---- Read ALL World Pins across 0x0E000006, 0x0E010000, 0x0E010001 (Regions 1-4) ----
    public List<DdoMapPin> GetAllWorldPins() {
        if (_allPins != null) return _allPins;
        var list = new List<DdoMapPin>();
        var seen = new HashSet<string>();
        foreach (uint pinDid in new uint[] { 0x0E000006u, 0x0E010000u, 0x0E010001u }) {
            byte[] b = Gen.ReadDid(GenFs, pinDid);
            if (b == null || b.Length < 12) continue;
            uint n = BitConverter.ToUInt32(b, 4);
            if (n > 0 && n < 100000) {
                int q = 8;
                bool okStructured = true;
                var tmp = new List<DdoMapPin>();
                try {
                    for (uint i = 0; i < n && q + 40 <= b.Length; i++) {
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
                        pin.LabelInfo = Eng.ReadStringInfo(b, ref q, LocFs);
                        pin.LabelText = CleanPinLabel(Eng.FormatStringInfo(pin.LabelInfo, LocFs));
                        pin.IconDid = BitConverter.ToUInt32(b, q);
                        q += 31;
                        tmp.Add(pin);
                    }
                } catch { okStructured = false; }
                if (okStructured && tmp.Count > 0) {
                    foreach (var p in tmp) {
                        string k = p.Region + "|" + p.Lx + "|" + p.Ly + "|" + ((int)Math.Round(p.X)) + "|" + ((int)Math.Round(p.Y)) + "|" + (p.LabelText ?? "");
                        if (seen.Add(k)) list.Add(p);
                    }
                    continue;
                }
            }
            // Fallback binary scan for non-standard pin tables (0x0E010000/0x0E010001)
            for (int i = 64; i <= b.Length - 28; i++) {
                if (b[i+3] == 0x25 && b[i+2] <= 0x05) {
                    uint td = BitConverter.ToUInt32(b, i);
                    if (!LocalEng.ByDid.ContainsKey(td)) continue;
                    int pHit = -1;
                    for (int off = -3; off <= 3; off++) {
                        int p = i - 0x3B + off;
                        if (p >= 0 && p + 18 < b.Length && ((b[p] == 0xFB) || (b[p] == 0xBB && b[p+4]==0 && b[p+5]==0)) && b[p+1] >= 1 && b[p+1] <= 4) { pHit = p; break; }
                    }
                    if (pHit < 0) {
                        for (int off = -1; off <= 1; off++) {
                            int p = i - 0x2B + off;
                            if (p >= 0 && p + 18 < b.Length && (b[p] == 0xDB || b[p] == 0x9B) && b[p+1] >= 1 && b[p+1] <= 4 && b[p+4]==0 && b[p+5]==0) {
                                float tfx = BitConverter.ToSingle(b, p+6), tfy = BitConverter.ToSingle(b, p+10), tfz = BitConverter.ToSingle(b, p+14);
                                if (!float.IsNaN(tfx) && tfx >= -10 && tfx <= 170 && tfy >= -10 && tfy <= 170 && tfz >= -100 && tfz <= 900) { pHit = p; break; }
                            }
                        }
                    }
                    if (pHit < 0) continue;
                    int reg = b[pHit+1], bx = b[pHit+2], by = b[pHit+3];
                    float fx = BitConverter.ToSingle(b, pHit+6), fy = BitConverter.ToSingle(b, pHit+10), fz = BitConverter.ToSingle(b, pHit+14);
                    uint ntype = BitConverter.ToUInt32(b, i+15), tok = BitConverter.ToUInt32(b, i-4);
                    string nm = CleanPinLabel(Eng.ResolveString(td, tok, LocFs));
                    if (string.IsNullOrEmpty(nm)) { i += 16; continue; }
                    uint areaDid = 0;
                    if (i - 24 >= 0) {
                        uint candA = BitConverter.ToUInt32(b, i - 24);
                        if ((candA >> 24) == 0x70) areaDid = candA;
                    }
                    string k = reg + "|" + bx + "|" + by + "|" + ((int)Math.Round(fx)) + "|" + ((int)Math.Round(fy)) + "|" + nm;
                    if (seen.Add(k)) {
                        list.Add(new DdoMapPin {
                            Region = (byte)reg, Lx = (byte)bx, Ly = (byte)by,
                            X = fx, Y = fy, Z = fz, AreaDid = areaDid, NoteType = ntype, LabelText = nm
                        });
                    }
                    i += 16;
                }
            }
        }
        _allPins = list;
        return list;
    }

    public static string CleanPinLabel(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        s = Regex.Replace(s, @"\[(?:e|en|n|m|f|p|pl|mn|fn|nf|nm|vnf|vmn|mp|fp|np|nfs|mns|fns|vm|vf|vn|ns|ms|fs)\]", "", RegexOptions.IgnoreCase);
        s = s.Replace("\\q", "\"").Trim();
        if (s.Length >= 2 && s[0] == '"' && s[s.Length - 1] == '"') s = s.Substring(1, s.Length - 2).Trim();
        return s;
    }

    static uint ParseHexDid(string s) {
        if (string.IsNullOrEmpty(s)) return 0;
        s = s.Trim();
        if (s.StartsWith("0x", StringComparison.OrdinalIgnoreCase)) s = s.Substring(2);
        uint v; return uint.TryParse(s, System.Globalization.NumberStyles.HexNumber, null, out v) ? v : 0;
    }

    // ---- Read All 0x79 Dungeon Quest Progression DAGs & Spawn Telepads (<1s in C#!) ----
    public Dictionary<string, QuestProgressionInfo> BuildQuestProgressionIndex() {
        var idx = new Dictionary<string, QuestProgressionInfo>(StringComparer.OrdinalIgnoreCase);
        foreach (var kv in GameLogic.ByDid) {
            if ((kv.Key >> 24) != 0x79u || kv.Value.Size < 24) continue;
            byte[] b = GameLogic.ReadDid(GlFs, kv.Key);
            if (b == null || b.Length < 10) continue;
            int p = 4;
            if (!Eng.SkipPropertyBagBody(b, ref p, 0)) continue;
            var bag = Eng.DecodePropertyBag(b, 4, LocFs);
            bool isDungeon = false;
            string qName = "", tpDest = "";
            uint destArea = 0;
            bool seq = false, mustAll = true;
            var conds = new List<QuestCompletionConditionInfo>();
            foreach (var pk in bag) {
                if (pk.Key == "Quest_IsDungeonQuest" && pk.Value == "true") isDungeon = true;
                else if (pk.Key == "Quest_Name") qName = CleanPinLabel(pk.Value);
                else if (pk.Key == "Quest_DestinationAreaDID") destArea = ParseHexDid(pk.Value);
                else if (pk.Key == "Teleport_Destination") tpDest = pk.Value.Trim().Trim('"');
                else if (pk.Key == "Quest_SequentiallyRevealsCompletionConditions") seq = (pk.Value == "true");
                else if (pk.Key == "Quest_MustFulfillAllCompletionConditions") mustAll = (pk.Value != "false");
                else if (pk.Key.StartsWith("Quest_CompletionCondition_")) {
                    int cIdx = 0;
                    int.TryParse(pk.Key.Substring("Quest_CompletionCondition_".Length), out cIdx);
                    if (cIdx <= 0) continue;
                    string v = pk.Value ?? "";
                    var cc = new QuestCompletionConditionInfo { Index = cIdx };
                    var mEv = Regex.Match(v, @"DungeonEvent_ID=([A-Za-z0-9_]+)");
                    if (mEv.Success) cc.EventId = mEv.Groups[1].Value;
                    var mKw = Regex.Match(v, @"DungeonEvent_(?:SourceKeyword|ScriptedEventKeyword)=""([^""]*)""");
                    if (mKw.Success) cc.SourceKeyword = mKw.Groups[1].Value;
                    var mPr = Regex.Match(v, @"DungeonEvent_ProgressOverride=""([^""]*)""");
                    if (mPr.Success) cc.ProgressOverride = CleanPinLabel(mPr.Groups[1].Value);
                    var mNum = Regex.Match(v, @"DungeonEvent_Number=(\d+)");
                    if (mNum.Success) { int n; if (int.TryParse(mNum.Groups[1].Value, out n) && n > 0) cc.Count = n; }
                    var mRev = Regex.Match(v, @"Quest_RevealedBy=([A-Za-z0-9_]+)");
                    if (mRev.Success) cc.RevealedBy = mRev.Groups[1].Value;
                    cc.IsHidden = v.Contains("Quest_IsHiddenObjective=true");
                    cc.IsAbandoned = v.Contains("Quest_AbandonedObjective=true");
                    cc.Label = FormatConditionLabel(cc);
                    conds.Add(cc);
                }
            }
            if (!isDungeon || string.IsNullOrEmpty(qName)) continue;
            conds.Sort((a, c2) => a.Index.CompareTo(c2.Index));
            var info = new QuestProgressionInfo {
                Did79 = kv.Key, QuestName = qName, DestAreaDid70 = destArea, TeleportDest = tpDest,
                Sequential = seq, MustFulfillAll = mustAll, Conditions = conds
            };
            info.Archetype = ClassifyQuestArchetype(info);
            string normK = NormalizeQuestKey(qName);
            // Prefer entries with more completion conditions or a non-empty TeleportDest
            QuestProgressionInfo existing;
            if (!idx.TryGetValue(normK, out existing) || info.Conditions.Count > existing.Conditions.Count || (!string.IsNullOrEmpty(info.TeleportDest) && string.IsNullOrEmpty(existing.TeleportDest))) {
                idx[normK] = info;
            }
            if (destArea != 0) {
                string areaK = "AREA:0x" + destArea.ToString("X8");
                if (!idx.TryGetValue(areaK, out existing) || info.Conditions.Count > existing.Conditions.Count) {
                    idx[areaK] = info;
                }
            }
        }
        return idx;
    }

    public static string NormalizeQuestKey(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        string t = s.Trim().ToLowerInvariant().Replace("'", "").Replace("\u2019", "");
        if (t.StartsWith("the ")) t = t.Substring(4);
        return t.Trim();
    }

    public static string FormatConditionLabel(QuestCompletionConditionInfo cc) {
        if (cc == null) return "Quest Objective";
        if (!string.IsNullOrEmpty(cc.ProgressOverride) && cc.ProgressOverride.Length >= 4) return cc.ProgressOverride;
        string kw = (cc.SourceKeyword ?? "").Trim();
        string baseNm = kw;
        if (baseNm.Contains("/")) baseNm = baseNm.Substring(baseNm.LastIndexOf('/') + 1);
        if (baseNm.EndsWith(".wc", StringComparison.OrdinalIgnoreCase)) baseNm = baseNm.Substring(0, baseNm.Length - 3);
        baseNm = baseNm.TrimStart('*');
        baseNm = Regex.Replace(baseNm, @"^(?:mn_|eq_sqst_|eq_qst_|eq_|int_|npc_|obj_)", "", RegexOptions.IgnoreCase);
        baseNm = Regex.Replace(baseNm, @"([a-z])([A-Z])", "$1 $2");
        baseNm = baseNm.Replace('_', ' ').Replace('-', ' ').Trim();
        if (baseNm.Length > 0) baseNm = System.Globalization.CultureInfo.InvariantCulture.TextInfo.ToTitleCase(baseNm.ToLowerInvariant());
        if (cc.EventId == "MonsterDied") {
            if (cc.Count > 1) return "Defeat " + cc.Count + (string.IsNullOrEmpty(baseNm) ? " Enemies" : (" " + baseNm));
            return string.IsNullOrEmpty(baseNm) ? "Defeat Boss" : ("Defeat " + baseNm);
        }
        if (cc.EventId == "ItemAcquired") return string.IsNullOrEmpty(baseNm) ? "Retrieve Quest Item" : ("Retrieve " + baseNm);
        if (cc.EventId == "ItemUsed") return string.IsNullOrEmpty(baseNm) ? "Activate Objective Mechanism" : ("Activate " + baseNm);
        if (cc.EventId == "NPCDialog") return string.IsNullOrEmpty(baseNm) ? "Speak with Quest NPC" : ("Speak with " + baseNm);
        if (cc.EventId == "PlayerArrived") return string.IsNullOrEmpty(baseNm) ? "Reach Destination" : ("Reach " + baseNm);
        if (cc.EventId == "ScriptedEvent") return string.IsNullOrEmpty(baseNm) ? "Complete Event Objective" : ("Complete: " + baseNm);
        return string.IsNullOrEmpty(baseNm) ? ("Objective #" + cc.Index) : baseNm;
    }

    public static string ClassifyQuestArchetype(QuestProgressionInfo info) {
        if (info == null || info.Conditions.Count == 0) return "explore_only";
        string tpLo = (info.TeleportDest ?? "").ToLowerInvariant();
        string qnLo = (info.QuestName ?? "").ToLowerInvariant();
        if (tpLo.Contains("holdout") || qnLo.Contains("assault") || qnLo.Contains("stand your ground") || qnLo.Contains("haverdashed")) return "wave_arena";
        // Check parallel branches sharing the same RevealedBy parent (>=3 branches, e.g. The Crucible)
        var byRev = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        foreach (var c in info.Conditions) {
            if (!string.IsNullOrEmpty(c.RevealedBy)) {
                int v; byRev.TryGetValue(c.RevealedBy, out v); byRev[c.RevealedBy] = v + 1;
            }
        }
        if (byRev.Values.Any(v => v >= 3)) return "parallel_trials";
        int revChain = info.Conditions.Count(c => !string.IsNullOrEmpty(c.RevealedBy));
        if ((info.Sequential && info.Conditions.Count >= 3) || revChain >= 2) return "sequential_chain";
        if (!info.Sequential && info.MustFulfillAll && info.Conditions.Count >= 3) return "parallel_trials";
        // Check primary terminal condition
        var nonQuota = info.Conditions.Where(c => c.Count <= 5).ToList();
        var quota = info.Conditions.FirstOrDefault(c => c.Count >= 15);
        var last = (nonQuota.Count > 0) ? nonQuota[nonQuota.Count - 1] : info.Conditions[info.Conditions.Count - 1];
        if (last.EventId == "ItemAcquired" || last.EventId == "ItemUsed") return "item_retrieval";
        if (last.EventId == "MonsterDied" && last.Count <= 5) return "boss_kill";
        if (last.EventId == "NPCDialog") return "escort";
        if (quota != null) return "slayer_quota";
        if (last.EventId == "ScriptedEvent" && info.Conditions.Count == 1) return "wave_arena";
        return "boss_kill";
    }

    public bool BlockContainsTelepad(int reg, uint blockDid, string telepadTag) {
        if (string.IsNullOrEmpty(telepadTag) || !CellByReg.ContainsKey(reg)) return false;
        byte[] blk = CellByReg[reg].ReadDid(CellFsByReg[reg], blockDid);
        if (blk == null || blk.Length < 48) return false;
        string asc = Encoding.ASCII.GetString(blk);
        return asc.IndexOf(telepadTag, StringComparison.OrdinalIgnoreCase) >= 0;
    }

    public static bool IsKnownHubOrExitLabel(string label, string parentHub) {
        if (string.IsNullOrWhiteSpace(label)) return false;
        string lo = label.Trim().ToLowerInvariant();
        if (!string.IsNullOrWhiteSpace(parentHub)) {
            string ph = parentHub.Trim().ToLowerInvariant();
            if (lo == ph || lo == ("the " + ph) || ("the " + lo) == ph || lo.Contains("to " + ph) || lo.Contains("return to ")) return true;
        }
        return Regex.IsMatch(lo, @"^(?:the\s+)?(?:harbor|marketplace|korthos(?:\s+island|\s+village)?|house\s+(?:deneith|jorasco|kundarak|phiarlan|cannith)|the\s+twelve|eveningstar(?:\s+cavern)?|sharn|meridia|vale\s+of\s+twilight|barovia|saltmarsh|the\s+feywild|isle\s+of\s+dread|morgrave\s+university|myth\s+drannor|lamordia|gianthold|ruins\s+of\s+gianthold|sands\s+of\s+menechtarun|zawabi's\s+refuge|three-barrel\s+cove|barrel's\s+bottom|the\s+necropolis|orchard\s+of\s+the\s+macabre|cerulean\s+hills|searing\s+heights|tangleroot\s+gorge|sorrowdusk\s+isle|ataraxia's\s+haven|restless\s+isles|reaver's\s+refuge|inspired\s+quarter|lordsmarch\s+plaza|gatekeeper's\s+grove|hall\s+of\s+heroes|waterworks|the\s+catacombs|delera's\s+graveyard|king's\s+forest|the\s+high\s+road|wheloon|storm\s+horns|the\s+underdark|the\s+subterrane|the\s+cogs|keep\s+on\s+the\s+borderlands|amrath|shavarath)$")
            || Regex.IsMatch(lo, @"\b(?:way\s+out|portal\s+out|exit\s+to|return\s+to|back\s+to)\b");
    }

    // ---- Find Exact EnvCell Portal Edge(s) Crossed by a 3D Door / Gate / Secret Door Entity ----
    private static List<int[]> FindPortalEdgesForDoor(double ex, double ey, double ez, Dictionary<int, RawEnvCellRec> rawCells, Dictionary<int, double[]> cellBBox) {
        var cands = new List<Tuple<double, int[]>>();
        var seenE = new HashSet<long>();
        foreach (var kv in rawCells) {
            int u = kv.Key;
            double[] bu; if (!cellBBox.TryGetValue(u, out bu)) continue;
            // Quick reject cells > 18m away from door
            if (ex < bu[0] - 18 || ex > bu[1] + 18 || ey < bu[2] - 18 || ey > bu[3] + 18 || ez < bu[4] - 10 || ez > bu[5] + 10) continue;
            foreach (int v in kv.Value.Nbrs) {
                if (!rawCells.ContainsKey(v)) continue;
                int a = Math.Min(u, v), b = Math.Max(u, v);
                long ek = ((long)a << 32) | (uint)b;
                if (!seenE.Add(ek)) continue;
                double[] bv; if (!cellBBox.TryGetValue(v, out bv)) continue;
                // Compute 3D portal overlap midpoint between cell bounding boxes!
                double ox0 = Math.Max(bu[0], bv[0]), ox1 = Math.Min(bu[1], bv[1]);
                double oy0 = Math.Max(bu[2], bv[2]), oy1 = Math.Min(bu[3], bv[3]);
                double oz0 = Math.Max(bu[4], bv[4]), oz1 = Math.Min(bu[5], bv[5]);
                double px = (ox0 <= ox1) ? ((ox0 + ox1) * 0.5) : ((ox0 + ox1) * 0.5);
                double py = (oy0 <= oy1) ? ((oy0 + oy1) * 0.5) : ((oy0 + oy1) * 0.5);
                double pz = (oz0 <= oz1) ? ((oz0 + oz1) * 0.5) : ((rawCells[u].Tr[2] + rawCells[v].Tr[2]) * 0.5);
                double dx = ex - px, dy = ey - py, dz = ez - pz;
                double dXY = Math.Sqrt(dx * dx + dy * dy);
                double dZ = Math.Abs(dz);
                if (dXY <= 6.8 && dZ <= 5.5) {
                    cands.Add(Tuple.Create(dXY + dZ * 1.4, new int[] { a, b }));
                }
            }
        }
        cands.Sort((x, y) => x.Item1.CompareTo(y.Item1));
        var res = new List<int[]>();
        if (cands.Count > 0) {
            res.Add(cands[0].Item2);
            // Include second parallel portal edge ONLY if a wide double-door spans two tight edges within 1.8m of the best match
            if (cands.Count > 1 && cands[1].Item1 <= cands[0].Item1 + 1.8 && cands[1].Item1 <= 4.5) {
                res.Add(cands[1].Item2);
            }
        }
        return res;
    }

    // ---- Read 0x78xxxxxx GameMap Configs ----
    public Dictionary<uint, GameMapConfig78> ReadAllGameMapConfigs78() {
        var map = new Dictionary<uint, GameMapConfig78>();
        foreach (var kv in GameLogic.ByDid) {
            if ((kv.Key >> 24) != 0x78u || kv.Value.Size < 40) continue;
            var b = GameLogic.ReadDid(GlFs, kv.Key);
            if (b == null || b.Length < 40) continue;
            int p = 4;
            if (!Eng.SkipPropertyBagBody(b, ref p, 0)) continue;
            var bag = Eng.DecodePropertyBag(b, 4, LocFs);
            foreach (var pk in bag) {
                if (pk.Key == "UI_Map_GameMap") {
                    var cfg = new GameMapConfig78 { Did78 = kv.Key };
                    string v = pk.Value;
                    var mImg = Regex.Match(v, @"UI_Map_MapImage=0x([0-9A-Fa-f]{8})");
                    if (mImg.Success) cfg.Map41Did = Convert.ToUInt32(mImg.Groups[1].Value, 16);
                    var mBx = Regex.Match(v, @"UI_Map_BlockOffsetX=(-?\d+)");
                    if (mBx.Success) cfg.BlockOffsetX = int.Parse(mBx.Groups[1].Value);
                    var mBy = Regex.Match(v, @"UI_Map_BlockOffsetY=(-?\d+)");
                    if (mBy.Success) cfg.BlockOffsetY = int.Parse(mBy.Groups[1].Value);
                    var mPx = Regex.Match(v, @"UI_Map_PixelOffsetX=(-?\d+)");
                    if (mPx.Success) cfg.PixelOffsetX = int.Parse(mPx.Groups[1].Value);
                    var mPy = Regex.Match(v, @"UI_Map_PixelOffsetY=(-?\d+)");
                    if (mPy.Success) cfg.PixelOffsetY = int.Parse(mPy.Groups[1].Value);
                    var mSc = Regex.Match(v, @"UI_Map_Scale=([0-9.]+)");
                    if (mSc.Success) double.TryParse(mSc.Groups[1].Value, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out cfg.Scale);
                    cfg.FogOfWar = v.Contains("UI_Map_FogOfWar=true");
                    map[kv.Key] = cfg;
                    break;
                }
            }
        }
        return map;
    }

    // ---- Parse 0x18000000..0x18000003 Region Area Tables + Scan client_map_1..4.dat ----
    public Dictionary<uint, AreaAuditInfo> BuildFullAreaLandblockIndex() {
        var areas = new Dictionary<uint, AreaAuditInfo>();

        // 1. Read all 0x79xxxxxx Area objects
        foreach (var kv in GameLogic.ByDid) {
            if ((kv.Key >> 24) != 0x79u || kv.Value.Size < 24) continue;
            byte[] b = GameLogic.ReadDid(GlFs, kv.Key);
            if (b == null || b.Length < 10) continue;
            int p = 4;
            if (!Eng.SkipPropertyBagBody(b, ref p, 0)) continue;
            var bag = Eng.DecodePropertyBag(b, 4, LocFs);
            bool hasArea = false;
            string an = "";
            bool pub = false, canW = false;
            uint ext78 = 0, int78 = 0, g2 = 0, g3 = 0, g4 = 0;
            foreach (var pk in bag) {
                if (pk.Key.StartsWith("Area_")) hasArea = true;
                if (pk.Key == "Area_Name") an = CleanPinLabel(pk.Value);
                else if (pk.Key == "Area_IsPublicSpace") pub = (pk.Value == "true");
                else if (pk.Key == "Area_CanWarp") canW = (pk.Value == "true");
                else if (pk.Key == "UI_Map_DefaultExteriorGameMap_DBPC") ext78 = ParseHexDid(pk.Value);
                else if (pk.Key == "UI_Map_DefaultInteriorGameMap_DBPC") int78 = ParseHexDid(pk.Value);
                else if (pk.Key == "UI_Map_Game2Map_DBPC") g2 = ParseHexDid(pk.Value);
                else if (pk.Key == "UI_Map_Game3Map_DBPC") g3 = ParseHexDid(pk.Value);
                else if (pk.Key == "UI_Map_Game4Map_DBPC") g4 = ParseHexDid(pk.Value);
            }
            if (!hasArea || string.IsNullOrEmpty(an)) continue;
            uint a70 = 0x70000000u | (kv.Key & 0x00FFFFFFu);
            areas[a70] = new AreaAuditInfo {
                AreaDid70 = a70, AreaDid79 = kv.Key, Name = an, IsPublic = pub, CanWarp = canW,
                ExtMap78 = (ext78 == 0x7800019Fu) ? 0u : ext78,
                IntMap78 = (int78 == 0x7800019Fu) ? 0u : int78,
                Game2Map78 = (g2 == 0x7800019Fu) ? 0u : g2,
                Game3Map78 = (g3 == 0x7800019Fu) ? 0u : g3,
                Game4Map78 = (g4 == 0x7800019Fu) ? 0u : g4
            };
        }

        // 2. Parse Region 1-4 Area tables (0x18000000..0x18000003) and scan client_map_1..4.dat ONLY when offset votes confirm valid indexing!
        var maps78 = ReadAllGameMapConfigs78();
        var allPinsList = GetAllWorldPins();
        var pinBlocksByArea = new Dictionary<uint, List<uint>>();
        foreach (var pin in allPinsList) {
            AreaAuditInfo info;
            if (pin.AreaDid != 0 && areas.TryGetValue(pin.AreaDid, out info)) {
                info.PinCount++;
                if (info.Region == 0 && pin.Region >= 1 && pin.Region <= 4) info.Region = pin.Region;
                if (pin.Region >= 1 && pin.Region <= 4) {
                    if (!pinBlocksByArea.ContainsKey(pin.AreaDid)) pinBlocksByArea[pin.AreaDid] = new List<uint>();
                    uint pk = ((uint)pin.Region << 16) | ((uint)pin.Lx << 8) | (uint)pin.Ly;
                    if (!pinBlocksByArea[pin.AreaDid].Contains(pk)) pinBlocksByArea[pin.AreaDid].Add(pk);
                }
            }
        }

        // 2A. Authoritative 0x78 GameMap seed resolution FIRST (exact region + exact BlockOffsetX/Y + contiguous (v17,v19) flood-fill for outdoor zones!)
        Action<AreaAuditInfo, int, int, int, int> addBlockToArea = (info, rr, bx, by, maxFlood) => {
            if (rr < 1 || rr > 4 || bx < 0 || bx > 255 || by < 0 || by > 255) return;
            if (!MapByReg.ContainsKey(rr) || !CellByReg.ContainsKey(rr)) return;
            var md = MapByReg[rr]; var mFs = MapFsByReg[rr]; var cd = CellByReg[rr];
            info.Region = rr;
            int sk = (bx << 8) | by;
            var smb = md.ReadDid(mFs, 0x80100000u | ((uint)rr << 16) | (uint)sk);
            int sv17 = (smb != null && smb.Length >= 21) ? BitConverter.ToUInt16(smb, 17) : 0;
            int sv19 = (smb != null && smb.Length >= 21) ? BitConverter.ToUInt16(smb, 19) : 0;
            var q = new Queue<int>(); var vis = new HashSet<int>();
            q.Enqueue(sk); vis.Add(sk);
            bool canFlood = (maxFlood > 1 && (sv17 > 0 || sv19 > 0));
            while (q.Count > 0) {
                int cur = q.Dequeue(); int cx = cur >> 8, cy = cur & 0xFF;
                uint pk = ((uint)rr << 16) | (uint)cur;
                if (!info.Landblocks.Contains(pk)) {
                    info.Landblocks.Add(pk);
                    if (cx < info.MinBx) info.MinBx = cx; if (cx > info.MaxBx) info.MaxBx = cx;
                    if (cy < info.MinBy) info.MinBy = cy; if (cy > info.MaxBy) info.MaxBy = cy;
                    if (cd.ByDid.ContainsKey(0x80000000u | pk)) info.TerrainBlockCount++;
                    if (cd.ByDid.ContainsKey(0x80200000u | pk)) info.InteriorBlockCount++;
                }
                if (!canFlood || vis.Count >= maxFlood) continue;
                int[] ddx = { 1, -1, 0, 0 }, ddy = { 0, 0, 1, -1 };
                for (int di = 0; di < 4; di++) {
                    int nx = cx + ddx[di], ny = cy + ddy[di];
                    if (nx < 0 || nx > 255 || ny < 0 || ny > 255) continue;
                    int nk = (nx << 8) | ny;
                    if (vis.Contains(nk)) continue;
                    var nb = md.ReadDid(mFs, 0x80100000u | ((uint)rr << 16) | (uint)nk);
                    if (nb != null && nb.Length >= 21 && BitConverter.ToUInt16(nb, 17) == sv17 && BitConverter.ToUInt16(nb, 19) == sv19) {
                        vis.Add(nk); q.Enqueue(nk);
                    }
                }
            }
        };

        // Resolve Region 1..4 via 0x1800000(r-1) ONLY where majority vote confirms idxOffset (Rock-solid for R1!)
        for (int r = 1; r <= 4; r++) {
            byte[] b18 = Gen.ReadDid(GenFs, 0x18000000u + (uint)(r - 1));
            if (b18 == null || !MapByReg.ContainsKey(r)) continue;
            var idxToArea70 = new List<uint>();
            int first641 = -1;
            for (int i = 8; i <= b18.Length - 8; i++) {
                if (BitConverter.ToUInt32(b18, i) == 0x00000641u && (BitConverter.ToUInt32(b18, i + 4) >> 24) == 0x70u) { first641 = i; break; }
            }
            if (first641 < 0) continue;
            for (int i = first641; i <= b18.Length - 8; i += 8) {
                if (BitConverter.ToUInt32(b18, i) != 0x00000641u) break;
                idxToArea70.Add(BitConverter.ToUInt32(b18, i + 4));
            }
            // Majority-vote idxOffset across all pins in region r
            var votes = new Dictionary<int, int>();
            int totalChecked = 0;
            foreach (var pin in allPinsList) {
                if (pin.Region != r || pin.AreaDid == 0) continue;
                int ap = idxToArea70.IndexOf(pin.AreaDid);
                if (ap < 0) continue;
                var mb = MapByReg[r].ReadDid(MapFsByReg[r], 0x80100000u | ((uint)r << 16) | ((uint)pin.Lx << 8) | (uint)pin.Ly);
                if (mb == null || mb.Length < 21) continue;
                int mv = BitConverter.ToUInt16(mb, 17);
                if (mv == 0) continue;
                int off = mv - ap;
                votes[off] = votes.ContainsKey(off) ? (votes[off] + 1) : 1;
                totalChecked++;
            }
            int bestOff = 0, bestVotes = 0;
            foreach (var vk in votes) if (vk.Value > bestVotes) { bestVotes = vk.Value; bestOff = vk.Key; }
            if (totalChecked < 5 || bestVotes < totalChecked * 0.75) continue; // Skip noisy R3/R4 partial tables -> use exact 0x78 + flood-fill below!

            var mDat = MapByReg[r]; var mFs = MapFsByReg[r];
            var cDat = CellByReg.ContainsKey(r) ? CellByReg[r] : null;
            uint terrPrefix = 0x80000000u | ((uint)r << 16), entPrefix = 0x80200000u | ((uint)r << 16);
            foreach (var kv in mDat.ByDid) {
                if ((kv.Key >> 16) != (0x8010u | (uint)r)) continue;
                var mb = mDat.ReadDid(mFs, kv.Key);
                if (mb == null || mb.Length < 21) continue;
                int rawIdx = BitConverter.ToUInt16(mb, 17);
                if (rawIdx == 0) continue;
                int arrIdx = rawIdx - bestOff;
                if (arrIdx < 0 || arrIdx >= idxToArea70.Count) continue;
                uint a70 = idxToArea70[arrIdx];
                AreaAuditInfo info;
                if (!areas.TryGetValue(a70, out info)) {
                    info = new AreaAuditInfo { AreaDid70 = a70, AreaDid79 = 0x79000000u | (a70 & 0x00FFFFFFu), Name = "Area_0x" + a70.ToString("X8") };
                    areas[a70] = info;
                }
                int bx = (int)((kv.Key >> 8) & 0xFFu), by = (int)(kv.Key & 0xFFu);
                uint packed = ((uint)r << 16) | ((uint)bx << 8) | (uint)by;
                if (info.Region == 0) info.Region = r;
                if (!info.Landblocks.Contains(packed)) {
                    info.Landblocks.Add(packed);
                    if (bx < info.MinBx) info.MinBx = bx; if (bx > info.MaxBx) info.MaxBx = bx;
                    if (by < info.MinBy) info.MinBy = by; if (by > info.MaxBy) info.MaxBy = by;
                    if (cDat != null) {
                        if (cDat.ByDid.ContainsKey(terrPrefix | ((uint)bx << 8) | (uint)by)) info.TerrainBlockCount++;
                        if (cDat.ByDid.ContainsKey(entPrefix  | ((uint)bx << 8) | (uint)by)) info.InteriorBlockCount++;
                    }
                }
            }
        }

        // 2B. Resolve every remaining Area (and ensure 0x78 interior seeds are ALWAYS included!) via 0x78 GameMap + contiguous (v17,v19) flood-fill + pins!
        foreach (var info in areas.Values) {
            uint d78 = (info.IntMap78 != 0) ? info.IntMap78 : info.ExtMap78;
            bool isExt = (info.ExtMap78 != 0 && info.IntMap78 == 0);
            GameMapConfig78 mcfg = null;
            if (d78 != 0) maps78.TryGetValue(d78, out mcfg);
            if (info.ExtMap78 != 0 && mcfg == null) maps78.TryGetValue(info.ExtMap78, out mcfg);

            int seedReg = (info.Region >= 1 && info.Region <= 4) ? info.Region : 0;
            int seedBx = -1, seedBy = -1;
            if (mcfg != null && mcfg.BlockOffsetX >= 0 && mcfg.BlockOffsetX <= 255 && mcfg.BlockOffsetY >= 0 && mcfg.BlockOffsetY <= 255) {
                seedBx = mcfg.BlockOffsetX; seedBy = mcfg.BlockOffsetY;
                if (seedReg == 0) {
                    // Prefer region where block exists AND has pins or EnvCells (search R4->R3->R2->R1 or pin region first!)
                    if (pinBlocksByArea.ContainsKey(info.AreaDid70) && pinBlocksByArea[info.AreaDid70].Count > 0)
                        seedReg = (int)((pinBlocksByArea[info.AreaDid70][0] >> 16) & 0xFFu);
                    if (seedReg == 0) {
                        for (int rr = 1; rr <= 4; rr++) {
                            if (!CellByReg.ContainsKey(rr)) continue;
                            uint eDid = 0x80200000u | ((uint)rr << 16) | ((uint)seedBx << 8) | (uint)seedBy;
                            if (CellByReg[rr].ByDid.ContainsKey(eDid)) { seedReg = rr; break; }
                        }
                    }
                }
            }
            if (info.Landblocks.Count == 0 && seedReg == 0 && pinBlocksByArea.ContainsKey(info.AreaDid70) && pinBlocksByArea[info.AreaDid70].Count > 0) {
                uint fp = pinBlocksByArea[info.AreaDid70][0];
                seedReg = (int)((fp >> 16) & 0xFFu);
                seedBx = (int)((fp >> 8) & 0xFFu); seedBy = (int)(fp & 0xFFu);
            }
            if (seedReg >= 1 && seedReg <= 4 && seedBx >= 0 && seedBy >= 0) {
                // If area still has no landblocks OR its explicit 0x78 seed block isn't in Landblocks yet, add it!
                uint seedPk = ((uint)seedReg << 16) | ((uint)seedBx << 8) | (uint)seedBy;
                if (info.Landblocks.Count == 0) {
                    int maxFlood = (info.ExtMap78 != 0) ? 420 : 1;
                    addBlockToArea(info, seedReg, seedBx, seedBy, maxFlood);
                } else if (!info.Landblocks.Contains(seedPk) && CellByReg.ContainsKey(seedReg) && CellByReg[seedReg].ByDid.ContainsKey(0x80200000u | seedPk)) {
                    addBlockToArea(info, seedReg, seedBx, seedBy, 1);
                }
            }
            // For outdoor multi-block areas whose ExtMap78 flood only got 1 block (e.g. if BlockOffset sat on border), also check ExtMap78 directly!
            if (info.ExtMap78 != 0 && info.Landblocks.Count <= 2) {
                GameMapConfig78 ecfg;
                if (maps78.TryGetValue(info.ExtMap78, out ecfg) && ecfg.BlockOffsetX >= 0 && ecfg.BlockOffsetX <= 255 && ecfg.BlockOffsetY >= 0 && ecfg.BlockOffsetY <= 255) {
                    int er = (info.Region >= 1 && info.Region <= 4) ? info.Region : 0;
                    if (er == 0 && pinBlocksByArea.ContainsKey(info.AreaDid70) && pinBlocksByArea[info.AreaDid70].Count > 0)
                        er = (int)((pinBlocksByArea[info.AreaDid70][0] >> 16) & 0xFFu);
                    if (er >= 1 && er <= 4) addBlockToArea(info, er, ecfg.BlockOffsetX, ecfg.BlockOffsetY, 420);
                }
            }
        }
        return areas;
    }

    // ---- Fast Structural Geometry Probe for an Area (EnvCells, Z-Span, Components, Overlap) ----
    public void AnalyzeAreaGeometry(AreaAuditInfo info) {
        if (info == null || info.Landblocks.Count == 0 || info.Region < 1 || info.Region > 4 || !CellByReg.ContainsKey(info.Region)) {
            if (info != null) info.RecommendedPolicy = "NO_GEOM";
            return;
        }
        var cDat = CellByReg[info.Region];
        var cFs  = CellFsByReg[info.Region];
        bool hasRealTerrain = false;
        int totalCells = 0;
        uint bestBlk = 0; int bestBlkCnt = 0;

        var cellPts = new List<double[]>(); // [wx, wy, wz]
        var cellAdj = new Dictionary<int, List<int>>();
        var cellPosByKey = new Dictionary<int, double[]>();

        foreach (uint packed in info.Landblocks) {
            int r = (int)((packed >> 16) & 0xFFu);
            int bx = (int)((packed >> 8) & 0xFFu);
            int by = (int)(packed & 0xFFu);
            if (r != info.Region) continue;

            // Check if 0x800RXXYY has non-flat terrain above void
            uint tDid = 0x80000000u | ((uint)r << 16) | ((uint)bx << 8) | (uint)by;
            if (!hasRealTerrain && cDat.ByDid.ContainsKey(tDid)) {
                var b00 = cDat.ReadDid(cFs, tDid);
                if (b00 != null && b00.Length >= 4460) {
                    int nonZero = 0; ushort firstH = BitConverter.ToUInt16(b00, 0x10);
                    for (int k = 0; k < 1089; k += 17) {
                        ushort hv = BitConverter.ToUInt16(b00, 0x10 + k * 2);
                        if (hv > 100 && hv != firstH) nonZero++;
                    }
                    if (nonZero >= 4) hasRealTerrain = true;
                }
            }

            uint eDid = 0x80200000u | ((uint)r << 16) | ((uint)bx << 8) | (uint)by;
            if (!cDat.ByDid.ContainsKey(eDid)) continue;
            var blk = cDat.ReadDid(cFs, eDid);
            if (blk == null || blk.Length < 48) continue;

            int blkCells = 0;
            byte regB = (byte)r, bBx = (byte)bx, bBy = (byte)by;
            var seenInBlk = new HashSet<int>();
            int keyBase = ((bx << 8) | by) << 12;
            for (int i = 0; i < blk.Length - 48; i++) {
                byte b0 = blk[i];
                if (((b0 & 0x9F) == 0x1B) && blk[i + 1] == regB && blk[i + 2] == bBx && blk[i + 3] == bBy) {
                    int cIdx = BitConverter.ToUInt16(blk, i + 4);
                    float ox = BitConverter.ToSingle(blk, i + 6), oy = BitConverter.ToSingle(blk, i + 10), oz = BitConverter.ToSingle(blk, i + 14);
                    if (float.IsNaN(ox) || Math.Abs(ox) > 4000 || Math.Abs(oy) > 4000 || Math.Abs(oz) > 4000) continue;
                    bool hasQ = ((b0 & 0x20) != 0);
                    int didOff = hasQ ? (i + 38) : (i + 22);
                    int pCntOff = didOff + 4;
                    if (pCntOff + 4 > blk.Length) continue;
                    uint envDid = BitConverter.ToUInt32(blk, didOff);
                    if ((envDid >> 24) != 0x01) continue;
                    uint nPortals = BitConverter.ToUInt32(blk, pCntOff);
                    if (nPortals > 40) continue;
                    if (!seenInBlk.Add(cIdx)) continue;
                    blkCells++;
                    double wx = (info.Landblocks.Count > 1 && ox >= -20 && ox <= 180 && oy >= -20 && oy <= 180) ? (bx * 160.0 + ox) : ox;
                    double wy = (info.Landblocks.Count > 1 && ox >= -20 && ox <= 180 && oy >= -20 && oy <= 180) ? (by * 160.0 + oy) : oy;
                    int ck = keyBase | cIdx;
                    cellPts.Add(new double[] { wx, wy, oz });
                    cellPosByKey[ck] = new double[] { wx, wy, oz };
                    var nbs = new List<int>();
                    int pOff = pCntOff + 4;
                    if (pOff + nPortals * 15 <= blk.Length) {
                        for (uint pi = 0; pi < nPortals; pi++) {
                            int nb = BitConverter.ToUInt16(blk, pOff + 4);
                            if (nb != cIdx && nb > 0 && nb < 4096) nbs.Add(keyBase | nb);
                            pOff += 15;
                        }
                    }
                    cellAdj[ck] = nbs;
                }
            }
            totalCells += blkCells;
            if (blkCells > bestBlkCnt) { bestBlkCnt = blkCells; bestBlk = eDid; }
        }

        info.TotalEnvCells = totalCells;
        info.BestInteriorBlockDid = bestBlk;
        info.BestInteriorCellCount = bestBlkCnt;

        if (cellPts.Count > 0) {
            double mnX = 1e9, mxX = -1e9, mnY = 1e9, mxY = -1e9, mnZ = 1e9, mxZ = -1e9;
            foreach (var pt in cellPts) {
                if (pt[0] < mnX) mnX = pt[0]; if (pt[0] > mxX) mxX = pt[0];
                if (pt[1] < mnY) mnY = pt[1]; if (pt[1] > mxY) mxY = pt[1];
                if (pt[2] < mnZ) mnZ = pt[2]; if (pt[2] > mxZ) mxZ = pt[2];
            }
            info.ZMin = Math.Round(mnZ, 1); info.ZMax = Math.Round(mxZ, 1);
            info.SpanX = Math.Round(mxX - mnX, 1); info.SpanY = Math.Round(mxY - mnY, 1);

            // Connected components + inter-component XY gap!
            foreach (var kv in cellAdj) foreach (int nb in kv.Value) {
                if (cellAdj.ContainsKey(nb) && !cellAdj[nb].Contains(kv.Key)) cellAdj[nb].Add(kv.Key);
            }
            var vis = new HashSet<int>();
            var comps = new List<double[]>(); // [minX,maxX,minY,maxY,cnt]
            foreach (int ck in cellAdj.Keys) {
                if (!vis.Add(ck)) continue;
                var q = new Queue<int>(); q.Enqueue(ck);
                double cx0 = 1e9, cx1 = -1e9, cy0 = 1e9, cy1 = -1e9; int cnt = 0;
                while (q.Count > 0) {
                    int u = q.Dequeue(); cnt++;
                    var pt = cellPosByKey[u];
                    if (pt[0] < cx0) cx0 = pt[0]; if (pt[0] > cx1) cx1 = pt[0];
                    if (pt[1] < cy0) cy0 = pt[1]; if (pt[1] > cy1) cy1 = pt[1];
                    foreach (int nb in cellAdj[u]) if (cellAdj.ContainsKey(nb) && vis.Add(nb)) q.Enqueue(nb);
                }
                if (cnt >= 2) comps.Add(new double[] { cx0, cx1, cy0, cy1, cnt });
            }
            info.ComponentCount = Math.Max(1, comps.Count);
            double maxGap = 0;
            for (int a = 0; a < comps.Count; a++) {
                double bestD = 1e9;
                for (int b = 0; b < comps.Count; b++) {
                    if (a == b) continue;
                    double dx = Math.Max(0, Math.Max(comps[a][0] - comps[b][1], comps[b][0] - comps[a][1]));
                    double dy = Math.Max(0, Math.Max(comps[a][2] - comps[b][3], comps[b][2] - comps[a][3]));
                    double d = Math.Sqrt(dx*dx + dy*dy);
                    if (d < bestD) bestD = d;
                }
                if (bestD < 1e8 && bestD > maxGap) maxGap = bestD;
            }
            info.MaxComponentGapM = Math.Round(maxGap, 1);

            // Vertical overlap ratio on 12m grid bins
            var xyBins = new Dictionary<long, List<double>>();
            foreach (var pt in cellPts) {
                long bk = ((long)((int)Math.Floor(pt[0] / 12.0)) << 32) ^ (uint)((int)Math.Floor(pt[1] / 12.0));
                if (!xyBins.ContainsKey(bk)) xyBins[bk] = new List<double>();
                xyBins[bk].Add(pt[2]);
            }
            int stackedBins = 0;
            foreach (var zs in xyBins.Values) {
                if (zs.Count < 2) continue;
                double lo = zs.Min(), hi = zs.Max();
                if (hi - lo >= 7.0) stackedBins++;
            }
            info.VerticalOverlapRatio = (xyBins.Count > 0) ? Math.Round((double)stackedBins / xyBins.Count, 3) : 0.0;
        } else {
            info.SpanX = (info.MaxBx - info.MinBx + 1) * 160.0;
            info.SpanY = (info.MaxBy - info.MinBy + 1) * 160.0;
        }

        double zSpan = (info.ZMax > info.ZMin) ? (info.ZMax - info.ZMin) : 0.0;
        if (totalCells <= 2 && !hasRealTerrain && info.InteriorBlockCount > 0) {
            info.RecommendedPolicy = "SKY_STRUCTURES";
        } else if (totalCells == 0 && (hasRealTerrain || info.TerrainBlockCount > 0 || info.ExtMap78 != 0)) {
            info.RecommendedPolicy = "OUTDOOR_TERRAIN";
        } else if (totalCells > 0 && hasRealTerrain && info.Landblocks.Count >= 4 && info.ExtMap78 != 0) {
            info.RecommendedPolicy = "HYBRID_OUTDOOR_INTERIOR";
        } else if (totalCells > 0 && info.ComponentCount >= 2 && info.ComponentCount <= 12 && info.MaxComponentGapM >= 55.0) {
            info.RecommendedPolicy = "MULTI_POCKET_TELEPORT";
        } else if (totalCells > 0 && (zSpan >= 35.0 || (zSpan >= 16.0 && info.VerticalOverlapRatio >= 0.30))) {
            info.RecommendedPolicy = "MULTI_FLOOR_VERTICAL";
        } else if (totalCells > 0 && totalCells <= 18 && Math.Max(info.SpanX, info.SpanY) <= 75.0) {
            info.RecommendedPolicy = "SINGLE_ARENA";
        } else if (totalCells > 0) {
            info.RecommendedPolicy = "STANDARD_INTERIOR";
        } else {
            info.RecommendedPolicy = "OUTDOOR_TERRAIN";
        }
    }

    // ---- Shared Helper Utilities ----
    static char EncodeZ(double z, double zBase, double zStep) {
        int idx = (int)Math.Round((z - zBase) / zStep);
        if (idx < 0) idx = 0; if (idx >= 64) idx = 63;
        return Z_ALPHA[idx];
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

    // Fast parallel separable box-blur softening strictly outside playable shadow borders (reduces WebP size 25-45% with zero playable-area loss!)
    static void ApplyOutOfBoundsSoftening(byte[] bgra, int W, int H, Func<int, int, double> oobBlendAt, int rad) {
        if (rad < 1 || W < 16 || H < 16) return;
        byte[] tmp = new byte[W * H * 4];
        int diam = 2 * rad + 1;
        double invDiam = 1.0 / diam;
        // Horizontal pass (parallel rows)
        System.Threading.Tasks.Parallel.For(0, H, y => {
            int ro = y * W;
            int sb = 0, sg = 0, sr = 0;
            for (int dx = -rad; dx <= rad; dx++) {
                int sx = Math.Max(0, Math.Min(W - 1, dx));
                int o = (ro + sx) * 4;
                sb += bgra[o]; sg += bgra[o + 1]; sr += bgra[o + 2];
            }
            for (int x = 0; x < W; x++) {
                int o = (ro + x) * 4;
                tmp[o] = (byte)(sb / diam); tmp[o + 1] = (byte)(sg / diam); tmp[o + 2] = (byte)(sr / diam);
                int rx = Math.Max(0, x - rad), ax = Math.Min(W - 1, x + rad + 1);
                int roR = (ro + rx) * 4, roA = (ro + ax) * 4;
                sb += bgra[roA] - bgra[roR]; sg += bgra[roA + 1] - bgra[roR + 1]; sr += bgra[roA + 2] - bgra[roR + 2];
            }
        });
        // Vertical pass + selective blend ONLY where oobBlendAt(x,y) > 0 (parallel columns)
        System.Threading.Tasks.Parallel.For(0, W, x => {
            int sb = 0, sg = 0, sr = 0;
            for (int dy = -rad; dy <= rad; dy++) {
                int sy = Math.Max(0, Math.Min(H - 1, dy));
                int o = (sy * W + x) * 4;
                sb += tmp[o]; sg += tmp[o + 1]; sr += tmp[o + 2];
            }
            for (int y = 0; y < H; y++) {
                double t = oobBlendAt(x, y);
                if (t > 0.01) {
                    int o = (y * W + x) * 4;
                    double bb = sb * invDiam, bg = sg * invDiam, br = sr * invDiam;
                    double omt = 1.0 - t;
                    bgra[o]     = (byte)(bgra[o]     * omt + bb * t);
                    bgra[o + 1] = (byte)(bgra[o + 1] * omt + bg * t);
                    bgra[o + 2] = (byte)(bgra[o + 2] * omt + br * t);
                }
                int ry = Math.Max(0, y - rad), ay = Math.Min(H - 1, y + rad + 1);
                int roR = (ry * W + x) * 4, roA = (ay * W + x) * 4;
                sb += tmp[roA] - tmp[roR]; sg += tmp[roA + 1] - tmp[roR + 1]; sr += tmp[roA + 2] - tmp[roR + 2];
            }
        });
    }

    static double[,] ChamferDistBool(bool[,] mask, int H, int W) {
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

    static bool SliceTriAtZ(double u0, double v0, double z0, double u1, double v1, double z1, double u2, double v2, double z2, double zp,
                            out double au, out double av, out double bu, out double bv) {
        au = av = bu = bv = 0;
        int cnt = 0;
        // Edge 0-1
        if ((z0 <= zp && z1 >= zp) || (z1 <= zp && z0 >= zp)) {
            double dz = z1 - z0;
            if (Math.Abs(dz) >= 1e-6) {
                double t = (zp - z0) / dz;
                au = u0 + (u1 - u0) * t; av = v0 + (v1 - v0) * t; cnt = 1;
            }
        }
        // Edge 1-2
        if ((z1 <= zp && z2 >= zp) || (z2 <= zp && z1 >= zp)) {
            double dz = z2 - z1;
            if (Math.Abs(dz) >= 1e-6) {
                double t = (zp - z1) / dz;
                double iu = u1 + (u2 - u1) * t, iv = v1 + (v2 - v1) * t;
                if (cnt == 0) { au = iu; av = iv; cnt = 1; }
                else if (Math.Abs(iu - au) + Math.Abs(iv - av) > 1e-4) { bu = iu; bv = iv; return true; }
            }
        }
        // Edge 2-0
        if ((z2 <= zp && z0 >= zp) || (z0 <= zp && z2 >= zp)) {
            double dz = z0 - z2;
            if (Math.Abs(dz) >= 1e-6) {
                double t = (zp - z2) / dz;
                double iu = u2 + (u0 - u2) * t, iv = v2 + (v0 - v2) * t;
                if (cnt == 0) { au = iu; av = iv; cnt = 1; }
                else if (Math.Abs(iu - au) + Math.Abs(iv - av) > 1e-4) { bu = iu; bv = iv; return true; }
            }
        }
        return false;
    }

    static void UpdateWalkableDeckZ(ref double zCur, double zp) {
        if (zCur < VOID_Z) zCur = zp;
        else if (zp < zCur - 3.2) zCur = zp;
        else if (zp > zCur && zp <= zCur + 3.2) zCur = zp;
    }

    static string ClassifyHavokRole(string ename) {
        string lo = ename.ToLowerInvariant();
        if (lo.Contains("water_physics") || lo.Contains("water_volume") || lo.Contains("lava_volume")) return "ignore";
        if (IsWalkableTreeStructure(ename)) {
            if (lo.Contains("spiral") || lo.Contains("offramp") || lo.Contains("ramp") || lo.Contains("stair")) return "stair";
            return "bridge";
        }
        if (lo.Contains("invisible") || lo.Contains("collision") || lo.Contains("physics") ||
            lo.Contains("blocker") || lo.Contains("barrier") || lo.Contains("clip") || lo.Contains("killplane"))
            return "phys";
        if (ShouldSkipVisualEntity(ename) || IsFoliageEntity(ename) ||
            lo.Contains("banner") || lo.Contains("flag") || lo.Contains("lamp") || lo.Contains("torch") ||
            lo.Contains("brazier") || lo.Contains("sign") || lo.Contains("rope") || lo.Contains("chain") ||
            lo.Contains("barrel") || lo.Contains("crate") || lo.Contains("box") || lo.Contains("table") ||
            lo.Contains("chair") || lo.Contains("bench") || lo.Contains("cart") || lo.Contains("wagon") ||
            lo.Contains("awning") || lo.Contains("stall") || lo.Contains("tent") || lo.Contains("sail") ||
            lo.Contains("ship") || lo.Contains("boat") || lo.Contains("galleon") || lo.Contains("door_") ||
            lo.Contains("event_festival_") || lo.Contains("seagull"))
            return "ignore";
        if (lo.Contains("stair") || lo.Contains("ramp") || lo.Contains("steps") || lo.Contains("step_") || lo.Contains("_step")) return "stair";
        if (lo.Contains("bridge") || lo.Contains("pier") || lo.Contains("dock") || lo.Contains("catwalk") ||
            lo.Contains("walkway") || lo.Contains("overpass") || lo.Contains("wharf") || lo.Contains("jetty") ||
            lo.Contains("boardwalk") || lo.Contains("causeway") || lo.Contains("aqueduct") ||
            lo.Contains("pipe")) return "bridge";
        if (lo.Contains("platform") || lo.Contains("plaza") || lo.Contains("deck") || lo.Contains("terrace") ||
            lo.Contains("road") || lo.Contains("street") || lo.Contains("sidewalk") || lo.Contains("cobble") ||
            lo.Contains("paving") || lo.Contains("courtyard") || lo.Contains("riser") || lo.Contains("balcony") ||
            lo.Contains("landing") || lo.Contains("overlook") || lo.Contains("floor_metal") || lo.Contains("floor_")) return "platform";
        if (lo.Contains("buttress") || lo.Contains("butress") || lo.Contains("spire") ||
            lo.Contains("_column_") || lo.Contains("mpillar") || lo.Contains("pillar_base") || lo.Contains("_rail_")) return "walk_under";
        return "solid";
    }

    static void ApplyPronouncedDungeonWalls(
        byte[] finalRgb, byte[] rBuf, byte[] gBuf, byte[] bBuf, byte[] maskBuf, byte[] reachMask,
        double[] distOut, byte[] vertWallMask, int W, int H, double pxPerM, byte[] gammaLut)
    {
        double avgR = 0, avgG = 0, avgB = 0; int avgCnt = 0;
        for (int i = 0; i < W * H; i += 7) {
            if (maskBuf[i] == 1 || maskBuf[i] == 2) { avgR += rBuf[i]; avgG += gBuf[i]; avgB += bBuf[i]; avgCnt++; }
        }
        if (avgCnt > 0) { avgR /= avgCnt; avgG /= avgCnt; avgB /= avgCnt; }
        else { avgR = 112; avgG = 108; avgB = 100; }
        double baseWallR = avgR * 0.50 + 132.0 * 0.50;
        double baseWallG = avgG * 0.50 + 128.0 * 0.50;
        double baseWallB = avgB * 0.50 + 120.0 * 0.50;

        double innerCrevM = 0.24, wallTopEndM = 1.05, outerBevelM = 1.38;
        for (int py = 1; py < H - 1; py++) {
            int ro = py * W;
            for (int px = 1; px < W - 1; px++) {
                int idx = ro + px;
                if (reachMask[idx] != 0) {
                    if (reachMask[idx - 1] == 0 || reachMask[idx + 1] == 0 || reachMask[idx - W] == 0 || reachMask[idx + W] == 0) {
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
                    outR = wR * shade; outG = wG * shade; outB = wB * shade; alpha = 0.92;
                } else if (dM <= wallTopEndM) {
                    double u = (dM - innerCrevM) / (wallTopEndM - innerCrevM);
                    double crest = (u < 0.30) ? (1.26 - u * 0.45) : (1.12 - (u - 0.30) * 0.38);
                    double mult = 0.68 * crest * (1.0 + bevelDot * 0.28);
                    outR = wR * mult; outG = wG * mult; outB = wB * mult;
                    alpha = (maskBuf[idx] == 0) ? 0.96 : (0.94 - u * 0.14);
                } else {
                    double u = (dM - wallTopEndM) / (outerBevelM - wallTopEndM);
                    double shade = 0.24 * (1.0 - 0.4 * u);
                    outR = wR * shade; outG = wG * shade; outB = wB * shade; alpha = (1.0 - u) * 0.88;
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

    // ========================================================================
    // 2. Unified Outdoor Hub / Wilderness / Outdoor-Quest Full-Shader Renderer
    // ========================================================================
    public OutdoorBakeResult RenderOutdoorZone(OutdoorRenderSpec spec) {
        int reg = (spec.Region >= 1 && spec.Region <= 4) ? spec.Region : 1;
        var cdat = CellByReg[reg];
        var cFs  = CellFsByReg[reg];
        var tDefs = GetTerrainTable(reg);
        TerrainLayerFS baseGrass = tDefs.ContainsKey(0) ? tDefs[0] : null;

        // Fetch all world pins first so outlier-cluster pruning can score contiguous landblock clusters by pins + terrain!
        var allPins = GetAllWorldPins();
        var pinCountByBlk = new Dictionary<int, int>();
        foreach (var p in allPins) {
            if (p.Region != reg) continue;
            if (spec.AreaDid70 != 0 && p.AreaDid != spec.AreaDid70) continue;
            int bk = (p.Lx << 8) | p.Ly;
            pinCountByBlk[bk] = pinCountByBlk.ContainsKey(bk) ? (pinCountByBlk[bk] + 1) : 1;
        }

        // Trim outlier distant landblocks ONLY when AutoCropToPlayable is enabled (manual box overrides like Isle of Dread keep full bounds!)
        if (spec.AutoCropToPlayable && ((spec.AllowedLandblocks != null && spec.AllowedLandblocks.Length > 0) ||
            (!spec.IsSkyHub && ((spec.Bx1 - spec.Bx0) >= 6 || (spec.By1 - spec.By0) >= 6)))) {
            var validBlks = new HashSet<int>();
            if (spec.AllowedLandblocks != null && spec.AllowedLandblocks.Length > 0) {
                foreach (uint pk in spec.AllowedLandblocks) {
                    int r = (int)((pk >> 16) & 0xFFu), bx = (int)((pk >> 8) & 0xFFu), by = (int)(pk & 0xFFu);
                    if (r != reg) continue;
                    int bk = (bx << 8) | by;
                    if (spec.IsSkyHub || pinCountByBlk.ContainsKey(bk)) { validBlks.Add(bk); continue; }
                    uint d00 = 0x80000000u | ((uint)reg << 16) | ((uint)bx << 8) | (uint)by;
                    var b00t = cdat.ReadDid(cFs, d00);
                    if (b00t != null && b00t.Length >= 4460) {
                        int nz = 0; ushort f0 = BitConverter.ToUInt16(b00t, 0x10);
                        for (int k = 0; k < 1089; k += 17) { ushort hv = BitConverter.ToUInt16(b00t, 0x10 + k * 2); if (hv > 120 && hv != f0) nz++; }
                        if (nz >= 4) { validBlks.Add(bk); continue; }
                    }
                    uint d20 = 0x80200000u | ((uint)reg << 16) | ((uint)bx << 8) | (uint)by;
                    if (cdat.ByDid.ContainsKey(d20) && cdat.ByDid[d20].Size >= 2500) validBlks.Add(bk);
                }
            } else {
                for (int bx = spec.Bx0; bx <= spec.Bx1; bx++) for (int by = spec.By0; by <= spec.By1; by++) {
                    uint d00 = 0x80000000u | ((uint)reg << 16) | ((uint)bx << 8) | (uint)by;
                    var b00t = cdat.ReadDid(cFs, d00);
                    if (b00t == null || b00t.Length < 4460) continue;
                    int nz = 0; ushort f0 = BitConverter.ToUInt16(b00t, 0x10);
                    for (int k = 0; k < 1089; k += 17) { ushort hv = BitConverter.ToUInt16(b00t, 0x10 + k * 2); if (hv > 120 && hv != f0) nz++; }
                    if (nz >= 4) validBlks.Add((bx << 8) | by);
                }
            }
            if (validBlks.Count > 0) {
                var visB = new HashSet<int>();
                List<int> bestComp = null; int bestScore = -1;
                foreach (int bk in validBlks) {
                    if (!visB.Add(bk)) continue;
                    var comp = new List<int>(); var qb = new Queue<int>(); qb.Enqueue(bk);
                    int cPins = 0;
                    while (qb.Count > 0) {
                        int u = qb.Dequeue(); comp.Add(u);
                        if (pinCountByBlk.ContainsKey(u)) cPins += pinCountByBlk[u];
                        int ux = u >> 8, uy = u & 0xFF;
                        int[] dxs = { 1, -1, 0, 0, 1, -1, 1, -1 }, dys = { 0, 0, 1, -1, 1, 1, -1, -1 };
                        for (int di = 0; di < 8; di++) {
                            int nk = ((ux + dxs[di]) << 8) | (uy + dys[di]);
                            if (validBlks.Contains(nk) && visB.Add(nk)) qb.Enqueue(nk);
                        }
                    }
                    int sc = cPins * 40 + comp.Count;
                    if (bestComp == null || sc > bestScore) { bestComp = comp; bestScore = sc; }
                }
                if (bestComp != null && bestComp.Count >= 1) {
                    int nBx0 = 999, nBx1 = -1, nBy0 = 999, nBy1 = -1;
                    foreach (int u in bestComp) {
                        int ux = u >> 8, uy = u & 0xFF;
                        if (ux < nBx0) nBx0 = ux; if (ux > nBx1) nBx1 = ux;
                        if (uy < nBy0) nBy0 = uy; if (uy > nBy1) nBy1 = uy;
                    }
                    // Guard against runaway bounding boxes (>14 blocks on a side): clamp tightly around pin bounding box + 1 block if pins exist!
                    if (((nBx1 - nBx0) > 14 || (nBy1 - nBy0) > 14) && pinCountByBlk.Count > 0) {
                        int pBx0 = 999, pBx1 = -1, pBy0 = 999, pBy1 = -1;
                        foreach (int u in bestComp) {
                            if (!pinCountByBlk.ContainsKey(u)) continue;
                            int ux = u >> 8, uy = u & 0xFF;
                            if (ux < pBx0) pBx0 = ux; if (ux > pBx1) pBx1 = ux;
                            if (uy < pBy0) pBy0 = uy; if (uy > pBy1) pBy1 = uy;
                        }
                        if (pBx1 >= pBx0) {
                            nBx0 = Math.Max(nBx0, pBx0 - 1); nBx1 = Math.Min(nBx1, pBx1 + 1);
                            nBy0 = Math.Max(nBy0, pBy0 - 1); nBy1 = Math.Min(nBy1, pBy1 + 1);
                        }
                    }
                    spec.Bx0 = nBx0; spec.Bx1 = nBx1; spec.By0 = nBy0; spec.By1 = nBy1;
                }
            }
        }

        // Collect all outdoor pins strictly inside the tightened contiguous landblock box (also catches village sub-area pins like Ludendorf inside Lamordia!)
        var zonePins = new List<DdoMapPin>();
        double wBxMin = spec.Bx0 * 160.0, wBxMax = (spec.Bx1 + 1) * 160.0;
        double wByMin = spec.By0 * 160.0, wByMax = (spec.By1 + 1) * 160.0;
        foreach (var p in allPins) {
            if (p.Region != reg) continue;
            double mx = p.Lx * 160.0 + p.X, my = p.Ly * 160.0 + p.Y;
            bool inBox = (mx >= wBxMin && mx <= wBxMax && my >= wByMin && my <= wByMax);
            if (inBox) zonePins.Add(p);
        }

        // Load terrain heightmaps & splats across [Bx0..Bx1] x [By0..By1]
        int bx0 = spec.Bx0, bx1 = spec.Bx1, by0 = spec.By0, by1 = spec.By1;
        int nBx = bx1 - bx0 + 1, nBy = by1 - by0 + 1;
        int hmW = nBx * 32 + 1, hmH = nBy * 32 + 1;
        double[,] hm = new double[hmH, hmW];
        for (int y = 0; y < hmH; y++) for (int x = 0; x < hmW; x++) hm[y, x] = -1e6;
        var splats = new List<Tuple<TerrainLayerFS, byte[], int, int>>[nBy, nBx];
        double terrMinZ = 1e9, terrMaxZ = -1e9;
        int validTerrPts = 0;

        for (int dbx = 0; dbx < nBx; dbx++) for (int dby = 0; dby < nBy; dby++) {
            uint did00 = 0x80000000u | ((uint)reg << 16) | ((uint)(bx0 + dbx) << 8) | (uint)(by0 + dby);
            var b00 = cdat.ReadDid(cFs, did00);
            if (b00 == null || b00.Length < 4460) continue;
            for (int x = 0; x <= 32; x++) for (int y = 0; y <= 32; y++) {
                double hz = BitConverter.ToUInt16(b00, 0x10 + (x * 33 + y) * 2) / 32.7675;
                hm[dby * 32 + y, dbx * 32 + x] = hz;
                if (hz > 5.0 && hz < 1400.0) {
                    if (hz < terrMinZ) terrMinZ = hz;
                    if (hz > terrMaxZ) terrMaxZ = hz;
                    validTerrPts++;
                }
            }
            var slist = new List<Tuple<TerrainLayerFS, byte[], int, int>>();
            int recStart = -1; int nLayers = 0;
            int fallbackStart = -1; int fallbackN = 0;
            int maxScan = Math.Min(40000, b00.Length - 24);
            for (int cand = 4380; cand <= maxScan; cand++) {
                uint nL = BitConverter.ToUInt32(b00, cand - 4);
                if (nL < 1 || nL > 48 || cand + (int)nL * 17 > b00.Length) continue;
                int validRecs = 0, real41Cnt = 0;
                for (int ck = 0; ck < (int)nL; ck++) {
                    uint lk = BitConverter.ToUInt32(b00, cand + ck * 17);
                    uint sk = BitConverter.ToUInt32(b00, cand + ck * 17 + 4);
                    if (lk >= 1024 || (sk != 0 && (sk >> 24) != 0x41)) break;
                    validRecs++;
                    if (sk != 0 && HasSurface41(sk)) real41Cnt++;
                }
                if (validRecs == (int)nL) {
                    if (real41Cnt >= 1) { recStart = cand; nLayers = (int)nL; break; }
                    if (fallbackStart < 0 && nL == 1 && cand >= 4445 && cand <= 4520 && BitConverter.ToUInt32(b00, cand) < 512) {
                        fallbackStart = cand; fallbackN = 1;
                    }
                }
            }
            if (recStart < 0 && fallbackStart > 0) { recStart = fallbackStart; nLayers = fallbackN; }
            if (recStart > 0) {
                for (int k = 0; k < nLayers && recStart + k * 17 + 8 <= b00.Length; k++) {
                    uint lid = BitConverter.ToUInt32(b00, recStart + k * 17);
                    uint splatDid = BitConverter.ToUInt32(b00, recStart + k * 17 + 4);
                    if (lid >= 1024 || !tDefs.ContainsKey(lid)) continue;
                    var ldef = tDefs[lid];
                    if (ldef.Name != null && (ldef.Name.IndexOf("For Dev Only", StringComparison.OrdinalIgnoreCase) >= 0 || ldef.Name.IndexOf("GRID (", StringComparison.OrdinalIgnoreCase) >= 0)) continue;
                    if (ldef.Tex == null && ldef.Tex40 != 0) ldef.Tex = LoadTex40(ldef.Tex40);
                    if (ldef.Tex == null) continue;
                    if (splatDid == 0) {
                        if (k == 0 || lid != 0) slist.Add(Tuple.Create(ldef, (byte[])null, 0, 0));
                        continue;
                    }
                    if (!HasSurface41(splatDid)) continue;
                    var sb = ReadSurface41(splatDid);
                    if (sb != null && sb.Length >= 28 && BitConverter.ToUInt32(sb, 16) == 0x1Cu) {
                        int sw = BitConverter.ToInt32(sb, 8), sh = BitConverter.ToInt32(sb, 12);
                        if (sw >= 16 && sw <= 1024 && sh >= 16 && sh <= 1024 && sb.Length >= 24 + sw * sh) {
                            byte[] mask = new byte[sw * sh];
                            Buffer.BlockCopy(sb, 24, mask, 0, sw * sh);
                            slist.Add(Tuple.Create(ldef, mask, sw, sh));
                        }
                    }
                }
            }
            splats[dby, dbx] = slist;
        }
        bool isSky = spec.IsSkyHub || (validTerrPts < 50);

        // Scan static entities across [bx0..bx1] x [by0..by1] (visual pass + water_volume/lava_volume & ocean_surf/boat/dock WaterZ auto-detect!)
        var placedVisual = new List<Tuple<uint, double[], double[], string>>();
        var waterVols = new List<double[]>();
        var lavaVols  = new List<double[]>();
        var surfHintZs = new List<double>();
        var boatHintZs = new List<double>();
        var dockHintZs = new List<double>();
        double entMinX = 1e9, entMaxX = -1e9, entMinY = 1e9, entMaxY = -1e9, entMinZ = 1e9, entMaxZ = -1e9;
        uint entBase = 0x80200000u | ((uint)reg << 16);
        byte regHi = (byte)(reg << 4);
        for (int bx = bx0; bx <= bx1; bx++) for (int by = by0; by <= by1; by++) {
            var b21 = cdat.ReadDid(cFs, entBase | ((uint)bx << 8) | (uint)by);
            if (b21 == null || b21.Length < 48) continue;
            var entOffs = new List<int>();
            for (int si = 0; si <= b21.Length - 48; si++) {
                if (b21[si+3] == 0x01 && (b21[si+2] & 0xF0) == regHi && b21[si+7] == 0x47) { entOffs.Add(si); si += 39; }
            }
            for (int oi = 0; oi < entOffs.Count; oi++) {
                int i = entOffs[oi];
                int entLim = (oi + 1 < entOffs.Count) ? entOffs[oi + 1] : Math.Min(b21.Length, i + 260);
                uint did47 = BitConverter.ToUInt32(b21, i + 4);
                if (!GameLogic.ByDid.ContainsKey(did47)) continue;
                float ex = BitConverter.ToSingle(b21, i + 8), ey = BitConverter.ToSingle(b21, i + 12), ez = BitConverter.ToSingle(b21, i + 16);
                double qw = BitConverter.ToSingle(b21, i + 20), qx = BitConverter.ToSingle(b21, i + 24), qy = BitConverter.ToSingle(b21, i + 28), qz = BitConverter.ToSingle(b21, i + 32);
                if (float.IsNaN(ex) || (!isSky && (ex < -30 || ex > 190 || ey < -30 || ey > 190)) || (isSky && (Math.Abs(ex) > 2500 || Math.Abs(ey) > 2500)) || ez < spec.MinEntityZ || ez > spec.MaxEntityZ) continue;
                string ename = ""; int nameEnd = Math.Min(entLim, i + 120);
                int lim = Math.Min(entLim - 7, i + 260);
                for (int p = i + 36; p < lim; p++) {
                    if (b21[p]=='.' && b21[p+1]=='e' && b21[p+2]=='n' && b21[p+3]=='t' && b21[p+4]=='i' && b21[p+5]=='t' && b21[p+6]=='y') {
                        int s = p; while (s > i + 36 && b21[s-1] >= 32 && b21[s-1] < 127) s--;
                        ename = Encoding.ASCII.GetString(b21, s, p + 7 - s); nameEnd = p; break;
                    }
                }
                double sx = 1, sy = 1, sz = 1;
                TryExtractEntityScale(b21, i + 36, nameEnd, out sx, out sy, out sz);
                double ql = Math.Sqrt(qw*qw + qx*qx + qy*qy + qz*qz);
                if (ql > 1e-5) { qw /= ql; qx /= ql; qy /= ql; qz /= ql; } else { qw = 1; qx = qy = qz = 0; }
                double wx = bx * 160.0 + ex, wy = by * 160.0 + ey;
                // Detect inline lava-physics-plane markers (e.g. The Cogs scaled 0x470023BD lava lakes, which omit .entity!)
                string entAscii = (entLim > i + 36) ? Encoding.ASCII.GetString(b21, i + 36, entLim - (i + 36)) : "";
                if (entAscii.IndexOf("lava-physics-plane", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    entAscii.IndexOf("lava_physics", StringComparison.OrdinalIgnoreCase) >= 0) {
                    double lpx = 1, lpy = 1, lpz = 1;
                    TryExtractEntityScale(b21, i + 36, entLim, out lpx, out lpy, out lpz);
                    double hw = 7.5 * lpx, hl = 7.5 * lpy, topZ = ez + 0.2 * lpz, vh = Math.Max(4.0, 0.4 * lpz);
                    if (did47 != 0x470023BDu) {
                        var hcs = LoadEnt47Havok(did47, true);
                        if (hcs.Count > 0) {
                            double mnX=1e9, mxX=-1e9, mnY=1e9, mxY=-1e9, mxZ=-1e9, mnZ=1e9;
                            foreach (var hc in hcs) {
                                var vs = hc.Item1;
                                for (int k = 0; k < vs.Length; k += 3) {
                                    if (vs[k] < mnX) mnX = vs[k]; if (vs[k] > mxX) mxX = vs[k];
                                    if (vs[k+1] < mnY) mnY = vs[k+1]; if (vs[k+1] > mxY) mxY = vs[k+1];
                                    if (vs[k+2] < mnZ) mnZ = vs[k+2]; if (vs[k+2] > mxZ) mxZ = vs[k+2];
                                }
                            }
                            if (mxX > mnX && mxY > mnY) {
                                hw = (mxX - mnX) * 0.5 * lpx;
                                hl = (mxY - mnY) * 0.5 * lpy;
                                topZ = ez + mxZ * lpz;
                                vh = Math.Max(4.0, (mxZ - mnZ) * lpz);
                            }
                        }
                    }
                    lavaVols.Add(new double[] { wx, wy, topZ, qw, qx, qy, qz, hw, hl, vh });
                    continue;
                }
                string elo = ename.ToLowerInvariant();
                if (elo.Contains("ocean_surf") || elo.Contains("water_surface") || elo.Contains("water_plane") || elo.Contains("water_level")) surfHintZs.Add(ez);
                else if (elo.Contains("lifeboat") || elo.Contains("steamboat") || elo.Contains("rowboat") || elo.Contains("_boat_") || elo.Contains("boat_tied")) boatHintZs.Add(ez);
                else if (elo.Contains("dock_simple") || elo.Contains("poles_boat") || elo.Contains("_pier_") || elo.Contains("wharf") || elo.Contains("jetty")) dockHintZs.Add(ez);
                if (elo.Contains("water_volume")) {
                    double vw = 10, vl = 10, vh = 4;
                    var wm = Regex.Match(elo, @"(\d+)x(\d+)y_?(\d+)z");
                    if (wm.Success) { vw = double.Parse(wm.Groups[1].Value); vl = double.Parse(wm.Groups[2].Value); vh = double.Parse(wm.Groups[3].Value); }
                    waterVols.Add(new double[] { wx, wy, ez, qw, qx, qy, qz, vw * 0.5 * sx, vl * 0.5 * sy, vh * sz });
                    continue;
                }
                if (elo.Contains("lava_volume")) {
                    double vw = 15, vl = 15, vh = 5;
                    var wm = Regex.Match(elo, @"(\d+)x(\d+)y_?(\d+)z");
                    if (wm.Success) { vw = double.Parse(wm.Groups[1].Value); vl = double.Parse(wm.Groups[2].Value); vh = double.Parse(wm.Groups[3].Value); }
                    lavaVols.Add(new double[] { wx, wy, ez, qw, qx, qy, qz, vw * 0.5 * sx, vl * 0.5 * sy, vh * sz });
                    continue;
                }
                if (did47 == 0x470003E6u || did47 == 0x47005733u) continue;
                if (ename.Length > 0 && ShouldSkipVisualEntity(ename)) continue;
                if (elo.Contains("sharn_cogs_platform") && (sx >= 3.0 || sy >= 3.0) && ez > 165.0) continue;
                if (ename.Length == 0 && (did47 >= 0x47002B80u && did47 <= 0x47002C80u)) continue;
                if (wx < entMinX) entMinX = wx; if (wx > entMaxX) entMaxX = wx;
                if (wy < entMinY) entMinY = wy; if (wy > entMaxY) entMaxY = wy;
                if (ez < entMinZ) entMinZ = ez; if (ez > entMaxZ) entMaxZ = ez;
                placedVisual.Add(Tuple.Create(did47, new double[] { wx, wy, ez, qw, qx, qy, qz }, new double[] { sx, sy, sz }, ename));
            }
        }
        // Auto-detect coastal WaterZ from ocean_surf / boat / dock entities (0m offset for surf/boats, -1.4m for piers/docks!)
        if (!isSky && double.IsNaN(spec.WaterZ) && validTerrPts > 100) {
            double candWZ = double.NaN;
            if (surfHintZs.Count >= 1) { surfHintZs.Sort(); candWZ = surfHintZs[surfHintZs.Count / 2]; }
            else if (boatHintZs.Count >= 1) { boatHintZs.Sort(); candWZ = boatHintZs[boatHintZs.Count / 2]; }
            else if (dockHintZs.Count >= 1) { dockHintZs.Sort(); candWZ = dockHintZs[dockHintZs.Count / 2] - 1.4; }
            if (!double.IsNaN(candWZ) && candWZ > terrMinZ + 1.5 && candWZ < terrMaxZ - 3.0) {
                int belowCnt = 0, totalHm = 0;
                for (int gy = 0; gy < hmH; gy += 2) for (int gx = 0; gx < hmW; gx += 2) {
                    if (hm[gy, gx] > 5.0 && hm[gy, gx] < 1400.0) { totalHm++; if (hm[gy, gx] < candWZ) belowCnt++; }
                }
                double frac = (totalHm > 0) ? ((double)belowCnt / totalHm) : 0;
                if (frac >= 0.03 && frac <= 0.85) spec.WaterZ = candWZ;
            }
        }

        // Determine crisp tight world framing!
        // Use pin bounds + entity bounds intersected with landblock bounds (plus generous padding), OR full 0x41 map frame if pins span wide.
        double frameMinX = wBxMin, frameMaxX = wBxMax, frameMinY = wByMin, frameMaxY = wByMax;
        if (spec.AutoCropToPlayable) {
            double pMinX = 1e9, pMaxX = -1e9, pMinY = 1e9, pMaxY = -1e9;
            foreach (var p in zonePins) {
                double mx = p.Lx * 160.0 + p.X, my = p.Ly * 160.0 + p.Y;
                if (mx < pMinX) pMinX = mx; if (mx > pMaxX) pMaxX = mx;
                if (my < pMinY) pMinY = my; if (my > pMaxY) pMaxY = my;
            }
            if (isSky && entMaxX > entMinX) {
                bool singleSkyBlk2 = (bx0 == bx1 && by0 == by1);
                double skyMinX = entMinX, skyMaxX = entMaxX, skyMinY = entMinY, skyMaxY = entMaxY;
                if (zonePins.Count > 0) {
                    if (pMinX < skyMinX) skyMinX = pMinX;
                    if (pMaxX > skyMaxX) skyMaxX = pMaxX;
                    if (pMinY < skyMinY) skyMinY = pMinY;
                    if (pMaxY > skyMaxY) skyMaxY = pMaxY;
                }
                frameMinX = singleSkyBlk2 ? (skyMinX - 28.0) : Math.Max(wBxMin, skyMinX - 28.0);
                frameMaxX = singleSkyBlk2 ? (skyMaxX + 28.0) : Math.Min(wBxMax, skyMaxX + 28.0);
                frameMinY = singleSkyBlk2 ? (skyMinY - 28.0) : Math.Max(wByMin, skyMinY - 28.0);
                frameMaxY = singleSkyBlk2 ? (skyMaxY + 28.0) : Math.Min(wByMax, skyMaxY + 28.0);
            } else if (zonePins.Count >= 3 && (pMaxX - pMinX) > 40.0) {
                double pad = Math.Max(65.0, Math.Min(160.0, Math.Max(pMaxX - pMinX, pMaxY - pMinY) * 0.14));
                frameMinX = Math.Max(wBxMin, pMinX - pad);
                frameMaxX = Math.Min(wBxMax, pMaxX + pad);
                frameMinY = Math.Max(wByMin, pMinY - pad);
                frameMaxY = Math.Min(wByMax, pMaxY + pad);
            } else if (entMaxX > entMinX + 40.0) {
                frameMinX = Math.Max(wBxMin, entMinX - 40.0);
                frameMaxX = Math.Min(wBxMax, entMaxX + 40.0);
                frameMinY = Math.Max(wByMin, entMinY - 40.0);
                frameMaxY = Math.Min(wByMax, entMaxY + 40.0);
            }
        }
        double worldW = Math.Max(80.0, frameMaxX - frameMinX);
        double worldH = Math.Max(80.0, frameMaxY - frameMinY);
        int maxPx = Math.Max(1400, Math.Min(4096, spec.MaxSidePx));
        double targetPpm = (spec.TargetPxPerM > 0.5) ? spec.TargetPxPerM : 5.0; // 0.20 m/px!
        double pxPerM = Math.Min(maxPx / Math.Max(worldW, worldH), targetPpm);
        // Safe GPU pixel-budget guard (<= 13.5 MP) so giant square wildernesses stay fast & browser-GPU friendly!
        if ((worldW * pxPerM) * (worldH * pxPerM) > 13500000.0) {
            pxPerM = Math.Sqrt(13500000.0 / (worldW * worldH));
        }
        int W = Math.Max(800, Math.Min(maxPx, (int)Math.Round(worldW * pxPerM)));
        int H = Math.Max(600, Math.Min(maxPx, (int)Math.Round(worldH * pxPerM)));
        // Logical SVG viewBox scaled cleanly to width=1000 (standard hub coordinate space!)
        int origW = 1000;
        int origH = Math.Max(400, (int)Math.Round(1000.0 * H / W));
        double ax = worldW / origW, bxC = frameMinX;
        double ay = -worldH / origH, byC = frameMaxY;
        double uScale = (double)origW / W, vScale = (double)origH / H;

        // Sun & Lighting setup
        double lx = -0.48, ly = 0.44, lz = 0.76;
        double llen = Math.Sqrt(lx*lx + ly*ly + lz*lz); lx /= llen; ly /= llen; lz /= llen;
        double hvx = lx, hvy = ly, hvz = lz + 1.0;
        double hlen = Math.Sqrt(hvx*hvx + hvy*hvy + hvz*hvz); hvx /= hlen; hvy /= hlen; hvz /= hlen;
        byte[] gammaLut = new byte[256];
        for (int gi = 0; gi < 256; gi++) gammaLut[gi] = (byte)Math.Max(0, Math.Min(255, (int)Math.Round(Math.Pow(gi / 255.0, 0.88) * 255.0)));

        float[] zBuf = new float[W * H];
        byte[] rBuf = new byte[W * H], gBuf = new byte[W * H], bBuf = new byte[W * H];
        for (int i = 0; i < W * H; i++) { zBuf[i] = -1e9f; rBuf[i] = 16; gBuf[i] = 20; bBuf[i] = 26; }

        double oxW = bx0 * 160.0, oyW = by0 * 160.0;
        double[,] vnx = new double[hmH, hmW], vny = new double[hmH, hmW], vnz = new double[hmH, hmW];
        if (!isSky) {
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

            // PASS 1: Terrain Heightmap + Splats + Water/Lava
            for (int py = 0; py < H; py++) {
                double my = ay * ((py + 0.5) * vScale) + byC;
                double gyf = (my - oyW) / 5.0; if (gyf < 0 || gyf >= hmH - 1) continue;
                int gy0 = (int)gyf; double fy = gyf - gy0;
                int dby = Math.Max(0, Math.Min(nBy - 1, (int)((my - oyW) / 160.0)));
                double ly01 = ((my - oyW) - dby * 160.0) / 160.0;
                for (int px = 0; px < W; px++) {
                    double mx = ax * ((px + 0.5) * uScale) + bxC;
                    double gxf = (mx - oxW) / 5.0; if (gxf < 0 || gxf >= hmW - 1) continue;
                    int gx0 = (int)gxf; double fx = gxf - gx0;
                    double z = hm[gy0, gx0]*(1-fx)*(1-fy) + hm[gy0, gx0+1]*fx*(1-fy) + hm[gy0+1, gx0]*(1-fx)*fy + hm[gy0+1, gx0+1]*fx*fy;
                    if (z < -1e5) continue;
                    double cr = 96, cg = 108, cb = 84, da = 255;
                    if (baseGrass != null && baseGrass.Tex != null) {
                        SampleTexBilinearRGBA(baseGrass.Tex, mx * baseGrass.ScaleX, my * baseGrass.ScaleY, out cr, out cg, out cb, out da);
                        cr *= baseGrass.TintR; cg *= baseGrass.TintG; cb *= baseGrass.TintB;
                    }
                    int idx = py * W + px;
                    if (z < spec.MinTerrainZ || z > spec.MaxEntityZ) {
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
                            double a = (slist[si].Item2 == null) ? 1.0 : SampleSplatBilinear(slist[si].Item2, slist[si].Item3, slist[si].Item4, lx01, ly01);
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

                    // Explicit global water plane OR inverse-quaternion-rotated water_volume check
                    double localWaterZ = -1e9;
                    if (!double.IsNaN(spec.WaterZ) && z < spec.WaterZ && mx >= spec.WaterMinX && mx <= spec.WaterMaxX && my >= spec.WaterMinY && my <= spec.WaterMaxY)
                        localWaterZ = spec.WaterZ;
                    if (localWaterZ < -1e8 && waterVols.Count > 0) {
                        foreach (var wv in waterVols) {
                            if (z >= wv[2] - 0.04 || z < wv[2] - wv[9] - 1.5) continue;
                            double ldx, ldy, ldz;
                            RotateByQuat(wv[3], -wv[4], -wv[5], -wv[6], mx - wv[0], my - wv[1], 0.0, out ldx, out ldy, out ldz);
                            if (Math.Abs(ldx) <= wv[7] + 0.5 && Math.Abs(ldy) <= wv[8] + 0.5) {
                                if (wv[2] > localWaterZ) localWaterZ = wv[2];
                            }
                        }
                    }
                    if (localWaterZ > -1e8 && z < localWaterZ) {
                        double depth = localWaterZ - z;
                        double wAlpha = Math.Min(0.90, 0.30 + depth * 0.085);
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
                        finalZ = localWaterZ;
                    }
                    double localLavaZ = -1e9;
                    if (!double.IsNaN(spec.LavaZ) && z < spec.LavaZ) {
                        double dl = Math.Sqrt((mx - spec.LavaCx)*(mx - spec.LavaCx) + (my - spec.LavaCy)*(my - spec.LavaCy));
                        if (spec.LavaRad <= 0 || dl <= spec.LavaRad) localLavaZ = spec.LavaZ;
                    }
                    if (localLavaZ < -1e8 && lavaVols.Count > 0) {
                        foreach (var lv in lavaVols) {
                            if (z > lv[2] + 0.5 || z < lv[2] - 25.0) continue;
                            double ldx, ldy, ldz;
                            RotateByQuat(lv[3], -lv[4], -lv[5], -lv[6], mx - lv[0], my - lv[1], 0.0, out ldx, out ldy, out ldz);
                            if (Math.Abs(ldx) <= lv[7] + 0.5 && Math.Abs(ldy) <= lv[8] + 0.5) {
                                if (lv[2] > localLavaZ) localLavaZ = lv[2];
                            }
                        }
                    }
                    if (localLavaZ > -1e8 && localLavaZ >= localWaterZ) {
                        double depth = Math.Max(0.35, Math.Min(6.0, localLavaZ - z));
                        double n1 = Math.Sin(mx * 0.13 + Math.Cos(my * 0.11) * 2.1) * Math.Cos(my * 0.14 - Math.Sin(mx * 0.09) * 1.9);
                        double n2 = Math.Sin(mx * 0.31 - my * 0.27 + n1 * 1.6) * Math.Cos(mx * 0.23 + my * 0.34);
                        double heat = Math.Max(0.0, Math.Min(1.0, 0.56 + 0.16 * n1 + 0.10 * n2 + Math.Min(0.22, depth * 0.055)));
                        double lvr = 218 + 37 * heat, lvg = 88 + 138 * Math.Pow(heat, 1.35), lvb = 14 + 48 * Math.Pow(heat, 2.6);
                        double eb = Math.Min(1.0, depth / 0.65);
                        tr = tr * (1.0 - eb) + lvr * eb; tg = tg * (1.0 - eb) + lvg * eb; tb = tb * (1.0 - eb) + lvb * eb;
                        finalZ = localLavaZ;
                    }
                    zBuf[idx] = (float)finalZ;
                    rBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)tr));
                    gBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)tg));
                    bBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)tb));
                }
            }
        }

        // PASS 2: Rasterize 3D Static Meshes (with Mip-0 Full-Shader + Canopy Height Culling!)
        foreach (var ent in placedVisual) {
            uint did47 = ent.Item1;
            double[] tr = ent.Item2, sc = ent.Item3;
            string ename = ent.Item4;
            string elo = ename.ToLowerInvariant();
            bool isFol = IsFoliageEntity(ename);
            bool isWalkTree = IsWalkableTreeStructure(ename);
            bool isTreeCanopy = !isWalkTree && (elo.Contains("banyon") || elo.Contains("oak_tree") || elo.Contains("foliage_roof") ||
                                 elo.Contains("pine") || elo.Contains("birch") || elo.Contains("willow") || elo.Contains("cypress") ||
                                 (elo.Contains("tree") && !elo.Contains("fallentree") && !elo.Contains("stump") && !elo.Contains("root") &&
                                  !elo.Contains("log") && !elo.Contains("trunk") && !elo.Contains("branch") && !elo.Contains("spiral") &&
                                  !elo.Contains("tunnel") && !elo.Contains("house") && !elo.Contains("deck") && !elo.Contains("path") && !elo.Contains("bridge")));
            bool isWaterMesh = elo.Contains("water") || elo.Contains("river") || elo.Contains("lake") || elo.Contains("ocean") || elo.Contains("pond");

            var meshes = LoadEnt47Meshes(did47, 0);
            if (meshes.Count == 0) continue;
            double wx0 = tr[0], wy0 = tr[1], wz0 = tr[2], qw = tr[3], qx = tr[4], qy = tr[5], qz = tr[6];
            double sx = sc[0], sy = sc[1], sz = sc[2];

            foreach (var sm in meshes) {
                if (sm.Mat == null || sm.Mat.Diffuse == null) continue;
                var dTex = sm.Mat.Diffuse; var nTex = sm.Mat.Normal; var sTex = sm.Mat.Specular; var eTex = sm.Mat.Emissive;
                bool hasA = (sm.Mat.AlphaTest || isFol) && dTex.HasAlpha;
                int nv = sm.Pos.Length / 3;
                double[] tx = new double[nv], ty = new double[nv], tz = new double[nv], pxA = new double[nv], pyA = new double[nv];
                double mMinPx = 1e9, mMaxPx = -1e9, mMinPy = 1e9, mMaxPy = -1e9;
                for (int vi = 0; vi < nv; vi++) {
                    double rx, ry, rz;
                    RotateByQuat(qw, qx, qy, qz, sm.Pos[vi*3]*sx, sm.Pos[vi*3+1]*sy, sm.Pos[vi*3+2]*sz, out rx, out ry, out rz);
                    double wx = wx0 + rx, wy = wy0 + ry, wz = wz0 + rz;
                    tx[vi] = wx; ty[vi] = wy; tz[vi] = wz;
                    double pu = ((wx - bxC) / ax) / uScale;
                    double pv = ((wy - byC) / ay) / vScale;
                    pxA[vi] = pu; pyA[vi] = pv;
                    if (pu < mMinPx) mMinPx = pu; if (pu > mMaxPx) mMaxPx = pu;
                    if (pv < mMinPy) mMinPy = pv; if (pv > mMaxPy) mMaxPy = pv;
                }
                if (mMaxPx < 0 || mMinPx >= W || mMaxPy < 0 || mMinPy >= H) continue;
                if (!isWaterMesh && !isSky && ((mMaxPx - mMinPx) > W * 0.78 || (mMaxPy - mMinPy) > H * 0.78)) continue;
                int nt = sm.Indices.Length / 3;
                for (int ti = 0; ti < nt; ti++) {
                    int ia = sm.Indices[ti*3], ib = sm.Indices[ti*3+1], ic = sm.Indices[ti*3+2];
                    double x0 = pxA[ia], y0 = pyA[ia], z0 = tz[ia];
                    double x1 = pxA[ib], y1 = pyA[ib], z1 = tz[ib];
                    double x2 = pxA[ic], y2 = pyA[ic], z2 = tz[ic];
                    if (!isSky && spec.CanopyCutAboveGround > 0 && isTreeCanopy) {
                        double triMx = (tx[ia] + tx[ib] + tx[ic]) / 3.0;
                        double triMy = (ty[ia] + ty[ib] + ty[ic]) / 3.0;
                        double triMz = (z0 + z1 + z2) / 3.0;
                        int tgx = Math.Max(0, Math.Min(hmW - 1, (int)Math.Round((triMx - oxW) / 5.0)));
                        int tgy = Math.Max(0, Math.Min(hmH - 1, (int)Math.Round((triMy - oyW) / 5.0)));
                        double localGZ = hm[tgy, tgx];
                        if (localGZ > -1e5 && localGZ <= spec.CanopyMaxGroundZ && triMz > localGZ + spec.CanopyCutAboveGround) continue;
                    }
                    double area = (x1 - x0)*(y2 - y0) - (x2 - x0)*(y1 - y0);
                    if (Math.Abs(area) < 0.05) continue;
                    double ex1 = tx[ib] - tx[ia], ey1 = ty[ib] - ty[ia], ez1 = tz[ib] - tz[ia];
                    double ex2 = tx[ic] - tx[ia], ey2 = ty[ic] - ty[ia], ez2 = tz[ic] - tz[ia];
                    double tnx = ey1*ez2 - ez1*ey2, tny = ez1*ex2 - ex1*ez2, tnz = ex1*ey2 - ey1*ex2;
                    double tnlen = Math.Sqrt(tnx*tnx + tny*tny + tnz*tnz);
                    if (tnlen < 1e-6) continue;
                    tnx /= tnlen; tny /= tnlen; tnz /= tnlen;
                    if (tnz < 0) { tnx = -tnx; tny = -tny; tnz = -tnz; }
                    if (tnz < 0.08 && !isFol && !isWaterMesh) continue;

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
                            double w0 = ((x1 - cx)*(y2 - cy) - (x2 - cx)*(y1 - cy)) * invA;
                            double w1 = ((x2 - cx)*(y0 - cy) - (x0 - cx)*(y2 - cy)) * invA;
                            double w2 = 1.0 - w0 - w1;
                            if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
                            float zp = (float)(w0 * z0 + w1 * z1 + w2 * z2);
                            int idx = py * W + px;
                            if (zp <= zBuf[idx]) continue;

                            double uu = w0 * u0 + w1 * u1 + w2 * u2, vv = w0 * v0 + w1 * v1 + w2 * v2;
                            double cr, cg, cb, ca;
                            SampleTexBilinearRGBA(dTex, uu, vv, out cr, out cg, out cb, out ca);
                            if (hasA && ca < (isFol ? 102.0 : 112.0)) continue;
                            if (isWaterMesh && ((dTex.W <= 8 && dTex.H <= 8 && cr > 220 && cg > 220 && cb > 220) || ca < 210)) {
                                double wr = 32.0, wg = 94.0, wb = 132.0, wa = 0.62;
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
                                double ndh = Math.Max(0.0, pnx*hvx + pny*hvy + pnz*hvz);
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
        }

        // PASS 3: Build 3D NavGrid (Terrain Slope + Havok 0x66 Decks/Walls + Reachable Flood-Fill!)
        int maxNavDim = 240;
        int navCellPx = (spec.NavCellPxOverride > 0) ? spec.NavCellPxOverride : ((worldW > 1200) ? 10 : ((worldW > 600) ? 8 : 6));
        int minCellForCap = (int)Math.Ceiling(Math.Max((double)origW, (double)origH) / maxNavDim);
        if (navCellPx < minCellForCap) navCellPx = minCellForCap;
        int cols = Math.Max(20, (int)Math.Ceiling((double)origW / navCellPx));
        int rows = Math.Max(20, (int)Math.Ceiling((double)origH / navCellPx));
        double uPerCell = (double)navCellPx, vPerCell = (double)navCellPx;
        double[,] zFloor = new double[rows, cols];
        double[,] slopeArr = new double[rows, cols];
        bool[,] isWater = new bool[rows, cols];
        double[,] waterZGrid = new double[rows, cols];
        bool[,] isLava = new bool[rows, cols];
        bool[,] hasDeck = new bool[rows, cols];
        bool[,] hasStair = new bool[rows, cols];
        bool[,] wallBlock = new bool[rows, cols];
        bool[,] physBlock = new bool[rows, cols];
        double[,] zDeck = new double[rows, cols];
        double[,] zDeckHi = new double[rows, cols];
        double effMaxWalkZ = double.IsNaN(spec.MaxWalkZ) ? spec.MaxEntityZ : spec.MaxWalkZ;

        for (int gy = 0; gy < rows; gy++) {
            double my = ay * ((gy + 0.5) * vPerCell) + byC;
            for (int gx = 0; gx < cols; gx++) {
                double mx = ax * ((gx + 0.5) * uPerCell) + bxC;
                zDeck[gy, gx] = -9999;
                zDeckHi[gy, gx] = -9999;
                waterZGrid[gy, gx] = -9999;
                if (spec.ExcludedWorldBox != null && spec.ExcludedWorldBox.Length == 4 &&
                    mx >= spec.ExcludedWorldBox[0] && mx <= spec.ExcludedWorldBox[1] &&
                    my >= spec.ExcludedWorldBox[2] && my <= spec.ExcludedWorldBox[3]) {
                    physBlock[gy, gx] = true;
                }
                if (isSky) { zFloor[gy, gx] = -9999; slopeArr[gy, gx] = 0; continue; }
                double gxf = (mx - oxW) / 5.0, gyf = (my - oyW) / 5.0;
                if (gxf < 0 || gxf >= hmW - 1 || gyf < 0 || gyf >= hmH - 1) { zFloor[gy, gx] = -9999; slopeArr[gy, gx] = 9.9; continue; }
                int gx0 = (int)gxf, gy0 = (int)gyf; double fx = gxf - gx0, fy = gyf - gy0;
                double z = hm[gy0, gx0]*(1-fx)*(1-fy) + hm[gy0, gx0+1]*fx*(1-fy) + hm[gy0+1, gx0]*(1-fx)*fy + hm[gy0+1, gx0+1]*fx*fy;
                if (z < spec.MinTerrainZ || z > spec.MaxEntityZ) { zFloor[gy, gx] = -9999; slopeArr[gy, gx] = 9.9; continue; }
                double dzx = ((hm[gy0, gx0+1] - hm[gy0, gx0]) + (hm[gy0+1, gx0+1] - hm[gy0+1, gx0])) * 0.1;
                double dzy = ((hm[gy0+1, gx0] - hm[gy0, gx0]) + (hm[gy0+1, gx0+1] - hm[gy0, gx0+1])) * 0.1;
                zFloor[gy, gx] = z; slopeArr[gy, gx] = Math.Sqrt(dzx*dzx + dzy*dzy);
                if (!double.IsNaN(spec.WaterZ) && z > VOID_Z && z < spec.WaterZ && mx >= spec.WaterMinX && mx <= spec.WaterMaxX && my >= spec.WaterMinY && my <= spec.WaterMaxY) {
                    isWater[gy, gx] = true; waterZGrid[gy, gx] = spec.WaterZ;
                } else if (waterVols.Count > 0 && z > VOID_Z) {
                    foreach (var wv in waterVols) {
                        if (z >= wv[2] - 0.04 || z < wv[2] - wv[9] - 1.5) continue;
                        double ldx, ldy, ldz;
                        RotateByQuat(wv[3], -wv[4], -wv[5], -wv[6], mx - wv[0], my - wv[1], 0.0, out ldx, out ldy, out ldz);
                        if (Math.Abs(ldx) <= wv[7] + 0.5 && Math.Abs(ldy) <= wv[8] + 0.5) {
                            isWater[gy, gx] = true;
                            if (wv[2] > waterZGrid[gy, gx]) waterZGrid[gy, gx] = wv[2];
                        }
                    }
                }
                if (!double.IsNaN(spec.LavaZ) && z > VOID_Z && z < spec.LavaZ) {
                    double dl = Math.Sqrt((mx - spec.LavaCx)*(mx - spec.LavaCx) + (my - spec.LavaCy)*(my - spec.LavaCy));
                    if (spec.LavaRad <= 0 || dl <= spec.LavaRad) isLava[gy, gx] = true;
                } else if (lavaVols.Count > 0 && z > VOID_Z) {
                    foreach (var lv in lavaVols) {
                        if (z > lv[2] + 0.5 || z < lv[2] - 25.0) continue;
                        double ldx, ldy, ldz;
                        RotateByQuat(lv[3], -lv[4], -lv[5], -lv[6], mx - lv[0], my - lv[1], 0.0, out ldx, out ldy, out ldz);
                        if (Math.Abs(ldx) <= lv[7] + 0.5 && Math.Abs(ldy) <= lv[8] + 0.5 && lv[2] >= waterZGrid[gy, gx]) { isLava[gy, gx] = true; break; }
                    }
                }
            }
        }

        // Rasterize Havok 0x66 decks/stairs/walls into NavGrid!
        for (int pass = 0; pass < 2; pass++) {
            foreach (var ent in placedVisual) {
                string role = ClassifyHavokRole(ent.Item4);
                if (role == "ignore") continue;
                if (pass == 0 && (role == "phys" || role == "walk_under")) continue;
                if (pass == 1 && !isSky && (role == "bridge" || role == "platform" || role == "stair" || role == "walk_under")) continue;
                var chunks = LoadEnt47Havok(ent.Item1, role == "phys");
                if (chunks.Count == 0) continue;
                double[] tr = ent.Item2, sc = ent.Item3;
                foreach (var ch in chunks) {
                    var pos = ch.Item1; var idx = ch.Item2; int vc = pos.Length / 3;
                    var su = new double[vc]; var sv = new double[vc]; var sz = new double[vc];
                    double minU = 1e9, maxU = -1e9, minV = 1e9, maxV = -1e9;
                    for (int k = 0; k < vc; k++) {
                        double rx, ry, rz;
                        RotateByQuat(tr[3], tr[4], tr[5], tr[6], pos[k*3]*sc[0], pos[k*3+1]*sc[1], pos[k*3+2]*sc[2], out rx, out ry, out rz);
                        double pu = (tr[0] + rx - bxC) / ax, pv = (tr[1] + ry - byC) / ay;
                        su[k] = pu; sv[k] = pv; sz[k] = tr[2] + rz;
                        if (pu < minU) minU = pu; if (pu > maxU) maxU = pu;
                        if (pv < minV) minV = pv; if (pv > maxV) maxV = pv;
                    }
                    if (maxU < 0 || minU >= origW || maxV < 0 || minV >= origH) continue;
                    for (int ti = 0; ti + 2 < idx.Length; ti += 3) {
                        int i0 = idx[ti], i1 = idx[ti+1], i2 = idx[ti+2];
                        double u0 = su[i0], v0 = sv[i0], z0 = sz[i0];
                        double u1 = su[i1], v1 = sv[i1], z1 = sz[i1];
                        double u2 = su[i2], v2 = sv[i2], z2 = sz[i2];
                        double dx1 = (u1-u0)*ax, dy1 = (v1-v0)*ay, dz1 = z1-z0;
                        double dx2 = (u2-u0)*ax, dy2 = (v2-v0)*ay, dz2 = z2-z0;
                        double nx = dy1*dz2 - dz1*dy2, ny = dz1*dx2 - dx1*dz2, nz = dx1*dy2 - dy1*dx2;
                        double nl = Math.Sqrt(nx*nx + ny*ny + nz*nz); if (nl < 0.04) continue;
                        double absNz = Math.Abs(nz) / nl;
                        double triMinZ = Math.Min(z0, Math.Min(z1, z2)), triMaxZ = Math.Max(z0, Math.Max(z1, z2));

                        if (pass == 1 && absNz < 0.48) {
                            if ((triMaxZ - triMinZ) < 1.45) continue;
                            int gx0 = Math.Max(0, (int)Math.Floor(Math.Min(u0, Math.Min(u1, u2)) / uPerCell));
                            int gx1 = Math.Min(cols - 1, (int)Math.Ceiling(Math.Max(u0, Math.Max(u1, u2)) / uPerCell));
                            int gy0 = Math.Max(0, (int)Math.Floor(Math.Min(v0, Math.Min(v1, v2)) / vPerCell));
                            int gy1 = Math.Min(rows - 1, (int)Math.Ceiling(Math.Max(v0, Math.Max(v1, v2)) / vPerCell));
                            double zLo = 1e9, zHi = -1e9;
                            for (int cgy = gy0; cgy <= gy1; cgy++) for (int cgx = gx0; cgx <= gx1; cgx++) {
                                double zfC = (hasDeck[cgy, cgx] && zDeck[cgy, cgx] > zFloor[cgy, cgx]) ? zDeck[cgy, cgx] : zFloor[cgy, cgx];
                                if (zfC < VOID_Z) continue;
                                if (zfC < zLo) zLo = zfC; if (zfC > zHi) zHi = zfC;
                            }
                            if (zLo > 1e8) continue;
                            double slS = Math.Max(triMinZ + 0.08, zLo + 0.45), slE = Math.Min(triMaxZ - 0.08, zHi + 1.80);
                            if (slS > slE) continue;
                            double au, av, bu, bv;
                            if (SliceTriAtZ(u0, v0, z0, u1, v1, z1, u2, v2, z2, (slS + slE) * 0.5, out au, out av, out bu, out bv)) {
                                double slen = Math.Sqrt((bu-au)*(bu-au) + (bv-av)*(bv-av));
                                int nS = Math.Max(2, Math.Min(120, (int)Math.Ceiling(slen / (uPerCell * 0.5))));
                                for (int s = 0; s <= nS; s++) {
                                    double t = (double)s / nS;
                                    int gx = (int)((au + (bu - au)*t) / uPerCell), gy = (int)((av + (bv - av)*t) / vPerCell);
                                    if (gx < 0 || gx >= cols || gy < 0 || gy >= rows) continue;
                                    double zCell = (hasDeck[gy, gx] && zDeck[gy, gx] > zFloor[gy, gx]) ? zDeck[gy, gx] : zFloor[gy, gx];
                                    if (zCell <= VOID_Z || triMaxZ < zCell + 0.40 || triMinZ > zCell + 1.80) continue;
                                    if (role == "phys") physBlock[gy, gx] = true; else wallBlock[gy, gx] = true;
                                }
                            }
                            continue;
                        }
                        if (absNz < 0.52) continue;
                        int bx0G = Math.Max(0, (int)Math.Floor(Math.Min(u0, Math.Min(u1, u2)) / uPerCell));
                        int bx1G = Math.Min(cols - 1, (int)Math.Ceiling(Math.Max(u0, Math.Max(u1, u2)) / uPerCell));
                        int by0G = Math.Max(0, (int)Math.Floor(Math.Min(v0, Math.Min(v1, v2)) / vPerCell));
                        int by1G = Math.Min(rows - 1, (int)Math.Ceiling(Math.Max(v0, Math.Max(v1, v2)) / vPerCell));
                        double area = (u1 - u0)*(v2 - v0) - (u2 - u0)*(v1 - v0);
                        if (Math.Abs(area) < 0.04) continue;
                        double invA = 1.0 / area;
                        double[,] sOffs = (pass == 0 && (role == "bridge" || role == "stair" || role == "platform"))
                            ? new double[,] { { 0, 0 }, { -0.35, 0 }, { 0.35, 0 }, { 0, -0.35 }, { 0, 0.35 } }
                            : new double[,] { { 0, 0 } };
                        int sCnt = sOffs.GetLength(0);
                        for (int gy = by0G; gy <= by1G; gy++) {
                            double cyBase = (gy + 0.5) * vPerCell;
                            for (int gx = bx0G; gx <= bx1G; gx++) {
                                double cxBase = (gx + 0.5) * uPerCell;
                                bool hitTri = false;
                                double zp = 0;
                                for (int si = 0; si < sCnt; si++) {
                                    double cx = cxBase + sOffs[si, 0] * uPerCell;
                                    double cy = cyBase + sOffs[si, 1] * vPerCell;
                                    double w0 = ((u1-cx)*(v2-cy) - (u2-cx)*(v1-cy)) * invA;
                                    double w1 = ((u2-cx)*(v0-cy) - (u0-cx)*(v2-cy)) * invA;
                                    double w2 = 1.0 - w0 - w1;
                                    if (w0 >= -1e-3 && w1 >= -1e-3 && w2 >= -1e-3) {
                                        zp = w0*z0 + w1*z1 + w2*z2;
                                        hitTri = true;
                                        break;
                                    }
                                }
                                if (!hitTri) continue;
                                if (pass == 0) {
                                    if (isSky) {
                                        if (zp >= spec.MinEntityZ && zp <= effMaxWalkZ) {
                                            hasDeck[gy, gx] = true;
                                            if (absNz < 0.90) hasStair[gy, gx] = true;
                                            if (zp > zDeck[gy, gx]) zDeck[gy, gx] = zp;
                                            if (zp > zFloor[gy, gx]) zFloor[gy, gx] = zp;
                                        }
                                    } else if (role == "bridge" || role == "stair" || role == "platform") {
                                        if (zp >= spec.MinEntityZ && zp <= effMaxWalkZ && (zFloor[gy, gx] <= VOID_Z ? (spec.MaxDeckAboveTerrain > 60.0) : (zp >= zFloor[gy, gx] - 0.6 && zp <= zFloor[gy, gx] + spec.MaxDeckAboveTerrain))) {
                                            hasDeck[gy, gx] = true;
                                            if (role == "stair" || absNz < 0.90) hasStair[gy, gx] = true;
                                            double cur = zDeck[gy, gx]; UpdateWalkableDeckZ(ref cur, zp); zDeck[gy, gx] = cur;
                                            if (zp > zDeckHi[gy, gx]) zDeckHi[gy, gx] = zp;
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        double[,] zEff = new double[rows, cols];
        double[,] zTop = new double[rows, cols];
        bool[,] passable = new bool[rows, cols];
        double minWalkZ = 1e9, maxWalkZ = -1e9;
        for (int gy = 0; gy < rows; gy++) for (int gx = 0; gx < cols; gx++) {
            zTop[gy, gx] = -9999;
            if (isSky) {
                if (hasDeck[gy, gx] && !physBlock[gy, gx]) { zEff[gy, gx] = zDeck[gy, gx]; passable[gy, gx] = true; }
                else zEff[gy, gx] = -9999;
            } else {
                double slopeLim = (spec.MaxDeckAboveTerrain > 60.0) ? 1.35 : 1.15;
                bool groundWalk = (zFloor[gy, gx] > VOID_Z && !wallBlock[gy, gx] && !physBlock[gy, gx] && slopeArr[gy, gx] < slopeLim);
                bool groundWater = (zFloor[gy, gx] > VOID_Z && isWater[gy, gx] && !isLava[gy, gx] && !physBlock[gy, gx]);
                double groundZ = (groundWater && waterZGrid[gy, gx] > VOID_Z) ? waterZGrid[gy, gx] : zFloor[gy, gx];
                if (physBlock[gy, gx]) { zEff[gy, gx] = zFloor[gy, gx]; continue; }
                if (hasDeck[gy, gx]) {
                    if ((groundWalk || groundWater) && !isLava[gy, gx] && zDeck[gy, gx] > groundZ + 3.0) {
                        zEff[gy, gx] = groundZ;
                        zTop[gy, gx] = (zDeckHi[gy, gx] > zDeck[gy, gx] + 0.5) ? zDeckHi[gy, gx] : zDeck[gy, gx];
                        passable[gy, gx] = true;
                    } else {
                        zEff[gy, gx] = zDeck[gy, gx];
                        if (zDeckHi[gy, gx] > zDeck[gy, gx] + 3.0) zTop[gy, gx] = zDeckHi[gy, gx];
                        passable[gy, gx] = true;
                    }
                }
                else if (zFloor[gy, gx] < VOID_Z) { zEff[gy, gx] = zFloor[gy, gx]; continue; }
                else if (isWater[gy, gx]) { zEff[gy, gx] = (waterZGrid[gy, gx] > VOID_Z) ? waterZGrid[gy, gx] : zFloor[gy, gx]; passable[gy, gx] = true; }
                else if (!wallBlock[gy, gx] && slopeArr[gy, gx] < slopeLim) { zEff[gy, gx] = zFloor[gy, gx]; passable[gy, gx] = true; }
                else zEff[gy, gx] = zFloor[gy, gx];
            }
            if (passable[gy, gx] && zEff[gy, gx] > VOID_Z) {
                if (zEff[gy, gx] < minWalkZ) minWalkZ = zEff[gy, gx];
                if (zEff[gy, gx] > maxWalkZ) maxWalkZ = zEff[gy, gx];
            }
            if (passable[gy, gx] && zTop[gy, gx] > VOID_Z) {
                if (zTop[gy, gx] < minWalkZ) minWalkZ = zTop[gy, gx];
                if (zTop[gy, gx] > maxWalkZ) maxWalkZ = zTop[gy, gx];
            }
        }

        // Flood-fill playable region from zone pins (or center fallback) for tight shadow framing!
        var seeds = new List<int[]>();
        foreach (var p in zonePins) {
            double pmx = p.Lx * 160.0 + p.X, pmy = p.Ly * 160.0 + p.Y;
            if (spec.ExcludedWorldBox != null && spec.ExcludedWorldBox.Length == 4 &&
                pmx >= spec.ExcludedWorldBox[0] && pmx <= spec.ExcludedWorldBox[1] &&
                pmy >= spec.ExcludedWorldBox[2] && pmy <= spec.ExcludedWorldBox[3]) continue;
            double u = (pmx - bxC) / ax, v = (pmy - byC) / ay;
            if (u < 0 || u >= origW || v < 0 || v >= origH) continue;
            int gx = Math.Max(0, Math.Min(cols - 1, (int)(u / uPerCell)));
            int gy = Math.Max(0, Math.Min(rows - 1, (int)(v / vPerCell)));
            if (passable[gy, gx]) seeds.Add(new int[] { gx, gy });
            else {
                for (int r = 1; r <= 4; r++) {
                    bool f = false;
                    for (int dy = -r; dy <= r && !f; dy++) for (int dx = -r; dx <= r; dx++) {
                        int nx = gx + dx, ny = gy + dy;
                        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && passable[ny, nx]) { seeds.Add(new int[] { nx, ny }); f = true; break; }
                    }
                    if (f) break;
                }
            }
        }
        if (seeds.Count == 0) {
            for (int gy = rows / 4; gy < (rows * 3) / 4; gy += 3)
                for (int gx = cols / 4; gx < (cols * 3) / 4; gx += 3)
                    if (passable[gy, gx]) seeds.Add(new int[] { gx, gy });
        }
        bool[,] playMask = new bool[rows, cols];
        var qPlay = new Queue<int>();
        foreach (var sd in seeds) if (!playMask[sd[1], sd[0]]) { playMask[sd[1], sd[0]] = true; qPlay.Enqueue(sd[1] * cols + sd[0]); }
        int[,] d8 = new int[,] { {1,0},{-1,0},{0,1},{0,-1},{1,1},{-1,1},{1,-1},{-1,-1} };
        int nWalkable = 0;
        while (qPlay.Count > 0) {
            int cur = qPlay.Dequeue(); int cy = cur / cols, cx = cur % cols; nWalkable++;
            for (int k = 0; k < 8; k++) {
                int nx = cx + d8[k, 0], ny = cy + d8[k, 1];
                if (nx < 0 || nx >= cols || ny < 0 || ny >= rows || playMask[ny, nx] || !passable[ny, nx]) continue;
                double dz = 1e9;
                double c0 = zEff[cy, cx], c1 = zTop[cy, cx], n0 = zEff[ny, nx], n1 = zTop[ny, nx];
                if (c0 > VOID_Z && n0 > VOID_Z) { double d = Math.Abs(n0 - c0); if (d < dz) dz = d; }
                if (c0 > VOID_Z && n1 > VOID_Z) { double d = Math.Abs(n1 - c0); if (d < dz) dz = d; }
                if (c1 > VOID_Z && n0 > VOID_Z) { double d = Math.Abs(n0 - c1); if (d < dz) dz = d; }
                if (c1 > VOID_Z && n1 > VOID_Z) { double d = Math.Abs(n1 - c1); if (d < dz) dz = d; }
                if (dz > 1e8) dz = Math.Abs(n0 - c0);
                double cellM = Math.Abs(ax) * uPerCell;
                double allow = (isSky || hasStair[cy, cx] || hasStair[ny, nx] || hasDeck[cy, cx] || hasDeck[ny, nx]) ? Math.Max(5.2, Math.Min(10.5, cellM * 1.25)) : Math.Max(3.4, Math.Min(6.0, cellM * 0.65));
                if (dz <= allow) { playMask[ny, nx] = true; qPlay.Enqueue(ny * cols + nx); }
            }
        }
        var distNav = ChamferDistBool(playMask, rows, cols);

        // PASS 4: Sun Shadows + 8-Way Contact AO + Subtle Unreachable-Area Shadow Border!
        int aoR = Math.Max(2, (int)Math.Round(pxPerM * 0.45));
        int shStep = Math.Max(2, (int)Math.Round(pxPerM * 0.45));
        int shMax = Math.Max(14, (int)Math.Round(pxPerM * 5.0));
        int[,] aoDirs = new int[,] { {-aoR,0},{aoR,0},{0,-aoR},{0,aoR},{-aoR,-aoR},{aoR,-aoR},{-aoR,aoR},{aoR,aoR} };
        byte[] finalRgb = new byte[W * H * 4];
        for (int py = 0; py < H; py++) {
            int ngy = Math.Max(0, Math.Min(rows - 1, (int)((py + 0.5) * vScale / vPerCell)));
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
                        if (dz > thresh) { double soft = Math.Min(0.34, (dz - thresh) * 0.042); if (soft > maxOcc) maxOcc = soft; }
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
                // Subtle hub-style unreachable-area shadow outside playable border!
                int ngx = Math.Max(0, Math.Min(cols - 1, (int)((px + 0.5) * uScale / uPerCell)));
                double dPlayCells = distNav[ngy, ngx];
                double extShade = 1.0;
                if (nWalkable > 20 && dPlayCells > 2.2) {
                    double t = Math.Min(1.0, (dPlayCells - 2.2) / 5.5);
                    extShade = 1.0 - 0.44 * (t * t * (3.0 - 2.0 * t));
                }
                double mult = sunVis * aoVis * extShade;
                double coolB = (sunVis < 0.95) ? (1.0 + (1.0 - sunVis) * 0.16) : 1.0;
                int o = idx * 4;
                finalRgb[o]     = gammaLut[Math.Max(0, Math.Min(255, (int)(bBuf[idx] * mult * coolB)))];
                finalRgb[o + 1] = gammaLut[Math.Max(0, Math.Min(255, (int)(gBuf[idx] * mult * (0.98 + 0.02 * coolB))))];
                finalRgb[o + 2] = gammaLut[Math.Max(0, Math.Min(255, (int)(rBuf[idx] * mult)))];
                finalRgb[o + 3] = 255;
            }
        }
        // Smooth out-of-playable-bounds softening where shadows begin (saves ~25-45% WebP size while keeping playable areas 100% sharp!)
        if (nWalkable > 20) {
            ApplyOutOfBoundsSoftening(finalRgb, W, H, (px, py) => {
                int ngx = Math.Max(0, Math.Min(cols - 1, (int)((px + 0.5) * uScale / uPerCell)));
                int ngy = Math.Max(0, Math.Min(rows - 1, (int)((py + 0.5) * vScale / vPerCell)));
                double d = distNav[ngy, ngx];
                if (d <= 2.6) return 0.0;
                return Math.Min(0.88, (d - 2.6) / 4.5);
            }, 3);
        }
        Directory.CreateDirectory(Path.GetDirectoryName(spec.OutPngPath));
        using (var bmp = new Bitmap(W, H, PixelFormat.Format32bppArgb)) {
            var bd = bmp.LockBits(new Rectangle(0, 0, W, H), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
            Marshal.Copy(finalRgb, 0, bd.Scan0, finalRgb.Length);
            bmp.UnlockBits(bd);
            bmp.Save(spec.OutPngPath, ImageFormat.Png);
        }

        // Encode NavGrid strings + snap official pins
        if (minWalkZ > 1e8) { minWalkZ = 0; maxWalkZ = 100; }
        double zBase = Math.Floor(minWalkZ - 2.0);
        double zStep = Math.Max(0.5, (Math.Ceiling(maxWalkZ + 2.0) - zBase) / 62.0);
        var res = new OutdoorBakeResult {
            Key = spec.Key, Label = spec.Label, Slug = spec.Slug, ZoneType = spec.ZoneType, ParentHub = spec.ParentHub,
            OutPngPath = spec.OutPngPath, Region = reg, Width = origW, Height = origH, OrigW = W, OrigH = H,
            CellSize = navCellPx, Cols = cols, Rows = rows,
            Ax = Math.Round(ax, 5), BxC = Math.Round(bxC, 2), Ay = Math.Round(ay, 5), ByC = Math.Round(byC, 2),
            ZBase = Math.Round(zBase, 2), ZStep = Math.Round(zStep, 3), MinZ = Math.Round(minWalkZ, 1), MaxZ = Math.Round(maxWalkZ, 1),
            PxPerM = Math.Round(pxPerM, 3), WalkableCells = nWalkable
        };
        bool anyZTop = false;
        var zTopTemp = new List<string>(rows);
        for (int gy = 0; gy < rows; gy++) {
            var gr = new StringBuilder(cols);
            var zr = new StringBuilder(cols);
            var ztr = new StringBuilder(cols);
            for (int gx = 0; gx < cols; gx++) {
                bool ok = (nWalkable > 20) ? playMask[gy, gx] : passable[gy, gx];
                if (!ok) { gr.Append('.'); zr.Append('.'); ztr.Append('.'); }
                else {
                    char ch = (isLava[gy, gx] && !hasDeck[gy, gx]) ? 'l' : ((isWater[gy, gx] && !hasDeck[gy, gx]) ? 'w' : (hasStair[gy, gx] ? 's' : (hasDeck[gy, gx] ? 'u' : 'o')));
                    gr.Append(ch);
                    zr.Append(EncodeZ(zEff[gy, gx], zBase, zStep));
                    if (zTop[gy, gx] > VOID_Z) {
                        ztr.Append(EncodeZ(zTop[gy, gx], zBase, zStep));
                        anyZTop = true;
                    } else {
                        ztr.Append('.');
                    }
                }
            }
            res.GridRows.Add(gr.ToString());
            res.ZRows.Add(zr.ToString());
            zTopTemp.Add(ztr.ToString());
        }
        if (anyZTop) res.ZTopRows.AddRange(zTopTemp);
        var seenOutPin = new HashSet<string>();
        foreach (var p in zonePins) {
            if (string.IsNullOrEmpty(p.LabelText)) continue;
            double mx = p.Lx * 160.0 + p.X, my = p.Ly * 160.0 + p.Y;
            double u = (mx - bxC) / ax, v = (my - byC) / ay;
            if (u < 0 || u > origW || v < 0 || v > origH) continue;
            string pk = p.LabelText.ToLowerInvariant() + "|" + ((int)Math.Round(u / 8.0)) + "|" + ((int)Math.Round(v / 8.0));
            if (!seenOutPin.Add(pk)) continue;
            int gx = Math.Max(0, Math.Min(cols - 1, (int)(u / uPerCell)));
            int gy = Math.Max(0, Math.Min(rows - 1, (int)(v / vPerCell)));
            bool ok = (nWalkable > 20) ? playMask[gy, gx] : passable[gy, gx];
            double su = u, sv = v; bool snapped = false;
            if (!ok) {
                for (int rad = 1; rad <= 5 && !snapped; rad++) {
                    for (int dy = -rad; dy <= rad && !snapped; dy++) for (int dx = -rad; dx <= rad; dx++) {
                        int nx = gx + dx, ny = gy + dy;
                        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && ((nWalkable > 20) ? playMask[ny, nx] : passable[ny, nx])) {
                            su = (nx + 0.5) * uPerCell; sv = (ny + 0.5) * vPerCell; snapped = true; break;
                        }
                    }
                }
                if (!snapped) res.UnreachablePins++;
            }
            res.Pins.Add(new OutdoorPinOut {
                Name = p.LabelText, NoteType = p.NoteType, Mx = Math.Round(mx, 1), My = Math.Round(my, 1), Mz = Math.Round(p.Z, 1),
                U = Math.Round(su, 1), V = Math.Round(sv, 1), DispU = Math.Round(u, 1), DispV = Math.Round(v, 1), Snapped = snapped
            });
        }
        res.TotalPins = res.Pins.Count;
        if (nWalkable < 40) res.QaWarnings.Add("LOW_WALKABLE_CELLS(" + nWalkable + ")");
        if (res.UnreachablePins > 0) res.QaWarnings.Add("UNREACHABLE_PINS(" + res.UnreachablePins + ")");
        return res;
    }

    // ========================================================================
    // 3. Unified Indoor Dungeon & Subterranean Cavern Hub Renderer
    //    (All 4 Regions + Multi-Floor Z-Slicer + Auto Multi-Pocket Composite + Dark-Dungeon Floor)
    // ========================================================================
    static bool SkipDungeonVisualEntity(string name) {
        if (string.IsNullOrEmpty(name)) return false;
        string lo = name.ToLowerInvariant();
        if (ShouldSkipVisualEntity(name) || lo.Contains("ceiling") || lo.Contains("roof") || lo.Contains("cobweb")) return true;
        return false;
    }

    class RawEnvCellRec {
        public int Id;
        public uint EnvDid;
        public double[] Tr; // [x,y,z,qw,qx,qy,qz]
        public double FloorZ, CeilZ;
        public List<int> Nbrs = new List<int>();
    }

    class RawPropRec {
        public uint Did47;
        public double[] Tr;
        public double[] Sc;
        public string Elo;
        public int NearCell;
        public bool IsWalkable;
    }

    // Renders a specific spatial region [wMinX..wMaxX, wMinY..wMaxY] and optional Z-slice [sliceZMin..sliceZMax]
    private Bitmap RenderInteriorCanvasSlice(
        Dictionary<int, RawEnvCellRec> cells, HashSet<int> cellFilter,
        List<RawPropRec> floorProps, List<RawPropRec> decorProps,
        List<double[]> waterVols, List<DungeonLightPt> pointLights,
        double dAmbR, double dAmbG, double dAmbB, double dFogR, double dFogG, double dFogB,
        double wMinX, double wMaxX, double wMinY, double wMaxY,
        int W, int H, double pxPerM,
        double sliceZMin, double sliceZMax,
        out double coveragePct, out double meanLuma,
        out byte[] outReachMask, out float[] outFloorZ)
    {
        Func<double, double> toPxX = (wx) => (wx - wMinX) * pxPerM;
        Func<double, double> toPxY = (wy) => (wMaxY - wy) * pxPerM;

        float[] zBuf = new float[W * H];
        float[] floorZ = new float[W * H];
        byte[] rBuf = new byte[W * H], gBuf = new byte[W * H], bBuf = new byte[W * H];
        sbyte[] nxBuf = new sbyte[W * H], nyBuf = new sbyte[W * H], nzBuf = new sbyte[W * H];
        byte[] maskBuf = new byte[W * H], floorMask = new byte[W * H], vertWallMask = new byte[W * H];
        int[] pixelCellId = new int[W * H];
        for (int i = 0; i < W * H; i++) {
            zBuf[i] = -1e9f; floorZ[i] = -1e9f; pixelCellId[i] = -1;
            rBuf[i] = 10; gBuf[i] = 13; bBuf[i] = 19; nzBuf[i] = 127;
        }
        bool hasSlice = (sliceZMax < 1e8);
        double lx = -0.42, ly = 0.38, lz = 0.82;
        double llen = Math.Sqrt(lx*lx + ly*ly + lz*lz); lx /= llen; ly /= llen; lz /= llen;
        byte[] gammaLut = new byte[256];
        for (int gi = 0; gi < 256; gi++) gammaLut[gi] = (byte)Math.Max(0, Math.Min(255, (int)Math.Round(Math.Pow(gi / 255.0, 0.90) * 255.0)));

        // PASS 1A: Rasterize 0x01 EnvCells
        foreach (var kv in cells) {
            if (cellFilter != null && !cellFilter.Contains(kv.Key)) continue;
            var rc = kv.Value;
            if (hasSlice && (rc.CeilZ < sliceZMin - 2.0 || rc.FloorZ > sliceZMax + 2.0)) continue;
            var m01 = LoadEnv01(rc.EnvDid);
            if (m01 == null) continue;
            var tr = rc.Tr;
            double roomFloorZ = rc.FloorZ, roomCeilZ = rc.CeilZ;
            double roomHeight = Math.Max(1.0, roomCeilZ - roomFloorZ);
            double zCap = hasSlice ? Math.Min(roomCeilZ - 0.8, sliceZMax + 3.2) : (roomCeilZ - 0.8);

            if (m01.VisualSubs.Count > 0) {
                foreach (var vs in m01.VisualSubs) {
                    var mi = LoadMat31(vs.Mat31Did);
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
                        wxA[vi] = tr[0] + rx; wyA[vi] = tr[1] + ry; wzA[vi] = tr[2] + rz;
                        nxA[vi] = rnx; nyA[vi] = rny; nzA[vi] = rnz;
                        pxA[vi] = toPxX(wxA[vi]); pyA[vi] = toPxY(wyA[vi]);
                    }
                    int nt = vs.Tris.Length / 3;
                    for (int ti = 0; ti < nt; ti++) {
                        int ia = vs.Tris[ti*3], ib = vs.Tris[ti*3+1], ic = vs.Tris[ti*3+2];
                        if (ia >= nv || ib >= nv || ic >= nv) continue;
                        double vnx = (nxA[ia]+nxA[ib]+nxA[ic])/3.0, vny = (nyA[ia]+nyA[ib]+nyA[ic])/3.0, vnz = (nzA[ia]+nzA[ib]+nzA[ic])/3.0;
                        double vnl = Math.Sqrt(vnx*vnx + vny*vny + vnz*vnz);
                        if (vnl > 1e-5) { vnx /= vnl; vny /= vnl; vnz /= vnl; }
                        double avgZ = (wzA[ia] + wzA[ib] + wzA[ic]) / 3.0;
                        if (hasSlice && (avgZ < sliceZMin - 2.5 || avgZ > sliceZMax + 3.5)) continue;
                        if (Math.Abs(vnz) < 0.25 && avgZ < zCap) {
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
                        if (vnz < 0.04) continue;
                        bool isWalkFloor = (vnz >= 0.64);
                        if (!isWalkFloor && roomHeight > 3.6 && avgZ > roomCeilZ - 1.4) continue;
                        double x0 = pxA[ia], y0 = pyA[ia], z0 = wzA[ia];
                        double x1 = pxA[ib], y1 = pyA[ib], z1 = wzA[ib];
                        double x2 = pxA[ic], y2 = pyA[ic], z2 = wzA[ic];
                        double area = (x1 - x0)*(y2 - y0) - (x2 - x0)*(y1 - y0);
                        if (Math.Abs(area) < 0.05) continue;
                        int bx0 = Math.Max(0, (int)Math.Floor(Math.Min(x0, Math.Min(x1, x2))));
                        int bx1 = Math.Min(W - 1, (int)Math.Ceiling(Math.Max(x0, Math.Max(x1, x2))));
                        int by0 = Math.Max(0, (int)Math.Floor(Math.Min(y0, Math.Min(y1, y2))));
                        int by1 = Math.Min(H - 1, (int)Math.Ceiling(Math.Max(y0, Math.Max(y1, y2))));
                        double invA = 1.0 / area;
                        double u0 = vs.UV[ia*2], v0 = vs.UV[ia*2+1], u1 = vs.UV[ib*2], v1 = vs.UV[ib*2+1], u2 = vs.UV[ic*2], v2 = vs.UV[ic*2+1];
                        for (int py = by0; py <= by1; py++) {
                            double cy = py + 0.5;
                            for (int px = bx0; px <= bx1; px++) {
                                double cx = px + 0.5;
                                double w0 = ((x1 - cx)*(y2 - cy) - (x2 - cx)*(y1 - cy)) * invA;
                                double w1 = ((x2 - cx)*(y0 - cy) - (x0 - cx)*(y2 - cy)) * invA;
                                double w2 = 1.0 - w0 - w1;
                                if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
                                float zp = (float)(w0*z0 + w1*z1 + w2*z2);
                                int idx = py * W + px;
                                if (pixelCellId[idx] == rc.Id && floorMask[idx] == 1 && (zp - floorZ[idx]) > 3.8f) continue;
                                if (!isWalkFloor && floorMask[idx] == 1 && (zp - floorZ[idx]) > 2.2f) continue;
                                if (zp <= zBuf[idx]) continue;
                                double uu = w0*u0 + w1*u1 + w2*u2, vv = w0*v0 + w1*v1 + w2*v2;
                                double cr = 108, cg = 104, cb = 98, ca = 255;
                                if (dTex != null) SampleTexBilinearRGBA(dTex, uu, vv, out cr, out cg, out cb, out ca);
                                double pnx = vnx, pny = vny, pnz = vnz;
                                if (nTex != null) {
                                    double nr, ng, nb, na;
                                    SampleTexBilinearRGBA(nTex, uu, vv, out nr, out ng, out nb, out na);
                                    pnx += ((nr / 127.5) - 1.0) * 0.65; pny += ((ng / 127.5) - 1.0) * 0.65;
                                    double pnl = Math.Sqrt(pnx*pnx + pny*pny + pnz*pnz);
                                    if (pnl > 1e-5) { pnx /= pnl; pny /= pnl; pnz /= pnl; }
                                }
                                zBuf[idx] = zp;
                                if (isWalkFloor) { floorZ[idx] = zp; floorMask[idx] = 1; maskBuf[idx] = 1; } else maskBuf[idx] = 2;
                                pixelCellId[idx] = rc.Id;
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
                // Collision shell fallback
                int nv = m01.Pos.Length / 3;
                double[] wv = new double[nv * 3];
                for (int vi = 0; vi < nv; vi++) {
                    double rx, ry, rz;
                    RotateByQuat(tr[3], tr[4], tr[5], tr[6], m01.Pos[vi*3], m01.Pos[vi*3+1], m01.Pos[vi*3+2], out rx, out ry, out rz);
                    wv[vi*3] = tr[0] + rx; wv[vi*3+1] = tr[1] + ry; wv[vi*3+2] = tr[2] + rz;
                }
                Tex2DFS roomTex = null;
                foreach (uint d31 in m01.Mat31Dids) { var mi = LoadMat31(d31); if (mi != null && mi.Diffuse != null && mi.Diffuse.W >= 16) { roomTex = mi.Diffuse; break; } }
                int nt = m01.Tris.Length / 3;
                for (int ti = 0; ti < nt; ti++) {
                    int ia = m01.Tris[ti*3], ib = m01.Tris[ti*3+1], ic = m01.Tris[ti*3+2];
                    double wx0 = wv[ia*3], wy0 = wv[ia*3+1], wz0 = wv[ia*3+2];
                    double wx1 = wv[ib*3], wy1 = wv[ib*3+1], wz1 = wv[ib*3+2];
                    double wx2 = wv[ic*3], wy2 = wv[ic*3+1], wz2 = wv[ic*3+2];
                    double avgZ = (wz0 + wz1 + wz2) / 3.0;
                    if (hasSlice && (avgZ < sliceZMin - 2.5 || avgZ > sliceZMax + 3.5)) continue;
                    double ex1 = wx1-wx0, ey1 = wy1-wy0, ez1 = wz1-wz0, ex2 = wx2-wx0, ey2 = wy2-wy0, ez2 = wz2-wz0;
                    double tnx = ey1*ez2 - ez1*ey2, tny = ez1*ex2 - ex1*ez2, tnz = ex1*ey2 - ey1*ex2;
                    double tnl = Math.Sqrt(tnx*tnx + tny*tny + tnz*tnz); if (tnl < 1e-6) continue;
                    tnx /= tnl; tny /= tnl; tnz /= tnl;
                    if (tnz < 0.30 || (roomHeight > 3.4 && avgZ > roomCeilZ - 1.35)) continue;
                    double x0 = toPxX(wx0), y0 = toPxY(wy0), x1 = toPxX(wx1), y1 = toPxY(wy1), x2 = toPxX(wx2), y2 = toPxY(wy2);
                    double area = (x1 - x0)*(y2 - y0) - (x2 - x0)*(y1 - y0); if (Math.Abs(area) < 0.08) continue;
                    int bx0 = Math.Max(0, (int)Math.Floor(Math.Min(x0, Math.Min(x1, x2))));
                    int bx1 = Math.Min(W - 1, (int)Math.Ceiling(Math.Max(x0, Math.Max(x1, x2))));
                    int by0 = Math.Max(0, (int)Math.Floor(Math.Min(y0, Math.Min(y1, y2))));
                    int by1 = Math.Min(H - 1, (int)Math.Ceiling(Math.Max(y0, Math.Max(y1, y2))));
                    double invA = 1.0 / area;
                    for (int py = by0; py <= by1; py++) {
                        double cy = py + 0.5;
                        for (int px = bx0; px <= bx1; px++) {
                            double cx = px + 0.5;
                            double w0 = ((x1 - cx)*(y2 - cy) - (x2 - cx)*(y1 - cy)) * invA;
                            double w1 = ((x2 - cx)*(y0 - cy) - (x0 - cx)*(y2 - cy)) * invA;
                            double w2 = 1.0 - w0 - w1;
                            if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
                            float zp = (float)(w0*wz0 + w1*wz1 + w2*wz2);
                            int idx = py * W + px; if (zp <= zBuf[idx]) continue;
                            double cr = 108, cg = 104, cb = 98, ca = 255;
                            if (roomTex != null) SampleTexBilinearRGBA(roomTex, (w0*wx0+w1*wx1+w2*wx2)*0.22, (w0*wy0+w1*wy1+w2*wy2)*0.22, out cr, out cg, out cb, out ca);
                            zBuf[idx] = zp; floorZ[idx] = zp; floorMask[idx] = 1; maskBuf[idx] = 1; pixelCellId[idx] = rc.Id;
                            rBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cr));
                            gBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cg));
                            bBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cb));
                            nxBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(tnx*127)));
                            nyBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(tny*127)));
                            nzBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(tnz*127)));
                        }
                    }
                }
            }
        }

        // Helper to rasterize walkable/decor 0x47 props
        Action<List<RawPropRec>, bool> rasterProps = (plist, markFloor) => {
            foreach (var pr in plist) {
                if (cellFilter != null && pr.NearCell >= 0 && !cellFilter.Contains(pr.NearCell)) continue;
                double[] tr = pr.Tr, sc = pr.Sc;
                double ex = tr[0], ey = tr[1], ez = tr[2];
                if (ex < wMinX - 20 || ex > wMaxX + 20 || ey < wMinY - 20 || ey > wMaxY + 20) continue;
                if (hasSlice && (ez < sliceZMin - 3.5 || ez > sliceZMax + 4.0)) continue;
                var meshes = LoadEnt47Meshes(pr.Did47, 0);
                if (meshes.Count == 0) continue;
                double ceilCut = 1e9;
                RawEnvCellRec ncRec;
                if (cells.TryGetValue(pr.NearCell, out ncRec) && (ncRec.CeilZ - ncRec.FloorZ) > 3.5) ceilCut = ncRec.CeilZ - 1.35;
                if (hasSlice) ceilCut = Math.Min(ceilCut, sliceZMax + 3.5);
                foreach (var sm in meshes) {
                    if (sm.Mat == null || sm.Mat.Diffuse == null) continue;
                    var dTex = sm.Mat.Diffuse; var nTex = sm.Mat.Normal;
                    int nv = sm.Pos.Length / 3;
                    double[] wxA = new double[nv], wyA = new double[nv], wzA = new double[nv], pxA = new double[nv], pyA = new double[nv];
                    double minPx = 1e9, maxPx = -1e9, minPy = 1e9, maxPy = -1e9;
                    for (int vi = 0; vi < nv; vi++) {
                        double rx, ry, rz;
                        RotateByQuat(tr[3], tr[4], tr[5], tr[6], sm.Pos[vi*3]*sc[0], sm.Pos[vi*3+1]*sc[1], sm.Pos[vi*3+2]*sc[2], out rx, out ry, out rz);
                        wxA[vi] = ex + rx; wyA[vi] = ey + ry; wzA[vi] = ez + rz;
                        double pu = toPxX(wxA[vi]), pv = toPxY(wyA[vi]);
                        pxA[vi] = pu; pyA[vi] = pv;
                        if (pu < minPx) minPx = pu; if (pu > maxPx) maxPx = pu;
                        if (pv < minPy) minPy = pv; if (pv > maxPy) maxPy = pv;
                    }
                    if (maxPx < 0 || minPx >= W || maxPy < 0 || minPy >= H) continue;
                    if (!markFloor && ((maxPx - minPx) > W * 0.48 || (maxPy - minPy) > H * 0.48)) continue;
                    for (int t = 0; t + 2 < sm.Indices.Length; t += 3) {
                        int i0 = sm.Indices[t], i1 = sm.Indices[t+1], i2 = sm.Indices[t+2];
                        double ex1 = wxA[i1]-wxA[i0], ey1 = wyA[i1]-wyA[i0], ez1 = wzA[i1]-wzA[i0];
                        double ex2 = wxA[i2]-wxA[i0], ey2 = wyA[i2]-wyA[i0], ez2 = wzA[i2]-wzA[i0];
                        double tnx = ey1*ez2 - ez1*ey2, tny = ez1*ex2 - ex1*ez2, tnz = ex1*ey2 - ey1*ex2;
                        double tnl = Math.Sqrt(tnx*tnx + tny*tny + tnz*tnz); if (tnl < 1e-6) continue;
                        tnx /= tnl; tny /= tnl; tnz /= tnl;
                        if (markFloor && tnz < 0.52) continue;
                        if (!markFloor && tnz < -0.10) continue;
                        double avgZ = (wzA[i0] + wzA[i1] + wzA[i2]) / 3.0;
                        if (avgZ > ceilCut || (hasSlice && avgZ < sliceZMin - 2.5)) continue;
                        double x0 = pxA[i0], y0 = pyA[i0], z0 = wzA[i0], x1 = pxA[i1], y1 = pyA[i1], z1 = wzA[i1], x2 = pxA[i2], y2 = pyA[i2], z2 = wzA[i2];
                        double area = (x1 - x0)*(y2 - y0) - (x2 - x0)*(y1 - y0); if (Math.Abs(area) < 0.08) continue;
                        int bxP0 = Math.Max(0, (int)Math.Floor(Math.Min(x0, Math.Min(x1, x2))));
                        int bxP1 = Math.Min(W - 1, (int)Math.Ceiling(Math.Max(x0, Math.Max(x1, x2))));
                        int byP0 = Math.Max(0, (int)Math.Floor(Math.Min(y0, Math.Min(y1, y2))));
                        int byP1 = Math.Min(H - 1, (int)Math.Ceiling(Math.Max(y0, Math.Max(y1, y2))));
                        double invA = 1.0 / area;
                        double u0 = sm.UV[i0*2], v0 = sm.UV[i0*2+1], u1 = sm.UV[i1*2], v1 = sm.UV[i1*2+1], u2 = sm.UV[i2*2], v2 = sm.UV[i2*2+1];
                        for (int py = byP0; py <= byP1; py++) {
                            double cy = py + 0.5;
                            for (int px = bxP0; px <= bxP1; px++) {
                                double cx = px + 0.5;
                                double w0 = ((x1 - cx)*(y2 - cy) - (x2 - cx)*(y1 - cy)) * invA;
                                double w1 = ((x2 - cx)*(y0 - cy) - (x0 - cx)*(y2 - cy)) * invA;
                                double w2 = 1.0 - w0 - w1;
                                if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
                                float zp = (float)(w0*z0 + w1*z1 + w2*z2);
                                int idx = py * W + px;
                                if (!markFloor && floorMask[idx] == 1 && (zp - floorZ[idx]) > 2.3f && ez > floorZ[idx] + 1.4f) continue;
                                if (zp <= zBuf[idx]) continue;
                                double uu = w0*u0 + w1*u1 + w2*u2, vv = w0*v0 + w1*v1 + w2*v2;
                                double cr, cg, cb, ca;
                                SampleTexBilinearRGBA(dTex, uu, vv, out cr, out cg, out cb, out ca);
                                if ((sm.Mat.AlphaTest || pr.Elo.StartsWith("dec_")) && ca < 95.0) continue;
                                double pnx = tnx, pny = tny, pnz = Math.Max(0.25, tnz);
                                if (nTex != null) {
                                    double nr, ng, nb, na; SampleTexBilinearRGBA(nTex, uu, vv, out nr, out ng, out nb, out na);
                                    pnx += ((nr / 127.5) - 1.0) * 0.55; pny += ((ng / 127.5) - 1.0) * 0.55;
                                    double pnl = Math.Sqrt(pnx*pnx + pny*pny + pnz*pnz); if (pnl > 1e-5) { pnx /= pnl; pny /= pnl; pnz /= pnl; }
                                }
                                zBuf[idx] = zp;
                                if (markFloor) { floorZ[idx] = zp; floorMask[idx] = 1; maskBuf[idx] = 1; } else maskBuf[idx] = 3;
                                rBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cr));
                                gBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cg));
                                bBuf[idx] = (byte)Math.Max(0, Math.Min(255, (int)cb));
                                nxBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(pnx*127)));
                                nyBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(pny*127)));
                                nzBuf[idx] = (sbyte)Math.Max(-127, Math.Min(127, (int)Math.Round(pnz*127)));
                            }
                        }
                    }
                }
            }
        };
        rasterProps(floorProps, true);

        // PASS 1D: 2.5D Physics Reachability Flood-Fill
        byte[] reachMask = new byte[W * H];
        var rQueue = new Queue<int>();
        foreach (var kv in cells) {
            if (cellFilter != null && !cellFilter.Contains(kv.Key)) continue;
            var rc = kv.Value;
            if (hasSlice && (rc.CeilZ < sliceZMin - 2.0 || rc.FloorZ > sliceZMax + 2.0)) continue;
            int sxP = (int)Math.Round(toPxX(rc.Tr[0])), syP = (int)Math.Round(toPxY(rc.Tr[1]));
            int bestIdx = -1, bestDist = 999999;
            int sRad = Math.Max(8, (int)Math.Round(3.5 * pxPerM));
            for (int dy = -sRad; dy <= sRad; dy += 2) {
                int py = syP + dy; if (py < 0 || py >= H) continue;
                for (int dx = -sRad; dx <= sRad; dx += 2) {
                    int px = sxP + dx; if (px < 0 || px >= W) continue;
                    int idx = py * W + px;
                    if (floorMask[idx] == 1) {
                        int d2 = dx*dx + dy*dy;
                        if (d2 < bestDist) { bestDist = d2; bestIdx = idx; }
                    }
                }
            }
            if (bestIdx >= 0 && reachMask[bestIdx] == 0) { reachMask[bestIdx] = 1; rQueue.Enqueue(bestIdx); }
        }
        int[] ddx = { 1, -1, 0, 0 }, ddy = { 0, 0, 1, -1 };
        while (rQueue.Count > 0) {
            int cur = rQueue.Dequeue(); int cx = cur % W, cy = cur / W; float cz = floorZ[cur];
            for (int d = 0; d < 4; d++) {
                int nx = cx + ddx[d], ny = cy + ddy[d];
                if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
                int nIdx = ny * W + nx;
                if (reachMask[nIdx] != 0 || floorMask[nIdx] == 0) continue;
                float dz = floorZ[nIdx] - cz;
                if (dz <= 1.85f || (dz <= 5.60f && nzBuf[nIdx] >= 100)) { reachMask[nIdx] = 1; rQueue.Enqueue(nIdx); }
            }
        }

        rasterProps(decorProps, false);
        var distOut = ChamferDistByte(reachMask, H, W);

        // Water depth evaluation
        float[] waterDepthM = new float[W * H];
        foreach (var wv in waterVols) {
            double ex = wv[0], ey = wv[1], ez = wv[2], qw = wv[3], qx = wv[4], qy = wv[5], qz = wv[6], hw = wv[7], hl = wv[8], vhFull = wv[9];
            if (hasSlice && (ez < sliceZMin - 2.0 || (ez - vhFull) > sliceZMax + 2.0)) continue;
            double maxR = Math.Sqrt(hw*hw + hl*hl) + 1.0;
            int px0 = Math.Max(0, (int)Math.Floor(toPxX(ex - maxR))), px1 = Math.Min(W - 1, (int)Math.Ceiling(toPxX(ex + maxR)));
            int py0 = Math.Max(0, (int)Math.Floor(toPxY(ey + maxR))), py1 = Math.Min(H - 1, (int)Math.Ceiling(toPxY(ey - maxR)));
            for (int py = py0; py <= py1; py++) {
                double wy = wMaxY - (py + 0.5) / pxPerM;
                for (int px = px0; px <= px1; px++) {
                    int idx = py * W + px; if (maskBuf[idx] == 0) continue;
                    float zchk = zBuf[idx]; if (zchk >= ez - 0.04 || zchk < ez - vhFull - 0.8) continue;
                    double wx = wMinX + (px + 0.5) / pxPerM, lxP, lyP, lzP;
                    RotateByQuat(qw, -qx, -qy, -qz, wx - ex, wy - ey, 0.0, out lxP, out lyP, out lzP);
                    if (Math.Abs(lxP) <= hw && Math.Abs(lyP) <= hl) {
                        float depM = (float)(ez - zchk);
                        if (depM > waterDepthM[idx]) waterDepthM[idx] = depM;
                        maskBuf[idx] = 4;
                    }
                }
            }
        }

        // Deferred Point Lighting + Dark-Dungeon Readability Floor!
        float[] accLR = new float[W * H], accLG = new float[W * H], accLB = new float[W * H];
        int activeLights = 0;
        foreach (var lp in pointLights) {
            if (lp.X < wMinX - 25 || lp.X > wMaxX + 25 || lp.Y < wMinY - 25 || lp.Y > wMaxY + 25) continue;
            if (hasSlice && (lp.Z < sliceZMin - 6.0 || lp.Z > sliceZMax + 8.0)) continue;
            activeLights++;
            double effR = Math.Max(6.5, Math.Min(26.0, lp.Range * 1.15)), invR = 1.0 / effR;
            int px0 = Math.Max(0, (int)Math.Floor(toPxX(lp.X - effR))), px1 = Math.Min(W - 1, (int)Math.Ceiling(toPxX(lp.X + effR)));
            int py0 = Math.Max(0, (int)Math.Floor(toPxY(lp.Y + effR))), py1 = Math.Min(H - 1, (int)Math.Ceiling(toPxY(lp.Y - effR)));
            double lcr = lp.R * lp.Gain, lcg = lp.G * lp.Gain, lcb = lp.B * lp.Gain;
            for (int py = py0; py <= py1; py++) {
                double wy = wMaxY - (py + 0.5) / pxPerM, dy = lp.Y - wy, dy2 = dy * dy; int ro = py * W;
                for (int px = px0; px <= px1; px++) {
                    int idx = ro + px; if (maskBuf[idx] == 0) continue;
                    double wx = wMinX + (px + 0.5) / pxPerM, dx = lp.X - wx, dz = (lp.Z - zBuf[idx]) * 0.55;
                    double d2 = dx*dx + dy2 + dz*dz; if (d2 >= effR*effR) continue;
                    double lDist = Math.Sqrt(d2), u = 1.0 - lDist * invR;
                    double atten = u * u / (1.0 + lp.Falloff * lDist * 0.14);
                    double nrmX = nxBuf[idx]/127.0, nrmY = nyBuf[idx]/127.0, nrmZ = nzBuf[idx]/127.0;
                    double dzL = Math.Max(2.2, lp.Z - zBuf[idx]), dL = Math.Sqrt(dx*dx + dy2 + dzL*dzL);
                    double ndl = Math.Max(0.30, (nrmX*dx + nrmY*dy + nrmZ*dzL) / Math.Max(0.1, dL));
                    float wL = (float)(atten * ndl);
                    accLR[idx] += (float)(lcr * wL); accLG[idx] += (float)(lcg * wL); accLB[idx] += (float)(lcb * wL);
                }
            }
        }

        // Enforce dark-dungeon readability floor (e.g. Rainbow in the Dark!)
        bool hasPL = (activeLights >= 4);
        double baseAmbR = Math.Max(0.28, hasPL ? (0.22 + dAmbR * 0.85 + dFogR * 0.12) : (0.42 + dAmbR * 0.70));
        double baseAmbG = Math.Max(0.28, hasPL ? (0.22 + dAmbG * 0.85 + dFogG * 0.12) : (0.42 + dAmbG * 0.70));
        double baseAmbB = Math.Max(0.30, hasPL ? (0.24 + dAmbB * 0.85 + dFogB * 0.12) : (0.45 + dAmbB * 0.70));

        byte[] finalRgb = new byte[W * H * 4];
        long nonVoidPx = 0; double lumaSum = 0;
        for (int py = 0; py < H; py++) {
            for (int px = 0; px < W; px++) {
                int idx = py * W + px, o = idx * 4;
                if (maskBuf[idx] == 0) { finalRgb[o] = 19; finalRgb[o+1] = 13; finalRgb[o+2] = 10; finalRgb[o+3] = 255; continue; }
                nonVoidPx++;
                double nrmX = nxBuf[idx]/127.0, nrmY = nyBuf[idx]/127.0, nrmZ = nzBuf[idx]/127.0;
                double ndlFill = Math.Max(0.0, nrmX*lx + nrmY*ly + nrmZ*lz);
                float zc = zBuf[idx]; double occ = 0.0;
                for (int dy = -2; dy <= 2; dy += 2) {
                    int ny = py + dy; if (ny < 0 || ny >= H) continue;
                    for (int dx = -2; dx <= 2; dx += 2) {
                        if (dx == 0 && dy == 0) continue;
                        int nx = px + dx; if (nx < 0 || nx >= W) continue;
                        int nIdx = ny * W + nx;
                        if (maskBuf[nIdx] > 0) { float dz = zBuf[nIdx] - zc; if (dz > 0.45f) occ += Math.Min(1.0, (dz - 0.45f) * 0.28); }
                    }
                }
                double aoMult = 1.0 - Math.Min(0.34, occ * 0.048);
                double pR = accLR[idx], pG = accLG[idx], pB = accLB[idx];
                double reachLift = (reachMask[idx] != 0) ? 0.11 : 0.0;
                double litR = baseAmbR + reachLift + 0.19 * ndlFill + (pR / (1.0 + pR * 0.55)) * 1.28;
                double litG = baseAmbG + reachLift + 0.19 * ndlFill + (pG / (1.0 + pG * 0.55)) * 1.28;
                double litB = baseAmbB + reachLift + 0.20 * ndlFill + (pB / (1.0 + pB * 0.55)) * 1.28;
                double rr = rBuf[idx] * litR * aoMult, gg = gBuf[idx] * litG * aoMult, bb = bBuf[idx] * litB * aoMult;

                if (waterDepthM[idx] > 0.04f) {
                    double dm = waterDepthM[idx];
                    double wxW = wMinX + (px + 0.5) / pxPerM, wyW = wMaxY - (py + 0.5) / pxPerM;
                    double w1 = Math.Sin(wxW * 0.45 + Math.Sin(wyW * 0.35) * 1.6) * 0.5 + Math.Cos(wyW * 0.52 - wxW * 0.28) * 0.5;
                    double aW = (dm < 0.50) ? (0.18 + (dm / 0.50) * 0.14) : (dm < 1.00 ? (0.32 + ((dm - 0.50)/0.50)*0.16) : Math.Min(0.74, 0.48 + ((dm - 1.0)/5.5)*0.26));
                    double foam = (dm < 0.28) ? ((1.0 - dm / 0.28) * 16.0) : 0.0;
                    double wLight = Math.Max(0.35, Math.Min(1.18, (litR + litG + litB) / 3.0 + 0.18));
                    rr = rr*(1-aW) + (16.0 + w1*3.0 + foam + pR*24.0)*wLight*aW;
                    gg = gg*(1-aW) + (66.0 + w1*5.0 + foam + pG*32.0)*wLight*aW;
                    bb = bb*(1-aW) + (104.0 + w1*7.0 + foam*0.8 + pB*44.0)*wLight*aW;
                }
                if (reachMask[idx] == 0) {
                    double dM = distOut[idx] / pxPerM;
                    if (dM > 0.95) {
                        double lum = rr * 0.299 + gg * 0.587 + bb * 0.114;
                        double extR = (rr * 0.64 + lum * 0.36) * 0.48;
                        double extG = (gg * 0.64 + lum * 0.36) * 0.47;
                        double extB = (bb * 0.64 + lum * 0.36) * 0.45;
                        double t = Math.Max(0.0, Math.Min(1.0, (dM - 0.95) / 1.4));
                        double sT = t * t * (3.0 - 2.0 * t);
                        rr = rr*(1 - sT) + extR*sT; gg = gg*(1 - sT) + extG*sT; bb = bb*(1 - sT) + extB*sT;
                    }
                }
                byte ob = gammaLut[Math.Max(0, Math.Min(255, (int)bb))];
                byte og = gammaLut[Math.Max(0, Math.Min(255, (int)gg))];
                byte orR = gammaLut[Math.Max(0, Math.Min(255, (int)rr))];
                finalRgb[o] = ob; finalRgb[o+1] = og; finalRgb[o+2] = orR; finalRgb[o+3] = 255;
                if (reachMask[idx] != 0) lumaSum += orR*0.299 + og*0.587 + ob*0.114;
            }
        }
        ApplyPronouncedDungeonWalls(finalRgb, rBuf, gBuf, bBuf, maskBuf, reachMask, distOut, vertWallMask, W, H, pxPerM, gammaLut);
        // Soften unreachable exterior dungeon rock/scenery beyond sculpted 3D walls (>1.55m) for smaller WebPs & sharper playable contrast!
        ApplyOutOfBoundsSoftening(finalRgb, W, H, (px, py) => {
            int idx = py * W + px;
            if (reachMask[idx] != 0) return 0.0;
            double dM = distOut[idx] / pxPerM;
            if (dM <= 1.55) return 0.0;
            return Math.Min(0.82, (dM - 1.55) / 2.2);
        }, 2);
        coveragePct = Math.Round(100.0 * nonVoidPx / Math.Max(1, W * H), 1);
        long reachPx = 0; for (int i = 0; i < reachMask.Length; i++) if (reachMask[i] != 0) reachPx++;
        meanLuma = (reachPx > 0) ? Math.Round(lumaSum / reachPx, 1) : 0.0;
        outReachMask = reachMask;
        outFloorZ = floorZ;

        var bmp = new Bitmap(W, H, PixelFormat.Format32bppArgb);
        var bd = bmp.LockBits(new Rectangle(0, 0, W, H), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
        Marshal.Copy(finalRgb, 0, bd.Scan0, finalRgb.Length);
        bmp.UnlockBits(bd);
        return bmp;
    }

    public InteriorBakeResult RenderInteriorZone(InteriorRenderSpec spec) {
        int reg = (spec.Region >= 1 && spec.Region <= 4) ? spec.Region : 1;
        var cdat = CellByReg[reg];
        var cFs  = CellFsByReg[reg];
        var allPins = GetAllWorldPins();
        var areaPins = new List<DdoMapPin>();
        if (spec.AreaDid70 != 0) {
            foreach (var p in allPins) if (p.AreaDid == spec.AreaDid70) areaPins.Add(p);
        }

        // Parse EnvCells, Lights, WaterVolumes, Props, and Interactive Nodes across ALL BlockDids!
        var rawCells = new Dictionary<int, RawEnvCellRec>();
        var cellOutById = new Dictionary<int, DungeonCellOut>();
        var floorProps = new List<RawPropRec>();
        var decorProps = new List<RawPropRec>();
        var waterVols  = new List<double[]>();
        var pointLights = new List<DungeonLightPt>();
        var detectedNodes = new List<DungeonNodeOut>();
        var seenNodePos = new HashSet<string>();
        int nDoors = 0, nSecret = 0, nLadders = 0, nWater = 0, nTraps = 0, nShrines = 0, nChestHints = 0, nLinks = 0;
        double dAmbR = -1, dAmbG = -1, dAmbB = -1, dFogR = 0, dFogG = 0, dFogB = 0;

        // Count how many provided blocks actually contain EnvCells so single-dungeon-block quests inside multi-block areas stay in crisp local coordinates!
        var blkPayloads = new List<Tuple<uint, byte[], int, int, int>>();
        int blocksWithCells = 0;
        foreach (uint bdid in spec.BlockDids) {
            byte[] blk = cdat.ReadDid(cFs, bdid);
            if (blk == null || blk.Length < 48) continue;
            int bx = (int)((bdid >> 8) & 0xFFu), by = (int)(bdid & 0xFFu);
            byte regB0 = (byte)reg, bBx0 = (byte)bx, bBy0 = (byte)by;
            int cHit = 0;
            for (int i = 0; i < blk.Length - 48; i++) {
                if (((blk[i] & 0x9F) == 0x1B) && blk[i + 1] == regB0 && blk[i + 2] == bBx0 && blk[i + 3] == bBy0) { cHit++; i += 20; }
            }
            if (cHit > 0) blocksWithCells++;
            blkPayloads.Add(Tuple.Create(bdid, blk, bx, by, cHit));
        }
        // If multiple blocks contain EnvCells (e.g. Partycrashers or Tempest's Spine), keep each dungeon block in its own clean local space separated by a synthetic pocket offset!
        if (blocksWithCells > 0) blkPayloads = blkPayloads.Where(bp => bp.Item5 > 0).OrderByDescending(bp => bp.Item5).ToList();
        var blkShiftX = new Dictionary<uint, double>();
        var blkShiftByLxLy = new Dictionary<int, double>();
        for (int bpi = 0; bpi < blkPayloads.Count; bpi++) {
            double sh = bpi * 2500.0; // guarantees clean multi-pocket separation with ZERO bx*160 coordinate explosion!
            blkShiftX[blkPayloads[bpi].Item1] = sh;
            blkShiftByLxLy[(blkPayloads[bpi].Item3 << 8) | blkPayloads[bpi].Item4] = sh;
        }
        for (int bpi = 0; bpi < blkPayloads.Count; bpi++) {
            var bp0 = blkPayloads[bpi];
            byte[] blk = bp0.Item2; int bx = bp0.Item3, by = bp0.Item4;
            double shiftX = blkShiftX[bp0.Item1];
            for (int k = 0; k < blk.Length - 6; k++)
                if (blk[k]=='L' && blk[k+1]=='i' && blk[k+2]=='n' && blk[k+3]=='k' && blk[k+4]==' ' && blk[k+5]=='[') nLinks++;

            // Extract Ambient/Fog
            for (int q = 0; q <= blk.Length - 12 && dAmbR < 0; q++) {
                uint id1 = BitConverter.ToUInt32(blk, q), id2 = BitConverter.ToUInt32(blk, q + 4);
                if (id1 == id2 && id1 > 0) {
                    if (id1 == 0x0000004Bu) { uint a = BitConverter.ToUInt32(blk, q+8); if ((a & 0xFFFFFFu) != 0) { dAmbR=((a>>16)&255)/255.0; dAmbG=((a>>8)&255)/255.0; dAmbB=(a&255)/255.0; } q += 7; }
                    else if (id1 == 0x00000048u) { uint a = BitConverter.ToUInt32(blk, q+8); dFogR=((a>>16)&255)/255.0; dFogG=((a>>8)&255)/255.0; dFogB=(a&255)/255.0; q += 7; }
                }
            }

            byte regB = (byte)reg, bBx = (byte)bx, bBy = (byte)by;
            int idBase = bpi * 8192;
            for (int i = 0; i < blk.Length - 48; i++) {
                byte b0 = blk[i];
                if (((b0 & 0x9F) == 0x1B) && blk[i + 1] == regB && blk[i + 2] == bBx && blk[i + 3] == bBy) {
                    int cIdx = BitConverter.ToUInt16(blk, i + 4);
                    float ox = BitConverter.ToSingle(blk, i + 6), oy = BitConverter.ToSingle(blk, i + 10), oz = BitConverter.ToSingle(blk, i + 14);
                    if (float.IsNaN(ox) || Math.Abs(ox) > 4000 || Math.Abs(oy) > 4000 || Math.Abs(oz) > 4000) continue;
                    bool hasQ = ((b0 & 0x20) != 0);
                    double qw = 1, qx = 0, qy = 0, qz = 0;
                    if (hasQ) {
                        qw = BitConverter.ToSingle(blk, i+18); qx = BitConverter.ToSingle(blk, i+22);
                        qy = BitConverter.ToSingle(blk, i+26); qz = BitConverter.ToSingle(blk, i+30);
                        double ql = Math.Sqrt(qw*qw+qx*qx+qy*qy+qz*qz); if (ql > 1e-5) { qw/=ql; qx/=ql; qy/=ql; qz/=ql; } else { qw=1; qx=qy=qz=0; }
                    }
                    int didOff = hasQ ? (i + 38) : (i + 22);
                    int pCntOff = didOff + 4;
                    if (pCntOff + 4 > blk.Length) continue;
                    uint envDid = BitConverter.ToUInt32(blk, didOff);
                    if ((envDid >> 24) != 0x01) continue;
                    uint nPortals = BitConverter.ToUInt32(blk, pCntOff);
                    if (nPortals > 40) continue;
                    int gid = idBase + cIdx;
                    if (!rawCells.ContainsKey(gid)) {
                        double wx = ox + shiftX, wy = oy;
                        var rc = new RawEnvCellRec { Id = gid, EnvDid = envDid, Tr = new double[] { wx, wy, oz, qw, qx, qy, qz }, FloorZ = oz, CeilZ = oz + 4.0 };
                        var co = new DungeonCellOut { Id = gid, X = wx, Y = wy, Z = oz };
                        int pOff = pCntOff + 4;
                        if (pOff + nPortals * 15 <= blk.Length) {
                            for (uint p = 0; p < nPortals; p++) {
                                int nb = BitConverter.ToUInt16(blk, pOff + 4);
                                if (nb != cIdx && nb > 0 && nb < 4096) {
                                    int gnb = idBase + nb;
                                    if (!rc.Nbrs.Contains(gnb)) { rc.Nbrs.Add(gnb); co.Nbrs.Add(gnb); }
                                }
                                pOff += 15;
                            }
                        }
                        rawCells[gid] = rc;
                        cellOutById[gid] = co;
                    }
                }
            }
        }
        if (dAmbR < 0) { dAmbR = 0.08; dAmbG = 0.08; dAmbB = 0.09; }
        if (rawCells.Count == 0) {
            return new InteriorBakeResult { Key = spec.Key, Label = spec.Label, Slug = spec.Slug, QaWarnings = new List<string> { "ZERO_ENVCELLS" } };
        }
        foreach (var rc in rawCells.Values) foreach (int nb in rc.Nbrs) {
            RawEnvCellRec o; if (rawCells.TryGetValue(nb, out o) && !o.Nbrs.Contains(rc.Id)) { o.Nbrs.Add(rc.Id); cellOutById[nb].Nbrs.Add(rc.Id); }
        }

        // Compute world bounds per EnvCell from actual 0x01 mesh vertices
        double minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
        var cellBBox = new Dictionary<int, double[]>(); // [x0,x1,y0,y1,z0,z1]
        foreach (var kv in rawCells) {
            var rc = kv.Value; var tr = rc.Tr;
            var m01 = LoadEnv01(rc.EnvDid);
            double x0 = tr[0]-8, x1 = tr[0]+8, y0 = tr[1]-8, y1 = tr[1]+8, z0 = tr[2], z1 = tr[2]+4;
            if (m01 != null) {
                x0 = 1e9; x1 = -1e9; y0 = 1e9; y1 = -1e9; z0 = 1e9; z1 = -1e9;
                int nv = m01.Pos.Length / 3;
                for (int vi = 0; vi < nv; vi++) {
                    double rx, ry, rz; RotateByQuat(tr[3],tr[4],tr[5],tr[6], m01.Pos[vi*3],m01.Pos[vi*3+1],m01.Pos[vi*3+2], out rx, out ry, out rz);
                    double wx = tr[0]+rx, wy = tr[1]+ry, wz = tr[2]+rz;
                    if (wx < x0) x0 = wx; if (wx > x1) x1 = wx; if (wy < y0) y0 = wy; if (wy > y1) y1 = wy; if (wz < z0) z0 = wz; if (wz > z1) z1 = wz;
                }
                foreach (var vs in m01.VisualSubs) {
                    int vnv = vs.Pos.Length / 3;
                    for (int vi = 0; vi < vnv; vi++) {
                        double rx, ry, rz; RotateByQuat(tr[3],tr[4],tr[5],tr[6], vs.Pos[vi*3],vs.Pos[vi*3+1],vs.Pos[vi*3+2], out rx, out ry, out rz);
                        double wx = tr[0]+rx, wy = tr[1]+ry, wz = tr[2]+rz;
                        if (wx < x0) x0 = wx; if (wx > x1) x1 = wx; if (wy < y0) y0 = wy; if (wy > y1) y1 = wy; if (wz < z0) z0 = wz; if (wz > z1) z1 = wz;
                    }
                }
            }
            rc.FloorZ = z0; rc.CeilZ = z1;
            cellBBox[kv.Key] = new double[] { x0, x1, y0, y1, z0, z1 };
            if (x0 < minX) minX = x0; if (x1 > maxX) maxX = x1;
            if (y0 < minY) minY = y0; if (y1 > maxY) maxY = y1;
            if (z0 < minZ) minZ = z0; if (z1 > maxZ) maxZ = z1;
        }

        // Filter out stray 1-cell dev boxes unless they have a pin or are the largest component
        var visitedComp = new HashSet<int>();
        var rawComps = new List<List<int>>();
        foreach (int cid in rawCells.Keys) {
            if (!visitedComp.Add(cid)) continue;
            var comp = new List<int>(); var q = new Queue<int>(); q.Enqueue(cid);
            while (q.Count > 0) {
                int u = q.Dequeue(); comp.Add(u);
                foreach (int nb in rawCells[u].Nbrs) if (rawCells.ContainsKey(nb) && visitedComp.Add(nb)) q.Enqueue(nb);
            }
            rawComps.Add(comp);
        }
        rawComps.Sort((a, b) => b.Count.CompareTo(a.Count));
        var keptIds = new HashSet<int>();
        foreach (var comp in rawComps) {
            bool hasPin = false;
            foreach (var p in areaPins) {
                double pShift = 0.0;
                int pKey = ((int)p.Lx << 8) | (int)p.Ly;
                if (blkShiftByLxLy.Count > 0 && !blkShiftByLxLy.TryGetValue(pKey, out pShift)) {
                    if (blkShiftByLxLy.Count > 1) continue;
                }
                double pxW = p.X + pShift, pyW = p.Y;
                foreach (int cid in comp) {
                    var rc = rawCells[cid];
                    if ((rc.Tr[0]-pxW)*(rc.Tr[0]-pxW) + (rc.Tr[1]-pyW)*(rc.Tr[1]-pyW) < 28.0*28.0) { hasPin = true; break; }
                }
                if (hasPin) break;
            }
            if (comp.Count == rawComps[0].Count || comp.Count >= 3 || hasPin)
                foreach (int cid in comp) keptIds.Add(cid);
        }
        if (keptIds.Count > 0 && keptIds.Count < rawCells.Count) {
            foreach (int cid in rawCells.Keys.ToList()) if (!keptIds.Contains(cid)) { rawCells.Remove(cid); cellOutById.Remove(cid); cellBBox.Remove(cid); }
            minX = 1e9; maxX = -1e9; minY = 1e9; maxY = -1e9; minZ = 1e9; maxZ = -1e9;
            foreach (var bb in cellBBox.Values) {
                if (bb[0]<minX) minX=bb[0]; if (bb[1]>maxX) maxX=bb[1]; if (bb[2]<minY) minY=bb[2]; if (bb[3]>maxY) maxY=bb[3]; if (bb[4]<minZ) minZ=bb[4]; if (bb[5]>maxZ) maxZ=bb[5];
            }
        }

        // Parse 0x01 Transform-Only Telepad Markers, 0x47 Entities (Lights, WaterVolumes, Props, Doors, LeverMasters, Shrines, Traps, Chests),
        // AND 0x040FFFF0 SL_* Link Graph + 0x04 Tail Mechanics Telemetry across ALL BlockDids!
        Func<double, double, double, int> nearestCell = (px, py, pz) => {
            int best = -1; double bestD = 1e18;
            foreach (var rc in rawCells.Values) {
                double d = (rc.Tr[0]-px)*(rc.Tr[0]-px) + (rc.Tr[1]-py)*(rc.Tr[1]-py) + (rc.Tr[2]-pz)*(rc.Tr[2]-pz)*2.5;
                if (d < bestD) { bestD = d; best = rc.Id; }
            }
            return best;
        };
        var telepadMarkers = new List<Tuple<string, double, double, double, int>>(); // (tag, wx, wy, wz, cellId)
        var mechSummary = new QuestMechanicsSummary();
        var lockDcSet = new HashSet<int>();
        var trapTypeSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var leverMasterNodes = new List<DungeonNodeOut>();
        byte regHi = (byte)(reg << 4);
        foreach (var bp in blkPayloads) {
            byte[] blk = bp.Item2; double shiftX = blkShiftX[bp.Item1];
            int bxB = bp.Item3, byB = bp.Item4;
            uint sig24 = (((uint)reg & 0xFu) << 20) | (((uint)bxB & 0xFFu) << 12) | (((uint)byB & 0xFFu) << 4);
            uint hi01 = 0x01000000u | sig24;
            uint hi04 = 0x04000000u | sig24;

            // Find first 0x040FFFF0 link record boundary to cleanly separate Section 1 (0x01 placements) from Links & Tail (0x04 overrides)!
            int firstLinkOff = blk.Length;
            int lastLinkOff = 0;
            for (int q = 4; q <= blk.Length - 28; q++) {
                if (blk[q] == 0xF0 && blk[q+1] == 0xFF && blk[q+2] == 0x0F && blk[q+3] == 0x04) {
                    if (firstLinkOff == blk.Length) firstLinkOff = q;
                    lastLinkOff = q;
                    // Decode SL_* link name situated immediately BEFORE [uint32 recId][0x040FFFF0] (exact .dat layout: [VInt len][ASCII][recId][0x040FFFF0])!
                    string lName = "";
                    int nameEndPos = q - 4;
                    if (nameEndPos > 3) {
                        int minStart = Math.Max(0, nameEndPos - 97);
                        for (int p = nameEndPos - 3; p >= minStart; p--) {
                            int sLen = blk[p];
                            if (sLen == (nameEndPos - (p + 1)) && sLen > 2 && sLen < 96) {
                                bool okAscii = true;
                                for (int ci = p + 1; ci < nameEndPos; ci++) {
                                    if (blk[ci] < 0x20 || blk[ci] > 0x7E) { okAscii = false; break; }
                                }
                                if (okAscii) { lName = Encoding.ASCII.GetString(blk, p + 1, sLen); break; }
                            }
                        }
                    }
                    if (!string.IsNullOrEmpty(lName)) {
                        if (lName.IndexOf("SL_OnActivate_SL_Toggle_Open", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            lName.IndexOf("SL_Toggle_OnOpen_SL_Toggle_Open", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            lName.IndexOf("LeverMaster_OnOpen", StringComparison.OrdinalIgnoreCase) >= 0) {
                            mechSummary.LeverGates++;
                        } else if (lName.IndexOf("SL_OnDeath_SL_Toggle_Unlock", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                   lName.IndexOf("SL_Generator_OnLastEntityUnbound_SL_Toggle_Open", StringComparison.OrdinalIgnoreCase) >= 0) {
                            mechSummary.EncounterGates++;
                        } else if (lName.IndexOf("SL_Trap_OnDisable_SL_Trap_Disable", StringComparison.OrdinalIgnoreCase) >= 0) {
                            mechSummary.TrapSystems++;
                        }
                    }
                    q += 24;
                }
            }

            // Scan 0x04 Tail Property Bags for exact Toggle_IsLocked / Lock_DifficultyClass / Trap DamageTypes!
            if (lastLinkOff > 0) {
                for (int q = lastLinkOff + 24; q <= blk.Length - 16; q++) {
                    if (BitConverter.ToUInt32(blk, q) == hi04) {
                        int pbPos = q + 4;
                        try {
                            if (Eng.SkipPropertyBagBody(blk, ref pbPos, 0)) {
                                var tBag = Eng.DecodePropertyBag(blk, q + 4, LocFs);
                                bool isLck = false; int ldc = 0;
                                foreach (var pk in tBag) {
                                    if (pk.Key == "Toggle_IsLocked" && pk.Value == "true") isLck = true;
                                    else if (pk.Key == "Lock_DifficultyClass") { int v; if (int.TryParse(pk.Value, out v) && v >= 10) ldc = v; }
                                    else if (pk.Key == "Trap.Delivery@Interactive.m_eDamageType" && !string.IsNullOrEmpty(pk.Value)) {
                                        string dt = Regex.Replace(pk.Value, @"\s*\(\d+\)\s*$", "").Trim();
                                        if (!string.IsNullOrEmpty(dt) && dt != "0") trapTypeSet.Add(dt);
                                    }
                                }
                                if (isLck) mechSummary.LockedDoors++;
                                if (ldc > 0) lockDcSet.Add(ldc);
                                if (pbPos > q) q = pbPos - 1;
                            }
                        } catch {}
                    }
                }
            }

            // Scan Section 1 for exact 0x01 Transform-Only Telepad Markers (did47 == 0, e.g. 'QuickfootHideout', 'subterrane-jorasco', 'thepit')!
            int sec1Lim = Math.Min(blk.Length - 36, firstLinkOff - 16);
            for (int i = 4; i < sec1Lim; i++) {
                if (BitConverter.ToUInt32(blk, i) == hi01) {
                    uint next4 = BitConverter.ToUInt32(blk, i + 4);
                    if ((next4 >> 24) != 0x47u) {
                        float mx = BitConverter.ToSingle(blk, i + 4), my = BitConverter.ToSingle(blk, i + 8), mz = BitConverter.ToSingle(blk, i + 12);
                        if (!float.IsNaN(mx) && Math.Abs(mx) < 4000 && Math.Abs(my) < 4000 && Math.Abs(mz) < 4000) {
                            int pbPos = i + 32;
                            try {
                                if (Eng.SkipPropertyBagBody(blk, ref pbPos, 0) && pbPos + 2 < firstLinkOff) {
                                    int sl = blk[pbPos];
                                    if (sl >= 3 && sl <= 96 && pbPos + 1 + sl <= firstLinkOff) {
                                        string mTag = Encoding.ASCII.GetString(blk, pbPos + 1, sl);
                                        if (Regex.IsMatch(mTag, @"^[A-Za-z0-9_\-\.\s]+$") && !mTag.EndsWith(".entity", StringComparison.OrdinalIgnoreCase)) {
                                            double mwx = mx + shiftX;
                                            int mCell = nearestCell(mwx, my, mz);
                                            if (mCell >= 0) telepadMarkers.Add(Tuple.Create(mTag.Trim(), mwx, (double)my, (double)mz, mCell));
                                        }
                                    }
                                    if (pbPos > i) i = pbPos - 1;
                                }
                            } catch {}
                        }
                    }
                }
            }

            var entOffs = new List<int>();
            for (int i = 0; i <= blk.Length - 48; i++) {
                if (blk[i+3] == 0x01 && (blk[i+2] & 0xF0) == regHi && blk[i+7] == 0x47) { entOffs.Add(i); i += 40; }
            }
            for (int ei = 0; ei < entOffs.Count; ei++) {
                int i = entOffs[ei];
                int nextEnt = (ei + 1 < entOffs.Count) ? Math.Min(entOffs[ei + 1], i + 450) : Math.Min(blk.Length, i + 450);
                uint did47 = BitConverter.ToUInt32(blk, i + 4);
                if (!GameLogic.ByDid.ContainsKey(did47)) continue;
                float fx = BitConverter.ToSingle(blk, i+8), fy = BitConverter.ToSingle(blk, i+12), fz = BitConverter.ToSingle(blk, i+16);
                double qw = BitConverter.ToSingle(blk, i+20), qx = BitConverter.ToSingle(blk, i+24), qy = BitConverter.ToSingle(blk, i+28), qz = BitConverter.ToSingle(blk, i+32);
                if (float.IsNaN(fx) || Math.Abs(fx) > 4000 || Math.Abs(fy) > 4000 || Math.Abs(fz) > 4000) continue;
                double ex = fx + shiftX, ey = fy, ez = fz;
                if (ex < minX - 35 || ex > maxX + 35 || ey < minY - 35 || ey > maxY + 35) continue;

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

                // Point lights
                uint lDiff = 0; float lRange = 0f, lFall = 0.25f; uint lInt = 1;
                for (int q = i + 36; q <= nextEnt - 12; q++) {
                    uint id1 = BitConverter.ToUInt32(blk, q), id2 = BitConverter.ToUInt32(blk, q + 4);
                    if (id1 == id2 && id1 > 0) {
                        if (id1 == 0x00000009u) { lDiff = BitConverter.ToUInt32(blk, q+8); q += 7; }
                        else if (id1 == 0x00000008u) { lRange = BitConverter.ToSingle(blk, q+8); q += 7; }
                        else if (id1 == 0x0000000Au) { lInt = BitConverter.ToUInt32(blk, q+8); q += 7; }
                        else if (id1 == 0x0000037Fu) { lFall = BitConverter.ToSingle(blk, q+8); q += 7; }
                    }
                }
                if ((lDiff & 0xFFFFFFu) != 0) {
                    pointLights.Add(new DungeonLightPt {
                        X = ex, Y = ey, Z = ez, Range = (lRange > 1.5f && lRange < 80f) ? lRange : 10.5,
                        Falloff = Math.Max(0.05, Math.Min(2.0, lFall)),
                        R = ((lDiff>>16)&255)/255.0, G = ((lDiff>>8)&255)/255.0, B = (lDiff&255)/255.0,
                        Gain = (lInt >= 6) ? 1.10 : ((lInt >= 2) ? 0.90 : 0.72)
                    });
                } else if (elo.Contains("restarea_firepit") || elo.Contains("shrine")) {
                    pointLights.Add(new DungeonLightPt { X=ex, Y=ey, Z=ez+1.2, Range=11.0, Falloff=0.25, R=0.08, G=0.72, B=0.94, Gain=0.95 });
                } else if (elo.Contains("ls_") || elo.Contains("lantern") || elo.Contains("torch")) {
                    pointLights.Add(new DungeonLightPt { X=ex, Y=ey, Z=ez, Range=9.5, Falloff=0.28, R=1.0, G=0.68, B=0.28, Gain=0.62 });
                }

                string posKey = ((int)Math.Round(ex / 3.0)) + "," + ((int)Math.Round(ey / 3.0)) + "," + ((int)Math.Round(ez / 3.0));
                if (elo.Contains("water_volume")) {
                    nWater++;
                    if (cellOutById.ContainsKey(nc)) cellOutById[nc].Water = true;
                    double vw = 10, vl = 10, vh = 4;
                    var wm = Regex.Match(elo, @"(\d+)x(\d+)y_?(\d+)z");
                    if (wm.Success) { vw = double.Parse(wm.Groups[1].Value); vl = double.Parse(wm.Groups[2].Value); vh = double.Parse(wm.Groups[3].Value); }
                    double wsx = 1, wsy = 1, wsz = 1; TryExtractEntityScale(blk, i+36, nameEnd, out wsx, out wsy, out wsz);
                    double qlW = Math.Sqrt(qw*qw+qx*qx+qy*qy+qz*qz); if (qlW>1e-5){qw/=qlW;qx/=qlW;qy/=qlW;qz/=qlW;}else{qw=1;qx=qy=qz=0;}
                    waterVols.Add(new double[] { ex, ey, ez, qw, qx, qy, qz, vw*0.5*wsx, vl*0.5*wsy, vh*wsz });
                    continue;
                } else if (elo.Contains("lava_volume") || elo.Contains("magma")) {
                    if (cellOutById.ContainsKey(nc)) cellOutById[nc].Lava = true;
                } else if (elo.Contains("ladder")) {
                    nLadders++; if (cellOutById.ContainsKey(nc)) cellOutById[nc].Ladder = true;
                } else if (elo.Contains("shrine") || elo.Contains("restpoint")) {
                    nShrines++;
                    if (seenNodePos.Add("shrine:" + posKey))
                        detectedNodes.Add(new DungeonNodeOut { Id = "shrine_" + nShrines, Type = "shrine", Label = elo.Contains("res") ? "Resurrection Shrine" : "Rest Shrine", Note = "Shrine", CellId = nc, X = ex, Y = ey, Z = ez });
                } else if (elo.Contains("secret") || elo.Contains("sdoor") || elo.Contains("hidden_door")) {
                    nSecret++;
                    if (seenNodePos.Add("sdoor:" + posKey)) {
                        var sEdges = FindPortalEdgesForDoor(ex, ey, ez, rawCells, cellBBox);
                        int sdc = (spec.WikiSearchDC > 0) ? spec.WikiSearchDC : Math.Max(10, 10 + spec.Level);
                        var sdNode = new DungeonNodeOut {
                            Id = "sdoor_" + nSecret, Type = "door", DoorKind = "secret", Label = "Secret Door", Note = "Secret Door (Search DC " + sdc + ")",
                            CellId = nc, X = ex, Y = ey, Z = ez, CanSearch = true, SearchDC = sdc, InteractSec = 3.0
                        };
                        if (sEdges.Count > 0) { sdNode.EdgeBlock = sEdges[0]; sdNode.EdgeBlocks = sEdges; }
                        detectedNodes.Add(sdNode);
                    }
                } else if ((elo.Contains("doorway") || elo.Contains("door") || elo.Contains("gate") || elo.Contains("portcullis")) &&
                           !elo.Contains("frame") && !elo.Contains("jamb") && !elo.Contains("trim") && !elo.Contains("lightray") && !elo.Contains("secret") &&
                           !elo.Contains("blackgate") && !elo.Contains("_horn") && !elo.Contains("_swirl") && !elo.Contains("_post") && !elo.Contains("_pillar") && !elo.Contains("portal")) {
                    var dEdges = FindPortalEdgesForDoor(ex, ey, ez, rawCells, cellBBox);
                    if (dEdges.Count > 0 && seenNodePos.Add("door:" + posKey) && nDoors < 32) {
                        nDoors++;
                        var dNode = new DungeonNodeOut {
                            Id = "door_" + nDoors, Type = "door", DoorKind = "closed", Label = "Door / Gate", Note = "Dungeon Doorway / Gate (~3s)",
                            CellId = nc, X = ex, Y = ey, Z = ez, InteractSec = 3.0
                        };
                        dNode.EdgeBlock = dEdges[0]; dNode.EdgeBlocks = dEdges;
                        detectedNodes.Add(dNode);
                    }
                } else if (did47 == 0x4700004Du || elo.Contains("levermaster") ||
                           Regex.IsMatch(elo, @"(?:^|_)(?:int_)?(?:lever|valve|switch)(?:_|\.)")) {
                    // Authentic interactive levers/valves & shared_logic_levermaster ONLY (zero false-positive cart/wagon/spinning wheels!)
                    if (seenNodePos.Add("lever:" + posKey)) {
                        bool isMaster = (did47 == 0x4700004Du || elo.Contains("levermaster"));
                        var lvNode = new DungeonNodeOut {
                            Id = "lever_" + (detectedNodes.Count + 1), Type = "lever",
                            Label = isMaster ? "Lever Mechanism" : (elo.Contains("valve") ? "Valve" : "Lever"),
                            Note = isMaster ? "Interactive Multi-Lever / Gate Control" : "Interactive Lever / Valve",
                            CellId = nc, X = ex, Y = ey, Z = ez, InteractSec = 3.0
                        };
                        detectedNodes.Add(lvNode);
                        if (isMaster) leverMasterNodes.Add(lvNode);
                    }
                } else if (elo.Contains("trap") || elo.Contains("trp_") || elo.Contains("mine_")) {
                    nTraps++;
                    if (seenNodePos.Add("trap:" + posKey) && nTraps <= 20)
                        detectedNodes.Add(new DungeonNodeOut { Id = "trap_" + nTraps, Type = "trap", Label = "Trap Hazard", Note = "Trap Hazard", CellId = nc, X = ex, Y = ey, Z = ez, InteractSec = 3.0 });
                } else if (elo.Contains("chest") || elo.Contains("coffer") || elo.Contains("strongbox")) {
                    nChestHints++;
                    if (seenNodePos.Add("chest:" + posKey))
                        detectedNodes.Add(new DungeonNodeOut { Id = "chest_" + nChestHints, Type = "chest", Label = "Treasure Chest", Note = "Treasure Chest", CellId = nc, X = ex, Y = ey, Z = ez, InteractSec = 3.0 });
                }

                if (ename.Length > 0 && SkipDungeonVisualEntity(ename)) continue;
                bool isSlide = (elo.Contains("slide") || elo.Contains("downslope"));
                if (elo.Contains("arch") || elo.Contains("beam") || elo.Contains("rafter") || elo.Contains("banner") ||
                    elo.Contains("chandelier") || elo.Contains("hanging") || elo.Contains("web") || elo.Contains("curtain") ||
                    elo.Contains("stalactite") || (!isSlide && elo.Contains("waterfall")) || elo.Contains("waterdrip") || elo.Contains("splash")) continue;
                bool isWalkStruct = (isSlide || elo.Contains("bridge") || elo.Contains("stair") || elo.Contains("ramp") ||
                                     elo.Contains("walkway") || elo.Contains("grate") || elo.Contains("floor") ||
                                     elo.Contains("platform") || elo.Contains("ledge") || elo.Contains("riser"));
                RawEnvCellRec ncR;
                if (rawCells.TryGetValue(nc, out ncR) && (ncR.CeilZ - ncR.FloorZ) > 3.4 && ez > ncR.CeilZ - 1.35) continue;
                double sx = 1, sy = 1, sz = 1; TryExtractEntityScale(blk, i+36, nameEnd, out sx, out sy, out sz);
                double ql = Math.Sqrt(qw*qw+qx*qx+qy*qy+qz*qz); if (ql>1e-5){qw/=ql;qx/=ql;qy/=ql;qz/=ql;}else{qw=1;qx=qy=qz=0;}
                var rec = new RawPropRec { Did47 = did47, Tr = new double[] { ex, ey, ez, qw, qx, qy, qz }, Sc = new double[] { sx, sy, sz }, Elo = elo, NearCell = nc, IsWalkable = isWalkStruct };
                if (isWalkStruct) floorProps.Add(rec); else decorProps.Add(rec);
            }
        }

        mechSummary.SecretDoors = nSecret;
        if (spec.WikiLockDCs != null) foreach (int wdc in spec.WikiLockDCs) if (wdc >= 10) lockDcSet.Add(wdc);
        mechSummary.LockDCs = lockDcSet.OrderBy(v => v).ToList();
        mechSummary.TrapTypes = trapTypeSet.OrderBy(v => v).ToList();

        // Deduplicate lights
        pointLights.Sort((a, b) => (b.Range * b.Gain).CompareTo(a.Range * a.Gain));
        var dedupLights = new List<DungeonLightPt>();
        foreach (var lp in pointLights) {
            bool dup = false;
            foreach (var exL in dedupLights) {
                double dx = lp.X - exL.X, dy = lp.Y - exL.Y, dz = lp.Z - exL.Z;
                if (dx*dx + dy*dy + dz*dz < 0.85*0.85) { dup = true; break; }
            }
            if (!dup) dedupLights.Add(lp);
        }

        // ---- Check for Auto Multi-Pocket Clustering (disconnected components separated by >55m empty void!) ----
        var compList = new List<Tuple<HashSet<int>, double[]>>(); // (cellIds, [x0,x1,y0,y1,z0,z1])
        var visC2 = new HashSet<int>();
        foreach (int cid in rawCells.Keys) {
            if (!visC2.Add(cid)) continue;
            var set = new HashSet<int>(); var q = new Queue<int>(); q.Enqueue(cid);
            double cx0=1e9, cx1=-1e9, cy0=1e9, cy1=-1e9, cz0=1e9, cz1=-1e9;
            while (q.Count > 0) {
                int u = q.Dequeue(); set.Add(u);
                var bb = cellBBox[u];
                if (bb[0]<cx0) cx0=bb[0]; if (bb[1]>cx1) cx1=bb[1];
                if (bb[2]<cy0) cy0=bb[2]; if (bb[3]>cy1) cy1=bb[3];
                if (bb[4]<cz0) cz0=bb[4]; if (bb[5]>cz1) cz1=bb[5];
                foreach (int nb in rawCells[u].Nbrs) if (rawCells.ContainsKey(nb) && visC2.Add(nb)) q.Enqueue(nb);
            }
            compList.Add(Tuple.Create(set, new double[] { cx0, cx1, cy0, cy1, cz0, cz1 }));
        }
        // Merge nearby components whose XY boxes are within 32m so tightly adjacent chambers stay in one cluster!
        bool mergedAny = true;
        while (mergedAny && compList.Count > 1) {
            mergedAny = false;
            for (int a = 0; a < compList.Count && !mergedAny; a++) {
                for (int b = a + 1; b < compList.Count; b++) {
                    double[] ba = compList[a].Item2, bb = compList[b].Item2;
                    double dx = Math.Max(0, Math.Max(ba[0] - bb[1], bb[0] - ba[1]));
                    double dy = Math.Max(0, Math.Max(ba[2] - bb[3], bb[2] - ba[3]));
                    if (Math.Sqrt(dx*dx + dy*dy) <= 34.0) {
                        var ns = new HashSet<int>(compList[a].Item1);
                        ns.UnionWith(compList[b].Item1);
                        double[] nb = new double[] { Math.Min(ba[0],bb[0]), Math.Max(ba[1],bb[1]), Math.Min(ba[2],bb[2]), Math.Max(ba[3],bb[3]), Math.Min(ba[4],bb[4]), Math.Max(ba[5],bb[5]) };
                        compList[a] = Tuple.Create(ns, nb);
                        compList.RemoveAt(b);
                        mergedAny = true; break;
                    }
                }
            }
        }
        compList.Sort((a, b) => b.Item1.Count.CompareTo(a.Item1.Count));
        double maxGap = 0;
        for (int a = 0; a < compList.Count; a++) {
            double bestD = 1e9;
            for (int b = 0; b < compList.Count; b++) {
                if (a == b) continue;
                double[] ba = compList[a].Item2, bb = compList[b].Item2;
                double dx = Math.Max(0, Math.Max(ba[0] - bb[1], bb[0] - ba[1]));
                double dy = Math.Max(0, Math.Max(ba[2] - bb[3], bb[2] - ba[3]));
                double d = Math.Sqrt(dx*dx + dy*dy);
                if (d < bestD) bestD = d;
            }
            if (bestD < 1e8 && bestD > maxGap) maxGap = bestD;
        }
        // Filter out non-visual / proxy pockets (e.g. invisible trigger-cell boxes in Snowfall & Sunlight!) before deciding Multi-Pocket layout!
        compList = compList.Where(cp => {
            int visCells = 0;
            foreach (int cid in cp.Item1) {
                var m01 = LoadEnv01(rawCells[cid].EnvDid);
                if (m01 != null && (m01.VisualSubs.Count > 0 || m01.Tris.Length >= 6)) visCells++;
            }
            return visCells >= 2;
        }).ToList();
        if (compList.Count == 0) {
            compList.Add(Tuple.Create(new HashSet<int>(rawCells.Keys), new double[] { minX, maxX, minY, maxY, minZ, maxZ }));
        }
        bool useMultiPocket = (!spec.IsHubMode && compList.Count >= 2 && compList.Count <= 12 && maxGap >= 55.0);

        // Compute TRUE 2D-Occluding Vertical Overlap Ratio (distinguishes genuine multi-story dungeons from slopes/stairs/high ceilings!):
        // Two cells in the same 8m x 8m XY footprint only count as vertically stacked if |dz| >= 8.0m AND BFS graph distance >= 3 hops.
        Func<bool> evaluateTrueMultiFloor = () => {
            if (useMultiPocket || spec.IsHubMode || rawCells.Count < 20) return false;
            var xyBins = new Dictionary<long, List<RawEnvCellRec>>();
            foreach (var rc in rawCells.Values) {
                long bk = ((long)((int)Math.Floor(rc.Tr[0] / 8.0)) << 32) ^ (uint)((int)Math.Floor(rc.Tr[1] / 8.0));
                List<RawEnvCellRec> lst;
                if (!xyBins.TryGetValue(bk, out lst)) { lst = new List<RawEnvCellRec>(); xyBins[bk] = lst; }
                lst.Add(rc);
            }
            int stackedBins = 0;
            foreach (var lst in xyBins.Values) {
                if (lst.Count < 2) continue;
                bool binStacked = false;
                for (int ai = 0; ai < lst.Count && !binStacked; ai++) {
                    var ca = lst[ai];
                    for (int bi = ai + 1; bi < lst.Count; bi++) {
                        var cb = lst[bi];
                        if (Math.Abs(ca.FloorZ - cb.FloorZ) < 8.0) continue;
                        // Check if cb is within 2 graph hops of ca (adjacent stairs/ramps don't count as separate stacked stories!)
                        bool near2 = false;
                        DungeonCellOut coa;
                        if (cellOutById.TryGetValue(ca.Id, out coa) && coa.Nbrs != null) {
                            foreach (int n1 in coa.Nbrs) {
                                if (n1 == cb.Id) { near2 = true; break; }
                                DungeonCellOut con1;
                                if (cellOutById.TryGetValue(n1, out con1) && con1.Nbrs != null && con1.Nbrs.Contains(cb.Id)) { near2 = true; break; }
                            }
                        }
                        if (!near2) { binStacked = true; break; }
                    }
                }
                if (binStacked) stackedBins++;
            }
            double ovRatio = (xyBins.Count > 0) ? ((double)stackedBins / xyBins.Count) : 0.0;
            return (stackedBins >= 10 && ovRatio >= 0.20);
        };
        double zSpan = maxZ - minZ;
        bool useMultiFloor = evaluateTrueMultiFloor();

        Directory.CreateDirectory(spec.OutPngDir);
        var result = new InteriorBakeResult {
            Key = spec.Key, Label = spec.Label, Slug = spec.Slug, ParentHub = spec.ParentHub, AreaName = spec.AreaName,
            Region = reg, Level = spec.Level, OutBasePngPath = spec.OutBasePngPath, IsHubMode = spec.IsHubMode,
            ZMin = Math.Round(minZ, 1), ZMax = Math.Round(maxZ, 1),
            StaticDoors = nDoors, SecretDoors = nSecret, Ladders = nLadders, WaterVolumes = nWater,
            ScriptLinks = nLinks, Traps = nTraps, Shrines = nShrines, ChestHints = nChestHints,
            IsMultiPocket = useMultiPocket, IsMultiFloor = useMultiFloor
        };

        // Coordinate mapping delegates (differ for Multi-Pocket vs Single Canvas!)
        Func<int, double, double, Tuple<double, double>> worldToSvg = null;
        double svgScale = 1.0, pxPerMMain = 6.0;
        int canvasW = 1600, canvasH = 1200, svgW = 1000, svgH = 750;
        double wMinX = minX, wMaxX = maxX, wMinY = minY, wMaxY = maxY;
        byte[] hubReachMask = null; float[] hubFloorZ = null;

        if (useMultiPocket) {
            // Pre-check each pocket at half resolution and drop empty/proxy pockets (pCov < 1.5%) like invisible staging rooms!
            var keptPockets = new List<Tuple<HashSet<int>, double[]>>();
            foreach (var cp in compList) {
                double[] bb = cp.Item2;
                double pPad = Math.Max(4.0, Math.Min(10.0, Math.Max(bb[1]-bb[0], bb[3]-bb[2]) * 0.08));
                double rx0 = bb[0]-pPad, rx1 = bb[1]+pPad, ry0 = bb[2]-pPad, ry1 = bb[3]+pPad;
                double testPpm = 220.0 / Math.Max(12.0, Math.Max(rx1-rx0, ry1-ry0));
                int tw = Math.Max(80, Math.Min(240, (int)Math.Round((rx1-rx0)*testPpm)));
                int th = Math.Max(80, Math.Min(240, (int)Math.Round((ry1-ry0)*testPpm)));
                double tCov, tLum; byte[] rmD; float[] fzD;
                using (var tb = RenderInteriorCanvasSlice(rawCells, cp.Item1, floorProps, decorProps, waterVols, dedupLights,
                        dAmbR, dAmbG, dAmbB, dFogR, dFogG, dFogB, rx0, rx1, ry0, ry1, tw, th, testPpm,
                        -1e9, 1e9, out tCov, out tLum, out rmD, out fzD)) {
                    if (tCov >= 1.8) keptPockets.Add(cp);
                }
            }
            if (keptPockets.Count >= 2) {
                compList = keptPockets;
            } else if (keptPockets.Count == 1) {
                // Only 1 real visible pocket! Restrict cells & bounds to it and fall through to clean full-frame single canvas!
                useMultiPocket = false;
                result.IsMultiPocket = false;
                var keepSet = keptPockets[0].Item1;
                foreach (int cid in rawCells.Keys.ToList()) if (!keepSet.Contains(cid)) { rawCells.Remove(cid); cellOutById.Remove(cid); }
                double[] bb = keptPockets[0].Item2;
                minX = bb[0]; maxX = bb[1]; minY = bb[2]; maxY = bb[3]; minZ = bb[4]; maxZ = bb[5];
                zSpan = maxZ - minZ;
                useMultiFloor = evaluateTrueMultiFloor();
                result.IsMultiFloor = useMultiFloor;
            }
        }

        if (useMultiPocket) {
            // AUTO MULTI-POCKET COMPOSITE: Pack each disconnected chamber cluster into a crisp labeled grid!
            int nP = compList.Count;
            int gCols = (nP <= 2) ? nP : ((nP <= 4) ? 2 : ((nP <= 9) ? 3 : 4));
            int gRows = (int)Math.Ceiling((double)nP / gCols);
            int padOuter = 16, gap = 14, hdrH = 30;
            canvasW = Math.Min(spec.MaxSidePx, Math.Max(1400, gCols * 620 + padOuter * 2));
            int cellPW = (canvasW - padOuter * 2 - gap * (gCols - 1)) / gCols;
            int cellPH = Math.Max(380, Math.Min(640, (int)Math.Round(cellPW * 0.82)));
            canvasH = padOuter * 2 + gRows * cellPH + gap * (gRows - 1);
            if (canvasH > spec.MaxSidePx) {
                double sc = (double)spec.MaxSidePx / canvasH;
                cellPH = (int)Math.Floor(cellPH * sc);
                canvasH = padOuter * 2 + gRows * cellPH + gap * (gRows - 1);
            }
            svgScale = 1000.0 / canvasW;
            svgW = 1000; svgH = (int)Math.Round(canvasH * svgScale);

            var cellToPocketIdx = new Dictionary<int, int>();
            var pocketTransforms = new double[nP][]; // [dstX, dstY, pW, pH, rx0, rx1, ry0, ry1, pPxPerM]
            double covSum = 0, lumSum = 0;

            using (var compBmp = new Bitmap(canvasW, canvasH, PixelFormat.Format32bppArgb))
            using (var gComp = Graphics.FromImage(compBmp)) {
                gComp.Clear(Color.FromArgb(255, 10, 14, 22));
                gComp.SmoothingMode = SmoothingMode.AntiAlias;
                gComp.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
                var borderCols = new Color[] {
                    Color.FromArgb(255, 56, 189, 248), Color.FromArgb(255, 192, 132, 252), Color.FromArgb(255, 245, 158, 11),
                    Color.FromArgb(255, 52, 211, 153), Color.FromArgb(255, 244, 63, 94), Color.FromArgb(255, 129, 140, 248)
                };
                using (var fnt = new Font("Segoe UI", 12f, FontStyle.Bold))
                using (var brTxt = new SolidBrush(Color.FromArgb(245, 241, 245, 249))) {
                    for (int pi = 0; pi < nP; pi++) {
                        int gc = pi % gCols, gr = pi / gCols;
                        int dstX = padOuter + gc * (cellPW + gap);
                        int dstY = padOuter + gr * (cellPH + gap);
                        var cset = compList[pi].Item1;
                        double[] bb = compList[pi].Item2;
                        foreach (int cid in cset) cellToPocketIdx[cid] = pi;
                        double pPad = Math.Max(4.0, Math.Min(10.0, Math.Max(bb[1]-bb[0], bb[3]-bb[2]) * 0.08));
                        double rx0 = bb[0]-pPad, rx1 = bb[1]+pPad, ry0 = bb[2]-pPad, ry1 = bb[3]+pPad;
                        int innerH = cellPH - hdrH;
                        double pPxPerM = Math.Min((cellPW - 8.0) / Math.Max(12.0, rx1 - rx0), (innerH - 8.0) / Math.Max(12.0, ry1 - ry0));
                        // Center world box inside panel
                        double cxW = (rx0 + rx1) * 0.5, cyW = (ry0 + ry1) * 0.5;
                        double rMinX = cxW - (cellPW * 0.5) / pPxPerM, rMaxX = cxW + (cellPW * 0.5) / pPxPerM;
                        double rMinY = cyW - (innerH * 0.5) / pPxPerM, rMaxY = cyW + (innerH * 0.5) / pPxPerM;
                        pocketTransforms[pi] = new double[] { dstX, dstY + hdrH, cellPW, innerH, rMinX, rMaxX, rMinY, rMaxY, pPxPerM };

                        double pCov, pLum; byte[] rmDummy; float[] fzDummy;
                        using (var pBmp = RenderInteriorCanvasSlice(rawCells, cset, floorProps, decorProps, waterVols, dedupLights,
                                dAmbR, dAmbG, dAmbB, dFogR, dFogG, dFogB, rMinX, rMaxX, rMinY, rMaxY, cellPW, innerH, pPxPerM,
                                -1e9, 1e9, out pCov, out pLum, out rmDummy, out fzDummy)) {
                            covSum += pCov; lumSum += pLum;
                            gComp.DrawImageUnscaled(pBmp, dstX, dstY + hdrH);
                        }
                        Color ac = borderCols[pi % borderCols.Length];
                        using (var brHdr = new SolidBrush(Color.FromArgb(245, 18, 25, 39)))
                            gComp.FillRectangle(brHdr, dstX, dstY, cellPW, hdrH);
                        using (var penB = new Pen(ac, 2f))
                            gComp.DrawRectangle(penB, dstX, dstY, cellPW, cellPH);
                        string pLabel = (pi == 0) ? "Main Wing (Chamber 1)" : ("Pocket Chamber " + (pi + 1));
                        gComp.DrawString(pLabel, fnt, brTxt, dstX + 10, dstY + 5);
                        // Assign virtual Z band per pocket so Floor Pills filter chambers cleanly!
                        double vz = (pi + 1) * 10.0;
                        foreach (int cid in cset) cellOutById[cid].Z = vz;
                        result.Floors.Add(new FloorSliceOut { Id = "pocket_" + (pi + 1), Label = pLabel, ZMin = vz - 4.0, ZMax = vz + 4.0 });
                    }
                }
                compBmp.Save(spec.OutBasePngPath, ImageFormat.Png);
            }
            result.CoveragePct = Math.Round(covSum / Math.Max(1, nP), 1);
            result.MeanLuma = Math.Round(lumSum / Math.Max(1, nP), 1);
            result.ZMin = 10.0; result.ZMax = nP * 10.0;
            worldToSvg = (cid, wx, wy) => {
                int pi = cellToPocketIdx.ContainsKey(cid) ? cellToPocketIdx[cid] : 0;
                var pt = pocketTransforms[pi];
                double px = pt[0] + (wx - pt[4]) * pt[8];
                double py = pt[1] + (pt[7] - wy) * pt[8];
                return Tuple.Create(Math.Round(px * svgScale, 1), Math.Round(py * svgScale, 1));
            };
            // Synthesize clean teleport links from Main Wing to each Pocket Chamber!
            int hubCid = compList[0].Item1.First();
            string[] tpCols = { "#c084fc", "#f59e0b", "#34d399", "#f43f5e", "#818cf8", "#38bdf8" };
            for (int pi = 1; pi < nP; pi++) {
                int targetCid = compList[pi].Item1.First();
                var aUV = worldToSvg(hubCid, rawCells[hubCid].Tr[0], rawCells[hubCid].Tr[1]);
                var bUV = worldToSvg(targetCid, rawCells[targetCid].Tr[0], rawCells[targetCid].Tr[1]);
                if (!cellOutById[hubCid].Nbrs.Contains(targetCid)) cellOutById[hubCid].Nbrs.Add(targetCid);
                if (!cellOutById[targetCid].Nbrs.Contains(hubCid)) cellOutById[targetCid].Nbrs.Add(hubCid);
                result.TeleportLinks.Add(new TeleportLinkOut {
                    Id = "tp_pocket_" + pi, FromCell = hubCid, ToCell = targetCid,
                    FromU = aUV.Item1, FromV = aUV.Item2, ToU = bUV.Item1, ToV = bUV.Item2,
                    Label = "Portal ⇄ Pocket Chamber " + (pi + 1), ShortTag = "⇄ C" + (pi + 1),
                    Color = tpCols[(pi - 1) % tpCols.Length], Kind = "portal", CostSec = 2.0, CurveOffset = 18.0
                });
            }
        } else {
            // SINGLE CANVAS (with optional Multi-Floor Per-Floor Z-Slices!)
            double spanX = Math.Max(20.0, maxX - minX), spanY = Math.Max(20.0, maxY - minY);
            double padM = Math.Max(5.0, Math.Min(14.0, Math.Max(spanX, spanY) * 0.05));
            wMinX = minX - padM; wMaxX = maxX + padM; wMinY = minY - padM; wMaxY = maxY + padM;
            double worldW = wMaxX - wMinX, worldH = wMaxY - wMinY;
            double targetPpm = (spec.TargetPxPerM > 0.5) ? spec.TargetPxPerM : 5.0; // 0.20 m/px!
            double desiredSide = Math.Max(1400.0, Math.Max(worldW, worldH) * targetPpm);
            double maxSide = Math.Min((double)spec.MaxSidePx, desiredSide);
            pxPerMMain = maxSide / Math.Max(worldW, worldH);
            if ((worldW * pxPerMMain) * (worldH * pxPerMMain) > 9500000.0) {
                pxPerMMain = Math.Sqrt(9500000.0 / (worldW * worldH));
            }
            canvasW = Math.Max(900, Math.Min(spec.MaxSidePx, (int)Math.Round(worldW * pxPerMMain)));
            canvasH = Math.Max(700, Math.Min(spec.MaxSidePx, (int)Math.Round(worldH * pxPerMMain)));
            svgScale = 1000.0 / canvasW;
            svgW = 1000; svgH = Math.Max(400, (int)Math.Round(canvasH * svgScale));

            double cov, lum;
            using (var baseBmp = RenderInteriorCanvasSlice(rawCells, null, floorProps, decorProps, waterVols, dedupLights,
                    dAmbR, dAmbG, dAmbB, dFogR, dFogG, dFogB, wMinX, wMaxX, wMinY, wMaxY, canvasW, canvasH, pxPerMMain,
                    -1e9, 1e9, out cov, out lum, out hubReachMask, out hubFloorZ)) {
                baseBmp.Save(spec.OutBasePngPath, ImageFormat.Png);
            }
            result.CoveragePct = cov; result.MeanLuma = lum;
            worldToSvg = (cid, wx, wy) => Tuple.Create(Math.Round((wx - wMinX) * pxPerMMain * svgScale, 1), Math.Round((wMaxY - wy) * pxPerMMain * svgScale, 1));

            // Multi-Floor Z-Slicer: ONLY runs for true 2D-occluding multi-story dungeons; cap slice resolution at 1600px and skip thin (<8% cells) bands!
            if (useMultiFloor) {
                var fZs = rawCells.Values.Select(c => c.FloorZ).OrderBy(z => z).ToList();
                double zLoP = fZs[Math.Min(fZs.Count - 1, fZs.Count / 30)];
                double zHiP = fZs[Math.Max(0, (fZs.Count * 29) / 30)];
                double effSpan = Math.Max(8.0, zHiP - zLoP);
                int nFloors = (effSpan >= 85.0) ? 5 : ((effSpan >= 45.0) ? 4 : ((effSpan >= 20.0) ? 3 : 2));
                double stepZ = effSpan / nFloors;
                double sliceScale = Math.Min(1.0, 1600.0 / Math.Max(1, Math.Max(canvasW, canvasH)));
                int slW = Math.Max(256, (int)Math.Round(canvasW * sliceScale));
                int slH = Math.Max(256, (int)Math.Round(canvasH * sliceScale));
                double slPpm = pxPerMMain * sliceScale;
                int keptFloorNum = 0;
                for (int fi = 0; fi < nFloors; fi++) {
                    int bandIdx = nFloors - 1 - fi;
                    double bz0 = Math.Round(zLoP + bandIdx * stepZ, 1);
                    double bz1 = Math.Round(zLoP + (bandIdx + 1) * stepZ, 1);
                    int bandCells = 0;
                    foreach (var rc in rawCells.Values) if (rc.FloorZ >= bz0 - 1.5 && rc.FloorZ <= bz1 + 1.5) bandCells++;
                    if (bandCells < Math.Max(3, (int)Math.Ceiling(rawCells.Count * 0.08))) continue;
                    double fCov, fLum; byte[] rmD; float[] fzD;
                    using (var fBmp = RenderInteriorCanvasSlice(rawCells, null, floorProps, decorProps, waterVols, dedupLights,
                            dAmbR, dAmbG, dAmbB, dFogR, dFogG, dFogB, wMinX, wMaxX, wMinY, wMaxY, slW, slH, slPpm,
                            bz0 - 1.5, bz1 + 1.5, out fCov, out fLum, out rmD, out fzD)) {
                        if (fCov < 1.5) continue;
                        keptFloorNum++;
                        string fId = "f" + keptFloorNum;
                        string fLabel = string.Format("Level {0} ({1:F0}m – {2:F0}m)", keptFloorNum, bz0, bz1);
                        string fPng = Path.Combine(spec.OutPngDir, spec.Slug + "_" + fId + ".png");
                        fBmp.Save(fPng, ImageFormat.Png);
                        result.Floors.Add(new FloorSliceOut {
                            Id = fId, Label = fLabel, ImagePngPath = fPng,
                            ImageRelWebp = "Images/Quest_Maps/" + spec.Slug + "_" + fId + ".webp",
                            ZMin = Math.Round(bz0 - 2.0, 1), ZMax = Math.Round(bz1 + 2.0, 1)
                        });
                    }
                }
            }
            if (result.Floors.Count <= 1) {
                result.Floors.Clear();
                result.IsMultiFloor = false;
                result.Floors.Add(new FloorSliceOut { Id = "main", Label = "Main Floor", ZMin = Math.Round(minZ - 5, 1), ZMax = Math.Round(maxZ + 5, 1) });
            }
        }

        // If single-canvas dungeon still has nearby disconnected cell sub-components (e.g. jump ledges, vertical drops, doorway gaps <= 28m),
        // bridge the closest pair (cellA, cellB) across components so valid rooms and objectives are never stranded!
        if (!useMultiPocket && !spec.IsHubMode && rawCells.Count > 1) {
            for (int brPass = 0; brPass < 8; brPass++) {
                var compsBr = new List<HashSet<int>>();
                var visBr = new HashSet<int>();
                foreach (int cid in rawCells.Keys) {
                    if (!visBr.Add(cid)) continue;
                    var hs = new HashSet<int>(); var qb = new Queue<int>(); qb.Enqueue(cid);
                    while (qb.Count > 0) {
                        int u = qb.Dequeue(); hs.Add(u);
                        foreach (int nb in cellOutById[u].Nbrs) if (rawCells.ContainsKey(nb) && visBr.Add(nb)) qb.Enqueue(nb);
                    }
                    compsBr.Add(hs);
                }
                if (compsBr.Count <= 1) break;
                compsBr.Sort((a, b) => b.Count.CompareTo(a.Count));
                var mainSet = compsBr[0];
                int bestA = -1, bestB = -1; double bestD2 = 28.0 * 28.0;
                for (int ci = 1; ci < compsBr.Count; ci++) {
                    foreach (int u in compsBr[ci]) {
                        var ru = rawCells[u];
                        foreach (int v in mainSet) {
                            var rv = rawCells[v];
                            double dx = ru.Tr[0] - rv.Tr[0], dy = ru.Tr[1] - rv.Tr[1], dz = ru.Tr[2] - rv.Tr[2];
                            double d2 = dx*dx + dy*dy + dz*dz;
                            if (d2 < bestD2) { bestD2 = d2; bestA = u; bestB = v; }
                        }
                    }
                }
                if (bestA >= 0 && bestB >= 0) {
                    if (!cellOutById[bestA].Nbrs.Contains(bestB)) cellOutById[bestA].Nbrs.Add(bestB);
                    if (!cellOutById[bestB].Nbrs.Contains(bestA)) cellOutById[bestB].Nbrs.Add(bestA);
                } else break;
            }
        }

        result.Width = svgW; result.Height = svgH; result.PixelW = canvasW; result.PixelH = canvasH;
        result.Scale = Math.Round(pxPerMMain * svgScale, 3);
        result.Mechanics = mechSummary;

        // Project Cells + Official Pins + Detected Nodes into SVG (u,v)!
        var sortedCells = cellOutById.Values.OrderBy(c => c.Id).ToList();
        foreach (var c in sortedCells) {
            var uv = worldToSvg(c.Id, c.X, c.Y);
            c.U = uv.Item1; c.V = uv.Item2;
            c.X = Math.Round(c.X, 1); c.Y = Math.Round(c.Y, 1); c.Z = Math.Round(c.Z, 1);
        }
        result.Cells = sortedCells;

        var keptDetected = new List<DungeonNodeOut>();
        foreach (var dn in detectedNodes) {
            if (!cellOutById.ContainsKey(dn.CellId)) continue;
            var uv = worldToSvg(dn.CellId, dn.X, dn.Y);
            if (uv.Item1 < -12 || uv.Item1 > svgW + 12 || uv.Item2 < -12 || uv.Item2 > svgH + 12) continue;
            dn.U = Math.Round(Math.Max(4.0, Math.Min(svgW - 4.0, uv.Item1)), 1);
            dn.V = Math.Round(Math.Max(4.0, Math.Min(svgH - 4.0, uv.Item2)), 1);
            dn.Z = Math.Round(useMultiPocket ? cellOutById[dn.CellId].Z : dn.Z, 1);
            keptDetected.Add(dn);
        }
        detectedNodes = keptDetected;

        // Step A: Pin exact 3D Spawn Pad from 0x01 Transform-Only Marker matching 0x79 Teleport_Destination!
        int entranceCell = -1;
        double spawnX = 0, spawnY = 0, spawnZ = 0;
        string wantTp = !string.IsNullOrEmpty(spec.SpawnTelepad) ? spec.SpawnTelepad.Trim() : ((spec.Progression != null) ? (spec.Progression.TeleportDest ?? "").Trim() : "");
        Tuple<string, double, double, double, int> matchedSpawn = null;
        if (!spec.IsHubMode && telepadMarkers.Count > 0) {
            if (!string.IsNullOrEmpty(wantTp)) {
                matchedSpawn = telepadMarkers.FirstOrDefault(m => string.Equals(m.Item1, wantTp, StringComparison.OrdinalIgnoreCase));
                if (matchedSpawn == null) matchedSpawn = telepadMarkers.FirstOrDefault(m => m.Item1.IndexOf(wantTp, StringComparison.OrdinalIgnoreCase) >= 0 || wantTp.IndexOf(m.Item1, StringComparison.OrdinalIgnoreCase) >= 0);
            }
            if (matchedSpawn == null) {
                matchedSpawn = telepadMarkers.FirstOrDefault(m => m.Item1.IndexOf("entrance", StringComparison.OrdinalIgnoreCase) >= 0 || m.Item1.IndexOf("start", StringComparison.OrdinalIgnoreCase) >= 0);
            }
            if (matchedSpawn == null && telepadMarkers.Count == 1) matchedSpawn = telepadMarkers[0];
            if (matchedSpawn != null && cellOutById.ContainsKey(matchedSpawn.Item5)) {
                entranceCell = matchedSpawn.Item5;
                spawnX = matchedSpawn.Item2; spawnY = matchedSpawn.Item3; spawnZ = matchedSpawn.Item4;
                result.SpawnVerified = true;
                result.SpawnLabel = matchedSpawn.Item1;
            }
        }

        // Step B: Classify 0x0E World Pins using IconDid, Hub-Exit detection, & 0x79 CompletionCondition / Wiki matching!
        var prog = spec.Progression;
        var progConds = (prog != null && prog.Conditions != null) ? prog.Conditions : new List<QuestCompletionConditionInfo>();
        int pinIdx = 0; var seenPin = new HashSet<string>();
        var seenCrestCell = new HashSet<string>();
        foreach (var pin in areaPins) {
            string pl = CleanPinLabel(pin.LabelText);
            if (string.IsNullOrEmpty(pl)) continue;
            double pShift = 0.0;
            int pKey = ((int)pin.Lx << 8) | (int)pin.Ly;
            if (blkShiftByLxLy.Count > 0 && !blkShiftByLxLy.TryGetValue(pKey, out pShift)) {
                if (pKey != 0) continue;
            }
            double pxW = pin.X + pShift;
            double pyW = pin.Y;
            if (pxW < minX - 25 || pxW > maxX + 25 || pyW < minY - 25 || pyW > maxY + 25) continue;
            string pk = pl.ToLowerInvariant() + "|" + ((int)Math.Round(pxW / 6.0)) + "|" + ((int)Math.Round(pyW / 6.0));
            if (!seenPin.Add(pk)) continue;
            int nc = nearestCell(pxW, pyW, pin.Z);
            if (nc < 0 || !cellOutById.ContainsKey(nc)) continue;
            var uv = worldToSvg(nc, pxW, pyW);
            if (uv.Item1 < -12 || uv.Item1 > svgW + 12 || uv.Item2 < -12 || uv.Item2 > svgH + 12) continue;
            double clampU = Math.Round(Math.Max(4.0, Math.Min(svgW - 4.0, uv.Item1)), 1);
            double clampV = Math.Round(Math.Max(4.0, Math.Min(svgH - 4.0, uv.Item2)), 1);
            if (spec.IsHubMode) {
                result.HubPins.Add(new OutdoorPinOut { Name = pl, NoteType = pin.NoteType, Mx = Math.Round(pxW,1), My = Math.Round(pyW,1), Mz = Math.Round(pin.Z,1), U = clampU, V = clampV, DispU = clampU, DispV = clampV });
                continue;
            }

            string plLo = pl.ToLowerInvariant();
            string nType = "landmark";
            string dKind = "";
            string nNote = "Dungeon Map Marker";
            int matchedOrder = 0;
            QuestCompletionConditionInfo matchedCond = null;

            // 1. Hub / Wilderness Exit Doors (e.g. 'Korthos Island' in Necromancer's Doom!) — NEVER a quest completion objective!
            if (IsKnownHubOrExitLabel(pl, spec.ParentHub) || plLo.Contains("portal out") || plLo.Contains("way out")) {
                nType = "exit_door";
                nNote = "Exit Door to " + pl;
                if (entranceCell < 0) entranceCell = nc;
            } else if (plLo.Contains("entrance") || plLo == "exit") {
                nType = "entrance";
                nNote = "Quest Entrance";
                if (entranceCell < 0) { entranceCell = nc; spawnX = pxW; spawnY = pyW; spawnZ = pin.Z; }
            } else if (plLo.Contains("shrine")) {
                nType = "shrine"; nNote = "Shrine";
            } else if (plLo.Contains("chest")) {
                nType = "chest"; nNote = "Treasure Chest";
            } else if (plLo.Contains("socket")) {
                if (!seenCrestCell.Add("sock:" + nc)) continue;
                nType = "crest_socket"; nNote = "Crest Socket";
            } else if (pin.IconDid == 0x41003407u || plLo.Contains("crest of ") || plLo.EndsWith(" crest")) {
                if (!seenCrestCell.Add("crest:" + nc)) continue;
                nType = "crest"; nNote = "Dungeon Crest Pickup";
            } else if (Regex.IsMatch(plLo, @"\bkey\b") && !plLo.Contains("monkey")) {
                nType = "key"; nNote = "Dungeon Key Pickup";
            } else if (plLo.Contains("lever") || plLo.Contains("valve") || plLo.Contains("switch")) {
                nType = "lever"; nNote = "Interactive Lever / Valve";
            } else if (plLo.Contains("secret")) {
                nType = "door"; dKind = "secret"; nNote = "Secret Door";
            } else if (plLo.Contains("optional") || plLo.Contains("rare") || plLo.Contains("bonus")) {
                nType = "optional"; nNote = "Optional Objective";
            } else {
                // Match named NPC / Boss / Location pin against 0x79 CompletionConditions & WikiObjectives!
                string[] toks = Regex.Split(plLo, @"[^a-z0-9]+").Where(t => t.Length >= 4 && t != "the" && t != "master" && t != "lord" && t != "captain" && t != "chamber" && t != "room" && t != "hall").ToArray();
                foreach (var cc in progConds) {
                    string hay = ((cc.SourceKeyword ?? "") + " " + (cc.ProgressOverride ?? "") + " " + (cc.Label ?? "")).ToLowerInvariant();
                    if (toks.Any(tk => hay.Contains(tk))) {
                        matchedCond = cc; matchedOrder = cc.Index; break;
                    }
                }
                if (matchedCond == null && spec.WikiObjectives != null) {
                    for (int wi = 0; wi < spec.WikiObjectives.Length; wi++) {
                        string wlo = (spec.WikiObjectives[wi] ?? "").ToLowerInvariant();
                        if (toks.Any(tk => wlo.Contains(tk))) { matchedOrder = wi + 1; break; }
                    }
                }
                if (matchedOrder > 0) {
                    nType = "objective";
                    nNote = (matchedCond != null && !string.IsNullOrEmpty(matchedCond.Label)) ? ("Objective #" + matchedOrder + ": " + matchedCond.Label) : ("Quest Objective #" + matchedOrder);
                } else {
                    nType = "landmark";
                    nNote = "Dungeon Landmark / NPC";
                }
            }

            if (++pinIdx > 32) continue;
            string pNodeId = "pin_" + pinIdx;
            if (matchedCond != null && string.IsNullOrEmpty(matchedCond.NodeId)) matchedCond.NodeId = pNodeId;
            var pNode = new DungeonNodeOut {
                Id = pNodeId, Type = nType, Label = pl, Note = nNote, Order = matchedOrder,
                DoorKind = dKind, CellId = nc, X = Math.Round(pxW,1), Y = Math.Round(pyW,1),
                Z = useMultiPocket ? cellOutById[nc].Z : Math.Round(pin.Z,1), U = clampU, V = clampV
            };
            if (nType == "door" && dKind == "secret") {
                var sEd = FindPortalEdgesForDoor(pxW, pyW, pin.Z, rawCells, cellBBox);
                if (sEd.Count > 0) { pNode.EdgeBlock = sEd[0]; pNode.EdgeBlocks = sEd; }
                pNode.CanSearch = true; pNode.SearchDC = (spec.WikiSearchDC > 0) ? spec.WikiSearchDC : Math.Max(10, 10 + spec.Level);
            }
            detectedNodes.Add(pNode);
        }

        if (!spec.IsHubMode) {
            if (entranceCell < 0) entranceCell = sortedCells[0].Id;

            // Wire any 0x01 shared_logic_levermaster.entity to its nearest portal-edged door within 28m ONLY if the lever is reachable from entranceCell without crossing that door!
            foreach (var lvm in leverMasterNodes) {
                if (!cellOutById.ContainsKey(lvm.CellId)) continue;
                var candDoors = new List<Tuple<double, DungeonNodeOut>>();
                foreach (var dn in detectedNodes) {
                    if (dn.Type != "door" || dn.DoorKind == "secret" || dn.EdgeBlock == null) continue;
                    double d2 = (dn.X - lvm.X)*(dn.X - lvm.X) + (dn.Y - lvm.Y)*(dn.Y - lvm.Y) + (dn.Z - lvm.Z)*(dn.Z - lvm.Z)*2.0;
                    if (d2 < 28.0 * 28.0) candDoors.Add(Tuple.Create(d2, dn));
                }
                candDoors.Sort((a, b) => a.Item1.CompareTo(b.Item1));
                foreach (var cd in candDoors) {
                    var bestDoor = cd.Item2;
                    // Verify lvm.CellId is reachable from entranceCell when bestDoor's portal edges are blocked!
                    var blockedSet = new HashSet<long>();
                    if (bestDoor.EdgeBlocks != null && bestDoor.EdgeBlocks.Count > 0) {
                        foreach (var eb in bestDoor.EdgeBlocks) {
                            blockedSet.Add(((long)eb[0] << 32) | (uint)eb[1]);
                            blockedSet.Add(((long)eb[1] << 32) | (uint)eb[0]);
                        }
                    } else if (bestDoor.EdgeBlock != null) {
                        blockedSet.Add(((long)bestDoor.EdgeBlock[0] << 32) | (uint)bestDoor.EdgeBlock[1]);
                        blockedSet.Add(((long)bestDoor.EdgeBlock[1] << 32) | (uint)bestDoor.EdgeBlock[0]);
                    }
                    var visL = new HashSet<int>(); var qL = new Queue<int>();
                    visL.Add(entranceCell); qL.Enqueue(entranceCell);
                    bool leverReachable = (entranceCell == lvm.CellId);
                    while (qL.Count > 0 && !leverReachable) {
                        int u = qL.Dequeue();
                        foreach (int nb in cellOutById[u].Nbrs) {
                            if (!cellOutById.ContainsKey(nb) || blockedSet.Contains(((long)u << 32) | (uint)nb)) continue;
                            if (nb == lvm.CellId) { leverReachable = true; break; }
                            if (visL.Add(nb)) qL.Enqueue(nb);
                        }
                    }
                    if (leverReachable) {
                        bestDoor.DoorKind = "lever";
                        bestDoor.Label = "Lever-Gated Door";
                        bestDoor.Note = "Unlocked by nearby Lever Mechanism";
                        if (!bestDoor.Requires.Contains(lvm.Id)) bestDoor.Requires.Add(lvm.Id);
                        if (!lvm.Unlocks.Contains(bestDoor.Id)) lvm.Unlocks.Add(bestDoor.Id);
                        break;
                    }
                }
            }

            // Populate structured completion metadata on result
            result.CompletionArchetype = (prog != null) ? prog.Archetype : (spec.IsWaveArena ? "wave_arena" : "explore_only");
            if (spec.IsWaveArena) result.CompletionArchetype = "wave_arena";
            result.CompletionSequential = (prog != null) && prog.Sequential;
            result.CompletionMustFulfillAll = (prog == null) || prog.MustFulfillAll;
            if (prog != null && prog.Conditions != null) {
                foreach (var cc in prog.Conditions) {
                    // Enrich condition label with matching WikiObjectives title when available
                    if (spec.WikiObjectives != null && cc.Index >= 1 && cc.Index <= spec.WikiObjectives.Length && !string.IsNullOrWhiteSpace(spec.WikiObjectives[cc.Index - 1])) {
                        if (string.IsNullOrEmpty(cc.ProgressOverride)) cc.Label = CleanPinLabel(spec.WikiObjectives[cc.Index - 1]);
                    }
                    result.CompletionConditions.Add(cc);
                }
            }

            // Ensure Start Entrance node exists at exact verified Spawn Telepad!
            bool hasStart = detectedNodes.Any(n => n.Type == "entrance" || n.Type == "start");
            if (!hasStart) {
                var sc = cellOutById[entranceCell];
                double su = sc.U, sv = sc.V, sx = sc.X, sy = sc.Y, sz = sc.Z;
                if (result.SpawnVerified) {
                    var suv = worldToSvg(entranceCell, spawnX, spawnY);
                    su = Math.Round(Math.Max(4.0, Math.Min(svgW - 4.0, suv.Item1)), 1);
                    sv = Math.Round(Math.Max(4.0, Math.Min(svgH - 4.0, suv.Item2)), 1);
                    sx = Math.Round(spawnX, 1); sy = Math.Round(spawnY, 1);
                    if (!useMultiPocket) sz = Math.Round(spawnZ, 1);
                }
                detectedNodes.Insert(0, new DungeonNodeOut {
                    Id = "start", Type = "entrance", Label = "Quest Entrance",
                    Note = result.SpawnVerified ? "Verified Quest Entrance Spawn" : "Quest Entrance",
                    CellId = sc.Id, X = sx, Y = sy, Z = sz, U = su, V = sv
                });
            }

            // Determine honest Final Objective & Confidence Tier (NEVER invent random endpoints for unmodeled explore_only quests!)
            int boundObjCount = detectedNodes.Count(n => n.Type == "objective");
            double entZ = cellOutById[entranceCell].Z;
            bool isArenaLayout = (result.CompletionArchetype == "wave_arena") || spec.IsWaveArena ||
                                 (Math.Max(maxX - minX, maxY - minY) <= 135.0 && progConds.Count == 1);
            if (boundObjCount == 0 && (isArenaLayout || progConds.Count > 0)) {
                int targetCell = entranceCell;
                if (isArenaLayout) {
                    // Use playable-elevation floor cells (exclude high ceiling/spawn chutes >12m above spawn!)
                    var arenaFloor = sortedCells.Where(c => c.Z >= entZ - 26.0 && c.Z <= entZ + 12.0).ToList();
                    if (arenaFloor.Count == 0) arenaFloor = sortedCells;
                    double cxA = arenaFloor.Average(c => c.X), cyA = arenaFloor.Average(c => c.Y), czA = arenaFloor.Average(c => c.Z);
                    int bestC = arenaFloor[0].Id; double bestD = 1e18;
                    foreach (var ac in arenaFloor) {
                        double d = (ac.X - cxA)*(ac.X - cxA) + (ac.Y - cyA)*(ac.Y - cyA) + (ac.Z - czA)*(ac.Z - czA)*2.0;
                        if (d < bestD) { bestD = d; bestC = ac.Id; }
                    }
                    targetCell = bestC;
                } else {
                    // Reachable BFS from TRUE verified entranceCell (skip unwalkable upward vertical chutes >+10m without ladders!)
                    var dist = new Dictionary<int, int>(); var qb = new Queue<int>();
                    dist[entranceCell] = 0; qb.Enqueue(entranceCell); int maxD = 0;
                    while (qb.Count > 0) {
                        int u = qb.Dequeue(); int du = dist[u];
                        if (du > maxD) maxD = du;
                        var cu = cellOutById[u];
                        foreach (int nb in cu.Nbrs) {
                            if (!cellOutById.ContainsKey(nb) || dist.ContainsKey(nb)) continue;
                            var cnb = cellOutById[nb];
                            if ((cnb.Z - cu.Z) > 10.0 && !cu.Ladder && !cnb.Ladder) continue;
                            dist[nb] = du + 1; qb.Enqueue(nb);
                        }
                    }
                    double bestScore = -1.0;
                    foreach (var kvD in dist) {
                        if (kvD.Value < Math.Max(1, (int)(maxD * 0.72))) continue;
                        double[] bb; double areaM2 = 25.0;
                        if (cellBBox.TryGetValue(kvD.Key, out bb)) areaM2 = Math.Max(4.0, (bb[1] - bb[0]) * (bb[3] - bb[2]));
                        double scVal = kvD.Value * 10.0 + Math.Min(40.0, Math.Sqrt(areaM2) * 1.6);
                        if (scVal > bestScore) { bestScore = scVal; targetCell = kvD.Key; }
                    }
                }
                var bc = cellOutById[targetCell];
                var finalCond = (result.CompletionConditions.Count > 0) ? result.CompletionConditions[result.CompletionConditions.Count - 1] : null;
                string fLbl = (finalCond != null && !string.IsNullOrEmpty(finalCond.Label))
                    ? finalCond.Label
                    : (isArenaLayout ? "Arena Objective / Defense Point" : "Final Quest Objective");
                string fDet = isArenaLayout ? ("Arena Objective: " + fLbl) : ("Deepest Chamber Objective: " + fLbl);
                var fNode = new DungeonNodeOut {
                    Id = "obj_final", Type = "objective", Label = fLbl, Note = fDet,
                    Order = (finalCond != null) ? finalCond.Index : 1,
                    CellId = bc.Id, X = bc.X, Y = bc.Y, Z = bc.Z, U = bc.U, V = bc.V
                };
                if (finalCond != null && string.IsNullOrEmpty(finalCond.NodeId)) finalCond.NodeId = "obj_final";
                detectedNodes.Add(fNode);
                boundObjCount = 1;
            }

            // Assign honest RouteConfidence tier
            if (boundObjCount == 0) {
                result.CompletionArchetype = "explore_only";
                result.RouteConfidence = "explore_only";
            } else if (result.SpawnVerified && (isArenaLayout || detectedNodes.Any(n => n.Type == "objective" && n.Id != "obj_final"))) {
                result.RouteConfidence = "verified";
            } else {
                result.RouteConfidence = "objective_guided";
            }
            result.Nodes = detectedNodes;
        } else if (hubReachMask != null) {
            // Subterranean Cavern Hub Mode: bake standard 2D Hub NavGrid directly from hubReachMask + hubFloorZ!
            int cellPx = 8;
            int cols = Math.Max(40, Math.Min(160, (int)Math.Ceiling((double)svgW / cellPx)));
            int rows = Math.Max(40, Math.Min(160, (int)Math.Ceiling((double)svgH / cellPx)));
            double zBase = Math.Floor(minZ - 2.0), zStep = Math.Max(0.5, (Math.Ceiling(maxZ + 2.0) - zBase) / 62.0);
            result.CellSize = cellPx; result.Cols = cols; result.Rows = rows;
            result.Ax = Math.Round((wMaxX - wMinX) / svgW, 5); result.BxC = Math.Round(wMinX, 2);
            result.Ay = Math.Round(-(wMaxY - wMinY) / svgH, 5); result.ByC = Math.Round(wMaxY, 2);
            result.ZBase = Math.Round(zBase, 2); result.ZStep = Math.Round(zStep, 3);
            for (int gy = 0; gy < rows; gy++) {
                var gr = new StringBuilder(cols); var zr = new StringBuilder(cols);
                int py = Math.Max(0, Math.Min(canvasH - 1, (int)Math.Round(((gy + 0.5) / rows) * canvasH)));
                for (int gx = 0; gx < cols; gx++) {
                    int px = Math.Max(0, Math.Min(canvasW - 1, (int)Math.Round(((gx + 0.5) / cols) * canvasW)));
                    int idx = py * canvasW + px;
                    bool ok = (hubReachMask[idx] != 0);
                    gr.Append(ok ? 'o' : '.');
                    zr.Append(ok ? EncodeZ(hubFloorZ[idx] > -1e6f ? hubFloorZ[idx] : zBase, zBase, zStep) : '.');
                }
                result.GridRows.Add(gr.ToString()); result.ZRows.Add(zr.ToString());
            }
        }

        // Automated Quest QA Checks
        if (result.CoveragePct < 8.0) result.QaWarnings.Add("LOW_COVERAGE(" + result.CoveragePct + "%)");
        if (result.MeanLuma < 28.0) result.QaWarnings.Add("DARK_RENDER(luma=" + result.MeanLuma + ")");
        return result;
    }

    // ---- Build High-Res Labeled Inspection Contact Sheet PNG ----
    public static void BuildContactSheet(string[] imagePaths, string[] labels, string outPngPath, int cols = 4, int thumbW = 460, int thumbH = 360) {
        if (imagePaths == null || imagePaths.Length == 0) return;
        int n = imagePaths.Length;
        int rows = (int)Math.Ceiling((double)n / cols);
        int pad = 12, hdr = 28;
        int fullW = pad + cols * (thumbW + pad);
        int fullH = pad + rows * (thumbH + hdr + pad);
        Directory.CreateDirectory(Path.GetDirectoryName(outPngPath));
        using (var sheet = new Bitmap(fullW, fullH, PixelFormat.Format32bppArgb))
        using (var g = Graphics.FromImage(sheet)) {
            g.Clear(Color.FromArgb(255, 13, 17, 26));
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
            using (var fnt = new Font("Segoe UI", 10.5f, FontStyle.Bold))
            using (var brHdr = new SolidBrush(Color.FromArgb(255, 22, 31, 48)))
            using (var brTxt = new SolidBrush(Color.FromArgb(255, 241, 245, 249)))
            using (var penB  = new Pen(Color.FromArgb(255, 51, 65, 85), 1.5f)) {
                for (int i = 0; i < n; i++) {
                    int c = i % cols, r = i / cols;
                    int x = pad + c * (thumbW + pad), y = pad + r * (thumbH + hdr + pad);
                    g.FillRectangle(brHdr, x, y, thumbW, hdr);
                    string lbl = (labels != null && i < labels.Length) ? labels[i] : Path.GetFileNameWithoutExtension(imagePaths[i]);
                    g.DrawString(lbl, fnt, brTxt, new RectangleF(x + 6, y + 4, thumbW - 12, hdr - 4));
                    if (File.Exists(imagePaths[i])) {
                        using (var img = Image.FromFile(imagePaths[i])) {
                            double sc = Math.Min((double)(thumbW - 4) / img.Width, (double)(thumbH - 4) / img.Height);
                            int dw = Math.Max(1, (int)Math.Round(img.Width * sc)), dh = Math.Max(1, (int)Math.Round(img.Height * sc));
                            int dx = x + (thumbW - dw) / 2, dy = y + hdr + (thumbH - dh) / 2;
                            g.DrawImage(img, dx, dy, dw, dh);
                        }
                    }
                    g.DrawRectangle(penB, x, y, thumbW, thumbH + hdr);
                }
            }
            sheet.Save(outPngPath, ImageFormat.Png);
        }
    }
}
'@

    Add-Type -TypeDefinition $coreCs -ReferencedAssemblies @("System.Drawing", "System.Core")
}
