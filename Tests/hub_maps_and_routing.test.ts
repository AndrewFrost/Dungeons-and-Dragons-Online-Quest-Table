import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

function loadRepoScripts(relFiles: string[], extraGlobals: Record<string, unknown> = {}) {
  const ctx: Record<string, unknown> = {
    console,
    Math,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    Boolean,
    JSON,
    Date,
    RegExp,
    Error,
    parseFloat,
    parseInt,
    isFinite,
    isNaN,
    Float32Array,
    Float64Array,
    Int32Array,
    Uint8Array,
    Uint32Array,
    localStorage: { getItem: () => null, setItem: () => {} },
    document: {
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, children: [], appendChild() {} }),
      body: { classList: { contains: () => true } }
    },
    ...extraGlobals
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext("function __ddoRegisterHubMapChunk(k, d) { if (typeof DDO_HUB_MAP_DATA !== 'undefined') DDO_HUB_MAP_DATA[k] = d; }", ctx);
  for (const rel of relFiles) {
    const abs = path.resolve(process.cwd(), rel);
    vm.runInContext(fs.readFileSync(abs, "utf8"), ctx, { filename: rel });
  }
  return ctx;
}

describe("Hub Maps, Sharn Chains, Fall Segments & Force-Add Routing", () => {
  it("resolves Masterminds of Sharn Part 1 & Part 2 transitive prerequisites in topological order", () => {
    const ctx = loadRepoScripts([
      "JavaScript/dat_Quest_Givers.js",
      "JavaScript/game_Reference.js"
    ]);
    const getPrereqs = ctx.get_Effective_Flagging_Prereqs_For_Quest as (name: string, allowBypass?: boolean) => string[] | null;
    const noRef = getPrereqs("No Refunds", false) || [];
    expect(noRef).toContain("A Sharn Welcome");
    expect(noRef).toContain("Red Rain");
    expect(noRef).toContain("Best Laid Plans");
    expect(noRef).toContain("The Same Old Song");
    expect(noRef).toContain("Just Business");
    expect(noRef.indexOf("A Sharn Welcome")).toBeLessThan(noRef.indexOf("Red Rain"));
    expect(noRef.indexOf("A Sharn Welcome")).toBeLessThan(noRef.indexOf("Just Business"));
    expect(noRef.indexOf("Red Rain")).toBeLessThan(noRef.indexOf("Just Business"));

    const reach = getPrereqs("Reach for the Sky", false) || [];
    expect(reach).toContain("A Sharn Welcome");
    expect(reach).toContain("Just Business");
    expect(reach).toContain("No Refunds");
    expect(reach).toContain("House of Pain");
    expect(reach).toContain("Blown Deadline");
    expect(reach.indexOf("Just Business")).toBeLessThan(reach.indexOf("No Refunds"));
    expect(reach.indexOf("No Refunds")).toBeLessThan(reach.indexOf("House of Pain"));
    expect(reach.indexOf("No Refunds")).toBeLessThan(reach.indexOf("Blown Deadline"));

    const getMinLvl = ctx.get_Quest_Min_Entry_Level as (row: Record<string, unknown>) => number;
    expect(getMinLvl({ adventure_Name: "A Sharn Welcome", adventure_Tier: "Heroic", level: 15 })).toBe(12);
    expect(getMinLvl({ adventure_Name: "No Refunds", adventure_Tier: "Heroic", level: 16 })).toBe(13);
    expect(getMinLvl({ adventure_Name: "No Refunds", adventure_Tier: "Legendary", level: 32 })).toBeGreaterThanOrEqual(20);
  });

  it("keeps Harbor -> Sharn 1-way arrival-only in both Sharn portal data and travel graph", () => {
    const ctx = loadRepoScripts([
      "JavaScript/game_Reference.js",
      "JavaScript/hub_Maps.js",
      "JavaScript/Map_Data/hubs/sharn.js"
    ]);
    const baseEdges = vm.runInContext("DDO_TRAVEL_BASE_EDGES", ctx) as string[][];
    const dirEdges = vm.runInContext("DDO_TRAVEL_DIRECTED_EDGES", ctx) as string[][];
    expect(baseEdges.some(e => (e[0] === "Harbor" && e[1] === "Sharn") || (e[0] === "Sharn" && e[1] === "Harbor"))).toBe(false);
    expect(dirEdges.some(e => e[0] === "Harbor" && e[1] === "Sharn")).toBe(true);
    expect(dirEdges.some(e => e[0] === "Sharn" && e[1] === "Harbor")).toBe(false);

    const sh = vm.runInContext('DDO_HUB_MAP_DATA["Sharn"]', ctx) as { portals: Array<{ key: string; arrival_Only?: boolean }> };
    const harborP = sh.portals.find(p => p.key === "Harbor");
    expect(harborP).toBeDefined();
    expect(harborP?.arrival_Only).toBe(true);
  });

  it("preserves Sharn Part 1 -> Part 2 topological order in precedence-aware 2-Opt", () => {
    const ctx = loadRepoScripts([
      "JavaScript/game_Reference.js",
      "JavaScript/hub_Maps.js",
      "JavaScript/travel_Proximity.js",
      "JavaScript/Map_Data/hubs/sharn.js"
    ]);
    const ordered = vm.runInContext(`
      const sh = DDO_HUB_MAP_DATA["Sharn"];
      const names = ["Reach for the Sky", "Blown Deadline", "House of Pain", "No Refunds", "Just Business", "The Same Old Song", "Best Laid Plans", "Red Rain", "A Sharn Welcome"];
      const items = names.map(n => sh.quests.find(q => q.name === n));
      order_Hub_Points_With_2Opt("Sharn", sh.portals[0], items, null, [], false).map(x => x.name);
    `, ctx) as string[];
    const idx = (n: string) => ordered.indexOf(n);
    expect(idx("A Sharn Welcome")).toBeLessThan(idx("Red Rain"));
    expect(idx("A Sharn Welcome")).toBeLessThan(idx("Best Laid Plans"));
    expect(idx("A Sharn Welcome")).toBeLessThan(idx("The Same Old Song"));
    expect(idx("Red Rain")).toBeLessThan(idx("Just Business"));
    expect(idx("Best Laid Plans")).toBeLessThan(idx("Just Business"));
    expect(idx("The Same Old Song")).toBeLessThan(idx("Just Business"));
    expect(idx("Just Business")).toBeLessThan(idx("No Refunds"));
    expect(idx("No Refunds")).toBeLessThan(idx("House of Pain"));
    expect(idx("No Refunds")).toBeLessThan(idx("Blown Deadline"));
    expect(idx("House of Pain")).toBeLessThan(idx("Reach for the Sky"));
    expect(idx("Blown Deadline")).toBeLessThan(idx("Reach for the Sky"));
  });

  it("eliminates all Sharn fallback pairs, blocks NE region, and segments drops/lifts", () => {
    const ctx = loadRepoScripts([
      "JavaScript/hub_Maps.js",
      "JavaScript/Map_Data/hubs/sharn.js"
    ]);
    const stats = vm.runInContext(`
      const sh = DDO_HUB_MAP_DATA["Sharn"];
      const ng = get_Parsed_Hub_NavGrid("Sharn");
      let neWalk = 0;
      for (let r = 0; r < ng.rows; r++) {
        const v = (r + 0.5) * ng.cs;
        for (let c = 0; c < ng.cols; c++) {
          const u = (c + 0.5) * ng.cs;
          if (((u >= 342 && v <= 122) || (u >= 488 && v <= 176)) && ng.cells[r * ng.cols + c] !== 0) neWalk++;
        }
      }
      const nodes = [sh.portals[0], ...sh.quests];
      let fallbacks = 0;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = 0; j < nodes.length; j++) {
          if (i === j) continue;
          const r = compute_Hub_NavGrid_Route("Sharn", sh, ng, nodes[i], nodes[j], { u: nodes[i].u, v: nodes[i].v }, { u: nodes[j].u, v: nodes[j].v }, null, false);
          if (r.is_Fallback) fallbacks++;
        }
      }
      const jb = sh.quests.find(q => q.name === "Just Business");
      const nr = sh.quests.find(q => q.name === "No Refunds");
      const jbToNr = compute_Hub_NavGrid_Route("Sharn", sh, ng, jb, nr, { u: jb.u, v: jb.v }, { u: nr.u, v: nr.v }, null, false);
      const nrToJb = compute_Hub_NavGrid_Route("Sharn", sh, ng, nr, jb, { u: nr.u, v: nr.v }, { u: jb.u, v: jb.v }, null, false);
      ({
        neWalk,
        fallbacks,
        totalPairs: nodes.length * (nodes.length - 1),
        jbHasDrop: jbToNr.has_Drop,
        jbSegKinds: jbToNr.segments.map(s => s.kind),
        jbDropDz: (jbToNr.segments.find(s => s.kind === "drop") || {}).dz_M || 0,
        nrSegKinds: nrToJb.segments.map(s => s.kind)
      });
    `, ctx) as {
      neWalk: number;
      fallbacks: number;
      totalPairs: number;
      jbHasDrop: boolean;
      jbSegKinds: string[];
      jbDropDz: number;
      nrSegKinds: string[];
    };

    expect(stats.neWalk).toBe(0);
    expect(stats.fallbacks).toBe(0);
    expect(stats.totalPairs).toBe(210);
    expect(stats.jbHasDrop).toBe(true);
    expect(stats.jbSegKinds).toContain("drop");
    expect(stats.jbSegKinds[0]).toBe("walk");
    expect(stats.jbSegKinds[stats.jbSegKinds.length - 1]).toBe("walk");
    expect(stats.jbDropDz).toBeGreaterThan(20);
    expect(stats.nrSegKinds).toContain("teleport");
  });

  it("renders full southern Amrath island bounds and places Devil Battlefield Amrath portal at shav_devils", () => {
    const ctx = loadRepoScripts([
      "JavaScript/hub_Maps.js",
      "JavaScript/Map_Data/hubs/shavarath_amrath.js",
      "JavaScript/Map_Data/hubs/devil_battlefield.js"
    ]);
    const am = vm.runInContext('DDO_HUB_MAP_DATA["Shavarath (Amrath)"]', ctx) as {
      width: number;
      height: number;
      calibration: { ax: number; bx: number; ay: number; by: number };
      portals: Array<{ u: number; v: number }>;
      quests: Array<{ u: number; v: number }>;
      pois: Array<{ u: number; v: number }>;
    };
    const minY = am.calibration.by + am.calibration.ay * am.height;
    expect(minY).toBeLessThanOrEqual(3435);
    for (const pin of [...am.portals, ...am.quests, ...am.pois]) {
      expect(pin.u).toBeGreaterThanOrEqual(4);
      expect(pin.u).toBeLessThanOrEqual(am.width - 4);
      expect(pin.v).toBeGreaterThanOrEqual(4);
      expect(pin.v).toBeLessThanOrEqual(am.height - 4);
    }

    const db = vm.runInContext('DDO_HUB_MAP_DATA["Devil Battlefield"]', ctx) as {
      portals: Array<{ key: string; u: number; v: number; oz?: number }>;
    };
    const amPortal = db.portals.find(p => p.key === "Shavarath (Amrath)");
    expect(amPortal).toBeDefined();
    expect(Math.hypot((amPortal?.u || 0) - 513.3, (amPortal?.v || 0) - 707.6)).toBeLessThan(20);
    expect(amPortal?.oz).toBeCloseTo(167.8, 0);
  });

  it("forces low-weight quests into hub sweep & respects min entry level", () => {
    const ctx = loadRepoScripts([
      "JavaScript/game_Reference.js",
      "JavaScript/hub_Maps.js",
      "JavaScript/travel_Proximity.js",
      "JavaScript/Map_Data/hubs/sharn.js",
      "JavaScript/hub_Map_UI.js"
    ]);
    const res = vm.runInContext(`
      const sh = DDO_HUB_MAP_DATA["Sharn"];
      const mkEntry = (name, wt, forced, minLvl) => {
        const q = sh.quests.find(x => x.name === name);
        return {
          name,
          u: q.u, v: q.v, oz: q.oz, disp_U: q.u, disp_V: q.v,
          row_ID: "Heroic::" + name,
          row: { adventure_Name: name, adventure_Tier: "Heroic", level: minLvl + 3 },
          visible: true,
          completed: false,
          skip_This_Life: false,
          force_Include_This_Life: forced,
          min_Entry_Lvl: minLvl,
          wt,
          time: 10,
          wishlist_Items: [],
          status: forced ? "recommended" : (wt < 0.5 ? "skip" : "standard"),
          skip_Reason: "",
          not_Routed_Reason: "",
          shared_Chain_Steps: []
        };
      };
      const entries = [
        mkEntry("A Sharn Welcome", 5.0, false, 12),
        mkEntry("Red Rain", 4.0, false, 12),
        mkEntry("Best Laid Plans", 3.5, false, 12),
        mkEntry("The Same Old Song", 0.01, true, 12),
        mkEntry("Kill Ten Rats", 0.01, false, 12),
        mkEntry("No Refunds", 0.01, true, 13)
      ];
      // Simulate L12 character: The Same Old Song (min L12) MUST be included; No Refunds (min L13) MUST wait!
      get_Effective_Level = () => 12;
      has_Explicit_Level_Or_Character = () => true;
      const sweep = build_Hub_Map_Sweep_Sequence("Sharn", entries, sh.portals[0], "wt_sweep", null, []);
      ({
        stepNames: sweep.steps.map(s => s.name),
        noRefundsReason: entries.find(e => e.name === "No Refunds").not_Routed_Reason
      });
    `, ctx) as { stepNames: string[]; noRefundsReason: string };

    expect(res.stepNames).toContain("The Same Old Song");
    expect(res.stepNames).not.toContain("Kill Ten Rats");
    expect(res.stepNames).not.toContain("No Refunds");
    expect(res.noRefundsReason).toMatch(/L13/);
  });

  it("tier-scopes forced prereqs and terminates cleanly when forced quests are blocked past target_XP", () => {
    const ctx = loadRepoScripts([
      "JavaScript/dat_Quest_Givers.js",
      "JavaScript/game_Reference.js",
      "JavaScript/hub_Maps.js",
      "JavaScript/travel_Proximity.js",
      "JavaScript/Map_Data/hubs/sharn.js"
    ]);
    const out = vm.runInContext(`
      active_Timing_Profile_Name = "Default";
      proximity_Min_WT_Cutoff = 0;
      underlevel_Time_Slowdown_Input_Box_Element = { value: "0" };
      get_Row_ID = (r) => r.adventure_Tier + "::" + r.adventure_Name;
      get_Effective_Difficulty = () => "R1";
      get_Preferred_Reaper_Level = () => 1;
      get_Active_Travel_Access_Config = () => ({});
      get_Effective_Current_Hub_Info = () => ({ hub: "Sharn", raw_Loc: "Sharn", source: "manual" });
      get_Location_Hub_Info = () => ({ hub: "Sharn", realm: "Eberron", overhead: 1 });
      get_Travel_Nodes_For_Location = () => ["Sharn"];
      get_Cumulative_XP_For_Level = (lv) => lv * 1000;

      const mkRow = (name, tier, level, wt, xp, forced = false) => ({
        adventure_Name: name,
        adventure_Tier: tier,
        adventure_Type: "Quest",
        location: "Sharn",
        level,
        total_Weight: wt,
        _base_Weight_No_Proximity: wt,
        total_Experience: xp,
        available_Favor: 12,
        base_Time: { Default: 5 },
        travel_Time: { Default: 0.5 },
        saga_Contribution: "-",
        completed: false,
        skip_This_Life: false,
        force_Include_This_Life: forced
      });
      const mkTr = (filtered) => ({ classList: { contains: (c) => filtered && c === "is_Filtered" } });

      // Scenario 1: Heroic No Refunds forced at L15; Legendary rows exist but are filtered out -> zero Legendary rows scheduled!
      get_Effective_Level = () => 15;
      table_Body_Array = [
        mkRow("A Sharn Welcome", "Heroic", 15, 2.0, 5000, false),
        mkRow("Red Rain", "Heroic", 15, 2.0, 5000, false),
        mkRow("Best Laid Plans", "Heroic", 15, 2.0, 5000, false),
        mkRow("The Same Old Song", "Heroic", 15, 2.0, 5000, false),
        mkRow("Just Business", "Heroic", 15, 2.0, 5000, false),
        mkRow("No Refunds", "Heroic", 16, 0.01, 5000, true),
        mkRow("A Sharn Welcome", "Legendary", 32, 9.0, 50000, false),
        mkRow("Red Rain", "Legendary", 32, 9.0, 50000, false),
        mkRow("Best Laid Plans", "Legendary", 32, 9.0, 50000, false),
        mkRow("The Same Old Song", "Legendary", 32, 9.0, 50000, false),
        mkRow("Just Business", "Legendary", 32, 9.0, 50000, false),
        mkRow("No Refunds", "Legendary", 32, 9.0, 50000, false)
      ];
      table_Row_Elements = table_Body_Array.map(r => mkTr(r.adventure_Tier === "Legendary"));
      const r1 = compute_Optimal_Session_Route({ budget: "next_lvl", skip_Done: true, skip_Raids: true, skip_Ransack: true, flag_First: true, opener_Bypass: false });

      // Scenario 2: Blocked forced quest (min L12 but requires No Refunds min L13) at L12 with 3 filler quests worth 2000 XP each (target_XP = 1000)
      get_Effective_Level = () => 12;
      table_Body_Array = [
        mkRow("Filler A", "Heroic", 12, 5.0, 2000, false),
        mkRow("Filler B", "Heroic", 12, 4.9, 2000, false),
        mkRow("Filler C", "Heroic", 12, 4.8, 2000, false),
        mkRow("No Refunds", "Heroic", 16, 0.01, 5000, false),
        mkRow("Reach for the Sky", "Heroic", 15, 0.01, 5000, true)
      ];
      table_Row_Elements = table_Body_Array.map(() => mkTr(false));
      const r2 = compute_Optimal_Session_Route({ budget: "next_lvl", skip_Done: true, skip_Raids: true, skip_Ransack: true, flag_First: true, opener_Bypass: false });

      ({
        s1Rows: r1.steps.map(s => s.row.adventure_Tier + "::" + s.row.adventure_Name),
        s2Rows: r2.steps.map(s => s.row.adventure_Name),
        s2XP: r2.total_XP
      });
    `, ctx) as { s1Rows: string[]; s2Rows: string[]; s2XP: number };

    expect(out.s1Rows).toContain("Heroic::No Refunds");
    expect(out.s1Rows.some(k => k.startsWith("Legendary::"))).toBe(false);
    const hIdx = (n: string) => out.s1Rows.indexOf("Heroic::" + n);
    expect(hIdx("A Sharn Welcome")).toBeGreaterThanOrEqual(0);
    expect(hIdx("A Sharn Welcome")).toBeLessThan(hIdx("Red Rain"));
    expect(hIdx("Red Rain")).toBeLessThan(hIdx("Just Business"));
    expect(hIdx("Just Business")).toBeLessThan(hIdx("No Refunds"));

    // Must stop immediately after hitting target_XP (1000) when remaining forced quest is blocked by ineligible prereq
    expect(out.s2XP).toBeGreaterThanOrEqual(1000);
    expect(out.s2Rows).toHaveLength(1);
    expect(out.s2Rows[0]).toBe("Filler A");
  });

  it("uses road styling for Vale-Twelve and routes all Sharn Cliffside Docks & Cogs destinations cleanly", () => {
    const ctx = loadRepoScripts([
      "JavaScript/hub_Maps.js",
      "JavaScript/Map_Data/hubs/sharn_cliffside_docks.js",
      "JavaScript/Map_Data/hubs/the_cogs.js"
    ]);
    const res = vm.runInContext(`
      const valeEdge = DDO_WORLD_ATLAS_PHYSICAL_EDGES.find(e =>
        (e.a === "The Twelve" && e.b === "Vale of Twilight") ||
        (e.a === "Vale of Twilight" && e.b === "The Twelve")
      );
      function decRLE(s) {
        let o = "";
        const re = /(\\d*)([^0-9])/g;
        let m;
        while ((m = re.exec(s)) !== null) o += m[2].repeat(m[1] ? Number(m[1]) : 1);
        return o;
      }

      // Sharn Cliffside Docks
      const docks = DDO_HUB_MAP_DATA["Sharn Cliffside Docks"];
      const dNg = get_Parsed_Hub_NavGrid("Sharn Cliffside Docks");
      const dStart = docks.portals.find(p => p.key === docks.default_Arrival);
      const dQuests = docks.quests.map(q => {
        const r = compute_Hub_NavGrid_Route("Sharn Cliffside Docks", docks, dNg, dStart, q, { u: dStart.u, v: dStart.v }, { u: q.u, v: q.v }, null, false);
        return { name: q.name, ok: !r.is_Fallback && r.points.length > 2 };
      });

      // The Cogs
      const cogs = DDO_HUB_MAP_DATA["The Cogs"];
      const cNg = get_Parsed_Hub_NavGrid("The Cogs");
      const cStart = cogs.portals.find(p => p.key === cogs.default_Arrival);
      const cAlc = cogs.portals.find(p => p.key === "Alcorin's Forge");
      let badZ = 0, eastLava = 0;
      for (let r = 0; r < cNg.rows; r++) {
        const row = decRLE(cogs.navGrid.grid[r]);
        for (let c = 0; c < row.length; c++) {
          const i = r * cNg.cols + c;
          if (cNg.cells[i] !== 0 && cNg.z0[i] <= -500) badZ++;
          if (row[c] === "l" && (c + 0.5) * cNg.cs > 560) eastLava++;
        }
      }
      const cTargets = [...cogs.quests, { name: "Alcorin's Forge", u: cAlc.u, v: cAlc.v, oz: cAlc.oz }];
      const cRoutes = cTargets.map(t => {
        const r = compute_Hub_NavGrid_Route("The Cogs", cogs, cNg, cStart, t, { u: cStart.u, v: cStart.v }, { u: t.u, v: t.v }, null, false);
        return { name: t.name, ok: !r.is_Fallback && r.points.length > 2, pts: r.points.length, m: Math.round(r.meters || 0) };
      });

      ({
        valeKind: valeEdge ? valeEdge.kind : null,
        docks: {
          defaultArrival: docks.default_Arrival,
          portalKeys: docks.portals.map(p => p.key),
          northPortalsV: docks.portals.map(p => p.v),
          quests: dQuests
        },
        cogs: {
          defaultArrival: cogs.default_Arrival,
          startU: cStart.u,
          startV: cStart.v,
          hasAlcorin: Boolean(cAlc),
          badZ,
          eastLava,
          zStep: cNg.zStep,
          routes: cRoutes
        }
      });
    `, ctx) as {
      valeKind: string | null;
      docks: { defaultArrival: string; portalKeys: string[]; northPortalsV: number[]; quests: Array<{ name: string; ok: boolean }> };
      cogs: { defaultArrival: string; startU: number; startV: number; hasAlcorin: boolean; badZ: number; eastLava: number; zStep: number; routes: Array<{ name: string; ok: boolean; pts: number; m: number }> };
    };

    expect(res.valeKind).toBe("road");

    expect(res.docks.defaultArrival).toBe("Sharn");
    expect(res.docks.portalKeys).toContain("Sharn");
    expect(res.docks.portalKeys).toContain("Harbor");
    expect(res.docks.portalKeys).toContain("__Teleport__");
    expect(res.docks.portalKeys).not.toContain("__Entry__");
    for (const v of res.docks.northPortalsV) { expect(v).toBeLessThan(230); }
    expect(res.docks.quests.length).toBe(6);
    for (const q of res.docks.quests) { expect(q.ok, `Docks quest unreachable: ${q.name}`).toBe(true); }

    expect(res.cogs.defaultArrival).toBe("Sharn");
    expect(res.cogs.startU).toBeLessThan(230);
    expect(res.cogs.startV).toBeGreaterThan(440);
    expect(res.cogs.startV).toBeLessThan(520);
    expect(res.cogs.hasAlcorin).toBe(true);
    expect(res.cogs.badZ).toBe(0);
    expect(res.cogs.eastLava).toBeGreaterThan(100);
    expect(res.cogs.zStep).toBeGreaterThan(0);
    expect(res.cogs.routes.length).toBe(9);
    for (const rt of res.cogs.routes) { expect(rt.ok, `Cogs route failed: ${rt.name} (${JSON.stringify(rt)})`).toBe(true); }
  });
});
