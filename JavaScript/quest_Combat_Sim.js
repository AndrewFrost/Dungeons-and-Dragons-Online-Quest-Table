/* Unified DDO In-Quest Combat, Prowess & Casual-to-R10 Difficulty Recommender
 * Models empirical + Update 82 Reaper scaling, Doublestrike/Doubleshot soft-caps,
 * base difficulty & dungeon scaling, build AoE/CC/Instakill archetypes, survival cliffs,
 * fixed-clock quest floors, and Weight/Time optimization.
 */

// Exact Doublestrike / Doubleshot soft-cap: 100% base attack + full bonus up to +100% (200% total attacks);
// bonus above +100% scales at 50% efficiency.
function calc_Effective_DS_Mult(ds_Pct)
{
	const raw = Math.max(0, Number(ds_Pct || 0));
	const eff_Bonus = raw <= 100 ? raw : (100 + (raw - 100) * 0.5);
	return 1.0 + eff_Bonus / 100.0;
}

// Best-Fit Empirical + Update 82 Reaper Scaling Tables (R1..R10)
// Server-side ReaperControl channels (7 dungeon + 7 raid arrays):
//   monsterDmg    : best-fit 1 + 0.10 * (s^2 + 1) (+20% R1 .. +1010% R10; softer Raid curve)
//   selfHeal      : best-fit 0.44 - 0.04 * s (0.40 R1 .. 0.04 R10)
//   healOthers    : best-fit 1.04 - 0.04 * s (1.00 R1 .. 0.64 R10)
//   concealBypass : 10%..30% | incorpBypass : 5%..35% | dodgeBypassLeg : +1%/skull (lvl >= 20)
//   helplessBonus : +25% in Reaper (-25% penalty vs. +50% non-Reaper)
//   enemySaves    : APPROXIMATE estimate ~floor(1.5 * s) (+1 .. +15; server-side buff, not exposed in client files)
// Outgoing player damage curves:
//   u82 (default) : Update 82 unified Melee/Ranged/Spell curve (~13% R10 dungeon, ~18% R10 raid)
//   classic       : Pre-U82 empirical 1/D(s) + extra R7..R10 spell multiplier (0.92 / 0.90 / 0.83 / 0.68)
const DDO_REAPER_CONTROL_SCALARS = {
	u82: {
		dungeon: [
			null,
			{ skulls: 1,  meleeDmg: 0.769, rangedDmg: 0.769, spellDmg: 0.769, monsterDmg: 1.20, selfHeal: 0.40, healOthers: 1.00, enemySaves: 1,  concealBypass: 10, incorpBypass: 5,  dodgeBypassLeg: 1,  ccDuration: 0.92, champFrac: 0.22, reaperChance: 0.14 },
			{ skulls: 2,  meleeDmg: 0.654, rangedDmg: 0.654, spellDmg: 0.654, monsterDmg: 1.50, selfHeal: 0.36, healOthers: 0.96, enemySaves: 3,  concealBypass: 15, incorpBypass: 10, dodgeBypassLeg: 2,  ccDuration: 0.86, champFrac: 0.24, reaperChance: 0.18 },
			{ skulls: 3,  meleeDmg: 0.541, rangedDmg: 0.541, spellDmg: 0.541, monsterDmg: 2.00, selfHeal: 0.32, healOthers: 0.92, enemySaves: 4,  concealBypass: 20, incorpBypass: 15, dodgeBypassLeg: 3,  ccDuration: 0.80, champFrac: 0.26, reaperChance: 0.22 },
			{ skulls: 4,  meleeDmg: 0.439, rangedDmg: 0.439, spellDmg: 0.439, monsterDmg: 2.70, selfHeal: 0.28, healOthers: 0.88, enemySaves: 6,  concealBypass: 25, incorpBypass: 20, dodgeBypassLeg: 4,  ccDuration: 0.74, champFrac: 0.28, reaperChance: 0.26 },
			{ skulls: 5,  meleeDmg: 0.351, rangedDmg: 0.351, spellDmg: 0.351, monsterDmg: 3.60, selfHeal: 0.24, healOthers: 0.84, enemySaves: 7,  concealBypass: 30, incorpBypass: 25, dodgeBypassLeg: 5,  ccDuration: 0.68, champFrac: 0.30, reaperChance: 0.30 },
			{ skulls: 6,  meleeDmg: 0.280, rangedDmg: 0.280, spellDmg: 0.280, monsterDmg: 4.70, selfHeal: 0.20, healOthers: 0.80, enemySaves: 9,  concealBypass: 30, incorpBypass: 30, dodgeBypassLeg: 6,  ccDuration: 0.62, champFrac: 0.31, reaperChance: 0.34 },
			{ skulls: 7,  meleeDmg: 0.226, rangedDmg: 0.226, spellDmg: 0.226, monsterDmg: 6.00, selfHeal: 0.16, healOthers: 0.76, enemySaves: 10, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 7,  ccDuration: 0.56, champFrac: 0.33, reaperChance: 0.38 },
			{ skulls: 8,  meleeDmg: 0.184, rangedDmg: 0.184, spellDmg: 0.184, monsterDmg: 7.50, selfHeal: 0.12, healOthers: 0.72, enemySaves: 12, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 8,  ccDuration: 0.51, champFrac: 0.34, reaperChance: 0.42 },
			{ skulls: 9,  meleeDmg: 0.153, rangedDmg: 0.153, spellDmg: 0.153, monsterDmg: 9.20, selfHeal: 0.08, healOthers: 0.68, enemySaves: 13, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 9,  ccDuration: 0.46, champFrac: 0.36, reaperChance: 0.46 },
			{ skulls: 10, meleeDmg: 0.130, rangedDmg: 0.130, spellDmg: 0.130, monsterDmg: 11.10, selfHeal: 0.04, healOthers: 0.64, enemySaves: 15, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 10, ccDuration: 0.42, champFrac: 0.38, reaperChance: 0.50 }
		],
		raid: [
			null,
			{ skulls: 1,  meleeDmg: 0.800, rangedDmg: 0.800, spellDmg: 0.800, monsterDmg: 1.16, selfHeal: 0.40, healOthers: 1.00, enemySaves: 1,  concealBypass: 10, incorpBypass: 5,  dodgeBypassLeg: 1,  ccDuration: 0.94, champFrac: 0.18, reaperChance: 0.10 },
			{ skulls: 2,  meleeDmg: 0.695, rangedDmg: 0.695, spellDmg: 0.695, monsterDmg: 1.40, selfHeal: 0.36, healOthers: 0.96, enemySaves: 3,  concealBypass: 15, incorpBypass: 10, dodgeBypassLeg: 2,  ccDuration: 0.88, champFrac: 0.20, reaperChance: 0.13 },
			{ skulls: 3,  meleeDmg: 0.595, rangedDmg: 0.595, spellDmg: 0.595, monsterDmg: 1.80, selfHeal: 0.32, healOthers: 0.92, enemySaves: 4,  concealBypass: 20, incorpBypass: 15, dodgeBypassLeg: 3,  ccDuration: 0.82, champFrac: 0.22, reaperChance: 0.16 },
			{ skulls: 4,  meleeDmg: 0.505, rangedDmg: 0.505, spellDmg: 0.505, monsterDmg: 2.36, selfHeal: 0.28, healOthers: 0.88, enemySaves: 6,  concealBypass: 25, incorpBypass: 20, dodgeBypassLeg: 4,  ccDuration: 0.77, champFrac: 0.24, reaperChance: 0.19 },
			{ skulls: 5,  meleeDmg: 0.425, rangedDmg: 0.425, spellDmg: 0.425, monsterDmg: 3.08, selfHeal: 0.24, healOthers: 0.84, enemySaves: 7,  concealBypass: 30, incorpBypass: 25, dodgeBypassLeg: 5,  ccDuration: 0.72, champFrac: 0.26, reaperChance: 0.22 },
			{ skulls: 6,  meleeDmg: 0.355, rangedDmg: 0.355, spellDmg: 0.355, monsterDmg: 3.96, selfHeal: 0.20, healOthers: 0.80, enemySaves: 9,  concealBypass: 30, incorpBypass: 30, dodgeBypassLeg: 6,  ccDuration: 0.67, champFrac: 0.27, reaperChance: 0.25 },
			{ skulls: 7,  meleeDmg: 0.295, rangedDmg: 0.295, spellDmg: 0.295, monsterDmg: 5.00, selfHeal: 0.16, healOthers: 0.76, enemySaves: 10, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 7,  ccDuration: 0.62, champFrac: 0.29, reaperChance: 0.28 },
			{ skulls: 8,  meleeDmg: 0.248, rangedDmg: 0.248, spellDmg: 0.248, monsterDmg: 6.20, selfHeal: 0.12, healOthers: 0.72, enemySaves: 12, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 8,  ccDuration: 0.57, champFrac: 0.30, reaperChance: 0.31 },
			{ skulls: 9,  meleeDmg: 0.210, rangedDmg: 0.210, spellDmg: 0.210, monsterDmg: 7.56, selfHeal: 0.08, healOthers: 0.68, enemySaves: 13, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 9,  ccDuration: 0.53, champFrac: 0.32, reaperChance: 0.34 },
			{ skulls: 10, meleeDmg: 0.180, rangedDmg: 0.180, spellDmg: 0.180, monsterDmg: 9.08, selfHeal: 0.04, healOthers: 0.64, enemySaves: 15, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 10, ccDuration: 0.49, champFrac: 0.34, reaperChance: 0.37 }
		]
	},
	classic: {
		dungeon: [
			null,
			{ skulls: 1,  meleeDmg: 0.7692, rangedDmg: 0.7692, spellDmg: 0.7692, monsterDmg: 1.20, selfHeal: 0.40, healOthers: 1.00, enemySaves: 1,  concealBypass: 10, incorpBypass: 5,  dodgeBypassLeg: 1,  ccDuration: 0.92, champFrac: 0.22, reaperChance: 0.14 },
			{ skulls: 2,  meleeDmg: 0.6667, rangedDmg: 0.6667, spellDmg: 0.6667, monsterDmg: 1.50, selfHeal: 0.36, healOthers: 0.96, enemySaves: 3,  concealBypass: 15, incorpBypass: 10, dodgeBypassLeg: 2,  ccDuration: 0.86, champFrac: 0.24, reaperChance: 0.18 },
			{ skulls: 3,  meleeDmg: 0.5556, rangedDmg: 0.5556, spellDmg: 0.5556, monsterDmg: 2.00, selfHeal: 0.32, healOthers: 0.92, enemySaves: 4,  concealBypass: 20, incorpBypass: 15, dodgeBypassLeg: 3,  ccDuration: 0.80, champFrac: 0.26, reaperChance: 0.22 },
			{ skulls: 4,  meleeDmg: 0.4545, rangedDmg: 0.4545, spellDmg: 0.4545, monsterDmg: 2.70, selfHeal: 0.28, healOthers: 0.88, enemySaves: 6,  concealBypass: 25, incorpBypass: 20, dodgeBypassLeg: 4,  ccDuration: 0.74, champFrac: 0.28, reaperChance: 0.26 },
			{ skulls: 5,  meleeDmg: 0.3704, rangedDmg: 0.3704, spellDmg: 0.3704, monsterDmg: 3.60, selfHeal: 0.24, healOthers: 0.84, enemySaves: 7,  concealBypass: 30, incorpBypass: 25, dodgeBypassLeg: 5,  ccDuration: 0.68, champFrac: 0.30, reaperChance: 0.30 },
			{ skulls: 6,  meleeDmg: 0.3030, rangedDmg: 0.3030, spellDmg: 0.3030, monsterDmg: 4.70, selfHeal: 0.20, healOthers: 0.80, enemySaves: 9,  concealBypass: 30, incorpBypass: 30, dodgeBypassLeg: 6,  ccDuration: 0.62, champFrac: 0.31, reaperChance: 0.34 },
			{ skulls: 7,  meleeDmg: 0.2500, rangedDmg: 0.2500, spellDmg: 0.2300, monsterDmg: 6.00, selfHeal: 0.16, healOthers: 0.76, enemySaves: 10, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 7,  ccDuration: 0.56, champFrac: 0.33, reaperChance: 0.38 },
			{ skulls: 8,  meleeDmg: 0.2083, rangedDmg: 0.2083, spellDmg: 0.1875, monsterDmg: 7.50, selfHeal: 0.12, healOthers: 0.72, enemySaves: 12, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 8,  ccDuration: 0.51, champFrac: 0.34, reaperChance: 0.42 },
			{ skulls: 9,  meleeDmg: 0.1786, rangedDmg: 0.1786, spellDmg: 0.1482, monsterDmg: 9.20, selfHeal: 0.08, healOthers: 0.68, enemySaves: 13, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 9,  ccDuration: 0.46, champFrac: 0.36, reaperChance: 0.46 },
			{ skulls: 10, meleeDmg: 0.1563, rangedDmg: 0.1563, spellDmg: 0.1063, monsterDmg: 11.10, selfHeal: 0.04, healOthers: 0.64, enemySaves: 15, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 10, ccDuration: 0.42, champFrac: 0.38, reaperChance: 0.50 }
		],
		raid: [
			null,
			{ skulls: 1,  meleeDmg: 0.8000, rangedDmg: 0.8000, spellDmg: 0.8000, monsterDmg: 1.16, selfHeal: 0.40, healOthers: 1.00, enemySaves: 1,  concealBypass: 10, incorpBypass: 5,  dodgeBypassLeg: 1,  ccDuration: 0.94, champFrac: 0.18, reaperChance: 0.10 },
			{ skulls: 2,  meleeDmg: 0.7000, rangedDmg: 0.7000, spellDmg: 0.7000, monsterDmg: 1.40, selfHeal: 0.36, healOthers: 0.96, enemySaves: 3,  concealBypass: 15, incorpBypass: 10, dodgeBypassLeg: 2,  ccDuration: 0.88, champFrac: 0.20, reaperChance: 0.13 },
			{ skulls: 3,  meleeDmg: 0.6000, rangedDmg: 0.6000, spellDmg: 0.6000, monsterDmg: 1.80, selfHeal: 0.32, healOthers: 0.92, enemySaves: 4,  concealBypass: 20, incorpBypass: 15, dodgeBypassLeg: 3,  ccDuration: 0.82, champFrac: 0.22, reaperChance: 0.16 },
			{ skulls: 4,  meleeDmg: 0.5000, rangedDmg: 0.5000, spellDmg: 0.5000, monsterDmg: 2.36, selfHeal: 0.28, healOthers: 0.88, enemySaves: 6,  concealBypass: 25, incorpBypass: 20, dodgeBypassLeg: 4,  ccDuration: 0.77, champFrac: 0.24, reaperChance: 0.19 },
			{ skulls: 5,  meleeDmg: 0.4200, rangedDmg: 0.4200, spellDmg: 0.4200, monsterDmg: 3.08, selfHeal: 0.24, healOthers: 0.84, enemySaves: 7,  concealBypass: 30, incorpBypass: 25, dodgeBypassLeg: 5,  ccDuration: 0.72, champFrac: 0.26, reaperChance: 0.22 },
			{ skulls: 6,  meleeDmg: 0.3500, rangedDmg: 0.3500, spellDmg: 0.3500, monsterDmg: 3.96, selfHeal: 0.20, healOthers: 0.80, enemySaves: 9,  concealBypass: 30, incorpBypass: 30, dodgeBypassLeg: 6,  ccDuration: 0.67, champFrac: 0.27, reaperChance: 0.25 },
			{ skulls: 7,  meleeDmg: 0.2900, rangedDmg: 0.2900, spellDmg: 0.2668, monsterDmg: 5.00, selfHeal: 0.16, healOthers: 0.76, enemySaves: 10, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 7,  ccDuration: 0.62, champFrac: 0.29, reaperChance: 0.28 },
			{ skulls: 8,  meleeDmg: 0.2450, rangedDmg: 0.2450, spellDmg: 0.2205, monsterDmg: 6.20, selfHeal: 0.12, healOthers: 0.72, enemySaves: 12, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 8,  ccDuration: 0.57, champFrac: 0.30, reaperChance: 0.31 },
			{ skulls: 9,  meleeDmg: 0.2100, rangedDmg: 0.2100, spellDmg: 0.1743, monsterDmg: 7.56, selfHeal: 0.08, healOthers: 0.68, enemySaves: 13, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 9,  ccDuration: 0.53, champFrac: 0.32, reaperChance: 0.34 },
			{ skulls: 10, meleeDmg: 0.1800, rangedDmg: 0.1800, spellDmg: 0.1224, monsterDmg: 9.08, selfHeal: 0.04, healOthers: 0.64, enemySaves: 15, concealBypass: 30, incorpBypass: 35, dodgeBypassLeg: 10, ccDuration: 0.49, champFrac: 0.34, reaperChance: 0.37 }
		]
	}
};

