/* Unified DDO Chest Roll Model, Grouped Available Items Renderer, Rich Chest Hover Cards,
   Interactive Chest Loot Explorer, and Built-In Internal Item Inspector Page. */

const LOOT_DIFF_KEYS = ["Casual", "Normal", "Hard", "Elite", "Reaper"];
const LOOT_DIFF_SHORT = ["C", "N", "H", "E", "R"];

let loot_Display_Settings = {
	item_Grouping: "source",      // "source" | "slot" | "flat"
	collapse_Variants: true,      // Collapse 3-step (level L)/(L+1)/(L+2) Normal/Hard/Elite triplets into active tier
	show_Drop_Rates: true,        // Show compact live % drop rate chip inline on each item pill
	open_Internal_Page: true,     // Click item name opens built-in Item Inspector (Ctrl/Mid-click or button still opens DDO Wiki)
	max_Visible_Items: 10         // Auto-collapse rows with >10 items behind "+N more items" (wishlisted/rare/artifacts always stay visible)
};

const _expanded_Item_Row_IDs = new Set();
let _loot_Engine_Indexes_Built = false;
const _loot_Set_To_Keys = new Map();         // setName -> Set<itemKey>
const _loot_Key_To_Sets = new Map();         // itemKey -> Array<setName>
const _loot_Base_To_Variants = new Map();    // normalizedBaseName -> Array<{ key, name, ml, tier_Label }>
const _loot_Key_To_Base = new Map();         // itemKey -> normalizedBaseName

let _item_Inspector_History = [];
let _item_Inspector_Active_Key = "";
let _item_Inspector_Back_To_Chest = null;    // { row_ID, chest_Name, tab } if opened from Chest Loot Explorer

function normalize_Item_Variant_Base(raw_Name)
{
	let s = String(raw_Name || "").trim();
	if(!s) { return ""; }
	s = s.replace(/\s*\((?:level\s+\d+|heroic|epic|legendary|historic|myth\s+drannor|angular|round)\)\s*$/i, "").trim();
	s = s.replace(/^(?:Legendary|Epic|Heroic|Perfected)\s+/i, "").trim();
	return s.toLowerCase().replace(/\s+/g, " ");
}

function get_Item_Variant_Badge_Label(name, ml)
{
	const s = String(name || "");
	const lvl_M = s.match(/\(level\s+(\d+)\)/i);
	if(lvl_M) { return "L" + lvl_M[1]; }
	if(/^Perfected\s+/i.test(s)) { return "Perfected · ML " + ml; }
	if(/^Legendary\s+/i.test(s) || /\(Legendary\)/i.test(s)) { return "Legendary · ML " + ml; }
	if(/^Epic\s+/i.test(s) || /\(Epic\)/i.test(s)) { return "Epic · ML " + ml; }
	if(/\(Historic\)/i.test(s)) { return "Historic · ML " + ml; }
	return "ML " + ml;
}

function extract_Item_Set_Names(tt_Rec)
{
	const out = [];
	if(!tt_Rec) { return out; }
	const push_Clean = (raw) =>
	{
		const clean = String(raw || "").replace(/^Set:\s*/i, "").replace(/\s*\((?:Heroic|Epic|Legendary)\)\s*$/i, m => " " + m.trim()).trim();
		if(clean && !out.includes(clean)) { out.push(clean); }
	};
	if(tt_Rec.set) { push_Clean(tt_Rec.set); }
	if(Array.isArray(tt_Rec.e))
	{
		for(let i = 0; i < tt_Rec.e.length; i++)
		{
			const line = String(tt_Rec.e[i] || "");
			if(/^Set:\s*/i.test(line)) { push_Clean(line); }
		}
	}
	return out;
}

function ensure_Loot_Engine_Indexes(force = false)
{
	if(_loot_Engine_Indexes_Built && !force) { return; }
	if(typeof ITEMS_BY_ID === "undefined" || !(ITEMS_BY_ID instanceof Map) || ITEMS_BY_ID.size === 0) { return; }
	_loot_Set_To_Keys.clear();
	_loot_Key_To_Sets.clear();
	_loot_Base_To_Variants.clear();
	_loot_Key_To_Base.clear();
	const has_TT = typeof ITEM_TOOLTIPS !== "undefined" && ITEM_TOOLTIPS;

	ITEMS_BY_ID.forEach((reg, key) =>
	{
		const tt = has_TT ? ITEM_TOOLTIPS[key] : null;
		const sets = extract_Item_Set_Names(tt);
		if(sets.length > 0)
		{
			_loot_Key_To_Sets.set(key, sets);
			for(let i = 0; i < sets.length; i++)
			{
				let s_Set = _loot_Set_To_Keys.get(sets[i]);
				if(!s_Set) { s_Set = new Set(); _loot_Set_To_Keys.set(sets[i], s_Set); }
				s_Set.add(key);
			}
		}
		const base = normalize_Item_Variant_Base(reg.name);
		if(base && base.length >= 4)
		{
			_loot_Key_To_Base.set(key, base);
			let arr = _loot_Base_To_Variants.get(base);
			if(!arr) { arr = []; _loot_Base_To_Variants.set(base, arr); }
			arr.push({ key: key, name: reg.name, ml: Number(reg.ml || 0), badge: get_Item_Variant_Badge_Label(reg.name, reg.ml) });
		}
	});
	_loot_Base_To_Variants.forEach((arr) =>
	{
		arr.sort((a, b) => (a.ml - b.ml) || a.name.localeCompare(b.name));
	});
	_loot_Engine_Indexes_Built = true;
}

/* ---------- 0. Authentic DDO Loot, Chest, Champion & Equipment-Slot Iconography ---------- */
const LOOT_IMG_ICONS = {
	chest_main: "Images/Icons/Loot/chest_main.png",
	chest_opt: "Images/Icons/Loot/chest_opt.png",
	chest_generic: "Images/Icons/Loot/chest_generic.png",
	champion_crown: "Images/Icons/Loot/champion_crown.png",
	lock_gold: "Images/Icons/Loot/lock_gold.png"
};

function get_Loot_Img_Icon_HTML(kind, size = 15, title = "")
{
	const src = LOOT_IMG_ICONS[kind];
	if(!src) { return ""; }
	const t_Attr = title ? (" title = \"" + escape_HTML_Attribute(title) + "\"") : "";
	return "<img class = \"loot_Img_Icon loot_Icon_" + escape_HTML_Attribute(kind) + "\" src = \"" + src + "\" width = \"" + size + "\" height = \"" + size + "\" alt = \"\"" + t_Attr + " loading = \"lazy\">";
}

// Verified true multi-slot items from DDO equipment slot flags:
// - Flexible ("either"): Slave Lords crafting blanks (Inventory_CompatibleSlot allows slot A OR slot B)
// - Dual-occupying ("both"): Platinum Knuckles (Inventory_PrecludedSlot = 0x40024400 blocks Gloves 0x0400 in addition to Off-Hand + Rune Arm!)
const DDO_MULTI_SLOT_ITEMS = {
	"Item:Five_Rings": { slots: ["finger", "trinket"], mode: "either", label: "Multi-Slot: Ring / Trinket" },
	"Item:Legendary_Five_Rings": { slots: ["finger", "trinket"], mode: "either", label: "Multi-Slot: Ring / Trinket" },
	"Item:Shackles": { slots: ["wrists", "feet"], mode: "either", label: "Multi-Slot: Bracers / Boots" },
	"Item:Legendary_Shackles": { slots: ["wrists", "feet"], mode: "either", label: "Multi-Slot: Bracers / Boots" },
	"Item:Chains": { slots: ["neck", "waist"], mode: "either", label: "Multi-Slot: Necklace / Belt" },
	"Item:Legendary_Chains": { slots: ["neck", "waist"], mode: "either", label: "Multi-Slot: Necklace / Belt" },
	"Item:Platinum_Knuckles": { slots: ["handwraps", "hands"], mode: "both", label: "Dual-Slot (Takes Both): Handwraps + Gloves — equipping Gloves unequips these handwraps" },
	"Item:Legendary_Platinum_Knuckles": { slots: ["handwraps", "hands"], mode: "both", label: "Dual-Slot (Takes Both): Handwraps + Gloves — equipping Gloves unequips these handwraps" }
};

// Crisp 16x16 DDO paper-doll inspired per-slot vector silhouettes
const DDO_SLOT_SVG_PATHS = {
	head: "<path d=\"M3 10.5V7.5C3 4.3 5.2 2 8 2s5 2.3 5 5.5v3l-1.8 2.2H9.6l-.4-2.2H6.8l-.4 2.2H4.8L3 10.5zm2.2-2.7h5.6V6.6H5.2v1.2z\"/>",
	eyes: "<path d=\"M1.5 6.8c0-1.2 1-2.2 2.4-2.2h1.5c1.1 0 2 .7 2.2 1.7h.8c.2-1 1.1-1.7 2.2-1.7h1.5c1.4 0 2.4 1 2.4 2.2v1.5c0 1.4-1.1 2.5-2.6 2.5h-1.2c-1.3 0-2.3-.9-2.5-2.1h-.4c-.2 1.2-1.2 2.1-2.5 2.1H4.1C2.6 10.8 1.5 9.7 1.5 8.3V6.8zm2.3-.7a1.1 1.1 0 0 0-1.1 1.1v.7a1.1 1.1 0 0 0 1.1 1.1h1.3a1.1 1.1 0 0 0 1.1-1.1v-.7a1.1 1.1 0 0 0-1.1-1.1H3.8zm7.1 0a1.1 1.1 0 0 0-1.1 1.1v.7a1.1 1.1 0 0 0 1.1 1.1h1.3a1.1 1.1 0 0 0 1.1-1.1v-.7a1.1 1.1 0 0 0-1.1-1.1h-1.3z\"/>",
	neck: "<path d=\"M4.2 2.2C3 4 2.8 6.8 4.4 8.8c.9 1.1 2.1 1.8 3.6 1.8s2.7-.7 3.6-1.8c1.6-2 1.4-4.8.2-6.6l-1.3.9c.8 1.3.9 3.3-.2 4.7-.6.8-1.4 1.2-2.3 1.2s-1.7-.4-2.3-1.2c-1.1-1.4-1-3.4-.2-4.7l-1.3-.9zM8 10.4l2.1 2.1L8 14.8l-2.1-2.3L8 10.4z\"/>",
	trinket: "<path d=\"M8 1.6l1.7 3.5 3.8.6-2.8 2.7.7 3.8L8 10.4l-3.4 1.8.7-3.8-2.8-2.7 3.8-.6L8 1.6z\"/><circle cx=\"8\" cy=\"7.4\" r=\"1.4\" fill=\"rgba(255,255,255,0.45)\"/>",
	cloak: "<path d=\"M5.2 2.2L8 3.6l2.8-1.4 2.4 2.2 1.3 9.4-3.1-1.1L8 14.2l-3.4-1.5-3.1 1.1 1.3-9.4 2.4-2.2zM8 4.6a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8z\"/>",
	waist: "<path d=\"M1.5 5.4h13v5.2h-13V5.4zm4.8.9v3.4h3.4V6.3H6.3zm1 1h1.4v1.4H7.3V7.3z\"/>",
	finger: "<path d=\"M8 2.1l1.7 1.7-1.7 1.4-1.7-1.4L8 2.1zm0 2.7a4.6 4.6 0 1 0 0 9.2 4.6 4.6 0 0 0 0-9.2zm0 1.9a2.7 2.7 0 1 1 0 5.4 2.7 2.7 0 0 1 0-5.4z\"/>",
	hands: "<path d=\"M4.2 2.4c.5 0 .9.4.9.9v3.3h.7V2c0-.5.4-.9.9-.9s.9.4.9.9v4.6h.7V2.2c0-.5.4-.9.9-.9s.9.4.9.9v4.5h.7V3.5c0-.5.4-.9.9-.9s.9.4.9.9v5.4c0 2.2-1.4 4.1-3.5 4.7H5.7c-1.8-.6-3-2.3-3-4.3V6.9c0-.5.4-.9.9-.9s.9.4.9.9v1h.2V3.3c0-.5.4-.9.9-.9z\"/>",
	feet: "<path d=\"M5.1 2.2h4.6v6.5l3.5 1.8c.7.4 1.1 1.1 1.1 1.9v1.4H3.4v-2.4l1.7-1.3V2.2zm1.2 1.4v1.1h2.2V3.6H6.3z\"/>",
	wrists: "<path d=\"M4 3.4c1.3-.7 2.6-1 4-1s2.7.3 4 1l.9 9.2c-1.5.7-3.1 1.1-4.9 1.1s-3.4-.4-4.9-1.1L4 3.4zm1.4 2.3v1.2h5.2V5.7H5.4zm-.1 3.4v1.2h5.4V9.1H5.3z\"/>",
	armor: "<path d=\"M4.5 2.2L8 3.8l3.5-1.6 2.5 2.1-1.3 3.2-1.4-.5v6.8L8 14.6l-3.3-.8V7l-1.4.5L2 4.3l2.5-2.1z\"/>",
	docent: "<path d=\"M8 1.5l5 3v6.8l-5 3.2-5-3.2V4.5l5-3zm0 2.4L5.2 5.6v4.6L8 12l2.8-1.8V5.6L8 3.9zm0 1.8a2 2 0 1 1 0 4 2 2 0 0 1 0-4z\"/>",
	clothing: "<path d=\"M5.3 2.1L8 3.7l2.7-1.6 3.1 2.5-1.5 2.6-1.4-.7 1.1 7.4H4l1.1-7.4-1.4.7-1.5-2.6 3.1-2.5zm1.3 6.3v1.3h2.8V8.4H6.6z\"/>",
	shield: "<path d=\"M8 1.6l5.4 2v4.6c0 3.3-2.3 5.5-5.4 6.5-3.1-1-5.4-3.2-5.4-6.5V3.6L8 1.6zm0 1.9L4.3 4.9v3.2c0 2.3 1.5 3.9 3.7 4.7V3.5z\"/>",
	orb: "<circle cx=\"8\" cy=\"7.2\" r=\"4.3\"/><circle cx=\"6.6\" cy=\"5.8\" r=\"1.3\" fill=\"rgba(255,255,255,0.45)\"/><path d=\"M4.4 11.9c1 .9 2.3 1.4 3.6 1.4s2.6-.5 3.6-1.4l.8 1.1c-1.2 1.1-2.7 1.7-4.4 1.7s-3.2-.6-4.4-1.7l.8-1.1z\"/>",
	runearm: "<path d=\"M2.4 5.2h6.8l2-1.4h2.4v8.4h-2.4l-2-1.4H2.4V5.2zm9.4.8v4h.8V6h-.8zM4.3 6.9v2.2h3.5V6.9H4.3z\"/>",
	melee: "<path d=\"M13.5 1.8l.7.7-6.5 7.4 1.6 1.6-1 1-1.5-1.5-2.6 2.9-1.4-1.4 2.9-2.6-1.5-1.5 1-1 1.6 1.6 6.7-7.2z\"/>",
	ranged: "<path d=\"M11.6 1.8c1.9 2.1 2.7 4.3 2.7 6.2s-.8 4.1-2.7 6.2l-1.2-1.1c1.5-1.7 2.2-3.4 2.2-5.1s-.7-3.4-2.2-5.1l1.2-1.1zM10.4 3.2L3.5 8l6.9 4.8-.6.9L1.8 8l8-5.7.6.9zM2.2 7.3h9.6v1.4H2.2V7.3z\"/>",
	thrown: "<path d=\"M8 1.5l1.6 4.1 4.4.4-3.3 2.9 1.1 4.2L8 10.7l-3.8 2.4 1.1-4.2L2 6l4.4-.4L8 1.5z\"/>",
	handwraps: "<path d=\"M4.2 5.4c0-1.1.9-2 2-2h3.6c1.1 0 2 .9 2 2v3.3c0 1.4-.9 2.6-2.2 3.1v2.1H6.4v-2.1c-1.3-.5-2.2-1.7-2.2-3.1V5.4zm1.4 1.1v1h4.8v-1H5.6zm0 2.1v1h4.8v-1H5.6z\"/>",
	quiver: "<path d=\"M9.2 1.8l1.2.6-1.2 2.4 1.5.7 1.3-2.5 1.1.6-1.6 3.1-.7 7.1-4.8-.8 1.5-7.4 1.7-3.8zm-2.4 9.7l3 .5-.3 1.7-3-.5.3-1.7z\"/>",
	augment: "<path d=\"M8 1.4l4.8 4.4L8 14.6 3.2 5.8 8 1.4zm0 2L5.1 6l2.9 5.9L10.9 6 8 3.4z\"/>",
	filigree: "<path d=\"M8 1.3l1.9 4.2 4.6.5-3.4 3.2.9 4.6L8 11.6l-4 2.2.9-4.6L1.5 6l4.6-.5L8 1.3zm0 3.2l-1 2.2-2.4.3 1.8 1.7-.5 2.4L8 9.9l2.1 1.2-.5-2.4 1.8-1.7-2.4-.3-1-2.2z\"/>",
	ingredient: "<path d=\"M6.2 1.8h3.6v1.5H9v2.3l3.6 5.9c.6 1-.1 2.4-1.3 2.4H4.7c-1.2 0-1.9-1.4-1.3-2.4L7 5.6V3.3h-.8V1.8zm-.7 8.4l-.8 1.3c-.1.2 0 .5.3.5h6c.3 0 .4-.3.3-.5l-.8-1.3H5.5z\"/>",
	cosmetic: "<circle cx=\"4.4\" cy=\"6.4\" r=\"1.5\"/><circle cx=\"7.2\" cy=\"4.4\" r=\"1.5\"/><circle cx=\"10.4\" cy=\"4.8\" r=\"1.5\"/><circle cx=\"12.2\" cy=\"7.4\" r=\"1.4\"/><path d=\"M8 7.5c2.2 0 3.9 1.6 3.9 3.6 0 1.4-1 2.4-2.3 2.4-.7 0-1.1-.3-1.6-.3s-.9.3-1.6.3c-1.3 0-2.3-1-2.3-2.4C4.1 9.1 5.8 7.5 8 7.5z\"/>",
	other: "<path d=\"M8 2.2l5.2 5.8L8 13.8 2.8 8 8 2.2z\"/>"
};

const DDO_SLOT_DISPLAY_NAMES = {
	head: "Helm", eyes: "Goggles", neck: "Necklace", trinket: "Trinket",
	cloak: "Cloak", waist: "Belt", finger: "Ring", hands: "Gloves",
	feet: "Boots", wrists: "Bracers", armor: "Armor", docent: "Docent",
	clothing: "Robe / Outfit", shield: "Shield", orb: "Orb", runearm: "Rune Arm",
	melee: "Melee Weapon", ranged: "Ranged Weapon", thrown: "Thrown Weapon",
	handwraps: "Handwraps", quiver: "Quiver", augment: "Augment",
	filigree: "Filigree", ingredient: "Ingredient", cosmetic: "Companion / Cosmetic",
	other: "Equipment"
};

const DDO_AUGMENT_COLORS = {
	red: "#ef4444", blue: "#3b82f6", yellow: "#eab308", green: "#22c55e",
	purple: "#a855f7", orange: "#f97316", colorless: "#94a3b8",
	sun: "#f59e0b", moon: "#60a5fa", soulforge: "#06b6d4"
};

let _slot_Sprites_Injected = false;
function _ensure_Slot_Sprite_Symbols()
{
	if(_slot_Sprites_Injected || typeof document === "undefined") { return; }
	const defs = document.querySelector("#dr_Icon_Sprite_Sheet defs");
	if(!defs) { return; }
	_slot_Sprites_Injected = true;
	const keys = Object.keys(DDO_SLOT_SVG_PATHS);
	const parts = new Array(keys.length);
	for(let i = 0; i < keys.length; i++)
	{
		parts[i] = "<symbol id = \"slot_" + keys[i] + "\" viewBox = \"0 0 16 16\">" + DDO_SLOT_SVG_PATHS[keys[i]] + "</symbol>";
	}
	defs.insertAdjacentHTML("beforeend", parts.join(""));
}

function render_Slot_SVG_HTML(slot_Key, cls_Extra = "", color_Override = "")
{
	_ensure_Slot_Sprite_Symbols();
	const key = DDO_SLOT_SVG_PATHS[slot_Key] ? slot_Key : "other";
	const st = color_Override ? (" style = \"color:" + color_Override + ";\"") : "";
	if(_slot_Sprites_Injected)
	{
		return "<svg class = \"slot_Svg_Icon " + cls_Extra + "\" viewBox = \"0 0 16 16\" width = \"14\" height = \"14\" aria-hidden = \"true\"" + st + "><use href = \"#slot_" + key + "\"/></svg>";
	}
	return "<svg class = \"slot_Svg_Icon " + cls_Extra + "\" viewBox = \"0 0 16 16\" width = \"14\" height = \"14\" aria-hidden = \"true\"" + st + ">" + DDO_SLOT_SVG_PATHS[key] + "</svg>";
}

function resolve_Item_Slot_Keys(item_Key, tt, meta, raw_Type, item_Obj)
{
	if(item_Key && DDO_MULTI_SLOT_ITEMS[item_Key])
	{
		return DDO_MULTI_SLOT_ITEMS[item_Key].slots.slice();
	}
	const tt_T = String((tt && tt.t) || "").trim();
	const tt_S = String((tt && tt.s) || "").trim();
	const wt = String((meta && meta.wt) || "");
	const name = String((item_Obj && item_Obj.item_Name) || item_Key || "");

	if(raw_Type === "Crafting_Ingredient" || wt === "I" || /\b(ingredient|raw|material)\b/i.test(tt_T)) { return ["ingredient"]; }
	if(raw_Type === "Creature_Companion" || raw_Type === "Cosmetic" || (item_Obj && Array.isArray(item_Obj.drop_Table) && item_Obj.drop_Table.includes("Creature_Companion_Drop"))) { return ["cosmetic"]; }
	if(raw_Type === "Filigree" || /filigree/i.test(tt_T) || /\bFiligree\b/i.test(name)) { return ["filigree"]; }
	if(wt === "G" || /^(Red|Blue|Yellow|Green|Purple|Orange|Colorless|Sun|Moon|Soulforge|Augment)$/i.test(tt_T) || /^Isle of Dread:\s*(Horn|Scale|Fang|Claw)/i.test(tt_T)) { return ["augment"]; }

	// Specific DDO equipment slots
	if(/^(Helm|Helmet)$/i.test(tt_T) || /^Head$/i.test(tt_S)) { return ["head"]; }
	if(/^Goggles$/i.test(tt_T) || /^Eye$/i.test(tt_S)) { return ["eyes"]; }
	if(/^Necklace$/i.test(tt_T) || /^Neck$/i.test(tt_S) || /^Collar$/i.test(tt_T)) { return ["neck"]; }
	if(/^Trinket$/i.test(tt_T) || /^Trinket$/i.test(tt_S)) { return ["trinket"]; }
	if(/^Cloak$/i.test(tt_T) || /^Back$/i.test(tt_S)) { return ["cloak"]; }
	if(/^Belt$/i.test(tt_T) || /^Waist$/i.test(tt_S)) { return ["waist"]; }
	if(/^Ring$/i.test(tt_T) || /^Finger$/i.test(tt_S)) { return ["finger"]; }
	if(/^Gloves$/i.test(tt_T) || /^Hand$/i.test(tt_S)) { return ["hands"]; }
	if(/^Boots$/i.test(tt_T) || /^Feet$/i.test(tt_S)) { return ["feet"]; }
	if(/^Bracers$/i.test(tt_T) || /^Wrist$/i.test(tt_S)) { return ["wrists"]; }
	if(/^Docent$/i.test(tt_T)) { return ["docent"]; }
	if(/^(Clothing|Robe|Outfit)$/i.test(tt_T)) { return ["clothing"]; }
	if(/(Light|Medium|Heavy)\s*Armor|^Armor$/i.test(tt_T) || /^Armor$/i.test(tt_S)) { return ["armor"]; }
	if(/^(Buckler|Small|Large|Tower)$/i.test(tt_T) || /Shield/i.test(tt_T)) { return ["shield"]; }
	if(/^Orb$/i.test(tt_T)) { return ["orb"]; }
	if(/Rune\s*Arm/i.test(tt_T) || wt === "R") { return ["runearm"]; }
	if(/Quiver/i.test(tt_T)) { return ["quiver"]; }
	if(/Handwrap/i.test(tt_T)) { return ["handwraps"]; }
	if(/^Thrown$/i.test(tt_S) || /(Shuriken|Dart|Throwing)/i.test(tt_T)) { return ["thrown"]; }
	if(/^Ranged$/i.test(tt_S) || /(Bow|Crossbow)/i.test(tt_T)) { return ["ranged"]; }
	if(wt === "W" || /^(One-handed|Two-handed|Simple|Martial|Exotic)$/i.test(tt_S) || /(Sword|Axe|Mace|Dagger|Staff|Club|Maul|Hammer|Scimitar|Rapier|Khopesh|Falchion|Kama|Kukri|Quarterstaff|Scepter|Sickle|Pick|Spear|Lance|Morningstar)/i.test(tt_T)) { return ["melee"]; }
	if(wt === "A") { return ["armor"]; }
	if(wt === "S") { return ["shield"]; }
	return ["other"];
}

