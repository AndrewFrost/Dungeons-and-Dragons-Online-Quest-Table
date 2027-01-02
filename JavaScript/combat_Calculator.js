/* Effective DPS, Defense & Weapon Attack Speed Calculator — Evaluated Live Against Quest Monster Profiles & Dangers */

const COMBAT_CALC_PRESETS = {
	melee_thf: {
		label: "⚔ 2H Melee (THF)",
		mode: "physical",
		weapon_Style: "thf_sword", base_Weapon: "Falchion", bab: 15, style_Spd_Pct: 0, enh_Spd_Pct: 15, boost_Spd_Pct: 0,
		rapid_Shot: false, rapid_Reload: false, quick_Draw: false, is_Moving: false, ptwf: false,
		base_Dmg: 48, crit_Min: 17, crit_Mult: 3, attacks_Sec: 1.84,
		power: 85, ds_Pct: 45, fort_Bypass: 35, prr_Shred: 10,
		elem: "none", sec_Elem: "light", spell_Crit_Pct: 10, spell_Crit_Mult: 2.0, spell_Pen: 0,
		bypasses: ["Slashing", "Magic", "Good", "Adamantine", "Ghost Touch"],
		hp: 650, ac: 58, prr: 65, mrr: 45, dodge: 14, conceal: 20, incorp: 10, fort: 125,
		save_Fort: 28, save_Ref: 22, save_Will: 20, evasion: "none", death_Ward: true,
		elem_Resist: 30, elem_Absorb: 15, ablative: "stoneskin"
	},
	ranged_inq: {
		label: "🏹 Ranged / Inquisitive",
		mode: "physical",
		weapon_Style: "xbow_dual", base_Weapon: "Heavy Crossbow", bab: 15, style_Spd_Pct: 0, enh_Spd_Pct: 15, boost_Spd_Pct: 0,
		rapid_Shot: true, rapid_Reload: true, quick_Draw: false, is_Moving: false, ptwf: false,
		base_Dmg: 42, crit_Min: 18, crit_Mult: 3, attacks_Sec: 1.54,
		power: 95, ds_Pct: 55, fort_Bypass: 45, prr_Shred: 15,
		elem: "law", sec_Elem: "fire", spell_Crit_Pct: 12, spell_Crit_Mult: 2.0, spell_Pen: 0,
		bypasses: ["Piercing", "Magic", "Lawful", "Good", "Silver", "Ghost Touch"],
		hp: 520, ac: 48, prr: 50, mrr: 50, dodge: 20, conceal: 20, incorp: 10, fort: 115,
		save_Fort: 22, save_Ref: 34, save_Will: 22, evasion: "evasion", death_Ward: true,
		elem_Resist: 30, elem_Absorb: 15, ablative: "none"
	},
	nuker_fire: {
		label: "🔥 Fire / Cold Nuker",
		mode: "spell",
		weapon_Style: "staff", base_Weapon: "Quarterstaff", bab: 10, style_Spd_Pct: 0, enh_Spd_Pct: 15, boost_Spd_Pct: 0,
		rapid_Shot: false, rapid_Reload: false, quick_Draw: false, is_Moving: false, ptwf: false,
		base_Dmg: 220, crit_Min: 20, crit_Mult: 2, attacks_Sec: 1.15,
		power: 320, ds_Pct: 0, fort_Bypass: 0, prr_Shred: 0,
		elem: "fire", sec_Elem: "cold", spell_Crit_Pct: 38, spell_Crit_Mult: 2.45, spell_Pen: 28,
		bypasses: ["Magic"],
		hp: 460, ac: 36, prr: 42, mrr: 55, dodge: 12, conceal: 50, incorp: 10, fort: 100,
		save_Fort: 20, save_Ref: 24, save_Will: 32, evasion: "none", death_Ward: true,
		elem_Resist: 30, elem_Absorb: 25, ablative: "stoneskin"
	},
	nuker_light: {
		label: "✨ Light / Alignment Caster",
		mode: "spell",
		weapon_Style: "shield", base_Weapon: "Heavy Mace", bab: 12, style_Spd_Pct: 0, enh_Spd_Pct: 15, boost_Spd_Pct: 0,
		rapid_Shot: false, rapid_Reload: false, quick_Draw: false, is_Moving: false, ptwf: false,
		base_Dmg: 195, crit_Min: 20, crit_Mult: 2, attacks_Sec: 1.25,
		power: 300, ds_Pct: 0, fort_Bypass: 0, prr_Shred: 0,
		elem: "light", sec_Elem: "force", spell_Crit_Pct: 35, spell_Crit_Mult: 2.35, spell_Pen: 30,
		bypasses: ["Magic", "Good"],
		hp: 560, ac: 52, prr: 68, mrr: 65, dodge: 10, conceal: 20, incorp: 10, fort: 125,
		save_Fort: 28, save_Ref: 20, save_Will: 34, evasion: "none", death_Ward: true,
		elem_Resist: 35, elem_Absorb: 20, ablative: "none"
	},
	tank_hc: {
		label: "🛡️ Tank / Hardcore Solo",
		mode: "physical",
		weapon_Style: "shield", base_Weapon: "Bastard Sword", bab: 15, style_Spd_Pct: 0, enh_Spd_Pct: 15, boost_Spd_Pct: 0,
		rapid_Shot: false, rapid_Reload: false, quick_Draw: false, is_Moving: false, ptwf: false,
		base_Dmg: 34, crit_Min: 18, crit_Mult: 3, attacks_Sec: 1.65,
		power: 60, ds_Pct: 30, fort_Bypass: 25, prr_Shred: 10,
		elem: "none", sec_Elem: "light", spell_Crit_Pct: 5, spell_Crit_Mult: 2.0, spell_Pen: 0,
		bypasses: ["Slashing", "Bludgeoning", "Magic", "Good", "Adamantine", "Silver", "Ghost Touch"],
		hp: 950, ac: 95, prr: 125, mrr: 85, dodge: 12, conceal: 20, incorp: 10, fort: 165,
		save_Fort: 38, save_Ref: 30, save_Will: 34, evasion: "none", death_Ward: true,
		elem_Resist: 35, elem_Absorb: 30, ablative: "scales"
	}
};

const COMBAT_CALC_BYPASS_LIST = [
	"Slashing", "Bludgeoning", "Piercing", "Magic", "Adamantine", "Silver", "Cold Iron", "Byeshk",
	"Good", "Evil", "Lawful", "Chaotic", "Ghost Touch"
];

const COMBAT_CALC_ELEMENTS = [
	{ key: "none",     label: "None (Pure Physical)" },
	{ key: "acid",     label: "Acid" },
	{ key: "cold",     label: "Cold" },
	{ key: "electric", label: "Electric" },
	{ key: "fire",     label: "Fire" },
	{ key: "sonic",    label: "Sonic" },
	{ key: "light",    label: "Light" },
	{ key: "force",    label: "Force" },
	{ key: "negative", label: "Negative" },
	{ key: "poison",   label: "Poison" },
	{ key: "good",     label: "Good / Alignment" },
	{ key: "law",      label: "Lawful / Alignment" }
];

let combat_Calc_State = Object.assign({
	preset: "melee_thf",
	selected_Row_ID: "",
	scale_Level: 10,
	active_Subtab: "sim",
	include_Legacy: false
}, JSON.parse(JSON.stringify(COMBAT_CALC_PRESETS.melee_thf)));

function load_Combat_Calc_State_From_Storage()
{
	try
	{
		const raw = localStorage.getItem("ddo_qt_combat_calc_v1");
		if(!raw) { return; }
		const parsed = JSON.parse(raw);
		if(parsed && typeof parsed === "object")
		{
			combat_Calc_State = Object.assign({}, combat_Calc_State, parsed);
			if(!Array.isArray(combat_Calc_State.bypasses)) { combat_Calc_State.bypasses = ["Slashing", "Magic"]; }
		}
	}
	catch(e) {}
}

