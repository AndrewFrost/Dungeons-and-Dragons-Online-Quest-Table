/* Interactive Named Gear & Set Planner (DDO Bonus-Channel Stacking Solver + Wishlist Integration) */

const GEAR_PLANNER_SLOTS = [
	{ key: "Armor",    label: "Armor",    match_Types: ["Light Armor", "Medium Armor", "Heavy Armor", "Clothing", "Docent"] },
	{ key: "Helm",     label: "Helm",     match_Slots: ["Head"],   match_Types: ["Helm"] },
	{ key: "Goggles",  label: "Goggles",  match_Slots: ["Eye"],    match_Types: ["Goggles"] },
	{ key: "Necklace", label: "Necklace", match_Slots: ["Neck"],   match_Types: ["Necklace"] },
	{ key: "Trinket",  label: "Trinket",  match_Slots: ["Trinket"],match_Types: ["Trinket"] },
	{ key: "Cloak",    label: "Cloak",    match_Slots: ["Back"],   match_Types: ["Cloak"] },
	{ key: "Belt",     label: "Belt",     match_Slots: ["Waist"],  match_Types: ["Belt"] },
	{ key: "Ring 1",   label: "Ring 1",   match_Slots: ["Finger"], match_Types: ["Ring"] },
	{ key: "Ring 2",   label: "Ring 2",   match_Slots: ["Finger"], match_Types: ["Ring"] },
	{ key: "Gloves",   label: "Gloves",   match_Slots: ["Hand"],   match_Types: ["Gloves"] },
	{ key: "Boots",    label: "Boots",    match_Slots: ["Feet"],   match_Types: ["Boots"] },
	{ key: "Bracers",  label: "Bracers",  match_Slots: ["Wrist"],  match_Types: ["Bracers"] }
];

const GEAR_PLANNER_STAT_DEFS = [
	{ key: "con",           label: "Constitution",      cat: "Core",    weight: 10, scale: 2.2,  patterns: [/^Constitution\s*\+?(\d+)/i] },
	{ key: "str",           label: "Strength",          cat: "Core",    weight: 10, scale: 2.2,  patterns: [/^Strength\s*\+?(\d+)/i] },
	{ key: "dex",           label: "Dexterity",         cat: "Core",    weight: 10, scale: 2.2,  patterns: [/^Dexterity\s*\+?(\d+)/i] },
	{ key: "int",           label: "Intelligence",      cat: "Core",    weight: 10, scale: 2.2,  patterns: [/^Intelligence\s*\+?(\d+)/i] },
	{ key: "wis",           label: "Wisdom",            cat: "Core",    weight: 10, scale: 2.2,  patterns: [/^Wisdom\s*\+?(\d+)/i] },
	{ key: "cha",           label: "Charisma",          cat: "Core",    weight: 10, scale: 2.2,  patterns: [/^Charisma\s*\+?(\d+)/i] },
	{ key: "prr",           label: "PRR / Sheltering",  cat: "Defense", weight: 10, scale: 0.75, patterns: [/^Physical Sheltering \(PRR\)\s*\+?(\d+)/i, /^Sheltering \(PRR & MRR\)\s*\+?(\d+)/i] },
	{ key: "mrr",           label: "MRR / Sheltering",  cat: "Defense", weight: 9,  scale: 0.75, patterns: [/^Magical Sheltering \(MRR\)\s*\+?(\d+)/i, /^Sheltering \(PRR & MRR\)\s*\+?(\d+)/i] },
	{ key: "fort",          label: "Fortification",     cat: "Defense", weight: 10, scale: 0.22, patterns: [/^Fortification\s*\+?(\d+)%/i] },
	{ key: "saves",         label: "All Saves / Parry", cat: "Defense", weight: 8,  scale: 2.0,  patterns: [/^All Saves\s*\+?(\d+)/i, /^Parrying\s*\+?(\d+)/i, /^Resistance\s*\+?(\d+)/i] },
	{ key: "dodge",         label: "Dodge",             cat: "Defense", weight: 7,  scale: 2.4,  patterns: [/^Dodge\s*\+?(\d+)%/i] },
	{ key: "hamp",          label: "Healing Amp",       cat: "Defense", weight: 8,  scale: 0.65, patterns: [/^Positive Healing Amplification\s*\+?(\d+)/i, /^Healing Amplification\s*\+?(\d+)/i] },
	{ key: "vitality",      label: "HP / Vitality",     cat: "Defense", weight: 7,  scale: 0.45, patterns: [/^Vitality\s*\+?(\d+)/i, /^False Life\s*\+?(\d+)/i, /^Profane Lifeforce\s*\+?(\d+)/i] },
	{ key: "speed",         label: "Speed / Striding",  cat: "Utility", weight: 9,  scale: 0.95, patterns: [/^Speed\s*\+?(\d+)%/i, /^Striding\s*\+?(\d+)%/i] },
	{ key: "ghostly",       label: "Ghostly / Blurry",  cat: "Utility", weight: 8,  scale: 16.0, patterns: [/^Ghostly\b/i, /^Blurry\b/i, /^Lesser Displacement\b/i] },
	{ key: "doublestrike",  label: "Doublestrike",      cat: "Martial", weight: 11, scale: 2.2,  patterns: [/^Doublestrike\s*\+?(\d+)%/i] },
	{ key: "doubleshot",    label: "Doubleshot",        cat: "Martial", weight: 11, scale: 2.2,  patterns: [/^Doubleshot\s*\+?(\d+)%/i] },
	{ key: "deadly",        label: "Deadly",            cat: "Martial", weight: 10, scale: 2.6,  patterns: [/^Deadly\s*\+?(\d+)/i] },
	{ key: "accuracy",      label: "Accuracy",          cat: "Martial", weight: 8,  scale: 1.4,  patterns: [/^Accuracy\s*\+?(\d+)/i] },
	{ key: "seeker",        label: "Seeker",            cat: "Martial", weight: 8,  scale: 2.0,  patterns: [/^Seeker\s*\+?(\d+)/i] },
	{ key: "armor_pierce",  label: "Armor-Piercing",    cat: "Martial", weight: 8,  scale: 1.3,  patterns: [/^Armor-Piercing\s*\+?(\d+)%/i] },
	{ key: "deception",     label: "Deception / Sneak", cat: "Martial", weight: 7,  scale: 2.1,  patterns: [/^Deception\s*\+?(\d+)/i, /^Sneak Attack Bonus\s*\+?(\d+)/i] },
	{ key: "melee_power",   label: "Melee Power",       cat: "Martial", weight: 10, scale: 2.2,  patterns: [/^Melee Power\s*\+?(\d+)/i] },
	{ key: "ranged_power",  label: "Ranged Power",      cat: "Martial", weight: 10, scale: 2.2,  patterns: [/^Ranged Power\s*\+?(\d+)/i] },
	{ key: "imbue_dice",    label: "Imbue Dice",        cat: "Martial", weight: 8,  scale: 5.5,  patterns: [/^Imbue Dice\s*\+?(\d+)/i, /^Bonus Imbue Dice\s*\+?(\d+)/i] },
	{ key: "helpless_dmg",  label: "Helpless Damage",   cat: "Utility", weight: 7,  scale: 1.6,  patterns: [/Helpless.*?\+?(\d+)%/i, /^No Mercy\s*\+?(\d+)%/i] },
	{ key: "spell_dc",      label: "Spell Focus / DCs", cat: "Caster",  weight: 12, scale: 6.0,  patterns: [/^Spell Focus Mastery\s*\+?(\d+)/i, /^(?:Evocation|Necromancy|Enchantment|Conjuration|Transmutation|Abjuration|Illusion) Focus\s*\+?(\d+)/i] },
	{ key: "spell_power",   label: "Spell Power",       cat: "Caster",  weight: 10, scale: 0.28, patterns: [/Spell Power\s*\+?(\d+)/i, /^Potency.*?\+?(\d+)/i, /^Power of the.*?\+?(\d+)/i] },
	{ key: "spell_lore",    label: "Spell Lore",        cat: "Caster",  weight: 9,  scale: 1.4,  patterns: [/Lore\s*\+?(\d+)%/i] },
	{ key: "wizardry",      label: "Wizardry / SP",     cat: "Caster",  weight: 7,  scale: 0.08, patterns: [/^Wizardry\s*\+?(\d+)/i, /^Wizardry\s+[IVX]+\s*\(\+?(\d+)/i] },
	{ key: "spell_pen",     label: "Spell Penetration", cat: "Caster",  weight: 7,  scale: 3.5,  patterns: [/^Spell Penetration\s*\+?(\d+)/i] }
];

const GEAR_PLANNER_ROLE_PRESETS = {
	melee:   { label: "⚔ Melee DPS",         stats: ["str", "con", "prr", "mrr", "fort", "doublestrike", "deadly", "accuracy", "seeker", "armor_pierce", "deception", "melee_power", "imbue_dice", "speed", "hamp", "ghostly", "saves"] },
	ranged:  { label: "🏹 Ranged DPS",       stats: ["dex", "con", "prr", "mrr", "fort", "doubleshot", "deadly", "accuracy", "seeker", "armor_pierce", "deception", "ranged_power", "imbue_dice", "speed", "ghostly", "saves"] },
	caster:  { label: "🔥 Nuker / DC Caster",stats: ["int", "cha", "con", "spell_dc", "spell_power", "spell_lore", "wizardry", "prr", "mrr", "fort", "speed", "saves"] },
	divine:  { label: "✨ Wisdom / Divine",   stats: ["wis", "con", "spell_dc", "spell_power", "spell_lore", "wizardry", "prr", "mrr", "fort", "hamp", "speed", "saves"] },
	tank:    { label: "🛡️ Tank / Hardcore",   stats: ["con", "prr", "mrr", "fort", "vitality", "hamp", "saves", "dodge", "speed", "ghostly"] }
};

const GEAR_PLANNER_ML_PRESETS = [
	{ label: "ML 5 (Feywild)",      min: 1,  max: 5  },
	{ label: "ML 10 (Ravenloft)",   min: 5,  max: 10 },
	{ label: "ML 15 (Sharn)",       min: 10, max: 15 },
	{ label: "ML 20 (Epic Start)",  min: 15, max: 21 },
	{ label: "ML 29 (Leg. Sharn)",  min: 28, max: 29 },
	{ label: "ML 34 (Level Cap)",   min: 29, max: 34 }
];

let gear_Planner_State = {
	min_ML: 10,
	max_ML: 15,
	role: "melee",
	armor_Filter: "any", // "any" | "Clothing" | "Light Armor" | "Medium Armor" | "Heavy Armor" | "Docent"
	selected_Stats: new Set(GEAR_PLANNER_ROLE_PRESETS.melee.stats),
	owned_Packs_Only: true,
	exclude_Raids: true,
	prefer_Obtained: true,
	include_Legacy: false,
	legacy_Owned_Only: false,
	legacy_Browser_Open: false,
	legacy_Browser_Query: "",
	legacy_Browser_Slot: "all",
	target_Set: "",
	locked_Slots: {}, // { [slot_Key]: item_Key }
	use_Rotation_Weights: false,
	rotation_Weights: null, // populated from Rotation Optimizer V2 finite-difference sensitivity!
	last_Result: null
};

const _GP_DEBUFF_IDS = ["vulnerable", "elem_vuln", "dust", "ash", "ooze", "shattered_device", "armor_destruction", "improved_sunder", "sneak_enable"];
const _GP_DEBUFF_ID_TO_IDX = new Map(_GP_DEBUFF_IDS.map((id, idx) => [id, idx]));
const _GP_NUM_DEBUFFS = _GP_DEBUFF_IDS.length;

const GEAR_PLANNER_STAT_DEF_MAP = new Map(GEAR_PLANNER_STAT_DEFS.map((d, idx) => [d.key, Object.assign(d, { _idx: idx })]));
const _GP_CHANNEL_LIST = ["enhancement", "insightful", "quality", "profane", "sacred", "artifact", "exceptional", "competence", "equipment", "resistance", "vitality", "luck"];
const _GP_CHANNEL_TO_IDX = new Map(_GP_CHANNEL_LIST.map((c, idx) => [c, idx]));
const _GP_NUM_STATS = GEAR_PLANNER_STAT_DEFS.length;
const _GP_NUM_CH = _GP_CHANNEL_LIST.length;
const _GP_SLOT_STRIDE = _GP_NUM_STATS * _GP_NUM_CH;

let _gp_Catalog_Cache = null;
let _gp_Catalog_By_Key = null;
let _gp_Catalog_TT_Ready = false;
let _gp_Catalog_Legacy_Ready = false;
let _gp_Legacy_Loading = false;

function parse_Gear_Item_Bonus_Channel(eff_Str)
{
	const m = String(eff_Str || "").match(/\(([^)]+)\)\s*$/);
	if(m)
	{
		const inside = m[1].toLowerCase();
		if(inside.includes("insight")) { return "insightful"; }
		if(inside.includes("quality")) { return "quality"; }
		if(inside.includes("profane")) { return "profane"; }
		if(inside.includes("sacred"))  { return "sacred"; }
		if(inside.includes("artifact")){ return "artifact"; }
		if(inside.includes("exceptional")) { return "exceptional"; }
		if(inside.includes("competence"))  { return "competence"; }
		if(inside.includes("equipment"))   { return "equipment"; }
		if(inside.includes("resistance"))  { return "resistance"; }
		if(inside.includes("enhancement")) { return "enhancement"; }
		if(inside.includes("vitality"))    { return "vitality"; }
		if(inside.includes("luck"))        { return "luck"; }
	}
	if(/\binsightful\b/i.test(eff_Str)) { return "insightful"; }
	if(/\bquality\b/i.test(eff_Str))    { return "quality"; }
	if(/\bprofane\b/i.test(eff_Str))    { return "profane"; }
	if(/\bsacred\b/i.test(eff_Str))     { return "sacred"; }
	if(/\bexceptional\b/i.test(eff_Str)){ return "exceptional"; }
	return "enhancement";
}

