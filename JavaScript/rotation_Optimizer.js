/* DDO Discrete-Event Ability Rotation Optimizer V2
 * Features:
 *   - 5-Packet Damage Decomposition (Weapon Physical, Sneak Attack 150% MP/RP, Unified Imbue, On-Hit Procs, Destiny Mantles)
 *   - Exact Piecewise Negative PRR/MRR Mitigation & Doublestrike/Doubleshot >100% Soft-Cap
 *   - Sub-Frame Combo-Step State Machine (Real Wolf/Bear/SWF/TWF/Staff/THF Chains, Chain-Reset Weaving, Hit-Register Tail Clipping)
 *   - Fixed-Speed (Non-Scaling) Action Detection & Haste Boost Trap Suppression
 *   - Live Stacking DoT Refresh Windows & Per-Element Epic Destiny Mantle ICD Simulation
 *   - Shared Party Debuff Coverage Matrix (Separate Trash % vs. Boss % Uptime + Binary-Verified Channel Collisions)
 *   - Finite-Difference Marginal Stat Sensitivity (dDPS/dStat) & Full Level/Gear/Quest Planner Automation
 */

const ROTATION_KIT_PRESETS = {
	sorc_fire_cold: {
		label: "🔥 Fire / Cold Sorcerer",
		mode: "spell",
		archetype: "aoe_nuker",
		is_Sorcerer: true,
		fight_Style: "turn_burn",
		meta_Policy: "smart",
		weapon_Style: "staff",
		strikethrough_Pct: 0,
		mantle: "draconic",
		packets: { weapon_Dice_W: 2.0, weapon_Die_Avg: 3.5, flat_Phys_Dmg: 15, seeker: 0, crit_Mult_19_20: 0, sa_Dice: 0, sa_Flat: 0, imbue_Dice: 0, imbue_Die_Avg: 3.5, imbue_Scaler: "sp_100", imbue_Elem: "fire", on_Hit_Flat: 0, on_Hit_Elem: "fire", helpless_Bonus_Pct: 15 },
		abilities: [
			"sp_meteor_swarm", "sp_delayed_blast_fireball_instant", "sp_fireball",
			"sp_iceberg", "sp_polar_ray", "sp_scorching_ray",
			"sp_niacs_biting_cold", "epic_dragon_breath", "sp_cantrip_finger_of_fire"
		]
	},
	divine_blade_kite: {
		label: "⚔ Blade-Kite / Light Divine",
		mode: "spell",
		archetype: "aoe_nuker",
		is_Sorcerer: false,
		fight_Style: "kite_chord",
		meta_Policy: "smart",
		weapon_Style: "shield",
		strikethrough_Pct: 0,
		mantle: "primal_avatar",
		packets: { weapon_Dice_W: 2.5, weapon_Die_Avg: 4.5, flat_Phys_Dmg: 22, seeker: 4, crit_Mult_19_20: 0, sa_Dice: 0, sa_Flat: 0, imbue_Dice: 0, imbue_Die_Avg: 3.5, imbue_Scaler: "sp_100", imbue_Elem: "light", on_Hit_Flat: 0, on_Hit_Elem: "light", helpless_Bonus_Pct: 15 },
		abilities: [
			"sp_blade_barrier", "sla_ring_shadowblades", "sp_cometfall",
			"sp_holy_smite", "sp_sun_bolt", "sp_searing_light",
			"sp_divine_punishment", "sp_cantrip_divine_spark", "sp_heal"
		]
	},
	arcane_acid_elec: {
		label: "⚡ Acid / Electric Caster",
		mode: "spell",
		archetype: "aoe_nuker",
		is_Sorcerer: false,
		fight_Style: "turn_burn",
		meta_Policy: "smart",
		weapon_Style: "staff",
		strikethrough_Pct: 0,
		mantle: "primal_avatar",
		packets: { weapon_Dice_W: 2.0, weapon_Die_Avg: 3.5, flat_Phys_Dmg: 15, seeker: 0, crit_Mult_19_20: 0, sa_Dice: 0, sa_Flat: 0, imbue_Dice: 0, imbue_Die_Avg: 3.5, imbue_Scaler: "sp_100", imbue_Elem: "electric", on_Hit_Flat: 0, on_Hit_Elem: "acid", helpless_Bonus_Pct: 20 },
		abilities: [
			"sp_acid_well", "sp_thunderstroke", "sp_chain_lightning",
			"sp_ball_lightning", "sp_eladars_electric_surge", "sp_acid_blast",
			"sla_arcane_blast", "sla_arcane_bolt", "epic_ruin", "epic_greater_ruin"
		]
	},
	warlock_blast: {
		label: "🟣 Warlock Eldritch Blaster",
		mode: "spell",
		archetype: "aoe_nuker",
		is_Sorcerer: false,
		fight_Style: "kite_chord",
		meta_Policy: "smart",
		weapon_Style: "eldritch_blast",
		strikethrough_Pct: 0,
		mantle: "primal_avatar",
		packets: { weapon_Dice_W: 1.5, weapon_Die_Avg: 3.5, flat_Phys_Dmg: 10, seeker: 0, crit_Mult_19_20: 0, sa_Dice: 0, sa_Flat: 0, imbue_Dice: 0, imbue_Die_Avg: 3.5, imbue_Scaler: "sp_100", imbue_Elem: "force", on_Hit_Flat: 0, on_Hit_Elem: "force", helpless_Bonus_Pct: 15 },
		abilities: [
			"sla_eldritch_blast", "sla_ring_shadowblades", "sp_energy_burst",
			"epic_ruin", "epic_greater_ruin", "sp_finger_of_death", "sp_circle_of_death"
		]
	},
	melee_thf_cleave: {
		label: "🪓 2H THF Cleave Melee",
		mode: "physical",
		archetype: "thf_melee",
		is_Sorcerer: false,
		fight_Style: "facetank",
		meta_Policy: "conserve",
		weapon_Style: "thf_sword",
		strikethrough_Pct: 160,
		mantle: "fury",
		packets: { weapon_Dice_W: 5.5, weapon_Die_Avg: 5.5, flat_Phys_Dmg: 68, seeker: 14, crit_Mult_19_20: 1, sa_Dice: 4, sa_Flat: 8, imbue_Dice: 4, imbue_Die_Avg: 3.5, imbue_Scaler: "mp_200", imbue_Elem: "light", on_Hit_Flat: 18, on_Hit_Elem: "fire", helpless_Bonus_Pct: 30 },
		abilities: [
			"atk_quick_cutter", "atk_adrenaline", "atk_boulders_might",
			"atk_great_cleave", "atk_cleave", "atk_whirlwind",
			"atk_stunning_blow", "atk_improved_sunder", "boost_haste", "boost_power"
		]
	},
	melee_swf_rogue: {
		label: "🗡 SWF Rogue / Assassin",
		mode: "physical",
		archetype: "twf_melee",
		is_Sorcerer: false,
		fight_Style: "turn_burn",
		meta_Policy: "conserve",
		weapon_Style: "1hand",
		strikethrough_Pct: 0,
		mantle: "shadowdancer",
		packets: { weapon_Dice_W: 5.0, weapon_Die_Avg: 4.5, flat_Phys_Dmg: 56, seeker: 14, crit_Mult_19_20: 1, sa_Dice: 18, sa_Flat: 32, imbue_Dice: 10, imbue_Die_Avg: 4.5, imbue_Scaler: "mp_200", imbue_Elem: "poison", on_Hit_Flat: 24, on_Hit_Elem: "acid", helpless_Bonus_Pct: 30 },
		abilities: [
			"atk_quick_cutter", "atk_shiv", "atk_improved_feint",
			"atk_whirlwind", "atk_improved_sunder", "boost_haste", "boost_power"
		]
	},
	melee_twf_mobile: {
		label: "⚔ TWF / Tempest Mobile",
		mode: "physical",
		archetype: "twf_melee",
		is_Sorcerer: false,
		fight_Style: "turn_burn",
		meta_Policy: "conserve",
		weapon_Style: "twf",
		strikethrough_Pct: 0,
		mantle: "shadowdancer",
		packets: { weapon_Dice_W: 5.0, weapon_Die_Avg: 4.5, flat_Phys_Dmg: 52, seeker: 12, crit_Mult_19_20: 1, sa_Dice: 10, sa_Flat: 18, imbue_Dice: 8, imbue_Die_Avg: 3.5, imbue_Scaler: "mp_200", imbue_Elem: "acid", on_Hit_Flat: 20, on_Hit_Elem: "electric", helpless_Bonus_Pct: 25 },
		abilities: [
			"atk_dance_of_death", "atk_quick_cutter", "atk_whirlwind",
			"atk_smite_evil", "atk_stunning_blow", "boost_haste", "boost_power"
		]
	},
	melee_monk_wraps: {
		label: "👊 Monk Handwraps / Shintao",
		mode: "physical",
		archetype: "twf_melee",
		is_Sorcerer: false,
		fight_Style: "turn_burn",
		meta_Policy: "conserve",
		weapon_Style: "handwraps",
		strikethrough_Pct: 0,
		mantle: "grandmaster",
		packets: { weapon_Dice_W: 6.0, weapon_Die_Avg: 4.5, flat_Phys_Dmg: 48, seeker: 12, crit_Mult_19_20: 1, sa_Dice: 8, sa_Flat: 14, imbue_Dice: 9, imbue_Die_Avg: 4.5, imbue_Scaler: "mp_200", imbue_Elem: "light", on_Hit_Flat: 18, on_Hit_Elem: "force", helpless_Bonus_Pct: 30 },
		abilities: [
			"atk_quick_cutter", "atk_jade_strike", "atk_stunning_fist",
			"atk_whirlwind_unarmed", "boost_haste", "boost_power"
		]
	},
	melee_druid_wolf: {
		label: "🐺 Druid Wolf / Bear Animal",
		mode: "physical",
		archetype: "thf_melee",
		is_Sorcerer: false,
		fight_Style: "turn_burn",
		meta_Policy: "conserve",
		weapon_Style: "wolf",
		strikethrough_Pct: 80,
		mantle: "fury",
		packets: { weapon_Dice_W: 5.5, weapon_Die_Avg: 5.5, flat_Phys_Dmg: 58, seeker: 14, crit_Mult_19_20: 1, sa_Dice: 6, sa_Flat: 10, imbue_Dice: 8, imbue_Die_Avg: 3.5, imbue_Scaler: "mp_200", imbue_Elem: "cold", on_Hit_Flat: 20, on_Hit_Elem: "cold", helpless_Bonus_Pct: 30 },
		abilities: [
			"atk_quick_cutter", "atk_adrenaline", "atk_shred",
			"atk_alpha_strike", "atk_impale", "boost_haste", "boost_power"
		]
	},
	ranged_bow: {
		label: "🏹 Bow / Manyshot Ranger",
		mode: "physical",
		archetype: "ranged_ips",
		is_Sorcerer: false,
		fight_Style: "kite_chord",
		meta_Policy: "conserve",
		weapon_Style: "bow",
		strikethrough_Pct: 0,
		mantle: "shiradi",
		packets: { weapon_Dice_W: 5.5, weapon_Die_Avg: 4.5, flat_Phys_Dmg: 60, seeker: 14, crit_Mult_19_20: 1, sa_Dice: 10, sa_Flat: 18, imbue_Dice: 10, imbue_Die_Avg: 4.5, imbue_Scaler: "rp_200", imbue_Elem: "acid", on_Hit_Flat: 24, on_Hit_Elem: "fire", helpless_Bonus_Pct: 25 },
		abilities: [
			"rng_manyshot", "rng_hunts_end", "rng_sniper_shot",
			"rng_diving_shot", "boost_haste", "boost_power"
		]
	},
	ranged_inq: {
		label: "🎯 Inquisitive Dual Crossbow",
		mode: "physical",
		archetype: "ranged_ips",
		is_Sorcerer: false,
		fight_Style: "turn_burn",
		meta_Policy: "conserve",
		weapon_Style: "xbow_dual",
		strikethrough_Pct: 0,
		mantle: "shiradi",
		packets: { weapon_Dice_W: 4.5, weapon_Die_Avg: 5.5, flat_Phys_Dmg: 52, seeker: 12, crit_Mult_19_20: 1, sa_Dice: 12, sa_Flat: 20, imbue_Dice: 14, imbue_Die_Avg: 4.5, imbue_Scaler: "rp_200", imbue_Elem: "law", on_Hit_Flat: 28, on_Hit_Elem: "fire", helpless_Bonus_Pct: 20 },
		abilities: [
			"rng_hunts_end", "rng_shoot_later", "rng_sniper_shot",
			"rng_coord_shot", "boost_haste", "boost_power"
		]
	}
};

const ROTATION_FIGHT_STYLES = {
	zerg: {
		label: "⚡ Pure Zerg / Run-Through",
		short_Label: "Pure Zerg",
		move_Share: 0.78,
		melee_Uptime: 0.74,
		caster_Uptime: 0.88,
		clump_Cap: 3.5,
		chord_Crossings_Sec: 0.55,
		incoming_Mult: 1.18,
		pack_Skip_Mult: 0.70,
		note: "Skips ~30% optional trash; high mobile attack share; higher Alert/Harried pressure."
	},
	kite_chord: {
		label: "🌀 Aggressive Kite / Chord-Weave",
		short_Label: "Kite / Chord-Weave",
		move_Share: 0.65,
		melee_Uptime: 0.82,
		caster_Uptime: 0.96,
		clump_Cap: 6.5,
		chord_Crossings_Sec: 1.45,
		incoming_Mult: 0.48,
		pack_Skip_Mult: 0.92,
		note: "Forces 1.45x/s Blade Barrier & Shadowblades edge crossings while cutting incoming melee damage ~52%."
	},
	turn_burn: {
		label: "🎯 Turn-and-Burn (Chase-Weave)",
		short_Label: "Turn-and-Burn",
		move_Share: 0.35,
		melee_Uptime: 0.94,
		caster_Uptime: 0.98,
		clump_Cap: 8.0,
		chord_Crossings_Sec: 0.85,
		incoming_Mult: 0.76,
		pack_Skip_Mult: 0.95,
		note: "Clumps chasing packs tightly for maximum AoE & Strikethrough density with moderate incoming pressure."
	},
	facetank: {
		label: "🛡️ Stand-and-Deliver (Facetank)",
		short_Label: "Facetank",
		move_Share: 0.05,
		melee_Uptime: 1.00,
		caster_Uptime: 0.95,
		clump_Cap: 5.5,
		chord_Crossings_Sec: 0.35,
		incoming_Mult: 1.08,
		pack_Skip_Mult: 1.02,
		note: "100% standing melee APM and zero kiting downtime, at the cost of full incoming melee pressure."
	}
};

const ROTATION_WEAVING_MODES = {
	relaxed:     { label: "Relaxed (Auto-Queue)",          short: "Relaxed",         note: "Strikes fire whenever off-CD after full swing completes (full animation; no deliberate reset timing)." },
	chain_reset: { label: "Chain-Reset Weaving (Default)", short: "Chain-Reset",     note: "Holds ready strikes for the optimal fast-hit breakpoint (H2 SWF/TWF/Staff; H3 Wolf/Bear) to skip slow tail swings." },
	hit_clip:    { label: "Hit-Register Tail-Clip",        short: "Hit-Clip",        note: "Inserts higher-priority active strikes right after hit registration, clipping recovery tail AND resetting chain." }
};

const ROTATION_META_POLICIES = {
	full:     { label: "🔥 Full Blast (Max + Emp + Int + Quick)", short: "Full Blast" },
	smart:    { label: "🧠 Smart Selective (Free SLA + High-Yield)", short: "Smart Selective" },
	conserve: { label: "💧 SP Conservation (Paid Metas Off)", short: "Conservation" }
};

const ROTATION_IMBUE_SCALERS = {
	mp_100: { label: "100% Melee Power",  src: "mp", mult: 1.0 },
	mp_200: { label: "200% Melee Power",  src: "mp", mult: 2.0 },
	rp_100: { label: "100% Ranged Power", src: "rp", mult: 1.0 },
	rp_200: { label: "200% Ranged Power", src: "rp", mult: 2.0 },
	sp_100: { label: "100% Spell Power",  src: "sp", mult: 1.0 },
	sp_200: { label: "200% Spell Power",  src: "sp", mult: 2.0 }
};

let ddo_Rotation_State = {
	kit: "melee_thf_cleave",
	abilities: ROTATION_KIT_PRESETS.melee_thf_cleave.abilities.slice(),
	caster_Level: 20,
	max_SP: 2400,
	spell_DC: 52,
	is_Sorcerer: false,
	meta_Policy: "smart",
	fight_Style: "turn_burn",
	strikethrough_Pct: 140,
	pack_Size_Override: 0,
	boss_TTK_Override: 0,

	// V2 5-Packet Damage Decomposition Options
	use_5Packet_Split: true,
	weapon_Dice_W: 5.5,
	weapon_Die_Avg: 5.5,
	flat_Phys_Dmg: 68,
	seeker: 14,
	crit_Mult_19_20: 1,
	offhand_Stat_Mult: 0.5,
	sa_Dice: 4,
	sa_Flat: 8,
	sa_Power_Pct: 150,
	imbue_Dice: 4,
	imbue_Die_Avg: 3.5,
	imbue_Scaler: "mp_200",
	imbue_Elem: "light",
	imbue_Spell_Power: 0,
	on_Hit_Flat: 18,
	on_Hit_Elem: "fire",
	mantle: "fury",
	mantle_Base_Dmg: 0,
	helpless_Bonus_Pct: 30,

	// V2 Sub-Frame Weaving, Fixed-Speed & DoT Controls
	weaving_Mode: "chain_reset",
	hit_Clip_Fraction: 0.60,
	reset_Breakpoint: "auto", // "auto" | "2" | "3" | "4" | "off"
	suppress_Fixed_On_HB: true,
	hold_Adrenaline_For_Finisher: true,
	allow_Zero_Dmg_Reset: false,
	smart_Quicken_Cutoff: 1.60,
	dot_Max_Stacks_Bonus: 0,
	dot_Refresh_Window_Sec: 2.5,
	multi_Elem_Mantle_Weave: true,

	// UI Disclosure Flags
	ability_Search: "",
	ability_Cat_Filter: "all",
	show_Packets: true,
	show_Weaving_Opts: true,
	show_Debuffs: true,
	show_Sensitivity: true,
	show_Library: false,
	last_Auto_Sync_Note: ""
};

let _last_Rotation_Sim_Result = null;
let _last_Rotation_Sensitivity = null;

function load_Rotation_State_From_Storage()
{
	try
	{
		const raw = localStorage.getItem("ddo_qt_rotation_v2") || localStorage.getItem("ddo_qt_rotation_v1");
		if(!raw) { return; }
		const p = JSON.parse(raw);
		if(p && typeof p === "object")
		{
			ddo_Rotation_State = Object.assign({}, ddo_Rotation_State, p);
			if(!Array.isArray(ddo_Rotation_State.abilities) || ddo_Rotation_State.abilities.length === 0)
			{
				ddo_Rotation_State.abilities = ROTATION_KIT_PRESETS.sorc_fire_cold.abilities.slice();
			}
			if(!ROTATION_META_POLICIES[ddo_Rotation_State.meta_Policy]) { ddo_Rotation_State.meta_Policy = "smart"; }
			if(!ROTATION_FIGHT_STYLES[ddo_Rotation_State.fight_Style]) { ddo_Rotation_State.fight_Style = "turn_burn"; }
			if(!ROTATION_WEAVING_MODES[ddo_Rotation_State.weaving_Mode]) { ddo_Rotation_State.weaving_Mode = "chain_reset"; }
			if(!ROTATION_IMBUE_SCALERS[ddo_Rotation_State.imbue_Scaler]) { ddo_Rotation_State.imbue_Scaler = "mp_200"; }
			ddo_Rotation_State.hit_Clip_Fraction = Math.max(0.45, Math.min(1.0, Number(ddo_Rotation_State.hit_Clip_Fraction || 0.60)));
		}
	}
	catch(e) {}
}

