/* Fetches & caches structured item records from https://www.ddocompendium.com/api.php
 * Output: wiki_exports/compendium_items.json
 * Zero external dependencies — uses Node 18+ built-in fetch.
 */
import fs from "node:fs";
import path from "node:path";

const API_BASE = "https://www.ddocompendium.com/api.php";
const UA = "DDOQuestTableResearch/1.0 (https://github.com/Dungeons-and-Dragons-Online-Quest-Table)";
const OUT_PATH = path.resolve(process.cwd(), "wiki_exports/compendium_items.json");

const TEMPLATES = [
  "Template:Item",
  "Template:Weapon",
  "Template:Armor",
  "Template:Shield",
  "Template:Quiver",
  "Template:RuneArm",
  "Template:Discontinued"
];

const SLEEP_MS = 100;
const BATCH_SIZE = 50;
const CONCURRENCY = 4;

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fetchJson(params, retries = 3) {
  const url = `${API_BASE}?${new URLSearchParams({ ...params, format: "json", formatversion: "2" })}`;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(20000)
      });
      if (!res.ok) {
        if ((res.status === 429 || res.status >= 500) && attempt < retries) {
          await sleep(1000 * attempt);
          continue;
        }
        throw new Error(`HTTP ${res.status} for ${url.slice(0, 140)}`);
      }
      return await res.json();
    } catch (err) {
      if (attempt >= retries) throw err;
      await sleep(750 * attempt);
    }
  }
}

async function listEmbeddedIn(tplTitle) {
  const titles = [];
  let eicontinue = null;
  while (true) {
    const params = {
      action: "query",
      list: "embeddedin",
      eititle: tplTitle,
      einamespace: "0",
      eilimit: "500"
    };
    if (eicontinue) params.eicontinue = eicontinue;
    const data = await fetchJson(params);
    const items = data?.query?.embeddedin || [];
    for (const it of items) {
      if (it?.title) titles.push(it.title);
    }
    eicontinue = data?.continue?.eicontinue || null;
    if (!eicontinue) break;
    await sleep(SLEEP_MS);
  }
  return titles;
}

function normBaseName(raw) {
  let s = String(raw || "");
  s = s.replace(/\s*\((?:Pre\s*U\d+[^)]*|Dusty Old Treasure|ML\s*\d+|Tier\s*\d+|Old|Legacy|Historic|Upgraded|Level\s*\d+)\)/gi, "");
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function extractVariantTag(title) {
  const tags = [];
  const rx = /\(([^)]+)\)/g;
  let m;
  while ((m = rx.exec(title)) !== null) {
    const t = m[1].trim();
    if (/^(?:Pre\s*U\d+|Dusty Old Treasure|ML\s*\d+|Tier\s*\d+|Old|Legacy|Historic|Upgraded|Level\s*\d+)/i.test(t)) {
      tags.push(t);
    }
  }
  return tags.join(" · ");
}