const _ITEM_VIS_CLASS_CACHE = new Map();
let _item_Vis_Cache_Has_TT = false;
let _item_Vis_Cache_Has_Legacy = false;

function _get_Any_Dat_Item_Profile(item_Key)
{
	if(!item_Key) { return null; }
	if(typeof DAT_ITEM_PROFILES !== "undefined" && DAT_ITEM_PROFILES && DAT_ITEM_PROFILES[item_Key])
	{
		return DAT_ITEM_PROFILES[item_Key];
	}
	if(typeof DAT_LEGACY_ITEM_PROFILES !== "undefined" && DAT_LEGACY_ITEM_PROFILES && DAT_LEGACY_ITEM_PROFILES[item_Key])
	{
		return DAT_LEGACY_ITEM_PROFILES[item_Key];
	}
	return null;
}

function _dat_Armor_Type_To_Label(a_Type)
{
	const map = { Cloth: "Clothing", Light: "Light Armor", Medium: "Medium Armor", Heavy: "Heavy Armor", Docent: "Docent" };
	return map[String(a_Type || "")] || "";
}

function get_Item_Visual_Class(item_Key, item_Obj = null)
{
	const has_TT = (typeof ITEM_TOOLTIPS !== "undefined" && Boolean(ITEM_TOOLTIPS));
	const has_Legacy = (typeof DAT_LEGACY_ITEM_PROFILES !== "undefined" && Boolean(DAT_LEGACY_ITEM_PROFILES));
	if(has_TT !== _item_Vis_Cache_Has_TT || has_Legacy !== _item_Vis_Cache_Has_Legacy)
	{
		_ITEM_VIS_CLASS_CACHE.clear();
		_item_Vis_Cache_Has_TT = has_TT;
		_item_Vis_Cache_Has_Legacy = has_Legacy;
	}
	const raw_Type = String((item_Obj && item_Obj.item_Type) || "");
	const is_Rare_Table = Boolean(item_Obj && Array.isArray(item_Obj.drop_Table) && item_Obj.drop_Table.includes("Rare_Item_Drop"));
	const is_Comp_Table = Boolean(item_Obj && Array.isArray(item_Obj.drop_Table) && item_Obj.drop_Table.includes("Creature_Companion_Drop"));
	const cache_Key = item_Key ? (item_Key + "|" + (is_Rare_Table ? 1 : 0) + "|" + (is_Comp_Table ? 1 : 0) + "|" + raw_Type) : "";
	if(cache_Key && _ITEM_VIS_CLASS_CACHE.has(cache_Key))
	{
		return _ITEM_VIS_CLASS_CACHE.get(cache_Key);
	}
	const tt = (has_TT && item_Key) ? ITEM_TOOLTIPS[item_Key] : null;
	const dp_Fallback = (!tt && item_Key) ? _get_Any_Dat_Item_Profile(item_Key) : null;
	const tt_Eff = tt || (dp_Fallback ? {
		s: dp_Fallback.slot === "Cloak" ? "Back" : (dp_Fallback.slot || ""),
		t: (dp_Fallback.w && dp_Fallback.w.wt) || (dp_Fallback.a && dp_Fallback.a.aType ? (_dat_Armor_Type_To_Label(dp_Fallback.a.aType) || dp_Fallback.slot) : (dp_Fallback.slot || "")),
		b: dp_Fallback.bind || "",
		e: Array.isArray(dp_Fallback.eff) ? dp_Fallback.eff : []
	} : null);
	const meta = (typeof get_Dat_Item_Meta === "function" && item_Key) ? get_Dat_Item_Meta(item_Key) : null;
	const tt_T = String((tt_Eff && tt_Eff.t) || "");
	const tt_S = String((tt_Eff && tt_Eff.s) || "");
	const is_Artifact = Boolean(meta && meta.ma === 1);
	const anomalies = (meta && Array.isArray(meta.q)) ? meta.q.slice() : [];

	const slot_Keys = resolve_Item_Slot_Keys(item_Key, tt_Eff, meta, raw_Type, item_Obj);
	const is_Multi_Slot = slot_Keys.length > 1;
	const primary_Slot = slot_Keys[0] || "other";

	let cat = "other";
	let cat_Label = "Equipment";
	let cls = "it_Cat_Other";
	if(is_Artifact) { cat = "artifact"; cat_Label = "Minor Artifacts"; cls = "it_Cat_Artifact"; }
	else if(primary_Slot === "ingredient") { cat = "ingredient"; cat_Label = "Crafting & Ingredients"; cls = "it_Cat_Ingredient"; }
	else if(primary_Slot === "cosmetic") { cat = "cosmetic"; cat_Label = "Companions & Cosmetics"; cls = "it_Cat_Cosmetic"; }
	else if(primary_Slot === "augment" || primary_Slot === "filigree") { cat = "augment"; cat_Label = "Augments & Filigrees"; cls = "it_Cat_Augment"; }
	else if(primary_Slot === "melee" || primary_Slot === "ranged" || primary_Slot === "thrown" || primary_Slot === "handwraps" || primary_Slot === "runearm" || primary_Slot === "orb" || primary_Slot === "quiver")
	{
		cat = "weapon"; cat_Label = "Weapons & Off-Hand"; cls = "it_Cat_Weapon";
	}
	else if(primary_Slot === "armor" || primary_Slot === "docent" || primary_Slot === "clothing" || primary_Slot === "shield")
	{
		cat = "armor"; cat_Label = "Armor & Shields"; cls = "it_Cat_Armor";
	}
	else if(["head", "eyes", "neck", "trinket", "cloak", "waist", "finger", "hands", "feet", "wrists"].includes(primary_Slot))
	{
		cat = "accessory"; cat_Label = "Accessories & Gear"; cls = "it_Cat_Accessory";
	}

	let slot_Label = "";
	if(is_Multi_Slot && DDO_MULTI_SLOT_ITEMS[item_Key])
	{
		slot_Label = DDO_MULTI_SLOT_ITEMS[item_Key].label;
	}
	else if(is_Multi_Slot)
	{
		slot_Label = "Multi-Slot: " + slot_Keys.map(sk => DDO_SLOT_DISPLAY_NAMES[sk] || sk).join(" / ");
	}
	else if(is_Artifact)
	{
		slot_Label = "Minor Artifact · " + (tt_T || DDO_SLOT_DISPLAY_NAMES[primary_Slot] || "Gear");
	}
	else if(primary_Slot === "shield" && /^(Small|Large|Tower)$/i.test(tt_T))
	{
		slot_Label = tt_T + " Shield";
	}
	else if(primary_Slot === "augment" && tt_T)
	{
		slot_Label = /Augment|Isle of Dread/i.test(tt_T) ? tt_T : (tt_T + " Augment");
	}
	else
	{
		slot_Label = tt_T || DDO_SLOT_DISPLAY_NAMES[primary_Slot] || tt_S || raw_Type.replace(/_/g, " ");
	}

	// Augment crystal color tint when applicable
	let aug_Tint = "";
	if(primary_Slot === "augment" && tt_T)
	{
		const lc = tt_T.toLowerCase();
		if(DDO_AUGMENT_COLORS[lc]) { aug_Tint = DDO_AUGMENT_COLORS[lc]; }
	}

	let icon_HTML = "";
	if(is_Multi_Slot)
	{
		const multi_Meta = item_Key ? DDO_MULTI_SLOT_ITEMS[item_Key] : null;
		const sep_Sym = (multi_Meta && multi_Meta.mode === "both") ? "+" : "/";
		icon_HTML = "<span class = \"slot_Multi_Badge\" title = \"" + escape_HTML_Attribute(slot_Label) + "\">"
			+ slot_Keys.map(sk => render_Slot_SVG_HTML(sk, cls)).join("<span class = \"slot_Multi_Sep\">" + sep_Sym + "</span>")
			+ "</span>";
	}
	else
	{
		icon_HTML = render_Slot_SVG_HTML(primary_Slot, cls, aug_Tint);
	}

	const out = {
		cat: cat,
		cat_Label: cat_Label,
		glyph: icon_HTML,
		slot_Keys: slot_Keys,
		is_Multi_Slot: is_Multi_Slot,
		cls: cls,
		slot_Label: slot_Label,
		binding: (tt_Eff && tt_Eff.b) ? String(tt_Eff.b) : "",
		is_Artifact: is_Artifact,
		is_Rare: is_Rare_Table,
		has_Anomaly: anomalies.length > 0,
		anomalies: anomalies,
		tt: tt,
		meta: meta,
		_effects_Lower: (tt_Eff && Array.isArray(tt_Eff.e) && tt_Eff.e.length > 0) ? tt_Eff.e.join(" ").toLowerCase() : ""
	};
	if(cache_Key) { _ITEM_VIS_CLASS_CACHE.set(cache_Key, out); }
	return out;
}

/* ---------- 0B. Difficulty-Calculated Ingredient Quantities Engine ---------- */
function get_Difficulty_Ingredient_Calc(ing_Label, row, diff)
{
	const txt = String(ing_Label || "").trim();
	if(!txt) { return null; }
	const d = diff || "Elite";
	const tier = (row && row.adventure_Tier) ? String(row.adventure_Tier) : "";
	const is_Raid = Boolean(row && row.adventure_Type === "Raid");
	const is_Wild = Boolean(row && row.adventure_Type === "Adventure Area");
	const lvl = Number((row && row.level) || 0);
	const r_Skulls = (d === "Reaper" && typeof get_Preferred_Reaper_Level === "function") ? Math.max(1, Number(get_Preferred_Reaper_Level(row) || 1)) : 0;

	const fmt = (avg, range_Txt, varies = true, detail = "") => ({
		avg: avg,
		range_Text: range_Txt,
		badge_Text: "×" + (Number.isInteger(avg) ? String(avg) : Number(avg.toFixed(1))),
		detail_Text: detail || (range_Txt + " (" + d + ")"),
		varies: varies
	});

	// 1. Chill of Ravenloft — Bleak Components (1d4+1 C/N, 1d4+2 H, 1d4+3 E/R; Raid 25 each)
	if(/Bleak Component/i.test(txt))
	{
		if(is_Raid) { return fmt(25, "25 each", false, "25 per raid chest"); }
		if(d === "Casual" || d === "Normal") { return fmt(3.5, "2–5 (1d4+1)"); }
		if(d === "Hard") { return fmt(4.5, "3–6 (1d4+2)"); }
		return fmt(5.5, "4–7 (1d4+3)");
	}
	// 2. Isle of Dread — Dinosaur Bone Components / Black Pearl (1d4 C, 1d4+1 N, 1d4+2 H, 1d4+3 E/R; Raid 25 + 50 Pearls)
	if(/Black Pearl/i.test(txt) && !/Dinosaur Bone/i.test(txt))
	{
		return is_Raid ? fmt(50, "50", false, "50 Black Pearls per raid chest") : fmt(1, "1–2", false);
	}
	if(/Dinosaur Bone/i.test(txt))
	{
		if(is_Raid) { return fmt(25, "25 each + 50 Pearls", false, "25 of each fossil + 50 Black Pearls per raid chest"); }
		if(d === "Casual") { return fmt(2.5, "1–4 (1d4)"); }
		if(d === "Normal") { return fmt(3.5, "2–5 (1d4+1)"); }
		if(d === "Hard") { return fmt(4.5, "3–6 (1d4+2)"); }
		return fmt(5.5, "4–7 (1d4+3)");
	}
	// 3. Terror of Demogorgon — Darklake / Abyssal Gems (1d4+1 C/N, 1d4+2 H, 1d4+3 E/R)
	if(/Darklake|Abyssal Gem/i.test(txt))
	{
		if(d === "Casual" || d === "Normal") { return fmt(3.5, "2–5 (1d4+1)"); }
		if(d === "Hard") { return fmt(4.5, "3–6 (1d4+2)"); }
		return fmt(5.5, "4–7 (1d4+3)");
	}
	// 4. Slave Lords Ingredients (C: ~1, N: 1d3+2 + 10% x10 = 4.6, H: 1d3+5 + 10% x20 = 8.2, E/R: 1d3+8 + 10% x30 = 11.9)
	if(/Slave Lords/i.test(txt))
	{
		if(d === "Casual") { return fmt(1, "1–2", true, "1 (1% chance of 2) on Casual"); }
		if(d === "Normal") { return fmt(4.6, "3–5 (10% ×10)", true, "1d3+2 standard + 10% jackpot of 10 (Normal)"); }
		if(d === "Hard") { return fmt(8.2, "6–8 (10% ×20)", true, "1d3+5 standard + 10% jackpot of 20 (Hard)"); }
		return fmt(11.9, "9–11 (10% ×30)", true, "1d3+8 standard + 10% jackpot of 30 (" + d + ")");
	}
	// 5. Gianthold Relics, Dragonscales & Commendations of Heroism (C/N: 1, H: 1d2 = 1.5, E/R: 1d2+1 = 2.5)
	if(/Gianthold Relic|Dragonscale|Commendation of Heroism/i.test(txt))
	{
		if(d === "Casual" || d === "Normal") { return fmt(1, "1", true, "1 per chest (" + d + ")"); }
		if(d === "Hard") { return fmt(1.5, "1–2 (1d2)", true, "1–2 per chest (Hard)"); }
		return fmt(2.5, "2–3 (1d2+1)", true, "2–3 per chest (" + d + ")");
	}
	// 6. Tokens of the Twelve (C: ~0.2 from frags, N: ~0.5–1, H: 1, E/R: 2)
	if(/Token of the Twelve|Tokens of the Twelve/i.test(txt))
	{
		if(d === "Casual") { return fmt(0.2, "16–22 frags", true, "~0.2 Token (16–22 Token Fragments on Casual)"); }
		if(d === "Normal") { return fmt(0.7, "0–1 (+frags)", true, "50%–100% of 1 Token or ~38 frags (Normal)"); }
		if(d === "Hard") { return fmt(1, "1 (+frags)", true, "1 Token (+ bonus fragments on Hard)"); }
		return fmt(2, "1–2 (+frags)", true, "2 Tokens in most Epic Eberron end chests (" + d + ")");
	}
	// 7. Threads of Fate (Legendary Raids — scales cleanly by raid level, difficulty & Reaper skulls)
	if(/Threads? of Fate/i.test(txt))
	{
		const base_N = lvl >= 34 ? 22 : (lvl >= 32 ? 18 : (lvl >= 30 ? 15 : 12));
		if(d === "Casual") { return fmt(Math.round(base_N * 0.5), "~" + Math.round(base_N * 0.5), true, "Reduced raid yield (Casual)"); }
		if(d === "Normal") { return fmt(base_N, base_N + "–" + (base_N + 4), true, "Standard Normal raid yield"); }
		if(d === "Hard") { const v = Math.round(base_N * 1.35); return fmt(v, v + "–" + (v + 5), true, "Hard raid yield"); }
		if(d === "Elite") { const v = Math.round(base_N * 1.75); return fmt(v, v + "–" + (v + 6), true, "Elite raid yield"); }
		const v_R = Math.round(base_N * (1.85 + 0.08 * r_Skulls));
		return fmt(v_R, v_R + "–" + (v_R + 8), true, "Reaper " + r_Skulls + " raid yield");
	}
	// 8. Ravenloft — Vistani Totems (1 guaranteed + scaling bonus roll on H/E/R)
	if(/Vistani Totem/i.test(txt))
	{
		if(is_Wild) { return fmt(1, "1", false, "1 per wilderness chest"); }
		if(d === "Casual") { return fmt(1.1, "1 (10% +1)", true, "1 guaranteed + 10% bonus (Casual)"); }
		if(d === "Normal") { return fmt(1.3, "1 (30% +1)", true, "1 guaranteed + 30% bonus (Normal)"); }
		if(d === "Hard") { return fmt(1.4, "1 (40% +1)", true, "1 guaranteed + 40% bonus (Hard)"); }
		return fmt(2, "2", true, "1 + guaranteed bonus totem (" + d + ")");
	}
	// 9. Saltmarsh — Saltmeadow Hay (1d4 all diffs) & Star / Nebula Fragments (scaling by difficulty)
	if(/Saltmeadow Hay/i.test(txt))
	{
		return fmt(2.5, "1–4 (1d4)", false, "1–4 Saltmeadow Hay on all difficulties");
	}
	if(/Star Fragment|Star & Nebula/i.test(txt))
	{
		if(d === "Casual" || d === "Normal") { return fmt(1.2, "1–2 (34% bonus)", true, "1–2 Star Fragments on " + d); }
		if(d === "Hard") { return fmt(2.3, "2–3 (67% bonus)", true, "2–3 Star Fragments on Hard"); }
		return fmt(3.5, "3–4 (100% bonus)", true, "3–4 Star Fragments + Nebula chance (" + d + ")");
	}
	if(/Nebula Fragment/i.test(txt))
	{
		if(d === "Casual" || d === "Normal") { return fmt(0.15, "~15% ×1", true, "Rare drop on " + d); }
		if(d === "Hard") { return fmt(0.25, "~25% ×1", true, "Uncommon drop on Hard"); }
		return fmt(0.4, "~40% ×1", true, "Higher drop chance on " + d);
	}
	// 10. Epic S/S/S Antique Crafting Mats (1d10+10 across all Epic difficulties!)
	if(/Glowing Fen Mushroom|Desert Sand Crystal|Vault Key|Medal of House Deneith|Scrap of Patterned Cloth|Crystallized Spiderweb|Fractured Sliver of Time/i.test(txt))
	{
		return fmt(15.5, "11–20 (1d10+10)", false, "11–20 per Epic chest on all difficulties");
	}
	// 11. Codex Runes (Legendary Shroud: 1d101+49 = avg 100)
	if(/Codex Rune/i.test(txt))
	{
		return fmt(100, "50–150 (1d101+49)", false, "50–150 Codex Runes per Legendary Shroud chest");
	}
	// 12. Sharn Nearly Finished Mats, Feywild Crafting Mats, Vecna Forbidden Knowledge Mats (modern 1d4+1/+2/+3 curve)
	if(/Sharn Nearly Finished|Feywild Crafting|Forbidden Knowledge/i.test(txt))
	{
		if(is_Wild) { return fmt(2.5, "1–4", false, "Wilderness chest base quantity"); }
		if(d === "Casual") { return fmt(2.5, "1–4 (1d4)"); }
		if(d === "Normal") { return fmt(3.5, "2–5 (1d4+1)"); }
		if(d === "Hard") { return fmt(4.5, "3–6 (1d4+2)"); }
		return fmt(5.5, "4–7 (1d4+3)");
	}
	// 13. Keep on the Borderlands — Ethereal Ingots (~1 per chest)
	if(/Ethereal Ingot/i.test(txt))
	{
		return fmt(1, "1 (~80%)", false, "1 Ethereal Ingot (~80% per chest) + Feather chance");
	}
	// 14. Adamantine Ore (x15)
	if(/Adamantine Ore/i.test(txt))
	{
		return fmt(15, "15", false, "15 Ore per Relic of a Sovereign Past run");
	}
	// 15. Green Steel / Legendary Green Steel / Thunder-Forged / ToEE / Eveningstar Commendations
	if(/Green Steel|Thunder-Forged|ToEE Elemental|Eveningstar Commendation|Dragontouched|Shavarath|Dreaming Dark|Alchemical/i.test(txt))
	{
		if(d === "Casual" || d === "Normal") { return fmt(2, "1–3", true, "Standard " + d + " chest mats"); }
		if(d === "Hard") { return fmt(3, "2–4", true, "Hard chest mats"); }
		return fmt(4, "3–5", true, d + " chest mats");
	}
	// Fallback for explicit dice notation in drop_Quantity like "~1d6"
	const dm = txt.match(/(\d+)d(\d+)(?:\s*\+\s*(\d+))?/i);
	if(dm)
	{
		const cnt = Number(dm[1]), die = Number(dm[2]), add = Number(dm[3] || 0);
		const avg = cnt * (die + 1) / 2 + add;
		return fmt(avg, (cnt + add) + "–" + (cnt * die + add), false, txt);
	}
	return null;
}