function get_Reaper_Scalars_For_Row(skulls, is_Raid, curve_Opt)
{
	const sk = Math.max(0, Math.min(10, Math.round(Number(skulls || 0))));
	if(sk <= 0) { return null; }
	const curve_Key = (curve_Opt || (typeof ddo_Prowess_Profile !== "undefined" && ddo_Prowess_Profile.reaper_Curve) || "u82") === "classic" ? "classic" : "u82";
	const bucket = DDO_REAPER_CONTROL_SCALARS[curve_Key] || DDO_REAPER_CONTROL_SCALARS.u82;
	const arr = is_Raid ? bucket.raid : bucket.dungeon;
	return arr[sk] || null;
}

// Computes exact weapon attack speed (standing & moving APM + hits/sec) from extracted DDO_WEAPON_ATTACK_PROFILES
function calc_Weapon_Style_APM(opts)
{
	const o = opts || {};
	const profiles = (typeof DDO_WEAPON_ATTACK_PROFILES !== "undefined") ? DDO_WEAPON_ATTACK_PROFILES : null;
	const style_Key = String(o.style || "thf_sword");
	const prof = (profiles && profiles[style_Key]) ? profiles[style_Key] : null;
	if(!prof)
	{
		return { stand_APM: 90, move_APM: 85, active_APM: 90, hits_Sec: 1.5, offhand_Mult: 1.0, style_Label: style_Key };
	}
	const bab_Idx = Math.max(0, Math.min(26, Math.round(Number(o.bab !== undefined ? o.bab : 15))));
	const bab_Stand = Number((prof.bab_Stand && prof.bab_Stand[bab_Idx]) || 0);
	const bab_Move  = Number((prof.bab_Move  && prof.bab_Move[bab_Idx])  || bab_Stand);

	// Additive stacking buckets on Speed.OverallMelee / Speed.OverallMissile
	const is_Melee = prof.mode === "melee";
	const is_Ranged = prof.mode === "ranged";
	const style_Bonus = is_Melee ? (Math.max(0, Number(o.style_Spd_Pct || 0)) / 100.0) : 0; // SWF +10/20/30%, Wolf +10/20%
	const enh_Bonus = Math.max(0, Number(o.enh_Spd_Pct || 15)) / 100.0; // Haste +15%, Alacrity +10..20%, Wind Stance
	const boost_Bonus = Math.max(0, Number(o.boost_Spd_Pct || 0)) / 100.0; // Action Boost: Haste +10..30%
	const feat_Bonus = is_Ranged
		? ((o.rapid_Shot ? 0.21 : 0) + (style_Key === "thrown" && o.quick_Draw ? 0.21 : 0))
		: 0;
	const other_Bonus = (Number(o.other_Spd_Pct || 0)) / 100.0; // Insight/Quality/Patience(-10%)
	const total_Spd_Bonus = style_Bonus + enh_Bonus + boost_Bonus + feat_Bonus + other_Bonus;

	const calc_One = (chain, bab_Mod) =>
	{
		const ch = (Array.isArray(chain) && chain.length > 0) ? chain : [0.625];
		let ch_Sum = 0;
		for(let i = 0; i < ch.length; i++) { ch_Sum += Number(ch[i] || 0.5); }
		const spd_Mult = Math.max(0.25, 1.0 + bab_Mod + total_Spd_Bonus);

		if(prof.reload_Base_Sec)
		{
			// Crossbow cycle: burst shot animation + dead zone + reload time
			const burst_N = Number(prof.burst_Shots || 1);
			const shot_Sec = ch_Sum / spd_Mult;
			const dead_Sec = Number(prof.dead_Zone_Sec || 0.30) * (burst_N > 1 ? 0.65 : 1.0);
			const reload_Mult = 1.0
				+ (o.rapid_Reload ? Number(prof.rapid_Reload_Bonus || 0) : 0)
				+ (o.rapid_Shot ? Number(prof.rapid_Shot_Reload || 0) : 0)
				+ enh_Bonus + boost_Bonus + Math.max(0, other_Bonus);
			const reload_Sec = Number(prof.reload_Base_Sec) / Math.max(0.4, reload_Mult);
			const cycle_Sec = Math.max(0.22, shot_Sec + dead_Sec + reload_Sec);
			return (60.0 * burst_N) / cycle_Sec;
		}
		if(prof.dead_Zone_Sec && style_Key === "bow")
		{
			const shot_Sec = (ch_Sum / spd_Mult) + Number(prof.dead_Zone_Sec || 0.30);
			return (60.0 * ch.length) / Math.max(0.25, shot_Sec);
		}
		const base_APM = (60.0 * ch.length) / Math.max(0.1, ch_Sum);
		return base_APM * spd_Mult;
	};

	const stand_APM = calc_One(prof.stand_Chain, bab_Stand);
	const move_APM  = calc_One(prof.move_Chain,  bab_Move);
	const move_Share = Math.max(0, Math.min(1, Number(o.move_Share !== undefined ? o.move_Share : (o.is_Moving ? 1 : 0))));
	const active_APM = stand_APM * (1.0 - move_Share) + move_APM * move_Share;

	// Offhand strike contribution (TWF / Handwraps / Claw): base 80% offhand + 50% (or 65% PTWF) offhand doublestrike ratio
	const oh_Base = Number(prof.offhand_Base || 0);
	const oh_Chance = oh_Base > 0 ? Math.max(0.2, Math.min(1.0, Number(o.offhand_Chance !== undefined ? o.offhand_Chance : oh_Base))) : 0;
	const ds_Raw = Math.max(0, Number(o.ds_Pct || 0));
	const ds_MH_Mult = calc_Effective_DS_Mult(ds_Raw);
	const oh_DS_Mult = calc_Effective_DS_Mult(ds_Raw * (o.ptwf ? 0.65 : 0.50));
	// Express offhand relative to main-hand DS so downstream multiplication by ds_MH_Mult yields exact total strikes!
	const offhand_Mult = oh_Chance > 0 ? (1.0 + oh_Chance * (oh_DS_Mult / Math.max(1.0, ds_MH_Mult))) : 1.0;

	return {
		style_Key: style_Key,
		style_Label: prof.label || style_Key,
		mode: prof.mode || "melee",
		stand_APM: Number(stand_APM.toFixed(1)),
		move_APM: Number(move_APM.toFixed(1)),
		active_APM: Number(active_APM.toFixed(1)),
		hits_Sec: Number(((active_APM / 60.0) * offhand_Mult).toFixed(2)),
		offhand_Mult: Number(offhand_Mult.toFixed(3)),
		strikethrough_Base: Boolean(prof.strikethrough_Base)
	};
}

const DDO_PROWESS_ARCHETYPES = {
	thf_melee:    { label: "⚔ 2H Strikethrough Melee", dmg_Channel: "meleeDmg",  aoe_Cap: 2.75, burst_Ratio: 1.35, instakill_Share: 0.00, cc_Uptime: 0.18, def_Bias: 1.08, self_Heal_Bias: 0.92 },
	twf_melee:    { label: "🗡 SWF / TWF Melee",        dmg_Channel: "meleeDmg",  aoe_Cap: 1.70, burst_Ratio: 1.25, instakill_Share: 0.08, cc_Uptime: 0.15, def_Bias: 1.00, self_Heal_Bias: 0.90 },
	ranged_ips:   { label: "🏹 Ranged / IPS / Inq",     dmg_Channel: "rangedDmg", aoe_Cap: 2.15, burst_Ratio: 1.40, instakill_Share: 0.00, cc_Uptime: 0.12, def_Bias: 1.12, self_Heal_Bias: 0.88 },
	aoe_nuker:    { label: "🔥 AoE Spell Nuker",        dmg_Channel: "spellDmg",  aoe_Cap: 4.60, burst_Ratio: 1.75, instakill_Share: 0.12, cc_Uptime: 0.25, def_Bias: 0.94, self_Heal_Bias: 0.95 },
	dc_instakill: { label: "💀 DC / Instakill Caster",  dmg_Channel: "spellDmg",  aoe_Cap: 3.10, burst_Ratio: 1.30, instakill_Share: 0.62, cc_Uptime: 0.68, def_Bias: 1.06, self_Heal_Bias: 1.05 },
	tank_hybrid:  { label: "🛡️ Tank / Self-Sustain",    dmg_Channel: "meleeDmg",  aoe_Cap: 2.00, burst_Ratio: 1.15, instakill_Share: 0.00, cc_Uptime: 0.22, def_Bias: 1.42, self_Heal_Bias: 1.28 }
};

// Curated fixed-clock / timed-wave / scripted-escort minimum floors (seconds) so high DPS cannot predict impossible clears
const DDO_FIXED_CLOCK_QUEST_FLOORS_SEC = {
	"Devil Assault": 900,
	"Protect Baudry's Interests": 300,
	"Hold for Reinforcements": 300,
	"Gladewatch Outpost Defense": 300,
	"The Faithful Departed": 360,
	"The Shroud": 480,
	"The Legendary Shroud": 540,
	"The Crucible": 420,
	"The Pit": 360,
	"Haverdashed": 95,
	"Stand Your Ground": 135,
	"The Last Stand": 300,
	"A Vision of Destruction": 300,
	"The Hound of Xoriat": 180,
	"Legend of the Shroud": 540,
	"Chronoscope": 300,
	"Legendary Chronoscope": 360,
	"The Chronoscope": 300,
	"Redemption": 210,
	"Sacrifices": 240,
	"The Collaborator": 180,
	"Stopping the Sahuagin": 210,
	"The Kobold's New Ringleader": 95,
	"The Kobolds' New Ringleader": 95,
	"Defiler of the Just": 360,
	"Demon Assault": 360,
	"The Archons' Trial": 300,
	"The Battle for Eveningstar": 300,
	"The Deal and the Demon": 240,
	"What Goes Up": 420,
	"Old Baba's Hut": 420,
	"The Curse of Strahd": 480,
	"Too Hot to Handle": 360,
	"Project Nemesis": 360,
	"Killing Time": 540,
	"Riding the Storm Out": 360,
	"The Dryad and the Demigod": 420,
	"Skeletons in the Closet": 420,
	"Fire Over Morgrave": 360,
	"Threats Old and New": 420,
	"Relentless": 420,
	"Terror of the Demon Lords": 420,
	"Spies in the House": 240,
	"The Coalescence Chamber": 360,
	"Let Sleeping Dust Lie": 210,
	"Rainbow in the Dark": 240,
	"Ritual Sacrifice": 240,
	"Running with the Devils": 240,
	"The Shadow Crypt": 210,
	"In The Flesh": 300
};

let ddo_Prowess_Profile = {
	offense_Pct: 100,
	defense_Pct: 100,
	archetype: "thf_melee",
	party_Size: 1,
	reaper_Points: 0,
	max_Skulls: 4,
	playstyle: "balanced",
	reaper_Curve: "u82",
	min_Swap_Net_Sec: 5,
	swap_Overhead_Sec: 1.5
};

function load_Prowess_Profile_From_Storage()
{
	try
	{
		const raw = localStorage.getItem("ddo_qt_prowess_v1");
		if(!raw) { return; }
		const p = JSON.parse(raw);
		if(p && typeof p === "object")
		{
			ddo_Prowess_Profile = Object.assign({}, ddo_Prowess_Profile, p);
			ddo_Prowess_Profile.offense_Pct = Math.max(25, Math.min(400, Number(ddo_Prowess_Profile.offense_Pct || 100)));
			ddo_Prowess_Profile.defense_Pct = Math.max(25, Math.min(400, Number(ddo_Prowess_Profile.defense_Pct || 100)));
			ddo_Prowess_Profile.party_Size = Math.max(1, Math.min(6, Math.round(Number(ddo_Prowess_Profile.party_Size || 1))));
			ddo_Prowess_Profile.reaper_Points = Math.max(0, Math.min(156, Math.round(Number(ddo_Prowess_Profile.reaper_Points || 0))));
			ddo_Prowess_Profile.max_Skulls = Math.max(0, Math.min(10, Math.round(Number(ddo_Prowess_Profile.max_Skulls !== undefined ? ddo_Prowess_Profile.max_Skulls : 4))));
			if(!DDO_PROWESS_ARCHETYPES[ddo_Prowess_Profile.archetype]) { ddo_Prowess_Profile.archetype = "thf_melee"; }
			if(!["zerg", "balanced", "clear"].includes(ddo_Prowess_Profile.playstyle)) { ddo_Prowess_Profile.playstyle = "balanced"; }
			if(!["u82", "classic"].includes(ddo_Prowess_Profile.reaper_Curve)) { ddo_Prowess_Profile.reaper_Curve = "u82"; }
			ddo_Prowess_Profile.min_Swap_Net_Sec = Math.max(0, Math.min(120, Number(ddo_Prowess_Profile.min_Swap_Net_Sec !== undefined ? ddo_Prowess_Profile.min_Swap_Net_Sec : 5)));
			ddo_Prowess_Profile.swap_Overhead_Sec = Math.max(0.2, Math.min(10, Number(ddo_Prowess_Profile.swap_Overhead_Sec !== undefined ? ddo_Prowess_Profile.swap_Overhead_Sec : 1.5)));
		}
	}
	catch(e) {}
}

function save_Prowess_Profile_To_Storage()
{
	try { localStorage.setItem("ddo_qt_prowess_v1", JSON.stringify(ddo_Prowess_Profile)); } catch(e) {}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function get_Prowess_Profile_For_Save()
{
	return JSON.parse(JSON.stringify(ddo_Prowess_Profile));
}

function restore_Prowess_Profile_From_Save(saved)
{
	if(!saved || typeof saved !== "object") { return; }
	ddo_Prowess_Profile = Object.assign({}, ddo_Prowess_Profile, saved);
}

function on_Prowess_Field_Changed(field, raw_Val)
{
	if(field === "archetype" || field === "playstyle" || field === "reaper_Curve")
	{
		ddo_Prowess_Profile[field] = String(raw_Val || "");
	}
	else
	{
		const n = Number(raw_Val);
		if(!Number.isFinite(n)) { return; }
		if(field === "offense_Pct" || field === "defense_Pct") { ddo_Prowess_Profile[field] = Math.max(25, Math.min(400, Math.round(n))); }
		else if(field === "party_Size") { ddo_Prowess_Profile[field] = Math.max(1, Math.min(6, Math.round(n))); }
		else if(field === "reaper_Points") { ddo_Prowess_Profile[field] = Math.max(0, Math.min(156, Math.round(n))); }
		else if(field === "max_Skulls") { ddo_Prowess_Profile[field] = Math.max(0, Math.min(10, Math.round(n))); }
		else if(field === "min_Swap_Net_Sec") { ddo_Prowess_Profile[field] = Math.max(0, Math.min(120, Number(n.toFixed(1)))); }
		else if(field === "swap_Overhead_Sec") { ddo_Prowess_Profile[field] = Math.max(0.2, Math.min(10, Number(n.toFixed(1)))); }
	}
	save_Prowess_Profile_To_Storage();
	if(typeof render_Combat_Calculator_Tab === "function")
	{
		const host = document.getElementById("pl_Panel_combat_calc");
		if(host && host.style.display !== "none") { render_Combat_Calculator_Tab(); }
	}
	if(typeof active_Hub_Map_View_Layer !== "undefined" && active_Hub_Map_View_Layer === "quest" && typeof render_Quest_Interior_Map_View === "function")
	{
		render_Quest_Interior_Map_View();
	}
}

function apply_Rotation_Result_To_Prowess(rot_Res, lvl_Opt, archetype_Opt)
{
	if(!rot_Res || !Number.isFinite(Number(rot_Res.sustained_DPS))) { return null; }
	const lvl = Math.max(1, Math.min(34, Number(lvl_Opt || (typeof combat_Calc_State !== "undefined" && combat_Calc_State.scale_Level) || 15)));
	const bench_DPS = 28 + Math.pow(lvl, 1.92) * 5.2;
	// Normalize against the selected difficulty's outgoing Reaper scalar so Prowess reflects true build power cleanly
	const out_S = Math.max(0.08, Number(rot_Res.reaper_Out_Scalar || 1.0));
	const norm_DPS = Number(rot_Res.sustained_DPS) / out_S;
	const off_Pct = Math.max(25, Math.min(400, Math.round((norm_DPS / Math.max(1, bench_DPS)) * 100)));
	ddo_Prowess_Profile.offense_Pct = off_Pct;
	if(archetype_Opt && DDO_PROWESS_ARCHETYPES[archetype_Opt])
	{
		ddo_Prowess_Profile.archetype = archetype_Opt;
	}
	save_Prowess_Profile_To_Storage();
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message("Synced Rotation Sim (" + Math.round(rot_Res.sustained_DPS).toLocaleString() + " DPS) → Offense Prowess " + off_Pct + "%!", 2800);
	}
	if(typeof render_Combat_Calculator_Tab === "function") { render_Combat_Calculator_Tab(); }
	if(typeof active_Hub_Map_View_Layer !== "undefined" && active_Hub_Map_View_Layer === "quest" && typeof render_Quest_Interior_Map_View === "function")
	{
		render_Quest_Interior_Map_View();
	}
	return { offense_Pct: off_Pct };
}

