/* Level Planner v2 (Levels 1–36 Class Splits, Feat/Destiny Milestones, Gear Checkpoints, Trainer Routing & Build Import/Export) */

const DDO_CLASSES_LIST = [
	"Alchemist", "Artificer", "Barbarian", "Bard", "Cleric", "Dark Hunter", "Druid",
	"Favored Soul", "Fighter", "Monk", "Paladin", "Ranger", "Rogue", "Sorcerer",
	"Warlock", "Wizard", "Acolyte of the Skin", "Blightcaster", "Dark Apostate",
	"Dragon Lord", "Sacred Fist", "Stormsinger", "Wild Mage"
];

const DDO_RACES_LIST = [
	"Human", "Elf", "Dwarf", "Halfling", "Warforged", "Drow", "Half-Elf", "Half-Orc",
	"Gnome", "Dragonborn", "Aasimar", "Tiefling", "Shifter", "Tabaxi", "Eladrin",
	"Bladeforged (Iconic L15)", "Morninglord (Iconic L15)", "Purple Dragon Knight (Iconic L15)",
	"Shadar-kai (Iconic L15)", "Deep Gnome (Iconic L15)", "Scourge Aasimar (Iconic L15)",
	"Tiefling Scoundrel (Iconic L15)", "Razorclaw Shifter (Iconic L15)", "Tabaxi Trailblazer (Iconic L15)",
	"Chaosmancer (Iconic L15)", "Dhampir (Iconic L15)"
];

const DDO_EPIC_DESTINIES = [
	"Divine Crusader", "Draconic Incarnation", "Exalted Angel", "Fatesinger",
	"Fury of the Wild", "Grandmaster of Flowers", "Legendary Dreadnought", "Machrotecnic",
	"Magus of the Eclipse", "Primal Avatar", "Shadowdancer", "Shiradi Champion", "Unyielding Sentinel"
];

const LEVEL_PLANNER_PRESETS = {
	pure_paladin:   { label: "Pure 20 Paladin (THF)",         race: "Human",   destiny: "Divine Crusader",       split: "20 Paladin",                       feats: { 1: "Two Handed Fighting", 3: "Completionist / Power Attack", 6: "Improved Two Handed Fighting", 9: "Improved Critical: Slashing", 12: "Greater Two Handed Fighting", 15: "Quicken Spell", 18: "Empower Healing", 21: "Overwhelming Critical", 24: "Master of Forms / Bulwark", 27: "Blinding Speed / Epic Reflexes", 30: "Scion of Arborea" } },
	wiz_rog_18_2:   { label: "18 Wizard / 2 Rogue (Trapper)", race: "Gnome",   destiny: "Magus of the Eclipse",  split: "1 Rogue, 9 Wizard, 1 Rogue, 9 Wizard", feats: { 1: "Maximize / Insightful Reflexes", 3: "Empower Spell", 6: "Quicken Spell", 9: "Spell Focus: Necromancy", 12: "Greater Spell Focus", 15: "Spell Penetration", 18: "Heighten Spell", 21: "Wellspring of Power", 24: "Master of Knowledge", 27: "Ruin", 30: "Scion of the Shadowfell" } },
	inq_18_2:       { label: "18 Artificer / 2 Rogue (Inq)",  race: "Human",   destiny: "Shiradi Champion",      split: "1 Rogue, 11 Artificer, 1 Rogue, 7 Artificer", feats: { 1: "Point Blank Shot + Rapid Reload", 3: "Rapid Shot", 6: "Precision", 9: "Improved Critical: Ranged", 12: "Improved Precise Shot", 15: "Quicken Spell", 18: "Insightful Reflexes", 21: "Combat Archery", 24: "Overwhelming Critical", 27: "Watchful Eye", 30: "Scion of Ethereal Plane" } },
	sorc_20:        { label: "Pure 20 Sorcerer (Nuker)",      race: "Dragonborn", destiny: "Draconic Incarnation", split: "20 Sorcerer",                     feats: { 1: "Maximize Spell", 3: "Empower Spell", 6: "Quicken Spell", 9: "Spell Focus: Evocation", 12: "Heighten Spell", 15: "Mental Toughness", 18: "Improved Mental Toughness", 21: "Wellspring of Power", 24: "Burst of Glacial Wrath", 27: "Ruin", 30: "Scion of the Plane of Fire" } },
	sdk_12_6_2:     { label: "Iconic 12 Monk / 6 Rgr / 2 Ftr",race: "Shadar-kai (Iconic L15)", destiny: "Shadowdancer", split: "1 Rogue, 12 Monk, 5 Ranger, 2 Fighter", feats: { 1: "Two Weapon Fighting", 3: "Dodge", 6: "Mobility", 9: "Spring Attack", 12: "Improved Critical", 15: "Whirlwind Attack", 18: "Precision", 21: "Overwhelming Critical", 24: "Epic Damage Reduction", 27: "Blinding Speed", 30: "Scion of Arborea" } }
};

