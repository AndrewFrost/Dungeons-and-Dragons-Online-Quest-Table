import { describe, it, expect } from "vitest";
import {
  CRUCIBLE_MAZE_PERMUTATIONS,
  CRUCIBLE_MAZE_PIVOT_DOORS,
  build_Crucible_Maze_Party_Callout,
  get_Crucible_Maze_Blocked_Segments,
  solve_Crucible_Maze_State_Space
} from "../src/solvers/crucibleMaze.ts";
import type { CrucibleGlitchMode, CruciblePartyMode } from "../JavaScript/types.d.ts";

describe("Crucible Maze of Cunning Solver — Exhaustive Matrix", () => {
  const glitchModes: CrucibleGlitchMode[] = ["through_wall", "clean"];
  const partyModes: Array<Exclude<CruciblePartyMode, "auto">> = [
    "solo_hireling",
    "solo_no_hireling",
    "organized_group"
  ];

  it("solves all 6 permutations × 2 glitch modes × 3 party modes (36 runs) with full invariants", () => {
    for (const perm of CRUCIBLE_MAZE_PERMUTATIONS) {
      for (const gm of glitchModes) {
        for (const pm of partyModes) {
          const pSize = pm === "organized_group" ? 4 : 1;
          const sol = solve_Crucible_Maze_State_Space(perm.id, {
            party_Size: pSize,
            party_Mode: pm,
            glitch_Mode: gm
          });

          expect(sol.crests_Collected.length, `${perm.id}/${gm}/${pm} crests`).toBe(3);
          expect(new Set(sol.crests_Collected)).toEqual(new Set(["bat", "snake", "scorpion"]));
          expect(sol.sockets_Filled.length, `${perm.id}/${gm}/${pm} sockets`).toBe(3);
          expect(new Set(sol.sockets_Filled)).toEqual(new Set(["bat", "snake", "scorpion"]));
          expect(sol.horn_Claimed).toBe(true);
          expect(sol.exit_Cell).toBe(128);
          expect(Number.isFinite(sol.total_Sec)).toBe(true);
          expect(sol.total_Sec).toBeGreaterThan(0);
          expect(sol.steps.length).toBeGreaterThanOrEqual(8);

          const callout = build_Crucible_Maze_Party_Callout(sol);
          expect(callout.startsWith("/p ")).toBe(true);
          expect(callout).not.toMatch(/undefined|NaN/);

          // Every solved permutation must emit physical route_Waypoints visiting all 3 crests, all 3 sockets, and required valves
          const wps = sol.route_Waypoints || [];
          expect(wps.length, `${perm.id}/${gm}/${pm} route_Waypoints`).toBeGreaterThanOrEqual(8);
          const wpIds = wps.map(w => w.node_Id);
          for (const mustId of ["maze_valve_i", "maze_valve_k", "pin_5", "pin_6", "pin_4", "pin_1", "pin_2", "pin_3"]) {
            expect(wpIds, `${perm.id}/${gm}/${pm} missing waypoint ${mustId} (got ${wpIds.join(" -> ")})`).toContain(mustId);
          }
          if (gm === "clean") {
            expect(wpIds, `${perm.id}/${gm}/${pm} clean mode should visit maze_valve_j`).toContain("maze_valve_j");
          }
        }
      }

      // Through-wall must be <= clean for every permutation
      const soloWall = solve_Crucible_Maze_State_Space(perm.id, {
        party_Size: 1,
        party_Mode: "solo_hireling",
        glitch_Mode: "through_wall"
      });
      const soloClean = solve_Crucible_Maze_State_Space(perm.id, {
        party_Size: 1,
        party_Mode: "solo_hireling",
        glitch_Mode: "clean"
      });
      expect(soloWall.total_Sec).toBeLessThanOrEqual(soloClean.total_Sec);
      expect(soloWall.saved_Vs_Clean_Sec).toBeGreaterThanOrEqual(0);

      // Organized group parallel split must beat solo+hireling
      const grpWall = solve_Crucible_Maze_State_Space(perm.id, {
        party_Size: 4,
        party_Mode: "organized_group",
        glitch_Mode: "through_wall"
      });
      expect(grpWall.total_Sec).toBeLessThan(soloWall.total_Sec);

      // Solo+hireling must beat solo without hireling
      const soloNoHire = solve_Crucible_Maze_State_Space(perm.id, {
        party_Size: 1,
        party_Mode: "solo_no_hireling",
        glitch_Mode: "through_wall"
      });
      expect(soloWall.total_Sec).toBeLessThan(soloNoHire.total_Sec);
    }
  });

  it("recommends a hireling for solo & duo, and not for organized 3+ groups", () => {
    const solo = solve_Crucible_Maze_State_Space("adaptive", { party_Size: 1 });
    const duo = solve_Crucible_Maze_State_Space("adaptive", { party_Size: 2 });
    const grp = solve_Crucible_Maze_State_Space("adaptive", { party_Size: 4 });
    expect(solo.recommend_Hireling).toBe(true);
    expect(duo.recommend_Hireling).toBe(true);
    expect(grp.recommend_Hireling).toBe(false);
    expect(solo.adaptive_Min_Sec).toBeDefined();
    expect(solo.adaptive_Max_Sec).toBeDefined();
    expect(solo.adaptive_Min_Sec!).toBeLessThanOrEqual(solo.total_Sec);
    expect(solo.total_Sec).toBeLessThanOrEqual(solo.adaptive_Max_Sec!);
    expect(solo.decision_Branches.length).toBeGreaterThanOrEqual(3);

    // Adaptive mode must draw the longest guaranteed solve path (West drops Bat -> close Valve I -> Bat Socket)
    const adaptiveStepIds = (solo.route_Waypoints || []).map(w => w.step_Id || w.node_Id);
    expect(adaptiveStepIds).toContain("maze_valve_i");
    expect(adaptiveStepIds).toContain("maze_valve_k");
    expect(adaptiveStepIds).toContain("maze_valve_i_close");
    expect(adaptiveStepIds.indexOf("pin_4")).toBeLessThan(adaptiveStepIds.indexOf("maze_valve_i_close"));
    expect(adaptiveStepIds.indexOf("maze_valve_i_close")).toBeLessThan(adaptiveStepIds.indexOf("pin_2"));
  });

  it("preserves backwards compatibility with legacy config_1/config_2/config_3 IDs", () => {
    const c1 = solve_Crucible_Maze_State_Space("config_1");
    const c2 = solve_Crucible_Maze_State_Space("config_2");
    const c3 = solve_Crucible_Maze_State_Space("config_3");
    expect(c1.config_Id).toBe("adaptive");
    expect(c2.config_Id).toBe("perm_2");
    expect(c3.glitch_Mode).toBe("clean");
    expect(c3.wall_Socket_Used).toBe(false);
  });

  it("models all 9 dynamic K/I/H pivot doors and emits valid valve_State on every maze waypoint", () => {
    expect(CRUCIBLE_MAZE_PIVOT_DOORS.length).toBe(9);
    expect(CRUCIBLE_MAZE_PIVOT_DOORS.filter(d => d.valve === "K").length).toBe(3);
    expect(CRUCIBLE_MAZE_PIVOT_DOORS.filter(d => d.valve === "I").length).toBe(3);
    expect(CRUCIBLE_MAZE_PIVOT_DOORS.filter(d => d.valve === "H").length).toBe(3);

    const segs0 = get_Crucible_Maze_Blocked_Segments({ K: 0, I: 0, H: 0 });
    const segsI = get_Crucible_Maze_Blocked_Segments({ K: 0, I: 1, H: 0 });
    expect(segs0.length).toBe(9);
    expect(segsI.find(s => s.id === "I1")).not.toEqual(segs0.find(s => s.id === "I1"));
    expect(segsI.find(s => s.id === "K1")).toEqual(segs0.find(s => s.id === "K1"));

    const adaptive = solve_Crucible_Maze_State_Space("adaptive", { party_Size: 1 });
    for (const wp of adaptive.route_Waypoints || []) {
      expect(wp.valve_State).toBeDefined();
      expect([0, 1]).toContain(wp.valve_State!.K);
      expect([0, 1]).toContain(wp.valve_State!.I);
      expect([0, 1]).toContain(wp.valve_State!.H);
    }
    expect(adaptive.exit_Valve_State).toEqual({ K: 1, I: 1, H: 0 });

    const clean = solve_Crucible_Maze_State_Space("perm_1", { party_Size: 1, glitch_Mode: "clean" });
    const valveHWp = (clean.route_Waypoints || []).find(w => w.node_Id === "maze_valve_j");
    expect(valveHWp?.label).toContain("'H'");
    expect(clean.valves_Turned).toContain("H");
  });
});
