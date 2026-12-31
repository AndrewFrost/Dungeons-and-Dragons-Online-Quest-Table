/* Single-Map & Full Batch ZIP Map Downloader (Zero-Dependency Streaming / STORE-Mode ZIP Builder) */

let _map_Zip_Download_In_Progress = false;
let _map_Zip_Abort_Controller = null;
const _map_Active_Object_Urls = new Set();

// Slice-by-4 CRC32 tables (~4x faster on 100+ MB ZIP archives)
const _CRC32_S4 = (function()
{
	const t0 = new Uint32Array(256);
	const t1 = new Uint32Array(256);
	const t2 = new Uint32Array(256);
	const t3 = new Uint32Array(256);
	for(let i = 0; i < 256; i++)
	{
		let c = i;
		for(let k = 0; k < 8; k++) { c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); }
		t0[i] = c >>> 0;
	}
	for(let i = 0; i < 256; i++)
	{
		t1[i] = (t0[i] >>> 8) ^ t0[t0[i] & 0xFF];
		t2[i] = (t1[i] >>> 8) ^ t0[t1[i] & 0xFF];
		t3[i] = (t2[i] >>> 8) ^ t0[t2[i] & 0xFF];
	}
	return [t0, t1, t2, t3];
})();

function compute_CRC32_Uint8(bytes)
{
	const t0 = _CRC32_S4[0], t1 = _CRC32_S4[1], t2 = _CRC32_S4[2], t3 = _CRC32_S4[3];
	let crc = 0xFFFFFFFF;
	const n = bytes.length;
	let i = 0;
	const lim = n - 3;
	while(i < lim)
	{
		crc ^= (bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24));
		crc = t3[crc & 0xFF] ^ t2[(crc >>> 8) & 0xFF] ^ t1[(crc >>> 16) & 0xFF] ^ t0[(crc >>> 24) & 0xFF];
		i += 4;
	}
	while(i < n)
	{
		crc = t0[(crc ^ bytes[i++]) & 0xFF] ^ (crc >>> 8);
	}
	return (crc ^ 0xFFFFFFFF) >>> 0;
}

function _sanitize_Zip_Entry_Path(raw_Path, idx)
{
	let p = String(raw_Path || ("map_" + idx + ".webp")).replace(/\\/g, "/");
	const segs = p.split("/").filter(s => s && s !== "." && s !== "..");
	return segs.length > 0 ? segs.join("/") : ("map_" + idx + ".webp");
}

