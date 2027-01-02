/* Auto-generated from src/solvers/crucibleMaze.ts via `npm run build:engines`. Do not edit directly. */
"use strict";
var __ddoCrucibleMazeModule = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/solvers/crucibleMaze.ts
  var crucibleMaze_exports = {};
  __export(crucibleMaze_exports, {
    CRUCIBLE_MAZE_PERMUTATIONS: () => CRUCIBLE_MAZE_PERMUTATIONS,
    CRUCIBLE_MAZE_PIVOT_DOORS: () => CRUCIBLE_MAZE_PIVOT_DOORS,
    MAZE_BAR_POSITIONS: () => MAZE_BAR_POSITIONS,
    MAZE_CELLS: () => MAZE_CELLS,
    MAZE_CELL_COORDS: () => MAZE_CELL_COORDS,
    build_Crucible_Maze_Party_Callout: () => build_Crucible_Maze_Party_Callout,
    get_Crucible_Maze_Blocked_Segments: () => get_Crucible_Maze_Blocked_Segments,
    solve_Crucible_Maze_State_Space: () => solve_Crucible_Maze_State_Space
  });
  var CRUCIBLE_MAZE_PIVOT_DOORS = [
    // 3 'K' doors (SW portion)
    { id: "K1", door_Node_Id: "door_15", valve: "K", pivot: [-60, 210], tip0: [-52.5, 210], tip1: [-60, 217.5], zMin: -112, zMax: -102 },
    { id: "K2", door_Node_Id: "door_14", valve: "K", pivot: [-75, 217.5], tip0: [-75, 225], tip1: [-82.5, 217.5], zMin: -112, zMax: -102 },
    { id: "K3", door_Node_Id: "door_13", valve: "K", pivot: [-82.5, 217.5], tip0: [-82.5, 225], tip1: [-90, 217.5], zMin: -112, zMax: -102 },
    // 3 'I' doors (East / NE portion)
    { id: "I1", door_Node_Id: "door_8", valve: "I", pivot: [-30, 232.5], tip0: [-30, 225], tip1: [-37.5, 232.5], zMin: -112, zMax: -102 },
    { id: "I2", door_Node_Id: "door_9", valve: "I", pivot: [-45, 255], tip0: [-52.5, 255], tip1: [-45, 262.5], zMin: -112, zMax: -102 },
    { id: "I3", door_Node_Id: "door_7", valve: "I", pivot: [-30, 262.5], tip0: [-30, 255], tip1: [-22.5, 262.5], zMin: -112, zMax: -102 },
    // 3 'H' doors (NW portion)
    { id: "H1", door_Node_Id: "door_12", valve: "H", pivot: [-82.5, 255], tip0: [-82.5, 247.5], tip1: [-75, 255], zMin: -112, zMax: -102 },
    { id: "H2", door_Node_Id: "door_11", valve: "H", pivot: [-75, 270], tip0: [-75, 277.5], tip1: [-67.5, 270], zMin: -112, zMax: -102 },
    { id: "H3", door_Node_Id: "door_10", valve: "H", pivot: [-60, 270], tip0: [-52.5, 270], tip1: [-60, 277.5], zMin: -112, zMax: -102 }
  ];
  function get_Crucible_Maze_Blocked_Segments(valveState) {
    const st = {
      K: valveState?.K ? 1 : 0,
      I: valveState?.I ? 1 : 0,
      H: valveState?.H ? 1 : 0
    };
    return CRUCIBLE_MAZE_PIVOT_DOORS.map((d) => {
      const tip = st[d.valve] === 1 ? d.tip1 : d.tip0;
      return {
        id: d.id,
        valve: d.valve,
        x0: d.pivot[0],
        y0: d.pivot[1],
        x1: tip[0],
        y1: tip[1],
        zMin: d.zMin,
        zMax: d.zMax
      };
    });
  }
  var MAZE_CELLS = {
    entry: 114,
    // (-60, 210)
    swOuter: 133,
    // (-75, 210)
    seEntry: 115,
    // (-45, 210)
    seCorner: 126,
    // (-30, 210)
    crestWest: 132,
    // (-90, 225) pin_4
    swInner: 146,
    // (-75, 225)
    southMid: 147,
    // (-60, 225)
    seMid: 137,
    // (-45, 225)
    crestSE: 127,
    // (-30, 225) pin_5
    westMid: 131,
    // (-90, 240)
    socketWest: 145,
    // (-75, 240) pin_1 (Scorpion / West)
    horn: 148,
    // (-60, 240) Horn of Cunning
    socketEast: 138,
    // (-45, 240) pin_2 (Bat / East)
    eastExit: 128,
    // (-30, 240) exits to c290 -> c38
    westNorth: 136,
    // (-90, 255)
    nwInner: 144,
    // (-75, 255)
    socketNorth: 140,
    // (-60, 255) pin_3 (Snake / North)
    neInner: 139,
    // (-45, 255)
    eastNorth: 135,
    // (-30, 255)
    nwCorner: 134,
    // (-75, 270)
    northMid: 130,
    // (-60, 270)
    crestNorth: 129,
    // (-45, 270) pin_6
    neCorner: 302,
    // (-30, 270)
    exitCorridor: 290,
    // (-15, 240)
    hub: 38,
    // (0, 240)
    valveI: 137,
    // East / 'I'-shaped valve corridor
    valveJ: 134,
    // NW / 'J' valve chamber
    valveK: 146
    // West / backwards-'K' valve corridor
  };
  var MAZE_CELL_COORDS = {
    114: [-60, 210],
    133: [-75, 210],
    115: [-45, 210],
    126: [-30, 210],
    132: [-90, 225],
    146: [-75, 225],
    147: [-60, 225],
    137: [-45, 225],
    127: [-30, 225],
    131: [-90, 240],
    145: [-75, 240],
    148: [-60, 240],
    138: [-45, 240],
    128: [-30, 240],
    136: [-90, 255],
    144: [-75, 255],
    140: [-60, 255],
    139: [-45, 255],
    135: [-30, 255],
    134: [-75, 270],
    130: [-60, 270],
    129: [-45, 270],
    302: [-30, 270],
    290: [-15, 240],
    38: [0, 240]
  };
  var MAZE_BAR_POSITIONS = {
    bat: { cell: 138, x: -51.8, y: 236.7 },
    snake: { cell: 140, x: -56.4, y: 248.1 },
    scorpion: { cell: 145, x: -68.2, y: 236.7 }
  };
  var CRUCIBLE_MAZE_PERMUTATIONS = [
    { id: "perm_1", label: "SE:Bat \xB7 N:Snake \xB7 W:Scorpion", se: "bat", north: "snake", west: "scorpion" },
    { id: "perm_2", label: "SE:Bat \xB7 N:Scorpion \xB7 W:Snake", se: "bat", north: "scorpion", west: "snake" },
    { id: "perm_3", label: "SE:Snake \xB7 N:Bat \xB7 W:Scorpion", se: "snake", north: "bat", west: "scorpion" },
    { id: "perm_4", label: "SE:Snake \xB7 N:Scorpion \xB7 W:Bat", se: "snake", north: "scorpion", west: "bat" },
    { id: "perm_5", label: "SE:Scorpion \xB7 N:Bat \xB7 W:Snake", se: "scorpion", north: "bat", west: "snake" },
    { id: "perm_6", label: "SE:Scorpion \xB7 N:Snake \xB7 W:Bat", se: "scorpion", north: "snake", west: "bat" }
  ];
  var CREST_LABEL = {
    bat: "Bat",
    snake: "Snake",
    scorpion: "Scorpion"
  };
  var MAZE_CELL_TO_NODE_ID = {
    [MAZE_CELLS.valveI]: "maze_valve_i",
    [MAZE_CELLS.crestSE]: "pin_5",
    [MAZE_CELLS.crestNorth]: "pin_6",
    [MAZE_CELLS.socketNorth]: "pin_3",
    [MAZE_CELLS.valveK]: "maze_valve_k",
    [MAZE_CELLS.socketWest]: "pin_1",
    [MAZE_CELLS.crestWest]: "pin_4",
    [MAZE_CELLS.valveJ]: "maze_valve_j",
    [MAZE_CELLS.socketEast]: "pin_2"
  };
  function buildRouteWaypoints(stepDetails, perm, partyMode, glitchMode) {
    const waypoints = [];
    const visitCounts = /* @__PURE__ */ new Map();
    const westCrest = perm.west;
    let lastWp = null;
    let pendingRemoteSec = 0;
    const vs = { K: 0, I: 0, H: 0 };
    const pushAirlock = (nodeId, cell, label, detail, valveState, interactSec = 0.2) => {
      const count = (visitCounts.get(nodeId) || 0) + 1;
      visitCounts.set(nodeId, count);
      const wp = {
        node_Id: nodeId,
        step_Id: count > 1 ? `${nodeId}_${count}` : nodeId,
        cell,
        label,
        detail,
        interact_Sec: interactSec,
        valve_State: { K: valveState.K, I: valveState.I, H: valveState.H }
      };
      waypoints.push(wp);
      lastWp = wp;
    };
    for (const s of stepDetails) {
      if (s.kind === "note" || s.kind === "horn" || s.kind === "exit") {
        continue;
      }
      const toggleValve = (cell) => {
        if (cell === MAZE_CELLS.valveI) {
          vs.I = vs.I === 0 ? 1 : 0;
        } else if (cell === MAZE_CELLS.valveK) {
          vs.K = vs.K === 0 ? 1 : 0;
        } else if (cell === MAZE_CELLS.valveJ) {
          vs.H = vs.H === 0 ? 1 : 0;
        }
      };
      if (s.kind === "valve" && s.actor === "hireling" && lastWp && lastWp.cell !== s.cell) {
        toggleValve(s.cell);
        pendingRemoteSec += s.sec;
        continue;
      }
      if (s.kind === "move") {
        continue;
      }
      const nodeId = MAZE_CELL_TO_NODE_ID[s.cell];
      if (!nodeId) {
        continue;
      }
      if (nodeId === "maze_valve_j" && glitchMode !== "clean") {
        continue;
      }
      if (lastWp && lastWp.node_Id === nodeId && lastWp.cell === s.cell) {
        const actSec2 = Number((s.sec + pendingRemoteSec).toFixed(2));
        pendingRemoteSec = 0;
        if (s.kind === "valve") {
          toggleValve(s.cell);
        }
        lastWp.interact_Sec = Number((lastWp.interact_Sec + actSec2).toFixed(2));
        if (!lastWp.detail.includes(s.text)) {
          lastWp.detail = `${lastWp.detail} \xB7 ${s.text}`;
        }
        continue;
      }
      const prevId = lastWp ? lastWp.node_Id : "";
      if (nodeId === "pin_5") {
        vs.I = 1;
      } else if (prevId === "pin_5" && nodeId === "pin_6") {
        pushAirlock("maze_i1_corridor", MAZE_CELLS.crestSE, "I1 Corridor Threshold", "Step west of I1 while Valve I = 1, then toggle Valve I = 0", { K: vs.K, I: 1, H: vs.H }, 0.2);
        vs.I = 0;
        pushAirlock("maze_i2_south", MAZE_CELLS.neInner, "I2 South Threshold", "Run north along east corridor with Valve I = 0 to south side of I2, then toggle Valve I = 1", { K: vs.K, I: 0, H: vs.H }, 0.2);
        vs.I = 1;
        pushAirlock("maze_i2_bay", MAZE_CELLS.neInner, "I2 Airlock Bay", "Step inside I2 airlock bay with Valve I = 1, then toggle Valve I = 0", { K: vs.K, I: 1, H: vs.H }, 0.2);
        vs.I = 0;
      } else if (prevId === "pin_6" && (nodeId === "pin_2" || nodeId === "pin_3" || nodeId === "maze_valve_k" || nodeId === "maze_valve_j" || nodeId === "pin_1")) {
        pushAirlock("maze_i2_bay", MAZE_CELLS.neInner, "I2 Airlock Bay (Exit)", "Return to I2 airlock bay with Valve I = 0, then toggle Valve I = 1", { K: vs.K, I: 0, H: vs.H }, 0.2);
        vs.I = 1;
        pushAirlock("maze_i2_south", MAZE_CELLS.neInner, "I2 South Threshold (Exit)", "Step south out of I2 airlock with Valve I = 1, then toggle Valve I = 0", { K: vs.K, I: 1, H: vs.H }, 0.2);
        vs.I = 0;
      } else if (nodeId === "pin_4") {
        pushAirlock("maze_k3_bay", MAZE_CELLS.crestWest, "K3 Airlock Bay", "Enter K3 airlock bay with Valve K = 1, then toggle Valve K = 0", { K: 1, I: vs.I, H: vs.H }, 0.2);
        vs.K = 0;
      } else if (prevId === "pin_4" && nodeId !== "pin_4") {
        pushAirlock("maze_k3_bay", MAZE_CELLS.crestWest, "K3 Airlock Bay (Exit)", "Return to K3 airlock bay with Valve K = 0, then toggle Valve K = 1", { K: 0, I: vs.I, H: vs.H }, 0.2);
        vs.K = 1;
        vs.I = 0;
      } else if (nodeId === "pin_1" || nodeId === "pin_2" || nodeId === "pin_3" || nodeId === "maze_valve_i" || nodeId === "maze_valve_k") {
        if (prevId !== "maze_i2_south" && vs.I === 1) {
          vs.I = 0;
        }
      }
      if (nodeId === "maze_valve_j" && vs.K === 0) {
        pushAirlock("maze_valve_k", MAZE_CELLS.valveK, "Maze Valve 'K' (Open Route to Valve H)", "Stop at Valve K and pull K = 1 to open the NW corridor toward Valve 'H'", { K: 0, I: 0, H: vs.H }, 1.5);
        vs.K = 1;
        vs.I = 0;
      }
      const actSec = Number((s.sec + pendingRemoteSec).toFixed(2));
      pendingRemoteSec = 0;
      const arrivalState = { K: vs.K, I: vs.I, H: vs.H };
      if (s.kind === "valve") {
        toggleValve(s.cell);
      }
      const count = (visitCounts.get(nodeId) || 0) + 1;
      visitCounts.set(nodeId, count);
      let stepId = nodeId;
      if (count > 1) {
        stepId = nodeId === "maze_valve_i" && count === 2 && westCrest === "bat" && glitchMode === "through_wall" ? "maze_valve_i_close" : `${nodeId}_${count}`;
      }
      let label = s.text;
      if (nodeId === "maze_valve_i") {
        label = stepId === "maze_valve_i_close" ? "Maze Valve 'I' (Close Gate for Bat Socket)" : "Maze Valve 'I' (East Wing \xB7 Hireling Hold)";
      } else if (nodeId === "maze_valve_k") {
        label = partyMode === "organized_group" ? "Maze Valve 'K' (West Wing \xB7 Team B Hold)" : "Maze Valve 'K' (West Wing \xB7 Hireling Hold)";
      } else if (nodeId === "maze_valve_j") {
        label = "Maze Valve 'H' (NW \xB7 Clean Socket Access)";
      } else if (nodeId === "pin_5") {
        label = `SE Maze Crest (${CREST_LABEL[perm.se]})`;
      } else if (nodeId === "pin_6") {
        label = `North Maze Crest (${CREST_LABEL[perm.north]})`;
      } else if (nodeId === "pin_4") {
        label = `West Maze Crest (${CREST_LABEL[perm.west]})`;
      } else if (nodeId === "pin_1") {
        label = glitchMode === "clean" ? "West Socket: Place Scorpion Crest" : "West Socket: Wall-Place Scorpion Crest";
      } else if (nodeId === "pin_2") {
        label = glitchMode === "clean" ? "East Socket: Place Bat Crest" : "East Socket: Wall-Place Bat Crest";
      } else if (nodeId === "pin_3") {
        label = glitchMode === "clean" ? "North Socket: Place Snake Crest" : "North Socket: Wall-Place Snake Crest";
      }
      const wp = {
        node_Id: nodeId,
        step_Id: stepId,
        cell: s.cell,
        label,
        detail: s.text,
        interact_Sec: actSec,
        valve_State: arrivalState
      };
      waypoints.push(wp);
      lastWp = wp;
    }
    return { waypoints, finalValveState: { K: 1, I: 1, H: 0 } };
  }
  function distMeters(cellA, cellB) {
    const a = MAZE_CELL_COORDS[cellA];
    const b = MAZE_CELL_COORDS[cellB];
    if (!a || !b) {
      return 15;
    }
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  function manhattanSec(cellA, cellB, speedMps) {
    const a = MAZE_CELL_COORDS[cellA];
    const b = MAZE_CELL_COORDS[cellB];
    const d = a && b ? Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) : distMeters(cellA, cellB);
    return Math.max(0.5, d / Math.max(5, speedMps));
  }
  function crestAt(perm, spot) {
    return perm[spot];
  }
  function resolvePartyMode(opts) {
    const pSize = Math.max(1, Number(opts?.party_Size ?? 1));
    const strat = String(opts?.strategy || "");
    let requested = opts?.party_Mode || "auto";
    if (requested === "auto") {
      if (strat === "group_parallel") {
        requested = "organized_group";
      } else if (pSize >= 3) {
        requested = "organized_group";
      } else {
        requested = "solo_hireling";
      }
    }
    const mode = requested;
    const recommendHireling = pSize <= 2 && mode !== "organized_group";
    const hirelingTip = recommendHireling ? "Recommended: Summon a Hireling (Solo/Duo) \u2014 Hold Position on Valve I & keep it targeted, then call to Valve K for remote pulls." : mode === "organized_group" ? "Organized Group: Split Wing I and Wing K simultaneously for fastest clear (no hireling required)." : "No hireling selected \u2014 manual solo backtracking between Valve I, Valve K, and Valve H adds significant time.";
    return { mode, recommendHireling, hirelingTip };
  }
  function resolveGlitchMode(opts, configId) {
    if (opts?.glitch_Mode === "clean" || opts?.glitch_Mode === "through_wall") {
      return opts.glitch_Mode;
    }
    const strat = String(opts?.strategy || "");
    if (strat === "clean" || configId === "config_3") {
      return "clean";
    }
    return "through_wall";
  }
  function normalizeConfigId(rawConfig) {
    const c = String(rawConfig || "adaptive").trim().toLowerCase();
    if (c === "adaptive" || c === "config_1" || c === "all") {
      return { id: "adaptive", perm: null };
    }
    if (c === "config_2") {
      return { id: "perm_2", perm: CRUCIBLE_MAZE_PERMUTATIONS[1] };
    }
    if (c === "config_3") {
      return { id: "perm_1", perm: CRUCIBLE_MAZE_PERMUTATIONS[0] };
    }
    const found = CRUCIBLE_MAZE_PERMUTATIONS.find((p) => p.id === c);
    if (found) {
      return { id: found.id, perm: found };
    }
    return { id: "adaptive", perm: null };
  }
  function solveSinglePermutation(perm, partyMode, glitchMode, recommendHireling, hirelingTip, opts) {
    const speed = Math.max(6, Number(opts?.move_Speed_Mps ?? 11.2));
    const useFastDoor = opts?.use_Fast_Door_Escape !== false && glitchMode === "through_wall";
    const stepDetails = [];
    const valvesSet = /* @__PURE__ */ new Set();
    const collected = /* @__PURE__ */ new Set();
    const socketed = /* @__PURE__ */ new Set();
    let travelSec = 0;
    let interactSec = 0;
    let curCell = MAZE_CELLS.entry;
    const pushMove = (actor, targetCell, text, extraSec = 0) => {
      const dt = Number((manhattanSec(curCell, targetCell, speed) + extraSec).toFixed(2));
      travelSec += dt;
      curCell = targetCell;
      stepDetails.push({ actor, kind: "move", cell: targetCell, sec: dt, text });
    };
    const pushAct = (actor, kind, cell, dt, text) => {
      interactSec += dt;
      stepDetails.push({ actor, kind, cell, sec: Number(dt.toFixed(2)), text });
    };
    const seCrest = crestAt(perm, "se");
    const northCrest = crestAt(perm, "north");
    const westCrest = crestAt(perm, "west");
    const wingIHasBat = seCrest === "bat" || northCrest === "bat";
    const wingIHasSnake = seCrest === "snake" || northCrest === "snake";
    const wingIHasScorp = seCrest === "scorpion" || northCrest === "scorpion";
    if (partyMode === "organized_group") {
      let teamISec = 0;
      let teamKSec = 0;
      const isClean = glitchMode === "clean";
      valvesSet.add("I");
      valvesSet.add("K");
      if (isClean) {
        valvesSet.add("H");
      }
      const iSteps = [];
      const kSteps = [];
      const iT1 = Number(manhattanSec(MAZE_CELLS.entry, MAZE_CELLS.valveI, speed).toFixed(2));
      teamISec += iT1 + 2;
      iSteps.push({ actor: "group_a", kind: "valve", cell: MAZE_CELLS.valveI, sec: iT1 + 2, text: "Team A: Hold Valve I & open SE door" });
      const iT2 = Number(manhattanSec(MAZE_CELLS.valveI, MAZE_CELLS.crestSE, speed).toFixed(2));
      teamISec += iT2 + 0.5;
      collected.add(seCrest);
      iSteps.push({ actor: "group_a", kind: "pickup", cell: MAZE_CELLS.crestSE, sec: iT2 + 0.5, text: `Team A: Grab SE Crest (${CREST_LABEL[seCrest]})` });
      const iT3 = Number(manhattanSec(MAZE_CELLS.crestSE, MAZE_CELLS.crestNorth, speed).toFixed(2));
      teamISec += iT3 + 2 + 0.5;
      collected.add(northCrest);
      iSteps.push({ actor: "group_a", kind: "pickup", cell: MAZE_CELLS.crestNorth, sec: iT3 + 2.5, text: `Team A: Pull I & grab North Crest (${CREST_LABEL[northCrest]})` });
      if (isClean) {
        teamISec += 11;
        iSteps.push({ actor: "group_a", kind: "valve", cell: MAZE_CELLS.valveJ, sec: 11, text: "Team A: Turn Valve H cleanly to unlock inner sockets" });
      }
      const kT1 = Number(manhattanSec(MAZE_CELLS.entry, MAZE_CELLS.valveK, speed).toFixed(2));
      teamKSec += kT1 + 2;
      kSteps.push({ actor: "group_b", kind: "valve", cell: MAZE_CELLS.valveK, sec: kT1 + 2, text: "Team B: Hold Valve K & open western K door" });
      const kT2 = Number(manhattanSec(MAZE_CELLS.valveK, MAZE_CELLS.crestWest, speed).toFixed(2));
      teamKSec += kT2 + 0.5;
      collected.add(westCrest);
      kSteps.push({ actor: "group_b", kind: "pickup", cell: MAZE_CELLS.crestWest, sec: kT2 + 0.5, text: `Team B: Grab West Crest (${CREST_LABEL[westCrest]})` });
      const kT3 = Number(manhattanSec(MAZE_CELLS.crestWest, MAZE_CELLS.socketWest, speed).toFixed(2));
      teamKSec += kT3 + 1.5;
      kSteps.push({ actor: "group_b", kind: "move", cell: MAZE_CELLS.socketWest, sec: kT3 + 1.5, text: "Team B: Exit K door toward sockets" });
      travelSec += Math.max(teamISec, teamKSec);
      stepDetails.push(...iSteps, ...kSteps);
      const sockKind = isClean ? "socket" : "wall_socket";
      const sockDt = isClean ? 2.8 : 0.8;
      socketed.add("bat");
      pushAct("group_a", sockKind, MAZE_CELLS.socketEast, sockDt, isClean ? "Socket Bat (clean interior)" : "Socket Bat through wall south of 'I' gate");
      socketed.add("snake");
      pushAct("group_a", sockKind, MAZE_CELLS.socketNorth, sockDt, isClean ? "Socket Snake (clean interior)" : "Socket Snake through wall");
      socketed.add("scorpion");
      pushAct("group_b", sockKind, MAZE_CELLS.socketWest, sockDt, isClean ? "Socket Scorpion (clean interior)" : "Socket Scorpion through wall near K");
      curCell = MAZE_CELLS.socketWest;
      pushMove("group_b", MAZE_CELLS.horn, "Converge in central Horn chamber (c148)");
      pushAct("group_b", "horn", MAZE_CELLS.horn, 1.2, "Claim Horn of Cunning");
      pushMove("group_b", MAZE_CELLS.eastExit, "Exit Maze East (c128 \u2192 c290 \u2192 c38)");
      pushAct("group_b", "exit", MAZE_CELLS.eastExit, 0.2, "Leave Maze via East Corridor");
    } else {
      const hasHireling = partyMode === "solo_hireling";
      const pullCost = hasHireling ? 2.2 : 11.5;
      pushMove("player", MAZE_CELLS.valveI, "Head to 'I' valve (c137)");
      if (hasHireling) {
        pushAct("hireling", "hireling_cmd", MAZE_CELLS.valveI, 1.2, "Park Hireling on 'I' valve (Hold Position + keep valve targeted)");
      }
      valvesSet.add("I");
      pushAct(hasHireling ? "hireling" : "player", "valve", MAZE_CELLS.valveI, 2, "Pull 'I' valve to open SE crest door");
      pushMove("player", MAZE_CELLS.crestSE, "Grab SE crest (c127)");
      collected.add(seCrest);
      pushAct("player", "pickup", MAZE_CELLS.crestSE, 0.4, `Pickup SE Crest: ${CREST_LABEL[seCrest]}`);
      pushMove("player", MAZE_CELLS.crestNorth, "Work north to 'I' north gate (c129)");
      pushAct(
        hasHireling ? "hireling" : "player",
        "valve",
        MAZE_CELLS.valveI,
        pullCost,
        hasHireling ? "Command Hireling: pull 'I' valve remotely" : "Run back to 'I' valve and return north"
      );
      collected.add(northCrest);
      pushAct("player", "pickup", MAZE_CELLS.crestNorth, 0.4, `Pickup North Crest: ${CREST_LABEL[northCrest]}`);
      if (useFastDoor) {
        pushMove("player", MAZE_CELLS.socketEast, "Slip out north 'I' gate before door resets (or tap 'I' again)", 1);
      } else {
        pushAct(hasHireling ? "hireling" : "player", "valve", MAZE_CELLS.valveI, pullCost, "Pull 'I' valve to exit north gate safely");
        pushMove("player", MAZE_CELLS.socketEast, "Return south of 'I' gate (c138)");
      }
      if (wingIHasBat && glitchMode === "through_wall") {
        socketed.add("bat");
        pushAct("player", "wall_socket", MAZE_CELLS.socketEast, 0.6, "Place Bat crest through wall south of 'I' gate (\u22642.0m)");
        pushAct(hasHireling ? "hireling" : "player", "valve", MAZE_CELLS.valveI, 1.5, "Close 'I' section as you leave (Bat done)");
      } else if (wingIHasBat && glitchMode === "clean") {
        valvesSet.add("H");
        pushMove("player", MAZE_CELLS.valveJ, "Clean route: head to Valve H (c134)");
        pushAct("player", "valve", MAZE_CELLS.valveJ, 2.5, "Turn Valve H (clean inner socket access)");
        socketed.add("bat");
        pushMove("player", MAZE_CELLS.socketEast, "Move to Bat socket (interior)");
        pushAct("player", "socket", MAZE_CELLS.socketEast, 0.6, "Place Bat crest cleanly");
      } else {
        pushAct("player", "note", MAZE_CELLS.socketEast, 0.1, "No Bat yet \u2014 leave 'I' section open to place Bat later");
      }
      if (wingIHasSnake && glitchMode === "through_wall") {
        pushMove("player", MAZE_CELLS.socketNorth, "Detour past Snake socket on the way to K (c140)");
        socketed.add("snake");
        pushAct("player", "wall_socket", MAZE_CELLS.socketNorth, 0.6, "Place Snake crest through wall (\u22642.0m)");
      }
      pushMove("player", MAZE_CELLS.valveK, "Move to backwards-'K' valve (c146)");
      if (hasHireling) {
        pushAct("hireling", "hireling_cmd", MAZE_CELLS.valveK, 1.5, "Call/teleport Hireling to 'K' valve (Hold Position + keep valve targeted)");
      }
      if (wingIHasScorp && glitchMode === "through_wall") {
        pushMove("player", MAZE_CELLS.socketWest, "Pass Scorpion socket en route to K doors (c145)");
        socketed.add("scorpion");
        pushAct("player", "wall_socket", MAZE_CELLS.socketWest, 0.6, "Place Scorpion crest through wall (\u22642.0m)");
      }
      valvesSet.add("K");
      pushAct(hasHireling ? "hireling" : "player", "valve", MAZE_CELLS.valveK, 2, "Pull 'K' valve for western K door");
      pushMove("player", MAZE_CELLS.crestWest, useFastDoor ? "Angle through western K door to West crest in one pull (c132)" : "Walk through western K door to West crest (c132)", useFastDoor ? 0.5 : 3.5);
      collected.add(westCrest);
      pushAct("player", "pickup", MAZE_CELLS.crestWest, 0.4, `Pickup West Crest: ${CREST_LABEL[westCrest]}`);
      pushAct(
        hasHireling ? "hireling" : "player",
        "valve",
        MAZE_CELLS.valveK,
        pullCost,
        hasHireling ? "Command Hireling: pull 'K' valve to exit back toward Scorpion socket" : "Cycle back via 'K' valve to reach sockets"
      );
      pushMove("player", MAZE_CELLS.socketWest, "Return to Scorpion socket area (c145)");
      if (glitchMode === "clean" && !valvesSet.has("H")) {
        valvesSet.add("H");
        pushMove("player", MAZE_CELLS.valveJ, "Clean route: head to Valve H (c134)");
        pushAct("player", "valve", MAZE_CELLS.valveJ, 2.5, "Turn Valve H (clean inner socket access)");
      }
      if (glitchMode === "through_wall") {
        if (westCrest === "scorpion" && !socketed.has("scorpion")) {
          socketed.add("scorpion");
          pushAct("player", "wall_socket", MAZE_CELLS.socketWest, 0.6, "West dropped Scorpion \u2014 socket directly through wall!");
        } else if (westCrest === "snake" && !socketed.has("snake")) {
          pushMove("player", MAZE_CELLS.socketNorth, "West dropped Snake \u2014 short detour to Snake wall-socket (c140)");
          socketed.add("snake");
          pushAct("player", "wall_socket", MAZE_CELLS.socketNorth, 0.6, "Place Snake crest through wall (\u22642.0m)");
          pushMove("player", MAZE_CELLS.socketWest, "Return back through Scorpion gate side (c145)");
        } else if (westCrest === "bat" && !socketed.has("bat")) {
          pushMove("player", MAZE_CELLS.valveI, "West dropped Bat \u2014 loop back to 'I' lever (c137)");
          pushAct("player", "valve", MAZE_CELLS.valveI, 2, "Pull 'I' lever to close gate for Bat wall-socket");
          pushMove("player", MAZE_CELLS.socketEast, "Move to Bat wall-socket south of 'I' gate (c138)");
          socketed.add("bat");
          pushAct("player", "wall_socket", MAZE_CELLS.socketEast, 0.6, "Place Bat crest through wall (\u22642.0m)");
          pushMove("player", MAZE_CELLS.socketNorth, "Pass through Snake gate toward Horn chamber");
        }
        if (!socketed.has("snake")) {
          pushMove("player", MAZE_CELLS.socketNorth, "Socket Snake crest through wall (c140)");
          socketed.add("snake");
          pushAct("player", "wall_socket", MAZE_CELLS.socketNorth, 0.6, "Place Snake crest through wall");
        }
        if (!socketed.has("scorpion")) {
          pushMove("player", MAZE_CELLS.socketWest, "Socket Scorpion crest through wall (c145)");
          socketed.add("scorpion");
          pushAct("player", "wall_socket", MAZE_CELLS.socketWest, 0.6, "Place Scorpion crest through wall");
        }
        if (!socketed.has("bat")) {
          pushMove("player", MAZE_CELLS.socketEast, "Socket Bat crest through wall (c138)");
          socketed.add("bat");
          pushAct("player", "wall_socket", MAZE_CELLS.socketEast, 0.6, "Place Bat crest through wall");
        }
      } else {
        const cleanSpots = [
          ["scorpion", MAZE_CELLS.socketWest],
          ["snake", MAZE_CELLS.socketNorth],
          ["bat", MAZE_CELLS.socketEast]
        ];
        for (const [ct, sc] of cleanSpots) {
          if (!socketed.has(ct)) {
            pushMove("player", sc, `Clean route: move to ${CREST_LABEL[ct]} socket (c${sc})`);
            socketed.add(ct);
            pushAct("player", "socket", sc, 0.8, `Socket ${CREST_LABEL[ct]} crest cleanly`);
          }
        }
      }
      pushMove("player", MAZE_CELLS.horn, "Enter central Horn chamber (c148)");
      pushAct("player", "horn", MAZE_CELLS.horn, 1.2, "Claim Horn of Cunning");
      pushMove("player", MAZE_CELLS.eastExit, "Exit Maze East (c128 \u2192 c290 \u2192 c38)");
      pushAct("player", "exit", MAZE_CELLS.eastExit, 0.2, "Leave Maze via East Corridor");
    }
    const valvesTurned = ["I", "K", "H"].filter((v) => valvesSet.has(v));
    const totalSec = Number((travelSec + interactSec).toFixed(1));
    const wallUsed = glitchMode === "through_wall";
    const built = buildRouteWaypoints(stepDetails, perm, partyMode, glitchMode);
    return {
      config_Id: perm.id,
      config_Label: perm.label,
      permutation: perm,
      party_Mode_Resolved: partyMode,
      glitch_Mode: glitchMode,
      recommend_Hireling: recommendHireling,
      hireling_Tip: hirelingTip,
      wall_Socket_Used: wallUsed,
      valves_Turned: valvesTurned,
      crests_Collected: Array.from(collected),
      sockets_Filled: Array.from(socketed),
      horn_Claimed: true,
      exit_Cell: MAZE_CELLS.eastExit,
      exit_Valve_State: built.finalValveState,
      steps: stepDetails.map((s) => s.text),
      step_Details: stepDetails,
      route_Waypoints: built.waypoints,
      decision_Branches: [
        `If Wing I (SE/N) gives Bat \u2192 wall-socket south of 'I' gate & close 'I'; otherwise leave 'I' open.`,
        `If Wing I gives Snake \u2192 wall-socket on the way to 'K' valve.`,
        `If West drops Scorpion \u2192 wall-socket directly & grab Horn.`,
        `If West drops Snake \u2192 short wall-socket detour & back via Scorpion gate.`,
        `If West drops Bat \u2192 loop back to 'I' lever, close gate, wall-socket Bat, enter via Snake gate.`
      ],
      travel_Sec: Number(travelSec.toFixed(1)),
      interact_Sec: Number(interactSec.toFixed(1)),
      total_Sec: totalSec,
      summary_Text: `Valves ${valvesTurned.join("+")} \xB7 ${wallUsed ? "Through-wall" : "Clean"} \xB7 ${partyMode === "organized_group" ? "Group Split" : partyMode === "solo_hireling" ? "Solo+Hireling" : "Solo No-Hireling"} \xB7 ~${totalSec}s`
    };
  }
  function build_Crucible_Maze_Party_Callout(sol) {
    const modeTag = sol.party_Mode_Resolved === "organized_group" ? "Group Split I+K" : sol.party_Mode_Resolved === "solo_hireling" ? "Solo/Duo + Hireling" : "Solo (No Hireling)";
    const glitchTag = sol.wall_Socket_Used ? "Through-Wall" : "Clean";
    const cfgTag = sol.permutation ? sol.permutation.label : "Adaptive (All 6)";
    if (sol.party_Mode_Resolved === "organized_group") {
      return `/p Crucible Maze [${modeTag} \xB7 ${glitchTag} \xB7 ${cfgTag}]: Team A hold Valve I (grab SE+N crests) || Team B hold Valve K (grab W crest) -> socket Bat/Snake/Scorpion -> Horn -> East Exit (~${sol.total_Sec}s)`;
    }
    return `/p Crucible Maze [${modeTag} \xB7 ${glitchTag} \xB7 ${cfgTag}]: ${sol.recommend_Hireling ? "Summon Hireling -> " : ""}Hold Valve I (SE+N crests, wall-socket Bat if found) -> Call to Valve K (wall-socket Snake/Scorpion, grab W crest) -> Horn -> East Exit (~${sol.total_Sec}s)`;
  }
  function solve_Crucible_Maze_State_Space(configId, opts) {
    const { mode: partyMode, recommendHireling, hirelingTip } = resolvePartyMode(opts);
    const glitchMode = resolveGlitchMode(opts, configId);
    const { id, perm } = normalizeConfigId(configId);
    if (perm) {
      const chosen = solveSinglePermutation(perm, partyMode, glitchMode, recommendHireling, hirelingTip, opts);
      const cleanRef = glitchMode === "clean" ? chosen : solveSinglePermutation(perm, partyMode, "clean", recommendHireling, hirelingTip, opts);
      const saved2 = Number(Math.max(0, cleanRef.total_Sec - chosen.total_Sec).toFixed(1));
      const partial = {
        ...chosen,
        clean_Total_Sec: cleanRef.total_Sec,
        saved_Vs_Clean_Sec: saved2,
        party_Callout: ""
      };
      partial.party_Callout = build_Crucible_Maze_Party_Callout(partial);
      return partial;
    }
    const allSols = CRUCIBLE_MAZE_PERMUTATIONS.map(
      (p) => solveSinglePermutation(p, partyMode, glitchMode, recommendHireling, hirelingTip, opts)
    );
    const allClean = glitchMode === "clean" ? allSols : CRUCIBLE_MAZE_PERMUTATIONS.map(
      (p) => solveSinglePermutation(p, partyMode, "clean", recommendHireling, hirelingTip, opts)
    );
    const avg = (arr) => Number((arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length)).toFixed(1));
    const avgTravel = avg(allSols.map((s) => s.travel_Sec));
    const avgInteract = avg(allSols.map((s) => s.interact_Sec));
    const avgTotal = avg(allSols.map((s) => s.total_Sec));
    const minTotal = Number(Math.min(...allSols.map((s) => s.total_Sec)).toFixed(1));
    const maxTotal = Number(Math.max(...allSols.map((s) => s.total_Sec)).toFixed(1));
    const avgClean = avg(allClean.map((s) => s.total_Sec));
    const saved = Number(Math.max(0, avgClean - avgTotal).toFixed(1));
    const rep = allSols.reduce((best, s) => s.total_Sec > best.total_Sec ? s : best, allSols[0]);
    const adaptiveSol = {
      ...rep,
      config_Id: id,
      config_Label: "Adaptive (All 6 Permutations)",
      permutation: null,
      travel_Sec: avgTravel,
      interact_Sec: avgInteract,
      total_Sec: avgTotal,
      clean_Total_Sec: avgClean,
      saved_Vs_Clean_Sec: saved,
      adaptive_Min_Sec: minTotal,
      adaptive_Max_Sec: maxTotal,
      party_Callout: "",
      summary_Text: `Adaptive Avg ~${avgTotal}s (${minTotal}\u2013${maxTotal}s) \xB7 ${glitchMode === "through_wall" ? "Through-wall" : "Clean"}${saved > 0 ? ` (saves ~${saved}s)` : ""} \xB7 ${partyMode === "organized_group" ? "Group Split" : partyMode === "solo_hireling" ? "Solo+Hireling" : "Solo"}`
    };
    adaptiveSol.party_Callout = build_Crucible_Maze_Party_Callout(adaptiveSol);
    return adaptiveSol;
  }
  return __toCommonJS(crucibleMaze_exports);
})();
if (typeof globalThis !== 'undefined' && typeof __ddoCrucibleMazeModule !== 'undefined') {
  globalThis.CrucibleMazeSolver = __ddoCrucibleMazeModule;
  if (typeof __ddoCrucibleMazeModule.solve_Crucible_Maze_State_Space === 'function') {
    globalThis.solve_Crucible_Maze_State_Space = __ddoCrucibleMazeModule.solve_Crucible_Maze_State_Space;
  }
  if (typeof __ddoCrucibleMazeModule.build_Crucible_Maze_Party_Callout === 'function') {
    globalThis.build_Crucible_Maze_Party_Callout = __ddoCrucibleMazeModule.build_Crucible_Maze_Party_Callout;
  }
  if (Array.isArray(__ddoCrucibleMazeModule.CRUCIBLE_MAZE_PIVOT_DOORS)) {
    globalThis.CRUCIBLE_MAZE_PIVOT_DOORS = __ddoCrucibleMazeModule.CRUCIBLE_MAZE_PIVOT_DOORS;
  }
  if (typeof __ddoCrucibleMazeModule.get_Crucible_Maze_Blocked_Segments === 'function') {
    globalThis.get_Crucible_Maze_Blocked_Segments = __ddoCrucibleMazeModule.get_Crucible_Maze_Blocked_Segments;
  }
}
