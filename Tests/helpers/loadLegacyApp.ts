import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import type {
  CannithBaseline,
  ItemProfile,
  QuestGeometry,
  QuestGraph,
  RouteSolution,
  SetBonusRecord
} from "../../JavaScript/types.d.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

interface StubElement {
  id: string;
  tagName: string;
  value: string;
  checked: boolean;
  innerHTML: string;
  textContent: string;
  style: Record<string, string>;
  dataset: Record<string, string>;
  className: string;
  classList: {
    add: (...args: string[]) => void;
    remove: (...args: string[]) => void;
    toggle: (...args: string[]) => boolean;
    contains: (c: string) => boolean;
  };
  addEventListener: () => void;
  removeEventListener: () => void;
  appendChild: (c: unknown) => unknown;
  removeChild: (c: unknown) => unknown;
  setAttribute: () => void;
  getAttribute: () => null;
  querySelector: () => null;
  querySelectorAll: () => unknown[];
  getElementsByClassName: () => unknown[];
  getElementsByTagName: () => unknown[];
  getBoundingClientRect: () => { left: number; top: number; width: number; height: number; right: number; bottom: number };
}

function makeStubElement(id = "", tagName = "DIV"): StubElement {
  const classes = new Set<string>();
  return {
    id,
    tagName,
    value: "",
    checked: false,
    innerHTML: "",
    textContent: "",
    style: {},
    dataset: {},
    className: "",
    classList: {
      add: (...args: string[]) => args.forEach(c => classes.add(c)),
      remove: (...args: string[]) => args.forEach(c => classes.delete(c)),
      toggle: (c: string) => {
        if (classes.has(c)) { classes.delete(c); return false; }
        classes.add(c); return true;
      },
      contains: (c: string) => classes.has(c)
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    appendChild: c => c,
    removeChild: c => c,
    setAttribute: () => {},
    getAttribute: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementsByClassName: () => [],
    getElementsByTagName: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 800, right: 1000, bottom: 800 })
  };
}

export interface LegacyAppHarness {
  context: vm.Context;
  evalFile: (relPath: string) => void;
  loadQuestMapChunk: (chunkBaseName: string) => void;
  solveQuestRoute: (questKey: string, options?: Record<string, unknown>) => RouteSolution | null;
  getQuestData: (questKey: string) => QuestGraph | null;
  getQuestGeom: (questKey: string) => QuestGeometry | null;
  getCannithBaseline: () => CannithBaseline | undefined;
  getSetBonuses: () => Record<string, SetBonusRecord> | undefined;
  getItemProfiles: () => Record<string, ItemProfile> | undefined;
  loadLegacyItems: () => void;
  getLegacyItemProfiles: () => Record<string, ItemProfile> | undefined;
}

const DEFAULT_SCRIPTS = [
  "JavaScript/JSON_Table.js",
  "JavaScript/dat_Loot_Data.js",
  "JavaScript/dat_Item_Effects.js",
  "JavaScript/item_Tooltips.js",
  "JavaScript/dat_Chest_Generic_And_Plat.js",
  "JavaScript/difficulty_XP.js",
  "JavaScript/monster_Manual.js",
  "JavaScript/game_Reference.js",
  "JavaScript/quest_Combat_Sim.js",
  "JavaScript/hub_Maps.js",
  "JavaScript/hub_Map_Manifest.js",
  "JavaScript/quest_Map_Manifest.js",
  "JavaScript/map_Data_Loader.js",
  "JavaScript/dat_Quest_Givers.js",
  "JavaScript/crucible_Maze_Solver.js",
  "JavaScript/quest_Interior_Maps.js",
  "JavaScript/quest_Meta.js",
  "JavaScript/state.js",
  "JavaScript/calculations.js",
  "JavaScript/loot_Engine.js",
  "JavaScript/gear_Planner.js",
  "JavaScript/combat_Calculator.js"
];