function derive_Prowess_From_Combat_Calc()
{
	if(typeof combat_Calc_State === "undefined" || !combat_Calc_State) { return null; }
	const c = combat_Calc_State;
	const lvl = Math.max(1, Math.min(34, Number(c.scale_Level || (typeof get_Effective_Level === "function" ? get_Effective_Level() : 10) || 10)));
	const is_Spell = c.mode === "spell";

	// Map combat_Calc_State preset/mode to archetype cleanly
	let arch = ddo_Prowess_Profile.archetype || "thf_melee";
	if(c.preset === "melee_thf") { arch = "thf_melee"; }
	else if(c.preset === "ranged_inq") { arch = "ranged_ips"; }
	else if(c.preset === "nuker_fire" || c.preset === "nuker_light") { arch = "aoe_nuker"; }
	else if(c.preset === "tank_hc") { arch = "tank_hybrid"; }
	else if(is_Spell) { arch = "aoe_nuker"; }

	// Compute raw effective DPS vs at-level 100% benchmark curve (using exact >100% 50%-scaling DS formula!)
	const power_M = 1.0 + Math.max(0, Number(c.power || 0)) / 100.0;
	const ds_M = is_Spell ? 1.0 : calc_Effective_DS_Mult(c.ds_Pct || 0);
	const crit_P = is_Spell
		? Math.max(0, Math.min(1, Number(c.spell_Crit_Pct || 0) / 100.0))
		: Math.max(0.05, Math.min(0.85, (21 - Math.max(2, Math.min(20, Number(c.crit_Min || 19)))) / 20.0));
	const crit_M = is_Spell ? Math.max(1.5, Number(c.spell_Crit_Mult || 2.0)) : Math.max(2.0, Number(c.crit_Mult || 3.0));
	const cur_DPS = Math.max(1, Number(c.base_Dmg || 40) * power_M * (1.0 + crit_P * (crit_M - 1.0)) * ds_M * Math.max(0.2, Number(c.attacks_Sec || 1.5)));
	// 100% at-level DPS benchmark (L1 ~45, L10 ~420, L20 ~1450, L32 ~5400)
	const bench_DPS = 28 + Math.pow(lvl, 1.92) * 5.2;
	const off_Pct = Math.max(30, Math.min(350, Math.round((cur_DPS / Math.max(1, bench_DPS)) * 100)));

	// Compute EHP vs at-level 100% defense benchmark curve
	const hp_V = Math.max(50, Number(c.hp || 400));
	const prr_Mit = 100.0 / (100.0 + Math.max(0, Number(c.prr || 0)));
	const mrr_Mit = 100.0 / (100.0 + Math.max(0, Number(c.mrr || 0)));
	const dodge_F = 1.0 - Math.min(0.55, Math.max(0, Number(c.dodge || 0)) / 100.0);
	const conc_F = 1.0 - Math.min(0.45, Math.max(0, Number(c.conceal || 0)) / 100.0) * 0.65;
	const fort_Bonus = Number(c.fort || 0) >= 100 ? 1.08 : 0.85;
	const dw_Bonus = c.death_Ward ? 1.05 : 0.92;
	const eff_EHP = (hp_V / Math.max(0.12, (0.65 * prr_Mit * dodge_F * conc_F + 0.35 * mrr_Mit))) * fort_Bonus * dw_Bonus;
	// 100% at-level EHP benchmark (L1 ~180, L10 ~1750, L20 ~5200, L32 ~16500)
	const bench_EHP = 120 + Math.pow(lvl, 1.85) * 23.0;
	const def_Pct = Math.max(30, Math.min(350, Math.round((eff_EHP / Math.max(1, bench_EHP)) * 100)));

	ddo_Prowess_Profile.offense_Pct = off_Pct;
	ddo_Prowess_Profile.defense_Pct = def_Pct;
	ddo_Prowess_Profile.archetype = arch;
	save_Prowess_Profile_To_Storage();
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message("Derived Prowess from Build Stats (L" + lvl + "): Offense " + off_Pct + "% · Defense " + def_Pct + "%", 2600);
	}
	if(typeof render_Combat_Calculator_Tab === "function") { render_Combat_Calculator_Tab(); }
	if(typeof active_Hub_Map_View_Layer !== "undefined" && active_Hub_Map_View_Layer === "quest" && typeof render_Quest_Interior_Map_View === "function")
	{
		render_Quest_Interior_Map_View();
	}
	return { offense_Pct: off_Pct, defense_Pct: def_Pct, archetype: arch };
}

function parse_Sim_Difficulty_Spec(diff_Key)
{
	const k = String(diff_Key || "Elite").trim();
	if(k === "Casual") { return { key: "Casual", label: "Casual", base: "Casual", is_Reaper: false, skulls: 0 }; }
	if(k === "Normal") { return { key: "Normal", label: "Normal", base: "Normal", is_Reaper: false, skulls: 0 }; }
	if(k === "Hard")   { return { key: "Hard",   label: "Hard",   base: "Hard",   is_Reaper: false, skulls: 0 }; }
	if(k === "Elite")  { return { key: "Elite",  label: "Elite",  base: "Elite",  is_Reaper: false, skulls: 0 }; }
	const m = /^R(\d+)$/i.exec(k);
	if(m)
	{
		const sk = Math.max(1, Math.min(10, Number(m[1])));
		return { key: "R" + sk, label: "R" + sk, base: "Reaper", is_Reaper: true, skulls: sk };
	}
	if(k === "Reaper")
	{
		const sk = (typeof get_Preferred_Reaper_Level === "function")
			? get_Preferred_Reaper_Level(null)
			: Math.max(1, Math.min(10, Number((typeof assumed_Reaper_Level_Input_Box_Element !== "undefined" && assumed_Reaper_Level_Input_Box_Element) ? assumed_Reaper_Level_Input_Box_Element.value : 1)));
		return { key: "R" + sk, label: "R" + sk, base: "Reaper", is_Reaper: true, skulls: sk };
	}
	return { key: "Elite", label: "Elite", base: "Elite", is_Reaper: false, skulls: 0 };
}

function get_Quest_Roster_Stats_For_Sim(row, quest_Opt)
{
	const qid = (row && typeof get_Row_ID === "function") ? get_Row_ID(row) : (row ? (row.adventure_Tier + "::" + row.adventure_Name) : "");
	const lvl = Math.max(1, Number((row && row.level) || (quest_Opt && quest_Opt.level) || 1));
	const is_Raid = Boolean(row && (row.adventure_Type === "Raid" || (Array.isArray(row.quest_Tags) && row.quest_Tags.includes("Raid"))));
	const cd_Info = (row && typeof get_Effective_Combat_Difficulty === "function") ? get_Effective_Combat_Difficulty(row) : null;
	const cd_Rating = cd_Info ? Math.max(1, Math.min(5, Number(cd_Info.rating || 2))) : 2;

	const bestiary = (qid && typeof DEFAULT_QUEST_BESTIARY_ENEMIES !== "undefined" && Array.isArray(DEFAULT_QUEST_BESTIARY_ENEMIES[qid]))
		? DEFAULT_QUEST_BESTIARY_ENEMIES[qid]
		: null;
	const dangers = (qid && typeof DEFAULT_QUEST_DANGERS !== "undefined" && Array.isArray(DEFAULT_QUEST_DANGERS[qid]))
		? DEFAULT_QUEST_DANGERS[qid]
		: [];

	let total_Mobs = 0;
	let pack_Count = 0;
	let boss_Weight = 0;
	let avg_Fort = 0;
	let has_Antimagic = false;
	let has_Neg_Lvl = false;
	let dot_Count = 0;
	let is_Wave_Quest = false;
	let turret_Mobs = 0;
	let asleep_Mobs = 0;
	let pack_Link_Mobs = 0;
	let manual_Ambush_Mobs = 0;
	let long_Leash_Mobs = 0;
	let no_Reaper_Mobs = 0;
	let epic_Only_Mobs = 0;
	let heroic_Only_Mobs = 0;
	let hard_Plus_Mobs = 0;
	let elite_Plus_Mobs = 0;
	let auto_Scaling_Mobs = 0;
	let story_Phase_Npcs = 0;
	let wave_Gen_Count = 0;
	let unlocalized_Mobs = 0;
	let da_Disabled = false;
	let da_Thresholds = null;
	const is_Heroic_Tier = (row && row.adventure_Tier === "Heroic") || (!row && lvl < 20);

	if(quest_Opt && quest_Opt.encounter_Summary && Number(quest_Opt.encounter_Summary.total_Mobs || 0) > 0)
	{
		const es = quest_Opt.encounter_Summary;
		total_Mobs = Number(es.total_Mobs || 0);
		unlocalized_Mobs = (es.unlocalized_Mobs !== undefined)
			? Number(es.unlocalized_Mobs || 0)
			: Number((quest_Opt.enemy_Layer && quest_Opt.enemy_Layer.unlocalized && quest_Opt.enemy_Layer.unlocalized.cnt) || es.estimated_Mobs || 0);
		epic_Only_Mobs = Number(es.epic_Only_Mobs || 0);
		heroic_Only_Mobs = Number(es.heroic_Only_Mobs || 0);
		hard_Plus_Mobs = Number(es.hard_Plus_Mobs || 0);
		elite_Plus_Mobs = Number(es.elite_Plus_Mobs || 0);
		auto_Scaling_Mobs = Number(es.auto_Scaling_Mobs || 0);
		story_Phase_Npcs = Number(es.story_Phase_Npcs || 0);
		wave_Gen_Count = Number(es.wave_Gen_Count || 0);
		if(is_Heroic_Tier && epic_Only_Mobs > 0 && total_Mobs > epic_Only_Mobs)
		{
			total_Mobs = Math.max(1, total_Mobs - epic_Only_Mobs);
		}
		else if(!is_Heroic_Tier && heroic_Only_Mobs > 0 && total_Mobs > heroic_Only_Mobs)
		{
			total_Mobs = Math.max(1, total_Mobs - heroic_Only_Mobs);
		}
		pack_Count = Math.max(1, Number(es.pack_Count || Math.round(total_Mobs / 5)));
		turret_Mobs = Number(es.turret_Mobs || 0);
		asleep_Mobs = Number(es.asleep_Mobs || 0);
		pack_Link_Mobs = Number(es.pack_Link_Mobs || 0);
		manual_Ambush_Mobs = Number(es.manual_Ambush_Mobs || 0);
		long_Leash_Mobs = Number(es.long_Leash_Mobs || 0);
		no_Reaper_Mobs = Number(es.no_Reaper_Mobs || 0);
		da_Disabled = Boolean(es.da_Disabled || (quest_Opt.enemy_Layer && quest_Opt.enemy_Layer.da && quest_Opt.enemy_Layer.da.disabled));
		if(Array.isArray(es.da_Thresholds) && es.da_Thresholds.length >= 4) { da_Thresholds = es.da_Thresholds; }
		else if(quest_Opt.enemy_Layer && quest_Opt.enemy_Layer.da && Array.isArray(quest_Opt.enemy_Layer.da.thresholds) && quest_Opt.enemy_Layer.da.thresholds.length >= 4) { da_Thresholds = quest_Opt.enemy_Layer.da.thresholds; }
		if((quest_Opt.completion_Graph && quest_Opt.completion_Graph.archetype === "wave_arena") || wave_Gen_Count >= 2) { is_Wave_Quest = true; }
	}
	if(bestiary && bestiary.length > 0)
	{
		let b_Mobs = 0;
		let fort_Sum = 0;
		for(let i = 0; i < bestiary.length; i++)
		{
			const e = bestiary[i];
			const k = Math.max(1, Number(e.k || 1));
			b_Mobs += k;
			const st = (e.st || e.s) || {};
			fort_Sum += Number(st.ft !== undefined ? st.ft : (st.fort || 0)) * k;
			if(k <= 2 && Number(st.hp || 0) > 0) { boss_Weight += 1; }
		}
		if(total_Mobs <= 0) { total_Mobs = b_Mobs; pack_Count = Math.max(2, Math.round(b_Mobs / 5.5)); }
		avg_Fort = b_Mobs > 0 ? (fort_Sum / b_Mobs) : 0;
	}
	for(let i = 0; i < dangers.length; i++)
	{
		const dk = String((dangers[i] && dangers[i].k) || "");
		if(dk === "antimagic") { has_Antimagic = true; }
		else if(dk === "dot_neg" || dk === "neg_lvl") { has_Neg_Lvl = true; }
		else if(dk.startsWith("dot_")) { dot_Count++; }
	}
	if(total_Mobs <= 0)
	{
		const base_Min = Number((row && row.base_Time && (row.base_Time[typeof active_Timing_Profile_Name !== "undefined" ? active_Timing_Profile_Name : "Default"] || row.base_Time.Default)) || 5);
		total_Mobs = Math.max(12, Math.round(base_Min * 7.5));
		pack_Count = Math.max(3, Math.round(total_Mobs / 5.5));
	}
	const avg_Pack_Size = Math.max(1.5, Math.min(12, total_Mobs / Math.max(1, pack_Count)));
	const q_Name = (row && row.adventure_Name) || (quest_Opt && quest_Opt.quest_Name) || "";
	const clock_Floor_Sec = Number(DDO_FIXED_CLOCK_QUEST_FLOORS_SEC[q_Name] || 0);

	return {
		lvl: lvl,
		is_Raid: is_Raid,
		cd_Rating: cd_Rating,
		total_Mobs: total_Mobs,
		pack_Count: pack_Count,
		avg_Pack_Size: avg_Pack_Size,
		boss_Weight: Math.max(1, boss_Weight),
		avg_Fort: avg_Fort,
		has_Antimagic: has_Antimagic,
		has_Neg_Lvl: has_Neg_Lvl,
		dot_Count: dot_Count,
		is_Wave_Quest: is_Wave_Quest,
		clock_Floor_Sec: clock_Floor_Sec,
		turret_Mobs: turret_Mobs,
		asleep_Mobs: asleep_Mobs,
		pack_Link_Mobs: pack_Link_Mobs,
		manual_Ambush_Mobs: manual_Ambush_Mobs,
		long_Leash_Mobs: long_Leash_Mobs,
		no_Reaper_Mobs: no_Reaper_Mobs,
		epic_Only_Mobs: epic_Only_Mobs,
		heroic_Only_Mobs: heroic_Only_Mobs,
		hard_Plus_Mobs: hard_Plus_Mobs,
		elite_Plus_Mobs: elite_Plus_Mobs,
		auto_Scaling_Mobs: auto_Scaling_Mobs,
		story_Phase_Npcs: story_Phase_Npcs,
		wave_Gen_Count: wave_Gen_Count,
		unlocalized_Mobs: unlocalized_Mobs,
		da_Disabled: da_Disabled,
		da_Thresholds: da_Thresholds
	};
}