function save_Combat_Calc_State_To_Storage()
{
	try { localStorage.setItem("ddo_qt_combat_calc_v1", JSON.stringify(combat_Calc_State)); } catch(e) {}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function get_Combat_Calc_State_For_Save()
{
	return JSON.parse(JSON.stringify(combat_Calc_State));
}

function restore_Combat_Calc_State_From_Save(saved)
{
	if(!saved || typeof saved !== "object") { return; }
	combat_Calc_State = Object.assign({}, combat_Calc_State, saved);
	if(!Array.isArray(combat_Calc_State.bypasses)) { combat_Calc_State.bypasses = ["Slashing", "Magic"]; }
}

function apply_Combat_Calc_Preset(preset_Key)
{
	const p = COMBAT_CALC_PRESETS[preset_Key];
	if(!p) { return; }
	const prev_Row = combat_Calc_State.selected_Row_ID;
	const prev_Lvl = combat_Calc_State.scale_Level;
	const prev_Sub = combat_Calc_State.active_Subtab || "sim";
	const prev_Leg = Boolean(combat_Calc_State.include_Legacy);
	combat_Calc_State = Object.assign({ preset: preset_Key, selected_Row_ID: prev_Row, scale_Level: prev_Lvl, active_Subtab: prev_Sub, include_Legacy: prev_Leg }, JSON.parse(JSON.stringify(p)));
	save_Combat_Calc_State_To_Storage();
	render_Combat_Calculator_Tab();
}

function switch_Combat_Calc_Subtab(subtab_Key)
{
	combat_Calc_State.active_Subtab = (subtab_Key === "rotation") ? "rotation" : "sim";
	save_Combat_Calc_State_To_Storage();
	render_Combat_Calculator_Tab();
}

function on_Combat_Calc_Base_Weapon_Changed(weapon_Name)
{
	combat_Calc_State.base_Weapon = String(weapon_Name || "");
	if(typeof DDO_BASE_WEAPON_CATALOG !== "undefined" && Array.isArray(DDO_BASE_WEAPON_CATALOG))
	{
		const w = DDO_BASE_WEAPON_CATALOG.find(x => x.name === weapon_Name);
		if(w)
		{
			combat_Calc_State.weapon_Style = w.style;
			combat_Calc_State.crit_Min = w.crit_Min;
			combat_Calc_State.crit_Mult = w.crit_Mult;
			if(w.dmg_Type && Array.isArray(combat_Calc_State.bypasses) && !combat_Calc_State.bypasses.includes(w.dmg_Type))
			{
				combat_Calc_State.bypasses.push(w.dmg_Type);
			}
		}
	}
	sync_Weapon_APM_Into_Combat_Calc();
}

let _cc_Named_Weapon_Opts_Cache = "";
let _cc_Named_Weapon_Map_Cache = null;
let _cc_Named_Weapon_Cache_Key = "";
let _cc_Legacy_Loading = false;

function _ensure_Named_Weapon_Index()
{
	const inc_Leg = Boolean(combat_Calc_State && combat_Calc_State.include_Legacy);
	const leg_Loaded = (typeof DAT_LEGACY_ITEM_PROFILES !== "undefined" && Boolean(DAT_LEGACY_ITEM_PROFILES));
	const cache_Key = (inc_Leg ? "1" : "0") + "|" + (leg_Loaded ? "1" : "0");
	if(_cc_Named_Weapon_Map_Cache && _cc_Named_Weapon_Cache_Key === cache_Key) { return _cc_Named_Weapon_Map_Cache; }
	const map = new Map();
	const seen_Keys = new Set();
	const labels = [];

	const add_Weapon = (key, name, dp, suffix_Tag) =>
	{
		if(!dp || !dp.w || !dp.w.dice || dp.w.wt === "Shield" || seen_Keys.has(key)) { return; }
		seen_Keys.add(key);
		const ml = Number(dp.ml || 0);
		const ml_Txt = ml > 0 ? (dp.noMl ? "ML 1* " : (dp.mlEst ? ("~ML " + ml + " ") : ("ML " + ml + " "))) : "";
		const lbl = name + " (" + ml_Txt + dp.w.wt + (suffix_Tag ? (" · " + suffix_Tag) : "") + ")";
		const entry = { key: key, name: name, ml: ml > 0 ? ml : 1, w: dp.w, legacy: Boolean(dp.legacy), pool: dp.pool || "" };
		map.set(lbl.toLowerCase(), entry);
		const name_Key = String(name).toLowerCase();
		if(!map.has(name_Key)) { map.set(name_Key, entry); }
		labels.push(lbl);
	};

	if(typeof DAT_ITEM_PROFILES !== "undefined" && DAT_ITEM_PROFILES)
	{
		if(typeof ITEMS_BY_ID !== "undefined" && ITEMS_BY_ID instanceof Map)
		{
			ITEMS_BY_ID.forEach((reg, key) =>
			{
				const dp = DAT_ITEM_PROFILES[key];
				if(!dp) { return; }
				add_Weapon(key, reg.name, dp, "");
			});
		}
		// Expand all active multi-weapon pools (Reliquary, Fallen Age, Duergarcraft, Alchemical)
		const p_Keys = Object.keys(DAT_ITEM_PROFILES);
		for(let i = 0; i < p_Keys.length; i++)
		{
			const pk = p_Keys[i];
			const dp = DAT_ITEM_PROFILES[pk];
			if(!dp || seen_Keys.has(pk)) { continue; }
			const nm = dp.name || pk.replace(/^Item:/, "").replace(/_/g, " ");
			add_Weapon(pk, nm, dp, dp.pool || "");
		}
	}
	if(inc_Leg && leg_Loaded)
	{
		const l_Keys = Object.keys(DAT_LEGACY_ITEM_PROFILES);
		for(let i = 0; i < l_Keys.length; i++)
		{
			const lk = l_Keys[i];
			const dp = DAT_LEGACY_ITEM_PROFILES[lk];
			if(!dp || seen_Keys.has(lk)) { continue; }
			const nm = dp.name || lk.replace(/^Item:/, "").replace(/_/g, " ");
			const tag = dp.pool ? (dp.pool + " · Legacy") : "Legacy";
			add_Weapon(lk, nm, dp, tag);
		}
	}

	labels.sort((a, b) => a.localeCompare(b));
	_cc_Named_Weapon_Opts_Cache = labels.map(lbl => "<option value = \"" + escape_HTML_Attribute(lbl) + "\">").join("");
	_cc_Named_Weapon_Map_Cache = map;
	_cc_Named_Weapon_Cache_Key = cache_Key;
	return map;
}

function toggle_Combat_Calc_Legacy_Weapons(is_On)
{
	combat_Calc_State.include_Legacy = Boolean(is_On);
	save_Combat_Calc_State_To_Storage();
	if(combat_Calc_State.include_Legacy && typeof DAT_LEGACY_ITEM_PROFILES === "undefined" && typeof ensure_Lazy_Script_Group === "function")
	{
		if(!_cc_Legacy_Loading)
		{
			_cc_Legacy_Loading = true;
			ensure_Lazy_Script_Group("legacy_items").then(function()
			{
				_cc_Legacy_Loading = false;
				_cc_Named_Weapon_Map_Cache = null;
				render_Combat_Calculator_Tab();
			}).catch(function(err)
			{
				_cc_Legacy_Loading = false;
				console.warn("Failed to load legacy weapons:", err);
				if(typeof show_Toast_Message === "function") { show_Toast_Message("Could not load Legacy / Bank Weapons data."); }
			});
		}
		return;
	}
	_cc_Named_Weapon_Map_Cache = null;
	render_Combat_Calculator_Tab();
}

function _get_Named_Weapon_Datalist_HTML()
{
	_ensure_Named_Weapon_Index();
	return _cc_Named_Weapon_Opts_Cache || "";
}

function apply_Named_Weapon_To_Combat_Calc(raw_Label)
{
	const map = _ensure_Named_Weapon_Index();
	const entry = map.get(String(raw_Label || "").trim().toLowerCase());
	if(!entry || !entry.w) { return; }
	const w = entry.w;
	// Parse dice e.g. "2d6" -> average base damage scaled by [W]
	const dm = String(w.dice || "1d8").match(/(\d+)d(\d+)(?:\+(\d+))?/i);
	const avg_Die = dm ? (Number(dm[1]) * (Number(dm[2]) + 1) * 0.5 + Number(dm[3] || 0)) : 4.5;
	const w_Mult = Math.max(1, Number(w.wMod || 1));
	combat_Calc_State.base_Weapon = entry.name;
	combat_Calc_State.base_Dmg = Math.max(8, Math.round(avg_Die * w_Mult + entry.ml * 0.9));
	combat_Calc_State.crit_Min = Number(w.cMin || 20);
	combat_Calc_State.crit_Mult = Number(w.cMult || 2);
	const wt_Lo = String(w.wt || "").toLowerCase();
	if(wt_Lo.includes("great crossbow")) { combat_Calc_State.weapon_Style = "gxb"; }
	else if(wt_Lo.includes("repeating")) { combat_Calc_State.weapon_Style = "rxbow"; }
	else if(wt_Lo.includes("crossbow")) { combat_Calc_State.weapon_Style = "lxbow"; }
	else if(wt_Lo.includes("bow")) { combat_Calc_State.weapon_Style = "longbow"; }
	else if(wt_Lo.includes("throwing") || wt_Lo.includes("shuriken") || wt_Lo.includes("dart")) { combat_Calc_State.weapon_Style = "thrown"; }
	else if(wt_Lo.includes("greatsword") || wt_Lo.includes("greataxe") || wt_Lo.includes("falchion") || wt_Lo.includes("maul") || wt_Lo.includes("greatclub")) { combat_Calc_State.weapon_Style = "thf_sword"; }
	else if(wt_Lo.includes("quarterstaff")) { combat_Calc_State.weapon_Style = "thf_staff"; }
	else if(wt_Lo.includes("handwraps")) { combat_Calc_State.weapon_Style = "unarmed"; }
	else { combat_Calc_State.weapon_Style = "swf"; }
	// Apply DR bypasses (Material + DamageFlags) using Title Case matching COMBAT_CALC_BYPASS_LIST
	const bp = new Set(Array.isArray(combat_Calc_State.bypasses) ? combat_Calc_State.bypasses : []);
	const mat_Map = { silver: "Silver", mithral: "Silver", "cold iron": "Cold Iron", adamantine: "Adamantine", byeshk: "Byeshk" };
	const mat_Title = mat_Map[String(w.mat || "").toLowerCase()];
	if(mat_Title) { bp.add(mat_Title); }
	if(Array.isArray(w.flags))
	{
		const fMap = { slash: "Slashing", pierce: "Piercing", bludgeon: "Bludgeoning", magic: "Magic", good: "Good", evil: "Evil", lawful: "Lawful", chaotic: "Chaotic", silver: "Silver", adamantine: "Adamantine", "cold iron": "Cold Iron", byeshk: "Byeshk" };
		for(let i = 0; i < w.flags.length; i++)
		{
			const k = fMap[String(w.flags[i] || "").toLowerCase()];
			if(k) { bp.add(k); }
		}
	}
	combat_Calc_State.bypasses = Array.from(bp);
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message("Applied weapon: " + entry.name + " (" + w_Mult + "[" + w.dice + "] " + w.cMin + "-20/x" + w.cMult + (w.mat ? (" · " + w.mat) : "") + ")", 2800);
	}
	sync_Weapon_APM_Into_Combat_Calc();
}

function on_Combat_Calc_Weapon_Speed_Changed(field, raw_Val, is_Bool = false)
{
	if(is_Bool) { combat_Calc_State[field] = Boolean(raw_Val); }
	else if(field === "weapon_Style") { combat_Calc_State[field] = String(raw_Val || "thf_sword"); }
	else
	{
		const n = Number(raw_Val);
		if(Number.isFinite(n)) { combat_Calc_State[field] = n; }
	}
	sync_Weapon_APM_Into_Combat_Calc();
}

function sync_Weapon_APM_Into_Combat_Calc()
{
	if(typeof calc_Weapon_Style_APM === "function")
	{
		const apm = calc_Weapon_Style_APM({
			style: combat_Calc_State.weapon_Style || "thf_sword",
			bab: combat_Calc_State.bab !== undefined ? combat_Calc_State.bab : 15,
			is_Moving: Boolean(combat_Calc_State.is_Moving),
			style_Spd_Pct: Number(combat_Calc_State.style_Spd_Pct || 0),
			enh_Spd_Pct: Number(combat_Calc_State.enh_Spd_Pct !== undefined ? combat_Calc_State.enh_Spd_Pct : 15),
			boost_Spd_Pct: Number(combat_Calc_State.boost_Spd_Pct || 0),
			rapid_Shot: Boolean(combat_Calc_State.rapid_Shot),
			rapid_Reload: Boolean(combat_Calc_State.rapid_Reload),
			quick_Draw: Boolean(combat_Calc_State.quick_Draw),
			ds_Pct: Number(combat_Calc_State.ds_Pct || 0),
			ptwf: Boolean(combat_Calc_State.ptwf)
		});
		if(apm && apm.hits_Sec > 0) { combat_Calc_State.attacks_Sec = apm.hits_Sec; }
	}
	save_Combat_Calc_State_To_Storage();
	render_Combat_Calculator_Tab();
}

function import_Gear_Planner_Into_Combat_Calc()
{
	if(typeof solve_Optimal_Gear_Loadout !== "function") { return; }
	const res = solve_Optimal_Gear_Loadout();
	if(!res || !res.eval || !res.eval.stat_Totals) { return; }
	const totals = res.eval.stat_Totals;
	const gVal = (k) => (totals.get(k) ? Number(totals.get(k).total || 0) : 0);
	const ml = Number((typeof gear_Planner_State !== "undefined" && gear_Planner_State.max_ML) || 15);
	combat_Calc_State.scale_Level = ml;
	combat_Calc_State.prr = Math.max(combat_Calc_State.prr, Math.round(15 + gVal("prr")));
	combat_Calc_State.mrr = Math.max(combat_Calc_State.mrr, Math.round(10 + gVal("mrr")));
	combat_Calc_State.fort = Math.max(50, gVal("fort") + 25);
	combat_Calc_State.dodge = Math.min(35, Math.max(4, gVal("dodge") + 4));
	if(gVal("ghostly") > 0) { combat_Calc_State.incorp = Math.max(combat_Calc_State.incorp, 10); }
	if(gVal("doublestrike") > 0 || gVal("doubleshot") > 0)
	{
		combat_Calc_State.ds_Pct = Math.max(gVal("doublestrike"), gVal("doubleshot")) + 15;
	}
	if(gVal("armor_pierce") > 0) { combat_Calc_State.fort_Bypass = gVal("armor_pierce") + 15; }
	if(gVal("melee_power") > 0 && combat_Calc_State.mode === "physical") { combat_Calc_State.power = Math.max(combat_Calc_State.power, gVal("melee_power") + ml * 4); }
	if(gVal("ranged_power") > 0 && combat_Calc_State.mode === "physical") { combat_Calc_State.power = Math.max(combat_Calc_State.power, gVal("ranged_power") + ml * 4); }
	if(gVal("spell_power") > 0 && combat_Calc_State.mode !== "physical") { combat_Calc_State.power = Math.max(combat_Calc_State.power, gVal("spell_power") + ml * 8); }
	if(gVal("spell_lore") > 0) { combat_Calc_State.spell_Crit_Pct = Math.min(85, gVal("spell_lore") + 10); }
	if(gVal("spell_pen") > 0) { combat_Calc_State.spell_Pen = Math.max(combat_Calc_State.spell_Pen || 0, gVal("spell_pen") + ml); }
	if(gVal("vitality") > 0 || gVal("con") > 0)
	{
		combat_Calc_State.hp = Math.round(120 + ml * 24 + gVal("vitality") + gVal("con") * ml * 0.5);
	}
	if(typeof ddo_Rotation_State !== "undefined" && ddo_Rotation_State)
	{
		if(gVal("seeker") > 0) { ddo_Rotation_State.seeker = gVal("seeker"); }
		if(gVal("imbue_dice") > 0) { ddo_Rotation_State.imbue_Dice = Math.max(ddo_Rotation_State.imbue_Dice || 0, gVal("imbue_dice")); }
		if(gVal("deception") > 0) { ddo_Rotation_State.sa_Flat = Math.round(gVal("deception") * 1.5); }
		if(gVal("deadly") > 0) { ddo_Rotation_State.flat_Phys_Dmg = Math.max(ddo_Rotation_State.flat_Phys_Dmg || 30, Math.round(18 + ml * 1.4 + gVal("deadly"))); }
		if(gVal("helpless_dmg") > 0) { ddo_Rotation_State.helpless_Bonus_Pct = Math.max(ddo_Rotation_State.helpless_Bonus_Pct || 0, gVal("helpless_dmg")); }
		if(typeof save_Rotation_State_To_Storage === "function") { save_Rotation_State_To_Storage(); }
	}
	if(typeof sync_Gear_Detected_Debuffs === "function" && Array.isArray(res.slot_Items))
	{
		sync_Gear_Detected_Debuffs(res.slot_Items);
	}
	save_Combat_Calc_State_To_Storage();
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message("Imported Gear Planner ML " + ml + " stacked stats & item debuffs into DPS & Defense Calculator!", 2600);
	}
	render_Combat_Calculator_Tab();
}