function resolve_Gear_Planner_Slot_Type(tt_Rec, item_Type_Fallback, dp_Rec = null)
{
	const s = String((tt_Rec && tt_Rec.s) || "").trim();
	const t = String((tt_Rec && tt_Rec.t) || item_Type_Fallback || "").trim();
	const armor_Types = ["Light Armor", "Medium Armor", "Heavy Armor", "Clothing", "Docent"];
	if(armor_Types.includes(t)) { return { slot_Group: "Armor", armor_Sub: t }; }
	if(s === "Head" || t === "Helm")         { return { slot_Group: "Helm", armor_Sub: "" }; }
	if(s === "Eye" || t === "Goggles")       { return { slot_Group: "Goggles", armor_Sub: "" }; }
	if(s === "Neck" || t === "Necklace")     { return { slot_Group: "Necklace", armor_Sub: "" }; }
	if(s === "Trinket" || t === "Trinket")   { return { slot_Group: "Trinket", armor_Sub: "" }; }
	if(s === "Back" || t === "Cloak")        { return { slot_Group: "Cloak", armor_Sub: "" }; }
	if(s === "Waist" || t === "Belt")        { return { slot_Group: "Belt", armor_Sub: "" }; }
	if(s === "Finger" || t === "Ring")       { return { slot_Group: "Ring", armor_Sub: "" }; }
	if(s === "Hand" || t === "Gloves")       { return { slot_Group: "Gloves", armor_Sub: "" }; }
	if(s === "Feet" || t === "Boots")        { return { slot_Group: "Boots", armor_Sub: "" }; }
	if(s === "Wrist" || t === "Bracers")     { return { slot_Group: "Bracers", armor_Sub: "" }; }
	if(dp_Rec && dp_Rec.slot)
	{
		if(dp_Rec.slot === "Armor")
		{
			const a_Map = { Cloth: "Clothing", Light: "Light Armor", Medium: "Medium Armor", Heavy: "Heavy Armor", Docent: "Docent" };
			const a_Sub = (dp_Rec.a && a_Map[String(dp_Rec.a.aType || "")]) || "Clothing";
			return { slot_Group: "Armor", armor_Sub: a_Sub };
		}
		const dp_Slot_Map = { Head: "Helm", Eye: "Goggles", Neck: "Necklace", Trinket: "Trinket", Cloak: "Cloak", Waist: "Belt", Finger: "Ring", Hand: "Gloves", Feet: "Boots", Wrist: "Bracers" };
		if(dp_Slot_Map[dp_Rec.slot]) { return { slot_Group: dp_Slot_Map[dp_Rec.slot], armor_Sub: "" }; }
	}
	return null;
}

function _resolve_DDO_Set_Bonus_Record(set_Id_Or_Name)
{
	if(!set_Id_Or_Name || typeof DDO_SET_BONUSES === "undefined" || !DDO_SET_BONUSES) { return null; }
	if(DDO_SET_BONUSES[set_Id_Or_Name]) { return { id: set_Id_Or_Name, rec: DDO_SET_BONUSES[set_Id_Or_Name] }; }
	const by_Name = (typeof globalThis !== "undefined" && globalThis.DDO_SET_BONUS_BY_NAME) ? globalThis.DDO_SET_BONUS_BY_NAME : null;
	if(by_Name)
	{
		const norm = String(set_Id_Or_Name).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
		const id = by_Name[norm] || by_Name[norm.replace(/\s+set$/i, "")];
		if(id && DDO_SET_BONUSES[id]) { return { id: id, rec: DDO_SET_BONUSES[id] }; }
	}
	return null;
}

function _get_Active_Set_Tier_Stats(set_Id_Or_Name, piece_Count)
{
	const found = _resolve_DDO_Set_Bonus_Record(set_Id_Or_Name);
	if(!found || !Array.isArray(found.rec.tiers)) { return { id: "", name: String(set_Id_Or_Name || ""), tier_P: 0, desc: "", stats: [] }; }
	let best = null;
	for(let i = 0; i < found.rec.tiers.length; i++)
	{
		const t = found.rec.tiers[i];
		if(t && Number(t.p || 0) <= piece_Count && (!best || Number(t.p || 0) > Number(best.p || 0)))
		{
			best = t;
		}
	}
	if(!best) { return { id: found.id, name: found.rec.name || set_Id_Or_Name, tier_P: 0, desc: "", stats: [] }; }
	return { id: found.id, name: found.rec.name || set_Id_Or_Name, tier_P: Number(best.p || 0), desc: String(best.d || ""), stats: Array.isArray(best.s) ? best.s : [] };
}

function build_Gear_Planner_Catalog()
{
	const tt_Ready = (typeof ITEM_TOOLTIPS !== "undefined" && Boolean(ITEM_TOOLTIPS));
	const legacy_Ready = (typeof DAT_LEGACY_ITEM_PROFILES !== "undefined" && Boolean(DAT_LEGACY_ITEM_PROFILES));
	if(_gp_Catalog_Cache && _gp_Catalog_TT_Ready === tt_Ready && _gp_Catalog_Legacy_Ready === legacy_Ready) { return _gp_Catalog_Cache; }
	const list = [];
	const by_Key = new Map();
	const tt_Map = tt_Ready ? ITEM_TOOLTIPS : {};
	const prof_Map = (typeof DAT_ITEM_PROFILES !== "undefined" && DAT_ITEM_PROFILES) ? DAT_ITEM_PROFILES : {};
	if(typeof ITEMS_BY_ID === "undefined" || !(ITEMS_BY_ID instanceof Map)) { return list; }

	const ingest_Item = (item_Key, reg, dp, is_Legacy_Source) =>
	{
		if(by_Key.has(item_Key)) { return; }
		const tt = tt_Map[item_Key] || null;
		const meta = (typeof get_Dat_Item_Meta === "function") ? get_Dat_Item_Meta(item_Key) : null;
		const eff_Src = (tt && Array.isArray(tt.e) && tt.e.length > 0) ? tt.e : (dp && Array.isArray(dp.eff) ? dp.eff : []);
		if(!eff_Src || eff_Src.length === 0)
		{
			if(!dp || ((!Array.isArray(dp.st) || dp.st.length === 0) && (!Array.isArray(dp.sets) || dp.sets.length === 0))) { return; }
		}
		const slot_Info = resolve_Gear_Planner_Slot_Type(tt, reg ? reg.type : "", dp);
		if(!slot_Info) { return; }
		const ml = Math.max(1, Number((dp && dp.ml) || (reg && reg.ml) || 1));
		const item_Name = (reg && reg.name) || (dp && dp.name) || item_Key.replace(/^Item:/, "").replace(/_/g, " ");
		const item_Link = (reg && reg.link) || ("https://ddowiki.com/page/" + encodeURIComponent(item_Name.replace(/\s+/g, "_")));

		const bonuses = []; // [{ stat, stat_Idx, channel, ch_Slot, val }]
		const seen_Stat_Ch = new Set();
		const sets = [];
		const set_Ids = [];
		let aug_Count = 0;

		// Prefer authoritative Item_SetBonus_1/2 IDs first
		if(dp && Array.isArray(dp.sets))
		{
			for(let si = 0; si < dp.sets.length; si++)
			{
				const sid = String(dp.sets[si] || "");
				if(!sid || set_Ids.includes(sid)) { continue; }
				set_Ids.push(sid);
				const found = _resolve_DDO_Set_Bonus_Record(sid);
				const s_Name = (found && found.rec && found.rec.name) ? found.rec.name : sid;
				if(!sets.includes(s_Name)) { sets.push(s_Name); }
			}
		}

		for(let i = 0; i < eff_Src.length; i++)
		{
			const eff = String(eff_Src[i] || "").trim();
			if(!eff) { continue; }
			if(/Augment Slot/i.test(eff)) { aug_Count++; continue; }
			const m_Set = eff.match(/^Set:\s*(.+)$/i);
			if(m_Set)
			{
				const s_Name = m_Set[1].trim();
				if(s_Name && !sets.includes(s_Name)) { sets.push(s_Name); }
				const found = _resolve_DDO_Set_Bonus_Record(s_Name);
				if(found && !set_Ids.includes(found.id)) { set_Ids.push(found.id); }
				continue;
			}
			const ch = parse_Gear_Item_Bonus_Channel(eff);
			for(let s = 0; s < GEAR_PLANNER_STAT_DEFS.length; s++)
			{
				const sd = GEAR_PLANNER_STAT_DEFS[s];
				for(let p = 0; p < sd.patterns.length; p++)
				{
					const m = eff.match(sd.patterns[p]);
					if(m)
					{
						const val = m[1] ? Number(m[1]) : 1;
						if(val > 0)
						{
							const ch_Idx = _GP_CHANNEL_TO_IDX.get(ch) ?? 0;
							const sc_Key = sd.key + "|" + ch;
							seen_Stat_Ch.add(sc_Key);
							bonuses.push({ stat: sd.key, stat_Idx: s, channel: ch, ch_Slot: s * _GP_NUM_CH + ch_Idx, val: val });
						}
						break;
					}
				}
			}
		}

		// Supplement any structured stat tuples decoded straight from game data that tooltip regex missed
		if(dp && Array.isArray(dp.st))
		{
			for(let ti = 0; ti < dp.st.length; ti++)
			{
				const tup = dp.st[ti];
				if(!Array.isArray(tup) || tup.length < 3) { continue; }
				const st_K = String(tup[0]), ch_K = String(tup[1]), val_K = Number(tup[2] || 0);
				if(val_K <= 0) { continue; }
				const sc_Key = st_K + "|" + ch_K;
				if(seen_Stat_Ch.has(sc_Key)) { continue; }
				const sd = GEAR_PLANNER_STAT_DEF_MAP.get(st_K);
				if(!sd) { continue; }
				const ch_Idx = _GP_CHANNEL_TO_IDX.get(ch_K) ?? 0;
				seen_Stat_Ch.add(sc_Key);
				bonuses.push({ stat: st_K, stat_Idx: sd._idx, channel: ch_K, ch_Slot: sd._idx * _GP_NUM_CH + ch_Idx, val: val_K });
			}
		}
		if(aug_Count === 0 && dp && Array.isArray(dp.augs)) { aug_Count = dp.augs.length; }

		const debuffs = (typeof detect_Debuff_Channels_On_Item_Effects === "function")
			? detect_Debuff_Channels_On_Item_Effects(eff_Src)
			: [];
		const debuff_Indices = [];
		for(let di = 0; di < debuffs.length; di++)
		{
			const idx_D = _GP_DEBUFF_ID_TO_IDX.get(debuffs[di]);
			if(idx_D !== undefined) { debuff_Indices.push(idx_D); }
		}
		if(bonuses.length === 0 && sets.length === 0 && debuffs.length === 0) { return; }

		// Resolve source quest metadata
		const sources = [];
		let is_Raid_Only = is_Legacy_Source ? Boolean(dp && dp.raid) : true;
		const packs = new Set();
		const r_IDs = (reg && Array.isArray(reg.row_IDs)) ? reg.row_IDs : [];
		if(!is_Legacy_Source)
		{
			for(let r = 0; r < r_IDs.length; r++)
			{
				const idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(r_IDs[r]) : -1;
				if(idx < 0 || !table_Body_Array[idx]) { continue; }
				const row = table_Body_Array[idx];
				if(row.adventure_Type !== "Raid") { is_Raid_Only = false; }
				if(row.adventure_Pack) { packs.add(String(row.adventure_Pack)); }
				sources.push({
					row_ID: r_IDs[r],
					name: row.adventure_Name,
					tier: row.adventure_Tier,
					level: row.level,
					pack: row.adventure_Pack || "Free to Play",
					is_Raid: row.adventure_Type === "Raid",
					wt: Number(row.total_Weight_Over_Time || 0)
				});
			}
			if(sources.length === 0) { is_Raid_Only = Boolean(dp && dp.raid); }
		}
		if(dp && dp.pack && packs.size === 0) { packs.add(String(dp.pack)); }

		const rec_Obj = {
			key: item_Key,
			name: item_Name,
			link: item_Link,
			ml: ml,
			slot_Group: slot_Info.slot_Group,
			armor_Sub: slot_Info.armor_Sub,
			binding: (tt && tt.b) || (dp && dp.bind) || "",
			effects: eff_Src,
			bonuses: bonuses,
			debuffs: debuffs,
			debuff_Indices: debuff_Indices,
			sets: sets,
			set_Ids: set_Ids,
			is_Minor_Artifact: Boolean(meta && meta.ma),
			aug_Count: aug_Count,
			sources: sources,
			packs: Array.from(packs),
			is_Raid_Only: is_Raid_Only,
			is_Legacy: Boolean(is_Legacy_Source || (dp && dp.legacy)),
			ml_Est: Boolean(dp && dp.mlEst),
			ml_Src: (dp && dp.mlSrc) || "",
			ml_Note: (dp && dp.mlNote) || "",
			no_ML: Boolean(dp && dp.noMl),
			drop_Src: (dp && dp.drop) || "",
			upd: (dp && dp.upd) || "",
			pool: (dp && dp.pool) || "",
			pack: (dp && dp.pack) || ""
		};
		list.push(rec_Obj);
		by_Key.set(item_Key, rec_Obj);
	};

	ITEMS_BY_ID.forEach((reg, item_Key) =>
	{
		ingest_Item(item_Key, reg, prof_Map[item_Key] || null, false);
	});
	// Include expanded active multi-weapon/shield pool items from DAT_ITEM_PROFILES
	const prof_Keys = Object.keys(prof_Map);
	for(let i = 0; i < prof_Keys.length; i++)
	{
		const pk = prof_Keys[i];
		if(!by_Key.has(pk)) { ingest_Item(pk, null, prof_Map[pk], false); }
	}
	// Include lazy-loaded retired & classic bank gear when loaded
	if(legacy_Ready)
	{
		const leg_Map = DAT_LEGACY_ITEM_PROFILES;
		const leg_Keys = Object.keys(leg_Map);
		for(let i = 0; i < leg_Keys.length; i++)
		{
			const lk = leg_Keys[i];
			if(!by_Key.has(lk)) { ingest_Item(lk, null, leg_Map[lk], true); }
		}
	}

	_gp_Catalog_Cache = list;
	_gp_Catalog_By_Key = by_Key;
	_gp_Catalog_TT_Ready = tt_Ready;
	_gp_Catalog_Legacy_Ready = legacy_Ready;
	return list;
}