function simulate_Quest_Combat_For_Difficulty(row, diff_Key, quest_Opt, profile_Opt)
{
	const prof = profile_Opt || ddo_Prowess_Profile;
	const spec = parse_Sim_Difficulty_Spec(diff_Key);
	const arch = DDO_PROWESS_ARCHETYPES[prof.archetype] || DDO_PROWESS_ARCHETYPES.thf_melee;
	const st = get_Quest_Roster_Stats_For_Sim(row, quest_Opt);

	const off_Mult = Math.max(0.25, Math.min(4.0, Number(prof.offense_Pct || 100) / 100.0));
	const def_Mult = Math.max(0.25, Math.min(4.0, Number(prof.defense_Pct || 100) / 100.0)) * arch.def_Bias;
	const party_N = Math.max(1, Math.min(6, Number(prof.party_Size || 1)));
	const rp = Math.max(0, Math.min(156, Number(prof.reaper_Points || 0)));

	// Reaper points confer meaningful HP, Power, and DC bonuses strictly inside Reaper instances
	const rp_Off_Bonus = spec.is_Reaper ? (1.0 + Math.min(0.42, rp * 0.0045)) : 1.0;
	const rp_Def_Bonus = spec.is_Reaper ? (1.0 + Math.min(0.55, rp * 0.0065)) : 1.0;

	// Base difficulty HP & Damage multipliers + Dungeon Scaling (active on Casual/Normal/Hard, OFF on Elite & Reaper!)
	const d_Scale_HP  = (spec.base === "Casual" || spec.base === "Normal" || spec.base === "Hard") ? (0.62 + 0.076 * (party_N - 1)) : 1.0;
	const d_Scale_Dmg = (spec.base === "Casual" || spec.base === "Normal" || spec.base === "Hard") ? (0.68 + 0.064 * (party_N - 1)) : 1.0;
	let base_HP_M = 1.0;
	let base_Dmg_M = 1.0;
	if(spec.base === "Casual")      { base_HP_M = 0.42 * d_Scale_HP; base_Dmg_M = 0.36 * d_Scale_Dmg; }
	else if(spec.base === "Normal") { base_HP_M = 0.64 * d_Scale_HP; base_Dmg_M = 0.56 * d_Scale_Dmg; }
	else if(spec.base === "Hard")   { base_HP_M = 0.82 * d_Scale_HP; base_Dmg_M = 0.78 * d_Scale_Dmg; }
	else                            { base_HP_M = 1.00;              base_Dmg_M = 1.00; }

	// Empirical + Update 82 ReaperControl scalars
	const r_Ch = spec.is_Reaper ? get_Reaper_Scalars_For_Row(spec.skulls, st.is_Raid, prof.reaper_Curve) : null;
	const out_Dmg_Scalar = r_Ch ? r_Ch[arch.dmg_Channel] : 1.0;
	const mon_Dmg_Scalar = r_Ch ? r_Ch.monsterDmg : 1.0;
	const self_Heal_Scalar = r_Ch ? r_Ch.selfHeal : 1.0;
	const heal_Others_Scalar = r_Ch ? r_Ch.healOthers : 1.0;
	const cc_Scalar = r_Ch ? r_Ch.ccDuration : 1.0;
	const champ_Frac = r_Ch ? r_Ch.champFrac : (spec.base === "Elite" ? 0.18 : (spec.base === "Hard" ? 0.10 : 0.0));
	const no_Reaper_Frac = Math.min(0.95, Number(st.no_Reaper_Mobs || 0) / Math.max(1, st.total_Mobs));
	const reaper_Spawn_Frac = r_Ch ? (r_Ch.reaperChance * (1.0 - no_Reaper_Frac)) : 0.0;
	const enemy_Saves_Add = r_Ch ? r_Ch.enemySaves : 0;

	// Party DPS & heal-others synergy (Exact Reaper Self-Heal vs Heal-Others gap!)
	const party_DPS_Mult = 1.0 + (party_N - 1) * 0.72;
	const eff_Heal_Scalar = party_N === 1
		? self_Heal_Scalar
		: (self_Heal_Scalar * 0.25 + heal_Others_Scalar * 0.75);

	// Effective AoE concurrency, Reaper -25% Helpless penalty, & Instakill bypass of Reaper outgoing damage reduction
	const eff_AoE = Math.min(st.avg_Pack_Size, 1.0 + (arch.aoe_Cap - 1.0) * 0.85);
	// Enemy Reaper saves (+1..+15) tax CC and Instakill reliability on higher skulls
	const dc_Save_Factor = spec.is_Reaper ? Math.max(0.42, 1.0 - Math.max(0, enemy_Saves_Add - (off_Mult - 1.0) * 10) * 0.025) : 1.0;
	const cc_Uptime = Math.min(0.85, arch.cc_Uptime * cc_Scalar * dc_Save_Factor * (off_Mult >= 1.0 ? 1.06 : 0.90));
	const helpless_Bonus = spec.is_Reaper ? 0.25 : 0.50; // Exact -25% helpless damage on all Reaper
	const helpless_Mult = 1.0 + cc_Uptime * helpless_Bonus;
	// Instakills ignore Reaper outgoing damage penalty on non-boss trash (scaled by DC prowess vs Reaper saves)
	const ik_Eff = arch.instakill_Share * dc_Save_Factor * Math.min(1.15, Math.pow(off_Mult * rp_Off_Bonus, 0.45)) * (st.is_Raid ? 0.35 : 0.82);
	const eff_Out_Dmg_Vs_Trash = (1.0 - ik_Eff) * out_Dmg_Scalar * helpless_Mult + ik_Eff * 0.92;
	// Red-named bosses cannot be instakilled or held helpless
	const eff_Out_Dmg_Vs_Boss = out_Dmg_Scalar * (st.avg_Fort >= 75 && arch.dmg_Channel !== "spellDmg" ? 0.86 : 1.0);

	// Champion & Reaper extra HP overhead per pack
	const champ_HP_Add = champ_Frac * (spec.is_Reaper ? 0.55 : 0.35);
	const reaper_HP_Add = reaper_Spawn_Frac * (spec.skulls >= 7 ? 1.45 : (spec.skulls >= 5 ? 0.95 : 0.55));
	const pack_EHP_Mult = base_HP_M * (1.0 + champ_HP_Add + reaper_HP_Add);

	// Combat Difficulty rating adjusts inherent quest lethality/toughness (1=Easy .. 5=Brutal)
	const cd_Off_Factor = 0.78 + (st.cd_Rating - 1) * 0.14; // 0.78 .. 1.34
	// Behavioral modifiers: stationary turrets stay out of melee crowding & low DA; linked squads & long-leash chasers raise aggro pressure
	const mob_Denom = Math.max(1, st.total_Mobs);
	const turret_Frac = Math.min(0.85, Number(st.turret_Mobs || 0) / mob_Denom);
	const asleep_Frac = Math.min(0.80, Number(st.asleep_Mobs || 0) / mob_Denom);
	const pack_Link_Frac = Math.min(0.90, Number(st.pack_Link_Mobs || 0) / mob_Denom);
	const long_Leash_Frac = Math.min(0.90, Number(st.long_Leash_Mobs || 0) / mob_Denom);

	// Effective mobile Dungeon Alert chaser load (turreted mobs are tracked in a separate stationary DA array with low/zero chase pressure)
	const da_Orange = (st.da_Thresholds && Number(st.da_Thresholds[2]) > 0) ? Number(st.da_Thresholds[2]) : 20;
	const da_Active = !st.da_Disabled && da_Orange < 500;
	const mobile_Chasers = Math.max(0, st.total_Mobs - Number(st.turret_Mobs || 0) * 0.80 - Number(st.asleep_Mobs || 0) * 0.75) * (1.0 + long_Leash_Frac * 0.20);
	const zerg_DA_Ratio = (prof.playstyle === "zerg" && da_Active && !st.is_Wave_Quest)
		? Math.max(0, Math.min(1.6, (mobile_Chasers * 0.34) / Math.max(10, da_Orange)))
		: 0;
	const da_Harried_Hazard = zerg_DA_Ratio > 0.70 ? ((zerg_DA_Ratio - 0.70) * 0.24) : 0;
	const da_Harried_Slow_Sec = zerg_DA_Ratio > 0.80 ? Math.round((zerg_DA_Ratio - 0.80) * 28) : 0;

	const behav_Hazard = (pack_Link_Frac * 0.08) + da_Harried_Hazard - (turret_Frac * 0.06) - (asleep_Frac * 0.04);
	const cd_Def_Hazard = Math.max(0.55, 0.72 + (st.cd_Rating - 1) * 0.19 + (st.has_Antimagic ? 0.16 : 0) + (st.has_Neg_Lvl ? 0.08 : 0) + st.dot_Count * 0.06 + behav_Hazard);

	// Baseline table time split into Travel/Interact vs Combat shares
	const active_Prof_Name = (typeof active_Timing_Profile_Name !== "undefined" && active_Timing_Profile_Name) ? active_Timing_Profile_Name : "Default";
	const raw_Base_Min = Math.max(0.75, Number((row && row.base_Time && (row.base_Time[active_Prof_Name] || row.base_Time.Default)) || 5.0));
	// Zerging skips slightly more combat when mobs are stationary turrets or asleep, and slightly less when DA Harried slows travel
	const zerg_Skip_Adj = prof.playstyle === "zerg" ? Math.max(0.58, Math.min(0.78, 0.68 - turret_Frac * 0.06 - asleep_Frac * 0.05 + (zerg_DA_Ratio > 0.9 ? 0.05 : 0))) : 1.0;
	const play_Skip_Mult = prof.playstyle === "zerg" ? zerg_Skip_Adj : (prof.playstyle === "clear" ? 1.25 : 1.0);
	const combat_Share = st.is_Wave_Quest ? 0.68 : (st.is_Raid ? 0.62 : 0.46);
	const base_NonCombat_Sec = raw_Base_Min * 60.0 * (1.0 - combat_Share) + da_Harried_Slow_Sec;
	const base_Elite_Combat_Sec = raw_Base_Min * 60.0 * combat_Share * play_Skip_Mult;

	// Blend Trash (75%) + Boss (25%) effective TTK multiplier relative to 100%-prowess Elite baseline
	// Difficulty-gated generator spawns (Hard+/Elite+) & AutoScaling party-scaled mob counts drop out on C/N/H (100% spawn on Elite/Reaper!)
	let diff_Spawn_Ratio = 1.0;
	if(st.total_Mobs > 0)
	{
		if(st.hard_Plus_Mobs > 0 || st.elite_Plus_Mobs > 0)
		{
			const omit_N = (spec.base === "Casual" || spec.base === "Normal")
				? (st.hard_Plus_Mobs + st.elite_Plus_Mobs)
				: (spec.base === "Hard" ? st.elite_Plus_Mobs : 0);
			if(omit_N > 0) { diff_Spawn_Ratio = Math.max(0.55, (st.total_Mobs - omit_N) / st.total_Mobs); }
		}
		if(st.auto_Scaling_Mobs > 0 && (spec.base === "Casual" || spec.base === "Normal" || spec.base === "Hard"))
		{
			const as_Frac = Math.min(1.0, st.auto_Scaling_Mobs / st.total_Mobs);
			const as_Party_Keep = spec.base === "Casual"
				? Math.min(1.0, 0.60 + 0.080 * (party_N - 1))
				: (spec.base === "Normal"
					? Math.min(1.0, 0.68 + 0.064 * (party_N - 1))
					: Math.min(1.0, 0.80 + 0.040 * (party_N - 1)));
			diff_Spawn_Ratio *= (1.0 - as_Frac * (1.0 - as_Party_Keep));
		}
	}
	const aoe_Norm = Math.max(0.65, eff_AoE / 2.35);
	const trash_TTK_Mult = (pack_EHP_Mult * diff_Spawn_Ratio * cd_Off_Factor) / Math.max(0.05, off_Mult * rp_Off_Bonus * party_DPS_Mult * eff_Out_Dmg_Vs_Trash * aoe_Norm * (0.88 + 0.12 * arch.burst_Ratio));
	const boss_TTK_Mult  = (base_HP_M * cd_Off_Factor) / Math.max(0.05, off_Mult * rp_Off_Bonus * party_DPS_Mult * eff_Out_Dmg_Vs_Boss);
	const raw_Combat_Sec = base_Elite_Combat_Sec * (0.74 * trash_TTK_Mult + 0.26 * boss_TTK_Mult);

	// Defense & Survival Cliff Model (empirical +20%..+1010% enemy damage, Conceal/Incorp/Dodge bypass, Self vs Heal-Others gap!)
	const conceal_Pen = r_Ch ? (1.0 + (r_Ch.concealBypass / 100.0) * 0.22) : 1.0;
	const incorp_Pen  = r_Ch ? (1.0 + (r_Ch.incorpBypass  / 100.0) * 0.18) : 1.0;
	const dodge_Bypass_Pen = (r_Ch && st.lvl >= 20) ? (1.0 + (r_Ch.dodgeBypassLeg / 100.0) * 1.4) : 1.0;
	const eff_Mon_Dmg_Pressure = Math.pow(Math.max(0.25, mon_Dmg_Scalar), 0.72);
	const incoming_Pressure = base_Dmg_M * eff_Mon_Dmg_Pressure * cd_Def_Hazard * conceal_Pen * incorp_Pen * dodge_Bypass_Pen * (1.0 - cc_Uptime * 0.42);
	const player_Sustain = def_Mult * rp_Def_Bonus * arch.self_Heal_Bias * Math.pow(Math.max(0.04, eff_Heal_Scalar), 0.30) * (1.0 + (party_N - 1) * 0.24);
	const pressure_Ratio = incoming_Pressure / Math.max(0.15, player_Sustain);

	// Survival penalty: smooth healing GCD tax below 0.9, sharp kiting/shrine/wipe cliff above 1.15!
	let recovery_Sec = 0;
	let risk_Label = "Safe";
	let risk_Color = "#4ade80";
	let wipe_Risk_Pct = 0;
	if(pressure_Ratio <= 0.85)
	{
		recovery_Sec = raw_Combat_Sec * 0.03 * pressure_Ratio;
		risk_Label = "Safe";
		risk_Color = "#4ade80";
		wipe_Risk_Pct = Math.round(pressure_Ratio * 4);
	}
	else if(pressure_Ratio <= 1.22)
	{
		const ex = pressure_Ratio - 0.85;
		recovery_Sec = raw_Combat_Sec * (0.04 + ex * 0.55) + ex * 25;
		risk_Label = "Moderate";
		risk_Color = "#38bdf8";
		wipe_Risk_Pct = Math.round(5 + ex * 38);
	}
	else if(pressure_Ratio <= 1.65)
	{
		const ex = pressure_Ratio - 1.22;
		recovery_Sec = raw_Combat_Sec * (0.28 + ex * 1.15) + 25 + ex * 120;
		risk_Label = "Risky";
		risk_Color = "#fbbf24";
		wipe_Risk_Pct = Math.round(20 + ex * 95);
	}
	else
	{
		const ex = pressure_Ratio - 1.65;
		recovery_Sec = raw_Combat_Sec * (0.85 + Math.min(4.0, ex * 2.2)) + 90 + Math.min(480, ex * 240);
		risk_Label = "Wipe Cliff";
		risk_Color = "#f87171";
		wipe_Risk_Pct = Math.min(98, Math.round(62 + ex * 55));
	}

	const est_Combat_Sec = Math.max(8, Math.round(raw_Combat_Sec + recovery_Sec));
	const total_InQuest_Sec = Math.max(st.clock_Floor_Sec, Math.round(base_NonCombat_Sec + est_Combat_Sec));

	return {
		diff_Key: spec.key,
		diff_Label: spec.label,
		base_Diff: spec.base,
		is_Reaper: spec.is_Reaper,
		skulls: spec.skulls,
		combat_Sec: est_Combat_Sec,
		non_Combat_Sec: Math.round(base_NonCombat_Sec),
		recovery_Sec: Math.round(recovery_Sec),
		total_Sec: total_InQuest_Sec,
		total_Min: Number((total_InQuest_Sec / 60.0).toFixed(2)),
		clock_Capped: st.clock_Floor_Sec > 0 && total_InQuest_Sec <= st.clock_Floor_Sec + 1,
		pressure_Ratio: Number(pressure_Ratio.toFixed(2)),
		risk_Label: risk_Label,
		risk_Color: risk_Color,
		wipe_Risk_Pct: wipe_Risk_Pct,
		combat_Mult_Vs_Elite: Number((est_Combat_Sec / Math.max(1, base_Elite_Combat_Sec)).toFixed(2))
	};
}

