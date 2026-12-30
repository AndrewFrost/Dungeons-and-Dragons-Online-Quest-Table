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
	// Precompute segment metadata per leg
	const leg_Segs = resampled.map(pts =>
	{
		const segs = [];
		for(let i = 0; i < pts.length - 1; i++)
		{
			const a = pts[i], b = pts[i + 1];
			const dx = b.u - a.u, dy = b.v - a.v;
			const len = Math.hypot(dx, dy);
			if(len > 0.5)
			{
				segs.push({ ax: a.u, ay: a.v, bx: b.u, by: b.v, dx: dx, dy: dy, len: len, ux: dx / len, uy: dy / len });
			}
		}
		return segs;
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
				const segs_J = leg_Segs[lj];
				for(let s = 0; s < segs_J.length; s++)
				{
					const sg = segs_J[s];
					// Quick bbox reject (margin 9px)
					if(px < Math.min(sg.ax, sg.bx) - 9 || px > Math.max(sg.ax, sg.bx) + 9 || py < Math.min(sg.ay, sg.by) - 9 || py > Math.max(sg.ay, sg.by) + 9) { continue; }
					const t_Proj = Math.max(0, Math.min(1, ((px - sg.ax) * sg.dx + (py - sg.ay) * sg.dy) / (sg.len * sg.len)));
					const qx = sg.ax + sg.dx * t_Proj;
					const qy = sg.ay + sg.dy * t_Proj;
					const d_PQ = Math.hypot(px - qx, py - qy);
					if(d_PQ > 7.5) { continue; }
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

function set_Hub_Map_Route_Focus(leg_Indices)
{
	const svg = document.getElementById("hm_Overlay_SVG");
	if(!svg) { return; }
	const want = new Set((Array.isArray(leg_Indices) ? leg_Indices : []).map(n => Number(n)));
	const groups = svg.querySelectorAll(".hm_Route_Leg_Group");
	if(want.size === 0 || groups.length === 0)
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
}

function clear_Hub_Map_Route_Focus()
{
	const svg = document.getElementById("hm_Overlay_SVG");
	if(!svg) { return; }
	svg.classList.remove("has_Route_Focus");
	svg.querySelectorAll(".hm_Route_Leg_Group.is_Route_Highlighted").forEach(g => g.classList.remove("is_Route_Highlighted"));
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

function sync_Hub_Map_Anchor_Triangles_For_Zoom(svg, zoom_Scale)
{
	// Keeps head & tail triangles glued directly onto origin/destination node rims across every zoom level (1x..6x)!
	if(!svg) { return; }
	const sf = compute_Hub_Map_Scale_Factors(zoom_Scale);
	const groups = svg.querySelectorAll(".hm_Route_Leg_Group");
	groups.forEach(g =>
	{
		const line = g.querySelector(".hm_Route_Line");
		const tris = g.querySelectorAll(".is_Anchor_Triangle[data-anchor-role]");
		if(!line || tris.length === 0) { return; }
		const pts_Attr = line.getAttribute("points") || "";
		const pts = pts_Attr.trim().split(/\s+/).map(tok =>
		{
			const ab = tok.split(",");
			return ab.length === 2 ? { u: parseFloat(ab[0]), v: parseFloat(ab[1]) } : null;
		}).filter(p => p && Number.isFinite(p.u) && Number.isFinite(p.v));
		if(pts.length < 2) { return; }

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
		if(total_Len < 16 * sf.map_Base || segs.length === 0) { return; }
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
		if(ev.target && ev.target.closest && ev.target.closest(".hm_Zoom_Controls")) { return; }
		world_Atlas_Zoom_State.dragging = true;
		world_Atlas_Zoom_State.moved = false;
		world_Atlas_Zoom_State.start_X = ev.clientX;
		world_Atlas_Zoom_State.start_Y = ev.clientY;
		world_Atlas_Zoom_State.orig_VX = world_Atlas_Zoom_State.vx;
		world_Atlas_Zoom_State.orig_VY = world_Atlas_Zoom_State.vy;
		vp.classList.add("is_Panning");
	});

	window.addEventListener("mousemove", function(ev)
	{
		if(!world_Atlas_Zoom_State.dragging) { return; }
		const dx = ev.clientX - world_Atlas_Zoom_State.start_X;
		const dy = ev.clientY - world_Atlas_Zoom_State.start_Y;
		if(Math.hypot(dx, dy) > 4) { world_Atlas_Zoom_State.moved = true; }
		const svg = document.getElementById("hm_World_SVG");
		const vb = (typeof DDO_WORLD_ATLAS_VIEWBOX !== "undefined") ? DDO_WORLD_ATLAS_VIEWBOX : { width: 1480, height: 780 };
		const box = get_SVG_Rendered_Content_Box(svg, vb.width, vb.height);
		world_Atlas_Zoom_State.vx = world_Atlas_Zoom_State.orig_VX - (dx / box.width) * (vb.width / world_Atlas_Zoom_State.scale);
		world_Atlas_Zoom_State.vy = world_Atlas_Zoom_State.orig_VY - (dy / box.height) * (vb.height / world_Atlas_Zoom_State.scale);
		apply_World_Atlas_Zoom_Transform();
	});

	window.addEventListener("mouseup", function()
	{
		if(!world_Atlas_Zoom_State.dragging) { return; }
		world_Atlas_Zoom_State.dragging = false;
		const vp_El = document.getElementById("hm_World_Viewport");
		if(vp_El) { vp_El.classList.remove("is_Panning"); }
		if(world_Atlas_Zoom_State.moved) { setTimeout(() => { world_Atlas_Zoom_State.moved = false; }, 40); }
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
		if(ev.target && ev.target.closest && ev.target.closest(".qm_Optionals_Overlay")) { return; }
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
		if(ev.target && ev.target.closest && (ev.target.closest(".hm_Zoom_Controls") || ev.target.closest(".hm_Floating_Back_Btn") || ev.target.closest(".qm_Optionals_Overlay"))) { return; }
		hub_Map_Zoom_State.dragging = true;
		hub_Map_Zoom_State.moved = false;
		hub_Map_Zoom_State.start_X = ev.clientX;
		hub_Map_Zoom_State.start_Y = ev.clientY;
		hub_Map_Zoom_State.orig_VX = hub_Map_Zoom_State.vx;
		hub_Map_Zoom_State.orig_VY = hub_Map_Zoom_State.vy;
		vp.classList.add("is_Panning");
	});

	window.addEventListener("mousemove", function(ev)
	{
		if(!hub_Map_Zoom_State.dragging) { return; }
		const dx = ev.clientX - hub_Map_Zoom_State.start_X;
		const dy = ev.clientY - hub_Map_Zoom_State.start_Y;
		if(Math.hypot(dx, dy) > 4) { hub_Map_Zoom_State.moved = true; }
		const dim = get_Active_Map_Stage_Dimensions();
		const svg = document.getElementById("hm_Overlay_SVG");
		const map_W = dim ? dim.width : 810;
		const map_H = dim ? dim.height : 695;
		const box = get_SVG_Rendered_Content_Box(svg, map_W, map_H);
		hub_Map_Zoom_State.vx = hub_Map_Zoom_State.orig_VX - (dx / box.width) * (map_W / hub_Map_Zoom_State.scale);
		hub_Map_Zoom_State.vy = hub_Map_Zoom_State.orig_VY - (dy / box.height) * (map_H / hub_Map_Zoom_State.scale);
		apply_Hub_Map_Zoom_Transform();
	});

	vp.addEventListener("contextmenu", function(ev)
	{
		if(active_Hub_Map_View_Layer !== "hub") { return; }
		if(ev.target && ev.target.closest && (ev.target.closest(".hm_Quest_Pin") || ev.target.closest(".hm_Portal_Pin"))) { return; }
		open_Hub_Map_Portal_Context_Menu(ev, "");
	});

	window.addEventListener("mousedown", function(ev)
	{
		const ctx = document.getElementById("hm_Context_Menu");
		if(ctx && ctx.style.display !== "none" && (!ev.target || !ctx.contains(ev.target)))
		{
			close_Hub_Map_Context_Menu();
		}
	});

	window.addEventListener("keydown", function(ev)
	{
		if(ev.key === "Escape") { close_Hub_Map_Context_Menu(); }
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
	const sf = compute_Hub_Map_Scale_Factors(s, dim.hub_Data);
	svg.style.setProperty("--hm-pin-scale", sf.pin_Scale.toFixed(3));
	svg.style.setProperty("--hm-line-scale", sf.line_Scale.toFixed(3));
	if(!dim.is_Quest) { sync_Hub_Map_Anchor_Triangles_For_Zoom(svg, s); }
	const center_VX = (map_W - view_W) / 2;
	const center_VY = (map_H - view_H) / 2;
	const is_Panned = (s <= 1.001) && (Math.abs(hub_Map_Zoom_State.vx - center_VX) > 2 || Math.abs(hub_Map_Zoom_State.vy - center_VY) > 2);
	if(btn) { btn.textContent = Math.round(s * 100) + "%" + (is_Panned ? " ⌖" : ""); }
}

function adjust_Hub_Map_Zoom(factor, pivot_X = null, pivot_Y = null)
{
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
let hub_Map_Pin_Filters = {
	show_Done: true,
	show_Skip_Life: false,
	show_Low_Skip: true,
	show_Quest_Givers: true,
	route_Chain_Turnins: true,
	quest_Pickup_Mode: "skip",
	show_Gates: true,
	show_Transits: true,
	show_Taverns: true,
	show_Bank_Auction: true,
	show_Shops: true,
	show_Collectors: true,
	show_Crafting: true,
	show_Patrons_NPCs: true
};

const HUB_MAP_PIN_FILTER_CB_MAP = {
	show_Done: "hm_Pin_Show_Done_Cb",
	show_Skip_Life: "hm_Pin_Show_Skip_Life_Cb",
	show_Low_Skip: "hm_Pin_Show_Low_Skip_Cb",
	show_Quest_Givers: "hm_Pin_Show_Quest_Givers_Cb",
	route_Chain_Turnins: "hm_Route_Chain_Turnins_Cb",
	show_Gates: "hm_Pin_Show_Gates_Cb",
	show_Transits: "hm_Pin_Show_Transits_Cb",
	show_Taverns: "hm_Pin_Show_Taverns_Cb",
	show_Bank_Auction: "hm_Pin_Show_Bank_Auction_Cb",
	show_Shops: "hm_Pin_Show_Shops_Cb",
	show_Collectors: "hm_Pin_Show_Collectors_Cb",
	show_Crafting: "hm_Pin_Show_Crafting_Cb",
	show_Patrons_NPCs: "hm_Pin_Show_Patrons_NPCs_Cb"
};

function get_Hub_Map_Pin_Filters_For_Save()
{
	return Object.assign({}, hub_Map_Pin_Filters);
}

function restore_Hub_Map_Pin_Filters_From_Save(saved)
{
	if(!saved || typeof saved !== "object") { return; }
	for(const k of Object.keys(HUB_MAP_PIN_FILTER_CB_MAP))
	{
		if(saved[k] !== undefined) { hub_Map_Pin_Filters[k] = Boolean(saved[k]); }
	}
	if(typeof saved.quest_Pickup_Mode === "string" && ["skip", "required_only", "solo"].includes(saved.quest_Pickup_Mode))
	{
		hub_Map_Pin_Filters.quest_Pickup_Mode = saved.quest_Pickup_Mode;
	}
	sync_Hub_Map_Pin_Filter_UI();
}

function sync_Hub_Map_Pin_Filter_UI()
{
	let hidden_Count = 0;
	const group_Keys = ["show_Done", "show_Low_Skip", "show_Quest_Givers", "show_Gates", "show_Transits", "show_Taverns", "show_Bank_Auction", "show_Shops", "show_Collectors", "show_Crafting", "show_Patrons_NPCs"];
	for(const k of Object.keys(HUB_MAP_PIN_FILTER_CB_MAP))
	{
		const el = document.getElementById(HUB_MAP_PIN_FILTER_CB_MAP[k]);
		if(el) { el.checked = Boolean(hub_Map_Pin_Filters[k]); }
	}
	const qpm_Sel = document.getElementById("hm_Quest_Pickup_Mode_Select");
	if(qpm_Sel) { qpm_Sel.value = hub_Map_Pin_Filters.quest_Pickup_Mode || "skip"; }
	for(let i = 0; i < group_Keys.length; i++)
	{
		if(!hub_Map_Pin_Filters[group_Keys[i]]) { hidden_Count++; }
	}
	const tr_Cb = document.getElementById("hm_Pin_Show_Trainers_Cb");
	const tr_Visible = hub_Map_Trainer_Plan.filter_Mode !== "hide";
	if(tr_Cb) { tr_Cb.checked = tr_Visible; }
	if(!tr_Visible) { hidden_Count++; }
	const btn = document.getElementById("hm_Pin_Filters_Btn");
	if(btn)
	{
		btn.textContent = hidden_Count > 0
			? ("📌 Pins & Filters (" + hidden_Count + " hidden) ▾")
			: "📌 Pins & Filters ▾";
		btn.classList.toggle("vm_Quick_Btn_Active", hub_Map_Pin_Filters_Bar_Open || hidden_Count > 0);
	}
}

function toggle_Hub_Map_Pin_Filters_Bar(force_State)
{
	hub_Map_Pin_Filters_Bar_Open = (typeof force_State === "boolean") ? force_State : !hub_Map_Pin_Filters_Bar_Open;
	const bar = document.getElementById("hm_Pin_Filters_Bar");
	if(bar) { bar.style.display = hub_Map_Pin_Filters_Bar_Open ? "flex" : "none"; }
	sync_Hub_Map_Pin_Filter_UI();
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

function on_Hub_Map_Pin_Trainers_Quick_Changed()
{
	const el = document.getElementById("hm_Pin_Show_Trainers_Cb");
	if(!el) { return; }
	if(!el.checked)
	{
		hub_Map_Trainer_Plan.filter_Mode = "hide";
	}
	else if(hub_Map_Trainer_Plan.filter_Mode === "hide")
	{
		hub_Map_Trainer_Plan.filter_Mode = (hub_Map_Trainer_Plan.planned_Classes && hub_Map_Trainer_Plan.planned_Classes.length > 0) ? "plan" : "all";
	}
	sync_Hub_Map_Pin_Filter_UI();
	render_Hub_Map_Tab();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function apply_Hub_Map_Pin_Filter_Preset(preset)
{
	if(preset === "clean")
	{
		hub_Map_Pin_Filters.show_Done = true;
		hub_Map_Pin_Filters.show_Skip_Life = false;
		hub_Map_Pin_Filters.show_Low_Skip = true;
		hub_Map_Pin_Filters.show_Quest_Givers = false;
		hub_Map_Pin_Filters.show_Gates = true;
		hub_Map_Pin_Filters.show_Transits = true;
		hub_Map_Pin_Filters.show_Taverns = false;
		hub_Map_Pin_Filters.show_Bank_Auction = false;
		hub_Map_Pin_Filters.show_Shops = false;
		hub_Map_Pin_Filters.show_Collectors = false;
		hub_Map_Pin_Filters.show_Crafting = false;
		hub_Map_Pin_Filters.show_Patrons_NPCs = false;
		hub_Map_Trainer_Plan.filter_Mode = "hide";
	}
	else
	{
		hub_Map_Pin_Filters.show_Done = true;
		hub_Map_Pin_Filters.show_Skip_Life = false;
		hub_Map_Pin_Filters.show_Low_Skip = true;
		hub_Map_Pin_Filters.show_Quest_Givers = true;
		hub_Map_Pin_Filters.show_Gates = true;
		hub_Map_Pin_Filters.show_Transits = true;
		hub_Map_Pin_Filters.show_Taverns = true;
		hub_Map_Pin_Filters.show_Bank_Auction = true;
		hub_Map_Pin_Filters.show_Shops = true;
		hub_Map_Pin_Filters.show_Collectors = true;
		hub_Map_Pin_Filters.show_Crafting = true;
		hub_Map_Pin_Filters.show_Patrons_NPCs = true;
		if(hub_Map_Trainer_Plan.filter_Mode === "hide")
		{
			hub_Map_Trainer_Plan.filter_Mode = (hub_Map_Trainer_Plan.planned_Classes && hub_Map_Trainer_Plan.planned_Classes.length > 0) ? "plan" : "all";
		}
	}
	sync_Hub_Map_Pin_Filter_UI();
	render_Hub_Map_Tab();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function should_Show_Hub_POI_Category(category)
{
	const cat = String(category || "").toLowerCase();
	if(cat.includes("trainer")) { return hub_Map_Trainer_Plan.filter_Mode !== "hide"; }
	if(cat.includes("tavern")) { return hub_Map_Pin_Filters.show_Taverns !== false; }
	if(cat.includes("bank") || cat.includes("auction") || cat.includes("mail")) { return hub_Map_Pin_Filters.show_Bank_Auction !== false; }
	if(cat.includes("event") || cat.includes("reward") || cat.includes("patron")) { return hub_Map_Pin_Filters.show_Patrons_NPCs !== false; }
	if(cat.includes("shop") || cat.includes("vendor") || cat.includes("pawn") || cat.includes("hireling")) { return hub_Map_Pin_Filters.show_Shops !== false; }
	if(cat.includes("collector") || cat.includes("trader")) { return hub_Map_Pin_Filters.show_Collectors !== false; }
	if(cat.includes("craft") || cat.includes("shrine") || cat.includes("altar") || cat.includes("forge")) { return hub_Map_Pin_Filters.show_Crafting !== false; }
	return hub_Map_Pin_Filters.show_Patrons_NPCs !== false;
}

function resolve_Target_Map_For_Node(raw_Key_Or_Name)
{
	if(!raw_Key_Or_Name || typeof DDO_HUB_MAP_DATA === "undefined") { return null; }
	const raw = String(raw_Key_Or_Name).trim();
	if(!raw || raw.startsWith("__")) { return null; }
	if(DDO_HUB_MAP_DATA[raw]) { return { map_Key: raw, label: DDO_HUB_MAP_DATA[raw].label || raw }; }
	const norm = raw.toLowerCase().replace(/^the\s+/, "").trim();
	const keys = Object.keys(DDO_HUB_MAP_DATA);
	for(let i = 0; i < keys.length; i++)
	{
		const k = keys[i];
		const h = DDO_HUB_MAP_DATA[k];
		const kn = k.toLowerCase().replace(/^the\s+/, "").trim();
		const ln = String(h && h.label || "").toLowerCase().replace(/^the\s+/, "").trim();
		if(kn === norm || ln === norm)
		{
			return { map_Key: k, label: (h && h.label) || k };
		}
	}
	if(norm === "korthos village" && DDO_HUB_MAP_DATA["Korthos"])
	{
		return { map_Key: "Korthos", label: DDO_HUB_MAP_DATA["Korthos"].label || "Korthos", kind: "hub" };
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
	if(alias_Map[norm] && DDO_HUB_MAP_DATA[alias_Map[norm]])
	{
		const ak = alias_Map[norm];
		return { map_Key: ak, label: DDO_HUB_MAP_DATA[ak].label || ak, kind: "hub" };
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

function open_Corresponding_Map_For_Node(raw_Key_Or_Name, display_Label = "", node_Kind = "hub")
{
	close_Hub_Map_Context_Menu();
	hide_Hub_Map_Tooltip();
	const tgt = resolve_Target_Map_For_Node(raw_Key_Or_Name);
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
	hub_Map_User_Locked_View_Layer = true;
	active_Hub_Map_Key = tgt.map_Key;
	active_Hub_Map_View_Layer = "hub";
	active_Hub_Map_Custom_Start_Pt = null;
	active_Hub_Map_Selected_Quest = "";
	reset_Hub_Map_Zoom_Pan();
	populate_Hub_Map_Arrival_Dropdown();
	// Smart handoff: if the destination hub has a gate leading back to the hub we just came from, set arrival to that gate!
	const dest_Hub = DDO_HUB_MAP_DATA[tgt.map_Key];
	const arr_Sel = document.getElementById("hm_Arrival_Select");
	if(arr_Sel && dest_Hub && Array.isArray(dest_Hub.portals) && prev_Hub && prev_Hub !== tgt.map_Key)
	{
		const back_Gate = dest_Hub.portals.find(p => p.key === prev_Hub);
		if(back_Gate) { arr_Sel.value = back_Gate.arrival_Alias || back_Gate.key; }
	}
	render_Hub_Map_Tab();
	return true;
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
		render_Hub_Map_Tab();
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
	if(typeof DDO_HUB_MAP_DATA !== "undefined")
	{
		if(hub_Name && DDO_HUB_MAP_DATA[hub_Name])
		{
			active_Hub_Map_Key = hub_Name;
			active_Hub_Map_View_Layer = "hub";
		}
		else if(!hub_Name)
		{
			active_Hub_Map_View_Layer = "world";
			const cur_Hub = typeof get_Active_Current_Hub_Node === "function" ? get_Active_Current_Hub_Node() : "";
			if(cur_Hub && DDO_HUB_MAP_DATA[cur_Hub]) { active_Hub_Map_Key = cur_Hub; }
		}
		if(!DDO_HUB_MAP_DATA[active_Hub_Map_Key])
		{
			const keys = Object.keys(DDO_HUB_MAP_DATA);
			if(keys.length > 0) { active_Hub_Map_Key = keys[0]; }
		}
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
	if(hub_Map_User_Locked_View_Layer || typeof DDO_HUB_MAP_DATA === "undefined") { return; }
	const cur_Info = typeof get_Effective_Current_Hub_Info === "function" ? get_Effective_Current_Hub_Info() : null;
	const is_Active_Live = Boolean(cur_Info && cur_Info.source === "auto_live" && cur_Info.hub);
	let target_Layer = "world";
	let target_Hub = active_Hub_Map_Key;

	if(is_Active_Live)
	{
		if(DDO_HUB_MAP_DATA[cur_Info.hub])
		{
			target_Layer = "hub";
			target_Hub = cur_Info.hub;
		}
		else if(hub_Map_Live_Inside_Quest && hub_Map_Live_Inside_Quest.hub && DDO_HUB_MAP_DATA[hub_Map_Live_Inside_Quest.hub])
		{
			target_Layer = "hub";
			target_Hub = hub_Map_Live_Inside_Quest.hub;
		}
	}

	const changed = (active_Hub_Map_View_Layer !== target_Layer) || (target_Layer === "hub" && active_Hub_Map_Key !== target_Hub);
	active_Hub_Map_View_Layer = target_Layer;
	if(target_Layer === "hub" && target_Hub && DDO_HUB_MAP_DATA[target_Hub])
	{
		if(active_Hub_Map_Key !== target_Hub)
		{
			active_Hub_Map_Key = target_Hub;
			active_Hub_Map_Custom_Start_Pt = null;
			active_Hub_Map_Selected_Quest = "";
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
	if(!quest_Name || typeof DDO_HUB_MAP_DATA === "undefined") { return null; }
	const target_LC = String(quest_Name).trim().toLowerCase();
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

function on_Live_Quest_Entered_Update_Hub_Map(quest_Name)
{
	const q_Info = find_Calibrated_Hub_Quest_Info(quest_Name);
	hub_Map_Live_Inside_Quest = q_Info || null;
	if(q_Info && !hub_Map_User_Locked_View_Layer && typeof DDO_HUB_MAP_DATA !== "undefined" && DDO_HUB_MAP_DATA[q_Info.hub])
	{
		active_Hub_Map_Key = q_Info.hub;
		active_Hub_Map_View_Layer = "hub";
		populate_Hub_Map_Arrival_Dropdown();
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
	if(!row || typeof DDO_HUB_MAP_DATA === "undefined") { return; }

	const q_Info = find_Calibrated_Hub_Quest_Info(row.adventure_Name);
	const exited_Nodes = (exited_Area_Name && typeof get_Travel_Nodes_For_Location === "function")
		? get_Travel_Nodes_For_Location(exited_Area_Name)
		: [];
	const exited_Cal_Hub = exited_Nodes.find(n => Boolean(DDO_HUB_MAP_DATA[n])) || "";
	const auto_Adv_El = document.getElementById("hm_Auto_Advance_Cb");
	const auto_Advance = auto_Adv_El ? Boolean(auto_Adv_El.checked) : true;

	// Case 1: Live DDO Audit saw the character exit directly into a DIFFERENT calibrated hub (e.g. cast Teleport/Boarding Pass out of quest!)
	if(is_Live_Audit && exited_Cal_Hub && (!q_Info || exited_Cal_Hub !== q_Info.hub))
	{
		active_Hub_Map_Key = exited_Cal_Hub;
		active_Hub_Map_Custom_Start_Pt = null;
		active_Hub_Map_Selected_Quest = "";
		populate_Hub_Map_Arrival_Dropdown();
		const arr_Sel = document.getElementById("hm_Arrival_Select");
		const h_Data = DDO_HUB_MAP_DATA[exited_Cal_Hub];
		if(arr_Sel && h_Data && Array.isArray(h_Data.portals))
		{
			const from_Gate = q_Info ? h_Data.portals.find(p => p.key === q_Info.hub) : null;
			const target_Key = from_Gate ? from_Gate.key : (h_Data.default_Arrival || "__Teleport__");
			if(h_Data.portals.some(p => p.key === target_Key)) { arr_Sel.value = target_Key; }
		}
		if(is_Hub_Map_Modal_Open()) { render_Hub_Map_Tab(); }
		return;
	}

	// Case 2: Completed quest belongs to a calibrated hub — advance starting point to the recommended exit (Teleport Spawn vs Quest Exit)
	if(q_Info && auto_Advance && (!exited_Cal_Hub || exited_Cal_Hub === q_Info.hub))
	{
		const hub_Name = q_Info.hub;
		if(is_Live_Audit && active_Hub_Map_Key !== hub_Name && exited_Cal_Hub === hub_Name)
		{
			active_Hub_Map_Key = hub_Name;
			populate_Hub_Map_Arrival_Dropdown();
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
	if(typeof DDO_HUB_MAP_DATA === "undefined" || !DDO_HUB_MAP_DATA[hub_Key]) { return; }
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

function populate_Hub_Map_Dropdowns()
{
	const hub_Sel = document.getElementById("hm_Hub_Select");
	if(!hub_Sel || typeof DDO_HUB_MAP_DATA === "undefined") { return; }
	const keys = Object.keys(DDO_HUB_MAP_DATA);
	const lfm_Counts = count_Live_LFMs_Per_Hub_Node();
	const tier1_Set = new Set([
		"Marketplace", "Harbor", "Eveningstar", "The Twelve",
		"House Jorasco", "House Phiarlan", "House Kundarak", "House Deneith", "House Cannith",
		"Korthos", "Sharn", "Lordsmarch Plaza", "Gatekeeper's Grove"
	]);
	const fmt_Opt = (k) =>
	{
		const h = DDO_HUB_MAP_DATA[k];
		const lfm_N = lfm_Counts.get(k) || 0;
		const lfm_Txt = lfm_N > 0 ? (" · 🟣 " + lfm_N + " LFM" + (lfm_N === 1 ? "" : "s")) : "";
		return "<option value = \"" + escape_HTML_Attribute(k) + "\">" + escape_HTML_Attribute(h.label + " (" + (h.quests ? h.quests.length : 0) + "q" + lfm_Txt + ")") + "</option>";
	};
	const g_T1 = keys.filter(k => tier1_Set.has(k));
	const g_T2_Hubs = keys.filter(k => !tier1_Set.has(k) && String((DDO_HUB_MAP_DATA[k] && DDO_HUB_MAP_DATA[k].zone_Type) || "Hub") !== "Wilderness");
	const g_Wild = keys.filter(k => !tier1_Set.has(k) && String((DDO_HUB_MAP_DATA[k] && DDO_HUB_MAP_DATA[k].zone_Type) || "") === "Wilderness");

	let html = "";
	if(g_T1.length > 0) { html += "<optgroup label = \"Major Public Hubs (" + g_T1.length + ")\">" + g_T1.map(fmt_Opt).join("") + "</optgroup>"; }
	if(g_T2_Hubs.length > 0) { html += "<optgroup label = \"Tier 2 Hubs &amp; Outposts (" + g_T2_Hubs.length + ")\">" + g_T2_Hubs.map(fmt_Opt).join("") + "</optgroup>"; }
	if(g_Wild.length > 0) { html += "<optgroup label = \"Wilderness &amp; Adventure Areas (" + g_Wild.length + ")\">" + g_Wild.map(fmt_Opt).join("") + "</optgroup>"; }
	hub_Sel.innerHTML = html || keys.map(fmt_Opt).join("");
	if(!DDO_HUB_MAP_DATA[active_Hub_Map_Key] && keys.length > 0) { active_Hub_Map_Key = keys[0]; }
	hub_Sel.value = active_Hub_Map_Key;
	populate_Hub_Map_Arrival_Dropdown();
}

function populate_Hub_Map_Arrival_Dropdown()
{
	const arr_Sel = document.getElementById("hm_Arrival_Select");
	const hub = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[active_Hub_Map_Key] : null;
	if(!arr_Sel || !hub) { return; }
	const prev = arr_Sel.value;
	const portals = Array.isArray(hub.portals) ? hub.portals : [];
	arr_Sel.innerHTML = portals.map(p =>
	{
		return "<option value = \"" + escape_HTML_Attribute(p.key) + "\">" + escape_HTML_Attribute(p.label) + "</option>";
	}).join("");
	if(prev && portals.some(p => p.key === prev)) { arr_Sel.value = prev; }
	else if(hub.default_Arrival && portals.some(p => p.key === hub.default_Arrival)) { arr_Sel.value = hub.default_Arrival; }
}

function resolve_All_Table_Rows_For_Hub_Quest(quest_Name)
{
	const matches = [];
	const target_LC = String(quest_Name || "").toLowerCase();
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		if(String(r.adventure_Name || "").toLowerCase() === target_LC)
		{
			const is_Vis = Boolean(table_Row_Elements[i] && !table_Row_Elements[i].classList.contains("is_Filtered"));
			matches.push({ idx: i, row: r, visible: is_Vis });
		}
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
		if(reasons.length > 0)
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
	if(typeof DDO_HUB_MAP_DATA !== "undefined" && DDO_HUB_MAP_DATA[hub_Name])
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
		populate_Hub_Map_Dropdowns();
		const arr_Sel = document.getElementById("hm_Arrival_Select");
		if(arr_Sel)
		{
			const pref_Arr = (prev_Pass && prev_Pass.exit_Next_Hub === hub_Name && prev_Pass.exit_Next_Arrival)
				? prev_Pass.exit_Next_Arrival
				: (prev_Pass && prev_Pass.hub ? prev_Pass.hub : "");
			if(pref_Arr && Array.from(arr_Sel.options).some(o => o.value === pref_Arr))
			{
				arr_Sel.value = pref_Arr;
			}
		}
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
	if(typeof DDO_HUB_MAP_DATA !== "undefined" && DDO_HUB_MAP_DATA["Marketplace"])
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
				const map_Mark = (typeof DDO_HUB_MAP_DATA !== "undefined" && DDO_HUB_MAP_DATA[prev_P.hub]) ? "" : " 🌐";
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
				const map_Mark = (typeof DDO_HUB_MAP_DATA !== "undefined" && DDO_HUB_MAP_DATA[next_P.hub]) ? "" : " 🌐";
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
		const sliced = apply_Hub_Scope_Slice(seq);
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
		const sliced = apply_Hub_Scope_Slice(seq);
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
		const sliced = apply_Hub_Scope_Slice(seq);
		return sliced.length > 0 ? { label: "Suggested Optimal Route", steps: sliced, pass_Info: null, selected_Pass: null, total_Route_Steps: last_Generated_Optimal_Route.steps.length, is_Global_Numbered: true } : null;
	};

	const build_WT_Sweep = () =>
	{
		// Include ALL non-skipped incomplete quests in the hub (no artificial 10-quest cap!), order with 2-Opt shortest road tour, and prune any far-corner outlier whose marginal W/T (including road detour) drops below the Skip Rule floor!
		const vis_Only = Boolean((document.getElementById("hm_Visible_Only_Cb") || {}).checked);
		let pool = entries.filter(e => !e.completed && !e.skip_This_Life && e.status !== "skip" && (!vis_Only || e.visible));
		if(pool.length === 0)
		{
			pool = entries.filter(e => !e.completed && !e.skip_This_Life && e.status !== "skip");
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
				let worst_Idx = -1;
				let worst_Marg = Infinity;
				let worst_Detour_Sec = 0;
				for(let i = 0; i < seq.length; i++)
				{
					const q = seq[i];
					if(q.wishlist_Items && q.wishlist_Items.length > 0) { continue; }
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

	const btn_W = document.getElementById("hm_Mode_Btn_world");
	const btn_H = document.getElementById("hm_Mode_Btn_hub");
	const btn_Q = document.getElementById("hm_Mode_Btn_quest");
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
	const hub_Pick_Wrap = document.getElementById("hm_Hub_Picker_Wrap");
	const back_Btn = document.getElementById("hm_Floating_Back_Btn");
	const is_World = active_Hub_Map_View_Layer === "world";
	const is_Quest = active_Hub_Map_View_Layer === "quest";
	const is_Hub = !is_World && !is_Quest;
	const opt_Ov = document.getElementById("qm_Optionals_Overlay");
	if(opt_Ov && !is_Quest) { opt_Ov.style.display = "none"; }
	if(btn_W) { btn_W.classList.toggle("primary_Action_Btn", is_World); }
	if(btn_H) { btn_H.classList.toggle("primary_Action_Btn", is_Hub); }
	if(btn_Q) { btn_Q.classList.toggle("primary_Action_Btn", is_Quest); }
	if(hub_Pick_Wrap) { hub_Pick_Wrap.style.display = is_Quest ? "none" : "inline-flex"; }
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
		back_Btn.textContent = "← World Atlas";
		back_Btn.title = "Zoom back out to the full DDO World Atlas";
	}

	const hub = DDO_HUB_MAP_DATA[active_Hub_Map_Key];
	if(!hub) { return; }

	const svg_El = document.getElementById("hm_Overlay_SVG");
	const sum_El = document.getElementById("hm_Summary_Bar");
	const leg_El = document.getElementById("hm_Legend_Strip");
	if(!svg_El) { return; }
	if(leg_El)
	{
		leg_El.style.display = "";
		const leg_SVG = (inner) => "<svg class = \"hm_Legend_SVG\" viewBox = \"-11 -11 22 22\" width = \"14\" height = \"14\">" + inner + "</svg>";
		const svg_Hub = typeof render_Hub_Portal_Marker_SVG === "function" ? leg_SVG(render_Hub_Portal_Marker_SVG("hub", 0, 0, false)) : "✦";
		const svg_Wild = typeof render_Hub_Portal_Marker_SVG === "function" ? leg_SVG(render_Hub_Portal_Marker_SVG("wilderness", 0, 0, false)) : "⛶";
		const svg_Air = typeof render_Hub_Portal_Marker_SVG === "function" ? leg_SVG(render_Hub_Portal_Marker_SVG("airship", 0, 0, false)) : "⚓";
		const svg_Tpr = typeof render_Hub_Portal_Marker_SVG === "function" ? leg_SVG(render_Hub_Portal_Marker_SVG("teleporter", 0, 0, false)) : "◉";
		const svg_TP = typeof render_Hub_Portal_Marker_SVG === "function" ? leg_SVG(render_Hub_Portal_Marker_SVG("teleport", 0, 0, false)) : "◎";
		const svg_Door = typeof render_Hub_Quest_Mini_Icon_SVG === "function" ? leg_SVG(render_Hub_Quest_Mini_Icon_SVG("door", 0, 0)) : "🚪";
		const svg_Raid = typeof render_Hub_Quest_Mini_Icon_SVG === "function" ? leg_SVG(render_Hub_Quest_Mini_Icon_SVG("raid_npc", 0, 0)) : "R";
		const svg_QG = typeof render_Hub_Quest_Giver_Marker_SVG === "function" ? leg_SVG(render_Hub_Quest_Giver_Marker_SVG(0, 0, "idle")) : "🏆";
		leg_El.innerHTML = "<span><span class = \"hm_Dot hm_Dot_Rec\"></span> Top W/T / ★ Wishlist</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Std\"></span> Standard</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Skip\">✕</span> Better to Skip</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Warn\">!</span> High Difficulty</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Done\">✓</span> Completed</span>"
			+ "<span>" + svg_Door + " Quest</span>"
			+ "<span>" + svg_QG + " Quest Giver</span>"
			+ "<span>" + svg_Raid + " Raid</span>"
			+ "<span>" + svg_Hub + " Hub Gate</span>"
			+ "<span>" + svg_Wild + " Wilderness</span>"
			+ "<span>" + svg_Air + " Airship</span>"
			+ "<span>" + svg_Tpr + " Teleporter</span>"
			+ "<span>" + svg_TP + " TP Spawn</span>"
			+ "<span class = \"hm_Attribution_Text\">Scroll to zoom · Drag to pan · " + escape_HTML_Attribute(hub.attribution || "") + "</span>";
	}

	sync_Hub_Map_Pin_Filter_UI();
	const show_Done = hub_Map_Pin_Filters.show_Done !== false;
	const show_Skip_Life = hub_Map_Pin_Filters.show_Skip_Life === true;
	const show_Low_Skip = hub_Map_Pin_Filters.show_Low_Skip !== false;
	const vis_Only = Boolean((document.getElementById("hm_Visible_Only_Cb") || {}).checked);
	const show_Gates = hub_Map_Pin_Filters.show_Gates !== false;
	const show_Transits = hub_Map_Pin_Filters.show_Transits !== false;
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

	const drawn_Entries = all_Entries.filter(e =>
	{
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
			svg_Parts.push("<g class = \"hm_POI_Hotspot" + (is_Ideal_Tr ? " is_Ideal_Trainer" : "") + "\" style = \"transform-origin: " + poi.u.toFixed(1) + "px " + poi.v.toFixed(1) + "px;\" onmouseenter = \"show_Hub_Map_POI_Tooltip(event, " + i + ")\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()\">"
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
	const active_Route_Steps = qg_Exp.steps || [];
	const qg_Step_Leg_Map = new Map(); // npcNameLC -> [legIndices...]
	let total_Route_M = 0;
	let total_Route_Sec = 0;
	let mid_TP_Count = 0;
	let best_Near_Miss_TP = null;
	const leg_Summary_Parts = [];
	hub_Map_Last_Route_Exit_Hints = new Map();
	if(show_Route && active_Route_Steps.length > 0 && start_Pt)
	{
		let cur_Pt = start_Pt;
		let cur_From_Quest = Boolean(start_Pt && start_Pt.is_Quest);
		const route_Leg_Layers = []; // Buffered so Leg 1 (first suggested path) renders ON TOP of all later legs!
		const route_TP_Layers = [];
		for(let i = 0; i < active_Route_Steps.length; i++)
		{
			const st = active_Route_Steps[i];
			const is_QG_Stop = Boolean(st.is_Quest_Giver_Stop);
			const nav_Target = (!is_QG_Stop && st.enter_Via_NPC) ? st.enter_Via_NPC : st;
			const leg = (typeof compute_Hub_Optimal_Leg === "function")
				? compute_Hub_Optimal_Leg(active_Hub_Map_Key, cur_Pt, nav_Target, mob_Cfg, mid_TP_Options, cur_From_Quest)
				: Object.assign({ used_TP: false, saved_Sec: 0, seconds: 0 }, compute_Hub_Obstacle_Route(active_Hub_Map_Key, cur_Pt, nav_Target));
			const indoor_Sec = get_Indoor_Containing_Overhead_Sec(st, time_Rules, cur_Pt);
			const same_Indoor = Boolean(st.containing_Area && cur_Pt && cur_Pt.containing_Area && String(cur_Pt.containing_Area).toLowerCase() === String(st.containing_Area).toLowerCase());
			const leg_Total_Sec = Number(leg.seconds || 0) + indoor_Sec;
			total_Route_M += leg.meters;
			total_Route_Sec += leg_Total_Sec;
			const idx_In_All = is_QG_Stop ? -1 : all_Entries.indexOf(st);

			if(!is_QG_Stop && st) { st.route_Leg_Idx = i; }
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
				const b = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(leg.tp_Landing) : { u: leg.tp_Landing.u, v: leg.tp_Landing.v };
				const mx = (a.u + b.u) / 2;
				const my = (a.v + b.v) / 2;
				const dx = b.u - a.u;
				const dy = b.v - a.v;
				const len = Math.max(1, Math.hypot(dx, dy));
				const bend = Math.min(34, len * 0.22);
				const cx = mx - (dy / len) * bend;
				const cy = my + (dx / len) * bend;
				const d_Arc = "M " + a.u.toFixed(1) + "," + a.v.toFixed(1) + " Q " + cx.toFixed(1) + "," + cy.toFixed(1) + " " + b.u.toFixed(1) + "," + b.v.toFixed(1);
				const lx = (0.25 * a.u + 0.5 * cx + 0.25 * b.u).toFixed(1);
				const ly = (0.25 * a.v + 0.5 * cy + 0.25 * b.v).toFixed(1);
				route_TP_Layers.push(
					"<path class = \"hm_TP_Arc_Halo\" d = \"" + d_Arc + "\"/>"
					+ "<path class = \"hm_TP_Arc_Line\" d = \"" + d_Arc + "\" marker-end = \"url(#hm_TP_Arrow)\"/>"
					+ "<text class = \"hm_TP_Arc_Label\" x = \"" + lx + "\" y = \"" + ly + "\">⚡ TP</text>"
				);
				const prev_Nm = cur_Pt.name || cur_Pt.label || "Quest";
				const tp_Tip = leg.from_Inside_Quest
					? ("Cast " + leg.tp_Landing.method_Label + " directly from inside " + prev_Nm + " (" + leg.tp_Landing.cost_Sec + "s incl. load + " + leg.post_Walk_Sec + "s from Spawn) instead of Recalling (" + leg.tp_Landing.recall_Exit_Sec + "s incl. load) & walking (" + leg.walk_Sec + "s) — saves ~" + leg.saved_Sec + "s! (Both share 1 dungeon-exit load screen.)")
					: ("Mid-hub " + leg.tp_Landing.method_Label + " to " + leg.tp_Landing.label + " (" + leg.tp_Landing.cost_Sec + "s load+cast + " + leg.post_Walk_Sec + "s) saves ~" + leg.saved_Sec + "s vs walking (" + leg.walk_Sec + "s)!");
				leg_Summary_Parts.push("<span class = \"hm_Route_TP_Pill\" title = \"" + escape_HTML_Attribute(tp_Tip) + "\">⚡ " + escape_HTML_Attribute(leg.tp_Landing.method_Label) + " (−" + Math.round(leg.saved_Sec) + "s)</span>");
			}

			// Dual Door + Teleporting NPC arc (talk to NPC -> warps directly into dungeon, skipping door walk!)
			if(!is_QG_Stop && st.enter_Via_NPC)
			{
				const a = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(st.enter_Via_NPC) : { u: st.enter_Via_NPC.u, v: st.enter_Via_NPC.v };
				const b = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(st) : { u: st.u, v: st.v };
				const mx = (a.u + b.u) / 2, my = (a.v + b.v) / 2;
				const dx = b.u - a.u, dy = b.v - a.v;
				const len = Math.max(1, Math.hypot(dx, dy));
				const bend = Math.min(28, len * 0.22);
				const cx = mx - (dy / len) * bend, cy = my + (dx / len) * bend;
				const d_Arc = "M " + a.u.toFixed(1) + "," + a.v.toFixed(1) + " Q " + cx.toFixed(1) + "," + cy.toFixed(1) + " " + b.u.toFixed(1) + "," + b.v.toFixed(1);
				const lx = (0.25 * a.u + 0.5 * cx + 0.25 * b.u).toFixed(1);
				const ly = (0.25 * a.v + 0.5 * cy + 0.25 * b.v).toFixed(1);
				route_TP_Layers.push(
					"<path class = \"hm_TP_Arc_Halo\" d = \"" + d_Arc + "\"/>"
					+ "<path class = \"hm_TP_Arc_Line\" d = \"" + d_Arc + "\" marker-end = \"url(#hm_TP_Arrow)\"/>"
					+ "<text class = \"hm_TP_Arc_Label\" x = \"" + lx + "\" y = \"" + ly + "\">⚡ NPC</text>"
				);
			}

			const drop_Badge = leg.has_Drop ? " <span class = \"hm_Drop_Tag\" title = \"Uses elevated Z=1 → Z=0 drop-down shortcut\">⬇</span>" : "";
			const jump_Badge = leg.has_Jump ? " <span class = \"hm_Jump_Tag\" title = \"Uses Jump / flat-ledge climb shortcut onto terrace or low rooftop\">⬆</span>" : "";
			const vert_Note = (leg.has_Jump ? " · includes Jump climb" : "") + (leg.has_Drop ? " · includes Z=1→Z=0 drop-down" : "");
			const focus_Legs_Chip = "[" + i + ((i + 1 < active_Route_Steps.length) ? ("," + (i + 1)) : "") + "]";

			if(is_QG_Stop)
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
				leg_Summary_Parts.push("<button type = \"button\" class = \"hm_Route_Step_Chip\" onclick = \"select_Hub_Map_Quest_Pin(" + idx_In_All + ")\" oncontextmenu = \"open_Hub_Map_Quest_Context_Menu(event, " + idx_In_All + ")\" onmouseenter = \"set_Hub_Map_Route_Focus(" + focus_Legs_Chip + ")\" onmouseleave = \"clear_Hub_Map_Route_Focus()\" title = \"" + escape_HTML_Attribute(global_Hint) + "Road leg: " + Math.round(leg.meters) + "m (~" + Math.round(leg_Total_Sec) + "s" + vert_Note + indoor_Hint + npc_Warp_Hint + ") · W/T: " + st.wt.toFixed(2) + " · Right-click to Skip This Life\"><span class = \"hm_Step_Num\">" + disp_Num + "</span> " + escape_HTML_Attribute(st.name) + npc_Warp_Tag + jump_Badge + drop_Badge + " <span class = \"hm_Step_Dist\">(" + Math.round(leg.meters) + "m)</span></button>");
			}

			if(leg.points && leg.points.length >= 2)
			{
				const orig_Is_Portal = (i === 0 && !cur_From_Quest) || Boolean(leg.used_TP);
				const orig_R = orig_Is_Portal ? 8.6 : (cur_Pt && cur_Pt.is_Quest_Giver_Stop ? 9.5 : 11.1);
				const dest_R = (is_QG_Stop || st.enter_Via_NPC) ? 9.5 : 11.1;
				route_Leg_Layers.push({ idx: i, points: leg.points, origin_R: orig_R, dest_R: dest_R });
			}
			cur_Pt = st;
			cur_From_Quest = !is_QG_Stop;
		}

		// Apply transit-map Parallel Two-Lane Offset across overlapping/out-and-back sweep legs (scaled to hub canvas)!
		const offset_Polys = apply_Parallel_Lane_Offsets_To_Legs(route_Leg_Layers.map(r => r.points), 2.8 * sf_Hub.map_Base);
		const rendered_Leg_Groups = [];
		for(let ri = 0; ri < route_Leg_Layers.length; ri++)
		{
			const leg_Idx = route_Leg_Layers[ri].idx;
			const pts_Off = offset_Polys[ri] || route_Leg_Layers[ri].points;
			const tier_Cls = leg_Idx === 0 ? "is_Primary_Leg" : (leg_Idx === 1 ? "is_Second_Leg" : "is_Later_Leg");
			const leg_Color = leg_Idx === 0 ? "#38bdf8" : (leg_Idx === 1 ? "#30b0e6" : "#2699cc");
			const pts_Str = pts_Off.map(p => p.u.toFixed(1) + "," + p.v.toFixed(1)).join(" ");
			const mid_Chev = render_Route_Mid_Flow_Chevrons_SVG(pts_Off, leg_Color, true, true, tier_Cls, {
				origin_R: route_Leg_Layers[ri].origin_R,
				dest_R: route_Leg_Layers[ri].dest_R,
				zoom_Scale: hub_Map_Zoom_State.scale
			});
			rendered_Leg_Groups.push(
				"<g class = \"hm_Route_Leg_Group " + tier_Cls + "\" data-leg-idx = \"" + leg_Idx + "\" onmouseenter = \"set_Hub_Map_Route_Focus([" + leg_Idx + "])\" onmouseleave = \"clear_Hub_Map_Route_Focus()\">"
				+ "<polyline class = \"hm_Route_Halo " + tier_Cls + "\" points = \"" + pts_Str + "\"/>"
				+ "<polyline class = \"hm_Route_Line " + tier_Cls + "\" points = \"" + pts_Str + "\"/>"
				+ (mid_Chev || "")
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
	if(Array.isArray(hub.portals))
	{
		const vis_Portals = [];
		for(let i = 0; i < hub.portals.length; i++)
		{
			const p = hub.portals[i];
			const dp = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(p) : { u: p.u, v: p.v };
			const is_Start = !active_Hub_Map_Custom_Start_Pt && arr_Portal && arr_Portal.key === p.key;
			if(p.arrival_Only && !is_Start) { continue; }
			const p_Kind = p.kind || "hub";
			const is_Gate_Kind = (p_Kind === "hub" || p_Kind === "wilderness");
			if(!is_Start)
			{
				if(is_Gate_Kind && !show_Gates) { continue; }
				if(!is_Gate_Kind && !show_Transits) { continue; }
			}
			vis_Portals.push({ portal: p, dp: dp, is_Start: is_Start, kind: p_Kind, is_Gate_Kind: is_Gate_Kind });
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
				const safe_Key = escape_HTML_Attribute(p.key);
				const safe_Lbl = escape_HTML_Attribute(p.label);
				const marker_SVG = typeof render_Hub_Portal_Marker_SVG === "function"
					? render_Hub_Portal_Marker_SVG(p_Kind, dp.u, dp.v, is_Start)
					: ("<polygon points = \"" + dp.u.toFixed(1) + "," + (dp.v - 7).toFixed(1) + " " + (dp.u + 7).toFixed(1) + "," + dp.v.toFixed(1) + " " + dp.u.toFixed(1) + "," + (dp.v + 7).toFixed(1) + " " + (dp.u - 7).toFixed(1) + "," + dp.v.toFixed(1) + "\"/>");
				const dbl_Attr = item.is_Gate_Kind
					? " ondblclick = \"event.stopPropagation(); open_Corresponding_Map_For_Node(this.getAttribute('data-portal-key'), this.getAttribute('data-portal-label'), this.getAttribute('data-portal-kind'))\""
					: "";
				svg_Parts.push("<g class = \"hm_Portal_Pin is_Kind_" + p_Kind + (is_Start ? " is_Start_Portal" : "") + "\" style = \"transform-origin: " + dp.u.toFixed(1) + "px " + dp.v.toFixed(1) + "px;\" data-portal-key = \"" + safe_Key + "\" data-portal-label = \"" + safe_Lbl + "\" data-portal-kind = \"" + p_Kind + "\" onclick = \"select_Hub_Map_Arrival_Portal(this.getAttribute('data-portal-key'))\"" + dbl_Attr + " oncontextmenu = \"open_Hub_Map_Portal_Context_Menu(event, this.getAttribute('data-portal-key'))\" onmouseenter = \"show_Hub_Map_Portal_Tooltip(event, this.getAttribute('data-portal-label'), this.getAttribute('data-portal-kind'), this.getAttribute('data-portal-key'))" + (is_Start ? "; set_Hub_Map_Route_Focus([0])" : "") + "\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()" + (is_Start ? "; clear_Hub_Map_Route_Focus()" : "") + "\">"
					+ marker_SVG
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

	// 2B. Golden Quest Giver NPC Nodes (shown when Pin Group enabled OR actively routed as Pickup / Turn-In / NPC Warp!)
	hub_Map_Last_Rendered_Quest_Givers = [];
	const hub_QGs = get_Hub_Quest_Giver_Nodes(active_Hub_Map_Key);
	const show_QGs_Pin = hub_Map_Pin_Filters.show_Quest_Givers !== false;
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
			svg_Parts.push("<g class = \"hm_Quest_Giver_Pin" + (active_Role ? (" is_Routed_" + active_Role) : "") + "\" style = \"transform-origin: " + dg.u.toFixed(1) + "px " + dg.v.toFixed(1) + "px;\" onclick = \"start_Hub_Map_Sweep_From_Quest_Giver(" + qg_Idx + ")\" onmouseenter = \"show_Hub_Map_Quest_Giver_Tooltip(event, " + qg_Idx + ")" + f_Enter + "\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()" + f_Leave + "\">"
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
		let g_Html = "<g class = \"" + cls + (use_Px_Quest ? " is_Pixel_Quest" : "") + "\" style = \"transform-origin: " + dq.u.toFixed(1) + "px " + dq.v.toFixed(1) + "px;\" data-quest-name = \"" + escape_HTML_Attribute(e.name) + "\" onclick = \"select_Hub_Map_Quest_Pin(" + idx_In_All + ")\" ondblclick = \"event.stopPropagation(); open_Corresponding_Map_For_Node(this.getAttribute('data-quest-name'), this.getAttribute('data-quest-name'), 'quest')\" oncontextmenu = \"open_Hub_Map_Quest_Context_Menu(event, " + idx_In_All + ")\" onmouseenter = \"show_Hub_Map_Quest_Tooltip(event, " + idx_In_All + ")" + focus_Enter_Attr + "\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()" + focus_Leave_Attr + "\">";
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

	svg_El.innerHTML = svg_Parts.join("");
	apply_Hub_Map_Zoom_Transform();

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

function select_Hub_Map_Arrival_Portal(portal_Key)
{
	if(hub_Map_Zoom_State.moved) { return; }
	active_Hub_Map_Custom_Start_Pt = null;
	const arr_Sel = document.getElementById("hm_Arrival_Select");
	if(arr_Sel) { arr_Sel.value = portal_Key; }
	render_Hub_Map_Tab();
}

function select_Hub_Map_Quest_Pin(entry_Index)
{
	if(hub_Map_Zoom_State.moved) { return; }
	const e = hub_Map_Last_Rendered_Entries[entry_Index];
	if(!e) { return; }
	active_Hub_Map_Selected_Quest = e.name;
	render_Hub_Map_Tab();
}

function close_Hub_Map_Selected_Quest_Preview()
{
	active_Hub_Map_Selected_Quest = "";
	render_Hub_Map_Tab();
}

let hub_Map_Live_Row_Bridge_Bound = false;
let hub_Map_Live_Row_Sync_Timer = null;

function schedule_Hub_Map_Live_Row_Refresh()
{
	if(active_Hub_Map_View_Layer !== "hub" || !active_Hub_Map_Selected_Quest) { return; }
	const bar = document.getElementById("hm_Selected_Pin_Bar");
	if(bar && document.activeElement && document.activeElement.isContentEditable && bar.contains(document.activeElement)) { return; }
	if(hub_Map_Live_Row_Sync_Timer) { clearTimeout(hub_Map_Live_Row_Sync_Timer); }
	hub_Map_Live_Row_Sync_Timer = setTimeout(function()
	{
		hub_Map_Live_Row_Sync_Timer = null;
		const bar_Now = document.getElementById("hm_Selected_Pin_Bar");
		if(bar_Now && document.activeElement && document.activeElement.isContentEditable && bar_Now.contains(document.activeElement)) { return; }
		if(active_Hub_Map_View_Layer === "hub" && active_Hub_Map_Selected_Quest && is_Hub_Map_Visible())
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

function render_Hub_Map_Selected_Pin_Bar()
{
	const bar = document.getElementById("hm_Selected_Pin_Bar");
	if(!bar) { return; }
	init_Hub_Map_Selected_Live_Row_Bridge();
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

	bar.style.display = "flex";
	bar.innerHTML = "";

	// Compact header strip above the live table row(s)
	const hdr = document.createElement("div");
	hdr.className = "hm_Sel_Header_Row";
	const row_Cnt_Note = all_Matches.length > 1 ? (" <span class = \"pl_Sub_Hint\">(" + all_Matches.length + " table rows — live-synced)</span>") : " <span class = \"pl_Sub_Hint\">(live table row)</span>";
	hdr.innerHTML = "<div class = \"hm_Sel_Info\">"
		+ "<strong>" + escape_HTML_Attribute(e.name) + "</strong>" + row_Cnt_Note
		+ (e.skip_Reason ? (" · <span class = \"hm_Skip_Badge_Inline\">" + escape_HTML_Attribute(e.skip_Reason) + "</span>") : "")
		+ (!e.skip_Reason && e.route_Step === 0 && e.not_Routed_Reason ? (" · <span style = \"color:#38bdf8;\">ℹ " + escape_HTML_Attribute(e.not_Routed_Reason) + "</span>") : "")
		+ "</div>"
		+ "<div class = \"hm_Sel_Actions\">"
		+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"jump_To_Quest_Row_From_Hub_Map(" + idx + ")\">Jump to Row</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"start_Hub_Map_Sweep_From_Quest(" + idx + ")\">Route From Here</button>"
		+ (target_Map ? ("<button type = \"button\" class = \"inline_Small_Button\" onclick = \"open_Corresponding_Map_For_Node('" + safe_Name_JS + "', '" + safe_Name_JS + "', 'quest')\">🗺 Open Quest Map</button>") : "")
		+ (wiki_Map_URL ? ("<a class = \"inline_Small_Button hm_Map_Link_Btn\" href = \"" + escape_HTML_Attribute(wiki_Map_URL) + "\" target = \"_blank\" rel = \"noopener noreferrer\">DDO Wiki Map ↗</a>") : "")
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"close_Hub_Map_Selected_Quest_Preview()\" title = \"Close live row preview\">✕</button>"
		+ "</div>";
	bar.appendChild(hdr);

	// Live embedded copy of the active table's visible columns + matching quest row(s)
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
	for(let mi = 0; mi < all_Matches.length; mi++)
	{
		const m = all_Matches[mi];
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
		+ "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"toggle_Skip_This_Life_From_Hub_Map(" + entry_Index + ")\">" + (e.skip_This_Life ? "↩ Unskip This Life (Add back to route)" : "⏭ Skip This Life (Remove from route)") + "</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"toggle_Completed_From_Hub_Map(" + entry_Index + "); close_Hub_Map_Context_Menu();\">" + (e.completed ? "↩ Mark Incomplete" : "✓ Mark Completed") + "</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"start_Hub_Map_Sweep_From_Quest(" + entry_Index + "); close_Hub_Map_Context_Menu();\">🚀 Start Hub Route From Here</button>"
		+ "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"jump_To_Quest_Row_From_Hub_Map(" + entry_Index + "); close_Hub_Map_Context_Menu();\">🎯 Jump to Table Row</button>"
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
			const dest_Map = resolve_Target_Map_For_Node(p.key);
			if(dest_Map)
			{
				map_Btn = "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"open_Corresponding_Map_For_Node('" + sk + "', '" + sl + "', '" + pk + "')\" title = \"Open " + escape_HTML_Attribute(dest_Map.label) + " map\">🗺 Open Map →</button>";
			}
			else
			{
				map_Btn = "<button type = \"button\" class = \"inline_Small_Button\" style = \"opacity:0.65;\" onclick = \"open_Corresponding_Map_For_Node('" + sk + "', '" + sl + "', '" + pk + "')\" title = \"No detailed map available yet\">No Map</button>";
			}
		}
		html += "<div class = \"hm_Ctx_Cluster_Row" + (it.is_Start ? " is_Active_Start" : "") + "\">"
			+ "<div class = \"hm_Ctx_Cluster_Title\">" + ico + " " + escape_HTML_Attribute(p.label || p.key) + start_Tag + "</div>"
			+ "<div class = \"hm_Ctx_Cluster_Btns\">"
			+ map_Btn
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"select_Hub_Map_Arrival_Portal('" + sk + "'); close_Hub_Map_Context_Menu();\" title = \"Set " + escape_HTML_Attribute(p.label || p.key) + " as sweep starting point\">📍 Start Here</button>"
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
			const dest_Map = resolve_Target_Map_For_Node(portal.key);
			if(dest_Map)
			{
				html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"open_Corresponding_Map_For_Node('" + sk + "', '" + sl + "', '" + pk + "')\">🗺 Go to Map: " + escape_HTML_Attribute(dest_Map.label) + " →</button>";
			}
			else
			{
				html += "<button type = \"button\" class = \"hm_Ctx_Item is_Muted\" onclick = \"open_Corresponding_Map_For_Node('" + sk + "', '" + sl + "', '" + pk + "')\">🗺 No Map Available (" + escape_HTML_Attribute(portal.label) + ")</button>";
			}
		}
		html += "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"select_Hub_Map_Arrival_Portal('" + sk + "'); close_Hub_Map_Context_Menu();\">📍 Set as Sweep Starting Point</button>";
		html += "<div class = \"hm_Ctx_Sep\"></div>";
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
		if(active_Hub_Map_Custom_Start_Pt && active_Hub_Map_Custom_Start_Pt.source_Quest && active_Hub_Map_Custom_Start_Pt.source_Quest.name.toLowerCase() === e.name.toLowerCase())
		{
			active_Hub_Map_Custom_Start_Pt = null;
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
	if(start_Pt && typeof compute_Hub_Best_Ground_Leg === "function")
	{
		const mob_Cfg = (travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;
		const gr = compute_Hub_Best_Ground_Leg(active_Hub_Map_Key, start_Pt, g, mob_Cfg);
		dist_Line = "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px;\">Road from " + escape_HTML_Attribute(start_Pt.label || "Start") + ": <strong>" + Math.round(gr.route.meters) + "m</strong> (~" + gr.sim.seconds + "s, " + gr.sim.mode + ")</div>";
	}

	tip.innerHTML = "<div class = \"hm_Tip_Title\">🏆 " + escape_HTML_Attribute(g.name) + " <span class = \"hm_Tip_Pill is_Std\">Quest Giver</span>"
		+ (g.indoor_Tavern ? (" <span class = \"hm_Tip_Pill\" style = \"background:#14532d;color:#bbf7d0;\">🍺 Inside " + escape_HTML_Attribute(g.indoor_Tavern) + "</span>") : "")
		+ (rec.role && role_Badges[rec.role] ? (" " + role_Badges[rec.role]) : "") + "</div>"
		+ (q_Lines.length > 0 ? ("<div class = \"hm_Tip_Row\" style = \"margin-top:3px;\"><strong>Bestows:</strong><br>" + q_Lines.join("<br>") + "</div>") : "")
		+ (ti_Lines.length > 0 ? ("<div class = \"hm_Tip_Row\" style = \"margin-top:3px; color:#fde68a;\"><strong>Chain Turn-In:</strong><br>" + ti_Lines.join("<br>") + "</div>") : "")
		+ dist_Line
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; opacity:0.8;\">Click to start route from this NPC · Toggle Pickups in header bar</div>";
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
		airship:    { icon: "⚓", desc: "Guild Airship Tower Entrance" },
		wilderness: { icon: "⛶", desc: "Wilderness / Adventure Area Exit" },
		hub:        { icon: "✦", desc: "Public Hub / Connecting Ward" }
	};
	const km = kind_Meta[portal_Kind] || kind_Meta.hub;
	let map_Hint = "";
	if(portal_Kind === "hub" || portal_Kind === "wilderness")
	{
		const dest_Map = resolve_Target_Map_For_Node(portal_Key || portal_Label);
		map_Hint = dest_Map
			? (" · Double-click to open " + escape_HTML_Attribute(dest_Map.label) + " map")
			: " · Double-click (no detailed map yet)";
	}
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + km.icon + " " + escape_HTML_Attribute(portal_Label) + "</div>"
		+ "<div class = \"hm_Tip_Sub\">" + km.desc + " · Click to start route here" + map_Hint + " · Right-click for options</div>";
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
	if(start_Pt && typeof compute_Hub_Best_Ground_Leg === "function")
	{
		const mob_Cfg = (travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;
		const g = compute_Hub_Best_Ground_Leg(active_Hub_Map_Key, start_Pt, poi, mob_Cfg);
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
	const q_Map_Pill = (q_Map_Tgt && q_Map_Tgt.kind === "quest") ? " <span class = \"hm_Tip_Pill\" style = \"background:#0c4a6e;color:#7dd3fc;\">🏰 3D Quest Map</span>" : "";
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

function move_Hub_Map_Tooltip(ev)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const vp = document.getElementById("hm_Map_Viewport");
	if(!tip || !vp || tip.style.display === "none") { return; }
	const rect = vp.getBoundingClientRect();
	let x = ev.clientX - rect.left + 14;
	let y = ev.clientY - rect.top + 14;
	const tw = tip.offsetWidth || 260;
	const th = tip.offsetHeight || 120;
	if(x + tw > rect.width - 8) { x = Math.max(8, ev.clientX - rect.left - tw - 14); }
	if(y + th > rect.height - 8) { y = Math.max(8, ev.clientY - rect.top - th - 14); }
	tip.style.left = x + "px";
	tip.style.top = y + "px";
}

function hide_Hub_Map_Tooltip()
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	if(tip) { tip.style.display = "none"; }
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
		const mapped_Subs = (typeof DDO_HUB_MAP_DATA !== "undefined")
			? sub_List.filter(sz => Boolean(DDO_HUB_MAP_DATA[sz]))
			: [];
		const def_Map = (typeof DDO_HUB_MAP_DATA !== "undefined")
			? ((n.default_Map_ID && DDO_HUB_MAP_DATA[n.default_Map_ID]) ? n.default_Map_ID : (DDO_HUB_MAP_DATA[n.id] ? n.id : (mapped_Subs[0] || "")))
			: "";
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

function toggle_World_Atlas_Network_Filter(net_Key)
{
	active_World_Atlas_Network_Key = (active_World_Atlas_Network_Key === net_Key) ? "" : String(net_Key || "");
	hover_World_Atlas_Network_Key = "";
	render_World_Atlas_View();
}

function hover_World_Atlas_Network_Filter(net_Key)
{
	const nxt = String(net_Key || "");
	if(hover_World_Atlas_Network_Key === nxt) { return; }
	hover_World_Atlas_Network_Key = nxt;
	render_World_Atlas_View();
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
		right_Meta += "<span class = \"hm_Net_Inline_Key\"><span class = \"hm_Key_Purple\">↗ Outbound</span> · <span class = \"hm_Key_Cyan\">↙ Inbound</span> · <span>⇄ 2-Way</span></span>";
	}
	else if(focus_Key === "airship")
	{
		right_Meta += "<span class = \"hm_Net_Inline_Key\"><span class = \"hm_Key_Blue\">↗ Pick-Up</span> · <span class = \"hm_Key_Red\">↙ Drop-Off</span> · <span>⇄ 2-Way</span></span>";
	}
	else if(focus_Key === "spell_tp" || focus_Key === "group_tp")
	{
		right_Meta += "<span class = \"hm_Net_Inline_Key\"><span class = \"hm_Key_Purple\">✦ Glow = Ready</span> · <span class = \"hm_Key_Red\">⊘ = Unavailable</span></span>";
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
	// Mirrors the individual Hub Map route arrow priority on curved World Atlas 1-way links:
	//  1. End Arrow (rim-kissing destination triangle): HIGHEST priority
	//  2. Start Arrow (rim-emerging origin triangle): SECOND priority
	//  3. Periodic mid-arc chevrons (~285px target interval, >=155px min gap — more spaced out than hub maps): THIRD priority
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
	const emit_Chevron = (pt) =>
		"<g class = \"hm_Atlas_Dir_Arrow is_Mid\" transform = \"translate(" + pt.x.toFixed(1) + "," + pt.y.toFixed(1) + ") rotate(" + pt.ang.toFixed(1) + ")\" pointer-events = \"none\">"
		+ "<path d = \"M -4.2,-3.4 L 4.6,0 L -4.2,3.4 L -1.7,0 Z\" fill = \"" + fill_Color + "\" stroke = \"#020617\" stroke-width = \"1.45\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
		+ "</g>";

	const out = [];

	// PRIORITY 1: End Arrow (sharp tip kissing destination node outer rim)
	const desired_End_R = dest_R + 4.8;
	const eff_End_R = Math.min(desired_End_R, Math.max(9.0, total_Len * 0.56));
	const end_D = find_At_Radius(eff_End_R, true);
	const end_Pt = sample_At_Dist(end_D);
	out.push(emit_Triangle(end_Pt));

	// PRIORITY 2: Start Arrow (wide flat base emerging from origin node outer rim)
	let start_D = -1;
	const desired_Start_R = orig_R + 3.8;
	if(total_Len >= desired_Start_R + desired_End_R + 12.0)
	{
		const cand_D = find_At_Radius(desired_Start_R, false);
		const start_Pt = sample_At_Dist(cand_D);
		if((end_D - cand_D) >= 13.0 && Math.hypot(end_Pt.x - start_Pt.x, end_Pt.y - start_Pt.y) >= 12.0)
		{
			start_D = cand_D;
			out.push(emit_Triangle(start_Pt));
		}
	}

	// PRIORITY 3: Periodic mid-arc chevrons (wider spacing than individual hub maps: ~285px target, >=155px min gap)
	const span_Start = start_D >= 0 ? start_D : desired_Start_R;
	const span_End = end_D;
	const interior_Len = span_End - span_Start;
	const target_Interval = 285.0;
	const min_Gap = 155.0;
	if(interior_Len >= min_Gap * 1.75)
	{
		let mid_Count = Math.min(4, Math.max(1, Math.floor((interior_Len + 45.0) / target_Interval)));
		while(mid_Count > 0 && (interior_Len / (mid_Count + 1)) < min_Gap) { mid_Count--; }
		for(let k = 1; k <= mid_Count; k++)
		{
			const target_D = span_Start + (interior_Len * k) / (mid_Count + 1);
			out.push(emit_Chevron(sample_At_Dist(target_D)));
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

function render_World_Atlas_View()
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

	const stats_Map = build_World_Atlas_Hub_Stats();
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
	const atlas_Void = (typeof render_Map_Outer_Shadow_Border_SVG === "function")
		? render_Map_Outer_Shadow_Border_SVG(vb.width, vb.height, "hm_atlas_void", !is_Dark_Atlas)
		: { defs: "", under: "", over: "" };
	const atlas_Canvas_Grad = is_Dark_Atlas
		? "<radialGradient id = \"hm_atlas_canvas_bg\" cx = \"46%\" cy = \"36%\" r = \"72%\"><stop offset = \"0%\" stop-color = \"#132037\"/><stop offset = \"65%\" stop-color = \"#0b1324\"/><stop offset = \"100%\" stop-color = \"#070d19\"/></radialGradient>"
		: "<radialGradient id = \"hm_atlas_canvas_bg\" cx = \"46%\" cy = \"36%\" r = \"72%\"><stop offset = \"0%\" stop-color = \"#f6eed8\"/><stop offset = \"62%\" stop-color = \"#e7d8b5\"/><stop offset = \"100%\" stop-color = \"#d4be90\"/></radialGradient>";
	const net_Col = focus_Net ? focus_Net.color : "#38bdf8";
	const parts = [];
	parts.push("<defs>"
		+ atlas_Canvas_Grad
		+ "<radialGradient id = \"hm_atlas_airship_aura\" cx = \"50%\" cy = \"50%\" r = \"50%\">"
		+ "<stop offset = \"0%\" stop-color = \"#f97316\" stop-opacity = \"0.80\"/>"
		+ "<stop offset = \"48%\" stop-color = \"#f59e0b\" stop-opacity = \"0.48\"/>"
		+ "<stop offset = \"80%\" stop-color = \"#fb923c\" stop-opacity = \"0.18\"/>"
		+ "<stop offset = \"100%\" stop-color = \"#f97316\" stop-opacity = \"0\"/>"
		+ "</radialGradient>"
		+ "<radialGradient id = \"hm_atlas_tp_glow\" cx = \"50%\" cy = \"50%\" r = \"50%\">"
		+ "<stop offset = \"0%\" stop-color = \"#a855f7\" stop-opacity = \"0.82\"/>"
		+ "<stop offset = \"54%\" stop-color = \"#6366f1\" stop-opacity = \"0.50\"/>"
		+ "<stop offset = \"82%\" stop-color = \"#8b5cf6\" stop-opacity = \"0.20\"/>"
		+ "<stop offset = \"100%\" stop-color = \"#8b5cf6\" stop-opacity = \"0\"/>"
		+ "</radialGradient>"
		+ atlas_Void.defs
		+ "<marker id = \"hm_World_Arrow\" viewBox = \"0 0 10 10\" refX = \"8\" refY = \"5\" markerWidth = \"6\" markerHeight = \"6\" orient = \"auto-start-reverse\">"
		+ "<path d = \"M 0 1 L 10 5 L 0 9 z\" fill = \"#f59e0b\"/>"
		+ "</marker>"
		+ "</defs>");

	// 0. DDO-style shadowy outer void + bounded World Atlas canvas backdrop (smoothly revealed when panning at 100%+ zoom)
	if(atlas_Void.under) { parts.push(atlas_Void.under); }
	parts.push("<rect x = \"0\" y = \"0\" width = \"" + vb.width + "\" height = \"" + vb.height + "\" fill = \"url(#hm_atlas_canvas_bg)\" pointer-events = \"none\"/>");
	if(atlas_Void.over) { parts.push(atlas_Void.over); }

	// 1. Stylized geographic region panels + Cartography backdrop + Compass Rose
	for(let i = 0; i < DDO_WORLD_ATLAS_REGIONS.length; i++)
	{
		const r = DDO_WORLD_ATLAS_REGIONS[i];
		parts.push("<rect class = \"hm_Atlas_Region " + r.cls + "\" x = \"" + r.x + "\" y = \"" + r.y + "\" width = \"" + r.w + "\" height = \"" + r.h + "\" rx = \"12\"/>");
		parts.push("<text class = \"hm_Atlas_Region_Title\" x = \"" + (r.x + 12) + "\" y = \"" + (r.y + 18) + "\">" + escape_HTML_Attribute(r.label) + "</text>");
	}
	if(typeof render_World_Atlas_Cartography_Backdrop_SVG === "function")
	{
		parts.push(render_World_Atlas_Cartography_Backdrop_SVG());
	}
	// 8-point DDO-style compass rose in Eberron's open northeast sky (Marketplace North = UP)
	parts.push("<g class = \"hm_Atlas_Compass\" transform = \"translate(1038, 66)\">"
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
		+ "</g>");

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
	// One-way arcs render as SOLID lines with Priority 1 (End) → Priority 2 (Start) → Priority 3 (Periodic) directional arrows!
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

		let g = "<g class = \"hm_Atlas_Node " + type_Cls + " tier_" + size_Tier + " " + heat_Cls + net_Focus_Cls + (st.has_Detailed_Map ? " has_Detail_Map" : (st.has_NavGrid_Ready ? " has_Terrain_Ready" : "")) + (st.is_Current ? " is_Current_Hub" : "") + (is_Sel ? " is_Selected" : "") + "\" data-atlas-id = \"" + escape_HTML_Attribute(n.id) + "\" onclick = \"on_World_Atlas_Node_Clicked('" + safe_ID + "')\" onmouseenter = \"show_World_Atlas_Node_Tooltip(event, '" + safe_ID + "')\" onmousemove = \"move_World_Atlas_Tooltip(event)\" onmouseleave = \"hide_World_Atlas_Tooltip()\">";

		const net_Ring_R = r + (is_Condensed ? 7.4 : 5.5);
		let radial_Arrow_Mode = "";
		let radial_Out_Col = "";
		let radial_In_Col = "";
		const is_Airship_Hero_Aura = Boolean(focus_Net && focus_Net.key === "airship" && n.id === "__Guild_Airship__" && is_Airship_Owned);

		if(is_Airship_Hero_Aura)
		{
			// Prominent multi-layered glowing orange aura on the Guild Airship node itself!
			g += "<circle class = \"hm_Atlas_Airship_Aura_Glow\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + (r + 27.0).toFixed(1) + "\" fill = \"url(#hm_atlas_airship_aura)\"/>";
			g += "<circle class = \"hm_Atlas_Airship_Aura_Ring\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + (r + 12.5).toFixed(1) + "\"/>";
		}

		if(is_TP_Avail)
		{
			// Luminous purple/indigo glow aura behind currently available Teleportation hubs (matches purple teleport lines!)
			g += "<circle class = \"hm_Atlas_TP_Glow_Aura\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + (net_Ring_R + 13.5).toFixed(1) + "\" fill = \"url(#hm_atlas_tp_glow)\"/>";
		}

		if(in_Focus_Net)
		{
			const mem_Obj = mem_Obj_Pre;
			let ring_Col = net_Col;
			let ring_Cls = "hm_Atlas_Net_Ring";
			if(is_TP_View)
			{
				if(is_TP_Avail)
				{
					ring_Col = is_Dark_Atlas ? "#c084fc" : "#8b5cf6";
					ring_Cls = "hm_Atlas_Net_Ring is_TP_Glow";
				}
				else
				{
					ring_Col = is_Dark_Atlas ? "rgba(148, 163, 184, 0.58)" : "rgba(100, 116, 139, 0.62)";
					ring_Cls = "hm_Atlas_Net_Ring is_TP_Muted";
				}
			}
			else if(focus_Net.key === "teleporter" && mem_Obj)
			{
				const is_Ship_TP_Avail = !air_St || air_St.available;
				const purp_Out = is_Ship_TP_Avail ? (is_Dark_Atlas ? "#c084fc" : "#9333ea") : "rgba(148, 163, 184, 0.58)";
				const cyan_In  = is_Dark_Atlas ? "#22d3ee" : "#06b6d4";
				ring_Col = is_Ship_TP_Avail
					? ((mem_Obj.role === "outbound") ? purp_Out : (mem_Obj.role === "inbound" ? cyan_In : "#38bdf8"))
					: (is_Dark_Atlas ? "rgba(148, 163, 184, 0.55)" : "rgba(100, 116, 139, 0.60)");
				ring_Cls = is_Ship_TP_Avail ? "hm_Atlas_Net_Ring" : "hm_Atlas_Net_Ring is_TP_Muted";
				radial_Out_Col = purp_Out;
				radial_In_Col  = cyan_In;
				radial_Arrow_Mode = (mem_Obj.role === "outbound") ? "out" : (mem_Obj.role === "inbound" ? "in" : "both");
			}
			else if(focus_Net.key === "airship" && mem_Obj)
			{
				const is_Node_Avail = Boolean(air_St ? air_St.available : is_Airship_Owned);
				const orange_Border = is_Dark_Atlas ? "#fb923c" : "#f97316";
				const blue_Pick     = is_Dark_Atlas ? "#60a5fa" : "#2563eb";
				const red_Drop      = is_Dark_Atlas ? "#f87171" : "#dc2626";
				const muted_Col     = is_Dark_Atlas ? "rgba(148, 163, 184, 0.55)" : "rgba(100, 116, 139, 0.62)";
				ring_Col = is_Node_Avail ? orange_Border : muted_Col;
				ring_Cls = is_Airship_Hero_Aura ? "hm_Atlas_Net_Ring is_Airship_Focus" : (is_Node_Avail ? "hm_Atlas_Net_Ring" : "hm_Atlas_Net_Ring is_TP_Muted");
				radial_Out_Col = is_Node_Avail ? blue_Pick : muted_Col;
				radial_In_Col  = is_Node_Avail ? red_Drop : muted_Col;
				if(mem_Obj.role === "board_only") { radial_Arrow_Mode = "out"; }
				else if(mem_Obj.role === "dropoff") { radial_Arrow_Mode = "in"; }
				else if(mem_Obj.role === "tower") { radial_Arrow_Mode = "both"; }
			}
			g += "<circle class = \"" + ring_Cls + "\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + net_Ring_R.toFixed(1) + "\" stroke = \"" + ring_Col + "\"/>";
			if(radial_Arrow_Mode && typeof render_World_Atlas_Radial_Arrows_SVG === "function")
			{
				g += render_World_Atlas_Radial_Arrows_SVG(n.x, n.y, net_Ring_R - 0.8, radial_Arrow_Mode, radial_Out_Col, radial_In_Col);
			}
		}
		if(heat_Cls === "is_Hot" && (st.qualifying_Count >= 10 || st.best_WT >= 4.0))
		{
			const aura_R = r + Math.min(11, 4 + Math.round(st.qualifying_Count * 0.32));
			g += "<circle class = \"hm_Atlas_Heat_Aura\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + aura_R + "\"/>";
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
	svg_El.innerHTML = parts.join("");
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
					const safe_H = escape_HTML_Attribute(rp.atlas_ID).replace(/'/g, "\\'");
					const map_Tag = (st && st.has_Detailed_Map) ? " 🗺" : "";
					const lvl_Tag = "L" + rp.level_Start + (rp.level_End > rp.level_Start ? ("–" + rp.level_End) : "");
					const svc_Tags = Array.isArray(rp.services) && rp.services.length > 0
						? (" " + rp.services.map(sv => sv.service_Kind === "trainer" ? "🎓" : (sv.service_Kind === "bank" || sv.service_Kind === "start_prep" ? "🏦" : (sv.service_Kind === "airship_buff" ? "⛵" : (sv.service_Kind === "favor_pickup" ? "🏆" : (sv.service_Kind === "saga_claim" ? "📜" : "💰"))))).slice(0, 3).join(""))
						: "";
					return "<button type = \"button\" class = \"hm_Route_Step_Chip\" onclick = \"open_World_Atlas_Pass_On_Hub_Map('" + safe_H + "', " + rp.pass_Index + ")\" title = \"Pass #" + rp.pass_Num + ": " + rp.quests.length + " quests (" + lvl_Tag + ")" + (rp.exit_Next_Hub ? (" · Exit → " + rp.exit_Next_Hub + " via " + (rp.exit_Method || "Transit")) : "") + "\"><span class = \"hm_Step_Num\">" + rp.pass_Num + "</span> " + escape_HTML_Attribute(rp.hub) + " <span class = \"hm_Step_Dist\">(" + lvl_Tag + "·" + rp.quests.length + "q" + svc_Tags + ")</span>" + map_Tag + "</button>";
				}).join("<span class = \"hm_Route_Arrow_Txt\">→</span>");
		}
		else if(route_Info.hubs.length > 0)
		{
			strip_El.style.display = "flex";
			strip_El.innerHTML = "<span class = \"hm_Route_Start_Tag\">Session Route (" + escape_HTML_Attribute(route_Info.label) + "):</span>"
				+ route_Info.hubs.map((hid, idx) =>
				{
					const st = stats_Map.get(hid);
					const safe_H = escape_HTML_Attribute(hid).replace(/'/g, "\\'");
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
	const target_Map_ID = (typeof DDO_HUB_MAP_DATA !== "undefined")
		? ((node && node.default_Map_ID && DDO_HUB_MAP_DATA[node.default_Map_ID])
			? node.default_Map_ID
			: (DDO_HUB_MAP_DATA[node_ID]
				? node_ID
				: (node && Array.isArray(node.sub_Zones) ? (node.sub_Zones.find(sz => Boolean(DDO_HUB_MAP_DATA[sz])) || "") : "")))
		: "";
	if(target_Map_ID)
	{
		active_Hub_Map_Key = target_Map_ID;
		active_Hub_Map_View_Layer = "hub";
		active_Hub_Map_Custom_Start_Pt = null;
		active_Hub_Map_Selected_Quest = "";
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
			return "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"active_Hub_Map_Key='" + safe_M + "';active_Hub_Map_View_Layer='hub';render_Hub_Map_Tab();\">Open " + escape_HTML_Attribute(mz) + "</button>";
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
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"set_World_Atlas_Current_Hub('" + safe_ID + "')\">Set as Current Hub</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"filter_Table_To_World_Atlas_Hub('" + safe_ID + "')\">Filter Table to Hub</button>"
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
				const ship_Col = ship_St.available ? "#f59e0b" : "#94a3b8";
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

function move_World_Atlas_Tooltip(ev)
{
	const tip = document.getElementById("hm_World_Hover_Tooltip");
	const vp = document.getElementById("hm_World_Viewport");
	if(!tip || !vp || tip.style.display === "none") { return; }
	const rect = vp.getBoundingClientRect();
	let x = ev.clientX - rect.left + 14;
	let y = ev.clientY - rect.top + 14;
	const tw = tip.offsetWidth || 280;
	const th = tip.offsetHeight || 140;
	if(x + tw > rect.width - 8) { x = Math.max(8, ev.clientX - rect.left - tw - 14); }
	if(y + th > rect.height - 8) { y = Math.max(8, ev.clientY - rect.top - th - 14); }
	tip.style.left = x + "px";
	tip.style.top = y + "px";
}

function hide_World_Atlas_Tooltip()
{
	const tip = document.getElementById("hm_World_Hover_Tooltip");
	if(tip) { tip.style.display = "none"; }
	const hover_Ov = document.getElementById("hm_Atlas_Hover_Overlay");
	if(hover_Ov) { hover_Ov.innerHTML = ""; }
	clear_World_Atlas_Hover_Highlight();
}