function get_Unowned_Packs_Set_For_Gear_Planner()
{
	const unowned = new Set();
	if(typeof adventure_Pack_Name_To_Checkbox_Element_Map !== "undefined" && adventure_Pack_Name_To_Checkbox_Element_Map instanceof Map)
	{
		adventure_Pack_Name_To_Checkbox_Element_Map.forEach((cb, pack_Name) =>
		{
			if(cb && cb.checked) { unowned.add(String(pack_Name)); }
		});
	}
	return unowned;
}

function _compute_GP_Debuff_And_Fort_Context(role_Key)
{
	const is_Caster = (role_Key === "caster" || role_Key === "divine");
	const st = (typeof ddo_Party_Debuff_State !== "undefined" && ddo_Party_Debuff_State)
		? ddo_Party_Debuff_State
		: { preset: "solo", scenario_Mode: "questing", trash_Weight_Pct: 70, channels: {} };
	const scen = (typeof DDO_SCENARIO_WEIGHT_MODES !== "undefined" && DDO_SCENARIO_WEIGHT_MODES[st.scenario_Mode])
		? DDO_SCENARIO_WEIGHT_MODES[st.scenario_Mode]
		: { trash_Pct: 70, target_Fort: 65, target_PRR: 30, target_MRR: 25 };
	const trash_Wt = Math.max(0, Math.min(1, Number(st.trash_Weight_Pct !== undefined ? st.trash_Weight_Pct : scen.trash_Pct) / 100.0));
	const boss_Wt = 1.0 - trash_Wt;

	// Base marginal DPS % when completely uncovered (Solo) for each item-applicable debuff channel
	const base_Solo_Pct = {
		vulnerable:        is_Caster ? (trash_Wt * 2.5 + boss_Wt * 15.8) : (trash_Wt * 2.5 + boss_Wt * 15.8),
		elem_vuln:         is_Caster ? (trash_Wt * 2.5 + boss_Wt * 14.0) : (trash_Wt * 0.5 + boss_Wt * 2.5),
		dust:              is_Caster ? 0.5 : (trash_Wt * 18.0 + boss_Wt * 28.0),
		ash:               is_Caster ? (trash_Wt * 12.0 + boss_Wt * 18.0) : (trash_Wt * 1.0 + boss_Wt * 2.0),
		ooze:              trash_Wt * 6.0 + boss_Wt * 7.5,
		shattered_device:  trash_Wt * 6.0 + boss_Wt * 7.5,
		armor_destruction: is_Caster ? 0.0 : (trash_Wt * 2.0 + boss_Wt * 9.3),
		improved_sunder:   is_Caster ? 0.0 : (trash_Wt * 5.0 + boss_Wt * 14.5),
		sneak_enable:      is_Caster ? 0.0 : (trash_Wt * 11.0 + boss_Wt * 16.0)
	};

	// If live Rotation V2 Sensitivity weights are active, use exact finite-difference % DPS gains!
	const rot_W = (gear_Planner_State.use_Rotation_Weights && gear_Planner_State.rotation_Weights) ? gear_Planner_State.rotation_Weights : null;
	const rot_Debuff_Map = new Map();
	if(rot_W && Array.isArray(rot_W.debuff_Values))
	{
		for(let i = 0; i < rot_W.debuff_Values.length; i++)
		{
			rot_Debuff_Map.set(rot_W.debuff_Values[i].id, rot_W.debuff_Values[i]);
		}
	}

	const debuff_Score_Arr = new Float64Array(_GP_NUM_DEBUFFS);
	const debuff_Uncov_Arr = new Float64Array(_GP_NUM_DEBUFFS);
	for(let i = 0; i < _GP_NUM_DEBUFFS; i++)
	{
		const cid = _GP_DEBUFF_IDS[i];
		const rec = (st.channels && st.channels[cid]) || { party_Trash_Pct: 0, party_Boss_Pct: 0, self_Applies: false };
		const p_Trash = Math.max(0, Math.min(1, Number(rec.party_Trash_Pct || 0) / 100.0));
		const p_Boss  = Math.max(0, Math.min(1, Number(rec.party_Boss_Pct  || 0) / 100.0));
		const uncov = trash_Wt * (1.0 - p_Trash) + boss_Wt * (1.0 - p_Boss);
		debuff_Uncov_Arr[i] = uncov;

		let gain_Pct = 0;
		if(rot_Debuff_Map.has(cid))
		{
			gain_Pct = Math.max(0, Number(rot_Debuff_Map.get(cid).gain_Pct || 0));
		}
		else
		{
			gain_Pct = (base_Solo_Pct[cid] || 0) * uncov;
		}
		// If user already manually checked "Self Applies" (e.g. via weapon/filigree/class ability), don't double-value it on armor/jewelry
		if(rec.self_Applies) { gain_Pct *= 0.15; }
		// 1% DPS ~ 2.4 gear planner points (so +10% debuff = +24 pts, comparable to a strong top stat or set piece!)
		debuff_Score_Arr[i] = gain_Pct * 2.4;
	}

	// Dynamic Fortification-Bypass Overcap Pruning!
	const p_Fort_Shred_At = (cid, max_Shred) =>
	{
		const rec = (st.channels && st.channels[cid]) || {};
		const p_Blend = trash_Wt * (Number(rec.party_Trash_Pct || 0) / 100.0) + boss_Wt * (Number(rec.party_Boss_Pct || 0) / 100.0);
		return max_Shred * Math.max(p_Blend, rec.self_Applies ? 0.80 : 0);
	};
	const party_Fort_Shred = Math.round(
		p_Fort_Shred_At("armor_destruction", 15)
		+ p_Fort_Shred_At("improved_sunder", 25)
		+ p_Fort_Shred_At("jade_strike", 25)
		+ p_Fort_Shred_At("condemnation", 35)
	);
	const build_Base_BP = (typeof combat_Calc_State !== "undefined" && combat_Calc_State && !is_Caster)
		? Math.min(50, Math.max(0, Number(combat_Calc_State.fort_Bypass || 0) * 0.5))
		: 25;
	const target_Fort = Number(scen.target_Fort || 65);
	const remaining_Fort = Math.max(0, Math.round(target_Fort - party_Fort_Shred - build_Base_BP));
	// Scale Armor-Piercing weight smoothly from 1.0 (when >=35% Fort remains) down to 0.08 (when completely over-capped by party shreds!)
	const fort_Overcap_Factor = is_Caster ? 0.0 : Math.max(0.08, Math.min(1.0, remaining_Fort / 35.0));

	return {
		is_Caster: is_Caster,
		trash_Wt: trash_Wt,
		boss_Wt: boss_Wt,
		scen: scen,
		debuff_Score_Arr: debuff_Score_Arr,
		debuff_Uncov_Arr: debuff_Uncov_Arr,
		party_Fort_Shred: party_Fort_Shred,
		target_Fort: target_Fort,
		remaining_Fort: remaining_Fort,
		fort_Overcap_Factor: fort_Overcap_Factor,
		rot_W: rot_W
	};
}

function evaluate_Gear_Loadout(slot_Items, selected_Stats, stat_Def_Map, prefer_Obtained, target_Set, db_Ctx_Opt)
{
	// Exact DDO channel-stacking evaluation across all 12 equipped slots:
	// Same (stat, channel) keeps ONLY max(val); different channels (Enh + Ins + Qual + Profane + Artifact...) stack additively!
	// Active Set Bonuses from DDO_SET_BONUSES merge directly into channel_Max so Artifact/Profane/Sacred bonuses never double-count!
	// Same debuff channel across items is counted ONCE (collision-aware)!
	const channel_Max = new Map(); // "stat|channel" -> maxVal
	const set_Counts = new Map();  // setName -> count
	const equipped_Debuffs = new Set();
	let aug_Total = 0;
	let obtained_Bonus = 0;
	let ml_Quality = 0;
	let artifact_Count = 0;

	for(let i = 0; i < slot_Items.length; i++)
	{
		const it = slot_Items[i];
		if(!it) { continue; }
		aug_Total += it.aug_Count;
		ml_Quality += it.ml * 0.08;
		if(it.is_Minor_Artifact) { artifact_Count++; }
		const reg = ITEMS_BY_ID.get(it.key);
		const is_Leg_Owned = it.is_Legacy && typeof is_Legacy_Item_Owned === "function" && is_Legacy_Item_Owned(it.key);
		if(prefer_Obtained && ((reg && reg.obtained) || is_Leg_Owned)) { obtained_Bonus += 4.5; }
		for(let b = 0; b < it.bonuses.length; b++)
		{
			const bn = it.bonuses[b];
			if(!selected_Stats.has(bn.stat)) { continue; }
			const ck = bn.stat + "|" + bn.channel;
			if(bn.val > (channel_Max.get(ck) || 0))
			{
				channel_Max.set(ck, bn.val);
			}
		}
		if(Array.isArray(it.debuffs))
		{
			for(let di = 0; di < it.debuffs.length; di++) { equipped_Debuffs.add(it.debuffs[di]); }
		}
		const s_List = (Array.isArray(it.sets) && it.sets.length > 0) ? it.sets : [];
		for(let s = 0; s < s_List.length; s++)
		{
			const sn = s_List[s];
			set_Counts.set(sn, (set_Counts.get(sn) || 0) + 1);
		}
	}

	const db_Ctx = db_Ctx_Opt || _compute_GP_Debuff_And_Fort_Context(gear_Planner_State.role);
	const rot_Scale_Map = (db_Ctx.rot_W && db_Ctx.rot_W.gear_Stat_Scale_Map) ? db_Ctx.rot_W.gear_Stat_Scale_Map : null;

	// Merge real DDO Set Bonus stats into channel_Max BEFORE summing stat_Score!
	let set_Score = 0;
	const active_Sets = [];
	set_Counts.forEach((cnt, sn) =>
	{
		const is_Tgt = Boolean(target_Set && sn === target_Set);
		if(cnt >= 2)
		{
			const tier_Info = _get_Active_Set_Tier_Stats(sn, cnt);
			let matched_Real_Stats = 0;
			if(tier_Info.tier_P > 0 && Array.isArray(tier_Info.stats) && tier_Info.stats.length > 0)
			{
				for(let ti = 0; ti < tier_Info.stats.length; ti++)
				{
					const tup = tier_Info.stats[ti];
					const st = String(tup[0]), ch = String(tup[1]), val = Number(tup[2] || 0);
					if(val <= 0 || !selected_Stats.has(st)) { continue; }
					const ck = st + "|" + ch;
					if(val > (channel_Max.get(ck) || 0)) { channel_Max.set(ck, val); }
					matched_Real_Stats++;
				}
			}
			// Small bonus for exotic non-numeric set procs (or fallback when set is missing from DDO_SET_BONUSES)
			const exotic_Tiebreak = tier_Info.tier_P > 0 ? (matched_Real_Stats > 0 ? 6 : 18) : 0;
			set_Score += exotic_Tiebreak + (is_Tgt ? 36 * cnt : 0);
			active_Sets.push({ name: tier_Info.name || sn, id: tier_Info.id || "", count: cnt, tier_P: tier_Info.tier_P, desc: tier_Info.desc || "", is_Target: is_Tgt });
		}
		else if(is_Tgt && cnt === 1)
		{
			set_Score += 14;
		}
	});
	active_Sets.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

	const stat_Totals = new Map(); // stat -> { total, channels: { ch: val } }
	let stat_Score = 0;
	channel_Max.forEach((val, ck) =>
	{
		const parts = ck.split("|");
		const st = parts[0], ch = parts[1];
		const sd = stat_Def_Map.get(st);
		if(!sd) { return; }
		if(!stat_Totals.has(st)) { stat_Totals.set(st, { total: 0, channels: {} }); }
		const rec = stat_Totals.get(st);
		rec.total += val;
		rec.channels[ch] = val;
		let mult = sd.scale * (sd.weight / 10.0);
		if(rot_Scale_Map && Number.isFinite(Number(rot_Scale_Map[st])))
		{
			mult = Math.max(0.05, Number(rot_Scale_Map[st]));
		}
		else if(st === "armor_pierce")
		{
			mult *= db_Ctx.fort_Overcap_Factor;
		}
		stat_Score += val * mult;
	});

	let debuff_Score = 0;
	equipped_Debuffs.forEach(cid =>
	{
		const idx_D = _GP_DEBUFF_ID_TO_IDX.get(cid);
		if(idx_D !== undefined) { debuff_Score += db_Ctx.debuff_Score_Arr[idx_D]; }
	});

	// Reward broad priority-stat coverage so the solver doesn't ignore key stats like Fortification or Speed
	const coverage_Bonus = stat_Totals.size * 7.5;

	return {
		score: stat_Score + debuff_Score + coverage_Bonus + set_Score + aug_Total * 0.9 + obtained_Bonus + ml_Quality,
		stat_Totals: stat_Totals,
		equipped_Debuffs: Array.from(equipped_Debuffs),
		debuff_Score: Number(debuff_Score.toFixed(1)),
		active_Sets: active_Sets,
		aug_Total: aug_Total,
		artifact_Count: artifact_Count,
		artifact_Warning: artifact_Count > 1 ? ("⚠ " + artifact_Count + " Minor Artifacts locked — DDO only allows 1 equipped Minor Artifact!") : ""
	};
}