// Scales individual Quest Map interior encounter combat durations cleanly using live Prowess + Difficulty!
function scale_Quest_Encounter_Combat_Sec(base_Sec, node, quest, row_Opt)
{
	const raw = Math.max(0, Number(base_Sec || 0));
	if(raw <= 0) { return 0; }
	let row = row_Opt || null;
	if(!row && quest && quest.quest_Name && typeof resolve_All_Table_Rows_For_Hub_Quest === "function")
	{
		const ms = resolve_All_Table_Rows_For_Hub_Quest(quest.quest_Name);
		if(ms && ms.length > 0) { row = ms[0].row; }
	}
	const diff = (row && typeof get_Effective_Difficulty === "function") ? get_Effective_Difficulty(row) : "Elite";
	const sim = simulate_Quest_Combat_For_Difficulty(row || { adventure_Name: (quest && quest.quest_Name) || "", level: (quest && quest.level) || 10 }, diff, quest, ddo_Prowess_Profile);
	// Clamp per-pack multiplier sensibly so extremes stay readable
	const mult = Math.max(0.28, Math.min(4.5, Number(sim.combat_Mult_Vs_Elite || 1.0)));
	return Math.max(1, Math.round(raw * mult));
}

function estimate_Row_Weight_At_Sim_Difficulty(row, diff_Spec)
{
	if(!row) { return { xp: 0, rxp: 0, weight: 0 }; }
	const base_XP = Number(row.base_Experience || 0);
	const cur_Diff = (typeof get_Effective_Difficulty === "function") ? get_Effective_Difficulty(row) : "Elite";
	const cur_Skulls = (cur_Diff === "Reaper" && typeof reaper_Skull_Count_Input_Box_Element !== "undefined" && reaper_Skull_Count_Input_Box_Element)
		? Math.max(1, Math.min(10, Number(reaper_Skull_Count_Input_Box_Element.value || 1)))
		: 0;

	// Relative difficulty XP multiplier using DDO's exact base difficulty + first-time + bravery ratios
	const diff_XP_Factor = (d, sk) =>
	{
		if(d === "Casual") { return 0.50; }
		if(d === "Normal") { return 1.00; }
		if(d === "Hard")   { return 1.25; }
		if(d === "Elite")  { return 1.80; }
		return 1.80 + 0.15 + Math.max(0, sk - 1) * 0.05; // Reaper gets Elite + First-Time Reaper bonus
	};
	const cur_F = diff_XP_Factor(cur_Diff, cur_Skulls);
	const tgt_F = diff_XP_Factor(diff_Spec.base, diff_Spec.skulls);
	const cur_Total_XP = Number(row.total_Experience !== undefined ? row.total_Experience : base_XP);
	const est_XP = Math.max(0, Math.round(cur_Total_XP * (tgt_F / Math.max(0.1, cur_F))));

	// Estimate Reaper XP at target skulls (Heroic/Epic/Legendary scaling)
	let est_RXP = 0;
	if(diff_Spec.is_Reaper && row.adventure_Type !== "Adventure Area")
	{
		const q_Lvl = Math.max(1, Number(row.level || 1));
		const len_F = Math.max(0.6, Math.min(2.6, Number((row.base_Time && row.base_Time.Default) || 5) / 5.5));
		const base_R1 = (50 + q_Lvl * 18) * len_F;
		est_RXP = Math.round(base_R1 * (1.0 + (diff_Spec.skulls - 1) * 0.45) * (q_Lvl >= 30 ? 2.0 : 1.0));
	}

	// Estimate Favor & Weight using live UI weights
	const cur_W = Number(row.total_Weight || 0);
	const exp_Div = (typeof experience_Weight_Input_Box_Element !== "undefined" && experience_Weight_Input_Box_Element) ? Number(experience_Weight_Input_Box_Element.value || 5000) : 5000;
	const rxp_Div = (typeof reaper_Experience_Weight_Input_Box_Element !== "undefined" && reaper_Experience_Weight_Input_Box_Element) ? Number(reaper_Experience_Weight_Input_Box_Element.value || 500) : 500;
	const fav_Div = (typeof favor_Weight_Input_Box_Element !== "undefined" && favor_Weight_Input_Box_Element) ? Number(favor_Weight_Input_Box_Element.value || 4) : 4;
	const base_Fav = Number(row.base_Favor || 0);
	const fav_At = (d) => (d === "Casual" ? 0 : (d === "Normal" ? base_Fav : (d === "Hard" ? base_Fav * 2 : base_Fav * 3)));
	const cur_Fav = fav_At(cur_Diff);
	const tgt_Fav = fav_At(diff_Spec.base);
	const cur_RXP_Live = Number(row.reaper_Experience || 0);

	// Delta from current live row weight so custom weights, loot wishlist, saga & cluster density are preserved accurately!
	let delta_W = 0;
	if(exp_Div > 0) { delta_W += (est_XP - cur_Total_XP) / exp_Div; }
	if(rxp_Div > 0) { delta_W += (est_RXP - cur_RXP_Live) / rxp_Div; }
	if(fav_Div > 0) { delta_W += (tgt_Fav - cur_Fav) / fav_Div; }
	// Named loot drop rate boost: Normal 10%, Hard 16%, Elite 33%, Reaper 33% + 1%/skull
	const loot_Boost = (diff_Spec.base === "Casual" ? -0.15 : (diff_Spec.base === "Normal" ? -0.08 : (diff_Spec.base === "Hard" ? -0.04 : (diff_Spec.is_Reaper ? diff_Spec.skulls * 0.015 : 0))));
	const est_Weight = Math.max(0.05, Number((cur_W + delta_W + loot_Boost).toFixed(2)));

	return { xp: est_XP, rxp: est_RXP, weight: est_Weight };
}

function recommend_Optimal_Difficulty_For_Row(row, quest_Opt, profile_Opt)
{
	if(!row || row.adventure_Type === "Adventure Area") { return null; }
	const prof = profile_Opt || ddo_Prowess_Profile;
	const max_Sk = Math.max(0, Math.min(10, Number(prof.max_Skulls !== undefined ? prof.max_Skulls : 4)));
	const base_T = Number((row.base_Time && (row.base_Time[typeof active_Timing_Profile_Name !== "undefined" ? active_Timing_Profile_Name : "Default"] || row.base_Time.Default)) || 5.0);
	const tot_T_Live = Number(row.total_Time || base_T);
	const travel_Min = Math.max(0, tot_T_Live - base_T);

	const candidates = ["Casual", "Normal", "Hard", "Elite"];
	for(let sk = 1; sk <= max_Sk; sk++) { candidates.push("R" + sk); }

	const all_Diffs = [];
	let best = null;
	for(let i = 0; i < candidates.length; i++)
	{
		const dk = candidates[i];
		const spec = parse_Sim_Difficulty_Spec(dk);
		const sim = simulate_Quest_Combat_For_Difficulty(row, dk, quest_Opt, prof);
		const rw = estimate_Row_Weight_At_Sim_Difficulty(row, spec);
		const full_Min = Math.max(0.35, Number((sim.total_Min + travel_Min).toFixed(2)));
		// Discount extreme wipe-cliff difficulties in recommendation score so suicidal skulls don't win on paper
		const risk_Factor = sim.risk_Label === "Wipe Cliff" ? 0.52 : (sim.risk_Label === "Risky" ? 0.84 : 1.0);
		const wt = Number((rw.weight / full_Min).toFixed(2));
		const score = Number((wt * risk_Factor).toFixed(3));
		const entry = Object.assign({}, sim, {
			travel_Min: Number(travel_Min.toFixed(2)),
			full_Min: full_Min,
			est_XP: rw.xp,
			est_RXP: rw.rxp,
			est_Weight: rw.weight,
			wt: wt,
			rec_Score: score
		});
		all_Diffs.push(entry);
		if(!best || entry.rec_Score > best.rec_Score) { best = entry; }
	}
	return { best: best, all_Diffs: all_Diffs, profile: prof };
}

/* ---------- Exact Piecewise PRR/MRR & Shared Party Debuff Coverage Matrix (V2) ---------- */

// DDO does NOT clamp enemy PRR/MRR at 0 when debuffed negative:
//   R >= 0 -> 100 / (100 + R)
//   R <  0 -> 1 + |R| / 100
function calc_Piecewise_Res_Mult(res_Val)
{
	const r = Number(res_Val || 0);
	if(!Number.isFinite(r)) { return 1.0; }
	if(r >= 0) { return 100.0 / (100.0 + r); }
	return 1.0 + Math.abs(r) / 100.0;
}