/* ---------- 0C. Monster Champion & Mysterious Remnant Estimator ---------- */
// Based on verified DDO Monster Manual kill totals (850 quests) + Champion Remnant Chest table:
//   Hard: 95% 2d3 (avg 4.0) + 5% jackpot 2d10+20 (avg 31.0) => 5.35 Remnants / Champion chest
//   Elite & Reaper: 95% 2d10 (avg 11.0) + 5% jackpot 4d10+40 (avg 62.0) => 13.55 Remnants / Champion chest
function estimate_Quest_Champions_And_Remnants(row, diff_Override = "")
{
	const empty = { eligible: false, reason: "", kills: 0, kill_Source: "", champs: 0, chests: 0, remnants: 0, per_Chest: 0, spawn_Rate: 0, curve: [] };
	if(!row) { return empty; }
	const q_Type = String(row.adventure_Type || "");
	if(q_Type === "Adventure Area" || q_Type === "Challenge" || q_Type === "Seasonal / Event")
	{
		return Object.assign(empty, { reason: "Champions do not spawn in " + q_Type + "s" });
	}
	const diff = diff_Override || (typeof get_Effective_Difficulty === "function" ? get_Effective_Difficulty(row) : "Elite");
	const base_Lvl = Number(row.level || 0);
	const r_ID = get_Row_ID(row);

	// Resolve expected enemy kills from our 850-quest Monster Manual / Bestiary table (fallback to quest length)
	let kills = 0;
	let kill_Source = "est";
	if(typeof DEFAULT_QUEST_KILL_TOTALS !== "undefined" && DEFAULT_QUEST_KILL_TOTALS && Array.isArray(DEFAULT_QUEST_KILL_TOTALS[r_ID]))
	{
		const kt = DEFAULT_QUEST_KILL_TOTALS[r_ID];
		kills = Number(kt[0] || kt[2] || 0);
		if(kills > 0) { kill_Source = "bestiary"; }
	}
	if(kills <= 0)
	{
		const len = String(row.adventure_Length || "");
		kills = len === "Short" ? 18 : (len === "Medium" ? 32 : (len === "Long" ? 48 : (len === "Very Long" ? 68 : 28)));
		if(q_Type === "Raid") { kills = Math.max(kills, 36); }
	}

	const r_Skulls = (typeof get_Preferred_Reaper_Level === "function") ? Math.max(1, Number(get_Preferred_Reaper_Level(row) || 1)) : 1;
	const eval_Diff = (dk) =>
	{
		if(dk === "Casual" || dk === "Normal")
		{
			return { diff: dk, eligible: false, champs: 0, chests: 0, remnants: 0, per_Chest: 0, spawn_Rate: 0 };
		}
		// Monster Champions require effective dungeon/monster level >= 4 (Hard = L+1, Elite/Reaper = L+2)
		const eff_Lvl = base_Lvl + (dk === "Hard" ? 1 : 2);
		if(base_Lvl > 0 && eff_Lvl < 4)
		{
			return { diff: dk, eligible: false, champs: 0, chests: 0, remnants: 0, per_Chest: 0, spawn_Rate: 0 };
		}
		const spawn_Rate = dk === "Hard" ? 0.07 : (dk === "Elite" ? 0.11 : Math.min(0.30, 0.12 + 0.014 * r_Skulls));
		const per_Chest = dk === "Hard" ? 5.35 : 13.55;
		const chest_Chance = 0.50; // ~50% of Champions drop a Mysterious Remnant chest
		const champs = kills * spawn_Rate;
		const chests = champs * chest_Chance;
		const remnants = chests * per_Chest;
		return {
			diff: dk,
			eligible: true,
			champs: Number(champs.toFixed(1)),
			chests: Number(chests.toFixed(1)),
			remnants: Math.round(remnants),
			per_Chest: per_Chest,
			spawn_Rate: spawn_Rate
		};
	};

	const cur = eval_Diff(diff);
	const curve = LOOT_DIFF_KEYS.map((dk, di) =>
	{
		const ev = eval_Diff(dk);
		return { diff: dk, short: LOOT_DIFF_SHORT[di], champs: ev.champs, remnants: ev.remnants, active: dk === diff };
	});
	const reason = !cur.eligible
		? ((diff === "Casual" || diff === "Normal") ? "Champions only spawn on Hard, Elite & Reaper" : "Effective level below 4 (no Champions)")
		: "";
	return {
		eligible: cur.eligible,
		reason: reason,
		kills: kills,
		kill_Source: kill_Source,
		champs: cur.champs,
		chests: cur.chests,
		remnants: cur.remnants,
		per_Chest: cur.per_Chest,
		spawn_Rate: cur.spawn_Rate,
		reaper_Skulls: r_Skulls,
		curve: curve
	};
}

function format_Loot_Pct_Compact(prob)
{
	const p = Number(prob || 0) * 100;
	if(p <= 0) { return "0%"; }
	if(p >= 99.95) { return "100%"; }
	if(p < 0.1) { return p.toFixed(2) + "%"; }
	if(p < 10) { return Number(p.toFixed(1)) + "%"; }
	return Math.round(p) + "%";
}

function format_Loot_Pct_Detailed(prob)
{
	const p = Number(prob || 0) * 100;
	if(p <= 0) { return "0%"; }
	if(p >= 99.99) { return "100%"; }
	if(p < 1) { return p.toFixed(2) + "%"; }
	if(p < 10) { return Number(p.toFixed(2)) + "%"; }
	return Number(p.toFixed(1)) + "%";
}

function compute_Expected_Runs_Stats(prob)
{
	const p = Math.max(0, Math.min(1, Number(prob || 0)));
	if(p <= 0) { return { avg: Infinity, r50: Infinity, r90: Infinity, label: "—" }; }
	if(p >= 0.9999) { return { avg: 1, r50: 1, r90: 1, label: "1 run" }; }
	const avg = 1 / p;
	const r50 = Math.ceil(Math.log(0.5) / Math.log(1 - p));
	const r90 = Math.ceil(Math.log(0.1) / Math.log(1 - p));
	return {
		avg: avg,
		r50: r50,
		r90: r90,
		label: (avg >= 100 ? Math.round(avg) : avg.toFixed(1)) + " avg · " + r90 + " (90%)"
	};
}

function get_Mythic_Rate_For_Difficulty(meta, diff)
{
	if(!meta || !Array.isArray(meta.my) || meta.my.length < 2) { return { any: 0, tier2: 0, tier2_Share: 0 }; }
	const elite_Base = Number(meta.my[0] || 0) / 100;
	const t2_Share = Number(meta.my[1] || 0) / 100;
	if(elite_Base <= 0) { return { any: 0, tier2: 0, tier2_Share: 0 }; }
	let any = elite_Base;
	if(diff === "Casual") { any = elite_Base >= 0.30 ? 0.10 : (elite_Base * 0.30); }
	else if(diff === "Normal") { any = elite_Base >= 0.30 ? 0.07 : (elite_Base * 0.25); }
	else if(diff === "Hard") { any = elite_Base >= 0.30 ? 0.14 : (elite_Base * 0.45); }
	return {
		any: Math.max(0, Math.min(1, any)),
		tier2: Math.max(0, Math.min(1, any * t2_Share)),
		tier2_Share: t2_Share
	};
}

function get_Scaling_Badge_Info(pa, raw_Base, is_Flat_Cap = false)
{
	if(pa < 0)
	{
		return { kind: "inverted", short: "⚠ Inverted", cls: "cp_Scale_Inv", desc: "Inverted scaling — Discovery, VIP, and Reaper skull bonuses actively LOWER this drop rate!" };
	}
	if(pa > 0)
	{
		return { kind: "boosted", short: "↑ Boosted", cls: "cp_Scale_Boost", desc: "Scales with Elixir of Discovery, VIP Loyalty, Djinn Boost, and Reaper skulls." };
	}
	if(raw_Base >= 0.999 && !is_Flat_Cap)
	{
		return { kind: "guaranteed", short: "✓ 100%", cls: "cp_Scale_Guar", desc: "Guaranteed roll on this difficulty." };
	}
	return { kind: "flat", short: "= Flat", cls: "cp_Scale_Flat", desc: "Flat drop rate — unaffected by Discovery Elixirs, VIP Loyalty, Djinn Boost, or Reaper skulls." };
}

// Builds a unified, real-DDO parallel-roll model for every chest + End Reward + Generic loot in a quest row.
// Caches per-row model keyed by active difficulty/bonus/ransack/optionals so chest_Properties & available_Items share 1 build!
function build_Quest_Chest_Models(row, diff_Override = "", bonus_Override = null, opts_Flags = null)
{
	if(!row) { return { chests: [], end_Reward: null, generic: null, diff: "Elite", bonus: 0, reaper_Hit: 0, ransack: { count: 0, is_Ransacked: false, is_Warning: false } }; }
	const include_Curves = !opts_Flags || opts_Flags.include_Curves !== false;
	const diff = diff_Override || (typeof get_Effective_Difficulty === "function" ? get_Effective_Difficulty(row) : "Elite");
	const bonus = (bonus_Override !== null && bonus_Override !== undefined)
		? Number(bonus_Override)
		: (typeof get_Total_Named_Item_Bonus === "function" ? get_Total_Named_Item_Bonus(row) : 0);
	const reaper_Hit = (diff === "Reaper")
		? Math.min(1, 0.01 + 0.01 * (typeof get_Preferred_Reaper_Level === "function" ? get_Preferred_Reaper_Level(row) : 1))
		: 0;
	const opts = row.optional_Objectives || [];
	let opt_Bits = 0;
	for(let oi = 0; oi < opts.length && oi < 30; oi++) { if(opts[oi] && opts[oi].included) { opt_Bits |= (1 << oi); } }
	const ransack = typeof get_Quest_Ransack_Info === "function" ? get_Quest_Ransack_Info(row) : { count: 0, is_Ransacked: false, is_Warning: false, reset_Text: "" };
	const plat_Ver = (typeof row._platinum_Breakdown === "object" && row._platinum_Breakdown) ? (row._platinum_Breakdown.total_PP || 0) : 0;
	const m_Key = diff + "|" + bonus + "|" + reaper_Hit + "|" + ransack.count + "|" + opt_Bits + "|" + plat_Ver + "|" + (typeof ITEM_TOOLTIPS !== "undefined" ? 1 : 0);
	if(row._chest_Model_Cache && row._chest_Model_Cache_Key === m_Key && (!include_Curves || row._chest_Model_Cache_Has_Curves))
	{
		return row._chest_Model_Cache;
	}
	const chest_Props = row.chest_Properties || {};
	const buckets = typeof get_Row_Chest_Buckets === "function" ? get_Row_Chest_Buckets(row) : { chests: [], end_Items: [] };
	const bd = row._platinum_Breakdown || ((typeof compute_Row_Platinum_Breakdown === "function") ? compute_Row_Platinum_Breakdown(row) : null);
	const lock_Info = (typeof get_Quest_Lock_Display_Info === "function") ? get_Quest_Lock_Display_Info(row, diff) : { locked_Chests: 0, dc_Short: "", dc_Detail: "", dc_Source: "", wiki_Url: "" };

	const sorted_Entries = buckets.chests.slice().sort((a, b) => compare_Chest_Names(a.name, b.name));
	const chest_Models = [];

	for(let i = 0; i < sorted_Entries.length; i++)
	{
		const ch_Entry = sorted_Entries[i];
		const chest_Name = ch_Entry.name;
		const d_Info = typeof get_Chest_Display_Name === "function"
			? get_Chest_Display_Name(chest_Name, row)
			: { short: chest_Name.replace(/_/g, " "), full: chest_Name.replace(/_/g, " ") };
		const is_Optional = ch_Entry.opt_Idx >= 0;
		const opt_Obj = (is_Optional && ch_Entry.opt_Idx < opts.length) ? opts[ch_Entry.opt_Idx] : null;
		const opt_Included = !is_Optional || Boolean(opt_Obj && opt_Obj.included);

		const rolls = [];
		let total_SXP = 0;
		let total_RF = 0;
		let primary_Roll = null;
		let rare_Roll = null;
		let has_Mythic_Any = false;
		let max_Mythic_Pct = 0;
		let has_Reaper_Any = false;

		for(let c = 0; c < SENTIENT_CHANNEL_DEFS.length; c++)
		{
			const ch_Def = SENTIENT_CHANNEL_DEFS[c];
			const raw_B = ch_Entry.by_Table.get(ch_Def.table);
			const b = (raw_B && typeof get_Difficulty_Filtered_Bucket === "function") ? get_Difficulty_Filtered_Bucket(raw_B, diff) : raw_B;
			const ev = evaluate_Chest_Channel(row, chest_Name, ch_Def, diff, bonus, chest_Props);
			if(!ev.active) { continue; }

			// Build 5-difficulty curve only when needed (tooltip/modal); table cell renders skip 5x channel evaluations!
			const curve = [];
			if(include_Curves)
			{
				for(let di = 0; di < LOOT_DIFF_KEYS.length; di++)
				{
					const dk = LOOT_DIFF_KEYS[di];
					const dev = evaluate_Chest_Channel(row, chest_Name, ch_Def, dk, bonus, chest_Props);
					curve.push({ diff: dk, short: LOOT_DIFF_SHORT[di], base: dev.raw_Base, eff: dev.eff_Gate, pool: dev.pool_Chance, active: dk === diff });
				}
			}

			const item_Rows = [];
			let ch_SXP = 0;
			let ch_RF = 0;
			let min_Share = 1, max_Share = 0;

			if(b && b.total_Weight > 0)
			{
				for(let k = 0; k < b.items.length; k++)
				{
					const it = b.items[k];
					const key = b.keys[k];
					const share = get_Item_Share_In_Bucket(b, k, ev.my_Split);
					if(share < min_Share) { min_Share = share; }
					if(share > max_Share) { max_Share = share; }
					const eff_Chance = ev.pool_Chance > 1.001
						? Math.min(1, 1 - Math.pow(Math.max(0, 1 - (ev.pool_Chance / Math.ceil(ev.pool_Chance)) * share), Math.ceil(ev.pool_Chance)))
						: Math.min(1, ev.pool_Chance * share);
					const sxp = b.sxps[k] || 0;
					const rf_Yield = (ev.can_Reaper && b.rfs[k] > 0) ? b.rfs[k] : 0;
					const vis = get_Item_Visual_Class(key, it);
					const myth = get_Mythic_Rate_For_Difficulty(vis.meta, diff);
					if(myth.any > 0 && !b.my_Eats[k])
					{
						has_Mythic_Any = true;
						if(myth.any > max_Mythic_Pct) { max_Mythic_Pct = myth.any; }
					}
					if(ev.can_Reaper && rf_Yield > 0) { has_Reaper_Any = true; }
					ch_SXP += sxp * share;
					if(reaper_Hit > 0 && rf_Yield > 0) { ch_RF += rf_Yield * share; }

					item_Rows.push({
						item: it,
						key: key,
						name: it.item_Name,
						ml: Number(it.item_Minimum_Level || 0),
						link: it.item_Link || "",
						qty: it.drop_Quantity || "",
						share: share,
						drop_Chance: eff_Chance,
						runs: compute_Expected_Runs_Stats(eff_Chance),
						sxp: sxp,
						rf_Yield: rf_Yield,
						exp_RF: (reaper_Hit > 0 && rf_Yield > 0) ? (rf_Yield * ev.pool_Chance * share * reaper_Hit) : 0,
						mythic: b.my_Eats[k] ? { any: 0, tier2: 0, tier2_Share: 0 } : myth,
						my_Eats: Boolean(b.my_Eats[k]),
						vis: vis
					});
				}
				// Sort items: Wishlisted first, then Rare/Artifact, then highest drop chance, then alphabetical
				item_Rows.sort((a, bRow) =>
				{
					const wa = (typeof is_Item_Wishlisted === "function" && is_Item_Wishlisted(a.key)) ? 1 : 0;
					const wb = (typeof is_Item_Wishlisted === "function" && is_Item_Wishlisted(bRow.key)) ? 1 : 0;
					if(wa !== wb) { return wb - wa; }
					if(a.vis.is_Artifact !== bRow.vis.is_Artifact) { return a.vis.is_Artifact ? -1 : 1; }
					if(Math.abs(bRow.drop_Chance - a.drop_Chance) > 0.0005) { return bRow.drop_Chance - a.drop_Chance; }
					return a.name.localeCompare(bRow.name);
				});
			}

			total_SXP += ch_SXP * ev.pool_Chance;
			if(reaper_Hit > 0 && ch_RF > 0) { total_RF += ch_RF * ev.pool_Chance * reaper_Hit; }

			const is_Uneven = item_Rows.length > 1 && (max_Share - min_Share) > 0.008;
			const roll_Obj = {
				kind: ch_Def.table === "Rare_Item_Drop" ? "rare_sub" : (ch_Def.table === "Named_Item_Drop" ? "named" : "extra"),
				table: ch_Def.table,
				label: ch_Def.table === "Named_Item_Drop" ? "Named Equipment Pool" : (ch_Def.table === "Rare_Item_Drop" ? "Rare Upgrade Sub-Roll" : ch_Def.label + " Roll"),
				short_Label: ch_Def.label,
				ev: ev,
				scaling: get_Scaling_Badge_Info(ev.pa, ev.raw_Base),
				is_Approx: !ev.from_Dat && chest_Props[chest_Name + ch_Def.suffix + "_Approx"] === true,
				filtered_Variants: Boolean(b && b.filtered_Variants),
				is_Uneven: is_Uneven,
				curve: curve,
				items: item_Rows,
				avg_SXP: Number((ch_SXP * ev.pool_Chance).toFixed(2)),
				avg_RF: Number((ch_RF * ev.pool_Chance * reaper_Hit).toFixed(4))
			};

			if(ch_Def.table === "Named_Item_Drop") { primary_Roll = roll_Obj; }
			if(ch_Def.table === "Rare_Item_Drop") { rare_Roll = roll_Obj; }
			rolls.push(roll_Obj);
		}

		// Independent expansion bonus rolls (Minor Artifacts, Filigrees + 5% 1k SXP Gem, Shining Reliquary / Ferrocrystal / Fallen Age)
		const bonus_Rolls = typeof evaluate_Chest_Bonus_Rolls === "function" ? evaluate_Chest_Bonus_Rolls(row, chest_Name, diff, bonus) : [];
		const normalized_Bonus = [];
		for(let bi = 0; bi < bonus_Rolls.length; bi++)
		{
			const br = bonus_Rolls[bi];
			const br_SXP = br.sxp > 0 ? Number((br.sxp * br.eff_Rate).toFixed(2)) : 0;
			const br_RF = (reaper_Hit > 0 && br.can_Reaper && br.rf > 0) ? Number((br.rf * br.eff_Rate * reaper_Hit).toFixed(4)) : 0;
			total_SXP += br_SXP;
			total_RF += br_RF;
			if(br.can_Reaper && br.rf > 0) { has_Reaper_Any = true; }
			let icon = "✨";
			let short_Lbl = br.label;
			if(br.kind === "minor_artifact") { icon = "★"; short_Lbl = "Minor Artifact"; }
			else if(br.kind === "filigree") { icon = "◈"; short_Lbl = br.sharn ? "Sharn Filigree" : (br.sxp > 0 ? "Filigree + SXP Gem" : "Filigree"); }
			else if(br.kind === "extra_equipment") { icon = "⚔"; short_Lbl = br.label.replace(/\s*\(ML.*\)/, ""); }
			normalized_Bonus.push({
				icon: icon,
				label: br.label,
				short_Label: short_Lbl,
				kind: br.kind,
				raw_Base: br.raw_Base,
				eff_Rate: br.eff_Rate,
				pa: br.pa,
				scaling: get_Scaling_Badge_Info(br.pa, br.raw_Base),
				sxp: br.sxp,
				avg_SXP: br_SXP,
				rf: br.rf,
				avg_RF: br_RF,
				can_Reaper: br.can_Reaper,
				sharn: br.sharn
			});
		}

		// Plain-English chest anomalies
		const flags = (ch_Entry.dat_Rec && Array.isArray(ch_Entry.dat_Rec.flags)) ? ch_Entry.dat_Rec.flags : [];
		const anomalies = [];
		const anomaly_Tags = [];
		for(let fi = 0; fi < flags.length; fi++)
		{
			const fl = flags[fi];
			if(fl === "inverted_postadder") { anomaly_Tags.push("⚠ Inverted"); }
			else if(fl === "hard_lt_normal" && !flags.includes("inverted_postadder")) { anomaly_Tags.push("⚠ Hard < Norm"); }
			else if(fl === "reaper_lt_elite") { anomaly_Tags.push("⚠ Reap < Elite"); }
			else if(fl === "reaper_missing_gems") { anomaly_Tags.push("⚠ No R-Gems"); }
			else if(fl === "sharn_rare_filigree_bug") { anomaly_Tags.push("⚠ Skewed Rares"); }
			if(typeof DAT_LOOT_QUIRK_TEXT !== "undefined" && DAT_LOOT_QUIRK_TEXT[fl])
			{
				anomalies.push(DAT_LOOT_QUIRK_TEXT[fl]);
			}
		}

		if(rolls.length > 0 || normalized_Bonus.length > 0)
		{
			chest_Models.push({
				name: chest_Name,
				short_Name: d_Info.short,
				full_Name: d_Info.full,
				is_Optional: is_Optional,
				opt_Idx: ch_Entry.opt_Idx,
				opt_Included: opt_Included,
				opt_Title: opt_Obj ? opt_Obj.title : "",
				rolls: rolls,
				primary_Roll: primary_Roll,
				rare_Roll: rare_Roll,
				bonus_Rolls: normalized_Bonus,
				avg_SXP: Number(total_SXP.toFixed(2)),
				avg_RF: Number(total_RF.toFixed(4)),
				has_Mythic: has_Mythic_Any,
				max_Mythic_Pct: max_Mythic_Pct,
				has_Reaper: has_Reaper_Any,
				anomaly_Tags: anomaly_Tags,
				anomalies: anomalies
			});
		}
	}

	// End Reward Model (with exact per-item offer chance & 3rd/20th guaranteed cycle!)
	let end_Reward = null;
	const end_Rate = Number(chest_Props.end_Reward_Item_Chance || 0);
	const end_Items = buckets.end_Items || [];
	if(end_Rate > 0 && end_Items.length > 0)
	{
		const end_Stats = get_End_Reward_Stats(end_Items, end_Rate, chest_Props.end_Reward_Choices, row);
		const capped_Rate = Math.min(1, end_Rate);
		const end_Rows = end_Items.map(it =>
		{
			const key = it.item_Link ? get_Item_Short_Key(it.item_Link) : "";
			const ch = end_Stats.get_Item_Chance(it);
			const std_Ch = typeof end_Stats.get_Item_Std_Chance === "function" ? end_Stats.get_Item_Std_Chance(it) : ch;
			const exp_Avg_Runs = typeof end_Stats.get_Item_Expected_Runs === "function" ? end_Stats.get_Item_Expected_Runs(it) : (ch > 0 ? (1 / ch) : Infinity);
			const runs_Obj = compute_Expected_Runs_Stats(ch);
			if(end_Stats.repeat_Every > 1 && end_Stats.p_Rep >= 0.99 && Number.isFinite(exp_Avg_Runs))
			{
				runs_Obj.avg = exp_Avg_Runs;
				runs_Obj.r90 = Math.min(runs_Obj.r90, end_Stats.repeat_Every);
				runs_Obj.label = exp_Avg_Runs.toFixed(1) + " avg (max " + end_Stats.repeat_Every + ")";
			}
			return {
				item: it,
				key: key,
				name: it.item_Name,
				ml: Number(it.item_Minimum_Level || 0),
				link: it.item_Link || "",
				qty: it.drop_Quantity || "",
				offer_Chance: ch,
				std_Chance: std_Ch,
				runs: runs_Obj,
				sxp: get_Item_Sentient_Experience(it),
				vis: get_Item_Visual_Class(key, it)
			};
		});
		end_Rows.sort((a, b) =>
		{
			const wa = (typeof is_Item_Wishlisted === "function" && is_Item_Wishlisted(a.key)) ? 1 : 0;
			const wb = (typeof is_Item_Wishlisted === "function" && is_Item_Wishlisted(b.key)) ? 1 : 0;
			if(wa !== wb) { return wb - wa; }
			return a.name.localeCompare(b.name);
		});
		end_Reward = {
			rate: end_Stats.mode === "independent" ? end_Stats.p_Eff : capped_Rate,
			std_Rate: end_Stats.p_Std || capped_Rate,
			mode: end_Stats.mode || "full",
			repeat_Every: Number(end_Stats.repeat_Every || 0),
			p_Rep: Number(end_Stats.p_Rep || 0),
			profile_Note: end_Stats.profile_Note || "",
			is_Approx: chest_Props.end_Reward_Item_Chance_Approx === true && end_Stats.mode !== "independent",
			is_Full_List: end_Stats.is_Full_List,
			k: end_Stats.k,
			n: end_Stats.n,
			avg_SXP: end_Stats.avg_SXP,
			items: end_Rows
		};
	}

	const ch_Extras = (typeof get_Quest_Chest_Extras === "function") ? get_Quest_Chest_Extras(row) : null;
	const raw_Ings = (ch_Extras && Array.isArray(ch_Extras.ing)) ? ch_Extras.ing : [];
	const ing_Details = raw_Ings.map(lbl => ({
		label: lbl,
		calc: get_Difficulty_Ingredient_Calc(lbl, row, diff)
	}));
	const champions = estimate_Quest_Champions_And_Remnants(row, diff);
	const generic = {
		generic_Chests: ch_Extras ? Number(ch_Extras.gc || 0) : 0,
		named_Chests: chest_Models.length,
		total_Chests: ch_Extras ? Number(ch_Extras.tot || (chest_Models.length + Number(ch_Extras.gc || 0))) : chest_Models.length,
		source: ch_Extras ? String(ch_Extras.src || "est") : "est",
		ingredients: raw_Ings,
		ing_Details: ing_Details,
		champions: champions,
		lock_Info: lock_Info,
		platinum: bd
	};

	const built = {
		chests: chest_Models,
		end_Reward: end_Reward,
		generic: generic,
		diff: diff,
		bonus: bonus,
		reaper_Hit: reaper_Hit,
		ransack: ransack
	};
	row._chest_Model_Cache = built;
	row._chest_Model_Cache_Key = m_Key;
	row._chest_Model_Cache_Has_Curves = include_Curves;
	return built;
}

