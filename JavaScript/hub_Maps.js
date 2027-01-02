/* Interactive Hub Maps Data, Calibrated Quest/Portal Coordinates & Obstacle-Aware Road Waypoint Router */

// Populated on demand by JavaScript/map_Data_Loader.js from JavaScript/Map_Data/hubs/<slug>.js
const DDO_HUB_MAP_DATA = {};

// Bundled authentic in-game DDO pixel-art map legend icons (Images/Icons/Map/*.png)
const DDO_HUB_MAP_ICON_SPRITES = {
	hub:        "Images/Icons/Map/hub.png",
	wilderness: "Images/Icons/Map/wilderness.png",
	airship:    "Images/Icons/Map/airship.png",
	teleporter: "Images/Icons/Map/teleporter.png",
	teleport:   "Images/Icons/Map/teleport.png",
	door:       "Images/Icons/Map/door.png",
	raid:       "Images/Icons/Map/raid.png",
	raid_npc:   "Images/Icons/Map/raid.png",
	npc:        "Images/Icons/Map/npc.png",
	saga:       "Images/Icons/Map/saga.png",
	challenge:  "Images/Icons/Map/challenge.png",
	tavern:     "Images/Icons/Map/tavern.png",
	trainer:    "Images/Icons/Map/trainer.png",
	collector:  "Images/Icons/Map/collector.png",
	bank:       "Images/Icons/Map/bank.png",
	auction:    "Images/Icons/Map/auction.png",
	patron:     "Images/Icons/Map/patron.png",
	mailbox:    "Images/Icons/Map/mailbox.png",
	crafting:   "Images/Icons/Map/crafting.png",
	shrine:     "Images/Icons/Map/shrine.png",
	vendor:     "Images/Icons/Map/vendor.png",
	pawn:       "Images/Icons/Map/pawn.png",
	hireling:   "Images/Icons/Map/hireling.png",
	landmark:   "Images/Icons/Map/landmark.png",
	chest:      "Images/Icons/Map/chest.png"
};

let active_Hub_Map_Pin_Style = "pixel"; // "pixel" (Original DDO .dat icons) | "vector" (Remastered SVG)

function use_Pixel_Hub_Map_Icons()
{
	return active_Hub_Map_Pin_Style !== "vector";
}

function get_Hub_POI_Sprite_Key(category)
{
	const cat = String(category || "").toLowerCase();
	if(cat.includes("tavern")) { return "tavern"; }
	if(cat.includes("trainer")) { return "trainer"; }
	if(cat.includes("collector")) { return "collector"; }
	if(cat.includes("bank")) { return "bank"; }
	if(cat.includes("auction")) { return "auction"; }
	if(cat.includes("saga")) { return "saga"; }
	if(cat.includes("patron") || cat.includes("event") || cat.includes("reward")) { return "patron"; }
	if(cat.includes("mail")) { return "mailbox"; }
	if(cat.includes("craft") || cat.includes("alter") || cat.includes("altar") || cat.includes("forge")) { return "crafting"; }
	if(cat.includes("shrine")) { return "shrine"; }
	if(cat.includes("pawn")) { return "pawn"; }
	if(cat.includes("hireling")) { return "hireling"; }
	if(cat.includes("raid")) { return "raid"; }
	if(cat.includes("challenge")) { return "challenge"; }
	if(cat.includes("quest entrance")) { return "door"; }
	if(cat.includes("quest")) { return "npc"; }
	if(cat.includes("wilderness")) { return "wilderness"; }
	if(cat.includes("hub gate")) { return "hub"; }
	if(cat.includes("airship")) { return "airship"; }
	if(cat.includes("teleporter")) { return "teleporter"; }
	if(cat.includes("chest")) { return "chest"; }
	if(cat.includes("landmark") || cat === "poi") { return "landmark"; }
	if(cat.includes("shop") || cat.includes("vendor") || cat.includes("trader")) { return "vendor"; }
	return "landmark";
}

function get_Hub_Display_UV(pt)
{
	if(!pt) { return { u: 0, v: 0 }; }
	// All active hub maps (3D Textured Ortho, 3D Vector & Blend) render icons at exact true-3D projected (u, v).
	return { u: Number(pt.u || 0), v: Number(pt.v || 0) };
}

function convert_Hub_UV_To_Meters(hub_Data, u, v)
{
	if(!hub_Data || !hub_Data.calibration) { return { x: u, y: v }; }
	const cal = hub_Data.calibration;
	const orig_U = Number(u) + Number(hub_Data.crop_X || 0);
	const orig_V = Number(v) + Number(hub_Data.crop_Y || 0);
	return {
		x: Math.round((cal.ax * orig_U + cal.bx) * 10) / 10,
		y: Math.round((cal.ay * orig_V + cal.by) * 10) / 10
	};
}

function hub_UV_Distance_Meters(hub_Data, pt_A, pt_B)
{
	const mA = convert_Hub_UV_To_Meters(hub_Data, pt_A.u, pt_A.v);
	const mB = convert_Hub_UV_To_Meters(hub_Data, pt_B.u, pt_B.v);
	return Math.hypot(mB.x - mA.x, mB.y - mA.y);
}

const _hub_Waypoint_Matrix_Cache = new Map();
const _hub_Route_Leg_Cache = new Map();
const _hub_NavGrid_Parsed_Cache = new Map();
const _hub_NavGrid_Field_Cache = new Map();
const _hub_Vector_Carto_Cache = new Map();

function invalidate_Hub_Obstacle_Route_Cache(hub_Name = "")
{
	if(!hub_Name)
	{
		_hub_Waypoint_Matrix_Cache.clear();
		_hub_Route_Leg_Cache.clear();
		_hub_NavGrid_Parsed_Cache.clear();
		_hub_NavGrid_Field_Cache.clear();
		_hub_Vector_Carto_Cache.clear();
		if(typeof _hub_TP_Gate_Alias_Cache !== "undefined") { _hub_TP_Gate_Alias_Cache.clear(); }
		return;
	}
	_hub_Waypoint_Matrix_Cache.delete(hub_Name);
	_hub_NavGrid_Parsed_Cache.delete(hub_Name);
	if(typeof _hub_TP_Gate_Alias_Cache !== "undefined") { _hub_TP_Gate_Alias_Cache.delete(hub_Name); }
	const pfx = hub_Name + "|";
	for(const k of Array.from(_hub_Route_Leg_Cache.keys()))
	{
		if(k.startsWith(pfx)) { _hub_Route_Leg_Cache.delete(k); }
	}
	for(const k of Array.from(_hub_NavGrid_Field_Cache.keys()))
	{
		if(k.startsWith(pfx)) { _hub_NavGrid_Field_Cache.delete(k); }
	}
	for(const k of Array.from(_hub_Vector_Carto_Cache.keys()))
	{
		if(k.startsWith(pfx)) { _hub_Vector_Carto_Cache.delete(k); }
	}
}

/* ---------- Multi-Z Weighted Navigation Grid Pathfinder (2-Layer Z=0/Z=1, Jump/Feather Fall, Overpasses & String-Pulling) ---------- */
// Cell codes:
//   '.' = Blocked tall wall / outer curtain perimeter (impassable)
//   'o' = Open Z=0 street/plaza (1.0x)
//   'r' = Wall-buffer / narrow Z=0 (1.22x search bias to keep paths centered down streets)
//   'w' = Swimmable water Z=0 (2.6x)
//   'b' = Raised Z=1 platform/tent (1.0x; 1-way Feather Fall drop-down Z=1 -> Z=0 allowed)
//   'u' = Overpass Z=1 + Walkable Underpass Z=0 (1.0x on BOTH layers; 1-way drop-down Z=1 -> Z=0 off sides)
//   's' = Two-way Stairs / Ramp linking Z=0 <-> Z=1 (1.05x)
//   'j' = Jumpable low rooftop / stepped elevated terrace Z=1 (1.32x; climbable from Z=0 with sufficient Jump + flat-ledge mantle, 1-way drop-down Z=1 -> Z=0)
//   'l' = Survivable lava hazard Z=0 (5.5x heavy deterrent so routers always prefer safe bridges unless forced)

const _Z3D_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const _Z3D_DECODE = (function()
{
	const lut = new Int8Array(128);
	lut.fill(-1);
	for(let i = 0; i < _Z3D_ALPHA.length; i++) { lut[_Z3D_ALPHA.charCodeAt(i)] = i; }
	return lut;
})();

function _decode_RLE_Cell_Row(line, out_Arr, offset, cols, map_Ch)
{
	if(line.length === cols)
	{
		for(let x = 0; x < cols; x++) { out_Arr[offset + x] = map_Ch[line[x]] || 0; }
		return;
	}
	let x = 0, i = 0, len = line.length;
	while(i < len && x < cols)
	{
		const cc = line.charCodeAt(i);
		let cnt = 0;
		while(i < len && line.charCodeAt(i) >= 48 && line.charCodeAt(i) <= 57)
		{
			cnt = cnt * 10 + (line.charCodeAt(i) - 48);
			i++;
		}
		if(i >= len) { break; }
		const code = map_Ch[line[i++]] || 0;
		const run = cnt > 0 ? cnt : 1;
		const end = Math.min(cols, x + run);
		if(code !== 0)
		{
			for(; x < end; x++) { out_Arr[offset + x] = code; }
		}
		else
		{
			x = end;
		}
	}
}

function _decode_RLE_Z_Row(line, out_Arr, offset, cols, z_Base, z_Step)
{
	if(line.length === cols && line.indexOf("~") < 0)
	{
		for(let x = 0; x < cols; x++)
		{
			const c0 = line.charCodeAt(x);
			const idx0 = (c0 < 128) ? _Z3D_DECODE[c0] : -1;
			if(idx0 >= 0) { out_Arr[offset + x] = z_Base + idx0 * z_Step; }
		}
		return;
	}
	let x = 0, i = 0, len = line.length;
	while(i < len && x < cols)
	{
		let run = 1;
		if(line.charCodeAt(i) === 126) // '~' RLE escape: ~<count><char>
		{
			i++;
			let cnt = 0;
			while(i < len && line.charCodeAt(i) >= 48 && line.charCodeAt(i) <= 57)
			{
				cnt = cnt * 10 + (line.charCodeAt(i) - 48);
				i++;
			}
			run = cnt > 0 ? cnt : 1;
			if(i >= len) { break; }
		}
		const c0 = line.charCodeAt(i++);
		const idx0 = (c0 < 128) ? _Z3D_DECODE[c0] : -1;
		const end = Math.min(cols, x + run);
		if(idx0 >= 0)
		{
			const val = z_Base + idx0 * z_Step;
			for(; x < end; x++) { out_Arr[offset + x] = val; }
		}
		else
		{
			x = end;
		}
	}
}

function get_Parsed_Hub_NavGrid(hub_Name)
{
	if(_hub_NavGrid_Parsed_Cache.has(hub_Name))
	{
		return _hub_NavGrid_Parsed_Cache.get(hub_Name);
	}
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub || !hub.navGrid || !Array.isArray(hub.navGrid.grid) || hub.navGrid.grid.length === 0)
	{
		_hub_NavGrid_Parsed_Cache.set(hub_Name, null);
		return null;
	}
	const ng = hub.navGrid;
	const cs = Number(ng.cellSize || 10);
	const rows = Number(ng.rows || ng.grid.length);
	const cols = Number(ng.cols || ng.grid[0].length);
	const total = rows * cols;
	const cells = new Uint8Array(total);
	// Code enum: 0='.', 1='o', 2='r', 3='w', 4='b', 5='u', 6='s', 7='j', 8='l'
	const map_Ch = { ".": 0, "o": 1, "r": 2, "w": 3, "b": 4, "u": 5, "s": 6, "j": 7, "l": 8 };
	for(let y = 0; y < rows; y++)
	{
		const line = ng.grid[y];
		if(line) { _decode_RLE_Cell_Row(line, cells, y * cols, cols, map_Ch); }
	}
	// Decode optional 3D elevation grids (zBase + zStep * index) into flat Float32Arrays
	const has_3D = Boolean(ng.is3D && Array.isArray(ng.zGrid) && ng.zGrid.length === rows);
	let z0 = null;
	let z1 = null;
	if(has_3D)
	{
		const z_Base = Number(ng.zBase || 0);
		const z_Step = Number(ng.zStep || 1.0);
		z0 = new Float32Array(total);
		z1 = new Float32Array(total);
		z0.fill(-9999);
		z1.fill(-9999);
		const has_Top = Array.isArray(ng.zTopGrid) && ng.zTopGrid.length === rows;
		for(let y = 0; y < rows; y++)
		{
			const z_Row = ng.zGrid[y];
			const t_Row = has_Top ? ng.zTopGrid[y] : null;
			const off = y * cols;
			if(z_Row) { _decode_RLE_Z_Row(z_Row, z0, off, cols, z_Base, z_Step); }
			if(t_Row) { _decode_RLE_Z_Row(t_Row, z1, off, cols, z_Base, z_Step); }
		}
	}
	// Pre-tag which 'j' cells are stepped terrace collars adjacent (within 2 cells) to raised 'b' platforms (lower climb threshold!)
	const is_Terrace = new Uint8Array(total);
	for(let y = 0; y < rows; y++)
	{
		for(let x = 0; x < cols; x++)
		{
			if(cells[y * cols + x] !== 7) { continue; }
			let near_B = false;
			for(let dy = -2; dy <= 2 && !near_B; dy++)
			{
				const ny = y + dy;
				if(ny < 0 || ny >= rows) { continue; }
				for(let dx = -2; dx <= 2; dx++)
				{
					const nx = x + dx;
					if(nx >= 0 && nx < cols && cells[ny * cols + nx] === 4) { near_B = true; break; }
				}
			}
			if(near_B) { is_Terrace[y * cols + x] = 1; }
		}
	}
	const cal = hub.calibration || { ax: 0.5, ay: -0.5 };
	const step_Mx = Math.abs(Number(cal.ax || 0.5)) * cs;
	const step_My = Math.abs(Number(cal.ay || 0.5)) * cs;
	const step_M = (step_Mx + step_My) * 0.5;
	// Optional in-hub deck / floor teleporters (e.g. Guild Airship Top Deck <-> Below-Deck Cargo Hold lift)
	let teleport_Links = null;
	let teleport_Edge_Cost = null;
	if(Array.isArray(hub.teleports) && hub.teleports.length > 0)
	{
		teleport_Links = new Map();
		teleport_Edge_Cost = new Map();
		const snap_Walkable_Flat = (u_Px, v_Px) =>
		{
			const gx0 = Math.max(0, Math.min(cols - 1, Math.floor(Number(u_Px || 0) / cs)));
			const gy0 = Math.max(0, Math.min(rows - 1, Math.floor(Number(v_Px || 0) / cs)));
			const f0 = gy0 * cols + gx0;
			if(cells[f0] !== 0) { return f0; }
			for(let rad = 1; rad <= 6; rad++)
			{
				for(let dy = -rad; dy <= rad; dy++)
				{
					const ny = gy0 + dy;
					if(ny < 0 || ny >= rows) { continue; }
					for(let dx = -rad; dx <= rad; dx++)
					{
						const nx = gx0 + dx;
						if(nx >= 0 && nx < cols && cells[ny * cols + nx] !== 0) { return ny * cols + nx; }
					}
				}
			}
			return f0;
		};
		const add_TP_Link = (fa, fb, cost_M, lbl) =>
		{
			if(fa === fb || fa < 0 || fb < 0) { return; }
			if(!teleport_Links.has(fa)) { teleport_Links.set(fa, []); }
			teleport_Links.get(fa).push({ to_Flat: fb, cost_M: cost_M, label: lbl || "Teleporter" });
			teleport_Edge_Cost.set(fa + "|" + fb, cost_M);
		};
		for(let ti = 0; ti < hub.teleports.length; ti++)
		{
			const tp = hub.teleports[ti];
			if(!tp) { continue; }
			const fa = snap_Walkable_Flat(tp.from_U, tp.from_V);
			const fb = snap_Walkable_Flat(tp.to_U, tp.to_V);
			const cost_M = Math.max(2.0, Number(tp.cost_Sec || 2) * 8.0);
			add_TP_Link(fa, fb, cost_M, tp.label);
			if(tp.bidirectional !== false) { add_TP_Link(fb, fa, cost_M, tp.label); }
		}
	}
	const parsed = { cs: cs, cols: cols, rows: rows, total: total, cells: cells, is_Terrace: is_Terrace, step_M: step_M, has_3D: has_3D, zStep: Number(ng.zStep || 0), z0: z0, z1: z1, teleport_Links: teleport_Links, teleport_Edge_Cost: teleport_Edge_Cost };
	_hub_NavGrid_Parsed_Cache.set(hub_Name, parsed);
	return parsed;
}

function get_Effective_NavGrid_Jump_Profile(mob_Cfg, is_Mounted = false)
{
	const mounted = Boolean(is_Mounted);
	const jp = (typeof get_Jump_Physics_Profile === "function")
		? Object.assign({}, get_Jump_Physics_Profile(mob_Cfg, mounted))
		: { jump_Skill: 40, is_Mounted: mounted, can_Ledge_Grab: !mounted, direct_Height_M: 3.75, mantle_Reach_M: mounted ? 0 : 2.05, ledge_Grab_M: mounted ? 3.75 : 5.80, feather_Fall: true, descent_MPS: 5.17, can_Jump_Terrace: true, can_Vault_Low_Roof: !mounted, drop_Penalty_M: 1.2, cache_Tag: mounted ? "TFM" : "RFG" };
	const wp = (typeof get_Water_Physics_Profile === "function")
		? get_Water_Physics_Profile(mob_Cfg)
		: { water_Weight: 2.6, best_Water_MPS: 3.0, cache_Tag: "W26" };
	jp.water_Weight = Number(wp.water_Weight || 2.6);
	jp.water_MPS = Number(wp.best_Water_MPS || 3.0);
	jp.cache_Tag = String(jp.cache_Tag || "RFG") + "_" + String(wp.cache_Tag || "W26");
	return jp;
}

function navGrid_Can_Walk(code, z, jump_Prof, is_Terrace_Cell = 0)
{
	if(code === 0) { return false; }
	if(z === 0) { return code === 1 || code === 2 || code === 3 || code === 5 || code === 6 || code === 8; }
	if(code === 4 || code === 5 || code === 6) { return true; }
	if(code === 7)
	{
		if(!jump_Prof) { return true; }
		return is_Terrace_Cell ? Boolean(jump_Prof.can_Jump_Terrace) : Boolean(jump_Prof.can_Vault_Low_Roof);
	}
	return false;
}

function navGrid_Cell_Search_Weight(code, z, is_Terrace_Cell = 0, jump_Prof = null)
{
	if(z === 0)
	{
		if(code === 1 || code === 5) { return 1.0; }
		if(code === 6) { return 1.05; }
		if(code === 2) { return 1.22; }
		if(code === 3) { return (jump_Prof && jump_Prof.water_Weight) ? jump_Prof.water_Weight : 2.6; }
		if(code === 8) { return 5.5; }
		return 999;
	}
	if(code === 4 || code === 5) { return 1.0; }
	if(code === 6) { return 1.05; }
	if(code === 7) { return is_Terrace_Cell ? 1.12 : 1.32; }
	return 999;
}

function snap_Hub_Point_To_NavGrid_Node(ng, pt, jump_Prof)
{
	const gx0 = Math.max(0, Math.min(ng.cols - 1, Math.floor(Number(pt.u || 0) / ng.cs)));
	const gy0 = Math.max(0, Math.min(ng.rows - 1, Math.floor(Number(pt.v || 0) / ng.cs)));
	const f0 = gy0 * ng.cols + gx0;
	const c0 = ng.cells[f0];

	// Elevation-aware 3D snapping: when pt.oz is known (e.g., Harbor Haverdasher 185.3m vs Arachnophobia 144.9m!),
	// pick the nearest walkable cell & Z-layer matching pt.oz so elevated cliff quests NEVER snap to docks 40m below!
	const has_OZ = Boolean(ng.has_3D && ng.z0 && pt && pt.oz !== undefined && pt.oz !== null && Number.isFinite(Number(pt.oz)));
	if(has_OZ)
	{
		const target_OZ = Number(pt.oz);
		const step_M = ng.step_M || 3.0;
		let best_Id = -1;
		let best_Score = Infinity;
		for(let rad = 0; rad <= 8; rad++)
		{
			for(let dy = -rad; dy <= rad; dy++)
			{
				const ny = gy0 + dy;
				if(ny < 0 || ny >= ng.rows) { continue; }
				for(let dx = -rad; dx <= rad; dx++)
				{
					if(rad > 0 && Math.abs(dx) !== rad && Math.abs(dy) !== rad) { continue; }
					const nx = gx0 + dx;
					if(nx < 0 || nx >= ng.cols) { continue; }
					const nf = ny * ng.cols + nx;
					const cv = ng.cells[nf];
					if(cv === 0) { continue; }
					const h_Dist = Math.hypot(dx, dy) * step_M;
					for(let try_Z = 0; try_Z < 2; try_Z++)
					{
						if(!navGrid_Can_Walk(cv, try_Z, jump_Prof, ng.is_Terrace[nf])) { continue; }
						const node_Z = (try_Z === 1 && ng.z1 && ng.z1[nf] > -500) ? ng.z1[nf] : ng.z0[nf];
						if(node_Z < -500) { continue; }
						const z_Diff = Math.abs(node_Z - target_OZ);
						const score = h_Dist + z_Diff * 3.0 + (z_Diff > 6.5 ? 90.0 : 0.0);
						if(score < best_Score)
						{
							best_Score = score;
							best_Id = try_Z * ng.total + nf;
						}
					}
				}
			}
			// Early exit once we've found a clean same-elevation match within radius
			if(best_Id !== -1 && best_Score < (rad + 1) * step_M + 10.0) { return best_Id; }
		}
		if(best_Id !== -1) { return best_Id; }
	}

	const pref_Z = (pt.z === 1 || pt.z === 0) ? pt.z : ((c0 === 4 || c0 === 7) ? 1 : 0);
	if(navGrid_Can_Walk(c0, pref_Z, jump_Prof, ng.is_Terrace[f0]))
	{
		return pref_Z * ng.total + f0;
	}
	for(let pass = 0; pass < 2; pass++)
	{
		const try_Z = pass === 0 ? pref_Z : (1 - pref_Z);
		let best_Id = -1;
		let best_D2 = Infinity;
		for(let rad = 1; rad <= 8; rad++)
		{
			for(let dy = -rad; dy <= rad; dy++)
			{
				const ny = gy0 + dy;
				if(ny < 0 || ny >= ng.rows) { continue; }
				for(let dx = -rad; dx <= rad; dx++)
				{
					if(Math.abs(dx) !== rad && Math.abs(dy) !== rad) { continue; }
					const nx = gx0 + dx;
					if(nx < 0 || nx >= ng.cols) { continue; }
					const nf = ny * ng.cols + nx;
					if(navGrid_Can_Walk(ng.cells[nf], try_Z, jump_Prof, ng.is_Terrace[nf]))
					{
						const d2 = dx * dx + dy * dy;
						if(d2 < best_D2) { best_D2 = d2; best_Id = try_Z * ng.total + nf; }
					}
				}
			}
			if(best_Id !== -1) { return best_Id; }
		}
	}
	return -1;
}

// Module-level reusable typed-array scratch buffers for NavGrid Dijkstra / A* (eliminates 1.8 MB heap alloc per call!)
let _ng_Scratch_Heap_N = new Int32Array(4096);
let _ng_Scratch_Heap_C = new Float32Array(4096);
let _ng_Scratch_Closed = new Uint8Array(4096);
const _HUB_NAVGRID_FIELD_LRU_MAX = 28;

function get_Hub_NavGrid_Dijkstra_Field(hub_Name, ng, start_Id, jump_Prof)
{
	const j_Tag = jump_Prof ? jump_Prof.cache_Tag : "RF";
	const key = hub_Name + "|" + start_Id + "|" + j_Tag;
	const cached = _hub_NavGrid_Field_Cache.get(key);
	if(cached)
	{
		// True LRU refresh
		_hub_NavGrid_Field_Cache.delete(key);
		_hub_NavGrid_Field_Cache.set(key, cached);
		return cached;
	}

	const N = ng.total * 2;
	const dist = new Float32Array(N);
	dist.fill(1e9);
	const prev = new Int32Array(N);
	prev.fill(-1);
	if(_ng_Scratch_Closed.length < N) { _ng_Scratch_Closed = new Uint8Array(N); }
	else { _ng_Scratch_Closed.fill(0, 0, N); }
	const closed = _ng_Scratch_Closed;

	let h_Size = 0;
	const heap_Push = (node, cost) =>
	{
		if(h_Size >= _ng_Scratch_Heap_N.length)
		{
			const new_Cap = Math.max(h_Size * 2, N * 2);
			const nn = new Int32Array(new_Cap); nn.set(_ng_Scratch_Heap_N); _ng_Scratch_Heap_N = nn;
			const nc = new Float32Array(new_Cap); nc.set(_ng_Scratch_Heap_C); _ng_Scratch_Heap_C = nc;
		}
		let idx = h_Size++;
		while(idx > 0)
		{
			const par = (idx - 1) >> 1;
			if(_ng_Scratch_Heap_C[par] <= cost) { break; }
			_ng_Scratch_Heap_N[idx] = _ng_Scratch_Heap_N[par];
			_ng_Scratch_Heap_C[idx] = _ng_Scratch_Heap_C[par];
			idx = par;
		}
		_ng_Scratch_Heap_N[idx] = node;
		_ng_Scratch_Heap_C[idx] = cost;
	};
	const heap_Pop = () =>
	{
		const top = _ng_Scratch_Heap_N[0];
		const last_N = _ng_Scratch_Heap_N[--h_Size];
		const last_C = _ng_Scratch_Heap_C[h_Size];
		let idx = 0;
		const half = h_Size >> 1;
		while(idx < half)
		{
			let child = (idx << 1) + 1;
			if(child + 1 < h_Size && _ng_Scratch_Heap_C[child + 1] < _ng_Scratch_Heap_C[child]) { child++; }
			if(last_C <= _ng_Scratch_Heap_C[child]) { break; }
			_ng_Scratch_Heap_N[idx] = _ng_Scratch_Heap_N[child];
			_ng_Scratch_Heap_C[idx] = _ng_Scratch_Heap_C[child];
			idx = child;
		}
		_ng_Scratch_Heap_N[idx] = last_N;
		_ng_Scratch_Heap_C[idx] = last_C;
		return top;
	};

	dist[start_Id] = 0;
	heap_Push(start_Id, 0);

	const cols = ng.cols, rows = ng.rows, total = ng.total, cells = ng.cells, is_Terrace = ng.is_Terrace, step_M = ng.step_M;
	const has_3D = Boolean(ng.has_3D && ng.z0);
	const z0_Arr = ng.z0, z1_Arr = ng.z1;
	const direct_Jump_M = jump_Prof ? Number(jump_Prof.direct_Height_M || 3.75) : 3.75;
	const ledge_Grab_M = jump_Prof ? Number(jump_Prof.ledge_Grab_M || 5.80) : 5.80;
	const descent_MPS = jump_Prof ? Number(jump_Prof.descent_MPS || 5.17) : 5.17;
	const DIRS = [
		[1, 0, 1.0], [-1, 0, 1.0], [0, 1, 1.0], [0, -1, 1.0],
		[1, 1, 1.41421356], [-1, 1, 1.41421356], [1, -1, 1.41421356], [-1, -1, 1.41421356]
	];
	const DROP_PENALTY_M = jump_Prof ? Number(jump_Prof.drop_Penalty_M || 1.2) : 1.2;
	const is_Mounted_Prof = Boolean(jump_Prof && jump_Prof.is_Mounted);
	const has_FF_Prof = !jump_Prof || jump_Prof.feather_Fall !== false;
	const calc_Drop_Extra_M = (drop_H, step_Horiz_M) =>
	{
		// Exact measured physics: unmounted holds Block mid-air -> g = 27.5 m/s^2 (release before landing for 0 dmg);
		// mounted stays capped at 5.17 m/s Feather Fall (blocking dismounts!). Horizontal travel continues in parallel!
		const drop_Sec = (typeof compute_Vertical_Drop_Sec === "function")
			? compute_Vertical_Drop_Sec(drop_H, is_Mounted_Prof, has_FF_Prof)
			: (is_Mounted_Prof && has_FF_Prof ? (drop_H / 5.17) : Math.sqrt((2.0 * drop_H) / 27.5));
		const ref_MPS = is_Mounted_Prof ? 12.6 : 9.2;
		const horiz_Sec = step_Horiz_M / ref_MPS;
		const net_Extra_M = Math.max(0, drop_Sec - horiz_Sec) * ref_MPS;
		return has_FF_Prof ? Math.max(DROP_PENALTY_M, net_Extra_M) : (DROP_PENALTY_M + net_Extra_M + drop_H * 0.25);
	};
	const STAIR_LINK_M = 1.5;
	const TERRACE_JUMP_M = 2.5;
	const ROOF_JUMP_M = 4.5;

	while(h_Size > 0)
	{
		const u = heap_Pop();
		if(closed[u]) { continue; }
		closed[u] = 1;
		const du = dist[u];
		const z = u >= total ? 1 : 0;
		const flat = z === 1 ? (u - total) : u;
		const gy = (flat / cols) | 0;
		const gx = flat - gy * cols;
		const cu = cells[flat];
		const wu = navGrid_Cell_Search_Weight(cu, z, is_Terrace[flat], jump_Prof);
		const zu_M = has_3D ? ((z === 1 && z1_Arr && z1_Arr[flat] > -500) ? z1_Arr[flat] : z0_Arr[flat]) : 0;

		// 1. Two-way vertical transition on Stairs / Ramps ('s' = 6) — enforce realistic stair elevation span in 3D!
		if(cu === 6)
		{
			let allow_Stair_Link = true;
			if(has_3D && z0_Arr[flat] > -500 && z1_Arr && z1_Arr[flat] > -500)
			{
				const dz_St = Math.abs(z1_Arr[flat] - z0_Arr[flat]);
				if(dz_St > 5.5) { allow_Stair_Link = false; }
			}
			if(allow_Stair_Link)
			{
				const v_Vert = (1 - z) * total + flat;
				const nd = du + STAIR_LINK_M;
				if(!closed[v_Vert] && nd < dist[v_Vert])
				{
					dist[v_Vert] = nd;
					prev[v_Vert] = u;
					heap_Push(v_Vert, nd);
				}
			}
		}

		// 1B. In-hub deck / room teleporter bridges (e.g. Guild Airship Top Deck <-> Cargo Hold)
		if(ng.teleport_Links && ng.teleport_Links.has(flat))
		{
			const tp_List = ng.teleport_Links.get(flat);
			for(let ti = 0; ti < tp_List.length; ti++)
			{
				const tpe = tp_List[ti];
				const v_TP = tpe.to_Flat;
				const nd = du + tpe.cost_M;
				if(!closed[v_TP] && nd < dist[v_TP])
				{
					dist[v_TP] = nd;
					prev[v_TP] = u;
					heap_Push(v_TP, nd);
				}
			}
		}

		// 2. 8-connected horizontal moves on same Z + Feather Fall drop-downs + 3D Jump/Ledge-Grab climbs
		const z_Quant = (ng && Number(ng.zStep) > 1.5) ? Number(ng.zStep) : 0;
		const z_Tol = Math.min(2.2, z_Quant * 0.5);
		const diag_Max_DZ = Math.max(3.5, Math.min(4.5, z_Quant * 1.15));
		for(let d = 0; d < 8; d++)
		{
			const dx = DIRS[d][0], dy = DIRS[d][1], mult = DIRS[d][2];
			const nx = gx + dx, ny = gy + dy;
			if(nx < 0 || nx >= cols || ny < 0 || ny >= rows) { continue; }
			const n_Flat = ny * cols + nx;
			const cv = cells[n_Flat];
			if(cv === 0) { continue; }
			const nv_Terr = is_Terrace[n_Flat];
			const horiz_M = step_M * mult;

			// Same-Z horizontal step (with true 3D directional dz slope / Jump / Ledge-Grab / Feather-Fall physics!)
			let same_Z_OK = navGrid_Can_Walk(cv, z, jump_Prof, nv_Terr);
			let diag_Squeeze_Pen = 0;
			if(same_Z_OK && dx !== 0 && dy !== 0)
			{
				const f1 = gy * cols + nx, f2 = ny * cols + gx;
				if(!navGrid_Can_Walk(cells[f1], z, jump_Prof, is_Terrace[f1]) && !navGrid_Can_Walk(cells[f2], z, jump_Prof, is_Terrace[f2]))
				{
					const zv_Diag = (has_3D && z === 1 && z1_Arr && z1_Arr[n_Flat] > -500) ? z1_Arr[n_Flat] : (has_3D ? z0_Arr[n_Flat] : -9999);
					if(step_M >= 5.0 && has_3D && zu_M > -500 && zv_Diag > -500 && Math.abs(zv_Diag - zu_M) <= diag_Max_DZ)
					{
						diag_Squeeze_Pen = 2.0;
					}
					else
					{
						same_Z_OK = false;
					}
				}
			}
			if(same_Z_OK)
			{
				let vert_Extra = ((z === 1 && cu === 7 && (cv === 4 || cv === 5)) ? 1.5 : 0) + diag_Squeeze_Pen;
				let blocked_3D = false;
				if(has_3D && zu_M > -500)
				{
					const zv_M = (z === 1 && z1_Arr && z1_Arr[n_Flat] > -500) ? z1_Arr[n_Flat] : z0_Arr[n_Flat];
					if(zv_M > -500)
					{
						const dz = zv_M - zu_M;
						const step_Up_M = (typeof DDO_STEP_UP_HEIGHT_M !== "undefined") ? DDO_STEP_UP_HEIGHT_M : 0.40;
						if(dz > step_Up_M)
						{
							const on_Stair_Edge = (cu === 6 || cv === 6);
							const both_Stair = (cu === 6 && cv === 6);
							const on_Bridge = (z === 1 && (cu === 5 || cv === 5));
							const on_Deck_Edge = (cu === 5 || cv === 5 || cu === 4 || cv === 4);
							const max_Stair_DZ = both_Stair
								? Math.max(6.5, horiz_M * 1.15 + z_Quant * 0.5)
								: (on_Stair_Edge
									? Math.max(5.5, horiz_M * 1.0 + z_Quant * 0.5)
									: (on_Deck_Edge ? Math.max(4.5, horiz_M * 0.95 + z_Quant * 0.5) : 4.5));
							const eff_DZ = Math.max(0, dz - z_Tol);
							const eff_Slope = eff_DZ / Math.max(1.0, horiz_M);
							// Flat-landing physics: steep sloped rock cliffs ('r', code=2) CANNOT be ledge-grabbed or jump-chained!
							const dest_Is_Steep_Slope = (z === 0 && cv === 2);
							const src_Is_Steep_Slope = (z === 0 && cu === 2);
							if(((on_Stair_Edge || on_Bridge || (on_Deck_Edge && z_Quant >= 2.0)) && dz <= max_Stair_DZ) || (!dest_Is_Steep_Slope && eff_Slope <= 0.85) || (dest_Is_Steep_Slope && eff_Slope <= 0.90) || dz <= 1.25)
							{
								vert_Extra += dz * 0.35; // gentle uphill grade or continuous ramp/stair
							}
							else if(!dest_Is_Steep_Slope && eff_DZ <= direct_Jump_M)
							{
								vert_Extra += TERRACE_JUMP_M; // Direct Jump onto flat ground/ledge (never onto slippery cliff slope!)
							}
							else if(!dest_Is_Steep_Slope && !src_Is_Steep_Slope && eff_DZ <= ledge_Grab_M)
							{
								vert_Extra += ROOF_JUMP_M; // Flat-ledge mantle climb (requires flat horizontal ledge!)
							}
							else
							{
								blocked_3D = true; // Sheer impassable cliff or steep un-grabable mountain slope upward!
							}
						}
						else if(dz < -2.6 && cu !== 6 && cv !== 6)
						{
							// True 3D drop-down cost: unmounted Block-cancel gravity (27.5 m/s^2) vs mounted Feather Fall (5.17 m/s)
							vert_Extra += calc_Drop_Extra_M(-dz, horiz_M);
						}
					}
				}
				if(!blocked_3D)
				{
					const wv = navGrid_Cell_Search_Weight(cv, z, nv_Terr, jump_Prof);
					const nd = du + horiz_M * ((wu + wv) * 0.5) + vert_Extra;
					const v_Same = z * total + n_Flat;
					if(!closed[v_Same] && nd < dist[v_Same])
					{
						dist[v_Same] = nd;
						prev[v_Same] = u;
						heap_Push(v_Same, nd);
					}
				}
			}

			// Cross-layer Z=1 -> Z=0 step / ramp entry / Feather Fall drop-down onto ANY walkable Z=0 cell ('o'=1, 'r'=2, 'w'=3, 'u'=5, 's'=6)
			// Enforces true 3D elevation difference so lower docks (145m) NEVER jump up onto a 185m cliff, while connecting piers/bridges seamlessly to ramp feet!
			if(z === 1 && (cu === 4 || cu === 5 || cu === 6 || cu === 7) && (cv === 1 || cv === 2 || cv === 3 || cv === 5 || cv === 6))
			{
				let allow_Drop = true;
				let drop_Extra = DROP_PENALTY_M;
				if(has_3D && zu_M > -500 && z0_Arr[n_Flat] > -500)
				{
					const dz_Drop = z0_Arr[n_Flat] - zu_M;
					const eff_DZ_Drop = Math.max(0, dz_Drop - z_Tol);
					const on_Stair_Edge = (cu === 6 || cv === 6);
					const max_St_DZ = (cu === 6 && cv === 6) ? Math.max(6.5, horiz_M * 1.15 + z_Tol) : Math.max(5.5, horiz_M * 1.0 + z_Tol);
					if(dz_Drop <= 1.35 && dz_Drop >= -2.6)
					{
						drop_Extra = Math.max(0.3, Math.max(0, dz_Drop) * 0.35);
					}
					else if(on_Stair_Edge && dz_Drop > 0 && dz_Drop <= max_St_DZ)
					{
						drop_Extra = dz_Drop * 0.35;
					}
					else if(eff_DZ_Drop > ledge_Grab_M) { allow_Drop = false; }
					else if(eff_DZ_Drop > direct_Jump_M) { drop_Extra = ROOF_JUMP_M; }
					else if(dz_Drop > 1.35) { drop_Extra = TERRACE_JUMP_M; }
					else if(dz_Drop < -2.6)
					{
						drop_Extra = calc_Drop_Extra_M(-dz_Drop, horiz_M);
					}
				}
				if(allow_Drop)
				{
					const wv0 = navGrid_Cell_Search_Weight(cv, 0, 0, jump_Prof);
					const nd = du + horiz_M * ((1.0 + wv0) * 0.5) + drop_Extra;
					const v_Drop = n_Flat;
					if(!closed[v_Drop] && nd < dist[v_Drop])
					{
						dist[v_Drop] = nd;
						prev[v_Drop] = u;
						heap_Push(v_Drop, nd);
					}
				}
			}

			// Cross-layer Z=0 -> Z=1 ramp / bridge / jump / flat-ledge mantle climb onto ANY walkable Z=1 cell ('b'=4, 'u'=5, 's'=6, 'j'=7)
			if(z === 0 && (cu === 1 || cu === 2 || cu === 5 || cu === 6) && (cv === 7 || (has_3D && (cv === 4 || cv === 5 || cv === 6))))
			{
				let can_Climb = false;
				let climb_Cost = ROOF_JUMP_M;
				if(has_3D && zu_M > -500 && z1_Arr && z1_Arr[n_Flat] > -500)
				{
					const dz_Up = z1_Arr[n_Flat] - zu_M;
					const eff_DZ_Up = Math.max(0, dz_Up - z_Tol);
					const on_Stair_Edge = (cu === 6 || cv === 6);
					const max_St_DZ = (cu === 6 && cv === 6) ? Math.max(6.5, horiz_M * 1.15 + z_Tol) : Math.max(5.5, horiz_M * 1.0 + z_Tol);
					if(dz_Up <= 1.35 && dz_Up >= -2.6) { can_Climb = true; climb_Cost = 0.4; }
					else if(on_Stair_Edge && dz_Up > 0 && dz_Up <= max_St_DZ) { can_Climb = true; climb_Cost = dz_Up * 0.35; }
					else if(dz_Up > 0 && eff_DZ_Up <= direct_Jump_M) { can_Climb = true; climb_Cost = TERRACE_JUMP_M; }
					else if(dz_Up > 0 && eff_DZ_Up <= ledge_Grab_M) { can_Climb = true; climb_Cost = ROOF_JUMP_M; }
					else if(dz_Up < -2.6)
					{
						can_Climb = true;
						climb_Cost = calc_Drop_Extra_M(-dz_Up, horiz_M);
					}
				}
				else if(cv === 7)
				{
					can_Climb = nv_Terr ? Boolean(jump_Prof && jump_Prof.can_Jump_Terrace) : Boolean(jump_Prof && jump_Prof.can_Vault_Low_Roof);
					climb_Cost = nv_Terr ? TERRACE_JUMP_M : ROOF_JUMP_M;
				}
				if(can_Climb)
				{
					const wv1 = navGrid_Cell_Search_Weight(cv, 1, nv_Terr, jump_Prof);
					const nd = du + horiz_M * ((wu + wv1) * 0.5) + climb_Cost;
					const v_Up = total + n_Flat;
					if(!closed[v_Up] && nd < dist[v_Up])
					{
						dist[v_Up] = nd;
						prev[v_Up] = u;
						heap_Push(v_Up, nd);
					}
				}
			}
		}
	}

	if(_hub_NavGrid_Field_Cache.size >= _HUB_NAVGRID_FIELD_LRU_MAX)
	{
		const oldest_K = _hub_NavGrid_Field_Cache.keys().next().value;
		if(oldest_K !== undefined) { _hub_NavGrid_Field_Cache.delete(oldest_K); }
	}
	const res = { dist: dist, prev: prev };
	_hub_NavGrid_Field_Cache.set(key, res);
	return res;
}

// Goal-directed A* for one-off hover tooltip ETAs (never pollutes the Dijkstra field cache and stops immediately at target!)
let _ng_AStar_G = new Float32Array(4096);
let _ng_AStar_Stamp = new Uint32Array(4096);
let _ng_AStar_Gen = 1;

function compute_Hub_NavGrid_AStar_Meters(hub_Name, hub, ng, pt_A, pt_B, mob_Cfg, is_Mounted = false)
{
	const jump_Prof = get_Effective_NavGrid_Jump_Profile(mob_Cfg, is_Mounted);
	const start_Id = snap_Hub_Point_To_NavGrid_Node(ng, pt_A, jump_Prof);
	const end_Id = snap_Hub_Point_To_NavGrid_Node(ng, pt_B, jump_Prof);
	if(start_Id === -1 || end_Id === -1 || start_Id === end_Id)
	{
		return Math.round(hub_UV_Distance_Meters(hub, pt_A, pt_B) * 10) / 10;
	}
	// If a full Dijkstra field from start_Id is already cached, O(1) instant read!
	const field_Key = hub_Name + "|" + start_Id + "|" + (jump_Prof ? jump_Prof.cache_Tag : "RF");
	const cached_F = _hub_NavGrid_Field_Cache.get(field_Key);
	if(cached_F)
	{
		const d0 = cached_F.dist[end_Id];
		if(d0 < 1e8) { return Math.round(d0 * 10) / 10; }
	}

	const N = ng.total * 2;
	if(_ng_AStar_G.length < N)
	{
		_ng_AStar_G = new Float32Array(N);
		_ng_AStar_Stamp = new Uint32Array(N);
	}
	if(_ng_Scratch_Closed.length < N) { _ng_Scratch_Closed = new Uint8Array(N); }
	else { _ng_Scratch_Closed.fill(0, 0, N); }
	const closed = _ng_Scratch_Closed;
	if(++_ng_AStar_Gen >= 0x7FFFFFFF) { _ng_AStar_Stamp.fill(0); _ng_AStar_Gen = 1; }
	const gen = _ng_AStar_Gen;
	const g_Arr = _ng_AStar_G;
	const stamp = _ng_AStar_Stamp;

	const cols = ng.cols, rows = ng.rows, total = ng.total, cells = ng.cells, is_Terrace = ng.is_Terrace, step_M = ng.step_M;
	const end_Flat = end_Id >= total ? (end_Id - total) : end_Id;
	const end_GX = end_Flat % cols, end_GY = (end_Flat / cols) | 0;
	const alt_End = end_Id >= total ? end_Flat : (end_Flat + total);

	const h_Est = (flat) =>
	{
		const gy = (flat / cols) | 0;
		const gx = flat - gy * cols;
		return Math.hypot(gx - end_GX, gy - end_GY) * step_M;
	};

	let h_Size = 0;
	const heap_Push = (node, f_Score) =>
	{
		if(h_Size >= _ng_Scratch_Heap_N.length)
		{
			const new_Cap = Math.max(h_Size * 2, N * 2);
			const nn = new Int32Array(new_Cap); nn.set(_ng_Scratch_Heap_N); _ng_Scratch_Heap_N = nn;
			const nc = new Float32Array(new_Cap); nc.set(_ng_Scratch_Heap_C); _ng_Scratch_Heap_C = nc;
		}
		let idx = h_Size++;
		while(idx > 0)
		{
			const par = (idx - 1) >> 1;
			if(_ng_Scratch_Heap_C[par] <= f_Score) { break; }
			_ng_Scratch_Heap_N[idx] = _ng_Scratch_Heap_N[par];
			_ng_Scratch_Heap_C[idx] = _ng_Scratch_Heap_C[par];
			idx = par;
		}
		_ng_Scratch_Heap_N[idx] = node;
		_ng_Scratch_Heap_C[idx] = f_Score;
	};
	const heap_Pop = () =>
	{
		const top = _ng_Scratch_Heap_N[0];
		const ln = _ng_Scratch_Heap_N[--h_Size];
		const lc = _ng_Scratch_Heap_C[h_Size];
		let idx = 0;
		const half = h_Size >> 1;
		while(idx < half)
		{
			let child = (idx << 1) + 1;
			if(child + 1 < h_Size && _ng_Scratch_Heap_C[child + 1] < _ng_Scratch_Heap_C[child]) { child++; }
			if(lc <= _ng_Scratch_Heap_C[child]) { break; }
			_ng_Scratch_Heap_N[idx] = _ng_Scratch_Heap_N[child];
			_ng_Scratch_Heap_C[idx] = _ng_Scratch_Heap_C[child];
			idx = child;
		}
		_ng_Scratch_Heap_N[idx] = ln;
		_ng_Scratch_Heap_C[idx] = lc;
		return top;
	};

	const has_3D = Boolean(ng.has_3D && ng.z0);
	const z0_Arr = ng.z0, z1_Arr = ng.z1;
	const direct_Jump_M = jump_Prof ? Number(jump_Prof.direct_Height_M || 3.75) : 3.75;
	const ledge_Grab_M = jump_Prof ? Number(jump_Prof.ledge_Grab_M || 5.80) : 5.80;
	const DROP_PENALTY_M = jump_Prof ? Number(jump_Prof.drop_Penalty_M || 1.2) : 1.2;
	const is_Mounted_Prof = Boolean(jump_Prof && jump_Prof.is_Mounted);
	const has_FF_Prof = !jump_Prof || jump_Prof.feather_Fall !== false;
	const has_TP = Boolean(ng.teleport_Links && ng.teleport_Links.size > 0);
	const DIRS = [
		[1, 0, 1.0], [-1, 0, 1.0], [0, 1, 1.0], [0, -1, 1.0],
		[1, 1, 1.41421356], [-1, 1, 1.41421356], [1, -1, 1.41421356], [-1, -1, 1.41421356]
	];

	stamp[start_Id] = gen;
	g_Arr[start_Id] = 0;
	heap_Push(start_Id, has_TP ? 0 : h_Est(start_Id >= total ? (start_Id - total) : start_Id));

	let pops = 0;
	while(h_Size > 0 && pops++ < N)
	{
		const u = heap_Pop();
		if(closed[u]) { continue; }
		closed[u] = 1;
		const du = g_Arr[u];
		if(u === end_Id || u === alt_End)
		{
			return Math.round(du * 10) / 10;
		}
		const z = u >= total ? 1 : 0;
		const flat = z === 1 ? (u - total) : u;
		const gy = (flat / cols) | 0;
		const gx = flat - gy * cols;
		const cu = cells[flat];
		const wu = navGrid_Cell_Search_Weight(cu, z, is_Terrace[flat], jump_Prof);
		const zu_M = has_3D ? ((z === 1 && z1_Arr && z1_Arr[flat] > -500) ? z1_Arr[flat] : z0_Arr[flat]) : 0;

		const relax = (v_Node, v_Flat, nd) =>
		{
			if(closed[v_Node]) { return; }
			if(stamp[v_Node] !== gen || nd < g_Arr[v_Node])
			{
				stamp[v_Node] = gen;
				g_Arr[v_Node] = nd;
				heap_Push(v_Node, nd + (has_TP ? 0 : h_Est(v_Flat)));
			}
		};

		if(cu === 6)
		{
			let ok = true;
			if(has_3D && z0_Arr[flat] > -500 && z1_Arr && z1_Arr[flat] > -500 && Math.abs(z1_Arr[flat] - z0_Arr[flat]) > 5.5) { ok = false; }
			if(ok) { relax((1 - z) * total + flat, flat, du + 1.5); }
		}
		if(has_TP && ng.teleport_Links.has(flat))
		{
			const tp_List = ng.teleport_Links.get(flat);
			for(let ti = 0; ti < tp_List.length; ti++) { relax(tp_List[ti].to_Flat, tp_List[ti].to_Flat, du + tp_List[ti].cost_M); }
		}

		const z_Q = (ng && Number(ng.zStep) > 1.5) ? Number(ng.zStep) : 0;
		const z_Tol = Math.min(2.2, z_Q * 0.5);
		const diag_Max_DZ = Math.max(3.5, Math.min(4.5, z_Q * 1.15));
		for(let d = 0; d < 8; d++)
		{
			const dx = DIRS[d][0], dy = DIRS[d][1], mult = DIRS[d][2];
			const nx = gx + dx, ny = gy + dy;
			if(nx < 0 || nx >= cols || ny < 0 || ny >= rows) { continue; }
			const n_Flat = ny * cols + nx;
			const cv = cells[n_Flat];
			if(cv === 0) { continue; }
			const nv_Terr = is_Terrace[n_Flat];
			const horiz_M = step_M * mult;
			let same_Z_OK = navGrid_Can_Walk(cv, z, jump_Prof, nv_Terr);
			let diag_Squeeze_Pen = 0;
			if(same_Z_OK && dx !== 0 && dy !== 0)
			{
				const f1 = gy * cols + nx, f2 = ny * cols + gx;
				if(!navGrid_Can_Walk(cells[f1], z, jump_Prof, is_Terrace[f1]) && !navGrid_Can_Walk(cells[f2], z, jump_Prof, is_Terrace[f2]))
				{
					const zv_Diag = (has_3D && z === 1 && z1_Arr && z1_Arr[n_Flat] > -500) ? z1_Arr[n_Flat] : (has_3D ? z0_Arr[n_Flat] : -9999);
					if(step_M >= 5.0 && has_3D && zu_M > -500 && zv_Diag > -500 && Math.abs(zv_Diag - zu_M) <= diag_Max_DZ)
					{
						diag_Squeeze_Pen = 2.0;
					}
					else
					{
						same_Z_OK = false;
					}
				}
			}
			if(same_Z_OK)
			{
				let vert_Extra = ((z === 1 && cu === 7 && (cv === 4 || cv === 5)) ? 1.5 : 0) + diag_Squeeze_Pen;
				let blocked_3D = false;
				if(has_3D && zu_M > -500)
				{
					const zv_M = (z === 1 && z1_Arr && z1_Arr[n_Flat] > -500) ? z1_Arr[n_Flat] : z0_Arr[n_Flat];
					if(zv_M > -500)
					{
						const dz = zv_M - zu_M;
						if(dz > 0.40)
						{
							const on_St = (cu === 6 || cv === 6);
							const on_Dk = (cu === 5 || cv === 5 || cu === 4 || cv === 4);
							const max_SDZ = on_St ? Math.max(6.5, horiz_M * 1.1 + z_Q * 0.5) : (on_Dk ? Math.max(4.5, horiz_M * 0.95 + z_Q * 0.5) : 6.5);
							const eff_DZ = Math.max(0, dz - z_Tol);
							const eff_Slope = eff_DZ / Math.max(1.0, horiz_M);
							const d_Slp = (z === 0 && cv === 2), s_Slp = (z === 0 && cu === 2);
							if(((on_St || (z === 1 && (cu === 5 || cv === 5)) || (on_Dk && z_Q >= 2.0)) && dz <= max_SDZ) || (!d_Slp && eff_Slope <= 0.85) || (d_Slp && eff_Slope <= 0.90) || dz <= 1.25) { vert_Extra += dz * 0.35; }
							else if(!d_Slp && eff_DZ <= direct_Jump_M) { vert_Extra += 2.5; }
							else if(!d_Slp && !s_Slp && eff_DZ <= ledge_Grab_M) { vert_Extra += 4.5; }
							else { blocked_3D = true; }
						}
						else if(dz < -2.6 && cu !== 6 && cv !== 6)
						{
							const drop_Sec = (typeof compute_Vertical_Drop_Sec === "function") ? compute_Vertical_Drop_Sec(-dz, is_Mounted_Prof, has_FF_Prof) : Math.sqrt((2.0 * (-dz)) / 27.5);
							const ref_MPS = is_Mounted_Prof ? 12.6 : 9.2;
							vert_Extra += Math.max(DROP_PENALTY_M, Math.max(0, drop_Sec - horiz_M / ref_MPS) * ref_MPS);
						}
					}
				}
				if(!blocked_3D)
				{
					const wv = navGrid_Cell_Search_Weight(cv, z, nv_Terr, jump_Prof);
					relax(z * total + n_Flat, n_Flat, du + horiz_M * ((wu + wv) * 0.5) + vert_Extra);
				}
			}
			if(z === 1 && (cu === 4 || cu === 5 || cu === 6 || cu === 7) && (cv === 1 || cv === 2 || cv === 3 || cv === 5 || cv === 6))
			{
				let allow_Drop = true;
				let drop_Extra = DROP_PENALTY_M;
				if(has_3D && zu_M > -500 && z0_Arr[n_Flat] > -500)
				{
					const dz_Drop = z0_Arr[n_Flat] - zu_M;
					const eff_DZ_Drop = Math.max(0, dz_Drop - z_Tol);
					const on_St = (cu === 6 || cv === 6);
					const max_St_DZ = (cu === 6 && cv === 6) ? Math.max(6.5, horiz_M * 1.15 + z_Tol) : Math.max(5.5, horiz_M * 1.0 + z_Tol);
					if(dz_Drop <= 1.35 && dz_Drop >= -2.6) { drop_Extra = Math.max(0.3, Math.max(0, dz_Drop) * 0.35); }
					else if(on_St && dz_Drop > 0 && dz_Drop <= max_St_DZ) { drop_Extra = dz_Drop * 0.35; }
					else if(eff_DZ_Drop > ledge_Grab_M) { allow_Drop = false; }
					else if(eff_DZ_Drop > direct_Jump_M) { drop_Extra = 4.5; }
					else if(dz_Drop > 1.35) { drop_Extra = 2.5; }
					else if(dz_Drop < -2.6)
					{
						const drop_Sec = (typeof compute_Vertical_Drop_Sec === "function") ? compute_Vertical_Drop_Sec(-dz_Drop, is_Mounted_Prof, has_FF_Prof) : Math.sqrt((2.0 * (-dz_Drop)) / 27.5);
						const ref_MPS = is_Mounted_Prof ? 12.6 : 9.2;
						drop_Extra = Math.max(DROP_PENALTY_M, Math.max(0, drop_Sec - horiz_M / ref_MPS) * ref_MPS);
					}
				}
				if(allow_Drop)
				{
					const wv0 = navGrid_Cell_Search_Weight(cv, 0, 0, jump_Prof);
					relax(n_Flat, n_Flat, du + horiz_M * ((1.0 + wv0) * 0.5) + drop_Extra);
				}
			}
			if(z === 0 && (cu === 1 || cu === 2 || cu === 5 || cu === 6) && (cv === 7 || (has_3D && (cv === 4 || cv === 5 || cv === 6))))
			{
				let can_Climb = false;
				let climb_Cost = 4.5;
				if(has_3D && zu_M > -500 && z1_Arr && z1_Arr[n_Flat] > -500)
				{
					const dz_Up = z1_Arr[n_Flat] - zu_M;
					const eff_DZ_Up = Math.max(0, dz_Up - z_Tol);
					const on_St = (cu === 6 || cv === 6);
					const max_St_DZ = (cu === 6 && cv === 6) ? Math.max(6.5, horiz_M * 1.15 + z_Tol) : Math.max(5.5, horiz_M * 1.0 + z_Tol);
					if(dz_Up <= 1.35 && dz_Up >= -2.6) { can_Climb = true; climb_Cost = 0.4; }
					else if(on_St && dz_Up > 0 && dz_Up <= max_St_DZ) { can_Climb = true; climb_Cost = dz_Up * 0.35; }
					else if(dz_Up > 0 && eff_DZ_Up <= direct_Jump_M) { can_Climb = true; climb_Cost = 2.5; }
					else if(dz_Up > 0 && eff_DZ_Up <= ledge_Grab_M) { can_Climb = true; climb_Cost = 4.5; }
					else if(dz_Up < -2.6)
					{
						can_Climb = true;
						const drop_Sec = (typeof compute_Vertical_Drop_Sec === "function") ? compute_Vertical_Drop_Sec(-dz_Up, is_Mounted_Prof, has_FF_Prof) : Math.sqrt((2.0 * (-dz_Up)) / 27.5);
						const ref_MPS = is_Mounted_Prof ? 12.6 : 9.2;
						climb_Cost = Math.max(DROP_PENALTY_M, Math.max(0, drop_Sec - horiz_M / ref_MPS) * ref_MPS);
					}
				}
				else if(cv === 7)
				{
					can_Climb = nv_Terr ? Boolean(jump_Prof && jump_Prof.can_Jump_Terrace) : Boolean(jump_Prof && jump_Prof.can_Vault_Low_Roof);
					climb_Cost = nv_Terr ? 2.5 : 4.5;
				}
				if(can_Climb)
				{
					const wv1 = navGrid_Cell_Search_Weight(cv, 1, nv_Terr, jump_Prof);
					relax(total + n_Flat, n_Flat, du + horiz_M * ((wu + wv1) * 0.5) + climb_Cost);
				}
			}
		}
	}
	return Math.round((hub_UV_Distance_Meters(hub, pt_A, pt_B) * 2.0 + 25) * 10) / 10;
}

function compute_Hub_Quick_Hover_Leg(hub_Name, pt_A, pt_B, mob_Cfg)
{
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	const ng = hub ? get_Parsed_Hub_NavGrid(hub_Name) : null;
	if(!hub || !ng)
	{
		return compute_Hub_Best_Ground_Leg(hub_Name, pt_A, pt_B, mob_Cfg);
	}
	const foot_M = compute_Hub_NavGrid_AStar_Meters(hub_Name, hub, ng, pt_A, pt_B, mob_Cfg, false);
	const foot_Sim = (typeof simulate_Distance_Transit_Seconds === "function")
		? simulate_Distance_Transit_Seconds(foot_M, hub_Name, mob_Cfg, { force_Mode: "foot", raw_Path_Exact: true })
		: { seconds: Math.round((foot_M / 9.0) * 10) / 10, mode: "foot" };
	let best_M = foot_M, best_Sim = foot_Sim;
	const cfg = Object.assign({}, typeof DDO_MOBILITY_DEFAULTS !== "undefined" ? DDO_MOBILITY_DEFAULTS : {}, mob_Cfg || {});
	const can_Mount_Hub = foot_M >= 25 && Number(cfg.mount_Speed_Pct || 0) > 0 && !(typeof DDO_INDOOR_NO_MOUNT_NODES !== "undefined" && DDO_INDOOR_NO_MOUNT_NODES.has(hub_Name));
	if(can_Mount_Hub && typeof simulate_Distance_Transit_Seconds === "function")
	{
		const tavern_Delay_M = get_Hub_Tavern_Mount_Suppression_Meters(hub_Name, pt_A);
		const mount_Sim = simulate_Distance_Transit_Seconds(foot_M, hub_Name, mob_Cfg, { force_Mode: "mount", raw_Path_Exact: true, tavern_Delay_M: tavern_Delay_M });
		if(Number.isFinite(mount_Sim.seconds) && mount_Sim.seconds < Number(foot_Sim.seconds || Infinity))
		{
			best_Sim = mount_Sim;
		}
	}
	return { route: { points: [], meters: best_M }, sim: best_Sim };
}

function navGrid_Has_SameZ_LOS(ng, x0, y0, x1, y1, z, allow_Water, jump_Prof, allow_Lava = false)
{
	// Exact grid DDA (supercover) — visits each grid cell once instead of 2.5x oversampling!
	const cols = ng.cols, rows = ng.rows, cells = ng.cells, is_Terrace = ng.is_Terrace;
	const has_3D = Boolean(ng.has_3D && ng.z0);
	const z_Arr = (z === 1 && ng.z1) ? ng.z1 : ng.z0;
	let gx = x0 | 0, gy = y0 | 0;
	const ex = x1 | 0, ey = y1 | 0;
	if(gx === ex && gy === ey) { return true; }
	const dx = ex - gx, dy = ey - gy;
	const adx = Math.abs(dx), ady = Math.abs(dy);
	const sx = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
	const sy = dy > 0 ? 1 : (dy < 0 ? -1 : 0);
	const step_M = ng.step_M || 3.0;
	let prev_F = gy * cols + gx;
	let prev_C = cells[prev_F];
	let prev_Z = has_3D ? ((z_Arr[prev_F] > -500) ? z_Arr[prev_F] : ng.z0[prev_F]) : -9999;

	const check_Cell = (cx, cy) =>
	{
		if(cx < 0 || cx >= cols || cy < 0 || cy >= rows) { return false; }
		const f = cy * cols + cx;
		const c = cells[f];
		if(!navGrid_Can_Walk(c, z, jump_Prof, is_Terrace[f])) { return false; }
		if(z === 0 && c === 3 && !allow_Water) { return false; }
		if(z === 0 && c === 8 && !allow_Lava) { return false; }
		if(has_3D && f !== prev_F)
		{
			const cz = (z_Arr[f] > -500) ? z_Arr[f] : ng.z0[f];
			if(prev_Z > -500 && cz > -500)
			{
				const dz = cz - prev_Z;
				if(dz > 5.0 || (c !== 6 && dz > 1.35 && (dz / step_M) > 0.80) || dz < -6.5 || (c !== 6 && prev_C !== 6 && dz < -2.6)) { return false; }
			}
			if(cz > -500) { prev_Z = cz; }
			prev_F = f;
			prev_C = c;
		}
		return true;
	};

	let err = adx - ady;
	let guard = adx + ady + 4;
	while((gx !== ex || gy !== ey) && guard-- > 0)
	{
		const e2 = err << 1;
		const step_X = e2 > -ady;
		const step_Y = e2 < adx;
		if(step_X && step_Y)
		{
			// Diagonal corner check: prevent squeezing between two blocked corners
			if(!check_Cell(gx + sx, gy) && !check_Cell(gx, gy + sy)) { return false; }
			err -= ady; err += adx;
			gx += sx; gy += sy;
		}
		else if(step_X) { err -= ady; gx += sx; }
		else if(step_Y) { err += adx; gy += sy; }
		if(gx === ex && gy === ey) { break; }
		if(!check_Cell(gx, gy)) { return false; }
	}
	return true;
}

function compute_Hub_NavGrid_Route(hub_Name, hub, ng, pt_A, pt_B, disp_A, disp_B, mob_Cfg, is_Mounted = false)
{
	const jump_Prof = get_Effective_NavGrid_Jump_Profile(mob_Cfg, is_Mounted);
	const start_Id = snap_Hub_Point_To_NavGrid_Node(ng, pt_A, jump_Prof);
	const end_Id = snap_Hub_Point_To_NavGrid_Node(ng, pt_B, jump_Prof);
	if(start_Id === -1 || end_Id === -1 || start_Id === end_Id)
	{
		const dm = hub_UV_Distance_Meters(hub, pt_A, pt_B);
		return { points: [disp_A, disp_B], meters: Number(dm.toFixed(1)), has_Drop: false, has_Jump: false };
	}

	const field = get_Hub_NavGrid_Dijkstra_Field(hub_Name, ng, start_Id, jump_Prof);
	const cols = ng.cols, total = ng.total, cells = ng.cells;
	let eff_End = end_Id;
	if(field.dist[eff_End] >= 1e8)
	{
		// Check alternate Z-layer on the exact same cell, then immediate same-elevation doorstep cells (rad 1..2)
		const end_Flat = end_Id >= total ? (end_Id - total) : end_Id;
		const alt_End = end_Id >= total ? end_Flat : (end_Flat + total);
		if(field.dist[alt_End] < 1e8)
		{
			eff_End = alt_End;
		}
		else
		{
			const ex0 = end_Flat % cols, ey0 = (end_Flat / cols) | 0;
			const has_Target_OZ = Boolean(ng.has_3D && ng.z0 && pt_B && pt_B.oz !== undefined && pt_B.oz !== null && Number.isFinite(Number(pt_B.oz)));
			const target_Z = has_Target_OZ ? Number(pt_B.oz) : ((ng.has_3D && ng.z0) ? ((end_Id >= total && ng.z1 && ng.z1[end_Flat] > -500) ? ng.z1[end_Flat] : ng.z0[end_Flat]) : -9999);
			let best_Node = -1, best_Cost = Infinity;
			for(let rad = 1; rad <= 2; rad++)
			{
				for(let dy = -rad; dy <= rad; dy++)
				{
					const ny = ey0 + dy;
					if(ny < 0 || ny >= ng.rows) { continue; }
					for(let dx = -rad; dx <= rad; dx++)
					{
						if(Math.abs(dx) !== rad && Math.abs(dy) !== rad) { continue; }
						const nx = ex0 + dx;
						if(nx < 0 || nx >= cols) { continue; }
						const nf = ny * cols + nx;
						for(let tz = 0; tz < 2; tz++)
						{
							const cand = tz * total + nf;
							if(field.dist[cand] >= 1e8) { continue; }
							let z_Pen = 0;
							if(ng.has_3D && ng.z0 && target_Z > -500)
							{
								const cz = (tz === 1 && ng.z1 && ng.z1[nf] > -500) ? ng.z1[nf] : ng.z0[nf];
								if(cz > -500)
								{
									const dz = Math.abs(cz - target_Z);
									if(dz > 8.5) { continue; }
									z_Pen = dz * 2.5;
								}
							}
							const sc = Math.hypot(dx, dy) * (ng.step_M || 3.0) + z_Pen;
							if(sc < best_Cost) { best_Cost = sc; best_Node = cand; }
						}
					}
				}
				if(best_Node !== -1) { break; }
			}
			if(best_Node !== -1) { eff_End = best_Node; }
		}
	}
	if(field.dist[eff_End] >= 1e8)
	{
		const dm = hub_UV_Distance_Meters(hub, pt_A, pt_B);
		return { points: [disp_A, disp_B], meters: Number((dm * 2.5 + 40).toFixed(1)), has_Drop: false, has_Jump: false, is_Fallback: true };
	}

	const raw = [];
	let cur = eff_End;
	let guard = 0;
	let uses_Water = false;
	let uses_Lava = false;
	while(cur !== -1 && guard++ < 4000)
	{
		const z = cur >= total ? 1 : 0;
		const flat = z === 1 ? (cur - total) : cur;
		const gy = (flat / cols) | 0;
		const gx = flat - gy * cols;
		const c = cells[flat];
		if(z === 0 && c === 3) { uses_Water = true; }
		if(z === 0 && c === 8) { uses_Lava = true; }
		raw.push({ gx: gx, gy: gy, z: z, c: c });
		if(cur === start_Id) { break; }
		cur = field.prev[cur];
	}
	raw.reverse();

	const cs = ng.cs;
	const cell_Z_M = (node) =>
	{
		if(!ng.has_3D || !ng.z0) { return -9999; }
		const ff = node.gy * cols + node.gx;
		return (node.z === 1 && ng.z1 && ng.z1[ff] > -500) ? ng.z1[ff] : ng.z0[ff];
	};
	const raw_Idx_To_Pt = (idx) =>
	{
		if(idx === 0) { return disp_A; }
		if(idx === raw.length - 1) { return disp_B; }
		return { u: (raw[idx].gx + 0.5) * cs, v: (raw[idx].gy + 0.5) * cs, z: raw[idx].z };
	};
	const smooth_Walk_Indices = (idx_Start, idx_End, seg_Z) =>
	{
		const out_Idx = [idx_Start];
		let i = idx_Start;
		while(i < idx_End)
		{
			let farthest = i + 1;
			if(idx_End > i + 1 && navGrid_Has_SameZ_LOS(ng, raw[i].gx, raw[i].gy, raw[idx_End].gx, raw[idx_End].gy, seg_Z, uses_Water, jump_Prof, uses_Lava))
			{
				farthest = idx_End;
			}
			else if(idx_End > i + 2)
			{
				let lo = i + 1;
				let step = 1;
				let hi = Math.min(idx_End - 1, lo + step);
				while(hi < idx_End && navGrid_Has_SameZ_LOS(ng, raw[i].gx, raw[i].gy, raw[hi].gx, raw[hi].gy, seg_Z, uses_Water, jump_Prof, uses_Lava))
				{
					lo = hi;
					step <<= 1;
					hi = Math.min(idx_End, i + 1 + step);
				}
				let r_Hi = Math.min(idx_End - 1, hi - 1);
				while(lo < r_Hi)
				{
					const mid = (lo + r_Hi + 1) >> 1;
					if(navGrid_Has_SameZ_LOS(ng, raw[i].gx, raw[i].gy, raw[mid].gx, raw[mid].gy, seg_Z, uses_Water, jump_Prof, uses_Lava))
					{
						lo = mid;
					}
					else
					{
						r_Hi = mid - 1;
					}
				}
				farthest = lo;
			}
			out_Idx.push(farthest);
			i = farthest;
		}
		return out_Idx;
	};

	let has_Drop = false;
	let drop_Count = 0;
	let has_Jump = false;
	let jump_Count = 0;
	const segments = [];
	const pts = [];
	const push_Flat_Pt = (pt) =>
	{
		if(pts.length === 0 || pts[pts.length - 1].u !== pt.u || pts[pts.length - 1].v !== pt.v)
		{
			pts.push(pt);
		}
	};

	// Classify each raw step k -> k+1 as "walk" | "drop" | "jump" | "teleport"
	const step_Kinds = [];
	const step_DZs = [];
	for(let k = 0; k < raw.length - 1; k++)
	{
		const a = raw[k], b = raw[k + 1];
		const dx = Math.abs(b.gx - a.gx), dy = Math.abs(b.gy - a.gy);
		const za = cell_Z_M(a), zb = cell_Z_M(b);
		const dz = (za > -500 && zb > -500) ? (zb - za) : 0;
		let kind = "walk";
		if(dx > 1 || dy > 1)
		{
			kind = "teleport";
		}
		else if((a.z === 1 && b.z === 0 && a.c !== 6 && b.c !== 6 && (!ng.has_3D || dz < -2.6)) || (ng.has_3D && dz < -6.5) || (ng.has_3D && a.c !== 6 && b.c !== 6 && dz < -2.8))
		{
			kind = "drop";
			has_Drop = true;
			drop_Count++;
		}
		else if((a.z === 0 && b.z === 1 && a.c !== 6 && b.c === 7) || (ng.has_3D && a.c !== 6 && b.c !== 6 && dz > 1.6 && (dz / Math.max(1.0, ng.step_M)) > 0.85))
		{
			kind = "jump";
			has_Jump = true;
			jump_Count++;
		}
		step_Kinds.push(kind);
		step_DZs.push(dz);
	}

	// Partition raw steps into clean alternating walk / drop / jump / teleport segments preserving exact ledge takeoff & landing!
	if(step_Kinds.length === 0)
	{
		pts.push(disp_A);
		if(disp_A.u !== disp_B.u || disp_A.v !== disp_B.v) { pts.push(disp_B); }
		segments.push({ kind: "walk", points: pts.slice(), dz_M: 0 });
	}
	else
	{
		let sk = 0;
		while(sk < step_Kinds.length)
		{
			const kind = step_Kinds[sk];
			if(kind === "walk")
			{
				const run_Z = raw[sk].z;
				let se = sk;
				while(se + 1 < step_Kinds.length && step_Kinds[se + 1] === "walk" && raw[se + 1].z === run_Z) { se++; }
				const smoothed_Idx = smooth_Walk_Indices(sk, se + 1, run_Z);
				const seg_Pts = smoothed_Idx.map(raw_Idx_To_Pt);
				for(let pi = 0; pi < seg_Pts.length; pi++) { push_Flat_Pt(seg_Pts[pi]); }
				segments.push({ kind: "walk", points: seg_Pts, dz_M: 0 });
				sk = se + 1;
			}
			else
			{
				let se = sk;
				let total_DZ = step_DZs[sk];
				while(se + 1 < step_Kinds.length && step_Kinds[se + 1] === kind)
				{
					se++;
					total_DZ += step_DZs[se];
				}
				const pt_From = raw_Idx_To_Pt(sk);
				const pt_To = raw_Idx_To_Pt(se + 1);
				push_Flat_Pt(pt_From);
				push_Flat_Pt(pt_To);
				segments.push({ kind: kind, points: [pt_From, pt_To], dz_M: Math.round(Math.abs(total_DZ) * 10) / 10 });
				sk = se + 1;
			}
		}
	}

	let phys_M = drop_Count * Number(jump_Prof.drop_Penalty_M || 1.2) + jump_Count * 3.0;
	for(let k = 0; k < pts.length - 1; k++)
	{
		const a_Pt = pts[k], b_Pt = pts[k + 1];
		let used_TP_Cost = -1;
		if(ng.teleport_Edge_Cost && ng.teleport_Edge_Cost.size > 0)
		{
			const ga = Math.max(0, Math.min(ng.rows - 1, Math.floor(a_Pt.v / cs))) * cols + Math.max(0, Math.min(cols - 1, Math.floor(a_Pt.u / cs)));
			const gb = Math.max(0, Math.min(ng.rows - 1, Math.floor(b_Pt.v / cs))) * cols + Math.max(0, Math.min(cols - 1, Math.floor(b_Pt.u / cs)));
			const tp_C = ng.teleport_Edge_Cost.get(ga + "|" + gb);
			if(tp_C !== undefined) { used_TP_Cost = tp_C; }
		}
		phys_M += (used_TP_Cost >= 0) ? used_TP_Cost : hub_UV_Distance_Meters(hub, a_Pt, b_Pt);
	}
	if(uses_Water)
	{
		let water_Cells = 0;
		for(let k = 0; k < raw.length; k++) { if(raw[k].z === 0 && raw[k].c === 3) { water_Cells++; } }
		const extra_Water_Factor = Math.max(0.08, Number(jump_Prof.water_Weight || 2.6) - 1.0);
		phys_M += water_Cells * ng.step_M * extra_Water_Factor;
	}
	if(uses_Lava)
	{
		let lava_Cells = 0;
		for(let k = 0; k < raw.length; k++) { if(raw[k].z === 0 && raw[k].c === 8) { lava_Cells++; } }
		phys_M += lava_Cells * ng.step_M * 4.5;
	}
	return {
		points: pts,
		segments: segments,
		meters: Math.round(phys_M * 10) / 10,
		has_Drop: has_Drop,
		has_Jump: has_Jump,
		uses_Water: uses_Water,
		uses_Lava: uses_Lava
	};
}

let _map_Compass_Scale_Overlay_Visible = (function()
{
	try
	{
		const v = localStorage.getItem("ddo_map_compass_scale_visible");
		return v === null ? true : (v === "true");
	}
	catch(e) { return true; }
})();

function is_Map_Compass_Scale_Overlay_Visible()
{
	return Boolean(_map_Compass_Scale_Overlay_Visible);
}

function toggle_Map_Compass_Scale_Overlay(force_Val)
{
	_map_Compass_Scale_Overlay_Visible = (typeof force_Val === "boolean") ? force_Val : !_map_Compass_Scale_Overlay_Visible;
	try { localStorage.setItem("ddo_map_compass_scale_visible", _map_Compass_Scale_Overlay_Visible ? "true" : "false"); } catch(e) {}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof _hub_Vector_Carto_Cache !== "undefined" && _hub_Vector_Carto_Cache && _hub_Vector_Carto_Cache.clear)
	{
		_hub_Vector_Carto_Cache.clear();
	}
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
}

// Unified toggleable SVG Compass Rose + True-Metric Scale Bar overlay (side-by-side in one compact bottom-right badge).
// Applied cleanly on BOTH Hub maps and Quest Interior maps — never baked into .webp basemaps!
function render_Map_Compass_Scale_Overlay_SVG(W, H, m_Per_Px_Raw, dark_Theme = true)
{
	if(!is_Map_Compass_Scale_Overlay_Visible()) { return ""; }
	const width = Number(W || 1000);
	const height = Number(H || 750);
	const m_Per_Px = Math.max(0.04, Math.abs(Number(m_Per_Px_Raw || 0.45)));
	const cand_Meters = [5, 10, 20, 25, 50, 100, 250, 500];
	let bar_Meters = 50;
	for(let i = 0; i < cand_Meters.length; i++)
	{
		const px = cand_Meters[i] / m_Per_Px;
		bar_Meters = cand_Meters[i];
		if(px >= 42 && px <= 115) { break; }
	}
	const px_Bar = Math.max(34, Math.min(118, bar_Meters / m_Per_Px));
	const hud_BG = dark_Theme ? "rgba(11, 17, 32, 0.86)" : "rgba(248, 250, 252, 0.90)";
	const hud_Border = dark_Theme ? "rgba(148, 163, 184, 0.45)" : "rgba(71, 85, 105, 0.48)";
	const hud_Accent = dark_Theme ? "#38bdf8" : "#0284c7";
	const hud_Text = dark_Theme ? "#e2e8f0" : "#0f172a";

	// Place Compass Rose and True-Metric Scale Bar directly side-by-side in the bottom-right corner!
	const comp_R = 13.5;
	const box_H = 30;
	const pad_X = 9;
	const gap = 10;
	const box_W = pad_X + (comp_R * 2) + gap + px_Bar + pad_X;
	const bx = Math.max(10, width - box_W - 12);
	const by = Math.max(10, height - box_H - 10);
	const cx = bx + pad_X + comp_R;
	const cy = by + box_H * 0.5 + 1.2;
	const bar_X0 = bx + pad_X + (comp_R * 2) + gap;
	const bar_Y = by + 20.5;

	return "<g class = \"hm_Carto_HUD\" opacity = \"0.93\" pointer-events = \"none\">"
		+ "<rect x = \"" + bx.toFixed(1) + "\" y = \"" + by.toFixed(1) + "\" width = \"" + box_W.toFixed(1) + "\" height = \"" + box_H + "\" rx = \"7\" fill = \"" + hud_BG + "\" stroke = \"" + hud_Border + "\" stroke-width = \"1.1\"/>"
		// Side-by-side Compass Rose (left inside pill)
		+ "<g transform = \"translate(" + cx.toFixed(1) + "," + cy.toFixed(1) + ")\">"
		+ "<circle cx = \"0\" cy = \"0\" r = \"" + comp_R + "\" fill = \"none\" stroke = \"" + hud_Border + "\" stroke-width = \"0.85\"/>"
		+ "<polygon points = \"0,-9.5 2.8,-0.8 0,2.0 -2.8,-0.8\" fill = \"" + hud_Accent + "\"/>"
		+ "<polygon points = \"0,9.5 2.2,0.8 0,-1.4 -2.2,0.8\" fill = \"" + hud_Text + "\" opacity = \"0.52\"/>"
		+ "<line x1 = \"-7.5\" y1 = \"0\" x2 = \"7.5\" y2 = \"0\" stroke = \"" + hud_Text + "\" stroke-width = \"0.8\" opacity = \"0.48\"/>"
		+ "<text x = \"0\" y = \"-10.2\" text-anchor = \"middle\" font-size = \"6.8\" font-weight = \"800\" fill = \"" + hud_Accent + "\">N</text>"
		+ "</g>"
		// Side-by-side True-Metric Scale Bar (right inside pill)
		+ "<text x = \"" + (bar_X0 + px_Bar * 0.5).toFixed(1) + "\" y = \"" + (by + 12.2).toFixed(1) + "\" text-anchor = \"middle\" font-size = \"8.8\" font-weight = \"800\" fill = \"" + hud_Text + "\">" + bar_Meters + "m</text>"
		+ "<line x1 = \"" + bar_X0.toFixed(1) + "\" y1 = \"" + bar_Y.toFixed(1) + "\" x2 = \"" + (bar_X0 + px_Bar).toFixed(1) + "\" y2 = \"" + bar_Y.toFixed(1) + "\" stroke = \"" + hud_Accent + "\" stroke-width = \"2\"/>"
		+ "<line x1 = \"" + bar_X0.toFixed(1) + "\" y1 = \"" + (bar_Y - 4).toFixed(1) + "\" x2 = \"" + bar_X0.toFixed(1) + "\" y2 = \"" + (bar_Y + 2.6).toFixed(1) + "\" stroke = \"" + hud_Accent + "\" stroke-width = \"1.4\"/>"
		+ "<line x1 = \"" + (bar_X0 + px_Bar * 0.5).toFixed(1) + "\" y1 = \"" + (bar_Y - 2.6).toFixed(1) + "\" x2 = \"" + (bar_X0 + px_Bar * 0.5).toFixed(1) + "\" y2 = \"" + (bar_Y + 2.0).toFixed(1) + "\" stroke = \"" + hud_Text + "\" stroke-width = \"1\"/>"
		+ "<line x1 = \"" + (bar_X0 + px_Bar).toFixed(1) + "\" y1 = \"" + (bar_Y - 4).toFixed(1) + "\" x2 = \"" + (bar_X0 + px_Bar).toFixed(1) + "\" y2 = \"" + (bar_Y + 2.6).toFixed(1) + "\" stroke = \"" + hud_Accent + "\" stroke-width = \"1.4\"/>"
		+ "</g>";
}

function render_Hub_Vector_3D_Cartography_SVG(hub_Name, dark_Theme = true, is_Blend_Overlay = false)
{
	// Procedural 100% Pin-Free Architectural 3D Vector Cartography generated directly from each hub's NavGrid & Z elevation mesh.
	// Crisp at 600% zoom, zero baked-in raster pins, run-length merged & cached per (hub, theme, blend) for <0.2ms redraws!
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	const ng = get_Parsed_Hub_NavGrid(hub_Name);
	if(!hub || !ng) { return ""; }
	const cache_Key = hub_Name + "|" + (dark_Theme ? "D" : "L") + "|" + (is_Blend_Overlay ? "B" : "V");
	if(_hub_Vector_Carto_Cache.has(cache_Key))
	{
		return _hub_Vector_Carto_Cache.get(cache_Key);
	}

	const cs = ng.cs;
	const cols = ng.cols;
	const rows = ng.rows;
	const total = ng.total;
	const cells = ng.cells;
	const z0 = ng.z0;
	const has_3D = Boolean(ng.has_3D && z0);
	const W = Number(hub.width || (cols * cs));
	const H = Number(hub.height || (rows * cs));

	// Fast exit for Blend Overlay mode: skip 940k cell classification passes & SVG patterns and emit only the metric HUD!
	let z_Min = Infinity;
	let z_Max = -Infinity;
	let z_Span = 10.0;
	let is_Building = null;
	let is_Shallow_Water = null;
	if(!is_Blend_Overlay)
	{
		if(has_3D)
		{
			for(let i = 0; i < total; i++)
			{
				const c = cells[i];
				if(c === 1 || c === 2 || c === 4 || c === 5 || c === 6 || c === 7)
				{
					const zv = z0[i];
					if(zv > -500)
					{
						if(zv < z_Min) { z_Min = zv; }
						if(zv > z_Max) { z_Max = zv; }
					}
				}
			}
		}
		if(!Number.isFinite(z_Min) || !Number.isFinite(z_Max) || (z_Max - z_Min) < 1.0)
		{
			z_Min = 0;
			z_Max = 10;
		}
		z_Span = Math.max(1.0, z_Max - z_Min);

		is_Building = new Uint8Array(total);
		for(let y = 0; y < rows; y++)
		{
			const off = y * cols;
			for(let x = 0; x < cols; x++)
			{
				if(cells[off + x] !== 0) { continue; }
				let near_Play = false;
				for(let dy = -2; dy <= 2 && !near_Play; dy++)
				{
					const ny = y + dy;
					if(ny < 0 || ny >= rows) { continue; }
					const noff = ny * cols;
					for(let dx = -2; dx <= 2; dx++)
					{
						const nx = x + dx;
						if(nx >= 0 && nx < cols && cells[noff + nx] !== 0) { near_Play = true; break; }
					}
				}
				if(near_Play) { is_Building[off + x] = 1; }
			}
		}

		is_Shallow_Water = new Uint8Array(total);
		for(let y = 0; y < rows; y++)
		{
			const off = y * cols;
			for(let x = 0; x < cols; x++)
			{
				if(cells[off + x] !== 3) { continue; }
				let near_Land = false;
				for(let dy = -1; dy <= 1 && !near_Land; dy++)
				{
					const ny = y + dy;
					if(ny < 0 || ny >= rows) { continue; }
					const noff = ny * cols;
					for(let dx = -1; dx <= 1; dx++)
					{
						const nx = x + dx;
						if(nx >= 0 && nx < cols)
						{
							const nc = cells[noff + nx];
							if(nc !== 3 && nc !== 0) { near_Land = true; break; }
						}
					}
				}
				if(near_Land) { is_Shallow_Water[off + x] = 1; }
			}
		}
	}

	const pal = dark_Theme
		? {
			void_BG: "#101622",
			grid_Line: "rgba(148, 163, 184, 0.06)",
			bldg_Fill: "#1e2636",
			bldg_Hatch: "rgba(9, 13, 22, 0.42)",
			ground_Bands: ["#2a3242", "#323b4e", "#3b465c", "#45516a", "#505d79", "#5c6a88"],
			curb_Fill: "#283040",
			water_Deep: "#0d3556",
			water_Shallow: "#154b76",
			water_Wave: "rgba(125, 211, 252, 0.14)",
			shore_Stroke: "#38bdf8",
			lava_Fill: "#b8320a",
			lava_Core: "#f97316",
			stair_Fill: "#8f6f3c",
			stair_Tread: "rgba(254, 240, 138, 0.34)",
			terrace_Fill: "#5c6d8c",
			bridge_Fill: "#6b5d4c",
			bridge_Rail: "#cbd5e1",
			roof_Fill: "#4d3f4a",
			roof_Hatch: "rgba(245, 158, 11, 0.14)",
			wall_Edge: "#070b13",
			cliff_Dark: "rgba(5, 9, 18, 0.72)",
			cliff_Light: "rgba(203, 213, 225, 0.24)",
			frame_Stroke: "rgba(148, 163, 184, 0.24)",
			hud_BG: "rgba(15, 23, 42, 0.82)",
			hud_Border: "rgba(148, 163, 184, 0.38)",
			hud_Text: "#e2e8f0",
			hud_Accent: "#facc15"
		}
		: {
			void_BG: "#cec0a2",
			grid_Line: "rgba(71, 55, 34, 0.08)",
			bldg_Fill: "#a49375",
			bldg_Hatch: "rgba(68, 52, 32, 0.22)",
			ground_Bands: ["#d5c7ab", "#ddd1b8", "#e5dac3", "#ece3cf", "#f2ead8", "#f7f1e2"],
			curb_Fill: "#cbba9b",
			water_Deep: "#5a93b8",
			water_Shallow: "#7ab3d4",
			water_Wave: "rgba(255, 255, 255, 0.24)",
			shore_Stroke: "#2b648a",
			lava_Fill: "#c23b0c",
			lava_Core: "#fb923c",
			stair_Fill: "#c69e56",
			stair_Tread: "rgba(68, 44, 14, 0.30)",
			terrace_Fill: "#f5eedc",
			bridge_Fill: "#b7996e",
			bridge_Rail: "#5c472c",
			roof_Fill: "#b5967e",
			roof_Hatch: "rgba(92, 54, 34, 0.18)",
			wall_Edge: "#4a3c28",
			cliff_Dark: "rgba(58, 44, 26, 0.56)",
			cliff_Light: "rgba(255, 252, 240, 0.48)",
			frame_Stroke: "rgba(74, 60, 40, 0.36)",
			hud_BG: "rgba(247, 241, 226, 0.90)",
			hud_Border: "rgba(92, 74, 48, 0.45)",
			hud_Text: "#2e2418",
			hud_Accent: "#b45309"
		};

	const parts = [];
	const pat_ID_Pfx = "hm_V3D_" + (dark_Theme ? "D" : "L") + "_";
	if(!is_Blend_Overlay)
	{
		parts.push("<defs>"
			+ "<pattern id = \"" + pat_ID_Pfx + "bldg\" width = \"8\" height = \"8\" patternUnits = \"userSpaceOnUse\" patternTransform = \"rotate(45)\">"
			+ "<line x1 = \"0\" y1 = \"0\" x2 = \"0\" y2 = \"8\" stroke = \"" + pal.bldg_Hatch + "\" stroke-width = \"2.2\"/>"
			+ "</pattern>"
			+ "<pattern id = \"" + pat_ID_Pfx + "water\" width = \"18\" height = \"10\" patternUnits = \"userSpaceOnUse\">"
			+ "<path d = \"M 0,5 Q 4.5,2.5 9,5 T 18,5\" fill = \"none\" stroke = \"" + pal.water_Wave + "\" stroke-width = \"1.1\"/>"
			+ "</pattern>"
			+ "<pattern id = \"" + pat_ID_Pfx + "stairs\" width = \"5\" height = \"5\" patternUnits = \"userSpaceOnUse\">"
			+ "<line x1 = \"0\" y1 = \"2.5\" x2 = \"5\" y2 = \"2.5\" stroke = \"" + pal.stair_Tread + "\" stroke-width = \"1.1\"/>"
			+ "</pattern>"
			+ "<pattern id = \"" + pat_ID_Pfx + "roof\" width = \"7\" height = \"7\" patternUnits = \"userSpaceOnUse\" patternTransform = \"rotate(-45)\">"
			+ "<line x1 = \"0\" y1 = \"0\" x2 = \"0\" y2 = \"7\" stroke = \"" + pal.roof_Hatch + "\" stroke-width = \"1.8\"/>"
			+ "</pattern>"
			+ "</defs>");
	}

	parts.push("<g class = \"hm_Vector_3D_Base\" pointer-events = \"none\">");

	if(!is_Blend_Overlay)
	{
		// 1. Solid cartography backdrop + calibrated 50m survey grid
		parts.push("<rect x = \"0\" y = \"0\" width = \"" + W + "\" height = \"" + H + "\" fill = \"" + pal.void_BG + "\"/>");
		const cal = hub.calibration || { ax: 0.55 };
		const grid_Step_Px = Math.max(36, Math.min(140, 50 / Math.max(0.15, Math.abs(Number(cal.ax || 0.55)))));
		const grid_D = [];
		for(let gx = grid_Step_Px; gx < W; gx += grid_Step_Px) { grid_D.push("M " + gx.toFixed(1) + ",0 L " + gx.toFixed(1) + "," + H); }
		for(let gy = grid_Step_Px; gy < H; gy += grid_Step_Px) { grid_D.push("M 0," + gy.toFixed(1) + " L " + W + "," + gy.toFixed(1)); }
		if(grid_D.length > 0)
		{
			parts.push("<path d = \"" + grid_D.join(" ") + "\" fill = \"none\" stroke = \"" + pal.grid_Line + "\" stroke-width = \"1\"/>");
		}

		// 2. Run-length merged terrain & elevation fills (super fast SVG DOM!)
		const get_Cell_Style_Key = (idx) =>
		{
			const c = cells[idx];
			if(c === 0) { return is_Building[idx] ? "B" : ""; }
			if(c === 3) { return is_Shallow_Water[idx] ? "WS" : "WD"; }
			if(c === 8) { return "L"; }
			if(c === 6) { return "S"; }
			if(c === 5) { return "U"; }
			if(c === 4) { return "T"; }
			if(c === 7) { return "J"; }
			if(c === 2 && !has_3D) { return "R"; }
			if(has_3D && z0[idx] > -500)
			{
				const norm = Math.max(0, Math.min(0.999, (z0[idx] - z_Min) / z_Span));
				const b_Idx = Math.floor(norm * pal.ground_Bands.length);
				return "G" + b_Idx;
			}
			return "G2";
		};

		const fill_By_Key = {
			B: pal.bldg_Fill,
			WD: pal.water_Deep,
			WS: pal.water_Shallow,
			L: pal.lava_Fill,
			S: pal.stair_Fill,
			U: pal.bridge_Fill,
			T: pal.terrace_Fill,
			J: pal.roof_Fill,
			R: pal.curb_Fill
		};
		for(let b = 0; b < pal.ground_Bands.length; b++) { fill_By_Key["G" + b] = pal.ground_Bands[b]; }

		const hatch_Overlay_Rects = [];
		for(let y = 0; y < rows; y++)
		{
			const off = y * cols;
			const py = y * cs;
			let x = 0;
			while(x < cols)
			{
				const k = get_Cell_Style_Key(off + x);
				let x2 = x + 1;
				while(x2 < cols && get_Cell_Style_Key(off + x2) === k) { x2++; }
				if(k)
				{
					const px = x * cs;
					const rw = (x2 - x) * cs;
					parts.push("<rect x = \"" + px + "\" y = \"" + py + "\" width = \"" + rw + "\" height = \"" + cs + "\" fill = \"" + fill_By_Key[k] + "\"/>");
					if(k === "B")
					{
						hatch_Overlay_Rects.push("<rect x = \"" + px + "\" y = \"" + py + "\" width = \"" + rw + "\" height = \"" + cs + "\" fill = \"url(#" + pat_ID_Pfx + "bldg)\"/>");
					}
					else if(k === "WD" || k === "WS")
					{
						hatch_Overlay_Rects.push("<rect x = \"" + px + "\" y = \"" + py + "\" width = \"" + rw + "\" height = \"" + cs + "\" fill = \"url(#" + pat_ID_Pfx + "water)\"/>");
					}
					else if(k === "S")
					{
						hatch_Overlay_Rects.push("<rect x = \"" + px + "\" y = \"" + py + "\" width = \"" + rw + "\" height = \"" + cs + "\" fill = \"url(#" + pat_ID_Pfx + "stairs)\"/>");
					}
					else if(k === "J")
					{
						hatch_Overlay_Rects.push("<rect x = \"" + px + "\" y = \"" + py + "\" width = \"" + rw + "\" height = \"" + cs + "\" fill = \"url(#" + pat_ID_Pfx + "roof)\"/>");
					}
					else if(k === "L")
					{
						hatch_Overlay_Rects.push("<rect x = \"" + (px + 1.5) + "\" y = \"" + (py + 1.5) + "\" width = \"" + Math.max(2, rw - 3) + "\" height = \"" + Math.max(2, cs - 3) + "\" fill = \"" + pal.lava_Core + "\" opacity = \"0.65\"/>");
					}
				}
				x = x2;
			}
		}
		if(hatch_Overlay_Rects.length > 0)
		{
			parts.push(hatch_Overlay_Rects.join(""));
		}
	}

	// 3. Crisp Architectural Edge Strokes (Standalone Vector mode only — never draw blocky cell-grid squares over 3D Ortho artwork!)
	if(!is_Blend_Overlay)
	{
		const wall_Segs = [];
		const shore_Segs = [];
		const bridge_Segs = [];
		const cliff_Dark_Segs = [];
		const cliff_Light_Segs = [];
		const CLIFF_DZ_M = 2.2;

		for(let y = 0; y < rows; y++)
		{
			const off = y * cols;
			const py = y * cs;
			const py1 = py + cs;
			for(let x = 0; x < cols; x++)
			{
				const i = off + x;
				const c = cells[i];
				const px = x * cs;
				const px1 = px + cs;

				// Right neighbor edge (x -> x + 1)
				if(x + 1 < cols)
				{
					const j = i + 1;
					const c2 = cells[j];
					if((c === 0) !== (c2 === 0))
					{
						wall_Segs.push("M " + px1 + "," + py + " L " + px1 + "," + py1);
					}
					else if((c === 3) !== (c2 === 3) && c !== 0 && c2 !== 0)
					{
						shore_Segs.push("M " + px1 + "," + py + " L " + px1 + "," + py1);
					}
					else if((c === 5) !== (c2 === 5) && c !== 0 && c2 !== 0)
					{
						bridge_Segs.push("M " + px1 + "," + py + " L " + px1 + "," + py1);
					}
					else if(has_3D && c !== 0 && c2 !== 0 && c !== 3 && c2 !== 3 && z0[i] > -500 && z0[j] > -500)
					{
						const dz = z0[j] - z0[i];
						if(Math.abs(dz) >= CLIFF_DZ_M)
						{
							cliff_Dark_Segs.push("M " + px1 + "," + py + " L " + px1 + "," + py1);
							const ox = dz > 0 ? (px1 + 1.1) : (px1 - 1.1);
							cliff_Light_Segs.push("M " + ox.toFixed(1) + "," + py + " L " + ox.toFixed(1) + "," + py1);
						}
					}
				}
				// Bottom neighbor edge (y -> y + 1)
				if(y + 1 < rows)
				{
					const j = i + cols;
					const c2 = cells[j];
					if((c === 0) !== (c2 === 0))
					{
						wall_Segs.push("M " + px + "," + py1 + " L " + px1 + "," + py1);
					}
					else if((c === 3) !== (c2 === 3) && c !== 0 && c2 !== 0)
					{
						shore_Segs.push("M " + px + "," + py1 + " L " + px1 + "," + py1);
					}
					else if((c === 5) !== (c2 === 5) && c !== 0 && c2 !== 0)
					{
						bridge_Segs.push("M " + px + "," + py1 + " L " + px1 + "," + py1);
					}
					else if(has_3D && c !== 0 && c2 !== 0 && c !== 3 && c2 !== 3 && z0[i] > -500 && z0[j] > -500)
					{
						const dz = z0[j] - z0[i];
						if(Math.abs(dz) >= CLIFF_DZ_M)
						{
							cliff_Dark_Segs.push("M " + px + "," + py1 + " L " + px1 + "," + py1);
							const oy = dz > 0 ? (py1 + 1.1) : (py1 - 1.1);
							cliff_Light_Segs.push("M " + px + "," + oy.toFixed(1) + " L " + px1 + "," + oy.toFixed(1));
						}
					}
				}
			}
		}

		if(cliff_Light_Segs.length > 0)
		{
			parts.push("<path d = \"" + cliff_Light_Segs.join(" ") + "\" fill = \"none\" stroke = \"" + pal.cliff_Light + "\" stroke-width = \"1.1\"/>");
		}
		if(cliff_Dark_Segs.length > 0)
		{
			parts.push("<path d = \"" + cliff_Dark_Segs.join(" ") + "\" fill = \"none\" stroke = \"" + pal.cliff_Dark + "\" stroke-width = \"1.35\"/>");
		}
		if(shore_Segs.length > 0)
		{
			parts.push("<path d = \"" + shore_Segs.join(" ") + "\" fill = \"none\" stroke = \"" + pal.shore_Stroke + "\" stroke-width = \"1.7\" stroke-linecap = \"round\"/>");
		}
		if(bridge_Segs.length > 0)
		{
			parts.push("<path d = \"" + bridge_Segs.join(" ") + "\" fill = \"none\" stroke = \"" + pal.bridge_Rail + "\" stroke-width = \"1.6\" stroke-linecap = \"round\"/>");
		}
		if(wall_Segs.length > 0)
		{
			parts.push("<path d = \"" + wall_Segs.join(" ") + "\" fill = \"none\" stroke = \"" + pal.wall_Edge + "\" stroke-width = \"1.9\" stroke-linecap = \"square\"/>");
		}
	}

	// 4. Clean Architectural Map Border + Toggleable Side-by-Side Compass Rose & True-Metric Scale Bar Overlay
	// [RETIREMENT_FLAG] Baked-in compass/scale elements are retired; always rendered as toggleable SVG overlay (and composited dynamically on download only if requested).
	if(!is_Blend_Overlay)
	{
		parts.push("<rect x = \"3\" y = \"3\" width = \"" + (W - 6) + "\" height = \"" + (H - 6) + "\" rx = \"4\" fill = \"none\" stroke = \"" + pal.frame_Stroke + "\" stroke-width = \"1.5\"/>");
	}
	const cal_Scale = hub.calibration || { ax: 0.55 };
	const m_Per_Px = Math.max(0.15, Math.abs(Number(cal_Scale.ax || 0.55)));
	const hud_SVG = render_Map_Compass_Scale_Overlay_SVG(W, H, m_Per_Px, dark_Theme);
	if(hud_SVG) { parts.push(hud_SVG); }

	parts.push("</g>");
	const out = parts.join("");
	_hub_Vector_Carto_Cache.set(cache_Key, out);
	return out;
}

function get_Hub_Waypoint_Shortest_Matrix(hub_Name)
{
	if(_hub_Waypoint_Matrix_Cache.has(hub_Name))
	{
		return _hub_Waypoint_Matrix_Cache.get(hub_Name);
	}
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub || !hub.waypoints || !Array.isArray(hub.waypoint_Edges) || hub.waypoint_Edges.length === 0)
	{
		_hub_Waypoint_Matrix_Cache.set(hub_Name, null);
		return null;
	}
	const keys = Object.keys(hub.waypoints);
	const n = keys.length;
	const idx_By_Key = new Map();
	const pts = new Array(n);
	const meters_Pts = new Array(n);
	for(let i = 0; i < n; i++)
	{
		idx_By_Key.set(keys[i], i);
		pts[i] = hub.waypoints[keys[i]];
		meters_Pts[i] = convert_Hub_UV_To_Meters(hub, pts[i].u, pts[i].v);
	}
	const dist = new Array(n);
	const next = new Array(n);
	for(let i = 0; i < n; i++)
	{
		dist[i] = new Float64Array(n).fill(Infinity);
		next[i] = new Int16Array(n).fill(-1);
		dist[i][i] = 0;
		next[i][i] = i;
	}
	for(let i = 0; i < hub.waypoint_Edges.length; i++)
	{
		const [a, b] = hub.waypoint_Edges[i];
		const ia = idx_By_Key.get(a);
		const ib = idx_By_Key.get(b);
		if(ia === undefined || ib === undefined) { continue; }
		const d = Math.hypot(meters_Pts[ib].x - meters_Pts[ia].x, meters_Pts[ib].y - meters_Pts[ia].y);
		if(d < dist[ia][ib])
		{
			dist[ia][ib] = d;
			next[ia][ib] = ib;
		}
		if(d < dist[ib][ia])
		{
			dist[ib][ia] = d;
			next[ib][ia] = ia;
		}
	}
	// Floyd-Warshall all-pairs shortest paths (runs once per hub in <0.1ms)
	for(let k = 0; k < n; k++)
	{
		const dk = dist[k];
		for(let i = 0; i < n; i++)
		{
			const dik = dist[i][k];
			if(dik === Infinity) { continue; }
			const di = dist[i];
			const ni = next[i];
			for(let j = 0; j < n; j++)
			{
				const cand = dik + dk[j];
				if(cand < di[j] - 1e-6)
				{
					di[j] = cand;
					ni[j] = ni[k];
				}
			}
		}
	}
	const mat = { n: n, keys: keys, pts: pts, meters_Pts: meters_Pts, dist: dist, next: next };
	_hub_Waypoint_Matrix_Cache.set(hub_Name, mat);
	return mat;
}

function find_Nearest_Two_Waypoints(mat, m_Pt)
{
	let b1_Idx = -1, b1_D = Infinity;
	let b2_Idx = -1, b2_D = Infinity;
	const m_Pts = mat.meters_Pts;
	const px = m_Pt.x, py = m_Pt.y;
	for(let i = 0; i < mat.n; i++)
	{
		const d = Math.hypot(m_Pts[i].x - px, m_Pts[i].y - py);
		if(d < b1_D)
		{
			b2_Idx = b1_Idx; b2_D = b1_D;
			b1_Idx = i; b1_D = d;
		}
		else if(d < b2_D)
		{
			b2_Idx = i; b2_D = d;
		}
	}
	const res = [];
	if(b1_Idx !== -1) { res.push({ i: b1_Idx, d: b1_D }); }
	if(b2_Idx !== -1) { res.push({ i: b2_Idx, d: b2_D }); }
	return res;
}

function compute_Hub_Obstacle_Route(hub_Name, pt_A, pt_B, mob_Cfg = null, is_Mounted = false)
{
	if(!pt_A || !pt_B)
	{
		return { points: [], meters: 0 };
	}
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub)
	{
		const uA = Number(pt_A.u), vA = Number(pt_A.v), uB = Number(pt_B.u), vB = Number(pt_B.v);
		if(Number.isFinite(uA) && Number.isFinite(vA) && Number.isFinite(uB) && Number.isFinite(vB))
		{
			const stub = (typeof DDO_HUB_MAP_MANIFEST !== "undefined" && DDO_HUB_MAP_MANIFEST && DDO_HUB_MAP_MANIFEST.uv_Stubs)
				? DDO_HUB_MAP_MANIFEST.uv_Stubs[hub_Name]
				: null;
			const m_Per_U = (stub && Number(stub.m_Per_U) > 0) ? Number(stub.m_Per_U) : 0.55;
			return { points: [{ u: uA, v: vA }, { u: uB, v: vB }], meters: Math.hypot(uB - uA, vB - vA) * m_Per_U };
		}
		return { points: [], meters: 0 };
	}
	const disp_A = get_Hub_Display_UV(pt_A);
	const disp_B = get_Hub_Display_UV(pt_B);
	const jump_Prof = get_Effective_NavGrid_Jump_Profile(mob_Cfg, is_Mounted);
	const cache_Key = hub_Name + "|" + jump_Prof.cache_Tag + "|" + Number(pt_A.u).toFixed(1) + "," + Number(pt_A.v).toFixed(1) + "," + (pt_A.z ?? "") + "," + (pt_A.oz ?? "") + "|" + disp_A.u.toFixed(1) + "," + disp_A.v.toFixed(1)
		+ "->" + Number(pt_B.u).toFixed(1) + "," + Number(pt_B.v).toFixed(1) + "," + (pt_B.z ?? "") + "," + (pt_B.oz ?? "") + "|" + disp_B.u.toFixed(1) + "," + disp_B.v.toFixed(1);
	const cached = _hub_Route_Leg_Cache.get(cache_Key);
	if(cached) { return cached; }

	// Prefer true multi-Z weighted NavGrid when available for this hub!
	const ng = get_Parsed_Hub_NavGrid(hub_Name);
	if(ng)
	{
		const ng_Res = compute_Hub_NavGrid_Route(hub_Name, hub, ng, pt_A, pt_B, disp_A, disp_B, mob_Cfg, is_Mounted);
		if(_hub_Route_Leg_Cache.size > 8000) { _hub_Route_Leg_Cache.clear(); }
		_hub_Route_Leg_Cache.set(cache_Key, ng_Res);
		return ng_Res;
	}

	const mA = convert_Hub_UV_To_Meters(hub, pt_A.u, pt_A.v);
	const mB = convert_Hub_UV_To_Meters(hub, pt_B.u, pt_B.v);
	const direct_M = Math.hypot(mB.x - mA.x, mB.y - mA.y);
	const mat = get_Hub_Waypoint_Shortest_Matrix(hub_Name);
	if(direct_M <= 20 || !mat)
	{
		const direct_Res = { points: [disp_A, disp_B], meters: Number(direct_M.toFixed(1)) };
		_hub_Route_Leg_Cache.set(cache_Key, direct_Res);
		return direct_Res;
	}

	const near_A = find_Nearest_Two_Waypoints(mat, mA);
	const near_B = find_Nearest_Two_Waypoints(mat, mB);
	let best_D = Infinity;
	let best_IA = -1;
	let best_IB = -1;
	let use_Direct = false;

	// If start and end share the same closest road junction (same street block), allow direct walk
	if(near_A.length > 0 && near_B.length > 0 && near_A[0].i === near_B[0].i && direct_M <= 42)
	{
		best_D = direct_M;
		use_Direct = true;
	}

	for(let a = 0; a < near_A.length; a++)
	{
		const ia = near_A[a].i;
		const da = near_A[a].d;
		for(let b = 0; b < near_B.length; b++)
		{
			const ib = near_B[b].i;
			const mid_D = mat.dist[ia][ib];
			if(mid_D === Infinity) { continue; }
			const tot = da + mid_D + near_B[b].d;
			if(tot < best_D - 1e-6)
			{
				best_D = tot;
				best_IA = ia;
				best_IB = ib;
				use_Direct = false;
			}
		}
	}

	let res;
	if(use_Direct || best_IA === -1 || best_IB === -1)
	{
		res = { points: [disp_A, disp_B], meters: Number(direct_M.toFixed(1)) };
	}
	else
	{
		const path_Pts = [disp_A];
		let cur = best_IA;
		let guard = 0;
		while(cur !== -1 && guard++ < mat.n + 2)
		{
			path_Pts.push({ u: mat.pts[cur].u, v: mat.pts[cur].v });
			if(cur === best_IB) { break; }
			cur = mat.next[cur][best_IB];
		}
		path_Pts.push(disp_B);
		res = { points: path_Pts, meters: Number(best_D.toFixed(1)) };
	}
	if(_hub_Route_Leg_Cache.size > 8000) { _hub_Route_Leg_Cache.clear(); }
	_hub_Route_Leg_Cache.set(cache_Key, res);
	return res;
}

function get_DDO_Wiki_Quest_Map_URL(quest_Name)
{
	const clean = String(quest_Name || "").trim().replace(/\s*\(Legendary\)\s*$/i, "");
	return "https://ddowiki.com/page/" + encodeURIComponent(clean.replace(/ /g, "_")) + "#Maps";
}

const _hub_TP_Gate_Alias_Cache = new Map();

function get_Hub_Teleport_Spawn_Gate_Alias_Map(hub_Name)
{
	// Detects any Teleport Spawn (kind === "teleport") whose coordinates overlap an existing connection point
	// (hub gate, wilderness gate, airship tower, or teleporter) and aliases it onto that connection point so it
	// never creates a redundant overlapping pin or inflates a gate cluster badge.
	if(!hub_Name) { return { tp_To_Gate: new Map(), gate_To_TPs: new Map() }; }
	if(_hub_TP_Gate_Alias_Cache.has(hub_Name)) { return _hub_TP_Gate_Alias_Cache.get(hub_Name); }
	const tp_To_Gate = new Map();
	const gate_To_TPs = new Map();
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub || !Array.isArray(hub.portals) || hub.portals.length < 2)
	{
		const empty = { tp_To_Gate: tp_To_Gate, gate_To_TPs: gate_To_TPs };
		if(hub) { _hub_TP_Gate_Alias_Cache.set(hub_Name, empty); }
		return empty;
	}
	const diag = Math.hypot(Number(hub.width || 810), Number(hub.height || 695));
	const map_Base = Math.max(0.42, Math.min(1.48, diag / 1067.3));
	const overlap_Thresh = Math.max(11.5, 15.0 * map_Base);
	const kind_Prio = { hub: 0, wilderness: 1, airship: 2, teleporter: 3 };
	const gates = hub.portals.filter(p => p && !p.arrival_Only && (p.kind === "hub" || p.kind === "wilderness" || p.kind === "airship" || p.kind === "teleporter"));
	for(let i = 0; i < hub.portals.length; i++)
	{
		const p = hub.portals[i];
		if(!p || p.kind !== "teleport") { continue; }
		if(p.arrival_Alias)
		{
			const explicit_Gate = hub.portals.find(g => g && g.key === p.arrival_Alias);
			if(explicit_Gate)
			{
				tp_To_Gate.set(p.key, explicit_Gate);
				if(!gate_To_TPs.has(explicit_Gate.key)) { gate_To_TPs.set(explicit_Gate.key, []); }
				gate_To_TPs.get(explicit_Gate.key).push(p);
				continue;
			}
		}
		const dp = get_Hub_Display_UV(p);
		let best_Gate = null;
		let best_Score = Infinity;
		for(let j = 0; j < gates.length; j++)
		{
			const g = gates[j];
			if(g.key === p.key) { continue; }
			const dg = get_Hub_Display_UV(g);
			const d = Math.hypot(dp.u - dg.u, dp.v - dg.v);
			if(d <= overlap_Thresh)
			{
				const prio = kind_Prio[g.kind] !== undefined ? kind_Prio[g.kind] : 4;
				const score = prio * 100 + d;
				if(score < best_Score)
				{
					best_Score = score;
					best_Gate = g;
				}
			}
		}
		if(best_Gate)
		{
			tp_To_Gate.set(p.key, best_Gate);
			if(!gate_To_TPs.has(best_Gate.key)) { gate_To_TPs.set(best_Gate.key, []); }
			gate_To_TPs.get(best_Gate.key).push(p);
		}
	}
	const res = { tp_To_Gate: tp_To_Gate, gate_To_TPs: gate_To_TPs };
	_hub_TP_Gate_Alias_Cache.set(hub_Name, res);
	return res;
}

function get_Hub_Map_Portal_UV(hub_Name, portal_Key)
{
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub || !Array.isArray(hub.portals)) { return null; }
	const exact = hub.portals.find(p => p.key === portal_Key);
	if(exact)
	{
		if(exact.kind === "teleport")
		{
			const alias_Map = get_Hub_Teleport_Spawn_Gate_Alias_Map(hub_Name);
			const aliased_Gate = alias_Map.tp_To_Gate.get(exact.key);
			if(aliased_Gate && !exact.arrival_Alias)
			{
				return Object.assign({}, exact, { arrival_Alias: aliased_Gate.key, aliased_Gate_Label: aliased_Gate.label });
			}
		}
		return exact;
	}
	const def_P = hub.portals.find(p => p.key === (hub.default_Arrival || "__Teleport__"));
	return def_P || hub.portals[0] || null;
}

function render_Hub_Portal_Marker_SVG(portal_Kind, cx, cy, is_Start)
{
	// Museum-grade vector remasters traced directly from DDO's official 10x10 / 11x11 map legend textures:
	// - "hub"        (0x4102B18A): Bright lime-green 8-point compass star with neon highlight cross & black outline
	// - "wilderness" (0x410080E1): Warm golden-yellow 4-corner flared X-frame with hollow center square & ochre shading
	// - "airship"    (0x4102CF73): Upright chunky emerald-green anchor with flat crossbar, squared U-flukes & lime highlight
	// - "teleporter" (0x41009E23): Faceted icy-blue crystal globe with white specular glints & sapphire shadow
	// - "teleport"   (0x41058BEE): Deep indigo/electric-blue concentric arcane portal ring with glowing center pip
	const x = cx.toFixed(1);
	const y = cy.toFixed(1);
	const s = is_Start ? 1.24 : 1.0;
	const f = (v) => v.toFixed(2);

	const hit_Circle = "<circle class = \"hm_Portal_Hit\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"" + (is_Start ? "11.5" : "10.0") + "\" fill = \"transparent\"/>";
	if(use_Pixel_Hub_Map_Icons() && DDO_HUB_MAP_ICON_SPRITES[portal_Kind])
	{
		const sz = (is_Start ? 17.5 : 14.0);
		return hit_Circle
			+ (is_Start ? ("<circle class = \"hm_Portal_Start_Ring\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"" + (sz * 0.62).toFixed(1) + "\"/>") : "")
			+ "<image class = \"hm_Portal_Sprite\" href = \"" + DDO_HUB_MAP_ICON_SPRITES[portal_Kind] + "\" x = \"" + (cx - sz / 2).toFixed(1) + "\" y = \"" + (cy - sz / 2).toFixed(1) + "\" width = \"" + sz.toFixed(1) + "\" height = \"" + sz.toFixed(1) + "\" preserveAspectRatio = \"xMidYMid meet\"/>";
	}

	const start_Ring = hit_Circle + (is_Start
		? ("<circle class = \"hm_Portal_Start_Ring\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"" + (10.5 * s).toFixed(1) + "\"/>")
		: "");

	if(portal_Kind === "wilderness")
	{
		// Pixel-faithful remaster of 0x410080E1 (10x10): bold bright gold 4-corner flared X-frame with crisp hollow center
		const o = 6.15 * s;  // outer corner extent
		const e = 2.05 * s;  // chunky corner block inner edge
		const n = 3.15 * s;  // pinched N/E/S/W side bridge
		const h = 1.45 * s;  // hollow center square half-size
		const d_Outer = ""
			+ "M " + f(-o) + "," + f(-o) + " L " + f(-e) + "," + f(-o)
			+ " L " + f(-e) + "," + f(-n) + " L " + f(e) + "," + f(-n)
			+ " L " + f(e) + "," + f(-o) + " L " + f(o) + "," + f(-o)
			+ " L " + f(o) + "," + f(-e) + " L " + f(n) + "," + f(-e)
			+ " L " + f(n) + "," + f(e) + " L " + f(o) + "," + f(e)
			+ " L " + f(o) + "," + f(o) + " L " + f(e) + "," + f(o)
			+ " L " + f(e) + "," + f(n) + " L " + f(-e) + "," + f(n)
			+ " L " + f(-e) + "," + f(o) + " L " + f(-o) + "," + f(o)
			+ " L " + f(-o) + "," + f(e) + " L " + f(-n) + "," + f(e)
			+ " L " + f(-n) + "," + f(-e) + " L " + f(-o) + "," + f(-e) + " Z";
		const d_Hole = "M " + f(-h) + "," + f(-h) + " L " + f(-h) + "," + f(h)
			+ " L " + f(h) + "," + f(h) + " L " + f(h) + "," + f(-h) + " Z";
		const d_Hi = "M " + f(-5.2 * s) + "," + f(-5.1 * s) + " L " + f(-2.9 * s) + "," + f(-5.1 * s)
			+ " M " + f(2.9 * s) + "," + f(-5.1 * s) + " L " + f(5.2 * s) + "," + f(-5.1 * s)
			+ " M " + f(-2.2 * s) + "," + f(-2.3 * s) + " L " + f(2.2 * s) + "," + f(-2.3 * s)
			+ " M " + f(-5.1 * s) + "," + f(2.9 * s) + " L " + f(-5.1 * s) + "," + f(5.1 * s);
		const d_Sh = "M " + f(-5.2 * s) + "," + f(5.2 * s) + " L " + f(-2.9 * s) + "," + f(5.2 * s)
			+ " M " + f(2.9 * s) + "," + f(5.2 * s) + " L " + f(5.2 * s) + "," + f(5.2 * s)
			+ " M " + f(5.2 * s) + "," + f(2.9 * s) + " L " + f(5.2 * s) + "," + f(5.2 * s);
		return start_Ring + "<g class = \"hm_Portal_Exit_Group\" transform = \"translate(" + x + "," + y + ")\">"
			+ "<path class = \"hm_Portal_Wild_Shape\" fill-rule = \"evenodd\" d = \"" + d_Outer + " " + d_Hole + "\"/>"
			+ "<path d = \"" + d_Hi + "\" fill = \"none\" stroke = \"#fff9a8\" stroke-width = \"" + f(1.1 * s) + "\" stroke-linecap = \"square\" pointer-events = \"none\"/>"
			+ "<path d = \"" + d_Sh + "\" fill = \"none\" stroke = \"#b87c06\" stroke-width = \"" + f(1.0 * s) + "\" stroke-linecap = \"square\" pointer-events = \"none\"/>"
			+ "<rect x = \"" + f(-h) + "\" y = \"" + f(-h) + "\" width = \"" + f(2 * h) + "\" height = \"" + f(2 * h) + "\" fill = \"none\" stroke = \"#050503\" stroke-width = \"" + f(0.95 * s) + "\" pointer-events = \"none\"/>"
			+ "</g>";
	}

	if(portal_Kind === "airship")
	{
		// Pixel-faithful remaster of 0x4102CF73 (10x10): tall bright neon-emerald upright anchor with crossbar, squared U-flukes & bottom keel point
		const d_Body = ""
			+ "M " + f(-1.35 * s) + "," + f(-6.2 * s)
			+ " L " + f(1.35 * s) + "," + f(-6.2 * s)
			+ " L " + f(1.35 * s) + "," + f(-3.75 * s)
			+ " L " + f(3.55 * s) + "," + f(-3.75 * s)
			+ " L " + f(3.55 * s) + "," + f(-1.55 * s)
			+ " L " + f(1.35 * s) + "," + f(-1.55 * s)
			+ " L " + f(1.35 * s) + "," + f(2.85 * s)
			+ " L " + f(3.25 * s) + "," + f(2.85 * s)
			+ " L " + f(3.25 * s) + "," + f(-0.15 * s)
			+ " L " + f(5.65 * s) + "," + f(-0.15 * s)
			+ " L " + f(5.65 * s) + "," + f(3.65 * s)
			+ " C " + f(5.65 * s) + "," + f(5.05 * s) + " " + f(4.45 * s) + "," + f(5.45 * s) + " " + f(1.75 * s) + "," + f(5.45 * s)
			+ " L " + f(0.9 * s) + "," + f(6.2 * s)
			+ " L " + f(-0.9 * s) + "," + f(6.2 * s)
			+ " L " + f(-1.75 * s) + "," + f(5.45 * s)
			+ " C " + f(-4.45 * s) + "," + f(5.45 * s) + " " + f(-5.65 * s) + "," + f(5.05 * s) + " " + f(-5.65 * s) + "," + f(3.65 * s)
			+ " L " + f(-5.65 * s) + "," + f(-0.15 * s)
			+ " L " + f(-3.25 * s) + "," + f(-0.15 * s)
			+ " L " + f(-3.25 * s) + "," + f(2.85 * s)
			+ " L " + f(-1.35 * s) + "," + f(2.85 * s)
			+ " L " + f(-1.35 * s) + "," + f(-1.55 * s)
			+ " L " + f(-3.55 * s) + "," + f(-1.55 * s)
			+ " L " + f(-3.55 * s) + "," + f(-3.75 * s)
			+ " L " + f(-1.35 * s) + "," + f(-3.75 * s) + " Z";
		const d_Hi = "M " + f(-0.25 * s) + "," + f(-5.2 * s) + " L " + f(-0.25 * s) + "," + f(4.6 * s)
			+ " M " + f(-2.65 * s) + "," + f(-2.65 * s) + " L " + f(2.65 * s) + "," + f(-2.65 * s)
			+ " M " + f(-4.45 * s) + "," + f(0.85 * s) + " L " + f(-4.45 * s) + "," + f(4.0 * s) + " L " + f(4.45 * s) + "," + f(4.0 * s) + " L " + f(4.45 * s) + "," + f(0.85 * s);
		return start_Ring + "<g class = \"hm_Portal_Airship_Group\" transform = \"translate(" + x + "," + y + ")\">"
			+ "<path class = \"hm_Portal_Anchor_Shape\" d = \"" + d_Body + "\"/>"
			+ "<path d = \"" + d_Hi + "\" fill = \"none\" stroke = \"#88ff70\" stroke-width = \"" + f(1.25 * s) + "\" stroke-linecap = \"round\" stroke-linejoin = \"round\" pointer-events = \"none\"/>"
			+ "</g>";
	}

	if(portal_Kind === "teleporter")
	{
		// Pixel-faithful remaster of 0x41009E23 (10x10): faceted crystal-ice & cobalt globe with blazing white top-left facets
		const r = 6.6 * s;
		return start_Ring + "<g class = \"hm_Portal_Globe_Group\" transform = \"translate(" + x + "," + y + ")\">"
			+ "<circle class = \"hm_Portal_Globe_Rim\" cx = \"0\" cy = \"0\" r = \"" + f(r) + "\"/>"
			+ "<circle cx = \"0\" cy = \"0\" r = \"" + f(r * 0.88) + "\" fill = \"#60bdf8\" pointer-events = \"none\"/>"
			+ "<path d = \"M " + f(-r * 0.82) + "," + f(r * 0.15) + " A " + f(r * 0.85) + "," + f(r * 0.85) + " 0 0 1 " + f(r * 0.72) + "," + f(-r * 0.42) + " L " + f(r * 0.52) + "," + f(r * 0.35) + " L " + f(-r * 0.45) + "," + f(r * 0.65) + " Z\" fill = \"#dff6ff\" pointer-events = \"none\"/>"
			+ "<polygon points = \"" + f(-r * 0.62) + "," + f(-r * 0.42) + " " + f(r * 0.25) + "," + f(-r * 0.75) + " " + f(r * 0.68) + "," + f(-r * 0.08) + " " + f(r * 0.12) + "," + f(r * 0.48) + " " + f(-r * 0.64) + "," + f(r * 0.22) + "\" fill = \"#ffffff\" pointer-events = \"none\"/>"
			+ "<polygon points = \"" + f(-r * 0.18) + "," + f(-r * 0.12) + " " + f(r * 0.44) + "," + f(-r * 0.36) + " " + f(r * 0.56) + "," + f(r * 0.26) + " " + f(-r * 0.05) + "," + f(r * 0.42) + "\" fill = \"#7ccdf8\" pointer-events = \"none\"/>"
			+ "<polygon points = \"" + f(-r * 0.58) + "," + f(r * 0.26) + " " + f(-r * 0.08) + "," + f(r * 0.22) + " " + f(r * 0.08) + "," + f(r * 0.78) + " " + f(-r * 0.52) + "," + f(r * 0.64) + "\" fill = \"#3b82f6\" pointer-events = \"none\"/>"
			+ "<path d = \"M " + f(-r * 0.55) + "," + f(r * 0.62) + " A " + f(r * 0.84) + "," + f(r * 0.84) + " 0 0 0 " + f(r * 0.82) + "," + f(-r * 0.22) + "\" fill = \"none\" stroke = \"#164494\" stroke-width = \"" + f(1.55 * s) + "\" stroke-linecap = \"round\" pointer-events = \"none\"/>"
			+ "</g>";
	}

	if(portal_Kind === "teleport")
	{
		// Pixel-faithful remaster of 0x41058BEE (11x11): deep indigo outer rim, bright cobalt-blue ring, dark navy trench & crisp white center pip
		const r = 6.9 * s;
		return start_Ring + "<g class = \"hm_Portal_TP_Group\" transform = \"translate(" + x + "," + y + ")\">"
			+ "<circle class = \"hm_Portal_TP_Rim\" cx = \"0\" cy = \"0\" r = \"" + f(r) + "\"/>"
			+ "<circle class = \"hm_Portal_TP_Halo\" cx = \"0\" cy = \"0\" r = \"" + f(r * 0.74) + "\"/>"
			+ "<circle cx = \"0\" cy = \"0\" r = \"" + f(r * 0.46) + "\" fill = \"#09103c\" pointer-events = \"none\"/>"
			+ "<circle class = \"hm_Portal_TP_Inner\" cx = \"0\" cy = \"0\" r = \"" + f(r * 0.21) + "\"/>"
			+ "</g>";
	}

	// Pixel-faithful remaster of 0x4102B18A (10x10): full bold neon-green 8-point compass diamond star with crisp black border & bright core cross
	const R_Maj = 8.4 * s;
	const R_Min = 6.1 * s;
	const R_In  = 4.2 * s;
	const pts = [];
	for(let i = 0; i < 16; i++)
	{
		const ang = (i * Math.PI / 8) - (Math.PI / 2);
		const rad = (i % 4 === 0) ? R_Maj : ((i % 2 === 0) ? R_Min : R_In);
		pts.push(f(Math.cos(ang) * rad) + "," + f(Math.sin(ang) * rad));
	}
	return start_Ring + "<g transform = \"translate(" + x + "," + y + ")\">"
		+ "<polygon class = \"hm_Portal_Compass\" points = \"" + pts.join(" ") + "\"/>"
		+ "<polygon points = \"0," + f(-4.6 * s) + " " + f(4.6 * s) + ",0 0," + f(4.6 * s) + " " + f(-4.6 * s) + ",0\" fill = \"#108a10\" opacity = \"0.45\" pointer-events = \"none\"/>"
		+ "<path class = \"hm_Portal_Compass_Core\" d = \"M 0," + f(-5.9 * s) + " L 0," + f(5.9 * s) + " M " + f(-5.9 * s) + ",0 L " + f(5.9 * s) + ",0\"/>"
		+ "<circle cx = \"0\" cy = \"0\" r = \"" + f(1.55 * s) + "\" fill = \"#e2ffd6\" pointer-events = \"none\"/>"
		+ "</g>";
}

function render_Hub_Quest_Mini_Icon_SVG(quest_Kind, cx, cy)
{
	const sprite_Key = DDO_HUB_MAP_ICON_SPRITES[quest_Kind] ? quest_Kind : "door";
	if(use_Pixel_Hub_Map_Icons() && DDO_HUB_MAP_ICON_SPRITES[sprite_Key])
	{
		const sz = 12.5;
		return "<image class = \"hm_Mini_Sprite\" href = \"" + DDO_HUB_MAP_ICON_SPRITES[sprite_Key] + "\" x = \"" + (cx - sz / 2).toFixed(1) + "\" y = \"" + (cy - sz / 2).toFixed(1) + "\" width = \"" + sz.toFixed(1) + "\" height = \"" + sz.toFixed(1) + "\" preserveAspectRatio = \"xMidYMid meet\"/>";
	}
	const x = cx.toFixed(1);
	const y = cy.toFixed(1);
	if(quest_Kind === "raid_npc" || quest_Kind === "raid")
	{
		// Pixel-faithful remaster of 0x41058BEA (11x11): bright neon-yellow door frame, rich crimson door, twin white panes & dark knob
		return "<g transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<rect class = \"hm_Mini_Raid_Frame\" x = \"-4.6\" y = \"-5.5\" width = \"9.2\" height = \"11.0\" rx = \"0.3\" paint-order = \"stroke\"/>"
			+ "<rect class = \"hm_Mini_Raid_Panel\" x = \"-2.9\" y = \"-3.8\" width = \"5.8\" height = \"7.8\"/>"
			+ "<rect x = \"-2.9\" y = \"0.4\" width = \"5.8\" height = \"3.6\" fill = \"#8c0e0e\"/>"
			+ "<rect class = \"hm_Mini_Door_Win\" x = \"-2.0\" y = \"-2.8\" width = \"1.6\" height = \"1.7\"/>"
			+ "<rect class = \"hm_Mini_Door_Win\" x = \"0.4\" y = \"-2.8\" width = \"1.6\" height = \"1.7\"/>"
			+ "<circle class = \"hm_Mini_Door_Knob\" cx = \"1.6\" cy = \"0.9\" r = \"0.75\"/>"
			+ "</g>";
	}
	if(quest_Kind === "challenge")
	{
		// Pixel-faithful remaster of 0x41031110 (10x10): exact chunky bright-yellow runner with warm ochre head & trailing back leg
		return "<g transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<path d = \"M -4.6,-2.7 L 0.5,-2.7 L 0.5,-4.6 L 2.9,-4.6 L 2.9,-1.2 L 1.8,-1.2 L 1.8,-0.2 L 4.5,-0.2 L 4.5,1.6 L 1.8,1.6 L 1.8,3.2 L 3.0,3.2 L 3.0,5.0 L 0.2,5.0 L 0.2,1.6 L -1.2,1.6 L -1.2,3.4 L -2.3,3.4 L -2.3,4.2 L -1.2,4.2 L -1.2,5.0 L -3.5,5.0 L -3.5,1.8 L -2.5,1.8 L -2.5,-0.2 L -1.4,-0.2 L -1.4,-1.2 L -3.2,-1.2 L -3.2,0.2 L -4.6,0.2 Z\" fill = \"#fff024\" stroke = \"#050503\" stroke-width = \"1.6\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
			+ "<rect x = \"0.5\" y = \"-4.6\" width = \"2.4\" height = \"2.4\" fill = \"#ca9428\"/>"
			+ "<path d = \"M -2.5,-0.2 L -1.2,-0.2 L -1.2,3.4 L -2.3,3.4 L -2.3,4.2 L -1.2,4.2 L -1.2,5.0 L -3.5,5.0 L -3.5,1.8 L -2.5,1.8 Z\" fill = \"#c88e24\"/>"
			+ "</g>";
	}
	if(quest_Kind === "npc")
	{
		// Pixel-faithful remaster of 0x41003403 (10x10): chunky golden goblet with bold cup, thick stem & wide pedestal
		return "<g transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<path d = \"M -4.4,-5.1 L 4.4,-5.1 L 4.4,-2.0 L 2.5,0.9 L 1.7,0.9 L 1.7,3.1 L 3.7,3.5 L 3.7,5.2 L -3.7,5.2 L -3.7,3.5 L -1.7,3.1 L -1.7,0.9 L -2.5,0.9 L -4.4,-2.0 Z\" fill = \"#ecc818\" stroke = \"#050503\" stroke-width = \"1.5\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
			+ "<path d = \"M -3.5,-4.3 L 0.2,-4.3 L -0.4,0.2 L -2.3,-0.1 Z M -1.0,1.0 L 0.1,1.0 L 0.1,4.3 L -2.7,4.3 L -1.0,3.7 Z\" fill = \"#fff475\"/>"
			+ "<path d = \"M 1.0,-4.3 L 3.5,-4.3 L 2.2,-0.1 L 0.6,0.2 Z M 0.3,1.0 L 1.1,1.0 L 1.1,3.7 L 2.7,4.3 L 0.3,4.3 Z\" fill = \"#9a700a\"/>"
			+ "</g>";
	}
	// Pixel-faithful remaster of 0x41058BEC (11x11): bright neon-yellow door frame, rich golden-brown wood panel, cream pane & dark knob
	return "<g transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
		+ "<rect class = \"hm_Mini_Door_Frame\" x = \"-4.5\" y = \"-5.5\" width = \"9.0\" height = \"11.0\" rx = \"0.3\" paint-order = \"stroke\"/>"
		+ "<rect class = \"hm_Mini_Door_Panel\" x = \"-2.7\" y = \"-3.8\" width = \"5.4\" height = \"7.8\"/>"
		+ "<rect x = \"-2.7\" y = \"0.3\" width = \"5.4\" height = \"3.7\" fill = \"#784f0e\"/>"
		+ "<rect class = \"hm_Mini_Door_Win\" x = \"-1.6\" y = \"-2.8\" width = \"2.5\" height = \"2.0\"/>"
		+ "<circle class = \"hm_Mini_Door_Knob\" cx = \"1.5\" cy = \"0.9\" r = \"0.75\"/>"
		+ "</g>";
}

function render_Hub_POI_Marker_SVG(category, cx, cy)
{
	const hit_Circle = "<circle class = \"hm_POI_Hit\" cx = \"" + cx.toFixed(1) + "\" cy = \"" + cy.toFixed(1) + "\" r = \"9.0\" fill = \"transparent\"/>";
	if(use_Pixel_Hub_Map_Icons())
	{
		const s_Key = get_Hub_POI_Sprite_Key(category);
		const href = DDO_HUB_MAP_ICON_SPRITES[s_Key];
		if(href)
		{
			const sz = 12.0;
			return hit_Circle + "<image class = \"hm_POI_Sprite hm_POI_Glyph\" href = \"" + href + "\" x = \"" + (cx - sz / 2).toFixed(1) + "\" y = \"" + (cy - sz / 2).toFixed(1) + "\" width = \"" + sz.toFixed(1) + "\" height = \"" + sz.toFixed(1) + "\" preserveAspectRatio = \"xMidYMid meet\"/>";
		}
	}
	// Pixel-faithful vector remasters matched 1:1 against DDO's official 10x10 map legend textures
	const cat = String(category || "").toLowerCase();
	const x = cx.toFixed(1);
	const y = cy.toFixed(1);
	if(cat.includes("tavern"))
	{
		// Pixel-faithful remaster of 0x41007D0D (10x10): wide bright neon-green frothy tankard with bold bright-green handle
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<path d = \"M 1.9,-2.8 L 5.4,-2.8 L 5.4,2.6 L 1.9,2.6\" fill = \"none\" stroke = \"#040804\" stroke-width = \"3.3\" stroke-linejoin = \"miter\"/>"
			+ "<path d = \"M 1.9,-2.8 L 5.4,-2.8 L 5.4,2.6 L 1.9,2.6\" fill = \"none\" stroke = \"#34f440\" stroke-width = \"1.7\" stroke-linejoin = \"miter\"/>"
			+ "<rect x = \"-5.2\" y = \"-5.2\" width = \"7.8\" height = \"10.4\" rx = \"0.6\" fill = \"#1ce02a\" stroke = \"#040804\" stroke-width = \"1.5\" paint-order = \"stroke\"/>"
			+ "<rect x = \"-4.2\" y = \"-4.2\" width = \"2.9\" height = \"8.4\" fill = \"#7eff78\"/>"
			+ "<rect x = \"0.5\" y = \"-4.2\" width = \"1.6\" height = \"8.4\" fill = \"#107e18\"/>"
			+ "<line x1 = \"-4.4\" y1 = \"-4.4\" x2 = \"1.9\" y2 = \"-4.4\" stroke = \"#d6ffd2\" stroke-width = \"1.15\"/>"
			+ "</g>";
	}
	if(cat.includes("trainer"))
	{
		// Pixel-faithful remaster of 0x41007A78 (10x10): vibrant cyan-teal-blue serrated diagonal leaf (in-game Class Trainer & Fatespinner icon!)
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<path d = \"M -5.0,-5.0 L -1.2,-4.6 L -0.4,-3.6 L 1.6,-3.2 L 2.2,-1.6 L 4.0,-0.4 L 3.8,1.4 L 4.8,3.2 L 5.5,5.3 L 3.5,4.9 L 1.6,4.2 L -0.4,3.8 L -1.6,2.2 L -3.4,1.4 L -3.8,-0.6 L -4.8,-1.8 Z\" fill = \"#0c84c8\" stroke = \"#040710\" stroke-width = \"1.5\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
			+ "<path d = \"M -4.2,-4.2 L -1.2,-3.9 L 1.2,-2.6 L 3.3,-0.2 L 3.7,2.8 L -0.2,0.0 Z\" fill = \"#28dcf4\"/>"
			+ "<path d = \"M -3.8,-3.8 L 3.8,3.8 M -1.2,-1.2 L 0.8,-2.5 M 0.8,0.8 L 2.5,-0.5 M -1.2,-1.2 L -2.5,0.8 M 0.8,0.8 L -0.5,2.5\" fill = \"none\" stroke = \"#074878\" stroke-width = \"0.85\" stroke-linecap = \"round\"/>"
			+ "</g>";
	}
	if(cat.includes("collector"))
	{
		// Pixel-faithful remaster of 0x41007D0E (10x10): stacked 6-block vivid royal-blue box pyramid (in-game Collector icon!)
		const tiles = [
			[0, -3.7], [-1.85, -0.2], [1.85, -0.2], [-3.7, 3.3], [0, 3.3], [3.7, 3.3]
		];
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ tiles.map(d =>
				"<rect x = \"" + (d[0] - 1.75).toFixed(2) + "\" y = \"" + (d[1] - 1.65).toFixed(2) + "\" width = \"3.5\" height = \"3.3\" fill = \"#5c82ff\" stroke = \"#040610\" stroke-width = \"1.3\" paint-order = \"stroke\"/>"
				+ "<rect x = \"" + (d[0] - 1.25).toFixed(2) + "\" y = \"" + (d[1] - 1.15).toFixed(2) + "\" width = \"2.2\" height = \"1.6\" fill = \"#e4eeff\"/>"
				+ "<rect x = \"" + (d[0] - 0.85).toFixed(2) + "\" y = \"" + (d[1] + 0.45).toFixed(2) + "\" width = \"2.1\" height = \"0.85\" fill = \"#2440b8\"/>"
			).join("")
			+ "</g>";
	}
	if(cat.includes("bank"))
	{
		// Pixel-faithful remaster of 0x4102B18B (10x10): wide ruffled golden-orange cinched money pouch with glowing gold belly
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<path d = \"M -3.7,-5.4 L -1.2,-4.7 L 0,-5.5 L 1.2,-4.7 L 3.7,-5.4 L 2.3,-2.2 C 5.3,-0.9 5.7,3.2 4.2,4.7 C 2.5,5.7 -2.5,5.7 -4.2,4.7 C -5.7,3.2 -5.3,-0.9 -2.3,-2.2 Z\" fill = \"#f2a820\" stroke = \"#060402\" stroke-width = \"1.5\" stroke-linejoin = \"round\" paint-order = \"stroke\"/>"
			+ "<ellipse cx = \"-0.7\" cy = \"1.2\" rx = \"2.9\" ry = \"2.7\" fill = \"#ffe268\"/>"
			+ "<path d = \"M 1.7,-1.5 C 4.0,-0.4 4.4,3.0 2.9,4.2 C 1.4,5.0 -1.3,5.0 -3.0,4.3 C 0.2,4.1 2.0,2.5 1.7,-1.5 Z\" fill = \"#98520e\"/>"
			+ "<line x1 = \"-2.4\" y1 = \"-2.2\" x2 = \"2.4\" y2 = \"-2.2\" stroke = \"#5c2c06\" stroke-width = \"1.35\"/>"
			+ "</g>";
	}
	if(cat.includes("auction"))
	{
		// Pixel-faithful remaster of 0x4100BF60 (10x10): fiery red-orange gavel angled UP-RIGHT over bold crimson sounding bar
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<rect x = \"-5.3\" y = \"2.8\" width = \"10.6\" height = \"2.7\" rx = \"0.3\" fill = \"#ee3e14\" stroke = \"#060302\" stroke-width = \"1.45\" paint-order = \"stroke\"/>"
			+ "<line x1 = \"-4.4\" y1 = \"3.5\" x2 = \"4.4\" y2 = \"3.5\" stroke = \"#ffae68\" stroke-width = \"1.0\"/>"
			+ "<line x1 = \"-1.2\" y1 = \"1.3\" x2 = \"4.3\" y2 = \"-4.6\" stroke = \"#060302\" stroke-width = \"3.1\" stroke-linecap = \"round\"/>"
			+ "<line x1 = \"-1.2\" y1 = \"1.3\" x2 = \"4.3\" y2 = \"-4.6\" stroke = \"#ff9e56\" stroke-width = \"1.55\" stroke-linecap = \"round\"/>"
			+ "<path d = \"M -3.8,-1.8 L -0.7,-4.7 L 2.8,-1.2 L -0.3,1.7 Z\" fill = \"#ec3010\" stroke = \"#060302\" stroke-width = \"1.45\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
			+ "<line x1 = \"-2.5\" y1 = \"-1.9\" x2 = \"-0.4\" y2 = \"-3.8\" stroke = \"#ffb674\" stroke-width = \"1.1\" stroke-linecap = \"round\"/>"
			+ "</g>";
	}
	if(cat.includes("patron") || cat.includes("event") || cat.includes("reward"))
	{
		// Pixel-faithful remaster of 0x41030C99 (10x10): 4-quadrant sky-blue & cobalt heraldic kite shield with bright cross
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<path d = \"M 0,-5.7 L 4.4,-3.8 L 4.2,1.9 L 0,5.7 L -4.2,1.9 L -4.4,-3.8 Z\" fill = \"#3470d6\" stroke = \"#040812\" stroke-width = \"1.5\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
			+ "<path d = \"M 0,-4.9 L -3.6,-3.2 L -3.4,-0.4 L 0,-0.4 Z\" fill = \"#d2ebff\"/>"
			+ "<path d = \"M 0,-0.4 L -3.4,-0.4 L -3.3,1.6 L 0,4.8 Z\" fill = \"#6cb8ff\"/>"
			+ "<path d = \"M 0,-4.9 L 3.6,-3.2 L 3.4,-0.4 L 0,-0.4 Z\" fill = \"#5ca2f8\"/>"
			+ "<line x1 = \"0\" y1 = \"-4.8\" x2 = \"0\" y2 = \"4.8\" stroke = \"#183a7c\" stroke-width = \"0.9\"/>"
			+ "<line x1 = \"-3.5\" y1 = \"-0.4\" x2 = \"3.5\" y2 = \"-0.4\" stroke = \"#183a7c\" stroke-width = \"0.9\"/>"
			+ "</g>";
	}
	if(cat.includes("shop") || cat.includes("vendor") || cat.includes("hireling") || cat.includes("trader"))
	{
		// Pixel-faithful remaster of 0x41007A79 (10x10): gleaming embossed warm copper-gold coin with subtle inner cross & bronze shadow
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<circle cx = \"0\" cy = \"0\" r = \"5.5\" fill = \"#d68238\" stroke = \"#060302\" stroke-width = \"1.5\" paint-order = \"stroke\"/>"
			+ "<path d = \"M -4.2,2.8 A 4.8,4.8 0 0 0 4.2,-2.8 A 4.3,4.3 0 0 1 -4.2,2.8 Z\" fill = \"#783c10\"/>"
			+ "<circle cx = \"-0.7\" cy = \"-0.7\" r = \"3.8\" fill = \"#f0a85c\"/>"
			+ "<circle cx = \"0.8\" cy = \"-1.3\" r = \"2.1\" fill = \"#ffe6aa\"/>"
			+ "<path d = \"M 0.2,-3.0 L 0.2,2.0 M -2.3,-0.5 L 2.7,-0.5\" stroke = \"#fff4d2\" stroke-width = \"1.1\" stroke-linecap = \"round\" opacity = \"0.88\"/>"
			+ "</g>";
	}
	if(cat.includes("craft") || cat.includes("alter") || cat.includes("altar"))
	{
		// Pixel-faithful remaster of 0x41003407 (10x10): large luminous 4-facet amethyst diamond (Crafting Altar / Eldritch Device)
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<polygon points = \"0,-5.9 5.8,0 0,5.9 -5.8,0\" fill = \"#a434ec\" stroke = \"#06030a\" stroke-width = \"1.5\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
			+ "<polygon points = \"0,-5.2 5.1,0 0,0\" fill = \"#ffffff\"/>"
			+ "<polygon points = \"0,-5.2 0,0 -5.1,0\" fill = \"#e070ff\"/>"
			+ "<polygon points = \"0,0 5.1,0 0,5.2\" fill = \"#5c1298\"/>"
			+ "<polygon points = \"0,0 -5.1,0 0,5.2\" fill = \"#9828e0\"/>"
			+ "</g>";
	}
	if(cat.includes("mail"))
	{
		// Pixel-faithful remaster of 0x41031111 (10x10): full-size bold warm tan-wood slatted crate/mailbox
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<rect x = \"-5.4\" y = \"-5.2\" width = \"10.8\" height = \"10.4\" rx = \"0.3\" fill = \"#c8ae80\" stroke = \"#060402\" stroke-width = \"1.5\" paint-order = \"stroke\"/>"
			+ "<rect x = \"-4.5\" y = \"-4.4\" width = \"9.0\" height = \"1.8\" fill = \"#f2e4c0\"/>"
			+ "<rect x = \"-4.5\" y = \"-1.9\" width = \"9.0\" height = \"1.8\" fill = \"#dfc798\"/>"
			+ "<rect x = \"-4.5\" y = \"0.6\" width = \"9.0\" height = \"1.8\" fill = \"#c8ae80\"/>"
			+ "<rect x = \"-4.5\" y = \"3.0\" width = \"9.0\" height = \"1.6\" fill = \"#a28658\"/>"
			+ "<line x1 = \"-4.5\" y1 = \"-2.2\" x2 = \"4.5\" y2 = \"-2.2\" stroke = \"#4a351c\" stroke-width = \"0.95\"/>"
			+ "<line x1 = \"-4.5\" y1 = \"0.3\" x2 = \"4.5\" y2 = \"0.3\" stroke = \"#4a351c\" stroke-width = \"0.95\"/>"
			+ "<line x1 = \"-4.5\" y1 = \"2.7\" x2 = \"4.5\" y2 = \"2.7\" stroke = \"#4a351c\" stroke-width = \"0.95\"/>"
			+ "<line x1 = \"-4.3\" y1 = \"-4.6\" x2 = \"-4.3\" y2 = \"4.6\" stroke = \"#6e5432\" stroke-width = \"1.0\"/>"
			+ "<line x1 = \"4.3\" y1 = \"-4.6\" x2 = \"4.3\" y2 = \"4.6\" stroke = \"#6e5432\" stroke-width = \"1.0\"/>"
			+ "</g>";
	}
	if(cat.includes("shrine"))
	{
		// Pixel-faithful remaster of 0x4102AF14 (10x10): tall stepped tiered glowing cyan Rest Shrine monolith
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<path d = \"M -4.7,5.6 L -4.7,3.2 L -3.7,2.7 L -3.7,-1.8 L -2.4,-2.6 L -1.9,-5.6 L 1.9,-5.6 L 2.4,-2.6 L 3.7,-1.8 L 3.7,2.7 L 4.7,3.2 L 4.7,5.6 Z\" fill = \"#1ce2f0\" stroke = \"#04080e\" stroke-width = \"1.5\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
			+ "<path d = \"M -2.4,2.6 L -2.4,-1.6 L -1.2,-4.7 L 1.2,-4.7 L 2.4,-1.6 L 2.4,2.6 Z\" fill = \"#98fcff\"/>"
			+ "<rect x = \"-3.7\" y = \"3.0\" width = \"7.4\" height = \"1.8\" fill = \"#1274b4\"/>"
			+ "<line x1 = \"-2.9\" y1 = \"0.2\" x2 = \"2.9\" y2 = \"0.2\" stroke = \"#1488b4\" stroke-width = \"0.85\"/>"
			+ "</g>";
	}
	// Default Landmark / POI indicator target
	if(cat.includes("saga"))
	{
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<rect x = \"-5.0\" y = \"-5.0\" width = \"10.0\" height = \"10.0\" rx = \"1.2\" fill = \"#a855f7\" stroke = \"#facc15\" stroke-width = \"1.6\" paint-order = \"stroke\"/>"
			+ "<rect x = \"-2.4\" y = \"-2.4\" width = \"4.8\" height = \"4.8\" fill = \"#e9d5ff\"/>"
			+ "</g>";
	}
	if(cat.includes("hireling"))
	{
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<rect x = \"-4.5\" y = \"-5.2\" width = \"9.0\" height = \"10.4\" rx = \"1.0\" fill = \"#3b82f6\" stroke = \"#92400e\" stroke-width = \"1.6\" paint-order = \"stroke\"/>"
			+ "<line x1 = \"-2.4\" y1 = \"-1.8\" x2 = \"2.4\" y2 = \"-1.8\" stroke = \"#dbeafe\" stroke-width = \"1.2\"/>"
			+ "<line x1 = \"-2.4\" y1 = \"1.4\" x2 = \"2.4\" y2 = \"1.4\" stroke = \"#dbeafe\" stroke-width = \"1.2\"/>"
			+ "</g>";
	}
	if(cat.includes("pawn"))
	{
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<rect x = \"-4.6\" y = \"-5.0\" width = \"9.2\" height = \"10.0\" rx = \"1.4\" fill = \"#dc2626\" stroke = \"#450a0a\" stroke-width = \"1.5\" paint-order = \"stroke\"/>"
			+ "<circle cx = \"0\" cy = \"-1.8\" r = \"1.6\" fill = \"#fde68a\"/>"
			+ "</g>";
	}
	return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
		+ "<circle cx = \"0\" cy = \"0\" r = \"5.0\" fill = \"#06b6d4\" stroke = \"#083344\" stroke-width = \"1.5\" paint-order = \"stroke\"/>"
		+ "<circle cx = \"0\" cy = \"0\" r = \"2.2\" fill = \"#cffafe\"/>"
		+ "</g>";
}

function render_Hub_Quest_Giver_Marker_SVG(cx, cy, role_Kind = "idle")
{
	const x = Number(cx || 0).toFixed(1);
	const y = Number(cy || 0).toFixed(1);
	const hit = "<circle class = \"hm_QG_Hit\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"9.5\" fill = \"transparent\"/>";
	const is_Pickup = role_Kind === "pickup" || role_Kind === "turn_in_pickup" || role_Kind === "npc_warp";
	const is_TurnIn = role_Kind === "turn_in" || role_Kind === "turn_in_pickup";
	const is_Active = is_Pickup || is_TurnIn;

	let ring = "";
	if(is_Active)
	{
		const ring_Col = is_TurnIn ? "#f59e0b" : (role_Kind === "npc_warp" ? "#c084fc" : "#38bdf8");
		const fill_Col = is_TurnIn ? "rgba(245, 158, 11, 0.28)" : (role_Kind === "npc_warp" ? "rgba(192, 132, 252, 0.28)" : "rgba(56, 189, 248, 0.28)");
		ring = "<circle class = \"hm_QG_Active_Ring\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"10.2\" fill = \"" + fill_Col + "\" stroke = \"" + ring_Col + "\" stroke-width = \"1.9\"/>";
	}
	else
	{
		ring = "<circle class = \"hm_QG_Base_Ring\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"7.6\"/>";
	}

	// Crisp DDO-style golden Quest Giver Chalice silhouette (gold cup, glowing rim, stem & foot)
	const chalice = "<g class = \"hm_QG_Chalice\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
		+ "<path d = \"M -4.2,-4.7 L 4.2,-4.7 L 3.4,-0.6 C 2.9,1.2 1.5,2.0 0.8,2.2 L 0.8,3.8 L 3.0,4.7 L -3.0,4.7 L -0.8,3.8 L -0.8,2.2 C -1.5,2.0 -2.9,1.2 -3.4,-0.6 Z\" fill = \"#fbbf24\" stroke = \"#090602\" stroke-width = \"1.35\" stroke-linejoin = \"round\" paint-order = \"stroke\"/>"
		+ "<path d = \"M -3.1,-3.8 L 2.8,-3.8 L 2.2,-0.8 C 1.8,0.5 0.7,1.2 -0.2,1.2 C -1.3,1.2 -2.4,0.3 -2.7,-1.0 Z\" fill = \"#fef08a\"/>"
		+ "<ellipse cx = \"0\" cy = \"-4.5\" rx = \"3.8\" ry = \"1.0\" fill = \"#fffbeb\" stroke = \"#92400e\" stroke-width = \"0.65\"/>"
		+ "</g>";

	let badge = "";
	if(is_Active)
	{
		const bx = (Number(cx || 0) + 7.2).toFixed(1);
		const by = (Number(cy || 0) - 7.2).toFixed(1);
		const bg_Col = is_TurnIn ? "#d97706" : (role_Kind === "npc_warp" ? "#9333ea" : "#0284c7");
		const sym = is_TurnIn ? "↩" : (role_Kind === "npc_warp" ? "⚡" : "!");
		badge = "<circle cx = \"" + bx + "\" cy = \"" + by + "\" r = \"5.2\" fill = \"" + bg_Col + "\" stroke = \"#020617\" stroke-width = \"1.1\" pointer-events = \"none\"/>"
			+ "<text x = \"" + bx + "\" y = \"" + (Number(cy || 0) - 4.4).toFixed(1) + "\" text-anchor = \"middle\" font-size = \"7.6\" font-weight = \"900\" fill = \"#ffffff\" pointer-events = \"none\">" + sym + "</text>";
	}
	return hit + ring + chalice + badge;
}

function render_Map_Outer_Shadow_Border_SVG(w, h, id_Pfx = "hm_void", is_Light_Atlas = false)
{
	const W = Math.max(100, Number(w || 810));
	const H = Math.max(100, Number(h || 695));
	const void_Col = is_Light_Atlas ? "#1c1610" : "#03050a";
	const edge_Op = is_Light_Atlas ? "0.62" : "0.96";
	const mid_Op = is_Light_Atlas ? "0.24" : "0.48";
	const pad = Math.max(W, H) * 1.65;
	const feath = is_Light_Atlas ? Math.min(24, Math.round(Math.min(W, H) * 0.032)) : Math.min(42, Math.max(20, Math.round(Math.min(W, H) * 0.052)));

	const defs = "<linearGradient id = \"" + id_Pfx + "_T\" x1 = \"0\" y1 = \"0\" x2 = \"0\" y2 = \"1\">"
		+ "<stop offset = \"0%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + edge_Op + "\"/>"
		+ "<stop offset = \"42%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + mid_Op + "\"/>"
		+ "<stop offset = \"100%\" stop-color = \"" + void_Col + "\" stop-opacity = \"0\"/>"
		+ "</linearGradient>"
		+ "<linearGradient id = \"" + id_Pfx + "_B\" x1 = \"0\" y1 = \"1\" x2 = \"0\" y2 = \"0\">"
		+ "<stop offset = \"0%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + edge_Op + "\"/>"
		+ "<stop offset = \"42%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + mid_Op + "\"/>"
		+ "<stop offset = \"100%\" stop-color = \"" + void_Col + "\" stop-opacity = \"0\"/>"
		+ "</linearGradient>"
		+ "<linearGradient id = \"" + id_Pfx + "_L\" x1 = \"0\" y1 = \"0\" x2 = \"1\" y2 = \"0\">"
		+ "<stop offset = \"0%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + edge_Op + "\"/>"
		+ "<stop offset = \"42%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + mid_Op + "\"/>"
		+ "<stop offset = \"100%\" stop-color = \"" + void_Col + "\" stop-opacity = \"0\"/>"
		+ "</linearGradient>"
		+ "<linearGradient id = \"" + id_Pfx + "_R\" x1 = \"1\" y1 = \"0\" x2 = \"0\" y2 = \"0\">"
		+ "<stop offset = \"0%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + edge_Op + "\"/>"
		+ "<stop offset = \"42%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + mid_Op + "\"/>"
		+ "<stop offset = \"100%\" stop-color = \"" + void_Col + "\" stop-opacity = \"0\"/>"
		+ "</linearGradient>";

	const under = "<g class = \"hm_Outer_Void_Backdrop\" pointer-events = \"none\">"
		+ "<rect x = \"" + (-pad).toFixed(0) + "\" y = \"" + (-pad).toFixed(0) + "\" width = \"" + (W + pad * 2).toFixed(0) + "\" height = \"" + (H + pad * 2).toFixed(0) + "\" fill = \"" + void_Col + "\"/>"
		+ "</g>";

	// 4 outer solid void slabs + 4 feathered inner shadow vignettes matching DDO's dark map-edge shroud
	const over = "<g class = \"hm_Outer_Void_Shadow\" pointer-events = \"none\">"
		+ "<rect x = \"" + (-pad).toFixed(0) + "\" y = \"" + (-pad).toFixed(0) + "\" width = \"" + (W + pad * 2).toFixed(0) + "\" height = \"" + (pad + 1).toFixed(0) + "\" fill = \"" + void_Col + "\"/>"
		+ "<rect x = \"" + (-pad).toFixed(0) + "\" y = \"" + (H - 1).toFixed(0) + "\" width = \"" + (W + pad * 2).toFixed(0) + "\" height = \"" + (pad + 1).toFixed(0) + "\" fill = \"" + void_Col + "\"/>"
		+ "<rect x = \"" + (-pad).toFixed(0) + "\" y = \"-1\" width = \"" + (pad + 1).toFixed(0) + "\" height = \"" + (H + 2).toFixed(0) + "\" fill = \"" + void_Col + "\"/>"
		+ "<rect x = \"" + (W - 1).toFixed(0) + "\" y = \"-1\" width = \"" + (pad + 1).toFixed(0) + "\" height = \"" + (H + 2).toFixed(0) + "\" fill = \"" + void_Col + "\"/>"
		+ "<rect x = \"0\" y = \"0\" width = \"" + W + "\" height = \"" + feath + "\" fill = \"url(#" + id_Pfx + "_T)\"/>"
		+ "<rect x = \"0\" y = \"" + (H - feath) + "\" width = \"" + W + "\" height = \"" + feath + "\" fill = \"url(#" + id_Pfx + "_B)\"/>"
		+ "<rect x = \"0\" y = \"0\" width = \"" + feath + "\" height = \"" + H + "\" fill = \"url(#" + id_Pfx + "_L)\"/>"
		+ "<rect x = \"" + (W - feath) + "\" y = \"0\" width = \"" + feath + "\" height = \"" + H + "\" fill = \"url(#" + id_Pfx + "_R)\"/>"
		+ "<rect x = \"0.5\" y = \"0.5\" width = \"" + (W - 1) + "\" height = \"" + (H - 1) + "\" fill = \"none\" stroke = \"" + (is_Light_Atlas ? "rgba(180,145,90,0.45)" : "rgba(15,23,42,0.75)") + "\" stroke-width = \"1.5\"/>"
		+ "</g>";

	return { defs: defs, under: under, over: over };
}

/* ---------- Gianthold Farshifter (Narkonk) Unlockable Wilderness Encampments ---------- */
// Each Gianthold giant territory has a single life-long Farshift unlock shared across Heroic & Epic Ruins of Gianthold:
// visiting/running a quest in a territory during Heroic automatically unlocks that encampment on Epic!
const DDO_GIANTHOLD_FARSHIFT_POINTS = [
	{
		id: "stormeye",
		portal_Key: "__Farshift_Stormeye__",
		label: "Storm's Eye Encampment",
		short: "Storm's Eye",
		u: 338.1, v: 371.2, oz: 229.7,
		gate_Dist_M: 430,
		unlock_Quests: ["Foundation of Discord", "The Prison of the Planes", "A Cry for Help"],
		quest_Dist_From_Pad_M: {
			"foundation of discord": 395,
			"the prison of the planes": 165,
			"a cry for help": 310
		},
		quest_Dist_From_Gate_M: {
			"foundation of discord": 725,
			"the prison of the planes": 480,
			"a cry for help": 390
		},
		note: "NW Gianthold — The Prison of the Planes, Foundation of Discord & A Cry for Help"
	},
	{
		id: "stormfist",
		portal_Key: "__Farshift_Stormfist__",
		label: "Storm's Fist Encampment",
		short: "Storm's Fist",
		u: 757.0, v: 243.9, oz: 223.5,
		gate_Dist_M: 365,
		unlock_Quests: ["A Cabal for One", "Feast or Famine", "The Crucible"],
		quest_Dist_From_Pad_M: {
			"a cabal for one": 185,
			"feast or famine": 175,
			"the crucible": 190
		},
		quest_Dist_From_Gate_M: {
			"a cabal for one": 545,
			"feast or famine": 430,
			"the crucible": 490
		},
		note: "NE Gianthold — A Cabal for One, Feast or Famine & The Crucible"
	},
	{
		id: "stormheart",
		portal_Key: "__Farshift_Stormheart__",
		label: "Storm's Heart Encampment",
		short: "Storm's Heart",
		u: 530.4, v: 711.9, oz: 166.8,
		gate_Dist_M: 510,
		unlock_Quests: ["Madstone Crater", "Trial by Fire", "The Maze of Madness"],
		quest_Dist_From_Pad_M: {
			"madstone crater": 265,
			"trial by Fire": 160,
			"trial by fire": 160,
			"the maze of madness": 215
		},
		quest_Dist_From_Gate_M: {
			"madstone crater": 675,
			"trial by fire": 640,
			"the maze of madness": 665
		},
		note: "South Gianthold — Madstone Crater, Trial by Fire & The Maze of Madness"
	}
];

function get_Gianthold_Farshift_Point_By_Id(fid)
{
	const k = String(fid || "").toLowerCase();
	for(let i = 0; i < DDO_GIANTHOLD_FARSHIFT_POINTS.length; i++)
	{
		if(DDO_GIANTHOLD_FARSHIFT_POINTS[i].id === k) { return DDO_GIANTHOLD_FARSHIFT_POINTS[i]; }
	}
	return null;
}

function get_Gianthold_Farshift_Point_By_Portal_Key(portal_Key)
{
	const k = String(portal_Key || "");
	for(let i = 0; i < DDO_GIANTHOLD_FARSHIFT_POINTS.length; i++)
	{
		if(DDO_GIANTHOLD_FARSHIFT_POINTS[i].portal_Key === k) { return DDO_GIANTHOLD_FARSHIFT_POINTS[i]; }
	}
	return null;
}

function get_Gianthold_Quest_Territory_Id(quest_Name)
{
	const q = String(quest_Name || "").trim().toLowerCase();
	if(!q) { return ""; }
	for(let i = 0; i < DDO_GIANTHOLD_FARSHIFT_POINTS.length; i++)
	{
		const fp = DDO_GIANTHOLD_FARSHIFT_POINTS[i];
		for(let j = 0; j < fp.unlock_Quests.length; j++)
		{
			if(fp.unlock_Quests[j].toLowerCase() === q) { return fp.id; }
		}
	}
	return "";
}

function get_Gianthold_Farshift_Unlock_States(override_Done_Set = null)
{
	const saved = (typeof travel_Map_State !== "undefined" && travel_Map_State && travel_Map_State.gianthold_Farshifts)
		? travel_Map_State.gianthold_Farshifts
		: {};
	const res = {};
	for(let i = 0; i < DDO_GIANTHOLD_FARSHIFT_POINTS.length; i++)
	{
		const fp = DDO_GIANTHOLD_FARSHIFT_POINTS[i];
		const mode = (saved[fp.id] === "unlocked" || saved[fp.id] === "locked") ? saved[fp.id] : "auto";
		if(mode === "unlocked")
		{
			res[fp.id] = { unlocked: true, mode: "unlocked", unlocked_By: "Manual", source: "Unlocked (manual override)" };
			continue;
		}
		if(mode === "locked")
		{
			res[fp.id] = { unlocked: false, mode: "locked", unlocked_By: "", source: "Unavailable (manual override)" };
			continue;
		}
		let matched_Q = "";
		for(let j = 0; j < fp.unlock_Quests.length; j++)
		{
			const qn = fp.unlock_Quests[j];
			const done_Override = Boolean(override_Done_Set && override_Done_Set.has(qn));
			const done_Live = (!override_Done_Set && typeof is_Quest_Name_Completed_Any_Tier === "function")
				? is_Quest_Name_Completed_Any_Tier(qn)
				: false;
			if(done_Override || done_Live) { matched_Q = qn; break; }
		}
		res[fp.id] = {
			unlocked: Boolean(matched_Q),
			mode: "auto",
			unlocked_By: matched_Q,
			source: matched_Q
				? ("Unlocked via " + matched_Q + " (shared across Heroic & Epic)")
				: ("Unavailable — visit " + fp.short + " territory on Heroic or Epic to unlock")
		};
	}
	return res;
}

function estimate_Gianthold_Quest_Door_Minutes(quest_Name, unlock_States = null, mob_Cfg = null, time_Rules = null)
{
	const terr_Id = get_Gianthold_Quest_Territory_Id(quest_Name);
	if(!terr_Id) { return null; }
	const fp = get_Gianthold_Farshift_Point_By_Id(terr_Id);
	if(!fp) { return null; }
	const states = unlock_States || get_Gianthold_Farshift_Unlock_States();
	const rules = Object.assign({}, typeof DDO_PROXIMITY_TIME_DEFAULTS !== "undefined" ? DDO_PROXIMITY_TIME_DEFAULTS : { min_Per_Load: 0.15 }, time_Rules || {});
	const mob = mob_Cfg || ((typeof travel_Map_State !== "undefined" && travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : (typeof DDO_MOBILITY_DEFAULTS !== "undefined" ? DDO_MOBILITY_DEFAULTS : {}));
	const load_Sec = Math.max(2, Number(rules.min_Per_Load !== undefined ? rules.min_Per_Load : 0.15) * 60);
	const camp_To_Narkonk_Sec = 7.5; // Short run from Gianthold Camp arrival to Gianthold Farshifter (Narkonk)
	const camp_To_Gate_Sec = 11.0;   // Short run from Gianthold Camp arrival to South Wilderness Gate

	const q_LC = String(quest_Name || "").trim().toLowerCase();
	const hub = DDO_HUB_MAP_DATA["Gianthold"];
	const q_Node = (hub && Array.isArray(hub.quests)) ? hub.quests.find(q => String(q.name || "").toLowerCase() === q_LC) : null;
	const gate_P = (hub && Array.isArray(hub.portals)) ? hub.portals.find(p => p.key === "Gianthold Camp") : null;

	const sim_Dist_Sec = (meters) => (typeof simulate_Distance_Transit_Seconds === "function")
		? Number(simulate_Distance_Transit_Seconds(meters, "Gianthold", mob).seconds || (meters / 11.5))
		: (meters / 11.5);

	// 1. Normal Gate path (Camp -> South Gate -> load into Wilderness -> run/mount to quest door)
	let gate_Run_Sec = sim_Dist_Sec(Number((fp.quest_Dist_From_Gate_M && fp.quest_Dist_From_Gate_M[q_LC]) || 520));
	if(hub && q_Node && gate_P && typeof compute_Hub_Best_Ground_Leg === "function")
	{
		const g = compute_Hub_Best_Ground_Leg("Gianthold", gate_P, q_Node, mob);
		if(g && g.sim && Number.isFinite(g.sim.seconds) && g.sim.seconds > 1) { gate_Run_Sec = g.sim.seconds; }
	}
	const gate_Total_Sec = camp_To_Gate_Sec + load_Sec + gate_Run_Sec;

	// 2. Check all currently UNLOCKED Farshifter jump points (Camp -> Narkonk -> load into encampment -> run/mount to quest door)
	let best_Sec = gate_Total_Sec;
	let used_FP = null;
	for(let i = 0; i < DDO_GIANTHOLD_FARSHIFT_POINTS.length; i++)
	{
		const cand = DDO_GIANTHOLD_FARSHIFT_POINTS[i];
		const st = states[cand.id];
		if(!st || !st.unlocked) { continue; }
		let pad_Run_Sec = 0;
		if(hub && q_Node && typeof compute_Hub_Best_Ground_Leg === "function")
		{
			const pad_P = (Array.isArray(hub.portals) && hub.portals.find(p => p.key === cand.portal_Key)) || { u: cand.u, v: cand.v, oz: cand.oz };
			const g_Pad = compute_Hub_Best_Ground_Leg("Gianthold", pad_P, q_Node, mob);
			pad_Run_Sec = (g_Pad && g_Pad.sim && Number.isFinite(g_Pad.sim.seconds)) ? g_Pad.sim.seconds : 9999;
		}
		else if(cand.id === terr_Id)
		{
			pad_Run_Sec = sim_Dist_Sec(Number((cand.quest_Dist_From_Pad_M && cand.quest_Dist_From_Pad_M[q_LC]) || 240));
		}
		else
		{
			continue;
		}
		const fs_Total_Sec = camp_To_Narkonk_Sec + load_Sec + pad_Run_Sec;
		if(fs_Total_Sec + 1.5 < best_Sec)
		{
			best_Sec = fs_Total_Sec;
			used_FP = cand;
		}
	}
	const gate_Min = Number((gate_Total_Sec / 60.0).toFixed(2));
	const best_Min = Number((best_Sec / 60.0).toFixed(2));
	return {
		minutes: best_Min,
		gate_Min: gate_Min,
		saved_Min: Number(Math.max(0, gate_Min - best_Min).toFixed(2)),
		used_Farshifter: Boolean(used_FP),
		farshift_Id: used_FP ? used_FP.id : "",
		farshift_Label: used_FP ? used_FP.short : "",
		territory_Id: terr_Id,
		unlocked_By: (used_FP && states[used_FP.id] && states[used_FP.id].unlocked_By) ? states[used_FP.id].unlocked_By : ""
	};
}

function get_Available_Mid_Hub_Teleport_Options(hub_Name, access_Cfg, time_Rules, travel_Map, extra_Opts = null)
{
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	const stub = (!hub && typeof DDO_HUB_MAP_MANIFEST !== "undefined" && DDO_HUB_MAP_MANIFEST && DDO_HUB_MAP_MANIFEST.uv_Stubs)
		? DDO_HUB_MAP_MANIFEST.uv_Stubs[hub_Name]
		: null;
	if((!hub || !Array.isArray(hub.portals)) && (!stub || !stub.portals)) { return []; }
	const cfg = Object.assign({}, typeof DDO_TRAVEL_ACCESS_DEFAULTS !== "undefined" ? DDO_TRAVEL_ACCESS_DEFAULTS : {}, access_Cfg || {});
	const rules = Object.assign({}, typeof DDO_PROXIMITY_TIME_DEFAULTS !== "undefined" ? DDO_PROXIMITY_TIME_DEFAULTS : { min_Per_Load: 0.15, teleport_Overhead_Sec: 6, hall_Of_Heroes_Overhead_Sec: 25 }, time_Rules || {});
	const min_Load = Math.max(0.01, Number(rules.min_Per_Load !== undefined ? rules.min_Per_Load : 0.15));
	const recall_Sec_GH = Math.max(0, Number(rules.recall_Overhead_Sec !== undefined ? rules.recall_Overhead_Sec : 6));
	const load_Sec_GH = Number((min_Load * 60).toFixed(1));

	// Ruins of Gianthold Wilderness: include all currently UNLOCKED Gianthold Farshifter jump points (Narkonk in Gianthold Camp)!
	if(hub_Name === "Gianthold")
	{
		const gh_States = (extra_Opts && extra_Opts.gh_Unlock_States) ? extra_Opts.gh_Unlock_States : get_Gianthold_Farshift_Unlock_States();
		const gh_Out = [];
		for(let i = 0; i < DDO_GIANTHOLD_FARSHIFT_POINTS.length; i++)
		{
			const fp = DDO_GIANTHOLD_FARSHIFT_POINTS[i];
			const st = gh_States[fp.id];
			if(!st || !st.unlocked) { continue; }
			const p_Real = (hub && Array.isArray(hub.portals)) ? hub.portals.find(p => p.key === fp.portal_Key) : null;
			const pu = p_Real ? p_Real.u : fp.u;
			const pv = p_Real ? p_Real.v : fp.v;
			const pz = p_Real ? p_Real.oz : fp.oz;
			const dp = p_Real ? get_Hub_Display_UV(p_Real) : { u: pu, v: pv };
			// From wilderness / inside quest: Recall to Gianthold Camp (recall + 1 load) + ~7.5s to Narkonk + 1 load into encampment
			// Compared to walking out of a quest door (1 load into wilderness), net delta is recall_Sec + 7.5s + 1 extra load!
			const full_Sec = Number((recall_Sec_GH + load_Sec_GH + 7.5 + load_Sec_GH).toFixed(1));
			const in_Q_Delta = Number((recall_Sec_GH + 7.5 + load_Sec_GH).toFixed(1));
			gh_Out.push({
				portal_Key: fp.portal_Key,
				label: fp.label,
				method_Label: "Gianthold Farshifter (" + fp.short + ")",
				farshift_Id: fp.id,
				u: pu, v: pv, oz: pz,
				disp_U: dp.u, disp_V: dp.v,
				cost_Sec: full_Sec,
				load_Sec: load_Sec_GH,
				recall_Sec: recall_Sec_GH,
				recall_Exit_Sec: Number((recall_Sec_GH + load_Sec_GH).toFixed(1)),
				in_Quest_Delta_Sec: in_Q_Delta
			});
		}
		return gh_Out;
	}
	const tp_Over_Min = Math.max(0, Number(rules.teleport_Overhead_Sec !== undefined ? rules.teleport_Overhead_Sec : 6)) / 60.0;
	const hoh_Over_Min = Math.max(0, Number(rules.hall_Of_Heroes_Overhead_Sec !== undefined ? rules.hall_Of_Heroes_Overhead_Sec : 25)) / 60.0;
	const std_TP_Def = min_Load + tp_Over_Min;
	// Standard Teleport spell / D12 / Mask / Belt / Dragonmark share DDO's fixed 3% sky-mishap probability (client_gamelogic.dat)
	// Exact geometric expected-value multiplier: 1 + p/(1-p) (Greater Teleport & Expansion teleports = 0%)
	const tp_Mishap_Mult = (typeof get_Teleport_Mishap_Multiplier === "function") ? get_Teleport_Mishap_Multiplier() : (1.0 + (0.03 / 0.97));
	const std_TP_Mishap_Def = Number((std_TP_Def * tp_Mishap_Mult).toFixed(4));
	const hoh_TP_Def = min_Load + hoh_Over_Min;
	const get_Cost = (m_Key, def_Min) => (typeof get_Effective_Method_Cost === "function" ? get_Effective_Method_Cost(m_Key, def_Min, travel_Map) : def_Min);

	// Determine cheapest enabled & unlocked teleport method into this specific hub
	let best_Method = null;
	const consider = (lbl, mins) =>
	{
		if(!best_Method || mins < best_Method.minutes) { best_Method = { label: lbl, minutes: Math.max(0.02, Number(mins)) }; }
	};
	if(hub_Name === "Marketplace" && cfg.marketplace_D12) { consider("Marketplace D12", get_Cost("marketplace_D12", std_TP_Mishap_Def)); }
	if(hub_Name === "House Deneith" && cfg.word_Of_Recall) { consider("Word of Recall", get_Cost("word_Of_Recall", std_TP_Def)); }
	if(hub_Name === "House Jorasco")
	{
		const is_Done_Q = (q) => (typeof is_Quest_Completed_This_Life_By_Name === "function" ? is_Quest_Completed_This_Life_By_Name(q) : false);
		if(cfg.bottle_Of_Mist && !is_Done_Q("Into the Mists")) { consider("Bottle of Mist (Unflagged → Jorasco)", get_Cost("expansion_Teleport", std_TP_Def)); }
		if(cfg.lamordia_Teleport && !is_Done_Q("The Body Snatchers")) { consider("Frozen Bottle of Mist (Unflagged → Jorasco)", get_Cost("expansion_Teleport", std_TP_Def)); }
	}
	if(hub_Name === "Eveningstar" && cfg.key_Eveningstar) { consider("Key to Eveningstar", get_Cost("key_Eveningstar", std_TP_Def)); }
	if(hub_Name === "Hall of Heroes" && cfg.hall_Of_Heroes_Passport) { consider("Hall of Heroes Passport", get_Cost("hall_Of_Heroes_Passport", hoh_TP_Def)); }
	if((hub_Name === "Sharn" || hub_Name === "The Cogs" || hub_Name === "Sharn Cliffside Docks") && cfg.sharn_Boarding_Pass) { consider("Sharn Boarding Pass", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "Barovia" && cfg.bottle_Of_Mist) { consider("Bottle of Mist", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "The Feywild" && cfg.feywild_Tuning_Fork) { consider("Feywild Tuning Fork", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "Saltmarsh" && cfg.saltmarsh_Teleport) { consider("Saltmarsh Teleport", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "Isle of Dread" && cfg.isle_Of_Dread_Teleport) { consider("Isle of Dread Teleport", get_Cost("expansion_Teleport", std_TP_Def)); }
	if((hub_Name === "Morgrave University" || hub_Name === "Morgrave Lower Quad") && cfg.morgrave_Teleport) { consider("Morgrave Teleport", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "Myth Drannor" && cfg.myth_Drannor_Teleport) { consider("Myth Drannor Teleport", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "Lamordia" && cfg.lamordia_Teleport) { consider("Lamordia Teleport", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "The Darklake" && cfg.darklake_Teleport) { consider("Darklake Teleport", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(typeof DDO_TELEPORT_SPELL_DESTINATIONS !== "undefined" && DDO_TELEPORT_SPELL_DESTINATIONS.includes(hub_Name))
	{
		if(cfg.teleport_Spell) { consider("Teleport", get_Cost("teleport_Spell", std_TP_Mishap_Def)); }
		if(cfg.belt_Braided_Beards) { consider("Belt of Braided Beards", get_Cost("belt_Braided_Beards", std_TP_Mishap_Def)); }
		if(cfg.royal_Guard_Mask) { consider("Royal Guard Mask", get_Cost("royal_Guard_Mask", std_TP_Mishap_Def)); }
		if(cfg.dragonmark_Passage) { consider("Dragonmark Teleport", get_Cost("dragonmark_Passage", std_TP_Mishap_Def)); }
	}
	if(typeof DDO_GREATER_TELEPORT_DESTINATIONS !== "undefined" && DDO_GREATER_TELEPORT_DESTINATIONS.includes(hub_Name) && cfg.greater_Teleport)
	{
		consider("Greater Teleport", get_Cost("greater_Teleport", std_TP_Def));
	}
	if(!best_Method) { return []; }

	// Collect all Teleport landing portals in this hub (__Teleport__ and optional __Teleport_Alt__)
	// Also store recall_Exit_Sec (Recall cast + 1 load screen) so Quest A -> Quest B properly cancels the shared dungeon-exit loading screen!
	const recall_Sec = Math.max(0, Number(rules.recall_Overhead_Sec !== undefined ? rules.recall_Overhead_Sec : 6));
	const load_Sec = Number((min_Load * 60).toFixed(1));
	const recall_Exit_Sec = Number((recall_Sec + load_Sec).toFixed(1));
	let tp_Portals = [];
	if(hub && Array.isArray(hub.portals))
	{
		tp_Portals = hub.portals.filter(p => p.key === "__Teleport__" || p.key === "__Teleport_Alt__" || p.kind === "teleport");
	}
	else if(stub && stub.portals)
	{
		const sp_Keys = ["__Teleport__", "__Teleport_Alt__"];
		for(let s = 0; s < sp_Keys.length; s++)
		{
			const pk = sp_Keys[s];
			const uv = stub.portals[pk];
			if(Array.isArray(uv) && uv.length >= 2)
			{
				tp_Portals.push({ key: pk, label: pk === "__Teleport_Alt__" ? "Alternate Teleport Spawn" : "Teleport Spawn", u: uv[0], v: uv[1] });
			}
		}
	}
	const out = [];
	for(let i = 0; i < tp_Portals.length; i++)
	{
		const p = tp_Portals[i];
		const dp = get_Hub_Display_UV(p);
		const full_TP_Sec = Number((best_Method.minutes * 60).toFixed(1));
		out.push({
			portal_Key: p.key,
			label: p.label,
			method_Label: best_Method.label,
			u: p.u,
			v: p.v,
			z: p.z,
			disp_U: dp.u,
			disp_V: dp.v,
			cost_Sec: full_TP_Sec,
			load_Sec: load_Sec,
			recall_Sec: recall_Sec,
			recall_Exit_Sec: recall_Exit_Sec,
			in_Quest_Delta_Sec: Number((full_TP_Sec - recall_Exit_Sec).toFixed(1)) // TP vs Recall cast difference (shared loading screen cancels!)
		});
	}
	return out;
}

function get_Hub_Tavern_Mount_Suppression_Meters(hub_Name, pt_A)
{
	// Areas around indoor and outdoor taverns suppress mounting until you clear the ~16m tavern aura
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub || !pt_A || !Array.isArray(hub.pois) || hub.pois.length === 0) { return 0; }
	const TAVERN_AURA_M = 16.0;
	const mA = convert_Hub_UV_To_Meters(hub, pt_A.u, pt_A.v);
	let max_Exit_M = 0;
	for(let i = 0; i < hub.pois.length; i++)
	{
		const poi = hub.pois[i];
		if(!poi || !/tavern/i.test(String(poi.category || ""))) { continue; }
		const mP = convert_Hub_UV_To_Meters(hub, poi.u, poi.v);
		const d = Math.hypot(mP.x - mA.x, mP.y - mA.y);
		if(d < TAVERN_AURA_M)
		{
			max_Exit_M = Math.max(max_Exit_M, TAVERN_AURA_M - d);
		}
	}
	return Number(max_Exit_M.toFixed(1));
}

function compute_Hub_Best_Ground_Leg(hub_Name, pt_A, pt_B, mob_Cfg)
{
	// Evaluate both legal ground movement modes in 3D:
	// - On-Foot: allows flat-ledge mantling/grabbing, Tumble, Sprints & Leaps (with 3s global leap CD + independent Spring Attack)
	// - Mounted (outdoor mountable hubs only): moving ~3s cast (delayed if starting inside a Tavern suppression aura), disables ledge-grabbing, Tumble & Leaps!
	const foot_Route = compute_Hub_Obstacle_Route(hub_Name, pt_A, pt_B, mob_Cfg, false);
	const foot_Sim = (typeof simulate_Distance_Transit_Seconds === "function")
		? simulate_Distance_Transit_Seconds(foot_Route.meters, hub_Name, mob_Cfg, { force_Mode: "foot", raw_Path_Exact: true })
		: { seconds: Number((foot_Route.meters / 9.0).toFixed(1)), mode: "foot" };
	let best_Route = foot_Route;
	let best_Sim = foot_Sim;

	const cfg = Object.assign({}, typeof DDO_MOBILITY_DEFAULTS !== "undefined" ? DDO_MOBILITY_DEFAULTS : {}, mob_Cfg || {});
	const can_Mount_Hub = Number(cfg.mount_Speed_Pct || 0) > 0 && !(typeof DDO_INDOOR_NO_MOUNT_NODES !== "undefined" && DDO_INDOOR_NO_MOUNT_NODES.has(hub_Name));
	// Skip expensive mounted Dijkstra when path is too short (<25m) to recover the 3s mount cast,
	// or reuse the identical ground path when the foot route used neither jumps, drops, nor water!
	if(can_Mount_Hub && foot_Route.meters >= 25 && typeof simulate_Distance_Transit_Seconds === "function")
	{
		const tavern_Delay_M = get_Hub_Tavern_Mount_Suppression_Meters(hub_Name, pt_A);
		const needs_Mount_Nav = Boolean(foot_Route.has_Jump || foot_Route.has_Drop || foot_Route.uses_Water);
		const mount_Route = needs_Mount_Nav ? compute_Hub_Obstacle_Route(hub_Name, pt_A, pt_B, mob_Cfg, true) : foot_Route;
		const mount_Sim = simulate_Distance_Transit_Seconds(mount_Route.meters, hub_Name, mob_Cfg, { force_Mode: "mount", raw_Path_Exact: true, tavern_Delay_M: tavern_Delay_M });
		if(Number.isFinite(mount_Sim.seconds) && mount_Sim.seconds < Number(foot_Sim.seconds || Infinity))
		{
			best_Route = mount_Route;
			best_Sim = mount_Sim;
		}
	}
	return { route: best_Route, sim: best_Sim };
}

function compute_Hub_Optimal_Leg(hub_Name, pt_A, pt_B, mob_Cfg, mid_TP_Options = [], from_Inside_Quest = true)
{
	const ground = compute_Hub_Best_Ground_Leg(hub_Name, pt_A, pt_B, mob_Cfg);
	const walk_Route = ground.route;
	const walk_Sim = ground.sim;
	const walk_Sec = Number(walk_Sim.seconds || 0);

	// When leaving a quest (from_Inside_Quest = true), BOTH Recall->Walk and Direct-TP-from-Inside-Quest pay 1 loading screen:
	//   Recall Path : Recall_Sec + Load_Sec + Walk(Exit_A -> B)
	//   Direct TP   : TP_Cast_Sec + Load_Sec + Walk(TP_Spawn -> B)
	//   Net TP cost relative to Recall baseline = (TP_Full_Sec - Recall_Exit_Sec) + Walk(TP_Spawn -> B)
	// When starting from a public hub portal (from_Inside_Quest = false), walking pays 0 load screens while TP pays full TP_Full_Sec!
	const MIN_TP_SAVINGS_SEC = 1.5;
	let best_TP = null;
	let closest_TP_Miss = null;
	if(Array.isArray(mid_TP_Options) && mid_TP_Options.length > 0)
	{
		const disp_A = get_Hub_Display_UV(pt_A);
		for(let i = 0; i < mid_TP_Options.length; i++)
		{
			const tp = mid_TP_Options[i];
			const dist_From_TP = compute_Hub_Obstacle_Route(hub_Name, pt_A, tp, mob_Cfg, false).meters;
			if(dist_From_TP < 18) { continue; }
			const post_Ground = compute_Hub_Best_Ground_Leg(hub_Name, tp, pt_B, mob_Cfg);
			const post_Route = post_Ground.route;
			const post_Sim = post_Ground.sim;
			const post_Sec = Number(post_Sim.seconds || 0);
			const exit_Delta_Sec = from_Inside_Quest
				? Number(tp.in_Quest_Delta_Sec !== undefined ? tp.in_Quest_Delta_Sec : 0)
				: Number(tp.cost_Sec || 0);
			const effective_TP_Sec = Number(Math.max(0.1, exit_Delta_Sec + post_Sec).toFixed(1));
			const diff_Sec = Number((walk_Sec - effective_TP_Sec).toFixed(1));
			if(diff_Sec >= MIN_TP_SAVINGS_SEC && (!best_TP || effective_TP_Sec < best_TP.seconds))
			{
				best_TP = {
					used_TP: true,
					from_Inside_Quest: Boolean(from_Inside_Quest),
					seconds: effective_TP_Sec,
					walk_Sec: walk_Sec,
					post_Walk_Sec: post_Sec,
					exit_Delta_Sec: exit_Delta_Sec,
					saved_Sec: diff_Sec,
					meters: post_Route.meters,
					points: post_Route.points,
					segments: post_Route.segments || null,
					has_Drop: Boolean(post_Route.has_Drop),
					has_Jump: Boolean(post_Route.has_Jump),
					tp_From: disp_A,
					tp_Landing: tp,
					mode: post_Sim.mode
				};
			}
			else if(!closest_TP_Miss || diff_Sec > closest_TP_Miss.diff_Sec)
			{
				closest_TP_Miss = { diff_Sec: diff_Sec, walk_Sec: walk_Sec, tp_Sec: effective_TP_Sec, method: tp.method_Label, from_Inside_Quest: Boolean(from_Inside_Quest) };
			}
		}
	}
	if(best_TP) { return best_TP; }
	return {
		used_TP: false,
		from_Inside_Quest: Boolean(from_Inside_Quest),
		seconds: walk_Sec,
		walk_Sec: walk_Sec,
		saved_Sec: 0,
		meters: walk_Route.meters,
		points: walk_Route.points,
		segments: walk_Route.segments || null,
		has_Drop: Boolean(walk_Route.has_Drop),
		has_Jump: Boolean(walk_Route.has_Jump),
		mode: walk_Sim.mode,
		closest_TP_Miss: closest_TP_Miss
	};
}

/* ---------- Zoomed-Out World Atlas 5.0 (66 Condensed Hubs, Crimson Double-Ring Clusters, Full Names & Clean Unmarked Planar Space) ---------- */
const DDO_WORLD_ATLAS_VIEWBOX = { width: 1600, height: 896 };

// Circular 96x96 official DDO Teleport, Adventure Pack/Expansion, iconic area & custom landmark sprites for all 66 World Atlas hubs
const DDO_WORLD_ATLAS_LANDMARK_SPRITES = {
	"Marketplace":              "Images/AtlasLandmarks/marketplace.webp",
	"Harbor":                   "Images/AtlasLandmarks/harbor.webp",
	"House Phiarlan":           "Images/AtlasLandmarks/house_phiarlan.webp",
	"House Jorasco":            "Images/AtlasLandmarks/house_jorasco.webp",
	"House Kundarak":           "Images/AtlasLandmarks/house_kundarak.webp",
	"House Deneith":            "Images/AtlasLandmarks/house_deneith.webp",
	"House Cannith":            "Images/AtlasLandmarks/house_cannith.webp",
	"The Twelve":               "Images/AtlasLandmarks/the_twelve.webp",
	"Gatekeeper's Grove":       "Images/AtlasLandmarks/gatekeepers_grove.webp",
	"The Portable Hole":        "Images/AtlasLandmarks/the_portable_hole.webp",
	"The Necropolis":           "Images/AtlasLandmarks/the_necropolis.webp",
	"Upper Necropolis":         "Images/AtlasLandmarks/upper_necropolis.webp",
	"Vale of Twilight":         "Images/AtlasLandmarks/vale_of_twilight.webp",
	"Sands of Menechtarun":     "Images/AtlasLandmarks/sands_of_menechtarun.webp",
	"Restless Isles":           "Images/AtlasLandmarks/restless_isles.webp",
	"Gianthold":                "Images/AtlasLandmarks/gianthold.webp",
	"Sharn Cliffside Docks":    "Images/AtlasLandmarks/sharn_cliffside_docks.webp",
	"Myth Drannor":             "Images/AtlasLandmarks/myth_drannor.webp",
	"The Darklake":             "Images/AtlasLandmarks/the_darklake.webp",
	"Sorrowdusk Isle":          "Images/AtlasLandmarks/sorrowdusk_isle.webp",
	"Tangleroot Gorge":         "Images/AtlasLandmarks/tangleroot_gorge.webp",
	"Ruins of Threnal":         "Images/AtlasLandmarks/ruins_of_threnal.webp",
	"Reaver's Refuge":          "Images/AtlasLandmarks/reavers_refuge.webp",
	"Delera's Graveyard":       "Images/AtlasLandmarks/deleras_graveyard.webp",
	"The Catacombs":            "Images/AtlasLandmarks/the_catacombs.webp",
	"Cannith Manufactury":      "Images/AtlasLandmarks/cannith_manufactury.webp",
	"Steam Tunnels":            "Images/AtlasLandmarks/steam_tunnels.webp",
	"Lordsmarch Plaza":         "Images/AtlasLandmarks/lordsmarch_plaza.webp",
	"Tower of the Twelve":      "Images/AtlasLandmarks/tower_of_the_twelve.webp",
	"Inspired Quarter":         "Images/AtlasLandmarks/inspired_quarter.webp",
	"The Red Fens":             "Images/AtlasLandmarks/the_red_fens.webp",
	"Shavarath (Amrath)":       "Images/AtlasLandmarks/shavarath_amrath.webp",
	"Three-Barrel Cove":        "Images/AtlasLandmarks/three_barrel_cove.webp",
	"The High Road":            "Images/AtlasLandmarks/the_high_road.webp",
	"King's Forest":            "Images/AtlasLandmarks/kings_forest.webp",
	"Sharn":                    "Images/AtlasLandmarks/sharn.webp",
	"Morgrave University":      "Images/AtlasLandmarks/morgrave_university.webp",
	"Morgrave Lower Quad":      "Images/AtlasLandmarks/morgrave_lower_quad.webp",
	"Cerulean Hills":           "Images/AtlasLandmarks/cerulean_hills.webp",
	"Isle of Dread":            "Images/AtlasLandmarks/isle_of_dread.webp",
	"Keep on the Borderlands":  "Images/AtlasLandmarks/keep_on_the_borderlands.webp",
	"Temple of Elemental Evil": "Images/AtlasLandmarks/temple_of_elemental_evil.webp",
	"Saltmarsh":                "Images/AtlasLandmarks/saltmarsh.webp",
	"The Feywild":              "Images/AtlasLandmarks/the_feywild.webp",
	"Court of the Wild Hunt":   "Images/AtlasLandmarks/court_of_the_wild_hunt.webp",
	"Barovia":                  "Images/AtlasLandmarks/barovia.webp",
	"Lamordia":                 "Images/AtlasLandmarks/lamordia.webp",
	"Wheloon":                  "Images/AtlasLandmarks/wheloon.webp",
	"Storm Horns":              "Images/AtlasLandmarks/storm_horns.webp",
	"Thunderholme":             "Images/AtlasLandmarks/thunderholme.webp",
	"Tethyamar":                "Images/AtlasLandmarks/tethyamar.webp",
	"The Cogs":                 "Images/AtlasLandmarks/the_cogs.webp",
	"The Underdark":            "Images/AtlasLandmarks/the_underdark.webp",
	"The Demonweb":             "Images/AtlasLandmarks/the_demonweb.webp",
	"Spinner's Prison":         "Images/AtlasLandmarks/spinners_prison.webp",
	"Waterworks":               "Images/AtlasLandmarks/waterworks.webp",
	"The Subterrane":           "Images/AtlasLandmarks/the_subterrane.webp",
	"Eveningstar":              "Images/AtlasLandmarks/eveningstar.webp",
	"__Guild_Airship__":        "Images/AtlasLandmarks/guild_airship.webp",
	"Hall of Heroes":           "Images/AtlasLandmarks/hall_of_heroes.webp",
	"Hall of Heroes (FR)":      "Images/AtlasLandmarks/hall_of_heroes_fr.webp",
	"Korthos":                  "Images/AtlasLandmarks/korthos.webp",
	"Searing Heights":          "Images/AtlasLandmarks/searing_heights.webp",
	"Black Anvil Forest":       "Images/AtlasLandmarks/black_anvil_forest.webp",
	"Ataraxia's Haven":         "Images/AtlasLandmarks/ataraxias_haven.webp",
	"Eveningstar Cavern":       "Images/AtlasLandmarks/eveningstar_cavern.webp",
	"Sschindylryn":             "Images/AtlasLandmarks/sschindylryn.webp",
	"Hut from Beyond":          "Images/AtlasLandmarks/hut_from_beyond.webp"
};

const DDO_WORLD_ATLAS_REGIONS = [
	{ id: "eberron", label: "EBERRON",          x: 22,   y: 20,  w: 1064, h: 640, cls: "hm_Reg_Eberron" },
	{ id: "oerth",   label: "OERTH",            x: 22,   y: 708, w: 694,  h: 156, cls: "hm_Reg_Oerth" },
	{ id: "feywild", label: "THE FEYWILD",      x: 730,  y: 708, w: 356,  h: 156, cls: "hm_Reg_Feywild" },
	{ id: "dread",   label: "DOMAINS OF DREAD", x: 1188, y: 20,  w: 388,  h: 172, cls: "hm_Reg_Dread" },
	{ id: "realms",  label: "FORGOTTEN REALMS", x: 1188, y: 206, w: 388,  h: 658, cls: "hm_Reg_Realms" }
];

// 66 Condensed Flat World Atlas hubs (down from 114 with zero lost topology!):
//   - node_Type: "public" (Sapphire Blue) | "wilderness" (Emerald Green) | "condensed" (Crimson Red Double-Ring + ×N) | "airship" (Orange-Gold)
//   - sub_Count / sub_Zones / default_Map_ID: condensed multi-zone clusters open their primary map on click and aggregate all sub-zone quests/LFMs/routes.
//   - plane: continent/plane tag; crossing into a new continent/plane grants a +1 BFS size boost (capped at Tier 0).
const DDO_WORLD_ATLAS_NODES = [
	// --- EBERRON: Khorvaire / Sharn (NW continent — +1 size boost on crossing from Xen'drik) ---
	{ id: "Sharn",                   label: "Sharn Clifftop",                         short: "Sharn Clifftop",            x: 96,   y: 114, region: "eberron", plane: "khorvaire", node_Type: "public",     icon: "sharn",   major: true  },
	{ id: "Morgrave University",     label: "Morgrave University (Upper Commons)",    short: "Morgrave\n(Upper)",         x: 214,  y: 86,  region: "eberron", plane: "khorvaire", node_Type: "public",     icon: "spire",   major: true  },
	{ id: "Morgrave Lower Quad",     label: "Morgrave University (Lower Quad)",       short: "Morgrave\n(Lower)",         x: 226,  y: 174, region: "eberron", plane: "khorvaire", node_Type: "public",     icon: "arch",    major: true  },
	{ id: "The Cogs",                label: "The Cogs & Alcorin's Forge",             short: "The Cogs",                  x: 78,   y: 206, region: "eberron", plane: "khorvaire", node_Type: "condensed",  icon: "cog",     major: true,  sub_Count: 2, sub_Zones: ["The Cogs", "Alcorin's Forge"], default_Map_ID: "The Cogs" },
	{ id: "Sharn Cliffside Docks",   label: "Sharn Docks",                            short: "Sharn Docks",               x: 156,  y: 212, region: "eberron", plane: "khorvaire", node_Type: "public",     icon: "ship",    major: false, default_Map_ID: "Sharn Cliffside Docks" },

	// --- Guild Airship straddling the Khorvaire <-> Xen'drik border! ---
	{ id: "__Guild_Airship__",       label: "Guild Airship",                          short: "Guild Airship",             x: 298,  y: 130, region: "eberron", plane: "xendrik",   node_Type: "airship",    icon: "airship", major: true  },

	// --- EBERRON: Xen'drik West & North Rim ---
	{ id: "The Necropolis",          label: "The Necropolis (Lower)",                 short: "Necropolis\n(Lower)",       x: 488,  y: 102, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "crypt",   major: true,  default_Map_ID: "The Necropolis" },
	{ id: "Upper Necropolis",        label: "Upper Necropolis & Orchard",             short: "Upper Necro\n& Orchard",    x: 404,  y: 54,  region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "crypt",   major: true,  sub_Count: 2, sub_Zones: ["Upper Necropolis", "Orchard of the Macabre"], default_Map_ID: "Upper Necropolis" },
	{ id: "Sorrowdusk Isle",         label: "Sorrowdusk Isle & Temple",               short: "Sorrowdusk Isle",           x: 642,  y: 62,  region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "crag",    major: false, sub_Count: 2, sub_Zones: ["Sorrowdusk Isle", "Sorrowdusk Temple"], default_Map_ID: "Sorrowdusk Isle" },

	{ id: "Tangleroot Gorge",        label: "Tangleroot Gorge & Splinterskull",       short: "Tangleroot\nGorge",         x: 362,  y: 168, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "tree",    major: false, sub_Count: 2, sub_Zones: ["Tangleroot Gorge", "Outer Splinterskull"], default_Map_ID: "Tangleroot Gorge" },
	{ id: "Ruins of Threnal",        label: "Ruins of Threnal & Southern Ruins",      short: "Ruins of\nThrenal",         x: 298,  y: 286, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "crag",    major: false, sub_Count: 2, sub_Zones: ["Ruins of Threnal", "The Southern Ruins"] },
	{ id: "Sands of Menechtarun",    label: "Sands of Menechtarun & Zawabi's Refuge", short: "Sands of\nMenechtarun",     x: 192,  y: 318, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "pyramid", major: true,  sub_Count: 2, sub_Zones: ["Zawabi's Refuge", "Sands of Menechtarun"], default_Map_ID: "Sands of Menechtarun" },
	{ id: "Searing Heights",         label: "Searing Heights",                        short: "Searing Heights",           x: 368,  y: 310, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "volcano", major: false },
	{ id: "Gianthold",               label: "Ruins of Gianthold (Camp & Wild.)",      short: "Ruins of\nGianthold",       x: 92,   y: 356, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "crag",    major: true,  sub_Count: 2, sub_Zones: ["Gianthold Camp", "Gianthold"], default_Map_ID: "Gianthold" },
	{ id: "Vale of Twilight",        label: "Vale of Twilight & Meridia",             short: "Vale of\nTwilight",         x: 298,  y: 428, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "tree",    major: true,  sub_Count: 2, sub_Zones: ["Vale of Twilight", "Meridia"], default_Map_ID: "Vale of Twilight" },
	{ id: "Restless Isles",          label: "Restless Isles (Foothold, Wild. & Raid)",short: "Restless Isles",            x: 100,  y: 478, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "ship",    major: false, sub_Count: 4, sub_Zones: ["Restless Isles", "Restless Isles (Wilderness)", "Volcano's Mouth", "The Twilight Forge"] },
	{ id: "Reaver's Refuge",         label: "Reaver's Refuge (Siber Atoll & Wilds)",  short: "Reaver's Refuge",           x: 228,  y: 504, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "crag",    major: true,  sub_Count: 6, sub_Zones: ["Siber Atoll", "Reaver's Refuge", "Aussircaex's Valley", "Eerie Forest", "Mount Reysalon", "Soami Gardens"] },

	// --- EBERRON: Stormreach Core (Delera's Graveyard & Cannith Manufactury inside Stormreach; Inspired Quarter NE of Harbor!) ---
	{ id: "House Phiarlan",          label: "House Phiarlan",                         short: "House Phiarlan",            x: 508,  y: 182, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "mask",    major: true  },
	{ id: "House Deneith",           label: "House Deneith",                          short: "House Deneith",             x: 632,  y: 158, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "shield",  major: true  },
	{ id: "Delera's Graveyard",      label: "Delera's Graveyard",                     short: "Delera's\nGraveyard",       x: 734,  y: 132, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "crypt",   major: false },
	{ id: "House Jorasco",           label: "House Jorasco",                          short: "House Jorasco",             x: 828,  y: 154, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "chalice", major: true  },
	{ id: "House Kundarak",          label: "House Kundarak",                         short: "House Kundarak",            x: 904,  y: 204, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "vault",   major: true  },
	{ id: "Hall of Heroes",          label: "Hall of Heroes (Eberron)",               short: "Hall of Heroes",            x: 534,  y: 286, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "portal",  major: true  },
	{ id: "Marketplace",             label: "The Marketplace",                        short: "Marketplace",               x: 650,  y: 286, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "tent",    major: true  },
	{ id: "The Catacombs",           label: "The Catacombs",                          short: "The Catacombs",             x: 774,  y: 236, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "crypt",   major: false },
	{ id: "House Cannith",           label: "House Cannith",                          short: "House Cannith",             x: 916,  y: 316, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "cog",     major: true  },
	{ id: "Cannith Manufactury",     label: "Cannith Manufactury & Raid Wings",       short: "Cannith\nManufactury",      x: 938,  y: 416, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "cog",     major: false, sub_Count: 3, sub_Zones: ["Cannith Manufactury", "Artificer Workshops", "Research Facility"] },
	{ id: "The Subterrane",          label: "The Subterrane (Central & East)",        short: "The Subterrane",            x: 794,  y: 318, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "cavern",  major: false, sub_Count: 2, sub_Zones: ["The Subterrane", "The Subterrane - East"] },
	{ id: "Steam Tunnels",           label: "Steam Tunnels (Shan-To-Kor Chain)",      short: "Steam Tunnels",             x: 846,  y: 400, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "cog",     major: false, sub_Count: 3, sub_Zones: ["Steam Tunnels", "STK: Blockade", "Caverns of Shaagh"] },
	{ id: "Lordsmarch Plaza",        label: "Lordsmarch Plaza",                       short: "Lordsmarch\nPlaza",         x: 540,  y: 374, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "arch",    major: true  },
	{ id: "The Twelve",              label: "The Twelve",                             short: "The Twelve",                x: 446,  y: 398, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "obelisk", major: true  },
	{ id: "Tower of the Twelve",     label: "Tower of the Twelve",                    short: "Tower of\nthe Twelve",      x: 424,  y: 494, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "obelisk", major: false },
	{ id: "Harbor",                  label: "The Harbor (+ Smuggler's Rest)",         short: "Harbor",                    x: 650,  y: 460, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "beacon",  major: true,  sub_Count: 2, sub_Zones: ["Harbor", "Smuggler's Rest"], default_Map_ID: "Harbor" },
	{ id: "Waterworks",              label: "Waterworks (Gnashtooth & Tunnelworm)",   short: "Waterworks",                x: 554,  y: 464, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "cavern",  major: false, sub_Count: 3, sub_Zones: ["Waterworks", "Clan Gnashtooth", "Clan Tunnelworm"] },
	{ id: "Inspired Quarter",        label: "Inspired Quarter & Forgotten Dreams",    short: "Inspired\nQuarter",         x: 746,  y: 416, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "spire",   major: false, sub_Count: 2, sub_Zones: ["Inspired Quarter", "Isle of Forgotten Dreams"] },

	// --- EBERRON: East Rim of Xen'drik (outside Stormreach) ---
	{ id: "Black Anvil Forest",      label: "Black Anvil Forest",                     short: "Black Anvil\nForest",       x: 1030, y: 148, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "crag",    major: false },
	{ id: "The Red Fens",            label: "The Red Fens",                           short: "The Red Fens",              x: 1040, y: 232, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "tree",    major: false },
	{ id: "Ataraxia's Haven",        label: "Ataraxia's Haven",                       short: "Ataraxia's\nHaven",         x: 1038, y: 314, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "ship",    major: false, default_Map_ID: "Ataraxia's Haven" },
	{ id: "Spinner's Prison",        label: "Spinner's Prison",                       short: "Spinner's\nPrison",         x: 1036, y: 508, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "portal",  major: false },

	// --- EBERRON: Compact Shavarath (SW corner), Gatekeeper's Grove & Southern Harbor Coast ---
	{ id: "Shavarath (Amrath)",      label: "Shavarath (Amrath, Battlefield & Cave)", short: "Amrath",                    x: 94,   y: 600, region: "eberron", plane: "shavarath", node_Type: "condensed",  icon: "shavarath", major: true, sub_Count: 3, sub_Zones: ["Shavarath (Amrath)", "Devil Battlefield", "Tower Cave"] },
	{ id: "Cerulean Hills",          label: "Cerulean Hills",                         short: "Cerulean Hills",            x: 478,  y: 548, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "tree",    major: false, default_Map_ID: "Cerulean Hills" },
	{ id: "Gatekeeper's Grove",      label: "Gatekeeper's Grove",                     short: "Gatekeeper's\nGrove",       x: 558,  y: 602, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "grove",   major: true  },
	{ id: "Three-Barrel Cove",       label: "Three-Barrel Cove & Barrel's Bottom",    short: "Three-Barrel\nCove",        x: 664,  y: 596, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "ship",    major: true,  sub_Count: 2, sub_Zones: ["Barrel's Bottom", "Three-Barrel Cove"], default_Map_ID: "Three-Barrel Cove" },
	{ id: "Korthos",                 label: "Korthos (Village & Island)",             short: "Korthos",                   x: 798,  y: 600, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "beacon",  major: true,  sub_Count: 2, sub_Zones: ["Korthos", "Korthos Island"], default_Map_ID: "Korthos" },
	{ id: "Isle of Dread",           label: "Isle of Dread (Tanaroa & Wild.)",        short: "Isle of Dread",             x: 944,  y: 656, region: "eberron", plane: "xendrik",   node_Type: "condensed",  icon: "volcano", major: true,  sub_Count: 2, sub_Zones: ["Village of Tanaroa", "Isle of Dread"], default_Map_ID: "Isle of Dread" },

	// --- OERTH (3 clean hubs — Slave Lords & White Plume Mountain folded into Gatekeeper's Grove) ---
	{ id: "Keep on the Borderlands", label: "Keep on the Borderlands (Keep & Wild.)", short: "Keep on the\nBorderlands",  x: 152,  y: 776, region: "oerth",   plane: "oerth",     node_Type: "condensed",  icon: "shield",  major: true,  sub_Count: 2, sub_Zones: ["Keep on the Borderlands", "The Borderlands"], default_Map_ID: "Keep on the Borderlands" },
	{ id: "Temple of Elemental Evil",label: "Temple of Elemental Evil",               short: "Temple of\nElemental Evil", x: 371,  y: 776, region: "oerth",   plane: "oerth",     node_Type: "public",     icon: "crypt",   major: false },
	{ id: "Saltmarsh",               label: "Saltmarsh (Town & Wilderness)",          short: "Saltmarsh",                 x: 590,  y: 776, region: "oerth",   plane: "oerth",     node_Type: "condensed",  icon: "ship",    major: true,  sub_Count: 2, sub_Zones: ["Saltmarsh", "Saltmarsh (Wilderness)"], default_Map_ID: "Saltmarsh" },

	// --- THE FEYWILD (2 clean hubs — Wynwood Hall & Feywild Wild. condensed) ---
	{ id: "The Feywild",             label: "The Feywild (Wynwood Hall & Wild.)",     short: "The Feywild",               x: 828,  y: 766, region: "feywild", plane: "feywild",   node_Type: "condensed",  icon: "fey",     major: true,  sub_Count: 2, sub_Zones: ["Wynwood Hall", "The Feywild"], default_Map_ID: "The Feywild" },
	{ id: "Court of the Wild Hunt",  label: "Court of the Wild Hunt",                 short: "Court of the\nWild Hunt",   x: 992,  y: 796, region: "feywild", plane: "feywild",   node_Type: "public",     icon: "fey",     major: false },

	// --- UNMARKED OPEN SPACE BETWEEN PLANES (Portable Hole, Demonweb & The Hut from Beyond) ---
	{ id: "The Portable Hole",       label: "The Portable Hole (Teleport In · Portal → Marketplace)", short: "The Portable\nHole",        x: 1137, y: 398, region: "abyss",   plane: "demiplane", node_Type: "public",     icon: "portal",  major: false },
	{ id: "The Demonweb",            label: "The Demonweb",                           short: "The Demonweb",              x: 1137, y: 588, region: "abyss",   plane: "abyss",     node_Type: "wilderness", icon: "portal",  major: true  },
	{ id: "Hut from Beyond",         label: "The Hut from Beyond",                    short: "The Hut from\nBeyond",      x: 1137, y: 766, region: "abyss",   plane: "abyss",     node_Type: "public",     icon: "fey",     major: false },

	// --- DOMAINS OF DREAD (2 condensed clusters) ---
	{ id: "Barovia",                 label: "Barovia (Blood on the Vine, Wilds & Vallaki)", short: "Barovia",             x: 1298, y: 126, region: "dread",   plane: "dread",     node_Type: "condensed",  icon: "castle",  major: true,  sub_Count: 4, sub_Zones: ["Blood on the Vine Tavern", "Barovia", "Blue Water Inn", "van Richten's Tower"], default_Map_ID: "Barovia" },
	{ id: "Lamordia",                label: "Lamordia (Ludendorf & Wilds)",                 short: "Lamordia",            x: 1478, y: 94,  region: "dread",   plane: "dread",     node_Type: "condensed",  icon: "castle",  major: true,  sub_Count: 2, sub_Zones: ["Ludendorf City Hall", "Lamordia"], default_Map_ID: "Lamordia" },

	// --- FORGOTTEN REALMS: Compass Layout around Eveningstar ---
	{ id: "The High Road",           label: "High Road of Shadows",                   short: "High Road\nof Shadows",     x: 1246, y: 316, region: "realms",  plane: "faerun",    node_Type: "wilderness", icon: "arch",    major: false },
	{ id: "Wheloon",                 label: "Wheloon (Docks & Prison)",               short: "Wheloon",                   x: 1334, y: 268, region: "realms",  plane: "faerun",    node_Type: "condensed",  icon: "castle",  major: true,  sub_Count: 2, sub_Zones: ["Wheloon", "Wheloon Prison"] },
	{ id: "Hall of Heroes (FR)",     label: "Hall of Heroes (Forgotten Realms)",      short: "Hall of\nHeroes",           x: 1430, y: 268, region: "realms",  plane: "faerun",    node_Type: "public",     icon: "portal",  major: true  },
	{ id: "Storm Horns",             label: "Storm Horns",                            short: "Storm Horns",               x: 1522, y: 326, region: "realms",  plane: "faerun",    node_Type: "wilderness", icon: "crag",    major: false },
	{ id: "King's Forest",           label: "The King's Forest",                      short: "King's\nForest",            x: 1242, y: 422, region: "realms",  plane: "faerun",    node_Type: "wilderness", icon: "tree",    major: false, default_Map_ID: "King's Forest" },
	{ id: "Eveningstar",             label: "Eveningstar",                            short: "Eveningstar",               x: 1388, y: 422, region: "realms",  plane: "faerun",    node_Type: "public",     icon: "tree",    major: true  },
	{ id: "Thunderholme",            label: "Thunder Peaks & Ruins of Thunderholme",  short: "Thunder\nPeaks",            x: 1524, y: 424, region: "realms",  plane: "faerun",    node_Type: "condensed",  icon: "volcano", major: false, sub_Count: 2, sub_Zones: ["The Thunder Peaks", "Thunderholme"] },
	{ id: "Eveningstar Cavern",      label: "Eveningstar Cavern",                     short: "Eveningstar\nCavern",       x: 1296, y: 522, region: "realms",  plane: "faerun",    node_Type: "public",     icon: "cavern",  major: true  },
	{ id: "Myth Drannor",            label: "Myth Drannor (Outskirts & Ruins)",       short: "Myth Drannor",              x: 1510, y: 530, region: "realms",  plane: "faerun",    node_Type: "condensed",  icon: "spire",   major: true,  sub_Count: 2, sub_Zones: ["Myth Drannor", "Ruins of Myth Drannor"] },

	// --- THE UNDERDARK (below y = 616 — Tethyamar isolated to the south-east of Eveningstar!) ---
	{ id: "Sschindylryn",            label: "Sschindylryn",                           short: "Sschindylryn",              x: 1256, y: 708, region: "realms",  plane: "faerun",    node_Type: "wilderness", icon: "spire",   major: false },
	{ id: "The Underdark",           label: "The Underdark",                          short: "The Underdark",             x: 1362, y: 708, region: "realms",  plane: "faerun",    node_Type: "wilderness", icon: "cavern",  major: true  },
	{ id: "The Darklake",            label: "The Darklake & Gravenhollow",            short: "The Darklake",              x: 1362, y: 806, region: "realms",  plane: "faerun",    node_Type: "condensed",  icon: "cavern",  major: true,  sub_Count: 2, sub_Zones: ["Gravenhollow", "The Darklake"] },
	{ id: "Tethyamar",               label: "Tethyamar Mining Outpost",               short: "Tethyamar",                 x: 1488, y: 704, region: "realms",  plane: "faerun",    node_Type: "public",     icon: "crag",    major: false }
];

const DDO_WORLD_ATLAS_NODE_BY_ID = new Map(DDO_WORLD_ATLAS_NODES.map(n => [n.id, n]));

// Seamless sub-zone & pruned-hub → parent Atlas node lookup (keeps all quest counts, LFMs, wishlists & cross-hub routes intact!)
const DDO_WORLD_ATLAS_SUBZONE_TO_PARENT = new Map();
(function build_World_Atlas_Subzone_Aliases()
{
	for(let i = 0; i < DDO_WORLD_ATLAS_NODES.length; i++)
	{
		const n = DDO_WORLD_ATLAS_NODES[i];
		DDO_WORLD_ATLAS_SUBZONE_TO_PARENT.set(n.id, n.id);
		if(Array.isArray(n.sub_Zones))
		{
			for(let j = 0; j < n.sub_Zones.length; j++)
			{
				DDO_WORLD_ATLAS_SUBZONE_TO_PARENT.set(n.sub_Zones[j], n.id);
			}
		}
	}
	const explicit_Pruned = {
		"Against the Slave Lords": "Gatekeeper's Grove",
		"White Plume Mountain":    "Gatekeeper's Grove",
		"Smuggler's Rest":         "Harbor",
		"The Vault of Night":      "House Kundarak",
		"The Path to Madness":     "House Jorasco",
		"Resort Spa":              "Ataraxia's Haven",
		"Lordsmarch Bank":         "Lordsmarch Plaza",
		"The Hut from Beyond":     "Hut from Beyond",
		"Thunder Peaks":           "Thunderholme",
		"Land of Barovia":         "Barovia",
		"Land of Lamordia":        "Lamordia",
		"Ruins of Gianthold":      "Gianthold",
		"Isle of Dread (Wilderness)": "Isle of Dread",
		"The Feywild (Wilderness)": "The Feywild",
		"Morgrave University - Upper Commons": "Morgrave University",
		"Morgrave Upper Commons": "Morgrave University",
		"Nymph's Court": "Morgrave University",
		"Morgrave University - Lower Quad": "Morgrave Lower Quad"
	};
	for(const k of Object.keys(explicit_Pruned))
	{
		DDO_WORLD_ATLAS_SUBZONE_TO_PARENT.set(k, explicit_Pruned[k]);
	}
})();

function resolve_World_Atlas_Node_ID(raw_ID)
{
	if(!raw_ID) { return ""; }
	if(DDO_WORLD_ATLAS_NODE_BY_ID.has(raw_ID)) { return raw_ID; }
	return DDO_WORLD_ATLAS_SUBZONE_TO_PARENT.get(raw_ID) || "";
}

// Primary world connections: city gates (black), roads (black), sea routes (tropical blue), NPC airships (white w/ casing), and unified solid purple planar/magical routes!
const DDO_WORLD_ATLAS_PHYSICAL_EDGES = [
	// Stormreach core city gates
	{ a: "Marketplace", b: "Hall of Heroes",      kind: "gate" },
	{ a: "Marketplace", b: "House Phiarlan",      kind: "gate" },
	{ a: "Marketplace", b: "House Deneith",       kind: "gate" },
	{ a: "Marketplace", b: "House Jorasco",       kind: "gate" },
	{ a: "Marketplace", b: "House Kundarak",      kind: "gate" },
	{ a: "Marketplace", b: "The Catacombs",       kind: "gate" },
	{ a: "Marketplace", b: "House Cannith",       kind: "gate" },
	{ a: "Marketplace", b: "The Subterrane",      kind: "gate" },
	{ a: "Marketplace", b: "Steam Tunnels",       kind: "gate" },
	{ a: "Marketplace", b: "Lordsmarch Plaza",    kind: "gate" },
	{ a: "Marketplace", b: "The Twelve",          kind: "gate" },
	{ a: "Marketplace", b: "Harbor",              kind: "gate" },
	{ a: "Lordsmarch Plaza", b: "Harbor",         kind: "gate" },
	{ a: "Lordsmarch Plaza", b: "The Twelve",     kind: "gate" },
	{ a: "The Twelve", b: "Tower of the Twelve",  kind: "gate" },
	{ a: "The Twelve", b: "Vale of Twilight",     kind: "road" },
	// Both main planar paths into Shavarath (Amrath)
	{ a: "Tower of the Twelve", b: "Shavarath (Amrath)", kind: "planar", curve: -38 },
	{ a: "Gatekeeper's Grove",  b: "Shavarath (Amrath)", kind: "planar" },
	// Harbor city exits, sea routes & NPC airship to Sharn
	{ a: "Harbor", b: "Waterworks",               kind: "gate" },
	{ a: "Harbor", b: "Inspired Quarter",         kind: "gate" },
	{ a: "Harbor", b: "Spinner's Prison",         kind: "gate", curve: -8 },
	{ a: "Harbor", b: "Cerulean Hills",           kind: "road" },
	{ a: "Harbor", b: "Gatekeeper's Grove",       kind: "gate", curve: -22 },
	{ a: "Cerulean Hills", b: "Gatekeeper's Grove", kind: "road" },
	{ a: "Harbor", b: "Three-Barrel Cove",        kind: "sea" },
	{ a: "Harbor", b: "Korthos",                  kind: "sea" },
	{ a: "Harbor", b: "Isle of Dread",            kind: "sea", curve: -14 },
	{ a: "Harbor", b: "Sharn Cliffside Docks",    kind: "npc_airship", curve: 62 },
	// Contiguous ward exits, expeditions & NPC airships
	{ a: "House Phiarlan", b: "Tangleroot Gorge", kind: "road" },
	{ a: "House Phiarlan", b: "Ruins of Threnal", kind: "road" },
	{ a: "House Phiarlan", b: "Sands of Menechtarun", kind: "road", curve: -28 },
	{ a: "House Phiarlan", b: "The Necropolis",   kind: "road" },
	{ a: "The Necropolis", b: "Upper Necropolis", kind: "gate" },
	{ a: "House Deneith",  b: "Sorrowdusk Isle",  kind: "sea" },
	{ a: "House Jorasco",  b: "Delera's Graveyard", kind: "road" },
	{ a: "House Kundarak", b: "Black Anvil Forest", kind: "road" },
	{ a: "House Kundarak", b: "The Red Fens",     kind: "road" },
	{ a: "House Kundarak", b: "Ataraxia's Haven", kind: "sea" },
	{ a: "House Cannith",  b: "Cannith Manufactury", kind: "gate" },
	{ a: "Marketplace",    b: "Searing Heights",  kind: "road", curve: 20 },
	{ a: "Marketplace",    b: "Gianthold",        kind: "planar", curve: -38 },
	{ a: "Marketplace",    b: "Restless Isles",   kind: "npc_airship", curve: 38 },
	{ a: "Marketplace",    b: "Reaver's Refuge",  kind: "npc_airship", curve: -16 },
	// Sharn / Khorvaire contiguous bridges, lifts & Morgrave skycoach / elevator links
	{ a: "Sharn", b: "Sharn Cliffside Docks",     kind: "gate" },
	{ a: "Sharn", b: "The Cogs",                  kind: "gate" },
	{ a: "Sharn", b: "Morgrave University",       kind: "gate" },
	{ a: "Sharn", b: "Morgrave Lower Quad",       kind: "gate" },
	{ a: "Morgrave University", b: "Morgrave Lower Quad", kind: "gate" },
	// Gatekeeper's Grove → Oerth planar portals (solid purple)
	{ a: "Gatekeeper's Grove", b: "Keep on the Borderlands",  kind: "planar" },
	{ a: "Gatekeeper's Grove", b: "Temple of Elemental Evil", kind: "planar" },
	{ a: "Gatekeeper's Grove", b: "Saltmarsh",                kind: "planar" },
	// Domains of Dread Mists portals (unified solid purple)
	{ a: "House Jorasco", b: "Barovia",           kind: "planar", curve: -20 },
	{ a: "House Jorasco", b: "Lamordia",          kind: "planar", curve: -74 },
	{ a: "Eveningstar",   b: "Barovia",           kind: "planar", curve: -104 },
	{ a: "Eveningstar",   b: "Lamordia",          kind: "planar", curve: 66 },
	// Unmarked between-planes connections: Portable Hole exit, Rift, Demonweb (verified 1-way in from Spinner's!) & The Hut from Beyond
	{ a: "The Portable Hole",  b: "Marketplace",              kind: "planar", one_Way: true, curve: -70 },
	{ a: "Spinner's Prison",   b: "Eveningstar Cavern",       kind: "planar", curve: -26 },
	{ a: "Spinner's Prison",   b: "The Demonweb",             kind: "planar", one_Way: true },
	{ a: "Eveningstar Cavern", b: "The Demonweb",             kind: "planar" },
	{ a: "Sschindylryn",       b: "The Demonweb",             kind: "planar", curve: 20 },
	{ a: "Harbor",             b: "Hut from Beyond",          kind: "planar", curve: -114 },
	{ a: "Hut from Beyond",    b: "The Feywild",              kind: "planar", curve: 44 },
	{ a: "Hut from Beyond",    b: "Court of the Wild Hunt",   kind: "planar" },
	{ a: "The Feywild",        b: "Court of the Wild Hunt",   kind: "gate" },
	// Forgotten Realms compass hub (incl. verified dual Eveningstar <-> King's Forest gate + 2-way teleporter)
	{ a: "Eveningstar",        b: "The High Road",            kind: "road" },
	{ a: "Eveningstar",        b: "Wheloon",                  kind: "road" },
	{ a: "Eveningstar",        b: "Hall of Heroes (FR)",      kind: "gate" },
	{ a: "Eveningstar",        b: "Storm Horns",              kind: "road" },
	{ a: "Eveningstar",        b: "Thunderholme",             kind: "road" },
	{ a: "Eveningstar",        b: "Myth Drannor",             kind: "road" },
	{ a: "Eveningstar",        b: "The Darklake",             kind: "road", curve: -95 },
	{ a: "Eveningstar",        b: "Eveningstar Cavern",       kind: "gate" },
	{ a: "Eveningstar",        b: "Tethyamar",                kind: "road", curve: 16 },
	{ a: "Eveningstar",        b: "King's Forest",            kind: "road", curve: -18 },
	{ a: "Eveningstar",        b: "King's Forest",            kind: "planar", curve: 18 },
	// Underdark network (King's Forest passage sweeps cleanly outside Eveningstar Cavern)
	{ a: "King's Forest",      b: "The Underdark",            kind: "gate", curve: 148 },
	{ a: "Eveningstar Cavern", b: "The Underdark",            kind: "gate" },
	{ a: "The Underdark",      b: "Sschindylryn",             kind: "gate" },
	{ a: "The Underdark",      b: "The Darklake",             kind: "gate" }
];

// Per-hub Spell / Item Teleport access descriptors (synced 1:1 with TRAVEL_ACCESS_CHECKBOX_MAP & condensed hub IDs)
// Dragonmark of Passage, Belt of Braided Beards & Royal Guard Mask all cast standard Teleport and unify under one Teleport icon.
const DDO_WORLD_ATLAS_STD_TP_MEMBERS = [
	{ key: "teleport_Spell",      label: "Teleport Spell / Scrolls", min_Lvl: 7  },
	{ key: "dragonmark_Passage",  label: "Dragonmark of Passage",    min_Lvl: 1  },
	{ key: "royal_Guard_Mask",    label: "Royal Guard Mask",         min_Lvl: 11 },
	{ key: "belt_Braided_Beards", label: "Belt of Braided Beards",   min_Lvl: 26 }
];
const DDO_WORLD_ATLAS_STD_TP_SOURCES = [
	{
		key: "teleport_Spell",
		any_Of: DDO_WORLD_ATLAS_STD_TP_MEMBERS,
		label: "Teleport",
		short: "Teleport",
		icon: "teleport",
		min_Lvl: 7,
		detail: "Regular Teleport spell / scrolls (ML 7), Dragonmark of Passage (ML 1), Royal Guard Mask (ML 11), or Belt of Braided Beards (ML 26)."
	}
];
const DDO_WORLD_ATLAS_GTP_SOURCE = [
	{ key: "greater_Teleport", label: "Greater Teleport", short: "Greater TP", icon: "greater_tp", min_Lvl: 11, detail: "Greater Teleport spell (Wizard 13 / Sorcerer 14) or scrolls (ML 11+) — Self-Only or full nearby Party Group." }
];

const DDO_WORLD_ATLAS_TP_DEST_NOTES = {
	"Marketplace":           { default: "Lands at the Marketplace Bazaar Tent." },
	"Harbor":                { default: "Lands in Stormreach Harbor." },
	"House Phiarlan":        { default: "Lands by the Phiarlan Archmages." },
	"House Jorasco":         { default: "Lands by the House of Wizardry arcane shop.", mist_Jorasco_Unflagged: "Drops in House Jorasco near the Mists entrance while 'Into the Mists' (Bottle of Mist) or 'The Body Snatchers' (Frozen Bottle of Mist) is still uncompleted this life." },
	"House Kundarak":        { default: "Lands outside the Kundarak Bank." },
	"House Deneith":         { default: "Lands by the Dragontooth Arms shop.", word_Of_Recall: "Lands inside the Temple of the Sovereign Host in House Deneith (0% mishap)." },
	"__Guild_Airship__":     { default: "Summons a temporary 3-minute Guild Airship portal anywhere outside raids (consumable item)." },
	"House Cannith":         { default: "Lands at the House Cannith Crafting Hall." },
	"The Twelve":            { default: "Lands inside the Hall of Planes (Tower of the Twelve)." },
	"Gatekeeper's Grove":    { default: "Lands in the Gatekeeper's Grove." },
	"The Necropolis":        { default: "Lands in Lower Necropolis (near Gavonn Monthip Farshifter to Upper Necropolis)." },
	"Upper Necropolis":      { greater_Teleport: "Lands in Upper Necropolis (Black Mausoleum & Orchard of the Macabre gate)." },
	"Vale of Twilight":      { default: "Lands at the entrance to Meridia (requires completing 'Meridia').", greater_Teleport: "Teleports you & nearby party to Meridia (requires completing 'Meridia')." },
	"The Portable Hole":     { default: "Lands inside The Portable Hole (arcane tavern & scroll hub).", greater_Teleport: "Teleports you & nearby party into The Portable Hole." },
	"Gianthold":             { greater_Teleport: "Teleports you & nearby party to the Ruins of Gianthold camp." },
	"Sands of Menechtarun":  { greater_Teleport: "Teleports you & nearby party to Zawabi's Refuge." },
	"Restless Isles":        { greater_Teleport: "Teleports you & nearby party to The Foothold OR outside The Twilight Forge." },
	"Hall of Heroes":        { default: "Character Select screen travel → Eberron Hall of Heroes (~25s relog)." },
	"Hall of Heroes (FR)":   { default: "Character Select screen travel → Forgotten Realms Hall of Heroes (~25s relog)." },
	"Sharn":                 { default: "Sharn Clifftop Tower District or Drunken Dragon Tavern." },
	"Sharn Cliffside Docks": { default: "Sharn Docks (Lower Docks Boarding Pass option)." },
	"The Cogs":              { default: "Alcorin's Forge — Cogs raid staging area (Too Hot to Handle & Project Nemesis)." },
	"Morgrave University":   { default: "Morgrave University — Upper Commons (Morgrave University Admissions Papers)." },
	"Morgrave Lower Quad":   { default: "Morgrave University — Lower Quad (Morgrave University Admissions Papers)." },
	"Barovia":               { default: "Blood on the Vine Tavern (or House Jorasco mists entrance)." },
	"Lamordia":              { default: "Ludendorf City Hall (or House Jorasco mists entrance)." },
	"The Feywild":           { default: "Wynwood Hall in The Feywild." },
	"Hut from Beyond":       { default: "The Hut from Beyond (Feywild Tuning Fork option)." },
	"Saltmarsh":             { default: "The Snapping Line Inn in Saltmarsh." },
	"Isle of Dread":         { default: "Village of Tanaroa on the Isle of Dread." },
	"Eveningstar":           { default: "Village of Eveningstar in Cormyr." },
	"Myth Drannor":          { default: "Outskirts of Myth Drannor." },
	"The Darklake":          { default: "Gravenhollow Library in The Darklake." }
};

const DDO_WORLD_ATLAS_HUB_TP_SOURCES = {
	"Marketplace":            [{ key: "marketplace_D12", label: "Commemorative Stormreach D12", short: "Mkt D12", icon: "d12", min_Lvl: 1, detail: "Unlimited instant teleport clickie directly to the Stormreach Marketplace Tent." }].concat(DDO_WORLD_ATLAS_STD_TP_SOURCES),
	"Harbor":                 DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"House Phiarlan":         DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"House Jorasco":          DDO_WORLD_ATLAS_STD_TP_SOURCES.concat([{
		key: "mist_Jorasco_Unflagged",
		label: "Mist Bottles (Unflagged → Jorasco)",
		short: "Mist Fallback",
		icon: "mist",
		min_Lvl: 1,
		unflagged_Check: true,
		any_Of: [
			{ key: "bottle_Of_Mist",    label: "Bottle of Mist (before Into the Mists)",           quest: "Into the Mists",      min_Lvl: 1 },
			{ key: "lamordia_Teleport", label: "Frozen Bottle of Mist (before The Body Snatchers)", quest: "The Body Snatchers", min_Lvl: 1 }
		],
		detail: "Before completing 'Into the Mists' or 'The Body Snatchers' this life, Bottle of Mist / Frozen Bottle of Mist drops you straight into House Jorasco near the Mists entrance (works from Level 1!)."
	}]),
	"House Kundarak":         DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"House Deneith":          DDO_WORLD_ATLAS_STD_TP_SOURCES.concat([{
		key: "word_Of_Recall",
		label: "Word of Recall",
		short: "Word of Recall",
		icon: "word_of_recall",
		min_Lvl: 11,
		detail: "Cleric 11+ / Druid 11+ / Favored Soul 12+ spell or ML 11 Scroll — teleports straight to the Temple of the Sovereign Host in House Deneith (0% mishap)."
	}]),
	"__Guild_Airship__":      [{ key: "guild_Airship_Beacon", label: "Guild Airship Beacon (Consumable)", short: "Airship Beacon", icon: "airship_beacon", min_Lvl: 1, detail: "Consumable item — summons a 3-minute Guild Airship portal anywhere outside raids (requires Guild Airship access)." }],
	"House Cannith":          DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"The Twelve":             DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"Gatekeeper's Grove":     DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"The Necropolis":         DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"Upper Necropolis":       DDO_WORLD_ATLAS_GTP_SOURCE,
	"Vale of Twilight":       DDO_WORLD_ATLAS_STD_TP_SOURCES.concat(DDO_WORLD_ATLAS_GTP_SOURCE),
	"The Portable Hole":      DDO_WORLD_ATLAS_STD_TP_SOURCES.concat(DDO_WORLD_ATLAS_GTP_SOURCE),
	"Gianthold":              DDO_WORLD_ATLAS_GTP_SOURCE,
	"Sands of Menechtarun":   DDO_WORLD_ATLAS_GTP_SOURCE,
	"Restless Isles":         DDO_WORLD_ATLAS_GTP_SOURCE,
	"Hall of Heroes":         [{ key: "hall_Of_Heroes_Passport", label: "Hall of Heroes Passport (Char Select)", short: "HoH Passport", icon: "passport",     min_Lvl: 1, detail: "Account Passport / VIP feature activated from the Character Select screen." }],
	"Hall of Heroes (FR)":    [{ key: "hall_Of_Heroes_Passport", label: "Hall of Heroes Passport (Char Select)", short: "HoH Passport", icon: "passport",     min_Lvl: 1, detail: "Account Passport / VIP feature activated from the Character Select screen." }],
	"Sharn":                  [{ key: "sharn_Boarding_Pass",     label: "Boarding Pass: Sharn (Clifftop)",       short: "Sharn Pass",   icon: "sharn",        min_Lvl: 1, detail: "Masterminds of Sharn expansion teleport item (Sharn Clifftop & Drunken Dragon, unlimited use)." }],
	"Sharn Cliffside Docks":  [{ key: "sharn_Boarding_Pass",     label: "Boarding Pass: Sharn (Sharn Docks)",    short: "Sharn Pass",   icon: "sharn",        min_Lvl: 1, detail: "Masterminds of Sharn expansion teleport item — Sharn Docks (Lower Docks) option." }],
	"The Cogs":               [{ key: "sharn_Boarding_Pass",     label: "Boarding Pass: Sharn (Alcorin's Forge)", short: "Sharn Pass",  icon: "sharn",        min_Lvl: 1, detail: "Masterminds of Sharn expansion teleport item — Alcorin's Forge raid staging area in The Cogs." }],
	"Morgrave University":    [{ key: "morgrave_Teleport",       label: "Morgrave Admissions Papers (Upper)",    short: "Morgrave TP",  icon: "morgrave",     min_Lvl: 1, detail: "Vecna Unleashed expansion teleport item — Morgrave University Upper Commons." }],
	"Morgrave Lower Quad":    [{ key: "morgrave_Teleport",       label: "Morgrave Admissions Papers (Lower)",    short: "Morgrave TP",  icon: "morgrave",     min_Lvl: 1, detail: "Vecna Unleashed expansion teleport item — Morgrave University Lower Quad." }],
	"Barovia":                [{ key: "bottle_Of_Mist",          label: "Bottle of Mist",                        short: "Bottle Mist",  icon: "mist",         min_Lvl: 1, detail: "Mists of Ravenloft expansion teleport item (unlimited use)." }],
	"Lamordia":               [{ key: "lamordia_Teleport",       label: "Frozen Bottle of Mist (Lamordia)",      short: "Lamordia TP",  icon: "lamordia",     min_Lvl: 1, detail: "The Chill of Ravenloft expansion teleport item (unlimited use)." }],
	"The Feywild":            [{ key: "feywild_Tuning_Fork",     label: "Feywild Tuning Fork",                   short: "Tuning Fork",  icon: "feywild",      min_Lvl: 1, detail: "Fables of the Feywild expansion teleport item (Wynwood Hall)." }],
	"Hut from Beyond":        [{ key: "feywild_Tuning_Fork",     label: "Feywild Tuning Fork (Hut from Beyond)", short: "Tuning Fork",  icon: "feywild",      min_Lvl: 1, detail: "Fables of the Feywild expansion teleport item — Hut from Beyond option." }],
	"Saltmarsh":              [{ key: "saltmarsh_Teleport",      label: "Saltmarsh Compass",                     short: "Saltmarsh",    icon: "saltmarsh",    min_Lvl: 1, detail: "Sinister Secret of Saltmarsh expansion teleport item (unlimited use)." }],
	"Isle of Dread":          [{ key: "isle_Of_Dread_Teleport",  label: "Isle of Dread Treasure Map",            short: "Dread TP",     icon: "dread",        min_Lvl: 1, detail: "Isle of Dread expansion teleport item (Village of Tanaroa)." }],
	"Eveningstar":            [{ key: "key_Eveningstar",         label: "Key to the City - Eveningstar",         short: "Est. Key",     icon: "key",          min_Lvl: 1, detail: "Eveningstar teleport item (Menace of the Underdark / Eveningstar favor)." }],
	"Myth Drannor":           [{ key: "myth_Drannor_Teleport",   label: "Book of Legends: Myth Drannor",         short: "Myth TP",      icon: "myth_drannor", min_Lvl: 1, detail: "Magic of Myth Drannor expansion teleport item (unlimited use)." }],
	"The Darklake":           [{ key: "darklake_Teleport",       label: "Chaos Stained Ritual Tome (Darklake)",  short: "Darklake TP",  icon: "darklake",     min_Lvl: 1, detail: "Gravenhollow / Darklake expansion teleport item (unlimited use)." }]
};

function get_World_Atlas_Hub_TP_Status(node_ID, eff_Cfg, raw_Cfg, group_Only = false)
{
	const all_Srcs = DDO_WORLD_ATLAS_HUB_TP_SOURCES[node_ID];
	if(!Array.isArray(all_Srcs) || all_Srcs.length === 0) { return null; }
	const srcs = group_Only ? all_Srcs.filter(s => s.key === "greater_Teleport") : all_Srcs;
	if(srcs.length === 0) { return null; }
	const eff = eff_Cfg || (typeof DDO_TRAVEL_ACCESS_DEFAULTS !== "undefined" ? DDO_TRAVEL_ACCESS_DEFAULTS : {});
	const raw = raw_Cfg || eff;
	const dest_Map = DDO_WORLD_ATLAS_TP_DEST_NOTES[node_ID] || {};
	const avail = [];
	const lvl_Locked = [];
	const unowned = [];
	const entries = [];
	for(let i = 0; i < srcs.length; i++)
	{
		const s = srcs[i];
		let st_Str = "unowned";
		let eff_Min_Lvl = s.min_Lvl || 1;
		let via_Labels = [];
		if(Array.isArray(s.any_Of) && s.any_Of.length > 0)
		{
			const is_Done_Q = (q) => (q && typeof is_Quest_Completed_This_Life_By_Name === "function" ? is_Quest_Completed_This_Life_By_Name(q) : false);
			const active_Members = s.unflagged_Check ? s.any_Of.filter(m => !is_Done_Q(m.quest)) : s.any_Of;
			if(s.unflagged_Check && active_Members.length === 0)
			{
				// Both intro quests are already completed this life — unflagged House Jorasco fallback no longer applies!
				continue;
			}
			const avail_Via = active_Members.filter(m => Boolean(eff[m.key]));
			const locked_Via = active_Members.filter(m => !eff[m.key] && Boolean(raw[m.key]));
			if(avail_Via.length > 0)
			{
				st_Str = "available";
				via_Labels = avail_Via.map(m => m.label);
			}
			else if(locked_Via.length > 0)
			{
				st_Str = "level_locked";
				eff_Min_Lvl = Math.min.apply(null, locked_Via.map(m => m.min_Lvl || 1));
				via_Labels = locked_Via.map(m => m.label + " (L" + (m.min_Lvl || 1) + "+)");
			}
		}
		else
		{
			if(eff[s.key]) { st_Str = "available"; }
			else if(raw[s.key]) { st_Str = "level_locked"; }
		}
		const ent = Object.assign({}, s, {
			min_Lvl: eff_Min_Lvl,
			status: st_Str,
			via_Labels: via_Labels,
			dest_Note: dest_Map[s.key] || dest_Map.default || ""
		});
		if(st_Str === "available") { avail.push(ent); }
		else if(st_Str === "level_locked") { lvl_Locked.push(ent); }
		else { unowned.push(ent); }
		entries.push(ent);
	}
	let status = "unowned";
	let primary = unowned[0] || srcs[0];
	if(avail.length > 0) { status = "available"; primary = avail[0]; }
	else if(lvl_Locked.length > 0) { status = "level_locked"; primary = lvl_Locked[0]; }
	return {
		status: status,
		primary: primary,
		available: avail,
		level_Locked: lvl_Locked,
		unowned: unowned,
		all: srcs,
		entries: entries
	};
}

function get_World_Atlas_Airship_Member_Status(mem_Obj, eff_Cfg)
{
	const eff = eff_Cfg || (typeof DDO_TRAVEL_ACCESS_DEFAULTS !== "undefined" ? DDO_TRAVEL_ACCESS_DEFAULTS : {});
	if(!mem_Obj) { return { available: false, via: "", missing_Reason: "Not connected to Guild Airship." }; }
	if(!eff.guild_Airship)
	{
		return { available: false, via: "", missing_Reason: "Guild Airship is disabled in Travel Access options." };
	}
	const req = mem_Obj.req || "base";
	if(req === "base")
	{
		return {
			available: true,
			via: mem_Obj.role === "board_only" ? "Direct Airship Boarding Exit" : (mem_Obj.role === "ship" ? "Guild Airship" : "Airship Captain (Built-In)"),
			missing_Reason: ""
		};
	}
	if(req === "navigator")
	{
		if(eff.guild_Airship_Farshifter) { return { available: true, via: "Farshifter's Chamber (GL 11)", missing_Reason: "" }; }
		if(eff.guild_Airship_Navigator) { return { available: true, via: "Cargo Hold Navigator Crew", missing_Reason: "" }; }
		return { available: false, via: "", missing_Reason: "Requires Farshifter's Chamber (GL 11 Hold Amenity, no Explorer prereq) or legacy Cargo Hold Navigator crew." };
	}
	if(req === "planar")
	{
		if(eff.guild_Airship_Farshifter) { return { available: true, via: "Farshifter's Chamber (GL 11)", missing_Reason: "" }; }
		if(eff.guild_Airship_Navigator && eff.guild_Airship_Planescaller) { return { available: true, via: "Navigator + Twelve Planescaller Crew", missing_Reason: "" }; }
		if(eff.guild_Airship_Navigator) { return { available: false, via: "", missing_Reason: "Requires Twelve Planescaller crew (for interplanar travel to Shavarath) or Farshifter's Chamber (GL 11)." }; }
		return { available: false, via: "", missing_Reason: "Requires Farshifter's Chamber (GL 11 Hold Amenity) or legacy Navigator + Twelve Planescaller crew." };
	}
	if(req === "airship_tp")
	{
		if(eff.guild_Airship_Teleporter) { return { available: true, via: "Airship Stormreach Teleporter", missing_Reason: "" }; }
		return { available: false, via: "", missing_Reason: "Requires Airship Stormreach Teleporter amenity (Farshifter's Chamber / Cargo Hold)." };
	}
	return { available: true, via: "Guild Airship", missing_Reason: "" };
}

// Clean Teleport & Colored NPC Transportation Networks (100% aligned to the 66 Condensed Hubs):
const DDO_WORLD_ATLAS_NETWORKS = [
	{
		key: "teleporter",
		label: "Stormreach Teleporter",
		short: "Stormreach Teleporter",
		color: "#38bdf8",
		kind: "teleporter",
		desc: "In-game Stormreach Teleporter network (includes Inspired Quarter, not The Twelve): Purple Outward Arrows = Outbound-Only (Guild Airship amenity); Cyan Inward Arrows = Inbound-Only; Alternating Purple/Cyan = 2-Way Teleporter hubs (including Marketplace).",
		hub_Origin: "Marketplace",
		members: [
			{ id: "__Guild_Airship__",  one_Way: true,  role: "outbound", req: "airship_tp", note: "1-way outbound via Guild Airship Stormreach Teleporter amenity (cannot teleport back to Airship)" },
			{ id: "Marketplace",        one_Way: false, role: "both",     note: "2-way at Marketplace North (+ 1-way arrival at South Harbor Gate)" },
			{ id: "House Phiarlan",     one_Way: false, role: "both",     note: "2-way Stormreach Teleporter" },
			{ id: "House Jorasco",      one_Way: false, role: "both",     note: "2-way Stormreach Teleporter" },
			{ id: "House Kundarak",     one_Way: false, role: "both",     note: "2-way Stormreach Teleporter" },
			{ id: "House Deneith",      one_Way: false, role: "both",     note: "2-way Stormreach Teleporter" },
			{ id: "House Cannith",      one_Way: false, role: "both",     note: "2-way Stormreach Teleporter" },
			{ id: "Inspired Quarter",   one_Way: false, role: "both",     note: "2-way Stormreach Teleporter (dockside)" },
			{ id: "Hall of Heroes",     one_Way: false, role: "both",     note: "2-way Stormreach Teleporter (ground & upper floor)" },
			{ id: "Gatekeeper's Grove", one_Way: false, role: "both",     note: "2-way Stormreach Teleporter" }
		]
	},
	{
		key: "airship",
		label: "Guild Airship",
		short: "Guild Airship",
		color: "#f59e0b",
		kind: "airship",
		no_Arcs: true,
		desc: "Guild Airship network: Glowing Orange Aura = Guild Airship; Blue Outward Arrows = Pick-Up / Board Only; Orange Inward Arrows = Eberron Drop-Off Only; Purple Inward Arrows = Amrath Planar Drop-Off; Alternating Blue/Orange = 2-Way Airship Spire Tower; Red Dashed Aura/Arrows = Unavailable.",
		hub_Origin: "__Guild_Airship__",
		members: [
			{ id: "__Guild_Airship__",    one_Way: false, role: "ship",      req: "base", note: "Guild Airship Captain & Cargo Deck (toggle Farshifter's Chamber, Navigator, Planescaller & Teleporter below)" },
			{ id: "Harbor",               one_Way: false, role: "tower",     req: "base", note: "Airship Spire Tower — Captain (built-in, board & land)" },
			{ id: "Marketplace",          one_Way: false, role: "tower",     req: "base", note: "Airship Spire Tower — Captain (built-in, board & land)" },
			{ id: "House Phiarlan",       one_Way: false, role: "tower",     req: "base", note: "Airship Spire Tower — Captain (built-in, board & land)" },
			{ id: "House Jorasco",        one_Way: false, role: "tower",     req: "base", note: "Airship Spire Tower — Captain (built-in, board & land)" },
			{ id: "House Kundarak",       one_Way: false, role: "tower",     req: "base", note: "Airship Spire Tower — Captain (built-in, board & land)" },
			{ id: "House Deneith",        one_Way: false, role: "tower",     req: "base", note: "Airship Spire Tower — Captain (built-in, board & land)" },
			{ id: "The Twelve",           one_Way: false, role: "tower",     req: "base", note: "Airship Spire Tower — Captain (built-in, board & land)" },
			{ id: "Gatekeeper's Grove",   one_Way: false, role: "tower",     req: "base", note: "Airship Spire Tower — Captain (built-in, board & land)" },
			{ id: "Hall of Heroes",       one_Way: false, role: "tower",     req: "base", note: "Airship Spire Tower on Upper Floor — Captain (built-in, board & land)" },
			{ id: "Sharn",                one_Way: false, role: "tower",     req: "base", note: "Airship Spire Tower in Clifftop — Captain (built-in, board & land)" },
			{ id: "Three-Barrel Cove",    one_Way: false, role: "tower",     req: "base", note: "Airship Spire Tower in Barrel's Bottom — Captain (built-in, board & land)" },
			// Boarding-only Airship portals, NPCs & exit doors (built-in direct travel to Guild Airship; no Captain drop-off)
			{ id: "Morgrave University",     one_Way: false, role: "board_only", req: "base", note: "Boarding-only Airship Access door in Upper Commons (Captain drops at Sharn Clifftop; Lower Quad has no Airship door)" },
			{ id: "Keep on the Borderlands", one_Way: false, role: "board_only", req: "base", note: "Boarding-only Airship exit via Portal of Return (no Captain drop-off)" },
			{ id: "Eveningstar Cavern",      one_Way: false, role: "board_only", req: "base", note: "Boarding-only Airship exit via Eberron & Demonweb portal (no Captain drop-off)" },
			{ id: "Barovia",                 one_Way: false, role: "board_only", req: "base", note: "Boarding-only Airship exit via Blood on the Vine & Blue Water Inn exit doors (no Captain drop-off)" },
			{ id: "The Feywild",             one_Way: false, role: "board_only", req: "base", note: "Boarding-only Airship exit via Aqal the Wanderer (Genie NPC in Wynwood Hall — no Captain drop-off)" },
			{ id: "Saltmarsh",               one_Way: false, role: "board_only", req: "base", note: "Boarding-only Airship exit via Portal to Eberron in The Snapping Line Inn (no Captain drop-off)" },
			{ id: "Isle of Dread",           one_Way: false, role: "board_only", req: "base", note: "Boarding-only Airship exit via Village of Tanaroa Exit portal (no Captain drop-off)" },
			{ id: "Lamordia",                one_Way: false, role: "board_only", req: "base", note: "Boarding-only Airship exit via Ludendorf City Hall Exit door (no Captain drop-off)" },
			// One-way Airship outer drop-off destinations (Farshifter's Chamber Hold Amenity OR Cargo Hold Navigator crew; Amrath also needs Twelve Planescaller if using Navigator)
			{ id: "Gianthold",            one_Way: true,  role: "dropoff", req: "navigator", pack_Icon: "crag",      note: "1-way outer drop-off to Ruins of Gianthold (Farshifter's Chamber or Navigator crew — no boarding tower)" },
			{ id: "Sands of Menechtarun", one_Way: true,  role: "dropoff", req: "navigator", pack_Icon: "pyramid",   note: "1-way outer drop-off to Zawabi's Refuge (Farshifter's Chamber or Navigator crew — no boarding tower)" },
			{ id: "Upper Necropolis",     one_Way: true,  role: "dropoff", req: "navigator", pack_Icon: "crypt",     note: "1-way outer drop-off to Upper Necropolis / Orchard of the Macabre (Farshifter's Chamber or Navigator crew)" },
			{ id: "Vale of Twilight",     one_Way: true,  role: "dropoff", req: "navigator", pack_Icon: "portal",    note: "1-way outer drop-off to Meridia (Farshifter's Chamber or Navigator crew — no boarding tower)" },
			{ id: "Restless Isles",       one_Way: true,  role: "dropoff", req: "navigator", pack_Icon: "ship",      note: "1-way outer drop-off to The Foothold / Soaring Otyugh (Farshifter's Chamber or Navigator crew)" },
			{ id: "Reaver's Refuge",      one_Way: true,  role: "dropoff", req: "navigator", pack_Icon: "crag",      note: "1-way outer drop-off to Siber Atoll / Reaver's Refuge (Farshifter's Chamber or Navigator crew)" },
			{ id: "Shavarath (Amrath)",   one_Way: true,  role: "dropoff", req: "planar",    pack_Icon: "shavarath", note: "1-way interplanar drop-off to Amrath (Farshifter's Chamber, OR Navigator + Twelve Planescaller crew)" }
		]
	},
	{
		key: "spell_tp",
		label: "Personal Teleportation",
		short: "Personal Teleportation",
		color: "#8b5cf6",
		kind: "spell_tp",
		desc: "All direct personal teleports color-coded by method: Light Purple = Teleport, Dark Purple = Greater Teleport, Rose = Expansion Items, Green = Hall of Heroes Passport, Cyan = D12 & Eveningstar Key, Silver = Word of Recall, Orange = Airship Beacon. Glowing color-matched aura & inward arrows = Ready; Amber Dashed = Level-Locked; Red Dashed = Unavailable.",
		hub_Origin: "Marketplace",
		members: [
			{ id: "__Guild_Airship__",      one_Way: false, note: "Guild Airship Beacon (consumable — summons 3-min Guild Airship portal anywhere outside raids)" },
			{ id: "Harbor",                 one_Way: false, note: "Teleport / Mask / Belt / Dragonmark" },
			{ id: "Marketplace",            one_Way: false, note: "D12 / Teleport / Mask / Belt / Dragonmark" },
			{ id: "House Phiarlan",         one_Way: false, note: "Teleport / Mask / Belt / Dragonmark" },
			{ id: "House Jorasco",          one_Way: false, note: "Teleport / Mask / Belt / Dragonmark (+ L1 Bottle of Mist / Frozen Bottle fallback before Into the Mists / Body Snatchers)" },
			{ id: "House Kundarak",         one_Way: false, note: "Teleport / Mask / Belt / Dragonmark" },
			{ id: "House Deneith",          one_Way: false, note: "Teleport / Mask / Belt / Dragonmark / Word of Recall (L11+ → Temple of the Sovereign Host)" },
			{ id: "House Cannith",          one_Way: false, note: "Teleport / Mask / Belt / Dragonmark" },
			{ id: "The Twelve",             one_Way: false, note: "Teleport / Mask / Belt / Dragonmark" },
			{ id: "Gatekeeper's Grove",     one_Way: false, note: "Teleport / Mask / Belt / Dragonmark" },
			{ id: "The Necropolis",         one_Way: false, note: "Teleport / Mask / Belt / Dragonmark → Lower Necropolis" },
			{ id: "Upper Necropolis",       one_Way: false, note: "Greater Teleport (Self or Group, L11+) → Upper Necropolis & Orchard of the Macabre" },
			{ id: "Vale of Twilight",       one_Way: false, note: "Teleport / Greater Teleport (Self or Group) → Meridia (after unlock)" },
			{ id: "The Portable Hole",      one_Way: false, note: "Teleport / Greater Teleport (Self or Group) / Mask / Belt / Dragonmark" },
			{ id: "Gianthold",              one_Way: false, note: "Greater Teleport (Self or Group, L11+)" },
			{ id: "Sands of Menechtarun",   one_Way: false, note: "Greater Teleport (Self or Group — Zawabi's Refuge, L11+)" },
			{ id: "Restless Isles",         one_Way: false, note: "Greater Teleport (Self or Group — The Foothold & The Twilight Forge, L11+)" },
			{ id: "Hall of Heroes",         one_Way: false, note: "Hall of Heroes Passport / VIP (Char Select → Eberron, ~25s relog)" },
			{ id: "Hall of Heroes (FR)",    one_Way: false, note: "Hall of Heroes Passport / VIP (Char Select → Forgotten Realms, ~25s relog)" },
			{ id: "Sharn",                  one_Way: false, note: "Sharn Boarding Pass (Sharn Clifftop & Drunken Dragon Tavern)" },
			{ id: "Sharn Cliffside Docks",  one_Way: false, note: "Sharn Boarding Pass (Sharn Docks)" },
			{ id: "The Cogs",               one_Way: false, note: "Sharn Boarding Pass (Alcorin's Forge — Cogs raid staging area)" },
			{ id: "Morgrave University",    one_Way: false, note: "Morgrave University Admissions Papers (Upper Commons)" },
			{ id: "Morgrave Lower Quad",    one_Way: false, note: "Morgrave University Admissions Papers (Lower Quad)" },
			{ id: "Barovia",                one_Way: false, note: "Bottle of Mist (Blood on the Vine Tavern)" },
			{ id: "Lamordia",               one_Way: false, note: "Lamordia Teleport (Ludendorf City Hall)" },
			{ id: "The Feywild",            one_Way: false, note: "Feywild Tuning Fork (Wynwood Hall)" },
			{ id: "Hut from Beyond",        one_Way: false, note: "Feywild Tuning Fork (The Hut from Beyond)" },
			{ id: "Saltmarsh",              one_Way: false, note: "Saltmarsh Compass (The Snapping Line Inn)" },
			{ id: "Isle of Dread",          one_Way: false, note: "Isle of Dread Teleport (Village of Tanaroa)" },
			{ id: "Eveningstar",            one_Way: false, note: "Key to Eveningstar" },
			{ id: "Myth Drannor",           one_Way: false, note: "Myth Drannor Teleport (Outskirts of Myth Drannor)" },
			{ id: "The Darklake",           one_Way: false, note: "Darklake Teleport (Gravenhollow Library)" }
		]
	},
	{
		key: "group_tp",
		label: "Group Teleportation",
		short: "Group Teleportation",
		color: "#8b5cf6",
		kind: "group_tp",
		desc: "Greater Teleport group destinations only (subset of Personal Teleportation — teleports you and nearby party members). Deep Dark Purple Aura & Inward Arrows = Ready; Amber Dashed = Level-Locked; Red Dashed = Unavailable.",
		hub_Origin: "The Portable Hole",
		members: [
			{ id: "Gianthold",              one_Way: false, note: "Greater Teleport (Group — Gianthold, L11+)" },
			{ id: "Sands of Menechtarun",   one_Way: false, note: "Greater Teleport (Group — Zawabi's Refuge, L11+)" },
			{ id: "Restless Isles",         one_Way: false, note: "Greater Teleport (Group — The Foothold & The Twilight Forge, L11+)" },
			{ id: "Upper Necropolis",       one_Way: false, note: "Greater Teleport (Group — Upper Necropolis & Orchard gate, L11+)" },
			{ id: "Vale of Twilight",       one_Way: false, note: "Greater Teleport (Group — Meridia, after unlock, L11+)" },
			{ id: "The Portable Hole",      one_Way: false, note: "Greater Teleport (Group — The Portable Hole, L11+)" }
		]
	},
	{
		key: "hidden_shortcuts",
		label: "Shortcuts & Secondary Connections",
		short: "Shortcuts",
		color: "#9333ea",
		kind: "hidden",
		desc: "Lesser-known, alternate & 1-way cross-hub shortcuts colored by travel type: Purple = Teleport / Portal (Gatekeeper's Grove Codex War & realm links, Borderlands, Feywild → Harbor, Meridia → Twelve, Deneith ↔ Searing Heights, HoH Upper Floor exits, Eveningstar Cavern ↔ Sschindylryn); Tropical Blue = Sea Port Agents (Deneith/Kundarak → 3BC & Ataraxia, Harbor ↔ Ataraxia, 3BC ↔ Ataraxia); White = NPC Airships (Marketplace ↔ Zawabi's, Harbor ↔ Sharn Clifftop).",
		links: [
			{ a: "Gatekeeper's Grove",  b: "Harbor",             one_Way: false, mode: "teleport" },
			{ a: "Gatekeeper's Grove",  b: "House Cannith",      one_Way: false, mode: "teleport" },
			{ a: "Gatekeeper's Grove",  b: "The Twelve",         one_Way: false, mode: "teleport" },
			{ a: "Gatekeeper's Grove",  b: "Wheloon",            one_Way: false, mode: "teleport" },
			{ a: "Gatekeeper's Grove",  b: "Myth Drannor",       one_Way: false, mode: "teleport" },
			{ a: "Gatekeeper's Grove",  b: "The Darklake",       one_Way: false, mode: "teleport" },
			{ a: "Gatekeeper's Grove",  b: "Eveningstar",        one_Way: true,  mode: "teleport" },
			{ a: "Eveningstar Cavern",  b: "Gatekeeper's Grove", one_Way: true,  mode: "teleport" },
			{ a: "Eveningstar Cavern",  b: "Sschindylryn",       one_Way: false, mode: "teleport" },
			{ a: "Korthos",             b: "Keep on the Borderlands", one_Way: false, mode: "teleport" },
			{ a: "Keep on the Borderlands", b: "Harbor",         one_Way: true,  mode: "teleport" },
			{ a: "The Feywild",         b: "Harbor",             one_Way: true,  mode: "teleport" },
			{ a: "Vale of Twilight",    b: "The Twelve",         one_Way: true,  mode: "teleport" },
			{ a: "Marketplace",         b: "Sands of Menechtarun", one_Way: false, mode: "npc_airship" },
			{ a: "Harbor",              b: "Sharn",              one_Way: true,  mode: "npc_airship" },
			{ a: "House Deneith",       b: "Searing Heights",    one_Way: false, mode: "teleport" },
			{ a: "House Deneith",       b: "Three-Barrel Cove",  one_Way: false, mode: "sea" },
			{ a: "House Deneith",       b: "Ataraxia's Haven",   one_Way: true,  mode: "sea" },
			{ a: "House Kundarak",      b: "Three-Barrel Cove",  one_Way: true,  mode: "sea" },
			{ a: "Three-Barrel Cove",   b: "Ataraxia's Haven",   one_Way: false, mode: "sea" },
			{ a: "Harbor",              b: "Ataraxia's Haven",   one_Way: false, mode: "sea" },
			{ a: "Hall of Heroes",      b: "Harbor",             one_Way: true,  mode: "teleport" },
			{ a: "Hall of Heroes",      b: "House Jorasco",      one_Way: true,  mode: "teleport" }
		],
		members: [
			{ id: "Gatekeeper's Grove",  one_Way: false, note: "2-way Codex War & Gatekeeper teleports ↔ Harbor (Mogar Drim), Cannith (Belmont), Twelve (Genna/Norogorn), Wheloon, Myth Drannor & Gravenhollow; 1-way → Eveningstar; 1-way inbound from Eveningstar Cavern" },
			{ id: "Harbor",              one_Way: false, note: "2-way Codex War ↔ Grove (Mogar Drim) & ↔ Ataraxia's Haven (Nadine Shipton); 1-way NPC Airship → Sharn Clifftop (Alban Dranmore); 1-way arrivals from HoH Upper Floor (incl. Smuggler's Rest), Borderlands Portal of Return & Feywild (Aqal)" },
			{ id: "Korthos",             one_Way: false, note: "2-way ↔ Keep on the Borderlands (Kregan the Gatekeeper ↔ Borderlands Portal of Return)" },
			{ id: "Keep on the Borderlands", one_Way: false, note: "Portal of Return: 2-way ↔ Korthos Village, 1-way → Stormreach Harbor, plus boarding-only exit → Guild Airship" },
			{ id: "The Feywild",         one_Way: false, note: "Aqal the Wanderer (Wynwood Hall): 1-way → Stormreach Harbor & boarding-only exit → Guild Airship" },
			{ id: "Eveningstar Cavern",  one_Way: false, note: "Eberron & Demonweb portal: 1-way → Gatekeeper's Grove & boarding-only exit → Guild Airship; plus 2-way portal ↔ Sschindylryn" },
			{ id: "Sschindylryn",        one_Way: false, note: "2-way shortcut portal ↔ Eveningstar Cavern (once unlocked)" },
			{ id: "House Cannith",       one_Way: false, note: "2-way Codex War teleport ↔ Gatekeeper's Grove (Belmont d'Cannith ↔ Surna Garnok)" },
			{ id: "The Twelve",          one_Way: false, note: "2-way ↔ Gatekeeper's Grove (Norogorn Thaq & Genna Tesamarides); 1-way inbound Farshifter from Meridia (Bazbeaux)" },
			{ id: "Vale of Twilight",    one_Way: false, note: "1-way Farshifter return from Meridia → The Twelve (Bazbeaux)" },
			{ id: "Marketplace",         one_Way: false, note: "2-way NPC Airship passage ↔ Zawabi's Refuge (Kupper-Nickel / Sailor Quilli)" },
			{ id: "Sands of Menechtarun",one_Way: false, note: "2-way NPC Airship passage from Zawabi's Refuge ↔ Marketplace (Sailor Quilli / Kupper-Nickel; primary overland Caravan is via House Phiarlan)" },
			{ id: "Sharn",               one_Way: true,  note: "1-way arrival from Stormreach Harbor via Clifftop elevator (Captain Alban Dranmore); return to Harbor via Sharn Cliffside Docks, Airship, or Teleport" },
			{ id: "House Deneith",       one_Way: false, note: "2-way teleport ↔ Searing Heights (Vyra d'Deneith, returns at Marketplace gate) & 2-way sea ↔ Three-Barrel Cove (Evi Joss ↔ 3BC Port Agent); 1-way Port Agent → Ataraxia's Haven" },
			{ id: "Searing Heights",     one_Way: false, note: "2-way teleport ↔ House Deneith via Vyra d'Deneith (lands at Deneith's Marketplace gate)" },
			{ id: "House Kundarak",      one_Way: false, note: "1-way Port Agent → Barrel's Bottom (Mevrin Undertow; primary 2-way link is Ataraxia's Haven)" },
			{ id: "Ataraxia's Haven",    one_Way: false, note: "2-way ↔ Harbor (Nadine Shipton ↔ Marl Murkdelver) & ↔ Barrel's Bottom; 1-way inbound from House Deneith (Evi Joss)" },
			{ id: "Three-Barrel Cove",   one_Way: false, note: "2-way ↔ Ataraxia's Haven & ↔ House Deneith (Port Agent return ship); 1-way arrival from House Kundarak (Mevrin)" },
			{ id: "Hall of Heroes",      one_Way: false, note: "Upper Floor 1-way exit portals → Harbor (+ Smuggler's Rest) & House Jorasco" },
			{ id: "House Jorasco",       one_Way: true,  note: "1-way arrival from Hall of Heroes Upper Floor" },
			{ id: "Wheloon",             one_Way: false, note: "2-way Gatekeeper portal at Wheloon Docks ↔ Gatekeeper's Grove" },
			{ id: "Eveningstar",         one_Way: true,  note: "1-way Gatekeeper arrival from Grove (Milus Sherton ↔ King's Forest Outpost shown directly on main map)" },
			{ id: "Myth Drannor",        one_Way: false, note: "2-way Gatekeeper portal ↔ Gatekeeper's Grove" },
			{ id: "The Darklake",        one_Way: false, note: "2-way Gatekeeper portal at Gravenhollow ↔ Gatekeeper's Grove" }
		]
	}
];

const DDO_WORLD_ATLAS_NETWORK_BY_KEY = new Map(DDO_WORLD_ATLAS_NETWORKS.map(net => [net.key, net]));

// Precompute 1-hop adjacency sets for main connections & hidden connections (ignoring Teleporter, Airship & Spell/Item TP!)
const DDO_WORLD_ATLAS_MAIN_ADJ = new Map();
const DDO_WORLD_ATLAS_MAIN_DIR_ADJ = new Map();
const DDO_WORLD_ATLAS_HIDDEN_ADJ = new Map();
(function build_World_Atlas_Adjacency_Maps()
{
	const add_Undir = (mp, u, v) =>
	{
		if(!u || !v || u === v) { return; }
		if(!mp.has(u)) { mp.set(u, new Set()); }
		if(!mp.has(v)) { mp.set(v, new Set()); }
		mp.get(u).add(v);
		mp.get(v).add(u);
	};
	const add_Dir = (mp, u, v) =>
	{
		if(!u || !v || u === v) { return; }
		if(!mp.has(u)) { mp.set(u, new Set()); }
		mp.get(u).add(v);
	};
	for(let i = 0; i < DDO_WORLD_ATLAS_PHYSICAL_EDGES.length; i++)
	{
		const e = DDO_WORLD_ATLAS_PHYSICAL_EDGES[i];
		add_Undir(DDO_WORLD_ATLAS_MAIN_ADJ, e.a, e.b);
		add_Dir(DDO_WORLD_ATLAS_MAIN_DIR_ADJ, e.a, e.b);
		if(!e.one_Way) { add_Dir(DDO_WORLD_ATLAS_MAIN_DIR_ADJ, e.b, e.a); }
	}
	const hid = DDO_WORLD_ATLAS_NETWORK_BY_KEY.get("hidden_shortcuts");
	if(hid && Array.isArray(hid.links))
	{
		for(let i = 0; i < hid.links.length; i++)
		{
			add_Undir(DDO_WORLD_ATLAS_HIDDEN_ADJ, hid.links[i].a, hid.links[i].b);
		}
	}
})();

// Precompute BFS Distance-Based Node Sizes (Main Connections only — NO shortcuts!):
//   - Eberron: Marketplace = Source (Tier 0, 30.5px); Tier 1 (25.5px); Tier 2 (21.2px); Tier 3+ capped (17.5px).
//   - Continent / Plane transitions into a non-source plane grant a +1 size boost (capped at Tier 0).
const DDO_WORLD_ATLAS_TIER_RADII = [30.5, 25.5, 21.2, 17.5];
const DDO_WORLD_ATLAS_DISTANCE_MAP = new Map();
(function build_World_Atlas_Distance_Sizes()
{
	const run_Region_BFS = (source_ID, allowed_Regions, allow_Plane_Boost = true) =>
	{
		const reg_Set = new Set(allowed_Regions);
		const src_Node = DDO_WORLD_ATLAS_NODE_BY_ID.get(source_ID);
		const src_Plane = src_Node ? src_Node.plane : "";
		const dist = new Map();
		const q = [];
		dist.set(source_ID, { raw: 0, eff: 0, source: source_ID, plane_Bumped: false });
		q.push(source_ID);
		while(q.length > 0)
		{
			let best_Idx = 0;
			let best_Eff = dist.get(q[0]).eff;
			for(let i = 1; i < q.length; i++)
			{
				const e = dist.get(q[i]).eff;
				if(e < best_Eff) { best_Eff = e; best_Idx = i; }
			}
			const u = q.splice(best_Idx, 1)[0];
			const du = dist.get(u);
			const nu = DDO_WORLD_ATLAS_NODE_BY_ID.get(u);
			const nbrs = DDO_WORLD_ATLAS_MAIN_DIR_ADJ.get(u);
			if(!nu || !nbrs) { continue; }
			nbrs.forEach(v =>
			{
				const nv = DDO_WORLD_ATLAS_NODE_BY_ID.get(v);
				if(!nv || !reg_Set.has(nv.region)) { return; }
				const is_Plane_Cross = Boolean(allow_Plane_Boost && nu.plane && nv.plane && nu.plane !== nv.plane && nv.plane !== src_Plane);
				const next_Raw = du.raw + 1;
				const normal_Next = Math.min(3, du.eff + 1);
				const next_Eff = is_Plane_Cross ? Math.max(0, normal_Next - 1) : normal_Next;
				const prev = dist.get(v);
				if(!prev || next_Eff < prev.eff || (next_Eff === prev.eff && next_Raw < prev.raw))
				{
					dist.set(v, { raw: next_Raw, eff: next_Eff, source: source_ID, plane_Bumped: is_Plane_Cross });
					q.push(v);
				}
			});
		}
		return dist;
	};

	// 1. Eberron (+ Hut from Beyond in the open between-planes space) measured strictly from Marketplace
	const eb_Dist = run_Region_BFS("Marketplace", ["eberron", "abyss"], true);
	eb_Dist.forEach((v, k) => { if(k !== "The Demonweb") { DDO_WORLD_ATLAS_DISTANCE_MAP.set(k, v); } });

	// 2. Upgrade Gatekeeper's Grove to Source (Tier 0) ONLY for itself & Oerth
	DDO_WORLD_ATLAS_DISTANCE_MAP.set("Gatekeeper's Grove", { raw: 0, eff: 0, source: "Gatekeeper's Grove", plane_Bumped: false });
	const oe_Dist = run_Region_BFS("Gatekeeper's Grove", ["oerth"], false);
	oe_Dist.forEach((v, k) => { if(k !== "Gatekeeper's Grove") { DDO_WORLD_ATLAS_DISTANCE_MAP.set(k, v); } });

	// 3. The Feywild measured from The Feywild (Wynwood Hall) = Source (Tier 0)
	const fe_Dist = run_Region_BFS("The Feywild", ["feywild"], true);
	fe_Dist.forEach((v, k) => DDO_WORLD_ATLAS_DISTANCE_MAP.set(k, v));

	// 4. Forgotten Realms + Domains of Dread + The Demonweb measured from Eveningstar = Source (Tier 0)
	const fr_Dist = run_Region_BFS("Eveningstar", ["realms", "dread", "abyss"], true);
	fr_Dist.forEach((v, k) => { if(k !== "Hut from Beyond") { DDO_WORLD_ATLAS_DISTANCE_MAP.set(k, v); } });

	// 5. Special floating / non-physical hubs (Guild Airship & Teleport-only Portable Hole)
	DDO_WORLD_ATLAS_DISTANCE_MAP.set("__Guild_Airship__", { raw: 1, eff: 1, source: "Marketplace", plane_Bumped: false });
	DDO_WORLD_ATLAS_DISTANCE_MAP.set("The Portable Hole", { raw: 2, eff: 2, source: "Marketplace", plane_Bumped: false });

	for(let i = 0; i < DDO_WORLD_ATLAS_NODES.length; i++)
	{
		const n = DDO_WORLD_ATLAS_NODES[i];
		const info = DDO_WORLD_ATLAS_DISTANCE_MAP.get(n.id) || { raw: 3, eff: 3, source: "Marketplace", plane_Bumped: false };
		const capped_Tier = Math.max(0, Math.min(3, info.eff));
		n.size_Tier = capped_Tier;
		n.bfs_Raw_Depth = info.raw;
		n.bfs_Eff_Depth = info.eff;
		n.bfs_Source = info.source;
		n.plane_Bumped = Boolean(info.plane_Bumped);
		n.radius = DDO_WORLD_ATLAS_TIER_RADII[capped_Tier];
	}
})();

function get_World_Atlas_Node_Radius(node_Obj)
{
	if(!node_Obj) { return 13.5; }
	if(typeof node_Obj.radius === "number") { return node_Obj.radius; }
	const info = DDO_WORLD_ATLAS_DISTANCE_MAP.get(node_Obj.id);
	const tier = info ? Math.max(0, Math.min(3, info.eff)) : 2;
	return DDO_WORLD_ATLAS_TIER_RADII[tier];
}

// Precompute per-hub network membership list for fast badge rendering & hover cards
const DDO_WORLD_ATLAS_HUB_NETWORKS = new Map();
for(let ni = 0; ni < DDO_WORLD_ATLAS_NETWORKS.length; ni++)
{
	const net = DDO_WORLD_ATLAS_NETWORKS[ni];
	for(let mi = 0; mi < net.members.length; mi++)
	{
		const mem = net.members[mi];
		if(!DDO_WORLD_ATLAS_HUB_NETWORKS.has(mem.id)) { DDO_WORLD_ATLAS_HUB_NETWORKS.set(mem.id, []); }
		DDO_WORLD_ATLAS_HUB_NETWORKS.get(mem.id).push({
			key: net.key,
			label: net.label,
			short: net.short,
			color: net.color,
			kind: net.kind,
			role: mem.role || "",
			req: mem.req || "",
			pack_Icon: mem.pack_Icon || "",
			one_Way: Boolean(mem.one_Way),
			note: mem.note || ""
		});
	}
}

// Shared-Door Multi-Quest Chain Bindings: maps sub-quests that share a single outdoor dungeon door or sub-zone gate
// onto their exact mapped door pin so Full-Cycle / Guide routes bind cleanly without dropping multi-quest chains!
const DDO_SHARED_DOOR_CHAIN_BINDINGS = {
	"Tangleroot Gorge": [
		{
			door_Name: "Assault on Splinterskull",
			chain_Label: "Splinterskull Fortress Chain (10 Quests)",
			quests: [
				"First Strike",
				"The Hobgoblins' Captives",
				"Yarkuch's War-plans",
				"Whisperdoom's Spawn",
				"The Deadly Package",
				"Doom of the Witch-doctor: The Way to Zulkash",
				"Doom of the Witch-doctor: Zulkash, Herald of Woe",
				"The Last Move: The Way to Yarkuch",
				"The Last Move: Yarkuch's Last Stand",
				"The Assault on Splinterskull",
				"Assault on Splinterskull"
			]
		}
	],
	"Sorrowdusk Isle": [
		{
			door_Name: "The Grey Moon's Den: Extermination",
			chain_Label: "Grey Moon's Den / Iron Mines Chain (5 Quests)",
			quests: [
				"The Iron Mines: Freeing Achka",
				"The Iron Mines: Justice for Grust",
				"The Grey Moon's Den: The Trollish Scourge",
				"The Grey Moon's Den: Extermination",
				"Grey Moon Waning"
			]
		},
		{
			door_Name: "The Cult of the Six",
			chain_Label: "Cult of the Six / Sorrowdusk Temple Chain (6 Quests)",
			quests: [
				"The Temple Outpost: Captives of the Cult",
				"The Temple Outpost: The Libram of the Six",
				"The Fane of the Six: Cleansing the Temple",
				"The Fane of the Six: Fall of the Prelate",
				"The Sanctum: Quench the Flames",
				"The Sanctum: Church of the Fury",
				"The Cult of the Six"
			]
		}
	],
	"Harbor": [
		{
			door_Name: "The Kobolds' Den: Clan Gnashtooth",
			chain_Label: "The Waterworks Chain (4 Quests)",
			quests: [
				"The Kobolds' Den: Clan Gnashtooth",
				"The Kobolds' Den: Rescuing Arlos",
				"Venn's Trail: Clan Tunnelworm",
				"Venn's Trail: Venn's Fate"
			]
		}
	],
	"Marketplace": [
		{
			door_Name: "The Friar's Niece",
			chain_Label: "The Catacombs Chain (7 Quests)",
			quests: [
				"The Friar's Niece",
				"Return to the Sanctuary",
				"The Old Archives",
				"The Crypt of Gerard Dryden",
				"Setting the Wards: The Lower Cathedral",
				"Setting the Wards: The Patriarchs' Crypt",
				"Endgame: Marguerite",
				"Endgame: The Archbishop's Fate"
			]
		},
		{
			door_Name: "The Sacred Helm",
			chain_Label: "The Seal of Shan-To-Kor (3 Quests)",
			quests: [
				"The Sacred Helm",
				"The Cloven-jaw Scourge: The Caverns of Shaagh",
				"The Halls of Shan-To-Kor"
			]
		}
	],
	"House Jorasco": [
		{
			door_Name: "The Mystery of Delera's Tomb",
			chain_Label: "Delera's Tomb Chain (5 Quests)",
			quests: [
				"The Mystery of Delera's Tomb",
				"The Missing Party",
				"Free Delera",
				"Return to Delera's Tomb",
				"Thrall of the Necromancer"
			]
		}
	],
	"House Deneith": [
		{
			door_Name: "The Depths of Darkness",
			chain_Label: "The Depths Chain (4 Quests)",
			quests: [
				"The Depths of Darkness",
				"The Depths of Despair",
				"The Depths of Discord",
				"The Depths of Doom"
			]
		}
	]
};

function find_Shared_Door_Binding_For_Quest(hub_Name, quest_Name)
{
	if(!hub_Name || !quest_Name || !DDO_SHARED_DOOR_CHAIN_BINDINGS[hub_Name]) { return null; }
	const q_LC = String(quest_Name).trim().toLowerCase();
	const list = DDO_SHARED_DOOR_CHAIN_BINDINGS[hub_Name];
	for(let i = 0; i < list.length; i++)
	{
		const b = list[i];
		if(b.quests.some(qn => qn.toLowerCase() === q_LC))
		{
			return b;
		}
	}
	return null;
}

function get_Shared_Door_Chain_For_Pin(hub_Name, pin_Name)
{
	if(!hub_Name || !pin_Name || !DDO_SHARED_DOOR_CHAIN_BINDINGS[hub_Name]) { return null; }
	const p_LC = String(pin_Name).trim().toLowerCase();
	const list = DDO_SHARED_DOOR_CHAIN_BINDINGS[hub_Name];
	return list.find(b => b.door_Name.toLowerCase() === p_LC) || null;
}

// Hubs with automated Multi-Z terrain NavGrids already analyzed
const DDO_NAVGRID_READY_HUBS = new Set([
	"Marketplace", "Harbor", "Eveningstar", "The Twelve",
	"House Jorasco", "House Phiarlan", "House Kundarak", "House Deneith", "House Cannith",
	"Korthos", "Sharn", "Lordsmarch Plaza", "Gatekeeper's Grove"
]);

function render_World_Atlas_Spell_Item_Icon_SVG(icon_Key, cx, cy, status = "available", scale = 1.0, extra_Attrs = "")
{
	// Miniature spell / item teleport icon for Personal/Group Teleportation views & tooltips:
	// - Available: crisp purple/indigo ring + full-color emblem
	// - Unavailable (unowned or level_locked): subtle muted ring + bold red diagonal prohibition slash (⊘) straight through the icon
	const x = cx.toFixed(1), y = cy.toFixed(1);
	const sc = scale !== 1.0 ? (" scale(" + scale.toFixed(2) + ")") : "";
	const is_Avail = (status === "available");
	const is_Lvl = (status === "level_locked");
	const m_Col = (typeof get_World_Atlas_TP_Method_Color === "function") ? get_World_Atlas_TP_Method_Color(icon_Key, true) : { stroke: "#a855f7" };
	const ring_Col = is_Avail ? m_Col.stroke : (is_Lvl ? "#f59e0b" : "#ef4444");
	const bg_Fill = is_Avail ? "#0f172a" : "#1e293b";
	const fg_Op = is_Avail ? "1" : "0.74";
	let glyph = "";
	switch(icon_Key)
	{
		case "d12": // Commemorative Stormreach D12 (glowing golden pentagon die)
			glyph = "<polygon points = \"0,-4.4 4.2,-1.3 2.6,3.8 -2.6,3.8 -4.2,-1.3\" fill = \"#fbbf24\" stroke = \"#fef3c7\" stroke-width = \"0.75\"/>"
				+ "<text x = \"0\" y = \"1.5\" font-size = \"4.4\" font-weight = \"900\" fill = \"#451a03\" text-anchor = \"middle\">12</text>";
			break;
		case "teleport": // Arcane Teleport Rune Spiral (Spell, Scrolls, Dragonmark, Royal Guard Mask, Belt of Braided Beards)
			glyph = "<circle cx = \"0\" cy = \"0\" r = \"3.8\" fill = \"none\" stroke = \"#38bdf8\" stroke-width = \"1.2\"/>"
				+ "<path d = \"M 0,-3.6 L 0,3.6 M -3.6,0 L 3.6,0\" stroke = \"#bae6fd\" stroke-width = \"0.85\"/>"
				+ "<circle cx = \"0\" cy = \"0\" r = \"1.5\" fill = \"#e0f2fe\"/>";
			break;
		case "greater_tp": // Greater Teleport Twin Planar Starburst (Party/Group Teleportation)
			glyph = "<polygon points = \"0,-4.5 1.3,-1.3 4.5,0 1.3,1.3 0,4.5 -1.3,1.3 -4.5,0 -1.3,-1.3\" fill = \"#c084fc\" stroke = \"#fef08a\" stroke-width = \"0.65\"/>"
				+ "<circle cx = \"0\" cy = \"0\" r = \"1.35\" fill = \"#ffffff\"/>";
			break;
		case "word_of_recall": // Word of Recall (golden Sovereign Host radiant temple sunburst)
			glyph = "<circle cx = \"0\" cy = \"0\" r = \"2.1\" fill = \"#fde047\" stroke = \"#fffbeb\" stroke-width = \"0.7\"/>"
				+ "<path d = \"M 0,-4.3 L 0,-2.4 M 0,2.4 L 0,4.3 M -4.3,0 L -2.4,0 M 2.4,0 L 4.3,0 M -3.0,-3.0 L -1.7,-1.7 M 1.7,1.7 L 3.0,3.0 M 3.0,-3.0 L 1.7,-1.7 M -1.7,1.7 L -3.0,3.0\" stroke = \"#fbbf24\" stroke-width = \"0.95\" stroke-linecap = \"round\"/>";
			break;
		case "airship_beacon": // Guild Airship Beacon (orange-gold radiant skyship beacon)
			glyph = "<path d = \"M -3.6,1.2 Q 0,-3.6 3.6,1.2 L 2.1,3.3 L -2.1,3.3 Z\" fill = \"#f59e0b\" stroke = \"#fef3c7\" stroke-width = \"0.75\"/>"
				+ "<circle cx = \"0\" cy = \"-3.0\" r = \"1.15\" fill = \"#fde047\"/>";
			break;
		case "passport": // Hall of Heroes Passport (winged crest + ribbon)
			glyph = "<rect x = \"-3.0\" y = \"-3.7\" width = \"6.0\" height = \"7.4\" rx = \"1.1\" fill = \"#b91c1c\" stroke = \"#fde047\" stroke-width = \"0.9\"/>"
				+ "<polygon points = \"0,-2.1 1.6,0 0,2.1 -1.6,0\" fill = \"#fef08a\"/>";
			break;
		case "key": // Key to Eveningstar
			glyph = "<circle cx = \"-1.9\" cy = \"0\" r = \"1.8\" fill = \"none\" stroke = \"#fde047\" stroke-width = \"1.25\"/>"
				+ "<path d = \"M -0.1,0 L 4.1,0 M 2.4,0 L 2.4,1.9 M 3.9,0 L 3.9,1.5\" fill = \"none\" stroke = \"#fde047\" stroke-width = \"1.2\" stroke-linecap = \"round\"/>";
			break;
		case "mist": // Bottle of Mist (Barovia)
			glyph = "<path d = \"M -1.1,-4.0 L 1.1,-4.0 L 1.1,-2.2 L 3.1,1.1 C 3.4,2.8 2.2,3.9 0,3.9 C -2.2,3.9 -3.4,2.8 -3.1,1.1 L -1.1,-2.2 Z\" fill = \"#a855f7\" stroke = \"#f5d0fe\" stroke-width = \"0.8\"/>"
				+ "<path d = \"M -1.6,1.4 Q 0,0.4 1.6,1.4\" fill = \"none\" stroke = \"#ffffff\" stroke-width = \"0.8\"/>";
			break;
		case "sharn": // Sharn Boarding Pass (twin spires golden ticket)
			glyph = "<rect x = \"-4.0\" y = \"-2.7\" width = \"8.0\" height = \"5.4\" rx = \"1.0\" fill = \"#f59e0b\" stroke = \"#fef3c7\" stroke-width = \"0.8\"/>"
				+ "<path d = \"M -2.2,1.6 L -1.2,-1.7 L -0.2,1.6 M 0.6,1.6 L 1.6,-1.7 L 2.6,1.6\" fill = \"none\" stroke = \"#451a03\" stroke-width = \"0.9\"/>";
			break;
		case "feywild": // Feywild Tuning Fork
			glyph = "<path d = \"M -1.7,-3.9 L -1.7,-0.4 A 1.7,1.7 0 0 0 1.7,-0.4 L 1.7,-3.9 M 0,1.3 L 0,4.1\" fill = \"none\" stroke = \"#f472b6\" stroke-width = \"1.35\" stroke-linecap = \"round\"/>";
			break;
		case "saltmarsh": // Saltmarsh Compass
			glyph = "<circle cx = \"0\" cy = \"0\" r = \"3.6\" fill = \"none\" stroke = \"#2dd4bf\" stroke-width = \"1.1\"/>"
				+ "<polygon points = \"0,-3.2 1.2,0 0,3.2 -1.2,0\" fill = \"#99f6e4\"/>";
			break;
		case "dread": // Isle of Dread Totem/Volcano
			glyph = "<polygon points = \"0,-3.8 3.8,3.2 -3.8,3.2\" fill = \"#ea580c\" stroke = \"#fed7aa\" stroke-width = \"0.8\"/>"
				+ "<circle cx = \"0\" cy = \"-3.0\" r = \"1.1\" fill = \"#fde047\"/>";
			break;
		case "morgrave": // Morgrave / Vecna Tome
			glyph = "<rect x = \"-3.2\" y = \"-3.6\" width = \"6.4\" height = \"7.2\" rx = \"0.9\" fill = \"#6d28d9\" stroke = \"#ddd6fe\" stroke-width = \"0.8\"/>"
				+ "<path d = \"M -1.6,-1.0 L 1.6,-1.0 M -1.6,1.1 L 1.6,1.1\" stroke = \"#fde047\" stroke-width = \"0.95\"/>";
			break;
		case "myth_drannor": // Myth Drannor Elven Star
			glyph = "<polygon points = \"0,-4.2 1.2,-1.2 4.2,-1.2 1.8,0.8 2.7,3.8 0,2.0 -2.7,3.8 -1.8,0.8 -4.2,-1.2 -1.2,-1.2\" fill = \"#34d399\" stroke = \"#ecfdf5\" stroke-width = \"0.65\"/>";
			break;
		case "lamordia": // Lamordia Frost-Lightning Vial
			glyph = "<polygon points = \"0.7,-4.0 -2.3,0.4 0.2,0.4 -0.8,4.0 2.5,-0.5 0.0,-0.5\" fill = \"#67e8f9\" stroke = \"#ffffff\" stroke-width = \"0.6\"/>";
			break;
		case "darklake": // Darklake Underdark Crystal
			glyph = "<polygon points = \"0,-4.2 3.1,-0.8 1.9,3.8 -1.9,3.8 -3.1,-0.8\" fill = \"#818cf8\" stroke = \"#e0e7ff\" stroke-width = \"0.8\"/>";
			break;
		default:
			glyph = "<circle cx = \"0\" cy = \"0\" r = \"3.2\" fill = \"none\" stroke = \"#818cf8\" stroke-width = \"1.3\"/><circle cx = \"0\" cy = \"0\" r = \"1.2\" fill = \"#e0e7ff\"/>";
			break;
	}
	let slash_Overlay = "";
	if(!is_Avail)
	{
		// Unmistakable amber (level-locked) or red (unowned/disabled) prohibition slash (⊘) across unavailable teleport icons
		const slash_Col = is_Lvl ? "#f59e0b" : "#ef4444";
		slash_Overlay = "<circle cx = \"0\" cy = \"0\" r = \"6.2\" fill = \"none\" stroke = \"" + slash_Col + "\" stroke-width = \"1.25\"/>"
			+ "<line x1 = \"-4.5\" y1 = \"-4.5\" x2 = \"4.5\" y2 = \"4.5\" stroke = \"#020617\" stroke-width = \"2.8\" stroke-linecap = \"round\"/>"
			+ "<line x1 = \"-4.5\" y1 = \"-4.5\" x2 = \"4.5\" y2 = \"4.5\" stroke = \"" + slash_Col + "\" stroke-width = \"1.65\" stroke-linecap = \"round\"/>";
	}
	const pe = extra_Attrs ? (" " + extra_Attrs) : " pointer-events = \"none\"";
	return "<g class = \"hm_Atlas_TP_Icon" + (is_Avail ? " is_Owned" : (is_Lvl ? " is_Lvl_Locked" : " is_Unowned")) + (extra_Attrs ? " is_Interactive" : "") + "\" transform = \"translate(" + x + "," + y + ")" + sc + "\"" + pe + ">"
		+ "<circle cx = \"0\" cy = \"0\" r = \"6.2\" fill = \"" + bg_Fill + "\" stroke = \"" + ring_Col + "\" stroke-width = \"1.35\"/>"
		+ "<g opacity = \"" + fg_Op + "\">" + glyph + "</g>"
		+ slash_Overlay + "</g>";
}

function render_World_Atlas_Network_Badge_SVG(net_Kind, color, cx, cy, is_One_Way = false, scale = 1.0, opts = null)
{
	// Compact high-contrast miniature network badge for Atlas nodes & interactive legend:
	// - teleporter: faceted ice-blue Stormreach Teleporter crystal globe
	// - airship: emerald Airship Spire Tower (for boarding docks) OR destination pack-specific icon (for 1-way Farshifter drop-offs)
	// - shavarath: fiery crimson Devils of Shavarath horned fiend crest
	// - hidden: emerald hidden-path compass diamond
	// - spell_tp: indigo-cobalt Spell/Item Teleport ring (or locked/unowned dashed ring + padlock)
	// - npc: colored NPC person silhouette
	const x = cx.toFixed(1), y = cy.toFixed(1);
	const sc = scale !== 1.0 ? (" scale(" + scale.toFixed(2) + ")") : "";
	const tp_Status = (opts && opts.tp_Status) ? opts.tp_Status : "available";
	const role = (opts && opts.role) ? opts.role : "";
	const pack_Icon = (opts && opts.pack_Icon) ? opts.pack_Icon : "";
	const is_Locked = (tp_Status === "unowned" || tp_Status === "level_locked");
	const stroke_Col = is_Locked ? (tp_Status === "level_locked" ? "#f59e0b" : "#94a3b8") : color;
	const dash_Attr = is_Locked ? " stroke-dasharray = \"2.2 1.6\"" : "";
	let inner = "<circle cx = \"0\" cy = \"0\" r = \"5.6\" fill = \"#0f172a\" stroke = \"" + stroke_Col + "\" stroke-width = \"1.15\"" + dash_Attr + "/>";

	if(net_Kind === "teleporter")
	{
		inner += "<circle cx = \"0\" cy = \"0\" r = \"3.5\" fill = \"#38bdf8\"/>"
			+ "<polygon points = \"-2.2,-1.6 1.0,-2.8 2.6,-0.2 0.2,2.2 -2.3,1.0\" fill = \"#e0f2fe\"/>"
			+ "<circle cx = \"-0.9\" cy = \"-0.9\" r = \"0.9\" fill = \"#ffffff\"/>";
	}
	else if(net_Kind === "airship")
	{
		if(is_One_Way && pack_Icon)
		{
			// Pack/destination-specific miniature drop-off emblem (Gianthold, Sands, Orchard, Meridia, Restless, Reaver's, Amrath)
			if(pack_Icon === "pyramid")
			{
				inner += "<polygon points = \"0,-3.3 3.4,2.8 -3.4,2.8\" fill = \"#fbbf24\" stroke = \"#fef3c7\" stroke-width = \"0.65\"/>";
			}
			else if(pack_Icon === "crypt")
			{
				inner += "<path d = \"M 0,-3.4 L 0,3.3 M -2.7,-1.0 L 2.7,-1.0\" stroke = \"#c084fc\" stroke-width = \"1.45\" stroke-linecap = \"round\"/>";
			}
			else if(pack_Icon === "portal")
			{
				inner += "<circle cx = \"0\" cy = \"0\" r = \"3.1\" fill = \"none\" stroke = \"#34d399\" stroke-width = \"1.3\"/><circle cx = \"0\" cy = \"0\" r = \"1.2\" fill = \"#d1fae5\"/>";
			}
			else if(pack_Icon === "ship")
			{
				inner += "<path d = \"M -3.2,1.2 L 3.2,1.2 L 2.0,3.1 L -2.0,3.1 Z M 0,1.2 L 0,-3.3 L 2.6,-0.5 Z\" fill = \"#38bdf8\" stroke = \"#e0f2fe\" stroke-width = \"0.55\"/>";
			}
			else if(pack_Icon === "shavarath")
			{
				inner += "<path d = \"M -3.2,-2.9 C -2.8,-0.2 -1.4,0.2 0,-0.4 C 1.4,0.2 2.8,-0.2 3.2,-2.9 C 2.4,-1.0 1.4,-1.0 0,-1.8 C -1.4,-1.0 -2.4,-1.0 -3.2,-2.9 Z\" fill = \"#f87171\"/>"
					+ "<polygon points = \"-2.1,0.4 2.1,0.4 0,3.5\" fill = \"#ef4444\"/>";
			}
			else // crag (Gianthold / Reaver's Refuge)
			{
				inner += "<polygon points = \"-3.5,2.9 -0.8,-3.1 1.0,0.4 2.2,-1.5 3.6,2.9\" fill = \"#4ade80\" stroke = \"#dcfce7\" stroke-width = \"0.55\"/>";
			}
		}
		else
		{
			// Crisp Orange-Gold Airship Boarding Spire Tower icon (cyan tint when board_only)!
			const tw_Fill = (role === "board_only") ? "#06b6d4" : "#f59e0b";
			const tw_Stroke = (role === "board_only") ? "#cffafe" : "#fef3c7";
			inner += "<path d = \"M -2.5,3.4 L -1.3,-2.5 L 0,-3.9 L 1.3,-2.5 L 2.5,3.4 Z\" fill = \"" + tw_Fill + "\" stroke = \"" + tw_Stroke + "\" stroke-width = \"0.6\"/>"
				+ "<path d = \"M -3.3,-0.6 L 3.3,-0.6\" stroke = \"" + tw_Stroke + "\" stroke-width = \"1.0\" stroke-linecap = \"round\"/>";
			if(role === "board_only")
			{
				// Tiny upward boarding arrow pip (can board Airship here, no direct Captain drop-off)
				inner += "<g transform = \"translate(4.2,-4.0)\"><circle cx = \"0\" cy = \"0\" r = \"2.8\" fill = \"#0f172a\" stroke = \"#22d3ee\" stroke-width = \"0.8\"/>"
					+ "<path d = \"M 0,1.4 L 0,-1.5 M -1.2,-0.3 L 0,-1.6 L 1.2,-0.3\" fill = \"none\" stroke = \"#a5f3fc\" stroke-width = \"0.95\" stroke-linecap = \"round\"/></g>";
			}
		}
	}
	else if(net_Kind === "shavarath")
	{
		// Devils of Shavarath horned devil-helm / planar-blade crest
		inner += "<path d = \"M -3.5,-3.1 C -3.0,-0.3 -1.5,0.2 0,-0.5 C 1.5,0.2 3.0,-0.3 3.5,-3.1 C 2.5,-1.0 1.4,-1.0 0,-2.0 C -1.4,-1.0 -2.5,-1.0 -3.5,-3.1 Z\" fill = \"#fca5a5\"/>"
			+ "<polygon points = \"-2.4,0.2 2.4,0.2 0,3.8\" fill = \"#ef4444\" stroke = \"#fecaca\" stroke-width = \"0.55\"/>"
			+ "<circle cx = \"-0.9\" cy = \"1.2\" r = \"0.55\" fill = \"#fef08a\"/><circle cx = \"0.9\" cy = \"1.2\" r = \"0.55\" fill = \"#fef08a\"/>";
	}
	else if(net_Kind === "hidden")
	{
		// Shortcuts compass/portal diamond in vibrant teleport-purple
		inner += "<polygon points = \"0,-3.7 3.5,0 0,3.7 -3.5,0\" fill = \"none\" stroke = \"#c084fc\" stroke-width = \"1.2\"/>"
			+ "<circle cx = \"0\" cy = \"0\" r = \"1.35\" fill = \"#f3e8ff\"/>";
	}
	else if(net_Kind === "group_tp")
	{
		// Greater Teleport Twin Planar Starburst pill badge for Group Teleportation strip button
		inner += "<polygon points = \"0,-3.8 1.1,-1.1 3.8,0 1.1,1.1 0,3.8 -1.1,1.1 -3.8,0 -1.1,-1.1\" fill = \"#c084fc\" stroke = \"#fef08a\" stroke-width = \"0.65\"/>"
			+ "<circle cx = \"0\" cy = \"0\" r = \"1.1\" fill = \"#ffffff\"/>";
	}
	else if(net_Kind === "spell_tp")
	{
		inner += "<circle cx = \"0\" cy = \"0\" r = \"3.3\" fill = \"none\" stroke = \"" + (is_Locked ? stroke_Col : "#818cf8") + "\" stroke-width = \"1.35\" opacity = \"" + (is_Locked ? "0.65" : "1") + "\"/>"
			+ "<circle cx = \"0\" cy = \"0\" r = \"1.2\" fill = \"" + (is_Locked ? "#cbd5e1" : "#e0e7ff") + "\"/>";
		if(is_Locked)
		{
			const l_Col = tp_Status === "level_locked" ? "#f59e0b" : "#ef4444";
			inner += "<g transform = \"translate(4.2,4.0)\"><circle cx = \"0\" cy = \"0\" r = \"2.9\" fill = \"#0f172a\" stroke = \"" + l_Col + "\" stroke-width = \"0.85\"/>"
				+ (tp_Status === "level_locked"
					? "<path d = \"M 0,-1.3 L 0,0.2 L 1.1,0.9\" fill = \"none\" stroke = \"#fde047\" stroke-width = \"0.9\" stroke-linecap = \"round\"/>"
					: "<rect x = \"-1.3\" y = \"-0.2\" width = \"2.6\" height = \"1.9\" rx = \"0.4\" fill = \"#fca5a5\"/><path d = \"M -0.8,-0.2 L -0.8,-0.9 A 0.8,0.8 0 0 1 0.8,-0.9 L 0.8,-0.2\" fill = \"none\" stroke = \"#fca5a5\" stroke-width = \"0.8\"/>")
				+ "</g>";
		}
	}
	else
	{
		// Colored NPC person icon (head + curved shoulders)
		inner += "<circle cx = \"0\" cy = \"-1.9\" r = \"1.75\" fill = \"" + color + "\"/>"
			+ "<path d = \"M -3.1,3.3 C -3.1,0.7 3.1,0.7 3.1,3.3 Z\" fill = \"" + color + "\"/>";
	}
	return "<g class = \"hm_Atlas_Net_Badge" + (is_One_Way ? " is_One_Way" : "") + (is_Locked ? " is_Locked" : "") + "\" transform = \"translate(" + x + "," + y + ")" + sc + "\" pointer-events = \"none\">" + inner + "</g>";
}

function get_World_Atlas_TP_Method_Color(icon_Or_Key, is_Dark = true)
{
	// Canonical color scheme shared across World Atlas auras/arrows and Teleportation radial selectors:
	// - Teleport: Bright Lavender-Purple (#d8b4fe / #a855f7)
	// - Greater Teleport: Deep Dark Royal Purple (#7e22ce / #581c87)
	// - Hall of Heroes Passport: Emerald Green (#4ade80 / #16a34a)
	// - Commemorative D12 & Key to Eveningstar (shared): Cyan (#22d3ee / #0891b2)
	// - Expansion Items: Vibrant Rose-Magenta (#f472b6 / #db2777) — cleanly distinct from Orange, Red & Purple
	// - Guild Airship Beacon: Orange (#fb923c / #f59e0b)
	// - Word of Recall: Silver (#e2e8f0 / #94a3b8)
	const k = String(icon_Or_Key || "").toLowerCase();
	if(k === "greater_tp" || k === "greater_teleport")
	{
		return { stroke: is_Dark ? "#7e22ce" : "#581c87", alt: "", aura_Id: "hm_atlas_aura_dark_purple", label: "Greater Teleport" };
	}
	if(k === "teleport" || k === "teleport_spell" || k === "royal_guard_mask" || k === "belt_braided_beards" || k === "dragonmark_passage")
	{
		return { stroke: is_Dark ? "#d8b4fe" : "#a855f7", alt: "", aura_Id: "hm_atlas_aura_purple", label: "Teleport" };
	}
	if(k === "passport" || k === "hall_of_heroes_passport")
	{
		return { stroke: is_Dark ? "#4ade80" : "#16a34a", alt: "", aura_Id: "hm_atlas_aura_green", label: "Hall of Heroes Passport" };
	}
	if(k === "word_of_recall")
	{
		return { stroke: is_Dark ? "#e2e8f0" : "#94a3b8", alt: "", aura_Id: "hm_atlas_aura_silver", label: "Word of Recall" };
	}
	if(k === "airship_beacon" || k === "guild_airship_beacon")
	{
		return { stroke: is_Dark ? "#fb923c" : "#f59e0b", alt: "", aura_Id: "hm_atlas_aura_orange", label: "Airship Beacon" };
	}
	if(k === "d12" || k === "marketplace_d12" || k === "key" || k === "key_eveningstar")
	{
		return { stroke: is_Dark ? "#22d3ee" : "#0891b2", alt: "", aura_Id: "hm_atlas_aura_cyan", label: "D12 / Eveningstar Key" };
	}
	// Expansion teleport items (distinct Rose-Magenta so they never blend with Airship Orange or Unavailable Red)
	return { stroke: is_Dark ? "#f472b6" : "#db2777", alt: "", aura_Id: "hm_atlas_aura_rose", label: "Expansion Item" };
}

function render_World_Atlas_Radial_Arrows_SVG(cx, cy, ring_R, mode = "out", out_Color = "#3b82f6", in_Color = "#ef4444", opts = null)
{
	// 8 short, thick radial arrows evenly spaced every 45° around a node (N, NE, E, SE, S, SW, W, NW):
	// - mode === "out":  all 8 point OUTWARD in out_Color (e.g., Blue pick-up only Airship, or Purple outbound Teleporter)
	// - mode === "in":   all 8 point INWARD  in in_Color  (e.g., Drop-Off Airship, or Teleportation destinations)
	// - mode === "both": alternating every 45° — even slots (0°,90°,180°,270°) OUTWARD in out_Color, odd slots INWARD in in_Color!
	// Optional opts: { is_Unavailable: bool, alt_In_Color: string }
	const o = opts || {};
	const is_Unavail = Boolean(o.is_Unavailable);
	const alt_In_Col = o.alt_In_Color || "";
	const r0 = ring_R + 0.9;
	const r_Mid = r0 + 2.8;
	const r_Tip = r0 + 6.5;
	const shaft_HW = 1.75;
	const head_HW = 3.75;
	const out_D = "M " + r0.toFixed(1) + "," + (-shaft_HW) + " L " + r_Mid.toFixed(1) + "," + (-shaft_HW) + " L " + r_Mid.toFixed(1) + "," + (-head_HW) + " L " + r_Tip.toFixed(1) + ",0 L " + r_Mid.toFixed(1) + "," + head_HW + " L " + r_Mid.toFixed(1) + "," + shaft_HW + " L " + r0.toFixed(1) + "," + shaft_HW + " Z";
	const in_D  = "M " + r0.toFixed(1) + ",0 L " + (r0 + 3.7).toFixed(1) + "," + (-head_HW) + " L " + (r0 + 3.7).toFixed(1) + "," + (-shaft_HW) + " L " + r_Tip.toFixed(1) + "," + (-shaft_HW) + " L " + r_Tip.toFixed(1) + "," + shaft_HW + " L " + (r0 + 3.7).toFixed(1) + "," + shaft_HW + " L " + (r0 + 3.7).toFixed(1) + "," + head_HW + " Z";
	const arrows = [];
	const stroke_Dash = is_Unavail ? " stroke-dasharray = \"2.2 1.6\"" : "";
	for(let k = 0; k < 8; k++)
	{
		const deg = k * 45;
		const is_In = (mode === "in") || (mode === "both" && (k % 2 === 1));
		const d_Path = is_In ? in_D : out_D;
		let col = is_In ? (in_Color || out_Color) : out_Color;
		if(is_In && alt_In_Col && (k % 2 === 1)) { col = alt_In_Col; }
		arrows.push("<path d = \"" + d_Path + "\" transform = \"rotate(" + deg + ")\" fill = \"" + col + "\" stroke = \"#020617\" stroke-width = \"1.45\"" + stroke_Dash + " stroke-linejoin = \"round\" paint-order = \"stroke\"/>");
	}
	return "<g class = \"hm_Atlas_Radial_Arrows is_Dir_" + (mode === "both" ? "Both" : (mode === "in" ? "In" : "Out")) + (is_Unavail ? " is_Unavailable" : "") + "\" transform = \"translate(" + cx.toFixed(1) + "," + cy.toFixed(1) + ")\" pointer-events = \"none\">" + arrows.join("") + "</g>";
}

function render_World_Atlas_Cartography_Backdrop_SVG()
{
	// Clean 1600x896 cartography framing for the 67-Hub Condensed World Atlas 5.0:
	// - KHORVAIRE (NW inside Eberron) with nested SHARN city frame encompassing Sharn Clifftop, Morgrave Upper & Lower, The Cogs & Sharn Docks
	// - XEN'DRIK (uncut continent polygon stepping only at outer NW Khorvaire & SW Shavarath corners; runs cleanly under Isle of Dread)
	// - STORMREACH (nested inner city guide cleanly enclosing Delera's Graveyard & Cannith Manufactury)
	// - SHAVARATH (compact fiery planar enclave tucked in the SW corner of Eberron)
	const xendrik_Path = "M 294,28 L 1068,28 Q 1076,28 1076,36 L 1076,642 Q 1076,650 1068,650 "
		+ "L 166,650 Q 158,650 158,642 L 158,548 Q 158,540 150,540 L 42,540 Q 34,540 34,532 "
		+ "L 34,284 Q 34,276 42,276 L 278,276 Q 286,276 286,268 L 286,36 Q 286,28 294,28 Z";
	return "<g class = \"hm_Atlas_Decor\" pointer-events = \"none\">"
		+ "<rect class = \"hm_Atlas_Frame\" x = \"8\" y = \"8\" width = \"1584\" height = \"880\" rx = \"14\"/>"
		// Khorvaire sub-area frame (NW Eberron) with nested Sharn city frame encompassing all current Khorvaire nodes
		+ "<rect class = \"hm_Atlas_Subzone\" x = \"34\" y = \"40\" width = \"240\" height = \"230\" rx = \"9\"/>"
		+ "<text class = \"hm_Atlas_Subzone_Label\" x = \"44\" y = \"53\">KHORVAIRE</text>"
		+ "<rect class = \"hm_Atlas_Subzone is_Sharn\" x = \"41\" y = \"58\" width = \"227\" height = \"206\" rx = \"8\"/>"
		+ "<text class = \"hm_Atlas_Subzone_Label is_Stormreach\" x = \"50\" y = \"71\">SHARN</text>"
		// Xen'drik continent frame (uncut along Stormreach & south edge; Isle of Dread layers cleanly on top!)
		+ "<path class = \"hm_Atlas_Xendrik_Zone\" d = \"" + xendrik_Path + "\"/>"
		+ "<text class = \"hm_Atlas_Subzone_Label is_Xendrik\" x = \"334\" y = \"44\" text-anchor = \"middle\">XEN&#39;DRIK</text>"
		// Stormreach inner city frame inside Xen'drik (cleanly includes Delera's Graveyard & Cannith Manufactury)
		+ "<rect class = \"hm_Atlas_Subzone\" x = \"396\" y = \"102\" width = \"588\" height = \"422\" rx = \"10\"/>"
		+ "<text class = \"hm_Atlas_Subzone_Label is_Stormreach\" x = \"924\" y = \"117\" text-anchor = \"middle\">STORMREACH</text>"
		// Compact Shavarath planar enclave in the SW corner of Eberron
		+ "<g class = \"hm_Atlas_Shavarath_Frame\">"
		+ "<rect class = \"hm_Atlas_Shavarath_Box\" x = \"34\" y = \"550\" width = \"114\" height = \"100\" rx = \"10\"/>"
		+ "<path class = \"hm_Atlas_Shavarath_Corners\" d = \"M 38,562 L 38,554 L 46,554 M 136,554 L 144,554 L 144,562 M 38,638 L 38,646 L 46,646 M 136,646 L 144,646 L 144,638\"/>"
		+ "<text class = \"hm_Atlas_Shavarath_Label\" x = \"91\" y = \"565\">SHAVARATH</text>"
		+ "</g>"
		// Hairline divider separating Cormyr surface from the Underdark inside Forgotten Realms
		+ "<line class = \"hm_Atlas_Subzone_Line\" x1 = \"1202\" y1 = \"616\" x2 = \"1562\" y2 = \"616\"/>"
		+ "<text class = \"hm_Atlas_Subzone_Label\" x = \"1206\" y = \"631\">THE UNDERDARK</text>"
		+ "</g>";
}

function render_World_Atlas_Landmark_SVG(icon_Type, cx, cy, node_ID = "", node_Radius = 15.0)
{
	// Circular 96x96 landmark medallions (sized proportionally inside the node circle leaving a crisp colored Public/Wilderness/Condensed/Airship bezel!)
	const sprite_URL = (node_ID && DDO_WORLD_ATLAS_LANDMARK_SPRITES[node_ID]) || DDO_WORLD_ATLAS_LANDMARK_SPRITES[icon_Type] || "";
	const r = Number(node_Radius || 15.0);
	const sc = Math.max(0.66, Math.min(1.36, r / 14.5));
	if(sprite_URL)
	{
		const bezel = Math.max(2.6, Math.min(4.2, r * 0.185));
		const sz = Math.max(14.0, (r - bezel) * 2).toFixed(1);
		return "<image class = \"hm_Atlas_Sprite\" href = \"" + sprite_URL + "\" x = \"" + (cx - Number(sz) / 2).toFixed(1) + "\" y = \"" + (cy - Number(sz) / 2).toFixed(1) + "\" width = \"" + sz + "\" height = \"" + sz + "\" preserveAspectRatio = \"xMidYMid meet\"/>";
	}
	// Compact recognizable landmark emblems centered at (0, 0) and scaled proportionally to node radius!
	let inner = "";
	switch(icon_Type)
	{
		case "tent": // Marketplace Bazaar Tent
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -7,5 L 0,-6 L 7,5 Z M 0,-6 L 0,5\"/>";
			break;
		case "beacon": // Stormreach Beacon / Lighthouse
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -3.5,6 L -2,-4 L 2,-4 L 3.5,6 Z M -6,-5 L 6,-5\"/>";
			break;
		case "airship": // Guild Airship
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -7,1 Q 0,-6 7,1 L 4,4.5 L -4,4.5 Z\"/>";
			break;
		case "shield": // House Deneith / Borderlands
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -5.5,-5 L 5.5,-5 L 5,1 L 0,6.5 L -5,1 Z\"/>";
			break;
		case "mask": // House Phiarlan
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -6,-4 Q 0,-7 6,-4 Q 5,5 0,6 Q -5,5 -6,-4 Z\"/>";
			break;
		case "chalice": // House Jorasco
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -5,-5 L 5,-5 Q 4,1 0,1.5 Q -4,1 -5,-5 M 0,1.5 L 0,5.5 M -3.5,5.5 L 3.5,5.5\"/>";
			break;
		case "vault": // House Kundarak Vault Arch
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -5.5,5 L -5.5,-1 A 5.5,5.5 0 0 1 5.5,-1 L 5.5,5 Z\"/>";
			break;
		case "cog": // House Cannith / The Cogs
			inner = "<circle class = \"hm_Atlas_Glyph\" cx = \"0\" cy = \"0\" r = \"4.8\" stroke-dasharray = \"3 2\"/>";
			break;
		case "obelisk": // The Twelve
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M 0,-6.5 L 3.5,-2 L 3,6 L -3,6 L -3.5,-2 Z\"/>";
			break;
		case "sharn": // Sharn Twin Spires + Skybridge
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -6,6 L -4,-6 L -2,6 M 2,6 L 4,-6 L 6,6 M -4,0 L 4,0\"/>";
			break;
		case "tree": // Eveningstar / Forests
		case "grove":
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M 0,-6.5 L 5.5,2 L -5.5,2 Z M 0,2 L 0,6\"/>";
			break;
		case "castle": // Barovia / Lamordia / Wheloon
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -6,5.5 L -6,-4 L -3,-4 L -3,-1 L 3,-1 L 3,-4 L 6,-4 L 6,5.5 Z\"/>";
			break;
		case "ship": // Sea / Saltmarsh / 3BC
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -6.5,2 L 6.5,2 L 4,5.5 L -4,5.5 Z M 0,2 L 0,-6 L 5,-1 Z\"/>";
			break;
		case "pyramid": // Sands
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M 0,-5.5 L 6.5,5 L -6.5,5 Z\"/>";
			break;
		case "fey": // Feywild crescent
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M 2,-5.5 A 5.5,5.5 0 1 0 2,5.5 A 4,4 0 1 1 2,-5.5 Z\"/>";
			break;
		case "crypt": // Necropolis / Orchard / Catacombs
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M 0,-6 L 0,6 M -4.5,-2 L 4.5,-2\"/>";
			break;
		case "portal": // Hall of Heroes / Meridia / Demonweb
			inner = "<circle class = \"hm_Atlas_Glyph\" cx = \"0\" cy = \"0\" r = \"5\"/><circle class = \"hm_Atlas_Glyph\" cx = \"0\" cy = \"0\" r = \"2\"/>";
			break;
		case "shavarath": // Shavarath (Amrath) horned fiend crest
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -6,-5 Q -3.5,-1 0,-2 Q 3.5,-1 6,-5 M -4.2,-1 L 0,6.2 L 4.2,-1 Z\"/>";
			break;
		case "quest": // Quest-to-Quest Dungeon Hub (crossed archway / dungeon blade)
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -5,-5 L 5,5 M 5,-5 L -5,5 M -5.5,2.5 L -2.5,5.5 M 5.5,2.5 L 2.5,5.5\"/>";
			break;
		default: // Mountain / Crag / Cavern / Arch / Spire
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -6,5 L -1.5,-5 L 2,1 L 4,-2 L 6.5,5 Z\"/>";
			break;
	}
	return "<g transform = \"translate(" + cx.toFixed(1) + "," + cy.toFixed(1) + ") scale(" + sc.toFixed(2) + ")\" pointer-events = \"none\">" + inner + "</g>";
}

