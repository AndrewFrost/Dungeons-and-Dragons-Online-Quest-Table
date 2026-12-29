/* 3D Multi-Floor Quest Interior Physics Engine, Dependency-Aware Weighted Route Solver & SVG Renderer */

const DDO_QUEST_INTERACT_DEFAULTS = {
	door_Sec: 3.0,          // Closed, locked, secret, or rune doors
	lever_Sec: 3.0,         // Levers and waterwheel valves
	chest_Sec: 3.0,         // Looting chests
	pickup_Sec: 0.2,        // Ground pickups (keys, crests) — nearly instant
	crest_Socket_Sec: 0.2,  // Socketing crests into sockets — nearly instant
	puzzle_Turn_Sec: 0.8,   // Quick per-turn alignment for puzzle tiles & mirrors (multiplied by avg_Turns)
	collectable_Sec: 0.2,   // Collectable node pickup — nearly instant (same as ground pickups/crests)
	trap_Disable_Sec: 3.0   // Trap control panel disable
};

let active_Quest_Interior_Key = "Information is Key";
let active_Quest_Interior_Return_Hub = "";
let quest_Interior_Last_Solution = null;
let quest_Interior_Optional_Overrides = {}; // { [quest_Key]: { [opt_Id]: "auto" | "include" | "skip" | "done" } }
let quest_Interior_Pit_Schematic_Active = true; // Default to Pit's specialized 5-tier Vertical Schematic when opening The Pit

function get_Quest_Interior_Optional_Overrides(quest_Key)
{
	if(!quest_Interior_Optional_Overrides[quest_Key])
	{
		quest_Interior_Optional_Overrides[quest_Key] = {};
	}
	return quest_Interior_Optional_Overrides[quest_Key];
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
			clean[k] = Object.assign({}, m);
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
			quest_Interior_Optional_Overrides[k] = Object.assign({}, saved[k]);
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
	const ov = get_Quest_Interior_Optional_Overrides(quest_Key);
	const order = ["auto", "include", "skip", "done"];
	const cur = ov[opt_Id] || "auto";
	const next = explicit_State || order[(order.indexOf(cur) + 1) % order.length];
	if(next === "auto") { delete ov[opt_Id]; }
	else { ov[opt_Id] = next; }
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	render_Hub_Map_Tab();
}

function reset_Quest_Interior_Optional_Overrides(quest_Key)
{
	delete quest_Interior_Optional_Overrides[quest_Key];
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	render_Hub_Map_Tab();
}

function toggle_Pit_Vertical_Schematic(force_State)
{
	quest_Interior_Pit_Schematic_Active = (typeof force_State === "boolean") ? force_State : !quest_Interior_Pit_Schematic_Active;
	render_Hub_Map_Tab();
}

function jump_Pit_Schematic_To_Floor(floor_Id)
{
	quest_Interior_Pit_Schematic_Active = false;
	const f_Sel = document.getElementById("qm_Floor_Select");
	if(f_Sel && floor_Id) { f_Sel.value = floor_Id; }
	render_Hub_Map_Tab();
}

function get_Available_Quest_Interior_Keys()
{
	if(typeof DDO_QUEST_INTERIOR_DATA === "undefined" || !DDO_QUEST_INTERIOR_DATA) { return []; }
	return Object.keys(DDO_QUEST_INTERIOR_DATA);
}