const LEVEL_MILESTONE_CHECKPOINTS = {
	1:  { gear_ML: 1,  tag: "Korthos + Mount + Guild Buffs",      note: "Claim Daily Dice XP stone if using L1→L2/L3 boost; grab Feather Fall & Striding clickies." },
	5:  { gear_ML: 5,  tag: "⚔ Gear Swap: ML 5 Feywild",          note: "Major Heroic power spike (Season sets, Winter/Spring/Summer/Autumn). Open Gear Planner ML 5." },
	7:  { gear_ML: 7,  tag: "✈ Teleport Scroll UMD / House P",    note: "Start carrying Teleport scrolls (UMD 22+) & Greater Heroism/Blur clickies." },
	10: { gear_ML: 10, tag: "⚔ Gear Swap: ML 10 Ravenloft",       note: "Barovian/Macabre weapon + Adherent/Silent Avenger/Beacon of Magic set. Grab Mist Bottle teleport!" },
	12: { gear_ML: 12, tag: "⚡ Core 4 & Tier 5 Enhancements",     note: "Unlock Class Tier 5 tree & Abundant Step / Wind Dance / Leap mobility upgrades." },
	15: { gear_ML: 15, tag: "⚔ Gear Swap: ML 15 Sharn",           note: "Part of the Family / Esoteric Initiate / Flamecleansed Fury + Iconic start level. Boarding Pass!" },
	20: { gear_ML: 20, tag: "🌟 Epic Destinies + ML 20 Epic Gear", note: "Visit Fatespinner (Hall of Heroes / Marketplace) to claim Epic Destiny trees & Sentient Weapon!" },
	21: { gear_ML: 21, tag: "⚔ Gear Swap: ML 20–21 Borderlands",  note: "Swap to Epic Borderlands / Keep / VoN / Chrono gear + Epic Feat #1." },
	29: { gear_ML: 29, tag: "⚔ Gear Swap: ML 29 Legendary Sharn", note: "Endgame Legendary Sharn / Feywild / Ravenloft / Vecna / IoD gear & Minor Artifact." },
	30: { gear_ML: 30, tag: "🏆 Legendary Feat (Scion) + Cap",    note: "Choose Scion Legendary Feat; decide ETR (20) vs. Legendary pushing (30–34)." },
	34: { gear_ML: 34, tag: "👑 Endgame Cap (ML 33–34 Gear)",     note: "Myth Drannor / Lamordia / Demogorgon Legendary cap raiding & Reaper XP farming." }
};

let level_Planner_State = {
	build_Name: "My Current Life Plan",
	race: "Human",
	destiny: "Divine Crusader",
	levels: new Array(20).fill("Paladin"), // levels[0] = Level 1 class .. levels[19] = Level 20 class
	feats: Object.assign({}, LEVEL_PLANNER_PRESETS.pure_paladin.feats),
	notes: {}
};

