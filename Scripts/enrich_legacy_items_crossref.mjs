/* 3-source cross-referencer, ML resolver/approximator & anomaly auditor:
 *   1. Local .dat profiles (JavaScript/dat_Item_Effects.js + JavaScript/dat_Legacy_Items.js)
 *   2. Local DDO Wiki exports (wiki_exports/master_items.json + update_81_items.json)
 *   3. Cached DDO Compendium database (wiki_exports/compendium_items.json)
 * Outputs:
 *   - Updated JavaScript/dat_Item_Effects.js (active items with resolved missing MLs)
 *   - Updated JavaScript/dat_Legacy_Items.js (100% ML coverage, Compendium metadata + pre-revamp items)
 *   - wiki_exports/legacy_ml_anomalies.json (complete outlier & discrepancy report)
 *   - Scripts/fetch_legacy_wiki_items.js (optional DevTools console fetcher for wiki gaps)
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const ACT_PATH = path.join(ROOT, "JavaScript/dat_Item_Effects.js");
const LEG_PATH = path.join(ROOT, "JavaScript/dat_Legacy_Items.js");
const JT_PATH = path.join(ROOT, "JavaScript/JSON_Table.js");
const WIKI_MI_PATH = path.join(ROOT, "wiki_exports/master_items.json");
const WIKI_U81_PATH = path.join(ROOT, "wiki_exports/update_81_items.json");
const COMP_PATH = path.join(ROOT, "wiki_exports/compendium_items.json");
const ANOM_OUT = path.join(ROOT, "wiki_exports/legacy_ml_anomalies.json");
const WIKI_FETCH_OUT = path.join(ROOT, "Scripts/fetch_legacy_wiki_items.js");

function decodeSafe(s) {
  try { return decodeURIComponent(String(s || "")); } catch { return String(s || ""); }
}

function normBase(raw) {
  let s = decodeSafe(raw);
  s = s.replace(/^Item:/i, "").replace(/_/g, " ");
  s = s.replace(/\s*\((?:Legacy\s*ML\s*\d+|ML\s*\d+|level\s*\d+|Pre\s*U\d+[^)]*|Dusty Old Treasure|Tier\s*\d+|Old|Legacy|Historic|Upgraded)\)/gi, "");
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function normQuest(raw) {
  return String(raw || "")
    .toLowerCase()
    .replace(/\((?:epic|heroic|legendary|raid)\)/gi, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizeBonusChannel(raw) {
  const s = String(raw || "").toLowerCase();
  if (s.includes("insight")) return "insightful";
  if (s.includes("quality")) return "quality";
  if (s.includes("profane")) return "profane";
  if (s.includes("sacred")) return "sacred";
  if (s.includes("artifact")) return "artifact";
  if (s.includes("exceptional")) return "exceptional";
  if (s.includes("competence")) return "competence";
  if (s.includes("equipment")) return "equipment";
  if (s.includes("resistance")) return "resistance";
  if (s.includes("vitality")) return "vitality";
  if (s.includes("luck")) return "luck";
  if (s.includes("alchem")) return "alchemical";
  if (s.includes("music")) return "music";
  if (s.includes("psionic") || s.includes("psi")) return "psionic";
  if (s.includes("morale")) return "morale";
  if (s.includes("deflect")) return "deflection";
  return "enhancement";
}

function mapStatTail(tail) {
  if (tail.includes("cap")) return "";
  if (tail.includes("doublestrike")) return "doublestrike";
  if (tail.includes("doubleshot")) return "doubleshot";
  if (tail.includes("melee and ranged power") || tail.includes("melee power")) return "melee_power";
  if (tail.includes("ranged power")) return "ranged_power";
  if (tail.includes("helpless") || tail.includes("no mercy")) return "helpless_dmg";
  if (tail.includes("armor-piercing") || tail.includes("armor piercing") || tail.includes("fortification bypass")) return "armor_pierce";
  if (tail.includes("fortification")) return "fort";
  if (tail.includes("magical sheltering") || tail.includes("magical resistance rating") || tail === "mrr") return "mrr";
  if (tail.includes("physical sheltering") || tail.includes("physical resistance rating") || tail.includes("sheltering") || tail === "prr") return "prr";
  if (tail.includes("all spell dcs") || tail.includes("spell focus mastery") || /\b(evocation|necromancy|enchantment|conjuration|transmutation|abjuration|illusion)\s+(?:focus|dcs?)/.test(tail)) return "spell_dc";
  if (tail.includes("spell pen")) return "spell_pen";
  if (tail.includes("spell power") || tail.includes("spellpower") || tail.includes("potency") || /^(?:power of the |combustion|glaciation|corrosion|magnetism|impulse|radiance|devotion|nullification|resonance|reconstruction)/.test(tail)) return "spell_power";
  if (tail.includes("lore") || tail.includes("spell critical chance")) return "spell_lore";
  if (tail.includes("healing amplification") || tail.includes("positive amplification")) return "hamp";
  if (tail.includes("dodge")) return "dodge";
  if ((tail.includes("deadly") || tail === "damage" || tail === "weapon damage") && !/crit|sneak|spell/.test(tail)) return "deadly";
  if ((tail.includes("accuracy") || tail === "attack" || tail === "to-hit") && !tail.includes("sneak")) return "accuracy";
  if (tail.includes("seeker")) return "seeker";
  if (tail.includes("deception") || tail.includes("sneak attack bonus")) return "deception";
  if (tail.includes("imbue dice")) return "imbue_dice";
  if (tail === "resistance" || tail.includes("all saves") || tail.includes("saving throw") || tail.includes("parrying")) return "saves";
  if (tail.includes("vitality") || tail.includes("false life") || tail.includes("hit points") || tail.includes("lifeforce")) return "vitality";
  if (tail.includes("spell points") || tail.includes("wizardry")) return "wizardry";
  if (tail.includes("speed") || tail.includes("striding")) return "speed";
  if (tail === "strength" || tail.endsWith(" strength")) return "str";
  if (tail === "dexterity" || tail.endsWith(" dexterity")) return "dex";
  if (tail === "constitution" || tail.endsWith(" constitution")) return "con";
  if (tail === "intelligence" || tail.endsWith(" intelligence")) return "int";
  if (tail === "wisdom" || tail.endsWith(" wisdom")) return "wis";
  if (tail === "charisma" || tail.endsWith(" charisma")) return "cha";
  return "";
}

function extractStatsFromEff(effList) {
  const out = [];
  const seen = new Set();
  for (const raw of (effList || [])) {
    const s = String(raw || "").trim();
    if (!s || /^Set:/i.test(s) || /cap\b/i.test(s)) continue;
    // Strip trailing "(BonusType)" if present from Compendium
    let chHint = "";
    let body = s;
    const tr = /\(([^)]+)\)\s*$/.exec(s);
    if (tr && /insight|quality|profane|sacred|artifact|exceptional|competence|equipment|enhancement|resistance|vitality|luck|alchem|morale|unique/i.test(tr[1])) {
      chHint = normalizeBonusChannel(tr[1]);
      body = s.slice(0, tr.index).trim();
    }
    const mA = /^(?:(Artifact|Insightful|Insight|Quality|Profane|Sacred|Exceptional|Competence|Equipment|Enhancement|Resistance|Vitality|Luck|Alchemical|Morale|Psionic)\s+)?(.+?)\s*\+(\d+(?:\.\d+)?)(?!d\d)%?$/i.exec(body);
    if (mA) {
      const val = Number(mA[3]);
      if (val > 0) {
        const tail = mA[2].trim().toLowerCase();
        const st = mapStatTail(tail);
        if (st) {
          let ch = chHint || (mA[1] ? normalizeBonusChannel(mA[1]) : "");
          if (!ch) {
            if (st === "deadly" || st === "accuracy" || st === "hamp") ch = "competence";
            else if (st === "saves" && tail === "resistance") ch = "resistance";
            else if (st === "spell_power" || st === "spell_lore" || st === "spell_dc" || st === "spell_pen") ch = "equipment";
            else ch = "enhancement";
          }
          const rv = Math.abs(val - Math.round(val)) < 0.05 ? Math.round(val) : val;
          if (!seen.has(st + "|" + ch)) { seen.add(st + "|" + ch); out.push([st, ch, rv]); }
        }
      }
    }
  }
  return out;
}

function approximateMLFromPower(p, cannith, name) {
  const curves = cannith?.curves || {};
  const ccMap = {
    str: "ability", dex: "ability", con: "ability", int: "ability", wis: "ability", cha: "ability",
    prr: "sheltering", mrr: "sheltering", fort: "fort", dodge: "dodge", hamp: "hamp",
    vitality: "false_life", deadly: "deadly", accuracy: "accuracy", seeker: "seeker",
    doublestrike: "doublestrike", doubleshot: "doubleshot", armor_pierce: "armor_pierce",
    deception: "deception", spell_power: "spell_power", spell_lore: "spell_lore",
    spell_dc: "spell_dc", spell_pen: "spell_pen", wizardry: "wizardry", speed: "speed"
  };
  const chSuf = { enhancement: "enh", insightful: "ins", competence: "comp", equipment: "equip", resistance: "res" };
  const ests = [];
  for (const tup of (p.st || [])) {
    const [st, ch, val] = tup;
    if (!val || val <= 0) continue;
    const baseC = ccMap[st];
    if (!baseC) continue;
    const curve = curves[baseC + "_" + (chSuf[ch] || "enh")] || curves[baseC + "_enh"] || curves[baseC + "_comp"] || curves[baseC + "_equip"];
    if (!curve || !Array.isArray(curve.v)) continue;
    let bestMl = 1;
    let bestDiff = Infinity;
    for (let ml = 1; ml <= 36; ml++) {
      const d = Math.abs((curve.v[ml] || 0) - val);
      if (d < bestDiff) { bestDiff = d; bestMl = ml; }
    }
    ests.push(bestMl);
  }
  // Check weapon/armor enhancement bonus (+X)
  for (const e of (p.eff || [])) {
    const m = /^\+(\d+)\s+(?:Weapon |Armor |Shield |Orb )?Enhancement Bonus/i.exec(e);
    if (m) {
      const eb = parseInt(m[1], 10);
      if (eb >= 1 && eb <= 15) {
        const enhMl = eb >= 15 ? 29 : eb >= 14 ? 28 : eb >= 13 ? 26 : eb >= 10 ? 23 : eb >= 7 ? 20 : eb >= 6 ? 16 : eb >= 5 ? 10 : eb >= 4 ? 6 : eb >= 3 ? 4 : 2;
        ests.push(enhMl);
      }
    }
  }
  if (ests.length === 0) return 0;
  ests.sort((a, b) => a - b);
  let med = ests[Math.floor(ests.length / 2)];
  if (/^Legendary\s+/i.test(name)) med = Math.max(29, med);
  else if (/^Epic\s+/i.test(name)) med = Math.max(20, Math.min(28, med));
  else if (med > 20) med = Math.min(34, med);
  return Math.max(1, Math.min(36, Math.round(med)));
}

function approximateMLFromWear(wm, slot, name) {
  if (!wm || wm <= 0) return 0;
  let est;
  if (slot === "Weapon" || slot === "Armor" || slot === "Shield") {
    est = Math.max(1, wm * 2 - 2);
  } else {
    est = wm <= 6 ? wm * 2 + 1 : wm * 2 - 2;
  }
  if (/^Legendary\s+/i.test(name)) est = Math.max(29, est);
  else if (/^Epic\s+/i.test(name)) est = Math.max(20, Math.min(28, est));
  return Math.max(1, Math.min(36, est));
}

function getTier(ml, name) {
  if (/^Legendary\s+/i.test(name) || ml >= 29) return "L";
  if (/^Epic\s+/i.test(name) || ml >= 20) return "E";
  return "H";
}

function median(arr) {
  if (!arr.length) return 0;
  const s = arr.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function parseWikiDump(filePath, outMap) {
  if (!fs.existsSync(filePath)) return 0;
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const pages = Array.isArray(raw) ? raw : (raw.pages || []);
  let added = 0;
  for (const pg of pages) {
    if (!pg || pg.missing || !pg.content) continue;
    const c = pg.content;
    const mlM = /\|\s*minlevel\s*=\s*([^\n|]+)/i.exec(c);
    const mlRaw = mlM ? mlM[1].trim() : "";
    const mlNum = /(\d+)/.exec(mlRaw);
    const qM = /\|\s*quest\s*=\s*([^\n|]+)/i.exec(c);
    const drop = qM ? qM[1].replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g, "$2").trim() : "";
    const rec = {
      title: pg.title,
      ml: mlNum ? parseInt(mlNum[1], 10) : 0,
      noMinLevel: Boolean(mlM && mlRaw === ""),
      drop
    };
    const nk = normBase(pg.title);
    if (!outMap.has(nk)) outMap.set(nk, []);
    outMap.get(nk).push(rec);
    added++;
  }
  return added;
}

function main() {
  // 1. Load active + legacy .dat JS files via vm sandbox
  const ctx = { window: {}, globalThis: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(ACT_PATH, "utf8"), ctx);
  vm.runInContext(fs.readFileSync(LEG_PATH, "utf8"), ctx);
  const cannith = vm.runInContext("DDO_CANNITH_BASELINE", ctx);
  const setBonuses = vm.runInContext("DDO_SET_BONUSES", ctx);
  const active = vm.runInContext("DAT_ITEM_PROFILES", ctx);
  const legacy = vm.runInContext("DAT_LEGACY_ITEM_PROFILES", ctx);

  // Strip any previously added Compendium-only items so re-runs are 100% idempotent
  for (const [k, p] of Object.entries(legacy)) {
    if (p && p.src === "compendium") delete legacy[k];
  }

  // Set name -> ID lookup for Compendium-sourced items
  const setIdByNorm = new Map();
  for (const [sid, sRec] of Object.entries(setBonuses)) {
    if (sRec?.name) {
      setIdByNorm.set(normBase(sRec.name), sid);
      setIdByNorm.set(normBase(sRec.name.replace(/\s+set$/i, "")), sid);
    }
  }

  // Quest name -> Adventure Pack lookup from JSON_Table.js
  const questToPack = new Map();
  const jtRaw = fs.readFileSync(JT_PATH, "utf8");
  const jtS = jtRaw.indexOf("let table_Body_Array = ") + 23;
  const jtE = jtRaw.lastIndexOf("];");
  const jtRows = JSON.parse(jtRaw.slice(jtS, jtE + 1));
  for (const r of jtRows) {
    if (r?.adventure_Name && r?.adventure_Pack) {
      questToPack.set(normQuest(r.adventure_Name), r.adventure_Pack);
    }
  }

  // 2. Load Wiki exports + Compendium cache
  const wikiByNorm = new Map();
  const w1 = parseWikiDump(WIKI_MI_PATH, wikiByNorm);
  const w2 = parseWikiDump(WIKI_U81_PATH, wikiByNorm);
  const compRaw = JSON.parse(fs.readFileSync(COMP_PATH, "utf8"));
  const compItems = compRaw.items || [];
  const compByNorm = new Map();
  const compByTitle = new Map();
  for (const ci of compItems) {
    compByTitle.set(ci.title.toLowerCase(), ci);
    if (!compByNorm.has(ci.normName)) compByNorm.set(ci.normName, []);
    compByNorm.get(ci.normName).push(ci);
  }
  console.log(`Loaded: active=${Object.keys(active).length}, legacy=${Object.keys(legacy).length}, wiki=${w1 + w2}, comp=${compItems.length}`);

  // Track stats & anomalies
  const mlSrcCounts = {};
  const incSrc = s => { mlSrcCounts[s] = (mlSrcCounts[s] || 0) + 1; };
  const crossSourceMismatches = [];
  const packOutliers = [];
  const setOutliers = [];
  const tierPrefixOutliers = [];
  const approximatedList = [];

  function inferPackFromDrop(dropText) {
    if (!dropText) return "";
    const parts = String(dropText).split(";").map(x => x.trim());
    for (const part of parts) {
      const hit = questToPack.get(normQuest(part));
      if (hit) return hit;
    }
    if (/crystal cove/i.test(dropText)) return "Crystal Cove";
    if (/night revels|mabar/i.test(dropText)) return "Night Revels";
    if (/anniversary/i.test(dropText)) return "Anniversary Event";
    if (/tapestry/i.test(dropText)) return "The Necropolis, Part 4";
    if (/green steel|shroud|fecundity/i.test(dropText)) return "The Vale of Twilight";
    if (/chronoscope/i.test(dropText)) return "The Chronoscope";
    return "";
  }

  function pickBestCompMatch(norm, curMl, isLegacy) {
    const cands = compByNorm.get(norm) || [];
    if (cands.length === 0) return null;
    if (cands.length === 1) return cands[0];
    if (curMl > 0) {
      const exactMl = cands.find(c => c.ml === curMl && (isLegacy ? c.discontinued : !c.discontinued));
      if (exactMl) return exactMl;
      const anyExactMl = cands.find(c => c.ml === curMl);
      if (anyExactMl) return anyExactMl;
    }
    if (isLegacy) {
      const disc = cands.find(c => c.discontinued);
      if (disc) return disc;
    }
    const base = cands.find(c => !c.variantTag);
    return base || cands[0];
  }

  function pickBestWikiMatch(norm, curMl) {
    const cands = wikiByNorm.get(norm) || [];
    if (cands.length === 0) return null;
    if (curMl > 0) {
      const ex = cands.find(c => c.ml === curMl);
      if (ex) return ex;
    }
    return cands[0];
  }

  function processItemMap(map, isLegacyMap) {
    for (const [k, p] of Object.entries(map)) {
      const displayName = p.name || decodeSafe(k.replace(/^Item:/, "")).replace(/_/g, " ");
      const nb = normBase(displayName);
      const keyMlM = /\((?:level|ml)[_\s]*(\d+)\)|\(Legacy[_\s]*ML[_\s]*(\d+)\)/i.exec(decodeSafe(k));
      const keyMl = keyMlM ? parseInt(keyMlM[1] || keyMlM[2] || keyMlM[3], 10) : 0;

      // Supplement structured stats `st` from eff if missing (helps Gear Planner score legacy items!)
      if ((!p.st || p.st.length === 0) && Array.isArray(p.eff) && p.eff.length > 0) {
        const parsedSt = extractStatsFromEff(p.eff);
        if (parsedSt.length > 0) p.st = parsedSt;
      }

      const wm = p.wm || 0;
      delete p.wm;

      const datMl = p.ml > 0 ? p.ml : 0;
      const wHit = pickBestWikiMatch(nb, datMl || keyMl);
      const cHit = pickBestCompMatch(nb, datMl || keyMl, isLegacyMap);
      const wikiMl = wHit && wHit.ml > 0 ? wHit.ml : 0;
      const compMl = cHit && cHit.ml > 0 ? cHit.ml : 0;

      // Enrich legacy items with Compendium/Wiki provenance
      if (isLegacyMap) {
        if (cHit) {
          if (!p.drop && cHit.drop && !/^Discontinued$/i.test(cHit.drop)) p.drop = cHit.drop;
          if (!p.upd && cHit.update) p.upd = cHit.update;
          if (!p.compUrl && cHit.url) p.compUrl = cHit.url;
          if ((!p.augs || p.augs.length === 0) && cHit.augs && cHit.augs.length > 0) p.augs = cHit.augs;
        }
        if (!p.drop && wHit && wHit.drop) p.drop = wHit.drop;
        if (!p.pack && p.drop) {
          const infPack = inferPackFromDrop(p.drop);
          if (infPack) p.pack = infPack;
        }
      }

      // 7-tier ML resolution
      let finalMl = datMl;
      let mlSrc = datMl > 0 ? "dat" : "";
      let mlEst = false;
      let noMl = false;
      let note = "";

      if (finalMl > 0) {
        // Cross-source check (flag disagreements >= 1 level, but trust .dat unless wiki & comp BOTH agree against it!)
        if (wikiMl > 0 && compMl > 0 && wikiMl === compMl && wikiMl !== finalMl && !keyMl) {
          crossSourceMismatches.push({
            src: isLegacyMap ? "legacy" : "active",
            key: k, name: displayName, dat: finalMl, wiki: wikiMl, comp: compMl,
            resolved: wikiMl, reason: "Wiki+Compendium agree against .dat"
          });
          note = `ML adjusted: Wiki & Compendium agree on ML ${wikiMl} (.dat reported ${finalMl})`;
          finalMl = wikiMl;
          mlSrc = "wiki+comp";
        } else if ((compMl > 0 && compMl !== finalMl) || (wikiMl > 0 && wikiMl !== finalMl)) {
          crossSourceMismatches.push({
            src: isLegacyMap ? "legacy" : "active",
            key: k, name: displayName, dat: finalMl, wiki: wikiMl || null, comp: compMl || null,
            resolved: finalMl, reason: "Kept .dat ML (sources disagree)"
          });
          const parts = [];
          if (wikiMl > 0 && wikiMl !== finalMl) parts.push(`Wiki=${wikiMl}`);
          if (compMl > 0 && compMl !== finalMl) parts.push(`Comp=${compMl}`);
          if (parts.length && isLegacyMap) note = `Cross-source ML note: .dat=${finalMl}, ${parts.join(", ")}`;
        }
      } else {
        // Missing in .dat — resolve from Wiki, Compendium, key, wearMod, Cannith power curve, or no-ML
        if (wikiMl > 0 && compMl > 0 && wikiMl === compMl) {
          finalMl = wikiMl; mlSrc = "wiki+comp";
        } else if (keyMl > 0) {
          finalMl = keyMl; mlSrc = "name";
        } else if (compMl > 0) {
          finalMl = compMl; mlSrc = "comp";
          if (wikiMl > 0 && wikiMl !== compMl) {
            crossSourceMismatches.push({
              src: isLegacyMap ? "legacy" : "active",
              key: k, name: displayName, dat: null, wiki: wikiMl, comp: compMl,
              resolved: compMl, reason: "Missing in .dat; Wiki vs Compendium differ"
            });
            note = `Cross-source ML note: Comp=${compMl}, Wiki=${wikiMl}`;
          }
        } else if (wikiMl > 0) {
          finalMl = wikiMl; mlSrc = "wiki";
        } else if ((cHit && cHit.noMinLevel) || (wHit && wHit.noMinLevel)) {
          finalMl = 1; noMl = true; mlSrc = "noml";
          note = "No Minimum Level (usable at level 1)";
        } else if (p.pool === "TOEE") {
          finalMl = /^Epic\s+/i.test(displayName) ? 26 : 7;
          mlSrc = "pool"; mlEst = true;
          note = "Inferred from TOEE weapon tier";
        } else if (wm > 0) {
          finalMl = approximateMLFromWear(wm, p.slot, displayName);
          mlSrc = "wear"; mlEst = true;
          note = `Estimated from .dat Wear Modifier (+${wm})`;
        } else {
          const pEst = approximateMLFromPower(p, cannith, displayName);
          if (pEst > 0) {
            finalMl = pEst; mlSrc = "power"; mlEst = true;
            note = "Estimated from Cannith Crafting power curve";
          } else {
            finalMl = 1; mlSrc = "fallback"; mlEst = true;
            note = "No ML listed in .dat/Wiki/Compendium (defaulted to ML 1)";
          }
        }
        if (mlEst) {
          approximatedList.push({
            src: isLegacyMap ? "legacy" : "active",
            key: k, name: displayName, ml: finalMl, method: mlSrc, slot: p.slot
          });
        }
      }

      p.ml = Math.max(1, Math.min(36, Math.round(finalMl)));
      if (isLegacyMap) {
        p.mlSrc = mlSrc;
        if (mlEst) p.mlEst = true;
        if (noMl) p.noMl = true;
        if (note) p.mlNote = note;
        incSrc("leg:" + mlSrc);
      } else {
        if (mlEst) p.mlEst = true;
        if (noMl) p.noMl = true;
        incSrc("act:" + mlSrc);
      }
    }
  }

  processItemMap(active, false);
  processItemMap(legacy, true);

  // 3. Ingest Compendium-only discontinued / pre-revamp named legacy items!
  const existingNameMl = new Set();
  const addExistingKey = (nm, ml) => existingNameMl.add(normBase(nm) + "|" + (ml || 0));
  for (const [k, p] of Object.entries(active)) addExistingKey(p.name || k, p.ml);
  for (const [k, p] of Object.entries(legacy)) addExistingKey(p.name || k, p.ml);

  let compAdded = 0;
  for (const ci of compItems) {
    if (!ci.discontinued) continue;
    if (!ci.slot || ci.slot === "Augment" || ci.slot === "Ammo") continue;
    if (!ci.eff || ci.eff.length === 0) continue;
    // Skip generic +N random/vendor sticks
    if (/^[+-]\d+\s/.test(ci.name) || /\b(?:DNT|TBD|TEST|Starter|Cosmetic|Glamer)\b/i.test(ci.name)) continue;
    if (/^(?:Corroded|Battered|Rusty|Tarnished|Dull|Ragged)\s+/i.test(ci.name)) continue;

    let effMl = ci.ml > 0 ? ci.ml : (ci.noMinLevel ? 1 : 0);
    if (effMl === 0) continue;
    let compMlNote = "";
    if (/^Epic\s+/i.test(ci.title) && effMl < 20) {
      compMlNote = `Compendium listed ML ${effMl} (likely Heroic base); adjusted to Epic ML 20`;
      effMl = 20;
    }
    const dedup = ci.normName + "|" + effMl;
    // Skip if already present under exact name & ML (unless it's explicitly a distinct Pre-U.. or Dusty Old Treasure variant!)
    const isPreRevamp = /\(\s*(?:Pre\s*U\d+|Dusty Old Treasure|Old)\b/i.test(ci.title);
    if (!isPreRevamp && existingNameMl.has(dedup)) continue;

    const slugName = ci.title.replace(/\s+/g, "_");
    let key = "Item:" + slugName;
    if (active[key] || legacy[key]) {
      key = key + "_(Comp_ML_" + effMl + ")";
    }
    if (legacy[key]) continue;

    const sets = [];
    for (const sName of (ci.sets || [])) {
      const sid = setIdByNorm.get(normBase(sName));
      if (sid && !sets.includes(sid)) sets.push(sid);
    }
    const st = extractStatsFromEff(ci.eff);
    const rec = {
      name: ci.title,
      ml: Math.max(1, Math.min(36, effMl)),
      slot: ci.slot,
      bind: ci.bind || "Unbound",
      eff: ci.eff,
      legacy: true,
      mlSrc: "comp",
      src: "compendium",
      compUrl: ci.url
    };
    if (ci.noMinLevel) { rec.noMl = true; rec.mlNote = "No Minimum Level (usable at level 1)"; }
    else if (compMlNote) { rec.mlEst = true; rec.mlNote = compMlNote; }
    if (st.length > 0) rec.st = st;
    if (sets.length > 0) rec.sets = sets;
    if (ci.augs && ci.augs.length > 0) rec.augs = ci.augs;
    if (ci.drop && !/^Discontinued$/i.test(ci.drop)) rec.drop = ci.drop;
    if (ci.update) rec.upd = ci.update;
    const infPack = inferPackFromDrop(ci.drop || "");
    if (infPack) rec.pack = infPack;
    if (ci.w && ci.slot === "Weapon") {
      rec.w = {
        wt: ci.type || "Weapon",
        dice: ci.w.dmg ? ci.w.dmg.split(" ")[0] : "",
        wMod: 1.0,
        cMin: 20,
        cMult: 2,
        ...(ci.w.mat ? { mat: ci.w.mat } : {})
      };
      const cm = /(\d+)\s*-\s*20\s*\/\s*x(\d+)/i.exec(ci.w.crit || "") || /(\d+)\s*\/\s*x(\d+)/i.exec(ci.w.crit || "");
      if (cm) { rec.w.cMin = parseInt(cm[1], 10); rec.w.cMult = parseInt(cm[2], 10); }
    }
    if (ci.a && (ci.slot === "Armor" || ci.slot === "Shield")) {
      rec.a = { ac: ci.a.ac, mdb: ci.a.mdb, acp: ci.a.acp, asf: ci.a.asf, ...(ci.a.prof ? { aType: ci.a.prof } : {}) };
    }
    legacy[key] = rec;
    existingNameMl.add(dedup);
    compAdded++;
    incSrc("leg:comp_new");
  }

  // 4. Anomaly & Outlier Audit across active + legacy!
  const packGroups = new Map();
  const setGroups = new Map();
  const allEntries = [
    ...Object.entries(active).map(([k, p]) => ({ src: "active", k, p })),
    ...Object.entries(legacy).map(([k, p]) => ({ src: "legacy", k, p }))
  ];

  for (const { src, k, p } of allEntries) {
    const nm = p.name || decodeSafe(k.replace(/^Item:/, "")).replace(/_/g, " ");
    const tier = getTier(p.ml, nm);
    // Tier prefix vs ML check
    if (/^Epic\s+/i.test(nm) && p.ml < 20) {
      tierPrefixOutliers.push({ src, key: k, name: nm, ml: p.ml, expected: ">= 20", mlSrc: p.mlSrc || "dat" });
    }
    if (/^Legendary\s+/i.test(nm) && p.ml < 28) {
      tierPrefixOutliers.push({ src, key: k, name: nm, ml: p.ml, expected: ">= 28", mlSrc: p.mlSrc || "dat" });
    }
    if (p.pack) {
      const gk = `${p.pack}|${tier}`;
      if (!packGroups.has(gk)) packGroups.set(gk, []);
      packGroups.get(gk).push({ src, k, name: nm, ml: p.ml, pool: p.pool || "" });
    }
    if (Array.isArray(p.sets)) {
      for (const sid of p.sets) {
        const sk = `${sid}|${tier}`;
        if (!setGroups.has(sk)) setGroups.set(sk, []);
        setGroups.get(sk).push({ src, k, name: nm, ml: p.ml });
      }
    }
  }

  const MULTI_ML_EVENT_PACKS = new Set(["Crystal Cove", "Night Revels", "Anniversary Event", "Cannith Challenges", "The Vault of Night"]);
  for (const [gk, arr] of packGroups) {
    if (arr.length < 3) continue;
    const packName = gk.split("|")[0];
    if (MULTI_ML_EVENT_PACKS.has(packName)) continue;
    const med = median(arr.map(x => x.ml));
    for (const x of arr) {
      if (Math.abs(x.ml - med) >= 3) {
        packOutliers.push({ group: gk, medianMl: med, name: x.name, ml: x.ml, src: x.src, key: x.k, pool: x.pool });
      }
    }
  }
  for (const [sk, arr] of setGroups) {
    if (arr.length < 2) continue;
    const med = median(arr.map(x => x.ml));
    for (const x of arr) {
      if (Math.abs(x.ml - med) >= 3) {
        setOutliers.push({ set: sk, medianMl: med, name: x.name, ml: x.ml, src: x.src, key: x.k });
      }
    }
  }

  // Sort deterministically & write outputs
  const sortObj = obj => {
    const out = {};
    for (const k of Object.keys(obj).sort()) out[k] = obj[k];
    return out;
  };
  const actSorted = sortObj(active);
  const legSorted = sortObj(legacy);

  const actLines = [
    "/* Auto-generated from local DDO client_gamelogic.dat via Scripts/build_dat_item_effects_and_cannith.ps1 + Scripts/enrich_legacy_items_crossref.mjs */",
    "const DDO_CANNITH_BASELINE = " + JSON.stringify(cannith) + ";",
    "const DDO_SET_BONUSES = " + JSON.stringify(setBonuses) + ";",
    "const DAT_ITEM_PROFILES = " + JSON.stringify(actSorted) + ";",
    "(function(){const m=Object.create(null);const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();for(const k of Object.keys(DDO_SET_BONUSES)){const rec=DDO_SET_BONUSES[k];if(rec&&rec.name){m[norm(rec.name)]=k;m[norm(rec.name.replace(/\\s+set$/i,''))]=k;}}if(typeof globalThis!=='undefined'){globalThis.DDO_SET_BONUS_BY_NAME=m;}else if(typeof window!=='undefined'){window.DDO_SET_BONUS_BY_NAME=m;}})();"
  ];
  fs.writeFileSync(ACT_PATH, actLines.join("\n") + "\n", "utf8");

  const legLines = [
    "/* Auto-generated retired & classic bank gear (3-source: .dat + DDO Wiki + DDO Compendium) via Scripts/enrich_legacy_items_crossref.mjs */",
    "const DAT_LEGACY_ITEM_PROFILES = " + JSON.stringify(legSorted) + ";"
  ];
  fs.writeFileSync(LEG_PATH, legLines.join("\n") + "\n", "utf8");

  const anomReport = {
    generatedAt: new Date().toISOString(),
    summary: {
      activeTotal: Object.keys(actSorted).length,
      legacyTotal: Object.keys(legSorted).length,
      compendiumOnlyAdded: compAdded,
      mlSrcCounts,
      crossSourceMismatches: crossSourceMismatches.length,
      packOutliers: packOutliers.length,
      setOutliers: setOutliers.length,
      tierPrefixOutliers: tierPrefixOutliers.length,
      approximatedCount: approximatedList.length
    },
    tierPrefixOutliers: tierPrefixOutliers.slice(0, 200),
    packOutliers: packOutliers.slice(0, 200),
    setOutliers: setOutliers.slice(0, 200),
    crossSourceMismatches: crossSourceMismatches.slice(0, 300),
    approximatedSample: approximatedList.slice(0, 150)
  };
  fs.writeFileSync(ANOM_OUT, JSON.stringify(anomReport, null, 2), "utf8");

  // Optional browser-console DDO Wiki fetcher for legacy items missing from local wiki dumps
  const missingWikiTitles = [];
  const seenW = new Set();
  for (const [, p] of Object.entries(legSorted)) {
    if (p.mlEst && !p.noMl && p.name && !seenW.has(p.name.toLowerCase())) {
      const nb = normBase(p.name);
      if (!wikiByNorm.has(nb)) {
        seenW.add(p.name.toLowerCase());
        missingWikiTitles.push("Item:" + p.name.replace(/\s+/g, "_"));
      }
    }
  }
  const fetchHelper = `// Run in your logged-in browser DevTools Console while on https://ddowiki.com
// Optional helper to fetch DDO Wiki pages for ${missingWikiTitles.length} approximated legacy items.
(async () => {
  const OUT_FILE = "legacy_wiki_export.json";
  const DELAY_MS = 2000;
  const BATCH_SIZE = 50;
  const ITEM_TITLES = ${JSON.stringify(missingWikiTitles.slice(0, 250), null, 2)};
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function downloadJson(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const pages = [], redirects = [];
  for (let i = 0; i < ITEM_TITLES.length; i += BATCH_SIZE) {
    const chunk = ITEM_TITLES.slice(i, i + BATCH_SIZE).map(t => encodeURIComponent(t).replace(/%3A/g, ":").replace(/%28/g, "(").replace(/%29/g, ")"));
    const res = await fetch("/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1&format=json&formatversion=2&titles=" + chunk.join("|"), { credentials: "same-origin" });
    if (res.status !== 200) { console.error("Stopped HTTP", res.status); break; }
    const data = await res.json();
    if (data.query?.redirects) redirects.push(...data.query.redirects);
    if (data.query?.pages) pages.push(...data.query.pages.map(p => ({ title: p.title, missing: !!p.missing, content: p.revisions?.[0]?.slots?.main?.content || null })));
    if (i + BATCH_SIZE < ITEM_TITLES.length) await sleep(DELAY_MS);
  }
  downloadJson(OUT_FILE, { redirects, pages });
})();
`;
  fs.writeFileSync(WIKI_FETCH_OUT, fetchHelper, "utf8");

  console.log("=== ENRICHMENT SUMMARY ===");
  console.log(JSON.stringify(anomReport.summary, null, 2));
}

main();