/* ---------- 1. Redesigned Chest Properties Table Cell Renderer ---------- */
function render_Redesigned_Chest_Properties_HTML(row)
{
	const model = build_Quest_Chest_Models(row, "", null, { include_Curves: false });
	const safe_Rid = escape_JS_Single_Attr(get_Row_ID(row));
	const attr_Rid = escape_HTML_Attribute(get_Row_ID(row));
	let html = "<div class = \"chest_Properties cp_V2\">";

	if(model.ransack.count > 0 && (model.chests.length > 0 || model.generic.generic_Chests > 0))
	{
		const r_Cls = model.ransack.is_Ransacked ? "ransack_Badge is_Ransacked" : (model.ransack.is_Warning ? "ransack_Badge is_Warning" : "ransack_Badge");
		const r_Text = model.ransack.is_Ransacked ? ("Ransacked (" + model.ransack.count + "/7)") : (model.ransack.count + "/7 (7d)");
		html += "<div class = \"ransack_Badge_Row\"><span class = \"" + r_Cls + "\">" + escape_HTML_Attribute(r_Text) + "</span></div>";
	}

	for(let i = 0; i < model.chests.length; i++)
	{
		const ch = model.chests[i];
		const safe_Cn = escape_JS_Single_Attr(ch.name);
		const attr_Cn = escape_HTML_Attribute(ch.name);
		const icon = get_Loot_Img_Icon_HTML(ch.is_Optional ? "chest_opt" : "chest_main", 16, ch.is_Optional ? "Optional Named Chest (Silver Trim)" : "Main Named Chest (Gold Trim)");
		const skipped_Cls = (ch.is_Optional && !ch.opt_Included) ? " is_Opt_Skipped" : "";

		// Header: Name + Scaling / Anomaly + Compact Yield Chips
		const yield_Chips = [];
		if(ch.avg_SXP > 0) { yield_Chips.push("<span class = \"cp_Chip cp_Chip_Sxp\">" + ch.avg_SXP + " SXP</span>"); }
		if(ch.avg_RF > 0) { yield_Chips.push("<span class = \"cp_Chip cp_Chip_Rf\">" + Number(ch.avg_RF.toFixed(3)) + " RF</span>"); }
		if(ch.anomaly_Tags.length > 0)
		{
			yield_Chips.push("<span class = \"chest_Quirk_Badge\">" + escape_HTML_Attribute(ch.anomaly_Tags[0]) + "</span>");
		}

		const body_Lines = [];
		// Primary Named Gear roll with visual probability bar!
		if(ch.primary_Roll)
		{
			const pr = ch.primary_Roll;
			const approx = pr.is_Approx ? "~" : "";
			const base_S = approx + format_Loot_Pct_Compact(pr.ev.raw_Base);
			const eff_S = approx + format_Loot_Pct_Compact(pr.ev.eff_Gate);
			const rate_Disp = (pr.ev.pa !== 0 && model.bonus !== 0 && Math.abs(pr.ev.eff_Gate - pr.ev.raw_Base) > 0.0005)
				? (base_S + "→<strong class = \"" + (pr.ev.pa < 0 ? "chest_Rate_Inv" : "cp_Rate_Boosted") + "\">" + eff_S + "</strong>")
				: ("<strong>" + eff_S + "</strong>");
			const bar_Pct = Math.max(2, Math.min(100, Math.round(Math.min(1, pr.ev.eff_Gate) * 100)));
			const bar_Cls = pr.ev.pa < 0 ? "cp_Bar_Inv" : (pr.ev.pa === 0 && pr.ev.raw_Base < 0.999 ? "cp_Bar_Flat" : "cp_Bar_Std");
			const scale_Tag = pr.ev.pa < 0
				? "<span class = \"cp_Tag_Inv\">Inv</span>"
				: (pr.ev.from_Dat && pr.ev.pa === 0 && pr.ev.raw_Base < 0.999 ? "<span class = \"cp_Tag_Flat\">Flat</span>" : "");
			const cnt_Txt = pr.items.length > 0 ? ("<span class = \"cp_Item_Cnt\">" + pr.items.length + "p</span>") : "";
			body_Lines.push(
				"<div class = \"cp_Roll_Row\">"
				+ "<div class = \"cp_Roll_Meta\"><span class = \"cp_Roll_Lbl\">Named " + cnt_Txt + "</span><span class = \"cp_Roll_Val\">" + rate_Disp + " " + scale_Tag + "</span></div>"
				+ "<div class = \"cp_Bar_Track\"><div class = \"cp_Bar_Fill " + bar_Cls + "\" style = \"width:" + bar_Pct + "%;\"></div></div>"
				+ "</div>"
			);
		}
		// Rare sub-roll pill + other non-primary channels
		const sub_Chips = [];
		if(ch.rare_Roll)
		{
			sub_Chips.push("<span class = \"cp_Mini_Pill cp_Pill_Rare\">◆ Rare " + format_Loot_Pct_Compact(ch.rare_Roll.ev.pool_Chance) + "</span>");
		}
		for(let r = 0; r < ch.rolls.length; r++)
		{
			const rl = ch.rolls[r];
			if(rl === ch.primary_Roll || rl === ch.rare_Roll) { continue; }
			sub_Chips.push("<span class = \"cp_Mini_Pill cp_Pill_Extra\">" + escape_HTML_Attribute(rl.short_Label) + " " + format_Loot_Pct_Compact(rl.ev.eff_Gate) + "</span>");
		}
		// Independent parallel bonus rolls (Minor Artifact, Filigree, Pack Weapons)
		for(let b = 0; b < ch.bonus_Rolls.length; b++)
		{
			const br = ch.bonus_Rolls[b];
			const b_Cls = br.kind === "minor_artifact" ? "cp_Pill_Artifact" : (br.kind === "filigree" ? "cp_Pill_Filigree" : "cp_Pill_Bonus");
			const b_Rate = (br.pa > 0 && model.bonus !== 0 && Math.abs(br.eff_Rate - br.raw_Base) > 0.0005)
				? (format_Loot_Pct_Compact(br.raw_Base) + "→" + format_Loot_Pct_Compact(br.eff_Rate))
				: format_Loot_Pct_Compact(br.eff_Rate);
			sub_Chips.push("<span class = \"cp_Mini_Pill " + b_Cls + "\">" + br.icon + " " + escape_HTML_Attribute(br.short_Label) + " " + b_Rate + "</span>");
		}
		// Mythic / Reaper mutation capability indicators
		if(ch.has_Mythic)
		{
			sub_Chips.push("<span class = \"cp_Mini_Pill cp_Pill_Mythic\">M " + Math.round(ch.max_Mythic_Pct * 100) + "%</span>");
		}
		if(ch.has_Reaper && model.reaper_Hit > 0)
		{
			sub_Chips.push("<span class = \"cp_Mini_Pill cp_Pill_Reaper\">R " + Math.round(model.reaper_Hit * 100) + "%</span>");
		}
		if(sub_Chips.length > 0)
		{
			body_Lines.push("<div class = \"cp_Chips_Wrap\">" + sub_Chips.join("") + "</div>");
		}

		html += "<div class = \"chest_Group_Card is_Clickable_Chest" + skipped_Cls + "\" data-chest-rid = \"" + attr_Rid + "\" data-chest-name = \"" + attr_Cn + "\" onclick = \"event.stopPropagation(); open_Chest_Drop_Modal('" + safe_Rid + "', '" + safe_Cn + "', 'chest')\">"
			+ "<div class = \"chest_Group_Title\"><span class = \"chest_Group_Name\">" + icon + " " + escape_HTML_Attribute(ch.short_Name) + "</span><span class = \"cp_Title_Right\">" + yield_Chips.join("") + "</span></div>"
			+ body_Lines.join("")
			+ "</div>";
	}

	// End Reward Card
	if(model.end_Reward)
	{
		const er = model.end_Reward;
		const approx = er.is_Approx ? "~" : "";
		let choice_Txt = er.is_Full_List ? ("Pick 1 of " + er.n + " (All)") : (er.k + " of " + er.n + " offered");
		let rate_Txt = approx + format_Loot_Pct_Compact(er.rate);
		if(er.mode === "independent")
		{
			choice_Txt = "~" + er.k + "/" + er.n + " shown" + (er.repeat_Every > 1 ? (" · 100% @" + er.repeat_Every + (er.repeat_Every === 3 ? "rd" : "th")) : "");
			rate_Txt = format_Loot_Pct_Compact(er.std_Rate) + (er.repeat_Every > 1 ? (" (" + format_Loot_Pct_Compact(er.rate) + " avg)") : "");
		}
		const sxp_Chip = er.avg_SXP > 0 ? ("<span class = \"cp_Chip cp_Chip_Sxp\">" + er.avg_SXP + " SXP</span>") : "";
		html += "<div class = \"chest_Group_Card is_Clickable_Chest cp_End_Card\" data-chest-rid = \"" + attr_Rid + "\" data-chest-name = \"End_Reward\" onclick = \"event.stopPropagation(); open_Chest_Drop_Modal('" + safe_Rid + "', 'End_Reward', 'chest')\">"
			+ "<div class = \"chest_Group_Title\"><span class = \"chest_Group_Name\">🏆 End Reward</span><span class = \"cp_Title_Right\">" + sxp_Chip + "</span></div>"
			+ "<div class = \"cp_Roll_Meta\"><span class = \"cp_Roll_Lbl\">" + escape_HTML_Attribute(choice_Txt) + "</span><span class = \"cp_Roll_Val\"><strong>" + escape_HTML_Attribute(rate_Txt) + "</strong></span></div>"
			+ "</div>";
	}

	// Unified Generic Chests / Lock DC / Difficulty-Scaled Pack Ingredients / Champion Remnants Footer
	const gen = model.generic;
	const has_Generic_Footer = Boolean(gen.generic_Chests > 0 || gen.ing_Details.length > 0 || gen.lock_Info.locked_Chests > 0 || (gen.champions && gen.champions.eligible) || model.chests.length > 0);
	if(has_Generic_Footer)
	{
		const gen_Icon = get_Loot_Img_Icon_HTML("chest_generic", 15, "Generic Chest");
		const gc_Lbl = gen.generic_Chests > 0
			? (gen_Icon + " " + (model.chests.length > 0 ? ("+" + gen.generic_Chests + " Generic") : (gen.generic_Chests + " Generic Chest" + (gen.generic_Chests > 1 ? "s" : ""))))
			: (gen_Icon + " Generic Table");
		const lock_HTML = gen.lock_Info.locked_Chests > 0
			? ("<div class = \"chest_Lock_Row\"><span class = \"chest_Lock_Badge\">" + get_Loot_Img_Icon_HTML("lock_gold", 13) + " " + gen.lock_Info.locked_Chests + " Locked"
				+ (gen.lock_Info.dc_Short ? (" · " + escape_HTML_Attribute(gen.lock_Info.dc_Short)) : "") + "</span></div>")
			: "";
		const champ_HTML = (gen.champions && gen.champions.eligible && gen.champions.champs > 0)
			? ("<div class = \"chest_Champ_Row\"><span class = \"chest_Champ_Badge\" title = \"Estimated Monster Champions & Mysterious Remnants (" + escape_HTML_Attribute(model.diff) + ", ~" + gen.champions.kills + " enemies)\">"
				+ get_Loot_Img_Icon_HTML("champion_crown", 13) + " ~" + gen.champions.champs + " Champs · ~" + gen.champions.remnants + " Remnants</span></div>")
			: "";
		const ing_Chips = gen.ing_Details.length > 0
			? ("<div class = \"chest_Ing_Tags\">" + gen.ing_Details.slice(0, 3).map(d =>
			{
				const qty_S = d.calc ? (" <b>" + escape_HTML_Attribute(d.calc.badge_Text) + "</b>") : "";
				const t_Str = d.calc ? (" title = \"" + escape_HTML_Attribute(d.label + " — Expected " + d.calc.detail_Text) + "\"") : "";
				return "<span class = \"chest_Ing_Tag\"" + t_Str + ">" + escape_HTML_Attribute(d.label) + qty_S + "</span>";
			}).join("") + "</div>")
			: "";
		html += "<div class = \"chest_Generic_Card is_Clickable_Chest\" data-chest-rid = \"" + attr_Rid + "\" data-chest-name = \"__GENERIC__\" onclick = \"event.stopPropagation(); open_Chest_Drop_Modal('" + safe_Rid + "', '', 'generic')\">"
			+ "<div class = \"chest_Generic_Row\"><span class = \"chest_Generic_Lbl\">" + gc_Lbl + "</span><span class = \"chest_Generic_Link\">Explorer ↗</span></div>"
			+ lock_HTML + champ_HTML + ing_Chips + "</div>";
	}

	html += "</div>";
	return html;
}

/* ---------- 2. Rich Floating Hover Card for Chest Cards ---------- */
function build_Rich_Chest_Tooltip_HTML(chest_El)
{
	const rid = chest_El.dataset.chestRid || "";
	const cname = chest_El.dataset.chestName || "";
	const row_Idx = (typeof get_Current_Row_Index_By_ID === "function") ? get_Current_Row_Index_By_ID(rid) : -1;
	if(row_Idx < 0 || !table_Body_Array[row_Idx]) { return ""; }
	const row = table_Body_Array[row_Idx];
	const model = build_Quest_Chest_Models(row);

	if(cname === "__GENERIC__")
	{
		const g = model.generic;
		const plat_Str = g.platinum ? (g.platinum.total_Plat.toLocaleString() + " pp (" + g.platinum.style_Label + ")") : "";
		const ing_Lines = g.ing_Details.map(d => escape_HTML_Attribute(d.label) + (d.calc ? (" <strong>(" + escape_HTML_Attribute(d.calc.badge_Text) + " · " + escape_HTML_Attribute(d.calc.range_Text) + " on " + escape_HTML_Attribute(model.diff) + ")</strong>") : "")).join("<br>");
		const ch_Info = g.champions;
		const champ_Line = ch_Info && ch_Info.eligible
			? ("<div>" + get_Loot_Img_Icon_HTML("champion_crown", 13) + " Est. Champions (" + escape_HTML_Attribute(model.diff) + "): <strong>~" + ch_Info.champs + "</strong> (~" + ch_Info.chests + " Champion chests → <strong>~" + ch_Info.remnants + " Mysterious Remnants</strong>; ~" + ch_Info.kills + " enemies)</div>")
			: (ch_Info && ch_Info.reason ? ("<div class = \"rt_Muted_Note\">" + get_Loot_Img_Icon_HTML("champion_crown", 13) + " " + escape_HTML_Attribute(ch_Info.reason) + "</div>") : "");
		const parts = [
			"<div class = \"rt_Head\"><span class = \"rt_Title\">" + get_Loot_Img_Icon_HTML("chest_generic", 16) + " Generic Chests, Pack Drops &amp; Champions</span></div>",
			"<div class = \"rt_Section\">"
				+ "<div><strong>" + g.total_Chests + " total chest" + (g.total_Chests === 1 ? "" : "s") + "</strong> (" + g.named_Chests + " named · " + g.generic_Chests + " generic)</div>"
				+ (plat_Str ? ("<div>Expected Platinum: <strong>" + escape_HTML_Attribute(plat_Str) + "</strong></div>") : "")
				+ (g.lock_Info.dc_Detail ? ("<div class = \"rt_Chest_Warn\">" + get_Loot_Img_Icon_HTML("lock_gold", 13) + " " + escape_HTML_Attribute(g.lock_Info.dc_Detail) + "</div>") : "")
				+ champ_Line
				+ (ing_Lines ? ("<div style = \"margin-top:4px;\"><strong>Pack Drops (" + escape_HTML_Attribute(model.diff) + "):</strong><br>" + ing_Lines + "</div>") : "")
				+ "</div>",
			"<div class = \"rt_Sub_List\">Standard chests roll Random-Gen Gear, Potions, Scrolls, Gems, Tomes, XP Elixirs, Renown Tokens &amp; Card of Curse Cleansing (0.01%). Mysterious Remnants drop only from Monster Champion chests.</div>",
			"<div class = \"rt_Chest_Foot\">Click to open the full Generic Chest Loot Table &amp; Champion Breakdown</div>"
		];
		return parts.join("");
	}

	if(cname === "End_Reward" && model.end_Reward)
	{
		const er = model.end_Reward;
		const shown = er.items.slice(0, 10);
		const extra = er.items.length - shown.length;
		const er_Sub = er.profile_Note || (er.is_Full_List ? ("Choose 1 from full list (" + er.n + " items)") : ("Offers " + er.k + " of " + er.n + " items"));
		return "<div class = \"rt_Head\"><span class = \"rt_Title\">🏆 Quest End Reward</span><span class = \"rt_Chest_Pill\">" + format_Loot_Pct_Compact(er.rate) + " avg</span></div>"
			+ "<div class = \"rt_Section\">"
			+ "<div>" + escape_HTML_Attribute(er_Sub) + (er.avg_SXP > 0 ? (" · Avg <strong>" + er.avg_SXP + " SXP</strong>") : "") + "</div>"
			+ "<ul class = \"rt_Chest_List\">" + shown.map(it =>
			{
				const wish = (typeof is_Item_Wishlisted === "function" && is_Item_Wishlisted(it.key)) ? "★ " : "";
				return "<li><span>" + wish + escape_HTML_Attribute(it.name) + "</span><strong>" + format_Loot_Pct_Detailed(it.offer_Chance) + "</strong></li>";
			}).join("") + (extra > 0 ? ("<li class = \"rt_More_Line\">…and " + extra + " more</li>") : "") + "</ul></div>"
			+ "<div class = \"rt_Chest_Foot\">Click to inspect full End Reward list &amp; item stats</div>";
	}

	const ch = model.chests.find(c => c.name === cname);
	if(!ch) { return ""; }

	const out = [];
	const opt_Note = ch.is_Optional ? (" <span class = \"rt_Chest_Pill\">" + (ch.opt_Included ? "Optional ✓" : "Optional (Skipped)") + "</span>") : "";
	out.push("<div class = \"rt_Head\"><span class = \"rt_Title\">" + get_Loot_Img_Icon_HTML(ch.is_Optional ? "chest_opt" : "chest_main", 16) + " " + escape_HTML_Attribute(ch.full_Name) + "</span>" + opt_Note + "</div>");

	// 5-difficulty strip from primary roll (or first roll)
	const lead_Roll = ch.primary_Roll || ch.rolls[0];
	if(lead_Roll && lead_Roll.curve.length > 0)
	{
		out.push("<div class = \"rt_Diff_Strip\">" + lead_Roll.curve.map(pt =>
			"<span class = \"rt_Diff_Cell" + (pt.active ? " is_Active" : "") + "\"><small>" + pt.short + "</small><b>" + format_Loot_Pct_Compact(pt.eff) + "</b></span>"
		).join("") + "</div>");
		out.push("<div class = \"rt_Scale_Note " + lead_Roll.scaling.cls + "\">" + escape_HTML_Attribute(lead_Roll.scaling.short + " — " + lead_Roll.scaling.desc) + "</div>");
	}

	// Summary metrics
	const stat_Pills = [];
	if(ch.avg_SXP > 0) { stat_Pills.push("Sentient: <b>" + ch.avg_SXP + " SXP</b>"); }
	if(ch.avg_RF > 0) { stat_Pills.push("Reaper Frags: <b>" + ch.avg_RF + "</b>"); }
	if(ch.has_Mythic) { stat_Pills.push("Mythic: <b>" + Math.round(ch.max_Mythic_Pct * 100) + "%</b>"); }
	if(ch.has_Reaper && model.reaper_Hit > 0) { stat_Pills.push("Reaper: <b>" + Math.round(model.reaper_Hit * 100) + "%</b>"); }
	if(stat_Pills.length > 0)
	{
		out.push("<div class = \"rt_Chest_Metrics\">" + stat_Pills.join(" · ") + "</div>");
	}

	// Top drops across rolls
	const preview_Items = [];
	for(let r = 0; r < ch.rolls.length; r++)
	{
		const rl = ch.rolls[r];
		for(let k = 0; k < rl.items.length; k++)
		{
			preview_Items.push({ row: rl.items[k], is_Rare: rl.kind === "rare_sub" });
		}
	}
	if(preview_Items.length > 0)
	{
		const shown = preview_Items.slice(0, 9);
		const extra = preview_Items.length - shown.length;
		out.push("<ul class = \"rt_Chest_List\">" + shown.map(p =>
		{
			const it = p.row;
			const wish = (typeof is_Item_Wishlisted === "function" && is_Item_Wishlisted(it.key)) ? "<span class = \"rt_Star\">★</span> " : "";
			const rare_Tag = p.is_Rare ? "<span class = \"rt_Rare_Tag\">Rare</span> " : "";
			const warn_Tag = it.my_Eats ? " ⚠" : "";
			return "<li><span>" + wish + rare_Tag + escape_HTML_Attribute(it.name) + warn_Tag + "</span><strong>" + format_Loot_Pct_Detailed(it.drop_Chance) + "</strong></li>";
		}).join("") + (extra > 0 ? ("<li class = \"rt_More_Line\">…and " + extra + " more items in chest</li>") : "") + "</ul>");
	}

	if(ch.bonus_Rolls.length > 0)
	{
		out.push("<div class = \"rt_Bonus_Block\"><strong>Parallel Bonus Rolls:</strong> "
			+ ch.bonus_Rolls.map(b => b.icon + " " + escape_HTML_Attribute(b.short_Label) + " (" + format_Loot_Pct_Compact(b.eff_Rate) + ")").join(" · ")
			+ "</div>");
	}

	if(ch.anomalies.length > 0)
	{
		out.push("<div class = \"rt_Chest_Warn\">⚠ " + escape_HTML_Attribute(ch.anomalies[0]) + "</div>");
	}

	out.push("<div class = \"rt_Chest_Foot\">Click chest to open interactive Chest Loot Explorer</div>");
	return out.join("");
}

