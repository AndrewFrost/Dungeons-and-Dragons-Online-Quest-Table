/* Zero-CORS On-Demand Map Chunk Loader & Geometry Deduplication Registry (Works on file:/// and GitHub Pages) */

const DDO_QUEST_GEOMETRY_CACHE = {};
const _map_Chunk_Promises = new Map();
const _map_Chunk_Loaded = new Set();
const _map_Has_Own = Object.prototype.hasOwnProperty;
const _HUB_CHUNK_LRU_MAX = 10;
const _QUEST_CHUNK_LRU_MAX = 6;
const _hub_Chunk_LRU = new Map();   // hub_Key -> rel_Path
const _quest_Chunk_LRU = new Map(); // chunk_Path -> { quest_Keys: [], geom_Keys: [] }
const _manifest_Quest_Key_Cache = new Map(); // raw_Name -> canonical key | null
let _manifest_Lazy_Norm_Index = null;

function _touch_Hub_Chunk_LRU(hub_Key, chunk_Path)
{
	if(!hub_Key) { return; }
	const prev_Path = _hub_Chunk_LRU.get(hub_Key) || chunk_Path || "";
	_hub_Chunk_LRU.delete(hub_Key);
	_hub_Chunk_LRU.set(hub_Key, prev_Path);
	while(_hub_Chunk_LRU.size > _HUB_CHUNK_LRU_MAX)
	{
		const oldest_Key = _hub_Chunk_LRU.keys().next().value;
		if(!oldest_Key || oldest_Key === hub_Key || (typeof active_Hub_Map_Key !== "undefined" && oldest_Key === active_Hub_Map_Key))
		{
			break;
		}
		const old_Path = _hub_Chunk_LRU.get(oldest_Key);
		_hub_Chunk_LRU.delete(oldest_Key);
		if(typeof DDO_HUB_MAP_DATA !== "undefined") { delete DDO_HUB_MAP_DATA[oldest_Key]; }
		if(old_Path) { _map_Chunk_Loaded.delete(old_Path); }
		if(typeof invalidate_Hub_Obstacle_Route_Cache === "function") { invalidate_Hub_Obstacle_Route_Cache(oldest_Key); }
	}
}

function _touch_Quest_Chunk_LRU(chunk_Path, quest_Keys, geom_Keys)
{
	if(!chunk_Path) { return; }
	const existing = _quest_Chunk_LRU.get(chunk_Path);
	const rec = existing || { quest_Keys: quest_Keys || [], geom_Keys: geom_Keys || [] };
	if(quest_Keys && quest_Keys.length > 0) { rec.quest_Keys = quest_Keys; }
	if(geom_Keys && geom_Keys.length > 0) { rec.geom_Keys = geom_Keys; }
	_quest_Chunk_LRU.delete(chunk_Path);
	_quest_Chunk_LRU.set(chunk_Path, rec);
	while(_quest_Chunk_LRU.size > _QUEST_CHUNK_LRU_MAX)
	{
		const oldest_Path = _quest_Chunk_LRU.keys().next().value;
		if(!oldest_Path || oldest_Path === chunk_Path) { break; }
		const old_Rec = _quest_Chunk_LRU.get(oldest_Path);
		const active_QK = (typeof active_Quest_Interior_Key !== "undefined") ? active_Quest_Interior_Key : "";
		if(active_QK && old_Rec && old_Rec.quest_Keys.indexOf(active_QK) >= 0) { break; }
		_quest_Chunk_LRU.delete(oldest_Path);
		_map_Chunk_Loaded.delete(oldest_Path);
		if(old_Rec && typeof DDO_QUEST_INTERIOR_DATA !== "undefined")
		{
			for(let i = 0; i < old_Rec.quest_Keys.length; i++)
			{
				const qk = old_Rec.quest_Keys[i];
				delete DDO_QUEST_INTERIOR_DATA[qk];
				if(typeof invalidate_Quest_Interior_Route_Cache === "function") { invalidate_Quest_Interior_Route_Cache(qk); }
			}
			// Keep any geometry still referenced by another loaded chunk
			const still_Used = new Set();
			_quest_Chunk_LRU.forEach(r => { for(let j = 0; j < r.geom_Keys.length; j++) { still_Used.add(r.geom_Keys[j]); } });
			for(let i = 0; i < old_Rec.geom_Keys.length; i++)
			{
				if(!still_Used.has(old_Rec.geom_Keys[i])) { delete DDO_QUEST_GEOMETRY_CACHE[old_Rec.geom_Keys[i]]; }
			}
		}
	}
}