function toggle_Combat_Calc_Bypass(bypass_Name)
{
	const list = Array.isArray(combat_Calc_State.bypasses) ? combat_Calc_State.bypasses.slice() : [];
	const idx = list.indexOf(bypass_Name);
	if(idx >= 0) { list.splice(idx, 1); }
	else { list.push(bypass_Name); }
	combat_Calc_State.bypasses = list;
	save_Combat_Calc_State_To_Storage();
	render_Combat_Calculator_Tab();
}

function on_Combat_Calc_Field_Changed(field, raw_Val, is_Bool = false)
{
	if(is_Bool) { combat_Calc_State[field] = Boolean(raw_Val); }
	else if(field === "mode" || field === "elem" || field === "sec_Elem" || field === "evasion" || field === "ablative" || field === "selected_Row_ID")
	{
		combat_Calc_State[field] = String(raw_Val || "");
	}
	else
	{
		const n = Number(raw_Val);
		if(Number.isFinite(n)) { combat_Calc_State[field] = n; }
	}
	save_Combat_Calc_State_To_Storage();
	render_Combat_Calculator_Tab();
}

/* ---------- Cached Pre-Parsed Bestiary & Core Offense/Defense Math ---------- */
const _CC_REQ_TYPES = ["adamantine", "silver", "cold iron", "byeshk", "good", "evil", "lawful", "chaotic", "slashing", "bludgeoning", "piercing", "magic"];
const _CC_BYPASS_BIT = { adamantine: 1, silver: 2, "cold iron": 4, byeshk: 8, good: 16, evil: 32, lawful: 64, chaotic: 128, slashing: 256, bludgeoning: 512, piercing: 1024, magic: 2048 };
const _CC_BESTIARY_CACHE = new Map(); // qid -> ParsedEnemy[]
let _cc_Bestiary_Cache_Hydrated = false;

function _get_Parsed_Combat_Bestiary(qid, fallback_HP)
{
	const now_Hydrated = Boolean(typeof window !== "undefined" && window._monster_Bestiary_Details_Hydrated);
	if(now_Hydrated !== _cc_Bestiary_Cache_Hydrated)
	{
		_CC_BESTIARY_CACHE.clear();
		_cc_Bestiary_Cache_Hydrated = now_Hydrated;
	}
	if(_CC_BESTIARY_CACHE.has(qid)) { return _CC_BESTIARY_CACHE.get(qid); }
	const raw_Arr = (typeof DEFAULT_QUEST_BESTIARY_ENEMIES !== "undefined" && Array.isArray(DEFAULT_QUEST_BESTIARY_ENEMIES[qid]))
		? DEFAULT_QUEST_BESTIARY_ENEMIES[qid]
		: null;
	if(!raw_Arr || raw_Arr.length === 0) { return null; }
	const parsed = new Array(raw_Arr.length);
	for(let i = 0; i < raw_Arr.length; i++)
	{
		const e = raw_Arr[i];
		// Support actual monster_Manual.js schema (`e.st` with `hp`, `ft`, `ac`, `ev`) + legacy `e.s` fallback
		const st = (e && (e.st || e.s)) || {};
		const raw_Tags = Array.isArray(e && e.dr) ? e.dr : (Array.isArray(e && e.aff) ? e.aff : []);
		const dr_Reqs = []; // Array<{ mask, isAnd, label }>
		let has_Flat_Phys = false;
		let flat_Phys_Mult = 1.0;
		let has_Magic_DR = false;
		let has_Incorp = false;
		const elem_Status = Object.create(null); // elemKey -> { mult, status }
		for(let j = 0; j < raw_Tags.length; j++)
		{
			const tag = raw_Tags[j];
			// monster_Manual.js stores 4-tuples [label, kind, pct, desc]; also accept plain strings
			const raw_Lbl = Array.isArray(tag) ? String(tag[0] || "") : String(tag || "");
			const tag_Kind = Array.isArray(tag) ? String(tag[1] || "").toLowerCase() : "";
			const pct_Val = (Array.isArray(tag) && Number.isFinite(Number(tag[2])) && Number(tag[2]) > 0) ? Math.min(100, Number(tag[2])) : 0;
			const lo = raw_Lbl.toLowerCase();
			if(tag_Kind === "vuln" || lo.includes("vuln"))
			{
				const vuln_Mult = pct_Val > 0 ? (1.0 + pct_Val / 100.0) : 1.5;
				for(let ei = 0; ei < COMBAT_CALC_ELEMENTS.length; ei++)
				{
					const ek = COMBAT_CALC_ELEMENTS[ei].key;
					if(ek !== "none" && lo.includes(ek)) { elem_Status[ek] = { mult: vuln_Mult, status: "vuln" }; }
				}
				continue;
			}
			if(tag_Kind === "absorb" || tag_Kind === "abs" || lo.includes("absorb") || lo.includes("heal"))
			{
				for(let ei = 0; ei < COMBAT_CALC_ELEMENTS.length; ei++)
				{
					const ek = COMBAT_CALC_ELEMENTS[ei].key;
					if(ek !== "none" && (lo.includes(ek) || lo.includes("energy"))) { elem_Status[ek] = { mult: 0.0, status: "absorb" }; }
				}
				continue;
			}
			if(tag_Kind === "incorp" || lo.includes("incorporeal") || lo.includes("ghost touch") || lo.includes("ethereal"))
			{
				has_Incorp = true;
				continue;
			}
			if(tag_Kind === "imm" || lo.includes("immun"))
			{
				const is_Align = lo.includes("alignment");
				for(let ei = 0; ei < COMBAT_CALC_ELEMENTS.length; ei++)
				{
					const ek = COMBAT_CALC_ELEMENTS[ei].key;
					if(ek !== "none" && (lo.includes(ek) || (is_Align && (ek === "good" || ek === "law" || ek === "evil" || ek === "chaos"))))
					{
						if(!elem_Status[ek]) { elem_Status[ek] = { mult: 0.0, status: "immune" }; }
					}
				}
				continue;
			}
			if(tag_Kind === "spell" || lo.includes("magic -20") || lo.includes("golem") || lo.includes("mantle"))
			{
				has_Magic_DR = true;
				continue;
			}
			let mask = 0;
			for(let ri = 0; ri < _CC_REQ_TYPES.length; ri++)
			{
				const rt = _CC_REQ_TYPES[ri];
				if(lo.includes(rt) || (rt === "bludgeoning" && lo.includes("bludgeon"))) { mask |= _CC_BYPASS_BIT[rt]; }
			}
			if(mask !== 0)
			{
				const dr_Pct = pct_Val > 0 ? pct_Val : 25;
				dr_Reqs.push({ mask: mask, isAnd: lo.includes("+") || lo.includes(" and "), label: raw_Lbl, pct: dr_Pct, mult: Math.max(0.05, 1.0 - dr_Pct / 100.0) });
			}
			else if(tag_Kind === "unbypass" || tag_Kind === "flat" || lo.includes("physical -20") || lo.includes("physical -25") || lo.includes("physical -50") || lo.includes("flat"))
			{
				const drop_P = pct_Val > 0 ? pct_Val : (lo.includes("50") ? 50 : (lo.includes("20") ? 20 : 25));
				has_Flat_Phys = true;
				flat_Phys_Mult = Math.min(flat_Phys_Mult, Math.max(0.05, 1.0 - drop_P / 100.0));
			}
		}
		if(st.vu && typeof st.vu === "object")
		{
			const v_Keys = Object.keys(st.vu);
			for(let vi = 0; vi < v_Keys.length; vi++)
			{
				const ek = String(v_Keys[vi]).toLowerCase();
				const vn = Number(st.vu[v_Keys[vi]] || 0);
				if(vn > 0) { elem_Status[ek] = { mult: 1.0 + vn / 100.0, status: "vuln" }; }
			}
		}
		parsed[i] = {
			g: (e && e.g) || "Enemy",
			k: Math.max(1, Number((e && e.k) || 1)),
			hp: Number(st.hp || 0),
			fort: Math.max(0, Number(st.ft !== undefined ? st.ft : (st.fort || 0))),
			prr: Math.max(0, Number(st.pr !== undefined ? st.pr : (st.prr || 0))),
			mrr: Math.max(0, Number(st.mr !== undefined ? st.mr : (st.mrr || 0))),
			ev: Number(st.ev || 0),
			sr: Math.max(0, Number(st.sr || 0)),
			r5: Number(st.r5 || 0),
			sneak_Immune: Boolean(st.si),
			is_Optional: Boolean(e && e.o),
			dr_Reqs: dr_Reqs,
			has_Flat_Phys: has_Flat_Phys,
			flat_Phys_Mult: flat_Phys_Mult,
			has_Magic_DR: has_Magic_DR,
			has_Incorp: has_Incorp,
			elem_Status: elem_Status
		};
	}
	_CC_BESTIARY_CACHE.set(qid, parsed);
	return parsed;
}

