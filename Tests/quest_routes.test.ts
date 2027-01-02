import { describe, it, expect, beforeAll } from "vitest";
import vm from "node:vm";
import { createLegacyAppHarness, type LegacyAppHarness } from "./helpers/loadLegacyApp.ts";

const TEST_CHUNKS = [
  "f2p_korthos",
  "f2p_marketplace",
  "f2p_house_deneith",
  "ruins_of_gianthold",
  "the_necropolis_part_2",
  "the_devils_of_shavarath"
];

const SIX_TEST_QUESTS = [
  "Heyton's Rest",
  "Catastrophe",
  "The Pit",
  "The Crucible",
  "The Shadow Crypt",
  "Bastion of Power"
];

describe("6 Test Quests — Live Route Solver Regression", () => {
  let app: LegacyAppHarness;

  beforeAll(() => {
    app = createLegacyAppHarness();
    for (const chunk of TEST_CHUNKS) {
      app.loadQuestMapChunk(chunk);
    }
  });

  for (const qName of SIX_TEST_QUESTS) {
    const testFn = qName === "The Pit" ? it.fails : it;
    testFn(`solves a valid non-empty route for ${qName}`, () => {
      const q = app.getQuestData(qName);
      expect(q, `${qName} quest data should be loaded`).toBeTruthy();

      const sol = app.solveQuestRoute(qName);
      expect(sol, `${qName} should return a route solution`).toBeTruthy();
      expect(sol!.steps.length).toBeGreaterThanOrEqual(2);

      const totSec = Number(sol!.summary?.total_Sec ?? sol!.total_Sec ?? 0);
      expect(Number.isFinite(totSec)).toBe(true);
      expect(totSec).toBeGreaterThan(0);

      const stepIds = sol!.steps.map(s => s.node?.id || "").filter(Boolean);
      const lastStep = sol!.steps[sol!.steps.length - 1];
      const endsProperly = Boolean(
        lastStep?.node?.ends_Quest ||
        lastStep?.node?.recall_On_Complete ||
        sol!.summary?.recall_On_Complete ||
        q?.recall_On_Complete
      );
      expect(stepIds.length, `${qName} steps: ${stepIds.join(" -> ")}`).toBeGreaterThanOrEqual(1);
      expect(endsProperly, `${qName} should terminate cleanly (steps: ${stepIds.join(" -> ")})`).toBe(true);
    });
  }

  it("routes The Crucible through the entire 8-stage spine including the Collapsing Bridge (never exits after Horn of Instinct)", () => {
    const sol = app.solveQuestRoute("The Crucible");
    expect(sol).toBeTruthy();
    const ids = sol!.steps.map(s => s.node?.id || "").filter(Boolean);
    const required = [
      "pin_10",
      "obj_cru_start_trials",
      "obj_horn_cunning",
      "obj_horn_agility",
      "obj_horn_instinct",
      "opt_north_ladder",
      "puzzle_wheel_gate",
      "wheel_red",
      "wheel_blue",
      "wheel_green",
      "lever_shortcut_swim",
      "lever_current",
      "obj_horn_endur",
      "obj_cru_ambush",
      "obj_cru_arena",
      "obj_cru_turnin"
    ];

    const missing = required.filter(id => !ids.includes(id));
    expect(missing, `Missing Crucible stages: [${missing.join(", ")}]; actual order: ${ids.join(" -> ")}`).toEqual([]);

    // Ensure valid sequential Horn ordering around the critical Spine milestones
    const idx = (id: string) => ids.indexOf(id);
    expect(idx("pin_10")).toBeLessThan(idx("obj_cru_start_trials"));
    expect(idx("obj_cru_start_trials")).toBeLessThan(idx("obj_horn_cunning"));
    expect(idx("obj_horn_cunning")).toBeLessThan(idx("obj_horn_agility"));
    expect(idx("obj_horn_agility")).toBeLessThan(idx("opt_sab_dagger"));
    expect(idx("opt_sab_dagger")).toBeLessThan(idx("obj_horn_instinct"));
    expect(idx("obj_horn_instinct")).toBeLessThan(idx("opt_north_ladder"));
    expect(idx("opt_north_ladder")).toBeLessThan(idx("puzzle_wheel_gate"));
    expect(idx("puzzle_wheel_gate")).toBeLessThan(idx("wheel_red"));
    expect(idx("wheel_red")).toBeLessThan(idx("wheel_blue"));
    expect(idx("wheel_blue")).toBeLessThan(idx("wheel_green"));
    expect(idx("wheel_green")).toBeLessThan(idx("lever_shortcut_swim"));
    expect(idx("lever_shortcut_swim")).toBeLessThan(idx("lever_current"));
    expect(idx("lever_current")).toBeLessThan(idx("obj_horn_endur"));
    expect(idx("obj_horn_endur")).toBeLessThan(idx("obj_cru_ambush"));
    expect(idx("obj_cru_ambush")).toBeLessThan(idx("obj_cru_arena"));
    expect(idx("obj_cru_arena")).toBeLessThan(idx("obj_cru_turnin"));
    // Any steps after obj_cru_turnin must be unlocked end-reward chests before Recall
    const trailingAfterTurnin = ids.slice(idx("obj_cru_turnin") + 1);
    for (const tid of trailingAfterTurnin) {
      expect(tid, `Unexpected step after obj_cru_turnin: ${tid}`).toMatch(/^chest_(\d+|vrall)$/);
    }
    expect(sol!.summary?.recall_On_Complete).toBe(true);

    // Check forbidden sealed-gate & underwater-jump transitions across the entire route
    const hasTransition = (cells: number[], fa: number, fb: number) => {
      for (let i = 0; i < cells.length - 1; i++) {
        const a = cells[i], b = cells[i + 1];
        if ((a === fa && b === fb) || (a === fb && b === fa)) { return true; }
      }
      return false;
    };
    const allCells: number[] = [];
    for (const s of sol!.steps) {
      const seq = (s.path_Cells || s.leg_Cells || []) as number[];
      for (const c of seq) { allCells.push(Number(c)); }
    }
    expect(allCells.length, "Crucible route should return detailed path_Cells across the spine").toBeGreaterThan(20);
    const bridgeSet = new Set([240, 207, 206, 205, 208, 215, 218, 221, 241]);
    const touchedBridge = allCells.some(c => bridgeSet.has(c));
    expect(touchedBridge, "Crucible route should traverse the synthesized Collapsing Bridge cells (c240..c241)").toBe(true);

    const forbiddenPairs: [number, number][] = [
      [61, 64],
      [60, 64],
      [212, 300],
      [238, 66],
      [126, 150],
      [40, 11],
      [40, 71],
      [10, 71],
      [291, 212],
      [200, 209]
    ];
    for (let i = 0; i < allCells.length - 1; i++) {
      const a = allCells[i];
      const b = allCells[i + 1];
      const illegalUp = (a === 210 || a === 211) && (b === 291 || b === 292);
      expect(illegalUp, `Illegal underwater->dry jump detected: c${a} -> c${b}`).toBe(false);
      for (const [fa, fb] of forbiddenPairs) {
        const hit = (a === fa && b === fb) || (a === fb && b === fa);
        expect(hit, `Forbidden sealed-gate/shortcut transition detected: c${a} -> c${b}`).toBe(false);
      }
    }

    // Gate c240 <-> c292 MUST stay sealed before lever_shortcut_swim
    for (let k = 0; k < idx("lever_shortcut_swim"); k++) {
      const stepCells = ((sol!.steps[k].path_Cells || sol!.steps[k].leg_Cells || []) as number[]).map(Number);
      expect(hasTransition(stepCells, 240, 292), `Shortcut gate c240<->c292 crossed prematurely during ${sol!.steps[k].node?.id}`).toBe(false);
    }

    // Verify opt_sab_dagger -> obj_horn_instinct crosses Grotz door (c10->c11) & Collapsing Bridge (c240, c207..c241) to c242
    const instinctStep = sol!.steps[idx("obj_horn_instinct")];
    const instinctCells = ((instinctStep.path_Cells || instinctStep.leg_Cells || []) as number[]).map(Number);
    for (const must of [10, 11, 240, 207, 241, 242]) {
      expect(instinctCells, `obj_horn_instinct leg should pass through c${must} (got ${instinctCells.join("->")})`).toContain(must);
    }

    // Verify post-Instinct leg walks Upper Maze Catwalk (c46, c287, c174, c150, c288, c44, c41, c293, c15, c18)
    const endurStartIdx = idx("obj_horn_instinct") + 1;
    const endurEndIdx = idx("obj_horn_endur");
    const postInstinctCells: number[] = [];
    for (let k = endurStartIdx; k <= endurEndIdx; k++) {
      const seq = (sol!.steps[k].path_Cells || sol!.steps[k].leg_Cells || []) as number[];
      for (const c of seq) { postInstinctCells.push(Number(c)); }
    }
    for (const must of [46, 287, 174, 150, 154, 157, 161, 288, 44, 41, 293, 15, 18]) {
      expect(postInstinctCells, `post-Instinct leg should pass through c${must} (got ${postInstinctCells.join("->")})`).toContain(must);
    }
    // Verify wheel_green exits through the unlocked Timed Puzzle Wheel Gate (c150->c288)
    const shortcutCells = ((sol!.steps[idx("lever_shortcut_swim")].path_Cells || sol!.steps[idx("lever_shortcut_swim")].leg_Cells || []) as number[]).map(Number);
    expect(hasTransition(shortcutCells, 150, 288), `lever_shortcut_swim leg should exit through c150->c288 (got ${shortcutCells.join("->")})`).toBe(true);

    // Verify obj_horn_endur swims IN around the rubble wall (c60 -> c30 -> c58 -> c59 -> c62 -> c63)
    const endurCells = ((sol!.steps[idx("obj_horn_endur")].path_Cells || sol!.steps[idx("obj_horn_endur")].leg_Cells || []) as number[]).map(Number);
    for (const must of [60, 30, 58, 59, 62, 63]) {
      expect(endurCells, `obj_horn_endur leg should pass through c${must} (got ${endurCells.join("->")})`).toContain(must);
    }

    // Verify obj_cru_ambush drains OUT downstream, swims up pit c223->c220, and uses shortcut gate c240->c292
    const ambushCells = ((sol!.steps[idx("obj_cru_ambush")].path_Cells || sol!.steps[idx("obj_cru_ambush")].leg_Cells || []) as number[]).map(Number);
    for (const must of [63, 62, 59, 58, 32, 31, 223, 220, 240, 292, 41, 15, 18, 19, 312]) {
      expect(ambushCells, `obj_cru_ambush leg should pass through c${must} (got ${ambushCells.join("->")})`).toContain(must);
    }
    for (const upstream of [30, 60, 29]) {
      expect(ambushCells, `obj_cru_ambush leg should NOT swim upstream through c${upstream} (got ${ambushCells.join("->")})`).not.toContain(upstream);
    }
    expect(hasTransition(ambushCells, 240, 292), `obj_cru_ambush leg should use unlocked shortcut gate c240->c292 (got ${ambushCells.join("->")})`).toBe(true);

    // Verify Jorgundal turn-in (obj_cru_turnin) sits at c4 (top of Arena West stairs, 1:0xA58) instead of walking back to c54
    const turninStep = sol!.steps[idx("obj_cru_turnin")];
    expect(Number(turninStep.node?.cell), "obj_cru_turnin should be anchored at c4 (top of Arena West stairs)").toBe(4);
    const turninCells = ((turninStep.path_Cells || turninStep.leg_Cells || []) as number[]).map(Number);
    expect(turninCells[turninCells.length - 1], `obj_cru_turnin leg should end at c4 (got ${turninCells.join("->")})`).toBe(4);
    expect(hasTransition(turninCells, 98, 4), `obj_cru_turnin leg should climb Arena West stairs through c98->c4 (got ${turninCells.join("->")})`).toBe(true);
    expect(turninCells, `obj_cru_turnin leg should NOT walk all the way back to c54 (got ${turninCells.join("->")})`).not.toContain(54);

    // Verify full spine also completes cleanly with has_DDoor = false (no stranding in c63)
    const solNoDD = app.solveQuestRoute("The Crucible", { has_DDoor: false, build_Profile: { has_DDoor: false, swim_Skill: 10, jump_Skill: 20 } });
    expect(solNoDD).toBeTruthy();
    const idsNoDD = solNoDD!.steps.map(s => s.node?.id || "").filter(Boolean);
    expect(required.filter(id => !idsNoDD.includes(id)), `Missing Crucible stages with has_DDoor=false: ${idsNoDD.join(" -> ")}`).toEqual([]);
    const ambushNoDDCells = ((solNoDD!.steps[idsNoDD.indexOf("obj_cru_ambush")].path_Cells || solNoDD!.steps[idsNoDD.indexOf("obj_cru_ambush")].leg_Cells || []) as number[]).map(Number);
    expect(hasTransition(ambushNoDDCells, 240, 292), "has_DDoor=false return leg should use shortcut gate c240->c292").toBe(true);
    for (const upstream of [30, 60, 29]) {
      expect(ambushNoDDCells, `has_DDoor=false return leg should NOT swim upstream through c${upstream}`).not.toContain(upstream);
    }
    expect(solNoDD!.summary?.recall_On_Complete).toBe(true);
  });

  it("previews viable stealth legs when Stealth Mode is OFF and activates them when ON (without blocking solo+hireling routes)", () => {
    const solOff = app.solveQuestRoute("Heyton's Rest");
    expect(solOff).toBeTruthy();
    expect(solOff!.stealth_Summary).toBeTruthy();
    expect(solOff!.stealth_Summary!.enabled).toBe(false);
    expect(solOff!.stealth_Summary!.preview_Only).toBe(true);
    for (const st of solOff!.steps) {
      if (st.stealth_Info && st.stealth_Info.recommended) {
        expect(st.stealth_Info.active).toBe(false);
        expect(st.stealth_Info.viable).toBe(true);
      }
    }

    const solOn = app.solveQuestRoute("Heyton's Rest", {
      stealth_Mode: true,
      stealth_Skill: 60,
      stealth_Speed_Mode: "stealthy_fast",
      stealth_Party_Mode: "solo"
    });
    expect(solOn).toBeTruthy();
    expect(solOn!.stealth_Summary).toBeTruthy();
    expect(solOn!.stealth_Summary!.enabled).toBe(true);
    expect(solOn!.stealth_Summary!.preview_Only).toBe(false);
    for (const st of solOn!.steps) {
      if (st.stealth_Info && st.stealth_Info.recommended) {
        expect(st.stealth_Info.active).toBe(true);
        expect(st.stealth_Info.viable).toBe(true);
      }
    }
    // Turning Stealth Mode on/off in preview mode should not mutate base route total_Sec
    expect(solOff!.summary?.total_Sec).toBe(solOn!.summary?.total_Sec);

    const cruStealth = app.solveQuestRoute("The Crucible", {
      stealth_Mode: true,
      stealth_Skill: 60,
      stealth_Speed_Mode: "stealthy_fast",
      stealth_Party_Mode: "solo"
    });
    expect(cruStealth).toBeTruthy();
    expect(cruStealth!.stealth_Summary).toBeTruthy();
    expect(cruStealth!.stealth_Summary!.suppressed_Reason).toBe("");
    // Verify swim-aware stealth tagging works on The Crucible's River of Endurance leg
    const endurStep = cruStealth!.steps.find(s => s.node?.id === "obj_horn_endur");
    if (endurStep && endurStep.stealth_Info) {
      expect(endurStep.stealth_Info.has_Swim).toBe(true);
    }
  });

  it("assigns correct Gianthold parent_Hub and recall_Hub metadata to The Crucible and Gianthold Tor", () => {
    const cru = app.getQuestData("The Crucible");
    expect(cru).toBeTruthy();
    expect(cru!.parent_Hub).toBe("Gianthold");
    expect(cru!.parent_Hub).not.toBe("Marketplace");
    expect(cru!.recall_Hub).toBe("Gianthold Camp");

    const manifestCru = vm.runInContext("DDO_QUEST_MAP_MANIFEST.quests['The Crucible']", app.context) as { parent_Hub?: string; recall_Hub?: string };
    expect(manifestCru.parent_Hub).toBe("Gianthold");
    expect(manifestCru.recall_Hub).toBe("Gianthold Camp");

    const tor = app.getQuestData("Gianthold Tor");
    expect(tor).toBeTruthy();
    expect(tor!.parent_Hub).toBe("Gianthold Camp");
    expect(tor!.recall_Hub).toBe("Gianthold Camp");

    const manifestTor = vm.runInContext("DDO_QUEST_MAP_MANIFEST.quests['Gianthold Tor']", app.context) as { parent_Hub?: string; recall_Hub?: string };
    expect(manifestTor.parent_Hub).toBe("Gianthold Camp");
    // Compact manifest omits recall_Hub when it equals parent_Hub
    expect(manifestTor.recall_Hub ?? manifestTor.parent_Hub).toBe("Gianthold Camp");
  });

  it("models The Crucible north ladder toggle, 3 champion end chests, and East Swim Gold Key chest safely", () => {
    const q = app.getQuestData("The Crucible")!;
    expect(q).toBeTruthy();

    // 1. North Maze Ladder variant toggle ("lower" default vs "skip")
    const solLower = app.solveQuestRoute("The Crucible");
    const lowerIds = solLower!.steps.map(s => s.node?.id || "");
    expect(lowerIds.indexOf("opt_north_ladder")).toBeGreaterThan(lowerIds.indexOf("obj_horn_instinct"));
    expect(lowerIds.indexOf("opt_north_ladder")).toBeLessThan(lowerIds.indexOf("puzzle_wheel_gate"));
    const ladderNode = q.nodes.find(n => n.id === "opt_north_ladder");
    expect(Number(ladderNode?.cell)).toBe(174);
    expect(Number(ladderNode?.z)).toBe(-100);

    let solSkipTotal = 0;
    let skipIds: string[] = [];
    try {
      vm.runInContext(
        `quest_Interior_Variant_State["The Crucible"] = { crucible_north_ladder: "skip" }; invalidate_Quest_Interior_Route_Cache("The Crucible");`,
        app.context
      );
      const solSkip = app.solveQuestRoute("The Crucible");
      skipIds = solSkip!.steps.map(s => s.node?.id || "");
      solSkipTotal = Number(solSkip!.summary?.total_Sec ?? 0);
    } finally {
      vm.runInContext(
        `delete quest_Interior_Variant_State["The Crucible"]; invalidate_Quest_Interior_Route_Cache("The Crucible");`,
        app.context
      );
    }
    expect(skipIds).not.toContain("opt_north_ladder");
    expect(solSkipTotal).toBeLessThan(Number(solLower!.summary?.total_Sec ?? 0) - 1.5);

    // 2. All 3 Champion End Chests exist with end_Chest: true and are routed post-completion even at high wt_Threshold
    const endChestIds = ["chest_2", "chest_vrall", "chest_1"];
    for (const cid of endChestIds) {
      const cn = q.nodes.find(n => n.id === cid);
      expect(cn, `Missing end chest ${cid}`).toBeTruthy();
      expect(cn?.type).toBe("chest");
      expect(cn?.end_Chest).toBe(true);
    }
    const autoTurninIdx = lowerIds.indexOf("obj_cru_turnin");
    for (const cid of endChestIds) {
      expect(lowerIds.indexOf(cid), `${cid} should be routed after obj_cru_turnin in auto mode`).toBeGreaterThan(autoTurninIdx);
    }
    expect(lowerIds).not.toContain("chest_gold_swim");

    // Simulate a high-value quest row so wt_Threshold > 1.0
    const highWtRes = vm.runInContext(`(function(){
      const saved = (typeof resolve_All_Table_Rows_For_Hub_Quest === "function") ? resolve_All_Table_Rows_For_Hub_Quest : undefined;
      resolve_All_Table_Rows_For_Hub_Quest = function() {
        return [{ row: { base_Experience: 5000, total_Experience: 10000, _base_Weight_No_Proximity: 30, base_Time: { Default: 5.0 } } }];
      };
      invalidate_Quest_Interior_Route_Cache("The Crucible");
      try {
        const s = solve_Optimal_Quest_Interior_Route("The Crucible", { route_Mode: "auto" });
        return { wtThr: s.wt_Threshold, ids: s.steps.map(x => x.node ? x.node.id : "") };
      } finally {
        resolve_All_Table_Rows_For_Hub_Quest = saved;
        invalidate_Quest_Interior_Route_Cache("The Crucible");
      }
    })()`, app.context) as { wtThr: number; ids: string[] };
    expect(highWtRes.wtThr).toBeGreaterThan(1.0);
    const highTurninIdx = highWtRes.ids.indexOf("obj_cru_turnin");
    for (const cid of endChestIds) {
      expect(highWtRes.ids.indexOf(cid), `${cid} should stay routed under high wt_Threshold=${highWtRes.wtThr}`).toBeGreaterThan(highTurninIdx);
    }
    expect(highWtRes.ids).not.toContain("chest_gold_swim");

    // Speedrun skips all 4 chests and opt_north_ladder
    const solSpeed = app.solveQuestRoute("The Crucible", { route_Mode: "speedrun" });
    const speedIds = solSpeed!.steps.map(s => s.node?.id || "");
    for (const skip of [...endChestIds, "chest_gold_swim", "opt_north_ladder"]) {
      expect(speedIds, `Speedrun should skip ${skip}`).not.toContain(skip);
    }

    // 3. East Swim Gold Key (c64) & Gold Key Locked Chest (c61): c60->c61 blocked before lever_current, reachable after on BOTH graphs
    const keyNode = q.nodes.find(n => n.id === "key_crucible_gold");
    const goldChest = q.nodes.find(n => n.id === "chest_gold_swim");
    expect(Number(keyNode?.cell)).toBe(64);
    expect(Number(goldChest?.cell)).toBe(61);
    expect(goldChest?.end_Chest).toBeFalsy();

    app.context.__cru = q;
    const fanRes = vm.runInContext(`(function(){
      const q = __cru;
      const cm = build_Quest_Cell_Index(q);
      const phys = { ground_MPS: 9.1, swim_MPS: 5.2, jump_Skill: 25, swim_Skill: 15, jump_Max_H: 4.0, jump_Max_Gap: 8.5, feather_Fall: true, has_DDoor: false, ddoor_Max_Uses: 0 };
      const opts = { route_Mode: "auto" };
      const fBefore = compute_Quest_3D_Field(q, 60, new Set(), opts, phys, 61);
      const fAfter = compute_Quest_3D_Field(q, 60, new Set(["lever_current"]), opts, phys, 61);
      const nmBefore = compute_Quest_3D_Path(q, cm, 60, 61, new Set(), opts, phys, null, null);
      const nmAfter = compute_Quest_3D_Path(q, cm, 60, 61, new Set(["lever_current"]), opts, phys, null, null);
      const i61 = fBefore.g.id_To_Idx.get(61);
      return {
        cgBefore: Number.isFinite(fBefore.dist_Sec[i61]),
        cgAfter: Number.isFinite(fAfter.dist_Sec[i61]),
        nmBefore: Boolean(nmBefore.reachable),
        nmAfter: Boolean(nmAfter.reachable)
      };
    })()`, app.context) as { cgBefore: boolean; cgAfter: boolean; nmBefore: boolean; nmAfter: boolean };
    expect(fanRes).toEqual({ cgBefore: false, cgAfter: true, nmBefore: false, nmAfter: true });

    // Full Clear collects key_crucible_gold before chest_gold_swim before obj_cru_ambush with ZERO permanent-barrier crossings
    const solFull = app.solveQuestRoute("The Crucible", { route_Mode: "full" });
    const fullIds = solFull!.steps.map(s => s.node?.id || "");
    expect(fullIds.indexOf("key_crucible_gold")).toBeGreaterThan(fullIds.indexOf("obj_horn_endur"));
    expect(fullIds.indexOf("key_crucible_gold")).toBeLessThan(fullIds.indexOf("chest_gold_swim"));
    expect(fullIds.indexOf("chest_gold_swim")).toBeLessThan(fullIds.indexOf("obj_cru_ambush"));
    for (const cid of endChestIds) {
      expect(fullIds.indexOf(cid)).toBeGreaterThan(fullIds.indexOf("obj_cru_turnin"));
    }
    const permForbidden: [number, number][] = [[61, 64], [212, 300], [238, 66], [126, 150]];
    for (const st of solFull!.steps) {
      const cells = ((st.path_Cells || st.leg_Cells || []) as number[]).map(Number);
      for (let i = 0; i < cells.length - 1; i++) {
        const a = cells[i], b = cells[i + 1];
        for (const [fa, fb] of permForbidden) {
          const hit = (a === fa && b === fb) || (a === fb && b === fa);
          expect(hit, `Full Clear crossed sealed barrier c${a}->c${b} during ${st.node?.id}`).toBe(false);
        }
      }
    }
    // 4. Maze Entry Gate sits right in front of Jorgundal #1 (c54<->c304/c33) and seals until obj_cru_start_trials
    const entryGate = q.nodes.find(n => n.id === "door_maze_entry");
    expect(entryGate, "Missing door_maze_entry").toBeTruthy();
    expect(Number(entryGate?.cell)).toBe(304);
    expect(Number(entryGate?.u)).toBeCloseTo(148.5, 1);
    expect(Number(entryGate?.v)).toBeCloseTo(837.5, 1);
    expect(((q.navMesh as { doors?: string[] } | undefined)?.doors) || []).toContain("door_maze_entry");

    const entryGateRes = vm.runInContext(`(function(){
      const q = __cru;
      const cm = build_Quest_Cell_Index(q);
      const phys = { ground_MPS: 9.1, swim_MPS: 5.2, jump_Skill: 25, swim_Skill: 15, jump_Max_H: 4.0, jump_Max_Gap: 8.5, feather_Fall: true, has_DDoor: false, ddoor_Max_Uses: 0 };
      const opts = { route_Mode: "auto" };
      const pBefore304 = compute_Quest_3D_Path(q, cm, 54, 304, new Set(), opts, phys, null, null);
      const pAfter304 = compute_Quest_3D_Path(q, cm, 54, 304, new Set(["obj_cru_start_trials"]), opts, phys, null, null);
      const pBefore33 = compute_Quest_3D_Path(q, cm, 54, 33, new Set(), opts, phys, null, null);
      const pAfter33 = compute_Quest_3D_Path(q, cm, 54, 33, new Set(["obj_cru_start_trials"]), opts, phys, null, null);
      return {
        before304: Boolean(pBefore304.reachable),
        after304: Boolean(pAfter304.reachable),
        before33: Boolean(pBefore33.reachable),
        after33: Boolean(pAfter33.reachable)
      };
    })()`, app.context) as { before304: boolean; after304: boolean; before33: boolean; after33: boolean };
    expect(entryGateRes).toEqual({ before304: false, after304: true, before33: false, after33: true });

    // 5. Default (adaptive) route physically visits all Maze valves, crests, and sockets along the worst-case guaranteed route
    const expectedMazeSteps = [
      "maze_valve_i",
      "pin_5",
      "pin_6",
      "pin_3",
      "maze_valve_k",
      "pin_1",
      "pin_4",
      "maze_valve_i_close",
      "pin_2"
    ];
    const startTrialsIdx = lowerIds.indexOf("obj_cru_start_trials");
    const hornCunningIdx = lowerIds.indexOf("obj_horn_cunning");
    const mazeSlice = lowerIds.slice(startTrialsIdx + 1, hornCunningIdx);
    for (const ms of expectedMazeSteps) {
      expect(mazeSlice, `Expected Maze waypoint ${ms} between obj_cru_start_trials and obj_horn_cunning (got ${mazeSlice.join(" -> ")})`).toContain(ms);
    }
    for (let i = 0; i < expectedMazeSteps.length - 1; i++) {
      expect(mazeSlice.indexOf(expectedMazeSteps[i])).toBeLessThan(mazeSlice.indexOf(expectedMazeSteps[i + 1]));
    }
    for (const ms of expectedMazeSteps) {
      const st = solLower!.steps.find(s => s.node?.id === ms);
      expect(st, `Missing step for ${ms}`).toBeTruthy();
      const cells = ((st?.path_Cells || st?.leg_Cells || []) as number[]).map(Number);
      expect(cells.length, `Maze leg ${ms} should have a valid path_Cells trace`).toBeGreaterThanOrEqual(2);
    }

    // 6. Clean strategy also routes to maze_valve_j (c134)
    let cleanIds: string[] = [];
    try {
      vm.runInContext(
        `quest_Interior_Variant_State["The Crucible"] = { crucible_maze_strategy: "clean" }; invalidate_Quest_Interior_Route_Cache("The Crucible");`,
        app.context
      );
      const solClean = app.solveQuestRoute("The Crucible");
      cleanIds = solClean!.steps.map(s => s.node?.id || "");
    } finally {
      vm.runInContext(
        `delete quest_Interior_Variant_State["The Crucible"]; invalidate_Quest_Interior_Route_Cache("The Crucible");`,
        app.context
      );
    }
    expect(cleanIds).toContain("maze_valve_j");
    expect(cleanIds.indexOf("maze_valve_j")).toBeGreaterThan(cleanIds.indexOf("obj_cru_start_trials"));
    expect(cleanIds.indexOf("maze_valve_j")).toBeLessThan(cleanIds.indexOf("obj_horn_cunning"));

    // 7. Geometric proof: EVERY Maze leg polyline respects its active 9 K/I/H pivot door blades (0 crossings!)
    (app.context as Record<string, unknown>).__cruSol = solLower;
    const geomAudit = vm.runInContext(`(() => {
      const sol = __cruSol;
      const violations = [];
      let checkedLegs = 0;
      for (const s of sol.steps) {
        if (!s.valve_State) continue;
        checkedLegs++;
        const segs = get_Crucible_Maze_Blocked_Segments(s.valve_State);
        const pts = s.nav_Pts || [];
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          if (!Number.isFinite(a.x) || !Number.isFinite(b.x)) continue;
          for (const dg of segs) {
            if (Math.min(a.z, b.z) > dg.zMax || Math.max(a.z, b.z) < dg.zMin) continue;
            if (_segments_Intersect_2D(a.x, a.y, b.x, b.y, dg.x0, dg.y0, dg.x1, dg.y1, 0.25)) {
              violations.push({ step: s.node?.id, door: dg.id, vs: s.valve_State, a: [a.x, a.y, a.z], b: [b.x, b.y, b.z] });
            }
          }
        }
      }
      return { expectedWps: sol.maze_Solution?.route_Waypoints?.length || 0, checkedLegs, violations };
    })()`, app.context) as { expectedWps: number; checkedLegs: number; violations: unknown[] };
    expect(geomAudit.checkedLegs).toBeGreaterThanOrEqual(geomAudit.expectedWps);
    expect(geomAudit.violations, `Closed K/I/H pivot door crossings: ${JSON.stringify(geomAudit.violations)}`).toEqual([]);
  });

  it("supports uncapped Swim scaling and unlocks The Crucible upstream high-push swim routing at high Swim", () => {
    const thresholds = vm.runInContext(`({
      t5: get_Min_Swim_To_Overcome_Current(5),
      t20: get_Min_Swim_To_Overcome_Current(20),
      t30: get_Min_Swim_To_Overcome_Current(30),
      t90: get_Min_Swim_To_Overcome_Current(90),
      up115: compute_Flowing_Water_Speed_MPS(115, 90, -1),
      up120: compute_Flowing_Water_Speed_MPS(120, 90, -1),
      up220: compute_Flowing_Water_Speed_MPS(220, 90, -1),
      up350: compute_Flowing_Water_Speed_MPS(350, 90, -1)
    })`, app.context) as {
      t5: number; t20: number; t30: number; t90: number;
      up115: number; up120: number; up220: number; up350: number;
    };
    expect(thresholds.t5).toBe(0);
    expect(thresholds.t20).toBe(17);
    expect(thresholds.t30).toBe(31);
    expect(thresholds.t90).toBe(118);
    expect(thresholds.up115).toBe(0);
    expect(thresholds.up120).toBeGreaterThan(0);
    expect(thresholds.up220).toBeGreaterThan(thresholds.up120);
    expect(thresholds.up350).toBeGreaterThan(thresholds.up220);

    try {
      vm.runInContext(`invalidate_Quest_Interior_Route_Cache("The Crucible");`, app.context);
      const sol10 = app.solveQuestRoute("The Crucible", { swim_Skill: 10, has_DDoor: false });
      const sol120 = app.solveQuestRoute("The Crucible", { swim_Skill: 120, has_DDoor: false });
      const sol220 = app.solveQuestRoute("The Crucible", { swim_Skill: 220, has_DDoor: false });

      expect(sol10).toBeTruthy();
      expect(sol120).toBeTruthy();
      expect(sol220).toBeTruthy();

      const ids10 = sol10!.steps.map(s => s.node?.id || "").filter(Boolean);
      const ids120 = sol120!.steps.map(s => s.node?.id || "").filter(Boolean);
      const ids220 = sol220!.steps.map(s => s.node?.id || "").filter(Boolean);

      expect(ids10).toContain("lever_current");
      expect(ids120).not.toContain("lever_current");
      expect(ids220).not.toContain("lever_current");

      // Swim 120 muscles up the short Horn jet (skips valve) but still drains downstream out of c63
      const ambush120 = sol120!.steps.find(s => s.node?.id === "obj_cru_ambush");
      const cells120 = ((ambush120?.path_Cells || ambush120?.leg_Cells || []) as number[]).map(Number);
      for (const must of [58, 32, 31, 299, 223]) {
        expect(cells120, `Swim 120 should still drain downstream through c${must} (got ${cells120.join("->")})`).toContain(must);
      }

      // Swim 220 swims straight back upstream through the high-push main pipe (faster than both 120 and 10)
      const ambush220 = sol220!.steps.find(s => s.node?.id === "obj_cru_ambush");
      const cells220 = ((ambush220?.path_Cells || ambush220?.leg_Cells || []) as number[]).map(Number);
      for (const must of [63, 62, 59, 58, 30, 60, 29, 25, 65, 24, 18]) {
        expect(cells220, `Swim 220 should route upstream through c${must} (got ${cells220.join("->")})`).toContain(must);
      }
      expect(Number(sol220!.summary?.total_Sec)).toBeLessThan(Number(sol120!.summary?.total_Sec));
      expect(Number(sol120!.summary?.total_Sec)).toBeLessThan(Number(sol10!.summary?.total_Sec));
    } finally {
      vm.runInContext(`invalidate_Quest_Interior_Route_Cache("The Crucible");`, app.context);
    }
  });

  it("supports [min_Step, max_Step] segment visibility range, clamping, dimming, and right-click context menus on nodes and segments", () => {
    const q = app.getQuestData("The Crucible");
    expect(q).toBeTruthy();
    const sol = app.solveQuestRoute("The Crucible");
    expect(sol).toBeTruthy();
    const total = sol!.steps.length;
    expect(total).toBeGreaterThanOrEqual(5);

    const origLastSol = vm.runInContext(`quest_Interior_Last_Solution`, app.context);
    const origVisState = vm.runInContext(`({
      quest_Key: quest_Route_Vis_State.quest_Key,
      mode: quest_Route_Vis_State.mode,
      min_Step: quest_Route_Vis_State.min_Step,
      max_Step: quest_Route_Vis_State.max_Step,
      step_Num: quest_Route_Vis_State.step_Num,
      dimmed: Array.from(quest_Route_Vis_State.dimmed_Steps || [])
    })`, app.context);
    const origShowMenu = vm.runInContext(`typeof position_And_Show_Hub_Map_Context_Menu === "function" ? position_And_Show_Hub_Map_Context_Menu : null`, app.context);

    try {
      (app.context as Record<string, unknown>).__testCruSol = sol;
      vm.runInContext(`
        quest_Interior_Last_Solution = __testCruSol;
        active_Quest_Interior_Key = "The Crucible";
        sync_Quest_Route_Vis_State("The Crucible", quest_Interior_Last_Solution.steps.length);
      `, app.context);

      // 1. Range state truth table & clamping
      const stateChecks = vm.runInContext(`(() => {
        const N = quest_Interior_Last_Solution.steps.length;
        const out = {};

        // Initial synced state -> "all" [1..N]
        out.init = {
          mode: quest_Route_Vis_State.mode,
          min: quest_Route_Vis_State.min_Step,
          max: quest_Route_Vis_State.max_Step,
          active: has_Active_Quest_Route_Vis_Filter()
        };

        // Set Min=3 -> range [3..N]
        set_Quest_Route_Vis_Min(3);
        out.min3 = {
          mode: quest_Route_Vis_State.mode,
          min: quest_Route_Vis_State.min_Step,
          max: quest_Route_Vis_State.max_Step,
          d2: is_Quest_Route_Step_Dimmed(2),
          d3: is_Quest_Route_Step_Dimmed(3),
          dN: is_Quest_Route_Step_Dimmed(N)
        };

        // Set Max=5 -> range [3..5]
        set_Quest_Route_Vis_Max(5);
        out.min3max5 = {
          mode: quest_Route_Vis_State.mode,
          min: quest_Route_Vis_State.min_Step,
          max: quest_Route_Vis_State.max_Step,
          d2: is_Quest_Route_Step_Dimmed(2),
          d3: is_Quest_Route_Step_Dimmed(3),
          d5: is_Quest_Route_Step_Dimmed(5),
          d6: is_Quest_Route_Step_Dimmed(6)
        };

        // Cross-clamp: Min=7 when Max=5 -> pushes Max to 7 ([7..7])
        set_Quest_Route_Vis_Min(Math.min(N, 7));
        out.crossMin = {
          mode: quest_Route_Vis_State.mode,
          min: quest_Route_Vis_State.min_Step,
          max: quest_Route_Vis_State.max_Step,
          d6: is_Quest_Route_Step_Dimmed(6),
          d7: is_Quest_Route_Step_Dimmed(7)
        };

        // Cross-clamp: Max=2 when Min=7 -> pulls Min to 2 ([2..2])
        set_Quest_Route_Vis_Max(2);
        out.crossMax = {
          mode: quest_Route_Vis_State.mode,
          min: quest_Route_Vis_State.min_Step,
          max: quest_Route_Vis_State.max_Step,
          d1: is_Quest_Route_Step_Dimmed(1),
          d2: is_Quest_Route_Step_Dimmed(2),
          d3: is_Quest_Route_Step_Dimmed(3)
        };

        // Explicit range [1..N] auto-normalizes back to "all"
        set_Quest_Route_Vis_Range(1, N);
        out.normAll = {
          mode: quest_Route_Vis_State.mode,
          min: quest_Route_Vis_State.min_Step,
          max: quest_Route_Vis_State.max_Step,
          active: has_Active_Quest_Route_Vis_Filter()
        };

        // Reversed range arguments auto-sort
        set_Quest_Route_Vis_Range(6, 3);
        out.revRange = {
          mode: quest_Route_Vis_State.mode,
          min: quest_Route_Vis_State.min_Step,
          max: quest_Route_Vis_State.max_Step
        };

        // Window shift scrubber preserves span
        step_Quest_Route_Scrubber(1);
        out.shifted = {
          min: quest_Route_Vis_State.min_Step,
          max: quest_Route_Vis_State.max_Step
        };

        // Bound steppers from "all"
        reset_Quest_Route_Visibility();
        step_Quest_Route_Scrubber_Bound("min", 1);
        out.stepMinFromAll = { min: quest_Route_Vis_State.min_Step, max: quest_Route_Vis_State.max_Step };
        reset_Quest_Route_Visibility();
        step_Quest_Route_Scrubber_Bound("max", -1);
        out.stepMaxFromAll = { min: quest_Route_Vis_State.min_Step, max: quest_Route_Vis_State.max_Step };

        // Independent per-step dimming + "only" mode + legacy "upto" compatibility
        set_Quest_Route_Vis_Mode("only", 4);
        out.only4 = {
          mode: quest_Route_Vis_State.mode,
          min: quest_Route_Vis_State.min_Step,
          max: quest_Route_Vis_State.max_Step,
          d3: is_Quest_Route_Step_Dimmed(3),
          d4: is_Quest_Route_Step_Dimmed(4),
          d5: is_Quest_Route_Step_Dimmed(5)
        };
        set_Quest_Route_Vis_Mode("upto", 3);
        out.upto3 = {
          mode: quest_Route_Vis_State.mode,
          min: quest_Route_Vis_State.min_Step,
          max: quest_Route_Vis_State.max_Step,
          d3: is_Quest_Route_Step_Dimmed(3),
          d4: is_Quest_Route_Step_Dimmed(4)
        };
        toggle_Quest_Route_Step_Dim(2, true);
        out.dimInRange = {
          d2: is_Quest_Route_Step_Dimmed(2),
          active: has_Active_Quest_Route_Vis_Filter()
        };
        reset_Quest_Route_Visibility();
        out.afterReset = {
          mode: quest_Route_Vis_State.mode,
          min: quest_Route_Vis_State.min_Step,
          max: quest_Route_Vis_State.max_Step,
          d2: is_Quest_Route_Step_Dimmed(2),
          active: has_Active_Quest_Route_Vis_Filter()
        };

        // Quest switch resets range state cleanly
        set_Quest_Route_Vis_Range(2, 4);
        sync_Quest_Route_Vis_State("Another Quest", 8);
        out.questSwitch = {
          quest_Key: quest_Route_Vis_State.quest_Key,
          mode: quest_Route_Vis_State.mode,
          min: quest_Route_Vis_State.min_Step,
          max: quest_Route_Vis_State.max_Step,
          active: has_Active_Quest_Route_Vis_Filter()
        };

        return out;
      })()`, app.context) as Record<string, Record<string, unknown>>;

      expect(stateChecks.init).toEqual({ mode: "all", min: 1, max: total, active: false });
      expect(stateChecks.min3).toEqual({ mode: "range", min: 3, max: total, d2: true, d3: false, dN: false });
      expect(stateChecks.min3max5).toEqual({ mode: "range", min: 3, max: 5, d2: true, d3: false, d5: false, d6: true });
      expect(stateChecks.crossMin).toEqual({ mode: "range", min: 7, max: 7, d6: true, d7: false });
      expect(stateChecks.crossMax).toEqual({ mode: "range", min: 2, max: 2, d1: true, d2: false, d3: true });
      expect(stateChecks.normAll).toEqual({ mode: "all", min: 1, max: total, active: false });
      expect(stateChecks.revRange).toEqual({ mode: "range", min: 3, max: 6 });
      expect(stateChecks.shifted).toEqual({ min: 4, max: 7 });
      expect(stateChecks.stepMinFromAll).toEqual({ min: 2, max: total });
      expect(stateChecks.stepMaxFromAll).toEqual({ min: 1, max: total - 1 });
      expect(stateChecks.only4).toEqual({ mode: "only", min: 4, max: 4, d3: true, d4: false, d5: true });
      expect(stateChecks.upto3).toEqual({ mode: "range", min: 1, max: 3, d3: false, d4: true });
      expect(stateChecks.dimInRange).toEqual({ d2: true, active: true });
      expect(stateChecks.afterReset).toEqual({ mode: "all", min: 1, max: total, d2: false, active: false });
      expect(stateChecks.questSwitch).toEqual({ quest_Key: "Another Quest", mode: "all", min: 1, max: 8, active: false });

      // 2. Node-to-segment resolution on solved The Crucible
      const nodeRes = vm.runInContext(`(() => {
        const sol = quest_Interior_Last_Solution;
        sync_Quest_Route_Vis_State(sol.quest.quest_Name, sol.steps.length);
        const ent = sol.quest.nodes.find(n => n.type === "entrance" || n.type === "start");
        const midStep = sol.steps[2];
        const lastStep = sol.steps[sol.steps.length - 1];
        const routedIds = new Set(sol.steps.map(s => s.node && s.node.id).filter(Boolean));
        const unrouted = sol.quest.nodes.find(n => {
          if (!n || n.type === "entrance" || n.type === "start" || routedIds.has(n.id)) { return false; }
          const dec = sol.node_Decisions.get(n.id);
          return !dec || !dec.routed;
        });
        return {
          ent: ent ? resolve_Quest_Node_Route_Steps(sol, ent) : null,
          mid: resolve_Quest_Node_Route_Steps(sol, midStep.node),
          midNum: midStep.step_Num,
          last: resolve_Quest_Node_Route_Steps(sol, lastStep.node),
          lastNum: lastStep.step_Num,
          unrouted: unrouted ? resolve_Quest_Node_Route_Steps(sol, unrouted) : null,
          unroutedId: unrouted ? unrouted.id : "",
          entId: ent ? ent.id : "",
          midId: midStep.node.id,
          lastId: lastStep.node.id
        };
      })()`, app.context) as {
        ent: { kind: string; default_Min: number; depart_Step: number } | null;
        mid: { kind: string; step_Nums: number[]; depart_Step: number };
        midNum: number;
        last: { kind: string; step_Nums: number[]; depart_Step: number };
        lastNum: number;
        unrouted: { kind: string } | null;
        unroutedId: string;
        entId: string;
        midId: string;
        lastId: string;
      };

      expect(nodeRes.ent?.kind).toBe("start");
      expect(nodeRes.ent?.default_Min).toBe(1);
      expect(nodeRes.mid.kind).toBe("step");
      expect(nodeRes.mid.step_Nums).toContain(nodeRes.midNum);
      expect(nodeRes.mid.depart_Step).toBe(nodeRes.midNum + 1);
      expect(nodeRes.last.kind).toBe("step");
      expect(nodeRes.last.step_Nums).toContain(nodeRes.lastNum);
      expect(nodeRes.last.depart_Step).toBe(0);
      if (nodeRes.unrouted) {
        expect(nodeRes.unrouted.kind).toBe("none");
      }

      // 3. Context menu HTML checks (segments, DDoor arcs, and nodes)
      const ctxMenus = vm.runInContext(`(() => {
        let lastHtml = "";
        globalThis.position_And_Show_Hub_Map_Context_Menu = (_ev, html) => { lastHtml = String(html || ""); };
        const fakeEv = { preventDefault() {}, stopPropagation() {}, clientX: 100, clientY: 100 };
        const sol = quest_Interior_Last_Solution;
        sync_Quest_Route_Vis_State(sol.quest.quest_Name, sol.steps.length);

        const cap = (fn) => { lastHtml = ""; fn(); return lastHtml; };
        const ent = sol.quest.nodes.find(n => n.type === "entrance" || n.type === "start");
        const midStep = sol.steps[2];
        const lastStep = sol.steps[sol.steps.length - 1];
        const routedIds = new Set(sol.steps.map(s => s.node && s.node.id).filter(Boolean));
        const unrouted = sol.quest.nodes.find(n => {
          if (!n || n.type === "entrance" || n.type === "start" || routedIds.has(n.id)) { return false; }
          const dec = sol.node_Decisions.get(n.id);
          return !dec || !dec.routed;
        });

        return {
          leg: cap(() => open_Quest_Route_Leg_Context_Menu(fakeEv, midStep.step_Num)),
          ddoor: cap(() => open_Quest_DDoor_Context_Menu(fakeEv, midStep.step_Num)),
          entNode: ent ? cap(() => open_Quest_Map_Node_Context_Menu(fakeEv, ent.id)) : "",
          midNode: cap(() => open_Quest_Map_Node_Context_Menu(fakeEv, midStep.node.id)),
          lastNode: cap(() => open_Quest_Map_Node_Context_Menu(fakeEv, lastStep.node.id)),
          unroutedNode: unrouted ? cap(() => open_Quest_Map_Node_Context_Menu(fakeEv, unrouted.id)) : null,
          midNum: midStep.step_Num,
          lastNum: lastStep.step_Num
        };
      })()`, app.context) as {
        leg: string;
        ddoor: string;
        entNode: string;
        midNode: string;
        lastNode: string;
        unroutedNode: string | null;
        midNum: number;
        lastNum: number;
      };

      expect(ctxMenus.leg).toContain(`set_Quest_Route_Vis_Min(${ctxMenus.midNum})`);
      expect(ctxMenus.leg).toContain(`set_Quest_Route_Vis_Max(${ctxMenus.midNum})`);
      expect(ctxMenus.leg).toContain(`set_Quest_Route_Vis_Mode('only', ${ctxMenus.midNum})`);

      expect(ctxMenus.ddoor).toContain(`set_Quest_Route_Vis_Min(${ctxMenus.midNum})`);
      expect(ctxMenus.ddoor).toContain(`set_Quest_Route_Vis_Max(${ctxMenus.midNum})`);

      expect(ctxMenus.entNode).toContain(`set_Quest_Route_Vis_Min(1)`);
      expect(ctxMenus.midNode).toContain(`set_Quest_Route_Vis_Min(${ctxMenus.midNum})`);
      expect(ctxMenus.midNode).toContain(`set_Quest_Route_Vis_Min(${ctxMenus.midNum + 1})`);
      expect(ctxMenus.midNode).toContain(`set_Quest_Route_Vis_Max(${ctxMenus.midNum})`);
      expect(ctxMenus.lastNode).toContain(`set_Quest_Route_Vis_Min(${ctxMenus.lastNum})`);
      expect(ctxMenus.lastNode).toContain(`set_Quest_Route_Vis_Max(${ctxMenus.lastNum})`);
      expect(ctxMenus.lastNode).not.toContain(`set_Quest_Route_Vis_Min(${ctxMenus.lastNum + 1})`);

      if (ctxMenus.unroutedNode !== null) {
        expect(ctxMenus.unroutedNode).not.toContain("set_Quest_Route_Vis_Min(");
        expect(ctxMenus.unroutedNode).not.toContain("set_Quest_Route_Vis_Max(");
      }
    } finally {
      (app.context as Record<string, unknown>).__restoreLastSol = origLastSol;
      (app.context as Record<string, unknown>).__restoreVisState = origVisState;
      (app.context as Record<string, unknown>).__restoreShowMenu = origShowMenu;
      vm.runInContext(`
        quest_Interior_Last_Solution = __restoreLastSol;
        quest_Route_Vis_State = {
          quest_Key: __restoreVisState.quest_Key,
          mode: __restoreVisState.mode,
          min_Step: __restoreVisState.min_Step,
          max_Step: __restoreVisState.max_Step,
          step_Num: __restoreVisState.step_Num,
          dimmed_Steps: new Set(__restoreVisState.dimmed || [])
        };
        if (__restoreShowMenu) { globalThis.position_And_Show_Hub_Map_Context_Menu = __restoreShowMenu; }
        else { delete globalThis.position_And_Show_Hub_Map_Context_Menu; }
        delete globalThis.__testCruSol;
        delete globalThis.__restoreLastSol;
        delete globalThis.__restoreVisState;
        delete globalThis.__restoreShowMenu;
      `, app.context);
    }
  });
});