function _get_Dos_Date_Time()
{
	const now = new Date();
	const dos_Time = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
	const dos_Date = (((Math.max(1980, now.getFullYear()) - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
	return { dos_Time: dos_Time, dos_Date: dos_Date };
}

function _build_Zip_Entry_Headers(name_Bytes, crc, size, offset, dos_Time, dos_Date)
{
	if(name_Bytes.length > 65535) { throw new Error("ZIP filename exceeds 65535 bytes"); }
	if(size > 0xFFFFFFFF || offset > 0xFFFFFFFF) { throw new Error("Archive exceeds standard ZIP32 4 GiB limit"); }

	const lfh = new Uint8Array(30 + name_Bytes.length);
	const lv = new DataView(lfh.buffer);
	lv.setUint32(0, 0x04034b50, true); // Local file header signature
	lv.setUint16(4, 20, true);         // Version needed
	lv.setUint16(6, 0x0800, true);     // UTF-8 filename flag
	lv.setUint16(8, 0, true);          // Method: 0 (STORE)
	lv.setUint16(10, dos_Time, true);
	lv.setUint16(12, dos_Date, true);
	lv.setUint32(14, crc >>> 0, true);
	lv.setUint32(18, size >>> 0, true);
	lv.setUint32(22, size >>> 0, true);
	lv.setUint16(26, name_Bytes.length, true);
	lv.setUint16(28, 0, true);
	lfh.set(name_Bytes, 30);

	const cdh = new Uint8Array(46 + name_Bytes.length);
	const cv = new DataView(cdh.buffer);
	cv.setUint32(0, 0x02014b50, true); // Central directory header signature
	cv.setUint16(4, 20, true);
	cv.setUint16(6, 20, true);
	cv.setUint16(8, 0x0800, true);
	cv.setUint16(10, 0, true);
	cv.setUint16(12, dos_Time, true);
	cv.setUint16(14, dos_Date, true);
	cv.setUint32(16, crc >>> 0, true);
	cv.setUint32(20, size >>> 0, true);
	cv.setUint32(24, size >>> 0, true);
	cv.setUint16(28, name_Bytes.length, true);
	cv.setUint16(30, 0, true);
	cv.setUint16(32, 0, true);
	cv.setUint16(34, 0, true);
	cv.setUint16(36, 0, true);
	cv.setUint32(38, 0, true);
	cv.setUint32(42, offset >>> 0, true);
	cdh.set(name_Bytes, 46);

	return { lfh: lfh, cdh: cdh };
}

function _build_Zip_EOCD(entry_Count, cd_Size, cd_Offset)
{
	if(entry_Count > 65535) { throw new Error("ZIP entry count exceeds ZIP32 limit (65535)"); }
	if(cd_Size > 0xFFFFFFFF || cd_Offset > 0xFFFFFFFF) { throw new Error("Archive exceeds standard ZIP32 4 GiB limit"); }
	const eocd = new Uint8Array(22);
	const ev = new DataView(eocd.buffer);
	ev.setUint32(0, 0x06054b50, true);
	ev.setUint16(4, 0, true);
	ev.setUint16(6, 0, true);
	ev.setUint16(8, entry_Count, true);
	ev.setUint16(10, entry_Count, true);
	ev.setUint32(12, cd_Size >>> 0, true);
	ev.setUint32(16, cd_Offset >>> 0, true);
	ev.setUint16(20, 0, true);
	return eocd;
}

function build_Store_Zip_Blob(entries)
{
	// Standalone helper kept for compatibility (builds a STORE method=0 ZIP Blob with full ZIP32 safety checks)
	const enc = new TextEncoder();
	const dt = _get_Dos_Date_Time();
	const used_Names = new Set();
	const parts = [];
	const central = [];
	let offset = 0;

	for(let i = 0; i < entries.length; i++)
	{
		const e = entries[i];
		let safe_Name = _sanitize_Zip_Entry_Path(e.name, i);
		if(used_Names.has(safe_Name.toLowerCase()))
		{
			const dot = safe_Name.lastIndexOf(".");
			let n = 2;
			while(used_Names.has((dot > 0 ? (safe_Name.slice(0, dot) + "_" + n + safe_Name.slice(dot)) : (safe_Name + "_" + n)).toLowerCase())) { n++; }
			safe_Name = dot > 0 ? (safe_Name.slice(0, dot) + "_" + n + safe_Name.slice(dot)) : (safe_Name + "_" + n);
		}
		used_Names.add(safe_Name.toLowerCase());
		const name_Bytes = enc.encode(safe_Name);
		const data = e.data instanceof Uint8Array ? e.data : new Uint8Array(e.data);
		const crc = compute_CRC32_Uint8(data);
		const size = data.length;
		const hdrs = _build_Zip_Entry_Headers(name_Bytes, crc, size, offset, dt.dos_Time, dt.dos_Date);
		parts.push(hdrs.lfh, data);
		central.push(hdrs.cdh);
		offset += hdrs.lfh.length + size;
	}

	let cd_Size = 0;
	for(let i = 0; i < central.length; i++) { cd_Size += central[i].length; }
	const eocd = _build_Zip_EOCD(entries.length, cd_Size, offset);
	return new Blob(parts.concat(central, [eocd]), { type: "application/zip" });
}

function _register_Temp_Object_Url(obj_Url, revoke_Ms)
{
	_map_Active_Object_Urls.add(obj_Url);
	setTimeout(function()
	{
		if(_map_Active_Object_Urls.has(obj_Url))
		{
			_map_Active_Object_Urls.delete(obj_Url);
			URL.revokeObjectURL(obj_Url);
		}
	}, revoke_Ms || 15000);
}

function trigger_File_Download_Url(url, filename)
{
	const is_File_Proto = (typeof window !== "undefined" && window.location && window.location.protocol === "file:");
	const is_Blob_Url = /^blob:/i.test(String(url || ""));
	const a = document.createElement("a");
	a.href = url;
	if(is_File_Proto && !is_Blob_Url)
	{
		// Browsers ignore <a download> on cross-origin file:/// URLs; open in a new tab so we never navigate away from the app!
		a.target = "_blank";
	}
	else
	{
		a.download = filename || "ddo_map.webp";
	}
	a.rel = "noopener";
	document.body.appendChild(a);
	a.click();
	setTimeout(function()
	{
		if(a.parentNode) { a.parentNode.removeChild(a); }
	}, 250);
}

function get_Active_Map_Download_Info()
{
	const layer = (typeof active_Hub_Map_View_Layer !== "undefined") ? active_Hub_Map_View_Layer : "world";
	if(layer === "world")
	{
		return { kind: "atlas_svg", url: "", filename: "ddo_world_atlas.svg", label: "DDO World Atlas (.svg)" };
	}
	if(layer === "quest")
	{
		const qk = (typeof active_Quest_Interior_Key !== "undefined") ? active_Quest_Interior_Key : "";
		const q = (typeof DDO_QUEST_INTERIOR_DATA !== "undefined" && qk) ? DDO_QUEST_INTERIOR_DATA[qk] : null;
		if(q && q.schematic_Mode === "pit_vertical" && typeof quest_Interior_Pit_Schematic_Active !== "undefined" && quest_Interior_Pit_Schematic_Active)
		{
			return { kind: "overlay_svg", url: "", filename: "the_pit_vertical_schematic.svg", label: "The Pit — Vertical Schematic (.svg)" };
		}
		const f_Val = (typeof active_Quest_Interior_Floor_Id !== "undefined" && active_Quest_Interior_Floor_Id)
			? String(active_Quest_Interior_Floor_Id)
			: "all";
		if(q)
		{
			let img = q.image || "";
			let fl_Suffix = "";
			if(f_Val && f_Val !== "all" && Array.isArray(q.floors))
			{
				const fl = q.floors.find(f => f.id === f_Val);
				if(fl && fl.image) { img = fl.image; fl_Suffix = "_" + fl.id; }
			}
			const fname = (q.id || "quest_map") + fl_Suffix + ".webp";
			return { kind: "image", url: img, filename: fname, label: (q.quest_Name || qk) + (fl_Suffix ? (" (" + f_Val + ")") : "") };
		}
		const qm = (typeof get_Quest_Map_Manifest_Entry === "function" && qk) ? get_Quest_Map_Manifest_Entry(qk) : null;
		if(qm && (qm.image || qm.geom_Id))
		{
			const img = qm.image || ("Images/Quest_Maps/" + qm.geom_Id + ".webp");
			return { kind: "image", url: img, filename: (qm.id || qm.geom_Id || "quest_map") + ".webp", label: qk };
		}
		return null;
	}
	// Hub / Wilderness layer
	const hk = (typeof active_Hub_Map_Key !== "undefined") ? active_Hub_Map_Key : "";
	const h = (typeof DDO_HUB_MAP_DATA !== "undefined" && hk) ? DDO_HUB_MAP_DATA[hk] : null;
	if(h && (h.image || h.ortho_Image))
	{
		const img = h.image || h.ortho_Image;
		const base = img.split("/").pop() || "hub_map.webp";
		return { kind: "image", url: img, filename: base, label: h.label || hk };
	}
	const hm = (typeof get_Hub_Map_Manifest_Entry === "function" && hk) ? get_Hub_Map_Manifest_Entry(hk) : null;
	if(hm && hm.image)
	{
		return { kind: "image", url: hm.image, filename: hm.image.split("/").pop(), label: hm.label || hk };
	}
	return null;
}

function _collect_Embedded_SVG_CSS(is_Dark)
{
	const rules = [];
	const wanted = /\.hm_Atlas_|\.hm_Reg_|\.hm_World_|\.pit_Schem_/;
	try
	{
		for(let s = 0; s < document.styleSheets.length; s++)
		{
			let css_Rules = null;
			try { css_Rules = document.styleSheets[s].cssRules; } catch(e) { continue; }
			if(!css_Rules) { continue; }
			for(let r = 0; r < css_Rules.length; r++)
			{
				const rule = css_Rules[r];
				if(!rule || !rule.selectorText || !wanted.test(rule.selectorText)) { continue; }
				const sel = rule.selectorText;
				const is_Dark_Rule = /body\.dark_Mode\b/.test(sel);
				if(is_Dark_Rule && !is_Dark) { continue; }
				const clean_Sel = sel.replace(/body\.dark_Mode\s+/g, "").replace(/body\s+/g, "");
				rules.push(clean_Sel + " { " + rule.style.cssText + " }");
			}
		}
	}
	catch(e) { /* stylesheet cross-origin safe fallback below */ }
	if(rules.length === 0)
	{
		const bg = is_Dark ? "#0b1120" : "#f4e8d1";
		const fg = is_Dark ? "#e2e8f0" : "#1e293b";
		rules.push("svg { font-family: 'Segoe UI', system-ui, sans-serif; background: " + bg + "; color: " + fg + "; }");
		rules.push(".hm_Atlas_Frame { fill: " + bg + "; stroke: " + (is_Dark ? "#334155" : "#b89f74") + "; stroke-width: 2; }");
		rules.push(".hm_Atlas_Region { fill: " + (is_Dark ? "rgba(30,41,59,0.55)" : "rgba(255,250,240,0.65)") + "; stroke: " + (is_Dark ? "#475569" : "#c7b28b") + "; stroke-width: 1.5; }");
		rules.push(".hm_Atlas_Xendrik_Zone { fill: " + (is_Dark ? "rgba(15,23,42,0.45)" : "rgba(236,222,194,0.55)") + "; stroke: " + (is_Dark ? "#334155" : "#bfa87e") + "; stroke-width: 1; }");
		rules.push(".hm_Atlas_Circle { fill: " + (is_Dark ? "#1e293b" : "#fffaf0") + "; stroke: #38bdf8; stroke-width: 2; }");
		rules.push(".hm_Atlas_Edge { fill: none; stroke: " + (is_Dark ? "#64748b" : "#8b7355") + "; stroke-width: 1.5; opacity: 0.72; }");
		rules.push(".hm_Atlas_Route_Halo { fill: none; stroke: rgba(2,6,23,0.75); stroke-width: 5.5; }");
		rules.push("text { fill: " + fg + "; }");
	}
	return rules.join("\n");
}

function _strip_SVG_Interactive_Noise(svg_Clone)
{
	const hit_Els = svg_Clone.querySelectorAll(".hm_Atlas_Edge_Hit");
	for(let i = 0; i < hit_Els.length; i++) { hit_Els[i].parentNode.removeChild(hit_Els[i]); }
	const all_Els = svg_Clone.querySelectorAll("*");
	for(let i = 0; i < all_Els.length; i++)
	{
		const el = all_Els[i];
		for(let a = el.attributes.length - 1; a >= 0; a--)
		{
			if(/^on/i.test(el.attributes[a].name))
			{
				el.removeAttribute(el.attributes[a].name);
			}
		}
	}
}

async function _inline_SVG_Images_As_Data_URIs(svg_Clone)
{
	const is_File_Proto = (typeof window !== "undefined" && window.location && window.location.protocol === "file:");
	const imgs = Array.from(svg_Clone.querySelectorAll("image"));
	if(imgs.length === 0) { return; }
	const cache = new Map();

	async function load_Data_URI(href)
	{
		if(cache.has(href)) { return cache.get(href); }
		try
		{
			const resp = await fetch(href);
			if(!resp.ok) { cache.set(href, ""); return ""; }
			const blob = await resp.blob();
			const uri = await new Promise(function(resolve)
			{
				const fr = new FileReader();
				fr.onloadend = function() { resolve(typeof fr.result === "string" ? fr.result : ""); };
				fr.onerror = function() { resolve(""); };
				fr.readAsDataURL(blob);
			});
			cache.set(href, uri);
			return uri;
		}
		catch(e)
		{
			cache.set(href, "");
			return "";
		}
	}

	const hrefs_Needed = new Set();
	for(let i = 0; i < imgs.length; i++)
	{
		const href = imgs[i].getAttribute("href") || imgs[i].getAttribute("xlink:href") || "";
		if(href && !/^data:/i.test(href) && !is_File_Proto) { hrefs_Needed.add(href); }
	}
	if(hrefs_Needed.size > 0)
	{
		await Promise.all(Array.from(hrefs_Needed).map(h => load_Data_URI(h)));
	}
	for(let i = 0; i < imgs.length; i++)
	{
		const im = imgs[i];
		const href = im.getAttribute("href") || im.getAttribute("xlink:href") || "";
		if(!href || /^data:/i.test(href)) { continue; }
		const data_Uri = is_File_Proto ? "" : (cache.get(href) || "");
		if(data_Uri)
		{
			im.setAttribute("href", data_Uri);
			im.removeAttribute("xlink:href");
		}
		else
		{
			// Replace broken relative file image with a clean vector medallion dot
			const x = Number(im.getAttribute("x") || 0);
			const y = Number(im.getAttribute("y") || 0);
			const w = Number(im.getAttribute("width") || 18);
			const h = Number(im.getAttribute("height") || 18);
			const ns = "http://www.w3.org/2000/svg";
			const c = document.createElementNS(ns, "circle");
			c.setAttribute("cx", (x + w * 0.5).toFixed(1));
			c.setAttribute("cy", (y + h * 0.5).toFixed(1));
			c.setAttribute("r", Math.max(3.5, Math.min(w, h) * 0.32).toFixed(1));
			c.setAttribute("fill", "#38bdf8");
			c.setAttribute("stroke", "#0f172a");
			c.setAttribute("stroke-width", "1.2");
			if(im.parentNode) { im.parentNode.replaceChild(c, im); }
		}
	}
}

async function build_Standalone_SVG_Blob(svg_Id, default_W, default_H)
{
	const svg = document.getElementById(svg_Id);
	if(!svg) { return null; }
	const clone = svg.cloneNode(true);
	const is_Dark = Boolean(document.body && document.body.classList.contains("dark_Mode"));
	clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
	clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
	clone.setAttribute("viewBox", "0 0 " + default_W + " " + default_H);
	clone.setAttribute("width", String(default_W));
	clone.setAttribute("height", String(default_H));
	clone.removeAttribute("style");
	_strip_SVG_Interactive_Noise(clone);
	await _inline_SVG_Images_As_Data_URIs(clone);

	const css_Txt = _collect_Embedded_SVG_CSS(is_Dark);
	const style_El = document.createElementNS("http://www.w3.org/2000/svg", "style");
	style_El.textContent = "\n" + css_Txt + "\n";
	clone.insertBefore(style_El, clone.firstChild);

	const xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" + new XMLSerializer().serializeToString(clone);
	return new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
}

async function download_Current_Map_Image()
{
	const info = get_Active_Map_Download_Info();
	if(!info)
	{
		if(typeof show_Toast_Message === "function") { show_Toast_Message("Open a mapped Hub or Quest first to download its image.", 2400); }
		return;
	}
	if(info.kind === "atlas_svg" || info.kind === "overlay_svg")
	{
		const svg_Id = info.kind === "atlas_svg" ? "hm_World_SVG" : "hm_Overlay_SVG";
		const def_W = info.kind === "atlas_svg" ? 1584 : 900;
		const def_H = info.kind === "atlas_svg" ? 880 : 668;
		const blob = await build_Standalone_SVG_Blob(svg_Id, def_W, def_H);
		if(!blob) { return; }
		const obj_Url = URL.createObjectURL(blob);
		trigger_File_Download_Url(obj_Url, info.filename);
		_register_Temp_Object_Url(obj_Url, 15000);
		if(typeof show_Toast_Message === "function") { show_Toast_Message("Downloaded standalone " + info.label, 2400); }
		close_Map_Download_Menu();
		return;
	}
	if(!info.url) { return; }
	const is_File_Proto = (typeof window !== "undefined" && window.location && window.location.protocol === "file:");
	trigger_File_Download_Url(info.url, info.filename);
	if(typeof show_Toast_Message === "function")
	{
		const msg = is_File_Proto
			? ("Opened " + info.filename + " in a new tab (right-click → Save Image As; local file: " + info.url + ")")
			: ("Downloading " + info.label + " (" + info.filename + ")");
		show_Toast_Message(msg, is_File_Proto ? 4200 : 2400);
	}
	close_Map_Download_Menu();
}

const _batch_Target_Cache = new Map();

function collect_Batch_Map_Image_Targets(scope = "all")
{
	const hub_Man_Raw = (typeof DDO_HUB_MAP_MANIFEST !== "undefined" && DDO_HUB_MAP_MANIFEST && DDO_HUB_MAP_MANIFEST.hubs) ? DDO_HUB_MAP_MANIFEST.hubs : {};
	const q_Man_Raw = (typeof DDO_QUEST_MAP_MANIFEST !== "undefined" && DDO_QUEST_MAP_MANIFEST && DDO_QUEST_MAP_MANIFEST.quests) ? DDO_QUEST_MAP_MANIFEST.quests : {};
	const cache_Key = scope + "|" + Object.keys(hub_Man_Raw).length + "|" + Object.keys(q_Man_Raw).length;
	if(_batch_Target_Cache.has(cache_Key)) { return _batch_Target_Cache.get(cache_Key); }

	const seen_Url = new Set();
	const seen_Zip = new Set();
	const out = [];
	const add = (rel_Path, zip_Path) =>
	{
		if(!rel_Path || seen_Url.has(rel_Path)) { return; }
		seen_Url.add(rel_Path);
		let safe_Zip = _sanitize_Zip_Entry_Path(zip_Path, out.length);
		if(seen_Zip.has(safe_Zip.toLowerCase()))
		{
			const dot = safe_Zip.lastIndexOf(".");
			let n = 2;
			while(seen_Zip.has((dot > 0 ? (safe_Zip.slice(0, dot) + "_" + n + safe_Zip.slice(dot)) : (safe_Zip + "_" + n)).toLowerCase())) { n++; }
			safe_Zip = dot > 0 ? (safe_Zip.slice(0, dot) + "_" + n + safe_Zip.slice(dot)) : (safe_Zip + "_" + n);
		}
		seen_Zip.add(safe_Zip.toLowerCase());
		out.push({ url: rel_Path, zip_Name: safe_Zip });
	};

	if(scope === "all" || scope === "hubs")
	{
		const h_Keys = Object.keys(hub_Man_Raw);
		for(let i = 0; i < h_Keys.length; i++)
		{
			const hk = h_Keys[i];
			const he = typeof get_Hub_Map_Manifest_Entry === "function" ? get_Hub_Map_Manifest_Entry(hk) : hub_Man_Raw[hk];
			const loaded = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[hk] : null;
			const img = (loaded && (loaded.image || loaded.ortho_Image))
				|| (he && he.image)
				|| (he && he.chunk ? ("Images/Maps/" + he.chunk.split("/").pop().replace(/\.js$/i, "") + "_3d_ortho.webp") : "");
			if(img)
			{
				add(img, "Hubs/" + img.split("/").pop());
			}
		}
	}

	if(scope === "all" || scope === "quests")
	{
		const q_Keys = Object.keys(q_Man_Raw);
		for(let i = 0; i < q_Keys.length; i++)
		{
			const qk = q_Keys[i];
			const qe = typeof get_Quest_Map_Manifest_Entry === "function" ? get_Quest_Map_Manifest_Entry(qk) : q_Man_Raw[qk];
			const loaded = (typeof DDO_QUEST_INTERIOR_DATA !== "undefined") ? DDO_QUEST_INTERIOR_DATA[qk] : null;
			const img = (loaded && loaded.image)
				|| (qe && qe.image)
				|| (qe && qe.geom_Id ? ("Images/Quest_Maps/" + qe.geom_Id + ".webp") : "");
			if(img)
			{
				add(img, "Quests/" + img.split("/").pop());
			}
			const floor_Imgs = (loaded && Array.isArray(loaded.floors))
				? loaded.floors.map(f => f && f.image).filter(Boolean)
				: (qe && Array.isArray(qe.floor_Images) ? qe.floor_Images : []);
			for(let fi = 0; fi < floor_Imgs.length; fi++)
			{
				add(floor_Imgs[fi], "Quests/Floors/" + floor_Imgs[fi].split("/").pop());
			}
		}
	}
	_batch_Target_Cache.set(cache_Key, out);
	return out;
}

function set_Map_Download_Status_Text(msg)
{
	const el = document.getElementById("hm_Download_Progress_Text");
	if(!el) { return; }
	el.textContent = msg || "";
	el.style.display = msg ? "block" : "none";
}

function _set_Batch_Download_UI_Busy(is_Busy)
{
	const ids = ["hm_Download_All_Zip_Btn", "hm_Download_Hubs_Zip_Btn", "hm_Download_Quests_Zip_Btn"];
	for(let i = 0; i < ids.length; i++)
	{
		const b = document.getElementById(ids[i]);
		if(b) { b.disabled = Boolean(is_Busy); }
	}
	const c_Btn = document.getElementById("hm_Download_Cancel_Btn");
	if(c_Btn) { c_Btn.style.display = is_Busy ? "block" : "none"; }
}

function cancel_Batch_Maps_ZIP()
{
	if(_map_Zip_Abort_Controller)
	{
		_map_Zip_Abort_Controller.abort();
		set_Map_Download_Status_Text("Cancelling archive download…");
	}
}

async function _fetch_Uint8_With_Retry(url, parent_Signal, timeout_Ms = 15000, max_Retries = 2)
{
	for(let attempt = 0; attempt <= max_Retries; attempt++)
	{
		if(parent_Signal && parent_Signal.aborted) { throw new DOMException("Aborted", "AbortError"); }
		const ctrl = new AbortController();
		const on_Parent_Abort = function() { ctrl.abort(); };
		if(parent_Signal) { parent_Signal.addEventListener("abort", on_Parent_Abort, { once: true }); }
		const timer = setTimeout(function() { ctrl.abort(); }, timeout_Ms);
		try
		{
			const resp = await fetch(url, { signal: ctrl.signal });
			clearTimeout(timer);
			if(parent_Signal) { parent_Signal.removeEventListener("abort", on_Parent_Abort); }
			if(resp.ok)
			{
				const buf = await resp.arrayBuffer();
				return new Uint8Array(buf);
			}
			const retryable = (resp.status === 429 || resp.status >= 500);
			if(!retryable || attempt === max_Retries) { return null; }
		}
		catch(err)
		{
			clearTimeout(timer);
			if(parent_Signal) { parent_Signal.removeEventListener("abort", on_Parent_Abort); }
			if(parent_Signal && parent_Signal.aborted) { throw err; }
			if(attempt === max_Retries) { return null; }
		}
		await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
	}
	return null;
}

async function download_Batch_Maps_ZIP(scope = "all")
{
	if(_map_Zip_Download_In_Progress)
	{
		if(typeof show_Toast_Message === "function") { show_Toast_Message("A map archive download is already in progress…", 2200); }
		return;
	}
	if(typeof window !== "undefined" && window.location && window.location.protocol === "file:")
	{
		set_Map_Download_Status_Text("Local mode: browser security blocks batch ZIP packaging over file:///. Your WebP maps are already saved locally in the Images/Maps/ and Images/Quest_Maps/ folders — or use the hosted web version for one-click ZIP downloads!");
		return;
	}

	const targets = collect_Batch_Map_Image_Targets(scope);
	if(targets.length === 0)
	{
		set_Map_Download_Status_Text("No mapped images found for this selection.");
		return;
	}

	const fname = scope === "hubs" ? "ddo_hub_and_wilderness_maps.zip"
		: (scope === "quests" ? "ddo_quest_interior_maps.zip" : "ddo_all_hires_3d_maps.zip");

	// Prefer streaming File System Access API when available so 400+ MB archives use O(1) RAM!
	let writable_Stream = null;
	if(typeof window !== "undefined" && typeof window.showSaveFilePicker === "function")
	{
		try
		{
			const handle = await window.showSaveFilePicker({
				suggestedName: fname,
				types: [{ description: "ZIP Archive", accept: { "application/zip": [".zip"] } }]
			});
			writable_Stream = await handle.createWritable();
		}
		catch(err)
		{
			if(err && err.name === "AbortError")
			{
				set_Map_Download_Status_Text("Archive download cancelled.");
				return;
			}
			writable_Stream = null;
		}
	}

	_map_Zip_Download_In_Progress = true;
	_map_Zip_Abort_Controller = new AbortController();
	const abort_Sig = _map_Zip_Abort_Controller.signal;
	_set_Batch_Download_UI_Busy(true);

	const enc = new TextEncoder();
	const dt = _get_Dos_Date_Time();
	const blob_Parts = [];
	const central = [];
	let write_Chain = Promise.resolve();
	let offset = 0;
	let packed_Count = 0;
	let done = 0;
	let failed = 0;
	const CONCURRENCY = 6;
	let cursor = 0;

	set_Map_Download_Status_Text("Preparing ZIP: 0 / " + targets.length + " files…");

	// Buffer streaming writes into ~2.5 MB batches (~40x fewer IPC calls than writing every header+file individually!)
	const WRITE_FLUSH_BYTES = 2621440;
	let write_Buf_Parts = [];
	let write_Buf_Bytes = 0;
	async function flush_Stream_Buffer()
	{
		if(!writable_Stream || write_Buf_Bytes === 0) { return; }
		const merged = new Uint8Array(write_Buf_Bytes);
		let pos = 0;
		for(let i = 0; i < write_Buf_Parts.length; i++)
		{
			merged.set(write_Buf_Parts[i], pos);
			pos += write_Buf_Parts[i].length;
		}
		write_Buf_Parts = [];
		write_Buf_Bytes = 0;
		await writable_Stream.write(merged);
	}

	async function append_Entry(zip_Name, bytes, precomputed_CRC)
	{
		const name_Bytes = enc.encode(zip_Name);
		const crc = precomputed_CRC !== undefined ? precomputed_CRC : compute_CRC32_Uint8(bytes);
		const size = bytes.length;
		const hdrs = _build_Zip_Entry_Headers(name_Bytes, crc, size, offset, dt.dos_Time, dt.dos_Date);
		offset += hdrs.lfh.length + size;
		central.push(hdrs.cdh);
		packed_Count++;
		if(writable_Stream)
		{
			write_Buf_Parts.push(hdrs.lfh, bytes);
			write_Buf_Bytes += hdrs.lfh.length + size;
			if(write_Buf_Bytes >= WRITE_FLUSH_BYTES) { await flush_Stream_Buffer(); }
		}
		else
		{
			blob_Parts.push(new Blob([hdrs.lfh, bytes]));
		}
	}

	async function worker()
	{
		while(cursor < targets.length && !abort_Sig.aborted)
		{
			const idx = cursor++;
			const t = targets[idx];
			let bytes = null;
			try
			{
				bytes = await _fetch_Uint8_With_Retry(t.url, abort_Sig, 15000, 2);
			}
			catch(err)
			{
				if(err && err.name === "AbortError") { return; }
				bytes = null;
			}
			if(abort_Sig.aborted) { return; }
			if(bytes && bytes.length > 0)
			{
				// Compute slice-by-4 CRC32 concurrently outside the serialized write queue!
				const crc_Val = compute_CRC32_Uint8(bytes);
				const b_Local = bytes;
				write_Chain = write_Chain.then(function() { return append_Entry(t.zip_Name, b_Local, crc_Val); });
				await write_Chain;
			}
			else
			{
				failed++;
			}
			done++;
			if((done % 4) === 0 || done === targets.length)
			{
				set_Map_Download_Status_Text("Fetching & packing: " + done + " / " + targets.length + (failed > 0 ? (" (" + failed + " failed)") : "") + "…");
			}
		}
	}

	try
	{
		const workers = [];
		for(let w = 0; w < Math.min(CONCURRENCY, targets.length); w++) { workers.push(worker()); }
		await Promise.all(workers);
		await write_Chain;

		if(abort_Sig.aborted)
		{
			if(writable_Stream) { try { await writable_Stream.abort(); } catch(e) {} }
			set_Map_Download_Status_Text("Archive download cancelled.");
			return;
		}
		if(packed_Count === 0)
		{
			if(writable_Stream) { try { await writable_Stream.abort(); } catch(e) {} }
			set_Map_Download_Status_Text("Unable to fetch map files from this origin. Single-map download still works above.");
			return;
		}

		set_Map_Download_Status_Text("Finalizing ZIP (" + packed_Count + " files)…");
		await new Promise(r => setTimeout(r, 16));

		let cd_Size = 0;
		for(let i = 0; i < central.length; i++) { cd_Size += central[i].length; }
		const eocd = _build_Zip_EOCD(packed_Count, cd_Size, offset);
		const total_Bytes = offset + cd_Size + eocd.length;
		const mb = (total_Bytes / (1024 * 1024)).toFixed(1);

		if(writable_Stream)
		{
			await flush_Stream_Buffer();
			// Write entire Central Directory + EOCD in ONE single IPC write!
			const tail_Buf = new Uint8Array(cd_Size + eocd.length);
			let t_Pos = 0;
			for(let i = 0; i < central.length; i++) { tail_Buf.set(central[i], t_Pos); t_Pos += central[i].length; }
			tail_Buf.set(eocd, t_Pos);
			await writable_Stream.write(tail_Buf);
			await writable_Stream.close();
			writable_Stream = null;
		}
		else
		{
			const zip_Blob = new Blob(blob_Parts.concat(central, [eocd]), { type: "application/zip" });
			blob_Parts.length = 0;
			central.length = 0;
			const obj_Url = URL.createObjectURL(zip_Blob);
			trigger_File_Download_Url(obj_Url, fname);
			_register_Temp_Object_Url(obj_Url, 60000);
		}

		const fail_Suffix = failed > 0 ? (" · ⚠ " + failed + " failed/skipped") : "";
		set_Map_Download_Status_Text("✓ Saved " + fname + " (" + packed_Count + " files, " + mb + " MB" + fail_Suffix + ")");
		if(typeof show_Toast_Message === "function")
		{
			show_Toast_Message("Saved " + fname + " (" + packed_Count + " files · " + mb + " MB" + fail_Suffix + ")", failed > 0 ? 4800 : 3200);
		}
	}
	catch(err)
	{
		if(writable_Stream) { try { await writable_Stream.abort(); } catch(e) {} }
		set_Map_Download_Status_Text("Archive error: " + String(err && err.message || err));
	}
	finally
	{
		blob_Parts.length = 0;
		central.length = 0;
		_map_Zip_Download_In_Progress = false;
		_map_Zip_Abort_Controller = null;
		_set_Batch_Download_UI_Busy(false);
	}
}

function toggle_Map_Download_Menu(ev)
{
	if(ev && ev.stopPropagation) { ev.stopPropagation(); }
	const menu = document.getElementById("hm_Download_Menu");
	if(!menu) { return; }
	const show = (menu.style.display === "none" || !menu.style.display);
	menu.style.display = show ? "flex" : "none";
	if(show)
	{
		const btn = document.getElementById("hm_Download_Btn");
		if(btn && typeof btn.getBoundingClientRect === "function")
		{
			const r = btn.getBoundingClientRect();
			menu.classList.toggle("is_Align_Left", r.right < 270);
		}
		const info = get_Active_Map_Download_Info();
		const cur_Btn = document.getElementById("hm_Download_Current_Btn");
		if(cur_Btn)
		{
			cur_Btn.textContent = info ? ("⬇ Current: " + info.label) : "⬇ Download Current Map";
		}
		const hub_Count = collect_Batch_Map_Image_Targets("hubs").length;
		const quest_Count = collect_Batch_Map_Image_Targets("quests").length;
		const all_Count = hub_Count + quest_Count;
		const all_Btn = document.getElementById("hm_Download_All_Zip_Btn");
		if(all_Btn) { all_Btn.textContent = "📦 All Maps ZIP (" + all_Count + " files · ~311 MB)"; }
		const hub_Btn = document.getElementById("hm_Download_Hubs_Zip_Btn");
		if(hub_Btn) { hub_Btn.textContent = "🗺️ Hubs & Wilds ZIP (" + hub_Count + " files · ~82 MB)"; }
		const q_Btn = document.getElementById("hm_Download_Quests_Zip_Btn");
		if(q_Btn) { q_Btn.textContent = "🧭 Quest Maps + Floors ZIP (" + quest_Count + " files · ~229 MB)"; }
		_set_Batch_Download_UI_Busy(_map_Zip_Download_In_Progress);
	}
}

function close_Map_Download_Menu()
{
	const menu = document.getElementById("hm_Download_Menu");
	if(menu) { menu.style.display = "none"; }
}

if(typeof document !== "undefined")
{
	document.addEventListener("click", function(ev)
	{
		const wrap = document.getElementById("hm_Download_Menu");
		if(!wrap || wrap.style.display === "none") { return; }
		const btn = document.getElementById("hm_Download_Btn");
		if(btn && btn.contains(ev.target)) { return; }
		if(!wrap.contains(ev.target)) { close_Map_Download_Menu(); }
	});
}
if(typeof window !== "undefined")
{
	window.addEventListener("pagehide", function()
	{
		for(const u of _map_Active_Object_Urls) { URL.revokeObjectURL(u); }
		_map_Active_Object_Urls.clear();
	});
}