/* ---------- 3. Redesigned Available Items Column Renderer ---------- */
function get_Row_Item_Drop_Chance_Map(row, model)
{
	const map = new Map(); // item_Key -> { prob, sources: Set<string>, is_Rare: bool, is_End: bool, opt_Only: bool }
	const add_Prob = (key, p, src_Label, is_Rare, is_End) =>
	{
		if(!key) { return; }
		let rec = map.get(key);
		if(!rec)
		{
			rec = { miss: 1, prob: 0, sources: [], is_Rare: false, is_End: false, has_Chest: false };
			map.set(key, rec);
		}
		if(p > 0)
		{
			rec.miss *= (1 - Math.max(0, Math.min(1, p)));
			rec.prob = 1 - rec.miss;
		}
		if(src_Label && !rec.sources.includes(src_Label)) { rec.sources.push(src_Label); }
		if(is_Rare) { rec.is_Rare = true; }
		if(is_End) { rec.is_End = true; }
		else { rec.has_Chest = true; }
	};
	for(let i = 0; i < model.chests.length; i++)
	{
		const ch = model.chests[i];
		for(let r = 0; r < ch.rolls.length; r++)
		{
			const rl = ch.rolls[r];
			for(let k = 0; k < rl.items.length; k++)
			{
				const it = rl.items[k];
				add_Prob(it.key, it.drop_Chance, ch.short_Name, rl.kind === "rare_sub", false);
			}
		}
	}
	if(model.end_Reward)
	{
		for(let k = 0; k < model.end_Reward.items.length; k++)
		{
			const it = model.end_Reward.items[k];
			add_Prob(it.key, it.offer_Chance, "End Reward", false, true);
		}
	}
	return map;
}

function collapse_Row_Difficulty_Variants(items, diff)
{
	if(!loot_Display_Settings.collapse_Variants || !Array.isArray(items) || items.length < 3)
	{
		return items.map(it => ({ item: it, variant_Note: "" }));
	}
	const tier_Idx = (diff === "Casual" || diff === "Normal") ? 0 : (diff === "Hard" ? 1 : 2);
	const groups = new Map();
	const parsed = new Array(items.length);
	for(let i = 0; i < items.length; i++)
	{
		const m = String(items[i].item_Name || "").match(/^(.*?)\s*\(level (\d+)\)$/);
		if(m)
		{
			const base = m[1].trim();
			const ml = Number(m[2]);
			parsed[i] = { base: base, ml: ml };
			let arr = groups.get(base);
			if(!arr) { arr = []; groups.set(base, arr); }
			arr.push(ml);
		}
		else { parsed[i] = null; }
	}
	const targets = new Map();
	groups.forEach((mls, base) =>
	{
		const uniq = Array.from(new Set(mls)).sort((a, b) => a - b);
		if(uniq.length === 3 && (uniq[1] - uniq[0]) === 1 && (uniq[2] - uniq[1]) === 1)
		{
			targets.set(base, { ml: uniq[tier_Idx], note: "L" + uniq[0] + "/" + uniq[1] + "/" + uniq[2] });
		}
	});
	if(targets.size === 0)
	{
		return items.map(it => ({ item: it, variant_Note: "" }));
	}
	const out = [];
	for(let i = 0; i < items.length; i++)
	{
		const p = parsed[i];
		if(p && targets.has(p.base))
		{
			const t = targets.get(p.base);
			if(p.ml !== t.ml) { continue; }
			out.push({ item: items[i], variant_Note: t.note });
		}
		else
		{
			out.push({ item: items[i], variant_Note: "" });
		}
	}
	return out;
}

function get_Item_Primary_Source_Group(item, row)
{
	if(item.item_Type === "Crafting_Ingredient")
	{
		return { id: "ing", order: 90, label: "Ingredients", icon_HTML: render_Slot_SVG_HTML("ingredient", "it_Cat_Ingredient") };
	}
	const dfs = Array.isArray(item.drops_From) ? item.drops_From : [];
	// Keep Rare_Item_Drop items inside their actual parent chest (Main Chest / Optional Chest) with an inline Rare tag!
	if(dfs.length === 1 && dfs[0] === "End_Reward_Selection")
	{
		return { id: "end", order: 70, label: "End Reward", icon_HTML: "<span class = \"ai_Hdr_Emoji\">🏆</span>" };
	}
	if(dfs.includes("Main_Chest"))
	{
		return { id: "main", order: 10, label: "Main Chest", icon_HTML: get_Loot_Img_Icon_HTML("chest_main", 14, "Main Named Chest") };
	}
	const first_Chest = dfs.find(d => d !== "End_Reward_Selection") || dfs[0] || "";
	if(first_Chest.indexOf("Optional") !== -1)
	{
		const d_Info = typeof get_Chest_Display_Name === "function" ? get_Chest_Display_Name(first_Chest, row) : { short: first_Chest.replace(/_/g, " ") };
		return { id: "ch:" + first_Chest, order: 40, label: d_Info.short, icon_HTML: get_Loot_Img_Icon_HTML("chest_opt", 14, "Optional Named Chest") };
	}
	if(first_Chest)
	{
		const d_Info = typeof get_Chest_Display_Name === "function" ? get_Chest_Display_Name(first_Chest, row) : { short: first_Chest.replace(/_/g, " ") };
		return { id: "ch:" + first_Chest, order: 30, label: d_Info.short, icon_HTML: get_Loot_Img_Icon_HTML("chest_main", 14, "Named Chest") };
	}
	return { id: "other", order: 80, label: "Drops", icon_HTML: get_Loot_Img_Icon_HTML("chest_generic", 14) };
}

function toggle_Available_Items_Row_Expand(row_ID)
{
	if(!row_ID) { return; }
	if(_expanded_Item_Row_IDs.has(row_ID)) { _expanded_Item_Row_IDs.delete(row_ID); }
	else { _expanded_Item_Row_IDs.add(row_ID); }
	const row_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(row_ID) : -1;
	if(row_Idx >= 0 && table_Row_Elements[row_Idx])
	{
		const td = table_Row_Elements[row_Idx].children[column_Name_To_Array_Index.available_Items];
		if(td) { td.innerHTML = build_Redesigned_Available_Items_Cell_HTML(table_Body_Array[row_Idx]); }
	}
}

function handle_Item_Name_Click(event, item_Key, row_ID)
{
	if(!loot_Display_Settings.open_Internal_Page) { return true; }
	if(event && (event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1)) { return true; }
	if(event) { event.preventDefault(); event.stopPropagation(); }
	open_Item_Inspector_Modal(item_Key, { from_Row_ID: row_ID || "" });
	return false;
}

function build_Redesigned_Available_Items_Cell_HTML(row_Data, active_Search_Override = null)
{
	const raw_Items = (row_Data && row_Data.available_Items) ? row_Data.available_Items : [];
	if(raw_Items.length === 0) { return ""; }

	const row_ID = get_Row_ID(row_Data);
	const safe_Rid = escape_JS_Single_Attr(row_ID);
	const diff = typeof get_Effective_Difficulty === "function" ? get_Effective_Difficulty(row_Data) : "Elite";
	const model = build_Quest_Chest_Models(row_Data, diff, null, { include_Curves: false });
	const prob_Map = get_Row_Item_Drop_Chance_Map(row_Data, model);
	const collapsed_List = collapse_Row_Difficulty_Variants(raw_Items, diff);

	// Check if any phrase search filter is active (auto-expand matching items if so!)
	let active_Search = "";
	if(active_Search_Override !== null && active_Search_Override !== undefined)
	{
		active_Search = String(active_Search_Override);
	}
	else
	{
		const search_El = (typeof contains_Phrases_Input_Box_Element !== "undefined" && contains_Phrases_Input_Box_Element) ? contains_Phrases_Input_Box_Element : document.getElementById("contains_Phrases_Input_Box");
		const search_Mod_Cb = (typeof search_Item_Modifiers_Checkbox_Element !== "undefined" && search_Item_Modifiers_Checkbox_Element) ? search_Item_Modifiers_Checkbox_Element : document.getElementById("search_Item_Modifiers_Checkbox");
		active_Search = (search_El && (!search_Mod_Cb || search_Mod_Cb.checked)) ? String(search_El.value || "").trim().toLowerCase() : "";
	}

	// Enrich every item with visual class, wishlisted state, priority, and drop chance
	const enriched = collapsed_List.map((entry, idx) =>
	{
		const it = entry.item;
		const key = get_Item_Short_Key(it.item_Link);
		const reg = ITEMS_BY_ID.get(key);
		const is_Obtained = Boolean(reg && reg.obtained);
		const custom_Val = Number((reg && reg.custom_Value) || 0);
		const is_Wish = typeof is_Item_Wishlisted === "function" && is_Item_Wishlisted(key);
		const vis = get_Item_Visual_Class(key, it);
		const p_Rec = prob_Map.get(key) || null;
		const drop_Pct = p_Rec ? p_Rec.prob : 0;
		const src_Grp = get_Item_Primary_Source_Group(it, row_Data);
		const matches_Search = active_Search ? (String(it.item_Name || "").toLowerCase().includes(active_Search) || (vis._effects_Lower ? vis._effects_Lower.includes(active_Search) : false)) : false;
		const is_Pinned_Top = is_Wish || custom_Val !== 0 || vis.is_Artifact || vis.is_Rare || matches_Search;
		return {
			item: it,
			key: key,
			reg: reg,
			is_Obtained: is_Obtained,
			custom_Val: custom_Val,
			is_Wish: is_Wish,
			vis: vis,
			drop_Pct: drop_Pct,
			src_Grp: src_Grp,
			variant_Note: entry.variant_Note,
			matches_Search: matches_Search,
			is_Pinned_Top: is_Pinned_Top,
			orig_Idx: idx
		};
	});

	// Determine grouping buckets
	const mode = loot_Display_Settings.item_Grouping || "source";
	const group_Map = new Map();
	for(let i = 0; i < enriched.length; i++)
	{
		const e = enriched[i];
		let g_Id = "all", g_Order = 0, g_Label = "", g_Icon = "";
		if(mode === "source")
		{
			g_Id = e.src_Grp.id; g_Order = e.src_Grp.order; g_Label = e.src_Grp.label; g_Icon = e.src_Grp.icon_HTML || "";
		}
		else if(mode === "slot")
		{
			const cat_Ord = { artifact: 5, weapon: 10, armor: 20, accessory: 30, augment: 40, cosmetic: 50, ingredient: 60, other: 70 };
			const cat_Slot_Icon = { artifact: "trinket", weapon: "melee", armor: "armor", accessory: "finger", augment: "augment", cosmetic: "cosmetic", ingredient: "ingredient", other: "other" };
			g_Id = e.vis.cat; g_Order = cat_Ord[e.vis.cat] || 70; g_Label = e.vis.cat_Label;
			g_Icon = render_Slot_SVG_HTML(cat_Slot_Icon[e.vis.cat] || "other", e.vis.cls);
		}
		let grp = group_Map.get(g_Id);
		if(!grp) { grp = { id: g_Id, order: g_Order, label: g_Label, icon_HTML: g_Icon, items: [] }; group_Map.set(g_Id, grp); }
		grp.items.push(e);
	}

	const groups = Array.from(group_Map.values()).sort((a, b) => a.order - b.order);
	for(let g = 0; g < groups.length; g++)
	{
		groups[g].items.sort((a, b) =>
		{
			if(a.is_Wish !== b.is_Wish) { return a.is_Wish ? -1 : 1; }
			if(a.matches_Search !== b.matches_Search) { return a.matches_Search ? -1 : 1; }
			if((a.custom_Val !== 0) !== (b.custom_Val !== 0)) { return a.custom_Val !== 0 ? -1 : 1; }
			if(a.vis.is_Artifact !== b.vis.is_Artifact) { return a.vis.is_Artifact ? -1 : 1; }
			if(a.vis.is_Rare !== b.vis.is_Rare) { return a.vis.is_Rare ? -1 : 1; }
			if(a.is_Obtained !== b.is_Obtained) { return a.is_Obtained ? 1 : -1; }
			return String(a.item.item_Name || "").localeCompare(String(b.item.item_Name || ""));
		});
	}

	const show_Group_Headers = mode !== "flat" && groups.length > 1;
	const max_Vis = Math.max(4, Number(loot_Display_Settings.max_Visible_Items || 10));
	const is_Expanded = _expanded_Item_Row_IDs.has(row_ID) || Boolean(active_Search) || enriched.length <= max_Vis;
	let shown_Count = 0;
	let hidden_Count = 0;

	const render_Item_Pill = (e) =>
	{
		const it = e.item;
		const escaped_Key = escape_HTML_Attribute(e.key);
		const safe_Key = escape_JS_Single_Attr(e.key);
		const note_Text = it.item_Note ? String(it.item_Note) : "";
		const note_Attrs = note_Text ? (" data-item-note = \"" + escape_HTML_Attribute(note_Text) + "\"") : "";
		const extra_Cls = [
			"item_Single_Entry",
			"item_Pill_V2",
			it.item_Type || "",
			e.vis.cls,
			note_Text ? "has_Item_Note" : "",
			e.is_Obtained ? "is_Obtained" : "",
			e.is_Wish ? "is_Wishlisted" : "",
			e.vis.is_Rare ? "is_Rare_Item" : "",
			e.matches_Search ? "is_Search_Match" : ""
		].filter(Boolean).join(" ");

		const val_Btn_Class = e.custom_Val !== 0 ? "item_Value_Btn has_Value" : "item_Value_Btn";
		const val_Btn_Text = e.custom_Val !== 0 ? ((e.custom_Val > 0 ? "+" : "") + e.custom_Val) : "+";
		const data_Text = escape_HTML_Attribute(it.item_Minimum_Level + " " + it.item_Name);

		const ing_Calc = (it.item_Type === "Crafting_Ingredient")
			? get_Difficulty_Ingredient_Calc(it.item_Name || it.drop_Quantity || "", row_Data, diff)
			: null;
		const qty_Chip = ing_Calc
			? ("<span class = \"item_Qty_Chip\" title = \"Expected on " + escape_HTML_Attribute(diff) + ": " + escape_HTML_Attribute(ing_Calc.detail_Text) + "\">" + escape_HTML_Attribute(ing_Calc.badge_Text) + "</span>")
			: (it.drop_Quantity ? ("<span class = \"item_Qty_Chip\">" + escape_HTML_Attribute(it.drop_Quantity) + "</span>") : "");
		const rare_Badge = e.vis.is_Rare
			? "<span class = \"item_Rare_Tag\" title = \"Rare sub-roll inside this chest\">Rare</span>"
			: "";
		const rate_Chip = (loot_Display_Settings.show_Drop_Rates && e.drop_Pct > 0)
			? ("<span class = \"item_Rate_Chip\">" + format_Loot_Pct_Compact(e.drop_Pct) + "</span>")
			: "";
		const var_Chip = e.variant_Note
			? ("<span class = \"item_Var_Chip\" title = \"Difficulty-scaled variant (" + escape_HTML_Attribute(e.variant_Note) + ")\">" + escape_HTML_Attribute(e.variant_Note) + "</span>")
			: "";
		const anom_Dot = e.vis.has_Anomaly ? "<span class = \"item_Anom_Dot\" title = \"Has notable loot/mutation quirk — click item for details\">⚠</span>" : "";
		const wish_Star = "<button type = \"button\" class = \"item_Wish_Star" + (e.is_Wish ? " is_Wished" : "") + "\" onclick = \"event.stopPropagation(); toggle_Item_Wishlist('" + safe_Key + "');\" title = \"" + (e.is_Wish ? "Remove from Wishlist" : "Pin to Loot Wishlist") + "\">" + (e.is_Wish ? "★" : "☆") + "</button>";
		const clean_Name = e.variant_Note ? String(it.item_Name || "").replace(/\s*\(level \d+\)$/, "") : String(it.item_Name || "");
		const ml_Tag = Number(it.item_Minimum_Level || 0) > 0
			? ("<span class = \"item_Minimum_Level_Title\" title = \"Minimum Level " + it.item_Minimum_Level + "\">" + it.item_Minimum_Level + "</span>")
			: "";

		return "<span class = \"" + extra_Cls + "\" data-item-key = \"" + escaped_Key + "\" data-item-name = \"" + escape_HTML_Attribute(it.item_Name) + "\" data-item-ml = \"" + it.item_Minimum_Level + "\" data-item-type = \"" + escape_HTML_Attribute(it.item_Type) + "\"" + note_Attrs + " data-text_content = \"" + data_Text + "\">"
			+ "<span class = \"item_Lead_Controls\">"
			+ "<input type = \"checkbox\" class = \"item_Obtained_Checkbox\" data-item-key = \"" + escaped_Key + "\" title = \"Mark item obtained\"" + (e.is_Obtained ? " checked" : "") + ">"
			+ "<span class = \"item_Cat_Glyph " + e.vis.cls + "\" title = \"" + escape_HTML_Attribute(e.vis.slot_Label) + "\">" + e.vis.glyph + "</span>"
			+ ml_Tag
			+ "</span>"
			+ "<a class = \"item_Name_Title\" href = \"" + escape_HTML_Attribute(it.item_Link || "#") + "\" onclick = \"return handle_Item_Name_Click(event, '" + safe_Key + "', '" + safe_Rid + "');\">" + escape_HTML_Attribute(clean_Name) + "</a>"
			+ "<span class = \"item_Trail_Meta\">"
			+ rare_Badge + var_Chip + qty_Chip + anom_Dot + rate_Chip + wish_Star
			+ "<button type = \"button\" class = \"" + val_Btn_Class + "\" data-item-key = \"" + escaped_Key + "\" title = \"Set custom item farming weight\">" + val_Btn_Text + "</button>"
			+ "</span>"
			+ "</span>";
	};

	const out_Parts = ["<div class = \"ai_Cell_V2\">"];
	for(let g = 0; g < groups.length; g++)
	{
		const grp = groups[g];
		const grp_Rows = [];
		for(let i = 0; i < grp.items.length; i++)
		{
			const e = grp.items[i];
			if(!is_Expanded && !e.is_Pinned_Top && shown_Count >= max_Vis)
			{
				hidden_Count++;
				continue;
			}
			grp_Rows.push(render_Item_Pill(e));
			shown_Count++;
		}
		if(grp_Rows.length === 0) { continue; }
		if(show_Group_Headers)
		{
			out_Parts.push("<div class = \"ai_Group_Hdr\"><span class = \"ai_Group_Lbl\">" + (grp.icon_HTML || "") + " " + escape_HTML_Attribute(grp.label) + "</span><span class = \"ai_Group_Cnt\">" + grp.items.length + "</span></div>");
		}
		out_Parts.push(grp_Rows.join(""));
	}

	if(hidden_Count > 0)
	{
		out_Parts.push("<button type = \"button\" class = \"ai_Expand_Btn\" onclick = \"event.stopPropagation(); toggle_Available_Items_Row_Expand('" + safe_Rid + "');\">+ " + hidden_Count + " more item" + (hidden_Count === 1 ? "" : "s") + " ▾</button>");
	}
	else if(_expanded_Item_Row_IDs.has(row_ID) && enriched.length > max_Vis)
	{
		out_Parts.push("<button type = \"button\" class = \"ai_Expand_Btn\" onclick = \"event.stopPropagation(); toggle_Available_Items_Row_Expand('" + safe_Rid + "');\">Show fewer items ▴</button>");
	}
	out_Parts.push("</div>");
	return out_Parts.join("");
}

/* ---------- 4. Upgraded Interactive Chest Loot Explorer Modal ---------- */
let _cdm_Preview_Diff = ""; // "" = active difficulty, or "Casual"|"Normal"|"Hard"|"Elite"|"Reaper"

function set_Chest_Modal_Preview_Diff(diff_Str)
{
	_cdm_Preview_Diff = diff_Str || "";
	render_Chest_Drop_Modal();
}