function _unpack_Compact_Quest_Cells(obj)
{
	if(!obj || !Array.isArray(obj.cells) || obj.cells.length === 0 || !Array.isArray(obj.cells[0])) { return obj; }
	// Compact tuple format: [id, u, v, x, y, z, nbrs, flags?] where flags bitmask: 1=water, 2=lava, 4=ladder
	const raw = obj.cells;
	const unpacked = new Array(raw.length);
	for(let i = 0; i < raw.length; i++)
	{
		const t = raw[i];
		if(!Array.isArray(t)) { unpacked[i] = t; continue; }
		const cell = { id: t[0], u: t[1], v: t[2], x: t[3], y: t[4], z: t[5], nbrs: t[6] || [] };
		const flg = t[7] || 0;
		if(flg & 1) { cell.water = true; }
		if(flg & 2) { cell.lava = true; }
		if(flg & 4) { cell.ladder = true; }
		unpacked[i] = cell;
	}
	obj.cells = unpacked;
	return obj;
}

function _resolve_Manifest_Chunk_Path(raw_Chunk, subdir)
{
	if(!raw_Chunk) { return ""; }
	return raw_Chunk.indexOf("/") >= 0 ? raw_Chunk : ("JavaScript/Map_Data/" + subdir + "/" + raw_Chunk);
}

function _hydrate_Hub_Manifest_Entry(hub_Key, raw)
{
	if(!raw) { return null; }
	if(raw._hydrated) { return raw; }
	const slug = raw.slug || (raw.chunk ? raw.chunk.split("/").pop().replace(/\.js$/i, "") : "");
	const chunk = raw.chunk ? _resolve_Manifest_Chunk_Path(raw.chunk, "hubs") : (slug ? ("JavaScript/Map_Data/hubs/" + slug + ".js") : "");
	const image = raw.image || (slug ? ("Images/Maps/" + slug + "_3d_ortho.webp") : "");
	const hydrated = Object.assign({
		key: hub_Key,
		label: hub_Key,
		zone_Type: "Hub",
		parent_Hub: "",
		region_Group: "Other",
		default_Arrival: "__Teleport__",
		quest_Count: 0,
		hires_3d: true
	}, raw, { chunk: chunk, image: image, _hydrated: true });
	return hydrated;
}

function _hydrate_Quest_Manifest_Entry(quest_Key, raw)
{
	if(!raw) { return null; }
	if(raw._hydrated) { return raw; }
	const gid = raw.geom_Id || raw.id || "";
	const chunk = raw.chunk ? _resolve_Manifest_Chunk_Path(raw.chunk, "quests") : "";
	const image = raw.image || (gid ? ("Images/Quest_Maps/" + gid + ".webp") : "");
	let floor_Images = raw.floor_Images;
	if(!Array.isArray(floor_Images))
	{
		const fc = Number(raw.floor_Count || 0);
		if(fc > 1 && gid)
		{
			floor_Images = [];
			for(let fi = 1; fi <= fc; fi++) { floor_Images.push("Images/Quest_Maps/" + gid + "_f" + fi + ".webp"); }
		}
		else { floor_Images = []; }
	}
	const hydrated = Object.assign({
		key: quest_Key,
		id: gid,
		geom_Id: gid,
		area_Name: quest_Key,
		parent_Hub: "",
		recall_Hub: raw.parent_Hub || "",
		level: 1,
		pack: "",
		hires_3d: true
	}, raw, { chunk: chunk, image: image, floor_Images: floor_Images, _hydrated: true });
	return hydrated;
}

