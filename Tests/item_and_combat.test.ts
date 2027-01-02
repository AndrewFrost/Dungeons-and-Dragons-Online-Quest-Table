import { describe, it, expect, beforeAll } from "vitest";
import vm from "node:vm";
import { createLegacyAppHarness, type LegacyAppHarness } from "./helpers/loadLegacyApp.ts";

describe("Item Data, Cannith Baseline, Gear Planner & Combat Calculator", () => {
  let app: LegacyAppHarness;

  beforeAll(() => {
    app = createLegacyAppHarness();
  });

  it("loads verified Cannith Crafting ML 1..36 baseline curves", () => {
    const cb = app.getCannithBaseline();
    expect(cb).toBeDefined();
    expect(cb!.power_By_ML[1]).toBe(7);
    expect(cb!.power_By_ML[5]).toBe(26);
    expect(cb!.power_By_ML[20]).toBe(71);
    expect(cb!.power_By_ML[29]).toBe(98);
    expect(cb!.power_By_ML[34]).toBe(113);
    expect(cb!.power_By_ML[36]).toBe(119);
    expect(Object.keys(cb!.curves).length).toBe(36);
  });

  it("loads 282 Set Bonuses with zero MRR-cap leaks", () => {
    const sets = app.getSetBonuses();
    expect(sets).toBeDefined();
    expect(Object.keys(sets!).length).toBe(282);

    const sim = sets!["Sim_Date_Legendary"];
    expect(sim).toBeDefined();
    const statKeys = sim.tiers.flatMap(t => t.s.map(tup => tup[0]));
    expect(statKeys).not.toContain("mrr");
    expect(statKeys).toContain("spell_dc");
    expect(statKeys).toContain("spell_pen");
    expect(statKeys).toContain("saves");
  });

  it("loads 4,811 item profiles (4,420 mapped + active multi-weapon pools) with zero +0 effect entries", () => {
    const profiles = app.getItemProfiles();
    expect(profiles).toBeDefined();
    const keys = Object.keys(profiles!);
    expect(keys.length).toBeGreaterThanOrEqual(4750);

    const pools = new Map<string, number>();
    let plusZeroCount = 0;
    for (const k of keys) {
      const p = profiles![k];
      if (p.pool) { pools.set(p.pool, (pools.get(p.pool) || 0) + 1); }
      const eff = p.eff;
      if (Array.isArray(eff)) {
        for (const line of eff) {
          if (/^\+0\b/.test(line) || /\+0%?$/.test(line)) { plusZeroCount++; }
        }
      }
    }
    expect(plusZeroCount).toBe(0);
    expect(pools.get("Reliquary") || 0).toBeGreaterThanOrEqual(150);
    expect(pools.get("Fallen Age") || 0).toBeGreaterThanOrEqual(75);
    expect(pools.get("Duergarcraft") || 0).toBeGreaterThanOrEqual(60);
    expect(pools.get("Alchemical") || 0).toBeGreaterThanOrEqual(35);
    const totalPool = Array.from(pools.values()).reduce((a, b) => a + b, 0);
    expect(totalPool).toBeGreaterThanOrEqual(350);
  });

  it("maps Keeper of the Crimson Covenant with upgraded Dolurrh Mist stats", () => {
    const res = vm.runInContext(`(() => {
      const m = typeof DAT_ITEM_META !== "undefined" ? DAT_ITEM_META["Item:Keeper_of_the_Crimson_Covenant"] : null;
      const p = typeof DAT_ITEM_PROFILES !== "undefined" ? DAT_ITEM_PROFILES["Item:Keeper_of_the_Crimson_Covenant"] : null;
      return { m, p };
    })()`, app.context) as {
      m: { did: string; ml: number; wt: string } | null;
      p: { ml: number; augs?: string[]; eff?: string[]; w?: { wt: string; cMin: number; cMult: number; mat: string } } | null;
    };
    expect(res.m).not.toBeNull();
    expect(res.m!.did).toBe("0x70033D5F");
    expect(res.m!.ml).toBe(29);
    expect(res.p).not.toBeNull();
    expect(res.p!.ml).toBe(29);
    expect(res.p!.w?.wt).toBe("Dagger");
    expect(res.p!.w?.cMin).toBe(17);
    expect(res.p!.w?.cMult).toBe(2);
    expect(res.p!.w?.mat).toBe("Cold Iron");
    expect(res.p!.augs).toEqual(expect.arrayContaining(["Red Augment Slot", "Orange Augment Slot"]));
    const litanyCount = (res.p!.eff || []).filter(e => e.startsWith("Litany of the Crimson Covenant:")).length;
    expect(litanyCount).toBe(4);
  });

  it("keeps JSON_Table.js unbloated with no legacy items and collapsed pools", () => {
    const check = vm.runInContext(`(() => {
      const names = new Set();
      for (const r of table_Body_Array) {
        for (const it of (r.available_Items || [])) {
          names.add(it.item_Name);
        }
      }
      return {
        hasLegacyBracelet: names.has("Bracelet of Madness"),
        hasLegacyEpicMarilith: names.has("Epic Marilith Chain"),
        hasToeeCaustic: names.has("Caustic Greataxe"),
        hasCollapsedDuergar: names.has("Duergarcraft Weapon/Shield"),
        hasExpandedReliquary: names.has("Shining Reliquary Maul")
      };
    })()`, app.context) as Record<string, boolean>;
    expect(check.hasLegacyBracelet).toBe(false);
    expect(check.hasLegacyEpicMarilith).toBe(false);
    expect(check.hasToeeCaustic).toBe(false);
    expect(check.hasCollapsedDuergar).toBe(true);
    expect(check.hasExpandedReliquary).toBe(false);
  });

  it("lazy-loads Legacy/Bank Gear with zero +0 effects and TOEE pool variants", () => {
    expect(app.getLegacyItemProfiles()).toBeUndefined();
    app.loadLegacyItems();
    const leg = app.getLegacyItemProfiles();
    expect(leg).toBeDefined();
    const keys = Object.keys(leg!);
    expect(keys.length).toBeGreaterThan(2500);

    let allLegacy = true;
    let plusZero = 0;
    let toeeCount = 0;
    const names = new Set<string>();
    for (const k of keys) {
      const p = leg![k];
      if (p.legacy !== true) { allLegacy = false; }
      if (p.name) { names.add(p.name); }
      if (p.pool === "TOEE") { toeeCount++; }
      for (const line of (p.eff || [])) {
        if (/^\+0\b/.test(line) || /\+0%?$/.test(line)) { plusZero++; }
      }
    }
    expect(allLegacy).toBe(true);
    expect(plusZero).toBe(0);
    expect(toeeCount).toBeGreaterThanOrEqual(200);
    expect(names.has("Omniscience")).toBe(true);
    expect(names.has("Bracelet of Madness")).toBe(true);
    expect(names.has("Epic Marilith Chain")).toBe(true);
    expect(names.has("Ring of Spell Storing")).toBe(true);
  });

  it("builds Gear Planner catalog and toggles Legacy/Bank Gear including legacy armor", () => {
    const checkRes = vm.runInContext(`(() => {
      _gp_Catalog_Cache = null;
      const cat = build_Gear_Planner_Catalog();
      const arts = cat.filter(it => it && it.is_Minor_Artifact);
      let hasWarning = false;
      if (arts.length >= 2) {
        const second = arts.find(a => a.slot_Group !== arts[0].slot_Group);
        if (second) {
          const ev = evaluate_Gear_Loadout([arts[0], second], new Set(["str", "prr", "mrr", "spell_dc"]), GEAR_PLANNER_STAT_DEF_MAP);
          hasWarning = Boolean(ev && ev.artifact_Warning);
        }
      }
      const prevMin = gear_Planner_State.min_ML;
      const prevMax = gear_Planner_State.max_ML;
      gear_Planner_State.min_ML = 18;
      gear_Planner_State.max_ML = 22;
      gear_Planner_State.include_Legacy = false;
      const offRes = solve_Optimal_Gear_Loadout();
      const offArmorPool = (offRes.top_By_Group.get("Armor") || []).some(it => it.is_Legacy);
      const offRingPool = (offRes.top_By_Group.get("Ring") || []).some(it => it.is_Legacy);

      gear_Planner_State.include_Legacy = true;
      const onRes = solve_Optimal_Gear_Loadout();
      const hasLegacyArmor = (onRes.top_By_Group.get("Armor") || []).some(it => it.is_Legacy);
      const hasLegacyAny = Array.from(onRes.top_By_Group.values()).some(arr => arr.some(it => it.is_Legacy));
      const allLegInCat = cat.some(it => it.name === "Epic Marilith Chain" && it.is_Legacy && it.slot_Group === "Armor");

      gear_Planner_State.min_ML = prevMin;
      gear_Planner_State.max_ML = prevMax;
      gear_Planner_State.include_Legacy = false;
      return { catalogLen: cat.length, artCount: arts.length, hasWarning, offArmorPool, offRingPool, hasLegacyArmor, hasLegacyAny, allLegInCat };
    })()`, app.context) as {
      catalogLen: number; artCount: number; hasWarning: boolean;
      offArmorPool: boolean; offRingPool: boolean; hasLegacyArmor: boolean; hasLegacyAny: boolean; allLegInCat: boolean;
    };

    expect(checkRes.catalogLen).toBeGreaterThan(1000);
    if (checkRes.artCount >= 2) { expect(checkRes.hasWarning).toBe(true); }
    expect(checkRes.offArmorPool).toBe(false);
    expect(checkRes.offRingPool).toBe(false);
    expect(checkRes.allLegInCat).toBe(true);
    expect(checkRes.hasLegacyAny).toBe(true);
    expect(checkRes.hasLegacyArmor).toBe(true);
  });

  it("expands active multi-weapon pools and toggles legacy/TOEE weapons in Combat Calculator", () => {
    const res = vm.runInContext(`(() => {
      combat_Calc_State.include_Legacy = false;
      _cc_Named_Weapon_Map_Cache = null;
      const offIdx = _ensure_Named_Weapon_Index();
      const hasReliquaryOff = offIdx.has("shining reliquary maul");
      const hasFallenAgeOff = offIdx.has("greataxe of the fallen age");
      const hasDuergarOff = offIdx.has("duergarcraft heavy crossbow");
      const hasAlchOff = offIdx.has("alchemical scimitar");
      const hasToeeOff = Array.from(offIdx.values()).some(e => e.pool === "TOEE");
      const hasLegacyOff = Array.from(offIdx.values()).some(e => e.legacy);

      combat_Calc_State.include_Legacy = true;
      _cc_Named_Weapon_Map_Cache = null;
      const onIdx = _ensure_Named_Weapon_Index();
      const hasToeeOn = Array.from(onIdx.values()).some(e => e.pool === "TOEE");
      const hasLegacyOn = Array.from(onIdx.values()).some(e => e.legacy);

      // Apply Keeper of the Crimson Covenant and verify Title-Case DR bypasses
      combat_Calc_State.bypasses = [];
      apply_Named_Weapon_To_Combat_Calc("Keeper of the Crimson Covenant");
      const keeperBypasses = combat_Calc_State.bypasses.slice();
      combat_Calc_State.include_Legacy = false;
      _cc_Named_Weapon_Map_Cache = null;
      return {
        offSize: offIdx.size,
        onSize: onIdx.size,
        hasReliquaryOff,
        hasFallenAgeOff,
        hasDuergarOff,
        hasAlchOff,
        hasToeeOff,
        hasLegacyOff,
        hasToeeOn,
        hasLegacyOn,
        keeperBypasses
      };
    })()`, app.context) as {
      offSize: number; onSize: number;
      hasReliquaryOff: boolean; hasFallenAgeOff: boolean; hasDuergarOff: boolean; hasAlchOff: boolean;
      hasToeeOff: boolean; hasLegacyOff: boolean; hasToeeOn: boolean; hasLegacyOn: boolean;
      keeperBypasses: string[];
    };

    expect(res.offSize).toBeGreaterThan(1000);
    expect(res.onSize).toBeGreaterThan(res.offSize);
    expect(res.hasReliquaryOff).toBe(true);
    expect(res.hasFallenAgeOff).toBe(true);
    expect(res.hasDuergarOff).toBe(true);
    expect(res.hasAlchOff).toBe(true);
    expect(res.hasToeeOff).toBe(false);
    expect(res.hasLegacyOff).toBe(false);
    expect(res.hasToeeOn).toBe(true);
    expect(res.hasLegacyOn).toBe(true);
    expect(res.keeperBypasses).toEqual(expect.arrayContaining(["Piercing", "Magic", "Cold Iron"]));
  });

  it("ensures 100% ML coverage, zero .dat noise lines, clean pools, and Compendium pre-revamp items", () => {
    const res = vm.runInContext(`(() => {
      const noiseRx = /^(?:Required Level:\\s*\\d+|Minimum Level|Plus \\d+ (?:Wear|Weapon Cost|Armor\\/Shield Cost|Accessory Cost) Modifier|Level \\d+ (?:Weapon|Armor|Shield|Item) Base|(?:Epic|Heroic|Legendary) (?:Normal|Hard|Elite|Casual)$)/i;
      let actBadML = 0, legBadML = 0, actNoise = 0, legNoise = 0, dntCount = 0;
      for (const [k, p] of Object.entries(DAT_ITEM_PROFILES)) {
        if (!p.ml || p.ml < 1 || p.ml > 36) actBadML++;
        if ((p.eff || []).some(e => noiseRx.test(e))) actNoise++;
      }
      let compOnly = 0;
      let hasPreU48Minos = false, hasPreU50ESoS = false, preU50FirestormML = 0;
      const cavMls = new Set(), cutMls = new Set();
      let causticForumInToee = false, alchStoneInPool = false;
      for (const [k, p] of Object.entries(DAT_LEGACY_ITEM_PROFILES)) {
        if (!p.ml || p.ml < 1 || p.ml > 36) legBadML++;
        if ((p.eff || []).some(e => noiseRx.test(e))) legNoise++;
        if (/\\bD\\s*N\\s*T\\b/i.test(p.name || "")) dntCount++;
        if (p.src === "compendium") compOnly++;
        if (p.name === "Minos Legens (Pre U48 Patch 2)" && p.ml === 11) hasPreU48Minos = true;
        if (p.name === "Epic Sword of Shadow (Pre U50)" && p.ml === 20) hasPreU50ESoS = true;
        if (p.name === "Epic Firestorm Greaves (Pre U50)") preU50FirestormML = p.ml;
        if (/^Cavalry Plate\\b/i.test(p.name || "")) cavMls.add(p.ml);
        if (/^Cutthroat's Smallblade\\b/i.test(p.name || "")) cutMls.add(p.ml);
        if (p.name === "Caustic Forum Post" && p.pool === "TOEE") causticForumInToee = true;
        if (p.name === "Alchemical Stone" && p.pool === "Alchemical") alchStoneInPool = true;
      }
      const alchStoneAct = DAT_ITEM_PROFILES["Item:Alchemical_Stone"];
      if (alchStoneAct && alchStoneAct.pool === "Alchemical") alchStoneInPool = true;
      return {
        actBadML, legBadML, actNoise, legNoise, dntCount, compOnly,
        hasPreU48Minos, hasPreU50ESoS, preU50FirestormML,
        cavMlCount: cavMls.size, cutMlCount: cutMls.size,
        causticForumInToee, alchStoneInPool,
        minosML: (DAT_LEGACY_ITEM_PROFILES["Item:Minos_Legens"] || {}).ml,
        lgsBeltML: (DAT_LEGACY_ITEM_PROFILES["Item:Legendary_Green_Steel_Belt"] || {}).ml,
        toeeAxeML: (DAT_LEGACY_ITEM_PROFILES["Item:Caustic_Greataxe"] || {}).ml,
        toeeAxePool: (DAT_LEGACY_ITEM_PROFILES["Item:Caustic_Greataxe"] || {}).pool,
        epicToeeAxeML: (DAT_LEGACY_ITEM_PROFILES["Item:Epic_Caustic_Greataxe"] || {}).ml,
        coronachML: (DAT_ITEM_PROFILES["Item:Coronach"] || {}).ml,
        knuckles25ML: (DAT_ITEM_PROFILES["Item:Adamantine_Knuckles_(level_25)"] || {}).ml,
        quiverNoMl: Boolean((DAT_ITEM_PROFILES["Item:Quiver_of_Alacrity"] || {}).noMl || (DAT_ITEM_PROFILES["Item:Quiver_of_Alacrity_(level_1)"] || {}).noMl || Object.entries(DAT_ITEM_PROFILES).some(([k,p]) => k.includes("Quiver_of_Alacrity") && p.noMl))
      };
    })()`, app.context) as Record<string, unknown>;

    expect(res.actBadML).toBe(0);
    expect(res.legBadML).toBe(0);
    expect(res.actNoise).toBe(0);
    expect(res.legNoise).toBe(0);
    expect(res.dntCount).toBe(0);
    expect(Number(res.compOnly)).toBeGreaterThanOrEqual(700);
    expect(res.hasPreU48Minos).toBe(true);
    expect(res.hasPreU50ESoS).toBe(true);
    expect(res.preU50FirestormML).toBe(20);
    expect(Number(res.cavMlCount)).toBeGreaterThanOrEqual(4);
    expect(Number(res.cutMlCount)).toBeGreaterThanOrEqual(4);
    expect(res.causticForumInToee).toBe(false);
    expect(res.alchStoneInPool).toBe(false);
    expect(res.minosML).toBe(11);
    expect(res.lgsBeltML).toBe(26);
    expect(res.toeeAxeML).toBe(7);
    expect(res.toeeAxePool).toBe("TOEE");
    expect(res.epicToeeAxeML).toBe(26);
    expect(res.coronachML).toBe(7);
    expect(res.knuckles25ML).toBe(25);
    expect(res.quiverNoMl).toBe(true);
  });

  it("supports Owned-in-Bank legacy item state, Gear Planner boosting, legacyOwnedOnly filter, and Browser HTML", () => {
    const res = vm.runInContext(`(() => {
      const key = "Item:Epic_Marilith_Chain";
      owned_Legacy_Item_Keys.clear();
      set_Legacy_Item_Owned(key, true);
      const isOwnedAfterSet = is_Legacy_Item_Owned(key);

      _gp_Catalog_Cache = null;
      const cat = build_Gear_Planner_Catalog();
      const emc = cat.find(it => it.key === key);
      const scoreOff = evaluate_Gear_Loadout([emc], new Set(["seeker", "prr"]), GEAR_PLANNER_STAT_DEF_MAP, false).score;
      const scoreOn = evaluate_Gear_Loadout([emc], new Set(["seeker", "prr"]), GEAR_PLANNER_STAT_DEF_MAP, true).score;

      gear_Planner_State.min_ML = 18;
      gear_Planner_State.max_ML = 22;
      gear_Planner_State.include_Legacy = true;
      gear_Planner_State.legacy_Owned_Only = true;
      const filtRes = solve_Optimal_Gear_Loadout();
      const unownedLegacyLeaked = Array.from(filtRes.top_By_Group.values()).some(arr => arr.some(it => it.is_Legacy && it.key !== key));
      const ownedEmcKept = (filtRes.top_By_Group.get("Armor") || []).some(it => it.key === key);

      gear_Planner_State.legacy_Browser_Open = true;
      gear_Planner_State.legacy_Browser_Query = "Marilith";
      const browserHtml = _build_Legacy_Bank_Browser_HTML(18, 22);
      const savedGp = get_Gear_Planner_State_For_Save();

      gear_Planner_State.legacy_Browser_Open = false;
      gear_Planner_State.legacy_Browser_Query = "";
      gear_Planner_State.legacy_Owned_Only = false;
      gear_Planner_State.include_Legacy = false;
      set_Legacy_Item_Owned(key, false);
      const isOwnedAfterClear = is_Legacy_Item_Owned(key);

      return { isOwnedAfterSet, isOwnedAfterClear, scoreDelta: scoreOn - scoreOff, unownedLegacyLeaked, ownedEmcKept, browserHasItem: browserHtml.includes("Epic Marilith Chain"), savedHasFlag: savedGp.legacy_Owned_Only === true };
    })()`, app.context) as {
      isOwnedAfterSet: boolean; isOwnedAfterClear: boolean; scoreDelta: number;
      unownedLegacyLeaked: boolean; ownedEmcKept: boolean; browserHasItem: boolean; savedHasFlag: boolean;
    };

    expect(res.isOwnedAfterSet).toBe(true);
    expect(res.isOwnedAfterClear).toBe(false);
    expect(res.scoreDelta).toBeCloseTo(4.5, 2);
    expect(res.unownedLegacyLeaked).toBe(false);
    expect(res.ownedEmcKept).toBe(true);
    expect(res.browserHasItem).toBe(true);
    expect(res.savedHasFlag).toBe(true);
  });
});