function render_Chest_Drop_Modal_V2()
{
	const title_El = document.getElementById("cdm_Title");
	const body_El = document.getElementById("cdm_Body");
	const t_Chest = document.getElementById("cdm_Tab_Chest");
	const t_Gen = document.getElementById("cdm_Tab_Generic");
	if(!body_El) { return; }

	const is_Gen = _cdm_Active_State.tab === "generic";
	if(t_Chest) { t_Chest.classList.toggle("primary_Action_Btn", !is_Gen); }
	if(t_Gen) { t_Gen.classList.toggle("primary_Action_Btn", is_Gen); }

	const row_Idx = (typeof get_Current_Row_Index_By_ID === "function") ? get_Current_Row_Index_By_ID(_cdm_Active_State.row_ID) : -1;
	const row = row_Idx >= 0 ? table_Body_Array[row_Idx] : null;
	const active_Diff = row ? get_Effective_Difficulty(row) : "Elite";
	const view_Diff = _cdm_Preview_Diff || active_Diff;
	const model = row ? build_Quest_Chest_Models(row, view_Diff) : null;
	const lock_Info = model ? model.generic.lock_Info : null;

	const build_Lock_Banner_HTML = () =>
	{
		if(!lock_Info || (lock_Info.locked_Chests <= 0 && !lock_Info.dc_Detail && !lock_Info.wiki_Url)) { return ""; }
		const left_Parts = [];
		if(lock_Info.locked_Chests > 0)
		{
			left_Parts.push("<strong>" + get_Loot_Img_Icon_HTML("lock_gold", 14) + " " + lock_Info.locked_Chests + " Locked Chest" + (lock_Info.locked_Chests > 1 ? "s" : "") + "</strong>");
		}
		else { left_Parts.push("<strong>" + get_Loot_Img_Icon_HTML("lock_gold", 14) + " Quest Locks</strong>"); }
		if(lock_Info.dc_Detail)
		{
			left_Parts.push(escape_HTML_Attribute(lock_Info.dc_Detail) + " <span class = \"pl_Sub_Hint\">(" + escape_HTML_Attribute(lock_Info.dc_Source) + ")</span>");
		}
		else if(lock_Info.locked_Chests > 0) { left_Parts.push("Requires Open Lock or Knock"); }
		const wiki_Link = lock_Info.wiki_Url
			? ("<a class = \"cdm_Lock_Wiki_Link\" href = \"" + escape_HTML_Attribute(lock_Info.wiki_Url) + "\" target = \"_blank\" rel = \"noopener\">DDO Wiki Lock DCs ↗</a>")
			: "";
		return "<div class = \"cdm_Lock_Banner\"><span>" + left_Parts.join(" · ") + "</span>" + wiki_Link + "</div>";
	};

	const build_Champions_Banner_HTML = () =>
	{
		if(!model || !model.generic || !model.generic.champions) { return ""; }
		const ch = model.generic.champions;
		if(ch.kills <= 0 && !ch.eligible) { return ""; }
		const curve_HTML = ch.curve.length > 0
			? ("<div class = \"cdm_Diff_Strip\" style = \"margin-top:5px;\">" + ch.curve.map(pt =>
				"<span class = \"cdm_Diff_Cell" + (pt.active ? " is_Active" : "") + "\"><small>" + pt.short + "</small><b>" + (pt.remnants > 0 ? ("~" + pt.remnants + " rem") : "0") + "</b><small style = \"opacity:0.7;\">" + (pt.champs > 0 ? ("~" + pt.champs + " ch") : "—") + "</small></span>"
			).join("") + "</div>")
			: "";
		const summary = ch.eligible
			? ("Est. <strong>~" + ch.champs + " Champions</strong> (~" + ch.kills + " enemies) → <strong>~" + ch.chests + " Champion chests</strong> → <strong>~" + ch.remnants + " Mysterious Remnants</strong> (avg " + ch.per_Chest + "/chest on " + escape_HTML_Attribute(view_Diff) + ")")
			: escape_HTML_Attribute(ch.reason || "No Champions on this difficulty");
		return "<div class = \"cdm_Champ_Banner\">"
			+ "<div class = \"cdm_Champ_Hdr\"><span>" + get_Loot_Img_Icon_HTML("champion_crown", 15) + " <strong>Monster Champions &amp; Mysterious Remnants</strong></span><span class = \"pl_Sub_Hint\">Mysterious Remnants drop from Champion chests, not standard chests</span></div>"
			+ "<div class = \"cdm_Champ_Body\">" + summary + "</div>"
			+ curve_HTML + "</div>";
	};

	// TAB 2: Generic Chest Loot Table
	if(is_Gen)
	{
		if(title_El)
		{
			title_El.innerHTML = get_Loot_Img_Icon_HTML("chest_generic", 18) + " " + escape_HTML_Attribute(row ? (row.adventure_Name + " — Generic Chest Loot Table") : "Generic Chest Loot Table");
		}
		const gt = (typeof DDO_GENERIC_CHEST_TABLE !== "undefined" && DDO_GENERIC_CHEST_TABLE) ? DDO_GENERIC_CHEST_TABLE : null;
		if(!gt) { body_El.innerHTML = "<p>Generic chest table not loaded.</p>"; return; }
		const bd = model ? model.generic.platinum : null;
		let html = "<div class = \"cdm_Section_Lead\">" + escape_HTML_Attribute(gt.source || "") + "</div>";
		if(row && bd)
		{
			html += "<div class = \"cdm_Context_Strip\">"
				+ "<span><strong>" + escape_HTML_Attribute(row.adventure_Name) + "</strong> (L" + row.level + " " + escape_HTML_Attribute(row.adventure_Tier) + ")</span>"
				+ "<span><strong>" + bd.total_Chests + " total chests</strong> (" + bd.named_Chests + " named + " + bd.generic_Chests + " generic)</span>"
				+ "<span>Est. Platinum: <strong class = \"cdm_Plat_Highlight\">" + bd.total_Plat.toLocaleString() + " pp</strong> (" + escape_HTML_Attribute(bd.style_Label) + ")</span>"
				+ "</div>";
			html += build_Lock_Banner_HTML();
			html += build_Champions_Banner_HTML();
			if(model.generic.ing_Details.length > 0)
			{
				html += "<div class = \"cdm_Ing_Banner\"><strong>" + render_Slot_SVG_HTML("ingredient", "it_Cat_Ingredient") + " " + escape_HTML_Attribute(row.adventure_Tier) + " Pack / Quest Special Drops (" + escape_HTML_Attribute(view_Diff) + "):</strong> "
					+ model.generic.ing_Details.map(d => "<span class = \"chest_Ing_Tag\">" + escape_HTML_Attribute(d.label) + (d.calc ? (" <b>" + escape_HTML_Attribute(d.calc.badge_Text) + "</b> (" + escape_HTML_Attribute(d.calc.range_Text) + ")") : "") + "</span>").join(" ") + "</div>";
			}
		}
		html += "<h4 class = \"cdm_Subhead\">✨ Prominent Rare Generic Drops</h4><div class = \"cdm_Rare_Grid\">";
		const rares = gt.prominent_Rare_Drops || [];
		for(let i = 0; i < rares.length; i++)
		{
			const r = rares[i];
			html += "<div class = \"cdm_Rare_Card\">"
				+ "<div class = \"cdm_Rare_Title\"><strong>" + escape_HTML_Attribute(r.name) + "</strong><span class = \"cdm_Rate_Pill\">" + escape_HTML_Attribute(r.chance) + "</span></div>"
				+ "<div class = \"cdm_Rare_Scope\">" + escape_HTML_Attribute(r.scope) + "</div>"
				+ "<div class = \"cdm_Rare_Note\">" + escape_HTML_Attribute(r.note) + "</div>"
				+ "</div>";
		}
		html += "</div><h4 class = \"cdm_Subhead\">📦 Grouped Standard Generic Loot Categories</h4><table class = \"cdm_Table\"><thead><tr><th>Category</th><th>Drop Rate</th><th>Value / Utility</th><th>Representative Drops</th></tr></thead><tbody>";
		const cats = gt.grouped_Categories || [];
		for(let i = 0; i < cats.length; i++)
		{
			const c = cats[i];
			html += "<tr><td><strong>" + escape_HTML_Attribute(c.category) + "</strong></td>"
				+ "<td style = \"white-space:nowrap;\">" + escape_HTML_Attribute(c.rate) + "</td>"
				+ "<td>" + escape_HTML_Attribute(c.value) + "</td>"
				+ "<td class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(c.examples) + "</td></tr>";
		}
		html += "</tbody></table>";
		body_El.innerHTML = html;
		return;
	}

	// TAB 1: Real-DDO Parallel Roll Chest Explorer
	if(!row || !model)
	{
		if(title_El) { title_El.textContent = "📦 Chest Loot Explorer"; }
		body_El.innerHTML = "<p>Select a quest chest to inspect its full drop table.</p>";
		return;
	}

	const safe_Rid = escape_JS_Single_Attr(get_Row_ID(row));
	const target_Cn = _cdm_Active_State.chest_Name;
	const show_Ch = (target_Cn && target_Cn !== "End_Reward")
		? model.chests.filter(c => c.name === target_Cn)
		: model.chests;
	const display_Ch = show_Ch.length > 0 ? show_Ch : model.chests;

	if(title_El)
	{
		const ch_Label = target_Cn === "End_Reward" ? "End Reward" : (target_Cn ? get_Chest_Display_Name(target_Cn, row).full : "All Quest Chests");
		const hdr_Icon = target_Cn === "End_Reward" ? "🏆" : get_Loot_Img_Icon_HTML(target_Cn && target_Cn.indexOf("Optional") !== -1 ? "chest_opt" : "chest_main", 18);
		title_El.innerHTML = hdr_Icon + " " + escape_HTML_Attribute(row.adventure_Name + " — " + ch_Label);
	}

	let html = "<div class = \"cdm_Context_Strip\">"
		+ "<span>Tier: <strong>" + escape_HTML_Attribute(row.adventure_Tier) + " L" + row.level + "</strong></span>"
		+ "<span>Named Bonus: <strong>" + (model.bonus >= 0 ? "+" : "") + Math.round(model.bonus * 100) + "%</strong></span>"
		+ (model.reaper_Hit > 0 ? ("<span>Reaper Hit: <strong>" + (model.reaper_Hit * 100).toFixed(0) + "%</strong></span>") : "")
		+ "<span>Chests: <strong>" + model.generic.total_Chests + "</strong> (" + model.generic.named_Chests + " named · " + model.generic.generic_Chests + " generic)</span>"
		+ (model.generic.platinum ? ("<span>Platinum: <strong class = \"cdm_Plat_Highlight\">" + model.generic.platinum.total_Plat.toLocaleString() + " pp</strong></span>") : "")
		+ "</div>";

	// Interactive Difficulty Preview Switcher + Chest Filter Switcher
	html += "<div class = \"cdm_Toolbar\">"
		+ "<div class = \"cdm_Diff_Switcher\"><span class = \"cdm_Tool_Lbl\">Preview Difficulty:</span>"
		+ "<button type = \"button\" class = \"cdm_Pill_Btn" + (!_cdm_Preview_Diff ? " is_Active" : "") + "\" onclick = \"set_Chest_Modal_Preview_Diff('')\">Active (" + escape_HTML_Attribute(active_Diff) + ")</button>"
		+ LOOT_DIFF_KEYS.map(dk =>
			"<button type = \"button\" class = \"cdm_Pill_Btn" + (_cdm_Preview_Diff === dk ? " is_Active" : "") + "\" onclick = \"set_Chest_Modal_Preview_Diff('" + dk + "')\">" + dk + "</button>"
		).join("")
		+ "</div>";

	if(model.chests.length > 1 || (model.chests.length > 0 && model.end_Reward))
	{
		html += "<div class = \"cdm_Chest_Switcher\"><span class = \"cdm_Tool_Lbl\">Chest:</span>"
			+ "<button type = \"button\" class = \"cdm_Pill_Btn" + (!target_Cn ? " is_Active" : "") + "\" onclick = \"_cdm_Active_State.chest_Name=''; render_Chest_Drop_Modal();\">All (" + (model.chests.length + (model.end_Reward ? 1 : 0)) + ")</button>"
			+ model.chests.map(c =>
				"<button type = \"button\" class = \"cdm_Pill_Btn" + (target_Cn === c.name ? " is_Active" : "") + "\" onclick = \"_cdm_Active_State.chest_Name='" + escape_JS_Single_Attr(c.name) + "'; render_Chest_Drop_Modal();\">" + get_Loot_Img_Icon_HTML(c.is_Optional ? "chest_opt" : "chest_main", 13) + " " + escape_HTML_Attribute(c.short_Name) + "</button>"
			).join("")
			+ (model.end_Reward ? ("<button type = \"button\" class = \"cdm_Pill_Btn" + (target_Cn === "End_Reward" ? " is_Active" : "") + "\" onclick = \"_cdm_Active_State.chest_Name='End_Reward'; render_Chest_Drop_Modal();\">🏆 End Reward</button>") : "")
			+ "</div>";
	}
	html += "</div>";

	html += build_Lock_Banner_HTML();
	html += build_Champions_Banner_HTML();

	if(model.generic.ing_Details.length > 0)
	{
		html += "<div class = \"cdm_Ing_Banner\"><strong>" + render_Slot_SVG_HTML("ingredient", "it_Cat_Ingredient") + " " + escape_HTML_Attribute(row.adventure_Tier) + " Pack / Quest Special Drops (" + escape_HTML_Attribute(view_Diff) + "):</strong> "
			+ model.generic.ing_Details.map(d => "<span class = \"chest_Ing_Tag\">" + escape_HTML_Attribute(d.label) + (d.calc ? (" <b>" + escape_HTML_Attribute(d.calc.badge_Text) + "</b> (" + escape_HTML_Attribute(d.calc.range_Text) + ")") : "") + "</span>").join(" ") + "</div>";
	}

	// Render each selected chest with its true Parallel Roll Pipeline!
	if(target_Cn !== "End_Reward")
	{
		for(let i = 0; i < display_Ch.length; i++)
		{
			const ch = display_Ch[i];
			const opt_Badge = ch.is_Optional
				? ("<span class = \"cdm_Tag_Pill" + (ch.opt_Included ? " is_Ok" : " is_Muted") + "\">" + (ch.opt_Included ? "Optional · Included" : "Optional · Skipped") + "</span>")
				: "<span class = \"cdm_Tag_Pill is_Main\">Standard Chest</span>";
			const yield_Summary = (ch.avg_SXP > 0 ? ("Avg <strong>" + ch.avg_SXP + " SXP</strong>") : "")
				+ (ch.avg_RF > 0 ? ((ch.avg_SXP > 0 ? " · " : "") + "Avg <strong>" + ch.avg_RF + " Reaper Frags</strong>") : "");

			html += "<div class = \"cdm_Chest_Block\">"
				+ "<div class = \"cdm_Chest_Hdr\"><span>" + get_Loot_Img_Icon_HTML(ch.is_Optional ? "chest_opt" : "chest_main", 16) + " <strong>" + escape_HTML_Attribute(ch.full_Name) + "</strong> " + opt_Badge + "</span><span class = \"cdm_Hdr_Yield\">" + yield_Summary + "</span></div>";

			if(ch.anomalies.length > 0)
			{
				html += "<div class = \"cdm_Anom_Banner\">" + ch.anomalies.map(a => "<div>⚠ " + escape_HTML_Attribute(a) + "</div>").join("") + "</div>";
			}

			let roll_Num = 0;
			for(let r = 0; r < ch.rolls.length; r++)
			{
				const rl = ch.rolls[r];
				const is_Sub = rl.kind === "rare_sub";
				if(!is_Sub) { roll_Num++; }
				const roll_Prefix = is_Sub ? "↳ Sub-Roll" : ("Roll " + roll_Num);
				const diff_Curve_HTML = !is_Sub ? ("<div class = \"cdm_Diff_Strip\">" + rl.curve.map(pt =>
					"<span class = \"cdm_Diff_Cell" + (pt.active ? " is_Active" : "") + "\"><small>" + pt.short + "</small><b>" + format_Loot_Pct_Compact(pt.eff) + "</b></span>"
				).join("") + "</div>") : "";

				html += "<div class = \"cdm_Roll_Section" + (is_Sub ? " is_Rare_Sub" : "") + "\">"
					+ "<div class = \"cdm_Channel_Hdr\">"
					+ "<span><span class = \"cdm_Roll_Num\">" + roll_Prefix + "</span> <strong>" + escape_HTML_Attribute(rl.label) + "</strong> · Pool Gate: <strong>" + format_Loot_Pct_Detailed(rl.ev.pool_Chance) + "</strong>"
					+ (rl.filtered_Variants ? (" <span class = \"pl_Sub_Hint\">(" + escape_HTML_Attribute(view_Diff) + " variants)</span>") : "")
					+ "</span>"
					+ "<span class = \"cdm_Scale_Pill " + rl.scaling.cls + "\" title = \"" + escape_HTML_Attribute(rl.scaling.desc) + "\">" + escape_HTML_Attribute(rl.scaling.short) + "</span>"
					+ "</div>"
					+ diff_Curve_HTML;

				if(rl.ev.rep < 0.98)
				{
					html += "<div class = \"cdm_Rep_Note\">Note: " + Math.round(rl.ev.rep * 100) + "% of this roll's pool is listed equipment; the remaining " + Math.round((1 - rl.ev.rep) * 100) + "% rolls unlisted augments or ingredients.</div>";
				}

				if(rl.items.length > 0)
				{
					html += "<table class = \"cdm_Table\"><thead><tr>"
						+ "<th>Item (click to inspect)</th><th>Slot / ML</th><th>Pool Share" + (rl.is_Uneven ? " ⚠" : "") + "</th><th>Drop Chance</th><th>Expected Runs</th><th>Mythic / Reaper</th><th>SXP</th>"
						+ "</tr></thead><tbody>";
					for(let k = 0; k < rl.items.length; k++)
					{
						const it = rl.items[k];
						const is_Wish = typeof is_Item_Wishlisted === "function" && is_Item_Wishlisted(it.key);
						const reg = ITEMS_BY_ID.get(it.key);
						const is_Obt = Boolean(reg && reg.obtained);
						const safe_K = escape_JS_Single_Attr(it.key);
						const wish_Btn = it.key
							? ("<button type = \"button\" class = \"cdm_Wish_Btn" + (is_Wish ? " is_Wished" : "") + "\" onclick = \"toggle_Item_Wishlist('" + safe_K + "'); render_Chest_Drop_Modal();\" title = \"Toggle Wishlist\">" + (is_Wish ? "★" : "☆") + "</button>")
							: "";
						const obt_Btn = it.key
							? ("<input type = \"checkbox\" class = \"cdm_Obt_Cb\" title = \"Mark obtained\"" + (is_Obt ? " checked" : "") + " onchange = \"set_Item_Obtained('" + safe_K + "', this.checked); render_Chest_Drop_Modal();\">")
							: "";
						const mut_Parts = [];
						if(it.mythic.any > 0)
						{
							mut_Parts.push("<span class = \"cdm_Mut_My\" title = \"Mythic chance on drop\">M " + Math.round(it.mythic.any * 100) + "%" + (it.mythic.tier2_Share > 0 && it.mythic.tier2_Share < 0.99 ? (" (" + Math.round(it.mythic.tier2_Share * 100) + "% +3/+4)") : "") + "</span>");
						}
						if(it.rf_Yield > 0)
						{
							const is_Brk = it.vis.anomalies.includes("broken_helm_reaper");
							mut_Parts.push("<span class = \"" + (is_Brk ? "cdm_Mut_Warn" : "cdm_Mut_Reap") + "\" title = \"Reaper Forge crunch yield per Reaper hit\">R " + it.rf_Yield + "f" + (is_Brk ? " ⚠" : "") + "</span>");
						}
						const ing_Calc_Row = (it.item && it.item.item_Type === "Crafting_Ingredient")
							? get_Difficulty_Ingredient_Calc(it.name || it.qty || "", row, view_Diff)
							: null;
						const qty_Disp = ing_Calc_Row
							? (" <span class = \"item_Qty_Chip\" title = \"" + escape_HTML_Attribute(ing_Calc_Row.detail_Text) + "\">" + escape_HTML_Attribute(ing_Calc_Row.badge_Text) + " (" + escape_HTML_Attribute(ing_Calc_Row.range_Text) + ")</span>")
							: (it.qty ? (" <span class = \"pl_Sub_Hint\">(" + escape_HTML_Attribute(it.qty) + ")</span>") : "");
						const share_Cls = rl.is_Uneven ? " class = \"cdm_Skew_Cell\"" : "";
						html += "<tr class = \"" + (is_Obt ? "is_Obtained_Row" : "") + "\">"
							+ "<td>" + obt_Btn + " " + wish_Btn + " <span class = \"item_Cat_Glyph " + it.vis.cls + "\">" + it.vis.glyph + "</span> "
							+ "<a class = \"cdm_Item_Inspect_Link\" href = \"" + escape_HTML_Attribute(it.link || "#") + "\" onclick = \"return open_Item_From_Chest_Modal(event, '" + safe_K + "', '" + safe_Rid + "');\">" + escape_HTML_Attribute(it.name) + "</a>"
							+ qty_Disp
							+ (it.my_Eats ? " <span class = \"chest_Quirk_Badge\">Omitted from Mythic</span>" : "")
							+ "</td>"
							+ "<td class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(it.vis.slot_Label) + (it.ml ? (" · ML " + it.ml) : "") + "</td>"
							+ "<td" + share_Cls + ">" + format_Loot_Pct_Detailed(it.share) + "</td>"
							+ "<td><strong>" + format_Loot_Pct_Detailed(it.drop_Chance) + "</strong></td>"
							+ "<td class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(it.runs.label) + "</td>"
							+ "<td>" + (mut_Parts.length > 0 ? mut_Parts.join(" ") : "—") + "</td>"
							+ "<td>" + (it.sxp > 0 ? it.sxp : "—") + "</td>"
							+ "</tr>";
					}
					html += "</tbody></table>";
				}
				html += "</div>";
			}

			if(ch.bonus_Rolls.length > 0)
			{
				roll_Num++;
				html += "<div class = \"cdm_Roll_Section is_Bonus_Roll\">"
					+ "<div class = \"cdm_Channel_Hdr\"><span><span class = \"cdm_Roll_Num\">Roll " + roll_Num + "+</span> <strong>Independent Parallel Bonus Rolls</strong> <span class = \"pl_Sub_Hint\">(roll separately alongside Named Gear)</span></span></div>"
					+ "<ul class = \"cdm_Bonus_List\">";
				for(let bi = 0; bi < ch.bonus_Rolls.length; bi++)
				{
					const br = ch.bonus_Rolls[bi];
					html += "<li>" + br.icon + " <strong>" + escape_HTML_Attribute(br.label) + ":</strong> <strong>" + format_Loot_Pct_Detailed(br.eff_Rate) + "</strong>"
						+ " <span class = \"cdm_Scale_Pill " + br.scaling.cls + "\">" + escape_HTML_Attribute(br.scaling.short) + "</span>"
						+ (br.avg_SXP > 0 ? (" · +" + br.avg_SXP + " avg SXP") : "")
						+ (br.avg_RF > 0 ? (" · +" + br.avg_RF + " avg RF") : "")
						+ "</li>";
				}
				html += "</ul></div>";
			}

			html += "<div class = \"cdm_Generic_Link_Row\">"
				+ "<span>" + get_Loot_Img_Icon_HTML("chest_generic", 14) + " <strong>Final Roll · Generic Chest Loot:</strong> Random-Gen Gear, Potions, Scrolls, Gems, Platinum, Tomes, XP Elixirs, Renown Tokens &amp; Card of Curse Cleansing (0.01%)</span>"
				+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"switch_Chest_Drop_Modal_Tab('generic')\">Open Generic Table →</button>"
				+ "</div></div>";
		}
	}

	// End Reward Section
	if(model.end_Reward && (!target_Cn || target_Cn === "End_Reward"))
	{
		const er = model.end_Reward;
		const er_Hdr_Desc = er.mode === "independent"
			? (format_Loot_Pct_Compact(er.std_Rate) + " per item / run" + (er.repeat_Every > 1 ? (" · 100% full list every " + er.repeat_Every + (er.repeat_Every === 3 ? "rd" : "th") + " (" + format_Loot_Pct_Compact(er.rate) + " avg)") : ""))
			: (format_Loot_Pct_Compact(er.rate) + " (" + (er.is_Full_List ? "Choose 1 from Full List" : (er.k + " of " + er.n + " offered")) + ")");
		html += "<div class = \"cdm_Chest_Block\"><div class = \"cdm_Chest_Hdr\"><span>🏆 <strong>Quest End Reward List</strong> · " + escape_HTML_Attribute(er_Hdr_Desc) + "</span>"
			+ (er.avg_SXP > 0 ? ("<span class = \"cdm_Hdr_Yield\">Avg <strong>" + er.avg_SXP + " SXP</strong></span>") : "") + "</div>"
			+ (er.profile_Note ? ("<div class = \"cdm_Rep_Note\" style = \"margin-top:4px;\">" + escape_HTML_Attribute(er.profile_Note) + "</div>") : "")
			+ "<table class = \"cdm_Table\"><thead><tr><th>Item (click to inspect)</th><th>Slot / ML</th><th>Offer Chance" + (er.repeat_Every > 1 ? " (Std / Avg)" : "") + "</th><th>Expected Runs</th><th>SXP</th></tr></thead><tbody>";
		for(let k = 0; k < er.items.length; k++)
		{
			const it = er.items[k];
			const safe_K = escape_JS_Single_Attr(it.key);
			const is_Wish = typeof is_Item_Wishlisted === "function" && is_Item_Wishlisted(it.key);
			const wish_Btn = it.key ? ("<button type = \"button\" class = \"cdm_Wish_Btn" + (is_Wish ? " is_Wished" : "") + "\" onclick = \"toggle_Item_Wishlist('" + safe_K + "'); render_Chest_Drop_Modal();\">" + (is_Wish ? "★" : "☆") + "</button> ") : "";
			const offer_Cell = (er.repeat_Every > 1 && Math.abs(it.std_Chance - it.offer_Chance) > 0.005)
				? (format_Loot_Pct_Compact(it.std_Chance) + " / <strong>" + format_Loot_Pct_Detailed(it.offer_Chance) + "</strong>")
				: ("<strong>" + format_Loot_Pct_Detailed(it.offer_Chance) + "</strong>");
			html += "<tr><td>" + wish_Btn + "<span class = \"item_Cat_Glyph " + it.vis.cls + "\">" + it.vis.glyph + "</span> "
				+ "<a class = \"cdm_Item_Inspect_Link\" href = \"" + escape_HTML_Attribute(it.link || "#") + "\" onclick = \"return open_Item_From_Chest_Modal(event, '" + safe_K + "', '" + safe_Rid + "');\">" + escape_HTML_Attribute(it.name) + "</a></td>"
				+ "<td class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(it.vis.slot_Label) + (it.ml ? (" · ML " + it.ml) : "") + "</td>"
				+ "<td>" + offer_Cell + "</td>"
				+ "<td class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(it.runs.label) + "</td>"
				+ "<td>" + (it.sxp > 0 ? it.sxp : "—") + "</td></tr>";
		}
		html += "</tbody></table></div>";
	}

	if(display_Ch.length === 0 && !model.end_Reward)
	{
		html += "<div class = \"cdm_Chest_Block\"><div class = \"cdm_Chest_Hdr\"><strong>" + get_Loot_Img_Icon_HTML("chest_generic", 16) + " Generic Chests Only (" + model.generic.generic_Chests + " chest" + (model.generic.generic_Chests === 1 ? "" : "s") + ")</strong></div>"
			+ "<p style = \"margin:6px 0;\">This quest has no named-item chest pool — all chests roll from the global DDO Generic Chest Loot Table.</p>"
			+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"switch_Chest_Drop_Modal_Tab('generic')\">View Full Generic Chest Loot Table →</button></div>";
	}

	body_El.innerHTML = html;
}

