/* Interactive Hub Maps Viewer (Street-Level Maps, Multi-Pass Sweeps, NavGrid Editor) & Zoomed-Out World Atlas */
/* ---------- Interactive Hub Maps Viewer (2-Layer World Atlas <-> Street-Level Hub Maps) ---------- */
let active_Hub_Map_View_Layer = "world"; // "world" | "hub" — defaults to World Atlas when no player is active; auto-focuses live hub when tracking an active player
let hub_Map_User_Locked_View_Layer = false; // Set once user manually chooses Atlas vs Hub so live tracking never overrides manual navigation
let active_Hub_Map_Key = "Marketplace";
let active_Hub_Map_Custom_Start_Pt = null; // Optional { label, u, v, disp_U, disp_V, is_Quest, auto_Mode, source_Quest, tp_Portal }
let hub_Map_Live_Inside_Quest = null;      // Live DDO Audit quest currently inside: { hub, name, u, v, disp_U, disp_V }
let hub_Map_Last_Route_Exit_Hints = new Map(); // questNameLC -> { used_TP, tp_Landing, next_Name }
let active_Hub_Map_Selected_Quest = "";
let active_World_Atlas_Selected_Hub = "";
let active_World_Atlas_Network_Key = "";
let hover_World_Atlas_Network_Key = "";
let world_Atlas_Line_Hover_Enabled = (function()
{
	try
	{
		const saved = localStorage.getItem("ddo_world_atlas_line_hover");
		return saved === null ? true : (saved !== "false");
	}
	catch(e) { return true; }
})();
let hub_Map_Last_Rendered_Entries = [];
let hub_Map_Last_Rendered_Quest_Givers = [];
let hub_Map_Last_Rendered_TP_Arcs = [];
let world_Atlas_Last_Stats_Map = new Map();
let hub_Map_Zoom_State = { scale: 1, vx: 0, vy: 0, dragging: false, moved: false, start_X: 0, start_Y: 0, orig_VX: 0, orig_VY: 0, listeners_Bound: false };
let world_Atlas_Zoom_State = { scale: 1, vx: 0, vy: 0, dragging: false, moved: false, start_X: 0, start_Y: 0, orig_VX: 0, orig_VY: 0, listeners_Bound: false };
let active_Hub_Map_Base_Mode = "blend"; // Classic DDO pixel pins on the Blend map (3D Textured Ortho + crisp 3D elevation contours)

function resample_Polyline_For_Lane_Offset(points, max_Seg_Px = 16.0)
{
	if(!Array.isArray(points) || points.length < 2) { return points || []; }
	const out = [{ u: points[0].u, v: points[0].v }];
	for(let i = 0; i < points.length - 1; i++)
	{
		const a = points[i];
		const b = points[i + 1];
		const len = Math.hypot(b.u - a.u, b.v - a.v);
		if(len < 0.25) { continue; }
		const steps = Math.max(1, Math.ceil(len / max_Seg_Px));
		for(let s = 1; s <= steps; s++)
		{
			const t = s / steps;
			out.push({ u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t });
		}
	}
	return out;
}

function apply_Parallel_Lane_Offsets_To_Legs(leg_Polylines, lane_Px = 2.8)
{
	// Transit-map style two-lane separation: when two route legs share a corridor (out-and-back or same-direction),
	// nudges each leg smoothly to its right-hand lane (~+-2.8px, ~5.6px lane separation) while anchoring pin endpoints!
	if(!Array.isArray(leg_Polylines) || leg_Polylines.length < 2) { return leg_Polylines || []; }
	const resampled = leg_Polylines.map(pts => resample_Polyline_For_Lane_Offset(pts, 16.0));
	// Precompute segment metadata + per-leg AABB so non-overlapping legs skip the inner segment loop in O(1)!
	const leg_Segs = resampled.map(pts =>
	{
		const segs = [];
		let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
		for(let i = 0; i < pts.length - 1; i++)
		{
			const a = pts[i], b = pts[i + 1];
			const dx = b.u - a.u, dy = b.v - a.v;
			const lenSq = dx * dx + dy * dy;
			if(lenSq > 0.25)
			{
				const len = Math.sqrt(lenSq);
				const sMinX = a.u < b.u ? a.u : b.u, sMaxX = a.u > b.u ? a.u : b.u;
				const sMinY = a.v < b.v ? a.v : b.v, sMaxY = a.v > b.v ? a.v : b.v;
				if(sMinX < minX) { minX = sMinX; }
				if(sMaxX > maxX) { maxX = sMaxX; }
				if(sMinY < minY) { minY = sMinY; }
				if(sMaxY > maxY) { maxY = sMaxY; }
				segs.push({ ax: a.u, ay: a.v, dx: dx, dy: dy, lenSq: lenSq, ux: dx / len, uy: dy / len, minX: sMinX - 9, maxX: sMaxX + 9, minY: sMinY - 9, maxY: sMaxY + 9 });
			}
		}
		return { segs: segs, minX: minX - 9, maxX: maxX + 9, minY: minY - 9, maxY: maxY + 9 };
	});

	const out_Legs = [];
	for(let li = 0; li < resampled.length; li++)
	{
		const pts = resampled[li];
		if(pts.length < 3)
		{
			out_Legs.push(leg_Polylines[li]);
			continue;
		}
		// Compute cumulative distance along leg li so we taper cleanly near origin & destination pins
		const cum_D = new Float64Array(pts.length);
		for(let k = 1; k < pts.length; k++)
		{
			cum_D[k] = cum_D[k - 1] + Math.hypot(pts[k].u - pts[k - 1].u, pts[k].v - pts[k - 1].v);
		}
		const tot_D = cum_D[pts.length - 1];
		const raw_Off = new Float64Array(pts.length);
		const tan_X = new Float64Array(pts.length);
		const tan_Y = new Float64Array(pts.length);

		for(let k = 0; k < pts.length; k++)
		{
			const p_Prev = pts[Math.max(0, k - 1)];
			const p_Next = pts[Math.min(pts.length - 1, k + 1)];
			let tx = p_Next.u - p_Prev.u, ty = p_Next.v - p_Prev.v;
			const tl = Math.hypot(tx, ty);
			if(tl > 1e-4) { tx /= tl; ty /= tl; }
			else { tx = 1; ty = 0; }
			tan_X[k] = tx;
			tan_Y[k] = ty;

			if(k === 0 || k === pts.length - 1) { continue; }
			const d_End = Math.min(cum_D[k], tot_D - cum_D[k]);
			if(d_End < 10.0) { continue; }

			const px = pts[k].u, py = pts[k].v;
			let opp_Hit = false;
			let same_Earlier = false;
			let same_Later = false;
			for(let lj = 0; lj < leg_Segs.length; lj++)
			{
				if(lj === li) { continue; }
				const box_J = leg_Segs[lj];
				if(px < box_J.minX || px > box_J.maxX || py < box_J.minY || py > box_J.maxY) { continue; }
				const segs_J = box_J.segs;
				for(let s = 0; s < segs_J.length; s++)
				{
					const sg = segs_J[s];
					if(px < sg.minX || px > sg.maxX || py < sg.minY || py > sg.maxY) { continue; }
					const t_Proj = Math.max(0, Math.min(1, ((px - sg.ax) * sg.dx + (py - sg.ay) * sg.dy) / sg.lenSq));
					const ddx = px - (sg.ax + sg.dx * t_Proj);
					const ddy = py - (sg.ay + sg.dy * t_Proj);
					if((ddx * ddx + ddy * ddy) > 56.25) { continue; }
					const dot = tx * sg.ux + ty * sg.uy;
					if(dot <= -0.72) { opp_Hit = true; }
					else if(dot >= 0.72)
					{
						if(li < lj) { same_Earlier = true; }
						else { same_Later = true; }
					}
				}
			}
			let side = 0;
			if(opp_Hit)
			{
				// Right-hand drive! Both legs shift to their own right -> opposite-direction lines automatically separate!
				side = 1.0;
				if(same_Later && !same_Earlier) { side = 1.35; }
			}
			else if(same_Earlier && !same_Later) { side = -1.0; }
			else if(same_Later && !same_Earlier) { side = 1.0; }
			else if(same_Earlier && same_Later) { side = 0.0; }

			if(side !== 0)
			{
				// Smooth ramp over 10..26px from origin/destination pin so lines dock cleanly dead-center into pins
				const end_Ramp = Math.max(0, Math.min(1, (d_End - 10.0) / 16.0));
				raw_Off[k] = side * lane_Px * end_Ramp;
			}
		}

		// Two-pass 3-tap smoothing so transitions entering/exiting shared corridors look like silky highway merges
		let sm = raw_Off;
		for(let pass = 0; pass < 2; pass++)
		{
			const nxt = new Float64Array(pts.length);
			for(let k = 1; k < pts.length - 1; k++)
			{
				nxt[k] = sm[k - 1] * 0.25 + sm[k] * 0.50 + sm[k + 1] * 0.25;
			}
			sm = nxt;
		}

		let any_Moved = false;
		const shifted = new Array(pts.length);
		for(let k = 0; k < pts.length; k++)
		{
			const off = sm[k];
			if(Math.abs(off) > 0.15)
			{
				any_Moved = true;
				// Right-hand normal in screen coordinates (+x right, +y down): (-ty, +tx)
				shifted[k] = { u: pts[k].u + (-tan_Y[k]) * off, v: pts[k].v + tan_X[k] * off };
			}
			else
			{
				shifted[k] = { u: pts[k].u, v: pts[k].v };
			}
		}
		if(!any_Moved)
		{
			out_Legs.push(leg_Polylines[li]);
			continue;
		}
		// Light simplification (collinear pruning) so SVG polylines stay crisp and compact
		const pruned = [shifted[0]];
		for(let k = 1; k < shifted.length - 1; k++)
		{
			const a = pruned[pruned.length - 1];
			const b = shifted[k];
			const c = shifted[k + 1];
			const dx = c.u - a.u, dy = c.v - a.v;
			const dl = Math.hypot(dx, dy);
			const perp = dl > 1e-4 ? Math.abs((b.u - a.u) * dy - (b.v - a.v) * dx) / dl : 0;
			if(perp > 0.35 || dl > 28) { pruned.push(b); }
		}
		pruned.push(shifted[shifted.length - 1]);
		out_Legs.push(pruned);
	}
	return out_Legs;
}

function set_Hub_Map_Route_Focus(leg_Indices, tp_Arc_Indices = null)
{
	const svg = document.getElementById("hm_Overlay_SVG");
	if(!svg) { return; }
	const want = new Set((Array.isArray(leg_Indices) ? leg_Indices : []).map(n => Number(n)));
	const want_TP = Array.isArray(tp_Arc_Indices) ? new Set(tp_Arc_Indices.map(n => Number(n))) : null;
	const groups = svg.querySelectorAll(".hm_Route_Leg_Group");
	const tp_Groups = svg.querySelectorAll(".hm_TP_Arc_Group");
	if((want.size === 0 && (!want_TP || want_TP.size === 0)) || (groups.length === 0 && tp_Groups.length === 0))
	{
		clear_Hub_Map_Route_Focus();
		return;
	}
	svg.classList.add("has_Route_Focus");
	groups.forEach(g =>
	{
		const li = Number(g.getAttribute("data-leg-idx"));
		if(want.has(li)) { g.classList.add("is_Route_Highlighted"); }
		else { g.classList.remove("is_Route_Highlighted"); }
	});
	tp_Groups.forEach(g =>
	{
		const ti = Number(g.getAttribute("data-tp-idx"));
		const li = Number(g.getAttribute("data-leg-idx"));
		const hit = want_TP ? want_TP.has(ti) : want.has(li);
		if(hit) { g.classList.add("is_Route_Highlighted"); }
		else { g.classList.remove("is_Route_Highlighted"); }
	});
}

function clear_Hub_Map_Route_Focus()
{
	const svg = document.getElementById("hm_Overlay_SVG");
	if(!svg) { return; }
	svg.classList.remove("has_Route_Focus");
	svg.querySelectorAll(".hm_Route_Leg_Group.is_Route_Highlighted, .hm_TP_Arc_Group.is_Route_Highlighted").forEach(g => g.classList.remove("is_Route_Highlighted"));
}

function show_Hub_Map_TP_Arc_Tooltip(ev, tp_Idx)
{
	const arc = hub_Map_Last_Rendered_TP_Arcs[tp_Idx];
	const tip = document.getElementById("hm_Hover_Tooltip");
	if(!arc || !tip) { return; }
	set_Hub_Map_Route_Focus(arc.leg_Idx !== undefined && arc.leg_Idx >= 0 ? [arc.leg_Idx] : [], [tp_Idx]);
	const title = (arc.kind === "npc_warp" ? "⚡ NPC Warp: " : "⚡ Teleport: ")
		+ escape_HTML_Attribute(arc.from_Label) + " → " + escape_HTML_Attribute(arc.to_Label);
	const rows = [];
	if(arc.method_Label)
	{
		const step_Tag = arc.step_Num ? ("Step #" + arc.step_Num + " · ") : "";
		rows.push("<div class = \"hm_Tip_Row\"><strong>" + step_Tag + escape_HTML_Attribute(arc.method_Label) + "</strong></div>");
	}
	if(arc.detail_Line)
	{
		rows.push("<div class = \"hm_Tip_Sub\">" + escape_HTML_Attribute(arc.detail_Line) + "</div>");
	}
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + title + "</div>" + rows.join("");
	tip.style.display = "block";
	move_Hub_Map_Tooltip(ev);
}

function hide_Hub_Map_TP_Arc_Tooltip()
{
	hide_Hub_Map_Tooltip();
	clear_Hub_Map_Route_Focus();
}

function compute_Hub_Map_Scale_Factors(zoom_Scale = 1, hub_Data = null)
{
	const sc = Math.max(1, Number(zoom_Scale || 1));
	const hub = hub_Data || ((typeof DDO_HUB_MAP_DATA !== "undefined" && typeof active_Hub_Map_Key !== "undefined") ? DDO_HUB_MAP_DATA[active_Hub_Map_Key] : null);
	// Normalize SVG pin & line proportions to Marketplace's 810x695 diagonal (1067.3px) so compact plazas (Lordsmarch/Grove)
	// and sprawling towns (Eveningstar) render equally crisp icons & arrows!
	const diag = hub ? Math.hypot(Number(hub.width || 810), Number(hub.height || 695)) : 1067.3;
	const map_Base = Math.max(0.42, Math.min(1.48, diag / 1067.3));
	return {
		map_Base: map_Base,
		pin_Scale: map_Base / Math.pow(sc, 0.48),
		line_Scale: map_Base / Math.pow(sc, 0.42)
	};
}

function render_Route_Mid_Flow_Chevrons_SVG(points, fill_Color = "#38bdf8", include_Start_Arrow = true, include_End_Arrow = true, leg_Tier_Cls = "", anchor_Opts = null)
{
	// Strict priority order:
	//  1. Inbound Destination Triangle (End Arrow — sharp tip directly touching destination node rim): HIGHEST priority
	//  2. Outbound Origin Triangle (Start Arrow — flat wide base directly touching origin node rim): SECOND priority
	//  3. Evenly spaced mid-route chevrons (~230px target interval, >=100px min gap): THIRD priority
	// Scales radial anchor offset cleanly with zoom (--hm-pin-scale & --hm-line-scale) so arrows stay glued to node edges at any zoom!
	if(!Array.isArray(points) || points.length < 2) { return ""; }
	const segs = [];
	let total_Len = 0;
	for(let i = 0; i < points.length - 1; i++)
	{
		const dx = points[i + 1].u - points[i].u;
		const dy = points[i + 1].v - points[i].v;
		const len = Math.hypot(dx, dy);
		if(len > 0.5)
		{
			segs.push({ a: points[i], b: points[i + 1], len: len, cum0: total_Len, cum1: total_Len + len, ang: Math.atan2(dy, dx) * 180 / Math.PI });
			total_Len += len;
		}
	}
	const opts = anchor_Opts || {};
	const z_Scale = Number(opts.zoom_Scale || (typeof hub_Map_Zoom_State !== "undefined" ? hub_Map_Zoom_State.scale : 1) || 1);
	const sf = compute_Hub_Map_Scale_Factors(z_Scale);
	if(total_Len < 16 * sf.map_Base || segs.length === 0) { return ""; }
	const orig_R = Number(opts.origin_R !== undefined ? opts.origin_R : 11.1);
	const dest_R = Number(opts.dest_R !== undefined ? opts.dest_R : 11.1);

	const p0 = points[0];
	const pLast = points[points.length - 1];
	const sample_At_Dist = (target_D) =>
	{
		const clamped = Math.max(0, Math.min(total_Len, target_D));
		let seg = segs[segs.length - 1];
		for(let s = 0; s < segs.length; s++)
		{
			if(clamped <= segs[s].cum1 + 1e-6) { seg = segs[s]; break; }
		}
		const t = Math.max(0, Math.min(1, (clamped - seg.cum0) / Math.max(1e-6, seg.len)));
		return {
			x: seg.a.u + (seg.b.u - seg.a.u) * t,
			y: seg.a.v + (seg.b.v - seg.a.v) * t,
			ang: seg.ang
		};
	};
	// Walk outward from origin (from_End=false) or backward from destination (from_End=true) to find FIRST point at Euclidean radius >= target_R
	const find_First_At_Radius = (target_R, from_End) =>
	{
		const ref = from_End ? pLast : p0;
		const step = 0.75;
		const max_Walk = Math.min(total_Len * 0.65, target_R * 2.2 + 10);
		for(let w = 0; w <= max_Walk; w += step)
		{
			const d = from_End ? (total_Len - w) : w;
			const pt = sample_At_Dist(d);
			if(Math.hypot(pt.x - ref.u, pt.y - ref.v) >= target_R)
			{
				return d;
			}
		}
		return from_End ? Math.max(total_Len * 0.45, total_Len - target_R) : Math.min(total_Len * 0.45, target_R);
	};

	const cls_Extra = (typeof leg_Tier_Cls === "string" && leg_Tier_Cls) ? (" " + leg_Tier_Cls.trim()) : (leg_Tier_Cls === true ? " is_Primary_Leg" : "");
	const emit_Triangle = (pt, role_Cls, anchor_Meta) =>
		"<g class = \"hm_Flow_Chevron is_Anchor_Triangle " + role_Cls + cls_Extra + "\" transform = \"translate(" + pt.x.toFixed(1) + "," + pt.y.toFixed(1) + ") rotate(" + pt.ang.toFixed(1) + ")\""
		+ (anchor_Meta ? (" data-anchor-role = \"" + anchor_Meta.role + "\" data-anchor-r = \"" + anchor_Meta.node_R.toFixed(1) + "\"") : "")
		+ " style = \"transform-origin: 0px 0px;\" pointer-events = \"none\">"
		+ "<path d = \"M -4.8,-4.0 L 5.4,0 L -4.8,4.0 Z\" fill = \"" + fill_Color + "\" stroke = \"#020617\" stroke-width = \"1.55\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
		+ "</g>";
	const emit_Mid_Chevron = (pt) =>
		"<g class = \"hm_Flow_Chevron is_Mid_Chevron" + cls_Extra + "\" transform = \"translate(" + pt.x.toFixed(1) + "," + pt.y.toFixed(1) + ") rotate(" + pt.ang.toFixed(1) + ")\" style = \"transform-origin: 0px 0px;\" pointer-events = \"none\">"
		+ "<path d = \"M -4.2,-3.4 L 4.6,0 L -4.2,3.4 L -1.7,0 Z\" fill = \"" + fill_Color + "\" stroke = \"#020617\" stroke-width = \"1.5\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
		+ "</g>";

	const out = [];

	// PRIORITY 1: Inbound Destination Triangle — tip (+5.4 * line_Scale) directly kissing destination outer rim (dest_R * pin_Scale)!
	// Tuck by 0.8px into the outer border so tip visually touches the rim with ZERO gap!
	let end_D = -1;
	const desired_End_R = dest_R * sf.pin_Scale + 4.6 * sf.line_Scale;
	if(include_End_Arrow)
	{
		const eff_End_R = Math.min(desired_End_R, Math.max(7.5, total_Len * 0.56));
		end_D = find_First_At_Radius(eff_End_R, true);
		const end_Pt = sample_At_Dist(end_D);
		const d_To_End = Math.hypot(pLast.u - end_Pt.x, pLast.v - end_Pt.y);
		if(d_To_End >= 6 && d_To_End <= 26)
		{
			const direct_Ang = Math.atan2(pLast.v - end_Pt.y, pLast.u - end_Pt.x) * 180 / Math.PI;
			let diff = ((direct_Ang - end_Pt.ang + 540) % 360) - 180;
			if(Math.abs(diff) <= 45) { end_Pt.ang = direct_Ang; }
		}
		out.push(emit_Triangle(end_Pt, "is_End_Triangle", { role: "end", node_R: dest_R }));
	}

	// PRIORITY 2: Outbound Origin Triangle — flat wide base (-4.8 * line_Scale) directly touching/emerging from origin rim (orig_R * pin_Scale)!
	// Tuck base by 1.2px inside outer border so the wide base emerges flush out of the node with ZERO gap!
	let start_D = -1;
	const desired_Start_R = orig_R * sf.pin_Scale + 3.6 * sf.line_Scale;
	if(include_Start_Arrow && total_Len >= (desired_Start_R + desired_End_R + 6.5 * sf.line_Scale))
	{
		const cand_D = find_First_At_Radius(desired_Start_R, false);
		const start_Pt = sample_At_Dist(cand_D);
		const end_Pt_Ref = end_D >= 0 ? sample_At_Dist(end_D) : null;
		const min_Tri_Sep = 9.2 * sf.line_Scale;
		const sep_OK = (end_D < 0) || ((end_D - cand_D) >= min_Tri_Sep && Math.hypot(end_Pt_Ref.x - start_Pt.x, end_Pt_Ref.y - start_Pt.y) >= min_Tri_Sep * 0.92);
		if(sep_OK)
		{
			start_D = cand_D;
			const d_From_Start = Math.hypot(start_Pt.x - p0.u, start_Pt.y - p0.v);
			if(d_From_Start >= 6 && d_From_Start <= 25)
			{
				const out_Ang = Math.atan2(start_Pt.y - p0.v, start_Pt.x - p0.u) * 180 / Math.PI;
				let diff = ((out_Ang - start_Pt.ang + 540) % 360) - 180;
				if(Math.abs(diff) <= 45) { start_Pt.ang = out_Ang; }
			}
			out.push(emit_Triangle(start_Pt, "is_Start_Triangle", { role: "start", node_R: orig_R }));
		}
	}

	// PRIORITY 3: Evenly distributed between-node mid-route chevrons (~230px target spacing, >=100px min gap, scaled to hub canvas)
	const span_Start = start_D >= 0 ? start_D : desired_Start_R;
	const span_End = end_D >= 0 ? end_D : (total_Len - desired_End_R);
	const interior_Len = span_End - span_Start;
	const target_Interval = 230.0 * sf.map_Base;
	const min_Gap = 100.0 * sf.map_Base;
	if(interior_Len >= min_Gap * 2)
	{
		let mid_Count = Math.min(4, Math.max(1, Math.floor((interior_Len + 35.0 * sf.map_Base) / target_Interval)));
		while(mid_Count > 0 && (interior_Len / (mid_Count + 1)) < min_Gap) { mid_Count--; }
		for(let k = 1; k <= mid_Count; k++)
		{
			const target_D = span_Start + (interior_Len * k) / (mid_Count + 1);
			out.push(emit_Mid_Chevron(sample_At_Dist(target_D)));
		}
	}
	return out.join("");
}

const _hm_Polyline_Geom_Cache = new WeakMap();

function sync_Hub_Map_Anchor_Triangles_For_Zoom(svg, zoom_Scale)
{
	// Keeps head & tail triangles glued directly onto origin/destination node rims across every zoom level (1x..6x)!
	if(!svg) { return; }
	const sf = compute_Hub_Map_Scale_Factors(zoom_Scale);
	const groups = svg.querySelectorAll(".hm_Route_Leg_Group, .hm_TP_Arc_Group");
	groups.forEach(g =>
	{
		const line = g.querySelector(".hm_Route_Line, .hm_TP_Arc_Line");
		const tris = g.querySelectorAll(".is_Anchor_Triangle[data-anchor-role]");
		if(!line || tris.length === 0) { return; }
		let geom = _hm_Polyline_Geom_Cache.get(line);
		if(!geom)
		{
			const pts_Attr = line.getAttribute("points") || "";
			const pts = pts_Attr.trim().split(/\s+/).map(tok =>
			{
				const ab = tok.split(",");
				return ab.length === 2 ? { u: parseFloat(ab[0]), v: parseFloat(ab[1]) } : null;
			}).filter(p => p && Number.isFinite(p.u) && Number.isFinite(p.v));
			const segs = [];
			let total_Len = 0;
			for(let i = 0; i < pts.length - 1; i++)
			{
				const dx = pts[i + 1].u - pts[i].u, dy = pts[i + 1].v - pts[i].v;
				const len = Math.hypot(dx, dy);
				if(len > 0.5)
				{
					segs.push({ a: pts[i], b: pts[i + 1], len: len, cum0: total_Len, cum1: total_Len + len, ang: Math.atan2(dy, dx) * 180 / Math.PI });
					total_Len += len;
				}
			}
			geom = { pts: pts, segs: segs, total_Len: total_Len };
			_hm_Polyline_Geom_Cache.set(line, geom);
		}
		const pts = geom.pts, segs = geom.segs, total_Len = geom.total_Len;
		if(pts.length < 2 || total_Len < 16 * sf.map_Base || segs.length === 0) { return; }
		const p0 = pts[0], pLast = pts[pts.length - 1];
		const sample_At = (td) =>
		{
			const c = Math.max(0, Math.min(total_Len, td));
			let sg = segs[segs.length - 1];
			for(let s = 0; s < segs.length; s++) { if(c <= segs[s].cum1 + 1e-6) { sg = segs[s]; break; } }
			const t = Math.max(0, Math.min(1, (c - sg.cum0) / Math.max(1e-6, sg.len)));
			return { x: sg.a.u + (sg.b.u - sg.a.u) * t, y: sg.a.v + (sg.b.v - sg.a.v) * t, ang: sg.ang };
		};
		const find_At_R = (target_R, from_End) =>
		{
			const ref = from_End ? pLast : p0;
			const max_W = Math.min(total_Len * 0.65, target_R * 2.2 + 10);
			for(let w = 0; w <= max_W; w += 0.75)
			{
				const d = from_End ? (total_Len - w) : w;
				const pt = sample_At(d);
				if(Math.hypot(pt.x - ref.u, pt.y - ref.v) >= target_R) { return d; }
			}
			return from_End ? Math.max(total_Len * 0.45, total_Len - target_R) : Math.min(total_Len * 0.45, target_R);
		};
		tris.forEach(tri =>
		{
			const role = tri.getAttribute("data-anchor-role");
			const node_R = parseFloat(tri.getAttribute("data-anchor-r") || "11.1");
			const from_End = (role === "end");
			const target_R = from_End
				? Math.min(node_R * sf.pin_Scale + 4.6 * sf.line_Scale, Math.max(7.5 * sf.map_Base, total_Len * 0.56))
				: (node_R * sf.pin_Scale + 3.6 * sf.line_Scale);
			const d = find_At_R(target_R, from_End);
			const pt = sample_At(d);
			if(from_End)
			{
				const direct = Math.atan2(pLast.v - pt.y, pLast.u - pt.x) * 180 / Math.PI;
				let diff = ((direct - pt.ang + 540) % 360) - 180;
				if(Math.abs(diff) <= 45) { pt.ang = direct; }
			}
			else
			{
				const out_A = Math.atan2(pt.y - p0.v, pt.x - p0.u) * 180 / Math.PI;
				let diff = ((out_A - pt.ang + 540) % 360) - 180;
				if(Math.abs(diff) <= 45) { pt.ang = out_A; }
			}
			tri.setAttribute("transform", "translate(" + pt.x.toFixed(1) + "," + pt.y.toFixed(1) + ") rotate(" + pt.ang.toFixed(1) + ")");
		});
	});
}

function get_SVG_Rendered_Content_Box(svg_El, vb_W, vb_H)
{
	const rect = svg_El ? svg_El.getBoundingClientRect() : null;
	if(!rect || rect.width <= 0 || rect.height <= 0 || vb_W <= 0 || vb_H <= 0)
	{
		return { left: 0, top: 0, width: vb_W || 1280, height: vb_H || 760 };
	}
	const fit = Math.min(rect.width / vb_W, rect.height / vb_H);
	const cw = vb_W * fit;
	const ch = vb_H * fit;
	return {
		left: rect.left + (rect.width - cw) / 2,
		top: rect.top + (rect.height - ch) / 2,
		width: cw,
		height: ch
	};
}

function init_World_Atlas_Zoom_Pan_Listeners()
{
	if(world_Atlas_Zoom_State.listeners_Bound) { return; }
	const vp = document.getElementById("hm_World_Viewport");
	if(!vp) { return; }
	world_Atlas_Zoom_State.listeners_Bound = true;

	vp.addEventListener("wheel", function(ev)
	{
		if(active_Hub_Map_View_Layer !== "world") { return; }
		if(ev.target && ev.target.closest && (ev.target.closest(".hm_Radial_Selector_Overlay") || ev.target.closest(".hm_Left_Net_Dock") || ev.target.closest(".hm_Atlas_Right_Views_Dock") || ev.target.closest(".hm_Viewport_TopLeft_Bar") || ev.target.closest(".hm_Area_Search_Wrap"))) { return; }
		ev.preventDefault();
		const factor = ev.deltaY < 0 ? 1.22 : (1 / 1.22);
		const svg = document.getElementById("hm_World_SVG");
		const vb = (typeof DDO_WORLD_ATLAS_VIEWBOX !== "undefined") ? DDO_WORLD_ATLAS_VIEWBOX : { width: 1480, height: 780 };
		const box = get_SVG_Rendered_Content_Box(svg || vp, vb.width, vb.height);
		adjust_World_Atlas_Zoom(factor, ev.clientX - box.left, ev.clientY - box.top);
	}, { passive: false });

	vp.addEventListener("mousedown", function(ev)
	{
		if(ev.button !== 0) { return; }
		if(ev.target && ev.target.closest && (ev.target.closest(".hm_Zoom_Controls") || ev.target.closest(".hm_Radial_Selector_Overlay") || ev.target.closest(".hm_Left_Net_Dock") || ev.target.closest(".hm_Atlas_Right_Views_Dock") || ev.target.closest(".hm_Viewport_TopLeft_Bar") || ev.target.closest(".hm_Area_Search_Wrap"))) { return; }
		world_Atlas_Zoom_State.dragging = true;
		world_Atlas_Zoom_State.moved = false;
		world_Atlas_Zoom_State.start_X = ev.clientX;
		world_Atlas_Zoom_State.start_Y = ev.clientY;
		world_Atlas_Zoom_State.orig_VX = world_Atlas_Zoom_State.vx;
		world_Atlas_Zoom_State.orig_VY = world_Atlas_Zoom_State.vy;
		const svg = document.getElementById("hm_World_SVG");
		const vb = (typeof DDO_WORLD_ATLAS_VIEWBOX !== "undefined") ? DDO_WORLD_ATLAS_VIEWBOX : { width: 1480, height: 780 };
		world_Atlas_Zoom_State._drag_Box = get_SVG_Rendered_Content_Box(svg, vb.width, vb.height);
		world_Atlas_Zoom_State._drag_VB = vb;
		vp.classList.add("is_Panning");
	});

	window.addEventListener("mousemove", function(ev)
	{
		if(!world_Atlas_Zoom_State.dragging) { return; }
		world_Atlas_Zoom_State._pending_X = ev.clientX;
		world_Atlas_Zoom_State._pending_Y = ev.clientY;
		if(!world_Atlas_Zoom_State._pan_Raf)
		{
			world_Atlas_Zoom_State._pan_Raf = requestAnimationFrame(function()
			{
				world_Atlas_Zoom_State._pan_Raf = 0;
				if(!world_Atlas_Zoom_State.dragging) { return; }
				const dx = world_Atlas_Zoom_State._pending_X - world_Atlas_Zoom_State.start_X;
				const dy = world_Atlas_Zoom_State._pending_Y - world_Atlas_Zoom_State.start_Y;
				if(Math.hypot(dx, dy) > 4) { world_Atlas_Zoom_State.moved = true; }
				const vb = world_Atlas_Zoom_State._drag_VB || ((typeof DDO_WORLD_ATLAS_VIEWBOX !== "undefined") ? DDO_WORLD_ATLAS_VIEWBOX : { width: 1480, height: 780 });
				const box = world_Atlas_Zoom_State._drag_Box || get_SVG_Rendered_Content_Box(document.getElementById("hm_World_SVG"), vb.width, vb.height);
				world_Atlas_Zoom_State.vx = world_Atlas_Zoom_State.orig_VX - (dx / box.width) * (vb.width / world_Atlas_Zoom_State.scale);
				world_Atlas_Zoom_State.vy = world_Atlas_Zoom_State.orig_VY - (dy / box.height) * (vb.height / world_Atlas_Zoom_State.scale);
				apply_World_Atlas_Zoom_Transform();
			});
		}
	});

	window.addEventListener("mouseup", function()
	{
		if(!world_Atlas_Zoom_State.dragging) { return; }
		world_Atlas_Zoom_State.dragging = false;
		const vp_El = document.getElementById("hm_World_Viewport");
		if(vp_El) { vp_El.classList.remove("is_Panning"); }
		if(world_Atlas_Zoom_State.moved) { setTimeout(() => { world_Atlas_Zoom_State.moved = false; }, 40); }
	});

	// Suppress default browser context menu anywhere inside the World Atlas viewport and show Atlas View / Quick options off-node!
	vp.addEventListener("contextmenu", function(ev)
	{
		if(active_Hub_Map_View_Layer !== "world") { return; }
		if(ev.target && (ev.target.tagName === "INPUT" || ev.target.tagName === "TEXTAREA")) { return; }
		ev.preventDefault();
		if(ev.target && ev.target.closest && (ev.target.closest(".hm_Atlas_Node") || ev.target.closest(".hm_Radial_Selector_Overlay") || ev.target.closest(".hm_Hist_Back_Btn") || ev.target.closest(".hm_Left_Net_Dock") || ev.target.closest(".hm_Atlas_Right_Views_Dock"))) { return; }
		open_World_Atlas_Canvas_Context_Menu(ev);
	});
}

function apply_World_Atlas_Zoom_Transform()
{
	const svg = document.getElementById("hm_World_SVG");
	const stage = document.getElementById("hm_World_Zoom_Stage");
	const btn = document.getElementById("hm_World_Zoom_Reset_Btn");
	if(!svg) { return; }
	if(stage && stage.style.transform) { stage.style.transform = ""; }
	const vb = (typeof DDO_WORLD_ATLAS_VIEWBOX !== "undefined") ? DDO_WORLD_ATLAS_VIEWBOX : { width: 1480, height: 780 };
	const s = Math.max(0.75, Math.min(4.0, world_Atlas_Zoom_State.scale));
	world_Atlas_Zoom_State.scale = s;
	const view_W = vb.width / s;
	const view_H = vb.height / s;
	// Allow zooming out to 75% and dragging smoothly into the shadowy DDO border while keeping the map well in view
	const pad_X = Math.min(view_W * 0.65, vb.width * 0.65);
	const pad_Y = Math.min(view_H * 0.65, vb.height * 0.65);
	world_Atlas_Zoom_State.vx = Math.max(-pad_X, Math.min(vb.width - view_W + pad_X, world_Atlas_Zoom_State.vx));
	world_Atlas_Zoom_State.vy = Math.max(-pad_Y, Math.min(vb.height - view_H + pad_Y, world_Atlas_Zoom_State.vy));
	svg.setAttribute("viewBox", world_Atlas_Zoom_State.vx.toFixed(2) + " " + world_Atlas_Zoom_State.vy.toFixed(2) + " " + view_W.toFixed(2) + " " + view_H.toFixed(2));
	const center_VX = (vb.width - view_W) / 2;
	const center_VY = (vb.height - view_H) / 2;
	const is_Panned = (s <= 1.001) && (Math.abs(world_Atlas_Zoom_State.vx - center_VX) > 2 || Math.abs(world_Atlas_Zoom_State.vy - center_VY) > 2);
	if(btn) { btn.textContent = Math.round(s * 100) + "%" + (is_Panned ? " ⌖" : ""); }
}

function adjust_World_Atlas_Zoom(factor, pivot_X = null, pivot_Y = null)
{
	const svg = document.getElementById("hm_World_SVG");
	if(!svg) { return; }
	const vb = (typeof DDO_WORLD_ATLAS_VIEWBOX !== "undefined") ? DDO_WORLD_ATLAS_VIEWBOX : { width: 1480, height: 780 };
	const box = get_SVG_Rendered_Content_Box(svg, vb.width, vb.height);
	const old_S = world_Atlas_Zoom_State.scale;
	const new_S = Math.max(0.75, Math.min(4.0, old_S * factor));
	if(Math.abs(new_S - old_S) < 1e-4) { return; }
	const frac_X = (pivot_X !== null && box.width > 0) ? Math.max(0, Math.min(1, pivot_X / box.width)) : 0.5;
	const frac_Y = (pivot_Y !== null && box.height > 0) ? Math.max(0, Math.min(1, pivot_Y / box.height)) : 0.5;
	const cur_U = world_Atlas_Zoom_State.vx + frac_X * (vb.width / old_S);
	const cur_V = world_Atlas_Zoom_State.vy + frac_Y * (vb.height / old_S);
	world_Atlas_Zoom_State.scale = new_S;
	world_Atlas_Zoom_State.vx = cur_U - frac_X * (vb.width / new_S);
	world_Atlas_Zoom_State.vy = cur_V - frac_Y * (vb.height / new_S);
	apply_World_Atlas_Zoom_Transform();
}

function reset_World_Atlas_Zoom_Pan()
{
	world_Atlas_Zoom_State.scale = 1;
	world_Atlas_Zoom_State.vx = 0;
	world_Atlas_Zoom_State.vy = 0;
	apply_World_Atlas_Zoom_Transform();
}

function get_Active_Map_Stage_Dimensions()
{
	if(active_Hub_Map_View_Layer === "quest")
	{
		const q = (typeof DDO_QUEST_INTERIOR_DATA !== "undefined" && typeof active_Quest_Interior_Key !== "undefined")
			? DDO_QUEST_INTERIOR_DATA[active_Quest_Interior_Key] : null;
		if(q && q.schematic_Mode === "pit_vertical" && typeof quest_Interior_Pit_Schematic_Active !== "undefined" && quest_Interior_Pit_Schematic_Active)
		{
			return { width: 900, height: 668, hub_Data: null, is_Quest: true };
		}
		if(q)
		{
			return { width: Number(q.width || 1000), height: Number(q.height || 750), hub_Data: null, is_Quest: true };
		}
		return null;
	}
	const hub = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[active_Hub_Map_Key] : null;
	if(!hub) { return null; }
	return { width: Number(hub.width || 810), height: Number(hub.height || 695), hub_Data: hub, is_Quest: false };
}

function init_Hub_Map_Zoom_Pan_Listeners()
{
	if(hub_Map_Zoom_State.listeners_Bound) { return; }
	const vp = document.getElementById("hm_Map_Viewport");
	if(!vp) { return; }
	hub_Map_Zoom_State.listeners_Bound = true;

	vp.addEventListener("wheel", function(ev)
	{
		if(active_Hub_Map_View_Layer !== "hub" && active_Hub_Map_View_Layer !== "quest") { return; }
		if(ev.target && ev.target.closest && (ev.target.closest(".qm_Optionals_Overlay") || ev.target.closest(".qm_Unlocalized_Overlay") || ev.target.closest(".hm_Legend_Dock") || ev.target.closest(".hm_Left_Net_Dock") || ev.target.closest(".hm_Radial_Selector_Overlay") || ev.target.closest(".qm_Floor_Pill_Bar") || ev.target.closest(".hm_Viewport_Route_Dur_Badge") || ev.target.closest(".hm_Viewport_TopLeft_Bar") || ev.target.closest(".hm_Area_Search_Wrap"))) { return; }
		ev.preventDefault();
		const factor = ev.deltaY < 0 ? 1.22 : (1 / 1.22);
		const svg = document.getElementById("hm_Overlay_SVG");
		const dim = get_Active_Map_Stage_Dimensions();
		const box = get_SVG_Rendered_Content_Box(svg || vp, dim ? dim.width : 810, dim ? dim.height : 695);
		const mx = ev.clientX - box.left;
		const my = ev.clientY - box.top;
		adjust_Hub_Map_Zoom(factor, mx, my);
	}, { passive: false });

	vp.addEventListener("mousedown", function(ev)
	{
		if(ev.button !== 0) { return; }
		if(ev.target && ev.target.closest && (ev.target.closest(".hm_Zoom_Controls") || ev.target.closest(".hm_Floating_Back_Btn") || ev.target.closest(".qm_Optionals_Overlay") || ev.target.closest(".qm_Unlocalized_Overlay") || ev.target.closest(".hm_Legend_Dock") || ev.target.closest(".hm_Left_Net_Dock") || ev.target.closest(".hm_Radial_Selector_Overlay") || ev.target.closest(".qm_Floor_Pill_Bar") || ev.target.closest(".hm_Viewport_Route_Dur_Badge") || ev.target.closest(".hm_Viewport_TopLeft_Bar") || ev.target.closest(".hm_Area_Search_Wrap"))) { return; }
		hub_Map_Zoom_State.dragging = true;
		hub_Map_Zoom_State.moved = false;
		hub_Map_Zoom_State.start_X = ev.clientX;
		hub_Map_Zoom_State.start_Y = ev.clientY;
		hub_Map_Zoom_State.orig_VX = hub_Map_Zoom_State.vx;
		hub_Map_Zoom_State.orig_VY = hub_Map_Zoom_State.vy;
		const dim = get_Active_Map_Stage_Dimensions();
		const svg = document.getElementById("hm_Overlay_SVG");
		const map_W = dim ? dim.width : 810;
		const map_H = dim ? dim.height : 695;
		hub_Map_Zoom_State._drag_Box = get_SVG_Rendered_Content_Box(svg, map_W, map_H);
		hub_Map_Zoom_State._drag_Dim = { width: map_W, height: map_H };
		vp.classList.add("is_Panning");
	});

	window.addEventListener("mousemove", function(ev)
	{
		if(!hub_Map_Zoom_State.dragging) { return; }
		hub_Map_Zoom_State._pending_X = ev.clientX;
		hub_Map_Zoom_State._pending_Y = ev.clientY;
		if(!hub_Map_Zoom_State._pan_Raf)
		{
			hub_Map_Zoom_State._pan_Raf = requestAnimationFrame(function()
			{
				hub_Map_Zoom_State._pan_Raf = 0;
				if(!hub_Map_Zoom_State.dragging) { return; }
				const dx = hub_Map_Zoom_State._pending_X - hub_Map_Zoom_State.start_X;
				const dy = hub_Map_Zoom_State._pending_Y - hub_Map_Zoom_State.start_Y;
				if(Math.hypot(dx, dy) > 4) { hub_Map_Zoom_State.moved = true; }
				const d = hub_Map_Zoom_State._drag_Dim || get_Active_Map_Stage_Dimensions() || { width: 810, height: 695 };
				const box = hub_Map_Zoom_State._drag_Box || get_SVG_Rendered_Content_Box(document.getElementById("hm_Overlay_SVG"), d.width, d.height);
				hub_Map_Zoom_State.vx = hub_Map_Zoom_State.orig_VX - (dx / box.width) * (d.width / hub_Map_Zoom_State.scale);
				hub_Map_Zoom_State.vy = hub_Map_Zoom_State.orig_VY - (dy / box.height) * (d.height / hub_Map_Zoom_State.scale);
				apply_Hub_Map_Zoom_Transform();
			});
		}
	});

	// Suppress default browser context menu EVERYWHERE inside Hub & Quest Map viewports!
	vp.addEventListener("contextmenu", function(ev)
	{
		if(ev.target && (ev.target.tagName === "INPUT" || ev.target.tagName === "TEXTAREA")) { return; }
		ev.preventDefault();
		if(ev.target && ev.target.closest && (ev.target.closest(".hm_Radial_Selector_Overlay") || ev.target.closest(".hm_Hist_Back_Btn"))) { return; }
		if(active_Hub_Map_View_Layer === "quest")
		{
			if(ev.target && ev.target.closest && (ev.target.closest(".qm_Node_Pos") || ev.target.closest(".qm_Enemy_Pin_Pos") || ev.target.closest(".qm_Room_Cong_Pos") || ev.target.closest(".qm_DDoor_Arc_Group") || ev.target.closest(".qm_Route_Leg_Group") || ev.target.closest(".hm_Viewport_TopLeft_Bar") || ev.target.closest(".hm_Legend_Dock") || ev.target.closest(".hm_Left_Net_Dock") || ev.target.closest(".qm_Optionals_Overlay") || ev.target.closest(".qm_Unlocalized_Overlay"))) { return; }
			if(typeof open_Quest_Map_Point_Context_Menu === "function") { open_Quest_Map_Point_Context_Menu(ev); }
			return;
		}
		if(active_Hub_Map_View_Layer !== "hub") { return; }
		if(ev.target && ev.target.closest && (ev.target.closest(".hm_Quest_Pin") || ev.target.closest(".hm_Portal_Pin") || ev.target.closest(".hm_Quest_Giver_Pin") || ev.target.closest(".hm_POI_Hotspot") || ev.target.closest(".hm_Hub_Detour_Pin") || ev.target.closest(".hm_Route_Leg_Group") || ev.target.closest(".hm_Viewport_TopLeft_Bar") || ev.target.closest(".hm_Legend_Dock") || ev.target.closest(".hm_Left_Net_Dock"))) { return; }
		open_Hub_Map_Portal_Context_Menu(ev, "");
	});

	window.addEventListener("mousedown", function(ev)
	{
		const ctx = document.getElementById("hm_Context_Menu");
		if(ctx && ctx.style.display !== "none" && (!ev.target || !ctx.contains(ev.target)))
		{
			close_Hub_Map_Context_Menu();
		}
		if(!ev.target || !ev.target.closest || !ev.target.closest(".hm_Area_Search_Wrap"))
		{
			close_All_Map_Area_Search_Dropdowns();
		}
	});

	window.addEventListener("keydown", function(ev)
	{
		if(ev.key === "Escape")
		{
			close_Hub_Map_Context_Menu();
			close_Hub_Map_Radial_Selector();
			close_All_Map_Area_Search_Dropdowns();
			if(typeof close_Travel_Access_Modal === "function") { close_Travel_Access_Modal(); }
		}
	});

	window.addEventListener("mouseup", function()
	{
		if(!hub_Map_Zoom_State.dragging) { return; }
		hub_Map_Zoom_State.dragging = false;
		const vp_El = document.getElementById("hm_Map_Viewport");
		if(vp_El) { vp_El.classList.remove("is_Panning"); }
		if(hub_Map_Zoom_State.moved)
		{
			setTimeout(() => { hub_Map_Zoom_State.moved = false; }, 40);
		}
	});
}

function apply_Hub_Map_Zoom_Transform()
{
	// Native SVG viewBox zoom (up to 6x, zero GPU bitmap blur!) with gentle inverse pin & stroke scaling — works on BOTH Hub Maps and Quest Interior Maps!
	const svg = document.getElementById("hm_Overlay_SVG");
	const stage = document.getElementById("hm_Zoom_Stage");
	const btn = document.getElementById("hm_Zoom_Reset_Btn");
	const dim = get_Active_Map_Stage_Dimensions();
	if(!svg || !dim) { return; }
	if(stage && stage.style.transform) { stage.style.transform = ""; }
	const map_W = dim.width;
	const map_H = dim.height;
	const s = Math.max(0.75, Math.min(6.0, hub_Map_Zoom_State.scale));
	hub_Map_Zoom_State.scale = s;
	const view_W = map_W / s;
	const view_H = map_H / s;
	// Allow zooming out to 75% and dragging smoothly into the DDO shadowy border while keeping the map well in view
	const pad_X = Math.min(view_W * 0.65, map_W * 0.65);
	const pad_Y = Math.min(view_H * 0.65, map_H * 0.65);
	hub_Map_Zoom_State.vx = Math.max(-pad_X, Math.min(map_W - view_W + pad_X, hub_Map_Zoom_State.vx));
	hub_Map_Zoom_State.vy = Math.max(-pad_Y, Math.min(map_H - view_H + pad_Y, hub_Map_Zoom_State.vy));
	svg.setAttribute("viewBox", hub_Map_Zoom_State.vx.toFixed(2) + " " + hub_Map_Zoom_State.vy.toFixed(2) + " " + view_W.toFixed(2) + " " + view_H.toFixed(2));
	// Only recompute CSS scale vars & anchor triangles when zoom scale or SVG DOM actually changed (skips work on pure pan frames!)
	const scale_Changed = Math.abs(s - (svg._last_Zoom_Scale || -1)) > 1e-4 || svg._last_Zoom_First !== svg.firstChild;
	if(scale_Changed)
	{
		svg._last_Zoom_Scale = s;
		svg._last_Zoom_First = svg.firstChild;
		const sf = compute_Hub_Map_Scale_Factors(s, dim.hub_Data);
		svg.style.setProperty("--hm-pin-scale", sf.pin_Scale.toFixed(3));
		svg.style.setProperty("--hm-line-scale", sf.line_Scale.toFixed(3));
		if(!dim.is_Quest) { sync_Hub_Map_Anchor_Triangles_For_Zoom(svg, s); }
	}
	const center_VX = (map_W - view_W) / 2;
	const center_VY = (map_H - view_H) / 2;
	const is_Panned = (s <= 1.001) && (Math.abs(hub_Map_Zoom_State.vx - center_VX) > 2 || Math.abs(hub_Map_Zoom_State.vy - center_VY) > 2);
	const next_Btn_Txt = Math.round(s * 100) + "%" + (is_Panned ? " ⌖" : "");
	if(btn && btn.textContent !== next_Btn_Txt) { btn.textContent = next_Btn_Txt; }
}

function adjust_Hub_Map_Zoom(factor, pivot_X = null, pivot_Y = null)
{
	close_Hub_Map_Radial_Selector();
	const svg = document.getElementById("hm_Overlay_SVG");
	const dim = get_Active_Map_Stage_Dimensions();
	if(!svg || !dim) { return; }
	const map_W = dim.width;
	const map_H = dim.height;
	const box = get_SVG_Rendered_Content_Box(svg, map_W, map_H);
	const old_S = hub_Map_Zoom_State.scale;
	const new_S = Math.max(0.75, Math.min(6.0, old_S * factor));
	if(Math.abs(new_S - old_S) < 1e-4) { return; }
	const frac_X = (pivot_X !== null && box.width > 0) ? Math.max(0, Math.min(1, pivot_X / box.width)) : 0.5;
	const frac_Y = (pivot_Y !== null && box.height > 0) ? Math.max(0, Math.min(1, pivot_Y / box.height)) : 0.5;
	const cur_U = hub_Map_Zoom_State.vx + frac_X * (map_W / old_S);
	const cur_V = hub_Map_Zoom_State.vy + frac_Y * (map_H / old_S);
	hub_Map_Zoom_State.scale = new_S;
	hub_Map_Zoom_State.vx = cur_U - frac_X * (map_W / new_S);
	hub_Map_Zoom_State.vy = cur_V - frac_Y * (map_H / new_S);
	apply_Hub_Map_Zoom_Transform();
}

function reset_Hub_Map_Zoom_Pan()
{
	hub_Map_Zoom_State.scale = 1;
	hub_Map_Zoom_State.vx = 0;
	hub_Map_Zoom_State.vy = 0;
	apply_Hub_Map_Zoom_Transform();
}

function get_Active_Current_Hub_Node()
{
	if(typeof get_Effective_Current_Hub_Info !== "function") { return ""; }
	const cur = get_Effective_Current_Hub_Info();
	if(!cur || !cur.hub) { return ""; }
	return cur.hub === "Guild Airship" ? "__Guild_Airship__" : cur.hub;
}

let hub_Map_Mount_Location = "modal"; // "modal" | "inline"
let inline_Hub_Map_Expanded = true; // Default ON as a prominent workspace feature!
let inline_Hub_Map_Tall = false;
let hub_Map_Pin_Filters_Bar_Open = false;

const HUB_MAP_LEGEND_ITEMS = [
	{ key: "show_Quest_Door",     sprite: "door",       section: "quests",   label: "Quest Entrance",        desc: "Dungeon quest entrances & NPC quest portals" },
	{ key: "show_Raid",           sprite: "raid",       section: "quests",   label: "Raid Entrance",         desc: "Raid dungeon entrances & raid bestowers" },
	{ key: "show_Challenge",      sprite: "challenge",  section: "quests",   label: "Challenge",             desc: "Challenge entrances & challenge vendors" },
	{ key: "show_Quest_Giver",    sprite: "npc",        section: "quests",   label: "Quest Giver",           desc: "Quest Givers & story NPCs (always shown when actively routed)" },
	{ key: "show_Saga",           sprite: "saga",       section: "quests",   label: "Saga Giver",            desc: "Saga quest bestowers & Saga reward NPCs" },
	{ key: "show_Hub_Gate",       sprite: "hub",        section: "travel",   label: "Hub Gate",              desc: "Public ward gates, doors, ships & hub-to-hub connections" },
	{ key: "show_Wilderness",     sprite: "wilderness", section: "travel",   label: "Wilderness Gate",       desc: "Wilderness & explorer adventure area entrances" },
	{ key: "show_Airship",        sprite: "airship",    section: "travel",   label: "Guild Airship",         desc: "Guild Airship Spire Towers, boarding exits, Captain & Navigator" },
	{ key: "show_Teleporter",     sprite: "teleporter", section: "travel",   label: "Stormreach Teleporter", desc: "Stormreach public teleporter network nodes" },
	{ key: "show_Teleport_Spawn", sprite: "teleport",   section: "travel",   label: "Teleport Spawn",        desc: "Spell / D12 / Recall landing pads & below-deck teleporters" },
	{ key: "show_Tavern",         sprite: "tavern",     section: "services", label: "Tavern",                desc: "Taverns & rest inns" },
	{ key: "show_Bank",           sprite: "bank",       section: "services", label: "Bank",                  desc: "Character, Shared & Guild Banks" },
	{ key: "show_Auction",        sprite: "auction",    section: "services", label: "Auction House",         desc: "Auctioneers & Astral Shard Exchange" },
	{ key: "show_Mailbox",        sprite: "mailbox",    section: "services", label: "Mailbox",               desc: "Mailboxes for sending & receiving items" },
	{ key: "show_Vendor",         sprite: "vendor",     section: "services", label: "Vendor / Shop",         desc: "General, spell, scroll, potion, armor & repair vendors" },
	{ key: "show_Pawn",           sprite: "pawn",       section: "services", label: "Pawn Broker",           desc: "Pawn Brokers (specialty buyback & trade vendors)" },
	{ key: "show_Hireling",       sprite: "hireling",   section: "services", label: "Hireling Vendor",       desc: "Hireling contract vendors" },
	{ key: "show_Trainer",        sprite: "trainer",    section: "services", label: "Class Trainer",         desc: "Class & Epic Destiny Trainers (synced with Trainers plan)" },
	{ key: "show_Collector",      sprite: "collector",  section: "services", label: "Collector / Trader",    desc: "Collectable turn-ins, relic traders & reward NPCs" },
	{ key: "show_Crafting",       sprite: "crafting",   section: "services", label: "Crafting / Altar",      desc: "Cannith Crafting, Stone of Change, Eldritch & Augment altars" },
	{ key: "show_Shrine",         sprite: "shrine",     section: "services", label: "Spirit Binder / Shrine",desc: "Spirit Binders, Resurrection Shrines & Buff Bars" },
	{ key: "show_Patron",         sprite: "patron",     section: "services", label: "Favor Patron",          desc: "House & Faction Favor Patron agents" },
	{ key: "show_Landmark",       sprite: "landmark",   section: "services", label: "Landmark / POI",        desc: "Points of interest, guild halls & notable landmarks" }
];

const QUEST_MAP_LEGEND_ITEMS = [
	{ key: "entrance",    glyph: "IN",  fill: "#22c55e", shape: "circle", label: "Entrance",           desc: "Dungeon entrance spawn (double-click to exit to hub)" },
	{ key: "exit_door",   glyph: "OUT", fill: "#22c55e", shape: "circle", label: "Exit Door",          desc: "Dungeon exit door or recall portal back to hub (double-click to exit)" },
	{ key: "objective",   glyph: "★",   fill: "#f59e0b", shape: "circle", label: "Main Objective",     desc: "Required quest completion objective" },
	{ key: "optional",    glyph: "☆",   fill: "#a855f7", shape: "circle", label: "Optional Objective", desc: "Optional objective (click pin on map to toggle in route)" },
	{ key: "portal",      glyph: "◉",   fill: "#38bdf8", shape: "portal", label: "Internal Portal",    desc: "Dungeon teleport portal or chamber link" },
	{ key: "door",        glyph: "D",   fill: "#cbd5e1", shape: "square", label: "Door / Gate",        desc: "Locked, secret, lever-gated, or closed dungeon door" },
	{ key: "key",         glyph: "K",   fill: "#fbbf24", shape: "circle", label: "Key",                desc: "Quest key pickup (~0.2s)" },
	{ key: "crest",       glyph: "◈",   fill: "#10b981", shape: "circle", label: "Crest / Socket",     desc: "Crest pickup or crest socket (~0.2s)" },
	{ key: "lever",       glyph: "L",   fill: "#38bdf8", shape: "circle", label: "Lever / Valve",      desc: "Interactive lever, valve, or switch (~3s)" },
	{ key: "puzzle",      glyph: "❖",   fill: "#818cf8", shape: "circle", label: "Puzzle",             desc: "Tile, rune, mirror, or lights-out puzzle" },
	{ key: "chest",       sprite: "chest", glyph: "C", fill: "#eab308", shape: "sprite", label: "Treasure Chest", desc: "Loot chest (~3s)" },
	{ key: "collectable", glyph: "♦",   fill: "#14b8a6", shape: "circle", label: "Collectable",        desc: "Collectable node (~0.2s)" },
	{ key: "encounter",   glyph: "⚔",   fill: "#ef4444", shape: "circle", label: "Encounter / Boss",   desc: "Major combat encounter or boss gate" },
	{ key: "trap",        glyph: "!",   fill: "#f97316", shape: "circle", label: "Trap / Control Box", desc: "Hazard trap or trap control panel" },
	{ key: "shrine",      glyph: "S",   fill: "#60a5fa", shape: "circle", label: "Rest / Rez Shrine",  desc: "Rest Shrine or Resurrection Shrine" },
	{ key: "landmark",    glyph: "i",   fill: "#64748b", shape: "circle", label: "Landmark / Room",    desc: "Named dungeon chamber, corridor, or area marker" }
];

let hub_Map_Pin_Filters = {
	show_Done: true,
	show_Skip_Life: false,
	show_Low_Skip: true,
	route_Chain_Turnins: true,
	quest_Pickup_Mode: "skip",
	// Individual Hub Map Pin Toggles
	show_Quest_Door: true,
	show_Raid: true,
	show_Challenge: true,
	show_Quest_Giver: true,
	show_Saga: true,
	show_Hub_Gate: true,
	show_Wilderness: true,
	show_Airship: true,
	show_Teleporter: true,
	show_Teleport_Spawn: true,
	show_Tavern: true,
	show_Bank: true,
	show_Auction: true,
	show_Mailbox: true,
	show_Vendor: true,
	show_Pawn: true,
	show_Hireling: true,
	show_Trainer: true,
	show_Collector: true,
	show_Crafting: true,
	show_Shrine: true,
	show_Patron: true,
	show_Landmark: true,
	// Individual Quest Interior Map Pin Toggles
	quest_Node_Types: {
		entrance: true,
		exit_door: true,
		objective: true,
		optional: true,
		portal: true,
		door: true,
		key: true,
		crest: true,
		lever: true,
		puzzle: true,
		chest: true,
		collectable: true,
		encounter: true,
		trap: true,
		shrine: true,
		landmark: true
	}
};

const HUB_MAP_PIN_FILTER_CB_MAP = {
	show_Done: "hm_Pin_Show_Done_Cb",
	show_Skip_Life: "hm_Pin_Show_Skip_Life_Cb",
	show_Low_Skip: "hm_Pin_Show_Low_Skip_Cb",
	route_Chain_Turnins: "hm_Route_Chain_Turnins_Cb"
};

function get_Hub_Map_Pin_Filters_For_Save()
{
	return Object.assign({}, hub_Map_Pin_Filters, {
		quest_Node_Types: Object.assign({}, hub_Map_Pin_Filters.quest_Node_Types || {})
	});
}

function restore_Hub_Map_Pin_Filters_From_Save(saved)
{
	if(!saved || typeof saved !== "object") { return; }
	for(const k of Object.keys(HUB_MAP_PIN_FILTER_CB_MAP))
	{
		if(saved[k] !== undefined) { hub_Map_Pin_Filters[k] = Boolean(saved[k]); }
	}
	// Restore individual hub pin toggles
	for(let i = 0; i < HUB_MAP_LEGEND_ITEMS.length; i++)
	{
		const k = HUB_MAP_LEGEND_ITEMS[i].key;
		if(saved[k] !== undefined) { hub_Map_Pin_Filters[k] = Boolean(saved[k]); }
	}
	// Backwards-compatible migration from legacy grouped pin filters
	if(saved.show_Quest_Givers !== undefined && saved.show_Quest_Giver === undefined)
	{
		hub_Map_Pin_Filters.show_Quest_Giver = Boolean(saved.show_Quest_Givers);
	}
	if(saved.show_Gates !== undefined && saved.show_Hub_Gate === undefined)
	{
		hub_Map_Pin_Filters.show_Hub_Gate = Boolean(saved.show_Gates);
		hub_Map_Pin_Filters.show_Wilderness = Boolean(saved.show_Gates);
	}
	if(saved.show_Transits !== undefined && saved.show_Airship === undefined)
	{
		hub_Map_Pin_Filters.show_Airship = Boolean(saved.show_Transits);
		hub_Map_Pin_Filters.show_Teleporter = Boolean(saved.show_Transits);
		hub_Map_Pin_Filters.show_Teleport_Spawn = Boolean(saved.show_Transits);
	}
	if(saved.show_Taverns !== undefined && saved.show_Tavern === undefined)
	{
		hub_Map_Pin_Filters.show_Tavern = Boolean(saved.show_Taverns);
	}
	if(saved.show_Bank_Auction !== undefined && saved.show_Bank === undefined)
	{
		const v = Boolean(saved.show_Bank_Auction);
		hub_Map_Pin_Filters.show_Bank = v;
		hub_Map_Pin_Filters.show_Auction = v;
		hub_Map_Pin_Filters.show_Mailbox = v;
	}
	if(saved.show_Shops !== undefined && saved.show_Vendor === undefined)
	{
		const v = Boolean(saved.show_Shops);
		hub_Map_Pin_Filters.show_Vendor = v;
		hub_Map_Pin_Filters.show_Pawn = v;
		hub_Map_Pin_Filters.show_Hireling = v;
	}
	if(saved.show_Collectors !== undefined && saved.show_Collector === undefined)
	{
		hub_Map_Pin_Filters.show_Collector = Boolean(saved.show_Collectors);
	}
	if(saved.show_Crafting !== undefined && saved.show_Shrine === undefined)
	{
		hub_Map_Pin_Filters.show_Shrine = Boolean(saved.show_Crafting);
	}
	if(saved.show_Patrons_NPCs !== undefined && saved.show_Patron === undefined)
	{
		const v = Boolean(saved.show_Patrons_NPCs);
		hub_Map_Pin_Filters.show_Patron = v;
		hub_Map_Pin_Filters.show_Saga = v;
		hub_Map_Pin_Filters.show_Landmark = v;
	}
	if(saved.quest_Node_Types && typeof saved.quest_Node_Types === "object")
	{
		if(!hub_Map_Pin_Filters.quest_Node_Types) { hub_Map_Pin_Filters.quest_Node_Types = {}; }
		for(let i = 0; i < QUEST_MAP_LEGEND_ITEMS.length; i++)
		{
			const qk = QUEST_MAP_LEGEND_ITEMS[i].key;
			if(saved.quest_Node_Types[qk] !== undefined)
			{
				hub_Map_Pin_Filters.quest_Node_Types[qk] = Boolean(saved.quest_Node_Types[qk]);
			}
		}
	}
	if(typeof saved.quest_Pickup_Mode === "string" && ["skip", "required_only", "solo"].includes(saved.quest_Pickup_Mode))
	{
		hub_Map_Pin_Filters.quest_Pickup_Mode = saved.quest_Pickup_Mode;
	}
	if(typeof hub_Map_Trainer_Plan !== "undefined" && hub_Map_Trainer_Plan)
	{
		hub_Map_Pin_Filters.show_Trainer = hub_Map_Trainer_Plan.filter_Mode !== "hide";
	}
	sync_Hub_Map_Pin_Filter_UI();
}

function get_Hidden_Map_Legend_Count(layer_Mode = "")
{
	const mode = layer_Mode || active_Hub_Map_View_Layer || "hub";
	let hidden = 0;
	if(mode === "quest")
	{
		const qm = hub_Map_Pin_Filters.quest_Node_Types || {};
		for(let i = 0; i < QUEST_MAP_LEGEND_ITEMS.length; i++)
		{
			if(qm[QUEST_MAP_LEGEND_ITEMS[i].key] === false) { hidden++; }
		}
		return hidden;
	}
	for(let i = 0; i < HUB_MAP_LEGEND_ITEMS.length; i++)
	{
		const k = HUB_MAP_LEGEND_ITEMS[i].key;
		if(k === "show_Trainer")
		{
			if(hub_Map_Trainer_Plan.filter_Mode === "hide") { hidden++; }
		}
		else if(hub_Map_Pin_Filters[k] === false)
		{
			hidden++;
		}
	}
	if(!hub_Map_Pin_Filters.show_Done) { hidden++; }
	if(!hub_Map_Pin_Filters.show_Low_Skip) { hidden++; }
	return hidden;
}

function sync_Hub_Map_Pin_Filter_UI()
{
	for(const k of Object.keys(HUB_MAP_PIN_FILTER_CB_MAP))
	{
		const el = document.getElementById(HUB_MAP_PIN_FILTER_CB_MAP[k]);
		if(el) { el.checked = Boolean(hub_Map_Pin_Filters[k]); }
	}
	const qpm_Sel = document.getElementById("hm_Quest_Pickup_Mode_Select");
	if(qpm_Sel) { qpm_Sel.value = hub_Map_Pin_Filters.quest_Pickup_Mode || "skip"; }
	hub_Map_Pin_Filters.show_Trainer = hub_Map_Trainer_Plan.filter_Mode !== "hide";
	const hidden_Count = get_Hidden_Map_Legend_Count("hub");
	const btn = document.getElementById("hm_Pin_Filters_Btn");
	if(btn)
	{
		btn.textContent = hidden_Count > 0
			? ("🗺 Legend (" + hidden_Count + " off) " + (hub_Map_Pin_Filters_Bar_Open ? "▴" : "▾"))
			: ("🗺 Legend " + (hub_Map_Pin_Filters_Bar_Open ? "▴" : "▾"));
		btn.classList.toggle("vm_Quick_Btn_Active", hub_Map_Pin_Filters_Bar_Open || hidden_Count > 0);
	}
	const dock = document.getElementById("hm_Legend_Dock");
	if(dock)
	{
		dock.classList.toggle("is_Collapsed", !hub_Map_Pin_Filters_Bar_Open);
		dock.classList.toggle("is_Expanded", hub_Map_Pin_Filters_Bar_Open);
	}
}

let _last_Map_Legend_Count_Map = null;

function toggle_Hub_Map_Pin_Filters_Bar(force_State)
{
	hub_Map_Pin_Filters_Bar_Open = (typeof force_State === "boolean") ? force_State : !hub_Map_Pin_Filters_Bar_Open;
	hide_Hub_Map_Tooltip();
	sync_Hub_Map_Pin_Filter_UI();
	if(active_Hub_Map_View_Layer === "hub" || active_Hub_Map_View_Layer === "quest")
	{
		// Only re-render the Legend dock itself without rebuilding the entire 3D map SVG!
		render_Map_Legend_Dock(active_Hub_Map_View_Layer, _last_Map_Legend_Count_Map);
	}
}

function on_Hub_Map_Pin_Filter_Changed()
{
	for(const k of Object.keys(HUB_MAP_PIN_FILTER_CB_MAP))
	{
		const el = document.getElementById(HUB_MAP_PIN_FILTER_CB_MAP[k]);
		if(el) { hub_Map_Pin_Filters[k] = Boolean(el.checked); }
	}
	const qpm_Sel = document.getElementById("hm_Quest_Pickup_Mode_Select");
	if(qpm_Sel) { hub_Map_Pin_Filters.quest_Pickup_Mode = String(qpm_Sel.value || "skip"); }
	sync_Hub_Map_Pin_Filter_UI();
	render_Hub_Map_Tab();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function toggle_Map_Legend_Pin(legend_Key, checked, is_Quest_Mode = false)
{
	const val = Boolean(checked);
	if(is_Quest_Mode)
	{
		if(!hub_Map_Pin_Filters.quest_Node_Types) { hub_Map_Pin_Filters.quest_Node_Types = {}; }
		hub_Map_Pin_Filters.quest_Node_Types[legend_Key] = val;
	}
	else if(legend_Key === "show_Trainer")
	{
		hub_Map_Pin_Filters.show_Trainer = val;
		if(!val)
		{
			hub_Map_Trainer_Plan.filter_Mode = "hide";
		}
		else if(hub_Map_Trainer_Plan.filter_Mode === "hide")
		{
			hub_Map_Trainer_Plan.filter_Mode = (hub_Map_Trainer_Plan.planned_Classes && hub_Map_Trainer_Plan.planned_Classes.length > 0) ? "plan" : "all";
		}
	}
	else
	{
		hub_Map_Pin_Filters[legend_Key] = val;
	}
	sync_Hub_Map_Pin_Filter_UI();
	render_Hub_Map_Tab();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function apply_Hub_Map_Pin_Filter_Preset(preset, is_Quest_Mode = false)
{
	if(is_Quest_Mode)
	{
		if(!hub_Map_Pin_Filters.quest_Node_Types) { hub_Map_Pin_Filters.quest_Node_Types = {}; }
		const core_Quest = new Set(["entrance", "exit_door", "objective", "optional", "portal", "door", "key", "crest", "lever", "puzzle", "chest"]);
		for(let i = 0; i < QUEST_MAP_LEGEND_ITEMS.length; i++)
		{
			const qk = QUEST_MAP_LEGEND_ITEMS[i].key;
			hub_Map_Pin_Filters.quest_Node_Types[qk] = (preset === "clean") ? core_Quest.has(qk) : true;
		}
	}
	else if(preset === "clean")
	{
		const core_Hub = new Set(["show_Quest_Door", "show_Raid", "show_Challenge", "show_Hub_Gate", "show_Wilderness", "show_Airship", "show_Teleporter", "show_Teleport_Spawn"]);
		hub_Map_Pin_Filters.show_Done = true;
		hub_Map_Pin_Filters.show_Skip_Life = false;
		hub_Map_Pin_Filters.show_Low_Skip = true;
		for(let i = 0; i < HUB_MAP_LEGEND_ITEMS.length; i++)
		{
			const k = HUB_MAP_LEGEND_ITEMS[i].key;
			hub_Map_Pin_Filters[k] = core_Hub.has(k);
		}
		hub_Map_Trainer_Plan.filter_Mode = "hide";
	}
	else
	{
		hub_Map_Pin_Filters.show_Done = true;
		hub_Map_Pin_Filters.show_Skip_Life = false;
		hub_Map_Pin_Filters.show_Low_Skip = true;
		for(let i = 0; i < HUB_MAP_LEGEND_ITEMS.length; i++)
		{
			hub_Map_Pin_Filters[HUB_MAP_LEGEND_ITEMS[i].key] = true;
		}
		if(hub_Map_Trainer_Plan.filter_Mode === "hide")
		{
			hub_Map_Trainer_Plan.filter_Mode = (hub_Map_Trainer_Plan.planned_Classes && hub_Map_Trainer_Plan.planned_Classes.length > 0) ? "plan" : "all";
		}
	}
	sync_Hub_Map_Pin_Filter_UI();
	render_Hub_Map_Tab();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function get_Hub_POI_Legend_Key(category)
{
	const cat = String(category || "").toLowerCase();
	if(cat.includes("trainer")) { return "show_Trainer"; }
	if(cat.includes("tavern")) { return "show_Tavern"; }
	if(cat.includes("bank")) { return "show_Bank"; }
	if(cat.includes("auction")) { return "show_Auction"; }
	if(cat.includes("mail")) { return "show_Mailbox"; }
	if(cat.includes("saga")) { return "show_Saga"; }
	if(cat.includes("quest giver")) { return "show_Quest_Giver"; }
	if(cat.includes("raid")) { return "show_Raid"; }
	if(cat.includes("challenge")) { return "show_Challenge"; }
	if(cat.includes("quest")) { return "show_Quest_Door"; }
	if(cat.includes("wilderness")) { return "show_Wilderness"; }
	if(cat.includes("airship")) { return "show_Airship"; }
	if(cat.includes("teleporter")) { return "show_Teleporter"; }
	if(cat.includes("hub gate") || cat.includes("gate")) { return "show_Hub_Gate"; }
	if(cat.includes("patron")) { return "show_Patron"; }
	if(cat.includes("pawn")) { return "show_Pawn"; }
	if(cat.includes("hireling")) { return "show_Hireling"; }
	if(cat.includes("shop") || cat.includes("vendor")) { return "show_Vendor"; }
	if(cat.includes("collector") || cat.includes("trader") || cat.includes("event") || cat.includes("reward")) { return "show_Collector"; }
	if(cat.includes("shrine") || cat.includes("spirit") || cat.includes("binder")) { return "show_Shrine"; }
	if(cat.includes("craft") || cat.includes("altar") || cat.includes("forge")) { return "show_Crafting"; }
	return "show_Landmark";
}

function should_Show_Hub_POI_Category(category)
{
	const k = get_Hub_POI_Legend_Key(category);
	if(k === "show_Trainer") { return hub_Map_Trainer_Plan.filter_Mode !== "hide"; }
	return hub_Map_Pin_Filters[k] !== false;
}

function get_Hub_Portal_Legend_Key(portal_Kind)
{
	if(portal_Kind === "wilderness") { return "show_Wilderness"; }
	if(portal_Kind === "airship") { return "show_Airship"; }
	if(portal_Kind === "teleporter") { return "show_Teleporter"; }
	if(portal_Kind === "teleport") { return "show_Teleport_Spawn"; }
	return "show_Hub_Gate";
}

function should_Show_Hub_Portal_Kind(portal_Kind)
{
	return hub_Map_Pin_Filters[get_Hub_Portal_Legend_Key(portal_Kind)] !== false;
}

function get_Hub_Quest_Legend_Key(entry)
{
	if(!entry) { return "show_Quest_Door"; }
	const kind = String(entry.kind || "").toLowerCase();
	const adv_Type = String((entry.row && entry.row.adventure_Type) || "").toLowerCase();
	if(kind.includes("raid") || adv_Type === "raid") { return "show_Raid"; }
	if(kind.includes("challenge") || adv_Type === "challenge") { return "show_Challenge"; }
	return "show_Quest_Door";
}

function should_Show_Hub_Quest_Entry_Kind(entry)
{
	return hub_Map_Pin_Filters[get_Hub_Quest_Legend_Key(entry)] !== false;
}

function get_Quest_Interior_Node_Legend_Key(node_Type)
{
	const t = String(node_Type || "").toLowerCase();
	if(t === "start" || t === "entrance") { return "entrance"; }
	if(t === "exit_door" || t === "end_exit" || t === "recall") { return "exit_door"; }
	if(t === "crest_socket" || t === "collect_item" || t === "socket_item") { return "crest"; }
	if(t === "puzzle_tile" || t === "puzzle_mirror" || t === "solve_puzzle") { return "puzzle"; }
	if(t === "valve") { return "lever"; }
	if(t === "talk_npc" || t === "kill_boss") { return "objective"; }
	if(t === "clear_gate_encounter") { return "encounter"; }
	if(t === "enter_portal") { return "portal"; }
	return t;
}

function should_Show_Quest_Interior_Node(node_Type)
{
	const k = get_Quest_Interior_Node_Legend_Key(node_Type);
	const map = hub_Map_Pin_Filters.quest_Node_Types;
	if(!map || map[k] === undefined) { return true; }
	return map[k] !== false;
}

function show_Map_Legend_Item_Tooltip(ev, label, desc, count, is_Checked)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	if(!tip) { return; }
	const cnt_Pill = (typeof count === "number")
		? (" <span class = \"hm_Tip_Pill " + (count > 0 ? "is_Rec" : "is_Filtered") + "\">" + count + " here</span>")
		: "";
	const state_Txt = is_Checked ? "Shown" : "Hidden";
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + escape_HTML_Attribute(label) + cnt_Pill + "</div>"
		+ "<div class = \"hm_Tip_Row\">" + escape_HTML_Attribute(desc) + "</div>"
		+ "<div class = \"hm_Tip_Sub\">Status: <strong>" + state_Txt + "</strong> · Click checkbox to toggle</div>";
	tip.style.display = "block";
	move_Hub_Map_Tooltip(ev);
}

let hub_Map_Dock_Active_Tab = "legend"; // "legend" | "optionals" | "teleports" | "overrides"

function switch_Map_Left_Dock_Tab(tab_Key)
{
	hub_Map_Dock_Active_Tab = String(tab_Key || "legend");
	hub_Map_Pin_Filters_Bar_Open = true;
	hide_Hub_Map_Tooltip();
	sync_Hub_Map_Pin_Filter_UI();
	if(active_Hub_Map_View_Layer === "hub" || active_Hub_Map_View_Layer === "quest")
	{
		render_Map_Legend_Dock(active_Hub_Map_View_Layer, _last_Map_Legend_Count_Map);
	}
}

function render_Map_Legend_Dock(layer_Mode, count_Map = null)
{
	if(count_Map) { _last_Map_Legend_Count_Map = count_Map; }
	const dock = document.getElementById("hm_Legend_Dock");
	if(!dock) { return; }
	if(layer_Mode !== "hub" && layer_Mode !== "quest")
	{
		dock.style.display = "none";
		dock.innerHTML = "";
		return;
	}
	dock.style.display = "flex";
	const is_Quest = (layer_Mode === "quest");
	if(!is_Quest && (hub_Map_Dock_Active_Tab === "optionals" || hub_Map_Dock_Active_Tab === "overrides"))
	{
		hub_Map_Dock_Active_Tab = "legend";
	}
	const active_Tab = hub_Map_Dock_Active_Tab || "legend";
	const hidden_Count = get_Hidden_Map_Legend_Count(layer_Mode);
	const is_Wide = Boolean(hub_Map_Pin_Filters_Bar_Open && active_Tab !== "legend");
	dock.classList.toggle("is_Collapsed", !hub_Map_Pin_Filters_Bar_Open);
	dock.classList.toggle("is_Expanded", hub_Map_Pin_Filters_Bar_Open);
	dock.classList.toggle("is_Wide_Tab", is_Wide);

	if(!hub_Map_Pin_Filters_Bar_Open)
	{
		const collapsed_Tip = hidden_Count > 0
			? ("Expand Map Drawer — Legend, Optionals & Teleports (" + hidden_Count + " pin type" + (hidden_Count === 1 ? "" : "s") + " hidden)")
			: "Expand Map Drawer (Legend · Optionals · Teleports · Overrides)";
		dock.innerHTML = "<button type = \"button\" class = \"hm_Legend_Toggle_Pill is_Compact_Arrow" + (hidden_Count > 0 ? " has_Hidden" : "") + "\" onclick = \"toggle_Hub_Map_Pin_Filters_Bar(true)\" title = \"" + escape_HTML_Attribute(collapsed_Tip) + "\" aria-label = \"Expand Map Drawer\">"
			+ "<span class = \"hm_Legend_Inward_Arrow\">▶</span>"
			+ (hidden_Count > 0 ? "<span class = \"hm_Legend_Off_Dot\" aria-hidden = \"true\"></span>" : "")
			+ "</button>";
		return;
	}

	// Tab switcher strip inside the unified left drawer!
	const tabs_List = is_Quest
		? [
			{ id: "legend",    icon: "🗺", lbl: "Legend",    tip: "Toggle individual quest map pins" },
			{ id: "optionals", icon: "☆",  lbl: "Opts",      tip: "Manage quest optionals, failed overrides & ransack cutoffs" },
			{ id: "teleports", icon: "🌀", lbl: "TP / DD",   tip: "Dimension Door & Travel Access controls" },
			{ id: "overrides", icon: "📌", lbl: "Route",     tip: "Forced waypoints (After/Before) & skipped Dimension Doors" }
		]
		: [
			{ id: "legend",    icon: "🗺", lbl: "Legend",    tip: "Toggle individual hub map pins" },
			{ id: "teleports", icon: "🌀", lbl: "Travel",    tip: "Teleports, Airship & Travel Access pop-up" }
		];

	const tabs_HTML = "<div class = \"hm_Dock_Tab_Bar\">"
		+ tabs_List.map(t =>
			"<button type = \"button\" class = \"hm_Dock_Tab_Btn" + (active_Tab === t.id ? " is_Active" : "") + "\" onclick = \"switch_Map_Left_Dock_Tab('" + t.id + "')\" title = \"" + escape_HTML_Attribute(t.tip) + "\">"
			+ "<span>" + t.icon + "</span>" + (is_Wide ? ("<span class = \"hm_Dock_Tab_Lbl\">" + t.lbl + "</span>") : "") + "</button>"
		).join("")
		+ "</div>";

	let body_HTML = "";

	if(active_Tab === "legend")
	{
		const sprites = (typeof DDO_HUB_MAP_ICON_SPRITES !== "undefined") ? DDO_HUB_MAP_ICON_SPRITES : {};
		const counts = count_Map || _last_Map_Legend_Count_Map || {};
		const rows = [];

		if(is_Quest)
		{
			const q_Map = hub_Map_Pin_Filters.quest_Node_Types || {};
			for(let i = 0; i < QUEST_MAP_LEGEND_ITEMS.length; i++)
			{
				const it = QUEST_MAP_LEGEND_ITEMS[i];
				const checked = q_Map[it.key] !== false;
				const cnt = Number(counts[it.key] || 0);
				const sk = escape_HTML_Attribute(it.key).replace(/'/g, "\\'");
				const sl = escape_HTML_Attribute(it.label).replace(/'/g, "\\'");
				const sd = escape_HTML_Attribute(it.desc).replace(/'/g, "\\'");
				let icon_HTML = "";
				if(it.sprite && sprites[it.sprite])
				{
					icon_HTML = "<img class = \"hm_Legend_Sprite\" src = \"" + sprites[it.sprite] + "\" width = \"15\" height = \"15\" alt = \"" + escape_HTML_Attribute(it.label) + "\"/>";
				}
				else if(it.shape === "square")
				{
					icon_HTML = "<span class = \"hm_Legend_QBadge is_Square\" style = \"background:" + it.fill + ";\">" + escape_HTML_Attribute(it.glyph) + "</span>";
				}
				else if(it.shape === "portal")
				{
					icon_HTML = "<span class = \"hm_Legend_QBadge is_Portal\" style = \"border-color:" + it.fill + ";color:" + it.fill + ";\">" + escape_HTML_Attribute(it.glyph) + "</span>";
				}
				else
				{
					icon_HTML = "<span class = \"hm_Legend_QBadge\" style = \"background:" + it.fill + ";\">" + escape_HTML_Attribute(it.glyph) + "</span>";
				}
				rows.push("<label class = \"hm_Legend_Row" + (cnt === 0 ? " is_Zero" : "") + (!checked ? " is_Off" : "") + "\" title = \"" + escape_HTML_Attribute(it.label + " (" + cnt + " here) — " + it.desc) + "\" onmouseenter = \"show_Map_Legend_Item_Tooltip(event, '" + sl + "', '" + sd + "', " + cnt + ", " + (checked ? "true" : "false") + ")\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()\">"
					+ "<input type = \"checkbox\" " + (checked ? "checked " : "") + "onchange = \"toggle_Map_Legend_Pin('" + sk + "', this.checked, true)\"/>"
					+ icon_HTML
					+ (cnt > 0 ? ("<span class = \"hm_Legend_Cnt\">" + cnt + "</span>") : "")
					+ "</label>");
			}
		}
		else
		{
			let last_Sec = "";
			for(let i = 0; i < HUB_MAP_LEGEND_ITEMS.length; i++)
			{
				const it = HUB_MAP_LEGEND_ITEMS[i];
				if(last_Sec && it.section !== last_Sec)
				{
					rows.push("<div class = \"hm_Legend_Div\"></div>");
				}
				last_Sec = it.section;
				const checked = (it.key === "show_Trainer")
					? (hub_Map_Trainer_Plan.filter_Mode !== "hide")
					: (hub_Map_Pin_Filters[it.key] !== false);
				const cnt = Number(counts[it.key] || 0);
				const sk = escape_HTML_Attribute(it.key).replace(/'/g, "\\'");
				const sl = escape_HTML_Attribute(it.label).replace(/'/g, "\\'");
				const sd = escape_HTML_Attribute(it.desc).replace(/'/g, "\\'");
				const spr_URL = sprites[it.sprite] || "";
				const icon_HTML = spr_URL
					? ("<img class = \"hm_Legend_Sprite\" src = \"" + spr_URL + "\" width = \"15\" height = \"15\" alt = \"" + escape_HTML_Attribute(it.label) + "\"/>")
					: "<span class = \"hm_Legend_QBadge\" style = \"background:#38bdf8;\">•</span>";
				rows.push("<label class = \"hm_Legend_Row" + (cnt === 0 ? " is_Zero" : "") + (!checked ? " is_Off" : "") + "\" title = \"" + escape_HTML_Attribute(it.label + " (" + cnt + " here) — " + it.desc) + "\" onmouseenter = \"show_Map_Legend_Item_Tooltip(event, '" + sl + "', '" + sd + "', " + cnt + ", " + (checked ? "true" : "false") + ")\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()\">"
					+ "<input type = \"checkbox\" " + (checked ? "checked " : "") + "onchange = \"toggle_Map_Legend_Pin('" + sk + "', this.checked, false)\"/>"
					+ icon_HTML
					+ (cnt > 0 ? ("<span class = \"hm_Legend_Cnt\">" + cnt + "</span>") : "")
					+ "</label>");
			}
			rows.push("<div class = \"hm_Legend_Div\"></div>");
			const d_Chk = Boolean(hub_Map_Pin_Filters.show_Done);
			const l_Chk = Boolean(hub_Map_Pin_Filters.show_Low_Skip);
			const s_Chk = Boolean(hub_Map_Pin_Filters.show_Skip_Life);
			rows.push("<label class = \"hm_Legend_Row" + (!d_Chk ? " is_Off" : "") + "\" title = \"Completed Quests — Show quests already marked Completed this life\" onmouseenter = \"show_Map_Legend_Item_Tooltip(event, 'Completed Quests', 'Show quests already marked Completed this life', null, " + (d_Chk ? "true" : "false") + ")\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()\">"
				+ "<input type = \"checkbox\" id = \"hm_Pin_Show_Done_Cb\" " + (d_Chk ? "checked " : "") + "onchange = \"on_Hub_Map_Pin_Filter_Changed()\"/>"
				+ "<span class = \"hm_Dot hm_Dot_Done hm_Legend_Status_Dot\">✓</span></label>");
			rows.push("<label class = \"hm_Legend_Row" + (!l_Chk ? " is_Off" : "") + "\" title = \"Better to Skip Quests — Show low W/T quests flagged as Better to Skip\" onmouseenter = \"show_Map_Legend_Item_Tooltip(event, 'Better to Skip Quests', 'Show low W/T quests flagged as Better to Skip', null, " + (l_Chk ? "true" : "false") + ")\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()\">"
				+ "<input type = \"checkbox\" id = \"hm_Pin_Show_Low_Skip_Cb\" " + (l_Chk ? "checked " : "") + "onchange = \"on_Hub_Map_Pin_Filter_Changed()\"/>"
				+ "<span class = \"hm_Dot hm_Dot_Skip hm_Legend_Status_Dot\">✕</span></label>");
			rows.push("<label class = \"hm_Legend_Row" + (!s_Chk ? " is_Off" : "") + "\" title = \"Skipped This Life — Show quests manually marked Skip This Life\" onmouseenter = \"show_Map_Legend_Item_Tooltip(event, 'Skipped This Life', 'Show quests manually marked Skip This Life', null, " + (s_Chk ? "true" : "false") + ")\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()\">"
				+ "<input type = \"checkbox\" id = \"hm_Pin_Show_Skip_Life_Cb\" " + (s_Chk ? "checked " : "") + "onchange = \"on_Hub_Map_Pin_Filter_Changed()\"/>"
				+ "<span class = \"hm_Dot hm_Dot_Warn hm_Legend_Status_Dot\">⏭</span></label>");
		}
		body_HTML = "<div class = \"hm_Legend_Actions\">"
			+ "<button type = \"button\" class = \"hm_Legend_Mini_Btn\" onclick = \"apply_Hub_Map_Pin_Filter_Preset('all', " + (is_Quest ? "true" : "false") + ")\" title = \"Enable all pin types\">All</button>"
			+ "<button type = \"button\" class = \"hm_Legend_Mini_Btn\" onclick = \"apply_Hub_Map_Pin_Filter_Preset('clean', " + (is_Quest ? "true" : "false") + ")\" title = \"Show only core quests, portals &amp; gates\">Core</button>"
			+ "</div>"
			+ "<div class = \"hm_Legend_Scroll\">" + rows.join("") + "</div>";
	}
	else if(active_Tab === "optionals")
	{
		const sol = (typeof quest_Interior_Last_Solution !== "undefined") ? quest_Interior_Last_Solution : null;
		const q_Obj = sol && sol.quest ? sol.quest : null;
		const opts_HTML = (q_Obj && typeof build_Quest_Optionals_List_HTML === "function") ? build_Quest_Optionals_List_HTML(q_Obj, sol) : "";
		const safe_QK = q_Obj ? escape_HTML_Attribute(q_Obj.quest_Name).replace(/'/g, "\\'") : "";
		body_HTML = "<div class = \"hm_Dock_Rich_Body\">"
			+ (opts_HTML
				? ("<div class = \"hm_Dock_SubHdr\">☆ Quest Optionals" + (safe_QK ? (" <button type = \"button\" class = \"qm_Mini_Btn\" onclick = \"reset_Quest_Interior_Optional_Overrides('" + safe_QK + "')\" title = \"Reset optional overrides\">↺</button>") : "") + "</div>"
					+ "<div class = \"qm_Opt_Ov_List\">" + opts_HTML + "</div>")
				: "<div class = \"hm_Dock_Hint\">No optional objectives listed for this quest.</div>")
			+ "</div>";
	}
	else if(active_Tab === "teleports")
	{
		const raw_A = (typeof get_Raw_Travel_Access_Config === "function") ? get_Raw_Travel_Access_Config() : {};
		const eff_A = (typeof get_Active_Travel_Access_Config === "function") ? get_Active_Travel_Access_Config() : raw_A;
		const exp_Keys = ["sharn_Boarding_Pass", "morgrave_Teleport", "bottle_Of_Mist", "lamordia_Teleport", "myth_Drannor_Teleport", "darklake_Teleport", "feywild_Tuning_Fork", "isle_Of_Dread_Teleport", "saltmarsh_Teleport"];
		const exp_On = exp_Keys.filter(k => Boolean(raw_A[k])).length;
		const dd_HTML = (is_Quest && typeof build_Quest_DDoor_Inline_Controls_HTML === "function")
			? ("<div class = \"hm_Dock_SubHdr\">🌀 Dimension Door (In-Quest)</div>" + build_Quest_DDoor_Inline_Controls_HTML(active_Quest_Interior_Key))
			: "";
		const allow_Mid = (document.getElementById("hm_Mid_Hub_TP_Cb") || {}).checked !== false;
		const hub_Mid_HTML = !is_Quest
			? ("<label class = \"hm_Ctx_Check\" style = \"margin-bottom:6px;\"><input type = \"checkbox\" " + (allow_Mid ? "checked " : "") + "onchange = \"const cb = document.getElementById('hm_Mid_Hub_TP_Cb'); if(cb){ cb.checked = this.checked; } render_Hub_Map_Tab();\"> ⚡ Allow Mid-Hub Teleports</label>")
			: "";
		body_HTML = "<div class = \"hm_Dock_Rich_Body\">"
			+ dd_HTML
			+ hub_Mid_HTML
			+ "<div class = \"hm_Dock_SubHdr\" style = \"" + (is_Quest ? "margin-top:8px;" : "") + "\">🌐 Travel Access Summary</div>"
			+ "<div class = \"hm_Dock_Access_Pills\">"
			+ "<span class = \"ta_Sum_Pill" + (raw_A.guild_Airship ? " is_On" : " is_Off") + "\">⛵ Airship: " + (raw_A.guild_Airship ? (raw_A.guild_Airship_Farshifter ? "Full" : "Basic") : "Off") + "</span>"
			+ "<span class = \"ta_Sum_Pill" + ((eff_A.teleport_Spell || eff_A.greater_Teleport || eff_A.word_Of_Recall) ? " is_On" : " is_Off") + "\">🔮 Spells: " + (eff_A.greater_Teleport ? "TP+Greater" : (eff_A.teleport_Spell ? "TP" : "Off")) + "</span>"
			+ "<span class = \"ta_Sum_Pill" + (exp_On > 0 ? " is_On" : " is_Off") + "\">✨ Expansions: " + exp_On + "/" + exp_Keys.length + "</span>"
			+ "</div>"
			+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" style = \"width:100%; margin-top:6px;\" onclick = \"open_Travel_Access_Settings()\">⚙ Manage Travel Access…</button>"
			+ "<div class = \"hm_Dock_Hint\" style = \"margin-top:5px;\">Tip: Right-click any node or center medallion on the radial wheels to toggle ownership live.</div>"
			+ "</div>";
	}
	else if(active_Tab === "overrides")
	{
		const ov_HTML = (typeof build_Quest_Overrides_Dock_HTML === "function") ? build_Quest_Overrides_Dock_HTML() : "";
		body_HTML = "<div class = \"hm_Dock_Rich_Body\">" + ov_HTML + "</div>";
	}

	dock.innerHTML = "<div class = \"hm_Legend_Hdr\">"
		+ "<button type = \"button\" class = \"hm_Legend_Collapse_Btn\" onclick = \"toggle_Hub_Map_Pin_Filters_Bar(false)\" title = \"Collapse Map Drawer\" aria-label = \"Collapse Map Drawer\">◀ " + (is_Wide ? "Map Drawer" : "Hide") + "</button>"
		+ "</div>"
		+ tabs_HTML
		+ body_HTML;
}

let _pending_Hub_Arrival_Hint = null;

function is_Hub_Key_Mapped(hub_Key)
{
	if(!hub_Key) { return false; }
	if(typeof has_Mapped_Hub === "function") { return has_Mapped_Hub(hub_Key); }
	return typeof DDO_HUB_MAP_DATA !== "undefined" && Boolean(DDO_HUB_MAP_DATA[hub_Key]);
}

function get_Hub_Manifest_Label(hub_Key)
{
	const m = typeof get_Hub_Map_Manifest_Entry === "function" ? get_Hub_Map_Manifest_Entry(hub_Key) : null;
	if(m && m.label) { return m.label; }
	if(typeof DDO_HUB_MAP_DATA !== "undefined" && DDO_HUB_MAP_DATA[hub_Key] && DDO_HUB_MAP_DATA[hub_Key].label)
	{
		return DDO_HUB_MAP_DATA[hub_Key].label;
	}
	return hub_Key || "";
}

function resolve_Target_Map_For_Node(raw_Key_Or_Name, prefer_Kind = "")
{
	if(!raw_Key_Or_Name) { return null; }
	const raw = String(raw_Key_Or_Name).trim();
	if(!raw) { return null; }
	if(raw === "__Guild_Airship__" || /^guild\s+airship$/i.test(raw) || /^airship(\s+access|\s+tower)?$/i.test(raw))
	{
		if(is_Hub_Key_Mapped("__Guild_Airship__"))
		{
			return { map_Key: "__Guild_Airship__", label: get_Hub_Manifest_Label("__Guild_Airship__"), kind: "hub" };
		}
	}
	if(raw.startsWith("__")) { return null; }
	if(prefer_Kind === "quest" && typeof resolve_Quest_Interior_Key === "function")
	{
		const q_Pref = resolve_Quest_Interior_Key(raw);
		if(q_Pref)
		{
			return { map_Key: q_Pref, label: q_Pref + " (3D Quest Map)", kind: "quest" };
		}
	}
	if(is_Hub_Key_Mapped(raw)) { return { map_Key: raw, label: get_Hub_Manifest_Label(raw), kind: "hub" }; }
	const norm = raw.toLowerCase().replace(/^the\s+/, "").trim();
	const keys = typeof get_All_Mapped_Hub_Keys === "function" ? get_All_Mapped_Hub_Keys() : (typeof DDO_HUB_MAP_DATA !== "undefined" ? Object.keys(DDO_HUB_MAP_DATA) : []);
	for(let i = 0; i < keys.length; i++)
	{
		const k = keys[i];
		const lbl = get_Hub_Manifest_Label(k);
		const kn = k.toLowerCase().replace(/^the\s+/, "").trim();
		const ln = String(lbl || "").toLowerCase().replace(/^the\s+/, "").trim();
		if(kn === norm || ln === norm)
		{
			return { map_Key: k, label: lbl || k, kind: "hub" };
		}
	}
	if(norm === "korthos village" && is_Hub_Key_Mapped("Korthos"))
	{
		return { map_Key: "Korthos", label: get_Hub_Manifest_Label("Korthos"), kind: "hub" };
	}
	const alias_Map = {
		"stormreach": "Harbor",
		"stormreach harbor": "Harbor",
		"harbor": "Harbor",
		"sands": "Sands of Menechtarun",
		"menechtarun": "Sands of Menechtarun",
		"borderlands": "Keep on the Borderlands",
		"feywild": "The Feywild",
		"necropolis": "The Necropolis",
		"lower necropolis": "The Necropolis",
		"the necropolis lower": "The Necropolis",
		"necropolis lower": "The Necropolis",
		"upper necropolis": "Upper Necropolis",
		"the necropolis upper": "Upper Necropolis",
		"necropolis upper": "Upper Necropolis",
		"orchard": "Orchard of the Macabre",
		"3bc": "Three-Barrel Cove",
		"three barrel cove": "Three-Barrel Cove",
		"zawabi": "Zawabi's Refuge",
		"zawabis refuge": "Zawabi's Refuge",
		"kings forest": "King's Forest",
		"gianthold ruins": "Gianthold",
		"ruins of gianthold": "Gianthold",
		"barovia": "Barovia",
		"ravenloft": "Barovia",
		"cogs": "The Cogs",
		"cliffside docks": "Sharn Cliffside Docks",
		"vale": "Vale of Twilight"
	};
	if(alias_Map[norm] && is_Hub_Key_Mapped(alias_Map[norm]))
	{
		const ak = alias_Map[norm];
		return { map_Key: ak, label: get_Hub_Manifest_Label(ak), kind: "hub" };
	}
	if(typeof resolve_Quest_Interior_Key === "function")
	{
		const q_Key = resolve_Quest_Interior_Key(raw);
		if(q_Key)
		{
			return { map_Key: q_Key, label: q_Key + " (3D Quest Map)", kind: "quest" };
		}
	}
	return null;
}

/* ---------- Map Traversal History (Atlas · Hubs · Quests) & Area/Quest Quick-Jump Search ---------- */
let map_Nav_History = []; // [{ layer: "world"|"hub"|"quest", key, label, return_Hub, ts }]
let map_Nav_History_Idx = -1;
let _hm_Suppress_History_Push = false;
let _hm_History_Last_Menu_Pos = { x: 18, y: 54 };
const MAP_NAV_HISTORY_DEFAULT_LIMIT = 10;
const MAP_NAV_HISTORY_MAX_ENTRIES = 80;

function get_Current_Map_Nav_Snapshot()
{
	const layer = active_Hub_Map_View_Layer || "world";
	if(layer === "quest")
	{
		const qk = (typeof active_Quest_Interior_Key !== "undefined") ? String(active_Quest_Interior_Key || "") : "";
		const ret = (typeof active_Quest_Interior_Return_Hub !== "undefined") ? String(active_Quest_Interior_Return_Hub || "") : "";
		return { layer: "quest", key: qk, label: qk || "Quest Map", return_Hub: ret, ts: Date.now() };
	}
	if(layer === "hub")
	{
		const hk = String(active_Hub_Map_Key || "Marketplace");
		const h_Lbl = (typeof DDO_HUB_MAP_DATA !== "undefined" && DDO_HUB_MAP_DATA[hk] && DDO_HUB_MAP_DATA[hk].label)
			? DDO_HUB_MAP_DATA[hk].label
			: get_Hub_Manifest_Label(hk);
		return { layer: "hub", key: hk, label: h_Lbl || hk, return_Hub: "", ts: Date.now() };
	}
	return { layer: "world", key: "__world__", label: "DDO World Atlas", return_Hub: "", ts: Date.now() };
}

function record_Map_Nav_History_Current()
{
	const snap = get_Current_Map_Nav_Snapshot();
	if(_hm_Suppress_History_Push)
	{
		_hm_Suppress_History_Push = false;
		sync_Map_History_Buttons();
		return;
	}
	const cur = (map_Nav_History_Idx >= 0 && map_Nav_History_Idx < map_Nav_History.length) ? map_Nav_History[map_Nav_History_Idx] : null;
	if(cur && cur.layer === snap.layer && cur.key === snap.key)
	{
		cur.label = snap.label;
		sync_Map_History_Buttons();
		return;
	}
	map_Nav_History.push(snap);
	if(map_Nav_History.length > MAP_NAV_HISTORY_MAX_ENTRIES)
	{
		map_Nav_History.splice(0, map_Nav_History.length - MAP_NAV_HISTORY_MAX_ENTRIES);
	}
	map_Nav_History_Idx = map_Nav_History.length - 1;
	sync_Map_History_Buttons();
}

function sync_Map_History_Buttons()
{
	const prev_Idx = map_Nav_History_Idx - 1;
	const has_Prev = (prev_Idx >= 0 && prev_Idx < map_Nav_History.length);
	const prev_Entry = has_Prev ? map_Nav_History[prev_Idx] : null;
	const tip = has_Prev
		? ("Back to " + prev_Entry.label + " (Right-click for traversal history · " + map_Nav_History.length + " logged)")
		: "No previous map page yet (Right-click for traversal history)";
	const ids = ["hm_World_Hist_Back_Btn", "hm_Hist_Back_Btn"];
	for(let i = 0; i < ids.length; i++)
	{
		const btn = document.getElementById(ids[i]);
		if(!btn) { continue; }
		btn.disabled = !has_Prev;
		btn.title = tip;
	}
}

function jump_To_Map_History_Index(idx)
{
	const i = Number(idx);
	if(!Number.isInteger(i) || i < 0 || i >= map_Nav_History.length) { return; }
	const entry = map_Nav_History[i];
	if(!entry) { return; }
	close_Hub_Map_Context_Menu();
	close_Hub_Map_Radial_Selector();
	hide_Hub_Map_Tooltip();
	map_Nav_History_Idx = i;
	_hm_Suppress_History_Push = true;
	hub_Map_User_Locked_View_Layer = true;
	if(entry.layer === "world")
	{
		active_Hub_Map_View_Layer = "world";
		render_Hub_Map_Tab();
	}
	else if(entry.layer === "quest" && typeof open_Quest_Interior_Map === "function")
	{
		open_Quest_Interior_Map(entry.key, entry.return_Hub || "");
	}
	else
	{
		active_Hub_Map_Key = entry.key;
		active_Hub_Map_View_Layer = "hub";
		active_Hub_Map_Custom_Start_Pt = null;
		active_Hub_Map_Selected_Quest = "";
		reset_Hub_Map_Zoom_Pan();
		populate_Hub_Map_Arrival_Dropdown();
		render_Hub_Map_Tab();
	}
	sync_Map_History_Buttons();
}

function navigate_Map_History_Back()
{
	if(map_Nav_History_Idx <= 0) { return; }
	jump_To_Map_History_Index(map_Nav_History_Idx - 1);
}

function clear_Map_Nav_History()
{
	const cur = get_Current_Map_Nav_Snapshot();
	map_Nav_History = [cur];
	map_Nav_History_Idx = 0;
	close_Hub_Map_Context_Menu();
	sync_Map_History_Buttons();
	if(typeof show_Toast_Message === "function") { show_Toast_Message("Map traversal history cleared.", 1800); }
}

function open_Map_History_Context_Menu(ev, show_Full = false)
{
	if(ev && ev.preventDefault) { ev.preventDefault(); ev.stopPropagation(); }
	if(ev && typeof ev.clientX === "number")
	{
		_hm_History_Last_Menu_Pos = { x: ev.clientX, y: ev.clientY };
	}
	const total = map_Nav_History.length;
	const limit = show_Full ? total : Math.min(total, MAP_NAV_HISTORY_DEFAULT_LIMIT);
	let html = "<div class = \"hm_Ctx_Header\">🕒 Map Traversal History <span class = \"hm_Ctx_Sub\">(" + total + " page" + (total === 1 ? "" : "s") + ")</span></div>";
	if(total === 0)
	{
		html += "<div class = \"hm_Ctx_Item is_Muted\" style = \"cursor:default;\">No map history recorded yet.</div>";
	}
	else
	{
		const start_Idx = Math.max(0, total - limit);
		for(let i = total - 1; i >= start_Idx; i--)
		{
			const it = map_Nav_History[i];
			const ico = it.layer === "world" ? "🌐" : (it.layer === "quest" ? "🧭" : "🗺️");
			const is_Cur = (i === map_Nav_History_Idx);
			const sub = it.layer === "quest" ? "Quest" : (it.layer === "hub" ? "Hub" : "Atlas");
			html += "<button type = \"button\" class = \"hm_Ctx_Item" + (is_Cur ? " is_Accent" : "") + "\" onclick = \"jump_To_Map_History_Index(" + i + ")\">"
				+ ico + " " + escape_HTML_Attribute(it.label)
				+ " <span class = \"hm_Ctx_Muted\">(" + sub + (is_Cur ? " · Current" : "") + ")</span></button>";
		}
		if(total > MAP_NAV_HISTORY_DEFAULT_LIMIT)
		{
			html += "<div class = \"hm_Ctx_Sep\"></div>";
			html += show_Full
				? "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"event.stopPropagation(); open_Map_History_Context_Menu(null, false)\">▴ Show Recent " + MAP_NAV_HISTORY_DEFAULT_LIMIT + " Only</button>"
				: "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"event.stopPropagation(); open_Map_History_Context_Menu(null, true)\">▾ Show Full History (" + total + " entries)</button>";
		}
		html += "<div class = \"hm_Ctx_Sep\"></div>";
		html += "<button type = \"button\" class = \"hm_Ctx_Item\" style = \"color:#f87171;\" onclick = \"clear_Map_Nav_History()\">🗑 Clear Traversal History</button>";
	}
	const anchor_Ev = (ev && typeof ev.clientX === "number") ? ev : { clientX: _hm_History_Last_Menu_Pos.x, clientY: _hm_History_Last_Menu_Pos.y };
	position_And_Show_Hub_Map_Context_Menu(anchor_Ev, html);
}

let _hm_Area_Search_Catalog_Cache = null;
let _hm_Area_Search_Results = { world: [], map: [] };
let _hm_Area_Search_Sel_Idx = { world: 0, map: 0 };

function get_Map_Area_Search_Catalog()
{
	if(_hm_Area_Search_Catalog_Cache && _hm_Area_Search_Catalog_Cache.length > 50)
	{
		return _hm_Area_Search_Catalog_Cache;
	}
	const items = [
		{ kind: "world", key: "__world__", label: "DDO World Atlas", sub: "World Map Overview", icon: "🌐", norm: "ddo world atlas" }
	];
	const seen_Hubs = new Set();
	const hub_Keys = (typeof get_All_Mapped_Hub_Keys === "function")
		? get_All_Mapped_Hub_Keys()
		: (typeof DDO_HUB_MAP_DATA !== "undefined" ? Object.keys(DDO_HUB_MAP_DATA) : []);
	for(let i = 0; i < hub_Keys.length; i++)
	{
		const hk = hub_Keys[i];
		if(!hk || seen_Hubs.has(hk)) { continue; }
		seen_Hubs.add(hk);
		const meta = (typeof get_Hub_Map_Manifest_Entry === "function") ? get_Hub_Map_Manifest_Entry(hk) : null;
		const hObj = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[hk] : null;
		const lbl = (hObj && hObj.label) || (meta && meta.label) || hk;
		const zt = (hObj && hObj.zone_Type) || (meta && meta.zone_Type) || "Hub";
		const ico = hk === "__Guild_Airship__" ? "⛵" : (zt === "Wilderness" ? "🌲" : "🗺️");
		items.push({
			kind: "hub",
			key: hk,
			label: lbl,
			sub: zt,
			icon: ico,
			norm: (lbl + " " + hk).toLowerCase().replace(/['’]/g, "")
		});
	}
	const q_Keys = (typeof get_All_Mapped_Quest_Keys === "function")
		? get_All_Mapped_Quest_Keys()
		: (typeof DDO_QUEST_INTERIOR_DATA !== "undefined" ? Object.keys(DDO_QUEST_INTERIOR_DATA) : []);
	for(let i = 0; i < q_Keys.length; i++)
	{
		const qk = q_Keys[i];
		const qm = (typeof get_Quest_Map_Manifest_Entry === "function") ? get_Quest_Map_Manifest_Entry(qk) : null;
		const qObj = (typeof DDO_QUEST_INTERIOR_DATA !== "undefined") ? DDO_QUEST_INTERIOR_DATA[qk] : null;
		const parent_H = (qObj && qObj.parent_Hub) || (qm && qm.parent_Hub) || "";
		const lvl = (qObj && qObj.level) || (qm && qm.level) || "";
		const sub_Txt = "Quest" + (parent_H ? (" · " + parent_H) : "") + (lvl ? (" · L" + lvl) : "");
		items.push({
			kind: "quest",
			key: qk,
			label: qk,
			sub: sub_Txt,
			icon: "🧭",
			norm: (qk + " " + parent_H).toLowerCase().replace(/['’]/g, "")
		});
	}
	_hm_Area_Search_Catalog_Cache = items;
	return items;
}

function close_All_Map_Area_Search_Dropdowns()
{
	const ids = ["hm_World_Area_Search_List", "hm_Map_Area_Search_List"];
	for(let i = 0; i < ids.length; i++)
	{
		const el = document.getElementById(ids[i]);
		if(el) { el.style.display = "none"; }
	}
}

function select_Map_Area_Search_Result(kind, key)
{
	close_All_Map_Area_Search_Dropdowns();
	const w_In = document.getElementById("hm_World_Area_Search");
	const m_In = document.getElementById("hm_Map_Area_Search");
	if(w_In) { w_In.value = ""; w_In.blur(); }
	if(m_In) { m_In.value = ""; m_In.blur(); }
	if(kind === "world")
	{
		set_Hub_Map_View_Layer("world");
	}
	else if(kind === "quest" && typeof open_Quest_Interior_Map === "function")
	{
		open_Quest_Interior_Map(key, "");
	}
	else
	{
		open_Corresponding_Map_For_Node(key, key, "hub");
	}
}

function on_Map_Area_Search_Input(which)
{
	const inp = document.getElementById(which === "world" ? "hm_World_Area_Search" : "hm_Map_Area_Search");
	const list_El = document.getElementById(which === "world" ? "hm_World_Area_Search_List" : "hm_Map_Area_Search_List");
	if(!inp || !list_El) { return; }
	const q_Raw = String(inp.value || "").trim().toLowerCase().replace(/['’]/g, "");
	const cat = get_Map_Area_Search_Catalog();
	let scored = [];
	if(!q_Raw)
	{
		const quick_Keys = ["__world__", "Marketplace", "Harbor", "House Deneith", "House Phiarlan", "Sharn", "Heyton's Rest", "Catastrophe", "The Pit", "The Crucible", "The Shadow Crypt", "Bastion of Power"];
		for(let i = 0; i < quick_Keys.length; i++)
		{
			const hit = cat.find(c => c.key === quick_Keys[i]);
			if(hit) { scored.push({ item: hit, score: 100 - i }); }
		}
	}
	else
	{
		const tokens = q_Raw.split(/\s+/).filter(Boolean);
		for(let i = 0; i < cat.length; i++)
		{
			const it = cat[i];
			const lbl_L = it.label.toLowerCase().replace(/['’]/g, "");
			let all_Ok = true;
			for(let t = 0; t < tokens.length; t++)
			{
				if(!it.norm.includes(tokens[t])) { all_Ok = false; break; }
			}
			if(!all_Ok) { continue; }
			let sc = 10;
			if(lbl_L === q_Raw) { sc = 200; }
			else if(lbl_L.startsWith(q_Raw)) { sc = 140; }
			else if(lbl_L.replace(/^the\s+/, "").startsWith(q_Raw)) { sc = 125; }
			else if(lbl_L.includes(q_Raw)) { sc = 90; }
			else { sc = 45; }
			if(it.kind === "world") { sc += 5; }
			else if(it.kind === "hub") { sc += 3; }
			scored.push({ item: it, score: sc });
		}
		scored.sort((a, b) => (b.score - a.score) || a.item.label.localeCompare(b.item.label));
		scored = scored.slice(0, 14);
	}
	_hm_Area_Search_Results[which] = scored.map(s => s.item);
	_hm_Area_Search_Sel_Idx[which] = 0;
	render_Map_Area_Search_Dropdown(which);
}

function render_Map_Area_Search_Dropdown(which)
{
	const list_El = document.getElementById(which === "world" ? "hm_World_Area_Search_List" : "hm_Map_Area_Search_List");
	if(!list_El) { return; }
	const res = _hm_Area_Search_Results[which] || [];
	const sel_I = _hm_Area_Search_Sel_Idx[which] || 0;
	if(res.length === 0)
	{
		list_El.innerHTML = "<div class = \"hm_Area_Search_Empty\">No matching areas or quests</div>";
		list_El.style.display = "block";
		return;
	}
	list_El.innerHTML = res.map((it, idx) =>
	{
		const sk = escape_HTML_Attribute(it.key).replace(/'/g, "\\'");
		return "<button type = \"button\" class = \"hm_Area_Search_Item" + (idx === sel_I ? " is_Selected" : "") + "\" onmousedown = \"event.preventDefault(); select_Map_Area_Search_Result('" + it.kind + "', '" + sk + "')\">"
			+ "<span class = \"hm_AS_Ico\">" + it.icon + "</span>"
			+ "<span class = \"hm_AS_Txt\"><strong>" + escape_HTML_Attribute(it.label) + "</strong><small>" + escape_HTML_Attribute(it.sub) + "</small></span>"
			+ "</button>";
	}).join("");
	list_El.style.display = "block";
}

function on_Map_Area_Search_Keydown(ev, which)
{
	const res = _hm_Area_Search_Results[which] || [];
	if(ev.key === "Escape")
	{
		close_All_Map_Area_Search_Dropdowns();
		if(ev.target && ev.target.blur) { ev.target.blur(); }
		return;
	}
	if(ev.key === "ArrowDown" && res.length > 0)
	{
		ev.preventDefault();
		_hm_Area_Search_Sel_Idx[which] = ((_hm_Area_Search_Sel_Idx[which] || 0) + 1) % res.length;
		render_Map_Area_Search_Dropdown(which);
		return;
	}
	if(ev.key === "ArrowUp" && res.length > 0)
	{
		ev.preventDefault();
		_hm_Area_Search_Sel_Idx[which] = ((_hm_Area_Search_Sel_Idx[which] || 0) - 1 + res.length) % res.length;
		render_Map_Area_Search_Dropdown(which);
		return;
	}
	if(ev.key === "Enter" && res.length > 0)
	{
		ev.preventDefault();
		const pick = res[_hm_Area_Search_Sel_Idx[which] || 0] || res[0];
		if(pick) { select_Map_Area_Search_Result(pick.kind, pick.key); }
	}
}

function open_Corresponding_Map_For_Node(raw_Key_Or_Name, display_Label = "", node_Kind = "hub", explicit_Arrival_Key = "")
{
	close_Hub_Map_Context_Menu();
	close_Hub_Map_Radial_Selector();
	hide_Hub_Map_Tooltip();
	const tgt = resolve_Target_Map_For_Node(raw_Key_Or_Name, node_Kind === "quest" ? "quest" : "");
	const shown_Name = display_Label || raw_Key_Or_Name || "this area";
	if(!tgt)
	{
		if(typeof show_Toast_Message === "function")
		{
			const kind_Txt = node_Kind === "quest" ? "quest map" : "map";
			show_Toast_Message("No interactive " + kind_Txt + " is available for \"" + shown_Name + "\" yet.", 2800);
		}
		return false;
	}
	if(tgt.kind === "quest" && typeof open_Quest_Interior_Map === "function")
	{
		return open_Quest_Interior_Map(tgt.map_Key, active_Hub_Map_Key);
	}
	const prev_Hub = active_Hub_Map_Key;
	const same_Hub = (prev_Hub === tgt.map_Key && active_Hub_Map_View_Layer === "hub");
	hub_Map_User_Locked_View_Layer = true;
	active_Hub_Map_Key = tgt.map_Key;
	active_Hub_Map_View_Layer = "hub";
	active_Hub_Map_Custom_Start_Pt = null;
	active_Hub_Map_Selected_Quest = "";
	if(!same_Hub) { reset_Hub_Map_Zoom_Pan(); }
	if(explicit_Arrival_Key)
	{
		_pending_Hub_Arrival_Hint = { hub: tgt.map_Key, arrival_Key: explicit_Arrival_Key };
	}
	else if(prev_Hub && prev_Hub !== tgt.map_Key)
	{
		const auto_Arr = tgt.map_Key === "__Guild_Airship__"
			? "__Airship_Arrival__"
			: (prev_Hub === "__Guild_Airship__" ? "__Guild_Airship__" : prev_Hub);
		_pending_Hub_Arrival_Hint = { hub: tgt.map_Key, arrival_Key: auto_Arr };
	}
	populate_Hub_Map_Arrival_Dropdown();
	render_Hub_Map_Tab();
	return true;
}

/* ---------- Radial Ring Selectors (Stormreach Teleporters · Guild Airship Captain · Cargo Hold Navigator) ---------- */
// Stormreach Teleporters (Cyan & Purple): consistent 9-node clockwise ring starting directly South (90 deg)
const DDO_STORMREACH_TELEPORTER_RING_NODES = [
	{ hub: "Marketplace",       short: "Marketplace",        is_Marketplace_Split: true },
	{ hub: "Gatekeeper's Grove",short: "Gatekeeper's\nGrove" },
	{ hub: "Hall of Heroes",    short: "Hall of\nHeroes" },
	{ hub: "House Phiarlan",    short: "House\nPhiarlan" },
	{ hub: "House Deneith",     short: "House\nDeneith" },
	{ hub: "House Jorasco",     short: "House\nJorasco" },
	{ hub: "House Kundarak",    short: "House\nKundarak" },
	{ hub: "House Cannith",     short: "House\nCannith" },
	{ hub: "Inspired Quarter",  short: "Inspired\nQuarter" }
];

// 11 two-way Guild Airship Spire Tower hubs (clockwise from South 90 deg; Marketplace South, Three-Barrel Cove ESE)
const DDO_AIRSHIP_CAPTAIN_SPIRES = [
	{ hub: "Marketplace",       short: "Marketplace" },
	{ hub: "Gatekeeper's Grove",short: "Gatekeeper's\nGrove" },
	{ hub: "The Twelve",        short: "The Twelve" },
	{ hub: "Hall of Heroes",    short: "Hall of\nHeroes" },
	{ hub: "Sharn",             short: "Sharn" },
	{ hub: "House Phiarlan",    short: "House\nPhiarlan" },
	{ hub: "House Deneith",     short: "House\nDeneith" },
	{ hub: "House Jorasco",     short: "House\nJorasco" },
	{ hub: "House Kundarak",    short: "House\nKundarak" },
	{ hub: "Barrel's Bottom",   short: "Three-Barrel\nCove", sprite_Key: "Three-Barrel Cove", match_Hubs: ["Barrel's Bottom", "Three-Barrel Cove"] },
	{ hub: "Harbor",            short: "Harbor" }
];

const DDO_AIRSHIP_SPIRE_HUBS_SET = new Set([
	"Harbor", "Marketplace", "House Phiarlan", "House Jorasco", "House Kundarak",
	"House Deneith", "The Twelve", "Gatekeeper's Grove", "Hall of Heroes",
	"Sharn", "Barrel's Bottom", "Three-Barrel Cove",
	"Morgrave University"
]);

// 7 Farshifter / Cargo Hold Navigator 1-way Drop-Off locations:
// Evenly spaced 7-node outer ring (51.43° spacing) loosely honoring regional bearings while keeping every flight curve smooth & uncluttered!
const DDO_AIRSHIP_NAVIGATOR_DROPOFFS = [
	{ hub: "Siber Atoll",        short: "Reaver's\nRefuge",  angle: 22.1,  gap_Deg: 40.9,                   sprite_Key: "Reaver's Refuge",      req: "navigator", note: "Reaver's Refuge — Siber Atoll Landing (via Stormreach Harbor)" },
	{ hub: "Restless Isles",     short: "Restless\nIsles",   angle: 73.6,  gap_Deg: 73.6,  dep_Deg: 64.0,   sprite_Key: "Restless Isles",       req: "navigator", note: "Restless Isles — The Foothold (sea passage via Harbor)" },
	{ hub: "Gianthold Camp",     short: "Gianthold",         angle: 125.0, gap_Deg: 139.1, dep_Deg: 128.0,  sprite_Key: "Gianthold",            req: "navigator", note: "Gianthold — Public Camp (Giant envoy via Marketplace)" },
	{ hub: "Meridia",            short: "Vale\n(Meridia)",   angle: 176.4, gap_Deg: 171.8,                  sprite_Key: "Vale of Twilight",     req: "navigator", note: "Vale of Twilight — Meridia Camp (portal via The Twelve)" },
	{ hub: "Zawabi's Refuge",    short: "Sands\n(Zawabi's)", angle: 227.9, gap_Deg: 237.3,                  sprite_Key: "Sands of Menechtarun", req: "navigator", note: "Sands of Menechtarun — Zawabi's Refuge (Caravan via House Phiarlan)" },
	{ hub: "Upper Necropolis",   short: "Necropolis\n(Upper)",angle: 279.3,gap_Deg: 270.0,                  sprite_Key: "Upper Necropolis",     arrival_Key: "__Teleport__", req: "navigator", note: "Upper Necropolis / Orchard of the Macabre (1-way drop-off; gate via Lower Necropolis & House Phiarlan)" },
	{ hub: "Shavarath (Amrath)", short: "Amrath",            angle: 330.7, gap_Deg: 335.5,                  sprite_Key: "Shavarath (Amrath)",   req: "planar",    note: "Shavarath — Amrath (Interplanar via The Twelve Planescaller / Farshifter)" }
];

// Spell Teleports Network (castable spells, spell-clickies & Stormreach D12)
// Inner Ring (12 Stormreach & Core Hubs, exact 30° clock positions clockwise from South 90°):
//   Marketplace (90°) → Gatekeeper's Grove (120°) → Meridia (150°, between Grove & Twelve) → The Twelve (180°)
//   → Lower Necropolis (210°, south of Phiarlan) → House Phiarlan (240°) → House Deneith (270°, Split TP + Word of Recall)
//   → House Jorasco (300°) → House Kundarak (330°) → House Cannith (0°) → Portable Hole (30°) → Harbor (60°)
const DDO_SPELL_TELEPORT_INNER_NODES = [
	{ hub: "Marketplace",        atlas_Key: "Marketplace",       short: "Marketplace",         methods: ["teleport", "d12"],            note: "Teleport (3% sky mishap) · Commemorative Stormreach D12 (0% mishap)" },
	{ hub: "Gatekeeper's Grove", atlas_Key: "Gatekeeper's Grove",short: "Gatekeeper's\nGrove", methods: ["teleport"],                   note: "Teleport (3% Marketplace sky mishap)" },
	{ hub: "Meridia",            atlas_Key: "Vale of Twilight",  short: "Vale\n(Meridia)",     methods: ["teleport", "greater_tp"],     note: "Teleport & Greater Teleport (Self or Party) — Meridia (after unlock)" },
	{ hub: "The Twelve",         atlas_Key: "The Twelve",        short: "The Twelve",          methods: ["teleport"],                   note: "Teleport — Hall of Planes (3% Marketplace sky mishap)" },
	{ hub: "The Necropolis",     atlas_Key: "The Necropolis",    short: "Necropolis\n(Lower)", methods: ["teleport"],                   note: "Teleport — Lower Necropolis (south of House Phiarlan)" },
	{ hub: "House Phiarlan",     atlas_Key: "House Phiarlan",    short: "House\nPhiarlan",     methods: ["teleport"],                   note: "Teleport — House Phiarlan Enclave" },
	{ hub: "House Deneith",      atlas_Key: "House Deneith",     short: "House\nDeneith",      methods: ["teleport", "word_of_recall"], is_Deneith_Split: true, note: "Teleport (Dragontooth Arms) · Word of Recall (Temple of the Sovereign Host, 0% mishap)" },
	{ hub: "House Jorasco",      atlas_Key: "House Jorasco",     short: "House\nJorasco",      methods: ["teleport"],                   note: "Teleport — House Jorasco Enclave" },
	{ hub: "House Kundarak",     atlas_Key: "House Kundarak",    short: "House\nKundarak",     methods: ["teleport"],                   note: "Teleport — House Kundarak Bank" },
	{ hub: "House Cannith",      atlas_Key: "House Cannith",     short: "House\nCannith",      methods: ["teleport"],                   note: "Teleport — House Cannith Crafting Hall" },
	{ hub: "The Portable Hole",  atlas_Key: "The Portable Hole", short: "Portable\nHole",      methods: ["teleport", "greater_tp"],     note: "Teleport & Greater Teleport (Self or Party) — Arcane Scroll Hub" },
	{ hub: "Harbor",             atlas_Key: "Harbor",            short: "Harbor",              methods: ["teleport"],                   note: "Teleport — Stormreach Harbor" }
];

// Outer Ring (3 standalone Greater-Teleport-only hubs on balanced diagonal corners NW 225°, SW 135°, NE 315° + Restless Isles Cluster on SE 45°!)
// Upper Necropolis sits at 225° directly above Lower Necropolis (210°) and between Lower Necropolis & House Phiarlan (240°).
const DDO_SPELL_TELEPORT_OUTER_NODES = [
	{ hub: "Zawabi's Refuge",  atlas_Key: "Sands of Menechtarun", sprite_Key: "Sands of Menechtarun", short: "Sands\n(Zawabi's)",   angle: 135.0, gap_Deg: 135.0, methods: ["greater_tp"], note: "Greater Teleport (L11+ · Self or Party) — Zawabi's Refuge" },
	{ hub: "Upper Necropolis", atlas_Key: "Upper Necropolis",     sprite_Key: "Upper Necropolis",     short: "Necropolis\n(Upper)", angle: 225.0, gap_Deg: 225.0, methods: ["greater_tp"], note: "Greater Teleport (L11+ · Self or Party) — Upper Necropolis & Orchard of the Macabre" },
	{ hub: "Gianthold Camp",   atlas_Key: "Gianthold",            sprite_Key: "Gianthold",            short: "Gianthold",           angle: 315.0, gap_Deg: 315.0, methods: ["greater_tp"], note: "Greater Teleport (L11+ · Self or Party) — Ruins of Gianthold Camp" }
];

// Greater Teleport Restless Isles Cluster (SE 45° gap between Portable Hole 30° & Harbor 60°):
// Splits into the two distinct Greater Teleport destinations: The Foothold & Volcano's Mouth (Twilight Forge caldera)!
const DDO_SPELL_TELEPORT_OUTER_CLUSTERS = [
	{
		id: "restless_isles_gtp",
		label: "Restless Isles (Greater Teleport)",
		access_Key: "greater_Teleport",
		trunk_Angle: 45.0,
		split_R: 162,
		note: "Greater Teleport (L11+ · Self or Party) — choose between The Foothold hub or the volcanic caldera outside The Twilight Forge",
		targets: [
			{ hub: "Restless Isles",  atlas_Key: "Restless Isles", sprite_Key: "Restless Isles", short: "Restless Isles\n(Foothold)", angle: 31.0, note: "Greater Teleport: Restless Isles — safe Foothold landing" },
			{ hub: "Volcano's Mouth", atlas_Key: "Restless Isles", sprite_Key: "Restless Isles", short: "Twilight Forge\n(Volcano)",  angle: 59.0, note: "Greater Teleport: Twilight Forge — volcanic caldera outside the raid entrance" }
		]
	}
];

// Other Teleports Network — Unified Single-Ring Clockwise Layout rotated 1 node CCW so Marketplace sits DEAD SOUTH (90.0°),
// and Eveningstar sits cleanly between Myth Drannor (310.5°) and The Darklake (356.5°)!
const DDO_ITEM_TELEPORT_RING_SINGLES = [
	{
		hub: "Marketplace", atlas_Key: "Marketplace", short: "Marketplace", angle: 90.0,
		nearby_Hubs: ["Hall of Heroes"],
		methods: [
			{ id: "d12",         access_Key: "marketplace_D12",         color: "#22d3ee", label: "Stormreach D12 (ML 1)" },
			{ id: "passport_eb", access_Key: "hall_Of_Heroes_Passport", color: "#22c55e", label: "Hall of Heroes Passport (Eberron)" }
		],
		note: "Commemorative Stormreach D12 (Cyan · 0% mishap) · Hall of Heroes Passport / VIP — Eberron Hall → Marketplace (Green)"
	},
	{
		hub: "Saltmarsh", atlas_Key: "Saltmarsh", short: "Saltmarsh", angle: 113.5,
		methods: [{ id: "exp", access_Key: "saltmarsh_Teleport", color: "#f472b6", label: "Saltmarsh Compass" }],
		note: "Saltmarsh Compass — The Snapping Line Inn"
	},
	{
		hub: "__Guild_Airship__", atlas_Key: "__Guild_Airship__", short: "Guild\nAirship", angle: 241.5,
		arrival_Key: "__Airship_Arrival__",
		methods: [{ id: "airship_beacon", access_Key: "guild_Airship_Beacon", color: "#f59e0b", label: "Guild Airship Beacon" }],
		note: "Guild Airship Beacon (consumable · Orange) — summons a 3-minute Guild Airship portal anywhere outside raids"
	},
	{
		hub: "Barovia", atlas_Key: "Barovia", short: "Barovia", angle: 264.5,
		methods: [{ id: "exp", access_Key: "bottle_Of_Mist", color: "#f472b6", label: "Bottle of Mist" }],
		note: "Bottle of Mist — Blood on the Vine Tavern (or House Jorasco before Into the Mists)"
	},
	{
		hub: "Lamordia", atlas_Key: "Lamordia", short: "Lamordia", angle: 287.5,
		methods: [{ id: "exp", access_Key: "lamordia_Teleport", color: "#f472b6", label: "Frozen Bottle of Mist" }],
		note: "Frozen Bottle of Mist — Ludendorf City Hall (or House Jorasco before The Body Snatchers)"
	},
	{
		hub: "Myth Drannor", atlas_Key: "Myth Drannor", short: "Myth\nDrannor", angle: 310.5,
		methods: [{ id: "exp", access_Key: "myth_Drannor_Teleport", color: "#f472b6", label: "Book of Legends: Myth Drannor" }],
		note: "Book of Legends: Myth Drannor — Outskirts of Myth Drannor"
	},
	{
		hub: "Eveningstar", atlas_Key: "Eveningstar", short: "Eveningstar", angle: 333.5,
		nearby_Hubs: ["Hall of Heroes (FR)", "Eveningstar Cavern"],
		methods: [
			{ id: "key",         access_Key: "key_Eveningstar",         color: "#22d3ee", label: "Key to Eveningstar" },
			{ id: "passport_fr", access_Key: "hall_Of_Heroes_Passport", color: "#22c55e", label: "Hall of Heroes Passport (Forgotten Realms)" }
		],
		note: "Key to the City - Eveningstar (Cyan) · Hall of Heroes Passport / VIP — FR Hall → Eveningstar (Green)"
	},
	{
		hub: "The Darklake", atlas_Key: "The Darklake", short: "The Darklake", angle: 356.5,
		methods: [{ id: "exp", access_Key: "darklake_Teleport", color: "#f472b6", label: "Chaos Stained Ritual Tome" }],
		note: "Chaos Stained Ritual Tome — Gravenhollow Library in The Darklake"
	},
	{
		hub: "Isle of Dread", atlas_Key: "Isle of Dread", short: "Isle of\nDread", angle: 65.0,
		methods: [{ id: "exp", access_Key: "isle_Of_Dread_Teleport", color: "#f472b6", label: "Isle of Dread Treasure Map" }],
		note: "Isle of Dread Treasure Map — Village of Tanaroa"
	}
];

const DDO_ITEM_TELEPORT_RING_CLUSTERS = [
	{
		id: "sharn_pass",
		label: "Boarding Pass: Sharn",
		access_Key: "sharn_Boarding_Pass",
		color: "#f472b6",
		trunk_Angle: 156.5,
		split_R: 112,
		note: "Masterminds of Sharn Boarding Pass — splits to The Cogs, Sharn Docks & Sharn Clifftop",
		targets: [
			{ hub: "The Cogs",              atlas_Key: "The Cogs",              short: "The Cogs",        angle: 137.5, note: "Boarding Pass: Sharn — Alcorin's Forge raid staging area" },
			{ hub: "Sharn Cliffside Docks", atlas_Key: "Sharn Cliffside Docks", short: "Sharn\nDocks",    angle: 156.5, note: "Boarding Pass: Sharn — Lower Cliffside Docks" },
			{ hub: "Sharn",                 atlas_Key: "Sharn",                 short: "Sharn\nClifftop", angle: 175.5, note: "Boarding Pass: Sharn — Clifftop Tower District / Drunken Dragon" }
		]
	},
	{
		id: "morgrave_papers",
		label: "Morgrave Admissions Papers",
		access_Key: "morgrave_Teleport",
		color: "#f472b6",
		trunk_Angle: 208.5,
		split_R: 116,
		note: "Morgrave University Admissions Papers — splits to Lower Quad & Upper Commons",
		targets: [
			{ hub: "Morgrave Lower Quad", atlas_Key: "Morgrave Lower Quad", short: "Morgrave\n(Lower)", angle: 199.0, note: "Morgrave University Admissions Papers — Lower Quad (Planar Eyes)" },
			{ hub: "Morgrave University", atlas_Key: "Morgrave University", short: "Morgrave\n(Upper)", angle: 218.0, note: "Morgrave University Admissions Papers — Upper Commons (Vecna Unleashed)" }
		]
	},
	{
		id: "feywild_fork",
		label: "Feywild Tuning Fork",
		access_Key: "feywild_Tuning_Fork",
		color: "#f472b6",
		trunk_Angle: 29.5,
		split_R: 116,
		note: "Feywild Tuning Fork — lands inside Hut from Beyond (pre-intro) or Wynwood Hall (The Feywild)",
		targets: [
			{ hub: "Hut from Beyond", atlas_Key: "Hut from Beyond", short: "Hut from\nBeyond", angle: 20.0, note: "Feywild Tuning Fork — lands inside The Hut from Beyond before starting Fables of the Feywild" },
			{ hub: "The Feywild",     atlas_Key: "The Feywild",     short: "The Feywild",      angle: 39.0, note: "Feywild Tuning Fork — lands at Wynwood Hall after starting Fables of the Feywild" }
		]
	}
];

function get_House_Deneith_Spell_Default()
{
	try
	{
		const st = (typeof travel_Map_State !== "undefined" && travel_Map_State && travel_Map_State.deneith_Spell_Default)
			? travel_Map_State.deneith_Spell_Default
			: (localStorage.getItem("ddo_deneith_spell_default") || "word_of_recall");
		return (st === "teleport" || st === "word_of_recall") ? st : "word_of_recall";
	}
	catch(e) { return "word_of_recall"; }
}

function set_House_Deneith_Spell_Default(mode)
{
	const clean = (mode === "teleport") ? "teleport" : "word_of_recall";
	if(typeof travel_Map_State !== "undefined" && travel_Map_State) { travel_Map_State.deneith_Spell_Default = clean; }
	try { localStorage.setItem("ddo_deneith_spell_default", clean); } catch(e) {}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	const prev_Rad = _hm_Active_Radial_State ? Object.assign({}, _hm_Active_Radial_State) : null;
	if(prev_Rad && prev_Rad.mode === "teleport_spells")
	{
		open_Hub_Map_Radial_Selector("teleport_spells", null, prev_Rad.anchor_U, prev_Rad.anchor_V, prev_Rad.opts || {});
	}
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message("House Deneith default set to " + (clean === "word_of_recall" ? "Word of Recall (Temple of the Sovereign Host)" : "Teleport (Dragontooth Arms)") + " (auto-fallback enabled).", 2400);
	}
}

function resolve_House_Deneith_Effective_Spell_Arrival(eff_Access)
{
	const eff = eff_Access || ((typeof get_Active_Travel_Access_Config === "function") ? get_Active_Travel_Access_Config() : {});
	const has_TP = Boolean(eff.teleport_Spell || eff.dragonmark_Passage || eff.royal_Guard_Mask || eff.belt_Braided_Beards);
	const has_WoR = Boolean(eff.word_Of_Recall);
	const pref = get_House_Deneith_Spell_Default();
	if(pref === "word_of_recall")
	{
		if(has_WoR) { return { method: "word_of_recall", arrival_Key: "__Word_Of_Recall__", label: "Word of Recall (Temple of the Sovereign Host)", fallback: false, available: true }; }
		if(has_TP)  { return { method: "teleport",       arrival_Key: "__Teleport__",       label: "Teleport (Dragontooth Arms — fallback)",        fallback: true,  available: true }; }
		return { method: "word_of_recall", arrival_Key: "__Word_Of_Recall__", label: "Unavailable", fallback: false, available: false };
	}
	if(has_TP)  { return { method: "teleport",       arrival_Key: "__Teleport__",       label: "Teleport (Dragontooth Arms)",                         fallback: false, available: true }; }
	if(has_WoR) { return { method: "word_of_recall", arrival_Key: "__Word_Of_Recall__", label: "Word of Recall (Temple of the Sovereign Host — fallback)", fallback: true, available: true }; }
	return { method: "teleport", arrival_Key: "__Teleport__", label: "Unavailable", fallback: false, available: false };
}

let _hm_Active_Radial_State = null;
let _hm_Keep_Radial_Open_On_Render = false;

const DDO_RADIAL_ACCESS_KEY_LABELS = {
	guild_Airship:              "Guild Airship (Captain · 11 Spires)",
	guild_Airship_Farshifter:   "Farshifter's Chamber (All 7 Outer Drop-Offs)",
	guild_Airship_Navigator:    "Navigator Crew (6 Eberron Drop-Offs)",
	guild_Airship_Planescaller: "Twelve Planescaller Crew (+Amrath)",
	guild_Airship_Teleporter:   "Airship Stormreach Teleporter (Outbound)",
	guild_Airship_Beacon:       "Guild Airship Beacon (Consumable)",
	marketplace_D12:            "Commemorative Stormreach D12 (L1+)",
	teleport_Spell:             "Teleport Spell / Scrolls (L7+)",
	royal_Guard_Mask:           "Royal Guard Mask (L11+, 1/rest)",
	belt_Braided_Beards:        "Belt of Braided Beards (L26+, 3/rest)",
	dragonmark_Passage:         "Dragonmark of Passage (L1+)",
	word_Of_Recall:             "Word of Recall (L11+ · House Deneith)",
	greater_Teleport:           "Greater Teleport (L11+ · Outer Hubs)",
	hall_Of_Heroes_Passport:    "Hall of Heroes Passport (Char Select)",
	key_Eveningstar:            "Key to Eveningstar",
	sharn_Boarding_Pass:        "Sharn Boarding Pass (Cogs / Docks / Clifftop)",
	morgrave_Teleport:          "Morgrave Admissions Papers (Lower / Upper)",
	bottle_Of_Mist:             "Bottle of Mist (Barovia)",
	lamordia_Teleport:          "Frozen Bottle of Mist (Lamordia)",
	myth_Drannor_Teleport:      "Book of Legends (Myth Drannor)",
	darklake_Teleport:          "Chaos Stained Ritual Tome (The Darklake)",
	feywild_Tuning_Fork:        "Feywild Tuning Fork (Hut / Feywild)",
	isle_Of_Dread_Teleport:     "Isle of Dread Treasure Map",
	saltmarsh_Teleport:         "Saltmarsh Compass"
};

function toggle_Travel_Access_From_Radial(key, checked)
{
	const prev_Rad = _hm_Active_Radial_State ? Object.assign({}, _hm_Active_Radial_State) : null;
	_hm_Keep_Radial_Open_On_Render = Boolean(prev_Rad);
	quick_Toggle_Travel_Access_From_Map(key, checked);
	_hm_Keep_Radial_Open_On_Render = false;
	if(prev_Rad && prev_Rad.mode)
	{
		open_Hub_Map_Radial_Selector(prev_Rad.mode, null, prev_Rad.anchor_U, prev_Rad.anchor_V, prev_Rad.opts || {});
	}
}

function apply_Airship_Preset_From_Radial(preset_Key)
{
	const prev_Rad = _hm_Active_Radial_State ? Object.assign({}, _hm_Active_Radial_State) : null;
	_hm_Keep_Radial_Open_On_Render = Boolean(prev_Rad);
	quick_Apply_Airship_Preset_From_Map(preset_Key);
	_hm_Keep_Radial_Open_On_Render = false;
	close_Hub_Map_Context_Menu();
	if(prev_Rad && prev_Rad.mode)
	{
		open_Hub_Map_Radial_Selector(prev_Rad.mode, null, prev_Rad.anchor_U, prev_Rad.anchor_V, prev_Rad.opts || {});
	}
}

function set_All_Expansions_From_Radial(enabled)
{
	const prev_Rad = _hm_Active_Radial_State ? Object.assign({}, _hm_Active_Radial_State) : null;
	_hm_Keep_Radial_Open_On_Render = Boolean(prev_Rad);
	if(typeof set_All_Expansion_Teleports === "function") { set_All_Expansion_Teleports(enabled); }
	_hm_Keep_Radial_Open_On_Render = false;
	close_Hub_Map_Context_Menu();
	if(prev_Rad && prev_Rad.mode)
	{
		open_Hub_Map_Radial_Selector(prev_Rad.mode, null, prev_Rad.anchor_U, prev_Rad.anchor_V, prev_Rad.opts || {});
	}
}

function open_Radial_Node_Access_Menu(ev, title_Txt, access_Keys_CSV)
{
	if(ev) { ev.preventDefault(); ev.stopPropagation(); }
	const keys = String(access_Keys_CSV || "").split(",").map(s => s.trim()).filter(Boolean);
	const raw = (typeof get_Raw_Travel_Access_Config === "function") ? get_Raw_Travel_Access_Config() : {};
	const eff = (typeof get_Active_Travel_Access_Config === "function") ? get_Active_Travel_Access_Config() : raw;
	let html = "<div class = \"hm_Ctx_Header\">⚙ " + escape_HTML_Attribute(title_Txt || "Travel Access") + "</div>";
	if(keys.length === 0)
	{
		html += "<div class = \"hm_Ctx_Item is_Muted\" style = \"cursor:default;\">✓ Always available (Free Public Stormreach Teleporter)</div>";
	}
	else
	{
		html += "<div class = \"hm_Ctx_Section\">Toggle Ownership / Access</div>";
		for(let i = 0; i < keys.length; i++)
		{
			const k = keys[i];
			const lbl = DDO_RADIAL_ACCESS_KEY_LABELS[k] || k;
			const locked_Note = (raw[k] && !eff[k]) ? " <span class = \"hm_Ctx_Muted\">(awaiting ML)</span>" : "";
			html += "<label class = \"hm_Ctx_Check\"><input type = \"checkbox\" " + (raw[k] ? "checked " : "") + "onchange = \"toggle_Travel_Access_From_Radial('" + escape_HTML_Attribute(k) + "', this.checked)\"> " + escape_HTML_Attribute(lbl) + locked_Note + "</label>";
		}
	}
	if(/house deneith/i.test(String(title_Txt || "")) && keys.includes("word_Of_Recall"))
	{
		const def_Mode = get_House_Deneith_Spell_Default();
		const eff_Arr = resolve_House_Deneith_Effective_Spell_Arrival(eff);
		html += "<div class = \"hm_Ctx_Sep\"></div>"
			+ "<div class = \"hm_Ctx_Section\">House Deneith Destination &amp; Default</div>"
			+ "<button type = \"button\" class = \"hm_Ctx_Item" + (def_Mode === "word_of_recall" ? " is_Accent" : "") + "\" onclick = \"set_House_Deneith_Spell_Default('word_of_recall'); close_Hub_Map_Context_Menu();\">" + (def_Mode === "word_of_recall" ? "● " : "○ ") + "Default: Word of Recall (Temple of the Sovereign Host · 0% mishap)</button>"
			+ "<button type = \"button\" class = \"hm_Ctx_Item" + (def_Mode === "teleport" ? " is_Accent" : "") + "\" onclick = \"set_House_Deneith_Spell_Default('teleport'); close_Hub_Map_Context_Menu();\">" + (def_Mode === "teleport" ? "● " : "○ ") + "Default: Teleport (Dragontooth Arms · 3% sky mishap)</button>"
			+ "<div class = \"hm_Ctx_Item is_Muted\" style = \"cursor:default;\">Active arrival: <strong>" + escape_HTML_Attribute(eff_Arr.label) + "</strong> (auto-falls back if default is unavailable)</div>"
			+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"select_Hub_Map_Radial_Destination('House Deneith', '__Word_Of_Recall__', 'House Deneith — Temple of the Sovereign Host')\">🏛 Jump to Temple of the Sovereign Host (Word of Recall) →</button>"
			+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"select_Hub_Map_Radial_Destination('House Deneith', '__Teleport__', 'House Deneith — Dragontooth Arms')\">🔮 Jump to Dragontooth Arms (Teleport) →</button>";
	}
	html += "<div class = \"hm_Ctx_Sep\"></div>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"close_Hub_Map_Context_Menu(); open_Travel_Access_Settings();\">⚙ Open Full Travel Access Pop-up…</button>";
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

function open_Radial_Center_Access_Menu(ev, mode)
{
	if(ev) { ev.preventDefault(); ev.stopPropagation(); }
	const raw = (typeof get_Raw_Travel_Access_Config === "function") ? get_Raw_Travel_Access_Config() : {};
	const eff = (typeof get_Active_Travel_Access_Config === "function") ? get_Active_Travel_Access_Config() : raw;
	let hdr = "Travel Network Options";
	let keys = [];
	let extra_Btns = "";
	if(mode === "teleporter")
	{
		hdr = "🌀 Stormreach Teleporters — Access";
		keys = ["guild_Airship", "guild_Airship_Teleporter"];
	}
	else if(mode === "airship_captain" || mode === "airship_navigator")
	{
		hdr = "⛵ Guild Airship Network — All Options";
		keys = ["guild_Airship", "guild_Airship_Farshifter", "guild_Airship_Navigator", "guild_Airship_Planescaller", "guild_Airship_Teleporter", "guild_Airship_Beacon"];
		extra_Btns = "<div class = \"hm_Ctx_Preset_Row\" style = \"padding:3px 10px 5px;\">"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"apply_Airship_Preset_From_Radial('full')\">Full Ship</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"apply_Airship_Preset_From_Radial('basic')\">Basic Captain</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"apply_Airship_Preset_From_Radial('off')\">No Airship</button>"
			+ "</div>";
	}
	else if(mode === "teleport_spells")
	{
		hdr = "🔮 Spell Teleports — All Options";
		keys = ["teleport_Spell", "greater_Teleport", "word_Of_Recall", "royal_Guard_Mask", "belt_Braided_Beards", "dragonmark_Passage", "marketplace_D12"];
	}
	else if(mode === "teleport_items")
	{
		hdr = "✨ Other Teleports — All Options";
		keys = ["sharn_Boarding_Pass", "morgrave_Teleport", "guild_Airship_Beacon", "bottle_Of_Mist", "lamordia_Teleport", "key_Eveningstar", "hall_Of_Heroes_Passport", "myth_Drannor_Teleport", "darklake_Teleport", "feywild_Tuning_Fork", "isle_Of_Dread_Teleport", "marketplace_D12", "saltmarsh_Teleport"];
		extra_Btns = "<div class = \"hm_Ctx_Preset_Row\" style = \"padding:3px 10px 5px;\">"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"set_All_Expansions_From_Radial(true)\">Enable All Expansions</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"set_All_Expansions_From_Radial(false)\">Clear Expansions</button>"
			+ "</div>";
	}

	let html = "<div class = \"hm_Ctx_Header\">" + escape_HTML_Attribute(hdr) + "</div>";
	if(mode === "teleporter")
	{
		html += "<div class = \"hm_Ctx_Item is_Muted\" style = \"cursor:default;\">✓ 9 Public Stormreach Teleporters are always free</div>";
	}
	html += extra_Btns;
	for(let i = 0; i < keys.length; i++)
	{
		const k = keys[i];
		const lbl = DDO_RADIAL_ACCESS_KEY_LABELS[k] || k;
		const locked_Note = (raw[k] && !eff[k]) ? " <span class = \"hm_Ctx_Muted\">(awaiting ML)</span>" : "";
		html += "<label class = \"hm_Ctx_Check\"><input type = \"checkbox\" " + (raw[k] ? "checked " : "") + "onchange = \"toggle_Travel_Access_From_Radial('" + escape_HTML_Attribute(k) + "', this.checked)\"> " + escape_HTML_Attribute(lbl) + locked_Note + "</label>";
	}
	html += "<div class = \"hm_Ctx_Sep\"></div>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"close_Hub_Map_Context_Menu(); open_Travel_Access_Settings();\">⚙ Open Full Travel Access Pop-up…</button>";
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

function get_Radial_Hub_Landmark_Sprite(hub_Key, sprite_Override = "")
{
	if(typeof DDO_WORLD_ATLAS_LANDMARK_SPRITES === "undefined") { return ""; }
	if(sprite_Override && DDO_WORLD_ATLAS_LANDMARK_SPRITES[sprite_Override]) { return DDO_WORLD_ATLAS_LANDMARK_SPRITES[sprite_Override]; }
	if(DDO_WORLD_ATLAS_LANDMARK_SPRITES[hub_Key]) { return DDO_WORLD_ATLAS_LANDMARK_SPRITES[hub_Key]; }
	const alias = {
		"Barrel's Bottom": "Three-Barrel Cove",
		"Meridia": "Vale of Twilight",
		"Siber Atoll": "Reaver's Refuge",
		"Zawabi's Refuge": "Sands of Menechtarun",
		"Orchard of the Macabre": "Upper Necropolis",
		"Gianthold Camp": "Gianthold"
	};
	return (alias[hub_Key] && DDO_WORLD_ATLAS_LANDMARK_SPRITES[alias[hub_Key]]) || "";
}

function close_Hub_Map_Radial_Selector()
{
	_hm_Active_Radial_State = null;
	const ov = document.getElementById("hm_Radial_Selector_Overlay");
	if(ov)
	{
		ov.style.display = "none";
		ov.innerHTML = "";
	}
	hide_Hub_Map_Tooltip();
	if(typeof hide_World_Atlas_Tooltip === "function") { hide_World_Atlas_Tooltip(); }
}

function select_Hub_Map_Radial_Destination(hub_Key, arrival_Key = "", display_Label = "")
{
	close_Hub_Map_Radial_Selector();
	open_Corresponding_Map_For_Node(hub_Key, display_Label || hub_Key, "hub", arrival_Key || "");
}

function set_Radial_Portal_As_Sweep_Start(portal_Key)
{
	close_Hub_Map_Radial_Selector();
	if(!portal_Key) { return; }
	active_Hub_Map_Custom_Start_Pt = null;
	const arr_Sel = document.getElementById("hm_Arrival_Select");
	if(arr_Sel) { arr_Sel.value = portal_Key; }
	render_Hub_Map_Tab();
}

function move_Hub_Map_Radial_Tooltip(ev)
{
	if(active_Hub_Map_View_Layer === "world")
	{
		if(typeof move_World_Atlas_Tooltip === "function") { move_World_Atlas_Tooltip(ev); }
		return;
	}
	move_Hub_Map_Tooltip(ev);
}

function hide_Hub_Map_Radial_Tooltip()
{
	hide_Hub_Map_Tooltip();
	if(typeof hide_World_Atlas_Tooltip === "function") { hide_World_Atlas_Tooltip(); }
}

function show_Hub_Map_Radial_Tooltip(ev, title_Txt, sub_Txt, status_Txt = "")
{
	const tip_ID = (active_Hub_Map_View_Layer === "world") ? "hm_World_Hover_Tooltip" : "hm_Hover_Tooltip";
	const tip = document.getElementById(tip_ID) || document.getElementById("hm_Hover_Tooltip");
	if(!tip) { return; }
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + escape_HTML_Attribute(title_Txt) + "</div>"
		+ (sub_Txt ? ("<div class = \"hm_Tip_Row\">" + escape_HTML_Attribute(sub_Txt) + "</div>") : "")
		+ (status_Txt ? ("<div class = \"hm_Tip_Sub\">" + escape_HTML_Attribute(status_Txt) + "</div>") : "");
	tip.style.display = "block";
	move_Hub_Map_Radial_Tooltip(ev);
}

function is_Gianthold_Farshift_Portal_Key(portal_Key)
{
	return portal_Key === "__Gianthold_Farshifter__" || String(portal_Key || "").startsWith("__Farshift_");
}

function cycle_Gianthold_Farshift_Override(farshift_Id, reopen_Selector = false)
{
	const fp = (typeof get_Gianthold_Farshift_Point_By_Id === "function") ? get_Gianthold_Farshift_Point_By_Id(farshift_Id) : null;
	if(!fp || typeof travel_Map_State === "undefined" || !travel_Map_State) { return; }
	if(!travel_Map_State.gianthold_Farshifts)
	{
		travel_Map_State.gianthold_Farshifts = { stormeye: "auto", stormfist: "auto", stormheart: "auto" };
	}
	const cur = travel_Map_State.gianthold_Farshifts[fp.id] || "auto";
	const nxt = (cur === "auto") ? "unlocked" : ((cur === "unlocked") ? "locked" : "auto");
	travel_Map_State.gianthold_Farshifts[fp.id] = nxt;
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	const st = (typeof get_Gianthold_Farshift_Unlock_States === "function") ? get_Gianthold_Farshift_Unlock_States()[fp.id] : null;
	const mode_Lbl = nxt === "auto" ? ("Auto (" + (st && st.unlocked ? "Unlocked" : "Unavailable") + ")") : (nxt === "unlocked" ? "Forced Unlocked" : "Forced Unavailable");
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message("Gianthold Farshifter — " + fp.short + ": " + mode_Lbl, 2400);
	}
	const prev_Rad = _hm_Active_Radial_State;
	render_Hub_Map_Tab();
	if(reopen_Selector && prev_Rad && prev_Rad.mode === "gianthold_farshifter")
	{
		open_Hub_Map_Radial_Selector("gianthold_farshifter", null, prev_Rad.anchor_U, prev_Rad.anchor_V, prev_Rad.opts || {});
	}
}

function open_Hub_Map_Radial_Selector(mode, ev, anchor_U = null, anchor_V = null, opts = null)
{
	const ov = document.getElementById("hm_Radial_Selector_Overlay");
	const is_World_Layer = (active_Hub_Map_View_Layer === "world");
	const vp = is_World_Layer ? document.getElementById("hm_World_Viewport") : document.getElementById("hm_Map_Viewport");
	if(!ov || !vp) { return; }
	if(ov.parentElement !== vp) { vp.appendChild(ov); }
	close_Hub_Map_Context_Menu();
	hide_Hub_Map_Radial_Tooltip();
	const o = opts || {};
	const on_Ship = Boolean(o.on_Ship || (!is_World_Layer && active_Hub_Map_Key === "__Guild_Airship__"));
	const cur_Hub = is_World_Layer ? (typeof get_Active_Current_Hub_Node === "function" ? get_Active_Current_Hub_Node() : "") : (active_Hub_Map_Key || "");
	const source_Portal_Key = o.portal_Key || "";

	// Dedicated Gianthold Farshifter (Narkonk) + Normal South Camp Gate selector card with live Unlocked / Unavailable states
	if(mode === "gianthold_farshifter")
	{
		const states = (typeof get_Gianthold_Farshift_Unlock_States === "function") ? get_Gianthold_Farshift_Unlock_States() : {};
		const pts = (typeof DDO_GIANTHOLD_FARSHIFT_POINTS !== "undefined" && Array.isArray(DDO_GIANTHOLD_FARSHIFT_POINTS)) ? DDO_GIANTHOLD_FARSHIFT_POINTS : [];
		const vp_Rect_GH = vp.getBoundingClientRect();
		let px_GH = vp_Rect_GH.width * 0.5;
		let py_GH = vp_Rect_GH.height * 0.5;
		if(anchor_U !== null && anchor_V !== null && Number.isFinite(Number(anchor_U)) && Number.isFinite(Number(anchor_V)))
		{
			const svg_GH = document.getElementById("hm_Overlay_SVG");
			const dim_GH = get_Active_Map_Stage_Dimensions();
			if(svg_GH && dim_GH)
			{
				const box_GH = get_SVG_Rendered_Content_Box(svg_GH, dim_GH.width, dim_GH.height);
				const view_W_GH = dim_GH.width / Math.max(0.75, hub_Map_Zoom_State.scale);
				const view_H_GH = dim_GH.height / Math.max(0.75, hub_Map_Zoom_State.scale);
				px_GH = (box_GH.left - vp_Rect_GH.left) + ((Number(anchor_U) - hub_Map_Zoom_State.vx) / Math.max(1, view_W_GH)) * box_GH.width;
				py_GH = (box_GH.top - vp_Rect_GH.top) + ((Number(anchor_V) - hub_Map_Zoom_State.vy) / Math.max(1, view_H_GH)) * box_GH.height;
			}
		}
		else if(ev && typeof ev.clientX === "number")
		{
			px_GH = ev.clientX - vp_Rect_GH.left;
			py_GH = ev.clientY - vp_Rect_GH.top;
		}
		const card_W = Math.min(392, Math.max(290, vp_Rect_GH.width - 28));
		const cl_X = Math.max(card_W * 0.5 + 10, Math.min(vp_Rect_GH.width - card_W * 0.5 - 10, px_GH));
		const cl_Y = Math.max(145, Math.min(vp_Rect_GH.height - 145, py_GH));

		const rows_HTML = [];
		// Normal Gate (always available)
		rows_HTML.push("<div class = \"hm_GH_Farshift_Row is_Gate\">"
			+ "<div class = \"hm_GH_Farshift_Info\">"
			+ "<div class = \"hm_GH_Farshift_Name\">🚪 Ruins of Gianthold — Normal South Gate <span class = \"hm_GH_Badge is_Unlocked\">Always Open</span></div>"
			+ "<div class = \"hm_GH_Farshift_Sub\">Standard walk-out exit from Public Camp into central Gianthold canyons.</div>"
			+ "</div>"
			+ "<div class = \"hm_GH_Farshift_Btns\">"
			+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"event.stopPropagation(); select_Hub_Map_Radial_Destination('Gianthold', 'Gianthold Camp', 'Ruins of Gianthold — South Gate')\">Go →</button>"
			+ "</div></div>");

		for(let i = 0; i < pts.length; i++)
		{
			const fp = pts[i];
			const st = states[fp.id] || { unlocked: false, mode: "auto", source: "Unavailable" };
			const is_Unl = Boolean(st.unlocked);
			const safe_Id = escape_HTML_Attribute(fp.id).replace(/'/g, "\\'");
			const safe_PK = escape_HTML_Attribute(fp.portal_Key).replace(/'/g, "\\'");
			const safe_Lbl = escape_HTML_Attribute(fp.label).replace(/'/g, "\\'");
			const badge_HTML = is_Unl
				? "<span class = \"hm_GH_Badge is_Unlocked\">✓ Unlocked</span>"
				: "<span class = \"hm_GH_Badge is_Locked\">🔒 Unavailable</span>";
			const mode_Btn_Txt = st.mode === "auto" ? "Mode: Auto" : (st.mode === "unlocked" ? "Mode: Unlocked" : "Mode: Locked");
			const go_Btn = is_Unl
				? ("<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"event.stopPropagation(); select_Hub_Map_Radial_Destination('Gianthold', '" + safe_PK + "', '" + safe_Lbl + "')\">Teleport →</button>")
				: "<button type = \"button\" class = \"inline_Small_Button\" disabled title = \"Visit this Giant encampment on Heroic or Epic (or switch Mode to Unlocked) to use this teleport\">🔒 Locked</button>";
			rows_HTML.push("<div class = \"hm_GH_Farshift_Row " + (is_Unl ? "is_Unlocked" : "is_Locked") + "\">"
				+ "<div class = \"hm_GH_Farshift_Info\">"
				+ "<div class = \"hm_GH_Farshift_Name\">⚡ " + escape_HTML_Attribute(fp.short) + " Encampment " + badge_HTML + "</div>"
				+ "<div class = \"hm_GH_Farshift_Sub\">" + escape_HTML_Attribute(fp.note) + "</div>"
				+ "<div class = \"hm_GH_Farshift_Meta\">" + escape_HTML_Attribute(st.source || "") + "</div>"
				+ "</div>"
				+ "<div class = \"hm_GH_Farshift_Btns\">"
				+ go_Btn
				+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"event.stopPropagation(); cycle_Gianthold_Farshift_Override('" + safe_Id + "', true)\" title = \"Cycle between Auto (from Heroic/Epic completion), Forced Unlocked, and Forced Unavailable\">" + mode_Btn_Txt + "</button>"
				+ "</div></div>");
		}
		const safe_Src_GH = escape_HTML_Attribute(source_Portal_Key).replace(/'/g, "\\'");
		const start_GH_Btn = (source_Portal_Key && cur_Hub === "Gianthold Camp")
			? ("<button type = \"button\" class = \"inline_Small_Button\" onclick = \"event.stopPropagation(); set_Radial_Portal_As_Sweep_Start('" + safe_Src_GH + "')\">📍 Start Here</button>")
			: "";
		const card_GH = "<div class = \"hm_Radial_Card hm_Radial_Teleporter hm_GH_Farshift_Card\" style = \"left:" + cl_X.toFixed(0) + "px; top:" + cl_Y.toFixed(0) + "px; width:" + card_W.toFixed(0) + "px;\" onclick = \"event.stopPropagation();\">"
			+ "<div class = \"hm_Radial_Hdr\">"
			+ "<span class = \"hm_Radial_Title\">🌀 Gianthold Farshifter (Narkonk) &amp; Gate</span>"
			+ "<span class = \"hm_Radial_Hdr_Btns\">" + start_GH_Btn
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"event.stopPropagation(); close_Hub_Map_Radial_Selector()\" title = \"Close (Esc)\">✕</button>"
			+ "</span></div>"
			+ "<div class = \"hm_GH_Farshift_Body\">"
			+ "<div class = \"hm_GH_Farshift_Hint\">Unlocking an encampment in <strong>Heroic</strong> persists for the rest of your life and speeds up <strong>Epic</strong> Gianthold routes too.</div>"
			+ rows_HTML.join("")
			+ "</div></div>";
		_hm_Active_Radial_State = { mode: mode, hub: cur_Hub, anchor_U: anchor_U, anchor_V: anchor_V, opts: o };
		ov.innerHTML = card_GH;
		ov.style.display = "block";
		return;
	}

	// Determine card dimensions by selector mode
	const is_Dual = (mode === "airship_captain");
	const is_TP = (mode === "teleporter");
	const is_Spell_TP = (mode === "teleport_spells");
	const is_Item_TP = (mode === "teleport_items");
	const svg_Size = (is_Dual || is_Spell_TP || is_Item_TP) ? 556 : (is_TP ? 468 : 428);
	const cx = svg_Size / 2;
	const cy = svg_Size / 2;

	// Convert anchor (SVG viewBox coords or mouse click) to viewport pixel coordinates, clamped smoothly inside viewport
	const vp_Rect = vp.getBoundingClientRect();
	let px = vp_Rect.width * 0.5;
	let py = vp_Rect.height * 0.5;
	if(!is_World_Layer && anchor_U !== null && anchor_V !== null && Number.isFinite(Number(anchor_U)) && Number.isFinite(Number(anchor_V)))
	{
		const svg = document.getElementById("hm_Overlay_SVG");
		const dim = get_Active_Map_Stage_Dimensions();
		if(svg && dim)
		{
			const box = get_SVG_Rendered_Content_Box(svg, dim.width, dim.height);
			const view_W = dim.width / Math.max(0.75, hub_Map_Zoom_State.scale);
			const view_H = dim.height / Math.max(0.75, hub_Map_Zoom_State.scale);
			const fx = (Number(anchor_U) - hub_Map_Zoom_State.vx) / Math.max(1, view_W);
			const fy = (Number(anchor_V) - hub_Map_Zoom_State.vy) / Math.max(1, view_H);
			px = (box.left - vp_Rect.left) + fx * box.width;
			py = (box.top - vp_Rect.top) + fy * box.height;
		}
	}
	else if(ev && typeof ev.clientX === "number" && !(ev.currentTarget && ev.currentTarget.classList && ev.currentTarget.classList.contains("hm_Net_Quick_Btn")))
	{
		px = ev.clientX - vp_Rect.left;
		py = ev.clientY - vp_Rect.top;
	}

	const avail_W = Math.max(260, vp_Rect.width - 24);
	const avail_H = Math.max(260, vp_Rect.height - 76);
	const display_Size = Math.min(svg_Size, avail_W, avail_H);
	const half_W = display_Size * 0.5;
	const half_H = (display_Size + 54) * 0.5;
	const clamped_X = Math.max(half_W + 10, Math.min(vp_Rect.width - half_W - 10, px));
	const clamped_Y = Math.max(half_H + 10, Math.min(vp_Rect.height - half_H - 10, py));

	const eff_Access = (typeof get_Active_Travel_Access_Config === "function")
		? get_Active_Travel_Access_Config()
		: (typeof DDO_TRAVEL_ACCESS_DEFAULTS !== "undefined" ? DDO_TRAVEL_ACCESS_DEFAULTS : {});
	const raw_Access = (typeof get_Raw_Travel_Access_Config === "function") ? get_Raw_Travel_Access_Config() : eff_Access;

	const defs = [];
	const spokes = [];
	const rings = [];
	const nodes_SVG = [];

	const render_Multi_Label = (x, y, text_Str, cls_Name) =>
	{
		const lines = String(text_Str || "").split("\n");
		return "<text class = \"" + cls_Name + "\" x = \"" + x.toFixed(1) + "\" y = \"" + y.toFixed(1) + "\" text-anchor = \"middle\" pointer-events = \"none\">"
			+ lines.map((ln, idx) => "<tspan x = \"" + x.toFixed(1) + "\" dy = \"" + (idx === 0 ? "0" : "10.5") + "\">" + escape_HTML_Attribute(ln) + "</tspan>").join("")
			+ "</text>";
	};

	const render_Arrow_Head = (tx, ty, angle_Deg, fill_Col, scale_F = 1.0) =>
	{
		const s = scale_F;
		return "<polygon points = \"" + (5.2 * s).toFixed(1) + ",0 " + (-2.8 * s).toFixed(1) + "," + (-3.2 * s).toFixed(1) + " " + (-1.2 * s).toFixed(1) + ",0 " + (-2.8 * s).toFixed(1) + "," + (3.2 * s).toFixed(1) + "\" fill = \"" + fill_Col + "\" stroke = \"#020617\" stroke-width = \"0.85\" stroke-linejoin = \"round\" transform = \"translate(" + tx.toFixed(1) + "," + ty.toFixed(1) + ") rotate(" + angle_Deg.toFixed(1) + ")\"/>";
	};

	// Renders TWO swirling-together intertwined strands (for Greater Teleport!) along a quadratic Bezier centerline
	const render_Swirling_Twin_Arrows = (p0x, p0y, qx, qy, p3x, p3y, col_A, col_B, is_Muted = false, amp_Px = 3.4, cycles = 2.25) =>
	{
		const steps = 28;
		const pts_A = [];
		const pts_B = [];
		for(let k = 0; k <= steps; k++)
		{
			const t = k / steps;
			const mt = 1 - t;
			const bx = mt * mt * p0x + 2 * mt * t * qx + t * t * p3x;
			const by = mt * mt * p0y + 2 * mt * t * qy + t * t * p3y;
			let tx = 2 * mt * (qx - p0x) + 2 * t * (p3x - qx);
			let ty = 2 * mt * (qy - p0y) + 2 * t * (p3y - qy);
			const tl = Math.max(1e-4, Math.hypot(tx, ty));
			tx /= tl; ty /= tl;
			const nx = -ty, ny = tx;
			const env = Math.sin(Math.min(1, t) * Math.PI * 0.92);
			const wave = Math.sin(t * cycles * Math.PI * 2) * amp_Px * Math.pow(Math.max(0.08, env), 0.55);
			const tip_Splay = t > 0.85 ? ((t - 0.85) / 0.15) * 2.5 : 0;
			const off_A = wave + tip_Splay;
			const off_B = -wave - tip_Splay;
			pts_A.push([bx + nx * off_A, by + ny * off_A]);
			pts_B.push([bx + nx * off_B, by + ny * off_B]);
		}
		const to_D = (arr) => "M " + arr.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" L ");
		const d_A = to_D(pts_A.slice(0, -1));
		const d_B = to_D(pts_B.slice(0, -1));
		const tip_A = pts_A[pts_A.length - 1], prev_A = pts_A[pts_A.length - 2];
		const tip_B = pts_B[pts_B.length - 1], prev_B = pts_B[pts_B.length - 2];
		const ang_A = Math.atan2(tip_A[1] - prev_A[1], tip_A[0] - prev_A[0]) * 180 / Math.PI;
		const ang_B = Math.atan2(tip_B[1] - prev_B[1], tip_B[0] - prev_B[0]) * 180 / Math.PI;
		const dash_Attr = is_Muted ? " stroke-dasharray = \"4 3\" opacity = \"0.68\"" : "";
		return "<path class = \"hm_Radial_Swirl_Casing\" d = \"" + d_A + "\"/>"
			+ "<path class = \"hm_Radial_Swirl_Casing\" d = \"" + d_B + "\"/>"
			+ "<path class = \"hm_Radial_Swirl_Strand\" d = \"" + d_B + "\" stroke = \"" + col_B + "\"" + dash_Attr + "/>"
			+ "<path class = \"hm_Radial_Swirl_Strand\" d = \"" + d_A + "\" stroke = \"" + col_A + "\"" + dash_Attr + "/>"
			+ render_Arrow_Head(tip_B[0], tip_B[1], ang_B, col_B, 0.82)
			+ render_Arrow_Head(tip_A[0], tip_A[1], ang_A, col_A, 0.84);
	};

	const render_Circle_Medallion_Node = (cfg) =>
	{
		const { x, y, r, hub_Key, arrival_Key, short_Lbl, sprite_URL, is_Here, is_Nearby, is_Dropoff, is_Locked, rim_Col, tip_Title, tip_Sub, tip_Status, clip_ID, access_Keys } = cfg;
		const safe_H = escape_HTML_Attribute(hub_Key).replace(/'/g, "\\'");
		const safe_A = escape_HTML_Attribute(arrival_Key || "").replace(/'/g, "\\'");
		const safe_L = escape_HTML_Attribute(tip_Title || hub_Key).replace(/'/g, "\\'");
		const safe_Sub = escape_HTML_Attribute(tip_Sub || "").replace(/'/g, "\\'");
		const safe_St = escape_HTML_Attribute((tip_Status || "") + " · Right-click to toggle access").replace(/'/g, "\\'");
		const keys_CSV = Array.isArray(access_Keys) ? access_Keys.join(",") : String(access_Keys || "");
		const safe_Keys = escape_HTML_Attribute(keys_CSV).replace(/'/g, "\\'");

		defs.push("<clipPath id = \"" + clip_ID + "\"><circle cx = \"" + x.toFixed(1) + "\" cy = \"" + y.toFixed(1) + "\" r = \"" + (r - 2.2).toFixed(1) + "\"/></clipPath>");
		const click_Attr = is_Here
			? ""
			: (" onclick = \"event.stopPropagation(); select_Hub_Map_Radial_Destination('" + safe_H + "', '" + safe_A + "', '" + safe_L + "')\"");
		const ctx_Attr = " oncontextmenu = \"open_Radial_Node_Access_Menu(event, '" + safe_L + "', '" + safe_Keys + "')\"";
		let g = "<g class = \"hm_Radial_Node" + (is_Here ? " is_Here" : "") + (is_Nearby ? " is_Nearby" : "") + (is_Dropoff ? " is_Dropoff" : "") + (is_Locked ? " is_Locked" : "") + "\""
			+ click_Attr
			+ ctx_Attr
			+ " onmouseenter = \"show_Hub_Map_Radial_Tooltip(event, '" + safe_L + "', '" + safe_Sub + "', '" + safe_St + "')\""
			+ " onmousemove = \"move_Hub_Map_Radial_Tooltip(event)\""
			+ " onmouseleave = \"hide_Hub_Map_Radial_Tooltip()\">";
		g += "<circle class = \"hm_Radial_Node_Glow\" cx = \"" + x.toFixed(1) + "\" cy = \"" + y.toFixed(1) + "\" r = \"" + (r + 3.2).toFixed(1) + "\" stroke = \"" + rim_Col + "\"/>";
		g += "<circle class = \"hm_Radial_Node_BG\" cx = \"" + x.toFixed(1) + "\" cy = \"" + y.toFixed(1) + "\" r = \"" + r.toFixed(1) + "\" stroke = \"" + rim_Col + "\"" + (is_Dropoff ? " stroke-dasharray = \"4 2.5\"" : "") + "/>";
		if(sprite_URL)
		{
			const img_Sz = ((r - 2.0) * 2).toFixed(1);
			g += "<image href = \"" + escape_HTML_Attribute(sprite_URL) + "\" x = \"" + (x - (r - 2.0)).toFixed(1) + "\" y = \"" + (y - (r - 2.0)).toFixed(1) + "\" width = \"" + img_Sz + "\" height = \"" + img_Sz + "\" preserveAspectRatio = \"xMidYMid slice\" clip-path = \"url(#" + clip_ID + ")\"/>";
		}
		if(is_Locked)
		{
			g += "<circle cx = \"" + (x + r * 0.68).toFixed(1) + "\" cy = \"" + (y - r * 0.68).toFixed(1) + "\" r = \"7.2\" fill = \"#0f172a\" stroke = \"#ef4444\" stroke-width = \"1.4\"/>"
				+ "<text x = \"" + (x + r * 0.68).toFixed(1) + "\" y = \"" + (y - r * 0.68 + 3.0).toFixed(1) + "\" text-anchor = \"middle\" font-size = \"8.5\" font-weight = \"800\" fill = \"#fca5a5\" pointer-events = \"none\">⊘</text>";
		}
		if(is_Here)
		{
			g += "<rect class = \"hm_Radial_Here_Pill\" x = \"" + (x - 21).toFixed(1) + "\" y = \"" + (y - r - 13).toFixed(1) + "\" width = \"42\" height = \"13.5\" rx = \"6.5\"/>"
				+ "<text class = \"hm_Radial_Here_Txt\" x = \"" + x.toFixed(1) + "\" y = \"" + (y - r - 3.6).toFixed(1) + "\" text-anchor = \"middle\" pointer-events = \"none\">Here</text>";
		}
		else if(is_Nearby)
		{
			g += "<rect class = \"hm_Radial_Nearby_Pill\" x = \"" + (x - 24).toFixed(1) + "\" y = \"" + (y - r - 13).toFixed(1) + "\" width = \"48\" height = \"13.5\" rx = \"6.5\"/>"
				+ "<text class = \"hm_Radial_Here_Txt\" x = \"" + x.toFixed(1) + "\" y = \"" + (y - r - 3.6).toFixed(1) + "\" text-anchor = \"middle\" pointer-events = \"none\">Nearby</text>";
		}
		const lbl_Y = y + r + 12.2;
		g += render_Multi_Label(x, lbl_Y, short_Lbl, "hm_Radial_Node_Label");
		g += "</g>";
		return g;
	};

	let theme_Cls = "hm_Radial_Airship";
	let header_Title = "";
	let legend_HTML = "";

	if(is_TP)
	{
		theme_Cls = "hm_Radial_Teleporter";
		header_Title = on_Ship ? "🌀 Stormreach Teleporters (Airship · Outbound)" : "🌀 Stormreach Teleporters Network";
		legend_HTML = "<div class = \"hm_Radial_Legend_Bar\">"
			+ "<span class = \"hm_Radial_Legend_Item\"><i class = \"hm_Radial_Legend_Swatch\" style = \"background:#38bdf8;\"></i>9 Free Public Stormreach Teleporters</span>"
			+ "<span class = \"hm_Radial_Legend_Item\"><i class = \"hm_Radial_Legend_Swatch\" style = \"background:#f59e0b;\"></i>Airship Amenity (1-Way Outbound → Network)</span>"
			+ "</div>";
		const ring_R = 148;
		const tp_Node_R = 29;
		const tp_Center_R = 28;
		rings.push("<circle class = \"hm_Radial_Track is_TP_Outer\" cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + (ring_R + 4) + "\"/>");
		rings.push("<circle class = \"hm_Radial_Track is_TP_Main\" cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + ring_R + "\"/>");

		const n_Count = DDO_STORMREACH_TELEPORTER_RING_NODES.length;
		const step_Deg = 360 / n_Count;
		for(let i = 0; i < n_Count; i++)
		{
			const nd = DDO_STORMREACH_TELEPORTER_RING_NODES[i];
			const deg = 90 + i * step_Deg; // South (90 deg) clockwise
			const rad = deg * Math.PI / 180;
			const nx = cx + ring_R * Math.cos(rad);
			const ny = cy + ring_R * Math.sin(rad);
			const is_Here = (!is_World_Layer && !on_Ship && cur_Hub === nd.hub);
			spokes.push("<line class = \"hm_Radial_Spoke is_TP\" x1 = \"" + cx + "\" y1 = \"" + cy + "\" x2 = \"" + nx.toFixed(1) + "\" y2 = \"" + ny.toFixed(1) + "\"/>");

			if(nd.is_Marketplace_Split)
			{
				const r = tp_Node_R;
				const top_Here = (!is_World_Layer && !on_Ship && cur_Hub === "Marketplace");
				defs.push("<clipPath id = \"hm_Rad_MP_Top\"><rect x = \"" + (nx - r).toFixed(1) + "\" y = \"" + (ny - r).toFixed(1) + "\" width = \"" + (r * 2).toFixed(1) + "\" height = \"" + r.toFixed(1) + "\"/></clipPath>");
				defs.push("<clipPath id = \"hm_Rad_MP_Bot\"><rect x = \"" + (nx - r).toFixed(1) + "\" y = \"" + ny.toFixed(1) + "\" width = \"" + (r * 2).toFixed(1) + "\" height = \"" + r.toFixed(1) + "\"/></clipPath>");
				defs.push("<clipPath id = \"hm_Rad_MP_Circ\"><circle cx = \"" + nx.toFixed(1) + "\" cy = \"" + ny.toFixed(1) + "\" r = \"" + (r - 2.0).toFixed(1) + "\"/></clipPath>");

				let g = "<g class = \"hm_Radial_Split_Group\" oncontextmenu = \"open_Radial_Node_Access_Menu(event, 'Marketplace Teleporter', '')\">";
				g += "<circle class = \"hm_Radial_Node_Glow\" cx = \"" + nx.toFixed(1) + "\" cy = \"" + ny.toFixed(1) + "\" r = \"" + (r + 3.5).toFixed(1) + "\" stroke = \"#a855f7\"/>";
				g += "<circle class = \"hm_Radial_Node_BG\" cx = \"" + nx.toFixed(1) + "\" cy = \"" + ny.toFixed(1) + "\" r = \"" + r.toFixed(1) + "\" stroke = \"#38bdf8\"/>";
				const top_Click = top_Here ? "" : " onclick = \"event.stopPropagation(); select_Hub_Map_Radial_Destination('Marketplace', '__Teleporter__', 'Marketplace — North Teleporter')\"";
				const top_Status = top_Here ? "Already at Marketplace North Teleporter" : "Click to open Marketplace at the North Stormreach Teleporter";
				g += "<g class = \"hm_Radial_Split_Half" + (top_Here ? " is_Here" : "") + "\" clip-path = \"url(#hm_Rad_MP_Circ)\"" + top_Click
					+ " onmouseenter = \"show_Hub_Map_Radial_Tooltip(event, 'Marketplace — North Teleporter', 'Central Bazaar Stormreach Teleporter · 2-Way', '" + escape_HTML_Attribute(top_Status).replace(/'/g, "\\'") + "')\""
					+ " onmousemove = \"move_Hub_Map_Radial_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Radial_Tooltip()\">"
					+ "<g clip-path = \"url(#hm_Rad_MP_Top)\">"
					+ "<image href = \"Images/AtlasLandmarks/marketplace_teleporter_top.webp\" x = \"" + (nx - r).toFixed(1) + "\" y = \"" + (ny - r).toFixed(1) + "\" width = \"" + (r * 2).toFixed(1) + "\" height = \"" + r.toFixed(1) + "\" preserveAspectRatio = \"xMidYMid slice\"/>"
					+ "<rect class = \"hm_Radial_Half_Hover\" x = \"" + (nx - r).toFixed(1) + "\" y = \"" + (ny - r).toFixed(1) + "\" width = \"" + (r * 2).toFixed(1) + "\" height = \"" + r.toFixed(1) + "\"/>"
					+ "<rect class = \"hm_Radial_Split_Pill_Bg\" x = \"" + (nx - 17.5).toFixed(1) + "\" y = \"" + (ny - 17.8).toFixed(1) + "\" width = \"35\" height = \"13\" rx = \"6.5\" pointer-events = \"none\"/>"
					+ "<text class = \"hm_Radial_Split_Micro\" x = \"" + nx.toFixed(1) + "\" y = \"" + (ny - 8.2).toFixed(1) + "\" text-anchor = \"middle\" pointer-events = \"none\">" + (top_Here ? "Here" : "North") + "</text>"
					+ "</g></g>";
				g += "<g class = \"hm_Radial_Split_Half\" clip-path = \"url(#hm_Rad_MP_Circ)\" onclick = \"event.stopPropagation(); select_Hub_Map_Radial_Destination('Marketplace', '__Teleporter_South__', 'Marketplace — Harbor Gate')\""
					+ " onmouseenter = \"show_Hub_Map_Radial_Tooltip(event, 'Marketplace — Harbor Gate', '1-Way drop-off at the Marketplace ↔ Harbor Gate', 'Click to jump to Marketplace Harbor Gate')\""
					+ " onmousemove = \"move_Hub_Map_Radial_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Radial_Tooltip()\">"
					+ "<g clip-path = \"url(#hm_Rad_MP_Bot)\">"
					+ "<image href = \"Images/AtlasLandmarks/marketplace_harbor_gate_bottom.webp\" x = \"" + (nx - r).toFixed(1) + "\" y = \"" + ny.toFixed(1) + "\" width = \"" + (r * 2).toFixed(1) + "\" height = \"" + r.toFixed(1) + "\" preserveAspectRatio = \"xMidYMid slice\"/>"
					+ "<rect class = \"hm_Radial_Half_Hover\" x = \"" + (nx - r).toFixed(1) + "\" y = \"" + ny.toFixed(1) + "\" width = \"" + (r * 2).toFixed(1) + "\" height = \"" + r.toFixed(1) + "\"/>"
					+ "<rect class = \"hm_Radial_Split_Pill_Bg\" x = \"" + (nx - 27.5).toFixed(1) + "\" y = \"" + (ny + 3.2).toFixed(1) + "\" width = \"55\" height = \"13\" rx = \"5\" pointer-events = \"none\"/>"
					+ "<text class = \"hm_Radial_Split_Micro is_Gate_Lbl\" x = \"" + nx.toFixed(1) + "\" y = \"" + (ny + 12.2).toFixed(1) + "\" text-anchor = \"middle\" pointer-events = \"none\">Harbor Gate</text>"
					+ "</g></g>";
				g += "<line x1 = \"" + (nx - r + 2).toFixed(1) + "\" y1 = \"" + ny.toFixed(1) + "\" x2 = \"" + (nx + r - 2).toFixed(1) + "\" y2 = \"" + ny.toFixed(1) + "\" stroke = \"#e0f2fe\" stroke-width = \"2\" pointer-events = \"none\"/>";
				g += "<circle cx = \"" + nx.toFixed(1) + "\" cy = \"" + ny.toFixed(1) + "\" r = \"" + r.toFixed(1) + "\" fill = \"none\" stroke = \"#38bdf8\" stroke-width = \"2.4\" pointer-events = \"none\"/>";
				g += render_Multi_Label(nx, ny + r + 12.2, "Marketplace", "hm_Radial_Node_Label");
				g += "</g>";
				nodes_SVG.push(g);
			}
			else
			{
				const spr = get_Radial_Hub_Landmark_Sprite(nd.hub);
				nodes_SVG.push(render_Circle_Medallion_Node({
					x: nx, y: ny, r: tp_Node_R,
					hub_Key: nd.hub,
					arrival_Key: "__Teleporter__",
					short_Lbl: nd.short,
					sprite_URL: spr,
					is_Here: is_Here,
					is_Nearby: false,
					is_Dropoff: false,
					is_Locked: false,
					rim_Col: is_Here ? "#22d3ee" : "#a855f7",
					tip_Title: nd.hub,
					tip_Sub: is_Here ? ("Already in " + nd.hub) : "Stormreach Public Teleporter (Free · Instant)",
					tip_Status: is_Here ? "You are currently here" : ("Click to travel to " + nd.hub),
					clip_ID: "hm_Rad_TP_" + i,
					access_Keys: []
				}));
			}
		}

		// Off-Ring Top-Left Guild Airship Indicator positioned at exact 230° midpoint between House Phiarlan (210°) & House Deneith (250°)
		// so its crisp 1-way outbound arrow flies straight into Stormreach Teleporters center with ZERO rim overlap!
		const air_Rad = 230.0 * Math.PI / 180;
		const air_Dist = 205;
		const air_X = cx + air_Dist * Math.cos(air_Rad);
		const air_Y = cy + air_Dist * Math.sin(air_Rad);
		const air_R = 22;
		const ship_TP_Avail = Boolean(eff_Access.guild_Airship && eff_Access.guild_Airship_Teleporter);
		const ship_Col = ship_TP_Avail ? "#f59e0b" : "#94a3b8";
		const adx = cx - air_X, ady = cy - air_Y;
		const alen = Math.max(1, Math.hypot(adx, ady));
		const aux = adx / alen, auy = ady / alen;
		// Gentle curve threading cleanly through the NW open gap (230 deg, right between Phiarlan 210 deg & Deneith 250 deg!)
		const ap0x = air_X + aux * (air_R + 3.5);
		const ap0y = air_Y + auy * (air_R + 3.5);
		const ap3x = cx - aux * (tp_Center_R + 5.5);
		const ap3y = cy - auy * (tp_Center_R + 5.5);
		const aEndX = ap3x - aux * 3.8;
		const aEndY = ap3y - auy * 3.8;
		const aDeg = Math.atan2(auy, aux) * (180 / Math.PI);
		const a_Path = "M " + ap0x.toFixed(1) + "," + ap0y.toFixed(1) + " L " + aEndX.toFixed(1) + "," + aEndY.toFixed(1);
		spokes.push("<path class = \"hm_Radial_Flight_Casing\" d = \"" + a_Path + "\"/>");
		spokes.push("<path class = \"hm_Radial_Flight_Arc\" d = \"" + a_Path + "\" stroke = \"" + ship_Col + "\"" + (!ship_TP_Avail ? " stroke-dasharray = \"4 3\" opacity = \"0.68\"" : "") + "/>");
		spokes.push(render_Arrow_Head(ap3x, ap3y, aDeg, ship_Col, 1.05));
		nodes_SVG.push(render_Circle_Medallion_Node({
			x: air_X, y: air_Y, r: air_R,
			hub_Key: "__Guild_Airship__",
			arrival_Key: "__Airship_Arrival__",
			short_Lbl: "Airship\n(Outbound)",
			sprite_URL: get_Radial_Hub_Landmark_Sprite("__Guild_Airship__"),
			is_Here: on_Ship,
			is_Nearby: false,
			is_Dropoff: true,
			is_Locked: !ship_TP_Avail,
			rim_Col: ship_Col,
			tip_Title: "Guild Airship — Stormreach Teleporter (1-Way Outbound)",
			tip_Sub: "Outbound-only Stormreach Teleporter amenity aboard your Guild Airship",
			tip_Status: ship_TP_Avail ? "✓ Enabled · Click to open Guild Airship map" : "⊘ Disabled in Travel Access (right-click to toggle)",
			clip_ID: "hm_Rad_TP_Airship",
			access_Keys: ["guild_Airship", "guild_Airship_Teleporter"]
		}));

		// Center Stormreach Teleporters Medallion (matching Airship center medallion feel!)
		defs.push("<clipPath id = \"hm_Rad_TP_Center\"><circle cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + (tp_Center_R - 2) + "\"/></clipPath>");
		nodes_SVG.push("<g class = \"hm_Radial_Center_Badge is_TP\" onclick = \"event.stopPropagation(); close_Hub_Map_Radial_Selector()\" oncontextmenu = \"open_Radial_Center_Access_Menu(event, 'teleporter')\""
			+ " onmouseenter = \"show_Hub_Map_Radial_Tooltip(event, 'Stormreach Teleporters', 'Free instant transit across 9 Stormreach wards (+ Airship outbound)', 'Right-click for network options · Click to close')\""
			+ " onmousemove = \"move_Hub_Map_Radial_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Radial_Tooltip()\">"
			+ "<circle class = \"hm_Radial_Node_Glow\" cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + (tp_Center_R + 3.2) + "\" stroke = \"#38bdf8\"/>"
			+ "<circle cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + tp_Center_R + "\" fill = \"#0f172a\" stroke = \"#38bdf8\" stroke-width = \"2.4\"/>"
			+ "<image href = \"Images/AtlasLandmarks/stormreach_teleporters.png\" x = \"" + (cx - (tp_Center_R - 2)) + "\" y = \"" + (cy - (tp_Center_R - 2)) + "\" width = \"" + ((tp_Center_R - 2) * 2) + "\" height = \"" + ((tp_Center_R - 2) * 2) + "\" preserveAspectRatio = \"xMidYMid slice\" clip-path = \"url(#hm_Rad_TP_Center)\"/>"
			+ render_Multi_Label(cx, cy + tp_Center_R + 11.4, "Stormreach\nTeleporters", "hm_Radial_Node_Label")
			+ "</g>");
	}
	else if(is_Dual)
	{
		theme_Cls = "hm_Radial_Airship";
		header_Title = on_Ship ? "⛵ Airship Captain — Spire Towers & Outer Drop-Offs" : "⛵ Guild Airship Network";
		legend_HTML = "<div class = \"hm_Radial_Legend_Bar\">"
			+ "<span class = \"hm_Radial_Legend_Item\"><i class = \"hm_Radial_Legend_Swatch\" style = \"background:linear-gradient(180deg,#f59e0b 50%,#38bdf8 50%);height:4px;\"></i>2-Way Spire Tower</span>"
			+ "<span class = \"hm_Radial_Legend_Item\"><i class = \"hm_Radial_Legend_Swatch\" style = \"background:#38bdf8;\"></i>1-Way Board (Morgrave → Ship)</span>"
			+ "<span class = \"hm_Radial_Legend_Item\"><i class = \"hm_Radial_Legend_Swatch\" style = \"background:#f59e0b;\"></i>1-Way Drop-Off</span>"
			+ "<span class = \"hm_Radial_Legend_Item\"><i class = \"hm_Radial_Legend_Swatch\" style = \"background:#a855f7;\"></i>Amrath (Planar)</span>"
			+ "</div>";
		const center_R = 25;
		const inner_R = 128;
		const inner_Node_R = 20;
		const outer_R = 218;
		const outer_Node_R = 22;
		const is_Morgrave = (cur_Hub === "Morgrave University" || cur_Hub === "Morgrave Lower Quad");

		// Clean caption above the outer ring (positioned cleanly above North 270 deg Necropolis medallion)
		rings.push("<text class = \"hm_Radial_Ring_Caption is_Outer\" x = \"" + cx + "\" y = \"14.5\" text-anchor = \"middle\" pointer-events = \"none\">Outer Ring: Farshifter / Navigator One-way Destinations</text>");

		// Outer Ring: 7 Farshifter / Cargo Hold Navigator Drop-Offs with opaque smooth node-avoiding curved flight paths!
		// (Solid orange curves for airship travel, solid purple curve for Amrath planar destination)
		for(let i = 0; i < DDO_AIRSHIP_NAVIGATOR_DROPOFFS.length; i++)
		{
			const nd = DDO_AIRSHIP_NAVIGATOR_DROPOFFS[i];
			const rad = nd.angle * Math.PI / 180;
			const gap_Rad = (nd.gap_Deg !== undefined ? nd.gap_Deg : nd.angle) * Math.PI / 180;
			const nx = cx + outer_R * Math.cos(rad);
			const ny = cy + outer_R * Math.sin(rad);
			const is_Planar = (nd.req === "planar");
			const ship_St = (typeof get_World_Atlas_Airship_Member_Status === "function")
				? get_World_Atlas_Airship_Member_Status({ role: "dropoff", req: nd.req || "dropoff" }, eff_Access)
				: { available: true, via: "Farshifter / Navigator", missing_Reason: "" };

			// Smooth quadratic Bezier passing exactly through the open gap midpoint W between flanking inner medallions!
			const dep_Deg = (nd.dep_Deg !== undefined ? nd.dep_Deg : (nd.gap_Deg !== undefined ? nd.gap_Deg : nd.angle));
			const dep_Rad = dep_Deg * Math.PI / 180;
			const south_Diff = Math.abs((((dep_Deg - 90) % 360) + 540) % 360 - 180);
			const gap_Near_South = (south_Diff < 28);
			const r_Dep = gap_Near_South ? (center_R + 22) : (center_R + 6);
			const p0x = cx + r_Dep * Math.cos(dep_Rad);
			const p0y = cy + r_Dep * Math.sin(dep_Rad);
			const wx = cx + (inner_R + 4) * Math.cos(gap_Rad);
			const wy = cy + (inner_R + 4) * Math.sin(gap_Rad);
			const r_Arr = outer_R - outer_Node_R - 4.5;
			const p3x = cx + r_Arr * Math.cos(rad);
			const p3y = cy + r_Arr * Math.sin(rad);
			const qx = 2 * wx - 0.5 * (p0x + p3x);
			const qy = 2 * wy - 0.5 * (p0y + p3y);
			const arr_Deg = Math.atan2(p3y - qy, p3x - qx) * (180 / Math.PI);
			// Pull line end slightly back behind arrowhead base so stroke never pokes past tip
			const t_Len = Math.max(1, Math.hypot(p3x - qx, p3y - qy));
			const end_X = p3x - ((p3x - qx) / t_Len) * 3.8;
			const end_Y = p3y - ((p3y - qy) / t_Len) * 3.8;
			const arc_Col = is_Planar ? "#a855f7" : (ship_St.available ? "#f59e0b" : "#94a3b8");
			const d_Path = "M " + p0x.toFixed(1) + "," + p0y.toFixed(1) + " Q " + qx.toFixed(1) + "," + qy.toFixed(1) + " " + end_X.toFixed(1) + "," + end_Y.toFixed(1);

			spokes.push("<path class = \"hm_Radial_Flight_Casing\" d = \"" + d_Path + "\"/>");
			spokes.push("<path class = \"hm_Radial_Flight_Arc" + (is_Planar ? " is_Planar" : "") + "\" d = \"" + d_Path + "\" stroke = \"" + arc_Col + "\"/>");
			spokes.push(render_Arrow_Head(p3x, p3y, arr_Deg, arc_Col, 1.05));

			nodes_SVG.push(render_Circle_Medallion_Node({
				x: nx, y: ny, r: outer_Node_R,
				hub_Key: nd.hub,
				arrival_Key: nd.arrival_Key || "",
				short_Lbl: nd.short,
				sprite_URL: get_Radial_Hub_Landmark_Sprite(nd.hub, nd.sprite_Key),
				is_Here: false,
				is_Nearby: false,
				is_Dropoff: true,
				is_Locked: !ship_St.available,
				rim_Col: is_Planar ? (ship_St.available ? "#a855f7" : "#94a3b8") : (ship_St.available ? "#f59e0b" : "#94a3b8"),
				tip_Title: nd.hub + " (1-Way Drop-Off)",
				tip_Sub: nd.note,
				tip_Status: ship_St.available ? ("✓ Available via " + ship_St.via + " · Click to open map") : ("⊘ " + ship_St.missing_Reason + " (click to preview map)"),
				clip_ID: "hm_Rad_Cap_Out_" + i,
				access_Keys: is_Planar ? ["guild_Airship", "guild_Airship_Farshifter", "guild_Airship_Navigator", "guild_Airship_Planescaller"] : ["guild_Airship", "guild_Airship_Farshifter", "guild_Airship_Navigator"]
			}));
		}

		// Inner Ring: 11 Airship Spire Towers with single flush bi-color Orange/Blue split lines (no arrowheads on 2-way spires!)
		// Plus a separate curved 1-way Blue arrow from Sharn → Airship representing Morgrave University's 1-way boarding tower!
		const s_Count = DDO_AIRSHIP_CAPTAIN_SPIRES.length;
		const s_Step = 360 / s_Count;
		for(let i = 0; i < s_Count; i++)
		{
			const nd = DDO_AIRSHIP_CAPTAIN_SPIRES[i];
			const deg = 90 + i * s_Step;
			const rad = deg * Math.PI / 180;
			const ux = Math.cos(rad);
			const uy = Math.sin(rad);
			const px_N = -uy;
			const py_N = ux;
			const nx = cx + inner_R * ux;
			const ny = cy + inner_R * uy;
			const is_Here = (!is_World_Layer && !on_Ship && (cur_Hub === nd.hub || (Array.isArray(nd.match_Hubs) && nd.match_Hubs.includes(cur_Hub))));
			const is_Nearby = (!is_World_Layer && !on_Ship && is_Morgrave && nd.hub === "Sharn");

			// Clear the center node's bottom label cleanly on the South (Marketplace) spoke
			const r0 = (i === 0) ? (center_R + 21) : (center_R + 1.8);
			const r1 = inner_R - inner_Node_R - 1.5;
			const half_Off = 0.92;

			// Single dark casing + flush Orange & Blue split halves (no arrowheads on two-way connections)
			const c0x = cx + ux * r0, c0y = cy + uy * r0;
			const c1x = cx + ux * r1, c1y = cy + uy * r1;
			spokes.push("<line class = \"hm_Radial_Split_Line_Casing\" x1 = \"" + c0x.toFixed(1) + "\" y1 = \"" + c0y.toFixed(1) + "\" x2 = \"" + c1x.toFixed(1) + "\" y2 = \"" + c1y.toFixed(1) + "\"/>");
			spokes.push("<line class = \"hm_Radial_Split_Half_Line is_Out\" x1 = \"" + (c0x + px_N * half_Off).toFixed(1) + "\" y1 = \"" + (c0y + py_N * half_Off).toFixed(1) + "\" x2 = \"" + (c1x + px_N * half_Off).toFixed(1) + "\" y2 = \"" + (c1y + py_N * half_Off).toFixed(1) + "\"/>");
			spokes.push("<line class = \"hm_Radial_Split_Half_Line is_In\" x1 = \"" + (c0x - px_N * half_Off).toFixed(1) + "\" y1 = \"" + (c0y - py_N * half_Off).toFixed(1) + "\" x2 = \"" + (c1x - px_N * half_Off).toFixed(1) + "\" y2 = \"" + (c1y - py_N * half_Off).toFixed(1) + "\"/>");

			// Sharn: straight-shot 1-way Blue arrow from Sharn → Center Airship, running strictly parallel to the dual line on the same blue (-px_N, -py_N) side with a crisp gap!
			if(nd.hub === "Sharn")
			{
				const par_Off = -6.8;
				const r_Node_Edge = inner_Node_R + 1.4;
				const r_Center_Edge = center_R + 5.2;
				const d_Node = Math.sqrt(Math.max(1, r_Node_Edge * r_Node_Edge - par_Off * par_Off));
				const d_Center = Math.sqrt(Math.max(1, r_Center_Edge * r_Center_Edge - par_Off * par_Off));
				const ms_X = cx + ux * (inner_R - d_Node) + px_N * par_Off;
				const ms_Y = cy + uy * (inner_R - d_Node) + py_N * par_Off;
				const me_X = cx + ux * d_Center + px_N * par_Off;
				const me_Y = cy + uy * d_Center + py_N * par_Off;
				const me_Line_X = me_X + ux * 3.8;
				const me_Line_Y = me_Y + uy * 3.8;
				const m_Path = "M " + ms_X.toFixed(1) + "," + ms_Y.toFixed(1) + " L " + me_Line_X.toFixed(1) + "," + me_Line_Y.toFixed(1);
				const m_Hit_Path = "M " + ms_X.toFixed(1) + "," + ms_Y.toFixed(1) + " L " + me_X.toFixed(1) + "," + me_Y.toFixed(1);
				spokes.push("<path class = \"hm_Radial_Flight_Casing\" d = \"" + m_Path + "\"/>");
				spokes.push("<path class = \"hm_Radial_Flight_Arc\" d = \"" + m_Path + "\" stroke = \"#38bdf8\"/>");
				spokes.push(render_Arrow_Head(me_X, me_Y, deg + 180.0, "#38bdf8", 0.96));
				spokes.push("<path class = \"hm_Radial_Morgrave_Hit\" d = \"" + m_Hit_Path + "\" onmouseenter = \"show_Hub_Map_Radial_Tooltip(event, 'Morgrave University (Upper) — 1-Way Airship Tower', 'Direct boarding-only Airship Access door in Upper Commons → Guild Airship', 'Captain returns to Sharn Clifftop Spire Tower')\" onmousemove = \"move_Hub_Map_Radial_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Radial_Tooltip()\"/>");
			}

			nodes_SVG.push(render_Circle_Medallion_Node({
				x: nx, y: ny, r: inner_Node_R,
				hub_Key: nd.hub,
				arrival_Key: "__Guild_Airship__",
				short_Lbl: nd.short,
				sprite_URL: get_Radial_Hub_Landmark_Sprite(nd.hub, nd.sprite_Key || ""),
				is_Here: is_Here,
				is_Nearby: is_Nearby,
				is_Dropoff: false,
				is_Locked: false,
				rim_Col: is_Here ? "#fbbf24" : (is_Nearby ? "#22d3ee" : "#38bdf8"),
				tip_Title: (nd.sprite_Key || nd.hub) + " — Airship Spire",
				tip_Sub: is_Here
					? ("Already at " + (nd.sprite_Key || nd.hub))
					: (nd.hub === "Sharn"
						? (is_Nearby ? "Nearby 2-Way Spire Tower (Sharn Clifftop) + Morgrave University 1-Way Boarding Tower" : "2-Way Spire Tower (Sharn Clifftop) + Morgrave University 1-Way Boarding Arrow")
						: "2-Way Guild Airship Spire Tower (Captain Built-In)"),
				tip_Status: is_Here ? "You are currently here" : ("Click to fly to " + (nd.sprite_Key || nd.hub)),
				clip_ID: "hm_Rad_Cap_In_" + i,
				access_Keys: ["guild_Airship"]
			}));
		}

		// Center Guild Airship medallion (smaller sleek medallion with "Board Airship" label below like other nodes; right-click for all Airship options!)
		const ship_Spr = get_Radial_Hub_Landmark_Sprite("__Guild_Airship__");
		defs.push("<clipPath id = \"hm_Rad_Ship_Center\"><circle cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + (center_R - 2) + "\"/></clipPath>");
		const center_Click = on_Ship
			? " onclick = \"event.stopPropagation(); close_Hub_Map_Radial_Selector()\""
			: " onclick = \"event.stopPropagation(); select_Hub_Map_Radial_Destination('__Guild_Airship__', '__Airship_Arrival__', 'Guild Airship')\"";
		const center_Tip_Title = on_Ship ? "Guild Airship Captain" : "Board Airship";
		const center_Tip_Sub = on_Ship ? "Choose any Spire Tower (inner) or Drop-Off (outer)" : "Open the Guild Airship deck & Cargo Hold map";
		nodes_SVG.push("<g class = \"hm_Radial_Center_Badge is_Airship" + (!on_Ship ? " is_Board_CTA" : "") + "\"" + center_Click
			+ " oncontextmenu = \"open_Radial_Center_Access_Menu(event, 'airship_captain')\""
			+ " onmouseenter = \"show_Hub_Map_Radial_Tooltip(event, '" + escape_HTML_Attribute(center_Tip_Title).replace(/'/g, "\\'") + "', '" + escape_HTML_Attribute(center_Tip_Sub).replace(/'/g, "\\'") + "', 'Right-click for all Airship access options')\""
			+ " onmousemove = \"move_Hub_Map_Radial_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Radial_Tooltip()\">"
			+ "<circle class = \"hm_Radial_Node_Glow\" cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + (center_R + 3.2) + "\" stroke = \"#f59e0b\"/>"
			+ "<circle cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + center_R + "\" fill = \"#0f172a\" stroke = \"#f59e0b\" stroke-width = \"2.4\"/>"
			+ (ship_Spr ? ("<image href = \"" + ship_Spr + "\" x = \"" + (cx - (center_R - 2)) + "\" y = \"" + (cy - (center_R - 2)) + "\" width = \"" + ((center_R - 2) * 2) + "\" height = \"" + ((center_R - 2) * 2) + "\" preserveAspectRatio = \"xMidYMid slice\" clip-path = \"url(#hm_Rad_Ship_Center)\"/>") : "")
			+ render_Multi_Label(cx, cy + center_R + 11.8, (!on_Ship ? "Board Airship" : "Captain"), "hm_Radial_Node_Label")
			+ "</g>");
	}
	else if(is_Spell_TP)
	{
		theme_Cls = "hm_Radial_Spell_TP";
		header_Title = "🔮 Spell Teleports Network (+ Stormreach D12)";
		legend_HTML = "<div class = \"hm_Radial_Legend_Bar\">"
			+ "<span class = \"hm_Radial_Legend_Item\"><i class = \"hm_Radial_Legend_Swatch\" style = \"background:#d8b4fe;\"></i>Teleport</span>"
			+ "<span class = \"hm_Radial_Legend_Item\"><i class = \"hm_Radial_Legend_Swatch\" style = \"background:linear-gradient(90deg,#c084fc,#7e22ce,#c084fc);\"></i>Twin Swirl = Greater Teleport</span>"
			+ "<span class = \"hm_Radial_Legend_Item\"><i class = \"hm_Radial_Legend_Swatch\" style = \"background:#e2e8f0;\"></i>Word of Recall</span>"
			+ "<span class = \"hm_Radial_Legend_Item\"><i class = \"hm_Radial_Legend_Swatch\" style = \"background:#22d3ee;\"></i>Stormreach D12</span>"
			+ "<span class = \"hm_Radial_Legend_Note\" title = \"Standard Teleport has a 3% mishap chance that drops you high in the Marketplace sky (Word of Recall, Greater Teleport &amp; Stormreach D12 have 0% mishap).\">⚠ Teleport: 3% Marketplace sky mishap · D12: 0%</span>"
			+ "</div>";
		const center_R = 25;
		const inner_R = 128;
		const inner_Node_R = 18.5;
		const outer_R = 216;
		const outer_Node_R = 20.5;

		const has_Std_TP = Boolean(eff_Access.teleport_Spell || eff_Access.dragonmark_Passage || eff_Access.royal_Guard_Mask || eff_Access.belt_Braided_Beards);
		const has_Greater_TP = Boolean(eff_Access.greater_Teleport);
		const has_WoR = Boolean(eff_Access.word_Of_Recall);
		const has_D12 = Boolean(eff_Access.marketplace_D12);
		const is_Method_Ready = (m) => (m === "teleport" ? has_Std_TP : (m === "greater_tp" ? has_Greater_TP : (m === "word_of_recall" ? has_WoR : (m === "d12" ? has_D12 : false))));
		const get_Method_Stroke = (m, ready) =>
		{
			if(!ready) { return "#94a3b8"; }
			if(m === "d12") { return "#22d3ee"; }
			if(m === "word_of_recall") { return "#e2e8f0"; }
			if(m === "greater_tp") { return "#7e22ce"; }
			return "#d8b4fe";
		};

		// Outer Ring: 3 standalone Greater-Teleport-only hubs on balanced diagonal corners (SW 135°, NW 225°, NE 315°)!
		for(let i = 0; i < DDO_SPELL_TELEPORT_OUTER_NODES.length; i++)
		{
			const nd = DDO_SPELL_TELEPORT_OUTER_NODES[i];
			const rad = nd.angle * Math.PI / 180;
			const gap_Rad = (nd.gap_Deg !== undefined ? nd.gap_Deg : nd.angle) * Math.PI / 180;
			const dep_Deg = (nd.dep_Deg !== undefined ? nd.dep_Deg : (nd.gap_Deg !== undefined ? nd.gap_Deg : nd.angle));
			const dep_Rad = dep_Deg * Math.PI / 180;
			const nx = cx + outer_R * Math.cos(rad);
			const ny = cy + outer_R * Math.sin(rad);
			const is_Here = (!is_World_Layer && cur_Hub === nd.hub);
			const tp_St = (typeof get_World_Atlas_Hub_TP_Status === "function") ? get_World_Atlas_Hub_TP_Status(nd.atlas_Key, eff_Access, raw_Access, false) : null;
			const any_Ready = nd.methods.some(is_Method_Ready);
			const has_Both = nd.methods.includes("teleport") && nd.methods.includes("greater_tp");

			const south_Diff = Math.abs((((dep_Deg - 90) % 360) + 540) % 360 - 180);
			const r_Dep = south_Diff < 28 ? (center_R + 24) : (center_R + 6);
			const p0x = cx + r_Dep * Math.cos(dep_Rad);
			const p0y = cy + r_Dep * Math.sin(dep_Rad);
			const wx = cx + (inner_R + 4) * Math.cos(gap_Rad);
			const wy = cy + (inner_R + 4) * Math.sin(gap_Rad);
			const r_Arr = outer_R - outer_Node_R - 4.5;
			const p3x = cx + r_Arr * Math.cos(rad);
			const p3y = cy + r_Arr * Math.sin(rad);
			const qx = 2 * wx - 0.5 * (p0x + p3x);
			const qy = 2 * wy - 0.5 * (p0y + p3y);

			if(nd.methods.includes("greater_tp"))
			{
				const g_Ready = has_Greater_TP;
				spokes.push(render_Swirling_Twin_Arrows(p0x, p0y, qx, qy, p3x, p3y, g_Ready ? "#c084fc" : "#94a3b8", g_Ready ? "#7e22ce" : "#64748b", !g_Ready, 3.6, 2.5));
			}
			if(nd.methods.includes("teleport"))
			{
				const off_Shift = has_Both ? 9.5 : 0;
				const perp_X = -Math.sin(gap_Rad) * off_Shift;
				const perp_Y = Math.cos(gap_Rad) * off_Shift;
				const tqx = qx + perp_X, tqy = qy + perp_Y;
				const tp_Arr_Deg = Math.atan2(p3y - tqy, p3x - tqx) * (180 / Math.PI);
				const t_Len = Math.max(1, Math.hypot(p3x - tqx, p3y - tqy));
				const end_X = p3x - ((p3x - tqx) / t_Len) * 3.8;
				const end_Y = p3y - ((p3y - tqy) / t_Len) * 3.8;
				const s_Col = get_Method_Stroke("teleport", has_Std_TP);
				const d_Path = "M " + p0x.toFixed(1) + "," + p0y.toFixed(1) + " Q " + tqx.toFixed(1) + "," + tqy.toFixed(1) + " " + end_X.toFixed(1) + "," + end_Y.toFixed(1);
				spokes.push("<path class = \"hm_Radial_Flight_Casing\" d = \"" + d_Path + "\"/>");
				spokes.push("<path class = \"hm_Radial_Flight_Arc\" d = \"" + d_Path + "\" stroke = \"" + s_Col + "\"" + (!has_Std_TP ? " stroke-dasharray = \"4 3\" opacity = \"0.68\"" : "") + "/>");
				spokes.push(render_Arrow_Head(p3x, p3y, tp_Arr_Deg, s_Col, 0.95));
			}

			const sp_Out_Keys = [];
			if(nd.methods.includes("greater_tp")) { sp_Out_Keys.push("greater_Teleport"); }
			if(nd.methods.includes("teleport")) { sp_Out_Keys.push("teleport_Spell", "royal_Guard_Mask", "belt_Braided_Beards", "dragonmark_Passage"); }
			const avail_Lbls = (tp_St && tp_St.available.length > 0) ? tp_St.available.map(e => e.short).join(", ") : "";
			nodes_SVG.push(render_Circle_Medallion_Node({
				x: nx, y: ny, r: outer_Node_R,
				hub_Key: nd.hub,
				arrival_Key: "__Teleport__",
				short_Lbl: nd.short,
				sprite_URL: get_Radial_Hub_Landmark_Sprite(nd.hub, nd.sprite_Key || ""),
				is_Here: is_Here,
				is_Nearby: false,
				is_Dropoff: false,
				is_Locked: !any_Ready,
				rim_Col: any_Ready ? ((nd.methods.includes("greater_tp") && has_Greater_TP) ? "#7e22ce" : "#d8b4fe") : "#94a3b8",
				tip_Title: nd.hub,
				tip_Sub: nd.note,
				tip_Status: any_Ready ? ("✓ Ready via " + (avail_Lbls || "Greater Teleport") + " · Click to open map") : "⊘ Unavailable (enable Greater Teleport or level up to L11+)",
				clip_ID: "hm_Rad_SpOut_" + i,
				access_Keys: sp_Out_Keys
			}));
		}

		// Outer Ring Cluster: Restless Isles (SE 45° gap between Portable Hole & Harbor → Foothold + Twilight Forge / Volcano's Mouth!)
		for(let ci = 0; ci < DDO_SPELL_TELEPORT_OUTER_CLUSTERS.length; ci++)
		{
			const cl = DDO_SPELL_TELEPORT_OUTER_CLUSTERS[ci];
			const g_Ready = has_Greater_TP;
			const col_Lt = g_Ready ? "#c084fc" : "#94a3b8";
			const col_Dk = g_Ready ? "#7e22ce" : "#64748b";
			const targets = Array.isArray(cl.targets) ? cl.targets : [];
			if(targets.length === 0) { continue; }
			const first_Rad = targets[0].angle * Math.PI / 180;
			const last_Rad = targets[targets.length - 1].angle * Math.PI / 180;
			const hx0 = cx + outer_R * Math.cos(first_Rad), hy0 = cy + outer_R * Math.sin(first_Rad);
			const hx1 = cx + outer_R * Math.cos(last_Rad),  hy1 = cy + outer_R * Math.sin(last_Rad);
			rings.push("<path class = \"hm_Radial_Cluster_Halo\" d = \"M " + hx0.toFixed(1) + "," + hy0.toFixed(1) + " A " + outer_R + "," + outer_R + " 0 0 1 " + hx1.toFixed(1) + "," + hy1.toFixed(1) + "\" stroke = \"" + col_Dk + "\"/>");

			const mid_Rad = cl.trunk_Angle * Math.PI / 180;
			const tux = Math.cos(mid_Rad), tuy = Math.sin(mid_Rad);
			const t0x = cx + (center_R + 6) * tux, t0y = cy + (center_R + 6) * tuy;
			const jx = cx + cl.split_R * tux, jy = cy + cl.split_R * tuy;
			const qmx = (t0x + jx) * 0.5, qmy = (t0y + jy) * 0.5;
			spokes.push(render_Swirling_Twin_Arrows(t0x, t0y, qmx, qmy, jx, jy, col_Lt, col_Dk, !g_Ready, 3.2, 2.0));

			const qx_B = jx + 22.0 * tux, qy_B = jy + 22.0 * tuy;
			for(let ti = 0; ti < targets.length; ti++)
			{
				const nd = targets[ti];
				const rad = nd.angle * Math.PI / 180;
				const nx = cx + outer_R * Math.cos(rad);
				const ny = cy + outer_R * Math.sin(rad);
				const vdx = nx - qx_B, vdy = ny - qy_B;
				const vlen = Math.max(1, Math.hypot(vdx, vdy));
				const tip_X = nx - (vdx / vlen) * (outer_Node_R + 4.5);
				const tip_Y = ny - (vdy / vlen) * (outer_Node_R + 4.5);
				spokes.push(render_Swirling_Twin_Arrows(jx, jy, qx_B, qy_B, tip_X, tip_Y, col_Lt, col_Dk, !g_Ready, 2.5, 1.1));

				const is_Here = (!is_World_Layer && cur_Hub === nd.hub);
				nodes_SVG.push(render_Circle_Medallion_Node({
					x: nx, y: ny, r: outer_Node_R - 1.0,
					hub_Key: nd.hub,
					arrival_Key: "__Teleport__",
					short_Lbl: nd.short,
					sprite_URL: get_Radial_Hub_Landmark_Sprite(nd.hub, nd.sprite_Key || ""),
					is_Here: is_Here,
					is_Nearby: false,
					is_Dropoff: false,
					is_Locked: !g_Ready,
					rim_Col: g_Ready ? "#7e22ce" : "#94a3b8",
					tip_Title: nd.hub,
					tip_Sub: nd.note,
					tip_Status: g_Ready ? "✓ Ready via Greater Teleport (Self or Party) · Click to open map" : "⊘ Unavailable (enable Greater Teleport or level up to L11+)",
					clip_ID: "hm_Rad_SpCl_" + ci + "_" + ti,
					access_Keys: [cl.access_Key]
				}));
			}
			spokes.push("<circle class = \"hm_Radial_Cluster_Junction\" cx = \"" + jx.toFixed(1) + "\" cy = \"" + jy.toFixed(1) + "\" r = \"3.6\" fill = \"" + col_Dk + "\"/>");
		}

		// Inner Ring: 12 Stormreach & Core Hubs (30° steps starting at South 90°)
		const s_Cnt = DDO_SPELL_TELEPORT_INNER_NODES.length;
		const s_Step = 360 / s_Cnt;
		for(let i = 0; i < s_Cnt; i++)
		{
			const nd = DDO_SPELL_TELEPORT_INNER_NODES[i];
			const deg = 90 + i * s_Step;
			const rad = deg * Math.PI / 180;
			const ux = Math.cos(rad), uy = Math.sin(rad);
			const px_N = -uy, py_N = ux;
			const nx = cx + inner_R * ux, ny = cy + inner_R * uy;
			const is_Here = (!is_World_Layer && cur_Hub === nd.hub);
			const any_Ready = nd.methods.some(is_Method_Ready);
			const r0 = (i === 0) ? (center_R + 28) : (center_R + 6);
			const r1 = inner_R - inner_Node_R - 4.5;

			if(nd.methods.includes("greater_tp"))
			{
				const p0x = cx + ux * r0, p0y = cy + uy * r0;
				const p3x = cx + ux * r1, p3y = cy + uy * r1;
				const qx = (p0x + p3x) * 0.5, qy = (p0y + p3y) * 0.5;
				spokes.push(render_Swirling_Twin_Arrows(p0x, p0y, qx, qy, p3x, p3y, has_Greater_TP ? "#c084fc" : "#94a3b8", has_Greater_TP ? "#7e22ce" : "#64748b", !has_Greater_TP, 3.0, 1.75));
			}
			else if(nd.methods.length === 2)
			{
				const sep = 2.8;
				for(let mi = 0; mi < 2; mi++)
				{
					const m = nd.methods[mi];
					const ready = is_Method_Ready(m);
					const col = get_Method_Stroke(m, ready);
					const side = mi === 0 ? -sep : sep;
					const x0 = cx + ux * r0 + px_N * side, y0 = cy + uy * r0 + py_N * side;
					const x1 = cx + ux * (r1 - 3.6) + px_N * side, y1 = cy + uy * (r1 - 3.6) + py_N * side;
					const tipX = cx + ux * r1 + px_N * side, tipY = cy + uy * r1 + py_N * side;
					spokes.push("<line class = \"hm_Radial_Spire_Line\" x1 = \"" + x0.toFixed(1) + "\" y1 = \"" + y0.toFixed(1) + "\" x2 = \"" + x1.toFixed(1) + "\" y2 = \"" + y1.toFixed(1) + "\" stroke = \"" + col + "\"" + (!ready ? " stroke-dasharray = \"3 2.5\" opacity = \"0.62\"" : "") + "/>");
					spokes.push(render_Arrow_Head(tipX, tipY, deg, col, 0.85));
				}
			}
			else
			{
				const m = nd.methods[0];
				const ready = is_Method_Ready(m);
				const col = get_Method_Stroke(m, ready);
				const x0 = cx + ux * r0, y0 = cy + uy * r0;
				const x1 = cx + ux * (r1 - 3.6), y1 = cy + uy * (r1 - 3.6);
				const tipX = cx + ux * r1, tipY = cy + uy * r1;
				spokes.push("<line class = \"hm_Radial_Spire_Line\" x1 = \"" + x0.toFixed(1) + "\" y1 = \"" + y0.toFixed(1) + "\" x2 = \"" + x1.toFixed(1) + "\" y2 = \"" + y1.toFixed(1) + "\" stroke = \"" + col + "\"" + (!ready ? " stroke-dasharray = \"3 2.5\" opacity = \"0.62\"" : "") + "/>");
				spokes.push(render_Arrow_Head(tipX, tipY, deg, col, 0.90));
			}

			const sp_In_Keys = [];
			if(nd.methods.includes("teleport")) { sp_In_Keys.push("teleport_Spell", "royal_Guard_Mask", "belt_Braided_Beards", "dragonmark_Passage"); }
			if(nd.methods.includes("greater_tp")) { sp_In_Keys.push("greater_Teleport"); }
			if(nd.methods.includes("word_of_recall")) { sp_In_Keys.push("word_Of_Recall"); }
			if(nd.methods.includes("d12")) { sp_In_Keys.push("marketplace_D12"); }

			if(nd.is_Deneith_Split)
			{
				// House Deneith Split Medallion: Top half = Teleport (Dragontooth Arms, purple), Bottom half = Word of Recall (Temple of the Sovereign Host, silver)
				// Right-click chooses default & toggles ownership (with automatic fallback if default unavailable)!
				const r = inner_Node_R + 1.5;
				const spr_D = get_Radial_Hub_Landmark_Sprite("House Deneith");
				const def_D = get_House_Deneith_Spell_Default();
				const eff_D = resolve_House_Deneith_Effective_Spell_Arrival(eff_Access);
				const safe_Keys_D = escape_HTML_Attribute(sp_In_Keys.join(",")).replace(/'/g, "\\'");
				defs.push("<clipPath id = \"hm_Rad_Den_Top\"><rect x = \"" + (nx - r).toFixed(1) + "\" y = \"" + (ny - r).toFixed(1) + "\" width = \"" + (r * 2).toFixed(1) + "\" height = \"" + r.toFixed(1) + "\"/></clipPath>");
				defs.push("<clipPath id = \"hm_Rad_Den_Bot\"><rect x = \"" + (nx - r).toFixed(1) + "\" y = \"" + ny.toFixed(1) + "\" width = \"" + (r * 2).toFixed(1) + "\" height = \"" + r.toFixed(1) + "\"/></clipPath>");
				defs.push("<clipPath id = \"hm_Rad_Den_Circ\"><circle cx = \"" + nx.toFixed(1) + "\" cy = \"" + ny.toFixed(1) + "\" r = \"" + (r - 1.8).toFixed(1) + "\"/></clipPath>");

				let g = "<g class = \"hm_Radial_Split_Group" + (!any_Ready ? " is_Locked" : "") + "\" oncontextmenu = \"open_Radial_Node_Access_Menu(event, 'House Deneith (Spell / Word of Recall)', '" + safe_Keys_D + "')\">";
				g += "<circle class = \"hm_Radial_Node_Glow\" cx = \"" + nx.toFixed(1) + "\" cy = \"" + ny.toFixed(1) + "\" r = \"" + (r + 3.2).toFixed(1) + "\" stroke = \"" + (eff_D.available ? (eff_D.method === "word_of_recall" ? "#e2e8f0" : "#d8b4fe") : "#94a3b8") + "\"/>";
				g += "<circle class = \"hm_Radial_Node_BG\" cx = \"" + nx.toFixed(1) + "\" cy = \"" + ny.toFixed(1) + "\" r = \"" + r.toFixed(1) + "\" stroke = \"" + (any_Ready ? "#d8b4fe" : "#94a3b8") + "\"/>";

				// Top half: Teleport (Dragontooth Arms)
				const tp_Def_Star = (def_D === "teleport") ? "★" : "";
				const tp_Tip_S = has_Std_TP
					? ("✓ Teleport Ready" + (def_D === "teleport" ? " (Default)" : "") + " · Click to open at Dragontooth Arms · Right-click to set default")
					: "⊘ Teleport unavailable · Right-click to toggle or change default";
				g += "<g class = \"hm_Radial_Split_Half\" clip-path = \"url(#hm_Rad_Den_Circ)\" opacity = \"" + (has_Std_TP ? "1" : "0.52") + "\" onclick = \"event.stopPropagation(); select_Hub_Map_Radial_Destination('House Deneith', '__Teleport__', 'House Deneith — Dragontooth Arms')\""
					+ " onmouseenter = \"show_Hub_Map_Radial_Tooltip(event, 'House Deneith — Teleport (Dragontooth Arms)', 'Standard Teleport (3% Marketplace sky mishap)', '" + escape_HTML_Attribute(tp_Tip_S).replace(/'/g, "\\'") + "')\""
					+ " onmousemove = \"move_Hub_Map_Radial_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Radial_Tooltip()\">"
					+ "<g clip-path = \"url(#hm_Rad_Den_Top)\">"
					+ (spr_D ? ("<image href = \"" + spr_D + "\" x = \"" + (nx - r).toFixed(1) + "\" y = \"" + (ny - r).toFixed(1) + "\" width = \"" + (r * 2).toFixed(1) + "\" height = \"" + (r * 2).toFixed(1) + "\" preserveAspectRatio = \"xMidYMid slice\"/>") : "")
					+ "<rect x = \"" + (nx - r).toFixed(1) + "\" y = \"" + (ny - r).toFixed(1) + "\" width = \"" + (r * 2).toFixed(1) + "\" height = \"" + r.toFixed(1) + "\" fill = \"rgba(168,85,247,0.28)\"/>"
					+ "<rect class = \"hm_Radial_Half_Hover\" x = \"" + (nx - r).toFixed(1) + "\" y = \"" + (ny - r).toFixed(1) + "\" width = \"" + (r * 2).toFixed(1) + "\" height = \"" + r.toFixed(1) + "\"/>"
					+ "<rect class = \"hm_Radial_Split_Pill_Bg\" x = \"" + (nx - 16).toFixed(1) + "\" y = \"" + (ny - 14.5).toFixed(1) + "\" width = \"32\" height = \"11.5\" rx = \"5.5\" pointer-events = \"none\"/>"
					+ "<text class = \"hm_Radial_Split_Micro\" x = \"" + nx.toFixed(1) + "\" y = \"" + (ny - 6.2).toFixed(1) + "\" text-anchor = \"middle\" pointer-events = \"none\">" + tp_Def_Star + "TP</text>"
					+ "</g></g>";

				// Bottom half: Word of Recall (Temple of the Sovereign Host)
				const wor_Def_Star = (def_D === "word_of_recall") ? "★" : "";
				const wor_Tip_S = has_WoR
					? ("✓ Word of Recall Ready" + (def_D === "word_of_recall" ? " (Default)" : "") + " · Click to open at Temple of the Sovereign Host · Right-click to set default")
					: "⊘ Word of Recall unavailable (auto-falls back to Teleport if enabled) · Right-click to toggle";
				g += "<g class = \"hm_Radial_Split_Half\" clip-path = \"url(#hm_Rad_Den_Circ)\" opacity = \"" + (has_WoR ? "1" : "0.52") + "\" onclick = \"event.stopPropagation(); select_Hub_Map_Radial_Destination('House Deneith', '__Word_Of_Recall__', 'House Deneith — Temple of the Sovereign Host')\""
					+ " onmouseenter = \"show_Hub_Map_Radial_Tooltip(event, 'House Deneith — Word of Recall (Sovereign Host)', 'Temple of the Sovereign Host (0% mishap · L11+ Divine / Scroll)', '" + escape_HTML_Attribute(wor_Tip_S).replace(/'/g, "\\'") + "')\""
					+ " onmousemove = \"move_Hub_Map_Radial_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Radial_Tooltip()\">"
					+ "<g clip-path = \"url(#hm_Rad_Den_Bot)\">"
					+ (spr_D ? ("<image href = \"" + spr_D + "\" x = \"" + (nx - r).toFixed(1) + "\" y = \"" + (ny - r).toFixed(1) + "\" width = \"" + (r * 2).toFixed(1) + "\" height = \"" + (r * 2).toFixed(1) + "\" preserveAspectRatio = \"xMidYMid slice\"/>") : "")
					+ "<rect x = \"" + (nx - r).toFixed(1) + "\" y = \"" + ny.toFixed(1) + "\" width = \"" + (r * 2).toFixed(1) + "\" height = \"" + r.toFixed(1) + "\" fill = \"rgba(226,232,240,0.28)\"/>"
					+ "<rect class = \"hm_Radial_Half_Hover\" x = \"" + (nx - r).toFixed(1) + "\" y = \"" + ny.toFixed(1) + "\" width = \"" + (r * 2).toFixed(1) + "\" height = \"" + r.toFixed(1) + "\"/>"
					+ "<rect class = \"hm_Radial_Split_Pill_Bg\" x = \"" + (nx - 19).toFixed(1) + "\" y = \"" + (ny + 2.6).toFixed(1) + "\" width = \"38\" height = \"11.5\" rx = \"5.5\" pointer-events = \"none\"/>"
					+ "<text class = \"hm_Radial_Split_Micro\" x = \"" + nx.toFixed(1) + "\" y = \"" + (ny + 10.8).toFixed(1) + "\" text-anchor = \"middle\" pointer-events = \"none\">" + wor_Def_Star + "Recall</text>"
					+ "</g></g>";

				g += "<line x1 = \"" + (nx - r + 1.5).toFixed(1) + "\" y1 = \"" + ny.toFixed(1) + "\" x2 = \"" + (nx + r - 1.5).toFixed(1) + "\" y2 = \"" + ny.toFixed(1) + "\" stroke = \"#e2e8f0\" stroke-width = \"1.8\" pointer-events = \"none\"/>";
				g += "<circle cx = \"" + nx.toFixed(1) + "\" cy = \"" + ny.toFixed(1) + "\" r = \"" + r.toFixed(1) + "\" fill = \"none\" stroke = \"" + (any_Ready ? "#d8b4fe" : "#94a3b8") + "\" stroke-width = \"2.2\" pointer-events = \"none\"/>";
				g += render_Multi_Label(nx, ny - r - 15.5, "House\nDeneith", "hm_Radial_Node_Label");
				g += "</g>";
				nodes_SVG.push(g);
			}
			else
			{
				const primary_Rim = (nd.hub === "Marketplace" && has_D12 && !has_Std_TP) ? "#22d3ee"
					: ((nd.hub === "House Deneith" && has_WoR && !has_Std_TP) ? "#e2e8f0"
					: (any_Ready ? "#d8b4fe" : "#94a3b8"));
				const ready_List = nd.methods.filter(is_Method_Ready).map(m => m === "d12" ? "D12" : (m === "word_of_recall" ? "Word of Recall" : (m === "greater_tp" ? "Greater Teleport" : "Teleport")));
				nodes_SVG.push(render_Circle_Medallion_Node({
					x: nx, y: ny, r: inner_Node_R,
					hub_Key: nd.hub,
					arrival_Key: "__Teleport__",
					short_Lbl: nd.short,
					sprite_URL: get_Radial_Hub_Landmark_Sprite(nd.hub),
					is_Here: is_Here,
					is_Nearby: false,
					is_Dropoff: false,
					is_Locked: !any_Ready,
					rim_Col: is_Here ? "#f3e8ff" : primary_Rim,
					tip_Title: nd.hub,
					tip_Sub: nd.note,
					tip_Status: any_Ready ? ("✓ Ready via " + ready_List.join(" / ") + " · Click to open map") : "⊘ Unavailable (enable Teleport / D12 / Word of Recall in Travel Access)",
					clip_ID: "hm_Rad_SpIn_" + i,
					access_Keys: sp_In_Keys
				}));
			}
		}

		// Center Spell Teleports Medallion (matching Airship center medallion style; right-click for all Spell TP options!)
		defs.push("<clipPath id = \"hm_Rad_Spell_Center\"><circle cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + (center_R - 2) + "\"/></clipPath>");
		nodes_SVG.push("<g class = \"hm_Radial_Center_Badge\" onclick = \"event.stopPropagation(); close_Hub_Map_Radial_Selector()\" oncontextmenu = \"open_Radial_Center_Access_Menu(event, 'teleport_spells')\""
			+ " onmouseenter = \"show_Hub_Map_Radial_Tooltip(event, 'Spell Teleports', 'Teleport (3% Marketplace sky mishap), Greater Teleport, Word of Recall & Stormreach D12 (0% mishap)', 'Right-click for all spell teleport options · Click to close')\""
			+ " onmousemove = \"move_Hub_Map_Radial_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Radial_Tooltip()\">"
			+ "<circle class = \"hm_Radial_Node_Glow\" cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + (center_R + 3.2) + "\" stroke = \"#a855f7\"/>"
			+ "<circle cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + center_R + "\" fill = \"#0f172a\" stroke = \"#a855f7\" stroke-width = \"2.4\"/>"
			+ "<image href = \"Images/AtlasLandmarks/spell_teleports.png\" x = \"" + (cx - (center_R - 2)) + "\" y = \"" + (cy - (center_R - 2)) + "\" width = \"" + ((center_R - 2) * 2) + "\" height = \"" + ((center_R - 2) * 2) + "\" preserveAspectRatio = \"xMidYMid slice\" clip-path = \"url(#hm_Rad_Spell_Center)\"/>"
			+ render_Multi_Label(cx, cy + center_R + 11.4, "Spell\nTeleports", "hm_Radial_Node_Label")
			+ "</g>");
	}
	else if(is_Item_TP)
	{
		theme_Cls = "hm_Radial_Item_TP";
		header_Title = "✨ Other Teleports Network";
		legend_HTML = "<div class = \"hm_Radial_Legend_Bar\">"
			+ "<span class = \"hm_Radial_Legend_Item\"><i class = \"hm_Radial_Legend_Swatch\" style = \"background:#f472b6;\"></i>Expansion Items (Split = Multi-Dest)</span>"
			+ "<span class = \"hm_Radial_Legend_Item\"><i class = \"hm_Radial_Legend_Swatch\" style = \"background:#22c55e;\"></i>Hall of Heroes Passport (Char Select)</span>"
			+ "<span class = \"hm_Radial_Legend_Item\"><i class = \"hm_Radial_Legend_Swatch\" style = \"background:#22d3ee;\"></i>D12 &amp; Eveningstar Key</span>"
			+ "<span class = \"hm_Radial_Legend_Item\"><i class = \"hm_Radial_Legend_Swatch\" style = \"background:#f59e0b;\"></i>Airship Beacon</span>"
			+ "</div>";
		const center_R = 25;
		const ring_R = 204;
		const node_R = 19.0;

		// 1. Multi-Destination Expansion Clusters: single trunk arrow from center → crisp split junction → smooth branches into every node in the cluster!
		for(let ci = 0; ci < DDO_ITEM_TELEPORT_RING_CLUSTERS.length; ci++)
		{
			const cl = DDO_ITEM_TELEPORT_RING_CLUSTERS[ci];
			const ready = Boolean(eff_Access[cl.access_Key]);
			const col = ready ? cl.color : "#94a3b8";
			const dash_Attr = !ready ? " stroke-dasharray = \"4 3\" opacity = \"0.65\"" : "";
			const targets = Array.isArray(cl.targets) ? cl.targets : [];
			if(targets.length === 0) { continue; }

			// Subtle translucent rounded arc halo grouping the clustered medallions together
			const first_Rad = targets[0].angle * Math.PI / 180;
			const last_Rad = targets[targets.length - 1].angle * Math.PI / 180;
			const hx0 = cx + ring_R * Math.cos(first_Rad), hy0 = cy + ring_R * Math.sin(first_Rad);
			const hx1 = cx + ring_R * Math.cos(last_Rad),  hy1 = cy + ring_R * Math.sin(last_Rad);
			rings.push("<path class = \"hm_Radial_Cluster_Halo\" d = \"M " + hx0.toFixed(1) + "," + hy0.toFixed(1) + " A " + ring_R + "," + ring_R + " 0 0 1 " + hx1.toFixed(1) + "," + hy1.toFixed(1) + "\" stroke = \"" + col + "\"/>");

			// Single trunk shaft from center to split junction
			const mid_Rad = cl.trunk_Angle * Math.PI / 180;
			const tux = Math.cos(mid_Rad), tuy = Math.sin(mid_Rad);
			const r_Dep = center_R + 6;
			const t0x = cx + r_Dep * tux, t0y = cy + r_Dep * tuy;
			const jx = cx + cl.split_R * tux, jy = cy + cl.split_R * tuy;
			const trunk_D = "M " + t0x.toFixed(1) + "," + t0y.toFixed(1) + " L " + jx.toFixed(1) + "," + jy.toFixed(1);
			spokes.push("<path class = \"hm_Radial_Flight_Casing\" d = \"" + trunk_D + "\"/>");
			spokes.push("<path class = \"hm_Radial_Flight_Arc\" d = \"" + trunk_D + "\" stroke = \"" + col + "\"" + dash_Attr + "/>");

			const safe_CL = escape_HTML_Attribute(cl.label).replace(/'/g, "\\'");
			const safe_CN = escape_HTML_Attribute(cl.note).replace(/'/g, "\\'");
			const safe_CS = escape_HTML_Attribute(ready ? "✓ Owned & ready · Click any destination medallion" : "⊘ Not enabled in Travel Access").replace(/'/g, "\\'");
			spokes.push("<path class = \"hm_Radial_Cluster_Hit\" d = \"" + trunk_D + "\" onmouseenter = \"show_Hub_Map_Radial_Tooltip(event, '" + safe_CL + "', '" + safe_CN + "', '" + safe_CS + "')\" onmousemove = \"move_Hub_Map_Radial_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Radial_Tooltip()\"/>");

			// Split branches fanning smoothly out of the single trunk tangent directly into each target medallion rim
			const qx = jx + 30.0 * tux;
			const qy = jy + 30.0 * tuy;
			for(let ti = 0; ti < targets.length; ti++)
			{
				const nd = targets[ti];
				const rad = nd.angle * Math.PI / 180;
				const nx = cx + ring_R * Math.cos(rad);
				const ny = cy + ring_R * Math.sin(rad);
				const is_Center_Branch = Math.abs(nd.angle - cl.trunk_Angle) < 0.8;

				let b_Path = "";
				let tip_X = 0, tip_Y = 0, arr_Deg = nd.angle;
				if(is_Center_Branch)
				{
					const r_Arr = ring_R - node_R - 4.5;
					tip_X = cx + r_Arr * Math.cos(rad);
					tip_Y = cy + r_Arr * Math.sin(rad);
					const end_X = tip_X - Math.cos(rad) * 3.8;
					const end_Y = tip_Y - Math.sin(rad) * 3.8;
					b_Path = "M " + jx.toFixed(1) + "," + jy.toFixed(1) + " L " + end_X.toFixed(1) + "," + end_Y.toFixed(1);
					arr_Deg = nd.angle;
				}
				else
				{
					const vdx = nx - qx, vdy = ny - qy;
					const vlen = Math.max(1, Math.hypot(vdx, vdy));
					const ux_End = vdx / vlen, uy_End = vdy / vlen;
					tip_X = nx - ux_End * (node_R + 4.5);
					tip_Y = ny - uy_End * (node_R + 4.5);
					const end_X = tip_X - ux_End * 3.8;
					const end_Y = tip_Y - uy_End * 3.8;
					arr_Deg = Math.atan2(uy_End, ux_End) * (180 / Math.PI);
					b_Path = "M " + jx.toFixed(1) + "," + jy.toFixed(1) + " Q " + qx.toFixed(1) + "," + qy.toFixed(1) + " " + end_X.toFixed(1) + "," + end_Y.toFixed(1);
				}

				spokes.push("<path class = \"hm_Radial_Flight_Casing\" d = \"" + b_Path + "\"/>");
				spokes.push("<path class = \"hm_Radial_Flight_Arc\" d = \"" + b_Path + "\" stroke = \"" + col + "\"" + dash_Attr + "/>");
				spokes.push(render_Arrow_Head(tip_X, tip_Y, arr_Deg, col, 0.94));

				const is_Here = (!is_World_Layer && cur_Hub === nd.hub);
				nodes_SVG.push(render_Circle_Medallion_Node({
					x: nx, y: ny, r: node_R,
					hub_Key: nd.hub,
					arrival_Key: "__Teleport__",
					short_Lbl: nd.short,
					sprite_URL: get_Radial_Hub_Landmark_Sprite(nd.hub),
					is_Here: is_Here,
					is_Nearby: false,
					is_Dropoff: false,
					is_Locked: !ready,
					rim_Col: col,
					tip_Title: nd.hub,
					tip_Sub: nd.note,
					tip_Status: ready ? "✓ Owned & ready · Click to open map" : "⊘ Not enabled in Travel Access (click to preview map)",
					clip_ID: "hm_Rad_ItCl_" + ci + "_" + ti,
					access_Keys: [cl.access_Key]
				}));
			}

			// Crisp split junction bead sitting cleanly on top of the fork point
			spokes.push("<circle class = \"hm_Radial_Cluster_Junction\" cx = \"" + jx.toFixed(1) + "\" cy = \"" + jy.toFixed(1) + "\" r = \"3.4\" fill = \"" + col + "\"/>");
		}

		// 2. Standalone & Dual-Method Single-Ring Destinations (clean straight radial arrows with zero inner-node obstructions!)
		for(let i = 0; i < DDO_ITEM_TELEPORT_RING_SINGLES.length; i++)
		{
			const nd = DDO_ITEM_TELEPORT_RING_SINGLES[i];
			const rad = nd.angle * Math.PI / 180;
			const ux = Math.cos(rad), uy = Math.sin(rad);
			const px_N = -uy, py_N = ux;
			const nx = cx + ring_R * ux, ny = cy + ring_R * uy;
			const methods = Array.isArray(nd.methods) ? nd.methods : [];
			const ready_Methods = methods.filter(m => Boolean(eff_Access[m.access_Key]));
			const any_Ready = ready_Methods.length > 0;
			const south_Diff = Math.abs((((nd.angle - 90) % 360) + 540) % 360 - 180);
			const r0 = (south_Diff < 24) ? (center_R + 30) : (center_R + 6);
			const r1 = ring_R - node_R - 4.5;

			if(methods.length === 2)
			{
				const sep = 3.2;
				for(let mi = 0; mi < 2; mi++)
				{
					const m = methods[mi];
					const m_Ready = Boolean(eff_Access[m.access_Key]);
					const col = m_Ready ? m.color : "#94a3b8";
					const side = mi === 0 ? -sep : sep;
					const x0 = cx + ux * r0 + px_N * side, y0 = cy + uy * r0 + py_N * side;
					const x1 = cx + ux * (r1 - 3.8) + px_N * side, y1 = cy + uy * (r1 - 3.8) + py_N * side;
					const tipX = cx + ux * r1 + px_N * side, tipY = cy + uy * r1 + py_N * side;
					const ln_D = "M " + x0.toFixed(1) + "," + y0.toFixed(1) + " L " + x1.toFixed(1) + "," + y1.toFixed(1);
					spokes.push("<path class = \"hm_Radial_Flight_Casing\" d = \"" + ln_D + "\"/>");
					spokes.push("<path class = \"hm_Radial_Flight_Arc\" d = \"" + ln_D + "\" stroke = \"" + col + "\"" + (!m_Ready ? " stroke-dasharray = \"4 3\" opacity = \"0.65\"" : "") + "/>");
					spokes.push(render_Arrow_Head(tipX, tipY, nd.angle, col, 0.90));
				}
			}
			else if(methods.length === 1)
			{
				const m = methods[0];
				const m_Ready = Boolean(eff_Access[m.access_Key]);
				const col = m_Ready ? m.color : "#94a3b8";
				const x0 = cx + ux * r0, y0 = cy + uy * r0;
				const x1 = cx + ux * (r1 - 3.8), y1 = cy + uy * (r1 - 3.8);
				const tipX = cx + ux * r1, tipY = cy + uy * r1;
				const ln_D = "M " + x0.toFixed(1) + "," + y0.toFixed(1) + " L " + x1.toFixed(1) + "," + y1.toFixed(1);
				spokes.push("<path class = \"hm_Radial_Flight_Casing\" d = \"" + ln_D + "\"/>");
				spokes.push("<path class = \"hm_Radial_Flight_Arc\" d = \"" + ln_D + "\" stroke = \"" + col + "\"" + (!m_Ready ? " stroke-dasharray = \"4 3\" opacity = \"0.65\"" : "") + "/>");
				spokes.push(render_Arrow_Head(tipX, tipY, nd.angle, col, 0.95));
			}

			const is_Here = (!is_World_Layer && cur_Hub === nd.hub);
			const is_Nearby = (!is_World_Layer && !is_Here && Array.isArray(nd.nearby_Hubs) && nd.nearby_Hubs.includes(cur_Hub));
			const rim_Col = any_Ready ? ready_Methods[0].color : "#94a3b8";
			const tip_Status = any_Ready
				? ("✓ Ready via " + ready_Methods.map(m => m.label).join(" & ") + " · Click to open map")
				: "⊘ Not enabled in Travel Access (click to preview map)";
			nodes_SVG.push(render_Circle_Medallion_Node({
				x: nx, y: ny, r: node_R,
				hub_Key: nd.hub,
				arrival_Key: nd.arrival_Key || "__Teleport__",
				short_Lbl: nd.short,
				sprite_URL: get_Radial_Hub_Landmark_Sprite(nd.hub),
				is_Here: is_Here,
				is_Nearby: is_Nearby,
				is_Dropoff: false,
				is_Locked: !any_Ready,
				rim_Col: rim_Col,
				tip_Title: nd.hub === "__Guild_Airship__" ? "Guild Airship (Beacon)" : nd.hub,
				tip_Sub: nd.note,
				tip_Status: tip_Status,
				clip_ID: "hm_Rad_ItSg_" + i,
				access_Keys: methods.map(m => m.access_Key)
			}));
		}

		// Center Other Teleports Medallion (matching Airship center medallion style; right-click for all item/passport options!)
		defs.push("<clipPath id = \"hm_Rad_Item_Center\"><circle cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + (center_R - 2) + "\"/></clipPath>");
		nodes_SVG.push("<g class = \"hm_Radial_Center_Badge\" onclick = \"event.stopPropagation(); close_Hub_Map_Radial_Selector()\" oncontextmenu = \"open_Radial_Center_Access_Menu(event, 'teleport_items')\""
			+ " onmouseenter = \"show_Hub_Map_Radial_Tooltip(event, 'Other Teleports', 'Expansion teleport items, Hall of Heroes Passport, Keys & Airship Beacon', 'Right-click for all item & passport options · Click to close')\""
			+ " onmousemove = \"move_Hub_Map_Radial_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Radial_Tooltip()\">"
			+ "<circle class = \"hm_Radial_Node_Glow\" cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + (center_R + 3.2) + "\" stroke = \"#ec4899\"/>"
			+ "<circle cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + center_R + "\" fill = \"#0f172a\" stroke = \"#ec4899\" stroke-width = \"2.4\"/>"
			+ "<image href = \"Images/AtlasLandmarks/other_teleports.png\" x = \"" + (cx - (center_R - 2)) + "\" y = \"" + (cy - (center_R - 2)) + "\" width = \"" + ((center_R - 2) * 2) + "\" height = \"" + ((center_R - 2) * 2) + "\" preserveAspectRatio = \"xMidYMid slice\" clip-path = \"url(#hm_Rad_Item_Center)\"/>"
			+ render_Multi_Label(cx, cy + center_R + 11.4, "Other\nTeleports", "hm_Radial_Node_Label")
			+ "</g>");
	}
	else
	{
		// Cargo Hold Navigator (Single Ring of 7 Outer Drop-Offs — no dotted circle, smooth solid curved flight arrows; purple for Amrath!)
		theme_Cls = "hm_Radial_Airship";
		header_Title = "🧭 Cargo Hold Navigator — One-way Destinations";
		const center_R = 26;
		const nav_R = 148;
		const nav_Node_R = 26;
		rings.push("<text class = \"hm_Radial_Ring_Caption is_Outer\" x = \"" + cx + "\" y = \"18\" text-anchor = \"middle\" pointer-events = \"none\">Outer Ring: Farshifter / Navigator One-way Destinations</text>");

		for(let i = 0; i < DDO_AIRSHIP_NAVIGATOR_DROPOFFS.length; i++)
		{
			const nd = DDO_AIRSHIP_NAVIGATOR_DROPOFFS[i];
			const rad = nd.angle * Math.PI / 180;
			const bow_Rad = (nd.angle + 15.0) * Math.PI / 180;
			const nx = cx + nav_R * Math.cos(rad);
			const ny = cy + nav_R * Math.sin(rad);
			const is_Planar = (nd.req === "planar");
			const ship_St = (typeof get_World_Atlas_Airship_Member_Status === "function")
				? get_World_Atlas_Airship_Member_Status({ role: "dropoff", req: nd.req || "dropoff" }, eff_Access)
				: { available: true, via: "Navigator / Farshifter", missing_Reason: "" };

			const p0x = cx + (center_R + 5) * Math.cos(bow_Rad);
			const p0y = cy + (center_R + 5) * Math.sin(bow_Rad);
			const wx = cx + (nav_R * 0.54) * Math.cos(bow_Rad);
			const wy = cy + (nav_R * 0.54) * Math.sin(bow_Rad);
			const r_Arr = nav_R - nav_Node_R - 4.5;
			const p3x = cx + r_Arr * Math.cos(rad);
			const p3y = cy + r_Arr * Math.sin(rad);
			const qx = 2 * wx - 0.5 * (p0x + p3x);
			const qy = 2 * wy - 0.5 * (p0y + p3y);
			const arr_Deg = Math.atan2(p3y - qy, p3x - qx) * (180 / Math.PI);
			const t_Len = Math.max(1, Math.hypot(p3x - qx, p3y - qy));
			const end_X = p3x - ((p3x - qx) / t_Len) * 3.8;
			const end_Y = p3y - ((p3y - qy) / t_Len) * 3.8;
			const arc_Col = is_Planar ? "#a855f7" : (ship_St.available ? "#f59e0b" : "#94a3b8");
			const d_Path = "M " + p0x.toFixed(1) + "," + p0y.toFixed(1) + " Q " + qx.toFixed(1) + "," + qy.toFixed(1) + " " + end_X.toFixed(1) + "," + end_Y.toFixed(1);

			spokes.push("<path class = \"hm_Radial_Flight_Casing\" d = \"" + d_Path + "\"/>");
			spokes.push("<path class = \"hm_Radial_Flight_Arc" + (is_Planar ? " is_Planar" : "") + "\" d = \"" + d_Path + "\" stroke = \"" + arc_Col + "\"/>");
			spokes.push(render_Arrow_Head(p3x, p3y, arr_Deg, arc_Col, 1.05));

			nodes_SVG.push(render_Circle_Medallion_Node({
				x: nx, y: ny, r: nav_Node_R,
				hub_Key: nd.hub,
				arrival_Key: nd.arrival_Key || "",
				short_Lbl: nd.short,
				sprite_URL: get_Radial_Hub_Landmark_Sprite(nd.hub, nd.sprite_Key),
				is_Here: false,
				is_Nearby: false,
				is_Dropoff: true,
				is_Locked: !ship_St.available,
				rim_Col: is_Planar ? (ship_St.available ? "#a855f7" : "#94a3b8") : (ship_St.available ? "#f59e0b" : "#94a3b8"),
				tip_Title: nd.hub + " (1-Way Drop-Off)",
				tip_Sub: nd.note,
				tip_Status: ship_St.available ? ("✓ Available via " + ship_St.via + " · Click to open map") : ("⊘ " + ship_St.missing_Reason + " (click to preview map)"),
				clip_ID: "hm_Rad_Nav_" + i,
				access_Keys: is_Planar ? ["guild_Airship", "guild_Airship_Farshifter", "guild_Airship_Navigator", "guild_Airship_Planescaller"] : ["guild_Airship", "guild_Airship_Farshifter", "guild_Airship_Navigator"]
			}));
		}
		const nav_Ship_Spr = get_Radial_Hub_Landmark_Sprite("__Guild_Airship__");
		defs.push("<clipPath id = \"hm_Rad_Nav_Center\"><circle cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + (center_R - 2) + "\"/></clipPath>");
		nodes_SVG.push("<g class = \"hm_Radial_Center_Badge is_Airship\" onclick = \"event.stopPropagation(); close_Hub_Map_Radial_Selector()\" oncontextmenu = \"open_Radial_Center_Access_Menu(event, 'airship_navigator')\" title = \"Right-click for Airship Navigator options · Click to close\">"
			+ "<circle cx = \"" + cx + "\" cy = \"" + cy + "\" r = \"" + center_R + "\" fill = \"#0f172a\" stroke = \"#f59e0b\" stroke-width = \"2.4\"/>"
			+ (nav_Ship_Spr ? ("<image href = \"" + nav_Ship_Spr + "\" x = \"" + (cx - (center_R - 2)) + "\" y = \"" + (cy - (center_R - 2)) + "\" width = \"" + ((center_R - 2) * 2) + "\" height = \"" + ((center_R - 2) * 2) + "\" preserveAspectRatio = \"xMidYMid slice\" clip-path = \"url(#hm_Rad_Nav_Center)\"/>") : "")
			+ render_Multi_Label(cx, cy + center_R + 11.8, "Navigator", "hm_Radial_Node_Label")
			+ "</g>");
	}

	const safe_Src_PK = escape_HTML_Attribute(source_Portal_Key).replace(/'/g, "\\'");
	const start_Btn = source_Portal_Key
		? ("<button type = \"button\" class = \"inline_Small_Button\" onclick = \"event.stopPropagation(); set_Radial_Portal_As_Sweep_Start('" + safe_Src_PK + "')\" title = \"Use this portal as the hub sweep starting point\">📍 Start Here</button>")
		: "";
	const board_Quick_Btn = (is_Dual && !on_Ship)
		? "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"event.stopPropagation(); select_Hub_Map_Radial_Destination('__Guild_Airship__', '__Airship_Arrival__', 'Guild Airship')\" title = \"Open the Guild Airship map\">Board Airship</button>"
		: "";

	const card_HTML = "<div class = \"hm_Radial_Card " + theme_Cls + "\" style = \"left:" + clamped_X.toFixed(0) + "px; top:" + clamped_Y.toFixed(0) + "px; width:" + display_Size.toFixed(0) + "px;\" onclick = \"event.stopPropagation();\">"
		+ "<div class = \"hm_Radial_Hdr\">"
		+ "<span class = \"hm_Radial_Title\">" + escape_HTML_Attribute(header_Title) + "</span>"
		+ "<span class = \"hm_Radial_Hdr_Btns\">" + board_Quick_Btn + start_Btn
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"event.stopPropagation(); close_Hub_Map_Radial_Selector()\" title = \"Close selector (Esc)\">✕</button>"
		+ "</span></div>"
		+ legend_HTML
		+ "<svg class = \"hm_Radial_SVG\" viewBox = \"0 0 " + svg_Size + " " + svg_Size + "\" width = \"" + display_Size.toFixed(0) + "\" height = \"" + display_Size.toFixed(0) + "\">"
		+ "<defs>" + defs.join("") + "</defs>"
		+ "<g class = \"hm_Radial_Spokes_Layer\">" + spokes.join("") + "</g>"
		+ "<g class = \"hm_Radial_Rings_Layer\">" + rings.join("") + "</g>"
		+ "<g class = \"hm_Radial_Nodes_Layer\">" + nodes_SVG.join("") + "</g>"
		+ "</svg></div>";

	_hm_Active_Radial_State = { mode: mode, hub: cur_Hub, anchor_U: anchor_U, anchor_V: anchor_V, opts: o };
	ov.innerHTML = card_HTML;
	ov.style.display = "block";
}

/* ---------- Individual Class Trainer Filter & Character Build Plan ---------- */
const DDO_ALL_TRAINER_CLASSES = [
	{ name: "Alchemist",    short: "Alc",  aliases: ["alc", "alch", "alchemist"] },
	{ name: "Artificer",    short: "Art",  aliases: ["art", "arti", "artificer"] },
	{ name: "Barbarian",    short: "Brb",  aliases: ["brb", "barb", "barbarian"] },
	{ name: "Bard",         short: "Brd",  aliases: ["brd", "bard"] },
	{ name: "Cleric",       short: "Clr",  aliases: ["clr", "cleric"] },
	{ name: "Druid",        short: "Drd",  aliases: ["drd", "dru", "druid"] },
	{ name: "Favored Soul", short: "FvS",  aliases: ["fvs", "favored soul", "favoredsoul", "fs"] },
	{ name: "Fighter",      short: "Ftr",  aliases: ["ftr", "fgt", "fighter"] },
	{ name: "Monk",         short: "Mnk",  aliases: ["mnk", "monk"] },
	{ name: "Paladin",      short: "Pal",  aliases: ["pal", "pally", "paladin"] },
	{ name: "Ranger",       short: "Rgr",  aliases: ["rgr", "rng", "ranger"] },
	{ name: "Rogue",        short: "Rog",  aliases: ["rog", "rogue"] },
	{ name: "Sorcerer",     short: "Sor",  aliases: ["sor", "sorc", "sorcerer"] },
	{ name: "Warlock",      short: "Wlk",  aliases: ["wlk", "lock", "warlock"] },
	{ name: "Wizard",       short: "Wiz",  aliases: ["wiz", "wizard"] },
	{ name: "Epic",         short: "Epic", aliases: ["epic", "fatespinner", "destiny", "legendary"] }
];

const DDO_TRAINER_CLASS_ALIAS_MAP = new Map();
for(let i = 0; i < DDO_ALL_TRAINER_CLASSES.length; i++)
{
	const tc = DDO_ALL_TRAINER_CLASSES[i];
	DDO_TRAINER_CLASS_ALIAS_MAP.set(tc.name.toLowerCase(), tc.name);
	DDO_TRAINER_CLASS_ALIAS_MAP.set(tc.short.toLowerCase(), tc.name);
	for(let a = 0; a < tc.aliases.length; a++)
	{
		DDO_TRAINER_CLASS_ALIAS_MAP.set(tc.aliases[a].toLowerCase(), tc.name);
	}
}

let hub_Map_Trainer_Plan = {
	filter_Mode: "all",       // "all" | "plan" | "hide"
	planned_Classes: [],      // e.g. ["Monk", "Druid"]
	level_Order: "",          // Optional: "Monk 1, Druid 2, Monk 17" or "1:Monk, 2-3:Druid, 4-20:Monk"
	route_To_Trainer: true
};
let hub_Map_Trainer_Plan_Bar_Open = false;
let hub_Map_Last_Ideal_Trainer_Info = null;

function normalize_DDO_Trainer_Class_Name(raw_Name)
{
	const s = String(raw_Name || "").trim().toLowerCase().replace(/\s+trainer$/i, "").trim();
	return DDO_TRAINER_CLASS_ALIAS_MAP.get(s) || "";
}

function get_Hub_Map_Trainer_Plan_For_Save()
{
	return {
		filter_Mode: hub_Map_Trainer_Plan.filter_Mode || "all",
		planned_Classes: Array.isArray(hub_Map_Trainer_Plan.planned_Classes) ? hub_Map_Trainer_Plan.planned_Classes.slice() : [],
		level_Order: String(hub_Map_Trainer_Plan.level_Order || ""),
		route_To_Trainer: hub_Map_Trainer_Plan.route_To_Trainer !== false
	};
}

function restore_Hub_Map_Trainer_Plan_From_Save(saved)
{
	if(!saved || typeof saved !== "object") { return; }
	hub_Map_Trainer_Plan = {
		filter_Mode: ["all", "plan", "hide"].includes(saved.filter_Mode) ? saved.filter_Mode : "all",
		planned_Classes: Array.isArray(saved.planned_Classes)
			? saved.planned_Classes.map(normalize_DDO_Trainer_Class_Name).filter(Boolean)
			: [],
		level_Order: typeof saved.level_Order === "string" ? saved.level_Order : "",
		route_To_Trainer: saved.route_To_Trainer !== false
	};
	render_Hub_Map_Trainer_Plan_UI(null);
}

function parse_Character_Class_Level_Order(raw_Str)
{
	const lvl_Map = new Map();
	const s = String(raw_Str || "").trim();
	if(!s) { return lvl_Map; }
	const parts = s.split(/[,;\n/|]+/).map(p => p.trim()).filter(Boolean);
	let seq_Cur = 1;
	for(let i = 0; i < parts.length; i++)
	{
		const p = parts[i];
		// Format A: "1:Monk" or "2-3:Druid" or "L4-20 Monk"
		const m_Range = p.match(/^L?(\d{1,2})(?:\s*[-–]\s*L?(\d{1,2}))?\s*[:=]\s*(.+)$/i);
		if(m_Range)
		{
			const lo = Math.max(1, Math.min(20, Number(m_Range[1])));
			const hi = m_Range[2] ? Math.max(lo, Math.min(20, Number(m_Range[2]))) : lo;
			const cls = normalize_DDO_Trainer_Class_Name(m_Range[3]);
			if(cls && cls !== "Epic")
			{
				for(let lv = lo; lv <= hi; lv++) { lvl_Map.set(lv, cls); }
				seq_Cur = Math.max(seq_Cur, hi + 1);
			}
			continue;
		}
		// Format B: "Monk 1" or "Druid x2" or "Favored Soul 17"
		const m_ClsFirst = p.match(/^([a-zA-Z\s]+?)\s*[x×]?\s*(\d{1,2})$/);
		if(m_ClsFirst)
		{
			const cls = normalize_DDO_Trainer_Class_Name(m_ClsFirst[1]);
			const cnt = Math.max(1, Math.min(20, Number(m_ClsFirst[2])));
			if(cls && cls !== "Epic")
			{
				for(let k = 0; k < cnt && seq_Cur <= 20; k++, seq_Cur++) { lvl_Map.set(seq_Cur, cls); }
			}
			continue;
		}
		// Format C: "2 Druid" or "18 Monk"
		const m_NumFirst = p.match(/^(\d{1,2})\s*[x×]?\s*([a-zA-Z\s]+)$/);
		if(m_NumFirst)
		{
			const cnt = Math.max(1, Math.min(20, Number(m_NumFirst[1])));
			const cls = normalize_DDO_Trainer_Class_Name(m_NumFirst[2]);
			if(cls && cls !== "Epic")
			{
				for(let k = 0; k < cnt && seq_Cur <= 20; k++, seq_Cur++) { lvl_Map.set(seq_Cur, cls); }
			}
			continue;
		}
		// Format D: Bare class name = 1 level (e.g. "Monk, Druid, Druid")
		const bare_Cls = normalize_DDO_Trainer_Class_Name(p);
		if(bare_Cls && bare_Cls !== "Epic" && seq_Cur <= 20)
		{
			lvl_Map.set(seq_Cur++, bare_Cls);
		}
	}
	return lvl_Map;
}

function get_Target_Trainer_Class_For_Level(target_Level)
{
	const lvl = Math.max(1, Math.min(36, Math.round(Number(target_Level || 2))));
	const planned = Array.isArray(hub_Map_Trainer_Plan.planned_Classes) ? hub_Map_Trainer_Plan.planned_Classes : [];
	const order_Map = parse_Character_Class_Level_Order(hub_Map_Trainer_Plan.level_Order);
	if(lvl >= 21)
	{
		return { target_Level: lvl, exact_Class: "Epic", candidate_Classes: ["Epic"], source: "epic" };
	}
	if(order_Map.has(lvl))
	{
		const c = order_Map.get(lvl);
		return { target_Level: lvl, exact_Class: c, candidate_Classes: [c], source: "level_order" };
	}
	const heroic_Planned = planned.filter(c => c !== "Epic");
	if(heroic_Planned.length === 1)
	{
		return { target_Level: lvl, exact_Class: heroic_Planned[0], candidate_Classes: [heroic_Planned[0]], source: "single_class" };
	}
	if(heroic_Planned.length >= 2)
	{
		return { target_Level: lvl, exact_Class: "", candidate_Classes: heroic_Planned.slice(), source: "multiclass_nearest" };
	}
	// Fallback to live DDO Audit classes if user hasn't picked a manual plan yet
	if(typeof current_Character_Classes !== "undefined" && Array.isArray(current_Character_Classes) && current_Character_Classes.length > 0)
	{
		const live_Heroic = current_Character_Classes
			.map(c => normalize_DDO_Trainer_Class_Name(c && c.name))
			.filter(c => c && c !== "Epic");
		const uniq_Live = Array.from(new Set(live_Heroic));
		if(uniq_Live.length === 1)
		{
			return { target_Level: lvl, exact_Class: uniq_Live[0], candidate_Classes: [uniq_Live[0]], source: "live_single" };
		}
		if(uniq_Live.length >= 2)
		{
			return { target_Level: lvl, exact_Class: "", candidate_Classes: uniq_Live, source: "live_multiclass" };
		}
	}
	return { target_Level: lvl, exact_Class: "", candidate_Classes: [], source: "none" };
}

function resolve_Ideal_Trainer_In_Hub(hub_Name, from_Pt, mob_Cfg)
{
	const hub = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[hub_Name] : null;
	if(!hub || !Array.isArray(hub.pois)) { return null; }
	const eff_Lvl = Math.max(1, Math.min(35, Math.round(typeof get_Effective_Level === "function" ? get_Effective_Level() : 1)));
	const next_Lvl = Math.min(36, eff_Lvl + 1);
	const plan = get_Target_Trainer_Class_For_Level(next_Lvl);
	if(!plan.candidate_Classes || plan.candidate_Classes.length === 0) { return null; }

	const cand_Set = new Set(plan.candidate_Classes);
	const matches = [];
	for(let i = 0; i < hub.pois.length; i++)
	{
		const poi = hub.pois[i];
		if(!poi) { continue; }
		const cls = poi.trainer_Class || (String(poi.category || "").toLowerCase().includes("trainer") ? normalize_DDO_Trainer_Class_Name(poi.name) : "");
		if(cls && cand_Set.has(cls))
		{
			matches.push({ poi: poi, poi_Index: i, trainer_Class: cls });
		}
	}
	if(matches.length === 0) { return null; }

	let best = null;
	for(let i = 0; i < matches.length; i++)
	{
		const m = matches[i];
		let meters = 0;
		let seconds = 0;
		let points = [];
		let mode = "foot";
		if(from_Pt && typeof compute_Hub_Best_Ground_Leg === "function")
		{
			const g = compute_Hub_Best_Ground_Leg(hub_Name, from_Pt, m.poi, mob_Cfg);
			meters = Number(g.route && g.route.meters || 0);
			seconds = Number(g.sim && g.sim.seconds || 0);
			points = (g.route && g.route.points) ? g.route.points : [];
			mode = (g.sim && g.sim.mode) ? g.sim.mode : "foot";
		}
		else if(from_Pt && typeof compute_Hub_Obstacle_Route === "function")
		{
			const r = compute_Hub_Obstacle_Route(hub_Name, from_Pt, m.poi, mob_Cfg);
			meters = Number(r.meters || 0);
			points = r.points || [];
		}
		if(!best || seconds < best.seconds - 0.05 || (Math.abs(seconds - best.seconds) <= 0.05 && meters < best.meters))
		{
			best = {
				poi: m.poi,
				poi_Index: m.poi_Index,
				trainer_Class: m.trainer_Class,
				next_Level: next_Lvl,
				source: plan.source,
				candidate_Classes: plan.candidate_Classes,
				meters: meters,
				seconds: seconds,
				points: points,
				mode: mode
			};
		}
	}
	if(!best) { return null; }
	const short_Cls = best.poi.class_Short || best.trainer_Class;
	if(best.source === "epic")
	{
		best.reason = "Ideal Epic Trainer for L" + next_Lvl + " (Epic Destinies & L21–36)";
		best.badge_Text = "★ Epic L" + next_Lvl;
	}
	else if(best.source === "level_order")
	{
		best.reason = "Exact Next Level (L" + next_Lvl + " " + best.trainer_Class + ") per your level plan";
		best.badge_Text = "★ L" + next_Lvl + " " + short_Cls;
	}
	else if(best.source === "single_class" || best.source === "live_single")
	{
		best.reason = "Planned class trainer (" + best.trainer_Class + " for L" + next_Lvl + ")";
		best.badge_Text = "★ " + short_Cls;
	}
	else
	{
		best.reason = "Nearest of your planned classes (" + best.candidate_Classes.join(" / ") + ") — " + Math.round(best.meters) + "m (~" + best.seconds + "s)";
		best.badge_Text = "★ Nearest (" + short_Cls + ")";
	}
	return best;
}

function toggle_Hub_Map_Trainer_Plan_Bar(force_State)
{
	hub_Map_Trainer_Plan_Bar_Open = (typeof force_State === "boolean") ? force_State : !hub_Map_Trainer_Plan_Bar_Open;
	const bar = document.getElementById("hm_Trainer_Plan_Bar");
	const btn = document.getElementById("hm_Trainer_Plan_Btn");
	if(bar) { bar.style.display = hub_Map_Trainer_Plan_Bar_Open ? "flex" : "none"; }
	if(btn) { btn.classList.toggle("vm_Quick_Btn_Active", hub_Map_Trainer_Plan_Bar_Open || hub_Map_Trainer_Plan.filter_Mode === "plan"); }
	if(hub_Map_Trainer_Plan_Bar_Open)
	{
		render_Hub_Map_Trainer_Plan_UI(hub_Map_Last_Ideal_Trainer_Info);
	}
}

function toggle_Hub_Map_Planned_Class(class_Name)
{
	const norm = normalize_DDO_Trainer_Class_Name(class_Name);
	if(!norm) { return; }
	const list = Array.isArray(hub_Map_Trainer_Plan.planned_Classes) ? hub_Map_Trainer_Plan.planned_Classes.slice() : [];
	const idx = list.indexOf(norm);
	if(idx >= 0)
	{
		list.splice(idx, 1);
		if(list.length === 0 && hub_Map_Trainer_Plan.filter_Mode === "plan")
		{
			hub_Map_Trainer_Plan.filter_Mode = "all";
		}
	}
	else
	{
		list.push(norm);
		// Automatically switch to 'plan' filter mode when the user picks their first planned class!
		if(hub_Map_Trainer_Plan.filter_Mode === "all")
		{
			hub_Map_Trainer_Plan.filter_Mode = "plan";
		}
	}
	hub_Map_Trainer_Plan.planned_Classes = list;
	render_Hub_Map_Tab();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function on_Hub_Map_Trainer_Plan_Changed()
{
	const mode_El = document.getElementById("hm_Trainer_Filter_Mode_Select");
	const ord_El = document.getElementById("hm_Trainer_Level_Order_Input");
	const rt_El = document.getElementById("hm_Route_To_Trainer_Cb");
	if(mode_El) { hub_Map_Trainer_Plan.filter_Mode = mode_El.value; }
	if(ord_El)
	{
		hub_Map_Trainer_Plan.level_Order = ord_El.value;
		// Auto-include any classes typed into the level order into planned_Classes so filtering matches seamlessly
		const parsed = parse_Character_Class_Level_Order(ord_El.value);
		if(parsed.size > 0)
		{
			const cur_Set = new Set(hub_Map_Trainer_Plan.planned_Classes || []);
			parsed.forEach(c => cur_Set.add(c));
			hub_Map_Trainer_Plan.planned_Classes = Array.from(cur_Set);
		}
	}
	if(rt_El) { hub_Map_Trainer_Plan.route_To_Trainer = Boolean(rt_El.checked); }
	render_Hub_Map_Tab();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function sync_Trainer_Plan_From_Live_Character()
{
	if(typeof current_Character_Classes === "undefined" || !Array.isArray(current_Character_Classes) || current_Character_Classes.length === 0)
	{
		if(typeof show_Toast_Message === "function")
		{
			show_Toast_Message("No live DDO Audit character classes detected yet — click class pills below to set your plan manually.", 3000);
		}
		return;
	}
	const classes = Array.from(new Set(current_Character_Classes.map(c => normalize_DDO_Trainer_Class_Name(c && c.name)).filter(Boolean)));
	if(classes.length === 0) { return; }
	hub_Map_Trainer_Plan.planned_Classes = classes;
	hub_Map_Trainer_Plan.filter_Mode = "plan";
	render_Hub_Map_Tab();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message("Synced Trainer filter to live classes: " + classes.join(" / "), 2500);
	}
}

function render_Hub_Map_Trainer_Plan_UI(ideal_Trainer_Info)
{
	const btn = document.getElementById("hm_Trainer_Plan_Btn");
	const mode_El = document.getElementById("hm_Trainer_Filter_Mode_Select");
	const ord_El = document.getElementById("hm_Trainer_Level_Order_Input");
	const rt_El = document.getElementById("hm_Route_To_Trainer_Cb");
	const pills_El = document.getElementById("hm_Trainer_Class_Pills");
	const status_El = document.getElementById("hm_Trainer_Plan_Status");

	const planned = Array.isArray(hub_Map_Trainer_Plan.planned_Classes) ? hub_Map_Trainer_Plan.planned_Classes : [];
	if(mode_El) { mode_El.value = hub_Map_Trainer_Plan.filter_Mode || "all"; }
	if(ord_El && document.activeElement !== ord_El) { ord_El.value = hub_Map_Trainer_Plan.level_Order || ""; }
	if(rt_El) { rt_El.checked = hub_Map_Trainer_Plan.route_To_Trainer !== false; }

	if(btn)
	{
		if(hub_Map_Trainer_Plan.filter_Mode === "hide")
		{
			btn.textContent = "🎓 Trainers: Hidden";
		}
		else if(hub_Map_Trainer_Plan.filter_Mode === "plan" && planned.length > 0)
		{
			btn.textContent = "🎓 Trainers: " + planned.join(" / ");
		}
		else if(planned.length > 0)
		{
			btn.textContent = "🎓 Trainers: All (Plan: " + planned.join("/") + ")";
		}
		else
		{
			btn.textContent = "🎓 Trainers: All";
		}
		btn.classList.toggle("vm_Quick_Btn_Active", hub_Map_Trainer_Plan_Bar_Open || (hub_Map_Trainer_Plan.filter_Mode === "plan" && planned.length > 0));
	}

	if(pills_El)
	{
		const p_Set = new Set(planned);
		pills_El.innerHTML = DDO_ALL_TRAINER_CLASSES.map(tc =>
		{
			const is_On = p_Set.has(tc.name);
			const is_Ideal = Boolean(ideal_Trainer_Info && ideal_Trainer_Info.trainer_Class === tc.name);
			const safe_N = escape_HTML_Attribute(tc.name).replace(/'/g, "\\'");
			return "<button type = \"button\" class = \"hm_Class_Pill" + (is_On ? " is_Selected" : "") + (is_Ideal ? " is_Ideal" : "") + "\" onclick = \"toggle_Hub_Map_Planned_Class('" + safe_N + "')\" title = \"Toggle " + escape_HTML_Attribute(tc.name) + " in your life plan\">" + escape_HTML_Attribute(tc.name) + (is_Ideal ? " ★" : "") + "</button>";
		}).join("");
	}

	if(status_El)
	{
		const eff_Lvl = Math.max(1, Math.min(35, Math.round(typeof get_Effective_Level === "function" ? get_Effective_Level() : 1)));
		const next_Lvl = Math.min(36, eff_Lvl + 1);
		const tgt = get_Target_Trainer_Class_For_Level(next_Lvl);
		if(ideal_Trainer_Info)
		{
			status_El.textContent = "→ " + ideal_Trainer_Info.poi.name + " (" + ideal_Trainer_Info.reason + ")";
		}
		else if(tgt.exact_Class)
		{
			status_El.textContent = "Next L" + next_Lvl + ": " + tgt.exact_Class + " Trainer (not in this hub)";
		}
		else if(tgt.candidate_Classes.length > 1)
		{
			status_El.textContent = "Next L" + next_Lvl + ": Nearest of " + tgt.candidate_Classes.join(" / ");
		}
		else
		{
			status_El.textContent = "Pick 1–3 classes to filter trainers & route next level-up";
		}
	}
}

function mount_Hub_Map_Workspace(target_Location)
{
	const ws = document.getElementById("hub_Map_Workspace");
	if(!ws) { return; }
	const dest = (target_Location === "inline")
		? document.getElementById("inline_Hub_Map_Mount")
		: document.getElementById("pl_Panel_hub_map");
	if(!dest) { return; }
	if(ws.parentElement !== dest)
	{
		dest.appendChild(ws);
	}
	hub_Map_Mount_Location = (target_Location === "inline") ? "inline" : "modal";
	if(hub_Map_Mount_Location === "modal")
	{
		const dock = document.getElementById("inline_Hub_Map_Dock");
		if(dock) { dock.classList.remove("expanded_Element"); }
		inline_Hub_Map_Expanded = false;
		sync_Top_Map_Dock_Button_Label();
	}
}

function sync_Top_Map_Dock_Button_Label()
{
	const btn = document.getElementById("top_Map_Dock_Toggle_Btn");
	if(!btn) { return; }
	btn.textContent = "🗺️ Map";
	btn.title = inline_Hub_Map_Expanded ? "Hide the interactive World Atlas, Hub & Quest Map" : "Show the interactive World Atlas, Hub & Quest Map";
	btn.classList.toggle("vm_Quick_Btn_Active", inline_Hub_Map_Expanded);
}

function toggle_Map_Header_Drawer(drawer_ID, trigger_Btn)
{
	const el = document.getElementById(drawer_ID);
	if(!el) { return; }
	const will_Open = (el.style.display === "none" || !el.style.display);
	el.style.display = will_Open ? "flex" : "none";
	if(trigger_Btn)
	{
		trigger_Btn.classList.toggle("vm_Quick_Btn_Active", will_Open);
	}
}

function toggle_Inline_Hub_Map_Dock(force_State, silent = false)
{
	const dock = document.getElementById("inline_Hub_Map_Dock");
	if(!dock) { return; }
	const want_Open = (typeof force_State === "boolean") ? force_State : !inline_Hub_Map_Expanded;
	inline_Hub_Map_Expanded = want_Open;
	dock.classList.toggle("expanded_Element", want_Open);
	sync_Top_Map_Dock_Button_Label();
	if(want_Open)
	{
		if(typeof close_Planners_Modal === "function")
		{
			const pl_Modal = document.getElementById("planners_Modal");
			const hm_P = document.getElementById("pl_Panel_hub_map");
			if(pl_Modal && pl_Modal.style.display !== "none" && hm_P && hm_P.style.display !== "none")
			{
				close_Planners_Modal();
			}
		}
		mount_Hub_Map_Workspace("inline");
		if(silent)
		{
			requestAnimationFrame(function()
			{
				if(inline_Hub_Map_Expanded) { render_Hub_Map_Tab(); }
			});
		}
		else
		{
			render_Hub_Map_Tab();
		}
	}
	if(typeof sync_View_Mode_Quick_Bar === "function") { sync_View_Mode_Quick_Bar(); }
	if(!silent && typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function toggle_Inline_Map_Height()
{
	inline_Hub_Map_Tall = !inline_Hub_Map_Tall;
	const mount = document.getElementById("inline_Hub_Map_Mount");
	if(mount)
	{
		mount.classList.toggle("hm_Inline_Compact", !inline_Hub_Map_Tall);
		mount.classList.toggle("hm_Inline_Tall", inline_Hub_Map_Tall);
	}
	const btn = document.getElementById("hm_Dock_Height_Btn");
	if(btn) { btn.textContent = inline_Hub_Map_Tall ? "↕ Standard" : "↕ Tall"; }
	if(typeof sync_View_Mode_Quick_Bar === "function") { sync_View_Mode_Quick_Bar(); }
}

function open_Hub_Map_In_Modal()
{
	inline_Hub_Map_Expanded = false;
	const dock = document.getElementById("inline_Hub_Map_Dock");
	if(dock) { dock.classList.remove("expanded_Element"); }
	sync_Top_Map_Dock_Button_Label();
	mount_Hub_Map_Workspace("modal");
	open_Planners_Modal("hub_map");
}

function open_Hub_Map_For(hub_Name = "", prefer_Modal = false)
{
	if(hub_Name && is_Hub_Key_Mapped(hub_Name))
	{
		active_Hub_Map_Key = hub_Name;
		active_Hub_Map_View_Layer = "hub";
	}
	else if(!hub_Name)
	{
		active_Hub_Map_View_Layer = "world";
		const cur_Hub = typeof get_Active_Current_Hub_Node === "function" ? get_Active_Current_Hub_Node() : "";
		if(cur_Hub && is_Hub_Key_Mapped(cur_Hub)) { active_Hub_Map_Key = cur_Hub; }
	}
	if(!is_Hub_Key_Mapped(active_Hub_Map_Key))
	{
		const keys = typeof get_All_Mapped_Hub_Keys === "function" ? get_All_Mapped_Hub_Keys() : [];
		if(keys.length > 0) { active_Hub_Map_Key = keys[0]; }
	}
	active_Hub_Map_Custom_Start_Pt = null;
	const pl_Modal = document.getElementById("planners_Modal");
	const modal_Already_Open = Boolean(pl_Modal && pl_Modal.style.display !== "none");
	if(prefer_Modal || modal_Already_Open)
	{
		open_Hub_Map_In_Modal();
	}
	else
	{
		toggle_Inline_Hub_Map_Dock(true);
		const dock = document.getElementById("inline_Hub_Map_Dock");
		if(dock && typeof dock.scrollIntoView === "function")
		{
			dock.scrollIntoView({ behavior: "smooth", block: "nearest" });
		}
	}
}

function set_Hub_Map_View_Layer(layer)
{
	hub_Map_User_Locked_View_Layer = true;
	if(layer === "quest")
	{
		active_Hub_Map_View_Layer = "quest";
		reset_Hub_Map_Zoom_Pan();
	}
	else if(layer === "hub")
	{
		active_Hub_Map_View_Layer = "hub";
	}
	else
	{
		active_Hub_Map_View_Layer = "world";
	}
	render_Hub_Map_Tab();
}

function on_Hub_Map_Floating_Back_Click()
{
	if(active_Hub_Map_View_Layer === "quest" && typeof exit_Quest_Interior_To_Hub === "function")
	{
		exit_Quest_Interior_To_Hub();
		return;
	}
	set_Hub_Map_View_Layer("world");
}

function sync_Hub_Map_View_To_Player_Activity()
{
	if(hub_Map_User_Locked_View_Layer) { return; }
	const cur_Info = typeof get_Effective_Current_Hub_Info === "function" ? get_Effective_Current_Hub_Info() : null;
	const is_Active_Live = Boolean(cur_Info && cur_Info.source === "auto_live" && cur_Info.hub);
	let target_Layer = "world";
	let target_Hub = active_Hub_Map_Key;

	if(is_Active_Live)
	{
		if(is_Hub_Key_Mapped(cur_Info.hub))
		{
			target_Layer = "hub";
			target_Hub = cur_Info.hub;
		}
		else if(hub_Map_Live_Inside_Quest && hub_Map_Live_Inside_Quest.hub && is_Hub_Key_Mapped(hub_Map_Live_Inside_Quest.hub))
		{
			target_Layer = "hub";
			target_Hub = hub_Map_Live_Inside_Quest.hub;
		}
	}

	const changed = (active_Hub_Map_View_Layer !== target_Layer) || (target_Layer === "hub" && active_Hub_Map_Key !== target_Hub);
	active_Hub_Map_View_Layer = target_Layer;
	if(target_Layer === "hub" && target_Hub && is_Hub_Key_Mapped(target_Hub))
	{
		if(active_Hub_Map_Key !== target_Hub)
		{
			active_Hub_Map_Key = target_Hub;
			active_Hub_Map_Custom_Start_Pt = null;
			active_Hub_Map_Selected_Quest = "";
			reset_Hub_Map_Zoom_Pan();
			populate_Hub_Map_Arrival_Dropdown();
		}
	}
	if(changed && is_Hub_Map_Modal_Open())
	{
		render_Hub_Map_Tab();
	}
}

function on_Hub_Map_Arrival_Dropdown_Changed()
{
	active_Hub_Map_Custom_Start_Pt = null;
	render_Hub_Map_Tab();
}

function reset_Hub_Map_Start_To_Arrival()
{
	active_Hub_Map_Custom_Start_Pt = null;
	render_Hub_Map_Tab();
}

function swap_Hub_Map_Auto_Exit_Mode(target_Mode)
{
	const cur = active_Hub_Map_Custom_Start_Pt;
	if(!cur || !cur.source_Quest) { return; }
	const sq = cur.source_Quest;
	const tp = cur.tp_Portal || get_Hub_Map_Portal_UV(active_Hub_Map_Key, "__Teleport__");
	if(target_Mode === "tp" && tp)
	{
		const tdp = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(tp) : { u: tp.u, v: tp.v };
		active_Hub_Map_Custom_Start_Pt = {
			label: tp.label || "Teleport Spawn",
			u: tp.u,
			v: tp.v,
			z: tp.z,
			oz: tp.oz,
			disp_U: tdp.u,
			disp_V: tdp.v,
			is_Quest: false,
			auto_Mode: "tp",
			source_Quest: sq,
			tp_Portal: tp
		};
	}
	else
	{
		active_Hub_Map_Custom_Start_Pt = {
			label: sq.name + " Exit",
			u: sq.u,
			v: sq.v,
			z: sq.z,
			oz: sq.oz,
			disp_U: sq.disp_U,
			disp_V: sq.disp_V,
			is_Quest: false,
			auto_Mode: "recall",
			source_Quest: sq,
			tp_Portal: tp
		};
	}
	render_Hub_Map_Tab();
}

function find_Calibrated_Hub_Quest_Info(quest_Name)
{
	if(!quest_Name) { return null; }
	const target_LC = String(quest_Name).trim().toLowerCase();
	if(typeof DDO_HUB_MAP_DATA !== "undefined")
	{
		const hubs = Object.keys(DDO_HUB_MAP_DATA);
		for(let h = 0; h < hubs.length; h++)
		{
			const hub_Key = hubs[h];
			const h_Data = DDO_HUB_MAP_DATA[hub_Key];
			if(!h_Data || !Array.isArray(h_Data.quests)) { continue; }
			for(let i = 0; i < h_Data.quests.length; i++)
			{
				const q = h_Data.quests[i];
				if(String(q.name || "").toLowerCase() === target_LC)
				{
					const dq = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(q) : { u: q.u, v: q.v };
					return { hub: hub_Key, name: q.name, u: q.u, v: q.v, z: q.z, oz: q.oz, disp_U: dq.u, disp_V: dq.v };
				}
			}
		}
	}
	if(typeof DDO_HUB_MAP_MANIFEST !== "undefined" && DDO_HUB_MAP_MANIFEST && DDO_HUB_MAP_MANIFEST.uv_Stubs)
	{
		const hubs = Object.keys(DDO_HUB_MAP_MANIFEST.uv_Stubs);
		for(let h = 0; h < hubs.length; h++)
		{
			const hk = hubs[h];
			const qs = DDO_HUB_MAP_MANIFEST.uv_Stubs[hk] && DDO_HUB_MAP_MANIFEST.uv_Stubs[hk].quests;
			if(qs && qs[target_LC])
			{
				const uv = qs[target_LC];
				return { hub: hk, name: quest_Name, u: uv[0], v: uv[1], disp_U: uv[0], disp_V: uv[1] };
			}
		}
	}
	return null;
}

function is_Hub_Map_Visible()
{
	const dock = document.getElementById("inline_Hub_Map_Dock");
	if(dock && dock.classList.contains("expanded_Element") && hub_Map_Mount_Location === "inline")
	{
		return true;
	}
	const pl_Modal = document.getElementById("planners_Modal");
	const hm_Panel = document.getElementById("pl_Panel_hub_map");
	return Boolean(pl_Modal && pl_Modal.style.display !== "none" && hm_Panel && hm_Panel.style.display !== "none");
}

function is_Hub_Map_Modal_Open()
{
	return is_Hub_Map_Visible();
}

function on_Live_Quest_Entered_Update_Hub_Map(quest_Name, entered_From_Area = "")
{
	const q_Info = find_Calibrated_Hub_Quest_Info(quest_Name);
	hub_Map_Live_Inside_Quest = q_Info || null;
	let entry_Hub = "";
	if(entered_From_Area && typeof get_Travel_Nodes_For_Location === "function")
	{
		const from_Nodes = get_Travel_Nodes_For_Location(entered_From_Area) || [];
		entry_Hub = from_Nodes.find(n => is_Hub_Key_Mapped(n)) || "";
	}
	if(!entry_Hub && q_Info && is_Hub_Key_Mapped(q_Info.hub)) { entry_Hub = q_Info.hub; }
	if(typeof active_Quest_Entry_Source !== "undefined" && typeof resolve_Quest_Interior_Key === "function")
	{
		const q_Key = resolve_Quest_Interior_Key(quest_Name);
		if(q_Key && entry_Hub)
		{
			active_Quest_Entry_Source = { hub: entry_Hub, entrance_Node_Id: "", quest_Name: q_Key };
		}
	}
	if(!hub_Map_User_Locked_View_Layer)
	{
		const q_Mapped_Key = (typeof resolve_Quest_Interior_Key === "function") ? resolve_Quest_Interior_Key(quest_Name) : null;
		if(q_Mapped_Key && typeof open_Quest_Interior_Map === "function")
		{
			open_Quest_Interior_Map(q_Mapped_Key, entry_Hub || active_Hub_Map_Key || "", "", true);
			return;
		}
		if(q_Info && is_Hub_Key_Mapped(q_Info.hub))
		{
			const hub_Switched = (active_Hub_Map_Key !== q_Info.hub);
			active_Hub_Map_Key = q_Info.hub;
			active_Hub_Map_View_Layer = "hub";
			if(hub_Switched) { reset_Hub_Map_Zoom_Pan(); }
			populate_Hub_Map_Arrival_Dropdown();
		}
	}
	if(q_Info && is_Hub_Map_Modal_Open())
	{
		if(active_Hub_Map_View_Layer === "hub" && active_Hub_Map_Key === q_Info.hub)
		{
			active_Hub_Map_Custom_Start_Pt = null; // Live inside quest takes precedence so player sees Recall vs ⚡ TP exit!
		}
		render_Hub_Map_Tab();
	}
}

function on_Live_Quest_Exited_Update_Hub_Map(exited_Area_Name = "")
{
	const was_Inside = Boolean(hub_Map_Live_Inside_Quest);
	hub_Map_Live_Inside_Quest = null;
	if(was_Inside && is_Hub_Map_Modal_Open())
	{
		render_Hub_Map_Tab();
	}
}

function on_Quest_Completed_Update_Hub_Map(row_Index, exited_Area_Name = "", is_Live_Audit = false)
{
	hub_Map_Live_Inside_Quest = null;
	const row = table_Body_Array[row_Index];
	if(!row) { return; }

	const q_Info = find_Calibrated_Hub_Quest_Info(row.adventure_Name);
	const exited_Nodes = (exited_Area_Name && typeof get_Travel_Nodes_For_Location === "function")
		? get_Travel_Nodes_For_Location(exited_Area_Name)
		: [];
	const exited_Cal_Hub = exited_Nodes.find(n => is_Hub_Key_Mapped(n)) || "";
	const auto_Adv_El = document.getElementById("hm_Auto_Advance_Cb");
	const auto_Advance = auto_Adv_El ? Boolean(auto_Adv_El.checked) : true;

	// Case 1: Live DDO Audit saw the character exit directly into a DIFFERENT calibrated hub (e.g. cast Teleport/Boarding Pass out of quest!)
	if(is_Live_Audit && exited_Cal_Hub && (!q_Info || exited_Cal_Hub !== q_Info.hub))
	{
		active_Hub_Map_Key = exited_Cal_Hub;
		active_Hub_Map_View_Layer = "hub";
		active_Hub_Map_Custom_Start_Pt = null;
		active_Hub_Map_Selected_Quest = "";
		reset_Hub_Map_Zoom_Pan();
		populate_Hub_Map_Arrival_Dropdown();
		const arr_Sel = document.getElementById("hm_Arrival_Select");
		const h_Data = DDO_HUB_MAP_DATA[exited_Cal_Hub];
		if(arr_Sel && h_Data && Array.isArray(h_Data.portals))
		{
			const from_Gate = q_Info ? h_Data.portals.find(p => p.key === q_Info.hub) : null;
			const target_Key = from_Gate ? (from_Gate.arrival_Alias || from_Gate.key) : (h_Data.default_Arrival || "__Teleport__");
			if(h_Data.portals.some(p => p.key === target_Key)) { arr_Sel.value = target_Key; }
		}
		else if(q_Info && q_Info.hub)
		{
			_pending_Hub_Arrival_Hint = { hub: exited_Cal_Hub, arrival_Key: q_Info.hub };
		}
		if(is_Hub_Map_Modal_Open()) { render_Hub_Map_Tab(); }
		return;
	}

	// Case 2: Completed quest belongs to a calibrated hub — advance starting point to the recommended exit (Teleport Spawn vs Quest Exit)
	if(q_Info && auto_Advance && (!exited_Cal_Hub || exited_Cal_Hub === q_Info.hub))
	{
		const hub_Name = q_Info.hub;
		if(is_Live_Audit && (active_Hub_Map_Key !== hub_Name || active_Hub_Map_View_Layer === "quest") && (!exited_Cal_Hub || exited_Cal_Hub === hub_Name))
		{
			if(active_Hub_Map_Key !== hub_Name) { reset_Hub_Map_Zoom_Pan(); }
			active_Hub_Map_Key = hub_Name;
			if(!hub_Map_User_Locked_View_Layer) { active_Hub_Map_View_Layer = "hub"; }
			populate_Hub_Map_Arrival_Dropdown();
		}
		if(active_Hub_Map_Key === hub_Name && !DDO_HUB_MAP_DATA[hub_Name] && typeof ensure_Hub_Map_Loaded === "function")
		{
			ensure_Hub_Map_Loaded(hub_Name).then(function(loaded)
			{
				if(loaded && active_Hub_Map_Key === hub_Name)
				{
					on_Quest_Completed_Update_Hub_Map(row_Index, exited_Area_Name, is_Live_Audit);
				}
			}).catch(function(err) { console.warn("Deferred hub completion update failed:", err); });
			if(is_Hub_Map_Modal_Open()) { render_Hub_Map_Tab(); }
			return;
		}

		if(active_Hub_Map_Key === hub_Name)
		{
			// Check cached exit recommendation from the route we just showed; fallback to live calculation if completed out of order!
			const cached_Hint = hub_Map_Last_Route_Exit_Hints.get(q_Info.name.toLowerCase()) || null;
			let rec_Used_TP = Boolean(cached_Hint && cached_Hint.used_TP);
			let rec_TP_Portal = (cached_Hint && cached_Hint.tp_Landing) ? cached_Hint.tp_Landing : get_Hub_Map_Portal_UV(hub_Name, "__Teleport__");

			if(!cached_Hint && typeof compute_Hub_Optimal_Leg === "function")
			{
				const allow_Mid_TP = Boolean((document.getElementById("hm_Mid_Hub_TP_Cb") || {}).checked);
				const mob_Cfg = (travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;
				const access_Cfg = get_Active_Travel_Access_Config();
				const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
				const mid_TP_Opts = (allow_Mid_TP && typeof get_Available_Mid_Hub_Teleport_Options === "function")
					? get_Available_Mid_Hub_Teleport_Options(hub_Name, access_Cfg, time_Rules, travel_Map_State)
					: [];
				const entries_Now = build_Hub_Map_Quest_Entries(hub_Name);
				const rem_Pool = entries_Now.filter(e => !e.completed && !e.skip_This_Life && e.status !== "skip" && e.name.toLowerCase() !== q_Info.name.toLowerCase());
				if(rem_Pool.length > 0 && mid_TP_Opts.length > 0)
				{
					const ordered = order_Hub_Points_With_2Opt(hub_Name, q_Info, rem_Pool, mob_Cfg, mid_TP_Opts, true);
					if(ordered.length > 0)
					{
						const first_Leg = compute_Hub_Optimal_Leg(hub_Name, q_Info, ordered[0], mob_Cfg, mid_TP_Opts, true);
						rec_Used_TP = Boolean(first_Leg && first_Leg.used_TP);
						if(first_Leg && first_Leg.tp_Landing) { rec_TP_Portal = first_Leg.tp_Landing; }
					}
				}
			}

			if(rec_Used_TP && rec_TP_Portal)
			{
				const tdp = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(rec_TP_Portal) : { u: rec_TP_Portal.u, v: rec_TP_Portal.v };
				active_Hub_Map_Custom_Start_Pt = {
					label: rec_TP_Portal.label || "Teleport Spawn",
					u: rec_TP_Portal.u,
					v: rec_TP_Portal.v,
					z: rec_TP_Portal.z,
					oz: rec_TP_Portal.oz,
					disp_U: tdp.u,
					disp_V: tdp.v,
					is_Quest: false,
					auto_Mode: "tp",
					source_Quest: q_Info,
					tp_Portal: rec_TP_Portal
				};
				if(!is_Live_Audit && typeof show_Toast_Message === "function")
				{
					show_Toast_Message("✓ " + q_Info.name + " done — route start moved to Teleport Spawn (recommended ⚡ TP exit). Click 'Actually Recalled?' or 'Reset' to change.", 4200);
				}
			}
			else
			{
				active_Hub_Map_Custom_Start_Pt = {
					label: q_Info.name + " Exit",
					u: q_Info.u,
					v: q_Info.v,
					z: q_Info.z,
					oz: q_Info.oz,
					disp_U: q_Info.disp_U,
					disp_V: q_Info.disp_V,
					is_Quest: false,
					auto_Mode: "recall",
					source_Quest: q_Info,
					tp_Portal: rec_TP_Portal
				};
				if(!is_Live_Audit && typeof show_Toast_Message === "function")
				{
					show_Toast_Message("✓ " + q_Info.name + " done — route start moved to its exit. Click 'Used Teleport?' or 'Reset' anytime.", 3800);
				}
			}
		}
	}

	if(is_Hub_Map_Modal_Open())
	{
		render_Hub_Map_Tab();
	}
}

function on_Hub_Map_Hub_Changed(hub_Key)
{
	if(!is_Hub_Key_Mapped(hub_Key)) { return; }
	hub_Map_User_Locked_View_Layer = true;
	active_Hub_Map_Key = hub_Key;
	active_Hub_Map_View_Layer = "hub";
	active_Hub_Map_Custom_Start_Pt = null;
	active_Hub_Map_Selected_Quest = "";
	reset_Hub_Map_Zoom_Pan();
	populate_Hub_Map_Arrival_Dropdown();
	render_Hub_Map_Tab();
}

function get_Live_LFM_For_Row(row)
{
	if(!row || typeof get_Live_LFMs_For_Row !== "function") { return null; }
	const lfms = get_Live_LFMs_For_Row(row);
	if(!Array.isArray(lfms) || lfms.length === 0) { return null; }
	const first = lfms[0];
	const is_Raid = Boolean(row.party_Type === "Raid" || (Array.isArray(row.quest_Tags) && row.quest_Tags.some(t => /raid/i.test(t))));
	return {
		difficulty: first.difficulty || "LFM",
		members: Number(first.members || 0),
		max_Members: is_Raid ? 12 : 6,
		leader: first.leader || "",
		count: lfms.length
	};
}

function count_Live_LFMs_Per_Hub_Node()
{
	const counts = new Map();
	if(typeof get_Live_LFM_For_Row !== "function" || typeof get_Travel_Nodes_For_Location !== "function") { return counts; }
	const seen_Pairs = new Set();
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		const lfm = get_Live_LFM_For_Row(r);
		if(!lfm) { continue; }
		const nodes = get_Travel_Nodes_For_Location(r.location);
		for(let k = 0; k < nodes.length; k++)
		{
			const key = nodes[k] + "||" + r.adventure_Name;
			if(seen_Pairs.has(key)) { continue; }
			seen_Pairs.add(key);
			counts.set(nodes[k], (counts.get(nodes[k]) || 0) + 1);
		}
	}
	return counts;
}

function render_Hub_Subzone_Pill_Bar(hub_Key)
{
	const bar = document.getElementById("hm_Subzone_Pill_Bar");
	if(!bar) { return; }
	const atlas_Id = (typeof resolve_World_Atlas_Node_ID === "function") ? resolve_World_Atlas_Node_ID(hub_Key) : "";
	const node = (atlas_Id && typeof DDO_WORLD_ATLAS_NODE_BY_ID !== "undefined") ? DDO_WORLD_ATLAS_NODE_BY_ID.get(atlas_Id) : null;
	if(!node || !Array.isArray(node.sub_Zones) || node.sub_Zones.length < 2)
	{
		bar.style.display = "none";
		bar.innerHTML = "";
		return;
	}
	const mapped = node.sub_Zones.filter(sz => is_Hub_Key_Mapped(sz));
	if(mapped.length < 2)
	{
		bar.style.display = "none";
		bar.innerHTML = "";
		return;
	}
	const pills = mapped.map(sz =>
	{
		const is_Cur = (sz === hub_Key);
		const safe_K = (typeof escape_JS_Single_Attr === "function") ? escape_JS_Single_Attr(sz) : escape_HTML_Attribute(sz).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
		const lbl = get_Hub_Manifest_Label(sz);
		return "<button type = \"button\" class = \"hm_Pass_Pill" + (is_Cur ? " is_Active" : "") + "\" onclick = \"on_Hub_Map_Hub_Changed('" + safe_K + "')\">" + escape_HTML_Attribute(lbl) + "</button>";
	});
	let extra_HTML = "";
	if((hub_Key === "Gianthold" || hub_Key === "Gianthold Camp") && typeof DDO_GIANTHOLD_FARSHIFT_POINTS !== "undefined" && typeof get_Gianthold_Farshift_Unlock_States === "function")
	{
		const gh_States = get_Gianthold_Farshift_Unlock_States();
		const gh_Chips = DDO_GIANTHOLD_FARSHIFT_POINTS.map(fp =>
		{
			const st = gh_States[fp.id] || { unlocked: false, mode: "auto", source: "" };
			const is_Unl = Boolean(st.unlocked);
			const safe_Id = escape_HTML_Attribute(fp.id).replace(/'/g, "\\'");
			const mode_Tag = st.mode === "auto" ? "" : (st.mode === "unlocked" ? " (Manual)" : " (Locked)");
			const tip_Txt = fp.label + " — " + (st.source || "") + ". Click to cycle Auto / Unlocked / Unavailable (Heroic unlocks carry over to Epic).";
			return "<button type = \"button\" class = \"hm_Farshift_Chip " + (is_Unl ? "is_Unlocked" : "is_Locked") + "\" onclick = \"cycle_Gianthold_Farshift_Override('" + safe_Id + "', false)\" title = \"" + escape_HTML_Attribute(tip_Txt) + "\">"
				+ (is_Unl ? "⚡ " : "🔒 ") + escape_HTML_Attribute(fp.short) + (is_Unl ? " ✓" : "") + mode_Tag
				+ "</button>";
		}).join("");
		extra_HTML = "<span class = \"hm_Subzone_Sep\">|</span><span class = \"hm_Pin_Filter_Label\" title = \"Gianthold Farshifter (Narkonk) unlock states — Heroic unlocks carry over to Epic and affect routing\">Farshifter:</span>" + gh_Chips;
	}
	bar.style.display = "flex";
	bar.innerHTML = "<span class = \"hm_Pin_Filter_Label\">Connected Zones:</span>" + pills.join("") + extra_HTML;
}

function populate_Hub_Map_Dropdowns()
{
	const keys = typeof get_All_Mapped_Hub_Keys === "function" ? get_All_Mapped_Hub_Keys() : [];
	if(!is_Hub_Key_Mapped(active_Hub_Map_Key) && keys.length > 0) { active_Hub_Map_Key = keys[0]; }
	populate_Hub_Map_Arrival_Dropdown();
}

function populate_Hub_Map_Arrival_Dropdown()
{
	const arr_Sel = document.getElementById("hm_Arrival_Select");
	const hub = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[active_Hub_Map_Key] : null;
	if(!arr_Sel) { return; }
	if(!hub)
	{
		arr_Sel.innerHTML = "<option value = \"\">Loading arrivals…</option>";
		return;
	}
	const prev = arr_Sel.value;
	const tp_Alias_Info = (typeof get_Hub_Teleport_Spawn_Gate_Alias_Map === "function")
		? get_Hub_Teleport_Spawn_Gate_Alias_Map(active_Hub_Map_Key)
		: { tp_To_Gate: new Map(), gate_To_TPs: new Map() };
	const portals = Array.isArray(hub.portals)
		? hub.portals.filter(p => !p.arrival_Only && !tp_Alias_Info.tp_To_Gate.has(p.key))
		: [];
	const gh_States = (active_Hub_Map_Key === "Gianthold" && typeof get_Gianthold_Farshift_Unlock_States === "function")
		? get_Gianthold_Farshift_Unlock_States()
		: null;
	const is_Locked_Portal = (p) =>
	{
		if(!gh_States || !p || !String(p.key || "").startsWith("__Farshift_")) { return false; }
		const fp = (typeof get_Gianthold_Farshift_Point_By_Portal_Key === "function") ? get_Gianthold_Farshift_Point_By_Portal_Key(p.key) : null;
		return Boolean(fp && gh_States[fp.id] && !gh_States[fp.id].unlocked);
	};
	arr_Sel.innerHTML = portals.map(p =>
	{
		const locked = is_Locked_Portal(p);
		const has_Aliased_TP = tp_Alias_Info.gate_To_TPs.has(p.key);
		const base_Lbl = has_Aliased_TP ? (p.label + " (Teleport Spawn)") : p.label;
		const lbl = locked ? ("🔒 " + base_Lbl + " (Unavailable)") : base_Lbl;
		return "<option value = \"" + escape_HTML_Attribute(p.key) + "\"" + (locked ? " disabled" : "") + ">" + escape_HTML_Attribute(lbl) + "</option>";
	}).join("");
	const prev_Aliased = tp_Alias_Info.tp_To_Gate.get(prev);
	const eff_Prev = prev_Aliased ? prev_Aliased.key : prev;
	const prev_P = portals.find(p => p.key === eff_Prev);
	const def_Aliased = hub.default_Arrival ? tp_Alias_Info.tp_To_Gate.get(hub.default_Arrival) : null;
	const eff_Def = def_Aliased ? def_Aliased.key : hub.default_Arrival;
	if(eff_Prev && prev_P && !is_Locked_Portal(prev_P)) { arr_Sel.value = eff_Prev; }
	else if(eff_Def && portals.some(p => p.key === eff_Def && !is_Locked_Portal(p))) { arr_Sel.value = eff_Def; }
	else
	{
		const first_Open = portals.find(p => !is_Locked_Portal(p));
		if(first_Open) { arr_Sel.value = first_Open.key; }
	}
}

let _hub_Quest_Rows_By_Lower_Name = null;
let _hub_Quest_Rows_Cache_Ref = null;
let _hub_Quest_Rows_Cache_Len = -1;

function _ensure_Hub_Quest_Rows_Index()
{
	if(_hub_Quest_Rows_By_Lower_Name && _hub_Quest_Rows_Cache_Ref === table_Body_Array && _hub_Quest_Rows_Cache_Len === table_Body_Array.length)
	{
		return _hub_Quest_Rows_By_Lower_Name;
	}
	const map = new Map();
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const lc = String(table_Body_Array[i].adventure_Name || "").toLowerCase();
		let arr = map.get(lc);
		if(!arr) { arr = []; map.set(lc, arr); }
		arr.push(i);
	}
	_hub_Quest_Rows_By_Lower_Name = map;
	_hub_Quest_Rows_Cache_Ref = table_Body_Array;
	_hub_Quest_Rows_Cache_Len = table_Body_Array.length;
	return map;
}

function resolve_All_Table_Rows_For_Hub_Quest(quest_Name)
{
	const idx_Map = _ensure_Hub_Quest_Rows_Index();
	const idxs = idx_Map.get(String(quest_Name || "").toLowerCase());
	if(!idxs || idxs.length === 0) { return []; }
	const matches = new Array(idxs.length);
	for(let k = 0; k < idxs.length; k++)
	{
		const i = idxs[k];
		const r = table_Body_Array[i];
		const is_Vis = Boolean(table_Row_Elements[i] && !table_Row_Elements[i].classList.contains("is_Filtered"));
		matches[k] = { idx: i, row: r, visible: is_Vis };
	}
	if(matches.length <= 1) { return matches; }
	const eff_Lvl = typeof get_Effective_Level === "function" ? get_Effective_Level() : 1;
	matches.sort((a, b) =>
	{
		if(a.visible !== b.visible) { return a.visible ? -1 : 1; }
		const da = Math.abs(Number(a.row.level || 0) - eff_Lvl);
		const db = Math.abs(Number(b.row.level || 0) - eff_Lvl);
		if(da !== db) { return da - db; }
		return Number(b.row.total_Weight_Over_Time || 0) - Number(a.row.total_Weight_Over_Time || 0);
	});
	return matches;
}

function build_Hub_Map_Quest_Entries(hub_Name)
{
	const hub = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[hub_Name] : null;
	if(!hub || !Array.isArray(hub.quests)) { return []; }
	const wl_Set = new Set(Array.isArray(wishlisted_Item_Keys) ? wishlisted_Item_Keys : []);
	const out = [];
	for(let i = 0; i < hub.quests.length; i++)
	{
		const q = hub.quests[i];
		let all_Matches = resolve_All_Table_Rows_For_Hub_Quest(q.name);
		let shared_Chain_Def = null;
		if(all_Matches.length === 0 && typeof get_Shared_Door_Chain_For_Pin === "function")
		{
			shared_Chain_Def = get_Shared_Door_Chain_For_Pin(hub_Name, q.name);
			if(shared_Chain_Def && Array.isArray(shared_Chain_Def.quests))
			{
				const seen_Idx = new Set();
				for(let ci = 0; ci < shared_Chain_Def.quests.length; ci++)
				{
					const sub_Matches = resolve_All_Table_Rows_For_Hub_Quest(shared_Chain_Def.quests[ci]);
					for(let sm = 0; sm < sub_Matches.length; sm++)
					{
						if(!seen_Idx.has(sub_Matches[sm].idx))
						{
							seen_Idx.add(sub_Matches[sm].idx);
							all_Matches.push(sub_Matches[sm]);
						}
					}
				}
			}
		}
		if(all_Matches.length === 0) { continue; }
		const match = all_Matches.find(m => !m.row.completed && m.row.skip_This_Life !== true) || all_Matches[0];
		const r = match.row;
		const r_ID = get_Row_ID(r);
		const tags = Array.isArray(r.quest_Tags) ? r.quest_Tags : [];
		const is_Extreme = all_Matches.some(m => Array.isArray(m.row.quest_Tags) && m.row.quest_Tags.some(t => /extreme challenge/i.test(t)));
		const is_Often_Skipped = tags.some(t => /often skipped/i.test(t));
		const ransack_Info = typeof get_Quest_Ransack_Info === "function" ? get_Quest_Ransack_Info(r) : { count: 0 };
		const is_Ransacked = Number(ransack_Info.count || 0) >= 7;
		const raid_Lock = typeof get_Raid_Lockout_Info === "function" ? get_Raid_Lockout_Info(r) : null;
		const is_Raid_Locked = Boolean(raid_Lock && raid_Lock.locked);
		const agg_Completed = shared_Chain_Def ? all_Matches.every(m => Boolean(m.row.completed)) : Boolean(r.completed);
		const agg_Skipped = shared_Chain_Def ? all_Matches.every(m => m.row.skip_This_Life === true) : (r.skip_This_Life === true);
		const agg_Forced = shared_Chain_Def ? all_Matches.some(m => m.row.force_Include_This_Life === true) : (r.force_Include_This_Life === true);
		const min_Entry_Lvl = typeof get_Quest_Min_Entry_Level === "function" ? get_Quest_Min_Entry_Level(r) : 1;
		const agg_Visible = shared_Chain_Def ? all_Matches.some(m => m.visible) : match.visible;
		const agg_WT = shared_Chain_Def
			? Math.max.apply(null, all_Matches.map(m => Number(m.row.total_Weight_Over_Time || 0)))
			: Number(r.total_Weight_Over_Time || 0);
		const agg_XP = shared_Chain_Def
			? all_Matches.reduce((acc, m) => acc + Number(m.row.total_Experience || 0), 0)
			: Number(r.total_Experience || 0);
		const agg_Time = shared_Chain_Def
			? all_Matches.reduce((acc, m) => acc + Number(m.row.total_Time || 0), 0)
			: Number(r.total_Time || 0);
		const agg_Favor = shared_Chain_Def
			? all_Matches.reduce((acc, m) => acc + Number(m.row.available_Favor || 0), 0)
			: Number(r.available_Favor || 0);
		// Aggregate unobtained wishlisted items across ALL tiers (Heroic + Epic/Legendary) matching this quest pin!
		const wl_Items = [];
		const wl_Seen = new Set();
		for(let mi = 0; mi < all_Matches.length; mi++)
		{
			const mr = all_Matches[mi].row;
			if(!Array.isArray(mr.available_Items)) { continue; }
			for(let k = 0; k < mr.available_Items.length; k++)
			{
				const it = mr.available_Items[k];
				const key = typeof get_Item_Key === "function" ? get_Item_Key(it) : "";
				if(key && wl_Set.has(key) && !wl_Seen.has(key))
				{
					const reg = ITEMS_BY_ID.get(key);
					if(!reg || !reg.obtained)
					{
						wl_Seen.add(key);
						const tier_Tag = (all_Matches.length > 1 && mr.adventure_Tier) ? (" (" + mr.adventure_Tier + ")") : "";
						wl_Items.push(it.name + tier_Tag);
					}
				}
			}
		}
		const lfm_Obj = typeof get_Live_LFM_For_Row === "function" ? get_Live_LFM_For_Row(r) : null;
		const dr_Text = typeof get_Quest_Modern_DR_Summary_Text === "function" ? get_Quest_Modern_DR_Summary_Text(r) : "";
		const dp = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(q) : { u: q.u, v: q.v };
		out.push({
			name: q.name,
			u: q.u,
			v: q.v,
			z: q.z,
			oz: q.oz,
			disp_U: dp.u,
			disp_V: dp.v,
			kind: q.kind || "door",
			containing_Area: q.containing_Area || "",
			indoor_Loads: Number(q.indoor_Loads || 0),
			indoor_Walk_Sec: Number(q.indoor_Walk_Sec || 0),
			row_Index: match.idx,
			row_ID: r_ID,
			row: r,
			visible: agg_Visible,
			completed: agg_Completed,
			skip_This_Life: agg_Skipped,
			force_Include_This_Life: agg_Forced,
			min_Entry_Lvl: min_Entry_Lvl,
			wt: agg_WT,
			xp: agg_XP,
			time: agg_Time,
			favor: agg_Favor,
			tags: tags,
			is_Extreme: is_Extreme,
			is_Often_Skipped: is_Often_Skipped,
			is_Ransacked: is_Ransacked,
			is_Raid_Locked: is_Raid_Locked,
			wishlist_Items: wl_Items,
			live_LFM: lfm_Obj,
			dr_Text: dr_Text,
			status: "standard",
			skip_Reason: "",
			not_Routed_Reason: "",
			route_Step: 0,
			global_Route_Step: 0,
			display_Step_Num: 0,
			shared_Chain_Label: shared_Chain_Def ? shared_Chain_Def.chain_Label : "",
			shared_Chain_Steps: []
		});
	}

	// Compute dynamic W/T thresholds among incomplete hub quests
	const rule = (document.getElementById("hm_Skip_Rule_Select") || {}).value || "bottom25";
	const map_Min_WT = Math.max(0, Number((document.getElementById("hm_Min_WT_Input") || {}).value || 0));
	const active_WTs = out.filter(e => !e.completed && !e.skip_This_Life && e.wt > 0).map(e => e.wt).sort((a, b) => a - b);
	const q25 = active_WTs.length > 0 ? active_WTs[Math.floor(active_WTs.length * 0.25)] : 0;
	const q50 = active_WTs.length > 0 ? active_WTs[Math.floor(active_WTs.length * 0.50)] : 0;
	const q70 = active_WTs.length > 0 ? active_WTs[Math.floor(active_WTs.length * 0.70)] : 0;

	for(let i = 0; i < out.length; i++)
	{
		const e = out[i];
		if(e.completed)
		{
			e.status = "completed";
			continue;
		}
		const reasons = [];
		if(e.skip_This_Life) { reasons.push("Skipped This Life"); }
		if(map_Min_WT > 0 && e.wt < map_Min_WT && e.wishlist_Items.length === 0) { reasons.push("Below Map Min W/T (" + map_Min_WT.toFixed(1) + ")"); }
		if(e.is_Often_Skipped) { reasons.push("Often Skipped tag"); }
		if(e.is_Ransacked) { reasons.push("7/7 Ransacked"); }
		if(e.is_Raid_Locked) { reasons.push("66h Raid Lockout"); }
		if(rule === "bottom25" && active_WTs.length >= 4 && e.wt <= q25 && e.wishlist_Items.length === 0)
		{
			reasons.push("Low W/T (bottom 25% in hub)");
		}
		else if(rule === "below_median" && active_WTs.length >= 2 && e.wt < q50 && e.wishlist_Items.length === 0)
		{
			reasons.push("Below hub median W/T");
		}
		else if(rule === "wt_05" && e.wt < 0.50 && e.wishlist_Items.length === 0)
		{
			reasons.push("W/T < 0.50");
		}
		else if(rule === "wt_10" && e.wt < 1.00 && e.wishlist_Items.length === 0)
		{
			reasons.push("W/T < 1.00");
		}
		// Note: Extreme Challenge is NEVER auto-marked as Skip — it gets a separate difficulty warning badge!
		if(e.force_Include_This_Life && !e.completed)
		{
			e.status = "recommended";
			e.skip_Reason = "";
		}
		else if(reasons.length > 0)
		{
			e.status = "skip";
			e.skip_Reason = reasons.join(" · ");
		}
		else if(e.wishlist_Items.length > 0 || (active_WTs.length > 0 && e.wt >= q70))
		{
			e.status = "recommended";
		}
		else
		{
			e.status = "standard";
		}
	}
	return out;
}

function get_Hub_Pass_Global_Step_Span(pass_Obj)
{
	if(!pass_Obj || !Array.isArray(pass_Obj.quests) || pass_Obj.quests.length === 0)
	{
		return { first: 0, last: 0, label: "" };
	}
	let first = Infinity;
	let last = 0;
	for(let i = 0; i < pass_Obj.quests.length; i++)
	{
		const n = Number(pass_Obj.quests[i] && pass_Obj.quests[i].step_Num || 0);
		if(n > 0)
		{
			if(n < first) { first = n; }
			if(n > last) { last = n; }
		}
	}
	if(!Number.isFinite(first) || last <= 0) { return { first: 0, last: 0, label: "" }; }
	return {
		first: first,
		last: last,
		label: first === last ? ("#" + first) : ("#" + first + "–" + last)
	};
}

function ensure_Active_Unified_Route_For_Navigation(route_Mode)
{
	const mode = route_Mode || "auto";
	let unified = (typeof get_Active_Unified_Route_Passes === "function") ? get_Active_Unified_Route_Passes(mode) : null;
	if(unified && Array.isArray(unified.passes) && unified.passes.length > 0)
	{
		return unified;
	}
	// Auto-generate a Full-Cycle route on demand so "Jump to Start Hub" always works cleanly on first click!
	if(mode !== "guide" && mode !== "none" && typeof compute_Full_Cycle_Route === "function")
	{
		const has_Exp_Lvl = (typeof has_Explicit_Level_Or_Character === "function") ? has_Explicit_Level_Or_Character() : true;
		const eff_Lvl = has_Exp_Lvl ? Math.max(1, Math.round(typeof get_Effective_Level === "function" ? get_Effective_Level() : 1)) : 1;
		const budget = eff_Lvl >= 20 ? "cycle_epic" : "cycle_heroic";
		const res = compute_Full_Cycle_Route({
			budget: budget,
			skip_Done: true,
			skip_Raids: true,
			skip_Ransack: true,
			flag_First: true
		});
		if(res && Array.isArray(res.steps) && res.steps.length > 0)
		{
			last_Generated_Optimal_Route = res;
			unified = get_Active_Unified_Route_Passes("optimal");
		}
	}
	return unified;
}

function jump_To_Route_Pass_By_Object(target_Pass, prev_Pass = null)
{
	if(!target_Pass || !target_Pass.hub) { return false; }
	const hub_Name = target_Pass.hub;
	const span = get_Hub_Pass_Global_Step_Span(target_Pass);
	const span_Txt = span.label ? (" (" + span.label + ")") : "";
	if(is_Hub_Key_Mapped(hub_Name))
	{
		hub_Map_User_Locked_View_Layer = true;
		active_Hub_Map_Key = hub_Name;
		active_Hub_Map_View_Layer = "hub";
		active_Hub_Map_Custom_Start_Pt = null;
		active_Hub_Map_Selected_Quest = "";
		if(typeof active_Hub_Map_Pass_Selections !== "undefined")
		{
			active_Hub_Map_Pass_Selections[hub_Name] = target_Pass.pass_Index;
		}
		reset_Hub_Map_Zoom_Pan();
		const pref_Arr = (prev_Pass && prev_Pass.exit_Next_Hub === hub_Name && prev_Pass.exit_Next_Arrival)
			? prev_Pass.exit_Next_Arrival
			: (prev_Pass && prev_Pass.hub ? prev_Pass.hub : "");
		if(pref_Arr) { _pending_Hub_Arrival_Hint = { hub: hub_Name, arrival_Key: pref_Arr }; }
		populate_Hub_Map_Dropdowns();
		render_Hub_Map_Tab();
		if(typeof show_Toast_Message === "function")
		{
			show_Toast_Message("🧭 Pass #" + target_Pass.pass_Num + ": " + hub_Name + span_Txt, 2600);
		}
		return true;
	}
	// Unmapped hub -> jump cleanly to World Atlas with that hub selected
	hub_Map_User_Locked_View_Layer = true;
	active_World_Atlas_Selected_Hub = hub_Name;
	active_Hub_Map_View_Layer = "world";
	render_Hub_Map_Tab();
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message("🧭 Pass #" + target_Pass.pass_Num + ": " + hub_Name + span_Txt + " (no street map yet — focused on World Atlas)", 3200);
	}
	return true;
}

function jump_To_Suggested_Route_Start_Hub()
{
	const src_El = document.getElementById(active_Hub_Map_View_Layer === "world" ? "hm_World_Route_Select" : "hm_Route_Source_Select");
	const route_Mode = (src_El && src_El.value && src_El.value !== "none" && src_El.value !== "wt_sweep") ? src_El.value : "auto";
	const unified = ensure_Active_Unified_Route_For_Navigation(route_Mode);
	if(unified && Array.isArray(unified.passes) && unified.passes.length > 0)
	{
		const start_Pass = unified.passes.find(p => !p.all_Done) || unified.passes[0];
		// If the active Hub route source dropdown was on "none" or "wt_sweep", switch to "auto" so the global route renders!
		const hub_Route_Sel = document.getElementById("hm_Route_Source_Select");
		if(hub_Route_Sel && (hub_Route_Sel.value === "none" || hub_Route_Sel.value === "wt_sweep"))
		{
			hub_Route_Sel.value = "auto";
		}
		return jump_To_Route_Pass_By_Object(start_Pass, null);
	}
	// Fallback if no quests qualify: jump to Marketplace or first mapped hub
	if(is_Hub_Key_Mapped("Marketplace"))
	{
		on_Hub_Map_Hub_Changed("Marketplace");
		if(typeof show_Toast_Message === "function")
		{
			show_Toast_Message("No active route steps matched current filters — opened Marketplace.", 2600);
		}
	}
	return false;
}

function navigate_Route_Hub_Pass(delta)
{
	const route_Mode = (document.getElementById("hm_Route_Source_Select") || {}).value || "auto";
	const unified = ensure_Active_Unified_Route_For_Navigation(route_Mode);
	if(!unified || !Array.isArray(unified.passes) || unified.passes.length === 0)
	{
		if(typeof show_Toast_Message === "function")
		{
			show_Toast_Message("No multi-hub route active yet — click '🎯 Start Hub' to build your route.", 2800);
		}
		return false;
	}
	const p_Info = typeof get_Selected_Hub_Pass_Info === "function" ? get_Selected_Hub_Pass_Info(active_Hub_Map_Key, route_Mode) : null;
	let cur_Idx = -1;
	if(p_Info && p_Info.selected_Pass)
	{
		cur_Idx = p_Info.selected_Pass.pass_Index;
	}
	else if(p_Info && Array.isArray(p_Info.hub_Passes) && p_Info.hub_Passes.length > 0)
	{
		cur_Idx = p_Info.hub_Passes[0].pass_Index;
	}
	else
	{
		const first_Open = unified.passes.findIndex(p => !p.all_Done);
		cur_Idx = first_Open >= 0 ? first_Open : 0;
		if(delta === 0) { return jump_To_Route_Pass_By_Object(unified.passes[cur_Idx], null); }
	}
	const target_Idx = cur_Idx + Number(delta || 0);
	if(target_Idx < 0 || target_Idx >= unified.passes.length) { return false; }
	const prev_P = delta > 0 ? unified.passes[cur_Idx] : null;
	return jump_To_Route_Pass_By_Object(unified.passes[target_Idx], prev_P);
}

function render_Hub_Route_Nav_And_Resource_Bars(route_Info, total_Route_Sec)
{
	const prev_Btn = document.getElementById("hm_Prev_Hub_Btn");
	const next_Btn = document.getElementById("hm_Next_Hub_Btn");
	const pos_Lbl = document.getElementById("hm_Hub_Route_Pos_Label");
	const start_Btn = document.getElementById("hm_Jump_Start_Hub_Btn");
	const res_Bar = document.getElementById("hm_Route_Resource_Bar");

	const p_Info = route_Info && route_Info.pass_Info ? route_Info.pass_Info : null;
	const unified = p_Info && p_Info.unified ? p_Info.unified : null;
	const all_Passes = (unified && Array.isArray(unified.passes)) ? unified.passes : [];
	const sel_Pass = route_Info && route_Info.selected_Pass ? route_Info.selected_Pass : null;
	const total_Steps = (unified && Array.isArray(unified.steps)) ? unified.steps.length : 0;

	if(all_Passes.length > 0)
	{
		const first_Open_Pass = all_Passes.find(p => !p.all_Done) || all_Passes[0];
		const start_Span = get_Hub_Pass_Global_Step_Span(first_Open_Pass);
		if(start_Btn)
		{
			start_Btn.title = "Jump to suggested starting hub: Pass #" + first_Open_Pass.pass_Num + " · " + first_Open_Pass.hub + (start_Span.label ? (" (" + start_Span.label + ")") : "");
		}
		const cur_Idx = sel_Pass
			? sel_Pass.pass_Index
			: ((p_Info && p_Info.hub_Passes && p_Info.hub_Passes.length > 0) ? p_Info.hub_Passes[0].pass_Index : -1);
		const prev_P = cur_Idx > 0 ? all_Passes[cur_Idx - 1] : null;
		const next_P = (cur_Idx >= 0 && cur_Idx < all_Passes.length - 1) ? all_Passes[cur_Idx + 1] : null;

		if(prev_Btn)
		{
			if(prev_P)
			{
				const sp = get_Hub_Pass_Global_Step_Span(prev_P);
				const map_Mark = is_Hub_Key_Mapped(prev_P.hub) ? "" : " 🌐";
				prev_Btn.disabled = false;
				prev_Btn.textContent = "◀ " + prev_P.hub + (sp.label ? (" (" + sp.label + ")") : "") + map_Mark;
				prev_Btn.title = "Previous Hub Pass (#" + prev_P.pass_Num + " of " + all_Passes.length + "): " + prev_P.hub + (sp.label ? (" · Steps " + sp.label) : "");
			}
			else
			{
				prev_Btn.disabled = true;
				prev_Btn.textContent = "◀ Prev Hub";
				prev_Btn.title = cur_Idx === 0 ? "You are on the first hub pass of the route" : "Jump to Start Hub to step through hub passes";
			}
		}
		if(next_Btn)
		{
			if(next_P)
			{
				const sp = get_Hub_Pass_Global_Step_Span(next_P);
				const map_Mark = is_Hub_Key_Mapped(next_P.hub) ? "" : " 🌐";
				next_Btn.disabled = false;
				next_Btn.textContent = next_P.hub + (sp.label ? (" (" + sp.label + ")") : "") + map_Mark + " ▶";
				next_Btn.title = "Next Hub Pass (#" + next_P.pass_Num + " of " + all_Passes.length + "): " + next_P.hub + (sp.label ? (" · Steps " + sp.label) : "") + (sel_Pass && sel_Pass.exit_Method ? (" via " + sel_Pass.exit_Method) : "");
			}
			else
			{
				next_Btn.disabled = true;
				next_Btn.textContent = "Next Hub ▶";
				next_Btn.title = cur_Idx === all_Passes.length - 1 ? "You are on the final hub pass of the route" : "Jump to Start Hub to step through hub passes";
			}
		}
		if(pos_Lbl)
		{
			if(sel_Pass)
			{
				const cur_Span = get_Hub_Pass_Global_Step_Span(sel_Pass);
				pos_Lbl.innerHTML = "<strong>Hub Pass " + sel_Pass.pass_Num + " / " + all_Passes.length + "</strong>"
					+ (cur_Span.label ? (" · Steps <strong>" + cur_Span.label + "</strong> of " + total_Steps) : "");
			}
			else if(p_Info && p_Info.hub_Passes && p_Info.hub_Passes.length > 0)
			{
				pos_Lbl.innerHTML = "<strong>All " + p_Info.hub_Passes.length + " Passes</strong> in " + escape_HTML_Attribute(active_Hub_Map_Key) + " (" + total_Steps + " total route steps)";
			}
			else
			{
				pos_Lbl.innerHTML = "<span class = \"pl_Sub_Hint\">Hub not in active route · Start: <strong>" + escape_HTML_Attribute(first_Open_Pass.hub) + "</strong> " + escape_HTML_Attribute(start_Span.label) + "</span>";
			}
		}
	}
	else
	{
		if(prev_Btn) { prev_Btn.disabled = true; prev_Btn.textContent = "◀ Prev Hub"; prev_Btn.title = "Generate a Full-Cycle route or click 🎯 Start Hub"; }
		if(next_Btn) { next_Btn.disabled = true; next_Btn.textContent = "Next Hub ▶"; next_Btn.title = "Generate a Full-Cycle route or click 🎯 Start Hub"; }
		if(pos_Lbl) { pos_Lbl.innerHTML = "<span class = \"pl_Sub_Hint\">Standalone hub sweep (local #1–N) · Click <strong>🎯 Start Hub</strong> for full multi-hub numbered route</span>"; }
	}

	// Render Resource, Buff & Service Reminder Strip (active quest time, XP pot/Guild Buff reminders, Trainers/Bank/Favor/Sagas on this pass!)
	if(res_Bar)
	{
		const pills = [];
		// 1. Live Active Quest/Wilderness Time & Buff pause indicator
		if(typeof active_Time_Log !== "undefined" && active_Time_Log)
		{
			const sess_M = (Number(active_Time_Log.session_Quest_Min || 0) + Number(active_Time_Log.session_Wilderness_Min || 0)).toFixed(1);
			const life_M = (Number(active_Time_Log.life_Quest_Min || 0) + Number(active_Time_Log.life_Wilderness_Min || 0)).toFixed(1);
			pills.push("<span class = \"hm_Res_Pill is_Time\" title = \"Guild Airship Buffs and XP Potions ONLY tick down inside quests &amp; wilderness areas and pause automatically in public hubs\">⏱ Quest/Wild Active: <strong>" + sess_M + "m</strong> sess · <strong>" + life_M + "m</strong> life <span class = \"hm_Res_Muted\">(Paused in public)</span></span>");
			if(active_Time_Log.xp_Pot_Active)
			{
				const rem_M = Math.max(0, Number(active_Time_Log.xp_Pot_Remaining_Min || 0));
				pills.push("<span class = \"hm_Res_Pill" + (rem_M <= 15 ? " is_Warn" : " is_Buff") + "\">🧪 XP Pot: <strong>" + rem_M.toFixed(0) + "m</strong> left</span>");
			}
			if(active_Time_Log.guild_Buff_Active)
			{
				const g_Rem = Math.max(0, Number(active_Time_Log.guild_Buff_Remaining_Min || 0));
				pills.push("<span class = \"hm_Res_Pill" + (g_Rem <= 20 ? " is_Warn" : " is_Buff") + "\">⛵ Guild Buffs: <strong>" + g_Rem.toFixed(0) + "m</strong> left</span>");
			}
		}
		// 2. Full-Cycle Pass Estimates (active time in pass, buff/pot remaining at pass end, scheduled service stops!)
		if(sel_Pass && Array.isArray(sel_Pass.quests) && sel_Pass.quests.length > 0)
		{
			const last_Q = sel_Pass.quests[sel_Pass.quests.length - 1];
			let pass_Active_M = 0;
			let pot_Expires_Here = false;
			for(let i = 0; i < sel_Pass.quests.length; i++)
			{
				pass_Active_M += Number(sel_Pass.quests[i].quest_Active_Min || (sel_Pass.quests[i].row && sel_Pass.quests[i].row.base_Time && sel_Pass.quests[i].row.base_Time[active_Timing_Profile_Name]) || 0);
				if(sel_Pass.quests[i].xp_Pot_Expired_Here) { pot_Expires_Here = true; }
			}
			if(pass_Active_M > 0)
			{
				pills.push("<span class = \"hm_Res_Pill\" title = \"Estimated active in-quest timer consumed across this hub pass (public hub transit pauses buffs)\">⚔ Pass Active Time: <strong>~" + pass_Active_M.toFixed(1) + "m</strong></span>");
			}
			if(last_Q && last_Q.buff_Min_Left !== undefined)
			{
				const b_Left = Number(last_Q.buff_Min_Left);
				pills.push("<span class = \"hm_Res_Pill" + (b_Left <= 30 ? " is_Warn" : " is_Buff") + "\" title = \"Projected Guild Airship buff time left after completing this hub pass\">⛵ Est. Buffs After Pass: <strong>" + Math.max(0, b_Left) + "m</strong></span>");
			}
			if(pot_Expires_Here)
			{
				pills.push("<span class = \"hm_Res_Pill is_Warn\" title = \"An active XP Elixir boundary lands during this hub pass — good checkpoint to pop a fresh potion!\">🧪 XP Pot Boundary in Pass</span>");
			}
			if(Array.isArray(sel_Pass.services) && sel_Pass.services.length > 0)
			{
				const svc_Icon = { trainer: "🎓", bank: "🏦", start_prep: "🏦", shop: "💰", airship_buff: "⛵", favor_pickup: "🏆", saga_claim: "📜" };
				for(let si = 0; si < sel_Pass.services.length; si++)
				{
					const sv = sel_Pass.services[si];
					const ic = svc_Icon[sv.service_Kind] || "•";
					const sv_Title = sv.title || sv.label || sv.service_Kind || "Service Stop";
					const cls = (sv.service_Kind === "airship_buff" || sv.service_Kind === "bank") ? " is_Warn" : " is_Svc";
					pills.push("<span class = \"hm_Res_Pill" + cls + "\" title = \"" + escape_HTML_Attribute((sv.detail || sv_Title) + (sv.hub ? (" (" + sv.hub + ")") : "")) + "\">" + ic + " " + escape_HTML_Attribute(sv_Title) + "</span>");
				}
			}
		}
		if(pills.length > 0)
		{
			pills.push("<button type = \"button\" class = \"inline_Small_Button hm_Res_Cfg_Btn\" onclick = \"open_Planners_Modal('proximity')\" title = \"Open Full-Cycle Route, Airship Buffs, Inventory Bags, XP Stones &amp; Dynamic Saga Settings\">⚙ Cycle &amp; Buffs</button>");
			res_Bar.style.display = "flex";
			res_Bar.innerHTML = pills.join("");
		}
		else
		{
			res_Bar.style.display = "none";
		}
	}
}

function build_Hub_Map_Sweep_Sequence(hub_Name, entries, start_Pt, route_Mode, mob_Cfg = null, mid_TP_Options = [])
{
	if(route_Mode === "none" || !entries || entries.length === 0) { return { label: "None", steps: [], pass_Info: null, selected_Pass: null, total_Route_Steps: 0, is_Global_Numbered: false }; }
	const by_Row_ID = new Map(entries.map(e => [e.row_ID, e]));
	const by_Name = new Map(entries.map(e => [e.name.toLowerCase(), e]));
	const scope_Val = (document.getElementById("hm_Hub_Route_Scope_Select") || {}).value || "until_exit";

	const eff_Lvl_For_Forced = (typeof get_Effective_Level === "function") ? Math.max(1, Math.round(get_Effective_Level())) : 1;
	const has_Exp_Lvl_For_Forced = (typeof has_Explicit_Level_Or_Character === "function") ? has_Explicit_Level_Or_Character() : true;
	const is_Forced_Enterable = (e) => Boolean(e && e.force_Include_This_Life && !e.completed && (!has_Exp_Lvl_For_Forced || eff_Lvl_For_Forced >= Number(e.min_Entry_Lvl || 1)));

	const splice_Missing_Forced_Quests = (seq_Arr) =>
	{
		const seq = Array.isArray(seq_Arr) ? seq_Arr.slice() : [];
		const in_Seq_Names = new Set(seq.map(x => x.name.toLowerCase()));
		const forced_Missing = entries.filter(e => is_Forced_Enterable(e) && !in_Seq_Names.has(e.name.toLowerCase()));
		if(forced_Missing.length === 0) { return seq; }
		const eff_Mob = mob_Cfg || ((travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS);
		const origin = start_Pt || (seq.length > 0 ? seq[0] : forced_Missing[0]);
		const origin_Is_Q = Boolean(start_Pt && start_Pt.is_Quest);
		const to_Insert = [];
		const seen_Ins = new Set();
		const push_With_Prereqs = (item) =>
		{
			const k = item.name.toLowerCase();
			if(in_Seq_Names.has(k) || seen_Ins.has(k)) { return; }
			if(typeof get_Effective_Flagging_Prereqs_For_Quest === "function")
			{
				const prs = get_Effective_Flagging_Prereqs_For_Quest(item.name, false);
				if(Array.isArray(prs))
				{
					for(let p = 0; p < prs.length; p++)
					{
						const pr_E = by_Name.get(String(prs[p] || "").toLowerCase());
						if(pr_E && !pr_E.completed) { push_With_Prereqs(pr_E); }
					}
				}
			}
			seen_Ins.add(k);
			to_Insert.push(item);
		};
		for(let i = 0; i < forced_Missing.length; i++) { push_With_Prereqs(forced_Missing[i]); }
		for(let ti = 0; ti < to_Insert.length; ti++)
		{
			const q = to_Insert[ti];
			let min_Pos = 0;
			if(typeof get_Effective_Flagging_Prereqs_For_Quest === "function")
			{
				const prs = get_Effective_Flagging_Prereqs_For_Quest(q.name, false);
				if(Array.isArray(prs))
				{
					for(let p = 0; p < prs.length; p++)
					{
						const p_LC = String(prs[p] || "").toLowerCase();
						const idx_P = seq.findIndex(s => s.name.toLowerCase() === p_LC);
						if(idx_P >= 0 && idx_P + 1 > min_Pos) { min_Pos = idx_P + 1; }
					}
				}
			}
			let best_Pos = seq.length;
			let best_Delta = Infinity;
			for(let pos = min_Pos; pos <= seq.length; pos++)
			{
				const p_Prev = (pos === 0) ? origin : seq[pos - 1];
				const prev_Is_Q = (pos === 0) ? origin_Is_Q : true;
				const t_In = compute_Hub_Optimal_Leg(hub_Name, p_Prev, q, eff_Mob, mid_TP_Options, prev_Is_Q).seconds;
				let delta = t_In;
				if(pos < seq.length)
				{
					const t_Out = compute_Hub_Optimal_Leg(hub_Name, q, seq[pos], eff_Mob, mid_TP_Options, true).seconds;
					const t_Skip = compute_Hub_Optimal_Leg(hub_Name, p_Prev, seq[pos], eff_Mob, mid_TP_Options, prev_Is_Q).seconds;
					delta = Math.max(0, (t_In + t_Out) - t_Skip);
				}
				if(delta < best_Delta) { best_Delta = delta; best_Pos = pos; }
			}
			seq.splice(best_Pos, 0, q);
			in_Seq_Names.add(q.name.toLowerCase());
		}
		return seq;
	};

	const apply_Hub_Scope_Slice = (seq_Arr) =>
	{
		if(scope_Val === "next_5") { return seq_Arr.slice(0, 5); }
		if(scope_Val === "next_10") { return seq_Arr.slice(0, 10); }
		return seq_Arr;
	};

	const try_Unified_Passes = (src_Mode) =>
	{
		if(typeof get_Selected_Hub_Pass_Info !== "function") { return null; }
		const p_Info = get_Selected_Hub_Pass_Info(hub_Name, src_Mode);
		if(!p_Info || !p_Info.unified || !Array.isArray(p_Info.unified.passes) || p_Info.unified.passes.length === 0) { return null; }
		if(!p_Info.hub_Passes || p_Info.hub_Passes.length === 0) { return null; }
		const use_All = (scope_Val === "all_hub") || (p_Info.selected_Mode === "all");
		const target_Passes = use_All ? p_Info.hub_Passes : (p_Info.selected_Pass ? [p_Info.selected_Pass] : []);
		const seq = [];
		const seen = new Set();
		const allow_Done = Boolean(p_Info.selected_Pass && p_Info.selected_Pass.all_Done);
		for(let p = 0; p < target_Passes.length; p++)
		{
			const qs = target_Passes[p].quests || [];
			for(let i = 0; i < qs.length; i++)
			{
				const st = qs[i];
				const q_Name_Raw = String(st.row && st.row.adventure_Name || "");
				let bound_Chain = (typeof find_Shared_Door_Binding_For_Quest === "function") ? find_Shared_Door_Binding_For_Quest(hub_Name, q_Name_Raw) : null;
				let e = by_Row_ID.get(st.row_ID) || by_Name.get(q_Name_Raw.toLowerCase());
				if(!e && bound_Chain)
				{
					e = by_Name.get(bound_Chain.door_Name.toLowerCase()) || (entries.length === 1 ? entries[0] : null);
				}
				if(e && !e.skip_This_Life && (!e.completed || allow_Done))
				{
					const st_Num = Number(st.step_Num || 0);
					if(bound_Chain)
					{
						e.shared_Chain_Label = bound_Chain.chain_Label;
						e.shared_Chain_Steps.push({ step_Num: st_Num, name: q_Name_Raw, row_ID: st.row_ID });
					}
					if(!seen.has(e.name))
					{
						seen.add(e.name);
						e.global_Route_Step = st_Num;
						seq.push(e);
					}
				}
			}
		}
		// If this wilderness/hub has a single shared chain dungeon entrance (e.g. Tangleroot Gorge -> Splinterskull), route the pass to that entrance!
		if(seq.length === 0 && entries.length === 1 && target_Passes.length > 0 && target_Passes[0].quests && target_Passes[0].quests.length > 0)
		{
			const shared_E = entries[0];
			const first_Q = target_Passes[0].quests[0];
			shared_E.global_Route_Step = Number(first_Q.step_Num || 0);
			seq.push(shared_E);
		}
		const sliced = apply_Hub_Scope_Slice(splice_Missing_Forced_Quests(seq));
		const base_Lbl = p_Info.unified ? p_Info.unified.label : "Route";
		const span_Info = p_Info.selected_Pass ? get_Hub_Pass_Global_Step_Span(p_Info.selected_Pass) : { label: "" };
		const scope_Tag = scope_Val === "next_5" ? " · Next 5" : (scope_Val === "next_10" ? " · Next 10" : "");
		const pass_Lbl = use_All
			? (base_Lbl + " (All " + p_Info.hub_Passes.length + " Passes)")
			: (base_Lbl + " · Pass #" + p_Info.selected_Pass.pass_Num + " (L" + p_Info.selected_Pass.level_Start + (p_Info.selected_Pass.level_End > p_Info.selected_Pass.level_Start ? ("–" + p_Info.selected_Pass.level_End) : "") + (span_Info.label ? (" · " + span_Info.label) : "") + ")" + scope_Tag);
		return {
			label: pass_Lbl,
			steps: sliced,
			pass_Info: p_Info,
			selected_Pass: use_All ? null : p_Info.selected_Pass,
			total_Route_Steps: p_Info.unified && Array.isArray(p_Info.unified.steps) ? p_Info.unified.steps.length : 0,
			is_Global_Numbered: true
		};
	};

	const try_Guide = () =>
	{
		const up = try_Unified_Passes("guide");
		if(up) { return up; }
		const g = typeof get_Active_Quest_Guide === "function" ? get_Active_Quest_Guide() : null;
		if(!g || !Array.isArray(g.steps)) { return null; }
		const done_Arr = (typeof guide_Step_Done_Map !== "undefined" && guide_Step_Done_Map[g.id]) ? guide_Step_Done_Map[g.id] : [];
		const seq = [];
		const seen = new Set();
		for(let i = 0; i < g.steps.length; i++)
		{
			if(done_Arr[i]) { continue; }
			const st = g.steps[i];
			const e = by_Row_ID.get(st.row_ID);
			if(e && !e.completed && !e.skip_This_Life && !seen.has(e.name))
			{
				seen.add(e.name);
				e.global_Route_Step = i + 1;
				seq.push(e);
			}
		}
		const sliced = apply_Hub_Scope_Slice(splice_Missing_Forced_Quests(seq));
		return sliced.length > 0 ? { label: "Guide: " + g.name, steps: sliced, pass_Info: null, selected_Pass: null, total_Route_Steps: g.steps.length, is_Global_Numbered: true } : null;
	};

	const try_Optimal = () =>
	{
		const up = try_Unified_Passes("optimal");
		if(up) { return up; }
		if(!last_Generated_Optimal_Route || !Array.isArray(last_Generated_Optimal_Route.steps)) { return null; }
		const seq = [];
		const seen = new Set();
		for(let i = 0; i < last_Generated_Optimal_Route.steps.length; i++)
		{
			const st = last_Generated_Optimal_Route.steps[i];
			const e = by_Row_ID.get(st.row_ID) || by_Name.get(String(st.row && st.row.adventure_Name || "").toLowerCase());
			if(e && !e.completed && !e.skip_This_Life && !seen.has(e.name))
			{
				seen.add(e.name);
				e.global_Route_Step = Number(st.step_Num || (i + 1));
				seq.push(e);
			}
		}
		const sliced = apply_Hub_Scope_Slice(splice_Missing_Forced_Quests(seq));
		return sliced.length > 0 ? { label: "Suggested Optimal Route", steps: sliced, pass_Info: null, selected_Pass: null, total_Route_Steps: last_Generated_Optimal_Route.steps.length, is_Global_Numbered: true } : null;
	};

	const build_WT_Sweep = () =>
	{
		// Include ALL non-skipped incomplete quests in the hub (no artificial 10-quest cap!),
		// ALWAYS pull in enterable forced quests + their incomplete in-hub flagging prerequisites,
		// block quests whose required in-hub prerequisite is skipped this life,
		// order with precedence-aware 2-Opt, and prune low marginal W/T outliers!
		const vis_Only = Boolean((document.getElementById("hm_Visible_Only_Cb") || {}).checked);
		const is_Below_Min_Entry = (e) => Boolean(e && e.force_Include_This_Life && !e.completed && has_Exp_Lvl_For_Forced && eff_Lvl_For_Forced < Number(e.min_Entry_Lvl || 1));
		let pool = entries.filter(e => !e.completed && !is_Below_Min_Entry(e) && ((e.skip_This_Life !== true && e.status !== "skip" && (!vis_Only || e.visible)) || is_Forced_Enterable(e)));
		if(pool.length === 0)
		{
			pool = entries.filter(e => !e.completed && !is_Below_Min_Entry(e) && ((e.skip_This_Life !== true && e.status !== "skip") || is_Forced_Enterable(e)));
		}
		// Flag awaiting min-entry-level forced quests cleanly
		for(let i = 0; i < entries.length; i++)
		{
			const e = entries[i];
			if(is_Below_Min_Entry(e))
			{
				e.not_Routed_Reason = "🎯 Forced Quest — awaiting Min Level L" + e.min_Entry_Lvl + " (currently L" + eff_Lvl_For_Forced + ")";
			}
		}
		// Resolve in-hub flagging prerequisites for pool entries
		const required_Prereq_Names = new Set();
		if(typeof get_Effective_Flagging_Prereqs_For_Quest === "function")
		{
			const pool_Names = new Set(pool.map(e => e.name.toLowerCase()));
			let changed = true;
			while(changed)
			{
				changed = false;
				const cur_Pool = pool.slice();
				for(let i = cur_Pool.length - 1; i >= 0; i--)
				{
					const e = cur_Pool[i];
					const prs = get_Effective_Flagging_Prereqs_For_Quest(e.name, false);
					if(!Array.isArray(prs) || prs.length === 0) { continue; }
					let blocked_By_Skip = "";
					for(let p = 0; p < prs.length; p++)
					{
						const pr_E = by_Name.get(String(prs[p] || "").toLowerCase());
						if(!pr_E || pr_E.completed) { continue; }
						if(pr_E.skip_This_Life && !is_Forced_Enterable(e))
						{
							blocked_By_Skip = pr_E.name;
							break;
						}
						if(!pool_Names.has(pr_E.name.toLowerCase()))
						{
							pool.push(pr_E);
							pool_Names.add(pr_E.name.toLowerCase());
							changed = true;
						}
						required_Prereq_Names.add(pr_E.name.toLowerCase());
					}
					if(blocked_By_Skip)
					{
						e.not_Routed_Reason = "Requires skipped prerequisite: " + blocked_By_Skip;
						pool = pool.filter(x => x !== e);
						pool_Names.delete(e.name.toLowerCase());
					}
				}
			}
		}
		if(pool.length === 0)
		{
			const p_Ctx0 = (typeof get_Selected_Hub_Pass_Info === "function") ? get_Selected_Hub_Pass_Info(hub_Name, "auto") : null;
			return { label: "No incomplete quests", steps: [], pass_Info: p_Ctx0, selected_Pass: p_Ctx0 ? p_Ctx0.selected_Pass : null, total_Route_Steps: 0, is_Global_Numbered: false };
		}

		const origin = start_Pt || { u: pool[0].u, v: pool[0].v };
		const origin_Is_Q = Boolean(start_Pt && start_Pt.is_Quest);
		const eff_Mob = mob_Cfg || ((travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS);
		let seq = order_Hub_Points_With_2Opt(hub_Name, origin, pool, eff_Mob, mid_TP_Options, origin_Is_Q);

		// Marginal detour check: compare each stop's W / (RunTime + DetourTransitMin) against the active Skip Rule floor
		const rule = (document.getElementById("hm_Skip_Rule_Select") || {}).value || "bottom25";
		const active_WTs = entries.filter(e => !e.completed && e.wt > 0).map(e => e.wt).sort((a, b) => a - b);
		let floor_WT = 0;
		if(rule === "bottom25" && active_WTs.length >= 4) { floor_WT = active_WTs[Math.floor(active_WTs.length * 0.25)]; }
		else if(rule === "below_median" && active_WTs.length >= 2) { floor_WT = active_WTs[Math.floor(active_WTs.length * 0.50)]; }
		else if(rule === "wt_05") { floor_WT = 0.50; }
		else if(rule === "wt_10") { floor_WT = 1.00; }

		if(floor_WT > 0 && seq.length >= 3)
		{
			let pruned = true;
			while(pruned && seq.length >= 3)
			{
				pruned = false;
				// Recompute which quests are currently needed as prereqs by anything still in seq
				const protected_Prereqs = new Set();
				if(typeof get_Effective_Flagging_Prereqs_For_Quest === "function")
				{
					for(let si = 0; si < seq.length; si++)
					{
						const prs = get_Effective_Flagging_Prereqs_For_Quest(seq[si].name, false);
						if(Array.isArray(prs)) { for(let k = 0; k < prs.length; k++) { protected_Prereqs.add(String(prs[k] || "").toLowerCase()); } }
					}
				}
				let worst_Idx = -1;
				let worst_Marg = Infinity;
				let worst_Detour_Sec = 0;
				for(let i = 0; i < seq.length; i++)
				{
					const q = seq[i];
					if(q.wishlist_Items && q.wishlist_Items.length > 0) { continue; }
					if(is_Forced_Enterable(q)) { continue; }
					if(protected_Prereqs.has(q.name.toLowerCase())) { continue; }
					const p_Prev = (i === 0) ? origin : seq[i - 1];
					const prev_Is_Q = (i === 0) ? origin_Is_Q : true;
					const t_In = compute_Hub_Optimal_Leg(hub_Name, p_Prev, q, eff_Mob, mid_TP_Options, prev_Is_Q).seconds;
					let detour_Sec = t_In;
					if(i < seq.length - 1)
					{
						const t_Out = compute_Hub_Optimal_Leg(hub_Name, q, seq[i + 1], eff_Mob, mid_TP_Options, true).seconds;
						const t_Skip = compute_Hub_Optimal_Leg(hub_Name, p_Prev, seq[i + 1], eff_Mob, mid_TP_Options, prev_Is_Q).seconds;
						detour_Sec = Math.max(0, (t_In + t_Out) - t_Skip);
					}
					const detour_Min = detour_Sec / 60.0;
					// Compare apples-to-apples against floor_WT using the same total Weight basis as q.wt!
					const q_Total_W = q.wt * Math.max(0.1, q.time);
					const marg_WT = q_Total_W / Math.max(0.1, q.time + detour_Min);
					if(marg_WT < floor_WT && marg_WT < worst_Marg)
					{
						worst_Marg = marg_WT;
						worst_Idx = i;
						worst_Detour_Sec = detour_Sec;
					}
				}
				if(worst_Idx !== -1)
				{
					const dropped = seq.splice(worst_Idx, 1)[0];
					if(dropped)
					{
						dropped.not_Routed_Reason = "Pruned by road detour (+" + Math.round(worst_Detour_Sec) + "s detour drops effective W/T from " + dropped.wt.toFixed(2) + " to " + worst_Marg.toFixed(2) + ", below " + floor_WT.toFixed(2) + " floor)";
					}
					seq = order_Hub_Points_With_2Opt(hub_Name, origin, seq, eff_Mob, mid_TP_Options, origin_Is_Q);
					pruned = true;
				}
			}
		}
		const sliced = apply_Hub_Scope_Slice(seq);
		// Attach unified pass_Info even in fallback so Prev/Next/Start Hub buttons stay contextually aware!
		const p_Ctx = (typeof get_Selected_Hub_Pass_Info === "function") ? get_Selected_Hub_Pass_Info(hub_Name, "auto") : null;
		return { label: "Optimal Full-Hub Sweep (" + sliced.length + " qualifying quests)", steps: sliced, pass_Info: p_Ctx, selected_Pass: null, total_Route_Steps: 0, is_Global_Numbered: false };
	};

	if(route_Mode === "guide") { return try_Guide() || { label: "No remaining steps in active guide for this hub", steps: [], pass_Info: (typeof get_Selected_Hub_Pass_Info === "function" ? get_Selected_Hub_Pass_Info(hub_Name, "guide") : null), selected_Pass: null, total_Route_Steps: 0, is_Global_Numbered: false }; }
	if(route_Mode === "optimal") { return try_Optimal() || { label: "Generate an Optimal Route first (or click 🎯 Start Hub)", steps: [], pass_Info: (typeof get_Selected_Hub_Pass_Info === "function" ? get_Selected_Hub_Pass_Info(hub_Name, "optimal") : null), selected_Pass: null, total_Route_Steps: 0, is_Global_Numbered: false }; }
	if(route_Mode === "wt_sweep") { return build_WT_Sweep(); }
	return try_Guide() || try_Optimal() || build_WT_Sweep();
}

function normalize_Quest_Rule_Key(name)
{
	return String(name || "").toLowerCase().replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function get_Quest_Bestow_Rule(quest_Name)
{
	if(typeof DDO_QUEST_BESTOW_RULES === "undefined" || !DDO_QUEST_BESTOW_RULES || !quest_Name) { return null; }
	const k = normalize_Quest_Rule_Key(quest_Name);
	if(DDO_QUEST_BESTOW_RULES[k]) { return DDO_QUEST_BESTOW_RULES[k]; }
	// Strip Heroic/Epic/Legendary suffixes if present
	const stripped = k.replace(/\s+(?:heroic|epic|legendary)$/, "").trim();
	return DDO_QUEST_BESTOW_RULES[stripped] || null;
}

function get_Hub_Quest_Giver_Nodes(hub_Name)
{
	if(typeof DDO_HUB_QUEST_GIVERS === "undefined" || !DDO_HUB_QUEST_GIVERS || !hub_Name) { return []; }
	return Array.isArray(DDO_HUB_QUEST_GIVERS[hub_Name]) ? DDO_HUB_QUEST_GIVERS[hub_Name] : [];
}

function find_Hub_NPC_For_Quest_Role(hub_Name, npc_Name, quest_Name, role = "pickup")
{
	const list = get_Hub_Quest_Giver_Nodes(hub_Name);
	if(list.length === 0) { return null; }
	const target_NPC = String(npc_Name || "").trim().toLowerCase();
	if(target_NPC)
	{
		for(let i = 0; i < list.length; i++)
		{
			if(String(list[i].name || "").trim().toLowerCase() === target_NPC) { return list[i]; }
		}
		// Partial title match (e.g., "Sigmund Bauerson, Tavernkeep" vs "Sigmund Bauerson")
		const base_NPC = target_NPC.split(",")[0].trim();
		for(let i = 0; i < list.length; i++)
		{
			const cand = String(list[i].name || "").trim().toLowerCase();
			if(cand.split(",")[0].trim() === base_NPC) { return list[i]; }
		}
	}
	const q_Key = normalize_Quest_Rule_Key(quest_Name);
	if(!q_Key) { return null; }
	const field = (role === "turn_in") ? "turn_In_Quests" : "quests";
	for(let i = 0; i < list.length; i++)
	{
		const arr = Array.isArray(list[i][field]) ? list[i][field] : [];
		for(let k = 0; k < arr.length; k++)
		{
			if(normalize_Quest_Rule_Key(arr[k]) === q_Key) { return list[i]; }
		}
	}
	return null;
}

function get_Indoor_Containing_Overhead_Sec(pt, time_Rules, prev_Pt = null)
{
	if(!pt) { return 0; }
	const rules = time_Rules || (typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS);
	const load_Sec = Math.max(0, Number(rules && rules.min_Per_Load !== undefined ? rules.min_Per_Load : 0.15) * 60);
	if(pt.containing_Area)
	{
		// If the previous stop was inside the exact same containing tavern/hall (e.g. Anvilfire Inn 3-quest chain or Tower of the Twelve), no extra entry load screen!
		const same_Area = Boolean(prev_Pt && prev_Pt.containing_Area && String(prev_Pt.containing_Area).toLowerCase() === String(pt.containing_Area).toLowerCase());
		const loads = same_Area ? 0 : Math.max(1, Number(pt.indoor_Loads || 1));
		const walk_S = Math.max(0, Number(pt.indoor_Walk_Sec || 4));
		return Math.round(loads * load_Sec + walk_S);
	}
	if(pt.is_Quest_Giver_Stop && pt.indoor_Tavern)
	{
		const same_Tav = Boolean(prev_Pt && prev_Pt.containing_Area && String(prev_Pt.containing_Area).toLowerCase() === String(pt.indoor_Tavern).toLowerCase());
		// Entering & exiting an indoor tavern purely to talk to a Quest Giver costs 2 load screens + ~6s walk (or just ~4s walk if already inside!)
		return same_Tav ? 4 : Math.round(2 * load_Sec + 6);
	}
	return 0;
}

function expand_Hub_Sweep_With_Quest_Givers(hub_Name, quest_Steps, start_Pt, mob_Cfg, mid_TP_Options, route_Info)
{
	const hub = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[hub_Name] : null;
	const orig_Steps = Array.isArray(quest_Steps) ? quest_Steps.slice() : [];
	for(let i = 0; i < orig_Steps.length; i++) { orig_Steps[i].enter_Via_NPC = null; }
	const empty_Res = { steps: orig_Steps, pickup_Count: 0, turn_In_Count: 0, npc_Warp_Count: 0, routed_NPC_Roles: new Map() };
	if(!hub || orig_Steps.length === 0 || typeof DDO_HUB_QUEST_GIVERS === "undefined") { return empty_Res; }

	const pickup_Mode = String(hub_Map_Pin_Filters.quest_Pickup_Mode || "skip");
	const include_Turn_Ins = hub_Map_Pin_Filters.route_Chain_Turnins !== false;
	if(pickup_Mode === "skip" && !include_Turn_Ins) { return empty_Res; }

	const seq = orig_Steps.slice();
	const routed_NPC_Roles = new Map();
	const mark_NPC_Role = (npc_Name, role_Str) =>
	{
		const k = String(npc_Name || "").toLowerCase();
		if(!k) { return; }
		const prev = routed_NPC_Roles.get(k);
		if(!prev) { routed_NPC_Roles.set(k, role_Str); }
		else if((prev === "turn_in" && role_Str === "pickup") || (prev === "pickup" && role_Str === "turn_in"))
		{
			routed_NPC_Roles.set(k, "turn_in_pickup");
		}
		else if(role_Str === "turn_in_pickup")
		{
			routed_NPC_Roles.set(k, "turn_in_pickup");
		}
	};

	const is_Co_Located = (pt_A, pt_B) =>
	{
		if(!pt_A || !pt_B) { return false; }
		if(Math.hypot(Number(pt_A.u || 0) - Number(pt_B.u || 0), Number(pt_A.v || 0) - Number(pt_B.v || 0)) < 16) { return true; }
		if(typeof hub_UV_Distance_Meters === "function" && hub_UV_Distance_Meters(hub, pt_A, pt_B) < 14) { return true; }
		return false;
	};
	const eval_Leg_Sec = (pt_A, pt_B, from_Quest) =>
	{
		if(!pt_A || !pt_B) { return 0; }
		if(typeof compute_Hub_Optimal_Leg === "function")
		{
			return Number(compute_Hub_Optimal_Leg(hub_Name, pt_A, pt_B, mob_Cfg, mid_TP_Options, from_Quest).seconds || 0);
		}
		return typeof hub_UV_Distance_Meters === "function" ? hub_UV_Distance_Meters(hub, pt_A, pt_B) * 0.12 : 0;
	};

	let turn_In_Count = 0;
	let pickup_Count = 0;
	let npc_Warp_Count = 0;

	// 1. Chain Turn-In Returns (when finishing quest i requires talking to an NPC to unlock/advance quest j > i in this sweep)
	if(include_Turn_Ins)
	{
		for(let oi = 0; oi < orig_Steps.length; oi++)
		{
			const q_Done = orig_Steps[oi];
			const rule = get_Quest_Bestow_Rule(q_Done.name);
			if(!rule || !rule.turn_In_NPC || !Array.isArray(rule.turn_In_Before) || rule.turn_In_Before.length === 0) { continue; }
			const unlock_Set = new Set(rule.turn_In_Before.map(normalize_Quest_Rule_Key));
			const i_Done = seq.indexOf(q_Done);
			if(i_Done === -1) { continue; }

			let j_Next = -1;
			for(let j = i_Done + 1; j < seq.length; j++)
			{
				if(seq[j].is_Quest_Giver_Stop) { continue; }
				if(unlock_Set.has(normalize_Quest_Rule_Key(seq[j].name))) { j_Next = j; break; }
			}
			if(j_Next === -1) { continue; }

			const npc_T = find_Hub_NPC_For_Quest_Role(hub_Name, rule.turn_In_NPC, q_Done.name, "turn_in");
			if(!npc_T) { continue; }
			// If NPC stands right at the quest door or right at the next consecutive quest door, no detour stop needed
			if(is_Co_Located(npc_T, q_Done)) { continue; }
			if(j_Next === i_Done + 1 && is_Co_Located(npc_T, seq[j_Next])) { continue; }

			const npc_Key = npc_T.name.toLowerCase();
			let existing_Stop = null;
			for(let m = i_Done + 1; m < j_Next; m++)
			{
				if(seq[m].is_Quest_Giver_Stop && String(seq[m].npc_Name || "").toLowerCase() === npc_Key)
				{
					existing_Stop = seq[m];
					break;
				}
			}
			if(existing_Stop)
			{
				if(!existing_Stop.turn_In_For.includes(q_Done.name)) { existing_Stop.turn_In_For.push(q_Done.name); }
				if(!existing_Stop.unlocks_Quests.includes(seq[j_Next].name)) { existing_Stop.unlocks_Quests.push(seq[j_Next].name); }
				if(existing_Stop.step_Kind === "pickup") { existing_Stop.step_Kind = "turn_in_pickup"; }
				mark_NPC_Role(npc_T.name, existing_Stop.step_Kind);
				continue;
			}

			// Pick lowest-detour slot anywhere between q_Done (exclusive) and j_Next (inclusive)
			let best_Pos = i_Done + 1;
			let best_Added = Infinity;
			for(let pos = i_Done + 1; pos <= j_Next; pos++)
			{
				const p_Prev = seq[pos - 1];
				const p_Next = seq[pos];
				const prev_Is_Q = !p_Prev.is_Quest_Giver_Stop;
				const added = eval_Leg_Sec(p_Prev, npc_T, prev_Is_Q) + eval_Leg_Sec(npc_T, p_Next, false) - eval_Leg_Sec(p_Prev, p_Next, prev_Is_Q);
				if(added < best_Added) { best_Added = added; best_Pos = pos; }
			}
			const ti_Stop = {
				is_Quest_Giver_Stop: true,
				step_Kind: "turn_in",
				name: npc_T.name,
				npc_Name: npc_T.name,
				u: npc_T.u,
				v: npc_T.v,
				oz: npc_T.oz,
				indoor_Tavern: npc_T.indoor_Tavern || "",
				turn_In_For: [q_Done.name],
				unlocks_Quests: [seq[j_Next].name],
				for_Quests: [],
				min_Bestow_Level: 1,
				min_Lvl_Warning: "",
				share_Disabled: false
			};
			seq.splice(best_Pos, 0, ti_Stop);
			turn_In_Count++;
			mark_NPC_Role(npc_T.name, "turn_in");
		}
	}

	// 2. Optional Pre-Quest Pickups (Solo or Non-Shareable Only — flexible placement sometime before the quest!)
	if(pickup_Mode === "solo" || pickup_Mode === "required_only")
	{
		const char_Lvl = (typeof get_Effective_Level === "function") ? Math.max(1, Math.round(get_Effective_Level())) : 1;
		const pass_Start_Lvl = (route_Info && route_Info.selected_Pass && route_Info.selected_Pass.level_Start)
			? Number(route_Info.selected_Pass.level_Start) : char_Lvl;
		const eff_Base_Lvl = Math.max(char_Lvl, pass_Start_Lvl);

		// Group required pickups by unique NPC so visiting an NPC once grabs every quest they bestow in this sweep
		const groups_By_NPC = new Map();
		const npc_Order = [];
		for(let oi = 0; oi < orig_Steps.length; oi++)
		{
			const q = orig_Steps[oi];
			const rule = get_Quest_Bestow_Rule(q.name);
			if(!rule) { continue; }
			// Walk-up auto-bestow quests & Teleport-Only NPC quests NEVER need a separate pickup stop!
			if(rule.is_Walkup || rule.is_Teleport_Only || q.kind === "npc" || q.kind === "raid_npc") { continue; }
			if(pickup_Mode === "required_only" && !rule.share_Disabled) { continue; }

			const npc_G = find_Hub_NPC_For_Quest_Role(hub_Name, rule.giver, q.name, "pickup");
			if(!npc_G) { continue; }
			if(is_Co_Located(npc_G, q)) { continue; }

			// If a Turn-In stop already visits this exact NPC right before q (and unlocks q), merge pickup onto that turn-in!
			const q_Idx_Now = seq.indexOf(q);
			const g_Key = npc_G.name.toLowerCase();
			let handled_By_TurnIn = false;
			for(let m = q_Idx_Now - 1; m >= 0; m--)
			{
				const sm = seq[m];
				if(sm.is_Quest_Giver_Stop && String(sm.npc_Name || "").toLowerCase() === g_Key)
				{
					const unlocks_Q = Array.isArray(sm.unlocks_Quests) && sm.unlocks_Quests.some(u => normalize_Quest_Rule_Key(u) === normalize_Quest_Rule_Key(q.name));
					if(unlocks_Q || sm.step_Kind === "turn_in" || sm.step_Kind === "turn_in_pickup")
					{
						if(!sm.for_Quests.includes(q.name)) { sm.for_Quests.push(q.name); }
						sm.step_Kind = "turn_in_pickup";
						mark_NPC_Role(npc_G.name, "turn_in_pickup");
						handled_By_TurnIn = true;
						break;
					}
				}
			}
			if(handled_By_TurnIn) { continue; }

			// Dual Physical Door + Auto-Teleporting NPC (e.g., The Collaborator, Ringleader, Haverdasher, Durk's, Sharn Syndicate):
			// Avoid double-routing both NPC and Door — talk to NPC to teleport straight inside (then exit/recall from the Door)!
			if(rule.has_Both_Door_And_NPC_TP)
			{
				q.enter_Via_NPC = npc_G;
				npc_Warp_Count++;
				mark_NPC_Role(npc_G.name, "npc_warp");
				continue;
			}

			let grp = groups_By_NPC.get(g_Key);
			if(!grp)
			{
				grp = { npc: npc_G, quests: [], max_Min_Lvl: 1, any_Non_Shareable: false };
				groups_By_NPC.set(g_Key, grp);
				npc_Order.push(g_Key);
			}
			grp.quests.push(q);
			grp.max_Min_Lvl = Math.max(grp.max_Min_Lvl, Number(rule.min_Bestow_Level || 1));
			if(rule.share_Disabled) { grp.any_Non_Shareable = true; }
		}

		for(let gi = 0; gi < npc_Order.length; gi++)
		{
			const grp = groups_By_NPC.get(npc_Order[gi]);
			const npc_G = grp.npc;
			let earliest_Dep = seq.length;
			for(let k = 0; k < grp.quests.length; k++)
			{
				const idx = seq.indexOf(grp.quests[k]);
				if(idx !== -1 && idx < earliest_Dep) { earliest_Dep = idx; }
			}
			if(earliest_Dep >= seq.length) { continue; }

			// Respect minimum bestow level: do not place pickup before the slot where effective level reaches min_Bestow_Level
			let min_Slot = 0;
			let min_Lvl_Warning = "";
			if(grp.max_Min_Lvl > eff_Base_Lvl)
			{
				let found_Lvl_Slot = -1;
				for(let s = 0; s <= earliest_Dep; s++)
				{
					const st_S = seq[s];
					const slot_Lvl = Math.max(eff_Base_Lvl, Number((st_S && st_S.row && st_S.row.level) || eff_Base_Lvl));
					if(slot_Lvl >= grp.max_Min_Lvl) { found_Lvl_Slot = s; break; }
				}
				if(found_Lvl_Slot >= 0) { min_Slot = found_Lvl_Slot; }
				if(char_Lvl < grp.max_Min_Lvl)
				{
					min_Lvl_Warning = "Requires Level " + grp.max_Min_Lvl + " to pick up (currently L" + char_Lvl + ")";
				}
			}

			// Evaluate EVERY candidate slot in [min_Slot .. earliest_Dep] to find the lowest-detour spot sometime before the quest!
			let best_Pos = earliest_Dep;
			let best_Added = Infinity;
			for(let pos = min_Slot; pos <= earliest_Dep; pos++)
			{
				const p_Prev = (pos === 0) ? start_Pt : seq[pos - 1];
				const p_Next = seq[pos];
				if(!p_Prev || !p_Next) { continue; }
				const prev_Is_Q = (pos === 0) ? Boolean(start_Pt && start_Pt.is_Quest) : !p_Prev.is_Quest_Giver_Stop;
				const added = eval_Leg_Sec(p_Prev, npc_G, prev_Is_Q) + eval_Leg_Sec(npc_G, p_Next, false) - eval_Leg_Sec(p_Prev, p_Next, prev_Is_Q);
				if(added < best_Added) { best_Added = added; best_Pos = pos; }
			}

			const pu_Stop = {
				is_Quest_Giver_Stop: true,
				step_Kind: "pickup",
				name: npc_G.name,
				npc_Name: npc_G.name,
				u: npc_G.u,
				v: npc_G.v,
				oz: npc_G.oz,
				indoor_Tavern: npc_G.indoor_Tavern || "",
				for_Quests: grp.quests.map(x => x.name),
				turn_In_For: [],
				unlocks_Quests: [],
				min_Bestow_Level: grp.max_Min_Lvl,
				min_Lvl_Warning: min_Lvl_Warning,
				share_Disabled: grp.any_Non_Shareable
			};
			seq.splice(best_Pos, 0, pu_Stop);
			pickup_Count++;
			mark_NPC_Role(npc_G.name, "pickup");
		}
	}

	return {
		steps: seq,
		pickup_Count: pickup_Count,
		turn_In_Count: turn_In_Count,
		npc_Warp_Count: npc_Warp_Count,
		routed_NPC_Roles: routed_NPC_Roles
	};
}

function render_Hub_Map_Tab()
{
	if(typeof DDO_HUB_MAP_DATA === "undefined") { return; }
	populate_Hub_Map_Dropdowns();
	if(typeof sync_Map_Quick_Audit_UI === "function") { sync_Map_Quick_Audit_UI(); }

	const w_Ctrl = document.getElementById("hm_World_Inline_Controls");
	const h_Hdr = document.getElementById("hm_Hub_Header_Controls");
	const q_Hdr = document.getElementById("hm_Quest_Header_Controls");
	const w_Drawer = document.getElementById("hm_World_Options_Drawer");
	const h_Ctrl = document.getElementById("hm_Hub_Controls");
	const q_Ctrl = document.getElementById("hm_Quest_Controls");
	const w_VP = document.getElementById("hm_World_Viewport");
	const h_VP = document.getElementById("hm_Map_Viewport");
	const net_Strip = document.getElementById("hm_World_Network_Strip");
	const view_Opt_Bar = document.getElementById("hm_World_View_Options_Bar");
	const back_Btn = document.getElementById("hm_Floating_Back_Btn");
	const title_Badge = document.getElementById("hm_Viewport_Title_Badge");
	const world_Badge = document.getElementById("hm_World_Title_Badge");
	const is_World = active_Hub_Map_View_Layer === "world";
	const is_Quest = active_Hub_Map_View_Layer === "quest";
	const is_Hub = !is_World && !is_Quest;
	if(!_hm_Keep_Radial_Open_On_Render) { close_Hub_Map_Radial_Selector(); }
	record_Map_Nav_History_Current();
	const opt_Ov = document.getElementById("qm_Optionals_Overlay");
	if(opt_Ov && !is_Quest) { opt_Ov.style.display = "none"; }
	const unloc_Ov = document.getElementById("qm_Unlocalized_Overlay");
	if(unloc_Ov && !is_Quest) { unloc_Ov.style.display = "none"; }
	const dur_Badge = document.getElementById("hm_Viewport_Route_Dur_Badge");
	if(dur_Badge && !is_Quest) { dur_Badge.style.display = "none"; }
	const fl_Bar = document.getElementById("qm_Floor_Pill_Bar");
	if(fl_Bar && !is_Quest) { fl_Bar.style.display = "none"; }
	const live_Stats_Bar = document.getElementById("qm_Live_Stats_Bar");
	if(live_Stats_Bar && !is_Quest) { live_Stats_Bar.style.display = "none"; }
	const leg_Dock = document.getElementById("hm_Legend_Dock");
	if(leg_Dock && is_World) { leg_Dock.style.display = "none"; }
	if(w_Ctrl) { w_Ctrl.style.display = is_World ? "inline-flex" : "none"; }
	if(h_Hdr) { h_Hdr.style.display = is_Hub ? "inline-flex" : "none"; }
	if(q_Hdr) { q_Hdr.style.display = is_Quest ? "inline-flex" : "none"; }
	if(w_Drawer && !is_World) { w_Drawer.style.display = "none"; }
	if(h_Ctrl) { h_Ctrl.style.display = is_Hub ? "block" : "none"; }
	if(q_Ctrl) { q_Ctrl.style.display = is_Quest ? "block" : "none"; }
	if(w_VP) { w_VP.style.display = is_World ? "block" : "none"; }
	if(h_VP) { h_VP.style.display = is_World ? "none" : "block"; }
	if(net_Strip) { net_Strip.style.display = is_World ? "flex" : "none"; }
	if(view_Opt_Bar && !is_World) { view_Opt_Bar.style.display = "none"; }

	if(is_World)
	{
		if(world_Badge) { world_Badge.innerHTML = "🌐 DDO World Atlas"; }
		const strip = document.getElementById("hm_Route_Order_Strip");
		if(strip) { strip.style.display = "none"; }
		render_World_Atlas_View();
		return;
	}
	init_Hub_Map_Zoom_Pan_Listeners();
	apply_Hub_Map_Zoom_Transform();
	if(is_Quest)
	{
		if(typeof render_Quest_Interior_Map_View === "function")
		{
			render_Quest_Interior_Map_View();
		}
		return;
	}
	if(back_Btn)
	{
		back_Btn.textContent = "↑ World Atlas";
		back_Btn.title = "Go up to the full DDO World Atlas";
	}
	if(title_Badge)
	{
		const hm_Meta = (typeof get_Hub_Map_Manifest_Entry === "function") ? get_Hub_Map_Manifest_Entry(active_Hub_Map_Key) : null;
		const h_Lbl = (DDO_HUB_MAP_DATA[active_Hub_Map_Key] && DDO_HUB_MAP_DATA[active_Hub_Map_Key].label) || (hm_Meta && hm_Meta.label) || active_Hub_Map_Key;
		const z_Kind = (DDO_HUB_MAP_DATA[active_Hub_Map_Key] && DDO_HUB_MAP_DATA[active_Hub_Map_Key].zone_Type) || (hm_Meta && hm_Meta.zone_Type) || "Hub";
		const icon = active_Hub_Map_Key === "__Guild_Airship__" ? "⛵" : (z_Kind === "Wilderness" ? "🌲" : "🗺️");
		title_Badge.innerHTML = icon + " " + escape_HTML_Attribute(h_Lbl) + (z_Kind === "Wilderness" && !/wilderness/i.test(h_Lbl) ? " <span class = \"hm_Title_Sub\">· Wilderness</span>" : "");
	}

	render_Hub_Subzone_Pill_Bar(active_Hub_Map_Key);
	const hub = DDO_HUB_MAP_DATA[active_Hub_Map_Key];
	if(!hub)
	{
		if(is_Hub_Key_Mapped(active_Hub_Map_Key) && typeof ensure_Hub_Map_Loaded === "function")
		{
			const loading_Hub = active_Hub_Map_Key;
			if(typeof render_Map_Loading_State_SVG === "function")
			{
				render_Map_Loading_State_SVG("Loading " + get_Hub_Manifest_Label(loading_Hub) + "…");
			}
			ensure_Hub_Map_Loaded(loading_Hub).then(function(loaded)
			{
				if(loaded && active_Hub_Map_View_Layer === "hub" && active_Hub_Map_Key === loading_Hub)
				{
					populate_Hub_Map_Arrival_Dropdown();
					render_Hub_Map_Tab();
				}
			}).catch(function(err)
			{
				console.warn("Hub map chunk load error:", err);
				if(active_Hub_Map_View_Layer === "hub" && active_Hub_Map_Key === loading_Hub && typeof render_Map_Error_State_SVG === "function")
				{
					render_Map_Error_State_SVG("Could not load " + get_Hub_Manifest_Label(loading_Hub), "Check your connection or click Retry below.");
				}
			});
		}
		return;
	}
	if(_pending_Hub_Arrival_Hint && _pending_Hub_Arrival_Hint.hub === active_Hub_Map_Key)
	{
		const hint = _pending_Hub_Arrival_Hint;
		_pending_Hub_Arrival_Hint = null;
		if(hint.quest_Door_Name && Array.isArray(hub.quests))
		{
			const norm_Q_Name = (s) => String(s || "").toLowerCase().replace(/['’]/g, "").replace(/^the\s+/, "").trim();
			const q_Norm = norm_Q_Name(hint.quest_Door_Name);
			const q_Pin = hub.quests.find(q => norm_Q_Name(q.name) === q_Norm);
			if(q_Pin)
			{
				const dq = (typeof get_Hub_Display_UV === "function") ? get_Hub_Display_UV(q_Pin) : { u: q_Pin.u, v: q_Pin.v };
				const src_Q_Obj = { hub: active_Hub_Map_Key, name: q_Pin.name, u: q_Pin.u, v: q_Pin.v, z: q_Pin.z, oz: q_Pin.oz, disp_U: dq.u, disp_V: dq.v };
				active_Hub_Map_Custom_Start_Pt = {
					label: "Exited " + q_Pin.name,
					u: q_Pin.u,
					v: q_Pin.v,
					z: q_Pin.z,
					disp_U: dq.u,
					disp_V: dq.v,
					oz: q_Pin.oz,
					is_Quest: true,
					source_Quest: src_Q_Obj
				};
			}
			else
			{
				active_Hub_Map_Custom_Start_Pt = null;
			}
		}
		else if(hint.arrival_Key)
		{
			active_Hub_Map_Custom_Start_Pt = null;
			const arr_Sel_H = document.getElementById("hm_Arrival_Select");
			if(arr_Sel_H && Array.isArray(hub.portals))
			{
				let back_Gate = hub.portals.find(p => p.key === hint.arrival_Key);
				if(!back_Gate && hint.arrival_Key === "__Guild_Airship__")
				{
					back_Gate = hub.portals.find(p => p.kind === "airship");
				}
				else if(!back_Gate && hint.arrival_Key === "__Teleporter__")
				{
					back_Gate = hub.portals.find(p => p.kind === "teleporter" && p.key !== "__Teleporter_South__" && !is_Gianthold_Farshift_Portal_Key(p.key));
				}
				const tp_Al_Hint = (typeof get_Hub_Teleport_Spawn_Gate_Alias_Map === "function") ? get_Hub_Teleport_Spawn_Gate_Alias_Map(active_Hub_Map_Key) : null;
				const alias_Gate_H = (back_Gate && tp_Al_Hint) ? tp_Al_Hint.tp_To_Gate.get(back_Gate.key) : null;
				const target_Val = alias_Gate_H ? alias_Gate_H.key : (back_Gate ? (back_Gate.arrival_Alias || back_Gate.key) : hint.arrival_Key);
				if(Array.from(arr_Sel_H.options).some(o => o.value === target_Val))
				{
					arr_Sel_H.value = target_Val;
				}
			}
		}
	}

	const svg_El = document.getElementById("hm_Overlay_SVG");
	const sum_El = document.getElementById("hm_Summary_Bar");
	const leg_El = document.getElementById("hm_Legend_Strip");
	if(!svg_El) { return; }
	if(leg_El)
	{
		leg_El.style.display = "";
		leg_El.innerHTML = "<span><span class = \"hm_Dot hm_Dot_Rec\"></span> Top W/T / ★ Wishlist</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Std\"></span> Standard</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Skip\">✕</span> Better to Skip</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Warn\">!</span> High Difficulty</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Done\">✓</span> Completed</span>"
			+ "<span class = \"hm_Attribution_Text\">Scroll to zoom · Drag to pan · Use 🗺 Legend to toggle individual pins · " + escape_HTML_Attribute(hub.attribution || "") + "</span>";
	}

	sync_Hub_Map_Pin_Filter_UI();
	const show_Done = hub_Map_Pin_Filters.show_Done !== false;
	const show_Skip_Life = hub_Map_Pin_Filters.show_Skip_Life === true;
	const show_Low_Skip = hub_Map_Pin_Filters.show_Low_Skip !== false;
	const vis_Only = Boolean((document.getElementById("hm_Visible_Only_Cb") || {}).checked);
	const show_Route = (document.getElementById("hm_Show_Route_Cb") || {}).checked !== false;
	const allow_Mid_TP = (document.getElementById("hm_Mid_Hub_TP_Cb") || {}).checked !== false;
	const show_Labels = false;
	const route_Mode = (document.getElementById("hm_Route_Source_Select") || {}).value || "auto";
	const arr_Key = (document.getElementById("hm_Arrival_Select") || {}).value || hub.default_Arrival || "__Teleport__";

	const arr_Raw = get_Hub_Map_Portal_UV(active_Hub_Map_Key, arr_Key);
	const arr_Portal = (arr_Raw && arr_Raw.arrival_Alias) ? (get_Hub_Map_Portal_UV(active_Hub_Map_Key, arr_Raw.arrival_Alias) || arr_Raw) : arr_Raw;
	const arr_Disp = arr_Portal && typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(arr_Portal) : arr_Portal;
	const live_Inside_Here = (hub_Map_Live_Inside_Quest && hub_Map_Live_Inside_Quest.hub === active_Hub_Map_Key) ? hub_Map_Live_Inside_Quest : null;
	const start_Pt = active_Hub_Map_Custom_Start_Pt
		|| (live_Inside_Here ? { label: live_Inside_Here.name, name: live_Inside_Here.name, u: live_Inside_Here.u, v: live_Inside_Here.v, z: live_Inside_Here.z, oz: live_Inside_Here.oz, disp_U: live_Inside_Here.disp_U, disp_V: live_Inside_Here.disp_V, is_Quest: true, is_Live_Inside: true } : null)
		|| (arr_Portal ? { label: arr_Portal.label, u: arr_Portal.u, v: arr_Portal.v, z: arr_Portal.z, oz: arr_Portal.oz, disp_U: arr_Disp.u, disp_V: arr_Disp.v, is_Quest: false } : null);

	const mob_Cfg = (travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;
	const access_Cfg = typeof get_Active_Travel_Access_Config === "function" ? get_Active_Travel_Access_Config() : DDO_TRAVEL_ACCESS_DEFAULTS;
	const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
	const mid_TP_Options = (allow_Mid_TP && typeof get_Available_Mid_Hub_Teleport_Options === "function")
		? get_Available_Mid_Hub_Teleport_Options(active_Hub_Map_Key, access_Cfg, time_Rules, travel_Map_State)
		: [];

	const all_Entries = build_Hub_Map_Quest_Entries(active_Hub_Map_Key);
	hub_Map_Last_Rendered_Entries = all_Entries;

	const skipped_Life_Count = all_Entries.filter(e => e.skip_This_Life).length;
	const clr_Hub_Skips_Btn = document.getElementById("hm_Clear_Hub_Skips_Btn");
	if(clr_Hub_Skips_Btn)
	{
		clr_Hub_Skips_Btn.style.display = skipped_Life_Count > 0 ? "inline-block" : "none";
		clr_Hub_Skips_Btn.textContent = "Restore Skipped (" + skipped_Life_Count + ")";
	}

	// Exclude the quest you are currently inside (live DDO Audit) from the remaining route steps so Step #1 is immediately your NEXT quest!
	const route_Candidate_Entries = (start_Pt && start_Pt.is_Live_Inside)
		? all_Entries.filter(e => e.name.toLowerCase() !== String(start_Pt.name || "").toLowerCase())
		: all_Entries;
	const route_Info = show_Route ? build_Hub_Map_Sweep_Sequence(active_Hub_Map_Key, route_Candidate_Entries, start_Pt, route_Mode, mob_Cfg, mid_TP_Options) : { label: "Hidden", steps: [], pass_Info: null, selected_Pass: null, total_Route_Steps: 0, is_Global_Numbered: false };
	for(let i = 0; i < route_Info.steps.length; i++)
	{
		const st = route_Info.steps[i];
		st.route_Step = i + 1;
		if(Array.isArray(st.shared_Chain_Steps) && st.shared_Chain_Steps.length > 1)
		{
			const nums = st.shared_Chain_Steps.map(x => Number(x.step_Num || 0)).filter(n => n > 0);
			if(nums.length > 1)
			{
				const mn = Math.min.apply(null, nums), mx = Math.max.apply(null, nums);
				st.display_Step_Num = (mn === mx) ? mn : (mn + "–" + mx);
			}
			else
			{
				st.display_Step_Num = st.global_Route_Step > 0 ? st.global_Route_Step : (i + 1);
			}
		}
		else
		{
			st.display_Step_Num = st.global_Route_Step > 0 ? st.global_Route_Step : (i + 1);
		}
	}
	// Populate clear hover explanations for any un-numbered, non-completed, non-skip bubble
	const other_Pass_By_Row = new Map();
	if(route_Info.pass_Info && Array.isArray(route_Info.pass_Info.hub_Passes))
	{
		for(let p = 0; p < route_Info.pass_Info.hub_Passes.length; p++)
		{
			const hp = route_Info.pass_Info.hub_Passes[p];
			const qs = hp.quests || [];
			for(let k = 0; k < qs.length; k++)
			{
				const r_ID = qs[k].row_ID;
				if(r_ID && !other_Pass_By_Row.has(r_ID)) { other_Pass_By_Row.set(r_ID, hp); }
			}
		}
	}
	for(let i = 0; i < all_Entries.length; i++)
	{
		const e = all_Entries[i];
		if(e.route_Step > 0 || e.status === "completed" || e.status === "skip" || e.not_Routed_Reason) { continue; }
		if(start_Pt && start_Pt.is_Live_Inside && e.name.toLowerCase() === String(start_Pt.name || "").toLowerCase())
		{
			e.not_Routed_Reason = "You are currently inside this quest (live DDO Audit)";
		}
		else if(!show_Route || route_Mode === "none")
		{
			e.not_Routed_Reason = "Route overlay is turned off";
		}
		else if(other_Pass_By_Row.has(e.row_ID))
		{
			const hp = other_Pass_By_Row.get(e.row_ID);
			const lvl_Span = "L" + hp.level_Start + (hp.level_End > hp.level_Start ? ("–" + hp.level_End) : "");
			e.not_Routed_Reason = "Scheduled on Pass #" + hp.pass_Num + " (" + lvl_Span + ") of " + (route_Info.pass_Info.unified ? route_Info.pass_Info.unified.label : "this route") + " — switch pass above to view it";
		}
		else if(route_Info.pass_Info && route_Info.pass_Info.unified)
		{
			e.not_Routed_Reason = "Not included in active " + route_Info.pass_Info.unified.label;
		}
		else if(route_Mode === "guide" || String(route_Info.label || "").startsWith("Guide:"))
		{
			e.not_Routed_Reason = "Not included in active Quest Guide";
		}
		else if(route_Mode === "optimal" || String(route_Info.label || "").startsWith("Suggested"))
		{
			e.not_Routed_Reason = "Not included in generated Optimal Route";
		}
		else if(vis_Only && !e.visible)
		{
			e.not_Routed_Reason = "Hidden by your active table filters ('Only Table-Visible Quests' is enabled)";
		}
		else
		{
			e.not_Routed_Reason = "Excluded from current sweep";
		}
	}

	// Render Multi-Pass Hub Switcher Bar (Previous / Current / Upcoming / All Passes) when active Guide or Optimal/Full-Cycle Route visits this hub!
	const pass_Bar = document.getElementById("hm_Hub_Pass_Bar");
	if(pass_Bar)
	{
		const p_Info = route_Info.pass_Info;
		if(p_Info && Array.isArray(p_Info.hub_Passes) && p_Info.hub_Passes.length > 0)
		{
			const safe_H = escape_HTML_Attribute(active_Hub_Map_Key).replace(/'/g, "\\'");
			const next_Upcoming_Idx = (p_Info.hub_Passes.find(p => !p.all_Done) || p_Info.hub_Passes[p_Info.hub_Passes.length - 1]).pass_Index;
			const pills = p_Info.hub_Passes.map((hp, k) =>
			{
				const is_Act = p_Info.selected_Mode !== "all" && p_Info.selected_Pass && p_Info.selected_Pass.pass_Index === hp.pass_Index;
				const is_Up = hp.pass_Index === next_Upcoming_Idx && !hp.all_Done;
				const lvl_Span = "L" + hp.level_Start + (hp.level_End > hp.level_Start ? ("–" + hp.level_End) : "");
				const step_Span = get_Hub_Pass_Global_Step_Span(hp);
				const step_Txt = step_Span.label ? (" · " + step_Span.label) : "";
				const tag_Txt = hp.all_Done ? " ✓" : (is_Up ? " • Next" : "");
				const exit_Tip = hp.exit_Next_Hub ? (" → Exit to " + hp.exit_Next_Hub + " via " + (hp.exit_Method || "Transit")) : " (Final hub)";
				return "<button type = \"button\" class = \"hm_Pass_Pill" + (is_Act ? " is_Active" : "") + (hp.all_Done ? " is_Done" : "") + "\" onclick = \"select_Hub_Map_Pass('" + safe_H + "', " + hp.pass_Index + ")\" title = \"Route Pass #" + hp.pass_Num + " (" + hp.quests.length + " quests, " + lvl_Span + step_Txt + ")" + escape_HTML_Attribute(exit_Tip) + "\">Pass " + (k + 1) + " (" + lvl_Span + step_Txt + " · " + hp.quests.length + "q" + tag_Txt + ")</button>";
			});
			if(p_Info.hub_Passes.length > 1)
			{
				const all_Act = p_Info.selected_Mode === "all";
				pills.push("<button type = \"button\" class = \"hm_Pass_Pill" + (all_Act ? " is_Active" : "") + "\" onclick = \"select_Hub_Map_Pass('" + safe_H + "', 'all')\" title = \"Overlay all passes in this hub at once\">All Passes</button>");
			}
			pass_Bar.style.display = "flex";
			pass_Bar.innerHTML = "<span><strong>" + escape_HTML_Attribute(active_Hub_Map_Key) + " Passes</strong> <span class = \"pl_Sub_Hint\">(Until Hub Exit):</span></span>" + pills.join("");
		}
		else
		{
			pass_Bar.style.display = "none";
		}
	}

	const hub_Pin_Counts = {};
	const inc_Pin_Count = (k) => { if(k) { hub_Pin_Counts[k] = (hub_Pin_Counts[k] || 0) + 1; } };
	for(let i = 0; i < all_Entries.length; i++) { inc_Pin_Count(get_Hub_Quest_Legend_Key(all_Entries[i])); }
	const hub_TP_Alias_Map = (typeof get_Hub_Teleport_Spawn_Gate_Alias_Map === "function")
		? get_Hub_Teleport_Spawn_Gate_Alias_Map(active_Hub_Map_Key)
		: { tp_To_Gate: new Map(), gate_To_TPs: new Map() };
	if(Array.isArray(hub.portals))
	{
		for(let i = 0; i < hub.portals.length; i++)
		{
			const p = hub.portals[i];
			if(p.arrival_Only || hub_TP_Alias_Map.tp_To_Gate.has(p.key)) { continue; }
			inc_Pin_Count(get_Hub_Portal_Legend_Key(p.kind || "hub"));
		}
	}
	if(Array.isArray(hub.pois))
	{
		for(let i = 0; i < hub.pois.length; i++)
		{
			const poi = hub.pois[i];
			const is_Tr = Boolean(poi.trainer_Class) || String(poi.category || "").toLowerCase().includes("trainer");
			inc_Pin_Count(is_Tr ? "show_Trainer" : get_Hub_POI_Legend_Key(poi.category));
		}
	}
	const raw_Hub_QGs_For_Count = get_Hub_Quest_Giver_Nodes(active_Hub_Map_Key);
	for(let i = 0; i < raw_Hub_QGs_For_Count.length; i++) { inc_Pin_Count("show_Quest_Giver"); }

	const drawn_Entries = all_Entries.filter(e =>
	{
		if(e.route_Step === 0 && !should_Show_Hub_Quest_Entry_Kind(e)) { return false; }
		if(!show_Done && e.completed && e.route_Step === 0) { return false; }
		if(!show_Skip_Life && e.skip_This_Life) { return false; }
		if(!show_Low_Skip && e.status === "skip" && !e.skip_This_Life && e.route_Step === 0) { return false; }
		if(vis_Only && !e.visible && e.route_Step === 0) { return false; }
		return true;
	});

	// Build SVG contents in exact map viewBox coordinate space (Classic DDO pixel pins on the Blend map!)
	if(typeof active_Hub_Map_Pin_Style !== "undefined") { active_Hub_Map_Pin_Style = "pixel"; }
	const has_NG_Carto = Boolean(hub.navGrid && Array.isArray(hub.navGrid.grid) && typeof render_Hub_Vector_3D_Cartography_SVG === "function");
	const eff_Base_Mode = has_NG_Carto ? "blend" : "ortho";
	const active_Map_Img = hub.ortho_Image || hub.image;
	const is_Dark_Theme = Boolean(document.body && document.body.classList.contains("dark_Mode"));
	svg_El.style.aspectRatio = hub.width + " / " + hub.height;

	const hub_Void = (typeof render_Map_Outer_Shadow_Border_SVG === "function")
		? render_Map_Outer_Shadow_Border_SVG(hub.width, hub.height, "hm_hub_void", false)
		: { defs: "", under: "", over: "" };

	let svg_Parts = [];
	svg_Parts.push("<defs>"
		+ hub_Void.defs
		+ "<marker id = \"hm_Arrow\" viewBox = \"0 0 10 10\" refX = \"8.2\" refY = \"5\" markerWidth = \"5.6\" markerHeight = \"5.6\" orient = \"auto-start-reverse\">"
		+ "<path d = \"M 0.5 1 L 9.5 5 L 0.5 9 L 2.8 5 z\" fill = \"#38bdf8\" stroke = \"#020617\" stroke-width = \"0.8\" paint-order = \"stroke\"/>"
		+ "</marker>"
		+ "<marker id = \"hm_TP_Arrow\" viewBox = \"0 0 10 10\" refX = \"8\" refY = \"5\" markerWidth = \"5.5\" markerHeight = \"5.5\" orient = \"auto-start-reverse\">"
		+ "<path d = \"M 0 1 L 10 5 L 0 9 z\" fill = \"#c084fc\"/>"
		+ "</marker>"
		+ "<marker id = \"hm_Exit_Arrow\" viewBox = \"0 0 10 10\" refX = \"8\" refY = \"5\" markerWidth = \"6\" markerHeight = \"6\" orient = \"auto-start-reverse\">"
		+ "<path d = \"M 0 1 L 10 5 L 0 9 z\" fill = \"#f59e0b\"/>"
		+ "</marker>"
		+ "<marker id = \"hm_Trainer_Arrow\" viewBox = \"0 0 10 10\" refX = \"8\" refY = \"5\" markerWidth = \"5.5\" markerHeight = \"5.5\" orient = \"auto-start-reverse\">"
		+ "<path d = \"M 0 1 L 10 5 L 0 9 z\" fill = \"#10b981\"/>"
		+ "</marker>"
		+ "</defs>");

	// -2. DDO-style black shadowy outer void beyond rendered hub edges (revealed when dragging at 100%+ zoom!)
	if(hub_Void.under) { svg_Parts.push(hub_Void.under); }

	// -1. Blend Base Layer (3D Textured Ortho + subtle 3D elevation contours, compass rose & 50m scale bar)
	if(eff_Base_Mode === "blend")
	{
		svg_Parts.push("<image class = \"hm_SVG_Base_Image is_Blend\" href = \"" + escape_HTML_Attribute(active_Map_Img) + "\" x = \"0\" y = \"0\" width = \"" + hub.width + "\" height = \"" + hub.height + "\" preserveAspectRatio = \"none\"/>");
		svg_Parts.push(render_Hub_Vector_3D_Cartography_SVG(active_Hub_Map_Key, is_Dark_Theme, true));
	}
	else
	{
		svg_Parts.push("<image class = \"hm_SVG_Base_Image\" href = \"" + escape_HTML_Attribute(active_Map_Img) + "\" x = \"0\" y = \"0\" width = \"" + hub.width + "\" height = \"" + hub.height + "\" preserveAspectRatio = \"none\"/>");
		if(typeof render_Map_Compass_Scale_Overlay_SVG === "function")
		{
			const cal_O = hub.calibration || { ax: Number(hub.meters_Per_Px || 0.55) };
			const hud_O = render_Map_Compass_Scale_Overlay_SVG(hub.width, hub.height, Math.abs(Number(cal_O.ax || 0.55)), is_Dark_Theme);
			if(hud_O) { svg_Parts.push(hud_O); }
		}
	}
	if(hub_Void.over) { svg_Parts.push(hub_Void.over); }

	// Resolve Ideal Next-Level / Nearest Multiclass Trainer in this hub (anchored to sweep end or arrival point!)
	const trainer_Anchor_Pt = (show_Route && route_Info.steps.length > 0)
		? route_Info.steps[route_Info.steps.length - 1]
		: start_Pt;
	const ideal_Trainer_Info = resolve_Ideal_Trainer_In_Hub(active_Hub_Map_Key, trainer_Anchor_Pt, mob_Cfg);
	hub_Map_Last_Ideal_Trainer_Info = ideal_Trainer_Info;
	render_Hub_Map_Trainer_Plan_UI(ideal_Trainer_Info);

	// 0. Service / NPC Hover Hotspots & Individual Class Trainers (filtered per user Pin Groups!)
	if(Array.isArray(hub.pois))
	{
		const tr_Mode = hub_Map_Trainer_Plan.filter_Mode || "all";
		const planned_Set = new Set(Array.isArray(hub_Map_Trainer_Plan.planned_Classes) ? hub_Map_Trainer_Plan.planned_Classes : []);
		const eff_Lvl_Now = Math.max(1, Math.round(typeof get_Effective_Level === "function" ? get_Effective_Level() : 1));
		for(let i = 0; i < hub.pois.length; i++)
		{
			const poi = hub.pois[i];
			const is_Trainer = Boolean(poi.trainer_Class) || String(poi.category || "").toLowerCase().includes("trainer");
			if(is_Trainer)
			{
				if(tr_Mode === "hide") { continue; }
				const cls = poi.trainer_Class || normalize_DDO_Trainer_Class_Name(poi.name);
				if(tr_Mode === "plan" && planned_Set.size > 0)
				{
					const match_Plan = planned_Set.has(cls) || (cls === "Epic" && eff_Lvl_Now >= 20);
					if(!match_Plan) { continue; }
				}
			}
			else if(!should_Show_Hub_POI_Category(poi.category))
			{
				continue;
			}
			const is_Ideal_Tr = Boolean(ideal_Trainer_Info && ideal_Trainer_Info.poi_Index === i);
			const poi_Glyph = (typeof render_Hub_POI_Marker_SVG === "function" && poi.show_Glyph !== false)
				? render_Hub_POI_Marker_SVG(poi.category, poi.u, poi.v)
				: "";
			const show_Tr_Tag = is_Trainer && (is_Ideal_Tr || (tr_Mode === "plan" && planned_Set.size > 0));
			const tr_Tag_Txt = is_Ideal_Tr
				? ideal_Trainer_Info.badge_Text
				: (poi.class_Short || poi.trainer_Class || poi.name);
			svg_Parts.push("<g class = \"hm_POI_Hotspot" + (is_Ideal_Tr ? " is_Ideal_Trainer" : "") + "\" style = \"transform-origin: " + poi.u.toFixed(1) + "px " + poi.v.toFixed(1) + "px;\" oncontextmenu = \"open_Hub_Map_POI_Context_Menu(event, " + i + ")\" onmouseenter = \"show_Hub_Map_POI_Tooltip(event, " + i + ")\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()\">"
				+ (is_Ideal_Tr ? ("<circle class = \"hm_Ideal_Trainer_Ring\" cx = \"" + poi.u.toFixed(1) + "\" cy = \"" + poi.v.toFixed(1) + "\" r = \"" + (Number(poi.r || 9) + 3.5).toFixed(1) + "\"/>") : "")
				+ "<circle class = \"hm_POI_Circle\" cx = \"" + poi.u.toFixed(1) + "\" cy = \"" + poi.v.toFixed(1) + "\" r = \"" + Number(poi.r || 10).toFixed(1) + "\"/>"
				+ poi_Glyph
				+ (show_Tr_Tag ? ("<text class = \"hm_Trainer_Class_Tag" + (is_Ideal_Tr ? " is_Ideal" : "") + "\" x = \"" + poi.u.toFixed(1) + "\" y = \"" + (poi.v + Number(poi.r || 9) + 9).toFixed(1) + "\">" + escape_HTML_Attribute(tr_Tag_Txt) + "</text>") : ("<text class = \"hm_POI_Label" + (show_Labels ? "" : " is_Hover_Only") + "\" x = \"" + poi.u.toFixed(1) + "\" y = \"" + (poi.v - Number(poi.r || 9) - 3).toFixed(1) + "\">" + escape_HTML_Attribute(poi.name) + "</text>"))
				+ "</g>");
		}
	}

	// 1. Obstacle-aware uncrossed route polylines + predictive mid-hub teleport arcs + optional Quest Giver pickups & chain turn-ins
	const sf_Hub = compute_Hub_Map_Scale_Factors(hub_Map_Zoom_State.scale, hub);
	const qg_Exp = (show_Route && route_Info.steps.length > 0 && start_Pt)
		? expand_Hub_Sweep_With_Quest_Givers(active_Hub_Map_Key, route_Info.steps, start_Pt, mob_Cfg, mid_TP_Options, route_Info)
		: { steps: route_Info.steps, pickup_Count: 0, turn_In_Count: 0, npc_Warp_Count: 0, routed_NPC_Roles: new Map() };
	const active_Route_Steps = (show_Route && start_Pt)
		? inject_Hub_Forced_Detours_Into_Steps(active_Hub_Map_Key, qg_Exp.steps || [], start_Pt)
		: (qg_Exp.steps || []);
	hub_Map_Last_Active_Route_Steps = active_Route_Steps;
	const qg_Step_Leg_Map = new Map(); // npcNameLC -> [legIndices...]
	let total_Route_M = 0;
	let total_Route_Sec = 0;
	let mid_TP_Count = 0;
	let best_Near_Miss_TP = null;
	const leg_Summary_Parts = [];
	hub_Map_Last_Route_Exit_Hints = new Map();
	hub_Map_Last_Rendered_TP_Arcs = [];
	if(show_Route && active_Route_Steps.length > 0 && start_Pt)
	{
		let cur_Pt = start_Pt;
		let cur_From_Quest = Boolean(start_Pt && start_Pt.is_Quest);
		const route_Leg_Layers = []; // Buffered so Leg 1 (first suggested path) renders ON TOP of all later legs!
		const route_TP_Specs = [];   // Buffered so converging TP arcs de-clump cleanly, get start+end rim arrows & hover tooltips!
		for(let i = 0; i < active_Route_Steps.length; i++)
		{
			const st = active_Route_Steps[i];
			const is_QG_Stop = Boolean(st.is_Quest_Giver_Stop);
			const is_Detour_Stop = Boolean(st.is_Hub_Forced_Detour);
			const nav_Target = (!is_QG_Stop && !is_Detour_Stop && st.enter_Via_NPC) ? st.enter_Via_NPC : st;
			const leg = (typeof compute_Hub_Optimal_Leg === "function")
				? compute_Hub_Optimal_Leg(active_Hub_Map_Key, cur_Pt, nav_Target, mob_Cfg, mid_TP_Options, cur_From_Quest)
				: Object.assign({ used_TP: false, saved_Sec: 0, seconds: 0 }, compute_Hub_Obstacle_Route(active_Hub_Map_Key, cur_Pt, nav_Target));
			const indoor_Sec = is_Detour_Stop ? 0 : get_Indoor_Containing_Overhead_Sec(st, time_Rules, cur_Pt);
			const same_Indoor = Boolean(!is_Detour_Stop && st.containing_Area && cur_Pt && cur_Pt.containing_Area && String(cur_Pt.containing_Area).toLowerCase() === String(st.containing_Area).toLowerCase());
			const leg_Total_Sec = Number(leg.seconds || 0) + indoor_Sec;
			total_Route_M += leg.meters;
			total_Route_Sec += leg_Total_Sec;
			const idx_In_All = (is_QG_Stop || is_Detour_Stop) ? -1 : all_Entries.indexOf(st);

			if(!is_QG_Stop && !is_Detour_Stop && st) { st.route_Leg_Idx = i; }
			if(is_Detour_Stop && st) { st.route_Leg_Idx = i; }
			if(is_QG_Stop)
			{
				const nk = String(st.npc_Name || "").toLowerCase();
				if(!qg_Step_Leg_Map.has(nk)) { qg_Step_Leg_Map.set(nk, []); }
				qg_Step_Leg_Map.get(nk).push(i);
				if(i + 1 < active_Route_Steps.length) { qg_Step_Leg_Map.get(nk).push(i + 1); }
			}
			else if(st.enter_Via_NPC)
			{
				const nk = String(st.enter_Via_NPC.name || "").toLowerCase();
				if(!qg_Step_Leg_Map.has(nk)) { qg_Step_Leg_Map.set(nk, []); }
				qg_Step_Leg_Map.get(nk).push(i);
			}

			if(cur_From_Quest && (cur_Pt.name || cur_Pt.label))
			{
				hub_Map_Last_Route_Exit_Hints.set(String(cur_Pt.name || cur_Pt.label).toLowerCase(), {
					used_TP: Boolean(leg.used_TP),
					tp_Landing: leg.tp_Landing || null,
					next_Name: st.name
				});
			}

			if(!leg.used_TP && leg.closest_TP_Miss && (!best_Near_Miss_TP || leg.closest_TP_Miss.diff_Sec > best_Near_Miss_TP.diff_Sec))
			{
				best_Near_Miss_TP = Object.assign({ from: cur_Pt.label || cur_Pt.name || "Start", to: st.name }, leg.closest_TP_Miss);
			}

			if(leg.used_TP && leg.tp_From && leg.tp_Landing)
			{
				mid_TP_Count++;
				const a = leg.tp_From;
				const aliased_Land_Gate = (leg.tp_Landing.portal_Key && hub_TP_Alias_Map.tp_To_Gate.get(leg.tp_Landing.portal_Key)) || null;
				const land_Target_Obj = aliased_Land_Gate || leg.tp_Landing;
				const b = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(land_Target_Obj) : { u: land_Target_Obj.u, v: land_Target_Obj.v };
				const prev_Nm = cur_Pt.name || cur_Pt.label || "Start";
				const to_Nm = aliased_Land_Gate ? (aliased_Land_Gate.label + " (Teleport Spawn)") : (leg.tp_Landing.label || "Teleport Spawn");
				const tp_Tip = leg.from_Inside_Quest
					? ("Cast " + leg.tp_Landing.method_Label + " directly from inside " + prev_Nm + " (" + leg.tp_Landing.cost_Sec + "s incl. load + " + leg.post_Walk_Sec + "s from Spawn) instead of Recalling (" + leg.tp_Landing.recall_Exit_Sec + "s incl. load) & walking (" + leg.walk_Sec + "s) — saves ~" + leg.saved_Sec + "s! (Both share 1 dungeon-exit load screen.)")
					: ("Mid-hub " + leg.tp_Landing.method_Label + " to " + to_Nm + " (" + leg.tp_Landing.cost_Sec + "s load+cast + " + leg.post_Walk_Sec + "s) saves ~" + leg.saved_Sec + "s vs walking (" + leg.walk_Sec + "s)!");
				route_TP_Specs.push({
					kind: "tp",
					a: { u: Number(a.u), v: Number(a.v) },
					b: { u: Number(b.u), v: Number(b.v) },
					origin_R: (i === 0 && !cur_From_Quest) ? 8.6 : (cur_Pt && cur_Pt.is_Quest_Giver_Stop ? 9.5 : 11.1),
					dest_R: 8.8,
					color: "#c084fc",
					tag_Text: "⚡ TP",
					from_Label: prev_Nm,
					to_Label: to_Nm,
					method_Label: leg.tp_Landing.method_Label || "Teleport",
					detail_Line: tp_Tip,
					leg_Idx: i,
					step_Num: st.display_Step_Num || (i + 1)
				});
				leg_Summary_Parts.push("<span class = \"hm_Route_TP_Pill\" onmouseenter = \"set_Hub_Map_Route_Focus([" + i + "], [" + (route_TP_Specs.length - 1) + "])\" onmouseleave = \"clear_Hub_Map_Route_Focus()\" title = \"" + escape_HTML_Attribute(tp_Tip) + "\">⚡ " + escape_HTML_Attribute(leg.tp_Landing.method_Label) + " (−" + Math.round(leg.saved_Sec) + "s)</span>");
			}

			// Dual Door + Teleporting NPC arc (talk to NPC -> warps directly into dungeon, skipping door walk!)
			if(!is_QG_Stop && st.enter_Via_NPC)
			{
				const a = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(st.enter_Via_NPC) : { u: st.enter_Via_NPC.u, v: st.enter_Via_NPC.v };
				const b = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(st) : { u: st.u, v: st.v };
				route_TP_Specs.push({
					kind: "npc_warp",
					a: { u: Number(a.u), v: Number(a.v) },
					b: { u: Number(b.u), v: Number(b.v) },
					origin_R: 9.5,
					dest_R: 11.1,
					color: "#a78bfa",
					tag_Text: "⚡ NPC",
					from_Label: st.enter_Via_NPC.name || "Quest NPC",
					to_Label: st.name || "Quest Entrance",
					method_Label: "Quest-Giver Direct Warp",
					detail_Line: "Talk to " + (st.enter_Via_NPC.name || "NPC") + " to pick up & teleport straight into " + (st.name || "the quest") + " without walking to the physical door.",
					leg_Idx: i,
					step_Num: st.display_Step_Num || (i + 1)
				});
			}

			const drop_Badge = leg.has_Drop ? " <span class = \"hm_Drop_Tag\" title = \"Uses elevated Z=1 → Z=0 drop-down shortcut\">⬇</span>" : "";
			const jump_Badge = leg.has_Jump ? " <span class = \"hm_Jump_Tag\" title = \"Uses Jump / flat-ledge climb shortcut onto terrace or low rooftop\">⬆</span>" : "";
			const vert_Note = (leg.has_Jump ? " · includes Jump climb" : "") + (leg.has_Drop ? " · includes Z=1→Z=0 drop-down" : "");
			const focus_Legs_Chip = "[" + i + ((i + 1 < active_Route_Steps.length) ? ("," + (i + 1)) : "") + "]";

			if(is_Detour_Stop)
			{
				const safe_DT_Id = escape_HTML_Attribute(st.detour_Id || "").replace(/'/g, "\\'");
				leg_Summary_Parts.push("<button type = \"button\" class = \"hm_Route_Step_Chip is_Detour\" onclick = \"open_Hub_Forced_Detour_Context_Menu(event, '" + safe_DT_Id + "')\" oncontextmenu = \"open_Hub_Forced_Detour_Context_Menu(event, '" + safe_DT_Id + "')\" onmouseenter = \"set_Hub_Map_Route_Focus(" + focus_Legs_Chip + ")\" onmouseleave = \"clear_Hub_Map_Route_Focus()\" title = \"" + escape_HTML_Attribute("Forced Detour: " + st.name + " · Road leg: " + Math.round(leg.meters) + "m (~" + Math.round(leg_Total_Sec) + "s" + vert_Note + ") · Click/Right-click to reorder or remove") + "\"><span class = \"hm_Step_Num\" style = \"background:#ec4899;color:#fff;\">📌</span> " + escape_HTML_Attribute(st.name) + jump_Badge + drop_Badge + " <span class = \"hm_Step_Dist\">(" + Math.round(leg.meters) + "m)</span></button>");
			}
			else if(is_QG_Stop)
			{
				const is_TI = st.step_Kind === "turn_in" || st.step_Kind === "turn_in_pickup";
				const chip_Cls = is_TI ? "hm_Route_Step_Chip is_TurnIn" : "hm_Route_Step_Chip is_Pickup";
				const badge_Sym = st.step_Kind === "turn_in_pickup" ? "↩💬" : (is_TI ? "↩" : "💬");
				const tavern_Tag = st.indoor_Tavern ? (" (inside " + st.indoor_Tavern + ")") : "";
				const tip_Bits = [];
				if(Array.isArray(st.turn_In_For) && st.turn_In_For.length > 0)
				{
					tip_Bits.push("Turn in: " + st.turn_In_For.join(", ") + (st.unlocks_Quests && st.unlocks_Quests.length > 0 ? (" → unlocks " + st.unlocks_Quests.join(", ")) : ""));
				}
				if(Array.isArray(st.for_Quests) && st.for_Quests.length > 0)
				{
					tip_Bits.push("Pick up: " + st.for_Quests.join(", "));
				}
				if(st.min_Bestow_Level > 1) { tip_Bits.push("Min Bestow Level: " + st.min_Bestow_Level); }
				if(st.share_Disabled) { tip_Bits.push("Not Shareable"); }
				if(st.min_Lvl_Warning) { tip_Bits.push("⚠️ " + st.min_Lvl_Warning); }
				tip_Bits.push("Road leg: " + Math.round(leg.meters) + "m (~" + Math.round(leg_Total_Sec) + "s" + (indoor_Sec > 0 ? (" incl. +" + indoor_Sec + "s indoor tavern loads") : "") + vert_Note + ")");
				const short_Desc = is_TI
					? ("Turn in" + (st.for_Quests && st.for_Quests.length > 0 ? " + Pick up" : ""))
					: (st.for_Quests && st.for_Quests.length === 1 ? st.for_Quests[0] : ((st.for_Quests ? st.for_Quests.length : 1) + " quests"));
				leg_Summary_Parts.push("<button type = \"button\" class = \"" + chip_Cls + "\" onmouseenter = \"set_Hub_Map_Route_Focus(" + focus_Legs_Chip + ")\" onmouseleave = \"clear_Hub_Map_Route_Focus()\" title = \"" + escape_HTML_Attribute(st.npc_Name + tavern_Tag + " · " + tip_Bits.join(" · ")) + "\"><span class = \"hm_Step_Num\">" + badge_Sym + "</span> " + escape_HTML_Attribute(st.npc_Name) + jump_Badge + drop_Badge + " <span class = \"hm_Step_Dist\">(" + escape_HTML_Attribute(short_Desc) + " · " + Math.round(leg.meters) + "m)</span></button>");
			}
			else
			{
				const disp_Num = st.display_Step_Num || (i + 1);
				const global_Hint = (st.global_Route_Step > 0 && route_Info.total_Route_Steps > 0) ? ("Global Step #" + st.global_Route_Step + "/" + route_Info.total_Route_Steps + " (Hub Stop " + st.route_Step + ") · ") : "";
				const npc_Warp_Hint = st.enter_Via_NPC ? (" · Enter via " + st.enter_Via_NPC.name + " (NPC teleports inside)") : "";
				const indoor_Hint = st.containing_Area
					? (same_Indoor
						? (" · Already inside " + st.containing_Area + " (+" + indoor_Sec + "s walk, 0 extra load)")
						: (" · Inside " + st.containing_Area + " (+" + indoor_Sec + "s load+walk)"))
					: "";
				const npc_Warp_Tag = st.enter_Via_NPC ? (" <span class = \"hm_NPC_Warp_Tag\" title = \"Talk to " + escape_HTML_Attribute(st.enter_Via_NPC.name) + " to pick up &amp; teleport straight inside (no door walk!)\">⚡" + escape_HTML_Attribute(st.enter_Via_NPC.name.split(",")[0]) + "</span>") : "";
				const forced_Cls = st.force_Include_This_Life ? " is_Forced_Quest" : "";
				const forced_Tag = st.force_Include_This_Life ? " <span title = \"Forced quest — routed regardless of weight\">🎯</span>" : "";
				leg_Summary_Parts.push("<button type = \"button\" class = \"hm_Route_Step_Chip" + forced_Cls + "\" onclick = \"select_Hub_Map_Quest_Pin(" + idx_In_All + ")\" oncontextmenu = \"open_Hub_Map_Quest_Context_Menu(event, " + idx_In_All + ")\" onmouseenter = \"set_Hub_Map_Route_Focus(" + focus_Legs_Chip + ")\" onmouseleave = \"clear_Hub_Map_Route_Focus()\" title = \"" + escape_HTML_Attribute(global_Hint) + "Road leg: " + Math.round(leg.meters) + "m (~" + Math.round(leg_Total_Sec) + "s" + vert_Note + indoor_Hint + npc_Warp_Hint + ") · W/T: " + st.wt.toFixed(2) + " · Right-click to Skip This Life\"><span class = \"hm_Step_Num\">" + disp_Num + "</span> " + forced_Tag + escape_HTML_Attribute(st.name) + npc_Warp_Tag + jump_Badge + drop_Badge + " <span class = \"hm_Step_Dist\">(" + Math.round(leg.meters) + "m)</span></button>");
			}

			if(leg.points && leg.points.length >= 2)
			{
				const orig_Is_Portal = (i === 0 && !cur_From_Quest) || Boolean(leg.used_TP);
				const orig_R = orig_Is_Portal ? 8.6 : (cur_Pt && cur_Pt.is_Quest_Giver_Stop ? 9.5 : 11.1);
				const dest_R = (is_QG_Stop || st.enter_Via_NPC) ? 9.5 : 11.1;
				const segs = (Array.isArray(leg.segments) && leg.segments.length > 0)
					? leg.segments
					: [{ kind: "walk", points: leg.points, dz_M: 0 }];
				route_Leg_Layers.push({ idx: i, points: leg.points, segments: segs, origin_R: orig_R, dest_R: dest_R });
			}
			cur_Pt = st;
			cur_From_Quest = !is_QG_Stop;
		}

		// Apply transit-map Parallel Two-Lane Offset across overlapping/out-and-back WALK segments only
		// (drop/jump/teleport endpoints stay pinned right on their takeoff ledges & landing pads!)
		const walk_Flat_Polys = [];
		const walk_Back_Refs = [];
		for(let ri = 0; ri < route_Leg_Layers.length; ri++)
		{
			const segs = route_Leg_Layers[ri].segments;
			for(let si = 0; si < segs.length; si++)
			{
				if(segs[si].kind === "walk" && Array.isArray(segs[si].points) && segs[si].points.length >= 2)
				{
					walk_Flat_Polys.push(segs[si].points);
					walk_Back_Refs.push({ ri: ri, si: si });
				}
			}
		}
		const offset_Walk_Polys = apply_Parallel_Lane_Offsets_To_Legs(walk_Flat_Polys, 2.8 * sf_Hub.map_Base);
		const seg_Offset_Map = new Map();
		for(let wi = 0; wi < walk_Back_Refs.length; wi++)
		{
			const ref = walk_Back_Refs[wi];
			seg_Offset_Map.set(ref.ri + "|" + ref.si, offset_Walk_Polys[wi] || walk_Flat_Polys[wi]);
		}

		const rendered_Leg_Groups = [];
		for(let ri = 0; ri < route_Leg_Layers.length; ri++)
		{
			const rl = route_Leg_Layers[ri];
			const leg_Idx = rl.idx;
			const tier_Cls = leg_Idx === 0 ? "is_Primary_Leg" : (leg_Idx === 1 ? "is_Second_Leg" : "is_Later_Leg");
			const leg_Color = leg_Idx === 0 ? "#38bdf8" : (leg_Idx === 1 ? "#30b0e6" : "#2699cc");
			const inner_Parts = [];
			const last_Seg_Idx = rl.segments.length - 1;
			for(let si = 0; si < rl.segments.length; si++)
			{
				const seg = rl.segments[si];
				if(!Array.isArray(seg.points) || seg.points.length < 2) { continue; }
				if(seg.kind === "walk")
				{
					const pts_Off = seg_Offset_Map.get(ri + "|" + si) || seg.points;
					const pts_Str = pts_Off.map(p => p.u.toFixed(1) + "," + p.v.toFixed(1)).join(" ");
					const mid_Chev = render_Route_Mid_Flow_Chevrons_SVG(pts_Off, leg_Color, true, true, tier_Cls, {
						origin_R: si === 0 ? rl.origin_R : 2.5,
						dest_R: si === last_Seg_Idx ? rl.dest_R : 2.5,
						zoom_Scale: hub_Map_Zoom_State.scale
					});
					inner_Parts.push("<polyline class = \"hm_Route_Halo " + tier_Cls + "\" points = \"" + pts_Str + "\"/>");
					inner_Parts.push("<polyline class = \"hm_Route_Line " + tier_Cls + "\" points = \"" + pts_Str + "\"/>");
					if(mid_Chev) { inner_Parts.push(mid_Chev); }
				}
				else if(seg.kind === "drop")
				{
					const a = seg.points[0], b = seg.points[seg.points.length - 1];
					const mx = ((a.u + b.u) * 0.5).toFixed(1), my = ((a.v + b.v) * 0.5).toFixed(1);
					const drop_Str = a.u.toFixed(1) + "," + a.v.toFixed(1) + " " + b.u.toFixed(1) + "," + b.v.toFixed(1);
					const tip = seg.dz_M > 0 ? ("Walk to ledge, drop ~" + Math.round(seg.dz_M) + "m, continue walking") : "Walk to ledge, drop down, continue walking";
					inner_Parts.push("<g class = \"hm_Route_Drop_Seg\"><title>" + escape_HTML_Attribute(tip) + "</title>"
						+ "<polyline class = \"hm_Route_Drop_Halo\" points = \"" + drop_Str + "\"/>"
						+ "<polyline class = \"hm_Route_Drop_Line\" points = \"" + drop_Str + "\"/>"
						+ "<circle class = \"hm_Drop_Endpoint_Takeoff\" cx = \"" + a.u.toFixed(1) + "\" cy = \"" + a.v.toFixed(1) + "\" r = \"2.8\"/>"
						+ "<circle class = \"hm_Drop_Endpoint_Land\" cx = \"" + b.u.toFixed(1) + "\" cy = \"" + b.v.toFixed(1) + "\" r = \"3.2\"/>"
						+ "<text class = \"hm_Route_Vert_Badge is_Drop\" x = \"" + mx + "\" y = \"" + (Number(my) - 3.5).toFixed(1) + "\" text-anchor = \"middle\">⬇" + (seg.dz_M >= 5 ? (Math.round(seg.dz_M) + "m") : "") + "</text>"
						+ "</g>");
				}
				else if(seg.kind === "teleport")
				{
					const a = seg.points[0], b = seg.points[seg.points.length - 1];
					const mx = ((a.u + b.u) * 0.5).toFixed(1), my = ((a.v + b.v) * 0.5).toFixed(1);
					const lift_Str = a.u.toFixed(1) + "," + a.v.toFixed(1) + " " + b.u.toFixed(1) + "," + b.v.toFixed(1);
					inner_Parts.push("<g class = \"hm_Route_Lift_Seg\"><title>Take in-hub lift / elevator transition</title>"
						+ "<polyline class = \"hm_Route_Lift_Halo\" points = \"" + lift_Str + "\"/>"
						+ "<polyline class = \"hm_Route_Lift_Line\" points = \"" + lift_Str + "\"/>"
						+ "<circle class = \"hm_Lift_Endpoint\" cx = \"" + a.u.toFixed(1) + "\" cy = \"" + a.v.toFixed(1) + "\" r = \"2.8\"/>"
						+ "<circle class = \"hm_Lift_Endpoint\" cx = \"" + b.u.toFixed(1) + "\" cy = \"" + b.v.toFixed(1) + "\" r = \"2.8\"/>"
						+ "<text class = \"hm_Route_Vert_Badge is_Lift\" x = \"" + mx + "\" y = \"" + (Number(my) - 3.5).toFixed(1) + "\" text-anchor = \"middle\">⇕ Lift</text>"
						+ "</g>");
				}
				else if(seg.kind === "jump")
				{
					const a = seg.points[0], b = seg.points[seg.points.length - 1];
					const mx = ((a.u + b.u) * 0.5).toFixed(1), my = ((a.v + b.v) * 0.5).toFixed(1);
					const jmp_Str = a.u.toFixed(1) + "," + a.v.toFixed(1) + " " + b.u.toFixed(1) + "," + b.v.toFixed(1);
					const tip = seg.dz_M > 0 ? ("Jump / climb ~" + seg.dz_M.toFixed(1) + "m") : "Jump / climb ledge";
					inner_Parts.push("<g class = \"hm_Route_Jump_Seg\"><title>" + escape_HTML_Attribute(tip) + "</title>"
						+ "<polyline class = \"hm_Route_Drop_Halo\" points = \"" + jmp_Str + "\"/>"
						+ "<polyline class = \"hm_Route_Jump_Line\" points = \"" + jmp_Str + "\"/>"
						+ "<text class = \"hm_Route_Vert_Badge is_Jump\" x = \"" + mx + "\" y = \"" + (Number(my) - 3.5).toFixed(1) + "\" text-anchor = \"middle\">⬆</text>"
						+ "</g>");
				}
			}
			rendered_Leg_Groups.push(
				"<g class = \"hm_Route_Leg_Group " + tier_Cls + "\" data-leg-idx = \"" + leg_Idx + "\" oncontextmenu = \"open_Hub_Map_Route_Leg_Context_Menu(event, " + leg_Idx + ")\" onmouseenter = \"set_Hub_Map_Route_Focus([" + leg_Idx + "])\" onmouseleave = \"clear_Hub_Map_Route_Focus()\">"
				+ inner_Parts.join("")
				+ "</g>"
			);
		}

		// Optional Ideal / Nearest Planned Class Trainer Leg (layered underneath primary sweep legs)
		if(hub_Map_Trainer_Plan.route_To_Trainer && ideal_Trainer_Info && ideal_Trainer_Info.points && ideal_Trainer_Info.points.length >= 2)
		{
			const tr_Pts = ideal_Trainer_Info.points.map(p => p.u.toFixed(1) + "," + p.v.toFixed(1)).join(" ");
			svg_Parts.push("<polyline class = \"hm_Trainer_Leg_Halo\" points = \"" + tr_Pts + "\"/>");
			svg_Parts.push("<polyline class = \"hm_Trainer_Leg_Line\" points = \"" + tr_Pts + "\"/>");
			const tr_Chev = render_Route_Mid_Flow_Chevrons_SVG(ideal_Trainer_Info.points, "#10b981", true, true, false);
			if(tr_Chev) { svg_Parts.push(tr_Chev); }
			const tr_Tip = ideal_Trainer_Info.poi.name + " — " + ideal_Trainer_Info.reason + " (" + Math.round(ideal_Trainer_Info.meters) + "m, ~" + ideal_Trainer_Info.seconds + "s via " + ideal_Trainer_Info.mode + ")";
			leg_Summary_Parts.push("<span class = \"hm_Route_Trainer_Chip\" title = \"" + escape_HTML_Attribute(tr_Tip) + "\">🎓 " + escape_HTML_Attribute(ideal_Trainer_Info.poi.name) + " (" + Math.round(ideal_Trainer_Info.meters) + "m)</span>");
		}

		// Exit Handoff Leg & Clickable Next-Hub Pill on the final quest of this Hub Pass (layered underneath primary sweep legs)
		const sel_Pass = route_Info.selected_Pass;
		let exit_Label_SVG = "";
		if(sel_Pass && sel_Pass.exit_Next_Hub && cur_Pt)
		{
			const exit_P = (sel_Pass.exit_Portal_Key && sel_Pass.exit_Portal_Key !== "__Direct_TP__")
				? get_Hub_Map_Portal_UV(active_Hub_Map_Key, sel_Pass.exit_Portal_Key)
				: null;
			const cur_Disp = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(cur_Pt) : cur_Pt;
			if(exit_P)
			{
				const ex_Route = compute_Hub_Obstacle_Route(active_Hub_Map_Key, cur_Pt, exit_P, mob_Cfg);
				if(ex_Route && ex_Route.points && ex_Route.points.length >= 2)
				{
					const ex_Str = ex_Route.points.map(p => p.u.toFixed(1) + "," + p.v.toFixed(1)).join(" ");
					svg_Parts.push("<polyline class = \"hm_Exit_Handoff_Halo\" points = \"" + ex_Str + "\"/>");
					svg_Parts.push("<polyline class = \"hm_Exit_Handoff_Line\" points = \"" + ex_Str + "\"/>");
					const ex_Chev = render_Route_Mid_Flow_Chevrons_SVG(ex_Route.points, "#f59e0b", true, true, false);
					if(ex_Chev) { svg_Parts.push(ex_Chev); }
				}
				const ex_Disp = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(exit_P) : exit_P;
				exit_Label_SVG = "<text class = \"hm_Exit_Handoff_Label\" x = \"" + ex_Disp.u.toFixed(1) + "\" y = \"" + (ex_Disp.v + 18).toFixed(1) + "\">EXIT → " + escape_HTML_Attribute(sel_Pass.exit_Next_Hub) + "</text>";
			}
			else
			{
				exit_Label_SVG = "<text class = \"hm_Exit_Handoff_Label\" x = \"" + cur_Disp.u.toFixed(1) + "\" y = \"" + (cur_Disp.v - 18).toFixed(1) + "\">⚡ " + escape_HTML_Attribute(sel_Pass.exit_Method || "TP") + " → " + escape_HTML_Attribute(sel_Pass.exit_Next_Hub) + "</text>";
			}
			const safe_Nxt = escape_HTML_Attribute(sel_Pass.exit_Next_Hub).replace(/'/g, "\\'");
			const safe_Arr = escape_HTML_Attribute(sel_Pass.exit_Next_Arrival || "__Default__").replace(/'/g, "\\'");
			const exit_Lbl = "Exit → " + sel_Pass.exit_Next_Hub + " (" + (sel_Pass.exit_Method || "Transit") + (sel_Pass.exit_Min > 0 ? (" · " + sel_Pass.exit_Min + "m") : "") + ") ↗";
			leg_Summary_Parts.push("<button type = \"button\" class = \"hm_Exit_Handoff_Chip\" onclick = \"jump_To_Exit_Handoff_Hub('" + safe_Nxt + "', '" + safe_Arr + "')\" title = \"" + escape_HTML_Attribute(sel_Pass.exit_Route_Text || ("Jump to " + sel_Pass.exit_Next_Hub)) + "\">" + escape_HTML_Attribute(exit_Lbl) + "</button>");
		}

		// Build de-clumped thin SOLID Teleport / NPC-Warp arcs with Start + End rim arrows & hoverable X → Y tooltips!
		const route_TP_Layers = [];
		if(route_TP_Specs.length > 0)
		{
			// Group converging arcs by destination pocket so multiple TP arcs arriving at Teleport Spawn fan cleanly
			// into distinct approach lanes without stacking or obfuscating their end arrowheads!
			const dest_Buckets = new Map();
			for(let ti = 0; ti < route_TP_Specs.length; ti++)
			{
				const sp = route_TP_Specs[ti];
				const dk = Math.round(sp.b.u / 10) + "," + Math.round(sp.b.v / 10);
				if(!dest_Buckets.has(dk)) { dest_Buckets.set(dk, []); }
				dest_Buckets.get(dk).push({ idx: ti, ang: Math.atan2(sp.a.v - sp.b.v, sp.a.u - sp.b.u) });
			}
			const fan_Meta = new Map();
			dest_Buckets.forEach(list =>
			{
				list.sort((x, y) => x.ang - y.ang);
				const cnt = list.length;
				for(let k = 0; k < cnt; k++)
				{
					// Alternate curvature sign & stagger bend depth when 2+ arcs converge on the same landing pin
					const centered = k - (cnt - 1) / 2;
					const sign = (cnt === 1) ? 1 : ((k % 2 === 0) ? 1 : -1);
					const mult = (cnt === 1) ? 1.0 : (0.78 + Math.abs(centered) * 0.42);
					// Slight rim-arrival angular separation (+-6..14 deg) when arcs approach from nearly identical angles
					const prev_Close = k > 0 && Math.abs(list[k].ang - list[k - 1].ang) < 0.42;
					const next_Close = k + 1 < cnt && Math.abs(list[k + 1].ang - list[k].ang) < 0.42;
					const extra_Rad = (prev_Close || next_Close) ? (centered * 3.8 * sf_Hub.map_Base) : 0;
					fan_Meta.set(list[k].idx, { sign: sign, mult: mult, slot: k, total: cnt, extra_End_R: Math.abs(extra_Rad) });
				}
			});

			for(let ti = 0; ti < route_TP_Specs.length; ti++)
			{
				const sp = route_TP_Specs[ti];
				const fm = fan_Meta.get(ti) || { sign: 1, mult: 1.0, slot: 0, total: 1, extra_End_R: 0 };
				const a = sp.a, b = sp.b;
				const mx = (a.u + b.u) / 2, my = (a.v + b.v) / 2;
				const dx = b.u - a.u, dy = b.v - a.v;
				const len = Math.max(1, Math.hypot(dx, dy));
				const base_Bend = Math.min((sp.kind === "npc_warp" ? 28 : 38) * sf_Hub.map_Base, len * 0.21);
				const bend = base_Bend * fm.sign * fm.mult;
				const cx = mx - (dy / len) * bend;
				const cy = my + (dx / len) * bend;

				// Sample smooth 20-segment quadratic Bezier polyline so Start+End rim triangles stay glued at every zoom!
				const seg_N = 20;
				const poly_Pts = [];
				for(let k = 0; k <= seg_N; k++)
				{
					const t = k / seg_N;
					const mt = 1 - t;
					poly_Pts.push({
						u: mt * mt * a.u + 2 * mt * t * cx + t * t * b.u,
						v: mt * mt * a.v + 2 * mt * t * cy + t * t * b.v
					});
				}
				const pts_Str = poly_Pts.map(p => p.u.toFixed(1) + "," + p.v.toFixed(1)).join(" ");
				const chev_HTML = render_Route_Mid_Flow_Chevrons_SVG(poly_Pts, sp.color, true, true, "is_TP_Arrow", {
					origin_R: sp.origin_R,
					dest_R: sp.dest_R + fm.extra_End_R,
					zoom_Scale: hub_Map_Zoom_State.scale
				});
				const lx = (0.25 * a.u + 0.5 * cx + 0.25 * b.u).toFixed(1);
				const ly = (0.25 * a.v + 0.5 * cy + 0.25 * b.v - 4.5).toFixed(1);
				const tp_Idx = hub_Map_Last_Rendered_TP_Arcs.length;
				hub_Map_Last_Rendered_TP_Arcs.push(sp);
				const kind_Cls = sp.kind === "npc_warp" ? " is_NPC_Warp" : "";
				route_TP_Layers.push(
					"<g class = \"hm_TP_Arc_Group" + kind_Cls + "\" data-tp-idx = \"" + tp_Idx + "\" data-leg-idx = \"" + sp.leg_Idx + "\""
					+ " onmouseenter = \"show_Hub_Map_TP_Arc_Tooltip(event, " + tp_Idx + ")\""
					+ " onmousemove = \"move_Hub_Map_Tooltip(event)\""
					+ " onmouseleave = \"hide_Hub_Map_TP_Arc_Tooltip()\">"
					+ "<polyline class = \"hm_TP_Arc_Hit\" points = \"" + pts_Str + "\"/>"
					+ "<polyline class = \"hm_TP_Arc_Halo\" points = \"" + pts_Str + "\"/>"
					+ "<polyline class = \"hm_TP_Arc_Line\" points = \"" + pts_Str + "\"/>"
					+ (chev_HTML || "")
					+ (len >= 58 * sf_Hub.map_Base ? ("<text class = \"hm_TP_Arc_Label\" x = \"" + lx + "\" y = \"" + ly + "\">" + escape_HTML_Attribute(sp.tag_Text) + "</text>") : "")
					+ "</g>"
				);
			}
		}

		// Emit sweep legs in REVERSE order (last leg -> Leg 1) so the first suggested path ALWAYS sits cleanly on top!
		for(let li = rendered_Leg_Groups.length - 1; li >= 0; li--)
		{
			svg_Parts.push(rendered_Leg_Groups[li]);
		}
		for(let ti = route_TP_Layers.length - 1; ti >= 0; ti--)
		{
			svg_Parts.push(route_TP_Layers[ti]);
		}
		if(exit_Label_SVG) { svg_Parts.push(exit_Label_SVG); }

		const start_Disp = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(start_Pt) : start_Pt;
		if(start_Pt.is_Live_Inside)
		{
			svg_Parts.push("<circle class = \"hm_Inside_Quest_Ring\" cx = \"" + start_Disp.u.toFixed(1) + "\" cy = \"" + start_Disp.v.toFixed(1) + "\" r = \"16\"/>");
		}
		else
		{
			svg_Parts.push("<circle cx = \"" + start_Disp.u.toFixed(1) + "\" cy = \"" + start_Disp.v.toFixed(1) + "\" r = \"14\" fill = \"none\" stroke = \"#38bdf8\" stroke-width = \"2.5\" stroke-dasharray = \"4 3\"/>");
		}
	}

	const route_Strip = document.getElementById("hm_Route_Order_Strip");
	if(route_Strip)
	{
		if(leg_Summary_Parts.length > 0 && start_Pt)
		{
			let start_Prefix_HTML = "<span class = \"hm_Route_Start_Tag\">Start: <strong>" + escape_HTML_Attribute(start_Pt.label || "Arrival") + "</strong></span>";
			if(start_Pt.is_Live_Inside)
			{
				start_Prefix_HTML = "<span class = \"hm_Route_Start_Tag is_Live_Inside\">📍 Inside <strong>" + escape_HTML_Attribute(start_Pt.name || start_Pt.label) + "</strong> (next exit move)</span>";
			}
			else if(active_Hub_Map_Custom_Start_Pt && active_Hub_Map_Custom_Start_Pt.auto_Mode === "tp" && active_Hub_Map_Custom_Start_Pt.source_Quest)
			{
				start_Prefix_HTML = "<span class = \"hm_Route_Start_Tag\">Start: <strong>" + escape_HTML_Attribute(start_Pt.label) + "</strong> <span class = \"hm_Start_Sub\">(⚡ TP from " + escape_HTML_Attribute(active_Hub_Map_Custom_Start_Pt.source_Quest.name) + ")</span>"
					+ " <button type = \"button\" class = \"hm_Route_Inline_Btn\" onclick = \"swap_Hub_Map_Auto_Exit_Mode('recall')\" title = \"Switch starting point to the quest's exit if you Recalled instead of Teleporting\">Actually Recalled?</button>"
					+ " <button type = \"button\" class = \"hm_Route_Inline_Btn\" onclick = \"reset_Hub_Map_Start_To_Arrival()\" title = \"Reset route start back to the Start / Arrival dropdown\">Reset</button></span>";
			}
			else if(active_Hub_Map_Custom_Start_Pt && active_Hub_Map_Custom_Start_Pt.auto_Mode === "recall" && active_Hub_Map_Custom_Start_Pt.source_Quest)
			{
				start_Prefix_HTML = "<span class = \"hm_Route_Start_Tag\">Start: <strong>" + escape_HTML_Attribute(start_Pt.label) + "</strong> <span class = \"hm_Start_Sub\">(after ✓)</span>"
					+ (active_Hub_Map_Custom_Start_Pt.tp_Portal ? " <button type = \"button\" class = \"hm_Route_Inline_Btn\" onclick = \"swap_Hub_Map_Auto_Exit_Mode('tp')\" title = \"Switch starting point to Teleport Spawn if you cast Teleport / D12 out of the quest\">Used Teleport?</button>" : "")
					+ " <button type = \"button\" class = \"hm_Route_Inline_Btn\" onclick = \"reset_Hub_Map_Start_To_Arrival()\" title = \"Reset route start back to the Start / Arrival dropdown\">Reset</button></span>";
			}
			else if(active_Hub_Map_Custom_Start_Pt)
			{
				start_Prefix_HTML = "<span class = \"hm_Route_Start_Tag\">Start: <strong>" + escape_HTML_Attribute(start_Pt.label || "Custom") + "</strong>"
					+ " <button type = \"button\" class = \"hm_Route_Inline_Btn\" onclick = \"reset_Hub_Map_Start_To_Arrival()\" title = \"Reset route start back to the Start / Arrival dropdown\">Reset</button></span>";
			}
			route_Strip.style.display = "flex";
			route_Strip.innerHTML = start_Prefix_HTML
				+ "<span class = \"hm_Route_Arrow_Txt\">→</span>"
				+ leg_Summary_Parts.join("<span class = \"hm_Route_Arrow_Txt\">→</span>");
		}
		else
		{
			route_Strip.style.display = "none";
		}
	}

	// 2. In-game style Portal Markers with automatic overlap clustering (clicking overlapping portals opens a selection menu!)
	hub_Map_Last_Rendered_Portal_Clusters = [];
	const gh_Farshift_States_Map = (active_Hub_Map_Key === "Gianthold" && typeof get_Gianthold_Farshift_Unlock_States === "function")
		? get_Gianthold_Farshift_Unlock_States()
		: null;
	if(Array.isArray(hub.portals))
	{
		const vis_Portals = [];
		for(let i = 0; i < hub.portals.length; i++)
		{
			const p = hub.portals[i];
			const dp = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(p) : { u: p.u, v: p.v };
			const aliased_Gate = hub_TP_Alias_Map.tp_To_Gate.get(p.key);
			if(aliased_Gate) { continue; }
			const aliased_TPs_Here = hub_TP_Alias_Map.gate_To_TPs.get(p.key) || null;
			const is_Start = !active_Hub_Map_Custom_Start_Pt && arr_Portal && (arr_Portal.key === p.key || (aliased_TPs_Here && aliased_TPs_Here.some(tp => tp.key === arr_Portal.key)));
			if(p.arrival_Only && !is_Start) { continue; }
			const p_Kind = p.kind || "hub";
			const is_Gate_Kind = (p_Kind === "hub" || p_Kind === "wilderness");
			if(!is_Start && !should_Show_Hub_Portal_Kind(p_Kind))
			{
				continue;
			}
			let is_Farshift_Locked = false;
			if(gh_Farshift_States_Map && String(p.key || "").startsWith("__Farshift_") && typeof get_Gianthold_Farshift_Point_By_Portal_Key === "function")
			{
				const fp = get_Gianthold_Farshift_Point_By_Portal_Key(p.key);
				if(fp && gh_Farshift_States_Map[fp.id] && !gh_Farshift_States_Map[fp.id].unlocked) { is_Farshift_Locked = true; }
			}
			vis_Portals.push({ portal: p, dp: dp, is_Start: is_Start, kind: p_Kind, is_Gate_Kind: is_Gate_Kind, is_Farshift_Locked: is_Farshift_Locked });
		}

		// Group portals whose display coordinates overlap or sit within click-radius (e.g. Harbor Docks 3BC + Ataraxia, Sharn Docks, etc.)
		const cluster_Thresh = Math.max(10.5, 14.5 * sf_Hub.map_Base);
		const visited = new Array(vis_Portals.length).fill(false);
		for(let i = 0; i < vis_Portals.length; i++)
		{
			if(visited[i]) { continue; }
			visited[i] = true;
			const grp = [vis_Portals[i]];
			for(let g_Idx = 0; g_Idx < grp.length; g_Idx++)
			{
				const cur_Item = grp[g_Idx];
				for(let j = 0; j < vis_Portals.length; j++)
				{
					if(visited[j]) { continue; }
					const cand = vis_Portals[j];
					if(Math.hypot(cur_Item.dp.u - cand.dp.u, cur_Item.dp.v - cand.dp.v) <= cluster_Thresh)
					{
						visited[j] = true;
						grp.push(cand);
					}
				}
			}

			if(grp.length === 1)
			{
				const item = grp[0];
				const p = item.portal;
				const dp = item.dp;
				const is_Start = item.is_Start;
				const p_Kind = item.kind;
				const is_Locked_FS = Boolean(item.is_Farshift_Locked);
				const safe_Key = escape_HTML_Attribute(p.key);
				const safe_Lbl = escape_HTML_Attribute(is_Locked_FS ? (p.label + " — Unavailable") : p.label);
				const marker_SVG = typeof render_Hub_Portal_Marker_SVG === "function"
					? render_Hub_Portal_Marker_SVG(p_Kind, dp.u, dp.v, is_Start)
					: ("<polygon points = \"" + dp.u.toFixed(1) + "," + (dp.v - 7).toFixed(1) + " " + (dp.u + 7).toFixed(1) + "," + dp.v.toFixed(1) + " " + dp.u.toFixed(1) + "," + (dp.v + 7).toFixed(1) + " " + (dp.u - 7).toFixed(1) + "," + dp.v.toFixed(1) + "\"/>");
				const lock_Badge_SVG = is_Locked_FS
					? ("<g class = \"hm_Farshift_Lock_Badge\" pointer-events = \"none\">"
						+ "<circle cx = \"" + (dp.u + 7.2).toFixed(1) + "\" cy = \"" + (dp.v - 7.2).toFixed(1) + "\" r = \"5.8\" fill = \"#0f172a\" stroke = \"#f59e0b\" stroke-width = \"1.25\"/>"
						+ "<text x = \"" + (dp.u + 7.2).toFixed(1) + "\" y = \"" + (dp.v - 4.7).toFixed(1) + "\" text-anchor = \"middle\" font-size = \"6.8\" fill = \"#fde68a\">🔒</text>"
						+ "</g>")
					: "";
				svg_Parts.push("<g class = \"hm_Portal_Pin is_Kind_" + p_Kind + (is_Start ? " is_Start_Portal" : "") + (is_Locked_FS ? " is_Farshift_Locked" : "") + "\" style = \"transform-origin: " + dp.u.toFixed(1) + "px " + dp.v.toFixed(1) + "px;\" data-portal-key = \"" + safe_Key + "\" data-portal-label = \"" + safe_Lbl + "\" data-portal-kind = \"" + p_Kind + "\" data-is-gate = \"" + (item.is_Gate_Kind ? "1" : "0") + "\" onclick = \"select_Hub_Map_Arrival_Portal(this.getAttribute('data-portal-key'), this.getAttribute('data-portal-label'), this.getAttribute('data-portal-kind'), this.getAttribute('data-is-gate') === '1', event, " + dp.u.toFixed(1) + ", " + dp.v.toFixed(1) + ")\" oncontextmenu = \"open_Hub_Map_Portal_Context_Menu(event, this.getAttribute('data-portal-key'))\" onmouseenter = \"show_Hub_Map_Portal_Tooltip(event, this.getAttribute('data-portal-label'), this.getAttribute('data-portal-kind'), this.getAttribute('data-portal-key'))" + (is_Start ? "; set_Hub_Map_Route_Focus([0])" : "") + "\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()" + (is_Start ? "; clear_Hub_Map_Route_Focus()" : "") + "\">"
					+ marker_SVG
					+ lock_Badge_SVG
					+ "<text x = \"" + dp.u.toFixed(1) + "\" y = \"" + (dp.v - 11).toFixed(1) + "\" class = \"hm_Portal_Label is_Hover_Only\">" + safe_Lbl + "</text>"
					+ "</g>");
			}
			else
			{
				// Sort cluster so Hub / Wilderness travel exits appear first in selection menu, then Airship / Teleporter / Teleport
				const kind_Prio = { hub: 0, wilderness: 1, airship: 2, teleporter: 3, teleport: 4 };
				grp.sort((a, b) => (kind_Prio[a.kind] ?? 5) - (kind_Prio[b.kind] ?? 5));
				let sum_U = 0, sum_V = 0;
				let has_Start = false;
				for(let k = 0; k < grp.length; k++)
				{
					sum_U += grp[k].dp.u;
					sum_V += grp[k].dp.v;
					if(grp[k].is_Start) { has_Start = true; }
				}
				const cu = sum_U / grp.length;
				const cv = sum_V / grp.length;
				const rep = grp.find(it => it.is_Start) || grp[0];
				const c_Idx = hub_Map_Last_Rendered_Portal_Clusters.length;
				hub_Map_Last_Rendered_Portal_Clusters.push({ u: cu, v: cv, has_Start: has_Start, items: grp });
				const marker_SVG = typeof render_Hub_Portal_Marker_SVG === "function"
					? render_Hub_Portal_Marker_SVG(rep.kind, cu, cv, has_Start)
					: ("<polygon points = \"" + cu.toFixed(1) + "," + (cv - 7).toFixed(1) + " " + (cu + 7).toFixed(1) + "," + cv.toFixed(1) + " " + cu.toFixed(1) + "," + (cv + 7).toFixed(1) + " " + (cu - 7).toFixed(1) + "," + cv.toFixed(1) + "\"/>");
				const bx = (cu + 8.5).toFixed(1);
				const by = (cv - 7.5).toFixed(1);
				const badge_SVG = "<g class = \"hm_Portal_Cluster_Badge\" pointer-events = \"none\">"
					+ "<rect x = \"" + (cu + 2.0).toFixed(1) + "\" y = \"" + (cv - 13.0).toFixed(1) + "\" width = \"13.5\" height = \"10.5\" rx = \"5.2\"/>"
					+ "<text x = \"" + bx + "\" y = \"" + (cv - 5.2).toFixed(1) + "\">×" + grp.length + "</text>"
					+ "</g>";
				const hover_Summary = grp.map(it => it.portal.label).join(" / ");
				svg_Parts.push("<g class = \"hm_Portal_Pin is_Portal_Cluster is_Kind_" + rep.kind + (has_Start ? " is_Start_Portal" : "") + "\" style = \"transform-origin: " + cu.toFixed(1) + "px " + cv.toFixed(1) + "px;\" data-portal-cluster = \"" + c_Idx + "\" onclick = \"open_Hub_Map_Portal_Cluster_Menu(event, " + c_Idx + ", false)\" ondblclick = \"open_Hub_Map_Portal_Cluster_Menu(event, " + c_Idx + ", false)\" oncontextmenu = \"open_Hub_Map_Portal_Cluster_Menu(event, " + c_Idx + ", true)\" onmouseenter = \"show_Hub_Map_Portal_Cluster_Tooltip(event, " + c_Idx + ")" + (has_Start ? "; set_Hub_Map_Route_Focus([0])" : "") + "\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()" + (has_Start ? "; clear_Hub_Map_Route_Focus()" : "") + "\">"
					+ marker_SVG
					+ badge_SVG
					+ "<text x = \"" + cu.toFixed(1) + "\" y = \"" + (cv - 14.5).toFixed(1) + "\" class = \"hm_Portal_Label is_Hover_Only\">" + escape_HTML_Attribute(hover_Summary) + "</text>"
					+ "</g>");
			}
		}
	}

	// 2B. Golden Quest Giver NPC Nodes (shown when Quest Giver legend toggle enabled OR actively routed as Pickup / Turn-In / NPC Warp!)
	hub_Map_Last_Rendered_Quest_Givers = [];
	const hub_QGs = raw_Hub_QGs_For_Count;
	const show_QGs_Pin = hub_Map_Pin_Filters.show_Quest_Giver !== false;
	if(hub_QGs.length > 0)
	{
		for(let i = 0; i < hub_QGs.length; i++)
		{
			const qg = hub_QGs[i];
			const nk = String(qg.name || "").toLowerCase();
			const active_Role = (qg_Exp.routed_NPC_Roles && qg_Exp.routed_NPC_Roles.get(nk)) || "";
			if(!show_QGs_Pin && !active_Role) { continue; }
			// Avoid overlapping duplicate pins when an unrouted NPC stands right on top (<15px) of a drawn Quest Pin
			if(!active_Role)
			{
				let overlaps_Quest_Pin = false;
				for(let qi = 0; qi < drawn_Entries.length; qi++)
				{
					const de = drawn_Entries[qi];
					const dq = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(de) : { u: de.u, v: de.v };
					if(Math.hypot(qg.u - dq.u, qg.v - dq.v) < 15) { overlaps_Quest_Pin = true; break; }
				}
				if(overlaps_Quest_Pin) { continue; }
			}
			const qg_Idx = hub_Map_Last_Rendered_Quest_Givers.length;
			hub_Map_Last_Rendered_Quest_Givers.push({ npc: qg, role: active_Role });
			const dg = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(qg) : { u: qg.u, v: qg.v };
			const qg_Glyph = typeof render_Hub_Quest_Giver_Marker_SVG === "function"
				? render_Hub_Quest_Giver_Marker_SVG(dg.u, dg.v, active_Role || "idle")
				: ("<circle cx = \"" + dg.u.toFixed(1) + "\" cy = \"" + dg.v.toFixed(1) + "\" r = \"6\" fill = \"#fbbf24\" stroke = \"#000\" stroke-width = \"1.2\"/>");
			const focus_Legs = qg_Step_Leg_Map.get(nk);
			const f_Enter = (focus_Legs && focus_Legs.length > 0) ? ("; set_Hub_Map_Route_Focus([" + focus_Legs.join(",") + "])") : "";
			const f_Leave = (focus_Legs && focus_Legs.length > 0) ? "; clear_Hub_Map_Route_Focus()" : "";
			const qg_Lbl = qg.name + (qg.indoor_Tavern ? (" (" + qg.indoor_Tavern + ")") : "");
			svg_Parts.push("<g class = \"hm_Quest_Giver_Pin" + (active_Role ? (" is_Routed_" + active_Role) : "") + "\" style = \"transform-origin: " + dg.u.toFixed(1) + "px " + dg.v.toFixed(1) + "px;\" onclick = \"open_Hub_Map_Quest_Giver_Menu(event, " + qg_Idx + ")\" oncontextmenu = \"open_Hub_Map_Quest_Giver_Menu(event, " + qg_Idx + ")\" onmouseenter = \"show_Hub_Map_Quest_Giver_Tooltip(event, " + qg_Idx + ")" + f_Enter + "\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()" + f_Leave + "\">"
				+ qg_Glyph
				+ "<text class = \"hm_QG_Label is_Hover_Only\" x = \"" + dg.u.toFixed(1) + "\" y = \"" + (dg.v - 11.5).toFixed(1) + "\">" + escape_HTML_Attribute(qg_Lbl) + "</text>"
				+ "</g>");
		}
	}

	// 3. Quest Pins (draw completed/skip first, then unrouted, then routed steps with Step 1 on top!)
	const z_Order = { completed: 0, skip: 1, standard: 2, recommended: 3 };
	const sorted_Drawn = drawn_Entries.slice().sort((a, b) =>
	{
		const ra = (a.route_Step > 0 ? (1000 - a.route_Step) : 0) + (z_Order[a.status] || 0);
		const rb = (b.route_Step > 0 ? (1000 - b.route_Step) : 0) + (z_Order[b.status] || 0);
		return ra - rb;
	});

	for(let i = 0; i < sorted_Drawn.length; i++)
	{
		const e = sorted_Drawn[i];
		const dq = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(e) : { u: e.u, v: e.v };
		const is_Sel = active_Hub_Map_Selected_Quest === e.name;
		const disp_Step = e.display_Step_Num || e.route_Step;
		const is_Step_Range = e.route_Step > 0 && String(disp_Step).includes("–");
		const step_Digits = e.route_Step > 0 ? String(disp_Step).length : 0;
		const r_Pin = (e.route_Step > 0 || is_Sel) ? (step_Digits >= 3 ? 12.2 : (step_Digits === 2 ? 11.2 : 10.5)) : (e.status === "recommended" ? 9.5 : (e.status === "completed" ? 7.5 : 8.5));
		const cls = "hm_Quest_Pin is_Status_" + e.status + (e.wishlist_Items.length > 0 ? " has_Wishlist" : "") + (is_Sel ? " is_Selected" : "") + (!e.visible ? " is_Filtered_Row" : "");
		const idx_In_All = all_Entries.indexOf(e);
		const inner_Glyph = e.route_Step > 0
			? String(disp_Step)
			: (e.status === "completed" ? "✓" : (e.status === "skip" ? "✕" : (e.wishlist_Items.length > 0 ? "★" : (e.kind === "raid_npc" ? "R" : ""))));

		const use_Px_Quest = (typeof use_Pixel_Hub_Map_Icons === "function" && use_Pixel_Hub_Map_Icons()) && e.route_Step === 0 && e.status !== "completed" && e.status !== "skip";
		const focus_Enter_Attr = (e.route_Leg_Idx !== undefined && e.route_Step > 0)
			? ("; set_Hub_Map_Route_Focus([" + e.route_Leg_Idx + "," + (e.route_Leg_Idx + 1) + "])")
			: (e.route_Step > 0 ? ("; set_Hub_Map_Route_Focus([" + (e.route_Step - 1) + "," + e.route_Step + "])") : "");
		const focus_Leave_Attr = e.route_Step > 0 ? "; clear_Hub_Map_Route_Focus()" : "";
		let g_Html = "<g class = \"" + cls + (use_Px_Quest ? " is_Pixel_Quest" : "") + "\" style = \"transform-origin: " + dq.u.toFixed(1) + "px " + dq.v.toFixed(1) + "px;\" data-quest-name = \"" + escape_HTML_Attribute(e.name) + "\" onclick = \"select_Hub_Map_Quest_Pin(" + idx_In_All + ")\" oncontextmenu = \"open_Hub_Map_Quest_Context_Menu(event, " + idx_In_All + ")\" onmouseenter = \"show_Hub_Map_Quest_Tooltip(event, " + idx_In_All + ")" + focus_Enter_Attr + "\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()" + focus_Leave_Attr + "\">";
		if(e.force_Include_This_Life && !e.completed)
		{
			g_Html += "<circle class = \"hm_Pin_Forced_Ring\" cx = \"" + dq.u.toFixed(1) + "\" cy = \"" + dq.v.toFixed(1) + "\" r = \"" + (r_Pin + 3.6).toFixed(1) + "\"/>";
		}
		if(e.live_LFM)
		{
			g_Html += "<circle class = \"hm_LFM_Ring\" cx = \"" + dq.u.toFixed(1) + "\" cy = \"" + dq.v.toFixed(1) + "\" r = \"" + (r_Pin + 4.5).toFixed(1) + "\"/>";
		}
		if(is_Step_Range)
		{
			const pill_W = Math.max(26, step_Digits * 5.2 + 9);
			const pill_H = 19.5;
			g_Html += "<rect class = \"hm_Pin_Circle\" x = \"" + (dq.u - pill_W * 0.5).toFixed(1) + "\" y = \"" + (dq.v - pill_H * 0.5).toFixed(1) + "\" width = \"" + pill_W.toFixed(1) + "\" height = \"" + pill_H.toFixed(1) + "\" rx = \"9.75\" ry = \"9.75\"/>";
		}
		else
		{
			g_Html += "<circle class = \"hm_Pin_Circle" + (use_Px_Quest ? " is_Pixel_Halo" : "") + "\" cx = \"" + dq.u.toFixed(1) + "\" cy = \"" + dq.v.toFixed(1) + "\" r = \"" + (use_Px_Quest ? (r_Pin - 0.5) : r_Pin).toFixed(1) + "\"/>";
		}
		if(e.route_Step > 0)
		{
			const pin_Txt_Cls = is_Step_Range ? "hm_Pin_Text is_Range" : (step_Digits >= 3 ? "hm_Pin_Text is_3Digit" : (step_Digits === 2 ? "hm_Pin_Text is_2Digit" : "hm_Pin_Text"));
			g_Html += "<text class = \"" + pin_Txt_Cls + "\" x = \"" + dq.u.toFixed(1) + "\" y = \"" + (dq.v + (is_Step_Range || step_Digits >= 3 ? 2.9 : 3.4)).toFixed(1) + "\">" + disp_Step + "</text>";
		}
		else if(e.status === "completed")
		{
			g_Html += "<text class = \"hm_Pin_Text\" x = \"" + dq.u.toFixed(1) + "\" y = \"" + (dq.v + 3.4).toFixed(1) + "\">✓</text>";
		}
		else if(e.status === "skip")
		{
			g_Html += "<text class = \"hm_Pin_Text\" x = \"" + dq.u.toFixed(1) + "\" y = \"" + (dq.v + 3.4).toFixed(1) + "\">✕</text>";
		}
		else if(typeof render_Hub_Quest_Mini_Icon_SVG === "function")
		{
			g_Html += render_Hub_Quest_Mini_Icon_SVG(e.kind, dq.u, dq.v);
		}
		else if(inner_Glyph)
		{
			g_Html += "<text class = \"hm_Pin_Text\" x = \"" + dq.u.toFixed(1) + "\" y = \"" + (dq.v + 3.4).toFixed(1) + "\">" + escape_HTML_Attribute(inner_Glyph) + "</text>";
		}
		if(e.is_Extreme)
		{
			// Distinct amber ⚠️ warning badge on top-right corner (Extreme Challenge is warned, never auto-skipped!)
			const wx = dq.u + r_Pin * 0.72;
			const wy = dq.v - r_Pin * 0.72;
			g_Html += "<polygon class = \"hm_Warn_Tri\" points = \"" + wx.toFixed(1) + "," + (wy - 6.5).toFixed(1) + " " + (wx + 6.2).toFixed(1) + "," + (wy + 4.5).toFixed(1) + " " + (wx - 6.2).toFixed(1) + "," + (wy + 4.5).toFixed(1) + "\"/>";
			g_Html += "<text class = \"hm_Warn_Text\" x = \"" + wx.toFixed(1) + "\" y = \"" + (wy + 3.2).toFixed(1) + "\">!</text>";
		}
		g_Html += "<text class = \"hm_Quest_Label" + ((show_Labels || is_Sel) ? "" : " is_Hover_Only") + "\" x = \"" + dq.u.toFixed(1) + "\" y = \"" + (dq.v - r_Pin - 4).toFixed(1) + "\">" + escape_HTML_Attribute(e.name) + "</text>";
		g_Html += "</g>";
		svg_Parts.push(g_Html);
	}

	// 4. User-Defined Hub Forced Detour Pins (vibrant pink pins with After/Before ordering!)
	const hub_Detours_Now = get_Hub_Forced_Detours(active_Hub_Map_Key);
	for(let di = 0; di < hub_Detours_Now.length; di++)
	{
		const dt = hub_Detours_Now[di];
		const safe_DT_Id = escape_HTML_Attribute(dt.id).replace(/'/g, "\\'");
		const safe_DT_Lbl = escape_HTML_Attribute(dt.label || "Forced Detour");
		const step_Match = active_Route_Steps.find(s => s && s.is_Hub_Forced_Detour && s.detour_Id === dt.id);
		const step_Leg = (step_Match && step_Match.route_Leg_Idx !== undefined) ? step_Match.route_Leg_Idx : -1;
		const f_Ent = step_Leg >= 0 ? ("; set_Hub_Map_Route_Focus([" + step_Leg + "," + (step_Leg + 1) + "])") : "";
		const f_Lve = step_Leg >= 0 ? "; clear_Hub_Map_Route_Focus()" : "";
		svg_Parts.push("<g class = \"hm_Hub_Detour_Pin\" style = \"cursor:pointer;\" onclick = \"open_Hub_Forced_Detour_Context_Menu(event, '" + safe_DT_Id + "')\" oncontextmenu = \"open_Hub_Forced_Detour_Context_Menu(event, '" + safe_DT_Id + "')\" onmouseenter = \"show_Hub_Map_Radial_Tooltip(event, '📌 " + safe_DT_Lbl.replace(/'/g, "\\'") + "', 'Forced Hub Detour (Right-click to edit After/Before order or remove)', 'Inserted automatically into hub route')" + f_Ent + "\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()" + f_Lve + "\">"
			+ "<circle cx = \"" + Number(dt.u).toFixed(1) + "\" cy = \"" + Number(dt.v).toFixed(1) + "\" r = \"11.2\" fill = \"rgba(236,72,153,0.24)\" stroke = \"#f472b6\" stroke-width = \"1.4\" stroke-dasharray = \"3 2\"/>"
			+ "<circle cx = \"" + Number(dt.u).toFixed(1) + "\" cy = \"" + Number(dt.v).toFixed(1) + "\" r = \"8.2\" fill = \"#ec4899\" stroke = \"#fdf2f8\" stroke-width = \"1.8\"/>"
			+ "<text x = \"" + Number(dt.u).toFixed(1) + "\" y = \"" + (Number(dt.v) + 3.1).toFixed(1) + "\" text-anchor = \"middle\" font-size = \"8.5\" font-weight = \"900\" fill = \"#ffffff\" pointer-events = \"none\">★</text>"
			+ "<text class = \"hm_Quest_Label\" x = \"" + Number(dt.u).toFixed(1) + "\" y = \"" + (Number(dt.v) - 13).toFixed(1) + "\">📌 " + safe_DT_Lbl + "</text>"
			+ "</g>");
	}

	svg_El.innerHTML = svg_Parts.join("");
	apply_Hub_Map_Zoom_Transform();
	render_Map_Legend_Dock("hub", hub_Pin_Counts);

	// Summary bar
	const c_Rec = all_Entries.filter(e => e.status === "recommended").length;
	const c_Std = all_Entries.filter(e => e.status === "standard").length;
	const c_Skip = all_Entries.filter(e => e.status === "skip").length;
	const c_Done = all_Entries.filter(e => e.status === "completed").length;
	const c_Ext = all_Entries.filter(e => e.is_Extreme && !e.completed).length;
	let tp_Hint_HTML = "";
	if(mid_TP_Count > 0)
	{
		tp_Hint_HTML = ", <strong>" + mid_TP_Count + " ⚡ TP</strong>";
	}
	else if(allow_Mid_TP && mid_TP_Options.length > 0 && best_Near_Miss_TP)
	{
		const miss_Tip = "Walking beat " + best_Near_Miss_TP.method + " on every leg — closest was " + best_Near_Miss_TP.from + " → " + best_Near_Miss_TP.to + " (walk " + best_Near_Miss_TP.walk_Sec + "s vs TP " + best_Near_Miss_TP.tp_Sec + "s). Right-click any portal or empty map space to adjust load speed / teleport cast time!";
		tp_Hint_HTML = " · <span class = \"has_Tooltip\" title = \"" + escape_HTML_Attribute(miss_Tip) + "\" style = \"opacity:0.82;\">0 ⚡ TP (walk faster)</span>";
	}
	if(sum_El)
	{
		const has_NG = Boolean(hub.navGrid && Array.isArray(hub.navGrid.grid));
		const ng_Label = has_NG
			? (hub.navGrid.is3D ? ("3D Terrain Routing" + (hub.z_Range_Label ? (" · " + hub.z_Range_Label) : "")) : "Multi-Level Routing")
			: "";
		const qg_Bits = [];
		if(qg_Exp.pickup_Count > 0) { qg_Bits.push(qg_Exp.pickup_Count + " 💬 Pickup" + (qg_Exp.pickup_Count > 1 ? "s" : "")); }
		if(qg_Exp.turn_In_Count > 0) { qg_Bits.push(qg_Exp.turn_In_Count + " ↩ Turn-In" + (qg_Exp.turn_In_Count > 1 ? "s" : "")); }
		if(qg_Exp.npc_Warp_Count > 0) { qg_Bits.push(qg_Exp.npc_Warp_Count + " ⚡ NPC Warp" + (qg_Exp.npc_Warp_Count > 1 ? "s" : "")); }
		const qg_Summary_HTML = qg_Bits.length > 0 ? (", <strong>" + qg_Bits.join(", ") + "</strong>") : "";
		sum_El.innerHTML = "<span><strong>" + escape_HTML_Attribute(hub.label) + ":</strong> " + c_Rec + " Recommended · " + c_Std + " Standard · " + c_Skip + " Skip · " + c_Done + " Done" + (c_Ext > 0 ? (" · " + c_Ext + " ⚠️ High Diff") : "") + (ng_Label ? (" · <span class = \"pl_Sub_Hint\">" + escape_HTML_Attribute(ng_Label) + "</span>") : "") + "</span>"
			+ "<span><strong>Route:</strong> " + escape_HTML_Attribute(route_Info.label)
			+ (total_Route_M > 0 ? (" · <strong>" + Math.round(total_Route_M) + "m</strong> (~" + Math.round(total_Route_Sec) + "s transit" + tp_Hint_HTML + qg_Summary_HTML + ")") : "") + "</span>";
	}
	render_Hub_Route_Nav_And_Resource_Bars(route_Info, total_Route_Sec);
	render_Hub_Map_Selected_Pin_Bar();
	if(active_View_Mode === "map_mode" && typeof sync_View_Mode_Quick_Bar === "function")
	{
		sync_View_Mode_Quick_Bar();
	}
}

let _hm_Last_Pin_Click = { kind: "", key: "", ts: 0 };

function select_Hub_Map_Arrival_Portal(portal_Key, portal_Label = "", portal_Kind = "hub", is_Gate_Kind = false, ev = null, anchor_U = null, anchor_V = null)
{
	if(hub_Map_Zoom_State.moved) { return; }
	const now = Date.now();
	const is_Dbl = (_hm_Last_Pin_Click.kind === "portal" && _hm_Last_Pin_Click.key === portal_Key && (now - _hm_Last_Pin_Click.ts) <= 420);

	// 1. Airship Captain & Cargo Hold Navigator on the Guild Airship open their dedicated Radial Ring Selectors immediately
	if(portal_Key === "__Airship_Captain__")
	{
		_hm_Last_Pin_Click = { kind: "", key: "", ts: 0 };
		open_Hub_Map_Radial_Selector("airship_captain", ev, anchor_U, anchor_V, { on_Ship: true, portal_Key: portal_Key });
		return;
	}
	if(portal_Key === "__Airship_Navigator__")
	{
		_hm_Last_Pin_Click = { kind: "", key: "", ts: 0 };
		open_Hub_Map_Radial_Selector("airship_navigator", ev, anchor_U, anchor_V, { on_Ship: true, portal_Key: portal_Key });
		return;
	}

	// 1B. Gianthold Farshifter (Narkonk) & Wilderness Farshifter Encampments
	if(portal_Key === "__Gianthold_Farshifter__")
	{
		_hm_Last_Pin_Click = { kind: "", key: "", ts: 0 };
		open_Hub_Map_Radial_Selector("gianthold_farshifter", ev, anchor_U, anchor_V, { portal_Key: portal_Key });
		return;
	}
	if(String(portal_Key || "").startsWith("__Farshift_"))
	{
		const fp = (typeof get_Gianthold_Farshift_Point_By_Portal_Key === "function") ? get_Gianthold_Farshift_Point_By_Portal_Key(portal_Key) : null;
		const st = (fp && typeof get_Gianthold_Farshift_Unlock_States === "function") ? get_Gianthold_Farshift_Unlock_States()[fp.id] : null;
		if(!st || !st.unlocked)
		{
			_hm_Last_Pin_Click = { kind: "", key: "", ts: 0 };
			open_Hub_Map_Radial_Selector("gianthold_farshifter", ev, anchor_U, anchor_V, { portal_Key: portal_Key });
			return;
		}
		if(is_Dbl)
		{
			_hm_Last_Pin_Click = { kind: "", key: "", ts: 0 };
			open_Corresponding_Map_For_Node("Gianthold Camp", "Gianthold (Public Camp)", "hub", "__Gianthold_Farshifter__");
			return;
		}
		_hm_Last_Pin_Click = { kind: "portal", key: portal_Key, ts: now };
		active_Hub_Map_Custom_Start_Pt = null;
		const arr_Sel_FS = document.getElementById("hm_Arrival_Select");
		if(arr_Sel_FS) { arr_Sel_FS.value = portal_Key; }
		render_Hub_Map_Tab();
		return;
	}

	// 2. Stormreach Teleporters (2-way hub teleporters & outbound Airship teleporter) open the 9-node Radial Ring Selector
	if(portal_Kind === "teleporter" && portal_Key !== "__Teleporter_South__" && !is_Gianthold_Farshift_Portal_Key(portal_Key))
	{
		_hm_Last_Pin_Click = { kind: "", key: "", ts: 0 };
		open_Hub_Map_Radial_Selector("teleporter", ev, anchor_U, anchor_V, { on_Ship: active_Hub_Map_Key === "__Guild_Airship__", portal_Key: portal_Key });
		return;
	}

	// 3. Guild Airship portals on regular hubs:
	//    - Two-way Airship Spire Towers & Morgrave University: single-click opens the dual-ring Airship Network selector (with "Board Airship" center CTA); double-click boards the Guild Airship directly!
	//    - Boarding-only Airship exits (e.g., Borderlands, Barovia, Eveningstar Cavern): behave like normal connection portals (double-click boards Guild Airship!)
	if(portal_Kind === "airship" || portal_Key === "__Guild_Airship__")
	{
		if(is_Dbl)
		{
			_hm_Last_Pin_Click = { kind: "", key: "", ts: 0 };
			open_Corresponding_Map_For_Node("__Guild_Airship__", "Guild Airship", "hub", "__Airship_Arrival__");
			return;
		}
		_hm_Last_Pin_Click = { kind: "portal", key: portal_Key, ts: now };
		if(DDO_AIRSHIP_SPIRE_HUBS_SET.has(active_Hub_Map_Key))
		{
			open_Hub_Map_Radial_Selector("airship_captain", ev, anchor_U, anchor_V, { on_Ship: false, portal_Key: portal_Key });
			return;
		}
		active_Hub_Map_Custom_Start_Pt = null;
		const arr_Sel_Air = document.getElementById("hm_Arrival_Select");
		if(arr_Sel_Air) { arr_Sel_Air.value = portal_Key; }
		render_Hub_Map_Tab();
		return;
	}

	// 4. Standard Hub / Wilderness gates & point-to-point Farshifter NPCs: single-click sets start point; double-click opens connected map
	if(is_Gate_Kind && is_Dbl)
	{
		_hm_Last_Pin_Click = { kind: "", key: "", ts: 0 };
		const cur_Hub_Obj = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[active_Hub_Map_Key] : null;
		const p_Obj = (cur_Hub_Obj && Array.isArray(cur_Hub_Obj.portals)) ? cur_Hub_Obj.portals.find(p => p.key === portal_Key) : null;
		const dest_Key = (p_Obj && p_Obj.dest_Hub) ? p_Obj.dest_Hub : portal_Key;
		const dest_Arr = (p_Obj && p_Obj.dest_Arrival) ? p_Obj.dest_Arrival : "";
		open_Corresponding_Map_For_Node(dest_Key, portal_Label || dest_Key, portal_Kind || "hub", dest_Arr);
		return;
	}
	_hm_Last_Pin_Click = { kind: "portal", key: portal_Key, ts: now };
	active_Hub_Map_Custom_Start_Pt = null;
	const arr_Sel = document.getElementById("hm_Arrival_Select");
	if(arr_Sel) { arr_Sel.value = portal_Key; }
	render_Hub_Map_Tab();
}

function _sync_Selected_Quest_Pin_Class_In_SVG()
{
	const svg = document.getElementById("hm_Overlay_SVG");
	if(!svg) { return; }
	const pins = svg.querySelectorAll(".hm_Quest_Pin[data-quest-name]");
	for(let i = 0; i < pins.length; i++)
	{
		const is_Sel = Boolean(active_Hub_Map_Selected_Quest && pins[i].getAttribute("data-quest-name") === active_Hub_Map_Selected_Quest);
		pins[i].classList.toggle("is_Selected", is_Sel);
	}
}

function select_Hub_Map_Quest_Pin(entry_Index)
{
	if(hub_Map_Zoom_State.moved) { return; }
	const e = hub_Map_Last_Rendered_Entries[entry_Index];
	if(!e) { return; }
	const now = Date.now();
	if(_hm_Last_Pin_Click.kind === "quest" && _hm_Last_Pin_Click.key === e.name && (now - _hm_Last_Pin_Click.ts) <= 420)
	{
		_hm_Last_Pin_Click = { kind: "", key: "", ts: 0 };
		open_Corresponding_Map_For_Node(e.name, e.name, "quest");
		return;
	}
	_hm_Last_Pin_Click = { kind: "quest", key: e.name, ts: now };
	active_Hub_Map_Selected_Quest = e.name;
	_sync_Selected_Quest_Pin_Class_In_SVG();
	render_Hub_Map_Selected_Pin_Bar();
}

let active_Map_Hoisted_Table_State = null; // { layer: "world"|"hub"|"quest", title, subtitle_HTML, quest_Names: [...], actions_HTML }

function close_Hub_Map_Selected_Quest_Preview()
{
	active_Hub_Map_Selected_Quest = "";
	active_Map_Hoisted_Table_State = null;
	if(typeof active_World_Atlas_Selected_Hub !== "undefined") { active_World_Atlas_Selected_Hub = ""; }
	_sync_Selected_Quest_Pin_Class_In_SVG();
	const bar = document.getElementById("hm_Selected_Pin_Bar");
	if(bar) { bar.style.display = "none"; bar.innerHTML = ""; }
}

let hub_Map_Live_Row_Bridge_Bound = false;
let hub_Map_Live_Row_Sync_Timer = null;

function schedule_Hub_Map_Live_Row_Refresh()
{
	const has_Hub_Sel = (active_Hub_Map_View_Layer === "hub" && Boolean(active_Hub_Map_Selected_Quest));
	const has_Hoist = Boolean(active_Map_Hoisted_Table_State && active_Map_Hoisted_Table_State.layer === active_Hub_Map_View_Layer);
	if(!has_Hub_Sel && !has_Hoist) { return; }
	const bar = document.getElementById("hm_Selected_Pin_Bar");
	if(bar && document.activeElement && document.activeElement.isContentEditable && bar.contains(document.activeElement)) { return; }
	if(hub_Map_Live_Row_Sync_Timer) { clearTimeout(hub_Map_Live_Row_Sync_Timer); }
	hub_Map_Live_Row_Sync_Timer = setTimeout(function()
	{
		hub_Map_Live_Row_Sync_Timer = null;
		const bar_Now = document.getElementById("hm_Selected_Pin_Bar");
		if(bar_Now && document.activeElement && document.activeElement.isContentEditable && bar_Now.contains(document.activeElement)) { return; }
		if(!is_Hub_Map_Visible()) { return; }
		if(active_Map_Hoisted_Table_State && active_Map_Hoisted_Table_State.layer === active_Hub_Map_View_Layer)
		{
			render_Active_Hoisted_Table_Panel();
		}
		else if(active_Hub_Map_View_Layer === "hub" && active_Hub_Map_Selected_Quest)
		{
			render_Hub_Map_Selected_Pin_Bar();
		}
	}, 45);
}

function init_Hub_Map_Selected_Live_Row_Bridge()
{
	if(hub_Map_Live_Row_Bridge_Bound) { return; }
	const bar = document.getElementById("hm_Selected_Pin_Bar");
	if(!bar) { return; }
	hub_Map_Live_Row_Bridge_Bound = true;

	bar.addEventListener("click", function(ev)
	{
		const tbody = document.getElementById("hm_Selected_Live_TBody");
		if(!tbody || !tbody.contains(ev.target)) { return; }

		const chain_Btn = ev.target.closest(".chain_Flag_Badge");
		if(chain_Btn)
		{
			ev.stopPropagation();
			if(typeof toggle_Chain_Filter === "function") { toggle_Chain_Filter(chain_Btn.dataset.chainId); }
			schedule_Hub_Map_Live_Row_Refresh();
			return;
		}
		const item_Val_Btn = ev.target.closest(".item_Value_Btn");
		if(item_Val_Btn)
		{
			ev.stopPropagation();
			if(typeof open_Item_Value_Popover === "function") { open_Item_Value_Popover(item_Val_Btn, item_Val_Btn.dataset.itemKey); }
			return;
		}
		const diff_Btn = ev.target.closest(".row_Diff_Btn");
		if(diff_Btn)
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(diff_Btn);
			if(idx >= 0 && typeof open_Row_Difficulty_Popover === "function") { open_Row_Difficulty_Popover(diff_Btn, idx); }
			return;
		}
		const reset_Btn = ev.target.closest(".row_Reset_Btn");
		if(reset_Btn)
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(reset_Btn);
			if(idx >= 0 && typeof reset_Single_Row_To_Defaults === "function")
			{
				reset_Single_Row_To_Defaults(idx);
				render_Hub_Map_Tab();
			}
			return;
		}
		const edit_Btn = ev.target.closest(".row_Edit_Custom_Btn");
		if(edit_Btn)
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(edit_Btn);
			if(idx >= 0 && typeof open_Custom_Entry_Modal === "function") { open_Custom_Entry_Modal(idx); }
			return;
		}
		const del_Btn = ev.target.closest(".row_Delete_Custom_Btn");
		if(del_Btn)
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(del_Btn);
			if(idx >= 0 && typeof delete_Custom_Entry === "function")
			{
				delete_Custom_Entry(idx);
				render_Hub_Map_Tab();
			}
			return;
		}
		const exp_Mod_Cell = ev.target.closest(".exp_Mod_Summary_Cell");
		if(exp_Mod_Cell)
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(exp_Mod_Cell);
			if(idx >= 0 && typeof open_Experience_Modifiers_Popover === "function") { open_Experience_Modifiers_Popover(exp_Mod_Cell, idx); }
			return;
		}
		const mm_Btn = ev.target.closest(".row_Edit_MM_Btn");
		if(mm_Btn)
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(mm_Btn);
			if(idx >= 0 && typeof open_Monster_Kills_Popover === "function") { open_Monster_Kills_Popover(mm_Btn, idx); }
			return;
		}
		const col_Btn = ev.target.closest(".col_Cell_Btn");
		if(col_Btn)
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(col_Btn);
			if(idx >= 0 && typeof open_Collectables_Popover === "function") { open_Collectables_Popover(col_Btn, idx); }
			return;
		}
		const dr_Btn = ev.target.closest(".row_Edit_DR_Note_Btn");
		if(dr_Btn)
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(dr_Btn);
			if(idx >= 0 && table_Body_Array[idx])
			{
				const real_Btn = table_Row_Elements[idx] && table_Row_Elements[idx].querySelector(".row_Edit_DR_Note_Btn");
				if(real_Btn) { real_Btn.click(); schedule_Hub_Map_Live_Row_Refresh(); }
			}
			return;
		}
		const td = ev.target.closest("td");
		if(td && Number(td.dataset.colIdx) === column_Name_To_Array_Index.travel_Time)
		{
			const edit_Span = td.querySelector(".travel_Base_Editable");
			if(edit_Span && ev.target !== edit_Span) { edit_Span.focus(); }
		}
	});

	bar.addEventListener("input", function(ev)
	{
		const tbody = document.getElementById("hm_Selected_Live_TBody");
		if(!tbody || !tbody.contains(ev.target)) { return; }
		if(ev.target.classList && (ev.target.classList.contains("item_Obtained_Checkbox") || ev.target.classList.contains("optional_Objective_Checkbox")))
		{
			return;
		}
		const td = ev.target.closest("td");
		if(!td || td.dataset.colIdx === undefined) { return; }
		const col_Idx = Number(td.dataset.colIdx);
		const row_Idx = get_Row_Index_From_Element(td);
		if(row_Idx < 0 || !table_Row_Elements[row_Idx]) { return; }

		if(col_Idx === column_Name_To_Array_Index.completed)
		{
			if(!ev.target.classList || !ev.target.classList.contains("completed_Main_Checkbox")) { return; }
			const becoming_Done = Boolean(ev.target.checked);
			const real_Cb = table_Row_Elements[row_Idx].querySelector(".completed_Main_Checkbox");
			if(real_Cb) { real_Cb.checked = becoming_Done; }
			table_Data_Changed(row_Idx, col_Idx);
			if(becoming_Done)
			{
				on_Quest_Completed_Update_Hub_Map(row_Idx, "", false);
			}
			else
			{
				render_Hub_Map_Tab();
			}
			return;
		}

		// Sync contenteditable cell value straight into the live underlying table cell, then trigger table_Data_Changed!
		const real_TD = table_Row_Elements[row_Idx].children[col_Idx];
		if(!real_TD) { return; }
		if(col_Idx === column_Name_To_Array_Index.travel_Time)
		{
			const src_Span = td.querySelector(".travel_Base_Editable");
			const dst_Span = real_TD.querySelector(".travel_Base_Editable");
			if(src_Span && dst_Span) { dst_Span.textContent = src_Span.textContent; }
			else { real_TD.textContent = td.textContent; }
		}
		else
		{
			real_TD.textContent = td.textContent;
		}
		table_Data_Changed(row_Idx, col_Idx);
		// Refresh calculated sibling cells in this preview row (without touching the focused editable cell!)
		const preview_TR = td.closest("tr");
		if(preview_TR && table_Row_Elements[row_Idx])
		{
			const p_Cells = preview_TR.children;
			for(let ci = 0; ci < p_Cells.length; ci++)
			{
				const c_TD = p_Cells[ci];
				if(c_TD === td) { continue; }
				const orig_C = Number(c_TD.dataset.colIdx);
				const src_Real = table_Row_Elements[row_Idx].children[orig_C];
				if(src_Real && !c_TD.isContentEditable)
				{
					c_TD.innerHTML = src_Real.innerHTML;
					c_TD.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
				}
			}
		}
	});

	bar.addEventListener("change", function(ev)
	{
		const tbody = document.getElementById("hm_Selected_Live_TBody");
		if(!tbody || !tbody.contains(ev.target)) { return; }
		if(ev.target.classList && ev.target.classList.contains("item_Obtained_Checkbox"))
		{
			if(typeof set_Item_Obtained === "function") { set_Item_Obtained(ev.target.dataset.itemKey, ev.target.checked); }
			render_Hub_Map_Tab();
			return;
		}
		if(ev.target.classList && ev.target.classList.contains("optional_Objective_Checkbox"))
		{
			schedule_Hub_Map_Live_Row_Refresh();
		}
	});

	bar.addEventListener("focusout", function(ev)
	{
		const tbody = document.getElementById("hm_Selected_Live_TBody");
		if(!tbody || !tbody.contains(ev.target)) { return; }
		if(ev.target && ev.target.isContentEditable)
		{
			render_Hub_Map_Tab();
		}
	});
}

function render_Hoisted_Live_Table_Rows_Into_Bar(title_Txt, subtitle_HTML, all_Matches, actions_HTML = "", scroll_Into_View = false)
{
	const bar = document.getElementById("hm_Selected_Pin_Bar");
	if(!bar) { return; }
	init_Hub_Map_Selected_Live_Row_Bridge();
	const matches = Array.isArray(all_Matches) ? all_Matches : [];
	if(matches.length === 0)
	{
		bar.style.display = "none";
		bar.innerHTML = "";
		return;
	}
	bar.style.display = "flex";
	bar.innerHTML = "";

	const hdr = document.createElement("div");
	hdr.className = "hm_Sel_Header_Row";
	const row_Cnt_Note = " <span class = \"pl_Sub_Hint\">(" + matches.length + " live table row" + (matches.length === 1 ? "" : "s") + " — edits sync immediately)</span>";
	hdr.innerHTML = "<div class = \"hm_Sel_Info\">"
		+ "<strong>📋 " + escape_HTML_Attribute(title_Txt) + "</strong>" + row_Cnt_Note
		+ (subtitle_HTML || "")
		+ "</div>"
		+ "<div class = \"hm_Sel_Actions\">"
		+ (actions_HTML || "")
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"close_Hub_Map_Selected_Quest_Preview()\" title = \"Close hoisted live table rows\">✕</button>"
		+ "</div>";
	bar.appendChild(hdr);

	const visible_Cols = [];
	const hdr_Cells = (typeof table_Header_Row_Element !== "undefined" && table_Header_Row_Element) ? table_Header_Row_Element.children : null;
	for(let c = 0; c < column_Properties.length; c++)
	{
		if(column_Properties[c].visible === false) { continue; }
		if(typeof hydrate_Lazy_Column_Cells === "function" && typeof lazy_Column_Needs_Hydration !== "undefined" && lazy_Column_Needs_Hydration.has(c))
		{
			hydrate_Lazy_Column_Cells(c);
		}
		visible_Cols.push(c);
	}

	const wrap = document.createElement("div");
	wrap.className = "hm_Live_Row_Wrap";
	const tbl = document.createElement("table");
	tbl.className = "hm_Live_Row_Table";

	const thead = document.createElement("thead");
	const th_TR = document.createElement("tr");
	for(let vi = 0; vi < visible_Cols.length; vi++)
	{
		const c = visible_Cols[vi];
		const th = document.createElement("th");
		const orig_TH = hdr_Cells && hdr_Cells[c];
		th.textContent = (orig_TH && orig_TH.dataset && orig_TH.dataset.text_content) ? orig_TH.dataset.text_content : (column_Properties[c].title || column_Properties[c].name);
		th_TR.appendChild(th);
	}
	thead.appendChild(th_TR);
	tbl.appendChild(thead);

	const tbody = document.createElement("tbody");
	tbody.id = "hm_Selected_Live_TBody";
	const scroll_Cols = new Set([
		column_Name_To_Array_Index.available_Items,
		column_Name_To_Array_Index.chest_Properties,
		column_Name_To_Array_Index.optional_Objectives,
		column_Name_To_Array_Index.monster_Kills
	]);
	for(let mi = 0; mi < matches.length; mi++)
	{
		const m = matches[mi];
		const orig_TR = table_Row_Elements[m.idx];
		if(!orig_TR) { continue; }
		const tr = document.createElement("tr");
		tr.dataset.rowId = get_Row_ID(m.row);
		if(!m.visible)
		{
			tr.classList.add("is_Preview_Filtered_Out");
			tr.title = "This tier row is currently hidden by your active table filters";
		}
		for(let vi = 0; vi < visible_Cols.length; vi++)
		{
			const c = visible_Cols[vi];
			const orig_TD = orig_TR.children[c];
			const td = orig_TD ? orig_TD.cloneNode(true) : document.createElement("td");
			td.style.display = "";
			td.dataset.colIdx = String(c);
			td.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
			if(scroll_Cols.has(c) && td.childNodes.length > 0)
			{
				const sc = document.createElement("div");
				sc.className = "hm_Live_Scroll_Cell";
				while(td.firstChild) { sc.appendChild(td.firstChild); }
				td.appendChild(sc);
			}
			tr.appendChild(td);
		}
		tbody.appendChild(tr);
	}
	tbl.appendChild(tbody);
	wrap.appendChild(tbl);
	bar.appendChild(wrap);
	if(scroll_Into_View)
	{
		try { bar.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch(ex) {}
	}
}

function collect_Table_Matches_For_Quest_Names(quest_Names)
{
	const list = Array.isArray(quest_Names) ? quest_Names : [];
	const seen = new Set();
	const out = [];
	for(let i = 0; i < list.length; i++)
	{
		const ms = resolve_All_Table_Rows_For_Hub_Quest(list[i]);
		for(let k = 0; k < ms.length; k++)
		{
			if(!seen.has(ms[k].idx))
			{
				seen.add(ms[k].idx);
				out.push(ms[k]);
			}
		}
	}
	return out;
}

function render_Active_Hoisted_Table_Panel(scroll_Into_View = false)
{
	const st = active_Map_Hoisted_Table_State;
	if(!st || st.layer !== active_Hub_Map_View_Layer) { return false; }
	const matches = Array.isArray(st.row_Indices) && st.row_Indices.length > 0
		? st.row_Indices.map(idx => ({ idx: idx, row: table_Body_Array[idx], visible: Boolean(table_Row_Elements[idx] && !table_Row_Elements[idx].classList.contains("is_Filtered")) })).filter(x => x.row)
		: collect_Table_Matches_For_Quest_Names(st.quest_Names || []);
	if(matches.length === 0)
	{
		const bar = document.getElementById("hm_Selected_Pin_Bar");
		if(bar) { bar.style.display = "none"; bar.innerHTML = ""; }
		return false;
	}
	render_Hoisted_Live_Table_Rows_Into_Bar(st.title, st.subtitle_HTML || "", matches, st.actions_HTML || "", scroll_Into_View);
	return true;
}

function hoist_Map_Table_Rows_For_Quests(title_Txt, quest_Names, actions_HTML = "", subtitle_HTML = "", scroll_Into_View = true)
{
	const matches = collect_Table_Matches_For_Quest_Names(quest_Names);
	if(matches.length === 0)
	{
		if(typeof show_Toast_Message === "function") { show_Toast_Message("No matching table rows found for \"" + title_Txt + "\".", 2200); }
		return;
	}
	active_Map_Hoisted_Table_State = {
		layer: active_Hub_Map_View_Layer || "hub",
		title: title_Txt,
		subtitle_HTML: subtitle_HTML || "",
		quest_Names: quest_Names.slice(),
		actions_HTML: actions_HTML || ""
	};
	render_Hoisted_Live_Table_Rows_Into_Bar(title_Txt, subtitle_HTML || "", matches, actions_HTML || "", scroll_Into_View);
}

function hoist_Hub_Quest_Table_Rows(entry_Index)
{
	const e = hub_Map_Last_Rendered_Entries[entry_Index];
	if(!e) { return; }
	active_Hub_Map_Selected_Quest = e.name;
	active_Map_Hoisted_Table_State = null;
	_sync_Selected_Quest_Pin_Class_In_SVG();
	render_Hub_Map_Selected_Pin_Bar(true);
}

function hoist_World_Atlas_Hub_Table_Rows(node_ID)
{
	const st = world_Atlas_Last_Stats_Map.get(node_ID);
	const node = (st && st.node) || (typeof DDO_WORLD_ATLAS_NODE_BY_ID !== "undefined" ? DDO_WORLD_ATLAS_NODE_BY_ID.get(node_ID) : null);
	if(!node) { return; }
	const hub_Set = new Set([node.id, node.label].concat(Array.isArray(node.sub_Zones) ? node.sub_Zones : []).map(s => String(s || "").toLowerCase()));
	const idxs = [];
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		if(!r) { continue; }
		const h_Name = (typeof get_Row_Hub_Node === "function") ? get_Row_Hub_Node(r) : String(r.location || "");
		const loc_L = String(r.location || "").toLowerCase();
		if(hub_Set.has(String(h_Name || "").toLowerCase()) || hub_Set.has(loc_L))
		{
			idxs.push(i);
		}
	}
	if(idxs.length === 0)
	{
		if(typeof show_Toast_Message === "function") { show_Toast_Message("No quest table rows linked to " + node.label + ".", 2200); }
		return;
	}
	const safe_ID = escape_HTML_Attribute(node.id).replace(/'/g, "\\'");
	const acts = "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"on_World_Atlas_Node_Clicked('" + safe_ID + "')\">🗺 Open Hub Map</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"filter_Table_To_World_Atlas_Hub('" + safe_ID + "')\">Filter Main Table</button>";
	active_World_Atlas_Selected_Hub = node.id;
	active_Map_Hoisted_Table_State = {
		layer: "world",
		title: node.label + " — Associated Quests",
		subtitle_HTML: "",
		row_Indices: idxs,
		actions_HTML: acts
	};
	render_Active_Hoisted_Table_Panel(true);
}

function hoist_Active_Quest_Table_Rows(quest_Name)
{
	const qn = String(quest_Name || (typeof active_Quest_Interior_Key !== "undefined" ? active_Quest_Interior_Key : "") || "");
	if(!qn) { return; }
	const wiki_URL = typeof get_DDO_Wiki_Quest_Map_URL === "function" ? get_DDO_Wiki_Quest_Map_URL(qn) : "";
	const acts = wiki_URL ? ("<a class = \"inline_Small_Button hm_Map_Link_Btn\" href = \"" + escape_HTML_Attribute(wiki_URL) + "\" target = \"_blank\" rel = \"noopener noreferrer\">DDO Wiki Map ↗</a>") : "";
	hoist_Map_Table_Rows_For_Quests(qn, [qn], acts, "", true);
}

function render_Hub_Map_Selected_Pin_Bar(scroll_Into_View = false)
{
	const bar = document.getElementById("hm_Selected_Pin_Bar");
	if(!bar) { return; }
	if(active_Map_Hoisted_Table_State && active_Map_Hoisted_Table_State.layer === active_Hub_Map_View_Layer)
	{
		if(render_Active_Hoisted_Table_Panel(scroll_Into_View)) { return; }
	}
	const idx = hub_Map_Last_Rendered_Entries.findIndex(e => e.name === active_Hub_Map_Selected_Quest);
	if(idx === -1)
	{
		bar.style.display = "none";
		bar.innerHTML = "";
		return;
	}
	const e = hub_Map_Last_Rendered_Entries[idx];
	const all_Matches = resolve_All_Table_Rows_For_Hub_Quest(e.name);
	const wiki_Map_URL = typeof get_DDO_Wiki_Quest_Map_URL === "function" ? get_DDO_Wiki_Quest_Map_URL(e.name) : "";
	const target_Map = resolve_Target_Map_For_Node(e.name);
	const safe_Name_JS = escape_HTML_Attribute(e.name).replace(/'/g, "\\'");
	const sub_HTML = (e.skip_Reason ? (" · <span class = \"hm_Skip_Badge_Inline\">" + escape_HTML_Attribute(e.skip_Reason) + "</span>") : "")
		+ (!e.skip_Reason && e.route_Step === 0 && e.not_Routed_Reason ? (" · <span style = \"color:#38bdf8;\">ℹ " + escape_HTML_Attribute(e.not_Routed_Reason) + "</span>") : "");
	const acts_HTML = "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"start_Hub_Map_Sweep_From_Quest(" + idx + ")\">Route From Here</button>"
		+ (target_Map ? ("<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"open_Corresponding_Map_For_Node('" + safe_Name_JS + "', '" + safe_Name_JS + "', 'quest')\">🗺 Open Quest Map</button>") : "")
		+ (wiki_Map_URL ? ("<a class = \"inline_Small_Button hm_Map_Link_Btn\" href = \"" + escape_HTML_Attribute(wiki_Map_URL) + "\" target = \"_blank\" rel = \"noopener noreferrer\">DDO Wiki Map ↗</a>") : "");
	render_Hoisted_Live_Table_Rows_Into_Bar(e.name, sub_HTML, all_Matches, acts_HTML, scroll_Into_View);
}

function toggle_Force_Include_From_Hub_Map(entry_Index)
{
	const e = hub_Map_Last_Rendered_Entries[entry_Index];
	if(!e) { return; }
	const cur_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(e.row_ID) : e.row_Index;
	if(cur_Idx === -1) { return; }
	if(typeof toggle_Row_Force_Include_This_Life === "function")
	{
		toggle_Row_Force_Include_This_Life(cur_Idx);
	}
	close_Hub_Map_Context_Menu();
}

function toggle_Skip_This_Life_From_Hub_Map(entry_Index)
{
	const e = hub_Map_Last_Rendered_Entries[entry_Index];
	if(!e) { return; }
	const cur_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(e.row_ID) : e.row_Index;
	if(cur_Idx === -1) { return; }
	if(typeof toggle_Row_Skip_This_Life === "function")
	{
		toggle_Row_Skip_This_Life(cur_Idx);
	}
	close_Hub_Map_Context_Menu();
}

function clear_Skip_This_Life_In_Active_Hub()
{
	const targets = hub_Map_Last_Rendered_Entries.filter(e => e.skip_This_Life);
	if(targets.length === 0) { return; }
	const ids = targets.map(e => e.row_ID);
	push_Undo_Action("Restore " + ids.length + " skipped quest(s) in " + active_Hub_Map_Key, function()
	{
		for(let i = 0; i < ids.length; i++)
		{
			const idx = get_Current_Row_Index_By_ID(ids[i]);
			if(idx >= 0)
			{
				table_Body_Array[idx].skip_This_Life = true;
				if(typeof refresh_Completed_Cell_UI === "function") { refresh_Completed_Cell_UI(idx); }
			}
		}
		filter_Table_Rows();
		render_Hub_Map_Tab();
	});
	for(let i = 0; i < ids.length; i++)
	{
		const idx = get_Current_Row_Index_By_ID(ids[i]);
		if(idx >= 0)
		{
			table_Body_Array[idx].skip_This_Life = false;
			if(typeof refresh_Completed_Cell_UI === "function") { refresh_Completed_Cell_UI(idx); }
		}
	}
	filter_Table_Rows();
	render_Hub_Map_Tab();
	mark_State_Dirty();
	show_Toast_Message("Restored " + ids.length + " skipped quest(s) in " + active_Hub_Map_Key);
}

function toggle_Often_Skipped_Tag_From_Hub_Map(entry_Index)
{
	const e = hub_Map_Last_Rendered_Entries[entry_Index];
	if(!e) { return; }
	const cur_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(e.row_ID) : e.row_Index;
	if(cur_Idx === -1) { return; }
	const row = table_Body_Array[cur_Idx];
	if(!Array.isArray(row.quest_Tags)) { row.quest_Tags = []; }
	const has_Tag = row.quest_Tags.includes("Often Skipped");
	push_Quest_Tags_Undo_Snapshot(cur_Idx, (has_Tag ? "Remove" : "Add") + " 'Often Skipped' on " + row.adventure_Name);
	if(has_Tag) { row.quest_Tags = row.quest_Tags.filter(t => t !== "Often Skipped"); }
	else { row.quest_Tags.push("Often Skipped"); }
	apply_Updated_Row_Tags(cur_Idx, false);
	render_Hub_Map_Tab();
	close_Hub_Map_Context_Menu();
}

function position_And_Show_Hub_Map_Context_Menu(ev, html)
{
	const menu = document.getElementById("hm_Context_Menu");
	if(!menu) { return; }
	hide_Hub_Map_Tooltip();
	menu.innerHTML = html;
	menu.style.display = "block";
	const mw = menu.offsetWidth || 250;
	const mh = menu.offsetHeight || 220;
	let x = ev.clientX + 4;
	let y = ev.clientY + 4;
	if(x + mw > window.innerWidth - 10) { x = Math.max(10, window.innerWidth - mw - 10); }
	if(y + mh > window.innerHeight - 10) { y = Math.max(10, window.innerHeight - mh - 10); }
	menu.style.left = x + "px";
	menu.style.top = y + "px";
}

function close_Hub_Map_Context_Menu()
{
	const menu = document.getElementById("hm_Context_Menu");
	if(menu) { menu.style.display = "none"; }
}

/* ---------- Hub Map Forced Point Detours (After / Before Ordering) & Universal Node Context Menus ---------- */
let hub_Map_Forced_Detours = (function()
{
	try
	{
		const raw = localStorage.getItem("ddo_hub_forced_detours");
		const parsed = raw ? JSON.parse(raw) : {};
		return (parsed && typeof parsed === "object") ? parsed : {};
	}
	catch(e) { return {}; }
})();
let hub_Map_Last_Active_Route_Steps = [];
let _hm_Pending_Forced_Detour = null;

function _save_Hub_Forced_Detours()
{
	try { localStorage.setItem("ddo_hub_forced_detours", JSON.stringify(hub_Map_Forced_Detours)); } catch(e) {}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function get_Hub_Map_UI_Prefs_For_Save()
{
	return {
		forced_Detours: JSON.parse(JSON.stringify(hub_Map_Forced_Detours || {})),
		deneith_Spell_Default: (typeof get_House_Deneith_Spell_Default === "function") ? get_House_Deneith_Spell_Default() : "word_of_recall",
		world_Atlas_Line_Hover: Boolean(typeof world_Atlas_Line_Hover_Enabled !== "undefined" ? world_Atlas_Line_Hover_Enabled : true),
		compass_Scale_Visible: (typeof is_Map_Compass_Scale_Overlay_Visible === "function") ? is_Map_Compass_Scale_Overlay_Visible() : true
	};
}

function restore_Hub_Map_UI_Prefs_From_Save(saved)
{
	if(!saved || typeof saved !== "object") { return; }
	if(saved.forced_Detours && typeof saved.forced_Detours === "object")
	{
		hub_Map_Forced_Detours = JSON.parse(JSON.stringify(saved.forced_Detours));
	}
	if(saved.deneith_Spell_Default && typeof travel_Map_State !== "undefined" && travel_Map_State)
	{
		travel_Map_State.deneith_Spell_Default = (saved.deneith_Spell_Default === "teleport") ? "teleport" : "word_of_recall";
	}
	if(saved.world_Atlas_Line_Hover !== undefined && typeof world_Atlas_Line_Hover_Enabled !== "undefined")
	{
		world_Atlas_Line_Hover_Enabled = Boolean(saved.world_Atlas_Line_Hover);
	}
	if(saved.compass_Scale_Visible !== undefined && typeof _map_Compass_Scale_Overlay_Visible !== "undefined")
	{
		_map_Compass_Scale_Overlay_Visible = Boolean(saved.compass_Scale_Visible);
	}
}

function get_Hub_Forced_Detours(hub_Name)
{
	const arr = hub_Map_Forced_Detours && hub_Map_Forced_Detours[hub_Name];
	return Array.isArray(arr) ? arr : [];
}

function add_Hub_Forced_Detour(hub_Name, pt)
{
	if(!hub_Name || !pt) { return; }
	if(!hub_Map_Forced_Detours[hub_Name]) { hub_Map_Forced_Detours[hub_Name] = []; }
	const id = "hdt_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1000);
	hub_Map_Forced_Detours[hub_Name].push({
		id: id,
		label: String(pt.label || "Forced Detour").trim() || "Forced Detour",
		u: Number(pt.u || 0),
		v: Number(pt.v || 0),
		z: Number(pt.z || 0),
		after_Stop_Key: String(pt.after_Stop_Key || ""),
		before_Stop_Key: String(pt.before_Stop_Key || "")
	});
	_save_Hub_Forced_Detours();
	render_Hub_Map_Tab();
}

function update_Hub_Forced_Detour(hub_Name, id, patch)
{
	const arr = get_Hub_Forced_Detours(hub_Name);
	const rec = arr.find(x => x.id === id);
	if(!rec || !patch) { return; }
	Object.assign(rec, patch);
	_save_Hub_Forced_Detours();
	render_Hub_Map_Tab();
}

function remove_Hub_Forced_Detour(hub_Name, id)
{
	const arr = get_Hub_Forced_Detours(hub_Name);
	const next = arr.filter(x => x.id !== id);
	if(next.length === 0) { delete hub_Map_Forced_Detours[hub_Name]; }
	else { hub_Map_Forced_Detours[hub_Name] = next; }
	_save_Hub_Forced_Detours();
	render_Hub_Map_Tab();
}

function clear_Hub_Forced_Detours(hub_Name)
{
	delete hub_Map_Forced_Detours[hub_Name];
	_save_Hub_Forced_Detours();
	render_Hub_Map_Tab();
}

function _get_Hub_Step_Key(st)
{
	if(!st) { return ""; }
	if(st.is_Hub_Forced_Detour) { return "dt:" + st.detour_Id; }
	if(st.is_Quest_Giver_Stop) { return "qg:" + String(st.npc_Name || ""); }
	return "q:" + String(st.name || "");
}

function _get_Hub_Step_Label(st)
{
	if(!st) { return ""; }
	if(st.is_Hub_Forced_Detour) { return "📌 " + st.name; }
	if(st.is_Quest_Giver_Stop) { return "💬 " + st.npc_Name; }
	return st.name || "";
}

function _build_Hub_Step_Order_Select_Options(selected_Key, kind, exclude_Detour_Id = "")
{
	const steps = Array.isArray(hub_Map_Last_Active_Route_Steps) ? hub_Map_Last_Active_Route_Steps : [];
	const def_Lbl = (kind === "after") ? "— Auto (Optimal Slot) —" : "— Auto (Optimal Slot) —";
	const opts = ["<option value = \"\"" + (!selected_Key ? " selected" : "") + ">" + def_Lbl + "</option>"];
	if(kind === "after")
	{
		opts.push("<option value = \"__START__\"" + (selected_Key === "__START__" ? " selected" : "") + ">#0 · Start of Hub Route</option>");
	}
	for(let i = 0; i < steps.length; i++)
	{
		const st = steps[i];
		if(exclude_Detour_Id && st.is_Hub_Forced_Detour && st.detour_Id === exclude_Detour_Id) { continue; }
		const k = _get_Hub_Step_Key(st);
		const lbl = "#" + (i + 1) + " · " + _get_Hub_Step_Label(st);
		opts.push("<option value = \"" + escape_HTML_Attribute(k) + "\"" + (selected_Key === k ? " selected" : "") + ">" + escape_HTML_Attribute(lbl) + "</option>");
	}
	return opts.join("");
}

function build_Hub_Forced_Detour_Form_HTML(default_Label, u_Val, v_Val, z_Val = 0, pre_After = "", pre_Before = "")
{
	_hm_Pending_Forced_Detour = {
		hub_Name: active_Hub_Map_Key,
		default_Label: default_Label || "Forced Detour",
		u: Number(u_Val || 0),
		v: Number(v_Val || 0),
		z: Number(z_Val || 0)
	};
	return "<div class = \"hm_Ctx_Section\">📍 Force Detour in Hub Route</div>"
		+ "<div class = \"qm_FWP_Form\" onclick = \"event.stopPropagation();\">"
		+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>Label:</span><input type = \"text\" id = \"hm_Ctx_Detour_Label\" class = \"qm_Ctx_Text_Input\" value = \"" + escape_HTML_Attribute(default_Label || "Forced Detour") + "\"></div>"
		+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>After:</span><select id = \"hm_Ctx_Detour_After\" class = \"qm_Inline_Select\">" + _build_Hub_Step_Order_Select_Options(pre_After, "after") + "</select></div>"
		+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>Before:</span><select id = \"hm_Ctx_Detour_Before\" class = \"qm_Inline_Select\">" + _build_Hub_Step_Order_Select_Options(pre_Before, "before") + "</select></div>"
		+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" style = \"width:100%; margin-top:4px;\" onclick = \"commit_Pending_Hub_Forced_Detour()\">+ Insert Detour Into Route</button>"
		+ "</div>";
}

function commit_Pending_Hub_Forced_Detour()
{
	if(!_hm_Pending_Forced_Detour) { return; }
	const lbl_El = document.getElementById("hm_Ctx_Detour_Label");
	const aft_El = document.getElementById("hm_Ctx_Detour_After");
	const bef_El = document.getElementById("hm_Ctx_Detour_Before");
	add_Hub_Forced_Detour(_hm_Pending_Forced_Detour.hub_Name, {
		label: (lbl_El && lbl_El.value.trim()) ? lbl_El.value.trim() : _hm_Pending_Forced_Detour.default_Label,
		u: _hm_Pending_Forced_Detour.u,
		v: _hm_Pending_Forced_Detour.v,
		z: _hm_Pending_Forced_Detour.z,
		after_Stop_Key: aft_El ? String(aft_El.value || "") : "",
		before_Stop_Key: bef_El ? String(bef_El.value || "") : ""
	});
	_hm_Pending_Forced_Detour = null;
	close_Hub_Map_Context_Menu();
	if(typeof show_Toast_Message === "function") { show_Toast_Message("Added forced hub detour to route!", 2000); }
}

function inject_Hub_Forced_Detours_Into_Steps(hub_Name, base_Steps, start_Pt)
{
	const detours = get_Hub_Forced_Detours(hub_Name);
	if(detours.length === 0) { return base_Steps; }
	const list = Array.isArray(base_Steps) ? base_Steps.slice() : [];
	const dist_Pt = (a, b) => (a && b) ? Math.hypot(Number(b.u || 0) - Number(a.u || 0), Number(b.v || 0) - Number(a.v || 0)) : 0;

	for(let di = 0; di < detours.length; di++)
	{
		const dt = detours[di];
		const stop_Obj = {
			is_Hub_Forced_Detour: true,
			detour_Id: dt.id,
			name: dt.label || "Forced Detour",
			label: dt.label || "Forced Detour",
			u: Number(dt.u || 0),
			v: Number(dt.v || 0),
			z: Number(dt.z || 0),
			disp_U: Number(dt.u || 0),
			disp_V: Number(dt.v || 0)
		};
		let lo = 0;
		let hi = list.length;
		if(dt.after_Stop_Key === "__START__") { lo = 0; }
		else if(dt.after_Stop_Key)
		{
			const ai = list.findIndex(s => _get_Hub_Step_Key(s) === dt.after_Stop_Key);
			if(ai >= 0) { lo = ai + 1; }
		}
		if(dt.before_Stop_Key)
		{
			const bi = list.findIndex(s => _get_Hub_Step_Key(s) === dt.before_Stop_Key);
			if(bi >= 0) { hi = Math.min(hi, bi); }
		}
		if(lo > hi) { hi = lo; }
		let best_Idx = lo;
		let best_Delta = Infinity;
		for(let pos = lo; pos <= hi; pos++)
		{
			const prev_P = (pos === 0) ? start_Pt : list[pos - 1];
			const next_P = (pos < list.length) ? list[pos] : null;
			let delta = 0;
			if(prev_P && next_P) { delta = dist_Pt(prev_P, stop_Obj) + dist_Pt(stop_Obj, next_P) - dist_Pt(prev_P, next_P); }
			else if(prev_P) { delta = dist_Pt(prev_P, stop_Obj); }
			else if(next_P) { delta = dist_Pt(stop_Obj, next_P); }
			if(delta < best_Delta) { best_Delta = delta; best_Idx = pos; }
		}
		list.splice(best_Idx, 0, stop_Obj);
	}
	return list;
}

function open_Hub_Forced_Detour_Context_Menu(ev, detour_Id)
{
	if(ev) { ev.preventDefault(); ev.stopPropagation(); }
	const detours = get_Hub_Forced_Detours(active_Hub_Map_Key);
	const dt = detours.find(x => x.id === detour_Id);
	if(!dt) { return; }
	const safe_H = escape_HTML_Attribute(active_Hub_Map_Key).replace(/'/g, "\\'");
	const safe_Id = escape_HTML_Attribute(dt.id).replace(/'/g, "\\'");
	const html = "<div class = \"hm_Ctx_Header\">📌 " + escape_HTML_Attribute(dt.label || "Forced Detour") + "</div>"
		+ "<div class = \"hm_Ctx_Section\">Detour Insertion Timing</div>"
		+ "<div class = \"qm_FWP_Form\" onclick = \"event.stopPropagation();\">"
		+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>After:</span><select class = \"qm_Inline_Select\" onchange = \"update_Hub_Forced_Detour('" + safe_H + "', '" + safe_Id + "', { after_Stop_Key: this.value })\">" + _build_Hub_Step_Order_Select_Options(dt.after_Stop_Key || "", "after", dt.id) + "</select></div>"
		+ "<div class = \"qm_DDoor_Ctrl_Row\"><span>Before:</span><select class = \"qm_Inline_Select\" onchange = \"update_Hub_Forced_Detour('" + safe_H + "', '" + safe_Id + "', { before_Stop_Key: this.value })\">" + _build_Hub_Step_Order_Select_Options(dt.before_Stop_Key || "", "before", dt.id) + "</select></div>"
		+ "</div>"
		+ "<div class = \"hm_Ctx_Sep\"></div>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" style = \"color:#f87171;\" onclick = \"remove_Hub_Forced_Detour('" + safe_H + "', '" + safe_Id + "'); close_Hub_Map_Context_Menu();\">🗑 Remove This Forced Detour</button>"
		+ (detours.length > 1 ? ("<button type = \"button\" class = \"hm_Ctx_Item\" style = \"color:#f87171;\" onclick = \"clear_Hub_Forced_Detours('" + safe_H + "'); close_Hub_Map_Context_Menu();\">🗑 Clear All Hub Detours (" + detours.length + ")</button>") : "");
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

function get_Hub_SVG_Click_UV(ev)
{
	const hub = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[active_Hub_Map_Key] : null;
	const svg = document.getElementById("hm_Overlay_SVG");
	if(!hub || !svg || !ev || typeof ev.clientX !== "number") { return null; }
	const box = get_SVG_Rendered_Content_Box(svg, hub.width, hub.height);
	const sc = Math.max(0.75, hub_Map_Zoom_State.scale || 1);
	const u = Math.max(0, Math.min(hub.width, hub_Map_Zoom_State.vx + ((ev.clientX - box.left) / Math.max(1, box.width)) * (hub.width / sc)));
	const v = Math.max(0, Math.min(hub.height, hub_Map_Zoom_State.vy + ((ev.clientY - box.top) / Math.max(1, box.height)) * (hub.height / sc)));
	return { u: u, v: v };
}

function open_Hub_Map_POI_Context_Menu(ev, poi_Index)
{
	if(ev) { ev.preventDefault(); ev.stopPropagation(); }
	const hub = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[active_Hub_Map_Key] : null;
	const poi = (hub && Array.isArray(hub.pois)) ? hub.pois[poi_Index] : null;
	if(!poi) { return; }
	const is_Tr = Boolean(poi.trainer_Class) || String(poi.category || "").toLowerCase().includes("trainer");
	const safe_Name = escape_HTML_Attribute(poi.name || "POI").replace(/'/g, "\\'");
	let html = "<div class = \"hm_Ctx_Header\">" + escape_HTML_Attribute(poi.name || "Point of Interest") + " <span class = \"hm_Ctx_Sub\">(" + escape_HTML_Attribute(poi.category || "POI") + ")</span></div>";
	if(poi.detail)
	{
		html += "<div class = \"hm_Ctx_Item is_Muted\" style = \"cursor:default;\">" + escape_HTML_Attribute(poi.detail) + "</div>";
	}
	html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"active_Hub_Map_Custom_Start_Pt = { label: '" + safe_Name + "', u: " + Number(poi.u).toFixed(1) + ", v: " + Number(poi.v).toFixed(1) + ", z: " + Number(poi.z || 0).toFixed(1) + ", disp_U: " + Number(poi.u).toFixed(1) + ", disp_V: " + Number(poi.v).toFixed(1) + ", is_Quest: false }; render_Hub_Map_Tab(); close_Hub_Map_Context_Menu();\">🚀 Start Hub Route From Here</button>";
	if(is_Tr)
	{
		html += "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"toggle_Hub_Map_Trainer_Plan_Bar(); close_Hub_Map_Context_Menu();\">🎓 Open Class Trainer Plan…</button>";
	}
	html += "<div class = \"hm_Ctx_Sep\"></div>"
		+ build_Hub_Forced_Detour_Form_HTML("Stop at " + (poi.name || "POI"), poi.u, poi.v, poi.z || 0);
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

function open_Hub_Map_Route_Leg_Context_Menu(ev, leg_Idx)
{
	if(ev) { ev.preventDefault(); ev.stopPropagation(); }
	const steps = Array.isArray(hub_Map_Last_Active_Route_Steps) ? hub_Map_Last_Active_Route_Steps : [];
	const prev_St = (leg_Idx > 0 && leg_Idx - 1 < steps.length) ? steps[leg_Idx - 1] : null;
	const next_St = (leg_Idx >= 0 && leg_Idx < steps.length) ? steps[leg_Idx] : null;
	const click_UV = get_Hub_SVG_Click_UV(ev) || (next_St ? { u: next_St.u, v: next_St.v } : { u: 500, v: 350 });
	const pre_After = prev_St ? _get_Hub_Step_Key(prev_St) : "__START__";
	const pre_Before = next_St ? _get_Hub_Step_Key(next_St) : "";
	const html = "<div class = \"hm_Ctx_Header\">🧭 Hub Route Leg #" + (leg_Idx + 1) + (next_St ? (" → " + escape_HTML_Attribute(_get_Hub_Step_Label(next_St))) : "") + "</div>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"set_Hub_Map_Route_Focus([" + leg_Idx + "]); close_Hub_Map_Context_Menu();\">✨ Highlight / Focus This Leg</button>"
		+ "<div class = \"hm_Ctx_Sep\"></div>"
		+ build_Hub_Forced_Detour_Form_HTML("Detour on Leg #" + (leg_Idx + 1), click_UV.u, click_UV.v, 0, pre_After, pre_Before);
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

function open_World_Atlas_Canvas_Context_Menu(ev)
{
	if(ev) { ev.preventDefault(); ev.stopPropagation(); }
	const cur_Net = active_World_Atlas_Network_Key || "";
	const nets = (typeof DDO_WORLD_ATLAS_NETWORKS !== "undefined" && Array.isArray(DDO_WORLD_ATLAS_NETWORKS)) ? DDO_WORLD_ATLAS_NETWORKS : [];
	let html = "<div class = \"hm_Ctx_Header\">🌐 World Atlas — View &amp; Map Options</div>"
		+ "<div class = \"hm_Ctx_Section\">Overlay View Mode</div>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item" + (!cur_Net ? " is_Accent" : "") + "\" onclick = \"toggle_World_Atlas_Network_Filter(''); close_Hub_Map_Context_Menu();\">" + (!cur_Net ? "● " : "○ ") + "Clean Gates (Default)</button>";
	for(let i = 0; i < nets.length; i++)
	{
		const n = nets[i];
		const sk = escape_HTML_Attribute(n.key).replace(/'/g, "\\'");
		const is_A = (cur_Net === n.key);
		html += "<button type = \"button\" class = \"hm_Ctx_Item" + (is_A ? " is_Accent" : "") + "\" onclick = \"active_World_Atlas_Network_Key = '" + sk + "'; hover_World_Atlas_Network_Key = ''; render_World_Atlas_View(true); close_Hub_Map_Context_Menu();\">" + (is_A ? "● " : "○ ") + escape_HTML_Attribute(n.short) + "</button>";
	}
	html += "<div class = \"hm_Ctx_Sep\"></div>"
		+ "<label class = \"hm_Ctx_Check\"><input type = \"checkbox\" " + (world_Atlas_Line_Hover_Enabled ? "checked " : "") + "onchange = \"set_World_Atlas_Line_Hover_Enabled(this.checked)\"> Hover Connection Lines &amp; Tooltips</label>"
		+ "<div class = \"hm_Ctx_Sep\"></div>"
		+ "<div class = \"hm_Ctx_Section\">Open Radial Travel Network</div>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"close_Hub_Map_Context_Menu(); open_Hub_Map_Radial_Selector('teleporter', event)\">🌀 Stormreach Teleporters</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"close_Hub_Map_Context_Menu(); open_Hub_Map_Radial_Selector('airship_captain', event)\">⛵ Guild Airship Network</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"close_Hub_Map_Context_Menu(); open_Hub_Map_Radial_Selector('teleport_spells', event)\">🔮 Spell Teleports Network</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"close_Hub_Map_Context_Menu(); open_Hub_Map_Radial_Selector('teleport_items', event)\">✨ Other Teleports Network</button>"
		+ "<div class = \"hm_Ctx_Sep\"></div>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"reset_World_Atlas_Zoom_Pan(); close_Hub_Map_Context_Menu();\">🔍 Reset Atlas Zoom &amp; Pan (100%)</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"close_Hub_Map_Context_Menu(); open_Travel_Access_Settings();\">⚙ Open Travel Access Settings…</button>";
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

function open_World_Atlas_Node_Context_Menu(ev, node_ID)
{
	if(ev) { ev.preventDefault(); ev.stopPropagation(); }
	const st = world_Atlas_Last_Stats_Map.get(node_ID);
	const node = (st && st.node) || (typeof DDO_WORLD_ATLAS_NODE_BY_ID !== "undefined" ? DDO_WORLD_ATLAS_NODE_BY_ID.get(node_ID) : null);
	if(!node) { return; }
	const safe_ID = escape_HTML_Attribute(node.id).replace(/'/g, "\\'");
	const q_Cnt = st ? (st.incomplete_Quests ? st.incomplete_Quests.length : 0) : 0;
	let html = "<div class = \"hm_Ctx_Header\">🗺️ " + escape_HTML_Attribute(node.label) + (st ? (" <span class = \"hm_Ctx_Sub\">(" + st.qualifying_Count + " qual · " + q_Cnt + " open)</span>") : "") + "</div>";
	if(st && st.has_Detailed_Map)
	{
		html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"close_Hub_Map_Context_Menu(); on_World_Atlas_Node_Clicked('" + safe_ID + "')\">🗺 Open Street-Level 3D Map →</button>";
	}
	if(st && Array.isArray(st.mapped_Sub_Zones) && st.mapped_Sub_Zones.length > 0)
	{
		for(let i = 0; i < st.mapped_Sub_Zones.length; i++)
		{
			const mz = st.mapped_Sub_Zones[i];
			if(mz === node.id || mz === node.default_Map_ID) { continue; }
			const safe_M = escape_HTML_Attribute(mz).replace(/'/g, "\\'");
			html += "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"close_Hub_Map_Context_Menu(); on_Hub_Map_Hub_Changed('" + safe_M + "')\">↳ Open " + escape_HTML_Attribute(mz) + " Map →</button>";
		}
	}
	html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"hoist_World_Atlas_Hub_Table_Rows('" + safe_ID + "'); close_Hub_Map_Context_Menu();\">📋 Hoist Live Table Rows (Below Map)</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"set_World_Atlas_Current_Hub('" + safe_ID + "'); close_Hub_Map_Context_Menu();\">📍 Set as Current Hub</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"filter_Table_To_World_Atlas_Hub('" + safe_ID + "'); close_Hub_Map_Context_Menu();\">🔍 Filter Main Table to Hub</button>"
		+ "<div class = \"hm_Ctx_Sep\"></div>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"close_Hub_Map_Context_Menu(); open_Travel_Access_Settings();\">⚙ Manage Travel Access…</button>";
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

function open_Hub_Map_Quest_Context_Menu(ev, entry_Index)
{
	ev.preventDefault();
	ev.stopPropagation();
	const e = hub_Map_Last_Rendered_Entries[entry_Index];
	if(!e) { return; }
	const wiki_URL = typeof get_DDO_Wiki_Quest_Map_URL === "function" ? get_DDO_Wiki_Quest_Map_URL(e.name) : "";
	const target_Map = resolve_Target_Map_For_Node(e.name);
	const safe_Name_JS = escape_HTML_Attribute(e.name).replace(/'/g, "\\'");
	const go_Map_HTML = target_Map
		? ("<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"open_Corresponding_Map_For_Node('" + safe_Name_JS + "', '" + safe_Name_JS + "', 'quest')\">🗺 Go to Quest Map: " + escape_HTML_Attribute(target_Map.label) + " →</button>")
		: ("<button type = \"button\" class = \"hm_Ctx_Item is_Muted\" onclick = \"open_Corresponding_Map_For_Node('" + safe_Name_JS + "', '" + safe_Name_JS + "', 'quest')\">🗺 No Interactive Quest Map Yet</button>");
	let containing_Map_HTML = "";
	if(e.containing_Area)
	{
		const cont_Map = resolve_Target_Map_For_Node(e.containing_Area);
		const safe_Cont_JS = escape_HTML_Attribute(e.containing_Area).replace(/'/g, "\\'");
		const cont_Icon = /tavern|inn/i.test(e.containing_Area) ? "🍺" : "🏛";
		if(cont_Map)
		{
			containing_Map_HTML = "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"open_Corresponding_Map_For_Node('" + safe_Cont_JS + "', '" + safe_Cont_JS + "', 'hub')\">" + cont_Icon + " Go to " + escape_HTML_Attribute(cont_Map.label) + " Map →</button>";
		}
		else
		{
			const ind_S = get_Indoor_Containing_Overhead_Sec(e);
			containing_Map_HTML = "<div class = \"hm_Ctx_Item is_Muted\" style = \"cursor:default;\">" + cont_Icon + " Inside " + escape_HTML_Attribute(e.containing_Area) + " (+" + ind_S + "s load+walk · no sub-map)</div>";
		}
	}
	const html = "<div class = \"hm_Ctx_Header\">" + escape_HTML_Attribute(e.name) + " <span class = \"hm_Ctx_Sub\">(W/T " + e.wt.toFixed(2) + ")</span></div>"
		+ go_Map_HTML
		+ containing_Map_HTML
		+ "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"hoist_Hub_Quest_Table_Rows(" + entry_Index + "); close_Hub_Map_Context_Menu();\">📋 Hoist Live Table Row(s) Below Map</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item" + (e.force_Include_This_Life ? " is_Accent" : "") + "\" onclick = \"toggle_Force_Include_From_Hub_Map(" + entry_Index + ")\">" + (e.force_Include_This_Life ? "↩ Remove Forced Quest from Route" : "🎯 Force Add Quest to Route (Complete regardless of weight)") + "</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"toggle_Skip_This_Life_From_Hub_Map(" + entry_Index + ")\">" + (e.skip_This_Life ? "↩ Unskip This Life (Add back to route)" : "⏭ Skip This Life (Remove from route)") + "</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"toggle_Completed_From_Hub_Map(" + entry_Index + "); close_Hub_Map_Context_Menu();\">" + (e.completed ? "↩ Mark Incomplete" : "✓ Mark Completed") + "</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"start_Hub_Map_Sweep_From_Quest(" + entry_Index + "); close_Hub_Map_Context_Menu();\">🚀 Start Hub Route From Here</button>"
		+ "<div class = \"hm_Ctx_Sep\"></div>"
		+ build_Hub_Forced_Detour_Form_HTML("Via " + e.name, e.u, e.v, e.z || 0)
		+ "<div class = \"hm_Ctx_Sep\"></div>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"toggle_Often_Skipped_Tag_From_Hub_Map(" + entry_Index + ")\">" + (e.is_Often_Skipped ? "🏷 Remove 'Often Skipped' Tag" : "🏷 Tag as 'Often Skipped'") + "</button>"
		+ (wiki_URL ? ("<a class = \"hm_Ctx_Item\" href = \"" + escape_HTML_Attribute(wiki_URL) + "\" target = \"_blank\" rel = \"noopener noreferrer\" onclick = \"close_Hub_Map_Context_Menu()\">🗺 Open DDO Wiki Dungeon Map ↗</a>") : "");
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

function quick_Toggle_Travel_Access_From_Map(key, checked)
{
	const id = TRAVEL_ACCESS_CHECKBOX_MAP[key];
	const el = id ? document.getElementById(id) : null;
	if(el)
	{
		el.checked = Boolean(checked);
		on_Travel_Access_Settings_Changed();
	}
}

function quick_Set_Multiple_Travel_Access_From_Map(updates_Obj)
{
	if(!updates_Obj || typeof updates_Obj !== "object") { return; }
	let changed = false;
	for(const key of Object.keys(updates_Obj))
	{
		const id = TRAVEL_ACCESS_CHECKBOX_MAP[key];
		const el = id ? document.getElementById(id) : null;
		if(el)
		{
			el.checked = Boolean(updates_Obj[key]);
			changed = true;
		}
	}
	if(changed) { on_Travel_Access_Settings_Changed(); }
}

function quick_Set_All_Personal_TP_From_Map(enabled)
{
	const val = Boolean(enabled);
	quick_Set_Multiple_Travel_Access_From_Map({
		marketplace_D12: val,
		teleport_Spell: val,
		royal_Guard_Mask: val,
		belt_Braided_Beards: val,
		dragonmark_Passage: val,
		word_Of_Recall: val,
		greater_Teleport: val,
		guild_Airship_Beacon: val ? Boolean((typeof get_Raw_Travel_Access_Config === "function") && get_Raw_Travel_Access_Config().guild_Airship) : false,
		hall_Of_Heroes_Passport: val,
		key_Eveningstar: val,
		bottle_Of_Mist: val,
		sharn_Boarding_Pass: val,
		feywild_Tuning_Fork: val,
		saltmarsh_Teleport: val,
		isle_Of_Dread_Teleport: val,
		morgrave_Teleport: val,
		myth_Drannor_Teleport: val,
		lamordia_Teleport: val,
		darklake_Teleport: val
	});
}

function quick_Apply_Airship_Preset_From_Map(preset_Key)
{
	if(preset_Key === "full")
	{
		quick_Set_Multiple_Travel_Access_From_Map({
			guild_Airship: true,
			guild_Airship_Farshifter: true,
			guild_Airship_Teleporter: true
		});
	}
	else if(preset_Key === "basic")
	{
		quick_Set_Multiple_Travel_Access_From_Map({
			guild_Airship: true,
			guild_Airship_Farshifter: false,
			guild_Airship_Navigator: false,
			guild_Airship_Planescaller: false,
			guild_Airship_Teleporter: false,
			guild_Airship_Beacon: false
		});
	}
	else if(preset_Key === "off")
	{
		quick_Set_Multiple_Travel_Access_From_Map({
			guild_Airship: false
		});
	}
}

function quick_Set_Load_Timing_From_Map(sec_Val)
{
	const sec = Math.max(0, Number(sec_Val || 0));
	const mins = Number((sec / 60).toFixed(2));
	if(typeof proximity_Min_Per_Load_Input_Box_Element !== "undefined" && proximity_Min_Per_Load_Input_Box_Element)
	{
		proximity_Min_Per_Load_Input_Box_Element.value = String(mins);
	}
	on_Travel_Access_Settings_Changed();
}

function quick_Set_TP_Overhead_From_Map(sec_Val)
{
	const sec = Math.max(0, Number(sec_Val || 0));
	const el = document.getElementById("proximity_Teleport_Overhead_Sec_Input");
	if(el) { el.value = String(sec); }
	on_Travel_Access_Settings_Changed();
}

function quick_Set_Recall_Overhead_From_Map(sec_Val)
{
	const sec = Math.max(0, Number(sec_Val || 0));
	const el = document.getElementById("proximity_Recall_Overhead_Sec_Input");
	if(el) { el.value = String(sec); }
	on_Travel_Access_Settings_Changed();
}

let hub_Map_Last_Rendered_Portal_Clusters = [];

function build_Hub_Map_Quick_Travel_Context_HTML()
{
	const raw = get_Raw_Travel_Access_Config();
	const eff = get_Active_Travel_Access_Config();
	const rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
	const cur_Load_Sec = Math.round(Number(rules.min_Per_Load || 0.15) * 60);
	const cur_Recall_Sec = Math.round(Number(rules.recall_Overhead_Sec !== undefined ? rules.recall_Overhead_Sec : 6));
	const cur_TP_Sec = Math.round(Number(rules.teleport_Overhead_Sec !== undefined ? rules.teleport_Overhead_Sec : 6));
	const allow_Mid = (document.getElementById("hm_Mid_Hub_TP_Cb") || {}).checked !== false;

	const tp_Items = [
		{ key: "marketplace_D12", label: "Marketplace D12 (L1+)" },
		{ key: "teleport_Spell", label: "Teleport Spell / Scrolls (L7+)" },
		{ key: "royal_Guard_Mask", label: "Royal Guard Mask (L11+, 1/rest)" },
		{ key: "belt_Braided_Beards", label: "Belt of Braided Beards (L26+, 3/rest)" },
		{ key: "word_Of_Recall", label: "Word of Recall (L11+ · House Deneith)" },
		{ key: "greater_Teleport", label: "Greater Teleport (L11+, outer hubs)" },
		{ key: "dragonmark_Passage", label: "Dragonmark of Passage" },
		{ key: "guild_Airship", label: "Guild Airship (Captain)" },
		{ key: "guild_Airship_Farshifter", label: "Farshifter's Chamber (7 outer drop-offs)" },
		{ key: "guild_Airship_Navigator", label: "Navigator Crew (6 Eberron drop-offs)" },
		{ key: "guild_Airship_Planescaller", label: "Twelve Planescaller Crew (+Amrath)" },
		{ key: "guild_Airship_Teleporter", label: "Airship Stormreach Teleporter (outbound)" },
		{ key: "guild_Airship_Beacon", label: "Guild Airship Beacon (consumable)" }
	];

	let html = "<div class = \"hm_Ctx_Section\">Quick Teleport Options (Active L" + (eff._meta ? eff._meta.effective_Level : 1) + ")</div>";
	html += "<label class = \"hm_Ctx_Check\"><input type = \"checkbox\" " + (allow_Mid ? "checked " : "") + "onchange = \"const cb = document.getElementById('hm_Mid_Hub_TP_Cb'); if(cb){ cb.checked = this.checked; } render_Hub_Map_Tab();\"> ⚡ Allow Mid-Hub Teleports</label>";
	for(let i = 0; i < tp_Items.length; i++)
	{
		const it = tp_Items[i];
		const locked_Note = (raw[it.key] && !eff[it.key]) ? " <span class = \"hm_Ctx_Muted\">(locked by lvl)</span>" : "";
		html += "<label class = \"hm_Ctx_Check\"><input type = \"checkbox\" " + (raw[it.key] ? "checked " : "") + "onchange = \"quick_Toggle_Travel_Access_From_Map('" + it.key + "', this.checked)\"> " + escape_HTML_Attribute(it.label) + locked_Note + "</label>";
	}
	html += "<div class = \"hm_Ctx_Sep\"></div>";
	html += "<div class = \"hm_Ctx_Section\">Load Screen Speed (Currently " + cur_Load_Sec + "s / " + Number(rules.min_Per_Load).toFixed(2) + "m)</div>";
	html += "<div class = \"hm_Ctx_Preset_Row\">"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (cur_Load_Sec <= 3 ? " primary_Action_Btn" : "") + "\" onclick = \"quick_Set_Load_Timing_From_Map(3)\">3s</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (cur_Load_Sec >= 4 && cur_Load_Sec <= 6 ? " primary_Action_Btn" : "") + "\" onclick = \"quick_Set_Load_Timing_From_Map(5)\">5s SSD</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (cur_Load_Sec >= 8 && cur_Load_Sec <= 10 ? " primary_Action_Btn" : "") + "\" onclick = \"quick_Set_Load_Timing_From_Map(9)\">9s</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (cur_Load_Sec >= 14 ? " primary_Action_Btn" : "") + "\" onclick = \"quick_Set_Load_Timing_From_Map(15)\">15s</button>"
		+ "<input type = \"number\" class = \"hm_Ctx_Num\" value = \"" + cur_Load_Sec + "\" min = \"0\" max = \"60\" step = \"1\" title = \"Custom loading screen seconds\" onchange = \"quick_Set_Load_Timing_From_Map(this.value)\"><span>s</span>"
		+ "</div>";
	html += "<div class = \"hm_Ctx_Section\">Quest Recall / Exit (" + cur_Recall_Sec + "s + load)</div>";
	html += "<div class = \"hm_Ctx_Preset_Row\">"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (cur_Recall_Sec <= 3 ? " primary_Action_Btn" : "") + "\" onclick = \"quick_Set_Recall_Overhead_From_Map(2)\">2s DDoor</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (cur_Recall_Sec === 6 ? " primary_Action_Btn" : "") + "\" onclick = \"quick_Set_Recall_Overhead_From_Map(6)\">6s Def</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (cur_Recall_Sec >= 8 ? " primary_Action_Btn" : "") + "\" onclick = \"quick_Set_Recall_Overhead_From_Map(8)\">8s</button>"
		+ "<input type = \"number\" class = \"hm_Ctx_Num\" value = \"" + cur_Recall_Sec + "\" min = \"0\" max = \"60\" step = \"1\" title = \"Custom quest recall/exit seconds before load screen\" onchange = \"quick_Set_Recall_Overhead_From_Map(this.value)\"><span>s</span>"
		+ "</div>";
	html += "<div class = \"hm_Ctx_Section\">Teleport Cast / Menu (" + cur_TP_Sec + "s + load; 3% sky mishap)</div>";
	html += "<div class = \"hm_Ctx_Preset_Row\">"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (cur_TP_Sec <= 2 ? " primary_Action_Btn" : "") + "\" onclick = \"quick_Set_TP_Overhead_From_Map(2)\">2s</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (cur_TP_Sec === 6 ? " primary_Action_Btn" : "") + "\" onclick = \"quick_Set_TP_Overhead_From_Map(6)\">6s Def</button>"
		+ "<input type = \"number\" class = \"hm_Ctx_Num\" value = \"" + cur_TP_Sec + "\" min = \"0\" max = \"60\" step = \"1\" title = \"Custom teleport cast+menu overhead seconds\" onchange = \"quick_Set_TP_Overhead_From_Map(this.value)\"><span>s</span>"
		+ "</div>";
	html += "<div class = \"hm_Ctx_Sep\"></div>";
	html += "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"close_Hub_Map_Context_Menu(); open_Travel_Access_Settings();\">⚙ Open Full Teleports &amp; Airship Settings</button>";
	return html;
}

function open_Hub_Map_Portal_Cluster_Menu(ev, cluster_Idx, include_Travel_Opts = false)
{
	if(!include_Travel_Opts && hub_Map_Zoom_State.moved) { return; }
	ev.preventDefault();
	ev.stopPropagation();
	const cl = hub_Map_Last_Rendered_Portal_Clusters[cluster_Idx];
	if(!cl || !Array.isArray(cl.items) || cl.items.length === 0) { return; }
	const kind_Icons = { teleport: "◎", teleporter: "◉", airship: "⚓", wilderness: "⛶", hub: "✦" };
	let html = "<div class = \"hm_Ctx_Header\">Choose Connection Point <span class = \"hm_Ctx_Sub\">(" + cl.items.length + " stacked here)</span></div>";
	for(let i = 0; i < cl.items.length; i++)
	{
		const it = cl.items[i];
		const p = it.portal;
		const sk = escape_HTML_Attribute(p.key).replace(/'/g, "\\'");
		const sl = escape_HTML_Attribute(p.label || p.key).replace(/'/g, "\\'");
		const pk = it.kind || "hub";
		const ico = kind_Icons[pk] || "✦";
		const start_Tag = it.is_Start ? " <span class = \"hm_Ctx_Start_Pill\">Start ✓</span>" : "";
		let map_Btn = "";
		if(pk === "hub" || pk === "wilderness")
		{
			const nav_Target_Key = p.dest_Hub || p.key;
			const nav_Target_Arr = p.dest_Arrival || "";
			const safe_Dest_Key = escape_HTML_Attribute(nav_Target_Key).replace(/'/g, "\\'");
			const safe_Dest_Arr = escape_HTML_Attribute(nav_Target_Arr).replace(/'/g, "\\'");
			const dest_Map = resolve_Target_Map_For_Node(nav_Target_Key);
			if(dest_Map)
			{
				map_Btn = "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"open_Corresponding_Map_For_Node('" + safe_Dest_Key + "', '" + sl + "', '" + pk + "', '" + safe_Dest_Arr + "')\" title = \"Open " + escape_HTML_Attribute(dest_Map.label) + " map\">🗺 Open Map →</button>";
			}
			else
			{
				map_Btn = "<button type = \"button\" class = \"inline_Small_Button\" style = \"opacity:0.65;\" onclick = \"open_Corresponding_Map_For_Node('" + sk + "', '" + sl + "', '" + pk + "')\" title = \"No detailed map available yet\">No Map</button>";
			}
		}
		else if(pk === "airship" || p.key === "__Guild_Airship__")
		{
			if(p.key === "__Airship_Captain__" || p.key === "__Airship_Navigator__")
			{
				const r_Mode = p.key === "__Airship_Navigator__" ? "airship_navigator" : "airship_captain";
				map_Btn = "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"close_Hub_Map_Context_Menu(); open_Hub_Map_Radial_Selector('" + r_Mode + "', event, " + cl.u.toFixed(1) + ", " + cl.v.toFixed(1) + ", { on_Ship: true, portal_Key: '" + sk + "' })\">🧭 Open Ring</button>";
			}
			else
			{
				const spire_Btn = DDO_AIRSHIP_SPIRE_HUBS_SET.has(active_Hub_Map_Key)
					? ("<button type = \"button\" class = \"inline_Small_Button\" onclick = \"close_Hub_Map_Context_Menu(); open_Hub_Map_Radial_Selector('airship_captain', event, " + cl.u.toFixed(1) + ", " + cl.v.toFixed(1) + ", { on_Ship: false, portal_Key: '" + sk + "' })\">🧭 Network</button>")
					: "";
				map_Btn = "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"open_Corresponding_Map_For_Node('__Guild_Airship__', 'Guild Airship', 'hub', '__Airship_Arrival__')\">Board Airship →</button>" + spire_Btn;
			}
		}
		else if(is_Gianthold_Farshift_Portal_Key(p.key))
		{
			map_Btn = "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"close_Hub_Map_Context_Menu(); open_Hub_Map_Radial_Selector('gianthold_farshifter', event, " + cl.u.toFixed(1) + ", " + cl.v.toFixed(1) + ", { portal_Key: '" + sk + "' })\">🌀 Farshifter</button>";
		}
		else if(pk === "teleporter" && p.key !== "__Teleporter_South__")
		{
			map_Btn = "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"close_Hub_Map_Context_Menu(); open_Hub_Map_Radial_Selector('teleporter', event, " + cl.u.toFixed(1) + ", " + cl.v.toFixed(1) + ", { on_Ship: active_Hub_Map_Key === '__Guild_Airship__', portal_Key: '" + sk + "' })\">🌀 Teleporter Ring</button>";
		}
		html += "<div class = \"hm_Ctx_Cluster_Row" + (it.is_Start ? " is_Active_Start" : "") + "\">"
			+ "<div class = \"hm_Ctx_Cluster_Title\">" + ico + " " + escape_HTML_Attribute(p.label || p.key) + start_Tag + "</div>"
			+ "<div class = \"hm_Ctx_Cluster_Btns\">"
			+ map_Btn
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"set_Radial_Portal_As_Sweep_Start('" + sk + "'); close_Hub_Map_Context_Menu();\" title = \"Set " + escape_HTML_Attribute(p.label || p.key) + " as sweep starting point\">📍 Start Here</button>"
			+ "</div></div>";
	}
	if(include_Travel_Opts)
	{
		html += "<div class = \"hm_Ctx_Sep\"></div>" + build_Hub_Map_Quick_Travel_Context_HTML();
	}
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

function open_Hub_Map_Portal_Context_Menu(ev, portal_Key = "")
{
	ev.preventDefault();
	ev.stopPropagation();
	const hub = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[active_Hub_Map_Key] : null;
	const portal = (hub && portal_Key && Array.isArray(hub.portals)) ? hub.portals.find(p => p.key === portal_Key) : null;

	let html = "<div class = \"hm_Ctx_Header\">" + escape_HTML_Attribute(portal ? portal.label : (hub ? hub.label + " — Quick Travel" : "Quick Travel Options")) + "</div>";
	if(portal)
	{
		const sk = escape_HTML_Attribute(portal.key).replace(/'/g, "\\'");
		const sl = escape_HTML_Attribute(portal.label || portal.key).replace(/'/g, "\\'");
		const pk = portal.kind || "hub";
		if(pk === "hub" || pk === "wilderness")
		{
			const nav_Target_Key = portal.dest_Hub || portal.key;
			const nav_Target_Arr = portal.dest_Arrival || "";
			const safe_Dest_Key = escape_HTML_Attribute(nav_Target_Key).replace(/'/g, "\\'");
			const safe_Dest_Arr = escape_HTML_Attribute(nav_Target_Arr).replace(/'/g, "\\'");
			const dest_Map = resolve_Target_Map_For_Node(nav_Target_Key);
			if(dest_Map)
			{
				html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"open_Corresponding_Map_For_Node('" + safe_Dest_Key + "', '" + sl + "', '" + pk + "', '" + safe_Dest_Arr + "')\">🗺 Go to Map: " + escape_HTML_Attribute(dest_Map.label) + " →</button>";
			}
			else
			{
				html += "<button type = \"button\" class = \"hm_Ctx_Item is_Muted\" onclick = \"open_Corresponding_Map_For_Node('" + safe_Dest_Key + "', '" + sl + "', '" + pk + "', '" + safe_Dest_Arr + "')\">🗺 No Map Available (" + escape_HTML_Attribute(portal.label) + ")</button>";
			}
		}
		else if(pk === "airship" || portal.key === "__Guild_Airship__")
		{
			if(portal.key === "__Airship_Captain__" || portal.key === "__Airship_Navigator__")
			{
				const r_Mode = portal.key === "__Airship_Navigator__" ? "airship_navigator" : "airship_captain";
				html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"close_Hub_Map_Context_Menu(); open_Hub_Map_Radial_Selector('" + r_Mode + "', event, " + Number(portal.u || 0).toFixed(1) + ", " + Number(portal.v || 0).toFixed(1) + ", { on_Ship: true, portal_Key: '" + sk + "' })\">🧭 Open Airship Destination Ring</button>";
			}
			else
			{
				html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"open_Corresponding_Map_For_Node('__Guild_Airship__', 'Guild Airship', 'hub', '__Airship_Arrival__')\">⛵ Board Guild Airship →</button>";
				if(DDO_AIRSHIP_SPIRE_HUBS_SET.has(active_Hub_Map_Key))
				{
					html += "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"close_Hub_Map_Context_Menu(); open_Hub_Map_Radial_Selector('airship_captain', event, " + Number(portal.u || 0).toFixed(1) + ", " + Number(portal.v || 0).toFixed(1) + ", { on_Ship: false, portal_Key: '" + sk + "' })\">🧭 Open Airship Spire Network Ring</button>";
				}
			}
		}
		else if(portal.key === "__Gianthold_Farshifter__")
		{
			html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"close_Hub_Map_Context_Menu(); open_Hub_Map_Radial_Selector('gianthold_farshifter', event, " + Number(portal.u || 0).toFixed(1) + ", " + Number(portal.v || 0).toFixed(1) + ", { portal_Key: '" + sk + "' })\">🌀 Open Gianthold Farshifter Destinations</button>";
		}
		else if(String(portal.key || "").startsWith("__Farshift_"))
		{
			const fp_Ctx = (typeof get_Gianthold_Farshift_Point_By_Portal_Key === "function") ? get_Gianthold_Farshift_Point_By_Portal_Key(portal.key) : null;
			const st_Ctx = (fp_Ctx && typeof get_Gianthold_Farshift_Unlock_States === "function") ? get_Gianthold_Farshift_Unlock_States()[fp_Ctx.id] : null;
			const safe_FId = fp_Ctx ? escape_HTML_Attribute(fp_Ctx.id).replace(/'/g, "\\'") : "";
			html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"close_Hub_Map_Context_Menu(); open_Hub_Map_Radial_Selector('gianthold_farshifter', event, " + Number(portal.u || 0).toFixed(1) + ", " + Number(portal.v || 0).toFixed(1) + ", { portal_Key: '" + sk + "' })\">🌀 Open Gianthold Farshifter Panel</button>";
			if(safe_FId)
			{
				html += "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"close_Hub_Map_Context_Menu(); cycle_Gianthold_Farshift_Override('" + safe_FId + "', false)\">" + (st_Ctx && st_Ctx.unlocked ? "🔒 Cycle Unlock State (Currently Unlocked)" : "⚡ Cycle Unlock State (Currently Unavailable)") + "</button>";
			}
		}
		else if(pk === "teleporter" && portal.key !== "__Teleporter_South__")
		{
			html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"close_Hub_Map_Context_Menu(); open_Hub_Map_Radial_Selector('teleporter', event, " + Number(portal.u || 0).toFixed(1) + ", " + Number(portal.v || 0).toFixed(1) + ", { on_Ship: active_Hub_Map_Key === '__Guild_Airship__', portal_Key: '" + sk + "' })\">🌀 Open Stormreach Teleporter Ring</button>";
		}
		html += "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"set_Radial_Portal_As_Sweep_Start('" + sk + "'); close_Hub_Map_Context_Menu();\">📍 Set as Sweep Starting Point</button>";
		html += "<div class = \"hm_Ctx_Sep\"></div>";
		html += build_Hub_Forced_Detour_Form_HTML("Via " + (portal.label || portal.key), portal.u, portal.v, portal.z || 0);
		html += "<div class = \"hm_Ctx_Sep\"></div>";
	}
	else
	{
		const click_UV = get_Hub_SVG_Click_UV(ev);
		if(click_UV)
		{
			const det_N = get_Hub_Forced_Detours(active_Hub_Map_Key).length + 1;
			html += build_Hub_Forced_Detour_Form_HTML("Hub Detour #" + det_N, click_UV.u, click_UV.v, 0);
			html += "<div class = \"hm_Ctx_Sep\"></div>";
		}
		const hud_On = (typeof is_Map_Compass_Scale_Overlay_Visible === "function") ? is_Map_Compass_Scale_Overlay_Visible() : true;
		html += "<label class = \"hm_Ctx_Check\"><input type = \"checkbox\" " + (hud_On ? "checked " : "") + "onchange = \"toggle_Map_Compass_Scale_Overlay(this.checked)\"> 🧭 Show Compass &amp; Scale Overlay</label>"
			+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"reset_Hub_Map_Zoom_Pan(); close_Hub_Map_Context_Menu();\">🔍 Reset Map Zoom &amp; Pan (100%)</button>"
			+ "<div class = \"hm_Ctx_Sep\"></div>";
	}
	html += build_Hub_Map_Quick_Travel_Context_HTML();
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

function jump_To_Quest_Row_From_Hub_Map(entry_Index)
{
	const e = hub_Map_Last_Rendered_Entries[entry_Index];
	if(!e) { return; }
	const cur_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(e.row_ID) : e.row_Index;
	if(cur_Idx === -1) { return; }
	close_Planners_Modal();
	const tr = table_Row_Elements[cur_Idx];
	if(tr)
	{
		if(tr.classList.contains("is_Filtered"))
		{
			show_Toast_Message("\"" + e.name + "\" is currently hidden by your active filters.", 3000);
		}
		else
		{
			tr.scrollIntoView({ behavior: "smooth", block: "center" });
			tr.classList.add("hm_Row_Flash");
			setTimeout(() => tr.classList.remove("hm_Row_Flash"), 1800);
		}
	}
}

function toggle_Completed_From_Hub_Map(entry_Index)
{
	const e = hub_Map_Last_Rendered_Entries[entry_Index];
	if(!e) { return; }
	const cur_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(e.row_ID) : e.row_Index;
	if(cur_Idx === -1) { return; }
	const becoming_Completed = !e.completed;
	const cb = table_Row_Elements[cur_Idx] && table_Row_Elements[cur_Idx].querySelector(".completed_Main_Checkbox");
	if(cb) { cb.checked = becoming_Completed; }
	table_Data_Changed(cur_Idx, column_Name_To_Array_Index.completed);
	if(becoming_Completed)
	{
		on_Quest_Completed_Update_Hub_Map(cur_Idx, "", false);
	}
	else
	{
		if(active_Hub_Map_Custom_Start_Pt && active_Hub_Map_Custom_Start_Pt.source_Quest)
		{
			const sq = active_Hub_Map_Custom_Start_Pt.source_Quest;
			const sq_Name = String(typeof sq === "string" ? sq : (sq.name || "")).toLowerCase();
			if(sq_Name && sq_Name === String(e.name || "").toLowerCase())
			{
				active_Hub_Map_Custom_Start_Pt = null;
			}
		}
		render_Hub_Map_Tab();
	}
}

function start_Hub_Map_Sweep_From_Quest(entry_Index)
{
	const e = hub_Map_Last_Rendered_Entries[entry_Index];
	if(!e) { return; }
	const dq = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(e) : { u: e.u, v: e.v };
	active_Hub_Map_Custom_Start_Pt = { label: e.name, u: e.u, v: e.v, z: e.z, oz: e.oz, disp_U: dq.u, disp_V: dq.v, is_Quest: true };
	render_Hub_Map_Tab();
}

function start_Hub_Map_Sweep_From_Quest_Giver(qg_Index)
{
	if(hub_Map_Zoom_State.moved) { return; }
	const rec = hub_Map_Last_Rendered_Quest_Givers[qg_Index];
	if(!rec || !rec.npc) { return; }
	const g = rec.npc;
	const dg = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(g) : { u: g.u, v: g.v };
	active_Hub_Map_Custom_Start_Pt = { label: g.name, u: g.u, v: g.v, oz: g.oz, disp_U: dg.u, disp_V: dg.v, is_Quest: false };
	render_Hub_Map_Tab();
}

function open_Hub_Map_Quest_Giver_Menu(ev, qg_Index)
{
	if(ev && ev.type === "click" && hub_Map_Zoom_State.moved) { return; }
	if(ev) { ev.preventDefault(); ev.stopPropagation(); }
	const rec = hub_Map_Last_Rendered_Quest_Givers[qg_Index];
	if(!rec || !rec.npc) { return; }
	const g = rec.npc;
	const q_List = Array.isArray(g.quests) ? g.quests : [];
	const ti_List = Array.isArray(g.turn_In_Quests) ? g.turn_In_Quests : [];
	let html = "<div class = \"hm_Ctx_Header\">🏆 " + escape_HTML_Attribute(g.name)
		+ (g.indoor_Tavern ? (" <span class = \"hm_Ctx_Sub\">(" + escape_HTML_Attribute(g.indoor_Tavern) + ")</span>") : "") + "</div>";

	if(q_List.length > 0)
	{
		html += "<div class = \"hm_Ctx_Section\">Quests Bestowed (" + q_List.length + ")</div>";
		for(let i = 0; i < q_List.length; i++)
		{
			const qn = q_List[i];
			const safe_Q = escape_HTML_Attribute(qn).replace(/'/g, "\\'");
			const tgt = resolve_Target_Map_For_Node(qn, "quest");
			const has_Map = Boolean(tgt && tgt.kind === "quest");
			html += "<div class = \"hm_Ctx_Cluster_Row\">"
				+ "<div class = \"hm_Ctx_Cluster_Title\">📜 " + escape_HTML_Attribute(qn) + "</div>"
				+ "<div class = \"hm_Ctx_Cluster_Btns\">"
				+ (has_Map
					? ("<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"open_Corresponding_Map_For_Node('" + safe_Q + "', '" + safe_Q + "', 'quest')\">🗺 View Quest →</button>")
					: ("<button type = \"button\" class = \"inline_Small_Button\" style = \"opacity:0.65;\" onclick = \"open_Corresponding_Map_For_Node('" + safe_Q + "', '" + safe_Q + "', 'quest')\">No Quest Map</button>"))
				+ "</div></div>";
		}
	}
	if(ti_List.length > 0)
	{
		html += "<div class = \"hm_Ctx_Section\">Chain Turn-Ins (" + ti_List.length + ")</div>";
		for(let i = 0; i < ti_List.length; i++)
		{
			const qn = ti_List[i];
			if(q_List.includes(qn)) { continue; }
			const safe_Q = escape_HTML_Attribute(qn).replace(/'/g, "\\'");
			const tgt = resolve_Target_Map_For_Node(qn, "quest");
			const has_Map = Boolean(tgt && tgt.kind === "quest");
			html += "<div class = \"hm_Ctx_Cluster_Row\">"
				+ "<div class = \"hm_Ctx_Cluster_Title\">↩ " + escape_HTML_Attribute(qn) + "</div>"
				+ "<div class = \"hm_Ctx_Cluster_Btns\">"
				+ (has_Map
					? ("<button type = \"button\" class = \"inline_Small_Button\" onclick = \"open_Corresponding_Map_For_Node('" + safe_Q + "', '" + safe_Q + "', 'quest')\">🗺 View Quest →</button>")
					: "")
				+ "</div></div>";
		}
	}
	const all_QG_Quests = Array.from(new Set(q_List.concat(ti_List)));
	html += "<div class = \"hm_Ctx_Sep\"></div>";
	if(all_QG_Quests.length > 0)
	{
		const safe_QG_Name = escape_HTML_Attribute(g.name).replace(/'/g, "\\'");
		const safe_QG_Arr = JSON.stringify(all_QG_Quests).replace(/"/g, "&quot;").replace(/'/g, "\\'");
		html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"hoist_Map_Table_Rows_For_Quests('" + safe_QG_Name + " — Quests', " + safe_QG_Arr + "); close_Hub_Map_Context_Menu();\">📋 Hoist Live Table Row(s) (" + all_QG_Quests.length + ")</button>";
	}
	html += "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"start_Hub_Map_Sweep_From_Quest_Giver(" + qg_Index + "); close_Hub_Map_Context_Menu();\">🚀 Start Hub Route From " + escape_HTML_Attribute(g.name) + "</button>"
		+ "<div class = \"hm_Ctx_Sep\"></div>"
		+ build_Hub_Forced_Detour_Form_HTML("Talk to " + g.name, g.u, g.v, g.z || 0);
	position_And_Show_Hub_Map_Context_Menu(ev, html);
}

function show_Hub_Map_Quest_Giver_Tooltip(ev, qg_Index)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const rec = hub_Map_Last_Rendered_Quest_Givers[qg_Index];
	if(!tip || !rec || !rec.npc) { return; }
	const g = rec.npc;
	const char_Lvl = (typeof get_Effective_Level === "function") ? Math.max(1, Math.round(get_Effective_Level())) : 1;

	const role_Badges = {
		pickup: "<span class = \"hm_Tip_Pill\" style = \"background:#0369a1;color:#e0f2fe;\">💬 Routed Pickup Stop</span>",
		turn_in: "<span class = \"hm_Tip_Pill\" style = \"background:#b45309;color:#fef3c7;\">↩ Routed Chain Turn-In</span>",
		turn_in_pickup: "<span class = \"hm_Tip_Pill\" style = \"background:#b45309;color:#fef3c7;\">↩💬 Turn-In &amp; Next Pickup</span>",
		npc_warp: "<span class = \"hm_Tip_Pill\" style = \"background:#7e22ce;color:#f3e8ff;\">⚡ NPC Teleports Inside</span>"
	};

	const q_Lines = [];
	const q_List = Array.isArray(g.quests) ? g.quests : [];
	for(let i = 0; i < q_List.length; i++)
	{
		const qn = q_List[i];
		const rule = get_Quest_Bestow_Rule(qn);
		const tags = [];
		if(rule && rule.min_Bestow_Level > 1)
		{
			const col = char_Lvl < rule.min_Bestow_Level ? "#fbbf24" : "#94a3b8";
			tags.push("<span style = \"color:" + col + ";\">Min L" + rule.min_Bestow_Level + "</span>");
		}
		if(rule && rule.share_Disabled) { tags.push("<span style = \"color:#fca5a5;font-weight:700;\">Not Shareable</span>"); }
		if(rule && rule.is_Teleport_Only) { tags.push("<span style = \"color:#d8b4fe;\">NPC TP Only</span>"); }
		else if(rule && rule.has_Both_Door_And_NPC_TP) { tags.push("<span style = \"color:#c4b5fd;\">Door + NPC TP</span>"); }
		if(rule && rule.is_Walkup) { tags.push("<span style = \"color:#86efac;\">Walk-up</span>"); }
		q_Lines.push("• <strong>" + escape_HTML_Attribute(qn) + "</strong>" + (tags.length > 0 ? (" <span style = \"font-size:0.9em;\">(" + tags.join(" · ") + ")</span>") : ""));
	}

	const ti_Lines = [];
	const ti_List = Array.isArray(g.turn_In_Quests) ? g.turn_In_Quests : [];
	for(let i = 0; i < ti_List.length; i++)
	{
		const qn = ti_List[i];
		const rule = get_Quest_Bestow_Rule(qn);
		const unl = (rule && Array.isArray(rule.turn_In_Before) && rule.turn_In_Before.length > 0)
			? (" → unlocks " + escape_HTML_Attribute(rule.turn_In_Before.slice(0, 2).join(", ")) + (rule.turn_In_Before.length > 2 ? (" +" + (rule.turn_In_Before.length - 2)) : ""))
			: "";
		ti_Lines.push("↩ " + escape_HTML_Attribute(qn) + unl);
	}

	const arr_Key = (document.getElementById("hm_Arrival_Select") || {}).value || "__Teleport__";
	const arr_P = get_Hub_Map_Portal_UV(active_Hub_Map_Key, arr_Key);
	const start_Pt = active_Hub_Map_Custom_Start_Pt || arr_P;
	let dist_Line = "";
	if(start_Pt && (typeof compute_Hub_Quick_Hover_Leg === "function" || typeof compute_Hub_Best_Ground_Leg === "function"))
	{
		const mob_Cfg = (travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;
		const gr = (typeof compute_Hub_Quick_Hover_Leg === "function")
			? compute_Hub_Quick_Hover_Leg(active_Hub_Map_Key, start_Pt, g, mob_Cfg)
			: compute_Hub_Best_Ground_Leg(active_Hub_Map_Key, start_Pt, g, mob_Cfg);
		dist_Line = "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px;\">Road from " + escape_HTML_Attribute(start_Pt.label || "Start") + ": <strong>" + Math.round(gr.route.meters) + "m</strong> (~" + gr.sim.seconds + "s, " + gr.sim.mode + ")</div>";
	}

	tip.innerHTML = "<div class = \"hm_Tip_Title\">🏆 " + escape_HTML_Attribute(g.name) + " <span class = \"hm_Tip_Pill is_Std\">Quest Giver</span>"
		+ (g.indoor_Tavern ? (" <span class = \"hm_Tip_Pill\" style = \"background:#14532d;color:#bbf7d0;\">🍺 Inside " + escape_HTML_Attribute(g.indoor_Tavern) + "</span>") : "")
		+ (rec.role && role_Badges[rec.role] ? (" " + role_Badges[rec.role]) : "") + "</div>"
		+ (q_Lines.length > 0 ? ("<div class = \"hm_Tip_Row\" style = \"margin-top:3px;\"><strong>Bestows:</strong><br>" + q_Lines.join("<br>") + "</div>") : "")
		+ (ti_Lines.length > 0 ? ("<div class = \"hm_Tip_Row\" style = \"margin-top:3px; color:#fde68a;\"><strong>Chain Turn-In:</strong><br>" + ti_Lines.join("<br>") + "</div>") : "")
		+ dist_Line
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; opacity:0.8;\">Click to view quest(s) or start route from this NPC · Toggle Pickups in header bar</div>";
	tip.style.display = "block";
	move_Hub_Map_Tooltip(ev);
}

function show_Hub_Map_Portal_Cluster_Tooltip(ev, cluster_Idx)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const cl = hub_Map_Last_Rendered_Portal_Clusters[cluster_Idx];
	if(!tip || !cl || !Array.isArray(cl.items) || cl.items.length === 0) { return; }
	const kind_Icons = { teleport: "◎", teleporter: "◉", airship: "⚓", wilderness: "⛶", hub: "✦" };
	const rows = cl.items.map(it =>
	{
		const p = it.portal;
		const ico = kind_Icons[it.kind] || "✦";
		const dest_Map = (it.kind === "hub" || it.kind === "wilderness") ? resolve_Target_Map_For_Node(p.key || p.label) : null;
		const map_Tag = dest_Map ? " <span class = \"hm_Tip_Pill is_Rec\">Map ✓</span>" : "";
		const start_Tag = it.is_Start ? " <span class = \"hm_Tip_Pill\" style = \"background:#0284c7;color:#fff;\">Start</span>" : "";
		return "<div class = \"hm_Tip_Row\" style = \"margin-top:2px;\">" + ico + " <strong>" + escape_HTML_Attribute(p.label || p.key) + "</strong>" + map_Tag + start_Tag + "</div>";
	}).join("");
	tip.innerHTML = "<div class = \"hm_Tip_Title\">✦ Multiple Connections (" + cl.items.length + ")</div>"
		+ rows
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:4px;\">Click to choose destination or starting point · Right-click for travel options</div>";
	tip.style.display = "block";
	move_Hub_Map_Tooltip(ev);
}

function show_Hub_Map_Portal_Tooltip(ev, portal_Label, portal_Kind = "hub", portal_Key = "")
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	if(!tip) { return; }
	const kind_Meta = {
		teleport:   { icon: "◎", desc: "Teleport Arrival Point (Teleport / D12 / Recall)" },
		teleporter: { icon: "◉", desc: "Stormreach Public Teleporter" },
		airship:    { icon: "⚓", desc: "Guild Airship Access" },
		wilderness: { icon: "⛶", desc: "Wilderness / Adventure Area Exit" },
		hub:        { icon: "✦", desc: "Public Hub / Connecting Ward" }
	};
	const km = kind_Meta[portal_Kind] || kind_Meta.hub;
	let action_Hint = "Click to start route here";
	if(portal_Key === "__Airship_Captain__")
	{
		action_Hint = "Click to open dual-ring Airship Captain selector (11 Spire Towers + 7 Outer Drop-Offs)";
	}
	else if(portal_Key === "__Airship_Navigator__")
	{
		action_Hint = "Click to open Cargo Hold Navigator ring (7 Outer Drop-Off locations)";
	}
	else if(portal_Key === "__Airship_Below_Deck__")
	{
		action_Hint = "Deck Teleporter linking Top Deck ↔ Below-Deck Amenity Hall & Cargo Hold";
	}
	else if(portal_Key === "__Gianthold_Farshifter__")
	{
		const gh_Sts = (typeof get_Gianthold_Farshift_Unlock_States === "function") ? get_Gianthold_Farshift_Unlock_States() : {};
		const unl_Cnt = Object.keys(gh_Sts).filter(k => gh_Sts[k] && gh_Sts[k].unlocked).length;
		action_Hint = "Click to open Gianthold Farshifter & Gate selector (" + unl_Cnt + "/3 encampments unlocked · Heroic unlocks persist into Epic)";
	}
	else if(String(portal_Key || "").startsWith("__Farshift_"))
	{
		const fp_T = (typeof get_Gianthold_Farshift_Point_By_Portal_Key === "function") ? get_Gianthold_Farshift_Point_By_Portal_Key(portal_Key) : null;
		const st_T = (fp_T && typeof get_Gianthold_Farshift_Unlock_States === "function") ? get_Gianthold_Farshift_Unlock_States()[fp_T.id] : null;
		action_Hint = (st_T && st_T.unlocked)
			? ("✓ Unlocked (" + escape_HTML_Attribute(st_T.source) + ") · Click to start sweep here · Double-click to return to Gianthold Camp")
			: ("🔒 Unavailable (" + escape_HTML_Attribute(st_T ? st_T.source : "Locked") + ") · Click to inspect or toggle Farshifter unlock state");
	}
	else if(portal_Kind === "teleporter" && portal_Key !== "__Teleporter_South__")
	{
		action_Hint = "Click to open Stormreach Teleporter 9-hub ring selector";
	}
	else if(portal_Kind === "airship" || portal_Key === "__Guild_Airship__")
	{
		action_Hint = DDO_AIRSHIP_SPIRE_HUBS_SET.has(active_Hub_Map_Key)
			? "Click to open Airship Network ring · Double-click to board Guild Airship directly"
			: "Boarding-only Airship exit · Double-click to board Guild Airship";
	}
	else if(portal_Kind === "hub" || portal_Kind === "wilderness")
	{
		const cur_Hub_Tip = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[active_Hub_Map_Key] : null;
		const p_Tip_Obj = (cur_Hub_Tip && portal_Key && Array.isArray(cur_Hub_Tip.portals)) ? cur_Hub_Tip.portals.find(p => p.key === portal_Key) : null;
		const nav_Key_Tip = (p_Tip_Obj && p_Tip_Obj.dest_Hub) ? p_Tip_Obj.dest_Hub : (portal_Key || portal_Label);
		const dest_Map = resolve_Target_Map_For_Node(nav_Key_Tip);
		action_Hint = dest_Map
			? ("Click to start route here · Double-click to open " + escape_HTML_Attribute(dest_Map.label) + " map")
			: "Click to start route here · Double-click (no detailed map yet)";
	}
	const alias_Map_Tip = (typeof get_Hub_Teleport_Spawn_Gate_Alias_Map === "function")
		? get_Hub_Teleport_Spawn_Gate_Alias_Map(active_Hub_Map_Key)
		: null;
	const aliased_TPs_Tip = (alias_Map_Tip && portal_Key) ? alias_Map_Tip.gate_To_TPs.get(portal_Key) : null;
	const tp_Alias_Note = (aliased_TPs_Tip && aliased_TPs_Tip.length > 0)
		? "<div class = \"hm_Tip_Row\">⚡ Also serves as this hub&#39;s <strong>Teleport Spawn</strong> landing point</div>"
		: "";
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + km.icon + " " + escape_HTML_Attribute(portal_Label) + "</div>"
		+ tp_Alias_Note
		+ "<div class = \"hm_Tip_Sub\">" + km.desc + " · " + action_Hint + " · Right-click for options</div>";
	tip.style.display = "block";
	move_Hub_Map_Tooltip(ev);
}

function show_Hub_Map_POI_Tooltip(ev, poi_Index)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const hub = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[active_Hub_Map_Key] : null;
	if(!tip || !hub || !Array.isArray(hub.pois) || !hub.pois[poi_Index]) { return; }
	const poi = hub.pois[poi_Index];
	const arr_Key = (document.getElementById("hm_Arrival_Select") || {}).value || "__Teleport__";
	const arr_P = get_Hub_Map_Portal_UV(active_Hub_Map_Key, arr_Key);
	const start_Pt = active_Hub_Map_Custom_Start_Pt || arr_P;
	let dist_Line = "";
	if(start_Pt && (typeof compute_Hub_Quick_Hover_Leg === "function" || typeof compute_Hub_Best_Ground_Leg === "function"))
	{
		const mob_Cfg = (travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;
		const g = (typeof compute_Hub_Quick_Hover_Leg === "function")
			? compute_Hub_Quick_Hover_Leg(active_Hub_Map_Key, start_Pt, poi, mob_Cfg)
			: compute_Hub_Best_Ground_Leg(active_Hub_Map_Key, start_Pt, poi, mob_Cfg);
		dist_Line = "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px;\">Road from " + escape_HTML_Attribute(start_Pt.label || "Start") + ": <strong>" + Math.round(g.route.meters) + "m</strong> (~" + g.sim.seconds + "s, " + g.sim.mode + ")</div>";
	}
	else if(start_Pt && typeof compute_Hub_Obstacle_Route === "function")
	{
		const leg = compute_Hub_Obstacle_Route(active_Hub_Map_Key, start_Pt, poi);
		const mob_Cfg = (travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;
		const sim = typeof simulate_Distance_Transit_Seconds === "function" ? simulate_Distance_Transit_Seconds(leg.meters, active_Hub_Map_Key, mob_Cfg) : null;
		dist_Line = "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px;\">Road from " + escape_HTML_Attribute(start_Pt.label || "Start") + ": <strong>" + Math.round(leg.meters) + "m</strong>" + (sim ? (" (~" + sim.seconds + "s)") : "") + "</div>";
	}
	const is_Ideal_Tr = Boolean(hub_Map_Last_Ideal_Trainer_Info && hub_Map_Last_Ideal_Trainer_Info.poi_Index === poi_Index);
	const tr_Plan_Note = is_Ideal_Tr
		? ("<div class = \"hm_Tip_Row\" style = \"color:#6ee7b7;\"><strong>★ " + escape_HTML_Attribute(hub_Map_Last_Ideal_Trainer_Info.reason) + "</strong></div>")
		: (poi.trainer_Class ? ("<div class = \"hm_Tip_Sub\">Class: <strong>" + escape_HTML_Attribute(poi.trainer_Class) + "</strong> · Open 🎓 Trainers above to filter by your build plan</div>") : "");
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + escape_HTML_Attribute(poi.name) + " <span class = \"hm_Tip_Pill is_Std\">" + escape_HTML_Attribute(poi.category || "Service") + "</span></div>"
		+ "<div class = \"hm_Tip_Row\">" + escape_HTML_Attribute(poi.detail || "") + "</div>"
		+ tr_Plan_Note
		+ dist_Line;
	tip.style.display = "block";
	move_Hub_Map_Tooltip(ev);
}

function show_Hub_Map_Quest_Tooltip(ev, entry_Index)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const e = hub_Map_Last_Rendered_Entries[entry_Index];
	if(!tip || !e) { return; }
	const status_Map = {
		recommended: "<span class = \"hm_Tip_Pill is_Rec\">Recommended</span>",
		standard: "<span class = \"hm_Tip_Pill is_Std\">Standard</span>",
		skip: "<span class = \"hm_Tip_Pill is_Skip\">Better to Skip</span>",
		completed: "<span class = \"hm_Tip_Pill is_Done\">Completed ✓</span>"
	};
	const kind_Lbl = e.kind === "raid_npc" ? "Raid NPC" : (e.kind === "npc" ? "NPC Teleporter" : "Quest Entrance");
	const cd_Info = typeof get_Effective_Combat_Difficulty === "function" ? get_Effective_Combat_Difficulty(e.row) : null;
	const cd_Pill = cd_Info ? (" <span class = \"hm_Tip_Pill " + cd_Info.cls + "\">Diff " + (cd_Info.is_Manual ? "" : "~") + cd_Info.rating + " " + escape_HTML_Attribute(cd_Info.label) + "</span>") : "";
	const q_Map_Tgt = resolve_Target_Map_For_Node(e.name);
	const q_Map_Pill = (q_Map_Tgt && q_Map_Tgt.kind === "quest") ? " <span class = \"hm_Tip_Pill\" style = \"background:#0c4a6e;color:#7dd3fc;\">3D Quest Map</span>" : "";
	const disp_Num_Tip = e.display_Step_Num || e.route_Step;
	const global_Step_Pill = (e.global_Route_Step > 0)
		? (" <span class = \"hm_Tip_Pill\" style = \"background:#1d4ed8;color:#eff6ff;\">Route #" + e.global_Route_Step + " (Hub Stop " + e.route_Step + ")</span>")
		: "";
	const shared_Chain_Info = (typeof get_Shared_Door_Chain_For_Pin === "function") ? get_Shared_Door_Chain_For_Pin(active_Hub_Map_Key, e.name) : null;
	const shared_Chain_HTML = (Array.isArray(e.shared_Chain_Steps) && e.shared_Chain_Steps.length > 0)
		? ("<div class = \"hm_Tip_Row\" style = \"color:#a7f3d0;\"><strong>🚪 " + escape_HTML_Attribute(e.shared_Chain_Label || "Shared Chain Entrance") + " (" + e.shared_Chain_Steps.length + " routed):</strong><br>"
			+ e.shared_Chain_Steps.map(cs => "• #" + cs.step_Num + " " + escape_HTML_Attribute(cs.name)).join("<br>") + "</div>")
		: (shared_Chain_Info
			? ("<div class = \"hm_Tip_Row\" style = \"color:#bae6fd;\"><strong>🚪 " + escape_HTML_Attribute(shared_Chain_Info.chain_Label) + "</strong></div>")
			: "");
	const bestow_Rule = get_Quest_Bestow_Rule(e.name);
	let bestow_HTML = "";
	if(bestow_Rule)
	{
		const b_Bits = [];
		if(bestow_Rule.is_Walkup) { b_Bits.push("<span style = \"color:#86efac;\">⚡ Walk-up (Auto-Bestowed)</span>"); }
		else if(bestow_Rule.giver) { b_Bits.push("💬 <strong>Giver:</strong> " + escape_HTML_Attribute(bestow_Rule.giver)); }
		if(bestow_Rule.min_Bestow_Level > 1) { b_Bits.push("Min L" + bestow_Rule.min_Bestow_Level); }
		if(bestow_Rule.share_Disabled) { b_Bits.push("<span style = \"color:#fca5a5;font-weight:700;\">🔒 Not Shareable</span>"); }
		if(bestow_Rule.is_Teleport_Only) { b_Bits.push("<span style = \"color:#d8b4fe;\">NPC TP Only</span>"); }
		else if(bestow_Rule.has_Both_Door_And_NPC_TP) { b_Bits.push("<span style = \"color:#c4b5fd;\">Door + NPC TP</span>"); }
		if(bestow_Rule.turn_In_NPC && Array.isArray(bestow_Rule.turn_In_Before) && bestow_Rule.turn_In_Before.length > 0)
		{
			b_Bits.push("<span style = \"color:#fde68a;\">↩ Turn in to " + escape_HTML_Attribute(bestow_Rule.turn_In_NPC) + " for chain</span>");
		}
		if(b_Bits.length > 0)
		{
			bestow_HTML = "<div class = \"hm_Tip_Row\" style = \"font-size:0.93em;\">" + b_Bits.join(" · ") + "</div>";
		}
	}
	const containing_HTML = e.containing_Area
		? ("<div class = \"hm_Tip_Row\" style = \"color:#bbf7d0; font-size:0.93em;\">" + (/tavern|inn/i.test(e.containing_Area) ? "🍺" : "🏛") + " <strong>Entered inside:</strong> " + escape_HTML_Attribute(e.containing_Area) + " (+" + get_Indoor_Containing_Overhead_Sec(e) + "s incl. " + Math.max(1, Number(e.indoor_Loads || 1)) + " load)</div>")
		: "";
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + (e.route_Step > 0 ? ("#" + disp_Num_Tip + " · ") : "") + escape_HTML_Attribute(e.name) + "</div>"
		+ "<div class = \"hm_Tip_Sub\">" + escape_HTML_Attribute(e.row.adventure_Tier) + " L" + e.row.level + " · " + kind_Lbl + " " + (status_Map[e.status] || "") + global_Step_Pill + cd_Pill + q_Map_Pill + (!e.visible ? " <span class = \"hm_Tip_Pill is_Filtered\">Filtered Out</span>" : "") + "</div>"
		+ shared_Chain_HTML
		+ "<div class = \"hm_Tip_Row\"><strong>W/T:</strong> " + e.wt.toFixed(2) + " · <strong>Exp:</strong> " + Math.round(e.xp).toLocaleString() + " · <strong>Time:</strong> " + e.time.toFixed(1) + "m · <strong>Favor:</strong> " + e.favor + "</div>"
		+ (e.force_Include_This_Life && !e.completed ? ("<div class = \"hm_Tip_Row\" style = \"color:#f9a8d4;\"><strong>🎯 Forced Quest:</strong> Routed at fastest detour at L" + Number(e.min_Entry_Lvl || 1) + "+ regardless of weight</div>") : "")
		+ containing_HTML
		+ bestow_HTML
		+ (e.wishlist_Items.length > 0 ? ("<div class = \"hm_Tip_Row\" style = \"color:#fde047;\"><strong>★ Wishlisted Items:</strong> " + escape_HTML_Attribute(e.wishlist_Items.join(", ")) + "</div>") : "")
		+ (e.is_Extreme ? "<div class = \"hm_Tip_Warn\">⚠️ <strong>Extreme Challenge:</strong> Likely to contain more difficult and more abundant enemies and traps for its level.</div>" : "")
		+ (e.skip_Reason ? ("<div class = \"hm_Tip_Skip\">✕ <strong>Skip reason:</strong> " + escape_HTML_Attribute(e.skip_Reason) + "</div>") : "")
		+ (!e.skip_Reason && e.route_Step === 0 && e.not_Routed_Reason ? ("<div class = \"hm_Tip_Row\" style = \"color:#93c5fd;\">ℹ️ <strong>Not in current route:</strong> " + escape_HTML_Attribute(e.not_Routed_Reason) + "</div>") : "")
		+ (e.live_LFM ? ("<div class = \"hm_Tip_Row\"><strong>🟣 Live LFM:</strong> " + escape_HTML_Attribute(e.live_LFM.difficulty || "") + " (" + e.live_LFM.members + "/" + e.live_LFM.max_Members + ")</div>") : "")
		+ (e.tags.length > 0 ? ("<div class = \"hm_Tip_Sub\">Tags: " + escape_HTML_Attribute(e.tags.join(", ")) + "</div>") : "")
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; opacity:0.8;\">Click for live table row(s) · Double-click for quest map · Right-click for options</div>";
	tip.style.display = "block";
	move_Hub_Map_Tooltip(ev);
}

let _hm_Tip_Rect = null;
let _hm_Tip_W = 260;
let _hm_Tip_H = 120;
let _hm_Tip_Raf = 0;
let _hm_Tip_X = 0;
let _hm_Tip_Y = 0;

function move_Hub_Map_Tooltip(ev)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const vp = document.getElementById("hm_Map_Viewport");
	if(!tip || !vp || tip.style.display === "none") { return; }
	const is_Enter = (ev && ev.type !== "mousemove");
	if(is_Enter || !_hm_Tip_Rect)
	{
		_hm_Tip_Rect = vp.getBoundingClientRect();
		_hm_Tip_W = tip.offsetWidth || 260;
		_hm_Tip_H = tip.offsetHeight || 120;
		let x = ev.clientX - _hm_Tip_Rect.left + 14;
		let y = ev.clientY - _hm_Tip_Rect.top + 14;
		if(x + _hm_Tip_W > _hm_Tip_Rect.width - 8) { x = Math.max(8, ev.clientX - _hm_Tip_Rect.left - _hm_Tip_W - 14); }
		if(y + _hm_Tip_H > _hm_Tip_Rect.height - 8) { y = Math.max(8, ev.clientY - _hm_Tip_Rect.top - _hm_Tip_H - 14); }
		tip.style.left = Math.round(x) + "px";
		tip.style.top = Math.round(y) + "px";
		return;
	}
	_hm_Tip_X = ev.clientX;
	_hm_Tip_Y = ev.clientY;
	if(!_hm_Tip_Raf)
	{
		_hm_Tip_Raf = requestAnimationFrame(function()
		{
			_hm_Tip_Raf = 0;
			if(!tip || tip.style.display === "none" || !_hm_Tip_Rect) { return; }
			let x = _hm_Tip_X - _hm_Tip_Rect.left + 14;
			let y = _hm_Tip_Y - _hm_Tip_Rect.top + 14;
			if(x + _hm_Tip_W > _hm_Tip_Rect.width - 8) { x = Math.max(8, _hm_Tip_X - _hm_Tip_Rect.left - _hm_Tip_W - 14); }
			if(y + _hm_Tip_H > _hm_Tip_Rect.height - 8) { y = Math.max(8, _hm_Tip_Y - _hm_Tip_Rect.top - _hm_Tip_H - 14); }
			tip.style.left = Math.round(x) + "px";
			tip.style.top = Math.round(y) + "px";
		});
	}
}

function hide_Hub_Map_Tooltip()
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	if(tip) { tip.style.display = "none"; }
	_hm_Tip_Rect = null;
}

/* ---------- World Atlas (Zoomed-Out Multi-Hub Overview, Live LFMs, Wishlist & Cross-Hub Routes) ---------- */
function build_World_Atlas_Hub_Stats()
{
	const stats = new Map();
	if(typeof DDO_WORLD_ATLAS_NODES === "undefined") { return stats; }
	const vis_Only = Boolean((document.getElementById("hm_World_Vis_Only_Cb") || {}).checked);
	const min_WT = Number((document.getElementById("pl_Prox_Min_WT_Input") || {}).value || 0.5);
	const wl_Set = new Set(Array.isArray(wishlisted_Item_Keys) ? wishlisted_Item_Keys : []);

	// Compute live shortest travel paths from active current hub
	const raw_Cur_Hub = typeof get_Active_Current_Hub_Node === "function" ? get_Active_Current_Hub_Node() : "";
	const cur_Atlas_Hub = (typeof resolve_World_Atlas_Node_ID === "function" ? resolve_World_Atlas_Node_ID(raw_Cur_Hub) : "") || raw_Cur_Hub;
	let travel_Paths = new Map();
	if(raw_Cur_Hub && typeof compute_Shortest_Travel_Paths_From === "function")
	{
		const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
		const mob_Cfg = (travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;
		travel_Paths = compute_Shortest_Travel_Paths_From([raw_Cur_Hub], get_Active_Travel_Access_Config(), time_Rules, travel_Map_State, mob_Cfg);
	}

	for(let i = 0; i < DDO_WORLD_ATLAS_NODES.length; i++)
	{
		const n = DDO_WORLD_ATLAS_NODES[i];
		const sub_List = Array.isArray(n.sub_Zones) ? n.sub_Zones : [n.id];
		const mapped_Subs = sub_List.filter(sz => is_Hub_Key_Mapped(sz));
		const def_Map = (n.default_Map_ID && is_Hub_Key_Mapped(n.default_Map_ID))
			? n.default_Map_ID
			: (is_Hub_Key_Mapped(n.id) ? n.id : (mapped_Subs[0] || ""));
		let best_Transit = travel_Paths.get(n.id) || null;
		for(let s = 0; s < sub_List.length; s++)
		{
			const tr = travel_Paths.get(sub_List[s]);
			if(tr && (!best_Transit || tr.minutes < best_Transit.minutes)) { best_Transit = tr; }
		}
		stats.set(n.id, {
			node: n,
			total_Quests: 0,
			incomplete_Quests: [],
			qualifying_Count: 0,
			best_WT: 0,
			lfm_List: [],
			lfm_Seen: new Set(),
			wishlist_Items: [],
			wl_Seen: new Set(),
			extreme_Count: 0,
			max_Combat_Diff: 0,
			default_Map_ID: def_Map,
			mapped_Sub_Zones: mapped_Subs,
			has_Detailed_Map: Boolean(def_Map),
			has_NavGrid_Ready: Boolean(typeof DDO_NAVGRID_READY_HUBS !== "undefined" && sub_List.some(sz => DDO_NAVGRID_READY_HUBS.has(sz))),
			is_Current: cur_Atlas_Hub === n.id,
			transit: best_Transit,
			route_Order: 0
		});
	}

	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		const is_Vis = Boolean(table_Row_Elements[i] && !table_Row_Elements[i].classList.contains("is_Filtered"));
		if(vis_Only && !is_Vis) { continue; }
		const raw_Nodes = typeof get_Travel_Nodes_For_Location === "function" ? get_Travel_Nodes_For_Location(r.location) : [];
		const resolved_Set = new Set();
		for(let k = 0; k < raw_Nodes.length; k++)
		{
			const rid = typeof resolve_World_Atlas_Node_ID === "function" ? resolve_World_Atlas_Node_ID(raw_Nodes[k]) : raw_Nodes[k];
			if(rid) { resolved_Set.add(rid); }
		}
		const nodes = Array.from(resolved_Set);
		const lfm = typeof get_Live_LFM_For_Row === "function" ? get_Live_LFM_For_Row(r) : null;
		const tags = Array.isArray(r.quest_Tags) ? r.quest_Tags : [];
		const is_Extreme = tags.some(t => /extreme challenge/i.test(t));
		const cd_Info = typeof get_Effective_Combat_Difficulty === "function" ? get_Effective_Combat_Difficulty(r) : { rating: 2, short: "2 Std", cls: "cd_Lvl_2" };
		const wt = Number(r.total_Weight_Over_Time || 0);

		for(let k = 0; k < nodes.length; k++)
		{
			const st = stats.get(nodes[k]);
			if(!st) { continue; }
			st.total_Quests++;
			if(lfm && !st.lfm_Seen.has(r.adventure_Name))
			{
				st.lfm_Seen.add(r.adventure_Name);
				st.lfm_List.push({ name: r.adventure_Name, diff: lfm.difficulty || "", members: lfm.members, max: lfm.max_Members });
			}
			if(Array.isArray(r.available_Items))
			{
				for(let j = 0; j < r.available_Items.length; j++)
				{
					const it = r.available_Items[j];
					const ik = typeof get_Item_Key === "function" ? get_Item_Key(it) : "";
					if(ik && wl_Set.has(ik) && !st.wl_Seen.has(it.name))
					{
						const reg = ITEMS_BY_ID.get(ik);
						if(!reg || !reg.obtained)
						{
							st.wl_Seen.add(it.name);
							st.wishlist_Items.push(it.name);
						}
					}
				}
			}
			if(!r.completed)
			{
				if(is_Extreme) { st.extreme_Count++; }
				if(cd_Info.rating > st.max_Combat_Diff) { st.max_Combat_Diff = cd_Info.rating; }
				if(wt >= min_WT) { st.qualifying_Count++; }
				if(wt > st.best_WT) { st.best_WT = wt; }
				st.incomplete_Quests.push({
					name: r.adventure_Name,
					tier: r.adventure_Tier,
					level: r.level,
					wt: wt,
					xp: Number(r.total_Experience || 0),
					time: Number(r.total_Time || 0),
					is_Extreme: is_Extreme,
					cd_Rating: cd_Info.rating,
					cd_Short: cd_Info.short
				});
			}
		}
	}

	stats.forEach(st =>
	{
		st.incomplete_Quests.sort((a, b) => b.wt - a.wt);
	});
	return stats;
}

function build_World_Atlas_Active_Route(route_Mode)
{
	if(route_Mode === "none") { return { label: "None", hubs: [], passes: [] }; }
	const scope_Sel = document.getElementById("hm_World_Scope_Select");
	const scope = scope_Sel ? scope_Sel.value : "next_10";

	const unified = typeof get_Active_Unified_Route_Passes === "function" ? get_Active_Unified_Route_Passes(route_Mode) : null;
	if(!unified || !Array.isArray(unified.passes) || unified.passes.length === 0)
	{
		const fallback_Msg = route_Mode === "guide"
			? "No remaining steps in active guide"
			: (route_Mode === "optimal" ? "Run 'Suggest Optimal Route' first" : "Activate a Guide or Optimal Route to trace cross-hub paths");
		return { label: fallback_Msg, hubs: [], passes: [] };
	}

	const has_Exp_Lvl = (typeof has_Explicit_Level_Or_Character === "function") ? has_Explicit_Level_Or_Character() : true;
	const all_Passes = unified.passes;
	const first_Inc_Idx = all_Passes.findIndex(p => !p.all_Done);
	const start_Idx = first_Inc_Idx >= 0 ? first_Inc_Idx : 0;
	const eff_Lvl = has_Exp_Lvl
		? Math.max(1, Math.round(typeof get_Effective_Level === "function" ? get_Effective_Level() : 1))
		: Math.max(1, Math.round(Number((all_Passes[start_Idx] && all_Passes[start_Idx].level_Start) || 1)));

	let scoped_Passes = [];
	if(scope === "all")
	{
		scoped_Passes = all_Passes.slice(start_Idx);
	}
	else if(scope === "next_hub_exit")
	{
		scoped_Passes = all_Passes.slice(start_Idx, Math.min(all_Passes.length, start_Idx + 2));
	}
	else if(scope === "cur_bracket")
	{
		scoped_Passes = all_Passes.filter(p => !p.all_Done && p.level_Start <= eff_Lvl + 3 && p.level_End >= eff_Lvl - 3);
		if(scoped_Passes.length === 0) { scoped_Passes = all_Passes.slice(start_Idx, Math.min(all_Passes.length, start_Idx + 4)); }
	}
	else
	{
		const max_Q = scope === "next_5" ? 5 : (scope === "next_20" ? 20 : 10);
		let acc_Q = 0;
		for(let i = start_Idx; i < all_Passes.length; i++)
		{
			scoped_Passes.push(all_Passes[i]);
			acc_Q += (all_Passes[i].quests ? all_Passes[i].quests.length : 1);
			if(acc_Q >= max_Q) { break; }
		}
	}

	const mapped_Passes = [];
	const hubs = [];
	for(let i = 0; i < scoped_Passes.length; i++)
	{
		const sp = scoped_Passes[i];
		const nodes = typeof get_Travel_Nodes_For_Location === "function" ? get_Travel_Nodes_For_Location(sp.hub) : [sp.hub];
		let h_ID = "";
		for(let ni = 0; ni < nodes.length; ni++)
		{
			const rid = typeof resolve_World_Atlas_Node_ID === "function" ? resolve_World_Atlas_Node_ID(nodes[ni]) : nodes[ni];
			if(rid && DDO_WORLD_ATLAS_NODE_BY_ID.has(rid)) { h_ID = rid; break; }
		}
		if(!h_ID)
		{
			const sp_Rid = typeof resolve_World_Atlas_Node_ID === "function" ? resolve_World_Atlas_Node_ID(sp.hub) : sp.hub;
			if(sp_Rid && DDO_WORLD_ATLAS_NODE_BY_ID.has(sp_Rid)) { h_ID = sp_Rid; }
		}
		if(!h_ID) { continue; }
		mapped_Passes.push(Object.assign({ atlas_ID: h_ID }, sp));
		if(hubs.length === 0 || hubs[hubs.length - 1] !== h_ID)
		{
			hubs.push(h_ID);
		}
	}
	return { label: unified.label, hubs: hubs, passes: mapped_Passes, scope: scope };
}

function open_World_Atlas_Pass_On_Hub_Map(node_ID, pass_Index)
{
	if(typeof active_Hub_Map_Pass_Selections !== "undefined" && typeof pass_Index === "number")
	{
		active_Hub_Map_Pass_Selections[node_ID] = pass_Index;
	}
	on_World_Atlas_Node_Clicked(node_ID);
}

let _world_Atlas_Net_Hover_Timer = null;

function toggle_World_Atlas_Network_Filter(net_Key)
{
	if(_world_Atlas_Net_Hover_Timer) { clearTimeout(_world_Atlas_Net_Hover_Timer); _world_Atlas_Net_Hover_Timer = null; }
	active_World_Atlas_Network_Key = (active_World_Atlas_Network_Key === net_Key) ? "" : String(net_Key || "");
	hover_World_Atlas_Network_Key = "";
	render_World_Atlas_View(true);
}

function hover_World_Atlas_Network_Filter(net_Key)
{
	const nxt = String(net_Key || "");
	if(hover_World_Atlas_Network_Key === nxt) { return; }
	hover_World_Atlas_Network_Key = nxt;
	if(_world_Atlas_Net_Hover_Timer) { clearTimeout(_world_Atlas_Net_Hover_Timer); }
	_world_Atlas_Net_Hover_Timer = setTimeout(function()
	{
		_world_Atlas_Net_Hover_Timer = null;
		render_World_Atlas_View(true);
	}, 32);
}

function set_World_Atlas_Line_Hover_Enabled(enabled)
{
	world_Atlas_Line_Hover_Enabled = Boolean(enabled);
	try { localStorage.setItem("ddo_world_atlas_line_hover", world_Atlas_Line_Hover_Enabled ? "true" : "false"); } catch(e) {}
	const cb = document.getElementById("hm_World_Line_Hover_Cb");
	if(cb && cb.checked !== world_Atlas_Line_Hover_Enabled) { cb.checked = world_Atlas_Line_Hover_Enabled; }
	const svg_El = document.getElementById("hm_World_SVG");
	if(svg_El)
	{
		svg_El.classList.toggle("is_Line_Hover_Disabled", !world_Atlas_Line_Hover_Enabled);
		if(!world_Atlas_Line_Hover_Enabled && svg_El.classList.contains("has_Edge_Hover"))
		{
			hide_World_Atlas_Tooltip();
		}
	}
	render_World_Atlas_Network_Strip();
}

function render_World_Atlas_Network_Strip()
{
	const strip = document.getElementById("hm_World_Network_Strip");
	if(!strip || typeof DDO_WORLD_ATLAS_NETWORKS === "undefined") { return; }
	const focus_Key = hover_World_Atlas_Network_Key || active_World_Atlas_Network_Key;
	const cb = document.getElementById("hm_World_Line_Hover_Cb");
	if(cb && cb.checked !== world_Atlas_Line_Hover_Enabled) { cb.checked = world_Atlas_Line_Hover_Enabled; }
	const icon_Wrap = (kind, col, one_Way) =>
		"<svg class = \"hm_Net_Pill_SVG\" viewBox = \"-8 -9 17 17\" width = \"15\" height = \"15\">"
		+ (typeof render_World_Atlas_Network_Badge_SVG === "function" ? render_World_Atlas_Network_Badge_SVG(kind, col, 0, 0, one_Way, 1.0) : "")
		+ "</svg>";

	let html = "<span class = \"hm_Net_Strip_Label\">Transport Networks (hover/click):</span>"
		+ "<button type = \"button\" class = \"hm_Net_Pill" + (!active_World_Atlas_Network_Key ? " is_Active" : "") + "\" onclick = \"toggle_World_Atlas_Network_Filter('')\" onmouseenter = \"hover_World_Atlas_Network_Filter('')\" title = \"Show clean physical gates & hub network badges without overlay arcs\">Clean Gates</button>";
	for(let i = 0; i < DDO_WORLD_ATLAS_NETWORKS.length; i++)
	{
		const net = DDO_WORLD_ATLAS_NETWORKS[i];
		const is_Act = (active_World_Atlas_Network_Key === net.key);
		const is_Hov = (focus_Key === net.key);
		const safe_K = escape_HTML_Attribute(net.key).replace(/'/g, "\\'");
		html += "<button type = \"button\" class = \"hm_Net_Pill" + (is_Act ? " is_Active" : "") + (is_Hov ? " is_Focused" : "") + "\" style = \"--hm-net-col:" + net.color + ";\" onclick = \"toggle_World_Atlas_Network_Filter('" + safe_K + "')\" onmouseenter = \"hover_World_Atlas_Network_Filter('" + safe_K + "')\" onmouseleave = \"hover_World_Atlas_Network_Filter('')\" title = \"" + escape_HTML_Attribute(net.desc) + "\">"
			+ icon_Wrap(net.kind, net.color, false) + "<span>" + escape_HTML_Attribute(net.short) + "</span></button>";
	}
	let right_Meta = "";
	if(focus_Key === "teleporter")
	{
		right_Meta += "<span class = \"hm_Net_Inline_Key\"><span class = \"hm_Key_Purple\">↗ Outbound</span> · <span class = \"hm_Key_Cyan\">↙ Inbound</span> · <span>⇄ 2-Way</span> · <span class = \"hm_Key_Red\">⊘ Unavail</span></span>";
	}
	else if(focus_Key === "airship")
	{
		right_Meta += "<span class = \"hm_Net_Inline_Key\"><span class = \"hm_Key_Blue\">↗ Board</span> · <span class = \"hm_Key_Orange\">↙ Drop-Off</span> · <span class = \"hm_Key_Purple\">↙ Planar</span> · <span class = \"hm_Key_Red\">⊘ Unavail</span></span>";
	}
	else if(focus_Key === "spell_tp")
	{
		right_Meta += "<span class = \"hm_Net_Inline_Key\"><span class = \"hm_Key_Purple\">✦ Teleport</span> · <span class = \"hm_Key_DarkPurple\">✦ Greater</span> · <span class = \"hm_Key_Rose\">✦ Expansion</span> · <span class = \"hm_Key_Green\">✦ Passport</span> · <span class = \"hm_Key_Cyan\">✦ D12/Key</span> · <span class = \"hm_Key_Silver\">✦ Recall</span> · <span class = \"hm_Key_Orange\">✦ Beacon</span> · <span class = \"hm_Key_Amber\">⏳ Lvl</span> · <span class = \"hm_Key_Red\">⊘ Unavail</span></span>";
	}
	else if(focus_Key === "group_tp")
	{
		right_Meta += "<span class = \"hm_Net_Inline_Key\"><span class = \"hm_Key_DarkPurple\">✦ Greater TP Ready</span> · <span class = \"hm_Key_Amber\">⏳ Lvl Locked</span> · <span class = \"hm_Key_Red\">⊘ Unavail</span></span>";
	}
	else if(focus_Key === "hidden_shortcuts")
	{
		right_Meta += "<span class = \"hm_Net_Inline_Key\"><span class = \"hm_Key_Purple\">✦ Portal</span> · <span class = \"hm_Key_Cyan\">✦ Sea</span> · <span class = \"hm_Key_Silver\">✦ NPC Ship</span></span>";
	}
	right_Meta += "<button type = \"button\" class = \"hm_Net_Pill hm_Line_Hover_Toggle" + (world_Atlas_Line_Hover_Enabled ? " is_On" : "") + "\" onclick = \"set_World_Atlas_Line_Hover_Enabled(" + (!world_Atlas_Line_Hover_Enabled ? "true" : "false") + ")\" title = \"Toggle connection line hover highlighting & tooltips on the World Atlas\">Line Hover: " + (world_Atlas_Line_Hover_Enabled ? "On" : "Off") + "</button>";
	html += "<span class = \"hm_Net_Right_Cluster\">" + right_Meta + "</span>";
	strip.innerHTML = html;
	render_World_Atlas_View_Options_Bar();
}

function render_World_Atlas_View_Options_Bar()
{
	const bar = document.getElementById("hm_World_View_Options_Bar");
	if(!bar) { return; }
	const act = active_World_Atlas_Network_Key;
	if(act !== "spell_tp" && act !== "group_tp" && act !== "airship" && act !== "teleporter")
	{
		bar.style.display = "none";
		bar.innerHTML = "";
		return;
	}
	const raw = (typeof get_Raw_Travel_Access_Config === "function") ? get_Raw_Travel_Access_Config() : (typeof DDO_TRAVEL_ACCESS_DEFAULTS !== "undefined" ? DDO_TRAVEL_ACCESS_DEFAULTS : {});
	const eff = (typeof get_Active_Travel_Access_Config === "function") ? get_Active_Travel_Access_Config() : raw;
	const has_Exp_Lvl = (typeof has_Explicit_Level_Or_Character === "function") ? has_Explicit_Level_Or_Character() : true;
	const meta = (eff && eff._meta) ? eff._meta : { effective_Level: 36, class_Cap: {} };
	const cur_Lvl = Number(meta.effective_Level || 36);
	const lvl_Tag = has_Exp_Lvl ? ("L" + cur_Lvl) : "Max";

	const make_Chip = (key, label, opts) =>
	{
		const o = opts || {};
		const is_Checked = Boolean(raw[key]);
		const is_Eff = Boolean(eff[key]);
		const is_Class_Auto = Boolean(o.class_Auto);
		const is_Sub_Disabled = Boolean(o.parent_Off);
		const is_Lvl_Locked = Boolean(!is_Sub_Disabled && is_Checked && !is_Eff && o.min_Lvl && cur_Lvl < o.min_Lvl);
		const is_Needs_Dep = Boolean(!is_Sub_Disabled && is_Checked && o.needs_Dep_Hint);
		let cls = "hm_View_Opt_Chip";
		if(o.theme) { cls += " is_" + o.theme; }
		if(is_Sub_Disabled) { cls += " is_Parent_Off"; }
		else if(is_Eff || is_Class_Auto) { cls += " is_Active"; }
		else if(is_Lvl_Locked) { cls += " is_Lvl_Locked"; }
		else { cls += " is_Off"; }
		if(is_Needs_Dep) { cls += " is_Dep_Warn"; }
		const next_Val = !is_Checked;
		const safe_K = escape_HTML_Attribute(key).replace(/'/g, "\\'");
		let badge = "";
		if(is_Class_Auto) { badge = "<span class = \"hm_Opt_Tag is_Auto\">" + (o.compact ? "Cls" : "Class ✓") + "</span>"; }
		else if(is_Lvl_Locked) { badge = "<span class = \"hm_Opt_Tag is_Warn\">L" + o.min_Lvl + "+</span>"; }
		else if(is_Needs_Dep) { badge = "<span class = \"hm_Opt_Tag is_Warn\">" + escape_HTML_Attribute(o.needs_Dep_Hint) + "</span>"; }
		const icon_Mark = is_Sub_Disabled ? "−" : ((is_Eff || is_Class_Auto) ? "✓" : (is_Lvl_Locked ? "⏳" : "⊘"));
		return "<button type = \"button\" class = \"" + cls + "\" onclick = \"quick_Toggle_Travel_Access_From_Map('" + safe_K + "', " + (next_Val ? "true" : "false") + ")\" title = \"" + escape_HTML_Attribute(o.title || label) + "\">"
			+ "<span class = \"hm_Opt_Mark\">" + icon_Mark + "</span>"
			+ "<span>" + escape_HTML_Attribute(label) + "</span>"
			+ badge
			+ "</button>";
	};

	let html = "";
	if(act === "spell_tp")
	{
		const ship_Off_TP = !raw.guild_Airship;
		const core_Opts = [
			{ key: "marketplace_D12",         label: "D12",        min_Lvl: 1,  title: "Commemorative Stormreach D12 (ML 1): Marketplace" },
			{ key: "teleport_Spell",          label: "Teleport",   min_Lvl: 7,  class_Auto: Boolean(meta.class_Cap && meta.class_Cap.can_Cast_Teleport), title: "Teleport Spell / Scrolls (L7+, or Wizard 9+ / Sorcerer 10+): Stormreach Wards, Twelve, Grove, Lower Necropolis, Meridia, Portable Hole" },
			{ key: "royal_Guard_Mask",        label: "Mask",       min_Lvl: 11, title: "Royal Guard Mask (ML 11, 1/rest): counts as regular Teleport" },
			{ key: "belt_Braided_Beards",     label: "Belt",       min_Lvl: 26, title: "Belt of Braided Beards (ML 26, 3/rest): counts as regular Teleport" },
			{ key: "dragonmark_Passage",      label: "Mark",       min_Lvl: 1,  title: "Human Greater Dragonmark of Passage (ML 1+): counts as regular Teleport" },
			{ key: "word_Of_Recall",          label: "Recall",     min_Lvl: 11, class_Auto: Boolean(meta.class_Cap && meta.class_Cap.can_Cast_Word_Of_Recall), title: "Word of Recall (Cleric 11+ / Druid 11+ / Favored Soul 12+ or ML 11 Scrolls): Temple of the Sovereign Host in House Deneith (0% mishap)" },
			{ key: "greater_Teleport",        label: "Greater",    min_Lvl: 11, class_Auto: Boolean(meta.class_Cap && meta.class_Cap.can_Cast_Greater_Teleport), title: "Greater Teleport (L11+, or Wizard 13+ / Sorcerer 14+): Gianthold, Sands, Upper Necropolis/Orchard, Meridia, Restless Isles, Portable Hole" },
			{ key: "guild_Airship_Beacon",    label: "Beacon",     min_Lvl: 1,  parent_Off: ship_Off_TP, title: "Guild Airship Beacon (consumable, opt-in): summons a 3-minute Guild Airship portal anywhere outside raids (requires Guild Airship)" },
			{ key: "hall_Of_Heroes_Passport", label: "HoH",        min_Lvl: 1,  title: "Hall of Heroes Passport / VIP: Character Select transport to Eberron or Forgotten Realms Hall of Heroes" },
			{ key: "key_Eveningstar",         label: "Estar",      min_Lvl: 1,  title: "Key to the City - Eveningstar" }
		];
		const exp_Opts = [
			{ key: "bottle_Of_Mist",          label: "Barovia",    title: "Bottle of Mist (Mists of Ravenloft — Blood on the Vine Tavern, or House Jorasco before Into the Mists)" },
			{ key: "sharn_Boarding_Pass",     label: "Sharn",      title: "Boarding Pass: Sharn (Sharn Clifftop, Sharn Docks & Alcorin's Forge in The Cogs)" },
			{ key: "feywild_Tuning_Fork",     label: "Fey",        title: "Feywild Tuning Fork (Wynwood Hall & Hut from Beyond)" },
			{ key: "saltmarsh_Teleport",      label: "Salt",       title: "Saltmarsh Compass" },
			{ key: "isle_Of_Dread_Teleport",  label: "Dread",      title: "Isle of Dread Treasure Map" },
			{ key: "morgrave_Teleport",       label: "Morgrave",   title: "Morgrave / Vecna Teleport" },
			{ key: "myth_Drannor_Teleport",   label: "Myth D.",    title: "Book of Legends: Myth Drannor" },
			{ key: "lamordia_Teleport",       label: "Lamordia",   title: "Frozen Bottle of Mist (The Chill of Ravenloft — Ludendorf City Hall, or House Jorasco before The Body Snatchers)" },
			{ key: "darklake_Teleport",       label: "Darklake",   title: "Chaos Stained Ritual Tome (Terror of Demogorgon)" }
		];
		const all_List = core_Opts.concat(exp_Opts);
		const active_Cnt = all_List.filter(o => Boolean(eff[o.key] || o.class_Auto)).length;
		const head_Title = "Personal Teleports (" + (has_Exp_Lvl ? ("L" + cur_Lvl) : "Max L36 default") + " · " + active_Cnt + "/" + all_List.length + " active)";
		html = "<div class = \"hm_View_Opt_Row is_Compact_TP\">"
			+ "<span class = \"hm_View_Opt_Title is_Purple\" title = \"" + escape_HTML_Attribute(head_Title) + "\">⚡ TP (" + lvl_Tag + "):</span>"
			+ core_Opts.map(o => make_Chip(o.key, o.label, { theme: "Purple", compact: true, min_Lvl: o.min_Lvl, class_Auto: o.class_Auto, parent_Off: o.parent_Off, title: o.title })).join("")
			+ "<span class = \"hm_View_Opt_Sep\"></span>"
			+ exp_Opts.map(o => make_Chip(o.key, o.label, { theme: "Purple", compact: true, min_Lvl: 1, title: o.title })).join("")
			+ "<span class = \"hm_View_Opt_Actions\">"
			+ "<button type = \"button\" class = \"hm_View_Opt_Act_Btn\" onclick = \"quick_Set_All_Personal_TP_From_Map(true)\" title = \"Enable all Personal Teleport options\">All</button>"
			+ "<button type = \"button\" class = \"hm_View_Opt_Act_Btn\" onclick = \"quick_Set_All_Personal_TP_From_Map(false)\" title = \"Disable all Personal Teleport options\">Off</button>"
			+ "</span></div>";
	}
	else if(act === "group_tp")
	{
		const is_Class_GTP = Boolean(meta.class_Cap && meta.class_Cap.can_Cast_Greater_Teleport);
		html = "<div class = \"hm_View_Opt_Row\">"
			+ "<span class = \"hm_View_Opt_Title is_Purple\">✦ Group Teleportation (" + lvl_Tag + "):</span>"
			+ make_Chip("greater_Teleport", "Greater Teleport (L11+)", { theme: "Purple", min_Lvl: 11, class_Auto: is_Class_GTP, title: "Greater Teleport spell (Wizard 13+ / Sorcerer 14+) or Scrolls (ML 11+): teleports you and nearby party members to 6 outer hubs." })
			+ "<span class = \"hm_View_Opt_Note\">Moves you &amp; nearby party members to 6 outer hubs: Gianthold, Zawabi's Refuge, Upper Necropolis, Meridia, Restless Isles, &amp; The Portable Hole.</span>"
			+ "</div>";
	}
	else if(act === "airship")
	{
		const ship_Off = !raw.guild_Airship;
		const nav_Or_Far = Boolean(raw.guild_Airship_Farshifter || raw.guild_Airship_Navigator);
		const planes_Needs_Nav = Boolean(!ship_Off && !raw.guild_Airship_Farshifter && !raw.guild_Airship_Navigator && raw.guild_Airship_Planescaller);
		const active_Drops = !ship_Off
			? (raw.guild_Airship_Farshifter ? 7 : (raw.guild_Airship_Navigator ? (raw.guild_Airship_Planescaller ? 7 : 6) : 0))
			: 0;
		html = "<div class = \"hm_View_Opt_Row\">"
			+ "<span class = \"hm_View_Opt_Title is_Amber\">⛵ Guild Airship Crew &amp; Amenities" + (ship_Off ? " (Disabled)" : (" (11 Towers · 8 Exits · " + active_Drops + "/7 Outer Drop-Offs)")) + ":</span>"
			+ make_Chip("guild_Airship", "Guild Airship (Captain)", { theme: "Amber", title: "Master toggle for Guild Airship access (GL 10+ for Platinum Windspyre Sparrow, or GL 1 for Astral Shard ships). Built-in Captain covers all 11 two-way Spire Towers + 8 boarding-only portals/NPCs/exits with no per-destination Guild Level gate (destination pack/VIP & char min level still apply, e.g. 3BC L3+)." })
			+ "<span class = \"hm_View_Opt_Sep\"></span>"
			+ make_Chip("guild_Airship_Farshifter", "Farshifter's Chamber", { theme: "Amber", parent_Off: ship_Off, title: "Hold Amenity Room (Guild Level 11): Trathimis grants 1-way drop-offs to all 7 outer hubs (Gianthold, Zawabi's, Orchard, Meridia, Restless Isles, Reaver's Refuge, & interplanar Amrath) with NO Explorer quest prerequisites (pack/VIP & char min level still apply). Also bundles an outbound Stormreach Teleporter (controlled to the right)." })
			+ make_Chip("guild_Airship_Navigator", "Navigator Crew", { theme: "Amber", parent_Off: ship_Off, title: "Legacy Cargo Hold Crew: Pawlo Mapmaker (requires completed Explorer quest + char min level), Artleblart (possessed/completed Explorer quest + char min level), or Xathrizopkrsis (no Explorer quest, char min level only). Unlocks 6 Eberron outer 1-way drop-offs without needing Farshifter's Chamber." })
			+ make_Chip("guild_Airship_Planescaller", "Twelve Planescaller", { theme: "Amber", parent_Off: ship_Off, needs_Dep_Hint: planes_Needs_Nav ? "Needs Nav" : "", title: "Legacy Cargo Hold Crew (Maurelius Tablar / Ella of the Planes): pairs with Legacy Navigator Crew to unlock interplanar drop-off to Amrath (Shavarath). Not needed if Farshifter's Chamber (GL 11) is installed." })
			+ "<span class = \"hm_View_Opt_Sep\"></span>"
			+ make_Chip("guild_Airship_Teleporter", "Airship Teleporter", { theme: "Cyan", parent_Off: ship_Off, title: "Outbound-only Airship Stormreach Teleporter (included inside Farshifter's Chamber at GL 11 or standalone Cargo Hold amenity; 3rd loading zone). Toggling this also updates the Airship node on Stormreach Teleporter view." })
			+ make_Chip("guild_Airship_Beacon", "Beacon", { theme: "Amber", parent_Off: ship_Off, title: "Guild Airship Beacon (consumable, opt-in): summons a 3-minute Guild Airship portal anywhere outside raids (also synced to Personal Teleportation view)." })
			+ "<span class = \"hm_View_Opt_Actions\">"
			+ "<button type = \"button\" class = \"hm_View_Opt_Act_Btn\" onclick = \"quick_Apply_Airship_Preset_From_Map('full')\" title = \"Enable Guild Airship + Farshifter's Chamber + Airship Teleporter\">Full Ship</button>"
			+ "<button type = \"button\" class = \"hm_View_Opt_Act_Btn\" onclick = \"quick_Apply_Airship_Preset_From_Map('basic')\" title = \"Enable built-in Captain Towers & boarding exits only (no Farshifter/Navigator/Teleporter)\">Captain Only</button>"
			+ "<button type = \"button\" class = \"hm_View_Opt_Act_Btn\" onclick = \"quick_Apply_Airship_Preset_From_Map('off')\" title = \"Disable Guild Airship travel completely\">Disable</button>"
			+ "</span></div>";
	}
	else if(act === "teleporter")
	{
		const ship_Off = !raw.guild_Airship;
		html = "<div class = \"hm_View_Opt_Row\">"
			+ "<span class = \"hm_View_Opt_Title is_Cyan\">🌀 Stormreach Teleporter Options:</span>"
			+ make_Chip("guild_Airship", "Guild Airship", { theme: "Amber", title: "Master toggle for Guild Airship access (required to use the outbound Airship Stormreach Teleporter)." })
			+ make_Chip("guild_Airship_Teleporter", "Airship Stormreach Teleporter (Outbound)", { theme: "Cyan", parent_Off: ship_Off, title: "Outbound-only Stormreach Teleporter aboard your Guild Airship (bundled in Farshifter's Chamber or Cargo Hold amenity)." })
			+ "<span class = \"hm_View_Opt_Note\">All 9 Stormreach hub teleporters are always public &amp; free (2-way; Marketplace also has 1-way South Harbor Gate arrival).</span>"
			+ "</div>";
	}

	bar.innerHTML = html;
	bar.style.display = html ? "block" : "none";
}

function render_World_Atlas_Directional_Arrows_SVG(a, b, cx, cy, orig_R, dest_R, fill_Color)
{
	// World Atlas 1-way links use strictly Start + End rim arrows (no mid-arc chevrons, which can
	// look like they point at unrelated hubs along dense cross-map curves such as The Portable Hole → Marketplace):
	//  1. End Arrow (rim-kissing destination triangle): HIGHEST priority
	//  2. Start Arrow (rim-emerging origin triangle): SECOND priority
	const steps = 28;
	const pts = [];
	for(let i = 0; i <= steps; i++)
	{
		const t = i / steps;
		const mt = 1 - t;
		pts.push({
			x: mt * mt * a.x + 2 * mt * t * cx + t * t * b.x,
			y: mt * mt * a.y + 2 * mt * t * cy + t * t * b.y
		});
	}
	const segs = [];
	let total_Len = 0;
	for(let i = 0; i < pts.length - 1; i++)
	{
		const dx = pts[i + 1].x - pts[i].x;
		const dy = pts[i + 1].y - pts[i].y;
		const len = Math.hypot(dx, dy);
		if(len > 0.2)
		{
			segs.push({ a: pts[i], b: pts[i + 1], len: len, cum0: total_Len, cum1: total_Len + len, ang: Math.atan2(dy, dx) * 180 / Math.PI });
			total_Len += len;
		}
	}
	if(segs.length === 0 || total_Len < 22) { return ""; }

	const sample_At_Dist = (target_D) =>
	{
		const clamped = Math.max(0, Math.min(total_Len, target_D));
		let seg = segs[segs.length - 1];
		for(let s = 0; s < segs.length; s++)
		{
			if(clamped <= segs[s].cum1 + 1e-6) { seg = segs[s]; break; }
		}
		const u = Math.max(0, Math.min(1, (clamped - seg.cum0) / Math.max(1e-6, seg.len)));
		return {
			x: seg.a.x + (seg.b.x - seg.a.x) * u,
			y: seg.a.y + (seg.b.y - seg.a.y) * u,
			ang: seg.ang
		};
	};
	const find_At_Radius = (target_R, from_End) =>
	{
		const ref = from_End ? b : a;
		const max_Walk = Math.min(total_Len * 0.65, target_R * 2.2 + 12);
		for(let w = 0; w <= max_Walk; w += 1.0)
		{
			const d = from_End ? (total_Len - w) : w;
			const pt = sample_At_Dist(d);
			if(Math.hypot(pt.x - ref.x, pt.y - ref.y) >= target_R) { return d; }
		}
		return from_End ? Math.max(total_Len * 0.45, total_Len - target_R) : Math.min(total_Len * 0.45, target_R);
	};

	const emit_Triangle = (pt) =>
		"<g class = \"hm_Atlas_Dir_Arrow\" transform = \"translate(" + pt.x.toFixed(1) + "," + pt.y.toFixed(1) + ") rotate(" + pt.ang.toFixed(1) + ")\" pointer-events = \"none\">"
		+ "<path d = \"M -4.8,-4.0 L 5.4,0 L -4.8,4.0 Z\" fill = \"" + fill_Color + "\" stroke = \"#020617\" stroke-width = \"1.5\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
		+ "</g>";

	const out = [];

	// PRIORITY 1: End Arrow (sharp tip kissing destination node outer rim)
	const desired_End_R = dest_R + 4.8;
	const eff_End_R = Math.min(desired_End_R, Math.max(9.0, total_Len * 0.56));
	const end_D = find_At_Radius(eff_End_R, true);
	const end_Pt = sample_At_Dist(end_D);
	out.push(emit_Triangle(end_Pt));

	// PRIORITY 2: Start Arrow (wide flat base emerging from origin node outer rim)
	const desired_Start_R = orig_R + 3.8;
	if(total_Len >= desired_Start_R + desired_End_R + 12.0)
	{
		const cand_D = find_At_Radius(desired_Start_R, false);
		const start_Pt = sample_At_Dist(cand_D);
		if((end_D - cand_D) >= 13.0 && Math.hypot(end_Pt.x - start_Pt.x, end_Pt.y - start_Pt.y) >= 12.0)
		{
			out.push(emit_Triangle(start_Pt));
		}
	}

	return out.join("");
}

function get_World_Atlas_Shortcut_Stroke_Info(mode, fallback_Col, is_Dark)
{
	if(mode === "npc_airship") { return { color: "#ffffff", cls: " is_NPC_Airship", needs_Casing: true }; }
	if(mode === "sea") { return { color: is_Dark ? "#22d3ee" : "#0093b8", cls: " is_Sea_Arc", needs_Casing: false }; }
	if(mode === "road") { return { color: is_Dark ? "#e2e8f0" : "#111827", cls: " is_Road_Arc", needs_Casing: false }; }
	if(mode === "teleport") { return { color: is_Dark ? "#c084fc" : "#9333ea", cls: " is_Teleport_Arc", needs_Casing: false }; }
	return { color: fallback_Col || (is_Dark ? "#c084fc" : "#9333ea"), cls: "", needs_Casing: false };
}

function render_World_Atlas_View(reuse_Cached_Stats = false)
{
	const svg_El = document.getElementById("hm_World_SVG");
	const sum_El = document.getElementById("hm_Summary_Bar");
	const leg_El = document.getElementById("hm_Legend_Strip");
	if(!svg_El || typeof DDO_WORLD_ATLAS_NODES === "undefined") { return; }

	const show_Outer = Boolean((document.getElementById("hm_World_Show_Outer_Cb") || {}).checked);
	const route_Mode = (document.getElementById("hm_World_Route_Select") || {}).value || "auto";
	const focus_Net_Key = hover_World_Atlas_Network_Key || active_World_Atlas_Network_Key;
	const focus_Net = (focus_Net_Key && typeof DDO_WORLD_ATLAS_NETWORK_BY_KEY !== "undefined") ? DDO_WORLD_ATLAS_NETWORK_BY_KEY.get(focus_Net_Key) : null;
	const focus_Members = new Map();
	if(focus_Net && Array.isArray(focus_Net.members))
	{
		for(let i = 0; i < focus_Net.members.length; i++) { focus_Members.set(focus_Net.members[i].id, focus_Net.members[i]); }
	}
	render_World_Atlas_Network_Strip();

	let stats_Map = (reuse_Cached_Stats && world_Atlas_Last_Stats_Map && world_Atlas_Last_Stats_Map.size > 0)
		? world_Atlas_Last_Stats_Map
		: null;
	if(stats_Map)
	{
		stats_Map.forEach(st => { st.route_Order = 0; st.route_Pass_List = null; });
	}
	else
	{
		stats_Map = build_World_Atlas_Hub_Stats();
	}
	world_Atlas_Last_Stats_Map = stats_Map;
	const eff_Access = (typeof get_Active_Travel_Access_Config === "function") ? get_Active_Travel_Access_Config() : (typeof DDO_TRAVEL_ACCESS_DEFAULTS !== "undefined" ? DDO_TRAVEL_ACCESS_DEFAULTS : {});
	const raw_Access = (typeof get_Raw_Travel_Access_Config === "function") ? get_Raw_Travel_Access_Config() : eff_Access;

	const visible_Nodes = DDO_WORLD_ATLAS_NODES.filter(n =>
	{
		if(show_Outer || n.major || focus_Members.has(n.id)) { return true; }
		const st = stats_Map.get(n.id);
		return Boolean(st && (st.is_Current || st.lfm_List.length > 0 || st.wishlist_Items.length > 0));
	});
	const visible_Set = new Set(visible_Nodes.map(n => n.id));

	const route_Info = build_World_Atlas_Active_Route(route_Mode);
	const route_Passes = Array.isArray(route_Info.passes) ? route_Info.passes : [];
	if(route_Passes.length > 0)
	{
		for(let i = 0; i < route_Passes.length; i++)
		{
			const rp = route_Passes[i];
			const st = stats_Map.get(rp.atlas_ID);
			if(st)
			{
				if(!Array.isArray(st.route_Pass_List)) { st.route_Pass_List = []; }
				st.route_Pass_List.push(rp);
				if(st.route_Order === 0) { st.route_Order = rp.pass_Num; }
			}
		}
	}
	else
	{
		for(let i = 0; i < route_Info.hubs.length; i++)
		{
			const st = stats_Map.get(route_Info.hubs[i]);
			if(st && st.route_Order === 0) { st.route_Order = i + 1; }
		}
	}

	const vb = DDO_WORLD_ATLAS_VIEWBOX;
	init_World_Atlas_Zoom_Pan_Listeners();
	svg_El.setAttribute("viewBox", "0 0 " + vb.width + " " + vb.height);
	const is_Dark_Atlas = Boolean(document.body && document.body.classList.contains("dark_Mode"));
	const theme_Tag = is_Dark_Atlas ? "dark" : "light";
	const net_Col = focus_Net ? focus_Net.color : "#38bdf8";

	// Persistent static backdrop (landmasses + 74 landmark <image> medallions + compass) — NEVER torn down or re-decoded on network hover/click!
	let static_Layer = svg_El.querySelector("#hm_Atlas_Static_Layer");
	let dyn_Layer = svg_El.querySelector("#hm_Atlas_Dynamic_Layer");
	if(!static_Layer || !dyn_Layer || static_Layer.getAttribute("data-theme") !== theme_Tag)
	{
		const atlas_Void = (typeof render_Map_Outer_Shadow_Border_SVG === "function")
			? render_Map_Outer_Shadow_Border_SVG(vb.width, vb.height, "hm_atlas_void", !is_Dark_Atlas)
			: { defs: "", under: "", over: "" };
		const atlas_Canvas_Grad = is_Dark_Atlas
			? "<radialGradient id = \"hm_atlas_canvas_bg\" cx = \"46%\" cy = \"36%\" r = \"72%\"><stop offset = \"0%\" stop-color = \"#132037\"/><stop offset = \"65%\" stop-color = \"#0b1324\"/><stop offset = \"100%\" stop-color = \"#070d19\"/></radialGradient>"
			: "<radialGradient id = \"hm_atlas_canvas_bg\" cx = \"46%\" cy = \"36%\" r = \"72%\"><stop offset = \"0%\" stop-color = \"#f6eed8\"/><stop offset = \"62%\" stop-color = \"#e7d8b5\"/><stop offset = \"100%\" stop-color = \"#d4be90\"/></radialGradient>";
		const make_Aura_Grad = (gid, c0, c1, c2, o0, o1, o2) =>
			"<radialGradient id = \"" + gid + "\" cx = \"50%\" cy = \"50%\" r = \"50%\">"
			+ "<stop offset = \"0%\" stop-color = \"" + c0 + "\" stop-opacity = \"" + o0 + "\"/>"
			+ "<stop offset = \"52%\" stop-color = \"" + c1 + "\" stop-opacity = \"" + o1 + "\"/>"
			+ "<stop offset = \"82%\" stop-color = \"" + c2 + "\" stop-opacity = \"" + o2 + "\"/>"
			+ "<stop offset = \"100%\" stop-color = \"" + c2 + "\" stop-opacity = \"0\"/>"
			+ "</radialGradient>";
		const atlas_Aura_Defs =
			make_Aura_Grad("hm_atlas_airship_aura", "#f97316", "#f59e0b", "#fb923c", "0.80", "0.48", "0.18")
			+ make_Aura_Grad("hm_atlas_tp_glow", "#a855f7", "#6366f1", "#8b5cf6", "0.82", "0.50", "0.20")
			+ make_Aura_Grad("hm_atlas_aura_purple", is_Dark_Atlas ? "#e9d5ff" : "#a855f7", is_Dark_Atlas ? "#c084fc" : "#9333ea", "#a855f7", "0.80", "0.46", "0.18")
			+ make_Aura_Grad("hm_atlas_aura_dark_purple", is_Dark_Atlas ? "#9333ea" : "#6b21a8", is_Dark_Atlas ? "#6b21a8" : "#581c87", "#3b0764", "0.88", "0.56", "0.24")
			+ make_Aura_Grad("hm_atlas_aura_rose", is_Dark_Atlas ? "#f472b6" : "#db2777", is_Dark_Atlas ? "#ec4899" : "#be185d", "#db2777", "0.82", "0.48", "0.18")
			+ make_Aura_Grad("hm_atlas_aura_green", is_Dark_Atlas ? "#4ade80" : "#16a34a", is_Dark_Atlas ? "#22c55e" : "#15803d", "#16a34a", "0.82", "0.48", "0.18")
			+ make_Aura_Grad("hm_atlas_aura_gold", is_Dark_Atlas ? "#fbbf24" : "#d97706", is_Dark_Atlas ? "#f59e0b" : "#b45309", "#eab308", "0.80", "0.46", "0.18")
			+ make_Aura_Grad("hm_atlas_aura_orange", "#f97316", "#f59e0b", "#fb923c", "0.80", "0.46", "0.18")
			+ make_Aura_Grad("hm_atlas_aura_silver", is_Dark_Atlas ? "#e2e8f0" : "#94a3b8", is_Dark_Atlas ? "#cbd5e1" : "#64748b", "#94a3b8", "0.78", "0.44", "0.16")
			+ make_Aura_Grad("hm_atlas_aura_teal", is_Dark_Atlas ? "#2dd4bf" : "#0d9488", "#14b8a6", "#0f766e", "0.80", "0.46", "0.18")
			+ make_Aura_Grad("hm_atlas_aura_cyan", is_Dark_Atlas ? "#22d3ee" : "#0891b2", "#06b6d4", "#0284c7", "0.80", "0.46", "0.18")
			+ make_Aura_Grad("hm_atlas_aura_blue", is_Dark_Atlas ? "#60a5fa" : "#2563eb", "#3b82f6", "#1d4ed8", "0.78", "0.44", "0.16")
			+ make_Aura_Grad("hm_atlas_aura_unavail_red", "#ef4444", "#dc2626", "#991b1b", "0.58", "0.28", "0.10")
			+ make_Aura_Grad("hm_atlas_aura_unavail_amber", "#f59e0b", "#d97706", "#b45309", "0.58", "0.28", "0.10");
		const static_Parts = [];
		static_Parts.push("<defs>"
			+ atlas_Canvas_Grad
			+ atlas_Aura_Defs
			+ atlas_Void.defs
			+ "<marker id = \"hm_World_Arrow\" viewBox = \"0 0 10 10\" refX = \"8\" refY = \"5\" markerWidth = \"6\" markerHeight = \"6\" orient = \"auto-start-reverse\">"
			+ "<path d = \"M 0 1 L 10 5 L 0 9 z\" fill = \"#f59e0b\"/>"
			+ "</marker>"
			+ "</defs>");
		static_Parts.push("<g id = \"hm_Atlas_Static_Layer\" data-theme = \"" + theme_Tag + "\">");
		if(atlas_Void.under) { static_Parts.push(atlas_Void.under); }
		static_Parts.push("<rect x = \"0\" y = \"0\" width = \"" + vb.width + "\" height = \"" + vb.height + "\" fill = \"url(#hm_atlas_canvas_bg)\" pointer-events = \"none\"/>");
		if(atlas_Void.over) { static_Parts.push(atlas_Void.over); }
		for(let i = 0; i < DDO_WORLD_ATLAS_REGIONS.length; i++)
		{
			const r = DDO_WORLD_ATLAS_REGIONS[i];
			static_Parts.push("<rect class = \"hm_Atlas_Region " + r.cls + "\" x = \"" + r.x + "\" y = \"" + r.y + "\" width = \"" + r.w + "\" height = \"" + r.h + "\" rx = \"12\"/>");
			static_Parts.push("<text class = \"hm_Atlas_Region_Title\" x = \"" + (r.x + 12) + "\" y = \"" + (r.y + 18) + "\">" + escape_HTML_Attribute(r.label) + "</text>");
		}
		if(typeof render_World_Atlas_Cartography_Backdrop_SVG === "function")
		{
			static_Parts.push(render_World_Atlas_Cartography_Backdrop_SVG());
		}
		static_Parts.push("<g class = \"hm_Atlas_Compass\" transform = \"translate(1038, 66)\">"
			+ "<circle cx = \"0\" cy = \"0\" r = \"16\"/>"
			+ "<polygon points = \"0,-14 2.8,-2.5 0,-4 -2.8,-2.5\" class = \"hm_Compass_N\"/>"
			+ "<polygon points = \"0,14 2.8,2.5 0,4 -2.8,2.5\"/>"
			+ "<polygon points = \"14,0 2.5,2.8 4,0 2.5,-2.8\"/>"
			+ "<polygon points = \"-14,0 -2.5,2.8 -4,0 -2.5,-2.8\"/>"
			+ "<polygon points = \"9,-9 2.2,-0.6 0,-2.2\" opacity = \"0.68\"/>"
			+ "<polygon points = \"-9,-9 -0.6,-2.2 -2.2,-0.6\" opacity = \"0.68\"/>"
			+ "<polygon points = \"9,9 0.6,2.2 2.2,0.6\" opacity = \"0.68\"/>"
			+ "<polygon points = \"-9,9 -2.2,0.6 -0.6,2.2\" opacity = \"0.68\"/>"
			+ "<text x = \"0\" y = \"-18\">N</text>"
			+ "</g></g>");
		static_Parts.push("<g id = \"hm_Atlas_Dynamic_Layer\"></g>");
		svg_El.innerHTML = static_Parts.join("");
		dyn_Layer = svg_El.querySelector("#hm_Atlas_Dynamic_Layer");
	}
	const parts = [];

	const get_Atlas_Node_R = (nd) =>
	{
		if(typeof get_World_Atlas_Node_Radius === "function") { return get_World_Atlas_Node_Radius(nd); }
		const s = stats_Map.get(nd.id);
		return nd.major ? (s && s.has_Detailed_Map ? 17.5 : 14.5) : 11.2;
	};

	// 2. Clean solid lines for physical walk-through gates (black), roads (black), sea travel (ocean blue), NPC airships (white w/ dark casing) & planar portals (solid purple)
	const phys_Arrow_Parts = [];
	const edge_Hit_Parts = [];
	const phys_Edges = (typeof DDO_WORLD_ATLAS_PHYSICAL_EDGES !== "undefined") ? DDO_WORLD_ATLAS_PHYSICAL_EDGES : [];
	for(let i = 0; i < phys_Edges.length; i++)
	{
		const e = phys_Edges[i];
		if(!visible_Set.has(e.a) || !visible_Set.has(e.b)) { continue; }
		const a = DDO_WORLD_ATLAS_NODE_BY_ID.get(e.a);
		const b = DDO_WORLD_ATLAS_NODE_BY_ID.get(e.b);
		if(!a || !b) { continue; }
		const is_Air_NPC = (e.kind === "npc_airship");
		const k_Cls = e.kind === "sea" ? " is_Sea"
			: (is_Air_NPC ? " is_NPC_Airship"
			: (e.kind === "road" ? " is_Road"
			: (e.kind === "mist" ? " is_Mist"
			: (e.kind === "planar" ? " is_Planar" : " is_Gate"))));
		const safe_A = escape_HTML_Attribute(e.a);
		const safe_B = escape_HTML_Attribute(e.b);
		const js_A = safe_A.replace(/'/g, "\\'");
		const js_B = safe_B.replace(/'/g, "\\'");
		const uid = "p_" + i;
		const dim_Cls = focus_Net ? " is_Dimmed" : "";
		let cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
		const hit_Ev = " onmouseenter = \"show_World_Atlas_Edge_Tooltip(event, '" + uid + "', '" + js_A + "', '" + js_B + "', '" + escape_HTML_Attribute(e.kind || "gate") + "', " + (e.one_Way ? "true" : "false") + ", false)\" onmousemove = \"move_World_Atlas_Tooltip(event)\" onmouseleave = \"hide_World_Atlas_Tooltip()\"";
		if(e.curve)
		{
			const dx = b.x - a.x, dy = b.y - a.y;
			const len = Math.max(1, Math.hypot(dx, dy));
			cx = cx - (dy / len) * e.curve;
			cy = cy + (dx / len) * e.curve;
			const d_Path = "M " + a.x + "," + a.y + " Q " + cx.toFixed(1) + "," + cy.toFixed(1) + " " + b.x + "," + b.y;
			if(is_Air_NPC)
			{
				parts.push("<path class = \"hm_Atlas_Edge hm_Atlas_Edge_Casing" + dim_Cls + "\" data-edge-uid = \"" + uid + "\" data-edge-a = \"" + safe_A + "\" data-edge-b = \"" + safe_B + "\" d = \"" + d_Path + "\" fill = \"none\"/>");
			}
			parts.push("<path class = \"hm_Atlas_Edge" + k_Cls + dim_Cls + "\" data-edge-uid = \"" + uid + "\" data-edge-a = \"" + safe_A + "\" data-edge-b = \"" + safe_B + "\" d = \"" + d_Path + "\" fill = \"none\"/>");
			edge_Hit_Parts.push("<path class = \"hm_Atlas_Edge_Hit\" d = \"" + d_Path + "\" fill = \"none\"" + hit_Ev + "/>");
		}
		else
		{
			if(is_Air_NPC)
			{
				parts.push("<line class = \"hm_Atlas_Edge hm_Atlas_Edge_Casing" + dim_Cls + "\" data-edge-uid = \"" + uid + "\" data-edge-a = \"" + safe_A + "\" data-edge-b = \"" + safe_B + "\" x1 = \"" + a.x + "\" y1 = \"" + a.y + "\" x2 = \"" + b.x + "\" y2 = \"" + b.y + "\"/>");
			}
			parts.push("<line class = \"hm_Atlas_Edge" + k_Cls + dim_Cls + "\" data-edge-uid = \"" + uid + "\" data-edge-a = \"" + safe_A + "\" data-edge-b = \"" + safe_B + "\" x1 = \"" + a.x + "\" y1 = \"" + a.y + "\" x2 = \"" + b.x + "\" y2 = \"" + b.y + "\"/>");
			edge_Hit_Parts.push("<line class = \"hm_Atlas_Edge_Hit\" x1 = \"" + a.x + "\" y1 = \"" + a.y + "\" x2 = \"" + b.x + "\" y2 = \"" + b.y + "\"" + hit_Ev + "/>");
		}
		if(e.one_Way)
		{
			const arr_Col = e.kind === "planar" ? (is_Dark_Atlas ? "#c084fc" : "#9333ea") : (e.kind === "sea" ? (is_Dark_Atlas ? "#22d3ee" : "#0093b8") : (is_Dark_Atlas ? "#e2e8f0" : "#111827"));
			const r_A = get_Atlas_Node_R(a) + (a.node_Type === "condensed" ? 4.2 : 1.0);
			const r_B = get_Atlas_Node_R(b) + (b.node_Type === "condensed" ? 4.2 : 1.0);
			const arrows = render_World_Atlas_Directional_Arrows_SVG(a, b, cx, cy, r_A, r_B, arr_Col);
			if(arrows) { phys_Arrow_Parts.push("<g class = \"hm_Atlas_Dir_Arc_Group hm_Atlas_Phys_Dir" + dim_Cls + "\" data-edge-uid = \"" + uid + "\" data-edge-a = \"" + safe_A + "\" data-edge-b = \"" + safe_B + "\">" + arrows + "</g>"); }
		}
	}

	// 3. Focused Teleport / NPC Network Overlay Arcs (skipped for Airship so towers & pack icons stay clean without spoke clutter!)
	// One-way arcs render as SOLID lines with Start + End rim directional arrows only (no mid-arc chevrons)!
	const net_Arrow_Parts = [];
	if(focus_Net && !focus_Net.no_Arcs)
	{
		const draw_Net_Arc = (a_ID, b_ID, is_One_Way, mode, link_Idx) =>
		{
			if(!visible_Set.has(a_ID) || !visible_Set.has(b_ID)) { return; }
			const a = DDO_WORLD_ATLAS_NODE_BY_ID.get(a_ID);
			const b = DDO_WORLD_ATLAS_NODE_BY_ID.get(b_ID);
			if(!a || !b) { return; }
			const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
			const dx = b.x - a.x, dy = b.y - a.y;
			const len = Math.max(1, Math.hypot(dx, dy));
			const curve = Math.min(34, len * 0.12);
			const cx = mx - (dy / len) * curve, cy = my + (dx / len) * curve;
			const d_Attr = "M " + a.x + "," + a.y + " Q " + cx.toFixed(1) + "," + cy.toFixed(1) + " " + b.x + "," + b.y;
			const s_A = escape_HTML_Attribute(a_ID);
			const s_B = escape_HTML_Attribute(b_ID);
			const js_A = s_A.replace(/'/g, "\\'");
			const js_B = s_B.replace(/'/g, "\\'");
			const uid = "n_" + link_Idx;
			const st_Info = get_World_Atlas_Shortcut_Stroke_Info(mode, net_Col, is_Dark_Atlas);
			if(st_Info.needs_Casing)
			{
				parts.push("<path class = \"hm_Atlas_Net_Arc hm_Atlas_Net_Arc_Casing\" data-edge-uid = \"" + uid + "\" data-edge-a = \"" + s_A + "\" data-edge-b = \"" + s_B + "\" d = \"" + d_Attr + "\"/>");
			}
			parts.push("<path class = \"hm_Atlas_Net_Arc" + (is_One_Way ? " is_One_Way" : "") + st_Info.cls + "\" data-edge-uid = \"" + uid + "\" data-edge-a = \"" + s_A + "\" data-edge-b = \"" + s_B + "\" d = \"" + d_Attr + "\" stroke = \"" + st_Info.color + "\"/>");
			edge_Hit_Parts.push("<path class = \"hm_Atlas_Edge_Hit\" d = \"" + d_Attr + "\" fill = \"none\" onmouseenter = \"show_World_Atlas_Edge_Tooltip(event, '" + uid + "', '" + js_A + "', '" + js_B + "', '" + escape_HTML_Attribute(mode || "teleport") + "', " + (is_One_Way ? "true" : "false") + ", true)\" onmousemove = \"move_World_Atlas_Tooltip(event)\" onmouseleave = \"hide_World_Atlas_Tooltip()\"/>");
			if(is_One_Way)
			{
				const r_A = get_Atlas_Node_R(a) + (focus_Members.has(a_ID) ? 5.5 : 1.0);
				const r_B = get_Atlas_Node_R(b) + (focus_Members.has(b_ID) ? 5.5 : 1.0);
				const arrows = render_World_Atlas_Directional_Arrows_SVG(a, b, cx, cy, r_A, r_B, st_Info.color);
				if(arrows) { net_Arrow_Parts.push("<g class = \"hm_Atlas_Dir_Arc_Group\" data-edge-uid = \"" + uid + "\" data-edge-a = \"" + s_A + "\" data-edge-b = \"" + s_B + "\">" + arrows + "</g>"); }
			}
		};
		if(Array.isArray(focus_Net.links) && focus_Net.links.length > 0)
		{
			for(let i = 0; i < focus_Net.links.length; i++)
			{
				draw_Net_Arc(focus_Net.links[i].a, focus_Net.links[i].b, Boolean(focus_Net.links[i].one_Way), focus_Net.links[i].mode || "", i);
			}
		}
	}
	if(edge_Hit_Parts.length > 0)
	{
		parts.push("<g class = \"hm_Atlas_Edge_Hit_Layer\">" + edge_Hit_Parts.join("") + "</g>");
	}

	// 3b. Dedicated hover-revealed Hidden Connections arc layer (populated dynamically on node hover when not already in Hidden Connections mode)
	parts.push("<g id = \"hm_Atlas_Hover_Hidden_Layer\" pointer-events = \"none\"></g>");

	// 4. Active cross-hub route overlay (with curved arcs; midpoint transit pills drawn after nodes)
	const route_Pill_Parts = [];
	if(route_Info.hubs.length >= 2)
	{
		for(let i = 0; i < route_Info.hubs.length - 1; i++)
		{
			const a = DDO_WORLD_ATLAS_NODE_BY_ID.get(route_Info.hubs[i]);
			const b = DDO_WORLD_ATLAS_NODE_BY_ID.get(route_Info.hubs[i + 1]);
			if(!a || !b) { continue; }
			const mx = (a.x + b.x) / 2;
			const my = (a.y + b.y) / 2;
			const dx = b.x - a.x;
			const dy = b.y - a.y;
			const len = Math.max(1, Math.hypot(dx, dy));
			const curve = Math.min(36, len * 0.14);
			const cx = mx - (dy / len) * curve;
			const cy = my + (dx / len) * curve;
			const d_Attr = "M " + a.x + "," + a.y + " Q " + cx.toFixed(1) + "," + cy.toFixed(1) + " " + b.x + "," + b.y;
			parts.push("<path class = \"hm_Atlas_Route_Halo\" d = \"" + d_Attr + "\"/>");
			parts.push("<path class = \"hm_Atlas_Route_Line\" d = \"" + d_Attr + "\" marker-end = \"url(#hm_World_Arrow)\"/>");

			if(len >= 68 && route_Passes[i])
			{
				const m_Txt = String(route_Passes[i].exit_Method || "");
				let leg_Badge = "";
				if(/airship/i.test(m_Txt)) { leg_Badge = "⛵ Ship"; }
				else if(/teleport|d12|passport|key to|mist|fork|royal|dragonmark|pass/i.test(m_Txt)) { leg_Badge = "⚡ TP"; }
				else if(/teleporter/i.test(m_Txt)) { leg_Badge = "🌀 Port"; }
				else if(route_Passes[i].exit_Min > 0) { leg_Badge = "🚶 " + route_Passes[i].exit_Min.toFixed(1) + "m"; }
				if(leg_Badge)
				{
					let bx = 0.25 * a.x + 0.5 * cx + 0.25 * b.x;
					let by = 0.25 * a.y + 0.5 * cy + 0.25 * b.y;
					for(let vn = 0; vn < visible_Nodes.length; vn++)
					{
						const nd = visible_Nodes[vn];
						if(nd.id === a.id || nd.id === b.id) { continue; }
						if(Math.abs(bx - nd.x) < 36 && Math.abs(by - (nd.y + 12)) < 28)
						{
							by += (by >= nd.y) ? 22 : -22;
							break;
						}
					}
					const bw = Math.max(36, leg_Badge.length * 5.8 + 8);
					route_Pill_Parts.push("<g class = \"hm_Atlas_Route_Pill\" pointer-events = \"none\">"
						+ "<rect x = \"" + (bx - bw / 2).toFixed(1) + "\" y = \"" + (by - 7.5).toFixed(1) + "\" width = \"" + bw.toFixed(1) + "\" height = \"15\" rx = \"7.5\"/>"
						+ "<text x = \"" + bx.toFixed(1) + "\" y = \"" + (by + 3.2).toFixed(1) + "\">" + escape_HTML_Attribute(leg_Badge) + "</text>"
						+ "</g>");
				}
			}
		}
	}

	// 5. Hub Nodes with Landmark SVG Emblems, Live LFM/Wishlist Badges & Clean Teleport/NPC Network Indicators!
	// Precompute per-member dominant shortcut mode for unified Shortcuts aura coloring
	const shortcut_Mode_By_Node = new Map();
	if(focus_Net && focus_Net.key === "hidden_shortcuts" && Array.isArray(focus_Net.links))
	{
		const mode_Counts = new Map();
		const bump_Mode = (nid, m) =>
		{
			if(!mode_Counts.has(nid)) { mode_Counts.set(nid, {}); }
			const c = mode_Counts.get(nid);
			c[m] = (c[m] || 0) + 1;
		};
		for(let li = 0; li < focus_Net.links.length; li++)
		{
			const lk = focus_Net.links[li];
			const mk = lk.mode || "teleport";
			bump_Mode(lk.a, mk);
			bump_Mode(lk.b, mk);
		}
		mode_Counts.forEach((cnts, nid) =>
		{
			let best_M = "teleport", best_C = -1;
			const order = ["teleport", "sea", "npc_airship"];
			for(let oi = 0; oi < order.length; oi++)
			{
				const m = order[oi];
				if((cnts[m] || 0) > best_C) { best_C = cnts[m] || 0; best_M = m; }
			}
			shortcut_Mode_By_Node.set(nid, best_M);
		});
	}
	let hot_Hubs = 0;
	let lfm_Hubs = 0;
	let mapped_Count = 0;
	const tp_Icon_Layer_Parts = [];
	const is_TP_Mode_Actively_Clicked = Boolean(!hover_World_Atlas_Network_Key && (active_World_Atlas_Network_Key === "spell_tp" || active_World_Atlas_Network_Key === "group_tp"));
	for(let i = 0; i < visible_Nodes.length; i++)
	{
		const n = visible_Nodes[i];
		const st = stats_Map.get(n.id);
		if(!st) { continue; }
		if(st.has_Detailed_Map) { mapped_Count++; }
		if(st.lfm_List.length > 0) { lfm_Hubs++; }

		let heat_Cls = "is_Quiet";
		if(n.id === "__Guild_Airship__") { heat_Cls = "is_Airship"; }
		else if(st.qualifying_Count >= 4 || st.best_WT >= 2.0) { heat_Cls = "is_Hot"; hot_Hubs++; }
		else if(st.qualifying_Count >= 1 || st.incomplete_Quests.length > 0) { heat_Cls = "is_Warm"; }

		const n_Type = n.node_Type || (n.id === "__Guild_Airship__" ? "airship" : "public");
		const is_Condensed = (n_Type === "condensed");
		const sub_Count = Number(n.sub_Count || (Array.isArray(n.sub_Zones) ? n.sub_Zones.length : 1));
		const type_Cls = n_Type === "wilderness" ? "type_Wilderness"
			: (is_Condensed ? "type_Condensed"
			: (n_Type === "quest" ? "type_Quest"
			: (n_Type === "airship" ? "type_Airship" : "type_Public")));
		const size_Tier = (typeof n.size_Tier === "number") ? n.size_Tier : 2;
		const r = get_Atlas_Node_R(n);
		const is_Sel = active_World_Atlas_Selected_Hub === n.id;
		const in_Focus_Net = focus_Net ? focus_Members.has(n.id) : false;
		const is_TP_View = Boolean(focus_Net && (focus_Net.key === "spell_tp" || focus_Net.key === "group_tp"));
		const is_Group_TP_View = Boolean(focus_Net && focus_Net.key === "group_tp");
		const tp_St = (typeof get_World_Atlas_Hub_TP_Status === "function") ? get_World_Atlas_Hub_TP_Status(n.id, eff_Access, raw_Access, is_Group_TP_View) : null;
		const is_TP_Avail = Boolean(is_TP_View && in_Focus_Net && tp_St && tp_St.status === "available");
		const is_TP_Unavail = Boolean(is_TP_View && in_Focus_Net && (!tp_St || tp_St.status !== "available"));
		const is_Airship_Owned = Boolean(eff_Access.guild_Airship);
		const mem_Obj_Pre = in_Focus_Net ? focus_Members.get(n.id) : null;
		const air_St = (focus_Net && (focus_Net.key === "airship" || (focus_Net.key === "teleporter" && mem_Obj_Pre && mem_Obj_Pre.req === "airship_tp")) && mem_Obj_Pre && typeof get_World_Atlas_Airship_Member_Status === "function")
			? get_World_Atlas_Airship_Member_Status(mem_Obj_Pre, eff_Access)
			: null;
		const net_Focus_Cls = focus_Net
			? (in_Focus_Net ? " is_Net_Highlight" : " is_Net_Dimmed")
			: "";
		const safe_ID = escape_HTML_Attribute(n.id).replace(/'/g, "\\'");

		let g = "<g class = \"hm_Atlas_Node " + type_Cls + " tier_" + size_Tier + " " + heat_Cls + net_Focus_Cls + (st.has_Detailed_Map ? " has_Detail_Map" : (st.has_NavGrid_Ready ? " has_Terrain_Ready" : "")) + (st.is_Current ? " is_Current_Hub" : "") + (is_Sel ? " is_Selected" : "") + "\" data-atlas-id = \"" + escape_HTML_Attribute(n.id) + "\" onclick = \"on_World_Atlas_Node_Clicked('" + safe_ID + "')\" oncontextmenu = \"open_World_Atlas_Node_Context_Menu(event, '" + safe_ID + "')\" onmouseenter = \"show_World_Atlas_Node_Tooltip(event, '" + safe_ID + "')\" onmousemove = \"move_World_Atlas_Tooltip(event)\" onmouseleave = \"hide_World_Atlas_Tooltip()\">";

		const net_Ring_R = r + (is_Condensed ? 7.4 : 5.5);
		let radial_Arrow_Mode = "";
		let radial_Out_Col = "";
		let radial_In_Col = "";
		let radial_Opts = null;
		const is_Airship_Hero_Aura = Boolean(focus_Net && focus_Net.key === "airship" && n.id === "__Guild_Airship__" && is_Airship_Owned);

		if(is_Airship_Hero_Aura)
		{
			// Prominent multi-layered glowing orange aura on the Guild Airship node itself!
			g += "<circle class = \"hm_Atlas_Airship_Aura_Glow\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + (r + 27.0).toFixed(1) + "\" fill = \"url(#hm_atlas_airship_aura)\"/>";
			g += "<circle class = \"hm_Atlas_Airship_Aura_Ring\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + (r + 12.5).toFixed(1) + "\"/>";
		}

		if(in_Focus_Net)
		{
			const mem_Obj = mem_Obj_Pre;
			let ring_Col = net_Col;
			let ring_Cls = "hm_Atlas_Net_Ring";
			let aura_Id = "";
			let aura_R = net_Ring_R + 13.0;
			let aura_Cls = "hm_Atlas_Net_Aura_Glow";
			const unavail_Red = is_Dark_Atlas ? "#f87171" : "#dc2626";
			const unavail_Amber = is_Dark_Atlas ? "#fbbf24" : "#d97706";

			if(is_TP_View)
			{
				if(is_TP_Avail && tp_St && tp_St.primary)
				{
					const c_Info = (typeof get_World_Atlas_TP_Method_Color === "function")
						? get_World_Atlas_TP_Method_Color(tp_St.primary.icon, is_Dark_Atlas)
						: { stroke: is_Dark_Atlas ? "#d8b4fe" : "#a855f7", alt: "", aura_Id: "hm_atlas_aura_purple" };
					let alt_In_Col = "";
					if(Array.isArray(tp_St.available) && tp_St.available.length >= 2 && typeof get_World_Atlas_TP_Method_Color === "function")
					{
						for(let ai = 1; ai < tp_St.available.length; ai++)
						{
							const c2 = get_World_Atlas_TP_Method_Color(tp_St.available[ai].icon, is_Dark_Atlas);
							if(c2.stroke && c2.stroke !== c_Info.stroke) { alt_In_Col = c2.stroke; break; }
						}
					}
					aura_Id = c_Info.aura_Id;
					aura_R = net_Ring_R + 14.0;
					aura_Cls = "hm_Atlas_TP_Glow_Aura hm_Atlas_Net_Aura_Glow";
					ring_Col = c_Info.stroke;
					ring_Cls = "hm_Atlas_Net_Ring is_Avail_Ring";
					radial_Arrow_Mode = "in";
					radial_In_Col = c_Info.stroke;
					radial_Opts = { is_Unavailable: false, alt_In_Color: alt_In_Col };
				}
				else
				{
					const is_TP_Lvl = Boolean(tp_St && tp_St.status === "level_locked");
					aura_Id = is_TP_Lvl ? "hm_atlas_aura_unavail_amber" : "hm_atlas_aura_unavail_red";
					aura_R = net_Ring_R + 11.5;
					aura_Cls = "hm_Atlas_Net_Aura_Glow is_Unavail_Aura";
					ring_Col = is_TP_Lvl ? unavail_Amber : unavail_Red;
					ring_Cls = is_TP_Lvl ? "hm_Atlas_Net_Ring is_LvlLocked_Ring" : "hm_Atlas_Net_Ring is_Unavail_Ring";
					radial_Arrow_Mode = "in";
					radial_In_Col = ring_Col;
					radial_Opts = { is_Unavailable: true };
				}
			}
			else if(focus_Net.key === "teleporter" && mem_Obj)
			{
				const is_Ship_TP_Avail = !air_St || air_St.available;
				const purp_Out = is_Dark_Atlas ? "#c084fc" : "#9333ea";
				const cyan_In  = is_Dark_Atlas ? "#22d3ee" : "#0891b2";
				radial_Arrow_Mode = (mem_Obj.role === "outbound") ? "out" : (mem_Obj.role === "inbound" ? "in" : "both");
				if(is_Ship_TP_Avail)
				{
					aura_Id = (mem_Obj.role === "outbound") ? "hm_atlas_aura_purple" : "hm_atlas_aura_cyan";
					aura_R = net_Ring_R + 13.0;
					ring_Col = (mem_Obj.role === "outbound") ? purp_Out : (mem_Obj.role === "inbound" ? cyan_In : "#38bdf8");
					ring_Cls = "hm_Atlas_Net_Ring is_Avail_Ring";
					radial_Out_Col = purp_Out;
					radial_In_Col  = cyan_In;
					radial_Opts = { is_Unavailable: false };
				}
				else
				{
					aura_Id = "hm_atlas_aura_unavail_red";
					aura_R = net_Ring_R + 11.5;
					aura_Cls = "hm_Atlas_Net_Aura_Glow is_Unavail_Aura";
					ring_Col = unavail_Red;
					ring_Cls = "hm_Atlas_Net_Ring is_Unavail_Ring";
					radial_Out_Col = unavail_Red;
					radial_In_Col  = unavail_Red;
					radial_Opts = { is_Unavailable: true };
				}
			}
			else if(focus_Net.key === "airship" && mem_Obj)
			{
				const is_Node_Avail = Boolean(air_St ? air_St.available : is_Airship_Owned);
				const is_Planar_Drop = (mem_Obj.role === "dropoff" && mem_Obj.req === "planar");
				const orange_Col = is_Dark_Atlas ? "#fb923c" : "#f97316";
				const blue_Pick  = is_Dark_Atlas ? "#60a5fa" : "#2563eb";
				const purp_Plan  = is_Dark_Atlas ? "#c084fc" : "#9333ea";
				if(mem_Obj.role === "board_only") { radial_Arrow_Mode = "out"; }
				else if(mem_Obj.role === "dropoff") { radial_Arrow_Mode = "in"; }
				else if(mem_Obj.role === "tower") { radial_Arrow_Mode = "both"; }

				if(is_Node_Avail)
				{
					if(!is_Airship_Hero_Aura)
					{
						aura_Id = is_Planar_Drop ? "hm_atlas_aura_purple" : (mem_Obj.role === "board_only" ? "hm_atlas_aura_blue" : "hm_atlas_aura_orange");
						aura_R = net_Ring_R + 13.0;
					}
					ring_Col = is_Planar_Drop ? purp_Plan : (mem_Obj.role === "board_only" ? blue_Pick : orange_Col);
					ring_Cls = is_Airship_Hero_Aura ? "hm_Atlas_Net_Ring is_Airship_Focus" : "hm_Atlas_Net_Ring is_Avail_Ring";
					radial_Out_Col = blue_Pick;
					radial_In_Col  = is_Planar_Drop ? purp_Plan : orange_Col;
					radial_Opts = { is_Unavailable: false };
				}
				else
				{
					aura_Id = "hm_atlas_aura_unavail_red";
					aura_R = net_Ring_R + (n.id === "__Guild_Airship__" ? 14.5 : 11.5);
					aura_Cls = "hm_Atlas_Net_Aura_Glow is_Unavail_Aura";
					ring_Col = unavail_Red;
					ring_Cls = "hm_Atlas_Net_Ring is_Unavail_Ring";
					radial_Out_Col = unavail_Red;
					radial_In_Col  = unavail_Red;
					radial_Opts = { is_Unavailable: true };
				}
			}
			else if(focus_Net.key === "hidden_shortcuts")
			{
				const dom_M = shortcut_Mode_By_Node.get(n.id) || "teleport";
				if(dom_M === "sea")
				{
					aura_Id = "hm_atlas_aura_cyan";
					ring_Col = is_Dark_Atlas ? "#22d3ee" : "#0093b8";
				}
				else if(dom_M === "npc_airship")
				{
					aura_Id = "hm_atlas_aura_silver";
					ring_Col = is_Dark_Atlas ? "#e2e8f0" : "#64748b";
				}
				else
				{
					aura_Id = "hm_atlas_aura_purple";
					ring_Col = is_Dark_Atlas ? "#c084fc" : "#9333ea";
				}
				aura_R = net_Ring_R + 11.0;
				ring_Cls = "hm_Atlas_Net_Ring is_Avail_Ring";
			}

			if(aura_Id)
			{
				g += "<circle class = \"" + aura_Cls + "\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + aura_R.toFixed(1) + "\" fill = \"url(#" + aura_Id + ")\"/>";
			}
			g += "<circle class = \"" + ring_Cls + "\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + net_Ring_R.toFixed(1) + "\" stroke = \"" + ring_Col + "\"/>";
			if(radial_Arrow_Mode && typeof render_World_Atlas_Radial_Arrows_SVG === "function")
			{
				g += render_World_Atlas_Radial_Arrows_SVG(n.x, n.y, net_Ring_R - 0.8, radial_Arrow_Mode, radial_Out_Col, radial_In_Col, radial_Opts);
			}
		}
		if(st.is_Current)
		{
			g += "<circle class = \"hm_Atlas_Current_Ring\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + (r + (is_Condensed ? 9.0 : 7.0)) + "\"/>";
		}
		if(st.lfm_List.length > 0)
		{
			g += "<circle class = \"hm_Atlas_LFM_Ring\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + (r + (is_Condensed ? 6.5 : 4.0)) + "\"/>";
		}
		// Distinct Deep Teal concentric double-ring on Condensed Multi-Zone clusters!
		if(is_Condensed)
		{
			g += "<circle class = \"hm_Atlas_Condensed_Ring\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + (r + 4.1).toFixed(1) + "\"/>";
		}
		g += "<circle class = \"hm_Atlas_Circle\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + r + "\"/>";
		g += render_World_Atlas_Landmark_SVG(n.icon, n.x, n.y, n.id, r);

		// Route step / multi-pass badge (top-left)
		if(st.route_Order > 0)
		{
			const rx = n.x - r * 0.78;
			const ry = n.y - r * 0.78;
			const p_Nums = Array.isArray(st.route_Pass_List) && st.route_Pass_List.length > 1
				? st.route_Pass_List.slice(0, 3).map(p => p.pass_Num).join("·")
				: String(st.route_Order);
			if(p_Nums.length >= 3)
			{
				const pw = Math.max(20, p_Nums.length * 5.6 + 6);
				g += "<rect class = \"hm_Atlas_Step_Bg\" x = \"" + (rx - pw / 2).toFixed(1) + "\" y = \"" + (ry - 7.5).toFixed(1) + "\" width = \"" + pw.toFixed(1) + "\" height = \"15\" rx = \"7.5\"/>";
				g += "<text class = \"hm_Atlas_Step_Txt\" x = \"" + rx.toFixed(1) + "\" y = \"" + (ry + 3.2).toFixed(1) + "\">" + p_Nums + "</text>";
			}
			else
			{
				g += "<circle class = \"hm_Atlas_Step_Bg\" cx = \"" + rx.toFixed(1) + "\" cy = \"" + ry.toFixed(1) + "\" r = \"7.5\"/>";
				g += "<text class = \"hm_Atlas_Step_Txt\" x = \"" + rx.toFixed(1) + "\" y = \"" + (ry + 3.2).toFixed(1) + "\">" + p_Nums + "</text>";
			}
		}
		// Compact Condensed sub-zone count pill (×N, top-right outside center)
		if(is_Condensed && sub_Count > 1)
		{
			const sx = n.x + r * 0.94 + 2.8;
			const sy = n.y - r * 0.90 - 1.4;
			g += "<rect class = \"hm_Atlas_SubCount_Bg\" x = \"" + (sx - 10.0).toFixed(1) + "\" y = \"" + (sy - 6.5).toFixed(1) + "\" width = \"20.0\" height = \"13.0\" rx = \"6.5\"/>";
			g += "<text class = \"hm_Atlas_SubCount_Txt\" x = \"" + sx.toFixed(1) + "\" y = \"" + (sy + 2.7).toFixed(1) + "\">×" + sub_Count + "</text>";
		}
		// Live LFM count badge (top-right, nudged cleanly if Condensed ×N badge occupies top-right)
		if(st.lfm_List.length > 0)
		{
			const lx = n.x + r * 0.88 + (is_Condensed ? 4.0 : 0);
			const ly = is_Condensed ? (n.y + r * 0.12) : (n.y - r * 0.75);
			g += "<circle class = \"hm_Atlas_LFM_Badge\" cx = \"" + lx.toFixed(1) + "\" cy = \"" + ly.toFixed(1) + "\" r = \"7.5\"/>";
			g += "<text class = \"hm_Atlas_Badge_Txt\" x = \"" + lx.toFixed(1) + "\" y = \"" + (ly + 3.1).toFixed(1) + "\">" + st.lfm_List.length + "</text>";
		}
		// Wishlist star badge (bottom-right)
		if(st.wishlist_Items.length > 0)
		{
			const wx = n.x + r * 0.82;
			const wy = n.y + r * 0.76;
			g += "<circle class = \"hm_Atlas_WL_Badge\" cx = \"" + wx.toFixed(1) + "\" cy = \"" + wy.toFixed(1) + "\" r = \"6.5\"/>";
			g += "<text class = \"hm_Atlas_Badge_Txt_Dark\" x = \"" + wx.toFixed(1) + "\" y = \"" + (wy + 3.0).toFixed(1) + "\">★</text>";
		}
		// Multi-line Expanded Hub Label directly beneath circle (shifted cleanly below radial arrows / Airship aura when active)
		const lbl_Lines = String(n.short || n.label).split("\n");
		const base_LY = radial_Arrow_Mode
			? (n.y + net_Ring_R + 17.6)
			: (is_Airship_Hero_Aura
				? (n.y + r + 19.5)
				: (n.y + r + (is_Condensed ? 13.0 : (size_Tier <= 1 ? 11.4 : 10.2))));
		if(lbl_Lines.length === 1)
		{
			g += "<text class = \"hm_Atlas_Label is_Tier_" + size_Tier + "\" x = \"" + n.x + "\" y = \"" + base_LY.toFixed(1) + "\">" + escape_HTML_Attribute(lbl_Lines[0]) + "</text>";
		}
		else
		{
			g += "<text class = \"hm_Atlas_Label is_Tier_" + size_Tier + "\" x = \"" + n.x + "\" y = \"" + base_LY.toFixed(1) + "\">"
				+ lbl_Lines.map((ln, idx) => "<tspan x = \"" + n.x + "\"" + (idx > 0 ? " dy = \"10.8\"" : "") + ">" + escape_HTML_Attribute(ln) + "</tspan>").join("")
				+ "</text>";
		}

		// Personal Teleportation: render an icon underneath for EACH teleport option!
		// Group Teleportation: render ONLY the single Greater Teleport (Group) destination icon!
		// When the view is actively clicked, each icon gets interactive hover tooltips!
		if(is_TP_View && in_Focus_Net && tp_St && Array.isArray(tp_St.entries) && tp_St.entries.length > 0 && typeof render_World_Atlas_Spell_Item_Icon_SVG === "function")
		{
			const entries = tp_St.entries;
			const cnt = entries.length;
			const extra_Line_Pad = (lbl_Lines.length - 1) * 10.8;
			const ico_Scale = is_Group_TP_View ? 1.68 : (cnt === 1 ? 1.62 : (cnt === 2 ? 1.44 : (cnt === 3 ? 1.32 : 1.18)));
			const ico_Step = cnt <= 1 ? 0 : (cnt === 2 ? 20.0 : (cnt === 3 ? 18.0 : 16.0));
			const badge_Y = base_LY + (cnt >= 4 ? 12.2 : 14.0) + extra_Line_Pad;
			const start_X = n.x - ((cnt - 1) * ico_Step) / 2;
			let node_TP_Icons = "";
			for(let ei = 0; ei < cnt; ei++)
			{
				const ent = entries[ei];
				const bx = start_X + ei * ico_Step;
				const safe_Key = escape_HTML_Attribute(ent.key).replace(/'/g, "\\'");
				const inter_Attrs = is_TP_Mode_Actively_Clicked
					? ("pointer-events = \"all\" style = \"cursor:help;\" data-tp-node = \"" + escape_HTML_Attribute(n.id) + "\" onmouseenter = \"show_World_Atlas_TP_Option_Tooltip(event, '" + safe_ID + "', '" + safe_Key + "', " + (is_Group_TP_View ? "true" : "false") + ")\" onmousemove = \"move_World_Atlas_Tooltip(event)\" onmouseleave = \"hide_World_Atlas_Tooltip()\" onclick = \"event.stopPropagation();\"")
					: "";
				node_TP_Icons += render_World_Atlas_Spell_Item_Icon_SVG(ent.icon, bx, badge_Y, ent.status, ico_Scale, inter_Attrs);
			}
			tp_Icon_Layer_Parts.push("<g class = \"hm_Atlas_TP_Node_Group\" data-tp-node = \"" + escape_HTML_Attribute(n.id) + "\">" + node_TP_Icons + "</g>");
		}

		g += "</g>";
		parts.push(g);
	}
	if(phys_Arrow_Parts.length > 0) { parts.push("<g class = \"hm_Atlas_Phys_Arrows_Layer\" pointer-events = \"none\">" + phys_Arrow_Parts.join("") + "</g>"); }
	if(net_Arrow_Parts.length > 0) { parts.push("<g class = \"hm_Atlas_Net_Arrows_Layer\" pointer-events = \"none\">" + net_Arrow_Parts.join("") + "</g>"); }
	if(tp_Icon_Layer_Parts.length > 0) { parts.push("<g class = \"hm_Atlas_TP_Icons_Layer\">" + tp_Icon_Layer_Parts.join("") + "</g>"); }
	parts.push("<g id = \"hm_Atlas_Hover_Arrows_Layer\" pointer-events = \"none\"></g>");
	if(route_Pill_Parts.length > 0) { parts.push(route_Pill_Parts.join("")); }
	// Dedicated top-most hover layer for active Spell/Item Teleport icon badges (zero-lag dynamic update on mouseenter/leave)
	parts.push("<g id = \"hm_Atlas_Hover_Overlay\" pointer-events = \"none\"></g>");

	svg_El.classList.remove("has_Node_Hover", "has_Edge_Hover");
	svg_El.classList.toggle("is_Line_Hover_Disabled", !world_Atlas_Line_Hover_Enabled);
	if(dyn_Layer) { dyn_Layer.innerHTML = parts.join(""); }
	else { svg_El.innerHTML = parts.join(""); }
	apply_World_Atlas_Zoom_Transform();

	// Clickable multi-pass route strip beneath World Atlas when an active Guide or Optimal/Full-Cycle Route is overlaid!
	const strip_El = document.getElementById("hm_Route_Order_Strip");
	if(strip_El)
	{
		if(route_Passes.length > 0)
		{
			strip_El.style.display = "flex";
			strip_El.innerHTML = "<span class = \"hm_Route_Start_Tag\">" + escape_HTML_Attribute(route_Info.label) + ":</span>"
				+ route_Passes.map(rp =>
				{
					const st = stats_Map.get(rp.atlas_ID);
					const safe_H = (typeof escape_JS_Single_Attr === "function") ? escape_JS_Single_Attr(rp.atlas_ID) : escape_HTML_Attribute(rp.atlas_ID).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
					const map_Tag = (st && st.has_Detailed_Map) ? " 🗺" : "";
					const lvl_Tag = "L" + rp.level_Start + (rp.level_End > rp.level_Start ? ("–" + rp.level_End) : "");
					const svc_Tags = Array.isArray(rp.services) && rp.services.length > 0
						? (" " + rp.services.map(sv => sv.service_Kind === "trainer" ? "🎓" : (sv.service_Kind === "bank" || sv.service_Kind === "start_prep" ? "🏦" : (sv.service_Kind === "airship_buff" ? "⛵" : (sv.service_Kind === "favor_pickup" ? "🏆" : (sv.service_Kind === "saga_claim" ? "📜" : "💰"))))).slice(0, 3).join(""))
						: "";
					const pass_Title = "Pass #" + rp.pass_Num + ": " + rp.quests.length + " quests (" + lvl_Tag + ")" + (rp.exit_Next_Hub ? (" · Exit → " + rp.exit_Next_Hub + " via " + (rp.exit_Method || "Transit")) : "");
					return "<button type = \"button\" class = \"hm_Route_Step_Chip\" onclick = \"open_World_Atlas_Pass_On_Hub_Map('" + safe_H + "', " + rp.pass_Index + ")\" title = \"" + escape_HTML_Attribute(pass_Title) + "\"><span class = \"hm_Step_Num\">" + rp.pass_Num + "</span> " + escape_HTML_Attribute(rp.hub) + " <span class = \"hm_Step_Dist\">(" + lvl_Tag + "·" + rp.quests.length + "q" + svc_Tags + ")</span>" + map_Tag + "</button>";
				}).join("<span class = \"hm_Route_Arrow_Txt\">→</span>");
		}
		else if(route_Info.hubs.length > 0)
		{
			strip_El.style.display = "flex";
			strip_El.innerHTML = "<span class = \"hm_Route_Start_Tag\">Session Route (" + escape_HTML_Attribute(route_Info.label) + "):</span>"
				+ route_Info.hubs.map((hid, idx) =>
				{
					const st = stats_Map.get(hid);
					const safe_H = (typeof escape_JS_Single_Attr === "function") ? escape_JS_Single_Attr(hid) : escape_HTML_Attribute(hid).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
					const map_Tag = (st && st.has_Detailed_Map) ? " 🗺" : "";
					return "<button type = \"button\" class = \"hm_Route_Step_Chip\" onclick = \"on_World_Atlas_Node_Clicked('" + safe_H + "')\" title = \"" + (st && st.has_Detailed_Map ? "Click to zoom into street-level 3D Hub Map" : "Click to inspect hub summary") + "\"><span class = \"hm_Step_Num\">" + (idx + 1) + "</span> " + escape_HTML_Attribute(hid) + map_Tag + "</button>";
				}).join("<span class = \"hm_Route_Arrow_Txt\">→</span>");
		}
		else
		{
			strip_El.style.display = "none";
		}
	}

	if(sum_El)
	{
		const cur_Hub = typeof get_Active_Current_Hub_Node === "function" ? get_Active_Current_Hub_Node() : "";
		sum_El.innerHTML = "<span><strong>World Atlas:</strong> " + visible_Nodes.length + " hubs · "
			+ "<span class = \"hm_Atlas_Type_Key\"><i class = \"hm_Type_Dot is_Public\"></i>Public</span> "
			+ "<span class = \"hm_Atlas_Type_Key\"><i class = \"hm_Type_Dot is_Wilderness\"></i>Wilderness</span> "
			+ "<span class = \"hm_Atlas_Type_Key\"><i class = \"hm_Type_Dot is_Condensed\"></i>Condensed ×N</span>"
			+ " · <strong>" + lfm_Hubs + "</strong> LFM · <strong>" + mapped_Count + "</strong> 3D maps</span>"
			+ "<span><strong>Here:</strong> " + escape_HTML_Attribute(cur_Hub || "Atlas View") + (focus_Net ? (" · <strong>Net:</strong> " + escape_HTML_Attribute(focus_Net.short)) : "") + "</span>";
	}
	if(leg_El)
	{
		leg_El.style.display = "none";
		leg_El.innerHTML = "";
	}
	render_World_Atlas_Selected_Hub_Bar();
}

function on_World_Atlas_Node_Clicked(node_ID)
{
	if(world_Atlas_Zoom_State.moved) { return; }
	const node = (typeof DDO_WORLD_ATLAS_NODE_BY_ID !== "undefined") ? DDO_WORLD_ATLAS_NODE_BY_ID.get(node_ID) : null;
	const target_Map_ID = (node && node.default_Map_ID && is_Hub_Key_Mapped(node.default_Map_ID))
		? node.default_Map_ID
		: (is_Hub_Key_Mapped(node_ID)
			? node_ID
			: (node && Array.isArray(node.sub_Zones) ? (node.sub_Zones.find(sz => is_Hub_Key_Mapped(sz)) || "") : ""));
	if(target_Map_ID)
	{
		hub_Map_User_Locked_View_Layer = true;
		active_Hub_Map_Key = target_Map_ID;
		active_Hub_Map_View_Layer = "hub";
		active_Hub_Map_Custom_Start_Pt = null;
		active_Hub_Map_Selected_Quest = "";
		reset_Hub_Map_Zoom_Pan();
		render_Hub_Map_Tab();
		return;
	}
	active_World_Atlas_Selected_Hub = node_ID;
	render_World_Atlas_View();
}

function render_World_Atlas_Selected_Hub_Bar()
{
	const bar = document.getElementById("hm_Selected_Pin_Bar");
	if(!bar) { return; }
	if(active_Map_Hoisted_Table_State && active_Map_Hoisted_Table_State.layer === "world")
	{
		if(render_Active_Hoisted_Table_Panel(false)) { return; }
	}
	const st = world_Atlas_Last_Stats_Map.get(active_World_Atlas_Selected_Hub);
	if(!st)
	{
		bar.style.display = "none";
		return;
	}
	const safe_ID = escape_HTML_Attribute(st.node.id).replace(/'/g, "\\'");
	const top_Names = st.incomplete_Quests.slice(0, 3).map(q => escape_HTML_Attribute(q.name) + " (" + q.wt.toFixed(2) + ")").join(", ");
	const sub_Txt = (st.node.node_Type === "condensed" && Array.isArray(st.node.sub_Zones) && st.node.sub_Zones.length > 1)
		? (" · Includes (" + st.node.sub_Zones.length + "): " + escape_HTML_Attribute(st.node.sub_Zones.join(", ")))
		: "";
	const extra_Map_Btns = Array.isArray(st.mapped_Sub_Zones)
		? st.mapped_Sub_Zones.map(mz =>
		{
			const safe_M = escape_HTML_Attribute(mz).replace(/'/g, "\\'");
			return "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"on_Hub_Map_Hub_Changed('" + safe_M + "')\">Open " + escape_HTML_Attribute(mz) + "</button>";
		}).join("")
		: "";
	bar.style.display = "flex";
	bar.innerHTML = "<div class = \"hm_Sel_Header_Row\"><div class = \"hm_Sel_Info\">"
		+ "<strong>" + escape_HTML_Attribute(st.node.label) + "</strong> · "
		+ st.qualifying_Count + " qualifying / " + st.incomplete_Quests.length + " incomplete quests"
		+ sub_Txt
		+ (st.transit ? (" · Transit: <strong>" + st.transit.minutes.toFixed(2) + "m</strong> (" + escape_HTML_Attribute(st.transit.route) + ")") : "")
		+ (top_Names ? (" · Top: " + top_Names) : "")
		+ "</div>"
		+ "<div class = \"hm_Sel_Actions\">"
		+ extra_Map_Btns
		+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"hoist_World_Atlas_Hub_Table_Rows('" + safe_ID + "')\">📋 Hoist Live Rows</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"set_World_Atlas_Current_Hub('" + safe_ID + "')\">Set as Current Hub</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"filter_Table_To_World_Atlas_Hub('" + safe_ID + "')\">Filter Table to Hub</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"close_Hub_Map_Selected_Quest_Preview()\" title = \"Close\">✕</button>"
		+ "</div></div>";
}

function set_World_Atlas_Current_Hub(node_ID)
{
	const sel = document.getElementById("pl_Prox_Current_Hub_Select");
	if(sel)
	{
		const has_Opt = Array.from(sel.options).some(o => o.value === node_ID);
		if(has_Opt)
		{
			sel.value = node_ID;
			if(typeof on_Proximity_Settings_Changed === "function") { on_Proximity_Settings_Changed(); }
		}
	}
	render_World_Atlas_View();
	show_Toast_Message("Current Hub set to " + node_ID);
}

function filter_Table_To_World_Atlas_Hub(node_ID)
{
	if(contains_Phrases_Input_Box_Element)
	{
		contains_Phrases_Input_Box_Element.value = node_ID;
		filter_Table_Rows();
	}
	close_Planners_Modal();
	show_Toast_Message("Filtered table search to \"" + node_ID + "\"");
}

function apply_World_Atlas_Hover_Highlight(node_ID)
{
	const svg_El = document.getElementById("hm_World_SVG");
	if(!svg_El || !node_ID) { return; }
	const focus_Net_Key = hover_World_Atlas_Network_Key || active_World_Atlas_Network_Key;
	const main_Adj = (typeof DDO_WORLD_ATLAS_MAIN_ADJ !== "undefined") ? (DDO_WORLD_ATLAS_MAIN_ADJ.get(node_ID) || new Set()) : new Set();
	const hid_Adj = (typeof DDO_WORLD_ATLAS_HIDDEN_ADJ !== "undefined") ? (DDO_WORLD_ATLAS_HIDDEN_ADJ.get(node_ID) || new Set()) : new Set();
	// Combine 1-hop neighbors across Clean Gates (main) + Hidden Connections in EVERY mode;
	// hovering __Guild_Airship__ itself spotlights all Airship-connected hubs instead of fading everything!
	const combined_Neighbors = new Set();
	main_Adj.forEach(id => combined_Neighbors.add(id));
	hid_Adj.forEach(id => combined_Neighbors.add(id));
	if(typeof DDO_WORLD_ATLAS_NETWORK_BY_KEY !== "undefined")
	{
		const ship_Net = DDO_WORLD_ATLAS_NETWORK_BY_KEY.get("airship");
		if(ship_Net && Array.isArray(ship_Net.members))
		{
			if(node_ID === "__Guild_Airship__")
			{
				for(let i = 0; i < ship_Net.members.length; i++)
				{
					if(ship_Net.members[i].id !== "__Guild_Airship__") { combined_Neighbors.add(ship_Net.members[i].id); }
				}
			}
			else
			{
				// Highlight the Guild Airship node whenever the hovered hub has ANY Airship connection (Spire Tower, boarding-only exit/portal/NPC, or Farshifter drop-off)!
				const ship_Mem = ship_Net.members.find(m => m.id === node_ID);
				if(ship_Mem)
				{
					combined_Neighbors.add("__Guild_Airship__");
				}
			}
		}
	}

	svg_El.classList.add("has_Node_Hover");

	const visible_Set = new Set();
	const node_Els = svg_El.querySelectorAll(".hm_Atlas_Node[data-atlas-id]");
	for(let i = 0; i < node_Els.length; i++)
	{
		const el = node_Els[i];
		const id = el.getAttribute("data-atlas-id");
		visible_Set.add(id);
		el.classList.toggle("is_Hover_Focus", id === node_ID);
		el.classList.toggle("is_Hover_Neighbor", id !== node_ID && combined_Neighbors.has(id));
	}
	const tp_Grp_Els = svg_El.querySelectorAll(".hm_Atlas_TP_Node_Group[data-tp-node]");
	for(let i = 0; i < tp_Grp_Els.length; i++)
	{
		const el = tp_Grp_Els[i];
		const id = el.getAttribute("data-tp-node");
		el.classList.toggle("is_Hover_Focus", id === node_ID);
		el.classList.toggle("is_Hover_Neighbor", id !== node_ID && combined_Neighbors.has(id));
	}

	// Always highlight directly connected Clean Gates (main) edges & 1-way physical arrows in ALL modes
	const main_Edge_Els = svg_El.querySelectorAll(".hm_Atlas_Edge[data-edge-a], .hm_Atlas_Phys_Dir[data-edge-a]");
	for(let i = 0; i < main_Edge_Els.length; i++)
	{
		const el = main_Edge_Els[i];
		const a = el.getAttribute("data-edge-a");
		const b = el.getAttribute("data-edge-b");
		el.classList.toggle("is_Hover_Edge", a === node_ID || b === node_ID);
	}

	// Handle Hidden Connections:
	// - If already in Hidden Connections mode, highlight incident rendered hidden arcs/arrows & dim non-incident ones.
	// - In Clean Gates or any other mode (Teleporter, Airship, Spell/Item TP), dynamically reveal directly connected Hidden Connections arcs + 1-way arrows!
	const hover_Hid_Layer = document.getElementById("hm_Atlas_Hover_Hidden_Layer");
	const hover_Arr_Layer = document.getElementById("hm_Atlas_Hover_Arrows_Layer");
	if(focus_Net_Key === "hidden_shortcuts")
	{
		if(hover_Hid_Layer) { hover_Hid_Layer.innerHTML = ""; }
		if(hover_Arr_Layer) { hover_Arr_Layer.innerHTML = ""; }
		const hid_Els = svg_El.querySelectorAll(".hm_Atlas_Net_Arc[data-edge-a], .hm_Atlas_Dir_Arc_Group[data-edge-a]");
		for(let i = 0; i < hid_Els.length; i++)
		{
			const el = hid_Els[i];
			const a = el.getAttribute("data-edge-a");
			const b = el.getAttribute("data-edge-b");
			el.classList.toggle("is_Hover_Edge", a === node_ID || b === node_ID);
		}
	}
	else
	{
		const hid_Net = (typeof DDO_WORLD_ATLAS_NETWORK_BY_KEY !== "undefined") ? DDO_WORLD_ATLAS_NETWORK_BY_KEY.get("hidden_shortcuts") : null;
		const focus_Net = (focus_Net_Key && typeof DDO_WORLD_ATLAS_NETWORK_BY_KEY !== "undefined") ? DDO_WORLD_ATLAS_NETWORK_BY_KEY.get(focus_Net_Key) : null;
		const focus_Mem_Set = new Set(focus_Net && Array.isArray(focus_Net.members) ? focus_Net.members.map(m => m.id) : []);
		const is_Dark_Hover = Boolean(document.body && document.body.classList.contains("dark_Mode"));
		const arc_HTML = [];
		const arr_HTML = [];
		if(hid_Net && Array.isArray(hid_Net.links))
		{
			const hid_Col = hid_Net.color || "#9333ea";
			for(let i = 0; i < hid_Net.links.length; i++)
			{
				const lk = hid_Net.links[i];
				if(lk.a !== node_ID && lk.b !== node_ID) { continue; }
				if(!visible_Set.has(lk.a) || !visible_Set.has(lk.b)) { continue; }
				const a = DDO_WORLD_ATLAS_NODE_BY_ID.get(lk.a);
				const b = DDO_WORLD_ATLAS_NODE_BY_ID.get(lk.b);
				if(!a || !b) { continue; }
				const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
				const dx = b.x - a.x, dy = b.y - a.y;
				const len = Math.max(1, Math.hypot(dx, dy));
				const curve = Math.min(34, len * 0.12);
				const cx = mx - (dy / len) * curve, cy = my + (dx / len) * curve;
				const d_Attr = "M " + a.x + "," + a.y + " Q " + cx.toFixed(1) + "," + cy.toFixed(1) + " " + b.x + "," + b.y;
				const st_Info = get_World_Atlas_Shortcut_Stroke_Info(lk.mode || "", hid_Col, is_Dark_Hover);
				if(st_Info.needs_Casing)
				{
					arc_HTML.push("<path class = \"hm_Atlas_Net_Arc hm_Atlas_Net_Arc_Casing is_Hover_Edge\" d = \"" + d_Attr + "\"/>");
				}
				arc_HTML.push("<path class = \"hm_Atlas_Net_Arc is_Hover_Edge" + (lk.one_Way ? " is_One_Way" : "") + st_Info.cls + "\" d = \"" + d_Attr + "\" stroke = \"" + st_Info.color + "\"/>");
				if(lk.one_Way)
				{
					const base_RA = (typeof get_World_Atlas_Node_Radius === "function") ? get_World_Atlas_Node_Radius(a) : 13.5;
					const base_RB = (typeof get_World_Atlas_Node_Radius === "function") ? get_World_Atlas_Node_Radius(b) : 13.5;
					const r_A = base_RA + (focus_Mem_Set.has(lk.a) ? 5.5 : 1.0);
					const r_B = base_RB + (focus_Mem_Set.has(lk.b) ? 5.5 : 1.0);
					const arrows = render_World_Atlas_Directional_Arrows_SVG(a, b, cx, cy, r_A, r_B, st_Info.color);
					if(arrows) { arr_HTML.push("<g class = \"hm_Atlas_Dir_Arc_Group is_Hover_Edge\">" + arrows + "</g>"); }
				}
			}
		}
		// On the Airship view, also draw a single clean orange-gold arc between a hovered Airship-connected hub & Guild Airship (muted if crew/amenity is unavailable!)
		if(focus_Net_Key === "airship" && node_ID !== "__Guild_Airship__" && visible_Set.has("__Guild_Airship__") && visible_Set.has(node_ID))
		{
			const ship_Net = (typeof DDO_WORLD_ATLAS_NETWORK_BY_KEY !== "undefined") ? DDO_WORLD_ATLAS_NETWORK_BY_KEY.get("airship") : null;
			const ship_Mem = ship_Net && Array.isArray(ship_Net.members) ? ship_Net.members.find(m => m.id === node_ID) : null;
			const ship_Node = DDO_WORLD_ATLAS_NODE_BY_ID.get("__Guild_Airship__");
			const hub_Node = DDO_WORLD_ATLAS_NODE_BY_ID.get(node_ID);
			if(ship_Mem && ship_Node && hub_Node)
			{
				const eff_H = (typeof get_Active_Travel_Access_Config === "function") ? get_Active_Travel_Access_Config() : (typeof DDO_TRAVEL_ACCESS_DEFAULTS !== "undefined" ? DDO_TRAVEL_ACCESS_DEFAULTS : {});
				const ship_St = (typeof get_World_Atlas_Airship_Member_Status === "function") ? get_World_Atlas_Airship_Member_Status(ship_Mem, eff_H) : { available: Boolean(eff_H.guild_Airship) };
				const is_One_Way = (ship_Mem.role === "board_only" || ship_Mem.role === "dropoff");
				const orig = (ship_Mem.role === "dropoff") ? ship_Node : hub_Node;
				const dest = (ship_Mem.role === "dropoff") ? hub_Node : ship_Node;
				const mx = (orig.x + dest.x) / 2, my = (orig.y + dest.y) / 2;
				const dx = dest.x - orig.x, dy = dest.y - orig.y;
				const len = Math.max(1, Math.hypot(dx, dy));
				const curve = Math.min(48, len * 0.14);
				const cx = mx - (dy / len) * curve, cy = my + (dx / len) * curve;
				const d_Attr = "M " + orig.x + "," + orig.y + " Q " + cx.toFixed(1) + "," + cy.toFixed(1) + " " + dest.x + "," + dest.y;
				const is_Planar_Hov = Boolean(ship_Mem.role === "dropoff" && ship_Mem.req === "planar");
				const ship_Col = ship_St.available
					? (is_Planar_Hov ? (is_Dark_Hover ? "#c084fc" : "#9333ea") : (ship_Mem.role === "board_only" ? (is_Dark_Hover ? "#60a5fa" : "#2563eb") : "#f59e0b"))
					: "#ef4444";
				const dash_S = ship_St.available ? "" : " stroke-dasharray = \"5 4\"";
				arc_HTML.push("<path class = \"hm_Atlas_Net_Arc is_Hover_Edge" + (is_One_Way ? " is_One_Way" : "") + "\" d = \"" + d_Attr + "\" stroke = \"" + ship_Col + "\"" + dash_S + "/>");
				if(is_One_Way)
				{
					const r_O = ((typeof get_World_Atlas_Node_Radius === "function") ? get_World_Atlas_Node_Radius(orig) : 17.5) + 4.5;
					const r_D = ((typeof get_World_Atlas_Node_Radius === "function") ? get_World_Atlas_Node_Radius(dest) : 17.5) + 4.5;
					const arrows = render_World_Atlas_Directional_Arrows_SVG(orig, dest, cx, cy, r_O, r_D, ship_Col);
					if(arrows) { arr_HTML.push("<g class = \"hm_Atlas_Dir_Arc_Group is_Hover_Edge\">" + arrows + "</g>"); }
				}
			}
		}
		if(hover_Hid_Layer) { hover_Hid_Layer.innerHTML = arc_HTML.join(""); }
		if(hover_Arr_Layer) { hover_Arr_Layer.innerHTML = arr_HTML.join(""); }
	}
}

function clear_World_Atlas_Hover_Highlight()
{
	const svg_El = document.getElementById("hm_World_SVG");
	if(!svg_El) { return; }
	svg_El.classList.remove("has_Node_Hover", "has_Edge_Hover");
	const els = svg_El.querySelectorAll(".is_Hover_Focus, .is_Hover_Neighbor, .is_Hover_Edge, .is_Hover_Single_Edge");
	for(let i = 0; i < els.length; i++)
	{
		els[i].classList.remove("is_Hover_Focus", "is_Hover_Neighbor", "is_Hover_Edge", "is_Hover_Single_Edge");
	}
	const hover_Hid_Layer = document.getElementById("hm_Atlas_Hover_Hidden_Layer");
	if(hover_Hid_Layer) { hover_Hid_Layer.innerHTML = ""; }
	const hover_Arr_Layer = document.getElementById("hm_Atlas_Hover_Arrows_Layer");
	if(hover_Arr_Layer) { hover_Arr_Layer.innerHTML = ""; }
}

function show_World_Atlas_Edge_Tooltip(ev, edge_UID, a_ID, b_ID, mode_Kind, is_One_Way, is_Shortcut)
{
	if(!world_Atlas_Line_Hover_Enabled) { return; }
	const svg_El = document.getElementById("hm_World_SVG");
	const tip = document.getElementById("hm_World_Hover_Tooltip");
	if(!svg_El || !tip) { return; }
	clear_World_Atlas_Hover_Highlight();
	const hover_Ov = document.getElementById("hm_Atlas_Hover_Overlay");
	if(hover_Ov) { hover_Ov.innerHTML = ""; }

	svg_El.classList.add("has_Edge_Hover");
	const target_Els = svg_El.querySelectorAll("[data-edge-uid=\"" + edge_UID.replace(/"/g, "") + "\"]");
	for(let i = 0; i < target_Els.length; i++) { target_Els[i].classList.add("is_Hover_Single_Edge"); }
	const node_Els = svg_El.querySelectorAll(".hm_Atlas_Node[data-atlas-id]");
	for(let i = 0; i < node_Els.length; i++)
	{
		const id = node_Els[i].getAttribute("data-atlas-id");
		if(id === a_ID || id === b_ID) { node_Els[i].classList.add("is_Hover_Focus"); }
	}
	const tp_Grp_Els = svg_El.querySelectorAll(".hm_Atlas_TP_Node_Group[data-tp-node]");
	for(let i = 0; i < tp_Grp_Els.length; i++)
	{
		const id = tp_Grp_Els[i].getAttribute("data-tp-node");
		if(id === a_ID || id === b_ID) { tp_Grp_Els[i].classList.add("is_Hover_Focus"); }
	}

	const a_Node = (typeof DDO_WORLD_ATLAS_NODE_BY_ID !== "undefined") ? DDO_WORLD_ATLAS_NODE_BY_ID.get(a_ID) : null;
	const b_Node = (typeof DDO_WORLD_ATLAS_NODE_BY_ID !== "undefined") ? DDO_WORLD_ATLAS_NODE_BY_ID.get(b_ID) : null;
	const a_Name = a_Node ? a_Node.label : a_ID;
	const b_Name = b_Node ? b_Node.label : b_ID;
	const mode_Meta = {
		gate:        { label: "City Gate / Direct Entrance", color: "#475569" },
		road:        { label: "Overland Road / Trail",       color: "#475569" },
		sea:         { label: "Sea Ship / Ferry",            color: "#0093b8" },
		npc_airship: { label: "NPC Airship Passage",         color: "#64748b" },
		planar:      { label: "Magical / Planar Portal",     color: "#9333ea" },
		mist:        { label: "Mists Passage",               color: "#9333ea" },
		teleport:    { label: "Teleport / Portal Shortcut",  color: "#9333ea" }
	};
	const mm = mode_Meta[mode_Kind] || { label: "Connection", color: "#475569" };
	const dir_Glyph = is_One_Way ? " → " : " ↔ ";
	const dir_Pill = is_One_Way
		? " <span class = \"hm_Tip_Pill\" style = \"background:#b91c1c;color:#ffffff;\">1-Way</span>"
		: " <span class = \"hm_Tip_Pill\" style = \"background:#0f766e;color:#ffffff;\">2-Way</span>";
	const sc_Pill = is_Shortcut
		? " <span class = \"hm_Tip_Pill\" style = \"background:#7e22ce;color:#ffffff;\">Shortcut</span>"
		: "";
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + escape_HTML_Attribute(a_Name) + dir_Glyph + escape_HTML_Attribute(b_Name) + "</div>"
		+ "<div class = \"hm_Tip_Row\"><span class = \"hm_Tip_Pill\" style = \"background:" + mm.color + ";color:#ffffff;\">" + escape_HTML_Attribute(mm.label) + "</span>" + dir_Pill + sc_Pill + "</div>";
	tip.style.display = "block";
	move_World_Atlas_Tooltip(ev);
}

function show_World_Atlas_TP_Option_Tooltip(ev, node_ID, opt_Key, is_Group_Mode)
{
	if(ev && typeof ev.stopPropagation === "function") { ev.stopPropagation(); }
	const tip = document.getElementById("hm_World_Hover_Tooltip");
	const st = world_Atlas_Last_Stats_Map.get(node_ID);
	if(!tip || !st) { return; }
	clear_World_Atlas_Hover_Highlight();
	const hover_Ov = document.getElementById("hm_Atlas_Hover_Overlay");
	if(hover_Ov) { hover_Ov.innerHTML = ""; }

	const eff_Access = (typeof get_Active_Travel_Access_Config === "function") ? get_Active_Travel_Access_Config() : (typeof DDO_TRAVEL_ACCESS_DEFAULTS !== "undefined" ? DDO_TRAVEL_ACCESS_DEFAULTS : {});
	const raw_Access = (typeof get_Raw_Travel_Access_Config === "function") ? get_Raw_Travel_Access_Config() : eff_Access;
	const tp_St = (typeof get_World_Atlas_Hub_TP_Status === "function") ? get_World_Atlas_Hub_TP_Status(node_ID, eff_Access, raw_Access, Boolean(is_Group_Mode)) : null;
	const ent = (tp_St && Array.isArray(tp_St.entries)) ? tp_St.entries.find(e => e.key === opt_Key) : null;
	if(!ent) { return; }

	const ico_SVG = (typeof render_World_Atlas_Spell_Item_Icon_SVG === "function")
		? ("<svg viewBox = \"-8 -8 17 17\" width = \"18\" height = \"18\" style = \"vertical-align:-4px;margin-right:5px;\">" + render_World_Atlas_Spell_Item_Icon_SVG(ent.icon, 0, 0, ent.status, 1.05) + "</svg>")
		: "";
	let st_Pill = "";
	let st_Note = "";
	const via_Arr = Array.isArray(ent.via_Labels) ? ent.via_Labels : [];
	if(ent.status === "available")
	{
		st_Pill = " <span class = \"hm_Tip_Pill\" style = \"background:#7c3aed;color:#ffffff;\">Available ✓</span>";
		if(via_Arr.length > 0)
		{
			st_Note = "<div class = \"hm_Tip_Row\" style = \"color:#c4b5fd;\">✓ Active via: <strong>" + escape_HTML_Attribute(via_Arr.join(", ")) + "</strong></div>";
		}
	}
	else if(ent.status === "level_locked")
	{
		const cur_Lvl = (eff_Access._meta && eff_Access._meta.effective_Level) ? eff_Access._meta.effective_Level : 1;
		st_Pill = " <span class = \"hm_Tip_Pill\" style = \"background:#d97706;color:#ffffff;\">Unavailable (L" + ent.min_Lvl + "+)</span>";
		st_Note = via_Arr.length > 0
			? ("<div class = \"hm_Tip_Row\" style = \"color:#fde68a;\">⏳ Enabled via " + escape_HTML_Attribute(via_Arr.join(", ")) + " (currently Level " + cur_Lvl + ").</div>")
			: ("<div class = \"hm_Tip_Row\" style = \"color:#fde68a;\">⏳ Enabled, but requires Level " + ent.min_Lvl + "+ (currently Level " + cur_Lvl + ").</div>");
	}
	else
	{
		st_Pill = " <span class = \"hm_Tip_Pill\" style = \"background:#dc2626;color:#ffffff;\">Unavailable ⊘</span>";
		st_Note = "<div class = \"hm_Tip_Row\" style = \"color:#fca5a5;\">⊘ Currently disabled or unowned in Travel Access settings.</div>";
	}
	const title_Txt = is_Group_Mode ? (ent.label + " (Group)") : ent.label;
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + ico_SVG + escape_HTML_Attribute(title_Txt) + st_Pill + "</div>"
		+ "<div class = \"hm_Tip_Sub\">Destination: <strong>" + escape_HTML_Attribute(st.node.label) + "</strong></div>"
		+ (ent.dest_Note ? ("<div class = \"hm_Tip_Row\">📍 " + escape_HTML_Attribute(ent.dest_Note) + "</div>") : "")
		+ (ent.detail ? ("<div class = \"hm_Tip_Row\" style = \"opacity:0.9;\">" + escape_HTML_Attribute(ent.detail) + "</div>") : "")
		+ st_Note;
	tip.style.display = "block";
	move_World_Atlas_Tooltip(ev);
}

function show_World_Atlas_Node_Tooltip(ev, node_ID)
{
	const tip = document.getElementById("hm_World_Hover_Tooltip");
	const st = world_Atlas_Last_Stats_Map.get(node_ID);
	if(!tip || !st) { return; }
	apply_World_Atlas_Hover_Highlight(node_ID);

	const transit_HTML = st.is_Current
		? "<div class = \"hm_Tip_Row\">📍 <strong>You are currently here</strong></div>"
		: (st.transit
			? ("<div class = \"hm_Tip_Row\"><strong>Transit:</strong> " + st.transit.minutes.toFixed(2) + "m (" + st.transit.loads + " load" + (st.transit.loads === 1 ? "" : "s") + ") — " + escape_HTML_Attribute(st.transit.route) + "</div>")
			: "");

	const top_HTML = st.incomplete_Quests.length > 0
		? ("<div class = \"hm_Tip_Row\"><strong>Top W/T Quests:</strong><br>"
			+ st.incomplete_Quests.slice(0, 4).map(q =>
				"• " + escape_HTML_Attribute(q.name) + " (L" + q.level + ", W/T <strong>" + q.wt.toFixed(2) + "</strong>"
				+ (q.cd_Short ? (" · " + escape_HTML_Attribute(q.cd_Short)) : "")
				+ (q.is_Extreme ? " ⚠️" : "") + ")"
			).join("<br>") + "</div>")
		: "<div class = \"hm_Tip_Sub\">No incomplete quests matching current filters.</div>";

	const lfm_HTML = st.lfm_List.length > 0
		? ("<div class = \"hm_Tip_Row\" style = \"color:#d8b4fe;\"><strong>🟣 Live LFMs (" + st.lfm_List.length + "):</strong> "
			+ st.lfm_List.slice(0, 3).map(l => escape_HTML_Attribute(l.name) + " " + escape_HTML_Attribute(l.diff) + " (" + l.members + "/" + l.max + ")").join(" · ") + "</div>")
		: "";

	const wl_HTML = st.wishlist_Items.length > 0
		? ("<div class = \"hm_Tip_Row\" style = \"color:#fde047;\"><strong>★ Wishlist (" + st.wishlist_Items.length + "):</strong> " + escape_HTML_Attribute(st.wishlist_Items.slice(0, 4).join(", ")) + "</div>")
		: "";

	const pass_HTML = Array.isArray(st.route_Pass_List) && st.route_Pass_List.length > 0
		? ("<div class = \"hm_Tip_Row\" style = \"color:#93c5fd;\"><strong>🧭 Planned Passes (" + st.route_Pass_List.length + "):</strong><br>"
			+ st.route_Pass_List.map(rp =>
				"• Pass #" + rp.pass_Num + " (L" + rp.level_Start + (rp.level_End > rp.level_Start ? ("–" + rp.level_End) : "") + ", " + rp.quests.length + "q)"
				+ (rp.services && rp.services.length > 0 ? (" [" + rp.services.map(s => s.service_Kind).join(", ") + "]") : "")
				+ (rp.exit_Next_Hub ? (" → " + escape_HTML_Attribute(rp.exit_Next_Hub)) : "")
			).join("<br>") + "</div>")
		: "";

	const eff_Access = (typeof get_Active_Travel_Access_Config === "function") ? get_Active_Travel_Access_Config() : (typeof DDO_TRAVEL_ACCESS_DEFAULTS !== "undefined" ? DDO_TRAVEL_ACCESS_DEFAULTS : {});
	const raw_Access = (typeof get_Raw_Travel_Access_Config === "function") ? get_Raw_Travel_Access_Config() : eff_Access;
	const active_Net_Key = hover_World_Atlas_Network_Key || active_World_Atlas_Network_Key;
	const tp_St = (typeof get_World_Atlas_Hub_TP_Status === "function") ? get_World_Atlas_Hub_TP_Status(node_ID, eff_Access, raw_Access, active_Net_Key === "group_tp") : null;

	// Render active floating Spell / Item Teleport Icon Pill directly over the hovered node on the World Atlas SVG!
	const hover_Ov = document.getElementById("hm_Atlas_Hover_Overlay");
	if(hover_Ov)
	{
		if(tp_St && st.node && typeof render_World_Atlas_Spell_Item_Icon_SVG === "function")
		{
			const r_Node = (typeof get_World_Atlas_Node_Radius === "function") ? get_World_Atlas_Node_Radius(st.node) : 13.5;
			const pill_Lbl = tp_St.primary.short
				+ (tp_St.status === "level_locked" ? (" (L" + tp_St.primary.min_Lvl + "+)") : (tp_St.status === "unowned" ? " (Locked)" : ""));
			const pw = Math.max(66, 26 + pill_Lbl.length * 5.6);
			const ph = 20;
			const vb = (typeof DDO_WORLD_ATLAS_VIEWBOX !== "undefined") ? DDO_WORLD_ATLAS_VIEWBOX : { width: 1600, height: 896 };
			const px = Math.max(pw / 2 + 8, Math.min(vb.width - pw / 2 - 8, st.node.x));
			const py = (st.node.y - r_Node - 17 < 20) ? (st.node.y + r_Node + 42) : (st.node.y - r_Node - 18);
			const st_Cls = tp_St.status === "available" ? "is_Owned" : (tp_St.status === "level_locked" ? "is_Lvl_Locked" : "is_Unowned");
			hover_Ov.innerHTML = "<g class = \"hm_Atlas_Hover_TP_Pill " + st_Cls + "\">"
				+ "<rect x = \"" + (px - pw / 2).toFixed(1) + "\" y = \"" + (py - ph / 2).toFixed(1) + "\" width = \"" + pw.toFixed(1) + "\" height = \"" + ph + "\" rx = \"10\"/>"
				+ render_World_Atlas_Spell_Item_Icon_SVG(tp_St.primary.icon, px - pw / 2 + 11.5, py, tp_St.status, 1.05)
				+ "<text x = \"" + (px - pw / 2 + 21.5).toFixed(1) + "\" y = \"" + (py + 3.4).toFixed(1) + "\">" + escape_HTML_Attribute(pill_Lbl) + "</text>"
				+ "</g>";
		}
		else
		{
			hover_Ov.innerHTML = "";
		}
	}

	const tp_HTML = tp_St
		? (function()
		{
			const ico_SVG = (typeof render_World_Atlas_Spell_Item_Icon_SVG === "function")
				? ("<svg viewBox = \"-8 -8 17 17\" width = \"16\" height = \"16\" style = \"vertical-align:-3px;margin-right:4px;\">" + render_World_Atlas_Spell_Item_Icon_SVG(tp_St.primary.icon, 0, 0, tp_St.status, 1.0) + "</svg>")
				: "";
			if(tp_St.status === "available")
			{
				const names = tp_St.available.map(s => escape_HTML_Attribute(s.label) + (Array.isArray(s.via_Labels) && s.via_Labels.length > 0 ? (" (" + escape_HTML_Attribute(s.via_Labels.join(", ")) + ")") : "")).join(", ");
				return "<div class = \"hm_Tip_Row\" style = \"color:#bae6fd;\">" + ico_SVG + "<strong>Direct Teleport ✓:</strong> " + names + "</div>";
			}
			if(tp_St.status === "level_locked")
			{
				const names = tp_St.level_Locked.map(s => escape_HTML_Attribute(s.label) + (Array.isArray(s.via_Labels) && s.via_Labels.length > 0 ? (" (" + escape_HTML_Attribute(s.via_Labels.join(", ")) + ")") : (" (L" + s.min_Lvl + "+)"))).join(", ");
				return "<div class = \"hm_Tip_Row\" style = \"color:#fde68a;\">" + ico_SVG + "<strong>Teleport Level-Locked ⏳:</strong> " + names + "</div>";
			}
			const names = tp_St.unowned.map(s => escape_HTML_Attribute(s.label)).join(" / ");
			return "<div class = \"hm_Tip_Row\" style = \"color:#fca5a5;\">" + ico_SVG + "<strong>Teleport Unowned / Disabled 🔒:</strong> " + names + "</div>";
		})()
		: "";

	const hub_Nets = (typeof DDO_WORLD_ATLAS_HUB_NETWORKS !== "undefined") ? (DDO_WORLD_ATLAS_HUB_NETWORKS.get(node_ID) || []) : [];
	const nets_HTML = hub_Nets.length > 0
		? ("<div class = \"hm_Tip_Row\"><strong>Transport Networks:</strong><br>"
			+ hub_Nets.map(hn =>
			{
				let avail_Tag = "";
				if((hn.key === "airship" || (hn.key === "teleporter" && hn.req === "airship_tp")) && typeof get_World_Atlas_Airship_Member_Status === "function")
				{
					const a_St = get_World_Atlas_Airship_Member_Status(hn, eff_Access);
					avail_Tag = a_St.available
						? (" <span style = \"color:#86efac;font-weight:700;\">[✓ " + escape_HTML_Attribute(a_St.via) + "]</span>")
						: (" <span style = \"color:#fca5a5;font-weight:700;\">[⊘ " + escape_HTML_Attribute(a_St.missing_Reason) + "]</span>");
				}
				return "<span style = \"display:inline-block;width:7px;height:7px;border-radius:50%;background:" + hn.color + ";margin-right:4px;\"></span>"
					+ "<strong>" + escape_HTML_Attribute(hn.short) + "</strong>"
					+ (hn.role === "outbound"
						? " <span style = \"color:#d8b4fe;font-weight:700;\">[1-Way Outbound]</span>"
						: (hn.role === "dropoff"
							? " <span style = \"color:#fdba74;font-weight:700;\">[1-Way Drop-Off]</span>"
							: (hn.one_Way
								? " <span style = \"color:#fca5a5;font-weight:700;\">[1-Way · No Return]</span>"
								: (hn.role === "board_only" ? " <span style = \"color:#fdba74;font-weight:700;\">[Board Only]</span>" : ""))))
					+ avail_Tag
					+ (hn.note ? (" — " + escape_HTML_Attribute(hn.note)) : "");
			}).join("<br>") + "</div>")
		: "";

	const map_Pill = st.has_Detailed_Map
		? " <span class = \"hm_Tip_Pill is_Rec\">3D Street Map ✓</span>"
		: (st.has_NavGrid_Ready ? " <span class = \"hm_Tip_Pill\" style = \"background:#0c4a6e;color:#bae6fd;\">Terrain Grid Ready</span>" : "");
	const is_Cond = (st.node.node_Type === "condensed");
	const sub_Cnt = Number(st.node.sub_Count || (Array.isArray(st.node.sub_Zones) ? st.node.sub_Zones.length : 1));
	const n_Type_Lbl = st.node.node_Type === "wilderness" ? "Wilderness"
		: (is_Cond ? ("Condensed ×" + sub_Cnt)
		: (st.node.node_Type === "airship" ? "Guild Airship" : "Public Hub"));
	const n_Type_Col = st.node.node_Type === "wilderness" ? "#22c55e"
		: (is_Cond ? "#0d9488"
		: (st.node.node_Type === "airship" ? "#f59e0b" : "#3b82f6"));
	const dist_Txt = (typeof st.node.bfs_Raw_Depth === "number")
		? (st.node.bfs_Raw_Depth === 0 ? "Source Hub" : (st.node.bfs_Raw_Depth + " hop" + (st.node.bfs_Raw_Depth === 1 ? "" : "s") + " from " + st.node.bfs_Source + (st.node.plane_Bumped ? " (+1 plane/continent)" : "")))
		: "";
	const sub_Zones_HTML = (is_Cond && Array.isArray(st.node.sub_Zones) && st.node.sub_Zones.length > 1)
		? ("<div class = \"hm_Tip_Row\" style = \"color:#99f6e4;\"><strong>Condensed Zones (" + st.node.sub_Zones.length + "):</strong> " + escape_HTML_Attribute(st.node.sub_Zones.join(" · ")) + "</div>")
		: "";
	const type_Pill = " <span class = \"hm_Tip_Pill\" style = \"background:" + n_Type_Col + ";color:#ffffff;\">" + n_Type_Lbl + "</span>";
	const max_CD_Txt = st.max_Combat_Diff >= 4 ? (" · Peak Diff: " + st.max_Combat_Diff + "/5") : "";
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + escape_HTML_Attribute(st.node.label) + type_Pill + map_Pill + "</div>"
		+ (dist_Txt ? ("<div class = \"hm_Tip_Sub\" style = \"opacity:0.9;\">" + escape_HTML_Attribute(dist_Txt) + "</div>") : "")
		+ sub_Zones_HTML
		+ "<div class = \"hm_Tip_Sub\">" + st.qualifying_Count + " high-W/T · " + st.incomplete_Quests.length + " incomplete / " + st.total_Quests + " total" + max_CD_Txt + (st.extreme_Count > 0 ? (" · " + st.extreme_Count + " ⚠️ Extreme") : "") + "</div>"
		+ transit_HTML
		+ tp_HTML
		+ nets_HTML
		+ pass_HTML
		+ top_HTML
		+ lfm_HTML
		+ wl_HTML
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:4px; opacity:0.85;\">" + (st.has_Detailed_Map ? ("Click to open " + escape_HTML_Attribute(st.default_Map_ID || st.node.id) + " 3D Map →") : "Click to set Current Hub or filter table") + "</div>";
	tip.style.display = "block";
	move_World_Atlas_Tooltip(ev);
}

let _wa_Tip_Rect = null;
let _wa_Tip_W = 280;
let _wa_Tip_H = 140;
let _wa_Tip_Raf = 0;
let _wa_Tip_X = 0;
let _wa_Tip_Y = 0;

function move_World_Atlas_Tooltip(ev)
{
	const tip = document.getElementById("hm_World_Hover_Tooltip");
	const vp = document.getElementById("hm_World_Viewport");
	if(!tip || !vp || tip.style.display === "none") { return; }
	const is_Enter = (ev && ev.type !== "mousemove");
	if(is_Enter || !_wa_Tip_Rect)
	{
		_wa_Tip_Rect = vp.getBoundingClientRect();
		_wa_Tip_W = tip.offsetWidth || 280;
		_wa_Tip_H = tip.offsetHeight || 140;
		let x = ev.clientX - _wa_Tip_Rect.left + 14;
		let y = ev.clientY - _wa_Tip_Rect.top + 14;
		if(x + _wa_Tip_W > _wa_Tip_Rect.width - 8) { x = Math.max(8, ev.clientX - _wa_Tip_Rect.left - _wa_Tip_W - 14); }
		if(y + _wa_Tip_H > _wa_Tip_Rect.height - 8) { y = Math.max(8, ev.clientY - _wa_Tip_Rect.top - _wa_Tip_H - 14); }
		tip.style.left = Math.round(x) + "px";
		tip.style.top = Math.round(y) + "px";
		return;
	}
	_wa_Tip_X = ev.clientX;
	_wa_Tip_Y = ev.clientY;
	if(!_wa_Tip_Raf)
	{
		_wa_Tip_Raf = requestAnimationFrame(function()
		{
			_wa_Tip_Raf = 0;
			if(!tip || tip.style.display === "none" || !_wa_Tip_Rect) { return; }
			let x = _wa_Tip_X - _wa_Tip_Rect.left + 14;
			let y = _wa_Tip_Y - _wa_Tip_Rect.top + 14;
			if(x + _wa_Tip_W > _wa_Tip_Rect.width - 8) { x = Math.max(8, _wa_Tip_X - _wa_Tip_Rect.left - _wa_Tip_W - 14); }
			if(y + _wa_Tip_H > _wa_Tip_Rect.height - 8) { y = Math.max(8, _wa_Tip_Y - _wa_Tip_Rect.top - _wa_Tip_H - 14); }
			tip.style.left = Math.round(x) + "px";
			tip.style.top = Math.round(y) + "px";
		});
	}
}

function hide_World_Atlas_Tooltip()
{
	const tip = document.getElementById("hm_World_Hover_Tooltip");
	if(tip) { tip.style.display = "none"; }
	_wa_Tip_Rect = null;
	const hover_Ov = document.getElementById("hm_Atlas_Hover_Overlay");
	if(hover_Ov) { hover_Ov.innerHTML = ""; }
	clear_World_Atlas_Hover_Highlight();
}