function parse_Class_Split_String(str)
{
	const out = [];
	const parts = String(str || "").split(/[,\/;]+/);
	for(let i = 0; i < parts.length; i++)
	{
		const m = parts[i].trim().match(/^(\d+)\s+(.+)$/);
		if(!m) { continue; }
		const cnt = Math.max(0, Math.min(20, Number(m[1])));
		const raw_Cls = m[2].trim().toLowerCase();
		const matched = DDO_CLASSES_LIST.find(c => c.toLowerCase() === raw_Cls || c.toLowerCase().startsWith(raw_Cls)) || m[2].trim();
		for(let k = 0; k < cnt && out.length < 20; k++) { out.push(matched); }
	}
	while(out.length < 20) { out.push(out.length > 0 ? out[out.length - 1] : "Fighter"); }
	return out.slice(0, 20);
}

function load_Level_Planner_State_From_Storage()
{
	try
	{
		const raw = localStorage.getItem("ddo_qt_level_planner_v1");
		if(!raw) { return; }
		const parsed = JSON.parse(raw);
		if(parsed && typeof parsed === "object" && Array.isArray(parsed.levels) && parsed.levels.length === 20)
		{
			level_Planner_State = Object.assign({}, level_Planner_State, parsed);
		}
	}
	catch(e) {}
}

