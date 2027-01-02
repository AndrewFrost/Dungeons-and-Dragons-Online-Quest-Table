/* 3D Multi-Floor Quest Interior Physics Engine, Dependency-Aware Weighted Route Solver & SVG Renderer */

const DDO_QUEST_INTERIOR_DATA = {};

const DDO_QUEST_INTERACT_DEFAULTS = {
	door_Sec: 3.0,          // Closed, locked, secret, or rune doors
	lever_Sec: 3.0,         // Levers and waterwheel valves
	chest_Sec: 3.0,         // Looting chests
	pickup_Sec: 0.2,        // Ground pickups (keys, crests) — nearly instant
	crest_Socket_Sec: 0.2,  // Socketing crests into sockets — nearly instant
	puzzle_Turn_Sec: 0.8,   // Quick per-turn alignment for puzzle tiles & mirrors (multiplied by avg_Turns)
	collectable_Sec: 0.2,   // Collectable node pickup — nearly instant (same as ground pickups/crests)
	trap_Disable_Sec: 3.0,  // Trap control panel disable
	talk_Sec: 2.0,          // Mandatory or optional NPC dialogue interaction
	trap_Lever_Sec: 1.2,    // Synchronous trap-room gate unlock + quick backstep & lever pull
	door_Max_Dist_M: 2.5,         // Standard DDO door activation reach (Usage_MaxDistance = 2.5m)
	interact_Max_Dist_M: 2.0,     // Standard DDO lever/chest/valve/altar/shrine/exit reach (Usage_MaxDistance = 2.0m)
	pickup_Max_Dist_M: 2.0,       // Ground pickup / collectable reach (Usage_MaxDistance = 2.0m)
	npc_Talk_Max_Dist_M: 2.75,    // Standard DDO NPC dialogue start reach (Usage_MaxDistance = 2.75m; 6–12m for giant dragons/portals)
	npc_Conversation_Leash_M: 4.95 // Max travel distance before an open NPC dialogue auto-closes (Usage_MaxConversationRange default = 4.95m)
};

let active_Quest_Interior_Key = "Information is Key";
let active_Quest_Interior_Return_Hub = "";
let active_Quest_Entry_Source = { hub: "", entrance_Node_Id: "", quest_Name: "" };
let quest_Interior_Last_Solution = null;
let quest_Interior_Optional_Overrides = {}; // { [quest_Key]: { [opt_Id]: { mode: "auto"|"include"|"skip", done: bool, failed: bool, runs: 0..6, cutoff: -1|0|20|40|60|80 } } }
let quest_Interior_Forced_Waypoints = {}; // { [quest_Key]: [{ id, label, cell, u, v, z, after_Node_Id, before_Node_Id }] }
let quest_Interior_Skipped_DDoors = {};   // { [quest_Key]: { [target_Node_Id]: true } }
let quest_Interior_Variant_State = {}; // { [quest_Key]: { [selector_Id]: option_Id } }
let quest_Route_Vis_State = { quest_Key: "", mode: "all", min_Step: 1, max_Step: 0, step_Num: 0, dimmed_Steps: new Set() };
let quest_Interior_Optionals_Overlay_Minimized = true;
let quest_Interior_Enemy_View_Mode = (function()
{
	try
	{
		const saved = localStorage.getItem("ddo_qt_enemy_view_mode_v1");
		if(saved === "packs" || saved === "both" || saved === "enemies") { return saved; }
	}
	catch(e) {}
	return "packs";
})();
let quest_Interior_Unlocalized_Overlay_Minimized = true;
const _quest_Local_Scale_Cache = new WeakMap();

function set_Quest_Interior_Enemy_View_Mode(mode_Str)
{
	const norm = (mode_Str === "both" || mode_Str === "enemies") ? mode_Str : "packs";
	quest_Interior_Enemy_View_Mode = norm;
	try { localStorage.setItem("ddo_qt_enemy_view_mode_v1", norm); } catch(e) {}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(norm !== "packs")
	{
		if(typeof hub_Map_Pin_Filters !== "undefined" && hub_Map_Pin_Filters && hub_Map_Pin_Filters.quest_Node_Types)
		{
			hub_Map_Pin_Filters.quest_Node_Types.encounter = true;
		}
		const cur_Q = (typeof DDO_QUEST_INTERIOR_DATA !== "undefined") ? DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key] : null;
		if(cur_Q && cur_Q.schematic_Mode === "pit_vertical" && quest_Interior_Pit_Schematic_Active)
		{
			quest_Interior_Pit_Schematic_Active = false;
		}
		else if(cur_Q && cur_Q.schematic_Mode === "shadow_crypt_chromatic" && quest_Interior_SC_Schematic_Active)
		{
			quest_Interior_SC_Schematic_Active = false;
		}
	}
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
}

function sync_Quest_Enemy_View_Toggle_UI(quest_Opt)
{
	const wrap = document.getElementById("qm_Enemy_View_Toggle");
	const btn_P = document.getElementById("qm_Enemy_View_Btn_packs");
	const btn_B = document.getElementById("qm_Enemy_View_Btn_both");
	const btn_E = document.getElementById("qm_Enemy_View_Btn_enemies");
	if(!wrap || !btn_P || !btn_B || !btn_E) { return; }
	const el = (quest_Opt && quest_Opt.enemy_Layer) ? quest_Opt.enemy_Layer : null;
	const exact_Cnt = (el && Array.isArray(el.exact)) ? el.exact.length : 0;
	const room_Cnt = (el && Array.isArray(el.rooms)) ? el.rooms.length : 0;
	const unloc_Cnt = (el && el.unlocalized) ? Number(el.unlocalized.cnt || 0) : 0;
	const has_Det = (exact_Cnt + room_Cnt) > 0;
	const eff_Mode = has_Det ? quest_Interior_Enemy_View_Mode : "packs";
	btn_P.classList.toggle("is_Active", eff_Mode === "packs");
	btn_B.classList.toggle("is_Active", eff_Mode === "both");
	btn_E.classList.toggle("is_Active", eff_Mode === "enemies");
	btn_B.style.opacity = has_Det ? "1" : "0.5";
	btn_E.style.opacity = has_Det ? "1" : "0.5";
	btn_P.title = "Show clustered localized encounter packs" + (unloc_Cnt > 0 ? (" (" + unloc_Cnt + " unlocalized in HUD drawer)") : "");
	btn_B.title = has_Det
		? ("Show packs plus " + exact_Cnt + " exact enemy pins & " + room_Cnt + " room conglomerates")
		: "Detailed enemy pin layer not yet enabled for this quest (showing packs)";
	btn_E.title = has_Det
		? ("Show " + exact_Cnt + " exact enemy pins & " + room_Cnt + " room conglomerates (hides non-gatekeeper pack circles)")
		: "Detailed enemy pin layer not yet enabled for this quest (showing packs)";
}

function toggle_Quest_Unlocalized_Overlay_Minimized(force_Min)
{
	quest_Interior_Unlocalized_Overlay_Minimized = (typeof force_Min === "boolean")
		? force_Min
		: !quest_Interior_Unlocalized_Overlay_Minimized;
	const sol = quest_Interior_Last_Solution;
	if(sol && sol.quest)
	{
		render_Quest_Unlocalized_Enemies_HUD(sol.quest, sol);
	}
}

function get_Enemy_Aggro_Radius_M(perc, is_Group = false, group_Cnt = 1)
{
	const p = (perc && typeof perc === "object") ? perc : {};
	const cnt = Math.max(1, Number(group_Cnt || 1));
	const is_Manual = Boolean(Number(p.er) === -1 || Number(p.man || 0) > 0);
	if(Number(p.er) === -1 && !is_Group)
	{
		return { radius_M: 9.0, sight_R: 0, hear_R: 0, is_Manual: true, label: "Scripted / Manual Ambush (~9m trigger)" };
	}
	const sight_Map = { Training: 8, Low: 11, Med: 16, Medium: 16, High: 22, All: 30, AllSeeing: 30 };
	const hear_Map = { Training: 6, VLow: 7, VeryLow: 7, Low: 10, Med: 14, Medium: 14, High: 19, VHigh: 24, VeryHigh: 24, All: 28, AllHearing: 28 };
	const sight_R = sight_Map[String(p.st || "")] || 16;
	const all_Ignore_Noise = is_Group ? (Number(p.in || 0) >= cnt) : Boolean(p.in);
	const hear_R = all_Ignore_Noise ? 0 : (hear_Map[String(p.ht || "")] || 12);
	let r = Math.max(sight_R, hear_R);
	if(Number(p.er || 0) > 0)
	{
		r = Math.max(r, Math.min(45, Number(p.er)));
	}
	if(p.wd) { r *= 1.14; }
	if(p.dd) { r *= 1.12; }
	const all_Asleep = is_Group ? (Number(p.sl || 0) >= cnt) : Boolean(p.sl);
	if(all_Asleep) { r *= 0.45; }
	r = Math.max(6, Math.min(45, r));
	return {
		radius_M: Number(r.toFixed(1)),
		sight_R: sight_R,
		hear_R: hear_R,
		is_Manual: is_Manual,
		label: is_Manual && Number(p.er || 0) <= 0
			? ("Scripted Ambush (~" + r.toFixed(0) + "m)")
			: ("~" + r.toFixed(0) + "m aggro" + (Number(p.er || 0) > 0 ? (" (Entrance " + Number(p.er) + "m)") : ""))
	};
}

function format_Enemy_Perception_HTML(perc, is_Group = false, group_Cnt = 1)
{
	const p = (perc && typeof perc === "object") ? perc : null;
	if(!p) { return ""; }
	const cnt = Math.max(1, Number(group_Cnt || 1));
	const see_Lbl_Map = { Training: "Training", Low: "Low", Med: "Medium", Medium: "Medium", High: "High", All: "All-Seeing", AllSeeing: "All-Seeing" };
	const hear_Lbl_Map = { Training: "Training", VLow: "Very Low", VeryLow: "Very Low", Low: "Low", Med: "Medium", Medium: "Medium", High: "High", VHigh: "Very High", VeryHigh: "Very High", All: "All-Hearing", AllHearing: "All-Hearing" };
	const fmt_See = (t) => see_Lbl_Map[String(t || "")] || String(t || "").replace(/([a-z])([A-Z])/g, "$1 $2");
	const fmt_Hear = (t) => hear_Lbl_Map[String(t || "")] || String(t || "").replace(/([a-z])([A-Z])/g, "$1 $2");
	const sense_Bits = [];
	if(p.st || Number(p.sv || 0) > 0)
	{
		let s = "👁 Sight: " + (p.st ? fmt_See(p.st) : "Standard");
		if(Number(p.sv || 0) > 0) { s += " (Spot " + Number(p.sv) + ")"; }
		if(p.av) { s += is_Group && Number(p.av) > 1 ? (" · " + Number(p.av) + "× 360°") : " · 360°"; }
		if(p.ts) { s += is_Group && Number(p.ts) > 1 ? (" · " + Number(p.ts) + "× True Seeing") : " · True Seeing"; }
		sense_Bits.push(s);
	}
	else if(p.av || p.ts)
	{
		const ex_S = [];
		if(p.av) { ex_S.push("360° Vision"); }
		if(p.ts) { ex_S.push("True Seeing"); }
		sense_Bits.push("👁 " + ex_S.join(" · "));
	}
	if(p.in && (!is_Group || Number(p.in) >= cnt))
	{
		sense_Bits.push("👂 Ignores Noise");
	}
	else if(p.ht || Number(p.hv || 0) > 0)
	{
		let h = "👂 Hearing: " + (p.ht ? fmt_Hear(p.ht) : "Standard");
		if(Number(p.hv || 0) > 0) { h += " (Listen " + Number(p.hv) + ")"; }
		if(p.in && is_Group) { h += " (" + Number(p.in) + " ignore noise)"; }
		sense_Bits.push(h);
	}
	if(p.wd) { sense_Bits.push("Wide Cone"); }
	if(p.dd) { sense_Bits.push("Deep Range"); }

	const behav_Bits = [];
	const agg = get_Enemy_Aggro_Radius_M(p, is_Group, cnt);
	if(Number(p.er) === -1)
	{
		behav_Bits.push("⚡ Scripted / Manual Ambush");
	}
	else if(Number(p.er || 0) > 0)
	{
		behav_Bits.push("🎯 Aggro Range: " + Number(p.er) + "m");
	}
	else
	{
		behav_Bits.push("🎯 Est. Aggro: ~" + agg.radius_M.toFixed(0) + "m");
	}
	if(is_Group && Number(p.man || 0) > 0) { behav_Bits.push("⚡ " + Number(p.man) + " Scripted Ambush"); }
	if(p.tf) { behav_Bits.push(is_Group && Number(p.tf) > 1 ? ("🔗 " + Number(p.tf) + " Alert Allies") : "🔗 Alerts Allies"); }
	if(Number(p.ld) === -1) { behav_Bits.push("🏃 Extended / Unlimited Leash"); }
	else if(Number(p.ld || 0) > 0) { behav_Bits.push("🏃 Leash: " + Number(p.ld) + "m"); }
	if(p.tu) { behav_Bits.push(is_Group && Number(p.tu) > 1 ? ("🏹 " + Number(p.tu) + " Stationary Ranged (Low DA)") : "🏹 Stationary Ranged (Low DA)"); }
	if(p.sl) { behav_Bits.push(is_Group && Number(p.sl) > 1 ? ("💤 " + Number(p.sl) + " Sleeping") : "💤 Sleeping"); }
	if(p.hd) { behav_Bits.push("👁‍🗨 Hides on Detect"); }

	let html = "";
	if(sense_Bits.length > 0)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#93c5fd;\">" + escape_HTML_Attribute(sense_Bits.join(" · ")) + "</div>";
	}
	if(behav_Bits.length > 0)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#fde68a;\">" + escape_HTML_Attribute(behav_Bits.join(" · ")) + "</div>";
	}
	return html;
}

function get_Quest_Local_Px_Per_M(quest, z_Val)
{
	if(!quest) { return 3.0; }
	let samples = _quest_Local_Scale_Cache.get(quest);
	if(!samples)
	{
		samples = [];
		const cells = Array.isArray(quest.cells) ? quest.cells : [];
		const cmap = new Map();
		for(let i = 0; i < cells.length; i++) { cmap.set(Number(cells[i].id), cells[i]); }
		for(let i = 0; i < cells.length; i++)
		{
			const c = cells[i];
			const nbs = Array.isArray(c.nbrs) ? c.nbrs : [];
			for(let k = 0; k < nbs.length; k++)
			{
				const nb_Id = Number(nbs[k]);
				if(nb_Id <= Number(c.id)) { continue; }
				const nb = cmap.get(nb_Id);
				if(!nb || Math.abs(Number(nb.z) - Number(c.z)) > 6.5) { continue; }
				const d_XY = Math.hypot(Number(nb.x) - Number(c.x), Number(nb.y) - Number(c.y));
				const d_UV = Math.hypot(Number(nb.u) - Number(c.u), Number(nb.v) - Number(c.v));
				if(d_XY >= 4.0 && d_XY <= 38.0 && d_UV >= 6.0 && d_UV <= 190.0)
				{
					samples.push({ z: (Number(c.z) + Number(nb.z)) * 0.5, s: d_UV / d_XY });
				}
			}
		}
		_quest_Local_Scale_Cache.set(quest, samples);
	}
	if(samples.length > 0)
	{
		const z_Num = Number(z_Val);
		let band = Number.isFinite(z_Num)
			? samples.filter(it => Math.abs(it.z - z_Num) <= 14.0).map(it => it.s)
			: [];
		if(band.length < 3) { band = samples.map(it => it.s); }
		band.sort((a, b) => a - b);
		const med = band[Math.floor(band.length * 0.5)];
		if(Number.isFinite(med) && med > 0.3) { return Math.max(0.6, Math.min(12.0, med)); }
	}
	const fallback = Number(quest.px_Per_M || quest.scale || 3.0);
	return Math.max(0.6, Math.min(12.0, Number.isFinite(fallback) && fallback > 0.3 ? fallback : 3.0));
}

function show_Quest_Hover_Aggro_Ring(u, v, radius_Px, kind, label_Txt, extra_Ring_Px = 0)
{
	const g = document.getElementById("qm_Hover_Aggro_Overlay");
	if(!g) { return; }
	const nu = Number(u), nv = Number(v);
	const r_Px = Math.max(10, Math.min(150, Number(radius_Px || 24)));
	if(!Number.isFinite(nu) || !Number.isFinite(nv)) { g.innerHTML = ""; return; }
	const is_Room = (kind === "room");
	const stroke_Col = is_Room ? "#f59e0b" : (kind === "pack" ? "#f97316" : "#ef4444");
	const fill_Col = is_Room ? "rgba(245,158,11,0.11)" : "rgba(239,68,68,0.10)";
	let html = "";
	if(extra_Ring_Px > r_Px + 3)
	{
		const er_Px = Math.min(165, Number(extra_Ring_Px));
		html += "<circle cx = \"" + nu.toFixed(1) + "\" cy = \"" + nv.toFixed(1) + "\" r = \"" + er_Px.toFixed(1) + "\" fill = \"rgba(239,68,68,0.05)\" stroke = \"rgba(248,113,113,0.48)\" stroke-width = \"1.2\" stroke-dasharray = \"3 4\"/>";
	}
	html += "<circle cx = \"" + nu.toFixed(1) + "\" cy = \"" + nv.toFixed(1) + "\" r = \"" + r_Px.toFixed(1) + "\" fill = \"" + fill_Col + "\" stroke = \"" + stroke_Col + "\" stroke-width = \"1.6\" stroke-dasharray = \"5 3.5\"/>";
	if(label_Txt)
	{
		const txt = escape_HTML_Attribute(label_Txt);
		const pw = Math.max(54, label_Txt.length * 4.7 + 12);
		const ly = nv - r_Px - 8;
		html += "<rect x = \"" + (nu - pw * 0.5).toFixed(1) + "\" y = \"" + (ly - 8.5).toFixed(1) + "\" width = \"" + pw.toFixed(1) + "\" height = \"14\" rx = \"7\" fill = \"rgba(15,23,42,0.92)\" stroke = \"" + stroke_Col + "\" stroke-width = \"1\"/>"
			+ "<text x = \"" + nu.toFixed(1) + "\" y = \"" + (ly + 1.5).toFixed(1) + "\" text-anchor = \"middle\" font-size = \"7.6\" font-weight = \"800\" fill = \"#fef3c7\">" + txt + "</text>";
	}
	g.innerHTML = html;
}

function hide_Quest_Hover_Aggro_Ring()
{
	const g = document.getElementById("qm_Hover_Aggro_Overlay");
	if(g) { g.innerHTML = ""; }
}

function compute_Quest_Route_Enemy_Engagement(quest, steps, routed_Cell_Set, cell_Map, visited_Node_Ids, node_By_Id, opts, total_Travel_Sec_Base)
{
	const el = (quest && quest.enemy_Layer) ? quest.enemy_Layer : null;
	if(!el) { return null; }
	const exact_Arr = Array.isArray(el.exact) ? el.exact : [];
	const room_Arr = Array.isArray(el.rooms) ? el.rooms : [];
	const unloc = (el.unlocalized && typeof el.unlocalized === "object") ? el.unlocalized : { cnt: 0 };

	const da_Disabled = Boolean((el.da && el.da.disabled) || (quest.encounter_Summary && quest.encounter_Summary.da_Disabled));
	const da_Thresholds = (el.da && Array.isArray(el.da.thresholds) && el.da.thresholds.length >= 4)
		? el.da.thresholds.slice(0, 4).map(Number)
		: ((quest.encounter_Summary && Array.isArray(quest.encounter_Summary.da_Thresholds) && quest.encounter_Summary.da_Thresholds.length >= 4)
			? quest.encounter_Summary.da_Thresholds.slice(0, 4).map(Number)
			: [12, 16, 20, 24]);

	const exact_By_Id = new Map();
	const room_By_Id = new Map();
	const pack_Prob_Sum = new Map();
	const pack_Prob_W = new Map();

	if(!Array.isArray(steps) || steps.length === 0 || routed_Cell_Set.size === 0)
	{
		return {
			traversed_Area_Frac: 0,
			exact_Engaged: 0,
			room_Engaged: 0,
			unloc_Expected: 0,
			total_Expected_Engaged: 0,
			active_Chasers: 0,
			speedrun_Peak_Chasers: 0,
			da_Disabled: da_Disabled,
			da_Thresholds: da_Thresholds,
			da_Level: "None",
			da_Travel_Penalty_Sec: 0,
			en_Route_Combat_Sec: 0,
			unloc_Combat_Sec: 0,
			exact_By_Id: exact_By_Id,
			room_By_Id: room_By_Id,
			pack_Prob_Map: new Map()
		};
	}

	// 1. Build 3D route polyline from NavMesh world points (fallback to traversed cell centers)
	const route_Pts = [];
	for(let s = 0; s < steps.length; s++)
	{
		const st = steps[s];
		if(Array.isArray(st.nav_Pts) && st.nav_Pts.length > 0)
		{
			for(let k = 0; k < st.nav_Pts.length; k++)
			{
				const pt = st.nav_Pts[k];
				if(!Number.isFinite(Number(pt.x)) || !Number.isFinite(Number(pt.y))) { continue; }
				const prev = route_Pts.length > 0 ? route_Pts[route_Pts.length - 1] : null;
				if(!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 1.5 || Math.abs(pt.z - prev.z) >= 1.5)
				{
					route_Pts.push({ x: Number(pt.x), y: Number(pt.y), z: Number(pt.z || 0) });
				}
			}
		}
		else if(Array.isArray(st.path_Cells))
		{
			for(let k = 0; k < st.path_Cells.length; k++)
			{
				const c = cell_Map.get(Number(st.path_Cells[k]));
				if(c) { route_Pts.push({ x: Number(c.x), y: Number(c.y), z: Number(c.z || 0) }); }
			}
		}
	}

	const min_Dist_To_Route_M = (px, py, pz) =>
	{
		if(route_Pts.length === 0) { return 999; }
		let best = 999;
		for(let i = 0; i < route_Pts.length; i++)
		{
			const a = route_Pts[i];
			const b = (i + 1 < route_Pts.length) ? route_Pts[i + 1] : a;
			const z_Mid = (a.z + b.z) * 0.5;
			if(Math.abs(z_Mid - pz) > 6.8 && Math.abs(a.z - pz) > 6.8 && Math.abs(b.z - pz) > 6.8) { continue; }
			const dx = b.x - a.x;
			const dy = b.y - a.y;
			const len2 = dx * dx + dy * dy;
			let d = 999;
			if(len2 < 0.01)
			{
				d = Math.hypot(px - a.x, py - a.y);
			}
			else
			{
				const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len2));
				d = Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
			}
			if(d < best) { best = d; if(best <= 0.5) { return best; } }
		}
		return best;
	};

	// 2. Wall-aware 0/1/2-hop cell distance map from routed cells (prevents seeing through solid dungeon walls)
	const cell_Hop_Map = new Map();
	const hop0_List = [];
	routed_Cell_Set.forEach(cid =>
	{
		const ncid = Number(cid);
		cell_Hop_Map.set(ncid, 0);
		hop0_List.push(ncid);
	});
	const hop1_List = [];
	for(let i = 0; i < hop0_List.length; i++)
	{
		const c = cell_Map.get(hop0_List[i]);
		if(!c || !Array.isArray(c.nbrs)) { continue; }
		for(let k = 0; k < c.nbrs.length; k++)
		{
			const nb = Number(c.nbrs[k]);
			if(!cell_Hop_Map.has(nb))
			{
				cell_Hop_Map.set(nb, 1);
				hop1_List.push(nb);
			}
		}
	}
	for(let i = 0; i < hop1_List.length; i++)
	{
		const c = cell_Map.get(hop1_List[i]);
		if(!c || !Array.isArray(c.nbrs)) { continue; }
		for(let k = 0; k < c.nbrs.length; k++)
		{
			const nb = Number(c.nbrs[k]);
			if(!cell_Hop_Map.has(nb)) { cell_Hop_Map.set(nb, 2); }
		}
	}

	const total_Cells = Math.max(1, Array.isArray(quest.cells) ? quest.cells.length : 1);
	const traversed_Area_Frac = Math.min(1.0, Math.max(0.08, (routed_Cell_Set.size + hop1_List.length * 0.35) / total_Cells));

	// 3. Collect combat positions already paid via explicit visited route steps (avoid double-counting)
	const paid_Combat_Pts = [];
	const visited_Pack_Ids = new Set();
	visited_Node_Ids.forEach(nid =>
	{
		const n = node_By_Id.get(nid);
		if(!n) { return; }
		if(n.type === "encounter") { visited_Pack_Ids.add(n.id); }
		if(n.type === "kill_boss" || n.type === "clear_gate_encounter" || n.type === "encounter" || (n.type === "optional" && Number(n.combat_Sec || 0) > 0))
		{
			const nc = cell_Map.get(Number(n.cell));
			if(nc) { paid_Combat_Pts.push({ x: Number(nc.x), y: Number(nc.y), z: Number(nc.z || 0) }); }
		}
	});
	const is_Already_Paid = (px, py, pz, pk_Id) =>
	{
		if(pk_Id && visited_Pack_Ids.has(pk_Id)) { return true; }
		for(let i = 0; i < paid_Combat_Pts.length; i++)
		{
			const pt = paid_Combat_Pts[i];
			if(Math.abs(pt.z - pz) <= 5.5 && Math.hypot(pt.x - px, pt.y - py) <= 8.0) { return true; }
		}
		return false;
	};

	const chaser_Weight_For_Perc = (p, is_Group = false, cnt = 1) =>
	{
		const obj = (p && typeof p === "object") ? p : {};
		if(is_Group)
		{
			const n = Math.max(1, Number(cnt || 1));
			const tu_F = Math.min(1, Number(obj.tu || 0) / n);
			const sl_F = Math.min(1, Number(obj.sl || 0) / n);
			const mob_F = Math.max(0, 1 - tu_F - sl_F);
			const leash_M = Number(obj.ld) === -1 ? 1.0 : (Number(obj.ld || 0) > 0 && Number(obj.ld) <= 35 ? 0.45 : 0.68);
			return {
				std: mob_F * leash_M + tu_F * 0.12 + sl_F * 0.20,
				is_Long_Leash: Number(obj.ld) === -1
			};
		}
		if(obj.tu) { return { std: 0.12, is_Long_Leash: false }; }
		if(obj.sl) { return { std: 0.20, is_Long_Leash: false }; }
		if(Number(obj.ld) === -1) { return { std: 1.0, is_Long_Leash: true }; }
		if(Number(obj.ld || 0) > 0 && Number(obj.ld) <= 35) { return { std: 0.45, is_Long_Leash: false }; }
		return { std: 0.68, is_Long_Leash: false };
	};

	// 4. Score Tier 1: Exact-localized enemies & bosses (geometric aggro + wall-aware hop gate)
	const exact_States = [];
	for(let i = 0; i < exact_Arr.length; i++)
	{
		const ex = exact_Arr[i];
		const agg = get_Enemy_Aggro_Radius_M(ex.p, false, 1);
		const hop = cell_Hop_Map.has(Number(ex.c)) ? cell_Hop_Map.get(Number(ex.c)) : 99;
		const d_M = min_Dist_To_Route_M(Number(ex.x), Number(ex.y), Number(ex.z));
		const paid = is_Already_Paid(Number(ex.x), Number(ex.y), Number(ex.z), ex.pk);
		let prob = 0;
		if(paid)
		{
			prob = 1.0;
		}
		else if(hop <= 2)
		{
			if(agg.is_Manual)
			{
				if(hop === 0 && d_M <= 9.5) { prob = 0.85; }
				else if(hop === 1 && d_M <= 6.5) { prob = 0.35; }
			}
			else
			{
				const r_Eff = agg.radius_M * (hop === 0 ? 1.0 : (hop === 1 ? 0.84 : 0.58));
				if(d_M <= r_Eff * 0.72) { prob = 1.0; }
				else if(d_M <= r_Eff * 1.15)
				{
					prob = Math.max(0.12, 1.0 - ((d_M - r_Eff * 0.72) / Math.max(1, r_Eff * 0.43)) * 0.85);
				}
			}
			if(ex.op && opts.route_Mode !== "full" && hop > 0) { prob *= 0.45; }
		}
		const st_Obj = {
			ex: ex,
			prob: Number(prob.toFixed(2)),
			dist_M: Number(d_M.toFixed(1)),
			aggro_M: agg.radius_M,
			hop: hop,
			social_Pulled: false,
			already_Paid: paid
		};
		exact_States.push(st_Obj);
		exact_By_Id.set(ex.id, st_Obj);
	}

	// Social neighbor pull pass (TriggerFriendsToEnter or shared pack within 13m)
	for(let i = 0; i < exact_States.length; i++)
	{
		const src = exact_States[i];
		if(src.prob < 0.65) { continue; }
		const has_Tf = Boolean(src.ex.p && src.ex.p.tf);
		for(let j = 0; j < exact_States.length; j++)
		{
			if(i === j) { continue; }
			const dst = exact_States[j];
			if(dst.prob >= src.prob * 0.85) { continue; }
			const same_Pk = Boolean(src.ex.pk && dst.ex.pk && src.ex.pk === dst.ex.pk);
			if(!has_Tf && !same_Pk) { continue; }
			if(dst.hop > 2 && !same_Pk) { continue; }
			if(Math.abs(Number(src.ex.z) - Number(dst.ex.z)) > 5.0) { continue; }
			const d_Pair = Math.hypot(Number(src.ex.x) - Number(dst.ex.x), Number(src.ex.y) - Number(dst.ex.y));
			if(d_Pair <= (has_Tf ? 15.0 : 12.0))
			{
				dst.prob = Number(Math.max(dst.prob, src.prob * 0.85).toFixed(2));
				dst.social_Pulled = true;
			}
		}
	}

	let exact_Engaged = 0;
	let std_Chaser_Pool = 0;
	let long_Leash_Chasers = 0;
	for(let i = 0; i < exact_States.length; i++)
	{
		const s = exact_States[i];
		exact_Engaged += s.prob;
		if(s.ex.pk)
		{
			pack_Prob_Sum.set(s.ex.pk, (pack_Prob_Sum.get(s.ex.pk) || 0) + s.prob);
			pack_Prob_W.set(s.ex.pk, (pack_Prob_W.get(s.ex.pk) || 0) + 1);
		}
		if(!s.already_Paid && s.prob > 0.05)
		{
			const cw = chaser_Weight_For_Perc(s.ex.p, false, 1);
			if(cw.is_Long_Leash) { long_Leash_Chasers += s.prob * cw.std; }
			else { std_Chaser_Pool += s.prob * cw.std; }
		}
	}

	// 5. Score Tier 2: Room conglomerates (soft Gaussian engagement over uncertainty radius + aggro)
	let room_Engaged = 0;
	for(let i = 0; i < room_Arr.length; i++)
	{
		const rm = room_Arr[i];
		const rm_Cnt = Math.max(1, Number(rm.cnt || 1));
		const agg = get_Enemy_Aggro_Radius_M(rm.p, true, rm_Cnt);
		const hop = cell_Hop_Map.has(Number(rm.c)) ? cell_Hop_Map.get(Number(rm.c)) : 99;
		const d_M = min_Dist_To_Route_M(Number(rm.x), Number(rm.y), Number(rm.z));
		const u_Rad = Math.max(8, Number(rm.rad || 13));
		const r_Eff = Math.hypot(u_Rad, agg.radius_M * 0.74);
		const paid = is_Already_Paid(Number(rm.x), Number(rm.y), Number(rm.z), rm.pk);
		let prob = 0;
		if(paid)
		{
			prob = 1.0;
		}
		else if(hop <= 2)
		{
			const hop_Mult = hop === 0 ? 1.0 : (hop === 1 ? 0.80 : 0.45);
			prob = Math.exp(-0.5 * Math.pow(d_M / Math.max(6, r_Eff * 0.78), 2)) * hop_Mult;
			if(hop === 0 && d_M <= u_Rad * 0.75) { prob = Math.max(prob, 0.85); }
			if(prob < 0.08) { prob = 0; }
			if(rm.op && opts.route_Mode !== "full" && hop > 0) { prob *= 0.35; }
		}
		const exp_Cnt = rm_Cnt * prob;
		room_Engaged += exp_Cnt;
		room_By_Id.set(rm.id, {
			prob: Number(prob.toFixed(2)),
			expected_Cnt: Number(exp_Cnt.toFixed(1)),
			dist_M: Number(d_M.toFixed(1)),
			aggro_M: agg.radius_M,
			eff_Radius_M: Number(r_Eff.toFixed(1)),
			hop: hop,
			already_Paid: paid
		});
		if(rm.pk)
		{
			pack_Prob_Sum.set(rm.pk, (pack_Prob_Sum.get(rm.pk) || 0) + exp_Cnt);
			pack_Prob_W.set(rm.pk, (pack_Prob_W.get(rm.pk) || 0) + rm_Cnt);
		}
		if(!paid && exp_Cnt > 0.1)
		{
			const cw = chaser_Weight_For_Perc(rm.p, true, rm_Cnt);
			if(cw.is_Long_Leash) { long_Leash_Chasers += exp_Cnt * cw.std; }
			else { std_Chaser_Pool += exp_Cnt * cw.std; }
		}
	}

	// 6. Score Tier 3: Unlocalized quest enemies (traversed dungeon floor expectation)
	const unloc_Cnt = Math.max(0, Number(unloc.cnt || 0));
	const unloc_Mode_Mult = opts.route_Mode === "full" ? 0.90 : (opts.route_Mode === "speedrun" ? 0.48 : 0.62);
	const unloc_Expected = unloc_Cnt * traversed_Area_Frac * unloc_Mode_Mult;
	if(unloc_Expected > 0.1 && unloc_Cnt > 0)
	{
		const u_Tu_F = Math.min(1, Number(unloc.turret_Cnt || 0) / unloc_Cnt);
		const u_Sl_F = Math.min(1, Number(unloc.asleep_Cnt || 0) / unloc_Cnt);
		const u_Ll_F = Math.min(1, Number(unloc.long_Leash_Cnt || 0) / unloc_Cnt);
		const u_Mob_F = Math.max(0, 1 - u_Tu_F - u_Sl_F);
		long_Leash_Chasers += unloc_Expected * u_Mob_F * u_Ll_F;
		std_Chaser_Pool += unloc_Expected * (u_Mob_F * (1 - u_Ll_F) * 0.68 + u_Tu_F * 0.12 + u_Sl_F * 0.20);
	}

	// 7. Pack engagement probabilities + en-route combat seconds (non-double-counted)
	const pack_Prob_Map = new Map();
	pack_Prob_Sum.forEach((s_Val, pk_Id) =>
	{
		const w = Math.max(1, pack_Prob_W.get(pk_Id) || 1);
		pack_Prob_Map.set(pk_Id, Math.max(0, Math.min(1, s_Val / w)));
	});

	let en_Route_Combat_Sec = 0;
	const unloc_Kill_Frac = opts.route_Mode === "speedrun" ? 0.20 : (opts.route_Mode === "full" ? 0.90 : 0.62);
	let unloc_Combat_Sec = 0;
	if(unloc_Expected >= 0.5)
	{
		const unloc_Base_Sec = (unloc_Expected / 5.0) * 6.5 * unloc_Kill_Frac;
		const scaled_U = (unloc_Base_Sec > 0 && typeof scale_Quest_Encounter_Combat_Sec === "function")
			? scale_Quest_Encounter_Combat_Sec(unloc_Base_Sec, null, quest)
			: Math.round(unloc_Base_Sec);
		unloc_Combat_Sec = Math.max(0, Math.round(scaled_U));
		en_Route_Combat_Sec += unloc_Combat_Sec;
	}

	// 8. Dungeon Alert (DA) active trailing chasers vs quest thresholds
	const window_Frac = Math.min(1.0, 16 / Math.max(12, routed_Cell_Set.size));
	const speedrun_Peak_Chasers = Math.round(long_Leash_Chasers + std_Chaser_Pool * window_Frac);
	const mode_Skip_Factor = opts.route_Mode === "speedrun" ? 1.0 : (opts.route_Mode === "auto" ? 0.24 : 0.10);
	const active_Chasers = Math.round(speedrun_Peak_Chasers * mode_Skip_Factor);

	let da_Level = "None";
	if(!da_Disabled)
	{
		const tG = Number(da_Thresholds[0] || 12);
		const tY = Number(da_Thresholds[1] || 16);
		const tO = Number(da_Thresholds[2] || 20);
		const tR = Number(da_Thresholds[3] || 24);
		if(tR < 500 && active_Chasers >= tR) { da_Level = "Red"; }
		else if(tO < 500 && active_Chasers >= tO) { da_Level = "Orange"; }
		else if(tY < 500 && active_Chasers >= tY) { da_Level = "Yellow"; }
		else if(tG < 500 && active_Chasers >= tG) { da_Level = "Green"; }
	}

	let da_Travel_Penalty_Sec = 0;
	if(opts.route_Mode === "speedrun" && !da_Disabled)
	{
		const base_T = Math.max(30, Number(total_Travel_Sec_Base || 60));
		if(da_Level === "Yellow") { da_Travel_Penalty_Sec = Math.max(4, Math.round(base_T * 0.06)); }
		else if(da_Level === "Orange") { da_Travel_Penalty_Sec = Math.max(12, Math.round(base_T * 0.16)) + 8; }
		else if(da_Level === "Red") { da_Travel_Penalty_Sec = Math.max(24, Math.round(base_T * 0.32)) + 18; }
	}

	return {
		traversed_Area_Frac: Number(traversed_Area_Frac.toFixed(3)),
		exact_Engaged: Number(exact_Engaged.toFixed(1)),
		room_Engaged: Number(room_Engaged.toFixed(1)),
		unloc_Expected: Number(unloc_Expected.toFixed(1)),
		total_Expected_Engaged: Number((exact_Engaged + room_Engaged + unloc_Expected).toFixed(1)),
		active_Chasers: active_Chasers,
		speedrun_Peak_Chasers: speedrun_Peak_Chasers,
		da_Disabled: da_Disabled,
		da_Thresholds: da_Thresholds,
		da_Level: da_Level,
		da_Travel_Penalty_Sec: da_Travel_Penalty_Sec,
		en_Route_Combat_Sec: en_Route_Combat_Sec,
		unloc_Combat_Sec: unloc_Combat_Sec,
		exact_By_Id: exact_By_Id,
		room_By_Id: room_By_Id,
		pack_Prob_Map: pack_Prob_Map
	};
}

let active_Quest_Interior_Floor_Id = "all";
let active_Quest_Interior_Floor_Quest_Id = "";
let active_Quest_Live_Tier_Pref = {}; // { [quest_Name]: tier_Idx }
let quest_Interior_Pit_Schematic_Active = true; // Default to Pit's specialized 5-tier Vertical Schematic when opening The Pit
let quest_Interior_SC_Schematic_Active = true;  // Default to Shadow Crypt's specialized Chromatic Topology Map when opening The Shadow Crypt
let quest_Interior_SC_Mode = "solo";            // "solo" (1 Free Death's Door) | "duo" (G1 + G2 parallel split)
let quest_Interior_Blocked_Walls = {};          // { [quest_Key]: { [wall_Id]: true } }

function get_Quest_Blocked_Walls_Map(quest_Key)
{
	if(!quest_Key || !quest_Interior_Blocked_Walls[quest_Key] || typeof quest_Interior_Blocked_Walls[quest_Key] !== "object") { return {}; }
	return quest_Interior_Blocked_Walls[quest_Key];
}

function toggle_Quest_Random_Wall(quest_Key, wall_Id, force_Blocked)
{
	if(!quest_Key || !wall_Id) { return; }
	if(!quest_Interior_Blocked_Walls[quest_Key]) { quest_Interior_Blocked_Walls[quest_Key] = {}; }
	const map = quest_Interior_Blocked_Walls[quest_Key];
	const next_Blocked = (typeof force_Blocked === "boolean") ? force_Blocked : !Boolean(map[wall_Id]);
	if(next_Blocked) { map[wall_Id] = true; }
	else { delete map[wall_Id]; }
	if(Object.keys(map).length === 0) { delete quest_Interior_Blocked_Walls[quest_Key]; }
	invalidate_Quest_Interior_Route_Cache(quest_Key);
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message(next_Blocked ? "🚫 Marked random wall BLOCKED — rerouting around corridor!" : "🧱 Marked passage OPEN — route recalculated.", 2200);
	}
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
}

function clear_Quest_Random_Walls(quest_Key)
{
	delete quest_Interior_Blocked_Walls[quest_Key];
	invalidate_Quest_Interior_Route_Cache(quest_Key);
	if(typeof show_Toast_Message === "function") { show_Toast_Message("Cleared all blocked random walls.", 1800); }
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
}

function get_Quest_Floor_Display_Label(quest, fl)
{
	if(!fl) { return ""; }
	if(quest && quest.floor_Labels_Override && quest.floor_Labels_Override[fl.id])
	{
		return String(quest.floor_Labels_Override[fl.id]);
	}
	return String(fl.label || fl.id);
}

function set_Shadow_Crypt_Route_Mode(mode_Str)
{
	quest_Interior_SC_Mode = (mode_Str === "duo") ? "duo" : "solo";
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
}

function jump_SC_Schematic_To_Floor(floor_Id)
{
	quest_Interior_SC_Schematic_Active = false;
	const quest = (typeof DDO_QUEST_INTERIOR_DATA !== "undefined") ? DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key] : null;
	if(floor_Id && quest && Array.isArray(quest.floors) && quest.floors.some(f => f.id === floor_Id))
	{
		active_Quest_Interior_Floor_Id = floor_Id;
		if(quest.id) { active_Quest_Interior_Floor_Quest_Id = quest.id; }
	}
	else
	{
		active_Quest_Interior_Floor_Id = "all";
	}
	if(typeof reset_Hub_Map_Zoom_Pan === "function") { reset_Hub_Map_Zoom_Pan(); }
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
}

function get_Quest_Forced_Waypoints(quest_Key)
{
	if(!quest_Key || !Array.isArray(quest_Interior_Forced_Waypoints[quest_Key])) { return []; }
	return quest_Interior_Forced_Waypoints[quest_Key];
}

function add_Quest_Forced_Waypoint(quest_Key, wp_Obj)
{
	if(!quest_Key || !wp_Obj) { return null; }
	if(!Array.isArray(quest_Interior_Forced_Waypoints[quest_Key])) { quest_Interior_Forced_Waypoints[quest_Key] = []; }
	const list = quest_Interior_Forced_Waypoints[quest_Key];
	const id = wp_Obj.id || ("fwp_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1000));
	const rec = {
		id: id,
		label: String(wp_Obj.label || ("Forced Point #" + (list.length + 1))).trim(),
		cell: Number(wp_Obj.cell),
		u: Number(Number(wp_Obj.u).toFixed(1)),
		v: Number(Number(wp_Obj.v).toFixed(1)),
		z: Number(Number(wp_Obj.z || 0).toFixed(1)),
		after_Node_Id: String(wp_Obj.after_Node_Id || ""),
		before_Node_Id: String(wp_Obj.before_Node_Id || ""),
		source_Node_Id: String(wp_Obj.source_Node_Id || "")
	};
	list.push(rec);
	invalidate_Quest_Interior_Route_Cache(quest_Key);
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
	return rec;
}

function update_Quest_Forced_Waypoint(quest_Key, wp_Id, patch)
{
	const list = get_Quest_Forced_Waypoints(quest_Key);
	const wp = list.find(w => w.id === wp_Id);
	if(!wp) { return; }
	if(patch && typeof patch === "object")
	{
		if(patch.label !== undefined) { wp.label = String(patch.label || wp.label); }
		if(patch.after_Node_Id !== undefined) { wp.after_Node_Id = String(patch.after_Node_Id || ""); }
		if(patch.before_Node_Id !== undefined) { wp.before_Node_Id = String(patch.before_Node_Id || ""); }
	}
	invalidate_Quest_Interior_Route_Cache(quest_Key);
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
}

function remove_Quest_Forced_Waypoint(quest_Key, wp_Id)
{
	if(!Array.isArray(quest_Interior_Forced_Waypoints[quest_Key])) { return; }
	quest_Interior_Forced_Waypoints[quest_Key] = quest_Interior_Forced_Waypoints[quest_Key].filter(w => w.id !== wp_Id);
	if(quest_Interior_Forced_Waypoints[quest_Key].length === 0) { delete quest_Interior_Forced_Waypoints[quest_Key]; }
	invalidate_Quest_Interior_Route_Cache(quest_Key);
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
}

function clear_Quest_Forced_Waypoints(quest_Key)
{
	delete quest_Interior_Forced_Waypoints[quest_Key];
	invalidate_Quest_Interior_Route_Cache(quest_Key);
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
}

function get_Quest_Skipped_DDoors_Map(quest_Key)
{
	if(!quest_Key || !quest_Interior_Skipped_DDoors[quest_Key] || typeof quest_Interior_Skipped_DDoors[quest_Key] !== "object") { return {}; }
	return quest_Interior_Skipped_DDoors[quest_Key];
}

function toggle_Quest_DDoor_Skip(quest_Key, target_Node_Id, force_Skip)
{
	if(!quest_Key || !target_Node_Id) { return; }
	if(!quest_Interior_Skipped_DDoors[quest_Key]) { quest_Interior_Skipped_DDoors[quest_Key] = {}; }
	const map = quest_Interior_Skipped_DDoors[quest_Key];
	const next_Skip = (typeof force_Skip === "boolean") ? force_Skip : !Boolean(map[target_Node_Id]);
	if(next_Skip)
	{
		// Capture departure/arrival coordinates so we can render an interactive on-map ghost arc to reclaim this DDoor!
		let meta = true;
		const sol = quest_Interior_Last_Solution;
		if(sol && Array.isArray(sol.steps))
		{
			const st = sol.steps.find(s => s && s.used_DDoor && s.node && s.node.id === target_Node_Id);
			if(st)
			{
				const c_Map = new Map();
				if(sol.quest && Array.isArray(sol.quest.cells)) { sol.quest.cells.forEach(c => c_Map.set(Number(c.id), c)); }
				const cf = c_Map.get(Number(st.ddoor_From_Cell));
				const ct = c_Map.get(Number(st.ddoor_To_Cell));
				const x1 = (st.ddoor_From_Pt && Number.isFinite(st.ddoor_From_Pt.u)) ? Number(st.ddoor_From_Pt.u) : (cf ? Number(cf.u) : NaN);
				const y1 = (st.ddoor_From_Pt && Number.isFinite(st.ddoor_From_Pt.v)) ? Number(st.ddoor_From_Pt.v) : (cf ? Number(cf.v) : NaN);
				const x2 = (st.ddoor_To_Pt && Number.isFinite(st.ddoor_To_Pt.u)) ? Number(st.ddoor_To_Pt.u) : (ct ? Number(ct.u) : NaN);
				const y2 = (st.ddoor_To_Pt && Number.isFinite(st.ddoor_To_Pt.v)) ? Number(st.ddoor_To_Pt.v) : (ct ? Number(ct.v) : NaN);
				meta = {
					skipped: true,
					from_U: Number.isFinite(x1) ? x1 : null,
					from_V: Number.isFinite(y1) ? y1 : null,
					to_U: Number.isFinite(x2) ? x2 : null,
					to_V: Number.isFinite(y2) ? y2 : null,
					from_Node_Id: st.ddoor_From_Node_Id || "",
					to_Label: _sanitize_Quest_Display_Label(st.node && st.node.label),
					saved_Sec: Math.round(Number(st.ddoor_Saved_Sec || 0))
				};
			}
		}
		map[target_Node_Id] = meta;
	}
	else
	{
		delete map[target_Node_Id];
	}
	if(Object.keys(map).length === 0) { delete quest_Interior_Skipped_DDoors[quest_Key]; }
	invalidate_Quest_Interior_Route_Cache(quest_Key);
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message(next_Skip ? "Skipped Dimension Door (click ghost arc or '↺ Reclaim DDoor' anytime to restore)." : "Reclaimed Dimension Door on that step!", 2400);
	}
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
}

function clear_Quest_Skipped_DDoors(quest_Key)
{
	delete quest_Interior_Skipped_DDoors[quest_Key];
	invalidate_Quest_Interior_Route_Cache(quest_Key);
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
}

function get_DDoor_Scroll_Weight_Cost()
{
	if(typeof travel_Map_State !== "undefined" && travel_Map_State && travel_Map_State.mobility && travel_Map_State.mobility.ddoor_Scroll_Weight_Cost !== undefined)
	{
		return Math.max(0, Number(travel_Map_State.mobility.ddoor_Scroll_Weight_Cost) || 0);
	}
	const inp = document.getElementById("qm_DDoor_Scroll_Wt_Input");
	if(inp && inp.value !== "") { return Math.max(0, Number(inp.value) || 0); }
	return (typeof DDO_MOBILITY_DEFAULTS !== "undefined" && DDO_MOBILITY_DEFAULTS.ddoor_Scroll_Weight_Cost !== undefined)
		? Number(DDO_MOBILITY_DEFAULTS.ddoor_Scroll_Weight_Cost)
		: 0.50;
}

function set_Quest_DDoor_Option_Inline(field, val)
{
	if(field === "source")
	{
		const el = document.getElementById("qm_DDoor_Select");
		if(el) { el.value = String(val || "none"); }
	}
	else if(field === "caster_speed")
	{
		const el = document.getElementById("qm_Caster_Speed_Select");
		if(el) { el.value = String(val || "standard"); }
	}
	else if(field === "quicken")
	{
		const el = document.getElementById("qm_Quicken_Cb");
		if(el) { el.checked = Boolean(val); }
	}
	else if(field === "scroll_weight")
	{
		const num = Math.max(0, Math.min(50, Number(val) || 0));
		if(typeof travel_Map_State !== "undefined" && travel_Map_State)
		{
			if(!travel_Map_State.mobility) { travel_Map_State.mobility = Object.assign({}, typeof DDO_MOBILITY_DEFAULTS !== "undefined" ? DDO_MOBILITY_DEFAULTS : {}); }
			travel_Map_State.mobility.ddoor_Scroll_Weight_Cost = num;
		}
		const inp = document.getElementById("qm_DDoor_Scroll_Wt_Input");
		if(inp && document.activeElement !== inp) { inp.value = String(num); }
		if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	}
	invalidate_Quest_Interior_Route_Cache(active_Quest_Interior_Key);
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
}

function get_Active_Quest_Variant_Selection(quest_Key, quest)
{
	const out = {};
	const sels = Array.isArray(quest && quest.variant_Selectors) ? quest.variant_Selectors : [];
	const saved = quest_Interior_Variant_State[quest_Key] || {};
	for(let i = 0; i < sels.length; i++)
	{
		const s = sels[i];
		const chosen = saved[s.id] || s.default || (s.options && s.options[0] ? s.options[0].id : "");
		out[s.id] = chosen;
	}
	return out;
}

function select_Quest_Variant_Option(quest_Key, selector_Id, option_Id)
{
	if(!quest_Key || !selector_Id) { return; }
	if(!quest_Interior_Variant_State[quest_Key]) { quest_Interior_Variant_State[quest_Key] = {}; }
	quest_Interior_Variant_State[quest_Key][selector_Id] = String(option_Id || "");
	render_Hub_Map_Tab();
}

function is_Mandatory_Spine_Node(n)
{
	if(!n) { return false; }
	if(n.type === "objective") { return true; }
	if(n.ends_Quest === true) { return true; }
	if(Number(n.order || 0) > 0 && n.type !== "optional" && n.type !== "chest" && n.type !== "collectable" && n.type !== "door" && n.type !== "shrine" && n.type !== "landmark")
	{
		return true;
	}
	return false;
}

const DDO_OPT_RANSACK_CUTOFF_OPTIONS = [
	{ val: -1, label: "No Cutoff",     tip: "Always eligible regardless of optional ransack" },
	{ val: 0,  label: "≤ 0% (5+ runs)",tip: "Auto-disable once optional XP hits 0% (fully ransacked)" },
	{ val: 20, label: "≤ 20% (4+)",    tip: "Auto-disable once optional XP drops to 20% or lower" },
	{ val: 40, label: "≤ 40% (3+)",    tip: "Auto-disable once optional XP drops to 40% or lower" },
	{ val: 60, label: "≤ 60% (2+)",    tip: "Auto-disable once optional XP drops to 60% or lower" },
	{ val: 80, label: "≤ 80% (1+)",    tip: "Run once per life only (auto-disable after 1st completion)" }
];

function normalize_Optional_Override_Record(raw)
{
	if(!raw) { return { mode: "auto", done: false, failed: false, runs: 0, cutoff: 0 }; }
	if(typeof raw === "string")
	{
		if(raw === "done") { return { mode: "auto", done: true, failed: false, runs: 1, cutoff: 0 }; }
		if(raw === "failed") { return { mode: "auto", done: false, failed: true, runs: 0, cutoff: 0 }; }
		return { mode: (raw === "include" || raw === "skip") ? raw : "auto", done: false, failed: false, runs: 0, cutoff: 0 };
	}
	return {
		mode: (raw.mode === "include" || raw.mode === "skip") ? raw.mode : "auto",
		done: Boolean(raw.done),
		failed: Boolean(raw.failed),
		runs: Math.max(0, Math.min(8, Number(raw.runs || 0))),
		cutoff: (raw.cutoff !== undefined && raw.cutoff !== null) ? Number(raw.cutoff) : 0
	};
}

function get_Optional_Ransack_Remaining_Pct(runs)
{
	return Math.max(0, 100 - (Math.max(0, Number(runs || 0)) * 20));
}

function is_Optional_Disabled_By_Ransack(rec)
{
	if(!rec || rec.cutoff < 0) { return false; }
	const rem = get_Optional_Ransack_Remaining_Pct(rec.runs);
	return rem <= rec.cutoff;
}

function get_Quest_Interior_Optional_Overrides(quest_Key)
{
	if(!quest_Interior_Optional_Overrides[quest_Key])
	{
		quest_Interior_Optional_Overrides[quest_Key] = {};
	}
	return quest_Interior_Optional_Overrides[quest_Key];
}

function get_Quest_Optional_Record(quest_Key, opt_Id)
{
	const ov = get_Quest_Interior_Optional_Overrides(quest_Key);
	return normalize_Optional_Override_Record(ov[opt_Id]);
}

function set_Quest_Optional_Record(quest_Key, opt_Id, patch)
{
	const ov = get_Quest_Interior_Optional_Overrides(quest_Key);
	const cur = normalize_Optional_Override_Record(ov[opt_Id]);
	const next = Object.assign({}, cur, patch || {});
	if(next.mode === "auto" && !next.done && !next.failed && next.runs === 0 && next.cutoff === 0)
	{
		delete ov[opt_Id];
	}
	else
	{
		ov[opt_Id] = next;
	}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	render_Hub_Map_Tab();
}

function toggle_Quest_Optional_Completed(quest_Key, opt_Id, checked_Val)
{
	const cur = get_Quest_Optional_Record(quest_Key, opt_Id);
	const next_Done = (typeof checked_Val === "boolean") ? checked_Val : !cur.done;
	const next_Runs = next_Done ? Math.max(cur.runs, 1) : cur.runs;
	set_Quest_Optional_Record(quest_Key, opt_Id, { done: next_Done, failed: next_Done ? false : cur.failed, runs: next_Runs });
}

function toggle_Quest_Optional_Failed(quest_Key, opt_Id, failed_Val)
{
	const cur = get_Quest_Optional_Record(quest_Key, opt_Id);
	const next_Failed = (typeof failed_Val === "boolean") ? failed_Val : !cur.failed;
	set_Quest_Optional_Record(quest_Key, opt_Id, { failed: next_Failed, done: next_Failed ? false : cur.done, mode: next_Failed ? "auto" : cur.mode });
}

function adjust_Quest_Optional_Runs(quest_Key, opt_Id, delta)
{
	const cur = get_Quest_Optional_Record(quest_Key, opt_Id);
	const next_Runs = Math.max(0, Math.min(6, cur.runs + Number(delta || 0)));
	set_Quest_Optional_Record(quest_Key, opt_Id, { runs: next_Runs });
}

function set_Quest_Optional_Ransack_Cutoff(quest_Key, opt_Id, cutoff_Val)
{
	set_Quest_Optional_Record(quest_Key, opt_Id, { cutoff: Number(cutoff_Val) });
}

function set_All_Quest_Optionals_Ransack_Cutoff(quest_Key, cutoff_Val)
{
	const sol = quest_Interior_Last_Solution;
	if(!sol || !Array.isArray(sol.resolved_Optionals)) { return; }
	const ov = get_Quest_Interior_Optional_Overrides(quest_Key);
	const c = Number(cutoff_Val);
	for(let i = 0; i < sol.resolved_Optionals.length; i++)
	{
		const oid = sol.resolved_Optionals[i].opt.id;
		const cur = normalize_Optional_Override_Record(ov[oid]);
		cur.cutoff = c;
		if(cur.mode === "auto" && !cur.done && cur.runs === 0 && cur.cutoff === 0) { delete ov[oid]; }
		else { ov[oid] = cur; }
	}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	render_Hub_Map_Tab();
}

function toggle_Quest_Optionals_Overlay_Minimized(force_State)
{
	quest_Interior_Optionals_Overlay_Minimized = (typeof force_State === "boolean") ? force_State : !quest_Interior_Optionals_Overlay_Minimized;
	render_Hub_Map_Tab();
}

function get_Quest_Interior_Optional_Overrides_For_Save()
{
	const clean = {};
	const keys = Object.keys(quest_Interior_Optional_Overrides || {});
	for(let i = 0; i < keys.length; i++)
	{
		const k = keys[i];
		const m = quest_Interior_Optional_Overrides[k];
		if(m && typeof m === "object" && Object.keys(m).length > 0)
		{
			clean[k] = JSON.parse(JSON.stringify(m));
		}
	}
	return clean;
}

function restore_Quest_Interior_Optional_Overrides_From_Save(saved)
{
	quest_Interior_Optional_Overrides = {};
	if(!saved || typeof saved !== "object") { return; }
	const keys = Object.keys(saved);
	for(let i = 0; i < keys.length; i++)
	{
		const k = keys[i];
		if(saved[k] && typeof saved[k] === "object")
		{
			const norm_Map = {};
			const oids = Object.keys(saved[k]);
			for(let j = 0; j < oids.length; j++)
			{
				norm_Map[oids[j]] = normalize_Optional_Override_Record(saved[k][oids[j]]);
			}
			quest_Interior_Optional_Overrides[k] = norm_Map;
		}
	}
}

function get_Resolved_Quest_Interior_Optionals(quest, val_Info)
{
	if(!quest) { return []; }
	const list = Array.isArray(quest.quest_Optionals) && quest.quest_Optionals.length > 0
		? quest.quest_Optionals
		: [];
	if(list.length > 0) { return list; }
	// Live fallback directly from JSON_Table row if baked list was empty (e.g. apostrophe variant)
	const row = val_Info && val_Info.row ? val_Info.row : null;
	if(!row || !Array.isArray(row.optional_Objectives) || row.optional_Objectives.length === 0) { return []; }
	const nodes = quest.nodes || [];
	const base_XP = Math.max(1, Number(row.base_Experience || 1000));
	return row.optional_Objectives.map((o, idx) =>
	{
		const title = String(o.title || "").trim();
		const xp = Number(o.experience || 0);
		const xp_Pct = Math.round((xp / base_XP) * 100);
		let linked_Id = "";
		for(let i = 0; i < nodes.length; i++)
		{
			if(nodes[i].type === "optional" && nodes[i].opt_Match && title.toLowerCase().includes(String(nodes[i].opt_Match).toLowerCase()))
			{
				linked_Id = nodes[i].id;
				break;
			}
		}
		const m_Num = title.match(/\b(?:slay|kill|defeat|destroy|exterminate|smash|break|clear|rescue|free|collect|find)\s+(\d+)\b/i)
			|| title.match(/\b(\d+)\s+(?:kobold|goblin|orc|trog|spider|ooze|mephit|elemental|skeleton|zombie|sahuagin|undead|guard|bandit|pirate|cultist|rat|dog|wolf|scorpion|crate|barrel|valve|shrine)/i);
		const k_Cnt = m_Num ? Number(m_Num[1]) : 0;
		const is_Multi = k_Cnt >= 2 || /\bnest of spiders|all\s+(?:the\s+)?(?:spiders|kobolds|elementals|mephits|undead|enemies)/i.test(title);
		const common = linked_Id ? (xp_Pct >= 15) : (is_Multi ? (k_Cnt <= 15 || xp_Pct >= 20) : (xp_Pct >= 15));
		return {
			id: "qopt_" + idx,
			title: title,
			xp: xp,
			xp_Pct: xp_Pct,
			multi_Kill: is_Multi,
			node_Id: linked_Id,
			common_Along_Path: common,
			est_Sec: is_Multi ? Math.min(55, Math.max(8, Math.round(k_Cnt * 1.1))) : 14,
			note: linked_Id
				? "Spatial optional pin on map (auto-routed by ΔW/ΔT unless overridden)."
				: (is_Multi
					? (common ? "Multi-kill optional — commonly cleared along the main path (no separate detour pin)." : "Multi-kill optional — typically skipped unless full-clearing.")
					: (common ? "High-value optional — commonly completed." : "Situational optional — toggle to force include or mark done."))
		};
	});
}

function cycle_Quest_Interior_Optional_State(quest_Key, opt_Id, explicit_State)
{
	const cur = get_Quest_Optional_Record(quest_Key, opt_Id);
	if(explicit_State === "done")
	{
		toggle_Quest_Optional_Completed(quest_Key, opt_Id, !cur.done);
		return;
	}
	const order = ["auto", "include", "skip"];
	const next_Mode = explicit_State || order[(order.indexOf(cur.mode) + 1) % order.length];
	set_Quest_Optional_Record(quest_Key, opt_Id, { mode: next_Mode, done: next_Mode === "include" ? false : cur.done });
}

function on_Quest_Map_Optional_Node_Click(ev, quest_Key, node_Id)
{
	if(ev && ev.stopPropagation) { ev.stopPropagation(); }
	if(typeof hub_Map_Zoom_State !== "undefined" && hub_Map_Zoom_State.moved) { return; }
	const sol = quest_Interior_Last_Solution;
	if(!sol) { return; }
	// Find linked optional id, or synthesize a node-level optional override id ("node::" + node_Id)
	let opt_Id = "node::" + node_Id;
	const list = sol.resolved_Optionals || [];
	for(let i = 0; i < list.length; i++)
	{
		if(list[i].opt && list[i].opt.node_Id === node_Id)
		{
			opt_Id = list[i].opt.id;
			break;
		}
	}
	const cur = get_Quest_Optional_Record(quest_Key, opt_Id);
	// Cycle cleanly right on the map pin: Auto -> Force Route -> Completed (✔) -> Force Skip -> Auto
	if(!cur.done && cur.mode === "auto")
	{
		set_Quest_Optional_Record(quest_Key, opt_Id, { mode: "include", done: false });
		if(typeof show_Toast_Message === "function") { show_Toast_Message("Optional node set to ✓ Force Route (overrides weighting)", 1900); }
	}
	else if(!cur.done && cur.mode === "include")
	{
		set_Quest_Optional_Record(quest_Key, opt_Id, { mode: "auto", done: true, runs: Math.max(1, cur.runs) });
		if(typeof show_Toast_Message === "function") { show_Toast_Message("Optional node marked ✔ Completed", 1900); }
	}
	else if(cur.done)
	{
		set_Quest_Optional_Record(quest_Key, opt_Id, { mode: "skip", done: false });
		if(typeof show_Toast_Message === "function") { show_Toast_Message("Optional node set to ✕ Force Skip", 1900); }
	}
	else
	{
		set_Quest_Optional_Record(quest_Key, opt_Id, { mode: "auto", done: false });
		if(typeof show_Toast_Message === "function") { show_Toast_Message("Optional node reset to Auto weighting", 1900); }
	}
}

function reset_Quest_Interior_Optional_Overrides(quest_Key)
{
	delete quest_Interior_Optional_Overrides[quest_Key];
	invalidate_Quest_Interior_Route_Cache(quest_Key);
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	render_Hub_Map_Tab();
}

function get_Quest_Chest_Override_Mode(quest_Key, chest_Id)
{
	if(!quest_Key || !chest_Id) { return "auto"; }
	const ov = quest_Interior_Optional_Overrides[quest_Key];
	if(!ov || !ov["node::" + chest_Id]) { return "auto"; }
	const rec = normalize_Optional_Override_Record(ov["node::" + chest_Id]);
	return (rec.mode === "include" || rec.mode === "skip") ? rec.mode : "auto";
}

function set_Quest_Chest_Override_Mode(quest_Key, chest_Id, mode)
{
	if(!quest_Key || !chest_Id) { return; }
	const clean = (mode === "include" || mode === "skip") ? mode : "auto";
	const ov = get_Quest_Interior_Optional_Overrides(quest_Key);
	const key = "node::" + chest_Id;
	if(clean === "auto")
	{
		delete ov[key];
		if(Object.keys(ov).length === 0) { delete quest_Interior_Optional_Overrides[quest_Key]; }
	}
	else
	{
		ov[key] = normalize_Optional_Override_Record({ mode: clean, done: false, failed: false });
	}
	invalidate_Quest_Interior_Route_Cache(quest_Key);
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof show_Toast_Message === "function")
	{
		const msg = clean === "include"
			? "Chest set to ✓ Force Open (unlock triggers/events routed before chest & before exit)"
			: (clean === "skip" ? "Chest set to ⊘ Force Skip" : "Chest reset to Auto W/T routing");
		show_Toast_Message(msg, 2100);
	}
	render_Hub_Map_Tab();
}

function on_Quest_Map_Chest_Node_Click(ev, quest_Key, chest_Id)
{
	if(ev && ev.stopPropagation) { ev.stopPropagation(); }
	if(typeof hub_Map_Zoom_State !== "undefined" && hub_Map_Zoom_State.moved) { return; }
	const cur = get_Quest_Chest_Override_Mode(quest_Key, chest_Id);
	const next = cur === "auto" ? "include" : (cur === "include" ? "skip" : "auto");
	set_Quest_Chest_Override_Mode(quest_Key, chest_Id, next);
}

function _clamp_Quest_Route_Step(val, total_Steps)
{
	const max_S = Math.max(1, Number(total_Steps || 1));
	const n = Math.round(Number(val));
	if(!Number.isFinite(n)) { return 1; }
	return Math.max(1, Math.min(max_S, n));
}

function _format_Quest_Vis_Range_Preview(lo, hi)
{
	return lo === hi ? ("#" + lo + " only") : ("#" + lo + "–#" + hi);
}

function sync_Quest_Route_Vis_State(quest_Key, total_Steps)
{
	const qk = String(quest_Key || "");
	const max_S = Math.max(0, Number(total_Steps || 0));
	if(quest_Route_Vis_State.quest_Key !== qk)
	{
		quest_Route_Vis_State = {
			quest_Key: qk,
			mode: "all",
			min_Step: max_S > 0 ? 1 : 0,
			max_Step: max_S,
			step_Num: max_S,
			dimmed_Steps: new Set()
		};
		return quest_Route_Vis_State;
	}
	if(!(quest_Route_Vis_State.dimmed_Steps instanceof Set))
	{
		quest_Route_Vis_State.dimmed_Steps = new Set();
	}
	if(max_S === 0)
	{
		quest_Route_Vis_State.mode = "all";
		quest_Route_Vis_State.min_Step = 0;
		quest_Route_Vis_State.max_Step = 0;
		quest_Route_Vis_State.step_Num = 0;
		quest_Route_Vis_State.dimmed_Steps.clear();
		return quest_Route_Vis_State;
	}
	// Normalize legacy "upto" mode into "range" [1, step_Num]
	if(quest_Route_Vis_State.mode === "upto")
	{
		quest_Route_Vis_State.mode = "range";
		quest_Route_Vis_State.min_Step = 1;
		quest_Route_Vis_State.max_Step = _clamp_Quest_Route_Step(quest_Route_Vis_State.step_Num || max_S, max_S);
	}
	if(quest_Route_Vis_State.mode === "only")
	{
		const raw_N = (Number(quest_Route_Vis_State.min_Step) >= 1 && Number(quest_Route_Vis_State.min_Step) === Number(quest_Route_Vis_State.max_Step))
			? quest_Route_Vis_State.min_Step
			: (quest_Route_Vis_State.step_Num || quest_Route_Vis_State.min_Step || 1);
		const n = _clamp_Quest_Route_Step(raw_N, max_S);
		quest_Route_Vis_State.min_Step = n;
		quest_Route_Vis_State.max_Step = n;
		quest_Route_Vis_State.step_Num = n;
	}
	else if(quest_Route_Vis_State.mode === "range")
	{
		let lo = _clamp_Quest_Route_Step(quest_Route_Vis_State.min_Step || 1, max_S);
		let hi = _clamp_Quest_Route_Step(quest_Route_Vis_State.max_Step > 0 ? quest_Route_Vis_State.max_Step : (quest_Route_Vis_State.step_Num || max_S), max_S);
		if(lo > hi) { lo = hi; }
		quest_Route_Vis_State.min_Step = lo;
		quest_Route_Vis_State.max_Step = hi;
		quest_Route_Vis_State.step_Num = hi;
		if(lo === 1 && hi === max_S)
		{
			quest_Route_Vis_State.mode = "all";
		}
	}
	else
	{
		quest_Route_Vis_State.mode = "all";
		quest_Route_Vis_State.min_Step = 1;
		quest_Route_Vis_State.max_Step = max_S;
		quest_Route_Vis_State.step_Num = max_S;
	}
	for(const d of Array.from(quest_Route_Vis_State.dimmed_Steps))
	{
		if(d < 1 || d > max_S) { quest_Route_Vis_State.dimmed_Steps.delete(d); }
	}
	return quest_Route_Vis_State;
}

function is_Quest_Route_Step_Dimmed(step_Num)
{
	const sn = Number(step_Num || 0);
	if(sn <= 0) { return false; }
	if(quest_Route_Vis_State.dimmed_Steps && quest_Route_Vis_State.dimmed_Steps.has(sn)) { return true; }
	if(quest_Route_Vis_State.mode === "only")
	{
		const target_S = Number(quest_Route_Vis_State.min_Step) > 0 ? Number(quest_Route_Vis_State.min_Step) : Number(quest_Route_Vis_State.step_Num || 0);
		return target_S > 0 ? sn !== target_S : false;
	}
	if(quest_Route_Vis_State.mode === "range" || quest_Route_Vis_State.mode === "upto")
	{
		const lo = Number(quest_Route_Vis_State.min_Step) > 0 ? Number(quest_Route_Vis_State.min_Step) : 1;
		const hi = Number(quest_Route_Vis_State.max_Step) > 0 ? Number(quest_Route_Vis_State.max_Step) : Number(quest_Route_Vis_State.step_Num || 0);
		if(hi > 0)
		{
			return sn < lo || sn > hi;
		}
	}
	return false;
}

function has_Active_Quest_Route_Vis_Filter()
{
	return quest_Route_Vis_State.mode !== "all" || (quest_Route_Vis_State.dimmed_Steps && quest_Route_Vis_State.dimmed_Steps.size > 0);
}

function apply_Quest_Route_Visibility_To_DOM()
{
	const sol = quest_Interior_Last_Solution;
	const total_S = (sol && Array.isArray(sol.steps)) ? sol.steps.length : 0;
	const qk = (sol && sol.quest) ? sol.quest.quest_Name : active_Quest_Interior_Key;
	sync_Quest_Route_Vis_State(qk, total_S);
	if(typeof document === "undefined" || typeof document.getElementById !== "function") { return; }
	const mode = quest_Route_Vis_State.mode;
	const cur_Min = total_S > 0 ? (quest_Route_Vis_State.min_Step || 1) : 0;
	const cur_Max = total_S > 0 ? (quest_Route_Vis_State.max_Step || total_S) : 0;
	const svg = document.getElementById("hm_Overlay_SVG");
	if(svg)
	{
		svg.querySelectorAll(".qm_Route_Leg_Group[data-step-num], .qm_DDoor_Arc_Group[data-step-num]").forEach(el =>
		{
			const sn = Number(el.getAttribute("data-step-num") || 0);
			el.classList.toggle("is_QM_Leg_Dimmed", is_Quest_Route_Step_Dimmed(sn));
		});
	}
	const strip = document.getElementById("hm_Route_Order_Strip");
	if(strip)
	{
		strip.querySelectorAll(".qm_Route_Chip[data-step-num]").forEach(ch =>
		{
			const sn = Number(ch.getAttribute("data-step-num") || 0);
			const dimmed = is_Quest_Route_Step_Dimmed(sn);
			const indiv_Dim = quest_Route_Vis_State.dimmed_Steps.has(sn);
			const is_Min_Edge = mode !== "all" && sn === cur_Min;
			const is_Max_Edge = mode !== "all" && sn === cur_Max;
			ch.classList.toggle("is_Dimmed_Step", dimmed);
			ch.classList.toggle("is_Range_Min_Edge", is_Min_Edge);
			ch.classList.toggle("is_Range_Max_Edge", is_Max_Edge);
			ch.classList.toggle("is_Active_Scrub_Step", is_Min_Edge || is_Max_Edge);
			const eye = ch.querySelector(".qm_Chip_Eye_Btn");
			if(eye)
			{
				eye.classList.toggle("is_Eye_Dimmed", indiv_Dim);
				eye.title = indiv_Dim ? ("Restore Segment #" + sn + " opacity") : ("Make Segment #" + sn + " transparent (see & click through overlaps)");
				eye.textContent = indiv_Dim ? "◌" : "👁";
			}
		});
		const bar = strip.querySelector(".qm_Scrubber_Bar");
		if(bar)
		{
			const b_All = bar.querySelector("[data-vis-btn='all']");
			const b_Only = bar.querySelector("[data-vis-btn='only']");
			const in_Min = bar.querySelector("[data-vis-input='min']");
			const in_Max = bar.querySelector("[data-vis-input='max']");
			const sl_Min = bar.querySelector("[data-vis-slider='min']");
			const sl_Max = bar.querySelector("[data-vis-slider='max']");
			const fill = bar.querySelector(".qm_Dual_Range_Fill");
			const lbl = bar.querySelector(".qm_Scrub_Count");
			const rst = bar.querySelector("[data-vis-btn='reset']");
			const max_Attr = String(Math.max(1, total_S));
			const min_Val_Str = String(Math.max(1, Math.min(Math.max(1, total_S), cur_Min || 1)));
			const max_Val_Str = String(Math.max(1, Math.min(Math.max(1, total_S), cur_Max || total_S || 1)));
			const dim_Cnt = quest_Route_Vis_State.dimmed_Steps.size;
			if(b_All) { b_All.classList.toggle("is_Active", mode === "all" && dim_Cnt === 0); }
			if(b_Only) { b_Only.classList.toggle("is_Active", mode === "only"); }
			if(in_Min) { in_Min.max = max_Attr; in_Min.value = min_Val_Str; }
			if(in_Max) { in_Max.max = max_Attr; in_Max.value = max_Val_Str; }
			if(sl_Min)
			{
				sl_Min.max = max_Attr;
				sl_Min.value = min_Val_Str;
				sl_Min.style.zIndex = (total_S > 0 && cur_Min >= total_S) ? "4" : "3";
			}
			if(sl_Max)
			{
				sl_Max.max = max_Attr;
				sl_Max.value = max_Val_Str;
				sl_Max.style.zIndex = (total_S > 0 && cur_Min >= total_S) ? "3" : "4";
			}
			if(fill)
			{
				const denom = Math.max(1, total_S - 1);
				const pct_Min = total_S > 1 ? ((cur_Min - 1) / denom) * 100 : 0;
				const pct_Max = total_S > 1 ? ((cur_Max - 1) / denom) * 100 : 100;
				fill.style.left = pct_Min.toFixed(2) + "%";
				fill.style.width = Math.max(0, pct_Max - pct_Min).toFixed(2) + "%";
			}
			if(lbl)
			{
				const ghost_Bit = dim_Cnt > 0 ? (" · " + dim_Cnt + " ghost") : "";
				lbl.textContent = mode === "all"
					? ("All (1–" + total_S + ")" + ghost_Bit)
					: ((mode === "only" || cur_Min === cur_Max)
						? ("#" + cur_Min + " / " + total_S + ghost_Bit)
						: (cur_Min + "–" + cur_Max + " / " + total_S + ghost_Bit));
			}
			if(rst) { rst.style.display = has_Active_Quest_Route_Vis_Filter() ? "inline-flex" : "none"; }
		}
	}
}

function toggle_Quest_Route_Step_Dim(step_Num, force_Dim)
{
	const sol = quest_Interior_Last_Solution;
	const total_S = (sol && Array.isArray(sol.steps)) ? sol.steps.length : 0;
	sync_Quest_Route_Vis_State((sol && sol.quest) ? sol.quest.quest_Name : active_Quest_Interior_Key, total_S);
	const sn = Number(step_Num || 0);
	if(sn < 1 || sn > total_S) { return; }
	const next_Dim = (typeof force_Dim === "boolean") ? force_Dim : !quest_Route_Vis_State.dimmed_Steps.has(sn);
	if(next_Dim) { quest_Route_Vis_State.dimmed_Steps.add(sn); }
	else { quest_Route_Vis_State.dimmed_Steps.delete(sn); }
	apply_Quest_Route_Visibility_To_DOM();
}

function set_Quest_Route_Vis_Range(min_Step, max_Step)
{
	const sol = quest_Interior_Last_Solution;
	const total_S = (sol && Array.isArray(sol.steps)) ? sol.steps.length : 0;
	if(total_S <= 0) { return; }
	sync_Quest_Route_Vis_State((sol && sol.quest) ? sol.quest.quest_Name : active_Quest_Interior_Key, total_S);
	const a = _clamp_Quest_Route_Step(min_Step, total_S);
	const b = _clamp_Quest_Route_Step(max_Step, total_S);
	const lo = Math.min(a, b);
	const hi = Math.max(a, b);
	quest_Route_Vis_State.min_Step = lo;
	quest_Route_Vis_State.max_Step = hi;
	quest_Route_Vis_State.step_Num = hi;
	quest_Route_Vis_State.mode = (lo === 1 && hi === total_S) ? "all" : "range";
	apply_Quest_Route_Visibility_To_DOM();
}

function set_Quest_Route_Vis_Min(step_Num)
{
	const sol = quest_Interior_Last_Solution;
	const total_S = (sol && Array.isArray(sol.steps)) ? sol.steps.length : 0;
	if(total_S <= 0) { return; }
	sync_Quest_Route_Vis_State((sol && sol.quest) ? sol.quest.quest_Name : active_Quest_Interior_Key, total_S);
	const lo = _clamp_Quest_Route_Step(step_Num, total_S);
	let hi = (quest_Route_Vis_State.mode === "all")
		? total_S
		: _clamp_Quest_Route_Step(quest_Route_Vis_State.max_Step || total_S, total_S);
	if(lo > hi) { hi = lo; }
	quest_Route_Vis_State.min_Step = lo;
	quest_Route_Vis_State.max_Step = hi;
	quest_Route_Vis_State.step_Num = hi;
	quest_Route_Vis_State.mode = (lo === 1 && hi === total_S) ? "all" : "range";
	apply_Quest_Route_Visibility_To_DOM();
}

function set_Quest_Route_Vis_Max(step_Num)
{
	const sol = quest_Interior_Last_Solution;
	const total_S = (sol && Array.isArray(sol.steps)) ? sol.steps.length : 0;
	if(total_S <= 0) { return; }
	sync_Quest_Route_Vis_State((sol && sol.quest) ? sol.quest.quest_Name : active_Quest_Interior_Key, total_S);
	const hi = _clamp_Quest_Route_Step(step_Num, total_S);
	let lo = (quest_Route_Vis_State.mode === "all")
		? 1
		: _clamp_Quest_Route_Step(quest_Route_Vis_State.min_Step || 1, total_S);
	if(hi < lo) { lo = hi; }
	quest_Route_Vis_State.min_Step = lo;
	quest_Route_Vis_State.max_Step = hi;
	quest_Route_Vis_State.step_Num = hi;
	quest_Route_Vis_State.mode = (lo === 1 && hi === total_S) ? "all" : "range";
	apply_Quest_Route_Visibility_To_DOM();
}

function step_Quest_Route_Scrubber_Bound(which, delta)
{
	const sol = quest_Interior_Last_Solution;
	const total_S = (sol && Array.isArray(sol.steps)) ? sol.steps.length : 0;
	if(total_S <= 0) { return; }
	sync_Quest_Route_Vis_State((sol && sol.quest) ? sol.quest.quest_Name : active_Quest_Interior_Key, total_S);
	const d = Number(delta || 0);
	if(d === 0) { return; }
	if(which === "min")
	{
		if(quest_Route_Vis_State.mode === "all")
		{
			if(d > 0) { set_Quest_Route_Vis_Min(Math.min(total_S, 1 + d)); }
			return;
		}
		set_Quest_Route_Vis_Min(quest_Route_Vis_State.min_Step + d);
	}
	else if(which === "max")
	{
		if(quest_Route_Vis_State.mode === "all")
		{
			if(d < 0) { set_Quest_Route_Vis_Max(Math.max(1, total_S + d)); }
			return;
		}
		set_Quest_Route_Vis_Max(quest_Route_Vis_State.max_Step + d);
	}
}

function set_Quest_Route_Vis_Mode(mode, step_Num, max_Step_Opt)
{
	const sol = quest_Interior_Last_Solution;
	const total_S = (sol && Array.isArray(sol.steps)) ? sol.steps.length : 0;
	sync_Quest_Route_Vis_State((sol && sol.quest) ? sol.quest.quest_Name : active_Quest_Interior_Key, total_S);
	if(total_S <= 0) { apply_Quest_Route_Visibility_To_DOM(); return; }
	if(mode === "only")
	{
		const fallback_N = quest_Route_Vis_State.mode === "all" ? 1 : (quest_Route_Vis_State.min_Step || 1);
		const n = _clamp_Quest_Route_Step((step_Num !== undefined && Number(step_Num) >= 1) ? step_Num : fallback_N, total_S);
		quest_Route_Vis_State.mode = "only";
		quest_Route_Vis_State.min_Step = n;
		quest_Route_Vis_State.max_Step = n;
		quest_Route_Vis_State.step_Num = n;
		apply_Quest_Route_Visibility_To_DOM();
		return;
	}
	if(mode === "upto")
	{
		const hi = (step_Num !== undefined && Number(step_Num) >= 1) ? step_Num : (quest_Route_Vis_State.max_Step || total_S);
		set_Quest_Route_Vis_Range(1, hi);
		return;
	}
	if(mode === "range")
	{
		const lo = (step_Num !== undefined && Number(step_Num) >= 1) ? step_Num : (quest_Route_Vis_State.min_Step || 1);
		const hi = (max_Step_Opt !== undefined && Number(max_Step_Opt) >= 1) ? max_Step_Opt : (quest_Route_Vis_State.max_Step || total_S);
		set_Quest_Route_Vis_Range(lo, hi);
		return;
	}
	quest_Route_Vis_State.mode = "all";
	quest_Route_Vis_State.min_Step = 1;
	quest_Route_Vis_State.max_Step = total_S;
	quest_Route_Vis_State.step_Num = total_S;
	apply_Quest_Route_Visibility_To_DOM();
}

function step_Quest_Route_Scrubber(delta)
{
	const sol = quest_Interior_Last_Solution;
	const total_S = (sol && Array.isArray(sol.steps)) ? sol.steps.length : 0;
	if(total_S <= 0) { return; }
	sync_Quest_Route_Vis_State((sol && sol.quest) ? sol.quest.quest_Name : active_Quest_Interior_Key, total_S);
	const d = Number(delta || 0);
	if(d === 0) { return; }
	if(quest_Route_Vis_State.mode === "all")
	{
		if(d < 0) { set_Quest_Route_Vis_Range(1, Math.max(1, total_S - 1)); }
		else { set_Quest_Route_Vis_Range(1, 1); }
		return;
	}
	if(quest_Route_Vis_State.mode === "only")
	{
		const n = _clamp_Quest_Route_Step(quest_Route_Vis_State.min_Step + d, total_S);
		set_Quest_Route_Vis_Mode("only", n);
		return;
	}
	const span = Math.max(0, quest_Route_Vis_State.max_Step - quest_Route_Vis_State.min_Step);
	const max_Lo = Math.max(1, total_S - span);
	const next_Lo = Math.max(1, Math.min(max_Lo, quest_Route_Vis_State.min_Step + d));
	set_Quest_Route_Vis_Range(next_Lo, next_Lo + span);
}

function on_Quest_Route_Chip_Click(ev, step_Num)
{
	if(ev && ev.target && ev.target.closest && ev.target.closest(".qm_Chip_Eye_Btn")) { return; }
	const sol = quest_Interior_Last_Solution;
	const total_S = (sol && Array.isArray(sol.steps)) ? sol.steps.length : 0;
	const sn = Number(step_Num || 0);
	if(sn < 1 || total_S <= 0) { return; }
	sync_Quest_Route_Vis_State((sol && sol.quest) ? sol.quest.quest_Name : active_Quest_Interior_Key, total_S);
	if(ev && ev.shiftKey)
	{
		const cur_Lo = quest_Route_Vis_State.mode === "all" ? 1 : quest_Route_Vis_State.min_Step;
		const cur_Hi = quest_Route_Vis_State.mode === "all" ? total_S : quest_Route_Vis_State.max_Step;
		if(sn < cur_Lo) { set_Quest_Route_Vis_Min(sn); }
		else if(sn > cur_Hi) { set_Quest_Route_Vis_Max(sn); }
		else if((sn - cur_Lo) <= (cur_Hi - sn)) { set_Quest_Route_Vis_Min(sn); }
		else { set_Quest_Route_Vis_Max(sn); }
		return;
	}
	if((quest_Route_Vis_State.mode === "range" && quest_Route_Vis_State.min_Step === 1 && quest_Route_Vis_State.max_Step === sn)
		|| (quest_Route_Vis_State.mode === "only" && quest_Route_Vis_State.min_Step === sn && sn === 1))
	{
		set_Quest_Route_Vis_Mode("all");
	}
	else
	{
		set_Quest_Route_Vis_Range(1, sn);
	}
}

function reset_Quest_Route_Visibility()
{
	const sol = quest_Interior_Last_Solution;
	const total_S = (sol && Array.isArray(sol.steps)) ? sol.steps.length : 0;
	quest_Route_Vis_State.mode = "all";
	quest_Route_Vis_State.min_Step = total_S > 0 ? 1 : 0;
	quest_Route_Vis_State.max_Step = total_S;
	quest_Route_Vis_State.step_Num = total_S;
	if(quest_Route_Vis_State.dimmed_Steps instanceof Set) { quest_Route_Vis_State.dimmed_Steps.clear(); }
	else { quest_Route_Vis_State.dimmed_Steps = new Set(); }
	apply_Quest_Route_Visibility_To_DOM();
}

function _sanitize_Quest_Display_Label(txt)
{
	return String(txt || "").replace(/\s*\[(?:e|en|n|m|f|p|pl|mn|fn|nf|vnf|mp|fp|np)\]\s*/gi, " ").replace(/\s{2,}/g, " ").trim();
}

function is_Multi_Chamber_Quest(quest)
{
	if(!quest) { return false; }
	if(quest.multi_Chamber_Mode === "hub_spoke") { return true; }
	return Array.isArray(quest.floors) && quest.floors.some(f => f && /^pocket_/i.test(String(f.id || "")));
}

function _resolve_Quest_Hub_Key(raw_Hub)
{
	if(!raw_Hub) { return ""; }
	if(typeof has_Mapped_Hub === "function" && has_Mapped_Hub(raw_Hub)) { return raw_Hub; }
	if(typeof DDO_HUB_MAP_DATA !== "undefined" && DDO_HUB_MAP_DATA[raw_Hub]) { return raw_Hub; }
	if(typeof resolve_Target_Map_For_Node === "function")
	{
		const res = resolve_Target_Map_For_Node(raw_Hub, "hub");
		if(res && res.kind === "hub" && res.map_Key) { return res.map_Key; }
	}
	return raw_Hub;
}

function toggle_Pit_Vertical_Schematic(force_State)
{
	const quest = (typeof DDO_QUEST_INTERIOR_DATA !== "undefined") ? DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key] : null;
	if(quest && quest.schematic_Mode === "shadow_crypt_chromatic")
	{
		quest_Interior_SC_Schematic_Active = (typeof force_State === "boolean") ? force_State : !quest_Interior_SC_Schematic_Active;
	}
	else
	{
		quest_Interior_Pit_Schematic_Active = (typeof force_State === "boolean") ? force_State : !quest_Interior_Pit_Schematic_Active;
	}
	if(typeof reset_Hub_Map_Zoom_Pan === "function") { reset_Hub_Map_Zoom_Pan(); }
	render_Hub_Map_Tab();
}

function jump_Pit_Schematic_To_Floor(floor_Id)
{
	quest_Interior_Pit_Schematic_Active = false;
	const quest = (typeof DDO_QUEST_INTERIOR_DATA !== "undefined") ? DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key] : null;
	if(floor_Id)
	{
		let target_Id = floor_Id;
		const fls = (quest && Array.isArray(quest.floors)) ? quest.floors : [];
		const has_Opt = (id) => fls.some(f => f.id === id);
		if(!has_Opt(target_Id))
		{
			const legacy_Map = { L1_top: "f4", L2_furn1: "f3", L3_furn2: "f3", L4_breaker: "f2", L5_abyss: "f1" };
			if(legacy_Map[target_Id] && has_Opt(legacy_Map[target_Id])) { target_Id = legacy_Map[target_Id]; }
			else { target_Id = "all"; }
		}
		active_Quest_Interior_Floor_Id = target_Id;
		if(quest && quest.id) { active_Quest_Interior_Floor_Quest_Id = quest.id; }
	}
	if(typeof reset_Hub_Map_Zoom_Pan === "function") { reset_Hub_Map_Zoom_Pan(); }
	render_Hub_Map_Tab();
}

function get_Available_Quest_Interior_Keys()
{
	if(typeof get_All_Mapped_Quest_Keys === "function")
	{
		return get_All_Mapped_Quest_Keys();
	}
	if(typeof DDO_QUEST_INTERIOR_DATA === "undefined" || !DDO_QUEST_INTERIOR_DATA) { return []; }
	return Object.keys(DDO_QUEST_INTERIOR_DATA);
}

function resolve_Quest_Interior_Key(raw_Name)
{
	if(!raw_Name) { return null; }
	if(typeof resolve_Manifest_Quest_Key === "function")
	{
		return resolve_Manifest_Quest_Key(raw_Name);
	}
	if(typeof DDO_QUEST_INTERIOR_DATA === "undefined") { return null; }
	const raw = String(raw_Name).trim();
	if(DDO_QUEST_INTERIOR_DATA[raw]) { return raw; }
	const norm = raw.toLowerCase().replace(/['’]/g, "").replace(/^the\s+/, "").trim();
	const keys = Object.keys(DDO_QUEST_INTERIOR_DATA);
	for(let i = 0; i < keys.length; i++)
	{
		const k = keys[i];
		const kn = k.toLowerCase().replace(/['’]/g, "").replace(/^the\s+/, "").trim();
		const q = DDO_QUEST_INTERIOR_DATA[k];
		const an = String(q && q.area_Name || "").toLowerCase().replace(/['’]/g, "").replace(/^the\s+/, "").trim();
		if(kn === norm || an === norm) { return k; }
	}
	return null;
}

let quest_Stealth_Prefs = (function()
{
	const def = { enabled: false, skill: 45, speed_Mode: "stealthy_fast", party_Mode: "auto" };
	try
	{
		const raw = localStorage.getItem("ddo_qt_stealth_v1");
		if(raw)
		{
			const p = JSON.parse(raw);
			if(p && typeof p === "object")
			{
				return {
					enabled: Boolean(p.enabled),
					skill: Math.max(0, Math.min(200, Number(p.skill !== undefined ? p.skill : 45))),
					speed_Mode: (p.speed_Mode === "sneak_base" || p.speed_Mode === "shadowdancer") ? p.speed_Mode : "stealthy_fast",
					party_Mode: (p.party_Mode === "solo" || p.party_Mode === "split" || p.party_Mode === "grouped") ? p.party_Mode : "auto"
				};
			}
		}
	}
	catch(e) {}
	return def;
})();

function load_Quest_Stealth_Prefs()
{
	const cb = document.getElementById("qm_Stealth_Mode_Cb");
	const row = document.getElementById("qm_Stealth_Opts_Row");
	const sk = document.getElementById("qm_Stealth_Skill_Input");
	const sp = document.getElementById("qm_Stealth_Speed_Select");
	const pt = document.getElementById("qm_Stealth_Party_Select");
	if(cb) { cb.checked = Boolean(quest_Stealth_Prefs.enabled); }
	if(row) { row.style.display = quest_Stealth_Prefs.enabled ? "inline-flex" : "none"; }
	if(sk) { sk.value = String(quest_Stealth_Prefs.skill); }
	if(sp) { sp.value = String(quest_Stealth_Prefs.speed_Mode); }
	if(pt) { pt.value = String(quest_Stealth_Prefs.party_Mode); }
	return quest_Stealth_Prefs;
}

function on_Quest_Stealth_Option_Changed()
{
	const cb = document.getElementById("qm_Stealth_Mode_Cb");
	const row = document.getElementById("qm_Stealth_Opts_Row");
	const sk = document.getElementById("qm_Stealth_Skill_Input");
	const sp = document.getElementById("qm_Stealth_Speed_Select");
	const pt = document.getElementById("qm_Stealth_Party_Select");
	quest_Stealth_Prefs = {
		enabled: cb ? Boolean(cb.checked) : false,
		skill: sk ? Math.max(0, Math.min(200, Number(sk.value || 45))) : 45,
		speed_Mode: sp ? String(sp.value || "stealthy_fast") : "stealthy_fast",
		party_Mode: pt ? String(pt.value || "auto") : "auto"
	};
	if(row) { row.style.display = quest_Stealth_Prefs.enabled ? "inline-flex" : "none"; }
	try { localStorage.setItem("ddo_qt_stealth_v1", JSON.stringify(quest_Stealth_Prefs)); } catch(e) {}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof invalidate_Quest_Route_Cache === "function") { invalidate_Quest_Route_Cache(); }
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
}

function get_Quest_Interior_UI_Prefs_For_Save()
{
	return {
		enemy_View_Mode: quest_Interior_Enemy_View_Mode,
		stealth: Object.assign({}, quest_Stealth_Prefs)
	};
}

function restore_Quest_Interior_UI_Prefs_From_Save(saved)
{
	if(!saved || typeof saved !== "object") { return; }
	if(saved.enemy_View_Mode === "packs" || saved.enemy_View_Mode === "both" || saved.enemy_View_Mode === "enemies")
	{
		quest_Interior_Enemy_View_Mode = saved.enemy_View_Mode;
	}
	if(saved.stealth && typeof saved.stealth === "object")
	{
		quest_Stealth_Prefs = Object.assign({}, quest_Stealth_Prefs, saved.stealth);
	}
}

function evaluate_Quest_Water_Current_Step(mod, cell_U, cell_V, ux, uy, uz, tx, ty, tz, unlocked_Set, swim_Skill, base_Cur_Tier, cell_Map_Opt)
{
	let cur_Tier = Number(base_Cur_Tier || 0);
	let trigger_Node_Id = "";
	if(mod)
	{
		trigger_Node_Id = String(mod.trigger_Node_Id || "");
		cur_Tier = (trigger_Node_Id && unlocked_Set && unlocked_Set.has(trigger_Node_Id))
			? Number(mod.current_Tier_After !== undefined ? mod.current_Tier_After : 5)
			: Number(mod.current_Tier_Before !== undefined ? mod.current_Tier_Before : cur_Tier);
	}
	if(cur_Tier <= 0 || typeof compute_Flowing_Water_Speed_MPS !== "function")
	{
		return { cur_Tier: cur_Tier, dir_Sign: 1, speed_MPS: 0, blocked: false, trigger_Node_Id: trigger_Node_Id };
	}

	const dz = tz - uz;
	let dir_Sign = 1;
	let resolved_Dir = false;

	// 1. Authoritative ordered flow_Chains (downstream order [source -> ... -> drain])
	if(mod && Array.isArray(mod.flow_Chains) && mod.flow_Chains.length > 0)
	{
		if(!mod._flow_Rank_Map)
		{
			const r_Map = new Map();
			for(let ci = 0; ci < mod.flow_Chains.length; ci++)
			{
				const ch = mod.flow_Chains[ci];
				if(!Array.isArray(ch)) { continue; }
				for(let ri = 0; ri < ch.length; ri++)
				{
					const cid = Number(ch[ri]);
					if(!r_Map.has(cid)) { r_Map.set(cid, []); }
					r_Map.get(cid).push({ chain_Idx: ci, rank: ri });
				}
			}
			mod._flow_Rank_Map = r_Map;
		}
		const rU = mod._flow_Rank_Map.get(Number(cell_U));
		const rV = mod._flow_Rank_Map.get(Number(cell_V));
		if(Number(cell_U) !== Number(cell_V) && rU && rV)
		{
			for(let a = 0; a < rU.length && !resolved_Dir; a++)
			{
				for(let b = 0; b < rV.length; b++)
				{
					if(rU[a].chain_Idx === rV[b].chain_Idx && rU[a].rank !== rV[b].rank)
					{
						dir_Sign = rV[b].rank > rU[a].rank ? 1 : -1;
						resolved_Dir = true;
						break;
					}
				}
			}
		}
		else if(Number(cell_U) === Number(cell_V) && rU && rU.length > 0 && cell_Map_Opt)
		{
			const ch = mod.flow_Chains[rU[0].chain_Idx];
			const rk = rU[0].rank;
			const c_Prev = rk > 0 ? cell_Map_Opt.get(Number(ch[rk - 1])) : null;
			const c_Next = rk + 1 < ch.length ? cell_Map_Opt.get(Number(ch[rk + 1])) : null;
			const c_Cur = cell_Map_Opt.get(Number(cell_U));
			const fx = c_Next && c_Prev ? (c_Next.x - c_Prev.x) : (c_Next && c_Cur ? (c_Next.x - c_Cur.x) : (c_Cur && c_Prev ? (c_Cur.x - c_Prev.x) : 0));
			const fy = c_Next && c_Prev ? (c_Next.y - c_Prev.y) : (c_Next && c_Cur ? (c_Next.y - c_Cur.y) : (c_Cur && c_Prev ? (c_Cur.y - c_Prev.y) : 0));
			const sx = tx - ux, sy = ty - uy;
			const fLen = Math.hypot(fx, fy);
			const sLen = Math.hypot(sx, sy);
			if(fLen > 0.1 && sLen > 0.1 && ((sx * fx + sy * fy) / (fLen * sLen)) >= 0.15)
			{
				dir_Sign = 1;
				resolved_Dir = true;
			}
			else
			{
				// Intra-cell lateral/vertical/seam maneuver around boulders or waterfall steps — never hard-block;
				// inter-cell flow_Chains transitions strictly enforce upstream current blocking.
				return { cur_Tier: 0, dir_Sign: 1, speed_MPS: 0, blocked: false, trigger_Node_Id: trigger_Node_Id };
			}
		}
	}

	// 2. Explicit flow_Vec ([vx, vy] pointing downstream)
	if(!resolved_Dir && mod && Array.isArray(mod.flow_Vec) && mod.flow_Vec.length >= 2)
	{
		const fx = Number(mod.flow_Vec[0] || 0), fy = Number(mod.flow_Vec[1] || 0);
		if((fx * fx + fy * fy) > 0.01)
		{
			dir_Sign = ((tx - ux) * fx + (ty - uy) * fy) >= -0.05 ? 1 : -1;
			resolved_Dir = true;
		}
	}

	// 3. Elevation slope fallback (NEVER origin_P!)
	if(!resolved_Dir)
	{
		if(dz > 0.35) { dir_Sign = -1; }
		else if(dz < -0.35) { dir_Sign = 1; }
		else if(mod && Array.isArray(mod.cells) && mod.cells.length > 1 && cell_Map_Opt)
		{
			const ent_C = cell_Map_Opt.get(Number(mod.entrance_Cell !== undefined ? mod.entrance_Cell : mod.cells[0]));
			if(ent_C)
			{
				const dU = Math.hypot(ux - ent_C.x, uy - ent_C.y);
				const dV = Math.hypot(tx - ent_C.x, ty - ent_C.y);
				dir_Sign = (dV + 0.5 < dU) ? 1 : -1; // toward entrance/drain is downstream
			}
		}
	}

	const speed_MPS = compute_Flowing_Water_Speed_MPS(swim_Skill, cur_Tier, dir_Sign);
	return {
		cur_Tier: cur_Tier,
		dir_Sign: dir_Sign,
		speed_MPS: speed_MPS,
		blocked: speed_MPS <= 0,
		trigger_Node_Id: trigger_Node_Id
	};
}

function get_Quest_Interior_Options_From_UI()
{
	const mode_El = document.getElementById("qm_Route_Mode_Select");
	const ol_El = document.getElementById("qm_Open_Lock_Cb");
	const sr_El = document.getElementById("qm_Search_Cb");
	const rn_El = document.getElementById("qm_Runes_Cb");
	const tr_El = document.getElementById("qm_Traps_Cb");
	const lk_El = document.getElementById("qm_Links_Cb");
	const col_El = document.getElementById("qm_Collectables_Cb");
	const dd_El = document.getElementById("qm_DDoor_Select");
	const cs_El = document.getElementById("qm_Caster_Speed_Select");
	const qk_El = document.getElementById("qm_Quicken_Cb");
	const ls_El = document.getElementById("qm_Longstrider_Cb");
	const st_El = document.getElementById("qm_Stealth_Mode_Cb");
	const sk_El = document.getElementById("qm_Stealth_Skill_Input");
	const sp_El = document.getElementById("qm_Stealth_Speed_Select");
	const pt_El = document.getElementById("qm_Stealth_Party_Select");
	const st_On = st_El ? Boolean(st_El.checked) : Boolean(quest_Stealth_Prefs.enabled);
	const st_Row = document.getElementById("qm_Stealth_Opts_Row");
	if(st_Row) { st_Row.style.display = st_On ? "inline-flex" : "none"; }
	return {
		route_Mode: mode_El ? String(mode_El.value || "auto") : "auto",
		floor_Filter: String(active_Quest_Interior_Floor_Id || "all"),
		has_Open_Lock: ol_El ? Boolean(ol_El.checked) : true,
		has_Search: sr_El ? Boolean(sr_El.checked) : true,
		has_Runes: rn_El ? Boolean(rn_El.checked) : true,
		disarm_Traps: tr_El ? Boolean(tr_El.checked) : false,
		show_Wiring: lk_El ? Boolean(lk_El.checked) : true,
		include_Collectables: col_El ? Boolean(col_El.checked) : true,
		ddoor_Source: dd_El ? String(dd_El.value || "spell") : "spell",
		ddoor_Scroll_Weight_Cost: get_DDoor_Scroll_Weight_Cost(),
		caster_Speed: cs_El ? String(cs_El.value || "standard") : "standard",
		has_Quicken: qk_El ? Boolean(qk_El.checked) : false,
		has_Longstrider: ls_El ? Boolean(ls_El.checked) : true,
		stealth_Mode: st_On,
		stealth_Skill: sk_El ? Math.max(0, Math.min(200, Number(sk_El.value || quest_Stealth_Prefs.skill || 45))) : Number(quest_Stealth_Prefs.skill || 45),
		stealth_Speed_Mode: sp_El ? String(sp_El.value || quest_Stealth_Prefs.speed_Mode || "stealthy_fast") : String(quest_Stealth_Prefs.speed_Mode || "stealthy_fast"),
		stealth_Party_Mode: pt_El ? String(pt_El.value || quest_Stealth_Prefs.party_Mode || "auto") : String(quest_Stealth_Prefs.party_Mode || "auto")
	};
}

function get_Quest_Interior_Physics_Config(opts, quest)
{
	const o = opts || {};
	const mob = (typeof travel_Map_State !== "undefined" && travel_Map_State && travel_Map_State.mobility)
		? travel_Map_State.mobility
		: (typeof DDO_MOBILITY_DEFAULTS !== "undefined" ? DDO_MOBILITY_DEFAULTS : { sustained_Speed_Pct: 130, swim_Skill: 10, feather_Fall: true });
	const base_Run_MPS = (typeof DDO_BASE_RUN_SPEED_MPS !== "undefined" && DDO_BASE_RUN_SPEED_MPS > 0) ? DDO_BASE_RUN_SPEED_MPS : (25000 / 3600);
	const speed_Pct = Math.max(80, Number(o.sustained_Speed_Pct !== undefined ? o.sustained_Speed_Pct : (mob.sustained_Speed_Pct || 130)));
	// Mounts are disabled inside standard quests; use unmounted empirical DDO run speed (6.944 m/s * pct/100) + sprint boost
	const sprint_Bonus = Math.max(0, Number(o.sprint_Boost_Pct !== undefined ? o.sprint_Boost_Pct : (mob.sprint_Boost_Pct || 0))) * (Math.max(0, Number(mob.sprint_Uptime_Pct || 0)) / 100.0);
	const ground_MPS = Math.max(4.0, base_Run_MPS * ((speed_Pct + sprint_Bonus * 0.5) / 100.0));
	const has_Longstrider = o.has_Longstrider !== false;
	const wade_Ratio = (typeof DDO_MOVEMENT_STATES !== "undefined" && DDO_MOVEMENT_STATES.shallow_Wading_Ratio) ? DDO_MOVEMENT_STATES.shallow_Wading_Ratio : (5.0 / 7.0);
	const shallow_Wade_MPS = has_Longstrider ? ground_MPS : Math.max(2.5, ground_MPS * wade_Ratio);
	const swim_Skill = Math.max(0, Number(o.swim_Skill !== undefined ? o.swim_Skill : (mob.swim_Skill || 0)));
	// Exact DDO Swim formula: 1 + (base_Run_MPS * Swim / 100), capped at 30 m/s underwater terminal velocity; Deep Lava applies 0.5x Swim penalty
	const swim_Term = (typeof DDO_MOVEMENT_STATES !== "undefined" && DDO_MOVEMENT_STATES.swim_Terminal_MPS) ? DDO_MOVEMENT_STATES.swim_Terminal_MPS : 30.0;
	const swim_MPS = Math.min(swim_Term, Math.max(1.0, 1.0 + (base_Run_MPS * (swim_Skill / 100.0))));
	const lava_Swim_MPS = Math.max(0.5, swim_MPS * 0.5);
	// Ladder climb speed scales with unmounted movement speed (measured 1.27 m/s base at 100%; mounts cannot climb ladders); jumping grabs ladder face mid-air
	const base_Ladder_MPS = (typeof DDO_BASE_LADDER_CLIMB_MPS !== "undefined" && DDO_BASE_LADDER_CLIMB_MPS > 0) ? DDO_BASE_LADDER_CLIMB_MPS : 1.27;
	const ladder_MPS = Math.max(1.0, base_Ladder_MPS * (speed_Pct / 100.0));
	const step_Up_M = (typeof DDO_STEP_UP_HEIGHT_M !== "undefined") ? DDO_STEP_UP_HEIGHT_M : 0.40;
	const jump_Skill = Math.max(0, Math.min(40, Number(o.jump_Skill !== undefined ? o.jump_Skill : (mob.jump_Skill !== undefined ? mob.jump_Skill : 40))));
	const jump_Apex_M = (typeof get_Jump_Physics_Profile === "function")
		? Number(get_Jump_Physics_Profile(Object.assign({}, mob, { jump_Skill: jump_Skill }), false).direct_Height_M || 3.75)
		: 3.75;

	const q_Name = quest ? String(quest.quest_Name || "") : "";
	const water_Current = (q_Name && typeof DDO_QUEST_WATER_CURRENT_PROFILES !== "undefined" && DDO_QUEST_WATER_CURRENT_PROFILES[q_Name])
		? DDO_QUEST_WATER_CURRENT_PROFILES[q_Name]
		: null;
	const air_Jet = (q_Name && typeof DDO_QUEST_AIR_JET_PROFILES !== "undefined" && DDO_QUEST_AIR_JET_PROFILES[q_Name])
		? DDO_QUEST_AIR_JET_PROFILES[q_Name]
		: null;

	const dd_Prof = (typeof get_Dimension_Door_Profile === "function")
		? get_Dimension_Door_Profile(o.ddoor_Source || "none", o.caster_Speed || "standard", Boolean(o.has_Quicken))
		: { enabled: false, source: "none", cast_Sec: 0, step_In_Sec: 0, total_InBlock_Sec: 0, cross_Block_Load_Sec: 2.5, cooldown_Sec: 0, charges: 0, persistent: false };
	const dd_Check = (quest && typeof is_Quest_Dimension_Door_Allowed === "function")
		? is_Quest_Dimension_Door_Allowed(q_Name, quest)
		: { allowed: true, reason: "" };

	return {
		ground_MPS: ground_MPS,
		shallow_Wade_MPS: shallow_Wade_MPS,
		has_Longstrider: has_Longstrider,
		swim_Skill: swim_Skill,
		swim_MPS: swim_MPS,
		lava_Swim_MPS: lava_Swim_MPS,
		ladder_MPS: ladder_MPS,
		jump_Skill: jump_Skill,
		jump_Apex_M: jump_Apex_M,
		step_Up_M: step_Up_M,
		feather_Fall: mob.feather_Fall !== false,
		water_Current: water_Current,
		air_Jet: air_Jet,
		ddoor: Object.assign({}, dd_Prof, {
			allowed: Boolean(dd_Check.allowed),
			blocked_Reason: dd_Check.reason || ""
		})
	};
}

function get_Quest_Graph_Index(quest)
{
	if(!quest) { return null; }
	if(quest._graph_Idx && quest._graph_Idx.cell_Count === (quest.cells ? quest.cells.length : 0) && quest._graph_Idx.node_Count === (quest.nodes ? quest.nodes.length : 0))
	{
		return quest._graph_Idx;
	}
	const cells = Array.isArray(quest.cells) ? quest.cells : [];
	const N = cells.length;
	const cell_Map = new Map();
	const id_To_Idx = new Map();
	for(let i = 0; i < N; i++)
	{
		const cid = Number(cells[i].id);
		cell_Map.set(cid, cells[i]);
		id_To_Idx.set(cid, i);
	}
	const tp_Edge_Map = new Map();
	const tp_List = Array.isArray(quest.teleport_Links) ? quest.teleport_Links : [];
	for(let i = 0; i < tp_List.length; i++)
	{
		const tp = tp_List[i];
		const a = Number(tp.from_Cell);
		const b = Number(tp.to_Cell);
		tp_Edge_Map.set(a + "|" + b, { link: tp, reverse: false });
		if(!tp.one_Way)
		{
			tp_Edge_Map.set(b + "|" + a, { link: tp, reverse: true });
		}
	}
	const edge_Doors = new Map();
	const node_By_Id = new Map();
	function add_Edge_Door(a_Raw, b_Raw, door_Node)
	{
		const a = Number(a_Raw);
		const b = Number(b_Raw);
		if(!Number.isFinite(a) || !Number.isFinite(b) || a === b) { return; }
		const k1 = a + "|" + b;
		const k2 = b + "|" + a;
		let arr1 = edge_Doors.get(k1);
		if(!arr1) { arr1 = []; edge_Doors.set(k1, arr1); }
		if(arr1.indexOf(door_Node) < 0) { arr1.push(door_Node); }
		let arr2 = edge_Doors.get(k2);
		if(!arr2) { arr2 = []; edge_Doors.set(k2, arr2); }
		if(arr2.indexOf(door_Node) < 0) { arr2.push(door_Node); }
	}
	const nodes = Array.isArray(quest.nodes) ? quest.nodes : [];
	for(let i = 0; i < nodes.length; i++)
	{
		const n = nodes[i];
		node_By_Id.set(n.id, n);
		if(n.type === "door")
		{
			if(Array.isArray(n.edge_Block) && n.edge_Block.length === 2)
			{
				add_Edge_Door(n.edge_Block[0], n.edge_Block[1], n);
			}
			if(Array.isArray(n.edge_Blocks))
			{
				for(let eb = 0; eb < n.edge_Blocks.length; eb++)
				{
					const pair = n.edge_Blocks[eb];
					if(Array.isArray(pair) && pair.length === 2)
					{
						add_Edge_Door(pair[0], pair[1], n);
					}
				}
			}
		}
	}
	// Pre-resolve neighbor index arrays + per-edge door/teleport refs once per quest!
	const adj_Idx = new Array(N);
	const adj_TP = new Array(N);
	const adj_Doors = new Array(N);
	for(let i = 0; i < N; i++)
	{
		const c = cells[i];
		const cid = Number(c.id);
		const raw_Nbrs = c.nbrs || [];
		const idxs = [];
		let tps = null;
		let drs = null;
		for(let k = 0; k < raw_Nbrs.length; k++)
		{
			const nb_Id = Number(raw_Nbrs[k]);
			const nb_Idx = id_To_Idx.get(nb_Id);
			if(nb_Idx === undefined) { continue; }
			const pos = idxs.length;
			idxs.push(nb_Idx);
			const ek = cid + "|" + nb_Id;
			const tp_Rec = tp_Edge_Map.get(ek) || null;
			if(tp_Rec)
			{
				if(!tps) { tps = new Array(raw_Nbrs.length).fill(null); }
				tps[pos] = tp_Rec;
			}
			let step_Doors = null;
			const e_Doors = edge_Doors.get(ek);
			if(e_Doors && e_Doors.length > 0) { step_Doors = e_Doors.slice(); }
			if(tp_Rec && tp_Rec.link && tp_Rec.link.gate_Door_Id)
			{
				const gd = node_By_Id.get(tp_Rec.link.gate_Door_Id);
				if(gd && gd.type === "door")
				{
					if(!step_Doors) { step_Doors = [gd]; }
					else if(step_Doors.indexOf(gd) < 0) { step_Doors.push(gd); }
				}
			}
			if(step_Doors)
			{
				if(!drs) { drs = new Array(raw_Nbrs.length).fill(null); }
				drs[pos] = step_Doors;
			}
		}
		adj_Idx[i] = new Int32Array(idxs);
		adj_TP[i] = tps;
		adj_Doors[i] = drs;
	}
	const built = {
		cells: cells,
		cell_Count: N,
		node_Count: nodes.length,
		cell_Map: cell_Map,
		id_To_Idx: id_To_Idx,
		tp_Edge_Map: tp_Edge_Map,
		edge_Doors: edge_Doors,
		node_By_Id: node_By_Id,
		adj_Idx: adj_Idx,
		adj_TP: adj_TP,
		adj_Doors: adj_Doors
	};
	quest._graph_Idx = built;
	return built;
}

function build_Quest_Cell_Index(quest)
{
	const idx = get_Quest_Graph_Index(quest);
	return idx ? idx.cell_Map : new Map();
}

function is_Quest_Door_Passable(door_Node, unlocked_Set, opts, from_Cell_Id = -1, to_Cell_Id = -1, quest = null)
{
	if(!door_Node || door_Node.type !== "door") { return { pass: true, cost_Sec: 0, via: "" }; }
	if(opts && opts._ignore_Maze_Valve_Gates && door_Node.maze_Valve_Gate) { return { pass: true, cost_Sec: 0, via: "dynamic pivot geometry" }; }
	if(unlocked_Set.has(door_Node.id)) { return { pass: true, cost_Sec: 0, via: "already open" }; }
	const kind = String(door_Node.door_Kind || "closed");
	const d_Sec = Number(door_Node.interact_Sec !== undefined ? door_Node.interact_Sec : DDO_QUEST_INTERACT_DEFAULTS.door_Sec);

	if(kind === "open")
	{
		return { pass: true, cost_Sec: 0, via: "open passage" };
	}
	if(kind === "closed")
	{
		return { pass: true, cost_Sec: d_Sec, via: "open door (" + d_Sec.toFixed(1) + "s)" };
	}
	if(kind === "trap_lever")
	{
		const tl_Sec = Number(door_Node.trap_Gate_Sec !== undefined ? door_Node.trap_Gate_Sec : (door_Node.interact_Sec !== undefined ? door_Node.interact_Sec : DDO_QUEST_INTERACT_DEFAULTS.trap_Lever_Sec));
		if(door_Node.trap_Room_Cell !== undefined && from_Cell_Id >= 0 && Number(from_Cell_Id) !== Number(door_Node.trap_Room_Cell))
		{
			return { pass: true, cost_Sec: 0, entry_Only: true, via: "enter trap room (gates slam behind you)" };
		}
		return { pass: true, cost_Sec: tl_Sec, entry_Only: false, via: "pull trap gate lever to escape (" + tl_Sec.toFixed(1) + "s)" };
	}
	// One-way secret door: inside lever opens free from back_Cell; front_Cell requires Search / True Seeing!
	if(door_Node.one_Way_Secret === true && from_Cell_Id >= 0)
	{
		if(door_Node.back_Cell !== undefined && Number(from_Cell_Id) === Number(door_Node.back_Cell))
		{
			return { pass: true, cost_Sec: 1.0, via: "inside secret-door lever (1.0s)" };
		}
		if(opts && opts.has_Search)
		{
			const s_Sec = Number(door_Node.interact_Sec !== undefined ? door_Node.interact_Sec : 0.8);
			return { pass: true, cost_Sec: s_Sec, via: "Search / True Seeing DC " + (door_Node.search_DC || "?") + " (" + s_Sec.toFixed(1) + "s)" };
		}
		return { pass: false, cost_Sec: Infinity, via: "blocked (secret door)" };
	}

	// Combinational gates[] circuit check (AND / OR / M_OF_N / via_Socket_Id)
	if(door_Node.gate_Id && quest && Array.isArray(quest.gates))
	{
		const gt = quest.gates.find(g => g && g.id === door_Node.gate_Id);
		if(gt)
		{
			if(gt.via_Socket_Id)
			{
				if(unlocked_Set.has(gt.via_Socket_Id)) { return { pass: true, cost_Sec: d_Sec, via: "barrier dispelled" }; }
			}
			else if(Array.isArray(gt.inputs) && gt.inputs.length > 0)
			{
				const lg = String(gt.logic || "AND").toUpperCase();
				const met = gt.inputs.filter(id => unlocked_Set.has(id)).length;
				const ok = (lg === "OR") ? (met >= 1) : (lg === "M_OF_N" ? (met >= Number(gt.m_Count || gt.inputs.length)) : (met >= gt.inputs.length));
				if(ok) { return { pass: true, cost_Sec: d_Sec, via: "circuit opened (" + met + "/" + gt.inputs.length + ")" }; }
			}
		}
	}

	const reqs = Array.isArray(door_Node.requires) ? door_Node.requires : [];
	const reqs_Any = Array.isArray(door_Node.requires_Any) ? door_Node.requires_Any : [];
	const req_Count = Math.max(0, Number(door_Node.requires_Count || 0));

	if(reqs_Any.length > 0 && reqs_Any.some(r => unlocked_Set.has(r)))
	{
		return { pass: true, cost_Sec: d_Sec, via: d_Sec > 0 ? ("unlock (" + d_Sec.toFixed(1) + "s)") : "opened remotely" };
	}
	if(req_Count > 0 && reqs.length > 0)
	{
		let met = 0;
		for(let i = 0; i < reqs.length; i++) { if(unlocked_Set.has(reqs[i])) { met++; } }
		if(met >= req_Count)
		{
			return { pass: true, cost_Sec: d_Sec, via: d_Sec > 0 ? ("unlock (" + met + "/" + req_Count + " · " + d_Sec.toFixed(1) + "s)") : "opened remotely" };
		}
	}
	else if(reqs.length > 0 && reqs.every(r => unlocked_Set.has(r)))
	{
		return { pass: true, cost_Sec: d_Sec, via: d_Sec > 0 ? ("unlock (" + d_Sec.toFixed(1) + "s)") : "opened remotely" };
	}
	// In TSP preview mode ONLY, treat a local single-lever door whose lever sits on the entry cell as passable (+lever cost) so corridor distances stay true!
	if(opts && opts._tsp_Lever_Preview && kind === "lever" && reqs.length === 1 && quest && Array.isArray(quest.nodes))
	{
		const lv = quest.nodes.find(x => x && x.id === reqs[0] && (x.type === "lever" || x.type === "valve"));
		if(lv && (Number(lv.cell) === Number(from_Cell_Id) || Number(lv.cell) === Number(door_Node.cell)))
		{
			const lv_Sec = get_Node_Interaction_Sec(lv);
			return { pass: true, cost_Sec: lv_Sec + d_Sec, via: "preview lever (" + lv_Sec.toFixed(1) + "s)" };
		}
	}
	if((kind === "locked_key" || kind === "locked") && door_Node.can_Open_Lock === true && opts.has_Open_Lock)
	{
		return { pass: true, cost_Sec: DDO_QUEST_INTERACT_DEFAULTS.door_Sec, via: "Open Lock DC " + (door_Node.lock_DC || "?") + " (3.0s)" };
	}
	if((kind === "secret" || kind === "lever") && door_Node.can_Search === true && opts.has_Search)
	{
		const s_Sec = Number(door_Node.interact_Sec !== undefined ? door_Node.interact_Sec : DDO_QUEST_INTERACT_DEFAULTS.door_Sec);
		return { pass: true, cost_Sec: s_Sec, via: "Search DC " + (door_Node.search_DC || "?") + " (" + s_Sec.toFixed(1) + "s)" };
	}
	if(kind === "rune" && opts.has_Runes)
	{
		return { pass: true, cost_Sec: DDO_QUEST_INTERACT_DEFAULTS.door_Sec, via: (door_Node.rune_Stat || "Stat") + " DC " + (door_Node.rune_DC || "?") + " (3.0s)" };
	}
	return { pass: false, cost_Sec: Infinity, via: "blocked" };
}

function build_Quest_Teleport_Edge_Map(quest)
{
	const idx = get_Quest_Graph_Index(quest);
	return idx ? idx.tp_Edge_Map : new Map();
}

// Reusable typed-array scratch binary min-heap for 3D quest interior Dijkstra
let _q3d_Heap_N = new Int32Array(1024);
let _q3d_Heap_C = new Float64Array(1024);

function compute_Quest_3D_Field(quest, from_Cell, unlocked_Set, opts, phys, stop_At_Cell = -1)
{
	const g = get_Quest_Graph_Index(quest);
	const start_Id = Number(from_Cell);
	const end_Id = Number(stop_At_Cell);
	const start_Idx = g ? g.id_To_Idx.get(start_Id) : undefined;
	const end_Idx = (g && end_Id >= 0) ? g.id_To_Idx.get(end_Id) : -1;
	if(start_Idx === undefined)
	{
		return { g: g, start_Idx: -1, dist_Sec: null, dist_M: null, prev: null, prev_Door: null, blocked_Doors_Hit: new Map() };
	}

	const N = g.cell_Count;
	const cells = g.cells;
	const adj_Idx = g.adj_Idx;
	const adj_TP = g.adj_TP;
	const adj_Doors = g.adj_Doors;
	const dist_Sec = new Float64Array(N);
	dist_Sec.fill(Infinity);
	const dist_M = new Float64Array(N);
	const prev = new Int32Array(N);
	prev.fill(-1);
	const prev_Door = new Array(N);
	const visited = new Uint8Array(N);
	const blocked_Doors_Hit = new Map();

	dist_Sec[start_Idx] = 0;
	let h_Size = 0;
	const heap_Push = (node, cost) =>
	{
		if(h_Size >= _q3d_Heap_N.length)
		{
			const new_Cap = _q3d_Heap_N.length * 2;
			const nn = new Int32Array(new_Cap); nn.set(_q3d_Heap_N); _q3d_Heap_N = nn;
			const nc = new Float64Array(new_Cap); nc.set(_q3d_Heap_C); _q3d_Heap_C = nc;
		}
		let i = h_Size++;
		while(i > 0)
		{
			const p = (i - 1) >> 1;
			if(_q3d_Heap_C[p] <= cost) { break; }
			_q3d_Heap_N[i] = _q3d_Heap_N[p];
			_q3d_Heap_C[i] = _q3d_Heap_C[p];
			i = p;
		}
		_q3d_Heap_N[i] = node;
		_q3d_Heap_C[i] = cost;
	};
	const heap_Pop = () =>
	{
		const top = _q3d_Heap_N[0];
		const ln = _q3d_Heap_N[--h_Size];
		const lc = _q3d_Heap_C[h_Size];
		let i = 0;
		const half = h_Size >> 1;
		while(i < half)
		{
			let c = (i << 1) + 1;
			if(c + 1 < h_Size && _q3d_Heap_C[c + 1] < _q3d_Heap_C[c]) { c++; }
			if(lc <= _q3d_Heap_C[c]) { break; }
			_q3d_Heap_N[i] = _q3d_Heap_N[c];
			_q3d_Heap_C[i] = _q3d_Heap_C[c];
			i = c;
		}
		_q3d_Heap_N[i] = ln;
		_q3d_Heap_C[i] = lc;
		return top;
	};

	const ground_MPS = phys.ground_MPS;
	const shallow_Wade_MPS = phys.shallow_Wade_MPS || ground_MPS;
	const swim_MPS = phys.swim_MPS;
	const swim_Skill = Number(phys.swim_Skill || 0);
	const lava_Swim_MPS = phys.lava_Swim_MPS;
	const ladder_MPS = phys.ladder_MPS;
	const jump_Apex_M = phys.jump_Apex_M;
	const step_Up_M = Math.max(0.40, phys.step_Up_M || 0.40);
	const feather_Fall = phys.feather_Fall;
	const water_Cur = phys.water_Current || null;
	const air_Jet = phys.air_Jet || null;
	const has_Drop_Fn = typeof compute_Vertical_Drop_Sec === "function";
	const has_Cur_Fn = typeof compute_Flowing_Water_Speed_MPS === "function";
	const has_Jet_Fn = typeof compute_Air_Jet_Transit_Sec === "function";
	const ff_Glide_Ratio = (typeof DDO_MOVEMENT_STATES !== "undefined" && DDO_MOVEMENT_STATES.ff_Glide_Ratio) ? DDO_MOVEMENT_STATES.ff_Glide_Ratio : 1.2;
	const origin_C = cells[start_Idx];

	heap_Push(start_Idx, 0);
	while(h_Size > 0)
	{
		const ui = heap_Pop();
		if(visited[ui]) { continue; }
		visited[ui] = 1;
		if(ui === end_Idx) { break; }

		const best_Cost = dist_Sec[ui];
		const cu = cells[ui];
		const nbrs = adj_Idx[ui];
		const tps = adj_TP[ui];
		const drs = adj_Doors[ui];
		const n_Len = nbrs.length;

		for(let k = 0; k < n_Len; k++)
		{
			const vi = nbrs[k];
			if(visited[vi]) { continue; }
			if(opts && opts._blocked_Wall_Edges && opts._blocked_Wall_Edges.has(cu.id + "|" + cells[vi].id)) { continue; }

			const step_Doors = drs ? drs[k] : null;
			let door_Sec = 0;
			let doors_Used = null;
			if(step_Doors)
			{
				let step_Blocked = false;
				for(let di = 0; di < step_Doors.length; di++)
				{
					const dn = step_Doors[di];
					const chk = is_Quest_Door_Passable(dn, unlocked_Set, opts, cu.id, cells[vi].id, quest);
					if(!chk.pass)
					{
						blocked_Doors_Hit.set(dn.id, dn);
						step_Blocked = true;
					}
					else
					{
						door_Sec += chk.cost_Sec;
						if(!doors_Used) { doors_Used = []; }
						doors_Used.push({ door: dn, via: chk.via, cost_Sec: chk.cost_Sec, entry_Only: Boolean(chk.entry_Only) });
					}
				}
				if(step_Blocked) { continue; }
			}

			const tp_Rec = tps ? tps[k] : null;
			let dist3D = 0;
			let step_Sec = 0;
			if(tp_Rec)
			{
				dist3D = 0;
				step_Sec = Math.max(0.5, Number(tp_Rec.link.cost_Sec || 1.5));
			}
			else
			{
				const cv = cells[vi];
				const dx = cv.x - cu.x;
				const dy = cv.y - cu.y;
				const dz = cv.z - cu.z;
				const horiz = Math.hypot(dx, dy);
				dist3D = Math.hypot(horiz, dz);

				if(dz < -3.0 && horiz < 12.0)
				{
					step_Sec = has_Drop_Fn
						? compute_Vertical_Drop_Sec(-dz, false, feather_Fall)
						: Math.sqrt((2.0 * (-dz)) / 25.0);
					// Credit Feather Fall 1.2:1 horizontal glide covered during descent so air travel isn't double-charged
					const covered_H = feather_Fall ? Math.min(horiz, (-dz) * ff_Glide_Ratio) : Math.min(horiz, 2.5);
					step_Sec += Math.max(0, horiz - covered_H) / ground_MPS;
				}
				else if(dz > 2.5 && (cu.ladder || cv.ladder || horiz < 8.0 || air_Jet || cu.air_Jet || cv.air_Jet))
				{
					const use_Air_Jet = Boolean((!cu.ladder && !cv.ladder) && (cu.air_Jet || cv.air_Jet || (air_Jet && dz >= 4.0)));
					if(use_Air_Jet && has_Jet_Fn)
					{
						const jet_VZ = Number((cu.air_Jet_VZ || cv.air_Jet_VZ || (air_Jet && air_Jet.vz) || 30));
						const jet_On = Number((air_Jet && air_Jet.cycle_On) || 2.0);
						const jet_Off = Number((air_Jet && air_Jet.cycle_Off) || 3.0);
						const jr = compute_Air_Jet_Transit_Sec(jet_VZ, dz, horiz, jet_On, jet_Off, feather_Fall, ground_MPS);
						step_Sec = jr.sec;
					}
					else
					{
						const jump_Skip_M = (cu.ladder || cv.ladder) ? Math.min(dz * 0.45, jump_Apex_M * 0.75) : 0;
						const climb_M = Math.max(0.5, dz - jump_Skip_M);
						const jump_Sec = jump_Skip_M > 0.4 ? 0.45 : 0;
						step_Sec = jump_Sec + (climb_M / ladder_MPS) + (horiz / ground_MPS);
					}
				}
				else if(cu.lava || cv.lava)
				{
					step_Sec = (dist3D / lava_Swim_MPS) * 1.45;
				}
				else if(cu.water || cv.water)
				{
					let w_Mod = null;
					if(Array.isArray(quest.edge_Modifiers) && quest.edge_Modifiers.length > 0)
					{
						// 1. Prefer an edge modifier whose flow_Chains contains BOTH cu.id and cv.id (matches _pick_Quest_Water_Modifier)
						if(cu.id !== cv.id && quest.edge_Modifiers.length > 1)
						{
							for(let em = 0; em < quest.edge_Modifiers.length && !w_Mod; em++)
							{
								const mod = quest.edge_Modifiers[em];
								if(!mod || !Array.isArray(mod.flow_Chains) || mod.flow_Chains.length === 0) { continue; }
								if(!mod._flow_Rank_Map)
								{
									const r_Map = new Map();
									for(let ci = 0; ci < mod.flow_Chains.length; ci++)
									{
										const ch = mod.flow_Chains[ci];
										if(!Array.isArray(ch)) { continue; }
										for(let ri = 0; ri < ch.length; ri++)
										{
											const cid = Number(ch[ri]);
											if(!r_Map.has(cid)) { r_Map.set(cid, []); }
											r_Map.get(cid).push({ chain_Idx: ci, rank: ri });
										}
									}
									mod._flow_Rank_Map = r_Map;
								}
								const rU = mod._flow_Rank_Map.get(Number(cu.id));
								const rV = mod._flow_Rank_Map.get(Number(cv.id));
								if(rU && rV)
								{
									for(let a = 0; a < rU.length && !w_Mod; a++)
									{
										for(let b = 0; b < rV.length; b++)
										{
											if(rU[a].chain_Idx === rV[b].chain_Idx && rU[a].rank !== rV[b].rank)
											{
												w_Mod = mod;
												break;
											}
										}
									}
								}
							}
						}
						// 2. Fallback to first single-cell match
						if(!w_Mod)
						{
							for(let em = 0; em < quest.edge_Modifiers.length; em++)
							{
								const mod = quest.edge_Modifiers[em];
								if(mod && Array.isArray(mod.cells) && (mod.cells.includes(cu.id) || mod.cells.includes(cv.id)))
								{
									w_Mod = mod;
									break;
								}
							}
						}
					}
					const base_Tier = Number(cu.current_Tier || cv.current_Tier || (water_Cur ? water_Cur.tier : 0));
					const cur_Res = evaluate_Quest_Water_Current_Step(w_Mod, cu.id, cv.id, cu.x, cu.y, cu.z, cv.x, cv.y, cv.z, unlocked_Set, swim_Skill, base_Tier, g.cell_Map);
					if(cur_Res.cur_Tier > 0 && has_Cur_Fn)
					{
						if(cur_Res.blocked) { continue; }
						step_Sec = dist3D / Math.max(0.5, cur_Res.speed_MPS);
					}
					else
					{
						step_Sec = dist3D / swim_MPS;
					}
				}
				else if(cu.wading || cv.wading)
				{
					step_Sec = dist3D / shallow_Wade_MPS;
				}
				else
				{
					const slope_Factor = dz > step_Up_M ? (dz > 1.0 ? 1.12 : 1.04) : 1.0;
					step_Sec = (dist3D / ground_MPS) * slope_Factor;
				}
			}

			const alt = best_Cost + step_Sec + door_Sec;
			if(alt < dist_Sec[vi])
			{
				dist_Sec[vi] = alt;
				dist_M[vi] = dist_M[ui] + dist3D;
				prev[vi] = ui;
				prev_Door[vi] = doors_Used;
				heap_Push(vi, alt);
			}
		}
	}

	return { g: g, start_Idx: start_Idx, dist_Sec: dist_Sec, dist_M: dist_M, prev: prev, prev_Door: prev_Door, blocked_Doors_Hit: blocked_Doors_Hit };
}

// =========================================================================
// 0.20m 3D CONVEX POLYGON NAVMESH RUNTIME (Polygon A* + Simple Stupid Funnel)
// =========================================================================
let _nm_Heap_N = new Int32Array(2048);
let _nm_Heap_F = new Float64Array(2048);
let _nm_G = new Float64Array(2048);
let _nm_DistM = new Float64Array(2048);
let _nm_Prev = new Int32Array(2048);
let _nm_PrevEdge = new Int32Array(2048);
let _nm_PrevDoor = new Array(2048);
let _nm_Stamp = new Int32Array(2048);
let _nm_Closed = new Int32Array(2048);
let _nm_Ex = new Float64Array(2048);
let _nm_Ey = new Float64Array(2048);
let _nm_Ez = new Float64Array(2048);
let _nm_RunId = 1;

function _ensure_NavMesh_Scratch(n_Polys)
{
	if(_nm_G.length < n_Polys)
	{
		let cap = _nm_G.length;
		while(cap < n_Polys) { cap *= 2; }
		_nm_G = new Float64Array(cap);
		_nm_DistM = new Float64Array(cap);
		_nm_Prev = new Int32Array(cap);
		_nm_PrevEdge = new Int32Array(cap);
		_nm_PrevDoor = new Array(cap);
		_nm_Stamp = new Int32Array(cap);
		_nm_Closed = new Int32Array(cap);
		_nm_Ex = new Float64Array(cap);
		_nm_Ey = new Float64Array(cap);
		_nm_Ez = new Float64Array(cap);
	}
	_nm_RunId++;
	if(_nm_RunId >= 2000000000)
	{
		_nm_Stamp.fill(0);
		_nm_Closed.fill(0);
		_nm_RunId = 1;
	}
}

function get_Quest_NavMesh_Index(quest)
{
	if(!quest || !quest.navMesh || !Array.isArray(quest.navMesh.polys) || quest.navMesh.polys.length === 0)
	{
		return null;
	}
	const raw = quest.navMesh;
	if(quest._navMesh_Idx && quest._navMesh_Idx.poly_Count === raw.polys.length && quest._navMesh_Idx.node_Count === (quest.nodes ? quest.nodes.length : 0))
	{
		return quest._navMesh_Idx;
	}
	const g = get_Quest_Graph_Index(quest);
	const cs = Number(raw.cs || 0.20);
	const ox = Number(raw.ox || 0);
	const oy = Number(raw.oy || 0);
	const z0 = Number(raw.z0 || 0);
	const raw_Pockets = Array.isArray(raw.pockets) ? raw.pockets : [];
	const pockets = raw_Pockets.map(pk =>
	{
		const Au = Number(pk[4] || 1), Bu = Number(pk[5] || 0);
		const Av = Number(pk[6] || -1), Bv = Number(pk[7] || 0);
		const u0 = Au * Number(pk[0]) + Bu, u1 = Au * Number(pk[1]) + Bu;
		const v0 = Av * Number(pk[2]) + Bv, v1 = Av * Number(pk[3]) + Bv;
		return {
			minX: Number(pk[0]), maxX: Number(pk[1]), minY: Number(pk[2]), maxY: Number(pk[3]),
			Au: Au, Bu: Bu, Av: Av, Bv: Bv, pocketZ: Number(pk[8] || 0),
			uMin: Math.min(u0, u1), uMax: Math.max(u0, u1),
			vMin: Math.min(v0, v1), vMax: Math.max(v0, v1)
		};
	});
	if(pockets.length === 0)
	{
		pockets.push({ minX: -1e6, maxX: 1e6, minY: -1e6, maxY: 1e6, Au: 1, Bu: 0, Av: -1, Bv: 0, pocketZ: 0, uMin: -1e6, uMax: 1e6, vMin: -1e6, vMax: 1e6 });
	}

	const door_Nodes = (Array.isArray(raw.doors) ? raw.doors : []).map(did => (g && g.node_By_Id ? (g.node_By_Id.get(did) || null) : null));
	const raw_Polys = raw.polys;
	const nP = raw_Polys.length;
	const polys = new Array(nP);
	const polys_By_Cell = new Map();
	for(let i = 0; i < nP; i++)
	{
		const rp = raw_Polys[i];
		const x0 = ox + Number(rp[0]) * cs;
		const y0 = oy + Number(rp[1]) * cs;
		const x1 = x0 + Number(rp[2]) * cs;
		const y1 = y0 + Number(rp[3]) * cs;
		const z = z0 + Number(rp[4]) * 0.1;
		const cellId = Number(rp[5]);
		const area = rp.length >= 7 ? Number(rp[6] || 0) : 0;
		const pkIdx = rp.length >= 8 ? Number(rp[7] || 0) : 0;
		const pk = pockets[pkIdx] || pockets[0];
		const cx = 0.5 * (x0 + x1);
		const cy = 0.5 * (y0 + y1);
		const p = {
			id: i, x0: x0, y0: y0, x1: x1, y1: y1, cx: cx, cy: cy, z: z,
			cellId: cellId, area: area, pkIdx: pkIdx,
			cu: pk.Au * cx + pk.Bu, cv: pk.Av * cy + pk.Bv
		};
		polys[i] = p;
		let arr = polys_By_Cell.get(cellId);
		if(!arr) { arr = []; polys_By_Cell.set(cellId, arr); }
		arr.push(i);
	}

	// Build directed adjacency list per polygon:
	// kind: 0=portal, 1=jump, 2=drop, 3=ladder_up, 4=ladder_down, 5=teleport
	const adj = new Array(nP);
	for(let i = 0; i < nP; i++) { adj[i] = []; }

	const edge_Doors_Map = g ? g.edge_Doors : null;
	function collect_Doors_For_Transition(cellA, cellB, doorIdx, tp_Link)
	{
		let out = null;
		if(doorIdx >= 0 && doorIdx < door_Nodes.length && door_Nodes[doorIdx])
		{
			out = [door_Nodes[doorIdx]];
		}
		if(edge_Doors_Map && cellA !== cellB)
		{
			const ed = edge_Doors_Map.get(cellA + "|" + cellB);
			if(ed && ed.length > 0)
			{
				if(!out) { out = ed.slice(); }
				else
				{
					for(let k = 0; k < ed.length; k++)
					{
						if(out.indexOf(ed[k]) < 0) { out.push(ed[k]); }
					}
				}
			}
		}
		if(tp_Link && tp_Link.gate_Door_Id && g && g.node_By_Id)
		{
			const gd = g.node_By_Id.get(tp_Link.gate_Door_Id);
			if(gd && gd.type === "door")
			{
				if(!out) { out = [gd]; }
				else if(out.indexOf(gd) < 0) { out.push(gd); }
			}
		}
		return out;
	}

	// 1. Regular & Bridged Portal Edges
	const raw_Edges = Array.isArray(raw.edges) ? raw.edges : [];
	for(let i = 0; i < raw_Edges.length; i++)
	{
		const re = raw_Edges[i];
		const pA = Number(re[0]), pB = Number(re[1]);
		if(pA < 0 || pA >= nP || pB < 0 || pB >= nP || pA === pB) { continue; }
		const A = polys[pA], B = polys[pB];
		const doorIdx = re.length >= 3 ? Number(re[2]) : -1;
		let px0, py0, px1, py1;
		if(re.length >= 7)
		{
			px0 = Number(re[3]); py0 = Number(re[4]); px1 = Number(re[5]); py1 = Number(re[6]);
		}
		else
		{
			const ix0 = Math.max(A.x0, B.x0), ix1 = Math.min(A.x1, B.x1);
			const iy0 = Math.max(A.y0, B.y0), iy1 = Math.min(A.y1, B.y1);
			if((ix1 - ix0) >= (iy1 - iy0))
			{
				const py = 0.5 * (iy0 + iy1);
				px0 = ix0; py0 = py; px1 = ix1; py1 = py;
			}
			else
			{
				const px = 0.5 * (ix0 + ix1);
				px0 = px; py0 = iy0; px1 = px; py1 = iy1;
			}
		}
		const mx = 0.5 * (px0 + px1), my = 0.5 * (py0 + py1), mz = 0.5 * (A.z + B.z);
		const doors = collect_Doors_For_Transition(A.cellId, B.cellId, doorIdx, null);
		adj[pA].push({ to: pB, kind: 0, px0: px0, py0: py0, px1: px1, py1: py1, mx: mx, my: my, mz: mz, param: 0, doors: doors, tp: null });
		adj[pB].push({ to: pA, kind: 0, px0: px0, py0: py0, px1: px1, py1: py1, mx: mx, my: my, mz: mz, param: 0, doors: doors, tp: null });
	}

	// 2. Offline 3D Off-Mesh Links (1=jump, 2=drop, 3=ladder/shaft, 5=cross-pocket portal, 6=vertical water swim shaft)
	let has_Teleports = false;
	const raw_Links = Array.isArray(raw.links) ? raw.links : [];
	for(let i = 0; i < raw_Links.length; i++)
	{
		const rl = raw_Links[i];
		const pA = Number(rl[0]), pB = Number(rl[1]);
		if(pA < 0 || pA >= nP || pB < 0 || pB >= nP || pA === pB) { continue; }
		const A = polys[pA], B = polys[pB];
		const x0 = Number(rl[2]), y0 = Number(rl[3]), lz0 = Number(rl[4]);
		const x1 = Number(rl[5]), y1 = Number(rl[6]), lz1 = Number(rl[7]);
		const kind = Number(rl[8] || 1);
		const param = Number(rl[9] || 0);
		if(kind === 5) { has_Teleports = true; }
		const doors = collect_Doors_For_Transition(A.cellId, B.cellId, -1, null);
		adj[pA].push({ to: pB, kind: kind, x0: x0, y0: y0, z0: lz0, x1: x1, y1: y1, z1: lz1, mx: x0, my: y0, mz: lz0, param: param, doors: doors, tp: null });
		if(kind === 3)
		{
			// Ladders/vertical shafts can also be descended/dropped down in reverse
			adj[pB].push({ to: pA, kind: 4, x0: x1, y0: y1, z0: lz1, x1: x0, y1: y0, z1: lz0, mx: x1, my: y1, mz: lz1, param: param, doors: doors, tp: null });
		}
		else if(kind === 6)
		{
			// Underwater swim shafts are freely swimmable in both vertical directions!
			adj[pB].push({ to: pA, kind: 6, x0: x1, y0: y1, z0: lz1, x1: x0, y1: y0, z1: lz0, mx: x1, my: y1, mz: lz1, param: param, doors: doors, tp: null });
		}
	}

	// Helper to locate nearest polygon for teleport endpoints during index build
	function pick_Pocket_For_UV(u, v, z_Hint)
	{
		if(pockets.length === 1) { return 0; }
		let best_I = 0, best_S = Infinity;
		for(let pi = 0; pi < pockets.length; pi++)
		{
			const pk = pockets[pi];
			const du = u < pk.uMin ? (pk.uMin - u) : (u > pk.uMax ? (u - pk.uMax) : 0);
			const dv = v < pk.vMin ? (pk.vMin - v) : (v > pk.vMax ? (v - pk.vMax) : 0);
			const dz = Number.isFinite(z_Hint) ? Math.abs(pk.pocketZ - z_Hint) * 2.0 : 0;
			const sc = du * du + dv * dv + dz * dz;
			if(sc < best_S) { best_S = sc; best_I = pi; }
		}
		return best_I;
	}

	function snap_UV_Cell_To_Poly(u, v, z_Hint, cell_Id)
	{
		const pk_I = pick_Pocket_For_UV(u, v, z_Hint);
		const pk = pockets[pk_I];
		const wx = (u - pk.Bu) / pk.Au;
		const wy = (v - pk.Bv) / pk.Av;
		let best_P = -1, best_S = Infinity, best_X = wx, best_Y = wy;
		const eval_Candidate = (pi) =>
		{
			const p = polys[pi];
			if(pockets.length > 1 && p.pkIdx !== pk_I) { return; }
			const cx = Math.max(p.x0, Math.min(p.x1, wx));
			const cy = Math.max(p.y0, Math.min(p.y1, wy));
			const d2 = (wx - cx) * (wx - cx) + (wy - cy) * (wy - cy);
			const dz = Number.isFinite(z_Hint) ? Math.abs(p.z - z_Hint) : 0;
			const sc = d2 + dz * dz * 4.0 + (cell_Id >= 0 && p.cellId !== cell_Id ? 0.35 : 0);
			if(sc < best_S) { best_S = sc; best_P = pi; best_X = cx; best_Y = cy; }
		};
		const cell_List = cell_Id >= 0 ? polys_By_Cell.get(cell_Id) : null;
		if(cell_List)
		{
			for(let i = 0; i < cell_List.length; i++) { eval_Candidate(cell_List[i]); }
		}
		if(best_P < 0 || best_S > 2.25)
		{
			for(let i = 0; i < nP; i++) { eval_Candidate(i); }
		}
		if(best_P < 0) { return null; }
		const bp = polys[best_P];
		const bpk = pockets[bp.pkIdx] || pk;
		return {
			polyIdx: best_P, x: best_X, y: best_Y, z: bp.z,
			u: bpk.Au * best_X + bpk.Bu, v: bpk.Av * best_Y + bpk.Bv,
			raw_U: u, raw_V: v, cellId: bp.cellId
		};
	}

	// 3. Multi-Chamber / Portal Teleport Links (quest.teleport_Links[])
	const tp_List = Array.isArray(quest.teleport_Links) ? quest.teleport_Links : [];
	if(tp_List.length > 0) { has_Teleports = true; }
	for(let i = 0; i < tp_List.length; i++)
	{
		const tp = tp_List[i];
		const cA = g ? g.cell_Map.get(Number(tp.from_Cell)) : null;
		const cB = g ? g.cell_Map.get(Number(tp.to_Cell)) : null;
		const sA = snap_UV_Cell_To_Poly(
			Number(tp.from_U !== undefined ? tp.from_U : (cA ? cA.u : 0)),
			Number(tp.from_V !== undefined ? tp.from_V : (cA ? cA.v : 0)),
			cA ? Number(cA.z) : NaN, Number(tp.from_Cell)
		);
		const sB = snap_UV_Cell_To_Poly(
			Number(tp.to_U !== undefined ? tp.to_U : (cB ? cB.u : 0)),
			Number(tp.to_V !== undefined ? tp.to_V : (cB ? cB.v : 0)),
			cB ? Number(cB.z) : NaN, Number(tp.to_Cell)
		);
		if(!sA || !sB || sA.polyIdx === sB.polyIdx) { continue; }
		const doors = collect_Doors_For_Transition(Number(tp.from_Cell), Number(tp.to_Cell), -1, tp);
		const cost_S = Math.max(0.5, Number(tp.cost_Sec || 1.5));
		adj[sA.polyIdx].push({
			to: sB.polyIdx, kind: 5, x0: sA.x, y0: sA.y, z0: sA.z, x1: sB.x, y1: sB.y, z1: sB.z,
			mx: sA.x, my: sA.y, mz: sA.z, param: cost_S, doors: doors, tp: tp
		});
		if(!tp.one_Way)
		{
			adj[sB.polyIdx].push({
				to: sA.polyIdx, kind: 5, x0: sB.x, y0: sB.y, z0: sB.z, x1: sA.x, y1: sA.y, z1: sA.z,
				mx: sB.x, my: sB.y, mz: sB.z, param: cost_S, doors: doors, tp: tp
			});
		}
	}

	// Precompute quick lookup of edge_Modifiers by cellId (e.g. Crucible flowing water current!)
	const mod_By_Cell = new Map();
	const edge_Modifiers = Array.isArray(quest.edge_Modifiers) ? quest.edge_Modifiers : [];
	if(edge_Modifiers.length > 0)
	{
		for(let em = 0; em < edge_Modifiers.length; em++)
		{
			const mod = edge_Modifiers[em];
			if(mod && Array.isArray(mod.cells))
			{
				for(let ci = 0; ci < mod.cells.length; ci++) { mod_By_Cell.set(Number(mod.cells[ci]), mod); }
			}
		}
	}

	const built = {
		cs: cs, ox: ox, oy: oy, z0: z0,
		pockets: pockets,
		polys: polys,
		poly_Count: nP,
		node_Count: quest.nodes ? quest.nodes.length : 0,
		polys_By_Cell: polys_By_Cell,
		adj: adj,
		has_Teleports: has_Teleports,
		mod_By_Cell: mod_By_Cell,
		edge_Modifiers: edge_Modifiers,
		snap_UV_Cell_To_Poly: snap_UV_Cell_To_Poly
	};
	quest._navMesh_Idx = built;
	return built;
}

function _pick_Quest_Water_Modifier(nav, cell_U, cell_V)
{
	if(!nav) { return null; }
	const u = Number(cell_U), v = Number(cell_V);
	const mods = nav.edge_Modifiers;
	if(u !== v && Array.isArray(mods) && mods.length > 1)
	{
		for(let mi = 0; mi < mods.length; mi++)
		{
			const mod = mods[mi];
			if(!mod || !Array.isArray(mod.flow_Chains) || mod.flow_Chains.length === 0) { continue; }
			if(!mod._flow_Rank_Map)
			{
				const r_Map = new Map();
				for(let ci = 0; ci < mod.flow_Chains.length; ci++)
				{
					const ch = mod.flow_Chains[ci];
					if(!Array.isArray(ch)) { continue; }
					for(let ri = 0; ri < ch.length; ri++)
					{
						const cid = Number(ch[ri]);
						if(!r_Map.has(cid)) { r_Map.set(cid, []); }
						r_Map.get(cid).push({ chain_Idx: ci, rank: ri });
					}
				}
				mod._flow_Rank_Map = r_Map;
			}
			const rU = mod._flow_Rank_Map.get(u);
			const rV = mod._flow_Rank_Map.get(v);
			if(rU && rV)
			{
				for(let a = 0; a < rU.length; a++)
				{
					for(let b = 0; b < rV.length; b++)
					{
						if(rU[a].chain_Idx === rV[b].chain_Idx && rU[a].rank !== rV[b].rank)
						{
							return mod;
						}
					}
				}
			}
		}
	}
	return nav.mod_By_Cell.get(u) || nav.mod_By_Cell.get(v) || null;
}

function _resolve_NavMesh_Endpoint(nav, cell_Map, cell_Id, node_Obj)
{
	const cid = Number(cell_Id);
	const cObj = cell_Map ? cell_Map.get(cid) : null;
	if(node_Obj && Number.isFinite(Number(node_Obj.u)) && Number.isFinite(Number(node_Obj.v)))
	{
		const nz = (node_Obj.z !== undefined && Number.isFinite(Number(node_Obj.z)))
			? Number(node_Obj.z)
			: (cObj ? Number(cObj.z) : NaN);
		return nav.snap_UV_Cell_To_Poly(Number(node_Obj.u), Number(node_Obj.v), nz, cid);
	}
	if(cObj)
	{
		return nav.snap_UV_Cell_To_Poly(Number(cObj.u), Number(cObj.v), Number(cObj.z), cid);
	}
	return null;
}

// Simple Stupid Funnel Algorithm (SSFA) — continuous corner-hugging string-pulling through exact portal segments!
function _pull_Funnel_Corridor(start_Pt, end_Pt, portal_List)
{
	const eps = 1e-6;
	const tri2 = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
	const eq = (a, b) => ((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)) < 1e-6;

	const portals = [{ L: start_Pt, R: start_Pt }];
	for(let i = 0; i < portal_List.length; i++) { portals.push(portal_List[i]); }
	portals.push({ L: end_Pt, R: end_Pt });

	const out = [start_Pt];
	let apex = start_Pt, left = start_Pt, right = start_Pt;
	let apex_Idx = 0, left_Idx = 0, right_Idx = 0;

	for(let i = 1; i < portals.length; i++)
	{
		const pL = portals[i].L;
		const pR = portals[i].R;

		// Update right vertex
		if(tri2(apex, right, pR) >= -eps)
		{
			if(eq(apex, right) || tri2(apex, left, pR) < -eps)
			{
				right = pR;
				right_Idx = i;
			}
			else
			{
				if(!eq(out[out.length - 1], left)) { out.push(left); }
				apex = left;
				apex_Idx = left_Idx;
				left = apex; right = apex;
				left_Idx = apex_Idx; right_Idx = apex_Idx;
				i = apex_Idx;
				continue;
			}
		}

		// Update left vertex
		if(tri2(apex, left, pL) <= eps)
		{
			if(eq(apex, left) || tri2(apex, right, pL) > eps)
			{
				left = pL;
				left_Idx = i;
			}
			else
			{
				if(!eq(out[out.length - 1], right)) { out.push(right); }
				apex = right;
				apex_Idx = right_Idx;
				left = apex; right = apex;
				left_Idx = apex_Idx; right_Idx = apex_Idx;
				i = apex_Idx;
				continue;
			}
		}
	}
	if(!eq(out[out.length - 1], end_Pt)) { out.push(end_Pt); }
	return out;
}

function _segments_Intersect_2D(ax, ay, bx, by, cx, cy, dx, dy, pad_M = 0.30)
{
	const vx = dx - cx, vy = dy - cy;
	const L = Math.hypot(vx, vy) || 1;
	const px0 = cx - (vx / L) * pad_M, py0 = cy - (vy / L) * pad_M;
	const px1 = dx + (vx / L) * pad_M, py1 = dy + (vy / L) * pad_M;
	const ccw = (x1, y1, x2, y2, x3, y3) => (y3 - y1) * (x2 - x1) - (y2 - y1) * (x3 - x1);
	const d1 = ccw(ax, ay, bx, by, px0, py0), d2 = ccw(ax, ay, bx, by, px1, py1);
	const d3 = ccw(px0, py0, px1, py1, ax, ay), d4 = ccw(px0, py0, px1, py1, bx, by);
	if(((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) { return true; }
	return false;
}

function _seg_Blocked_By_Doors(x0, y0, z0, x1, y1, z1, segs)
{
	if(!Array.isArray(segs) || segs.length === 0) { return false; }
	const loZ = Math.min(z0, z1), hiZ = Math.max(z0, z1);
	for(let i = 0; i < segs.length; i++)
	{
		const s = segs[i];
		if(loZ > s.zMax || hiZ < s.zMin) { continue; }
		if(_segments_Intersect_2D(x0, y0, x1, y1, s.x0, s.y0, s.x1, s.y1, 0.30)) { return true; }
	}
	return false;
}

function compute_Quest_NavMesh_Path(quest, cell_Map, from_Cell, to_Cell, unlocked_Set, opts, phys, from_Node = null, to_Node = null)
{
	const nav = get_Quest_NavMesh_Index(quest);
	if(!nav) { return null; }
	const start_Pt = _resolve_NavMesh_Endpoint(nav, cell_Map, from_Cell, from_Node);
	const end_Pt = _resolve_NavMesh_Endpoint(nav, cell_Map, to_Cell, to_Node);
	if(!start_Pt || !end_Pt) { return null; }
	const blocked_Segs = (opts && Array.isArray(opts._blocked_Segments) && opts._blocked_Segments.length > 0) ? opts._blocked_Segments : null;

	if(start_Pt.polyIdx === end_Pt.polyIdx && (!blocked_Segs || !_seg_Blocked_By_Doors(start_Pt.x, start_Pt.y, start_Pt.z, end_Pt.x, end_Pt.y, end_Pt.z, blocked_Segs)))
	{
		const d3 = Math.hypot(end_Pt.x - start_Pt.x, end_Pt.y - start_Pt.y, end_Pt.z - start_Pt.z);
		const p0 = nav.polys[start_Pt.polyIdx];
		const spd = (p0.area === 2) ? phys.lava_Swim_MPS : ((p0.area === 1) ? phys.swim_MPS : ((p0.area === 3) ? phys.shallow_Wade_MPS : phys.ground_MPS));
		const t_S = d3 / Math.max(0.5, spd);
		const c_Path = Number(from_Cell) === Number(to_Cell) ? [Number(from_Cell)] : [Number(from_Cell), Number(to_Cell)];
		return {
			reachable: true,
			cells: c_Path,
			nav_Pts: [
				{ u: start_Pt.raw_U, v: start_Pt.raw_V, x: start_Pt.x, y: start_Pt.y, z: start_Pt.z, kind: "walk" },
				{ u: end_Pt.raw_U, v: end_Pt.raw_V, x: end_Pt.x, y: end_Pt.y, z: end_Pt.z, kind: "walk" }
			],
			dist_M: Math.round(d3 * 10) / 10,
			time_Sec: Math.round(t_S * 100) / 100,
			doors_Crossed: [],
			blocked_By: [],
			jump_Count: 0,
			drop_Count: 0
		};
	}

	const nP = nav.poly_Count;
	_ensure_NavMesh_Scratch(nP);
	const run_Id = _nm_RunId;
	const polys = nav.polys;
	const adj = nav.adj;
	const mod_By_Cell = nav.mod_By_Cell;
	const goal_P = end_Pt.polyIdx;
	const goal_X = end_Pt.x, goal_Y = end_Pt.y, goal_Z = end_Pt.z;
	const use_Heuristic = !nav.has_Teleports;
	const heur_Max_MPS = Math.max(phys.ground_MPS, 18.0); // admissible even with drops/jumps

	const ground_MPS = phys.ground_MPS;
	const shallow_Wade_MPS = phys.shallow_Wade_MPS || ground_MPS;
	const swim_MPS = phys.swim_MPS;
	const swim_Skill = Number(phys.swim_Skill || 0);
	const lava_Swim_MPS = phys.lava_Swim_MPS;
	const ladder_MPS = phys.ladder_MPS;
	const jump_Skill = Number(phys.jump_Skill !== undefined ? phys.jump_Skill : 40);
	const jump_Apex_M = phys.jump_Apex_M;
	const feather_Fall = phys.feather_Fall;
	const water_Cur = phys.water_Current || null;
	const has_Drop_Fn = typeof compute_Vertical_Drop_Sec === "function";
	const has_Cur_Fn = typeof compute_Flowing_Water_Speed_MPS === "function";
	const ff_Glide_Ratio = (typeof DDO_MOVEMENT_STATES !== "undefined" && DDO_MOVEMENT_STATES.ff_Glide_Ratio) ? DDO_MOVEMENT_STATES.ff_Glide_Ratio : 1.2;
	const origin_P = polys[start_Pt.polyIdx];
	const blocked_Doors_Hit = new Map();
	const blocked_Current_Triggers = new Map();

	let h_Size = 0;
	const heap_Push = (node, f_Val) =>
	{
		if(h_Size >= _nm_Heap_N.length)
		{
			const cap = _nm_Heap_N.length * 2;
			const nn = new Int32Array(cap); nn.set(_nm_Heap_N); _nm_Heap_N = nn;
			const nf = new Float64Array(cap); nf.set(_nm_Heap_F); _nm_Heap_F = nf;
		}
		let i = h_Size++;
		while(i > 0)
		{
			const p = (i - 1) >> 1;
			if(_nm_Heap_F[p] <= f_Val) { break; }
			_nm_Heap_N[i] = _nm_Heap_N[p];
			_nm_Heap_F[i] = _nm_Heap_F[p];
			i = p;
		}
		_nm_Heap_N[i] = node;
		_nm_Heap_F[i] = f_Val;
	};
	const heap_Pop = () =>
	{
		const top = _nm_Heap_N[0];
		const ln = _nm_Heap_N[--h_Size];
		const lf = _nm_Heap_F[h_Size];
		let i = 0;
		const half = h_Size >> 1;
		while(i < half)
		{
			let c = (i << 1) + 1;
			if(c + 1 < h_Size && _nm_Heap_F[c + 1] < _nm_Heap_F[c]) { c++; }
			if(lf <= _nm_Heap_F[c]) { break; }
			_nm_Heap_N[i] = _nm_Heap_N[c];
			_nm_Heap_F[i] = _nm_Heap_F[c];
			i = c;
		}
		_nm_Heap_N[i] = ln;
		_nm_Heap_F[i] = lf;
		return top;
	};

	const s_Idx = start_Pt.polyIdx;
	_nm_Stamp[s_Idx] = run_Id;
	_nm_G[s_Idx] = 0;
	_nm_DistM[s_Idx] = 0;
	_nm_Prev[s_Idx] = -1;
	_nm_PrevEdge[s_Idx] = -1;
	_nm_PrevDoor[s_Idx] = null;
	_nm_Ex[s_Idx] = start_Pt.x;
	_nm_Ey[s_Idx] = start_Pt.y;
	_nm_Ez[s_Idx] = start_Pt.z;
	heap_Push(s_Idx, use_Heuristic ? (Math.hypot(start_Pt.x - goal_X, start_Pt.y - goal_Y, start_Pt.z - goal_Z) / heur_Max_MPS) : 0);

	let found = false;
	while(h_Size > 0)
	{
		const u = heap_Pop();
		if(_nm_Closed[u] === run_Id) { continue; }
		_nm_Closed[u] = run_Id;
		if(u === goal_P) { found = true; break; }

		const pu = polys[u];
		const g_U = _nm_G[u];
		const dm_U = _nm_DistM[u];
		// Exact entry point on polygon u (Detour/Recast entry-point A* prevents wide-portal midpoint distortion!)
		const ux = _nm_Ex[u], uy = _nm_Ey[u], uz = _nm_Ez[u];

		const edges_U = adj[u];
		for(let ei = 0; ei < edges_U.length; ei++)
		{
			const e = edges_U[ei];
			const v = e.to;
			if(_nm_Closed[v] === run_Id) { continue; }
			const pv = polys[v];
			if(opts && opts._blocked_Wall_Edges && pu.cellId !== pv.cellId && opts._blocked_Wall_Edges.has(pu.cellId + "|" + pv.cellId)) { continue; }

			// Enforce Jump skill gate on Jump/Mantle links (kind === 1)
			if(e.kind === 1 && jump_Skill < e.param) { continue; }

			// Enforce Doors / Secret Doors / Barriers / Gate Doors
			let door_Sec = 0;
			let doors_Used = null;
			if(e.doors)
			{
				let blocked = false;
				for(let di = 0; di < e.doors.length; di++)
				{
					const dn = e.doors[di];
					const chk = is_Quest_Door_Passable(dn, unlocked_Set, opts, pu.cellId, pv.cellId, quest);
					if(!chk.pass)
					{
						blocked_Doors_Hit.set(dn.id, dn);
						blocked = true;
					}
					else
					{
						door_Sec += chk.cost_Sec;
						if(!doors_Used) { doors_Used = []; }
						doors_Used.push({ door: dn, via: chk.via, cost_Sec: chk.cost_Sec, entry_Only: Boolean(chk.entry_Only) });
					}
				}
				if(blocked) { continue; }
			}

			let step_Dist = 0;
			let step_Sec = 0;
			let next_Ex = pv.cx, next_Ey = pv.cy, next_Ez = pv.z;
			if(e.kind === 0)
			{
				// Portal transition: closest point on shared portal segment [px0,py0]..[px1,py1] (eliminates wide-corridor bowing!)
				let tx = goal_X, ty = goal_Y, tz = goal_Z;
				if(v !== goal_P)
				{
					const sx = e.px1 - e.px0, sy = e.py1 - e.py0;
					const sLen2 = sx * sx + sy * sy;
					if(sLen2 > 1e-6)
					{
						// Blend closest projection from current entry + line-of-sight pull toward goal
						const t_Cur = Math.max(0, Math.min(1, ((ux - e.px0) * sx + (uy - e.py0) * sy) / sLen2));
						const t_Goal = Math.max(0, Math.min(1, ((goal_X - e.px0) * sx + (goal_Y - e.py0) * sy) / sLen2));
						const t_Use = 0.72 * t_Cur + 0.28 * t_Goal;
						tx = e.px0 + sx * t_Use;
						ty = e.py0 + sy * t_Use;
					}
					else
					{
						tx = e.mx; ty = e.my;
					}
					tz = e.mz;
				}
				next_Ex = tx; next_Ey = ty; next_Ez = tz;
				if(blocked_Segs && (_seg_Blocked_By_Doors(ux, uy, uz, tx, ty, tz, blocked_Segs) || _seg_Blocked_By_Doors(pu.cx, pu.cy, pu.z, pv.cx, pv.cy, pv.z, blocked_Segs))) { continue; }
				const dx = tx - ux, dy = ty - uy, dz = tz - uz;
				step_Dist = Math.hypot(dx, dy, dz);
				const area = Math.max(pu.area, pv.area);
				if(area === 2)
				{
					step_Sec = (step_Dist / lava_Swim_MPS) * 1.45;
				}
				else if(area === 1 || mod_By_Cell.has(pu.cellId) || mod_By_Cell.has(pv.cellId))
				{
					const mod = _pick_Quest_Water_Modifier(nav, pu.cellId, pv.cellId);
					const base_Tier = (mod_By_Cell.size === 0 && water_Cur) ? Number(water_Cur.tier || 0) : 0;
					const cur_Res = evaluate_Quest_Water_Current_Step(mod, pu.cellId, pv.cellId, ux, uy, uz, tx, ty, tz, unlocked_Set, swim_Skill, base_Tier, cell_Map);
					if(cur_Res.cur_Tier > 0 && has_Cur_Fn)
					{
						if(cur_Res.blocked)
						{
							if(cur_Res.trigger_Node_Id) { blocked_Current_Triggers.set(cur_Res.trigger_Node_Id, cur_Res.trigger_Node_Id); }
							continue;
						}
						step_Sec = step_Dist / Math.max(0.5, cur_Res.speed_MPS);
					}
					else
					{
						step_Sec = step_Dist / swim_MPS;
					}
				}
				else if(area === 3)
				{
					step_Sec = step_Dist / shallow_Wade_MPS;
				}
				else
				{
					step_Sec = step_Dist / ground_MPS;
				}
			}
			else if(e.kind === 1)
			{
				// Jump / Mantle off-mesh link (realistic 0.70s takeoff/mantle cost so A* never hops unnecessary low curbs)
				const appr = Math.hypot(e.x0 - ux, e.y0 - uy, e.z0 - uz);
				const j_H = Math.hypot(e.x1 - e.x0, e.y1 - e.y0);
				const j_Dz = Math.max(0, e.z1 - e.z0);
				step_Dist = appr + Math.hypot(j_H, j_Dz);
				step_Sec = (appr / ground_MPS) + 0.70 + (j_H / ground_MPS) + j_Dz * 0.16;
			}
			else if(e.kind === 2)
			{
				// One-Way Drop off-mesh link (includes 0.35s ledge-step transition so A* uses stairs over trivial drops)
				const appr = Math.hypot(e.x0 - ux, e.y0 - uy, e.z0 - uz);
				const drop_M = Math.max(0.5, e.param);
				const horiz = Math.hypot(e.x1 - e.x0, e.y1 - e.y0);
				const fall_S = has_Drop_Fn ? compute_Vertical_Drop_Sec(drop_M, false, feather_Fall) : Math.sqrt((2.0 * drop_M) / 25.0);
				const covered_H = feather_Fall ? Math.min(horiz, drop_M * ff_Glide_Ratio) : Math.min(horiz, 2.5);
				step_Dist = appr + Math.hypot(horiz, drop_M);
				step_Sec = (appr / ground_MPS) + 0.35 + fall_S + Math.max(0, horiz - covered_H) / ground_MPS;
			}
			else if(e.kind === 3 || e.kind === 4)
			{
				// Ladder climb up (3) or drop/descend down (4)
				const appr = Math.hypot(e.x0 - ux, e.y0 - uy, e.z0 - uz);
				const climb_M = Math.max(0.5, e.param);
				step_Dist = appr + climb_M;
				if(e.kind === 3)
				{
					const jump_Skip = Math.min(climb_M * 0.45, jump_Apex_M * 0.75);
					step_Sec = (appr / ground_MPS) + (jump_Skip > 0.4 ? 0.45 : 0) + (Math.max(0.5, climb_M - jump_Skip) / ladder_MPS);
				}
				else
				{
					const fall_S = has_Drop_Fn ? compute_Vertical_Drop_Sec(climb_M, false, feather_Fall) : Math.sqrt((2.0 * climb_M) / 25.0);
					step_Sec = (appr / ground_MPS) + fall_S;
				}
			}
			else if(e.kind === 5)
			{
				// Teleport / Cross-Pocket Portal Link
				const appr = Math.hypot(e.x0 - ux, e.y0 - uy, e.z0 - uz);
				step_Dist = appr;
				step_Sec = (appr / ground_MPS) + Math.max(0.5, e.param);
			}
			else if(e.kind === 6)
			{
				// Vertical Underwater Swim Shaft (bidirectional, honors flowing water current!)
				const appr = Math.hypot(e.x0 - ux, e.y0 - uy, e.z0 - uz);
				const sw_Dist = Math.hypot(e.x1 - e.x0, e.y1 - e.y0, e.z1 - e.z0);
				step_Dist = appr + sw_Dist;
				const mod = _pick_Quest_Water_Modifier(nav, pu.cellId, pv.cellId);
				const base_Tier = (mod_By_Cell.size === 0 && water_Cur) ? Number(water_Cur.tier || 0) : 0;
				const cur_Res = evaluate_Quest_Water_Current_Step(mod, pu.cellId, pv.cellId, e.x0, e.y0, e.z0, e.x1, e.y1, e.z1, unlocked_Set, swim_Skill, base_Tier, cell_Map);
				let eff_Sw_MPS = swim_MPS;
				if(cur_Res.cur_Tier > 0 && has_Cur_Fn)
				{
					if(cur_Res.blocked)
					{
						if(cur_Res.trigger_Node_Id) { blocked_Current_Triggers.set(cur_Res.trigger_Node_Id, cur_Res.trigger_Node_Id); }
						continue;
					}
					eff_Sw_MPS = cur_Res.speed_MPS;
				}
				step_Sec = (appr / ground_MPS) + (sw_Dist / Math.max(0.5, eff_Sw_MPS));
			}

			if(e.kind !== 0)
			{
				next_Ex = e.x1; next_Ey = e.y1; next_Ez = e.z1;
			}
			const alt_G = g_U + step_Sec + door_Sec;
			if(_nm_Stamp[v] !== run_Id || alt_G < _nm_G[v])
			{
				_nm_Stamp[v] = run_Id;
				_nm_G[v] = alt_G;
				_nm_DistM[v] = dm_U + step_Dist;
				_nm_Prev[v] = u;
				_nm_PrevEdge[v] = ei;
				_nm_PrevDoor[v] = doors_Used;
				_nm_Ex[v] = next_Ex;
				_nm_Ey[v] = next_Ey;
				_nm_Ez[v] = next_Ez;
				const h_Val = use_Heuristic ? (Math.hypot(next_Ex - goal_X, next_Ey - goal_Y, next_Ez - goal_Z) / heur_Max_MPS) : 0;
				heap_Push(v, alt_G + h_Val);
			}
		}
	}

	if(!found)
	{
		return {
			reachable: false,
			cells: [],
			nav_Pts: [],
			dist_M: Infinity,
			time_Sec: Infinity,
			doors_Crossed: [],
			blocked_By: Array.from(blocked_Doors_Hit.values()),
			blocked_By_Current_Triggers: Array.from(blocked_Current_Triggers.values()),
			jump_Count: 0,
			drop_Count: 0
		};
	}

	// Reconstruct polygon corridor + edges + crossed doors
	const poly_Seq = [];
	const edge_Seq = [];
	const doors_Crossed_Rev = [];
	let cur = goal_P;
	while(cur !== -1)
	{
		poly_Seq.push(cur);
		const pr = _nm_Prev[cur];
		const pe = _nm_PrevEdge[cur];
		if(pr >= 0 && pe >= 0) { edge_Seq.push(adj[pr][pe]); }
		const d_Arr = _nm_PrevDoor[cur];
		if(d_Arr)
		{
			for(let di = d_Arr.length - 1; di >= 0; di--) { doors_Crossed_Rev.push(d_Arr[di]); }
		}
		cur = pr;
	}
	poly_Seq.reverse();
	edge_Seq.reverse();
	doors_Crossed_Rev.reverse();

	// Split corridor at off-mesh links (Jump / Drop / Ladder / Teleport) and run SSFA on each walking/swimming segment!
	const nav_Pts = [];
	let pulled_Walk_M = 0;
	let approx_Walk_M = 0;
	let offmesh_Dist_M = 0;
	let jump_Count = 0, drop_Count = 0;
	const to_Nav_Pt = (pt, pkIdx, kind) =>
	{
		const pk = nav.pockets[pkIdx] || nav.pockets[0];
		return {
			u: Number((pk.Au * pt.x + pk.Bu).toFixed(1)),
			v: Number((pk.Av * pt.y + pk.Bv).toFixed(1)),
			x: Number(pt.x.toFixed(2)),
			y: Number(pt.y.toFixed(2)),
			z: Number(pt.z.toFixed(2)),
			kind: kind
		};
	};

	let seg_Start_Pt = { x: start_Pt.x, y: start_Pt.y, z: start_Pt.z };
	let seg_Pk = polys[poly_Seq[0]].pkIdx;
	let seg_Portals = [];
	let seg_Prev_Mid = seg_Start_Pt;

	const flush_Walk_Segment = (seg_End_Pt) =>
	{
		approx_Walk_M += Math.hypot(seg_End_Pt.x - seg_Prev_Mid.x, seg_End_Pt.y - seg_Prev_Mid.y, seg_End_Pt.z - seg_Prev_Mid.z);
		const pulled = _pull_Funnel_Corridor(seg_Start_Pt, seg_End_Pt, seg_Portals);
		for(let pi = 0; pi < pulled.length; pi++)
		{
			if(pi > 0)
			{
				pulled_Walk_M += Math.hypot(pulled[pi].x - pulled[pi - 1].x, pulled[pi].y - pulled[pi - 1].y, pulled[pi].z - pulled[pi - 1].z);
			}
			const np = to_Nav_Pt(pulled[pi], seg_Pk, "walk");
			if(nav_Pts.length === 0 || Math.hypot(nav_Pts[nav_Pts.length - 1].x - np.x, nav_Pts[nav_Pts.length - 1].y - np.y) > 0.05 || nav_Pts[nav_Pts.length - 1].kind !== "walk")
			{
				nav_Pts.push(np);
			}
		}
		seg_Portals = [];
	};

	for(let i = 0; i < edge_Seq.length; i++)
	{
		const e = edge_Seq[i];
		const pA = polys[poly_Seq[i]];
		const pB = polys[poly_Seq[i + 1]];
		if(e.kind === 0)
		{
			// Orient portal (L, R) consistently facing pA -> pB
			const dx = pB.cx - pA.cx, dy = pB.cy - pA.cy;
			const ax = e.px0 - e.mx, ay = e.py0 - e.my;
			const cross = dx * ay - dy * ax;
			const pt0 = { x: e.px0, y: e.py0, z: e.mz };
			const pt1 = { x: e.px1, y: e.py1, z: e.mz };
			seg_Portals.push(cross >= 0 ? { L: pt0, R: pt1 } : { L: pt1, R: pt0 });
			approx_Walk_M += Math.hypot(e.mx - seg_Prev_Mid.x, e.my - seg_Prev_Mid.y, e.mz - seg_Prev_Mid.z);
			seg_Prev_Mid = { x: e.mx, y: e.my, z: e.mz };
		}
		else
		{
			// Finish current continuous walk segment at takeoff point (e.x0, e.y0, e.z0)
			const takeoff = { x: e.x0, y: e.y0, z: e.z0 };
			const land = { x: e.x1, y: e.y1, z: e.z1 };
			flush_Walk_Segment(takeoff);
			const lk_Kind = e.kind === 1 ? "jump" : (e.kind === 2 ? "drop" : ((e.kind === 3 || e.kind === 4) ? "ladder" : (e.kind === 6 ? "walk" : "tp")));
			if(e.kind === 1) { jump_Count++; }
			else if(e.kind === 2) { drop_Count++; }
			if(e.kind !== 5)
			{
				offmesh_Dist_M += Math.hypot(land.x - takeoff.x, land.y - takeoff.y, land.z - takeoff.z);
			}
			const np_Land = to_Nav_Pt(land, pB.pkIdx, lk_Kind);
			np_Land.param = e.param;
			if(e.tp) { np_Land.tp_Id = e.tp.id; }
			nav_Pts.push(np_Land);
			seg_Start_Pt = land;
			seg_Prev_Mid = land;
			seg_Pk = pB.pkIdx;
		}
	}
	flush_Walk_Segment({ x: end_Pt.x, y: end_Pt.y, z: end_Pt.z });

	// Clean visual attachment onto exact pin centers when pin sits slightly inside an eroded altar/wall prop (<= 1.8m)
	if(nav_Pts.length >= 2)
	{
		if(Math.hypot(nav_Pts[0].u - start_Pt.raw_U, nav_Pts[0].v - start_Pt.raw_V) <= 9.0)
		{
			nav_Pts[0].u = Number(start_Pt.raw_U.toFixed(1));
			nav_Pts[0].v = Number(start_Pt.raw_V.toFixed(1));
		}
		const last = nav_Pts[nav_Pts.length - 1];
		if(Math.hypot(last.u - end_Pt.raw_U, last.v - end_Pt.raw_V) <= 9.0)
		{
			last.u = Number(end_Pt.raw_U.toFixed(1));
			last.v = Number(end_Pt.raw_V.toFixed(1));
		}
	}

	// Deduplicate cell sequence along corridor (keeps teleport link usage tracking & legacy callers 100% compatible!)
	const cell_Seq = [Number(from_Cell)];
	for(let i = 0; i < poly_Seq.length; i++)
	{
		const cid = polys[poly_Seq[i]].cellId;
		if(cid !== cell_Seq[cell_Seq.length - 1]) { cell_Seq.push(cid); }
	}
	if(Number(to_Cell) !== cell_Seq[cell_Seq.length - 1]) { cell_Seq.push(Number(to_Cell)); }

	// Compute exact continuous pulled 3D distance and refine ground travel time smoothly
	const final_Dist_M = pulled_Walk_M + offmesh_Dist_M;
	let door_Time_Sum = 0;
	for(let di = 0; di < doors_Crossed_Rev.length; di++) { door_Time_Sum += Number(doors_Crossed_Rev[di].cost_Sec || 0); }
	const raw_Move_Sec = Math.max(0, _nm_G[goal_P] - door_Time_Sum);
	const funnel_Ratio = (approx_Walk_M > 1.0 && pulled_Walk_M > 0.5)
		? Math.max(0.68, Math.min(1.02, pulled_Walk_M / approx_Walk_M))
		: 1.0;
	const final_Sec = door_Time_Sum + raw_Move_Sec * funnel_Ratio;

	return {
		reachable: true,
		cells: cell_Seq,
		nav_Pts: nav_Pts,
		dist_M: Math.round(final_Dist_M * 10) / 10,
		time_Sec: Math.round(final_Sec * 100) / 100,
		doors_Crossed: doors_Crossed_Rev,
		blocked_By: [],
		jump_Count: jump_Count,
		drop_Count: drop_Count
	};
}

function compute_Quest_3D_Path(quest, cell_Map, from_Cell, to_Cell, unlocked_Set, opts, phys, from_Node = null, to_Node = null)
{
	const start_Id = Number(from_Cell);
	const end_Id = Number(to_Cell);
	if(start_Id === end_Id && (!from_Node || !to_Node || from_Node.id === to_Node.id))
	{
		return { reachable: true, cells: [start_Id], nav_Pts: [], dist_M: 0, time_Sec: 0, doors_Crossed: [], blocked_By: [], jump_Count: 0, drop_Count: 0 };
	}
	// Primary Path Engine: Exact 0.20m 3D Convex Polygon NavMesh + Simple Stupid Funnel Algorithm!
	// NEVER fall back to coarse cell graph when NavMesh resolved both endpoints and returned unreachable —
	// that would leak through sealed walls, iron bars, or overpowering currents!
	let nm_Blocked_Fallback = null;
	if(quest && quest.navMesh && Array.isArray(quest.navMesh.polys) && quest.navMesh.polys.length > 0)
	{
		const nm_Res = compute_Quest_NavMesh_Path(quest, cell_Map, start_Id, end_Id, unlocked_Set, opts, phys, from_Node, to_Node);
		if(nm_Res)
		{
			return nm_Res;
		}
	}
	if(start_Id === end_Id)
	{
		return { reachable: true, cells: [start_Id], nav_Pts: [], dist_M: 0, time_Sec: 0, doors_Crossed: [], blocked_By: [], jump_Count: 0, drop_Count: 0 };
	}
	const g = get_Quest_Graph_Index(quest);
	if(!g || !g.id_To_Idx.has(start_Id) || !g.id_To_Idx.has(end_Id))
	{
		return nm_Blocked_Fallback || { reachable: false, cells: [], nav_Pts: [], dist_M: Infinity, time_Sec: Infinity, doors_Crossed: [], blocked_By: [], jump_Count: 0, drop_Count: 0 };
	}
	const f = compute_Quest_3D_Field(quest, start_Id, unlocked_Set, opts, phys, end_Id);
	const end_Idx = g.id_To_Idx.get(end_Id);
	if(!f.dist_Sec || !Number.isFinite(f.dist_Sec[end_Idx]))
	{
		if(nm_Blocked_Fallback) { return nm_Blocked_Fallback; }
		return {
			reachable: false,
			cells: [],
			nav_Pts: [],
			dist_M: Infinity,
			time_Sec: Infinity,
			doors_Crossed: [],
			blocked_By: Array.from(f.blocked_Doors_Hit.values()),
			jump_Count: 0,
			drop_Count: 0
		};
	}

	const path = [];
	const doors_Crossed_Rev = [];
	let cur = end_Idx;
	while(cur !== -1)
	{
		path.push(Number(g.cells[cur].id));
		const arr = f.prev_Door[cur];
		if(arr)
		{
			for(let di = arr.length - 1; di >= 0; di--) { doors_Crossed_Rev.push(arr[di]); }
		}
		cur = f.prev[cur];
	}
	path.reverse();
	doors_Crossed_Rev.reverse();
	return {
		reachable: true,
		cells: path,
		nav_Pts: [],
		dist_M: Math.round((f.dist_M[end_Idx] || 0) * 10) / 10,
		time_Sec: Math.round((f.dist_Sec[end_Idx] || 0) * 100) / 100,
		doors_Crossed: doors_Crossed_Rev,
		blocked_By: [],
		jump_Count: 0,
		drop_Count: 0
	};
}

function get_Node_Interaction_Sec(node)
{
	if(!node) { return 0; }
	if(node.interact_Sec !== undefined && Number.isFinite(Number(node.interact_Sec)))
	{
		return Math.max(0, Number(node.interact_Sec));
	}
	if(node.type === "key" || node.type === "crest" || node.type === "collect_item") { return DDO_QUEST_INTERACT_DEFAULTS.pickup_Sec; }
	if(node.type === "crest_socket" || node.type === "socket_item") { return DDO_QUEST_INTERACT_DEFAULTS.crest_Socket_Sec; }
	if(node.type === "puzzle_tile" || node.type === "puzzle_mirror" || node.type === "solve_puzzle")
	{
		const turns = Math.max(1, Number(node.avg_Turns || 3));
		return Number((turns * DDO_QUEST_INTERACT_DEFAULTS.puzzle_Turn_Sec).toFixed(1));
	}
	if(node.type === "lever" || node.type === "valve") { return DDO_QUEST_INTERACT_DEFAULTS.lever_Sec; }
	if(node.type === "talk_npc") { return DDO_QUEST_INTERACT_DEFAULTS.talk_Sec; }
	if(node.type === "chest") { return DDO_QUEST_INTERACT_DEFAULTS.chest_Sec; }
	if(node.type === "door") { return DDO_QUEST_INTERACT_DEFAULTS.door_Sec; }
	if(node.type === "collectable") { return DDO_QUEST_INTERACT_DEFAULTS.collectable_Sec; }
	if(node.type === "trap") { return DDO_QUEST_INTERACT_DEFAULTS.trap_Disable_Sec; }
	return 0;
}

function evaluate_Quest_Interior_Node_Weights(quest)
{
	const all_Matches = (typeof resolve_All_Table_Rows_For_Hub_Quest === "function")
		? resolve_All_Table_Rows_For_Hub_Quest(quest.quest_Name)
		: [];
	const row = all_Matches.length > 0 ? all_Matches[0].row : null;

	// Live table weights (dynamically synchronized with user's Experience, Collectable, Loot, Favor & Wishlist settings!)
	const base_XP = row ? Math.max(1, Number(row.base_Experience || 1000)) : 1200;
	const total_XP = row ? Math.max(base_XP, Number(row.total_Experience || base_XP)) : base_XP * 2.0;
	const row_XP_Weight = (row && typeof compute_Experience_Weight_For_Row === "function")
		? Math.max(0.01, Number(compute_Experience_Weight_For_Row(row) || 0))
		: (total_XP / 5000.0);
	const wt_Per_XP = row_XP_Weight / Math.max(1, total_XP);
	const col_Div = (typeof collectable_Weight_Input_Box_Element !== "undefined" && collectable_Weight_Input_Box_Element)
		? Number(collectable_Weight_Input_Box_Element.value || 0)
		: 20;
	const wt_Per_Collectable = (Number.isFinite(col_Div) && col_Div > 0) ? (1.0 / col_Div) : 0.05;
	const item_Custom_Wt = row ? Math.max(0, Number(row._expected_Item_Custom_Weight || 0)) : 0;
	const sxp_Div = (typeof sentient_Experience_Weight_Input_Box_Element !== "undefined" && sentient_Experience_Weight_Input_Box_Element)
		? Number(sentient_Experience_Weight_Input_Box_Element.value || 0)
		: 0;
	const sxp_Wt = (row && sxp_Div > 0) ? (Number(row.average_Sentient_Experience || 0) / sxp_Div) : 0;

	const row_Base_Wt = row ? Math.max(0.2, Number(row._base_Weight_No_Proximity || row.total_Weight || 1.0)) : 1.0;
	const row_Base_T = row ? Math.max(1.0, Number((row.base_Time && row.base_Time[active_Timing_Profile_Name]) || (row.base_Time && row.base_Time.Default) || 5.0)) : 5.0;
	const baseline_WT = row_Base_Wt / row_Base_T;

	const node_Weights = new Map();
	const nodes = quest.nodes || [];
	for(let i = 0; i < nodes.length; i++)
	{
		const n = nodes[i];
		let wt = 0;
		let breakdown = "";
		if(is_Mandatory_Spine_Node(n))
		{
			wt = row_Base_Wt;
			breakdown = "Mandatory Main Objective (completes quest worth " + row_Base_Wt.toFixed(2) + " wt)";
		}
		else if(n.type === "optional")
		{
			let opt_XP = 0;
			const opt_Share = (n.opt_Share !== undefined && Number(n.opt_Share) > 0) ? Number(n.opt_Share) : 1.0;
			if(row && Array.isArray(row.optional_Objectives) && n.opt_Match)
			{
				const rx = String(n.opt_Match).toLowerCase();
				const hit = row.optional_Objectives.find(o => String(o.title || "").toLowerCase().includes(rx));
				if(hit)
				{
					if(Number(hit.experience || 0) > 0)
					{
						opt_XP = Math.round(Number(hit.experience) * opt_Share);
					}
					else if(Number(hit.value || 0) > 0)
					{
						const mult = total_XP / Math.max(1, base_XP);
						opt_XP = Math.round(base_XP * Number(hit.value) * opt_Share * Math.max(1.0, mult * 0.72));
					}
				}
			}
			if(opt_XP <= 0)
			{
				// Approximate live optional XP using base XP * opt_Pct * effective XP multiplier
				const mult = total_XP / Math.max(1, base_XP);
				opt_XP = Math.round(base_XP * Number(n.opt_Pct || 0.15) * Math.max(1.0, mult * 0.72));
			}
			wt = opt_XP * wt_Per_XP;
			breakdown = "+" + opt_XP.toLocaleString() + " live opt XP → +" + wt.toFixed(3) + " wt";
		}
		else if(n.type === "chest")
		{
			const share = Number(n.chest_Share || 0.25);
			const loot_Wt = (item_Custom_Wt + sxp_Wt) * share;
			const base_Chest_Wt = 0.04; // Small baseline plat/random-loot/tome/renown value
			wt = loot_Wt + base_Chest_Wt;
			breakdown = (loot_Wt > 0.005 ? ("Named/Wishlist/SXP share +" + loot_Wt.toFixed(3) + " + ") : "") + "Chest loot +" + base_Chest_Wt.toFixed(2) + " = +" + wt.toFixed(3) + " wt";
		}
		else if(n.type === "collectable")
		{
			wt = wt_Per_Collectable;
			breakdown = "1× " + (n.node_Type || "Collectable") + " (1/" + (col_Div || "∞") + ") → +" + wt.toFixed(3) + " wt";
		}
		node_Weights.set(n.id, { weight: Number(wt.toFixed(4)), breakdown: breakdown });
	}
	return {
		row: row,
		row_Base_Wt: row_Base_Wt,
		row_Base_T: row_Base_T,
		baseline_WT: baseline_WT,
		wt_Per_Collectable: wt_Per_Collectable,
		node_Weights: node_Weights
	};
}

const _quest_Route_LRU_Cache = new Map();
const _QUEST_ROUTE_LRU_MAX = 16;

function invalidate_Quest_Interior_Route_Cache(quest_Key = "")
{
	if(!quest_Key) { _quest_Route_LRU_Cache.clear(); return; }
	const pfx = quest_Key + "|";
	for(const k of Array.from(_quest_Route_LRU_Cache.keys()))
	{
		if(k.startsWith(pfx)) { _quest_Route_LRU_Cache.delete(k); }
	}
}

/* ---------- Automated Crucible Maze Solver Wrapper (core lives in src/solvers/crucibleMaze.ts -> crucible_Maze_Solver.js) ---------- */
let _last_Crucible_Maze_Callout = "";

function copy_Crucible_Maze_Callout()
{
	const txt = String(_last_Crucible_Maze_Callout || "").trim();
	if(!txt) { return; }
	if(navigator && navigator.clipboard && typeof navigator.clipboard.writeText === "function")
	{
		navigator.clipboard.writeText(txt).then(
			function() { if(typeof show_Toast_Message === "function") { show_Toast_Message("Copied Maze /p callout to clipboard!", 2200); } },
			function() { if(typeof show_Toast_Message === "function") { show_Toast_Message(txt, 4500); } }
		);
	}
	else if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message(txt, 4500);
	}
}

/* ---------- Optional Sectional Stealth Evaluator (Always previews viability; active routing OFF by default) ---------- */
function evaluate_Quest_Sectional_Stealth(quest, steps, eng_Summary, opts, phys)
{
	if(!Array.isArray(steps) || steps.length === 0) { return null; }
	const is_Active = Boolean(opts && opts.stealth_Mode);
	const def_Prefs = (typeof quest_Stealth_Prefs !== "undefined" && quest_Stealth_Prefs) ? quest_Stealth_Prefs : { skill: 45, speed_Mode: "stealthy_fast", party_Mode: "auto" };
	const raw_Skill = (opts && opts.stealth_Skill !== undefined) ? opts.stealth_Skill : def_Prefs.skill;
	const skill = Math.max(0, Number(raw_Skill !== undefined ? raw_Skill : 45));
	const speed_Mode = String((opts && opts.stealth_Speed_Mode) || def_Prefs.speed_Mode || "stealthy_fast");
	const speed_Map = { sneak_base: 0.50, stealthy_fast: 0.75, shadowdancer: 0.95 };
	const sneak_Mult = speed_Map[speed_Mode] || 0.75;
	const party_Cfg = String((opts && opts.stealth_Party_Mode) || def_Prefs.party_Mode || "auto");
	const prow_Party = (typeof ddo_Prowess_Profile !== "undefined" && ddo_Prowess_Profile) ? Number(ddo_Prowess_Profile.party_Size || 1) : 1;
	const is_Grouped_Shared = (party_Cfg === "grouped") || (party_Cfg === "auto" && prow_Party >= 2);
	const is_Split_Wing = (party_Cfg === "split");

	if(is_Grouped_Shared)
	{
		return {
			enabled: is_Active,
			preview_Only: !is_Active,
			suppressed_Reason: "Suppressed in grouped shared-spine party (switch to Solo or Split Wing for isolated stealth legs)",
			stealth_Legs: 0,
			total_Saved_Sec: 0,
			leg_Map: new Map()
		};
	}

	// Build deep-water swim cell set (binary-verified 0x0C000935: Water branch overrides Sneak & uses Speed.Swim)
	const swim_Cell_Set = new Set();
	if(quest && Array.isArray(quest.edge_Modifiers))
	{
		for(let em = 0; em < quest.edge_Modifiers.length; em++)
		{
			const mod = quest.edge_Modifiers[em];
			if(!mod || !(mod.type === "water_current" || mod.current_Tier_Before !== undefined || mod.current_Tier_After !== undefined || Array.isArray(mod.flow_Chains))) { continue; }
			if(Array.isArray(mod.cells))
			{
				for(let ci = 0; ci < mod.cells.length; ci++) { swim_Cell_Set.add(Number(mod.cells[ci])); }
			}
			if(Array.isArray(mod.flow_Chains))
			{
				for(let fc = 0; fc < mod.flow_Chains.length; fc++)
				{
					const ch = mod.flow_Chains[fc];
					if(!Array.isArray(ch)) { continue; }
					for(let ci = 0; ci < ch.length; ci++) { swim_Cell_Set.add(Number(ch[ci])); }
				}
			}
		}
	}

	const el = (quest && quest.enemy_Layer) ? quest.enemy_Layer : null;
	const exact_Arr = (el && Array.isArray(el.exact)) ? el.exact : [];
	const room_Arr = (el && Array.isArray(el.rooms)) ? el.rooms : [];
	const leg_Map = new Map();
	let stealth_Legs = 0;
	let total_Saved_Sec = 0;

	// Check Phase 1 perception & 16m backstab-pull safety on each leg
	for(let s = 0; s < steps.length; s++)
	{
		const st = steps[s];
		const nd = st.node;
		if(!nd || st.used_DDoor) { continue; }
		const cell_Set = new Set((st.path_Cells || []).map(Number));
		const t_Run = Math.max(1.0, Number(st.travel_Sec || 0));
		const c_Combat = Math.max(0, Number(st.combat_Sec || 0));
		if(is_Split_Wing && nd.type !== "optional" && nd.type !== "lever" && nd.type !== "valve" && nd.type !== "collect_item") { continue; }
		// Mandatory kill objectives cannot be stealthed past
		if(nd.type === "kill_boss" || nd.type === "clear_gate_encounter") { continue; }

		// Gather nearby perception hazards along leg cells
		let has_TS = false, has_All_See = false, asleep_Cnt = 0, turret_Cnt = 0, max_Spot = 0, max_Listen = 0, nearby_Cnt = 0;
		const inspect_P = (p, cnt) =>
		{
			if(!p) { return; }
			nearby_Cnt += cnt;
			if(p.ts) { has_TS = true; }
			if(p.st === "All" || p.st === "AllSeeing") { has_All_See = true; }
			if(p.sl) { asleep_Cnt += Number(p.sl === true ? cnt : p.sl); }
			if(p.tu) { turret_Cnt += Number(p.tu === true ? cnt : p.tu); }
			max_Spot = Math.max(max_Spot, Number(p.sv || 0));
			max_Listen = Math.max(max_Listen, Number(p.hv || 0));
		};
		for(let ei = 0; ei < exact_Arr.length; ei++)
		{
			const ex = exact_Arr[ei];
			if(ex && cell_Set.has(Number(ex.c))) { inspect_P(ex.p, 1); }
		}
		for(let ri = 0; ri < room_Arr.length; ri++)
		{
			const rm = room_Arr[ri];
			if(rm && cell_Set.has(Number(rm.c))) { inspect_P(rm.p, Number(rm.cnt || 1)); }
		}
		if(nearby_Cnt === 0 && c_Combat < 6) { continue; }

		// Swim fraction along this leg: Water physics overrides Sneak speed (full Swim speed if stealthed before entering)
		let swim_Cnt = 0;
		if(swim_Cell_Set.size > 0 && cell_Set.size > 0)
		{
			cell_Set.forEach(cid => { if(swim_Cell_Set.has(cid)) { swim_Cnt++; } });
		}
		const swim_Frac = (cell_Set.size > 0 && swim_Cnt > 0) ? Math.min(1, swim_Cnt / cell_Set.size) : 0;

		// Compute perception DC & detection chance (asleep enemies & turrets are easier to slip by)
		const base_DC = Math.max(max_Spot, max_Listen, 22);
		const perc_Mod = (has_TS ? 14 : 0) + (has_All_See ? 18 : 0) - Math.min(10, asleep_Cnt * 1.5) - Math.min(6, turret_Cnt * 1.0);
		const eff_DC = Math.max(10, base_DC + perc_Mod);
		const detect_Prob = (skill >= eff_DC + 10) ? 0.05 : (skill >= eff_DC ? 0.22 : (skill >= eff_DC - 10 ? 0.55 : 0.90));
		// 16m backstab-pull safety check for interactables (levers, valves, chests, shrines)
		const is_Interact = (nd.type === "lever" || nd.type === "valve" || nd.type === "chest" || nd.type === "shrine" || nd.type === "collect_item");
		const backstab_Penalty_Sec = (is_Interact && nearby_Cnt > 0 && !has_All_See) ? (detect_Prob > 0.3 ? 4.0 : 1.5) : 0;

		const combat_Option_Sec = t_Run + Math.max(c_Combat, nearby_Cnt * 1.8);
		const zerg_DA_Risk = Math.min(28, nearby_Cnt * 1.6);
		const zerg_Option_Sec = t_Run + zerg_DA_Risk + (c_Combat * 0.35);
		const sneak_Travel_Sec = (t_Run * (1 - swim_Frac) / sneak_Mult) + (t_Run * swim_Frac);
		const stealth_Option_Sec = sneak_Travel_Sec + (c_Combat * detect_Prob) + backstab_Penalty_Sec;

		const best_Non_Stealth = Math.min(combat_Option_Sec, zerg_Option_Sec);
		const saved = best_Non_Stealth - stealth_Option_Sec;
		const recommended = (saved > 1.5) && (!has_All_See || skill >= eff_DC + 6);
		const vs_Lbl = (zerg_Option_Sec < combat_Option_Sec ? "Zerg" : "Combat");

		const rec = {
			step_Num: st.step_Num,
			active: is_Active,
			viable: recommended,
			recommended: recommended,
			has_Swim: swim_Cnt > 0,
			stealth_Sec: Number(stealth_Option_Sec.toFixed(1)),
			combat_Sec: Number(combat_Option_Sec.toFixed(1)),
			zerg_Sec: Number(zerg_Option_Sec.toFixed(1)),
			saved_Sec: Number(Math.max(0, saved).toFixed(1)),
			eff_DC: Math.round(eff_DC),
			detect_Pct: Math.round(detect_Prob * 100),
			has_TS: has_TS,
			has_All_See: has_All_See,
			nearby_Cnt: nearby_Cnt,
			backstab_Safe: !is_Interact || detect_Prob <= 0.35,
			note: (recommended && is_Active)
				? ("Stealth saves ~" + saved.toFixed(1) + "s (vs " + vs_Lbl + "; DC ~" + Math.round(eff_DC) + ", " + Math.round(detect_Prob * 100) + "% detect)")
				: (recommended
					? ("Stealth viable — saves ~" + saved.toFixed(1) + "s (enable 🥷 Stealth to activate; DC ~" + Math.round(eff_DC) + ", " + Math.round(detect_Prob * 100) + "% detect)")
					: (has_All_See ? "All-Seeing enemy blocks stealth" : ("Non-stealth faster (" + best_Non_Stealth.toFixed(1) + "s vs " + stealth_Option_Sec.toFixed(1) + "s sneak)")))
		};
		leg_Map.set(st.step_Num, rec);
		if(recommended)
		{
			stealth_Legs++;
			total_Saved_Sec += Math.max(0, saved);
		}
	}

	return {
		enabled: is_Active,
		preview_Only: !is_Active,
		suppressed_Reason: "",
		stealth_Legs: stealth_Legs,
		total_Saved_Sec: Number(total_Saved_Sec.toFixed(1)),
		skill: skill,
		speed_Mode: speed_Mode,
		party_Mode: party_Cfg,
		leg_Map: leg_Map
	};
}

function solve_Optimal_Quest_Interior_Route(quest_Key, options)
{
	if(typeof DDO_QUEST_INTERIOR_DATA === "undefined" || !DDO_QUEST_INTERIOR_DATA[quest_Key]) { return null; }
	const quest = DDO_QUEST_INTERIOR_DATA[quest_Key];
	let opts = options || get_Quest_Interior_Options_From_UI();
	const phys = get_Quest_Interior_Physics_Config(opts, quest);
	const val_Info = evaluate_Quest_Interior_Node_Weights(quest);
	const opt_Ov_Map_Key = quest_Interior_Optional_Overrides[quest_Key] ? JSON.stringify(quest_Interior_Optional_Overrides[quest_Key]) : "";
	const forced_WPs_Raw = get_Quest_Forced_Waypoints(quest_Key);
	const forced_WP_Key = forced_WPs_Raw.length > 0 ? JSON.stringify(forced_WPs_Raw) : "";
	const skipped_DD_Map = get_Quest_Skipped_DDoors_Map(quest_Key);
	const skipped_DD_Key = Object.keys(skipped_DD_Map).sort().join(",");
	const blocked_Walls_Map = get_Quest_Blocked_Walls_Map(quest_Key);
	const blocked_Walls_Key = Object.keys(blocked_Walls_Map).sort().join(",");
	let blocked_Wall_Edges = null;
	if(blocked_Walls_Key && Array.isArray(quest.random_Walls))
	{
		blocked_Wall_Edges = new Set();
		for(let wi = 0; wi < quest.random_Walls.length; wi++)
		{
			const rw = quest.random_Walls[wi];
			if(rw && blocked_Walls_Map[rw.id] && Array.isArray(rw.edge) && rw.edge.length === 2)
			{
				const ea = Number(rw.edge[0]), eb = Number(rw.edge[1]);
				blocked_Wall_Edges.add(ea + "|" + eb);
				blocked_Wall_Edges.add(eb + "|" + ea);
			}
		}
		if(blocked_Wall_Edges.size === 0) { blocked_Wall_Edges = null; }
	}
	const run_Opts = blocked_Wall_Edges ? Object.assign({}, opts, { _blocked_Wall_Edges: blocked_Wall_Edges }) : opts;
	const active_Variants = get_Active_Quest_Variant_Selection(quest_Key, quest);
	const variant_Key = Object.keys(active_Variants).length > 0 ? JSON.stringify(active_Variants) : "";
	const cache_Key = quest_Key + "|" + opts.route_Mode + "|" + (opts.has_Open_Lock ? 1 : 0) + (opts.has_Search ? 1 : 0) + (opts.has_Runes ? 1 : 0) + (opts.disarm_Traps ? 1 : 0) + (opts.include_Collectables ? 1 : 0)
		+ "|" + (opts.ddoor_Source || "none") + "," + Number(opts.ddoor_Scroll_Weight_Cost !== undefined ? opts.ddoor_Scroll_Weight_Cost : get_DDoor_Scroll_Weight_Cost()).toFixed(2) + "," + (opts.caster_Speed || "standard") + "," + (opts.has_Quicken ? 1 : 0) + "," + (opts.has_Longstrider ? 1 : 0)
		+ "|st:" + (opts.stealth_Mode ? 1 : 0) + "," + Number(opts.stealth_Skill || 45) + "," + (opts.stealth_Speed_Mode || "stealthy_fast") + "," + (opts.stealth_Party_Mode || "auto")
		+ "|" + phys.ground_MPS.toFixed(2) + "," + phys.swim_MPS.toFixed(2) + "," + phys.swim_Skill + "," + phys.ladder_MPS.toFixed(2) + "," + phys.jump_Skill + "," + (phys.feather_Fall ? 1 : 0)
		+ "|" + val_Info.row_Base_Wt.toFixed(3) + "," + val_Info.baseline_WT.toFixed(3) + "," + val_Info.wt_Per_Collectable.toFixed(4)
		+ "|" + (val_Info.row ? (Number(val_Info.row._expected_Item_Custom_Weight || 0).toFixed(3) + "," + Number(val_Info.row.average_Sentient_Experience || 0).toFixed(1)) : "0")
		+ "|" + opt_Ov_Map_Key + "|" + variant_Key + "|" + forced_WP_Key + "|" + skipped_DD_Key + "|" + blocked_Walls_Key;
	if(_quest_Route_LRU_Cache.has(cache_Key))
	{
		const hit = _quest_Route_LRU_Cache.get(cache_Key);
		_quest_Route_LRU_Cache.delete(cache_Key);
		_quest_Route_LRU_Cache.set(cache_Key, hit);
		// Refresh purely visual flags (floor_Filter, show_Wiring) on returned shallow clone so UI stays exact
		return Object.assign({}, hit, { opts: opts });
	}
	opts = run_Opts;

	const g_Idx = get_Quest_Graph_Index(quest);
	const cell_Map = g_Idx ? g_Idx.cell_Map : build_Quest_Cell_Index(quest);
	const base_Nodes = quest.nodes || [];
	const forced_WP_Nodes = forced_WPs_Raw.map(fw => ({
		id: fw.id,
		type: "forced_waypoint",
		label: fw.label || "Forced Waypoint",
		cell: Number(fw.cell),
		u: Number(fw.u),
		v: Number(fw.v),
		z: Number(fw.z || 0),
		_is_Forced_WP: true,
		after_Node_Id: String(fw.after_Node_Id || ""),
		before_Node_Id: String(fw.before_Node_Id || ""),
		source_Node_Id: String(fw.source_Node_Id || ""),
		interact_Sec: 0
	}));
	const nodes = forced_WP_Nodes.length > 0 ? base_Nodes.concat(forced_WP_Nodes) : base_Nodes;
	const node_By_Id = forced_WP_Nodes.length > 0 ? new Map(g_Idx ? g_Idx.node_By_Id : []) : (g_Idx ? g_Idx.node_By_Id : new Map());
	for(let fi = 0; fi < forced_WP_Nodes.length; fi++)
	{
		node_By_Id.set(forced_WP_Nodes[fi].id, forced_WP_Nodes[fi]);
	}

	const start_Node = nodes.find(n => n.type === "entrance" || n.type === "start") || nodes[0];
	if(!start_Node)
	{
		return {
			quest: quest,
			opts: opts,
			phys: phys,
			cell_Map: cell_Map,
			val_Info: val_Info,
			steps: [],
			node_Decisions: new Map(),
			summary: {
				total_Dist_M: 0,
				total_Travel_Sec: 0,
				total_Interact_Sec: 0,
				total_Combat_Sec: 0,
				total_Sec: 0,
				total_Opt_Wt: 0,
				routed_Count: 0,
				skipped_Count: 0
			}
		};
	}

	// State tracking (Quest Solver V2: satisfaction set + inventory tokens + tactical combat modifiers)
	const spawn_Cell = Number(start_Node.cell);
	const spawn_Cell_Obj = cell_Map.get(spawn_Cell) || null;
	const satisfied = new Set([start_Node.id]);
	const visited_Node_Ids = new Set([start_Node.id]);
	const token_Counts = new Map(); // token_Id -> qty acquired
	const combat_Modifiers = new Map(); // target_Node_Id -> cumulative combat_Delta_Sec (<0 saves time!)
	let variant_Extra_Travel_Sec = 0;
	const active_Variant_Notes = [];
	if(Array.isArray(quest.variant_Selectors))
	{
		for(let vi = 0; vi < quest.variant_Selectors.length; vi++)
		{
			const sel = quest.variant_Selectors[vi];
			const chosen_Id = active_Variants[sel.id];
			const opt_Obj = (sel.options || []).find(o => o.id === chosen_Id) || (sel.options && sel.options[0]);
			if(opt_Obj)
			{
				variant_Extra_Travel_Sec += Number(opt_Obj.extra_Travel_Sec || 0);
				if(opt_Obj.note) { active_Variant_Notes.push(sel.label + ": " + opt_Obj.note); }
			}
		}
	}
	const steps = []; // { step_Num, node, path_Cells, travel_Sec, interact_Sec, combat_Sec, total_Sec, dist_M, delta_Wt, delta_WT, reason, doors_Crossed, used_DDoor, ddoor_From_Cell, ddoor_To_Cell, ddoor_Cost_Sec, ddoor_Saved_Sec, ddoor_Cross_Block }
	const node_Decisions = new Map(); // id -> { routed: bool, step_Num, reason, delta_Wt, delta_Sec, delta_WT }
	let cur_Cell = spawn_Cell;
	let cur_Node = start_Node;
	let total_Travel_Sec = 0;
	let total_Interact_Sec = 0;
	let total_Combat_Sec = 0;
	let total_Dist_M = 0;
	let total_Opt_Wt = 0;
	let total_Jump_Count = 0;
	let total_Drop_Count = 0;
	const ddoor_Cfg = phys.ddoor || { enabled: false, allowed: false };
	const q_DDoor_Item = (quest && quest.quest_DDoor_Item && Number(quest.quest_DDoor_Item.charges || 0) > 0) ? quest.quest_DDoor_Item : null;
	let ddoor_Free_Uses_Left = (q_DDoor_Item && ddoor_Cfg.allowed !== false) ? Math.max(0, Number(q_DDoor_Item.charges || 0)) : 0;
	let ddoor_Free_Ready_At_Sec = 0;
	let ddoor_Ready_At_Sec = 0;
	let ddoor_Uses_Left = (ddoor_Cfg.enabled && ddoor_Cfg.allowed) ? Math.max(0, Number(ddoor_Cfg.charges || 0)) : 0;
	let ddoor_Count = 0;
	let ddoor_Free_Used = 0;
	let ddoor_Scrolls_Used = 0;
	let ddoor_Scroll_Wt_Total = 0;
	let ddoor_Saved_Total_Sec = 0;
	const scroll_Wt_Cost = Math.max(0, Number(opts.ddoor_Scroll_Weight_Cost !== undefined ? opts.ddoor_Scroll_Weight_Cost : get_DDoor_Scroll_Weight_Cost()));
	// Reference optimal route W/T for scroll economics: prefer active route planner average W/T if present, else quest baseline W/T
	let ref_Route_WT = Math.max(0.25, Number(val_Info.baseline_WT || 1.0));
	if(typeof last_Route_Planner_Summary !== "undefined" && last_Route_Planner_Summary && Number(last_Route_Planner_Summary.avg_WT || 0) > 0.25)
	{
		ref_Route_WT = Number(last_Route_Planner_Summary.avg_WT);
	}
	const min_Scroll_Save_Sec = (scroll_Wt_Cost > 0) ? Number(((scroll_Wt_Cost / ref_Route_WT) * 60.0).toFixed(1)) : 0;

	function get_Active_DDoor_Channel(cur_Elapsed)
	{
		if(!ddoor_Cfg.allowed) { return null; }
		// 1. Prefer quest-local free DDoor item (e.g. Dame Calla's Death's Door trinket in The Shadow Crypt: 2 free charges!)
		if(q_DDoor_Item && ddoor_Free_Uses_Left > 0 && cur_Elapsed + 0.01 >= ddoor_Free_Ready_At_Sec)
		{
			const c_Sec = Number(q_DDoor_Item.cast_Sec || 1.35);
			const s_Sec = Number(q_DDoor_Item.step_In_Sec || 0.8);
			return {
				channel: "quest_item",
				label: String(q_DDoor_Item.name || "Quest Trinket"),
				cast_Sec: c_Sec,
				step_In_Sec: s_Sec,
				total_InBlock_Sec: Number((c_Sec + s_Sec).toFixed(2)),
				cross_Block_Load_Sec: 2.5,
				cooldown_Sec: Number(q_DDoor_Item.cooldown_Sec || 30),
				is_Scroll: false,
				wt_Cost: 0,
				min_Save_Sec: 0.5
			};
		}
		// 2. Otherwise use player's configured Dimension Door source (respecting exact cooldown, charge cap, and Scroll Weight Cost!)
		if(ddoor_Cfg.enabled && ddoor_Uses_Left > 0 && cur_Elapsed + 0.01 >= ddoor_Ready_At_Sec)
		{
			const is_Scr = Boolean(ddoor_Cfg.is_Scroll);
			const req_Save = is_Scr ? Math.max(1.5, min_Scroll_Save_Sec) : ((ddoor_Uses_Left >= 50) ? 0.5 : 4.0);
			return {
				channel: "personal",
				label: String(ddoor_Cfg.label || "Dimension Door"),
				cast_Sec: Number(ddoor_Cfg.cast_Sec || 1.35),
				step_In_Sec: Number(ddoor_Cfg.step_In_Sec || 0.8),
				total_InBlock_Sec: Number(ddoor_Cfg.total_InBlock_Sec || 2.15),
				cross_Block_Load_Sec: Number(ddoor_Cfg.cross_Block_Load_Sec || 2.5),
				cooldown_Sec: Number(ddoor_Cfg.cooldown_Sec || 60),
				is_Scroll: is_Scr,
				wt_Cost: is_Scr ? scroll_Wt_Cost : 0,
				min_Save_Sec: req_Save
			};
		}
		return null;
	}

	function compute_DDoor_Jump_Cost(from_Cell_Id, chan_Override = null)
	{
		const cur_Elapsed = total_Travel_Sec + total_Interact_Sec + total_Combat_Sec;
		const ch = chan_Override || get_Active_DDoor_Channel(cur_Elapsed);
		if(!ch || !spawn_Cell_Obj) { return null; }
		const from_Obj = cell_Map.get(Number(from_Cell_Id));
		if(!from_Obj) { return null; }
		const dist_From_Spawn = Math.hypot(from_Obj.x - spawn_Cell_Obj.x, from_Obj.y - spawn_Cell_Obj.y);
		const is_Cross_Block = (dist_From_Spawn > 160.0) || Boolean(quest.multi_Chamber_Mode === "hub_spoke" && Math.hypot(from_Obj.u - spawn_Cell_Obj.u, from_Obj.v - spawn_Cell_Obj.v) > 220);
		const load_Sec = is_Cross_Block ? Number(ch.cross_Block_Load_Sec || 2.5) : 0;
		const total_Sec = Number((Number(ch.total_InBlock_Sec || 2.15) + load_Sec).toFixed(2));
		return { cost_Sec: total_Sec, load_Sec: load_Sec, is_Cross_Block: is_Cross_Block, channel: ch };
	}

	function compute_Best_Path_With_DDoor(from_Cell_Id, to_Cell_Id, allow_DDoor = true, from_Node = null, to_Node = null, override_Opts = null)
	{
		const use_Opts = override_Opts || opts;
		const direct = compute_Quest_3D_Path(quest, cell_Map, from_Cell_Id, to_Cell_Id, satisfied, use_Opts, phys, from_Node, to_Node);
		if(!allow_DDoor || !ddoor_Cfg.allowed) { return direct; }
		if(to_Node && skipped_DD_Map[to_Node.id]) { return direct; }
		const f_Id = Number(from_Cell_Id);
		const t_Id = Number(to_Cell_Id);
		if(f_Id === spawn_Cell || t_Id === spawn_Cell || f_Id === t_Id) { return direct; }
		const cur_Elapsed = total_Travel_Sec + total_Interact_Sec + total_Combat_Sec;
		const ch = get_Active_DDoor_Channel(cur_Elapsed);
		if(!ch) { return direct; }
		const dd_Info = compute_DDoor_Jump_Cost(f_Id, ch);
		if(!dd_Info) { return direct; }
		const from_Spawn = compute_Quest_3D_Path(quest, cell_Map, spawn_Cell, t_Id, satisfied, opts, phys, start_Node, to_Node);
		if(!from_Spawn.reachable) { return direct; }
		const dd_Total = Number((dd_Info.cost_Sec + from_Spawn.time_Sec).toFixed(2));
		// Respect exact savings margin: 0.5s for unlimited spell/SLA or free quest trinket, 4s for limited per-rest charges, or Scroll Weight Cost / Route W/T break-even for Scrolls!
		const dd_Margin = Number(ch.min_Save_Sec || 0.5);
		if(!direct.reachable || (dd_Total + dd_Margin < direct.time_Sec))
		{
			const saved = direct.reachable ? Number((direct.time_Sec - dd_Total).toFixed(1)) : 0;
			return {
				reachable: true,
				cells: from_Spawn.cells,
				nav_Pts: from_Spawn.nav_Pts || [],
				dist_M: from_Spawn.dist_M,
				time_Sec: dd_Total,
				doors_Crossed: from_Spawn.doors_Crossed,
				blocked_By: [],
				jump_Count: from_Spawn.jump_Count || 0,
				drop_Count: from_Spawn.drop_Count || 0,
				used_DDoor: true,
				ddoor_Channel: ch.channel,
				ddoor_Item_Label: ch.label,
				ddoor_Is_Scroll: Boolean(ch.is_Scroll),
				ddoor_Scroll_Wt: Number(ch.wt_Cost || 0),
				ddoor_CD_Sec: Number(ch.cooldown_Sec || 60),
				ddoor_From_Cell: f_Id,
				ddoor_To_Cell: spawn_Cell,
				ddoor_From_Node_Id: from_Node ? from_Node.id : "",
				ddoor_From_Pt: from_Node ? { u: Number(from_Node.u), v: Number(from_Node.v) } : null,
				ddoor_To_Pt: start_Node ? { u: Number(start_Node.u), v: Number(start_Node.v) } : null,
				ddoor_Cost_Sec: dd_Info.cost_Sec,
				ddoor_Load_Sec: dd_Info.load_Sec,
				ddoor_Cross_Block: dd_Info.is_Cross_Block,
				ddoor_Saved_Sec: saved
			};
		}
		return direct;
	}

	node_Decisions.set(start_Node.id, { routed: true, step_Num: 0, reason: "Quest Entrance (Start)", delta_Wt: 0, delta_Sec: 0, delta_WT: 0 });
	let crucible_Maze_Sol = null;
	let crucible_Maze_Expanded = false;

	function record_Visit(target_Node, path_Res, reason_Txt, wt_Credit)
	{
		// Mark any doors crossed along the way as now unlocked/opened so return trips don't re-pay 3s!
		// Directional trap-room entries (entry_Only: true) slam the gates behind you without unlocking them — exiting triggers the lever pull!
		for(let d = 0; d < path_Res.doors_Crossed.length; d++)
		{
			const dc = path_Res.doors_Crossed[d];
			if(dc.entry_Only) { continue; }
			satisfied.add(dc.door.id);
			if(!node_Decisions.has(dc.door.id))
			{
				node_Decisions.set(dc.door.id, { routed: true, step_Num: 0, reason: "Opened en route: " + dc.via, delta_Wt: 0, delta_Sec: dc.cost_Sec, delta_WT: 0 });
			}
		}
		let i_Sec = get_Node_Interaction_Sec(target_Node);
		if(target_Node && target_Node.maze_Solver === "crucible_cunning")
		{
			if(crucible_Maze_Expanded)
			{
				// All Maze walking & valve/crest/socket interactions were already recorded as individual legs!
				i_Sec = 1.5;
			}
			else
			{
				const cfg_Sel = (active_Variants && active_Variants.crucible_crest_config) || "adaptive";
				const strat_Sel = (active_Variants && active_Variants.crucible_maze_strategy) || "through_wall";
				const p_Size = (typeof ddo_Prowess_Profile !== "undefined" && ddo_Prowess_Profile) ? Number(ddo_Prowess_Profile.party_Size || 1) : 1;
				const maze_Opts = Object.assign({}, opts, {
					party_Size: p_Size,
					strategy: strat_Sel,
					move_Speed_Mps: (phys && Number(phys.ground_MPS)) ? Number(phys.ground_MPS) : 11.2
				});
				if(typeof solve_Crucible_Maze_State_Space === "function")
				{
					crucible_Maze_Sol = solve_Crucible_Maze_State_Space(cfg_Sel, maze_Opts);
					if(crucible_Maze_Sol && Number.isFinite(crucible_Maze_Sol.total_Sec))
					{
						i_Sec = crucible_Maze_Sol.total_Sec;
						_last_Crucible_Maze_Callout = crucible_Maze_Sol.party_Callout || "";
					}
				}
			}
		}
		const raw_C_Sec = Math.max(0, Number(target_Node.combat_Sec || 0));
		let c_Sec = (raw_C_Sec > 0 && typeof scale_Quest_Encounter_Combat_Sec === "function")
			? scale_Quest_Encounter_Combat_Sec(raw_C_Sec, target_Node, quest)
			: raw_C_Sec;
		// Apply any accumulated tactical sabotage reductions targeting this fight (e.g. Crucible Arena!)
		if(combat_Modifiers.has(target_Node.id))
		{
			c_Sec = Math.max(raw_C_Sec > 0 ? 4.0 : 0, c_Sec + combat_Modifiers.get(target_Node.id));
		}
		if(target_Node.modifies_Node_Id && Number(target_Node.combat_Delta_Sec || 0) !== 0)
		{
			let d_C = Number(target_Node.combat_Delta_Sec);
			if(target_Node.reaper_Scale && d_C < 0 && typeof scale_Quest_Encounter_Combat_Sec === "function")
			{
				const tgt_N = node_By_Id.get(target_Node.modifies_Node_Id) || target_Node;
				d_C = -scale_Quest_Encounter_Combat_Sec(-d_C, tgt_N, quest);
			}
			combat_Modifiers.set(target_Node.modifies_Node_Id, (combat_Modifiers.get(target_Node.modifies_Node_Id) || 0) + d_C);
		}
		if(target_Node.gives_Token && target_Node.gives_Token.token_Id)
		{
			const tk = String(target_Node.gives_Token.token_Id);
			token_Counts.set(tk, (token_Counts.get(tk) || 0) + Math.max(1, Number(target_Node.gives_Token.qty || 1)));
		}
		const t_Sec = path_Res.time_Sec;
		const sum_Sec = t_Sec + i_Sec + c_Sec;

		if(path_Res.used_DDoor)
		{
			const cast_Elapsed = total_Travel_Sec + total_Interact_Sec + total_Combat_Sec;
			if(path_Res.ddoor_Channel === "quest_item")
			{
				ddoor_Free_Ready_At_Sec = cast_Elapsed + Math.max(0, Number(path_Res.ddoor_CD_Sec || 30));
				ddoor_Free_Uses_Left = Math.max(0, ddoor_Free_Uses_Left - 1);
				ddoor_Free_Used++;
			}
			else
			{
				ddoor_Ready_At_Sec = cast_Elapsed + Math.max(0, Number(path_Res.ddoor_CD_Sec || ddoor_Cfg.cooldown_Sec || 60));
				ddoor_Uses_Left = Math.max(0, ddoor_Uses_Left - 1);
				if(path_Res.ddoor_Is_Scroll)
				{
					ddoor_Scrolls_Used++;
					ddoor_Scroll_Wt_Total += Number(path_Res.ddoor_Scroll_Wt || 0);
				}
			}
			ddoor_Count++;
			ddoor_Saved_Total_Sec += Math.max(0, Number(path_Res.ddoor_Saved_Sec || 0));
		}

		total_Travel_Sec += t_Sec;
		total_Interact_Sec += i_Sec;
		total_Combat_Sec += c_Sec;
		total_Dist_M += path_Res.dist_M;
		total_Jump_Count += Number(path_Res.jump_Count || 0);
		total_Drop_Count += Number(path_Res.drop_Count || 0);
		if(!is_Mandatory_Spine_Node(target_Node)) { total_Opt_Wt += wt_Credit; }

		satisfied.add(target_Node.id);
		visited_Node_Ids.add(target_Node.id);
		cur_Cell = Number(target_Node.cell);
		cur_Node = target_Node;

		// Also auto-mark any doors whose prerequisites (AND / OR / M-of-N) are now met as remotely opened
		for(let i = 0; i < nodes.length; i++)
		{
			const dn = nodes[i];
			if(dn.type !== "door" || satisfied.has(dn.id) || Number(dn.interact_Sec || 0) !== 0) { continue; }
			const d_Reqs = Array.isArray(dn.requires) ? dn.requires : [];
			const d_Any = Array.isArray(dn.requires_Any) ? dn.requires_Any : [];
			const d_Cnt = Math.max(0, Number(dn.requires_Count || 0));
			const any_Met = d_Any.length > 0 && d_Any.some(r => satisfied.has(r));
			const cnt_Met = d_Cnt > 0 && d_Reqs.length > 0 && d_Reqs.filter(r => satisfied.has(r)).length >= d_Cnt;
			const all_Met = d_Cnt === 0 && d_Reqs.length > 0 && d_Reqs.every(r => satisfied.has(r));
			if(any_Met || cnt_Met || all_Met)
			{
				satisfied.add(dn.id);
				const src_Ids = any_Met ? d_Any.filter(r => satisfied.has(r)) : d_Reqs.filter(r => satisfied.has(r));
				node_Decisions.set(dn.id, { routed: true, step_Num: 0, reason: "Unlocked remotely by " + src_Ids.map(r => (node_By_Id.get(r) || { label: r }).label).join(" + "), delta_Wt: 0, delta_Sec: 0, delta_WT: 0 });
			}
		}

		const step_Num = steps.length + 1;
		const d_WT = sum_Sec > 0.5 ? (wt_Credit / (sum_Sec / 60.0)) : 0;
		const dd_Src_Tag = path_Res.used_DDoor
			? (path_Res.ddoor_Channel === "quest_item"
				? ("🪞 " + (path_Res.ddoor_Item_Label || "Quest Trinket") + " (Free)")
				: (path_Res.ddoor_Is_Scroll
					? ("📜 DDoor Scroll (−" + Number(path_Res.ddoor_Scroll_Wt || 0).toFixed(2) + " wt)")
					: "🌀 Dimension Door"))
			: "";
		const dd_Reason = path_Res.used_DDoor
			? (" [" + dd_Src_Tag + " → Entrance" + (path_Res.ddoor_Saved_Sec > 0 ? (", saves " + Math.round(path_Res.ddoor_Saved_Sec) + "s") : "") + "]")
			: "";
		const prev_Step_Collapse = (target_Node.collapse_With_Prev_Id && steps.length > 0 && steps[steps.length - 1].node && steps[steps.length - 1].node.id === target_Node.collapse_With_Prev_Id && !path_Res.used_DDoor && Number(path_Res.dist_M || 0) <= 5.0)
			? steps[steps.length - 1]
			: null;
		if(prev_Step_Collapse)
		{
			prev_Step_Collapse.interact_Sec = Number((Number(prev_Step_Collapse.interact_Sec || 0) + i_Sec).toFixed(1));
			prev_Step_Collapse.combat_Sec = Number((Number(prev_Step_Collapse.combat_Sec || 0) + c_Sec).toFixed(1));
			prev_Step_Collapse.total_Sec = Number((Number(prev_Step_Collapse.total_Sec || 0) + sum_Sec).toFixed(1));
			prev_Step_Collapse.delta_Wt = Number((Number(prev_Step_Collapse.delta_Wt || 0) + wt_Credit).toFixed(3));
			prev_Step_Collapse.node = Object.assign({}, prev_Step_Collapse.node, {
				label: target_Node.collapsed_Label || (prev_Step_Collapse.node.label + " (×2)")
			});
			prev_Step_Collapse.reason = (prev_Step_Collapse.reason || "") + " + Combined back-to-back talk";
			node_Decisions.set(target_Node.id, {
				routed: true,
				step_Num: prev_Step_Collapse.step_Num,
				reason: "Combined back-to-back into Step #" + prev_Step_Collapse.step_Num + " (" + prev_Step_Collapse.node.label + ")",
				delta_Wt: wt_Credit,
				delta_Sec: sum_Sec,
				delta_WT: 0
			});
			return;
		}
		steps.push({
			step_Num: step_Num,
			node: target_Node,
			path_Cells: path_Res.cells,
			nav_Pts: Array.isArray(path_Res.nav_Pts) ? path_Res.nav_Pts : [],
			valve_State: path_Res.valve_State || null,
			jump_Count: Number(path_Res.jump_Count || 0),
			drop_Count: Number(path_Res.drop_Count || 0),
			travel_Sec: Number(t_Sec.toFixed(1)),
			interact_Sec: Number(i_Sec.toFixed(1)),
			combat_Sec: Number(c_Sec.toFixed(1)),
			total_Sec: Number(sum_Sec.toFixed(1)),
			dist_M: path_Res.dist_M,
			delta_Wt: Number(wt_Credit.toFixed(3)),
			delta_WT: Number(d_WT.toFixed(2)),
			reason: reason_Txt + dd_Reason,
			doors_Crossed: path_Res.doors_Crossed,
			after_Completion: Boolean(quest_Completed_Flag),
			used_DDoor: Boolean(path_Res.used_DDoor),
			ddoor_Channel: path_Res.used_DDoor ? (path_Res.ddoor_Channel || "personal") : "",
			ddoor_Item_Label: path_Res.used_DDoor ? (path_Res.ddoor_Item_Label || "") : "",
			ddoor_Is_Scroll: Boolean(path_Res.used_DDoor && path_Res.ddoor_Is_Scroll),
			ddoor_Scroll_Wt: path_Res.used_DDoor ? Number(path_Res.ddoor_Scroll_Wt || 0) : 0,
			ddoor_From_Cell: path_Res.used_DDoor ? path_Res.ddoor_From_Cell : -1,
			ddoor_To_Cell: path_Res.used_DDoor ? path_Res.ddoor_To_Cell : -1,
			ddoor_From_Node_Id: path_Res.used_DDoor ? (path_Res.ddoor_From_Node_Id || "") : "",
			ddoor_From_Pt: path_Res.used_DDoor ? (path_Res.ddoor_From_Pt || null) : null,
			ddoor_To_Pt: path_Res.used_DDoor ? (path_Res.ddoor_To_Pt || null) : null,
			ddoor_Cost_Sec: path_Res.used_DDoor ? Number(path_Res.ddoor_Cost_Sec || 0) : 0,
			ddoor_Load_Sec: path_Res.used_DDoor ? Number(path_Res.ddoor_Load_Sec || 0) : 0,
			ddoor_Cross_Block: Boolean(path_Res.ddoor_Cross_Block),
			ddoor_Saved_Sec: path_Res.used_DDoor ? Number(path_Res.ddoor_Saved_Sec || 0) : 0
		});
		node_Decisions.set(target_Node.id, {
			routed: true,
			step_Num: step_Num,
			after_Completion: Boolean(quest_Completed_Flag),
			reason: reason_Txt + dd_Reason,
			delta_Wt: Number(wt_Credit.toFixed(3)),
			delta_Sec: Number(sum_Sec.toFixed(1)),
			delta_WT: Number(d_WT.toFixed(2))
		});
	}

	function estimate_Node_Quick_Sec(node_Id)
	{
		const n = node_By_Id.get(node_Id);
		if(!n) { return Infinity; }
		const p = compute_Quest_3D_Path(quest, cell_Map, cur_Cell, n.cell, satisfied, opts, phys);
		if(p.reachable) { return p.time_Sec + get_Node_Interaction_Sec(n) + Math.max(0, Number(n.combat_Sec || 0)); }
		const cA = cell_Map.get(cur_Cell);
		const cB = cell_Map.get(Number(n.cell));
		if(cA && cB)
		{
			return Math.hypot(cB.x - cA.x, cB.y - cA.y, cB.z - cA.z) / phys.ground_MPS + 15.0;
		}
		return 9999;
	}

	function satisfy_Node_Prereqs(host_Node, reason_Prefix, depth_Guard, visiting_Set)
	{
		const reqs_Any = Array.isArray(host_Node.requires_Any) ? host_Node.requires_Any : [];
		if(reqs_Any.length > 0 && !reqs_Any.some(r => satisfied.has(r)))
		{
			// OR-gate: precompute 3D travel time once per candidate before sorting!
			const keyed_Any = reqs_Any.map(id => ({ id: id, sec: estimate_Node_Quick_Sec(id) }));
			keyed_Any.sort((a, b) => a.sec - b.sec);
			const cands = keyed_Any.map(x => x.id);
			let any_Ok = false;
			for(let ci = 0; ci < cands.length; ci++)
			{
				const cn = node_By_Id.get(cands[ci]);
				if(!cn) { continue; }
				const rw = val_Info.node_Weights.get(cn.id);
				if(resolve_And_Visit(cn, reason_Prefix + host_Node.label, rw ? rw.weight : 0, depth_Guard + 1, visiting_Set))
				{
					any_Ok = true;
					break;
				}
			}
			if(!any_Ok) { return false; }
		}

		const reqs = Array.isArray(host_Node.requires) ? host_Node.requires : [];
		if(reqs.length === 0) { return true; }
		const req_Count = Math.max(0, Number(host_Node.requires_Count || 0));
		if(req_Count > 0)
		{
			let met = 0;
			const unsat = [];
			for(let r = 0; r < reqs.length; r++)
			{
				if(satisfied.has(reqs[r])) { met++; }
				else { unsat.push(reqs[r]); }
			}
			if(met >= req_Count) { return true; }
			const keyed_Unsat = unsat.map(id => ({ id: id, sec: estimate_Node_Quick_Sec(id) }));
			keyed_Unsat.sort((a, b) => a.sec - b.sec);
			for(let ui = 0; ui < keyed_Unsat.length && met < req_Count; ui++)
			{
				const rn = node_By_Id.get(keyed_Unsat[ui].id);
				if(!rn) { continue; }
				const rw = val_Info.node_Weights.get(rn.id);
				if(resolve_And_Visit(rn, reason_Prefix + host_Node.label, rw ? rw.weight : 0, depth_Guard + 1, visiting_Set))
				{
					met++;
				}
			}
			return met >= req_Count;
		}

		// When a node requires 2+ unordered non-door prerequisites (e.g. 3 Crests for Sockets, 4 Horns, 4 Colored Gears),
		// optimize their visit order with destination-aware 3D TSP ending closest to host_Node.cell!
		const unsat_Nodes = [];
		let can_TSP_Reqs = (reqs.length >= 2);
		for(let r = 0; r < reqs.length; r++)
		{
			const r_Id = reqs[r];
			if(satisfied.has(r_Id)) { continue; }
			const r_Node = node_By_Id.get(r_Id);
			if(!r_Node) { continue; }
			if(r_Node.type === "door") { can_TSP_Reqs = false; }
			unsat_Nodes.push(r_Node);
		}
		if(can_TSP_Reqs && unsat_Nodes.length >= 2)
		{
			const id_Set = new Set(unsat_Nodes.map(x => x.id));
			const has_Internal_Dep = unsat_Nodes.some(x => Array.isArray(x.requires) && x.requires.some(r => id_Set.has(r)));
			if(!has_Internal_Dep)
			{
				// Include any eligible unvisited Forced Waypoints inside the parallel TSP wing (e.g. Heyton's 3 Crests + West Waypoint!)
				// so the solver evaluates DDoor, secret doors, trap-gate levers, and all permutations globally!
				const tsp_List = unsat_Nodes.slice();
				if(forced_WP_Nodes.length > 0)
				{
					const host_Idx = raw_Objectives.findIndex(o => o.id === host_Node.id);
					const later_Objs = host_Idx >= 0 ? raw_Objectives.slice(host_Idx + 1) : [];
					for(let fi = 0; fi < forced_WP_Nodes.length; fi++)
					{
						const fwp = forced_WP_Nodes[fi];
						if(visited_Node_Ids.has(fwp.id) || (visiting_Set && visiting_Set.has(fwp.id))) { continue; }
						const after_Ok = !fwp.after_Node_Id || visited_Node_Ids.has(fwp.after_Node_Id) || id_Set.has(fwp.after_Node_Id);
						if(!after_Ok) { continue; }
						const forced_Here = (fwp.before_Node_Id === host_Node.id || id_Set.has(fwp.before_Node_Id));
						const allowed_Here = forced_Here || !fwp.before_Node_Id || later_Objs.some(lo => lo.id === fwp.before_Node_Id);
						if(!allowed_Here) { continue; }
						let include_In_Wing = forced_Here;
						if(!include_In_Wing)
						{
							// Include unconstrained waypoint in this parallel wing unless it's strictly closer to a distinct far-off later stage!
							const cf = cell_Map.get(Number(fwp.cell));
							if(!cf || later_Objs.length === 0) { include_In_Wing = true; }
							else
							{
								let min_Wing_D = Infinity;
								for(let wi = 0; wi < unsat_Nodes.length; wi++)
								{
									const cw = cell_Map.get(Number(unsat_Nodes[wi].cell));
									if(cw) { const d = Math.hypot(cw.x - cf.x, cw.y - cf.y, cw.z - cf.z); if(d < min_Wing_D) { min_Wing_D = d; } }
								}
								const cs0 = cell_Map.get(Number(cur_Cell));
								if(cs0) { min_Wing_D = Math.min(min_Wing_D, Math.hypot(cs0.x - cf.x, cs0.y - cf.y, cs0.z - cf.z)); }
								const ch0 = cell_Map.get(Number(host_Node.cell));
								if(ch0) { min_Wing_D = Math.min(min_Wing_D, Math.hypot(ch0.x - cf.x, ch0.y - cf.y, ch0.z - cf.z)); }
								let min_Later_D = Infinity;
								for(let li = 0; li < later_Objs.length; li++)
								{
									const cl = cell_Map.get(Number(later_Objs[li].cell));
									if(cl) { const d = Math.hypot(cl.x - cf.x, cl.y - cf.y, cl.z - cf.z); if(d < min_Later_D) { min_Later_D = d; } }
								}
								include_In_Wing = (min_Wing_D <= min_Later_D + 12.0);
							}
						}
						if(include_In_Wing && tsp_List.length < 7)
						{
							tsp_List.push(fwp);
						}
					}
				}
				const prec_Pairs = [];
				for(let ti = 0; ti < tsp_List.length; ti++)
				{
					const tn = tsp_List[ti];
					if(!tn._is_Forced_WP) { continue; }
					if(tn.after_Node_Id)
					{
						const ai = tsp_List.findIndex(x => x.id === tn.after_Node_Id);
						if(ai >= 0) { prec_Pairs.push([ai + 1, ti + 1]); }
					}
					if(tn.before_Node_Id)
					{
						const bi = tsp_List.findIndex(x => x.id === tn.before_Node_Id);
						if(bi >= 0) { prec_Pairs.push([ti + 1, bi + 1]); }
					}
				}
				const ordered_Reqs = order_Parallel_Objectives_TSP(tsp_List, cur_Cell, Number(host_Node.cell), prec_Pairs);
				for(let oi = 0; oi < ordered_Reqs.length; oi++)
				{
					const rn = ordered_Reqs[oi];
					if(satisfied.has(rn.id)) { continue; }
					const rw = val_Info.node_Weights.get(rn.id);
					const r_Txt = rn._is_Forced_WP ? "Forced Waypoint (optimal wing slot)" : (reason_Prefix + host_Node.label);
					if(!resolve_And_Visit(rn, r_Txt, rw ? rw.weight : 0, depth_Guard + 1, visiting_Set)) { return false; }
				}
				return true;
			}
		}

		for(let r = 0; r < reqs.length; r++)
		{
			const r_Id = reqs[r];
			if(satisfied.has(r_Id)) { continue; }
			const r_Node = node_By_Id.get(r_Id);
			if(!r_Node) { continue; }
			if(r_Node.type === "door")
			{
				const chk = is_Quest_Door_Passable(r_Node, satisfied, opts, cur_Cell, r_Node.cell, quest);
				if(!chk.pass)
				{
					if(!satisfy_Node_Prereqs(r_Node, "Unlock prerequisite for ", depth_Guard + 1, visiting_Set)) { return false; }
					const chk2 = is_Quest_Door_Passable(r_Node, satisfied, opts, cur_Cell, r_Node.cell, quest);
					if(!chk2.pass) { return false; }
				}
				const dp = compute_Best_Path_With_DDoor(cur_Cell, r_Node.cell, true, cur_Node, r_Node);
				if(dp.reachable)
				{
					const chk_F = is_Quest_Door_Passable(r_Node, satisfied, opts, cur_Cell, r_Node.cell, quest);
					record_Visit(r_Node, dp, "Open " + r_Node.label + " (" + chk_F.via + ")", 0);
				}
			}
			else
			{
				const rw = val_Info.node_Weights.get(r_Node.id);
				if(!resolve_And_Visit(r_Node, reason_Prefix + host_Node.label, rw ? rw.weight : 0, depth_Guard + 1, visiting_Set)) { return false; }
			}
		}
		return true;
	}

	// Recursive prerequisite resolver: unlocks any door/key/lever/crest/encounter blocking target_Node
	function resolve_And_Visit(target_Node, reason_Txt, wt_Credit, depth_Guard, visiting_Set)
	{
		if(depth_Guard > 12 || visited_Node_Ids.has(target_Node.id)) { return true; }
		const active_Set = visiting_Set || new Set();
		if(active_Set.has(target_Node.id)) { return false; }
		active_Set.add(target_Node.id);

		try
		{
			// 0. If any user-defined Forced Waypoint has post-requisite before_Node_Id === target_Node.id, visit it FIRST!
			if(forced_WP_Nodes.length > 0 && !target_Node._is_Forced_WP)
			{
				for(let fi = 0; fi < forced_WP_Nodes.length; fi++)
				{
					const fwp = forced_WP_Nodes[fi];
					if(visited_Node_Ids.has(fwp.id) || active_Set.has(fwp.id)) { continue; }
					if(fwp.before_Node_Id === target_Node.id && (!fwp.after_Node_Id || visited_Node_Ids.has(fwp.after_Node_Id)))
					{
						resolve_And_Visit(fwp, "Forced Waypoint (before " + _sanitize_Quest_Display_Label(target_Node.label) + ")", 0, depth_Guard + 1, active_Set);
					}
				}
			}

			// 1. First satisfy explicit node.requires / requires_Any / requires_Count
			if(!satisfy_Node_Prereqs(target_Node, "Prerequisite for ", depth_Guard, active_Set)) { return false; }

			// 1B. Re-check any Forced Waypoint unlocked AFTER target_Node's prerequisites completed (e.g. After Step X & Before Step Y!)
			if(forced_WP_Nodes.length > 0 && !target_Node._is_Forced_WP)
			{
				for(let fi = 0; fi < forced_WP_Nodes.length; fi++)
				{
					const fwp = forced_WP_Nodes[fi];
					if(visited_Node_Ids.has(fwp.id) || active_Set.has(fwp.id)) { continue; }
					if(fwp.before_Node_Id === target_Node.id && (!fwp.after_Node_Id || visited_Node_Ids.has(fwp.after_Node_Id)))
					{
						resolve_And_Visit(fwp, "Forced Waypoint (before " + _sanitize_Quest_Display_Label(target_Node.label) + ")", 0, depth_Guard + 1, active_Set);
					}
				}
			}

			// 1C. Expand Crucible Maze of Cunning into physical NavMesh legs through every valve, crest & crest socket!
			if(target_Node && target_Node.maze_Solver === "crucible_cunning" && !crucible_Maze_Expanded && typeof solve_Crucible_Maze_State_Space === "function")
			{
				const cfg_Sel = (active_Variants && active_Variants.crucible_crest_config) || "adaptive";
				const strat_Sel = (active_Variants && active_Variants.crucible_maze_strategy) || "through_wall";
				const p_Size = (typeof ddo_Prowess_Profile !== "undefined" && ddo_Prowess_Profile) ? Number(ddo_Prowess_Profile.party_Size || 1) : 1;
				const maze_Opts = Object.assign({}, opts, {
					party_Size: p_Size,
					strategy: strat_Sel,
					move_Speed_Mps: (phys && Number(phys.ground_MPS)) ? Number(phys.ground_MPS) : 11.2
				});
				crucible_Maze_Sol = solve_Crucible_Maze_State_Space(cfg_Sel, maze_Opts);
				if(crucible_Maze_Sol)
				{
					_last_Crucible_Maze_Callout = crucible_Maze_Sol.party_Callout || "";
					if(Array.isArray(crucible_Maze_Sol.route_Waypoints) && crucible_Maze_Sol.route_Waypoints.length > 0)
					{
						crucible_Maze_Expanded = true;
						for(let wi = 0; wi < crucible_Maze_Sol.route_Waypoints.length; wi++)
						{
							const wp = crucible_Maze_Sol.route_Waypoints[wi];
							const base_N = node_By_Id.get(wp.node_Id);
							if(!base_N) { continue; }
							const step_N = Object.assign({}, base_N, {
								id: wp.step_Id || base_N.id,
								label: wp.label,
								detail: wp.detail,
								interact_Sec: wp.interact_Sec
							});
							const leg_VS = wp.valve_State || { K: 0, I: 0, H: 0 };
							const leg_Opts = Object.assign({}, opts, {
								_ignore_Maze_Valve_Gates: true,
								_blocked_Segments: (typeof get_Crucible_Maze_Blocked_Segments === "function")
									? get_Crucible_Maze_Blocked_Segments(leg_VS)
									: null
							});
							const wp_Path = compute_Quest_3D_Path(quest, cell_Map, cur_Cell, step_N.cell, satisfied, leg_Opts, phys, cur_Node, step_N);
							if(wp_Path.reachable)
							{
								wp_Path.valve_State = leg_VS;
								record_Visit(step_N, wp_Path, "Maze of Cunning (" + crucible_Maze_Sol.config_Label + ")", 0);
							}
							if(wp.node_Id && !satisfied.has(wp.node_Id))
							{
								satisfied.add(wp.node_Id);
							}
						}
					}
				}
			}

			// 2. Check 3D path from cur_Cell -> target_Node.cell (evaluating Dimension Door → Entrance shortcut when ready!);
			//    if blocked OR if unlocking a local shortcut lever-gate beats a long loop detour, unlock the gate first!
			const maze_Exit_VS = (crucible_Maze_Sol && (target_Node.maze_Solver === "crucible_cunning" || (cur_Node && cur_Node.maze_Solver === "crucible_cunning")))
				? (crucible_Maze_Sol.exit_Valve_State || { K: 1, I: 1, H: 0 })
				: null;
			const step_Opts = maze_Exit_VS
				? Object.assign({}, opts, {
					_ignore_Maze_Valve_Gates: true,
					_blocked_Segments: (typeof get_Crucible_Maze_Blocked_Segments === "function")
						? get_Crucible_Maze_Blocked_Segments(maze_Exit_VS)
						: null
				})
				: null;
			for(let attempt = 0; attempt < 6; attempt++)
			{
				const path = compute_Best_Path_With_DDoor(cur_Cell, target_Node.cell, true, cur_Node, target_Node, step_Opts);
				if(path.reachable && maze_Exit_VS) { path.valve_State = maze_Exit_VS; }
				if(path.reachable)
				{
					// Loop-Shortcut Check: if the current open path is >8s, check whether pulling a local lever gate saves >=2s vs going the long way around!
					if(path.time_Sec > 8.0 && attempt < 4)
					{
						const prev_Opts = Object.assign({}, opts, { _tsp_Lever_Preview: true });
						const prev_Path = compute_Quest_3D_Path(quest, cell_Map, cur_Cell, target_Node.cell, satisfied, prev_Opts, phys, cur_Node, target_Node);
						if(prev_Path.reachable && prev_Path.time_Sec + 2.0 < path.time_Sec && Array.isArray(prev_Path.doors_Crossed))
						{
							const shortcut_Door = prev_Path.doors_Crossed.find(dc => dc && dc.door && !satisfied.has(dc.door.id) && dc.door.door_Kind === "lever" && Array.isArray(dc.door.requires) && dc.door.requires.length > 0 && !dc.door.requires.every(r => satisfied.has(r)));
							if(shortcut_Door && satisfy_Node_Prereqs(shortcut_Door.door, "Shortcut gate lever for ", depth_Guard + 1, active_Set))
							{
								continue;
							}
						}
					}
					record_Visit(target_Node, path, reason_Txt, wt_Credit);
					// Immediately honor any Forced Waypoint anchored "After target_Node" with no later Before constraint!
					if(forced_WP_Nodes.length > 0 && !target_Node._is_Forced_WP)
					{
						for(let fi = 0; fi < forced_WP_Nodes.length; fi++)
						{
							const fwp = forced_WP_Nodes[fi];
							if(visited_Node_Ids.has(fwp.id) || active_Set.has(fwp.id)) { continue; }
							if(fwp.after_Node_Id === target_Node.id && !fwp.before_Node_Id)
							{
								resolve_And_Visit(fwp, "Forced Waypoint (after " + _sanitize_Quest_Display_Label(target_Node.label) + ")", 0, depth_Guard + 1, active_Set);
							}
						}
					}
					return true;
				}
				let unlocked_Any = false;
				if(Array.isArray(path.blocked_By_Current_Triggers) && path.blocked_By_Current_Triggers.length > 0)
				{
					for(let ct = 0; ct < path.blocked_By_Current_Triggers.length; ct++)
					{
						const tid = path.blocked_By_Current_Triggers[ct];
						const t_Node = node_By_Id.get(tid);
						if(t_Node && !satisfied.has(tid) && !active_Set.has(tid))
						{
							if(resolve_And_Visit(t_Node, "Slow overpowering current for " + _sanitize_Quest_Display_Label(target_Node.label), 0, depth_Guard + 1, active_Set))
							{
								unlocked_Any = true;
								break;
							}
						}
					}
					if(unlocked_Any) { continue; }
				}
				if(!path.blocked_By || path.blocked_By.length === 0) { return false; }
				for(let b = 0; b < path.blocked_By.length; b++)
				{
					const b_Door = path.blocked_By[b];
					const has_Reqs = (Array.isArray(b_Door.requires) && b_Door.requires.length > 0)
						|| (Array.isArray(b_Door.requires_Any) && b_Door.requires_Any.length > 0);
					if(!has_Reqs) { continue; }
					if(satisfy_Node_Prereqs(b_Door, "Required to open ", depth_Guard, active_Set))
					{
						unlocked_Any = true;
						break;
					}
				}
				if(!unlocked_Any) { return false; }
			}
			return false;
		}
		finally
		{
			active_Set.delete(target_Node.id);
		}
	}

	// Simulate dry-run cost & bundled weight of taking a candidate optional/chest/collectable detour (prerequisite-aware!)
	function evaluate_Detour_Bundle(cand_Node, precomputed_Field = null)
	{
		// Gather cand_Node + any bonus nodes directly unlocked by cand_Node (e.g., Optional Boss + its Chest!)
		// Never auto-bundle a chest/optional that the user explicitly Force-Skipped!
		const bundle = [cand_Node];
		if(Array.isArray(cand_Node.unlocks))
		{
			for(let i = 0; i < cand_Node.unlocks.length; i++)
			{
				const u_Node = node_By_Id.get(cand_Node.unlocks[i]);
				if(u_Node && !visited_Node_Ids.has(u_Node.id) && (u_Node.type === "chest" || u_Node.type === "optional"))
				{
					const u_Ov = node_Opt_Override.get(u_Node.id) || "auto";
					if(u_Ov === "skip" || u_Ov === "done" || u_Ov === "failed" || u_Ov === "ransacked") { continue; }
					bundle.push(u_Node);
				}
			}
		}
		// Compute combined weight of bundle
		let bundle_Wt = 0;
		let extra_Interact_Combat_Sec = 0;
		for(let i = 0; i < bundle.length; i++)
		{
			const bn = bundle[i];
			const w_Rec = val_Info.node_Weights.get(bn.id);
			bundle_Wt += w_Rec ? w_Rec.weight : 0;
			extra_Interact_Combat_Sec += get_Node_Interaction_Sec(bn) + Math.max(0, Number(bn.combat_Sec || 0));
		}

		// Tactical zero-XP sabotage optionals (e.g. Crucible): negative combat_Delta_Sec reduces a future mandatory boss fight!
		let scaled_Combat_Delta = 0;
		if(cand_Node.modifies_Node_Id && !visited_Node_Ids.has(cand_Node.modifies_Node_Id) && Number(cand_Node.combat_Delta_Sec || 0) < 0)
		{
			const raw_Save = -Number(cand_Node.combat_Delta_Sec);
			const tgt_N = node_By_Id.get(cand_Node.modifies_Node_Id) || cand_Node;
			const eff_Save = (cand_Node.reaper_Scale && typeof scale_Quest_Encounter_Combat_Sec === "function")
				? scale_Quest_Encounter_Combat_Sec(raw_Save, tgt_N, quest)
				: raw_Save;
			scaled_Combat_Delta = -eff_Save;
		}

		if(cand_Node.before_Spine_Id && visited_Node_Ids.has(cand_Node.before_Spine_Id))
		{
			const bs_N = node_By_Id.get(cand_Node.before_Spine_Id);
			return { feasible: false, reason: "Expired — only available before " + _sanitize_Quest_Display_Label(bs_N ? bs_N.label : cand_Node.before_Spine_Id) };
		}
		// Collect transitive unsatisfied prerequisites (handles multi-hop chains like Chest -> Optional Event/Lever -> Mandatory Spine!)
		const flat_Reqs = [];
		const req_Seen = new Set([cand_Node.id]);
		let blocked_Spine_Lbl = "";
		let deferred_Post_Comp = false;
		const walk_Transitive_Reqs = (cur_N, depth) =>
		{
			if(depth > 6 || !cur_N || !Array.isArray(cur_N.requires)) { return; }
			for(let r = 0; r < cur_N.requires.length; r++)
			{
				const r_Id = cur_N.requires[r];
				if(satisfied.has(r_Id) || req_Seen.has(r_Id)) { continue; }
				const rn = node_By_Id.get(r_Id);
				if(!rn) { continue; }
				req_Seen.add(r_Id);
				if(is_Mandatory_Spine_Node(rn) && !visited_Node_Ids.has(rn.id))
				{
					blocked_Spine_Lbl = blocked_Spine_Lbl || _sanitize_Quest_Display_Label(rn.label);
					return;
				}
				if(!quest_Completed_Flag && rn.prefer_After_Completion)
				{
					deferred_Post_Comp = true;
					return;
				}
				walk_Transitive_Reqs(rn, depth + 1);
				if(blocked_Spine_Lbl || deferred_Post_Comp) { return; }
				flat_Reqs.push(rn);
			}
		};
		walk_Transitive_Reqs(cand_Node, 0);
		if(blocked_Spine_Lbl)
		{
			return { feasible: false, reason: "Requires " + blocked_Spine_Lbl + " first" };
		}
		if(deferred_Post_Comp)
		{
			return { feasible: false, reason: "Deferred until after quest completion (before Recall)" };
		}

		// Fast path: when no unsatisfied prerequisites and we have a single-source field from cur_Cell, O(1) lookup!
		const has_Unsat_Reqs = flat_Reqs.length > 0;
		if(!has_Unsat_Reqs && precomputed_Field && precomputed_Field.dist_Sec && precomputed_Field.g)
		{
			const c_Idx = precomputed_Field.g.id_To_Idx.get(Number(cand_Node.cell));
			if(c_Idx !== undefined && Number.isFinite(precomputed_Field.dist_Sec[c_Idx]))
			{
				const out_Sec = precomputed_Field.dist_Sec[c_Idx];
				const out_Dist = precomputed_Field.dist_M[c_Idx] || 0;
				const total_Delta_Sec = Math.max(1.5, out_Sec * 1.45 + extra_Interact_Combat_Sec);
				const net_Time_Sec = total_Delta_Sec + scaled_Combat_Delta;
				const is_Tactical_Saver = (scaled_Combat_Delta < 0 && net_Time_Sec < -0.5);
				const delta_WT = is_Tactical_Saver ? 999 : (bundle_Wt / (Math.max(1.0, net_Time_Sec) / 60.0));
				return {
					feasible: true,
					bundle: bundle,
					bundle_Wt: bundle_Wt,
					delta_Sec: total_Delta_Sec,
					net_Time_Sec: net_Time_Sec,
					tactical_Time_Saver: is_Tactical_Saver,
					time_Saved_Sec: is_Tactical_Saver ? Number((-net_Time_Sec).toFixed(1)) : 0,
					est_Dist_M: out_Dist,
					delta_WT: delta_WT,
					reason: is_Tactical_Saver
						? ("Tactical Sabotage: saves net " + (-net_Time_Sec).toFixed(1) + "s on boss (" + scaled_Combat_Delta.toFixed(0) + "s combat vs +" + total_Delta_Sec.toFixed(1) + "s detour)")
						: ("+" + bundle_Wt.toFixed(3) + " wt / +" + (total_Delta_Sec / 60.0).toFixed(2) + "m = " + delta_WT.toFixed(2) + " W/T")
				};
			}
		}

		// Estimate 3D round-trip travel time including reachable transitive prerequisites (keys, levers, runes, triggers/events, or locked doors)
		const sim_Sat = new Set(satisfied);
		let sim_Cell = cur_Cell;
		let prereq_Sec = 0;
		let prereq_Dist_M = 0;
		for(let r = 0; r < flat_Reqs.length; r++)
		{
			const rn = flat_Reqs[r];
			if(!rn || sim_Sat.has(rn.id)) { continue; }
			if(rn.type === "door")
			{
				const chk = is_Quest_Door_Passable(rn, sim_Sat, opts);
				if(!chk.pass)
				{
					// Try satisfying a single-hop reachable prerequisite on this door (e.g. nearby lever/key)
					const d_Reqs = Array.isArray(rn.requires) ? rn.requires : [];
					if(d_Reqs.length === 0) { return { feasible: false, reason: "Blocked by " + rn.label + " (missing skill/prerequisite)" }; }
					for(let dk = 0; dk < d_Reqs.length; dk++)
					{
						const drn = node_By_Id.get(d_Reqs[dk]);
						if(!drn || sim_Sat.has(drn.id)) { continue; }
						const p_Dr = compute_Quest_3D_Path(quest, cell_Map, sim_Cell, drn.cell, sim_Sat, opts, phys);
						if(!p_Dr.reachable) { return { feasible: false, reason: "Blocked by " + rn.label + " (requires " + drn.label + ")" }; }
						prereq_Sec += p_Dr.time_Sec + get_Node_Interaction_Sec(drn) + Math.max(0, Number(drn.combat_Sec || 0));
						prereq_Dist_M += p_Dr.dist_M;
						sim_Cell = Number(drn.cell);
						sim_Sat.add(drn.id);
					}
					const chk_After = is_Quest_Door_Passable(rn, sim_Sat, opts);
					if(!chk_After.pass) { return { feasible: false, reason: "Blocked by " + rn.label }; }
					prereq_Sec += chk_After.cost_Sec;
					sim_Sat.add(rn.id);
				}
				else
				{
					prereq_Sec += chk.cost_Sec;
					sim_Sat.add(rn.id);
				}
			}
			else if(!visited_Node_Ids.has(rn.id))
			{
				if(is_Mandatory_Spine_Node(rn)) { return { feasible: false, reason: "Requires " + _sanitize_Quest_Display_Label(rn.label) + " first" }; }
				const p_Pr = compute_Quest_3D_Path(quest, cell_Map, sim_Cell, rn.cell, sim_Sat, opts, phys);
				if(!p_Pr.reachable) { return { feasible: false, reason: "Requires " + _sanitize_Quest_Display_Label(rn.label) + " first" }; }
				prereq_Sec += p_Pr.time_Sec + get_Node_Interaction_Sec(rn) + Math.max(0, Number(rn.combat_Sec || 0));
				prereq_Dist_M += p_Pr.dist_M;
				sim_Cell = Number(rn.cell);
				sim_Sat.add(rn.id);
			}
		}

		let p_Out = compute_Quest_3D_Path(quest, cell_Map, sim_Cell, cand_Node.cell, sim_Sat, opts, phys);
		if(!p_Out.reachable && p_Out.blocked_By && p_Out.blocked_By.length > 0)
		{
			// Check if unlocking one reachable lever/key door opens the path to cand_Node!
			for(let b = 0; b < p_Out.blocked_By.length; b++)
			{
				const bd = p_Out.blocked_By[b];
				const b_Reqs = Array.isArray(bd.requires) ? bd.requires : [];
				if(b_Reqs.length === 0) { continue; }
				let all_B = true;
				for(let k = 0; k < b_Reqs.length; k++)
				{
					const bn_Req = node_By_Id.get(b_Reqs[k]);
					if(!bn_Req || sim_Sat.has(bn_Req.id)) { continue; }
					const p_Br = compute_Quest_3D_Path(quest, cell_Map, sim_Cell, bn_Req.cell, sim_Sat, opts, phys);
					if(!p_Br.reachable) { all_B = false; break; }
					prereq_Sec += p_Br.time_Sec + get_Node_Interaction_Sec(bn_Req) + Math.max(0, Number(bn_Req.combat_Sec || 0));
					prereq_Dist_M += p_Br.dist_M;
					sim_Cell = Number(bn_Req.cell);
					sim_Sat.add(bn_Req.id);
				}
				if(all_B)
				{
					p_Out = compute_Quest_3D_Path(quest, cell_Map, sim_Cell, cand_Node.cell, sim_Sat, opts, phys);
					if(p_Out.reachable) { break; }
				}
			}
		}
		if(!p_Out.reachable)
		{
			const b_Names = (p_Out.blocked_By || []).map(d => d.label).join(", ");
			return { feasible: false, reason: b_Names ? ("Blocked behind " + b_Names) : "Currently unreachable" };
		}
		// Detour travel cost = outbound + 0.45× return (zero detour travel if already in the same/adjacent room!)
		const detour_Travel_Sec = p_Out.time_Sec * 1.45;
		const total_Delta_Sec = Math.max(1.5, detour_Travel_Sec + prereq_Sec + extra_Interact_Combat_Sec);
		const net_Time_Sec = total_Delta_Sec + scaled_Combat_Delta;
		const is_Tactical_Saver = (scaled_Combat_Delta < 0 && net_Time_Sec < -0.5);
		const delta_WT = is_Tactical_Saver ? 999 : (bundle_Wt / (Math.max(1.0, net_Time_Sec) / 60.0));
		return {
			feasible: true,
			bundle: bundle,
			bundle_Wt: bundle_Wt,
			delta_Sec: total_Delta_Sec,
			net_Time_Sec: net_Time_Sec,
			tactical_Time_Saver: is_Tactical_Saver,
			time_Saved_Sec: is_Tactical_Saver ? Number((-net_Time_Sec).toFixed(1)) : 0,
			est_Dist_M: prereq_Dist_M + p_Out.dist_M,
			delta_WT: delta_WT,
			reason: is_Tactical_Saver
				? ("Tactical Sabotage: saves net " + (-net_Time_Sec).toFixed(1) + "s on boss (" + scaled_Combat_Delta.toFixed(0) + "s combat vs +" + total_Delta_Sec.toFixed(1) + "s detour)")
				: ("+" + bundle_Wt.toFixed(3) + " wt / +" + (total_Delta_Sec / 60.0).toFixed(2) + "m = " + delta_WT.toFixed(2) + " W/T")
		};
	}

	// Collect per-optional user overrides (Auto | Force Include | Force Skip | Completed | Optional Ransack Cutoff)
	const q_Opts_List = get_Resolved_Quest_Interior_Optionals(quest, val_Info);
	const opt_Ov_Map = get_Quest_Interior_Optional_Overrides(quest_Key);
	const node_Opt_Override = new Map(); // spatial node_Id -> "include" | "skip" | "done" | "ransacked"
	const node_Opt_Ransack_Scale = new Map(); // spatial node_Id -> 0..1 XP scale
	const node_To_Opt_Id = new Map();
	for(let i = 0; i < q_Opts_List.length; i++)
	{
		const qo = q_Opts_List[i];
		const rec = normalize_Optional_Override_Record(opt_Ov_Map[qo.id]);
		const rem_Pct = get_Optional_Ransack_Remaining_Pct(rec.runs);
		const ransack_Cut = is_Optional_Disabled_By_Ransack(rec);
		const linked_Ids = Array.isArray(qo.node_Ids) && qo.node_Ids.length > 0
			? qo.node_Ids
			: (qo.node_Id ? [qo.node_Id] : []);
		for(let li = 0; li < linked_Ids.length; li++)
		{
			const nid = linked_Ids[li];
			node_To_Opt_Id.set(nid, qo.id);
			node_Opt_Ransack_Scale.set(nid, rem_Pct / 100.0);
			// Per-node click override ("node::id") always takes priority if explicitly set!
			const per_Node_Raw = opt_Ov_Map["node::" + nid] || null;
			const eff_Rec = per_Node_Raw ? normalize_Optional_Override_Record(per_Node_Raw) : rec;
			const eff_Cut = is_Optional_Disabled_By_Ransack(eff_Rec);
			if(eff_Rec.failed) { node_Opt_Override.set(nid, "failed"); }
			else if(eff_Rec.done) { node_Opt_Override.set(nid, "done"); }
			else if(eff_Rec.mode === "include") { node_Opt_Override.set(nid, "include"); }
			else if(eff_Rec.mode === "skip") { node_Opt_Override.set(nid, "skip"); }
			else if(eff_Cut) { node_Opt_Override.set(nid, "ransacked"); }
		}
	}
	// Also apply direct node-level overrides for map optional pins AND Treasure Chests (Auto | Force Open | Force Skip)
	for(let i = 0; i < nodes.length; i++)
	{
		const n = nodes[i];
		if(n.type === "optional" && !node_To_Opt_Id.has(n.id))
		{
			const nid_Key = "node::" + n.id;
			node_To_Opt_Id.set(n.id, nid_Key);
			const rec = normalize_Optional_Override_Record(opt_Ov_Map[nid_Key]);
			node_Opt_Ransack_Scale.set(n.id, get_Optional_Ransack_Remaining_Pct(rec.runs) / 100.0);
			if(rec.failed) { node_Opt_Override.set(n.id, "failed"); }
			else if(rec.done) { node_Opt_Override.set(n.id, "done"); }
			else if(rec.mode === "include") { node_Opt_Override.set(n.id, "include"); }
			else if(rec.mode === "skip") { node_Opt_Override.set(n.id, "skip"); }
			else if(is_Optional_Disabled_By_Ransack(rec)) { node_Opt_Override.set(n.id, "ransacked"); }
		}
		else if(n.type === "chest")
		{
			const nid_Key = "node::" + n.id;
			if(opt_Ov_Map[nid_Key])
			{
				const rec = normalize_Optional_Override_Record(opt_Ov_Map[nid_Key]);
				if(rec.mode === "include") { node_Opt_Override.set(n.id, "include"); }
				else if(rec.mode === "skip") { node_Opt_Override.set(n.id, "skip"); }
			}
		}
	}
	// Apply declarative variant_Selectors include_Nodes / skip_Nodes defaults (never overrides explicit user clicks!)
	if(Array.isArray(quest.variant_Selectors))
	{
		for(let vi = 0; vi < quest.variant_Selectors.length; vi++)
		{
			const sel = quest.variant_Selectors[vi];
			const chosen_Id = active_Variants[sel.id];
			const opt_Obj = (sel.options || []).find(o => o.id === chosen_Id) || (sel.options && sel.options[0]);
			if(!opt_Obj) { continue; }
			if(Array.isArray(opt_Obj.include_Nodes) && opts.route_Mode !== "speedrun")
			{
				for(let ii = 0; ii < opt_Obj.include_Nodes.length; ii++)
				{
					const nid = opt_Obj.include_Nodes[ii];
					const cur_Ov = node_Opt_Override.get(nid);
					if(!cur_Ov || cur_Ov === "auto") { node_Opt_Override.set(nid, "include"); }
				}
			}
			if(Array.isArray(opt_Obj.skip_Nodes))
			{
				for(let si = 0; si < opt_Obj.skip_Nodes.length; si++)
				{
					const nid = opt_Obj.skip_Nodes[si];
					const cur_Ov = node_Opt_Override.get(nid);
					if(!cur_Ov || cur_Ov === "auto") { node_Opt_Override.set(nid, "skip"); }
				}
			}
		}
	}
	// Scale optional node weights by live optional ransack remaining %
	node_Opt_Ransack_Scale.forEach((sc, nid) =>
	{
		if(sc < 0.999 && val_Info.node_Weights.has(nid))
		{
			const w0 = val_Info.node_Weights.get(nid);
			val_Info.node_Weights.set(nid, {
				weight: Number((w0.weight * sc).toFixed(4)),
				breakdown: w0.breakdown + " × " + Math.round(sc * 100) + "% opt ransack"
			});
		}
	});

	// Collect Main Mandatory Spine Objectives (V2: objective, talk_npc, collect_item, socket_item, solve_puzzle, valve, clear_gate_encounter, kill_boss with order > 0 or ends_Quest)
	const raw_Objectives = nodes.filter(n => is_Mandatory_Spine_Node(n));
	const cg = quest.completion_Graph || null;
	const cg_Cond_Deps = new Map(); // node_Id -> Set of prerequisite objective node_Ids from revealed_By
	if(cg && Array.isArray(cg.conditions))
	{
		const idx_To_Node = new Map();
		for(let ci = 0; ci < cg.conditions.length; ci++)
		{
			const c = cg.conditions[ci];
			if(c && c.index && c.node_Id && !c.skippable) { idx_To_Node.set(Number(c.index), c.node_Id); }
		}
		for(let ci = 0; ci < cg.conditions.length; ci++)
		{
			const c = cg.conditions[ci];
			if(c && c.node_Id && !c.skippable && Array.isArray(c.revealed_By) && c.revealed_By.length > 0)
			{
				let dep_Set = cg_Cond_Deps.get(c.node_Id);
				if(!dep_Set) { dep_Set = new Set(); cg_Cond_Deps.set(c.node_Id, dep_Set); }
				for(let ri = 0; ri < c.revealed_By.length; ri++)
				{
					const dep_Nid = idx_To_Node.get(Number(c.revealed_By[ri]));
					if(dep_Nid && dep_Nid !== c.node_Id) { dep_Set.add(dep_Nid); }
				}
			}
		}
	}

	function order_Parallel_Objectives_TSP(stage_List, from_Cell_Id, dest_Cell_Id = -1, precedence_Pairs = null)
	{
		if(stage_List.length <= 1) { return stage_List.slice(); }
		// Use _tsp_Lever_Preview so local single-lever gates (e.g. Heyton East Corridor lever) report true corridor distances!
		const tsp_Opts = Object.assign({}, opts, { _tsp_Lever_Preview: true });
		const pts = [{ cell: from_Cell_Id }].concat(stage_List);
		const has_Dest = (dest_Cell_Id >= 0 && cell_Map.has(Number(dest_Cell_Id)));
		const n_Pts = pts.length;
		const spawn_Field = (ddoor_Cfg.allowed && ((q_DDoor_Item && ddoor_Free_Uses_Left > 0) || (ddoor_Cfg.enabled && ddoor_Uses_Left > 0)))
			? compute_Quest_3D_Field(quest, spawn_Cell, satisfied, tsp_Opts, phys, -1)
			: null;
		const cost_Mat = [];
		const dest_Costs = new Array(n_Pts).fill(0);
		for(let i = 0; i < n_Pts; i++)
		{
			const row_Costs = new Array(n_Pts).fill(0);
			const field_I = compute_Quest_3D_Field(quest, pts[i].cell, satisfied, tsp_Opts, phys, -1);
			const cA = cell_Map.get(Number(pts[i].cell));
			const dd_I = (spawn_Field && Number(pts[i].cell) !== spawn_Cell) ? compute_DDoor_Jump_Cost(pts[i].cell) : null;
			for(let j = 0; j < n_Pts; j++)
			{
				if(i === j) { continue; }
				const j_Idx = (field_I.g) ? field_I.g.id_To_Idx.get(Number(pts[j].cell)) : undefined;
				let direct_C = Infinity;
				if(j_Idx !== undefined && field_I.dist_Sec && Number.isFinite(field_I.dist_Sec[j_Idx]))
				{
					direct_C = field_I.dist_Sec[j_Idx];
				}
				else
				{
					const cB = cell_Map.get(Number(pts[j].cell));
					direct_C = (cA && cB) ? (Math.hypot(cB.x - cA.x, cB.y - cA.y, cB.z - cA.z) / phys.ground_MPS + 20) : 999;
				}
				const skip_J_DD = Boolean(pts[j] && pts[j].id && skipped_DD_Map[pts[j].id]);
				if(dd_I && !skip_J_DD && spawn_Field && spawn_Field.g && spawn_Field.dist_Sec)
				{
					const sj_Idx = spawn_Field.g.id_To_Idx.get(Number(pts[j].cell));
					if(sj_Idx !== undefined && Number.isFinite(spawn_Field.dist_Sec[sj_Idx]))
					{
						const dd_C = dd_I.cost_Sec + spawn_Field.dist_Sec[sj_Idx];
						const dd_Margin = (dd_I.channel && Number(dd_I.channel.min_Save_Sec)) || 1.5;
						if(dd_C + dd_Margin < direct_C) { direct_C = dd_C; }
					}
				}
				row_Costs[j] = direct_C;
			}
			if(has_Dest && i > 0)
			{
				const d_Idx = (field_I.g) ? field_I.g.id_To_Idx.get(Number(dest_Cell_Id)) : undefined;
				let d_Cost = Infinity;
				if(d_Idx !== undefined && field_I.dist_Sec && Number.isFinite(field_I.dist_Sec[d_Idx]))
				{
					d_Cost = field_I.dist_Sec[d_Idx];
				}
				else
				{
					const cD = cell_Map.get(Number(dest_Cell_Id));
					d_Cost = (cA && cD) ? (Math.hypot(cD.x - cA.x, cD.y - cA.y, cD.z - cA.z) / phys.ground_MPS + 20) : 0;
				}
				if(dd_I && spawn_Field && spawn_Field.g && spawn_Field.dist_Sec)
				{
					const sd_Idx = spawn_Field.g.id_To_Idx.get(Number(dest_Cell_Id));
					if(sd_Idx !== undefined && Number.isFinite(spawn_Field.dist_Sec[sd_Idx]))
					{
						const dd_DC = dd_I.cost_Sec + spawn_Field.dist_Sec[sd_Idx];
						const dd_Margin = (dd_I.channel && Number(dd_I.channel.min_Save_Sec)) || 1.5;
						if(dd_DC + dd_Margin < d_Cost) { d_Cost = dd_DC; }
					}
				}
				dest_Costs[i] = d_Cost;
			}
			cost_Mat.push(row_Costs);
		}
		const has_Prec = Array.isArray(precedence_Pairs) && precedence_Pairs.length > 0;
		// Exact optimal permutation search for K <= 7 (e.g. 3 Crests + Forced Waypoints, 4 Horns, 4 Gears) — provably global optimum!
		if(stage_List.length <= 7)
		{
			const k = stage_List.length;
			let best_Cost = Infinity;
			let best_Perm = null;
			const cur_Perm = [];
			const used_P = new Array(k + 1).fill(false);
			function dfs_Perm(prev_Idx, acc_Cost)
			{
				if(acc_Cost >= best_Cost) { return; }
				if(cur_Perm.length === k)
				{
					const tot = acc_Cost + (has_Dest ? dest_Costs[prev_Idx] : 0);
					if(tot < best_Cost) { best_Cost = tot; best_Perm = cur_Perm.slice(); }
					return;
				}
				for(let nxt = 1; nxt <= k; nxt++)
				{
					if(used_P[nxt]) { continue; }
					if(has_Prec)
					{
						let blocked_Prec = false;
						for(let pi = 0; pi < precedence_Pairs.length; pi++)
						{
							if(precedence_Pairs[pi][1] === nxt && !used_P[precedence_Pairs[pi][0]]) { blocked_Prec = true; break; }
						}
						if(blocked_Prec) { continue; }
					}
					used_P[nxt] = true;
					cur_Perm.push(nxt);
					dfs_Perm(nxt, acc_Cost + cost_Mat[prev_Idx][nxt]);
					cur_Perm.pop();
					used_P[nxt] = false;
				}
			}
			dfs_Perm(0, 0);
			if(best_Perm) { return best_Perm.map(idx => pts[idx]); }
		}
		// Nearest-neighbor + 2-Opt polish for larger parallel stages (K > 6)
		const used = new Array(n_Pts).fill(false);
		used[0] = true;
		const tour = [0];
		while(tour.length < n_Pts)
		{
			const last = tour[tour.length - 1];
			let best_J = -1;
			let best_C = Infinity;
			for(let j = 1; j < n_Pts; j++)
			{
				if(!used[j] && cost_Mat[last][j] < best_C) { best_C = cost_Mat[last][j]; best_J = j; }
			}
			if(best_J < 0) { break; }
			used[best_J] = true;
			tour.push(best_J);
		}
		if(tour.length >= 4)
		{
			for(let pass = 0; pass < 10; pass++)
			{
				let improved = false;
				for(let i = 1; i < tour.length - 1; i++)
				{
					for(let k = i + 1; k < tour.length; k++)
					{
						const a = tour[i - 1], b = tour[i], c = tour[k], d = (k + 1 < tour.length) ? tour[k + 1] : -1;
						const cur_Cost = cost_Mat[a][b] + (d >= 0 ? cost_Mat[c][d] : (has_Dest ? dest_Costs[c] : 0));
						const new_Cost = cost_Mat[a][c] + (d >= 0 ? cost_Mat[b][d] : (has_Dest ? dest_Costs[b] : 0));
						if(new_Cost + 0.05 < cur_Cost)
						{
							let lo = i, hi = k;
							while(lo < hi) { const tmp = tour[lo]; tour[lo] = tour[hi]; tour[hi] = tmp; lo++; hi--; }
							improved = true;
						}
					}
				}
				if(!improved) { break; }
			}
		}
		return tour.slice(1).map(idx => pts[idx]);
	}

	// Build staged order: respect explicit order & DAG dependencies, grouping same-order unlocked objectives as parallel stages
	const obj_Stages = [];
	if(raw_Objectives.length > 0)
	{
		const remaining = raw_Objectives.slice();
		const scheduled_Ids = new Set();
		const is_Parallel_Arch = Boolean(cg && (cg.archetype === "parallel_trials" || cg.sequential === false));
		for(let guard = 0; guard < raw_Objectives.length + 2 && remaining.length > 0; guard++)
		{
			const ready = remaining.filter(o =>
			{
				const deps = cg_Cond_Deps.get(o.id);
				if(deps) { for(const d of deps) { if(!scheduled_Ids.has(d)) { return false; } } }
				const reqs = Array.isArray(o.requires) ? o.requires : [];
				for(let ri = 0; ri < reqs.length; ri++)
				{
					const rn = node_By_Id.get(reqs[ri]);
					if(rn && is_Mandatory_Spine_Node(rn) && !scheduled_Ids.has(rn.id)) { return false; }
				}
				return true;
			});
			const pool = ready.length > 0 ? ready : [remaining[0]];
			let stage = [];
			if(is_Parallel_Arch)
			{
				// In parallel-trial dungeons (e.g. Crucible, Shadow Crypt), all unlocked non-terminal objectives at the lowest order form a parallel TSP stage
				const non_Final = pool.filter(o => o.id !== "obj_final" && !o.ends_Quest);
				const base_Pool = non_Final.length > 0 ? non_Final : pool;
				let min_Ord = Infinity;
				for(let i = 0; i < base_Pool.length; i++)
				{
					const ord = Number(base_Pool[i].order || 99);
					if(ord < min_Ord) { min_Ord = ord; }
				}
				stage = base_Pool.filter(o => Number(o.order || 99) === min_Ord);
			}
			else
			{
				let min_Ord = Infinity;
				for(let i = 0; i < pool.length; i++)
				{
					const ord = Number(pool[i].order || 99);
					if(ord < min_Ord) { min_Ord = ord; }
				}
				stage = pool.filter(o => Number(o.order || 99) === min_Ord);
			}
			obj_Stages.push(stage);
			const stage_Ids = new Set(stage.map(s => s.id));
			stage_Ids.forEach(id => scheduled_Ids.add(id));
			for(let i = remaining.length - 1; i >= 0; i--)
			{
				if(stage_Ids.has(remaining[i].id)) { remaining.splice(i, 1); }
			}
		}
	}

	// Threshold for Auto W/T detour inclusion: 38% of quest baseline W/T (routes strong optionals & on-the-way chests/collectables, skips slow off-path detours!)
	const wt_Threshold = opts.route_Mode === "full"
		? 0
		: (opts.route_Mode === "speedrun" ? Infinity : Math.max(0.08, val_Info.baseline_WT * 0.38));

	// Helper: greedily insert any worthy nearby optional/chest/collectable detours reachable right now
	let quest_Completed_Flag = false;
	function scoop_Worthy_Detours(max_Detour_Dist_M, only_Post_Chests = false, only_Forced_Includes = false, only_Post_Completion_Opts = false)
	{
		for(let round = 0; round < 20; round++)
		{
			// Pre-collect candidate nodes; run ONE single-source Dijkstra field per round instead of N separate Dijkstras!
			const cands = [];
			for(let i = 0; i < nodes.length; i++)
			{
				const n = nodes[i];
				if(visited_Node_Ids.has(n.id)) { continue; }
				if(only_Post_Completion_Opts)
				{
					const is_Post_Opt = Boolean(n.type === "optional" && n.allow_After_Completion);
					const is_Unlocked_Post_Chest = Boolean(n.type === "chest" && (
						(node_Opt_Override.get(n.id) === "include")
						|| (Array.isArray(n.requires) && n.requires.some(r => visited_Node_Ids.has(r)))
						|| (n.end_Chest === true && (!Array.isArray(n.requires) || n.requires.every(r => visited_Node_Ids.has(r))))
					));
					if(!is_Post_Opt && !is_Unlocked_Post_Chest) { continue; }
				}
				else if(only_Post_Chests)
				{
					if(n.type !== "chest") { continue; }
				}
				else if(n.type !== "optional" && n.type !== "chest" && n.type !== "collectable")
				{
					continue;
				}
				// Defer prefer_After_Completion optionals (e.g. The Pit's Avatar of Juiblex) until AFTER quest completion so you recall immediately with 0s climb-out!
				if(!quest_Completed_Flag && n.prefer_After_Completion) { continue; }
				if(n.before_Spine_Id && visited_Node_Ids.has(n.before_Spine_Id)) { continue; }
				const forced_St = node_Opt_Override.get(n.id) || "auto";
				if(forced_St === "skip" || forced_St === "done" || forced_St === "failed" || forced_St === "ransacked") { continue; }
				if(only_Forced_Includes && forced_St !== "include") { continue; }
				const is_Tactical_Opt = Boolean(n.type === "optional" && Number(n.combat_Delta_Sec || 0) < 0 && n.modifies_Node_Id && !visited_Node_Ids.has(n.modifies_Node_Id));
				if(opts.route_Mode === "speedrun" && forced_St !== "include" && !is_Tactical_Opt) { continue; }
				if(n.type === "collectable" && !opts.include_Collectables) { continue; }
				cands.push(n);
			}
			if(cands.length === 0) { break; }
			const cur_Field = compute_Quest_3D_Field(quest, cur_Cell, satisfied, opts, phys, -1);

			let best_Cand = null;
			let best_Eval = null;
			let best_Score = -1;
			for(let ci = 0; ci < cands.length; ci++)
			{
				const n = cands[ci];
				const forced_St = node_Opt_Override.get(n.id) || "auto";
				const ev = evaluate_Detour_Bundle(n, cur_Field);
				if(!ev.feasible) { continue; }
				const est_D = Number(ev.est_Dist_M !== undefined ? ev.est_Dist_M : 0);
				const is_End_Chest_Cand = Boolean((only_Post_Chests || only_Post_Completion_Opts) && n.type === "chest" && n.end_Chest === true);
				const eff_Max_Dist = is_End_Chest_Cand ? Math.max(max_Detour_Dist_M, 110) : max_Detour_Dist_M;
				if(eff_Max_Dist > 0 && est_D > eff_Max_Dist && forced_St !== "include" && !ev.tactical_Time_Saver && !(opts.route_Mode === "full" && n.before_Spine_Id)) { continue; }
				if(forced_St === "include" || ev.tactical_Time_Saver || ev.delta_WT >= wt_Threshold || opts.route_Mode === "full" || (only_Post_Chests && est_D <= 40) || (only_Post_Completion_Opts && n.type === "chest" && est_D <= 35) || (is_End_Chest_Cand && est_D <= 110))
				{
					const boost = (forced_St === "include" ? 500 : 0) + (ev.tactical_Time_Saver ? (300 + ev.time_Saved_Sec) : 0);
					const score = boost + ev.delta_WT / (1.0 + est_D / 120.0);
					if(score > best_Score)
					{
						best_Score = score;
						best_Cand = n;
						best_Eval = ev;
					}
				}
			}
			if(!best_Cand) { break; }
			const cand_Ov = node_Opt_Override.get(best_Cand.id) || "auto";
			for(let b = 0; b < best_Eval.bundle.length; b++)
			{
				const bn = best_Eval.bundle[b];
				if(visited_Node_Ids.has(bn.id)) { continue; }
				const rw = val_Info.node_Weights.get(bn.id);
				const post_Bit = quest_Completed_Flag ? "Post-Completion (Recall Immediately) · " : "";
				const tag = cand_Ov === "include"
					? (post_Bit + "Manual Override (Included)")
					: (best_Eval.tactical_Time_Saver ? best_Eval.reason
					: ((bn.end_Chest === true && (only_Post_Chests || only_Post_Completion_Opts)) ? (post_Bit + "End Reward Chest")
					: (only_Post_Chests ? "End-Chamber Loot Chest"
					: (opts.route_Mode === "full" ? (post_Bit + "Full Clear") : (post_Bit + "High ΔW/T (" + best_Eval.delta_WT.toFixed(2) + " ≥ " + wt_Threshold.toFixed(2) + ")"))))) ;
				resolve_And_Visit(bn, tag + (rw && rw.breakdown ? (" · " + rw.breakdown) : ""), rw ? rw.weight : 0, 0);
			}
		}
	}

	// Execute Main Spine (DAG stages + 3D TSP on parallel wings) + Opportunistic In-Route Detours!
	// If zero verified/guided objectives exist (Explore Layout), never fabricate a random dead-end route!
	let obj_Seq_Num = 0;
	const total_Obj_Count = raw_Objectives.length;
	for(let si = 0; si < obj_Stages.length; si++)
	{
		const next_Anchor_Cell = (si + 1 < obj_Stages.length && obj_Stages[si + 1].length > 0) ? Number(obj_Stages[si + 1][0].cell) : -1;
		const stage_Ordered = order_Parallel_Objectives_TSP(obj_Stages[si], cur_Cell, next_Anchor_Cell);
		for(let oi = 0; oi < stage_Ordered.length; oi++)
		{
			const obj = stage_Ordered[oi];
			obj_Seq_Num++;
			const is_Final_Obj = (obj_Seq_Num === total_Obj_Count);
			// Before heading to next main objective, scoop any worthy nearby detours within 75m (prevents backtracking!)
			scoop_Worthy_Detours(75, false);
			// Visit any ready Forced Waypoint at its globally cheapest insertion slot along the remaining spine (with DDoor & trap-lever costs!)
			if(forced_WP_Nodes.length > 0)
			{
				const future_Objs = stage_Ordered.slice(oi);
				for(let fsi = si + 1; fsi < obj_Stages.length; fsi++)
				{
					for(let foi = 0; foi < obj_Stages[fsi].length; foi++) { future_Objs.push(obj_Stages[fsi][foi]); }
				}
				for(let fi = 0; fi < forced_WP_Nodes.length; fi++)
				{
					const fwp = forced_WP_Nodes[fi];
					if(visited_Node_Ids.has(fwp.id)) { continue; }
					const after_Ok = !fwp.after_Node_Id || visited_Node_Ids.has(fwp.after_Node_Id);
					if(!after_Ok) { continue; }
					if(fwp.before_Node_Id === obj.id)
					{
						resolve_And_Visit(fwp, "Forced Waypoint (before " + _sanitize_Quest_Display_Label(obj.label) + ")", 0, 0);
						continue;
					}
					// If obj has >=2 unordered prereqs that will absorb fwp into exact wing TSP, let satisfy_Node_Prereqs optimize it globally!
					const obj_Has_Parallel_Reqs = Array.isArray(obj.requires) && obj.requires.filter(r => !satisfied.has(r) && node_By_Id.get(r) && node_By_Id.get(r).type !== "door").length >= 2;
					if(obj_Has_Parallel_Reqs) { continue; }
					if(!fwp.before_Node_Id || future_Objs.some(fo => fo.id === fwp.before_Node_Id))
					{
						// Never insert an unconstrained Forced Waypoint ahead of a gatekeeper objective while it is still unreachable!
						const p_Now_Fwp = compute_Best_Path_With_DDoor(cur_Cell, fwp.cell, true);
						if((!p_Now_Fwp || !p_Now_Fwp.reachable) && !is_Final_Obj) { continue; }
						// Compute marginal detour of inserting fwp RIGHT NOW (cur -> fwp -> obj) vs every later valid slot up to fwp.before_Node_Id!
						const est_Pair_Sec = (c1, c2) =>
						{
							const p = compute_Best_Path_With_DDoor(c1, c2, true);
							if(p && p.reachable) { return p.time_Sec; }
							const a = cell_Map.get(Number(c1)), b = cell_Map.get(Number(c2));
							return (a && b) ? (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / phys.ground_MPS + 18) : 999;
						};
						const now_Delta = est_Pair_Sec(cur_Cell, fwp.cell) + est_Pair_Sec(fwp.cell, obj.cell) - est_Pair_Sec(cur_Cell, obj.cell);
						let best_Later = Infinity;
						const stop_Idx = fwp.before_Node_Id ? future_Objs.findIndex(fo => fo.id === fwp.before_Node_Id) : future_Objs.length;
						const limit_I = stop_Idx >= 0 ? stop_Idx : future_Objs.length;
						for(let li = 0; li < limit_I; li++)
						{
							const a_Cell = Number(future_Objs[li].cell);
							if(li + 1 < limit_I)
							{
								const b_Cell = Number(future_Objs[li + 1].cell);
								const d_Slot = est_Pair_Sec(a_Cell, fwp.cell) + est_Pair_Sec(fwp.cell, b_Cell) - est_Pair_Sec(a_Cell, b_Cell);
								if(d_Slot < best_Later) { best_Later = d_Slot; }
							}
							else if(!fwp.before_Node_Id)
							{
								// End-of-quest slot (after final objective)
								const d_End = est_Pair_Sec(a_Cell, fwp.cell);
								if(d_End < best_Later) { best_Later = d_End; }
							}
						}
						if(is_Final_Obj || now_Delta <= best_Later + 0.5)
						{
							resolve_And_Visit(fwp, "Forced Waypoint (optimal slot)", 0, 0);
						}
					}
				}
			}
			const obj_Wt_Credit = is_Final_Obj ? val_Info.row_Base_Wt : 0;
			resolve_And_Visit(obj, "Main Objective #" + obj_Seq_Num + (is_Final_Obj ? " (Completes Quest)" : "") + ": " + obj.label, obj_Wt_Credit, 0);
			if(is_Final_Obj)
			{
				quest_Completed_Flag = true;
				// After quest completion: loot nearby end-chamber chests AND evaluate post-completion optionals (e.g. The Pit's Juiblex -> instant Recall with 0s climb-out!)
				if(opts.route_Mode !== "speedrun")
				{
					scoop_Worthy_Detours(40, true, false, false);
					scoop_Worthy_Detours(0, false, false, true);
				}
				else
				{
					// Even in Speedrun mode, honor manually Force-Included post-completion optionals
					scoop_Worthy_Detours(0, false, true, true);
				}
			}
			else
			{
				scoop_Worthy_Detours(55, false, false, false);
			}
		}
	}
	// Guarantee any remaining user-defined Forced Waypoints (e.g. on Explore-only maps or after final objective) are routed!
	if(forced_WP_Nodes.length > 0)
	{
		for(let fi = 0; fi < forced_WP_Nodes.length; fi++)
		{
			const fwp = forced_WP_Nodes[fi];
			if(!visited_Node_Ids.has(fwp.id))
			{
				resolve_And_Visit(fwp, "Forced Waypoint", 0, 0);
			}
		}
	}
	// Sweep remaining dungeon-wide optional/loot detours in Full Clear mode, OR any explicitly Force-Included distant optionals (e.g. Avatar of Juiblex)!
	const has_Forced_Opt = Array.from(node_Opt_Override.values()).some(v => v === "include");
	if(opts.route_Mode === "full")
	{
		scoop_Worthy_Detours(0, false, false);
	}
	else if(has_Forced_Opt)
	{
		scoop_Worthy_Detours(0, false, true);
	}

	// Optional traps & fuzzy-radius / traversed-area enemy engagement along the routed cells
	const routed_Cell_Set = new Set();
	for(let s = 0; s < steps.length; s++)
	{
		const pc = steps[s].path_Cells || [];
		for(let k = 0; k < pc.length; k++) { routed_Cell_Set.add(pc[k]); }
	}
	const engagement_Summary = quest.enemy_Layer
		? compute_Quest_Route_Enemy_Engagement(quest, steps, routed_Cell_Set, cell_Map, visited_Node_Ids, node_By_Id, opts, total_Travel_Sec)
		: null;
	if(engagement_Summary)
	{
		total_Combat_Sec += engagement_Summary.en_Route_Combat_Sec;
		total_Travel_Sec += engagement_Summary.da_Travel_Penalty_Sec;
	}
	const stealth_Summary = evaluate_Quest_Sectional_Stealth(quest, steps, engagement_Summary, opts, phys);
	if(stealth_Summary && stealth_Summary.leg_Map)
	{
		for(let si = 0; si < steps.length; si++)
		{
			const sr = stealth_Summary.leg_Map.get(steps[si].step_Num);
			if(sr) { steps[si].stealth_Info = sr; }
		}
	}
	for(let i = 0; i < nodes.length; i++)
	{
		const n = nodes[i];
		if(n.type === "portal")
		{
			const active_Portal = routed_Cell_Set.has(Number(n.cell));
			node_Decisions.set(n.id, {
				routed: active_Portal,
				step_Num: 0,
				reason: active_Portal ? "Traversed via teleport link on active route" : "Available chamber portal (not traversed in current route)",
				delta_Wt: 0,
				delta_Sec: 0,
				delta_WT: 0
			});
		}
		else if(n.type === "trap")
		{
			if(opts.disarm_Traps && routed_Cell_Set.has(Number(n.cell)))
			{
				total_Interact_Sec += get_Node_Interaction_Sec(n);
				node_Decisions.set(n.id, { routed: true, step_Num: 0, reason: "Disarmed en route (+3.0s trap panel)", delta_Wt: 0, delta_Sec: 3.0, delta_WT: 0 });
			}
			else
			{
				node_Decisions.set(n.id, { routed: false, step_Num: 0, reason: opts.disarm_Traps ? "Off routed path (avoided)" : "Evaded / bypassed (enable Disarm Traps to add +3s)", delta_Wt: 0, delta_Sec: 0, delta_WT: 0 });
			}
		}
		else if(n.type === "encounter" && !node_Decisions.has(n.id))
		{
			const on_Route_Cell = routed_Cell_Set.has(Number(n.cell));
			const pull_Prob = (engagement_Summary && engagement_Summary.pack_Prob_Map.has(n.id))
				? engagement_Summary.pack_Prob_Map.get(n.id)
				: (on_Route_Cell ? 1.0 : 0.0);
			if(pull_Prob >= 0.12)
			{
				const base_C_Raw = Math.max(0, Number(n.combat_Sec || 8));
				const base_C = (base_C_Raw > 0 && typeof scale_Quest_Encounter_Combat_Sec === "function")
					? scale_Quest_Encounter_Combat_Sec(base_C_Raw, n, quest)
					: base_C_Raw;
				const mult_C = n.optional_Pack
					? (opts.route_Mode === "full" ? 0.5 : 0)
					: (opts.route_Mode === "speedrun" ? 0.30 : (opts.route_Mode === "full" ? 1.0 : 0.72));
				const eff_C = Math.round(base_C * mult_C * pull_Prob);
				total_Combat_Sec += eff_C;
				const pct_Lbl = Math.round(pull_Prob * 100) + "% pull";
				node_Decisions.set(n.id, {
					routed: pull_Prob >= 0.35,
					step_Num: 0,
					en_Route_Encounter: true,
					pull_Prob: pull_Prob,
					reason: n.optional_Pack
						? ("Optional pack near route (" + pct_Lbl + " · skippable)")
						: (opts.route_Mode === "speedrun"
							? ("Aggroed en route (" + pct_Lbl + " · ~" + eff_C + "s run-through)")
							: ("Engaged along active route (" + pct_Lbl + " · ~" + eff_C + "s combat)")),
					delta_Wt: 0,
					delta_Sec: eff_C,
					delta_WT: 0
				});
			}
			else
			{
				node_Decisions.set(n.id, {
					routed: false,
					step_Num: 0,
					pull_Prob: pull_Prob,
					reason: n.optional_Pack ? "Optional / skippable side pack (off active route)" : "Side-room encounter (outside aggro range / behind wall)",
					delta_Wt: 0,
					delta_Sec: 0,
					delta_WT: 0
				});
			}
		}
	}

	// Populate crystal-clear skip explanations for EVERY unvisited node (reusing one single-source field!)
	const final_Skip_Field = compute_Quest_3D_Field(quest, cur_Cell, satisfied, opts, phys, -1);
	for(let i = 0; i < nodes.length; i++)
	{
		const n = nodes[i];
		if(node_Decisions.has(n.id)) { continue; }
		const rw = val_Info.node_Weights.get(n.id) || { weight: 0, breakdown: "" };
		let skip_Reason = "";
		const forced_Opt_St = node_Opt_Override.get(n.id) || "auto";
		if(forced_Opt_St === "failed")
		{
			skip_Reason = "Marked Failed (✕) in Optionals Override — XP excluded";
		}
		else if(forced_Opt_St === "done")
		{
			skip_Reason = "Marked Completed (✔) in Optionals Overlay";
		}
		else if(forced_Opt_St === "skip")
		{
			skip_Reason = n.type === "chest" ? "Manually Skipped (⊘ Force Skip Chest Override)" : "Manually Skipped (✕) in Optionals Overlay";
		}
		else if(forced_Opt_St === "ransacked")
		{
			skip_Reason = "Disabled by Optional Ransack Cutoff threshold";
		}
		else if(n.type === "key" && opts.has_Open_Lock)
		{
			skip_Reason = "Bypassed! Locked door picked with Open Lock (~3.0s) instead of key detour";
		}
		else if(n.type === "shrine")
		{
			skip_Reason = "Optional Rest / Rez Shrine (stop only if HP/SP low)";
		}
		else if(n.type === "collectable" && !opts.include_Collectables)
		{
			skip_Reason = "Hidden/skipped (Collectables toggle is OFF)";
		}
		else if(opts.route_Mode === "speedrun" && (n.type === "optional" || n.type === "chest" || n.type === "collectable"))
		{
			skip_Reason = "Skipped in Speedrun mode (Main Objectives only)";
		}
		else if(n.type === "optional" || n.type === "chest" || n.type === "collectable")
		{
			const ev = evaluate_Detour_Bundle(n, final_Skip_Field);
			if(!ev.feasible)
			{
				skip_Reason = "Skipped: " + ev.reason;
			}
			else
			{
				skip_Reason = "Skipped: " + ev.reason + " < threshold " + wt_Threshold.toFixed(2) + " W/T";
			}
		}
		else if(n.type === "exit_door" || n.type === "end_exit" || n.type === "recall")
		{
			skip_Reason = "Dungeon Exit / Recall (double-click to leave quest)";
		}
		else if(n.type === "landmark")
		{
			skip_Reason = "Named dungeon landmark / area reference";
		}
		else if(n.type === "door")
		{
			skip_Reason = "Not crossed by active route";
		}
		else
		{
			skip_Reason = "Not required for current route";
		}
		node_Decisions.set(n.id, {
			routed: false,
			step_Num: 0,
			reason: skip_Reason,
			delta_Wt: rw.weight,
			delta_Sec: 0,
			delta_WT: 0
		});
	}

	// Credit active Non-Spatial / Multi-Kill Optionals (along-path judgment or manual Include override!)
	const resolved_Opt_States = [];
	const wt_Per_XP_Live = (val_Info.row && Number(val_Info.row.total_Experience || 0) > 0 && typeof compute_Experience_Weight_For_Row === "function")
		? (Math.max(0.01, Number(compute_Experience_Weight_For_Row(val_Info.row) || 0)) / Number(val_Info.row.total_Experience))
		: (val_Info.row_Base_Wt / Math.max(1, Number((val_Info.row && val_Info.row.base_Experience) || 1000)));
	for(let i = 0; i < q_Opts_List.length; i++)
	{
		const qo = q_Opts_List[i];
		const rec = normalize_Optional_Override_Record(opt_Ov_Map[qo.id]);
		const rem_Pct = get_Optional_Ransack_Remaining_Pct(rec.runs);
		const ransack_Cut = is_Optional_Disabled_By_Ransack(rec);
		let is_Active = false;
		const is_Done = Boolean(rec.done);
		const is_Failed = Boolean(rec.failed);
		const linked_Ids = Array.isArray(qo.node_Ids) && qo.node_Ids.length > 0
			? qo.node_Ids
			: (qo.node_Id ? [qo.node_Id] : []);
		if(is_Failed)
		{
			is_Active = false;
		}
		else if(qo.auto_With_Node && node_Decisions.has(qo.auto_With_Node) && node_Decisions.get(qo.auto_With_Node).routed)
		{
			is_Active = !is_Done && rec.mode !== "skip" && !ransack_Cut;
			if(is_Active)
			{
				const mult = val_Info.row ? Math.max(1.0, (Number(val_Info.row.total_Experience || 0) / Math.max(1, Number(val_Info.row.base_Experience || 1))) * 0.72) : 1.5;
				const xp_Auto = Number(qo.xp || 0) > 0 ? Number(qo.xp) : Math.round(Number((val_Info.row && val_Info.row.base_Experience) || 1200) * (Number(qo.xp_Pct || 0) / 100.0));
				total_Opt_Wt += xp_Auto * (rem_Pct / 100.0) * mult * wt_Per_XP_Live;
			}
		}
		else if(linked_Ids.length > 0)
		{
			is_Active = linked_Ids.some(nid =>
			{
				const nd = node_Decisions.get(nid);
				return Boolean(nd && nd.routed);
			});
		}
		else
		{
			if(is_Done) { is_Active = false; }
			else if(rec.mode === "include") { is_Active = true; }
			else if(rec.mode === "skip" || ransack_Cut) { is_Active = false; }
			else if(opts.route_Mode === "full") { is_Active = true; }
			else if(opts.route_Mode === "speedrun") { is_Active = false; }
			else { is_Active = Boolean(qo.common_Along_Path); }

			if(is_Active)
			{
				const mult = val_Info.row ? Math.max(1.0, (Number(val_Info.row.total_Experience || 0) / Math.max(1, Number(val_Info.row.base_Experience || 1))) * 0.72) : 1.5;
				const opt_Wt = Number(qo.xp || 0) * (rem_Pct / 100.0) * mult * wt_Per_XP_Live;
				total_Opt_Wt += opt_Wt;
				total_Combat_Sec += Number(qo.est_Sec || 12);
			}
		}
		resolved_Opt_States.push({
			opt: qo,
			override: rec.mode,
			rec: rec,
			rem_Pct: rem_Pct,
			ransack_Disabled: ransack_Cut && !is_Done && !is_Failed && rec.mode !== "include",
			active: is_Active,
			done: is_Done,
			failed: is_Failed
		});
	}

	total_Travel_Sec += Math.max(0, variant_Extra_Travel_Sec);
	const total_Sec = total_Travel_Sec + total_Interact_Sec + total_Combat_Sec;
	const total_Min = Math.max(0.1, total_Sec / 60.0);
	const total_Wt = Math.max(0, val_Info.row_Base_Wt + total_Opt_Wt - ddoor_Scroll_Wt_Total);
	const recall_On_Complete = Boolean(quest.recall_On_Complete || steps.some(s => s.node && (s.node.ends_Quest || s.node.recall_On_Complete)));
	const post_Comp_Steps = steps.filter(s => s.after_Completion).length;

	const sol_Result = {
		quest: quest,
		opts: opts,
		phys: phys,
		val_Info: val_Info,
		wt_Threshold: wt_Threshold,
		ref_Route_WT: ref_Route_WT,
		min_Scroll_Save_Sec: min_Scroll_Save_Sec,
		scroll_Wt_Cost: scroll_Wt_Cost,
		cell_Map: cell_Map,
		steps: steps,
		node_Decisions: node_Decisions,
		resolved_Optionals: resolved_Opt_States,
		forced_Waypoints: forced_WP_Nodes,
		skipped_DDoors: Object.keys(skipped_DD_Map),
		blocked_Walls: Object.keys(blocked_Walls_Map),
		active_Variants: active_Variants,
		active_Variant_Notes: active_Variant_Notes,
		engagement_Summary: engagement_Summary,
		maze_Solution: crucible_Maze_Sol,
		stealth_Summary: stealth_Summary,
		summary: {
			total_Dist_M: Math.round(total_Dist_M),
			travel_Sec: Math.round(total_Travel_Sec),
			interact_Sec: Math.round(total_Interact_Sec),
			combat_Sec: Math.round(total_Combat_Sec),
			total_Sec: Math.round(total_Sec),
			total_Min: Number(total_Min.toFixed(2)),
			base_Wt: Number(val_Info.row_Base_Wt.toFixed(2)),
			opt_Wt: Number(total_Opt_Wt.toFixed(2)),
			total_Wt: Number(total_Wt.toFixed(2)),
			est_WT: Number((total_Wt / total_Min).toFixed(2)),
			ddoor_Count: ddoor_Count,
			ddoor_Free_Used: ddoor_Free_Used,
			ddoor_Scrolls_Used: ddoor_Scrolls_Used,
			ddoor_Scroll_Wt_Total: Number(ddoor_Scroll_Wt_Total.toFixed(2)),
			ddoor_Saved_Sec: Math.round(ddoor_Saved_Total_Sec),
			ddoor_Blocked_Reason: (ddoor_Cfg.enabled && !ddoor_Cfg.allowed) ? (ddoor_Cfg.blocked_Reason || "Restricted") : "",
			recall_On_Complete: recall_On_Complete,
			post_Comp_Steps: post_Comp_Steps,
			uses_NavMesh: Boolean(quest.navMesh && Array.isArray(quest.navMesh.polys) && quest.navMesh.polys.length > 0),
			jump_Count: total_Jump_Count,
			drop_Count: total_Drop_Count,
			da_Level: engagement_Summary ? engagement_Summary.da_Level : "None",
			active_Chasers: engagement_Summary ? engagement_Summary.active_Chasers : 0,
			da_Travel_Penalty_Sec: engagement_Summary ? engagement_Summary.da_Travel_Penalty_Sec : 0,
			traversed_Area_Pct: engagement_Summary ? Math.round(engagement_Summary.traversed_Area_Frac * 100) : 0
		}
	};
	if(_quest_Route_LRU_Cache.size >= _QUEST_ROUTE_LRU_MAX)
	{
		const oldest_Key = _quest_Route_LRU_Cache.keys().next().value;
		if(oldest_Key !== undefined) { _quest_Route_LRU_Cache.delete(oldest_Key); }
	}
	_quest_Route_LRU_Cache.set(cache_Key, sol_Result);
	return sol_Result;
}

function get_Quest_Node_Visual_Style(node)
{
	switch(node.type)
	{
		case "entrance":
		case "start":        return { fill: "#22c55e", stroke: "#052e16", glyph: "", icon: "start", r: 12 };
		case "exit_door":
		case "end_exit":
		case "recall":       return { fill: "#10b981", stroke: "#052e16", glyph: "", icon: "exit",  r: 11 };
		case "landmark":     return { fill: "#64748b", stroke: "#0f172a", glyph: "i",   r: 8.0 };
		case "objective":            return { fill: "#f59e0b", stroke: "#451a03", glyph: "★",   r: 13 };
		case "talk_npc":             return { fill: "#38bdf8", stroke: "#082f49", glyph: "🗣",  r: 11.5 };
		case "kill_boss":            return { fill: "#dc2626", stroke: "#fef08a", glyph: "☠",   r: 13 };
		case "clear_gate_encounter": return { fill: "#ea580c", stroke: "#431407", glyph: "⚔",   r: 11.5 };
		case "collect_item":         return { fill: "#10b981", stroke: "#022c22", glyph: "◈",   r: 11 };
		case "socket_item":          return { fill: "#059669", stroke: "#022c22", glyph: "◎",   r: 11 };
		case "solve_puzzle":         return { fill: "#818cf8", stroke: "#1e1b4b", glyph: "❖",   r: 11 };
		case "valve":                return { fill: "#0284c7", stroke: "#082f49", glyph: "⚙",   r: 10.5 };
		case "enter_portal":         return { fill: "#c084fc", stroke: "#2e1065", glyph: "◉",   r: 11 };
		case "optional":             return { fill: "#a855f7", stroke: "#3b0764", glyph: "☆",   r: 11 };
		case "portal":
		{
			const pk = String(node.portal_Kind || "");
			if(pk === "trap")        { return { fill: "#c084fc", stroke: "#2e1065", glyph: "⚡", r: 10.5 }; }
			if(pk === "seam")        { return { fill: "#34d399", stroke: "#022c22", glyph: "⚡", r: 10.5 }; }
			if(pk === "initiate_nw") { return { fill: "#f59e0b", stroke: "#451a03", glyph: "◉", r: 10.5 }; }
			if(pk === "initiate_ne") { return { fill: "#22c55e", stroke: "#052e16", glyph: "◉", r: 10.5 }; }
			if(pk === "initiate_sw") { return { fill: "#f43f5e", stroke: "#4c0519", glyph: "◉", r: 10.5 }; }
			if(pk === "initiate_se") { return { fill: "#818cf8", stroke: "#1e1b4b", glyph: "◉", r: 10.5 }; }
			return { fill: "#38bdf8", stroke: "#082f49", glyph: "◉", r: 10.5 };
		}
		case "chest":        return { fill: "#eab308", stroke: "#422006", glyph: "C",   r: 10 };
		case "collectable":  return { fill: "#14b8a6", stroke: "#042f2e", glyph: "♦",   r: 8.5 };
		case "key":          return { fill: "#fbbf24", stroke: "#451a03", glyph: "K",   r: 10 };
		case "crest":        return { fill: "#10b981", stroke: "#022c22", glyph: "◈",   r: 10 };
		case "crest_socket": return { fill: "#059669", stroke: "#022c22", glyph: "◎",   r: 9.5 };
		case "lever":        return { fill: "#38bdf8", stroke: "#082f49", glyph: "L",   r: 10 };
		case "puzzle_tile":
		case "puzzle_mirror":return { fill: "#818cf8", stroke: "#1e1b4b", glyph: "❖",   r: 10 };
		case "encounter":
		{
			if(node.boss)   { return { fill: "#dc2626", stroke: "#fef08a", glyph: "☠", r: 11.5 }; }
			if(node.ambush) { return { fill: "#ea580c", stroke: "#431407", glyph: "⚔", r: 10.5 }; }
			return { fill: "#ef4444", stroke: "#450a0a", glyph: "⚔", r: 10.0 };
		}
		case "trap":         return { fill: "#f97316", stroke: "#431407", glyph: "!",   r: 8.5 };
		case "shrine":       return { fill: "#60a5fa", stroke: "#172554", glyph: "S",   r: 10 };
		case "forced_waypoint":      return { fill: "#ec4899", stroke: "#fdf2f8", glyph: "📌",  r: 10.5 };
		case "door":
		{
			const dk = node.door_Kind || "closed";
			if(dk === "locked_key")   { return { fill: "#f59e0b", stroke: "#0f172a", glyph: "🔒", r: 9.5 }; }
			if(dk === "lever" || dk === "multi_lever") { return { fill: "#0ea5e9", stroke: "#0f172a", glyph: "⛓", r: 9.5 }; }
			if(dk === "barrier")      { return { fill: "#8b5cf6", stroke: "#0f172a", glyph: "✦", r: 9.5 }; }
			if(dk === "trap_lever")   { return { fill: "#f97316", stroke: "#0f172a", glyph: "!", r: 9.5 }; }
			if(dk === "encounter")    { return { fill: "#dc2626", stroke: "#0f172a", glyph: "⛔", r: 9.5 }; }
			if(dk === "rune")         { return { fill: "#c084fc", stroke: "#0f172a", glyph: "R",  r: 9.5 }; }
			if(dk === "crest_socket") { return { fill: "#10b981", stroke: "#0f172a", glyph: "◈",  r: 9.5 }; }
			if(dk === "secret")       { return { fill: "#94a3b8", stroke: "#0f172a", glyph: "?",  r: 9.5 }; }
			return { fill: "#cbd5e1", stroke: "#0f172a", glyph: "D", r: 8.5 };
		}
		default: return { fill: "#94a3b8", stroke: "#0f172a", glyph: "•", r: 8.5 };
	}
}

function select_Quest_Interior_Floor(floor_Id)
{
	active_Quest_Interior_Floor_Id = String(floor_Id || "all");
	if((quest_Interior_Pit_Schematic_Active || quest_Interior_SC_Schematic_Active) && floor_Id && floor_Id !== "all")
	{
		quest_Interior_Pit_Schematic_Active = false;
		quest_Interior_SC_Schematic_Active = false;
	}
	render_Hub_Map_Tab();
}

function select_Quest_Live_Tier(quest_Name, tier_Idx)
{
	if(!quest_Name) { return; }
	active_Quest_Live_Tier_Pref[quest_Name] = Number(tier_Idx || 0);
	render_Hub_Map_Tab();
}

function render_Quest_Live_Stats_Bar(quest_Name, sol)
{
	const bar = document.getElementById("qm_Live_Stats_Bar");
	if(!bar) { return; }
	if(!quest_Name)
	{
		bar.style.display = "none";
		bar.innerHTML = "";
		return;
	}
	const matches = (typeof resolve_All_Table_Rows_For_Hub_Quest === "function")
		? resolve_All_Table_Rows_For_Hub_Quest(quest_Name)
		: [];
	if(!matches || matches.length === 0)
	{
		bar.style.display = "none";
		bar.innerHTML = "";
		return;
	}
	// Pick user-selected tier or closest match to active character level!
	let pick_Idx = 0;
	if(active_Quest_Live_Tier_Pref[quest_Name] !== undefined && matches[active_Quest_Live_Tier_Pref[quest_Name]])
	{
		pick_Idx = active_Quest_Live_Tier_Pref[quest_Name];
	}
	else if(matches.length > 1)
	{
		const cur_Lvl = (typeof get_Effective_Level === "function") ? Number(get_Effective_Level() || 1) : 1;
		let best_Diff = Infinity;
		for(let i = 0; i < matches.length; i++)
		{
			const rl = Number((matches[i].row && matches[i].row.level) || 1);
			const d = Math.abs(rl - cur_Lvl);
			if(d < best_Diff) { best_Diff = d; pick_Idx = i; }
		}
	}
	const chosen = matches[pick_Idx] || matches[0];
	const row = chosen && chosen.row ? chosen.row : null;
	if(!row)
	{
		bar.style.display = "none";
		bar.innerHTML = "";
		return;
	}
	const tot_Wt = Number(row.total_Weight || 0);
	const tot_XP = Math.round(Number(row.total_Experience !== undefined ? row.total_Experience : (row.base_Experience || 0)));
	const base_XP = Math.round(Number(row.base_Experience || 0));
	const tot_Time = Number(row.total_Time || ((row.base_Time && (row.base_Time[active_Timing_Profile_Name] || row.base_Time.Default)) || 0));
	const wt_Per_Min = Number(row.total_Weight_Over_Time !== undefined ? row.total_Weight_Over_Time : (tot_Wt / Math.max(0.01, tot_Time)));
	const lvl_Num = Number(row.level || 0);
	const tier_Lbl = String(row.adventure_Tier || (lvl_Num >= 30 ? "Legendary" : (lvl_Num >= 20 ? "Epic" : "Heroic")));
	const eff_Diff = (typeof get_Effective_Difficulty === "function") ? get_Effective_Difficulty(row) : "";
	const diff_Tag = eff_Diff ? (" · " + eff_Diff) : "";

	let tier_Btns = "";
	if(matches.length > 1)
	{
		const safe_Q = escape_HTML_Attribute(quest_Name).replace(/'/g, "\\'");
		tier_Btns = "<span class = \"qm_Live_Tier_Group\">" + matches.map((m, idx) =>
		{
			const ml = Number((m.row && m.row.level) || 0);
			const mt = String((m.row && m.row.adventure_Tier) || (ml >= 30 ? "Legendary" : (ml >= 20 ? "Epic" : "Heroic")));
			const t_Short = (mt === "Legendary" ? "Leg" : (mt === "Epic" ? "Epic" : "Her")) + (ml > 0 ? (" L" + ml) : "");
			return "<button type = \"button\" class = \"hm_Pass_Pill" + (idx === pick_Idx ? " is_Active" : "") + "\" onclick = \"select_Quest_Live_Tier('" + safe_Q + "', " + idx + ")\" title = \"Inspect live table calculations for " + escape_HTML_Attribute(mt + (ml > 0 ? (" L" + ml) : "")) + "\">" + escape_HTML_Attribute(t_Short) + "</button>";
		}).join("") + "</span>";
	}
	else if(lvl_Num > 0)
	{
		tier_Btns = "<span class = \"qm_Live_Tier_Badge\">" + escape_HTML_Attribute(tier_Lbl + " L" + lvl_Num + diff_Tag) + "</span>";
	}

	const wt_Tip = (typeof build_Weight_Over_Time_Tooltip === "function") ? build_Weight_Over_Time_Tooltip(row) : "Live Total Weight / Total Time from your Quest Table settings";
	const base_T_Val = Number((row.base_Time && (row.base_Time[active_Timing_Profile_Name] || row.base_Time.Default)) || 0);
	const trav_T_Val = Math.max(0, tot_Time - base_T_Val);
	const time_Tip = "Live Total Time from Quest Table: Base " + base_T_Val.toFixed(2) + "m + Travel " + trav_T_Val.toFixed(2) + "m";
	const xp_Tip = "Live Total Experience from Quest Table (Base XP: " + base_XP.toLocaleString() + ")";

	let rec_Diff_HTML = "";
	if(typeof recommend_Optimal_Difficulty_For_Row === "function" && row.adventure_Type !== "Adventure Area")
	{
		const q_Obj = (typeof DDO_QUEST_INTERIOR_DATA !== "undefined" && DDO_QUEST_INTERIOR_DATA && DDO_QUEST_INTERIOR_DATA[quest_Name]) ? DDO_QUEST_INTERIOR_DATA[quest_Name] : null;
		const rec = recommend_Optimal_Difficulty_For_Row(row, q_Obj);
		if(rec && rec.best)
		{
			const rid = (typeof get_Row_ID === "function") ? get_Row_ID(row) : (row.adventure_Tier + "::" + row.adventure_Name);
			const safe_RID = escape_HTML_Attribute(rid).replace(/'/g, "\\'");
			const p = rec.profile || {};
			const cmp_Keys = ["Normal", "Hard", "Elite", "R1", "R2", "R4", "R6", "R10"];
			const tip_Lines = [
				"Recommended Difficulty: " + rec.best.diff_Label + " (" + rec.best.full_Min.toFixed(2) + "m · " + rec.best.wt.toFixed(2) + " W/T · " + rec.best.risk_Label + ")",
				"Prowess Profile: Offense " + (p.offense_Pct || 100) + "% · Defense " + (p.defense_Pct || 100) + "% · Party " + (p.party_Size || 1) + (p.reaper_Points ? (" · " + p.reaper_Points + " RP") : ""),
				""
			];
			for(let di = 0; di < rec.all_Diffs.length; di++)
			{
				const d = rec.all_Diffs[di];
				if(!cmp_Keys.includes(d.diff_Key) && d.diff_Key !== rec.best.diff_Key) { continue; }
				tip_Lines.push((d.diff_Key === rec.best.diff_Key ? "★ " : "  ") + d.diff_Label + ": " + d.full_Min.toFixed(2) + "m · " + d.wt.toFixed(2) + " W/T · " + d.risk_Label);
			}
			tip_Lines.push("", "Click to open Prowess & Casual→R10 Difficulty Simulator for this quest");
			rec_Diff_HTML = "<button type = \"button\" class = \"qm_Live_Stat_Pill is_Rec_Diff\" onclick = \"open_Combat_Sim_For_Quest('" + safe_RID + "')\" title = \"" + escape_HTML_Attribute(tip_Lines.join("\n")) + "\"><span class = \"qm_Stat_K\">Rec</span><strong>★ " + escape_HTML_Attribute(rec.best.diff_Label) + "</strong></button>";
		}
	}

	if(!window._qm_Stealth_UI_Synced)
	{
		load_Quest_Stealth_Prefs();
		window._qm_Stealth_UI_Synced = true;
	}
	let dr_Pill_HTML = "";
	if(typeof compute_Quest_DR_Immunity_Delta_T === "function" && row.adventure_Type !== "Adventure Area")
	{
		const q_Obj_DR = (typeof DDO_QUEST_INTERIOR_DATA !== "undefined" && DDO_QUEST_INTERIOR_DATA && DDO_QUEST_INTERIOR_DATA[quest_Name]) ? DDO_QUEST_INTERIOR_DATA[quest_Name] : null;
		const dt_Res = compute_Quest_DR_Immunity_Delta_T(row, q_Obj_DR);
		if(dt_Res && (dt_Res.has_Immunity_Wall || dt_Res.total_Delta_T_Sec >= 20))
		{
			const rid_DR = (typeof get_Row_ID === "function") ? get_Row_ID(row) : (row.adventure_Tier + "::" + row.adventure_Name);
			const safe_RID_DR = escape_HTML_Attribute(rid_DR).replace(/'/g, "\\'");
			const dr_Cls = dt_Res.severity === "red" ? "is_DR_Red" : "is_DR_Yellow";
			const dr_Lbl = dt_Res.has_Immunity_Wall
				? "🛑 Immunity Wall"
				: ((dt_Res.severity === "red" ? "🔴 DR +" : "🟡 DR +") + Math.round(dt_Res.total_Delta_T_Sec) + "s");
			const dr_Tip = (dt_Res.has_Immunity_Wall ? (dt_Res.wall_Reason + "\n") : "")
				+ "Estimated DR / Immunity Penalty: +" + dt_Res.total_Delta_T_Sec + "s (Bypassable: +" + dt_Res.bypassable_Delta_T_Sec + "s · Hard: +" + dt_Res.hard_Delta_T_Sec + "s)\nClick to inspect per-monster Δt in Combat Calculator";
			dr_Pill_HTML = "<button type = \"button\" class = \"qm_Live_Stat_Pill " + dr_Cls + "\" onclick = \"open_Combat_Sim_For_Quest('" + safe_RID_DR + "')\" title = \"" + escape_HTML_Attribute(dr_Tip) + "\"><strong>" + escape_HTML_Attribute(dr_Lbl) + "</strong></button>";
		}
	}
	let stealth_Pill_HTML = "";
	if(sol && sol.stealth_Summary && sol.stealth_Summary.enabled)
	{
		if(sol.stealth_Summary.suppressed_Reason)
		{
			stealth_Pill_HTML = "<span class = \"qm_Live_Stat_Pill qm_Stealth_Pill\" title = \"" + escape_HTML_Attribute(sol.stealth_Summary.suppressed_Reason) + "\">🥷 Stealth: Grouped</span>";
		}
		else if(sol.stealth_Summary.stealth_Legs > 0)
		{
			stealth_Pill_HTML = "<span class = \"qm_Live_Stat_Pill qm_Stealth_Pill\" title = \"" + sol.stealth_Summary.stealth_Legs + " leg(s) where sneaking beats both combat and running through\">🥷 Stealth −" + Math.round(sol.stealth_Summary.total_Saved_Sec) + "s (" + sol.stealth_Summary.stealth_Legs + ")</span>";
		}
	}

	bar.style.display = "flex";
	bar.innerHTML = tier_Btns
		+ "<span class = \"qm_Live_Stat_Pill\" title = \"Live Total Weight (Experience + Loot + Favor + Collectables + Wishlist)\"><span class = \"qm_Stat_K\">Weight</span><strong>" + tot_Wt.toFixed(2) + "</strong></span>"
		+ "<span class = \"qm_Live_Stat_Pill is_XP\" title = \"" + escape_HTML_Attribute(xp_Tip) + "\"><span class = \"qm_Stat_K\">XP</span><strong>" + tot_XP.toLocaleString() + "</strong></span>"
		+ "<span class = \"qm_Live_Stat_Pill\" title = \"" + escape_HTML_Attribute(time_Tip) + "\"><span class = \"qm_Stat_K\">Total Time</span><strong>" + tot_Time.toFixed(2) + "m</strong></span>"
		+ "<span class = \"qm_Live_Stat_Pill is_WT\" title = \"" + escape_HTML_Attribute(wt_Tip) + "\"><span class = \"qm_Stat_K\">W/T</span><strong>" + wt_Per_Min.toFixed(2) + "</strong></span>"
		+ rec_Diff_HTML
		+ dr_Pill_HTML
		+ stealth_Pill_HTML;
}

function render_Quest_Floor_Pill_Bar(quest)
{
	const bar = document.getElementById("qm_Floor_Pill_Bar");
	if(!bar) { return; }
	const fls = (quest && Array.isArray(quest.floors)) ? quest.floors : [];
	if(fls.length < 2)
	{
		bar.style.display = "none";
		bar.innerHTML = "";
		return;
	}
	const cur_Val = String(active_Quest_Interior_Floor_Id || "all");
	const is_Chambers = is_Multi_Chamber_Quest(quest);
	const ordered_Fls = fls.slice();
	if(quest && quest.floor_Labels_Override)
	{
		ordered_Fls.sort((a, b) =>
		{
			const la = get_Quest_Floor_Display_Label(quest, a);
			const lb = get_Quest_Floor_Display_Label(quest, b);
			return la.localeCompare(lb, undefined, { numeric: true });
		});
	}
	const pills = [];
	pills.push("<button type = \"button\" class = \"hm_Pass_Pill" + (cur_Val === "all" ? " is_Active" : "") + "\" onclick = \"select_Quest_Interior_Floor('all')\">" + (is_Chambers ? ("All " + ordered_Fls.length) : "All") + "</button>");
	for(let i = 0; i < ordered_Fls.length; i++)
	{
		const fl = ordered_Fls[i];
		const full_Lbl = get_Quest_Floor_Display_Label(quest, fl);
		const safe_Id = (typeof escape_JS_Single_Attr === "function") ? escape_JS_Single_Attr(fl.id) : escape_HTML_Attribute(fl.id).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
		const short_Lbl = full_Lbl.replace(/\s*\([^)]*\)\s*$/, "").trim();
		pills.push("<button type = \"button\" class = \"hm_Pass_Pill" + (cur_Val === fl.id ? " is_Active" : "") + "\" onclick = \"select_Quest_Interior_Floor('" + safe_Id + "')\" title = \"" + escape_HTML_Attribute(full_Lbl) + "\">" + escape_HTML_Attribute(short_Lbl) + "</button>");
	}
	bar.style.display = "flex";
	bar.innerHTML = "<span class = \"hm_Pin_Filter_Label\">" + (is_Chambers ? "Chambers:" : "Floors:") + "</span>" + pills.join("");
}

function populate_Quest_Interior_Controls(quest)
{
	if(quest && active_Quest_Interior_Floor_Quest_Id !== quest.id)
	{
		active_Quest_Interior_Floor_Quest_Id = quest.id;
		active_Quest_Interior_Floor_Id = "all";
	}
	else if(quest && active_Quest_Interior_Floor_Id !== "all")
	{
		const fls = Array.isArray(quest.floors) ? quest.floors : [];
		if(!fls.some(f => f.id === active_Quest_Interior_Floor_Id))
		{
			active_Quest_Interior_Floor_Id = "all";
		}
	}
	render_Quest_Floor_Pill_Bar(quest);
}

function open_Quest_Map_From_Table(ev, quest_Name)
{
	if(ev && ev.stopPropagation) { ev.stopPropagation(); }
	const key = resolve_Quest_Interior_Key(quest_Name);
	if(!key)
	{
		if(typeof show_Toast_Message === "function")
		{
			show_Toast_Message("No interactive 3D Quest Map is available for \"" + String(quest_Name || "") + "\" yet.", 2600);
		}
		return false;
	}
	const q_Meta = (typeof get_Quest_Map_Manifest_Entry === "function" ? get_Quest_Map_Manifest_Entry(key) : null)
		|| DDO_QUEST_INTERIOR_DATA[key];
	const ret_Hub = _resolve_Quest_Hub_Key((q_Meta && q_Meta.parent_Hub) || active_Hub_Map_Key || "Marketplace");
	if((typeof has_Mapped_Hub === "function" && has_Mapped_Hub(ret_Hub)) || (typeof DDO_HUB_MAP_DATA !== "undefined" && DDO_HUB_MAP_DATA[ret_Hub]))
	{
		active_Hub_Map_Key = ret_Hub;
	}
	const pl_Modal = document.getElementById("planners_Modal");
	const modal_Already_Open = Boolean(pl_Modal && pl_Modal.style.display !== "none");
	if(modal_Already_Open && typeof open_Hub_Map_In_Modal === "function")
	{
		open_Hub_Map_In_Modal();
	}
	else if(typeof toggle_Inline_Hub_Map_Dock === "function")
	{
		toggle_Inline_Hub_Map_Dock(true);
		const dock = document.getElementById("inline_Hub_Map_Dock");
		if(dock && typeof dock.scrollIntoView === "function")
		{
			dock.scrollIntoView({ behavior: "smooth", block: "nearest" });
		}
	}
	return open_Quest_Interior_Map(key, ret_Hub);
}

function open_Quest_Interior_Map(quest_Name, return_Hub = "", entrance_Node_Id = "", keep_Auto_Follow = false)
{
	const key = resolve_Quest_Interior_Key(quest_Name);
	if(!key) { return false; }
	active_Quest_Interior_Key = key;
	const q_Meta = (typeof get_Quest_Map_Manifest_Entry === "function" ? get_Quest_Map_Manifest_Entry(key) : null)
		|| DDO_QUEST_INTERIOR_DATA[key];
	const eff_Ret = _resolve_Quest_Hub_Key(return_Hub || (q_Meta && q_Meta.parent_Hub) || active_Hub_Map_Key || "Marketplace");
	active_Quest_Interior_Return_Hub = eff_Ret;
	active_Quest_Entry_Source = { hub: eff_Ret, entrance_Node_Id: entrance_Node_Id || "", quest_Name: key };
	if(!keep_Auto_Follow && typeof hub_Map_User_Locked_View_Layer !== "undefined") { hub_Map_User_Locked_View_Layer = true; }
	if(typeof active_Hub_Map_View_Layer !== "undefined") { active_Hub_Map_View_Layer = "quest"; }
	if(typeof reset_Hub_Map_Zoom_Pan === "function") { reset_Hub_Map_Zoom_Pan(); }
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
	return true;
}

function _is_Interior_Room_Door_Label(lbl)
{
	return /\b(cellar|wing|fashion show|underwater fortress|courtyard|hallway|basement|upper|lower|inner|arena|chamber|vault)\s+entrance\b/i.test(String(lbl || ""));
}

function get_Quest_Final_Objective_Node_Id(quest)
{
	if(!quest || !Array.isArray(quest.nodes) || quest.nodes.length === 0) { return ""; }
	const nodes = quest.nodes;
	const explicit_End = nodes.find(n => n.type === "end_exit" || n.type === "recall" || n.id === "obj_final");
	if(explicit_End) { return explicit_End.id; }
	let best_Order = -1;
	let best_Obj = null;
	for(let i = 0; i < nodes.length; i++)
	{
		const n = nodes[i];
		if(n.type !== "objective") { continue; }
		const ord = Number(n.order || 0);
		if(ord > 0)
		{
			if(ord > best_Order)
			{
				best_Order = ord;
				best_Obj = n;
			}
		}
		else if(best_Order <= 0)
		{
			const lbl = String(n.label || "");
			if(/crafting devices|steam tunnels|rest shrine|resurrection shrine|shrine/i.test(lbl)) { continue; }
			best_Obj = n;
		}
	}
	return best_Obj ? best_Obj.id : "";
}

const DDO_QUEST_SPECIAL_EXIT_RULES = {
	"Misery's Peak": {
		door_Hub: "Korthos Island",
		recall_Hub: "Korthos",
		recall_Portal_Key: "Korthos Island",
		recall_Label: "Finish Out / Recall → Korthos Village"
	},
	"Into the Mists": {
		entry_Aware_Door: true,
		recall_Hub: "Barovia",
		recall_Portal_Key: "The Village of Barovia",
		recall_Label: "Finish Out (Through the Mists) → Barovia"
	},
	"The Body Snatchers": {
		door_Hub: "House Jorasco",
		entry_Aware_Door: true,
		recall_Hub: "Lamordia",
		recall_Portal_Key: "Ludendorf City Hall",
		recall_Label: "Finish Out (Through the Mists) → Lamordia"
	},
	"Beyond the Rift": {
		door_Hub: "Spinner's Prison",
		recall_Hub: "Eveningstar Cavern",
		recall_Portal_Key: "Eveningstar",
		recall_Label: "Finish Out (Across the Rift) → Eveningstar Cavern"
	},
	"The Shroud": {
		entry_Aware_Door: true,
		recall_Hub: "Meridia",
		recall_Portal_Key: "Vale of Twilight",
		recall_Label: "Finish Out / Recall → Meridia"
	},
	"The Legendary Shroud": {
		entry_Aware_Door: true,
		recall_Hub: "Meridia",
		recall_Portal_Key: "Vale of Twilight",
		recall_Label: "Finish Out / Recall → Meridia"
	},
	"Housekeeping": {
		entry_Aware_Door: true,
		end_Exit_By_Entry: {
			"Harbor": { hub: "Harbor", mode: "door", label: "Finish Out → The Harbor (Hut Door)" },
			"Hut from Beyond": { hub: "Hut from Beyond", mode: "recall", label: "Finish Out → The Hut from Beyond" }
		}
	},
	"Halls of Shan-To-Kor": {
		door_Hub: "Steam Tunnels",
		recall_Hub: "Marketplace",
		recall_Label: "Finish Out / Recall → The Marketplace"
	},
	"The Cloven-jaw Scourge: Caverns of Shaagh": {
		door_Hub: "Steam Tunnels",
		recall_Hub: "Marketplace",
		recall_Label: "Finish Out / Recall → The Marketplace"
	}
};

function resolve_Quest_Node_Exit_Target(quest, node)
{
	if(!quest || !node) { return null; }
	const q_Man = (typeof get_Quest_Map_Manifest_Entry === "function") ? get_Quest_Map_Manifest_Entry(quest.quest_Name) : null;
	const spec_Rule = DDO_QUEST_SPECIAL_EXIT_RULES[quest.quest_Name] || null;
	const parent_Hub = _resolve_Quest_Hub_Key((spec_Rule && spec_Rule.door_Hub) || quest.parent_Hub || (q_Man && q_Man.parent_Hub) || active_Quest_Interior_Return_Hub || "Marketplace");
	const recall_Hub = _resolve_Quest_Hub_Key((spec_Rule && spec_Rule.recall_Hub) || quest.recall_Hub || (q_Man && q_Man.recall_Hub) || parent_Hub);
	const same_Entry_Quest = Boolean(active_Quest_Entry_Source && active_Quest_Entry_Source.quest_Name === quest.quest_Name);
	const entry_Hub = _resolve_Quest_Hub_Key((same_Entry_Quest && active_Quest_Entry_Source.hub) ? active_Quest_Entry_Source.hub : parent_Hub);

	if((node.type === "entrance" || node.type === "start" || node.type === "exit_door") && !_is_Interior_Room_Door_Label(node.label))
	{
		const dest = _resolve_Quest_Hub_Key(node.exit_Hub || ((spec_Rule && spec_Rule.entry_Aware_Door && (!spec_Rule.door_Hub || entry_Hub !== recall_Hub)) ? entry_Hub : parent_Hub) || entry_Hub || parent_Hub);
		const portal_K = node.exit_Portal_Key || "";
		const exit_Verb = node.type === "exit_door" ? "Exit through dungeon door → " : "Exit through entrance door → ";
		return {
			kind: "door",
			hub: dest,
			portal_Key: portal_K,
			quest_Door_Name: portal_K ? "" : (node.exit_Quest_Pin || quest.quest_Name),
			action_Text: exit_Verb + dest
		};
	}

	const final_Obj_Id = get_Quest_Final_Objective_Node_Id(quest);
	const is_End_Node = (node.type === "end_exit" || node.type === "recall" || (final_Obj_Id && node.id === final_Obj_Id));
	if(is_End_Node)
	{
		// Entry-aware end/recall override when multi-entrance quests vary finish-out behavior by entry!
		const entry_Map = quest.end_Exit_By_Entry || (spec_Rule && spec_Rule.end_Exit_By_Entry) || null;
		if(entry_Map && typeof entry_Map === "object")
		{
			const ent_Key = same_Entry_Quest
				? (active_Quest_Entry_Source.entrance_Node_Id || active_Quest_Entry_Source.hub || "")
				: "";
			const ov = (ent_Key && entry_Map[ent_Key]) || entry_Map[entry_Hub];
			if(ov && ov.hub)
			{
				const ov_Hub = _resolve_Quest_Hub_Key(ov.hub);
				return {
					kind: ov.mode || "recall",
					hub: ov_Hub,
					portal_Key: ov.portal_Key || "",
					quest_Door_Name: ov.mode === "door" ? (ov.quest_Door_Name || quest.quest_Name) : "",
					action_Text: ov.label || ("Finish Out / Recall → " + ov_Hub)
				};
			}
		}
		const dest = _resolve_Quest_Hub_Key(node.recall_Hub || recall_Hub || parent_Hub);
		const same_As_Door = (dest === parent_Hub && !node.recall_Portal_Key && !(spec_Rule && spec_Rule.recall_Portal_Key));
		const default_Label = (spec_Rule && spec_Rule.recall_Label)
			|| ((dest !== parent_Hub ? "Finish Out / Recall → " : "Finish Out → ") + dest);
		return {
			kind: same_As_Door ? "door" : "recall",
			hub: dest,
			portal_Key: node.recall_Portal_Key || (spec_Rule && spec_Rule.recall_Portal_Key) || (same_As_Door ? "" : "__Teleport__"),
			quest_Door_Name: same_As_Door ? quest.quest_Name : "",
			action_Text: default_Label
		};
	}
	return null;
}

function exit_Quest_Interior_Via_Node(node_Id)
{
	if(typeof hub_Map_Zoom_State !== "undefined" && hub_Map_Zoom_State.moved) { return; }
	const sol = quest_Interior_Last_Solution;
	const quest = (sol && sol.quest) || DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key];
	if(!quest || !Array.isArray(quest.nodes)) { return exit_Quest_Interior_To_Hub(); }
	const node = quest.nodes.find(n => n.id === node_Id);
	const target = resolve_Quest_Node_Exit_Target(quest, node);
	if(!target || !target.hub) { return exit_Quest_Interior_To_Hub(); }

	const dest = _resolve_Quest_Hub_Key(target.hub);
	const dest_Mapped = (typeof has_Mapped_Hub === "function" && has_Mapped_Hub(dest))
		|| (typeof DDO_HUB_MAP_DATA !== "undefined" && Boolean(DDO_HUB_MAP_DATA[dest]));
	if(!dest_Mapped)
	{
		return exit_Quest_Interior_To_Hub();
	}
	if(typeof hide_Hub_Map_Tooltip === "function") { hide_Hub_Map_Tooltip(); }
	active_Hub_Map_Key = dest;
	active_Hub_Map_View_Layer = "hub";
	active_Hub_Map_Custom_Start_Pt = null;
	active_Hub_Map_Selected_Quest = "";
	if(typeof _pending_Hub_Arrival_Hint !== "undefined")
	{
		_pending_Hub_Arrival_Hint = {
			hub: dest,
			arrival_Key: target.portal_Key || "",
			quest_Door_Name: target.quest_Door_Name || ""
		};
	}
	if(typeof reset_Hub_Map_Zoom_Pan === "function") { reset_Hub_Map_Zoom_Pan(); }
	if(typeof show_Toast_Message === "function")
	{
		const icon = target.kind === "door" ? "🚪 " : "✨ ";
		show_Toast_Message(icon + target.action_Text, 2400);
	}
	if(typeof populate_Hub_Map_Arrival_Dropdown === "function") { populate_Hub_Map_Arrival_Dropdown(); }
	render_Hub_Map_Tab();
}

function exit_Quest_Interior_To_Hub()
{
	const q = (typeof DDO_QUEST_INTERIOR_DATA !== "undefined" && DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key])
		|| (typeof get_Quest_Map_Manifest_Entry === "function" ? get_Quest_Map_Manifest_Entry(active_Quest_Interior_Key) : null);
	const dest = _resolve_Quest_Hub_Key(active_Quest_Interior_Return_Hub || (q && q.parent_Hub) || "Marketplace");
	const dest_Mapped = (typeof has_Mapped_Hub === "function" && has_Mapped_Hub(dest))
		|| (typeof DDO_HUB_MAP_DATA !== "undefined" && Boolean(DDO_HUB_MAP_DATA[dest]));
	if(dest_Mapped)
	{
		active_Hub_Map_Key = dest;
		active_Hub_Map_View_Layer = "hub";
		active_Hub_Map_Custom_Start_Pt = null;
		active_Hub_Map_Selected_Quest = "";
		if(typeof reset_Hub_Map_Zoom_Pan === "function") { reset_Hub_Map_Zoom_Pan(); }
		if(typeof populate_Hub_Map_Arrival_Dropdown === "function") { populate_Hub_Map_Arrival_Dropdown(); }
		render_Hub_Map_Tab();
	}
	else if(typeof set_Hub_Map_View_Layer === "function")
	{
		set_Hub_Map_View_Layer("world");
	}
}

function get_Quest_Exit_Method_Info(quest, sol)
{
	const q = quest || (sol && sol.quest) || null;
	if(!q) { return { method: "Recall", short_Tag: "EXIT · RECALL", hub: "", icon: "🏁", detail: "Recall out upon completion (0s exit)" }; }
	const q_Man = (typeof get_Quest_Map_Manifest_Entry === "function") ? get_Quest_Map_Manifest_Entry(q.quest_Name) : null;
	const spec_Rule = DDO_QUEST_SPECIAL_EXIT_RULES[q.quest_Name] || null;
	const parent_Hub = _resolve_Quest_Hub_Key((spec_Rule && spec_Rule.door_Hub) || q.parent_Hub || (q_Man && q_Man.parent_Hub) || active_Quest_Interior_Return_Hub || "Marketplace");
	const recall_Hub = _resolve_Quest_Hub_Key((spec_Rule && spec_Rule.recall_Hub) || q.recall_Hub || (q_Man && q_Man.recall_Hub) || parent_Hub);
	const sm = (sol && sol.summary) ? sol.summary : {};
	const is_Recall = Boolean(sm.recall_On_Complete || q.recall_On_Complete);
	const has_End_Door = Array.isArray(q.nodes) && q.nodes.some(n => n && (n.type === "end_exit" || n.type === "recall"));
	if(is_Recall)
	{
		const post_Note = Number(sm.post_Comp_Steps || 0) > 0 ? " (after post-completion optional)" : "";
		return {
			method: "Recall",
			short_Tag: "EXIT · RECALL",
			hub: recall_Hub,
			icon: "🏁",
			detail: "Recall out → " + recall_Hub + " (0s walk" + post_Note + ")"
		};
	}
	if(has_End_Door)
	{
		return {
			method: "Finish Out",
			short_Tag: "EXIT · FINISH OUT",
			hub: recall_Hub,
			icon: "🚪",
			detail: "Use Finish Out portal/door → " + recall_Hub
		};
	}
	const dd_Avail = Boolean(sol && sol.phys && sol.phys.ddoor && sol.phys.ddoor.enabled && sol.phys.ddoor.allowed);
	if(dd_Avail)
	{
		return {
			method: "Dimension Door",
			short_Tag: "EXIT · DDOOR",
			hub: parent_Hub,
			icon: "🌀",
			detail: "Dimension Door to Entrance → Exit to " + parent_Hub
		};
	}
	return {
		method: "Exit Door",
		short_Tag: "EXIT · DOOR",
		hub: parent_Hub,
		icon: "🚪",
		detail: "Exit via Dungeon Door → " + parent_Hub
	};
}

function focus_Quest_Map_On_Target(u, v, z, label_Txt, switch_Floor = true)
{
	const sol = quest_Interior_Last_Solution;
	const quest = (sol && sol.quest) || DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key];
	if(!quest || !Number.isFinite(Number(u)) || !Number.isFinite(Number(v))) { return; }
	const tu = Number(u), tv = Number(v), tz = Number(z);
	let switched_Fl = false;
	if(switch_Floor && Number.isFinite(tz) && active_Quest_Interior_Floor_Id !== "all" && Array.isArray(quest.floors) && quest.floors.length > 1)
	{
		const cur_Fl = quest.floors.find(f => f.id === active_Quest_Interior_Floor_Id);
		const in_Cur = cur_Fl && tz >= Number(cur_Fl.z_Min) && tz <= Number(cur_Fl.z_Max);
		if(!in_Cur)
		{
			let best_Fl = null, best_Dist = Infinity;
			for(let i = 0; i < quest.floors.length; i++)
			{
				const f = quest.floors[i];
				const z0 = Number(f.z_Min), z1 = Number(f.z_Max);
				if(tz >= z0 && tz <= z1) { best_Fl = f; best_Dist = 0; break; }
				const d = Math.min(Math.abs(tz - z0), Math.abs(tz - z1));
				if(d < best_Dist) { best_Dist = d; best_Fl = f; }
			}
			if(best_Fl && best_Fl.id !== active_Quest_Interior_Floor_Id)
			{
				active_Quest_Interior_Floor_Id = best_Fl.id;
				switched_Fl = true;
			}
		}
	}
	if(typeof hide_Hub_Map_Tooltip === "function") { hide_Hub_Map_Tooltip(); }
	if(switched_Fl && typeof render_Quest_Interior_Map_View === "function")
	{
		render_Quest_Interior_Map_View();
	}
	if(typeof hub_Map_Zoom_State !== "undefined" && typeof apply_Hub_Map_Zoom_Transform === "function")
	{
		const tgt_Scale = Math.max(1.55, Number(hub_Map_Zoom_State.scale || 1.0));
		hub_Map_Zoom_State.scale = tgt_Scale;
		hub_Map_Zoom_State.vx = tu - (Number(quest.width || 1000) / tgt_Scale) * 0.5;
		hub_Map_Zoom_State.vy = tv - (Number(quest.height || 800) / tgt_Scale) * 0.5;
		apply_Hub_Map_Zoom_Transform();
	}
	if(typeof show_Toast_Message === "function" && label_Txt)
	{
		show_Toast_Message("⇢ Jumped to " + label_Txt, 2000);
	}
}

function jump_To_Quest_Connection_Destination(kind, ref_Id, target_U, target_V, target_Z)
{
	if(typeof hub_Map_Zoom_State !== "undefined" && hub_Map_Zoom_State.moved) { return; }
	const sol = quest_Interior_Last_Solution;
	const quest = (sol && sol.quest) || DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key];
	if(!quest) { return; }
	const cell_Map = (sol && sol.cell_Map) ? sol.cell_Map : build_Quest_Cell_Index(quest);

	if(kind === "teleport_link")
	{
		const tp = (quest.teleport_Links || []).find(x => x.id === ref_Id);
		if(!tp) { return; }
		const c_From = cell_Map.get(Number(tp.from_Cell));
		const c_To = cell_Map.get(Number(tp.to_Cell));
		const fu = Number.isFinite(Number(tp.from_U)) ? Number(tp.from_U) : (c_From ? c_From.u : NaN);
		const fv = Number.isFinite(Number(tp.from_V)) ? Number(tp.from_V) : (c_From ? c_From.v : NaN);
		const tu = Number.isFinite(Number(tp.to_U)) ? Number(tp.to_U) : (c_To ? c_To.u : NaN);
		const tv = Number.isFinite(Number(tp.to_V)) ? Number(tp.to_V) : (c_To ? c_To.v : NaN);
		// For bidirectional portals, if already centered near destination, toggle back to source!
		let use_Src = false;
		if(!tp.one_Way && typeof hub_Map_Zoom_State !== "undefined" && Number.isFinite(fu) && Number.isFinite(tu))
		{
			const cur_Cx = Number(hub_Map_Zoom_State.vx || 0) + (Number(quest.width || 1000) / Math.max(0.75, hub_Map_Zoom_State.scale || 1)) * 0.5;
			const cur_Cy = Number(hub_Map_Zoom_State.vy || 0) + (Number(quest.height || 800) / Math.max(0.75, hub_Map_Zoom_State.scale || 1)) * 0.5;
			if(Math.hypot(cur_Cx - tu, cur_Cy - tv) < 60 && Math.hypot(cur_Cx - fu, cur_Cy - fv) > 80) { use_Src = true; }
		}
		const dst_C = use_Src ? c_From : c_To;
		const dst_U = use_Src ? fu : tu;
		const dst_V = use_Src ? fv : tv;
		focus_Quest_Map_On_Target(dst_U, dst_V, dst_C ? dst_C.z : NaN, (tp.short_Tag || tp.label || "Connected Chamber"));
		return;
	}
	if(kind === "portal_node")
	{
		const node = (quest.nodes || []).find(n => n.id === ref_Id);
		if(!node) { return; }
		const tp_List = Array.isArray(quest.teleport_Links) ? quest.teleport_Links : [];
		let dst_Cell = Number(node.portal_Target_Cell || node.to_Cell || -1);
		let dst_Lbl = node.portal_Target_Label || "";
		if(dst_Cell < 0)
		{
			for(let i = 0; i < tp_List.length; i++)
			{
				const tp = tp_List[i];
				if(Number(tp.from_Cell) === Number(node.cell)) { dst_Cell = Number(tp.to_Cell); dst_Lbl = tp.short_Tag || tp.label; break; }
				if(!tp.one_Way && Number(tp.to_Cell) === Number(node.cell)) { dst_Cell = Number(tp.from_Cell); dst_Lbl = tp.short_Tag || tp.label; break; }
			}
		}
		const dc = cell_Map.get(dst_Cell);
		if(dc)
		{
			focus_Quest_Map_On_Target(dc.u, dc.v, dc.z, dst_Lbl || ("Portal Destination (Cell " + dst_Cell + ")"));
		}
		return;
	}
	if(kind === "ddoor_step")
	{
		const start_N = (quest.nodes || []).find(n => n.type === "entrance" || n.type === "start");
		if(start_N)
		{
			focus_Quest_Map_On_Target(start_N.u, start_N.v, start_N.z, "Quest Start (Dimension Door Arrival)");
		}
		return;
	}
	if(kind === "offmesh_link" || kind === "node_floor")
	{
		focus_Quest_Map_On_Target(target_U, target_V, target_Z, ref_Id || "Connected Floor");
	}
}

function show_Quest_DDoor_Jump_Tooltip(ev, step_Num)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const sol = quest_Interior_Last_Solution;
	if(!tip || !sol || !Array.isArray(sol.steps)) { return; }
	const st = sol.steps.find(x => x.step_Num === Number(step_Num));
	if(!st || !st.used_DDoor) { return; }
	const dd = (sol.phys && sol.phys.ddoor) ? sol.phys.ddoor : {};
	const src_Lbl = st.ddoor_Item_Label || dd.label || "Dimension Door";
	const cast_Bit = "Cast " + Number(dd.cast_Sec || 1.35).toFixed(2) + "s + Step-In " + Number(dd.step_In_Sec || 0.8).toFixed(1) + "s"
		+ (st.ddoor_Cross_Block ? (" + Cross-Block Load " + Number(st.ddoor_Load_Sec || 2.5).toFixed(1) + "s") : " (Same-Block Instant Snap)");
	const saved_Bit = st.ddoor_Saved_Sec > 0
		? ("<span style = \"color:#4ade80; font-weight:700;\">⚡ Saves ~" + Math.round(st.ddoor_Saved_Sec) + "s vs. walking back</span>")
		: "<span style = \"color:#38bdf8; font-weight:700;\">⚡ Bypasses one-way drop / detour</span>";
	const wt_Note = st.ddoor_Channel === "quest_item"
		? "<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#34d399;\">🪞 Free Quest Trinket Charge (0 scroll weight cost)</div>"
		: (st.ddoor_Is_Scroll
			? ("<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#fbbf24;\">📜 Scroll Weight Cost: −" + Number(st.ddoor_Scroll_Wt || 0).toFixed(2) + " wt (beat " + Number(sol.min_Scroll_Save_Sec || 0).toFixed(1) + "s break-even at " + Number(sol.ref_Route_WT || 1).toFixed(2) + " W/m)</div>")
			: "");
	tip.innerHTML = "<div class = \"hm_Tip_Title\">🌀 Dimension Door Shortcut · Step #" + st.step_Num + "</div>"
		+ "<div class = \"hm_Tip_Sub\">" + escape_HTML_Attribute(src_Lbl) + (dd.persistent && st.ddoor_Channel !== "quest_item" ? " · Persistent Portal" : " · 30s Portal") + "</div>"
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px;\">" + saved_Bit + "</div>"
		+ wt_Note
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#cbd5e1;\">⏱ " + escape_HTML_Attribute(cast_Bit) + " = " + Number(st.ddoor_Cost_Sec || 0).toFixed(1) + "s total</div>"
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#c084fc;\">Returns directly to Quest Start before heading to " + escape_HTML_Attribute(_sanitize_Quest_Display_Label(st.node && st.node.label)) + "</div>"
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#38bdf8; font-weight:700;\">⇢ Double-click: Jump to Quest Start · Click: Skip or edit DDoor</div>";
	tip.style.display = "block";
	if(typeof move_Hub_Map_Tooltip === "function") { move_Hub_Map_Tooltip(ev); }
}

function show_Quest_Teleport_Link_Tooltip(ev, link_Id)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const sol = quest_Interior_Last_Solution;
	if(!tip || !sol || !sol.quest || !Array.isArray(sol.quest.teleport_Links)) { return; }
	const tp = sol.quest.teleport_Links.find(x => x.id === link_Id);
	if(!tp) { return; }
	const dir_Txt = tp.one_Way ? "One-Way Transition" : "Bidirectional Chamber Link (In & Back)";
	let routed_Txt = "<span style = \"color:#94a3b8;\">Optional branch (not used in current route)</span>";
	for(let s = 0; s < (sol.steps || []).length; s++)
	{
		const pc = sol.steps[s].path_Cells || [];
		for(let k = 0; k < pc.length - 1; k++)
		{
			if((pc[k] === tp.from_Cell && pc[k + 1] === tp.to_Cell) || (!tp.one_Way && pc[k] === tp.to_Cell && pc[k + 1] === tp.from_Cell))
			{
				routed_Txt = "<span style = \"color:#4ade80; font-weight:700;\">✓ Active on Current Route</span>";
				break;
			}
		}
	}
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + escape_HTML_Attribute(tp.short_Tag || "Portal Link") + " · " + escape_HTML_Attribute(tp.label || "") + "</div>"
		+ "<div class = \"hm_Tip_Sub\">" + routed_Txt + " · " + escape_HTML_Attribute(dir_Txt) + "</div>"
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#cbd5e1;\">⏱ Transition overhead: ~" + Number(tp.cost_Sec || 1.5).toFixed(1) + "s</div>"
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#38bdf8; font-weight:700;\">⇢ Double-click: Jump to destination chamber / floor</div>";
	tip.style.display = "block";
	if(typeof move_Hub_Map_Tooltip === "function") { move_Hub_Map_Tooltip(ev); }
}

let _qm_Overlap_Cycle_Step = 0;

function get_Quest_Route_Steps_At_Client_Point(clientX, clientY)
{
	if(typeof document === "undefined" || typeof document.elementsFromPoint !== "function") { return []; }
	if(!Number.isFinite(clientX) || !Number.isFinite(clientY)) { return []; }
	const els = document.elementsFromPoint(clientX, clientY);
	const step_Set = new Set();
	for(let i = 0; i < els.length; i++)
	{
		const g = els[i] && els[i].closest ? els[i].closest(".qm_Route_Leg_Group[data-step-num]") : null;
		if(g)
		{
			const sn = Number(g.getAttribute("data-step-num") || 0);
			if(sn > 0) { step_Set.add(sn); }
		}
	}
	return Array.from(step_Set).sort((a, b) => a - b);
}

function on_Quest_Route_Leg_Click(ev, default_Step)
{
	if(ev && ev.stopPropagation) { ev.stopPropagation(); }
	if(typeof hub_Map_Zoom_State !== "undefined" && hub_Map_Zoom_State.moved) { return; }
	const sol = quest_Interior_Last_Solution;
	if(!sol || !Array.isArray(sol.steps)) { return; }
	const ov_Steps = get_Quest_Route_Steps_At_Client_Point(ev.clientX, ev.clientY);
	let chosen = Number(default_Step || 0);
	if(ov_Steps.length >= 2)
	{
		const cur_Idx = ov_Steps.indexOf(_qm_Overlap_Cycle_Step > 0 ? _qm_Overlap_Cycle_Step : chosen);
		chosen = ov_Steps[(cur_Idx + 1) % ov_Steps.length];
	}
	const st = sol.steps.find(x => x.step_Num === chosen);
	if(!st) { return; }
	set_Quest_Map_Route_Focus(chosen, st.node ? st.node.id : "", true);
	if(ov_Steps.length >= 2) { _qm_Overlap_Cycle_Step = chosen; }
	show_Quest_Route_Leg_Tooltip(ev, chosen, ov_Steps);
}

function clear_Quest_Map_Route_Focus(preserve_Cycle = false)
{
	if(!preserve_Cycle) { _qm_Overlap_Cycle_Step = 0; }
	hide_Quest_Hover_Aggro_Ring();
	const svg = document.getElementById("hm_Overlay_SVG");
	if(!svg) { return; }
	svg.classList.remove("has_QM_Route_Focus", "has_QM_Wire_Focus");
	svg.querySelectorAll(".is_QM_Leg_Active, .is_QM_Wire_Active, .is_QM_Node_Spotlight, .is_QM_TP_Active, .is_QM_DDoor_Active").forEach(el =>
	{
		el.classList.remove("is_QM_Leg_Active", "is_QM_Wire_Active", "is_QM_Node_Spotlight", "is_QM_TP_Active", "is_QM_DDoor_Active");
	});
}

function show_Quest_Route_Leg_Tooltip(ev, step_Num, overlap_Steps_Override = null)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const sol = quest_Interior_Last_Solution;
	if(!tip || !sol || !Array.isArray(sol.steps)) { return; }
	const ov_Steps = Array.isArray(overlap_Steps_Override) ? overlap_Steps_Override : get_Quest_Route_Steps_At_Client_Point(ev.clientX, ev.clientY);
	const eff_Num = (_qm_Overlap_Cycle_Step > 0 && ov_Steps.indexOf(_qm_Overlap_Cycle_Step) >= 0) ? _qm_Overlap_Cycle_Step : Number(step_Num);
	const st = sol.steps.find(x => x.step_Num === eff_Num);
	if(!st) { return; }
	const prev_Step = sol.steps.find(x => x.step_Num === eff_Num - 1);
	const start_Node = (sol.quest.nodes || []).find(n => n.type === "entrance" || n.type === "start");
	const from_Lbl = prev_Step && prev_Step.node ? _sanitize_Quest_Display_Label(prev_Step.node.label) : (start_Node ? _sanitize_Quest_Display_Label(start_Node.label) : "Quest Entrance");
	const to_Lbl = st.node ? _sanitize_Quest_Display_Label(st.node.label) : ("Step #" + st.step_Num);
	const mod_Bits = [];
	if(st.used_DDoor) { mod_Bits.push("🌀 Dimension Door"); }
	if(Number(st.jump_Count || 0) > 0) { mod_Bits.push("⬆ " + st.jump_Count + " Jump" + (st.jump_Count > 1 ? "s" : "")); }
	if(Number(st.drop_Count || 0) > 0) { mod_Bits.push("⬇ " + st.drop_Count + " Drop" + (st.drop_Count > 1 ? "s" : "")); }
	const ov_Hint = ov_Steps.length >= 2
		? ("<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#38bdf8; font-weight:700;\">⇄ Overlapping segments here: " + ov_Steps.map(n => (n === st.step_Num ? ("<strong>#" + n + "</strong>") : ("#" + n))).join(", ") + " · Click to cycle</div>")
		: "";
	tip.innerHTML = "<div class = \"hm_Tip_Title\">Route Segment #" + st.step_Num + " · " + Math.round(st.dist_M) + "m (" + Number(st.total_Sec || 0).toFixed(1) + "s)</div>"
		+ "<div class = \"hm_Tip_Row\"><strong>From:</strong> " + escape_HTML_Attribute(from_Lbl) + "<br><strong>To:</strong> " + escape_HTML_Attribute(to_Lbl) + "</div>"
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px;\">⏱ Run " + Number(st.travel_Sec || 0).toFixed(1) + "s"
		+ (Number(st.interact_Sec || 0) > 0 ? (" · Interact " + Number(st.interact_Sec).toFixed(1) + "s") : "")
		+ (Number(st.combat_Sec || 0) > 0 ? (" · Combat ~" + Number(st.combat_Sec).toFixed(0) + "s") : "")
		+ (mod_Bits.length > 0 ? (" · " + escape_HTML_Attribute(mod_Bits.join(" · "))) : "") + "</div>"
		+ (st.reason ? ("<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#cbd5e1;\">" + escape_HTML_Attribute(st.reason) + "</div>") : "")
		+ (st.node && st.node.maze_Solver === "crucible_cunning" && sol.maze_Solution
			? ("<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#38bdf8;\"><strong>🧩 Maze Solver:</strong> " + escape_HTML_Attribute(sol.maze_Solution.summary_Text)
				+ (sol.maze_Solution.recommend_Hireling ? ("<br><span style = \"color:#fbbf24;\">🤝 " + escape_HTML_Attribute(sol.maze_Solution.hireling_Tip) + "</span>") : "")
				+ (Array.isArray(sol.maze_Solution.decision_Branches) && !sol.maze_Solution.permutation ? ("<br>" + sol.maze_Solution.decision_Branches.slice(0, 3).map(b => "• " + escape_HTML_Attribute(b)).join("<br>")) : ("<br>" + escape_HTML_Attribute(sol.maze_Solution.steps.slice(0, 6).join(" → ")) + (sol.maze_Solution.steps.length > 6 ? " → …" : "")))
				+ "</div>")
			: "")
		+ (st.stealth_Info && (st.stealth_Info.recommended || st.stealth_Info.active)
			? ("<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:" + (st.stealth_Info.recommended ? (st.stealth_Info.active ? "#c084fc" : "#c4b5fd") : "#94a3b8") + ";\"><strong>" + (st.stealth_Info.active && st.stealth_Info.recommended ? "🥷 Active Stealth:" : (st.stealth_Info.recommended ? "🥷 Stealth Viable (OFF):" : "🥷 Stealth Check:")) + "</strong> " + escape_HTML_Attribute(st.stealth_Info.note) + " (Sneak " + st.stealth_Info.stealth_Sec + "s · Combat " + st.stealth_Info.combat_Sec + "s · Zerg " + st.stealth_Info.zerg_Sec + "s)" + (st.stealth_Info.has_Swim && st.stealth_Info.recommended ? " · Swim at full Swim speed if stealthed before entering water (cannot re-enter Sneak underwater)" : "") + "</div>")
			: "")
		+ ov_Hint
		+ (st.used_DDoor ? "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#c084fc;\">Click or right-click the violet DDoor arc to skip or adjust Dimension Door</div>" : "");
	tip.style.display = "block";
	if(typeof move_Hub_Map_Tooltip === "function") { move_Hub_Map_Tooltip(ev); }
}

function set_Quest_Map_Node_Wiring_Focus(node_Id, step_Num = 0, single_Leg_Only = false)
{
	const svg = document.getElementById("hm_Overlay_SVG");
	const sol = quest_Interior_Last_Solution;
	if(!svg || !sol || !sol.quest) { return; }
	clear_Quest_Map_Route_Focus();

	const all_Nodes = (sol.quest.nodes || []).concat(Array.isArray(sol.forced_Waypoints) ? sol.forced_Waypoints : []);
	const target_Id = String(node_Id || "");
	const target_Node = target_Id ? all_Nodes.find(x => x && x.id === target_Id) : null;
	const dec = target_Id ? sol.node_Decisions.get(target_Id) : null;
	const eff_Step = Number(step_Num || (dec && dec.step_Num) || 0);
	const is_Start_Node = Boolean(target_Node && (target_Node.type === "entrance" || target_Node.type === "start"));

	// 1. Spotlight active route leg(s):
	//    - Hovering a route segment directly (single_Leg_Only = true): isolate ONLY that segment + its endpoints
	//    - Hovering an objective/step node (single_Leg_Only = false): highlight BOTH incoming (eff_Step) AND outgoing (eff_Step + 1) segments!
	//    - Hovering Entrance/Start node: highlight outgoing segment #1!
	const active_Steps = new Set();
	if(single_Leg_Only && eff_Step > 0)
	{
		active_Steps.add(eff_Step);
	}
	else
	{
		if(eff_Step > 0)
		{
			active_Steps.add(eff_Step);
			if(Array.isArray(sol.steps) && sol.steps.some(s => s.step_Num === eff_Step + 1))
			{
				active_Steps.add(eff_Step + 1);
			}
		}
		else if(is_Start_Node && Array.isArray(sol.steps) && sol.steps.length > 0)
		{
			active_Steps.add(1);
		}
	}

	const linked_Ids = new Set();
	if(target_Id) { linked_Ids.add(target_Id); }

	if(active_Steps.size > 0)
	{
		svg.classList.add("has_QM_Route_Focus");
		active_Steps.forEach(sn =>
		{
			const leg_El = svg.querySelector(".qm_Route_Leg_Group[data-step-num=\"" + sn + "\"]");
			if(leg_El) { leg_El.classList.add("is_QM_Leg_Active"); }
			const dd_El = svg.querySelector(".qm_DDoor_Arc_Group[data-step-num=\"" + sn + "\"]");
			if(dd_El) { dd_El.classList.add("is_QM_DDoor_Active"); }
			const st_Obj = Array.isArray(sol.steps) ? sol.steps.find(x => x.step_Num === sn) : null;
			if(st_Obj && st_Obj.node) { linked_Ids.add(st_Obj.node.id); }
			const prev_Obj = Array.isArray(sol.steps) ? sol.steps.find(x => x.step_Num === sn - 1) : null;
			if(prev_Obj && prev_Obj.node) { linked_Ids.add(prev_Obj.node.id); }
			else if(sn === 1)
			{
				const ent = all_Nodes.find(x => x && (x.type === "entrance" || x.type === "start"));
				if(ent) { linked_Ids.add(ent.id); }
			}
		});
		svg.querySelectorAll(".qm_TP_Link_Group[data-tp-steps]").forEach(tp =>
		{
			const list = String(tp.getAttribute("data-tp-steps") || "").split(",");
			for(const sn of active_Steps)
			{
				if(list.indexOf(String(sn)) >= 0) { tp.classList.add("is_QM_TP_Active"); break; }
			}
		});
	}

	// 2. Spotlight directly connected dependency wiring arcs (lever <-> door, key <-> door, crest <-> socket <-> door, boss <-> chest)
	if(target_Id && !single_Leg_Only)
	{
		if(target_Node)
		{
			(Array.isArray(target_Node.requires) ? target_Node.requires : []).forEach(r => linked_Ids.add(r));
			(Array.isArray(target_Node.requires_Any) ? target_Node.requires_Any : []).forEach(r => linked_Ids.add(r));
			(Array.isArray(target_Node.unlocks) ? target_Node.unlocks : []).forEach(u => linked_Ids.add(u));
		}
		for(let i = 0; i < all_Nodes.length; i++)
		{
			const o = all_Nodes[i];
			if(!o || o.id === target_Id) { continue; }
			const refs_Target = (Array.isArray(o.requires) && o.requires.indexOf(target_Id) >= 0)
				|| (Array.isArray(o.requires_Any) && o.requires_Any.indexOf(target_Id) >= 0)
				|| (Array.isArray(o.unlocks) && o.unlocks.indexOf(target_Id) >= 0);
			if(refs_Target) { linked_Ids.add(o.id); }
		}
		let hit_Wire = false;
		svg.querySelectorAll(".qm_Wire_Arc").forEach(arc =>
		{
			const s_Id = arc.getAttribute("data-src");
			const d_Id = arc.getAttribute("data-dst");
			if(s_Id === target_Id || d_Id === target_Id)
			{
				arc.classList.add("is_QM_Wire_Active");
				linked_Ids.add(s_Id);
				linked_Ids.add(d_Id);
				hit_Wire = true;
			}
		});
		if(hit_Wire) { svg.classList.add("has_QM_Wire_Focus"); }
	}
	if(linked_Ids.size > 0 && (active_Steps.size > 0 || svg.classList.contains("has_QM_Wire_Focus")))
	{
		svg.querySelectorAll(".qm_Node_Pos[data-node-id]").forEach(np =>
		{
			if(linked_Ids.has(np.getAttribute("data-node-id"))) { np.classList.add("is_QM_Node_Spotlight"); }
		});
	}
}

function set_Quest_Map_Route_Focus(step_Num, node_Id = "", single_Leg_Only = false)
{
	set_Quest_Map_Node_Wiring_Focus(node_Id, step_Num, single_Leg_Only);
}

function _build_Quest_Step_Order_Select_Options(sol, selected_Id = "", mode = "after")
{
	const opts = [];
	opts.push("<option value = \"\"" + (!selected_Id ? " selected" : "") + ">" + (mode === "after" ? "Any time (no prerequisite)" : "Any time (before finish)") + "</option>");
	const steps = (sol && Array.isArray(sol.steps)) ? sol.steps : [];
	const seen = new Set();
	for(let i = 0; i < steps.length; i++)
	{
		const st = steps[i];
		if(!st.node || st.node._is_Forced_WP || seen.has(st.node.id)) { continue; }
		seen.add(st.node.id);
		const lbl = "#" + st.step_Num + " " + _sanitize_Quest_Display_Label(st.node.label);
		opts.push("<option value = \"" + escape_HTML_Attribute(st.node.id) + "\"" + (selected_Id === st.node.id ? " selected" : "") + ">" + escape_HTML_Attribute(lbl) + "</option>");
	}
	const extra_Nodes = (sol && sol.quest && Array.isArray(sol.quest.nodes)) ? sol.quest.nodes : [];
	for(let i = 0; i < extra_Nodes.length; i++)
	{
		const n = extra_Nodes[i];
		if(!n || seen.has(n.id) || n.type === "door" || n.type === "landmark" || n.type === "trap") { continue; }
		if(is_Mandatory_Spine_Node(n) || n.type === "optional" || n.type === "lever" || n.type === "key" || n.type === "crest")
		{
			seen.add(n.id);
			opts.push("<option value = \"" + escape_HTML_Attribute(n.id) + "\"" + (selected_Id === n.id ? " selected" : "") + ">" + escape_HTML_Attribute(_sanitize_Quest_Display_Label(n.label)) + "</option>");
		}
	}
	return opts.join("");
}

function build_Quest_DDoor_Inline_Controls_HTML(quest_Key)
{
	const opts = get_Quest_Interior_Options_From_UI();
	const dd_Val = opts.ddoor_Source || "spell";
	const cs_Val = opts.caster_Speed || "standard";
	const qk_On = Boolean(opts.has_Quicken);
	const scr_Wt = get_DDoor_Scroll_Weight_Cost();
	const sol = quest_Interior_Last_Solution;
	const q_Obj = (sol && sol.quest) || (typeof DDO_QUEST_INTERIOR_DATA !== "undefined" ? DDO_QUEST_INTERIOR_DATA[quest_Key] : null);
	const q_Item = (q_Obj && q_Obj.quest_DDoor_Item) ? q_Obj.quest_DDoor_Item : null;
	const ref_WT = (sol && Number(sol.ref_Route_WT || 0) > 0) ? Number(sol.ref_Route_WT) : 1.5;
	const break_Even_Sec = scr_Wt > 0 ? ((scr_Wt / Math.max(0.25, ref_WT)) * 60.0) : 0;
	const skipped_Map = get_Quest_Skipped_DDoors_Map(quest_Key);
	const skipped_Cnt = Object.keys(skipped_Map).length;
	const safe_QK = escape_HTML_Attribute(quest_Key || "").replace(/'/g, "\\'");
	const dd_Opts = [
		["none", "Off"],
		["scroll", "Scrolls (60s CD · Wt Cost)"],
		["spell", "Spell (Wiz/Sorc/Brd/Wlk)"],
		["sla", "Archmage SLA (15s CD)"],
		["dragonmark", "Dragonmark of Passage (2/rest)"],
		["shadowdancer", "Shadowdancer (60s CD)"],
		["horizon_walker", "Horizon Walker (1/rest · 10m)"],
		["hireling", "Mikayl Hireling (3/rest · Pers.)"]
	].map(([v, l]) => "<option value = \"" + v + "\"" + (dd_Val === v ? " selected" : "") + ">" + l + "</option>").join("");
	const cs_Opts = [
		["standard", "Standard"],
		["sorcerer", "Sorcerer (Fast)"]
	].map(([v, l]) => "<option value = \"" + v + "\"" + (cs_Val === v ? " selected" : "") + ">" + l + "</option>").join("");
	const quest_Item_Banner = q_Item
		? ("<div class = \"qm_DDoor_Quest_Item_Banner\" title = \"" + escape_HTML_Attribute(q_Item.note || "") + "\">🪞 <strong>" + escape_HTML_Attribute(q_Item.name) + "</strong>: " + Number(q_Item.charges || 0) + " free charges (used first)</div>")
		: "";
	const scroll_Row = "<div class = \"qm_DDoor_Ctrl_Row\" title = \"Weight penalty for burning 1 Dimension Door scroll. Only routed when saved_Min × Route_W/T exceeds this value.\">"
		+ "<span>Scroll Wt:</span>"
		+ "<input type = \"number\" class = \"qm_Inline_Num\" min = \"0\" max = \"50\" step = \"0.1\" value = \"" + scr_Wt.toFixed(2) + "\" onchange = \"set_Quest_DDoor_Option_Inline('scroll_weight', this.value)\" style = \"width:60px;\">"
		+ "</div>"
		+ "<div class = \"qm_DDoor_Hint\">" + (dd_Val === "scroll"
			? ("Break-even: saves ≥ <strong>" + break_Even_Sec.toFixed(1) + "s</strong> at " + ref_WT.toFixed(2) + " W/m")
			: "Applies when Source = Scrolls") + "</div>";

	return "<div class = \"qm_DDoor_Inline_Box\">"
		+ quest_Item_Banner
		+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>Source:</span><select class = \"qm_Inline_Select\" onchange = \"set_Quest_DDoor_Option_Inline('source', this.value)\">" + dd_Opts + "</select></div>"
		+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>Cast:</span><select class = \"qm_Inline_Select\" onchange = \"set_Quest_DDoor_Option_Inline('caster_speed', this.value)\">" + cs_Opts + "</select></div>"
		+ scroll_Row
		+ "<label class = \"hm_Ctx_Check\"><input type = \"checkbox\" " + (qk_On ? "checked " : "") + "onchange = \"set_Quest_DDoor_Option_Inline('quicken', this.checked)\"> ⚡ Quicken Spell</label>"
		+ (skipped_Cnt > 0 ? ("<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"clear_Quest_Skipped_DDoors('" + safe_QK + "'); if(typeof close_Hub_Map_Context_Menu==='function'){close_Hub_Map_Context_Menu();}\">↺ Restore " + skipped_Cnt + " Skipped DDoor" + (skipped_Cnt === 1 ? "" : "s") + "</button>") : "")
		+ "</div>";
}

function resolve_Quest_Node_Route_Steps(sol, node)
{
	const steps = (sol && Array.isArray(sol.steps)) ? sol.steps : [];
	const total_S = steps.length;
	if(!node || total_S === 0)
	{
		return { kind: "none", total_Steps: total_S, step_Nums: [], default_Min: 0, default_Max: 0, depart_Step: 0 };
	}
	const direct_Steps = [];
	for(let i = 0; i < total_S; i++)
	{
		const st = steps[i];
		const sn = Number(st && st.step_Num || 0);
		if(st && st.node && st.node.id === node.id && sn >= 1)
		{
			if(direct_Steps.indexOf(sn) < 0) { direct_Steps.push(sn); }
		}
	}
	if(direct_Steps.length > 0)
	{
		direct_Steps.sort((a, b) => a - b);
		const first = direct_Steps[0];
		const last = direct_Steps[direct_Steps.length - 1];
		return {
			kind: "step",
			total_Steps: total_S,
			step_Nums: direct_Steps,
			default_Min: first,
			default_Max: last,
			depart_Step: first < total_S ? (first + 1) : 0
		};
	}
	if(node.type === "entrance" || node.type === "start")
	{
		return { kind: "start", total_Steps: total_S, step_Nums: [1], default_Min: 1, default_Max: 0, depart_Step: 1 };
	}
	const dec = (sol.node_Decisions && typeof sol.node_Decisions.get === "function") ? sol.node_Decisions.get(node.id) : null;
	const n_Cell = Number(node.cell);
	if(dec && dec.routed && Number.isFinite(n_Cell))
	{
		const pass_Steps = [];
		for(let i = 0; i < total_S; i++)
		{
			const st = steps[i];
			const sn = Number(st && st.step_Num || 0);
			if(sn < 1) { continue; }
			const cells = Array.isArray(st.path_Cells) ? st.path_Cells : (Array.isArray(st.leg_Cells) ? st.leg_Cells : []);
			let hit = false;
			for(let ci = 0; ci < cells.length; ci++)
			{
				if(Number(cells[ci]) === n_Cell) { hit = true; break; }
			}
			if(hit && pass_Steps.indexOf(sn) < 0) { pass_Steps.push(sn); }
		}
		if(pass_Steps.length > 0)
		{
			pass_Steps.sort((a, b) => a - b);
			return {
				kind: "enroute",
				total_Steps: total_S,
				step_Nums: pass_Steps,
				default_Min: pass_Steps[0],
				default_Max: pass_Steps[pass_Steps.length - 1],
				depart_Step: 0
			};
		}
	}
	return { kind: "none", total_Steps: total_S, step_Nums: [], default_Min: 0, default_Max: 0, depart_Step: 0 };
}

function build_Quest_Node_Segment_Range_Ctx_HTML(sol, node)
{
	const info = resolve_Quest_Node_Route_Steps(sol, node);
	if(!info || info.kind === "none") { return ""; }
	const qk = (sol && sol.quest) ? sol.quest.quest_Name : active_Quest_Interior_Key;
	sync_Quest_Route_Vis_State(qk, info.total_Steps);
	const mode = quest_Route_Vis_State.mode;
	const cur_Lo = mode === "all" ? 1 : (quest_Route_Vis_State.min_Step || 1);
	const cur_Hi = mode === "all" ? info.total_Steps : (quest_Route_Vis_State.max_Step || info.total_Steps);
	let html = "";
	if(info.kind === "start")
	{
		html += "<div class = \"hm_Ctx_Section\">👁 Segment Display Range (Start)</div>"
			+ "<button type = \"button\" class = \"hm_Ctx_Item" + (mode !== "all" && cur_Lo === 1 ? " is_Accent" : "") + "\" onclick = \"set_Quest_Route_Vis_Min(1); close_Hub_Map_Context_Menu();\">⇤ Set as Min Segment (" + _format_Quest_Vis_Range_Preview(1, cur_Hi) + " · From Start)</button>";
	}
	else if(info.kind === "step" && info.step_Nums.length === 1)
	{
		const k = info.step_Nums[0];
		const min_Hi = Math.max(k, cur_Hi);
		const max_Lo = Math.min(k, cur_Lo);
		const min_Lbl = k === info.total_Steps
			? ("(#" + k + " only)")
			: ("(" + _format_Quest_Vis_Range_Preview(k, min_Hi) + " · Include Arrival)");
		html += "<div class = \"hm_Ctx_Section\">👁 Segment Display Range (Step #" + k + ")</div>"
			+ "<button type = \"button\" class = \"hm_Ctx_Item" + (mode !== "all" && cur_Lo === k ? " is_Accent" : "") + "\" onclick = \"set_Quest_Route_Vis_Min(" + k + "); close_Hub_Map_Context_Menu();\">⇤ Set as Min Segment " + min_Lbl + "</button>";
		if(info.depart_Step > 0)
		{
			const dep = info.depart_Step;
			const dep_Hi = Math.max(dep, cur_Hi);
			html += "<button type = \"button\" class = \"hm_Ctx_Item" + (mode !== "all" && cur_Lo === dep ? " is_Accent" : "") + "\" onclick = \"set_Quest_Route_Vis_Min(" + dep + "); close_Hub_Map_Context_Menu();\">↦ Set as Min Segment (" + _format_Quest_Vis_Range_Preview(dep, dep_Hi) + " · Leaving Here)</button>";
		}
		html += "<button type = \"button\" class = \"hm_Ctx_Item" + (mode !== "all" && cur_Hi === k ? " is_Accent" : "") + "\" onclick = \"set_Quest_Route_Vis_Max(" + k + "); close_Hub_Map_Context_Menu();\">⇥ Set as Max Segment (" + _format_Quest_Vis_Range_Preview(max_Lo, k) + " · Stop Here)</button>"
			+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"set_Quest_Route_Vis_Mode('only', " + k + "); close_Hub_Map_Context_Menu();\">🎯 Show Only Segment #" + k + "</button>";
	}
	else if(info.kind === "enroute" && info.step_Nums.length === 1)
	{
		const k = info.step_Nums[0];
		const min_Hi = Math.max(k, cur_Hi);
		const max_Lo = Math.min(k, cur_Lo);
		html += "<div class = \"hm_Ctx_Section\">👁 Segment Display Range (On Segment #" + k + ")</div>"
			+ "<button type = \"button\" class = \"hm_Ctx_Item" + (mode !== "all" && cur_Lo === k ? " is_Accent" : "") + "\" onclick = \"set_Quest_Route_Vis_Min(" + k + "); close_Hub_Map_Context_Menu();\">⇤ Set as Min Segment (" + _format_Quest_Vis_Range_Preview(k, min_Hi) + ")</button>"
			+ "<button type = \"button\" class = \"hm_Ctx_Item" + (mode !== "all" && cur_Hi === k ? " is_Accent" : "") + "\" onclick = \"set_Quest_Route_Vis_Max(" + k + "); close_Hub_Map_Context_Menu();\">⇥ Set as Max Segment (" + _format_Quest_Vis_Range_Preview(max_Lo, k) + ")</button>"
			+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"set_Quest_Route_Vis_Mode('only', " + k + "); close_Hub_Map_Context_Menu();\">🎯 Show Only Segment #" + k + "</button>";
	}
	else
	{
		const disp_Nums = info.step_Nums.length > 4
			? [info.step_Nums[0], info.step_Nums[1], info.step_Nums[2], info.step_Nums[info.step_Nums.length - 1]]
			: info.step_Nums.slice();
		html += "<div class = \"hm_Ctx_Section\">👁 Segment Display Range (Steps " + info.step_Nums.map(n => "#" + n).join(", ") + ")</div>";
		for(let vi = 0; vi < disp_Nums.length; vi++)
		{
			const vn = disp_Nums[vi];
			html += "<div class = \"qm_Seg_Range_Visit_Row\" onclick = \"event.stopPropagation();\">"
				+ "<span class = \"qm_Seg_Visit_Lbl\">#" + vn + "</span>"
				+ "<button type = \"button\" class = \"qm_Mini_Btn" + (mode !== "all" && cur_Lo === vn ? " is_Active" : "") + "\" onclick = \"set_Quest_Route_Vis_Min(" + vn + "); close_Hub_Map_Context_Menu();\" title = \"Set Step #" + vn + " as Min Segment\">⇤ Min</button>"
				+ "<button type = \"button\" class = \"qm_Mini_Btn" + (mode !== "all" && cur_Hi === vn ? " is_Active" : "") + "\" onclick = \"set_Quest_Route_Vis_Max(" + vn + "); close_Hub_Map_Context_Menu();\" title = \"Set Step #" + vn + " as Max Segment\">⇥ Max</button>"
				+ "<button type = \"button\" class = \"qm_Mini_Btn" + (mode === "only" && cur_Lo === vn ? " is_Active" : "") + "\" onclick = \"set_Quest_Route_Vis_Mode('only', " + vn + "); close_Hub_Map_Context_Menu();\" title = \"Show only Step #" + vn + "\">🎯 Only</button>"
				+ "</div>";
		}
	}
	if(has_Active_Quest_Route_Vis_Filter())
	{
		html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"reset_Quest_Route_Visibility(); close_Hub_Map_Context_Menu();\">↺ Show All Route Segments</button>";
	}
	return html;
}

function open_Quest_DDoor_Context_Menu(ev, step_Num)
{
	if(ev) { ev.preventDefault(); ev.stopPropagation(); }
	const sol = quest_Interior_Last_Solution;
	if(!sol || !sol.quest || typeof position_And_Show_Hub_Map_Context_Menu !== "function") { return; }
	const st = (sol.steps || []).find(s => s.step_Num === Number(step_Num));
	if(!st || !st.node) { return; }
	const qk = sol.quest.quest_Name;
	const total_S = Array.isArray(sol.steps) ? sol.steps.length : 0;
	sync_Quest_Route_Vis_State(qk, total_S);
	const mode = quest_Route_Vis_State.mode;
	const cur_Lo = mode === "all" ? 1 : (quest_Route_Vis_State.min_Step || 1);
	const cur_Hi = mode === "all" ? total_S : (quest_Route_Vis_State.max_Step || total_S);
	const sn = st.step_Num;
	const safe_QK = escape_HTML_Attribute(qk).replace(/'/g, "\\'");
	const safe_NID = escape_HTML_Attribute(st.node.id).replace(/'/g, "\\'");
	const html = "<div class = \"hm_Ctx_Header\">🌀 Dimension Door · Step #" + sn + " <span class = \"hm_Ctx_Sub\">(saves ~" + Math.round(st.ddoor_Saved_Sec || 0) + "s)</span></div>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"toggle_Quest_DDoor_Skip('" + safe_QK + "', '" + safe_NID + "', true); close_Hub_Map_Context_Menu();\">⊘ Skip This Dimension Door (Route Walking Instead)</button>"
		+ "<div class = \"hm_Ctx_Sep\"></div>"
		+ "<div class = \"hm_Ctx_Section\">👁 Segment Display Range</div>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item" + (mode !== "all" && cur_Lo === sn ? " is_Accent" : "") + "\" onclick = \"set_Quest_Route_Vis_Min(" + sn + "); close_Hub_Map_Context_Menu();\">⇤ Set as Min Segment (" + _format_Quest_Vis_Range_Preview(sn, Math.max(sn, cur_Hi)) + ")</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item" + (mode !== "all" && cur_Hi === sn ? " is_Accent" : "") + "\" onclick = \"set_Quest_Route_Vis_Max(" + sn + "); close_Hub_Map_Context_Menu();\">⇥ Set as Max Segment (" + _format_Quest_Vis_Range_Preview(Math.min(sn, cur_Lo), sn) + ")</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"set_Quest_Route_Vis_Mode('only', " + sn + "); close_Hub_Map_Context_Menu();\">🎯 Show Only Segment #" + sn + "</button>"
		+ (has_Active_Quest_Route_Vis_Filter() ? "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"reset_Quest_Route_Visibility(); close_Hub_Map_Context_Menu();\">↺ Show All Route Segments</button>" : "")
		+ "<div class = \"hm_Ctx_Sep\"></div>"
		+ "<div class = \"hm_Ctx_Section\">Dimension Door Settings</div>"
		+ build_Quest_DDoor_Inline_Controls_HTML(qk);
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

let _qm_Pending_Forced_Point = null;

function commit_Pending_Quest_Forced_Waypoint()
{
	if(!_qm_Pending_Forced_Point) { return; }
	const pt = _qm_Pending_Forced_Point;
	const lbl_El = document.getElementById("qm_Ctx_FWP_Label");
	const aft_El = document.getElementById("qm_Ctx_FWP_After");
	const bef_El = document.getElementById("qm_Ctx_FWP_Before");
	add_Quest_Forced_Waypoint(pt.quest_Key, {
		label: (lbl_El && lbl_El.value.trim()) ? lbl_El.value.trim() : pt.default_Label,
		cell: pt.cell,
		u: pt.u,
		v: pt.v,
		z: pt.z,
		after_Node_Id: aft_El ? String(aft_El.value || "") : "",
		before_Node_Id: bef_El ? String(bef_El.value || "") : "",
		source_Node_Id: pt.source_Node_Id || ""
	});
	_qm_Pending_Forced_Point = null;
	if(typeof close_Hub_Map_Context_Menu === "function") { close_Hub_Map_Context_Menu(); }
	if(typeof show_Toast_Message === "function") { show_Toast_Message("Added forced waypoint to route!", 2000); }
}

function open_Quest_Map_Node_Context_Menu(ev, node_Id)
{
	if(ev) { ev.preventDefault(); ev.stopPropagation(); }
	const sol = quest_Interior_Last_Solution;
	if(!sol || !sol.quest || typeof position_And_Show_Hub_Map_Context_Menu !== "function") { return; }
	const all_Nodes = (sol.quest.nodes || []).concat(Array.isArray(sol.forced_Waypoints) ? sol.forced_Waypoints : []);
	const node = all_Nodes.find(n => n && n.id === node_Id);
	if(!node) { return; }
	const qk = sol.quest.quest_Name;
	const safe_QK = escape_HTML_Attribute(qk).replace(/'/g, "\\'");
	const safe_Id = escape_HTML_Attribute(node.id).replace(/'/g, "\\'");
	const clean_Lbl = _sanitize_Quest_Display_Label(node.label);

	let html = "<div class = \"hm_Ctx_Header\">" + escape_HTML_Attribute(clean_Lbl) + "</div>";

	const seg_Range_HTML = build_Quest_Node_Segment_Range_Ctx_HTML(sol, node);

	// If this IS a user-defined Forced Waypoint, allow editing constraints or removing it!
	if(node._is_Forced_WP)
	{
		if(seg_Range_HTML)
		{
			html += seg_Range_HTML + "<div class = \"hm_Ctx_Sep\"></div>";
		}
		html += "<div class = \"hm_Ctx_Section\">Waypoint Ordering Constraints</div>"
			+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>After:</span><select class = \"qm_Inline_Select\" onchange = \"update_Quest_Forced_Waypoint('" + safe_QK + "', '" + safe_Id + "', { after_Node_Id: this.value })\">" + _build_Quest_Step_Order_Select_Options(sol, node.after_Node_Id || "", "after") + "</select></div>"
			+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>Before:</span><select class = \"qm_Inline_Select\" onchange = \"update_Quest_Forced_Waypoint('" + safe_QK + "', '" + safe_Id + "', { before_Node_Id: this.value })\">" + _build_Quest_Step_Order_Select_Options(sol, node.before_Node_Id || "", "before") + "</select></div>"
			+ "<button type = \"button\" class = \"hm_Ctx_Item\" style = \"color:#f87171;\" onclick = \"remove_Quest_Forced_Waypoint('" + safe_QK + "', '" + safe_Id + "'); close_Hub_Map_Context_Menu();\">🗑 Remove Forced Waypoint</button>";
		position_And_Show_Hub_Map_Context_Menu(ev, html);
		return;
	}

	// Check if this node is connected to any routed Dimension Door step (departure OR arrival OR Entrance!)
	const dd_Connected_Steps = (sol.steps || []).filter(s => s.used_DDoor && (
		(s.node && s.node.id === node.id)
		|| s.ddoor_From_Node_Id === node.id
		|| node.type === "entrance" || node.type === "start"
	));
	const skipped_DD_Map = get_Quest_Skipped_DDoors_Map(qk);
	const skipped_DD_Keys = Object.keys(skipped_DD_Map);
	if(dd_Connected_Steps.length > 0)
	{
		for(let di = 0; di < dd_Connected_Steps.length; di++)
		{
			const ds = dd_Connected_Steps[di];
			const safe_TN = escape_HTML_Attribute(ds.node.id).replace(/'/g, "\\'");
			html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"toggle_Quest_DDoor_Skip('" + safe_QK + "', '" + safe_TN + "', true); close_Hub_Map_Context_Menu();\">⊘ Skip DDoor on Step #" + ds.step_Num + " (" + escape_HTML_Attribute(_sanitize_Quest_Display_Label(ds.node.label)) + ")</button>";
		}
	}
	if(skipped_DD_Map[node.id])
	{
		html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"toggle_Quest_DDoor_Skip('" + safe_QK + "', '" + safe_Id + "', false); close_Hub_Map_Context_Menu();\">↺ Reclaim Disabled DDoor on This Step</button>";
	}
	else if(skipped_DD_Keys.length > 0 && (node.type === "entrance" || node.type === "start" || skipped_DD_Keys.some(k => skipped_DD_Map[k] && skipped_DD_Map[k].from_Node_Id === node.id)))
	{
		for(let si = 0; si < skipped_DD_Keys.length; si++)
		{
			const sk_Id = skipped_DD_Keys[si];
			const rec = skipped_DD_Map[sk_Id];
			const lbl_S = (rec && rec.to_Label) ? rec.to_Label : sk_Id;
			const safe_Sk = escape_HTML_Attribute(sk_Id).replace(/'/g, "\\'");
			html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"toggle_Quest_DDoor_Skip('" + safe_QK + "', '" + safe_Sk + "', false); close_Hub_Map_Context_Menu();\">↺ Reclaim Disabled DDoor → " + escape_HTML_Attribute(lbl_S) + "</button>";
		}
	}

	// Chest Open / Skip Override Controls (Auto | Force Open with trigger/event prereqs before exit | Force Skip)
	if(node.type === "chest")
	{
		const ch_Mode = get_Quest_Chest_Override_Mode(qk, node.id);
		const req_Labels = (Array.isArray(node.requires) ? node.requires : []).map(r =>
		{
			const rn = all_Nodes.find(x => x && x.id === r);
			return rn ? _sanitize_Quest_Display_Label(rn.label) : r;
		});
		html += "<div class = \"hm_Ctx_Section\">🎁 Chest Routing Override</div>"
			+ "<div class = \"qm_Chest_Ov_Row\" onclick = \"event.stopPropagation();\">"
			+ "<button type = \"button\" class = \"qm_Mini_Btn" + (ch_Mode === "auto" ? " is_Active" : "") + "\" onclick = \"set_Quest_Chest_Override_Mode('" + safe_QK + "', '" + safe_Id + "', 'auto'); close_Hub_Map_Context_Menu();\">Auto</button>"
			+ "<button type = \"button\" class = \"qm_Mini_Btn is_Open_Btn" + (ch_Mode === "include" ? " is_Active" : "") + "\" onclick = \"set_Quest_Chest_Override_Mode('" + safe_QK + "', '" + safe_Id + "', 'include'); close_Hub_Map_Context_Menu();\">✓ Force Open</button>"
			+ "<button type = \"button\" class = \"qm_Mini_Btn is_Skip_Btn" + (ch_Mode === "skip" ? " is_Active" : "") + "\" onclick = \"set_Quest_Chest_Override_Mode('" + safe_QK + "', '" + safe_Id + "', 'skip'); close_Hub_Map_Context_Menu();\">⊘ Force Skip</button>"
			+ "</div>"
			+ (req_Labels.length > 0 ? ("<div class = \"hm_Ctx_Hint\">🔒 Unlock trigger/event: <strong>" + escape_HTML_Attribute(req_Labels.join(" + ")) + "</strong> (auto-routed before chest &amp; before exit)</div>") : "")
			+ "<div class = \"hm_Ctx_Sep\"></div>";
	}

	if(seg_Range_HTML)
	{
		html += seg_Range_HTML + "<div class = \"hm_Ctx_Sep\"></div>";
	}

	// Force route through this node with optional Prerequisite / Post-requisite!
	_qm_Pending_Forced_Point = {
		quest_Key: qk,
		default_Label: "Via " + clean_Lbl,
		cell: Number(node.cell),
		u: Number(node.u),
		v: Number(node.v),
		z: Number(node.z || 0),
		source_Node_Id: node.id
	};
	html += "<div class = \"hm_Ctx_Section\">📍 Force Route Through This Node</div>"
		+ "<div class = \"qm_FWP_Form\" onclick = \"event.stopPropagation();\">"
		+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>Label:</span><input type = \"text\" id = \"qm_Ctx_FWP_Label\" class = \"qm_Ctx_Text_Input\" value = \"" + escape_HTML_Attribute("Via " + clean_Lbl) + "\"></div>"
		+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>After (Prereq):</span><select id = \"qm_Ctx_FWP_After\" class = \"qm_Inline_Select\">" + _build_Quest_Step_Order_Select_Options(sol, "", "after") + "</select></div>"
		+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>Before (Postreq):</span><select id = \"qm_Ctx_FWP_Before\" class = \"qm_Inline_Select\">" + _build_Quest_Step_Order_Select_Options(sol, "", "before") + "</select></div>"
		+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" style = \"width:100%; margin-top:4px;\" onclick = \"commit_Pending_Quest_Forced_Waypoint()\">+ Force Include in Route</button>"
		+ "</div>";

	if(dd_Connected_Steps.length > 0 || skipped_DD_Keys.length > 0 || node.type === "entrance" || node.type === "start")
	{
		html += "<div class = \"hm_Ctx_Sep\"></div><div class = \"hm_Ctx_Section\">🌀 Dimension Door Options</div>" + build_Quest_DDoor_Inline_Controls_HTML(qk);
	}
	if(typeof hoist_Active_Quest_Table_Rows === "function")
	{
		html += "<div class = \"hm_Ctx_Sep\"></div><button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"hoist_Active_Quest_Table_Rows('" + safe_QK + "'); close_Hub_Map_Context_Menu();\">📋 Hoist Live Quest Table Row(s) Below Map</button>";
	}
	const exit_Tgt = resolve_Quest_Node_Exit_Target(sol.quest, node);
	if(exit_Tgt)
	{
		html += "<div class = \"hm_Ctx_Sep\"></div><button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"close_Hub_Map_Context_Menu(); exit_Quest_Interior_Via_Node('" + safe_Id + "');\">🚪 " + escape_HTML_Attribute(exit_Tgt.action_Text) + "</button>";
	}
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

function open_Quest_Route_Leg_Context_Menu(ev, step_Num)
{
	if(ev) { ev.preventDefault(); ev.stopPropagation(); }
	const sol = quest_Interior_Last_Solution;
	if(!sol || !sol.quest || typeof position_And_Show_Hub_Map_Context_Menu !== "function") { return; }
	const st = (sol.steps || []).find(s => s.step_Num === Number(step_Num));
	if(!st) { return; }
	const prev_St = (sol.steps || []).find(s => s.step_Num === Number(step_Num) - 1);
	const qk = sol.quest.quest_Name;
	const safe_QK = escape_HTML_Attribute(qk).replace(/'/g, "\\'");
	const safe_TN = escape_HTML_Attribute(st.node ? st.node.id : "").replace(/'/g, "\\'");
	const after_Pre = prev_St && prev_St.node ? prev_St.node.id : "";
	const before_Pre = st.node ? st.node.id : "";
	const total_S = Array.isArray(sol.steps) ? sol.steps.length : 0;
	sync_Quest_Route_Vis_State(qk, total_S);
	const mode = quest_Route_Vis_State.mode;
	const cur_Lo = mode === "all" ? 1 : (quest_Route_Vis_State.min_Step || 1);
	const cur_Hi = mode === "all" ? total_S : (quest_Route_Vis_State.max_Step || total_S);
	const sn = st.step_Num;
	const is_Seg_Dim = is_Quest_Route_Step_Dimmed(sn);
	const is_Indiv_Dim = quest_Route_Vis_State.dimmed_Steps && quest_Route_Vis_State.dimmed_Steps.has(sn);
	let html = "<div class = \"hm_Ctx_Header\">🧭 Segment #" + sn + " → " + escape_HTML_Attribute(_sanitize_Quest_Display_Label(st.node && st.node.label)) + "</div>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"set_Quest_Map_Route_Focus(" + sn + ", '" + safe_TN + "', true); close_Hub_Map_Context_Menu();\">✨ Isolate / Highlight This Segment</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"toggle_Quest_Route_Step_Dim(" + sn + "); close_Hub_Map_Context_Menu();\">" + (is_Indiv_Dim ? ("👁 Restore Segment #" + sn + " Opacity") : ("◌ Make Segment #" + sn + " Transparent (Click-Through)")) + "</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item" + (mode !== "all" && cur_Lo === sn ? " is_Accent" : "") + "\" onclick = \"set_Quest_Route_Vis_Min(" + sn + "); close_Hub_Map_Context_Menu();\">⇤ Set as Min Segment (" + _format_Quest_Vis_Range_Preview(sn, Math.max(sn, cur_Hi)) + ")</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item" + (mode !== "all" && cur_Hi === sn ? " is_Accent" : "") + "\" onclick = \"set_Quest_Route_Vis_Max(" + sn + "); close_Hub_Map_Context_Menu();\">⇥ Set as Max Segment (" + _format_Quest_Vis_Range_Preview(Math.min(sn, cur_Lo), sn) + ")</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"set_Quest_Route_Vis_Mode('only', " + sn + "); close_Hub_Map_Context_Menu();\">🎯 Show Only Segment #" + sn + "</button>"
		+ (has_Active_Quest_Route_Vis_Filter() || is_Seg_Dim ? ("<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"reset_Quest_Route_Visibility(); close_Hub_Map_Context_Menu();\">↺ Show All Route Segments</button>") : "");
	if(st.used_DDoor)
	{
		html += "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"toggle_Quest_DDoor_Skip('" + safe_QK + "', '" + safe_TN + "', true); close_Hub_Map_Context_Menu();\">⊘ Skip Dimension Door on This Step</button>";
	}
	// Snap click point so user can drop a forced waypoint right on this segment!
	const svg = document.getElementById("hm_Overlay_SVG");
	if(svg && Array.isArray(sol.quest.cells) && sol.quest.cells.length > 0)
	{
		const box = (typeof get_SVG_Rendered_Content_Box === "function") ? get_SVG_Rendered_Content_Box(svg, sol.quest.width, sol.quest.height) : svg.getBoundingClientRect();
		const sc = (typeof hub_Map_Zoom_State !== "undefined") ? Math.max(0.75, hub_Map_Zoom_State.scale) : 1;
		const vx = (typeof hub_Map_Zoom_State !== "undefined") ? hub_Map_Zoom_State.vx : 0;
		const vy = (typeof hub_Map_Zoom_State !== "undefined") ? hub_Map_Zoom_State.vy : 0;
		const u_C = vx + ((ev.clientX - box.left) / Math.max(1, box.width)) * (sol.quest.width / sc);
		const v_C = vy + ((ev.clientY - box.top) / Math.max(1, box.height)) * (sol.quest.height / sc);
		let best_C = sol.quest.cells[0], best_D = Infinity;
		for(let i = 0; i < sol.quest.cells.length; i++)
		{
			const c = sol.quest.cells[i];
			const d = Math.hypot(c.u - u_C, c.v - v_C);
			if(d < best_D) { best_D = d; best_C = c; }
		}
		_qm_Pending_Forced_Point = { quest_Key: qk, default_Label: "Via Seg #" + st.step_Num, cell: Number(best_C.id), u: u_C, v: v_C, z: Number(best_C.z || 0), source_Node_Id: "" };
		html += "<div class = \"hm_Ctx_Sep\"></div>"
			+ "<div class = \"hm_Ctx_Section\">📍 Insert Forced Waypoint Here</div>"
			+ "<div class = \"qm_FWP_Form\" onclick = \"event.stopPropagation();\">"
			+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>Label:</span><input type = \"text\" id = \"qm_Ctx_FWP_Label\" class = \"qm_Ctx_Text_Input\" value = \"Via Seg #" + st.step_Num + "\"></div>"
			+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>After:</span><select id = \"qm_Ctx_FWP_After\" class = \"qm_Inline_Select\">" + _build_Quest_Step_Order_Select_Options(sol, after_Pre, "after") + "</select></div>"
			+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>Before:</span><select id = \"qm_Ctx_FWP_Before\" class = \"qm_Inline_Select\">" + _build_Quest_Step_Order_Select_Options(sol, before_Pre, "before") + "</select></div>"
			+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" style = \"width:100%; margin-top:4px;\" onclick = \"commit_Pending_Quest_Forced_Waypoint()\">+ Add Waypoint on Segment</button>"
			+ "</div>";
	}
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

function open_Quest_Map_Point_Context_Menu(ev)
{
	if(active_Hub_Map_View_Layer !== "quest") { return; }
	if(ev && ev.target && ev.target.closest && (ev.target.closest(".qm_Node_Pos") || ev.target.closest(".qm_DDoor_Arc_Group"))) { return; }
	if(ev) { ev.preventDefault(); ev.stopPropagation(); }
	const sol = quest_Interior_Last_Solution;
	const svg = document.getElementById("hm_Overlay_SVG");
	if(!sol || !sol.quest || !svg || typeof position_And_Show_Hub_Map_Context_Menu !== "function") { return; }
	const quest = sol.quest;
	const box = (typeof get_SVG_Rendered_Content_Box === "function")
		? get_SVG_Rendered_Content_Box(svg, quest.width, quest.height)
		: svg.getBoundingClientRect();
	const scale = (typeof hub_Map_Zoom_State !== "undefined") ? Math.max(0.75, hub_Map_Zoom_State.scale) : 1;
	const vx = (typeof hub_Map_Zoom_State !== "undefined") ? hub_Map_Zoom_State.vx : 0;
	const vy = (typeof hub_Map_Zoom_State !== "undefined") ? hub_Map_Zoom_State.vy : 0;
	const u_Click = vx + ((ev.clientX - box.left) / Math.max(1, box.width)) * (quest.width / scale);
	const v_Click = vy + ((ev.clientY - box.top) / Math.max(1, box.height)) * (quest.height / scale);

	// Snap to closest NavMesh polygon or walkable EnvCell near click!
	let snap_Cell = -1, snap_U = u_Click, snap_V = v_Click, snap_Z = 0;
	const nav = get_Quest_NavMesh_Index(quest);
	if(nav && nav.polys && nav.polys.length > 0)
	{
		let best_P = null, best_D = Infinity;
		for(let i = 0; i < nav.polys.length; i++)
		{
			const p = nav.polys[i];
			const d = Math.hypot(p.cu - u_Click, p.cv - v_Click);
			if(d < best_D) { best_D = d; best_P = p; }
		}
		if(best_P)
		{
			snap_Cell = best_P.cellId;
			snap_Z = best_P.z;
			snap_U = Math.max(0, Math.min(quest.width, u_Click));
			snap_V = Math.max(0, Math.min(quest.height, v_Click));
		}
	}
	if(snap_Cell < 0 && Array.isArray(quest.cells) && quest.cells.length > 0)
	{
		let best_C = quest.cells[0], best_D = Infinity;
		for(let i = 0; i < quest.cells.length; i++)
		{
			const c = quest.cells[i];
			const d = Math.hypot(c.u - u_Click, c.v - v_Click);
			if(d < best_D) { best_D = d; best_C = c; }
		}
		snap_Cell = Number(best_C.id);
		snap_U = Number(best_C.u);
		snap_V = Number(best_C.v);
		snap_Z = Number(best_C.z || 0);
	}
	if(snap_Cell < 0) { return; }

	const qk = quest.quest_Name;
	const existing_Cnt = get_Quest_Forced_Waypoints(qk).length;
	const def_Lbl = "Forced Point #" + (existing_Cnt + 1);
	_qm_Pending_Forced_Point = {
		quest_Key: qk,
		default_Label: def_Lbl,
		cell: snap_Cell,
		u: snap_U,
		v: snap_V,
		z: snap_Z,
		source_Node_Id: ""
	};
	const safe_QK_Pt = escape_HTML_Attribute(qk).replace(/'/g, "\\'");
	const sk_Map_Pt = get_Quest_Skipped_DDoors_Map(qk);
	const sk_Keys_Pt = Object.keys(sk_Map_Pt);
	let reclaim_Pt_HTML = "";
	if(sk_Keys_Pt.length > 0)
	{
		reclaim_Pt_HTML = "<div class = \"hm_Ctx_Sep\"></div><div class = \"hm_Ctx_Section\">↺ Disabled Dimension Doors (" + sk_Keys_Pt.length + ")</div>";
		for(let si = 0; si < sk_Keys_Pt.length; si++)
		{
			const k = sk_Keys_Pt[si];
			const rec = sk_Map_Pt[k];
			const lbl = (rec && rec.to_Label) ? rec.to_Label : k;
			const safe_K = escape_HTML_Attribute(k).replace(/'/g, "\\'");
			reclaim_Pt_HTML += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"toggle_Quest_DDoor_Skip('" + safe_QK_Pt + "', '" + safe_K + "', false); close_Hub_Map_Context_Menu();\">↺ Reclaim DDoor → " + escape_HTML_Attribute(lbl) + "</button>";
		}
		if(sk_Keys_Pt.length > 1)
		{
			reclaim_Pt_HTML += "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"clear_Quest_Skipped_DDoors('" + safe_QK_Pt + "'); close_Hub_Map_Context_Menu();\">↺ Reclaim All (" + sk_Keys_Pt.length + ")</button>";
		}
	}
	const hud_On_Q = (typeof is_Map_Compass_Scale_Overlay_Visible === "function") ? is_Map_Compass_Scale_Overlay_Visible() : true;
	const html = "<div class = \"hm_Ctx_Header\">📍 Force Route Through Map Point</div>"
		+ "<div class = \"qm_FWP_Form\" onclick = \"event.stopPropagation();\">"
		+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>Label:</span><input type = \"text\" id = \"qm_Ctx_FWP_Label\" class = \"qm_Ctx_Text_Input\" value = \"" + escape_HTML_Attribute(def_Lbl) + "\"></div>"
		+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>After (Prereq):</span><select id = \"qm_Ctx_FWP_After\" class = \"qm_Inline_Select\">" + _build_Quest_Step_Order_Select_Options(sol, "", "after") + "</select></div>"
		+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>Before (Postreq):</span><select id = \"qm_Ctx_FWP_Before\" class = \"qm_Inline_Select\">" + _build_Quest_Step_Order_Select_Options(sol, "", "before") + "</select></div>"
		+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" style = \"width:100%; margin-top:4px;\" onclick = \"commit_Pending_Quest_Forced_Waypoint()\">+ Add Forced Waypoint Here</button>"
		+ "</div>"
		+ reclaim_Pt_HTML
		+ "<div class = \"hm_Ctx_Sep\"></div>"
		+ "<div class = \"hm_Ctx_Section\">🌀 Dimension Door Options</div>"
		+ build_Quest_DDoor_Inline_Controls_HTML(qk)
		+ "<div class = \"hm_Ctx_Sep\"></div>"
		+ (typeof hoist_Active_Quest_Table_Rows === "function" ? ("<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"hoist_Active_Quest_Table_Rows('" + safe_QK_Pt + "'); close_Hub_Map_Context_Menu();\">📋 Hoist Live Quest Table Row(s) Below Map</button>") : "")
		+ "<label class = \"hm_Ctx_Check\"><input type = \"checkbox\" " + (hud_On_Q ? "checked " : "") + "onchange = \"toggle_Map_Compass_Scale_Overlay(this.checked)\"> 🧭 Show Compass &amp; Scale Overlay</label>"
		+ (has_Active_Quest_Route_Vis_Filter() ? "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"reset_Quest_Route_Visibility(); close_Hub_Map_Context_Menu();\">↺ Show All Route Segments</button>" : "")
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"reset_Hub_Map_Zoom_Pan(); close_Hub_Map_Context_Menu();\">🔍 Reset Map Zoom &amp; Pan (100%)</button>";
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

function build_Quest_Overrides_Dock_HTML()
{
	const sol = quest_Interior_Last_Solution;
	if(!sol || !sol.quest) { return "<div class = \"hm_Dock_Hint\">Open a Quest map to add forced waypoints or skip Dimension Door steps.</div>"; }
	const qk = sol.quest.quest_Name;
	const safe_QK = escape_HTML_Attribute(qk).replace(/'/g, "\\'");
	const fwps = get_Quest_Forced_Waypoints(qk);
	const skipped_DDs = Object.keys(get_Quest_Skipped_DDoors_Map(qk));
	const routed_DDs = (sol.steps || []).filter(s => s.used_DDoor);

	let html = "<div class = \"hm_Dock_SubHdr\">📍 Forced Waypoints (" + fwps.length + ")</div>";
	html += "<div class = \"hm_Dock_Hint\">Right-click any floor spot or pin on the quest map to force the route through it with optional After/Before ordering.</div>";
	if(fwps.length > 0)
	{
		for(let i = 0; i < fwps.length; i++)
		{
			const w = fwps[i];
			const safe_Wid = escape_HTML_Attribute(w.id).replace(/'/g, "\\'");
			html += "<div class = \"qm_Dock_FWP_Card\">"
				+ "<div class = \"qm_Dock_FWP_Top\"><strong>📌 " + escape_HTML_Attribute(w.label) + "</strong>"
				+ "<button type = \"button\" class = \"qm_Mini_Btn\" onclick = \"remove_Quest_Forced_Waypoint('" + safe_QK + "', '" + safe_Wid + "')\" title = \"Remove forced waypoint\">✕</button></div>"
				+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>After:</span><select class = \"qm_Inline_Select\" onchange = \"update_Quest_Forced_Waypoint('" + safe_QK + "', '" + safe_Wid + "', { after_Node_Id: this.value })\">" + _build_Quest_Step_Order_Select_Options(sol, w.after_Node_Id || "", "after") + "</select></div>"
				+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>Before:</span><select class = \"qm_Inline_Select\" onchange = \"update_Quest_Forced_Waypoint('" + safe_QK + "', '" + safe_Wid + "', { before_Node_Id: this.value })\">" + _build_Quest_Step_Order_Select_Options(sol, w.before_Node_Id || "", "before") + "</select></div>"
				+ "</div>";
		}
		html += "<button type = \"button\" class = \"inline_Small_Button\" style = \"width:100%; margin-top:4px;\" onclick = \"clear_Quest_Forced_Waypoints('" + safe_QK + "')\">Clear All Forced Waypoints</button>";
	}

	html += "<div class = \"hm_Dock_SubHdr\" style = \"margin-top:8px;\">🌀 Dimension Door Steps</div>";
	if(routed_DDs.length > 0)
	{
		for(let i = 0; i < routed_DDs.length; i++)
		{
			const ds = routed_DDs[i];
			const safe_TN = escape_HTML_Attribute(ds.node.id).replace(/'/g, "\\'");
			html += "<div class = \"qm_Dock_DD_Row\"><span>#" + ds.step_Num + " → " + escape_HTML_Attribute(_sanitize_Quest_Display_Label(ds.node.label)) + " <small>(−" + Math.round(ds.ddoor_Saved_Sec || 0) + "s)</small></span>"
				+ "<button type = \"button\" class = \"qm_Mini_Btn\" onclick = \"toggle_Quest_DDoor_Skip('" + safe_QK + "', '" + safe_TN + "', true)\" title = \"Skip this Dimension Door step\">Skip</button></div>";
		}
	}
	else
	{
		html += "<div class = \"hm_Dock_Hint\">No Dimension Door shortcuts routed currently.</div>";
	}
	if(skipped_DDs.length > 0)
	{
		html += "<div class = \"hm_Dock_Hint\" style = \"color:#fbbf24;\">" + skipped_DDs.length + " DDoor step" + (skipped_DDs.length === 1 ? "" : "s") + " manually skipped.</div>"
			+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" style = \"width:100%; margin-top:3px;\" onclick = \"clear_Quest_Skipped_DDoors('" + safe_QK + "')\">↺ Restore Skipped DDoors</button>";
	}
	const quest_Chests = (sol.quest.nodes || []).filter(n => n && n.type === "chest");
	const ov_Chests = quest_Chests.filter(c => get_Quest_Chest_Override_Mode(qk, c.id) !== "auto");
	if(quest_Chests.length > 0)
	{
		html += "<div class = \"hm_Dock_SubHdr\" style = \"margin-top:8px;\">🎁 Chest Overrides (" + ov_Chests.length + "/" + quest_Chests.length + ")</div>";
		if(ov_Chests.length === 0)
		{
			html += "<div class = \"hm_Dock_Hint\">Left-click or right-click any Treasure Chest pin on the map to Force Open (routes unlock triggers before exit) or Force Skip.</div>";
		}
		else
		{
			for(let ci = 0; ci < ov_Chests.length; ci++)
			{
				const cn = ov_Chests[ci];
				const cm = get_Quest_Chest_Override_Mode(qk, cn.id);
				const safe_Cid = escape_HTML_Attribute(cn.id).replace(/'/g, "\\'");
				html += "<div class = \"qm_Dock_DD_Row\"><span>" + (cm === "include" ? "✓ Open: " : "⊘ Skip: ") + escape_HTML_Attribute(_sanitize_Quest_Display_Label(cn.label)) + "</span>"
					+ "<button type = \"button\" class = \"qm_Mini_Btn\" onclick = \"set_Quest_Chest_Override_Mode('" + safe_QK + "', '" + safe_Cid + "', 'auto')\" title = \"Reset chest to Auto\">Auto</button></div>";
			}
		}
	}
	return html;
}

function show_Quest_Interior_Node_Tooltip(ev, node_Id)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const sol = quest_Interior_Last_Solution;
	if(!tip || !sol) { return; }
	const all_Tip_Nodes = (sol.quest.nodes || []).concat(Array.isArray(sol.forced_Waypoints) ? sol.forced_Waypoints : []);
	const node = all_Tip_Nodes.find(n => n.id === node_Id);
	if(!node) { return; }
	const dec = sol.node_Decisions.get(node.id) || { routed: false, step_Num: 0, reason: "" };
	const w_Rec = sol.val_Info.node_Weights.get(node.id);
	const i_Sec = get_Node_Interaction_Sec(node);
	const c_Sec = Number(node.combat_Sec || 0);

	const status_Badge = dec.routed
		? (dec.step_Num > 0
			? ("<span style = \"color:#4ade80; font-weight:700;\">" + (node.type === "encounter" ? "⚔ Mandatory Gate Clear" : "✓ Routed") + " · Step #" + dec.step_Num + "</span>")
			: (node.type === "encounter"
				? "<span style = \"color:#fb923c; font-weight:700;\">⚔ Encountered En Route</span>"
				: "<span style = \"color:#38bdf8; font-weight:700;\">✓ Active En Route</span>"))
		: ((node.type === "exit_door" || node.type === "end_exit" || node.type === "recall")
			? "<span style = \"color:#4ade80; font-weight:700;\">🚪 Dungeon Exit</span>"
			: (node.type === "landmark"
				? "<span style = \"color:#94a3b8; font-weight:700;\">ℹ Landmark</span>"
				: (node.type === "encounter"
					? "<span style = \"color:#f59e0b; font-weight:700;\">⚔ Combat Pack (Off-Route)</span>"
					: "<span style = \"color:#f87171; font-weight:700;\">✕ Skipped</span>")));

	const reqs = Array.isArray(node.requires) ? node.requires : [];
	const req_Names = reqs.map(r =>
	{
		const rn = (sol.quest.nodes || []).find(x => x.id === r);
		return rn ? rn.label : r;
	});
	const reqs_Any = Array.isArray(node.requires_Any) ? node.requires_Any : [];
	const req_Any_Names = reqs_Any.map(r =>
	{
		const rn = (sol.quest.nodes || []).find(x => x.id === r);
		return rn ? rn.label : r;
	});
	const req_Count = Math.max(0, Number(node.requires_Count || 0));
	const unlocks = Array.isArray(node.unlocks) ? node.unlocks : [];
	const unl_Names = unlocks.map(u =>
	{
		const un = (sol.quest.nodes || []).find(x => x.id === u);
		return un ? un.label : u;
	});

	const is_Chamber_Q = is_Multi_Chamber_Quest(sol.quest);
	let chamber_Lbl = "";
	if(is_Chamber_Q)
	{
		if(node.room_Id) { chamber_Lbl = String(node.room_Id).replace(/_/g, " "); }
		else if(Array.isArray(sol.quest.floors))
		{
			const m_Fl = sol.quest.floors.find(fl => Number(node.z) >= Number(fl.z_Min) && Number(node.z) <= Number(fl.z_Max));
			if(m_Fl) { chamber_Lbl = get_Quest_Floor_Display_Label(sol.quest, m_Fl); }
		}
	}
	const sub_Elev = is_Chamber_Q
		? (chamber_Lbl ? (" · Chamber: " + escape_HTML_Attribute(chamber_Lbl)) : "")
		: (" · Elevation " + Number(node.z || 0).toFixed(1) + "m");
	let html = "<div class = \"hm_Tip_Title\">" + escape_HTML_Attribute(_sanitize_Quest_Display_Label(node.label)) + "</div>"
		+ "<div class = \"hm_Tip_Sub\">" + status_Badge + sub_Elev + "</div>";
	if(node.detail)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px;\">" + escape_HTML_Attribute(_sanitize_Quest_Display_Label(node.detail)) + "</div>";
	}
	if(node.type === "encounter")
	{
		const prec_Map = {
			exact:     node.ambush ? "📍 Exact Ambush Position" : "📍 Exact Patrol / Trigger Position",
			room:      "📍 Room-Anchored Placement",
			bracket:   "📍 Room-Cluster Placement",
			estimated: "≈ Estimated Room Pack"
		};
		const prec_Txt = prec_Map[String(node.precision || "")] || "";
		const tag_Bits = [];
		if(prec_Txt) { tag_Bits.push(prec_Txt); }
		if(node.boss) { tag_Bits.push("☠ Boss / Named"); }
		if(node.ambush) { tag_Bits.push("⚠ Ambush Trigger"); }
		if(node.epic_Only) { tag_Bits.push("⚡ Epic/Legendary Only"); }
		if(Number(node.turret_Count || 0) > 0) { tag_Bits.push("🏹 " + node.turret_Count + " Stationary Ranged (Low DA)"); }
		if(Number(node.asleep_Count || 0) > 0) { tag_Bits.push("💤 " + node.asleep_Count + " Sleeping"); }
		if(node.pack_Link) { tag_Bits.push("🔗 Linked Squad"); }
		if(node.long_Leash) { tag_Bits.push("🏃 Long Leash"); }
		if(node.optional_Pack) { tag_Bits.push("Optional / Skippable"); }
		if(tag_Bits.length > 0)
		{
			html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#fca5a5;\">" + escape_HTML_Attribute(tag_Bits.join(" · ")) + "</div>";
		}
		if(Array.isArray(node.roster) && node.roster.length > 0)
		{
			html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#e2e8f0;\"><strong>Roster:</strong> " + escape_HTML_Attribute(node.roster.join(", ")) + "</div>";
		}
		if(node.perc)
		{
			html += format_Enemy_Perception_HTML(node.perc, true, Number(node.mob_Count || 1));
		}
		const px_Per_M_Pk = get_Quest_Local_Px_Per_M(sol.quest, node.z);
		const agg_Pk = get_Enemy_Aggro_Radius_M(node.perc, true, Number(node.mob_Count || 1));
		show_Quest_Hover_Aggro_Ring(node.u, node.v, agg_Pk.radius_M * px_Per_M_Pk, "pack", agg_Pk.label);
	}
	const timing_Bits = [];
	if(i_Sec > 0) { timing_Bits.push("Interact: " + i_Sec.toFixed(1) + "s"); }
	if(c_Sec > 0) { timing_Bits.push("Est. Combat: ~" + c_Sec.toFixed(0) + "s"); }
	if(node.can_Open_Lock) { timing_Bits.push("Open Lock DC " + (node.lock_DC || "?") + " bypass"); }
	else if(node.door_Kind === "locked_key") { timing_Bits.push("Key ONLY (no Open Lock)"); }
	if(node.can_Search) { timing_Bits.push("Search DC " + (node.search_DC || "?")); }
	if(node.rune_Stat) { timing_Bits.push(node.rune_Stat + " DC " + (node.rune_DC || "?")); }
	if(timing_Bits.length > 0)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#cbd5e1;\">⏱ " + escape_HTML_Attribute(timing_Bits.join(" · ")) + "</div>";
	}
	if(w_Rec && w_Rec.weight > 0)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#fde047;\">⚖ " + escape_HTML_Attribute(w_Rec.breakdown) + "</div>";
	}
	if(req_Names.length > 0)
	{
		const req_Prefix = req_Count > 0 ? ("🔒 Requires any " + req_Count + " of: ") : "🔒 Requires: ";
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#fb923c;\">" + req_Prefix + escape_HTML_Attribute(req_Names.join(req_Count > 0 ? ", " : " + ")) + "</div>";
	}
	if(req_Any_Names.length > 0)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#fb923c;\">🔒 Requires any one of: " + escape_HTML_Attribute(req_Any_Names.join(" OR ")) + "</div>";
	}
	if(unl_Names.length > 0)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#38bdf8;\">🔓 Unlocks: " + escape_HTML_Attribute(unl_Names.join(", ")) + "</div>";
	}
	if(dec.reason)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px;\"><strong>Decision:</strong> " + escape_HTML_Attribute(dec.reason) + "</div>";
	}

	if(node._is_Forced_WP)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#f472b6;\">📌 Forced Waypoint · Right-click to edit After/Before constraints or remove</div>";
	}
	else if(node.type === "optional")
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#c084fc;\">✎ Click pin to edit · Right-click for Forced Waypoint / DDoor options</div>";
	}
	else
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#94a3b8;\">Right-click for Forced Waypoint / Dimension Door options</div>";
	}
	const exit_Tgt = resolve_Quest_Node_Exit_Target(sol.quest, node);
	if(exit_Tgt)
	{
		const exit_Info = get_Quest_Exit_Method_Info(sol.quest, sol);
		const exit_Col = exit_Tgt.kind === "door" ? "#4ade80" : "#fbbf24";
		const exit_Ico = exit_Tgt.kind === "door" ? "🚪 " : "✨ ";
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:4px; color:" + exit_Col + "; font-weight:700;\">" + exit_Ico + "Double-click: " + escape_HTML_Attribute(exit_Tgt.action_Text) + "</div>";
		if(node.type === "exit_door" || node.type === "end_exit" || node.type === "recall" || node.ends_Quest)
		{
			html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#38bdf8;\">" + exit_Info.icon + " Recommended Exit: " + escape_HTML_Attribute(exit_Info.detail) + "</div>";
		}
	}
	else if(node.type === "portal")
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:4px; color:#38bdf8; font-weight:700;\">⇢ Double-click: Jump to linked destination chamber / floor</div>";
	}
	tip.innerHTML = html;
	tip.style.display = "block";
	set_Quest_Map_Node_Wiring_Focus(node_Id);
	if(typeof move_Hub_Map_Tooltip === "function") { move_Hub_Map_Tooltip(ev); }
}

function show_Quest_Exact_Enemy_Tooltip(ev, enemy_Id)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const sol = quest_Interior_Last_Solution;
	if(!tip || !sol || !sol.quest || !sol.quest.enemy_Layer || !Array.isArray(sol.quest.enemy_Layer.exact)) { return; }
	const ex = sol.quest.enemy_Layer.exact.find(e => e && e.id === enemy_Id);
	if(!ex) { return; }
	const eng = (sol.engagement_Summary && sol.engagement_Summary.exact_By_Id) ? sol.engagement_Summary.exact_By_Id.get(ex.id) : null;
	const agg = get_Enemy_Aggro_Radius_M(ex.p, false, 1);
	const px_Per_M = get_Quest_Local_Px_Per_M(sol.quest, ex.z);
	show_Quest_Hover_Aggro_Ring(ex.u, ex.v, agg.radius_M * px_Per_M, "exact", agg.label);

	const prec_Txt = (ex.prec === "room" || ex.prec === "bracket")
		? "📍 Room-Anchored Boss"
		: (ex.am ? "📍 Exact Ambush Coordinate" : "📍 Exact Monster Coordinate");
	const tags = [];
	if(ex.b) { tags.push("☠ Boss / Named"); }
	if(ex.am) { tags.push("⚠ Ambush Trigger"); }
	if(ex.gk) { tags.push("🔒 Gatekeeper"); }
	if(ex.op) { tags.push("☆ Optional"); }
	if(ex.ep) { tags.push("⚡ Epic/Legendary Only"); }
	if(ex.hr) { tags.push("Heroic Only"); }
	if(ex.hp) { tags.push("Hard+"); }
	if(ex.el) { tags.push("Elite+"); }

	let html = "<div class = \"hm_Tip_Title\">" + (ex.b ? "☠ " : "") + escape_HTML_Attribute(_sanitize_Quest_Display_Label(ex.n)) + "</div>"
		+ "<div class = \"hm_Tip_Sub\" style = \"color:#fca5a5;\">" + escape_HTML_Attribute(prec_Txt) + " · Elevation " + Number(ex.z || 0).toFixed(1) + "m</div>";
	if(tags.length > 0)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#fbbf24; font-weight:700;\">" + escape_HTML_Attribute(tags.join(" · ")) + "</div>";
	}
	html += format_Enemy_Perception_HTML(ex.p, false, 1);
	if(eng)
	{
		const pct = Math.round(eng.prob * 100);
		const eng_Col = pct >= 70 ? "#f87171" : (pct >= 25 ? "#fbbf24" : "#86efac");
		const eng_Txt = eng.already_Paid
			? "⚔ Mandatory encounter on active route (included in step combat)"
			: (pct > 0
				? ("⚔ Pull Likelihood: " + pct + "% (" + eng.dist_M + "m from route" + (eng.social_Pulled ? " · social ally pull" : "") + ")")
				: (eng.hop > 2 ? ("✓ Safe — separated by walls (" + eng.dist_M + "m)") : ("✓ Safe — outside aggro range (" + eng.dist_M + "m vs " + eng.aggro_M + "m)")));
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:" + eng_Col + "; font-weight:700;\">" + escape_HTML_Attribute(eng_Txt) + "</div>";
	}
	tip.innerHTML = html;
	tip.style.display = "block";
	if(typeof move_Hub_Map_Tooltip === "function") { move_Hub_Map_Tooltip(ev); }
}

function show_Quest_Room_Enemy_Tooltip(ev, room_Id)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const sol = quest_Interior_Last_Solution;
	if(!tip || !sol || !sol.quest || !sol.quest.enemy_Layer || !Array.isArray(sol.quest.enemy_Layer.rooms)) { return; }
	const rm = sol.quest.enemy_Layer.rooms.find(r => r && r.id === room_Id);
	if(!rm) { return; }
	const rm_Cnt = Math.max(1, Number(rm.cnt || 1));
	const eng = (sol.engagement_Summary && sol.engagement_Summary.room_By_Id) ? sol.engagement_Summary.room_By_Id.get(rm.id) : null;
	const agg = get_Enemy_Aggro_Radius_M(rm.p, true, rm_Cnt);
	const u_Rad = Math.max(8, Number(rm.rad || 13));
	const px_Per_M = get_Quest_Local_Px_Per_M(sol.quest, rm.z);
	const eff_R = Math.hypot(u_Rad, agg.radius_M * 0.74);
	show_Quest_Hover_Aggro_Ring(rm.u, rm.v, u_Rad * px_Per_M, "room", "±" + u_Rad + "m room · ~" + agg.radius_M.toFixed(0) + "m aggro", eff_R * px_Per_M);

	const prec_Txt = rm.prec === "room"
		? ("📍 Room-Anchored Group (±" + u_Rad + "m uncertainty)")
		: ("📍 Room-Cluster Group (±" + u_Rad + "m uncertainty)");
	let html = "<div class = \"hm_Tip_Title\">" + (rm.b ? "☠ " : "⚔ ") + rm_Cnt + " Room " + (rm_Cnt === 1 ? "Enemy" : "Enemies") + "</div>"
		+ "<div class = \"hm_Tip_Sub\" style = \"color:#fcd34d;\">" + escape_HTML_Attribute(prec_Txt) + " · Elevation " + Number(rm.z || 0).toFixed(1) + "m</div>";
	if(Array.isArray(rm.sp) && rm.sp.length > 0)
	{
		const sp_Txt = rm.sp.map(pair => pair[1] + "× " + _sanitize_Quest_Display_Label(pair[0])).join(", ");
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#f8fafc;\"><strong>Enemies:</strong> " + escape_HTML_Attribute(sp_Txt) + "</div>";
	}
	else if(rm.lbl)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#f8fafc;\">" + escape_HTML_Attribute(_sanitize_Quest_Display_Label(rm.lbl)) + "</div>";
	}
	const tags = [];
	if(rm.b) { tags.push("☠ " + rm.b + " Boss"); }
	if(rm.am) { tags.push("⚠ " + rm.am + " Ambush"); }
	if(rm.gk) { tags.push("🔒 Gatekeeper Group"); }
	if(rm.op) { tags.push("☆ Optional / Skippable"); }
	if(tags.length > 0)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#fca5a5;\">" + escape_HTML_Attribute(tags.join(" · ")) + "</div>";
	}
	html += format_Enemy_Perception_HTML(rm.p, true, rm_Cnt);
	if(eng)
	{
		const pct = Math.round(eng.prob * 100);
		const eng_Col = pct >= 60 ? "#f87171" : (pct >= 20 ? "#fbbf24" : "#86efac");
		const eng_Txt = eng.already_Paid
			? "⚔ Mandatory encounter on active route (included in step combat)"
			: (pct > 0
				? ("⚔ Fuzzy Pull Expectation: " + pct + "% (~" + eng.expected_Cnt + " enemies · " + eng.dist_M + "m from route)")
				: ("✓ Low / zero pull risk (" + eng.dist_M + "m from route)"));
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:" + eng_Col + "; font-weight:700;\">" + escape_HTML_Attribute(eng_Txt) + "</div>";
	}
	tip.innerHTML = html;
	tip.style.display = "block";
	if(typeof move_Hub_Map_Tooltip === "function") { move_Hub_Map_Tooltip(ev); }
}

function render_Quest_Unlocalized_Enemies_HUD(quest, sol)
{
	const ov_El = document.getElementById("qm_Unlocalized_Overlay");
	if(!ov_El) { return; }
	const el = (quest && quest.enemy_Layer) ? quest.enemy_Layer : null;
	const unloc = (el && el.unlocalized) ? el.unlocalized : null;
	const u_Cnt = unloc ? Number(unloc.cnt || 0) : 0;
	if(!unloc || u_Cnt <= 0)
	{
		ov_El.style.display = "none";
		ov_El.innerHTML = "";
		return;
	}
	const eng = (sol && sol.engagement_Summary) ? sol.engagement_Summary : null;
	const da_Lvl = eng ? eng.da_Level : "None";
	const da_Disabled = eng ? Boolean(eng.da_Disabled) : Boolean(el.da && el.da.disabled);
	const da_T = eng && Array.isArray(eng.da_Thresholds) ? eng.da_Thresholds : [12, 16, 20, 24];

	ov_El.style.display = "flex";
	ov_El.classList.toggle("is_Minimized", Boolean(quest_Interior_Unlocalized_Overlay_Minimized));

	if(quest_Interior_Unlocalized_Overlay_Minimized)
	{
		const da_Bit = (!da_Disabled && da_Lvl && da_Lvl !== "None")
			? (" · <span class = \"qm_Unloc_DA_Pill is_" + da_Lvl + "\">DA: " + da_Lvl + "</span>")
			: "";
		ov_El.innerHTML = "<button type = \"button\" class = \"qm_Unloc_Restore_Btn\" onclick = \"toggle_Quest_Unlocalized_Overlay_Minimized(false)\" title = \"Inspect quest enemies without a fixed map room anchor, traversed-area engagement expectation, and Dungeon Alert thresholds\">"
			+ "❓ Unlocalized Enemies (" + u_Cnt + ")" + da_Bit + " ▾</button>";
		return;
	}

	const exact_Cnt = Array.isArray(el.exact) ? el.exact.length : 0;
	const room_Cnt = Array.isArray(el.rooms) ? el.rooms.length : 0;
	const area_Pct = eng ? Math.round(eng.traversed_Area_Frac * 100) : 0;
	const exp_Unloc = eng ? eng.unloc_Expected : 0;
	const meta_Line = area_Pct > 0
		? ("Dynamic / unanchored spawns not pinned to a single room. Route traverses ~<strong>" + area_Pct + "%</strong> of dungeon → est. ~<strong>" + exp_Unloc + "</strong> engaged (" + exact_Cnt + " exact pins · " + room_Cnt + " room groups on map).")
		: ("Dynamic / unanchored spawns not pinned to a single room (" + exact_Cnt + " exact pins · " + room_Cnt + " room groups on map).");

	const fmt_T = (v) => Number(v) >= 500 ? "Off" : String(v);
	const da_Pill_Cls = da_Disabled ? "is_None" : ("is_" + da_Lvl);
	const da_Pill_Txt = da_Disabled
		? "DA Disabled"
		: (da_Lvl === "None"
			? ("DA: Safe (~" + (eng ? eng.active_Chasers : 0) + " chasers)")
			: ("DA: " + da_Lvl + " (~" + (eng ? eng.active_Chasers : 0) + " chasers" + (eng && eng.da_Travel_Penalty_Sec > 0 ? (" · +" + eng.da_Travel_Penalty_Sec + "s Harried") : "") + ")"));
	const da_Bar_HTML = "<div class = \"qm_Unloc_DA_Bar\">"
		+ "<span class = \"qm_Unloc_DA_Pill " + da_Pill_Cls + "\">" + escape_HTML_Attribute(da_Pill_Txt) + "</span>"
		+ (da_Disabled ? "" : ("<span class = \"pl_Sub_Hint\">Thresholds G" + fmt_T(da_T[0]) + "/Y" + fmt_T(da_T[1]) + "/O" + fmt_T(da_T[2]) + "/R" + fmt_T(da_T[3]) + "</span>"))
		+ "</div>";

	const see_Lbl_U = { Training: "Training", Low: "Low", Med: "Medium", Medium: "Medium", High: "High", All: "All-Seeing", AllSeeing: "All-Seeing" };
	const hear_Lbl_U = { Training: "Training", VLow: "Very Low", VeryLow: "Very Low", Low: "Low", Med: "Medium", Medium: "Medium", High: "High", VHigh: "Very High", VeryHigh: "Very High", All: "All-Hearing", AllHearing: "All-Hearing" };
	const sp_Arr = Array.isArray(unloc.species) ? unloc.species : [];
	const rows_HTML = sp_Arr.map(sp =>
	{
		const is_B = Number(sp.b || 0) > 0;
		const p = sp.p || {};
		const bits = [];
		if(p.st) { bits.push("Sight: " + (see_Lbl_U[String(p.st)] || String(p.st)) + (p.sv ? (" (" + p.sv + ")") : "")); }
		if(p.av) { bits.push("360°"); }
		if(p.ts) { bits.push("True Seeing"); }
		if(p.ht && !p.in) { bits.push("Hear: " + (hear_Lbl_U[String(p.ht)] || String(p.ht))); }
		if(p.in) { bits.push("Ignores Noise"); }
		if(p.er > 0) { bits.push("Aggro " + p.er + "m"); }
		if(sp.am || p.man) { bits.push("Ambush"); }
		if(p.tf) { bits.push("Alerts Allies"); }
		if(p.ld === -1) { bits.push("Long Leash"); }
		else if(p.ld > 0) { bits.push("Leash " + p.ld + "m"); }
		if(p.tu) { bits.push("Stationary Ranged"); }
		if(p.sl) { bits.push("Sleeping"); }
		if(sp.ep) { bits.push("Epic/Leg+"); }
		return "<div class = \"qm_Unloc_Row" + (is_B ? " is_Boss" : "") + "\">"
			+ "<div class = \"qm_Unloc_Row_Top\">"
			+   "<span class = \"qm_Unloc_Name\">" + (is_B ? "☠ " : "") + escape_HTML_Attribute(_sanitize_Quest_Display_Label(sp.n)) + "</span>"
			+   "<span class = \"qm_Unloc_Cnt\">×" + Number(sp.k || 1) + "</span>"
			+ "</div>"
			+ (bits.length > 0 ? ("<div class = \"qm_Unloc_Tags\">" + escape_HTML_Attribute(bits.join(" · ")) + "</div>") : "")
			+ "</div>";
	}).join("");

	ov_El.innerHTML = "<div class = \"qm_Unloc_Header\">"
		+ "<span class = \"qm_Unloc_Heading\">❓ Unlocalized Enemies <span class = \"pl_Sub_Hint\">(" + u_Cnt + ")</span></span>"
		+ "<button type = \"button\" class = \"qm_Mini_Btn\" onclick = \"toggle_Quest_Unlocalized_Overlay_Minimized(true)\" title = \"Minimize Unlocalized Enemies drawer\">−</button>"
		+ "</div>"
		+ "<div class = \"qm_Unloc_Meta\">" + meta_Line + "</div>"
		+ da_Bar_HTML
		+ "<div class = \"qm_Unloc_List\">" + rows_HTML + "</div>";
}

function build_Quest_Optionals_List_HTML(quest, sol)
{
	const list = (sol && Array.isArray(sol.resolved_Optionals)) ? sol.resolved_Optionals : [];
	if(list.length === 0) { return ""; }
	const qk = escape_HTML_Attribute(quest.quest_Name).replace(/'/g, "\\'");
	const rows_Html = list.map(rec =>
	{
		const o = rec.opt;
		const r = rec.rec || { mode: "auto", done: false, failed: false, runs: 0, cutoff: 0 };
		const st = rec.override;
		const is_Failed = Boolean(rec.failed);
		const cls = is_Failed ? "is_Failed" : (rec.done ? "is_Done" : (rec.ransack_Disabled ? "is_Ransacked" : (rec.active ? "is_Included" : "is_Skipped")));
		const mode_Txt = is_Failed ? "✕ Failed"
			: (rec.done ? "✔ Done"
			: (st === "include" ? "✓ Route"
			: (st === "skip" ? "✕ Skip"
			: (rec.ransack_Disabled ? ("⛔ ≤" + r.cutoff + "%")
			: (rec.active ? "Auto: On" : "Auto: Off")))));
		const kind_Icon = (o.node_Id || (Array.isArray(o.node_Ids) && o.node_Ids.length > 0)) ? "📍" : (o.multi_Kill ? "⚔" : "☆");
		const safe_Id = escape_HTML_Attribute(o.id).replace(/'/g, "\\'");
		const xp_Txt = o.xp_Pct > 0 ? ("+" + o.xp_Pct + "%") : (o.xp > 0 ? ("+" + o.xp.toLocaleString()) : "");
		const cutoff_Opts = DDO_OPT_RANSACK_CUTOFF_OPTIONS.map(opt =>
			"<option value = \"" + opt.val + "\"" + (r.cutoff === opt.val ? " selected" : "") + ">" + escape_HTML_Attribute(opt.label) + "</option>"
		).join("");
		const rem_Col = is_Failed ? "#f87171" : (rec.rem_Pct <= 20 ? "#f87171" : (rec.rem_Pct <= 60 ? "#fbbf24" : "#4ade80"));
		const tip = o.title + (o.xp > 0 ? (" (+" + o.xp.toLocaleString() + " XP)") : "") + "\n" + (o.note || "")
			+ "\nRansack: " + r.runs + " prior completions (" + rec.rem_Pct + "% XP remaining)"
			+ (is_Failed ? "\nStatus: FAILED (XP removed from estimate)" : "");
		return "<div class = \"qm_Opt_Ov_Row " + cls + "\" title = \"" + escape_HTML_Attribute(tip) + "\">"
			+ "<div class = \"qm_Opt_Ov_Top\">"
			+   "<label class = \"qm_Opt_Ov_Done_Lbl\" title = \"Mark optional completed this run\"><input type = \"checkbox\"" + (rec.done ? " checked" : "") + " onchange = \"toggle_Quest_Optional_Completed('" + qk + "', '" + safe_Id + "', this.checked)\"></label>"
			+   "<span class = \"qm_Opt_Icon\">" + kind_Icon + "</span>"
			+   "<span class = \"qm_Opt_Ov_Title\">" + escape_HTML_Attribute(o.title) + "</span>"
			+   (xp_Txt ? ("<span class = \"qm_Opt_XP\">" + (is_Failed ? "0%" : xp_Txt) + "</span>") : "")
			+   "<button type = \"button\" class = \"qm_Opt_Ov_Mode_Btn\" onclick = \"cycle_Quest_Interior_Optional_State('" + qk + "', '" + safe_Id + "')\" title = \"Cycle routing override: Auto → Force Route → Force Skip\">" + mode_Txt + "</button>"
			+ "</div>"
			+ "<div class = \"qm_Opt_Ov_Sub\">"
			+   "<span class = \"qm_Opt_Ransack_Grp\" title = \"Prior completions this life (each run reduces optional XP by 20%)\">"
			+     "<button type = \"button\" class = \"qm_Mini_Btn\" onclick = \"adjust_Quest_Optional_Runs('" + qk + "', '" + safe_Id + "', -1)\">−</button>"
			+     "<span style = \"color:" + rem_Col + "; font-weight:700; min-width:34px; text-align:center;\">" + rec.rem_Pct + "%</span>"
			+     "<button type = \"button\" class = \"qm_Mini_Btn\" onclick = \"adjust_Quest_Optional_Runs('" + qk + "', '" + safe_Id + "', 1)\">+</button>"
			+   "</span>"
			+   "<button type = \"button\" class = \"qm_Mini_Btn qm_Fail_Opt_Btn" + (is_Failed ? " is_Active" : "") + "\" onclick = \"toggle_Quest_Optional_Failed('" + qk + "', '" + safe_Id + "')\" title = \"Override this optional as Failed / Missed (e.g. failed to prevent altar desecration) — removes its XP\">" + (is_Failed ? "✕ Failed" : "Fail") + "</button>"
			+   "<label class = \"qm_Opt_Cutoff_Lbl\">Cut: <select class = \"qm_Cutoff_Select\" onchange = \"set_Quest_Optional_Ransack_Cutoff('" + qk + "', '" + safe_Id + "', this.value)\">" + cutoff_Opts + "</select></label>"
			+ "</div>"
			+ "</div>";
	}).join("");
	return rows_Html;
}

function render_Quest_Interior_Optionals_Menu(quest, sol)
{
	const ov_El = document.getElementById("qm_Optionals_Overlay");
	if(!ov_El) { return; }
	const list = (sol && Array.isArray(sol.resolved_Optionals)) ? sol.resolved_Optionals : [];
	if(list.length === 0)
	{
		ov_El.style.display = "none";
		ov_El.innerHTML = "";
		return;
	}
	const qk = escape_HTML_Attribute(quest.quest_Name).replace(/'/g, "\\'");
	const routed_Cnt = list.filter(x => x.active).length;
	const done_Cnt = list.filter(x => x.done).length;
	const fail_Cnt = list.filter(x => x.failed).length;
	const any_Ov = list.some(x => x.done || x.failed || x.override !== "auto" || (x.rec && (x.rec.runs > 0 || x.rec.cutoff !== 0)));

	ov_El.style.display = "flex";
	ov_El.classList.toggle("is_Minimized", Boolean(quest_Interior_Optionals_Overlay_Minimized));

	if(quest_Interior_Optionals_Overlay_Minimized)
	{
		ov_El.innerHTML = "<button type = \"button\" class = \"qm_Opt_Ov_Restore_Btn\" onclick = \"toggle_Quest_Optionals_Overlay_Minimized(false)\" title = \"Expand on-map Optionals overlay\">"
			+ "☆ Optionals (" + routed_Cnt + "/" + list.length + (done_Cnt > 0 ? (" · " + done_Cnt + "✔") : "") + (fail_Cnt > 0 ? (" · " + fail_Cnt + "✕") : "") + ") ▾</button>";
		return;
	}

	const rows_Html = build_Quest_Optionals_List_HTML(quest, sol);

	const all_Cutoff_Opts = DDO_OPT_RANSACK_CUTOFF_OPTIONS.map(opt =>
		"<option value = \"" + opt.val + "\">" + escape_HTML_Attribute(opt.label) + "</option>"
	).join("");

	ov_El.innerHTML = "<div class = \"qm_Opt_Ov_Header\">"
		+   "<span class = \"qm_Opt_Ov_Heading\">☆ Optionals <span class = \"pl_Sub_Hint\">(" + routed_Cnt + "/" + list.length + " routed" + (done_Cnt > 0 ? (" · " + done_Cnt + "✔") : "") + (fail_Cnt > 0 ? (" · " + fail_Cnt + "✕") : "") + ")</span></span>"
		+   "<div class = \"qm_Opt_Ov_Hdr_Btns\">"
		+     (any_Ov ? ("<button type = \"button\" class = \"qm_Mini_Btn\" onclick = \"reset_Quest_Interior_Optional_Overrides('" + qk + "')\" title = \"Reset all optional overrides &amp; run counts\">↺</button>") : "")
		+     "<button type = \"button\" class = \"qm_Mini_Btn\" onclick = \"toggle_Quest_Optionals_Overlay_Minimized(true)\" title = \"Minimize Optionals overlay\">−</button>"
		+   "</div>"
		+ "</div>"
		+ "<div class = \"qm_Opt_Ov_Batch\">"
		+   "<span class = \"pl_Sub_Hint\">Set all ransack cutoffs:</span>"
		+   "<select class = \"qm_Cutoff_Select\" onchange = \"if(this.value!==''){set_All_Quest_Optionals_Ransack_Cutoff('" + qk + "', this.value);}\"><option value = \"\">Apply to all…</option>" + all_Cutoff_Opts + "</select>"
		+ "</div>"
		+ "<div class = \"qm_Opt_Ov_List\">" + rows_Html + "</div>";
}

function render_Pit_Vertical_Schematic_SVG(quest, sol)
{
	const W = 900, H = 668;
	let jui_Dec = sol && sol.node_Decisions ? sol.node_Decisions.get("opt_juiblex") : null;
	if(!jui_Dec && sol && sol.node_Decisions && Array.isArray(quest && quest.nodes))
	{
		const jui_Node = quest.nodes.find(n => n.type === "optional" && /juiblex/i.test(String(n.label || "")));
		if(jui_Node) { jui_Dec = sol.node_Decisions.get(jui_Node.id); }
	}
	const jui_Routed = Boolean(jui_Dec && jui_Dec.routed);

	const pit_Fls = Array.isArray(quest && quest.floors) ? quest.floors : [];
	const pick_Pit_Floor = (target_Z, fallback_Id) => {
		if(!pit_Fls.length) { return fallback_Id; }
		let best = pit_Fls[0], best_D = Infinity;
		for(const fl of pit_Fls)
		{
			const z0 = Number(fl.z_Min), z1 = Number(fl.z_Max);
			if(Number.isFinite(z0) && Number.isFinite(z1))
			{
				const mid = (z0 + z1) * 0.5;
				const d = (target_Z >= z0 && target_Z <= z1) ? 0 : Math.abs(target_Z - mid);
				if(d < best_D) { best_D = d; best = fl; }
			}
		}
		return best.id || fallback_Id;
	};
	const tiers = [
		{ id:pick_Pit_Floor(-196, "L1_top"),     y:48,  h:96,  col:"#38bdf8", bg:"rgba(14,165,233,0.14)", title:"LAYER 1 · ENTRY & SECURITY CENTER", z:"Z: −155m to −198m",
		  left:"Entry Hall → Upper Main Shaft Drop",
		  right:"Security Control Room: Color-Coded Rune Switches\n• Blue = Furnace 1 · Yellow = Furnace 2 · Red = Furnace 3 · Green = Breaker\n• Central Rest Shrine", step:"#1" },
		{ id:pick_Pit_Floor(-215, "L2_furn1"),   y:158, h:96,  col:"#fbbf24", bg:"rgba(245,158,11,0.14)", title:"LAYER 2 · FURNACE ROOM 1 (NORTH)", z:"Z: −200m to −228m",
		  left:"North Branch from Security Center (Blue Rune)",
		  right:"Valve Sequence 1 → 2 → 3 → Steam Vent Jump\n• Watch Troglodytes & Oozes (bring Muckbane / Bludgeon)", step:"#2" },
		{ id:pick_Pit_Floor(-235, "L3_furn2"),   y:268, h:96,  col:"#fb923c", bg:"rgba(249,115,22,0.14)", title:"LAYER 3 · FURNACE ROOM 2 (EAST)", z:"Z: −230m to −258m",
		  left:"East Branch from Security Center (Yellow Rune)",
		  right:"Pipe Ledges & Dual Valve Walkways\n• Return up shaft or drop to Furnace 3 via Security Center", step:"#3" },
		{ id:pick_Pit_Floor(-265, "L4_breaker"), y:378, h:124, col:"#34d399", bg:"rgba(16,185,129,0.14)", title:"LAYER 4 · FURNACE 3 (SOUTH) & MAIN BREAKER", z:"Z: −260m to −290m",
		  left:"Furnace 3 (Red Rune): Timed Steam-Jet Ascent\nMain Breaker (Green Rune): 4-Switch Circuit",
		  right:"Optimal Order: Flip Breaker Valves → Restore Power → End Chest!\n• Tip: Open Puzzle Solver for quick Furnace 3 & Breaker step checklist", step:"#4–5" },
		{ id:pick_Pit_Floor(-278, "L5_abyss"),   y:518, h:112, col:"#c084fc", bg:"rgba(168,85,247,0.16)", title:"LAYER 5 · MAIN SHAFT ABYSS (AVATAR OF JUIBLEX)", z:"Z: −295m to −345m",
		  left:"Feather-Fall Drop straight down Central Shaft\n(Open 3 Furnace blue-crystal valves in F1–F3 first!)",
		  right:(jui_Routed
			? (jui_Dec && jui_Dec.after_Completion
				? "✓ ROUTED POST-COMPLETION: Drop straight down AFTER Intake (C9)!\n• Slay Avatar of Juiblex (+25% XP + Chest) → Recall immediately (0s climb-out, 0 DDoor)!"
				: "✓ ROUTED: Slay Avatar of Juiblex (+25% Opt XP) + Bonus Chest!")
			: "✕ SKIPPED (open 3 Furnace valves & toggle Optionals to route Post-Completion Juiblex → instant Recall!)"), step:(jui_Routed ? "POST ✓" : "OPT") }
	];

	const parts = [];
	const sch_Void = (typeof render_Map_Outer_Shadow_Border_SVG === "function") ? render_Map_Outer_Shadow_Border_SVG(W, H, "qm_pit_void", false) : { defs: "", under: "", over: "" };
	if(sch_Void.defs) { parts.push("<defs>" + sch_Void.defs + "</defs>"); }
	if(sch_Void.under) { parts.push(sch_Void.under); }
	parts.push("<rect x = \"0\" y = \"0\" width = \"" + W + "\" height = \"" + H + "\" fill = \"#0b1120\"/>");
	parts.push("<text x = \"480\" y = \"28\" text-anchor = \"middle\" font-size = \"11\" font-weight = \"800\" fill = \"#94a3b8\" letter-spacing = \"0.5\">190m VERTICAL DEPTH · CLICK ANY TIER TO INSPECT 3D FLOOR</text>");

	// Central vertical Main Shaft spine (connecting all 5 vertical tiers!)
	parts.push("<rect x = \"388\" y = \"48\" width = \"64\" height = \"582\" rx = \"8\" fill = \"rgba(30,41,59,0.92)\" stroke = \"#475569\" stroke-width = \"2\" stroke-dasharray = \"6 4\"/>");
	parts.push("<text x = \"420\" y = \"648\" text-anchor = \"middle\" font-size = \"10\" font-weight = \"800\" fill = \"#64748b\" letter-spacing = \"0.6\">▲ CENTRAL MAIN SHAFT (190m DROP / LADDERS) ▲</text>");

	// Downward drop arrow along shaft
	parts.push("<line x1 = \"420\" y1 = \"78\" x2 = \"420\" y2 = \"588\" stroke = \"#38bdf8\" stroke-width = \"2.5\" stroke-dasharray = \"5 5\" opacity = \"0.65\"/>");

	for(let i = 0; i < tiers.length; i++)
	{
		const t = tiers[i];
		const cy = t.y + t.h * 0.5;
		const r_Lines = t.right.split("\n");
		const l_Lines = t.left.split("\n");
		const is_Dim = (i === tiers.length - 1 && !jui_Routed);
		parts.push("<g class = \"pit_Schem_Tier\" style = \"cursor:pointer;\" opacity = \"" + (is_Dim ? "0.62" : "1") + "\" onclick = \"jump_Pit_Schematic_To_Floor('" + t.id + "')\">"
			+ "<rect x = \"22\" y = \"" + t.y + "\" width = \"354\" height = \"" + t.h + "\" rx = \"8\" fill = \"" + t.bg + "\" stroke = \"" + t.col + "\" stroke-width = \"1.8\"/>"
			+ "<rect x = \"464\" y = \"" + t.y + "\" width = \"414\" height = \"" + t.h + "\" rx = \"8\" fill = \"" + t.bg + "\" stroke = \"" + t.col + "\" stroke-width = \"1.8\"/>"
			+ "<line x1 = \"376\" y1 = \"" + cy + "\" x2 = \"464\" y2 = \"" + cy + "\" stroke = \"" + t.col + "\" stroke-width = \"2.2\"/>"
			+ "<circle cx = \"420\" cy = \"" + cy + "\" r = \"15\" fill = \"#0f172a\" stroke = \"" + t.col + "\" stroke-width = \"2.2\"/>"
			+ "<text x = \"420\" y = \"" + (cy + 4) + "\" text-anchor = \"middle\" font-size = \"9.5\" font-weight = \"800\" fill = \"" + t.col + "\">" + escape_HTML_Attribute(t.step) + "</text>"
			+ "<text x = \"34\" y = \"" + (t.y + 20) + "\" font-size = \"11.5\" font-weight = \"800\" fill = \"" + t.col + "\">" + escape_HTML_Attribute(t.title) + "</text>"
			+ "<text x = \"34\" y = \"" + (t.y + 36) + "\" font-size = \"10\" font-weight = \"700\" fill = \"#cbd5e1\">" + escape_HTML_Attribute(t.z) + "</text>");
		for(let k = 0; k < l_Lines.length; k++)
		{
			parts.push("<text x = \"34\" y = \"" + (t.y + 54 + k * 15) + "\" font-size = \"10.5\" fill = \"#e2e8f0\">" + escape_HTML_Attribute(l_Lines[k]) + "</text>");
		}
		for(let k = 0; k < r_Lines.length; k++)
		{
			parts.push("<text x = \"478\" y = \"" + (t.y + 24 + k * 17) + "\" font-size = \"10.8\" font-weight = \"" + (k === 0 ? "700" : "500") + "\" fill = \"" + (k === 0 ? "#f8fafc" : "#cbd5e1") + "\">" + escape_HTML_Attribute(r_Lines[k]) + "</text>");
		}
		parts.push("<text x = \"866\" y = \"" + (t.y + t.h - 10) + "\" text-anchor = \"end\" font-size = \"9.5\" font-weight = \"700\" fill = \"" + t.col + "\">Inspect 3D Floor →</text>");
		parts.push("</g>");
	}
	if(sch_Void.over) { parts.push(sch_Void.over); }
	return { width: W, height: H, html: parts.join("") };
}

function show_Quest_Random_Wall_Tooltip(ev, wall_Id)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const sol = quest_Interior_Last_Solution;
	if(!tip || !sol || !sol.quest || !Array.isArray(sol.quest.random_Walls)) { return; }
	const w = sol.quest.random_Walls.find(x => x && x.id === wall_Id);
	if(!w) { return; }
	const blocked = Boolean(get_Quest_Blocked_Walls_Map(sol.quest.quest_Name)[w.id]);
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + (blocked ? "🚫 " : "🧱 ") + escape_HTML_Attribute(w.label || "Random Blocking Wall") + "</div>"
		+ "<div class = \"hm_Tip_Sub\">Status: " + (blocked
			? "<span style = \"color:#f87171; font-weight:700;\">BLOCKED — Route actively avoids this corridor!</span>"
			: "<span style = \"color:#4ade80; font-weight:700;\">OPEN — Passable in this instance</span>") + "</div>"
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#cbd5e1;\">Bastion of Power randomly spawns metal &amp; fire barriers across choke corridors each instance.</div>"
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; color:#38bdf8; font-weight:700;\">Click marker to toggle Open / Blocked and recalculate the 3D route live!</div>";
	tip.style.display = "block";
	if(typeof move_Hub_Map_Tooltip === "function") { move_Hub_Map_Tooltip(ev); }
}

function render_Shadow_Crypt_Chromatic_Schematic_SVG(quest, sol)
{
	const W = 960, H = 736;
	const Y0 = 56; // Clear top floating map title / search HUD bar cleanly!
	const active_Color = String((sol && sol.active_Variants && sol.active_Variants.shadow_crypt_east_color) || "red").toLowerCase();
	const is_Duo = (quest_Interior_SC_Mode === "duo");
	const safe_QK = escape_HTML_Attribute(quest.quest_Name || "The Shadow Crypt").replace(/'/g, "\\'");

	const COL_STYLES = {
		R: { name: "Red",    fill: "rgba(239,68,68,0.22)",  stroke: "#ef4444", txt: "#fecaca", gear: "+1R" },
		G: { name: "Green",  fill: "rgba(34,197,94,0.22)",  stroke: "#22c55e", txt: "#bbf7d0", gear: "+1G" },
		B: { name: "Blue",   fill: "rgba(59,130,246,0.24)", stroke: "#3b82f6", txt: "#bfdbfe", gear: "+1B" },
		Y: { name: "Yellow", fill: "rgba(234,179,8,0.22)",  stroke: "#eab308", txt: "#fef08a", gear: "+1Y" },
		W: { name: "White",  fill: "rgba(226,232,240,0.20)",stroke: "#f8fafc", txt: "#ffffff", gear: "8 GEARS" }
	};

	const INSTANCES = {
		red: {
			title: "RED INSTANCE",
			id_Hint: "East Room #1 = RED · West Room #1 = GREEN",
			accent: "#ef4444",
			solo_Leg1: [
				{ dir: "E", col: "R", lbl: "Red #1",    sub: "Gear 1/2",  fl: "f2" },
				{ dir: "N", col: "B", lbl: "Blue #1",   sub: "Gear 1/2",  fl: "f3" },
				{ dir: "N", col: "G", lbl: "Green #1",  sub: "Gear 1/2",  fl: "f2" },
				{ dir: "S", col: "B", lbl: "Blue #2",   sub: "Gear 2/2",  fl: "f3" },
				{ dir: "E", col: "R", lbl: "Red #2",    sub: "Gear 2/2",  fl: "f2" }
			],
			solo_Leg1_Summary: "Collects 2R · 2B · 1G → Cast Free 🪞 Death's Door back to Start Hub!",
			solo_Leg2: [
				{ dir: "W", col: "G", lbl: "Green #2",  sub: "Gear 2/2",  fl: "f2" },
				{ dir: "W", col: "Y", lbl: "Yellow #1", sub: "Gear 1/2",  fl: "f3" },
				{ dir: "E", col: "Y", lbl: "Yellow #2", sub: "Gear 2/2",  fl: "f3" },
				{ dir: "W", col: "R", lbl: "Red Pass",  sub: "Run Thru",  fl: "f2", pass: true },
				{ dir: "W", col: "W", lbl: "White Hall",sub: "8 Levers",  fl: "f4" }
			],
			solo_Leg2_Summary: "Finishes remaining 1G · 2Y → Steps West directly into White 8-Gear Hall!",
			duo_G1_Tag: "Group 1 (East): E(R) → N(B) → N(G) → S(B) → E(R) → W(White)",
			duo_G1: [
				{ dir: "E", col: "R", lbl: "Red #1",   sub: "+1R", fl: "f2" },
				{ dir: "N", col: "B", lbl: "Blue #1",  sub: "+1B", fl: "f3" },
				{ dir: "N", col: "G", lbl: "Green #1", sub: "+1G", fl: "f2" },
				{ dir: "S", col: "B", lbl: "Blue #2",  sub: "+1B", fl: "f3" },
				{ dir: "E", col: "R", lbl: "Red #2",   sub: "+1R", fl: "f2" },
				{ dir: "W", col: "W", lbl: "White",    sub: "Meet", fl: "f4" }
			],
			duo_G2_Tag: "Group 2 (West): W(G) → W(Y) → E(Y) → W(R) → W(White)",
			duo_G2: [
				{ dir: "W", col: "G", lbl: "Green #2",  sub: "+1G", fl: "f2" },
				{ dir: "W", col: "Y", lbl: "Yellow #1", sub: "+1Y", fl: "f3" },
				{ dir: "E", col: "Y", lbl: "Yellow #2", sub: "+1Y", fl: "f3" },
				{ dir: "W", col: "R", lbl: "Red Pass",  sub: "Pass", fl: "f2", pass: true },
				{ dir: "W", col: "W", lbl: "White",     sub: "Meet", fl: "f4" }
			]
		},
		green: {
			title: "GREEN INSTANCE",
			id_Hint: "East Room #1 = GREEN · West Room #1 = BLUE",
			accent: "#22c55e",
			solo_Leg1: [
				{ dir: "E", col: "G", lbl: "Green #1",  sub: "Gear 1/2",  fl: "f2" },
				{ dir: "W", col: "Y", lbl: "Yellow #1", sub: "Gear 1/2",  fl: "f3" },
				{ dir: "W", col: "G", lbl: "Green #2",  sub: "Gear 2/2",  fl: "f2" },
				{ dir: "N", col: "B", lbl: "Blue #1",   sub: "Gear 1/2",  fl: "f3" },
				{ dir: "E", col: "Y", lbl: "Yellow #2", sub: "Gear 2/2",  fl: "f3" }
			],
			solo_Leg1_Summary: "Collects 2G · 2Y · 1B → Cast Free 🪞 Death's Door back to Start Hub!",
			solo_Leg2: [
				{ dir: "W", col: "B", lbl: "Blue #2",   sub: "Gear 2/2",  fl: "f3" },
				{ dir: "E", col: "R", lbl: "Red #1",    sub: "Gear 1/2",  fl: "f2" },
				{ dir: "N", col: "R", lbl: "Red #2",    sub: "Gear 2/2",  fl: "f2" },
				{ dir: "E", col: "Y", lbl: "Yellow Pass",sub:"Run Thru",  fl: "f3", pass: true },
				{ dir: "W", col: "W", lbl: "White Hall",sub: "8 Levers",  fl: "f4" }
			],
			solo_Leg2_Summary: "Finishes remaining 1B · 2R → Steps West directly into White 8-Gear Hall!",
			duo_G1_Tag: "Group 1 (East): E(G) → W(Y) → W(G) → N(B) → E(Y) → W(White)",
			duo_G1: [
				{ dir: "E", col: "G", lbl: "Green #1",  sub: "+1G", fl: "f2" },
				{ dir: "W", col: "Y", lbl: "Yellow #1", sub: "+1Y", fl: "f3" },
				{ dir: "W", col: "G", lbl: "Green #2",  sub: "+1G", fl: "f2" },
				{ dir: "N", col: "B", lbl: "Blue #1",   sub: "+1B", fl: "f3" },
				{ dir: "E", col: "Y", lbl: "Yellow #2", sub: "+1Y", fl: "f3" },
				{ dir: "W", col: "W", lbl: "White",     sub: "Meet", fl: "f4" }
			],
			duo_G2_Tag: "Group 2 (West): W(B) → E(R) → N(R) → E(Y) → W(White)",
			duo_G2: [
				{ dir: "W", col: "B", lbl: "Blue #2",    sub: "+1B", fl: "f3" },
				{ dir: "E", col: "R", lbl: "Red #1",     sub: "+1R", fl: "f2" },
				{ dir: "N", col: "R", lbl: "Red #2",     sub: "+1R", fl: "f2" },
				{ dir: "E", col: "Y", lbl: "Yellow Pass",sub: "Pass", fl: "f3", pass: true },
				{ dir: "W", col: "W", lbl: "White",      sub: "Meet", fl: "f4" }
			]
		},
		blue: {
			title: "BLUE INSTANCE (FASTEST · 8 ROOMS)",
			id_Hint: "East Room #1 = BLUE · West Room #1 = YELLOW",
			accent: "#3b82f6",
			solo_Leg1: [
				{ dir: "E", col: "B", lbl: "Blue #1",   sub: "Gear 1/2", fl: "f3" },
				{ dir: "S", col: "Y", lbl: "Yellow #1", sub: "Gear 1/2", fl: "f3" },
				{ dir: "N", col: "G", lbl: "Green #1",  sub: "Gear 1/2", fl: "f2" },
				{ dir: "S", col: "R", lbl: "Red #1",    sub: "Gear 1/2", fl: "f2" }
			],
			solo_Leg1_Summary: "Collects 1B · 1Y · 1G · 1R (4 rooms!) → Cast Free 🪞 Death's Door back to Start Hub!",
			solo_Leg2: [
				{ dir: "W", col: "Y", lbl: "Yellow #2", sub: "Gear 2/2", fl: "f3" },
				{ dir: "S", col: "B", lbl: "Blue #2",   sub: "Gear 2/2", fl: "f3" },
				{ dir: "E", col: "R", lbl: "Red #2",    sub: "Gear 2/2", fl: "f2" },
				{ dir: "E", col: "G", lbl: "Green #2",  sub: "Gear 2/2", fl: "f2" },
				{ dir: "E", col: "W", lbl: "White Hall",sub: "8 Levers", fl: "f4" }
			],
			solo_Leg2_Summary: "Collects final 1Y · 1B · 1R · 1G (zero pass-through rooms!) → East into White Hall!",
			duo_G1_Tag: "Group 1 (East): E(B) → S(Y) → N(G) → S(R) → E(G) → E(White)",
			duo_G1: [
				{ dir: "E", col: "B", lbl: "Blue #1",   sub: "+1B", fl: "f3" },
				{ dir: "S", col: "Y", lbl: "Yellow #1", sub: "+1Y", fl: "f3" },
				{ dir: "N", col: "G", lbl: "Green #1",  sub: "+1G", fl: "f2" },
				{ dir: "S", col: "R", lbl: "Red #1",    sub: "+1R", fl: "f2" },
				{ dir: "E", col: "G", lbl: "Green #2",  sub: "+1G", fl: "f2" },
				{ dir: "E", col: "W", lbl: "White",     sub: "Meet", fl: "f4" }
			],
			duo_G2_Tag: "Group 2 (West): W(Y) → S(B) → E(R) → E(G) → E(White)",
			duo_G2: [
				{ dir: "W", col: "Y", lbl: "Yellow #2", sub: "+1Y", fl: "f3" },
				{ dir: "S", col: "B", lbl: "Blue #2",   sub: "+1B", fl: "f3" },
				{ dir: "E", col: "R", lbl: "Red #2",    sub: "+1R", fl: "f2" },
				{ dir: "E", col: "G", lbl: "Green #2",  sub: "Pass", fl: "f2", pass: true },
				{ dir: "E", col: "W", lbl: "White",     sub: "Meet", fl: "f4" }
			]
		}
	};
	const inst = INSTANCES[active_Color] || INSTANCES.red;

	const parts = [];
	const sch_Void = (typeof render_Map_Outer_Shadow_Border_SVG === "function") ? render_Map_Outer_Shadow_Border_SVG(W, H, "qm_sc_void", false) : { defs: "", under: "", over: "" };
	if(sch_Void.defs) { parts.push("<defs>" + sch_Void.defs + "</defs>"); }
	if(sch_Void.under) { parts.push(sch_Void.under); }
	parts.push("<rect x = \"0\" y = \"0\" width = \"" + W + "\" height = \"" + H + "\" fill = \"#0b1120\"/>");

	// Header Bar: Instance Selector Pills (Left) + Solo/Duo Strategy Pills (Right)
	parts.push("<rect x = \"16\" y = \"" + (Y0 + 12) + "\" width = \"928\" height = \"46\" rx = \"10\" fill = \"rgba(15,23,42,0.92)\" stroke = \"rgba(148,163,184,0.28)\" stroke-width = \"1.2\"/>");
	parts.push("<text x = \"28\" y = \"" + (Y0 + 39) + "\" font-size = \"11\" font-weight = \"800\" fill = \"#94a3b8\">EAST ROOM #1:</text>");
	const inst_Btns = [
		{ id: "red",   lbl: "🔴 Red",   col: "#ef4444", x: 122 },
		{ id: "green", lbl: "🟢 Green", col: "#22c55e", x: 204 },
		{ id: "blue",  lbl: "🔵 Blue",  col: "#3b82f6", x: 294 }
	];
	for(let i = 0; i < inst_Btns.length; i++)
	{
		const b = inst_Btns[i];
		const on = (b.id === active_Color);
		parts.push("<g class = \"sc_Topo_Room\" style = \"cursor:pointer;\" onclick = \"select_Quest_Variant_Option('" + safe_QK + "', 'shadow_crypt_east_color', '" + b.id + "')\">"
			+ "<rect x = \"" + b.x + "\" y = \"" + (Y0 + 21) + "\" width = \"76\" height = \"28\" rx = \"14\" fill = \"" + (on ? b.col : "rgba(30,41,59,0.85)") + "\" fill-opacity = \"" + (on ? "0.92" : "0.9") + "\" stroke = \"" + b.col + "\" stroke-width = \"" + (on ? "2" : "1.2") + "\"/>"
			+ "<text x = \"" + (b.x + 38) + "\" y = \"" + (Y0 + 39) + "\" text-anchor = \"middle\" font-size = \"11\" font-weight = \"800\" fill = \"" + (on ? "#ffffff" : "#e2e8f0") + "\">" + b.lbl + "</text>"
			+ "</g>");
	}
	// Solo vs Duo Toggle Pills (Right)
	parts.push("<text x = \"556\" y = \"" + (Y0 + 39) + "\" font-size = \"11\" font-weight = \"800\" fill = \"#94a3b8\">ROUTE:</text>");
	const mode_Btns = [
		{ id: "solo", lbl: "👤 Solo (1× Death's Door)", x: 604, w: 176 },
		{ id: "duo",  lbl: "👥 Duo Split (G1 + G2)",   x: 788, w: 146 }
	];
	for(let i = 0; i < mode_Btns.length; i++)
	{
		const m = mode_Btns[i];
		const on = (m.id === (is_Duo ? "duo" : "solo"));
		parts.push("<g class = \"sc_Topo_Room\" style = \"cursor:pointer;\" onclick = \"set_Shadow_Crypt_Route_Mode('" + m.id + "')\">"
			+ "<rect x = \"" + m.x + "\" y = \"" + (Y0 + 21) + "\" width = \"" + m.w + "\" height = \"28\" rx = \"14\" fill = \"" + (on ? "#6366f1" : "rgba(30,41,59,0.85)") + "\" stroke = \"" + (on ? "#a5b4fc" : "#475569") + "\" stroke-width = \"" + (on ? "1.8" : "1.1") + "\"/>"
			+ "<text x = \"" + (m.x + m.w * 0.5) + "\" y = \"" + (Y0 + 39) + "\" text-anchor = \"middle\" font-size = \"10.5\" font-weight = \"800\" fill = \"" + (on ? "#ffffff" : "#cbd5e1") + "\">" + escape_HTML_Attribute(m.lbl) + "</text>"
			+ "</g>");
	}

	// Free Death's Door Trinket Banner + Instance Identification Banner
	parts.push("<rect x = \"16\" y = \"" + (Y0 + 68) + "\" width = \"928\" height = \"40\" rx = \"8\" fill = \"rgba(16,185,129,0.12)\" stroke = \"rgba(52,211,153,0.45)\" stroke-width = \"1.2\"/>");
	parts.push("<text x = \"30\" y = \"" + (Y0 + 85) + "\" font-size = \"11.2\" font-weight = \"800\" fill = \"#6ee7b7\">🪞 DAME CALLA'S DEATH'S DOOR TRINKET: 2 Free Dimension Door Charges (Quest-Only · 30s CD · 0 Scroll Cost)</text>");
	parts.push("<text x = \"30\" y = \"" + (Y0 + 101) + "\" font-size = \"10.4\" font-weight = \"600\" fill = \"#cbd5e1\">Active Instance: " + escape_HTML_Attribute(inst.title) + " (" + escape_HTML_Attribute(inst.id_Hint) + ") · Click any East Room #1 button above after entering East Portal!</text>");

	// Helper to draw a horizontal room track starting from a Start Hub card
	function draw_Track(track_Y, track_H, track_Title, track_Sub, room_List, accent_Col, end_DDoor_Back)
	{
		parts.push("<rect x = \"16\" y = \"" + track_Y + "\" width = \"928\" height = \"" + track_H + "\" rx = \"10\" fill = \"rgba(15,23,42,0.72)\" stroke = \"rgba(148,163,184,0.22)\" stroke-width = \"1.2\"/>");
		parts.push("<text x = \"30\" y = \"" + (track_Y + 21) + "\" font-size = \"11.5\" font-weight = \"800\" fill = \"" + accent_Col + "\">" + escape_HTML_Attribute(track_Title) + "</text>");
		parts.push("<text x = \"930\" y = \"" + (track_Y + 21) + "\" text-anchor = \"end\" font-size = \"10.2\" font-weight = \"600\" fill = \"#94a3b8\">" + escape_HTML_Attribute(track_Sub) + "</text>");

		const row_Cy = track_Y + 72;
		// Start Hub Box on Left
		parts.push("<g class = \"sc_Topo_Room\" style = \"cursor:pointer;\" ondblclick = \"jump_SC_Schematic_To_Floor('f1')\">"
			+ "<rect x = \"28\" y = \"" + (row_Cy - 32) + "\" width = \"104\" height = \"64\" rx = \"9\" fill = \"rgba(34,197,94,0.16)\" stroke = \"#4ade80\" stroke-width = \"1.8\"/>"
			+ "<text x = \"80\" y = \"" + (row_Cy - 10) + "\" text-anchor = \"middle\" font-size = \"10.5\" font-weight = \"800\" fill = \"#bbf7d0\">START HUB</text>"
			+ "<text x = \"80\" y = \"" + (row_Cy + 6) + "\" text-anchor = \"middle\" font-size = \"9.5\" fill = \"#e2e8f0\">Dame Calla</text>"
			+ "<text x = \"80\" y = \"" + (row_Cy + 21) + "\" text-anchor = \"middle\" font-size = \"8.5\" font-weight = \"700\" fill = \"#6ee7b7\">🪞 2× DDoor</text>"
			+ "</g>");

		const n_R = room_List.length;
		const avail_W = end_DDoor_Back ? 670 : 780;
		const slot_W = Math.min(134, Math.floor(avail_W / Math.max(1, n_R)));
		const box_W = Math.min(96, slot_W - 34);
		let prev_Right = 132;
		let last_Cx = 132;

		for(let i = 0; i < n_R; i++)
		{
			const r = room_List[i];
			const st = COL_STYLES[r.col] || COL_STYLES.W;
			const bx = 136 + i * slot_W + 26;
			const cx = bx + box_W * 0.5;
			last_Cx = cx;

			// Portal arrow + Cardinal Direction Pill (E / W / N / S)
			const mid_X = (prev_Right + bx) * 0.5;
			parts.push("<line x1 = \"" + prev_Right + "\" y1 = \"" + row_Cy + "\" x2 = \"" + (bx - 4) + "\" y2 = \"" + row_Cy + "\" stroke = \"" + st.stroke + "\" stroke-width = \"2.2\"/>");
			parts.push("<polygon points = \"" + bx + "," + row_Cy + " " + (bx - 7) + "," + (row_Cy - 4) + " " + (bx - 7) + "," + (row_Cy + 4) + "\" fill = \"" + st.stroke + "\"/>");
			parts.push("<circle cx = \"" + mid_X.toFixed(1) + "\" cy = \"" + (row_Cy - 14) + "\" r = \"10.5\" fill = \"#0f172a\" stroke = \"" + st.stroke + "\" stroke-width = \"1.5\"/>");
			parts.push("<text x = \"" + mid_X.toFixed(1) + "\" y = \"" + (row_Cy - 10.5) + "\" text-anchor = \"middle\" font-size = \"10\" font-weight = \"900\" fill = \"#ffffff\">" + escape_HTML_Attribute(r.dir) + "</text>");

			// Room Card (double-click to jump to 3D floorplan)
			const dash = r.pass ? " stroke-dasharray = \"5 3\"" : "";
			parts.push("<g class = \"sc_Topo_Room\" style = \"cursor:pointer;\" ondblclick = \"jump_SC_Schematic_To_Floor('" + r.fl + "')\">"
				+ "<rect x = \"" + bx + "\" y = \"" + (row_Cy - 30) + "\" width = \"" + box_W + "\" height = \"60\" rx = \"8\" fill = \"" + st.fill + "\" stroke = \"" + st.stroke + "\" stroke-width = \"1.9\"" + dash + "/>"
				+ "<text x = \"" + cx.toFixed(1) + "\" y = \"" + (row_Cy - 10) + "\" text-anchor = \"middle\" font-size = \"10.5\" font-weight = \"800\" fill = \"#ffffff\">" + escape_HTML_Attribute(r.lbl) + "</text>"
				+ "<text x = \"" + cx.toFixed(1) + "\" y = \"" + (row_Cy + 6) + "\" text-anchor = \"middle\" font-size = \"9.2\" font-weight = \"700\" fill = \"" + st.txt + "\">" + escape_HTML_Attribute(r.sub) + "</text>"
				+ "<text x = \"" + cx.toFixed(1) + "\" y = \"" + (row_Cy + 21) + "\" text-anchor = \"middle\" font-size = \"8.2\" fill = \"#cbd5e1\">" + (r.pass ? "Skip Gear" : (r.col === "W" ? "Socket All 8" : st.gear)) + "</text>"
				+ "</g>");
			prev_Right = bx + box_W;
		}

		// Solo Leg 1 ends with a glowing violet Death's Door arc back to Start Hub!
		if(end_DDoor_Back)
		{
			const dd_X = prev_Right + 16;
			parts.push("<line x1 = \"" + prev_Right + "\" y1 = \"" + row_Cy + "\" x2 = \"" + dd_X + "\" y2 = \"" + row_Cy + "\" stroke = \"#c084fc\" stroke-width = \"2.4\" stroke-dasharray = \"5 3\"/>");
			parts.push("<rect x = \"" + dd_X + "\" y = \"" + (row_Cy - 26) + "\" width = \"118\" height = \"52\" rx = \"10\" fill = \"rgba(168,85,247,0.22)\" stroke = \"#c084fc\" stroke-width = \"2\"/>");
			parts.push("<text x = \"" + (dd_X + 59) + "\" y = \"" + (row_Cy - 5) + "\" text-anchor = \"middle\" font-size = \"10.5\" font-weight = \"900\" fill = \"#f3e8ff\">🪞 DEATH'S DOOR</text>");
			parts.push("<text x = \"" + (dd_X + 59) + "\" y = \"" + (row_Cy + 11) + "\" text-anchor = \"middle\" font-size = \"9.2\" font-weight = \"700\" fill = \"#d8b4fe\">→ Start Hub (Free!)</text>");
			// Return arc sweeping cleanly underneath back to Start Hub
			const arc_Y = track_Y + track_H - 12;
			parts.push("<path d = \"M " + (dd_X + 59) + "," + (row_Cy + 26) + " Q " + ((80 + dd_X + 59) * 0.5).toFixed(1) + "," + (arc_Y + 14) + " 80," + (row_Cy + 34) + "\" fill = \"none\" stroke = \"#c084fc\" stroke-width = \"2\" stroke-dasharray = \"6 4\" opacity = \"0.85\"/>");
		}
	}

	if(!is_Duo)
	{
		draw_Track(Y0 + 120, 140, "LEG 1 · EAST WING (IDENTIFY INSTANCE & FIRST HALF OF GEARS)", inst.solo_Leg1_Summary, inst.solo_Leg1, "#38bdf8", true);
		draw_Track(Y0 + 272, 134, "LEG 2 · WEST WING (AFTER DEATH'S DOOR → WHITE 8-GEAR HALL)", inst.solo_Leg2_Summary, inst.solo_Leg2, "#fbbf24", false);
	}
	else
	{
		draw_Track(Y0 + 120, 140, "GROUP 1 · EAST SPLIT TRACK", inst.duo_G1_Tag, inst.duo_G1, "#38bdf8", false);
		draw_Track(Y0 + 272, 134, "GROUP 2 · WEST SPLIT TRACK (MEET AT WHITE 8-GEAR HALL)", inst.duo_G2_Tag, inst.duo_G2, "#fbbf24", false);
	}

	// Row 3: Finale Pipeline (White Hall → Spectre of Calla → 4 Shadow Council → Brother Nerezza → Recall!)
	parts.push("<rect x = \"16\" y = \"" + (Y0 + 420) + "\" width = \"928\" height = \"134\" rx = \"10\" fill = \"rgba(15,23,42,0.82)\" stroke = \"rgba(244,63,94,0.38)\" stroke-width = \"1.4\"/>");
	parts.push("<text x = \"30\" y = \"" + (Y0 + 442) + "\" font-size = \"11.5\" font-weight = \"800\" fill = \"#fda4af\">FINALE CHAIN · WHITE 8-GEAR LEVER HALL → BROTHER NEREZZA → RECALL</text>");
	parts.push("<text x = \"930\" y = \"" + (Y0 + 442) + "\" text-anchor = \"end\" font-size = \"10\" font-weight = \"600\" fill = \"#94a3b8\">Double-click any box to inspect 3D Floorplan</text>");

	const fin_Boxes = [
		{ x: 28,  w: 162, col: "#e2e8f0", bg: "rgba(226,232,240,0.14)", t1: "1. White 8-Gear Hall",  t2: "Socket 2R 2G 2B 2Y",   t3: "Pull all 8 Levers",     fl: "f4" },
		{ x: 214, w: 162, col: "#fb923c", bg: "rgba(249,115,22,0.16)",  t1: "2. Spectre of Calla",   t2: "Boss Antechamber",     t3: "Wakes Shadow Council",  fl: "f4" },
		{ x: 400, w: 162, col: "#f43f5e", bg: "rgba(244,63,94,0.16)",   t1: "3. 4 Shadow Council",   t2: "Guard · Knight · King",t3: "Lord (Optional loot)",  fl: "f4" },
		{ x: 586, w: 170, col: "#a855f7", bg: "rgba(168,85,247,0.18)",  t1: "4. Brother Nerezza",    t2: "Vampire Boss Sanctum", t3: "Loot Twisted Apocrypha",fl: "f5" },
		{ x: 780, w: 150, col: "#34d399", bg: "rgba(16,185,129,0.18)",  t1: "🏁 EXIT · RECALL",      t2: "→ The Necropolis",     t3: "0s Walk · Quest Done!", fl: "f5" }
	];
	for(let i = 0; i < fin_Boxes.length; i++)
	{
		const fb = fin_Boxes[i];
		const cy = Y0 + 496;
		if(i > 0)
		{
			const px = fin_Boxes[i - 1].x + fin_Boxes[i - 1].w;
			parts.push("<line x1 = \"" + px + "\" y1 = \"" + cy + "\" x2 = \"" + (fb.x - 4) + "\" y2 = \"" + cy + "\" stroke = \"" + fb.col + "\" stroke-width = \"2.2\"/>");
			parts.push("<polygon points = \"" + fb.x + "," + cy + " " + (fb.x - 7) + "," + (cy - 4) + " " + (fb.x - 7) + "," + (cy + 4) + "\" fill = \"" + fb.col + "\"/>");
		}
		parts.push("<g class = \"sc_Topo_Room\" style = \"cursor:pointer;\" ondblclick = \"jump_SC_Schematic_To_Floor('" + fb.fl + "')\">"
			+ "<rect x = \"" + fb.x + "\" y = \"" + (Y0 + 458) + "\" width = \"" + fb.w + "\" height = \"78\" rx = \"9\" fill = \"" + fb.bg + "\" stroke = \"" + fb.col + "\" stroke-width = \"1.8\"/>"
			+ "<text x = \"" + (fb.x + fb.w * 0.5) + "\" y = \"" + (Y0 + 480) + "\" text-anchor = \"middle\" font-size = \"11\" font-weight = \"800\" fill = \"#ffffff\">" + escape_HTML_Attribute(fb.t1) + "</text>"
			+ "<text x = \"" + (fb.x + fb.w * 0.5) + "\" y = \"" + (Y0 + 499) + "\" text-anchor = \"middle\" font-size = \"9.6\" font-weight = \"700\" fill = \"" + fb.col + "\">" + escape_HTML_Attribute(fb.t2) + "</text>"
			+ "<text x = \"" + (fb.x + fb.w * 0.5) + "\" y = \"" + (Y0 + 518) + "\" text-anchor = \"middle\" font-size = \"9.2\" fill = \"#cbd5e1\">" + escape_HTML_Attribute(fb.t3) + "</text>"
			+ "</g>");
	}

	// Row 4: Sub-Maze & Mini-Boss Quick Guide Strip
	parts.push("<rect x = \"16\" y = \"" + (Y0 + 566) + "\" width = \"928\" height = \"96\" rx = \"10\" fill = \"rgba(30,41,59,0.72)\" stroke = \"rgba(148,163,184,0.24)\" stroke-width = \"1.1\"/>");
	parts.push("<text x = \"30\" y = \"" + (Y0 + 588) + "\" font-size = \"11\" font-weight = \"800\" fill = \"#fbbf24\">SUB-MAZE &amp; CHROMATIC ROOM NOTES (21 ROOMS × 4 PORTALS = 84 PORTALS)</text>");
	parts.push("<text x = \"30\" y = \"" + (Y0 + 608) + "\" font-size = \"10.2\" fill = \"#e2e8f0\">• Instance Check: Enter East Portal from Dame Calla — room color immediately locks your full portal graph (Red / Green / Blue).</text>");
	parts.push("<text x = \"30\" y = \"" + (Y0 + 626) + "\" font-size = \"10.2\" fill = \"#e2e8f0\">• Sub-Mazes: Swim Maze (underwater gates), Forcefield Maze (color switches), Phase Spider / Shadow ambush rooms &amp; named mini-bosses (+10% XP each).</text>");
	parts.push("<text x = \"30\" y = \"" + (Y0 + 644) + "\" font-size = \"10.2\" fill = \"#94a3b8\">• Death's Door Trinket (2 charges, dropped on exit): Solo uses 1 charge after Leg 1 (1 spare for mistakes); Duo Split needs 0 Dimension Doors!</text>");

	if(sch_Void.over) { parts.push(sch_Void.over); }
	return { width: W, height: H, html: parts.join("") };
}

function get_Quest_Completion_Meta(quest, sol)
{
	const cg = (quest && quest.completion_Graph) ? quest.completion_Graph : null;
	const nodes = (quest && Array.isArray(quest.nodes)) ? quest.nodes : [];
	const obj_Nodes = nodes.filter(n => is_Mandatory_Spine_Node(n));
	const arch_Key = String((cg && cg.archetype) || (obj_Nodes.length >= 2 ? "sequential_chain" : (obj_Nodes.length === 1 ? "boss_kill" : "explore_only")));
	let conf_Key = String((cg && cg.confidence) || "");
	if(!conf_Key)
	{
		if(obj_Nodes.length > 0) { conf_Key = "objective_guided"; }
		else { conf_Key = "explore_only"; }
	}
	if(sol && Array.isArray(sol.steps) && sol.steps.length === 0 && obj_Nodes.length === 0)
	{
		conf_Key = "explore_only";
	}

	const arch_Map = {
		boss_kill:        { icon: "⚔",  label: "Boss Kill" },
		sequential_chain: { icon: "🔗", label: "Multi-Stage" },
		parallel_trials:  { icon: "✦",  label: "Parallel Trials" },
		item_retrieval:   { icon: "🗝", label: "Item Retrieval" },
		slayer_quota:     { icon: "💀", label: "Slayer Quota" },
		wave_arena:       { icon: "🛡", label: "Wave Defense" },
		escort:           { icon: "🗣", label: "Escort / NPC" },
		explore_only:     { icon: "🧭", label: "Explore Map" }
	};
	const conf_Map = {
		verified:         { icon: "✓",  label: "Verified Route",   cls: "is_Verified" },
		objective_guided: { icon: "◎",  label: "Objective-Guided", cls: "is_Guided" },
		explore_only:     { icon: "🗺", label: "Explore Layout",   cls: "is_Explore" }
	};
	const a_Info = arch_Map[arch_Key] || arch_Map.explore_only;
	const c_Info = conf_Map[conf_Key] || conf_Map.explore_only;

	const tip_Lines = [];
	tip_Lines.push("Completion Style: " + a_Info.label + " (" + c_Info.label + ")");
	if(cg && Array.isArray(cg.conditions) && cg.conditions.length > 0)
	{
		tip_Lines.push("");
		tip_Lines.push("Quest Objectives:");
		for(let i = 0; i < cg.conditions.length; i++)
		{
			const c = cg.conditions[i];
			const lbl = _sanitize_Quest_Display_Label(c.label || "Objective");
			const cnt_Bit = (Number(c.count || 0) > 1) ? (" (" + c.count + ")") : "";
			tip_Lines.push((i + 1) + ". " + lbl + cnt_Bit);
		}
	}
	if(cg && cg.mechanics)
	{
		const m = cg.mechanics;
		const m_Bits = [];
		if(Number(m.locked_Doors || 0) > 0)
		{
			const dcs = Array.isArray(m.lock_DCs) && m.lock_DCs.length > 0
				? (" (Open Lock DC " + (m.lock_DCs.length === 1 ? m.lock_DCs[0] : (m.lock_DCs[0] + "–" + m.lock_DCs[m.lock_DCs.length - 1])) + ")")
				: "";
			m_Bits.push(m.locked_Doors + " Locked Door" + (m.locked_Doors > 1 ? "s" : "") + dcs);
		}
		if(Number(m.lever_Gates || 0) > 0) { m_Bits.push(m.lever_Gates + " Lever Gate" + (m.lever_Gates > 1 ? "s" : "")); }
		if(Number(m.encounter_Gates || 0) > 0) { m_Bits.push(m.encounter_Gates + " Encounter Barrier" + (m.encounter_Gates > 1 ? "s" : "")); }
		if(Number(m.secret_Doors || 0) > 0) { m_Bits.push(m.secret_Doors + " Secret Door" + (m.secret_Doors > 1 ? "s" : "")); }
		if(Number(m.trap_Systems || 0) > 0)
		{
			const tt = Array.isArray(m.trap_Types) && m.trap_Types.length > 0 ? (" (" + m.trap_Types.join(", ") + ")") : "";
			m_Bits.push(m.trap_Systems + " Trap System" + (m.trap_Systems > 1 ? "s" : "") + tt);
		}
		if(m_Bits.length > 0)
		{
			tip_Lines.push("");
			tip_Lines.push("Dungeon Mechanics: " + m_Bits.join(" · "));
		}
	}
	if(quest && quest.encounter_Summary && Number(quest.encounter_Summary.total_Mobs || 0) > 0)
	{
		const es = quest.encounter_Summary;
		const loc_Cnt = Number(es.exact_Mobs || 0) + Number(es.room_Mobs || 0) + Number(es.bracket_Mobs || 0);
		const loc_Pct = Math.round((100 * loc_Cnt) / Math.max(1, Number(es.total_Mobs || 1)));
		const p_Bits = [];
		if(Number(es.exact_Mobs || 0) > 0) { p_Bits.push(es.exact_Mobs + " exact"); }
		if(Number(es.room_Mobs || 0) > 0) { p_Bits.push(es.room_Mobs + " room"); }
		if(Number(es.bracket_Mobs || 0) > 0) { p_Bits.push(es.bracket_Mobs + " cluster"); }
		const unloc_Disp = (es.unlocalized_Mobs !== undefined) ? Number(es.unlocalized_Mobs || 0) : Number(es.estimated_Mobs || 0);
		if(unloc_Disp > 0) { p_Bits.push(unloc_Disp + (es.unlocalized_Mobs !== undefined ? " unlocalized" : " est.")); }
		tip_Lines.push("");
		tip_Lines.push("Enemies: " + es.total_Mobs + " across " + (es.pack_Count || 0) + " packs (" + loc_Pct + "% localized" + (p_Bits.length > 0 ? (": " + p_Bits.join(", ")) : "") + ")");
		const tac_Bits = [];
		if(Number(es.turret_Mobs || 0) > 0) { tac_Bits.push(es.turret_Mobs + " stationary ranged (low DA)"); }
		if(Number(es.asleep_Mobs || 0) > 0) { tac_Bits.push(es.asleep_Mobs + " sleeping"); }
		if(Number(es.pack_Link_Mobs || 0) > 0) { tac_Bits.push(es.pack_Link_Mobs + " linked-squad"); }
		if(Number(es.epic_Only_Mobs || 0) > 0) { tac_Bits.push(es.epic_Only_Mobs + " Epic/Leg-only"); }
		if(Number(es.heroic_Only_Mobs || 0) > 0) { tac_Bits.push(es.heroic_Only_Mobs + " Heroic-only"); }
		if(Number(es.hard_Plus_Mobs || 0) + Number(es.elite_Plus_Mobs || 0) > 0) { tac_Bits.push((Number(es.hard_Plus_Mobs || 0) + Number(es.elite_Plus_Mobs || 0)) + " Hard/Elite+"); }
		if(Number(es.wave_Gen_Count || 0) > 0) { tac_Bits.push(es.wave_Gen_Count + " wave spawners"); }
		if(tac_Bits.length > 0) { tip_Lines.push("Tactics: " + tac_Bits.join(" · ")); }
		if(es.da_Disabled) { tip_Lines.push("Dungeon Alert: Disabled"); }
		else if(Array.isArray(es.da_Thresholds) && es.da_Thresholds.length >= 4)
		{
			const t = es.da_Thresholds;
			const fmt_T = (v) => Number(v) >= 500 ? "Off" : String(v);
			tip_Lines.push("Dungeon Alert Thresholds: G " + fmt_T(t[0]) + " / Y " + fmt_T(t[1]) + " / O " + fmt_T(t[2]) + " / R " + fmt_T(t[3]));
		}
		if(Array.isArray(es.top_Species) && es.top_Species.length > 0)
		{
			tip_Lines.push("Main Foes: " + es.top_Species.join(", "));
		}
	}
	return {
		archetype_Key: arch_Key,
		archetype_Icon: a_Info.icon,
		archetype_Label: a_Info.label,
		conf_Key: conf_Key,
		conf_Icon: c_Info.icon,
		conf_Label: c_Info.label,
		conf_Cls: c_Info.cls,
		tooltip_Text: tip_Lines.join("\n")
	};
}

function render_Quest_Interior_Map_View()
{
	if(typeof DDO_QUEST_INTERIOR_DATA === "undefined") { return; }
	const resolved_Key = resolve_Quest_Interior_Key(active_Quest_Interior_Key);
	if(resolved_Key) { active_Quest_Interior_Key = resolved_Key; }
	if(!DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key])
	{
		const keys = get_Available_Quest_Interior_Keys();
		if(keys.length === 0) { return; }
		if(!resolved_Key) { active_Quest_Interior_Key = keys[0]; }
		if(!DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key])
		{
			populate_Quest_Interior_Controls(null);
			const qm_Pre = (typeof get_Quest_Map_Manifest_Entry === "function") ? get_Quest_Map_Manifest_Entry(active_Quest_Interior_Key) : null;
			const sel_Bar_Pre = document.getElementById("hm_Selected_Pin_Bar");
			const opt_Ov_Pre = document.getElementById("qm_Optionals_Overlay");
			const unloc_Ov_Pre = document.getElementById("qm_Unlocalized_Overlay");
			const pit_Btn_Pre = document.getElementById("qm_Pit_Schematic_Btn");
			const back_Btn_Pre = document.getElementById("hm_Floating_Back_Btn");
			const title_Badge_Pre = document.getElementById("hm_Viewport_Title_Badge");
			if(sel_Bar_Pre) { sel_Bar_Pre.style.display = "none"; }
			if(opt_Ov_Pre) { opt_Ov_Pre.style.display = "none"; opt_Ov_Pre.innerHTML = ""; }
			if(unloc_Ov_Pre) { unloc_Ov_Pre.style.display = "none"; unloc_Ov_Pre.innerHTML = ""; }
			sync_Quest_Enemy_View_Toggle_UI(null);
			if(pit_Btn_Pre) { pit_Btn_Pre.style.display = "none"; }
			if(back_Btn_Pre)
			{
				const ret_Pre = _resolve_Quest_Hub_Key(active_Quest_Interior_Return_Hub || (qm_Pre && qm_Pre.parent_Hub) || "Marketplace");
				back_Btn_Pre.textContent = "↑ " + ret_Pre;
				back_Btn_Pre.title = "Go up to containing hub: " + ret_Pre;
			}
			const dur_Badge_Pre = document.getElementById("hm_Viewport_Route_Dur_Badge");
			if(dur_Badge_Pre) { dur_Badge_Pre.style.display = "none"; }
			render_Quest_Live_Stats_Bar(active_Quest_Interior_Key, null);
			if(title_Badge_Pre)
			{
				const lvl_Pre = (qm_Pre && qm_Pre.level) ? (" · L" + qm_Pre.level) : "";
				title_Badge_Pre.innerHTML = escape_HTML_Attribute(active_Quest_Interior_Key) + "<span class = \"hm_Title_Sub\">" + escape_HTML_Attribute(lvl_Pre) + "</span>";
			}
			if(typeof render_Map_Loading_State_SVG === "function")
			{
				render_Map_Loading_State_SVG("Loading " + active_Quest_Interior_Key + "…");
			}
			const loading_Key = active_Quest_Interior_Key;
			if(typeof ensure_Quest_Interior_Loaded === "function")
			{
				ensure_Quest_Interior_Loaded(loading_Key).then(function(loaded)
				{
					if(loaded && active_Hub_Map_View_Layer === "quest" && active_Quest_Interior_Key === loading_Key)
					{
						render_Hub_Map_Tab();
					}
				}).catch(function(err)
				{
					console.warn("Quest map chunk load error:", err);
					if(active_Hub_Map_View_Layer === "quest" && active_Quest_Interior_Key === loading_Key && typeof render_Map_Error_State_SVG === "function")
					{
						render_Map_Error_State_SVG("Could not load " + loading_Key, "Check your connection or click Retry below.");
					}
				});
			}
			return;
		}
	}
	const quest = DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key];
	populate_Quest_Interior_Controls(quest);

	const pit_Btn = document.getElementById("qm_Pit_Schematic_Btn");
	const is_Pit_Schem = quest.schematic_Mode === "pit_vertical";
	const is_SC_Schem = quest.schematic_Mode === "shadow_crypt_chromatic";
	if(pit_Btn)
	{
		if(is_Pit_Schem)
		{
			pit_Btn.style.display = "inline-block";
			pit_Btn.classList.toggle("primary_Action_Btn", quest_Interior_Pit_Schematic_Active);
			pit_Btn.textContent = quest_Interior_Pit_Schematic_Active ? "📐 Vertical Schematic (On)" : "📐 Pit Vertical Schematic";
		}
		else if(is_SC_Schem)
		{
			pit_Btn.style.display = "inline-block";
			pit_Btn.classList.toggle("primary_Action_Btn", quest_Interior_SC_Schematic_Active);
			pit_Btn.textContent = quest_Interior_SC_Schematic_Active ? "📐 Chromatic Topology (On)" : "📐 Chromatic Topology";
		}
		else
		{
			pit_Btn.style.display = "none";
		}
	}
	const puz_Btn = document.getElementById("qm_Open_Puzzle_Solver_Btn");
	if(puz_Btn)
	{
		let has_Puz = (typeof has_Puzzle_Guide_For_Quest === "function") && has_Puzzle_Guide_For_Quest(quest.quest_Name);
		if(!has_Puz && Array.isArray(quest.nodes))
		{
			has_Puz = quest.nodes.some(n => n && (n.type === "puzzle_tile" || n.type === "puzzle_mirror"));
		}
		if(!has_Puz && typeof table_Body_Array !== "undefined")
		{
			const q_Low = String(quest.quest_Name || "").toLowerCase();
			for(let ri = 0; ri < table_Body_Array.length; ri++)
			{
				const r = table_Body_Array[ri];
				if(r && String(r.adventure_Name || "").toLowerCase() === q_Low && Array.isArray(r.quest_Tags) && r.quest_Tags.includes("Puzzle"))
				{
					has_Puz = true; break;
				}
			}
		}
		puz_Btn.style.display = has_Puz ? "inline-block" : "none";
	}

	const opts = get_Quest_Interior_Options_From_UI();
	const sol = solve_Optimal_Quest_Interior_Route(active_Quest_Interior_Key, opts);
	quest_Interior_Last_Solution = sol;
	if(!sol) { return; }

	render_Quest_Interior_Optionals_Menu(quest, sol);
	sync_Quest_Enemy_View_Toggle_UI(quest);
	render_Quest_Unlocalized_Enemies_HUD(quest, sol);
	render_Quest_Live_Stats_Bar(quest.quest_Name, sol);

	const svg_El = document.getElementById("hm_Overlay_SVG");
	const sum_El = document.getElementById("hm_Summary_Bar");
	const leg_El = document.getElementById("hm_Legend_Strip");
	const strip_El = document.getElementById("hm_Route_Order_Strip");
	const sel_Bar = document.getElementById("hm_Selected_Pin_Bar");
	const back_Btn = document.getElementById("hm_Floating_Back_Btn");
	const title_Badge = document.getElementById("hm_Viewport_Title_Badge");
	const dur_Badge = document.getElementById("hm_Viewport_Route_Dur_Badge");
	if(sel_Bar)
	{
		if(typeof active_Map_Hoisted_Table_State !== "undefined" && active_Map_Hoisted_Table_State && active_Map_Hoisted_Table_State.layer === "quest" && typeof render_Active_Hoisted_Table_Panel === "function")
		{
			render_Active_Hoisted_Table_Panel(false);
		}
		else
		{
			sel_Bar.style.display = "none";
		}
	}
	if(back_Btn)
	{
		const ret = active_Quest_Interior_Return_Hub || quest.parent_Hub || "Marketplace";
		back_Btn.textContent = "↑ " + ret;
		back_Btn.title = "Go up to containing hub: " + ret;
	}
	if(title_Badge)
	{
		const lvl_Bit = quest.level ? (" · L" + quest.level) : "";
		const area_Bit = (quest.area_Name && quest.area_Name !== quest.quest_Name) ? (" (" + quest.area_Name + ")") : "";
		title_Badge.innerHTML = escape_HTML_Attribute(quest.quest_Name) + "<span class = \"hm_Title_Sub\">" + escape_HTML_Attribute(lvl_Bit + area_Bit) + "</span>";
	}
	if(dur_Badge)
	{
		const sm_Hud = sol.summary;
		const sk_DD_Cnt = Object.keys(get_Quest_Skipped_DDoors_Map(quest.quest_Name)).length;
		const safe_QK_Dur = escape_HTML_Attribute(quest.quest_Name).replace(/'/g, "\\'");
		const reclaim_Pill = sk_DD_Cnt > 0
			? (" <button type = \"button\" class = \"qm_Mini_Btn\" style = \"margin-left:5px; border-color:#fbbf24; color:#fde68a;\" onclick = \"event.stopPropagation(); clear_Quest_Skipped_DDoors('" + safe_QK_Dur + "')\" title = \"Click to restore all " + sk_DD_Cnt + " disabled Dimension Door step(s)\">↺ Reclaim DDoor (" + sk_DD_Cnt + ")</button>")
			: "";
		if(sm_Hud && sm_Hud.total_Min > 0 && Array.isArray(sol.steps) && sol.steps.length > 0)
		{
			const dur_Tip = "Automated interior route estimate: " + sm_Hud.total_Min.toFixed(2) + " min (" + sm_Hud.total_Dist_M + "m · Run " + sm_Hud.travel_Sec + "s · Interact " + sm_Hud.interact_Sec + "s · Combat " + sm_Hud.combat_Sec + "s)";
			dur_Badge.style.display = "inline-flex";
			dur_Badge.title = dur_Tip;
			dur_Badge.innerHTML = "⏱ Est. Route: <strong>" + sm_Hud.total_Min.toFixed(2) + "m</strong> <span class = \"hm_Title_Sub\">(" + sm_Hud.total_Dist_M + "m)</span>" + reclaim_Pill;
		}
		else if(reclaim_Pill)
		{
			dur_Badge.style.display = "inline-flex";
			dur_Badge.innerHTML = reclaim_Pill;
		}
		else
		{
			dur_Badge.style.display = "none";
		}
	}
	if(!svg_El) { return; }

	// Specialized Multi-Layer Vertical Schematic Mode for The Pit!
	if(is_Pit_Schem && quest_Interior_Pit_Schematic_Active)
	{
		const sch = render_Pit_Vertical_Schematic_SVG(quest, sol);
		svg_El.setAttribute("viewBox", "0 0 " + sch.width + " " + sch.height);
		svg_El.style.aspectRatio = sch.width + " / " + sch.height;
		svg_El.innerHTML = sch.html;
		const sm = sol.summary;
		if(sum_El)
		{
			sum_El.innerHTML = "<span><strong>📐 The Pit — 5-Tier Vertical Elevation Schematic</strong> <span class = \"pl_Sub_Hint\">(5 Elevation Tiers · −155m to −345m · Click any tier to isolate its floor)</span></span>"
				+ "<span>Est. Time: <strong>" + sm.total_Min.toFixed(2) + "m</strong></span>"
				+ "<span>Live Weight: <strong>" + sm.total_Wt.toFixed(2) + "</strong> · <strong>" + sm.est_WT.toFixed(2) + " W/T</strong></span>";
		}
		if(strip_El) { strip_El.style.display = "none"; }
		if(leg_El)
		{
			leg_El.innerHTML = "<span><strong>The Pit Rune Order:</strong> Blue → Furnace 1 · Yellow → Furnace 2 · Red → Furnace 3 · Green → Main Breaker · Bottom Shaft → Optional Avatar of Juiblex</span>";
		}
		if(typeof render_Map_Legend_Dock === "function") { render_Map_Legend_Dock("", null); }
		if(typeof apply_Hub_Map_Zoom_Transform === "function") { apply_Hub_Map_Zoom_Transform(); }
		return;
	}

	// Specialized Interactive Chromatic Topology Map for The Shadow Crypt!
	if(is_SC_Schem && quest_Interior_SC_Schematic_Active)
	{
		const sch = render_Shadow_Crypt_Chromatic_Schematic_SVG(quest, sol);
		svg_El.setAttribute("viewBox", "0 0 " + sch.width + " " + sch.height);
		svg_El.style.aspectRatio = sch.width + " / " + sch.height;
		svg_El.innerHTML = sch.html;
		const sm = sol.summary;
		const act_C = String((sol.active_Variants && sol.active_Variants.shadow_crypt_east_color) || "red");
		const inst_Name = act_C === "green" ? "🟢 Green Instance" : (act_C === "blue" ? "🔵 Blue Instance" : "🔴 Red Instance");
		if(sum_El)
		{
			sum_El.innerHTML = "<span><strong>📐 The Shadow Crypt — Chromatic Topology Map</strong> <span class = \"pl_Sub_Hint\">(" + inst_Name + " · " + (quest_Interior_SC_Mode === "duo" ? "Duo Split" : "Solo · 1× Free Death's Door") + ")</span></span>"
				+ "<span class = \"qm_DDoor_Badge\" title = \"Dame Calla gives Death's Door (2 free Dimension Door charges, quest-only)\">🪞 Death's Door (2 Free)</span>"
				+ "<span>Est. Time: <strong>" + sm.total_Min.toFixed(2) + "m</strong></span>"
				+ "<span>Live Weight: <strong>" + sm.total_Wt.toFixed(2) + "</strong> · <strong>" + sm.est_WT.toFixed(2) + " W/T</strong></span>";
		}
		if(strip_El)
		{
			const exit_M = get_Quest_Exit_Method_Info(quest, sol);
			strip_El.style.display = "flex";
			strip_El.innerHTML = "<strong>" + inst_Name + ":</strong> "
				+ "<span class = \"hm_Route_Chip qm_Route_Chip\"><strong>1.</strong> Talk to Dame Calla (🪞 Death's Door)</span> → "
				+ "<span class = \"hm_Route_Chip qm_Route_Chip\"><strong>2.</strong> Step East → Click Red / Green / Blue above</span> → "
				+ "<span class = \"hm_Route_Chip qm_Route_Chip\"><strong>3.</strong> Collect 8 Gears (2R 2G 2B 2Y)</span> → "
				+ "<span class = \"hm_Route_Chip qm_Route_Chip\"><strong>4.</strong> White Hall (8 Levers) → Calla → Council → Nerezza</span> → "
				+ "<span class = \"hm_Route_Chip qm_Route_Chip is_Recall_Chip\"><strong>" + exit_M.icon + " Exit: " + escape_HTML_Attribute(exit_M.method) + "</strong> <span class = \"pl_Sub_Hint\">→ " + escape_HTML_Attribute(exit_M.hub) + "</span></span>";
		}
		if(leg_El)
		{
			leg_El.innerHTML = "<span><strong>Shadow Crypt Portal Key:</strong> E/W/N/S badges = exact cardinal portal exit per room · Double-click any chamber card to open its 3D floorplan</span>";
		}
		if(typeof render_Map_Legend_Dock === "function") { render_Map_Legend_Dock("", null); }
		if(typeof apply_Hub_Map_Zoom_Transform === "function") { apply_Hub_Map_Zoom_Transform(); }
		return;
	}

	svg_El.setAttribute("viewBox", "0 0 " + quest.width + " " + quest.height);
	svg_El.style.aspectRatio = quest.width + " / " + quest.height;

	// Determine active floor Z range & optional per-floor Z-sliced base image
	let floor_Z_Min = -Infinity;
	let floor_Z_Max = Infinity;
	let active_Floor_Image = quest.image;
	if(opts.floor_Filter !== "all" && Array.isArray(quest.floors))
	{
		const fl = quest.floors.find(f => f.id === opts.floor_Filter);
		if(fl)
		{
			floor_Z_Min = fl.z_Min;
			floor_Z_Max = fl.z_Max;
			if(fl.image) { active_Floor_Image = fl.image; }
		}
	}
	const in_Floor = (z) => (z >= floor_Z_Min && z <= floor_Z_Max);

	const parts = [];
	const qm_Void = (typeof render_Map_Outer_Shadow_Border_SVG === "function") ? render_Map_Outer_Shadow_Border_SVG(quest.width, quest.height, "qm_void", false) : { defs: "", under: "", over: "" };
	parts.push("<defs>"
		+ qm_Void.defs
		+ "<marker id = \"qm_Arrow\" viewBox = \"0 0 10 10\" refX = \"8.2\" refY = \"5\" markerWidth = \"5.6\" markerHeight = \"5.6\" orient = \"auto-start-reverse\">"
		+ "<path d = \"M 0.5 1 L 9.5 5 L 0.5 9 L 2.8 5 z\" fill = \"#38bdf8\" stroke = \"#020617\" stroke-width = \"0.8\" paint-order = \"stroke\"/>"
		+ "</marker>"
		+ "<marker id = \"qm_Wire_Arrow\" viewBox = \"0 0 10 10\" refX = \"8\" refY = \"5\" markerWidth = \"5\" markerHeight = \"5\" orient = \"auto\">"
		+ "<path d = \"M 0 1.5 L 9 5 L 0 8.5 z\" fill = \"#fbbf24\"/>"
		+ "</marker>"
		+ "</defs>");

	// 0. DDO-style black shadowy outer void beyond rendered dungeon bounds (revealed when dragging at 100%+ zoom!)
	if(qm_Void.under) { parts.push(qm_Void.under); }

	// 1. High-Res Orthographic Dungeon Map Base (auto-swaps to Z-sliced floor image when available)
	parts.push("<image class = \"hm_SVG_Base_Image\" href = \"" + escape_HTML_Attribute(active_Floor_Image) + "\" x = \"0\" y = \"0\" width = \"" + quest.width + "\" height = \"" + quest.height + "\" preserveAspectRatio = \"none\"/>");
	if(qm_Void.over) { parts.push(qm_Void.over); }

	// 2. Subtle 3D Multi-Floor Portal Graph (shown ONLY on legacy EnvCell-only quests; omitted when 0.20m 3D NavMesh is active so crisp art + smooth Funnel routes shine!)
	const cell_Map = sol.cell_Map;
	const tp_Edge_Map = build_Quest_Teleport_Edge_Map(quest);
	const has_NavMesh = Boolean(quest.navMesh && Array.isArray(quest.navMesh.polys) && quest.navMesh.polys.length > 0);
	if(!has_NavMesh)
	{
		const mesh_Buckets = new Map(); // "stroke|op" -> string[] of "M x,y L x2,y2"
		const seen_Edges = new Set();
		for(let i = 0; i < quest.cells.length; i++)
		{
			const c = quest.cells[i];
			const c_In = in_Floor(c.z);
			const nbrs = c.nbrs || [];
			for(let k = 0; k < nbrs.length; k++)
			{
				const nb_Id = Number(nbrs[k]);
				if(tp_Edge_Map.has(c.id + "|" + nb_Id) || tp_Edge_Map.has(nb_Id + "|" + c.id)) { continue; }
				const ek = c.id < nb_Id ? (c.id + "|" + nb_Id) : (nb_Id + "|" + c.id);
				if(seen_Edges.has(ek)) { continue; }
				seen_Edges.add(ek);
				const nb = cell_Map.get(nb_Id);
				if(!nb) { continue; }
				const on_F = c_In || in_Floor(nb.z);
				const col = (c.water || nb.water) ? "rgba(56,189,248,0.38)" : ((c.lava || nb.lava) ? "rgba(249,115,22,0.42)" : "rgba(148,163,184,0.22)");
				const op = on_F ? "1" : "0.18";
				const bk = col + "|" + op;
				let arr = mesh_Buckets.get(bk);
				if(!arr) { arr = []; mesh_Buckets.set(bk, arr); }
				arr.push("M " + c.u + "," + c.v + " L " + nb.u + "," + nb.v);
			}
		}
		const mesh_Paths = [];
		mesh_Buckets.forEach((segs, bk) =>
		{
			const sep = bk.indexOf("|");
			const col = bk.slice(0, sep);
			const op = bk.slice(sep + 1);
			mesh_Paths.push("<path d = \"" + segs.join(" ") + "\" fill = \"none\" stroke = \"" + col + "\" stroke-width = \"1.6\" opacity = \"" + op + "\"/>");
		});
		parts.push("<g class = \"qm_Dungeon_Mesh\" pointer-events = \"none\">" + mesh_Paths.join("") + "</g>");
	}

	// 2B. Multi-Chamber Teleport Node Links (styled like Hub Map / Atlas teleport links — dashed glowing curved arcs + transition pills!)
	const tp_Links = Array.isArray(quest.teleport_Links) ? quest.teleport_Links : [];
	const tp_Use_Stats = new Map(); // tp.id -> { fwd: bool, rev: bool, steps: [num] }
	const steps = sol.steps || [];
	for(let s = 0; s < steps.length; s++)
	{
		const pc = steps[s].path_Cells || [];
		for(let k = 0; k < pc.length - 1; k++)
		{
			const rec = tp_Edge_Map.get(pc[k] + "|" + pc[k + 1]);
			if(!rec) { continue; }
			let st_Obj = tp_Use_Stats.get(rec.link.id);
			if(!st_Obj) { st_Obj = { fwd: false, rev: false, steps: [] }; tp_Use_Stats.set(rec.link.id, st_Obj); }
			if(rec.reverse) { st_Obj.rev = true; } else { st_Obj.fwd = true; }
			if(st_Obj.steps.indexOf(steps[s].step_Num) < 0) { st_Obj.steps.push(steps[s].step_Num); }
		}
	}
	function compute_TP_Bezier(tp, extra_Offset = 0)
	{
		const x1 = Number(tp.from_U), y1 = Number(tp.from_V);
		const x2 = Number(tp.to_U),   y2 = Number(tp.to_V);
		const dx = x2 - x1, dy = y2 - y1;
		const len = Math.max(1, Math.hypot(dx, dy));
		const bend = Number(tp.curve_Offset || 0) + extra_Offset;
		const nx = -dy / len, ny = dx / len;
		const cx = (x1 + x2) * 0.5 + nx * bend;
		const cy = (y1 + y2) * 0.5 + ny * bend;
		// Midpoint on quadratic bezier (t=0.5): 0.25*P0 + 0.5*C + 0.25*P1
		const mx = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
		const my = 0.25 * y1 + 0.5 * cy + 0.25 * y2;
		const ang = Math.atan2(y2 - y1, x2 - x1) * (180 / Math.PI);
		return { x1, y1, x2, y2, cx, cy, mx, my, ang, d: "M " + x1.toFixed(1) + "," + y1.toFixed(1) + " Q " + cx.toFixed(1) + "," + cy.toFixed(1) + " " + x2.toFixed(1) + "," + y2.toFixed(1) };
	}

	if(tp_Links.length > 0)
	{
		const tp_Svg = [];
		for(let i = 0; i < tp_Links.length; i++)
		{
			const tp = tp_Links[i];
			const col = tp.color || "#38bdf8";
			const use = tp_Use_Stats.get(tp.id);
			const is_Used = Boolean(use && (use.fwd || use.rev));
			const bz = compute_TP_Bezier(tp, 0);
			const safe_Tp_Id = (typeof escape_JS_Single_Attr === "function") ? escape_JS_Single_Attr(tp.id) : escape_HTML_Attribute(tp.id).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
			const tp_From_C = cell_Map.get(Number(tp.from_Cell));
			const tp_To_C = cell_Map.get(Number(tp.to_Cell));
			const tp_On_Floor = (opts.floor_Filter === "all")
				|| (tp_From_C && in_Floor(tp_From_C.z))
				|| (tp_To_C && in_Floor(tp_To_C.z));
			const op = !tp_On_Floor ? "0.18" : (is_Used ? "0.96" : "0.48");
			const sw = is_Used ? "2.8" : "2.0";

			const tp_Steps_Attr = (use && Array.isArray(use.steps) && use.steps.length > 0)
				? (" data-tp-steps = \"" + use.steps.join(",") + "\"")
				: "";
			tp_Svg.push("<g class = \"qm_TP_Link_Group" + (is_Used ? " is_Active" : " is_Optional") + "\"" + tp_Steps_Attr + " style = \"cursor:pointer;\" ondblclick = \"event.stopPropagation(); jump_To_Quest_Connection_Destination('teleport_link', '" + safe_Tp_Id + "')\" onmouseenter = \"show_Quest_Teleport_Link_Tooltip(event, '" + safe_Tp_Id + "')\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()\">");
			tp_Svg.push("<path d = \"" + bz.d + "\" fill = \"none\" stroke = \"rgba(2,6,23,0.92)\" stroke-width = \"" + (Number(sw) + 3.4) + "\" stroke-linecap = \"round\" opacity = \"" + op + "\"/>");
			tp_Svg.push("<path d = \"" + bz.d + "\" fill = \"none\" stroke = \"" + col + "\" stroke-width = \"" + sw + "\" stroke-dasharray = \"6 4\" stroke-linecap = \"round\" opacity = \"" + op + "\"/>");

			// Endpoint chevrons: 1-way gets destination arrow; bidirectional gets arrows near both chamber portals!
			const draw_TP_Arrow = (t_Param, dir_Sign) =>
			{
				const omt = 1.0 - t_Param;
				const ax = omt * omt * bz.x1 + 2 * omt * t_Param * bz.cx + t_Param * t_Param * bz.x2;
				const ay = omt * omt * bz.y1 + 2 * omt * t_Param * bz.cy + t_Param * t_Param * bz.y2;
				const tx = (2 * omt * (bz.cx - bz.x1) + 2 * t_Param * (bz.x2 - bz.cx)) * dir_Sign;
				const ty = (2 * omt * (bz.cy - bz.y1) + 2 * t_Param * (bz.y2 - bz.cy)) * dir_Sign;
				const a_Deg = Math.atan2(ty, tx) * (180 / Math.PI);
				return "<polygon points = \"5.6,0 -3.4,-3.8 -1.4,0 -3.4,3.8\" fill = \"" + col + "\" stroke = \"#020617\" stroke-width = \"1.0\" opacity = \"" + op + "\" transform = \"translate(" + ax.toFixed(1) + "," + ay.toFixed(1) + ") rotate(" + a_Deg.toFixed(1) + ")\"/>";
			};
			tp_Svg.push(draw_TP_Arrow(0.84, 1));
			if(!tp.one_Way)
			{
				tp_Svg.push(draw_TP_Arrow(0.16, -1));
			}

			// Compact midpoint transition pill badge (e.g. "⚡ Trap ↓", "⚡ Seam ↑", "⇄ Capstone")
			const tag_Txt = String(tp.short_Tag || "Portal");
			const pill_W = Math.max(46, tag_Txt.length * 5.6 + 14);
			const pill_H = 17;
			tp_Svg.push("<g transform = \"translate(" + bz.mx.toFixed(1) + "," + bz.my.toFixed(1) + ")\">"
				+ "<rect x = \"" + (-pill_W * 0.5).toFixed(1) + "\" y = \"" + (-pill_H * 0.5).toFixed(1) + "\" width = \"" + pill_W.toFixed(1) + "\" height = \"" + pill_H + "\" rx = \"8.5\" fill = \"#0b1120\" fill-opacity = \"" + (is_Used ? "0.95" : "0.82") + "\" stroke = \"" + col + "\" stroke-width = \"" + (is_Used ? "1.6" : "1.1") + "\"/>"
				+ "<text x = \"0\" y = \"3.2\" text-anchor = \"middle\" font-size = \"8.2\" font-weight = \"800\" fill = \"" + (is_Used ? "#f8fafc" : "#cbd5e1") + "\">" + escape_HTML_Attribute(tag_Txt) + "</text>"
				+ "</g>");
			tp_Svg.push("</g>");
		}
		parts.push("<g class = \"qm_Teleport_Links_Layer\">" + tp_Svg.join("") + "</g>");
	}

	// 2C. Crucible Maze of Cunning: 9 Dynamic Pivot Door Overlays (K=amber, I=cyan, H=violet)
	if(quest.quest_Name === "The Crucible" && typeof CRUCIBLE_MAZE_PIVOT_DOORS !== "undefined" && Array.isArray(CRUCIBLE_MAZE_PIVOT_DOORS))
	{
		const maze_Floor_OK = (opts.floor_Filter === "all") || in_Floor(-109.0);
		if(maze_Floor_OK)
		{
			const wx_To_U = (wx) => 321.5 + (wx + 60.0) * 2.8836;
			const wy_To_V = (wy) => 422.8 - (wy - 240.0) * 2.8836;
			const d_Cols = { K: "#f59e0b", I: "#38bdf8", H: "#c084fc" };
			const pd_Svg = [];
			for(let di = 0; di < CRUCIBLE_MAZE_PIVOT_DOORS.length; di++)
			{
				const pd = CRUCIBLE_MAZE_PIVOT_DOORS[di];
				const col = d_Cols[pd.valve] || "#94a3b8";
				const px = wx_To_U(pd.pivot[0]), py = wy_To_V(pd.pivot[1]);
				const t0x = wx_To_U(pd.tip0[0]), t0y = wy_To_V(pd.tip0[1]);
				const t1x = wx_To_U(pd.tip1[0]), t1y = wy_To_V(pd.tip1[1]);
				const r = Math.hypot(t0x - px, t0y - py);
				const cross = (t0x - px) * (t1y - py) - (t0y - py) * (t1x - px);
				const sweep = cross >= 0 ? 1 : 0;
				const mx = (t0x + t1x) * 0.5, my = (t0y + t1y) * 0.5;
				pd_Svg.push("<g pointer-events = \"none\" opacity = \"0.85\">"
					+ "<title>" + escape_HTML_Attribute(pd.id + " (Valve " + pd.valve + " pivot door — solid=initial, dashed=toggled)") + "</title>"
					+ "<path d = \"M " + t0x.toFixed(1) + "," + t0y.toFixed(1) + " A " + r.toFixed(1) + "," + r.toFixed(1) + " 0 0," + sweep + " " + t1x.toFixed(1) + "," + t1y.toFixed(1) + "\" fill = \"none\" stroke = \"" + col + "\" stroke-width = \"1.0\" stroke-dasharray = \"2,2\" opacity = \"0.48\"/>"
					+ "<line x1 = \"" + px.toFixed(1) + "\" y1 = \"" + py.toFixed(1) + "\" x2 = \"" + t1x.toFixed(1) + "\" y2 = \"" + t1y.toFixed(1) + "\" stroke = \"" + col + "\" stroke-width = \"1.6\" stroke-dasharray = \"3,2\" opacity = \"0.52\"/>"
					+ "<line x1 = \"" + px.toFixed(1) + "\" y1 = \"" + py.toFixed(1) + "\" x2 = \"" + t0x.toFixed(1) + "\" y2 = \"" + t0y.toFixed(1) + "\" stroke = \"" + col + "\" stroke-width = \"2.8\" stroke-linecap = \"round\"/>"
					+ "<circle cx = \"" + px.toFixed(1) + "\" cy = \"" + py.toFixed(1) + "\" r = \"2.6\" fill = \"#0f172a\" stroke = \"" + col + "\" stroke-width = \"1.5\"/>"
					+ "<text x = \"" + mx.toFixed(1) + "\" y = \"" + (my + 2.5).toFixed(1) + "\" text-anchor = \"middle\" font-size = \"6.8\" font-weight = \"800\" fill = \"" + col + "\" stroke = \"#020617\" stroke-width = \"1.8\" paint-order = \"stroke\">" + escape_HTML_Attribute(pd.id) + "</text>"
					+ "</g>");
			}
			parts.push("<g class = \"qm_Pivot_Doors_Layer\">" + pd_Svg.join("") + "</g>");
		}
	}

	// 3. Dependency Wiring Links (Lever -> Gate, Key -> Locked Door, Crest -> Socket -> Door, Encounter -> Barrier)
	if(opts.show_Wiring)
	{
		const wire_Parts = [];
		const nodes = quest.nodes || [];
		const n_Map = new Map();
		for(let i = 0; i < nodes.length; i++) { n_Map.set(nodes[i].id, nodes[i]); }
		for(let i = 0; i < nodes.length; i++)
		{
			const src = nodes[i];
			const targets = Array.isArray(src.unlocks) ? src.unlocks : [];
			for(let k = 0; k < targets.length; k++)
			{
				const dst = n_Map.get(targets[k]);
				if(!dst) { continue; }
				// Skip redundant cross-chamber wiring arc when explicit Teleport Links already connect chambers!
				if(tp_Links.length > 0 && src.room_Id && dst.room_Id && src.room_Id !== dst.room_Id) { continue; }
				const col = src.type === "key" ? "#fbbf24"
					: (src.type === "lever" ? "#38bdf8"
					: (src.type === "crest" || src.type === "crest_socket" ? "#34d399"
					: (src.type === "encounter" || src.type === "optional" ? "#f87171" : "#c084fc")));
				// Curved arc so wiring lines never obscure corridor route polylines
				const mx = (src.u + dst.u) * 0.5;
				const my = (src.v + dst.v) * 0.5;
				const dx = dst.u - src.u;
				const dy = dst.v - src.v;
				const len = Math.hypot(dx, dy) || 1;
				const bend = Math.min(28, len * 0.18);
				const cx = mx - (dy / len) * bend;
				const cy = my + (dx / len) * bend;
				const wire_On_Floor = (opts.floor_Filter === "all")
					|| (src.z === undefined || in_Floor(src.z))
					|| (dst.z === undefined || in_Floor(dst.z));
				wire_Parts.push("<path class = \"qm_Wire_Arc\" data-src = \"" + escape_HTML_Attribute(src.id) + "\" data-dst = \"" + escape_HTML_Attribute(dst.id) + "\" d = \"M " + src.u + "," + src.v + " Q " + cx.toFixed(1) + "," + cy.toFixed(1) + " " + dst.u + "," + dst.v + "\" fill = \"none\" stroke = \"" + col + "\" stroke-width = \"1.6\" stroke-dasharray = \"4 3\" opacity = \"" + (wire_On_Floor ? "0.62" : "0.14") + "\"/>");
			}
		}
		parts.push("<g class = \"qm_Wiring_Layer\" pointer-events = \"none\">" + wire_Parts.join("") + "</g>");
	}

	// 4. Weighted Optimal In-Quest 3D Route Polylines
	//    - Transit-map side-by-side parallel two-lane offset (apply_Parallel_Lane_Offsets_To_Legs) separates out-and-back / shared hallways cleanly!
	//    - Rendered in REVERSE step order (steps.length - 1 down to 0) so earlier segments sit higher; clicking any overlap cycles to segments underneath!
	const route_Parts = [];
	const build_Ground_Segment_SVG = (seg_Pts, leg_Color, leg_W, leg_Op, on_Floor_Override = null, leg_Dash = "", under_Halo = null) =>
	{
		if(seg_Pts.length < 2) { return ""; }
		const on_Floor_Seg = (typeof on_Floor_Override === "boolean") ? on_Floor_Override : ((opts.floor_Filter === "all") || seg_Pts.some(p => in_Floor(p.z)));
		const eff_Op = on_Floor_Seg ? leg_Op : "0.18";
		const d_Attr = seg_Pts.map((p, idx) => (idx === 0 ? "M " : "L ") + p.u.toFixed(1) + "," + p.v.toFixed(1)).join(" ");
		const dash_Attr = leg_Dash ? (" stroke-dasharray = \"" + leg_Dash + "\"") : "";
		let halo_Out = "";
		if(under_Halo)
		{
			const outer_Col = under_Halo.outer_Color || "rgba(168, 85, 247, 0.30)";
			const inner_Col = under_Halo.inner_Color || "rgba(168, 85, 247, 0.62)";
			halo_Out = "<path class = \"qm_Route_Stealth_Halo\" d = \"" + d_Attr + "\" fill = \"none\" stroke = \"" + outer_Col + "\" stroke-width = \"" + (Number(leg_W) + 9.0).toFixed(1) + "\" stroke-linecap = \"round\" stroke-linejoin = \"round\" opacity = \"" + eff_Op + "\" pointer-events = \"none\"/>"
				+ "<path class = \"qm_Route_Stealth_Halo\" d = \"" + d_Attr + "\" fill = \"none\" stroke = \"" + inner_Col + "\" stroke-width = \"" + (Number(leg_W) + 5.4).toFixed(1) + "\" stroke-linecap = \"round\" stroke-linejoin = \"round\" opacity = \"" + eff_Op + "\" pointer-events = \"none\"/>";
		}
		let seg_Out = halo_Out
			+ "<path class = \"qm_Route_Casing\" d = \"" + d_Attr + "\" fill = \"none\" stroke = \"rgba(2,6,23,0.88)\" stroke-width = \"" + (Number(leg_W) + 2.6) + "\" stroke-linecap = \"round\" stroke-linejoin = \"round\" opacity = \"" + eff_Op + "\" pointer-events = \"none\"/>"
			+ "<path class = \"qm_Route_Line\" d = \"" + d_Attr + "\" fill = \"none\" stroke = \"" + leg_Color + "\" stroke-width = \"" + leg_W + "\"" + dash_Attr + " stroke-linecap = \"round\" stroke-linejoin = \"round\" opacity = \"" + eff_Op + "\" pointer-events = \"none\"/>"
			+ "<path class = \"qm_Route_Hit\" d = \"" + d_Attr + "\" fill = \"none\" stroke = \"transparent\" stroke-width = \"14\" stroke-linecap = \"round\" stroke-linejoin = \"round\" pointer-events = \"stroke\"/>";
		const mid_I = Math.floor(seg_Pts.length / 2);
		const pA = seg_Pts[Math.max(0, mid_I - 1)];
		const pB = seg_Pts[Math.min(seg_Pts.length - 1, mid_I)];
		const seg_Len = Math.hypot(pB.u - pA.u, pB.v - pA.v);
		if(seg_Len >= 10 && on_Floor_Seg)
		{
			const ang = Math.atan2(pB.v - pA.v, pB.u - pA.u) * (180 / Math.PI);
			const mx = (pA.u + pB.u) * 0.5;
			const my = (pA.v + pB.v) * 0.5;
			seg_Out += "<polygon class = \"qm_Route_Arrow\" points = \"4.8,0 -3.2,-3.4 -1.4,0 -3.2,3.4\" fill = \"" + leg_Color + "\" stroke = \"#020617\" stroke-width = \"0.9\" pointer-events = \"none\" transform = \"translate(" + mx.toFixed(1) + "," + my.toFixed(1) + ") rotate(" + ang.toFixed(1) + ")\"/>";
		}
		return seg_Out;
	};
	const build_OffMesh_Link_SVG = (pA, pB, kind, leg_Op) =>
	{
		const on_Floor_L = (opts.floor_Filter === "all") || in_Floor(pA.z) || in_Floor(pB.z);
		const eff_Op = on_Floor_L ? leg_Op : "0.18";
		const col = kind === "jump" ? "#34d399" : (kind === "drop" ? "#f59e0b" : "#22d3ee");
		const glyph = kind === "jump" ? "⬆" : (kind === "drop" ? "⬇" : "↕");
		const mx = (pA.u + pB.u) * 0.5, my = (pA.v + pB.v) * 0.5;
		const dx = pB.u - pA.u, dy = pB.v - pA.v;
		const len = Math.hypot(dx, dy);
		const cx = mx - (len > 1 ? (dy / len) * Math.min(14, len * 0.28) : 0);
		const cy = my + (len > 1 ? (dx / len) * Math.min(14, len * 0.28) : 0);
		const d_Arc = "M " + pA.u.toFixed(1) + "," + pA.v.toFixed(1) + " Q " + cx.toFixed(1) + "," + cy.toFixed(1) + " " + pB.u.toFixed(1) + "," + pB.v.toFixed(1);
		let out = "<path d = \"" + d_Arc + "\" fill = \"none\" stroke = \"rgba(2,6,23,0.9)\" stroke-width = \"5.0\" stroke-linecap = \"round\" opacity = \"" + eff_Op + "\" pointer-events = \"none\"/>"
			+ "<path d = \"" + d_Arc + "\" fill = \"none\" stroke = \"" + col + "\" stroke-width = \"2.4\" stroke-dasharray = \"4 3\" stroke-linecap = \"round\" opacity = \"" + eff_Op + "\" pointer-events = \"none\"/>"
			+ "<path class = \"qm_Route_Hit\" d = \"" + d_Arc + "\" fill = \"none\" stroke = \"transparent\" stroke-width = \"14\" stroke-linecap = \"round\" pointer-events = \"stroke\"/>";
		if(on_Floor_L)
		{
			const bx = 0.25 * pA.u + 0.5 * cx + 0.25 * pB.u;
			const by = 0.25 * pA.v + 0.5 * cy + 0.25 * pB.v;
			const link_Lbl = kind === "jump" ? "Jump Landing" : (kind === "drop" ? "Drop Landing" : "Ladder / Floor Transition");
			out += "<g style = \"cursor:pointer;\" ondblclick = \"event.stopPropagation(); jump_To_Quest_Connection_Destination('offmesh_link', '" + link_Lbl + "', " + Number(pB.u).toFixed(1) + ", " + Number(pB.v).toFixed(1) + ", " + Number(pB.z || 0).toFixed(1) + ")\">"
				+ "<circle cx = \"" + bx.toFixed(1) + "\" cy = \"" + by.toFixed(1) + "\" r = \"6.6\" fill = \"#0f172a\" stroke = \"" + col + "\" stroke-width = \"1.4\"/>"
				+ "<text x = \"" + bx.toFixed(1) + "\" y = \"" + (by + 2.8).toFixed(1) + "\" text-anchor = \"middle\" font-size = \"7.5\" font-weight = \"800\" fill = \"" + col + "\" pointer-events = \"none\">" + glyph + "</text>"
				+ "</g>";
		}
		return out;
	};
	// Pass 1: Decompose every step into ordered ground chunks + off-mesh links so ALL overlapping corridors get smooth side-by-side lane separation!
	const step_Chunks_List = new Array(steps.length);
	const all_Ground_Chunks = [];
	for(let s = 0; s < steps.length; s++)
	{
		const st = steps[s];
		const nav_Pts = Array.isArray(st.nav_Pts) ? st.nav_Pts : [];
		const pc = st.path_Cells || [];
		if(nav_Pts.length < 2 && pc.length < 2) { step_Chunks_List[s] = null; continue; }
		const is_Forced_Leg = Boolean(st.node && st.node._is_Forced_WP);
		const is_Stealth_Viable = Boolean(st.stealth_Info && st.stealth_Info.recommended);
		const is_Stealth_Active = Boolean(is_Stealth_Viable && st.stealth_Info.active);
		const is_Stealth_Preview = Boolean(is_Stealth_Viable && !st.stealth_Info.active);
		const leg_Color = is_Forced_Leg ? "#f472b6" : (is_Stealth_Active ? "#a855f7" : "#38bdf8");
		const leg_Dash = "";
		const under_Halo = (!is_Forced_Leg && is_Stealth_Preview)
			? { outer_Color: "rgba(168, 85, 247, 0.30)", inner_Color: "rgba(168, 85, 247, 0.62)" }
			: null;
		const leg_Op = s === 0 ? "0.96" : "0.88";
		const leg_W = s === 0 ? "3.2" : "2.6";
		const chunks = [];
		const push_Ground = (pts_Arr) =>
		{
			if(pts_Arr.length < 2) { return; }
			const on_F = (opts.floor_Filter === "all") || pts_Arr.some(p => in_Floor(p.z));
			const g_Idx = all_Ground_Chunks.length;
			all_Ground_Chunks.push(pts_Arr);
			chunks.push({ kind: "ground", ground_Idx: g_Idx, on_Floor: on_F });
		};
		if(nav_Pts.length >= 2)
		{
			let cur_Seg = [{ u: nav_Pts[0].u, v: nav_Pts[0].v, z: nav_Pts[0].z }];
			for(let k = 1; k < nav_Pts.length; k++)
			{
				const pA = nav_Pts[k - 1];
				const pB = nav_Pts[k];
				const kind = pB.kind || "walk";
				const floor_Crossed = (opts.floor_Filter !== "all") && (in_Floor(pA.z) !== in_Floor(pB.z));
				if(kind === "tp")
				{
					push_Ground(cur_Seg);
					cur_Seg = [{ u: pB.u, v: pB.v, z: pB.z }];
				}
				else if(kind === "jump" || kind === "drop" || kind === "ladder")
				{
					push_Ground(cur_Seg);
					chunks.push({ kind: "offmesh", pA: pA, pB: pB, off_Kind: kind });
					cur_Seg = [{ u: pB.u, v: pB.v, z: pB.z }];
				}
				else if(floor_Crossed)
				{
					push_Ground(cur_Seg);
					cur_Seg = [{ u: pB.u, v: pB.v, z: pB.z }];
				}
				else
				{
					cur_Seg.push({ u: pB.u, v: pB.v, z: pB.z });
				}
			}
			push_Ground(cur_Seg);
		}
		else
		{
			let cur_Seg = [];
			const first_C = cell_Map.get(pc[0]);
			if(first_C) { cur_Seg.push({ u: first_C.u, v: first_C.v, z: first_C.z }); }
			for(let k = 0; k < pc.length - 1; k++)
			{
				const cA = cell_Map.get(pc[k]);
				const cB = cell_Map.get(pc[k + 1]);
				if(!cA || !cB) { continue; }
				const tp_Rec = tp_Edge_Map.get(pc[k] + "|" + pc[k + 1]);
				const floor_Crossed = (opts.floor_Filter !== "all") && (in_Floor(cA.z) !== in_Floor(cB.z));
				if(tp_Rec || floor_Crossed)
				{
					push_Ground(cur_Seg);
					cur_Seg = [{ u: cB.u, v: cB.v, z: cB.z }];
				}
				else
				{
					cur_Seg.push({ u: cB.u, v: cB.v, z: cB.z });
				}
			}
			push_Ground(cur_Seg);
		}
		step_Chunks_List[s] = { st: st, leg_Color: leg_Color, leg_W: leg_W, leg_Op: leg_Op, leg_Dash: leg_Dash, under_Halo: under_Halo, chunks: chunks };
	}
	const offset_Ground_Polys = (all_Ground_Chunks.length >= 2 && typeof apply_Parallel_Lane_Offsets_To_Legs === "function")
		? apply_Parallel_Lane_Offsets_To_Legs(all_Ground_Chunks, 3.0)
		: all_Ground_Chunks;

	// Sync per-quest segment transparency / cumulative step scrubber state before drawing SVG route legs!
	sync_Quest_Route_Vis_State(quest.quest_Name, steps.length);

	// Pass 2: Render in reverse step order (earlier legs on top) with side-by-side separated lanes + click-to-cycle overlap handling!
	for(let s = steps.length - 1; s >= 0; s--)
	{
		const rec = step_Chunks_List[s];
		if(!rec) { continue; }
		const st = rec.st;
		const leg_Buf = [];
		for(let ci = 0; ci < rec.chunks.length; ci++)
		{
			const ch = rec.chunks[ci];
			if(ch.kind === "ground")
			{
				const pts_Draw = offset_Ground_Polys[ch.ground_Idx] || all_Ground_Chunks[ch.ground_Idx];
				leg_Buf.push(build_Ground_Segment_SVG(pts_Draw, rec.leg_Color, rec.leg_W, rec.leg_Op, ch.on_Floor, rec.leg_Dash || "", rec.under_Halo));
			}
			else
			{
				leg_Buf.push(build_OffMesh_Link_SVG(ch.pA, ch.pB, ch.off_Kind, rec.leg_Op));
			}
		}
		const safe_St_Nid = escape_HTML_Attribute(st.node ? st.node.id : "").replace(/'/g, "\\'");
		const dim_Cls = is_Quest_Route_Step_Dimmed(st.step_Num) ? " is_QM_Leg_Dimmed" : "";
		route_Parts.push("<g class = \"qm_Route_Leg_Group" + dim_Cls + "\" data-step-num = \"" + st.step_Num + "\" style = \"cursor:pointer;\" onclick = \"on_Quest_Route_Leg_Click(event, " + st.step_Num + ")\" oncontextmenu = \"open_Quest_Route_Leg_Context_Menu(event, " + st.step_Num + ")\" onmouseenter = \"show_Quest_Route_Leg_Tooltip(event, " + st.step_Num + "); set_Quest_Map_Route_Focus(" + st.step_Num + ", '" + safe_St_Nid + "', true)\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip(); clear_Quest_Map_Route_Focus()\">" + leg_Buf.join("") + "</g>");
	}
	parts.push("<g class = \"qm_Route_Layer\">" + route_Parts.join("") + "</g>");

	// 4B. Active Dimension Door Shortcut Arcs (glowing violet dashed Bezier jump from departure pin → Quest Entrance!)
	const ddoor_Arc_Parts = [];
	for(let s = 0; s < steps.length; s++)
	{
		const st = steps[s];
		if(!st.used_DDoor) { continue; }
		const c_From = cell_Map.get(Number(st.ddoor_From_Cell));
		const c_To = cell_Map.get(Number(st.ddoor_To_Cell));
		const x1 = (st.ddoor_From_Pt && Number.isFinite(st.ddoor_From_Pt.u)) ? Number(st.ddoor_From_Pt.u) : (c_From ? Number(c_From.u) : NaN);
		const y1 = (st.ddoor_From_Pt && Number.isFinite(st.ddoor_From_Pt.v)) ? Number(st.ddoor_From_Pt.v) : (c_From ? Number(c_From.v) : NaN);
		const x2 = (st.ddoor_To_Pt && Number.isFinite(st.ddoor_To_Pt.u)) ? Number(st.ddoor_To_Pt.u) : (c_To ? Number(c_To.u) : NaN);
		const y2 = (st.ddoor_To_Pt && Number.isFinite(st.ddoor_To_Pt.v)) ? Number(st.ddoor_To_Pt.v) : (c_To ? Number(c_To.v) : NaN);
		if(!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) { continue; }
		const dx = x2 - x1, dy = y2 - y1;
		const len = Math.max(1, Math.hypot(dx, dy));
		const bend = Math.min(72, Math.max(26, len * 0.22));
		const nx = -dy / len, ny = dx / len;
		const cx_B = (x1 + x2) * 0.5 + nx * bend;
		const cy_B = (y1 + y2) * 0.5 + ny * bend;
		const mx = 0.25 * x1 + 0.5 * cx_B + 0.25 * x2;
		const my = 0.25 * y1 + 0.5 * cy_B + 0.25 * y2;
		const d_Path = "M " + x1.toFixed(1) + "," + y1.toFixed(1) + " Q " + cx_B.toFixed(1) + "," + cy_B.toFixed(1) + " " + x2.toFixed(1) + "," + y2.toFixed(1);
		// Arrowhead near entrance end (t = 0.86)
		const tA = 0.86, omt = 1.0 - tA;
		const ax = omt * omt * x1 + 2 * omt * tA * cx_B + tA * tA * x2;
		const ay = omt * omt * y1 + 2 * omt * tA * cy_B + tA * tA * y2;
		const tx = 2 * omt * (cx_B - x1) + 2 * tA * (x2 - cx_B);
		const ty = 2 * omt * (cy_B - y1) + 2 * tA * (y2 - cy_B);
		const a_Deg = Math.atan2(ty, tx) * (180 / Math.PI);
		const pill_Txt = (st.ddoor_Channel === "quest_item" ? "🪞 " : (st.ddoor_Is_Scroll ? "📜 " : "🌀 ")) + "DDoor" + (st.ddoor_Saved_Sec > 0 ? (" (-" + Math.round(st.ddoor_Saved_Sec) + "s)") : "");
		const pill_W = Math.max(58, pill_Txt.length * 5.4 + 12);
		const dd_Dim_Cls = is_Quest_Route_Step_Dimmed(st.step_Num) ? " is_QM_Leg_Dimmed" : "";
		ddoor_Arc_Parts.push("<g class = \"qm_DDoor_Arc_Group" + dd_Dim_Cls + "\" data-step-num = \"" + st.step_Num + "\" style = \"cursor:pointer;\" onclick = \"open_Quest_DDoor_Context_Menu(event, " + st.step_Num + ")\" ondblclick = \"event.stopPropagation(); jump_To_Quest_Connection_Destination('ddoor_step', '" + st.step_Num + "')\" oncontextmenu = \"open_Quest_DDoor_Context_Menu(event, " + st.step_Num + ")\" onmouseenter = \"show_Quest_DDoor_Jump_Tooltip(event, " + st.step_Num + "); set_Quest_Map_Route_Focus(" + st.step_Num + ", '" + escape_HTML_Attribute(st.node.id).replace(/'/g, "\\'") + "', true)\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip(); clear_Quest_Map_Route_Focus()\">"
			+ "<path d = \"" + d_Path + "\" fill = \"none\" stroke = \"transparent\" stroke-width = \"15\" stroke-linecap = \"round\" pointer-events = \"stroke\"/>"
			+ "<path d = \"" + d_Path + "\" fill = \"none\" stroke = \"rgba(2,6,23,0.92)\" stroke-width = \"6.2\" stroke-linecap = \"round\"/>"
			+ "<path d = \"" + d_Path + "\" fill = \"none\" stroke = \"#c084fc\" stroke-width = \"2.8\" stroke-dasharray = \"7 4\" stroke-linecap = \"round\"/>"
			+ "<polygon points = \"6.0,0 -3.6,-4.0 -1.4,0 -3.6,4.0\" fill = \"#e9d5ff\" stroke = \"#020617\" stroke-width = \"1.0\" transform = \"translate(" + ax.toFixed(1) + "," + ay.toFixed(1) + ") rotate(" + a_Deg.toFixed(1) + ")\"/>"
			+ "<g transform = \"translate(" + mx.toFixed(1) + "," + my.toFixed(1) + ")\">"
			+   "<rect x = \"" + (-pill_W * 0.5).toFixed(1) + "\" y = \"-9\" width = \"" + pill_W.toFixed(1) + "\" height = \"18\" rx = \"9\" fill = \"#1e1b4b\" fill-opacity = \"0.95\" stroke = \"#c084fc\" stroke-width = \"1.5\"/>"
			+   "<text x = \"0\" y = \"3.2\" text-anchor = \"middle\" font-size = \"8.2\" font-weight = \"800\" fill = \"#f3e8ff\">" + escape_HTML_Attribute(pill_Txt) + "</text>"
			+ "</g></g>");
	}
	// Render interactive Ghost Reclaim Arcs for any manually disabled Dimension Door steps so they can be restored right on the map!
	const sk_DD_Map_Draw = get_Quest_Skipped_DDoors_Map(quest.quest_Name);
	const sk_DD_Ids_Draw = Object.keys(sk_DD_Map_Draw);
	if(sk_DD_Ids_Draw.length > 0)
	{
		const safe_QK_Ghost = escape_HTML_Attribute(quest.quest_Name).replace(/'/g, "\\'");
		const ent_N = (quest.nodes || []).find(n => n.type === "entrance" || n.type === "start");
		for(let si = 0; si < sk_DD_Ids_Draw.length; si++)
		{
			const nid = sk_DD_Ids_Draw[si];
			const rec = sk_DD_Map_Draw[nid];
			const tgt_N = (quest.nodes || []).concat(Array.isArray(sol.forced_Waypoints) ? sol.forced_Waypoints : []).find(n => n && n.id === nid);
			const x1 = (rec && Number.isFinite(rec.from_U)) ? Number(rec.from_U) : (tgt_N ? Number(tgt_N.u) : NaN);
			const y1 = (rec && Number.isFinite(rec.from_V)) ? Number(rec.from_V) : (tgt_N ? Number(tgt_N.v) : NaN);
			const x2 = (rec && Number.isFinite(rec.to_U)) ? Number(rec.to_U) : (ent_N ? Number(ent_N.u) : NaN);
			const y2 = (rec && Number.isFinite(rec.to_V)) ? Number(rec.to_V) : (ent_N ? Number(ent_N.v) : NaN);
			if(!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) { continue; }
			const dx = x2 - x1, dy = y2 - y1;
			const len = Math.max(1, Math.hypot(dx, dy));
			const bend = Math.min(68, Math.max(24, len * 0.20));
			const cx_B = (x1 + x2) * 0.5 + (-dy / len) * bend;
			const cy_B = (y1 + y2) * 0.5 + (dx / len) * bend;
			const mx = 0.25 * x1 + 0.5 * cx_B + 0.25 * x2;
			const my = 0.25 * y1 + 0.5 * cy_B + 0.25 * y2;
			const d_Path = "M " + x1.toFixed(1) + "," + y1.toFixed(1) + " Q " + cx_B.toFixed(1) + "," + cy_B.toFixed(1) + " " + x2.toFixed(1) + "," + y2.toFixed(1);
			const safe_Nid_G = escape_HTML_Attribute(nid).replace(/'/g, "\\'");
			const lbl_G = (rec && rec.to_Label) ? rec.to_Label : (tgt_N ? _sanitize_Quest_Display_Label(tgt_N.label) : nid);
			const pill_Txt_G = "↺ Reclaim DDoor";
			const pill_W_G = 86;
			ddoor_Arc_Parts.push("<g class = \"qm_DDoor_Arc_Group is_Skipped_Ghost\" style = \"cursor:pointer;\" opacity = \"0.78\" onclick = \"event.stopPropagation(); toggle_Quest_DDoor_Skip('" + safe_QK_Ghost + "', '" + safe_Nid_G + "', false)\" oncontextmenu = \"event.preventDefault(); event.stopPropagation(); toggle_Quest_DDoor_Skip('" + safe_QK_Ghost + "', '" + safe_Nid_G + "', false)\" onmouseenter = \"if(typeof show_Hub_Map_Radial_Tooltip==='function'){show_Hub_Map_Radial_Tooltip(event, '↺ Disabled Dimension Door', 'Skipped shortcut toward: " + escape_HTML_Attribute(lbl_G).replace(/'/g, "\\'") + "', 'Click or right-click to reclaim this Dimension Door step')}\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()\">"
				+ "<path d = \"" + d_Path + "\" fill = \"none\" stroke = \"transparent\" stroke-width = \"15\" stroke-linecap = \"round\" pointer-events = \"stroke\"/>"
				+ "<path d = \"" + d_Path + "\" fill = \"none\" stroke = \"rgba(2,6,23,0.75)\" stroke-width = \"4.6\" stroke-dasharray = \"5 5\" stroke-linecap = \"round\"/>"
				+ "<path d = \"" + d_Path + "\" fill = \"none\" stroke = \"#fbbf24\" stroke-width = \"2.0\" stroke-dasharray = \"5 5\" stroke-linecap = \"round\"/>"
				+ "<g transform = \"translate(" + mx.toFixed(1) + "," + my.toFixed(1) + ")\">"
				+   "<rect x = \"" + (-pill_W_G * 0.5).toFixed(1) + "\" y = \"-9\" width = \"" + pill_W_G + "\" height = \"18\" rx = \"9\" fill = \"#451a03\" fill-opacity = \"0.94\" stroke = \"#fbbf24\" stroke-width = \"1.4\" stroke-dasharray = \"3 2\"/>"
				+   "<text x = \"0\" y = \"3.2\" text-anchor = \"middle\" font-size = \"8.0\" font-weight = \"800\" fill = \"#fde68a\">" + pill_Txt_G + "</text>"
				+ "</g></g>");
		}
	}
	if(ddoor_Arc_Parts.length > 0)
	{
		parts.push("<g class = \"qm_DDoor_Layer\">" + ddoor_Arc_Parts.join("") + "</g>");
	}

	// 4C. Interactive Random Blocking Wall Toggles (e.g., Bastion of Power's 33 randomized corridor barriers!)
	const random_Walls = Array.isArray(quest.random_Walls) ? quest.random_Walls : [];
	if(random_Walls.length > 0)
	{
		const wall_Map = get_Quest_Blocked_Walls_Map(quest.quest_Name);
		const safe_W_QK = (typeof escape_JS_Single_Attr === "function") ? escape_JS_Single_Attr(quest.quest_Name) : escape_HTML_Attribute(quest.quest_Name).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
		const wall_Parts = [];
		for(let wi = 0; wi < random_Walls.length; wi++)
		{
			const w = random_Walls[wi];
			const is_Blk = Boolean(wall_Map[w.id]);
			const w_On_F = (w.z === undefined || w.z === null) ? true : in_Floor(w.z);
			const w_Op = !w_On_F ? "0.18" : (is_Blk ? "1.0" : "0.86");
			const safe_Wid = (typeof escape_JS_Single_Attr === "function") ? escape_JS_Single_Attr(w.id) : escape_HTML_Attribute(w.id).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
			wall_Parts.push("<g class = \"bop_Wall_Toggle" + (is_Blk ? " is_Blocked" : " is_Open") + "\" data-wall-id = \"" + escape_HTML_Attribute(w.id) + "\" transform = \"translate(" + Number(w.u).toFixed(1) + "," + Number(w.v).toFixed(1) + ")\" opacity = \"" + w_Op + "\" onclick = \"event.stopPropagation(); toggle_Quest_Random_Wall('" + safe_W_QK + "', '" + safe_Wid + "')\" onmouseenter = \"show_Quest_Random_Wall_Tooltip(event, '" + safe_Wid + "')\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()\">"
				+ (is_Blk
					? ("<line x1 = \"-14\" y1 = \"0\" x2 = \"14\" y2 = \"0\" stroke = \"#ef4444\" stroke-width = \"5.5\" stroke-linecap = \"round\" opacity = \"0.92\"/>"
						+ "<circle cx = \"0\" cy = \"0\" r = \"10.5\" fill = \"#450a0a\" stroke = \"#f87171\" stroke-width = \"2.2\"/>"
						+ "<text x = \"0\" y = \"3.6\" text-anchor = \"middle\" font-size = \"10\" font-weight = \"900\" fill = \"#fecaca\" pointer-events = \"none\">🚫</text>")
					: ("<circle cx = \"0\" cy = \"0\" r = \"9.2\" fill = \"rgba(15,23,42,0.88)\" stroke = \"#f59e0b\" stroke-width = \"1.5\" stroke-dasharray = \"3 2\"/>"
						+ "<text x = \"0\" y = \"3.4\" text-anchor = \"middle\" font-size = \"9.2\" font-weight = \"800\" fill = \"#fcd34d\" pointer-events = \"none\">🧱</text>"))
				+ "</g>");
		}
		parts.push("<g class = \"qm_Random_Walls_Layer\">" + wall_Parts.join("") + "</g>");
	}

	// 4D. Live Hover Aggro / Uncertainty Ring Overlay (rendered underneath interactive pins)
	parts.push("<g id = \"qm_Hover_Aggro_Overlay\" pointer-events = \"none\"></g>");

	// 5. Interactive Dungeon Nodes (Doors, Portals, Keys, Levers, Crests/Sockets, Objectives, Optionals, Chests, Collectables, Traps, Shrines)
	// Outer <g transform="translate(u,v)"> positions the pin; inner <g class="qm_Node_Pin_Inner"> handles zoom-invariant CSS scaling cleanly!
	const has_Detailed_Enemies = Boolean(quest.enemy_Layer && ((Array.isArray(quest.enemy_Layer.exact) && quest.enemy_Layer.exact.length > 0) || (Array.isArray(quest.enemy_Layer.rooms) && quest.enemy_Layer.rooms.length > 0)));
	const eff_Enemy_Mode = has_Detailed_Enemies ? quest_Interior_Enemy_View_Mode : "packs";
	const node_Parts = [];
	const nodes = (quest.nodes || []).concat(Array.isArray(sol.forced_Waypoints) ? sol.forced_Waypoints : []);
	const non_Door_Coords = new Set();
	for(let i = 0; i < nodes.length; i++)
	{
		if(nodes[i].type !== "door") { non_Door_Coords.add(nodes[i].u + "|" + nodes[i].v); }
	}
	const exit_Method_Info = get_Quest_Exit_Method_Info(quest, sol);
	const last_Step_Node_Id = (steps.length > 0 && steps[steps.length - 1].node) ? steps[steps.length - 1].node.id : "";
	const quest_Node_Counts = {};
	for(let i = 0; i < nodes.length; i++)
	{
		const n = nodes[i];
		if(n.hidden_Pin) { continue; }
		// Skip virtual gate doors that share exact coordinates with an explicit objective/portal node (e.g. Bag Seam gate)
		if(n.type === "door" && Number(n.interact_Sec || 0) === 0 && non_Door_Coords.has(n.u + "|" + n.v)) { continue; }
		const leg_K = (typeof get_Quest_Interior_Node_Legend_Key === "function") ? get_Quest_Interior_Node_Legend_Key(n.type) : String(n.type || "");
		if(leg_K && !n._is_Forced_WP) { quest_Node_Counts[leg_K] = (quest_Node_Counts[leg_K] || 0) + 1; }
		if(!n._is_Forced_WP && typeof should_Show_Quest_Interior_Node === "function" && !should_Show_Quest_Interior_Node(n.type)) { continue; }
		const dec = sol.node_Decisions.get(n.id) || { routed: false, step_Num: 0 };
		// In Enemies Only mode, hide generic non-gatekeeper encounter pack circles so exact pins & room conglomerates shine cleanly
		if(n.type === "encounter" && eff_Enemy_Mode === "enemies" && !dec.step_Num && !(Array.isArray(n.unlocks) && n.unlocks.length > 0)) { continue; }
		const st = get_Quest_Node_Visual_Style(n);
		const on_F = (n.z === undefined || n.z === null) ? true : in_Floor(n.z);
		const is_Entrance_Pin = (n.type === "entrance" || n.type === "start");
		const is_Exit_Door_Pin = (n.type === "exit_door" || n.type === "end_exit" || n.type === "recall");
		const is_Final_Recall_Pin = Boolean(!is_Exit_Door_Pin && !is_Entrance_Pin && last_Step_Node_Id && n.id === last_Step_Node_Id);
		const is_Gatekeeper_Pack = (n.type === "encounter" && (dec.step_Num > 0 || (Array.isArray(n.unlocks) && n.unlocks.length > 0)));
		const base_Op = !on_F ? 0.24 : (dec.routed || is_Entrance_Pin || n._is_Forced_WP ? 1.0 : (is_Exit_Door_Pin ? 0.92 : (n.type === "portal" ? 0.82 : (n.type === "landmark" ? 0.66 : 0.52))));
		const op = (n.type === "encounter" && eff_Enemy_Mode === "both" && !is_Gatekeeper_Pack) ? (base_Op * 0.56).toFixed(2) : base_Op.toFixed(2);
		const safe_Id = (typeof escape_JS_Single_Attr === "function") ? escape_JS_Single_Attr(n.id) : escape_HTML_Attribute(n.id).replace(/\\/g, "\\\\").replace(/'/g, "\\'");

		const safe_Quest_Key = (typeof escape_JS_Single_Attr === "function") ? escape_JS_Single_Attr(quest.quest_Name) : escape_HTML_Attribute(quest.quest_Name).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
		const chest_Ov_Mode = (n.type === "chest") ? get_Quest_Chest_Override_Mode(quest.quest_Name, n.id) : "auto";
		const opt_Click_Attr = (n.type === "optional")
			? (" onclick = \"on_Quest_Map_Optional_Node_Click(event, '" + safe_Quest_Key + "', '" + safe_Id + "')\"")
			: (n.type === "chest"
				? (" onclick = \"on_Quest_Map_Chest_Node_Click(event, '" + safe_Quest_Key + "', '" + safe_Id + "')\"")
				: (n._is_Forced_WP ? (" onclick = \"open_Quest_Map_Node_Context_Menu(event, '" + safe_Id + "')\"") : ""));
		const exit_Tgt_N = resolve_Quest_Node_Exit_Target(quest, n);
		let dbl_Attr = "";
		if(exit_Tgt_N)
		{
			dbl_Attr = " ondblclick = \"event.stopPropagation(); exit_Quest_Interior_Via_Node('" + safe_Id + "')\"";
		}
		else if(n.type === "portal")
		{
			dbl_Attr = " ondblclick = \"event.stopPropagation(); jump_To_Quest_Connection_Destination('portal_node', '" + safe_Id + "')\"";
		}
		else if(!on_F && Number.isFinite(Number(n.z)))
		{
			dbl_Attr = " ondblclick = \"event.stopPropagation(); jump_To_Quest_Connection_Destination('node_floor', '" + escape_HTML_Attribute(_sanitize_Quest_Display_Label(n.label)).replace(/'/g, "\\'") + "', " + Number(n.u).toFixed(1) + ", " + Number(n.v).toFixed(1) + ", " + Number(n.z).toFixed(1) + ")\"";
		}

		let g = "<g class = \"qm_Node_Pos\" data-node-id = \"" + escape_HTML_Attribute(n.id) + "\" transform = \"translate(" + n.u + "," + n.v + ")\">"
			+ "<g class = \"qm_Node_Pin_Inner" + (dec.routed ? " is_Routed" : " is_Skipped") + (is_Entrance_Pin ? " is_Entrance_Hero" : "") + (n._is_Forced_WP ? " is_Forced_WP_Pin" : "") + (n.type === "optional" ? " is_Editable_Opt" : "") + (n.type === "portal" ? " is_Portal_Pin" : "") + (exit_Tgt_N ? " is_Exit_Node" : "") + "\" opacity = \"" + op + "\" style = \"cursor:pointer;\""
			+ opt_Click_Attr
			+ dbl_Attr
			+ " oncontextmenu = \"open_Quest_Map_Node_Context_Menu(event, '" + safe_Id + "')\""
			+ " onmouseenter = \"show_Quest_Interior_Node_Tooltip(event, '" + safe_Id + "')\""
			+ " onmousemove = \"move_Hub_Map_Tooltip(event)\""
			+ " onmouseleave = \"hide_Hub_Map_Tooltip(); clear_Quest_Map_Route_Focus()\">";

		if(is_Entrance_Pin)
		{
			// Prominent glowing emerald arched doorway icon with inward arrow + crisp START pill (no circled "IN" text!)
			g += "<circle class = \"qm_Entrance_Halo\" cx = \"0\" cy = \"0\" r = \"" + (st.r + 6.5).toFixed(1) + "\" fill = \"rgba(34,197,94,0.22)\" stroke = \"#4ade80\" stroke-width = \"1.6\" stroke-dasharray = \"4 2.5\"/>"
				+ "<circle cx = \"0\" cy = \"0\" r = \"" + (st.r + 2.0).toFixed(1) + "\" fill = \"#052e16\" stroke = \"#86efac\" stroke-width = \"2.2\"/>"
				+ "<circle cx = \"0\" cy = \"0\" r = \"" + (st.r - 0.5).toFixed(1) + "\" fill = \"#16a34a\" stroke = \"#ffffff\" stroke-width = \"1.4\"/>"
				+ "<path d = \"M -4.2,5.4 L -4.2,-2.2 A 4.2,4.2 0 0,1 4.2,-2.2 L 4.2,5.4\" fill = \"none\" stroke = \"#ecfdf5\" stroke-width = \"1.7\" stroke-linecap = \"round\" pointer-events = \"none\"/>"
				+ "<path d = \"M -7.4,1.2 L 0.8,1.2 M -1.6,-1.6 L 1.2,1.2 L -1.6,4.0\" fill = \"none\" stroke = \"#fef08a\" stroke-width = \"1.8\" stroke-linecap = \"round\" stroke-linejoin = \"round\" pointer-events = \"none\"/>"
				+ "<rect x = \"-22\" y = \"" + (st.r + 5.2).toFixed(1) + "\" width = \"44\" height = \"13\" rx = \"6.5\" fill = \"#052e16\" fill-opacity = \"0.95\" stroke = \"#4ade80\" stroke-width = \"1.2\" pointer-events = \"none\"/>"
				+ "<text x = \"0\" y = \"" + (st.r + 14.2).toFixed(1) + "\" text-anchor = \"middle\" font-size = \"7.6\" font-weight = \"900\" letter-spacing = \"0.6\" fill = \"#bbf7d0\" pointer-events = \"none\">START</text>";
		}
		else if(is_Exit_Door_Pin)
		{
			// Crisp exit doorway icon with outward arrow + explicit EXIT method tag (no circled "OUT" text!)
			const exit_Tag = (n.type === "exit_door") ? "EXIT · DOOR" : exit_Method_Info.short_Tag;
			const tag_W = Math.max(46, exit_Tag.length * 4.8 + 12);
			const is_Overlap_Start = Array.isArray(quest.nodes) && quest.nodes.some(sn => sn && (sn.type === "entrance" || sn.type === "start") && Math.hypot(sn.u - n.u, sn.v - n.v) < 18);
			const badge_Y = is_Overlap_Start ? (-(st.r + 18.2)) : (st.r + 4.8);
			g += "<circle cx = \"0\" cy = \"0\" r = \"" + (st.r + 2.0).toFixed(1) + "\" fill = \"#042f2e\" stroke = \"#2dd4bf\" stroke-width = \"1.8\"/>"
				+ "<circle cx = \"0\" cy = \"0\" r = \"" + (st.r - 0.5).toFixed(1) + "\" fill = \"#0f766e\" stroke = \"#ccfbf1\" stroke-width = \"1.3\"/>"
				+ "<path d = \"M -4.2,5.0 L -4.2,-2.2 A 4.2,4.2 0 0,1 4.2,-2.2 L 4.2,5.0\" fill = \"none\" stroke = \"#f0fdfa\" stroke-width = \"1.6\" stroke-linecap = \"round\" pointer-events = \"none\"/>"
				+ "<path d = \"M -0.8,1.0 L 6.8,1.0 M 4.2,-1.7 L 7.0,1.0 L 4.2,3.7\" fill = \"none\" stroke = \"#fde047\" stroke-width = \"1.8\" stroke-linecap = \"round\" stroke-linejoin = \"round\" pointer-events = \"none\"/>"
				+ "<rect x = \"" + (-tag_W * 0.5).toFixed(1) + "\" y = \"" + badge_Y.toFixed(1) + "\" width = \"" + tag_W.toFixed(1) + "\" height = \"12.5\" rx = \"6.2\" fill = \"#042f2e\" fill-opacity = \"0.95\" stroke = \"#2dd4bf\" stroke-width = \"1.1\" pointer-events = \"none\"/>"
				+ "<text x = \"0\" y = \"" + (badge_Y + 8.8).toFixed(1) + "\" text-anchor = \"middle\" font-size = \"7.0\" font-weight = \"900\" letter-spacing = \"0.4\" fill = \"#99f6e4\" pointer-events = \"none\">" + escape_HTML_Attribute(exit_Tag) + "</text>";
		}
		else if(n.type === "door")
		{
			const r = st.r;
			g += "<rect x = \"" + (-r) + "\" y = \"" + (-r) + "\" width = \"" + (r * 2) + "\" height = \"" + (r * 2) + "\" rx = \"3\" fill = \"" + st.fill + "\" stroke = \"" + (dec.routed ? "#ffffff" : "#475569") + "\" stroke-width = \"1.6\"/>";
		}
		else if(n.type === "portal")
		{
			// Concentric teleport portal ring marker matching Hub Map teleporter icons!
			g += "<circle cx = \"0\" cy = \"0\" r = \"" + (st.r + 3.0).toFixed(1) + "\" fill = \"" + st.fill + "\" fill-opacity = \"0.22\" stroke = \"" + st.fill + "\" stroke-width = \"1.2\" stroke-dasharray = \"3 2\"/>"
				+ "<circle cx = \"0\" cy = \"0\" r = \"" + st.r + "\" fill = \"#0f172a\" stroke = \"" + st.fill + "\" stroke-width = \"2.2\"/>"
				+ "<circle cx = \"0\" cy = \"0\" r = \"" + (st.r * 0.62).toFixed(1) + "\" fill = \"" + st.fill + "\"/>";
		}
		else
		{
			const is_Est_Enc = (n.type === "encounter" && n.precision === "estimated");
			const stroke_Col = n._is_Forced_WP ? "#fdf2f8" : (chest_Ov_Mode === "include" ? "#34d399" : (chest_Ov_Mode === "skip" ? "#f87171" : ((n.type === "encounter" && n.boss) ? "#fef08a" : (dec.routed ? "#ffffff" : "#64748b"))));
			const dash_Attr = is_Est_Enc ? " stroke-dasharray = \"3 2\"" : "";
			if(chest_Ov_Mode === "include")
			{
				g += "<circle cx = \"0\" cy = \"0\" r = \"" + (st.r + 3.4).toFixed(1) + "\" fill = \"rgba(16,185,129,0.22)\" stroke = \"#34d399\" stroke-width = \"1.5\" pointer-events = \"none\"/>";
			}
			g += "<circle cx = \"0\" cy = \"0\" r = \"" + st.r + "\" fill = \"" + st.fill + "\" stroke = \"" + stroke_Col + "\" stroke-width = \"" + (dec.routed || n._is_Forced_WP || chest_Ov_Mode !== "auto" || (n.type === "encounter" && n.boss) ? "2" : "1.3") + "\"" + dash_Attr + "/>";
		}
		if(st.glyph)
		{
			const fs = st.glyph.length > 1 ? "7.4" : (n.type === "portal" ? "8.5" : "9.5");
			g += "<text x = \"0\" y = \"3.2\" text-anchor = \"middle\" font-size = \"" + fs + "\" font-weight = \"800\" fill = \"" + (n._is_Forced_WP ? "#ffffff" : "#0f172a") + "\" pointer-events = \"none\">" + escape_HTML_Attribute(st.glyph) + "</text>";
		}
		if(is_Final_Recall_Pin)
		{
			const ex_W = Math.max(54, exit_Method_Info.short_Tag.length * 4.9 + 14);
			g += "<rect x = \"" + (-ex_W * 0.5).toFixed(1) + "\" y = \"" + (st.r + 4.4).toFixed(1) + "\" width = \"" + ex_W.toFixed(1) + "\" height = \"12.5\" rx = \"6.2\" fill = \"#042f2e\" fill-opacity = \"0.94\" stroke = \"#34d399\" stroke-width = \"1.1\" pointer-events = \"none\"/>"
				+ "<text x = \"0\" y = \"" + (st.r + 13.2).toFixed(1) + "\" text-anchor = \"middle\" font-size = \"7.0\" font-weight = \"900\" letter-spacing = \"0.4\" fill = \"#a7f3d0\" pointer-events = \"none\">" + escape_HTML_Attribute(exit_Method_Info.short_Tag) + "</text>";
		}

		if(dec.step_Num > 0)
		{
			g += "<circle cx = \"" + (st.r * 0.88).toFixed(1) + "\" cy = \"" + (-st.r * 0.88).toFixed(1) + "\" r = \"7.2\" fill = \"#0f172a\" stroke = \"" + (n._is_Forced_WP ? "#f472b6" : "#38bdf8") + "\" stroke-width = \"1.5\"/>"
				+ "<text x = \"" + (st.r * 0.88).toFixed(1) + "\" y = \"" + (-st.r * 0.88 + 2.7).toFixed(1) + "\" text-anchor = \"middle\" font-size = \"7.8\" font-weight = \"800\" fill = \"#f8fafc\" pointer-events = \"none\">" + dec.step_Num + "</text>";
		}
		else if(!dec.routed && (n.type === "optional" || n.type === "chest" || n.type === "collectable"))
		{
			g += "<line x1 = \"-5\" y1 = \"-5\" x2 = \"5\" y2 = \"5\" stroke = \"#ef4444\" stroke-width = \"2\" opacity = \"0.9\"/>"
				+ "<line x1 = \"5\" y1 = \"-5\" x2 = \"-5\" y2 = \"5\" stroke = \"#ef4444\" stroke-width = \"2\" opacity = \"0.9\"/>";
		}
		g += "</g></g>";
		node_Parts.push(g);
	}
	parts.push("<g class = \"qm_Nodes_Layer\">" + node_Parts.join("") + "</g>");

	// 5B. Detailed 3-Tier Enemy Layer (Tier 2 Room Conglomerates + Tier 1 Individual Exact Monster & Boss Pins)
	const show_Enc_Layer = (typeof should_Show_Quest_Interior_Node !== "function") || should_Show_Quest_Interior_Node("encounter");
	if(has_Detailed_Enemies && eff_Enemy_Mode !== "packs" && show_Enc_Layer)
	{
		const el = quest.enemy_Layer;
		const det_Parts = [];
		const room_Arr = Array.isArray(el.rooms) ? el.rooms : [];
		const exact_Arr = Array.isArray(el.exact) ? el.exact : [];

		// Tier 2: Room / shared-generator conglomerates with soft uncertainty ring + compact roster badge
		for(let ri = 0; ri < room_Arr.length; ri++)
		{
			const rm = room_Arr[ri];
			const on_F = (rm.z === undefined || rm.z === null) ? true : in_Floor(rm.z);
			const rm_Eng = (sol.engagement_Summary && sol.engagement_Summary.room_By_Id) ? sol.engagement_Summary.room_By_Id.get(rm.id) : null;
			const is_Hot = Boolean(rm_Eng && rm_Eng.prob >= 0.35);
			const rm_Op = !on_F ? "0.18" : (is_Hot ? "0.98" : "0.78");
			const safe_Rid = (typeof escape_JS_Single_Attr === "function") ? escape_JS_Single_Attr(rm.id) : escape_HTML_Attribute(rm.id).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
			if(on_F)
			{
				const px_Per_M = get_Quest_Local_Px_Per_M(quest, rm.z);
				const u_Rad_Px = Math.min(72, Math.max(12, Number(rm.rad || 13) * px_Per_M));
				det_Parts.push("<circle cx = \"" + Number(rm.u).toFixed(1) + "\" cy = \"" + Number(rm.v).toFixed(1) + "\" r = \"" + u_Rad_Px.toFixed(1) + "\" fill = \"" + (is_Hot ? "rgba(245,158,11,0.08)" : "rgba(245,158,11,0.04)") + "\" stroke = \"rgba(245,158,11," + (is_Hot ? "0.45" : "0.26") + ")\" stroke-width = \"1.2\" stroke-dasharray = \"4 3\" pointer-events = \"none\"/>");
			}
			const raw_Lbl = _sanitize_Quest_Display_Label(rm.lbl || (rm.cnt + " Enemies"));
			const short_Lbl = raw_Lbl.length > 26 ? (raw_Lbl.slice(0, 25) + "…") : raw_Lbl;
			const pill_Txt = (rm.b ? "☠ " : "⚔ ") + rm.cnt + " · " + short_Lbl;
			const pill_W = Math.max(54, Math.min(168, pill_Txt.length * 4.5 + 14));
			const stroke_Col = rm.b ? "#fef08a" : (is_Hot ? "#fb923c" : "#f59e0b");
			const fill_Col = rm.b ? "rgba(127,29,29,0.92)" : "rgba(69,26,3,0.90)";
			det_Parts.push("<g class = \"qm_Room_Cong_Pos\" transform = \"translate(" + Number(rm.u).toFixed(1) + "," + Number(rm.v).toFixed(1) + ")\">"
				+ "<g class = \"qm_Room_Cong_Inner\" opacity = \"" + rm_Op + "\" style = \"cursor:pointer;\" onmouseenter = \"show_Quest_Room_Enemy_Tooltip(event, '" + safe_Rid + "')\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip(); hide_Quest_Hover_Aggro_Ring()\">"
				+   "<rect x = \"" + (-pill_W * 0.5).toFixed(1) + "\" y = \"-8.5\" width = \"" + pill_W.toFixed(1) + "\" height = \"17\" rx = \"8.5\" fill = \"" + fill_Col + "\" stroke = \"" + stroke_Col + "\" stroke-width = \"" + (is_Hot ? "1.6" : "1.2") + "\" stroke-dasharray = \"4 2\"/>"
				+   "<text x = \"0\" y = \"3.0\" text-anchor = \"middle\" font-size = \"7.6\" font-weight = \"800\" fill = \"#fef3c7\" pointer-events = \"none\">" + escape_HTML_Attribute(pill_Txt) + "</text>"
				+ "</g></g>");
		}

		// Tier 1: Individual exact-localized enemy & boss pins at true unclamped coordinates
		// Apply tiny deterministic micro-fanout (5.5px) ONLY when two exact pins overlap < 3.5px on the same floor
		const placed_Exact = [];
		for(let ei = 0; ei < exact_Arr.length; ei++)
		{
			const ex = exact_Arr[ei];
			let pu = Number(ex.u), pv = Number(ex.v);
			let overlap_Idx = 0;
			for(let pi = 0; pi < placed_Exact.length; pi++)
			{
				const pe = placed_Exact[pi];
				if(Math.abs(pe.z - Number(ex.z || 0)) <= 4.5 && Math.hypot(pe.u - pu, pe.v - pv) < 3.5)
				{
					overlap_Idx++;
				}
			}
			placed_Exact.push({ u: pu, v: pv, z: Number(ex.z || 0) });
			if(overlap_Idx > 0)
			{
				const ang = ((overlap_Idx - 1) * 137.5) * (Math.PI / 180);
				const dist = 5.5 + Math.floor((overlap_Idx - 1) / 6) * 4.5;
				pu += Math.cos(ang) * dist;
				pv += Math.sin(ang) * dist;
			}
			const on_F = (ex.z === undefined || ex.z === null) ? true : in_Floor(ex.z);
			const ex_Eng = (sol.engagement_Summary && sol.engagement_Summary.exact_By_Id) ? sol.engagement_Summary.exact_By_Id.get(ex.id) : null;
			const is_Hot = Boolean(ex_Eng && ex_Eng.prob >= 0.50);
			const ex_Op = !on_F ? "0.20" : (ex.b || is_Hot ? "1.0" : "0.86");
			const safe_Eid = (typeof escape_JS_Single_Attr === "function") ? escape_JS_Single_Attr(ex.id) : escape_HTML_Attribute(ex.id).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
			const p = ex.p || {};
			const is_Boss = Boolean(ex.b);
			const is_Amb = Boolean(ex.am || Number(p.er) === -1);
			const is_Turret = Boolean(p.tu);
			const is_Asleep = Boolean(p.sl);
			const has_Special_Sense = Boolean(p.av || p.ts);

			let pin_Body = "";
			if(is_Boss)
			{
				pin_Body = "<circle cx = \"0\" cy = \"0\" r = \"9.0\" fill = \"rgba(220,38,38,0.24)\" stroke = \"#fef08a\" stroke-width = \"1.1\" pointer-events = \"none\"/>"
					+ "<circle cx = \"0\" cy = \"0\" r = \"6.8\" fill = \"#b91c1c\" stroke = \"#fef08a\" stroke-width = \"1.8\"/>"
					+ "<text x = \"0\" y = \"2.8\" text-anchor = \"middle\" font-size = \"8.0\" font-weight = \"900\" fill = \"#fef9c3\" pointer-events = \"none\">☠</text>";
			}
			else if(is_Amb)
			{
				pin_Body = "<polygon points = \"0,-6.4 6.0,4.8 -6.0,4.8\" fill = \"#ea580c\" stroke = \"" + (is_Hot ? "#ffffff" : "#fed7aa") + "\" stroke-width = \"1.4\"/>"
					+ "<text x = \"0\" y = \"3.2\" text-anchor = \"middle\" font-size = \"7.2\" font-weight = \"900\" fill = \"#fff7ed\" pointer-events = \"none\">!</text>";
			}
			else if(is_Turret)
			{
				pin_Body = "<circle cx = \"0\" cy = \"0\" r = \"5.8\" fill = \"rgba(34,211,238,0.22)\" stroke = \"#22d3ee\" stroke-width = \"1.1\" pointer-events = \"none\"/>"
					+ "<circle cx = \"0\" cy = \"0\" r = \"4.1\" fill = \"#dc2626\" stroke = \"#cffafe\" stroke-width = \"1.3\"/>";
			}
			else if(is_Asleep)
			{
				pin_Body = "<circle cx = \"0\" cy = \"0\" r = \"5.0\" fill = \"#312e81\" stroke = \"#a78bfa\" stroke-width = \"1.4\"/>"
					+ "<text x = \"0\" y = \"2.2\" text-anchor = \"middle\" font-size = \"6.4\" font-weight = \"800\" fill = \"#e0e7ff\" pointer-events = \"none\">z</text>";
			}
			else
			{
				const s_Col = has_Special_Sense ? "#fde047" : (is_Hot ? "#ffffff" : "#fecaca");
				pin_Body = "<circle cx = \"0\" cy = \"0\" r = \"4.5\" fill = \"" + (is_Hot ? "#ef4444" : "#b91c1c") + "\" stroke = \"" + s_Col + "\" stroke-width = \"" + (has_Special_Sense || is_Hot ? "1.6" : "1.2") + "\"/>";
			}

			det_Parts.push("<g class = \"qm_Enemy_Pin_Pos\" transform = \"translate(" + pu.toFixed(1) + "," + pv.toFixed(1) + ")\">"
				+ "<g class = \"qm_Enemy_Pin_Inner\" opacity = \"" + ex_Op + "\" style = \"cursor:pointer;\" onmouseenter = \"show_Quest_Exact_Enemy_Tooltip(event, '" + safe_Eid + "')\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip(); hide_Quest_Hover_Aggro_Ring()\">"
				+ pin_Body
				+ "</g></g>");
		}
		parts.push("<g class = \"qm_Detailed_Enemies_Layer\">" + det_Parts.join("") + "</g>");
	}

	// Optional Toggleable Side-by-Side Compass Rose & True-Metric Scale Bar Overlay on Quest Interior Maps
	if(typeof render_Map_Compass_Scale_Overlay_SVG === "function")
	{
		let q_M_Per_Px = 0.25;
		if(Number(quest.px_Per_M || 0) > 0.05) { q_M_Per_Px = 1.0 / Number(quest.px_Per_M); }
		else if(Array.isArray(quest.cells) && quest.cells.length >= 2)
		{
			const c0 = quest.cells[0];
			for(let ci = 1; ci < quest.cells.length; ci++)
			{
				const c1 = quest.cells[ci];
				const d_UV = Math.hypot(Number(c1.u) - Number(c0.u), Number(c1.v) - Number(c0.v));
				const d_XY = Math.hypot(Number(c1.x) - Number(c0.x), Number(c1.y) - Number(c0.y));
				if(d_UV >= 25 && d_XY >= 5) { q_M_Per_Px = d_XY / d_UV; break; }
			}
		}
		const is_Dark_Q = Boolean(document.body && document.body.classList.contains("dark_Mode"));
		const q_Hud = render_Map_Compass_Scale_Overlay_SVG(quest.width || 1000, quest.height || 750, q_M_Per_Px, is_Dark_Q);
		if(q_Hud) { parts.push(q_Hud); }
	}

	svg_El.innerHTML = parts.join("");
	svg_El.oncontextmenu = function(ev) { open_Quest_Map_Point_Context_Menu(ev); };
	if(typeof apply_Hub_Map_Zoom_Transform === "function") { apply_Hub_Map_Zoom_Transform(); }
	if(typeof render_Map_Legend_Dock === "function") { render_Map_Legend_Dock("quest", quest_Node_Counts); }

	// 6. Summary Bar + Completion Badges + Step-by-Step Itinerary Strip + Legend
	const sm = sol.summary;
	const comp_Meta = get_Quest_Completion_Meta(quest, sol);
	const comp_Tip = escape_HTML_Attribute(comp_Meta.tooltip_Text);
	const badges_HTML = "<span class = \"qm_Archetype_Pill\" title = \"" + comp_Tip + "\">" + comp_Meta.archetype_Icon + " " + escape_HTML_Attribute(comp_Meta.archetype_Label) + "</span>"
		+ "<span class = \"qm_Conf_Pill " + comp_Meta.conf_Cls + "\" title = \"" + comp_Tip + "\">" + comp_Meta.conf_Icon + " " + escape_HTML_Attribute(comp_Meta.conf_Label) + "</span>";
	const sub_Meta_Txt = (quest.multi_Chamber_Mode === "hub_spoke")
		? (quest.area_Name + " · " + (Array.isArray(quest.floors) ? quest.floors.length : 6) + " Portal-Linked Chambers")
		: (quest.area_Name + " · " + quest.z_Min + "m.." + quest.z_Max + "m");
	if(sum_El)
	{
		const mode_Lbl = opts.route_Mode === "speedrun" ? "Speedrun (Objectives Only)" : (opts.route_Mode === "full" ? "Full Clear (All)" : ("Auto Optimal (ΔW/T ≥ " + sol.wt_Threshold.toFixed(2) + ")"));
		let dd_Badge = "";
		if(sm.ddoor_Count > 0)
		{
			const dd_Bits = [];
			if(sm.ddoor_Free_Used > 0) { dd_Bits.push("🪞 " + (quest.quest_DDoor_Item ? quest.quest_DDoor_Item.name : "Free") + " ×" + sm.ddoor_Free_Used); }
			if(sm.ddoor_Scrolls_Used > 0) { dd_Bits.push("📜 Scroll ×" + sm.ddoor_Scrolls_Used + " (−" + Number(sm.ddoor_Scroll_Wt_Total || 0).toFixed(2) + " wt)"); }
			const std_Used = sm.ddoor_Count - Number(sm.ddoor_Free_Used || 0) - Number(sm.ddoor_Scrolls_Used || 0);
			if(std_Used > 0) { dd_Bits.push("🌀 DDoor ×" + std_Used); }
			dd_Badge = "<span class = \"qm_DDoor_Badge\" title = \"" + escape_HTML_Attribute((sol.phys && sol.phys.ddoor && sol.phys.ddoor.label) || "Dimension Door") + " used " + sm.ddoor_Count + "x (saves ~" + sm.ddoor_Saved_Sec + "s vs walking)\">" + escape_HTML_Attribute(dd_Bits.join(" · ")) + (sm.ddoor_Saved_Sec > 0 ? (" (−" + sm.ddoor_Saved_Sec + "s)") : "") + "</span>";
		}
		else if(quest.quest_DDoor_Item && Number(quest.quest_DDoor_Item.charges || 0) > 0)
		{
			dd_Badge = "<span class = \"qm_DDoor_Badge\" title = \"" + escape_HTML_Attribute(quest.quest_DDoor_Item.note || "") + "\">🪞 " + escape_HTML_Attribute(quest.quest_DDoor_Item.name) + " (" + quest.quest_DDoor_Item.charges + " Free)</span>";
		}
		else if(sm.ddoor_Blocked_Reason)
		{
			dd_Badge = "<span class = \"qm_DDoor_Badge\" style = \"opacity:0.65;\" title = \"" + escape_HTML_Attribute(sm.ddoor_Blocked_Reason) + "\">🌀 DDoor Blocked</span>";
		}
		const sk_DD_Cnt_Sum = Object.keys(get_Quest_Skipped_DDoors_Map(quest.quest_Name)).length;
		if(sk_DD_Cnt_Sum > 0)
		{
			const safe_Q_Sum = escape_HTML_Attribute(quest.quest_Name).replace(/'/g, "\\'");
			dd_Badge += " <button type = \"button\" class = \"qm_Mini_Btn\" style = \"border-color:#fbbf24; color:#fde68a;\" onclick = \"clear_Quest_Skipped_DDoors('" + safe_Q_Sum + "')\" title = \"Restore all disabled Dimension Door steps on this quest\">↺ Reclaim DDoor (" + sk_DD_Cnt_Sum + ")</button>";
		}
		let wall_Badge = "";
		if(Array.isArray(quest.random_Walls) && quest.random_Walls.length > 0)
		{
			const blk_Cnt = Array.isArray(sol.blocked_Walls) ? sol.blocked_Walls.length : 0;
			const safe_Q_W = escape_HTML_Attribute(quest.quest_Name).replace(/'/g, "\\'");
			wall_Badge = "<span class = \"qm_Physics_Pill\" title = \"Click any 🧱 marker on the map to mark randomly spawned Bastion blocking walls and recalculate route live!\">"
				+ (blk_Cnt > 0 ? ("🚫 Walls: " + blk_Cnt + "/" + quest.random_Walls.length + " Blocked") : ("🧱 Random Walls: 0/" + quest.random_Walls.length + " (Click to toggle)"))
				+ "</span>"
				+ (blk_Cnt > 0 ? ("<button type = \"button\" class = \"qm_Mini_Btn\" onclick = \"clear_Quest_Random_Walls('" + safe_Q_W + "')\" title = \"Clear all blocked walls\">↺ Clear Walls</button>") : "");
		}
		const phys_Pills = [];
		if(sol.phys && sol.phys.air_Jet)
		{
			phys_Pills.push("<span class = \"qm_Physics_Pill\" title = \"" + escape_HTML_Attribute(sol.phys.air_Jet.label) + "\">💨 Air Jets</span>");
		}
		if(sol.phys && sol.phys.water_Current)
		{
			const up_MPS = (typeof compute_Flowing_Water_Speed_MPS === "function") ? compute_Flowing_Water_Speed_MPS(sol.phys.swim_Skill, sol.phys.water_Current.tier, -1) : 0;
			const dn_MPS = (typeof compute_Flowing_Water_Speed_MPS === "function") ? compute_Flowing_Water_Speed_MPS(sol.phys.swim_Skill, sol.phys.water_Current.tier, 1) : 0;
			const min_Sw = (typeof get_Min_Swim_To_Overcome_Current === "function")
				? get_Min_Swim_To_Overcome_Current(sol.phys.water_Current.tier)
				: Math.ceil(((sol.phys.water_Current.tier / 10.0 - 0.85) / 6.9444) * 100);
			const cur_Tip = sol.phys.water_Current.label + " · Downstream: " + dn_MPS + " m/s · Upstream at Swim " + sol.phys.swim_Skill + ": " + (up_MPS > 0 ? (up_MPS + " m/s (upstream unlocked!)") : ("Blocked (need ≥" + min_Sw + " Swim to overcome)"));
			phys_Pills.push("<span class = \"qm_Physics_Pill\" title = \"" + escape_HTML_Attribute(cur_Tip) + "\">🌊 Current T" + sol.phys.water_Current.tier + (up_MPS > 0 ? " ⇄" : " →") + "</span>");
		}
		if(sm.da_Level && sm.da_Level !== "None")
		{
			const da_Tip = "Estimated Dungeon Alert from active trailing enemies (~" + sm.active_Chasers + " chasers; route covers ~" + sm.traversed_Area_Pct + "% of dungeon)" + (sm.da_Travel_Penalty_Sec > 0 ? (" · +" + sm.da_Travel_Penalty_Sec + "s Harried penalty included") : "");
			phys_Pills.push("<span class = \"qm_Unloc_DA_Pill is_" + escape_HTML_Attribute(sm.da_Level) + "\" title = \"" + escape_HTML_Attribute(da_Tip) + "\">🚨 DA: " + escape_HTML_Attribute(sm.da_Level) + (sm.da_Travel_Penalty_Sec > 0 ? (" (+" + sm.da_Travel_Penalty_Sec + "s)") : "") + "</span>");
		}
		const stats_HTML = steps.length > 0
			? ("<span>Distance: <strong>" + sm.total_Dist_M + "m</strong></span>"
				+ "<span>Est. Time: <strong>" + sm.total_Min.toFixed(2) + "m</strong> <span class = \"pl_Sub_Hint\">(Run " + sm.travel_Sec + "s · Interact " + sm.interact_Sec + "s · Combat " + sm.combat_Sec + "s)</span></span>"
				+ "<span>Live Weight: <strong>" + sm.total_Wt.toFixed(2) + "</strong> <span class = \"pl_Sub_Hint\">(Base " + sm.base_Wt.toFixed(2) + " + Opt/Loot +" + sm.opt_Wt.toFixed(2) + ")</span> · <strong>" + sm.est_WT.toFixed(2) + " W/T</strong></span>")
			: ("<span class = \"pl_Sub_Hint\">Hover badges for objective list &amp; dungeon mechanics · Double-click Entrance/Exit to return</span>");
		// Dynamic Variant Selector Pills (e.g., Shadow Crypt East Room #1 Red/Green/Blue, Crucible Crest Config)
		let variant_HTML = "";
		if(Array.isArray(quest.variant_Selectors) && quest.variant_Selectors.length > 0)
		{
			const safe_QK = escape_HTML_Attribute(quest.quest_Name).replace(/'/g, "\\'");
			const v_Groups = quest.variant_Selectors.map(sel =>
			{
				const cur_Opt = (sol.active_Variants && sol.active_Variants[sel.id]) || sel.default || "";
				const safe_Sid = escape_HTML_Attribute(sel.id).replace(/'/g, "\\'");
				const btns = (sel.options || []).map(o =>
				{
					const is_On = (o.id === cur_Opt);
					const safe_Oid = escape_HTML_Attribute(o.id).replace(/'/g, "\\'");
					return "<button type = \"button\" class = \"qm_Variant_Pill" + (is_On ? " is_Active" : "") + "\" title = \"" + escape_HTML_Attribute(o.note || o.label) + "\" onclick = \"select_Quest_Variant_Option('" + safe_QK + "', '" + safe_Sid + "', '" + safe_Oid + "')\">" + escape_HTML_Attribute(o.label) + "</button>";
				}).join("");
				return "<span class = \"qm_Variant_Group\"><strong>" + escape_HTML_Attribute(sel.label) + ":</strong> " + btns + "</span>";
			});
			variant_HTML = v_Groups.join(" ");
		}
		sum_El.innerHTML = "<span><strong>" + escape_HTML_Attribute(quest.quest_Name) + "</strong> <span class = \"pl_Sub_Hint\">(" + escape_HTML_Attribute(sub_Meta_Txt) + ")</span></span>"
			+ badges_HTML
			+ dd_Badge
			+ wall_Badge
			+ phys_Pills.join("")
			+ (sol.maze_Solution
				? ("<span class = \"qm_Live_Stat_Pill\" title = \"" + escape_HTML_Attribute((sol.maze_Solution.steps || []).join(" → ")) + "\">🧩 Maze: " + escape_HTML_Attribute(sol.maze_Solution.summary_Text) + "</span>"
					+ (sol.maze_Solution.recommend_Hireling ? ("<span class = \"qm_Live_Stat_Pill\" style = \"color:#fbbf24;border-color:#d97706;\" title = \"" + escape_HTML_Attribute(sol.maze_Solution.hireling_Tip) + "\">🤝 Summon Hireling</span>") : "")
					+ "<button type = \"button\" class = \"qm_Variant_Pill\" title = \"Copy DDO party chat callout (/p) for Crucible Maze\" onclick = \"copy_Crucible_Maze_Callout()\">📋 Copy /p Callout</button>")
				: "")
			+ variant_HTML
			+ "<span>Mode: <strong>" + escape_HTML_Attribute(mode_Lbl) + "</strong></span>"
			+ stats_HTML;
	}
	if(strip_El)
	{
		strip_El.style.display = "flex";
		if(steps.length === 0)
		{
			strip_El.innerHTML = "<strong>" + comp_Meta.conf_Icon + " " + escape_HTML_Attribute(comp_Meta.conf_Label) + ":</strong> <span class = \"pl_Sub_Hint\">Inspect spawn, doorways, levers, shrines, and markers on the 3D map — switch Mode to Full Clear or click an optional pin to route detours.</span>";
		}
		else
		{
			const cur_Vis_Mode = quest_Route_Vis_State.mode;
			const cur_Min = Math.max(1, Math.min(steps.length, quest_Route_Vis_State.min_Step || 1));
			const cur_Max = Math.max(cur_Min, Math.min(steps.length, quest_Route_Vis_State.max_Step || steps.length));
			const any_Vis_Dim = has_Active_Quest_Route_Vis_Filter();
			const dim_Cnt = quest_Route_Vis_State.dimmed_Steps ? quest_Route_Vis_State.dimmed_Steps.size : 0;
			const ghost_Bit = dim_Cnt > 0 ? (" · " + dim_Cnt + " ghost") : "";
			const scrub_Txt = cur_Vis_Mode === "all"
				? ("All (1–" + steps.length + ")" + ghost_Bit)
				: ((cur_Vis_Mode === "only" || cur_Min === cur_Max)
					? ("#" + cur_Min + " / " + steps.length + ghost_Bit)
					: (cur_Min + "–" + cur_Max + " / " + steps.length + ghost_Bit));
			const denom = Math.max(1, steps.length - 1);
			const pct_Min = steps.length > 1 ? ((cur_Min - 1) / denom) * 100 : 0;
			const pct_Max = steps.length > 1 ? ((cur_Max - 1) / denom) * 100 : 100;
			const min_Z = cur_Min >= steps.length ? 4 : 3;
			const max_Z = cur_Min >= steps.length ? 3 : 4;
			const scrubber_HTML = "<div class = \"qm_Scrubber_Bar\" title = \"Set Min/Max visible segment range, make segments transparent individually (👁), or right-click any node/segment to set Min/Max\">"
				+ "<span class = \"qm_Scrub_Label\">👁 Segments:</span>"
				+ "<button type = \"button\" class = \"qm_Mini_Btn" + (cur_Vis_Mode === "all" && dim_Cnt === 0 ? " is_Active" : "") + "\" data-vis-btn = \"all\" onclick = \"reset_Quest_Route_Visibility()\" title = \"Show all route segments\">All</button>"
				+ "<button type = \"button\" class = \"qm_Mini_Btn" + (cur_Vis_Mode === "only" ? " is_Active" : "") + "\" data-vis-btn = \"only\" onclick = \"set_Quest_Route_Vis_Mode('only', quest_Route_Vis_State.mode === 'all' ? 1 : quest_Route_Vis_State.min_Step)\" title = \"Show only a single segment (all others transparent)\">Only</button>"
				+ "<span class = \"qm_Scrub_Bound_Group is_Min_Bound\" title = \"Minimum visible segment\">"
				+   "<span class = \"qm_Scrub_Bound_Lbl\">Min</span>"
				+   "<button type = \"button\" class = \"qm_Mini_Btn qm_Scrub_Arrow\" onclick = \"step_Quest_Route_Scrubber_Bound('min', -1)\" title = \"Decrease minimum segment\">◀</button>"
				+   "<input type = \"number\" class = \"qm_Scrub_Num_Input\" data-vis-input = \"min\" min = \"1\" max = \"" + steps.length + "\" value = \"" + cur_Min + "\" onchange = \"set_Quest_Route_Vis_Min(Number(this.value))\" onkeydown = \"if(event.key==='Enter'){this.blur();}\" aria-label = \"Minimum segment\">"
				+   "<button type = \"button\" class = \"qm_Mini_Btn qm_Scrub_Arrow\" onclick = \"step_Quest_Route_Scrubber_Bound('min', 1)\" title = \"Increase minimum segment\">▶</button>"
				+ "</span>"
				+ "<div class = \"qm_Dual_Range_Wrap\" title = \"Drag handles to set visible segment range (Min–Max)\">"
				+   "<div class = \"qm_Dual_Range_Track\"></div>"
				+   "<div class = \"qm_Dual_Range_Fill\" style = \"left:" + pct_Min.toFixed(2) + "%; width:" + Math.max(0, pct_Max - pct_Min).toFixed(2) + "%;\"></div>"
				+   "<input type = \"range\" class = \"qm_Dual_Range_Input is_Min_Slider\" data-vis-slider = \"min\" min = \"1\" max = \"" + steps.length + "\" value = \"" + cur_Min + "\" style = \"z-index:" + min_Z + ";\" oninput = \"set_Quest_Route_Vis_Min(Number(this.value))\" aria-label = \"Minimum segment slider\">"
				+   "<input type = \"range\" class = \"qm_Dual_Range_Input is_Max_Slider\" data-vis-slider = \"max\" min = \"1\" max = \"" + steps.length + "\" value = \"" + cur_Max + "\" style = \"z-index:" + max_Z + ";\" oninput = \"set_Quest_Route_Vis_Max(Number(this.value))\" aria-label = \"Maximum segment slider\">"
				+ "</div>"
				+ "<span class = \"qm_Scrub_Bound_Group is_Max_Bound\" title = \"Maximum visible segment\">"
				+   "<span class = \"qm_Scrub_Bound_Lbl\">Max</span>"
				+   "<button type = \"button\" class = \"qm_Mini_Btn qm_Scrub_Arrow\" onclick = \"step_Quest_Route_Scrubber_Bound('max', -1)\" title = \"Decrease maximum segment\">◀</button>"
				+   "<input type = \"number\" class = \"qm_Scrub_Num_Input\" data-vis-input = \"max\" min = \"1\" max = \"" + steps.length + "\" value = \"" + cur_Max + "\" onchange = \"set_Quest_Route_Vis_Max(Number(this.value))\" onkeydown = \"if(event.key==='Enter'){this.blur();}\" aria-label = \"Maximum segment\">"
				+   "<button type = \"button\" class = \"qm_Mini_Btn qm_Scrub_Arrow\" onclick = \"step_Quest_Route_Scrubber_Bound('max', 1)\" title = \"Increase maximum segment\">▶</button>"
				+ "</span>"
				+ "<span class = \"qm_Scrub_Count\">" + escape_HTML_Attribute(scrub_Txt) + "</span>"
				+ "<button type = \"button\" class = \"qm_Mini_Btn\" data-vis-btn = \"reset\" style = \"display:" + (any_Vis_Dim ? "inline-flex" : "none") + ";\" onclick = \"reset_Quest_Route_Visibility()\" title = \"Restore full opacity on all segments\">↺ Reset</button>"
				+ "</div>";
			const chips = steps.map(st =>
			{
				const wt_Bit = st.delta_Wt > 0 ? (" · +" + st.delta_Wt.toFixed(2) + "w") : "";
				const dd_Bit = st.used_DDoor ? (st.ddoor_Channel === "quest_item" ? "🪞 " : (st.ddoor_Is_Scroll ? "📜 " : "🌀 ")) : "";
				const post_Tag = st.after_Completion ? "<span class = \"qm_Post_Finish_Pill\">Post-Finish</span> " : "";
				const safe_Id = escape_HTML_Attribute(st.node.id).replace(/'/g, "\\'");
				const is_Dim = is_Quest_Route_Step_Dimmed(st.step_Num);
				const is_Eye_Dim = quest_Route_Vis_State.dimmed_Steps && quest_Route_Vis_State.dimmed_Steps.has(st.step_Num);
				const is_Min_Edge = cur_Vis_Mode !== "all" && st.step_Num === cur_Min;
				const is_Max_Edge = cur_Vis_Mode !== "all" && st.step_Num === cur_Max;
				const is_Scrub_Edge = is_Min_Edge || is_Max_Edge;
				return "<span class = \"hm_Route_Chip qm_Route_Chip" + (st.after_Completion ? " is_Post_Finish" : "") + (is_Dim ? " is_Dimmed_Step" : "") + (is_Min_Edge ? " is_Range_Min_Edge" : "") + (is_Max_Edge ? " is_Range_Max_Edge" : "") + (is_Scrub_Edge ? " is_Active_Scrub_Step" : "") + "\" data-step-num = \"" + st.step_Num + "\" onclick = \"on_Quest_Route_Chip_Click(event, " + st.step_Num + ")\" oncontextmenu = \"open_Quest_Route_Leg_Context_Menu(event, " + st.step_Num + ")\" onmouseenter = \"show_Quest_Interior_Node_Tooltip(event, '" + safe_Id + "'); set_Quest_Map_Route_Focus(" + st.step_Num + ", '" + safe_Id + "')\" onmouseleave = \"hide_Hub_Map_Tooltip(); clear_Quest_Map_Route_Focus()\" title = \"Click for 1–#" + st.step_Num + " · Shift+Click to adjust Min/Max · Right-click for Min/Max &amp; segment options\">"
					+ "<button type = \"button\" class = \"qm_Chip_Eye_Btn" + (is_Eye_Dim ? " is_Eye_Dimmed" : "") + "\" onclick = \"event.stopPropagation(); toggle_Quest_Route_Step_Dim(" + st.step_Num + ")\" title = \"" + (is_Eye_Dim ? ("Restore Segment #" + st.step_Num + " opacity") : ("Make Segment #" + st.step_Num + " transparent (see & click through overlaps)")) + "\">" + (is_Eye_Dim ? "◌" : "👁") + "</button>"
					+ "<strong>#" + st.step_Num + "</strong> " + post_Tag + dd_Bit + escape_HTML_Attribute(_sanitize_Quest_Display_Label(st.node.label))
					+ " <span class = \"pl_Sub_Hint\">(" + Math.round(st.dist_M) + "m · " + Math.round(st.total_Sec) + "s" + wt_Bit + ")</span></span>";
			});
			chips.push("<span class = \"hm_Route_Chip qm_Route_Chip is_Recall_Chip\" title = \"" + escape_HTML_Attribute(exit_Method_Info.detail) + "\"><strong>" + exit_Method_Info.icon + " Exit: " + escape_HTML_Attribute(exit_Method_Info.method) + "</strong>" + (exit_Method_Info.hub ? (" <span class = \"pl_Sub_Hint\">→ " + escape_HTML_Attribute(exit_Method_Info.hub) + "</span>") : "") + "</span>");
			strip_El.innerHTML = scrubber_HTML + "<div class = \"qm_Route_Chips_Row\"><strong>Quest Route (" + steps.length + " steps):</strong> " + chips.join(" → ") + "</div>";
		}
	}
	if(leg_El)
	{
		const any_Stealth_Active = steps.some(st => st.stealth_Info && st.stealth_Info.recommended && st.stealth_Info.active);
		const any_Stealth_Preview = steps.some(st => st.stealth_Info && st.stealth_Info.recommended && !st.stealth_Info.active);
		const stealth_Leg = any_Stealth_Active
			? "<span><span style = \"display:inline-block; width:14px; height:3px; border-radius:2px; background:#38bdf8; vertical-align:middle; margin-right:3px;\"></span>Route · <span style = \"display:inline-block; width:14px; height:3px; border-radius:2px; background:#a855f7; vertical-align:middle; margin-right:3px;\"></span>Stealth Section</span>"
			: (any_Stealth_Preview
				? "<span><span style = \"display:inline-block; width:14px; height:3px; border-radius:2px; background:#38bdf8; vertical-align:middle; margin-right:3px;\"></span>Route · <span style = \"display:inline-block; width:14px; height:3px; border-radius:2px; background:#38bdf8; box-shadow:0 0 0 2px rgba(168,85,247,0.65); vertical-align:middle; margin-right:3px;\"></span>Stealth Viable (Toggle 🥷 Stealth)</span>"
				: "");
		const tp_Leg = tp_Links.length > 0
			? "<span><span class = \"qm_Leg_Dot\" style = \"background:#c084fc;\"></span> Portal Link (⚡ One-Way · ⇄ Chamber)</span>"
			: "";
		const det_Leg = (has_Detailed_Enemies && eff_Enemy_Mode !== "packs")
			? "<span><span class = \"qm_Leg_Dot\" style = \"background:#ef4444;\"></span> Exact Enemy · <span class = \"qm_Leg_Dot\" style = \"background:#ea580c;\"></span> Ambush · <span class = \"qm_Leg_Dot\" style = \"background:#dc2626; border-color:#22d3ee;\"></span> Turret · <span class = \"qm_Leg_Dot\" style = \"background:#312e81; border-color:#a78bfa;\"></span> Sleeping · <span class = \"qm_Leg_Dot\" style = \"background:#f59e0b;\"></span> Room Group</span>"
			: "";
		leg_El.innerHTML = stealth_Leg
			+ tp_Leg
			+ det_Leg
			+ "<span class = \"hm_Attribution_Text\">3D Dungeon Map · Use 🗺 Legend to toggle individual pins · Hover any pin for ΔW / ΔT &amp; aggro range · Double-click Entrance/Finish to exit</span>";
	}
}