function evaluate_Combat_Profile_Against_Row(row, cfg)
{
	const c = cfg || combat_Calc_State;
	const qid = typeof get_Row_ID === "function" ? get_Row_ID(row) : (row.adventure_Tier + "::" + row.adventure_Name);
	const lvl = Math.max(1, Number(row.level || 1));
	const diff = typeof get_Effective_Difficulty === "function" ? get_Effective_Difficulty(row) : "Elite";
	const is_Reaper = diff === "Reaper";
	const skulls = is_Reaper
		? (typeof get_Preferred_Reaper_Level === "function" ? get_Preferred_Reaper_Level(row) : 1)
		: 0;

	// Empirical + Update 82 Reaper scaling (unified with quest_Combat_Sim.js)
	const is_Raid = Boolean(row && (row.adventure_Type === "Raid" || (Array.isArray(row.quest_Tags) && row.quest_Tags.includes("Raid"))));
	const r_Ch = (is_Reaper && typeof get_Reaper_Scalars_For_Row === "function")
		? get_Reaper_Scalars_For_Row(skulls, is_Raid)
		: null;
	const is_Ranged_Style = c.weapon_Style === "bow" || String(c.weapon_Style || "").startsWith("xbow") || c.weapon_Style === "thrown";
	const reaper_Player_Dmg_Mult = r_Ch
		? Number(c.mode === "spell" ? r_Ch.spellDmg : (is_Ranged_Style ? r_Ch.rangedDmg : r_Ch.meleeDmg))
		: 1.0;
	const reaper_Incoming_Mult = r_Ch
		? Number(r_Ch.monsterDmg)
		: (diff === "Elite" ? 1.0 : (diff === "Hard" ? 0.78 : (diff === "Normal" ? 0.62 : 0.40)));

	const fallback_HP = Math.round(32 + Math.pow(lvl, 2.25) * 3.8);
	const parsed_Bestiary = _get_Parsed_Combat_Bestiary(qid, fallback_HP);
	const dangers = (typeof DEFAULT_QUEST_DANGERS !== "undefined" && Array.isArray(DEFAULT_QUEST_DANGERS[qid]))
		? DEFAULT_QUEST_DANGERS[qid]
		: [];

	let bypass_Mask = 0;
	const bp_Arr = c.bypasses || [];
	for(let i = 0; i < bp_Arr.length; i++)
	{
		const bit = _CC_BYPASS_BIT[String(bp_Arr[i]).toLowerCase()];
		if(bit) { bypass_Mask |= bit; }
	}
	const is_Spell = c.mode === "spell";
	const p_Elem_Key = String(c.elem || "none").toLowerCase();
	const s_Elem_Key = String(c.sec_Elem || "none").toLowerCase();

	// Raw baseline DPS before enemy defenses (using exact >100% 50%-scaling DS formula!)
	const power_Mult = 1.0 + (Math.max(0, Number(c.power || 0)) / 100.0);
	const ds_Mult = is_Spell ? 1.0 : (typeof calc_Effective_DS_Mult === "function" ? calc_Effective_DS_Mult(c.ds_Pct || 0) : (1.0 + (Math.max(0, Number(c.ds_Pct || 0)) / 100.0)));
	const raw_Crit_Prob = is_Spell
		? Math.max(0, Math.min(1, Number(c.spell_Crit_Pct || 0) / 100.0))
		: Math.max(0.05, Math.min(0.85, (21 - Math.max(2, Math.min(20, Number(c.crit_Min || 19)))) / 20.0));
	const crit_Mult = is_Spell ? Math.max(1.5, Number(c.spell_Crit_Mult || 2.0)) : Math.max(2.0, Number(c.crit_Mult || 3.0));
	const base_Hit = Math.max(1, Number(c.base_Dmg || 40)) * power_Mult;
	const attacks_Sec = Math.max(0.2, Number(c.attacks_Sec || 1.5));
	const raw_DPS_Full_Crit = base_Hit * (1.0 + raw_Crit_Prob * (crit_Mult - 1.0)) * ds_Mult * attacks_Sec * reaper_Player_Dmg_Mult;

	const enemy_Rows = [];
	const warnings = [];
	let weighted_DPS_Sum = 0;
	let total_Kill_Weight = 0;
	let total_Est_Combat_Sec = 0;

	const roster = parsed_Bestiary || [{ g: "Average Quest Enemy", k: 20, hp: fallback_HP, fort: 0, prr: 0, mrr: 0, ev: 0, dr_Reqs: [], has_Flat_Phys: false, has_Magic_DR: false, elem_Status: {} }];
	const reaper_HP_Mult = is_Reaper ? (1.0 + skulls * 0.14) : 1.0;
	const prr_Shred = Math.max(0, Number(c.prr_Shred || 0));
	const fort_Bypass = Math.max(0, Number(c.fort_Bypass || 0));
	const db_Live = (typeof compute_Effective_Debuff_Modifiers === "function")
		? compute_Effective_Debuff_Modifiers(is_Raid, { hit_Rate_Sec: attacks_Sec * ds_Mult, fight_Sec: is_Raid ? 60.0 : 8.0 })
		: { prr_Delta: 0, mrr_Delta: 0, fort_Delta: 0, vuln_Mult: 1, elem_Vuln_Mult: 1, phys_Vuln_Mult: 1, light_Vuln_Mult: 1, strips_Immunity: false, elem_Strip_Bonus_Mult: 1 };
	const res_Fn = (typeof calc_Piecewise_Res_Mult === "function") ? calc_Piecewise_Res_Mult : ((r) => r >= 0 ? (100.0 / (100.0 + r)) : (1.0 + Math.abs(r) / 100.0));

	for(let i = 0; i < roster.length; i++)
	{
		const e = roster[i];
		const kills = e.k;
		const hp = Math.max(20, e.hp > 0 ? e.hp : fallback_HP) * reaper_HP_Mult;
		const fort = e.fort;
		const prr = e.prr - prr_Shred + Number(db_Live.prr_Delta || 0);
		const mrr = e.mrr + Number(db_Live.mrr_Delta || 0);

		const eff_Fort = Math.max(0, Math.min(100, fort + Number(db_Live.fort_Delta || 0) - fort_Bypass)) / 100.0;
		const eff_Crit_Prob = is_Spell ? raw_Crit_Prob : (raw_Crit_Prob * (1.0 - eff_Fort));

		let phys_DR_Mult = 1.0;
		let missing_Bypasses = null;
		if(!is_Spell)
		{
			for(let rj = 0; rj < e.dr_Reqs.length; rj++)
			{
				const req = e.dr_Reqs[rj];
				const met = req.isAnd ? ((bypass_Mask & req.mask) === req.mask) : ((bypass_Mask & req.mask) !== 0);
				if(!met)
				{
					phys_DR_Mult *= Number(req.mult || 0.75);
					if(!missing_Bypasses) { missing_Bypasses = []; }
					missing_Bypasses.push(req.label);
				}
			}
			if(e.has_Incorp && !(c.ghost_Touch || bp_Arr.some(b => String(b).toLowerCase().includes("ghost"))))
			{
				phys_DR_Mult *= 0.50;
				if(!missing_Bypasses) { missing_Bypasses = []; }
				missing_Bypasses.push("Incorporeal (-50% · Ghost Touch)");
			}
			if(e.has_Flat_Phys)
			{
				phys_DR_Mult *= Number(e.flat_Phys_Mult || 0.75);
				if(!missing_Bypasses) { missing_Bypasses = []; }
				missing_Bypasses.push("Physical -" + Math.round((1.0 - Number(e.flat_Phys_Mult || 0.75)) * 100) + "%");
			}
		}

		let dmg_Mult = 1.0;
		let note_Tag = "Full Dmg";
		if(is_Spell)
		{
			const mrr_Mult = res_Fn(mrr);
			const p_Elem = (p_Elem_Key !== "none" && e.elem_Status[p_Elem_Key]) ? e.elem_Status[p_Elem_Key] : { mult: 1.0, status: "normal" };
			const s_Elem = (s_Elem_Key !== "none" && e.elem_Status[s_Elem_Key]) ? e.elem_Status[s_Elem_Key] : { mult: 1.0, status: "normal" };
			let el_M = p_Elem.mult;
			const p_Is_Elem = ["fire", "cold", "acid", "electric", "sonic"].includes(p_Elem_Key);
			if(el_M <= 0.01 && p_Is_Elem && db_Live.strips_Immunity)
			{
				el_M = Number(db_Live.elem_Strip_Bonus_Mult || 1.05);
				note_Tag = "Immunity Stripped (" + c.elem + ")";
			}
			else if(el_M <= 0.01 && s_Elem.mult > 0)
			{
				el_M = s_Elem.mult * 0.78;
				note_Tag = "Swapped to " + c.sec_Elem + " (" + p_Elem.status + " primary)";
				if(warnings.length < 4) { warnings.push("⚠ " + e.g + " is " + p_Elem.status + " to " + c.elem + " — fallback to " + c.sec_Elem); }
			}
			else if(el_M <= 0.01)
			{
				el_M = 0.05;
				note_Tag = "BLOCKED (" + p_Elem.status + ")";
				if(warnings.length < 4) { warnings.push("🛑 " + e.g + " blocks both " + c.elem + " and " + c.sec_Elem + "!"); }
			}
			else if(p_Elem.status === "vuln")
			{
				note_Tag = "✦ Vulnerable (+50%+)";
			}
			if(p_Is_Elem) { el_M *= Number(db_Live.elem_Vuln_Mult || 1.0); }
			if(["light", "good", "law"].includes(p_Elem_Key)) { el_M *= Number(db_Live.light_Vuln_Mult || 1.0); }
			if(e.has_Magic_DR) { el_M *= 0.80; note_Tag += " · Magic -20%"; }
			if(e.ev === 2) { el_M *= 0.65; note_Tag += " · Imp. Evasion"; }
			else if(e.ev === 1) { el_M *= 0.82; }
			dmg_Mult = mrr_Mult * el_M * Number(db_Live.vuln_Mult || 1.0);
		}
		else
		{
			const prr_Mult = res_Fn(prr);
			const dr_M = Math.max(0.05, phys_DR_Mult);
			if(dr_M < 0.995 && missing_Bypasses)
			{
				const drop_P = Math.round((1.0 - dr_M) * 100);
				note_Tag = "DR -" + drop_P + "% (" + missing_Bypasses.slice(0, 2).join(", ") + ")";
				if(warnings.length < 4 && kills >= 3) { warnings.push("⚠ " + e.g + " (" + kills + "x): missing " + missing_Bypasses[0] + " (-" + drop_P + "% dmg)"); }
			}
			if(prr < 0) { note_Tag += (note_Tag === "Full Dmg" ? "" : " · ") + "PRR " + Math.round(prr) + " (×" + prr_Mult.toFixed(2) + ")"; }
			if(eff_Fort >= 0.75) { note_Tag += (note_Tag === "Full Dmg" ? "" : " · ") + Math.round(eff_Fort * 100) + "% Fort"; }
			dmg_Mult = prr_Mult * dr_M * Number(db_Live.vuln_Mult || 1.0) * Number(db_Live.phys_Vuln_Mult || 1.0);
		}

		const eff_DPS = Math.max(1, base_Hit * (1.0 + eff_Crit_Prob * (crit_Mult - 1.0)) * ds_Mult * attacks_Sec * reaper_Player_Dmg_Mult * dmg_Mult);
		const ttk_Sec = hp / eff_DPS;
		const full_Row_DPS = Math.max(1, base_Hit * (1.0 + eff_Crit_Prob * (crit_Mult - 1.0)) * ds_Mult * attacks_Sec * reaper_Player_Dmg_Mult * (is_Spell ? res_Fn(mrr) : res_Fn(prr)));
		const dt_Loss_Sec = Math.max(0, ((hp / eff_DPS) - (hp / full_Row_DPS)) * kills * 0.45);
		weighted_DPS_Sum += eff_DPS * kills;
		total_Kill_Weight += kills;
		total_Est_Combat_Sec += Math.min(45, ttk_Sec) * kills * 0.45; // AoE/cleave factor ~0.45

		enemy_Rows.push({
			name: e.g,
			kills: kills,
			hp: Math.round(hp),
			fort: fort,
			eff_DPS: Math.round(eff_DPS),
			ttk_Sec: Number(ttk_Sec.toFixed(2)),
			dt_Sec: Number(dt_Loss_Sec.toFixed(1)),
			note: note_Tag
		});
	}
	const avg_Eff_DPS = total_Kill_Weight > 0 ? Math.round(weighted_DPS_Sum / total_Kill_Weight) : Math.round(raw_DPS_Full_Crit);

	// ---------- Defense & Survivability Model (with exact Reaper Conceal/Incorp/Dodge Bypasses!) ----------
	const hp_Val = Math.max(50, Number(c.hp || 400));
	const prr_Mit = 100.0 / (100.0 + Math.max(0, Number(c.prr || 0)));
	const mrr_Mit = 100.0 / (100.0 + Math.max(0, Number(c.mrr || 0)));
	const dodge_Bypass = (r_Ch && lvl >= 20) ? Number(r_Ch.dodgeBypassLeg || 0) : 0; // Reaper's Eye (+1%/skull in Epic/Legendary)
	const conceal_Bypass = r_Ch ? Number(r_Ch.concealBypass || 0) : 0;
	const incorp_Bypass = r_Ch ? Number(r_Ch.incorpBypass || 0) : 0;
	const dodge_Miss = Math.min(0.95, Math.max(0, Number(c.dodge || 0) - dodge_Bypass) / 100.0);
	const conc_Miss = Math.min(0.50, Math.max(0, Number(c.conceal || 0) - conceal_Bypass) / 100.0);
	const incorp_Miss = Math.min(0.25, Math.max(0, Number(c.incorp || 0) - incorp_Bypass) / 100.0);
	// Estimate enemy To-Hit vs player AC at quest level
	const enemy_Attack = 14 + lvl * 2.4 + (is_Reaper ? skulls * 2.0 : 0);
	const ac_Hit_Chance = Math.max(0.10, Math.min(0.95, (enemy_Attack + 10.5) / Math.max(20, Number(c.ac || 20) * 1.45)));
	const phys_Pass_Chance = Math.max(0.06, ac_Hit_Chance * (1.0 - dodge_Miss) * (1.0 - conc_Miss) * (1.0 - incorp_Miss));

	const phys_EHP = Math.round(hp_Val / (phys_Pass_Chance * prr_Mit));
	const mag_EHP  = Math.round(hp_Val / mrr_Mit);

	// Benchmark DC at quest level (+ Reaper saves/DC bump)
	const bench_DC = Math.round(14 + lvl * 1.45 + (r_Ch ? Math.round(r_Ch.enemySaves * 0.85) : 0));
	const save_Chance = (sv) => Math.max(0.05, Math.min(0.95, (21 - Math.max(1, bench_DC - Number(sv || 0))) / 20.0));
	const p_Fort = save_Chance(c.save_Fort);
	const p_Ref  = save_Chance(c.save_Ref);
	const p_Will = save_Chance(c.save_Will);

	// Incoming threat vs EHP benchmark + Quest Dangers audit
	const expected_Hit = (14 + Math.pow(lvl, 1.55) * 2.2) * reaper_Incoming_Mult;
	const mitigated_Hit = Math.max(1, Math.round(expected_Hit * prr_Mit));
	const hits_To_Die = hp_Val / Math.max(1, mitigated_Hit);
	const def_Tips = [];
	let survival_Score = Math.min(100, Math.round(hits_To_Die * 6.5 + (p_Fort + p_Ref + p_Will) * 10 + (Number(c.fort || 0) >= 100 ? 12 : -8)));

	if(Number(c.fort || 0) < 100) { def_Tips.push("⚠ Fortification < 100% — vulnerable to enemy critical hits!"); }
	if(p_Ref < 0.65 && c.evasion !== "none") { def_Tips.push("⚡ Boost Reflex save (DC ~" + bench_DC + ") to maximize Evasion value."); }
	for(let i = 0; i < dangers.length; i++)
	{
		const dg = dangers[i];
		const k = String(dg.k || "");
		if((k === "dot_neg" || k === "neg_lvl") && !c.death_Ward)
		{
			survival_Score -= 18;
			def_Tips.push("💀 Quest inflicts Negative Levels / Negative Energy — toggle/prepare Death Ward!");
		}
		else if(k.startsWith("dot_"))
		{
			const raw_Tick = Math.round((16 + lvl * 2.6) * reaper_Incoming_Mult);
			const after_Res = Math.max(0, raw_Tick - Number(c.elem_Resist || 0));
			const after_MRR = Math.round(after_Res * mrr_Mit * (1.0 - Math.min(0.75, Number(c.elem_Absorb || 0) / 100.0)));
			if(after_MRR > hp_Val * 0.08)
			{
				survival_Score -= 10;
				def_Tips.push("🔥 Heavy " + k.replace("dot_", "").toUpperCase() + " DoT (~" + after_MRR + " dmg/tick after resist/MRR) — pack Resist Energy & Absorption!");
			}
		}
		else if(k === "cursed_wounds" || k === "curse_wounds")
		{
			def_Tips.push("🩹 Quest inflicts Cursed Wounds — bring Remove Curse potions/wand.");
		}
		else if(k === "antimagic")
		{
			survival_Score -= 12;
			def_Tips.push("👁 Anti-Magic Beholders — rely on passive gear/Feats & Deathblock.");
		}
	}
	survival_Score = Math.max(5, Math.min(100, survival_Score));
	const surv_Label = survival_Score >= 82 ? "Safe" : (survival_Score >= 62 ? "Manageable" : (survival_Score >= 40 ? "Risky" : "Lethal"));
	const surv_Color = survival_Score >= 82 ? "#4ade80" : (survival_Score >= 62 ? "#38bdf8" : (survival_Score >= 40 ? "#fbbf24" : "#f87171"));

	return {
		raw_DPS: Math.round(raw_DPS_Full_Crit),
		avg_Eff_DPS: avg_Eff_DPS,
		dps_Efficiency_Pct: Math.min(200, Math.round((avg_Eff_DPS / Math.max(1, raw_DPS_Full_Crit)) * 100)),
		est_Combat_Min: Number((total_Est_Combat_Sec / 60.0).toFixed(2)),
		enemy_Rows: enemy_Rows.sort((a, b) => b.kills - a.kills).slice(0, 12),
		warnings: warnings,
		phys_EHP: phys_EHP,
		mag_EHP: mag_EHP,
		mitigated_Hit: mitigated_Hit,
		bench_DC: bench_DC,
		saves_Pct: { fort: Math.round(p_Fort * 100), ref: Math.round(p_Ref * 100), will: Math.round(p_Will * 100) },
		survival_Score: survival_Score,
		surv_Label: surv_Label,
		surv_Color: surv_Color,
		def_Tips: def_Tips
	};
}