function _escape_Map_Loader_HTML(val)
{
	if(typeof escape_HTML_Attribute === "function") { return escape_HTML_Attribute(val); }
	return String(val ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function __ddoRegisterHubMapChunk(hub_Key, hub_Payload)
{
	if(!hub_Key || !hub_Payload || typeof DDO_HUB_MAP_DATA === "undefined") { return; }
	if(!hub_Payload.ortho_Image && hub_Payload.image) { hub_Payload.ortho_Image = hub_Payload.image; }
	DDO_HUB_MAP_DATA[hub_Key] = hub_Payload;
	const he = get_Hub_Map_Manifest_Entry(hub_Key);
	_touch_Hub_Chunk_LRU(hub_Key, he ? he.chunk : "");
	if(typeof invalidate_Hub_Obstacle_Route_Cache === "function")
	{
		invalidate_Hub_Obstacle_Route_Cache(hub_Key);
	}
	if(typeof _hub_Baked_Door_Min_Map !== "undefined")
	{
		_hub_Baked_Door_Min_Map = null;
	}
}

function __ddoHydrateQuestFromGeometry(q_Entry)
{
	if(!q_Entry || typeof q_Entry !== "object") { return q_Entry; }
	_unpack_Compact_Quest_Cells(q_Entry);
	if(q_Entry.geom_Ref)
	{
		if(_map_Has_Own.call(DDO_QUEST_GEOMETRY_CACHE, q_Entry.geom_Ref))
		{
			const g = _unpack_Compact_Quest_Cells(DDO_QUEST_GEOMETRY_CACHE[q_Entry.geom_Ref]);
			return Object.assign({}, g, q_Entry);
		}
		console.warn("Unresolved quest geometry reference:", q_Entry.geom_Ref, "for quest:", q_Entry.quest_Name || q_Entry.id || "");
	}
	return q_Entry;
}

function __ddoRegisterQuestMapChunk(chunk_Id, payload)
{
	if(!payload || typeof DDO_QUEST_INTERIOR_DATA === "undefined") { return; }
	const g_Keys = (payload.geometries && typeof payload.geometries === "object") ? Object.keys(payload.geometries) : [];
	for(let i = 0; i < g_Keys.length; i++)
	{
		DDO_QUEST_GEOMETRY_CACHE[g_Keys[i]] = _unpack_Compact_Quest_Cells(payload.geometries[g_Keys[i]]);
	}
	const q_Keys = (payload.quests && typeof payload.quests === "object") ? Object.keys(payload.quests) : [];
	for(let i = 0; i < q_Keys.length; i++)
	{
		const k = q_Keys[i];
		DDO_QUEST_INTERIOR_DATA[k] = __ddoHydrateQuestFromGeometry(payload.quests[k]);
	}
	const chunk_Path = chunk_Id ? _resolve_Manifest_Chunk_Path(chunk_Id.endsWith(".js") ? chunk_Id : (chunk_Id + ".js"), "quests") : "";
	if(chunk_Path) { _touch_Quest_Chunk_LRU(chunk_Path, q_Keys, g_Keys); }
}

function load_Script_Once(rel_Path, timeout_Ms = 15000)
{
	return load_Map_Chunk_Script(rel_Path, timeout_Ms);
}

function load_Map_Chunk_Script(rel_Path, timeout_Ms = 15000)
{
	if(!rel_Path) { return Promise.reject(new Error("Missing map chunk path")); }
	if(typeof document === "undefined") { return Promise.reject(new Error("DOM unavailable")); }
	if(_map_Chunk_Loaded.has(rel_Path)) { return Promise.resolve(true); }
	if(_map_Chunk_Promises.has(rel_Path)) { return _map_Chunk_Promises.get(rel_Path); }

	let resolve_Fn = null;
	let reject_Fn = null;
	const p = new Promise(function(resolve, reject)
	{
		resolve_Fn = resolve;
		reject_Fn = reject;
	});
	_map_Chunk_Promises.set(rel_Path, p);

	const script = document.createElement("script");
	script.type = "text/javascript";
	script.async = true;
	script.src = rel_Path;

	let settled = false;
	const cleanup_Script = function()
	{
		script.onload = null;
		script.onerror = null;
		if(script.parentNode) { script.parentNode.removeChild(script); }
	};
	const timer_Id = setTimeout(function()
	{
		if(settled) { return; }
		settled = true;
		_map_Chunk_Promises.delete(rel_Path);
		cleanup_Script();
		reject_Fn(new Error("Timed out loading map chunk: " + rel_Path));
	}, Math.max(3000, Number(timeout_Ms || 15000)));

	script.onload = function()
	{
		if(settled) { return; }
		settled = true;
		clearTimeout(timer_Id);
		_map_Chunk_Loaded.add(rel_Path);
		_map_Chunk_Promises.delete(rel_Path);
		cleanup_Script();
		resolve_Fn(true);
	};
	script.onerror = function()
	{
		if(settled) { return; }
		settled = true;
		clearTimeout(timer_Id);
		_map_Chunk_Promises.delete(rel_Path);
		cleanup_Script();
		reject_Fn(new Error("Failed to load map chunk: " + rel_Path));
	};

	try
	{
		const host = document.head || document.body || document.documentElement;
		if(!host) { throw new Error("No DOM mount element available"); }
		host.appendChild(script);
	}
	catch(err)
	{
		if(!settled)
		{
			settled = true;
			clearTimeout(timer_Id);
			_map_Chunk_Promises.delete(rel_Path);
			cleanup_Script();
			reject_Fn(err);
		}
	}
	return p;
}

function get_Hub_Map_Manifest_Entry(hub_Key)
{
	if(!hub_Key) { return null; }
	if(typeof DDO_HUB_MAP_MANIFEST !== "undefined" && DDO_HUB_MAP_MANIFEST && DDO_HUB_MAP_MANIFEST.hubs && _map_Has_Own.call(DDO_HUB_MAP_MANIFEST.hubs, hub_Key))
	{
		const h = _hydrate_Hub_Manifest_Entry(hub_Key, DDO_HUB_MAP_MANIFEST.hubs[hub_Key]);
		DDO_HUB_MAP_MANIFEST.hubs[hub_Key] = h;
		return h;
	}
	if(typeof DDO_HUB_MAP_DATA !== "undefined" && _map_Has_Own.call(DDO_HUB_MAP_DATA, hub_Key) && DDO_HUB_MAP_DATA[hub_Key])
	{
		const h = DDO_HUB_MAP_DATA[hub_Key];
		return {
			key: hub_Key,
			label: h.label || hub_Key,
			zone_Type: h.zone_Type || "Hub",
			parent_Hub: h.parent_Hub || "",
			region_Group: h.region_Group || "Other",
			default_Arrival: h.default_Arrival || "__Teleport__",
			quest_Count: Array.isArray(h.quests) ? h.quests.length : 0,
			hires_3d: Boolean(h.hires_3d),
			image: h.image || "",
			chunk: ""
		};
	}
	return null;
}

function has_Mapped_Hub(hub_Key)
{
	return Boolean(get_Hub_Map_Manifest_Entry(hub_Key));
}

function get_All_Mapped_Hub_Keys()
{
	if(typeof DDO_HUB_MAP_MANIFEST !== "undefined" && DDO_HUB_MAP_MANIFEST && DDO_HUB_MAP_MANIFEST.hubs)
	{
		return Object.keys(DDO_HUB_MAP_MANIFEST.hubs);
	}
	if(typeof DDO_HUB_MAP_DATA !== "undefined" && DDO_HUB_MAP_DATA)
	{
		return Object.keys(DDO_HUB_MAP_DATA);
	}
	return [];
}

function _ensure_Manifest_Norm_Index()
{
	if(_manifest_Lazy_Norm_Index) { return _manifest_Lazy_Norm_Index; }
	const idx = new Map();
	if(typeof DDO_QUEST_MAP_MANIFEST !== "undefined" && DDO_QUEST_MAP_MANIFEST)
	{
		if(DDO_QUEST_MAP_MANIFEST.norm_Index)
		{
			const nk = Object.keys(DDO_QUEST_MAP_MANIFEST.norm_Index);
			for(let i = 0; i < nk.length; i++) { idx.set(nk[i], DDO_QUEST_MAP_MANIFEST.norm_Index[nk[i]]); }
		}
		if(DDO_QUEST_MAP_MANIFEST.quests)
		{
			const keys = Object.keys(DDO_QUEST_MAP_MANIFEST.quests);
			for(let i = 0; i < keys.length; i++)
			{
				const k = keys[i];
				const kn = k.toLowerCase().replace(/['’]/g, "").replace(/^the\s+/, "").trim();
				if(kn && !idx.has(kn)) { idx.set(kn, k); }
				const kn_No_Tier = kn.replace(/^(?:legendary|epic)\s+/, "").trim();
				if(kn_No_Tier && !idx.has(kn_No_Tier)) { idx.set(kn_No_Tier, k); }
				const qm = DDO_QUEST_MAP_MANIFEST.quests[k];
				const an = String(qm && qm.area_Name || "").toLowerCase().replace(/['’]/g, "").replace(/^the\s+/, "").trim();
				if(an && !idx.has(an)) { idx.set(an, k); }
			}
		}
	}
	_manifest_Lazy_Norm_Index = idx;
	return idx;
}

function resolve_Manifest_Quest_Key(raw_Name)
{
	if(!raw_Name) { return null; }
	const raw = String(raw_Name).trim();
	if(!raw) { return null; }
	if(_manifest_Quest_Key_Cache.has(raw)) { return _manifest_Quest_Key_Cache.get(raw); }

	let resolved = null;
	const has_Man = (typeof DDO_QUEST_MAP_MANIFEST !== "undefined" && DDO_QUEST_MAP_MANIFEST && DDO_QUEST_MAP_MANIFEST.quests);
	if(has_Man)
	{
		if(_map_Has_Own.call(DDO_QUEST_MAP_MANIFEST.quests, raw)) { resolved = raw; }
		else if(DDO_QUEST_MAP_MANIFEST.aliases && _map_Has_Own.call(DDO_QUEST_MAP_MANIFEST.aliases, raw))
		{
			resolved = DDO_QUEST_MAP_MANIFEST.aliases[raw];
		}
		else
		{
			const norm = raw.toLowerCase().replace(/['’]/g, "").replace(/^the\s+/, "").replace(/\s*\((?:heroic|epic|legendary)\)\s*$/i, "").replace(/\s*-\s*epic\s*$/i, "").trim();
			const norm_No_Tier = norm.replace(/^(?:legendary|epic)\s+/, "").trim();
			const n_Idx = _ensure_Manifest_Norm_Index();
			if(n_Idx.has(norm)) { resolved = n_Idx.get(norm); }
			else if(n_Idx.has(norm_No_Tier)) { resolved = n_Idx.get(norm_No_Tier); }
		}
	}
	if(!resolved && typeof DDO_QUEST_INTERIOR_DATA !== "undefined" && DDO_QUEST_INTERIOR_DATA)
	{
		if(_map_Has_Own.call(DDO_QUEST_INTERIOR_DATA, raw)) { resolved = raw; }
		else
		{
			const norm = raw.toLowerCase().replace(/['’]/g, "").replace(/^the\s+/, "").trim();
			const keys = Object.keys(DDO_QUEST_INTERIOR_DATA);
			for(let i = 0; i < keys.length; i++)
			{
				const k = keys[i];
				const kn = k.toLowerCase().replace(/['’]/g, "").replace(/^the\s+/, "").trim();
				const q = DDO_QUEST_INTERIOR_DATA[k];
				const an = String(q && q.area_Name || "").toLowerCase().replace(/['’]/g, "").replace(/^the\s+/, "").trim();
				if(kn === norm || (an && an === norm)) { resolved = k; break; }
			}
		}
	}
	if(has_Man) { _manifest_Quest_Key_Cache.set(raw, resolved); }
	return resolved;
}

function get_Quest_Map_Manifest_Entry(quest_Key)
{
	const key = resolve_Manifest_Quest_Key(quest_Key);
	if(!key) { return null; }
	if(typeof DDO_QUEST_MAP_MANIFEST !== "undefined" && DDO_QUEST_MAP_MANIFEST && DDO_QUEST_MAP_MANIFEST.quests && _map_Has_Own.call(DDO_QUEST_MAP_MANIFEST.quests, key))
	{
		const h = _hydrate_Quest_Manifest_Entry(key, DDO_QUEST_MAP_MANIFEST.quests[key]);
		DDO_QUEST_MAP_MANIFEST.quests[key] = h;
		return h;
	}
	if(typeof DDO_QUEST_INTERIOR_DATA !== "undefined" && _map_Has_Own.call(DDO_QUEST_INTERIOR_DATA, key) && DDO_QUEST_INTERIOR_DATA[key])
	{
		const q = DDO_QUEST_INTERIOR_DATA[key];
		return {
			key: key,
			id: q.id || "",
			area_Name: q.area_Name || key,
			parent_Hub: q.parent_Hub || "",
			recall_Hub: q.recall_Hub || q.parent_Hub || "",
			level: q.level || 1,
			pack: q.pack || "",
			image: q.image || "",
			chunk: "",
			hires_3d: Boolean(q.hires_3d)
		};
	}
	return null;
}

function get_All_Mapped_Quest_Keys()
{
	if(typeof DDO_QUEST_MAP_MANIFEST !== "undefined" && DDO_QUEST_MAP_MANIFEST && DDO_QUEST_MAP_MANIFEST.quests)
	{
		return Object.keys(DDO_QUEST_MAP_MANIFEST.quests);
	}
	if(typeof DDO_QUEST_INTERIOR_DATA !== "undefined" && DDO_QUEST_INTERIOR_DATA)
	{
		return Object.keys(DDO_QUEST_INTERIOR_DATA);
	}
	return [];
}

function render_Map_Loading_State_SVG(title_Text)
{
	const svg_El = document.getElementById("hm_Overlay_SVG");
	if(!svg_El) { return; }
	const W = 900, H = 560;
	svg_El.setAttribute("viewBox", "0 0 " + W + " " + H);
	svg_El.style.aspectRatio = W + " / " + H;
	const safe_Txt = _escape_Map_Loader_HTML(title_Text || "Loading map…");
	svg_El.innerHTML = "<rect x = \"0\" y = \"0\" width = \"" + W + "\" height = \"" + H + "\" fill = \"#0b1120\"/>"
		+ "<rect x = \"270\" y = \"230\" width = \"360\" height = \"92\" rx = \"10\" fill = \"rgba(15,23,42,0.95)\" stroke = \"#38bdf8\" stroke-width = \"1.5\"/>"
		+ "<text x = \"450\" y = \"268\" text-anchor = \"middle\" font-size = \"15\" font-weight = \"700\" fill = \"#e2e8f0\">🗺 " + safe_Txt + "</text>"
		+ "<text x = \"450\" y = \"294\" text-anchor = \"middle\" font-size = \"11.5\" fill = \"#94a3b8\">Preparing 3D map geometry &amp; route grid…</text>";
}

function render_Map_Error_State_SVG(title_Text, detail_Text)
{
	const svg_El = document.getElementById("hm_Overlay_SVG");
	if(!svg_El) { return; }
	const W = 900, H = 560;
	svg_El.setAttribute("viewBox", "0 0 " + W + " " + H);
	svg_El.style.aspectRatio = W + " / " + H;
	const safe_Title = _escape_Map_Loader_HTML(title_Text || "Unable to load map");
	const safe_Det = _escape_Map_Loader_HTML(detail_Text || "Check your connection or click Retry below.");
	svg_El.innerHTML = "<rect x = \"0\" y = \"0\" width = \"" + W + "\" height = \"" + H + "\" fill = \"#0b1120\"/>"
		+ "<rect x = \"225\" y = \"210\" width = \"450\" height = \"136\" rx = \"10\" fill = \"rgba(15,23,42,0.96)\" stroke = \"#f87171\" stroke-width = \"1.6\"/>"
		+ "<text x = \"450\" y = \"246\" text-anchor = \"middle\" font-size = \"15\" font-weight = \"700\" fill = \"#fca5a5\">⚠ " + safe_Title + "</text>"
		+ "<text x = \"450\" y = \"272\" text-anchor = \"middle\" font-size = \"11.5\" fill = \"#cbd5e1\">" + safe_Det + "</text>"
		+ "<g style = \"cursor:pointer;\" onclick = \"if(typeof render_Hub_Map_Tab === 'function'){ render_Hub_Map_Tab(); }\">"
		+ "<rect x = \"385\" y = \"292\" width = \"130\" height = \"32\" rx = \"6\" fill = \"#0284c7\" stroke = \"#38bdf8\" stroke-width = \"1.2\"/>"
		+ "<text x = \"450\" y = \"313\" text-anchor = \"middle\" font-size = \"12.5\" font-weight = \"700\" fill = \"#ffffff\">↻ Retry Load</text>"
		+ "</g>";
}

function ensure_Hub_Map_Loaded(hub_Key)
{
	if(!hub_Key) { return Promise.resolve(null); }
	if(typeof DDO_HUB_MAP_DATA !== "undefined" && _map_Has_Own.call(DDO_HUB_MAP_DATA, hub_Key) && DDO_HUB_MAP_DATA[hub_Key])
	{
		_touch_Hub_Chunk_LRU(hub_Key, "");
		return Promise.resolve(DDO_HUB_MAP_DATA[hub_Key]);
	}
	const entry = get_Hub_Map_Manifest_Entry(hub_Key);
	if(!entry || !entry.chunk)
	{
		return Promise.resolve(null);
	}
	return load_Map_Chunk_Script(entry.chunk).then(function()
	{
		const loaded = (typeof DDO_HUB_MAP_DATA !== "undefined" && _map_Has_Own.call(DDO_HUB_MAP_DATA, hub_Key)) ? DDO_HUB_MAP_DATA[hub_Key] : null;
		if(!loaded)
		{
			_map_Chunk_Loaded.delete(entry.chunk);
			return Promise.reject(new Error("Map chunk loaded without registering hub: " + hub_Key));
		}
		_touch_Hub_Chunk_LRU(hub_Key, entry.chunk);
		return loaded;
	});
}

function ensure_Quest_Interior_Loaded(quest_Key)
{
	const canonical = resolve_Manifest_Quest_Key(quest_Key);
	if(!canonical) { return Promise.resolve(null); }
	const entry = get_Quest_Map_Manifest_Entry(canonical);
	if(typeof DDO_QUEST_INTERIOR_DATA !== "undefined" && _map_Has_Own.call(DDO_QUEST_INTERIOR_DATA, canonical) && DDO_QUEST_INTERIOR_DATA[canonical])
	{
		if(entry && entry.chunk) { _touch_Quest_Chunk_LRU(entry.chunk); }
		return Promise.resolve(DDO_QUEST_INTERIOR_DATA[canonical]);
	}
	if(!entry || !entry.chunk)
	{
		return Promise.resolve(null);
	}
	return load_Map_Chunk_Script(entry.chunk).then(function()
	{
		const loaded = (typeof DDO_QUEST_INTERIOR_DATA !== "undefined" && _map_Has_Own.call(DDO_QUEST_INTERIOR_DATA, canonical)) ? DDO_QUEST_INTERIOR_DATA[canonical] : null;
		if(!loaded)
		{
			_map_Chunk_Loaded.delete(entry.chunk);
			return Promise.reject(new Error("Map chunk loaded without registering quest: " + canonical));
		}
		_touch_Quest_Chunk_LRU(entry.chunk);
		return loaded;
	});
}

/* ---------- On-Demand Lazy Script Groups (Works on file:/// and GitHub Pages) ---------- */
const _LAZY_SCRIPT_GROUPS = {
	puzzle_solver:    ["JavaScript/dat_Puzzle_Atlas.js", "JavaScript/puzzle_Solver.js"],
	gear_planner:     ["JavaScript/item_Tooltips.js", "JavaScript/gear_Planner.js"],
	combat_calc:      ["JavaScript/monster_Bestiary_Details.js", "JavaScript/combat_Ability_Data.js", "JavaScript/rotation_Optimizer.js", "JavaScript/combat_Calculator.js"],
	level_planner:    ["JavaScript/level_Planner.js"],
	map_downloader:   ["JavaScript/map_Downloader.js"],
	item_tooltips:    ["JavaScript/item_Tooltips.js"],
	bestiary_details: ["JavaScript/monster_Bestiary_Details.js"],
	legacy_items:     ["JavaScript/dat_Legacy_Items.js"]
};

function _is_Lazy_Script_Already_Global(rel_Path)
{
	if(rel_Path === "JavaScript/item_Tooltips.js") { return typeof ITEM_TOOLTIPS !== "undefined"; }
	if(rel_Path === "JavaScript/monster_Bestiary_Details.js") { return Boolean(window._monster_Bestiary_Details_Hydrated); }
	if(rel_Path === "JavaScript/dat_Puzzle_Atlas.js") { return typeof DDO_DAT_PUZZLE_ATLAS !== "undefined"; }
	if(rel_Path === "JavaScript/puzzle_Solver.js") { return typeof open_Puzzle_Solver_Modal === "function"; }
	if(rel_Path === "JavaScript/gear_Planner.js") { return typeof render_Gear_Planner_Tab === "function"; }
	if(rel_Path === "JavaScript/combat_Ability_Data.js") { return typeof DDO_CORE_ABILITIES !== "undefined"; }
	if(rel_Path === "JavaScript/rotation_Optimizer.js") { return typeof simulate_Ability_Rotation === "function"; }
	if(rel_Path === "JavaScript/combat_Calculator.js") { return typeof render_Combat_Calculator_Tab === "function"; }
	if(rel_Path === "JavaScript/level_Planner.js") { return typeof render_Level_Planner_Tab === "function"; }
	if(rel_Path === "JavaScript/map_Downloader.js") { return typeof download_Current_Map_Image === "function"; }
	if(rel_Path === "JavaScript/dat_Legacy_Items.js") { return typeof DAT_LEGACY_ITEM_PROFILES !== "undefined"; }
	return false;
}

function ensure_Lazy_Script_Group(group_Name)
{
	const list = _LAZY_SCRIPT_GROUPS[group_Name];
	if(!Array.isArray(list) || list.length === 0) { return Promise.resolve(true); }
	let chain = Promise.resolve(true);
	for(let i = 0; i < list.length; i++)
	{
		const rel = list[i];
		chain = chain.then(function()
		{
			if(_is_Lazy_Script_Already_Global(rel))
			{
				_map_Chunk_Loaded.add(rel);
				return true;
			}
			return load_Script_Once(rel, 20000);
		});
	}
	return chain;
}

function lazy_Open_Puzzle_Solver(quest_Name = "")
{
	return ensure_Lazy_Script_Group("puzzle_solver").then(function()
	{
		if(typeof open_Puzzle_Solver_Modal === "function") { open_Puzzle_Solver_Modal(quest_Name); }
	}).catch(function(err)
	{
		console.warn("Failed to load Puzzle Solver:", err);
		if(typeof show_Toast_Message === "function") { show_Toast_Message("Could not load Puzzle Solver module."); }
	});
}

function lazy_Toggle_Map_Download_Menu(ev)
{
	if(ev && typeof ev.stopPropagation === "function") { ev.stopPropagation(); }
	return ensure_Lazy_Script_Group("map_downloader").then(function()
	{
		if(typeof toggle_Map_Download_Menu === "function") { toggle_Map_Download_Menu(null); }
	}).catch(function(err)
	{
		console.warn("Failed to load Map Downloader:", err);
	});
}

function lazy_Download_Current_Map()
{
	return ensure_Lazy_Script_Group("map_downloader").then(function()
	{
		if(typeof download_Current_Map_Image === "function") { return download_Current_Map_Image(); }
	});
}

function lazy_Download_Batch_Maps(scope = "all")
{
	return ensure_Lazy_Script_Group("map_downloader").then(function()
	{
		if(typeof download_Batch_Maps_ZIP === "function") { return download_Batch_Maps_ZIP(scope); }
	});
}

function lazy_Import_Gear_To_Combat_Calc()
{
	return ensure_Lazy_Script_Group("combat_calc").then(function()
	{
		if(typeof import_Gear_Planner_Into_Combat_Calc === "function") { import_Gear_Planner_Into_Combat_Calc(); }
		if(typeof switch_Planners_Tab === "function") { switch_Planners_Tab("combat_calc"); }
	});
}

function lazy_Auto_Build_Rotation_From_All_Planners(opts)
{
	const o = opts || {};
	return ensure_Lazy_Script_Group("level_planner")
		.then(function() { return ensure_Lazy_Script_Group("gear_planner"); })
		.then(function() { return ensure_Lazy_Script_Group("combat_calc"); })
		.then(function()
		{
			if(o.open_Rotation_Subtab && typeof combat_Calc_State !== "undefined" && combat_Calc_State)
			{
				combat_Calc_State.active_Subtab = "rotation";
			}
			if(typeof auto_Build_Rotation_From_Planners === "function")
			{
				auto_Build_Rotation_From_Planners(o);
			}
			if(o.switch_Tab !== false && typeof switch_Planners_Tab === "function")
			{
				switch_Planners_Tab("combat_calc");
			}
		});
}

function lazy_Push_Rotation_Weights_To_Gear_Planner()
{
	return ensure_Lazy_Script_Group("gear_planner")
		.then(function() { return ensure_Lazy_Script_Group("combat_calc"); })
		.then(function()
		{
			if(typeof get_Live_Rotation_Weights_For_Gear_Planner === "function" && typeof apply_Rotation_Weights_To_Gear_Planner === "function")
			{
				const w = get_Live_Rotation_Weights_For_Gear_Planner();
				apply_Rotation_Weights_To_Gear_Planner(w);
			}
			if(typeof switch_Planners_Tab === "function") { switch_Planners_Tab("gear_planner"); }
		});
}

function lazy_Pull_Rotation_Weights_Into_Gear_Planner(auto_Build_First)
{
	return ensure_Lazy_Script_Group("level_planner")
		.then(function() { return ensure_Lazy_Script_Group("gear_planner"); })
		.then(function() { return ensure_Lazy_Script_Group("combat_calc"); })
		.then(function()
		{
			if(auto_Build_First && typeof auto_Build_Rotation_From_Planners === "function")
			{
				auto_Build_Rotation_From_Planners({ silent: true });
			}
			const rows = (typeof table_Body_Array !== "undefined" && Array.isArray(table_Body_Array)) ? table_Body_Array : [];
			let sel_Row = null;
			if(typeof combat_Calc_State !== "undefined" && combat_Calc_State && combat_Calc_State.selected_Row_ID)
			{
				sel_Row = rows.find(r => typeof get_Row_ID === "function" && get_Row_ID(r) === combat_Calc_State.selected_Row_ID) || null;
			}
			if(!sel_Row && rows.length > 0)
			{
				const ml = (typeof gear_Planner_State !== "undefined" && gear_Planner_State) ? Number(gear_Planner_State.max_ML || 15) : 15;
				sel_Row = rows.find(r => r.adventure_Type !== "Adventure Area" && Math.abs(Number(r.level || 1) - ml) <= 2) || rows[0];
			}
			if(typeof simulate_Ability_Rotation === "function" && typeof compute_Rotation_Marginal_Sensitivity === "function")
			{
				const sim = simulate_Ability_Rotation(sel_Row);
				const sens = compute_Rotation_Marginal_Sensitivity(sel_Row, sim);
				if(typeof apply_Rotation_Weights_To_Gear_Planner === "function")
				{
					apply_Rotation_Weights_To_Gear_Planner(sens);
				}
			}
		});
}