function parseTemplateBlock(wikitext) {
  const tplMatch = /\{\{\s*(?:Template:)?(Item|Weapon|Armor|Shield|Quiver|RuneArm)\b/i.exec(wikitext);
  if (!tplMatch) return null;
  const tplName = tplMatch[1];
  const tplNorm = /^runearm$/i.test(tplName)
    ? "RuneArm"
    : tplName.charAt(0).toUpperCase() + tplName.slice(1).toLowerCase();

  // Extract balanced {{ ... }} body
  const start = tplMatch.index;
  let depth = 0;
  let end = -1;
  for (let i = start; i < wikitext.length; i++) {
    if (wikitext[i] === "{" && wikitext[i + 1] === "{") { depth++; i++; continue; }
    if (wikitext[i] === "}" && wikitext[i + 1] === "}") {
      depth--;
      i++;
      if (depth === 0) { end = i + 1; break; }
    }
  }
  const block = end > start ? wikitext.slice(start + tplMatch[0].length, end - 2) : wikitext.slice(start + tplMatch[0].length);

  // Split top-level |key = value pairs (respecting nested {{ }} and [[ ]])
  const fields = {};
  let curKey = "";
  let curVal = "";
  let bDepth = 0;
  let lDepth = 0;
  const flush = () => {
    if (curKey) {
      fields[curKey.toLowerCase()] = curVal.trim();
    }
  };
  let i = 0;
  while (i < block.length) {
    const ch = block[i];
    const nx = block[i + 1];
    if (ch === "{" && nx === "{") { bDepth++; curVal += "{{"; i += 2; continue; }
    if (ch === "}" && nx === "}") { bDepth = Math.max(0, bDepth - 1); curVal += "}}"; i += 2; continue; }
    if (ch === "[" && nx === "[") { lDepth++; curVal += "[["; i += 2; continue; }
    if (ch === "]" && nx === "]") { lDepth = Math.max(0, lDepth - 1); curVal += "]]"; i += 2; continue; }
    if (ch === "|" && bDepth === 0 && lDepth === 0) {
      // Find '=' before next newline/pipe
      const eqIdx = block.indexOf("=", i + 1);
      const nlIdx = block.indexOf("\n", i + 1);
      const pipeIdx = block.indexOf("|", i + 1);
      const validEq = eqIdx > i + 1 && (nlIdx < 0 || eqIdx < nlIdx) && (pipeIdx < 0 || eqIdx < pipeIdx);
      if (validEq) {
        flush();
        curKey = block.slice(i + 1, eqIdx).trim();
        curVal = "";
        i = eqIdx + 1;
        continue;
      }
    }
    curVal += ch;
    i++;
  }
  flush();
  return { tpl: tplNorm, fields };
}

function stripWikiMarkup(s) {
  return String(s || "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/'{2,}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeSlot(rawType, tpl) {
  const t = String(rawType || "").toLowerCase();
  if (tpl === "Quiver" || /quiver/.test(t)) return "Quiver";
  if (tpl === "RuneArm" || /rune\s*arm/.test(t)) return "Rune Arm";
  if (tpl === "Shield" || /buckler|shield|orb/.test(t)) return "Shield";
  if (tpl === "Armor" || /armor|plate|mail|leather|hide|cloth|robe|outfit|docent|brigandine/.test(t)) return "Armor";
  if (tpl === "Weapon" || /sword|axe|mace|dagger|staff|club|maul|hammer|scimitar|rapier|khopesh|falchion|kama|kukri|sickle|pick|bow|crossbow|dart|shuriken|handwrap|morningstar|throwing|wand|scepter|sceptre/.test(t)) return "Weapon";
  if (/helm|hat|head|crown|circlet|mask|cap|hood|chapeau|tricorne|bandana|skullcap|kerchief/.test(t)) return "Head";
  if (/goggle|eye|lens|spectacle|monocle|visor/.test(t)) return "Eye";
  if (/neck|amulet|pendant|necklace|torc|collar|medallion|scarab|brooch|choker|locket/.test(t)) return "Neck";
  if (/trinket|ioun|stone|gem|orb|idol|bauble|compass|spyglass|coin|totem|charm|sigil|talisman|shard|token/.test(t)) return "Trinket";
  if (/cloak|cape|mantle|shroud|wings|back/.test(t)) return "Cloak";
  if (/belt|waist|cord|sash|girdle|cinch/.test(t)) return "Waist";
  if (/ring|band|signet|loop|finger/.test(t)) return "Finger";
  if (/glove|gauntlet|mitt|hand/.test(t)) return "Hand";
  if (/boot|shoe|greave|slipper|feet|sandal/.test(t)) return "Feet";
  if (/bracer|bracelet|wrist|bangle|shackle|armband/.test(t)) return "Wrist";
  return "";
}

function normalizeBind(raw) {
  const s = String(raw || "").toLowerCase();
  if (/bta|account/.test(s)) return "BtA";
  if (/btcoe|btoe|boe|equip/.test(s)) return "BtCoE";
  if (/btc|btcoa|boa|character|acquire/.test(s)) return "BtC";
  if (/unbound|none/.test(s)) return "Unbound";
  return "";
}

function cleanEnchantmentTemplate(rawLine) {
  let line = String(rawLine || "").replace(/^\*+\s*/, "").trim();
  if (!line) return "";
  // Expand common DDO Compendium templates into clean human-readable text
  line = line.replace(/\{\{([^{}]+)\}\}/g, (_, inner) => {
    const parts = inner.split("|").map(x => x.trim());
    const name = parts[0];
    const p1 = parts[1] || "";
    const p2 = parts[2] || "";
    const p3 = parts[3] || "";
    const p4 = parts[4] || "";
    const lo = name.toLowerCase();
    if (lo === "enhancementbonus") return p1 ? `+${p1.replace(/^\+/, "")} Enhancement Bonus` : "";
    if (lo === "ability") {
      const m = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
      const ab = m[p1.toLowerCase()] || p1;
      const bt = p3 ? ` (${p3})` : "";
      return p2 ? `${ab} +${p2.replace(/^\+/, "")}${bt}` : ab;
    }
    if (lo === "fortification") return p1 ? `${p3 ? p3 + " " : ""}Fortification +${p1.replace(/[%+]/g, "")}%` : "Fortification";
    if (lo === "sheltering") return p1 ? `${p2 ? p2 + " " : ""}Sheltering +${p1.replace(/^\+/, "")}` : "Sheltering";
    if (lo === "physicalsheltering") return p1 ? `${p2 ? p2 + " " : ""}Physical Sheltering +${p1.replace(/^\+/, "")}` : "";
    if (lo === "magicalsheltering") return p1 ? `${p2 ? p2 + " " : ""}Magical Sheltering +${p1.replace(/^\+/, "")}` : "";
    if (lo === "seeker") return p1 ? `${p2 ? p2 + " " : ""}Seeker +${p1.replace(/^\+/, "")}` : "";
    if (lo === "deadly") return p1 ? `${p2 ? p2 + " " : ""}Deadly +${p1.replace(/^\+/, "")}` : "";
    if (lo === "accuracy") return p1 ? `${p2 ? p2 + " " : ""}Accuracy +${p1.replace(/^\+/, "")}` : "";
    if (lo === "deception") return p1 ? `${p2 ? p2 + " " : ""}Deception +${p1.replace(/^\+/, "")}` : "";
    if (lo === "doublestrike") return p1 ? `${p2 ? p2 + " " : ""}Doublestrike +${p1.replace(/[%+]/g, "")}%` : "";
    if (lo === "doubleshot") return p1 ? `${p2 ? p2 + " " : ""}Doubleshot +${p1.replace(/[%+]/g, "")}%` : "";
    if (lo === "armorpiercing") return p1 ? `${p2 ? p2 + " " : ""}Armor-Piercing +${p1.replace(/[%+]/g, "")}%` : "";
    if (lo === "dodge") return p1 ? `${p2 ? p2 + " " : ""}Dodge +${p1.replace(/[%+]/g, "")}%` : "";
    if (lo === "resistance") return p1 ? `Resistance +${p1.replace(/^\+/, "")}` : "";
    if (lo === "parrying") return p1 ? `Parrying +${p1.replace(/^\+/, "")}` : "";
    if (lo === "falselife" || lo === "vitality") return p1 ? `${name === "Vitality" ? "Vitality" : "False Life"} +${p1.replace(/^\+/, "")}` : "";
    if (lo === "wizardry") return p1 ? `Wizardry +${p1.replace(/^\+/, "")}` : "";
    if (lo === "speed") return p1 ? `Speed +${p1.replace(/[%+]/g, "")}%` : "";
    if (lo === "striding") return p1 ? `Striding +${p1.replace(/[%+]/g, "")}%` : "";
    if (lo === "alacrity") return `${p1} Alacrity +${p2.replace(/[%+]/g, "")}%`.trim();
    if (lo === "spellpower") return p2 ? `${p3 ? p3 + " " : ""}${p1} Spell Power +${p2.replace(/^\+/, "")}` : `${p1} Spell Power`;
    if (lo === "spelllore") return p2 ? `${p1 ? p1 + " " : ""}Spell Lore +${p2.replace(/[%+]/g, "")}%` : "";
    if (lo === "spellfocus") return p2 ? `${p3 ? p3 + " " : ""}${p1} Focus +${p2.replace(/^\+/, "")}` : `${p1} Focus`;
    if (lo === "spellpenetration") return p1 ? `${p2 ? p2 + " " : ""}Spell Penetration +${p1.replace(/^\+/, "")}` : "";
    if (lo === "healingamplification") return p1 ? `${p2 ? p2 + " " : ""}Healing Amplification +${p1.replace(/^\+/, "")}` : "";
    if (lo === "save") return p4 || (`${p3 ? p3 + " " : ""}${p1} Save +${p2.replace(/^\+/, "")}`.trim());
    if (lo === "skill") return `${p3 ? p3 + " " : ""}${p1} +${p2.replace(/^\+/, "")}`.trim();
    if (lo === "ac") return p2 ? `${p1} +${p2.replace(/^\+/, "")}` : p1;
    if (lo === "dr") return `DR ${p1}/${p2 || "-"}`;
    if (lo === "shatter") return `Shatter +${p1.replace(/^\+/, "")}`;
    if (lo === "stunning") return `Stunning +${p1.replace(/^\+/, "")}`;
    if (lo === "vertigo") return `Vertigo +${p1.replace(/^\+/, "")}`;
    if (lo === "preslottedaugment") return p2 ? `Pre-slotted ${p1}: ${p2}` : `Pre-slotted ${p1} Augment`;
    if (lo === "aligned") return `Aligned (${p1})`;
    if (lo === "scallawagluck") return `Scallawag's Luck ${p1}`;
    if (lo === "blackabbotitemupgrade") return "Upgradeable Item (Black Abbot)";
    if (lo === "cchatupgrades") return "";
    if (lo === "feedsoffmadness") return "Feeds off Madness";
    if (lo === "augment" || lo === "emptyaugments") return p1 ? `${p1} Augment Slot` : "";
    if (p1 && !p2) return `${name}: ${p1}`;
    return name;
  });
  // Second pass for any outer wrapper templates remaining
  line = line.replace(/\{\{([^{}]+)\}\}/g, (_, inner) => inner.split("|")[0].trim());
  line = stripWikiMarkup(line);
  if (/^(?:cchatupgrades|discontinued)$/i.test(line)) return "";
  return line;
}

function cleanDropLocation(raw) {
  let s = String(raw || "");
  if (!s) return "";
  const locs = [];
  const rx = /\{\{\s*([A-Za-z]+Location|[A-Za-z]+Purchase|[A-Za-z]+Reward|TapestryPurchase|CrystalCovePurchase|Discontinued|AnniversaryFreebie)\s*(?:\|([^}]*))?\}\}/gi;
  let m;
  while ((m = rx.exec(s)) !== null) {
    const fn = m[1].toLowerCase();
    const parts = (m[2] || "").split("|").map(x => x.trim()).filter(Boolean);
    if (fn === "discontinued") { if (!locs.includes("Discontinued")) locs.push("Discontinued"); }
    else if (fn === "tapestrypurchase") locs.push("Orchard Tapestry Turn-in");
    else if (fn === "crystalcovepurchase") locs.push("Crystal Cove" + (parts[0] ? ` (${parts[0]})` : ""));
    else if (fn === "anniversaryfreebie") locs.push(`${parts[0] || ""} Anniversary`.trim());
    else if (parts[0]) locs.push(parts[0]);
  }
  if (locs.length > 0) return [...new Set(locs)].slice(0, 3).join("; ");
  const cleaned = stripWikiMarkup(s.replace(/\{\{[^{}]+\}\}/g, " ")).replace(/^\*+\s*/, "").trim();
  return cleaned.slice(0, 140);
}

function parseAugs(raw) {
  const out = [];
  const rx = /\{\{\s*(?:EmptyAugments|Augment)\s*\|([^}]+)\}\}/gi;
  let m;
  while ((m = rx.exec(String(raw || ""))) !== null) {
    for (const p of m[1].split("|")) {
      const c = p.trim();
      if (/^(Red|Blue|Yellow|Green|Purple|Orange|Colorless|Sun|Moon|Soulforge)$/i.test(c)) {
        out.push(`${c.charAt(0).toUpperCase() + c.slice(1).toLowerCase()} Augment Slot`);
      }
    }
  }
  return out;
}

function parseSets(raw) {
  const out = [];
  const rx = /\{\{\s*ItemSetList\s*\|([^}]+)\}\}/gi;
  let m;
  while ((m = rx.exec(String(raw || ""))) !== null) {
    for (const p of m[1].split("|")) {
      const c = stripWikiMarkup(p).trim();
      if (c && !out.includes(c)) out.push(c);
    }
  }
  return out;
}