function resolve_Quest_Interior_Key(raw_Name)
{
	if(!raw_Name || typeof DDO_QUEST_INTERIOR_DATA === "undefined") { return null; }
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

function get_Quest_Interior_Options_From_UI()
{
	const mode_El = document.getElementById("qm_Route_Mode_Select");
	const floor_El = document.getElementById("qm_Floor_Select");
	const ol_El = document.getElementById("qm_Open_Lock_Cb");
	const sr_El = document.getElementById("qm_Search_Cb");
	const rn_El = document.getElementById("qm_Runes_Cb");
	const tr_El = document.getElementById("qm_Traps_Cb");
	const lk_El = document.getElementById("qm_Links_Cb");
	const col_El = document.getElementById("qm_Collectables_Cb");
	return {
		route_Mode: mode_El ? String(mode_El.value || "auto") : "auto",
		floor_Filter: floor_El ? String(floor_El.value || "all") : "all",
		has_Open_Lock: ol_El ? Boolean(ol_El.checked) : true,
		has_Search: sr_El ? Boolean(sr_El.checked) : true,
		has_Runes: rn_El ? Boolean(rn_El.checked) : true,
		disarm_Traps: tr_El ? Boolean(tr_El.checked) : false,
		show_Wiring: lk_El ? Boolean(lk_El.checked) : true,
		include_Collectables: col_El ? Boolean(col_El.checked) : true
	};
}

function get_Quest_Interior_Physics_Config()
{
	const mob = (typeof travel_Map_State !== "undefined" && travel_Map_State && travel_Map_State.mobility)
		? travel_Map_State.mobility
		: (typeof DDO_MOBILITY_DEFAULTS !== "undefined" ? DDO_MOBILITY_DEFAULTS : { sustained_Speed_Pct: 130, swim_Skill: 10, feather_Fall: true });
	const base_Run_MPS = (typeof DDO_BASE_RUN_SPEED_MPS !== "undefined" && DDO_BASE_RUN_SPEED_MPS > 0) ? DDO_BASE_RUN_SPEED_MPS : (25000 / 3600);
	const speed_Pct = Math.max(80, Number(mob.sustained_Speed_Pct || 130));
	// Mounts are disabled inside standard quests; use unmounted empirical DDO run speed (6.944 m/s * pct/100) + sprint boost
	const sprint_Bonus = Math.max(0, Number(mob.sprint_Boost_Pct || 0)) * (Math.max(0, Number(mob.sprint_Uptime_Pct || 0)) / 100.0);
	const ground_MPS = Math.max(4.0, base_Run_MPS * ((speed_Pct + sprint_Bonus * 0.5) / 100.0));
	const swim_Skill = Math.max(0, Number(mob.swim_Skill || 0));
	// Exact DDO Swim formula: 1 + (base_Run_MPS * Swim / 100); Deep Lava applies 0.5x Swim penalty (0x79006F6A)
	const swim_MPS = Math.max(1.0, 1.0 + (base_Run_MPS * (swim_Skill / 100.0)));
	const lava_Swim_MPS = Math.max(0.5, swim_MPS * 0.5);
	// Ladder climb speed scales with unmounted movement speed (measured 1.27 m/s base at 100%; mounts cannot climb ladders); jumping grabs ladder face mid-air
	const base_Ladder_MPS = (typeof DDO_BASE_LADDER_CLIMB_MPS !== "undefined" && DDO_BASE_LADDER_CLIMB_MPS > 0) ? DDO_BASE_LADDER_CLIMB_MPS : 1.27;
	const ladder_MPS = Math.max(1.0, base_Ladder_MPS * (speed_Pct / 100.0));
	const step_Up_M = (typeof DDO_STEP_UP_HEIGHT_M !== "undefined") ? DDO_STEP_UP_HEIGHT_M : 0.40;
	const jump_Apex_M = (typeof get_Jump_Physics_Profile === "function")
		? Number(get_Jump_Physics_Profile(mob, false).direct_Height_M || 3.75)
		: 3.75;
	return {
		ground_MPS: ground_MPS,
		swim_MPS: swim_MPS,
		lava_Swim_MPS: lava_Swim_MPS,
		ladder_MPS: ladder_MPS,
		jump_Apex_M: jump_Apex_M,
		step_Up_M: step_Up_M,
		feather_Fall: mob.feather_Fall !== false
	};
}

function build_Quest_Cell_Index(quest)
{
	const by_Id = new Map();
	const cells = quest && Array.isArray(quest.cells) ? quest.cells : [];
	for(let i = 0; i < cells.length; i++)
	{
		by_Id.set(Number(cells[i].id), cells[i]);
	}
	return by_Id;
}

function is_Quest_Door_Passable(door_Node, unlocked_Set, opts)
{
	if(!door_Node || door_Node.type !== "door") { return { pass: true, cost_Sec: 0, via: "" }; }
	if(unlocked_Set.has(door_Node.id)) { return { pass: true, cost_Sec: 0, via: "already open" }; }
	const kind = String(door_Node.door_Kind || "closed");
	const d_Sec = Number(door_Node.interact_Sec !== undefined ? door_Node.interact_Sec : DDO_QUEST_INTERACT_DEFAULTS.door_Sec);

	if(kind === "closed")
	{
		return { pass: true, cost_Sec: d_Sec, via: "open door (" + d_Sec.toFixed(1) + "s)" };
	}
	const reqs = Array.isArray(door_Node.requires) ? door_Node.requires : [];
	const all_Reqs_Met = reqs.length > 0 && reqs.every(r => unlocked_Set.has(r));
	if(all_Reqs_Met)
	{
		return { pass: true, cost_Sec: d_Sec, via: d_Sec > 0 ? ("unlock (" + d_Sec.toFixed(1) + "s)") : "opened remotely" };
	}
	if(kind === "locked_key" && door_Node.can_Open_Lock === true && opts.has_Open_Lock)
	{
		return { pass: true, cost_Sec: DDO_QUEST_INTERACT_DEFAULTS.door_Sec, via: "Open Lock DC " + (door_Node.lock_DC || "?") + " (3.0s)" };
	}
	if((kind === "secret" || kind === "lever") && door_Node.can_Search === true && opts.has_Search)
	{
		return { pass: true, cost_Sec: DDO_QUEST_INTERACT_DEFAULTS.door_Sec, via: "Search DC " + (door_Node.search_DC || "?") + " (3.0s)" };
	}
	if(kind === "rune" && opts.has_Runes)
	{
		return { pass: true, cost_Sec: DDO_QUEST_INTERACT_DEFAULTS.door_Sec, via: (door_Node.rune_Stat || "Stat") + " DC " + (door_Node.rune_DC || "?") + " (3.0s)" };
	}
	return { pass: false, cost_Sec: Infinity, via: "blocked" };
}

function compute_Quest_3D_Path(quest, cell_Map, from_Cell, to_Cell, unlocked_Set, opts, phys)
{
	const start_Id = Number(from_Cell);
	const end_Id = Number(to_Cell);
	if(start_Id === end_Id)
	{
		return { reachable: true, cells: [start_Id], dist_M: 0, time_Sec: 0, doors_Crossed: [], blocked_By: [] };
	}
	if(!cell_Map.has(start_Id) || !cell_Map.has(end_Id))
	{
		return { reachable: false, cells: [], dist_M: Infinity, time_Sec: Infinity, doors_Crossed: [], blocked_By: [] };
	}

	// Map edge_Block pairs -> door nodes
	const edge_Doors = new Map();
	const nodes = quest.nodes || [];
	for(let i = 0; i < nodes.length; i++)
	{
		const n = nodes[i];
		if(n.type === "door" && Array.isArray(n.edge_Block) && n.edge_Block.length === 2)
		{
			const a = Number(n.edge_Block[0]);
			const b = Number(n.edge_Block[1]);
			const k1 = a + "|" + b;
			const k2 = b + "|" + a;
			edge_Doors.set(k1, n);
			edge_Doors.set(k2, n);
		}
	}

	// Dijkstra on the exact 3D EnvCell graph
	const dist_Sec = new Map();
	const dist_M = new Map();
	const prev = new Map();
	const prev_Door = new Map();
	const visited = new Set();
	dist_Sec.set(start_Id, 0);
	dist_M.set(start_Id, 0);

	// Lightweight priority array (<= 220 dungeon cells -> <0.15ms per query!)
	const open = [start_Id];
	const blocked_Doors_Hit = new Map();

	while(open.length > 0)
	{
		let best_I = 0;
		let best_Cost = dist_Sec.get(open[0]);
		for(let i = 1; i < open.length; i++)
		{
			const c = dist_Sec.get(open[i]);
			if(c < best_Cost) { best_Cost = c; best_I = i; }
		}
		const u = open.splice(best_I, 1)[0];
		if(visited.has(u)) { continue; }
		visited.add(u);
		if(u === end_Id) { break; }

		const cu = cell_Map.get(u);
		const nbrs = cu.nbrs || [];
		for(let k = 0; k < nbrs.length; k++)
		{
			const v = Number(nbrs[k]);
			if(visited.has(v) || !cell_Map.has(v)) { continue; }
			const edge_Door = edge_Doors.get(u + "|" + v);
			let door_Sec = 0;
			let door_Used = null;
			if(edge_Door)
			{
				const chk = is_Quest_Door_Passable(edge_Door, unlocked_Set, opts);
				if(!chk.pass)
				{
					blocked_Doors_Hit.set(edge_Door.id, edge_Door);
					continue;
				}
				door_Sec = chk.cost_Sec;
				door_Used = { door: edge_Door, via: chk.via, cost_Sec: chk.cost_Sec };
			}

			const cv = cell_Map.get(v);
			const dx = cv.x - cu.x;
			const dy = cv.y - cu.y;
			const dz = cv.z - cu.z;
			const horiz = Math.hypot(dx, dy);
			const dist3D = Math.hypot(horiz, dz);

			let step_Sec = 0;
			if(dz < -3.0 && horiz < 6.0)
			{
				// Vertical drop down shaft/ledge (unmounted Block-cancel gravity 27.5 m/s^2!)
				step_Sec = (typeof compute_Vertical_Drop_Sec === "function")
					? compute_Vertical_Drop_Sec(-dz, false, phys.feather_Fall)
					: Math.sqrt((2.0 * (-dz)) / 27.5);
				step_Sec += horiz / phys.ground_MPS;
			}
			else if(dz > 2.5 && (cu.ladder || cv.ladder || horiz < 6.0))
			{
				// Vertical ladder climb: scales with unmounted movement speed; jumping grabs the front face of a ladder mid-air
				const jump_Skip_M = (cu.ladder || cv.ladder) ? Math.min(dz * 0.45, phys.jump_Apex_M * 0.75) : 0;
				const climb_M = Math.max(0.5, dz - jump_Skip_M);
				const jump_Sec = jump_Skip_M > 0.4 ? 0.45 : 0;
				step_Sec = jump_Sec + (climb_M / phys.ladder_MPS) + (horiz / phys.ground_MPS);
			}
			else if(cu.lava || cv.lava)
			{
				// Deep lava switches to swimming at 0.5x Swim speed (0x79006F6A) + survival avoidance multiplier
				step_Sec = (dist3D / phys.lava_Swim_MPS) * 1.45;
			}
			else if(cu.water || cv.water)
			{
				step_Sec = dist3D / phys.swim_MPS;
			}
			else
			{
				const slope_Factor = dz > Math.max(0.40, phys.step_Up_M || 0.40) ? (dz > 1.0 ? 1.12 : 1.04) : 1.0;
				step_Sec = (dist3D / phys.ground_MPS) * slope_Factor;
			}

			const alt = best_Cost + step_Sec + door_Sec;
			if(alt < (dist_Sec.has(v) ? dist_Sec.get(v) : Infinity))
			{
				dist_Sec.set(v, alt);
				dist_M.set(v, (dist_M.get(u) || 0) + dist3D);
				prev.set(v, u);
				if(door_Used) { prev_Door.set(v, door_Used); } else { prev_Door.delete(v); }
				open.push(v);
			}
		}
	}

	if(!dist_Sec.has(end_Id))
	{
		return {
			reachable: false,
			cells: [],
			dist_M: Infinity,
			time_Sec: Infinity,
			doors_Crossed: [],
			blocked_By: Array.from(blocked_Doors_Hit.values())
		};
	}

	const path = [];
	const doors_Crossed = [];
	let cur = end_Id;
	while(cur !== undefined)
	{
		path.push(cur);
		if(prev_Door.has(cur)) { doors_Crossed.push(prev_Door.get(cur)); }
		cur = prev.get(cur);
	}
	path.reverse();
	doors_Crossed.reverse();
	return {
		reachable: true,
		cells: path,
		dist_M: Number((dist_M.get(end_Id) || 0).toFixed(1)),
		time_Sec: Number((dist_Sec.get(end_Id) || 0).toFixed(2)),
		doors_Crossed: doors_Crossed,
		blocked_By: []
	};
}

function get_Node_Interaction_Sec(node)
{
	if(!node) { return 0; }
	if(node.interact_Sec !== undefined && Number.isFinite(Number(node.interact_Sec)))
	{
		return Math.max(0, Number(node.interact_Sec));
	}
	if(node.type === "key" || node.type === "crest") { return DDO_QUEST_INTERACT_DEFAULTS.pickup_Sec; }
	if(node.type === "crest_socket") { return DDO_QUEST_INTERACT_DEFAULTS.crest_Socket_Sec; }
	if(node.type === "puzzle_tile" || node.type === "puzzle_mirror")
	{
		const turns = Math.max(1, Number(node.avg_Turns || 3));
		return Number((turns * DDO_QUEST_INTERACT_DEFAULTS.puzzle_Turn_Sec).toFixed(1));
	}
	if(node.type === "lever") { return DDO_QUEST_INTERACT_DEFAULTS.lever_Sec; }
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
		if(n.type === "objective")
		{
			wt = row_Base_Wt;
			breakdown = "Mandatory Main Objective (completes quest worth " + row_Base_Wt.toFixed(2) + " wt)";
		}
		else if(n.type === "optional")
		{
			let opt_XP = 0;
			if(row && Array.isArray(row.optional_Objectives) && n.opt_Match)
			{
				const rx = String(n.opt_Match).toLowerCase();
				const hit = row.optional_Objectives.find(o => String(o.title || "").toLowerCase().includes(rx));
				if(hit && Number(hit.experience || 0) > 0)
				{
					opt_XP = Number(hit.experience);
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

function solve_Optimal_Quest_Interior_Route(quest_Key, options)
{
	if(typeof DDO_QUEST_INTERIOR_DATA === "undefined" || !DDO_QUEST_INTERIOR_DATA[quest_Key]) { return null; }
	const quest = DDO_QUEST_INTERIOR_DATA[quest_Key];
	const opts = options || get_Quest_Interior_Options_From_UI();
	const phys = get_Quest_Interior_Physics_Config();
	const cell_Map = build_Quest_Cell_Index(quest);
	const val_Info = evaluate_Quest_Interior_Node_Weights(quest);

	const nodes = quest.nodes || [];
	const node_By_Id = new Map();
	for(let i = 0; i < nodes.length; i++) { node_By_Id.set(nodes[i].id, nodes[i]); }

	const start_Node = nodes.find(n => n.type === "entrance") || nodes[0];
	if(!start_Node) { return null; }

	// State tracking
	const satisfied = new Set([start_Node.id]);
	const visited_Node_Ids = new Set([start_Node.id]);
	const steps = []; // { step_Num, node, path_Cells, travel_Sec, interact_Sec, combat_Sec, total_Sec, dist_M, delta_Wt, delta_WT, reason, doors_Crossed }
	const node_Decisions = new Map(); // id -> { routed: bool, step_Num, reason, delta_Wt, delta_Sec, delta_WT }
	let cur_Cell = Number(start_Node.cell);
	let total_Travel_Sec = 0;
	let total_Interact_Sec = 0;
	let total_Combat_Sec = 0;
	let total_Dist_M = 0;
	let total_Opt_Wt = 0;

	node_Decisions.set(start_Node.id, { routed: true, step_Num: 0, reason: "Quest Entrance (Start)", delta_Wt: 0, delta_Sec: 0, delta_WT: 0 });

	function record_Visit(target_Node, path_Res, reason_Txt, wt_Credit)
	{
		// Mark any doors crossed along the way as now unlocked/opened so return trips don't re-pay 3s!
		for(let d = 0; d < path_Res.doors_Crossed.length; d++)
		{
			const dc = path_Res.doors_Crossed[d];
			satisfied.add(dc.door.id);
			if(!node_Decisions.has(dc.door.id))
			{
				node_Decisions.set(dc.door.id, { routed: true, step_Num: 0, reason: "Opened en route: " + dc.via, delta_Wt: 0, delta_Sec: dc.cost_Sec, delta_WT: 0 });
			}
		}
		const i_Sec = get_Node_Interaction_Sec(target_Node);
		const c_Sec = Math.max(0, Number(target_Node.combat_Sec || 0));
		const t_Sec = path_Res.time_Sec;
		const sum_Sec = t_Sec + i_Sec + c_Sec;

		total_Travel_Sec += t_Sec;
		total_Interact_Sec += i_Sec;
		total_Combat_Sec += c_Sec;
		total_Dist_M += path_Res.dist_M;
		if(target_Node.type !== "objective") { total_Opt_Wt += wt_Credit; }

		satisfied.add(target_Node.id);
		visited_Node_Ids.add(target_Node.id);
		cur_Cell = Number(target_Node.cell);

		// Also auto-mark any doors whose ALL prerequisites are now met as remotely opened
		for(let i = 0; i < nodes.length; i++)
		{
			const dn = nodes[i];
			if(dn.type === "door" && !satisfied.has(dn.id) && Array.isArray(dn.requires) && dn.requires.length > 0 && dn.requires.every(r => satisfied.has(r)))
			{
				if(Number(dn.interact_Sec || 0) === 0)
				{
					satisfied.add(dn.id);
					node_Decisions.set(dn.id, { routed: true, step_Num: 0, reason: "Unlocked remotely by " + dn.requires.map(r => (node_By_Id.get(r) || { label: r }).label).join(" + "), delta_Wt: 0, delta_Sec: 0, delta_WT: 0 });
				}
			}
		}

		const step_Num = steps.length + 1;
		const d_WT = sum_Sec > 0.5 ? (wt_Credit / (sum_Sec / 60.0)) : 0;
		steps.push({
			step_Num: step_Num,
			node: target_Node,
			path_Cells: path_Res.cells,
			travel_Sec: Number(t_Sec.toFixed(1)),
			interact_Sec: Number(i_Sec.toFixed(1)),
			combat_Sec: Number(c_Sec.toFixed(1)),
			total_Sec: Number(sum_Sec.toFixed(1)),
			dist_M: path_Res.dist_M,
			delta_Wt: Number(wt_Credit.toFixed(3)),
			delta_WT: Number(d_WT.toFixed(2)),
			reason: reason_Txt,
			doors_Crossed: path_Res.doors_Crossed
		});
		node_Decisions.set(target_Node.id, {
			routed: true,
			step_Num: step_Num,
			reason: reason_Txt,
			delta_Wt: Number(wt_Credit.toFixed(3)),
			delta_Sec: Number(sum_Sec.toFixed(1)),
			delta_WT: Number(d_WT.toFixed(2))
		});
	}

	// Recursive prerequisite resolver: unlocks any door/key/lever/crest/encounter blocking target_Node
	function resolve_And_Visit(target_Node, reason_Txt, wt_Credit, depth_Guard)
	{
		if(depth_Guard > 12 || visited_Node_Ids.has(target_Node.id)) { return true; }

		// 1. First satisfy explicit node.requires (e.g. Chest requires Optional Boss, Socket requires Crest, Optional requires Rune Door)
		const reqs = Array.isArray(target_Node.requires) ? target_Node.requires : [];
		for(let r = 0; r < reqs.length; r++)
		{
			const r_Id = reqs[r];
			if(satisfied.has(r_Id)) { continue; }
			const r_Node = node_By_Id.get(r_Id);
			if(!r_Node) { continue; }
			if(r_Node.type === "door")
			{
				const chk = is_Quest_Door_Passable(r_Node, satisfied, opts);
				if(!chk.pass)
				{
					// Satisfy the door's own prerequisites first!
					const d_Reqs = Array.isArray(r_Node.requires) ? r_Node.requires : [];
					if(d_Reqs.length === 0) { return false; } // e.g., Rune door when Stat Runes disabled
					for(let k = 0; k < d_Reqs.length; k++)
					{
						const drn = node_By_Id.get(d_Reqs[k]);
						if(drn && !satisfied.has(drn.id))
						{
							if(!resolve_And_Visit(drn, "Unlock prerequisite for " + r_Node.label, 0, depth_Guard + 1)) { return false; }
						}
					}
				}
				else
				{
					// Physically open door if needed (e.g. Rune door)
					const dp = compute_Quest_3D_Path(quest, cell_Map, cur_Cell, r_Node.cell, satisfied, opts, phys);
					if(dp.reachable)
					{
						record_Visit(r_Node, dp, "Open " + r_Node.label + " (" + chk.via + ")", 0);
					}
				}
			}
			else
			{
				const rw = val_Info.node_Weights.get(r_Node.id);
				if(!resolve_And_Visit(r_Node, "Prerequisite for " + target_Node.label, rw ? rw.weight : 0, depth_Guard + 1)) { return false; }
			}
		}

		// 2. Check 3D path from cur_Cell -> target_Node.cell; if blocked by closed/locked/lever/encounter gates, unlock them first!
		for(let attempt = 0; attempt < 6; attempt++)
		{
			const path = compute_Quest_3D_Path(quest, cell_Map, cur_Cell, target_Node.cell, satisfied, opts, phys);
			if(path.reachable)
			{
				record_Visit(target_Node, path, reason_Txt, wt_Credit);
				return true;
			}
			if(!path.blocked_By || path.blocked_By.length === 0) { return false; }
			let unlocked_Any = false;
			for(let b = 0; b < path.blocked_By.length; b++)
			{
				const b_Door = path.blocked_By[b];
				const d_Reqs = Array.isArray(b_Door.requires) ? b_Door.requires : [];
				if(d_Reqs.length === 0) { continue; }
				let all_Ok = true;
				for(let k = 0; k < d_Reqs.length; k++)
				{
					const pr_Node = node_By_Id.get(d_Reqs[k]);
					if(pr_Node && !satisfied.has(pr_Node.id))
					{
						const ok = resolve_And_Visit(pr_Node, "Required to open " + b_Door.label, 0, depth_Guard + 1);
						if(!ok) { all_Ok = false; break; }
					}
				}
				if(all_Ok) { unlocked_Any = true; break; }
			}
			if(!unlocked_Any) { return false; }
		}
		return false;
	}

	// Simulate dry-run cost & bundled weight of taking a candidate optional/chest/collectable detour
	function evaluate_Detour_Bundle(cand_Node)
	{
		// Gather cand_Node + any bonus nodes directly unlocked by cand_Node (e.g., Optional Boss + its Chest!)
		const bundle = [cand_Node];
		if(Array.isArray(cand_Node.unlocks))
		{
			for(let i = 0; i < cand_Node.unlocks.length; i++)
			{
				const u_Node = node_By_Id.get(cand_Node.unlocks[i]);
				if(u_Node && !visited_Node_Ids.has(u_Node.id) && (u_Node.type === "chest" || u_Node.type === "optional"))
				{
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

		// Estimate 3D round-trip travel time from cur_Cell -> cand_Node -> back (or direct if nearby)
		const sim_Sat = new Set(satisfied);
		let prereq_Sec = 0;
		const reqs = Array.isArray(cand_Node.requires) ? cand_Node.requires : [];
		for(let r = 0; r < reqs.length; r++)
		{
			const rn = node_By_Id.get(reqs[r]);
			if(!rn || sim_Sat.has(rn.id)) { continue; }
			if(rn.type === "door")
			{
				const chk = is_Quest_Door_Passable(rn, sim_Sat, opts);
				if(!chk.pass) { return { feasible: false, reason: "Blocked by " + rn.label + " (missing skill/prerequisite)" }; }
				prereq_Sec += chk.cost_Sec;
				sim_Sat.add(rn.id);
			}
			else if(!visited_Node_Ids.has(rn.id))
			{
				return { feasible: false, reason: "Requires " + rn.label + " first" };
			}
		}
		const p_Out = compute_Quest_3D_Path(quest, cell_Map, cur_Cell, cand_Node.cell, sim_Sat, opts, phys);
		if(!p_Out.reachable)
		{
			const b_Names = (p_Out.blocked_By || []).map(d => d.label).join(", ");
			return { feasible: false, reason: b_Names ? ("Blocked behind " + b_Names) : "Currently unreachable" };
		}
		// Detour travel cost = outbound + 0.45× return (zero detour travel if already in the same/adjacent room!)
		const detour_Travel_Sec = p_Out.time_Sec * 1.45;
		const total_Delta_Sec = Math.max(1.5, detour_Travel_Sec + prereq_Sec + extra_Interact_Combat_Sec);
		const delta_WT = bundle_Wt / (total_Delta_Sec / 60.0);
		return {
			feasible: true,
			bundle: bundle,
			bundle_Wt: bundle_Wt,
			delta_Sec: total_Delta_Sec,
			delta_WT: delta_WT,
			reason: "+" + bundle_Wt.toFixed(3) + " wt / +" + (total_Delta_Sec / 60.0).toFixed(2) + "m = " + delta_WT.toFixed(2) + " W/T"
		};
	}

	// Collect per-optional user overrides (Auto | Force Include | Force Skip | Completed)
	const q_Opts_List = get_Resolved_Quest_Interior_Optionals(quest, val_Info);
	const opt_Ov_Map = get_Quest_Interior_Optional_Overrides(quest_Key);
	const node_Opt_Override = new Map(); // spatial node_Id -> "include" | "skip" | "done"
	for(let i = 0; i < q_Opts_List.length; i++)
	{
		const qo = q_Opts_List[i];
		const st = opt_Ov_Map[qo.id] || "auto";
		if(qo.node_Id && st !== "auto") { node_Opt_Override.set(qo.node_Id, st); }
	}

	// Collect ordered Main Objectives
	const main_Objectives = nodes
		.filter(n => n.type === "objective")
		.sort((a, b) => Number(a.order || 99) - Number(b.order || 99));

	// Threshold for Auto W/T detour inclusion: 38% of quest baseline W/T (routes strong optionals & on-the-way chests/collectables, skips slow off-path detours!)
	const wt_Threshold = opts.route_Mode === "full"
		? 0
		: (opts.route_Mode === "speedrun" ? Infinity : Math.max(0.08, val_Info.baseline_WT * 0.38));

	// Helper: greedily insert any worthy nearby optional/chest/collectable/trap detours reachable right now
	function scoop_Worthy_Detours(max_Detour_Dist_M)
	{
		for(let round = 0; round < 20; round++)
		{
			let best_Cand = null;
			let best_Eval = null;
			let best_Score = -1;
			for(let i = 0; i < nodes.length; i++)
			{
				const n = nodes[i];
				if(visited_Node_Ids.has(n.id)) { continue; }
				if(n.type !== "optional" && n.type !== "chest" && n.type !== "collectable") { continue; }
				const forced_St = node_Opt_Override.get(n.id) || "auto";
				if(forced_St === "skip" || forced_St === "done") { continue; }
				if(opts.route_Mode === "speedrun" && forced_St !== "include") { continue; }
				if(n.type === "collectable" && !opts.include_Collectables) { continue; }
				if(n.type === "chest" && Array.isArray(n.requires) && n.requires.some(r => !satisfied.has(r))) { continue; }
				const ev = evaluate_Detour_Bundle(n);
				if(!ev.feasible) { continue; }
				const p_Check = compute_Quest_3D_Path(quest, cell_Map, cur_Cell, n.cell, satisfied, opts, phys);
				if(!p_Check.reachable) { continue; }
				if(max_Detour_Dist_M > 0 && p_Check.dist_M > max_Detour_Dist_M && forced_St !== "include") { continue; }
				if(forced_St === "include" || ev.delta_WT >= wt_Threshold || opts.route_Mode === "full")
				{
					// Favor manually forced optionals, then highest W/T with slight locality bonus
					const boost = forced_St === "include" ? 500 : 0;
					const score = boost + ev.delta_WT / (1.0 + p_Check.dist_M / 120.0);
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
				const tag = cand_Ov === "include"
					? "Manual Override (Included)"
					: (opts.route_Mode === "full" ? "Full Clear" : ("High ΔW/T (" + best_Eval.delta_WT.toFixed(2) + " ≥ " + wt_Threshold.toFixed(2) + ")"));
				resolve_And_Visit(bn, tag + " · " + (rw ? rw.breakdown : ""), rw ? rw.weight : 0, 0);
			}
		}
	}

	// Execute Main Spine + Opportunistic In-Route Detours!
	for(let oi = 0; oi < main_Objectives.length; oi++)
	{
		const obj = main_Objectives[oi];
		// Before heading to next main objective, scoop any worthy nearby detours within 75m (prevents backtracking later!)
		scoop_Worthy_Detours(75);
		const is_Final_Obj = (oi === main_Objectives.length - 1);
		const obj_Wt_Credit = is_Final_Obj ? val_Info.row_Base_Wt : 0;
		resolve_And_Visit(obj, "Main Objective #" + (oi + 1) + (is_Final_Obj ? " (Completes Quest)" : "") + ": " + obj.label, obj_Wt_Credit, 0);
		// Immediately scoop any chests/optionals inside the objective chamber!
		scoop_Worthy_Detours(55);
	}
	// Final sweep for any remaining worthy detours anywhere in the dungeon (especially in Full Clear mode)
	scoop_Worthy_Detours(0);

	// Optional traps along the routed cells (if user enabled Disarm Traps)
	const routed_Cell_Set = new Set();
	for(let s = 0; s < steps.length; s++)
	{
		const pc = steps[s].path_Cells || [];
		for(let k = 0; k < pc.length; k++) { routed_Cell_Set.add(pc[k]); }
	}
	for(let i = 0; i < nodes.length; i++)
	{
		const n = nodes[i];
		if(n.type === "trap")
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
	}

	// Populate crystal-clear skip explanations for EVERY unvisited node!
	for(let i = 0; i < nodes.length; i++)
	{
		const n = nodes[i];
		if(node_Decisions.has(n.id)) { continue; }
		const rw = val_Info.node_Weights.get(n.id) || { weight: 0, breakdown: "" };
		let skip_Reason = "";
		const forced_Opt_St = node_Opt_Override.get(n.id) || "auto";
		if(forced_Opt_St === "done")
		{
			skip_Reason = "Marked Completed (✔) in In-Quest Optional Menu";
		}
		else if(forced_Opt_St === "skip")
		{
			skip_Reason = "Manually Skipped (✕) in In-Quest Optional Menu";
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
			const ev = evaluate_Detour_Bundle(n);
			if(!ev.feasible)
			{
				skip_Reason = "Skipped: " + ev.reason;
			}
			else
			{
				skip_Reason = "Skipped: " + ev.reason + " < threshold " + wt_Threshold.toFixed(2) + " W/T";
			}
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
		const ov_St = opt_Ov_Map[qo.id] || "auto";
		let is_Active = false;
		let is_Done = ov_St === "done";
		if(qo.node_Id)
		{
			const nd = node_Decisions.get(qo.node_Id);
			is_Active = Boolean(nd && nd.routed);
		}
		else
		{
			if(ov_St === "include") { is_Active = true; }
			else if(ov_St === "skip" || ov_St === "done") { is_Active = false; }
			else if(opts.route_Mode === "full") { is_Active = true; }
			else if(opts.route_Mode === "speedrun") { is_Active = false; }
			else { is_Active = Boolean(qo.common_Along_Path); }

			if(is_Active)
			{
				const mult = val_Info.row ? Math.max(1.0, (Number(val_Info.row.total_Experience || 0) / Math.max(1, Number(val_Info.row.base_Experience || 1))) * 0.72) : 1.5;
				const opt_Wt = Number(qo.xp || 0) * mult * wt_Per_XP_Live;
				total_Opt_Wt += opt_Wt;
				total_Combat_Sec += Number(qo.est_Sec || 12);
			}
		}
		resolved_Opt_States.push({
			opt: qo,
			override: ov_St,
			active: is_Active,
			done: is_Done
		});
	}

	const total_Sec = total_Travel_Sec + total_Interact_Sec + total_Combat_Sec;
	const total_Min = Math.max(0.1, total_Sec / 60.0);
	const total_Wt = val_Info.row_Base_Wt + total_Opt_Wt;

	return {
		quest: quest,
		opts: opts,
		phys: phys,
		val_Info: val_Info,
		wt_Threshold: wt_Threshold,
		cell_Map: cell_Map,
		steps: steps,
		node_Decisions: node_Decisions,
		resolved_Optionals: resolved_Opt_States,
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
			est_WT: Number((total_Wt / total_Min).toFixed(2))
		}
	};
}

function get_Quest_Node_Visual_Style(node)
{
	switch(node.type)
	{
		case "entrance":     return { fill: "#22c55e", stroke: "#052e16", glyph: "IN",  r: 12 };
		case "objective":    return { fill: "#f59e0b", stroke: "#451a03", glyph: "★",   r: 13 };
		case "optional":     return { fill: "#a855f7", stroke: "#3b0764", glyph: "☆",   r: 11 };
		case "chest":        return { fill: "#eab308", stroke: "#422006", glyph: "C",   r: 10 };
		case "collectable":  return { fill: "#14b8a6", stroke: "#042f2e", glyph: "♦",   r: 8.5 };
		case "key":          return { fill: "#fbbf24", stroke: "#451a03", glyph: "K",   r: 10 };
		case "crest":        return { fill: "#10b981", stroke: "#022c22", glyph: "◈",   r: 10 };
		case "crest_socket": return { fill: "#059669", stroke: "#022c22", glyph: "◎",   r: 9.5 };
		case "lever":        return { fill: "#38bdf8", stroke: "#082f49", glyph: "L",   r: 10 };
		case "puzzle_tile":
		case "puzzle_mirror":return { fill: "#818cf8", stroke: "#1e1b4b", glyph: "❖",   r: 10 };
		case "encounter":    return { fill: "#ef4444", stroke: "#450a0a", glyph: "⚔",   r: 10.5 };
		case "trap":         return { fill: "#f97316", stroke: "#431407", glyph: "!",   r: 8.5 };
		case "shrine":       return { fill: "#60a5fa", stroke: "#172554", glyph: "S",   r: 10 };
		case "door":
		{
			const dk = node.door_Kind || "closed";
			if(dk === "locked_key")   { return { fill: "#f59e0b", stroke: "#0f172a", glyph: "🔒", r: 9.5 }; }
			if(dk === "lever" || dk === "multi_lever") { return { fill: "#0ea5e9", stroke: "#0f172a", glyph: "⛓", r: 9.5 }; }
			if(dk === "encounter")    { return { fill: "#dc2626", stroke: "#0f172a", glyph: "⛔", r: 9.5 }; }
			if(dk === "rune")         { return { fill: "#c084fc", stroke: "#0f172a", glyph: "R",  r: 9.5 }; }
			if(dk === "crest_socket") { return { fill: "#10b981", stroke: "#0f172a", glyph: "◈",  r: 9.5 }; }
			if(dk === "secret")       { return { fill: "#94a3b8", stroke: "#0f172a", glyph: "?",  r: 9.5 }; }
			return { fill: "#cbd5e1", stroke: "#0f172a", glyph: "D", r: 8.5 };
		}
		default: return { fill: "#94a3b8", stroke: "#0f172a", glyph: "•", r: 8.5 };
	}
}

function populate_Quest_Interior_Controls(quest)
{
	const q_Sel = document.getElementById("qm_Quest_Select");
	if(q_Sel)
	{
		const keys = get_Available_Quest_Interior_Keys();
		if(q_Sel.options.length !== keys.length)
		{
			q_Sel.innerHTML = keys.map(k =>
			{
				const qd = DDO_QUEST_INTERIOR_DATA[k];
				return "<option value = \"" + escape_HTML_Attribute(k) + "\">" + escape_HTML_Attribute(k) + " (L" + (qd.level || "?") + " · " + escape_HTML_Attribute(qd.parent_Hub || "") + ")</option>";
			}).join("");
		}
		q_Sel.value = active_Quest_Interior_Key;
	}
	const f_Sel = document.getElementById("qm_Floor_Select");
	if(f_Sel && quest)
	{
		const prev_Val = f_Sel.value || "all";
		const f_Opts = ["<option value = \"all\">All Z Floors (" + quest.z_Min + "m .. " + quest.z_Max + "m)</option>"];
		const fls = Array.isArray(quest.floors) ? quest.floors : [];
		for(let i = 0; i < fls.length; i++)
		{
			f_Opts.push("<option value = \"" + escape_HTML_Attribute(fls[i].id) + "\">" + escape_HTML_Attribute(fls[i].label) + "</option>");
		}
		if(f_Sel.dataset.questId !== quest.id)
		{
			f_Sel.innerHTML = f_Opts.join("");
			f_Sel.dataset.questId = quest.id;
			f_Sel.value = "all";
		}
		else if(prev_Val)
		{
			f_Sel.value = prev_Val;
		}
	}
}

function open_Quest_Interior_Map(quest_Name, return_Hub = "")
{
	const key = resolve_Quest_Interior_Key(quest_Name);
	if(!key) { return false; }
	active_Quest_Interior_Key = key;
	const q = DDO_QUEST_INTERIOR_DATA[key];
	active_Quest_Interior_Return_Hub = return_Hub || (q && q.parent_Hub) || active_Hub_Map_Key || "Marketplace";
	if(typeof hub_Map_User_Locked_View_Layer !== "undefined") { hub_Map_User_Locked_View_Layer = true; }
	if(typeof active_Hub_Map_View_Layer !== "undefined") { active_Hub_Map_View_Layer = "quest"; }
	if(typeof reset_Hub_Map_Zoom_Pan === "function") { reset_Hub_Map_Zoom_Pan(); }
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
	return true;
}

function exit_Quest_Interior_To_Hub()
{
	const q = (typeof DDO_QUEST_INTERIOR_DATA !== "undefined") ? DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key] : null;
	const dest = active_Quest_Interior_Return_Hub || (q && q.parent_Hub) || "Marketplace";
	if(typeof DDO_HUB_MAP_DATA !== "undefined" && DDO_HUB_MAP_DATA[dest])
	{
		active_Hub_Map_Key = dest;
		active_Hub_Map_View_Layer = "hub";
		if(typeof reset_Hub_Map_Zoom_Pan === "function") { reset_Hub_Map_Zoom_Pan(); }
		if(typeof populate_Hub_Map_Arrival_Dropdown === "function") { populate_Hub_Map_Arrival_Dropdown(); }
		render_Hub_Map_Tab();
	}
	else if(typeof set_Hub_Map_View_Layer === "function")
	{
		set_Hub_Map_View_Layer("world");
	}
}

function on_Quest_Interior_Select_Changed(new_Key)
{
	if(!new_Key) { return; }
	open_Quest_Interior_Map(new_Key, "");
}

function show_Quest_Interior_Node_Tooltip(ev, node_Id)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const sol = quest_Interior_Last_Solution;
	if(!tip || !sol) { return; }
	const node = (sol.quest.nodes || []).find(n => n.id === node_Id);
	if(!node) { return; }
	const dec = sol.node_Decisions.get(node.id) || { routed: false, step_Num: 0, reason: "" };
	const w_Rec = sol.val_Info.node_Weights.get(node.id);
	const i_Sec = get_Node_Interaction_Sec(node);
	const c_Sec = Number(node.combat_Sec || 0);

	const status_Badge = dec.routed
		? (dec.step_Num > 0
			? ("<span style = \"color:#4ade80; font-weight:700;\">✓ Routed · Step #" + dec.step_Num + "</span>")
			: "<span style = \"color:#38bdf8; font-weight:700;\">✓ Active En Route</span>")
		: "<span style = \"color:#f87171; font-weight:700;\">✕ Skipped</span>";

	const reqs = Array.isArray(node.requires) ? node.requires : [];
	const req_Names = reqs.map(r =>
	{
		const rn = (sol.quest.nodes || []).find(x => x.id === r);
		return rn ? rn.label : r;
	});
	const unlocks = Array.isArray(node.unlocks) ? node.unlocks : [];
	const unl_Names = unlocks.map(u =>
	{
		const un = (sol.quest.nodes || []).find(x => x.id === u);
		return un ? un.label : u;
	});

	let html = "<div class = \"hm_Tip_Title\">" + escape_HTML_Attribute(node.label) + "</div>"
		+ "<div class = \"hm_Tip_Sub\">" + status_Badge + " · Cell #" + node.cell + " · Z = " + Number(node.z || 0).toFixed(1) + "m</div>";
	if(node.detail)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px;\">" + escape_HTML_Attribute(node.detail) + "</div>";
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
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#fb923c;\">🔒 Requires: " + escape_HTML_Attribute(req_Names.join(" + ")) + "</div>";
	}
	if(unl_Names.length > 0)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:2px; color:#38bdf8;\">🔓 Unlocks: " + escape_HTML_Attribute(unl_Names.join(", ")) + "</div>";
	}
	if(dec.reason)
	{
		html += "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px;\"><strong>Decision:</strong> " + escape_HTML_Attribute(dec.reason) + "</div>";
	}

	tip.innerHTML = html;
	tip.style.display = "block";
	if(typeof move_Hub_Map_Tooltip === "function") { move_Hub_Map_Tooltip(ev); }
}

function render_Quest_Interior_Optionals_Menu(quest, sol)
{
	const bar = document.getElementById("qm_Optionals_Bar");
	if(!bar) { return; }
	const list = (sol && Array.isArray(sol.resolved_Optionals)) ? sol.resolved_Optionals : [];
	if(list.length === 0)
	{
		bar.style.display = "none";
		bar.innerHTML = "";
		return;
	}
	const qk = escape_HTML_Attribute(quest.quest_Name).replace(/'/g, "\\'");
	const any_Ov = list.some(x => x.override !== "auto");
	const chips = list.map(rec =>
	{
		const o = rec.opt;
		const st = rec.override;
		const cls = rec.done ? "is_Done" : (rec.active ? "is_Included" : "is_Skipped");
		const badge_Txt = st === "done" ? "✔ Done"
			: (st === "include" ? "✓ Forced On"
			: (st === "skip" ? "✕ Forced Off"
			: (rec.active ? (o.node_Id ? "Auto: Routed" : "Auto: Along Path") : (o.node_Id ? "Auto: Skip" : "Auto: Off-Path"))));
		const kind_Icon = o.node_Id ? "📍" : (o.multi_Kill ? "⚔" : "☆");
		const safe_Id = escape_HTML_Attribute(o.id).replace(/'/g, "\\'");
		const xp_Txt = o.xp > 0 ? (" +" + o.xp.toLocaleString() + " XP" + (o.xp_Pct > 0 ? (" (" + o.xp_Pct + "%)") : "")) : "";
		const tip = o.title + xp_Txt + "\n" + (o.note || "") + "\nClick to cycle: Auto → Force Include → Force Skip → Completed (✔)";
		return "<button type = \"button\" class = \"qm_Opt_Chip " + cls + "\" onclick = \"cycle_Quest_Interior_Optional_State('" + qk + "', '" + safe_Id + "')\" title = \"" + escape_HTML_Attribute(tip) + "\">"
			+ "<span class = \"qm_Opt_Icon\">" + kind_Icon + "</span>"
			+ "<span class = \"qm_Opt_Title\">" + escape_HTML_Attribute(o.title) + "</span>"
			+ (o.xp_Pct > 0 ? ("<span class = \"qm_Opt_XP\">+" + o.xp_Pct + "%</span>") : "")
			+ "<span class = \"qm_Opt_State\">" + badge_Txt + "</span>"
			+ "</button>";
	});
	bar.style.display = "flex";
	bar.innerHTML = "<span class = \"qm_Opt_Header\"><strong>☆ In-Quest Optionals</strong> <span class = \"pl_Sub_Hint\">(click to override Auto / mark ✔ Done; multi-kill optionals stay off-map):</span></span>"
		+ "<div class = \"qm_Opt_Chips_Wrap\">" + chips.join("")
		+ (any_Ov ? ("<button type = \"button\" class = \"inline_Small_Button\" onclick = \"reset_Quest_Interior_Optional_Overrides('" + qk + "')\" title = \"Reset all optional overrides back to Auto weighting\">Reset Auto</button>") : "")
		+ "</div>";
}

function render_Pit_Vertical_Schematic_SVG(quest, sol)
{
	const W = 900, H = 668;
	const jui_Dec = sol && sol.node_Decisions ? sol.node_Decisions.get("opt_juiblex") : null;
	const jui_Routed = Boolean(jui_Dec && jui_Dec.routed);

	const tiers = [
		{ id:"L1_top",     y:48,  h:96,  col:"#38bdf8", bg:"rgba(14,165,233,0.14)", title:"LAYER 1 · ENTRY & SECURITY CENTER", z:"Z: −155m to −198m",
		  left:"Entry Hall → Upper Main Shaft Drop",
		  right:"Security Control Room: Color-Coded Rune Switches\n• Blue = Furnace 1 · Yellow = Furnace 2 · Red = Furnace 3 · Green = Breaker\n• Central Rest Shrine", step:"#1" },
		{ id:"L2_furn1",   y:158, h:96,  col:"#fbbf24", bg:"rgba(245,158,11,0.14)", title:"LAYER 2 · FURNACE ROOM 1 (NORTH)", z:"Z: −200m to −228m",
		  left:"North Branch from Security Center (Blue Rune)",
		  right:"Valve Sequence 1 → 2 → 3 → Steam Vent Jump\n• Watch Troglodytes & Oozes (bring Muckbane / Bludgeon)", step:"#2" },
		{ id:"L3_furn2",   y:268, h:96,  col:"#fb923c", bg:"rgba(249,115,22,0.14)", title:"LAYER 3 · FURNACE ROOM 2 (EAST)", z:"Z: −230m to −258m",
		  left:"East Branch from Security Center (Yellow Rune)",
		  right:"Pipe Ledges & Dual Valve Walkways\n• Return up shaft or drop to Furnace 3 via Security Center", step:"#3" },
		{ id:"L4_breaker", y:378, h:124, col:"#34d399", bg:"rgba(16,185,129,0.14)", title:"LAYER 4 · FURNACE 3 (SOUTH) & MAIN BREAKER", z:"Z: −260m to −290m",
		  left:"Furnace 3 (Red Rune): Timed Steam-Jet Ascent\nMain Breaker (Green Rune): 4-Switch Circuit",
		  right:"Optimal Order: Flip Breaker Valves → Restore Power → End Chest!\n• Tip: Open Puzzle Solver for quick Furnace 3 & Breaker step checklist", step:"#4–5" },
		{ id:"L5_abyss",   y:518, h:112, col:"#c084fc", bg:"rgba(168,85,247,0.16)", title:"LAYER 5 · MAIN SHAFT ABYSS (AVATAR OF JUIBLEX)", z:"Z: −295m to −345m",
		  left:"Feather-Fall Drop straight down Central Shaft",
		  right:(jui_Routed ? "✓ ROUTED: Slay Avatar of Juiblex (+35% Opt XP) + Bonus Chest!" : "✕ SKIPPED (toggle in Optionals above to include Avatar of Juiblex +35% XP & Chest)"), step:(jui_Routed ? "OPT ✓" : "OPT") }
	];

	const parts = [];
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
		const is_Dim = (t.id === "L5_abyss" && !jui_Routed);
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
	return { width: W, height: H, html: parts.join("") };
}

function render_Quest_Interior_Map_View()
{
	if(typeof DDO_QUEST_INTERIOR_DATA === "undefined") { return; }
	if(!DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key])
	{
		const keys = get_Available_Quest_Interior_Keys();
		if(keys.length === 0) { return; }
		active_Quest_Interior_Key = keys[0];
	}
	const quest = DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key];
	populate_Quest_Interior_Controls(quest);

	const pit_Btn = document.getElementById("qm_Pit_Schematic_Btn");
	const is_Pit_Schem = quest.schematic_Mode === "pit_vertical";
	if(pit_Btn)
	{
		pit_Btn.style.display = is_Pit_Schem ? "inline-block" : "none";
		pit_Btn.classList.toggle("primary_Action_Btn", is_Pit_Schem && quest_Interior_Pit_Schematic_Active);
		pit_Btn.textContent = (is_Pit_Schem && quest_Interior_Pit_Schematic_Active) ? "📐 Vertical Schematic (On)" : "📐 Pit Vertical Schematic";
	}
	const puz_Btn = document.getElementById("qm_Open_Puzzle_Solver_Btn");
	if(puz_Btn)
	{
		const has_Puz = (typeof has_Puzzle_Guide_For_Quest === "function") && has_Puzzle_Guide_For_Quest(quest.quest_Name);
		puz_Btn.style.display = has_Puz ? "inline-block" : "none";
	}

	const opts = get_Quest_Interior_Options_From_UI();
	const sol = solve_Optimal_Quest_Interior_Route(active_Quest_Interior_Key, opts);
	quest_Interior_Last_Solution = sol;
	if(!sol) { return; }

	render_Quest_Interior_Optionals_Menu(quest, sol);

	const svg_El = document.getElementById("hm_Overlay_SVG");
	const sum_El = document.getElementById("hm_Summary_Bar");
	const leg_El = document.getElementById("hm_Legend_Strip");
	const strip_El = document.getElementById("hm_Route_Order_Strip");
	const sel_Bar = document.getElementById("hm_Selected_Pin_Bar");
	const back_Btn = document.getElementById("hm_Floating_Back_Btn");
	if(sel_Bar) { sel_Bar.style.display = "none"; }
	if(back_Btn)
	{
		const ret = active_Quest_Interior_Return_Hub || quest.parent_Hub || "Marketplace";
		back_Btn.textContent = "← Back to " + ret;
		back_Btn.title = "Return to the " + ret + " hub map";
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
			sum_El.innerHTML = "<span><strong>📐 The Pit — 5-Tier Vertical Elevation Schematic</strong> <span class = \"pl_Sub_Hint\">(756 3D .dat cells · −155m to −345m · Click any tier to isolate its 3D floor)</span></span>"
				+ "<span>Est. Time: <strong>" + sm.total_Min.toFixed(2) + "m</strong></span>"
				+ "<span>Live Weight: <strong>" + sm.total_Wt.toFixed(2) + "</strong> · <strong>" + sm.est_WT.toFixed(2) + " W/T</strong></span>";
		}
		if(strip_El) { strip_El.style.display = "none"; }
		if(leg_El)
		{
			leg_El.innerHTML = "<span><strong>The Pit Rune Order:</strong> Blue → Furnace 1 · Yellow → Furnace 2 · Red → Furnace 3 · Green → Main Breaker · Bottom Shaft → Optional Avatar of Juiblex</span>";
		}
		return;
	}

	svg_El.setAttribute("viewBox", "0 0 " + quest.width + " " + quest.height);
	svg_El.style.aspectRatio = quest.width + " / " + quest.height;

	// Determine active floor Z range
	let floor_Z_Min = -Infinity;
	let floor_Z_Max = Infinity;
	if(opts.floor_Filter !== "all" && Array.isArray(quest.floors))
	{
		const fl = quest.floors.find(f => f.id === opts.floor_Filter);
		if(fl) { floor_Z_Min = fl.z_Min; floor_Z_Max = fl.z_Max; }
	}
	const in_Floor = (z) => (z >= floor_Z_Min && z <= floor_Z_Max);

	const parts = [];
	parts.push("<defs>"
		+ "<marker id = \"qm_Arrow\" viewBox = \"0 0 10 10\" refX = \"8.2\" refY = \"5\" markerWidth = \"5.6\" markerHeight = \"5.6\" orient = \"auto-start-reverse\">"
		+ "<path d = \"M 0.5 1 L 9.5 5 L 0.5 9 L 2.8 5 z\" fill = \"#38bdf8\" stroke = \"#020617\" stroke-width = \"0.8\" paint-order = \"stroke\"/>"
		+ "</marker>"
		+ "<marker id = \"qm_Wire_Arrow\" viewBox = \"0 0 10 10\" refX = \"8\" refY = \"5\" markerWidth = \"5\" markerHeight = \"5\" orient = \"auto\">"
		+ "<path d = \"M 0 1.5 L 9 5 L 0 8.5 z\" fill = \"#fbbf24\"/>"
		+ "</marker>"
		+ "</defs>");

	// 1. Cropped Pin-Free Native .dat Dungeon Map Base
	parts.push("<image class = \"hm_SVG_Base_Image\" href = \"" + escape_HTML_Attribute(quest.image) + "\" x = \"0\" y = \"0\" width = \"" + quest.width + "\" height = \"" + quest.height + "\" preserveAspectRatio = \"none\"/>");

	// 2. Subtle 3D EnvCell Multi-Floor Portal Graph & Water/Lava/Ladder Highlights
	const cell_Map = sol.cell_Map;
	const edge_Lines = [];
	const seen_Edges = new Set();
	for(let i = 0; i < quest.cells.length; i++)
	{
		const c = quest.cells[i];
		const c_In = in_Floor(c.z);
		const nbrs = c.nbrs || [];
		for(let k = 0; k < nbrs.length; k++)
		{
			const nb_Id = Number(nbrs[k]);
			const ek = c.id < nb_Id ? (c.id + "|" + nb_Id) : (nb_Id + "|" + c.id);
			if(seen_Edges.has(ek)) { continue; }
			seen_Edges.add(ek);
			const nb = cell_Map.get(nb_Id);
			if(!nb) { continue; }
			const on_F = c_In || in_Floor(nb.z);
			const col = (c.water || nb.water) ? "rgba(56,189,248,0.38)" : ((c.lava || nb.lava) ? "rgba(249,115,22,0.42)" : "rgba(148,163,184,0.22)");
			const op = on_F ? "1" : "0.18";
			edge_Lines.push("<line x1 = \"" + c.u + "\" y1 = \"" + c.v + "\" x2 = \"" + nb.u + "\" y2 = \"" + nb.v + "\" stroke = \"" + col + "\" stroke-width = \"1.6\" opacity = \"" + op + "\"/>");
		}
	}
	parts.push("<g class = \"qm_EnvCell_Mesh\" pointer-events = \"none\">" + edge_Lines.join("") + "</g>");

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
				wire_Parts.push("<path d = \"M " + src.u + "," + src.v + " Q " + cx.toFixed(1) + "," + cy.toFixed(1) + " " + dst.u + "," + dst.v + "\" fill = \"none\" stroke = \"" + col + "\" stroke-width = \"1.5\" stroke-dasharray = \"4 3\" opacity = \"0.62\"/>");
			}
		}
		parts.push("<g class = \"qm_Wiring_Layer\" pointer-events = \"none\">" + wire_Parts.join("") + "</g>");
	}

	// 4. Weighted Optimal In-Quest 3D Route Polylines (with head/tail directional chevrons!)
	const route_Parts = [];
	const steps = sol.steps || [];
	for(let s = 0; s < steps.length; s++)
	{
		const st = steps[s];
		const pc = st.path_Cells || [];
		if(pc.length < 2) { continue; }
		const pts = [];
		for(let k = 0; k < pc.length; k++)
		{
			const c = cell_Map.get(pc[k]);
			if(c) { pts.push({ u: c.u, v: c.v, z: c.z }); }
		}
		if(pts.length < 2) { continue; }
		const d_Attr = pts.map((p, idx) => (idx === 0 ? "M " : "L ") + p.u.toFixed(1) + "," + p.v.toFixed(1)).join(" ");
		// Color progression from bright cyan (early) -> emerald (mid) -> warm amber (late) so overlapping return corridors are visually readable!
		const prog = steps.length > 1 ? (s / (steps.length - 1)) : 0;
		const leg_Color = s === 0 ? "#38bdf8" : (prog < 0.5 ? "#22d3ee" : (prog < 0.85 ? "#34d399" : "#fbbf24"));
		const leg_Op = s === 0 ? "0.96" : "0.84";
		const leg_W = s === 0 ? "3.4" : "2.6";
		route_Parts.push("<path d = \"" + d_Attr + "\" fill = \"none\" stroke = \"rgba(2,6,23,0.88)\" stroke-width = \"" + (Number(leg_W) + 2.6) + "\" stroke-linecap = \"round\" stroke-linejoin = \"round\" opacity = \"" + leg_Op + "\"/>");
		route_Parts.push("<path d = \"" + d_Attr + "\" fill = \"none\" stroke = \"" + leg_Color + "\" stroke-width = \"" + leg_W + "\" stroke-linecap = \"round\" stroke-linejoin = \"round\" opacity = \"" + leg_Op + "\"/>");

		// Mid-segment directional chevron so travel flow is unmistakable
		const mid_I = Math.floor(pts.length / 2);
		const pA = pts[Math.max(0, mid_I - 1)];
		const pB = pts[Math.min(pts.length - 1, mid_I)];
		const ang = Math.atan2(pB.v - pA.v, pB.u - pA.u) * (180 / Math.PI);
		const mx = (pA.u + pB.u) * 0.5;
		const my = (pA.v + pB.v) * 0.5;
		route_Parts.push("<polygon points = \"4.8,0 -3.2,-3.4 -1.4,0 -3.2,3.4\" fill = \"" + leg_Color + "\" stroke = \"#020617\" stroke-width = \"0.9\" transform = \"translate(" + mx.toFixed(1) + "," + my.toFixed(1) + ") rotate(" + ang.toFixed(1) + ")\"/>");
	}
	parts.push("<g class = \"qm_Route_Layer\" pointer-events = \"none\">" + route_Parts.join("") + "</g>");

	// 5. Interactive Dungeon Nodes (Doors, Keys, Levers, Crests/Sockets, Objectives, Optionals, Chests, Collectables, Traps, Shrines)
	// Outer <g transform="translate(u,v)"> positions the pin; inner <g class="qm_Node_Pin_Inner"> handles zoom-invariant CSS scaling cleanly!
	const node_Parts = [];
	const nodes = quest.nodes || [];
	for(let i = 0; i < nodes.length; i++)
	{
		const n = nodes[i];
		const dec = sol.node_Decisions.get(n.id) || { routed: false, step_Num: 0 };
		const st = get_Quest_Node_Visual_Style(n);
		const on_F = in_Floor(n.z);
		const op = !on_F ? "0.24" : (dec.routed ? "1.0" : "0.52");
		const safe_Id = escape_HTML_Attribute(n.id).replace(/'/g, "\\'");

		let g = "<g class = \"qm_Node_Pos\" transform = \"translate(" + n.u + "," + n.v + ")\">"
			+ "<g class = \"qm_Node_Pin_Inner" + (dec.routed ? " is_Routed" : " is_Skipped") + "\" opacity = \"" + op + "\" style = \"cursor:pointer;\""
			+ " onmouseenter = \"show_Quest_Interior_Node_Tooltip(event, '" + safe_Id + "')\""
			+ " onmousemove = \"move_Hub_Map_Tooltip(event)\""
			+ " onmouseleave = \"hide_Hub_Map_Tooltip()\">";

		if(n.type === "door")
		{
			const r = st.r;
			g += "<rect x = \"" + (-r) + "\" y = \"" + (-r) + "\" width = \"" + (r * 2) + "\" height = \"" + (r * 2) + "\" rx = \"3\" fill = \"" + st.fill + "\" stroke = \"" + (dec.routed ? "#ffffff" : "#475569") + "\" stroke-width = \"1.6\"/>";
		}
		else
		{
			g += "<circle cx = \"0\" cy = \"0\" r = \"" + st.r + "\" fill = \"" + st.fill + "\" stroke = \"" + (dec.routed ? "#ffffff" : "#64748b") + "\" stroke-width = \"" + (dec.routed ? "2" : "1.3") + "\"/>";
		}
		const fs = st.glyph.length > 1 ? "7.4" : "9.5";
		g += "<text x = \"0\" y = \"3.2\" text-anchor = \"middle\" font-size = \"" + fs + "\" font-weight = \"800\" fill = \"#0f172a\" pointer-events = \"none\">" + escape_HTML_Attribute(st.glyph) + "</text>";

		if(dec.step_Num > 0)
		{
			g += "<circle cx = \"" + (st.r * 0.88).toFixed(1) + "\" cy = \"" + (-st.r * 0.88).toFixed(1) + "\" r = \"7.2\" fill = \"#0f172a\" stroke = \"#38bdf8\" stroke-width = \"1.5\"/>"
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

	svg_El.innerHTML = parts.join("");

	// 6. Summary Bar + Step-by-Step Itinerary Strip + Legend
	const sm = sol.summary;
	if(sum_El)
	{
		const mode_Lbl = opts.route_Mode === "speedrun" ? "Speedrun (Objectives Only)" : (opts.route_Mode === "full" ? "Full Clear (All)" : ("Auto Optimal (ΔW/T ≥ " + sol.wt_Threshold.toFixed(2) + ")"));
		sum_El.innerHTML = "<span><strong>🏰 " + escape_HTML_Attribute(quest.quest_Name) + "</strong> <span class = \"pl_Sub_Hint\">(" + escape_HTML_Attribute(quest.area_Name) + " · " + quest.dat_Stats.cells + " 3D .dat cells · " + quest.z_Min + "m.." + quest.z_Max + "m)</span></span>"
			+ "<span>Mode: <strong>" + escape_HTML_Attribute(mode_Lbl) + "</strong></span>"
			+ "<span>Distance: <strong>" + sm.total_Dist_M + "m</strong></span>"
			+ "<span>Est. Time: <strong>" + sm.total_Min.toFixed(2) + "m</strong> <span class = \"pl_Sub_Hint\">(Run " + sm.travel_Sec + "s · Interact " + sm.interact_Sec + "s · Combat " + sm.combat_Sec + "s)</span></span>"
			+ "<span>Live Weight: <strong>" + sm.total_Wt.toFixed(2) + "</strong> <span class = \"pl_Sub_Hint\">(Base " + sm.base_Wt.toFixed(2) + " + Opt/Loot +" + sm.opt_Wt.toFixed(2) + ")</span> · <strong>" + sm.est_WT.toFixed(2) + " W/T</strong></span>";
	}
	if(strip_El)
	{
		strip_El.style.display = "flex";
		const chips = steps.map(st =>
		{
			const wt_Bit = st.delta_Wt > 0 ? (" · +" + st.delta_Wt.toFixed(2) + "w") : "";
			const safe_Id = escape_HTML_Attribute(st.node.id).replace(/'/g, "\\'");
			return "<span class = \"hm_Route_Chip qm_Route_Chip\" onmouseenter = \"show_Quest_Interior_Node_Tooltip(event, '" + safe_Id + "')\" onmouseleave = \"hide_Hub_Map_Tooltip()\">"
				+ "<strong>#" + st.step_Num + "</strong> " + escape_HTML_Attribute(st.node.label)
				+ " <span class = \"pl_Sub_Hint\">(" + Math.round(st.dist_M) + "m · " + Math.round(st.total_Sec) + "s" + wt_Bit + ")</span></span>";
		});
		strip_El.innerHTML = "<strong>Quest Route (" + steps.length + " steps):</strong> " + chips.join(" → ");
	}
	if(leg_El)
	{
		leg_El.innerHTML = "<span><span class = \"qm_Leg_Dot\" style = \"background:#22c55e;\"></span> Entrance</span>"
			+ "<span><span class = \"qm_Leg_Dot\" style = \"background:#f59e0b;\"></span> Main Objective (★)</span>"
			+ "<span><span class = \"qm_Leg_Dot\" style = \"background:#a855f7;\"></span> Optional (☆)</span>"
			+ "<span><span class = \"qm_Leg_Dot\" style = \"background:#eab308;\"></span> Chest (C · 3s)</span>"
			+ "<span><span class = \"qm_Leg_Dot\" style = \"background:#14b8a6;\"></span> Collectable (♦ · 0.2s)</span>"
			+ "<span><span class = \"qm_Leg_Dot\" style = \"background:#fbbf24;\"></span> Key (K · 0.2s)</span>"
			+ "<span><span class = \"qm_Leg_Dot\" style = \"background:#38bdf8;\"></span> Lever/Valve (L · 3s)</span>"
			+ "<span><span class = \"qm_Leg_Dot\" style = \"background:#10b981;\"></span> Crest/Socket (◈ · 0.2s)</span>"
			+ "<span><span class = \"qm_Leg_Dot\" style = \"background:#ef4444;\"></span> Encounter (⚔)</span>"
			+ "<span><span class = \"qm_Leg_Dot\" style = \"background:#f97316;\"></span> Trap (!)</span>"
			+ "<span><span class = \"qm_Leg_Dot\" style = \"background:#60a5fa;\"></span> Shrine (S)</span>"
			+ "<span class = \"hm_Attribution_Text\">3D EnvCell Graph &amp; Native Pin-Free Map from local .dat · Hover any pin for ΔW / ΔT &amp; unlock chain</span>";
	}
}