let _cc_Cached_Quest_Opts_HTML = "";
let _cc_Cached_Quest_Rows_Len = -1;
let _cc_Shell_Mounted_Mode = "";

function render_Combat_Calculator_Tab()
{
	const host = document.getElementById("pl_Panel_combat_calc");
	if(!host) { return; }
	const c = combat_Calc_State;
	if(window._pending_Combat_Sim_Row_ID)
	{
		c.selected_Row_ID = String(window._pending_Combat_Sim_Row_ID);
		window._pending_Combat_Sim_Row_ID = "";
		save_Combat_Calc_State_To_Storage();
	}

	// Build quest selector (default to current level bracket or first visible quest)
	const rows = (typeof table_Body_Array !== "undefined" && Array.isArray(table_Body_Array)) ? table_Body_Array : [];
	let sel_Row = null;
	if(c.selected_Row_ID)
	{
		const s_Idx = (typeof row_ID_To_Index_Map !== "undefined" && row_ID_To_Index_Map) ? row_ID_To_Index_Map.get(c.selected_Row_ID) : undefined;
		sel_Row = (s_Idx !== undefined && rows[s_Idx]) ? rows[s_Idx] : (rows.find(r => get_Row_ID(r) === c.selected_Row_ID) || null);
	}
	if(!sel_Row && rows.length > 0)
	{
		const near = rows.filter(r => r.adventure_Type !== "Adventure Area" && Math.abs(Number(r.level || 1) - Number(c.scale_Level || 10)) <= 2);
		sel_Row = near[0] || rows[0];
		c.selected_Row_ID = get_Row_ID(sel_Row);
	}

	const active_Sub = c.active_Subtab === "rotation" ? "rotation" : "sim";
	const subtab_Bar_Html = "<div class = \"rot_Subtab_Bar\">"
		+ "<button type = \"button\" class = \"rot_Subtab_Btn" + (active_Sub === "sim" ? " is_Active" : "") + "\" onclick = \"switch_Combat_Calc_Subtab('sim')\">📊 Build, Prowess &amp; Casual → R10 Sim</button>"
		+ "<button type = \"button\" class = \"rot_Subtab_Btn" + (active_Sub === "rotation" ? " is_Active" : "") + "\" onclick = \"switch_Combat_Calc_Subtab('rotation')\">🔄 Ability Rotation V2, Weaving &amp; Party Debuffs</button>"
		+ "</div>";

	// Bug #3 fix: skip ALL sim/peer/Casual->R10/DR work when Rotation V2 subtab is active!
	const ev = (active_Sub === "sim" && sel_Row) ? evaluate_Combat_Profile_Against_Row(sel_Row, c) : null;

	// Peer bracket comparison (top 6 fastest vs hardest quests within ±1 level of selected quest!)
	let peer_Html = "";
	if(active_Sub === "sim" && sel_Row)
	{
		const t_Lvl = Number(sel_Row.level || 10);
		const peers = [];
		for(let i = 0; i < rows.length && peers.length < 18; i++)
		{
			const r = rows[i];
			if(r.adventure_Type !== "Adventure Area" && r.adventure_Tier === sel_Row.adventure_Tier && Math.abs(Number(r.level || 0) - t_Lvl) <= 1)
			{
				peers.push({ row: r, ev: evaluate_Combat_Profile_Against_Row(r, c) });
			}
		}
		peers.sort((a, b) => a.ev.dps_Efficiency_Pct - b.ev.dps_Efficiency_Pct);
		if(peers.length > 0)
		{
			peer_Html = "<div class = \"cc_Card\" style = \"margin-top:8px;\"><div class = \"cc_Card_Title\">📊 Build Matchup Across Peer Level " + t_Lvl + " Quests (Lowest DPS Efficiency / Highest Counter Risk First)</div>"
				+ "<table class = \"cdm_Table\"><thead><tr><th>Quest</th><th>Lvl</th><th>Eff. DPS</th><th>DPS Eff%</th><th>Survivability</th><th>Top Hazard / Counter</th></tr></thead><tbody>"
				+ peers.slice(0, 8).map(p =>
				{
					const rid = escape_HTML_Attribute(get_Row_ID(p.row)).replace(/'/g, "\\'");
					const top_W = p.ev.warnings[0] || p.ev.def_Tips[0] || "Clean matchup";
					return "<tr style = \"cursor:pointer;\" onclick = \"on_Combat_Calc_Field_Changed('selected_Row_ID', '" + rid + "')\">"
						+ "<td><strong>" + escape_HTML_Attribute(p.row.adventure_Name) + "</strong></td>"
						+ "<td>L" + p.row.level + "</td>"
						+ "<td>" + p.ev.avg_Eff_DPS.toLocaleString() + "</td>"
						+ "<td><strong style = \"color:" + (p.ev.dps_Efficiency_Pct < 75 ? "#f87171" : (p.ev.dps_Efficiency_Pct > 105 ? "#4ade80" : "#e2e8f0")) + ";\">" + p.ev.dps_Efficiency_Pct + "%</strong></td>"
						+ "<td><strong style = \"color:" + p.ev.surv_Color + ";\">" + p.ev.survival_Score + " (" + p.ev.surv_Label + ")</strong></td>"
						+ "<td class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(top_W) + "</td></tr>";
				}).join("")
				+ "</tbody></table></div>";
		}
	}

	let result_Html = "";
	if(ev && sel_Row)
	{
		// Casual -> R10 Prowess & Optimal Difficulty Comparison Table (unified with quest_Combat_Sim.js)
		let diff_Sim_Html = "";
		if(typeof recommend_Optimal_Difficulty_For_Row === "function" && typeof ddo_Prowess_Profile !== "undefined")
		{
			const q_Int = (typeof DDO_QUEST_INTERIOR_DATA !== "undefined" && DDO_QUEST_INTERIOR_DATA && DDO_QUEST_INTERIOR_DATA[sel_Row.adventure_Name])
				? DDO_QUEST_INTERIOR_DATA[sel_Row.adventure_Name]
				: null;
			const rec = recommend_Optimal_Difficulty_For_Row(sel_Row, q_Int, ddo_Prowess_Profile);
			if(rec && Array.isArray(rec.all_Diffs) && rec.all_Diffs.length > 0)
			{
				const p = ddo_Prowess_Profile;
				const arch_Opts = (typeof DDO_PROWESS_ARCHETYPES !== "undefined")
					? Object.keys(DDO_PROWESS_ARCHETYPES).map(ak =>
						"<option value = \"" + ak + "\"" + (p.archetype === ak ? " selected" : "") + ">" + escape_HTML_Attribute(DDO_PROWESS_ARCHETYPES[ak].label) + "</option>"
					).join("")
					: "";
				const diff_Rows = rec.all_Diffs.map(d =>
				{
					const is_Best = rec.best && d.diff_Key === rec.best.diff_Key;
					return "<tr class = \"" + (is_Best ? "cc_Rec_Row" : "") + "\">"
						+ "<td><strong>" + (is_Best ? "★ " : "") + escape_HTML_Attribute(d.diff_Label) + "</strong>" + (is_Best ? " <span class = \"pl_Sub_Hint\">(Best W/T)</span>" : "") + "</td>"
						+ "<td>" + d.full_Min.toFixed(2) + "m" + (d.clock_Capped ? " ⏱" : "") + "</td>"
						+ "<td>" + d.combat_Sec + "s" + (d.recovery_Sec > 10 ? (" <span class = \"pl_Sub_Hint\">(+" + d.recovery_Sec + "s rec)</span>") : "") + "</td>"
						+ "<td><strong style = \"color:" + d.risk_Color + ";\">" + escape_HTML_Attribute(d.risk_Label) + "</strong> <span class = \"pl_Sub_Hint\">(" + d.wipe_Risk_Pct + "%)</span></td>"
						+ "<td>" + d.est_XP.toLocaleString() + (d.est_RXP > 0 ? (" <span class = \"pl_Sub_Hint\">+" + d.est_RXP.toLocaleString() + " RXP</span>") : "") + "</td>"
						+ "<td>" + d.est_Weight.toFixed(2) + "</td>"
						+ "<td><strong>" + d.wt.toFixed(2) + "</strong></td></tr>";
				}).join("");

				diff_Sim_Html = "<div class = \"cc_Card cc_Prowess_Card\">"
					+ "<div class = \"cc_Card_Title\" style = \"display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;\">"
					+   "<span>⚡ Prowess &amp; Casual → R10 Difficulty Recommender — " + escape_HTML_Attribute(sel_Row.adventure_Name) + (rec.best ? (" · <strong style = \"color:#38bdf8;\">★ Recommended: " + escape_HTML_Attribute(rec.best.diff_Label) + " (" + rec.best.full_Min.toFixed(2) + "m · " + rec.best.wt.toFixed(2) + " W/T)</strong>") : "") + "</span>"
					+   "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"derive_Prowess_From_Combat_Calc()\" title = \"Convert your Offense &amp; Defense stats below into at-level Offense % and Defense % prowess ratings\">⬇ Derive % from Build Stats</button>"
					+ "</div>"
					+ "<div class = \"option_Row\" style = \"gap:8px; flex-wrap:wrap; margin:6px 0;\">"
					+   "<label title = \"100% = solid at-level build; 50% = fresh/undergeared; 200%+ = endgame/TR meta\">Offense %: <input type = \"number\" class = \"filter_Number_Input\" style = \"width:58px;\" min = \"25\" max = \"400\" step = \"10\" value = \"" + p.offense_Pct + "\" onchange = \"on_Prowess_Field_Changed('offense_Pct', this.value)\"></label>"
					+   "<label title = \"100% = comfortable solo Elite/R1; 180%+ = comfortable high-skull Reaper sustain\">Defense %: <input type = \"number\" class = \"filter_Number_Input\" style = \"width:58px;\" min = \"25\" max = \"400\" step = \"10\" value = \"" + p.defense_Pct + "\" onchange = \"on_Prowess_Field_Changed('defense_Pct', this.value)\"></label>"
					+   "<label>Archetype: <select onchange = \"on_Prowess_Field_Changed('archetype', this.value)\">" + arch_Opts + "</select></label>"
					+   "<label title = \"1 = Solo (full Reaper self-heal penalty &amp; solo dungeon scaling); 2–6 = Group (heal-others synergy)\">Party: <input type = \"number\" class = \"filter_Number_Input\" style = \"width:44px;\" min = \"1\" max = \"6\" value = \"" + p.party_Size + "\" onchange = \"on_Prowess_Field_Changed('party_Size', this.value)\"></label>"
					+   "<label title = \"Reaper Points spent (grants HP, Power &amp; DC bonuses inside Reaper instances)\">RP: <input type = \"number\" class = \"filter_Number_Input\" style = \"width:52px;\" min = \"0\" max = \"156\" step = \"5\" value = \"" + p.reaper_Points + "\" onchange = \"on_Prowess_Field_Changed('reaper_Points', this.value)\"></label>"
					+   "<label title = \"Highest Reaper skull to consider (0 = Elite Max)\">Max Skulls: <input type = \"number\" class = \"filter_Number_Input\" style = \"width:46px;\" min = \"0\" max = \"10\" value = \"" + p.max_Skulls + "\" onchange = \"on_Prowess_Field_Changed('max_Skulls', this.value)\"></label>"
					+   "<label>Pace: <select onchange = \"on_Prowess_Field_Changed('playstyle', this.value)\">"
					+     "<option value = \"zerg\"" + (p.playstyle === "zerg" ? " selected" : "") + ">Zerg (Skip Trash)</option>"
					+     "<option value = \"balanced\"" + (p.playstyle === "balanced" ? " selected" : "") + ">Balanced</option>"
					+     "<option value = \"clear\"" + (p.playstyle === "clear" ? " selected" : "") + ">Full Clear</option>"
					+   "</select></label>"
					+   "<label title = \"Best-fit Update 82 unified curve (~13% R10 dungeon / ~18% raid) vs. Pre-U82 empirical curve. Enemy Reaper save bonuses (+1..+15) are modeled as approximate estimates.\">Reaper Curve: <select onchange = \"on_Prowess_Field_Changed('reaper_Curve', this.value)\">"
					+     "<option value = \"u82\"" + ((p.reaper_Curve || "u82") === "u82" ? " selected" : "") + ">Update 82 Unified (~13% R10)</option>"
					+     "<option value = \"classic\"" + (p.reaper_Curve === "classic" ? " selected" : "") + ">Classic Pre-U82 (R7–R10 Spell)</option>"
					+   "</select></label>"
					+   "<label title = \"Minimum net seconds saved required before recommending a gear or snapshot swap\">Min Swap Δt (s): <input type = \"number\" id = \"cc_Min_Swap_Sec_Input\" class = \"filter_Number_Input\" style = \"width:48px;\" min = \"0\" max = \"120\" step = \"1\" value = \"" + Number(p.min_Swap_Net_Sec !== undefined ? p.min_Swap_Net_Sec : 5) + "\" onchange = \"on_Min_Swap_Net_Sec_Changed(this.value)\"></label>"
					+ "</div>"
					+ "<table class = \"cdm_Table\"><thead><tr><th>Difficulty</th><th>Est. Total Time</th><th>Est. Combat</th><th>Survival / Wipe Risk</th><th>Est. XP / RXP</th><th>Est. Weight</th><th>W/T</th></tr></thead><tbody>" + diff_Rows + "</tbody></table>"
					+ "</div>";
			}
		}

		const dt_Info = (typeof compute_Quest_DR_Immunity_Delta_T === "function")
			? compute_Quest_DR_Immunity_Delta_T(sel_Row, (typeof DDO_QUEST_INTERIOR_DATA !== "undefined" && DDO_QUEST_INTERIOR_DATA) ? DDO_QUEST_INTERIOR_DATA[sel_Row.adventure_Name] : null, c)
			: null;
		const dt_By_Name = new Map();
		if(dt_Info && Array.isArray(dt_Info.per_Enemy))
		{
			for(let di = 0; di < dt_Info.per_Enemy.length; di++) { dt_By_Name.set(dt_Info.per_Enemy[di].name, dt_Info.per_Enemy[di]); }
		}
		const tiered_Alerts = [];
		if(dt_Info)
		{
			if(dt_Info.has_Immunity_Wall)
			{
				tiered_Alerts.push({ cls: "is_Wall", text: "🛑 IMMUNITY WALL — " + dt_Info.wall_Reason });
			}
			else if(dt_Info.total_Delta_T_Sec >= 60)
			{
				tiered_Alerts.push({ cls: "is_Warn_Red", text: "🔴 DR / Immunity Penalty: +" + dt_Info.total_Delta_T_Sec + "s estimated time lost (Bypassable: +" + dt_Info.bypassable_Delta_T_Sec + "s · Hard: +" + dt_Info.hard_Delta_T_Sec + "s)" });
			}
			else if(dt_Info.total_Delta_T_Sec >= 20)
			{
				tiered_Alerts.push({ cls: "is_Warn_Yellow", text: "🟡 DR / Immunity Penalty: +" + dt_Info.total_Delta_T_Sec + "s estimated time lost (Bypassable: +" + dt_Info.bypassable_Delta_T_Sec + "s · Hard: +" + dt_Info.hard_Delta_T_Sec + "s)" });
			}
		}
		ev.warnings.concat(ev.def_Tips).forEach(w => { tiered_Alerts.push({ cls: "", text: w }); });

		const e_Rows = ev.enemy_Rows.map(er =>
		{
			const dtr = dt_By_Name.get(er.name);
			const dt_Val = dtr ? Number(dtr.dt_Sec || 0) : Number(er.dt_Sec || 0);
			const dt_Badge = dtr && dtr.is_Wall
				? ("<strong style = \"color:#f87171;\">🛑 +" + Math.round(dt_Val) + "s</strong>")
				: (dt_Val >= 15
					? ("<strong style = \"color:#f87171;\">+" + dt_Val.toFixed(1) + "s</strong>")
					: (dt_Val >= 4
						? ("<span style = \"color:#fbbf24;\">+" + dt_Val.toFixed(1) + "s</span>")
						: ("<span class = \"cdm_Muted_Cell\">+" + dt_Val.toFixed(1) + "s</span>")));
			return "<tr><td><strong>" + escape_HTML_Attribute(er.name) + "</strong></td><td>~" + er.kills + "</td><td>" + er.hp.toLocaleString() + "</td><td>" + er.fort + "%</td><td><strong>" + er.eff_DPS.toLocaleString() + "</strong></td><td>" + er.ttk_Sec + "s</td><td>" + dt_Badge + "</td><td class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(er.note) + "</td></tr>";
		}).join("");
		result_Html = diff_Sim_Html
			+ "<div class = \"cc_Summary_Grid\">"
			+ "<div class = \"cc_Stat_Box\"><div class = \"cc_Stat_Lbl\">Effective Quest DPS</div><div class = \"cc_Stat_Val\" style = \"color:#38bdf8;\">" + ev.avg_Eff_DPS.toLocaleString() + "</div><div class = \"pl_Sub_Hint\">" + ev.dps_Efficiency_Pct + "% of " + ev.raw_DPS.toLocaleString() + " raw · Est. Combat ~" + ev.est_Combat_Min + "m</div></div>"
			+ "<div class = \"cc_Stat_Box\"><div class = \"cc_Stat_Lbl\">Physical / Magical EHP</div><div class = \"cc_Stat_Val\" style = \"color:#4ade80;\">" + ev.phys_EHP.toLocaleString() + " / " + ev.mag_EHP.toLocaleString() + "</div><div class = \"pl_Sub_Hint\">Avg mitigated hit: ~" + ev.mitigated_Hit + " dmg</div></div>"
			+ "<div class = \"cc_Stat_Box\"><div class = \"cc_Stat_Lbl\">Quest Saves vs. DC ~" + ev.bench_DC + "</div><div class = \"cc_Stat_Val\" style = \"font-size:14px;\"><span style = \"color:#f87171;\">F " + ev.saves_Pct.fort + "%</span> · <span style = \"color:#4ade80;\">R " + ev.saves_Pct.ref + "%</span> · <span style = \"color:#60a5fa;\">W " + ev.saves_Pct.will + "%</span></div><div class = \"pl_Sub_Hint\">Estimated save pass chance</div></div>"
			+ "<div class = \"cc_Stat_Box\"><div class = \"cc_Stat_Lbl\">Survivability Rating</div><div class = \"cc_Stat_Val\" style = \"color:" + ev.surv_Color + ";\">" + ev.survival_Score + " / 100 (" + ev.surv_Label + ")</div><div class = \"pl_Sub_Hint\">Evaluated vs. monsters &amp; Quest Dangers</div></div>"
			+ "</div>"
			+ (tiered_Alerts.length > 0
				? ("<div class = \"cc_Alerts_Strip\">" + tiered_Alerts.map(a => "<div class = \"cc_Alert_Line" + (a.cls ? (" " + a.cls) : "") + "\">" + escape_HTML_Attribute(a.text) + "</div>").join("") + "</div>")
				: "")
			+ "<div class = \"cc_Card\"><div class = \"cc_Card_Title\">🎯 Per-Monster Effective DPS, TTK &amp; Δt Lost in " + escape_HTML_Attribute(sel_Row.adventure_Name) + " (Quest Monster Profiles)</div>"
			+ "<table class = \"cdm_Table\"><thead><tr><th>Enemy Type</th><th>Est. Count</th><th>HP</th><th>Fort</th><th>Eff. DPS</th><th>TTK</th><th>Δt Lost</th><th>Interaction / Counter</th></tr></thead><tbody>" + e_Rows + "</tbody></table></div>"
			+ peer_Html;
	}

	// Build Weapon Attack Speed (APM) Auto-Calculator bar + .dat Named Weapon lookup for physical mode
	let weapon_Speed_Bar_Html = "";
	if(active_Sub === "sim" && c.mode === "physical" && c.include_Legacy && typeof DAT_LEGACY_ITEM_PROFILES === "undefined" && !_cc_Legacy_Loading && typeof ensure_Lazy_Script_Group === "function")
	{
		_cc_Legacy_Loading = true;
		ensure_Lazy_Script_Group("legacy_items").then(function()
		{
			_cc_Legacy_Loading = false;
			_cc_Named_Weapon_Map_Cache = null;
			render_Combat_Calculator_Tab();
		}).catch(function() { _cc_Legacy_Loading = false; });
	}
	if(active_Sub === "sim" && c.mode === "physical" && typeof DDO_WEAPON_ATTACK_PROFILES !== "undefined")
	{
		const style_Opts = Object.keys(DDO_WEAPON_ATTACK_PROFILES)
			.filter(k => k !== "eldritch_blast")
			.map(k => "<option value = \"" + k + "\"" + ((c.weapon_Style || "thf_sword") === k ? " selected" : "") + ">" + escape_HTML_Attribute(DDO_WEAPON_ATTACK_PROFILES[k].label) + "</option>")
			.join("");
		const wep_Opts = (typeof DDO_BASE_WEAPON_CATALOG !== "undefined")
			? DDO_BASE_WEAPON_CATALOG.map(w => "<option value = \"" + escape_HTML_Attribute(w.name) + "\"" + (c.base_Weapon === w.name ? " selected" : "") + ">" + escape_HTML_Attribute(w.name + " (" + w.dice + " " + w.crit_Min + "-20/x" + w.crit_Mult + ")") + "</option>").join("")
			: "";
		const cur_Style_Obj = DDO_WEAPON_ATTACK_PROFILES[c.weapon_Style || "thf_sword"] || {};
		const is_Ranged_W = cur_Style_Obj.mode === "ranged";
		const is_TWF_W = Number(cur_Style_Obj.offhand_Base || 0) > 0;
		const apm_Live = (typeof calc_Weapon_Style_APM === "function")
			? calc_Weapon_Style_APM({
				style: c.weapon_Style || "thf_sword",
				bab: c.bab !== undefined ? c.bab : 15,
				is_Moving: Boolean(c.is_Moving),
				style_Spd_Pct: Number(c.style_Spd_Pct || 0),
				enh_Spd_Pct: Number(c.enh_Spd_Pct !== undefined ? c.enh_Spd_Pct : 15),
				boost_Spd_Pct: Number(c.boost_Spd_Pct || 0),
				rapid_Shot: Boolean(c.rapid_Shot),
				rapid_Reload: Boolean(c.rapid_Reload),
				quick_Draw: Boolean(c.quick_Draw),
				ds_Pct: Number(c.ds_Pct || 0),
				ptwf: Boolean(c.ptwf)
			})
			: null;
		const apm_Badge = apm_Live
			? ("<span class = \"rot_APM_Badge\">Stand: <strong>" + apm_Live.stand_APM + "</strong> APM · Move: <strong>" + apm_Live.move_APM + "</strong> APM → <strong>" + apm_Live.hits_Sec + " hits/s</strong></span>")
			: "";

		weapon_Speed_Bar_Html = "<div class = \"rot_Weapon_Speed_Bar\">"
			+ "<div class = \"option_Row\" style = \"gap:6px; flex-wrap:wrap;\">"
			+   "<label>Style: <select onchange = \"on_Combat_Calc_Weapon_Speed_Changed('weapon_Style', this.value)\">" + style_Opts + "</select></label>"
			+   "<label>Base Weapon: <select style = \"max-width:190px;\" onchange = \"on_Combat_Calc_Base_Weapon_Changed(this.value)\">" + wep_Opts + "</select></label>"
			+   "<label>BAB: <input type = \"number\" class = \"filter_Number_Input\" style = \"width:44px;\" min = \"0\" max = \"40\" value = \"" + (c.bab !== undefined ? c.bab : 15) + "\" onchange = \"on_Combat_Calc_Weapon_Speed_Changed('bab', this.value)\"></label>"
			+   "<label>Enh%: <select onchange = \"on_Combat_Calc_Weapon_Speed_Changed('enh_Spd_Pct', this.value)\"><option value = \"0\"" + (Number(c.enh_Spd_Pct) === 0 ? " selected" : "") + ">0%</option><option value = \"10\"" + (Number(c.enh_Spd_Pct) === 10 ? " selected" : "") + ">10%</option><option value = \"15\"" + (Number(c.enh_Spd_Pct !== undefined ? c.enh_Spd_Pct : 15) === 15 ? " selected" : "") + ">15% (Haste)</option><option value = \"20\"" + (Number(c.enh_Spd_Pct) === 20 ? " selected" : "") + ">20%</option></select></label>"
			+   (!is_Ranged_W ? ("<label>Style%: <select onchange = \"on_Combat_Calc_Weapon_Speed_Changed('style_Spd_Pct', this.value)\"><option value = \"0\"" + (Number(c.style_Spd_Pct || 0) === 0 ? " selected" : "") + ">0%</option><option value = \"10\"" + (Number(c.style_Spd_Pct) === 10 ? " selected" : "") + ">+10% (SWF/Wolf)</option><option value = \"20\"" + (Number(c.style_Spd_Pct) === 20 ? " selected" : "") + ">+20% (ISWF/WWolf)</option><option value = \"30\"" + (Number(c.style_Spd_Pct) === 30 ? " selected" : "") + ">+30% (GSWF)</option></select></label>") : "")
			+   "<label>Boost%: <select onchange = \"on_Combat_Calc_Weapon_Speed_Changed('boost_Spd_Pct', this.value)\"><option value = \"0\"" + (Number(c.boost_Spd_Pct || 0) === 0 ? " selected" : "") + ">0%</option><option value = \"15\"" + (Number(c.boost_Spd_Pct) === 15 ? " selected" : "") + ">+15%</option><option value = \"30\"" + (Number(c.boost_Spd_Pct) === 30 ? " selected" : "") + ">+30% (Haste Boost)</option></select></label>"
			+   "<label class = \"inline_Check_Label\"><input type = \"checkbox\"" + (c.is_Moving ? " checked" : "") + " onchange = \"on_Combat_Calc_Weapon_Speed_Changed('is_Moving', this.checked, true)\"> Moving</label>"
			+   (is_Ranged_W ? ("<label class = \"inline_Check_Label\"><input type = \"checkbox\"" + (c.rapid_Shot ? " checked" : "") + " onchange = \"on_Combat_Calc_Weapon_Speed_Changed('rapid_Shot', this.checked, true)\"> Rapid Shot</label><label class = \"inline_Check_Label\"><input type = \"checkbox\"" + (c.rapid_Reload ? " checked" : "") + " onchange = \"on_Combat_Calc_Weapon_Speed_Changed('rapid_Reload', this.checked, true)\"> Rapid Reload</label>") : "")
			+   (is_TWF_W ? ("<label class = \"inline_Check_Label\"><input type = \"checkbox\"" + (c.ptwf ? " checked" : "") + " onchange = \"on_Combat_Calc_Weapon_Speed_Changed('ptwf', this.checked, true)\"> PTWF (65% OH DS)</label>") : "")
			+   "<label title = \"Pick any verified named weapon to apply its exact dice, [W], crit profile &amp; DR bypasses\">Named Weapon: <input list = \"cc_Named_Weapons_List\" style = \"width:165px;\" placeholder = \"Search named weapon…\" onchange = \"apply_Named_Weapon_To_Combat_Calc(this.value)\"></label>"
			+   "<datalist id = \"cc_Named_Weapons_List\">" + _get_Named_Weapon_Datalist_HTML() + "</datalist>"
			+   "<label class = \"inline_Check_Label\" title = \"Include retired &amp; classic bank weapons (e.g., pre-revamp TOEE, classic raid weapons)\"><input type = \"checkbox\" id = \"cc_Include_Legacy_Cb\"" + (c.include_Legacy ? " checked" : "") + " onchange = \"toggle_Combat_Calc_Legacy_Weapons(this.checked)\"> Legacy / Bank Weapons</label>"
			+   apm_Badge
			+ "</div></div>";
	}

	const final_Result_Html = subtab_Bar_Html + (active_Sub === "rotation"
		? (typeof render_Rotation_Optimizer_Panel === "function" ? render_Rotation_Optimizer_Panel(sel_Row) : "<div class = \"cc_Card\">Loading Rotation Optimizer…</div>")
		: (weapon_Speed_Bar_Html + result_Html));

	// Keep the 900-option quest <select> & inputs mounted once per combat style to avoid rebuilding ~900 DOM options on every tweak!
	let res_Host = document.getElementById("cc_Results_Host");
	if(!res_Host || _cc_Shell_Mounted_Mode !== c.mode || _cc_Cached_Quest_Rows_Len !== rows.length)
	{
		if(_cc_Cached_Quest_Rows_Len !== rows.length)
		{
			_cc_Cached_Quest_Rows_Len = rows.length;
			_cc_Cached_Quest_Opts_HTML = rows
				.filter(r => r.adventure_Type !== "Adventure Area")
				.slice()
				.sort((a, b) => Number(a.level || 0) - Number(b.level || 0) || String(a.adventure_Name).localeCompare(String(b.adventure_Name)))
				.map(r =>
				{
					const rid = get_Row_ID(r);
					return "<option value = \"" + escape_HTML_Attribute(rid) + "\">L" + r.level + " [" + r.adventure_Tier[0] + "] " + escape_HTML_Attribute(r.adventure_Name) + "</option>";
				}).join("");
		}
		const preset_Btns = Object.keys(COMBAT_CALC_PRESETS).map(k =>
			"<button type = \"button\" data-cc-preset = \"" + k + "\" class = \"inline_Small_Button" + (c.preset === k ? " primary_Action_Btn" : "") + "\" onclick = \"apply_Combat_Calc_Preset('" + k + "')\">" + escape_HTML_Attribute(COMBAT_CALC_PRESETS[k].label) + "</button>"
		).join("");
		const elem_Opts = (cur_Val) => COMBAT_CALC_ELEMENTS.map(e =>
			"<option value = \"" + e.key + "\"" + (cur_Val === e.key ? " selected" : "") + ">" + escape_HTML_Attribute(e.label) + "</option>"
		).join("");
		const bypass_Pills = COMBAT_CALC_BYPASS_LIST.map(bp =>
		{
			const on = (c.bypasses || []).includes(bp);
			return "<button type = \"button\" data-cc-bp = \"" + bp + "\" class = \"gp_Stat_Pill" + (on ? " is_On" : "") + "\" onclick = \"toggle_Combat_Calc_Bypass('" + bp + "')\">" + bp + "</button>";
		}).join("");

		host.innerHTML = "<div class = \"gp_Controls_Card\">"
			+ "<div class = \"option_Row\" style = \"gap:6px; flex-wrap:wrap; margin-bottom:8px;\">"
			+ "<span class = \"option_Label_Short\">Presets:</span>" + preset_Btns
			+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" style = \"margin-left:auto;\" onclick = \"lazy_Auto_Build_Rotation_From_All_Planners({ switch_Tab: false })\" title = \"Automatically pull class split, BAB, feats &amp; Destiny from Level Planner + 12-slot stats &amp; item debuffs from Gear Planner + live quest roster\">⚡ Auto-Build (Level + Gear)</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"import_Gear_Planner_Into_Combat_Calc()\" title = \"Pull PRR, MRR, Fortification, Dodge, HP, Doublestrike, Spell Power &amp; Lore straight from your active Gear Planner loadout\">⬇ Import Gear Stats</button>"
			+ "</div>"
			+ "<div class = \"option_Row\" style = \"gap:8px; flex-wrap:wrap; margin-bottom:8px;\">"
			+ "<label>Target Quest: <select id = \"cc_Quest_Select\" style = \"max-width:300px;\" onchange = \"on_Combat_Calc_Field_Changed('selected_Row_ID', this.value)\">" + _cc_Cached_Quest_Opts_HTML + "</select></label>"
			+ "<label>Combat Style: <select id = \"cc_Mode_Select\" onchange = \"on_Combat_Calc_Field_Changed('mode', this.value)\"><option value = \"physical\"" + (c.mode === "physical" ? " selected" : "") + ">Physical (Melee / Ranged)</option><option value = \"spell\"" + (c.mode === "spell" ? " selected" : "") + ">Spell Caster (Nuker / DC)</option></select></label>"
			+ "<label>Primary Element: <select id = \"cc_Elem_Select\" onchange = \"on_Combat_Calc_Field_Changed('elem', this.value)\">" + elem_Opts(c.elem) + "</select></label>"
			+ "<label>Backup Element: <select id = \"cc_Sec_Elem_Select\" onchange = \"on_Combat_Calc_Field_Changed('sec_Elem', this.value)\">" + elem_Opts(c.sec_Elem) + "</select></label>"
			+ "</div>"
			+ "<div class = \"cc_Two_Col\">"
			+   "<div class = \"cc_Input_Box\"><strong>⚔ Offense Profile</strong><div class = \"cc_Grid_Inputs\">"
			+     "<label>Base Dmg:<input data-cc-field = \"base_Dmg\" type = \"number\" value = \"" + c.base_Dmg + "\" onchange = \"on_Combat_Calc_Field_Changed('base_Dmg', this.value)\"></label>"
			+     "<label>MP/RP/SP:<input data-cc-field = \"power\" type = \"number\" value = \"" + c.power + "\" onchange = \"on_Combat_Calc_Field_Changed('power', this.value)\"></label>"
			+     "<label>Hits/sec:<input data-cc-field = \"attacks_Sec\" type = \"number\" step = \"0.1\" value = \"" + c.attacks_Sec + "\" onchange = \"on_Combat_Calc_Field_Changed('attacks_Sec', this.value)\"></label>"
			+     (c.mode === "spell"
				? ("<label>Spell Crit %:<input data-cc-field = \"spell_Crit_Pct\" type = \"number\" value = \"" + c.spell_Crit_Pct + "\" onchange = \"on_Combat_Calc_Field_Changed('spell_Crit_Pct', this.value)\"></label>"
				   + "<label>Crit Mult:<input data-cc-field = \"spell_Crit_Mult\" type = \"number\" step = \"0.1\" value = \"" + c.spell_Crit_Mult + "\" onchange = \"on_Combat_Calc_Field_Changed('spell_Crit_Mult', this.value)\"></label>"
				   + "<label>Spell Pen:<input data-cc-field = \"spell_Pen\" type = \"number\" value = \"" + c.spell_Pen + "\" onchange = \"on_Combat_Calc_Field_Changed('spell_Pen', this.value)\"></label>")
				: ("<label>Crit Threat:<input data-cc-field = \"crit_Min\" type = \"number\" min = \"12\" max = \"20\" value = \"" + c.crit_Min + "\" onchange = \"on_Combat_Calc_Field_Changed('crit_Min', this.value)\"></label>"
				   + "<label>Crit Mult:<input data-cc-field = \"crit_Mult\" type = \"number\" min = \"2\" max = \"6\" value = \"" + c.crit_Mult + "\" onchange = \"on_Combat_Calc_Field_Changed('crit_Mult', this.value)\"></label>"
				   + "<label>DS / DShot %:<input data-cc-field = \"ds_Pct\" type = \"number\" value = \"" + c.ds_Pct + "\" onchange = \"on_Combat_Calc_Field_Changed('ds_Pct', this.value)\"></label>"
				   + "<label>Fort Bypass %:<input data-cc-field = \"fort_Bypass\" type = \"number\" value = \"" + c.fort_Bypass + "\" onchange = \"on_Combat_Calc_Field_Changed('fort_Bypass', this.value)\"></label>"))
			+   "</div><div style = \"margin-top:6px;\"><span class = \"pl_Sub_Hint\">DR Bypasses: </span>" + bypass_Pills + "</div></div>"
			+   "<div class = \"cc_Input_Box\"><strong>🛡️ Defense &amp; Saves Profile</strong><div class = \"cc_Grid_Inputs\">"
			+     "<label>Max HP:<input data-cc-field = \"hp\" type = \"number\" value = \"" + c.hp + "\" onchange = \"on_Combat_Calc_Field_Changed('hp', this.value)\"></label>"
			+     "<label>AC:<input data-cc-field = \"ac\" type = \"number\" value = \"" + c.ac + "\" onchange = \"on_Combat_Calc_Field_Changed('ac', this.value)\"></label>"
			+     "<label>PRR:<input data-cc-field = \"prr\" type = \"number\" value = \"" + c.prr + "\" onchange = \"on_Combat_Calc_Field_Changed('prr', this.value)\"></label>"
			+     "<label>MRR:<input data-cc-field = \"mrr\" type = \"number\" value = \"" + c.mrr + "\" onchange = \"on_Combat_Calc_Field_Changed('mrr', this.value)\"></label>"
			+     "<label>Dodge %:<input data-cc-field = \"dodge\" type = \"number\" value = \"" + c.dodge + "\" onchange = \"on_Combat_Calc_Field_Changed('dodge', this.value)\"></label>"
			+     "<label>Fort %:<input data-cc-field = \"fort\" type = \"number\" value = \"" + c.fort + "\" onchange = \"on_Combat_Calc_Field_Changed('fort', this.value)\"></label>"
			+     "<label>Fort Save:<input data-cc-field = \"save_Fort\" type = \"number\" value = \"" + c.save_Fort + "\" onchange = \"on_Combat_Calc_Field_Changed('save_Fort', this.value)\"></label>"
			+     "<label>Ref Save:<input data-cc-field = \"save_Ref\" type = \"number\" value = \"" + c.save_Ref + "\" onchange = \"on_Combat_Calc_Field_Changed('save_Ref', this.value)\"></label>"
			+     "<label>Will Save:<input data-cc-field = \"save_Will\" type = \"number\" value = \"" + c.save_Will + "\" onchange = \"on_Combat_Calc_Field_Changed('save_Will', this.value)\"></label>"
			+     "<label>Elem Res:<input data-cc-field = \"elem_Resist\" type = \"number\" value = \"" + c.elem_Resist + "\" onchange = \"on_Combat_Calc_Field_Changed('elem_Resist', this.value)\"></label>"
			+     "<label>Absorb %:<input data-cc-field = \"elem_Absorb\" type = \"number\" value = \"" + c.elem_Absorb + "\" onchange = \"on_Combat_Calc_Field_Changed('elem_Absorb', this.value)\"></label>"
			+     "<label class = \"inline_Check_Label\"><input data-cc-field = \"death_Ward\" type = \"checkbox\"" + (c.death_Ward ? " checked" : "") + " onchange = \"on_Combat_Calc_Field_Changed('death_Ward', this.checked, true)\"> Death Ward</label>"
			+   "</div></div>"
			+ "</div></div>"
			+ "<div id = \"cc_Results_Host\"></div>";
		_cc_Shell_Mounted_Mode = c.mode;
		res_Host = document.getElementById("cc_Results_Host");
	}
	else
	{
		// Sync existing mounted controls without tearing down ~900 <option> nodes!
		const inp_Els = host.querySelectorAll("[data-cc-field]");
		for(let i = 0; i < inp_Els.length; i++)
		{
			const el = inp_Els[i];
			const f = el.getAttribute("data-cc-field");
			if(el.type === "checkbox") { el.checked = Boolean(c[f]); }
			else if(document.activeElement !== el) { el.value = c[f]; }
		}
		const p_Btns = host.querySelectorAll("[data-cc-preset]");
		for(let i = 0; i < p_Btns.length; i++) { p_Btns[i].classList.toggle("primary_Action_Btn", p_Btns[i].getAttribute("data-cc-preset") === c.preset); }
		const bp_Set = new Set(c.bypasses || []);
		const b_Btns = host.querySelectorAll("[data-cc-bp]");
		for(let i = 0; i < b_Btns.length; i++) { b_Btns[i].classList.toggle("is_On", bp_Set.has(b_Btns[i].getAttribute("data-cc-bp"))); }
		const e_Sel = document.getElementById("cc_Elem_Select"); if(e_Sel) { e_Sel.value = c.elem; }
		const s_Sel = document.getElementById("cc_Sec_Elem_Select"); if(s_Sel) { s_Sel.value = c.sec_Elem; }
	}
	const q_Sel = document.getElementById("cc_Quest_Select");
	if(q_Sel && c.selected_Row_ID) { q_Sel.value = c.selected_Row_ID; }
	if(res_Host) { res_Host.innerHTML = final_Result_Html; }
}

load_Combat_Calc_State_From_Storage();