function save_Rotation_State_To_Storage()
{
	try { localStorage.setItem("ddo_qt_rotation_v2", JSON.stringify(ddo_Rotation_State)); } catch(e) {}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function get_Rotation_State_For_Save()
{
	return JSON.parse(JSON.stringify(ddo_Rotation_State));
}

function restore_Rotation_State_From_Save(saved)
{
	if(!saved || typeof saved !== "object") { return; }
	ddo_Rotation_State = Object.assign({}, ddo_Rotation_State, saved);
}

function apply_Rotation_Kit_Preset(kit_Key)
{
	const k = ROTATION_KIT_PRESETS[kit_Key];
	if(!k) { return; }
	ddo_Rotation_State.kit = kit_Key;
	ddo_Rotation_State.abilities = k.abilities.slice();
	ddo_Rotation_State.is_Sorcerer = Boolean(k.is_Sorcerer);
	ddo_Rotation_State.fight_Style = k.fight_Style;
	ddo_Rotation_State.meta_Policy = k.meta_Policy;
	ddo_Rotation_State.strikethrough_Pct = Number(k.strikethrough_Pct || 0);
	if(k.mantle) { ddo_Rotation_State.mantle = k.mantle; }
	if(k.packets) { Object.assign(ddo_Rotation_State, k.packets); }
	if(typeof combat_Calc_State !== "undefined" && combat_Calc_State)
	{
		const prev_Mode = combat_Calc_State.mode;
		combat_Calc_State.mode = k.mode;
		if(k.weapon_Style) { combat_Calc_State.weapon_Style = k.weapon_Style; }
		if(k.mode === "spell")
		{
			if(prev_Mode !== "spell" || Number(combat_Calc_State.power || 0) < 200) { combat_Calc_State.power = 380; }
			if(prev_Mode !== "spell" || Number(combat_Calc_State.spell_Crit_Pct || 0) < 20) { combat_Calc_State.spell_Crit_Pct = 42; }
		}
		else
		{
			if(prev_Mode !== "physical" || Number(combat_Calc_State.base_Dmg || 0) > 160)
			{
				const p = k.packets || {};
				combat_Calc_State.base_Dmg = Math.round((Number(p.weapon_Dice_W || 5) * Number(p.weapon_Die_Avg || 5)) + Number(p.flat_Phys_Dmg || 55));
				combat_Calc_State.power = 110;
				combat_Calc_State.crit_Min = (k.weapon_Style === "thf_sword" || k.weapon_Style === "1hand") ? 15 : 17;
				combat_Calc_State.crit_Mult = 3;
				combat_Calc_State.ds_Pct = 65;
			}
			const is_Ranged_Kit = k.weapon_Style === "bow" || String(k.weapon_Style || "").startsWith("xbow") || k.weapon_Style === "thrown";
			combat_Calc_State.rapid_Shot = is_Ranged_Kit;
			combat_Calc_State.rapid_Reload = String(k.weapon_Style || "").startsWith("xbow");
			combat_Calc_State.style_Spd_Pct = (k.weapon_Style === "1hand") ? 30 : ((k.weapon_Style === "wolf") ? 20 : 0);
			if(typeof calc_Weapon_Style_APM === "function")
			{
				const apm = calc_Weapon_Style_APM({
					style: combat_Calc_State.weapon_Style,
					bab: combat_Calc_State.bab !== undefined ? combat_Calc_State.bab : 18,
					style_Spd_Pct: combat_Calc_State.style_Spd_Pct || 0,
					enh_Spd_Pct: combat_Calc_State.enh_Spd_Pct !== undefined ? combat_Calc_State.enh_Spd_Pct : 15,
					rapid_Shot: combat_Calc_State.rapid_Shot,
					rapid_Reload: combat_Calc_State.rapid_Reload,
					ds_Pct: combat_Calc_State.ds_Pct || 65
				});
				if(apm && apm.hits_Sec > 0) { combat_Calc_State.attacks_Sec = apm.hits_Sec; }
			}
		}
		if(typeof save_Combat_Calc_State_To_Storage === "function") { save_Combat_Calc_State_To_Storage(); }
	}
	save_Rotation_State_To_Storage();
	if(typeof render_Combat_Calculator_Tab === "function") { render_Combat_Calculator_Tab(); }
}

function on_Rotation_Field_Changed(field, raw_Val, is_Bool = false)
{
	if(is_Bool) { ddo_Rotation_State[field] = Boolean(raw_Val); }
	else if(["meta_Policy", "fight_Style", "weaving_Mode", "reset_Breakpoint", "imbue_Scaler", "imbue_Elem", "on_Hit_Elem", "mantle", "ability_Search", "ability_Cat_Filter"].includes(field))
	{
		ddo_Rotation_State[field] = String(raw_Val || "");
	}
	else
	{
		const n = Number(raw_Val);
		if(Number.isFinite(n))
		{
			if(field === "caster_Level") { ddo_Rotation_State[field] = Math.max(1, Math.min(40, Math.round(n))); }
			else if(field === "max_SP") { ddo_Rotation_State[field] = Math.max(0, Math.min(25000, Math.round(n))); }
			else if(field === "spell_DC") { ddo_Rotation_State[field] = Math.max(10, Math.min(180, Math.round(n))); }
			else if(field === "strikethrough_Pct") { ddo_Rotation_State[field] = Math.max(0, Math.min(350, Math.round(n))); }
			else if(field === "pack_Size_Override") { ddo_Rotation_State[field] = Math.max(0, Math.min(16, Math.round(n))); }
			else if(field === "boss_TTK_Override") { ddo_Rotation_State[field] = Math.max(0, Math.min(300, Math.round(n))); }
			else if(field === "hit_Clip_Fraction") { ddo_Rotation_State[field] = Math.max(0.45, Math.min(1.0, Number(n.toFixed(2)))); }
			else if(field === "smart_Quicken_Cutoff") { ddo_Rotation_State[field] = Math.max(0.5, Math.min(5.0, Number(n.toFixed(2)))); }
			else if(field === "dot_Refresh_Window_Sec") { ddo_Rotation_State[field] = Math.max(0.5, Math.min(8.0, Number(n.toFixed(1)))); }
			else if(field === "dot_Max_Stacks_Bonus") { ddo_Rotation_State[field] = Math.max(0, Math.min(4, Math.round(n))); }
			else { ddo_Rotation_State[field] = Math.max(0, n); }
		}
	}
	save_Rotation_State_To_Storage();
	if(typeof render_Combat_Calculator_Tab === "function") { render_Combat_Calculator_Tab(); }
}

function toggle_Rotation_Section(flag_Name)
{
	ddo_Rotation_State[flag_Name] = !Boolean(ddo_Rotation_State[flag_Name]);
	save_Rotation_State_To_Storage();
	if(typeof render_Combat_Calculator_Tab === "function") { render_Combat_Calculator_Tab(); }
}

function toggle_Rotation_Ability(ability_Id)
{
	if(!ability_Id || typeof DDO_CORE_ABILITIES === "undefined" || !DDO_CORE_ABILITIES[ability_Id]) { return; }
	const arr = Array.isArray(ddo_Rotation_State.abilities) ? ddo_Rotation_State.abilities.slice() : [];
	const idx = arr.indexOf(ability_Id);
	if(idx >= 0) { arr.splice(idx, 1); }
	else { arr.push(ability_Id); }
	ddo_Rotation_State.abilities = arr;
	save_Rotation_State_To_Storage();
	if(typeof render_Combat_Calculator_Tab === "function") { render_Combat_Calculator_Tab(); }
}

function toggle_Rotation_Ability_Library()
{
	toggle_Rotation_Section("show_Library");
}

function sync_Last_Rotation_To_Prowess()
{
	if(!_last_Rotation_Sim_Result || typeof apply_Rotation_Result_To_Prowess !== "function") { return; }
	const kit = ROTATION_KIT_PRESETS[ddo_Rotation_State.kit];
	const arch = kit ? kit.archetype : ((typeof combat_Calc_State !== "undefined" && combat_Calc_State.mode === "spell") ? "aoe_nuker" : "thf_melee");
	apply_Rotation_Result_To_Prowess(_last_Rotation_Sim_Result, ddo_Rotation_State.caster_Level, arch);
}

/* ---------- Full Automation Bridge: Level Planner + Gear Planner + Target Quest ---------- */

const _LP_CLASS_BAB_RATE = {
	Barbarian: 1.0, Fighter: 1.0, Paladin: 1.0, Ranger: 1.0, "Dragon Lord": 1.0,
	Alchemist: 0.75, Artificer: 0.75, Bard: 0.75, Cleric: 0.75, "Dark Hunter": 0.75,
	Druid: 0.75, "Favored Soul": 0.75, Monk: 0.75, Rogue: 0.75, Warlock: 0.75,
	"Acolyte of the Skin": 0.75, Blightcaster: 0.75, "Dark Apostate": 0.75, "Sacred Fist": 0.75, Stormsinger: 0.75,
	Sorcerer: 0.5, Wizard: 0.5, "Wild Mage": 0.5
};

const _LP_DESTINY_TO_MANTLE = {
	"Primal Avatar": "primal_avatar",
	"Shiradi Champion": "shiradi",
	"Shadowdancer": "shadowdancer",
	"Draconic Incarnation": "draconic",
	"Fury of the Wild": "fury",
	"Legendary Dreadnought": "dreadnought",
	"Grandmaster of Flowers": "grandmaster",
	"Divine Crusader": "dreadnought",
	"Exalted Angel": "draconic",
	"Magus of the Eclipse": "draconic",
	"Fatesinger": "primal_avatar",
	"Machrotecnic": "shiradi",
	"Unyielding Sentinel": "dreadnought"
};

function auto_Build_Rotation_From_Planners(opts)
{
	const o = opts || {};
	const c = (typeof combat_Calc_State !== "undefined" && combat_Calc_State) ? combat_Calc_State : null;
	if(!c) { return null; }

	const cur_Char_Lvl = (typeof current_Character_Level !== "undefined" && Number(current_Character_Level) > 1) ? Number(current_Character_Level) : 0;
	const gp_Bracket_Lvl = (typeof gear_Planner_State !== "undefined" && gear_Planner_State && Number(gear_Planner_State.max_ML) > 1) ? Number(gear_Planner_State.max_ML) : 0;
	const sel_Q_Lvl = (o.row && Number(o.row.level) > 1) ? Number(o.row.level) : 0;
	const target_Lvl = Math.max(1, Math.min(34, Number(
		o.level_Override || cur_Char_Lvl || Math.max(gp_Bracket_Lvl, sel_Q_Lvl) || 20
	)));
	const heroic_Lvls = Math.min(20, target_Lvl);
	const epic_Lvls = Math.max(0, target_Lvl - 20);

	// 1. Pull Class Split, BAB, Feats & Destiny from Level Planner
	const cls_Counts = Object.create(null);
	let all_Feat_Text = "";
	let primary_Destiny = "Fury of the Wild";
	let has_LP = (typeof level_Planner_State !== "undefined" && level_Planner_State && Array.isArray(level_Planner_State.levels));
	if(has_LP)
	{
		primary_Destiny = String(level_Planner_State.destiny || primary_Destiny);
		for(let i = 0; i < heroic_Lvls; i++)
		{
			const cn = String(level_Planner_State.levels[i] || "Fighter");
			cls_Counts[cn] = (cls_Counts[cn] || 0) + 1;
		}
		const f_Obj = level_Planner_State.feats || {};
		const f_Parts = [];
		Object.keys(f_Obj).forEach(lk =>
		{
			if(Number(lk) <= target_Lvl && f_Obj[lk]) { f_Parts.push(String(f_Obj[lk])); }
		});
		all_Feat_Text = f_Parts.join(" | ").toLowerCase();
	}
	else
	{
		cls_Counts["Paladin"] = heroic_Lvls;
	}

	const cls_Entries = Object.keys(cls_Counts).map(k => [k, cls_Counts[k]]).sort((a, b) => b[1] - a[1]);
	const top_Cls = cls_Entries.length > 0 ? cls_Entries[0][0] : "Fighter";

	// Exact DDO BAB sum across multiclass split + Epic BAB (+0.5 per epic level, max +5 at L30, +7 at L34)
	let bab = 0;
	Object.keys(cls_Counts).forEach(cn =>
	{
		const rate = _LP_CLASS_BAB_RATE[cn] !== undefined ? _LP_CLASS_BAB_RATE[cn] : 0.75;
		bab += Math.floor(cls_Counts[cn] * rate);
	});
	bab += Math.floor(epic_Lvls / 2);
	bab = Math.max(1, Math.min(30, bab));

	const has_Feat = (re) => re.test(all_Feat_Text);
	const sorc_L = cls_Counts["Sorcerer"] || 0;
	const wiz_L = (cls_Counts["Wizard"] || 0) + (cls_Counts["Wild Mage"] || 0);
	const clr_L = (cls_Counts["Cleric"] || 0) + (cls_Counts["Dark Apostate"] || 0);
	const fvs_L = cls_Counts["Favored Soul"] || 0;
	const wlk_L = (cls_Counts["Warlock"] || 0) + (cls_Counts["Acolyte of the Skin"] || 0);
	const drd_L = (cls_Counts["Druid"] || 0) + (cls_Counts["Blightcaster"] || 0);
	const alch_L = cls_Counts["Alchemist"] || 0;
	const art_L = cls_Counts["Artificer"] || 0;
	const rog_L = (cls_Counts["Rogue"] || 0) + (cls_Counts["Dark Hunter"] || 0);
	const mnk_L = (cls_Counts["Monk"] || 0) + (cls_Counts["Sacred Fist"] || 0);
	const rgr_L = cls_Counts["Ranger"] || 0;
	const pal_L = cls_Counts["Paladin"] || 0;
	const bbn_L = cls_Counts["Barbarian"] || 0;
	const brd_L = (cls_Counts["Bard"] || 0) + (cls_Counts["Stormsinger"] || 0);

	// Detect Caster vs Ranged vs Melee & Weapon Style from classes + feats!
	const feat_Ranged = has_Feat(/rapid\s*shot|rapid\s*reload|point\s*blank|manyshot|precise\s*shot|combat\s*archery|inquisitive/i);
	const feat_TWF = has_Feat(/two\s*weapon\s*fighting|\btwf\b|\bgtwf\b|\bptwf\b/i);
	const feat_SWF = has_Feat(/single\s*weapon\s*fighting|\bswf\b|\bgswf\b/i);
	const feat_THF = has_Feat(/two\s*handed\s*fighting|\bthf\b|\bgthf\b/i);
	const feat_Shield = has_Feat(/shield\s*mastery|improved\s*shield\s*bash/i);
	const feat_Staff = has_Feat(/quarterstaff|acrobat|henshin/i);
	const feat_Wolf = has_Feat(/natural\s*fighting/i) && drd_L >= 2;
	const feat_Cleave = has_Feat(/\bcleave\b/i);
	const feat_GCleave = has_Feat(/great\s*cleave/i);
	const feat_WWA = has_Feat(/whirlwind/i);
	const feat_IC = has_Feat(/improved\s*critical/i);
	const feat_OC = has_Feat(/overwhelming\s*critical/i);
	const feat_Stun = has_Feat(/stunning\s*blow/i);
	const feat_Sunder = has_Feat(/improved\s*sunder|\bsunder\b/i);
	const feat_Quick = has_Feat(/quicken/i);
	const feat_Max = has_Feat(/maximize/i);
	const feat_Emp = has_Feat(/empower\s*spell|\bempower\b(?!\s*heal)/i);
	const feat_Ruin = has_Feat(/\bruin\b/i);
	const feat_GRuin = has_Feat(/greater\s*ruin/i);
	const feat_BGW = has_Feat(/burst\s*of\s*glacial/i);
	const feat_Precision = has_Feat(/\bprecision\b/i);

	const pure_Caster_Lvls = sorc_L + wiz_L + clr_L + fvs_L + wlk_L + alch_L + (feat_Wolf ? 0 : drd_L) + brd_L;
	const is_Spell_Build = !feat_Ranged && !feat_TWF && !feat_SWF && !feat_THF && !feat_Wolf && (pure_Caster_Lvls >= Math.max(8, heroic_Lvls * 0.55));

	let mode = is_Spell_Build ? "spell" : "physical";
	let w_Style = "thf_sword";
	let kit_Key = "melee_thf_cleave";

	if(is_Spell_Build)
	{
		if(sorc_L >= 8) { kit_Key = "sorc_fire_cold"; w_Style = "staff"; }
		else if(wlk_L >= 8) { kit_Key = "warlock_blast"; w_Style = "eldritch_blast"; }
		else if(clr_L + fvs_L >= 8) { kit_Key = "divine_blade_kite"; w_Style = "shield"; }
		else { kit_Key = "arcane_acid_elec"; w_Style = "staff"; }
	}
	else if(feat_Ranged || art_L >= 8)
	{
		const is_Xbow = has_Feat(/rapid\s*reload|inquisitive|crossbow/i) || art_L >= 4;
		w_Style = is_Xbow ? "xbow_dual" : "bow";
		kit_Key = is_Xbow ? "ranged_inq" : "ranged_bow";
	}
	else if(feat_Wolf)
	{
		w_Style = has_Feat(/\bbear\b/i) ? "bear" : "wolf";
		kit_Key = "melee_druid_wolf";
	}
	else if(mnk_L >= 6)
	{
		w_Style = "handwraps";
		kit_Key = "melee_monk_wraps";
	}
	else if(feat_TWF || rgr_L >= 6)
	{
		w_Style = "twf";
		kit_Key = "melee_twf_mobile";
	}
	else if(feat_SWF || (rog_L >= 10 && !feat_THF))
	{
		w_Style = "1hand";
		kit_Key = "melee_swf_rogue";
	}
	else if(feat_Shield)
	{
		w_Style = "shield";
		kit_Key = "melee_thf_cleave";
	}
	else if(feat_Staff)
	{
		w_Style = "staff";
		kit_Key = "melee_thf_cleave";
	}
	else
	{
		w_Style = bbn_L >= 8 ? "thf_axe" : "thf_sword";
		kit_Key = "melee_thf_cleave";
	}

	// 2. Pull Stacked Stats + Auto-Detected Item Debuffs from Gear Planner (if loaded)
	let g_Totals = null;
	let g_Debuffs = [];
	let g_ML = target_Lvl;
	if(typeof solve_Optimal_Gear_Loadout === "function")
	{
		const g_Res = solve_Optimal_Gear_Loadout();
		if(g_Res && g_Res.eval && g_Res.eval.stat_Totals)
		{
			g_Totals = g_Res.eval.stat_Totals;
			g_ML = Number((typeof gear_Planner_State !== "undefined" && gear_Planner_State.max_ML) || target_Lvl);
			if(typeof sync_Gear_Detected_Debuffs === "function")
			{
				g_Debuffs = sync_Gear_Detected_Debuffs(g_Res.slot_Items || []);
			}
		}
	}
	const gVal = (k) => (g_Totals && g_Totals.get(k) ? Number(g_Totals.get(k).total || 0) : 0);

	// 3. Populate Combat Calc & Rotation V2 5-Packet Build Profile automatically
	c.mode = mode;
	c.weapon_Style = w_Style;
	c.bab = bab;
	c.scale_Level = target_Lvl;
	c.rapid_Shot = feat_Ranged && has_Feat(/rapid\s*shot/i);
	c.rapid_Reload = feat_Ranged && has_Feat(/rapid\s*reload/i);
	c.quick_Draw = has_Feat(/quick\s*draw/i);
	c.ptwf = has_Feat(/\bptwf\b|perfect\s*two\s*weapon/i) || (epic_Lvls >= 6 && (w_Style === "twf" || w_Style === "handwraps"));
	c.style_Spd_Pct = (w_Style === "1hand") ? (has_Feat(/greater\s*single|\bgswf\b/i) ? 30 : (has_Feat(/improved\s*single|\biswf\b/i) ? 20 : 10)) : (w_Style === "wolf" ? 20 : 0);
	c.enh_Spd_Pct = Math.max(15, gVal("speed") >= 15 ? 15 : 15);
	c.prr = Math.max(20, Math.round(15 + gVal("prr") + (pal_L + bbn_L) * 1.5 + epic_Lvls * 2));
	c.mrr = Math.max(15, Math.round(12 + gVal("mrr") + epic_Lvls * 1.5));
	c.fort = Math.max(50, Math.round(25 + gVal("fort")));
	c.dodge = Math.min(35, Math.max(4, Math.round(4 + gVal("dodge") + (has_Feat(/\bdodge\b/i) ? 3 : 0) + (has_Feat(/mobility/i) ? 2 : 0))));
	if(gVal("ghostly") > 0) { c.incorp = Math.max(c.incorp || 0, 10); }
	c.hp = Math.max(120, Math.round(110 + target_Lvl * 26 + gVal("vitality") + gVal("con") * target_Lvl * 0.5 + epic_Lvls * 35));

	const base_Fort_BP = (feat_Precision ? 25 : 0) + gVal("armor_pierce") + (epic_Lvls >= 6 ? 10 : 0);
	c.fort_Bypass = Math.round(base_Fort_BP);

	const main_Stat_Bonus = Math.round(10 + target_Lvl * 0.85 + Math.max(gVal("str"), gVal("dex"), gVal("int"), gVal("wis"), gVal("cha")) * 0.5);
	if(mode === "spell")
	{
		c.power = Math.max(180, Math.round(gVal("spell_power") + target_Lvl * 14 + epic_Lvls * 18));
		c.spell_Crit_Pct = Math.min(90, Math.max(15, Math.round(gVal("spell_lore") + 12 + (epic_Lvls >= 4 ? 10 : 0))));
		c.spell_Crit_Mult = Number((2.0 + (target_Lvl >= 12 ? 0.3 : 0) + (epic_Lvls >= 6 ? 0.35 : 0)).toFixed(2));
		c.spell_Pen = Math.round(target_Lvl + gVal("spell_pen") + (has_Feat(/spell\s*penetration/i) ? 4 : 0));
		ddo_Rotation_State.spell_DC = Math.round(16 + target_Lvl * 1.45 + gVal("spell_dc") + main_Stat_Bonus * 0.65);
		ddo_Rotation_State.max_SP = Math.round(450 + target_Lvl * 85 + gVal("wizardry") + (sorc_L >= 10 ? 700 : 0));
	}
	else
	{
		const is_Ranged_S = (w_Style === "bow" || w_Style.startsWith("xbow") || w_Style === "thrown");
		const g_Pow = is_Ranged_S ? gVal("ranged_power") : gVal("melee_power");
		c.power = Math.max(35, Math.round(25 + g_Pow + target_Lvl * 4.5 + epic_Lvls * 8));
		const g_DS = is_Ranged_S ? gVal("doubleshot") : gVal("doublestrike");
		c.ds_Pct = Math.max(10, Math.round(g_DS + 15 + (epic_Lvls >= 4 ? 15 : 0)));
		const base_Threat = (w_Style === "thf_sword" || w_Style === "1hand") ? 18 : 19;
		c.crit_Min = Math.max(14, base_Threat - (feat_IC ? 2 : 0));
		c.crit_Mult = 2 + (target_Lvl >= 12 ? 1 : 0);
		const w_Dice = Number((1.5 + target_Lvl * 0.16 + (epic_Lvls >= 9 ? 1.5 : 0)).toFixed(1));
		const w_Avg = (w_Style === "thf_sword" || w_Style === "thf_axe" || w_Style === "xbow_dual") ? 5.5 : 4.5;
		const deadly = gVal("deadly") || Math.round(target_Lvl * 0.45);
		const flat_P = Math.round(main_Stat_Bonus * (w_Style.startsWith("thf") ? 1.5 : 1.0) + deadly + Math.round(target_Lvl * 0.65));
		ddo_Rotation_State.weapon_Dice_W = w_Dice;
		ddo_Rotation_State.weapon_Die_Avg = w_Avg;
		ddo_Rotation_State.flat_Phys_Dmg = flat_P;
		ddo_Rotation_State.seeker = Math.round(gVal("seeker") || Math.round(target_Lvl * 0.4));
		ddo_Rotation_State.crit_Mult_19_20 = feat_OC ? 1 : 0;
		c.base_Dmg = Math.round(w_Dice * w_Avg + flat_P);

		// Sneak Attack & Imbue dice derived cleanly from classes + gear
		const sa_Dice_Est = Math.round(Math.ceil(rog_L / 2) + (rgr_L >= 6 ? 2 : 0) + (primary_Destiny === "Shadowdancer" && epic_Lvls >= 1 ? 4 : 0) + Math.floor(gVal("deception") / 4));
		const imb_Dice_Est = Math.round(gVal("imbue_dice") + (alch_L >= 6 || art_L >= 6 || rog_L >= 6 || pal_L >= 6 || mnk_L >= 6 || rgr_L >= 6 ? Math.max(3, Math.floor(target_Lvl / 3)) : 2));
		ddo_Rotation_State.sa_Dice = sa_Dice_Est;
		ddo_Rotation_State.sa_Flat = Math.round(gVal("deception") * 1.5 + gVal("sneak_dmg"));
		ddo_Rotation_State.imbue_Dice = imb_Dice_Est;
		ddo_Rotation_State.imbue_Scaler = is_Ranged_S ? "rp_200" : "mp_200";
		ddo_Rotation_State.on_Hit_Flat = Math.round(target_Lvl * 0.9);
	}

	ddo_Rotation_State.kit = kit_Key;
	ddo_Rotation_State.caster_Level = target_Lvl;
	ddo_Rotation_State.is_Sorcerer = sorc_L >= 8;
	ddo_Rotation_State.mantle = (target_Lvl >= 20 && _LP_DESTINY_TO_MANTLE[primary_Destiny]) ? _LP_DESTINY_TO_MANTLE[primary_Destiny] : "none";
	ddo_Rotation_State.helpless_Bonus_Pct = Math.round(gVal("helpless_dmg") + (target_Lvl >= 12 ? 20 : 0) + (epic_Lvls >= 1 ? 15 : 0));
	ddo_Rotation_State.strikethrough_Pct = (w_Style.startsWith("thf") || w_Style === "staff" || w_Style === "bear")
		? (20 + (feat_THF ? 40 : 0) + (has_Feat(/improved\s*two\s*handed|\bithf\b/i) ? 40 : 0) + (has_Feat(/greater\s*two\s*handed|\bgthf\b/i) ? 40 : 0) + (epic_Lvls >= 2 ? 20 : 0))
		: 0;
	ddo_Rotation_State.meta_Policy = (mode === "spell" && (feat_Max || feat_Emp || feat_Quick)) ? "smart" : "conserve";

	// Build smart active ability bar tailored directly to classes + feats + level!
	const preset_Bar = (ROTATION_KIT_PRESETS[kit_Key] && ROTATION_KIT_PRESETS[kit_Key].abilities) ? ROTATION_KIT_PRESETS[kit_Key].abilities.slice() : [];
	if(mode === "physical")
	{
		const auto_Bar = [];
		const addIf = (id) => { if(typeof DDO_CORE_ABILITIES !== "undefined" && DDO_CORE_ABILITIES[id] && !auto_Bar.includes(id)) { auto_Bar.push(id); } };
		if(w_Style === "twf" && rgr_L >= 6) { addIf("atk_dance_of_death"); }
		if(target_Lvl >= 20)
		{
			if(w_Style === "bow" || w_Style.startsWith("xbow")) { addIf("rng_hunts_end"); }
			else if(primary_Destiny === "Fury of the Wild") { addIf("atk_adrenaline"); addIf("atk_boulders_might"); addIf("atk_quick_cutter"); }
			else { addIf("atk_quick_cutter"); }
		}
		if(w_Style === "bow") { addIf("rng_manyshot"); addIf("rng_sniper_shot"); }
		else if(w_Style.startsWith("xbow")) { addIf("rng_shoot_later"); addIf("rng_sniper_shot"); }
		else
		{
			if(feat_WWA) { addIf(w_Style === "handwraps" ? "atk_whirlwind_unarmed" : "atk_whirlwind"); }
			if(feat_GCleave) { addIf(w_Style === "handwraps" ? "atk_great_cleave_unarmed" : "atk_great_cleave"); }
			if(feat_Cleave) { addIf(w_Style === "handwraps" ? "atk_cleave_unarmed" : "atk_cleave"); }
			if(pal_L >= 1) { addIf("atk_smite_evil"); if(pal_L >= 6) { addIf("atk_avenging_cleave"); } }
			if(bbn_L >= 5) { addIf("atk_supreme_cleave"); }
			if(mnk_L >= 6) { addIf("atk_jade_strike"); addIf("atk_stunning_fist"); }
			if(rog_L >= 4) { addIf("atk_shiv"); }
			if(feat_Wolf) { addIf("atk_shred"); addIf("atk_alpha_strike"); }
			if(feat_Stun) { addIf("atk_stunning_blow"); }
			if(feat_Sunder) { addIf("atk_improved_sunder"); }
		}
		addIf("boost_haste");
		addIf("boost_power");
		ddo_Rotation_State.abilities = auto_Bar.length >= 2 ? auto_Bar : preset_Bar;
	}
	else
	{
		const auto_Bar = preset_Bar.slice();
		if(feat_Ruin && !auto_Bar.includes("epic_ruin")) { auto_Bar.push("epic_ruin"); }
		if(feat_GRuin && !auto_Bar.includes("epic_greater_ruin")) { auto_Bar.push("epic_greater_ruin"); }
		if(feat_BGW && typeof DDO_CORE_ABILITIES !== "undefined" && DDO_CORE_ABILITIES.sp_burst_of_glacial_wrath && !auto_Bar.includes("sp_burst_of_glacial_wrath"))
		{
			auto_Bar.push("sp_burst_of_glacial_wrath");
		}
		ddo_Rotation_State.abilities = auto_Bar;
	}

	// Update combat_Calc_State.attacks_Sec using exact BAB & weapon style
	if(mode === "physical" && typeof calc_Weapon_Style_APM === "function")
	{
		const apm = calc_Weapon_Style_APM({
			style: c.weapon_Style, bab: c.bab, style_Spd_Pct: c.style_Spd_Pct || 0,
			enh_Spd_Pct: c.enh_Spd_Pct || 15, rapid_Shot: c.rapid_Shot, rapid_Reload: c.rapid_Reload,
			quick_Draw: c.quick_Draw, ds_Pct: c.ds_Pct, ptwf: c.ptwf
		});
		if(apm && apm.hits_Sec > 0) { c.attacks_Sec = apm.hits_Sec; }
	}

	// Optional Target Quest pointing!
	let sel_Row = o.row || null;
	if(!sel_Row && o.row_ID && typeof table_Body_Array !== "undefined")
	{
		c.selected_Row_ID = String(o.row_ID);
		sel_Row = table_Body_Array.find(r => typeof get_Row_ID === "function" && get_Row_ID(r) === c.selected_Row_ID) || null;
	}
	if(!sel_Row && typeof table_Body_Array !== "undefined" && c.selected_Row_ID)
	{
		sel_Row = table_Body_Array.find(r => typeof get_Row_ID === "function" && get_Row_ID(r) === c.selected_Row_ID) || null;
	}
	if(!sel_Row && typeof table_Body_Array !== "undefined" && table_Body_Array.length > 0)
	{
		sel_Row = table_Body_Array.find(r => r.adventure_Type !== "Adventure Area" && Math.abs(Number(r.level || 1) - target_Lvl) <= 2) || table_Body_Array[0];
		if(sel_Row && typeof get_Row_ID === "function") { c.selected_Row_ID = get_Row_ID(sel_Row); }
	}

	const split_Desc = cls_Entries.map(p => p[1] + " " + p[0]).join(" / ");
	const style_Label = (typeof DDO_WEAPON_ATTACK_PROFILES !== "undefined" && DDO_WEAPON_ATTACK_PROFILES[w_Style])
		? DDO_WEAPON_ATTACK_PROFILES[w_Style].label
		: w_Style;
	const friendly_Debuffs = g_Debuffs.map(id => (typeof DDO_SHARED_DEBUFF_CHANNEL_MAP !== "undefined" && DDO_SHARED_DEBUFF_CHANNEL_MAP.get(id)) ? DDO_SHARED_DEBUFF_CHANNEL_MAP.get(id).short : id);
	ddo_Rotation_State.last_Auto_Sync_Note = "L" + target_Lvl + " " + split_Desc
		+ " (BAB " + bab + ", " + (mode === "spell" ? ("SPw " + c.power) : (style_Label + ", MP/RP " + c.power + ", DS " + c.ds_Pct + "%"))
		+ (g_Totals ? (", ML " + g_ML + " Gear") : "")
		+ (friendly_Debuffs.length > 0 ? (", Gear Debuffs: " + friendly_Debuffs.join(", ")) : "") + ")";

	if(typeof save_Combat_Calc_State_To_Storage === "function") { save_Combat_Calc_State_To_Storage(); }
	save_Rotation_State_To_Storage();

	// Run V2 Rotation Simulation + sync directly to Prowess & Sensitivity!
	const sim = sel_Row ? simulate_Ability_Rotation(sel_Row, ddo_Rotation_State, c) : null;
	if(sim && typeof apply_Rotation_Result_To_Prowess === "function")
	{
		const kit = ROTATION_KIT_PRESETS[ddo_Rotation_State.kit];
		apply_Rotation_Result_To_Prowess(sim, target_Lvl, kit ? kit.archetype : (mode === "spell" ? "aoe_nuker" : "thf_melee"));
	}
	if(typeof derive_Prowess_From_Combat_Calc === "function" && o.also_Sync_Defense !== false)
	{
		// Sync Defense prowess while preserving the exact Rotation-derived Offense prowess
		const saved_Off = (typeof ddo_Prowess_Profile !== "undefined") ? ddo_Prowess_Profile.offense_Pct : 100;
		derive_Prowess_From_Combat_Calc();
		if(sim && typeof ddo_Prowess_Profile !== "undefined")
		{
			ddo_Prowess_Profile.offense_Pct = saved_Off;
			if(typeof save_Prowess_Profile_To_Storage === "function") { save_Prowess_Profile_To_Storage(); }
		}
	}

	if(!o.silent && typeof show_Toast_Message === "function")
	{
		show_Toast_Message("⚡ Auto-Built " + ddo_Rotation_State.last_Auto_Sync_Note + (sim ? (" → " + sim.sustained_DPS.toLocaleString() + " DPS") : ""), 3400);
	}
	if(!o.silent && typeof render_Combat_Calculator_Tab === "function") { render_Combat_Calculator_Tab(); }
	return { sim: sim, note: ddo_Rotation_State.last_Auto_Sync_Note, gear_Debuffs: g_Debuffs, row: sel_Row };
}

/* ---------- Core V2 Math: 5-Packet Damage, Piecewise PRR/MRR, Weaving, DoTs & Mantles ---------- */

function _piecewise_Res(r)
{
	return (typeof calc_Piecewise_Res_Mult === "function") ? calc_Piecewise_Res_Mult(r) : (r >= 0 ? (100.0 / (100.0 + r)) : (1.0 + Math.abs(r) / 100.0));
}

function _get_Bar_Debuff_Set(ab_Objs)
{
	const s = new Set();
	for(let i = 0; i < ab_Objs.length; i++)
	{
		const da = ab_Objs[i] && ab_Objs[i].debuff_Applies;
		if(Array.isArray(da))
		{
			for(let j = 0; j < da.length; j++) { s.add(da[j]); }
		}
	}
	return s;
}

function _resolve_Metamagic_Bonus(ab, policy_Key, rot_Cfg)
{
	const allowed = String(ab.metas || "");
	const is_Free = Boolean(ab.free_Meta);
	const tbl = (typeof DDO_METAMAGIC_TABLE !== "undefined") ? DDO_METAMAGIC_TABLE : {
		E: { sp_Add: 15, sp_Power: 75, speed_Mult: 1, dc_Add: 0 },
		M: { sp_Add: 20, sp_Power: 100, speed_Mult: 1, dc_Add: 0 },
		I: { sp_Add: 15, sp_Power: 125, speed_Mult: 1, dc_Add: 0 },
		H: { sp_Add: 10, sp_Power: 75, speed_Mult: 1, dc_Add: 0 },
		Q: { sp_Add: 10, sp_Power: 0, speed_Mult: 2, dc_Add: 0 },
		B: { sp_Add: 10, sp_Power: 0, speed_Mult: 1, dc_Add: 2 }
	};
	const chosen = [];
	const has = (ch) => allowed.includes(ch) && Boolean(tbl[ch]);
	const q_Cut = Number((rot_Cfg && rot_Cfg.smart_Quicken_Cutoff) || 1.60);

	if(is_Free)
	{
		if(has("M")) { chosen.push("M"); }
		if(has("E")) { chosen.push("E"); }
		if(has("I")) { chosen.push("I"); }
		if(has("Q")) { chosen.push("Q"); }
		if(has("B")) { chosen.push("B"); }
	}
	else if(policy_Key === "full")
	{
		if(has("M")) { chosen.push("M"); }
		if(has("E")) { chosen.push("E"); }
		if(has("I")) { chosen.push("I"); }
		if(has("Q")) { chosen.push("Q"); }
		if(has("B") && (ab.save && ab.save !== "None")) { chosen.push("B"); }
	}
	else if(policy_Key === "smart")
	{
		const high_Yield = Boolean(ab.chord_Kite) || Boolean(ab.aoe && Number(ab.per_CL || 0) >= 8) || Number(ab.per_CL || 0) >= 12 || Number(ab.base_Avg || 0) >= 250;
		// Selective Quicken driven by exact Spell_Speed! Slow spells (e.g. Meteor Swarm 0.9) always Quicken; fast 2.4+ spells save SP when conserving
		if(has("Q") && (Number(ab.cast_Spd || 1.1) <= q_Cut || ab.chord_Kite)) { chosen.push("Q"); }
		if(high_Yield && has("I")) { chosen.push("I"); }
		if((Number(ab.per_CL || 0) >= 15 || Number(ab.base_Avg || 0) >= 400 || ab.chord_Kite) && has("M")) { chosen.push("M"); }
	}

	let sp_Add = 0, sp_Power = 0, spd_Mult = 1.0, dc_Add = 0;
	for(let i = 0; i < chosen.length; i++)
	{
		const m = tbl[chosen[i]];
		if(!is_Free) { sp_Add += Number(m.sp_Add || 0); }
		sp_Power += Number(m.sp_Power || 0);
		if(Number(m.speed_Mult || 1) > spd_Mult) { spd_Mult = Number(m.speed_Mult); }
		dc_Add += Number(m.dc_Add || 0);
	}
	return { codes: chosen.join(""), sp_Add: sp_Add, sp_Power: sp_Power, speed_Mult: spd_Mult, dc_Add: dc_Add };
}

function _build_Quest_Context_For_Rotation(row, rot_Cfg, calc_Cfg)
{
	const qid = (row && typeof get_Row_ID === "function") ? get_Row_ID(row) : (row ? (row.adventure_Tier + "::" + row.adventure_Name) : "");
	const lvl = Math.max(1, Number((row && row.level) || rot_Cfg.caster_Level || 15));
	const is_Raid = Boolean(row && (row.adventure_Type === "Raid" || (Array.isArray(row.quest_Tags) && row.quest_Tags.includes("Raid"))));
	const diff = (row && typeof get_Effective_Difficulty === "function") ? get_Effective_Difficulty(row) : "Elite";
	const is_Reaper = diff === "Reaper";
	const skulls = is_Reaper
		? (typeof get_Preferred_Reaper_Level === "function" ? get_Preferred_Reaper_Level(row) : 1)
		: 0;
	const r_Ch = (is_Reaper && typeof get_Reaper_Scalars_For_Row === "function")
		? get_Reaper_Scalars_For_Row(skulls, is_Raid)
		: null;

	const fallback_HP = Math.round(32 + Math.pow(lvl, 2.25) * 3.8);
	const parsed_Bestiary = (typeof _get_Parsed_Combat_Bestiary === "function" && qid)
		? _get_Parsed_Combat_Bestiary(qid, fallback_HP)
		: null;
	const roster = (parsed_Bestiary && parsed_Bestiary.length > 0)
		? parsed_Bestiary
		: [{ g: "Average Quest Enemy", k: 24, hp: fallback_HP, fort: lvl >= 20 ? 50 : 20, prr: lvl >= 20 ? 25 : 5, mrr: lvl >= 20 ? 20 : 5, ev: 0, dr_Reqs: [], has_Flat_Phys: false, has_Magic_DR: false, elem_Status: {} }];

	// Pull live extracted Quest Interior encounter_Summary if loaded!
	const q_Int = (row && row.adventure_Name && typeof DDO_QUEST_INTERIOR_DATA !== "undefined" && DDO_QUEST_INTERIOR_DATA)
		? (DDO_QUEST_INTERIOR_DATA[row.adventure_Name] || null)
		: null;
	const sim_Stats = (typeof get_Quest_Roster_Stats_For_Sim === "function" && row)
		? get_Quest_Roster_Stats_For_Sim(row, q_Int)
		: { total_Mobs: 45, pack_Count: 8, avg_Pack_Size: 5.2, boss_Weight: 1, turret_Mobs: 0, asleep_Mobs: 0, da_Disabled: false, da_Thresholds: null };

	let total_K = 0, weighted_HP = 0, weighted_Fort = 0, weighted_PRR = 0, weighted_MRR = 0;
	for(let i = 0; i < roster.length; i++)
	{
		const e = roster[i];
		const k = Math.max(1, Number(e.k || 1));
		total_K += k;
		weighted_HP += Math.max(20, e.hp > 0 ? e.hp : fallback_HP) * k;
		weighted_Fort += Number(e.fort || 0) * k;
		weighted_PRR += Number(e.prr || 0) * k;
		weighted_MRR += Number(e.mrr || 0) * k;
	}
	const avg_HP = (total_K > 0 ? (weighted_HP / total_K) : fallback_HP) * (is_Reaper ? (1.0 + skulls * 0.14) : 1.0);
	const pack_Size = Number(rot_Cfg.pack_Size_Override || 0) > 0
		? Number(rot_Cfg.pack_Size_Override)
		: Math.max(2, Math.min(10, Number(sim_Stats.avg_Pack_Size || 5.0)));

	let bypass_Mask = 0;
	const bp_Arr = (calc_Cfg && Array.isArray(calc_Cfg.bypasses)) ? calc_Cfg.bypasses : ["Slashing", "Magic"];
	const bit_Map = (typeof _CC_BYPASS_BIT !== "undefined") ? _CC_BYPASS_BIT : {};
	for(let i = 0; i < bp_Arr.length; i++)
	{
		const bit = bit_Map[String(bp_Arr[i]).toLowerCase()];
		if(bit) { bypass_Mask |= bit; }
	}

	return {
		qid: qid,
		quest_Name: (row && row.adventure_Name) || "Target Quest",
		lvl: lvl,
		is_Raid: is_Raid,
		diff: diff,
		is_Reaper: is_Reaper,
		skulls: skulls,
		r_Ch: r_Ch,
		roster: roster,
		total_K: Math.max(1, total_K),
		avg_HP: avg_HP,
		avg_Fort: total_K > 0 ? (weighted_Fort / total_K) : 0,
		avg_PRR: total_K > 0 ? (weighted_PRR / total_K) : 0,
		avg_MRR: total_K > 0 ? (weighted_MRR / total_K) : 0,
		pack_Count: Math.max(2, Number(sim_Stats.pack_Count || 8)),
		pack_Size: pack_Size,
		boss_Count: Math.max(1, Number(sim_Stats.boss_Weight || 1)),
		turret_Mobs: Number(sim_Stats.turret_Mobs || 0),
		asleep_Mobs: Number(sim_Stats.asleep_Mobs || 0),
		da_Disabled: Boolean(sim_Stats.da_Disabled),
		da_Thresholds: sim_Stats.da_Thresholds || null,
		bypass_Mask: bypass_Mask
	};
}

function _calc_Roster_Spell_Factor_V2(q_Ctx, elem_Key, save_Type, save_Res, eff_DC, debuffs)
{
	const ek = String(elem_Key || "force").toLowerCase();
	const db = debuffs || { mrr_Delta: 0, vuln_Mult: 1, elem_Vuln_Mult: 1, light_Vuln_Mult: 1, strips_Immunity: false, elem_Strip_Bonus_Mult: 1, helpless_Uptime: 0 };
	const enemy_Save_Add = q_Ctx.r_Ch ? Number(q_Ctx.r_Ch.enemySaves || 0) : 0;
	const enemy_Base_Save = 6.0 + q_Ctx.lvl * 1.15 + enemy_Save_Add;
	let sum_Mult = 0, immune_K = 0, vuln_K = 0;

	const is_Elem = ["fire", "cold", "acid", "electric", "sonic"].includes(ek);
	const is_Light_Align = ["light", "good", "law", "chaos", "evil"].includes(ek);

	for(let i = 0; i < q_Ctx.roster.length; i++)
	{
		const e = q_Ctx.roster[i];
		const k = Math.max(1, Number(e.k || 1));
		// Exact piecewise negative MRR!
		const eff_MRR = Number(e.mrr || 0) + Number(db.mrr_Delta || 0);
		const mrr_M = _piecewise_Res(eff_MRR);
		const es = (e.elem_Status && e.elem_Status[ek]) ? e.elem_Status[ek] : null;
		let el_M = es ? Number(es.mult) : 1.0;
		if(es && (es.status === "immune" || es.status === "absorb"))
		{
			if(is_Elem && db.strips_Immunity)
			{
				el_M = 1.0 * Number(db.elem_Strip_Bonus_Mult || 1.05);
			}
			else { immune_K += k; }
		}
		else if(es && es.status === "vuln") { vuln_K += k; }
		if(is_Elem) { el_M *= Number(db.elem_Vuln_Mult || 1.0); }
		if(is_Light_Align) { el_M *= Number(db.light_Vuln_Mult || 1.0); }
		if(e.has_Magic_DR && ek !== "physical") { el_M *= 0.80; }

		let save_M = 1.0;
		if(save_Type && save_Type !== "None" && save_Res && save_Res !== "None")
		{
			const pass_P = Math.max(0.05, Math.min(0.95, (21.0 - (eff_DC - enemy_Base_Save)) / 20.0));
			if(save_Res === "Half")
			{
				if(save_Type === "Ref" && e.ev === 2) { save_M = (1.0 - pass_P) * 0.50; }
				else if(save_Type === "Ref" && e.ev === 1) { save_M = (1.0 - pass_P); }
				else { save_M = (1.0 - pass_P) + pass_P * 0.50; }
			}
			else if(save_Res === "Negates") { save_M = 1.0 - pass_P; }
		}
		sum_Mult += mrr_M * el_M * save_M * k;
	}
	const mult = (sum_Mult / Math.max(1, q_Ctx.total_K)) * Number(db.vuln_Mult || 1.0);
	const imm_Pct = Math.round((immune_K / Math.max(1, q_Ctx.total_K)) * 100);
	const vuln_Pct = Math.round((vuln_K / Math.max(1, q_Ctx.total_K)) * 100);
	let note = "";
	if(imm_Pct >= 30) { note = imm_Pct + "% immune"; }
	else if(is_Elem && db.strips_Immunity && immune_K === 0 && q_Ctx.roster.some(e => e.elem_Status && e.elem_Status[ek] && e.elem_Status[ek].status === "immune")) { note = "Immunity Stripped!"; }
	else if(vuln_Pct >= 20) { note = vuln_Pct + "% vuln (+50%)"; }
	else if(save_Type && save_Type !== "None") { note = save_Type + " save (" + Math.round(mult * 100) + "% eff)"; }
	else { note = "No save (" + Math.round(mult * 100) + "% eff)"; }
	return { mult: mult, imm_Pct: imm_Pct, vuln_Pct: vuln_Pct, note: note };
}

// Pillar 1.2 Exact 5-Packet Physical Swing Calculator (Weapon + Crit/Seeker + 150% Sneak + Unified Imbue + On-Hit!)
function compute_5Packet_Physical_Swing(q_Ctx, rot_Cfg, calc_Cfg, debuffs, opts)
{
	const o = opts || {};
	const c = calc_Cfg || {};
	const db = debuffs || { prr_Delta: 0, mrr_Delta: 0, fort_Delta: 0, vuln_Mult: 1, elem_Vuln_Mult: 1, phys_Vuln_Mult: 1, light_Vuln_Mult: 1, strips_Immunity: false, elem_Strip_Bonus_Mult: 1, sneak_Uptime: 0, helpless_Uptime: 0 };
	const is_Boss = Boolean(o.is_Boss);
	const is_Ranged = Boolean(o.is_Ranged);
	const plus_W = Number(o.plus_W || 0);
	const dmg_Bonus_Pct = Number(o.dmg_Bonus_Pct || 0);
	const extra_Threat = Number(o.extra_Crit_Threat || 0);
	const extra_Mult = Number(o.extra_Crit_Mult || 0);
	const power_Add = Number(o.power_Add || 0);

	const mp_rp = Math.max(0, Number(c.power || 85) + power_Add);
	const phys_Pow_M = 1.0 + mp_rp / 100.0;
	const sa_Pow_M = 1.0 + (mp_rp * (Number(rot_Cfg.sa_Power_Pct || 150) / 100.0)) / 100.0;

	// Imbue power scaling (100%/200% MP/RP or 100%/200% Spell Power!)
	const imb_Sc = ROTATION_IMBUE_SCALERS[rot_Cfg.imbue_Scaler || "mp_200"] || ROTATION_IMBUE_SCALERS.mp_200;
	const imb_Raw_Pow = imb_Sc.src === "sp"
		? (Number(rot_Cfg.imbue_Spell_Power || 0) > 0 ? Number(rot_Cfg.imbue_Spell_Power) : Math.max(mp_rp * 2.2, 240))
		: mp_rp;
	const imb_Pow_M = 1.0 + (imb_Raw_Pow * imb_Sc.mult) / 100.0;

	const use_Split = Boolean(rot_Cfg.use_5Packet_Split);
	const w_Tot = Math.max(0.5, Number(rot_Cfg.weapon_Dice_W || 5.0)) + plus_W;
	const w_Avg = Math.max(1.0, Number(rot_Cfg.weapon_Die_Avg || 5.0));
	const flat_Phys = Math.max(0, Number(rot_Cfg.flat_Phys_Dmg || 55));
	const base_Phys_Raw = use_Split ? (w_Tot * w_Avg + flat_Phys) : (Math.max(1, Number(c.base_Dmg || 48)) * (1.0 + plus_W * 0.12));
	const seeker = use_Split ? Math.max(0, Number(rot_Cfg.seeker || 0)) : 0;

	const sa_Base = use_Split ? (Math.max(0, Number(rot_Cfg.sa_Dice || 0)) * 3.5 + Math.max(0, Number(rot_Cfg.sa_Flat || 0))) : 0;
	const imb_Base = use_Split ? (Math.max(0, Number(rot_Cfg.imbue_Dice || 0)) * Math.max(2.5, Number(rot_Cfg.imbue_Die_Avg || 3.5))) : 0;
	const on_Hit_Base = use_Split ? Math.max(0, Number(rot_Cfg.on_Hit_Flat || 0)) : 0;

	const crit_Min = Math.max(2, Math.min(20, Number(c.crit_Min || 18) - extra_Threat));
	const crit_Threat_P = Math.max(0.05, Math.min(0.95, (21 - crit_Min) / 20.0));
	const crit_Mult_Base = Math.max(2.0, Number(c.crit_Mult || 3.0) + extra_Mult);
	// Overwhelming Critical adds +crit_Mult_19_20 specifically on rolls 19-20 (10% of rolls)
	const oc_Add = Math.max(0, Number(rot_Cfg.crit_Mult_19_20 || 0));
	const avg_Crit_Mult = crit_Mult_Base + (oc_Add * Math.min(0.10, crit_Threat_P) / Math.max(0.05, crit_Threat_P));

	const fort_Bypass = Math.max(0, Number(c.fort_Bypass || 0));
	const prr_Manual_Shred = Math.max(0, Number(c.prr_Shred || 0));
	const reaper_M = q_Ctx.r_Ch ? Number(is_Ranged ? q_Ctx.r_Ch.rangedDmg : q_Ctx.r_Ch.meleeDmg) : 1.0;

	// Helpless multiplier: Exact -25% Reaper penalty (+25% base in Reaper vs +50% non-Reaper) + player Helpless bonus
	const help_Up = is_Boss ? 0.0 : Math.max(0, Math.min(1, Number(db.helpless_Uptime || 0)));
	const help_Base = q_Ctx.is_Reaper ? 0.25 : 0.50;
	const help_Player = Math.max(0, Number(rot_Cfg.helpless_Bonus_Pct || 0)) / 100.0;
	const helpless_M = 1.0 + help_Up * (help_Base + help_Player);

	const imb_Elem = String(rot_Cfg.imbue_Elem || "fire").toLowerCase();
	const oh_Elem = String(rot_Cfg.on_Hit_Elem || "fire").toLowerCase();
	const imb_Is_Phys = (imb_Elem === "physical" || imb_Elem === "none");

	let sum_Wep = 0, sum_SA = 0, sum_Imb = 0, sum_OH = 0, sum_Fort = 0, sum_PRR = 0, dr_Pen_K = 0;

	for(let i = 0; i < q_Ctx.roster.length; i++)
	{
		const e = q_Ctx.roster[i];
		const k = Math.max(1, Number(e.k || 1));

		// Bosses typically carry higher Fort (+35%) & PRR (+20) than average trash
		const mob_Fort = Number(e.fort || 0) + (is_Boss ? 30 : 0);
		const mob_PRR = Number(e.prr || 0) + (is_Boss ? 18 : 0);
		const mob_MRR = Number(e.mrr || 0) + (is_Boss ? 15 : 0);

		// Exact piecewise negative PRR & MRR!
		const eff_PRR = mob_PRR - prr_Manual_Shred + Number(db.prr_Delta || 0);
		const eff_MRR = mob_MRR + Number(db.mrr_Delta || 0);
		const prr_M = _piecewise_Res(eff_PRR);
		const mrr_M = _piecewise_Res(eff_MRR);

		// Fortification: clamped to [0, 1] after subtracting both Fort Shreds and Player Armor-Piercing
		const eff_Fort = Math.max(0, Math.min(100, mob_Fort + Number(db.fort_Delta || 0) - fort_Bypass)) / 100.0;
		const eff_Crit_P = crit_Threat_P * (1.0 - eff_Fort);

		let dr_Hit = false;
		if(e.dr_Reqs && e.dr_Reqs.length > 0)
		{
			for(let rj = 0; rj < e.dr_Reqs.length; rj++)
			{
				const req = e.dr_Reqs[rj];
				const met = req.isAnd ? ((q_Ctx.bypass_Mask & req.mask) === req.mask) : ((q_Ctx.bypass_Mask & req.mask) !== 0);
				if(!met) { dr_Hit = true; break; }
			}
		}
		if(e.has_Flat_Phys) { dr_Hit = true; }
		if(dr_Hit) { dr_Pen_K += k; }
		const dr_M = dr_Hit ? 0.75 : 1.0;

		// Packet 1: Weapon Physical + Crits + Seeker
		const wep_Pre = base_Phys_Raw * (1.0 + dmg_Bonus_Pct) * (1.0 + eff_Crit_P * (avg_Crit_Mult - 1.0)) + eff_Crit_P * seeker * avg_Crit_Mult;
		const wep_Dmg = wep_Pre * phys_Pow_M * prr_M * Number(db.phys_Vuln_Mult || 1.0) * dr_M;

		// Packet 2: Sneak Attack (150% MP/RP, 100% Fort-Gated, requires aggro/Bluff/Deception/Helpless!)
		const sa_Cond_P = Math.max(Number(db.sneak_Uptime || 0), help_Up);
		const sa_Dmg = sa_Base * sa_Cond_P * (1.0 - eff_Fort) * sa_Pow_M * prr_M * Number(db.phys_Vuln_Mult || 1.0);

		// Packet 3: Unified Imbue (ignores Fort; respects Elemental Immunity/Strip & Vulnerability!)
		let imb_El_M = 1.0;
		if(!imb_Is_Phys)
		{
			const ies = (e.elem_Status && e.elem_Status[imb_Elem]) ? e.elem_Status[imb_Elem] : null;
			if(ies && (ies.status === "immune" || ies.status === "absorb"))
			{
				imb_El_M = db.strips_Immunity ? Number(db.elem_Strip_Bonus_Mult || 1.05) : 0.0;
			}
			else if(ies) { imb_El_M = Number(ies.mult || 1.0); }
			if(["fire", "cold", "acid", "electric", "sonic"].includes(imb_Elem)) { imb_El_M *= Number(db.elem_Vuln_Mult || 1.0); }
			if(["light", "good", "law"].includes(imb_Elem)) { imb_El_M *= Number(db.light_Vuln_Mult || 1.0); }
		}
		const imb_Dmg = imb_Base * imb_Pow_M * (imb_Is_Phys ? prr_M : mrr_M) * imb_El_M;

		// Packet 4: Weapon On-Hit Procs (0% power scaling)
		let oh_El_M = 1.0;
		const oes = (e.elem_Status && e.elem_Status[oh_Elem]) ? e.elem_Status[oh_Elem] : null;
		if(oes && (oes.status === "immune" || oes.status === "absorb")) { oh_El_M = db.strips_Immunity ? 1.0 : 0.0; }
		else if(oes) { oh_El_M = Number(oes.mult || 1.0); }
		if(["fire", "cold", "acid", "electric", "sonic"].includes(oh_Elem)) { oh_El_M *= Number(db.elem_Vuln_Mult || 1.0); }
		const oh_Dmg = on_Hit_Base * mrr_M * oh_El_M;

		sum_Wep += wep_Dmg * k;
		sum_SA  += sa_Dmg * k;
		sum_Imb += imb_Dmg * k;
		sum_OH  += oh_Dmg * k;
		sum_Fort += eff_Fort * 100.0 * k;
		sum_PRR += eff_PRR * k;
	}

	const denom = Math.max(1, q_Ctx.total_K);
	const global_M = reaper_M * Number(db.vuln_Mult || 1.0) * helpless_M;
	const wep_Out = (sum_Wep / denom) * global_M;
	const sa_Out  = (sum_SA  / denom) * global_M;
	const imb_Out = (sum_Imb / denom) * global_M;
	const oh_Out  = (sum_OH  / denom) * global_M;
	const dr_Pct = Math.round((dr_Pen_K / denom) * 100);

	return {
		total: wep_Out + sa_Out + imb_Out + oh_Out,
		weapon: wep_Out,
		sneak: sa_Out,
		imbue: imb_Out,
		on_Hit: oh_Out,
		avg_Eff_Fort: Math.round(sum_Fort / denom),
		avg_Eff_PRR: Math.round(sum_PRR / denom),
		note: (dr_Pct >= 20 ? (dr_Pct + "% DR pen · ") : "") + "Eff PRR " + Math.round(sum_PRR / denom) + " · Fort " + Math.round(sum_Fort / denom) + "%"
	};
}

function _compute_Mantle_Proc_Dmg(rot_Cfg, calc_Cfg, q_Ctx, debuffs, is_Spell_Build)
{
	const m_Key = String(rot_Cfg.mantle || "none");
	if(m_Key === "none") { return { dmg: 0, icd: 999, per_Elem: false, name: "None" }; }
	const m_Def = (typeof DDO_DESTINY_MANTLES !== "undefined" && DDO_DESTINY_MANTLES[m_Key]) ? DDO_DESTINY_MANTLES[m_Key] : null;
	const icd = m_Def ? Number(m_Def.icd_Sec || 5.0) : 5.0;
	const per_Elem = Boolean(m_Def && m_Def.per_Element_ICD);
	const cl = Math.max(1, Number(rot_Cfg.caster_Level || 20));
	const base_Raw = Number(rot_Cfg.mantle_Base_Dmg || 0) > 0
		? Number(rot_Cfg.mantle_Base_Dmg)
		: (m_Key === "shiradi" ? (14 + cl * 2.2) : (m_Key === "shadowdancer" ? (10 + cl * 2.4) : (m_Key === "primal_avatar" || m_Key === "draconic" ? (22 + cl * 5.8) : (16 + cl * 3.2))));

	const pow = Math.max(0, Number((calc_Cfg && calc_Cfg.power) || 100));
	const eff_Pow = (m_Key === "primal_avatar" || m_Key === "draconic") ? (is_Spell_Build ? pow : Math.max(pow * 1.8, 220)) : pow;
	const mrr_M = _piecewise_Res(q_Ctx.avg_MRR + Number((debuffs && debuffs.mrr_Delta) || 0));
	const reaper_M = q_Ctx.r_Ch ? Number(is_Spell_Build ? q_Ctx.r_Ch.spellDmg : q_Ctx.r_Ch.meleeDmg) : 1.0;
	const vuln_M = Number((debuffs && debuffs.vuln_Mult) || 1.0);
	const dmg = base_Raw * (1.0 + eff_Pow / 100.0) * mrr_M * reaper_M * vuln_M;
	return { dmg: dmg, icd: Math.max(0.1, icd), per_Elem: per_Elem, name: m_Def ? m_Def.name : m_Key };
}

function evaluate_Single_Ability_Against_Roster(ab, q_Ctx, rot_Cfg, calc_Cfg, policy_Key, fight_Style_Obj, target_Count, debuffs, base_Speed_Mult)
{
	const c = calc_Cfg || {};
	const db = debuffs || {};
	const is_Boss = Number(target_Count || 1) <= 1;
	const is_Spell = ab.cat === "spell_nuke" || ab.cat === "sla_nuke" || ab.cat === "spell_heal" || ab.cat === "spell_cc" || ab.cat === "spell_ik";
	const targets = Math.max(1, Number(target_Count || 1));
	const style_Obj = fight_Style_Obj || ROTATION_FIGHT_STYLES.turn_burn;

	if(ab.cat === "boost_buff")
	{
		return {
			id: ab.id, name: ab.name, cat: ab.cat, is_Buff: true,
			cast_Sec: Math.max(0.25, Number(ab.anim_Sec || 0.35)), cd_Sec: Math.max(5, Number(ab.cd || 30)), sp_Cost: Number(ab.sp || 0),
			speed_Prop: "fixed", anim_Sec: Number(ab.anim_Sec || 0.35), action_Lock_Sec: Number(ab.action_Lock_Sec || 0), resets_Chain: true,
			dmg_Single: 0, dmg_Total: 0, dps_Cast: 0, dps_Per_SP: 0,
			dur: Number(ab.dur || 20), atk_Spd_Bonus: Number(ab.atk_Spd_Bonus || 0),
			power_Bonus: Number(ab.power_Bonus || 0), st_Bonus: Number(ab.st_Bonus || 0),
			cd_Group: ab.cd_Group || "", meta_Codes: "", note: ab.desc || "Active Buff"
		};
	}

	if(is_Spell)
	{
		const cl = Math.max(1, Number(rot_Cfg.caster_Level || 20));
		const eff_CL = (ab.id === "sla_cantrip_bolt" || ab.id === "sla_eldritch_blast") ? cl : Math.min(Number(ab.mcl || 20), cl);
		const meta = _resolve_Metamagic_Bonus(ab, policy_Key, rot_Cfg);
		const sp_Cost = Math.max(0, Number(ab.sp || 0) + meta.sp_Add);
		const is_Sorc_Spell = Boolean(rot_Cfg.is_Sorcerer) && Array.isArray(ab.classes) && ab.classes.includes("Sor");
		const base_Cast = 0.95 / Math.max(0.45, Number(ab.cast_Spd || 1.0));
		const sorc_Cast_M = is_Sorc_Spell ? 0.72 : 1.0;
		const quick_M = meta.speed_Mult >= 2 ? 0.50 : 1.0;
		const cast_Floor = meta.speed_Mult >= 2 ? 0.55 : 0.75;
		const cast_Sec = Math.max(cast_Floor, Number((base_Cast * sorc_Cast_M * quick_M).toFixed(2)));
		const cd_Sec = Math.max(cast_Sec, Number((Number(ab.cd || 2.0) * (is_Sorc_Spell ? 0.65 : 1.0)).toFixed(2)));

		if(ab.cat === "spell_heal")
		{
			const self_Heal_M = q_Ctx.r_Ch ? q_Ctx.r_Ch.selfHeal : 1.0;
			return {
				id: ab.id, name: ab.name, cat: ab.cat, is_Heal: true,
				cast_Sec: cast_Sec, cd_Sec: cd_Sec, sp_Cost: sp_Cost,
				dmg_Single: 0, dmg_Total: 0, dps_Cast: 0, dps_Per_SP: 0,
				cd_Group: ab.cd_Group || "", meta_Codes: meta.codes,
				note: "Sustain (" + Math.round(self_Heal_M * 100) + "% self-heal eff)"
			};
		}

		const eff_DC = Number(rot_Cfg.spell_DC || 48) + meta.dc_Add;
		const reaper_Spell_M = q_Ctx.r_Ch ? Number(q_Ctx.r_Ch.spellDmg || 1.0) : 1.0;
		const help_Up = is_Boss ? 0.0 : Math.max(0, Math.min(1, Number(db.helpless_Uptime || 0)));
		const help_M = 1.0 + help_Up * ((q_Ctx.is_Reaper ? 0.25 : 0.50) + Math.max(0, Number(rot_Cfg.helpless_Bonus_Pct || 0)) / 100.0);

		if(ab.cat === "spell_ik")
		{
			const rf = _calc_Roster_Spell_Factor_V2(q_Ctx, ab.elem || "negative", ab.save || "Fort", "Negates", eff_DC, db);
			const eff_Targets = ab.aoe ? Math.min(targets, style_Obj.clump_Cap) : 1.0;
			const ik_Dmg = is_Boss ? 0 : (q_Ctx.avg_HP * Math.min(0.95, rf.mult) * eff_Targets);
			return {
				id: ab.id, name: ab.name, cat: ab.cat, is_IK: true, elem: ab.elem || "negative", hits: 1,
				cast_Sec: cast_Sec, cd_Sec: cd_Sec, sp_Cost: sp_Cost,
				dmg_Single: Math.round(ik_Dmg / eff_Targets), dmg_Total: Math.round(ik_Dmg),
				dps_Cast: Math.round(ik_Dmg / Math.max(0.25, cast_Sec)),
				dps_Per_SP: sp_Cost > 0 ? Math.round(ik_Dmg / sp_Cost) : Math.round(ik_Dmg),
				cd_Group: ab.cd_Group || "", meta_Codes: meta.codes,
				note: is_Boss ? "Boss immune to instakill" : ("Bypasses Reaper DR · " + Math.round(Math.min(0.95, rf.mult) * 100) + "% land")
			};
		}

		const hits_N = Math.max(1, Number(ab.hits || 1));
		const base_Raw = (Number(ab.base_Avg || 0) + Number(ab.per_CL || 0) * eff_CL) * hits_N;
		const sp_Pow = Math.max(0, Number(c.power || 340)) + meta.sp_Power;
		const pow_Mult = 1.0 + (sp_Pow * Number(ab.sp_Mult || 1.0)) / 100.0;
		const crit_P = Math.max(0, Math.min(1, Number(c.spell_Crit_Pct || 38) / 100.0));
		const crit_M = 1.0 + crit_P * (Math.max(1.5, Number(c.spell_Crit_Mult || 2.35)) - 1.0);
		const rf = _calc_Roster_Spell_Factor_V2(q_Ctx, ab.elem || "force", ab.save || "None", ab.save_Res || "None", eff_DC, db);

		const single_Hit = Math.max(0, base_Raw * pow_Mult * crit_M * rf.mult * reaper_Spell_M * help_M);
		const eff_Targets = ab.aoe ? Math.min(targets, style_Obj.clump_Cap) : 1.0;

		// Stacking DoT (Niac's / Eladar's / Divine Punishment / Arcane Pulse / Burning Blood / Enveloping Swarm)
		const dot_Max = Number(ab.dot_Max_Stacks || 0) > 0
			? (Number(ab.dot_Max_Stacks) + (ab.shared_Channel ? Number(rot_Cfg.dot_Max_Stacks_Bonus || 0) : 0))
			: 0;
		const dot_Dur = Number(ab.dot_Dur_Sec || 16);
		const is_Shared_Dot = Boolean(ab.shared_Channel);
		const party_Dot_Skip = is_Shared_Dot && Number(db.shared_Dot_Uptime || 0) >= 0.70;

		let persist_Dur = 0, persist_DPS = 0, burst_Dmg = single_Hit * eff_Targets;
		let note = rf.note;

		if(ab.chord_Kite)
		{
			persist_Dur = Math.min(15, Number(ab.dur || 14));
			const cross_Rate = style_Obj.chord_Crossings_Sec;
			persist_DPS = single_Hit * eff_Targets * cross_Rate;
			note = "Chord-kite " + cross_Rate.toFixed(2) + "x/s · " + rf.note;
		}
		else if(dot_Max > 1)
		{
			persist_Dur = dot_Dur;
			const tick_S = Math.max(1.0, Number(ab.tick_Sec || 2.0));
			persist_DPS = (single_Hit * eff_Targets) / tick_S; // per stack!
			burst_Dmg = single_Hit * eff_Targets * 0.5;
			note = (party_Dot_Skip ? "Party covers shared cap · " : "") + "Stacking DoT (×" + dot_Max + " / " + dot_Dur + "s) · " + rf.note;
		}
		else if(ab.persist)
		{
			persist_Dur = Math.min(14, Number(ab.dur || 10));
			const tick_S = Math.max(1.0, Number(ab.tick_Sec || 2.0));
			persist_DPS = (single_Hit * eff_Targets) / tick_S;
			note = "Persist " + tick_S + "s tick · " + rf.note;
		}

		const est_Stack_Mult = dot_Max > 1 ? (is_Boss ? Math.min(dot_Max, 3.5) : 1.0) : 1.0;
		const total_Value = party_Dot_Skip ? 0 : (burst_Dmg + persist_DPS * est_Stack_Mult * Math.min(persist_Dur, is_Boss ? 14.0 : 5.5));
		return {
			id: ab.id, name: ab.name, cat: ab.cat, elem: ab.elem || "force", hits: hits_N,
			aoe: Boolean(ab.aoe), persist: Boolean(ab.persist || ab.chord_Kite), chord_Kite: Boolean(ab.chord_Kite),
			persist_Dur: persist_Dur, persist_DPS: persist_DPS,
			dot_Max_Stacks: dot_Max, dot_Dur_Sec: dot_Dur, is_Shared_Dot: is_Shared_Dot, party_Dot_Skip: party_Dot_Skip,
			debuff_Applies: Array.isArray(ab.debuff_Applies) ? ab.debuff_Applies : [],
			cast_Sec: cast_Sec, cd_Sec: cd_Sec, sp_Cost: sp_Cost,
			dmg_Single: Math.round(single_Hit), dmg_Total: Math.round(total_Value),
			burst_Dmg: burst_Dmg,
			dps_Cast: Math.round(total_Value / Math.max(0.25, cast_Sec)),
			dps_Per_SP: sp_Cost > 0 ? Math.round(total_Value / sp_Cost) : Math.round(total_Value),
			cd_Group: ab.cd_Group || "", meta_Codes: meta.codes, note: note
		};
	}

	// Martial / Ranged Strike Evaluation (V2 5-Packet + Exact Speed_Prop & Fixed-Speed Metadata!)
	const is_Ranged = ab.mode === "ranged";
	const ds_M = (typeof calc_Effective_DS_Mult === "function") ? calc_Effective_DS_Mult(c.ds_Pct || 40) : (1.0 + Math.max(0, Number(c.ds_Pct || 40)) / 100.0);
	const pkt = compute_5Packet_Physical_Swing(q_Ctx, rot_Cfg, c, db, {
		is_Boss: is_Boss, is_Ranged: is_Ranged,
		plus_W: Number(ab.plus_W || 0),
		dmg_Bonus_Pct: Number(ab.dmg_Bonus_Pct || 0),
		extra_Crit_Threat: Number(ab.crit_Threat_Add || 0),
		extra_Crit_Mult: Number(ab.crit_Mult_Add || 0)
	});
	const hits_N = Math.max(1, Number(ab.hits || 1));

	// Strikethrough Gate: read real engine Action_AllowsStrikeThrough (`allows_ST`)!
	const allows_ST = (ab.allows_ST !== undefined) ? Boolean(ab.allows_ST) : Boolean(ab.strikethrough);
	let eff_Targets = 1.0;
	if(ab.aoe) { eff_Targets = Math.min(targets, Math.min(Number(ab.max_Targets || 12), style_Obj.clump_Cap)); }
	else if(!is_Ranged && allows_ST)
	{
		const st_Cap = 1.0 + Math.max(0, Number(rot_Cfg.strikethrough_Pct || 0)) / 100.0;
		eff_Targets = Math.min(targets, st_Cap);
	}

	const is_Adrenaline = ab.id === "atk_adrenaline";
	const single_Dmg = pkt.total * ds_M * hits_N;
	const total_Dmg = is_Adrenaline ? (single_Dmg * eff_Targets * 0.90) : (single_Dmg * eff_Targets);

	// Exact animation speed scaling: speed_Prop === "fixed" NEVER scales with BAB / Haste / SWF / Haste Boost!
	const speed_Prop = String(ab.speed_Prop || (is_Ranged ? "overall_missile" : "current_style"));
	const is_Fixed_Spd = (speed_Prop === "fixed");
	const anim_Base = Math.max(0.28, Number(ab.anim_Sec || (is_Adrenaline ? 0.30 : (is_Ranged ? (hits_N >= 3 ? 0.95 : 0.72) : (hits_N >= 2 ? 0.82 : 0.68)))));
	const lock_Sec = Number(ab.action_Lock_Sec || 0);
	const spd_M = Math.max(0.45, Number(base_Speed_Mult || 1.0));
	const cast_Sec = is_Adrenaline
		? Math.max(0.20, lock_Sec || 0.25)
		: (is_Fixed_Spd ? Math.max(anim_Base, lock_Sec) : Math.max(0.28, (anim_Base / spd_M) + lock_Sec * 0.35));
	const cd_Sec = Math.max(cast_Sec, Number(ab.cd || 6.0));

	// Check if this strike applies an uncovered debuff (gives real tactical priority boost!)
	const debuff_List = Array.isArray(ab.debuff_Applies) ? ab.debuff_Applies : [];
	let uncovered_Debuff_Val = 0;
	let party_Redundant_Debuff = false;
	for(let di = 0; di < debuff_List.length; di++)
	{
		const cid = debuff_List[di];
		const cdet = db.channel_Detail && db.channel_Detail[cid];
		const ch_Def = (typeof DDO_SHARED_DEBUFF_CHANNEL_MAP !== "undefined") ? DDO_SHARED_DEBUFF_CHANNEL_MAP.get(cid) : null;
		if(is_Boss && ch_Def && ch_Def.boss_Immune) { continue; }
		const p_Cov = cdet ? Number(cdet.party_Frac || 0) : 0;
		if(p_Cov >= 0.85) { party_Redundant_Debuff = true; }
		else
		{
			// Bonus priority value when party does NOT cover this debuff!
			uncovered_Debuff_Val += (1.0 - p_Cov) * (cid === "jade_strike" ? 0.24 : (cid === "improved_sunder" ? 0.14 : (cid === "sneak_enable" ? 0.16 : 0.18)));
		}
	}

	const tags = [];
	if(is_Fixed_Spd) { tags.push("Fixed-Speed"); }
	else { tags.push("Scaled"); }
	if(ab.aoe) { tags.push("AoE " + eff_Targets.toFixed(1) + "t"); }
	else if(allows_ST) { tags.push("ST " + eff_Targets.toFixed(1) + "t"); }
	else { tags.push("Single"); }
	if(uncovered_Debuff_Val > 0.05) { tags.push("Applies " + debuff_List.join("+")); }
	else if(party_Redundant_Debuff) { tags.push("Party covers debuff"); }

	return {
		id: ab.id, name: ab.name, cat: ab.cat, is_Physical: true, is_Adrenaline: is_Adrenaline,
		is_Ranged: is_Ranged, hits: hits_N, aoe: Boolean(ab.aoe), strikethrough: allows_ST,
		speed_Prop: speed_Prop, is_Fixed_Spd: is_Fixed_Spd, anim_Sec: anim_Base, action_Lock_Sec: lock_Sec,
		resets_Chain: (ab.resets_Chain !== undefined) ? Boolean(ab.resets_Chain) : true,
		debuff_Applies: debuff_List, uncovered_Debuff_Val: uncovered_Debuff_Val, party_Redundant_Debuff: party_Redundant_Debuff,
		cast_Sec: Number(cast_Sec.toFixed(2)), cd_Sec: cd_Sec, sp_Cost: Number(ab.sp || 0),
		dmg_Single: Math.round(single_Dmg), dmg_Total: Math.round(total_Dmg),
		burst_Dmg: total_Dmg,
		pkt_Shares: { weapon: pkt.weapon / Math.max(1, pkt.total), sneak: pkt.sneak / Math.max(1, pkt.total), imbue: pkt.imbue / Math.max(1, pkt.total), on_Hit: pkt.on_Hit / Math.max(1, pkt.total) },
		dps_Cast: Math.round(total_Dmg / Math.max(0.22, cast_Sec)),
		dps_Per_SP: Math.round(total_Dmg),
		cd_Group: ab.cd_Group || "", meta_Codes: "", note: tags.join(" · ") + " · " + pkt.note
	};
}

// Compute exact standing/moving speed multiplier & per-step swing chain for the weapon style
function _build_Physical_Chain_Spec(w_Style, rot_Cfg, calc_Cfg, style_Obj, q_Ctx, debuffs, targets)
{
	const profs = (typeof DDO_WEAPON_ATTACK_PROFILES !== "undefined") ? DDO_WEAPON_ATTACK_PROFILES : {};
	const prof = profs[w_Style] || profs.thf_sword || { mode: "melee", stand_Chain: [0.625, 0.625, 0.625, 0.625], move_Chain: [0.625, 0.625], bab_Stand: [0], bab_Move: [0], offhand_Base: 0, strikethrough_Base: true, optimal_Reset_Step: 4 };
	const is_Ranged = prof.mode === "ranged";
	const bab_Idx = Math.max(0, Math.min(26, Math.round(Number(calc_Cfg.bab !== undefined ? calc_Cfg.bab : 15))));
	const bab_S = Number((prof.bab_Stand && prof.bab_Stand[bab_Idx]) || 0);
	const bab_M = Number((prof.bab_Move  && prof.bab_Move[bab_Idx])  || bab_S);
	const move_Share = Math.max(0, Math.min(1, Number(style_Obj.move_Share || 0)));

	const style_B = !is_Ranged ? (Math.max(0, Number(calc_Cfg.style_Spd_Pct || 0)) / 100.0) : 0;
	const enh_B = Math.max(0, Number(calc_Cfg.enh_Spd_Pct !== undefined ? calc_Cfg.enh_Spd_Pct : 15)) / 100.0;
	const feat_B = is_Ranged ? ((calc_Cfg.rapid_Shot ? 0.21 : 0) + (w_Style === "thrown" && calc_Cfg.quick_Draw ? 0.21 : 0)) : 0;
	const base_Spd_Bonus = style_B + enh_B + feat_B;
	const base_Mult_Stand = Math.max(0.35, 1.0 + bab_S + base_Spd_Bonus);
	const base_Mult_Move  = Math.max(0.35, 1.0 + bab_M + base_Spd_Bonus);
	const eff_Speed_Mult = base_Mult_Stand * (1.0 - move_Share) + base_Mult_Move * move_Share;

	// Build effective per-step chain array (blending standing 4-step chain with moving 2-step chain)
	const s_Ch = Array.isArray(prof.stand_Chain) && prof.stand_Chain.length > 0 ? prof.stand_Chain : [0.625];
	const m_Ch = Array.isArray(prof.move_Chain)  && prof.move_Chain.length > 0  ? prof.move_Chain  : s_Ch;
	const step_Durs = [];
	if(is_Ranged && typeof calc_Weapon_Style_APM === "function")
	{
		const apm = calc_Weapon_Style_APM({
			style: w_Style, bab: bab_Idx, move_Share: move_Share,
			enh_Spd_Pct: enh_B * 100, boost_Spd_Pct: 0,
			rapid_Shot: Boolean(calc_Cfg.rapid_Shot), rapid_Reload: Boolean(calc_Cfg.rapid_Reload),
			quick_Draw: Boolean(calc_Cfg.quick_Draw), ds_Pct: Number(calc_Cfg.ds_Pct || 40)
		});
		const burst_N = Number(prof.burst_Shots || 1);
		step_Durs.push(60.0 / Math.max(20, Number(apm.active_APM || 90)));
		// Return ranged single-shot cycle scaled properly
		const pkt = compute_5Packet_Physical_Swing(q_Ctx, rot_Cfg, calc_Cfg, debuffs, { is_Boss: targets <= 1, is_Ranged: true });
		const ds_M = (typeof calc_Effective_DS_Mult === "function") ? calc_Effective_DS_Mult(calc_Cfg.ds_Pct || 40) : 1.4;
		const ips_Targets = (targets > 1 && Number(rot_Cfg.strikethrough_Pct || 0) > 0) ? Math.min(targets, 2.0) : 1.0;
		const swing_Dmg = pkt.total * ds_M * ips_Targets;
		return {
			label: "Auto (" + Math.round(apm.active_APM || 90) + " APM)",
			is_Ranged: true, burst_N: burst_N,
			step_Base_Sec: step_Durs,
			eff_Speed_Mult: eff_Speed_Mult,
			hb_Speed_Ratio: 1.24,
			optimal_Reset_Step: 0,
			swing_Dmg: swing_Dmg,
			hits_Per_Swing: burst_N * ds_M,
			pkt: pkt,
			dod_Mult: 1.0
		};
	}

	// Melee 4-step exact chain!
	for(let i = 0; i < s_Ch.length; i++)
	{
		const sd = Number(s_Ch[i]) / base_Mult_Stand;
		const md = Number(m_Ch[i % m_Ch.length]) / base_Mult_Move;
		step_Durs.push(sd * (1.0 - move_Share) + md * move_Share);
	}
	const hb_Mult_Stand = Math.max(0.45, 1.0 + bab_S + base_Spd_Bonus + 0.30);
	const hb_Ratio = hb_Mult_Stand / base_Mult_Stand;

	const oh_Base = Number(prof.offhand_Base || 0);
	const ds_Raw = Math.max(0, Number(calc_Cfg.ds_Pct || 40));
	const ds_MH = (typeof calc_Effective_DS_Mult === "function") ? calc_Effective_DS_Mult(ds_Raw) : (1.0 + ds_Raw / 100.0);
	const ds_OH = (typeof calc_Effective_DS_Mult === "function") ? calc_Effective_DS_Mult(ds_Raw * (calc_Cfg.ptwf ? 0.65 : 0.50)) : (1.0 + ds_Raw * 0.5 / 100.0);
	const oh_Mult = oh_Base > 0 ? (1.0 + oh_Base * (ds_OH / Math.max(1.0, ds_MH))) : 1.0;

	const pkt = compute_5Packet_Physical_Swing(q_Ctx, rot_Cfg, calc_Cfg, debuffs, { is_Boss: targets <= 1, is_Ranged: false });
	const st_Targets = prof.strikethrough_Base ? Math.min(targets, 1.0 + Math.max(0, Number(rot_Cfg.strikethrough_Pct || 0)) / 100.0) : 1.0;
	const dod_Targets = targets > 1 ? Math.min(targets, 3.0) : 1.0;
	const swing_Dmg = pkt.total * ds_MH * oh_Mult * st_Targets;
	const avg_Step = step_Durs.reduce((a, b) => a + b, 0) / Math.max(1, step_Durs.length);

	return {
		label: "Auto (" + Math.round(60.0 / Math.max(0.2, avg_Step)) + " APM)",
		is_Ranged: false, burst_N: 1,
		step_Base_Sec: step_Durs,
		eff_Speed_Mult: eff_Speed_Mult,
		hb_Speed_Ratio: hb_Ratio,
		optimal_Reset_Step: Number(prof.optimal_Reset_Step || s_Ch.length),
		swing_Dmg: swing_Dmg,
		hits_Per_Swing: ds_MH * oh_Mult * st_Targets,
		pkt: pkt,
		dod_Mult: Math.max(1.0, dod_Targets / Math.max(1.0, st_Targets))
	};
}

// Pillar 2 & 4 Sub-Frame Discrete-Event Rotation Engine V2!
function run_Discrete_Rotation_Timeline_V2(eval_List, auto_Spec, horizon_Sec, fight_Style_Obj, is_Spell_Build, rot_Cfg, mantle_Spec, record_Log)
{
	const style_Obj = fight_Style_Obj || ROTATION_FIGHT_STYLES.turn_burn;
	const uptime_M = is_Spell_Build ? style_Obj.caster_Uptime : style_Obj.melee_Uptime;
	const weave_Mode = String((rot_Cfg && rot_Cfg.weaving_Mode) || "chain_reset");
	const f_Hit = weave_Mode === "hit_clip" ? Math.max(0.45, Math.min(1.0, Number(rot_Cfg.hit_Clip_Fraction || 0.60))) : 1.0;
	const suppress_Fixed_HB = Boolean(rot_Cfg && rot_Cfg.suppress_Fixed_On_HB);
	const hold_Adr = Boolean(rot_Cfg && rot_Cfg.hold_Adrenaline_For_Finisher);
	const dot_Ref_Win = Math.max(0.5, Number((rot_Cfg && rot_Cfg.dot_Refresh_Window_Sec) || 2.5));
	const multi_Elem_Weave = Boolean(rot_Cfg && rot_Cfg.multi_Elem_Mantle_Weave);

	// Resolve effective combo reset breakpoint (number of fast swings before inserting a chain-resetting strike)
	const chain_Len = (auto_Spec.step_Base_Sec && auto_Spec.step_Base_Sec.length) ? auto_Spec.step_Base_Sec.length : 1;
	let reset_Bp = 0;
	if(!is_Spell_Build && !auto_Spec.is_Ranged && chain_Len >= 3)
	{
		const bp_Cfg = String((rot_Cfg && rot_Cfg.reset_Breakpoint) || "auto");
		if(bp_Cfg === "off" || weave_Mode === "relaxed") { reset_Bp = 0; }
		else if(bp_Cfg === "auto") { reset_Bp = Math.min(chain_Len, Number(auto_Spec.optimal_Reset_Step || chain_Len)); }
		else { reset_Bp = Math.max(1, Math.min(chain_Len, Number(bp_Cfg) || 2)); }
		// Flat chains (e.g. THF [0.625,0.625,0.625,0.625]) have optimal_Reset_Step === 4 -> no need to hold strikes for step 2
		if(reset_Bp >= chain_Len && weave_Mode === "chain_reset") { reset_Bp = 0; }
	}

	const buffs = eval_List.filter(a => a.is_Buff);
	const actives = eval_List.filter(a => !a.is_Buff && !a.is_Heal && (a.dmg_Total > 0 || a.is_Adrenaline || a.uncovered_Debuff_Val > 0));

	const cd_Ready = Object.create(null);
	const grp_Ready = Object.create(null);
	const active_Persists = Object.create(null); // id -> { until, dps }
	const dot_Stacks = Object.create(null);      // id -> { stacks, max_Stacks, until, tick_DPS }
	const mantle_Ready = Object.create(null);    // elem_or_"global" -> time

	let haste_Until = 0;
	let power_Until = 0;
	let dod_Until = 0;
	let adrenaline_Loaded = false;
	let combo_Step = 0; // 0..chain_Len-1
	let last_Auto_Dur = 0;
	let last_Was_Auto = false;

	let t = 0.0;
	let total_Dmg = 0.0;
	let total_SP = 0.0;
	const pkt_Totals = { weapon: 0, sneak: 0, imbue: 0, on_Hit: 0, mantle: 0, spell: 0 };
	const suppressed_HB_Ids = new Set();
	const cast_Counts = Object.create(null);
	const log = record_Log ? [] : null;
	let chain_Resets_Count = 0;

	const accrue_Mantle = (elem_Key, hit_Packets, now_T) =>
	{
		if(!mantle_Spec || mantle_Spec.dmg <= 0) { return 0; }
		const key = mantle_Spec.per_Elem ? String(elem_Key || "fire").toLowerCase() : "global";
		const r_At = mantle_Ready[key] || 0;
		if(now_T < r_At) { return 0; }
		// Shiradi (0.1s ICD) can trigger multiple times on multi-hit packets (Magic Missiles / Scorching Ray / Manyshot / Dual Xbow!)
		const procs = (mantle_Spec.icd <= 0.15 && hit_Packets > 1) ? Math.min(hit_Packets, Math.max(1, Math.floor(0.45 / mantle_Spec.icd))) : 1;
		mantle_Ready[key] = now_T + mantle_Spec.icd;
		const md = mantle_Spec.dmg * procs;
		pkt_Totals.mantle += md;
		return md;
	};

	const accrue_Persists_And_DoTs = (t0, dt_Win) =>
	{
		let add = 0;
		const t1 = Math.min(horizon_Sec, t0 + dt_Win);
		const p_Keys = Object.keys(active_Persists);
		for(let pi = 0; pi < p_Keys.length; pi++)
		{
			const p_Obj = active_Persists[p_Keys[pi]];
			if(p_Obj.until > t0)
			{
				const ov = Math.max(0, Math.min(t1, p_Obj.until) - t0);
				add += p_Obj.dps * ov;
			}
		}
		const d_Keys = Object.keys(dot_Stacks);
		for(let di = 0; di < d_Keys.length; di++)
		{
			const d_Obj = dot_Stacks[d_Keys[di]];
			if(d_Obj.until > t0 && d_Obj.stacks > 0)
			{
				const ov = Math.max(0, Math.min(t1, d_Obj.until) - t0);
				add += d_Obj.tick_DPS * d_Obj.stacks * ov;
			}
			if(t1 >= d_Obj.until) { d_Obj.stacks = 0; }
		}
		pkt_Totals.spell += add;
		return add;
	};

	// Helper: effective auto-attack DPS at current time (including HB, Power Boost, Dance of Death, & current combo step)
	const cur_Auto_Step_Sec = (step_Idx, hb_On) =>
	{
		const base_S = auto_Spec.step_Base_Sec[step_Idx % chain_Len];
		return Math.max(0.22, base_S / (hb_On ? (auto_Spec.hb_Speed_Ratio || 1.24) : 1.0));
	};

	// Check if a finisher is in the kit for Adrenaline pairing
	const has_Adr_Finisher = actives.some(a => a.id === "atk_boulders_might" || a.id === "atk_quick_cutter" || a.id === "atk_great_cleave");

	let guard = 0;
	while(t < horizon_Sec && guard < 550)
	{
		guard++;
		const hb_On = t < haste_Until;
		const pow_On = t < power_Until;
		const dod_On = t < dod_Until;

		// 1. High-value buff ready? (Action Boost / Dance of Death)
		let picked = null;
		for(let i = 0; i < buffs.length; i++)
		{
			const b = buffs[i];
			const r_At = Math.max(cd_Ready[b.id] || 0, b.cd_Group ? (grp_Ready[b.cd_Group] || 0) : 0);
			if(t >= r_At) { picked = b; break; }
		}

		// 2. Otherwise pick highest dynamic marginal-DPS ready ability!
		if(!picked)
		{
			const next_Step_Sec = is_Spell_Build ? auto_Spec.swing_Sec : cur_Auto_Step_Sec(combo_Step, hb_On);
			const step0_Sec = is_Spell_Build ? auto_Spec.swing_Sec : cur_Auto_Step_Sec(0, hb_On);
			const auto_Cur_Swing_Dmg = auto_Spec.swing_Dmg * (pow_On ? 1.12 : 1.0) * (dod_On ? auto_Spec.dod_Mult : 1.0);
			const cur_Auto_DPS = auto_Cur_Swing_Dmg / Math.max(0.22, next_Step_Sec);

			// Calculate chain-reset time savings if we reset right now (skipping upcoming slow Hit 3/4 swing!)
			const reset_Time_Saved = (!is_Spell_Build && !auto_Spec.is_Ranged && next_Step_Sec > step0_Sec + 0.04)
				? (next_Step_Sec - step0_Sec) * 0.85
				: 0;
			const clip_Time_Saved = (!is_Spell_Build && weave_Mode === "hit_clip" && last_Was_Auto)
				? Math.min(0.26, last_Auto_Dur * (1.0 - f_Hit))
				: 0;

			// If in chain_reset mode with a slow tail (e.g. SWF/TWF/Staff after Hit 2, Wolf/Bear after Hit 3),
			// slightly prefer waiting until combo_Step >= reset_Bp for non-urgent normal strikes so they trigger the free chain reset!
			const at_Reset_Boundary = (reset_Bp === 0 || combo_Step >= reset_Bp);

			let best_Score = -1;
			for(let i = 0; i < actives.length; i++)
			{
				const a = actives[i];
				if(a.party_Dot_Skip) { continue; }
				const r_At = Math.max(cd_Ready[a.id] || 0, a.cd_Group ? (grp_Ready[a.cd_Group] || 0) : 0);
				if(t < r_At) { continue; }

				// Stacking DoT state check: ramp while < max_Stacks; once capped, HOLD until within refresh window!
				if(a.dot_Max_Stacks > 1)
				{
					const ds = dot_Stacks[a.id];
					if(ds && ds.stacks >= a.dot_Max_Stacks && ds.until > t + dot_Ref_Win) { continue; }
					// Don't bother starting a DoT with < 5s left in fight
					if((horizon_Sec - t) < 5.0 && (!ds || ds.stacks === 0)) { continue; }
				}
				else if(a.persist && active_Persists[a.id] && active_Persists[a.id].until > t + 1.5)
				{
					continue;
				}

				// Adrenaline pairing: if Adrenaline is loaded and hold_Adrenaline_For_Finisher is ON, fire finisher immediately!
				if(adrenaline_Loaded && hold_Adr && has_Adr_Finisher && (a.id === "atk_boulders_might" || a.id === "atk_quick_cutter" || a.id === "atk_great_cleave"))
				{
					picked = a;
					break;
				}

				if(is_Spell_Build)
				{
					let sc = a.dps_Cast;
					// Primal Avatar multi-element mantle bonus: strongly favor casting an element whose 5s mantle ICD is ready!
					if(multi_Elem_Weave && mantle_Spec && mantle_Spec.per_Elem && a.elem)
					{
						if(t >= (mantle_Ready[a.elem] || 0)) { sc += mantle_Spec.dmg / Math.max(0.4, a.cast_Sec); }
					}
					// Prioritize refreshing an about-to-expire max-stack DoT!
					if(a.dot_Max_Stacks > 1 && dot_Stacks[a.id] && dot_Stacks[a.id].stacks >= 2 && (dot_Stacks[a.id].until - t) <= dot_Ref_Win + 0.6)
					{
						sc *= 1.65;
					}
					if(sc > best_Score) { best_Score = sc; picked = a; }
				}
				else
				{
					// Physical strike dynamic execution time (HB speeds up Scaled actions, NOT Fixed-Speed actions!)
					const exec_Sec = a.is_Adrenaline
						? a.cast_Sec
						: (a.is_Fixed_Spd ? a.cast_Sec : Math.max(0.24, a.cast_Sec / (hb_On ? (auto_Spec.hb_Speed_Ratio || 1.24) : 1.0)));

					const eff_Exec = Math.max(0.18, exec_Sec - clip_Time_Saved - (a.resets_Chain ? reset_Time_Saved : 0));
					const debuff_Bonus_Dmg = (a.uncovered_Debuff_Val > 0 && (horizon_Sec - t) >= 4.0)
						? (cur_Auto_DPS * a.uncovered_Debuff_Val * Math.min(12.0, horizon_Sec - t))
						: 0;
					const eff_DPS = ((a.burst_Dmg || a.dmg_Total) * (pow_On ? 1.12 : 1.0) + debuff_Bonus_Dmg) / eff_Exec;

					// Dynamic Fixed-Speed Trap Gate during Haste Boost!
					if(hb_On && a.is_Fixed_Spd && suppress_Fixed_HB && !a.is_Adrenaline && eff_DPS < cur_Auto_DPS * 1.04)
					{
						suppressed_HB_Ids.add(a.id);
						continue;
					}
					// In Chain-Reset Weaving mode, hold modest non-urgent strikes until the optimal reset breakpoint (H2 / H3)
					if(weave_Mode === "chain_reset" && !at_Reset_Boundary && !a.is_Adrenaline && a.uncovered_Debuff_Val <= 0 && eff_DPS < cur_Auto_DPS * 1.38)
					{
						continue;
					}
					// Only weave strike if its effective marginal DPS beats current Auto-Attack!
					if(!a.is_Adrenaline && eff_DPS < cur_Auto_DPS * 0.97) { continue; }
					if(eff_DPS > best_Score) { best_Score = eff_DPS; picked = a; }
				}
			}

			// Optional 0-damage 0.20s instant chain reset at slow tail breakpoint (when user enables allow_Zero_Dmg_Reset)
			if(!picked && !is_Spell_Build && !auto_Spec.is_Ranged && rot_Cfg && rot_Cfg.allow_Zero_Dmg_Reset && reset_Bp > 0 && combo_Step >= reset_Bp)
			{
				const clip_Save = (weave_Mode === "hit_clip" && last_Was_Auto) ? Math.min(0.24, last_Auto_Dur * (1.0 - f_Hit)) : 0;
				const net_Reset_Cost = Math.max(0.05, 0.20 - clip_Save);
				if(reset_Time_Saved > net_Reset_Cost * 1.05)
				{
					const dt_R = Math.min(net_Reset_Cost, horizon_Sec - t);
					total_Dmg += accrue_Persists_And_DoTs(t, dt_R);
					if(log && t < 25.0) { log.push({ t: Number(t.toFixed(2)), dur: Number(dt_R.toFixed(2)), name: "Chain Reset", kind: "buff", dmg: 0, sp: 0 }); }
					t += dt_R;
					combo_Step = 0;
					last_Was_Auto = false;
					chain_Resets_Count++;
					continue;
				}
			}
		}

		let dt = 0.60;
		let ev_Dmg = 0;
		let ev_SP = 0;
		let ev_Name = "Auto-Attack";
		let ev_Kind = "auto";

		if(picked)
		{
			const clip_Back = (!is_Spell_Build && weave_Mode === "hit_clip" && last_Was_Auto && picked.resets_Chain !== false)
				? Math.min(0.26, last_Auto_Dur * (1.0 - f_Hit))
				: 0;
			const raw_Exec = picked.is_Buff || picked.is_Adrenaline || is_Spell_Build || picked.is_Fixed_Spd
				? picked.cast_Sec
				: Math.max(0.24, picked.cast_Sec / (hb_On ? (auto_Spec.hb_Speed_Ratio || 1.24) : 1.0));
			dt = Math.max(0.16, raw_Exec - clip_Back);
			const eff_Dt = Math.min(dt, horizon_Sec - t);

			cd_Ready[picked.id] = t + picked.cd_Sec;
			if(picked.cd_Group) { grp_Ready[picked.cd_Group] = t + picked.cd_Sec; }
			ev_SP = picked.sp_Cost;
			ev_Name = picked.name;
			cast_Counts[picked.id] = (cast_Counts[picked.id] || 0) + 1;

			if(picked.is_Buff)
			{
				ev_Kind = "buff";
				if(picked.atk_Spd_Bonus > 0) { haste_Until = t + picked.dur; }
				if(picked.power_Bonus > 0) { power_Until = t + picked.dur; }
				if(picked.st_Bonus > 0) { dod_Until = t + picked.dur; }
			}
			else if(picked.is_Adrenaline)
			{
				ev_Kind = "buff";
				adrenaline_Loaded = true;
			}
			else
			{
				ev_Kind = picked.persist ? "persist" : (picked.aoe ? "aoe" : "single");
				const pow_M = pow_On ? 1.12 : 1.0;
				const adr_M = adrenaline_Loaded ? 2.15 : 1.0;
				if(adrenaline_Loaded && !is_Spell_Build) { adrenaline_Loaded = false; }
				ev_Dmg = (picked.burst_Dmg || picked.dmg_Total) * pow_M * adr_M * uptime_M;

				// Track 5-packet breakdown
				if(is_Spell_Build)
				{
					pkt_Totals.spell += ev_Dmg;
				}
				else if(picked.pkt_Shares)
				{
					pkt_Totals.weapon += ev_Dmg * picked.pkt_Shares.weapon;
					pkt_Totals.sneak  += ev_Dmg * picked.pkt_Shares.sneak;
					pkt_Totals.imbue  += ev_Dmg * picked.pkt_Shares.imbue;
					pkt_Totals.on_Hit += ev_Dmg * picked.pkt_Shares.on_Hit;
				}
				else { pkt_Totals.weapon += ev_Dmg; }

				// Mantle proc check!
				ev_Dmg += accrue_Mantle(picked.elem || rot_Cfg.imbue_Elem || "fire", Math.max(1, Number(picked.hits || 1)), t);

				if(picked.dot_Max_Stacks > 1 && picked.persist_DPS > 0)
				{
					const prev_D = dot_Stacks[picked.id] || { stacks: 0, max_Stacks: picked.dot_Max_Stacks, until: 0, tick_DPS: picked.persist_DPS };
					const new_Stk = (prev_D.until > t) ? Math.min(picked.dot_Max_Stacks, prev_D.stacks + 1) : 1;
					dot_Stacks[picked.id] = { stacks: new_Stk, max_Stacks: picked.dot_Max_Stacks, until: t + picked.dot_Dur_Sec, tick_DPS: picked.persist_DPS * pow_M };
				}
				else if(picked.persist && picked.persist_DPS > 0)
				{
					active_Persists[picked.id] = { until: t + picked.persist_Dur, dps: picked.persist_DPS * pow_M };
				}
			}

			if(!is_Spell_Build && picked.resets_Chain !== false)
			{
				if(combo_Step > 0) { chain_Resets_Count++; }
				combo_Step = 0;
			}
			last_Was_Auto = false;

			const persist_Add = accrue_Persists_And_DoTs(t, eff_Dt);
			total_Dmg += ev_Dmg + persist_Add;
			total_SP += ev_SP;
			if(log && t < 25.0)
			{
				log.push({ t: Number(t.toFixed(2)), dur: Number(eff_Dt.toFixed(2)), name: ev_Name, kind: ev_Kind, dmg: Math.round(ev_Dmg), sp: ev_SP, reset: (!is_Spell_Build && picked.resets_Chain !== false) });
			}
			t += dt;
		}
		else
		{
			// Auto-Attack / Filler Swing at EXACT current combo_Step!
			const pow_M = pow_On ? 1.12 : 1.0;
			const dod_M = dod_On ? auto_Spec.dod_Mult : 1.0;
			const adr_M = (adrenaline_Loaded && !is_Spell_Build) ? 2.15 : 1.0;
			if(adrenaline_Loaded && !is_Spell_Build) { adrenaline_Loaded = false; }

			dt = is_Spell_Build ? Math.max(0.32, auto_Spec.swing_Sec) : cur_Auto_Step_Sec(combo_Step, hb_On);
			const eff_Dt = Math.min(dt, horizon_Sec - t);
			ev_Dmg = auto_Spec.swing_Dmg * pow_M * dod_M * adr_M * (eff_Dt / dt) * uptime_M;
			ev_Name = is_Spell_Build ? auto_Spec.label : ("H" + (combo_Step + 1) + " Auto");

			if(is_Spell_Build)
			{
				pkt_Totals.spell += ev_Dmg;
			}
			else if(auto_Spec.pkt && auto_Spec.pkt.total > 0)
			{
				const pt = auto_Spec.pkt.total;
				pkt_Totals.weapon += ev_Dmg * (auto_Spec.pkt.weapon / pt);
				pkt_Totals.sneak  += ev_Dmg * (auto_Spec.pkt.sneak  / pt);
				pkt_Totals.imbue  += ev_Dmg * (auto_Spec.pkt.imbue  / pt);
				pkt_Totals.on_Hit += ev_Dmg * (auto_Spec.pkt.on_Hit / pt);
			}
			else { pkt_Totals.weapon += ev_Dmg; }

			ev_Dmg += accrue_Mantle(is_Spell_Build ? (rot_Cfg.imbue_Elem || "fire") : (rot_Cfg.imbue_Elem || "fire"), Math.max(1, Math.round(auto_Spec.hits_Per_Swing || 1)), t);

			const persist_Add = accrue_Persists_And_DoTs(t, eff_Dt);
			total_Dmg += ev_Dmg + persist_Add;
			if(log && t < 25.0)
			{
				log.push({ t: Number(t.toFixed(2)), dur: Number(eff_Dt.toFixed(2)), name: ev_Name, kind: "auto", dmg: Math.round(ev_Dmg), sp: 0 });
			}
			last_Auto_Dur = dt;
			last_Was_Auto = true;
			if(!is_Spell_Build) { combo_Step = (combo_Step + 1) % chain_Len; }
			t += dt;
		}
	}

	const dps = total_Dmg / Math.max(1, horizon_Sec);
	const sp_Sec = total_SP / Math.max(1, horizon_Sec);
	return {
		dps: dps, sp_Sec: sp_Sec, total_Dmg: total_Dmg, total_SP: total_SP,
		pkt_Totals: pkt_Totals, log: log || [], cast_Counts: cast_Counts,
		suppressed_HB_Ids: Array.from(suppressed_HB_Ids), chain_Resets_Count: chain_Resets_Count
	};
}

function simulate_Ability_Rotation(row, rot_Opt, calc_Opt, sim_Flags)
{
	const rot_Cfg = rot_Opt || ddo_Rotation_State;
	const calc_Cfg = calc_Opt || (typeof combat_Calc_State !== "undefined" ? combat_Calc_State : {});
	const flags = sim_Flags || {};
	if(typeof DDO_CORE_ABILITIES === "undefined") { return null; }

	const q_Ctx = _build_Quest_Context_For_Rotation(row, rot_Cfg, calc_Cfg);
	const is_Spell_Build = (calc_Cfg.mode === "spell");
	const ab_Objs = [];
	const ids = Array.isArray(rot_Cfg.abilities) ? rot_Cfg.abilities : [];
	for(let i = 0; i < ids.length; i++)
	{
		if(DDO_CORE_ABILITIES[ids[i]]) { ab_Objs.push(DDO_CORE_ABILITIES[ids[i]]); }
	}
	const bar_Debuffs = _get_Bar_Debuff_Set(ab_Objs);
	const trash_Wt = (typeof ddo_Party_Debuff_State !== "undefined" && Number.isFinite(Number(ddo_Party_Debuff_State.trash_Weight_Pct)))
		? (Math.max(0, Math.min(100, Number(ddo_Party_Debuff_State.trash_Weight_Pct))) / 100.0)
		: 0.70;
	const boss_Wt = 1.0 - trash_Wt;

	const eval_Scenario = (policy_Key, style_Key, weave_Override, want_Log, debuff_Opts_Extra) =>
	{
		const st_Obj = ROTATION_FIGHT_STYLES[style_Key] || ROTATION_FIGHT_STYLES.turn_burn;
		const eff_Rot = weave_Override ? Object.assign({}, rot_Cfg, { weaving_Mode: weave_Override }) : rot_Cfg;
		const est_Hit_Rate = is_Spell_Build ? 2.2 : Math.max(1.5, Number(calc_Cfg.attacks_Sec || 2.8) * (typeof calc_Effective_DS_Mult === "function" ? calc_Effective_DS_Mult(calc_Cfg.ds_Pct || 40) : 1.4));
		const boss_Horiz = Number(eff_Rot.boss_TTK_Override || 0) > 0 ? Number(eff_Rot.boss_TTK_Override) : 60.0;

		const db_Trash = (typeof compute_Effective_Debuff_Modifiers === "function")
			? compute_Effective_Debuff_Modifiers(false, Object.assign({ hit_Rate_Sec: est_Hit_Rate, fight_Sec: 6.0, bar_Debuffs: bar_Debuffs }, debuff_Opts_Extra || {}))
			: { prr_Delta: 0, mrr_Delta: 0, fort_Delta: 0, vuln_Mult: 1, elem_Vuln_Mult: 1, phys_Vuln_Mult: 1, light_Vuln_Mult: 1, strips_Immunity: false, elem_Strip_Bonus_Mult: 1, sneak_Uptime: 0, helpless_Uptime: 0, shared_Dot_Uptime: 0, channel_Detail: {} };
		const db_Boss = (typeof compute_Effective_Debuff_Modifiers === "function")
			? compute_Effective_Debuff_Modifiers(true, Object.assign({ hit_Rate_Sec: est_Hit_Rate, fight_Sec: boss_Horiz, bar_Debuffs: bar_Debuffs }, debuff_Opts_Extra || {}))
			: { prr_Delta: 0, mrr_Delta: 0, fort_Delta: 0, vuln_Mult: 1, elem_Vuln_Mult: 1, phys_Vuln_Mult: 1, light_Vuln_Mult: 1, strips_Immunity: false, elem_Strip_Bonus_Mult: 1, sneak_Uptime: 0, helpless_Uptime: 0, shared_Dot_Uptime: 0, channel_Detail: {} };

		const w_Style = calc_Cfg.weapon_Style || "thf_sword";
		const auto_Trash = is_Spell_Build ? null : _build_Physical_Chain_Spec(w_Style, eff_Rot, calc_Cfg, st_Obj, q_Ctx, db_Trash, q_Ctx.pack_Size);
		const auto_Boss  = is_Spell_Build ? null : _build_Physical_Chain_Spec(w_Style, eff_Rot, calc_Cfg, st_Obj, q_Ctx, db_Boss, 1);
		const spd_Mult_Ref = auto_Trash ? auto_Trash.eff_Speed_Mult : 1.0;

		const trash_Eval = ab_Objs.map(ab => evaluate_Single_Ability_Against_Roster(ab, q_Ctx, eff_Rot, calc_Cfg, policy_Key, st_Obj, q_Ctx.pack_Size, db_Trash, spd_Mult_Ref));
		const boss_Eval  = ab_Objs.map(ab => evaluate_Single_Ability_Against_Roster(ab, q_Ctx, eff_Rot, calc_Cfg, policy_Key, st_Obj, 1, db_Boss, spd_Mult_Ref));

		const build_Spell_Auto = (eval_Arr, targets, db_Use) =>
		{
			const zero_Sp = eval_Arr.find(a => !a.is_Buff && !a.is_Heal && a.sp_Cost === 0 && a.dmg_Total > 0);
			if(zero_Sp) { return { label: zero_Sp.name, swing_Sec: zero_Sp.cast_Sec, swing_Dmg: zero_Sp.burst_Dmg || zero_Sp.dmg_Total, dps: zero_Sp.dps_Cast, dod_Mult: 1.0, hits_Per_Swing: zero_Sp.hits || 1 }; }
			const fb_Ab = DDO_CORE_ABILITIES.sla_cantrip_bolt || { id: "sla_cantrip_bolt", name: "Cantrip Bolt", cat: "sla_nuke", elem: calc_Cfg.elem || "fire", lvl: 1, sp: 0, cd: 1.2, cast_Spd: 1.5, mcl: 34, save: "None", save_Res: "None", aoe: false, base_Avg: 0, per_CL: 4.5, sp_Mult: 0.75, metas: "Q", free_Meta: true };
			const fb_Ev = evaluate_Single_Ability_Against_Roster(fb_Ab, q_Ctx, eff_Rot, calc_Cfg, policy_Key, st_Obj, targets, db_Use, 1.0);
			return { label: "Cantrip Filler", swing_Sec: fb_Ev.cast_Sec, swing_Dmg: fb_Ev.dmg_Total, dps: fb_Ev.dps_Cast, dod_Mult: 1.0, hits_Per_Swing: 1 };
		};

		const m_Trash = _compute_Mantle_Proc_Dmg(eff_Rot, calc_Cfg, q_Ctx, db_Trash, is_Spell_Build);
		const m_Boss  = _compute_Mantle_Proc_Dmg(eff_Rot, calc_Cfg, q_Ctx, db_Boss,  is_Spell_Build);

		const trash_Run = run_Discrete_Rotation_Timeline_V2(trash_Eval, is_Spell_Build ? build_Spell_Auto(trash_Eval, q_Ctx.pack_Size, db_Trash) : auto_Trash, 25.0, st_Obj, is_Spell_Build, eff_Rot, m_Trash, want_Log);
		const boss_Run  = run_Discrete_Rotation_Timeline_V2(boss_Eval,  is_Spell_Build ? build_Spell_Auto(boss_Eval, 1, db_Boss) : auto_Boss, boss_Horiz, st_Obj, is_Spell_Build, eff_Rot, m_Boss, false);

		const eff_Packs = Math.max(1, q_Ctx.pack_Count * st_Obj.pack_Skip_Mult);
		const pack_HP_Total = q_Ctx.avg_HP * q_Ctx.pack_Size;
		const pack_TTK = Math.max(1.8, Math.min(90, pack_HP_Total / Math.max(1, trash_Run.dps)));
		const boss_HP_Total = q_Ctx.avg_HP * (q_Ctx.is_Raid ? 28.0 : 5.5);
		const boss_TTK = Number(eff_Rot.boss_TTK_Override || 0) > 0
			? Number(eff_Rot.boss_TTK_Override)
			: Math.max(3.0, Math.min(240, boss_HP_Total / Math.max(1, boss_Run.dps)));

		const raw_Combat_Sec = eff_Packs * pack_TTK + q_Ctx.boss_Count * boss_TTK;
		const quest_SP_Spent = Math.round(eff_Packs * pack_TTK * trash_Run.sp_Sec + q_Ctx.boss_Count * boss_TTK * boss_Run.sp_Sec);
		const max_SP = Math.max(0, Number(eff_Rot.max_SP || 2400));
		const shrines_Needed = (is_Spell_Build && max_SP > 0 && quest_SP_Spent > max_SP)
			? Math.ceil((quest_SP_Spent - max_SP) / Math.max(200, max_SP * 0.90))
			: 0;
		const shrine_Sec = shrines_Needed * 18.0;
		const net_Combat_Sec = Math.round(raw_Combat_Sec + shrine_Sec);
		const sustained_DPS = Math.round(trash_Run.dps * trash_Wt + boss_Run.dps * boss_Wt);

		// Combine 5-Packet breakdown percentages across Trash & Boss blend
		const pt = trash_Run.pkt_Totals, pb = boss_Run.pkt_Totals;
		const sum_T = Math.max(1, pt.weapon + pt.sneak + pt.imbue + pt.on_Hit + pt.mantle + pt.spell);
		const sum_B = Math.max(1, pb.weapon + pb.sneak + pb.imbue + pb.on_Hit + pb.mantle + pb.spell);
		const pkt_Pct = {
			weapon: Math.round(((pt.weapon / sum_T) * trash_Wt + (pb.weapon / sum_B) * boss_Wt) * 100),
			sneak:  Math.round(((pt.sneak  / sum_T) * trash_Wt + (pb.sneak  / sum_B) * boss_Wt) * 100),
			imbue:  Math.round(((pt.imbue  / sum_T) * trash_Wt + (pb.imbue  / sum_B) * boss_Wt) * 100),
			on_Hit: Math.round(((pt.on_Hit / sum_T) * trash_Wt + (pb.on_Hit / sum_B) * boss_Wt) * 100),
			mantle: Math.round(((pt.mantle / sum_T) * trash_Wt + (pb.mantle / sum_B) * boss_Wt) * 100),
			spell:  Math.round(((pt.spell  / sum_T) * trash_Wt + (pb.spell  / sum_B) * boss_Wt) * 100)
		};

		const reaper_In_M = q_Ctx.r_Ch ? Number(q_Ctx.r_Ch.monsterDmg || 1.0) : 1.0;
		const style_Threat = st_Obj.incoming_Mult * Math.pow(reaper_In_M, 0.45);
		const risk_Tag = style_Threat <= 0.85 ? "Low" : (style_Threat <= 1.25 ? "Moderate" : (style_Threat <= 1.85 ? "High" : "Extreme"));
		const risk_Color = style_Threat <= 0.85 ? "#4ade80" : (style_Threat <= 1.25 ? "#38bdf8" : (style_Threat <= 1.85 ? "#fbbf24" : "#f87171"));

		return {
			policy_Key: policy_Key,
			style_Key: style_Key,
			weaving_Mode: eff_Rot.weaving_Mode,
			trash_DPS: Math.round(trash_Run.dps),
			boss_DPS: Math.round(boss_Run.dps),
			sustained_DPS: sustained_DPS,
			sp_Per_Sec: Number(((trash_Run.sp_Sec * trash_Wt + boss_Run.sp_Sec * boss_Wt)).toFixed(1)),
			quest_SP_Spent: quest_SP_Spent,
			shrines_Needed: shrines_Needed,
			shrine_Sec: Math.round(shrine_Sec),
			raw_Combat_Sec: Math.round(raw_Combat_Sec),
			net_Combat_Sec: net_Combat_Sec,
			pack_TTK: Number(pack_TTK.toFixed(1)),
			boss_TTK: Number(boss_TTK.toFixed(1)),
			risk_Tag: risk_Tag,
			risk_Color: risk_Color,
			pkt_Pct: pkt_Pct,
			db_Trash: db_Trash,
			db_Boss: db_Boss,
			suppressed_HB_Ids: Array.from(new Set(trash_Run.suppressed_HB_Ids.concat(boss_Run.suppressed_HB_Ids))),
			chain_Resets_Count: trash_Run.chain_Resets_Count,
			trash_Eval: trash_Eval,
			boss_Eval: boss_Eval,
			timeline_Log: trash_Run.log
		};
	};

	const active_Res = eval_Scenario(rot_Cfg.meta_Policy, rot_Cfg.fight_Style, null, !flags.fast_Only, flags.debuff_Opts_Extra);
	if(flags.fast_Only)
	{
		return { q_Ctx: q_Ctx, is_Spell_Build: is_Spell_Build, active: active_Res, sustained_DPS: active_Res.sustained_DPS };
	}

	// Side-by-side 3 Weaving Modes comparison (Physical builds!)
	const weave_Compare = !is_Spell_Build
		? ["relaxed", "chain_reset", "hit_clip"].map(wm => eval_Scenario(rot_Cfg.meta_Policy, rot_Cfg.fight_Style, wm, false))
		: [];

	const policy_Compare = ["full", "smart", "conserve"].map(pk => eval_Scenario(pk, rot_Cfg.fight_Style, null, false));
	let best_Policy = policy_Compare[0];
	for(let i = 1; i < policy_Compare.length; i++)
	{
		if(policy_Compare[i].net_Combat_Sec < best_Policy.net_Combat_Sec) { best_Policy = policy_Compare[i]; }
	}

	const style_Compare = ["zerg", "kite_chord", "turn_burn", "facetank"].map(sk => eval_Scenario(rot_Cfg.meta_Policy, sk, null, false));
	let best_Style = style_Compare[0];
	for(let i = 1; i < style_Compare.length; i++)
	{
		if(style_Compare[i].net_Combat_Sec < best_Style.net_Combat_Sec) { best_Style = style_Compare[i]; }
	}

	const reaper_Out_Scalar = q_Ctx.r_Ch
		? Number(is_Spell_Build ? q_Ctx.r_Ch.spellDmg : ((calc_Cfg.weapon_Style === "bow" || String(calc_Cfg.weapon_Style || "").startsWith("xbow") || calc_Cfg.weapon_Style === "thrown") ? q_Ctx.r_Ch.rangedDmg : q_Ctx.r_Ch.meleeDmg))
		: 1.0;

	const result = {
		q_Ctx: q_Ctx,
		is_Spell_Build: is_Spell_Build,
		reaper_Out_Scalar: reaper_Out_Scalar,
		active: active_Res,
		sustained_DPS: active_Res.sustained_DPS,
		weave_Compare: weave_Compare,
		policy_Compare: policy_Compare,
		best_Policy: best_Policy,
		style_Compare: style_Compare,
		best_Style: best_Style
	};
	_last_Rotation_Sim_Result = result;
	return result;
}

/* ---------- Pillar 1.2 & Phase 4: Finite-Difference Marginal Stat Sensitivity & Debuff Value ---------- */

function compute_Rotation_Marginal_Sensitivity(row, base_Sim, rot_Opt, calc_Opt)
{
	const rot_Cfg = rot_Opt || ddo_Rotation_State;
	const calc_Cfg = calc_Opt || (typeof combat_Calc_State !== "undefined" ? combat_Calc_State : {});
	const sim0 = base_Sim || simulate_Ability_Rotation(row, rot_Cfg, calc_Cfg, { fast_Only: true });
	if(!sim0 || !sim0.active || sim0.sustained_DPS <= 0) { return null; }

	const base_DPS = Math.max(1, Number(sim0.sustained_DPS));
	const base_Trash = Math.max(1, Number(sim0.active.trash_DPS));
	const base_Boss = Math.max(1, Number(sim0.active.boss_DPS));
	const is_Spell = sim0.is_Spell_Build;
	const is_Ranged = (calc_Cfg.weapon_Style === "bow" || String(calc_Cfg.weapon_Style || "").startsWith("xbow") || calc_Cfg.weapon_Style === "thrown");

	const eval_Delta = (r_Mod, c_Mod, db_Extra) =>
	{
		const r2 = r_Mod ? Object.assign({}, rot_Cfg, r_Mod) : rot_Cfg;
		const c2 = c_Mod ? Object.assign({}, calc_Cfg, c_Mod) : calc_Cfg;
		const s2 = simulate_Ability_Rotation(row, r2, c2, { fast_Only: true, debuff_Opts_Extra: db_Extra });
		if(!s2 || !s2.active) { return { pct: 0, trash_Pct: 0, boss_Pct: 0 }; }
		return {
			pct: Number((((s2.sustained_DPS - base_DPS) / base_DPS) * 100.0).toFixed(2)),
			trash_Pct: Number((((s2.active.trash_DPS - base_Trash) / base_Trash) * 100.0).toFixed(2)),
			boss_Pct: Number((((s2.active.boss_DPS - base_Boss) / base_Boss) * 100.0).toFixed(2))
		};
	};

	const stat_Probes = is_Spell
		? [
			{ stat_Key: "spell_power", label: "+20 Spell Power",   step: 20, d: eval_Delta(null, { power: Number(calc_Cfg.power || 340) + 20 }) },
			{ stat_Key: "spell_lore",  label: "+5% Spell Lore",    step: 5,  d: eval_Delta(null, { spell_Crit_Pct: Math.min(100, Number(calc_Cfg.spell_Crit_Pct || 38) + 5) }) },
			{ stat_Key: "spell_dc",    label: "+2 Spell DC",       step: 2,  d: eval_Delta({ spell_DC: Number(rot_Cfg.spell_DC || 52) + 2 }, null) },
			{ stat_Key: "helpless_dmg",label: "+15% Helpless Dmg", step: 15, d: eval_Delta({ helpless_Bonus_Pct: Number(rot_Cfg.helpless_Bonus_Pct || 0) + 15 }, null) }
		]
		: [
			{ stat_Key: is_Ranged ? "ranged_power" : "melee_power", label: is_Ranged ? "+10 Ranged Power" : "+10 Melee Power", step: 10, d: eval_Delta(null, { power: Number(calc_Cfg.power || 90) + 10 }) },
			{ stat_Key: is_Ranged ? "doubleshot" : "doublestrike",  label: is_Ranged ? "+10% Doubleshot" : "+10% Doublestrike", step: 10, d: eval_Delta(null, { ds_Pct: Number(calc_Cfg.ds_Pct || 50) + 10 }) },
			{ stat_Key: "deadly",       label: "+5 Deadly",          step: 5,  d: eval_Delta({ flat_Phys_Dmg: Number(rot_Cfg.flat_Phys_Dmg || 55) + 5 }, { base_Dmg: Number(calc_Cfg.base_Dmg || 50) + 5 }) },
			{ stat_Key: "seeker",       label: "+10 Seeker",         step: 10, d: eval_Delta({ seeker: Number(rot_Cfg.seeker || 10) + 10 }, null) },
			{ stat_Key: "armor_pierce", label: "+10% Armor-Piercing",step: 10, d: eval_Delta(null, { fort_Bypass: Number(calc_Cfg.fort_Bypass || 35) + 10 }) },
			{ stat_Key: "deception",    label: "+2 SA Dice (+6 SA)", step: 6,  d: eval_Delta({ sa_Dice: Number(rot_Cfg.sa_Dice || 4) + 2, sa_Flat: Number(rot_Cfg.sa_Flat || 8) + 6 }, null) },
			{ stat_Key: "imbue_dice",   label: "+2 Imbue Dice",      step: 2,  d: eval_Delta({ imbue_Dice: Number(rot_Cfg.imbue_Dice || 4) + 2 }, null) },
			{ stat_Key: "speed",        label: "+5% Attack Speed",   step: 5,  d: eval_Delta(null, { enh_Spd_Pct: Number(calc_Cfg.enh_Spd_Pct || 15) + 5 }) }
		];

	// Evaluate exact marginal +% DPS of adding each major gear/dino/filigree debuff channel!
	const debuff_Probe_Ids = ["dust", "ash", "ooze", "shattered_device", "vulnerable", "elem_vuln", "armor_destruction", "improved_sunder", "jade_strike", "sneak_enable", "elem_strip"];
	const debuff_Values = [];
	const ch_State = (typeof ddo_Party_Debuff_State !== "undefined" && ddo_Party_Debuff_State.channels) ? ddo_Party_Debuff_State.channels : {};
	for(let i = 0; i < debuff_Probe_Ids.length; i++)
	{
		const cid = debuff_Probe_Ids[i];
		const def = (typeof DDO_SHARED_DEBUFF_CHANNEL_MAP !== "undefined") ? DDO_SHARED_DEBUFF_CHANNEL_MAP.get(cid) : null;
		if(!def) { continue; }
		const rec = ch_State[cid] || {};
		const already_Self = Boolean(rec.self_Applies || rec.gear_Detected);
		const d_Add = already_Self ? { pct: 0, trash_Pct: 0, boss_Pct: 0 } : eval_Delta(null, null, { extra_Self_Channels: [cid] });
		const d_Loss = already_Self ? eval_Delta(null, null, { ignore_Self_Channels: new Set([cid]) }) : { pct: 0, trash_Pct: 0, boss_Pct: 0 };
		debuff_Values.push({
			id: cid,
			label: def.short || def.label,
			collisions: def.collisions || "",
			already_Self: already_Self,
			party_Trash_Pct: Number(rec.party_Trash_Pct || 0),
			party_Boss_Pct: Number(rec.party_Boss_Pct || 0),
			gain_Pct: already_Self ? Number((-d_Loss.pct).toFixed(2)) : d_Add.pct,
			trash_Gain_Pct: already_Self ? Number((-d_Loss.trash_Pct).toFixed(2)) : d_Add.trash_Pct,
			boss_Gain_Pct: already_Self ? Number((-d_Loss.boss_Pct).toFixed(2)) : d_Add.boss_Pct
		});
	}
	debuff_Values.sort((a, b) => b.gain_Pct - a.gain_Pct);

	// Convert per-unit % DPS sensitivities into normalized Gear Planner stat weights!
	const gear_Stat_Scale_Map = Object.create(null);
	for(let i = 0; i < stat_Probes.length; i++)
	{
		const sp = stat_Probes[i];
		const per_1_Pct = Math.max(0, Number(sp.d.pct || 0)) / Math.max(1, Number(sp.step || 1));
		// Normalize so +1% DPS maps cleanly to ~22 gear planner points (matching Fort/PRR/Set bonus scale!)
		gear_Stat_Scale_Map[sp.stat_Key] = Number((per_1_Pct * 22.0).toFixed(3));
	}

	const out = {
		quest_Name: sim0.q_Ctx.quest_Name,
		base_DPS: base_DPS,
		stat_Probes: stat_Probes.sort((a, b) => b.d.pct - a.d.pct),
		debuff_Values: debuff_Values,
		gear_Stat_Scale_Map: gear_Stat_Scale_Map,
		eff_Boss_Fort_Left: sim0.active.db_Boss ? Math.max(0, Math.round((sim0.q_Ctx.avg_Fort + 30) + Number(sim0.active.db_Boss.fort_Delta || 0) - Number(calc_Cfg.fort_Bypass || 0))) : 0
	};
	_last_Rotation_Sensitivity = out;
	return out;
}

function get_Live_Rotation_Weights_For_Gear_Planner()
{
	return _last_Rotation_Sensitivity;
}

/* ---------- Library Table Helper & Full V2 UI Renderer ---------- */

function _build_Rotation_Library_Rows_HTML(search_Term, cat_Filter)
{
	if(typeof DDO_CORE_ABILITIES === "undefined") { return { html: "", shown: 0, total: 0, all_Count: 0 }; }
	const q_Term = String(search_Term || "").trim().toLowerCase();
	const cat_F = String(cat_Filter || "all");
	const active_Set = new Set(ddo_Rotation_State.abilities || []);
	const all_Abs = Object.keys(DDO_CORE_ABILITIES).map(k => DDO_CORE_ABILITIES[k]);
	const filtered = all_Abs.filter(a =>
	{
		if(cat_F !== "all" && a.cat !== cat_F) { return false; }
		if(!q_Term) { return true; }
		return String(a.name || "").toLowerCase().includes(q_Term)
			|| String(a.elem || "").toLowerCase().includes(q_Term)
			|| (Array.isArray(a.classes) && a.classes.join(" ").toLowerCase().includes(q_Term))
			|| String(a.desc || "").toLowerCase().includes(q_Term);
	}).sort((a, b) => (active_Set.has(b.id) ? 1 : 0) - (active_Set.has(a.id) ? 1 : 0) || Number(b.per_CL || 0) - Number(a.per_CL || 0) || a.name.localeCompare(b.name));

	const shown = Math.min(60, filtered.length);
	const html = filtered.slice(0, 60).map(a =>
	{
		const on = active_Set.has(a.id);
		const dmg_Txt = a.per_CL ? (a.per_CL + "/CL" + (a.hits > 1 ? ("×" + a.hits) : "")) : (a.base_Avg ? (a.base_Avg + " base") : (a.dmg_Bonus_Pct ? ("+" + Math.round(a.dmg_Bonus_Pct * 100) + "%") : a.cat));
		const spd_Badge = a.speed_Prop === "fixed" ? " <span class = \"rot_Fixed_Tag\" title = \"Fixed animation speed — does not speed up with BAB/Haste/SWF/Haste Boost\">Fixed</span>" : "";
		const st_Badge = a.allows_ST ? " <span class = \"rot_Meta_Tag\">ST</span>" : "";
		return "<tr>"
			+ "<td><button type = \"button\" class = \"inline_Small_Button" + (on ? " primary_Action_Btn" : "") + "\" onclick = \"toggle_Rotation_Ability('" + a.id + "')\">" + (on ? "✓ Equipped" : "+ Add") + "</button></td>"
			+ "<td><strong>" + escape_HTML_Attribute(a.name) + "</strong>" + (a.aoe ? " <span class = \"rot_Meta_Tag\">AoE</span>" : "") + (a.chord_Kite ? " <span class = \"rot_Meta_Tag\">Chord</span>" : "") + st_Badge + spd_Badge + "</td>"
			+ "<td>" + escape_HTML_Attribute(a.elem || a.mode || "—") + "</td>"
			+ "<td>" + escape_HTML_Attribute(dmg_Txt) + "</td>"
			+ "<td>" + (a.sp || 0) + " SP · " + (a.cd || 0) + "s CD</td>"
			+ "<td class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(a.desc || "") + "</td>"
			+ "</tr>";
	}).join("");
	return { html: html, shown: shown, total: filtered.length, all_Count: all_Abs.length };
}

function on_Rotation_Library_Search_Input(val)
{
	ddo_Rotation_State.ability_Search = String(val || "");
	save_Rotation_State_To_Storage();
	const tbody = document.getElementById("rot_Library_Tbody");
	const cnt_El = document.getElementById("rot_Library_Count");
	if(tbody)
	{
		const res = _build_Rotation_Library_Rows_HTML(ddo_Rotation_State.ability_Search, ddo_Rotation_State.ability_Cat_Filter);
		tbody.innerHTML = res.html;
		if(cnt_El) { cnt_El.textContent = "showing " + res.shown + " of " + res.total; }
	}
}

function _render_Party_Debuff_Matrix_Card_HTML(bar_Debuffs)
{
	if(typeof DDO_SHARED_DEBUFF_CHANNEL_LIST === "undefined" || typeof ddo_Party_Debuff_State === "undefined") { return ""; }
	const st = ddo_Party_Debuff_State;
	const pre_Btns = Object.keys(DDO_PARTY_DEBUFF_PRESETS).map(pk =>
		"<button type = \"button\" class = \"inline_Small_Button" + (st.preset === pk ? " primary_Action_Btn" : "") + "\" onclick = \"apply_Party_Debuff_Preset('" + pk + "')\" title = \"" + escape_HTML_Attribute(DDO_PARTY_DEBUFF_PRESETS[pk].note) + "\">" + escape_HTML_Attribute(DDO_PARTY_DEBUFF_PRESETS[pk].label) + "</button>"
	).join("");
	const scen_Btns = Object.keys(DDO_SCENARIO_WEIGHT_MODES).map(mk =>
		"<button type = \"button\" class = \"inline_Small_Button" + (st.scenario_Mode === mk ? " primary_Action_Btn" : "") + "\" onclick = \"set_Party_Debuff_Scenario_Mode('" + mk + "')\">" + escape_HTML_Attribute(DDO_SCENARIO_WEIGHT_MODES[mk].label) + "</button>"
	).join("");

	const rows = DDO_SHARED_DEBUFF_CHANNEL_LIST.map(ch =>
	{
		const rec = st.channels[ch.id] || { party_Trash_Pct: 0, party_Boss_Pct: 0, self_Applies: false, gear_Detected: false };
		const from_Bar = bar_Debuffs && bar_Debuffs.has(ch.id);
		const src_Badges = [];
		if(rec.gear_Detected) { src_Badges.push("<span class = \"rot_Meta_Tag\" title = \"Auto-detected on your equipped Gear Planner loadout\">Gear</span>"); }
		if(from_Bar) { src_Badges.push("<span class = \"rot_Meta_Tag\" title = \"Applied by an ability on your active rotation bar\">Bar</span>"); }
		const boss_Cell = ch.boss_Immune
			? "<span class = \"pl_Sub_Hint\" title = \"Red/Purple bosses are immune\">Immune (0%)</span>"
			: ("<input type = \"number\" class = \"filter_Number_Input rot_Pct_Inp\" min = \"0\" max = \"100\" step = \"5\" value = \"" + rec.party_Boss_Pct + "\" onchange = \"on_Party_Debuff_Channel_Changed('" + ch.id + "', 'party_Boss_Pct', this.value)\">%");
		return "<tr>"
			+ "<td title = \"" + escape_HTML_Attribute(ch.collisions) + "\"><strong>" + escape_HTML_Attribute(ch.label) + "</strong> " + src_Badges.join(" ") + "<div class = \"rot_Sub_Coll\">" + escape_HTML_Attribute(ch.collisions) + "</div></td>"
			+ "<td class = \"rot_Pct_Cell\"><input type = \"number\" class = \"filter_Number_Input rot_Pct_Inp\" min = \"0\" max = \"100\" step = \"5\" value = \"" + rec.party_Trash_Pct + "\" onchange = \"on_Party_Debuff_Channel_Changed('" + ch.id + "', 'party_Trash_Pct', this.value)\">%</td>"
			+ "<td class = \"rot_Pct_Cell\">" + boss_Cell + "</td>"
			+ "<td class = \"rot_Pct_Cell\"><input type = \"checkbox\"" + (rec.self_Applies ? " checked" : "") + " onchange = \"on_Party_Debuff_Channel_Changed('" + ch.id + "', 'self_Applies', this.checked)\" title = \"Check if YOU apply this debuff via weapon swap, filigree, enhancement, or spell\"></td>"
			+ "</tr>";
	}).join("");

	return "<div class = \"cc_Card\" style = \"margin-top:8px;\">"
		+ "<div class = \"cc_Card_Title\" style = \"display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;\">"
		+   "<span>🧪 Party Debuff Coverage Matrix (\"Someone Else Applies X\" · Trash % vs. Boss % Uptime · Synced w/ Gear Planner)</span>"
		+   "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"toggle_Rotation_Section('show_Debuffs')\">" + (ddo_Rotation_State.show_Debuffs ? "▲ Collapse" : "▼ Expand 16 Channels") + "</button>"
		+ "</div>"
		+ "<div class = \"option_Row\" style = \"gap:5px; flex-wrap:wrap; margin:5px 0;\"><span class = \"option_Label_Short\">Party Preset:</span>" + pre_Btns
		+   "<span style = \"margin-left:auto;\"></span><span class = \"option_Label_Short\">Weighting:</span>" + scen_Btns
		+   "<label title = \"Custom Trash vs. Boss DPS blend weight\">Trash %:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:48px;\" min = \"0\" max = \"100\" step = \"5\" value = \"" + st.trash_Weight_Pct + "\" onchange = \"ddo_Party_Debuff_State.trash_Weight_Pct=Math.max(0,Math.min(100,Math.round(Number(this.value||0)))); save_Party_Debuff_State_To_Storage(); _refresh_Panels_After_Debuff_Change();\"></label>"
		+ "</div>"
		+ (ddo_Rotation_State.show_Debuffs
			? ("<div class = \"rot_Debuff_Scroll\"><table class = \"cdm_Table rot_Debuff_Table\"><thead><tr><th>Debuff Channel &amp; Shared Collisions (Same-Channel Effects Do Not Stack)</th><th style = \"width:110px; text-align:center;\">Party Trash %</th><th style = \"width:110px; text-align:center;\">Party Boss %</th><th style = \"width:66px; text-align:center;\">Self</th></tr></thead><tbody>" + rows + "</tbody></table></div>")
			: "")
		+ "</div>";
}

function render_Rotation_Optimizer_Panel(sel_Row)
{
	if(typeof DDO_CORE_ABILITIES === "undefined")
	{
		return "<div class = \"cc_Card\">Ability dataset is still loading…</div>";
	}
	const r = ddo_Rotation_State;
	const c = (typeof combat_Calc_State !== "undefined") ? combat_Calc_State : {};
	const sim = simulate_Ability_Rotation(sel_Row, r, c);
	if(!sim) { return ""; }
	const sens = compute_Rotation_Marginal_Sensitivity(sel_Row, sim, r, c);

	const act = sim.active;
	const q = sim.q_Ctx;
	const bar_Debuffs = _get_Bar_Debuff_Set((r.abilities || []).map(id => DDO_CORE_ABILITIES[id]).filter(Boolean));

	const kit_Btns = Object.keys(ROTATION_KIT_PRESETS).map(k =>
		"<button type = \"button\" class = \"inline_Small_Button" + (r.kit === k ? " primary_Action_Btn" : "") + "\" onclick = \"apply_Rotation_Kit_Preset('" + k + "')\">" + escape_HTML_Attribute(ROTATION_KIT_PRESETS[k].label) + "</button>"
	).join("");

	const bar_Chips = (r.abilities || []).map(aid =>
	{
		const ab = DDO_CORE_ABILITIES[aid];
		if(!ab) { return ""; }
		const cls_Tag = ab.chord_Kite ? " is_Chord" : (ab.cat === "boost_buff" ? " is_Buff" : (ab.aoe ? " is_AoE" : ""));
		const is_Sup = act.suppressed_HB_Ids && act.suppressed_HB_Ids.includes(aid);
		return "<span class = \"rot_Bar_Chip" + cls_Tag + (is_Sup ? " is_Fixed_Warn" : "") + "\" title = \"" + escape_HTML_Attribute((ab.desc || ab.name) + (is_Sup ? " [Fixed-Speed: Held during Haste Boost]" : "")) + "\">"
			+ escape_HTML_Attribute(ab.name)
			+ (ab.speed_Prop === "fixed" && ab.cat !== "boost_buff" ? " <span class = \"rot_Fixed_Tag\">Fix</span>" : "")
			+ " <button type = \"button\" class = \"rot_Chip_Del\" onclick = \"toggle_Rotation_Ability('" + aid + "')\" title = \"Remove from rotation\">×</button></span>";
	}).join("");

	const pol_Opts = Object.keys(ROTATION_META_POLICIES).map(pk =>
		"<option value = \"" + pk + "\"" + (r.meta_Policy === pk ? " selected" : "") + ">" + escape_HTML_Attribute(ROTATION_META_POLICIES[pk].label) + "</option>"
	).join("");
	const sty_Opts = Object.keys(ROTATION_FIGHT_STYLES).map(sk =>
		"<option value = \"" + sk + "\"" + (r.fight_Style === sk ? " selected" : "") + ">" + escape_HTML_Attribute(ROTATION_FIGHT_STYLES[sk].label) + "</option>"
	).join("");
	const weave_Opts = Object.keys(ROTATION_WEAVING_MODES).map(wk =>
		"<option value = \"" + wk + "\"" + (r.weaving_Mode === wk ? " selected" : "") + ">" + escape_HTML_Attribute(ROTATION_WEAVING_MODES[wk].label) + "</option>"
	).join("");
	const mantle_Opts = (typeof DDO_DESTINY_MANTLES !== "undefined")
		? Object.keys(DDO_DESTINY_MANTLES).map(mk => "<option value = \"" + mk + "\"" + (r.mantle === mk ? " selected" : "") + ">" + escape_HTML_Attribute(DDO_DESTINY_MANTLES[mk].name) + "</option>").join("")
		: "<option value = \"none\">None</option>";
	const imb_Scaler_Opts = Object.keys(ROTATION_IMBUE_SCALERS).map(sk =>
		"<option value = \"" + sk + "\"" + (r.imbue_Scaler === sk ? " selected" : "") + ">" + escape_HTML_Attribute(ROTATION_IMBUE_SCALERS[sk].label) + "</option>"
	).join("");
	const elem_Simple_Opts = (cur_V) => ["fire", "cold", "acid", "electric", "sonic", "light", "force", "poison", "law", "good", "physical"].map(el =>
		"<option value = \"" + el + "\"" + (String(cur_V || "fire") === el ? " selected" : "") + ">" + el.charAt(0).toUpperCase() + el.slice(1) + "</option>"
	).join("");

	// 5-Packet Damage Contribution Visual Bar
	const pp = act.pkt_Pct || {};
	const pkt_Segs = [
		{ k: "weapon", lbl: "Weapon", cls: "is_wep",  v: pp.weapon || 0 },
		{ k: "sneak",  lbl: "Sneak",  cls: "is_sa",   v: pp.sneak  || 0 },
		{ k: "imbue",  lbl: "Imbue",  cls: "is_imb",  v: pp.imbue  || 0 },
		{ k: "on_Hit", lbl: "On-Hit", cls: "is_oh",   v: pp.on_Hit || 0 },
		{ k: "mantle", lbl: "Mantle", cls: "is_mnt",  v: pp.mantle || 0 },
		{ k: "spell",  lbl: "Spells/DoTs", cls: "is_spl", v: pp.spell || 0 }
	].filter(s => s.v > 0);
	const pkt_Bar_Html = pkt_Segs.length > 0
		? ("<div class = \"rot_Packet_Bar\">" + pkt_Segs.map(s => "<div class = \"rot_Pkt_Seg " + s.cls + "\" style = \"width:" + s.v + "%;\" title = \"" + s.lbl + ": " + s.v + "% of total DPS\">" + (s.v >= 9 ? (s.lbl + " " + s.v + "%") : (s.v + "%")) + "</div>").join("") + "</div>")
		: "";

	// 5-Packet & Execution Advanced Controls Card (All options exposed cleanly!)
	const packets_Card_Html = "<div class = \"cc_Card\" style = \"margin-top:8px;\">"
		+ "<div class = \"cc_Card_Title\" style = \"display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;\">"
		+   "<span>🧬 5-Packet Damage, Chain Weaving, DoTs &amp; Mantle Engine Options</span>"
		+   "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"toggle_Rotation_Section('show_Packets')\">" + (r.show_Packets ? "▲ Collapse" : "▼ Expand All Options") + "</button>"
		+ "</div>"
		+ (r.show_Packets ? (
			"<div class = \"option_Row\" style = \"gap:7px; flex-wrap:wrap; margin:5px 0;\">"
			+   "<label class = \"inline_Check_Label\" title = \"Decompose hits into Weapon [W] + 150% Sneak + Unified Imbue + On-Hit + Mantle\"><input type = \"checkbox\"" + (r.use_5Packet_Split ? " checked" : "") + " onchange = \"on_Rotation_Field_Changed('use_5Packet_Split', this.checked, true)\"> 5-Packet Split</label>"
			+   "<label>Weapon [W]:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:48px;\" step = \"0.5\" value = \"" + r.weapon_Dice_W + "\" onchange = \"on_Rotation_Field_Changed('weapon_Dice_W', this.value)\"></label>"
			+   "<label>Die Avg:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:46px;\" step = \"0.5\" value = \"" + r.weapon_Die_Avg + "\" onchange = \"on_Rotation_Field_Changed('weapon_Die_Avg', this.value)\"></label>"
			+   "<label>Flat Phys:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:52px;\" value = \"" + r.flat_Phys_Dmg + "\" onchange = \"on_Rotation_Field_Changed('flat_Phys_Dmg', this.value)\"></label>"
			+   "<label>Seeker:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:46px;\" value = \"" + r.seeker + "\" onchange = \"on_Rotation_Field_Changed('seeker', this.value)\"></label>"
			+   "<label title = \"Overwhelming Critical extra multiplier on 19-20\">19–20 Mult+:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:42px;\" min = \"0\" max = \"3\" value = \"" + r.crit_Mult_19_20 + "\" onchange = \"on_Rotation_Field_Changed('crit_Mult_19_20', this.value)\"></label>"
			+   "<label title = \"Sneak Attack d6 dice (scales at 150% MP/RP, blocked by enemy Fortification)\">SA Dice:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:46px;\" value = \"" + r.sa_Dice + "\" onchange = \"on_Rotation_Field_Changed('sa_Dice', this.value)\"></label>"
			+   "<label>SA Flat:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:46px;\" value = \"" + r.sa_Flat + "\" onchange = \"on_Rotation_Field_Changed('sa_Flat', this.value)\"></label>"
			+   "<label>Helpless+ %:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:48px;\" step = \"5\" value = \"" + r.helpless_Bonus_Pct + "\" onchange = \"on_Rotation_Field_Changed('helpless_Bonus_Pct', this.value)\"></label>"
			+ "</div>"
			+ "<div class = \"option_Row\" style = \"gap:7px; flex-wrap:wrap; margin:5px 0;\">"
			+   "<label>Imbue Dice:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:46px;\" value = \"" + r.imbue_Dice + "\" onchange = \"on_Rotation_Field_Changed('imbue_Dice', this.value)\"></label>"
			+   "<label>Imb Die:<select onchange = \"on_Rotation_Field_Changed('imbue_Die_Avg', this.value)\"><option value = \"3.5\"" + (Number(r.imbue_Die_Avg) === 3.5 ? " selected" : "") + ">d6 (3.5)</option><option value = \"4.5\"" + (Number(r.imbue_Die_Avg) === 4.5 ? " selected" : "") + ">d8 (4.5)</option><option value = \"5.5\"" + (Number(r.imbue_Die_Avg) === 5.5 ? " selected" : "") + ">d10 (5.5)</option></select></label>"
			+   "<label>Imb Scale:<select onchange = \"on_Rotation_Field_Changed('imbue_Scaler', this.value)\">" + imb_Scaler_Opts + "</select></label>"
			+   "<label>Imb Elem:<select onchange = \"on_Rotation_Field_Changed('imbue_Elem', this.value)\">" + elem_Simple_Opts(r.imbue_Elem) + "</select></label>"
			+   "<label title = \"0 = auto; set separate Spell Power for hybrid EK/Inq/Alch imbues\">Imb SPw:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:52px;\" value = \"" + r.imbue_Spell_Power + "\" onchange = \"on_Rotation_Field_Changed('imbue_Spell_Power', this.value)\"></label>"
			+   "<label>On-Hit Flat:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:48px;\" value = \"" + r.on_Hit_Flat + "\" onchange = \"on_Rotation_Field_Changed('on_Hit_Flat', this.value)\"></label>"
			+   "<label>On-Hit Elem:<select onchange = \"on_Rotation_Field_Changed('on_Hit_Elem', this.value)\">" + elem_Simple_Opts(r.on_Hit_Elem) + "</select></label>"
			+   "<label>Destiny Mantle:<select style = \"max-width:190px;\" onchange = \"on_Rotation_Field_Changed('mantle', this.value)\">" + mantle_Opts + "</select></label>"
			+ "</div>"
			+ "<div class = \"option_Row\" style = \"gap:7px; flex-wrap:wrap; margin:5px 0; padding-top:5px; border-top:1px dashed rgba(148,163,184,0.28);\">"
			+   "<label>Weaving:<select onchange = \"on_Rotation_Field_Changed('weaving_Mode', this.value)\">" + weave_Opts + "</select></label>"
			+   "<label title = \"Hit-register animation fraction for Hit-Clip mode (0.50–1.00)\">Hit-Clip Ratio:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:50px;\" min = \"0.45\" max = \"1.00\" step = \"0.05\" value = \"" + r.hit_Clip_Fraction + "\" onchange = \"on_Rotation_Field_Changed('hit_Clip_Fraction', this.value)\"></label>"
			+   "<label>Reset Step:<select onchange = \"on_Rotation_Field_Changed('reset_Breakpoint', this.value)\"><option value = \"auto\"" + (r.reset_Breakpoint === "auto" ? " selected" : "") + ">Auto (Style Optimal)</option><option value = \"2\"" + (r.reset_Breakpoint === "2" ? " selected" : "") + ">After Hit #2</option><option value = \"3\"" + (r.reset_Breakpoint === "3" ? " selected" : "") + ">After Hit #3</option><option value = \"off\"" + (r.reset_Breakpoint === "off" ? " selected" : "") + ">Off</option></select></label>"
			+   "<label class = \"inline_Check_Label\" title = \"Automatically hold fixed-speed (non-scaling) strikes during Haste Boost unless debuff payoff wins\"><input type = \"checkbox\"" + (r.suppress_Fixed_On_HB ? " checked" : "") + " onchange = \"on_Rotation_Field_Changed('suppress_Fixed_On_HB', this.checked, true)\"> Suppress Fixed-Spd on HB</label>"
			+   "<label class = \"inline_Check_Label\"><input type = \"checkbox\"" + (r.hold_Adrenaline_For_Finisher ? " checked" : "") + " onchange = \"on_Rotation_Field_Changed('hold_Adrenaline_For_Finisher', this.checked, true)\"> Pair Adrenaline</label>"
			+   "<label class = \"inline_Check_Label\" title = \"Allow 0.20s 0-dmg instant chain reset at slow tail breakpoint\"><input type = \"checkbox\"" + (r.allow_Zero_Dmg_Reset ? " checked" : "") + " onchange = \"on_Rotation_Field_Changed('allow_Zero_Dmg_Reset', this.checked, true)\"> 0-Dmg Reset</label>"
			+   "<label title = \"Smart Quicken activates for spells with base cast speed &lt;= cutoff (Meteor Swarm=0.9, Fireball=2.3)\">Quicken Cut:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:48px;\" step = \"0.1\" value = \"" + r.smart_Quicken_Cutoff + "\" onchange = \"on_Rotation_Field_Changed('smart_Quicken_Cutoff', this.value)\"></label>"
			+   "<label title = \"Extra max DoT stacks (e.g. +2 Improved Arcane Pulse / Savant)\">DoT Cap+:<input type = \"number\" class = \"filter_Number_Input\" style = \"width:40px;\" min = \"0\" max = \"4\" value = \"" + r.dot_Max_Stacks_Bonus + "\" onchange = \"on_Rotation_Field_Changed('dot_Max_Stacks_Bonus', this.value)\"></label>"
			+   "<label title = \"Hold max-stack DoT refresh until <= N seconds remain\">DoT Ref(s):<input type = \"number\" class = \"filter_Number_Input\" style = \"width:44px;\" step = \"0.5\" value = \"" + r.dot_Refresh_Window_Sec + "\" onchange = \"on_Rotation_Field_Changed('dot_Refresh_Window_Sec', this.value)\"></label>"
			+   "<label title = \"0 = auto from quest boss HP; override for 60s raid boss testing\">Boss TTK(s):<input type = \"number\" class = \"filter_Number_Input\" style = \"width:48px;\" min = \"0\" max = \"300\" value = \"" + r.boss_TTK_Override + "\" onchange = \"on_Rotation_Field_Changed('boss_TTK_Override', this.value)\"></label>"
			+ "</div>"
			+ pkt_Bar_Html
		) : pkt_Bar_Html)
		+ "</div>";

	// Side-by-side 3 Weaving Modes Strip (Physical Builds)
	let weave_Strip_Html = "";
	if(!sim.is_Spell_Build && sim.weave_Compare && sim.weave_Compare.length === 3)
	{
		const rel_Base = Math.max(1, sim.weave_Compare[0].sustained_DPS);
		const w_Rows = sim.weave_Compare.map(wc =>
		{
			const def = ROTATION_WEAVING_MODES[wc.weaving_Mode];
			const delta_Pct = Math.round(((wc.sustained_DPS - rel_Base) / rel_Base) * 100);
			const is_Cur = wc.weaving_Mode === r.weaving_Mode;
			return "<tr class = \"" + (is_Cur ? "cc_Rec_Row" : "") + "\" style = \"cursor:pointer;\" onclick = \"on_Rotation_Field_Changed('weaving_Mode', '" + wc.weaving_Mode + "')\">"
				+ "<td><strong>" + escape_HTML_Attribute(def.short) + "</strong>" + (is_Cur ? " <span class = \"pl_Sub_Hint\">(active)</span>" : "") + "</td>"
				+ "<td><strong>" + wc.sustained_DPS.toLocaleString() + "</strong>" + (delta_Pct !== 0 ? (" <span style = \"color:" + (delta_Pct > 0 ? "#4ade80" : "#f87171") + "; font-weight:700;\">(" + (delta_Pct > 0 ? "+" : "") + delta_Pct + "%)</span>") : "") + "</td>"
				+ "<td>" + wc.trash_DPS.toLocaleString() + " / " + wc.boss_DPS.toLocaleString() + "</td>"
				+ "<td>" + wc.chain_Resets_Count + " resets/25s</td>"
				+ "<td class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(def.note) + "</td>"
				+ "</tr>";
		}).join("");
		weave_Strip_Html = "<div class = \"cc_Card\" style = \"margin-top:8px;\">"
			+ "<div class = \"cc_Card_Title\">⚡ Attack-Chain Weaving &amp; Hit-Register Clipping Comparison (Click row to switch · Style: " + escape_HTML_Attribute((typeof DDO_WEAPON_ATTACK_PROFILES !== "undefined" && DDO_WEAPON_ATTACK_PROFILES[c.weapon_Style]) ? DDO_WEAPON_ATTACK_PROFILES[c.weapon_Style].label : (c.weapon_Style || "Melee")) + ")</div>"
			+ "<table class = \"cdm_Table\"><thead><tr><th>Weaving Mode</th><th>Sustained DPS (vs. Relaxed)</th><th>Trash / Boss DPS</th><th>Chain Resets</th><th>Execution Mechanic</th></tr></thead><tbody>" + w_Rows + "</tbody></table>"
			+ "</div>";
	}

	// Marginal Stat Sensitivity & Uncovered Debuff Value Card (Direct Gear Planner Link!)
	let sens_Card_Html = "";
	if(sens)
	{
		const stat_Chips = sens.stat_Probes.map(sp =>
		{
			const lvl_Cls = sp.d.pct >= 4.0 ? "is_Hi" : (sp.d.pct >= 1.5 ? "is_Mid" : (sp.d.pct <= 0.05 ? "is_Muted" : "is_Low"));
			return "<span class = \"rot_Sens_Chip\" title = \"Trash: +" + sp.d.trash_Pct + "% · Boss: +" + sp.d.boss_Pct + "%\"><strong>" + escape_HTML_Attribute(sp.label) + ":</strong> <span class = \"rot_Sens_Val " + lvl_Cls + "\">" + (sp.d.pct >= 0 ? "+" : "") + sp.d.pct + "%</span></span>";
		}).join("");
		const top_Debuffs = sens.debuff_Values.slice(0, 7).map(dv =>
		{
			const tag = dv.already_Self ? "<span class = \"rot_Meta_Tag\">Active</span>" : "";
			const lvl_Cls = dv.gain_Pct >= 8 ? "is_Hi" : (dv.gain_Pct >= 3 ? "is_Mid" : "is_Muted");
			return "<span class = \"rot_Sens_Chip\" title = \"Party Trash " + dv.party_Trash_Pct + "% / Boss " + dv.party_Boss_Pct + "% · Trash Δ " + dv.trash_Gain_Pct + "% · Boss Δ " + dv.boss_Gain_Pct + "% · " + escape_HTML_Attribute(dv.collisions) + "\">"
				+ escape_HTML_Attribute(dv.label) + " " + tag + ": <strong class = \"rot_Sens_Val " + lvl_Cls + "\">+" + dv.gain_Pct + "%</strong></span>";
		}).join("");
		sens_Card_Html = "<div class = \"cc_Card\" style = \"margin-top:8px;\">"
			+ "<div class = \"cc_Card_Title\" style = \"display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;\">"
			+   "<span>📈 Marginal Stat Sensitivity (∂DPS/∂Stat) &amp; Uncovered Debuff Value — Ready for Gear Planner</span>"
			+   "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"lazy_Push_Rotation_Weights_To_Gear_Planner()\" title = \"Send these live build+quest+party stat weights &amp; Fortification overcap directly to the 12-slot Gear Planner solver!\">⚔ Optimize Gear With These Weights →</button>"
			+ "</div>"
			+ "<div class = \"rot_Sens_Wrap\"><span class = \"pl_Sub_Hint\" style = \"font-weight:700;\">Stat Gains:</span> " + stat_Chips + "</div>"
			+ "<div class = \"rot_Sens_Wrap\" style = \"margin-top:5px;\"><span class = \"pl_Sub_Hint\" style = \"font-weight:700;\">Debuff Value (given Party %):</span> " + top_Debuffs + "</div>"
			+ "</div>";
	}

	// Visual 0..25s Timeline Strip
	const tl_Max = 25.0;
	const tl_Bars = (act.timeline_Log || []).map(ev =>
	{
		const left_Pct = Math.min(99, (ev.t / tl_Max) * 100);
		const width_Pct = Math.max(1.8, Math.min(100 - left_Pct, (ev.dur / tl_Max) * 100));
		const short_N = ev.name.length > 14 ? (ev.name.slice(0, 12) + "…") : ev.name;
		return "<div class = \"rot_TL_Block is_" + ev.kind + "\" style = \"left:" + left_Pct.toFixed(2) + "%;width:" + width_Pct.toFixed(2) + "%;\" title = \"" + escape_HTML_Attribute(ev.t + "s · " + ev.name + " (" + ev.dur + "s" + (ev.dmg > 0 ? (" · " + ev.dmg.toLocaleString() + " dmg") : "") + (ev.sp > 0 ? (" · " + ev.sp + " SP") : "") + (ev.reset ? " · Chain Reset!" : "") + ")") + "\">" + escape_HTML_Attribute(short_N) + "</div>";
	}).join("");

	// Priority Ability Ranking Table
	const ranked_Rows = act.trash_Eval.slice().sort((a, b) => (b.dps_Cast - a.dps_Cast) || (a.is_Buff ? -1 : 1)).map(ea =>
	{
		const boss_Match = act.boss_Eval.find(b => b.id === ea.id);
		const boss_Dmg = boss_Match ? boss_Match.dmg_Total : 0;
		const is_Sup = act.suppressed_HB_Ids && act.suppressed_HB_Ids.includes(ea.id);
		const warn_Badge = is_Sup ? " <span class = \"rot_Fixed_Tag\" title = \"Fixed-speed animation loses DPS during Haste Boost — held automatically\">⚠ Held on HB</span>" : (ea.is_Fixed_Spd && !ea.is_Buff ? " <span class = \"rot_Fixed_Tag\">Fixed</span>" : "");
		return "<tr>"
			+ "<td><strong>" + escape_HTML_Attribute(ea.name) + "</strong>" + (ea.meta_Codes ? (" <span class = \"rot_Meta_Tag\">" + ea.meta_Codes + "</span>") : "") + warn_Badge + "</td>"
			+ "<td>" + ea.cast_Sec.toFixed(2) + "s / " + ea.cd_Sec.toFixed(1) + "s</td>"
			+ "<td><strong>" + (ea.is_Buff ? "Buff" : ea.dmg_Total.toLocaleString()) + "</strong></td>"
			+ "<td>" + (ea.is_Buff ? "—" : boss_Dmg.toLocaleString()) + "</td>"
			+ "<td><strong style = \"color:#38bdf8;\">" + (ea.is_Buff ? "Priority" : (ea.dps_Cast.toLocaleString() + "/s")) + "</strong></td>"
			+ "<td>" + (ea.sp_Cost > 0 ? (ea.sp_Cost + " SP") : "0 SP") + "</td>"
			+ "<td class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(ea.note || "") + "</td>"
			+ "<td><button type = \"button\" class = \"inline_Small_Button\" onclick = \"toggle_Rotation_Ability('" + ea.id + "')\">×</button></td>"
			+ "</tr>";
	}).join("");

	// Metamagic & Rest Shrine Trade-Off Table
	const pol_Rows = sim.policy_Compare.map(pc =>
	{
		const is_Best = sim.best_Policy && pc.policy_Key === sim.best_Policy.policy_Key;
		const is_Cur = pc.policy_Key === r.meta_Policy;
		const sp_Pct = r.max_SP > 0 ? Math.round((pc.quest_SP_Spent / r.max_SP) * 100) : 0;
		return "<tr class = \"" + (is_Best ? "cc_Rec_Row" : "") + "\" style = \"cursor:pointer;\" onclick = \"on_Rotation_Field_Changed('meta_Policy', '" + pc.policy_Key + "')\">"
			+ "<td><strong>" + (is_Best ? "★ " : "") + escape_HTML_Attribute(ROTATION_META_POLICIES[pc.policy_Key].short) + "</strong>" + (is_Cur ? " <span class = \"pl_Sub_Hint\">(active)</span>" : "") + "</td>"
			+ "<td>" + pc.sustained_DPS.toLocaleString() + "</td>"
			+ "<td>" + pc.sp_Per_Sec + " SP/s</td>"
			+ "<td>" + pc.quest_SP_Spent.toLocaleString() + " SP <span class = \"pl_Sub_Hint\">(" + sp_Pct + "% pool)</span></td>"
			+ "<td>" + (pc.shrines_Needed > 0 ? ("<strong style = \"color:#fbbf24;\">" + pc.shrines_Needed + " shrine" + (pc.shrines_Needed > 1 ? "s" : "") + " (+" + pc.shrine_Sec + "s)</strong>") : "<span style = \"color:#4ade80;\">0 Shrines</span>") + "</td>"
			+ "<td><strong>" + pc.net_Combat_Sec + "s</strong> <span class = \"pl_Sub_Hint\">(" + (pc.net_Combat_Sec / 60).toFixed(2) + "m)</span></td>"
			+ "</tr>";
	}).join("");

	// 4 Fighting Styles Comparison Table
	const sty_Rows = sim.style_Compare.map(sc =>
	{
		const is_Best = sim.best_Style && sc.style_Key === sim.best_Style.style_Key;
		const is_Cur = sc.style_Key === r.fight_Style;
		const def = ROTATION_FIGHT_STYLES[sc.style_Key];
		return "<tr class = \"" + (is_Best ? "cc_Rec_Row" : "") + "\" style = \"cursor:pointer;\" onclick = \"on_Rotation_Field_Changed('fight_Style', '" + sc.style_Key + "')\">"
			+ "<td><strong>" + (is_Best ? "★ " : "") + escape_HTML_Attribute(def.short_Label) + "</strong>" + (is_Cur ? " <span class = \"pl_Sub_Hint\">(active)</span>" : "") + "</td>"
			+ "<td>" + sc.trash_DPS.toLocaleString() + " / " + sc.boss_DPS.toLocaleString() + "</td>"
			+ "<td>" + sc.pack_TTK + "s / " + sc.boss_TTK + "s</td>"
			+ "<td><strong style = \"color:" + sc.risk_Color + ";\">" + sc.risk_Tag + "</strong></td>"
			+ "<td><strong>" + sc.net_Combat_Sec + "s</strong></td>"
			+ "<td class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(def.note) + "</td>"
			+ "</tr>";
	}).join("");

	let lib_Html = "";
	if(r.show_Library)
	{
		const cat_F = String(r.ability_Cat_Filter || "all");
		const lib_Data = _build_Rotation_Library_Rows_HTML(r.ability_Search || "", cat_F);
		lib_Html = "<div class = \"cc_Card\" style = \"margin-top:8px;\">"
			+ "<div class = \"option_Row\" style = \"gap:8px; flex-wrap:wrap; margin-bottom:6px;\">"
			+   "<strong>📚 Full Core Ability Library (" + lib_Data.all_Count + " extracted abilities · <span id = \"rot_Library_Count\">showing " + lib_Data.shown + " of " + lib_Data.total + "</span>)</strong>"
			+   "<input type = \"text\" placeholder = \"Search spell, element, class (e.g. fire, sor, cleave, blade, sunder)…\" value = \"" + escape_HTML_Attribute(r.ability_Search || "") + "\" style = \"flex:1; min-width:210px;\" oninput = \"on_Rotation_Library_Search_Input(this.value)\">"
			+   "<select onchange = \"on_Rotation_Field_Changed('ability_Cat_Filter', this.value)\">"
			+     "<option value = \"all\"" + (cat_F === "all" ? " selected" : "") + ">All Categories</option>"
			+     "<option value = \"spell_nuke\"" + (cat_F === "spell_nuke" ? " selected" : "") + ">Spell Nukes</option>"
			+     "<option value = \"sla_nuke\"" + (cat_F === "sla_nuke" ? " selected" : "") + ">SLAs &amp; Epic</option>"
			+     "<option value = \"melee_strike\"" + (cat_F === "melee_strike" ? " selected" : "") + ">Melee Strikes</option>"
			+     "<option value = \"ranged_strike\"" + (cat_F === "ranged_strike" ? " selected" : "") + ">Ranged Strikes</option>"
			+     "<option value = \"spell_ik\"" + (cat_F === "spell_ik" ? " selected" : "") + ">Instakills</option>"
			+     "<option value = \"spell_heal\"" + (cat_F === "spell_heal" ? " selected" : "") + ">Heals</option>"
			+     "<option value = \"boost_buff\"" + (cat_F === "boost_buff" ? " selected" : "") + ">Action Boosts</option>"
			+   "</select>"
			+ "</div>"
			+ "<div style = \"max-height:280px; overflow-y:auto;\"><table class = \"cdm_Table\"><thead><tr><th>Bar</th><th>Ability</th><th>Type</th><th>Scaling</th><th>Cost / CD</th><th>Details</th></tr></thead><tbody id = \"rot_Library_Tbody\">" + lib_Data.html + "</tbody></table></div>"
			+ "</div>";
	}

	const auto_Banner = r.last_Auto_Sync_Note
		? ("<div class = \"rot_Auto_Banner\">⚡ Last Planner Auto-Build: <strong>" + escape_HTML_Attribute(r.last_Auto_Sync_Note) + "</strong></div>")
		: "";

	return "<div class = \"cc_Card cc_Prowess_Card\">"
		+ "<div class = \"cc_Card_Title\" style = \"display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;\">"
		+   "<span>🔄 Ability Rotation V2, Chain-Weaving &amp; Party Debuff Optimizer — " + escape_HTML_Attribute(q.quest_Name) + " (L" + q.lvl + " · " + escape_HTML_Attribute(q.diff + (q.is_Reaper ? (" R" + q.skulls) : "")) + " · ~" + q.pack_Count + " packs × " + q.pack_Size.toFixed(1) + " mobs)</span>"
		+   "<span style = \"display:inline-flex; gap:5px; flex-wrap:wrap;\">"
		+     "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"lazy_Auto_Build_Rotation_From_All_Planners()\" title = \"Automatically pull class split, BAB, feats &amp; Destiny from Level Planner + 12-slot stats &amp; item debuffs from Gear Planner + live monster roster from the selected quest!\">⚡ Auto-Build from Level + Gear Planners</button>"
		+     "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"sync_Last_Rotation_To_Prowess()\" title = \"Push this exact simulated Rotation DPS straight into your Quest Prowess &amp; Casual→R10 Recommender\">⬇ Sync DPS to Quest Sim</button>"
		+   "</span>"
		+ "</div>"
		+ auto_Banner
		+ "<div class = \"option_Row\" style = \"gap:5px; flex-wrap:wrap; margin:6px 0;\"><span class = \"option_Label_Short\">Build Kits:</span>" + kit_Btns + "</div>"
		+ "<div class = \"option_Row\" style = \"gap:8px; flex-wrap:wrap; margin:6px 0;\">"
		+   "<label>Caster Lvl: <input type = \"number\" class = \"filter_Number_Input\" style = \"width:52px;\" min = \"1\" max = \"40\" value = \"" + r.caster_Level + "\" onchange = \"on_Rotation_Field_Changed('caster_Level', this.value)\"></label>"
		+   "<label>Max SP: <input type = \"number\" class = \"filter_Number_Input\" style = \"width:66px;\" min = \"0\" max = \"25000\" step = \"100\" value = \"" + r.max_SP + "\" onchange = \"on_Rotation_Field_Changed('max_SP', this.value)\"></label>"
		+   "<label>Spell DC: <input type = \"number\" class = \"filter_Number_Input\" style = \"width:52px;\" min = \"10\" max = \"180\" value = \"" + r.spell_DC + "\" onchange = \"on_Rotation_Field_Changed('spell_DC', this.value)\"></label>"
		+   "<label>Strikethrough %: <input type = \"number\" class = \"filter_Number_Input\" style = \"width:56px;\" min = \"0\" max = \"350\" step = \"10\" value = \"" + r.strikethrough_Pct + "\" onchange = \"on_Rotation_Field_Changed('strikethrough_Pct', this.value)\"></label>"
		+   "<label title = \"0 = auto from quest monster roster\">Pack Size: <input type = \"number\" class = \"filter_Number_Input\" style = \"width:48px;\" min = \"0\" max = \"16\" value = \"" + r.pack_Size_Override + "\" onchange = \"on_Rotation_Field_Changed('pack_Size_Override', this.value)\"></label>"
		+   "<label class = \"inline_Check_Label\" title = \"Sorcerer cast animation speed (0.72x) &amp; shorter arcane cooldowns (0.65x)\"><input type = \"checkbox\"" + (r.is_Sorcerer ? " checked" : "") + " onchange = \"on_Rotation_Field_Changed('is_Sorcerer', this.checked, true)\"> Sorcerer Speed</label>"
		+   "<label>Metamagics: <select onchange = \"on_Rotation_Field_Changed('meta_Policy', this.value)\">" + pol_Opts + "</select></label>"
		+   "<label>Fighting Style: <select onchange = \"on_Rotation_Field_Changed('fight_Style', this.value)\">" + sty_Opts + "</select></label>"
		+ "</div>"
		+ "<div class = \"rot_Bar_Row\">"
		+   "<span class = \"pl_Sub_Hint\" style = \"font-weight:700;\">Active Bar (" + (r.abilities || []).length + "):</span> " + bar_Chips
		+   " <button type = \"button\" class = \"inline_Small_Button\" onclick = \"toggle_Rotation_Ability_Library()\">" + (r.show_Library ? "▲ Hide Ability Library" : "＋ Browse Abilities") + "</button>"
		+ "</div>"
		+ "</div>"
		+ lib_Html
		+ packets_Card_Html
		+ _render_Party_Debuff_Matrix_Card_HTML(bar_Debuffs)
		+ "<div class = \"cc_Summary_Grid\">"
		+   "<div class = \"cc_Stat_Box\"><div class = \"cc_Stat_Lbl\">Sustained Rotation DPS</div><div class = \"cc_Stat_Val\" style = \"color:#38bdf8;\">" + act.sustained_DPS.toLocaleString() + "</div><div class = \"pl_Sub_Hint\">Trash Pack: " + act.trash_DPS.toLocaleString() + " · Boss ST: " + act.boss_DPS.toLocaleString() + "</div></div>"
		+   "<div class = \"cc_Stat_Box\"><div class = \"cc_Stat_Lbl\">Boss Effective Debuffs</div><div class = \"cc_Stat_Val\" style = \"font-size:13.5px; color:#fbbf24;\">PRR " + Math.round(act.db_Boss.prr_Delta) + " · MRR " + Math.round(act.db_Boss.mrr_Delta) + " · Fort " + Math.round(act.db_Boss.fort_Delta) + "%</div><div class = \"pl_Sub_Hint\">Vuln ×" + act.db_Boss.vuln_Mult.toFixed(2) + " · Phys ×" + act.db_Boss.phys_Vuln_Mult.toFixed(2) + " · SA " + Math.round(act.db_Boss.sneak_Uptime * 100) + "%</div></div>"
		+   "<div class = \"cc_Stat_Box\"><div class = \"cc_Stat_Lbl\">Quest SP &amp; Net Clear</div><div class = \"cc_Stat_Val\" style = \"color:#a78bfa;\">" + act.net_Combat_Sec + "s (" + (act.net_Combat_Sec / 60).toFixed(2) + "m)</div><div class = \"pl_Sub_Hint\">" + act.quest_SP_Spent.toLocaleString() + " SP · " + (act.shrines_Needed > 0 ? (act.shrines_Needed + " shrine(s)") : "0 shrines") + " · Pack " + act.pack_TTK + "s / Boss " + act.boss_TTK + "s</div></div>"
		+   "<div class = \"cc_Stat_Box\"><div class = \"cc_Stat_Lbl\">Optimal Strategy Verdict</div><div class = \"cc_Stat_Val\" style = \"font-size:13.5px; color:#4ade80;\">" + escape_HTML_Attribute(ROTATION_META_POLICIES[sim.best_Policy.policy_Key].short + " · " + ROTATION_FIGHT_STYLES[sim.best_Style.style_Key].short_Label) + "</div><div class = \"pl_Sub_Hint\">Style threat: <strong style = \"color:" + act.risk_Color + ";\">" + act.risk_Tag + "</strong>" + (act.suppressed_HB_Ids.length > 0 ? (" · " + act.suppressed_HB_Ids.length + " fixed-spd held on HB") : "") + "</div></div>"
		+ "</div>"
		+ sens_Card_Html
		+ weave_Strip_Html
		+ "<div class = \"cc_Card\" style = \"margin-top:8px;\">"
		+   "<div class = \"cc_Card_Title\">⏱ Live Priority Timeline (First 25s Trash Engagement · Combo Steps, Chain Resets, Buffs, DoTs &amp; Rings)</div>"
		+   "<div class = \"rot_Timeline_Track\">" + tl_Bars + "</div>"
		+   "<div class = \"rot_TL_Axis\"><span>0s</span><span>5s</span><span>10s</span><span>15s</span><span>20s</span><span>25s</span></div>"
		+ "</div>"
		+ "<div class = \"cc_Two_Col\" style = \"margin-top:8px;\">"
		+   "<div class = \"cc_Card\"><div class = \"cc_Card_Title\">💧 Metamagic &amp; Rest Shrine Trade-Off (Click row to switch)</div>"
		+     "<table class = \"cdm_Table\"><thead><tr><th>Policy</th><th>Sust. DPS</th><th>SP/s</th><th>Quest SP</th><th>Shrines (+18s)</th><th>Net Combat</th></tr></thead><tbody>" + pol_Rows + "</tbody></table></div>"
		+   "<div class = \"cc_Card\"><div class = \"cc_Card_Title\">🏃 4 Tactical Fighting Styles Head-to-Head (Click row to switch)</div>"
		+     "<table class = \"cdm_Table\"><thead><tr><th>Style</th><th>Trash / Boss DPS</th><th>Pack / Boss TTK</th><th>Threat</th><th>Net Time</th><th>Tactical Notes</th></tr></thead><tbody>" + sty_Rows + "</tbody></table></div>"
		+ "</div>"
		+ "<div class = \"cc_Card\" style = \"margin-top:8px;\"><div class = \"cc_Card_Title\">📊 Active Rotation Priority Breakdown (Ranked by Effective DPS per Cast/Swing Second)</div>"
		+   "<table class = \"cdm_Table\"><thead><tr><th>Ability</th><th>Cast / CD</th><th>Pack Dmg</th><th>Boss Dmg</th><th>DPS / Cast-Sec</th><th>SP</th><th>Speed &amp; Scaling</th><th></th></tr></thead><tbody>" + ranked_Rows + "</tbody></table>"
		+ "</div>";
}

load_Rotation_State_From_Storage();