function open_Item_From_Chest_Modal(event, item_Key, row_ID)
{
	if(event && (event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1)) { return true; }
	if(event) { event.preventDefault(); event.stopPropagation(); }
	_item_Inspector_Back_To_Chest = {
		row_ID: _cdm_Active_State.row_ID,
		chest_Name: _cdm_Active_State.chest_Name,
		tab: _cdm_Active_State.tab
	};
	close_Chest_Drop_Modal();
	open_Item_Inspector_Modal(item_Key, { from_Row_ID: row_ID || "", preserve_Chest_Return: true });
	return false;
}

/* ---------- 5. Built-In Internal Item Inspector / Compendium Page ---------- */
function format_Enchantment_Line_HTML(raw_Line)
{
	const line = String(raw_Line || "").trim();
	const aug_Map = [
		[/^Red Augment Slot/i, "#ef4444"],
		[/^Blue Augment Slot/i, "#3b82f6"],
		[/^Yellow Augment Slot/i, "#eab308"],
		[/^Green Augment Slot/i, "#22c55e"],
		[/^Purple Augment Slot/i, "#a855f7"],
		[/^Orange Augment Slot/i, "#f97316"],
		[/^Colorless Augment Slot/i, "#cbd5e1"],
		[/^Sun Augment Slot/i, "#facc15"],
		[/^Moon Augment Slot/i, "#93c5fd"]
	];
	for(let i = 0; i < aug_Map.length; i++)
	{
		if(aug_Map[i][0].test(line))
		{
			return "<li class = \"ii_Ench_Aug\"><span class = \"ii_Aug_Dot\" style = \"background:" + aug_Map[i][1] + ";\"></span>" + escape_HTML_Attribute(line) + "</li>";
		}
	}
	if(/^Set:\s*/i.test(line))
	{
		return "<li class = \"ii_Ench_Set\">✦ " + escape_HTML_Attribute(line) + "</li>";
	}
	// Highlight trailing bonus channel like "(Insightful)", "(Quality)", "(Profane)", "(Artifact)"
	const m = line.match(/^(.*?)(\s*\([^)]+\))$/);
	if(m)
	{
		return "<li>" + escape_HTML_Attribute(m[1]) + "<span class = \"ii_Chan_Tag\">" + escape_HTML_Attribute(m[2]) + "</span></li>";
	}
	return "<li>" + escape_HTML_Attribute(line) + "</li>";
}

function open_Item_Inspector_Modal(item_Key, opts = {})
{
	ensure_Loot_Engine_Indexes();
	const modal = (typeof ensure_Modal_Mounted === "function") ? ensure_Modal_Mounted("item_Inspector_Modal") : document.getElementById("item_Inspector_Modal");
	if(!modal || !item_Key) { return; }
	if(!opts.preserve_Chest_Return && !opts.is_Back && !opts.push_History)
	{
		_item_Inspector_Back_To_Chest = null;
		_item_Inspector_History = [];
	}
	else if(opts.push_History && _item_Inspector_Active_Key && _item_Inspector_Active_Key !== item_Key)
	{
		_item_Inspector_History.push(_item_Inspector_Active_Key);
		if(_item_Inspector_History.length > 20) { _item_Inspector_History.shift(); }
	}
	_item_Inspector_Active_Key = item_Key;
	if(shared_Item_Tooltip_Element) { shared_Item_Tooltip_Element.style.display = "none"; }
	if(shared_Rich_Tooltip_Element) { shared_Rich_Tooltip_Element.style.display = "none"; }
	modal.style.display = "flex";
	render_Item_Inspector_Modal();
}

function close_Item_Inspector_Modal()
{
	const modal = document.getElementById("item_Inspector_Modal");
	if(modal) { modal.style.display = "none"; }
}

function navigate_Item_Inspector_Back()
{
	if(_item_Inspector_History.length > 0)
	{
		const prev = _item_Inspector_History.pop();
		open_Item_Inspector_Modal(prev, { is_Back: true, preserve_Chest_Return: Boolean(_item_Inspector_Back_To_Chest) });
		return;
	}
	if(_item_Inspector_Back_To_Chest)
	{
		const ret = _item_Inspector_Back_To_Chest;
		_item_Inspector_Back_To_Chest = null;
		close_Item_Inspector_Modal();
		open_Chest_Drop_Modal(ret.row_ID, ret.chest_Name, ret.tab);
	}
}

function locate_Quest_Row_From_Inspector(row_ID)
{
	close_Item_Inspector_Modal();
	close_Chest_Drop_Modal();
	const idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(row_ID) : -1;
	if(idx < 0 || !table_Row_Elements[idx]) { return; }
	const tr = table_Row_Elements[idx];
	tr.classList.remove("is_Filtered");
	tr.scrollIntoView({ behavior: "smooth", block: "center" });
	tr.classList.add("ii_Locate_Flash");
	setTimeout(() => tr.classList.remove("ii_Locate_Flash"), 2200);
}

function equip_Item_In_Gear_Planner_From_Inspector(item_Key, slot_Key)
{
	if(typeof open_Planners_Modal !== "function") { return; }
	const reg = ITEMS_BY_ID.get(item_Key);
	const dp = _get_Any_Dat_Item_Profile(item_Key);
	if(!reg && !dp) { return; }
	const item_Name = reg ? reg.name : ((dp && dp.name) || item_Key.replace(/^Item:/, "").replace(/_/g, " "));
	const item_ML = Number((reg && reg.ml) || (dp && dp.ml) || 0);
	const do_Equip = function()
	{
		if(typeof gear_Planner_State === "undefined") { return; }
		if(dp && dp.legacy) { gear_Planner_State.include_Legacy = true; }
		gear_Planner_State.locked_Slots[slot_Key] = item_Key;
		if(item_ML > 0)
		{
			if(item_ML > gear_Planner_State.max_ML) { gear_Planner_State.max_ML = Math.min(36, item_ML); }
			if(item_ML < gear_Planner_State.min_ML) { gear_Planner_State.min_ML = Math.max(1, item_ML - 5); }
		}
		close_Item_Inspector_Modal();
		open_Planners_Modal("gear_planner");
		if(typeof show_Toast_Message === "function") { show_Toast_Message("Locked " + item_Name + " into Gear Planner (" + slot_Key + ")"); }
	};
	if(typeof gear_Planner_State === "undefined" && typeof ensure_Lazy_Script_Group === "function")
	{
		ensure_Lazy_Script_Group("gear_planner").then(do_Equip);
		return;
	}
	do_Equip();
}

const _GP_SLOT_FALLBACK_BY_TYPE = {
	"Light Armor": "Armor", "Medium Armor": "Armor", "Heavy Armor": "Armor", "Clothing": "Armor", "Docent": "Armor",
	"Helm": "Helm", "Goggles": "Goggles", "Necklace": "Necklace", "Trinket": "Trinket",
	"Cloak": "Cloak", "Belt": "Belt", "Ring": "Ring 1", "Gloves": "Gloves", "Boots": "Boots", "Bracers": "Bracers"
};
const _GP_SLOT_FALLBACK_BY_SLOT = {
	"Head": "Helm", "Eye": "Goggles", "Neck": "Necklace", "Trinket": "Trinket",
	"Back": "Cloak", "Waist": "Belt", "Finger": "Ring 1", "Hand": "Gloves", "Feet": "Boots", "Wrist": "Bracers"
};

function find_Gear_Planner_Slot_For_Item(vis)
{
	if(!vis || !vis.tt) { return ""; }
	const t = String(vis.tt.t || "");
	const s = String(vis.tt.s || "");
	if(typeof GEAR_PLANNER_SLOTS !== "undefined")
	{
		for(let i = 0; i < GEAR_PLANNER_SLOTS.length; i++)
		{
			const sl = GEAR_PLANNER_SLOTS[i];
			if(sl.match_Types && sl.match_Types.includes(t)) { return sl.key; }
			if(sl.match_Slots && sl.match_Slots.includes(s)) { return sl.key; }
		}
		return "";
	}
	return _GP_SLOT_FALLBACK_BY_TYPE[t] || _GP_SLOT_FALLBACK_BY_SLOT[s] || "";
}