function solve_Optimal_Gear_Loadout()
{
	const catalog = build_Gear_Planner_Catalog();
	const unowned_Packs = gear_Planner_State.owned_Packs_Only ? get_Unowned_Packs_Set_For_Gear_Planner() : new Set();
	const min_ML = Math.max(1, Math.min(36, Number(gear_Planner_State.min_ML || 1)));
	const max_ML = Math.max(min_ML, Math.min(36, Number(gear_Planner_State.max_ML || 36)));
	const sel_Stats = gear_Planner_State.selected_Stats;
	const stat_Def_Map = GEAR_PLANNER_STAT_DEF_MAP;
	const prefer_Obt = Boolean(gear_Planner_State.prefer_Obtained);
	const target_Set = gear_Planner_State.target_Set || "";

	// Flat selected-stat weight table for O(1) numeric coordinate descent (zero Map/string allocs per candidate!)
	// Incorporates Dynamic Fortification-Overcap Pruning + Live Rotation V2 Marginal DPS Weights (when enabled)!
	const db_Ctx = _compute_GP_Debuff_And_Fort_Context(gear_Planner_State.role);
	const rot_Scale_Map = (db_Ctx.rot_W && db_Ctx.rot_W.gear_Stat_Scale_Map) ? db_Ctx.rot_W.gear_Stat_Scale_Map : null;
	const sel_Stat_Mask = new Uint8Array(_GP_NUM_STATS);
	const stat_Mult = new Float64Array(_GP_NUM_STATS);
	for(let s = 0; s < _GP_NUM_STATS; s++)
	{
		const sd = GEAR_PLANNER_STAT_DEFS[s];
		if(sel_Stats.has(sd.key))
		{
			sel_Stat_Mask[s] = 1;
			let m = sd.scale * (sd.weight / 10.0);
			if(rot_Scale_Map && Number.isFinite(Number(rot_Scale_Map[sd.key])))
			{
				// Blend exact marginal Rotation V2 sensitivity with base defensive/utility scaling
				m = Math.max(0.05, Number(rot_Scale_Map[sd.key]));
			}
			else if(sd.key === "armor_pierce")
			{
				m *= db_Ctx.fort_Overcap_Factor;
			}
			stat_Mult[s] = m;
		}
	}
	const debuff_Score_Arr = db_Ctx.debuff_Score_Arr;

	// Filter candidate pool & group by slot
	const pool_By_Group = new Map();
	const all_Sets_In_Range = new Map();
	for(let i = 0; i < catalog.length; i++)
	{
		const it = catalog[i];
		if(it.ml < min_ML || it.ml > max_ML) { continue; }
		if(it.is_Legacy && !gear_Planner_State.include_Legacy) { continue; }
		if(it.is_Legacy && gear_Planner_State.legacy_Owned_Only && !(typeof is_Legacy_Item_Owned === "function" && is_Legacy_Item_Owned(it.key))) { continue; }
		if(!it.is_Legacy && gear_Planner_State.exclude_Raids && it.is_Raid_Only) { continue; }
		if(it.slot_Group === "Armor" && gear_Planner_State.armor_Filter !== "any" && it.armor_Sub !== gear_Planner_State.armor_Filter) { continue; }
		if(!it.is_Legacy && gear_Planner_State.owned_Packs_Only && it.packs.length > 0 && it.packs.every(pk => unowned_Packs.has(pk))) { continue; }
		if(!pool_By_Group.has(it.slot_Group)) { pool_By_Group.set(it.slot_Group, []); }
		pool_By_Group.get(it.slot_Group).push(it);
		for(let s = 0; s < it.sets.length; s++)
		{
			all_Sets_In_Range.set(it.sets[s], (all_Sets_In_Range.get(it.sets[s]) || 0) + 1);
		}
	}

	// Pre-rank top candidates per slot group (Schwartzian precomputed scores!)
	const top_By_Group = new Map();
	pool_By_Group.forEach((arr, grp) =>
	{
		const keyed = new Array(arr.length);
		for(let i = 0; i < arr.length; i++)
		{
			const it = arr[i];
			let sc = it.aug_Count * 0.8 + it.ml * 0.1;
			for(let b = 0; b < it.bonuses.length; b++)
			{
				const bn = it.bonuses[b];
				if(sel_Stat_Mask[bn.stat_Idx]) { sc += bn.val * stat_Mult[bn.stat_Idx]; }
			}
			if(it.debuff_Indices && it.debuff_Indices.length > 0)
			{
				for(let di = 0; di < it.debuff_Indices.length; di++) { sc += debuff_Score_Arr[it.debuff_Indices[di]]; }
			}
			if(target_Set && it.sets.indexOf(target_Set) >= 0) { sc += 45; }
			else if(it.sets.length > 0) { sc += 9; }
			keyed[i] = { it: it, sc: sc };
		}
		keyed.sort((a, b) => b.sc - a.sc);
		const lim = Math.min(42, keyed.length);
		const top = new Array(lim);
		for(let i = 0; i < lim; i++) { top[i] = keyed[i].it; }
		top_By_Group.set(grp, top);
	});

	const by_Key = _gp_Catalog_By_Key || new Map(catalog.map(it => [it.key, it]));
	const slot_Items = new Array(GEAR_PLANNER_SLOTS.length).fill(null);
	const slot_Locked = new Array(GEAR_PLANNER_SLOTS.length).fill(false);

	// 1. Apply any user-locked slots first
	for(let s = 0; s < GEAR_PLANNER_SLOTS.length; s++)
	{
		const sk = GEAR_PLANNER_SLOTS[s].key;
		const lk = gear_Planner_State.locked_Slots[sk];
		if(lk && by_Key.has(lk))
		{
			slot_Items[s] = by_Key.get(lk);
			slot_Locked[s] = true;
		}
	}

	const set_Tier_Pts = (set_Name, cnt, is_Tgt) =>
	{
		if(cnt >= 2)
		{
			const ti = _get_Active_Set_Tier_Stats(set_Name, cnt);
			let real_Pts = 0;
			if(ti.tier_P > 0 && Array.isArray(ti.stats))
			{
				for(let k = 0; k < ti.stats.length; k++)
				{
					const tup = ti.stats[k];
					const sd = stat_Def_Map.get(String(tup[0]));
					if(!sd || !sel_Stat_Mask[sd._idx]) { continue; }
					real_Pts += Number(tup[2] || 0) * stat_Mult[sd._idx];
				}
			}
			const base_Proc = ti.tier_P > 0 ? (real_Pts > 0 ? 6 : 18) : 0;
			return real_Pts + base_Proc + (is_Tgt ? 36 * cnt : 0);
		}
		return (is_Tgt && cnt === 1) ? 14 : 0;
	};

	// Precompute per-item intrinsic bonus (aug + ml + obtained) once per solve
	const item_Base_Score = (it) =>
	{
		const reg = prefer_Obt ? ITEMS_BY_ID.get(it.key) : null;
		return it.aug_Count * 0.9 + it.ml * 0.08 + ((reg && reg.obtained) ? 4.5 : 0);
	};

	// 2. 3-pass stacking-aware coordinate descent using O(1) numeric 1-slot delta scoring (~100x faster!)
	const base_Ch_Max = new Float64Array(_GP_SLOT_STRIDE);
	const base_Stat_Cov = new Uint8Array(_GP_NUM_STATS);
	const base_Debuff_Cov = new Uint8Array(_GP_NUM_DEBUFFS);
	const touched_Ch = new Int32Array(32);
	const touched_St = new Int32Array(32);
	const cand_Ch_Delta = new Float64Array(_GP_SLOT_STRIDE);
	const cand_St_Added = new Uint8Array(_GP_NUM_STATS);
	const ring1_Idx = GEAR_PLANNER_SLOTS.findIndex(x => x.key === "Ring 1");
	const ring2_Idx = GEAR_PLANNER_SLOTS.findIndex(x => x.key === "Ring 2");

	for(let pass = 0; pass < 3; pass++)
	{
		let changed = false;
		for(let s = 0; s < GEAR_PLANNER_SLOTS.length; s++)
		{
			if(slot_Locked[s]) { continue; }
			const slot_Def = GEAR_PLANNER_SLOTS[s];
			const grp = slot_Def.key.startsWith("Ring") ? "Ring" : slot_Def.key;
			const cands = top_By_Group.get(grp) || [];
			if(cands.length === 0) { continue; }

			const other_Ring_Idx = (s === ring1_Idx) ? ring2_Idx : (s === ring2_Idx ? ring1_Idx : -1);
			const other_Ring_Key = (other_Ring_Idx >= 0 && slot_Items[other_Ring_Idx]) ? slot_Items[other_Ring_Idx].key : "";

			// Aggregate the OTHER 11 slots once into flat numeric arrays
			base_Ch_Max.fill(0);
			base_Stat_Cov.fill(0);
			base_Debuff_Cov.fill(0);
			// Enforce DDO's 1 Minor Artifact equipped limit!
			let other_Artifact_Count = 0;
			const base_Sets = new Map();
			for(let oi = 0; oi < slot_Items.length; oi++)
			{
				if(oi === s) { continue; }
				const oit = slot_Items[oi];
				if(!oit) { continue; }
				if(oit.is_Minor_Artifact) { other_Artifact_Count++; }
				const bns = oit.bonuses;
				for(let b = 0; b < bns.length; b++)
				{
					const bn = bns[b];
					if(!sel_Stat_Mask[bn.stat_Idx]) { continue; }
					if(bn.val > base_Ch_Max[bn.ch_Slot]) { base_Ch_Max[bn.ch_Slot] = bn.val; }
					base_Stat_Cov[bn.stat_Idx] = 1;
				}
				if(oit.debuff_Indices && oit.debuff_Indices.length > 0)
				{
					for(let di = 0; di < oit.debuff_Indices.length; di++) { base_Debuff_Cov[oit.debuff_Indices[di]] = 1; }
				}
				const sts = oit.sets;
				for(let si = 0; si < sts.length; si++)
				{
					base_Sets.set(sts[si], (base_Sets.get(sts[si]) || 0) + 1);
				}
			}

			const score_Cand_Delta = (cand) =>
			{
				if(!cand) { return -1e9; }
				let delta = item_Base_Score(cand);
				let tc = 0, ts = 0;
				const bns = cand.bonuses;
				for(let b = 0; b < bns.length; b++)
				{
					const bn = bns[b];
					const si = bn.stat_Idx;
					if(!sel_Stat_Mask[si]) { continue; }
					const cs = bn.ch_Slot;
					const cur_Max = Math.max(base_Ch_Max[cs], cand_Ch_Delta[cs]);
					if(bn.val > cur_Max)
					{
						delta += (bn.val - cur_Max) * stat_Mult[si];
						if(cand_Ch_Delta[cs] === 0 && tc < 32) { touched_Ch[tc++] = cs; }
						cand_Ch_Delta[cs] = bn.val;
					}
					if(!base_Stat_Cov[si] && !cand_St_Added[si])
					{
						cand_St_Added[si] = 1;
						if(ts < 32) { touched_St[ts++] = si; }
						delta += 7.5;
					}
				}
				for(let k = 0; k < tc; k++) { cand_Ch_Delta[touched_Ch[k]] = 0; }
				for(let k = 0; k < ts; k++) { cand_St_Added[touched_St[k]] = 0; }

				// Collision-aware item debuff scoring (0 marginal value if another equipped slot already covers this debuff!)
				if(cand.debuff_Indices && cand.debuff_Indices.length > 0)
				{
					for(let di = 0; di < cand.debuff_Indices.length; di++)
					{
						const d_Idx = cand.debuff_Indices[di];
						if(!base_Debuff_Cov[d_Idx]) { delta += debuff_Score_Arr[d_Idx]; }
					}
				}

				const sts = cand.sets;
				for(let si = 0; si < sts.length; si++)
				{
					const sn = sts[si];
					const prev_C = base_Sets.get(sn) || 0;
					const is_Tgt = Boolean(target_Set && sn === target_Set);
					delta += set_Tier_Pts(sn, prev_C + 1, is_Tgt) - set_Tier_Pts(sn, prev_C, is_Tgt);
				}
				return delta;
			};

			let best_Item = slot_Items[s];
			let best_Delta = best_Item ? score_Cand_Delta(best_Item) : -1e9;
			for(let c = 0; c < cands.length; c++)
			{
				const cand = cands[c];
				if(other_Ring_Key && cand.key === other_Ring_Key) { continue; }
				if(other_Artifact_Count >= 1 && cand.is_Minor_Artifact) { continue; }
				const d_Sc = score_Cand_Delta(cand);
				if(d_Sc > best_Delta + 1e-4)
				{
					best_Delta = d_Sc;
					best_Item = cand;
					changed = true;
				}
			}
			slot_Items[s] = best_Item;
		}
		if(!changed && pass >= 1) { break; }
	}

	const final_Eval = evaluate_Gear_Loadout(slot_Items, sel_Stats, stat_Def_Map, gear_Planner_State.prefer_Obtained, gear_Planner_State.target_Set, db_Ctx);
	if(typeof sync_Gear_Detected_Debuffs === "function") { sync_Gear_Detected_Debuffs(slot_Items); }
	const available_Sets = Array.from(all_Sets_In_Range.entries())
		.filter(e => e[1] >= 2)
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.map(e => ({ name: e[0], count: e[1] }));

	const res = {
		slot_Items: slot_Items,
		slot_Locked: slot_Locked,
		top_By_Group: top_By_Group,
		eval: final_Eval,
		db_Ctx: db_Ctx,
		available_Sets: available_Sets,
		pool_Count: Array.from(pool_By_Group.values()).reduce((sum, arr) => sum + arr.length, 0)
	};
	gear_Planner_State.last_Result = res;
	return res;
}

