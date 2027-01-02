/* Hub Proximity Score, Cluster Density, Editable/Auto-Learning Travel Map, Mobility Profile & Smart Session Route Optimizer */
/* ---------- 6. Hub Proximity Score & Dense Area Cluster Planner ---------- */
let proximity_Current_Hub = "auto"; // "auto" | "none" | canonical hub name
let proximity_Min_WT_Cutoff = 0.5;
let active_Hub_Filter = "";
let hub_Proximity_Cache = new Map(); // hubName -> metrics object

function get_Effective_Current_Hub_Info()
{
	if(proximity_Current_Hub === "none")
	{
		return { hub: "", realm: "", raw_Loc: "", source: "none" };
	}
	if(proximity_Current_Hub === "auto")
	{
		const is_Tracking_On = Boolean(typeof location_Retrieval_Interval_ID !== "undefined" && location_Retrieval_Interval_ID !== "");
		const is_Online = Boolean(typeof is_Tracked_Character_Online === "undefined" || is_Tracked_Character_Online === true);
		if(!is_Tracking_On || !is_Online)
		{
			return { hub: "", realm: "", raw_Loc: "", source: !is_Tracking_On ? "auto_idle" : "auto_offline" };
		}
		const live_Loc = (typeof last_Location_Entered_String !== "undefined" && last_Location_Entered_String)
			? last_Location_Entered_String
			: (current_Location_Element && current_Location_Element.textContent !== "Unknown Location" ? current_Location_Element.textContent : "");
		if(!live_Loc)
		{
			return { hub: "", realm: "", raw_Loc: "", source: "auto_idle" };
		}
		if(/\b(daedalean|stormglory|windspyre|volant)\b|guild airship/i.test(live_Loc))
		{
			return { hub: "Guild Airship", realm: "Stormreach", raw_Loc: live_Loc, source: "auto_live" };
		}
		const info = get_Location_Hub_Info(live_Loc);
		return { hub: info.hub, realm: info.realm, raw_Loc: live_Loc, source: "auto_live" };
	}
	const info = get_Location_Hub_Info(proximity_Current_Hub);
	return { hub: proximity_Current_Hub, realm: info.realm, raw_Loc: proximity_Current_Hub, source: "manual" };
}

function populate_Proximity_Hub_Dropdown()
{
	const sel = document.getElementById("pl_Prox_Current_Hub_Select");
	if(!sel || typeof get_Location_Hub_Info !== "function") { return; }
	const hubs = new Set();
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const info = get_Location_Hub_Info(table_Body_Array[i].location);
		if(info.hub && info.hub !== "Other") { hubs.add(info.hub); }
	}
	const sorted = Array.from(hubs).sort((a, b) => a.localeCompare(b));
	sel.replaceChildren();
	const opt_Auto = document.createElement("option");
	opt_Auto.value = "auto";
	opt_Auto.textContent = "Auto (Live DDO Audit)";
	sel.appendChild(opt_Auto);
	const opt_None = document.createElement("option");
	opt_None.value = "none";
	opt_None.textContent = "None (Pure Density)";
	sel.appendChild(opt_None);
	for(let i = 0; i < sorted.length; i++)
	{
		const opt = document.createElement("option");
		opt.value = sorted[i];
		opt.textContent = sorted[i];
		sel.appendChild(opt);
	}
	sel.value = (proximity_Current_Hub === "auto" || proximity_Current_Hub === "none" || hubs.has(proximity_Current_Hub)) ? proximity_Current_Hub : "auto";
}

function get_Proximity_Settings_For_Save()
{
	const rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
	const amort = typeof get_Proximity_Amortize_Mode === "function" ? get_Proximity_Amortize_Mode() : "soft";
	return {
		current_Hub: proximity_Current_Hub,
		min_WT_Cutoff: proximity_Min_WT_Cutoff,
		min_Per_Load: rules.min_Per_Load,
		walk_Extra_Min: rules.walk_Extra_Min,
		recall_Overhead_Sec: rules.recall_Overhead_Sec,
		teleport_Overhead_Sec: rules.teleport_Overhead_Sec,
		hall_Of_Heroes_Overhead_Sec: rules.hall_Of_Heroes_Overhead_Sec,
		amortize_Mode: amort
	};
}

function restore_Proximity_Settings_From_Save(saved_Prox)
{
	if(!saved_Prox || typeof saved_Prox !== "object") { return; }
	if(typeof saved_Prox.current_Hub === "string") { proximity_Current_Hub = saved_Prox.current_Hub; }
	if(saved_Prox.min_WT_Cutoff !== undefined && Number.isFinite(Number(saved_Prox.min_WT_Cutoff)))
	{
		proximity_Min_WT_Cutoff = Math.max(0, Number(saved_Prox.min_WT_Cutoff));
	}
	const min_Inp = document.getElementById("pl_Prox_Min_WT_Input");
	if(min_Inp) { min_Inp.value = String(proximity_Min_WT_Cutoff); }
	if(saved_Prox.min_Per_Load !== undefined && typeof proximity_Min_Per_Load_Input_Box_Element !== "undefined" && proximity_Min_Per_Load_Input_Box_Element)
	{
		proximity_Min_Per_Load_Input_Box_Element.value = String(Math.max(0, Number(saved_Prox.min_Per_Load)));
	}
	if(saved_Prox.walk_Extra_Min !== undefined && typeof proximity_Walk_Extra_Min_Input_Box_Element !== "undefined" && proximity_Walk_Extra_Min_Input_Box_Element)
	{
		proximity_Walk_Extra_Min_Input_Box_Element.value = String(Math.max(0, Number(saved_Prox.walk_Extra_Min)));
	}
	if(saved_Prox.recall_Overhead_Sec !== undefined && Number.isFinite(Number(saved_Prox.recall_Overhead_Sec)))
	{
		const rc_El = document.getElementById("proximity_Recall_Overhead_Sec_Input");
		if(rc_El) { rc_El.value = String(Math.max(0, Number(saved_Prox.recall_Overhead_Sec))); }
	}
	if(saved_Prox.teleport_Overhead_Sec !== undefined && Number.isFinite(Number(saved_Prox.teleport_Overhead_Sec)))
	{
		const tp_El = document.getElementById("proximity_Teleport_Overhead_Sec_Input");
		if(tp_El) { tp_El.value = String(Math.max(0, Number(saved_Prox.teleport_Overhead_Sec))); }
	}
	if(saved_Prox.hall_Of_Heroes_Overhead_Sec !== undefined && Number.isFinite(Number(saved_Prox.hall_Of_Heroes_Overhead_Sec)))
	{
		const hoh_El = document.getElementById("proximity_HoH_Overhead_Sec_Input");
		if(hoh_El) { hoh_El.value = String(Math.max(0, Number(saved_Prox.hall_Of_Heroes_Overhead_Sec))); }
	}
	if(typeof saved_Prox.amortize_Mode === "string" && typeof proximity_Amortize_Mode_Select_Element !== "undefined" && proximity_Amortize_Mode_Select_Element)
	{
		proximity_Amortize_Mode_Select_Element.value = saved_Prox.amortize_Mode;
	}
}

/* ---------- Dynamic Editable & Auto-Learning Travel Map State ---------- */
let travel_Map_State = {
	auto_Learn_Mode: "smart_avg",
	max_Learn_Min: 3.5,
	strict_Transit_Only: true,
	mobility: Object.assign({}, typeof DDO_MOBILITY_DEFAULTS !== "undefined" ? DDO_MOBILITY_DEFAULTS : { preset: "standard_mount", sustained_Speed_Pct: 130, sprint_Boost_Pct: 0, sprint_Uptime_Pct: 0, mount_Speed_Pct: 200, mount_Summon_Sec: 3.0, pathing_Factor: 1.2, leaps: [] }),
	method_Costs: {},
	edge_Overrides: {},
	turn_Overrides: {},
	portal_Coords: {},
	gianthold_Farshifts: { stormeye: "auto", stormfist: "auto", stormheart: "auto" },
	custom_Edges: [],
	recent_Observations: []
};

function get_Travel_Map_State_For_Save()
{
	return {
		auto_Learn_Mode: travel_Map_State.auto_Learn_Mode || "smart_avg",
		max_Learn_Min: Number(travel_Map_State.max_Learn_Min || 3.5),
		strict_Transit_Only: travel_Map_State.strict_Transit_Only !== false,
		mobility: JSON.parse(JSON.stringify(travel_Map_State.mobility || DDO_MOBILITY_DEFAULTS)),
		method_Costs: Object.assign({}, travel_Map_State.method_Costs || {}),
		edge_Overrides: JSON.parse(JSON.stringify(travel_Map_State.edge_Overrides || {})),
		turn_Overrides: JSON.parse(JSON.stringify(travel_Map_State.turn_Overrides || {})),
		portal_Coords: JSON.parse(JSON.stringify(travel_Map_State.portal_Coords || {})),
		gianthold_Farshifts: Object.assign({ stormeye: "auto", stormfist: "auto", stormheart: "auto" }, travel_Map_State.gianthold_Farshifts || {}),
		custom_Edges: JSON.parse(JSON.stringify(travel_Map_State.custom_Edges || [])),
		recent_Observations: (travel_Map_State.recent_Observations || []).slice(0, 30)
	};
}

function restore_Travel_Map_State_From_Save(saved_Map)
{
	if(!saved_Map || typeof saved_Map !== "object") { return; }
	const base_Mob = typeof DDO_MOBILITY_DEFAULTS !== "undefined" ? DDO_MOBILITY_DEFAULTS : {};
	const norm_GH_State = (v) => (v === "unlocked" || v === "locked") ? v : "auto";
	const raw_GH = (saved_Map.gianthold_Farshifts && typeof saved_Map.gianthold_Farshifts === "object") ? saved_Map.gianthold_Farshifts : {};
	travel_Map_State = {
		auto_Learn_Mode: ["smart_avg", "faster_only", "overwrite", "off"].includes(saved_Map.auto_Learn_Mode) ? saved_Map.auto_Learn_Mode : "smart_avg",
		max_Learn_Min: (Number.isFinite(Number(saved_Map.max_Learn_Min)) && Number(saved_Map.max_Learn_Min) > 0) ? Number(saved_Map.max_Learn_Min) : 3.5,
		strict_Transit_Only: saved_Map.strict_Transit_Only !== false,
		mobility: Object.assign({}, base_Mob, (saved_Map.mobility && typeof saved_Map.mobility === "object") ? JSON.parse(JSON.stringify(saved_Map.mobility)) : {}),
		method_Costs: (saved_Map.method_Costs && typeof saved_Map.method_Costs === "object") ? Object.assign({}, saved_Map.method_Costs) : {},
		edge_Overrides: (saved_Map.edge_Overrides && typeof saved_Map.edge_Overrides === "object") ? JSON.parse(JSON.stringify(saved_Map.edge_Overrides)) : {},
		turn_Overrides: (saved_Map.turn_Overrides && typeof saved_Map.turn_Overrides === "object") ? JSON.parse(JSON.stringify(saved_Map.turn_Overrides)) : {},
		portal_Coords: (saved_Map.portal_Coords && typeof saved_Map.portal_Coords === "object") ? JSON.parse(JSON.stringify(saved_Map.portal_Coords)) : {},
		gianthold_Farshifts: {
			stormeye: norm_GH_State(raw_GH.stormeye),
			stormfist: norm_GH_State(raw_GH.stormfist),
			stormheart: norm_GH_State(raw_GH.stormheart)
		},
		custom_Edges: Array.isArray(saved_Map.custom_Edges) ? JSON.parse(JSON.stringify(saved_Map.custom_Edges)) : [],
		recent_Observations: Array.isArray(saved_Map.recent_Observations) ? saved_Map.recent_Observations.slice(0, 30) : []
	};
	if(!Array.isArray(travel_Map_State.mobility.leaps)) { travel_Map_State.mobility.leaps = []; }
	sync_Travel_Map_Summary_Label();
}

function on_Travel_Time_Mode_Changed()
{
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		set_Total_Time(i);
		update_Travel_Time_To_Active_Timing_Profile(i);
		set_Total_Weight_Over_Time(i);
	}
	filter_Table_Rows();
	mark_State_Dirty();
}

function push_Mobility_Undo_Snapshot(label)
{
	const prev_Mob = JSON.parse(JSON.stringify(travel_Map_State.mobility || DDO_MOBILITY_DEFAULTS));
	push_Undo_Action(label, function()
	{
		travel_Map_State.mobility = prev_Mob;
		render_Mobility_Profile_UI();
		render_Portal_Coords_Preview();
		filter_Table_Rows();
	});
}

function apply_Mobility_Preset(preset_Key)
{
	if(typeof DDO_MOBILITY_PRESETS === "undefined" || !DDO_MOBILITY_PRESETS[preset_Key]) { return; }
	const p = DDO_MOBILITY_PRESETS[preset_Key];
	push_Mobility_Undo_Snapshot("Mobility preset (" + p.label + ")");
	travel_Map_State.mobility = {
		preset: preset_Key,
		sustained_Speed_Pct: p.sustained_Speed_Pct,
		sprint_Boost_Pct: p.sprint_Boost_Pct,
		sprint_Uptime_Pct: p.sprint_Uptime_Pct,
		mount_Speed_Pct: p.mount_Speed_Pct,
		mount_Summon_Sec: p.mount_Summon_Sec,
		pathing_Factor: p.pathing_Factor,
		leaps: Array.isArray(p.leaps) ? p.leaps.slice() : [],
		tumble_Skill: p.tumble_Skill !== undefined ? Number(p.tumble_Skill) : 0,
		tumble_Charges: p.tumble_Charges !== undefined ? Number(p.tumble_Charges) : 2,
		tumble_Feat_Defensive: Boolean(p.tumble_Feat_Defensive),
		tumble_Feat_Trick_Shot: Boolean(p.tumble_Feat_Trick_Shot),
		tumble_Feat_Leg_Trick_Shot: Boolean(p.tumble_Feat_Leg_Trick_Shot),
		jump_Skill: p.jump_Skill !== undefined ? Number(p.jump_Skill) : 40,
		feather_Fall: p.feather_Fall !== undefined ? Boolean(p.feather_Fall) : true,
		swim_Skill: p.swim_Skill !== undefined ? Number(p.swim_Skill) : 10,
		vip_Public_Speed: Boolean(travel_Map_State.mobility && travel_Map_State.mobility.vip_Public_Speed)
	};
	render_Mobility_Profile_UI();
	render_Portal_Coords_Preview();
	filter_Table_Rows();
	if(typeof is_Hub_Map_Visible === "function" && is_Hub_Map_Visible()) { render_Hub_Map_Tab(); }
	mark_State_Dirty();
}

function on_Mobility_Profile_Changed()
{
	push_Mobility_Undo_Snapshot("Mobility profile settings");
	const mob = travel_Map_State.mobility || Object.assign({}, DDO_MOBILITY_DEFAULTS);
	const read_Num = (id, fallback, lo, hi) =>
	{
		const el = document.getElementById(id);
		if(!el) { return fallback; }
		const v = Number(el.value);
		return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;
	};
	const read_Bool = (id) =>
	{
		const el = document.getElementById(id);
		return Boolean(el && el.checked);
	};
	mob.preset = "custom";
	mob.sustained_Speed_Pct = read_Num("tm_Mob_Sustained_Pct", 130, 50, 350);
	mob.sprint_Boost_Pct = read_Num("tm_Mob_Sprint_Pct", 0, 0, 100);
	mob.sprint_Uptime_Pct = read_Num("tm_Mob_Sprint_Uptime", 0, 0, 100);
	mob.mount_Speed_Pct = read_Num("tm_Mob_Mount_Select", 200, 0, 250);
	mob.mount_Summon_Sec = read_Num("tm_Mob_Mount_Cast", 3.0, 0, 5);
	mob.pathing_Factor = read_Num("tm_Mob_Pathing_Factor", 1.2, 1, 2);
	mob.tumble_Skill = Math.floor(read_Num("tm_Mob_Tumble_Skill", 0, 0, 200));
	mob.tumble_Charges = Math.round(read_Num("tm_Mob_Tumble_Charges", 2, 2, 6));
	mob.tumble_Feat_Defensive = read_Bool("tm_Mob_Tumble_Def");
	mob.tumble_Feat_Trick_Shot = read_Bool("tm_Mob_Tumble_Trick");
	mob.tumble_Feat_Leg_Trick_Shot = read_Bool("tm_Mob_Tumble_Leg_Trick");
	mob.jump_Skill = Math.round(read_Num("tm_Mob_Jump_Skill", 40, 0, 40));
	mob.feather_Fall = read_Bool("tm_Mob_Feather_Fall");
	mob.swim_Skill = Math.round(read_Num("tm_Mob_Swim_Skill", 10, 0, 400));
	mob.vip_Public_Speed = read_Bool("tm_Mob_VIP_Speed");
	travel_Map_State.mobility = mob;
	render_Mobility_Profile_UI();
	render_Portal_Coords_Preview();
	if(typeof is_Hub_Map_Visible === "function" && is_Hub_Map_Visible()) { render_Hub_Map_Tab(); }
	filter_Table_Rows();
	mark_State_Dirty();
}

function toggle_Mobility_Leap(leap_ID, checked)
{
	push_Mobility_Undo_Snapshot("Toggle leap (" + leap_ID + ")");
	const mob = travel_Map_State.mobility || Object.assign({}, DDO_MOBILITY_DEFAULTS);
	if(!Array.isArray(mob.leaps)) { mob.leaps = []; }
	mob.preset = "custom";
	if(checked && !mob.leaps.includes(leap_ID)) { mob.leaps.push(leap_ID); }
	else if(!checked) { mob.leaps = mob.leaps.filter(id => id !== leap_ID); }
	travel_Map_State.mobility = mob;
	render_Mobility_Profile_UI();
	render_Portal_Coords_Preview();
	filter_Table_Rows();
	mark_State_Dirty();
}