export function createLegacyAppHarness(opts?: { includeOptional?: boolean }): LegacyAppHarness {
  const store = new Map<string, string>();
  const elements = new Map<string, StubElement>();

  const localStorageStub = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(String(k), String(v)); },
    removeItem: (k: string) => { store.delete(String(k)); },
    clear: () => { store.clear(); },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; }
  };

  const docStub = {
    getElementById: (id: string) => {
      if (!elements.has(id)) { elements.set(id, makeStubElement(id)); }
      return elements.get(id)!;
    },
    createElement: (tag: string) => makeStubElement("", tag.toUpperCase()),
    createTextNode: (t: string) => ({ textContent: t }),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {},
    body: makeStubElement("body", "BODY"),
    head: makeStubElement("head", "HEAD"),
    documentElement: makeStubElement("html", "HTML")
  };

  const sandbox: Record<string, unknown> = {
    console,
    Math,
    Date,
    RegExp,
    JSON,
    Map,
    Set,
    WeakMap,
    WeakSet,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Error,
    TypeError,
    RangeError,
    Uint8Array,
    Int32Array,
    Float32Array,
    Float64Array,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout: () => 0,
    clearTimeout: () => {},
    requestAnimationFrame: () => 0,
    localStorage: localStorageStub,
    sessionStorage: localStorageStub,
    navigator: { userAgent: "node-vitest", clipboard: { writeText: async () => {} } },
    location: { href: "http://localhost/", protocol: "http:", search: "", hash: "" },
    performance: { now: () => Date.now() },
    document: docStub,
    alert: () => {},
    confirm: () => true,
    escape_HTML_Attribute: (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;"),
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  const context = vm.createContext(sandbox);

  const evalFile = (relPath: string) => {
    const full = resolve(ROOT, relPath);
    const code = readFileSync(full, "utf8");
    vm.runInContext(code, context, { filename: relPath });
  };

  const includeOpt = opts?.includeOptional ?? true;
  for (const rel of DEFAULT_SCRIPTS) {
    try {
      evalFile(rel);
    } catch (err) {
      if (rel === "JavaScript/crucible_Maze_Solver.js" && includeOpt) {
        continue;
      }
      throw err;
    }
  }
  vm.runInContext(
    "if (typeof build_Items_Registry === 'function') { build_Items_Registry(); }",
    context
  );

  return {
    context,
    evalFile,
    loadQuestMapChunk(chunkBaseName: string) {
      const clean = chunkBaseName.replace(/\.js$/i, "");
      evalFile(`JavaScript/Map_Data/quests/${clean}.js`);
    },
    solveQuestRoute(questKey: string, options?: Record<string, unknown>) {
      const fn = vm.runInContext("typeof solve_Optimal_Quest_Interior_Route === 'function' ? solve_Optimal_Quest_Interior_Route : null", context);
      if (!fn) { throw new Error("solve_Optimal_Quest_Interior_Route is not loaded"); }
      return fn(questKey, options) as RouteSolution | null;
    },
    getQuestData(questKey: string) {
      return vm.runInContext(
        `typeof DDO_QUEST_INTERIOR_DATA !== "undefined" ? (DDO_QUEST_INTERIOR_DATA[${JSON.stringify(questKey)}] || null) : null`,
        context
      ) as QuestGraph | null;
    },
    getQuestGeom(questKey: string) {
      const q = this.getQuestData(questKey);
      const ref = q && typeof q.geom_Ref === "string" ? q.geom_Ref : questKey.toLowerCase().replace(/[^a-z0-9]+/g, "_");
      return vm.runInContext(
        `typeof DDO_QUEST_GEOMETRY_CACHE !== "undefined" ? (DDO_QUEST_GEOMETRY_CACHE[${JSON.stringify(ref)}] || null) : null`,
        context
      ) as QuestGeometry | null;
    },
    getCannithBaseline: () => vm.runInContext("typeof DDO_CANNITH_BASELINE !== 'undefined' ? DDO_CANNITH_BASELINE : undefined", context),
    getSetBonuses: () => vm.runInContext("typeof DDO_SET_BONUSES !== 'undefined' ? DDO_SET_BONUSES : undefined", context),
    getItemProfiles: () => vm.runInContext("typeof DAT_ITEM_PROFILES !== 'undefined' ? DAT_ITEM_PROFILES : undefined", context),
    loadLegacyItems() {
      evalFile("JavaScript/dat_Legacy_Items.js");
    },
    getLegacyItemProfiles: () => vm.runInContext("typeof DAT_LEGACY_ITEM_PROFILES !== 'undefined' ? DAT_LEGACY_ITEM_PROFILES : undefined", context)
  };
}