function apply_Rotation_Weights_To_Gear_Planner(sens_Obj)
{
	if(!sens_Obj) { return; }
	gear_Planner_State.rotation_Weights = sens_Obj;
	gear_Planner_State.use_Rotation_Weights = true;
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message("⚡ Applied live Rotation V2 marginal DPS weights (" + (sens_Obj.quest_Name || "Quest") + ") to 12-slot Gear Planner!", 3000);
	}
	render_Gear_Planner_Tab();
}

function toggle_Gear_Planner_Rotation_Weights(is_On)
{
	gear_Planner_State.use_Rotation_Weights = Boolean(is_On);
	if(gear_Planner_State.use_Rotation_Weights && !gear_Planner_State.rotation_Weights && typeof lazy_Pull_Rotation_Weights_Into_Gear_Planner === "function")
	{
		lazy_Pull_Rotation_Weights_Into_Gear_Planner(false);
		return;
	}
	render_Gear_Planner_Tab();
}

function get_Gear_Planner_State_For_Save()
{
	return {
		min_ML: gear_Planner_State.min_ML,
		max_ML: gear_Planner_State.max_ML,
		role: gear_Planner_State.role,
		armor_Filter: gear_Planner_State.armor_Filter,
		selected_Stats: Array.from(gear_Planner_State.selected_Stats || []),
		owned_Packs_Only: Boolean(gear_Planner_State.owned_Packs_Only),
		exclude_Raids: Boolean(gear_Planner_State.exclude_Raids),
		prefer_Obtained: Boolean(gear_Planner_State.prefer_Obtained),
		include_Legacy: Boolean(gear_Planner_State.include_Legacy),
		legacy_Owned_Only: Boolean(gear_Planner_State.legacy_Owned_Only),
		target_Set: String(gear_Planner_State.target_Set || ""),
		locked_Slots: Object.assign({}, gear_Planner_State.locked_Slots || {}),
		use_Rotation_Weights: Boolean(gear_Planner_State.use_Rotation_Weights)
	};
}

function restore_Gear_Planner_State_From_Save(saved)
{
	if(!saved || typeof saved !== "object") { return; }
	if(Number.isFinite(Number(saved.min_ML))) { gear_Planner_State.min_ML = Math.max(1, Math.min(36, Number(saved.min_ML))); }
	if(Number.isFinite(Number(saved.max_ML))) { gear_Planner_State.max_ML = Math.max(gear_Planner_State.min_ML, Math.min(36, Number(saved.max_ML))); }
	if(saved.role && GEAR_PLANNER_ROLE_PRESETS[saved.role]) { gear_Planner_State.role = saved.role; }
	if(saved.armor_Filter) { gear_Planner_State.armor_Filter = String(saved.armor_Filter); }
	if(Array.isArray(saved.selected_Stats)) { gear_Planner_State.selected_Stats = new Set(saved.selected_Stats.map(String)); }
	if(saved.owned_Packs_Only !== undefined) { gear_Planner_State.owned_Packs_Only = Boolean(saved.owned_Packs_Only); }
	if(saved.exclude_Raids !== undefined) { gear_Planner_State.exclude_Raids = Boolean(saved.exclude_Raids); }
	if(saved.prefer_Obtained !== undefined) { gear_Planner_State.prefer_Obtained = Boolean(saved.prefer_Obtained); }
	if(saved.include_Legacy !== undefined) { gear_Planner_State.include_Legacy = Boolean(saved.include_Legacy); }
	if(saved.legacy_Owned_Only !== undefined) { gear_Planner_State.legacy_Owned_Only = Boolean(saved.legacy_Owned_Only); }
	if(saved.target_Set !== undefined) { gear_Planner_State.target_Set = String(saved.target_Set || ""); }
	if(saved.locked_Slots && typeof saved.locked_Slots === "object") { gear_Planner_State.locked_Slots = Object.assign({}, saved.locked_Slots); }
	if(saved.use_Rotation_Weights !== undefined) { gear_Planner_State.use_Rotation_Weights = Boolean(saved.use_Rotation_Weights); }
	gear_Planner_State.last_Result = null;
}

function apply_Gear_Planner_Role_Preset(role_Key)
{
	const pre = GEAR_PLANNER_ROLE_PRESETS[role_Key];
	if(!pre) { return; }
	gear_Planner_State.role = role_Key;
	gear_Planner_State.selected_Stats = new Set(pre.stats);
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	render_Gear_Planner_Tab();
}

function apply_Gear_Planner_ML_Preset(min_ML, max_ML)
{
	gear_Planner_State.min_ML = Number(min_ML);
	gear_Planner_State.max_ML = Number(max_ML);
	gear_Planner_State.target_Set = "";
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	render_Gear_Planner_Tab();
}

function toggle_Gear_Planner_Stat(stat_Key)
{
	if(gear_Planner_State.selected_Stats.has(stat_Key)) { gear_Planner_State.selected_Stats.delete(stat_Key); }
	else { gear_Planner_State.selected_Stats.add(stat_Key); }
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	render_Gear_Planner_Tab();
}

function on_Gear_Planner_Control_Changed()
{
	const min_El = document.getElementById("gp_Min_ML_Input");
	const max_El = document.getElementById("gp_Max_ML_Input");
	const arm_El = document.getElementById("gp_Armor_Select");
	const set_El = document.getElementById("gp_Target_Set_Select");
	const own_El = document.getElementById("gp_Owned_Packs_Cb");
	const rad_El = document.getElementById("gp_Exclude_Raids_Cb");
	const obt_El = document.getElementById("gp_Prefer_Obtained_Cb");
	if(min_El) { gear_Planner_State.min_ML = Math.max(1, Math.min(36, Number(min_El.value || 1))); }
	if(max_El) { gear_Planner_State.max_ML = Math.max(gear_Planner_State.min_ML, Math.min(36, Number(max_El.value || 36))); }
	if(arm_El) { gear_Planner_State.armor_Filter = arm_El.value || "any"; }
	if(set_El) { gear_Planner_State.target_Set = set_El.value || ""; }
	if(own_El) { gear_Planner_State.owned_Packs_Only = Boolean(own_El.checked); }
	if(rad_El) { gear_Planner_State.exclude_Raids = Boolean(rad_El.checked); }
	if(obt_El) { gear_Planner_State.prefer_Obtained = Boolean(obt_El.checked); }
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	render_Gear_Planner_Tab();
}

function lock_Gear_Planner_Slot_Item(slot_Key, item_Key)
{
	if(!item_Key) { delete gear_Planner_State.locked_Slots[slot_Key]; }
	else { gear_Planner_State.locked_Slots[slot_Key] = item_Key; }
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	render_Gear_Planner_Tab();
}

function clear_Gear_Planner_Slot_Locks()
{
	gear_Planner_State.locked_Slots = {};
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	render_Gear_Planner_Tab();
}

function toggle_Gear_Planner_Legacy_Items(is_On)
{
	gear_Planner_State.include_Legacy = Boolean(is_On);
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(gear_Planner_State.include_Legacy && typeof DAT_LEGACY_ITEM_PROFILES === "undefined" && typeof ensure_Lazy_Script_Group === "function")
	{
		if(!_gp_Legacy_Loading)
		{
			_gp_Legacy_Loading = true;
			ensure_Lazy_Script_Group("legacy_items").then(function()
			{
				_gp_Legacy_Loading = false;
				_gp_Catalog_Cache = null;
				render_Gear_Planner_Tab();
			}).catch(function(err)
			{
				_gp_Legacy_Loading = false;
				console.warn("Failed to load legacy items:", err);
				if(typeof show_Toast_Message === "function") { show_Toast_Message("Could not load Legacy / Bank Gear data."); }
			});
		}
		return;
	}
	_gp_Catalog_Cache = null;
	render_Gear_Planner_Tab();
}

function toggle_Gear_Planner_Legacy_Owned_Only(is_On)
{
	gear_Planner_State.legacy_Owned_Only = Boolean(is_On);
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	render_Gear_Planner_Tab();
}

function toggle_Gear_Planner_Legacy_Browser()
{
	gear_Planner_State.legacy_Browser_Open = !gear_Planner_State.legacy_Browser_Open;
	render_Gear_Planner_Tab();
}

function on_Gear_Planner_Legacy_Browser_Filter(field, val)
{
	if(field === "query") { gear_Planner_State.legacy_Browser_Query = String(val || ""); }
	else if(field === "slot") { gear_Planner_State.legacy_Browser_Slot = String(val || "all"); }
	render_Gear_Planner_Tab();
}

function _build_Legacy_Bank_Browser_HTML(min_ML, max_ML)
{
	if(!gear_Planner_State.include_Legacy || typeof DAT_LEGACY_ITEM_PROFILES === "undefined" || !DAT_LEGACY_ITEM_PROFILES) { return ""; }
	const owned_Cnt = (typeof owned_Legacy_Item_Keys !== "undefined" && owned_Legacy_Item_Keys) ? owned_Legacy_Item_Keys.size : 0;
	const leg_Keys = Object.keys(DAT_LEGACY_ITEM_PROFILES);
	const is_Open = Boolean(gear_Planner_State.legacy_Browser_Open);
	let html = "<div class = \"gp_Advisor_Card\" style = \"margin-top:8px;\">"
		+ "<div class = \"gp_Advisor_Title\" style = \"display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; cursor:pointer;\" onclick = \"toggle_Gear_Planner_Legacy_Browser()\">"
		+ "<span>🏦 Legacy &amp; Bank Gear Browser <span class = \"pl_Sub_Hint\">(" + leg_Keys.length.toLocaleString() + " retired/classic items · " + owned_Cnt + " marked in bank)</span></span>"
		+ "<span class = \"inline_Small_Button\">" + (is_Open ? "Hide ▲" : "Browse ▼") + "</span>"
		+ "</div>";
	if(!is_Open) { return html + "</div>"; }

	const q_Low = String(gear_Planner_State.legacy_Browser_Query || "").trim().toLowerCase();
	const slot_F = String(gear_Planner_State.legacy_Browser_Slot || "all");
	const owned_Only = Boolean(gear_Planner_State.legacy_Owned_Only);
	const hits = [];
	for(let i = 0; i < leg_Keys.length; i++)
	{
		const lk = leg_Keys[i];
		const dp = DAT_LEGACY_ITEM_PROFILES[lk];
		if(!dp) { continue; }
		const ml = Number(dp.ml || 1);
		if(ml < min_ML || ml > max_ML) { continue; }
		const is_Own = typeof is_Legacy_Item_Owned === "function" && is_Legacy_Item_Owned(lk);
		if(owned_Only && !is_Own) { continue; }
		if(slot_F !== "all" && String(dp.slot || "") !== slot_F) { continue; }
		const nm = String(dp.name || lk.replace(/^Item:/, "").replace(/_/g, " "));
		if(q_Low)
		{
			const hay = (nm + " " + (dp.drop || "") + " " + (dp.pack || "") + " " + (dp.pool || "") + " " + (Array.isArray(dp.eff) ? dp.eff.join(" ") : "")).toLowerCase();
			if(hay.indexOf(q_Low) < 0) { continue; }
		}
		hits.push({ key: lk, dp: dp, name: nm, ml: ml, is_Own: is_Own });
	}
	hits.sort((a, b) => (b.is_Own ? 1 : 0) - (a.is_Own ? 1 : 0) || b.ml - a.ml || a.name.localeCompare(b.name));

	const slots = ["all", "Weapon", "Shield", "Armor", "Head", "Eye", "Neck", "Trinket", "Cloak", "Waist", "Finger", "Hand", "Feet", "Wrist", "Rune Arm", "Quiver"];
	const slot_Opts = slots.map(sl => "<option value = \"" + sl + "\"" + (slot_F === sl ? " selected" : "") + ">" + (sl === "all" ? "All Slots" : sl) + "</option>").join("");

	html += "<div class = \"option_Row\" style = \"gap:6px; flex-wrap:wrap; margin:6px 0;\">"
		+ "<input type = \"text\" class = \"filter_Text_Input\" style = \"width:240px;\" placeholder = \"Search name, effect, drop source, pack…\" value = \"" + escape_HTML_Attribute(gear_Planner_State.legacy_Browser_Query || "") + "\" onchange = \"on_Gear_Planner_Legacy_Browser_Filter('query', this.value)\">"
		+ "<select onchange = \"on_Gear_Planner_Legacy_Browser_Filter('slot', this.value)\">" + slot_Opts + "</select>"
		+ "<span class = \"pl_Sub_Hint\">Showing " + Math.min(60, hits.length) + " of " + hits.length.toLocaleString() + " matches in ML " + min_ML + "–" + max_ML + (owned_Only ? " (Owned in Bank only)" : "") + "</span>"
		+ "</div>";

	if(hits.length === 0)
	{
		html += "<div class = \"pl_Sub_Hint\" style = \"padding:8px 0;\">No legacy items match the current ML range and filter.</div></div>";
		return html;
	}
	html += "<div class = \"history_Table_Wrap\" style = \"max-height:260px; overflow-y:auto;\"><table class = \"history_Table\">"
		+ "<thead><tr><th>Item</th><th>Slot</th><th>ML</th><th>Key Effects</th><th>Original Source</th><th>Bank</th></tr></thead><tbody>";
	for(let i = 0; i < Math.min(60, hits.length); i++)
	{
		const h = hits[i];
		const dp = h.dp;
		const safe_K = escape_HTML_Attribute(h.key).replace(/'/g, "\\'");
		const ml_Txt = dp.noMl ? "ML 1*" : (dp.mlEst ? ("~ML " + h.ml) : ("ML " + h.ml));
		const ml_Tip = dp.mlNote ? (" title = \"" + escape_HTML_Attribute(dp.mlNote) + "\"") : "";
		const eff_Str = (Array.isArray(dp.eff) ? dp.eff.slice(0, 3).join(" · ") : "");
		const src_Str = [dp.drop, dp.pack, dp.upd].filter(Boolean).slice(0, 2).join(" · ") || "Classic / Retired";
		const btn_Txt = h.is_Own ? "🏦 In Bank" : "+ In Bank";
		html += "<tr>"
			+ "<td><a href = \"" + escape_HTML_Attribute(dp.compUrl || "#") + "\" onclick = \"return handle_Item_Name_Click(event, '" + safe_K + "', '');\"><strong>" + escape_HTML_Attribute(h.name) + "</strong></a>" + (dp.pool ? (" <span class = \"gp_Pool_Badge\">" + escape_HTML_Attribute(dp.pool) + "</span>") : "") + "</td>"
			+ "<td>" + escape_HTML_Attribute(dp.slot || "") + "</td>"
			+ "<td style = \"text-align:center;\"" + ml_Tip + ">" + escape_HTML_Attribute(ml_Txt) + "</td>"
			+ "<td class = \"gp_Eff_Preview\">" + escape_HTML_Attribute(eff_Str) + "</td>"
			+ "<td class = \"pl_Sub_Hint\">" + escape_HTML_Attribute(src_Str) + "</td>"
			+ "<td style = \"white-space:nowrap;\"><button type = \"button\" class = \"inline_Small_Button" + (h.is_Own ? " primary_Action_Btn" : "") + "\" onclick = \"if(typeof set_Legacy_Item_Owned === 'function'){set_Legacy_Item_Owned('" + safe_K + "', " + (!h.is_Own) + ");}\">" + btn_Txt + "</button></td>"
			+ "</tr>";
	}
	html += "</tbody></table></div></div>";
	return html;
}

function wishlist_All_Missing_Gear_Planner_Items()
{
	const res = gear_Planner_State.last_Result;
	if(!res || !Array.isArray(res.slot_Items)) { return; }
	let added = 0;
	for(let i = 0; i < res.slot_Items.length; i++)
	{
		const it = res.slot_Items[i];
		if(!it || it.is_Legacy) { continue; }
		const reg = ITEMS_BY_ID.get(it.key);
		if(reg && reg.obtained) { continue; }
		if(typeof is_Item_Wishlisted === "function" && !is_Item_Wishlisted(it.key) && typeof toggle_Item_Wishlist === "function")
		{
			toggle_Item_Wishlist(it.key);
			added++;
		}
	}
	render_Gear_Planner_Tab();
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message(added > 0 ? ("★ Added " + added + " missing gearset item(s) to your Wishlist!") : "All missing items in this gearset are already Wishlisted.", 3000);
	}
}