function render_Item_Inspector_Modal()
{
	const title_El = document.getElementById("ii_Title");
	const body_El = document.getElementById("ii_Body");
	const back_Btn = document.getElementById("ii_Back_Btn");
	if(!body_El || !_item_Inspector_Active_Key) { return; }

	ensure_Loot_Engine_Indexes();
	const key = _item_Inspector_Active_Key;
	const safe_Key = escape_JS_Single_Attr(key);
	const reg = ITEMS_BY_ID.get(key) || null;
	const dp = _get_Any_Dat_Item_Profile(key);
	const vis = get_Item_Visual_Class(key, reg ? { item_Type: reg.type } : null);
	const name = (reg && reg.name) || (dp && dp.name) || key.replace(/^Item:/, "").replace(/_/g, " ");
	const ml = Number((reg && reg.ml) || (dp && dp.ml) || (vis.meta && vis.meta.ml) || 0);
	const is_Legacy_Only = Boolean(!reg && dp && dp.legacy);
	const wiki_Link = (reg && reg.link) ? reg.link : ("https://ddowiki.com/page/" + encodeURIComponent(name.replace(/\s+/g, "_")));
	const comp_Link = (dp && dp.compUrl) ? String(dp.compUrl) : "";
	const is_Obt = Boolean(reg && reg.obtained);
	const is_Leg_Owned = is_Legacy_Only && typeof is_Legacy_Item_Owned === "function" && is_Legacy_Item_Owned(key);
	const is_Wish = typeof is_Item_Wishlisted === "function" && is_Item_Wishlisted(key);
	const custom_Val = Number((reg && reg.custom_Value) || 0);
	const ml_Badge_Txt = ml > 0
		? ((dp && dp.noMl) ? "ML 1 (No ML)" : ((dp && dp.mlEst) ? ("~ML " + ml) : ("ML " + ml)))
		: "";
	const ml_Badge_Title = (dp && dp.mlNote) ? (" title = \"" + escape_HTML_Attribute(dp.mlNote) + "\"") : "";

	if(title_El)
	{
		title_El.innerHTML = "<span class = \"item_Cat_Glyph " + vis.cls + "\">" + vis.glyph + "</span> " + escape_HTML_Attribute(name)
			+ (vis.is_Artifact ? " <span class = \"tt_MA_Badge\">★ Minor Artifact</span>" : "");
	}
	if(back_Btn)
	{
		if(_item_Inspector_History.length > 0)
		{
			back_Btn.style.display = "inline-flex";
			back_Btn.textContent = "← Previous Item";
		}
		else if(_item_Inspector_Back_To_Chest)
		{
			back_Btn.style.display = "inline-flex";
			back_Btn.textContent = "← Back to Chest";
		}
		else
		{
			back_Btn.style.display = "none";
		}
	}

	const synth_Item = { item_Link: wiki_Link, item_Type: (reg && reg.type) || "Named_Equipment", item_Minimum_Level: ml };
	const sxp = typeof get_Item_Sentient_Experience === "function" ? get_Item_Sentient_Experience(synth_Item) : 0;
	const rf = typeof get_Item_Reaper_Fragment_Yield === "function" ? get_Item_Reaper_Fragment_Yield(synth_Item) : 0;
	const gp_Slot = find_Gear_Planner_Slot_For_Item(vis);

	// 1. Top Action & Variant Switcher Bar
	let html = "<div class = \"ii_Action_Bar\">"
		+ "<div class = \"ii_Meta_Pills\">"
		+ (ml_Badge_Txt ? ("<span class = \"ii_Pill is_ML\"" + ml_Badge_Title + ">" + escape_HTML_Attribute(ml_Badge_Txt) + "</span>") : "")
		+ "<span class = \"ii_Pill\">" + escape_HTML_Attribute(vis.slot_Label) + "</span>"
		+ (vis.binding ? ("<span class = \"ii_Pill is_Bind\">" + escape_HTML_Attribute(vis.binding) + "</span>") : "")
		+ (dp && dp.legacy ? "<span class = \"ii_Pill is_Legacy\">Legacy / Bank Gear</span>" : "")
		+ (dp && dp.pool ? ("<span class = \"ii_Pill is_Pool\">" + escape_HTML_Attribute(dp.pool) + " Pool</span>") : "")
		+ "</div>"
		+ "<div class = \"ii_Controls\">"
		+ (!is_Legacy_Only
			? ("<label class = \"ii_Obt_Lbl\"><input type = \"checkbox\"" + (is_Obt ? " checked" : "") + " onchange = \"set_Item_Obtained('" + safe_Key + "', this.checked); render_Item_Inspector_Modal();\"> Obtained</label>"
				+ "<button type = \"button\" class = \"inline_Small_Button" + (is_Wish ? " primary_Action_Btn" : "") + "\" onclick = \"toggle_Item_Wishlist('" + safe_Key + "'); render_Item_Inspector_Modal();\">" + (is_Wish ? "★ Wishlisted" : "☆ Add to Wishlist") + "</button>"
				+ "<span class = \"ii_Wt_Wrap\">Weight: <input type = \"number\" class = \"filter_Number_Input\" style = \"width:52px;\" value = \"" + custom_Val + "\" step = \"5\" onchange = \"set_Item_Custom_Value('" + safe_Key + "', this.value); render_Item_Inspector_Modal();\"></span>")
			: ("<label class = \"ii_Obt_Lbl\" title = \"Mark this legacy item as owned in your bank so Gear Planner prioritizes it\"><input type = \"checkbox\"" + (is_Leg_Owned ? " checked" : "") + " onchange = \"if(typeof set_Legacy_Item_Owned === 'function'){set_Legacy_Item_Owned('" + safe_Key + "', this.checked);}\"> 🏦 Owned in Bank</label>"))
		+ (gp_Slot ? ("<button type = \"button\" class = \"inline_Small_Button\" onclick = \"equip_Item_In_Gear_Planner_From_Inspector('" + safe_Key + "', '" + escape_JS_Single_Attr(gp_Slot) + "');\">⚙ Gear Planner (" + escape_HTML_Attribute(gp_Slot) + ")</button>") : "")
		+ (comp_Link ? ("<a class = \"inline_Small_Button ii_Wiki_Link\" href = \"" + escape_HTML_Attribute(comp_Link) + "\" target = \"_blank\" rel = \"noopener\">Compendium ↗</a>") : "")
		+ "<a class = \"inline_Small_Button ii_Wiki_Link\" href = \"" + escape_HTML_Attribute(wiki_Link) + "\" target = \"_blank\" rel = \"noopener\">DDO Wiki ↗</a>"
		+ "</div></div>";

	// Variant / Tier Switcher (e.g. Heroic ML 15 <-> Legendary ML 29, or level 12 / 13 / 14!)
	const base_Key = _loot_Key_To_Base.get(key);
	const variants = base_Key ? (_loot_Base_To_Variants.get(base_Key) || []) : [];
	if(variants.length > 1)
	{
		html += "<div class = \"ii_Variant_Bar\"><span class = \"ii_Bar_Lbl\">Tiers &amp; Versions:</span>"
			+ variants.map(v =>
			{
				const is_Cur = v.key === key;
				return "<button type = \"button\" class = \"cdm_Pill_Btn" + (is_Cur ? " is_Active" : "") + "\" onclick = \"open_Item_Inspector_Modal('" + escape_JS_Single_Attr(v.key) + "', { push_History: true, preserve_Chest_Return: true });\">" + escape_HTML_Attribute(v.name) + " (" + escape_HTML_Attribute(v.badge) + ")</button>";
			}).join("")
			+ "</div>";
	}

	// 2. Main 2-Column Layout: Left = Authentic DDO Stat Card, Right = Live Drop Sources & Farming Matrix
	html += "<div class = \"ii_Grid\">";

	// LEFT COLUMN: Stat Card + Sentient / Reaper Economics + Quirks
	html += "<div class = \"ii_Stat_Col\">";
	html += "<div class = \"ii_Card ii_Stat_Card\">"
		+ "<div class = \"ii_Card_Hdr\">📜 Item Statistics &amp; Enchantments</div>";
	if(vis.tt)
	{
		if(vis.tt.d) { html += "<div class = \"ii_Core_Stat\"><strong>Damage:</strong> " + escape_HTML_Attribute(vis.tt.d) + "</div>"; }
		if(vis.tt.ac) { html += "<div class = \"ii_Core_Stat\"><strong>Armor Class:</strong> " + escape_HTML_Attribute(vis.tt.ac) + "</div>"; }
		if(vis.tt.sb) { html += "<div class = \"ii_Core_Stat\"><strong>Shield Bonus:</strong> " + escape_HTML_Attribute(vis.tt.sb) + "</div>"; }
		if(Array.isArray(vis.tt.e) && vis.tt.e.length > 0)
		{
			html += "<ul class = \"ii_Ench_List\">" + vis.tt.e.map(format_Enchantment_Line_HTML).join("") + "</ul>";
		}
		else { html += "<div class = \"ii_Muted\">No static enchantments listed for this item.</div>"; }
	}
	else if(dp && ((Array.isArray(dp.eff) && dp.eff.length > 0) || (Array.isArray(dp.augs) && dp.augs.length > 0)))
	{
		const lines = [];
		if(Array.isArray(dp.eff)) { for(let i = 0; i < dp.eff.length; i++) { lines.push(dp.eff[i]); } }
		if(Array.isArray(dp.augs)) { for(let i = 0; i < dp.augs.length; i++) { lines.push(dp.augs[i]); } }
		html += "<ul class = \"ii_Ench_List\">" + lines.map(format_Enchantment_Line_HTML).join("") + "</ul>";
	}
	else
	{
		html += "<div class = \"ii_Muted\">Detailed stat lines are not cached locally for this item — use the DDO Wiki link above for full text.</div>";
	}
	// Authoritative weapon/armor/set/Cannith baseline block (read-only informational benchmark)
	if(dp && dp.w)
	{
		const w = dp.w;
		const w_Tags = [];
		if(w.wt) { w_Tags.push(w.wt); }
		if(w.dice) { w_Tags.push((w.wMod || 1) + "[" + w.dice + "]"); }
		if(w.cMin && w.cMult) { w_Tags.push(w.cMin + "-20 / x" + w.cMult); }
		if(w.mat) { w_Tags.push("Material: " + w.mat); }
		if(Array.isArray(w.flags) && w.flags.length > 0) { w_Tags.push(w.flags.join(", ")); }
		if(w.sent) { w_Tags.push("Sentient-Ready"); }
		html += "<div class = \"ii_Core_Stat\" style = \"font-size:11.5px;opacity:0.92;\"><strong>Weapon Profile:</strong> " + escape_HTML_Attribute(w_Tags.join(" · ")) + "</div>";
	}
	if(dp && dp.a && (dp.a.ac > 0 || dp.a.mdb < 99 || dp.a.asf > 0))
	{
		const a_Tags = [];
		if(dp.a.aType) { a_Tags.push(dp.a.aType); }
		if(dp.a.ac > 0) { a_Tags.push("AC +" + dp.a.ac); }
		if(dp.a.mdb < 99) { a_Tags.push("MDB " + dp.a.mdb); }
		if(dp.a.acp) { a_Tags.push("ACP " + dp.a.acp); }
		if(dp.a.asf > 0) { a_Tags.push("ASF " + dp.a.asf + "%"); }
		html += "<div class = \"ii_Core_Stat\" style = \"font-size:11.5px;opacity:0.92;\"><strong>Armor Profile:</strong> " + escape_HTML_Attribute(a_Tags.join(" · ")) + "</div>";
	}
	if(dp && Array.isArray(dp.sets) && dp.sets.length > 0 && typeof DDO_SET_BONUSES !== "undefined" && DDO_SET_BONUSES)
	{
		for(let si = 0; si < dp.sets.length; si++)
		{
			const sRec = DDO_SET_BONUSES[dp.sets[si]];
			if(!sRec || !Array.isArray(sRec.tiers) || sRec.tiers.length === 0) { continue; }
			const t_Str = sRec.tiers.map(t => "(" + t.p + "pc) " + t.d).join(" | ");
			html += "<div class = \"ii_Note_Box\" style = \"margin-top:6px;\"><strong>Set — " + escape_HTML_Attribute(sRec.name) + ":</strong> " + escape_HTML_Attribute(t_Str) + "</div>";
		}
	}
	if(dp && Array.isArray(dp.st) && dp.st.length > 0 && typeof DDO_CANNITH_BASELINE !== "undefined" && DDO_CANNITH_BASELINE && DDO_CANNITH_BASELINE.curves)
	{
		const cmp_ML = Math.max(1, Math.min(36, Number(ml || dp.ml || 1)));
		const cc_Map = {
			str: "ability", dex: "ability", con: "ability", int: "ability", wis: "ability", cha: "ability",
			prr: "sheltering", mrr: "sheltering", fort: "fort", dodge: "dodge", hamp: "hamp",
			vitality: "false_life", deadly: "deadly", accuracy: "accuracy", seeker: "seeker",
			doublestrike: "doublestrike", doubleshot: "doubleshot", armor_pierce: "armor_pierce",
			deception: "deception", spell_power: "spell_power", spell_lore: "spell_lore",
			spell_dc: "spell_dc", spell_pen: "spell_pen", wizardry: "wizardry", speed: "speed"
		};
		const ch_Suf = { enhancement: "enh", insightful: "ins", competence: "comp", equipment: "equip", resistance: "res" };
		const cmp_Parts = [];
		for(let ti = 0; ti < dp.st.length && cmp_Parts.length < 4; ti++)
		{
			const tup = dp.st[ti];
			const base_C = cc_Map[tup[0]];
			const suf = ch_Suf[tup[1]] || "enh";
			const curve = base_C ? (DDO_CANNITH_BASELINE.curves[base_C + "_" + suf] || DDO_CANNITH_BASELINE.curves[base_C + "_enh"] || DDO_CANNITH_BASELINE.curves[base_C + "_comp"] || DDO_CANNITH_BASELINE.curves[base_C + "_equip"]) : null;
			if(!curve || !Array.isArray(curve.v)) { continue; }
			const cc_Val = Number(curve.v[cmp_ML] || 0);
			if(cc_Val <= 0) { continue; }
			const delta = Number(tup[2] || 0) - cc_Val;
			const sign = delta > 0 ? "+" : "";
			cmp_Parts.push(String(tup[0]).toUpperCase() + " " + tup[2] + " vs CC " + cc_Val + " (" + sign + delta + ")");
		}
		if(cmp_Parts.length > 0)
		{
			html += "<div class = \"ii_Core_Stat\" style = \"font-size:11px;margin-top:6px;opacity:0.88;\"><strong>vs. Cannith Crafting ML " + cmp_ML + ":</strong> " + escape_HTML_Attribute(cmp_Parts.join(" · ")) + "</div>";
		}
	}
	if(dp && dp.mlNote)
	{
		html += "<div class = \"ii_Note_Box\" style = \"margin-top:6px;font-size:11.5px;\">ℹ " + escape_HTML_Attribute(dp.mlNote) + "</div>";
	}
	if(reg && reg.note)
	{
		html += "<div class = \"ii_Note_Box\">" + escape_HTML_Attribute(reg.note) + "</div>";
	}
	html += "</div>";

	// Sentient / Mythic / Reaper Economics Card
	const myth_EE = get_Mythic_Rate_For_Difficulty(vis.meta, "Elite");
	const is_Brk_Helm = vis.anomalies.includes("broken_helm_reaper");
	html += "<div class = \"ii_Card ii_Econ_Card\">"
		+ "<div class = \"ii_Card_Hdr\">✨ Sentient XP, Mythic &amp; Reaper Forge</div>"
		+ "<div class = \"ii_Econ_Grid\">"
		+ "<div class = \"ii_Econ_Box\"><span class = \"ii_Econ_Lbl\">Sentient Jewel Food</span><strong class = \"" + (sxp > 0 ? "ii_Val_Sxp" : "ii_Muted") + "\">" + (sxp > 0 ? (sxp + " SXP") : "Not Feedable") + "</strong></div>"
		+ "<div class = \"ii_Econ_Box\"><span class = \"ii_Econ_Lbl\">Mythic Bonus (Elite+)</span><strong class = \"" + (myth_EE.any > 0 ? "ii_Val_Mythic" : "ii_Muted") + "\">" + (myth_EE.any > 0 ? (Math.round(myth_EE.any * 100) + "% (" + Math.round(myth_EE.tier2 * 1000) / 10 + "% +3/+4)") : "None") + "</strong></div>"
		+ "<div class = \"ii_Econ_Box\"><span class = \"ii_Econ_Lbl\">Reaper Forge Yield</span><strong class = \"" + (rf > 0 ? (is_Brk_Helm ? "ii_Val_Warn" : "ii_Val_Reaper") : "ii_Muted") + "\">" + (rf > 0 ? (rf + " frags / hit" + (is_Brk_Helm ? " ⚠" : "")) : "0 frags") + "</strong></div>"
		+ "</div>";
	if(vis.anomalies.length > 0 && typeof DAT_LOOT_QUIRK_TEXT !== "undefined")
	{
		for(let qi = 0; qi < vis.anomalies.length; qi++)
		{
			const msg = DAT_LOOT_QUIRK_TEXT[vis.anomalies[qi]];
			if(msg) { html += "<div class = \"cdm_Anom_Banner\" style = \"margin-top:8px;\">⚠ " + escape_HTML_Attribute(msg) + "</div>"; }
		}
	}
	html += "</div></div>";

	// RIGHT COLUMN: Where It Drops & Exact Probability / Farming Matrix
	html += "<div class = \"ii_Drops_Col\">";
	const source_Cards = [];
	const same_Chest_Peers = [];
	const row_IDs = (reg && Array.isArray(reg.row_IDs)) ? reg.row_IDs : [];

	for(let r = 0; r < row_IDs.length; r++)
	{
		const r_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(row_IDs[r]) : -1;
		if(r_Idx < 0 || !table_Body_Array[r_Idx]) { continue; }
		const row = table_Body_Array[r_Idx];
		const active_Diff = get_Effective_Difficulty(row);
		const model = build_Quest_Chest_Models(row, active_Diff);
		const rk = model.ransack;

		// Check chests
		for(let c = 0; c < model.chests.length; c++)
		{
			const ch = model.chests[c];
			for(let rl_I = 0; rl_I < ch.rolls.length; rl_I++)
			{
				const rl = ch.rolls[rl_I];
				const match = rl.items.find(x => x.key === key);
				if(!match) { continue; }
				// Collect peer items from primary chest for browsing
				if(same_Chest_Peers.length === 0)
				{
					for(let p = 0; p < rl.items.length; p++)
					{
						if(rl.items[p].key !== key) { same_Chest_Peers.push(rl.items[p]); }
					}
				}
				// Compute exact 5-difficulty per-item drop curve in O(1) per difficulty without rebuilding entire quest models 5x!
				const ch_Def = SENTIENT_CHANNEL_DEFS.find(x => x.table === rl.table);
				const q_Buckets = (typeof get_Row_Chest_Buckets === "function") ? get_Row_Chest_Buckets(row) : null;
				const ch_Bucket_Entry = q_Buckets ? q_Buckets.chests.find(x => x.name === ch.name) : null;
				const raw_B = (ch_Bucket_Entry && ch_Def) ? ch_Bucket_Entry.by_Table.get(ch_Def.table) : null;
				const d_Curve = LOOT_DIFF_KEYS.map((dk, di) =>
				{
					let ch_Prob = 0;
					if(ch_Def && raw_B)
					{
						const db = (typeof get_Difficulty_Filtered_Bucket === "function") ? get_Difficulty_Filtered_Bucket(raw_B, dk) : raw_B;
						const dev = evaluate_Chest_Channel(row, ch.name, ch_Def, dk, model.bonus, row.chest_Properties || {});
						if(dev.active && db && db.total_Weight > 0)
						{
							let sh = 0;
							for(let k = 0; k < db.keys.length; k++)
							{
								if(db.keys[k] === key) { sh += get_Item_Share_In_Bucket(db, k, dev.my_Split); }
							}
							if(sh > 0)
							{
								ch_Prob = dev.pool_Chance > 1.001
									? Math.min(1, 1 - Math.pow(Math.max(0, 1 - (dev.pool_Chance / Math.ceil(dev.pool_Chance)) * sh), Math.ceil(dev.pool_Chance)))
									: Math.min(1, dev.pool_Chance * sh);
							}
						}
					}
					return { diff: dk, short: LOOT_DIFF_SHORT[di], chance: ch_Prob, active: dk === active_Diff };
				});
				const p_Drop = match.drop_Chance;
				const p_My = p_Drop * match.mythic.any;
				const p_My_T2 = p_Drop * match.mythic.tier2;
				const p_Reap = (model.reaper_Hit > 0 && match.rf_Yield > 0) ? (p_Drop * model.reaper_Hit) : 0;
				const p_Both = (p_Reap > 0 && match.mythic.any > 0) ? (p_Drop * match.mythic.any * model.reaper_Hit) : 0;

				source_Cards.push({
					sort_Prob: p_Drop,
					row: row,
					row_ID: get_Row_ID(row),
					chest_Name: ch.name,
					chest_Label: ch.full_Name + (rl.kind === "rare_sub" ? " · Rare Upgrade" : ""),
					active_Diff: active_Diff,
					scaling: rl.scaling,
					anomalies: ch.anomalies,
					curve: d_Curve,
					share: match.share,
					is_Uneven: rl.is_Uneven,
					p_Drop: p_Drop,
					runs: match.runs,
					p_My: p_My,
					p_My_T2: p_My_T2,
					p_Reap: p_Reap,
					p_Both: p_Both,
					rk: rk
				});
			}
		}

		// Check End Reward
		if(model.end_Reward)
		{
			const em = model.end_Reward.items.find(x => x.key === key);
			if(em)
			{
				source_Cards.push({
					sort_Prob: em.offer_Chance,
					row: row,
					row_ID: get_Row_ID(row),
					chest_Name: "End_Reward",
					chest_Label: "🏆 Quest End Reward (" + (model.end_Reward.is_Full_List ? "Choose 1" : (model.end_Reward.k + " of " + model.end_Reward.n + " offered")) + ")",
					active_Diff: active_Diff,
					scaling: { kind: "guaranteed", short: "End Reward", cls: "cp_Scale_Guar", desc: "Offered upon turning in the quest." },
					anomalies: [],
					curve: null,
					share: 1 / Math.max(1, model.end_Reward.n),
					is_Uneven: false,
					p_Drop: em.offer_Chance,
					runs: em.runs,
					p_My: 0,
					p_My_T2: 0,
					p_Reap: 0,
					p_Both: 0,
					rk: rk
				});
			}
		}
	}

	source_Cards.sort((a, b) => b.sort_Prob - a.sort_Prob);
	html += "<div class = \"ii_Card\"><div class = \"ii_Card_Hdr\">🗺️ Where It Drops &amp; Live Farming Odds (" + source_Cards.length + " source" + (source_Cards.length === 1 ? "" : "s") + ")</div>";
	if(source_Cards.length === 0)
	{
		if(dp && dp.legacy)
		{
			const prov_Parts = [];
			if(dp.drop) { prov_Parts.push("<strong>Original Source:</strong> " + escape_HTML_Attribute(dp.drop)); }
			if(dp.pack) { prov_Parts.push("<strong>Pack / Event:</strong> " + escape_HTML_Attribute(dp.pack)); }
			if(dp.upd) { prov_Parts.push("<strong>Introduced:</strong> " + escape_HTML_Attribute(dp.upd)); }
			if(dp.pool) { prov_Parts.push("<strong>Pool:</strong> " + escape_HTML_Attribute(dp.pool)); }
			if(dp.mlSrc) { prov_Parts.push("<strong>ML Source:</strong> " + escape_HTML_Attribute(dp.mlSrc === "dat" ? "Game Data" : (dp.mlSrc === "wiki+comp" ? "Wiki + Compendium" : (dp.mlSrc === "comp" ? "DDO Compendium" : (dp.mlSrc === "wiki" ? "DDO Wiki" : (dp.mlSrc === "noml" ? "No Min Level" : dp.mlSrc + " (estimated)")))))); }
			html += "<div class = \"ii_Muted\"><strong>Legacy / Bank Gear (Unobtainable)</strong> — This retired or classic item is excluded from modern quest chest tables so drop-rate math stays accurate. Mark it <em>Owned in Bank</em> above to prioritize it in Gear Planner loadouts."
				+ (prov_Parts.length > 0 ? ("<div style = \"margin-top:6px;line-height:1.5;\">" + prov_Parts.join("<br>") + "</div>") : "")
				+ "</div>";
		}
		else if(dp && dp.pool)
		{
			html += "<div class = \"ii_Muted\"><strong>" + escape_HTML_Attribute(dp.pool) + " Multi-Weapon Pool</strong>"
				+ (dp.pack ? (" (" + escape_HTML_Attribute(dp.pack) + ")") : "")
				+ " — Individual variants are collapsed under their pool entry in quest chest tables so chest drop weights remain accurate, while expanded here and in the Combat Calculator.</div>";
		}
		else
		{
			html += "<div class = \"ii_Muted\">No quest chest drop source recorded in the table.</div>";
		}
	}
	else
	{
		for(let i = 0; i < source_Cards.length; i++)
		{
			const sc = source_Cards[i];
			const s_Rid = escape_JS_Single_Attr(sc.row_ID);
			const s_Cn = escape_JS_Single_Attr(sc.chest_Name);
			const rk_Pill = sc.rk.count > 0
				? ("<span class = \"ransack_Badge" + (sc.rk.is_Ransacked ? " is_Ransacked" : (sc.rk.is_Warning ? " is_Warning" : "")) + "\">" + sc.rk.count + "/7</span>")
				: "";

			html += "<div class = \"ii_Source_Card\">"
				+ "<div class = \"ii_Source_Hdr\">"
				+ "<div><strong>" + escape_HTML_Attribute(sc.row.adventure_Name) + "</strong> <span class = \"pl_Sub_Hint\">(" + escape_HTML_Attribute(sc.row.adventure_Tier) + " L" + sc.row.level + " · " + escape_HTML_Attribute(sc.row.adventure_Pack) + ")</span> " + rk_Pill + "</div>"
				+ "<div class = \"ii_Source_Btns\">"
				+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"close_Item_Inspector_Modal(); open_Chest_Drop_Modal('" + s_Rid + "', '" + s_Cn + "', 'chest');\">" + get_Loot_Img_Icon_HTML(sc.chest_Name && sc.chest_Name.indexOf("Optional") !== -1 ? "chest_opt" : "chest_main", 13) + " Chest</button>"
				+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"locate_Quest_Row_From_Inspector('" + s_Rid + "');\">Locate →</button>"
				+ "</div></div>"
				+ "<div class = \"ii_Source_Sub\"><span>" + escape_HTML_Attribute(sc.chest_Label) + "</span>"
				+ "<span class = \"cdm_Scale_Pill " + sc.scaling.cls + "\" title = \"" + escape_HTML_Attribute(sc.scaling.desc) + "\">" + escape_HTML_Attribute(sc.scaling.short) + "</span></div>";

			if(sc.curve)
			{
				html += "<div class = \"cdm_Diff_Strip\">" + sc.curve.map(pt =>
					"<span class = \"cdm_Diff_Cell" + (pt.active ? " is_Active" : "") + "\"><small>" + pt.short + "</small><b>" + format_Loot_Pct_Detailed(pt.chance) + "</b></span>"
				).join("") + "</div>";
			}

			html += "<div class = \"ii_Farm_Grid\">"
				+ "<div><small>Active (" + escape_HTML_Attribute(sc.active_Diff) + ")</small><strong>" + format_Loot_Pct_Detailed(sc.p_Drop) + "</strong></div>"
				+ "<div><small>Avg Runs</small><strong>" + (Number.isFinite(sc.runs.avg) ? (sc.runs.avg >= 100 ? Math.round(sc.runs.avg) : sc.runs.avg.toFixed(1)) : "—") + "</strong></div>"
				+ "<div><small>50% / 90% Runs</small><strong>" + (Number.isFinite(sc.runs.r50) ? (sc.runs.r50 + " / " + sc.runs.r90) : "—") + "</strong></div>"
				+ "<div><small>Pool Share" + (sc.is_Uneven ? " ⚠" : "") + "</small><strong>" + format_Loot_Pct_Detailed(sc.share) + "</strong></div>"
				+ "</div>";

			if(sc.p_My > 0 || sc.p_Reap > 0)
			{
				const mut_Rows = [];
				if(sc.p_My > 0) { mut_Rows.push("Mythic: <b>" + format_Loot_Pct_Detailed(sc.p_My) + "</b>" + (sc.p_My_T2 > 0 && sc.p_My_T2 < sc.p_My * 0.99 ? (" (+3/+4: <b>" + format_Loot_Pct_Detailed(sc.p_My_T2) + "</b>)") : "")); }
				if(sc.p_Reap > 0) { mut_Rows.push("Reaper: <b>" + format_Loot_Pct_Detailed(sc.p_Reap) + "</b>"); }
				if(sc.p_Both > 0) { mut_Rows.push("Mythic+Reaper: <b>" + format_Loot_Pct_Detailed(sc.p_Both) + "</b> (~" + Math.round(1 / sc.p_Both) + " runs)"); }
				html += "<div class = \"ii_Mut_Strip\">" + mut_Rows.join(" · ") + "</div>";
			}

			if(sc.anomalies.length > 0)
			{
				html += "<div class = \"cdm_Anom_Banner\" style = \"margin-top:6px;\">⚠ " + escape_HTML_Attribute(sc.anomalies[0]) + "</div>";
			}
			html += "</div>";
		}
	}
	html += "</div></div></div>";

	// 3. Bottom Connected Discovery: Named Set Siblings & Same-Chest Peers
	const item_Sets = _loot_Key_To_Sets.get(key) || [];
	for(let s = 0; s < item_Sets.length; s++)
	{
		const set_Name = item_Sets[s];
		const peers_Set = _loot_Set_To_Keys.get(set_Name);
		if(!peers_Set || peers_Set.size <= 1) { continue; }
		const peers = [];
		peers_Set.forEach(pk =>
		{
			const pr = ITEMS_BY_ID.get(pk);
			if(pr) { peers.push({ key: pk, reg: pr, vis: get_Item_Visual_Class(pk, { item_Type: pr.type }) }); }
		});
		peers.sort((a, b) => (a.reg.ml - b.reg.ml) || a.reg.name.localeCompare(b.reg.name));
		html += "<div class = \"ii_Card ii_Peer_Card\"><div class = \"ii_Card_Hdr\">✦ Set Siblings — " + escape_HTML_Attribute(set_Name) + " (" + peers.length + " items)</div>"
			+ "<div class = \"ii_Peer_Grid\">"
			+ peers.map(p =>
			{
				const is_Cur = p.key === key;
				const q_Name = (p.reg.row_IDs && p.reg.row_IDs[0]) ? p.reg.row_IDs[0].split("::")[1] : "";
				return "<button type = \"button\" class = \"ii_Peer_Chip" + (is_Cur ? " is_Current" : "") + (p.reg.obtained ? " is_Obt" : "") + "\" onclick = \"open_Item_Inspector_Modal('" + escape_JS_Single_Attr(p.key) + "', { push_History: true, preserve_Chest_Return: true });\">"
					+ "<span class = \"item_Cat_Glyph " + p.vis.cls + "\">" + p.vis.glyph + "</span> "
					+ "<strong>" + escape_HTML_Attribute(p.reg.name) + "</strong>"
					+ "<small>" + escape_HTML_Attribute(p.vis.slot_Label) + " · ML " + p.reg.ml + (q_Name ? (" · " + escape_HTML_Attribute(q_Name)) : "") + (p.reg.obtained ? " ✓" : "") + "</small>"
					+ "</button>";
			}).join("")
			+ "</div></div>";
	}

	if(same_Chest_Peers.length > 0)
	{
		html += "<div class = \"ii_Card ii_Peer_Card\"><div class = \"ii_Card_Hdr\">" + get_Loot_Img_Icon_HTML("chest_main", 15) + " Other Items in Same Chest (" + same_Chest_Peers.length + ")</div>"
			+ "<div class = \"ii_Peer_Grid\">"
			+ same_Chest_Peers.slice(0, 24).map(p =>
				"<button type = \"button\" class = \"ii_Peer_Chip\" onclick = \"open_Item_Inspector_Modal('" + escape_JS_Single_Attr(p.key) + "', { push_History: true, preserve_Chest_Return: true });\">"
				+ "<span class = \"item_Cat_Glyph " + p.vis.cls + "\">" + p.vis.glyph + "</span> "
				+ "<strong>" + escape_HTML_Attribute(p.name) + "</strong>"
				+ "<small>" + escape_HTML_Attribute(p.vis.slot_Label) + " · " + format_Loot_Pct_Detailed(p.drop_Chance) + "</small>"
				+ "</button>"
			).join("")
			+ "</div></div>";
	}

	body_El.innerHTML = html;
}

/* ---------- 6. Live Display Option Handlers ---------- */
function on_Loot_Display_Setting_Changed()
{
	const grp_Sel = document.getElementById("loot_Item_Grouping_Select");
	const var_Cb = document.getElementById("loot_Collapse_Variants_Checkbox");
	const rate_Cb = document.getElementById("loot_Show_Inline_Rates_Checkbox");
	const int_Cb = document.getElementById("loot_Internal_Item_Pages_Checkbox");
	if(grp_Sel) { loot_Display_Settings.item_Grouping = grp_Sel.value || "source"; }
	if(var_Cb) { loot_Display_Settings.collapse_Variants = Boolean(var_Cb.checked); }
	if(rate_Cb) { loot_Display_Settings.show_Drop_Rates = Boolean(rate_Cb.checked); }
	if(int_Cb) { loot_Display_Settings.open_Internal_Page = Boolean(int_Cb.checked); }

	if(table_Body_Loaded === true)
	{
		const ai_Col = column_Name_To_Array_Index.available_Items;
		const cp_Col = column_Name_To_Array_Index.chest_Properties;
		const ai_Vis = column_Properties[ai_Col] && column_Properties[ai_Col].visible !== false;
		const cp_Vis = column_Properties[cp_Col] && column_Properties[cp_Col].visible !== false;
		for(let i = 0; i < table_Body_Array.length; i++)
		{
			const tr = table_Row_Elements[i];
			if(!tr) { continue; }
			if(ai_Vis && tr.children[ai_Col])
			{
				tr.children[ai_Col].innerHTML = build_Redesigned_Available_Items_Cell_HTML(table_Body_Array[i]);
			}
			else if(!ai_Vis) { lazy_Column_Needs_Hydration.add(ai_Col); }
			if(cp_Vis && tr.children[cp_Col])
			{
				tr.children[cp_Col].innerHTML = render_Redesigned_Chest_Properties_HTML(table_Body_Array[i]);
			}
			else if(!cp_Vis) { tr._chest_Dirty = true; }
		}
	}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function sync_Loot_Display_Setting_Controls()
{
	const grp_Sel = document.getElementById("loot_Item_Grouping_Select");
	const var_Cb = document.getElementById("loot_Collapse_Variants_Checkbox");
	const rate_Cb = document.getElementById("loot_Show_Inline_Rates_Checkbox");
	const int_Cb = document.getElementById("loot_Internal_Item_Pages_Checkbox");
	if(grp_Sel) { grp_Sel.value = loot_Display_Settings.item_Grouping || "source"; }
	if(var_Cb) { var_Cb.checked = loot_Display_Settings.collapse_Variants !== false; }
	if(rate_Cb) { rate_Cb.checked = loot_Display_Settings.show_Drop_Rates !== false; }
	if(int_Cb) { int_Cb.checked = loot_Display_Settings.open_Internal_Page !== false; }
}

function get_Loot_Display_Settings_For_Save()
{
	return {
		item_Grouping: loot_Display_Settings.item_Grouping || "source",
		collapse_Variants: loot_Display_Settings.collapse_Variants !== false,
		show_Drop_Rates: loot_Display_Settings.show_Drop_Rates !== false,
		open_Internal_Page: loot_Display_Settings.open_Internal_Page !== false
	};
}

function restore_Loot_Display_Settings_From_Save(saved)
{
	if(!saved || typeof saved !== "object") { return; }
	if(saved.item_Grouping === "source" || saved.item_Grouping === "slot" || saved.item_Grouping === "flat")
	{
		loot_Display_Settings.item_Grouping = saved.item_Grouping;
	}
	if(saved.collapse_Variants !== undefined) { loot_Display_Settings.collapse_Variants = Boolean(saved.collapse_Variants); }
	if(saved.show_Drop_Rates !== undefined) { loot_Display_Settings.show_Drop_Rates = Boolean(saved.show_Drop_Rates); }
	if(saved.open_Internal_Page !== undefined) { loot_Display_Settings.open_Internal_Page = Boolean(saved.open_Internal_Page); }
	sync_Loot_Display_Setting_Controls();
}

function refresh_Available_Items_For_Row_Indices(row_Indices)
{
	if(table_Body_Loaded !== true || !Array.isArray(row_Indices)) { return; }
	const ai_Col = column_Name_To_Array_Index.available_Items;
	if(ai_Col === undefined) { return; }
	const ai_Vis = !column_Properties[ai_Col] || column_Properties[ai_Col].visible !== false;
	if(!ai_Vis)
	{
		lazy_Column_Needs_Hydration.add(ai_Col);
		return;
	}
	for(let i = 0; i < row_Indices.length; i++)
	{
		const idx = row_Indices[i];
		const tr = table_Row_Elements[idx];
		if(tr && tr.children[ai_Col] && table_Body_Array[idx])
		{
			tr.children[ai_Col].innerHTML = build_Redesigned_Available_Items_Cell_HTML(table_Body_Array[idx]);
		}
	}
}

document.addEventListener("keydown", function(ev)
{
	if(ev.key !== "Escape") { return; }
	const ii_Modal = document.getElementById("item_Inspector_Modal");
	if(ii_Modal && ii_Modal.style.display !== "none")
	{
		close_Item_Inspector_Modal();
		return;
	}
	const cdm = document.getElementById("chest_Drop_Modal");
	if(cdm && cdm.style.display !== "none")
	{
		close_Chest_Drop_Modal();
	}
});