function render_Mobility_Profile_UI()
{
	const preset_Sel = document.getElementById("tm_Mob_Preset_Select");
	const mob = travel_Map_State.mobility || Object.assign({}, DDO_MOBILITY_DEFAULTS);
	if(preset_Sel && typeof DDO_MOBILITY_PRESETS !== "undefined")
	{
		if(preset_Sel.options.length === 0)
		{
			let html = "<option value = \"custom\">Custom Mobility Setup</option>";
			for(const k of Object.keys(DDO_MOBILITY_PRESETS))
			{
				html += "<option value = \"" + escape_HTML_Attribute(k) + "\">" + escape_HTML_Attribute(DDO_MOBILITY_PRESETS[k].label) + "</option>";
			}
			preset_Sel.innerHTML = html;
		}
		preset_Sel.value = (mob.preset && DDO_MOBILITY_PRESETS[mob.preset]) ? mob.preset : "custom";
	}
	const set_V = (id, v) => { const el = document.getElementById(id); if(el) { el.value = String(v); } };
	const set_Cb = (id, v) => { const el = document.getElementById(id); if(el) { el.checked = Boolean(v); } };
	set_V("tm_Mob_Sustained_Pct", mob.sustained_Speed_Pct ?? 130);
	set_V("tm_Mob_Sprint_Pct", mob.sprint_Boost_Pct ?? 0);
	set_V("tm_Mob_Sprint_Uptime", mob.sprint_Uptime_Pct ?? 0);
	set_V("tm_Mob_Mount_Select", mob.mount_Speed_Pct ?? 200);
	set_V("tm_Mob_Mount_Cast", mob.mount_Summon_Sec ?? 3.0);
	set_V("tm_Mob_Pathing_Factor", mob.pathing_Factor ?? 1.2);
	set_V("tm_Mob_Tumble_Skill", mob.tumble_Skill ?? 0);
	set_V("tm_Mob_Tumble_Charges", mob.tumble_Charges ?? 2);
	set_Cb("tm_Mob_Tumble_Def", mob.tumble_Feat_Defensive);
	set_Cb("tm_Mob_Tumble_Trick", mob.tumble_Feat_Trick_Shot);
	set_Cb("tm_Mob_Tumble_Leg_Trick", mob.tumble_Feat_Leg_Trick_Shot);
	set_V("tm_Mob_Jump_Skill", mob.jump_Skill !== undefined ? mob.jump_Skill : 40);
	set_Cb("tm_Mob_Feather_Fall", mob.feather_Fall !== false);
	set_V("tm_Mob_Swim_Skill", mob.swim_Skill !== undefined ? mob.swim_Skill : 10);
	set_Cb("tm_Mob_VIP_Speed", Boolean(mob.vip_Public_Speed));
	const j_Status = document.getElementById("tm_Mob_Jump_Status");
	if(j_Status && typeof get_Jump_Physics_Profile === "function")
	{
		const jp = get_Jump_Physics_Profile(mob, false);
		const ff_Rate = jp.feather_Fall ? (" · FF " + jp.descent_MPS + " m/s") : "";
		j_Status.textContent = jp.direct_Height_M + "m apex · " + jp.ledge_Grab_M + "m on-foot ledge"
			+ (jp.can_Vault_Low_Roof ? " (Roofs + Terraces)" : (jp.can_Jump_Terrace ? " (Terraces)" : " (Stairs Only)"))
			+ ff_Rate;
		const foot_MPS = Number(((DDO_BASE_RUN_SPEED_MPS || 6.9444) * ((mob.sustained_Speed_Pct || 130) / 100)).toFixed(2));
		const glide_10m = (typeof compute_Feather_Fall_Glide_Range_M === "function") ? compute_Feather_Fall_Glide_Range_M(10, foot_MPS, 0) : 17.5;
		j_Status.title = "On foot: " + jp.direct_Height_M + "m direct jump apex, up to " + jp.ledge_Grab_M + "m with flat-ledge mantle grab (+" + jp.mantle_Reach_M + "m measured pull-up reach). Feather Fall descends at a constant " + DDO_FEATHER_FALL_DESCENT_MPS + " m/s (~" + glide_10m + "m horizontal glide per 10m drop at " + foot_MPS + " m/s). While mounted: ledge-grabbing, tumbling, and leaps are disabled (direct jump " + jp.direct_Height_M + "m max; mounts are disabled in all quests except Gateway to Khyber / Path to Madness and indoor hubs).";
		j_Status.className = "tm_Tumble_Badge " + (jp.can_Vault_Low_Roof ? "is_Tumble_Flip" : (jp.can_Jump_Terrace ? "is_Tumble_Roll" : ""));
	}
	const s_Status = document.getElementById("tm_Mob_Swim_Status");
	if(s_Status && typeof get_Water_Physics_Profile === "function")
	{
		const wp = get_Water_Physics_Profile(mob);
		s_Status.textContent = "Water: " + wp.best_Water_MPS + " m/s (" + wp.mode + " · " + wp.water_Weight + "× vs land)";
		s_Status.title = "On-foot Swim: " + wp.foot_Water_MPS + " m/s (1 + base × Swim/100, Tumble disabled, hop-out leaps allowed)" + (wp.mount_Water_MPS > 0 ? (" | Mounted on water: " + wp.mount_Water_MPS + " m/s") : " | No mount");
		s_Status.className = "tm_Tumble_Badge " + (wp.water_Weight <= 1.6 ? "is_Tumble_Flip" : (wp.water_Weight <= 3.0 ? "is_Tumble_Roll" : ""));
	}

	const t_Status = document.getElementById("tm_Mob_Tumble_Status");
	if(t_Status && typeof get_Tumble_Mechanics_Profile === "function")
	{
		const tp = get_Tumble_Mechanics_Profile(mob);
		if(!tp.enabled)
		{
			t_Status.textContent = "<1 Tumble (Off)";
			t_Status.className = "tm_Tumble_Badge";
			t_Status.title = "Enter Tumble 1+ to factor ground tumble bursts into on-foot transit speed.";
		}
		else
		{
			const est_Suffix = tp.is_Estimated_Tier ? "m est." : "m";
			t_Status.textContent = tp.tier_Label + " (~" + tp.extra_Dist_M + est_Suffix + ", +" + tp.burst_Bonus_MPS + " m/s · " + tp.charges + " chg / " + tp.recharge_Sec + "s)";
			t_Status.className = "tm_Tumble_Badge " + (tp.tier === "flip" ? "is_Tumble_Flip" : "is_Tumble_Roll");
			t_Status.title = "Ground-only on-foot burst: +" + tp.extra_Dist_M + "m over " + tp.anim_Sec + "s (+" + tp.sustained_Bonus_MPS + " m/s sustained, " + tp.charges + " burst charges, " + tp.recharge_Sec + "s recharge)." + (tp.is_Estimated_Tier ? " Note: 1–35 roll distance is estimated pending exact /loc tests." : "");
		}
	}

	const leaps_Grid = document.getElementById("tm_Mob_Leaps_Grid");
	if(leaps_Grid && typeof DDO_LEAP_CATALOG !== "undefined")
	{
		const active_Set = new Set(Array.isArray(mob.leaps) ? mob.leaps : []);
		leaps_Grid.innerHTML = DDO_LEAP_CATALOG.map(lp =>
		{
			const safe_ID = escape_HTML_Attribute(lp.id);
			return "<label class = \"inline_Check_Label\" style = \"font-size:0.84em;\" title = \"" + escape_HTML_Attribute(lp.note) + "\"><input type = \"checkbox\" onchange = \"toggle_Mobility_Leap('" + safe_ID + "', this.checked)\"" + (active_Set.has(lp.id) ? " checked" : "") + "> " + escape_HTML_Attribute(lp.name) + "</label>";
		}).join("");
	}

	const prev_Bar = document.getElementById("tm_Mob_Preview_Bar");
	if(prev_Bar && typeof simulate_Distance_Transit_Seconds === "function")
	{
		const mode_Labels = {
			"mount": "Mount",
			"foot+leap+tumble": "Foot+Leap+Tumble",
			"foot+leap": "Foot+Leap",
			"foot+tumble": "Foot+Tumble",
			"foot": "Foot"
		};
		const fmt_Sim = (d, z) =>
		{
			const r = simulate_Distance_Transit_Seconds(d, z, mob);
			const m_Lbl = mode_Labels[r.mode] || "Foot";
			return "<strong>" + r.seconds + "s</strong> (" + m_Lbl + ", " + r.effective_MPS + " m/s)";
		};
		prev_Bar.innerHTML = "<span>50m Outdoor: " + fmt_Sim(50, "Marketplace") + "</span>"
			+ "<span>150m Outdoor: " + fmt_Sim(150, "Marketplace") + "</span>"
			+ "<span>300m Outdoor: " + fmt_Sim(300, "Marketplace") + "</span>"
			+ "<span>150m Indoor (No Mount): " + fmt_Sim(150, "Eveningstar Cavern") + "</span>";
	}
}

function import_Portal_Locs_From_Textarea()
{
	const ta = document.getElementById("tm_Portal_Loc_Textarea");
	const st = document.getElementById("tm_Portal_Import_Status");
	if(!ta || typeof parse_Portal_Locs_Text_Block !== "function") { return; }
	const res = parse_Portal_Locs_Text_Block(ta.value);
	if(res.count === 0)
	{
		if(st) { st.textContent = res.skipped.length > 0 ? ("No coords parsed (" + res.skipped[0] + ")") : "Paste # Zone and Portal: /loc lines first."; }
		return;
	}
	if(!travel_Map_State.portal_Coords || typeof travel_Map_State.portal_Coords !== "object")
	{
		travel_Map_State.portal_Coords = {};
	}
	for(const z of Object.keys(res.zones))
	{
		if(!travel_Map_State.portal_Coords[z]) { travel_Map_State.portal_Coords[z] = {}; }
		Object.assign(travel_Map_State.portal_Coords[z], res.zones[z]);
	}
	if(st)
	{
		const warn_Txt = (res.warnings && res.warnings.length > 0) ? (" · WARNING: " + res.warnings.join("; ")) : "";
		st.textContent = "Imported " + res.count + " portal /loc entries across " + Object.keys(res.zones).length + " zone(s)" + (res.skipped.length > 0 ? (" (" + res.skipped.length + " skipped)") : "") + warn_Txt;
	}
	ta.value = "";
	filter_Table_Rows();
	render_Travel_Map_Tab();
	show_Toast_Message("Imported " + res.count + " portal /loc coordinates" + ((res.warnings && res.warnings.length > 0) ? (" (" + res.warnings.length + " wrong-zone warning)") : "!"), 3600);
	mark_State_Dirty();
}

function export_Portal_Locs_JSON()
{
	const json = JSON.stringify(travel_Map_State.portal_Coords || {}, null, 2);
	const ta = document.getElementById("tm_Portal_Loc_Textarea");
	if(ta) { ta.value = json; }
	if(navigator.clipboard && navigator.clipboard.writeText)
	{
		navigator.clipboard.writeText(json).then(
			() => show_Toast_Message("Copied Portal /loc JSON to clipboard!"),
			() => show_Toast_Message("Portal /loc JSON placed in textarea.")
		);
	}
}

function clear_User_Portal_Locs()
{
	if(!window.confirm("Clear all imported user /loc portal coordinates for this character profile?")) { return; }
	travel_Map_State.portal_Coords = {};
	filter_Table_Rows();
	render_Travel_Map_Tab();
	show_Toast_Message("Cleared user /loc portal coordinates.");
	mark_State_Dirty();
}

function render_Portal_Coords_Preview()
{
	const wrap = document.getElementById("tm_Portal_Preview_Wrap");
	if(!wrap) { return; }
	const all_Zones = new Set([
		...Object.keys(typeof DDO_BUILTIN_PORTAL_COORDS !== "undefined" ? DDO_BUILTIN_PORTAL_COORDS : {}),
		...Object.keys(travel_Map_State.portal_Coords || {})
	]);
	if(all_Zones.size === 0)
	{
		wrap.innerHTML = "<div class = \"option_Inline_Hint\" style = \"margin-left:0;\">No hub portal /loc coordinates loaded yet. Paste DDO /loc lines above to unlock exact meter-based A → B → C hub routing!</div>";
		return;
	}
	const mob = travel_Map_State.mobility || DDO_MOBILITY_DEFAULTS;
	const chips = [];
	for(const z of Array.from(all_Zones).sort())
	{
		const p_Map = get_Merged_Portal_Coords_For_Zone(z, travel_Map_State);
		const keys = p_Map ? Object.keys(p_Map) : [];
		if(keys.length === 0) { continue; }
		let max_Pair = null;
		for(let i = 0; i < keys.length; i++)
		{
			for(let j = i + 1; j < keys.length; j++)
			{
				const d = compute_Portal_Distance_Meters(p_Map[keys[i]], p_Map[keys[j]]);
				if(d !== null && (!max_Pair || d > max_Pair.d))
				{
					max_Pair = { a: keys[i], b: keys[j], d: d };
				}
			}
		}
		let span_Txt = "";
		if(max_Pair && typeof simulate_Distance_Transit_Seconds === "function")
		{
			const sim = simulate_Distance_Transit_Seconds(max_Pair.d, z, mob);
			span_Txt = " · Max span " + Math.round(max_Pair.d) + "m (" + format_Portal_Key_Display_Name(max_Pair.a) + " ↔ " + format_Portal_Key_Display_Name(max_Pair.b) + ": " + sim.seconds + "s " + (sim.mode === "mount" ? "Mount" : sim.mode) + ")";
		}
		chips.push("<span class = \"tm_Portal_Chip\"><strong>" + escape_HTML_Attribute(format_Travel_Node_Display_Name(z)) + "</strong>: " + keys.length + " portals" + escape_HTML_Attribute(span_Txt) + "</span>");
	}
	wrap.innerHTML = "<div class = \"tm_Portal_Summary_List\">" + chips.join("") + "</div>";
}

function sync_Travel_Map_Summary_Label()
{
	const el = document.getElementById("autocomplete_Travel_Learn_Summary");
	if(!el) { return; }
	const mode_Names = {
		smart_avg: "Smart Average (EMA)",
		faster_only: "Faster Only",
		overwrite: "Overwrite Latest",
		off: "Off (Manual Only)"
	};
	const ov_Count = Object.keys(travel_Map_State.edge_Overrides || {}).length;
	const cust_Count = (travel_Map_State.custom_Edges || []).length;
	el.textContent = (mode_Names[travel_Map_State.auto_Learn_Mode] || "Smart Average")
		+ (ov_Count + cust_Count > 0 ? (" · " + ov_Count + " overrides" + (cust_Count > 0 ? (", " + cust_Count + " custom") : "")) : "");
}

function on_Travel_Map_Settings_Changed()
{
	const mode_Sel = document.getElementById("tm_Auto_Learn_Mode_Select");
	const max_Inp = document.getElementById("tm_Max_Learn_Min_Input");
	const strict_Cb = document.getElementById("tm_Strict_Transit_Cb");
	if(mode_Sel) { travel_Map_State.auto_Learn_Mode = mode_Sel.value || "smart_avg"; }
	if(max_Inp)
	{
		const v = Number(max_Inp.value);
		if(Number.isFinite(v) && v >= 0.25) { travel_Map_State.max_Learn_Min = v; }
	}
	if(strict_Cb) { travel_Map_State.strict_Transit_Only = Boolean(strict_Cb.checked); }
	sync_Travel_Map_Summary_Label();
	render_Travel_Map_Tab();
	mark_State_Dirty();
}

function push_Travel_Map_Undo_Snapshot(label)
{
	const snap = JSON.parse(JSON.stringify({
		method_Costs: travel_Map_State.method_Costs || {},
		edge_Overrides: travel_Map_State.edge_Overrides || {},
		turn_Overrides: travel_Map_State.turn_Overrides || {},
		custom_Edges: travel_Map_State.custom_Edges || []
	}));
	push_Undo_Action(label, function()
	{
		travel_Map_State.method_Costs = snap.method_Costs;
		travel_Map_State.edge_Overrides = snap.edge_Overrides;
		travel_Map_State.turn_Overrides = snap.turn_Overrides;
		travel_Map_State.custom_Edges = snap.custom_Edges;
		filter_Table_Rows();
		render_Travel_Map_Tab();
		sync_Travel_Map_Summary_Label();
	});
}

function on_Travel_Method_Cost_Changed(method_Key, raw_Val)
{
	push_Travel_Map_Undo_Snapshot("Travel method cost (" + method_Key + ")");
	const clean = String(raw_Val ?? "").trim();
	if(clean === "")
	{
		delete travel_Map_State.method_Costs[method_Key];
	}
	else
	{
		const v = Number(clean);
		if(Number.isFinite(v) && v >= 0)
		{
			travel_Map_State.method_Costs[method_Key] = Number(v.toFixed(2));
		}
	}
	filter_Table_Rows();
	render_Travel_Map_Edges_Table();
	sync_Travel_Map_Summary_Label();
	mark_State_Dirty();
}

function on_Travel_Edge_Minutes_Changed(edge_Key, from_Node, to_Node, is_Directed, custom_Idx, raw_Val)
{
	const v = Number(raw_Val);
	if(!Number.isFinite(v) || v < 0) { return; }
	push_Travel_Map_Undo_Snapshot("Travel edge " + from_Node + " → " + to_Node);
	const rounded = Number(v.toFixed(2));
	if(custom_Idx >= 0 && travel_Map_State.custom_Edges[custom_Idx])
	{
		travel_Map_State.custom_Edges[custom_Idx].minutes = rounded;
	}
	else if(String(edge_Key).startsWith("turn::"))
	{
		if(!travel_Map_State.turn_Overrides) { travel_Map_State.turn_Overrides = {}; }
		const prev = travel_Map_State.turn_Overrides[edge_Key];
		travel_Map_State.turn_Overrides[edge_Key] = {
			minutes: rounded,
			samples: prev ? Number(prev.samples || 0) : 0,
			source: "manual",
			locked: prev ? Boolean(prev.locked) : true,
			last_Updated: Date.now()
		};
	}
	else
	{
		const prev = travel_Map_State.edge_Overrides[edge_Key];
		travel_Map_State.edge_Overrides[edge_Key] = {
			minutes: rounded,
			samples: prev ? Number(prev.samples || 0) : 0,
			source: "manual",
			locked: prev ? Boolean(prev.locked) : true,
			last_Updated: Date.now()
		};
	}
	filter_Table_Rows();
	render_Travel_Map_Tab();
	sync_Travel_Map_Summary_Label();
	mark_State_Dirty();
}

function toggle_Travel_Edge_Lock(edge_Key, default_Min, checked)
{
	push_Travel_Map_Undo_Snapshot("Lock travel edge " + edge_Key);
	const target_Map = String(edge_Key).startsWith("turn::")
		? (travel_Map_State.turn_Overrides || (travel_Map_State.turn_Overrides = {}))
		: travel_Map_State.edge_Overrides;
	const prev = target_Map[edge_Key];
	if(prev)
	{
		prev.locked = Boolean(checked);
	}
	else if(checked)
	{
		target_Map[edge_Key] = {
			minutes: Number(Number(default_Min || 0).toFixed(2)),
			samples: 0,
			source: "manual",
			locked: true,
			last_Updated: Date.now()
		};
	}
	render_Travel_Map_Tab();
	mark_State_Dirty();
}

function split_Travel_Edge_Into_Directed(from_Node, to_Node, current_Min)
{
	push_Travel_Map_Undo_Snapshot("Split travel edge " + from_Node + " ↔ " + to_Node);
	const bi_K = make_Undirected_Travel_Edge_Key(from_Node, to_Node);
	const prev = travel_Map_State.edge_Overrides[bi_K];
	const base_M = prev ? Number(prev.minutes) : Number(Number(current_Min || 0.5).toFixed(2));
	const fwd_K = make_Directed_Travel_Edge_Key(from_Node, to_Node);
	const rev_K = make_Directed_Travel_Edge_Key(to_Node, from_Node);
	if(!travel_Map_State.edge_Overrides[fwd_K])
	{
		travel_Map_State.edge_Overrides[fwd_K] = { minutes: base_M, samples: prev ? Number(prev.samples || 0) : 0, source: prev ? prev.source : "manual", locked: Boolean(prev && prev.locked), last_Updated: Date.now() };
	}
	if(!travel_Map_State.edge_Overrides[rev_K])
	{
		travel_Map_State.edge_Overrides[rev_K] = { minutes: base_M, samples: 0, source: prev ? prev.source : "manual", locked: Boolean(prev && prev.locked), last_Updated: Date.now() };
	}
	delete travel_Map_State.edge_Overrides[bi_K];
	filter_Table_Rows();
	render_Travel_Map_Tab();
	mark_State_Dirty();
}

