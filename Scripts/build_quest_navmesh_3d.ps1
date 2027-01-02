# DDO Ultra-High-Res 0.20m Multi-Span 3D Collision -> Continuous Convex Polygon NavMesh Builder
# Reads exact EnvCell 0x01 collision meshes + Havok 0x66 static prop collision meshes + water/lava/ladder volumes,
# voxelizes at 0.20m XY x 0.10m Z with DDO-exact split clearance (0.40m solid wall vs 0.10m open ledge/pipe margin,
# 0.40m step-up, 1.80m headroom, 50 deg walkable slope), decomposes into compact 3D convex quad polygons with exact
# shared 3D doorway-sealed portal edges, and sweeps offline 3D parabolic jump/mantle/drop/ladder off-mesh links.
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File Scripts\build_quest_navmesh_3d.ps1 -Quests "Heyton's Rest,Catastrophe,The Pit,The Crucible,The Shadow Crypt,Bastion of Power"
#   powershell -ExecutionPolicy Bypass -File Scripts\build_quest_navmesh_3d.ps1 -PackFilter "f2p_korthos"
#   powershell -ExecutionPolicy Bypass -File Scripts\build_quest_navmesh_3d.ps1 -All

param(
    [string]$DdoDir = "",
    [string]$Quests = "",
    [string]$PackFilter = "",
    [switch]$All,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
. (Join-Path $RepoRoot "Scripts\ddo_3d_map_renderer_core.ps1")

Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 2147483647
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

if (-not ("DdoNavMesh3DBuilder" -as [type])) {
Add-Type -ReferencedAssemblies "System.Web.Extensions" -TypeDefinition @'
using System;
using System.Collections;
using System.Collections.Generic;
using System.Management.Automation;
using System.Web.Script.Serialization;

public struct SolidSpan3D {
    public short ZMin;   // in 0.10m ticks relative to zOrigin
    public short ZMax;
    public byte Flags;   // 1=walkable, 2=wall, 4=water, 8=lava, 16=wading, 32=havok
    public int CellId;
    public int Next;
}

public class OpenSpan3D {
    public int Id;
    public int Gx, Gy;
    public short ZFloor; // in 0.10m ticks relative to zOrigin
    public short ZCeil;
    public byte Area;    // 0=ground, 1=water, 2=lava, 3=wading
    public int CellId;
    public bool Eroded;
    public bool Reachable;
    public int PolyId;
    public int N0, N1, N2, N3; // +X, -X, +Y, -Y neighbor open-span IDs (-1 = none)
    public int NextInCol;
}

public class NavPoly3D {
    public int Id;
    public int Gx0, Gy0, Gx1, Gy1; // inclusive voxel bounds
    public double X0, Y0, X1, Y1;
    public double Z00, Z10, Z01, Z11;
    public double U0, V0, U1, V1;
    public int CellId;
    public byte Area;
    public int PocketIdx;
}

public class NavPortal3D {
    public int PA, PB;
    public double X0, Y0, Z0, X1, Y1, Z1;
    public double U0, V0, U1, V1;
    public int DoorIdx; // -1 = open, >=0 index into Doors[]
    public bool IsBridge; // true only for Step 9B seam-bridged portals (needs explicit coords)
}

public class NavLink3D {
    public int PA, PB;
    public double X0, Y0, Z0, X1, Y1, Z1;
    public double U0, V0, U1, V1;
    public int Kind; // 1=jump, 2=drop, 3=ladder, 4=air_jet
    public double Param; // min_Jump_Skill | drop_M | climb_M | vz
}

public class NavBuildOut {
    public double CellSize;
    public double Ox, Oy, Z0;
    public int Cols, Rows;
    public int SolidSpans, OpenSpans, WalkSpans, ErodedSpans, PrunedPolys;
    public List<PocketTransform> Pockets = new List<PocketTransform>();
    public List<NavPoly3D> Polys = new List<NavPoly3D>();
    public List<NavPortal3D> Edges = new List<NavPortal3D>();
    public List<NavLink3D> Links = new List<NavLink3D>();
    public List<string> Doors = new List<string>();
    public double MaxUvResidual;
}

public class PocketTransform {
    public int PocketIdx;
    public double PocketZ;
    public double MinX, MaxX, MinY, MaxY;
    public double Au, Bu, Av, Bv; // u = Au*x + Bu, v = Av*y + Bv
}

public static class DdoNavMesh3DBuilder {
    const double Z_TICK = 0.10;         // 0.10m vertical precision
    const int HEADROOM_TICKS = 18;      // 1.80m DDO player height
    const int STEP_UP_TICKS = 4;        // 0.40m DDO_STEP_UP_HEIGHT_M
    const int CELL_SEAM_STEP_TICKS = 6; // 0.60m tolerance strictly across EnvCell portal seams
    const int WALL_MIN_TICKS = 4;       // walls rising above +0.40m trigger 0.40m capsule clearance
    const int WALL_MAX_TICKS = 17;      // up to +1.70m player height
    const double MIN_WALK_NZ = 0.64;    // ~50 deg DDO max walkable slope

    static short ToTick(double z, double zOrig) {
        double t = Math.Round((z - zOrig) / Z_TICK);
        if (t < -30000) t = -30000;
        if (t > 30000) t = 30000;
        return (short)t;
    }

    static double FromTick(int t, double zOrig) {
        return zOrig + t * Z_TICK;
    }

    // Invert DDO Jump Apex + 2.05m mantle height to exact min Jump skill needed (0..40)
    static int MinJumpSkillForHeight(double dzM) {
        // DDO empirical: Apex(J) = 1.65 + (3.75 - 1.65) * clamp(J/40, 0, 1); mantle adds +2.05m (5.80m max at J=40)
        // Conservative check: allow up to +1.75m mantle margin for reliable speedrun climbs
        if (dzM <= 0.45) return 0;
        double needApex = Math.Max(0.0, dzM - 1.75);
        if (needApex <= 1.65) return 0;
        if (needApex >= 3.75) return 40;
        int j = (int)Math.Ceiling(((needApex - 1.65) / (3.75 - 1.65)) * 40.0);
        return Math.Max(0, Math.Min(40, j));
    }

    static int MinJumpSkillForGap(double horizM, double dzM) {
        // Horizontal gap jump at 0 Jump covers ~3.2m; at 40 Jump covers ~6.2m
        int jH = (horizM <= 3.0) ? 0 : (int)Math.Ceiling(((horizM - 3.0) / 3.2) * 40.0);
        int jV = (dzM > 0.3) ? MinJumpSkillForHeight(dzM) : 0;
        int j = Math.Max(jH, jV);
        return Math.Max(0, Math.Min(40, j));
    }

    public static NavBuildOut Build(
        double[] triPts,       // flat [x0,y0,z0, x1,y1,z1, x2,y2,z2, ...]
        byte[] triFlags,       // per tri: bit0=walkable, bit1=wall, bit2=water, bit3=lava, bit5=havok
        int[] triCellIds,      // per tri: EnvCell ID (-1 for Havok props)
        double[] waterBoxes,   // flat [x0,y0,z0, x1,y1,z1, isLava] per water/lava volume
        double[] ladderPts,    // flat [x,y,zBot,zTop] per ladder
        double[] doorBoxes,    // flat [x,y,z, radius] per door (protected from wall erosion!)
        string[] doorIds,      // door node IDs matching doorBoxes
        int[] doorEdgePairs,   // flat [cellA, cellB, doorIdx] pairs!
        int[] geomEdgePairs,   // flat [cellA, cellB] authoritative EnvCell adjacency from geom.cells[i][6]
        int[] cellFlagPairs,   // flat [cellId, flags] from geom.cells[i][7] (1=water, 2=lava, 4=ladder)
        int[] specialCellIds,  // cells belonging to edge_Modifiers or teleport_Links (preserve exact CellId!)
        int[] randomWallPairs, // flat [cellA, cellB] random wall seam pairs (strict seam + link guard!)
        int[] teleportEdgePairs,// flat [cellA, cellB] explicit quest.teleport_Links pairs (never bake duplicate Kind=5!)
        int[] waterModCellIds, // cells flagged as flowing water via quest.edge_Modifiers[]
        double[] seedPts,      // flat [x,y,z] of start + nodes + teleports for reachable flood-fill
        double[] cellAnchors,  // flat [cellId, x, y, z, u, v] from geom.cells for exact UV & pocket fit
        bool isPocketRemappedZ,
        double minX, double maxX, double minY, double maxY, double minZ, double maxZ
    ) {
        var res = new NavBuildOut();
        for (int i = 0; i < doorIds.Length; i++) res.Doors.Add(doorIds[i]);

        // 1. Choose exact 0.20m XY resolution (auto-relax to 0.25m only if > 4.8M columns)
        double pad = 1.0;
        double ox = Math.Round(minX - pad, 2), oy = Math.Round(minY - pad, 2);
        double spanX = (maxX - ox) + pad;
        double spanY = (maxY - oy) + pad;
        double cs = 0.20;
        int cols = (int)Math.Ceiling(spanX / cs) + 1;
        int rows = (int)Math.Ceiling(spanY / cs) + 1;
        if ((long)cols * rows > 4800000L) {
            cs = 0.25;
            cols = (int)Math.Ceiling(spanX / cs) + 1;
            rows = (int)Math.Ceiling(spanY / cs) + 1;
        }
        if ((long)cols * rows > 6500000L) {
            cs = 0.30;
            cols = (int)Math.Ceiling(spanX / cs) + 1;
            rows = (int)Math.Ceiling(spanY / cs) + 1;
        }
        double zOrig = Math.Round(minZ - 2.0, 1);
        res.CellSize = cs; res.Cols = cols; res.Rows = rows;
        res.Ox = Math.Round(ox, 2); res.Oy = Math.Round(oy, 2);
        res.Z0 = isPocketRemappedZ ? 0.0 : zOrig;

        // 2. Fit exact (x, y) -> (u, v) linear transforms (global or per pocket!)
        var pockets = FitPocketTransforms(cellAnchors, isPocketRemappedZ);
        res.Pockets = pockets;
        double maxRes = 0.0;
        int nAnc = cellAnchors.Length / 6;
        for (int i = 0; i < nAnc; i++) {
            double ax = cellAnchors[i*6+1], ay = cellAnchors[i*6+2], au = cellAnchors[i*6+4], av = cellAnchors[i*6+5];
            var pk = PickPocket(pockets, ax, ay);
            double pu = pk.Au * ax + pk.Bu, pv = pk.Av * ay + pk.Bv;
            double err = Math.Sqrt((pu - au)*(pu - au) + (pv - av)*(pv - av));
            if (err > maxRes) maxRes = err;
        }
        res.MaxUvResidual = Math.Round(maxRes, 2);

        // Build fast lookup for door edge pairs, random walls, explicit teleports, and authoritative cell adjacency
        var doorByPair = new Dictionary<long, int>();
        var sealedPairs = new HashSet<long>();
        var strictCells = new HashSet<int>();
        int nEP = doorEdgePairs.Length / 3;
        for (int i = 0; i < nEP; i++) {
            int ca = doorEdgePairs[i*3], cb = doorEdgePairs[i*3+1], di = doorEdgePairs[i*3+2];
            long key = ((long)Math.Min(ca, cb) << 32) | (uint)Math.Max(ca, cb);
            if (!doorByPair.ContainsKey(key)) doorByPair[key] = di;
            sealedPairs.Add(key);
            strictCells.Add(ca); strictCells.Add(cb);
        }
        int nRW = randomWallPairs != null ? randomWallPairs.Length / 2 : 0;
        for (int i = 0; i < nRW; i++) {
            int ca = randomWallPairs[i*2], cb = randomWallPairs[i*2+1];
            long key = ((long)Math.Min(ca, cb) << 32) | (uint)Math.Max(ca, cb);
            sealedPairs.Add(key);
            strictCells.Add(ca); strictCells.Add(cb);
        }
        var tpPairSet = new HashSet<long>();
        var tpCellSet = new HashSet<int>();
        int nTP = teleportEdgePairs != null ? teleportEdgePairs.Length / 2 : 0;
        for (int i = 0; i < nTP; i++) {
            int ca = teleportEdgePairs[i*2], cb = teleportEdgePairs[i*2+1];
            tpPairSet.Add(((long)Math.Min(ca, cb) << 32) | (uint)Math.Max(ca, cb));
            tpCellSet.Add(ca); tpCellSet.Add(cb);
            strictCells.Add(ca); strictCells.Add(cb);
        }
        var waterModSet = new HashSet<int>();
        if (waterModCellIds != null) {
            for (int i = 0; i < waterModCellIds.Length; i++) {
                waterModSet.Add(waterModCellIds[i]);
                strictCells.Add(waterModCellIds[i]);
            }
        }
        for (int i = 0; i < specialCellIds.Length; i++) strictCells.Add(specialCellIds[i]);

        // Build authoritative EnvCell adjacency set early so Step 6 never links non-adjacent rooms through walls!
        var rawCellAdj = new Dictionary<int, List<int>>();
        var rawCellAdjSet = new HashSet<long>();
        int nGE = geomEdgePairs.Length / 2;
        for (int ge = 0; ge < nGE; ge++) {
            int cA = geomEdgePairs[ge*2], cB = geomEdgePairs[ge*2+1];
            if (cA == cB) continue;
            long gk = ((long)Math.Min(cA, cB) << 32) | (uint)Math.Max(cA, cB);
            if (!rawCellAdjSet.Add(gk)) continue;
            List<int> la, lb;
            if (!rawCellAdj.TryGetValue(cA, out la)) { la = new List<int>(); rawCellAdj[cA] = la; }
            if (!rawCellAdj.TryGetValue(cB, out lb)) { lb = new List<int>(); rawCellAdj[cB] = lb; }
            la.Add(cB); lb.Add(cA);
        }

        // Cell terrain flags from geom.cells[i][7] (bit0=water, bit1=lava, bit2=ladder)
        var cellFlagsMap = new Dictionary<int, int>();
        int nCF = cellFlagPairs.Length / 2;
        for (int i = 0; i < nCF; i++) {
            int cid = cellFlagPairs[i*2], fl = cellFlagPairs[i*2+1];
            cellFlagsMap[cid] = fl;
            if ((fl & 7) != 0) strictCells.Add(cid);
        }
        // Treat every cell inside an edge_Modifiers water zone as water (bit0) for Step 9B swim links
        foreach (int wcid in waterModSet) {
            int curFl;
            cellFlagsMap[wcid] = (cellFlagsMap.TryGetValue(wcid, out curFl) ? curFl : 0) | 1;
        }

        // Build cell center lookup to assign CellId to Havok decks (where triCellId == -1)
        var cellPosMap = new Dictionary<int, double[]>();
        for (int i = 0; i < nAnc; i++) {
            int cid = (int)cellAnchors[i*6];
            cellPosMap[cid] = new double[] { cellAnchors[i*6+1], cellAnchors[i*6+2], cellAnchors[i*6+3] };
        }

        // 3. Rasterize all triangles into sparse multi-span solid heightfield
        int nColsTotal = cols * rows;
        int[] colHead = new int[nColsTotal];
        for (int i = 0; i < nColsTotal; i++) colHead[i] = -1;
        var solidPool = new List<SolidSpan3D>(Math.Min(2500000, Math.Max(65536, nColsTotal / 2)));

        int nTris = triFlags.Length;
        for (int t = 0; t < nTris; t++) {
            int b = t * 9;
            double x0 = triPts[b],   y0 = triPts[b+1], z0 = triPts[b+2];
            double x1 = triPts[b+3], y1 = triPts[b+4], z1 = triPts[b+5];
            double x2 = triPts[b+6], y2 = triPts[b+7], z2 = triPts[b+8];
            byte fl = triFlags[t];
            int cid = triCellIds[t];

            double tMinX = Math.Min(x0, Math.Min(x1, x2)), tMaxX = Math.Max(x0, Math.Max(x1, x2));
            double tMinY = Math.Min(y0, Math.Min(y1, y2)), tMaxY = Math.Max(y0, Math.Max(y1, y2));
            double tMinZ = Math.Min(z0, Math.Min(z1, z2)), tMaxZ = Math.Max(z0, Math.Max(z1, z2));

            int gx0 = Math.Max(0, (int)Math.Floor((tMinX - ox) / cs));
            int gx1 = Math.Min(cols - 1, (int)Math.Floor((tMaxX - ox) / cs));
            int gy0 = Math.Max(0, (int)Math.Floor((tMinY - oy) / cs));
            int gy1 = Math.Min(rows - 1, (int)Math.Floor((tMaxY - oy) / cs));

            double denom = (y1 - y2)*(x0 - x2) + (x2 - x1)*(y0 - y2);
            if (Math.Abs(denom) < 1e-6) {
                // Vertical wall triangle (degenerate in XY!) -> rasterize its 2D footprint edges as wall spans!
                if ((fl & 2) != 0) {
                    short tz0 = ToTick(tMinZ, zOrig);
                    short tz1 = ToTick(tMaxZ, zOrig);
                    if (tz1 <= tz0) tz1 = (short)(tz0 + 1);
                    RasterizeWallEdge(x0, y0, x1, y1, tz0, tz1, fl, cid, ox, oy, cs, cols, rows, colHead, solidPool);
                    RasterizeWallEdge(x1, y1, x2, y2, tz0, tz1, fl, cid, ox, oy, cs, cols, rows, colHead, solidPool);
                    RasterizeWallEdge(x2, y2, x0, y0, tz0, tz1, fl, cid, ox, oy, cs, cols, rows, colHead, solidPool);
                }
                continue;
            }
            double invD = 1.0 / denom;
            bool isWall = ((fl & 2) != 0);
            double bTol = isWall ? -0.02 : -0.04;
            for (int gy = gy0; gy <= gy1; gy++) {
                double py = oy + (gy + 0.5) * cs;
                int rowBase = gy * cols;
                for (int gx = gx0; gx <= gx1; gx++) {
                    double px = ox + (gx + 0.5) * cs;
                    double w0 = ((y1 - y2)*(px - x2) + (x2 - x1)*(py - y2)) * invD;
                    if (w0 < bTol) continue;
                    double w1 = ((y2 - y0)*(px - x2) + (x0 - x2)*(py - y2)) * invD;
                    if (w1 < bTol) continue;
                    double w2 = 1.0 - w0 - w1;
                    if (w2 < bTol) continue;

                    double pz = w0*z0 + w1*z1 + w2*z2;
                    short tz0, tz1;
                    if (isWall) {
                        // Sloped wall spans a vertical band around pz
                        tz0 = ToTick(Math.Max(tMinZ, pz - cs * 0.8), zOrig);
                        tz1 = ToTick(Math.Min(tMaxZ, pz + cs * 0.8), zOrig);
                    } else {
                        tz0 = ToTick(pz - 0.08, zOrig);
                        tz1 = ToTick(pz, zOrig);
                    }
                    if (tz1 <= tz0) tz1 = (short)(tz0 + 1);
                    AddSolidSpan(colHead, solidPool, rowBase + gx, tz0, tz1, fl, cid);
                }
            }
        }
        res.SolidSpans = solidPool.Count;

        // 4. Extract Open Walkable Spans (Headroom >= 1.80m, Walkable floor surface)
        int[] openHead = new int[nColsTotal];
        for (int i = 0; i < nColsTotal; i++) openHead[i] = -1;
        var openSpans = new List<OpenSpan3D>(Math.Min(1500000, Math.Max(32768, solidPool.Count / 2)));

        int nWBox = waterBoxes.Length / 7;
        for (int gy = 0; gy < rows; gy++) {
            double wy = oy + (gy + 0.5) * cs;
            int rowBase = gy * cols;
            for (int gx = 0; gx < cols; gx++) {
                int cidx = rowBase + gx;
                int si = colHead[cidx];
                if (si < 0) continue;
                double wx = ox + (gx + 0.5) * cs;

                while (si >= 0) {
                    var s = solidPool[si];
                    int nxt = s.Next;
                    if ((s.Flags & 1) != 0) {
                        short zFl = s.ZMax;
                        short zCl = (nxt >= 0) ? solidPool[nxt].ZMin : (short)30000;
                        if (zCl - zFl >= HEADROOM_TICKS) {
                            byte area = 0;
                            if ((s.Flags & 8) != 0) area = 2;
                            else if ((s.Flags & 4) != 0) area = 1;
                            double wz = FromTick(zFl, zOrig);
                            if (area == 0 && nWBox > 0) {
                                for (int wi = 0; wi < nWBox; wi++) {
                                    int wb = wi * 7;
                                    if (wx >= waterBoxes[wb] && wx <= waterBoxes[wb+3] &&
                                        wy >= waterBoxes[wb+1] && wy <= waterBoxes[wb+4] &&
                                        wz >= waterBoxes[wb+2] - 0.5 && wz <= waterBoxes[wb+5] + 0.5) {
                                        area = (waterBoxes[wb+6] > 0.5) ? (byte)2 : (byte)1;
                                        break;
                                    }
                                }
                            }
                            int cid = s.CellId;
                            if (cid < 0) cid = NearestAnchorCell(cellAnchors, wx, wy, wz, isPocketRemappedZ);
                            int cFl;
                            if (area == 0 && cellFlagsMap.TryGetValue(cid, out cFl)) {
                                if ((cFl & 2) != 0) area = 2;
                                else if ((cFl & 1) != 0) area = 1;
                            }
                            if (area == 0 && waterModSet.Contains(cid)) {
                                double[] cpW;
                                if (isPocketRemappedZ || (cellPosMap.TryGetValue(cid, out cpW) && wz >= cpW[2] - 6.0 && wz <= cpW[2] + 4.5)) {
                                    area = 1;
                                }
                            }
                            var os = new OpenSpan3D {
                                Id = openSpans.Count, Gx = gx, Gy = gy,
                                ZFloor = zFl, ZCeil = zCl, Area = area, CellId = cid,
                                PolyId = -1, N0 = -1, N1 = -1, N2 = -1, N3 = -1,
                                NextInCol = openHead[cidx]
                            };
                            openHead[cidx] = os.Id;
                            openSpans.Add(os);
                        }
                    }
                    si = nxt;
                }
            }
        }
        res.OpenSpans = openSpans.Count;

        // 5. Split Wall Clearance (0.40m = 2 voxels against solid walls ONLY) vs Ledge Margin (0.10m preserved!)
        int nDBox = doorBoxes.Length / 4;
        int wallRad = Math.Max(1, (int)Math.Round(0.40 / cs)); // 2 voxels at 0.20m
        int erodedCnt = 0;
        for (int i = 0; i < openSpans.Count; i++) {
            var os = openSpans[i];
            double wx = ox + (os.Gx + 0.5) * cs;
            double wy = oy + (os.Gy + 0.5) * cs;
            double wz = FromTick(os.ZFloor, zOrig);

            // Never wall-erode inside a doorway opening (tight 1.8m XY / +-3.0m Z keeps doors passable without bleeding around wall jambs!)
            bool inDoorway = false;
            for (int di = 0; di < nDBox; di++) {
                double dx = wx - doorBoxes[di*4], dy = wy - doorBoxes[di*4+1], dz = wz - doorBoxes[di*4+2];
                double rr = doorBoxes[di*4+3];
                if (dx*dx + dy*dy <= rr*rr && Math.Abs(dz) <= 3.0) { inDoorway = true; break; }
            }
            if (inDoorway) continue;

            short wLo = (short)(os.ZFloor + WALL_MIN_TICKS);
            short wHi = (short)(os.ZFloor + WALL_MAX_TICKS);
            bool hitWall = false;
            for (int dy = -wallRad; dy <= wallRad && !hitWall; dy++) {
                int ny = os.Gy + dy;
                if (ny < 0 || ny >= rows) continue;
                int nRow = ny * cols;
                for (int dx = -wallRad; dx <= wallRad; dx++) {
                    if (dx == 0 && dy == 0) continue;
                    if (dx*dx + dy*dy > wallRad*wallRad + 1) continue;
                    int nx = os.Gx + dx;
                    if (nx < 0 || nx >= cols) continue;
                    // Max height a walkable 50-deg staircase/ramp can naturally rise over this horizontal offset:
                    double distM = Math.Sqrt(dx*dx + dy*dy) * cs;
                    short rampRiseMax = (short)(os.ZFloor + Math.Max(WALL_MIN_TICKS, (int)Math.Ceiling((distM * 1.35 + 0.25) / Z_TICK)));
                    short rampDropMax = (short)(os.ZFloor - Math.Max(WALL_MIN_TICKS, (int)Math.Ceiling((distM * 1.35 + 0.25) / Z_TICK)));

                    // If neighbor column has a continuous walkable stair/ramp tread within slope bounds,
                    // ignore solid tread+riser geometry supporting that walkable span (it's a stair, NOT a wall!).
                    short walkSupportTop = -30000;
                    int noi = openHead[nRow + nx];
                    while (noi >= 0) {
                        var nbOpen = openSpans[noi];
                        if (nbOpen.ZFloor <= rampRiseMax && nbOpen.ZFloor >= rampDropMax && nbOpen.ZCeil >= os.ZFloor + HEADROOM_TICKS - 2) {
                            if (nbOpen.ZFloor > walkSupportTop) walkSupportTop = nbOpen.ZFloor;
                        }
                        noi = nbOpen.NextInCol;
                    }

                    int nsi = colHead[nRow + nx];
                    while (nsi >= 0) {
                        var ns = solidPool[nsi];
                        if (ns.ZMin >= wHi) break;
                        // Skip the stair/ramp's own floor+riser supporting an adjacent walkable tread!
                        if (walkSupportTop > -29000 && ns.ZMax <= (short)(walkSupportTop + 2)) {
                            nsi = ns.Next;
                            continue;
                        }
                        // Treat as a wall/pillar if vertical wall face, non-walkable torso blocker, or sheer rise steeper than 50-deg ramp
                        bool isWallFace = ((ns.Flags & 2) != 0) && ns.ZMax > (short)(os.ZFloor + 7) && ns.ZMin < wHi;
                        bool isSteepBlocker = ((ns.Flags & 1) == 0) && ns.ZMax > (short)(os.ZFloor + 7) && ns.ZMin < wHi;
                        bool isSheerRise = ns.ZMax > rampRiseMax && ns.ZMin < wHi;
                        if (isWallFace || isSteepBlocker || isSheerRise) {
                            hitWall = true; break;
                        }
                        nsi = ns.Next;
                    }
                    if (hitWall) break;
                }
            }
            if (hitWall) { os.Eroded = true; erodedCnt++; }
        }
        res.ErodedSpans = erodedCnt;

        // 6. Connect 4-Way Neighbor Open Spans (step-up <= 0.40m, or 0.60m across EnvCell doorway seams; bridge 1-voxel EnvCell seam cracks!)
        int[] dxs = { 1, -1, 0, 0 };
        int[] dys = { 0, 0, 1, -1 };
        for (int i = 0; i < openSpans.Count; i++) {
            var os = openSpans[i];
            if (os.Eroded) continue;
            for (int dir = 0; dir < 4; dir++) {
                int nx = os.Gx + dxs[dir], ny = os.Gy + dys[dir];
                if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
                int bestNb = FindBestNeighborSpan(openSpans, openHead[ny * cols + nx], os, rawCellAdjSet);
                if (bestNb >= 0) {
                    if (dir == 0) os.N0 = bestNb;
                    else if (dir == 1) os.N1 = bestNb;
                    else if (dir == 2) os.N2 = bestNb;
                    else os.N3 = bestNb;
                }
            }
        }
        // Symmetrize connections
        for (int i = 0; i < openSpans.Count; i++) {
            var os = openSpans[i];
            if (os.Eroded) continue;
            if (os.N0 >= 0 && openSpans[os.N0].N1 < 0) openSpans[os.N0].N1 = i;
            if (os.N1 >= 0 && openSpans[os.N1].N0 < 0) openSpans[os.N1].N0 = i;
            if (os.N2 >= 0 && openSpans[os.N2].N3 < 0) openSpans[os.N2].N3 = i;
            if (os.N3 >= 0 && openSpans[os.N3].N2 < 0) openSpans[os.N3].N2 = i;
        }

        // 7. Reachability Flood-Fill from All Quest Node / Teleport Seeds (prunes unreachable roofs & void scenery!)
        var qReach = new Queue<int>();
        var seedSpanIds = new List<int>();
        int nSeeds = seedPts.Length / 3;
        for (int s = 0; s < nSeeds; s++) {
            double sx = seedPts[s*3], sy = seedPts[s*3+1], sz = seedPts[s*3+2];
            int sid = FindNearestOpenSpan(openSpans, openHead, cols, rows, ox, oy, cs, zOrig, sx, sy, sz, 12.0, isPocketRemappedZ);
            if (sid >= 0) {
                seedSpanIds.Add(sid);
                if (!openSpans[sid].Reachable) {
                    openSpans[sid].Reachable = true;
                    qReach.Enqueue(sid);
                }
            }
        }
        // Fallback: if seeds missed (e.g., unusual offset), keep all non-eroded spans
        bool useReachFilter = (qReach.Count > 0);
        while (qReach.Count > 0) {
            var cur = openSpans[qReach.Dequeue()];
            int[] nbs = { cur.N0, cur.N1, cur.N2, cur.N3 };
            for (int k = 0; k < 4; k++) {
                int nb = nbs[k];
                if (nb >= 0 && !openSpans[nb].Eroded && !openSpans[nb].Reachable) {
                    openSpans[nb].Reachable = true;
                    qReach.Enqueue(nb);
                }
            }
        }
        int walkCnt = 0;
        for (int i = 0; i < openSpans.Count; i++) {
            var os = openSpans[i];
            if (!os.Eroded && (!useReachFilter || os.Reachable)) walkCnt++;
            else os.Eroded = true; // mark pruned so decomposition skips them
        }
        res.WalkSpans = walkCnt;

        // 8. Greedy Maximal Convex Quad Decomposition (preserving Door/Special CellId seams, Area, and smooth Z planes!)
        // Sort active spans by (Gy, Gx, ZFloor) so greedy rectangles sweep cleanly row-by-row
        var activeIds = new List<int>(walkCnt);
        for (int i = 0; i < openSpans.Count; i++) if (!openSpans[i].Eroded) activeIds.Add(i);
        activeIds.Sort((a, b) => {
            var sa = openSpans[a]; var sb = openSpans[b];
            int c = sa.Gy.CompareTo(sb.Gy); if (c != 0) return c;
            c = sa.Gx.CompareTo(sb.Gx); if (c != 0) return c;
            return sa.ZFloor.CompareTo(sb.ZFloor);
        });

        int maxQuadDim = (int)Math.Round(24.0 / cs); // up to 24m open hall quads; keeps huge rooms ultra-compact!
        foreach (int startId in activeIds) {
            var s0 = openSpans[startId];
            if (s0.PolyId >= 0) continue;
            int pid = res.Polys.Count;
            bool s0Strict = strictCells.Contains(s0.CellId);

            // Step 8A: Expand +X along row Gy
            var rowSpans = new List<int>();
            rowSpans.Add(startId);
            int curId = startId;
            while (rowSpans.Count < maxQuadDim) {
                int nxId = openSpans[curId].N0;
                if (nxId < 0) break;
                var nxS = openSpans[nxId];
                if (nxS.Eroded || nxS.PolyId >= 0 || nxS.Area != s0.Area) break;
                if (nxS.CellId != s0.CellId && (s0Strict || strictCells.Contains(nxS.CellId))) break;
                if (Math.Abs(nxS.ZFloor - s0.ZFloor) > 16) break; // keep each quad's Z band <= 1.6m
                rowSpans.Add(nxId);
                curId = nxId;
            }
            int wRun = rowSpans.Count;

            // Step 8B: Expand +Y row by row only while the ENTIRE width wRun stays connected & compatible!
            var polyRows = new List<int[]>();
            polyRows.Add(rowSpans.ToArray());
            int[] prevRow = polyRows[0];
            while (polyRows.Count < maxQuadDim) {
                int[] nextRow = new int[wRun];
                bool okRow = true;
                for (int k = 0; k < wRun; k++) {
                    int upId = openSpans[prevRow[k]].N2;
                    if (upId < 0) { okRow = false; break; }
                    var upS = openSpans[upId];
                    if (upS.Eroded || upS.PolyId >= 0 || upS.Area != s0.Area) { okRow = false; break; }
                    if (upS.CellId != s0.CellId && (s0Strict || strictCells.Contains(upS.CellId))) { okRow = false; break; }
                    if (Math.Abs(upS.ZFloor - s0.ZFloor) > 16) { okRow = false; break; }
                    if (k > 0 && openSpans[nextRow[k - 1]].N0 != upId) { okRow = false; break; }
                    nextRow[k] = upId;
                }
                if (!okRow) break;
                polyRows.Add(nextRow);
                prevRow = nextRow;
            }

            // Commit PolyId to all spans in this convex quad
            int hRun = polyRows.Count;
            for (int ry = 0; ry < hRun; ry++) {
                var rr = polyRows[ry];
                for (int rx = 0; rx < wRun; rx++) openSpans[rr[rx]].PolyId = pid;
            }
            var c00 = openSpans[polyRows[0][0]];
            var c10 = openSpans[polyRows[0][wRun - 1]];
            var c01 = openSpans[polyRows[hRun - 1][0]];
            var c11 = openSpans[polyRows[hRun - 1][wRun - 1]];

            double px0 = ox + s0.Gx * cs;
            double py0 = oy + s0.Gy * cs;
            double px1 = ox + (s0.Gx + wRun) * cs;
            double py1 = oy + (s0.Gy + hRun) * cs;
            double midX = 0.5 * (px0 + px1), midY = 0.5 * (py0 + py1);
            var pk = PickPocket(pockets, midX, midY);

            double z00 = isPocketRemappedZ ? pk.PocketZ : FromTick(c00.ZFloor, zOrig);
            double z10 = isPocketRemappedZ ? pk.PocketZ : FromTick(c10.ZFloor, zOrig);
            double z01 = isPocketRemappedZ ? pk.PocketZ : FromTick(c01.ZFloor, zOrig);
            double z11 = isPocketRemappedZ ? pk.PocketZ : FromTick(c11.ZFloor, zOrig);

            res.Polys.Add(new NavPoly3D {
                Id = pid, Gx0 = s0.Gx, Gy0 = s0.Gy, Gx1 = s0.Gx + wRun - 1, Gy1 = s0.Gy + hRun - 1,
                X0 = Math.Round(px0, 2), Y0 = Math.Round(py0, 2), X1 = Math.Round(px1, 2), Y1 = Math.Round(py1, 2),
                Z00 = Math.Round(z00, 2), Z10 = Math.Round(z10, 2), Z01 = Math.Round(z01, 2), Z11 = Math.Round(z11, 2),
                U0 = Math.Round(pk.Au * px0 + pk.Bu, 1), V0 = Math.Round(pk.Av * py0 + pk.Bv, 1),
                U1 = Math.Round(pk.Au * px1 + pk.Bu, 1), V1 = Math.Round(pk.Av * py1 + pk.Bv, 1),
                CellId = s0.CellId, Area = s0.Area, PocketIdx = pk.PocketIdx
            });
        }

        // 9. Extract Exact Shared 3D Portal Segments Between Adjacent Polygons (with Exact Doorway Tagging!)
        // Group boundary edges by (min(pA,pB), max(pA,pB), axis) so each shared side emits ONE exact portal segment!
        var portalAcc = new Dictionary<long, double[]>(); // key -> [pA, pB, minCoord, maxCoord, fixedCoord, zMinC, zMaxC, axis(0=vertX,1=horizY)]
        foreach (int sid in activeIds) {
            var s = openSpans[sid];
            int pA = s.PolyId;
            if (pA < 0) continue;
            // Check +X neighbor (vertical boundary at x = ox + (s.Gx+1)*cs, y in [s.Gy..s.Gy+1])
            if (s.N0 >= 0) {
                var nb = openSpans[s.N0];
                int pB = nb.PolyId;
                if (pB >= 0 && pB != pA) {
                    int lo = Math.Min(pA, pB), hi = Math.Max(pA, pB);
                    long key = (((long)lo << 24) | (uint)hi) * 2L;
                    double ex = ox + (s.Gx + 1) * cs;
                    double yA = oy + s.Gy * cs, yB = yA + cs;
                    double zm = 0.5 * (FromTick(s.ZFloor, zOrig) + FromTick(nb.ZFloor, zOrig));
                    double[] acc;
                    if (!portalAcc.TryGetValue(key, out acc)) {
                        portalAcc[key] = new double[] { lo, hi, yA, yB, ex, zm, zm, 0 };
                    } else {
                        if (yA < acc[2]) { acc[2] = yA; acc[5] = zm; }
                        if (yB > acc[3]) { acc[3] = yB; acc[6] = zm; }
                    }
                }
            }
            // Check +Y neighbor (horizontal boundary at y = oy + (s.Gy+1)*cs, x in [s.Gx..s.Gx+1])
            if (s.N2 >= 0) {
                var nb = openSpans[s.N2];
                int pB = nb.PolyId;
                if (pB >= 0 && pB != pA) {
                    int lo = Math.Min(pA, pB), hi = Math.Max(pA, pB);
                    long key = (((long)lo << 24) | (uint)hi) * 2L + 1L;
                    double ey = oy + (s.Gy + 1) * cs;
                    double xA = ox + s.Gx * cs, xB = xA + cs;
                    double zm = 0.5 * (FromTick(s.ZFloor, zOrig) + FromTick(nb.ZFloor, zOrig));
                    double[] acc;
                    if (!portalAcc.TryGetValue(key, out acc)) {
                        portalAcc[key] = new double[] { lo, hi, xA, xB, ey, zm, zm, 1 };
                    } else {
                        if (xA < acc[2]) { acc[2] = xA; acc[5] = zm; }
                        if (xB > acc[3]) { acc[3] = xB; acc[6] = zm; }
                    }
                }
            }
        }

        foreach (var kv in portalAcc) {
            var a = kv.Value;
            int pA = (int)a[0], pB = (int)a[1];
            var polyA = res.Polys[pA]; var polyB = res.Polys[pB];
            double x0, y0, x1, y1;
            if (a[7] < 0.5) { x0 = a[4]; x1 = a[4]; y0 = a[2]; y1 = a[3]; }
            else            { y0 = a[4]; y1 = a[4]; x0 = a[2]; x1 = a[3]; }
            double z0 = isPocketRemappedZ ? polyA.Z00 : a[5];
            double z1 = isPocketRemappedZ ? polyB.Z00 : a[6];
            var pk = pockets[polyA.PocketIdx];

            int dIdx = -1;
            if (polyA.CellId != polyB.CellId) {
                long dKey = ((long)Math.Min(polyA.CellId, polyB.CellId) << 32) | (uint)Math.Max(polyA.CellId, polyB.CellId);
                int foundD;
                if (doorByPair.TryGetValue(dKey, out foundD)) dIdx = foundD;
            }
            res.Edges.Add(new NavPortal3D {
                PA = pA, PB = pB,
                X0 = Math.Round(x0, 2), Y0 = Math.Round(y0, 2), Z0 = Math.Round(z0, 2),
                X1 = Math.Round(x1, 2), Y1 = Math.Round(y1, 2), Z1 = Math.Round(z1, 2),
                U0 = Math.Round(pk.Au * x0 + pk.Bu, 1), V0 = Math.Round(pk.Av * y0 + pk.Bv, 1),
                U1 = Math.Round(pk.Au * x1 + pk.Bu, 1), V1 = Math.Round(pk.Av * y1 + pk.Bv, 1),
                DoorIdx = dIdx
            });
        }

        // 9B. Authoritative EnvCell Seam, Vertical Shaft (Ladder/Water/Stair), and Cross-Pocket Connector:
        // Uses DDO's real cell-to-cell adjacency (geom.cells[i][6]) so NO narrow doorway, underwater swim-up shaft,
        // tall Pit ladder/air-jet, or multi-pocket Bastion transition is EVER severed!
        var connectedCellPairs = new HashSet<long>();
        var polysByCell = new Dictionary<int, HashSet<int>>();
        // Index by FINAL poly.CellId (never pre-merge sp.CellId) so Step 9B never mismatches door edge checks!
        for (int pi = 0; pi < res.Polys.Count; pi++) {
            var polyObj = res.Polys[pi];
            HashSet<int> pset;
            if (!polysByCell.TryGetValue(polyObj.CellId, out pset)) { pset = new HashSet<int>(); polysByCell[polyObj.CellId] = pset; }
            pset.Add(polyObj.Id);
        }
        for (int ei = 0; ei < res.Edges.Count; ei++) {
            int cA = res.Polys[res.Edges[ei].PA].CellId;
            int cB = res.Polys[res.Edges[ei].PB].CellId;
            if (cA != cB) {
                connectedCellPairs.Add(((long)Math.Min(cA, cB) << 32) | (uint)Math.Max(cA, cB));
            }
        }
        var cellCenterMap = new Dictionary<int, double[]>();
        for (int ci = 0; ci < cellAnchors.Length; ci += 6) {
            int cid = (int)cellAnchors[ci];
            if (!cellCenterMap.ContainsKey(cid)) {
                cellCenterMap[cid] = new double[] { cellAnchors[ci + 1], cellAnchors[ci + 2], cellAnchors[ci + 3] };
            }
        }
        // Synthesize a compact 2m x 2m water polygon for any empty water-modifier cell (e.g., Crucible River of Oppression)
        // so Step 9B Case 4 links the entire underwater current tunnel with Kind=6 swim shafts!
        if (waterModSet.Count > 0) {
            foreach (int wcid in waterModSet) {
                if (polysByCell.ContainsKey(wcid)) continue;
                double[] wcPos;
                if (!cellCenterMap.TryGetValue(wcid, out wcPos)) continue;
                double wcx = wcPos[0], wcy = wcPos[1], wcz = wcPos[2];
                double wx0 = wcx - 1.0, wx1 = wcx + 1.0, wy0 = wcy - 1.0, wy1 = wcy + 1.0;
                var wpk = PickPocket(pockets, wcx, wcy);
                int wPid = res.Polys.Count;
                res.Polys.Add(new NavPoly3D {
                    Id = wPid,
                    Gx0 = (int)Math.Floor((wx0 - ox) / cs), Gy0 = (int)Math.Floor((wy0 - oy) / cs),
                    Gx1 = (int)Math.Ceiling((wx1 - ox) / cs), Gy1 = (int)Math.Ceiling((wy1 - oy) / cs),
                    X0 = Math.Round(wx0, 2), Y0 = Math.Round(wy0, 2),
                    X1 = Math.Round(wx1, 2), Y1 = Math.Round(wy1, 2),
                    Z00 = Math.Round(wcz, 2), Z10 = Math.Round(wcz, 2),
                    Z01 = Math.Round(wcz, 2), Z11 = Math.Round(wcz, 2),
                    U0 = Math.Round(wpk.Au * wx0 + wpk.Bu, 1), V0 = Math.Round(wpk.Av * wy0 + wpk.Bv, 1),
                    U1 = Math.Round(wpk.Au * wx1 + wpk.Bu, 1), V1 = Math.Round(wpk.Av * wy1 + wpk.Bv, 1),
                    CellId = wcid, Area = 1, PocketIdx = wpk.PocketIdx
                });
                var wSet = new HashSet<int>();
                wSet.Add(wPid);
                polysByCell[wcid] = wSet;
            }
        }
        var bridgePairs = new List<int[]>();
        var seenBridgePair = new HashSet<long>();
        foreach (var kv in polysByCell) {
            int startC = kv.Key;
            double[] startPos = null; cellCenterMap.TryGetValue(startC, out startPos);
            var qC = new Queue<int[]>(); // [cellId, hops, flagMask]
            var visC = new HashSet<int>();
            visC.Add(startC);
            int sFl = 0; cellFlagsMap.TryGetValue(startC, out sFl);
            List<int> nbs0;
            if (!rawCellAdj.TryGetValue(startC, out nbs0)) continue;
            foreach (int nb in nbs0) {
                if (visC.Add(nb)) {
                    int nFl = 0; cellFlagsMap.TryGetValue(nb, out nFl);
                    qC.Enqueue(new int[] { nb, 1, sFl | nFl });
                }
            }
            while (qC.Count > 0) {
                var item = qC.Dequeue();
                int curC = item[0], hops = item[1], flMask = item[2];
                if (polysByCell.ContainsKey(curC)) {
                    long ck = ((long)Math.Min(startC, curC) << 32) | (uint)Math.Max(startC, curC);
                    if (!connectedCellPairs.Contains(ck) && seenBridgePair.Add(ck)) {
                        bridgePairs.Add(new int[] { startC, curC, hops, flMask });
                    }
                    continue;
                }
                if (hops >= 16) continue; // traverse deep Pit vertical shafts (up to 16 stacked shaft cells!)
                // CRITICAL PHYSICS GUARD: NEVER bridge horizontally through dry, non-ladder empty CEILING AIRSPACE cells
                // (e.g., open-ceiling rooms like The Crucible's Maze of Cunning)! Multi-hop traversal through floorless
                // cells is ONLY valid for underwater swim tunnels (bit0), ladder shafts (bit2), or tight vertical shafts (<= 8m XY)!
                int curFl = 0; cellFlagsMap.TryGetValue(curC, out curFl);
                bool curIsSwimOrLadder = ((curFl & 5) != 0) || ((flMask & 5) != 0);
                if (!curIsSwimOrLadder) {
                    if (hops >= 6) continue;
                    double[] curPos = null; cellCenterMap.TryGetValue(curC, out curPos);
                    if (startPos == null || curPos == null) continue;
                    double hDist = Math.Sqrt((curPos[0] - startPos[0]) * (curPos[0] - startPos[0]) + (curPos[1] - startPos[1]) * (curPos[1] - startPos[1]));
                    if (hDist > 8.5) continue;
                }
                List<int> nbs;
                if (!rawCellAdj.TryGetValue(curC, out nbs)) continue;
                foreach (int nb in nbs) {
                    if (visC.Add(nb)) {
                        int nFl = 0; cellFlagsMap.TryGetValue(nb, out nFl);
                        qC.Enqueue(new int[] { nb, hops + 1, flMask | nFl });
                    }
                }
            }
        }

        foreach (var bp in bridgePairs) {
            int cA = bp[0], cB = bp[1], hops = bp[2], flMask = bp[3];
            long ck = ((long)Math.Min(cA, cB) << 32) | (uint)Math.Max(cA, cB);
            if (connectedCellPairs.Contains(ck)) continue;
            HashSet<int> sA, sB;
            if (!polysByCell.TryGetValue(cA, out sA) || !polysByCell.TryGetValue(cB, out sB)) continue;
            bool alreadySame = false;
            foreach (int p in sA) if (sB.Contains(p)) { alreadySame = true; break; }
            if (alreadySame) { connectedCellPairs.Add(ck); continue; }

            int bestPA = -1, bestPB = -1;
            double bestD2 = 1e18;
            double bxA = 0, byA = 0, bzA = 0, bxB = 0, byB = 0, bzB = 0;
            bool crossPocket = false;
            foreach (int idA in sA) {
                var pA = res.Polys[idA];
                double zA = 0.25 * (pA.Z00 + pA.Z10 + pA.Z01 + pA.Z11);
                foreach (int idB in sB) {
                    var pB = res.Polys[idB];
                    double zB = 0.25 * (pB.Z00 + pB.Z10 + pB.Z01 + pB.Z11);
                    double cxA = Math.Max(pA.X0, Math.Min(pA.X1, 0.5*(pB.X0+pB.X1)));
                    double cyA = Math.Max(pA.Y0, Math.Min(pA.Y1, 0.5*(pB.Y0+pB.Y1)));
                    double cxB = Math.Max(pB.X0, Math.Min(pB.X1, cxA));
                    double cyB = Math.Max(pB.Y0, Math.Min(pB.Y1, cyA));
                    cxA = Math.Max(pA.X0, Math.Min(pA.X1, cxB));
                    cyA = Math.Max(pA.Y0, Math.Min(pA.Y1, cyB));
                    double dxy2 = (cxA - cxB)*(cxA - cxB) + (cyA - cyB)*(cyA - cyB);
                    double dz = Math.Abs(zA - zB);
                    double d2 = dxy2 + (pA.PocketIdx == pB.PocketIdx ? dz*dz*0.5 : 0.0);
                    if (d2 < bestD2) {
                        bestD2 = d2; bestPA = pA.Id; bestPB = pB.Id;
                        bxA = cxA; byA = cyA; bzA = zA; bxB = cxB; byB = cyB; bzB = zB;
                        crossPocket = (pA.PocketIdx != pB.PocketIdx);
                    }
                }
            }
            if (bestPA < 0 || bestPB < 0) continue;
            double dXY = Math.Sqrt((bxA - bxB)*(bxA - bxB) + (byA - byB)*(byA - byB));
            double dZ  = Math.Abs(bzA - bzB);
            int dIdx = -1; int foundD;
            if (doorByPair.TryGetValue(ck, out foundD)) dIdx = foundD;

            // Case 1: Cross-Pocket transition or huge portal-like EnvCell seam (skip explicit teleport_Links, endpoints, and door-sealed pairs!)
            if (crossPocket || (hops == 1 && dXY > 40.0)) {
                if (tpPairSet.Contains(ck) || doorByPair.ContainsKey(ck) || sealedPairs.Contains(ck) || (!crossPocket && (tpCellSet.Contains(cA) || tpCellSet.Contains(cB)))) continue;
                connectedCellPairs.Add(ck);
                res.Links.Add(new NavLink3D {
                    PA = bestPA, PB = bestPB,
                    X0 = Math.Round(bxA,2), Y0 = Math.Round(byA,2), Z0 = Math.Round(bzA,2),
                    X1 = Math.Round(bxB,2), Y1 = Math.Round(byB,2), Z1 = Math.Round(bzB,2),
                    Kind = 5, Param = 1.5
                });
                res.Links.Add(new NavLink3D {
                    PA = bestPB, PB = bestPA,
                    X0 = Math.Round(bxB,2), Y0 = Math.Round(byB,2), Z0 = Math.Round(bzB,2),
                    X1 = Math.Round(bxA,2), Y1 = Math.Round(byA,2), Z1 = Math.Round(bzA,2),
                    Kind = 5, Param = 1.5
                });
            }
            // Case 2: Same-level Doorway / Narrow Corridor Seam Bridge (ONLY 1-hop adjacent cells <= 6.5m XY, <= 2.2m Z; never dry multi-hop wall jumps!)
            else if (hops == 1 && dXY <= 6.5 && (isPocketRemappedZ || dZ <= 2.2)) {
                connectedCellPairs.Add(ck);
                double mx = 0.5*(bxA + bxB), my = 0.5*(byA + byB), mz = 0.5*(bzA + bzB);
                var pk = pockets[res.Polys[bestPA].PocketIdx];
                double dx = bxB - bxA, dy = byB - byA;
                double dl = Math.Sqrt(dx*dx + dy*dy);
                double px = (dl > 1e-4) ? (-dy / dl) * 0.30 : 0.30;
                double py = (dl > 1e-4) ? ( dx / dl) * 0.30 : 0.0;
                double x0 = mx - px, y0 = my - py, x1 = mx + px, y1 = my + py;
                res.Edges.Add(new NavPortal3D {
                    PA = bestPA, PB = bestPB,
                    X0 = Math.Round(x0, 2), Y0 = Math.Round(y0, 2), Z0 = Math.Round(mz, 2),
                    X1 = Math.Round(x1, 2), Y1 = Math.Round(y1, 2), Z1 = Math.Round(mz, 2),
                    U0 = Math.Round(pk.Au * x0 + pk.Bu, 1), V0 = Math.Round(pk.Av * y0 + pk.Bv, 1),
                    U1 = Math.Round(pk.Au * x1 + pk.Bu, 1), V1 = Math.Round(pk.Av * y1 + pk.Bv, 1),
                    DoorIdx = dIdx, IsBridge = true
                });
            }
            // Case 3: Vertical Shaft / Tall Pit Ladder / Underwater Swim Tunnel (dZ > 2.5m)
            // STRICT GUARD: Only allow upward climb (Kind=3) when cell has explicit ladder flag (bit2) & dXY <= 12m,
            // or bidirectional swim shaft (Kind=6) when submerged in water (bit0). Dry shafts without a ladder are ONE-WAY DROPS (Kind=2) within dXY <= 4.5m!
            else if (!isPocketRemappedZ && dZ > 2.5 && dZ <= 220.0) {
                bool aIsLower = (bzA <= bzB);
                int pLo = aIsLower ? bestPA : bestPB, pHi = aIsLower ? bestPB : bestPA;
                double xLo = aIsLower ? bxA : bxB, yLo = aIsLower ? byA : byB, zLo = aIsLower ? bzA : bzB;
                double xHi = aIsLower ? bxB : bxA, yHi = aIsLower ? byB : byA, zHi = aIsLower ? bzB : bzA;
                int hiCellFl = 0;
                cellFlagsMap.TryGetValue(res.Polys[pHi].CellId, out hiCellFl);
                bool hiIsWater = (res.Polys[pHi].Area == 1) || ((hiCellFl & 1) != 0);
                bool isWaterShaft = ((flMask & 1) != 0) || res.Polys[pLo].Area == 1 || hiIsWater;
                bool hasLadderFlag = ((flMask & 4) != 0);
                if (isWaterShaft && dXY <= 42.0 && (hiIsWater || (hops == 1 && dZ <= 12.0))) {
                    connectedCellPairs.Add(ck);
                    res.Links.Add(new NavLink3D {
                        PA = pLo, PB = pHi,
                        X0 = Math.Round(xLo,2), Y0 = Math.Round(yLo,2), Z0 = Math.Round(zLo,2),
                        X1 = Math.Round(xHi,2), Y1 = Math.Round(yHi,2), Z1 = Math.Round(zHi,2),
                        Kind = 6, Param = Math.Round(dZ, 1)
                    });
                } else if (isWaterShaft && !hasLadderFlag && dXY <= 12.0) {
                    // Water pool below dry ledge: ONE-WAY DROP ONLY (Kind = 2), never swim up through dry air!
                    connectedCellPairs.Add(ck);
                    res.Links.Add(new NavLink3D {
                        PA = pHi, PB = pLo,
                        X0 = Math.Round(xHi,2), Y0 = Math.Round(yHi,2), Z0 = Math.Round(zHi,2),
                        X1 = Math.Round(xLo,2), Y1 = Math.Round(yLo,2), Z1 = Math.Round(zLo,2),
                        Kind = 2, Param = Math.Round(dZ, 1)
                    });
                } else if (hasLadderFlag && dXY <= 12.0) {
                    connectedCellPairs.Add(ck);
                    res.Links.Add(new NavLink3D {
                        PA = pLo, PB = pHi,
                        X0 = Math.Round(xLo,2), Y0 = Math.Round(yLo,2), Z0 = Math.Round(zLo,2),
                        X1 = Math.Round(xHi,2), Y1 = Math.Round(yHi,2), Z1 = Math.Round(zHi,2),
                        Kind = 3, Param = Math.Round(dZ, 1)
                    });
                } else if (!hasLadderFlag && dXY <= 4.5 && hops >= 2) {
                    // Genuine dry Pit shaft drop: ONE-WAY DOWNWARD ONLY (Kind = 2), NEVER climbable up sheer walls!
                    connectedCellPairs.Add(ck);
                    res.Links.Add(new NavLink3D {
                        PA = pHi, PB = pLo,
                        X0 = Math.Round(xHi,2), Y0 = Math.Round(yHi,2), Z0 = Math.Round(zHi,2),
                        X1 = Math.Round(xLo,2), Y1 = Math.Round(yLo,2), Z1 = Math.Round(zLo,2),
                        Kind = 2, Param = Math.Round(dZ, 1)
                    });
                }
            }
            // Case 4: Same-level long underwater swim tunnel spanning floorless water cells (WATER ONLY — never dry wall-piercing ladders!)
            else if (dXY <= 42.0 && (isPocketRemappedZ || dZ <= 4.0)) {
                bool isWaterShaft = ((flMask & 1) != 0) || res.Polys[bestPA].Area == 1 || res.Polys[bestPB].Area == 1;
                if (isWaterShaft) {
                    connectedCellPairs.Add(ck);
                    res.Links.Add(new NavLink3D {
                        PA = bestPA, PB = bestPB,
                        X0 = Math.Round(bxA,2), Y0 = Math.Round(byA,2), Z0 = Math.Round(bzA,2),
                        X1 = Math.Round(bxB,2), Y1 = Math.Round(byB,2), Z1 = Math.Round(bzB,2),
                        Kind = 6, Param = Math.Round(Math.Max(1.0, dXY), 1)
                    });
                }
            }
        }

        // 10. Offline Exact-Heightfield 3D Off-Mesh Linker (Drops, Jump/Mantle Ledges, and Ladders!)
        var seenLinks = new HashSet<long>();
        // 10A. Explicit Ladders
        int nLad = ladderPts.Length / 4;
        for (int li = 0; li < nLad; li++) {
            double lx = ladderPts[li*4], ly = ladderPts[li*4+1], lz0 = ladderPts[li*4+2], lz1 = ladderPts[li*4+3];
            int sBot = FindNearestOpenSpan(openSpans, openHead, cols, rows, ox, oy, cs, zOrig, lx, ly, lz0, 4.5, isPocketRemappedZ);
            int sTop = FindNearestOpenSpan(openSpans, openHead, cols, rows, ox, oy, cs, zOrig, lx, ly, lz1, 4.5, isPocketRemappedZ);
            if (sBot >= 0 && sTop >= 0) {
                int pBot = openSpans[sBot].PolyId, pTop = openSpans[sTop].PolyId;
                if (pBot >= 0 && pTop >= 0 && pBot != pTop) {
                    long lk = (((long)pBot << 24) | (uint)pTop) * 8L + 3L;
                    if (seenLinks.Add(lk)) {
                        var pk = pockets[res.Polys[pBot].PocketIdx];
                        double bx = ox + (openSpans[sBot].Gx + 0.5) * cs, by = oy + (openSpans[sBot].Gy + 0.5) * cs;
                        double tx = ox + (openSpans[sTop].Gx + 0.5) * cs, ty = oy + (openSpans[sTop].Gy + 0.5) * cs;
                        double zb = FromTick(openSpans[sBot].ZFloor, zOrig), zt = FromTick(openSpans[sTop].ZFloor, zOrig);
                        res.Links.Add(new NavLink3D {
                            PA = pBot, PB = pTop,
                            X0 = Math.Round(bx,2), Y0 = Math.Round(by,2), Z0 = Math.Round(zb,2),
                            X1 = Math.Round(tx,2), Y1 = Math.Round(ty,2), Z1 = Math.Round(zt,2),
                            U0 = Math.Round(pk.Au*bx+pk.Bu,1), V0 = Math.Round(pk.Av*by+pk.Bv,1),
                            U1 = Math.Round(pk.Au*tx+pk.Bu,1), V1 = Math.Round(pk.Av*ty+pk.Bv,1),
                            Kind = 3, Param = Math.Round(Math.Abs(zt - zb), 1)
                        });
                    }
                }
            }
        }

        // 10B. Drop, Jump/Mantle Ledge, and Horizontal Gap-Jump Links (intra-pocket real 3D Z!)
        {
            var directPortalPairs = new HashSet<long>();
            for (int ei = 0; ei < res.Edges.Count; ei++) {
                int lo = Math.Min(res.Edges[ei].PA, res.Edges[ei].PB), hi = Math.Max(res.Edges[ei].PA, res.Edges[ei].PB);
                directPortalPairs.Add(((long)lo << 24) | (uint)hi);
            }
            // Deduplicate links per (fromCell, toCell, kind, 4m spatial bucket) keeping lowest-param / cleanest jump/drop!
            var bestLinkByKey = new Dictionary<long, NavLink3D>();
            int maxDropScan = Math.Max(2, (int)Math.Round(1.4 / cs));
            int maxGapScan  = Math.Max(6, (int)Math.Round(5.0 / cs)); // up to 5.0m horizontal jump gap
            int stride = Math.Max(3, (int)Math.Round(1.2 / cs)); // sample ledge borders every ~1.2m
            for (int i = 0; i < activeIds.Count; i += stride) {
                var s = openSpans[activeIds[i]];
                if (s.PolyId < 0) continue;
                int sPk = res.Polys[s.PolyId].PocketIdx;
                // Only inspect spans sitting on an open ledge boundary (at least one missing cardinal neighbor!)
                for (int dir = 0; dir < 4; dir++) {
                    int hasN = (dir == 0) ? s.N0 : ((dir == 1) ? s.N1 : ((dir == 2) ? s.N2 : s.N3));
                    if (hasN >= 0) continue;
                    // Probe outward 2..maxDropScan voxels for a walkable polygon below (drop) or slightly above (jump/mantle)
                    for (int step = 2; step <= maxDropScan; step++) {
                        int nx = s.Gx + dxs[dir] * step, ny = s.Gy + dys[dir] * step;
                        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) break;
                        int oi = openHead[ny * cols + nx];
                        while (oi >= 0) {
                            var tgt = openSpans[oi];
                            if (!tgt.Eroded && tgt.PolyId >= 0 && tgt.PolyId != s.PolyId && res.Polys[tgt.PolyId].PocketIdx == sPk) {
                                double dzM = (tgt.ZFloor - s.ZFloor) * Z_TICK;
                                // One-Way Drop (real ledge drop >= 1.6m down, NOT tiny 0.8m stair/altar curbs!)
                                int pACell = res.Polys[s.PolyId].CellId, pBCell = res.Polys[tgt.PolyId].CellId;
                                bool linkSealedDrop = IsOffMeshLinkBlocked(pACell, pBCell, rawCellAdj, rawCellAdjSet, sealedPairs);
                                if (!linkSealedDrop && dzM <= -1.6 && dzM >= -55.0) {
                                    long ck = (((long)(pACell & 0xFFFFF) << 24) | ((uint)(pBCell & 0xFFFFF) << 4) | 2u);
                                    if (!bestLinkByKey.ContainsKey(ck) && HasArcClearance(colHead, solidPool, cols, s.Gx, s.Gy, dxs[dir], dys[dir], step, tgt.ZFloor, s.ZFloor, false)) {
                                        double x0 = ox + (s.Gx + 0.5)*cs, y0 = oy + (s.Gy + 0.5)*cs, z0 = isPocketRemappedZ ? pockets[sPk].PocketZ : FromTick(s.ZFloor, zOrig);
                                        double x1 = ox + (tgt.Gx + 0.5)*cs, y1 = oy + (tgt.Gy + 0.5)*cs, z1 = isPocketRemappedZ ? pockets[sPk].PocketZ : FromTick(tgt.ZFloor, zOrig);
                                        bestLinkByKey[ck] = new NavLink3D {
                                            PA = s.PolyId, PB = tgt.PolyId,
                                            X0 = Math.Round(x0,2), Y0 = Math.Round(y0,2), Z0 = Math.Round(z0,2),
                                            X1 = Math.Round(x1,2), Y1 = Math.Round(y1,2), Z1 = Math.Round(z1,2),
                                            Kind = 2, Param = Math.Round(-dzM, 1)
                                        };
                                    }
                                    // Reverse Jump/Mantle back up if within max DDO Jump 40 + Mantle (1.2m..5.4m)!
                                    if (-dzM >= 1.2 && -dzM <= 5.4) {
                                        int minJ = MinJumpSkillForGap(step * cs, -dzM);
                                        long jck = (((long)(pBCell & 0xFFFFF) << 24) | ((uint)(pACell & 0xFFFFF) << 4) | 1u);
                                        NavLink3D prevL;
                                        if ((!bestLinkByKey.TryGetValue(jck, out prevL) || minJ < prevL.Param)
                                            && HasArcClearance(colHead, solidPool, cols, s.Gx, s.Gy, dxs[dir], dys[dir], step, tgt.ZFloor, s.ZFloor, true)) {
                                            double x0 = ox + (tgt.Gx + 0.5)*cs, y0 = oy + (tgt.Gy + 0.5)*cs, z0 = isPocketRemappedZ ? pockets[sPk].PocketZ : FromTick(tgt.ZFloor, zOrig);
                                            double x1 = ox + (s.Gx + 0.5)*cs, y1 = oy + (s.Gy + 0.5)*cs, z1 = isPocketRemappedZ ? pockets[sPk].PocketZ : FromTick(s.ZFloor, zOrig);
                                            bestLinkByKey[jck] = new NavLink3D {
                                                PA = tgt.PolyId, PB = s.PolyId,
                                                X0 = Math.Round(x0,2), Y0 = Math.Round(y0,2), Z0 = Math.Round(z0,2),
                                                X1 = Math.Round(x1,2), Y1 = Math.Round(y1,2), Z1 = Math.Round(z1,2),
                                                Kind = 1, Param = minJ
                                            };
                                        }
                                    }
                                }
                            }
                            oi = tgt.NextInCol;
                        }
                    }

                    // Horizontal Open-Gap Jump Scan (jumping across chasms/pipes/water/lava 1.2m..5.0m wide!)
                    bool gapOpen = true;
                    for (int step = 1; step <= maxGapScan && gapOpen; step++) {
                        int nx = s.Gx + dxs[dir] * step, ny = s.Gy + dys[dir] * step;
                        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) break;
                        if (!HasColumnClearance(colHead, solidPool, cols, nx, ny, (short)(s.ZFloor + 4), (short)(s.ZFloor + 22))) {
                            gapOpen = false; break;
                        }
                        bool hasGroundHere = false;
                        int oi = openHead[ny * cols + nx];
                        while (oi >= 0) {
                            var tgt = openSpans[oi];
                            if (!tgt.Eroded && tgt.PolyId >= 0 && res.Polys[tgt.PolyId].PocketIdx == sPk) {
                                int dzT = tgt.ZFloor - s.ZFloor;
                                if (Math.Abs(dzT) <= 6 && tgt.Area == 0) hasGroundHere = true;
                                if (step * cs >= 1.2 && tgt.PolyId != s.PolyId && dzT >= -25 && dzT <= 25 && tgt.Area == 0) {
                                    int pACellG = res.Polys[s.PolyId].CellId, pBCellG = res.Polys[tgt.PolyId].CellId;
                                    if (IsOffMeshLinkBlocked(pACellG, pBCellG, rawCellAdj, rawCellAdjSet, sealedPairs)) {
                                        gapOpen = false; break;
                                    }
                                    int lo = Math.Min(s.PolyId, tgt.PolyId), hi = Math.Max(s.PolyId, tgt.PolyId);
                                    if (!directPortalPairs.Contains(((long)lo << 24) | (uint)hi)) {
                                        double dzM = dzT * Z_TICK;
                                        int minJ = MinJumpSkillForGap(step * cs, dzM);
                                        long jck = (((long)(pACellG & 0xFFFFF) << 24) | ((uint)(pBCellG & 0xFFFFF) << 4) | 5u);
                                        NavLink3D prevL;
                                        if (!bestLinkByKey.TryGetValue(jck, out prevL) || minJ < prevL.Param) {
                                            double x0 = ox + (s.Gx + 0.5)*cs, y0 = oy + (s.Gy + 0.5)*cs, z0 = isPocketRemappedZ ? pockets[sPk].PocketZ : FromTick(s.ZFloor, zOrig);
                                            double x1 = ox + (tgt.Gx + 0.5)*cs, y1 = oy + (tgt.Gy + 0.5)*cs, z1 = isPocketRemappedZ ? pockets[sPk].PocketZ : FromTick(tgt.ZFloor, zOrig);
                                            bestLinkByKey[jck] = new NavLink3D {
                                                PA = s.PolyId, PB = tgt.PolyId,
                                                X0 = Math.Round(x0,2), Y0 = Math.Round(y0,2), Z0 = Math.Round(z0,2),
                                                X1 = Math.Round(x1,2), Y1 = Math.Round(y1,2), Z1 = Math.Round(z1,2),
                                                Kind = 1, Param = minJ
                                            };
                                            gapOpen = false; break;
                                        }
                                    }
                                }
                            }
                            oi = tgt.NextInCol;
                        }
                        if (hasGroundHere) { gapOpen = false; break; }
                    }
                }
            }
            foreach (var kv in bestLinkByKey) res.Links.Add(kv.Value);
        }

        // 10C. Synthesize walkable deck chain for The Crucible's 9-cell Collapsing Bridge
        // (dynamic breakable panels have 0 static Env01 floor polys, forcing paths underwater/around).
        // Placed AFTER Step 9B & 10B so zero vertical links can bleed to submerged cells below (z <= -113).
        {
            int[] cruBridgeCells = new int[] { 240, 207, 206, 205, 208, 215, 218, 221, 241 };
            HashSet<int> p291Set = null, p289Set = null;
            bool hasCruEndpoints = polysByCell.TryGetValue(291, out p291Set) && p291Set.Count > 0
                                && polysByCell.TryGetValue(289, out p289Set) && p289Set.Count > 0;
            if (hasCruEndpoints && cellCenterMap.ContainsKey(291) && cellCenterMap.ContainsKey(289)) {
                double[] pos291 = cellCenterMap[291];
                double[] pos289 = cellCenterMap[289];
                bool allCruEmptyAndAtDeck = Math.Abs(pos291[2] - (-105.0)) <= 6.0 && Math.Abs(pos289[2] - (-105.0)) <= 6.0;
                for (int bi = 0; bi < cruBridgeCells.Length && allCruEmptyAndAtDeck; bi++) {
                    int bc = cruBridgeCells[bi];
                    if (polysByCell.ContainsKey(bc) && polysByCell[bc].Count > 0) allCruEmptyAndAtDeck = false;
                    else if (!cellCenterMap.ContainsKey(bc)) allCruEmptyAndAtDeck = false;
                    else if (Math.Abs(cellCenterMap[bc][2] - (-105.0)) > 6.0) allCruEmptyAndAtDeck = false;
                }
                if (allCruEmptyAndAtDeck) {
                    int refPid = -1;
                    foreach (int pid in p291Set) { refPid = pid; break; }
                    int deckPocketIdx = res.Polys[refPid].PocketIdx;
                    var deckPk = pockets[deckPocketIdx];
                    int[] bridgePids = new int[cruBridgeCells.Length];
                    for (int bi = 0; bi < cruBridgeCells.Length; bi++) {
                        int bc = cruBridgeCells[bi];
                        double[] bPos = cellCenterMap[bc];
                        double bx = bPos[0], by = bPos[1], bz = -105.0;
                        int gx0 = (int)Math.Round((bx - ox) / cs) - 2;
                        int gy0 = (int)Math.Round((by - oy) / cs) - 2;
                        int gx1 = gx0 + 3, gy1 = gy0 + 3;
                        double wx0 = ox + gx0 * cs, wy0 = oy + gy0 * cs;
                        double wx1 = ox + (gx1 + 1) * cs, wy1 = oy + (gy1 + 1) * cs;
                        int bPid = res.Polys.Count;
                        res.Polys.Add(new NavPoly3D {
                            Id = bPid,
                            Gx0 = gx0, Gy0 = gy0, Gx1 = gx1, Gy1 = gy1,
                            X0 = Math.Round(wx0, 2), Y0 = Math.Round(wy0, 2),
                            X1 = Math.Round(wx1, 2), Y1 = Math.Round(wy1, 2),
                            Z00 = bz, Z10 = bz, Z01 = bz, Z11 = bz,
                            U0 = Math.Round(deckPk.Au * wx0 + deckPk.Bu, 1), V0 = Math.Round(deckPk.Av * wy0 + deckPk.Bv, 1),
                            U1 = Math.Round(deckPk.Au * wx1 + deckPk.Bu, 1), V1 = Math.Round(deckPk.Av * wy1 + deckPk.Bv, 1),
                            CellId = bc, Area = 0, PocketIdx = deckPocketIdx
                        });
                        bridgePids[bi] = bPid;
                    }
                    Action<int, int> addBridgeEdge = (int pa, int pb) => {
                        var polyA = res.Polys[pa]; var polyB = res.Polys[pb];
                        double ax = 0.5 * (polyA.X0 + polyA.X1), ay = 0.5 * (polyA.Y0 + polyA.Y1);
                        double bx = 0.5 * (polyB.X0 + polyB.X1), by = 0.5 * (polyB.Y0 + polyB.Y1);
                        double mx = 0.5 * (ax + bx), my = 0.5 * (ay + by), mz = -105.0;
                        double dx = bx - ax, dy = by - ay, dl = Math.Sqrt(dx * dx + dy * dy);
                        double px = (dl > 1e-4) ? (-dy / dl) * 0.30 : 0.30;
                        double py = (dl > 1e-4) ? ( dx / dl) * 0.30 : 0.0;
                        double x0 = mx - px, y0 = my - py, x1 = mx + px, y1 = my + py;
                        long bck = ((long)Math.Min(polyA.CellId, polyB.CellId) << 32) | (uint)Math.Max(polyA.CellId, polyB.CellId);
                        int bDoorIdx = -1;
                        doorByPair.TryGetValue(bck, out bDoorIdx);
                        res.Edges.Add(new NavPortal3D {
                            PA = pa, PB = pb,
                            X0 = Math.Round(x0, 2), Y0 = Math.Round(y0, 2), Z0 = mz,
                            X1 = Math.Round(x1, 2), Y1 = Math.Round(y1, 2), Z1 = mz,
                            U0 = Math.Round(deckPk.Au * x0 + deckPk.Bu, 1), V0 = Math.Round(deckPk.Av * y0 + deckPk.Bv, 1),
                            U1 = Math.Round(deckPk.Au * x1 + deckPk.Bu, 1), V1 = Math.Round(deckPk.Av * y1 + deckPk.Bv, 1),
                            DoorIdx = bDoorIdx, IsBridge = true
                        });
                    };
                    Func<HashSet<int>, int, int> findNearestPoly = (HashSet<int> cSet, int targetPid) => {
                        var tPoly = res.Polys[targetPid];
                        double tx = 0.5 * (tPoly.X0 + tPoly.X1), ty = 0.5 * (tPoly.Y0 + tPoly.Y1);
                        int bestId = -1; double bestD2 = 1e18;
                        foreach (int cid in cSet) {
                            var cp = res.Polys[cid];
                            double cx = Math.Max(cp.X0, Math.Min(cp.X1, tx));
                            double cy = Math.Max(cp.Y0, Math.Min(cp.Y1, ty));
                            double d2 = (cx - tx) * (cx - tx) + (cy - ty) * (cy - ty);
                            if (d2 < bestD2) { bestD2 = d2; bestId = cid; }
                        }
                        return bestId;
                    };
                    int p291Near = findNearestPoly(p291Set, bridgePids[0]);
                    if (p291Near >= 0) addBridgeEdge(p291Near, bridgePids[0]);
                    // Connect c292 <-> c240 gated by gate_bridge_south (4:0xCB, opened by shortcut lever 4:0x11A at c292)
                    HashSet<int> p292Set = null;
                    if (polysByCell.TryGetValue(292, out p292Set) && p292Set.Count > 0) {
                        int p292Near = findNearestPoly(p292Set, bridgePids[0]);
                        if (p292Near >= 0) addBridgeEdge(p292Near, bridgePids[0]);
                    }
                    for (int bi = 0; bi < bridgePids.Length - 1; bi++) {
                        addBridgeEdge(bridgePids[bi], bridgePids[bi + 1]);
                    }
                    int p289Near = findNearestPoly(p289Set, bridgePids[bridgePids.Length - 1]);
                    if (p289Near >= 0) addBridgeEdge(bridgePids[bridgePids.Length - 1], p289Near);

                    // Also bridge Crucible's single missing corridor cell c217 (30, 270, -115) connecting c216 <-> c217 <-> c220
                    // so the Maze Exit (c38 -> c307 -> c200 -> c216 -> c217 -> c220 -> c306 -> c310 -> c39 -> c8) reaches Test of Agility cleanly!
                    HashSet<int> p216Set = null, p220Set = null;
                    if (!polysByCell.ContainsKey(217)
                        && cellCenterMap.ContainsKey(217)
                        && polysByCell.TryGetValue(216, out p216Set) && p216Set.Count > 0
                        && polysByCell.TryGetValue(220, out p220Set) && p220Set.Count > 0) {
                        double[] b217 = cellCenterMap[217];
                        if (Math.Abs(b217[2] - (-115.0)) <= 4.0) {
                            double bx = b217[0], by = b217[1], bz = -115.0;
                            int gx0 = (int)Math.Round((bx - ox) / cs) - 2;
                            int gy0 = (int)Math.Round((by - oy) / cs) - 2;
                            int gx1 = gx0 + 3, gy1 = gy0 + 3;
                            double wx0 = ox + gx0 * cs, wy0 = oy + gy0 * cs;
                            double wx1 = ox + (gx1 + 1) * cs, wy1 = oy + (gy1 + 1) * cs;
                            int p217 = res.Polys.Count;
                            res.Polys.Add(new NavPoly3D {
                                Id = p217,
                                Gx0 = gx0, Gy0 = gy0, Gx1 = gx1, Gy1 = gy1,
                                X0 = Math.Round(wx0, 2), Y0 = Math.Round(wy0, 2),
                                X1 = Math.Round(wx1, 2), Y1 = Math.Round(wy1, 2),
                                Z00 = bz, Z10 = bz, Z01 = bz, Z11 = bz,
                                U0 = Math.Round(deckPk.Au * wx0 + deckPk.Bu, 1), V0 = Math.Round(deckPk.Av * wy0 + deckPk.Bv, 1),
                                U1 = Math.Round(deckPk.Au * wx1 + deckPk.Bu, 1), V1 = Math.Round(deckPk.Av * wy1 + deckPk.Bv, 1),
                                CellId = 217, Area = 0, PocketIdx = deckPocketIdx
                            });
                            Action<int, int> addMidEdge = (int pa, int pb) => {
                                var polyA = res.Polys[pa]; var polyB = res.Polys[pb];
                                double ax = 0.5 * (polyA.X0 + polyA.X1), ay = 0.5 * (polyA.Y0 + polyA.Y1);
                                double ex = 0.5 * (polyB.X0 + polyB.X1), ey = 0.5 * (polyB.Y0 + polyB.Y1);
                                double mx = 0.5 * (ax + ex), my = 0.5 * (ay + ey);
                                double dx = ex - ax, dy = ey - ay, dl = Math.Sqrt(dx * dx + dy * dy);
                                double px = (dl > 1e-4) ? (-dy / dl) * 0.30 : 0.30;
                                double py = (dl > 1e-4) ? ( dx / dl) * 0.30 : 0.0;
                                double x0 = mx - px, y0 = my - py, x1 = mx + px, y1 = my + py;
                                res.Edges.Add(new NavPortal3D {
                                    PA = pa, PB = pb,
                                    X0 = Math.Round(x0, 2), Y0 = Math.Round(y0, 2), Z0 = bz,
                                    X1 = Math.Round(x1, 2), Y1 = Math.Round(y1, 2), Z1 = bz,
                                    U0 = Math.Round(deckPk.Au * x0 + deckPk.Bu, 1), V0 = Math.Round(deckPk.Av * y0 + deckPk.Bv, 1),
                                    U1 = Math.Round(deckPk.Au * x1 + deckPk.Bu, 1), V1 = Math.Round(deckPk.Av * y1 + deckPk.Bv, 1),
                                    DoorIdx = -1, IsBridge = true
                                });
                            };
                            int p216Near = findNearestPoly(p216Set, p217);
                            int p220Near = findNearestPoly(p220Set, p217);
                            if (p216Near >= 0) addMidEdge(p216Near, p217);
                            if (p220Near >= 0) addMidEdge(p217, p220Near);
                        }
                    }

                    // Synthesize Upper Maze Catwalk (Z = -100.0) connecting c287 -> c174..c150 -> c288 -> c44
                    // (narrow wall-top walkway erodes to 0 polys between c287 and c44; fresh quad for c152 avoids stray drop polys)
                    {
                        int[] catwalkCells = new int[] { 174, 155, 154, 153, 152, 151, 150, 288 };
                        HashSet<int> p287Set = null, p44Set = null;
                        bool hasCatEndpoints = polysByCell.TryGetValue(287, out p287Set) && p287Set.Count > 0
                                            && polysByCell.TryGetValue(44, out p44Set) && p44Set.Count > 0;
                        bool allCatAtZ = hasCatEndpoints;
                        for (int ci = 0; ci < catwalkCells.Length && allCatAtZ; ci++) {
                            int cc = catwalkCells[ci];
                            if (!cellCenterMap.ContainsKey(cc) || Math.Abs(cellCenterMap[cc][2] - (-100.0)) > 6.0) allCatAtZ = false;
                        }
                        if (allCatAtZ) {
                            int[] catPids = new int[catwalkCells.Length];
                            for (int ci = 0; ci < catwalkCells.Length; ci++) {
                                int cc = catwalkCells[ci];
                                double[] cPos = cellCenterMap[cc];
                                double cx = cPos[0], cy = cPos[1], cz = -100.0;
                                int gx0 = (int)Math.Round((cx - ox) / cs) - 2;
                                int gy0 = (int)Math.Round((cy - oy) / cs) - 2;
                                int gx1 = gx0 + 3, gy1 = gy0 + 3;
                                double wx0 = ox + gx0 * cs, wy0 = oy + gy0 * cs;
                                double wx1 = ox + (gx1 + 1) * cs, wy1 = oy + (gy1 + 1) * cs;
                                int cPid = res.Polys.Count;
                                res.Polys.Add(new NavPoly3D {
                                    Id = cPid,
                                    Gx0 = gx0, Gy0 = gy0, Gx1 = gx1, Gy1 = gy1,
                                    X0 = Math.Round(wx0, 2), Y0 = Math.Round(wy0, 2),
                                    X1 = Math.Round(wx1, 2), Y1 = Math.Round(wy1, 2),
                                    Z00 = cz, Z10 = cz, Z01 = cz, Z11 = cz,
                                    U0 = Math.Round(deckPk.Au * wx0 + deckPk.Bu, 1), V0 = Math.Round(deckPk.Av * wy0 + deckPk.Bv, 1),
                                    U1 = Math.Round(deckPk.Au * wx1 + deckPk.Bu, 1), V1 = Math.Round(deckPk.Av * wy1 + deckPk.Bv, 1),
                                    CellId = cc, Area = 0, PocketIdx = deckPocketIdx
                                });
                                catPids[ci] = cPid;
                            }
                            Action<int, int> addCatEdge = (int pa, int pb) => {
                                var polyA = res.Polys[pa]; var polyB = res.Polys[pb];
                                double ax = 0.5 * (polyA.X0 + polyA.X1), ay = 0.5 * (polyA.Y0 + polyA.Y1);
                                double ex = 0.5 * (polyB.X0 + polyB.X1), ey = 0.5 * (polyB.Y0 + polyB.Y1);
                                double mx = 0.5 * (ax + ex), my = 0.5 * (ay + ey), mz = -100.0;
                                double dx = ex - ax, dy = ey - ay, dl = Math.Sqrt(dx * dx + dy * dy);
                                double px = (dl > 1e-4) ? (-dy / dl) * 0.30 : 0.30;
                                double py = (dl > 1e-4) ? ( dx / dl) * 0.30 : 0.0;
                                double x0 = mx - px, y0 = my - py, x1 = mx + px, y1 = my + py;
                                long cck = ((long)Math.Min(polyA.CellId, polyB.CellId) << 32) | (uint)Math.Max(polyA.CellId, polyB.CellId);
                                int cDoorIdx = -1;
                                doorByPair.TryGetValue(cck, out cDoorIdx);
                                res.Edges.Add(new NavPortal3D {
                                    PA = pa, PB = pb,
                                    X0 = Math.Round(x0, 2), Y0 = Math.Round(y0, 2), Z0 = mz,
                                    X1 = Math.Round(x1, 2), Y1 = Math.Round(y1, 2), Z1 = mz,
                                    U0 = Math.Round(deckPk.Au * x0 + deckPk.Bu, 1), V0 = Math.Round(deckPk.Av * y0 + deckPk.Bv, 1),
                                    U1 = Math.Round(deckPk.Au * x1 + deckPk.Bu, 1), V1 = Math.Round(deckPk.Av * y1 + deckPk.Bv, 1),
                                    DoorIdx = cDoorIdx, IsBridge = true
                                });
                            };
                            int p287Near = findNearestPoly(p287Set, catPids[0]);
                            if (p287Near >= 0) addCatEdge(p287Near, catPids[0]);
                            for (int ci = 0; ci < catPids.Length - 1; ci++) {
                                addCatEdge(catPids[ci], catPids[ci + 1]);
                            }
                            int p44Near = findNearestPoly(p44Set, catPids[catPids.Length - 1]);
                            if (p44Near >= 0) addCatEdge(catPids[catPids.Length - 1], p44Near);

                            // Also synthesize Western Upper Maze Catwalk rim (c174 <-> c156..c164 <-> c150) for NW Blue (c157) & SW Green (c161) puzzle wheels!
                            int[] westCatwalkCells = new int[] { 156, 157, 158, 159, 160, 161, 162, 163, 164 };
                            bool allWestAtZ = true;
                            for (int wi = 0; wi < westCatwalkCells.Length && allWestAtZ; wi++) {
                                int wc = westCatwalkCells[wi];
                                if (!cellCenterMap.ContainsKey(wc) || Math.Abs(cellCenterMap[wc][2] - (-100.0)) > 6.0) allWestAtZ = false;
                            }
                            if (allWestAtZ) {
                                int[] westPids = new int[westCatwalkCells.Length];
                                for (int wi = 0; wi < westCatwalkCells.Length; wi++) {
                                    int wc = westCatwalkCells[wi];
                                    double[] wPos = cellCenterMap[wc];
                                    double wx = wPos[0], wy = wPos[1], wz = -100.0;
                                    int wgx0 = (int)Math.Round((wx - ox) / cs) - 2;
                                    int wgy0 = (int)Math.Round((wy - oy) / cs) - 2;
                                    int wgx1 = wgx0 + 3, wgy1 = wgy0 + 3;
                                    double wwx0 = ox + wgx0 * cs, wwy0 = oy + wgy0 * cs;
                                    double wwx1 = ox + (wgx1 + 1) * cs, wwy1 = oy + (wgy1 + 1) * cs;
                                    int wPid = res.Polys.Count;
                                    res.Polys.Add(new NavPoly3D {
                                        Id = wPid,
                                        Gx0 = wgx0, Gy0 = wgy0, Gx1 = wgx1, Gy1 = wgy1,
                                        X0 = Math.Round(wwx0, 2), Y0 = Math.Round(wwy0, 2),
                                        X1 = Math.Round(wwx1, 2), Y1 = Math.Round(wwy1, 2),
                                        Z00 = wz, Z10 = wz, Z01 = wz, Z11 = wz,
                                        U0 = Math.Round(deckPk.Au * wwx0 + deckPk.Bu, 1), V0 = Math.Round(deckPk.Av * wwy0 + deckPk.Bv, 1),
                                        U1 = Math.Round(deckPk.Au * wwx1 + deckPk.Bu, 1), V1 = Math.Round(deckPk.Av * wwy1 + deckPk.Bv, 1),
                                        CellId = wc, Area = 0, PocketIdx = deckPocketIdx
                                    });
                                    westPids[wi] = wPid;
                                }
                                addCatEdge(catPids[0], westPids[0]); // c174 <-> c156
                                for (int wi = 0; wi < westPids.Length - 1; wi++) {
                                    addCatEdge(westPids[wi], westPids[wi + 1]); // c156..c164
                                }
                                addCatEdge(westPids[westPids.Length - 1], catPids[6]); // c164 <-> c150 (leave c288 sealed behind door_puzzle_wheels)
                            }
                        }
                    }

                    // Synthesize Cutscene 3 -> Swim Pool ledge drop (c293 -> c15 -> one-way drop into c18 at z = -115)
                    {
                        HashSet<int> p293Set = null, p18Set = null;
                        if (!polysByCell.ContainsKey(15)
                            && cellCenterMap.ContainsKey(15)
                            && Math.Abs(cellCenterMap[15][2] - (-105.0)) <= 6.0
                            && polysByCell.TryGetValue(293, out p293Set) && p293Set.Count > 0
                            && polysByCell.TryGetValue(18, out p18Set) && p18Set.Count > 0) {
                            double[] b15 = cellCenterMap[15];
                            double bx = b15[0], by = b15[1], bz = -105.0;
                            int gx0 = (int)Math.Round((bx - ox) / cs) - 2;
                            int gy0 = (int)Math.Round((by - oy) / cs) - 2;
                            int gx1 = gx0 + 3, gy1 = gy0 + 3;
                            double wx0 = ox + gx0 * cs, wy0 = oy + gy0 * cs;
                            double wx1 = ox + (gx1 + 1) * cs, wy1 = oy + (gy1 + 1) * cs;
                            int p15 = res.Polys.Count;
                            res.Polys.Add(new NavPoly3D {
                                Id = p15,
                                Gx0 = gx0, Gy0 = gy0, Gx1 = gx1, Gy1 = gy1,
                                X0 = Math.Round(wx0, 2), Y0 = Math.Round(wy0, 2),
                                X1 = Math.Round(wx1, 2), Y1 = Math.Round(wy1, 2),
                                Z00 = bz, Z10 = bz, Z01 = bz, Z11 = bz,
                                U0 = Math.Round(deckPk.Au * wx0 + deckPk.Bu, 1), V0 = Math.Round(deckPk.Av * wy0 + deckPk.Bv, 1),
                                U1 = Math.Round(deckPk.Au * wx1 + deckPk.Bu, 1), V1 = Math.Round(deckPk.Av * wy1 + deckPk.Bv, 1),
                                CellId = 15, Area = 0, PocketIdx = deckPocketIdx
                            });
                            int p293Near = findNearestPoly(p293Set, p15);
                            if (p293Near >= 0) {
                                var polyA = res.Polys[p293Near]; var polyB = res.Polys[p15];
                                double ax = 0.5 * (polyA.X0 + polyA.X1), ay = 0.5 * (polyA.Y0 + polyA.Y1);
                                double ex = 0.5 * (polyB.X0 + polyB.X1), ey = 0.5 * (polyB.Y0 + polyB.Y1);
                                double mx = 0.5 * (ax + ex), my = 0.5 * (ay + ey);
                                double dx = ex - ax, dy = ey - ay, dl = Math.Sqrt(dx * dx + dy * dy);
                                double px = (dl > 1e-4) ? (-dy / dl) * 0.30 : 0.30;
                                double py = (dl > 1e-4) ? ( dx / dl) * 0.30 : 0.0;
                                double x0 = mx - px, y0 = my - py, x1 = mx + px, y1 = my + py;
                                res.Edges.Add(new NavPortal3D {
                                    PA = p293Near, PB = p15,
                                    X0 = Math.Round(x0, 2), Y0 = Math.Round(y0, 2), Z0 = bz,
                                    X1 = Math.Round(x1, 2), Y1 = Math.Round(y1, 2), Z1 = bz,
                                    U0 = Math.Round(deckPk.Au * x0 + deckPk.Bu, 1), V0 = Math.Round(deckPk.Av * y0 + deckPk.Bv, 1),
                                    U1 = Math.Round(deckPk.Au * x1 + deckPk.Bu, 1), V1 = Math.Round(deckPk.Av * y1 + deckPk.Bv, 1),
                                    DoorIdx = -1, IsBridge = true
                                });
                            }
                            int p18Near = findNearestPoly(p18Set, p15);
                            if (p18Near >= 0) {
                                var p18Poly = res.Polys[p18Near];
                                double tx = 0.5 * (p18Poly.X0 + p18Poly.X1);
                                double ty = 0.5 * (p18Poly.Y0 + p18Poly.Y1);
                                double tz = 0.25 * (p18Poly.Z00 + p18Poly.Z10 + p18Poly.Z01 + p18Poly.Z11);
                                res.Links.Add(new NavLink3D {
                                    PA = p15, PB = p18Near,
                                    X0 = Math.Round(bx, 2), Y0 = Math.Round(by, 2), Z0 = bz,
                                    X1 = Math.Round(tx, 2), Y1 = Math.Round(ty, 2), Z1 = Math.Round(tz, 2),
                                    Kind = 2, Param = Math.Round(Math.Max(1.0, Math.Abs(bz - tz)), 1)
                                });
                            }
                        }
                    }

                    // Bridge split vertical underwater components inside flooded cells c30, c32, and c59 (bidirectional Kind = 6 swim shafts)
                    {
                        int[] splitSwimCells = new int[] { 30, 32, 59 };
                        foreach (int splitCid in splitSwimCells) {
                            HashSet<int> sSplit = null;
                            if (polysByCell.TryGetValue(splitCid, out sSplit) && sSplit.Count > 1) {
                                var adjSplit = new Dictionary<int, List<int>>();
                                foreach (int id in sSplit) adjSplit[id] = new List<int>(4);
                                foreach (var e in res.Edges) {
                                    if (sSplit.Contains(e.PA) && sSplit.Contains(e.PB)) {
                                        adjSplit[e.PA].Add(e.PB); adjSplit[e.PB].Add(e.PA);
                                    }
                                }
                                foreach (var lk in res.Links) {
                                    if (sSplit.Contains(lk.PA) && sSplit.Contains(lk.PB)) {
                                        adjSplit[lk.PA].Add(lk.PB);
                                        if (lk.Kind == 6 || lk.Kind == 3) adjSplit[lk.PB].Add(lk.PA);
                                    }
                                }
                                var compSplit = new List<List<int>>();
                                var visSplit = new HashSet<int>();
                                foreach (int id in sSplit) {
                                    if (!visSplit.Add(id)) continue;
                                    var cList = new List<int>(); var qq = new Queue<int>(); qq.Enqueue(id);
                                    while (qq.Count > 0) {
                                        int u = qq.Dequeue(); cList.Add(u);
                                        foreach (int v in adjSplit[u]) if (visSplit.Add(v)) qq.Enqueue(v);
                                    }
                                    compSplit.Add(cList);
                                }
                                for (int ci = 0; ci < compSplit.Count - 1; ci++) {
                                    int bestA = -1, bestB = -1; double bestD2 = 1e18;
                                    foreach (int ia in compSplit[0]) {
                                        var pa = res.Polys[ia];
                                        double ax = 0.5 * (pa.X0 + pa.X1), ay = 0.5 * (pa.Y0 + pa.Y1);
                                        foreach (int ib in compSplit[ci + 1]) {
                                            var pb = res.Polys[ib];
                                            double bx = 0.5 * (pb.X0 + pb.X1), by = 0.5 * (pb.Y0 + pb.Y1);
                                            double d2 = (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
                                            if (d2 < bestD2) { bestD2 = d2; bestA = ia; bestB = ib; }
                                        }
                                    }
                                    if (bestA >= 0 && bestB >= 0) {
                                        var pa = res.Polys[bestA]; var pb = res.Polys[bestB];
                                        double ax = 0.5 * (pa.X0 + pa.X1), ay = 0.5 * (pa.Y0 + pa.Y1);
                                        double az = 0.25 * (pa.Z00 + pa.Z10 + pa.Z01 + pa.Z11);
                                        double bx = 0.5 * (pb.X0 + pb.X1), by = 0.5 * (pb.Y0 + pb.Y1);
                                        double bz = 0.25 * (pb.Z00 + pb.Z10 + pb.Z01 + pb.Z11);
                                        res.Links.Add(new NavLink3D {
                                            PA = bestA, PB = bestB,
                                            X0 = Math.Round(ax, 2), Y0 = Math.Round(ay, 2), Z0 = Math.Round(az, 2),
                                            X1 = Math.Round(bx, 2), Y1 = Math.Round(by, 2), Z1 = Math.Round(bz, 2),
                                            Kind = 6, Param = Math.Round(Math.Abs(az - bz), 1)
                                        });
                                    }
                                }
                            }
                        }
                    }

                    // Synthesize East Swim South Alcove c61 (150, 300, -115) for Gold Key Locked Chest (4:0x0A6)
                    // Connected ONLY to c60 via bidirectional Kind=6 swim shaft (honors lever_current fan valve; never links to c64!)
                    {
                        HashSet<int> p60Set = null;
                        if (!polysByCell.ContainsKey(61)
                            && cellCenterMap.ContainsKey(61)
                            && Math.Abs(cellCenterMap[61][2] - (-115.0)) <= 6.0
                            && polysByCell.TryGetValue(60, out p60Set) && p60Set.Count > 0) {
                            double[] b61 = cellCenterMap[61];
                            double bx = b61[0], by = b61[1], bz = -115.0;
                            int gx0 = (int)Math.Round((bx - ox) / cs) - 2;
                            int gy0 = (int)Math.Round((by - oy) / cs) - 2;
                            int gx1 = gx0 + 3, gy1 = gy0 + 3;
                            double wx0 = ox + gx0 * cs, wy0 = oy + gy0 * cs;
                            double wx1 = ox + (gx1 + 1) * cs, wy1 = oy + (gy1 + 1) * cs;
                            int p61 = res.Polys.Count;
                            res.Polys.Add(new NavPoly3D {
                                Id = p61,
                                Gx0 = gx0, Gy0 = gy0, Gx1 = gx1, Gy1 = gy1,
                                X0 = Math.Round(wx0, 2), Y0 = Math.Round(wy0, 2),
                                X1 = Math.Round(wx1, 2), Y1 = Math.Round(wy1, 2),
                                Z00 = bz, Z10 = bz, Z01 = bz, Z11 = bz,
                                U0 = Math.Round(deckPk.Au * wx0 + deckPk.Bu, 1), V0 = Math.Round(deckPk.Av * wy0 + deckPk.Bv, 1),
                                U1 = Math.Round(deckPk.Au * wx1 + deckPk.Bu, 1), V1 = Math.Round(deckPk.Av * wy1 + deckPk.Bv, 1),
                                CellId = 61, Area = 0, PocketIdx = deckPocketIdx
                            });
                            int p60Near = findNearestPoly(p60Set, p61);
                            if (p60Near >= 0) {
                                var p60Poly = res.Polys[p60Near];
                                double ax = 0.5 * (p60Poly.X0 + p60Poly.X1);
                                double ay = 0.5 * (p60Poly.Y0 + p60Poly.Y1);
                                double az = 0.25 * (p60Poly.Z00 + p60Poly.Z10 + p60Poly.Z01 + p60Poly.Z11);
                                res.Links.Add(new NavLink3D {
                                    PA = p60Near, PB = p61,
                                    X0 = Math.Round(ax, 2), Y0 = Math.Round(ay, 2), Z0 = Math.Round(az, 2),
                                    X1 = Math.Round(bx, 2), Y1 = Math.Round(by, 2), Z1 = Math.Round(bz, 2),
                                    Kind = 6, Param = Math.Round(Math.Max(1.0, Math.Abs(az - bz)), 1)
                                });
                            }
                        }
                    }

                    // Bridge Crucible's Test of Endurance flooded chimney exit c24 <-> c18 (both z = -115)
                    // and the Arena West Gate corridor seam inside c98 (between its c99-side and c4-side polys; door_2 seals it until Arena victory!).
                    Action<int, int, double> bridgeNearestPair = (int ca, int cb, double mz) => {
                        HashSet<int> sa = null, sb = null;
                        if (!polysByCell.TryGetValue(ca, out sa) || sa.Count == 0) return;
                        if (!polysByCell.TryGetValue(cb, out sb) || sb.Count == 0) return;
                        int bestA = -1, bestB = -1; double bestD2 = 1e18;
                        foreach (int ia in sa) {
                            var pa = res.Polys[ia];
                            double ax = 0.5 * (pa.X0 + pa.X1), ay = 0.5 * (pa.Y0 + pa.Y1);
                            foreach (int ib in sb) {
                                var pb = res.Polys[ib];
                                double bx = 0.5 * (pb.X0 + pb.X1), by = 0.5 * (pb.Y0 + pb.Y1);
                                double d2 = (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
                                if (d2 < bestD2) { bestD2 = d2; bestA = ia; bestB = ib; }
                            }
                        }
                        if (bestA >= 0 && bestB >= 0) {
                            var pa = res.Polys[bestA]; var pb = res.Polys[bestB];
                            double mx = 0.25 * (pa.X0 + pa.X1 + pb.X0 + pb.X1);
                            double my = 0.25 * (pa.Y0 + pa.Y1 + pb.Y0 + pb.Y1);
                            res.Edges.Add(new NavPortal3D {
                                PA = bestA, PB = bestB,
                                X0 = Math.Round(mx - 0.3, 2), Y0 = Math.Round(my, 2), Z0 = mz,
                                X1 = Math.Round(mx + 0.3, 2), Y1 = Math.Round(my, 2), Z1 = mz,
                                U0 = Math.Round(deckPk.Au * (mx - 0.3) + deckPk.Bu, 1), V0 = Math.Round(deckPk.Av * my + deckPk.Bv, 1),
                                U1 = Math.Round(deckPk.Au * (mx + 0.3) + deckPk.Bu, 1), V1 = Math.Round(deckPk.Av * my + deckPk.Bv, 1),
                                DoorIdx = -1, IsBridge = true
                            });
                        }
                    };
                    // Bridge ALL polys inside c24 (flooded chimney connecting c17 <-> c24 <-> c18)
                    {
                        HashSet<int> s24 = null;
                        if (polysByCell.TryGetValue(24, out s24) && s24.Count > 1) {
                            var list24 = new List<int>(s24);
                            for (int i24 = 0; i24 < list24.Count - 1; i24++) {
                                var pa = res.Polys[list24[i24]]; var pb = res.Polys[list24[i24 + 1]];
                                double mx = 0.25 * (pa.X0 + pa.X1 + pb.X0 + pb.X1);
                                double my = 0.25 * (pa.Y0 + pa.Y1 + pb.Y0 + pb.Y1);
                                double mz = 0.5 * (pa.Z00 + pb.Z00);
                                res.Edges.Add(new NavPortal3D {
                                    PA = list24[i24], PB = list24[i24 + 1],
                                    X0 = Math.Round(mx - 0.3, 2), Y0 = Math.Round(my, 2), Z0 = Math.Round(mz, 2),
                                    X1 = Math.Round(mx + 0.3, 2), Y1 = Math.Round(my, 2), Z1 = Math.Round(mz, 2),
                                    U0 = Math.Round(deckPk.Au * (mx - 0.3) + deckPk.Bu, 1), V0 = Math.Round(deckPk.Av * my + deckPk.Bv, 1),
                                    U1 = Math.Round(deckPk.Au * (mx + 0.3) + deckPk.Bu, 1), V1 = Math.Round(deckPk.Av * my + deckPk.Bv, 1),
                                    DoorIdx = -1, IsBridge = true
                                });
                            }
                        }
                    }
                    bridgeNearestPair(24, 18, -115.0);
                    // Connect disconnected poly components inside c98 (Arena West Gate return; door_2 seals c98<->c4 and c98<->c99 until Arena victory!)
                    {
                        HashSet<int> s98 = null;
                        if (polysByCell.TryGetValue(98, out s98) && s98.Count > 1) {
                            var adj98 = new Dictionary<int, List<int>>();
                            foreach (int id in s98) adj98[id] = new List<int>(4);
                            foreach (var e in res.Edges) {
                                if (s98.Contains(e.PA) && s98.Contains(e.PB)) {
                                    adj98[e.PA].Add(e.PB); adj98[e.PB].Add(e.PA);
                                }
                            }
                            var comp98 = new List<List<int>>();
                            var vis98 = new HashSet<int>();
                            foreach (int id in s98) {
                                if (!vis98.Add(id)) continue;
                                var cList = new List<int>(); var qq = new Queue<int>(); qq.Enqueue(id);
                                while (qq.Count > 0) {
                                    int u = qq.Dequeue(); cList.Add(u);
                                    foreach (int v in adj98[u]) if (vis98.Add(v)) qq.Enqueue(v);
                                }
                                comp98.Add(cList);
                            }
                            for (int ci = 0; ci < comp98.Count - 1; ci++) {
                                int bestA = -1, bestB = -1; double bestD2 = 1e18;
                                foreach (int ia in comp98[0]) {
                                    var pa = res.Polys[ia];
                                    double ax = 0.5 * (pa.X0 + pa.X1), ay = 0.5 * (pa.Y0 + pa.Y1);
                                    foreach (int ib in comp98[ci + 1]) {
                                        var pb = res.Polys[ib];
                                        double bx = 0.5 * (pb.X0 + pb.X1), by = 0.5 * (pb.Y0 + pb.Y1);
                                        double d2 = (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
                                        if (d2 < bestD2) { bestD2 = d2; bestA = ia; bestB = ib; }
                                    }
                                }
                                if (bestA >= 0 && bestB >= 0) {
                                    var pa = res.Polys[bestA]; var pb = res.Polys[bestB];
                                    double mx = 0.25 * (pa.X0 + pa.X1 + pb.X0 + pb.X1);
                                    double my = 0.25 * (pa.Y0 + pa.Y1 + pb.Y0 + pb.Y1);
                                    double mz = 0.5 * (pa.Z00 + pb.Z00);
                                    res.Edges.Add(new NavPortal3D {
                                        PA = bestA, PB = bestB,
                                        X0 = Math.Round(mx - 0.3, 2), Y0 = Math.Round(my, 2), Z0 = Math.Round(mz, 2),
                                        X1 = Math.Round(mx + 0.3, 2), Y1 = Math.Round(my, 2), Z1 = Math.Round(mz, 2),
                                        U0 = Math.Round(deckPk.Au * (mx - 0.3) + deckPk.Bu, 1), V0 = Math.Round(deckPk.Av * my + deckPk.Bv, 1),
                                        U1 = Math.Round(deckPk.Au * (mx + 0.3) + deckPk.Bu, 1), V1 = Math.Round(deckPk.Av * my + deckPk.Bv, 1),
                                        DoorIdx = -1, IsBridge = true
                                    });
                                }
                            }
                        }
                    }

                    // Strip illegal swim links/edges piercing the solid rubble wall at Y=314.5 ({60,61} <-> {63,64})
                    Func<int, int, bool> crossesSwimWall = (int ca, int cb) =>
                        ((ca == 60 || ca == 61) && (cb == 63 || cb == 64)) ||
                        ((cb == 60 || cb == 61) && (ca == 63 || ca == 64));
                    res.Edges.RemoveAll(e => crossesSwimWall(res.Polys[e.PA].CellId, res.Polys[e.PB].CellId));
                    res.Links.RemoveAll(lk => crossesSwimWall(res.Polys[lk.PA].CellId, res.Polys[lk.PB].CellId));

                    // Convert c28 <-> c29 Kind=5 teleport link pair into a single bidirectional Kind=6 swim tunnel link
                    {
                        NavLink3D c28to29 = null;
                        for (int li = 0; li < res.Links.Count; li++) {
                            var lk = res.Links[li];
                            if (lk.Kind == 5 && res.Polys[lk.PA].CellId == 28 && res.Polys[lk.PB].CellId == 29) {
                                c28to29 = lk;
                                break;
                            }
                        }
                        res.Links.RemoveAll(lk => {
                            if (lk.Kind != 5) return false;
                            int ca = res.Polys[lk.PA].CellId, cb = res.Polys[lk.PB].CellId;
                            return (ca == 28 && cb == 29) || (ca == 29 && cb == 28);
                        });
                        if (c28to29 != null) {
                            double d3 = Math.Sqrt(
                                (c28to29.X1 - c28to29.X0) * (c28to29.X1 - c28to29.X0) +
                                (c28to29.Y1 - c28to29.Y0) * (c28to29.Y1 - c28to29.Y0) +
                                (c28to29.Z1 - c28to29.Z0) * (c28to29.Z1 - c28to29.Z0)
                            );
                            res.Links.Add(new NavLink3D {
                                PA = c28to29.PA, PB = c28to29.PB,
                                X0 = c28to29.X0, Y0 = c28to29.Y0, Z0 = c28to29.Z0,
                                X1 = c28to29.X1, Y1 = c28to29.Y1, Z1 = c28to29.Z1,
                                Kind = 6, Param = Math.Round(Math.Max(1.0, d3), 1)
                            });
                        }
                    }

                    // Add bidirectional Kind=6 underwater swim-up link c223 <-> c220 (flooded Chasm Pit water volume 1:0xBE)
                    {
                        HashSet<int> s223 = null, s220 = null;
                        if (polysByCell.TryGetValue(223, out s223) && s223.Count > 0
                            && polysByCell.TryGetValue(220, out s220) && s220.Count > 0) {
                            int best223 = -1, best220 = -1; double bestD2 = 1e18;
                            foreach (int ia in s223) {
                                var pa = res.Polys[ia];
                                double ax = 0.5 * (pa.X0 + pa.X1), ay = 0.5 * (pa.Y0 + pa.Y1);
                                foreach (int ib in s220) {
                                    var pb = res.Polys[ib];
                                    double bx = 0.5 * (pb.X0 + pb.X1), by = 0.5 * (pb.Y0 + pb.Y1);
                                    double d2 = (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
                                    if (d2 < bestD2) { bestD2 = d2; best223 = ia; best220 = ib; }
                                }
                            }
                            if (best223 >= 0 && best220 >= 0) {
                                var p223 = res.Polys[best223]; var p220 = res.Polys[best220];
                                double ax = 0.5 * (p223.X0 + p223.X1), ay = 0.5 * (p223.Y0 + p223.Y1);
                                double az = 0.25 * (p223.Z00 + p223.Z10 + p223.Z01 + p223.Z11);
                                double bx = 0.5 * (p220.X0 + p220.X1), by = 0.5 * (p220.Y0 + p220.Y1);
                                double bz = 0.25 * (p220.Z00 + p220.Z10 + p220.Z01 + p220.Z11);
                                res.Links.Add(new NavLink3D {
                                    PA = best223, PB = best220,
                                    X0 = Math.Round(ax, 2), Y0 = Math.Round(ay, 2), Z0 = Math.Round(az, 2),
                                    X1 = Math.Round(bx, 2), Y1 = Math.Round(by, 2), Z1 = Math.Round(bz, 2),
                                    Kind = 6, Param = Math.Round(Math.Max(1.0, Math.Abs(bz - az)), 1)
                                });
                            }
                        }
                    }
                }
            }
        }

        // 11. Lossless Dead-End Sliver Pruning (removes tiny degree-1 diagonal-wall stair teeth without touching connectivity, doors, links, or seeds!)
        int nP0 = res.Polys.Count;
        var protectedP = new bool[nP0];
        foreach (int sid in seedSpanIds) {
            int pid = openSpans[sid].PolyId;
            if (pid >= 0 && pid < nP0) protectedP[pid] = true;
        }
        foreach (var l in res.Links) {
            if (l.PA >= 0 && l.PA < nP0) protectedP[l.PA] = true;
            if (l.PB >= 0 && l.PB < nP0) protectedP[l.PB] = true;
        }
        foreach (var e in res.Edges) {
            if (e.DoorIdx >= 0 || e.IsBridge) {
                protectedP[e.PA] = true; protectedP[e.PB] = true;
            }
        }
        var removedP = new bool[nP0];
        var degP = new int[nP0];
        var adjP = new List<int>[nP0];
        for (int i = 0; i < nP0; i++) adjP[i] = new List<int>(4);
        foreach (var e in res.Edges) { adjP[e.PA].Add(e.PB); adjP[e.PB].Add(e.PA); degP[e.PA]++; degP[e.PB]++; }
        var pruneQ = new Queue<int>();
        for (int i = 0; i < nP0; i++) {
            var p = res.Polys[i];
            double wM = (p.Gx1 - p.Gx0 + 1) * cs, hM = (p.Gy1 - p.Gy0 + 1) * cs;
            double areaM2 = wM * hM;
            if (!protectedP[i] && degP[i] <= 1 && (areaM2 <= 4.0 || Math.Min(wM, hM) <= 0.61)) {
                pruneQ.Enqueue(i);
            }
        }
        int prunedCnt = 0;
        while (pruneQ.Count > 0) {
            int u = pruneQ.Dequeue();
            if (removedP[u] || protectedP[u] || degP[u] > 1) continue;
            removedP[u] = true; prunedCnt++;
            foreach (int v in adjP[u]) {
                if (!removedP[v]) {
                    degP[v]--;
                    if (!protectedP[v] && degP[v] <= 1) {
                        var pv = res.Polys[v];
                        double wM = (pv.Gx1 - pv.Gx0 + 1) * cs, hM = (pv.Gy1 - pv.Gy0 + 1) * cs;
                        if (wM * hM <= 4.0 || Math.Min(wM, hM) <= 0.61) pruneQ.Enqueue(v);
                    }
                }
            }
        }
        res.PrunedPolys = prunedCnt;
        if (prunedCnt > 0) {
            var oldToNew = new int[nP0];
            var newPolys = new List<NavPoly3D>(nP0 - prunedCnt);
            for (int i = 0; i < nP0; i++) {
                if (removedP[i]) { oldToNew[i] = -1; continue; }
                oldToNew[i] = newPolys.Count;
                res.Polys[i].Id = oldToNew[i];
                newPolys.Add(res.Polys[i]);
            }
            var newEdges = new List<NavPortal3D>(res.Edges.Count);
            foreach (var e in res.Edges) {
                int na = oldToNew[e.PA], nb = oldToNew[e.PB];
                if (na >= 0 && nb >= 0) { e.PA = na; e.PB = nb; newEdges.Add(e); }
            }
            var newLinks = new List<NavLink3D>(res.Links.Count);
            foreach (var l in res.Links) {
                int na = oldToNew[l.PA], nb = oldToNew[l.PB];
                if (na >= 0 && nb >= 0) { l.PA = na; l.PB = nb; newLinks.Add(l); }
            }
            res.Polys = newPolys; res.Edges = newEdges; res.Links = newLinks;
        }

        // 11B. Prune tiny isolated decorative roof/cornice islands (< 2% of total polys not reachable from the main components)
        {
            int curN = res.Polys.Count;
            if (curN > 40) {
                var cAdj = new List<int>[curN];
                for (int i = 0; i < curN; i++) cAdj[i] = new List<int>(4);
                foreach (var e in res.Edges) { cAdj[e.PA].Add(e.PB); cAdj[e.PB].Add(e.PA); }
                foreach (var l in res.Links) { cAdj[l.PA].Add(l.PB); cAdj[l.PB].Add(l.PA); }
                var cId = new int[curN]; for (int i = 0; i < curN; i++) cId[i] = -1;
                var cSizes = new List<int>();
                var cHasUniqueSeedCell = new List<bool>();
                var seedCellSet = new HashSet<int>();
                foreach (int sid in seedSpanIds) seedCellSet.Add(openSpans[sid].CellId);
                var cellCompCounts = new Dictionary<int, HashSet<int>>();
                int nComp = 0;
                for (int i = 0; i < curN; i++) {
                    if (cId[i] >= 0) continue;
                    var q = new Queue<int>(); q.Enqueue(i); cId[i] = nComp; int sz = 0;
                    while (q.Count > 0) {
                        int u = q.Dequeue(); sz++;
                        int uc = res.Polys[u].CellId;
                        HashSet<int> cs2;
                        if (!cellCompCounts.TryGetValue(uc, out cs2)) { cs2 = new HashSet<int>(); cellCompCounts[uc] = cs2; }
                        cs2.Add(nComp);
                        foreach (int v in cAdj[u]) if (cId[v] < 0) { cId[v] = nComp; q.Enqueue(v); }
                    }
                    cSizes.Add(sz); cHasUniqueSeedCell.Add(false); nComp++;
                }
                int biggestComp = 0;
                for (int c = 1; c < nComp; c++) if (cSizes[c] > cSizes[biggestComp]) biggestComp = c;
                // Keep any component that is >= 2.5% of the biggest component OR owns a cell not present in any larger component
                var keepComp = new bool[nComp];
                for (int c = 0; c < nComp; c++) keepComp[c] = (cSizes[c] * 40 >= cSizes[biggestComp]);
                foreach (var kv in cellCompCounts) {
                    if (seedCellSet.Contains(kv.Key)) {
                        int bestC = -1;
                        foreach (int cc in kv.Value) if (bestC < 0 || cSizes[cc] > cSizes[bestC]) bestC = cc;
                        if (bestC >= 0) keepComp[bestC] = true;
                    }
                }
                int dropRoof = 0;
                for (int i = 0; i < curN; i++) if (!keepComp[cId[i]]) dropRoof++;
                if (dropRoof > 0) {
                    var o2n = new int[curN];
                    var np = new List<NavPoly3D>(curN - dropRoof);
                    for (int i = 0; i < curN; i++) {
                        if (!keepComp[cId[i]]) { o2n[i] = -1; continue; }
                        o2n[i] = np.Count; res.Polys[i].Id = o2n[i]; np.Add(res.Polys[i]);
                    }
                    var ne = new List<NavPortal3D>(res.Edges.Count);
                    foreach (var e in res.Edges) { int a = o2n[e.PA], b = o2n[e.PB]; if (a >= 0 && b >= 0) { e.PA = a; e.PB = b; ne.Add(e); } }
                    var nl = new List<NavLink3D>(res.Links.Count);
                    foreach (var l in res.Links) { int a = o2n[l.PA], b = o2n[l.PB]; if (a >= 0 && b >= 0) { l.PA = a; l.PB = b; nl.Add(l); } }
                    res.Polys = np; res.Edges = ne; res.Links = nl;
                    res.PrunedPolys += dropRoof;
                }
            }
        }

        return res;
    }

    static bool HasColumnClearance(int[] colHead, List<SolidSpan3D> pool, int cols, int gx, int gy, short zLo, short zHi) {
        int si = colHead[gy * cols + gx];
        while (si >= 0) {
            var s = pool[si];
            if (s.ZMax > zLo && s.ZMin < zHi) return false;
            if (s.ZMin >= zHi) break;
            si = s.Next;
        }
        return true;
    }

    static bool HasArcClearance(int[] colHead, List<SolidSpan3D> pool, int cols,
        int gx0, int gy0, int dx, int dy, int step, short zBot, short zTop, bool isJumpUp) {
        // Check intermediate columns along ledge step for solid walls/railings/overhangs in player torso/head band
        short midLo = (short)(zTop + 4);
        short midHi = (short)(zTop + (isJumpUp ? 20 : 17));
        for (int k = 1; k < step; k++) {
            if (!HasColumnClearance(colHead, pool, cols, gx0 + dx * k, gy0 + dy * k, midLo, midHi)) return false;
        }
        // Check full vertical shaft above the lower landing column (gx0+dx*step, gy0+dy*step)
        short shaftLo = (short)(zBot + 4);
        short shaftHi = (short)(zTop + (isJumpUp ? 19 : 15));
        return HasColumnClearance(colHead, pool, cols, gx0 + dx * step, gy0 + dy * step, shaftLo, shaftHi);
    }

    static void RasterizeWallEdge(double x0, double y0, double x1, double y1, short tz0, short tz1, byte fl, int cid,
        double ox, double oy, double cs, int cols, int rows, int[] colHead, List<SolidSpan3D> pool) {
        double dist = Math.Sqrt((x1 - x0)*(x1 - x0) + (y1 - y0)*(y1 - y0));
        int steps = Math.Max(1, (int)Math.Ceiling(dist / (cs * 0.5)));
        if (steps > 400) steps = 400;
        for (int s = 0; s <= steps; s++) {
            double t = (double)s / steps;
            int gx = (int)Math.Floor((x0 + (x1 - x0)*t - ox) / cs);
            int gy = (int)Math.Floor((y0 + (y1 - y0)*t - oy) / cs);
            if (gx >= 0 && gx < cols && gy >= 0 && gy < rows) {
                AddSolidSpan(colHead, pool, gy * cols + gx, tz0, tz1, fl, cid);
            }
        }
    }

    static void AddSolidSpan(int[] colHead, List<SolidSpan3D> pool, int cidx, short zMin, short zMax, byte fl, int cid) {
        int cur = colHead[cidx], prev = -1;
        while (cur >= 0) {
            var s = pool[cur];
            if (s.ZMin > zMax + 1) break; // inserted before cur
            if (s.ZMax + 1 < zMin) { prev = cur; cur = s.Next; continue; }
            // Overlap / touch within 0.10m -> merge!
            if (s.ZMin < zMin) zMin = s.ZMin;
            if (s.ZMax > zMax) {
                zMax = s.ZMax;
                fl = (byte)((fl & ~1) | (s.Flags & 1) | (s.Flags & 12)); // preserve upper walkable surface & water/lava
                if (s.CellId >= 0) cid = s.CellId;
            } else if (s.ZMax == zMax) {
                fl = (byte)(fl | (s.Flags & 13));
                if (cid < 0 && s.CellId >= 0) cid = s.CellId;
            }
            // Unlink cur
            int nxt = s.Next;
            if (prev >= 0) { var ps = pool[prev]; ps.Next = nxt; pool[prev] = ps; }
            else colHead[cidx] = nxt;
            cur = nxt;
        }
        int newIdx = pool.Count;
        pool.Add(new SolidSpan3D { ZMin = zMin, ZMax = zMax, Flags = fl, CellId = cid, Next = cur });
        if (prev >= 0) { var ps = pool[prev]; ps.Next = newIdx; pool[prev] = ps; }
        else colHead[cidx] = newIdx;
    }

    static bool IsOffMeshLinkBlocked(int cA, int cB, Dictionary<int, List<int>> rawCellAdj, HashSet<long> rawCellAdjSet, HashSet<long> sealedPairs) {
        if (cA == cB) return false;
        long ck = ((long)Math.Min(cA, cB) << 32) | (uint)Math.Max(cA, cB);
        if (sealedPairs.Contains(ck)) return true;
        if (rawCellAdjSet.Contains(ck)) return false;
        // Non-adjacent cells: reject jump/drop if every 2-hop path crosses a door/random-wall seam OR no 2-hop path exists at all!
        List<int> nA;
        if (!rawCellAdj.TryGetValue(cA, out nA)) return true;
        bool foundUnsealed2Hop = false;
        for (int i = 0; i < nA.Count; i++) {
            int mid = nA[i];
            if (mid == cB) continue;
            long k1 = ((long)Math.Min(cA, mid) << 32) | (uint)Math.Max(cA, mid);
            long k2 = ((long)Math.Min(mid, cB) << 32) | (uint)Math.Max(mid, cB);
            if (!rawCellAdjSet.Contains(k2)) continue;
            if (!sealedPairs.Contains(k1) && !sealedPairs.Contains(k2)) {
                foundUnsealed2Hop = true;
                break;
            }
        }
        return !foundUnsealed2Hop;
    }

    static int FindBestNeighborSpan(List<OpenSpan3D> spans, int headIdx, OpenSpan3D a, HashSet<long> rawCellAdjSet) {
        int best = -1, bestDz = 9999;
        int cur = headIdx;
        while (cur >= 0) {
            var b = spans[cur];
            if (!b.Eroded) {
                if (b.CellId != a.CellId) {
                    long ck = ((long)Math.Min(a.CellId, b.CellId) << 32) | (uint)Math.Max(a.CellId, b.CellId);
                    if (!rawCellAdjSet.Contains(ck)) { cur = b.NextInCol; continue; }
                }
                int dz = Math.Abs(b.ZFloor - a.ZFloor);
                int maxStep = (b.CellId != a.CellId) ? CELL_SEAM_STEP_TICKS : STEP_UP_TICKS;
                if (dz <= maxStep && dz < bestDz) {
                    int sharedCeil = Math.Min(a.ZCeil, b.ZCeil);
                    int sharedFloor = Math.Max(a.ZFloor, b.ZFloor);
                    if (sharedCeil - sharedFloor >= HEADROOM_TICKS - 2) {
                        bestDz = dz; best = cur;
                    }
                }
            }
            cur = b.NextInCol;
        }
        return best;
    }

    static int FindNearestOpenSpan(List<OpenSpan3D> spans, int[] openHead, int cols, int rows,
        double ox, double oy, double cs, double zOrig, double wx, double wy, double wz, double maxR, bool ignoreZ) {
        int cgx = (int)Math.Floor((wx - ox) / cs), cgy = (int)Math.Floor((wy - oy) / cs);
        int rad = Math.Max(2, (int)Math.Ceiling(maxR / cs));
        int best = -1; double bestD = 1e18;
        for (int r = 0; r <= rad; r++) {
            int gx0 = Math.Max(0, cgx - r), gx1 = Math.Min(cols - 1, cgx + r);
            int gy0 = Math.Max(0, cgy - r), gy1 = Math.Min(rows - 1, cgy + r);
            for (int gy = gy0; gy <= gy1; gy++) {
                for (int gx = gx0; gx <= gx1; gx++) {
                    if (r > 0 && gx > gx0 && gx < gx1 && gy > gy0 && gy < gy1) continue;
                    int oi = openHead[gy * cols + gx];
                    while (oi >= 0) {
                        var s = spans[oi];
                        if (!s.Eroded) {
                            double dx = (ox + (gx + 0.5)*cs) - wx;
                            double dy = (oy + (gy + 0.5)*cs) - wy;
                            // When Z is pocket-remapped (ignoreZ), gently prefer lower main walkable floor over high decorative roofs!
                            double dz = ignoreZ ? 0.0 : (FromTick(s.ZFloor, zOrig) - wz);
                            double roofBias = ignoreZ ? (s.ZFloor * 0.002) : 0.0;
                            double d = dx*dx + dy*dy + dz*dz * 2.5 + roofBias;
                            if (d < bestD) { bestD = d; best = oi; }
                        }
                        oi = s.NextInCol;
                    }
                }
            }
            if (best >= 0 && bestD < (r * cs)*(r * cs) * 0.5) break;
        }
        return best;
    }

    static int NearestAnchorCell(double[] cellAnchors, double wx, double wy, double wz, bool ignoreZ) {
        int n = cellAnchors.Length / 6;
        int best = -1; double bestD = 1e18;
        for (int i = 0; i < n; i++) {
            double dx = cellAnchors[i*6+1] - wx, dy = cellAnchors[i*6+2] - wy;
            double dz = ignoreZ ? 0.0 : (cellAnchors[i*6+3] - wz);
            double d = dx*dx + dy*dy + dz*dz * 2.0;
            if (d < bestD) { bestD = d; best = (int)cellAnchors[i*6]; }
        }
        return best;
    }

    static List<PocketTransform> FitPocketTransforms(double[] cellAnchors, bool isPocketRemappedZ) {
        var groups = new Dictionary<int, List<int>>();
        int n = cellAnchors.Length / 6;
        for (int i = 0; i < n; i++) {
            int gk = isPocketRemappedZ ? (int)Math.Round(cellAnchors[i*6+3]) : 0;
            List<int> lst;
            if (!groups.TryGetValue(gk, out lst)) { lst = new List<int>(); groups[gk] = lst; }
            lst.Add(i);
        }
        var outList = new List<PocketTransform>();
        int pIdx = 0;
        foreach (var kv in groups) {
            var idxs = kv.Value;
            double sX=0, sY=0, sU=0, sV=0, sXX=0, sYY=0, sXU=0, sYV=0;
            double mnX=1e9, mxX=-1e9, mnY=1e9, mxY=-1e9;
            foreach (int i in idxs) {
                double x = cellAnchors[i*6+1], y = cellAnchors[i*6+2], u = cellAnchors[i*6+4], v = cellAnchors[i*6+5];
                sX+=x; sY+=y; sU+=u; sV+=v; sXX+=x*x; sYY+=y*y; sXU+=x*u; sYV+=y*v;
                if (x<mnX) mnX=x; if (x>mxX) mxX=x; if (y<mnY) mnY=y; if (y>mxY) mxY=y;
            }
            int m = idxs.Count;
            double denX = m*sXX - sX*sX, denY = m*sYY - sY*sY;
            double au = (Math.Abs(denX) > 1e-6) ? (m*sXU - sX*sU) / denX : 1.0;
            double bu = (sU - au*sX) / Math.Max(1, m);
            double av = (Math.Abs(denY) > 1e-6) ? (m*sYV - sY*sV) / denY : -1.0;
            double bv = (sV - av*sY) / Math.Max(1, m);
            outList.Add(new PocketTransform {
                PocketIdx = pIdx++, PocketZ = kv.Key, MinX = mnX, MaxX = mxX, MinY = mnY, MaxY = mxY,
                Au = au, Bu = bu, Av = av, Bv = bv
            });
        }
        return outList;
    }

    static PocketTransform PickPocket(List<PocketTransform> pockets, double x, double y) {
        if (pockets.Count == 1) return pockets[0];
        PocketTransform best = pockets[0]; double bestD = 1e18;
        for (int i = 0; i < pockets.Count; i++) {
            var p = pockets[i];
            double dx = (x < p.MinX) ? (p.MinX - x) : ((x > p.MaxX) ? (x - p.MaxX) : 0);
            double dy = (y < p.MinY) ? (p.MinY - y) : ((y > p.MaxY) ? (y - p.MaxY) : 0);
            double d = dx*dx + dy*dy;
            if (d < bestD) { bestD = d; best = p; }
        }
        return best;
    }

    public static object UnwrapPlain(object v) {
        while (v is PSObject) { v = ((PSObject)v).BaseObject; }
        if (v == null || v is string || v is bool || v is int || v is long || v is double || v is float || v is decimal || v is uint) return v;
        if (v is IDictionary) {
            var d = new Dictionary<string, object>();
            foreach (DictionaryEntry de in (IDictionary)v) d[Convert.ToString(de.Key)] = UnwrapPlain(de.Value);
            return d;
        }
        if (v is IEnumerable) {
            var l = new List<object>();
            foreach (object it in (IEnumerable)v) l.Add(UnwrapPlain(it));
            return l.ToArray();
        }
        return Convert.ToString(v);
    }

    public static string SerializeChunk(object obj) {
        var s = new JavaScriptSerializer(); s.MaxJsonLength = int.MaxValue;
        return s.Serialize(UnwrapPlain(obj));
    }
}
'@
}

$DdoPath = Resolve-DdoInstallDir $DdoDir
Write-Host "Opening DDO archives at $DdoPath ..."
$core = [DdoMapCoreEngine]::Open($DdoPath)

$auditObj = $ser.DeserializeObject([IO.File]::ReadAllText((Join-Path $RepoRoot "wiki_exports\map_coverage_audit.json"), [Text.Encoding]::UTF8))
$qaByName = @{}; $qaByNorm = @{}
foreach ($qa in $auditObj["quests"]) {
    if ($qa["status"] -ne "OK") { continue }
    $qn = [string]$qa["quest"]; $qaByName[$qn] = $qa
    $nk = [DdoMapCoreEngine]::NormalizeQuestKey($qn)
    if ($nk -and -not $qaByNorm.ContainsKey($nk)) { $qaByNorm[$nk] = $qa }
}

$qDir = Join-Path $RepoRoot "JavaScript\Map_Data\quests"
$chunkFiles = @(Get-ChildItem -Path $qDir -Filter "*.js" | Sort-Object Name)
$packSet = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
if ($PackFilter) { foreach ($pf in ($PackFilter -split ',')) { $t = $pf.Trim(); if ($t) { [void]$packSet.Add($t) } } }
$questSet = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
if ($Quests) { foreach ($qf in ($Quests -split ',')) { $t = $qf.Trim(); if ($t) { [void]$questSet.Add($t) } } }
if (-not $All -and $packSet.Count -eq 0 -and $questSet.Count -eq 0) { throw "Specify -Quests, -PackFilter, or -All." }

$builtCount = 0; $totalPolys = 0; $totalEdges = 0; $totalLinks = 0

foreach ($cf in $chunkFiles) {
    if ($packSet.Count -gt 0 -and -not $packSet.Contains($cf.BaseName)) { continue }
    $rawJs = [IO.File]::ReadAllText($cf.FullName, [Text.Encoding]::UTF8)
    $mIdx = $rawJs.IndexOf('__ddoRegisterQuestMapChunk(')
    if ($mIdx -lt 0) { continue }
    $jStart = $rawJs.IndexOf('{', $mIdx)
    $closeCall = $rawJs.LastIndexOf(');')
    $jEnd = if ($closeCall -gt $jStart) { $rawJs.LastIndexOf('}', $closeCall) } else { $rawJs.LastIndexOf('}') }
    if ($jStart -lt 0 -or $jEnd -le $jStart) { continue }

    $chunkObj = $ser.DeserializeObject($rawJs.Substring($jStart, $jEnd - $jStart + 1))
    $geoms = $chunkObj["geometries"]; $questsObj = $chunkObj["quests"]
    if (-not $geoms -or -not $questsObj) { continue }
    $dirty = $false

    foreach ($qName in @($questsObj.Keys | Sort-Object)) {
        if ($questSet.Count -gt 0 -and -not $questSet.Contains($qName)) { continue }
        $q = $questsObj[$qName]
        if ($q.ContainsKey("custom_Layout") -and [bool]$q["custom_Layout"]) { continue }
        $gKey = if ($q.ContainsKey("geom_Ref") -and $q["geom_Ref"]) { [string]$q["geom_Ref"] } else { [string]$q["id"] }
        if (-not $geoms.ContainsKey($gKey)) { continue }
        $geom = $geoms[$gKey]
        $rawCells = $geom["cells"]
        if (-not $rawCells -or $rawCells.Count -eq 0) { continue }

        $nk = [DdoMapCoreEngine]::NormalizeQuestKey($qName)
        $qa = if ($qaByName.ContainsKey($qName)) { $qaByName[$qName] } elseif ($qaByNorm.ContainsKey($nk)) { $qaByNorm[$nk] } else { $null }
        if (-not $qa -or -not $qa["primaryBlock"]) { continue }
        $reg = [int]$qa["region"]
        if (-not $core.CellByReg.ContainsKey($reg)) { continue }

        # Collect block DIDs containing EnvCells
        $blkDids = New-Object 'System.Collections.Generic.List[uint32]'
        $seenBd = New-Object 'System.Collections.Generic.HashSet[uint32]'
        $pBd = [Convert]::ToUInt32(([string]$qa["primaryBlock"]).Substring(2), 16)
        if ($seenBd.Add($pBd)) { $blkDids.Add($pBd) }
        if ($qa.ContainsKey("blocks") -and $qa["blocks"]) {
            foreach ($bs in $qa["blocks"]) {
                if (-not $bs) { continue }
                $bv = [Convert]::ToUInt32(([string]$bs).Substring(2), 16)
                if ($seenBd.Add($bv)) { $blkDids.Add($bv) }
            }
        }

        # Filter to EnvCell-bearing blocks (identical logic to RenderInteriorZone!)
        $cdat = $core.CellByReg[$reg]; $cFs = $core.CellFsByReg[$reg]
        $blkPayloads = New-Object System.Collections.ArrayList
        foreach ($bd in $blkDids) {
            $blk = $cdat.ReadDid($cFs, $bd)
            if (-not $blk -or $blk.Length -lt 48) { continue }
            $bx = [int](($bd -shr 8) -band 0xFF); $by = [int]($bd -band 0xFF)
            $cHit = 0
            for ($i = 0; $i -lt $blk.Length - 48; $i++) {
                if ((($blk[$i] -band 0x9F) -eq 0x1B) -and $blk[$i+1] -eq $reg -and $blk[$i+2] -eq $bx -and $blk[$i+3] -eq $by) { $cHit++; $i += 20 }
            }
            if ($cHit -gt 0) { [void]$blkPayloads.Add([pscustomobject]@{ did=$bd; blk=$blk; bx=$bx; by=$by; hits=$cHit }) }
        }
        if ($blkPayloads.Count -eq 0) { continue }
        $blkPayloads = @($blkPayloads | Sort-Object hits -Descending)

        # Build geom cell anchor table + detect Pocket-Z remapping
        $cellAnch = New-Object 'System.Collections.Generic.List[double]'
        $geomCellSet = New-Object 'System.Collections.Generic.HashSet[int]'
        $geomCellById = @{}
        $gMinZ = 1e9; $gMaxZ = -1e9
        foreach ($rc in $rawCells) {
            $cid = [int]$rc[0]; $cu = [double]$rc[1]; $cv = [double]$rc[2]; $cx = [double]$rc[3]; $cy = [double]$rc[4]; $cz = [double]$rc[5]
            [void]$geomCellSet.Add($cid); $geomCellById[$cid] = @($cx, $cy, $cz, $cu, $cv)
            $cellAnch.Add($cid); $cellAnch.Add($cx); $cellAnch.Add($cy); $cellAnch.Add($cz); $cellAnch.Add($cu); $cellAnch.Add($cv)
            if ($cz -lt $gMinZ) { $gMinZ = $cz }; if ($cz -gt $gMaxZ) { $gMaxZ = $cz }
        }

        # Collect Env01 Collision Triangles + Havok 0x66 Static Prop Collision Triangles + Water/Lava/Ladder Volumes!
        $triPts   = New-Object 'System.Collections.Generic.List[double]'
        $triFlags = New-Object 'System.Collections.Generic.List[byte]'
        $triCids  = New-Object 'System.Collections.Generic.List[int]'
        $wBoxes   = New-Object 'System.Collections.Generic.List[double]'
        $ladders  = New-Object 'System.Collections.Generic.List[double]'
        $minX = 1e9; $maxX = -1e9; $minY = 1e9; $maxY = -1e9; $minZ = 1e9; $maxZ = -1e9
        $envCellSeen = New-Object 'System.Collections.Generic.HashSet[int]'

        for ($bpi = 0; $bpi -lt $blkPayloads.Count; $bpi++) {
            $bp = $blkPayloads[$bpi]; $blk = $bp.blk; $bx = $bp.bx; $by = $bp.by
            $shiftX = $bpi * 2500.0; $idBase = $bpi * 8192

            # Pass 1: EnvCells (0x01 Physics Collision Mesh!)
            for ($i = 0; $i -lt $blk.Length - 48; $i++) {
                $b0 = $blk[$i]
                if ((($b0 -band 0x9F) -eq 0x1B) -and $blk[$i+1] -eq $reg -and $blk[$i+2] -eq $bx -and $blk[$i+3] -eq $by) {
                    $cIdx = [BitConverter]::ToUInt16($blk, $i + 4)
                    $gid = $idBase + $cIdx
                    if (-not $geomCellSet.Contains($gid) -or -not $envCellSeen.Add($gid)) { continue }
                    $ox0 = [BitConverter]::ToSingle($blk, $i + 6); $oy0 = [BitConverter]::ToSingle($blk, $i + 10); $oz0 = [BitConverter]::ToSingle($blk, $i + 14)
                    if ([Single]::IsNaN($ox0) -or [Math]::Abs($ox0) -gt 4000) { continue }
                    $hasQ = (($b0 -band 0x20) -ne 0)
                    $qw = 1.0; $qx = 0.0; $qy = 0.0; $qz = 0.0
                    if ($hasQ) {
                        $qw = [BitConverter]::ToSingle($blk, $i+18); $qx = [BitConverter]::ToSingle($blk, $i+22)
                        $qy = [BitConverter]::ToSingle($blk, $i+26); $qz = [BitConverter]::ToSingle($blk, $i+30)
                        $ql = [Math]::Sqrt($qw*$qw+$qx*$qx+$qy*$qy+$qz*$qz)
                        if ($ql -gt 1e-5) { $qw/=$ql; $qx/=$ql; $qy/=$ql; $qz/=$ql } else { $qw=1; $qx=$qy=$qz=0 }
                    }
                    $didOff = if ($hasQ) { $i + 38 } else { $i + 22 }
                    if ($didOff + 8 -gt $blk.Length) { continue }
                    $envDid = [BitConverter]::ToUInt32($blk, $didOff)
                    if (($envDid -shr 24) -ne 0x01) { continue }
                    $nPortals = [BitConverter]::ToUInt32($blk, $didOff + 4)
                    if ($nPortals -gt 40) { continue }
                    $m01 = $core.LoadEnv01($envDid)
                    if (-not $m01 -or $m01.Tris.Length -lt 3) { continue }

                    $wxC = $ox0 + $shiftX; $wyC = $oy0; $wzC = $oz0
                    $nv = [int]($m01.Pos.Length / 3)
                    $wX = New-Object double[] $nv; $wY = New-Object double[] $nv; $wZ = New-Object double[] $nv
                    for ($vi = 0; $vi -lt $nv; $vi++) {
                        $rx = 0.0; $ry = 0.0; $rz = 0.0
                        [DdoMapCoreEngine]::RotateByQuat($qw, $qx, $qy, $qz, $m01.Pos[$vi*3], $m01.Pos[$vi*3+1], $m01.Pos[$vi*3+2], [ref]$rx, [ref]$ry, [ref]$rz)
                        $px = $wxC + $rx; $py = $wyC + $ry; $pz = $wzC + $rz
                        $wX[$vi] = $px; $wY[$vi] = $py; $wZ[$vi] = $pz
                        if ($px -lt $minX) { $minX = $px }; if ($px -gt $maxX) { $maxX = $px }
                        if ($py -lt $minY) { $minY = $py }; if ($py -gt $maxY) { $maxY = $py }
                        if ($pz -lt $minZ) { $minZ = $pz }; if ($pz -gt $maxZ) { $maxZ = $pz }
                    }
                    $nt = [int]($m01.Tris.Length / 3)
                    for ($ti = 0; $ti -lt $nt; $ti++) {
                        $ia = $m01.Tris[$ti*3]; $ib = $m01.Tris[$ti*3+1]; $ic = $m01.Tris[$ti*3+2]
                        $ax = $wX[$ia]; $ay = $wY[$ia]; $az = $wZ[$ia]
                        $bx0 = $wX[$ib]; $by0 = $wY[$ib]; $bz0 = $wZ[$ib]
                        $cx0 = $wX[$ic]; $cy0 = $wY[$ic]; $cz0 = $wZ[$ic]
                        $ux = $bx0-$ax; $uy = $by0-$ay; $uz = $bz0-$az
                        $vx = $cx0-$ax; $vy = $cy0-$ay; $vz = $cz0-$az
                        $nx = $uy*$vz - $uz*$vy; $ny = $uz*$vx - $ux*$vz; $nz = $ux*$vy - $uy*$vx
                        $nl = [Math]::Sqrt($nx*$nx + $ny*$ny + $nz*$nz)
                        if ($nl -lt 1e-6) { continue }
                        $nz /= $nl
                        [byte]$fl = 0
                        if ($nz -ge 0.64) { $fl = 1 }         # Walkable floor/stair/ramp!
                        elseif ($nz -le -0.64) { $fl = 0 }    # Ceiling slab (solid headroom blocker, not walkable)
                        else { $fl = 2 }                      # Solid wall / steep obstacle!
                        $triPts.Add($ax); $triPts.Add($ay); $triPts.Add($az)
                        $triPts.Add($bx0); $triPts.Add($by0); $triPts.Add($bz0)
                        $triPts.Add($cx0); $triPts.Add($cy0); $triPts.Add($cz0)
                        $triFlags.Add($fl); $triCids.Add($gid)
                    }
                }
            }

            # Pass 2: Section-1 Static Havok 0x66 Collision Meshes + Water/Lava/Ladder Volumes!
            $regHi = ($reg -shl 4)
            $entOffs = New-Object 'System.Collections.Generic.List[int]'
            for ($i = 0; $i -le $blk.Length - 48; $i++) {
                if ($blk[$i+3] -eq 0x01 -and ($blk[$i+2] -band 0xF0) -eq $regHi -and $blk[$i+7] -eq 0x47) {
                    $entOffs.Add($i); $i += 40
                }
            }
            for ($ei = 0; $ei -lt $entOffs.Count; $ei++) {
                $i = $entOffs[$ei]
                $nextEnt = if ($ei + 1 -lt $entOffs.Count) { [Math]::Min($entOffs[$ei+1], $i + 450) } else { [Math]::Min($blk.Length, $i + 450) }
                $did47 = [BitConverter]::ToUInt32($blk, $i + 4)
                if (-not $core.GameLogic.ByDid.ContainsKey($did47)) { continue }
                $fx = [BitConverter]::ToSingle($blk, $i+8); $fy = [BitConverter]::ToSingle($blk, $i+12); $fz = [BitConverter]::ToSingle($blk, $i+16)
                if ([Single]::IsNaN($fx) -or [Math]::Abs($fx) -gt 4000) { continue }
                $ex = $fx + $shiftX; $ey = $fy; $ez = $fz
                if ($ex -lt $minX - 20 -or $ex -gt $maxX + 20 -or $ey -lt $minY - 20 -or $ey -gt $maxY + 20) { continue }
                $qw = [BitConverter]::ToSingle($blk, $i+20); $qx = [BitConverter]::ToSingle($blk, $i+24)
                $qy = [BitConverter]::ToSingle($blk, $i+28); $qz = [BitConverter]::ToSingle($blk, $i+32)
                $ql = [Math]::Sqrt($qw*$qw+$qx*$qx+$qy*$qy+$qz*$qz)
                if ($ql -gt 1e-5) { $qw/=$ql; $qx/=$ql; $qy/=$ql; $qz/=$ql } else { $qw=1; $qx=$qy=$qz=0 }

                $ename = ""; $nameEnd = [Math]::Min($nextEnt, $i + 120)
                $lim = [Math]::Min($nextEnt - 7, $i + 140)
                for ($p = $i + 36; $p -lt $lim; $p++) {
                    if ($blk[$p] -eq 46 -and $blk[$p+1] -eq 101 -and $blk[$p+2] -eq 110 -and $blk[$p+3] -eq 116 -and $blk[$p+4] -eq 105 -and $blk[$p+5] -eq 116 -and $blk[$p+6] -eq 121) {
                        $s = $p; while ($s -gt $i + 36 -and $blk[$s-1] -ge 32 -and $blk[$s-1] -lt 127) { $s-- }
                        $ename = [Text.Encoding]::ASCII.GetString($blk, $s, $p + 7 - $s); $nameEnd = $p; break
                    }
                }
                $elo = $ename.ToLowerInvariant()
                $sx = 1.0; $sy = 1.0; $sz = 1.0
                [void][DdoMapCoreEngine]::TryExtractEntityScale($blk, $i + 36, $nameEnd, [ref]$sx, [ref]$sy, [ref]$sz)

                if ($elo.Contains("water_volume") -or $elo.Contains("lava_volume")) {
                    $vw = 10.0; $vl = 10.0; $vh = 4.0
                    $wm = [regex]::Match($elo, '(\d+)x(\d+)y_?(\d+)z')
                    if ($wm.Success) { $vw = [double]$wm.Groups[1].Value; $vl = [double]$wm.Groups[2].Value; $vh = [double]$wm.Groups[3].Value }
                    $hw = $vw * 0.5 * $sx; $hl = $vl * 0.5 * $sy; $hh = $vh * $sz
                    $wBoxes.Add($ex - $hw); $wBoxes.Add($ey - $hl); $wBoxes.Add($ez - 1.0)
                    $wBoxes.Add($ex + $hw); $wBoxes.Add($ey + $hl); $wBoxes.Add($ez + $hh)
                    $wBoxes.Add($(if ($elo.Contains("lava")) { 1.0 } else { 0.0 }))
                    continue
                }
                if ($elo.Contains("ladder")) {
                    $ladders.Add($ex); $ladders.Add($ey); $ladders.Add($ez); $ladders.Add($ez + 8.0 * $sz)
                    continue
                }
                # Skip dynamic doors/gates/triggers/fx/banners/lights/chains/cobwebs/foliage/decorative dirt & corpses!
                if ($elo -match 'doorway|door_|_door\b|gate|portcullis|barrier|forcefield|invisible_physics|trigger|volume|fx_|light|lantern|torch|brazier|banner|cobweb|web|chain|chandelier|vine|foliage|grass|moss|rubble_small|rubble_flat|debris|dirt_pile|pile_dirt|corpse|lever|switch|valve|socket|chest|shrine|candle|scroll|book|bottle|cup|plate|skull|bone|arch_double|arch_bridge') {
                    continue
                }
                $isDeck = ($elo -match 'bridge|stair|step|ramp|walkway|platform|pipe|plank|catwalk|scaffold|gangway|balcony|floor|dock|pier|ledge|beam|arch_walk|causeway|riser')
                $isNamedSolid = $isDeck -or ($elo -match 'pillar|column|statue|altar|sarcoph|coffin|crate|box|barrel|table|bench|wall|fence|rail|rock|boulder|stalag|block|pedestal|fountain|tomb|obelisk|bars|grate')
                $useBoxHavok = (-not $isDeck) -and ($elo -match 'wall|pillar|column|bars|grate|rubble|fence|block_intact')

                # Widen st_hobgoblin_wall_end (0x4700063B) local XY to its visual mesh bounds ([-1.27..1.21] x [-1.11..1.22])
                # so double-layered 3.50m-spaced maze pillars seal airtight instead of leaking through shrunk +/-0.90m Havok boxes.
                if ($did47 -eq ([uint32]0x4700063BL) -or $elo.Contains("hobgoblin_wall_end")) {
                    $bX0 = -1.27 * $sx; $bX1 = 1.21 * $sx; $bY0 = -1.11 * $sy; $bY1 = 1.22 * $sy; $bZ0 = -0.30 * $sz; $bZ1 = 8.62 * $sz
                    $cPts = @(
                        @($bX0,$bY0,$bZ0), @($bX1,$bY0,$bZ0), @($bX1,$bY1,$bZ0), @($bX0,$bY1,$bZ0),
                        @($bX0,$bY0,$bZ1), @($bX1,$bY0,$bZ1), @($bX1,$bY1,$bZ1), @($bX0,$bY1,$bZ1)
                    )
                    $hX = New-Object double[] 8; $hY = New-Object double[] 8; $hZ = New-Object double[] 8
                    for ($vi = 0; $vi -lt 8; $vi++) {
                        $rx = 0.0; $ry = 0.0; $rz = 0.0
                        [DdoMapCoreEngine]::RotateByQuat($qw, $qx, $qy, $qz, $cPts[$vi][0], $cPts[$vi][1], $cPts[$vi][2], [ref]$rx, [ref]$ry, [ref]$rz)
                        $hX[$vi] = $ex + $rx; $hY[$vi] = $ey + $ry; $hZ[$vi] = $ez + $rz
                    }
                    $boxTris = @(
                        @(4,5,6), @(4,6,7),
                        @(0,1,5), @(0,5,4), @(1,2,6), @(1,6,5),
                        @(2,3,7), @(2,7,6), @(3,0,4), @(3,4,7)
                    )
                    foreach ($bt in $boxTris) {
                        $ia = $bt[0]; $ib = $bt[1]; $ic = $bt[2]
                        $ax=$hX[$ia]; $ay=$hY[$ia]; $az=$hZ[$ia]
                        $bx0=$hX[$ib]; $by0=$hY[$ib]; $bz0=$hZ[$ib]
                        $cx0=$hX[$ic]; $cy0=$hY[$ic]; $cz0=$hZ[$ic]
                        $ux=$bx0-$ax; $uy=$by0-$ay; $uz=$bz0-$az
                        $vx=$cx0-$ax; $vy=$cy0-$ay; $vz=$cz0-$az
                        $nx=$uy*$vz-$uz*$vy; $ny=$uz*$vx-$ux*$vz; $nz=$ux*$vy-$uy*$vx
                        $nl=[Math]::Sqrt($nx*$nx+$ny*$ny+$nz*$nz)
                        if ($nl -lt 1e-6) { continue }
                        $nz /= $nl
                        [byte]$fl = 32
                        if ($nz -ge 0.64) { $fl = [byte]($fl -bor 1) }
                        elseif ([Math]::Abs($nz) -lt 0.64) { $fl = [byte]($fl -bor 2) }
                        $triPts.Add($ax); $triPts.Add($ay); $triPts.Add($az)
                        $triPts.Add($bx0); $triPts.Add($by0); $triPts.Add($bz0)
                        $triPts.Add($cx0); $triPts.Add($cy0); $triPts.Add($cz0)
                        $triFlags.Add($fl); $triCids.Add(-1)
                    }
                    continue
                }

                # IMPORTANT: Many DDO modular staircases (e.g. 0x47001566 st_fd_stair_mroom_5m_undeadgothic) omit their ASCII
                # .entity tag in the landblock! Always inspect LoadEnt47Havok for unnamed/static props so NO staircase is dropped!
                $hkChunks = $core.LoadEnt47Havok($did47, $useBoxHavok)
                if (-not $hkChunks -or $hkChunks.Count -eq 0) { continue }
                # If entity had no explicit solid/deck name, auto-detect whether its Havok mesh is a real staircase/ramp/solid deck!
                if (-not $isNamedSolid) {
                    $locMinZ = 1e9; $locMaxZ = -1e9; $locWalk = 0; $locTot = 0
                    foreach ($ch in $hkChunks) {
                        $hp = $ch.Item1; $ht = $ch.Item2
                        $nvH = [int]($hp.Length / 3); $ntH = [int]($ht.Length / 3)
                        if ($nvH -lt 3 -or $ntH -lt 1 -or $ntH -gt 8000) { continue }
                        for ($vi = 0; $vi -lt $nvH; $vi++) {
                            $zz = $hp[$vi*3+2] * $sz
                            if ($zz -lt $locMinZ) { $locMinZ = $zz }
                            if ($zz -gt $locMaxZ) { $locMaxZ = $zz }
                        }
                        for ($ti = 0; $ti -lt $ntH; $ti++) {
                            $ia=$ht[$ti*3]; $ib=$ht[$ti*3+1]; $ic=$ht[$ti*3+2]
                            if ($ia -ge $nvH -or $ib -ge $nvH -or $ic -ge $nvH) { continue }
                            $ux=$hp[$ib*3]-$hp[$ia*3]; $uy=$hp[$ib*3+1]-$hp[$ia*3+1]; $uz=$hp[$ib*3+2]-$hp[$ia*3+2]
                            $vx=$hp[$ic*3]-$hp[$ia*3]; $vy=$hp[$ic*3+1]-$hp[$ia*3+1]; $vz=$hp[$ic*3+2]-$hp[$ia*3+2]
                            $nx=$uy*$vz-$uz*$vy; $ny=$uz*$vx-$ux*$vz; $nz=$ux*$vy-$uy*$vx
                            $nl=[Math]::Sqrt($nx*$nx+$ny*$ny+$nz*$nz)
                            if ($nl -gt 1e-6) { $locTot++; if ([Math]::Abs($nz / $nl) -ge 0.64) { $locWalk++ } }
                        }
                    }
                    # Walkable modular stairs/ramps/bridges have multiple walkable surfaces and >=1.5m vertical span (skip tiny <1m dirt mounds & ceiling arches!)
                    $zSpan = $locMaxZ - $locMinZ
                    if ($locWalk -ge 4 -and $zSpan -ge 1.5 -and $zSpan -le 12.0 -and $locMinZ -le 1.0) {
                        $isDeck = $true
                    } else {
                        continue
                    }
                }
                foreach ($ch in $hkChunks) {
                    $hp = $ch.Item1; $ht = $ch.Item2
                    $nvH = [int]($hp.Length / 3); $ntH = [int]($ht.Length / 3)
                    if ($nvH -lt 3 -or $ntH -lt 1 -or $ntH -gt 8000) { continue }
                    $hX = New-Object double[] $nvH; $hY = New-Object double[] $nvH; $hZ = New-Object double[] $nvH
                    for ($vi = 0; $vi -lt $nvH; $vi++) {
                        $rx = 0.0; $ry = 0.0; $rz = 0.0
                        [DdoMapCoreEngine]::RotateByQuat($qw, $qx, $qy, $qz, $hp[$vi*3]*$sx, $hp[$vi*3+1]*$sy, $hp[$vi*3+2]*$sz, [ref]$rx, [ref]$ry, [ref]$rz)
                        $hX[$vi] = $ex + $rx; $hY[$vi] = $ey + $ry; $hZ[$vi] = $ez + $rz
                    }
                    for ($ti = 0; $ti -lt $ntH; $ti++) {
                        $ia = $ht[$ti*3]; $ib = $ht[$ti*3+1]; $ic = $ht[$ti*3+2]
                        if ($ia -ge $nvH -or $ib -ge $nvH -or $ic -ge $nvH) { continue }
                        $ax=$hX[$ia]; $ay=$hY[$ia]; $az=$hZ[$ia]
                        $bx0=$hX[$ib]; $by0=$hY[$ib]; $bz0=$hZ[$ib]
                        $cx0=$hX[$ic]; $cy0=$hY[$ic]; $cz0=$hZ[$ic]
                        $ux=$bx0-$ax; $uy=$by0-$ay; $uz=$bz0-$az
                        $vx=$cx0-$ax; $vy=$cy0-$ay; $vz=$cz0-$az
                        $nx=$uy*$vz-$uz*$vy; $ny=$uz*$vx-$ux*$vz; $nz=$ux*$vy-$uy*$vx
                        $nl=[Math]::Sqrt($nx*$nx+$ny*$ny+$nz*$nz)
                        if ($nl -lt 1e-6) { continue }
                        $nz /= $nl
                        [byte]$fl = 32 # bit 5 = havok
                        if ($isDeck -and [Math]::Abs($nz) -ge 0.64) { $fl = [byte]($fl -bor 1) }
                        elseif ($nz -ge 0.64) { $fl = [byte]($fl -bor 1) }
                        elseif ([Math]::Abs($nz) -lt 0.64) { $fl = [byte]($fl -bor 2) }
                        $triPts.Add($ax); $triPts.Add($ay); $triPts.Add($az)
                        $triPts.Add($bx0); $triPts.Add($by0); $triPts.Add($bz0)
                        $triPts.Add($cx0); $triPts.Add($cy0); $triPts.Add($cz0)
                        $triFlags.Add($fl); $triCids.Add(-1)
                    }
                }
            }
        }
        if ($triFlags.Count -eq 0) { continue }

        $isPocketZ = ($maxZ -lt ($gMinZ - 40.0) -or $minZ -gt ($gMaxZ + 40.0))

        # Collect door boxes & door edge_Block pairs + seed points from quest nodes!
        $doorBoxes = New-Object 'System.Collections.Generic.List[double]'
        $doorIds   = New-Object 'System.Collections.Generic.List[string]'
        $doorPairs = New-Object 'System.Collections.Generic.List[int]'
        $seedPts   = New-Object 'System.Collections.Generic.List[double]'

        foreach ($nd in @($q["nodes"])) {
            $nc = if ($nd.ContainsKey("cell")) { [int]$nd["cell"] } else { -1 }
            if ($geomCellById.ContainsKey($nc)) {
                $gc = $geomCellById[$nc]
                $seedPts.Add($gc[0]); $seedPts.Add($gc[1]); $seedPts.Add($(if ($isPocketZ) { 0.5*($minZ+$maxZ) } else { $gc[2] }))
            }
            if ($nd["type"] -eq "door") {
                $dIdx = $doorIds.Count
                $doorIds.Add([string]$nd["id"])
                $ebPairs = New-Object System.Collections.ArrayList
                if ($nd.ContainsKey("edge_Block") -and $nd["edge_Block"] -and $nd["edge_Block"].Count -eq 2) { [void]$ebPairs.Add($nd["edge_Block"]) }
                if ($nd.ContainsKey("edge_Blocks") -and $nd["edge_Blocks"]) { foreach ($ep in $nd["edge_Blocks"]) { if ($ep -and $ep.Count -eq 2) { [void]$ebPairs.Add($ep) } } }
                $dx = 0.0; $dy = 0.0; $dz = 0.0; $hasDPos = $false
                foreach ($ep in $ebPairs) {
                    $ca = [int]$ep[0]; $cb = [int]$ep[1]
                    $doorPairs.Add($ca); $doorPairs.Add($cb); $doorPairs.Add($dIdx)
                    if (-not $hasDPos -and $geomCellById.ContainsKey($ca) -and $geomCellById.ContainsKey($cb)) {
                        $dx = 0.5 * ($geomCellById[$ca][0] + $geomCellById[$cb][0])
                        $dy = 0.5 * ($geomCellById[$ca][1] + $geomCellById[$cb][1])
                        $dz = 0.5 * ($geomCellById[$ca][2] + $geomCellById[$cb][2])
                        $hasDPos = $true
                    }
                }
                if (-not $hasDPos -and $geomCellById.ContainsKey($nc)) {
                    $dx = $geomCellById[$nc][0]; $dy = $geomCellById[$nc][1]; $dz = $geomCellById[$nc][2]
                }
                $doorBoxes.Add($dx); $doorBoxes.Add($dy); $doorBoxes.Add($dz); $doorBoxes.Add(1.8)
            }
        }

        $geomEdgePairs = New-Object 'System.Collections.Generic.List[int]'
        $cellFlagPairs = New-Object 'System.Collections.Generic.List[int]'
        $seenGE = New-Object 'System.Collections.Generic.HashSet[long]'
        foreach ($rc in $rawCells) {
            $cid = [int]$rc[0]
            if ($rc.Count -ge 8 -and $rc[7] -ne $null) {
                $flV = [int]$rc[7]
                if ($flV -ne 0) { $cellFlagPairs.Add($cid); $cellFlagPairs.Add($flV) }
            }
            if ($rc.Count -ge 7 -and $rc[6]) {
                foreach ($nb in $rc[6]) {
                    $nbId = [int]$nb
                    if ($nbId -eq $cid) { continue }
                    $loC = [Math]::Min($cid, $nbId); $hiC = [Math]::Max($cid, $nbId)
                    $ek = ([long]$loC -shl 32) -bor [uint32]$hiC
                    if ($seenGE.Add($ek)) {
                        $geomEdgePairs.Add($loC); $geomEdgePairs.Add($hiC)
                    }
                }
            }
        }

        $specialCells = New-Object 'System.Collections.Generic.HashSet[int]'
        $waterModCells = New-Object 'System.Collections.Generic.HashSet[int]'
        if ($q.ContainsKey("edge_Modifiers") -and $q["edge_Modifiers"]) {
            foreach ($em in $q["edge_Modifiers"]) {
                if ($em -and $em.ContainsKey("cells") -and $em["cells"]) {
                    $isWaterMod = ($em.ContainsKey("current_Tier_Before") -and [double]$em["current_Tier_Before"] -gt 0) -or ($em.ContainsKey("current_Tier_After") -and [double]$em["current_Tier_After"] -gt 0)
                    foreach ($mc in $em["cells"]) {
                        [void]$specialCells.Add([int]$mc)
                        if ($isWaterMod) { [void]$waterModCells.Add([int]$mc) }
                    }
                }
            }
        }
        $tpEdgePairs = New-Object 'System.Collections.Generic.List[int]'
        if ($q.ContainsKey("teleport_Links") -and $q["teleport_Links"]) {
            foreach ($tl in $q["teleport_Links"]) {
                if ($tl -and $tl.ContainsKey("from_Cell") -and $tl.ContainsKey("to_Cell")) {
                    $fcT = [int]$tl["from_Cell"]; $tcT = [int]$tl["to_Cell"]
                    [void]$specialCells.Add($fcT)
                    [void]$specialCells.Add($tcT)
                    $tpEdgePairs.Add($fcT); $tpEdgePairs.Add($tcT)
                }
            }
        }
        $rwEdgePairs = New-Object 'System.Collections.Generic.List[int]'
        if ($q.ContainsKey("random_Walls") -and $q["random_Walls"]) {
            foreach ($rw in $q["random_Walls"]) {
                if ($rw -and $rw.ContainsKey("edge") -and $rw["edge"] -and $rw["edge"].Count -eq 2) {
                    $ra = [int]$rw["edge"][0]; $rb = [int]$rw["edge"][1]
                    $rwEdgePairs.Add($ra); $rwEdgePairs.Add($rb)
                    [void]$specialCells.Add($ra); [void]$specialCells.Add($rb)
                }
            }
        }
        $waterModArr = New-Object int[] $waterModCells.Count
        $waterModCells.CopyTo($waterModArr)
        $specialArr = New-Object int[] $specialCells.Count
        $specialCells.CopyTo($specialArr)

        $sw = [Diagnostics.Stopwatch]::StartNew()
        $nm = [DdoNavMesh3DBuilder]::Build(
            $triPts.ToArray(), $triFlags.ToArray(), $triCids.ToArray(),
            $wBoxes.ToArray(), $ladders.ToArray(),
            $doorBoxes.ToArray(), $doorIds.ToArray(), $doorPairs.ToArray(),
            $geomEdgePairs.ToArray(), $cellFlagPairs.ToArray(), $specialArr,
            $rwEdgePairs.ToArray(), $tpEdgePairs.ToArray(), $waterModArr,
            $seedPts.ToArray(), $cellAnch.ToArray(),
            $isPocketZ, $minX, $maxX, $minY, $maxY, $minZ, $maxZ
        )
        $sw.Stop()

        # Pack ultra-compact navMesh JSON structure onto geom (zero redundant UV/edge coords!)
        $pkArr = New-Object 'System.Collections.Generic.List[object]'
        foreach ($pk in $nm.Pockets) {
            $pkArr.Add([object[]]@(
                [Math]::Round($pk.MinX, 1), [Math]::Round($pk.MaxX, 1),
                [Math]::Round($pk.MinY, 1), [Math]::Round($pk.MaxY, 1),
                [Math]::Round($pk.Au, 5), [Math]::Round($pk.Bu, 2),
                [Math]::Round($pk.Av, 5), [Math]::Round($pk.Bv, 2),
                [Math]::Round($pk.PocketZ, 1)
            ))
        }
        $pArr = New-Object 'System.Collections.Generic.List[object]'
        foreach ($p in $nm.Polys) {
            $zAvg = 0.25 * ($p.Z00 + $p.Z10 + $p.Z01 + $p.Z11)
            $zTk = [int][Math]::Round(($zAvg - $nm.Z0) * 10.0)
            $pw = $p.Gx1 - $p.Gx0 + 1
            $ph = $p.Gy1 - $p.Gy0 + 1
            if ($p.Area -eq 0 -and $p.PocketIdx -eq 0) {
                $pArr.Add([object[]]@($p.Gx0, $p.Gy0, $pw, $ph, $zTk, $p.CellId))
            } elseif ($p.PocketIdx -eq 0) {
                $pArr.Add([object[]]@($p.Gx0, $p.Gy0, $pw, $ph, $zTk, $p.CellId, [int]$p.Area))
            } else {
                $pArr.Add([object[]]@($p.Gx0, $p.Gy0, $pw, $ph, $zTk, $p.CellId, [int]$p.Area, $p.PocketIdx))
            }
        }
        $eArr = New-Object 'System.Collections.Generic.List[object]'
        foreach ($e in $nm.Edges) {
            if ($e.IsBridge) {
                $eArr.Add([object[]]@($e.PA, $e.PB, $e.DoorIdx, $e.X0, $e.Y0, $e.X1, $e.Y1))
            } elseif ($e.DoorIdx -ge 0) {
                $eArr.Add([object[]]@($e.PA, $e.PB, $e.DoorIdx))
            } else {
                $eArr.Add([object[]]@($e.PA, $e.PB))
            }
        }
        $lArr = New-Object 'System.Collections.Generic.List[object]'
        foreach ($l in $nm.Links) {
            $lArr.Add([object[]]@($l.PA, $l.PB, $l.X0, $l.Y0, $l.Z0, $l.X1, $l.Y1, $l.Z1, $l.Kind, $l.Param))
        }
        $geom["navMesh"] = @{
            v       = 1
            cs      = $nm.CellSize
            ox      = $nm.Ox
            oy      = $nm.Oy
            z0      = $nm.Z0
            pockets = $pkArr.ToArray()
            doors   = [string[]]$nm.Doors.ToArray()
            polys   = $pArr.ToArray()
            edges   = $eArr.ToArray()
            links   = $lArr.ToArray()
        }
        $dirty = $true
        $builtCount++; $totalPolys += $nm.Polys.Count; $totalEdges += $nm.Edges.Count; $totalLinks += $nm.Links.Count
        $nmBytes = ([DdoNavMesh3DBuilder]::SerializeChunk($geom["navMesh"])).Length
        Write-Host ("  [NAVMESH] {0,-24} | cs={1:F2}m | walk={2,7} | polys={3,4} (pruned {4,4}) edges={5,5} links={6,3} | uvErr={7:F2}px | {8,5:F1} KB | {9}ms" -f `
            $qName, $nm.CellSize, $nm.WalkSpans, $nm.Polys.Count, $nm.PrunedPolys, $nm.Edges.Count, $nm.Links.Count, $nm.MaxUvResidual, ($nmBytes / 1024.0), $sw.ElapsedMilliseconds)
    }

    if ($dirty -and -not $DryRun) {
        $jsonOut = [DdoNavMesh3DBuilder]::SerializeChunk($chunkObj)
        $outTxt = "/* On-demand 3D Quest Map Pack Chunk: $($cf.BaseName) */`r`nif(typeof __ddoRegisterQuestMapChunk === `"function`") { __ddoRegisterQuestMapChunk(`"$($cf.BaseName)`", $jsonOut); }`r`n"
        [IO.File]::WriteAllText($cf.FullName, $outTxt, $utf8NoBom)
    }
}

$core.Dispose()
Write-Host ("`n=== 0.20m 3D CONVEX NAVMESH BUILD SUMMARY ===")
Write-Host ("  Quests baked : {0} | Total Polygons: {1} | Portals: {2} | 3D Off-Mesh Links: {3}" -f $builtCount, $totalPolys, $totalEdges, $totalLinks)