function save_Level_Planner_State_To_Storage()
{
	try { localStorage.setItem("ddo_qt_level_planner_v1", JSON.stringify(level_Planner_State)); } catch(e) {}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function get_Level_Planner_State_For_Save()
{
	return JSON.parse(JSON.stringify(level_Planner_State));
}

function restore_Level_Planner_State_From_Save(saved)
{
	if(!saved || typeof saved !== "object") { return; }
	if(Array.isArray(saved.levels) && saved.levels.length === 20)
	{
		level_Planner_State = Object.assign({}, level_Planner_State, saved);
	}
}

function get_Planned_Class_Summary()
{
	const counts = new Map();
	const lvls = level_Planner_State.levels || [];
	for(let i = 0; i < lvls.length; i++)
	{
		const c = lvls[i] || "Fighter";
		counts.set(c, (counts.get(c) || 0) + 1);
	}
	return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
}

// Exposes exact next-level Class Trainer for Hub Maps & Full-Cycle Router!
function get_Planned_Next_Level_Class(current_Level_Override = null)
{
	let cur_Lvl = current_Level_Override;
	if(cur_Lvl === null || cur_Lvl === undefined)
	{
		cur_Lvl = (typeof current_Character_Level !== "undefined" && Number(current_Character_Level) > 0) ? Number(current_Character_Level) : 1;
	}
	const next_Lvl = Math.max(1, Math.min(20, Math.floor(cur_Lvl) + 1));
	if(cur_Lvl >= 20) { return "Fatespinner"; }
	return (level_Planner_State.levels && level_Planner_State.levels[next_Lvl - 1]) || "Fighter";
}

function apply_Level_Planner_Preset(preset_Key)
{
	const p = LEVEL_PLANNER_PRESETS[preset_Key];
	if(!p) { return; }
	level_Planner_State.build_Name = p.label;
	level_Planner_State.race = p.race;
	level_Planner_State.destiny = p.destiny;
	level_Planner_State.levels = parse_Class_Split_String(p.split);
	level_Planner_State.feats = Object.assign({}, p.feats);
	save_Level_Planner_State_To_Storage();
	render_Level_Planner_Tab();
}

function set_Level_Planner_Level_Class(level_Num, class_Name)
{
	const idx = Math.max(0, Math.min(19, Number(level_Num) - 1));
	level_Planner_State.levels[idx] = String(class_Name || "Fighter");
	save_Level_Planner_State_To_Storage();
	render_Level_Planner_Tab();
}

function fill_Remaining_Levels_With_Class(start_Level, class_Name)
{
	const s = Math.max(1, Math.min(20, Number(start_Level || 1)));
	for(let i = s - 1; i < 20; i++) { level_Planner_State.levels[i] = String(class_Name || "Fighter"); }
	save_Level_Planner_State_To_Storage();
	render_Level_Planner_Tab();
}

function set_Level_Planner_Feat(level_Num, text_Val)
{
	if(!level_Planner_State.feats) { level_Planner_State.feats = {}; }
	level_Planner_State.feats[String(level_Num)] = String(text_Val || "");
	save_Level_Planner_State_To_Storage();
}

function import_Level_Planner_Quick_Split()
{
	const inp = prompt("Paste a class split (e.g. '18 Wizard / 2 Rogue', '12 Monk, 6 Ranger, 2 Fighter') or a full exported Level Planner JSON:", get_Planned_Class_Summary().map(p => p[1] + " " + p[0]).join(" / "));
	if(!inp || !inp.trim()) { return; }
	const s = inp.trim();
	if(s.startsWith("{"))
	{
		try
		{
			const parsed = JSON.parse(s);
			if(Array.isArray(parsed.levels) && parsed.levels.length === 20)
			{
				level_Planner_State = Object.assign({}, level_Planner_State, parsed);
				save_Level_Planner_State_To_Storage();
				render_Level_Planner_Tab();
				if(typeof show_Toast_Message === "function") { show_Toast_Message("Imported Level Planner JSON!", 2200); }
				return;
			}
		}
		catch(e) {}
	}
	level_Planner_State.levels = parse_Class_Split_String(s);
	save_Level_Planner_State_To_Storage();
	render_Level_Planner_Tab();
	if(typeof show_Toast_Message === "function") { show_Toast_Message("Applied class split: " + get_Planned_Class_Summary().map(p => p[1] + " " + p[0]).join(" / "), 2400); }
}

function export_Level_Planner_JSON()
{
	const txt = JSON.stringify(level_Planner_State);
	if(navigator.clipboard && navigator.clipboard.writeText)
	{
		navigator.clipboard.writeText(txt).then(() =>
		{
			if(typeof show_Toast_Message === "function") { show_Toast_Message("Copied Level Planner build JSON to clipboard!", 2400); }
		}).catch(() => { prompt("Copy your Level Planner JSON:", txt); });
	}
	else { prompt("Copy your Level Planner JSON:", txt); }
}

function jump_Level_Planner_To_Gear_ML(ml)
{
	const m = Number(ml || 10);
	const min_ML = m <= 5 ? 1 : (m <= 10 ? 5 : (m <= 15 ? 10 : (m <= 21 ? 15 : (m <= 29 ? 28 : 29))));
	if(typeof apply_Gear_Planner_ML_Preset === "function")
	{
		apply_Gear_Planner_ML_Preset(min_ML, m);
	}
	if(typeof switch_Planners_Tab === "function") { switch_Planners_Tab("gear_planner"); }
}

let _lp_Class_Options_HTML_Cache = "";
const _LP_FEAT_LEVELS_SET = new Set([1, 3, 6, 9, 12, 15, 18, 21, 22, 24, 25, 27, 28, 30, 31, 33, 34]);

function _get_LP_Class_Options_HTML(selected_Cls)
{
	if(!_lp_Class_Options_HTML_Cache)
	{
		_lp_Class_Options_HTML_Cache = DDO_CLASSES_LIST.map(c => "<option value = \"" + escape_HTML_Attribute(c) + "\">" + escape_HTML_Attribute(c) + "</option>").join("");
	}
	const needle = "value = \"" + escape_HTML_Attribute(selected_Cls) + "\"";
	return _lp_Class_Options_HTML_Cache.replace(needle, needle + " selected");
}

function render_Level_Planner_Tab()
{
	const host = document.getElementById("pl_Panel_level_planner");
	if(!host) { return; }
	const prev_Wrap = host.querySelector(".history_Table_Wrap");
	const saved_Scroll_Top = prev_Wrap ? prev_Wrap.scrollTop : 0;
	const cur_Char_Lvl = (typeof current_Character_Level !== "undefined" && Number(current_Character_Level) > 0) ? Number(current_Character_Level) : 1;
	const split_Summary = get_Planned_Class_Summary();
	const split_Txt = split_Summary.map(p => p[1] + " " + p[0]).join(" / ");
	const next_Trainer = get_Planned_Next_Level_Class(cur_Char_Lvl);

	const preset_Btns = Object.keys(LEVEL_PLANNER_PRESETS).map(k =>
		"<button type = \"button\" class = \"inline_Small_Button\" onclick = \"apply_Level_Planner_Preset('" + k + "')\">" + escape_HTML_Attribute(LEVEL_PLANNER_PRESETS[k].label) + "</button>"
	).join("");

	const race_Opts = DDO_RACES_LIST.map(r => "<option value = \"" + escape_HTML_Attribute(r) + "\"" + (level_Planner_State.race === r ? " selected" : "") + ">" + escape_HTML_Attribute(r) + "</option>").join("");
	const dest_Opts = DDO_EPIC_DESTINIES.map(d => "<option value = \"" + escape_HTML_Attribute(d) + "\"" + (level_Planner_State.destiny === d ? " selected" : "") + ">" + escape_HTML_Attribute(d) + "</option>").join("");

	const cls_Running = {};
	let rows_Html = "";

	for(let lvl = 1; lvl <= 34; lvl++)
	{
		const is_Heroic = lvl <= 20;
		const cls = is_Heroic ? (level_Planner_State.levels[lvl - 1] || "Fighter") : ("Epic / " + level_Planner_State.destiny);
		let cls_Rank_Txt = "";
		if(is_Heroic)
		{
			cls_Running[cls] = (cls_Running[cls] || 0) + 1;
			cls_Rank_Txt = cls + " " + cls_Running[cls];
		}
		const is_Current = (lvl === cur_Char_Lvl);
		const is_Next = (lvl === cur_Char_Lvl + 1);
		const cp = LEVEL_MILESTONE_CHECKPOINTS[lvl] || null;
		const has_Feat = _LP_FEAT_LEVELS_SET.has(lvl);
		const feat_Val = (level_Planner_State.feats && level_Planner_State.feats[String(lvl)]) || "";
		const trainer_Txt = is_Heroic ? (cls + " Trainer") : (lvl === 20 ? "Fatespinner" : "Fatespinner / Epic Trainer");

		let class_Cell = "";
		if(is_Heroic)
		{
			const c_Opts = _get_LP_Class_Options_HTML(cls);
			class_Cell = "<select class = \"lp_Class_Sel\" onchange = \"set_Level_Planner_Level_Class(" + lvl + ", this.value)\">" + c_Opts + "</select>"
				+ " <span class = \"pl_Sub_Hint\">(" + cls_Running[cls] + ")</span>"
				+ " <button type = \"button\" class = \"qm_Mini_Btn\" onclick = \"fill_Remaining_Levels_With_Class(" + lvl + ", '" + escape_HTML_Attribute(cls).replace(/'/g, "\\'") + "')\" title = \"Fill levels " + lvl + "–20 with " + escape_HTML_Attribute(cls) + "\">↓20</button>";
		}
		else
		{
			class_Cell = "<span style = \"color:#c084fc; font-weight:700;\">Epic Level " + lvl + "</span> <span class = \"pl_Sub_Hint\">(" + escape_HTML_Attribute(level_Planner_State.destiny) + ")</span>";
		}

		const feat_Placeholder = has_Feat ? (lvl === 30 ? "Legendary Scion Feat…" : (lvl >= 21 ? "Epic / Destiny Feat…" : "Heroic Feat…")) : "Optional spell / enhancement note…";
		const milestone_Cell = cp
			? ("<div class = \"lp_Milestone_Chip\"><strong>" + escape_HTML_Attribute(cp.tag) + "</strong>"
				+ (cp.gear_ML >= 5 ? (" <button type = \"button\" class = \"qm_Mini_Btn\" onclick = \"jump_Level_Planner_To_Gear_ML(" + cp.gear_ML + ")\" title = \"Open Gear Planner at ML " + cp.gear_ML + "\">Gear ML " + cp.gear_ML + " ↗</button>") : "")
				+ "<div class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(cp.note) + "</div></div>")
			: "<span class = \"pl_Sub_Hint\">—</span>";

		rows_Html += "<tr class = \"" + (is_Current ? "lp_Row_Current" : (is_Next ? "lp_Row_Next" : "")) + "\">"
			+ "<td style = \"text-align:center; font-weight:800;\">L" + lvl + (is_Current ? " ◀" : (is_Next ? " ★" : "")) + "</td>"
			+ "<td>" + class_Cell + "</td>"
			+ "<td><input type = \"text\" class = \"lp_Feat_Input" + (has_Feat ? " is_Feat_Lvl" : "") + "\" value = \"" + escape_HTML_Attribute(feat_Val) + "\" placeholder = \"" + feat_Placeholder + "\" onchange = \"set_Level_Planner_Feat(" + lvl + ", this.value)\"></td>"
			+ "<td>" + milestone_Cell + "</td>"
			+ "<td class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(trainer_Txt) + "</td>"
			+ "</tr>";
	}

	host.innerHTML = "<div class = \"gp_Controls_Card\">"
		+ "<div class = \"option_Row\" style = \"gap:5px; flex-wrap:wrap; margin-bottom:6px;\">"
		+ "<span class = \"option_Label_Short\">Presets:</span>" + preset_Btns
		+ "<button type = \"button\" class = \"inline_Small_Button\" style = \"margin-left:auto;\" onclick = \"import_Level_Planner_Quick_Split()\">📥 Import Split / JSON</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"export_Level_Planner_JSON()\">📤 Export JSON</button>"
		+ "</div>"
		+ "<div class = \"option_Row\" style = \"gap:10px; flex-wrap:wrap;\">"
		+ "<label>Build Name: <input type = \"text\" value = \"" + escape_HTML_Attribute(level_Planner_State.build_Name) + "\" style = \"width:175px;\" onchange = \"level_Planner_State.build_Name=this.value; save_Level_Planner_State_To_Storage();\"></label>"
		+ "<label>Race: <select onchange = \"level_Planner_State.race=this.value; save_Level_Planner_State_To_Storage(); render_Level_Planner_Tab();\">" + race_Opts + "</select></label>"
		+ "<label>Primary Epic Destiny: <select onchange = \"level_Planner_State.destiny=this.value; save_Level_Planner_State_To_Storage(); render_Level_Planner_Tab();\">" + dest_Opts + "</select></label>"
		+ "</div></div>"
		+ "<div class = \"history_Summary_Bar\" style = \"margin-bottom:6px;\">"
		+ "<span><strong>Class Split:</strong> " + escape_HTML_Attribute(split_Txt) + "</span>"
		+ "<span><strong>Current Lvl:</strong> L" + cur_Char_Lvl + " · <strong>Next Trainer to Route:</strong> <span style = \"color:#38bdf8;\">" + escape_HTML_Attribute(next_Trainer) + "</span></span>"
		+ "<span><button type = \"button\" class = \"inline_Small_Button\" onclick = \"switch_Planners_Tab('xp_curve')\">View XP Curve →</button> <button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"lazy_Auto_Build_Rotation_From_All_Planners({ open_Rotation_Subtab: true })\" title = \"Automatically build your Rotation V2 profile from this class split + feats + active Gear Planner loadout and simulate against your target quest!\">⚡ Auto-Simulate in Rotation V2 →</button> <button type = \"button\" class = \"inline_Small_Button\" onclick = \"switch_Planners_Tab('combat_calc')\">DPS &amp; Defense →</button></span>"
		+ "</div>"
		+ "<div class = \"history_Table_Wrap\" style = \"max-height: 440px; overflow-y: auto;\">"
		+ "<table class = \"history_Table\"><thead><tr><th style = \"width:56px;\">Lvl</th><th style = \"width:210px;\">Class / Progression</th><th style = \"width:230px;\">Feat / Spell / Enhancement Note</th><th>Gear Swap &amp; Utility Milestones</th><th style = \"width:135px;\">Hub Trainer</th></tr></thead><tbody>"
		+ rows_Html
		+ "</tbody></table></div>";
	if(saved_Scroll_Top > 0)
	{
		const new_Wrap = host.querySelector(".history_Table_Wrap");
		if(new_Wrap) { new_Wrap.scrollTop = saved_Scroll_Top; }
	}
}

load_Level_Planner_State_From_Storage();
