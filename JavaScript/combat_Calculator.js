/* Effective DPS & Defense Calculator — Evaluated Live Against Decoded .dat Monster Stat Blocks & Quest Dangers */

const COMBAT_CALC_PRESETS = {
	melee_thf: {
		label: "⚔ 2H Melee (THF)",
		mode: "physical",
		base_Dmg: 48, crit_Min: 17, crit_Mult: 3, attacks_Sec: 2.2,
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
		base_Dmg: 42, crit_Min: 18, crit_Mult: 3, attacks_Sec: 2.8,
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
		base_Dmg: 34, crit_Min: 18, crit_Mult: 3, attacks_Sec: 1.9,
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
	scale_Level: 10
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
}

function apply_Combat_Calc_Preset(preset_Key)
{
	const p = COMBAT_CALC_PRESETS[preset_Key];
	if(!p) { return; }
	const prev_Row = combat_Calc_State.selected_Row_ID;
	const prev_Lvl = combat_Calc_State.scale_Level;
	combat_Calc_State = Object.assign({ preset: preset_Key, selected_Row_ID: prev_Row, scale_Level: prev_Lvl }, JSON.parse(JSON.stringify(p)));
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
	if(gVal("spell_power") > 0) { combat_Calc_State.power = Math.max(combat_Calc_State.power, gVal("spell_power") + ml * 8); }
	if(gVal("spell_lore") > 0) { combat_Calc_State.spell_Crit_Pct = Math.min(85, gVal("spell_lore") + 10); }
	if(gVal("vitality") > 0 || gVal("con") > 0)
	{
		combat_Calc_State.hp = Math.round(120 + ml * 24 + gVal("vitality") + gVal("con") * ml * 0.5);
	}
	save_Combat_Calc_State_To_Storage();
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message("Imported Gear Planner ML " + ml + " stacked stats into DPS & Defense Calculator!", 2600);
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

/* ---------- Core Offense & Defense Math Against Real .dat Quest Monsters ---------- */
function evaluate_Combat_Profile_Against_Row(row, cfg)
{
	const c = cfg || combat_Calc_State;
	const qid = typeof get_Row_ID === "function" ? get_Row_ID(row) : (row.adventure_Tier + "::" + row.adventure_Name);
	const lvl = Math.max(1, Number(row.level || 1));
	const diff = typeof get_Effective_Difficulty === "function" ? get_Effective_Difficulty(row) : "Elite";
	const is_Reaper = diff === "Reaper";
	const skulls = (is_Reaper && typeof reaper_Skull_Count_Input_Box_Element !== "undefined" && reaper_Skull_Count_Input_Box_Element)
		? Math.max(1, Math.min(10, Number(reaper_Skull_Count_Input_Box_Element.value || 1)))
		: 0;

	// Reaper self-damage reduction & monster damage scaling (DDO exact curve)
	const reaper_Player_Dmg_Mult = is_Reaper ? (1.0 / (1.0 + skulls * 0.16)) : 1.0;
	const reaper_Incoming_Mult = is_Reaper ? (1.0 + skulls * 0.24) : (diff === "Elite" ? 1.0 : (diff === "Hard" ? 0.78 : 0.62));

	// Pull real decoded .dat monster rosters for this quest
	const bestiary = (typeof DEFAULT_QUEST_BESTIARY_ENEMIES !== "undefined" && Array.isArray(DEFAULT_QUEST_BESTIARY_ENEMIES[qid]))
		? DEFAULT_QUEST_BESTIARY_ENEMIES[qid]
		: [];
	const dangers = (typeof DEFAULT_QUEST_DANGERS !== "undefined" && Array.isArray(DEFAULT_QUEST_DANGERS[qid]))
		? DEFAULT_QUEST_DANGERS[qid]
		: [];

	const bypass_Set = new Set((c.bypasses || []).map(x => String(x).toLowerCase()));
	const is_Spell = c.mode === "spell";

	// Raw baseline DPS before enemy defenses
	const power_Mult = 1.0 + (Math.max(0, Number(c.power || 0)) / 100.0);
	const ds_Mult = is_Spell ? 1.0 : (1.0 + (Math.max(0, Number(c.ds_Pct || 0)) / 100.0));
	const raw_Crit_Prob = is_Spell
		? Math.max(0, Math.min(1, Number(c.spell_Crit_Pct || 0) / 100.0))
		: Math.max(0.05, Math.min(0.85, (21 - Math.max(2, Math.min(20, Number(c.crit_Min || 19)))) / 20.0));
	const crit_Mult = is_Spell ? Math.max(1.5, Number(c.spell_Crit_Mult || 2.0)) : Math.max(2.0, Number(c.crit_Mult || 3.0));
	const base_Hit = Math.max(1, Number(c.base_Dmg || 40)) * power_Mult;
	const raw_DPS_Full_Crit = base_Hit * (1.0 + raw_Crit_Prob * (crit_Mult - 1.0)) * ds_Mult * Math.max(0.2, Number(c.attacks_Sec || 1.5)) * reaper_Player_Dmg_Mult;

	function eval_Elem_Mult(elem_Key, eff_Tags)
	{
		if(!elem_Key || elem_Key === "none") { return { mult: 1.0, status: "normal" }; }
		const ek = elem_Key.toLowerCase();
		for(let i = 0; i < eff_Tags.length; i++)
		{
			const t = String(eff_Tags[i] || "").toLowerCase();
			if(t.includes("vuln") && t.includes(ek)) { return { mult: 1.5, status: "vuln" }; }
			if((t.includes("absorb") || t.includes("heal")) && (t.includes(ek) || t.includes("energy"))) { return { mult: 0.0, status: "absorb" }; }
			if(t.includes("immun") && (t.includes(ek) || (t.includes("alignment") && (ek === "good" || ek === "law" || ek === "evil" || ek === "chaos")))) { return { mult: 0.0, status: "immune" }; }
		}
		return { mult: 1.0, status: "normal" };
	}

	function check_DR_Bypass(eff_Tags)
	{
		let phys_DR_Active = false;
		let magic_DR_Active = false;
		let missing_Bypasses = [];
		for(let i = 0; i < eff_Tags.length; i++)
		{
			const raw = String(eff_Tags[i] || "");
			const lo = raw.toLowerCase();
			if(lo.includes("immune") || lo.includes("absorb") || lo.includes("vuln")) { continue; }
			if(lo.includes("magic -20") || lo.includes("golem") || lo.includes("mantle"))
			{
				magic_DR_Active = true;
				continue;
			}
			// Check bypass requirements like "Adamantine", "Silver", "Good", "Bludgeoning", "Slashing", "Cold Iron", "Byeshk", "Good + Silver"
			const req_Types = ["adamantine", "silver", "cold iron", "byeshk", "good", "evil", "lawful", "chaotic", "slashing", "bludgeoning", "piercing", "magic"];
			const found = req_Types.filter(rt => lo.includes(rt));
			if(found.length > 0)
			{
				const is_And = lo.includes("+") || lo.includes(" and ");
				const met = is_And ? found.every(f => bypass_Set.has(f)) : found.some(f => bypass_Set.has(f));
				if(!met)
				{
					phys_DR_Active = true;
					missing_Bypasses.push(raw);
				}
			}
			else if(lo.includes("physical -25") || lo.includes("flat"))
			{
				phys_DR_Active = true;
				missing_Bypasses.push("Physical -25%");
			}
		}
		return { phys_DR: phys_DR_Active, magic_DR: magic_DR_Active, missing: missing_Bypasses };
	}

	const enemy_Rows = [];
	const warnings = [];
	let weighted_DPS_Sum = 0;
	let total_Kill_Weight = 0;
	let total_Est_Combat_Sec = 0;

	const fallback_HP = Math.round(32 + Math.pow(lvl, 2.25) * 3.8);
	const roster = bestiary.length > 0 ? bestiary : [{ g: "Average Quest Enemy", k: 20, s: { hp: fallback_HP, fort: 0, prr: 0, mrr: 0 }, dr: [] }];

	for(let i = 0; i < roster.length; i++)
	{
		const e = roster[i];
		const kills = Math.max(1, Number(e.k || 1));
		const st = e.s || {};
		const hp = Math.max(20, Number(st.hp || fallback_HP)) * (is_Reaper ? (1.0 + skulls * 0.14) : 1.0);
		const fort = Math.max(0, Number(st.fort || 0));
		const prr = Math.max(0, Number(st.prr || 0) - Math.max(0, Number(c.prr_Shred || 0)));
		const mrr = Math.max(0, Number(st.mrr || 0));
		const eff_Tags = Array.isArray(e.dr) ? e.dr : (Array.isArray(e.aff) ? e.aff : []);

		const eff_Fort = Math.max(0, Math.min(100, fort - Math.max(0, Number(c.fort_Bypass || 0)))) / 100.0;
		const eff_Crit_Prob = is_Spell ? raw_Crit_Prob : (raw_Crit_Prob * (1.0 - eff_Fort));
		const dr_Chk = check_DR_Bypass(eff_Tags);
		const p_Elem = eval_Elem_Mult(c.elem, eff_Tags);
		const s_Elem = eval_Elem_Mult(c.sec_Elem, eff_Tags);

		let dmg_Mult = 1.0;
		let note_Tag = "Full Dmg";
		if(is_Spell)
		{
			const mrr_Mult = 100.0 / (100.0 + mrr);
			let el_M = p_Elem.mult;
			if(el_M <= 0.01 && s_Elem.mult > 0)
			{
				el_M = s_Elem.mult * 0.78; // Fallback to secondary element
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
			if(dr_Chk.magic_DR) { el_M *= 0.80; note_Tag += " · Magic -20%"; }
			if(st.ev === 2) { el_M *= 0.65; note_Tag += " · Imp. Evasion"; }
			else if(st.ev === 1) { el_M *= 0.82; }
			dmg_Mult = mrr_Mult * el_M;
		}
		else
		{
			const prr_Mult = 100.0 / (100.0 + prr);
			let dr_M = dr_Chk.phys_DR ? 0.75 : 1.0;
			if(dr_Chk.phys_DR)
			{
				note_Tag = "DR -25% (" + dr_Chk.missing.slice(0, 2).join(", ") + ")";
				if(warnings.length < 4 && kills >= 3) { warnings.push("⚠ " + e.g + " (" + kills + "x): missing " + dr_Chk.missing[0] + " bypass (-25% dmg)"); }
			}
			if(eff_Fort >= 0.75) { note_Tag += (note_Tag === "Full Dmg" ? "" : " · ") + Math.round(eff_Fort * 100) + "% Fort"; }
			dmg_Mult = prr_Mult * dr_M;
		}

		const eff_DPS = Math.max(1, base_Hit * (1.0 + eff_Crit_Prob * (crit_Mult - 1.0)) * ds_Mult * Math.max(0.2, Number(c.attacks_Sec || 1.5)) * reaper_Player_Dmg_Mult * dmg_Mult);
		const ttk_Sec = hp / eff_DPS;
		weighted_DPS_Sum += eff_DPS * kills;
		total_Kill_Weight += kills;
		total_Est_Combat_Sec += Math.min(45, ttk_Sec) * kills * 0.45; // AoE/cleave factor ~0.45

		enemy_Rows.push({
			name: e.g || "Enemy",
			kills: kills,
			hp: Math.round(hp),
			fort: fort,
			eff_DPS: Math.round(eff_DPS),
			ttk_Sec: Number(ttk_Sec.toFixed(2)),
			note: note_Tag
		});
	}
	const avg_Eff_DPS = total_Kill_Weight > 0 ? Math.round(weighted_DPS_Sum / total_Kill_Weight) : Math.round(raw_DPS_Full_Crit);

	// ---------- Defense & Survivability Model ----------
	const hp_Val = Math.max(50, Number(c.hp || 400));
	const prr_Mit = 100.0 / (100.0 + Math.max(0, Number(c.prr || 0)));
	const mrr_Mit = 100.0 / (100.0 + Math.max(0, Number(c.mrr || 0)));
	const dodge_Miss = Math.min(0.95, Math.max(0, Number(c.dodge || 0)) / 100.0);
	const conc_Miss = Math.min(0.50, Math.max(0, Number(c.conceal || 0)) / 100.0);
	const incorp_Miss = Math.min(0.25, Math.max(0, Number(c.incorp || 0)) / 100.0);
	// Estimate enemy To-Hit vs player AC at quest level
	const enemy_Attack = 14 + lvl * 2.4 + (is_Reaper ? skulls * 2.0 : 0);
	const ac_Hit_Chance = Math.max(0.10, Math.min(0.95, (enemy_Attack + 10.5) / Math.max(20, Number(c.ac || 20) * 1.45)));
	const phys_Pass_Chance = Math.max(0.06, ac_Hit_Chance * (1.0 - dodge_Miss) * (1.0 - conc_Miss) * (1.0 - incorp_Miss));

	const phys_EHP = Math.round(hp_Val / (phys_Pass_Chance * prr_Mit));
	const mag_EHP  = Math.round(hp_Val / mrr_Mit);

	// Benchmark DC at quest level
	const bench_DC = Math.round(14 + lvl * 1.45 + (is_Reaper ? skulls * 1.2 : 0));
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
		if(k === "neg_lvl" && !c.death_Ward)
		{
			survival_Score -= 18;
			def_Tips.push("💀 Quest inflicts Negative Levels — toggle/prepare Death Ward!");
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
		else if(k === "curse_wounds")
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

function render_Combat_Calculator_Tab()
{
	const host = document.getElementById("pl_Panel_combat_calc");
	if(!host) { return; }
	const c = combat_Calc_State;

	// Build quest selector (default to current level bracket or first visible quest)
	const rows = (typeof table_Body_Array !== "undefined" && Array.isArray(table_Body_Array)) ? table_Body_Array : [];
	let sel_Row = null;
	if(c.selected_Row_ID)
	{
		sel_Row = rows.find(r => get_Row_ID(r) === c.selected_Row_ID) || null;
	}
	if(!sel_Row && rows.length > 0)
	{
		const near = rows.filter(r => r.adventure_Type !== "Adventure Area" && Math.abs(Number(r.level || 1) - Number(c.scale_Level || 10)) <= 2);
		sel_Row = near[0] || rows[0];
		c.selected_Row_ID = get_Row_ID(sel_Row);
	}

	const preset_Btns = Object.keys(COMBAT_CALC_PRESETS).map(k =>
		"<button type = \"button\" class = \"inline_Small_Button" + (c.preset === k ? " primary_Action_Btn" : "") + "\" onclick = \"apply_Combat_Calc_Preset('" + k + "')\">" + escape_HTML_Attribute(COMBAT_CALC_PRESETS[k].label) + "</button>"
	).join("");

	const quest_Opts = rows
		.filter(r => r.adventure_Type !== "Adventure Area")
		.slice()
		.sort((a, b) => Number(a.level || 0) - Number(b.level || 0) || String(a.adventure_Name).localeCompare(String(b.adventure_Name)))
		.map(r =>
		{
			const rid = get_Row_ID(r);
			return "<option value = \"" + escape_HTML_Attribute(rid) + "\"" + (rid === c.selected_Row_ID ? " selected" : "") + ">L" + r.level + " [" + r.adventure_Tier[0] + "] " + escape_HTML_Attribute(r.adventure_Name) + "</option>";
		}).join("");

	const elem_Opts = (cur_Val) => COMBAT_CALC_ELEMENTS.map(e =>
		"<option value = \"" + e.key + "\"" + (cur_Val === e.key ? " selected" : "") + ">" + escape_HTML_Attribute(e.label) + "</option>"
	).join("");

	const bypass_Pills = COMBAT_CALC_BYPASS_LIST.map(bp =>
	{
		const on = (c.bypasses || []).includes(bp);
		return "<button type = \"button\" class = \"gp_Stat_Pill" + (on ? " is_On" : "") + "\" onclick = \"toggle_Combat_Calc_Bypass('" + bp + "')\">" + bp + "</button>";
	}).join("");

	const ev = sel_Row ? evaluate_Combat_Profile_Against_Row(sel_Row, c) : null;

	// Peer bracket comparison (top 6 fastest vs hardest quests within ±2 levels of selected quest!)
	let peer_Html = "";
	if(sel_Row)
	{
		const t_Lvl = Number(sel_Row.level || 10);
		const peers = rows
			.filter(r => r.adventure_Type !== "Adventure Area" && r.adventure_Tier === sel_Row.adventure_Tier && Math.abs(Number(r.level || 0) - t_Lvl) <= 1)
			.slice(0, 18)
			.map(r => ({ row: r, ev: evaluate_Combat_Profile_Against_Row(r, c) }))
			.sort((a, b) => a.ev.dps_Efficiency_Pct - b.ev.dps_Efficiency_Pct);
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
		const e_Rows = ev.enemy_Rows.map(er =>
			"<tr><td><strong>" + escape_HTML_Attribute(er.name) + "</strong></td><td>~" + er.kills + "</td><td>" + er.hp.toLocaleString() + "</td><td>" + er.fort + "%</td><td><strong>" + er.eff_DPS.toLocaleString() + "</strong></td><td>" + er.ttk_Sec + "s</td><td class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(er.note) + "</td></tr>"
		).join("");
		result_Html = "<div class = \"cc_Summary_Grid\">"
			+ "<div class = \"cc_Stat_Box\"><div class = \"cc_Stat_Lbl\">Effective Quest DPS</div><div class = \"cc_Stat_Val\" style = \"color:#38bdf8;\">" + ev.avg_Eff_DPS.toLocaleString() + "</div><div class = \"pl_Sub_Hint\">" + ev.dps_Efficiency_Pct + "% of " + ev.raw_DPS.toLocaleString() + " raw · Est. Combat ~" + ev.est_Combat_Min + "m</div></div>"
			+ "<div class = \"cc_Stat_Box\"><div class = \"cc_Stat_Lbl\">Physical / Magical EHP</div><div class = \"cc_Stat_Val\" style = \"color:#4ade80;\">" + ev.phys_EHP.toLocaleString() + " / " + ev.mag_EHP.toLocaleString() + "</div><div class = \"pl_Sub_Hint\">Avg mitigated hit: ~" + ev.mitigated_Hit + " dmg</div></div>"
			+ "<div class = \"cc_Stat_Box\"><div class = \"cc_Stat_Lbl\">Quest Saves vs. DC ~" + ev.bench_DC + "</div><div class = \"cc_Stat_Val\" style = \"font-size:14px;\"><span style = \"color:#f87171;\">F " + ev.saves_Pct.fort + "%</span> · <span style = \"color:#4ade80;\">R " + ev.saves_Pct.ref + "%</span> · <span style = \"color:#60a5fa;\">W " + ev.saves_Pct.will + "%</span></div><div class = \"pl_Sub_Hint\">Estimated save pass chance</div></div>"
			+ "<div class = \"cc_Stat_Box\"><div class = \"cc_Stat_Lbl\">Survivability Rating</div><div class = \"cc_Stat_Val\" style = \"color:" + ev.surv_Color + ";\">" + ev.survival_Score + " / 100 (" + ev.surv_Label + ")</div><div class = \"pl_Sub_Hint\">Evaluated vs. monsters &amp; Quest Dangers</div></div>"
			+ "</div>"
			+ ((ev.warnings.length > 0 || ev.def_Tips.length > 0)
				? ("<div class = \"cc_Alerts_Strip\">" + ev.warnings.concat(ev.def_Tips).map(w => "<div class = \"cc_Alert_Line\">" + escape_HTML_Attribute(w) + "</div>").join("") + "</div>")
				: "")
			+ "<div class = \"cc_Card\"><div class = \"cc_Card_Title\">🎯 Per-Monster Effective DPS &amp; TTK in " + escape_HTML_Attribute(sel_Row.adventure_Name) + " (Quest Monster Profiles)</div>"
			+ "<table class = \"cdm_Table\"><thead><tr><th>Enemy Type</th><th>Est. Count</th><th>HP</th><th>Fort</th><th>Eff. DPS</th><th>TTK</th><th>Interaction / Counter</th></tr></thead><tbody>" + e_Rows + "</tbody></table></div>"
			+ peer_Html;
	}

	host.innerHTML = "<div class = \"gp_Controls_Card\">"
		+ "<div class = \"option_Row\" style = \"gap:6px; flex-wrap:wrap; margin-bottom:8px;\">"
		+ "<span class = \"option_Label_Short\">Presets:</span>" + preset_Btns
		+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" style = \"margin-left:auto;\" onclick = \"import_Gear_Planner_Into_Combat_Calc()\" title = \"Pull PRR, MRR, Fortification, Dodge, HP, Doublestrike, Spell Power &amp; Lore straight from your active Gear Planner loadout\">⬇ Import From Gear Planner</button>"
		+ "</div>"
		+ "<div class = \"option_Row\" style = \"gap:8px; flex-wrap:wrap; margin-bottom:8px;\">"
		+ "<label>Target Quest: <select style = \"max-width:300px;\" onchange = \"on_Combat_Calc_Field_Changed('selected_Row_ID', this.value)\">" + quest_Opts + "</select></label>"
		+ "<label>Combat Style: <select onchange = \"on_Combat_Calc_Field_Changed('mode', this.value)\"><option value = \"physical\"" + (c.mode === "physical" ? " selected" : "") + ">Physical (Melee / Ranged)</option><option value = \"spell\"" + (c.mode === "spell" ? " selected" : "") + ">Spell Caster (Nuker / DC)</option></select></label>"
		+ "<label>Primary Element: <select onchange = \"on_Combat_Calc_Field_Changed('elem', this.value)\">" + elem_Opts(c.elem) + "</select></label>"
		+ "<label>Backup Element: <select onchange = \"on_Combat_Calc_Field_Changed('sec_Elem', this.value)\">" + elem_Opts(c.sec_Elem) + "</select></label>"
		+ "</div>"
		+ "<div class = \"cc_Two_Col\">"
		+   "<div class = \"cc_Input_Box\"><strong>⚔ Offense Profile</strong><div class = \"cc_Grid_Inputs\">"
		+     "<label>Base Dmg:<input type = \"number\" value = \"" + c.base_Dmg + "\" onchange = \"on_Combat_Calc_Field_Changed('base_Dmg', this.value)\"></label>"
		+     "<label>MP/RP/SP:<input type = \"number\" value = \"" + c.power + "\" onchange = \"on_Combat_Calc_Field_Changed('power', this.value)\"></label>"
		+     "<label>Hits/sec:<input type = \"number\" step = \"0.1\" value = \"" + c.attacks_Sec + "\" onchange = \"on_Combat_Calc_Field_Changed('attacks_Sec', this.value)\"></label>"
		+     (c.mode === "spell"
			? ("<label>Spell Crit %:<input type = \"number\" value = \"" + c.spell_Crit_Pct + "\" onchange = \"on_Combat_Calc_Field_Changed('spell_Crit_Pct', this.value)\"></label>"
			   + "<label>Crit Mult:<input type = \"number\" step = \"0.1\" value = \"" + c.spell_Crit_Mult + "\" onchange = \"on_Combat_Calc_Field_Changed('spell_Crit_Mult', this.value)\"></label>"
			   + "<label>Spell Pen:<input type = \"number\" value = \"" + c.spell_Pen + "\" onchange = \"on_Combat_Calc_Field_Changed('spell_Pen', this.value)\"></label>")
			: ("<label>Crit Threat:<input type = \"number\" min = \"12\" max = \"20\" value = \"" + c.crit_Min + "\" onchange = \"on_Combat_Calc_Field_Changed('crit_Min', this.value)\"></label>"
			   + "<label>Crit Mult:<input type = \"number\" min = \"2\" max = \"6\" value = \"" + c.crit_Mult + "\" onchange = \"on_Combat_Calc_Field_Changed('crit_Mult', this.value)\"></label>"
			   + "<label>DS / DShot %:<input type = \"number\" value = \"" + c.ds_Pct + "\" onchange = \"on_Combat_Calc_Field_Changed('ds_Pct', this.value)\"></label>"
			   + "<label>Fort Bypass %:<input type = \"number\" value = \"" + c.fort_Bypass + "\" onchange = \"on_Combat_Calc_Field_Changed('fort_Bypass', this.value)\"></label>"))
		+   "</div><div style = \"margin-top:6px;\"><span class = \"pl_Sub_Hint\">DR Bypasses: </span>" + bypass_Pills + "</div></div>"
		+   "<div class = \"cc_Input_Box\"><strong>🛡️ Defense &amp; Saves Profile</strong><div class = \"cc_Grid_Inputs\">"
		+     "<label>Max HP:<input type = \"number\" value = \"" + c.hp + "\" onchange = \"on_Combat_Calc_Field_Changed('hp', this.value)\"></label>"
		+     "<label>AC:<input type = \"number\" value = \"" + c.ac + "\" onchange = \"on_Combat_Calc_Field_Changed('ac', this.value)\"></label>"
		+     "<label>PRR:<input type = \"number\" value = \"" + c.prr + "\" onchange = \"on_Combat_Calc_Field_Changed('prr', this.value)\"></label>"
		+     "<label>MRR:<input type = \"number\" value = \"" + c.mrr + "\" onchange = \"on_Combat_Calc_Field_Changed('mrr', this.value)\"></label>"
		+     "<label>Dodge %:<input type = \"number\" value = \"" + c.dodge + "\" onchange = \"on_Combat_Calc_Field_Changed('dodge', this.value)\"></label>"
		+     "<label>Fort %:<input type = \"number\" value = \"" + c.fort + "\" onchange = \"on_Combat_Calc_Field_Changed('fort', this.value)\"></label>"
		+     "<label>Fort Save:<input type = \"number\" value = \"" + c.save_Fort + "\" onchange = \"on_Combat_Calc_Field_Changed('save_Fort', this.value)\"></label>"
		+     "<label>Ref Save:<input type = \"number\" value = \"" + c.save_Ref + "\" onchange = \"on_Combat_Calc_Field_Changed('save_Ref', this.value)\"></label>"
		+     "<label>Will Save:<input type = \"number\" value = \"" + c.save_Will + "\" onchange = \"on_Combat_Calc_Field_Changed('save_Will', this.value)\"></label>"
		+     "<label>Elem Res:<input type = \"number\" value = \"" + c.elem_Resist + "\" onchange = \"on_Combat_Calc_Field_Changed('elem_Resist', this.value)\"></label>"
		+     "<label>Absorb %:<input type = \"number\" value = \"" + c.elem_Absorb + "\" onchange = \"on_Combat_Calc_Field_Changed('elem_Absorb', this.value)\"></label>"
		+     "<label class = \"inline_Check_Label\"><input type = \"checkbox\"" + (c.death_Ward ? " checked" : "") + " onchange = \"on_Combat_Calc_Field_Changed('death_Ward', this.checked, true)\"> Death Ward</label>"
		+   "</div></div>"
		+ "</div></div>"
		+ result_Html;
}

load_Combat_Calc_State_From_Storage();