function parsePage(page) {
  const title = page.title || "";
  const wt = page?.revisions?.[0]?.slots?.main?.content || "";
  if (!wt || page.missing) return null;
  if (/^#redirect\b/i.test(wt.trim())) return null;

  const parsed = parseTemplateBlock(wt);
  if (!parsed) return null;
  const { tpl, fields } = parsed;

  const name = stripWikiMarkup(fields.name || title);
  const rawType = stripWikiMarkup(fields.type || "");
  const slot = normalizeSlot(rawType, tpl);

  // Skip junk/non-equip
  if (!slot && !/weapon|armor|shield|quiver|runearm/i.test(tpl)) return null;

  const rawMinLvl = fields.minlevel !== undefined ? stripWikiMarkup(fields.minlevel) : "";
  const rawAbsML = fields.absoluteminlevel !== undefined ? stripWikiMarkup(fields.absoluteminlevel) : "";
  let ml = 0;
  let noMinLevel = false;
  const mlNum = /(\d+)/.exec(rawMinLvl) || /(\d+)/.exec(rawAbsML);
  if (mlNum) {
    ml = parseInt(mlNum[1], 10);
  } else {
    const titleML = /\(ML\s*(\d+)\)/i.exec(title) || /\(Level\s*(\d+)\)/i.exec(title);
    if (titleML) ml = parseInt(titleML[1], 10);
    else if (fields.minlevel !== undefined && rawMinLvl === "") noMinLevel = true;
  }

  const drop = cleanDropLocation(fields.droplocation || "");
  const isDiscontinued =
    /\{\{\s*Discontinued\b/i.test(wt) ||
    /\(\s*(?:Pre\s*U\d+|Dusty Old Treasure|Old|Legacy|Historic)\b/i.test(title) ||
    /^Discontinued$/i.test(drop);

  const eff = [];
  const rawEnh = fields.enchantments || "";
  for (const rawLine of rawEnh.split(/\r?\n/)) {
    const cl = cleanEnchantmentTemplate(rawLine);
    if (cl && cl.length >= 2 && cl.length <= 220 && !eff.includes(cl)) eff.push(cl);
  }

  const augs = parseAugs(fields.emptyaugments || "");
  const sets = parseSets(fields.itemsets || "");
  const bind = normalizeBind(fields.binding || "");
  const update = stripWikiMarkup(fields.update || "");
  const replacedRaw = fields.replaced || "";
  const isReplaced = /\{\{\s*ItemReplacement\|New\|/i.test(replacedRaw);

  const rec = {
    title,
    name,
    normName: normBaseName(name || title),
    variantTag: extractVariantTag(title),
    tpl,
    type: rawType,
    slot,
    ml,
    noMinLevel,
    bind,
    discontinued: isDiscontinued,
    isReplaced,
    drop,
    update,
    sets,
    augs,
    eff,
    url: `https://www.ddocompendium.com/w/${encodeURIComponent(title.replace(/ /g, "_"))}`
  };

  if (tpl === "Weapon") {
    const dmg = stripWikiMarkup(fields.damage || fields.basedamage || "");
    const crit = stripWikiMarkup(fields.crit || fields.critical || "");
    const mat = stripWikiMarkup(fields.material || "");
    if (dmg || crit || mat) rec.w = { dmg, crit, mat };
  }
  if (tpl === "Armor" || tpl === "Shield") {
    const ac = parseInt(stripWikiMarkup(fields.armorbonus || fields.shieldbonus || ""), 10) || 0;
    const mdb = parseInt(stripWikiMarkup(fields.maxdex || ""), 10);
    const acp = parseInt(stripWikiMarkup(fields.armorcheckpenalty || ""), 10) || 0;
    const asf = parseInt(stripWikiMarkup(fields.spellfailure || ""), 10) || 0;
    const prof = stripWikiMarkup(fields.proficiency || "");
    rec.a = { ac, mdb: Number.isFinite(mdb) ? mdb : 99, acp, asf, prof };
  }
  return rec;
}

async function main() {
  console.log("Enumerating DDO Compendium item pages...");
  const titleSet = new Set();
  for (const tpl of TEMPLATES) {
    const list = await listEmbeddedIn(tpl);
    console.log(`  ${tpl}: ${list.length} pages`);
    for (const t of list) titleSet.add(t);
  }
  const allTitles = Array.from(titleSet);
  console.log(`Total unique mainspace titles: ${allTitles.length}`);

  const batches = [];
  for (let i = 0; i < allTitles.length; i += BATCH_SIZE) {
    batches.push(allTitles.slice(i, i + BATCH_SIZE));
  }

  const items = [];
  let done = 0;
  let skipped = 0;
  let nextIdx = 0;

  async function worker() {
    while (true) {
      const bi = nextIdx++;
      if (bi >= batches.length) break;
      const chunk = batches[bi];
      const data = await fetchJson({
        action: "query",
        prop: "revisions",
        rvprop: "content",
        rvslots: "main",
        redirects: "1",
        titles: chunk.join("|")
      });
      const pages = data?.query?.pages || [];
      for (const pg of pages) {
        const rec = parsePage(pg);
        if (rec) items.push(rec);
        else skipped++;
      }
      done++;
      if (done % 25 === 0 || done === batches.length) {
        console.log(`  Fetched ${done}/${batches.length} batches (${items.length} parsed, ${skipped} skipped)`);
      }
      await sleep(SLEEP_MS);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  // Deduplicate by title
  const byTitle = new Map();
  for (const it of items) byTitle.set(it.title, it);
  const finalItems = Array.from(byTitle.values()).sort((a, b) => a.title.localeCompare(b.title));

  const discCount = finalItems.filter(x => x.discontinued).length;
  const withMl = finalItems.filter(x => x.ml > 0).length;
  const noMl = finalItems.filter(x => x.noMinLevel).length;

  const payload = {
    source: "https://www.ddocompendium.com/api.php",
    fetchedAt: new Date().toISOString(),
    total: finalItems.length,
    withMl,
    noMl,
    discontinued: discCount,
    items: finalItems
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload), "utf8");
  const kb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
  console.log(`Wrote ${OUT_PATH} (${kb} KB): total=${finalItems.length}, withMl=${withMl}, noMl=${noMl}, discontinued=${discCount}`);
}

main().catch(err => {
  console.error("FATAL:", err);
  process.exit(1);
});