function reset_Single_Travel_Edge(edge_Key, custom_Idx)
{
	push_Travel_Map_Undo_Snapshot("Reset travel edge");
	if(custom_Idx >= 0 && travel_Map_State.custom_Edges[custom_Idx])
	{
		const ce = travel_Map_State.custom_Edges[custom_Idx];
		travel_Map_State.custom_Edges.splice(custom_Idx, 1);
		delete travel_Map_State.edge_Overrides[make_Directed_Travel_Edge_Key(ce.from, ce.to)];
		delete travel_Map_State.edge_Overrides[make_Directed_Travel_Edge_Key(ce.to, ce.from)];
		delete travel_Map_State.edge_Overrides[make_Undirected_Travel_Edge_Key(ce.from, ce.to)];
	}
	else if(String(edge_Key).startsWith("turn::"))
	{
		if(travel_Map_State.turn_Overrides) { delete travel_Map_State.turn_Overrides[edge_Key]; }
	}
	else
	{
		delete travel_Map_State.edge_Overrides[edge_Key];
	}
	filter_Table_Rows();
	render_Travel_Map_Tab();
	sync_Travel_Map_Summary_Label();
	mark_State_Dirty();
}

function add_Custom_Travel_Edge_From_UI()
{
	const from_El = document.getElementById("tm_Custom_From_Select");
	const to_El = document.getElementById("tm_Custom_To_Select");
	const min_El = document.getElementById("tm_Custom_Min_Input");
	const bi_El = document.getElementById("tm_Custom_Bidir_Cb");
	const lbl_El = document.getElementById("tm_Custom_Label_Input");
	const from = from_El ? from_El.value : "";
	const to = to_El ? to_El.value : "";
	if(!from || !to || from === to)
	{
		window.alert("Choose two different zones to connect.");
		return;
	}
	const mins = Math.max(0, Number((min_El && min_El.value) || 0.5));
	travel_Map_State.custom_Edges.push({
		from: from,
		to: to,
		minutes: Number(mins.toFixed(2)),
		bidirectional: bi_El ? Boolean(bi_El.checked) : true,
		label: (lbl_El && lbl_El.value.trim()) ? lbl_El.value.trim() : "Custom"
	});
	if(lbl_El) { lbl_El.value = ""; }
	filter_Table_Rows();
	render_Travel_Map_Tab();
	sync_Travel_Map_Summary_Label();
	show_Toast_Message("Added custom travel link: " + format_Travel_Node_Display_Name(from) + " → " + format_Travel_Node_Display_Name(to));
	mark_State_Dirty();
}

function add_Custom_Travel_Edge_Quick(from_Node, to_Node, measured_Min)
{
	if(!from_Node || !to_Node || from_Node === to_Node) { return; }
	const m = Number(Math.max(0.05, Number(measured_Min || 0.5)).toFixed(2));
	travel_Map_State.custom_Edges.push({
		from: from_Node,
		to: to_Node,
		minutes: m,
		bidirectional: false,
		label: "Observed Shortcut"
	});
	filter_Table_Rows();
	render_Travel_Map_Tab();
	sync_Travel_Map_Summary_Label();
	show_Toast_Message("Added shortcut: " + format_Travel_Node_Display_Name(from_Node) + " → " + format_Travel_Node_Display_Name(to_Node) + " (" + m + "m)");
	mark_State_Dirty();
}

function reset_Auto_Learned_Travel_Edges()
{
	let removed = 0;
	for(const k of Object.keys(travel_Map_State.edge_Overrides || {}))
	{
		const rec = travel_Map_State.edge_Overrides[k];
		if(rec && rec.source === "auto" && !rec.locked)
		{
			delete travel_Map_State.edge_Overrides[k];
			removed++;
		}
	}
	for(const k of Object.keys(travel_Map_State.turn_Overrides || {}))
	{
		const rec = travel_Map_State.turn_Overrides[k];
		if(rec && rec.source === "auto" && !rec.locked)
		{
			delete travel_Map_State.turn_Overrides[k];
			removed++;
		}
	}
	filter_Table_Rows();
	render_Travel_Map_Tab();
	sync_Travel_Map_Summary_Label();
	show_Toast_Message("Reset " + removed + " auto-learned connection/turn weight(s) back to defaults.");
	mark_State_Dirty();
}

function reset_All_Travel_Map_Weights()
{
	if(!window.confirm("Reset all manual overrides, turn overrides, auto-learned connection times, method costs, and custom connections for this character profile?"))
	{
		return;
	}
	travel_Map_State.method_Costs = {};
	travel_Map_State.edge_Overrides = {};
	travel_Map_State.turn_Overrides = {};
	travel_Map_State.custom_Edges = [];
	filter_Table_Rows();
	render_Travel_Map_Tab();
	sync_Travel_Map_Summary_Label();
	show_Toast_Message("Travel Map weights reset to defaults.");
	mark_State_Dirty();
}

function clear_Travel_Observations_Log()
{
	travel_Map_State.recent_Observations = [];
	render_Travel_Map_Observations_Table();
	mark_State_Dirty();
}

function record_Live_Travel_Observation(from_Node, to_Node, elapsed_Min, arrival_Kind, prev_Entry_Portal = "")
{
	if(!from_Node || !to_Node || from_Node === to_Node) { return { kind: "ignored" }; }
	const access_Cfg = get_Active_Travel_Access_Config();
	const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
	const now_Time_Str = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
	const max_Cap = Math.max(0.25, Number(travel_Map_State.max_Learn_Min || 3.5));
	const mode = travel_Map_State.auto_Learn_Mode || "smart_avg";
	const measured = Number(Math.max(0, Number(elapsed_Min || 0)).toFixed(2));

	const direct = typeof find_Direct_Travel_Edge_Info === "function"
		? find_Direct_Travel_Edge_Info(from_Node, to_Node, access_Cfg, time_Rules, travel_Map_State)
		: null;

	const push_Obs = (entry) =>
	{
		travel_Map_State.recent_Observations.unshift(entry);
		if(travel_Map_State.recent_Observations.length > 30)
		{
			travel_Map_State.recent_Observations.length = 30;
		}
		const pl_Modal = document.getElementById("planners_Modal");
		const tm_Panel = document.getElementById("pl_Panel_travel_map");
		if(pl_Modal && pl_Modal.style.display !== "none" && tm_Panel && tm_Panel.style.display !== "none")
		{
			render_Travel_Map_Tab();
		}
	};

	if(direct)
	{
		const is_Post_TP = arrival_Kind === "teleport";
		const is_Airship = arrival_Kind === "airship" || from_Node === "__Guild_Airship__" || to_Node === "__Guild_Airship__";
		const known_Entry = is_Post_TP ? "__Teleport__" : (prev_Entry_Portal || "");
		const tag_Prefix = is_Post_TP
			? "Post-Teleport · "
			: (is_Airship ? "Airship · " : (known_Entry ? ("via " + format_Portal_Key_Display_Name(known_Entry) + " · ") : ""));

		// Guard 1: ALWAYS ignore A -> B -> A bounce-backs (stepping through a gate and stepping right back!)
		if(!is_Post_TP && !is_Airship && known_Entry && known_Entry === to_Node)
		{
			push_Obs({
				ts: Date.now(),
				time_Str: now_Time_Str,
				from: from_Node,
				to: to_Node,
				measured: measured,
				kind: "bounce_back_ignored",
				result_Text: "Bounce-back ignored (" + format_Travel_Node_Display_Name(known_Entry) + " → " + format_Travel_Node_Display_Name(from_Node) + " → " + format_Travel_Node_Display_Name(to_Node) + ")",
				can_Add_Custom: false
			});
			return { kind: "bounce_back_ignored" };
		}

		// Guard 2: Sanity min/max transit cap (filters out AFK / banking / grouping)
		if(measured < 0.05 || measured > max_Cap)
		{
			push_Obs({
				ts: Date.now(),
				time_Str: now_Time_Str,
				from: from_Node,
				to: to_Node,
				measured: measured,
				kind: "direct_skipped",
				result_Text: tag_Prefix + (measured > max_Cap ? ("Ignored (> " + max_Cap + "m AFK cap)") : "Ignored (< 0.05m)"),
				can_Add_Custom: false
			});
			return { kind: "direct_skipped" };
		}

		// Guard 3: Strict A->B->C / Post-Teleport mode requires a known entry portal
		if(travel_Map_State.strict_Transit_Only !== false && !is_Post_TP && !is_Airship && (!known_Entry || known_Entry === "__Default__" || known_Entry === "__Start__"))
		{
			push_Obs({
				ts: Date.now(),
				time_Str: now_Time_Str,
				from: from_Node,
				to: to_Node,
				measured: measured,
				kind: "direct_observed",
				result_Text: "Observed (strict A→B→C: unknown entry gate)",
				can_Add_Custom: false
			});
			return { kind: "direct_observed" };
		}

		if(mode === "off")
		{
			push_Obs({
				ts: Date.now(),
				time_Str: now_Time_Str,
				from: from_Node,
				to: to_Node,
				measured: measured,
				kind: "direct_observed",
				result_Text: tag_Prefix + "Observed (auto-learn Off)",
				can_Add_Custom: false
			});
			return { kind: "direct_observed" };
		}

		const blend_Record = (store, key, default_Baseline) =>
		{
			const existing = store[key];
			if(existing && existing.locked) { return { status: "locked", cur: Number(existing.minutes) }; }
			const cur_Min = existing ? Number(existing.minutes) : default_Baseline;
			const prev_Samples = existing ? Number(existing.samples || 0) : 0;
			let next_Min = cur_Min;
			let updated = false;
			if(mode === "faster_only")
			{
				if(measured < cur_Min - 0.01) { next_Min = measured; updated = true; }
			}
			else if(mode === "overwrite")
			{
				next_Min = measured; updated = true;
			}
			else
			{
				next_Min = (prev_Samples === 0 && (!existing || existing.source !== "manual"))
					? measured
					: Number(((cur_Min * 0.65) + (measured * 0.35)).toFixed(2));
				updated = true;
			}
			if(updated)
			{
				store[key] = {
					minutes: Number(next_Min.toFixed(2)),
					samples: prev_Samples + 1,
					source: "auto",
					locked: false,
					last_Updated: Date.now()
				};
				return { status: "updated", prev: cur_Min, next: next_Min, samples: prev_Samples + 1 };
			}
			return { status: "kept", cur: cur_Min };
		};

		// Update exact turn triple (turn::A->B->C) whenever entry portal is known!
		let primary_Res = null;
		if(known_Entry && known_Entry !== "__Start__" && known_Entry !== "__Default__" && typeof make_Turn_Travel_Key === "function")
		{
			if(!travel_Map_State.turn_Overrides) { travel_Map_State.turn_Overrides = {}; }
			const tk = make_Turn_Travel_Key(known_Entry, from_Node, to_Node);
			primary_Res = blend_Record(travel_Map_State.turn_Overrides, tk, direct.default_Min);
		}
		// Also update general directed edge when hub has no portal /loc coords (or entry unknown)
		const has_Portals = Boolean(typeof get_Merged_Portal_Coords_For_Zone === "function" && get_Merged_Portal_Coords_For_Zone(from_Node, travel_Map_State));
		if(!primary_Res || !has_Portals)
		{
			const edge_Res = blend_Record(travel_Map_State.edge_Overrides, direct.dir_Key, direct.default_Min);
			if(!primary_Res) { primary_Res = edge_Res; }
		}

		if(primary_Res && primary_Res.status === "locked")
		{
			push_Obs({
				ts: Date.now(),
				time_Str: now_Time_Str,
				from: from_Node,
				to: to_Node,
				measured: measured,
				kind: "direct_locked",
				result_Text: tag_Prefix + "Locked at " + primary_Res.cur.toFixed(2) + "m (not changed)",
				can_Add_Custom: false
			});
			return { kind: "direct_locked" };
		}
		if(primary_Res && primary_Res.status === "updated")
		{
			sync_Travel_Map_Summary_Label();
			push_Obs({
				ts: Date.now(),
				time_Str: now_Time_Str,
				from: from_Node,
				to: to_Node,
				measured: measured,
				kind: "auto_updated",
				result_Text: tag_Prefix + "Updated " + primary_Res.prev.toFixed(2) + "m → " + primary_Res.next.toFixed(2) + "m (" + primary_Res.samples + "×)",
				can_Add_Custom: false
			});
			mark_State_Dirty();
			return { kind: "auto_updated", prev_Min: primary_Res.prev, new_Min: primary_Res.next };
		}
		push_Obs({
			ts: Date.now(),
			time_Str: now_Time_Str,
			from: from_Node,
			to: to_Node,
			measured: measured,
			kind: "direct_observed",
			result_Text: tag_Prefix + "Slower than " + (primary_Res ? primary_Res.cur.toFixed(2) : direct.default_Min.toFixed(2)) + "m (kept)",
			can_Add_Custom: false
		});
		return { kind: "direct_observed" };
	}

	// Unconnected jump: check if destination is a valid Teleport / Clicky destination!
	const tp_Method = typeof detect_Teleport_Method_For_Destination === "function"
		? detect_Teleport_Method_For_Destination(to_Node, access_Cfg)
		: null;
	if(tp_Method)
	{
		push_Obs({
			ts: Date.now(),
			time_Str: now_Time_Str,
			from: from_Node,
			to: to_Node,
			measured: measured,
			kind: "teleport_detected",
			result_Text: "Teleport detected (" + tp_Method + ") — timing next leg from " + format_Travel_Node_Display_Name(to_Node),
			can_Add_Custom: false
		});
		return { kind: "teleport_detected", method: tp_Method };
	}

	push_Obs({
		ts: Date.now(),
		time_Str: now_Time_Str,
		from: from_Node,
		to: to_Node,
		measured: measured,
		kind: "unconnected_jump",
		result_Text: "Unconnected jump (Recall / Bind / Shortcut)",
		can_Add_Custom: measured >= 0.05 && measured <= max_Cap
	});
	return { kind: "unconnected_jump" };
}

function populate_Travel_Map_Node_Selects()
{
	const from_Sel = document.getElementById("tm_Custom_From_Select");
	const to_Sel = document.getElementById("tm_Custom_To_Select");
	if(!from_Sel || !to_Sel || typeof get_All_Known_Travel_Nodes !== "function") { return; }
	if(from_Sel.options.length > 5 && to_Sel.options.length > 5) { return; }
	const nodes = get_All_Known_Travel_Nodes();
	const opts_HTML = nodes.map(n => "<option value = \"" + escape_HTML_Attribute(n) + "\">" + escape_HTML_Attribute(format_Travel_Node_Display_Name(n)) + "</option>").join("");
	from_Sel.innerHTML = opts_HTML;
	to_Sel.innerHTML = opts_HTML;
	from_Sel.value = "Marketplace";
	to_Sel.value = "Harbor";
}

function render_Travel_Map_Tab()
{
	const mode_Sel = document.getElementById("tm_Auto_Learn_Mode_Select");
	const max_Inp = document.getElementById("tm_Max_Learn_Min_Input");
	const strict_Cb = document.getElementById("tm_Strict_Transit_Cb");
	if(mode_Sel) { mode_Sel.value = travel_Map_State.auto_Learn_Mode || "smart_avg"; }
	if(max_Inp) { max_Inp.value = String(travel_Map_State.max_Learn_Min || 3.5); }
	if(strict_Cb) { strict_Cb.checked = travel_Map_State.strict_Transit_Only !== false; }
	populate_Travel_Map_Node_Selects();
	render_Mobility_Profile_UI();
	render_Portal_Coords_Preview();

	const sum_El = document.getElementById("tm_Summary_Bar");
	if(sum_El)
	{
		let manual_Cnt = 0, auto_Cnt = 0, turn_Cnt = 0;
		for(const k of Object.keys(travel_Map_State.edge_Overrides || {}))
		{
			if(travel_Map_State.edge_Overrides[k] && travel_Map_State.edge_Overrides[k].source === "auto") { auto_Cnt++; }
			else { manual_Cnt++; }
		}
		for(const k of Object.keys(travel_Map_State.turn_Overrides || {}))
		{
			turn_Cnt++;
			if(travel_Map_State.turn_Overrides[k] && travel_Map_State.turn_Overrides[k].source === "auto") { auto_Cnt++; }
			else { manual_Cnt++; }
		}
		let portal_Total = 0;
		for(const z of Object.keys(travel_Map_State.portal_Coords || {})) { portal_Total += Object.keys(travel_Map_State.portal_Coords[z] || {}).length; }
		sum_El.innerHTML = "<span>Auto-Learned: <strong>" + auto_Cnt + "</strong></span>"
			+ "<span>Manual Overrides: <strong>" + manual_Cnt + "</strong></span>"
			+ "<span>Turn (A→B→C): <strong>" + turn_Cnt + "</strong></span>"
			+ "<span>Portal /locs: <strong>" + portal_Total + "</strong></span>"
			+ "<span>Custom Links: <strong>" + (travel_Map_State.custom_Edges || []).length + "</strong></span>";
	}

	const m_Grid = document.getElementById("tm_Method_Costs_Grid");
	if(m_Grid && typeof DDO_TRAVEL_METHOD_LABELS !== "undefined")
	{
		const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
		const load_Min = Number(time_Rules.min_Per_Load || 0.15);
		const std_TP_Ph = (load_Min + Number(time_Rules.teleport_Overhead_Sec !== undefined ? time_Rules.teleport_Overhead_Sec : 6) / 60).toFixed(2);
		const hoh_TP_Ph = (load_Min + Number(time_Rules.hall_Of_Heroes_Overhead_Sec !== undefined ? time_Rules.hall_Of_Heroes_Overhead_Sec : 25) / 60).toFixed(2);
		const non_TP_Keys = new Set(["stormreach_Teleporter", "airship_Board", "airship_Navigate"]);
		m_Grid.innerHTML = Object.keys(DDO_TRAVEL_METHOD_LABELS).map(mk =>
		{
			const cur_V = (travel_Map_State.method_Costs && travel_Map_State.method_Costs[mk] !== undefined) ? String(travel_Map_State.method_Costs[mk]) : "";
			const def_Ph = mk === "hall_Of_Heroes_Passport" ? hoh_TP_Ph : (non_TP_Keys.has(mk) ? load_Min.toFixed(2) : std_TP_Ph);
			return "<div class = \"tm_Method_Item\"><span>" + escape_HTML_Attribute(DDO_TRAVEL_METHOD_LABELS[mk]) + "</span>"
				+ "<input type = \"number\" class = \"tm_Min_Input\" min = \"0\" max = \"10\" step = \"0.02\" value = \"" + escape_HTML_Attribute(cur_V) + "\" placeholder = \"" + escape_HTML_Attribute(def_Ph) + "\" onchange = \"on_Travel_Method_Cost_Changed('" + mk + "', this.value)\"></div>";
		}).join("");
	}

	render_Travel_Map_Edges_Table();
	render_Travel_Map_Observations_Table();
	sync_Travel_Map_Summary_Label();
}