function filter_Table_To_Gear_Planner_Quests()
{
	const res = gear_Planner_State.last_Result;
	if(!res || !Array.isArray(res.slot_Items)) { return; }
	const q_Names = new Set();
	for(let i = 0; i < res.slot_Items.length; i++)
	{
		const it = res.slot_Items[i];
		if(!it || it.is_Legacy) { continue; }
		const reg = ITEMS_BY_ID.get(it.key);
		if(reg && reg.obtained) { continue; }
		if(Array.isArray(it.sources) && it.sources.length > 0)
		{
			q_Names.add(it.sources[0].name);
		}
	}
	if(q_Names.size === 0)
	{
		if(typeof show_Toast_Message === "function") { show_Toast_Message("All recommended pieces are already marked Obtained!", 2600); }
		return;
	}
	if(typeof set_Gear_Planner_Quest_Filter === "function")
	{
		set_Gear_Planner_Quest_Filter(q_Names);
	}
	else if(typeof contains_Phrases_Input_Box_Element !== "undefined" && contains_Phrases_Input_Box_Element)
	{
		contains_Phrases_Input_Box_Element.value = Array.from(q_Names).join(", ");
		if(typeof filter_Table_Rows === "function") { filter_Table_Rows(); }
	}
	if(typeof close_Planners_Modal === "function") { close_Planners_Modal(); }
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message("Filtered table to " + q_Names.size + " drop quest(s) for your planned gearset.", 3200);
	}
}