const DDO_SHARED_DEBUFF_CHANNEL_LIST = [
	{
		id: "vulnerable", label: "Universal Vulnerability (+20%)", short: "Vulnerable", cat: "vuln",
		max_Stacks: 20, dur_Sec: 3, proc_Prob: 1.0, icd_Sec: 1.0, icd_Scope: "source_entity", boss_Immune: false,
		all_Dmg_Pct_Per_Stack: 1,
		collisions: "Fetters of Unreality · LGS/Dino Vacuum · Elemental Words · Debilitating Arrows",
		item_Patterns: [/\bFetters of Unreality\b/i, /\bLegendary Vacuum\b/i, /\bVulnerability\s*\(Fetters/i, /\bVulnerability\b(?!\s*\((?:Fire|Cold|Acid|Electric|Sonic|Light)\))/i]
	},
	{
		id: "elem_vuln", label: "Elemental Vulnerability (+20%)", short: "Elem Vuln", cat: "vuln",
		max_Stacks: 20, dur_Sec: 3, proc_Prob: 1.0, icd_Sec: 1.0, icd_Scope: "source_entity", boss_Immune: false,
		elem_Dmg_Pct_Per_Stack: 1,
		collisions: "Vulnerability (Fire / Cold / Acid / Electric) · Stacks multiplicatively w/ Universal Vuln",
		item_Patterns: [/\bVulnerability\s*\((?:Fire|Cold|Acid|Electric|Sonic|Light)\)/i]
	},
	{
		id: "dust", label: "Legendary Dust (-35 PRR)", short: "Dust (-35 PRR)", cat: "prr_mrr",
		max_Stacks: 5, dur_Sec: 12, proc_Prob: 0.50, icd_Sec: 0.0, icd_Scope: "global", boss_Immune: false,
		prr_Per_Stack: -7,
		collisions: "LGS Dust · Dino Dust / Meltclaw · Soul Tear · Miserable Acid · Polycurse (0s ICD!)",
		item_Patterns: [/\bLegendary Dust\b/i, /\bMeltclaw\b/i, /\bSoul Tear\b/i]
	},
	{
		id: "ash", label: "Legendary Ash (-21 MRR)", short: "Ash (-21 MRR)", cat: "prr_mrr",
		max_Stacks: 3, dur_Sec: 12, proc_Prob: 0.50, icd_Sec: 0.0, icd_Scope: "global", boss_Immune: false,
		mrr_Per_Stack: -7,
		collisions: "LGS Ash · Dino Ash / Flameclaw · Mind Tear · Miserable Flames · Polycurse (0s ICD!)",
		item_Patterns: [/\bLegendary Ash\b/i, /\bFlameclaw\b/i, /\bMind Tear\b/i]
	},
	{
		id: "ooze", label: "Legendary Ooze (-10 PRR/MRR)", short: "Ooze (-10)", cat: "prr_mrr",
		max_Stacks: 1, dur_Sec: 12, proc_Prob: 1.0, icd_Sec: 0.0, icd_Scope: "global", boss_Immune: false,
		prr_Per_Stack: -10, mrr_Per_Stack: -10,
		collisions: "LGS Ooze · Dino Bone Ooze · Melted Armor (100% proc, stacks w/ Dust & Ash)",
		item_Patterns: [/\bLegendary Ooze\b/i, /\bMelted Armor\b/i]
	},
	{
		id: "shattered_device", label: "Shattered Device (-10 PRR/MRR)", short: "Shattered (-10)", cat: "prr_mrr",
		max_Stacks: 1, dur_Sec: 10, proc_Prob: 1.0, icd_Sec: 0.0, icd_Scope: "global", boss_Immune: false,
		prr_Per_Stack: -10, mrr_Per_Stack: -10,
		collisions: "4pc Shattered Device Filigree Set (stacks w/ Dust, Ash & Ooze)",
		item_Patterns: [/\bShattered Device\b/i]
	},
	{
		id: "taint_aura", label: "Taint the Aura (-10 PRR/MRR)", short: "Taint (-10)", cat: "prr_mrr",
		max_Stacks: 5, dur_Sec: 10, proc_Prob: 1.0, icd_Sec: 2.0, icd_Scope: "global", boss_Immune: false,
		prr_Per_Stack: -2, mrr_Per_Stack: -2,
		collisions: "Warlock Soul Eater Consume/Stricken mark (stacks w/ Dust, Ash, Ooze & Shattered)",
		item_Patterns: []
	},
	{
		id: "class_shred", label: "Class / Destiny Armor Shred (-10 PRR)", short: "Class Shred", cat: "prr_mrr",
		max_Stacks: 1, dur_Sec: 15, proc_Prob: 1.0, icd_Sec: 0.0, icd_Scope: "active", boss_Immune: false,
		prr_Per_Stack: -10, mrr_Per_Stack: -5,
		collisions: "Melt Armor · Caustic · Voltaic · Expose Weakness · Shredded · Time Stop",
		item_Patterns: []
	},
	{
		id: "armor_destruction", label: "Armor Destruction (-15% Fort / -15 AC)", short: "Imp. Destr (-15% Ft)", cat: "fort",
		max_Stacks: 15, dur_Sec: 20, proc_Prob: 1.0, icd_Sec: 1.0, icd_Scope: "source_entity", boss_Immune: false,
		fort_Per_Stack: -1,
		collisions: "Improved Destruction · Destruction · Destructive Arrows · Breaching · Eagle Claw · Earth Savant",
		item_Patterns: [/\bImproved Destruction\b/i, /\bDestruction\b(?!\s+Domain)/i, /\bBreaching\b/i]
	},
	{
		id: "improved_sunder", label: "Improved Sunder (-25% Fort / -10% AC)", short: "Imp. Sunder (-25% Ft)", cat: "fort",
		max_Stacks: 1, dur_Sec: 12, proc_Prob: 1.0, icd_Sec: 0.0, icd_Scope: "active", boss_Immune: false,
		fort_Per_Stack: -25,
		collisions: "Improved Sunder tactical feat · Sundered (stacks w/ Destruction, Jade & Condemnation)",
		item_Patterns: [/\bSundering\b/i]
	},
	{
		id: "jade_strike", label: "Jade Strike (+10% Phys / -25% Fort)", short: "Jade (+10% Phys)", cat: "fort",
		max_Stacks: 1, dur_Sec: 30, proc_Prob: 1.0, icd_Sec: 2.0, icd_Scope: "active", boss_Immune: false,
		phys_Dmg_Pct: 10, fort_Per_Stack: -25,
		collisions: "Shintao Monk Jade Strike (stacks multiplicatively w/ Vuln & additively w/ Sunder/Destr)",
		item_Patterns: []
	},
	{
		id: "condemnation", label: "Condemnation (+50% Light / -50% Fort)", short: "Condemn (-50% Ft)", cat: "fort",
		max_Stacks: 5, dur_Sec: 20, proc_Prob: 0.10, icd_Sec: 0.0, icd_Scope: "global", boss_Immune: false,
		light_Dmg_Pct_Per_Stack: 10, fort_Per_Stack: -10,
		collisions: "Favored Soul Angel of Vengeance (stacks w/ Sunder, Destruction & Jade)",
		item_Patterns: []
	},
	{
		id: "elem_strip", label: "Elemental Immunity Strip (+5–15% Elem)", short: "Elem Strip", cat: "elem",
		max_Stacks: 1, dur_Sec: 20, proc_Prob: 1.0, icd_Sec: 0.0, icd_Scope: "active", boss_Immune: false,
		strips_Immunity: true, elem_Bonus_Pct: 10,
		collisions: "Tiefling Improved Scorch (+5%) · Sorc Savant Awakening (+15%) · Alchemist · Druid",
		item_Patterns: []
	},
	{
		id: "sneak_enable", label: "Tank Aggro / Bluff (Sneak Attack On)", short: "Tank / Sneak", cat: "utility",
		max_Stacks: 1, dur_Sec: 6, proc_Prob: 1.0, icd_Sec: 0.0, icd_Scope: "active", boss_Immune: false,
		enables_Sneak: true,
		collisions: "Party Tank Aggro · Improved Deception · Deception Bluff Proc · Shiv · Sniper Shot · Feint",
		item_Patterns: [/\bImproved Deception\b/i, /\bDeception Bluff/i]
	},
	{
		id: "helpless", label: "Crowd Control / Helpless (+50% / +25% R)", short: "Helpless CC", cat: "cc",
		max_Stacks: 1, dur_Sec: 6, proc_Prob: 1.0, icd_Sec: 0.0, icd_Scope: "active", boss_Immune: true,
		is_Helpless: true,
		collisions: "Stunning Blow/Fist · Mass Hold · Burst of Glacial Wrath · Soundburst (Bosses immune)",
		item_Patterns: []
	},
	{
		id: "shared_dot_cap", label: "Party Shared DoT Cap (DP / Arcane Pulse)", short: "Shared DoTs", cat: "utility",
		max_Stacks: 1, dur_Sec: 16, proc_Prob: 1.0, icd_Sec: 0.0, icd_Scope: "active", boss_Immune: false,
		is_Shared_Dot: true,
		collisions: "Divine Punishment (3stk) & Arcane Pulse (5–7stk) shared target channel cap",
		item_Patterns: []
	}
];

const DDO_SHARED_DEBUFF_CHANNEL_MAP = new Map(DDO_SHARED_DEBUFF_CHANNEL_LIST.map(c => [c.id, c]));

const DDO_PARTY_DEBUFF_PRESETS = {
	solo: {
		label: "Solo (0% / 0%)",
		note: "No teammates; you must apply every debuff and Sneak Attack trigger yourself.",
		party_Uptime: {} // all 0 / 0
	},
	casual_pug: {
		label: "Casual Group (2–4p)",
		note: "Typical PUG: partial tank aggro & trash CC, modest boss Dust/Vuln/Ooze uptime.",
		party_Uptime: {
			vulnerable:        [18, 60],
			elem_vuln:         [10, 25],
			dust:              [25, 65],
			ash:               [15, 45],
			ooze:              [15, 45],
			shattered_device:  [10, 35],
			taint_aura:        [5,  20],
			class_shred:       [10, 30],
			armor_destruction: [10, 45],
			improved_sunder:   [10, 40],
			jade_strike:       [5,  20],
			condemnation:      [5,  15],
			elem_strip:        [15, 40],
			sneak_enable:      [45, 78],
			helpless:          [35,  0],
			shared_dot_cap:    [5,  20]
		}
	},
	small_group: {
		label: "Coordinated Party (4–6p)",
		note: "Structured R4–R10 group: reliable tank/CC, strong Dust/Ash/Ooze/Vuln on bosses.",
		party_Uptime: {
			vulnerable:        [45, 92],
			elem_vuln:         [20, 55],
			dust:              [55, 95],
			ash:               [40, 85],
			ooze:              [45, 88],
			shattered_device:  [30, 75],
			taint_aura:        [15, 50],
			class_shred:       [25, 65],
			armor_destruction: [25, 80],
			improved_sunder:   [20, 75],
			jade_strike:       [15, 50],
			condemnation:      [10, 35],
			elem_strip:        [35, 80],
			sneak_enable:      [65, 95],
			helpless:          [65,  0],
			shared_dot_cap:    [15, 50]
		}
	},
	optimized_raid: {
		label: "Optimized Raid (12p)",
		note: "Dedicated debuffers + tank: near-100% Boss Dust/Ash/Ooze/Shattered/Vuln/Fort Shred.",
		party_Uptime: {
			vulnerable:        [60, 98],
			elem_vuln:         [35, 82],
			dust:              [65, 98],
			ash:               [60, 95],
			ooze:              [65, 98],
			shattered_device:  [50, 95],
			taint_aura:        [30, 90],
			class_shred:       [40, 85],
			armor_destruction: [40, 95],
			improved_sunder:   [30, 92],
			jade_strike:       [25, 88],
			condemnation:      [20, 75],
			elem_strip:        [45, 95],
			sneak_enable:      [75, 98],
			helpless:          [75,  0],
			shared_dot_cap:    [20, 85]
		}
	}
};

const DDO_SCENARIO_WEIGHT_MODES = {
	questing:    { label: "Questing (70% Trash / 30% Boss)",     trash_Pct: 70, target_Fort: 55,  target_PRR: 25, target_MRR: 20 },
	high_reaper: { label: "High-Skull Reaper (50% / 50%)",       trash_Pct: 50, target_Fort: 100, target_PRR: 40, target_MRR: 35 },
	boss_raid:   { label: "Boss / Raid (0% Trash / 100% Boss)",  trash_Pct: 0,  target_Fort: 135, target_PRR: 55, target_MRR: 45 }
};

function _make_Default_Party_Debuff_Channels()
{
	const chs = {};
	for(let i = 0; i < DDO_SHARED_DEBUFF_CHANNEL_LIST.length; i++)
	{
		const d = DDO_SHARED_DEBUFF_CHANNEL_LIST[i];
		chs[d.id] = { party_Trash_Pct: 0, party_Boss_Pct: 0, self_Applies: false, gear_Detected: false };
	}
	return chs;
}

let ddo_Party_Debuff_State = {
	preset: "solo",
	scenario_Mode: "questing",
	trash_Weight_Pct: 70,
	channels: _make_Default_Party_Debuff_Channels()
};

function load_Party_Debuff_State_From_Storage()
{
	try
	{
		const raw = localStorage.getItem("ddo_qt_party_debuffs_v2");
		if(!raw) { return; }
		const p = JSON.parse(raw);
		if(p && typeof p === "object")
		{
			if(p.preset) { ddo_Party_Debuff_State.preset = String(p.preset); }
			if(p.scenario_Mode && DDO_SCENARIO_WEIGHT_MODES[p.scenario_Mode]) { ddo_Party_Debuff_State.scenario_Mode = p.scenario_Mode; }
			if(Number.isFinite(Number(p.trash_Weight_Pct))) { ddo_Party_Debuff_State.trash_Weight_Pct = Math.max(0, Math.min(100, Math.round(Number(p.trash_Weight_Pct)))); }
			if(p.channels && typeof p.channels === "object")
			{
				for(let i = 0; i < DDO_SHARED_DEBUFF_CHANNEL_LIST.length; i++)
				{
					const id = DDO_SHARED_DEBUFF_CHANNEL_LIST[i].id;
					const src = p.channels[id];
					if(src && typeof src === "object")
					{
						ddo_Party_Debuff_State.channels[id] = {
							party_Trash_Pct: Math.max(0, Math.min(100, Math.round(Number(src.party_Trash_Pct || 0)))),
							party_Boss_Pct: DDO_SHARED_DEBUFF_CHANNEL_LIST[i].boss_Immune ? 0 : Math.max(0, Math.min(100, Math.round(Number(src.party_Boss_Pct || 0)))),
							self_Applies: Boolean(src.self_Applies),
							gear_Detected: Boolean(src.gear_Detected)
						};
					}
				}
			}
		}
	}
	catch(e) {}
}

function save_Party_Debuff_State_To_Storage()
{
	try { localStorage.setItem("ddo_qt_party_debuffs_v2", JSON.stringify(ddo_Party_Debuff_State)); } catch(e) {}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function get_Party_Debuff_State_For_Save()
{
	return JSON.parse(JSON.stringify(ddo_Party_Debuff_State));
}

function restore_Party_Debuff_State_From_Save(saved)
{
	if(!saved || typeof saved !== "object") { return; }
	if(saved.preset) { ddo_Party_Debuff_State.preset = String(saved.preset); }
	if(saved.scenario_Mode && DDO_SCENARIO_WEIGHT_MODES[saved.scenario_Mode]) { ddo_Party_Debuff_State.scenario_Mode = saved.scenario_Mode; }
	if(Number.isFinite(Number(saved.trash_Weight_Pct))) { ddo_Party_Debuff_State.trash_Weight_Pct = Math.max(0, Math.min(100, Math.round(Number(saved.trash_Weight_Pct)))); }
	if(saved.channels && typeof saved.channels === "object")
	{
		for(let i = 0; i < DDO_SHARED_DEBUFF_CHANNEL_LIST.length; i++)
		{
			const id = DDO_SHARED_DEBUFF_CHANNEL_LIST[i].id;
			if(saved.channels[id] && typeof saved.channels[id] === "object")
			{
				ddo_Party_Debuff_State.channels[id] = Object.assign({}, ddo_Party_Debuff_State.channels[id], saved.channels[id]);
			}
		}
	}
}

function _refresh_Panels_After_Debuff_Change()
{
	if(typeof render_Combat_Calculator_Tab === "function")
	{
		const el = document.getElementById("pl_Panel_combat_calc");
		if(el && el.style.display !== "none") { render_Combat_Calculator_Tab(); }
	}
	if(typeof render_Gear_Planner_Tab === "function")
	{
		const el = document.getElementById("pl_Panel_gear_planner");
		if(el && el.style.display !== "none") { render_Gear_Planner_Tab(); }
	}
}

function apply_Party_Debuff_Preset(preset_Key)
{
	const pre = DDO_PARTY_DEBUFF_PRESETS[preset_Key];
	if(!pre) { return; }
	ddo_Party_Debuff_State.preset = preset_Key;
	for(let i = 0; i < DDO_SHARED_DEBUFF_CHANNEL_LIST.length; i++)
	{
		const d = DDO_SHARED_DEBUFF_CHANNEL_LIST[i];
		const pair = pre.party_Uptime[d.id] || [0, 0];
		const cur = ddo_Party_Debuff_State.channels[d.id] || { self_Applies: false, gear_Detected: false };
		ddo_Party_Debuff_State.channels[d.id] = {
			party_Trash_Pct: Math.max(0, Math.min(100, Number(pair[0] || 0))),
			party_Boss_Pct: d.boss_Immune ? 0 : Math.max(0, Math.min(100, Number(pair[1] || 0))),
			self_Applies: Boolean(cur.self_Applies),
			gear_Detected: Boolean(cur.gear_Detected)
		};
	}
	save_Party_Debuff_State_To_Storage();
	_refresh_Panels_After_Debuff_Change();
}

function set_Party_Debuff_Scenario_Mode(mode_Key)
{
	const m = DDO_SCENARIO_WEIGHT_MODES[mode_Key];
	if(!m) { return; }
	ddo_Party_Debuff_State.scenario_Mode = mode_Key;
	ddo_Party_Debuff_State.trash_Weight_Pct = m.trash_Pct;
	save_Party_Debuff_State_To_Storage();
	_refresh_Panels_After_Debuff_Change();
}

function on_Party_Debuff_Channel_Changed(channel_Id, field, raw_Val)
{
	const def = DDO_SHARED_DEBUFF_CHANNEL_MAP.get(channel_Id);
	if(!def) { return; }
	const rec = ddo_Party_Debuff_State.channels[channel_Id] || { party_Trash_Pct: 0, party_Boss_Pct: 0, self_Applies: false, gear_Detected: false };
	if(field === "self_Applies")
	{
		rec.self_Applies = Boolean(raw_Val);
	}
	else if(field === "party_Trash_Pct")
	{
		rec.party_Trash_Pct = Math.max(0, Math.min(100, Math.round(Number(raw_Val || 0))));
		ddo_Party_Debuff_State.preset = "custom";
	}
	else if(field === "party_Boss_Pct")
	{
		rec.party_Boss_Pct = def.boss_Immune ? 0 : Math.max(0, Math.min(100, Math.round(Number(raw_Val || 0))));
		ddo_Party_Debuff_State.preset = "custom";
	}
	ddo_Party_Debuff_State.channels[channel_Id] = rec;
	save_Party_Debuff_State_To_Storage();
	_refresh_Panels_After_Debuff_Change();
}

function detect_Debuff_Channels_On_Item_Effects(effects_Arr)
{
	const found = [];
	if(!Array.isArray(effects_Arr) || effects_Arr.length === 0) { return found; }
	for(let i = 0; i < DDO_SHARED_DEBUFF_CHANNEL_LIST.length; i++)
	{
		const ch = DDO_SHARED_DEBUFF_CHANNEL_LIST[i];
		if(!Array.isArray(ch.item_Patterns) || ch.item_Patterns.length === 0) { continue; }
		let hit = false;
		for(let e = 0; e < effects_Arr.length && !hit; e++)
		{
			const s = String(effects_Arr[e] || "");
			for(let p = 0; p < ch.item_Patterns.length; p++)
			{
				if(ch.item_Patterns[p].test(s)) { hit = true; break; }
			}
		}
		if(hit) { found.push(ch.id); }
	}
	return found;
}

function sync_Gear_Detected_Debuffs(slot_Items)
{
	const detected = new Set();
	if(Array.isArray(slot_Items))
	{
		for(let i = 0; i < slot_Items.length; i++)
		{
			const it = slot_Items[i];
			if(!it) { continue; }
			const chs = Array.isArray(it.debuffs) ? it.debuffs : detect_Debuff_Channels_On_Item_Effects(it.effects || []);
			for(let k = 0; k < chs.length; k++) { detected.add(chs[k]); }
		}
	}
	for(let i = 0; i < DDO_SHARED_DEBUFF_CHANNEL_LIST.length; i++)
	{
		const id = DDO_SHARED_DEBUFF_CHANNEL_LIST[i].id;
		if(ddo_Party_Debuff_State.channels[id])
		{
			ddo_Party_Debuff_State.channels[id].gear_Detected = detected.has(id);
		}
	}
	save_Party_Debuff_State_To_Storage();
	return Array.from(detected);
}

// Analytical time-averaged stack fraction (0..1) over [0, fight_Sec] given proc_Prob, icd_Sec, max_Stacks & hit_Rate_Sec
function calc_Self_Ramp_Avg_Fraction(ch_Def, hit_Rate_Sec, fight_Sec)
{
	if(!ch_Def) { return 0; }
	const T = Math.max(1.0, Number(fight_Sec || 8.0));
	const max_S = Math.max(1, Number(ch_Def.max_Stacks || 1));
	const p = Math.max(0.01, Math.min(1.0, Number(ch_Def.proc_Prob || 1.0)));
	const icd = Math.max(0.0, Number(ch_Def.icd_Sec || 0.0));
	const rate_Raw = Math.max(0.25, Number(hit_Rate_Sec || 2.5)) * p;
	const eff_Rate = icd > 0 ? Math.min(rate_Raw, 1.0 / icd) : rate_Raw;
	if(max_S === 1)
	{
		// Active or instant 1-stack proc: E[uptime] = 1 - (1 - exp(-r*T)) / (r*T)
		const rT = eff_Rate * T;
		return Math.max(0, Math.min(1, 1.0 - (1.0 - Math.exp(-rT)) / Math.max(0.01, rT)));
	}
	// Linear-capped ramp: reaches max_S at t_cap = max_S / eff_Rate
	const t_Cap = max_S / Math.max(0.05, eff_Rate);
	if(T <= t_Cap)
	{
		return Math.max(0, Math.min(1, (0.5 * eff_Rate * T) / max_S));
	}
	const avg_Stacks = ((0.5 * max_S * t_Cap) + max_S * (T - t_Cap)) / T;
	return Math.max(0, Math.min(1, avg_Stacks / max_S));
}

// Computes exact combined effective debuff modifiers for Trash OR Boss, respecting binary-verified channel collisions!
function compute_Effective_Debuff_Modifiers(is_Boss, opts)
{
	const o = opts || {};
	const st = o.debuff_State || ddo_Party_Debuff_State;
	const hit_Rate = Math.max(0.4, Number(o.hit_Rate_Sec || 3.0));
	const fight_Sec = Math.max(1.5, Number(o.fight_Sec || (is_Boss ? 60.0 : 6.0)));
	const bar_Debuffs = (o.bar_Debuffs instanceof Set) ? o.bar_Debuffs : new Set(Array.isArray(o.bar_Debuffs) ? o.bar_Debuffs : []);
	const extra_Self_Set = (o.extra_Self_Channels instanceof Set) ? o.extra_Self_Channels : new Set(Array.isArray(o.extra_Self_Channels) ? o.extra_Self_Channels : []);
	const ignore_Self_Set = (o.ignore_Self_Channels instanceof Set) ? o.ignore_Self_Channels : new Set();

	let prr_Delta = 0;
	let mrr_Delta = 0;
	let fort_Delta = 0;
	let vuln_Mult = 1.0;
	let elem_Vuln_Mult = 1.0;
	let phys_Vuln_Mult = 1.0;
	let light_Vuln_Mult = 1.0;
	let strips_Immunity = false;
	let elem_Strip_Bonus_Mult = 1.0;
	let sneak_Uptime = 0.0;
	let helpless_Uptime = 0.0;
	let shared_Dot_Uptime = 0.0;
	const channel_Detail = Object.create(null);

	for(let i = 0; i < DDO_SHARED_DEBUFF_CHANNEL_LIST.length; i++)
	{
		const ch = DDO_SHARED_DEBUFF_CHANNEL_LIST[i];
		const rec = (st && st.channels && st.channels[ch.id]) || { party_Trash_Pct: 0, party_Boss_Pct: 0, self_Applies: false, gear_Detected: false };
		const party_Frac = (is_Boss && ch.boss_Immune)
			? 0.0
			: (Math.max(0, Math.min(100, Number(is_Boss ? rec.party_Boss_Pct : rec.party_Trash_Pct) || 0)) / 100.0);

		const has_Self = !ignore_Self_Set.has(ch.id) && (Boolean(rec.self_Applies) || Boolean(rec.gear_Detected) || bar_Debuffs.has(ch.id) || extra_Self_Set.has(ch.id));
		let self_Frac = 0.0;
		if(has_Self && !(is_Boss && ch.boss_Immune))
		{
			self_Frac = (ch.icd_Scope === "active")
				? (is_Boss ? 0.88 : 0.72)
				: calc_Self_Ramp_Avg_Fraction(ch, hit_Rate, fight_Sec);
		}

		// Collision-aware combination on the SAME channel: bounded to 1.0 (max_Stacks), never double-counted!
		// When party covers fraction P and self covers S independently, combined coverage = 1 - (1 - P)*(1 - S).
		const eff_Frac = Math.max(0, Math.min(1.0, 1.0 - (1.0 - party_Frac) * (1.0 - self_Frac)));
		const eff_Stacks = eff_Frac * Number(ch.max_Stacks || 1);
		channel_Detail[ch.id] = { party_Frac: party_Frac, self_Frac: self_Frac, eff_Frac: eff_Frac, eff_Stacks: eff_Stacks, has_Self: has_Self };

		if(ch.prr_Per_Stack) { prr_Delta += ch.prr_Per_Stack * eff_Stacks; }
		if(ch.mrr_Per_Stack) { mrr_Delta += ch.mrr_Per_Stack * eff_Stacks; }
		if(ch.fort_Per_Stack) { fort_Delta += ch.fort_Per_Stack * eff_Stacks; }
		if(ch.all_Dmg_Pct_Per_Stack) { vuln_Mult *= (1.0 + (ch.all_Dmg_Pct_Per_Stack * eff_Stacks) / 100.0); }
		if(ch.elem_Dmg_Pct_Per_Stack) { elem_Vuln_Mult *= (1.0 + (ch.elem_Dmg_Pct_Per_Stack * eff_Stacks) / 100.0); }
		if(ch.phys_Dmg_Pct) { phys_Vuln_Mult *= (1.0 + (ch.phys_Dmg_Pct * eff_Frac) / 100.0); }
		if(ch.light_Dmg_Pct_Per_Stack) { light_Vuln_Mult *= (1.0 + (ch.light_Dmg_Pct_Per_Stack * eff_Stacks) / 100.0); }
		if(ch.strips_Immunity && eff_Frac >= 0.25)
		{
			strips_Immunity = true;
			elem_Strip_Bonus_Mult *= (1.0 + (Number(ch.elem_Bonus_Pct || 10) * eff_Frac) / 100.0);
		}
		if(ch.enables_Sneak) { sneak_Uptime = Math.max(sneak_Uptime, eff_Frac); }
		if(ch.is_Helpless) { helpless_Uptime = Math.max(helpless_Uptime, eff_Frac); }
		if(ch.is_Shared_Dot) { shared_Dot_Uptime = Math.max(shared_Dot_Uptime, party_Frac); }
	}

	return {
		prr_Delta: prr_Delta,
		mrr_Delta: mrr_Delta,
		fort_Delta: fort_Delta,
		vuln_Mult: vuln_Mult,
		elem_Vuln_Mult: elem_Vuln_Mult,
		phys_Vuln_Mult: phys_Vuln_Mult,
		light_Vuln_Mult: light_Vuln_Mult,
		strips_Immunity: strips_Immunity,
		elem_Strip_Bonus_Mult: elem_Strip_Bonus_Mult,
		sneak_Uptime: sneak_Uptime,
		helpless_Uptime: helpless_Uptime,
		shared_Dot_Uptime: shared_Dot_Uptime,
		channel_Detail: channel_Detail
	};
}

/* ---------- Phase 5: Flat-Time (Δt) DR/Immunity Engine & 4-Bucket Swap/Snapshot Advisor ---------- */
const _PHASE5_REQ_TYPES = ["adamantine", "silver", "cold iron", "byeshk", "good", "evil", "lawful", "chaotic", "slashing", "bludgeoning", "piercing", "magic"];
const _PHASE5_BYPASS_BIT = { adamantine: 1, silver: 2, "cold iron": 4, byeshk: 8, good: 16, evil: 32, lawful: 64, chaotic: 128, slashing: 256, bludgeoning: 512, piercing: 1024, magic: 2048 };
const _PHASE5_ELEMS = ["fire", "cold", "acid", "electric", "sonic", "force", "light", "negative", "poison", "positive", "good", "evil", "lawful", "chaotic"];

function on_Min_Swap_Net_Sec_Changed(raw_Val)
{
	const n = Number(raw_Val);
	if(!Number.isFinite(n)) { return; }
	ddo_Prowess_Profile.min_Swap_Net_Sec = Math.max(0, Math.min(120, Number(n.toFixed(1))));
	save_Prowess_Profile_To_Storage();
	if(typeof render_Combat_Calculator_Tab === "function")
	{
		const host = document.getElementById("pl_Panel_combat_calc");
		if(host && host.style.display !== "none") { render_Combat_Calculator_Tab(); }
	}
	if(typeof render_Gear_Planner_Tab === "function")
	{
		const gp_Host = document.getElementById("pl_Panel_gear_planner");
		if(gp_Host && gp_Host.style.display !== "none") { render_Gear_Planner_Tab(); }
	}
	if(typeof active_Hub_Map_View_Layer !== "undefined" && active_Hub_Map_View_Layer === "quest" && typeof render_Quest_Interior_Map_View === "function")
	{
		render_Quest_Interior_Map_View();
	}
}

function parse_Quest_Bestiary_DR_Records(row, quest_Opt)
{
	if(!row) { return []; }
	const qid = (typeof get_Row_ID === "function") ? get_Row_ID(row) : (String(row.adventure_Tier || "Heroic") + "::" + String(row.adventure_Name || ""));
	const lvl = Math.max(1, Number(row.level || 1));
	const fallback_HP = Math.round(32 + Math.pow(lvl, 2.25) * 3.8);
	const raw_Arr = (typeof DEFAULT_QUEST_BESTIARY_ENEMIES !== "undefined" && Array.isArray(DEFAULT_QUEST_BESTIARY_ENEMIES[qid]))
		? DEFAULT_QUEST_BESTIARY_ENEMIES[qid]
		: null;
	if(!raw_Arr || raw_Arr.length === 0) { return []; }

	// Optional boss name hints from quest_Opt.nodes (if loaded)
	const opt_Boss_Names = [];
	const mand_Boss_Names = [];
	if(quest_Opt && Array.isArray(quest_Opt.nodes))
	{
		for(let ni = 0; ni < quest_Opt.nodes.length; ni++)
		{
			const nd = quest_Opt.nodes[ni];
			if(!nd) { continue; }
			const lbl = String(nd.label || "").toLowerCase();
			if(nd.type === "kill_boss") { mand_Boss_Names.push(lbl); }
			else if(nd.type === "optional" && (lbl.includes("boss") || lbl.includes("slay") || lbl.includes("defeat") || lbl.includes("avatar"))) { opt_Boss_Names.push(lbl); }
		}
	}

	const out = new Array(raw_Arr.length);
	for(let i = 0; i < raw_Arr.length; i++)
	{
		const e = raw_Arr[i] || {};
		// Fix #1: monster_Bestiary_Details.js uses st.pr / st.mr (fallback to legacy prr/mrr)
		const st = e.st || e.s || {};
		const name = String(e.g || "Enemy");
		const lo_Name = name.toLowerCase();
		const prr = Math.max(0, Number(st.pr !== undefined ? st.pr : (st.prr || 0)));
		const mrr = Math.max(0, Number(st.mr !== undefined ? st.mr : (st.mrr || 0)));
		const fort = Math.max(0, Number(st.ft !== undefined ? st.ft : (st.fort || 0)));
		const hp = Math.max(20, Number(st.hp || fallback_HP));
		const sr = Math.max(0, Number(st.sr || 0));
		const flat_Resist_50 = Number(st.r5 || 0) >= 50 || Boolean(st.r5 && Number(st.r5) > 0);
		const sneak_Immune = Boolean(st.si);
		const is_Optional = Boolean(e.o) || opt_Boss_Names.some(bn => lo_Name.length >= 4 && bn.includes(lo_Name.split(" ")[0]));
		const is_Boss = !is_Optional && (
			Number(e.k || 1) <= 2 && (
				hp >= fallback_HP * 2.5
				|| mand_Boss_Names.some(bn => lo_Name.length >= 4 && bn.includes(lo_Name.split(" ")[0]))
				|| /boss|lord|king|queen|marilith|dragon|avatar|golem|spectre|archmage|lich|elder/.test(lo_Name)
			)
		);

		const dr_Reqs = [];
		const elem_Status = Object.create(null);
		let flat_Phys_Mult = 1.0;
		let has_Magic_DR = false;
		let has_Incorp = false;
		const incorp_Pct = 50;

		const raw_Tags = Array.isArray(e.dr) ? e.dr : (Array.isArray(e.aff) ? e.aff : []);
		for(let j = 0; j < raw_Tags.length; j++)
		{
			const tag = raw_Tags[j];
			const raw_Lbl = Array.isArray(tag) ? String(tag[0] || "") : String(tag || "");
			const tag_Kind = Array.isArray(tag) ? String(tag[1] || "").toLowerCase() : "";
			// Fix #3: read exact DR% from tag[2] instead of hardcoding 0.75
			const pct_Val = (Array.isArray(tag) && Number.isFinite(Number(tag[2])) && Number(tag[2]) > 0) ? Math.min(100, Number(tag[2])) : 0;
			const lo = raw_Lbl.toLowerCase();

			// Fix #4: handle incorporeal (Ghost Touch, 50% miss)
			if(tag_Kind === "incorp" || lo.includes("incorporeal") || lo.includes("ghost touch") || lo.includes("ethereal"))
			{
				has_Incorp = true;
				continue;
			}
			// Fix #5: vulnerability % from tag[2] or default +50%
			if(tag_Kind === "vuln" || lo.includes("vuln"))
			{
				const v_Mult = pct_Val > 0 ? (1.0 + pct_Val / 100.0) : 1.5;
				for(let ei = 0; ei < _PHASE5_ELEMS.length; ei++)
				{
					const ek = _PHASE5_ELEMS[ei];
					if(lo.includes(ek)) { elem_Status[ek] = { mult: v_Mult, status: "vuln" }; }
				}
				continue;
			}
			// Fix #2: handle "absorb" (in addition to legacy "abs")
			if(tag_Kind === "absorb" || tag_Kind === "abs" || lo.includes("absorb") || lo.includes("heal"))
			{
				for(let ei = 0; ei < _PHASE5_ELEMS.length; ei++)
				{
					const ek = _PHASE5_ELEMS[ei];
					if(lo.includes(ek) || lo.includes("energy")) { elem_Status[ek] = { mult: 0.0, status: "absorb" }; }
				}
				continue;
			}
			if(tag_Kind === "imm" || lo.includes("immun"))
			{
				const is_Align = lo.includes("alignment");
				for(let ei = 0; ei < _PHASE5_ELEMS.length; ei++)
				{
					const ek = _PHASE5_ELEMS[ei];
					if(lo.includes(ek) || (is_Align && (ek === "good" || ek === "lawful" || ek === "evil" || ek === "chaotic")))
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
			// Fix #2: handle "unbypass" (in addition to legacy "flat") with exact pct_Val!
			if(tag_Kind === "unbypass" || tag_Kind === "flat" || lo.includes("physical -20") || lo.includes("physical -25") || lo.includes("physical -50") || lo.includes("flat"))
			{
				const drop_P = pct_Val > 0 ? pct_Val : (lo.includes("50") ? 50 : (lo.includes("20") ? 20 : 25));
				flat_Phys_Mult = Math.min(flat_Phys_Mult, Math.max(0.05, 1.0 - drop_P / 100.0));
				continue;
			}
			let mask = 0;
			for(let ri = 0; ri < _PHASE5_REQ_TYPES.length; ri++)
			{
				const rt = _PHASE5_REQ_TYPES[ri];
				if(lo.includes(rt) || (rt === "bludgeoning" && lo.includes("bludgeon"))) { mask |= _PHASE5_BYPASS_BIT[rt]; }
			}
			if(mask !== 0)
			{
				const dr_Pct = pct_Val > 0 ? pct_Val : 25;
				dr_Reqs.push({ mask: mask, isAnd: lo.includes("+") || lo.includes(" and "), label: raw_Lbl, pct: dr_Pct, mult: Math.max(0.05, 1.0 - dr_Pct / 100.0) });
			}
		}
		// Apply st.vu (compact numeric vulnerability map if present)
		if(st.vu && typeof st.vu === "object")
		{
			const vk = Object.keys(st.vu);
			for(let vi = 0; vi < vk.length; vi++)
			{
				const ek = String(vk[vi]).toLowerCase();
				const v_Num = Number(st.vu[vk[vi]] || 0);
				if(v_Num > 0) { elem_Status[ek] = { mult: 1.0 + v_Num / 100.0, status: "vuln" }; }
			}
		}
		out[i] = {
			g: name,
			k: Math.max(1, Number(e.k || 1)),
			hp: hp,
			fort: fort,
			prr: prr,
			mrr: mrr,
			ev: Number(st.ev || 0),
			sr: sr,
			sr_Immune: sr >= 900,
			flat_Resist_50: flat_Resist_50,
			sneak_Immune: sneak_Immune,
			is_Optional: is_Optional,
			is_Boss: is_Boss,
			dr_Reqs: dr_Reqs,
			flat_Phys_Mult: flat_Phys_Mult,
			has_Flat_Phys: flat_Phys_Mult < 0.999,
			has_Magic_DR: has_Magic_DR,
			has_Incorp: has_Incorp,
			incorp_Pct: incorp_Pct,
			elem_Status: elem_Status
		};
	}
	return out;
}

function compute_Quest_DR_Immunity_Delta_T(row, quest_Opt, combat_Cfg_Opt, profile_Opt)
{
	if(!row) { return null; }
	const p = profile_Opt || ddo_Prowess_Profile || {};
	const cfg = combat_Cfg_Opt || (typeof combat_Calc_State !== "undefined" ? combat_Calc_State : null) || {
		mode: "melee", elem: "none", sec_Elem: "none", bypasses: [], ghost_Touch: false, fort_Bypass: 0, prr_Shred: 0
	};
	const records = parse_Quest_Bestiary_DR_Records(row, quest_Opt);
	if(records.length === 0)
	{
		return {
			severity: "none", total_Delta_T_Sec: 0, bypassable_Delta_T_Sec: 0, hard_Delta_T_Sec: 0,
			has_Immunity_Wall: false, wall_Reason: "", top_Issues: [], per_Enemy: [],
			is_Spell: cfg.mode === "spell", min_Swap_Net_Sec: Number(p.min_Swap_Net_Sec !== undefined ? p.min_Swap_Net_Sec : 5),
			swap_Overhead_Sec: Number(p.swap_Overhead_Sec !== undefined ? p.swap_Overhead_Sec : 1.5)
		};
	}
	const is_Spell = cfg.mode === "spell";
	const p_Elem = String(cfg.elem || "none").toLowerCase();
	const s_Elem = String(cfg.sec_Elem || "none").toLowerCase();
	let bypass_Mask = 0;
	const bp_Arr = Array.isArray(cfg.bypasses) ? cfg.bypasses : [];
	for(let i = 0; i < bp_Arr.length; i++)
	{
		const bit = _PHASE5_BYPASS_BIT[String(bp_Arr[i]).toLowerCase()];
		if(bit) { bypass_Mask |= bit; }
	}
	const has_Ghost_Touch = Boolean(cfg.ghost_Touch || bp_Arr.some(b => String(b).toLowerCase().includes("ghost")));

	// Anchor total baseline combat duration from quest_Combat_Sim (Elite/active diff estimate)
	const q_Est = (typeof compute_Quest_Base_Combat_Seconds === "function") ? compute_Quest_Base_Combat_Seconds(row, quest_Opt) : { base_Combat_Sec: 180 };
	const off_Scale = 100.0 / Math.max(25, Number(p.offense_Pct || 100));
	const base_Total_Combat_Sec = Math.max(20, Number(q_Est.base_Combat_Sec || 180) * off_Scale);

	let total_HP_Weight = 0;
	for(let i = 0; i < records.length; i++) { total_HP_Weight += records[i].hp * records[i].k; }
	if(total_HP_Weight <= 0) { total_HP_Weight = 1; }

	let total_DT = 0;
	let bypassable_DT = 0;
	let hard_DT = 0;
	let has_Immunity_Wall = false;
	let wall_Reason = "";
	const top_Issues = [];
	const per_Enemy = [];

	for(let i = 0; i < records.length; i++)
	{
		const e = records[i];
		const share = (e.hp * e.k) / total_HP_Weight;
		const e_Base_Sec = base_Total_Combat_Sec * share;
		let e_Mult = 1.0;
		let bypassable = false;
		let reasons = [];

		if(is_Spell)
		{
			if(e.has_Magic_DR)
			{
				e_Mult *= 0.80;
				reasons.push("Magic -20%");
			}
			if(e.sr_Immune)
			{
				reasons.push("SR Immune (no instakill/CC)");
			}
			const pe = (p_Elem !== "none" && e.elem_Status[p_Elem]) ? e.elem_Status[p_Elem] : null;
			const se = (s_Elem !== "none" && e.elem_Status[s_Elem]) ? e.elem_Status[s_Elem] : null;
			if(pe && pe.mult <= 0.01)
			{
				if(se && se.mult > 0)
				{
					e_Mult *= Math.min(1.0, se.mult * 0.72);
					bypassable = true;
					reasons.push(pe.status + " " + p_Elem + " → fallback " + s_Elem);
				}
				else
				{
					e_Mult *= 0.12;
					bypassable = true;
					reasons.push("HARD " + pe.status + " " + p_Elem);
				}
			}
			else if(e.flat_Resist_50)
			{
				e_Mult *= 0.82;
				reasons.push("High Elem Resist");
			}
		}
		else
		{
			for(let rj = 0; rj < e.dr_Reqs.length; rj++)
			{
				const req = e.dr_Reqs[rj];
				const met = req.isAnd ? ((bypass_Mask & req.mask) === req.mask) : ((bypass_Mask & req.mask) !== 0);
				if(!met)
				{
					e_Mult *= req.mult;
					bypassable = true;
					reasons.push(req.label + " (-" + req.pct + "%)");
				}
			}
			if(e.has_Incorp && !has_Ghost_Touch)
			{
				e_Mult *= 0.50;
				bypassable = true;
				reasons.push("Incorporeal (-50% · Ghost Touch)");
			}
			if(e.has_Flat_Phys)
			{
				e_Mult *= e.flat_Phys_Mult;
				reasons.push("Unbypassed Phys -" + Math.round((1.0 - e.flat_Phys_Mult) * 100) + "%");
			}
		}

		e_Mult = Math.max(0.05, Math.min(1.0, e_Mult));
		const dt_Sec = e_Mult < 0.995 ? Math.min(e_Base_Sec * 6.0, e_Base_Sec * ((1.0 / e_Mult) - 1.0)) : 0;
		const drop_Pct = Math.round((1.0 - e_Mult) * 100);
		if(dt_Sec > 0.2)
		{
			total_DT += dt_Sec;
			if(bypassable) { bypassable_DT += dt_Sec; } else { hard_DT += dt_Sec; }
		}
		const is_Wall = Boolean(e.is_Boss && !e.is_Optional && drop_Pct >= 70);
		if(is_Wall && !has_Immunity_Wall)
		{
			has_Immunity_Wall = true;
			wall_Reason = e.g + " (Mandatory Boss · -" + drop_Pct + "% DPS · +" + Math.round(dt_Sec) + "s)";
		}
		if(dt_Sec >= 2.0 || is_Wall)
		{
			top_Issues.push({
				name: e.g,
				kills: e.k,
				dt_Sec: Number(dt_Sec.toFixed(1)),
				drop_Pct: drop_Pct,
				bypassable: bypassable,
				is_Wall: is_Wall,
				is_Boss: e.is_Boss,
				is_Optional: e.is_Optional,
				reason: reasons.join(" · ")
			});
		}
		per_Enemy.push({
			name: e.g,
			dt_Sec: Number(dt_Sec.toFixed(1)),
			drop_Pct: drop_Pct,
			bypassable: bypassable,
			is_Wall: is_Wall
		});
	}

	top_Issues.sort((a, b) => (b.is_Wall ? 1 : 0) - (a.is_Wall ? 1 : 0) || b.dt_Sec - a.dt_Sec);
	const total_Round = Number(total_DT.toFixed(1));
	let severity = "none";
	if(has_Immunity_Wall || total_Round >= 60.0) { severity = "red"; }
	else if(total_Round >= 20.0) { severity = "yellow"; }

	return {
		severity: severity,
		total_Delta_T_Sec: total_Round,
		bypassable_Delta_T_Sec: Number(bypassable_DT.toFixed(1)),
		hard_Delta_T_Sec: Number(hard_DT.toFixed(1)),
		has_Immunity_Wall: has_Immunity_Wall,
		wall_Reason: wall_Reason,
		top_Issues: top_Issues.slice(0, 8),
		per_Enemy: per_Enemy,
		is_Spell: is_Spell,
		min_Swap_Net_Sec: Number(p.min_Swap_Net_Sec !== undefined ? p.min_Swap_Net_Sec : 5),
		swap_Overhead_Sec: Number(p.swap_Overhead_Sec !== undefined ? p.swap_Overhead_Sec : 1.5)
	};
}

function compute_Quest_Gear_Swap_Recommendations(row, quest_Opt, combat_Cfg_Opt, profile_Opt)
{
	const p = profile_Opt || ddo_Prowess_Profile || {};
	const min_Net = Math.max(0, Number(p.min_Swap_Net_Sec !== undefined ? p.min_Swap_Net_Sec : 5));
	const swap_OH = Math.max(0.2, Number(p.swap_Overhead_Sec !== undefined ? p.swap_Overhead_Sec : 1.5));
	const dt_Info = row ? compute_Quest_DR_Immunity_Delta_T(row, quest_Opt, combat_Cfg_Opt, p) : null;
	const q_Est = (row && typeof compute_Quest_Base_Combat_Seconds === "function") ? compute_Quest_Base_Combat_Seconds(row, quest_Opt) : { base_Combat_Sec: 180 };
	const base_C_Sec = Math.max(25, Number(q_Est.base_Combat_Sec || 180) * (100.0 / Math.max(25, Number(p.offense_Pct || 100))));

	const buckets = {
		combat_dr: [],
		skill_check: [],
		prebuff: [],
		snapshot: []
	};

	const mk_Item = (bucket, label, gross_Saved_Sec, oh_Sec, note, force_Recommend = false) =>
	{
		const net_Sec = Number((gross_Saved_Sec - oh_Sec).toFixed(1));
		const rec = force_Recommend || net_Sec >= min_Net;
		const item = {
			bucket: bucket,
			label: label,
			gross_Saved_Sec: Number(gross_Saved_Sec.toFixed(1)),
			overhead_Sec: Number(oh_Sec.toFixed(1)),
			net_Saved_Sec: net_Sec,
			recommend: rec,
			force_Recommend: force_Recommend,
			verdict_Tag: rec ? ("✓ Swap (+" + net_Sec.toFixed(1) + "s net)") : ("⊘ Skip (" + (net_Sec >= 0 ? "+" : "") + net_Sec.toFixed(1) + "s < " + min_Net + "s)"),
			note: note
		};
		buckets[bucket].push(item);
		return item;
	};

	// Bucket 1: Combat DR / Incorporeal / Elemental Immunity Weapons & Debuff Slots
	if(dt_Info && Array.isArray(dt_Info.top_Issues))
	{
		const byp_Issues = dt_Info.top_Issues.filter(x => x.bypassable);
		if(byp_Issues.length > 0)
		{
			const top = byp_Issues[0];
			const gross = Math.max(0, Number(dt_Info.bypassable_Delta_T_Sec || top.dt_Sec));
			mk_Item("combat_dr", "DR / Immunity Breaker (" + top.name + ")", gross, swap_OH * 2, top.reason + (top.is_Wall ? " · MANDATORY BOSS WALL" : ""), top.is_Wall);
		}
		else if(dt_Info.total_Delta_T_Sec >= 10)
		{
			mk_Item("combat_dr", "Hard DR / Resistance Note", 0, swap_OH, "Unbypassable penalty (~+" + dt_Info.hard_Delta_T_Sec + "s) — adjust tactic or secondary damage.", false);
		}
	}
	const is_Spell = Boolean(combat_Cfg_Opt && combat_Cfg_Opt.mode === "spell");
	const debuff_Gain = is_Spell ? 0.12 : 0.16;
	mk_Item("combat_dr", is_Spell ? "Dino Horn (Ash) / Vulnerability Stick" : "Dino Horn (Dust) / LGS Debuff Swap", base_C_Sec * debuff_Gain * 0.65, swap_OH * 2, "Estimated debuff swap on tough/boss fights (sync with Party Debuff % above).");

	// Bucket 2: Skill-Check Breakpoint Swaps (Open Lock, Search, Disable, Swim, Diplomacy/Intimidate)
	const nodes = (quest_Opt && Array.isArray(quest_Opt.nodes)) ? quest_Opt.nodes : [];
	const has_Locked_Door = nodes.some(n => n && n.type === "door" && (n.door_Kind === "locked" || n.can_Open_Lock));
	const has_Secret_Door = nodes.some(n => n && n.type === "door" && (n.door_Kind === "secret" || n.can_Search));
	const has_Current = Boolean(quest_Opt && Array.isArray(quest_Opt.edge_Modifiers) && quest_Opt.edge_Modifiers.some(m => m && m.tag && m.tag.includes("current")));
	if(has_Locked_Door) { mk_Item("skill_check", "Open Lock Item Swap", 18.0, swap_OH * 2, "Avoids key detour by picking locked door(s) directly."); }
	if(has_Secret_Door) { mk_Item("skill_check", "Search / Spot Swap", 10.0, swap_OH * 2, "Uncovers secret shortcuts reliably."); }
	if(has_Current) { mk_Item("skill_check", "Swim Skill Swap (Current Bypass)", 14.0, swap_OH * 2, "Beats flowing water current without pulling slow-down valve."); }
	if(!has_Locked_Door && !has_Secret_Door && !has_Current)
	{
		mk_Item("skill_check", "Trap / Social Skill Swap", 4.0, swap_OH * 2, "Low utility on this quest unless disabling traps or Diplomacy checks.");
	}

	// Bucket 3: Pre-Buff Casting Swaps (Extended buffs, Displacement/GH/DW clickies)
	const prebuff_Sec = base_C_Sec >= 180 ? 12.0 : 5.5;
	mk_Item("prebuff", "Pre-Buff / Spell Power Stick (Start)", prebuff_Sec, swap_OH * 2, "Cast Death Ward, GH, Displacement/Resist Energy before entering main combat.");

	// Bucket 4: Sentient Filigree / Stat Snapshot Swap (e.g. Trance / For Cormyr!)
	// Models a high-stat swap stick used for Battle Trance / Know the Angles / For Cormyr! DC/DMG snapshot
	const snapshot_Uses = Math.max(1, Math.min(4, Math.ceil(base_C_Sec / 90.0)));
	const snapshot_Gross = base_C_Sec * 0.065; // ~6.5% sustained net gain from +12..16 snapshotted stat
	mk_Item("snapshot", "Sentient Filigree Snapshot (Trance / For Cormyr!)", snapshot_Gross, swap_OH * 2 * snapshot_Uses, "Quick swap before Trance / For Cormyr! refresh (" + snapshot_Uses + "× per run; ~+6.5% DPS/DC).");

	const all_Items = buckets.combat_dr.concat(buckets.skill_check, buckets.prebuff, buckets.snapshot);
	const recommended = all_Items.filter(x => x.recommend);
	return {
		min_Swap_Net_Sec: min_Net,
		swap_Overhead_Sec: swap_OH,
		dt_Info: dt_Info,
		buckets: buckets,
		recommended_Count: recommended.length,
		total_Net_Saved_Sec: Number(recommended.reduce((s, x) => s + Math.max(0, x.net_Saved_Sec), 0).toFixed(1))
	};
}

function open_Combat_Sim_For_Quest(row_ID)
{
	if(typeof combat_Calc_State !== "undefined" && combat_Calc_State && row_ID)
	{
		combat_Calc_State.selected_Row_ID = row_ID;
		if(typeof save_Combat_Calc_State_To_Storage === "function") { save_Combat_Calc_State_To_Storage(); }
	}
	else if(row_ID)
	{
		window._pending_Combat_Sim_Row_ID = row_ID;
	}
	if(typeof open_Planners_Modal === "function") { open_Planners_Modal("combat_calc"); }
}

load_Prowess_Profile_From_Storage();
load_Party_Debuff_State_From_Storage();