function render_Travel_Map_Edges_Table()
{
	const tbody = document.getElementById("tm_Edges_Body");
	if(!tbody || typeof get_All_Editable_Travel_Edges !== "function") { return; }
	const q = ((document.getElementById("tm_Search_Input") || {}).value || "").trim().toLowerCase();
	const kind_F = ((document.getElementById("tm_Kind_Filter_Select") || {}).value || "all");
	const access_Cfg = get_Active_Travel_Access_Config();
	const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;

	let rows = get_All_Editable_Travel_Edges(access_Cfg, time_Rules, travel_Map_State);
	// Append turn-specific (A -> B -> C) overrides so users can view/edit/lock/reset them
	const t_Ov = travel_Map_State.turn_Overrides || {};
	for(const tk of Object.keys(t_Ov))
	{
		if(!tk.startsWith("turn::")) { continue; }
		const parts = tk.slice(6).split("->");
		if(parts.length !== 3) { continue; }
		const rec = t_Ov[tk];
		rows.unshift({
			key: tk,
			bidir_Key: tk,
			from: parts[0] + " → " + parts[1],
			to: parts[2],
			directed: true,
			kind: "turn",
			label: "Turn (A→B→C)",
			custom_Index: -1,
			default_Min: Number((time_Rules.min_Per_Load + time_Rules.walk_Extra_Min).toFixed(2)),
			minutes: Number(rec.minutes || 0),
			source: rec.source || "auto",
			samples: Number(rec.samples || 0),
			locked: Boolean(rec.locked)
		});
	}
	rows = rows.filter(r =>
	{
		if(kind_F === "modified" && r.source === "default" && r.kind !== "custom") { return false; }
		else if(kind_F !== "all" && kind_F !== "modified" && r.kind !== kind_F) { return false; }
		if(q)
		{
			const hay = (format_Travel_Node_Display_Name(r.from) + " " + format_Travel_Node_Display_Name(r.to) + " " + r.label + " " + r.source).toLowerCase();
			if(!hay.includes(q)) { return false; }
		}
		return true;
	});

	if(rows.length === 0)
	{
		tbody.innerHTML = "<tr><td colspan = \"7\" style = \"text-align:center;padding:10px;\">No matching connections.</td></tr>";
		return;
	}

	tbody.innerHTML = rows.map(r =>
	{
		const from_Disp = format_Travel_Node_Display_Name(r.from);
		const to_Disp = format_Travel_Node_Display_Name(r.to);
		const arrow = r.directed ? " → " : " ↔ ";
		const safe_K = escape_HTML_Attribute(r.key).replace(/'/g, "\\'");
		const safe_F = escape_HTML_Attribute(r.from).replace(/'/g, "\\'");
		const safe_T = escape_HTML_Attribute(r.to).replace(/'/g, "\\'");
		const badge_Cls = r.source === "auto" ? "tm_Badge_Auto" : (r.source === "manual" || r.kind === "custom" ? "tm_Badge_Manual" : "tm_Badge_Default");
		const badge_Txt = r.kind === "custom" ? "Custom" : (r.source === "auto" ? ("Auto (" + r.samples + "×)") : (r.source === "manual" ? "Manual" : "Default"));
		const split_Btn = (!r.directed && r.kind === "walk")
			? ("<button type = \"button\" class = \"inline_Small_Button\" onclick = \"split_Travel_Edge_Into_Directed('" + safe_F + "', '" + safe_T + "', " + r.minutes + ")\" title = \"Split into separate A→B and B→A directional times\">Split</button> ")
			: "";
		const reset_Btn = (r.source !== "default" || r.kind === "custom")
			? ("<button type = \"button\" class = \"inline_Small_Button\" onclick = \"reset_Single_Travel_Edge('" + safe_K + "', " + r.custom_Index + ")\">" + (r.kind === "custom" ? "Delete" : "Reset") + "</button>")
			: "";
		return "<tr>"
			+ "<td><strong>" + escape_HTML_Attribute(from_Disp) + "</strong>" + arrow + "<strong>" + escape_HTML_Attribute(to_Disp) + "</strong></td>"
			+ "<td><span class = \"pl_Sub_Hint\">" + escape_HTML_Attribute(r.label || r.kind) + "</span></td>"
			+ "<td>" + r.default_Min.toFixed(2) + "m</td>"
			+ "<td><input type = \"number\" class = \"tm_Min_Input\" min = \"0\" max = \"20\" step = \"0.05\" value = \"" + r.minutes.toFixed(2) + "\" onchange = \"on_Travel_Edge_Minutes_Changed('" + safe_K + "', '" + safe_F + "', '" + safe_T + "', " + (r.directed ? "true" : "false") + ", " + r.custom_Index + ", this.value)\"></td>"
			+ "<td><span class = \"tm_Badge " + badge_Cls + "\">" + escape_HTML_Attribute(badge_Txt) + "</span></td>"
			+ "<td style = \"text-align:center;\"><input type = \"checkbox\"" + (r.locked ? " checked" : "") + (r.kind === "custom" ? " disabled" : (" onchange = \"toggle_Travel_Edge_Lock('" + safe_K + "', " + r.default_Min + ", this.checked)\"")) + " title = \"Lock prevents auto-learning from overwriting this connection\"></td>"
			+ "<td>" + split_Btn + reset_Btn + "</td>"
			+ "</tr>";
	}).join("");
}

function render_Travel_Map_Observations_Table()
{
	const tbody = document.getElementById("tm_Obs_Body");
	if(!tbody) { return; }
	const list = travel_Map_State.recent_Observations || [];
	if(list.length === 0)
	{
		tbody.innerHTML = "<tr><td colspan = \"4\" style = \"text-align:center;padding:10px;\">No live zone transits recorded yet. Enable DDO Audit tracking and travel between zones, ride your Guild Airship, or cast Teleport to auto-calibrate your map!</td></tr>";
		return;
	}
	tbody.innerHTML = list.map(o =>
	{
		const badge_Cls = o.kind === "teleport_detected" ? "tm_Badge_Teleport" : (o.kind === "auto_updated" ? "tm_Badge_Auto" : "tm_Badge_Default");
		const safe_F = escape_HTML_Attribute(o.from).replace(/'/g, "\\'");
		const safe_T = escape_HTML_Attribute(o.to).replace(/'/g, "\\'");
		const add_Btn = o.can_Add_Custom
			? (" <button type = \"button\" class = \"inline_Small_Button\" onclick = \"add_Custom_Travel_Edge_Quick('" + safe_F + "', '" + safe_T + "', " + Number(o.measured || 0.5) + ")\">+ Add Shortcut</button>")
			: "";
		return "<tr>"
			+ "<td>" + escape_HTML_Attribute(o.time_Str || "") + "</td>"
			+ "<td>" + escape_HTML_Attribute(format_Travel_Node_Display_Name(o.from)) + " → " + escape_HTML_Attribute(format_Travel_Node_Display_Name(o.to)) + "</td>"
			+ "<td>" + Number(o.measured || 0).toFixed(2) + "m</td>"
			+ "<td><span class = \"tm_Badge " + badge_Cls + "\">" + escape_HTML_Attribute(o.result_Text || "") + "</span>" + add_Btn + "</td>"
			+ "</tr>";
	}).join("");
}

const TRAVEL_ACCESS_CHECKBOX_MAP = {
	guild_Airship: "ta_Guild_Airship",
	guild_Airship_Farshifter: "ta_Guild_Airship_Farshifter",
	guild_Airship_Navigator: "ta_Guild_Airship_Navigator",
	guild_Airship_Planescaller: "ta_Guild_Airship_Planescaller",
	guild_Airship_Teleporter: "ta_Guild_Airship_Teleporter",
	guild_Airship_Beacon: "ta_Guild_Airship_Beacon",
	marketplace_D12: "ta_Marketplace_D12",
	teleport_Spell: "ta_Teleport_Spell",
	royal_Guard_Mask: "ta_Royal_Guard_Mask",
	belt_Braided_Beards: "ta_Belt_Braided_Beards",
	word_Of_Recall: "ta_Word_Of_Recall",
	greater_Teleport: "ta_Greater_Teleport",
	dragonmark_Passage: "ta_Dragonmark_Passage",
	key_Eveningstar: "ta_Key_Eveningstar",
	hall_Of_Heroes_Passport: "ta_Hall_Of_Heroes_Passport",
	bottle_Of_Mist: "ta_Bottle_Of_Mist",
	sharn_Boarding_Pass: "ta_Sharn_Boarding_Pass",
	feywild_Tuning_Fork: "ta_Feywild_Tuning_Fork",
	saltmarsh_Teleport: "ta_Saltmarsh_Teleport",
	isle_Of_Dread_Teleport: "ta_Isle_Of_Dread_Teleport",
	morgrave_Teleport: "ta_Morgrave_Teleport",
	myth_Drannor_Teleport: "ta_Myth_Drannor_Teleport",
	lamordia_Teleport: "ta_Lamordia_Teleport",
	darklake_Teleport: "ta_Darklake_Teleport"
};

function get_Raw_Travel_Access_Config()
{
	const defaults = (typeof DDO_TRAVEL_ACCESS_DEFAULTS !== "undefined") ? DDO_TRAVEL_ACCESS_DEFAULTS : {};
	const cfg = Object.assign({}, defaults);
	for(const key of Object.keys(TRAVEL_ACCESS_CHECKBOX_MAP))
	{
		const el = document.getElementById(TRAVEL_ACCESS_CHECKBOX_MAP[key]);
		if(el)
		{
			cfg[key] = Boolean(el.checked);
		}
	}
	return cfg;
}

function get_Active_Travel_Access_Config()
{
	const raw = get_Raw_Travel_Access_Config();
	const eff_Lvl = (typeof get_Effective_Level === "function") ? get_Effective_Level() : 36;
	const char_Classes = (typeof current_Character_Classes !== "undefined" && Array.isArray(current_Character_Classes)) ? current_Character_Classes : [];
	if(typeof resolve_Effective_Travel_Access_Config === "function")
	{
		return resolve_Effective_Travel_Access_Config(raw, eff_Lvl, char_Classes);
	}
	return raw;
}

function sync_Travel_Access_Status_Hint()
{
	const el = document.getElementById("travel_Access_Status_Hint");
	const eff = get_Active_Travel_Access_Config();
	const raw = get_Raw_Travel_Access_Config();
	const m = eff && eff._meta ? eff._meta : null;
	const has_Exp_Lvl = (typeof has_Explicit_Level_Or_Character === "function") ? has_Explicit_Level_Or_Character() : true;
	const lvl_Label = m
		? (has_Exp_Lvl
			? ("Effective L" + m.effective_Level + (m.class_Cap && m.class_Cap.class_Summary ? (" (" + m.class_Cap.class_Summary + ")") : ""))
			: ("Effective L" + m.effective_Level + " (Max default · quests @ base+2)"))
		: "";
	if(el)
	{
		if(!m) { el.textContent = ""; }
		else
		{
			const parts = [lvl_Label];
			if(m.auto_By_Class && m.auto_By_Class.length > 0)
			{
				parts.push("Class-cast: " + m.auto_By_Class.join(", ") + " ✓");
			}
			if(m.locked_By_Level && m.locked_By_Level.length > 0)
			{
				parts.push("Awaiting ML: " + m.locked_By_Level.join(", "));
			}
			else
			{
				parts.push("All checked teleports active");
			}
			el.textContent = parts.join(" · ");
		}
	}
	const pill = document.getElementById("ta_Modal_Level_Pill");
	if(pill && m)
	{
		pill.textContent = "L" + m.effective_Level + (m.locked_By_Level && m.locked_By_Level.length > 0 ? (" · " + m.locked_By_Level.length + " awaiting ML") : " · All checked ready");
	}
	const compact = document.getElementById("travel_Access_Compact_Summary");
	if(compact)
	{
		const exp_Keys = ["sharn_Boarding_Pass", "morgrave_Teleport", "bottle_Of_Mist", "lamordia_Teleport", "myth_Drannor_Teleport", "darklake_Teleport", "feywild_Tuning_Fork", "isle_Of_Dread_Teleport", "saltmarsh_Teleport"];
		const exp_On = exp_Keys.filter(k => Boolean(raw[k])).length;
		const spell_Bits = [];
		if(eff.teleport_Spell || eff.royal_Guard_Mask || eff.belt_Braided_Beards || eff.dragonmark_Passage) { spell_Bits.push("Teleport"); }
		if(eff.greater_Teleport) { spell_Bits.push("Greater TP"); }
		if(eff.word_Of_Recall) { spell_Bits.push("Recall"); }
		const key_Bits = [];
		if(eff.marketplace_D12) { key_Bits.push("D12"); }
		if(eff.key_Eveningstar) { key_Bits.push("Est. Key"); }
		if(eff.hall_Of_Heroes_Passport) { key_Bits.push("HoH Pass"); }
		const ship_Txt = raw.guild_Airship
			? ("Airship" + (raw.guild_Airship_Farshifter ? " + Farshifter" : (raw.guild_Airship_Navigator ? " + Nav" : "")) + (raw.guild_Airship_Teleporter ? " + TP" : "") + (raw.guild_Airship_Beacon ? " + Beacon" : ""))
			: "Airship Off";
		compact.innerHTML = "<span class = \"ta_Sum_Pill" + (raw.guild_Airship ? " is_On" : " is_Off") + "\">⛵ " + ship_Txt + "</span>"
			+ "<span class = \"ta_Sum_Pill" + (spell_Bits.length > 0 ? " is_On" : " is_Off") + "\">🔮 " + (spell_Bits.length > 0 ? spell_Bits.join(" · ") : "No Spell TP") + "</span>"
			+ "<span class = \"ta_Sum_Pill" + (key_Bits.length > 0 ? " is_On" : " is_Off") + "\">🗝 " + (key_Bits.length > 0 ? key_Bits.join(" · ") : "No Keys/Pass") + "</span>"
			+ "<span class = \"ta_Sum_Pill" + (exp_On > 0 ? " is_On" : " is_Off") + "\">✨ " + exp_On + "/" + exp_Keys.length + " Expansion Items</span>";
	}
}

function get_Travel_Access_State_For_Save()
{
	return get_Raw_Travel_Access_Config();
}

function restore_Travel_Access_State_From_Save(saved_Cfg)
{
	if(!saved_Cfg || typeof saved_Cfg !== "object") { return; }
	for(const key of Object.keys(TRAVEL_ACCESS_CHECKBOX_MAP))
	{
		if(saved_Cfg[key] !== undefined)
		{
			const el = document.getElementById(TRAVEL_ACCESS_CHECKBOX_MAP[key]);
			if(el)
			{
				el.checked = Boolean(saved_Cfg[key]);
			}
		}
	}
	sync_Travel_Access_Status_Hint();
}

function on_Travel_Access_Settings_Changed()
{
	sync_Travel_Access_Status_Hint();
	if(typeof filter_Table_Rows === "function")
	{
		filter_Table_Rows();
	}
	const pl_Modal = document.getElementById("planners_Modal");
	if(pl_Modal && pl_Modal.style.display !== "none")
	{
		render_Hub_Proximity_Tab();
		const tm_P = document.getElementById("pl_Panel_travel_map");
		if(tm_P && tm_P.style.display !== "none" && typeof render_Travel_Map_Tab === "function") { render_Travel_Map_Tab(); }
	}
	if(typeof is_Hub_Map_Visible === "function" && is_Hub_Map_Visible() && typeof render_Hub_Map_Tab === "function")
	{
		render_Hub_Map_Tab();
	}
	mark_State_Dirty();
}

function set_All_Expansion_Teleports(enabled)
{
	const cbs = document.querySelectorAll(".ta_Exp_Cb");
	for(let i = 0; i < cbs.length; i++)
	{
		cbs[i].checked = Boolean(enabled);
	}
	on_Travel_Access_Settings_Changed();
}

function open_Travel_Access_Settings()
{
	if(typeof close_Hub_Map_Context_Menu === "function") { close_Hub_Map_Context_Menu(); }
	const modal = document.getElementById("hm_Travel_Access_Modal");
	if(modal)
	{
		sync_Travel_Access_Status_Hint();
		modal.style.display = "flex";
		return;
	}
	close_Planners_Modal();
	const sub = document.getElementById("travel_Access_Subgroup");
	if(sub)
	{
		sub.scrollIntoView({ behavior: "smooth", block: "center" });
	}
}

function close_Travel_Access_Modal()
{
	const modal = document.getElementById("hm_Travel_Access_Modal");
	if(modal) { modal.style.display = "none"; }
}

function format_Short_Travel_Via_Label(via_Label)
{
	const v = String(via_Label || "").trim();
	if(!v || v === "walk/gate") { return "Walk/Gate"; }
	if(v === "Stormreach Teleporter") { return "Teleporter"; }
	if(v === "Guild Airship") { return "Airship"; }
	if(v === "Hall of Heroes Passport") { return "HoH Pass"; }
	if(v === "Key to Eveningstar") { return "Est. Key"; }
	if(v === "Marketplace D12") { return "Mkt D12"; }
	if(v === "Sharn Boarding Pass") { return "Sharn Pass"; }
	if(v === "Feywild Tuning Fork") { return "Feywild"; }
	if(v === "Bottle of Mist") { return "Barovia"; }
	if(v.endsWith(" Teleport")) { return v.slice(0, -9); }
	return v;
}

function rebuild_Hub_Proximity_Cache()
{
	hub_Proximity_Cache = new Map();
	if(typeof get_Location_Hub_Info !== "function" || !Array.isArray(table_Body_Array)) { return hub_Proximity_Cache; }

	const min_WT = Math.max(0, Number(proximity_Min_WT_Cutoff || 0));
	const cur = get_Effective_Current_Hub_Info();
	const is_Anchored = Boolean(cur.hub);
	const cluster_Mult_Weight = typeof get_Cluster_Density_Weight_Multiplier === "function" ? get_Cluster_Density_Weight_Multiplier() : 0.5;
	const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : { min_Per_Load: 0.35, walk_Extra_Min: 0.15 };
	const amortize_Mode = typeof get_Proximity_Amortize_Mode === "function" ? get_Proximity_Amortize_Mode() : "soft";

	// Run Dijkstra loading-zone pathfinding from current location when anchored
	let travel_Paths = null;
	if(is_Anchored && typeof compute_Shortest_Travel_Paths_From === "function" && typeof get_Travel_Nodes_For_Location === "function")
	{
		let start_Nodes = get_Travel_Nodes_For_Location(cur.raw_Loc);
		if(start_Nodes.length === 0 && cur.hub)
		{
			start_Nodes = get_Travel_Nodes_For_Location(cur.hub);
		}
		if(start_Nodes.length > 0)
		{
			const live_Entry = (cur.source === "auto_live" && typeof get_Current_Live_Entry_Portal === "function") ? get_Current_Live_Entry_Portal() : "";
			travel_Paths = compute_Shortest_Travel_Paths_From(start_Nodes, get_Active_Travel_Access_Config(), time_Rules, travel_Map_State, travel_Map_State.mobility, live_Entry);
		}
	}

	const get_Best_Path_For_Nodes = (nodes_List) =>
	{
		if(!travel_Paths || !Array.isArray(nodes_List) || nodes_List.length === 0) { return null; }
		let best = null;
		for(let k = 0; k < nodes_List.length; k++)
		{
			const p = travel_Paths.get(nodes_List[k]);
			if(p && (!best || p.minutes < best.minutes - 1e-6 || (Math.abs(p.minutes - best.minutes) <= 1e-6 && p.loads < best.loads)))
			{
				best = p;
			}
		}
		return best;
	};

	// Pass 1: Use non-proximity base Weight / Time to evaluate qualifying hub clusters (zero circular feedback)
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		const tr = table_Row_Elements[i];
		if(tr && tr.classList.contains("is_Filtered")) { continue; }
		const base_W = (row._base_Weight_No_Proximity !== undefined)
			? Number(row._base_Weight_No_Proximity)
			: (typeof compute_Base_Weight_Without_Proximity === "function" ? compute_Base_Weight_Without_Proximity(row) : Number(row.total_Weight || 0));
		const base_T_Raw = Number(row.base_Time[active_Timing_Profile_Name] || 0);
		const travel_T_Raw = Number(row.travel_Time[active_Timing_Profile_Name] || 0);
		const row_Time_No_Prox = (row._base_Time_No_Proximity !== undefined)
			? Number(row._base_Time_No_Proximity)
			: Math.max(0.001, base_T_Raw + travel_T_Raw);
		const base_WT = base_W / Math.max(0.001, row_Time_No_Prox);
		if(base_WT < min_WT) { continue; }

		const info = row._cached_Hub_Info || (row._cached_Hub_Info = get_Location_Hub_Info(row.location));
		let h = hub_Proximity_Cache.get(info.hub);
		if(!h)
		{
			const seed_Nodes = typeof get_Travel_Nodes_For_Location === "function" ? get_Travel_Nodes_For_Location(info.hub) : [];
			h = {
				hub: info.hub,
				realm: info.realm,
				overhead: info.overhead,
				nodes: new Set(seed_Nodes),
				count: 0,
				total_XP: 0,
				total_Favor: 0,
				total_Weight: 0,
				sum_Quest_Time: 0,
				qualifying_Minutes: 0,
				amortized_Time: info.overhead,
				cluster_WT: 0,
				density_Points: 0,
				density_Factor: 1,
				optimal_Loads: null,
				optimal_Minutes: 0,
				optimal_Via: "",
				optimal_Route_Text: "",
				proximity_Mult: 1,
				proximity_Points: 0,
				proximity_Label: "Density Only",
				density_Score: 0
			};
			hub_Proximity_Cache.set(info.hub, h);
		}
		const r_Nodes = row._cached_Travel_Nodes || (row._cached_Travel_Nodes = (typeof get_Travel_Nodes_For_Location === "function" ? get_Travel_Nodes_For_Location(row.location) : []));
		for(let n = 0; n < r_Nodes.length; n++) { h.nodes.add(r_Nodes[n]); }
		h.count++;
		h.total_XP += Number(row.total_Experience || 0);
		h.total_Favor += Number(row.available_Favor || 0);
		h.total_Weight += base_W;
		// Intra-hub hops cap travel overhead per subsequent quest once you arrive in the hub
		h.sum_Quest_Time += Math.max(0.05, base_T_Raw + Math.min(travel_T_Raw, 0.75));
	}

	// Pass 2: Score each hub using optimal transit minutes + cluster density
	for(const h of hub_Proximity_Cache.values())
	{
		let prox_Mult = 1.0;
		let prox_Pts = 0.0;
		let prox_Lbl = "Density Only";
		let entry_Cost = h.overhead;
		let best_Loads = null;
		let best_Min = 0;
		let best_Via = "";
		let best_Route = "";

		if(is_Anchored)
		{
			if(h.hub === cur.hub)
			{
				best_Loads = 0;
				best_Min = 0;
				best_Via = "Here";
				best_Route = "0 loads (Already here)";
			}
			else
			{
				const p = get_Best_Path_For_Nodes(Array.from(h.nodes));
				if(p)
				{
					best_Loads = p.loads;
					best_Min = p.minutes;
					best_Via = p.via_Label;
					best_Route = p.route_Text;
				}
				else if(cur.realm && h.realm === cur.realm && cur.realm !== "Other")
				{
					best_Loads = 2;
					best_Min = Number(((2 * time_Rules.min_Per_Load) + (2 * time_Rules.walk_Extra_Min)).toFixed(2));
					best_Via = cur.realm;
					best_Route = "~2 loads (" + cur.realm + ")";
				}
			}
			if(best_Loads !== null)
			{
				prox_Pts = typeof convert_Loading_Zones_To_Proximity_Score === "function"
					? convert_Loading_Zones_To_Proximity_Score(best_Loads, h.hub === cur.hub)
					: 0.0;
				const min_Tag = best_Min > 0 ? (" · ~" + Number(best_Min.toFixed(2)) + "m") : " · 0m";
				entry_Cost = best_Min;
				if(best_Loads === 0)
				{
					prox_Mult = 1.30;
					prox_Lbl = "0L · Here (0m)";
				}
				else if(best_Loads === 1)
				{
					prox_Mult = 1.18;
					prox_Lbl = "1L" + min_Tag + " (" + format_Short_Travel_Via_Label(best_Via) + ")";
				}
				else if(best_Loads === 2)
				{
					prox_Mult = 1.08;
					prox_Lbl = "2L" + min_Tag + " (" + format_Short_Travel_Via_Label(best_Via) + ")";
				}
				else if(best_Loads === 3)
				{
					prox_Mult = 1.02;
					prox_Lbl = "3L" + min_Tag + " (" + format_Short_Travel_Via_Label(best_Via) + ")";
				}
				else
				{
					prox_Mult = 1.0;
					prox_Lbl = best_Loads + "L" + min_Tag + " (" + format_Short_Travel_Via_Label(best_Via) + ")";
				}
			}
			else
			{
				prox_Lbl = "Far / Unmapped";
			}
		}

		h.optimal_Loads = best_Loads;
		h.optimal_Minutes = best_Min;
		h.optimal_Via = best_Via;
		h.optimal_Route_Text = best_Route;
		h.qualifying_Minutes = Number(h.sum_Quest_Time.toFixed(1));
		h.amortized_Time = Math.max(0.1, entry_Cost + h.sum_Quest_Time);
		h.cluster_WT = h.total_Weight / h.amortized_Time;
		// Non-saturating smooth weight based on total qualifying high-W/T quest minutes in this hub:
		// 15m -> 1.00, 30m -> 1.58, 60m -> 2.32, 120m -> 3.17, 240m -> 4.09 (never artificially caps at 5.0)
		h.density_Points = Number(Math.log2(1 + (h.qualifying_Minutes / 15)).toFixed(2));
		h.density_Factor = 1 + 0.14 * h.density_Points;
		h.proximity_Mult = prox_Mult;
		h.proximity_Points = prox_Pts;
		h.proximity_Label = prox_Lbl;
		h.density_Score = h.cluster_WT * h.density_Factor * h.proximity_Mult;
	}

	// Pass 3: Score every row for Cluster Density (weight) and Proximity (minutes added to Travel Time -> Total Time)
	const cluster_Col = column_Name_To_Array_Index.cluster_Density;
	const tw_Col = column_Name_To_Array_Index.total_Weight;
	const prox_Col = column_Name_To_Array_Index.proximity_Time;
	const travel_Col = column_Name_To_Array_Index.travel_Time;
	const tt_Col = column_Name_To_Array_Index.total_Time;
	const wt_Col = column_Name_To_Array_Index.total_Weight_Over_Time;
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		const info = row._cached_Hub_Info || (row._cached_Hub_Info = get_Location_Hub_Info(row.location));
		const h = hub_Proximity_Cache.get(info.hub);
		const qual_Min = h ? Number(h.qualifying_Minutes || 0) : 0.0;
		const density_Pts = h ? h.density_Points : 0.0;

		let loc_Score = 0.0;
		let best_Loads = null;
		let best_Walks = 0;
		let raw_Prox_Min = 0.0;
		let prox_Min = 0.0;
		let used_Custom_Map = false;
		let best_Route = "";
		if(is_Anchored)
		{
			const same_Exact_Zone = Boolean(cur.raw_Loc && row.location && row.location.toLowerCase() === cur.raw_Loc.toLowerCase());
			const row_Nodes = row._cached_Travel_Nodes || (row._cached_Travel_Nodes = (typeof get_Travel_Nodes_For_Location === "function" ? get_Travel_Nodes_For_Location(row.location) : []));
			const p = get_Best_Path_For_Nodes(row_Nodes);
			if(same_Exact_Zone)
			{
				best_Loads = 0;
				best_Walks = 0;
				raw_Prox_Min = 0.0;
				best_Route = "0 loads (Already in this zone)";
			}
			else if(p)
			{
				best_Loads = p.loads;
				best_Walks = p.walk_Hops || 0;
				raw_Prox_Min = Number(p.minutes || 0);
				used_Custom_Map = Boolean(p.used_Custom);
				best_Route = p.route_Text;
			}
			else if(info.hub === cur.hub)
			{
				best_Loads = 0;
				best_Walks = 0;
				raw_Prox_Min = 0.0;
				best_Route = "0 loads (Same hub: " + cur.hub + ")";
			}
			else if(h && h.optimal_Loads !== null)
			{
				best_Loads = h.optimal_Loads;
				best_Walks = 0;
				raw_Prox_Min = Number(h.optimal_Minutes || 0);
				best_Route = h.optimal_Route_Text;
			}
			else if(cur.realm && info.realm === cur.realm && cur.realm !== "Other")
			{
				best_Loads = 2;
				best_Walks = 2;
				raw_Prox_Min = Number(((2 * time_Rules.min_Per_Load) + (2 * time_Rules.walk_Extra_Min)).toFixed(2));
				best_Route = "~2 loads (Same realm: " + cur.realm + ")";
			}
			if(best_Loads !== null && typeof convert_Loading_Zones_To_Proximity_Score === "function")
			{
				loc_Score = convert_Loading_Zones_To_Proximity_Score(best_Loads, same_Exact_Zone);
			}
		}

		const hub_Count = h ? h.count : 1;
		const amort_Res = (is_Anchored && raw_Prox_Min > 0 && typeof compute_Amortized_Proximity_Minutes === "function")
			? compute_Amortized_Proximity_Minutes(raw_Prox_Min, hub_Count, amortize_Mode)
			: { minutes: Number(raw_Prox_Min.toFixed(2)), divisor: 1, label: "" };
		prox_Min = amort_Res.minutes;

		const prev_Qual_Min = Number(row.cluster_Density || 0);
		const prev_Cluster = Number(row._hub_Cluster_Score || 0);
		const prev_Prox_Min = Number(row._proximity_Minutes || 0);
		const prev_Loads = row._optimal_Loads;
		const prev_Anchored = row._prox_Was_Anchored;

		row.cluster_Density = qual_Min;
		row._hub_Cluster_Score = density_Pts;
		row._loc_Proximity_Score = loc_Score;
		row._raw_Proximity_Minutes = raw_Prox_Min;
		row._proximity_Minutes = prox_Min;
		row.proximity_Time = prox_Min;
		row._optimal_Loads = best_Loads;
		row._optimal_Walks = best_Walks;
		row._optimal_Route_Text = best_Route;
		row._prox_Was_Anchored = is_Anchored;

		const row_Base_T = Number((row.base_Time && row.base_Time[active_Timing_Profile_Name]) || (row.base_Time && row.base_Time.Default) || 10);
		const dur_Scale = Math.max(0.15, Math.min(2.5, (row_Base_T > 0 ? row_Base_T : 10) / 10));
		const cluster_Wt_Added = density_Pts * cluster_Mult_Weight * dur_Scale;
		row._cluster_Density_Detail = "Hub: " + info.hub + " (" + info.realm + ")\n"
			+ (h
				? ("Qualifying Cluster: " + h.count + " visible quests ≥ " + min_WT + " base W/T · " + format_Cluster_Density_Minutes(qual_Min) + " total quest time · Cluster W/T " + h.cluster_WT.toFixed(2) + "\n")
				: ("Qualifying Cluster: 0 visible quests ≥ " + min_WT + " base W/T (0m)\n"))
			+ "Duration-Neutral Cluster Bonus: log₂(1 + " + qual_Min.toFixed(1) + "m / 15) = " + density_Pts.toFixed(2)
			+ " × " + cluster_Mult_Weight + " × (" + row_Base_T.toFixed(1) + "m / 10m) = +" + cluster_Wt_Added.toFixed(2) + " wt (uniform ΔW/T across short & long quests)";

		if(is_Anchored && best_Loads !== null)
		{
			const raw_Formula = best_Loads === 0
				? "0 loads = +0m"
				: (used_Custom_Map
					? ("Dynamic Travel Map: ~" + Number(raw_Prox_Min.toFixed(2)) + "m")
					: (best_Loads + "L × " + time_Rules.min_Per_Load + "m"
						+ (best_Walks > 0 && time_Rules.walk_Extra_Min > 0 ? (" + " + best_Walks + " walk × " + time_Rules.walk_Extra_Min + "m") : "")
						+ " = ~" + Number(raw_Prox_Min.toFixed(2)) + "m"));
			const amort_Line = (amort_Res.divisor > 1)
				? ("\nHybrid Cluster Amortization: ~" + Number(raw_Prox_Min.toFixed(2)) + "m " + amort_Res.label + " = +~" + Number(prox_Min.toFixed(2)) + "m added to Travel Time")
				: (best_Loads > 0 ? (" → +~" + Number(prox_Min.toFixed(2)) + "m added to Travel Time") : "");
			row._proximity_Time_Detail = "Optimal Path: " + best_Route + (row_Has_Dual_Entrance_Tag(row) ? " (closer of 2 entrances)" : "")
				+ "\nProximity Score: " + loc_Score.toFixed(1) + " / 5.0"
				+ "\nTransit Time: " + raw_Formula + amort_Line;
		}
		else
		{
			row._proximity_Time_Detail = "Proximity: Off (logged out / tracker off / Current Hub = None)\n+0 min added to Travel Time (Cluster Density still active)";
		}

		const cluster_Changed = Math.abs(density_Pts - prev_Cluster) > 0.001 || Math.abs(qual_Min - prev_Qual_Min) > 0.05;
		const prox_Changed = Math.abs(prox_Min - prev_Prox_Min) > 0.001 || best_Loads !== prev_Loads || is_Anchored !== prev_Anchored;
		const first_Render = !row._prox_DOM_Rendered;
		if(cluster_Changed)
		{
			set_Total_Weight(i);
		}
		if(prox_Changed || row._base_Time_No_Proximity === undefined)
		{
			set_Total_Time(i);
		}
		if(cluster_Changed || prox_Changed)
		{
			set_Total_Weight_Over_Time(i);
		}
		if(table_Body_Loaded === true && table_Row_Elements[i] && (first_Render || cluster_Changed || prox_Changed))
		{
			const tr = table_Row_Elements[i];
			// Skip expensive DOM writes on currently hidden rows; mark unrendered so they hydrate instantly when un-filtered!
			if(tr.classList.contains("is_Filtered"))
			{
				row._prox_DOM_Rendered = false;
				continue;
			}
			row._prox_DOM_Rendered = true;
			if((first_Render || cluster_Changed) && cluster_Col !== undefined && tr.children[cluster_Col])
			{
				const c_Td = tr.children[cluster_Col];
				c_Td.textContent = format_Cluster_Density_Minutes(qual_Min);
				c_Td.title = row._cluster_Density_Detail;
			}
			if(cluster_Changed && tw_Col !== undefined && tr.children[tw_Col])
			{
				tr.children[tw_Col].textContent = row.total_Weight;
			}
			if((first_Render || prox_Changed) && prox_Col !== undefined && tr.children[prox_Col])
			{
				const p_Td = tr.children[prox_Col];
				if(is_Anchored && best_Loads !== null)
				{
					const min_Disp = prox_Min > 0.001 ? ("~" + Number(prox_Min.toFixed(2)) + "m") : "0m";
					const load_Cls = best_Loads === 0 ? "is_L0" : (best_Loads === 1 ? "is_L1" : (best_Loads === 2 ? "is_L2" : ""));
					p_Td.innerHTML = "<span class = \"prox_Cell_Val\">" + min_Disp + "</span> <span class = \"prox_Loads_Tag " + load_Cls + "\">" + best_Loads + "L</span>";
				}
				else
				{
					p_Td.innerHTML = "<span class = \"prox_Cell_Val\">—</span>";
				}
				p_Td.title = row._proximity_Time_Detail;
			}
			if(prox_Changed && travel_Col !== undefined && tr.children[travel_Col] && typeof update_Travel_Time_To_Active_Timing_Profile === "function")
			{
				update_Travel_Time_To_Active_Timing_Profile(i);
			}
			if(prox_Changed && tt_Col !== undefined && tr.children[tt_Col])
			{
				const tt_Td = tr.children[tt_Col];
				tt_Td.textContent = row.total_Time;
				tt_Td.dataset.lazyTip = "total_Time";
				if(tt_Td.title) { tt_Td.title = ""; }
			}
			if((cluster_Changed || prox_Changed) && wt_Col !== undefined && tr.children[wt_Col])
			{
				const wt_Td = tr.children[wt_Col];
				wt_Td.textContent = row.total_Weight_Over_Time;
				wt_Td.dataset.lazyTip = "wt";
				if(wt_Td.title) { wt_Td.title = ""; }
			}
		}
	}
	return hub_Proximity_Cache;
}

function format_Cluster_Density_Minutes(mins)
{
	const m = Math.max(0, Number(mins || 0));
	if(m <= 0.05) { return "0m"; }
	if(m < 60) { return Math.round(m) + "m"; }
	const hrs = m / 60;
	return (hrs >= 10 ? hrs.toFixed(0) : hrs.toFixed(1)) + "h";
}

function row_Has_Dual_Entrance_Tag(row)
{
	return Boolean(row && Array.isArray(row.quest_Tags) && row.quest_Tags.includes("Dual Entrance"));
}

function get_Row_Hub_Proximity_Tooltip_Line(row)
{
	if(!row || typeof get_Location_Hub_Info !== "function") { return ""; }
	const info = row._cached_Hub_Info || (row._cached_Hub_Info = get_Location_Hub_Info(row.location));
	const h = hub_Proximity_Cache.get(info.hub);
	const loc_Pts = Number(row._loc_Proximity_Score || 0);
	const prox_Min = Number(row._proximity_Minutes || 0);
	const qual_Min = Number(row.cluster_Density || 0);
	const cluster_Pts = Number(row._hub_Cluster_Score || 0);
	const cw = typeof get_Cluster_Density_Weight_Multiplier === "function" ? get_Cluster_Density_Weight_Multiplier() : 0.5;
	const loc_Part = (row._optimal_Loads !== null && row._optimal_Loads !== undefined)
		? ("Proximity: " + row._optimal_Loads + "L (+~" + Number(prox_Min.toFixed(2)) + "m, Score " + loc_Pts.toFixed(1) + "/5)")
		: "Proximity: Off (+0m)";
	const cluster_Part = (h && h.count > 0)
		? ("Cluster (" + h.hub + ", " + h.count + " quests · " + format_Cluster_Density_Minutes(qual_Min) + "): +" + (cluster_Pts * cw).toFixed(2) + " wt")
		: ("Cluster (" + info.hub + ", 0m): +0.00 wt");
	return loc_Part + " · " + cluster_Part;
}

function on_Proximity_Settings_Changed()
{
	const sel = document.getElementById("pl_Prox_Current_Hub_Select");
	const min_Inp = document.getElementById("pl_Prox_Min_WT_Input");
	if(sel) { proximity_Current_Hub = sel.value || "auto"; }
	if(min_Inp) { proximity_Min_WT_Cutoff = Math.max(0, Number(min_Inp.value || 0)); }
	filter_Table_Rows();
	render_Hub_Proximity_Tab();
	mark_State_Dirty();
}

function on_VM_Proximity_Hub_Changed(val)
{
	proximity_Current_Hub = val || "auto";
	const sel = document.getElementById("pl_Prox_Current_Hub_Select");
	if(sel) { sel.value = proximity_Current_Hub; }
	filter_Table_Rows();
	const pl_Modal = document.getElementById("planners_Modal");
	if(pl_Modal && pl_Modal.style.display !== "none") { render_Hub_Proximity_Tab(); }
	mark_State_Dirty();
}

function set_Current_Proximity_Hub(hub_Name)
{
	proximity_Current_Hub = hub_Name || "auto";
	const sel = document.getElementById("pl_Prox_Current_Hub_Select");
	if(sel) { sel.value = proximity_Current_Hub; }
	filter_Table_Rows();
	render_Hub_Proximity_Tab();
	show_Toast_Message("Current Hub set to " + (hub_Name === "auto" ? "Auto" : hub_Name));
}

function is_Row_Filtered_By_Hub_Filter(row)
{
	if(!active_Hub_Filter || typeof get_Location_Hub_Info !== "function") { return false; }
	return get_Location_Hub_Info(row.location).hub !== active_Hub_Filter;
}

function get_Active_Hub_Filter_Pill_HTML()
{
	if(!active_Hub_Filter) { return ""; }
	return "<span class = \"fs_Pill fs_Pill_Chain\">Hub: <strong>" + escape_HTML_Attribute(active_Hub_Filter) + "</strong> <button type = \"button\" class = \"fs_Pill_Clear_Btn\" onclick = \"clear_Hub_Filter()\" title = \"Clear Hub filter\">✕</button></span>";
}

function filter_Table_To_Hub(hub_Name)
{
	active_Hub_Filter = String(hub_Name || "");
	filter_Table_Rows();
	sort_Table_Descending_By_Column("total_Weight_Over_Time");
	close_Planners_Modal();
	show_Toast_Message("Filtered to hub: " + active_Hub_Filter + " (sorted by Weight / Time)");
}

function clear_Hub_Filter()
{
	if(!active_Hub_Filter) { return; }
	active_Hub_Filter = "";
	filter_Table_Rows();
}

function sort_Table_By_Proximity_Score()
{
	if(!hub_Proximity_Cache || hub_Proximity_Cache.size === 0)
	{
		rebuild_Hub_Proximity_Cache();
	}
	const cur = get_Effective_Current_Hub_Info();
	if(cur.hub)
	{
		const col_Idx = column_Name_To_Array_Index.proximity_Time;
		if(col_Idx !== undefined && typeof sort_Table === "function")
		{
			column_Properties[col_Idx].ascending = 1;
			if(current_Sort_Selection === col_Idx) { column_Properties[col_Idx].ascending = -1; }
			sort_Table(col_Idx);
		}
		close_Planners_Modal();
		show_Toast_Message("Sorted by Closest Proximity (anchored to " + cur.hub + ")");
	}
	else
	{
		sort_Table_Descending_By_Column("cluster_Density");
		close_Planners_Modal();
		show_Toast_Message("Sorted by Cluster Density (pure area density)");
	}
}

function render_Hub_Proximity_Tab()
{
	const tbody = document.getElementById("pl_Prox_Body");
	const sum_El = document.getElementById("pl_Prox_Summary");
	const sel = document.getElementById("pl_Prox_Current_Hub_Select");
	const min_Inp = document.getElementById("pl_Prox_Min_WT_Input");
	if(!tbody) { return; }
	if(sel && sel.options.length <= 2) { populate_Proximity_Hub_Dropdown(); }
	if(sel) { sel.value = proximity_Current_Hub; }
	if(min_Inp) { min_Inp.value = String(proximity_Min_WT_Cutoff); }

	if(!hub_Proximity_Cache || hub_Proximity_Cache.size === 0)
	{
		rebuild_Hub_Proximity_Cache();
	}
	const cur = get_Effective_Current_Hub_Info();
	const list = Array.from(hub_Proximity_Cache.values()).sort((a, b) => b.density_Score - a.density_Score);
	const access_Cfg = get_Active_Travel_Access_Config();
	const enabled_Transports = Object.keys(access_Cfg).filter(k => access_Cfg[k] === true).length;

	if(sum_El)
	{
		const anchor_Txt = cur.hub
			? (cur.hub + " (" + (cur.source === "auto_live" ? "Live DDO Audit" : "Selected") + ")")
			: (cur.source === "auto_offline"
				? "Auto (character offline — pure density)"
				: (proximity_Current_Hub === "auto" ? "Auto (tracker off / no live location — pure density)" : "None (pure area density)"));
		sum_El.innerHTML = "<span>Current Hub Anchor: <strong>" + escape_HTML_Attribute(anchor_Txt) + "</strong></span>"
			+ "<span>Qualifying Hubs: <strong>" + list.length + "</strong> (visible quests with base W/T &ge; " + proximity_Min_WT_Cutoff + ")</span>"
			+ "<span>Travel Options Enabled: <strong>" + enabled_Transports + "</strong> / " + Object.keys(TRAVEL_ACCESS_CHECKBOX_MAP).length + "</span>";
	}

	if(list.length === 0)
	{
		tbody.innerHTML = "<tr><td colspan = \"8\" style = \"text-align:center;padding:12px;\">No visible quests meet base W/T &ge; " + proximity_Min_WT_Cutoff + ". Try lowering the Min W/T Cutoff or widening your table filters.</td></tr>";
		return;
	}

	tbody.innerHTML = list.map(h =>
	{
		const safe_Hub = escape_HTML_Attribute(h.hub).replace(/'/g, "\\'");
		const pill_Class = (h.optimal_Loads === 0)
			? "pl_Pill is_Ready"
			: ((h.optimal_Loads === 1 || h.optimal_Loads === 2)
				? "pl_Pill is_Vip"
				: "pl_Pill is_Progress");
		const route_Title = h.optimal_Route_Text
			? (" title = \"" + escape_HTML_Attribute(h.optimal_Route_Text) + "\"")
			: " title = \"Pure Cluster Density mode (set Current Hub or enable DDO Audit tracking for loading-zone pathing)\"";
		const prox_Pill = "<span class = \"" + pill_Class + "\"" + route_Title + ">" + escape_HTML_Attribute(h.proximity_Label) + "</span>";
		return "<tr>"
			+ "<td><strong>" + escape_HTML_Attribute(h.hub) + "</strong> <span class = \"pl_Sub_Hint\">(" + escape_HTML_Attribute(h.realm) + ")</span></td>"
			+ "<td>" + prox_Pill + "</td>"
			+ "<td><strong>" + h.count + "</strong></td>"
			+ "<td>" + Math.round(h.total_XP).toLocaleString() + "</td>"
			+ "<td>" + format_Duration_Hours_Minutes(h.amortized_Time) + "</td>"
			+ "<td>" + h.cluster_WT.toFixed(2) + "</td>"
			+ "<td><strong>" + h.density_Score.toFixed(2) + "</strong></td>"
			+ "<td><button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"filter_Table_To_Hub('" + safe_Hub + "')\">Filter Hub</button> "
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"set_Current_Proximity_Hub('" + safe_Hub + "')\" title = \"Set as your current hub for loading-zone proximity bonuses\">Set Here</button></td>"
			+ "</tr>";
	}).join("");
}

/* ---------- 7. Smart "Suggest Optimal Next Route From Here" Optimizer ---------- */
let last_Generated_Optimal_Route = null;

function open_Optimal_Next_Route_Planner()
{
	open_Planners_Modal("proximity");
	generate_And_Render_Optimal_Route();
}

function get_Optimal_Route_Remaining_Saga_Counts()
{
	const saga_Rem = new Map();
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		if(!r.saga_Contribution || r.saga_Contribution === "-") { continue; }
		const is_Done = r.completed === true || (typeof get_Completed_Difficulties_For_Row === "function" && get_Completed_Difficulties_For_Row(r).length > 0);
		if(is_Done) { continue; }
		const parts = r.saga_Contribution.split(", ");
		for(let p = 0; p < parts.length; p++)
		{
			const sk = parts[p].trim();
			if(sk && sk !== "-") { saga_Rem.set(sk, (saga_Rem.get(sk) || 0) + 1); }
		}
	}
	return saga_Rem;
}

function compute_Optimal_Session_Route(opts)
{
	const budget_Str = String((opts && opts.budget) || "60m");
	const skip_Done = opts ? Boolean(opts.skip_Done) : true;
	const skip_Raids = opts ? Boolean(opts.skip_Raids) : true;
	const skip_Ransack = opts ? Boolean(opts.skip_Ransack) : true;
	const flag_First = opts ? Boolean(opts.flag_First) : true;
	const opener_Bypass = opts ? Boolean(opts.opener_Bypass) : false;

	let max_Time_Min = Infinity;
	let max_Quests = 25;
	let target_XP = Infinity;
	if(budget_Str.endsWith("m"))
	{
		max_Time_Min = Math.max(5, Number(budget_Str.slice(0, -1)) || 60);
		max_Quests = 40;
	}
	else if(budget_Str.endsWith("q"))
	{
		max_Quests = Math.max(1, Number(budget_Str.slice(0, -1)) || 10);
	}
	else if(budget_Str === "next_lvl")
	{
		const eff_Lvl = Math.max(1, Math.min(35, Math.round(typeof get_Effective_Level === "function" ? get_Effective_Level() : 1)));
		const life_Sel = document.getElementById("goal_Life_Type_Select");
		const life_T = life_Sel ? Number(life_Sel.value || 3) : 3;
		const req_Cur = typeof get_Cumulative_XP_For_Level === "function" ? get_Cumulative_XP_For_Level(eff_Lvl, life_T) : 0;
		const req_Next = typeof get_Cumulative_XP_For_Level === "function" ? get_Cumulative_XP_For_Level(eff_Lvl + 1, life_T) : 200000;
		target_XP = Math.max(1000, req_Next - req_Cur);
		max_Quests = 40;
	}

	// Build candidate pool from currently visible table rows (plus any incomplete forced quests eligible at current level & their prereqs!)
	const pool = [];
	const done_Names_Sim = new Set();
	const forced_Prereq_Keys = new Set();
	const cur_Eff_Lvl_Sess = Math.max(1, Math.round(typeof get_Effective_Level === "function" ? get_Effective_Level() : 1));
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		const is_Done = r.completed === true || (typeof get_Completed_Difficulties_For_Row === "function" && get_Completed_Difficulties_For_Row(r).length > 0);
		if(is_Done) { done_Names_Sim.add(r.adventure_Name); }
		if(!is_Done && r.force_Include_This_Life === true && flag_First && typeof get_Effective_Flagging_Prereqs_For_Quest === "function")
		{
			const tier_Key = (r.adventure_Tier === "Heroic" ? "H::" : "E::");
			const prs = get_Effective_Flagging_Prereqs_For_Quest(r.adventure_Name, opener_Bypass);
			if(Array.isArray(prs))
			{
				for(let k = 0; k < prs.length; k++) { forced_Prereq_Keys.add(tier_Key + prs[k]); }
			}
		}
	}
	const min_WT_Cut = Math.max(0, Number(proximity_Min_WT_Cutoff || 0));
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		const tr = table_Row_Elements[i];
		const is_Done = r.completed === true || (typeof get_Completed_Difficulties_For_Row === "function" && get_Completed_Difficulties_For_Row(r).length > 0);
		const is_Forced = r.force_Include_This_Life === true && !is_Done;
		const is_Forced_Prereq = !is_Done && forced_Prereq_Keys.has((r.adventure_Tier === "Heroic" ? "H::" : "E::") + r.adventure_Name);
		const min_Entry_Lvl = typeof get_Quest_Min_Entry_Level === "function" ? get_Quest_Min_Entry_Level(r) : 1;
		if(is_Forced || is_Forced_Prereq)
		{
			if(cur_Eff_Lvl_Sess < min_Entry_Lvl) { continue; }
		}
		else
		{
			if(tr && tr.classList.contains("is_Filtered")) { continue; }
			if(r.skip_This_Life === true) { continue; }
		}
		if(r.adventure_Type === "Adventure Area" || r.adventure_Type === "Non-Adventure") { continue; }
		if(skip_Done && is_Done) { continue; }
		if(!is_Forced && !is_Forced_Prereq && skip_Raids && typeof get_Raid_Lockout_Info === "function")
		{
			const rl = get_Raid_Lockout_Info(r);
			if(rl && rl.on_Timer) { continue; }
		}
		if(!is_Forced && !is_Forced_Prereq && skip_Ransack && typeof get_Quest_Ransack_Info === "function")
		{
			const rk = get_Quest_Ransack_Info(r);
			if(rk && rk.is_Ransacked) { continue; }
		}
		const base_W = (r._base_Weight_No_Proximity !== undefined)
			? Number(r._base_Weight_No_Proximity)
			: (typeof compute_Base_Weight_Without_Proximity === "function" ? compute_Base_Weight_Without_Proximity(r) : Number(r.total_Weight || 0));
		const base_T = Number((r.base_Time && r.base_Time[active_Timing_Profile_Name]) || 0);
		const door_T = typeof get_Row_Hub_Door_Time === "function" ? get_Row_Hub_Door_Time(r) : Number((r.travel_Time && r.travel_Time[active_Timing_Profile_Name]) || 0);
		const slowdown = Math.max(0, Number((underlevel_Time_Slowdown_Input_Box_Element && underlevel_Time_Slowdown_Input_Box_Element.value) || 0)) / 100;
		const under_L = Math.max(0, Number(r.level) - (typeof get_Effective_Level === "function" ? get_Effective_Level(r) : 1));
		const quest_Active_Min = Math.max(0.1, base_T * (1 + under_L * slowdown));
		const local_Time = Math.max(0.1, quest_Active_Min + door_T);
		const info = typeof get_Location_Hub_Info === "function" ? get_Location_Hub_Info(r.location) : { hub: "Other", realm: "Other", overhead: 1 };
		const nodes = typeof get_Travel_Nodes_For_Location === "function" ? get_Travel_Nodes_For_Location(r.location) : [];
		pool.push({
			row: r,
			row_ID: get_Row_ID(r),
			base_W: base_W,
			quest_Active_Min: Number(quest_Active_Min.toFixed(2)),
			local_Time: Number(local_Time.toFixed(2)),
			local_WT: base_W / local_Time,
			hub: info.hub,
			realm: info.realm,
			nodes: nodes,
			is_Forced: is_Forced,
			is_Forced_Prereq: is_Forced_Prereq,
			min_Entry_Lvl: min_Entry_Lvl
		});
	}
	if(pool.length === 0)
	{
		return { steps: [], total_Time: 0, total_Active_Quest_Min: 0, total_Transit: 0, total_XP: 0, total_Favor: 0, total_Weight: 0, hubs_Visited: 0, start_Label: "None" };
	}

	const access_Cfg = get_Active_Travel_Access_Config();
	const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
	const mob_Cfg = (travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;
	const cur = get_Effective_Current_Hub_Info();
	const saga_Rem = get_Optimal_Route_Remaining_Saga_Counts();

	let sim_Hub = cur.hub || "";
	let sim_Nodes = cur.hub ? get_Travel_Nodes_For_Location(cur.raw_Loc || cur.hub) : [];
	let sim_Entry_Portal = (cur.source === "auto_live" && typeof get_Current_Live_Entry_Portal === "function") ? get_Current_Live_Entry_Portal() : "";
	const start_Label = cur.hub ? (cur.hub + (cur.source === "auto_live" ? " (Live)" : "")) : "Best Dense Hub (Auto)";

	const used_IDs = new Set();
	const left_Hubs = new Set();
	const steps = [];
	let acc_Time = 0;
	let acc_Active_Quest_Min = 0;
	let acc_Transit = 0;
	let acc_XP = 0;
	let acc_Favor = 0;
	let acc_Weight = 0;
	const hubs_Set = new Set();
	let hub_Revisits = 0;

	// Compute global cycle reference W/T (60th percentile of eligible quests) so hub batches don't get padded with junk
	const sorted_Pool_WTs = pool.map(c => c.local_WT).filter(v => v > 0).sort((a, b) => a - b);
	const global_Ref_WT = sorted_Pool_WTs.length > 0 ? sorted_Pool_WTs[Math.floor(sorted_Pool_WTs.length * 0.55)] : min_WT_Cut;
	const batch_Floor_WT = Math.max(min_WT_Cut, global_Ref_WT * 0.72);

	const is_Blocked_By_Flagging = (cand) =>
	{
		if(!flag_First) { return false; }
		const prereqs = (typeof get_Effective_Flagging_Prereqs_For_Quest === "function")
			? get_Effective_Flagging_Prereqs_For_Quest(cand.row.adventure_Name, opener_Bypass)
			: null;
		if(!prereqs || prereqs.length === 0) { return false; }
		for(let i = 0; i < prereqs.length; i++)
		{
			if(!done_Names_Sim.has(prereqs[i])) { return true; }
		}
		return false;
	};

	const get_Saga_Momentum_Mult = (row) =>
	{
		if(!row.saga_Contribution || row.saga_Contribution === "-") { return { mult: 1.0, note: "" }; }
		const parts = row.saga_Contribution.split(", ");
		for(let i = 0; i < parts.length; i++)
		{
			const sk = parts[i].trim();
			const rem = saga_Rem.get(sk) || 99;
			if(rem === 1) { return { mult: 1.22, note: "Finishes Saga!" }; }
			if(rem === 2) { return { mult: 1.10, note: "2 left for Saga" }; }
		}
		return { mult: 1.0, note: "" };
	};

	const session_Path_Memo = new Map();
	const get_Session_Paths = (nodes_Arr, entry_P) =>
	{
		if(!nodes_Arr || nodes_Arr.length === 0 || typeof compute_Shortest_Travel_Paths_From !== "function") { return null; }
		const k = nodes_Arr.join(",") + "|" + (entry_P || "");
		let cached = session_Path_Memo.get(k);
		if(!cached)
		{
			cached = compute_Shortest_Travel_Paths_From(nodes_Arr, access_Cfg, time_Rules, travel_Map_State, mob_Cfg, entry_P);
			session_Path_Memo.set(k, cached);
		}
		return cached;
	};

	for(let step_Num = 0; step_Num < max_Quests; step_Num++)
	{
		const has_Pending_Forced = pool.some(c => (c.is_Forced || c.is_Forced_Prereq) && !used_IDs.has(c.row_ID));
		if(acc_XP >= target_XP && !has_Pending_Forced) { break; }
		const remaining = pool.filter(c => !used_IDs.has(c.row_ID) && !is_Blocked_By_Flagging(c));
		if(remaining.length === 0) { break; }

		// Compute live Turn-Aware Dijkstra paths from current simulated hub (memoized!)
		const paths = get_Session_Paths(sim_Nodes, sim_Entry_Portal);

		const get_Transit_To = (cand) =>
		{
			if(!sim_Hub) { return { loads: 0, minutes: 0, via: "Start Here", route: "Starting hub" }; }
			if(cand.hub === sim_Hub) { return { loads: 0, minutes: 0, via: "Same Hub", route: "0 loads (Same hub)" }; }
			let best = null;
			if(paths)
			{
				for(let k = 0; k < cand.nodes.length; k++)
				{
					const p = paths.get(cand.nodes[k]);
					if(p && (!best || p.minutes < best.minutes - 1e-6)) { best = p; }
				}
			}
			if(best) { return { loads: best.loads, minutes: best.minutes, via: format_Short_Travel_Via_Label(best.via_Label), route: best.route_Text }; }
			return { loads: 2, minutes: Number((2 * time_Rules.min_Per_Load + 2 * time_Rules.walk_Extra_Min).toFixed(2)), via: "Transit", route: "~2 loads" };
		};

		// Group remaining quests by hub to score uncapped amortized Hub Batch W/T (maximizing full-cycle ΣW / ΣT)!
		const by_Hub = new Map();
		for(let i = 0; i < remaining.length; i++)
		{
			const c = remaining[i];
			if(!by_Hub.has(c.hub)) { by_Hub.set(c.hub, []); }
			by_Hub.get(c.hub).push(c);
		}

		// Precompute amortized Hub Batch W/T for every candidate hub (no arbitrary 5-quest cap!)
		const hub_Evals = [];
		for(const [hub_Name, hub_Cands] of by_Hub.entries())
		{
			hub_Cands.sort((a, b) => (b.local_WT * get_Saga_Momentum_Mult(b.row).mult) - (a.local_WT * get_Saga_Momentum_Mult(a.row).mult));
			const lead = hub_Cands[0];
			const transit = get_Transit_To(lead);

			// Time budget check (always allow at least 1 quest if none picked yet, and never drop forced quests!)
			const hub_Has_Forced = hub_Cands.some(c => c.is_Forced || c.is_Forced_Prereq);
			if(steps.length > 0 && !hub_Has_Forced && (acc_Time + transit.minutes + lead.local_Time) > max_Time_Min + 1.5)
			{
				continue;
			}

			let batch_W = 0;
			let batch_T = transit.minutes;
			let batch_Cnt = 0;
			const rem_Budget_Min = Math.max(lead.local_Time + transit.minutes, max_Time_Min - acc_Time);
			for(let j = 0; j < hub_Cands.length; j++)
			{
				const cj = hub_Cands[j];
				const cj_Forced = Boolean(cj.is_Forced || cj.is_Forced_Prereq);
				if(j > 0 && !cj_Forced && (batch_T + cj.local_Time) > rem_Budget_Min + 2.0) { break; }
				const sm = get_Saga_Momentum_Mult(cj.row);
				const q_W = cj.base_W * sm.mult;
				const q_Eff_WT = q_W / Math.max(0.1, cj.local_Time);
				if(j > 0 && !cj_Forced)
				{
					const cur_Batch_WT = batch_W / Math.max(0.1, batch_T);
					// Include quest in hub batch if it improves/holds batch W/T OR clears our cycle reference floor!
					if(q_Eff_WT < Math.min(cur_Batch_WT * 0.78, batch_Floor_WT) && sm.mult <= 1.0)
					{
						break;
					}
				}
				batch_W += q_W;
				batch_T += cj.local_Time;
				batch_Cnt++;
			}
			const batch_Eff_WT = batch_W / Math.max(0.1, batch_T);
			const is_Same_Hub = Boolean(sim_Hub && hub_Name === sim_Hub);
			const is_Revisit = Boolean(!is_Same_Hub && left_Hubs.has(hub_Name));
			// Anti-revisit penalty discourages leaving a hub and zig-zagging back to it later
			const revisit_Mult = is_Revisit ? 0.72 : 1.0;
			// Small cluster synergy bonus (rewards combining more solid quests in one visit) + stay-to-finish hysteresis
			const cluster_Synergy = 1 + Math.min(0.14, Math.max(0, batch_Cnt - 1) * 0.015);
			const stay_Bonus = is_Same_Hub ? 1.12 : 1.0;
			const final_Score = batch_Eff_WT * cluster_Synergy * stay_Bonus * revisit_Mult;
			hub_Evals.push({
				hub_Name: hub_Name,
				lead: lead,
				transit: transit,
				batch_Cnt: batch_Cnt,
				batch_Eff_WT: batch_Eff_WT,
				is_Same_Hub: is_Same_Hub,
				is_Revisit: is_Revisit,
				final_Score: final_Score
			});
		}
		if(hub_Evals.length === 0) { break; }
		hub_Evals.sort((a, b) => b.final_Score - a.final_Score);

		// Prioritize any ready forced quest / forced prereq in the current hub (0-detour grab!),
		// or route the cheapest-transit pending forced quest once XP target is reached.
		let win = hub_Evals[0];
		const same_Hub_Forced = sim_Hub ? remaining.filter(c => c.hub === sim_Hub && (c.is_Forced || c.is_Forced_Prereq)) : [];
		if(same_Hub_Forced.length > 0)
		{
			same_Hub_Forced.sort((a, b) => (b.is_Forced_Prereq ? 1 : 0) - (a.is_Forced_Prereq ? 1 : 0) || b.local_WT - a.local_WT);
			const fc = same_Hub_Forced[0];
			win = {
				hub_Name: fc.hub,
				lead: fc,
				transit: get_Transit_To(fc),
				batch_Cnt: same_Hub_Forced.length,
				batch_Eff_WT: fc.local_WT,
				is_Same_Hub: true,
				is_Revisit: false,
				final_Score: Infinity
			};
		}
		else if(acc_XP >= target_XP && has_Pending_Forced)
		{
			const forced_Ready = remaining.filter(c => c.is_Forced || c.is_Forced_Prereq);
			if(forced_Ready.length > 0)
			{
				let best_F = null, best_F_Tr = null;
				for(let fi = 0; fi < forced_Ready.length; fi++)
				{
					const fc = forced_Ready[fi];
					const ft = get_Transit_To(fc);
					if(!best_F || ft.minutes < best_F_Tr.minutes - 1e-6 || (Math.abs(ft.minutes - best_F_Tr.minutes) <= 1e-6 && fc.local_WT > best_F.local_WT))
					{
						best_F = fc; best_F_Tr = ft;
					}
				}
				win = {
					hub_Name: best_F.hub,
					lead: best_F,
					transit: best_F_Tr,
					batch_Cnt: 1,
					batch_Eff_WT: best_F.local_WT,
					is_Same_Hub: best_F.hub === sim_Hub,
					is_Revisit: false,
					final_Score: Infinity
				};
			}
			else
			{
				break;
			}
		}
		else if(sim_Hub && !win.is_Same_Hub)
		{
			const cur_Eval = hub_Evals.find(h => h.is_Same_Hub);
			if(cur_Eval && cur_Eval.lead.local_WT >= batch_Floor_WT && cur_Eval.lead.local_WT >= (win.batch_Eff_WT * 0.86))
			{
				win = cur_Eval;
			}
		}

		const lead_Saga = get_Saga_Momentum_Mult(win.lead.row);
		let why = win.lead.is_Forced ? "🎯 Forced Quest (fastest detour)" : (win.lead.is_Forced_Prereq ? "🎯 Prereq for Forced Quest" : lead_Saga.note);
		if(!why)
		{
			if(!sim_Hub) { why = win.batch_Cnt > 1 ? ("Best dense start (" + win.batch_Cnt + "-quest batch)") : "Highest W/T start"; }
			else if(win.is_Same_Hub) { why = "Finish hub sweep (0m hop)"; }
			else if(win.batch_Cnt >= 4) { why = "Dense " + win.batch_Cnt + "-quest hub batch"; }
			else if(win.batch_Cnt >= 2) { why = win.batch_Cnt + "-quest cluster (" + win.transit.loads + "L)"; }
			else if(win.transit.loads <= 1) { why = "Standout fast hop (1L)"; }
			else { why = "Standout high W/T"; }
		}
		const best_Pick = {
			cand: win.lead,
			transit: win.transit,
			cluster_Cnt: win.batch_Cnt,
			eff_WT: win.lead.base_W / Math.max(0.1, win.transit.minutes + win.lead.local_Time),
			why: why
		};

		const chosen = best_Pick.cand;
		const tr = best_Pick.transit;
		if(sim_Hub && chosen.hub !== sim_Hub)
		{
			left_Hubs.add(sim_Hub);
			if(left_Hubs.has(chosen.hub)) { hub_Revisits++; }
		}
		const step_Time = Number((tr.minutes + chosen.local_Time).toFixed(2));
		used_IDs.add(chosen.row_ID);
		done_Names_Sim.add(chosen.row.adventure_Name);
		hubs_Set.add(chosen.hub);
		if(chosen.row.saga_Contribution && chosen.row.saga_Contribution !== "-")
		{
			const parts = chosen.row.saga_Contribution.split(", ");
			for(let p = 0; p < parts.length; p++)
			{
				const sk = parts[p].trim();
				if(saga_Rem.has(sk)) { saga_Rem.set(sk, Math.max(0, saga_Rem.get(sk) - 1)); }
			}
		}

		acc_Time += step_Time;
		acc_Active_Quest_Min += Number(chosen.quest_Active_Min || chosen.local_Time || 0);
		acc_Transit += tr.minutes;
		acc_XP += Number(chosen.row.total_Experience || 0);
		acc_Favor += Number(chosen.row.available_Favor || 0);
		acc_Weight += chosen.base_W;

		const eff_Diff = typeof get_Effective_Difficulty === "function" ? get_Effective_Difficulty(chosen.row) : "R1";
		const diff_Short = eff_Diff === "Reaper"
			? ("R" + (typeof get_Preferred_Reaper_Level === "function" ? get_Preferred_Reaper_Level(chosen.row) : 1))
			: eff_Diff;
		steps.push({
			step_Num: steps.length + 1,
			row: chosen.row,
			row_ID: chosen.row_ID,
			difficulty: diff_Short,
			hub: chosen.hub,
			transit: tr,
			step_Time: step_Time,
			eff_WT: Number(best_Pick.eff_WT.toFixed(2)),
			why: best_Pick.why
		});

		// Advance simulated character position to this quest's hub!
		sim_Hub = chosen.hub;
		sim_Nodes = chosen.nodes.length > 0 ? chosen.nodes : get_Travel_Nodes_For_Location(chosen.hub);
		sim_Entry_Portal = "__Default__";
	}

	// Post-pass: spatially uncross (2-Opt) consecutive runs of steps inside hubs that have a calibrated street map!
	if(typeof DDO_HUB_MAP_DATA !== "undefined" && typeof compute_Hub_Obstacle_Route === "function" && steps.length >= 3)
	{
		let run_Start = 0;
		while(run_Start < steps.length)
		{
			const h_Name = steps[run_Start].hub;
			let run_End = run_Start;
			while(run_End + 1 < steps.length && steps[run_End + 1].hub === h_Name) { run_End++; }
			const run_Len = run_End - run_Start + 1;
			const h_Data = DDO_HUB_MAP_DATA[h_Name];
			const uv_Stub = (!h_Data && typeof DDO_HUB_MAP_MANIFEST !== "undefined" && DDO_HUB_MAP_MANIFEST && DDO_HUB_MAP_MANIFEST.uv_Stubs)
				? DDO_HUB_MAP_MANIFEST.uv_Stubs[h_Name]
				: null;
			if(run_Len >= 3 && ((h_Data && Array.isArray(h_Data.quests)) || (uv_Stub && uv_Stub.quests)))
			{
				const q_Map = h_Data
					? new Map(h_Data.quests.map(q => [q.name.toLowerCase(), q]))
					: new Map(Object.keys(uv_Stub.quests).map(k => [k.toLowerCase(), { u: uv_Stub.quests[k][0], v: uv_Stub.quests[k][1] }]));
				const sub = steps.slice(run_Start, run_End + 1);
				// Only reorder if no step in this sub-run depends on another step in this sub-run via flagging
				const sub_Names = new Set(sub.map(s => s.row.adventure_Name));
				let has_Internal_Flag = false;
				if(flag_First && typeof get_Effective_Flagging_Prereqs_For_Quest === "function")
				{
					for(let k = 0; k < sub.length; k++)
					{
						const prs = get_Effective_Flagging_Prereqs_For_Quest(sub[k].row.adventure_Name, opener_Bypass);
						if(prs && prs.some(pr => sub_Names.has(pr))) { has_Internal_Flag = true; break; }
					}
				}
				const pts = sub.map(s => q_Map.get(String(s.row.adventure_Name || "").toLowerCase()) || null);
				if(!has_Internal_Flag && pts.every(Boolean))
				{
					const stub_Arr = uv_Stub
						? (Array.isArray(uv_Stub.arrival) ? uv_Stub.arrival : (uv_Stub.portals && uv_Stub.portals[uv_Stub.default_Arrival || "__Teleport__"]))
						: null;
					const arr_P = h_Data
						? get_Hub_Map_Portal_UV(h_Name, h_Data.default_Arrival || "__Teleport__")
						: (Array.isArray(stub_Arr) ? { u: stub_Arr[0], v: stub_Arr[1] } : null);
					const origin = arr_P || pts[0];
					const allow_Mid_TP_El = document.getElementById("hm_Mid_Hub_TP_Cb");
					const allow_Mid_TP = allow_Mid_TP_El ? Boolean(allow_Mid_TP_El.checked) : true;
					const mid_TP_Opts = (allow_Mid_TP && typeof get_Available_Mid_Hub_Teleport_Options === "function")
						? get_Available_Mid_Hub_Teleport_Options(h_Name, access_Cfg, time_Rules, travel_Map_State)
						: [];
					const ordered = order_Hub_Points_With_2Opt(h_Name, origin, sub.map((s, idx) => ({ item: s, u: pts[idx].u, v: pts[idx].v })), mob_Cfg, mid_TP_Opts, false);
					const first_Transit = sub[0].transit;
					for(let k = 0; k < ordered.length; k++)
					{
						const st = ordered[k].item;
						if(k === 0)
						{
							st.transit = first_Transit;
						}
						else
						{
							const leg = typeof compute_Hub_Optimal_Leg === "function"
								? compute_Hub_Optimal_Leg(h_Name, ordered[k - 1], ordered[k], mob_Cfg, mid_TP_Opts, true)
								: null;
							if(leg && leg.used_TP && leg.tp_Landing)
							{
								st.transit = {
									loads: 0,
									minutes: Number((leg.seconds / 60).toFixed(2)),
									via: leg.tp_Landing.method_Label,
									route: "⚡ " + leg.tp_Landing.method_Label + " from inside quest (−" + Math.round(leg.saved_Sec) + "s vs Recall+walk)"
								};
							}
							else
							{
								st.transit = { loads: 0, minutes: 0, via: "Same Hub", route: "0 extra loads (Recall & walk)" };
							}
						}
						steps[run_Start + k] = st;
					}
				}
			}
			run_Start = run_End + 1;
		}
		for(let i = 0; i < steps.length; i++) { steps[i].step_Num = i + 1; }
	}

	return {
		steps: steps,
		total_Time: Number(acc_Time.toFixed(1)),
		total_Active_Quest_Min: Number(acc_Active_Quest_Min.toFixed(1)),
		total_Transit: Number(acc_Transit.toFixed(1)),
		total_XP: Math.round(acc_XP),
		total_Favor: Math.round(acc_Favor),
		total_Weight: Number(acc_Weight.toFixed(2)),
		hubs_Visited: hubs_Set.size,
		hub_Revisits: hub_Revisits,
		start_Label: start_Label,
		budget_Str: budget_Str
	};
}

function order_Hub_Points_With_2Opt(hub_Name, origin_Pt, point_Items, mob_Cfg = null, mid_TP_Options = [], origin_Is_Quest = false, opts = null)
{
	if(!Array.isArray(point_Items) || point_Items.length <= 1) { return point_Items || []; }
	const eff_Mob = mob_Cfg || ((travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS);
	const use_Time = Array.isArray(mid_TP_Options) && mid_TP_Options.length > 0 && typeof compute_Hub_Optimal_Leg === "function";
	const origin = origin_Pt || point_Items[0];
	const N = point_Items.length;
	const M = N + 1; // index 0 = origin, 1..N = point_Items[0..N-1]
	const pts = new Array(M);
	pts[0] = origin;
	for(let i = 0; i < N; i++) { pts[i + 1] = point_Items[i]; }

	// Build in-pool flagging prerequisite constraints (1-based indices) so 2-Opt preserves topological order!
	const ignore_Prereqs = Boolean(opts && opts.ignore_Prereqs);
	const opener_Bypass = Boolean(opts && opts.opener_Bypass);
	const prereq_Of_Idx = new Array(M);
	let has_Any_Prereq = false;
	if(!ignore_Prereqs && typeof get_Effective_Flagging_Prereqs_For_Quest === "function")
	{
		const name_To_Idx = new Map();
		const q_Names = new Array(M);
		for(let i = 1; i < M; i++)
		{
			const it = pts[i];
			const qn = String((it && (it.name || (it.row && it.row.adventure_Name) || (it.item && it.item.row && it.item.row.adventure_Name))) || "").trim();
			q_Names[i] = qn;
			if(qn) { name_To_Idx.set(qn.toLowerCase(), i); }
		}
		for(let i = 1; i < M; i++)
		{
			const qn = q_Names[i];
			if(!qn) { continue; }
			const prs = get_Effective_Flagging_Prereqs_For_Quest(qn, opener_Bypass);
			if(!Array.isArray(prs) || prs.length === 0) { continue; }
			const req_List = [];
			for(let k = 0; k < prs.length; k++)
			{
				const p_Idx = name_To_Idx.get(String(prs[k] || "").toLowerCase());
				if(p_Idx !== undefined && p_Idx !== i && !req_List.includes(p_Idx))
				{
					req_List.push(p_Idx);
				}
			}
			if(req_List.length > 0)
			{
				prereq_Of_Idx[i] = req_List;
				has_Any_Prereq = true;
			}
		}
	}

	// Flat (N+1)x(N+1) typed-array cost matrix computed lazily on demand — zero string keys or array slices in 2-Opt!
	const cost_Mat = new Float64Array(M * M);
	cost_Mat.fill(-1);
	const get_Cost = (ia, ib) =>
	{
		if(ia === ib) { return 0; }
		const cell = ia * M + ib;
		const cached = cost_Mat[cell];
		if(cached >= 0) { return cached; }
		const from_Quest = (ia === 0) ? Boolean(origin_Is_Quest) : true;
		const c = use_Time
			? compute_Hub_Optimal_Leg(hub_Name, pts[ia], pts[ib], eff_Mob, mid_TP_Options, from_Quest).seconds
			: compute_Hub_Obstacle_Route(hub_Name, pts[ia], pts[ib]).meters;
		cost_Mat[cell] = c;
		return c;
	};

	// Nearest-neighbor seed respecting in-pool flagging prerequisites
	const used = new Uint8Array(M);
	const order = new Int32Array(N);
	let cur_Idx = 0;
	for(let step = 0; step < N; step++)
	{
		let best_I = -1;
		let best_C = Infinity;
		for(let i = 1; i < M; i++)
		{
			if(used[i]) { continue; }
			if(has_Any_Prereq && prereq_Of_Idx[i])
			{
				const reqs = prereq_Of_Idx[i];
				let ready = true;
				for(let r = 0; r < reqs.length; r++)
				{
					if(!used[reqs[r]]) { ready = false; break; }
				}
				if(!ready) { continue; }
			}
			const c = get_Cost(cur_Idx, i);
			if(c < best_C) { best_C = c; best_I = i; }
		}
		if(best_I === -1)
		{
			// Cycle-safe fallback if a cyclic dependency ever occurred
			for(let i = 1; i < M; i++)
			{
				if(used[i]) { continue; }
				const c = get_Cost(cur_Idx, i);
				if(c < best_C) { best_C = c; best_I = i; }
			}
		}
		used[best_I] = 1;
		order[step] = best_I;
		cur_Idx = best_I;
	}

	// Helper: check that reversing slice [lo..hi] does not flip any prereq u -> v where both lie inside [lo..hi]
	const reversal_Violates_Prereq = (lo, hi) =>
	{
		if(!has_Any_Prereq) { return false; }
		const in_Slice = new Uint8Array(M);
		for(let s = lo; s <= hi; s++) { in_Slice[order[s]] = 1; }
		for(let s = lo; s <= hi; s++)
		{
			const v_Node = order[s];
			const reqs = prereq_Of_Idx[v_Node];
			if(!reqs) { continue; }
			for(let r = 0; r < reqs.length; r++)
			{
				if(in_Slice[reqs[r]]) { return true; }
			}
		}
		return false;
	};

	// In-place O(N^2) delta 2-Opt (supports symmetric & asymmetric teleport/drop leg costs + topological validity!)
	for(let pass = 0; pass < 14; pass++)
	{
		let improved = false;
		for(let i = 0; i < N - 1; i++)
		{
			const prev_Node = (i === 0) ? 0 : order[i - 1];
			let fwd_Inner = 0;
			let rev_Inner = 0;
			for(let j = i + 1; j < N; j++)
			{
				fwd_Inner += get_Cost(order[j - 1], order[j]);
				rev_Inner += get_Cost(order[j], order[j - 1]);
				const old_Span = get_Cost(prev_Node, order[i]) + fwd_Inner + (j + 1 < N ? get_Cost(order[j], order[j + 1]) : 0);
				const new_Span = get_Cost(prev_Node, order[j]) + rev_Inner + (j + 1 < N ? get_Cost(order[i], order[j + 1]) : 0);
				if(new_Span < old_Span - 0.25 && !reversal_Violates_Prereq(i, j))
				{
					let lo = i, hi = j;
					while(lo < hi) { const tmp = order[lo]; order[lo] = order[hi]; order[hi] = tmp; lo++; hi--; }
					improved = true;
					break;
				}
			}
		}
		if(!improved) { break; }
	}
	const seq = new Array(N);
	for(let i = 0; i < N; i++) { seq[i] = pts[order[i]]; }
	return seq;
}

function generate_And_Render_Optimal_Route()
{
	const budget_Sel = document.getElementById("opt_Route_Budget_Select");
	const skip_Done_Cb = document.getElementById("opt_Route_Skip_Done_Cb");
	const skip_Raids_Cb = document.getElementById("opt_Route_Skip_Raids_Cb");
	const skip_Rk_Cb = document.getElementById("opt_Route_Skip_Ransack_Cb");
	const flag_Cb = document.getElementById("opt_Route_Flag_First_Cb");
	const opener_Cb = document.getElementById("opt_Route_Opener_Bypass_Cb");
	const budget_Val = budget_Sel ? budget_Sel.value : "60m";
	const route_Opts = {
		budget: budget_Val,
		skip_Done: skip_Done_Cb ? skip_Done_Cb.checked : true,
		skip_Raids: skip_Raids_Cb ? skip_Raids_Cb.checked : true,
		skip_Ransack: skip_Rk_Cb ? skip_Rk_Cb.checked : true,
		flag_First: flag_Cb ? flag_Cb.checked : true,
		opener_Bypass: opener_Cb ? opener_Cb.checked : false
	};
	const is_Cycle = typeof is_Full_Cycle_Budget === "function" && is_Full_Cycle_Budget(budget_Val);
	const res = (is_Cycle && typeof compute_Full_Cycle_Route === "function")
		? compute_Full_Cycle_Route(route_Opts)
		: compute_Optimal_Session_Route(route_Opts);
	if(!res.hub_Passes && typeof build_Hub_Passes_From_Steps === "function")
	{
		res.hub_Passes = build_Hub_Passes_From_Steps(res.steps, res.timeline || null);
	}
	last_Generated_Optimal_Route = res;
	if(typeof active_Hub_Map_Pass_Selections !== "undefined") { active_Hub_Map_Pass_Selections = {}; }

	const sum_El = document.getElementById("opt_Route_Summary");
	const wrap_El = document.getElementById("opt_Route_Wrap");
	const body_El = document.getElementById("opt_Route_Body");
	const act_Btn = document.getElementById("opt_Route_Activate_Btn");
	const map_Btn = document.getElementById("opt_Route_View_Map_Btn");
	if(!body_El) { return; }

	if(res.steps.length === 0)
	{
		if(sum_El) { sum_El.style.display = "flex"; sum_El.innerHTML = "<span>No eligible quests found. Try widening your level/completed/pack filters!</span>"; }
		if(wrap_El) { wrap_El.style.display = "none"; }
		if(act_Btn) { act_Btn.style.display = "none"; }
		if(map_Btn) { map_Btn.style.display = "none"; }
		return;
	}

	const overall_WT = res.total_Time > 0 ? (res.total_Weight / res.total_Time).toFixed(2) : "0.00";
	const transit_Pct = res.total_Time > 0 ? ((res.total_Transit / res.total_Time) * 100).toFixed(1) : "0.0";
	const pass_Cnt = Array.isArray(res.hub_Passes) ? res.hub_Passes.length : res.hubs_Visited;
	if(sum_El)
	{
		sum_El.style.display = "flex";
		if(res.is_Full_Cycle)
		{
			const act_Min = Number(res.total_Active_Quest_Min || res.total_Time || 0);
			const pot_Est = typeof format_XP_Potion_Estimate_Text === "function"
				? format_XP_Potion_Estimate_Text(act_Min, res.xp_Pot_Hours || 3)
				: "";
			const stones_Html = res.xp_Stones_Used_XP > 0
				? ("<span>💎 XP Stones: <strong>+" + Number(res.xp_Stones_Used_XP).toLocaleString() + " XP</strong>" + (res.xp_Stones_Remaining_XP > 0 ? (" (" + Number(res.xp_Stones_Remaining_XP).toLocaleString() + " left)") : "") + "</span>")
				: "";
			sum_El.innerHTML = "<span><strong>" + escape_HTML_Attribute(res.cycle_Label) + "</strong> (Reached <strong>L" + res.end_Level + "</strong>)</span>"
				+ "<span>Route: <strong>" + res.steps.length + " quests</strong> · <strong>" + pass_Cnt + " hub passes</strong> (" + res.hubs_Visited + " hubs)</span>"
				+ "<span>Services: <strong>" + res.trainer_Count + "</strong> Trainers · <strong>" + res.bank_Count + "</strong> Banks · <strong>" + res.shop_Count + "</strong> Shops · <strong>" + res.buff_Refreshes + "</strong> Airship Buffs"
					+ (res.favor_Pickups_Count ? (" · <strong>" + res.favor_Pickups_Count + "</strong> Favor") : "")
					+ (res.sagas_Claimed_Count ? (" · <strong>" + res.sagas_Claimed_Count + "</strong> Sagas") : "")
				+ "</span>"
				+ "<span title = \"Guild Buffs & XP Potions only tick while inside quests/wilderness and pause in public hubs, banks, trainers, and travel!\">Active Quest/Wild: <strong>" + format_Duration_Hours_Minutes(act_Min) + "</strong> (🧪 " + escape_HTML_Attribute(pot_Est) + ") · Wall: <strong>" + format_Duration_Hours_Minutes(res.total_Time) + "</strong> (" + transit_Pct + "% transit)</span>"
				+ stones_Html
				+ "<span>Total XP: <strong>" + res.total_XP.toLocaleString() + "</strong> · Favor: <strong>" + (res.final_Total_Favor || res.total_Favor) + "</strong> (CL " + res.final_Coin_Lords_Favor + ")</span>"
				+ "<span>Cycle W/T: <strong>" + overall_WT + "</strong></span>";
		}
		else
		{
			const act_Min = Number(res.total_Active_Quest_Min || res.total_Time || 0);
			const pot_Est = typeof format_XP_Potion_Estimate_Text === "function" ? format_XP_Potion_Estimate_Text(act_Min, 3) : "";
			sum_El.innerHTML = "<span>Start: <strong>" + escape_HTML_Attribute(res.start_Label) + "</strong></span>"
				+ "<span>Route: <strong>" + res.steps.length + " quests</strong> across <strong>" + res.hubs_Visited + " hub" + (res.hubs_Visited === 1 ? "" : "s") + "</strong>" + (res.hub_Revisits ? (" (" + res.hub_Revisits + " revisit)") : " (0 revisits)") + "</span>"
				+ "<span title = \"Active in-quest time (ticks XP potions & guild buffs) vs total wall time including travel\">Active Quest: <strong>" + format_Duration_Hours_Minutes(act_Min) + "</strong>" + (pot_Est ? (" (🧪 " + escape_HTML_Attribute(pot_Est) + ")") : "") + " · Wall: <strong>" + format_Duration_Hours_Minutes(res.total_Time) + "</strong> (" + transit_Pct + "% transit)</span>"
				+ "<span>Total XP: <strong>" + res.total_XP.toLocaleString() + "</strong></span>"
				+ "<span>Favor: <strong>+" + res.total_Favor + "</strong></span>"
				+ "<span>Cycle W/T (ΣW/ΣT): <strong>" + overall_WT + "</strong></span>";
		}
	}
	if(wrap_El)
	{
		wrap_El.style.display = "block";
		wrap_El.style.maxHeight = res.is_Full_Cycle ? "270px" : "205px";
	}
	if(act_Btn) { act_Btn.style.display = "inline-block"; }
	if(map_Btn) { map_Btn.style.display = "inline-block"; }

	const rows_Src = (res.is_Full_Cycle && Array.isArray(res.timeline)) ? res.timeline : res.steps;
	const svc_Icons = { trainer: "🎓", bank: "🏦", shop: "💰", airship_buff: "⛵", start_prep: "🎒", favor_pickup: "🏆", saga_claim: "📜", xp_stone: "💎" };
	body_El.innerHTML = rows_Src.map(st =>
	{
		if(st.type === "service")
		{
			const ico = svc_Icons[st.service_Kind] || "⚙";
			const disp_Hub = typeof format_Travel_Node_Display_Name === "function" ? format_Travel_Node_Display_Name(st.hub) : st.hub;
			const xp_Col = st.xp_Gain > 0 ? ("<strong>+" + Number(st.xp_Gain).toLocaleString() + "</strong>") : "—";
			const wt_Col = st.weight_Gain > 0 ? ("+" + Number(st.weight_Gain).toFixed(1)) : "—";
			return "<tr class = \"opt_Route_Service_Row is_Svc_" + escape_HTML_Attribute(st.service_Kind) + "\">"
				+ "<td><strong>" + ico + "</strong></td>"
				+ "<td><strong>" + escape_HTML_Attribute(st.title) + "</strong> <span class = \"pl_Sub_Hint\">(L" + st.sim_Level + " · Buff " + format_Duration_Hours_Minutes(st.buff_Min_Left) + " · ⏸ paused)</span></td>"
				+ "<td><strong>" + escape_HTML_Attribute(disp_Hub) + "</strong>" + (st.transit_Min > 0 ? (" <span class = \"pl_Sub_Hint\">(~" + st.transit_Min + "m hop)</span>") : "") + "</td>"
				+ "<td>" + st.step_Time.toFixed(2) + "m</td>"
				+ "<td>" + xp_Col + "</td>"
				+ "<td>" + wt_Col + "</td>"
				+ "<td><span class = \"pl_Sub_Hint\">" + escape_HTML_Attribute(st.detail || "") + "</span></td>"
				+ "</tr>";
		}
		const safe_RID = escape_HTML_Attribute(st.row_ID).replace(/'/g, "\\'");
		const safe_Name = escape_HTML_Attribute(st.row.adventure_Name).replace(/'/g, "\\'");
		const hop_Cls = st.transit.loads === 0 ? "is_L0" : (st.transit.loads === 1 ? "is_L1" : (st.transit.loads === 2 ? "is_L2" : ""));
		const hop_Txt = st.transit.loads === 0
			? "0L · Same Hub"
			: (st.transit.loads + "L · ~" + Number(st.transit.minutes.toFixed(2)) + "m (" + st.transit.via + ")");
		const lvl_Extra = res.is_Full_Cycle
			? (" · Run @ L" + st.sim_Level + " · Bag " + st.inv_Used + "/" + st.inv_Free)
			: "";
		const pot_Badge = st.xp_Pot_Expired_Here
			? (" <span class = \"xp_Pot_Boundary_Pill\" title = \"Active in-quest time crossed " + Number(res.xp_Pot_Hours || 3) + "h XP Potion #" + st.xp_Pot_Expired_Num + " boundary here (" + format_Duration_Hours_Minutes(st.active_Quest_Min) + " active)\">🧪 Pot #" + st.xp_Pot_Expired_Num + " Ends</span>")
			: "";
		const xp_Val = res.is_Full_Cycle ? st.sim_XP : Math.round(st.row.total_Experience || 0);
		return "<tr>"
			+ "<td><strong>#" + st.step_Num + "</strong></td>"
			+ "<td><button type = \"button\" class = \"gr_Quest_Jump_Btn\" onclick = \"close_Planners_Modal(); scroll_To_And_Highlight_Quest_Row('" + safe_RID + "', '" + safe_Name + "')\">" + escape_HTML_Attribute(st.row.adventure_Name) + "</button>" + pot_Badge + " <span class = \"pl_Sub_Hint\">(" + escape_HTML_Attribute(st.row.adventure_Tier[0]) + " L" + st.row.level + " · " + escape_HTML_Attribute(st.difficulty) + lvl_Extra + ")</span></td>"
			+ "<td><strong>" + escape_HTML_Attribute(st.hub) + "</strong> <span class = \"prox_Loads_Tag " + hop_Cls + "\" title = \"" + escape_HTML_Attribute(st.transit.route) + "\">" + escape_HTML_Attribute(hop_Txt) + "</span></td>"
			+ "<td>" + st.step_Time.toFixed(1) + "m</td>"
			+ "<td>" + Number(xp_Val || 0).toLocaleString() + "</td>"
			+ "<td><strong>" + st.eff_WT.toFixed(2) + "</strong></td>"
			+ "<td><span class = \"pl_Sub_Hint\">" + escape_HTML_Attribute(st.why) + "</span></td>"
			+ "</tr>";
	}).join("");
}

function open_Optimal_Route_On_World_Atlas()
{
	if(!last_Generated_Optimal_Route || !Array.isArray(last_Generated_Optimal_Route.steps) || last_Generated_Optimal_Route.steps.length === 0)
	{
		return;
	}
	const w_Route_Sel = document.getElementById("hm_World_Route_Select");
	if(w_Route_Sel) { w_Route_Sel.value = "optimal"; }
	const h_Route_Sel = document.getElementById("hm_Route_Source_Select");
	if(h_Route_Sel) { h_Route_Sel.value = "optimal"; }
	active_Hub_Map_View_Layer = "world";
	switch_Planners_Tab("hub_map");
}

function activate_Optimal_Route_As_Guide()
{
	if(!last_Generated_Optimal_Route || !Array.isArray(last_Generated_Optimal_Route.steps) || last_Generated_Optimal_Route.steps.length === 0)
	{
		return;
	}
	if(typeof saved_Quest_Guides === "undefined" || typeof select_Active_Quest_Guide !== "function")
	{
		return;
	}
	const res = last_Generated_Optimal_Route;
	const guide_ID = res.is_Full_Cycle ? ("suggested_full_cycle_" + res.budget_Str) : "suggested_optimal_session";
	const eff_Lvl = Math.round(typeof get_Effective_Level === "function" ? get_Effective_Level() : 1);
	const g_Name = res.is_Full_Cycle
		? (res.cycle_Label + " (" + res.steps.length + " quests · " + (Array.isArray(res.hub_Passes) ? res.hub_Passes.length : res.hubs_Visited) + " passes)")
		: ("Suggested Route (" + res.steps.length + " quests · " + res.budget_Str + " from " + res.start_Label.replace(/\s*\(.*\)$/, "") + ")");
	const g_Obj = {
		id: guide_ID,
		name: g_Name,
		author: res.is_Full_Cycle ? "Full-Cycle Reincarnation Router" : "Optimal Route Optimizer",
		description: "Generated from " + res.start_Label + " (" + res.hubs_Visited + " hubs, " + format_Duration_Hours_Minutes(res.total_Time) + ", " + res.total_XP.toLocaleString() + " XP" + (res.is_Full_Cycle ? (", " + res.trainer_Count + " Trainers, " + res.bank_Count + " Banks, " + res.shop_Count + " Shops, " + res.buff_Refreshes + " Airship Buffs") : "") + ").",
		life_Type: (typeof get_Full_Cycle_Settings === "function" ? get_Full_Cycle_Settings().life_Type : 3),
		start_Level: res.is_Full_Cycle ? res.start_Level : eff_Lvl,
		target_Level: res.is_Full_Cycle ? res.target_Level : Math.min(36, eff_Lvl + 2),
		created_At: Date.now(),
		steps: res.steps.map(st => ({
			row_ID: st.row_ID,
			difficulty: st.difficulty,
			note: (st.sim_Level ? ("@ L" + st.sim_Level + " · ") : "") + (st.transit && st.transit.loads > 0 ? (st.transit.route + " · ") : "") + st.why
		}))
	};
	const existing_Idx = saved_Quest_Guides.findIndex(g => g.id === guide_ID);
	if(existing_Idx >= 0) { saved_Quest_Guides[existing_Idx] = g_Obj; }
	else { saved_Quest_Guides.unshift(g_Obj); }
	guide_Step_Done_Map[guide_ID] = g_Obj.steps.map(() => false);
	select_Active_Quest_Guide(guide_ID, true);
	if(typeof toggle_Guide_Route_Drawer === "function") { toggle_Guide_Route_Drawer(true); }
	close_Planners_Modal();
	show_Toast_Message("Activated Optimal Route (" + g_Obj.steps.length + " quests) as your active Quest Guide!");
	mark_State_Dirty();
}