function render_Gear_Planner_Tab()
{
	const host = document.getElementById("pl_Panel_gear_planner");
	if(!host) { return; }
	if(gear_Planner_State.include_Legacy && typeof DAT_LEGACY_ITEM_PROFILES === "undefined" && !_gp_Legacy_Loading && typeof ensure_Lazy_Script_Group === "function")
	{
		_gp_Legacy_Loading = true;
		ensure_Lazy_Script_Group("legacy_items").then(function()
		{
			_gp_Legacy_Loading = false;
			_gp_Catalog_Cache = null;
			render_Gear_Planner_Tab();
		}).catch(function() { _gp_Legacy_Loading = false; });
	}
	const res = solve_Optimal_Gear_Loadout();
	const ev = res.eval;
	const stat_Def_Map = GEAR_PLANNER_STAT_DEF_MAP;

	// 1. Controls Header (ML Presets, Role Presets, Armor, Target Set, Filters)
	const ml_Btns = GEAR_PLANNER_ML_PRESETS.map(p =>
	{
		const is_Act = gear_Planner_State.min_ML === p.min && gear_Planner_State.max_ML === p.max;
		return "<button type = \"button\" class = \"inline_Small_Button" + (is_Act ? " primary_Action_Btn" : "") + "\" onclick = \"apply_Gear_Planner_ML_Preset(" + p.min + ", " + p.max + ")\">" + escape_HTML_Attribute(p.label) + "</button>";
	}).join("");

	const role_Btns = Object.keys(GEAR_PLANNER_ROLE_PRESETS).map(rk =>
	{
		const is_Act = gear_Planner_State.role === rk;
		return "<button type = \"button\" class = \"inline_Small_Button" + (is_Act ? " primary_Action_Btn" : "") + "\" onclick = \"apply_Gear_Planner_Role_Preset('" + rk + "')\">" + escape_HTML_Attribute(GEAR_PLANNER_ROLE_PRESETS[rk].label) + "</button>";
	}).join("");

	const set_Opts = "<option value = \"\">Auto-Detect Best Set Synergy</option>" + res.available_Sets.slice(0, 60).map(s =>
		"<option value = \"" + escape_HTML_Attribute(s.name) + "\"" + (gear_Planner_State.target_Set === s.name ? " selected" : "") + ">" + escape_HTML_Attribute(s.name + " (" + s.count + " items)") + "</option>"
	).join("");

	const stat_Pills = GEAR_PLANNER_STAT_DEFS.map(sd =>
	{
		const on = gear_Planner_State.selected_Stats.has(sd.key);
		return "<button type = \"button\" class = \"gp_Stat_Pill" + (on ? " is_On" : "") + "\" onclick = \"toggle_Gear_Planner_Stat('" + sd.key + "')\">" + escape_HTML_Attribute(sd.label) + "</button>";
	}).join("");

	// 2. Stacked Stat Totals & Active Set Bonuses Summary
	const set_Badges = ev.active_Sets.length > 0
		? ev.active_Sets.map(s => "<span class = \"gp_Set_Pill" + (s.is_Target ? " is_Target" : "") + "\">✦ " + escape_HTML_Attribute(s.name) + " (" + s.count + "pc)</span>").join("")
		: "<span class = \"pl_Sub_Hint\">No 2+ piece set bonus active in this bracket</span>";

	const stat_Readout = [];
	gear_Planner_State.selected_Stats.forEach(sk =>
	{
		const sd = stat_Def_Map.get(sk);
		if(!sd) { return; }
		const rec = ev.stat_Totals.get(sk);
		if(rec && rec.total > 0)
		{
			const ch_Parts = Object.keys(rec.channels).map(c => c.slice(0, 3).toUpperCase() + " +" + rec.channels[c]).join(" + ");
			const is_Bool_Stat = (sk === "ghostly");
			const unit = (sk === "fort" || sk === "dodge" || sk === "speed" || sk === "doublestrike" || sk === "doubleshot" || sk === "armor_pierce" || sk === "spell_lore" || sk === "helpless_dmg") ? "%" : "";
			const val_Display = is_Bool_Stat ? "✔" : ("+" + rec.total + unit);
			stat_Readout.push("<span class = \"gp_Total_Chip is_Hit\" title = \"Stacked channels: " + escape_HTML_Attribute(ch_Parts) + "\"><strong>" + escape_HTML_Attribute(sd.label) + ":</strong> " + val_Display + "</span>");
		}
		else
		{
			stat_Readout.push("<span class = \"gp_Total_Chip is_Miss\" title = \"Not covered by current 12-slot loadout (try widening ML range or unlocking a slot)\">" + escape_HTML_Attribute(sd.label) + ": —</span>");
		}
	});

	// 3. 12-Slot Loadout Table + Exact .dat Expected Farm Time & Channel Overlap Diagnostics
	let missing_Count = 0;
	let obtained_Count = 0;
	let total_Farm_Min = 0;
	let rows_HTML = "";
	const channel_Sources = new Map(); // "stat|channel" -> [{ slot, name, val }]
	for(let s = 0; s < GEAR_PLANNER_SLOTS.length; s++)
	{
		const it_Chk = res.slot_Items[s];
		if(!it_Chk || !Array.isArray(it_Chk.bonuses)) { continue; }
		for(let bi = 0; bi < it_Chk.bonuses.length; bi++)
		{
			const b = it_Chk.bonuses[bi];
			if(!gear_Planner_State.selected_Stats.has(b.stat)) { continue; }
			const ck = b.stat + "|" + b.channel;
			if(!channel_Sources.has(ck)) { channel_Sources.set(ck, []); }
			channel_Sources.get(ck).push({ slot: GEAR_PLANNER_SLOTS[s].label, name: it_Chk.name, val: b.val });
		}
	}
	const overlap_Notes = [];
	channel_Sources.forEach((arr, ck) =>
	{
		if(arr.length >= 2)
		{
			const sp = ck.split("|");
			const sd = stat_Def_Map.get(sp[0]);
			arr.sort((a, b) => b.val - a.val);
			overlap_Notes.push((sd ? sd.label : sp[0]) + " (" + sp[1] + "): " + arr[0].slot + " +" + arr[0].val + " overrides " + arr.slice(1).map(x => x.slot + " +" + x.val).join(", "));
		}
	});
	// Recommend Augments for missing selected stats
	const aug_Recs = [];
	const aug_Map = {
		fort: "Sapphire of Heavy Fortification (+100%)",
		speed: "Topaz of Swiftness / Striding (+15%–30%)",
		ghostly: "Ghostly / Ethereal Augment or Shadowmail",
		vitality: "Diamond of Vitality (+20–40 HP) / False Life",
		saves: "Sapphire of Good Luck / Resistance",
		prr: "Sapphire of Defense / Physical Sheltering",
		mrr: "Sapphire of Magical Sheltering",
		con: "Diamond of Constitution + Festive CON",
		str: "Diamond of Strength + Festive STR",
		dex: "Diamond of Dexterity + Festive DEX",
		int: "Diamond of Intelligence + Festive INT",
		wis: "Diamond of Wisdom + Festive WIS",
		cha: "Diamond of Charisma + Festive CHA",
		hamp: "Ruby / Diamond of Healing Amplification",
		spell_dc: "Topaz of Spell Focus (+1/+2)",
		armor_pierce: "Deconstructor / Armor-Piercing Augment"
	};
	gear_Planner_State.selected_Stats.forEach(sk =>
	{
		const rec = ev.stat_Totals.get(sk);
		if((!rec || rec.total <= 0) && aug_Map[sk]) { aug_Recs.push(aug_Map[sk]); }
	});
	if(ev.aug_Total > 0 && aug_Recs.length < 3) { aug_Recs.push("The Master's Gift (+5% XP)"); }
	for(let s = 0; s < GEAR_PLANNER_SLOTS.length; s++)
	{
		const sl = GEAR_PLANNER_SLOTS[s];
		const it = res.slot_Items[s];
		const is_Locked = res.slot_Locked[s];
		const grp = sl.key.startsWith("Ring") ? "Ring" : sl.key;
		const cands = res.top_By_Group.get(grp) || [];
		const safe_Slot = escape_HTML_Attribute(sl.key).replace(/'/g, "\\'");

		if(!it)
		{
			rows_HTML += "<tr><td><strong>" + escape_HTML_Attribute(sl.label) + "</strong></td><td colspan = \"5\" class = \"pl_Sub_Hint\">No matching named item in ML " + gear_Planner_State.min_ML + "–" + gear_Planner_State.max_ML + "</td></tr>";
			continue;
		}
		const reg = ITEMS_BY_ID.get(it.key);
		const is_Leg_Owned = it.is_Legacy && typeof is_Legacy_Item_Owned === "function" && is_Legacy_Item_Owned(it.key);
		const is_Obt = Boolean((reg && reg.obtained) || is_Leg_Owned);
		const is_WL = !it.is_Legacy && typeof is_Item_Wishlisted === "function" && is_Item_Wishlisted(it.key);
		if(is_Obt) { obtained_Count++; } else if(!it.is_Legacy) { missing_Count++; }

		const eff_Tip = it.effects.join("\n");
		const key_Effs = it.effects.filter(e => !/Augment Slot$/i.test(e) && !/^Set:/i.test(e)).slice(0, 4).join(" · ");
		const set_Tag = it.sets.length > 0 ? (" <span class = \"gp_Inline_Set\">[" + escape_HTML_Attribute(it.sets[0]) + "]</span>") : "";
		const leg_Badge = it.is_Legacy ? " <span class = \"gp_Legacy_Badge\">Legacy</span>" : (it.pool ? (" <span class = \"gp_Pool_Badge\">" + escape_HTML_Attribute(it.pool) + "</span>") : "");
		const leg_Src_Line = it.drop_Src
			? (escape_HTML_Attribute(it.drop_Src) + (it.pack ? (" · " + escape_HTML_Attribute(it.pack)) : ""))
			: ("Legacy / Bank Gear (Unobtainable)" + (it.is_Raid_Only ? " · Classic Raid" : "") + (it.pool ? (" · " + escape_HTML_Attribute(it.pool) + " Pool") : ""));
		const src_Txt = it.is_Legacy
			? ("<span class = \"pl_Sub_Hint\">" + leg_Src_Line + (it.upd ? (" · " + escape_HTML_Attribute(it.upd)) : "") + "</span>")
			: (it.sources.length > 0
				? it.sources.slice(0, 2).map(q => escape_HTML_Attribute(q.name) + " <span class = \"pl_Sub_Hint\">(" + escape_HTML_Attribute(q.pack) + (q.is_Raid ? " · Raid" : "") + ")</span>").join("<br>")
				: "<span class = \"pl_Sub_Hint\">Wilderness / Crafting / Event</span>");

		const ml_Cell_Txt = it.no_ML ? "ML 1*" : (it.ml_Est ? ("~ML " + it.ml) : ("ML " + it.ml));
		const ml_Cell_Tip = it.ml_Note ? (" title = \"" + escape_HTML_Attribute(it.ml_Note) + "\"") : "";

		const swap_Opts = "<option value = \"\">Auto (" + escape_HTML_Attribute(it.name) + ")</option>"
			+ cands.slice(0, 20).map(c =>
				"<option value = \"" + escape_HTML_Attribute(c.key) + "\"" + (is_Locked && c.key === it.key ? " selected" : "") + ">" + escape_HTML_Attribute(c.name + " (ML" + c.ml + (c.sets[0] ? (" · " + c.sets[0]) : "") + ")") + "</option>"
			).join("");

		const safe_IK = escape_HTML_Attribute(it.key).replace(/'/g, "\\'");
		// Exact drop probability & expected farm minutes across best drop quest (O(1) row_ID lookup!)
		let farm_HTML = "";
		if(!is_Obt && typeof table_Body_Array !== "undefined" && typeof compute_Item_Pull_Probability_In_Row === "function" && it.sources.length > 0)
		{
			let best_P = 0, best_Min = Infinity, best_Q = "";
			for(let si = 0; si < it.sources.length; si++)
			{
				const src = it.sources[si];
				const r_Idx = (src.row_ID && typeof get_Current_Row_Index_By_ID === "function") ? get_Current_Row_Index_By_ID(src.row_ID) : -1;
				const row_Obj = (r_Idx >= 0 && table_Body_Array[r_Idx]) ? table_Body_Array[r_Idx] : null;
				if(!row_Obj) { continue; }
				const p_Info = compute_Item_Pull_Probability_In_Row(row_Obj, it.key);
				const p = (p_Info && typeof p_Info === "object") ? Number(p_Info.prob || 0) : Number(p_Info || 0);
				if(p > 0.0001)
				{
					const q_Time = Math.max(2, Number(row_Obj.total_Time || 10));
					const exp_Min = (1.0 / p) * q_Time;
					if(exp_Min < best_Min)
					{
						best_Min = exp_Min;
						best_P = p;
						best_Q = src.name;
					}
				}
			}
			if(best_P > 0 && best_Min < Infinity)
			{
				const exp_Runs = (1.0 / best_P).toFixed(1);
				total_Farm_Min += best_Min;
				farm_HTML = "<div class = \"gp_Farm_Est\" title = \"Expected farm time in " + escape_HTML_Attribute(best_Q) + " using chest drop rates\">⏱ " + (best_P * 100).toFixed(1) + "%/run · ~" + exp_Runs + " runs (~" + Math.round(best_Min) + "m)</div>";
			}
		}
		const act_HTML = it.is_Legacy
			? ("<button type = \"button\" class = \"inline_Small_Button" + (is_Leg_Owned ? " primary_Action_Btn" : "") + "\" onclick = \"if(typeof set_Legacy_Item_Owned === 'function'){set_Legacy_Item_Owned('" + safe_IK + "', " + (!is_Leg_Owned) + ");}\" title = \"Toggle whether you own this retired/classic item in your bank\">" + (is_Leg_Owned ? "🏦 In Bank" : "+ In Bank") + "</button>")
			: (is_Obt
				? "<span class = \"gp_Status_Done\">✔ Owned</span>"
				: ("<button type = \"button\" class = \"inline_Small_Button" + (is_WL ? " primary_Action_Btn" : "") + "\" onclick = \"toggle_Item_Wishlist('" + safe_IK + "'); render_Gear_Planner_Tab();\" title = \"Pin/unpin this item on your Wishlist to boost its drop quest's Weight/Time\">" + (is_WL ? "★ Wishlisted" : "☆ Wishlist") + "</button>" + farm_HTML));

		rows_HTML += "<tr class = \"" + (is_Locked ? "gp_Row_Locked" : "") + "\">"
			+ "<td><strong>" + escape_HTML_Attribute(sl.label) + "</strong>" + (is_Locked ? " 🔒" : "") + "</td>"
			+ "<td title = \"" + escape_HTML_Attribute(eff_Tip) + "\"><a href = \"" + escape_HTML_Attribute(it.link || "#") + "\" onclick = \"return handle_Item_Name_Click(event, '" + safe_IK + "', '');\"><strong>" + escape_HTML_Attribute(it.name) + "</strong></a>" + leg_Badge + set_Tag + "<div class = \"gp_Eff_Preview\">" + escape_HTML_Attribute(key_Effs) + (it.aug_Count > 0 ? (" · +" + it.aug_Count + " Aug") : "") + "</div></td>"
			+ "<td style = \"text-align:center;\"" + ml_Cell_Tip + ">" + escape_HTML_Attribute(ml_Cell_Txt) + "</td>"
			+ "<td>" + src_Txt + "</td>"
			+ "<td><select class = \"gp_Slot_Swap_Sel\" onchange = \"lock_Gear_Planner_Slot_Item('" + safe_Slot + "', this.value)\" title = \"Lock a specific item into this slot and re-optimize the other 11 slots around it\">" + swap_Opts + "</select></td>"
			+ "<td style = \"white-space:nowrap;\">" + act_HTML + "</td>"
			+ "</tr>";
	}

	// Build Party Debuff & Scenario Strip + Weapon / Dino Bone / LGS / Filigree Debuff Advisor Card
	const db_Ctx = res.db_Ctx || _compute_GP_Debuff_And_Fort_Context(gear_Planner_State.role);
	const pd_St = (typeof ddo_Party_Debuff_State !== "undefined" && ddo_Party_Debuff_State) ? ddo_Party_Debuff_State : { preset: "solo", scenario_Mode: "questing", trash_Weight_Pct: 70, channels: {} };
	const party_Pre_Btns = (typeof DDO_PARTY_DEBUFF_PRESETS !== "undefined")
		? Object.keys(DDO_PARTY_DEBUFF_PRESETS).map(pk =>
			"<button type = \"button\" class = \"inline_Small_Button" + (pd_St.preset === pk ? " primary_Action_Btn" : "") + "\" onclick = \"apply_Party_Debuff_Preset('" + pk + "')\" title = \"" + escape_HTML_Attribute(DDO_PARTY_DEBUFF_PRESETS[pk].note) + "\">" + escape_HTML_Attribute(DDO_PARTY_DEBUFF_PRESETS[pk].label) + "</button>"
		).join("")
		: "";
	const scen_Mode_Btns = (typeof DDO_SCENARIO_WEIGHT_MODES !== "undefined")
		? Object.keys(DDO_SCENARIO_WEIGHT_MODES).map(mk =>
			"<button type = \"button\" class = \"inline_Small_Button" + (pd_St.scenario_Mode === mk ? " primary_Action_Btn" : "") + "\" onclick = \"set_Party_Debuff_Scenario_Mode('" + mk + "')\">" + escape_HTML_Attribute(DDO_SCENARIO_WEIGHT_MODES[mk].label) + "</button>"
		).join("")
		: "";

	// Weapon / Dino Bone / LGS / 4pc Filigree Debuff Slot Advisor
	const advisor_Targets = [
		{ id: "dust",             slot: "Dino Horn (Meltclaw) / LGS Swap",  base_Solo: db_Ctx.is_Caster ? 0.5 : 22.0, alt: "Slot Brighthorn / Ash or raw DPS horn" },
		{ id: "ash",              slot: "Dino Horn (Flameclaw) / LGS Swap", base_Solo: db_Ctx.is_Caster ? 16.5 : 1.5, alt: "Slot Dino Ooze or Spell Crit Damage horn" },
		{ id: "vulnerable",       slot: "Fetters / Dino Vacuum / LGS",      base_Solo: 11.5, alt: "Free weapon/artifact slot for raw Damage / Crit" },
		{ id: "ooze",             slot: "Dino Bone Ooze / LGS Ooze",        base_Solo: 7.1,  alt: "Party covers Ooze (-10 PRR/MRR) — skip Ooze swap" },
		{ id: "shattered_device", slot: "4pc Shattered Device Filigree",    base_Solo: 7.1,  alt: "Swap 4pc Shattered Device → Prowess / Sucker Punch / Otto's!" },
		{ id: "armor_destruction",slot: "Imp. Destruction / Deconstructor", base_Solo: db_Ctx.is_Caster ? 0.0 : 7.5, alt: "Skip Destruction augment — slot Ruby/Elemental dmg" },
		{ id: "sneak_enable",     slot: "Improved Deception / Bluff",       base_Solo: db_Ctx.is_Caster ? 0.0 : 14.0, alt: "Tank holds aggro — swap Deception for Deadly/Seeker/DS" }
	];
	const eq_Debuff_Set = new Set(ev.equipped_Debuffs || []);
	const rot_Dv_Map = new Map();
	if(db_Ctx.rot_W && Array.isArray(db_Ctx.rot_W.debuff_Values))
	{
		for(let i = 0; i < db_Ctx.rot_W.debuff_Values.length; i++) { rot_Dv_Map.set(db_Ctx.rot_W.debuff_Values[i].id, db_Ctx.rot_W.debuff_Values[i]); }
	}
	const adv_Items = advisor_Targets.map(t =>
	{
		const rec = (pd_St.channels && pd_St.channels[t.id]) || { party_Trash_Pct: 0, party_Boss_Pct: 0, self_Applies: false };
		const p_Trash = Number(rec.party_Trash_Pct || 0);
		const p_Boss = Number(rec.party_Boss_Pct || 0);
		const p_Blend = db_Ctx.trash_Wt * (p_Trash / 100.0) + db_Ctx.boss_Wt * (p_Boss / 100.0);
		const dv_Live = rot_Dv_Map.get(t.id);
		const gain_Pct = dv_Live ? Number(dv_Live.gain_Pct || 0) : Number((t.base_Solo * (1.0 - p_Blend)).toFixed(1));
		const covered = p_Blend >= 0.72 || Boolean(rec.self_Applies) || eq_Debuff_Set.has(t.id);
		return {
			id: t.id, slot: t.slot, alt: t.alt, gain_Pct: gain_Pct,
			p_Trash: p_Trash, p_Boss: p_Boss, covered: covered,
			on_Gear: eq_Debuff_Set.has(t.id), self_On: Boolean(rec.self_Applies)
		};
	}).filter(x => x.gain_Pct >= 0.5 || x.on_Gear || x.p_Boss >= 60).sort((a, b) => (a.covered ? 1 : 0) - (b.covered ? 1 : 0) || b.gain_Pct - a.gain_Pct);

	const min_Swap_Sec = (typeof ddo_Prowess_Profile !== "undefined" && ddo_Prowess_Profile && ddo_Prowess_Profile.min_Swap_Net_Sec !== undefined)
		? Number(ddo_Prowess_Profile.min_Swap_Net_Sec)
		: 5;
	let phase5_Row = null;
	if(typeof table_Body_Array !== "undefined" && Array.isArray(table_Body_Array))
	{
		const pref_RID = (typeof combat_Calc_State !== "undefined" && combat_Calc_State && combat_Calc_State.selected_Row_ID) ? combat_Calc_State.selected_Row_ID : "";
		if(pref_RID)
		{
			phase5_Row = table_Body_Array.find(r => (typeof get_Row_ID === "function" ? get_Row_ID(r) : "") === pref_RID) || null;
		}
		if(!phase5_Row)
		{
			phase5_Row = table_Body_Array.find(r => r && r.adventure_Type !== "Adventure Area") || null;
		}
	}
	const phase5_Quest = (phase5_Row && typeof DDO_QUEST_INTERIOR_DATA !== "undefined" && DDO_QUEST_INTERIOR_DATA)
		? (DDO_QUEST_INTERIOR_DATA[phase5_Row.adventure_Name] || null)
		: null;
	const swap_Rec = (phase5_Row && typeof compute_Quest_Gear_Swap_Recommendations === "function")
		? compute_Quest_Gear_Swap_Recommendations(phase5_Row, phase5_Quest, typeof combat_Calc_State !== "undefined" ? combat_Calc_State : null)
		: null;

	let swap_Buckets_HTML = "";
	if(swap_Rec && swap_Rec.buckets)
	{
		const b_Defs = [
			{ key: "combat_dr",   title: "1. Combat DR / Immunity & Debuff Weapons" },
			{ key: "skill_check", title: "2. Skill-Check Breakpoint Swaps" },
			{ key: "prebuff",     title: "3. Pre-Buff / Clicky Casting Swaps" },
			{ key: "snapshot",    title: "4. Sentient Filigree / Stat Snapshot Swaps (Trance / For Cormyr!)" }
		];
		const b_Parts = [];
		for(let bi = 0; bi < b_Defs.length; bi++)
		{
			const bd = b_Defs[bi];
			const items = swap_Rec.buckets[bd.key] || [];
			if(items.length === 0) { continue; }
			b_Parts.push("<div class = \"gp_Swap_Bucket_Title\">" + escape_HTML_Attribute(bd.title) + "</div>");
			for(let ii = 0; ii < items.length; ii++)
			{
				const it = items[ii];
				const badge_Cls = it.recommend ? "gp_Adv_Pick" : "gp_Adv_Reject";
				const row_Cls = it.recommend ? "is_Pick" : "is_Reject";
				b_Parts.push("<div class = \"gp_Adv_Row " + row_Cls + "\">"
					+ "<div><strong>" + escape_HTML_Attribute(it.label) + "</strong> <span class = \"" + badge_Cls + "\">" + escape_HTML_Attribute(it.verdict_Tag) + "</span></div>"
					+ "<div class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(it.note) + " (Gross " + it.gross_Saved_Sec.toFixed(1) + "s − OH " + it.overhead_Sec.toFixed(1) + "s)</div>"
					+ "</div>");
			}
		}
		swap_Buckets_HTML = b_Parts.join("");
	}

	const adv_HTML = (adv_Items.length > 0 || swap_Buckets_HTML)
		? ("<div class = \"gp_Advisor_Card\">"
			+ "<div class = \"gp_Advisor_Title\" style = \"display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;\">"
			+   "<span>🦴 Flat-Time (Δt) Swap &amp; Snapshot Advisor <span class = \"pl_Sub_Hint\">(" + (phase5_Row ? ("Quest: " + escape_HTML_Attribute(phase5_Row.adventure_Name) + " · ") : "") + "Synced with Party Debuff %" + (db_Ctx.rot_W ? (" · Live Rotation V2") : "") + ")</span></span>"
			+   "<label class = \"inline_Check_Label\" title = \"Minimum net seconds saved required before recommending a gear or snapshot swap\">Min Swap Δt (s): <input type = \"number\" id = \"gp_Min_Swap_Sec_Input\" class = \"filter_Number_Input\" style = \"width:48px;\" min = \"0\" max = \"120\" step = \"1\" value = \"" + min_Swap_Sec + "\" onchange = \"on_Min_Swap_Net_Sec_Changed(this.value)\"></label>"
			+ "</div>"
			+ "<div class = \"gp_Advisor_Grid\">"
			+ swap_Buckets_HTML
			+ (adv_Items.length > 0 ? "<div class = \"gp_Swap_Bucket_Title\">Party-Synced Dino / LGS / 4pc Filigree Debuff Channels</div>" : "")
			+ adv_Items.slice(0, 6).map(ai =>
			{
				const badge = ai.on_Gear
					? "<span class = \"rot_Meta_Tag\">On 12-Slot Gear</span>"
					: (ai.covered
						? "<span class = \"gp_Adv_Skip\">Party / Self Covered</span>"
						: (ai.gain_Pct >= 1.5
							? "<span class = \"gp_Adv_Pick\">★ High-Value Uncovered</span>"
							: "<span class = \"gp_Adv_Skip\">Optional / Low Gain</span>"));
				const advice = ai.covered ? ai.alt : ("Slot for ~+" + ai.gain_Pct.toFixed(1) + "% blended DPS (Party Trash " + ai.p_Trash + "% / Boss " + ai.p_Boss + "%)");
				return "<div class = \"gp_Adv_Row" + (ai.covered || ai.gain_Pct < 1.5 ? " is_Covered" : " is_Pick") + "\">"
					+ "<div><strong>" + escape_HTML_Attribute(ai.slot) + "</strong> " + badge + "</div>"
					+ "<div class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(advice) + "</div>"
					+ "</div>";
			}).join("")
			+ "</div></div>")
		: "";

	const art_Warn_Html = (res.eval && res.eval.artifact_Warning)
		? ("<div class = \"cdm_Anom_Banner\" style = \"margin-top:6px;\">" + escape_HTML_Attribute(res.eval.artifact_Warning) + "</div>")
		: "";
	const fort_Prune_Note = (!db_Ctx.is_Caster && db_Ctx.party_Fort_Shred >= 15 && db_Ctx.fort_Overcap_Factor < 0.85)
		? ("<div><strong>⚡ Dynamic Fort-Overcap Pruning Active:</strong> Party Fort shreds (-" + db_Ctx.party_Fort_Shred + "%) leave only ~" + db_Ctx.remaining_Fort + "% target Fort — Armor-Piercing weight scaled to " + Math.round(db_Ctx.fort_Overcap_Factor * 100) + "% so slots shift to Deadly / Seeker / Doublestrike / Set Bonuses!</div>") + art_Warn_Html
		: art_Warn_Html;
	const rot_W_Badge = (gear_Planner_State.use_Rotation_Weights && gear_Planner_State.rotation_Weights)
		? ("<span class = \"gp_Rot_Active_Pill\" title = \"Using finite-difference ∂DPS/∂Stat weights from Rotation Optimizer V2\">⚡ Live Rotation V2 Weights (" + escape_HTML_Attribute(gear_Planner_State.rotation_Weights.quest_Name || "Quest") + ")</span>")
		: "";

	const lock_Cnt = Object.keys(gear_Planner_State.locked_Slots).length;
	host.innerHTML = "<div class = \"gp_Controls_Card\">"
		+ "<div class = \"option_Row\" style = \"gap:5px; flex-wrap:wrap; margin-bottom:6px;\">"
		+ "<span class = \"option_Label_Short\">ML Presets:</span>" + ml_Btns
		+ "<span class = \"option_Inline_Hint\">ML:</span>"
		+ "<input type = \"number\" id = \"gp_Min_ML_Input\" class = \"filter_Number_Input\" style = \"width:46px;\" value = \"" + gear_Planner_State.min_ML + "\" min = \"1\" max = \"36\" onchange = \"on_Gear_Planner_Control_Changed()\">"
		+ "<span>–</span>"
		+ "<input type = \"number\" id = \"gp_Max_ML_Input\" class = \"filter_Number_Input\" style = \"width:46px;\" value = \"" + gear_Planner_State.max_ML + "\" min = \"1\" max = \"36\" onchange = \"on_Gear_Planner_Control_Changed()\">"
		+ "</div>"
		+ "<div class = \"option_Row\" style = \"gap:6px; flex-wrap:wrap; margin-bottom:6px;\">"
		+ "<span class = \"option_Label_Short\">Build Role:</span>" + role_Btns
		+ "<span class = \"option_Inline_Hint\">Armor:</span>"
		+ "<select id = \"gp_Armor_Select\" onchange = \"on_Gear_Planner_Control_Changed()\">"
		+ ["any|Any Armor", "Clothing|Cloth / Robe", "Light Armor|Light Armor", "Medium Armor|Medium Armor", "Heavy Armor|Heavy Armor", "Docent|Docent (WF)"].map(p => { const sp = p.split("|"); return "<option value = \"" + sp[0] + "\"" + (gear_Planner_State.armor_Filter === sp[0] ? " selected" : "") + ">" + sp[1] + "</option>"; }).join("")
		+ "</select>"
		+ "<span class = \"option_Inline_Hint\">Target Set:</span>"
		+ "<select id = \"gp_Target_Set_Select\" onchange = \"on_Gear_Planner_Control_Changed()\" style = \"max-width:210px;\">" + set_Opts + "</select>"
		+ "</div>"
		+ "<div class = \"option_Row\" style = \"gap:5px; flex-wrap:wrap; margin-bottom:6px;\">"
		+ "<span class = \"option_Label_Short\">Party Debuffs:</span>" + party_Pre_Btns
		+ "<span class = \"option_Inline_Hint\">Scenario:</span>" + scen_Mode_Btns
		+ "</div>"
		+ "<div class = \"option_Row\" style = \"gap:8px; flex-wrap:wrap; margin-bottom:6px;\">"
		+ "<label class = \"inline_Check_Label\"><input type = \"checkbox\" id = \"gp_Owned_Packs_Cb\"" + (gear_Planner_State.owned_Packs_Only ? " checked" : "") + " onchange = \"on_Gear_Planner_Control_Changed()\"> Owned Packs Only</label>"
		+ "<label class = \"inline_Check_Label\"><input type = \"checkbox\" id = \"gp_Exclude_Raids_Cb\"" + (gear_Planner_State.exclude_Raids ? " checked" : "") + " onchange = \"on_Gear_Planner_Control_Changed()\"> Exclude Raid Drops</label>"
		+ "<label class = \"inline_Check_Label\"><input type = \"checkbox\" id = \"gp_Prefer_Obtained_Cb\"" + (gear_Planner_State.prefer_Obtained ? " checked" : "") + " onchange = \"on_Gear_Planner_Control_Changed()\"> Prefer Already-Owned Gear</label>"
		+ "<label class = \"inline_Check_Label\" title = \"Include retired &amp; classic bank gear (unobtainable in modern chests; never added to quest drop weights)\"><input type = \"checkbox\" id = \"gp_Include_Legacy_Cb\"" + (gear_Planner_State.include_Legacy ? " checked" : "") + " onchange = \"toggle_Gear_Planner_Legacy_Items(this.checked)\"> Show Legacy / Bank Gear</label>"
		+ (gear_Planner_State.include_Legacy ? ("<label class = \"inline_Check_Label\" title = \"When showing legacy gear, only consider items marked Owned in Bank\"><input type = \"checkbox\" id = \"gp_Legacy_Owned_Only_Cb\"" + (gear_Planner_State.legacy_Owned_Only ? " checked" : "") + " onchange = \"toggle_Gear_Planner_Legacy_Owned_Only(this.checked)\"> Owned Legacy Only</label>") : "")
		+ "<label class = \"inline_Check_Label\" title = \"Replace static stat weights with exact marginal ∂DPS/∂Stat weights computed by Rotation Optimizer V2 against your target quest\"><input type = \"checkbox\"" + (gear_Planner_State.use_Rotation_Weights ? " checked" : "") + " onchange = \"toggle_Gear_Planner_Rotation_Weights(this.checked)\"> Live Rotation DPS Weights</label>"
		+ rot_W_Badge
		+ (lock_Cnt > 0 ? ("<button type = \"button\" class = \"inline_Small_Button\" onclick = \"clear_Gear_Planner_Slot_Locks()\">🔓 Clear " + lock_Cnt + " Lock(s)</button>") : "")
		+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"lazy_Pull_Rotation_Weights_Into_Gear_Planner(true)\" title = \"Auto-sync Level Planner + Gear Planner + Target Quest into Rotation V2, compute marginal ∂DPS/∂Stat weights &amp; party debuff values, and re-solve your 12-slot loadout!\">⚡ Pull Marginal DPS Weights &amp; Debuffs</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"lazy_Auto_Build_Rotation_From_All_Planners({ open_Rotation_Subtab: true })\" title = \"Send this gearset + your Level Planner build straight into Rotation Optimizer V2\">🔄 Simulate in Rotation V2</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" style = \"margin-left:auto;\" onclick = \"wishlist_All_Missing_Gear_Planner_Items()\">★ Wishlist Missing (" + missing_Count + ")</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"filter_Table_To_Gear_Planner_Quests()\">🔎 Farm Quests</button>"
		+ "</div>"
		+ "<div class = \"gp_Stat_Pills_Wrap\">" + stat_Pills + "</div>"
		+ "</div>"
		+ "<div class = \"history_Summary_Bar\" style = \"margin-bottom:6px;\">"
		+ "<span><strong>Evaluated Pool:</strong> " + res.pool_Count.toLocaleString() + " named items (ML " + gear_Planner_State.min_ML + "–" + gear_Planner_State.max_ML + ") · <strong>" + obtained_Count + "</strong> owned · <strong>" + missing_Count + "</strong> to farm" + (total_Farm_Min > 0 ? (" (~<strong>" + Math.round(total_Farm_Min) + "m</strong> est. farm)") : "") + " · <strong>" + ev.aug_Total + "</strong> augment slots" + (ev.equipped_Debuffs && ev.equipped_Debuffs.length > 0 ? (" · <strong>Debuffs:</strong> " + escape_HTML_Attribute(ev.equipped_Debuffs.map(id => (typeof DDO_SHARED_DEBUFF_CHANNEL_MAP !== "undefined" && DDO_SHARED_DEBUFF_CHANNEL_MAP.get(id)) ? DDO_SHARED_DEBUFF_CHANNEL_MAP.get(id).short : id).join(", "))) : "") + "</span>"
		+ "<span class = \"gp_Sets_Inline\">" + set_Badges + "</span>"
		+ "</div>"
		+ "<div class = \"gp_Totals_Strip\">" + stat_Readout.join("") + "</div>"
		+ ((overlap_Notes.length > 0 || aug_Recs.length > 0 || fort_Prune_Note)
			? ("<div class = \"gp_Diag_Strip\">"
				+ fort_Prune_Note
				+ (overlap_Notes.length > 0 ? ("<div><strong>⚠ Channel Overlaps (" + overlap_Notes.length + "):</strong> " + escape_HTML_Attribute(overlap_Notes.slice(0, 4).join(" · ")) + "</div>") : "")
				+ (aug_Recs.length > 0 ? ("<div><strong>💎 Recommended Augments (" + ev.aug_Total + " slots open):</strong> " + escape_HTML_Attribute(aug_Recs.slice(0, 5).join(" · ")) + "</div>") : "")
				+ "</div>")
			: "")
		+ "<div class = \"history_Table_Wrap\" style = \"max-height: 340px; overflow-x: hidden;\">"
		+ "<table class = \"history_Table gp_Loadout_Table\">"
		+ "<colgroup><col style = \"width:66px;\"><col style = \"width:37%;\"><col style = \"width:46px;\"><col style = \"width:23%;\"><col style = \"width:170px;\"><col style = \"width:94px;\"></colgroup>"
		+ "<thead><tr>"
		+ "<th>Slot</th><th>Recommended Named Item (hover for full stats)</th><th>ML</th><th>Drop Quest(s) &amp; Pack</th><th>Swap / Lock</th><th>Wishlist</th>"
		+ "</tr></thead><tbody>" + rows_HTML + "</tbody></table>"
		+ "</div>"
		+ _build_Legacy_Bank_Browser_HTML(Math.max(1, Number(gear_Planner_State.min_ML || 1)), Math.max(1, Number(gear_Planner_State.max_ML || 36)))
		+ adv_HTML;
}
