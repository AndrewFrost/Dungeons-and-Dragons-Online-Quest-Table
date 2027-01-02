/* Table rendering, column resizing, sorting, row edits, chest cards, and shared floating item tooltip */

function populate_Timing_Profile_Dropdown_Options()
{
	active_Timing_Profile_Dropdown_Element.replaceChildren();
	new_Timing_Profile_Source_Dropdown_Element.replaceChildren();
	for(let i = 0; i < timing_Profile_Names.length; i++)
	{
		let active_Option = document.createElement("option");
		active_Option.value = timing_Profile_Names[i];
		active_Option.textContent = timing_Profile_Names[i];
		active_Timing_Profile_Dropdown_Element.appendChild(active_Option);

		let source_Option = document.createElement("option");
		source_Option.value = timing_Profile_Names[i];
		source_Option.textContent = timing_Profile_Names[i];
		new_Timing_Profile_Source_Dropdown_Element.appendChild(source_Option);
	}
	active_Timing_Profile_Dropdown_Element.value = active_Timing_Profile_Name;
	rename_Timing_Profile_Name_Input_Box_Element.value = active_Timing_Profile_Name;
}

let col_Drag_Source_Name = "";
let col_Drop_Indicator_El = null;
let col_Drop_Target_State = null;

function ensure_Col_Drop_Indicator()
{
	if(col_Drop_Indicator_El) { return col_Drop_Indicator_El; }
	col_Drop_Indicator_El = document.createElement("div");
	col_Drop_Indicator_El.id = "col_Drop_Indicator";
	col_Drop_Indicator_El.style.display = "none";
	col_Drop_Indicator_El.innerHTML = "<div class = \"col_Drop_Caret_Top\"></div><div class = \"col_Drop_Line\"></div><div class = \"col_Drop_Caret_Bot\"></div>";
	document.body.appendChild(col_Drop_Indicator_El);
	return col_Drop_Indicator_El;
}

function hide_Col_Drop_Indicator()
{
	if(col_Drop_Indicator_El) { col_Drop_Indicator_El.style.display = "none"; }
	col_Drop_Target_State = null;
	if(table_Header_Row_Element)
	{
		for(let i = 0; i < table_Header_Row_Element.children.length; i++)
		{
			table_Header_Row_Element.children[i].classList.remove("is_Col_Dragging", "is_Col_Drop_Left", "is_Col_Drop_Right");
		}
	}
}

function position_Col_Drop_Indicator(target_TH, insert_After)
{
	const ind = ensure_Col_Drop_Indicator();
	const th_Rect = target_TH.getBoundingClientRect();
	const table_El = get_Table_Element();
	const tbl_Rect = table_El ? table_El.getBoundingClientRect() : th_Rect;
	const x = Math.round(insert_After ? th_Rect.right : th_Rect.left);
	const top_Y = Math.max(0, Math.round(th_Rect.top));
	const bot_Y = Math.min(window.innerHeight - 4, Math.round(Math.max(th_Rect.bottom + 80, tbl_Rect.bottom)));
	const h = Math.max(44, bot_Y - top_Y);
	ind.style.left = (x - 2) + "px";
	ind.style.top = top_Y + "px";
	ind.style.height = h + "px";
	ind.style.display = "block";
}

function rebuild_Column_Index_Maps()
{
	column_Name_To_Array_Index = {};
	index_To_Column_Name_Array = [];
	for(let i = 0; i < column_Properties.length; i++)
	{
		column_Name_To_Array_Index[column_Properties[i].name] = i;
		index_To_Column_Name_Array.push(column_Properties[i].name);
	}
}

function reorder_Table_Column(from_Col_Name, to_Col_Name, insert_After, skip_Dirty = false)
{
	if(!from_Col_Name || !to_Col_Name || from_Col_Name === to_Col_Name) { return false; }
	const from_Idx = column_Name_To_Array_Index[from_Col_Name];
	const raw_To_Idx = column_Name_To_Array_Index[to_Col_Name];
	if(from_Idx === undefined || raw_To_Idx === undefined) { return false; }

	let target_Idx = insert_After ? (raw_To_Idx + 1) : raw_To_Idx;
	if(from_Idx < target_Idx) { target_Idx--; }
	if(target_Idx === from_Idx) { return false; }

	const sort_Col_Name = index_To_Column_Name_Array[current_Sort_Selection] || "level";
	const lazy_Names = new Set();
	if(typeof lazy_Column_Needs_Hydration !== "undefined")
	{
		for(const li of lazy_Column_Needs_Hydration)
		{
			if(index_To_Column_Name_Array[li]) { lazy_Names.add(index_To_Column_Name_Array[li]); }
		}
	}

	// 1. Reorder column_Properties & rebuild name<->index maps
	const moved_Prop = column_Properties.splice(from_Idx, 1)[0];
	column_Properties.splice(target_Idx, 0, moved_Prop);
	rebuild_Column_Index_Maps();

	// 2. Remap current_Sort_Selection & lazy hydration indices
	if(column_Name_To_Array_Index[sort_Col_Name] !== undefined)
	{
		current_Sort_Selection = column_Name_To_Array_Index[sort_Col_Name];
	}
	if(typeof lazy_Column_Needs_Hydration !== "undefined")
	{
		lazy_Column_Needs_Hydration.clear();
		for(const ln of lazy_Names)
		{
			if(column_Name_To_Array_Index[ln] !== undefined) { lazy_Column_Needs_Hydration.add(column_Name_To_Array_Index[ln]); }
		}
	}

	// 3. Move <col> in colgroup and <th> in header row
	const col_Grp = document.getElementById("table_Col_Group");
	if(col_Grp && col_Grp.children.length === column_Properties.length)
	{
		const moved_Col = col_Grp.children[from_Idx];
		const ref_Col = col_Grp.children[target_Idx + (from_Idx < target_Idx ? 1 : 0)] || null;
		if(moved_Col) { col_Grp.insertBefore(moved_Col, ref_Col); }
	}
	if(table_Header_Row_Element && table_Header_Row_Element.children.length === column_Properties.length)
	{
		const moved_TH = table_Header_Row_Element.children[from_Idx];
		const ref_TH = table_Header_Row_Element.children[target_Idx + (from_Idx < target_Idx ? 1 : 0)] || null;
		if(moved_TH) { table_Header_Row_Element.insertBefore(moved_TH, ref_TH); }
	}

	// 4. Move <td> in every rendered table row
	const n_Rows = table_Row_Elements.length;
	for(let r = 0; r < n_Rows; r++)
	{
		const tr = table_Row_Elements[r];
		if(!tr || tr.children.length <= Math.max(from_Idx, target_Idx)) { continue; }
		const moved_TD = tr.children[from_Idx];
		const ref_TD = tr.children[target_Idx + (from_Idx < target_Idx ? 1 : 0)] || null;
		if(moved_TD) { tr.insertBefore(moved_TD, ref_TD); }
	}

	// 5. Sync CSS visibility, widths, and Hub Map live row preview
	if(typeof sync_Table_Column_Visibility_CSS === "function") { sync_Table_Column_Visibility_CSS(); }
	recalculate_Table_Width();
	if(typeof schedule_Hub_Map_Live_Row_Refresh === "function") { schedule_Hub_Map_Live_Row_Refresh(); }
	if(typeof user_State !== "undefined" && user_State)
	{
		user_State.column_Order = column_Properties.map(c => c.name);
	}
	if(!skip_Dirty && typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	return true;
}

function apply_Saved_Column_Order(order_Names)
{
	if(!Array.isArray(order_Names) || order_Names.length === 0) { return; }
	const by_Name = new Map();
	for(let i = 0; i < column_Properties.length; i++) { by_Name.set(column_Properties[i].name, column_Properties[i]); }
	const next_Props = [];
	const seen = new Set();
	for(let i = 0; i < order_Names.length; i++)
	{
		const nm = String(order_Names[i] || "");
		if(by_Name.has(nm) && !seen.has(nm))
		{
			next_Props.push(by_Name.get(nm));
			seen.add(nm);
		}
	}
	for(let i = 0; i < column_Properties.length; i++)
	{
		if(!seen.has(column_Properties[i].name)) { next_Props.push(column_Properties[i]); }
	}
	let changed = false;
	for(let i = 0; i < next_Props.length; i++)
	{
		if(next_Props[i] !== column_Properties[i]) { changed = true; break; }
	}
	if(!changed) { return; }

	const sort_Col_Name = index_To_Column_Name_Array[current_Sort_Selection] || "level";
	if(table_Body_Loaded === true && table_Row_Elements.length > 0)
	{
		const old_Idx_By_Name = Object.assign({}, column_Name_To_Array_Index);
		column_Properties.length = 0;
		for(let i = 0; i < next_Props.length; i++) { column_Properties.push(next_Props[i]); }
		rebuild_Column_Index_Maps();
		if(column_Name_To_Array_Index[sort_Col_Name] !== undefined) { current_Sort_Selection = column_Name_To_Array_Index[sort_Col_Name]; }
		if(table_Header_Row_Element && table_Header_Row_Element.children.length === column_Properties.length)
		{
			const th_By_Name = new Map();
			for(let i = 0; i < table_Header_Row_Element.children.length; i++)
			{
				const th = table_Header_Row_Element.children[i];
				th_By_Name.set(th.dataset.colName, th);
			}
			const frag = document.createDocumentFragment();
			for(let i = 0; i < column_Properties.length; i++)
			{
				const th = th_By_Name.get(column_Properties[i].name);
				if(th) { frag.appendChild(th); }
			}
			table_Header_Row_Element.appendChild(frag);
		}
		for(let r = 0; r < table_Row_Elements.length; r++)
		{
			const tr = table_Row_Elements[r];
			if(!tr || tr.children.length !== column_Properties.length) { continue; }
			const orig_Cells = Array.from(tr.children);
			const frag = document.createDocumentFragment();
			for(let i = 0; i < column_Properties.length; i++)
			{
				const oi = old_Idx_By_Name[column_Properties[i].name];
				if(oi !== undefined && orig_Cells[oi]) { frag.appendChild(orig_Cells[oi]); }
			}
			tr.appendChild(frag);
		}
		if(typeof sync_Table_Column_Visibility_CSS === "function") { sync_Table_Column_Visibility_CSS(); }
		recalculate_Table_Width();
		if(typeof schedule_Hub_Map_Live_Row_Refresh === "function") { schedule_Hub_Map_Live_Row_Refresh(); }
	}
	else
	{
		column_Properties.length = 0;
		for(let i = 0; i < next_Props.length; i++) { column_Properties.push(next_Props[i]); }
		rebuild_Column_Index_Maps();
		if(column_Name_To_Array_Index[sort_Col_Name] !== undefined) { current_Sort_Selection = column_Name_To_Array_Index[sort_Col_Name]; }
		generate_Table_Headers();
	}
}

function reset_Column_Order_To_Default()
{
	if(typeof DEFAULT_COLUMN_ORDER_NAMES === "undefined" || !Array.isArray(DEFAULT_COLUMN_ORDER_NAMES)) { return; }
	apply_Saved_Column_Order(DEFAULT_COLUMN_ORDER_NAMES);
	if(typeof user_State !== "undefined" && user_State) { user_State.column_Order = null; }
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof show_Toast_Message === "function") { show_Toast_Message("Column order restored to default."); }
}

function attach_Column_Drag_Handlers(header_El)
{
	header_El.draggable = true;
	header_El.classList.add("is_Draggable_Header");
	header_El.addEventListener("dragstart", function(ev)
	{
		if(ev.target && ev.target.classList && ev.target.classList.contains("column_Resize_Handle"))
		{
			ev.preventDefault();
			return;
		}
		col_Drag_Source_Name = header_El.dataset.colName || "";
		if(!col_Drag_Source_Name) { ev.preventDefault(); return; }
		header_El.classList.add("is_Col_Dragging");
		try
		{
			ev.dataTransfer.effectAllowed = "move";
			ev.dataTransfer.setData("text/plain", col_Drag_Source_Name);
		}
		catch(_e) {}
	});
	header_El.addEventListener("dragover", function(ev)
	{
		if(!col_Drag_Source_Name) { return; }
		const target_Name = header_El.dataset.colName || "";
		if(!target_Name || target_Name === col_Drag_Source_Name)
		{
			if(col_Drop_Indicator_El) { col_Drop_Indicator_El.style.display = "none"; }
			col_Drop_Target_State = null;
			return;
		}
		ev.preventDefault();
		try { ev.dataTransfer.dropEffect = "move"; } catch(_e) {}
		const rect = header_El.getBoundingClientRect();
		const insert_After = ev.clientX > (rect.left + rect.width * 0.5);
		col_Drop_Target_State = { target_Name: target_Name, insert_After: insert_After };
		for(let i = 0; i < table_Header_Row_Element.children.length; i++)
		{
			const sib = table_Header_Row_Element.children[i];
			if(sib !== header_El) { sib.classList.remove("is_Col_Drop_Left", "is_Col_Drop_Right"); }
		}
		header_El.classList.toggle("is_Col_Drop_Left", !insert_After);
		header_El.classList.toggle("is_Col_Drop_Right", insert_After);
		position_Col_Drop_Indicator(header_El, insert_After);
	});
	header_El.addEventListener("drop", function(ev)
	{
		if(!col_Drag_Source_Name) { return; }
		ev.preventDefault();
		const src_Name = col_Drag_Source_Name;
		const st = col_Drop_Target_State;
		hide_Col_Drop_Indicator();
		col_Drag_Source_Name = "";
		if(st && st.target_Name && st.target_Name !== src_Name)
		{
			reorder_Table_Column(src_Name, st.target_Name, st.insert_After);
			suppress_Next_Header_Sort = true;
			setTimeout(function() { suppress_Next_Header_Sort = false; }, 60);
		}
	});
	header_El.addEventListener("dragend", function()
	{
		hide_Col_Drop_Indicator();
		col_Drag_Source_Name = "";
	});
}

const DEFAULT_COLUMN_WIDTHS_BY_NAME = {
	completed: 120, level: 68, adventure_Tier: 82, available_Adventure_Tiers: 130,
	adventure_Name: 265, adventure_Link: 140, adventure_Type: 115, adventure_Length: 88,
	location: 175, location_Link: 140, adventure_Pack: 185, adventure_Pack_Link: 140,
	patron: 160, chest_Properties: 260, available_Items: 265, saga_Contribution: 185,
	saga_Link: 140, saga_Experience: 90, base_Experience: 90, experience_Modifiers: 220,
	optional_Objectives: 440, monster_Kills: 320, total_Experience: 118, reaper_Experience: 82,
	total_Favor: 74, available_Favor: 74, collectables: 74, average_Sentient_Experience: 78,
	average_Reaper_Fragments: 78, custom_Weight: 74, cluster_Density: 76, total_Weight: 74,
	base_Time: 74, proximity_Time: 74, travel_Time: 74, total_Time: 74,
	total_Weight_Over_Time: 78, damage_Reduction_Information: 236, notes: 220,
	quest_Tags: 175, combat_Difficulty: 144, quest_Dangers: 124, average_Platinum: 88
};

function ensure_Modal_Mounted(modal_Id)
{
	let modal = document.getElementById(modal_Id);
	if(modal) { return modal; }
	const tpl = document.getElementById("tpl_" + modal_Id);
	if(tpl && tpl.content)
	{
		document.body.appendChild(tpl.content.cloneNode(true));
		tpl.remove();
		modal = document.getElementById(modal_Id);
	}
	return modal;
}

function generate_Table_Headers()
{
	table_Header_Row_Element.replaceChildren();	//Clear the temporary Table Headers
	const col_Grp = document.getElementById("table_Col_Group");
	if(col_Grp) { col_Grp.replaceChildren(); }
	for(let i = 0; i < column_Properties.length; i++)
	{
		const col_Name = column_Properties[i].name;
		if(col_Grp)
		{
			const col_El = document.createElement("COL");
			col_El.dataset.colName = col_Name;
			col_Grp.appendChild(col_El);
		}
		let new_Header = document.createElement("TH");
		new_Header.dataset.colName = col_Name;
		new_Header.textContent = column_Properties[i].display_Name;
		new_Header.dataset.text_content = new_Header.textContent;
		new_Header.tabIndex = 0;
		const col_Header_Hints = {
			damage_Reduction_Information: "Affinities — Enemy Damage Reductions, Immunities, Absorptions & Vulnerabilities",
			chest_Properties: "Chest Properties — Per-difficulty drop rates, bonus scaling behavior (Boosted / Flat / Inverted), Rare drops, and expansion Minor Artifact / Filigree bonus rolls",
			average_Sentient_Experience: "Sentient Experience — Expected Sentient XP per run from chest drop rates, item weights, feedability rules, Minor Artifact rolls, and Modern Filigree 5% 1k SXP Gems",
			average_Reaper_Fragments: "Reaper Fragments — Expected Reaper Forge crunch yield: (1% + 1%/skull) × per-item yield (2.0 standard slots / 0.75 Weapons, Orbs, Trinkets, Named Runearms & certain Helms / 0 ML≤2, Quivers, non-crunchable items, and non-Reaper chests). Hover any cell for breakdown",
			average_Platinum: "Platinum — Expected Platinum currency + junk/gem vendor value aggregated across all named & generic chests plus End Reward, scaled by your active Looting Style and Haggle skill"
		};
		new_Header.title = (col_Header_Hints[col_Name] || column_Properties[i].display_Name) + " — click to sort · drag header to reorder columns";
		new_Header.addEventListener("click", function()
		{
			if(typeof table_Body_Loaded !== "undefined" && table_Body_Loaded === true)
			{
				const idx = column_Name_To_Array_Index[new_Header.dataset.colName];
				if(idx !== undefined) { sort_Table(idx); }
			}
			else
			{
				console.warn("Table is not ready for sorting.");
			}
		});
		new_Header.addEventListener("keydown", function(event)
		{
			if(event.key === "Enter" || event.key === " ")
			{
				event.preventDefault();
				if(typeof table_Body_Loaded !== "undefined" && table_Body_Loaded === true)
				{
					const idx = column_Name_To_Array_Index[new_Header.dataset.colName];
					if(idx !== undefined) { sort_Table(idx); }
				}
			}
		});
		table_Header_Row_Element.appendChild(new_Header);

		// Add column type class
		if(column_Properties[i].type === "Alphabetical")
		{
			new_Header.classList.add("alphabetical_Column");
		}
		else if(column_Properties[i].type === "Numerical")
		{
			new_Header.classList.add("numerical_Column");
		}
		else if(column_Properties[i].type === "Object List")
		{
			new_Header.classList.add("object_List_Column");
		}

		// Add ascending/descending class
		if(column_Properties[i].ascending === 1)
		{
			new_Header.classList.add("ascending_Column");
		}
		else
		{
			new_Header.classList.add("descending_Column");
		}

		// Mark current sort selection
		if(i === current_Sort_Selection)
		{
			new_Header.classList.add("last_Sorted_Header");
		}

		const def_W = DEFAULT_COLUMN_WIDTHS_BY_NAME[col_Name] || 110;
		apply_Column_Width(i, def_W);

		attach_Column_Resize_Handle(new_Header, col_Name);
		attach_Column_Drag_Handlers(new_Header);
		new_Header.addEventListener("mouseenter", function()
		{
			new_Header.classList.toggle("is_Truncated", new_Header.scrollWidth > new_Header.clientWidth + 1);
		});
		new_Header.addEventListener("mouseleave", function()
		{
			new_Header.classList.remove("is_Truncated");
		});
		new_Header.addEventListener("focus", function()
		{
			new_Header.classList.toggle("is_Truncated", new_Header.scrollWidth > new_Header.clientWidth + 1);
		});
		new_Header.addEventListener("blur", function()
		{
			new_Header.classList.remove("is_Truncated");
		});
	}
	if(typeof sync_Table_Column_Visibility_CSS === "function")
	{
		sync_Table_Column_Visibility_CSS();
	}
}


let table_Body_Loaded = false;
let suppress_Next_Header_Sort = false;

function get_Table_Element()
{
	return table_Header_Row_Element.closest("table");
}

function apply_Column_Width(column_Index, width_Px)
{
	const th = table_Header_Row_Element.children[column_Index];
	if(!th)
	{
		return;
	}
	const clamped = Math.max(36, Math.round(width_Px));
	th.style.width = clamped + "px";
	th.style.minWidth = clamped + "px";
	th.style.maxWidth = clamped + "px";
	const col_Grp = document.getElementById("table_Col_Group");
	if(col_Grp && col_Grp.children[column_Index])
	{
		col_Grp.children[column_Index].style.width = clamped + "px";
	}
	if(column_Index === column_Name_To_Array_Index.monster_Kills && typeof schedule_Refit_Monster_Kills_Rows === "function")
	{
		schedule_Refit_Monster_Kills_Rows(clamped);
	}
}

function recalculate_Table_Width()
{
	const table_El = get_Table_Element();
	if(!table_El)
	{
		return;
	}
	let total = 0;
	for(let i = 0; i < table_Header_Row_Element.children.length; i++)
	{
		if(column_Properties[i] && column_Properties[i].visible === false)
		{
			continue;
		}
		const th = table_Header_Row_Element.children[i];
		total += parseFloat(th.style.width) || th.getBoundingClientRect().width;
	}
	if(total > 0)
	{
		table_El.style.width = Math.round(total) + "px";
	}
}

function lock_Visible_Column_Widths()
{
	const table_El = get_Table_Element();
	if(!table_El || table_El.dataset.columnsLocked === "1")
	{
		return;
	}
	const widths = [];
	for(let i = 0; i < table_Header_Row_Element.children.length; i++)
	{
		const th = table_Header_Row_Element.children[i];
		widths.push((column_Properties[i] && column_Properties[i].visible === false) ? 0 : th.getBoundingClientRect().width);
	}
	for(let i = 0; i < table_Header_Row_Element.children.length; i++)
	{
		if(widths[i] > 0)
		{
			apply_Column_Width(i, widths[i]);
		}
	}
	table_El.style.tableLayout = "fixed";
	table_El.dataset.columnsLocked = "1";
	table_El.classList.add("columns_Resized");
	recalculate_Table_Width();
}

function attach_Column_Resize_Handle(header_El, column_Name)
{
	const handle = document.createElement("span");
	handle.className = "column_Resize_Handle";
	handle.title = "Drag to resize column";
	handle.draggable = false;
	handle.addEventListener("click", function(event)
	{
		event.stopPropagation();
		event.preventDefault();
	});
	handle.addEventListener("mousedown", function(event)
	{
		if(event.button !== 0)
		{
			return;
		}
		event.stopPropagation();
		event.preventDefault();
		header_El.draggable = false;
		lock_Visible_Column_Widths();

		const start_X = event.clientX;
		const start_Width = parseFloat(header_El.style.width) || header_El.getBoundingClientRect().width;
		handle.classList.add("is_Resizing");
		document.body.style.cursor = "col-resize";

		function on_Mouse_Move(move_Event)
		{
			const cur_Idx = column_Name_To_Array_Index[header_El.dataset.colName || column_Name];
			if(cur_Idx === undefined) { return; }
			const delta = move_Event.clientX - start_X;
			apply_Column_Width(cur_Idx, start_Width + delta);
			recalculate_Table_Width();
		}

		function on_Mouse_Up()
		{
			document.removeEventListener("mousemove", on_Mouse_Move);
			document.removeEventListener("mouseup", on_Mouse_Up);
			handle.classList.remove("is_Resizing");
			document.body.style.cursor = "";
			header_El.draggable = true;
			const cur_Idx = column_Name_To_Array_Index[header_El.dataset.colName || column_Name];
			if(cur_Idx !== undefined)
			{
				record_Column_Width(cur_Idx, parseFloat(header_El.style.width) || header_El.getBoundingClientRect().width);
			}
			suppress_Next_Header_Sort = true;
			setTimeout(function()
			{
				suppress_Next_Header_Sort = false;
			}, 0);
		}

		document.addEventListener("mousemove", on_Mouse_Move);
		document.addEventListener("mouseup", on_Mouse_Up);
	});
	header_El.appendChild(handle);
}


const EXP_MOD_SHORT_LABELS = [
	"Delving", "First-Time", "Tome", "Daily", "Persistence", "Flawless",
	"Kills", "Traps", "Doors", "Breakables", "Ransack",
	"Over-Level", "Power-Level", "Reentry", "Late Entry", "Other"
];

let exp_Modifiers_Popover_Element = null;
let exp_Modifiers_Popover_Row_Index = -1;

function format_Exp_Modifier_Pct(val)
{
	const pct = Number(val || 0) * 100;
	const clean = Math.abs(pct - Math.round(pct)) < 0.05 ? String(Math.round(pct)) : pct.toFixed(1);
	return (pct > 0 ? "+" : "") + clean + "%";
}

function apply_Experience_Modifier_Edit_With_Undo(row_Idx, modifier_Index, next_Val)
{
	const row = table_Body_Array[row_Idx];
	if(!row || !Number.isFinite(next_Val)) { return; }
	const prev_Val = Number(row.experience_Modifiers[modifier_Index]);
	if(prev_Val === next_Val) { return; }
	if(typeof push_Undo_Action === "function")
	{
		const row_ID = get_Row_ID(row);
		const mod_Name = experience_Modifier_Names[modifier_Index] || ("Modifier #" + modifier_Index);
		push_Undo_Action("Edit " + mod_Name + " on " + row.adventure_Name, function()
		{
			const cur_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(row_ID) : row_Idx;
			if(cur_Idx === -1) { return; }
			set_Experience_Modifier(cur_Idx, modifier_Index, prev_Val);
			filter_Table_Rows({ skip_Proximity_Rebuild: true });
		});
	}
	set_Experience_Modifier(row_Idx, modifier_Index, next_Val);
	filter_Table_Rows({ skip_Proximity_Rebuild: true });
	mark_State_Dirty();
}

function build_Experience_Modifiers_HTML(row)
{
	const mods = Array.isArray(row.experience_Modifiers) ? row.experience_Modifiers : [];
	let net = 0;
	const pos_Parts = [];
	const neg_Parts = [];
	const tip_Lines = ["Click to edit all 16 Experience Modifiers:"];
	for(let j = 0; j < experience_Modifier_Names.length; j++)
	{
		const v = Number(mods[j] || 0);
		net += v;
		if(v !== 0)
		{
			const pct_Str = format_Exp_Modifier_Pct(v);
			const short_Lbl = EXP_MOD_SHORT_LABELS[j] || experience_Modifier_Names[j];
			if(v > 0) { pos_Parts.push(short_Lbl + " " + pct_Str); }
			else { neg_Parts.push(short_Lbl + " " + pct_Str); }
			tip_Lines.push("  " + experience_Modifier_Names[j] + ": " + pct_Str + " (" + v + ")");
		}
	}
	const ol_Pen = Number(mods[11] || 0) + Number(mods[12] || 0);
	const is_Zeroed = ol_Pen <= -1;
	const net_Text = is_Zeroed ? "0 XP (Over-Level Cap)" : ("Net " + format_Exp_Modifier_Pct(net));
	const net_Cls = is_Zeroed || net < 0 ? "exp_Mod_Net is_Neg" : (net > 0 ? "exp_Mod_Net is_Pos" : "exp_Mod_Net");
	const pos_HTML = pos_Parts.length > 0
		? ("<div class = \"exp_Mod_Line\">" + escape_HTML_Attribute(pos_Parts.join(" · ")) + "</div>")
		: (neg_Parts.length === 0 ? "<div class = \"exp_Mod_Line is_Empty\">No active modifiers</div>" : "");
	const neg_HTML = neg_Parts.length > 0
		? ("<div class = \"exp_Mod_Line is_Pen\">" + escape_HTML_Attribute(neg_Parts.join(" · ")) + "</div>")
		: "";
	return "<div class = \"exp_Mod_Summary_Cell\" role = \"button\" tabindex = \"0\" title = \"" + escape_HTML_Attribute(tip_Lines.join("\n")) + "\">"
		+ "<div class = \"exp_Mod_Top\"><span class = \"" + net_Cls + "\">" + escape_HTML_Attribute(net_Text) + "</span><span class = \"exp_Mod_Edit_Cue\" aria-hidden = \"true\">✎</span></div>"
		+ pos_HTML + neg_HTML + "</div>";
}

function refresh_Experience_Modifiers_Cell(row_Index)
{
	const row = table_Body_Array[row_Index];
	const tr = table_Row_Elements[row_Index];
	if(!row || !tr || column_Name_To_Array_Index.experience_Modifiers === undefined) { return; }
	const td = tr.children[column_Name_To_Array_Index.experience_Modifiers];
	if(td)
	{
		td.innerHTML = build_Experience_Modifiers_HTML(row);
	}
	if(exp_Modifiers_Popover_Row_Index === row_Index && exp_Modifiers_Popover_Element && exp_Modifiers_Popover_Element.style.display !== "none")
	{
		sync_Experience_Modifiers_Popover_Values(row);
	}
}

function sync_Experience_Modifiers_Popover_Values(row)
{
	if(!exp_Modifiers_Popover_Element || !row) { return; }
	const mods = Array.isArray(row.experience_Modifiers) ? row.experience_Modifiers : [];
	let net = 0;
	const inputs = exp_Modifiers_Popover_Element.querySelectorAll(".exp_Mod_Pop_Input");
	for(let j = 0; j < inputs.length; j++)
	{
		const v = Number(mods[j] || 0);
		net += v;
		if(document.activeElement !== inputs[j])
		{
			inputs[j].value = String(v);
		}
	}
	const ol_Pen = Number(mods[11] || 0) + Number(mods[12] || 0);
	const net_El = exp_Modifiers_Popover_Element.querySelector("#exp_Mod_Pop_Net");
	if(net_El)
	{
		net_El.textContent = (ol_Pen <= -1) ? "0 XP (Over-Level Cap)" : ("Net " + format_Exp_Modifier_Pct(net));
		net_El.className = "exp_Mod_Net " + ((ol_Pen <= -1 || net < 0) ? "is_Neg" : (net > 0 ? "is_Pos" : ""));
	}
}

function close_Experience_Modifiers_Popover()
{
	if(exp_Modifiers_Popover_Element)
	{
		exp_Modifiers_Popover_Element.style.display = "none";
	}
	exp_Modifiers_Popover_Row_Index = -1;
}

function open_Experience_Modifiers_Popover(trigger_El, row_Index)
{
	const row = table_Body_Array[row_Index];
	if(!row || !exp_Modifiers_Popover_Element) { return; }
	if(typeof close_Monster_Kills_Popover === "function") { close_Monster_Kills_Popover(); }
	if(typeof close_Collectables_Popover === "function") { close_Collectables_Popover(); }
	if(typeof close_Row_Difficulty_Popover === "function") { close_Row_Difficulty_Popover(); }
	exp_Modifiers_Popover_Row_Index = row_Index;
	const title_El = exp_Modifiers_Popover_Element.querySelector(".popover_Item_Title");
	if(title_El) { title_El.textContent = row.adventure_Tier + " L" + row.level + " " + row.adventure_Name; }
	sync_Experience_Modifiers_Popover_Values(row);
	exp_Modifiers_Popover_Element.style.display = "block";

	const rect = trigger_El.getBoundingClientRect();
	const pop_Rect = exp_Modifiers_Popover_Element.getBoundingClientRect();
	let left = rect.left;
	let top = rect.bottom + 4;
	if(left + pop_Rect.width > window.innerWidth - 10) { left = Math.max(8, window.innerWidth - pop_Rect.width - 10); }
	if(top + pop_Rect.height > window.innerHeight - 10) { top = Math.max(8, rect.top - pop_Rect.height - 4); }
	exp_Modifiers_Popover_Element.style.left = left + "px";
	exp_Modifiers_Popover_Element.style.top = top + "px";
}

function reset_Single_Row_Modifiers_To_Smart_Defaults(row_Index)
{
	const row = table_Body_Array[row_Index];
	if(!row) { return; }
	const row_ID = get_Row_ID(row);
	const prev_Mods = row.experience_Modifiers.slice();
	const base = BASE_ROWS_BY_ID.get(row_ID);
	const defaults = get_Default_Experience_Modifiers(row);
	if(base && Array.isArray(base.experience_Modifiers))
	{
		for(let qm = 6; qm <= 9; qm++)
		{
			defaults[qm] = Number(base.experience_Modifiers[qm] || 0);
		}
	}
	const apply_Mods = function(idx, target_Mods, recompute_Smart)
	{
		const r = table_Body_Array[idx];
		if(!r) { return; }
		const prev_Suppress = suppress_Modifier_Cascade;
		suppress_Modifier_Cascade = true;
		for(let m = 0; m < target_Mods.length; m++)
		{
			r.experience_Modifiers[m] = target_Mods[m];
		}
		if(recompute_Smart)
		{
			set_Delving_Bonus(idx);
			set_Tome_Of_Learning_Bonus(idx);
			set_Experience_Modifier(idx, experience_Modifier_Names_To_Array_Index["First-time Difficulty"], get_Default_First_Time_Difficulty_Bonus(r));
			set_Over_Level_Penalty(idx);
			set_Power_Leveling_Penalty(idx);
		}
		suppress_Modifier_Cascade = prev_Suppress;
		refresh_Experience_Modifiers_Cell(idx);
		recalculate_Row(idx, false);
		filter_Table_Rows({ skip_Proximity_Rebuild: true });
	};
	if(typeof push_Undo_Action === "function")
	{
		push_Undo_Action("Reset modifiers on " + row.adventure_Name, function()
		{
			const cur_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(row_ID) : row_Index;
			if(cur_Idx !== -1) { apply_Mods(cur_Idx, prev_Mods, false); }
		});
	}
	apply_Mods(row_Index, defaults, true);
	mark_State_Dirty();
}

function init_Experience_Modifiers_Popover()
{
	if(exp_Modifiers_Popover_Element) { return; }
	exp_Modifiers_Popover_Element = document.createElement("div");
	exp_Modifiers_Popover_Element.id = "exp_Modifiers_Popover";
	exp_Modifiers_Popover_Element.style.display = "none";

	let grid_HTML = "";
	for(let j = 0; j < experience_Modifier_Names.length; j++)
	{
		grid_HTML += "<label class = \"exp_Mod_Pop_Row\"><span>" + escape_HTML_Attribute(experience_Modifier_Names[j]) + "</span><input type = \"number\" class = \"exp_Mod_Pop_Input\" data-mod-idx = \"" + j + "\" step = \"0.05\"></label>";
	}
	exp_Modifiers_Popover_Element.innerHTML = "<div class = \"exp_Mod_Pop_Head\"><div class = \"popover_Item_Title\"></div><span id = \"exp_Mod_Pop_Net\" class = \"exp_Mod_Net\"></span></div>"
		+ "<div class = \"popover_Item_Hint\" style = \"margin-bottom: 6px;\">Decimal bonuses (e.g. <code>0.25</code> = +25%, <code>-0.1</code> = -10%). Changes apply immediately with Ctrl+Z Undo.</div>"
		+ "<div class = \"exp_Mod_Pop_Grid\">" + grid_HTML + "</div>"
		+ "<div class = \"mm_Pop_Footer\"><button type = \"button\" id = \"exp_Mod_Pop_Reset_Btn\" class = \"inline_Small_Button\">Smart Defaults</button><button type = \"button\" id = \"exp_Mod_Pop_Close_Btn\" class = \"inline_Small_Button\">Close</button></div>";
	document.body.appendChild(exp_Modifiers_Popover_Element);

	const inputs = exp_Modifiers_Popover_Element.querySelectorAll(".exp_Mod_Pop_Input");
	for(let j = 0; j < inputs.length; j++)
	{
		inputs[j].addEventListener("change", function(ev)
		{
			if(exp_Modifiers_Popover_Row_Index < 0) { return; }
			const m_Idx = Number(ev.target.dataset.modIdx);
			const next_Val = Number(ev.target.value);
			apply_Experience_Modifier_Edit_With_Undo(exp_Modifiers_Popover_Row_Index, m_Idx, next_Val);
		});
	}
	const reset_Btn = exp_Modifiers_Popover_Element.querySelector("#exp_Mod_Pop_Reset_Btn");
	if(reset_Btn)
	{
		reset_Btn.addEventListener("click", function(ev)
		{
			ev.stopPropagation();
			if(exp_Modifiers_Popover_Row_Index >= 0)
			{
				reset_Single_Row_Modifiers_To_Smart_Defaults(exp_Modifiers_Popover_Row_Index);
			}
		});
	}
	const close_Btn = exp_Modifiers_Popover_Element.querySelector("#exp_Mod_Pop_Close_Btn");
	if(close_Btn) { close_Btn.addEventListener("click", close_Experience_Modifiers_Popover); }

	document.addEventListener("click", function(ev)
	{
		if(exp_Modifiers_Popover_Row_Index >= 0 && exp_Modifiers_Popover_Element && !exp_Modifiers_Popover_Element.contains(ev.target))
		{
			close_Experience_Modifiers_Popover();
		}
	});
}

function on_User_Optional_Checkbox_Change(checkbox_El, opt_Index)
{
	const row_Idx = get_Row_Index_From_Element(checkbox_El);
	const row = table_Body_Array[row_Idx];
	if(!row || !row.optional_Objectives || !row.optional_Objectives[opt_Index]) { return; }
	const prev_Inc = Boolean(row.optional_Objectives[opt_Index].included);
	const next_Inc = Boolean(checkbox_El.checked);
	if(prev_Inc !== next_Inc && typeof push_Undo_Action === "function")
	{
		const row_ID = get_Row_ID(row);
		const opt_Title = row.optional_Objectives[opt_Index].title || ("Optional #" + (opt_Index + 1));
		push_Undo_Action("Optional \"" + opt_Title.slice(0, 26) + "\" on " + row.adventure_Name, function()
		{
			const cur_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(row_ID) : row_Idx;
			if(cur_Idx === -1) { return; }
			set_Optional_Objective_Parameter(cur_Idx, opt_Index, "included", prev_Inc);
		});
	}
	set_Optional_Objective_Parameter(row_Idx, opt_Index, "included", next_Inc);
	mark_State_Dirty();
}

function build_Optional_Objectives_HTML(row)
{
	let max_Decimals = 0;
	const pct_Numbers = new Array(row.optional_Objectives.length);
	for(let j = 0; j < row.optional_Objectives.length; j++)
	{
		const raw_Pct = Number(row.optional_Objectives[j].value || 0) * 100;
		const rounded = (raw_Pct > 0 && raw_Pct < 1) ? Number(raw_Pct.toFixed(2)) : Number(raw_Pct.toFixed(1));
		pct_Numbers[j] = rounded;
		const dot_Index = String(rounded).indexOf(".");
		if(dot_Index !== -1)
		{
			max_Decimals = Math.max(max_Decimals, String(rounded).length - dot_Index - 1);
		}
	}

	let html = "";
	const is_Chal_Row = row.adventure_Type === "Challenge";
	const chal_At_Max = is_Chal_Row ? is_Challenge_At_Max_Level(row) : true;
	const chal_Max_Lvl = is_Chal_Row ? get_Challenge_Level_Bounds(row).max : 0;
	for(let j = 0; j < row.optional_Objectives.length; j++)
	{
		const opt = row.optional_Objectives[j];
		const star6_Locked = is_Chal_Row && is_Challenge_Star_6_Objective(opt) && !chal_At_Max;
		const escaped_Title = escape_HTML_Attribute(opt.title);
		const hover_Title = star6_Locked ? (escaped_Title + " — Unavailable below Max Challenge Level (L" + chal_Max_Lvl + ")") : escaped_Title;
		const pct_Text = (opt.flat_Experience !== undefined && opt.flat_Experience !== null) ? "Flat" : (pct_Numbers[j].toFixed(max_Decimals) + "%");
		const entry_Cls = star6_Locked ? "optional_Objective_Single_Entry is_Star6_Locked" : "optional_Objective_Single_Entry";
		const exp_Text = star6_Locked ? "(Max L" + chal_Max_Lvl + ")" : ("(" + opt.experience + " Exp)");
		html += "<span class = \"" + entry_Cls + "\"><span class = \"optional_Objective_Title\" title = \"" + hover_Title + "\">" + escaped_Title + "</span><span class = \"optional_Objective_Value\">" + pct_Text + "</span><span class = \"optional_Objective_Experience\">" + exp_Text + "</span><input type = \"checkbox\" onchange = \"on_User_Optional_Checkbox_Change(this, " + j + ")\" class = \"optional_Objective_Checkbox\"" + (opt.included === true && !star6_Locked ? " checked" : "") + (star6_Locked ? " disabled title = \"Requires Max Challenge Level L" + chal_Max_Lvl + "\"" : "") + "></span>";
	}
	return html;
}

table_Body_Element.addEventListener("click", function(event)
{
	if(table_Body_Loaded !== true) { return; }
	const td = event.target && event.target.closest ? event.target.closest("td") : null;
	if(!td || !table_Body_Element.contains(td)) { return; }
	if(td.cellIndex === column_Name_To_Array_Index.travel_Time)
	{
		const edit_Span = td.querySelector(".travel_Base_Editable");
		if(edit_Span && event.target !== edit_Span)
		{
			edit_Span.focus();
		}
	}
});

let active_Cell_Edit_Snapshot = null;

function read_Editable_Cell_Model_Value(row, col_Idx, travel_Mode, timing_Profile)
{
	if(col_Idx === column_Name_To_Array_Index.base_Time)
	{
		return row.base_Time ? row.base_Time[timing_Profile] : 0;
	}
	if(col_Idx === column_Name_To_Array_Index.travel_Time)
	{
		return travel_Mode === "dynamic"
			? row.hub_Door_Time
			: (row.travel_Time ? row.travel_Time[timing_Profile] : 0);
	}
	return row[index_To_Column_Name_Array[col_Idx]];
}

table_Body_Element.addEventListener("focusin", function(event)
{
	if(table_Body_Loaded !== true) { return; }
	const target = event.target;
	if(!target || !target.isContentEditable) { return; }
	const cell = target.closest("td");
	if(!cell || !table_Body_Element.contains(cell)) { return; }
	const row_Idx = get_Row_Index_From_Element(cell.parentNode);
	const row = table_Body_Array[row_Idx];
	if(!row) { return; }
	const travel_Mode = typeof get_Active_Travel_Time_Mode === "function" ? get_Active_Travel_Time_Mode() : "hybrid";
	const timing_Profile = active_Timing_Profile_Name;
	active_Cell_Edit_Snapshot = {
		row_ID: get_Row_ID(row),
		col_Idx: cell.cellIndex,
		travel_Mode: travel_Mode,
		timing_Profile: timing_Profile,
		prev_Value: read_Editable_Cell_Model_Value(row, cell.cellIndex, travel_Mode, timing_Profile),
		prev_Text: target.textContent
	};
});

table_Body_Element.addEventListener("focusout", function(event)
{
	if(!active_Cell_Edit_Snapshot) { return; }
	const snap = active_Cell_Edit_Snapshot;
	active_Cell_Edit_Snapshot = null;
	const cur_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(snap.row_ID) : -1;
	if(cur_Idx === -1) { return; }
	const row = table_Body_Array[cur_Idx];
	const cur_Val = read_Editable_Cell_Model_Value(row, snap.col_Idx, snap.travel_Mode, snap.timing_Profile);
	if(cur_Val === snap.prev_Value || (Number.isNaN(cur_Val) && Number.isNaN(snap.prev_Value))) { return; }
	if(typeof push_Undo_Action === "function")
	{
		const col_Label = (column_Properties[snap.col_Idx] && column_Properties[snap.col_Idx].title) ? column_Properties[snap.col_Idx].title : "Cell";
		push_Undo_Action("Edit " + col_Label + " on " + row.adventure_Name, function()
		{
			const r_Idx = get_Current_Row_Index_By_ID(snap.row_ID);
			if(r_Idx === -1) { return; }
			const r = table_Body_Array[r_Idx];
			const td = table_Row_Elements[r_Idx] && table_Row_Elements[r_Idx].children[snap.col_Idx];
			if(snap.col_Idx === column_Name_To_Array_Index.base_Time)
			{
				r.base_Time[snap.timing_Profile] = snap.prev_Value;
				if(td) { td.textContent = snap.prev_Value; }
				set_Total_Time(r_Idx);
				set_Total_Weight_Over_Time(r_Idx);
			}
			else if(snap.col_Idx === column_Name_To_Array_Index.travel_Time)
			{
				if(snap.travel_Mode === "dynamic")
				{
					if(snap.prev_Value === undefined) { delete r.hub_Door_Time; }
					else { r.hub_Door_Time = snap.prev_Value; }
				}
				else
				{
					r.travel_Time[snap.timing_Profile] = snap.prev_Value;
				}
				if(td)
				{
					const sp = td.querySelector(".travel_Base_Editable");
					if(sp) { sp.textContent = snap.prev_Text; }
					else { td.textContent = snap.prev_Text; }
					if(typeof build_Travel_Time_Cell_Tooltip === "function") { td.title = build_Travel_Time_Cell_Tooltip(r); }
				}
				set_Total_Time(r_Idx);
				set_Total_Weight_Over_Time(r_Idx);
			}
			else if(snap.col_Idx === column_Name_To_Array_Index.collectables || snap.col_Idx === column_Name_To_Array_Index.average_Sentient_Experience || snap.col_Idx === column_Name_To_Array_Index.average_Reaper_Fragments || snap.col_Idx === column_Name_To_Array_Index.custom_Weight)
			{
				r[index_To_Column_Name_Array[snap.col_Idx]] = snap.prev_Value;
				if(td) { td.textContent = snap.prev_Value; }
				set_Total_Weight(r_Idx);
				set_Total_Weight_Over_Time(r_Idx);
			}
			else
			{
				r[index_To_Column_Name_Array[snap.col_Idx]] = snap.prev_Value;
				if(td) { td.textContent = snap.prev_Text; }
				r._search_Text = build_Search_Text(r);
			}
			refresh_Row_Action_Buttons(r_Idx);
			filter_Table_Rows();
		});
	}
});

table_Body_Element.addEventListener("input", function(event)
{
	if(table_Body_Loaded !== true)
	{
		return;
	}
	if(event.target && event.target.classList && event.target.classList.contains("item_Obtained_Checkbox"))
	{
		return;
	}
	const cell = event.target.closest("td");
	if(!cell || !table_Body_Element.contains(cell))
	{
		return;
	}
	if(cell.cellIndex === column_Name_To_Array_Index.completed && !(event.target.classList && event.target.classList.contains("completed_Main_Checkbox")))
	{
		return;
	}
	const row = cell.parentNode;
	table_Data_Changed(get_Row_Index_From_Element(row), cell.cellIndex);
});

table_Body_Element.addEventListener("change", function(event)
{
	if(table_Body_Loaded !== true)
	{
		return;
	}
	if(event.target && event.target.classList && event.target.classList.contains("item_Obtained_Checkbox"))
	{
		set_Item_Obtained(event.target.dataset.itemKey, event.target.checked);
	}
});

function build_Search_Text(row)
{
	const mk_Names = row.monster_Kills ? Object.keys(row.monster_Kills).join(" ") : "";
	let bestiary_Text = "";
	const qid = (typeof get_Row_ID === "function") ? get_Row_ID(row) : ((row.adventure_Tier || "Heroic") + "::" + (row.adventure_Name || ""));
	if(typeof DEFAULT_QUEST_BESTIARY_ENEMIES !== "undefined" && Array.isArray(DEFAULT_QUEST_BESTIARY_ENEMIES[qid]))
	{
		const parts = [];
		const list = DEFAULT_QUEST_BESTIARY_ENEMIES[qid];
		for(let i = 0; i < list.length; i++)
		{
			if(list[i].g) { parts.push(list[i].g); }
			if(Array.isArray(list[i].n)) { parts.push(list[i].n.join(" ")); }
		}
		bestiary_Text = parts.join(" ");
	}
	const tag_Text = Array.isArray(row.quest_Tags) ? row.quest_Tags.join(" ") : "";
	let giver_Text = "";
	if(typeof QUEST_GIVER_META !== "undefined" && QUEST_GIVER_META[row.adventure_Name])
	{
		const gm = QUEST_GIVER_META[row.adventure_Name];
		giver_Text = [gm.g, gm.b, gm.e, gm.d].filter(Boolean).join(" ");
	}
	const dr_Text = (row.damage_Reduction_Information && row.damage_Reduction_Information !== "-")
		? row.damage_Reduction_Information
		: (typeof get_Quest_Modern_DR_Summary_Text === "function" ? get_Quest_Modern_DR_Summary_Text(row) : "");
	let danger_Text = "";
	if(typeof DEFAULT_QUEST_DANGERS !== "undefined" && Array.isArray(DEFAULT_QUEST_DANGERS[qid]))
	{
		const dl = DEFAULT_QUEST_DANGERS[qid];
		const dp = [];
		for(let i = 0; i < dl.length; i++)
		{
			const meta = (typeof QUEST_DANGER_CATALOG !== "undefined") ? QUEST_DANGER_CATALOG[dl[i].k] : null;
			if(meta) { dp.push(meta.label); }
			if(Array.isArray(dl[i].s)) { dp.push(dl[i].s.join(" ")); }
		}
		danger_Text = dp.join(" ");
	}
	return (row.adventure_Name + "\n" + row.location + "\n" + row.adventure_Pack + "\n" + row.saga_Contribution + "\n" + row.notes + "\n" + dr_Text + "\n" + mk_Names + "\n" + bestiary_Text + "\n" + tag_Text + "\n" + giver_Text + "\n" + danger_Text).toLowerCase();
}

function build_Quest_Giver_Tooltip_Text(row_Data)
{
	const lines = [];
	if(row_Data.location && row_Data.location !== "-") { lines.push("Location: " + row_Data.location); }
	if(typeof get_Location_Hub_Info === "function")
	{
		const hub = get_Location_Hub_Info(row_Data.location);
		if(hub && hub.hub && hub.hub !== "Other")
		{
			lines.push("Travel Hub: " + hub.hub + " (" + hub.realm + ")");
		}
	}
	if(typeof QUEST_GIVER_META !== "undefined" && QUEST_GIVER_META[row_Data.adventure_Name])
	{
		const gm = QUEST_GIVER_META[row_Data.adventure_Name];
		if(gm.g) { lines.push("Quest Giver: " + gm.g); }
		if(gm.b && gm.b !== gm.g) { lines.push("Bestower: " + gm.b); }
		if(gm.e) { lines.push("Entrance: " + gm.e); }
		if(gm.d) { lines.push("Dungeon: " + gm.d); }
	}
	return lines.join("\n");
}

function build_Quest_Tags_Cell_HTML(row_Data)
{
	const tags = Array.isArray(row_Data.quest_Tags) ? row_Data.quest_Tags : [];
	const parts = [];
	for(let i = 0; i < tags.length; i++)
	{
		const t = String(tags[i] || "").trim();
		if(!t) { continue; }
		const meta = (typeof QUEST_TAG_META_BY_NAME !== "undefined") ? QUEST_TAG_META_BY_NAME.get(t) : null;
		const cls = meta ? ("q_Tag_Pill " + meta.cls) : "q_Tag_Pill";
		const tip = meta ? meta.tip : ("Custom tag: " + t);
		if(t === "Puzzle" && (typeof lazy_Open_Puzzle_Solver === "function" || typeof open_Puzzle_Solver_Modal === "function"))
		{
			const safe_Q = escape_HTML_Attribute(row_Data.adventure_Name || "").replace(/'/g, "\\'");
			parts.push("<button type = \"button\" class = \"" + cls + " q_Tag_Puzzle_Btn\" onclick = \"lazy_Open_Puzzle_Solver('" + safe_Q + "')\" title = \"" + escape_HTML_Attribute(tip + " — Click to open the Interactive Puzzle Solver & Optimal Guide!") + "\">🧩 " + escape_HTML_Attribute(t) + "</button>");
		}
		else
		{
			parts.push("<span class = \"" + cls + "\" title = \"" + escape_HTML_Attribute(tip) + "\">" + escape_HTML_Attribute(t) + "</span>");
		}
	}
	parts.push("<button type = \"button\" class = \"inline_Small_Button q_Tag_Edit_Btn\" onclick = \"open_Quest_Tags_Popover(this)\" title = \"Edit quest tags\">+</button>");
	return "<div class = \"quest_Tags_Cell\">" + parts.join("") + "</div>";
}

function build_Combat_Difficulty_Cell_HTML(row_Data)
{
	const info = (typeof get_Effective_Combat_Difficulty === "function")
		? get_Effective_Combat_Difficulty(row_Data)
		: { rating: 2, score_100: 30, auto_Rating: 2, auto_Score_100: 30, is_Manual: false, label: "Standard", short: "30 Std", cls: "cd_Lvl_2", tip: "", reasons: [] };
	const prefix = info.is_Manual ? "" : "~";
	const tip_Lines = [
		"Combat Difficulty: " + info.score_100 + " / 100 (" + info.label + " · Tier " + info.rating + "/5)" + (info.is_Manual ? (" [Manual Override; Auto: " + info.auto_Score_100 + "/100]") : " [Objective Peer-Calibrated]"),
		info.tip,
		"Breakdown:\n• " + (info.reasons || []).join("\n• "),
		"Click to override tier (1–5) or reset to Auto."
	];
	return "<button type = \"button\" class = \"cd_Badge " + info.cls + (info.is_Manual ? " is_Manual" : "") + "\" onclick = \"open_Combat_Difficulty_Popover(this)\" title = \"" + escape_HTML_Attribute(tip_Lines.join("\n")) + "\">"
		+ "<span class = \"cd_Num\">" + prefix + info.score_100 + "</span>"
		+ "<span class = \"cd_Lbl\">" + escape_HTML_Attribute(info.label) + "</span>"
		+ "</button>";
}

let active_CD_Popover_Row_Index = -1;
function ensure_Combat_Difficulty_Popover_Element()
{
	let pop = document.getElementById("combat_Difficulty_Popover");
	if(pop) { return pop; }
	pop = document.createElement("div");
	pop.id = "combat_Difficulty_Popover";
	pop.className = "cd_Popover";
	pop.style.display = "none";
	document.body.appendChild(pop);
	document.addEventListener("mousedown", function(ev)
	{
		const p = document.getElementById("combat_Difficulty_Popover");
		if(!p || p.style.display === "none") { return; }
		if(!p.contains(ev.target) && (!ev.target || !ev.target.closest || !ev.target.closest(".cd_Badge")))
		{
			close_Combat_Difficulty_Popover();
		}
	});
	document.addEventListener("keydown", function(ev)
	{
		if(ev.key === "Escape") { close_Combat_Difficulty_Popover(); }
	});
	return pop;
}

function close_Combat_Difficulty_Popover()
{
	const pop = document.getElementById("combat_Difficulty_Popover");
	if(pop) { pop.style.display = "none"; }
	active_CD_Popover_Row_Index = -1;
}

function open_Combat_Difficulty_Popover(btn_El)
{
	const tr = btn_El ? btn_El.closest("tr") : null;
	const row_Index = tr ? Number(tr.dataset.rowIndex) : -1;
	if(!Number.isInteger(row_Index) || row_Index < 0 || !table_Body_Array[row_Index]) { return; }
	const row = table_Body_Array[row_Index];
	active_CD_Popover_Row_Index = row_Index;
	const info = get_Effective_Combat_Difficulty(row);
	const pop = ensure_Combat_Difficulty_Popover_Element();

	let btns = "";
	for(let r = 1; r <= 5; r++)
	{
		const meta = COMBAT_DIFFICULTY_LEVELS[r];
		const is_Cur = info.is_Manual && info.rating === r;
		const is_Auto_Mark = !info.is_Manual && info.auto_Rating === r;
		btns += "<button type = \"button\" class = \"cd_Pop_Choice " + meta.cls + (is_Cur || is_Auto_Mark ? " is_Selected" : "") + "\" onclick = \"set_Row_Combat_Difficulty_Override(" + row_Index + ", " + r + ")\">"
			+ "<strong>" + r + "</strong> " + escape_HTML_Attribute(meta.label) + (info.auto_Rating === r ? " <span class = \"cd_Auto_Hint\">(auto)</span>" : "")
			+ "</button>";
	}
	pop.innerHTML = "<div class = \"cd_Pop_Header\">" + escape_HTML_Attribute(row.adventure_Name) + "</div>"
		+ "<div class = \"cd_Pop_Reasons\">Auto (" + (info.auto_Score_100 || (info.auto_Rating * 20 - 10)) + "/100): " + escape_HTML_Attribute((info.reasons || []).join(" · ")) + "</div>"
		+ "<div class = \"cd_Pop_Grid\">" + btns + "</div>"
		+ "<div class = \"cd_Pop_Footer\">"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"set_Row_Combat_Difficulty_Override(" + row_Index + ", 0)\"" + (!info.is_Manual ? " disabled" : "") + ">Reset to Auto (~" + (info.auto_Score_100 || info.auto_Rating) + ")</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"close_Combat_Difficulty_Popover()\">Close</button>"
		+ "</div>";

	pop.style.display = "block";
	const rect = btn_El.getBoundingClientRect();
	const pw = pop.offsetWidth || 260;
	const ph = pop.offsetHeight || 190;
	let left = rect.left;
	let top = rect.bottom + 4;
	if(left + pw > window.innerWidth - 12) { left = Math.max(8, window.innerWidth - pw - 12); }
	if(top + ph > window.innerHeight - 12) { top = Math.max(8, rect.top - ph - 4); }
	pop.style.left = left + "px";
	pop.style.top = top + "px";
}

function set_Row_Combat_Difficulty_Override(row_Index, new_Rating)
{
	const row = table_Body_Array[row_Index];
	if(!row) { return; }
	const row_ID = get_Row_ID(row);
	const prev_Val = Number(row.combat_Difficulty_Override || 0);
	const next_Val = (Number.isInteger(new_Rating) && new_Rating >= 1 && new_Rating <= 5) ? new_Rating : 0;
	if(prev_Val === next_Val) { close_Combat_Difficulty_Popover(); return; }

	const apply_Val = (idx, val) =>
	{
		const r = table_Body_Array[idx];
		if(!r) { return; }
		if(val >= 1 && val <= 5) { r.combat_Difficulty_Override = val; }
		else { delete r.combat_Difficulty_Override; }
		const tr = table_Row_Elements[idx];
		const col_Idx = column_Name_To_Array_Index["combat_Difficulty"];
		if(tr && col_Idx !== undefined && tr.children[col_Idx])
		{
			tr.children[col_Idx].innerHTML = build_Combat_Difficulty_Cell_HTML(r);
		}
		filter_Table_Rows();
		if(typeof is_Hub_Map_Visible === "function" && is_Hub_Map_Visible() && typeof render_Hub_Map_Tab === "function")
		{
			render_Hub_Map_Tab();
		}
		mark_State_Dirty();
	};

	if(typeof push_Undo_Action === "function")
	{
		push_Undo_Action("Set Combat Difficulty on " + row.adventure_Name, function()
		{
			const cur_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(row_ID) : row_Index;
			if(cur_Idx !== -1) { apply_Val(cur_Idx, prev_Val); }
		});
	}
	apply_Val(row_Index, next_Val);
	close_Combat_Difficulty_Popover();
}

const DR_ICON_SVG = {
	// Vector silhouettes reference shared hidden SVG <symbol> defs (#dr_Icon_Sprite_Sheet in index.html)
	Bludgeon:   "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-bludgeon\"/></svg>",
	Slashing:   "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-slashing\"/></svg>",
	Piercing:   "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-piercing\"/></svg>",
	// Original DDO Floating Damage Text sprites (baked crisp outlines — zero runtime CSS filter cost)
	Fire:       "<img class = \"mm_DR_Sprite_Icon\" src = \"Images/Icons/DR/fire.png\" alt = \"\" aria-hidden = \"true\">",
	Elec:       "<img class = \"mm_DR_Sprite_Icon\" src = \"Images/Icons/DR/elec.png\" alt = \"\" aria-hidden = \"true\">",
	Cold:       "<img class = \"mm_DR_Sprite_Icon\" src = \"Images/Icons/DR/cold.png\" alt = \"\" aria-hidden = \"true\">",
	Acid:       "<img class = \"mm_DR_Sprite_Icon\" src = \"Images/Icons/DR/acid.png\" alt = \"\" aria-hidden = \"true\">",
	Poison:     "<img class = \"mm_DR_Sprite_Icon\" src = \"Images/Icons/DR/poison.png\" alt = \"\" aria-hidden = \"true\">",
	Sonic:      "<img class = \"mm_DR_Sprite_Icon\" src = \"Images/Icons/DR/sonic.png\" alt = \"\" aria-hidden = \"true\">",
	Force:      "<img class = \"mm_DR_Sprite_Icon\" src = \"Images/Icons/DR/force.png\" alt = \"\" aria-hidden = \"true\">",
	Light:      "<img class = \"mm_DR_Sprite_Icon\" src = \"Images/Icons/DR/light.png\" alt = \"\" aria-hidden = \"true\">",
	Elem:       "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-elem\"/></svg>",
	Adamantine: "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-adamantine\"/></svg>",
	Mithral:    "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-mithral\"/></svg>",
	ColdIron:   "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-coldiron\"/></svg>",
	Silver:     "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-silver\"/></svg>",
	Byeshk:     "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-byeshk\"/></svg>",
	Crystal:    "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-crystal\"/></svg>",
	Good:       "<img class = \"mm_DR_Sprite_Icon\" src = \"Images/Icons/DR/good.png\" alt = \"\" aria-hidden = \"true\">",
	Evil:       "<img class = \"mm_DR_Sprite_Icon\" src = \"Images/Icons/DR/evil.png\" alt = \"\" aria-hidden = \"true\">",
	Lawful:     "<img class = \"mm_DR_Sprite_Icon\" src = \"Images/Icons/DR/lawful.png\" alt = \"\" aria-hidden = \"true\">",
	Chaotic:    "<img class = \"mm_DR_Sprite_Icon\" src = \"Images/Icons/DR/chaotic.png\" alt = \"\" aria-hidden = \"true\">",
	Align:      "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-align\"/></svg>",
	Epic:       "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-epic\"/></svg>",
	Incorp:     "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-incorp\"/></svg>",
	Spell:      "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-spell\"/></svg>",
	Mantle:     "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-mantle\"/></svg>",
	Flat:       "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-flat\"/></svg>",
	Vuln:       "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-vuln\"/></svg>",
	Negative:   "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-dot-neg\"/></svg>",
	Positive:   "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-pos\"/></svg>",
	Rust:       "<svg class = \"mm_DR_Wpn_Icon\" viewBox = \"0 0 16 16\" aria-hidden = \"true\"><use href = \"#dri-rust\"/></svg>"
};

function get_DR_Pill_Visual_Class(bypass, kind)
{
	const b = String(bypass || "");
	if(kind === "vuln")   { return "mm_DR_Vuln"; }
	if(kind === "mantle") { return "mm_DR_Mantle"; }
	if(kind === "spell")  { return "mm_DR_Spell"; }
	if(kind === "incorp") { return "mm_DR_Incorp"; }
	if(kind === "unbypass") { return "mm_DR_Flat"; }
	if(kind === "phys")   { return "mm_DR_Phys"; }
	if(kind === "absorb")
	{
		if(/Fire/i.test(b))   { return "mm_DR_Absorb_Fire"; }
		if(/Elec/i.test(b))   { return "mm_DR_Absorb_Elec"; }
		if(/Cold/i.test(b))   { return "mm_DR_Absorb_Cold"; }
		if(/Acid/i.test(b))   { return "mm_DR_Absorb_Acid"; }
		if(/Poison/i.test(b)) { return "mm_DR_Absorb_Poison"; }
		if(/Force/i.test(b))  { return "mm_DR_Absorb_Force"; }
		if(/Elem/i.test(b))   { return "mm_DR_Absorb_Elem"; }
		return "mm_DR_Absorb";
	}
	if(kind === "imm")
	{
		if(/Fire/i.test(b))     { return "mm_DR_Imm_Fire"; }
		if(/Elec/i.test(b))     { return "mm_DR_Imm_Elec"; }
		if(/Cold/i.test(b))     { return "mm_DR_Imm_Cold"; }
		if(/Acid/i.test(b))     { return "mm_DR_Imm_Acid"; }
		if(/Poison/i.test(b))   { return "mm_DR_Imm_Poison"; }
		if(/Sonic/i.test(b))    { return "mm_DR_Imm_Sonic"; }
		if(/Force/i.test(b))    { return "mm_DR_Imm_Force"; }
		if(/Light/i.test(b))    { return "mm_DR_Imm_Light"; }
		if(/Align/i.test(b))    { return "mm_DR_Imm_Align"; }
		if(/\bGood\b/i.test(b)) { return "mm_DR_Imm_Good"; }
		if(/\bEvil\b/i.test(b)) { return "mm_DR_Imm_Evil"; }
		if(/Lawful/i.test(b))   { return "mm_DR_Imm_Lawful"; }
		if(/Chaotic/i.test(b))  { return "mm_DR_Imm_Chaotic"; }
		return "mm_DR_Imm";
	}
	if(kind === "mat")
	{
		if(/Adamantine/i.test(b)) { return "mm_DR_Mat_Adamantine"; }
		if(/Mithr[ai]l/i.test(b)) { return "mm_DR_Mat_Mithral"; }
		if(/Cold Iron/i.test(b))  { return "mm_DR_Mat_ColdIron"; }
		if(/Silver/i.test(b))     { return "mm_DR_Mat_Silver"; }
		if(/Byeshk/i.test(b))     { return "mm_DR_Mat_Byeshk"; }
		if(/Crystal/i.test(b))    { return "mm_DR_Mat_Crystal"; }
		if(/\bEpic\b/i.test(b))   { return "mm_DR_Mat_Epic"; }
		if(/\bGood\b/i.test(b))   { return "mm_DR_Align_Good"; }
		if(/\bEvil\b/i.test(b))   { return "mm_DR_Align_Evil"; }
		if(/Lawful/i.test(b))     { return "mm_DR_Align_Lawful"; }
		if(/Chaotic/i.test(b))    { return "mm_DR_Align_Chaotic"; }
		return "mm_DR_Mat";
	}
	return "mm_DR_Phys";
}

function get_DR_Primary_Icon_SVG(bypass, kind)
{
	const b = String(bypass || "");
	if(kind === "vuln")     { return DR_ICON_SVG.Vuln; }
	if(kind === "mantle")   { return DR_ICON_SVG.Mantle; }
	if(kind === "spell")    { return DR_ICON_SVG.Spell; }
	if(kind === "incorp")   { return DR_ICON_SVG.Incorp; }
	if(kind === "unbypass") { return DR_ICON_SVG.Flat; }
	if(kind === "absorb" || kind === "imm")
	{
		if(/Fire/i.test(b))     { return DR_ICON_SVG.Fire; }
		if(/Elec/i.test(b))     { return DR_ICON_SVG.Elec; }
		if(/Cold/i.test(b))     { return DR_ICON_SVG.Cold; }
		if(/Acid/i.test(b))     { return DR_ICON_SVG.Acid; }
		if(/Poison/i.test(b))   { return DR_ICON_SVG.Poison; }
		if(/Sonic/i.test(b))    { return DR_ICON_SVG.Sonic; }
		if(/Force/i.test(b))    { return DR_ICON_SVG.Force; }
		if(/Light/i.test(b))    { return DR_ICON_SVG.Light; }
		if(/Elem/i.test(b))     { return DR_ICON_SVG.Elem; }
		if(/Align/i.test(b))    { return DR_ICON_SVG.Align; }
		if(/\bGood\b/i.test(b)) { return DR_ICON_SVG.Good; }
		if(/\bEvil\b/i.test(b)) { return DR_ICON_SVG.Evil; }
		if(/Lawful/i.test(b))   { return DR_ICON_SVG.Lawful; }
		if(/Chaotic/i.test(b))  { return DR_ICON_SVG.Chaotic; }
		return DR_ICON_SVG.Elem;
	}
	if(/Bludgeon/i.test(b))   { return DR_ICON_SVG.Bludgeon; }
	if(/Slashing/i.test(b))   { return DR_ICON_SVG.Slashing; }
	if(/Piercing/i.test(b))   { return DR_ICON_SVG.Piercing; }
	if(/Adamantine/i.test(b)) { return DR_ICON_SVG.Adamantine; }
	if(/Mithr[ai]l/i.test(b)) { return DR_ICON_SVG.Mithral; }
	if(/Cold Iron/i.test(b))  { return DR_ICON_SVG.ColdIron; }
	if(/Silver/i.test(b))     { return DR_ICON_SVG.Silver; }
	if(/Byeshk/i.test(b))     { return DR_ICON_SVG.Byeshk; }
	if(/\bEpic\b/i.test(b))   { return DR_ICON_SVG.Epic; }
	if(/\bGood\b/i.test(b))   { return DR_ICON_SVG.Good; }
	if(/\bEvil\b/i.test(b))   { return DR_ICON_SVG.Evil; }
	if(/Lawful/i.test(b))     { return DR_ICON_SVG.Lawful; }
	if(/Chaotic/i.test(b))    { return DR_ICON_SVG.Chaotic; }
	if(/Crystal/i.test(b))    { return DR_ICON_SVG.Crystal; }
	return DR_ICON_SVG.Flat;
}

function normalize_DR_Display_Label(lbl)
{
	return String(lbl || "")
		.replace(/Energy Abs\.\s*-?50%/i, "Energy Absorption -50%")
		.replace(/\bAbs\./g, "Absorption")
		.replace(/\b(?:Absorbs|Heals)\b/g, "Absorption")
		.replace(/\b(?:Imm\.|Immune)\b/g, "Immunity")
		.replace(/\bElec\b/g, "Electric")
		.replace(/\bElem\b/g, "Elemental")
		.replace(/\bAlign\b/g, "Alignment")
		.replace(/\bFlat DR\s*-/i, "Physical -");
}

function get_Vuln_Elem_Pips_HTML(detail_Text, max_Pips = 3)
{
	const raw = String(detail_Text || "").trim();
	if(!raw) { return ""; }
	const parts = (typeof sort_Vulnerability_Tokens === "function")
		? sort_Vulnerability_Tokens(raw)
		: raw.split(",").map(s => s.trim()).filter(Boolean);
	const pips = [];
	for(let i = 0; i < parts.length && pips.length < max_Pips; i++)
	{
		const m = parts[i].match(/^([A-Za-z]+)/);
		if(!m) { continue; }
		const el = m[1].toLowerCase();
		let p_Cls = "mm_Vp_Other";
		let sym_HTML = "";
		if(el === "fire") { p_Cls = "mm_Vp_Fire"; sym_HTML = "<img class = \"mm_Vp_Sym\" src = \"Images/Icons/DR/fire.png\" alt = \"\">"; }
		else if(el === "cold") { p_Cls = "mm_Vp_Cold"; sym_HTML = "<img class = \"mm_Vp_Sym\" src = \"Images/Icons/DR/cold.png\" alt = \"\">"; }
		else if(el.startsWith("elec")) { p_Cls = "mm_Vp_Elec"; sym_HTML = "<img class = \"mm_Vp_Sym\" src = \"Images/Icons/DR/elec.png\" alt = \"\">"; }
		else if(el === "acid") { p_Cls = "mm_Vp_Acid"; sym_HTML = "<img class = \"mm_Vp_Sym\" src = \"Images/Icons/DR/acid.png\" alt = \"\">"; }
		else if(el === "poison") { p_Cls = "mm_Vp_Poison"; sym_HTML = "<img class = \"mm_Vp_Sym\" src = \"Images/Icons/DR/poison.png\" alt = \"\">"; }
		else if(el === "light") { p_Cls = "mm_Vp_Light"; sym_HTML = "<img class = \"mm_Vp_Sym\" src = \"Images/Icons/DR/light.png\" alt = \"\">"; }
		else if(el === "force") { p_Cls = "mm_Vp_Force"; sym_HTML = "<img class = \"mm_Vp_Sym\" src = \"Images/Icons/DR/force.png\" alt = \"\">"; }
		else if(el === "sonic") { p_Cls = "mm_Vp_Sonic"; sym_HTML = "<img class = \"mm_Vp_Sym\" src = \"Images/Icons/DR/sonic.png\" alt = \"\">"; }
		else if(el === "good") { p_Cls = "mm_Vp_Good"; sym_HTML = "<img class = \"mm_Vp_Sym\" src = \"Images/Icons/DR/good.png\" alt = \"\">"; }
		else if(el === "evil") { p_Cls = "mm_Vp_Evil"; sym_HTML = "<img class = \"mm_Vp_Sym\" src = \"Images/Icons/DR/evil.png\" alt = \"\">"; }
		else if(el === "lawful") { p_Cls = "mm_Vp_Lawful"; sym_HTML = "<img class = \"mm_Vp_Sym\" src = \"Images/Icons/DR/lawful.png\" alt = \"\">"; }
		else if(el === "chaotic") { p_Cls = "mm_Vp_Chaotic"; sym_HTML = "<img class = \"mm_Vp_Sym\" src = \"Images/Icons/DR/chaotic.png\" alt = \"\">"; }
		else if(el === "negative") { p_Cls = "mm_Vp_Neg"; sym_HTML = "<svg class = \"mm_Vp_Sym\" viewBox = \"0 0 16 16\"><use href = \"#dri-dot-neg\"/></svg>"; }
		else if(el === "positive") { p_Cls = "mm_Vp_Pos"; sym_HTML = "<svg class = \"mm_Vp_Sym\" viewBox = \"0 0 16 16\"><use href = \"#dri-pos\"/></svg>"; }
		else if(el === "rust") { p_Cls = "mm_Vp_Rust"; sym_HTML = "<svg class = \"mm_Vp_Sym\" viewBox = \"0 0 16 16\"><use href = \"#dri-rust\"/></svg>"; }
		pips.push("<span class = \"mm_Vuln_Pip " + p_Cls + "\">" + sym_HTML + "</span>");
	}
	if(pips.length === 0) { return ""; }
	return "<span class = \"mm_Vuln_Pips\" aria-hidden = \"true\">" + pips.join("") + "</span>";
}

function build_DR_Pill_Inner_HTML(bypass, kind, pct, label, icon_Only_Mode, detail_Text)
{
	// Clear visual severity on BOTH micro-badges and expanded full pills (pip rendered via CSS ::after via data-pip):
	//   No pip = Weapon/Material/Alignment DR bypass ("Use this!") or positive purple Vulnerability ("Exploit weakness!")
	//   − pip  = Immunity ("0 damage — don't bother using")
	//   × pip  = Absorption ("DANGER — heals enemy, DO NOT USE!")
	if(icon_Only_Mode)
	{
		if(kind === "vuln")
		{
			return DR_ICON_SVG.Vuln + get_Vuln_Elem_Pips_HTML(detail_Text, 3);
		}
		return get_DR_Primary_Icon_SVG(bypass, kind);
	}
	if(kind === "vuln")
	{
		const v_Raw = String(detail_Text || "").trim();
		const v_Pips = get_Vuln_Elem_Pips_HTML(v_Raw, 5);
		if(v_Raw)
		{
			const v_Items = v_Raw.split(",").map(s => s.trim()).filter(Boolean);
			const v_HTML = v_Items.map((it, idx) => "<span class = \"mm_Vuln_Item_Tok\">" + escape_HTML_Attribute(it) + (idx < v_Items.length - 1 ? "," : "") + "</span>").join(" ");
			return DR_ICON_SVG.Vuln + "<span class = \"mm_Vuln_Text\">Vulnerability: " + v_HTML + "</span>" + v_Pips;
		}
		return DR_ICON_SVG.Vuln + "<span class = \"mm_Vuln_Text\">Vulnerability</span>";
	}
	if(label)
	{
		const lead = get_DR_Primary_Icon_SVG(bypass, kind);
		let norm_Lbl = normalize_DR_Display_Label(label);
		if(kind === "absorb" && pct > 0 && pct < 100 && !norm_Lbl.includes("%"))
		{
			norm_Lbl += " " + pct + "%";
		}
		else if(kind === "spell" && pct > 0 && !norm_Lbl.includes("%"))
		{
			norm_Lbl += " -" + pct + "%";
		}
		return lead + escape_HTML_Attribute(norm_Lbl);
	}
	const b = String(bypass || "");
	if(kind === "unbypass" || b === "DR/-" || /^Physical\s*-\d+%$/i.test(b))
	{
		return DR_ICON_SVG.Flat + "Physical -" + pct + "%";
	}
	const is_Or = /\s+OR\s+|\s*\/\s*/.test(b);
	const sep_Txt = is_Or ? " / " : " + ";
	const parts = b.split(/\s+AND\s+|\s+OR\s+|\s+\+\s+|\s*\/\s*/);
	let has_Wpn = false;
	const rendered_Parts = parts.map(p =>
	{
		if(p === "Bludgeon" || p === "Slashing" || p === "Piercing")
		{
			has_Wpn = true;
			return DR_ICON_SVG[p] + escape_HTML_Attribute(p);
		}
		return escape_HTML_Attribute(p);
	});
	const body = rendered_Parts.join(sep_Txt);
	return has_Wpn
		? (body + " -" + pct + "%")
		: (get_DR_Primary_Icon_SVG(bypass, kind) + escape_HTML_Attribute(b) + " -" + pct + "%");
}

function get_DR_Single_Part_Class(part_Name)
{
	const p = String(part_Name || "").trim();
	if(/Bludgeon|Slashing|Piercing/i.test(p)) { return "mm_DR_Phys"; }
	if(/Adamantine/i.test(p)) { return "mm_DR_Mat_Adamantine"; }
	if(/Mithr[ai]l/i.test(p)) { return "mm_DR_Mat_Mithral"; }
	if(/Cold Iron/i.test(p))  { return "mm_DR_Mat_ColdIron"; }
	if(/Silver/i.test(p))     { return "mm_DR_Mat_Silver"; }
	if(/Byeshk/i.test(p))     { return "mm_DR_Mat_Byeshk"; }
	if(/Crystal/i.test(p))    { return "mm_DR_Mat_Crystal"; }
	if(/\bEpic\b/i.test(p))   { return "mm_DR_Mat_Epic"; }
	if(/\bGood\b/i.test(p))   { return "mm_DR_Align_Good"; }
	if(/\bEvil\b/i.test(p))   { return "mm_DR_Align_Evil"; }
	if(/Lawful/i.test(p))     { return "mm_DR_Align_Lawful"; }
	if(/Chaotic/i.test(p))    { return "mm_DR_Align_Chaotic"; }
	return "mm_DR_Mat";
}

function get_DR_Single_Part_Icon(part_Name)
{
	const p = String(part_Name || "").trim();
	if(/Bludgeon/i.test(p))   { return DR_ICON_SVG.Bludgeon; }
	if(/Slashing/i.test(p))   { return DR_ICON_SVG.Slashing; }
	if(/Piercing/i.test(p))   { return DR_ICON_SVG.Piercing; }
	if(/Adamantine/i.test(p)) { return DR_ICON_SVG.Adamantine; }
	if(/Mithr[ai]l/i.test(p)) { return DR_ICON_SVG.Mithral; }
	if(/Cold Iron/i.test(p))  { return DR_ICON_SVG.ColdIron; }
	if(/Silver/i.test(p))     { return DR_ICON_SVG.Silver; }
	if(/Byeshk/i.test(p))     { return DR_ICON_SVG.Byeshk; }
	if(/Crystal/i.test(p))    { return DR_ICON_SVG.Crystal; }
	if(/\bEpic\b/i.test(p))   { return DR_ICON_SVG.Epic; }
	if(/\bGood\b/i.test(p))   { return DR_ICON_SVG.Good; }
	if(/\bEvil\b/i.test(p))   { return DR_ICON_SVG.Evil; }
	if(/Lawful/i.test(p))     { return DR_ICON_SVG.Lawful; }
	if(/Chaotic/i.test(p))    { return DR_ICON_SVG.Chaotic; }
	return DR_ICON_SVG.Flat;
}

function build_Single_DR_Pill_HTML(bypass, kind, pct, label, tip, icon_Only_Mode, extra_Cls = "", extra_Attrs = "", detail_Text = "", source_Text = "")
{
	const b = String(bypass || "");
	const cls_Suffix = extra_Cls ? (" " + extra_Cls) : "";
	let attrs_Suffix = extra_Attrs || "";
	if(kind === "vuln" && detail_Text)
	{
		attrs_Suffix += " data-vuln-list = \"" + escape_HTML_Attribute(detail_Text) + "\"";
		if(source_Text) { attrs_Suffix += " data-vuln-src = \"" + escape_HTML_Attribute(source_Text) + "\""; }
	}
	const is_Or = (!label && (/\s+OR\s+/.test(b) || /\s+\/\s+/.test(b)));
	const is_And = (!label && !is_Or && (/\s+AND\s+/.test(b) || b.includes(" + ")));
	const parts = (is_Or || is_And) ? b.split(/\s+AND\s+|\s+OR\s+|\s+\+\s+|\s+\/\s+/).map(s => s.trim()).filter(Boolean) : [];
	if(parts.length >= 2)
	{
		const p1 = parts[0];
		const p2 = parts[1];
		const cls1 = get_DR_Single_Part_Class(p1);
		const cls2 = get_DR_Single_Part_Class(p2);
		const ico1 = get_DR_Single_Part_Icon(p1);
		const ico2 = get_DR_Single_Part_Icon(p2);
		const op_Sym = is_Or ? "/" : "+";
		const op_Cls = is_Or ? "mm_DR_Combo_Op is_Op_Or" : "mm_DR_Combo_Op is_Op_And";
		if(icon_Only_Mode)
		{
			return "<span class = \"mm_DR_Pill mm_DR_Combo_Icon_Badge" + (is_Or ? " is_Combo_Or" : " is_Combo_And") + cls_Suffix + "\" style = \"--combo-split: 50%;\" title = \"" + escape_HTML_Attribute(tip) + "\"" + attrs_Suffix + ">"
				+ "<span class = \"mm_DR_Combo_Bg_Left " + cls1 + "\" aria-hidden = \"true\"></span>"
				+ "<span class = \"mm_DR_Combo_Bg_Right " + cls2 + "\" aria-hidden = \"true\"></span>"
				+ "<span class = \"mm_DR_Combo_Fg mm_DR_Combo_Fg_Left " + cls1 + "\">" + ico1 + "</span>"
				+ "<span class = \"" + op_Cls + "\" aria-hidden = \"true\">" + op_Sym + "</span>"
				+ "<span class = \"mm_DR_Combo_Fg mm_DR_Combo_Fg_Right " + cls2 + "\">" + ico2 + "</span>"
				+ "</span>";
		}
		const right_Label = parts.slice(1).join(" " + op_Sym + " ") + " -" + pct + "%";
		const left_Weight = p1.length + 3;
		const right_Weight = right_Label.length + 3;
		const split_Pct = Math.max(28, Math.min(72, Math.round((left_Weight / (left_Weight + right_Weight)) * 100)));
		return "<span class = \"mm_DR_Pill mm_DR_Combo_Pill" + (is_Or ? " is_Combo_Or" : " is_Combo_And") + cls_Suffix + "\" style = \"--combo-split: " + split_Pct + "%;\" title = \"" + escape_HTML_Attribute(tip) + "\"" + attrs_Suffix + ">"
			+ "<span class = \"mm_DR_Combo_Bg_Left " + cls1 + "\" aria-hidden = \"true\"></span>"
			+ "<span class = \"mm_DR_Combo_Bg_Right " + cls2 + "\" aria-hidden = \"true\"></span>"
			+ "<span class = \"mm_DR_Combo_Fg mm_DR_Combo_Fg_Left " + cls1 + "\">" + ico1 + "<span>" + escape_HTML_Attribute(p1) + "</span></span>"
			+ "<span class = \"" + op_Cls + "\" aria-hidden = \"true\">" + op_Sym + "</span>"
			+ "<span class = \"mm_DR_Combo_Fg mm_DR_Combo_Fg_Right " + cls2 + "\">" + ico2 + "<span>" + escape_HTML_Attribute(right_Label) + "</span></span>"
			+ "</span>";
	}
	const p_Cls = get_DR_Pill_Visual_Class(bypass, kind) + (icon_Only_Mode ? " mm_DR_Icon_Badge" : "") + cls_Suffix;
	const pip_Attr = (kind === "absorb") ? " data-pip = \"×\"" : ((kind === "imm") ? " data-pip = \"−\"" : "");
	const inner = build_DR_Pill_Inner_HTML(bypass, kind, pct, label, icon_Only_Mode, detail_Text);
	const title_Attr = (kind === "vuln" && detail_Text) ? "" : (" title = \"" + escape_HTML_Attribute(tip) + "\"");
	return "<span class = \"mm_DR_Pill " + p_Cls + "\"" + pip_Attr + title_Attr + attrs_Suffix + ">" + inner + "</span>";
}

let current_MM_Column_Content_Width = 304;
let current_MM_Width_Version = 0;
let mm_Refit_RAF_ID = 0;
let mm_Header_Resize_Observer = null;

function sync_Cached_Monster_Kills_Width(explicit_Col_Width_Px)
{
	if(explicit_Col_Width_Px && explicit_Col_Width_Px > 40)
	{
		current_MM_Column_Content_Width = Math.max(76, Math.round(explicit_Col_Width_Px - 16));
		return current_MM_Column_Content_Width;
	}
	const mk_Idx = column_Name_To_Array_Index.monster_Kills;
	if(typeof table_Header_Row_Element !== "undefined" && table_Header_Row_Element && mk_Idx !== undefined && table_Header_Row_Element.children && table_Header_Row_Element.children[mk_Idx])
	{
		const th = table_Header_Row_Element.children[mk_Idx];
		const w = parseFloat(th.style.width) || th.getBoundingClientRect().width;
		if(w > 40)
		{
			current_MM_Column_Content_Width = Math.max(76, Math.round(w - 16));
		}
	}
	return current_MM_Column_Content_Width;
}

function get_Current_Monster_Kills_Content_Width()
{
	return current_MM_Column_Content_Width;
}

function estimate_Chip_Text_Width(str, is_Mono)
{
	const s = String(str || "");
	if(is_Mono) { return Math.ceil(s.length * 6.8); }
	let w = 0;
	for(let i = 0; i < s.length; i++)
	{
		const ch = s[i];
		if(ch === "W" || ch === "M" || ch === "m" || ch === "w") { w += 8.4; }
		else if(ch >= "A" && ch <= "Z") { w += 7.2; }
		else if("iljtfrI1.,()'-: ".indexOf(ch) !== -1) { w += 3.9; }
		else { w += 6.1; }
	}
	return Math.ceil(w);
}

function compute_Enemy_Row_Fit(avail_Px, pfx_W, name_W, badge_Widths)
{
	const MIN_NAME_PX = 44;
	const n_Badges = Array.isArray(badge_Widths) ? badge_Widths.length : 0;
	const gap_After_Chip = n_Badges > 0 ? 4 : 0;
	let all_Badges_W = 0;
	for(let i = 0; i < n_Badges; i++)
	{
		all_Badges_W += badge_Widths[i] + (i > 0 ? 3 : 0);
	}
	// 1. Everything fits inside column border -> zero collapse
	if(pfx_W + name_W + gap_After_Chip + all_Badges_W <= avail_Px)
	{
		return { visible_Badges: n_Badges, name_Clipped: false, badges_Clipped: false };
	}
	// 2. Collapse enemy name first (numbers stay locked, ALL icons stay visible!)
	const eff_Min_Name = Math.min(name_W, MIN_NAME_PX);
	if(pfx_W + eff_Min_Name + gap_After_Chip + all_Badges_W <= avail_Px)
	{
		return { visible_Badges: n_Badges, name_Clipped: true, badges_Clipped: false };
	}
	// 3. Only when there is still no space left -> hide trailing icons behind "…"
	const more_Pill_W = 21; // 18px pill + 3px gap
	const badge_Budget = Math.max(0, avail_Px - (pfx_W + eff_Min_Name + gap_After_Chip + more_Pill_W));
	let used = 0;
	let vis = 0;
	for(let i = 0; i < n_Badges; i++)
	{
		const step = badge_Widths[i] + (vis > 0 ? 3 : 0);
		if(used + step <= badge_Budget)
		{
			used += step;
			vis++;
		}
		else
		{
			break;
		}
	}
	const rest_Badges_W = (vis > 0 ? used + 3 : 0) + 18;
	return {
		visible_Badges: vis,
		name_Clipped: (pfx_W + name_W + gap_After_Chip + rest_Badges_W > avail_Px),
		badges_Clipped: vis < n_Badges
	};
}

function refit_Single_Row_Monster_Kills(tr, avail_Px)
{
	if(!tr) { return; }
	const mk_Idx = column_Name_To_Array_Index.monster_Kills;
	const mk_Td = (mk_Idx !== undefined) ? tr.children[mk_Idx] : null;
	const mm_Cell = mk_Td && mk_Td.firstElementChild;
	const chips_Wrap = mm_Cell && mm_Cell.firstElementChild;
	if(!chips_Wrap)
	{
		tr._mm_Width_Ver = current_MM_Width_Version;
		return;
	}
	const enemy_Rows = chips_Wrap.children;
	for(let r = 0; r < enemy_Rows.length; r++)
	{
		const row_El = enemy_Rows[r];
		if(!row_El.classList.contains("mm_Enemy_Row")) { continue; }
		const pfx_W = Number(row_El.dataset.pfxW || 0);
		const name_W = Number(row_El.dataset.nameW || 0);
		const content_El = row_El.firstElementChild;
		const badges_Wrap = (content_El && content_El.children.length > 1) ? content_El.children[1] : null;
		const b_Widths = [];
		const badge_Els = [];
		let more_El = null;
		if(badges_Wrap)
		{
			const b_Kids = badges_Wrap.children;
			for(let j = 0; j < b_Kids.length; j++)
			{
				const k_El = b_Kids[j];
				if(k_El.classList.contains("mm_DR_More_Pill"))
				{
					more_El = k_El;
				}
				else
				{
					badge_Els.push(k_El);
					b_Widths.push(Number(k_El.dataset.bw || 18));
				}
			}
		}
		const fit = compute_Enemy_Row_Fit(avail_Px, pfx_W, name_W, b_Widths);
		const hidden_Names = [];
		for(let j = 0; j < badge_Els.length; j++)
		{
			const hide = j >= fit.visible_Badges;
			badge_Els[j].classList.toggle("is_Overflow_Hidden", hide);
			if(hide && badge_Els[j].dataset.bname) { hidden_Names.push(badge_Els[j].dataset.bname); }
		}
		if(badges_Wrap)
		{
			if(fit.badges_Clipped)
			{
				if(!more_El)
				{
					more_El = document.createElement("span");
					more_El.className = "mm_DR_More_Pill";
					more_El.textContent = "…";
					badges_Wrap.appendChild(more_El);
				}
				else
				{
					more_El.classList.remove("is_Hidden_More");
				}
				const m_Tip = hidden_Names.length + " additional defense" + (hidden_Names.length === 1 ? "" : "s")
					+ " (hover entry to expand):\n" + hidden_Names.join(", ");
				more_El.title = m_Tip;
				more_El.setAttribute("aria-label", m_Tip);
			}
			else if(more_El)
			{
				more_El.classList.add("is_Hidden_More");
			}
		}
		row_El.classList.toggle("is_Row_Clipped", fit.name_Clipped || fit.badges_Clipped);
	}
	tr._mm_Width_Ver = current_MM_Width_Version;
}

function sync_Row_Monster_Kills_Width_If_Stale(tr)
{
	if(tr && tr._mm_Width_Ver !== undefined && tr._mm_Width_Ver !== current_MM_Width_Version)
	{
		refit_Single_Row_Monster_Kills(tr, current_MM_Column_Content_Width);
	}
}

function refit_Monster_Kills_Rows(explicit_Col_Width_Px)
{
	const avail_Px = sync_Cached_Monster_Kills_Width(explicit_Col_Width_Px);
	current_MM_Width_Version++;
	const row_Count = table_Row_Elements.length;
	for(let i = 0; i < row_Count; i++)
	{
		const tr = table_Row_Elements[i];
		if(!tr || tr.classList.contains("is_Filtered")) { continue; }
		refit_Single_Row_Monster_Kills(tr, avail_Px);
	}
}

function refresh_Monster_Kills_MM_Ownership_Classes()
{
	if(!table_Body_Element) { return; }
	const chips = table_Body_Element.querySelectorAll(".mm_Chip[data-mm-vol]");
	for(let i = 0; i < chips.length; i++)
	{
		const chip = chips[i];
		const vol = Number(chip.dataset.mmVol);
		const owned = owned_Monster_Manual_Volumes.has(vol);
		chip.classList.toggle("is_MM_Entry", owned);
		chip.classList.toggle("is_MM_Unowned", !owned);
		if(chip.title)
		{
			if(owned && chip.title.includes("In an unowned Monster Manual:"))
			{
				chip.title = chip.title.replace("In an unowned Monster Manual:", "Monster Manual:").replace(" — inactive; toggle owned volumes in Monster Manual panel)", ") — active, contributes to MM Slayer/Hunter XP");
			}
			else if(!owned && chip.title.includes("Monster Manual:") && !chip.title.includes("In an unowned Monster Manual:"))
			{
				chip.title = chip.title.replace("Monster Manual:", "In an unowned Monster Manual:").replace(") — active, contributes to MM Slayer/Hunter XP", " — inactive; toggle owned volumes in Monster Manual panel)");
			}
		}
	}
}

function schedule_Refit_Monster_Kills_Rows(explicit_Col_Width_Px)
{
	if(explicit_Col_Width_Px && explicit_Col_Width_Px > 40)
	{
		current_MM_Column_Content_Width = Math.max(76, Math.round(explicit_Col_Width_Px - 16));
	}
	if(mm_Refit_RAF_ID) { return; }
	mm_Refit_RAF_ID = requestAnimationFrame(function()
	{
		mm_Refit_RAF_ID = 0;
		refit_Monster_Kills_Rows();
	});
}

function init_Monster_Kills_Column_Observer()
{
	if(mm_Header_Resize_Observer || typeof ResizeObserver === "undefined") { return; }
	const mk_Idx = column_Name_To_Array_Index.monster_Kills;
	if(typeof table_Header_Row_Element === "undefined" || !table_Header_Row_Element || mk_Idx === undefined || !table_Header_Row_Element.children[mk_Idx]) { return; }
	const th = table_Header_Row_Element.children[mk_Idx];
	mm_Header_Resize_Observer = new ResizeObserver(function(entries)
	{
		for(let i = 0; i < entries.length; i++)
		{
			const w = entries[i].contentRect ? entries[i].contentRect.width : th.getBoundingClientRect().width;
			if(w > 40)
			{
				const next_Content_W = Math.max(76, Math.round(w));
				if(Math.abs(next_Content_W - current_MM_Column_Content_Width) >= 2)
				{
					schedule_Refit_Monster_Kills_Rows(w + 16);
				}
			}
		}
	});
	mm_Header_Resize_Observer.observe(th);
}

function build_Enemy_Inline_Row_HTML(cfg, avail_Px)
{
	const badge_Specs = Array.isArray(cfg.badges) ? cfg.badges : [];
	const b_Widths = badge_Specs.map(s => s.w);
	const book_W = cfg.reserve_Book ? 15 : 0;
	const pfx_W = 13 + book_W + estimate_Chip_Text_Width(cfg.count_Plain, true) + (cfg.count_Plain ? 5 : 0);
	const name_W = estimate_Chip_Text_Width(cfg.name, false);
	const fit = compute_Enemy_Row_Fit(avail_Px, pfx_W, name_W, b_Widths);

	const book_Cls = cfg.reserve_Book ? " has_Book_Slot" : "";
	const count_HTML = cfg.count_HTML
		? ("<span class = \"mm_Chip_Count" + (cfg.is_Confirmed ? " is_Confirmed_Count" : "") + "\">" + cfg.count_HTML + "</span>")
		: "";
	const mm_State_Cls = cfg.is_MM ? (cfg.is_MM_Owned ? " is_MM_Entry" : " is_MM_Unowned") : "";
	const mm_Vol_Attr = (cfg.is_MM && cfg.mm_Vol >= 0) ? (" data-mm-vol = \"" + cfg.mm_Vol + "\"") : "";
	const rich_Attrs = (cfg.has_Rich_Stats && cfg.qid)
		? (" data-qid = \"" + escape_HTML_Attribute(cfg.qid) + "\" data-mgroup = \"" + escape_HTML_Attribute(cfg.name) + "\"")
		: "";
	const sneak_Cls = cfg.is_Sneak_Imm ? " is_Sneak_Imm_Chip" : "";
	const chip_Cls = "mm_Chip" + book_Cls + mm_State_Cls + sneak_Cls + (cfg.has_Special ? " has_Special_Note" : "");
	const chip_Title_Attr = cfg.has_Rich_Stats ? "" : (" title = \"" + escape_HTML_Attribute(cfg.chip_Tip) + "\"");
	const chip_HTML = "<span class = \"" + chip_Cls + "\"" + mm_Vol_Attr + rich_Attrs + chip_Title_Attr + ">"
		+ count_HTML + "<span class = \"mm_Chip_Name\">" + escape_HTML_Attribute(cfg.name) + "</span></span>";

	let badges_HTML = "";
	if(badge_Specs.length > 0)
	{
		const hidden_Names = [];
		const item_Parts = [];
		for(let i = 0; i < badge_Specs.length; i++)
		{
			const sp = badge_Specs[i];
			const hide = i >= fit.visible_Badges;
			if(hide) { hidden_Names.push(sp.short_Name); }
			const extra_Attrs = " data-bw = \"" + sp.w + "\" data-bname = \"" + escape_HTML_Attribute(sp.short_Name) + "\"";
			item_Parts.push(build_Single_DR_Pill_HTML(sp.bypass, sp.kind, sp.pct, sp.label, sp.tip, true, hide ? "is_Overflow_Hidden" : "", extra_Attrs, sp.detail || "", cfg.name));
		}
		let more_HTML = "";
		if(fit.badges_Clipped)
		{
			const more_Tip = hidden_Names.length + " additional defense" + (hidden_Names.length === 1 ? "" : "s") + " (hover entry to expand):\n" + hidden_Names.join(", ");
			more_HTML = "<span class = \"mm_DR_More_Pill\" title = \"" + escape_HTML_Attribute(more_Tip) + "\" aria-label = \"" + escape_HTML_Attribute(more_Tip) + "\">…</span>";
		}
		badges_HTML = "<span class = \"mm_Enemy_DR_Badges\">" + item_Parts.join("") + more_HTML + "</span>";
	}
	const is_Clipped = fit.name_Clipped || fit.badges_Clipped;
	return "<div class = \"mm_Enemy_Row" + (is_Clipped ? " is_Row_Clipped" : "") + "\" data-pfx-w = \"" + pfx_W + "\" data-name-w = \"" + name_W + "\">"
		+ "<div class = \"mm_Enemy_Row_Content\">" + chip_HTML + badges_HTML + "</div></div>";
}

function build_DR_Column_Cell_HTML(row_Data)
{
	const dr_Entries = (typeof get_Quest_Modern_DR_Entries === "function") ? get_Quest_Modern_DR_Entries(row_Data) : [];
	const vuln_Pills = [];
	const phys_Pills = [];
	const magic_Pills = [];
	for(let i = 0; i < dr_Entries.length; i++)
	{
		const e = dr_Entries[i];
		const src_Txt = e.sources.length > 0 ? ("From: " + e.sources.join(", ")) : "";
		const clean_Lbl = e.label ? normalize_DR_Display_Label(e.label) : "";
		const hdr_Lbl = clean_Lbl || ((e.kind === "unbypass" || e.bypass === "DR/-" || /^Physical\s*-\d+%$/i.test(e.bypass)) ? ("Physical -" + e.pct + "%") : (e.bypass + " (-" + e.pct + "%)"));
		const tip = hdr_Lbl + (e.note ? ("\n" + e.note) : "") + (src_Txt ? ("\n" + src_Txt) : "");
		const sec = (typeof get_Affinity_Section === "function") ? get_Affinity_Section(e.bypass, e.kind) : (e.kind === "vuln" ? 0 : 2);
		if(sec === 0)
		{
			const v_Parts = (typeof sort_Vulnerability_Tokens === "function")
				? sort_Vulnerability_Tokens(e.note || "")
				: String(e.note || "").split(",").map(s => s.trim()).filter(Boolean);
			if(v_Parts.length > 0)
			{
				for(let v = 0; v < v_Parts.length; v++)
				{
					vuln_Pills.push(build_Single_DR_Pill_HTML(e.bypass, "vuln", e.pct, clean_Lbl, tip, false, "", "", v_Parts[v], e.sources.join(", ")));
				}
			}
			else
			{
				vuln_Pills.push(build_Single_DR_Pill_HTML(e.bypass, "vuln", e.pct, clean_Lbl, tip, false, "", "", e.note, e.sources.join(", ")));
			}
		}
		else if(sec === 1)
		{
			phys_Pills.push(build_Single_DR_Pill_HTML(e.bypass, e.kind, e.pct, clean_Lbl, tip, false, "", "", "", e.sources.join(", ")));
		}
		else
		{
			magic_Pills.push(build_Single_DR_Pill_HTML(e.bypass, e.kind, e.pct, clean_Lbl, tip, false, "", "", "", e.sources.join(", ")));
		}
	}
	const custom_Note = (row_Data.damage_Reduction_Information && row_Data.damage_Reduction_Information !== "-")
		? ("<div class = \"dr_Col_Custom_Note\">" + escape_HTML_Attribute(row_Data.damage_Reduction_Information) + "</div>")
		: "";
	let body = "";
	if(vuln_Pills.length > 0 || phys_Pills.length > 0 || magic_Pills.length > 0)
	{
		const has_Below_Vuln = phys_Pills.length > 0 || magic_Pills.length > 0;
		const vuln_Block = vuln_Pills.length > 0
			? ("<div class = \"dr_Col_Group dr_Col_Vuln_Section" + (has_Below_Vuln ? " has_Divider_Below" : "") + "\">" + vuln_Pills.join("") + "</div>")
			: "";
		const phys_Block = phys_Pills.length > 0
			? ("<div class = \"dr_Col_Group dr_Col_Phys_Section\">" + phys_Pills.join("") + "</div>")
			: "";
		const magic_Block = magic_Pills.length > 0
			? ("<div class = \"dr_Col_Group dr_Col_Magic_Section" + (phys_Pills.length > 0 ? " has_Divider" : "") + "\">" + magic_Pills.join("") + "</div>")
			: "";
		body = "<div class = \"dr_Col_Pills_Wrap\">" + vuln_Block + phys_Block + magic_Block + "</div>";
	}
	else if(!custom_Note)
	{
		body = "<span class = \"mm_Empty\">-</span>";
	}
	return "<div class = \"dr_Col_Cell\">" + body + custom_Note + "<button type = \"button\" class = \"row_Action_Btn row_Edit_DR_Note_Btn\" title = \"Add or edit custom Affinities note for this quest\">✎</button></div>";
}

function build_Quest_Dangers_Cell_HTML(row_Data)
{
	const qid = (typeof get_Row_ID === "function") ? get_Row_ID(row_Data) : ((row_Data.adventure_Tier || "Heroic") + "::" + (row_Data.adventure_Name || ""));
	const list = (typeof DEFAULT_QUEST_DANGERS !== "undefined" && Array.isArray(DEFAULT_QUEST_DANGERS[qid])) ? DEFAULT_QUEST_DANGERS[qid] : null;
	if(!list || list.length === 0) { return "<span class = \"mm_Empty\">-</span>"; }
	const badges = [];
	for(let i = 0; i < list.length; i++)
	{
		const d = list[i];
		const meta = (typeof QUEST_DANGER_CATALOG !== "undefined") ? QUEST_DANGER_CATALOG[d.k] : null;
		if(!meta) { continue; }
		const heavy_Cls = d.h ? " is_Heavy_Danger" : "";
		badges.push("<span class = \"qd_Icon_Badge " + meta.cls + heavy_Cls + "\" data-qid = \"" + escape_HTML_Attribute(qid) + "\" data-qd-key = \"" + escape_HTML_Attribute(d.k) + "\" tabindex = \"0\">" + meta.icon_HTML + (d.h ? "<span class = \"qd_Heavy_Pip\" aria-hidden = \"true\">!</span>" : "") + "</span>");
	}
	if(badges.length === 0) { return "<span class = \"mm_Empty\">-</span>"; }
	return "<div class = \"qd_Cell_Wrap\">" + badges.join("") + "</div>";
}

function build_Collectables_Cell_HTML(row_Data)
{
	const max_Val = Math.max(0, Number(row_Data.collectables || 0));
	const is_Manual = row_Data.collectables_Manual === true && row_Data.collectables_Typical !== undefined && row_Data.collectables_Typical !== null && Number.isFinite(Number(row_Data.collectables_Typical));
	const eff_Val = typeof get_Effective_Collectables === "function" ? get_Effective_Collectables(row_Data) : max_Val;
	const pct = typeof get_Collectable_Estimator_Pct === "function" ? get_Collectable_Estimator_Pct() : 50;
	const eff_Str = Number.isInteger(eff_Val) ? String(eff_Val) : eff_Val.toFixed(1);
	if(is_Manual)
	{
		const tip = "Logged Typical Collectables: " + eff_Str + " (Max in quest: " + max_Val + ")\nIgnores global " + pct + "% estimator — click to edit Typical / Max";
		const max_Span = max_Val > 0 ? ("<span class = \"col_Max_Hint\">/" + max_Val + "</span>") : "";
		return "<button type = \"button\" class = \"col_Cell_Btn is_Logged_Col\" title = \"" + escape_HTML_Attribute(tip) + "\"><span class = \"col_Val_Text\">" + eff_Str + "</span>" + max_Span + "<span class = \"col_Logged_Dot\" aria-hidden = \"true\">●</span></button>";
	}
	if(max_Val <= 0)
	{
		return "<button type = \"button\" class = \"col_Cell_Btn\" title = \"0 collectable nodes recorded — click to log Typical / Max\">0</button>";
	}
	const tip = "Estimated Collectables: ~" + eff_Str + " of " + max_Val + " max nodes (" + pct + "% global estimator)\nClick to log your actual Typical & Max collectables";
	return "<button type = \"button\" class = \"col_Cell_Btn is_Est_Col\" title = \"" + escape_HTML_Attribute(tip) + "\"><span class = \"col_Val_Text\">~" + eff_Str + "</span><span class = \"col_Max_Hint\">/" + max_Val + "</span></button>";
}

function refresh_Collectables_Cell(row_Index)
{
	const row_Data = table_Body_Array[row_Index];
	const tr = table_Row_Elements[row_Index];
	if(!row_Data || !tr || column_Name_To_Array_Index.collectables === undefined) { return; }
	const td = tr.children[column_Name_To_Array_Index.collectables];
	if(td) { td.innerHTML = build_Collectables_Cell_HTML(row_Data); }
}

function get_Quest_Enemy_Display_Data(row_Data)
{
	const qid = (typeof get_Row_ID === "function") ? get_Row_ID(row_Data) : ((row_Data.adventure_Tier || "Heroic") + "::" + (row_Data.adventure_Name || ""));
	const scale = (typeof get_MM_Kill_Scale === "function") ? get_MM_Kill_Scale() : 1;
	const mk_Max = (row_Data.monster_Kills_Max && typeof row_Data.monster_Kills_Max === "object") ? row_Data.monster_Kills_Max : {};
	const has_Conf_Map = Boolean(row_Data.monster_Kills_Confirmed && typeof row_Data.monster_Kills_Confirmed === "object" && Object.keys(row_Data.monster_Kills_Confirmed).length > 0);
	const is_User_Seeded = Boolean(row_Data.monster_Kills_Manual === true || has_Conf_Map);
	const bestiary_List = (typeof DEFAULT_QUEST_BESTIARY_ENEMIES !== "undefined" && Array.isArray(DEFAULT_QUEST_BESTIARY_ENEMIES[qid]))
		? DEFAULT_QUEST_BESTIARY_ENEMIES[qid]
		: null;
	const bestiary_By_Group = new Map();
	if(bestiary_List)
	{
		for(let i = 0; i < bestiary_List.length; i++)
		{
			bestiary_By_Group.set(bestiary_List[i].g, bestiary_List[i]);
		}
	}
	const u_Yield = (typeof get_Quest_Unique_Monster_Yield === "function") ? get_Quest_Unique_Monster_Yield(row_Data, true) : { by_Monster: {} };

	const rows = [];
	const push_Row = (n, raw_Kills, is_Confirmed, b_Entry) =>
	{
		const max_K = Number(mk_Max[n] || 0);
		const kills = is_Confirmed
			? raw_Kills
			: (scale === 1 ? raw_Kills : (raw_Kills > 0 ? Math.max(1, Math.round(raw_Kills * scale)) : 0));
		let base_U = 0, opt_U = 0, mm_Key = "", sp_Note = "", names_Arr = [], dr_Badges = [], dat_Stats = null, has_Stats_Flag = false, sneak_Imm_Flag = false;
		if(b_Entry)
		{
			base_U = Number(b_Entry.u || 0);
			opt_U = Number(b_Entry.o || 0);
			mm_Key = b_Entry.mm || "";
			sp_Note = b_Entry.nt || "";
			names_Arr = Array.isArray(b_Entry.n) ? b_Entry.n : [];
			dat_Stats = (b_Entry.st && typeof b_Entry.st === "object") ? b_Entry.st : null;
			has_Stats_Flag = Boolean(dat_Stats || b_Entry.hs);
			sneak_Imm_Flag = Boolean((dat_Stats && dat_Stats.si) || b_Entry.si);
			if(Array.isArray(b_Entry.dr) && b_Entry.dr.length > 0)
			{
				dr_Badges = b_Entry.dr.map(tup =>
				{
					const db = tup[0], dk = tup[1], dp = tup[2];
					const dd = (dk === "vuln" && typeof sort_Vulnerability_Tokens === "function")
						? sort_Vulnerability_Tokens(tup[3] || "").join(", ")
						: (tup[3] || "");
					const use_Lbl = (dk === "mantle" || dk === "absorb" || dk === "spell" || dk === "imm" || dk === "vuln") ? normalize_DR_Display_Label(db) : "";
					const base_Note = (typeof get_Standard_DR_Note_For_Pill === "function") ? get_Standard_DR_Note_For_Pill(db, dk, dp, dd) : dd;
					const extra_Sp = (sp_Note && (!base_Note || !base_Note.includes(sp_Note))) ? ("\n★ " + sp_Note) : "";
					const disp_Hdr = use_Lbl || ((dk === "unbypass" || db === "DR/-" || /^Physical\s*-\d+%$/i.test(db)) ? ("Physical -" + dp + "%") : (db + " (-" + dp + "%)"));
					const p_Tip = disp_Hdr + (base_Note ? ("\n" + base_Note) : "") + extra_Sp + "\nEnemy: " + n;
					const is_Combo = (!use_Lbl && (/\s+(?:AND|OR)\s+/.test(String(db)) || String(db).includes(" + ")));
					return {
						bypass: db,
						kind: dk,
						pct: dp,
						label: use_Lbl,
						detail: dd,
						tip: p_Tip,
						w: is_Combo ? 36 : 18,
						short_Name: dk === "vuln" ? ("Vulnerability: " + dd) : (use_Lbl || ((dk === "unbypass" || db === "DR/-" || /^Physical\s*-\d+%$/i.test(db)) ? ("Physical -" + dp + "%") : (db + " -" + dp + "%")))
					};
				});
				if(typeof compare_Affinity_Entries === "function" && dr_Badges.length > 1)
				{
					dr_Badges.sort(compare_Affinity_Entries);
				}
			}
		}
		else
		{
			const u_Rec = u_Yield.by_Monster ? u_Yield.by_Monster[n] : null;
			base_U = u_Rec ? Number(u_Rec.base || 0) : 0;
			opt_U = u_Rec ? Number(u_Rec.optional || 0) : 0;
			mm_Key = (typeof resolve_Monster_Manual_Name === "function") ? resolve_Monster_Manual_Name(n) : (MONSTER_MANUAL_BY_NAME.has(n) ? n : "");
			const dr_Raw = (typeof MONSTER_TYPE_DR_TABLE !== "undefined") ? (MONSTER_TYPE_DR_TABLE[n] || (mm_Key ? MONSTER_TYPE_DR_TABLE[mm_Key] : null)) : null;
			const dr_List = dr_Raw ? (Array.isArray(dr_Raw) ? dr_Raw : [dr_Raw]) : [];
			dr_Badges = dr_List.map(d =>
			{
				const clean_Lbl = d.label ? normalize_DR_Display_Label(d.label) : "";
				const disp_Hdr = clean_Lbl || ((d.kind === "unbypass" || d.bypass === "DR/-") ? ("Physical -" + d.pct + "%") : (d.bypass + " (-" + d.pct + "%)"));
				const p_Tip = disp_Hdr + (d.note ? ("\n" + d.note) : "") + "\nEnemy: " + n;
				const is_Combo = (!clean_Lbl && String(d.bypass || "").includes(" + "));
				return {
					bypass: d.bypass,
					kind: d.kind,
					pct: d.pct,
					label: clean_Lbl,
					tip: p_Tip,
					w: is_Combo ? 36 : 18,
					short_Name: clean_Lbl || ((d.kind === "unbypass" || d.bypass === "DR/-") ? ("Physical -" + d.pct + "%") : (d.bypass + " -" + d.pct + "%"))
				};
			});
			if(typeof compare_Affinity_Entries === "function" && dr_Badges.length > 1)
			{
				dr_Badges.sort(compare_Affinity_Entries);
			}
		}
		const total_U = base_U + opt_U;
		if(kills <= 0 && total_U <= 0 && max_K <= 0) { return; }
		const mm_Meta = (mm_Key && typeof MONSTER_MANUAL_BY_NAME !== "undefined") ? MONSTER_MANUAL_BY_NAME.get(mm_Key) : null;
		const is_MM = Boolean(mm_Meta);
		const is_MM_Owned = is_MM && (typeof owned_Monster_Manual_Volumes === "undefined" || owned_Monster_Manual_Volumes.has(mm_Meta.vol));
		rows.push({
			name: n,
			kills: kills,
			raw_Kills: raw_Kills,
			max_K: max_K,
			is_Confirmed: is_Confirmed,
			base_U: base_U,
			opt_U: opt_U,
			total_U: total_U,
			mm_Key: mm_Key,
			mm_Meta: mm_Meta,
			is_MM: is_MM,
			is_MM_Owned: is_MM_Owned,
			sp_Note: sp_Note,
			names_Arr: names_Arr,
			dat_Stats: dat_Stats,
			has_Stats: has_Stats_Flag,
			is_Sneak_Imm: sneak_Imm_Flag,
			qid: qid,
			badges: dr_Badges
		});
	};

	if(!is_User_Seeded && bestiary_List && bestiary_List.length > 0)
	{
		for(let i = 0; i < bestiary_List.length; i++)
		{
			const entry = bestiary_List[i];
			const conf = (typeof is_Enemy_Kill_Count_Confirmed === "function") ? is_Enemy_Kill_Count_Confirmed(row_Data, entry.g) : false;
			push_Row(entry.g, Number(entry.k || 0), conf, entry);
		}
	}
	else
	{
		const raw_MK = (row_Data.monster_Kills && typeof row_Data.monster_Kills === "object") ? row_Data.monster_Kills : {};
		const ordered_Names = [];
		const seen_Names = new Set();
		for(const k of Object.keys(raw_MK))
		{
			if(Number(raw_MK[k] || 0) > 0) { ordered_Names.push(k); seen_Names.add(k); }
		}
		for(const k of Object.keys(mk_Max))
		{
			if(!seen_Names.has(k) && Number(mk_Max[k] || 0) > 0) { ordered_Names.push(k); seen_Names.add(k); }
		}
		if(!is_User_Seeded)
		{
			for(const k of Object.keys(u_Yield.by_Monster || {}))
			{
				const rec = u_Yield.by_Monster[k];
				if(!seen_Names.has(k) && ((Number(rec.base || 0) + Number(rec.optional || 0)) > 0))
				{
					ordered_Names.push(k);
					seen_Names.add(k);
				}
			}
		}
		for(let i = 0; i < ordered_Names.length; i++)
		{
			const n = ordered_Names[i];
			const conf = (typeof is_Enemy_Kill_Count_Confirmed === "function") ? is_Enemy_Kill_Count_Confirmed(row_Data, n) : Boolean(row_Data.monster_Kills_Manual);
			push_Row(n, Number(raw_MK[n] || 0), conf, bestiary_By_Group.get(n) || null);
		}
	}

	// Quest-level Total & Max kills (switches from ~ estimate to actuals once ALL enemy types are confirmed)
	let total_Typ = 0;
	let confirmed_Typ_Count = 0;
	let confirmed_Max_Count = 0;
	let logged_Max_Sum = 0;
	let unlogged_Max_Base_Sum = 0;
	for(let i = 0; i < rows.length; i++)
	{
		total_Typ += rows[i].kills;
		if(rows[i].is_Confirmed) { confirmed_Typ_Count++; }
		if(rows[i].max_K > 0)
		{
			confirmed_Max_Count++;
			logged_Max_Sum += rows[i].max_K;
		}
		else
		{
			unlogged_Max_Base_Sum += rows[i].kills;
		}
	}
	const all_Typ_Confirmed = rows.length > 0 && confirmed_Typ_Count === rows.length;
	const all_Max_Confirmed = rows.length > 0 && confirmed_Max_Count === rows.length;
	const wiki_Tot = (typeof DEFAULT_QUEST_KILL_TOTALS !== "undefined" && Array.isArray(DEFAULT_QUEST_KILL_TOTALS[qid])) ? DEFAULT_QUEST_KILL_TOTALS[qid] : null;
	const wiki_Est_Typ = wiki_Tot ? Number(wiki_Tot[0] || 0) : 0;
	const wiki_Est_Max = wiki_Tot ? Number(wiki_Tot[1] || 0) : 0;
	const wiki_Conq = wiki_Tot ? Number(wiki_Tot[2] || 0) : 0;
	let total_Max = 0;
	if(all_Max_Confirmed)
	{
		total_Max = logged_Max_Sum;
	}
	else if(confirmed_Max_Count > 0)
	{
		const ratio = (wiki_Est_Typ > 0 && wiki_Est_Max > wiki_Est_Typ) ? (wiki_Est_Max / wiki_Est_Typ) : 1.45;
		total_Max = Math.max(total_Typ, logged_Max_Sum + Math.round(unlogged_Max_Base_Sum * ratio));
	}
	else if(rows.length > 0)
	{
		total_Max = Math.max(total_Typ, wiki_Est_Max > 0 ? wiki_Est_Max : Math.round(total_Typ * 1.45));
	}

	return {
		rows: rows,
		total_Typ: total_Typ,
		total_Max: total_Max,
		confirmed_Typ_Count: confirmed_Typ_Count,
		confirmed_Max_Count: confirmed_Max_Count,
		all_Typ_Confirmed: all_Typ_Confirmed,
		all_Max_Confirmed: all_Max_Confirmed,
		wiki_Conq: wiki_Conq
	};
}

function build_Monster_Kills_Cell_HTML(row_Data)
{
	const data = get_Quest_Enemy_Display_Data(row_Data);
	const rows = data.rows;
	const avail_Px = get_Current_Monster_Kills_Content_Width();

	// Compute consistent per-quest monospaced column widths so counts & enemy names align cleanly
	let has_Any_MM = false;
	let has_Any_Est = false;
	let max_Kill_Digits = 0;
	let max_Uniq_Digits = 0;
	for(let i = 0; i < rows.length; i++)
	{
		if(rows[i].is_MM) { has_Any_MM = true; }
		if(rows[i].kills > 0 && !rows[i].is_Confirmed) { has_Any_Est = true; }
		if(rows[i].kills > 0)
		{
			const d = String(rows[i].kills).length;
			if(d > max_Kill_Digits) { max_Kill_Digits = d; }
		}
		if(rows[i].total_U > 0)
		{
			const u = String(rows[i].total_U).length;
			if(u > max_Uniq_Digits) { max_Uniq_Digits = u; }
		}
	}

	const chips = [];
	const NBSP = "\u00A0";
	const kill_Field_W = max_Kill_Digits > 0 ? (max_Kill_Digits + (has_Any_Est ? 1 : 0)) : 0;
	for(let i = 0; i < rows.length; i++)
	{
		const r = rows[i];
		const type_Word = r.total_U === 1 ? "type" : "types";
		const vol_Label = r.is_MM ? (r.mm_Meta.vol === 0 ? "Prologue" : ("Vol. " + r.mm_Meta.vol)) : "";
		const mm_Vol_Txt = r.is_MM
			? (r.is_MM_Owned
				? ("Monster Manual: " + r.mm_Key + " (" + vol_Label + ") — active, contributes to MM Slayer/Hunter XP")
				: ("In an unowned Monster Manual: " + r.mm_Key + " (" + vol_Label + " — inactive; toggle owned volumes in Monster Manual panel)"))
			: "Not in Monster Manual (combat / DR reference)";
		const count_Tip = r.kills > 0
			? ((r.is_Confirmed ? ("Confirmed typical kills: " + r.kills) : ("Estimated typical kills: ~" + r.kills + " (from quest conquest/onslaught × global scale)")) + (r.max_K > 0 ? (" | Confirmed Max: " + r.max_K) : ""))
			: (r.max_K > 0 ? ("Confirmed Max in quest: " + r.max_K) : "");
		const uniq_Tip = r.total_U > 0
			? ("(" + r.total_U + ") = " + r.total_U + " distinct " + r.name + " " + type_Word + " in quest" + (r.opt_U > 0 ? (" (" + r.base_U + " standard + " + r.opt_U + " rare/optional)") : ""))
			: "";
		const names_Tip = r.names_Arr.length > 0 ? ("Matching types (" + r.names_Arr.length + "): " + r.names_Arr.join(", ")) : "";
		const sp_Tip = r.sp_Note ? ("★ " + r.sp_Note) : "";
		const full_Tip = [r.name, mm_Vol_Txt, count_Tip, uniq_Tip, names_Tip, sp_Tip].filter(Boolean).join("\n");

		// Build monospaced aligned leading prefix with tilde hugging the first digit: "~12(3)", " ~8(1)", "  9(2)"
		let plain_Prefix = "";
		let html_Prefix = "";
		if(kill_Field_W > 0)
		{
			if(r.kills > 0)
			{
				const k_Digits = String(r.kills);
				const raw_Txt = (r.is_Confirmed ? "" : "~") + k_Digits;
				const pad_Left = NBSP.repeat(Math.max(0, kill_Field_W - raw_Txt.length));
				plain_Prefix += pad_Left + raw_Txt;
				html_Prefix += pad_Left + raw_Txt;
			}
			else
			{
				const k_Blank = NBSP.repeat(kill_Field_W);
				plain_Prefix += k_Blank;
				html_Prefix += k_Blank;
			}
		}
		if(max_Uniq_Digits > 0)
		{
			if(r.total_U > 0)
			{
				const u_Str = "(" + String(r.total_U).padStart(max_Uniq_Digits, NBSP) + ")";
				plain_Prefix += u_Str;
				html_Prefix += "<span class = \"mm_Chip_Uniq\">" + u_Str + "</span>";
			}
			else
			{
				const u_Pad = NBSP.repeat(max_Uniq_Digits + 2);
				plain_Prefix += u_Pad;
				html_Prefix += u_Pad;
			}
		}

		chips.push(build_Enemy_Inline_Row_HTML({
			name: r.name,
			qid: r.qid,
			has_Rich_Stats: Boolean(r.dat_Stats || r.has_Stats),
			is_Sneak_Imm: Boolean((r.dat_Stats && r.dat_Stats.si) || r.is_Sneak_Imm),
			is_MM: r.is_MM,
			is_MM_Owned: r.is_MM_Owned,
			mm_Vol: r.is_MM && r.mm_Meta ? r.mm_Meta.vol : -1,
			reserve_Book: has_Any_MM,
			is_Confirmed: r.is_Confirmed,
			has_Special: Boolean(r.sp_Note),
			count_Plain: plain_Prefix,
			count_HTML: html_Prefix,
			chip_Tip: full_Tip,
			badges: r.badges
		}, avail_Px));
	}

	// Quest-level Total Kills Estimate & Maximum strip
	let totals_HTML = "";
	if(rows.length > 0 && (data.total_Typ > 0 || data.total_Max > 0))
	{
		const typ_Str = (data.all_Typ_Confirmed ? "" : "~") + data.total_Typ;
		const max_Str = (data.all_Max_Confirmed ? "" : "~") + data.total_Max;
		const typ_Cls = data.all_Typ_Confirmed ? "mm_Tot_Val is_Confirmed" : "mm_Tot_Val";
		const max_Cls = data.all_Max_Confirmed ? "mm_Tot_Val is_Confirmed" : "mm_Tot_Val";
		const typ_Desc = data.all_Typ_Confirmed
			? ("Confirmed total typical kills: " + data.total_Typ + " (all " + rows.length + " enemy types confirmed)")
			: ("Estimated total typical kills: ~" + data.total_Typ + " (" + data.confirmed_Typ_Count + "/" + rows.length + " enemy types confirmed — confirm all via ✎ to switch to actuals)");
		const max_Desc = data.all_Max_Confirmed
			? ("Confirmed maximum enemies in quest: " + data.total_Max + " (all " + rows.length + " enemy Max counts logged)")
			: ("Estimated maximum enemies in quest: ~" + data.total_Max + (data.wiki_Conq > 0 ? (" (Wiki Conquest: " + data.wiki_Conq + ")") : "") + " (" + data.confirmed_Max_Count + "/" + rows.length + " enemy Max counts logged — fill all Max counts via ✎ to switch to actuals)");
		totals_HTML = "<div class = \"mm_Totals_Row\" title = \"" + escape_HTML_Attribute(typ_Desc + "\n" + max_Desc) + "\">"
			+ "<span>Total: <span class = \"" + typ_Cls + "\">" + typ_Str + "</span></span>"
			+ "<span class = \"mm_Tot_Sep\">·</span>"
			+ "<span>Max: <span class = \"" + max_Cls + "\">" + max_Str + "</span></span>"
			+ "</div>";
	}

	const bd = get_Quest_Monster_Manual_Breakdown(row_Data);
	const mm_XP = bd.total_XP;
	const tt = bd.lines.length > 0 ? ("Estimated Exp Reward from Monster Manual deeds:\n" + bd.lines.join("\n")) : "";
	const star_Mark = bd.unlocks_Milestone ? " ★" : "";
	const badge_Cls = bd.unlocks_Milestone ? "mm_XP_Badge unlocks_Milestone" : "mm_XP_Badge";
	const xp_HTML = mm_XP > 0
		? ("<span class = \"" + badge_Cls + "\" title = \"" + escape_HTML_Attribute(tt) + "\">Estimated Exp Reward: +~" + mm_XP + star_Mark + "</span>")
		: "<span class = \"mm_XP_Badge\"></span>";
	const status_Tag = data.all_Typ_Confirmed
		? "<span class = \"mm_Exact_Tag\" title = \"All enemy types confirmed (ignores global kill scale)\">Confirmed</span>"
		: (data.confirmed_Typ_Count > 0
			? ("<span class = \"mm_Partial_Tag\" title = \"" + data.confirmed_Typ_Count + " of " + rows.length + " enemy types confirmed\">" + data.confirmed_Typ_Count + "/" + rows.length + "</span>")
			: "");
	const content = chips.length > 0 ? chips.join("") : "<span class = \"mm_Empty\">-</span>";
	return "<div class = \"mm_Cell\"><div class = \"mm_Chips_Wrap\">" + content + "</div>" + totals_HTML + "<div class = \"mm_Cell_Footer\">" + xp_HTML + status_Tag + "<button type = \"button\" class = \"row_Action_Btn row_Edit_MM_Btn\" title = \"Log confirmed Typical &amp; Max enemy counts for this quest\">✎</button></div></div>";
}

function refresh_Monster_Kills_Cell_XP(row_Index)
{
	const row_Data = table_Body_Array[row_Index];
	const tr = table_Row_Elements[row_Index];
	if(!row_Data || !tr || column_Name_To_Array_Index.monster_Kills === undefined)
	{
		return;
	}
	const cell = tr.children[column_Name_To_Array_Index.monster_Kills];
	if(!cell || cell.dataset.lazy === "1")
	{
		return;
	}
	const bd = get_Quest_Monster_Manual_Breakdown(row_Data);
	const badge = cell.querySelector(".mm_XP_Badge");
	if(badge)
	{
		const mm_XP = bd.total_XP;
		if(mm_XP > 0)
		{
			badge.textContent = "Estimated Exp Reward: +~" + mm_XP + (bd.unlocks_Milestone ? " ★" : "");
			badge.classList.toggle("unlocks_Milestone", Boolean(bd.unlocks_Milestone));
			badge.title = bd.lines.length > 0 ? ("Estimated Exp Reward from Monster Manual deeds:\n" + bd.lines.join("\n")) : "";
		}
		else
		{
			badge.textContent = "";
			badge.classList.remove("unlocks_Milestone");
			badge.title = "";
		}
	}
}


function build_Completed_Cell_HTML(row_Data)
{
	const is_Chal = is_Challenge_Like_Row(row_Data);
	const has_Diff_Control = row_Data.adventure_Type !== "Solo Quest"
		&& row_Data.adventure_Type !== "Non-Adventure"
		&& row_Data.adventure_Type !== "Adventure Area"
		&& (is_Chal || row_Data.adventure_Type !== "Seasonal / Event");
	const has_Diff_Override = (row_Data.difficulty_Override && row_Data.difficulty_Override !== "Global")
		|| Number(row_Data.reaper_Level_Override || 0) > 0
		|| Number(row_Data.challenge_Level_Override || 0) > 0;
	const eff_Label = get_Effective_Difficulty_Label(row_Data);
	const short_Diff_Text = (eff_Label === "Elite" || eff_Label === "Hard" || eff_Label === "Normal" || eff_Label === "Casual") ? eff_Label[0] : eff_Label;
	const done_List = get_Completed_Difficulties_For_Row(row_Data);
	const diff_Btn_Class = "row_Diff_Btn"
		+ (has_Diff_Override ? " is_Overridden" : "")
		+ (eff_Label.startsWith("R") ? " is_Reaper_Diff" : (eff_Label === "Elite" ? " is_Elite_Diff" : (is_Chal ? " is_Chal_Diff" : "")));
	const diff_Title = is_Chal
		? (row_Data.adventure_Type === "Challenge"
			? ("Challenge Level: L" + get_Effective_Challenge_Level(row_Data) + " · " + get_Challenge_Effective_Star_Count(row_Data) + "/6 stars" + (is_Challenge_At_Max_Level(row_Data) ? " (Max Level — 6th star active)" : (" (Below max L" + get_Challenge_Level_Bounds(row_Data).max + " — 6th star missed)")) + " — click to adjust level or star count")
			: ("Challenge Level: L" + get_Effective_Challenge_Level(row_Data) + " (click to adjust)"))
		: ("Active / Next Difficulty: " + eff_Label + (done_List.length > 0 ? (" | Completed: " + done_List.join(", ")) : "") + " — click to change difficulty or toggle completed tiers");

	const cb_HTML = "<input type = \"checkbox\" class = \"completed_Main_Checkbox\" title = \"Mark quest completed / uncompleted\"" + (row_Data.completed === true ? " checked" : "") + ">";
	const btn_HTML = has_Diff_Control
		? ("<button type = \"button\" class = \"" + diff_Btn_Class + "\" title = \"" + escape_HTML_Attribute(diff_Title) + "\">" + escape_HTML_Attribute(short_Diff_Text) + "</button>")
		: "";
	const is_Skipped_Life = row_Data.skip_This_Life === true;
	const skip_Btn_HTML = "<button type = \"button\" class = \"skip_This_Life_Toggle_Btn" + (is_Skipped_Life ? " is_Active" : "") + "\" onclick = \"toggle_Row_Skip_This_Life_From_Button(this)\" title = \"" + (is_Skipped_Life ? "Marked Skip This Life — click to restore to routes & table" : "Mark Skip This Life (hides from table & optimal routes until TR/ETR)") + "\">⏭</button>";

	let done_HTML = "";
	if(has_Diff_Control && is_Chal && row_Data.adventure_Type === "Challenge" && done_List.length > 0)
	{
		let max_Stars_Done = 0;
		for(let d = 0; d < done_List.length; d++)
		{
			if(done_List[d] === "Challenge") { max_Stars_Done = 6; }
			else if(String(done_List[d]).startsWith("Challenge_")) { max_Stars_Done = Math.max(max_Stars_Done, Number(String(done_List[d]).slice("Challenge_".length)) || 0); }
		}
		if(max_Stars_Done > 0)
		{
			done_HTML = "<div class = \"completed_Done_Summary\" title = \"Best completed challenge stars this life: " + max_Stars_Done + "/6\">✓" + max_Stars_Done + "★</div>";
		}
	}
	else if(has_Diff_Control && !is_Chal && done_List.length > 0)
	{
		const order = ["Reaper", "Elite", "Hard", "Normal", "Casual"];
		const sorted_Done = order.filter(d => done_List.includes(d)).map(d => d[0]);
		if(sorted_Done.length > 0)
		{
			done_HTML = "<div class = \"completed_Done_Summary\" title = \"Completed: " + escape_HTML_Attribute(done_List.join(", ")) + "\">✓" + sorted_Done.join(",") + "</div>";
		}
	}
	return "<div class = \"completed_Cell\"><div class = \"completed_Top_Row\">" + cb_HTML + btn_HTML + skip_Btn_HTML + "</div>" + done_HTML + "</div>";
}

function refresh_Completed_Cell_UI(row_Index)
{
	const row = table_Body_Array[row_Index];
	const tr = table_Row_Elements[row_Index];
	const col_Idx = column_Name_To_Array_Index.completed;
	if(!row || !tr || col_Idx === undefined || !tr.children[col_Idx]) { return; }
	tr.children[col_Idx].innerHTML = build_Completed_Cell_HTML(row);
	tr.classList.toggle("is_Skipped_This_Life", row.skip_This_Life === true);
}

function toggle_Row_Skip_This_Life(row_Index, forced_Val = null, suppress_Toast = false)
{
	const row = table_Body_Array[row_Index];
	if(!row) { return; }
	const prev_Val = row.skip_This_Life === true;
	const prev_Forced = row.force_Include_This_Life === true;
	const next_Val = (forced_Val === null || forced_Val === undefined) ? !prev_Val : Boolean(forced_Val);
	if(next_Val === prev_Val) { return; }
	const row_ID = get_Row_ID(row);
	push_Undo_Action((next_Val ? "Skip this life: " : "Restore: ") + row.adventure_Name, function()
	{
		const cur_Idx = get_Current_Row_Index_By_ID(row_ID);
		if(cur_Idx === -1) { return; }
		table_Body_Array[cur_Idx].skip_This_Life = prev_Val;
		table_Body_Array[cur_Idx].force_Include_This_Life = prev_Forced;
		if(typeof refresh_Completed_Cell_UI === "function") { refresh_Completed_Cell_UI(cur_Idx); }
		filter_Table_Rows();
		const pl_Modal = document.getElementById("planners_Modal");
		if(pl_Modal && pl_Modal.style.display !== "none" && typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
	});
	row.skip_This_Life = next_Val;
	if(next_Val) { row.force_Include_This_Life = false; }
	if(typeof refresh_Completed_Cell_UI === "function") { refresh_Completed_Cell_UI(row_Index); }
	filter_Table_Rows();
	mark_State_Dirty();
	if(!suppress_Toast && typeof show_Toast_Message === "function")
	{
		show_Toast_Message((next_Val ? "Skipped this life: " : "Restored to this life: ") + row.adventure_Name + " (Ctrl+Z to undo)");
	}
	const pl_Modal = document.getElementById("planners_Modal");
	if(pl_Modal && pl_Modal.style.display !== "none")
	{
		if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
		if(typeof render_Hub_Proximity_Tab === "function")
		{
			const prox_P = document.getElementById("pl_Panel_proximity");
			if(prox_P && prox_P.style.display !== "none") { render_Hub_Proximity_Tab(); }
		}
	}
}

function toggle_Row_Force_Include_This_Life(row_Index, forced_Val = null, suppress_Toast = false)
{
	const row = table_Body_Array[row_Index];
	if(!row) { return; }
	const prev_Val = row.force_Include_This_Life === true;
	const prev_Skipped = row.skip_This_Life === true;
	const next_Val = (forced_Val === null || forced_Val === undefined) ? !prev_Val : Boolean(forced_Val);
	if(next_Val === prev_Val) { return; }
	const row_ID = get_Row_ID(row);
	push_Undo_Action((next_Val ? "Force add to route: " : "Remove forced quest: ") + row.adventure_Name, function()
	{
		const cur_Idx = get_Current_Row_Index_By_ID(row_ID);
		if(cur_Idx === -1) { return; }
		table_Body_Array[cur_Idx].force_Include_This_Life = prev_Val;
		table_Body_Array[cur_Idx].skip_This_Life = prev_Skipped;
		if(typeof refresh_Completed_Cell_UI === "function") { refresh_Completed_Cell_UI(cur_Idx); }
		filter_Table_Rows();
		if(typeof last_Generated_Optimal_Route !== "undefined" && last_Generated_Optimal_Route && typeof generate_And_Render_Optimal_Route === "function")
		{
			generate_And_Render_Optimal_Route();
		}
		const pl_Modal = document.getElementById("planners_Modal");
		if(pl_Modal && pl_Modal.style.display !== "none" && typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
	});
	row.force_Include_This_Life = next_Val;
	if(next_Val) { row.skip_This_Life = false; }
	if(typeof refresh_Completed_Cell_UI === "function") { refresh_Completed_Cell_UI(row_Index); }
	filter_Table_Rows();
	if(typeof last_Generated_Optimal_Route !== "undefined" && last_Generated_Optimal_Route && typeof generate_And_Render_Optimal_Route === "function")
	{
		generate_And_Render_Optimal_Route();
	}
	mark_State_Dirty();
	if(!suppress_Toast && typeof show_Toast_Message === "function")
	{
		const min_L = typeof get_Quest_Min_Entry_Level === "function" ? get_Quest_Min_Entry_Level(row) : Math.max(1, Number(row.level || 1) - 3);
		show_Toast_Message(next_Val
			? ("🎯 Force-added to route: " + row.adventure_Name + " (routes at fastest detour at L" + min_L + "+ · Ctrl+Z to undo)")
			: ("Removed forced quest: " + row.adventure_Name + " (Ctrl+Z to undo)"));
	}
	const pl_Modal = document.getElementById("planners_Modal");
	if(pl_Modal && pl_Modal.style.display !== "none")
	{
		if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
		if(typeof render_Hub_Proximity_Tab === "function")
		{
			const prox_P = document.getElementById("pl_Panel_proximity");
			if(prox_P && prox_P.style.display !== "none") { render_Hub_Proximity_Tab(); }
		}
	}
}

function toggle_Row_Skip_This_Life_From_Button(btn_El)
{
	const idx = get_Row_Index_From_Element(btn_El);
	if(idx >= 0) { toggle_Row_Skip_This_Life(idx); }
}

function on_Hide_Skip_This_Life_Filter_Changed(checked)
{
	const show_Skipped = !Boolean(checked);
	if(typeof hub_Map_Pin_Filters !== "undefined" && hub_Map_Pin_Filters)
	{
		hub_Map_Pin_Filters.show_Skip_Life = show_Skipped;
	}
	const hm_Cb = document.getElementById("hm_Pin_Show_Skip_Life_Cb");
	if(hm_Cb) { hm_Cb.checked = show_Skipped; }
	filter_Table_Rows();
	mark_State_Dirty();
}

function clear_All_Skip_This_Life()
{
	const skipped_IDs = [];
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		if(table_Body_Array[i].skip_This_Life === true) { skipped_IDs.push(get_Row_ID(table_Body_Array[i])); }
	}
	if(skipped_IDs.length === 0) { return; }
	push_Undo_Action("Restore " + skipped_IDs.length + " skipped-this-life quest(s)", function()
	{
		for(let i = 0; i < skipped_IDs.length; i++)
		{
			const idx = get_Current_Row_Index_By_ID(skipped_IDs[i]);
			if(idx >= 0)
			{
				table_Body_Array[idx].skip_This_Life = true;
				if(typeof refresh_Completed_Cell_UI === "function") { refresh_Completed_Cell_UI(idx); }
			}
		}
		filter_Table_Rows();
		const pl_Modal = document.getElementById("planners_Modal");
		if(pl_Modal && pl_Modal.style.display !== "none" && typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
	});
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		if(table_Body_Array[i].skip_This_Life === true)
		{
			table_Body_Array[i].skip_This_Life = false;
			if(typeof refresh_Completed_Cell_UI === "function") { refresh_Completed_Cell_UI(i); }
		}
	}
	filter_Table_Rows();
	mark_State_Dirty();
	if(typeof show_Toast_Message === "function") { show_Toast_Message("Restored " + skipped_IDs.length + " skipped quest(s)"); }
}

function build_Chain_Badge_HTML(row_Data)
{
	const st = get_Quest_Chain_Status(row_Data);
	if(!st)
	{
		return "";
	}
	const ch = st.chain;
	const rollup = get_Chain_Rollup_Stats(ch, row_Data.adventure_Tier);
	const is_Walk_Up = Boolean(st.is_Target && st.walk_Up_Target);
	const label = is_Walk_Up
		? "Walk-Up ✓"
		: (st.is_Target
			? (st.is_Flagged ? "Flagged ✓" : ("Flag " + st.done_Count + "/" + st.total_Count))
			: ("Chain " + st.done_Count + "/" + st.total_Count));
	const cls = "chain_Flag_Badge"
		+ (is_Walk_Up ? " is_Walk_Up" : (st.is_Target ? (st.is_Flagged ? " is_Flagged" : " is_Pending") : (st.is_Flagged ? " is_Chain_Done" : " is_Chain_Member")));

	const lines = [ch.name];
	if(ch.note) { lines.push(ch.note); }
	if(is_Walk_Up)
	{
		lines.push("Walk-Up Raid: No quest flagging prerequisites required to enter.");
	}
	else if(st.is_Target && st.opener_Bypassable)
	{
		lines.push("Party Opener Eligible: A flagged teammate or alt can open this quest for full XP, Favor & Loot.");
	}
	lines.push("Chain Rollup (" + rollup.count + " quests): " + rollup.xp.toLocaleString() + " Exp · " + rollup.time + "m · W/T: " + rollup.wt);
	lines.push(is_Walk_Up ? "Related Storyline Quests:" : (st.is_Target ? "Prerequisites:" : "Chain Progress:"));
	for(let i = 0; i < st.prereq_States.length; i++)
	{
		const p = st.prereq_States[i];
		lines.push("  " + (p.done ? "✓ " : "○ ") + p.name);
	}
	lines.push("(Click badge to filter table to this chain)");
	return "<button type = \"button\" class = \"" + cls + "\" data-chain-id = \"" + escape_HTML_Attribute(ch.id) + "\" title = \"" + escape_HTML_Attribute(lines.join("\n")) + "\">" + escape_HTML_Attribute(label) + "</button>";
}

function refresh_Chain_Badges_For_Quest(adventure_Name)
{
	if(!adventure_Name || typeof QUEST_CHAINS_BY_MEMBER === "undefined" || table_Body_Loaded !== true)
	{
		return;
	}
	const chains = QUEST_CHAINS_BY_MEMBER.get(adventure_Name);
	if(!chains || chains.length === 0)
	{
		return;
	}
	const names_To_Update = new Set();
	for(let i = 0; i < chains.length; i++)
	{
		for(let j = 0; j < chains[i].prereqs.length; j++) { names_To_Update.add(chains[i].prereqs[j]); }
		for(let j = 0; j < chains[i].targets.length; j++) { names_To_Update.add(chains[i].targets[j]); }
	}
	const tiers = ["Heroic", "Epic", "Legendary"];
	for(const q_Name of names_To_Update)
	{
		for(let t = 0; t < tiers.length; t++)
		{
			const idx = adventure_Name_To_Table_Index_Map.get(tiers[t] + " " + q_Name);
			if(idx !== undefined && table_Row_Elements[idx])
			{
				const name_Td = table_Row_Elements[idx].children[column_Name_To_Array_Index.adventure_Name];
				if(name_Td)
				{
					name_Td.innerHTML = build_Adventure_Name_Cell_HTML(table_Body_Array[idx]);
				}
			}
		}
	}
}

function build_Adventure_Name_Cell_HTML(row_Data)
{
	const row_ID = get_Row_ID(row_Data);
	const is_Custom = row_Data.entry_Kind === "custom" || !BASE_ROWS_BY_ID.has(row_ID);
	const base = BASE_ROWS_BY_ID.get(row_ID);
	const has_Overrides = !is_Custom && base
		? (table_Body_Loaded === true
			? (compute_Row_Override(row_Data, base) !== null)
			: Boolean(typeof user_State !== "undefined" && user_State && user_State.row_Overrides && user_State.row_Overrides[row_ID]))
		: false;

	const name_HTML = (row_Data.adventure_Link && row_Data.adventure_Link !== "")
		? ("<a href = \"" + escape_HTML_Attribute(row_Data.adventure_Link) + "\">" + escape_HTML_Attribute(row_Data.adventure_Name) + "</a>")
		: ("<span>" + escape_HTML_Attribute(row_Data.adventure_Name) + "</span>");

	const guide_Badge = typeof build_Guide_Badge_HTML === "function" ? build_Guide_Badge_HTML(row_Data) : "";
	const chain_Badge = build_Chain_Badge_HTML(row_Data);
	const lfm_Badge = typeof build_Live_LFM_Badge_HTML === "function" ? build_Live_LFM_Badge_HTML(row_Data) : "";
	const rk_Info = typeof get_Quest_Ransack_Info === "function" ? get_Quest_Ransack_Info(row_Data) : null;
	const rk_Badge = (rk_Info && rk_Info.count >= 4)
		? (" <span class = \"ransack_Badge" + (rk_Info.is_Ransacked ? " is_Ransacked" : (rk_Info.is_Warning ? " is_Warning" : "")) + "\" title = \"7-day runs: " + rk_Info.count + "/7 (oldest clears in " + escape_HTML_Attribute(rk_Info.reset_Text || "<1h") + ")\">" + rk_Info.count + "/7</span>")
		: "";
	const raid_Lock = typeof get_Raid_Lockout_Info === "function" ? get_Raid_Lockout_Info(row_Data) : null;
	const raid_Badge = (raid_Lock && raid_Lock.on_Timer)
		? (" <span class = \"raid_Lockout_Badge\" title = \"" + escape_HTML_Attribute("66-hour Raid Lockout · Unlocks " + raid_Lock.unlocks_Text + " (open Planners → Raid Timers to bypass)") + "\">🔒 " + escape_HTML_Attribute(raid_Lock.remaining_Short) + "</span>")
		: "";

	const q_Map_Key = (typeof resolve_Quest_Interior_Key === "function")
		? resolve_Quest_Interior_Key(row_Data.adventure_Name)
		: null;
	const q_Map_Btn = q_Map_Key
		? ("<button type = \"button\" class = \"row_Action_Btn row_Quest_Map_Btn\" onclick = \"open_Quest_Map_From_Table(event, '" + escape_HTML_Attribute(q_Map_Key).replace(/'/g, "\\'") + "')\" title = \"Open interactive 3D Quest Map &amp; Route\">🗺</button>")
		: "";

	let actions = "<span class = \"row_Inline_Actions\">" + q_Map_Btn;
	if(is_Custom)
	{
		actions += "<button type = \"button\" class = \"row_Action_Btn row_Edit_Custom_Btn\" title = \"Edit custom entry\">✎</button>"
			+ "<button type = \"button\" class = \"row_Action_Btn row_Delete_Custom_Btn\" title = \"Delete custom entry\">✕</button>";
	}
	else
	{
		actions += "<button type = \"button\" class = \"row_Action_Btn row_Reset_Btn" + (has_Overrides ? " has_Overrides" : "") + "\" title = \"Reset this row back to defaults\">↺</button>";
	}
	actions += "</span>";
	return "<div class = \"adventure_Name_Cell\"><span class = \"adventure_Name_Main\">" + guide_Badge + name_HTML + (is_Custom ? " <span class = \"custom_Entry_Tag\">Custom</span>" : "") + (chain_Badge ? (" " + chain_Badge) : "") + rk_Badge + raid_Badge + lfm_Badge + "</span>" + actions + "</div>";
}

function refresh_Row_Action_Buttons(row_Index)
{
	const row_Data = table_Body_Array[row_Index];
	const tr = table_Row_Elements[row_Index];
	if(!row_Data || !tr)
	{
		return;
	}
	const comp_Td = tr.children[column_Name_To_Array_Index.completed];
	if(comp_Td)
	{
		comp_Td.innerHTML = build_Completed_Cell_HTML(row_Data);
	}
	const name_Td = tr.children[column_Name_To_Array_Index.adventure_Name];
	if(name_Td)
	{
		name_Td.innerHTML = build_Adventure_Name_Cell_HTML(row_Data);
	}
	if(typeof schedule_Hub_Map_Live_Row_Refresh === "function")
	{
		schedule_Hub_Map_Live_Row_Refresh();
	}
}

const LAZY_HEAVY_COLUMN_NAMES = new Set(["chest_Properties", "available_Items", "optional_Objectives", "monster_Kills", "damage_Reduction_Information", "quest_Dangers"]);
const lazy_Column_Needs_Hydration = new Set();
const PROGRESSIVE_INITIAL_HYDRATE_ROWS = 45;
let _table_Row_Hydration_Observer = null;

function _hydrate_Single_Lazy_Cell(tr, td, row, prop)
{
	if(!td || !row) { return; }
	if(prop === "chest_Properties")
	{
		td.innerHTML = render_Chest_Properties_HTML(row);
		tr._chest_Dirty = false;
	}
	else if(prop === "available_Items") { td.innerHTML = build_Available_Items_Cell_HTML(row); }
	else if(prop === "optional_Objectives") { td.innerHTML = (row.optional_Objectives && row.optional_Objectives.length > 0) ? build_Optional_Objectives_HTML(row) : ""; }
	else if(prop === "monster_Kills")
	{
		td.innerHTML = build_Monster_Kills_Cell_HTML(row);
		tr._mm_Width_Ver = current_MM_Width_Version;
	}
	else if(prop === "damage_Reduction_Information") { td.innerHTML = build_DR_Column_Cell_HTML(row); }
	else if(prop === "quest_Dangers") { td.innerHTML = build_Quest_Dangers_Cell_HTML(row); }
	delete td.dataset.lazy;
}

function hydrate_Table_Row_Lazy_Cells(tr)
{
	if(!tr || tr.dataset.rowLazy !== "1") { return; }
	const row_Idx = (tr.dataset && tr.dataset.rowId && row_ID_To_Index_Map.has(tr.dataset.rowId))
		? row_ID_To_Index_Map.get(tr.dataset.rowId) : -1;
	if(row_Idx < 0 || !table_Body_Array[row_Idx]) { delete tr.dataset.rowLazy; return; }
	const row = table_Body_Array[row_Idx];
	let any_Still_Lazy = false;
	for(let c = 0; c < column_Properties.length; c++)
	{
		const prop = column_Properties[c].name;
		if(!LAZY_HEAVY_COLUMN_NAMES.has(prop)) { continue; }
		const td = tr.children[c];
		if(!td) { continue; }
		const needs = td.dataset.lazy === "1" || (prop === "chest_Properties" && tr._chest_Dirty);
		if(!needs) { continue; }
		if(column_Properties[c].visible === false)
		{
			any_Still_Lazy = true;
			continue;
		}
		_hydrate_Single_Lazy_Cell(tr, td, row, prop);
	}
	if(!any_Still_Lazy)
	{
		delete tr.dataset.rowLazy;
		if(_table_Row_Hydration_Observer) { _table_Row_Hydration_Observer.unobserve(tr); }
	}
}

function ensure_Table_Row_Hydration_Observer()
{
	if(_table_Row_Hydration_Observer || typeof IntersectionObserver === "undefined") { return _table_Row_Hydration_Observer; }
	_table_Row_Hydration_Observer = new IntersectionObserver(function(entries)
	{
		for(let i = 0; i < entries.length; i++)
		{
			if(entries[i].isIntersecting)
			{
				const tr = entries[i].target;
				hydrate_Table_Row_Lazy_Cells(tr);
			}
		}
	}, { rootMargin: "700px 0px", threshold: 0 });
	return _table_Row_Hydration_Observer;
}

function hydrate_Top_Visible_Rows(limit = PROGRESSIVE_INITIAL_HYDRATE_ROWS)
{
	let count = 0;
	for(let i = 0; i < table_Row_Elements.length && count < limit; i++)
	{
		const tr = table_Row_Elements[i];
		if(!tr || tr.classList.contains("is_Filtered")) { continue; }
		if(tr.dataset.rowLazy === "1") { hydrate_Table_Row_Lazy_Cells(tr); }
		count++;
	}
}

function build_Available_Items_Cell_HTML(row_Data)
{
	if(typeof build_Redesigned_Available_Items_Cell_HTML === "function")
	{
		return build_Redesigned_Available_Items_Cell_HTML(row_Data);
	}
	const sorted_Items = (row_Data.available_Items || []).slice().sort(compare_Items_By_Chest_Priority);
	let items_HTML = "";
	for(let j = 0; j < sorted_Items.length; j++)
	{
		const current_Item = sorted_Items[j];
		const item_Key = get_Item_Short_Key(current_Item.item_Link);
		const reg = ITEMS_BY_ID.get(item_Key);
		const is_Obtained = Boolean(reg && reg.obtained);
		const custom_Val = Number((reg && reg.custom_Value) || 0);
		const note_Text = current_Item.item_Note ? String(current_Item.item_Note) : "";
		const note_Attrs = note_Text ? " data-item-note = \"" + escape_HTML_Attribute(note_Text) + "\"" : "";
		const note_Class = note_Text ? " has_Item_Note" : "";
		const obtained_Class = is_Obtained ? " is_Obtained" : "";
		const val_Btn_Class = custom_Val !== 0 ? "item_Value_Btn has_Value" : "item_Value_Btn";
		const val_Btn_Text = custom_Val !== 0 ? ((custom_Val > 0 ? "+" : "") + custom_Val) : "+";
		const escaped_Key = escape_HTML_Attribute(item_Key);
		const data_Text = escape_HTML_Attribute(current_Item.item_Minimum_Level + " " + current_Item.item_Name);
		items_HTML += "<span class = \"item_Single_Entry " + current_Item.item_Type + note_Class + obtained_Class + "\" data-item-key = \"" + escaped_Key + "\" data-item-name = \"" + escape_HTML_Attribute(current_Item.item_Name) + "\" data-item-ml = \"" + current_Item.item_Minimum_Level + "\" data-item-type = \"" + escape_HTML_Attribute(current_Item.item_Type) + "\"" + note_Attrs + " data-text_content = \"" + data_Text + "\"><input type = \"checkbox\" class = \"item_Obtained_Checkbox\" data-item-key = \"" + escaped_Key + "\" title = \"Mark item obtained\"" + (is_Obtained ? " checked" : "") + "><button type = \"button\" class = \"" + val_Btn_Class + "\" data-item-key = \"" + escaped_Key + "\" title = \"Set custom item weight value\">" + val_Btn_Text + "</button><span class = \"item_Minimum_Level_Title\">" + current_Item.item_Minimum_Level + "&nbsp;</span><a class = \"item_Name_Title\" href = " + current_Item.item_Link + ">" + current_Item.item_Name + "</a></span>";
	}
	return items_HTML;
}

function hydrate_Lazy_Column_Cells(column_Index)
{
	const prop = column_Properties[column_Index] ? column_Properties[column_Index].name : "";
	if(!LAZY_HEAVY_COLUMN_NAMES.has(prop)) { return; }
	const needs_Full = lazy_Column_Needs_Hydration.has(column_Index);
	if(!needs_Full && prop !== "chest_Properties") { return; }
	const obs = ensure_Table_Row_Hydration_Observer();
	const row_Count = table_Body_Array.length;
	let hydrated_Vis = 0;
	for(let i = 0; i < row_Count; i++)
	{
		const tr = table_Row_Elements[i];
		const row = table_Body_Array[i];
		if(!tr || !row || !tr.children[column_Index]) { continue; }
		const td = tr.children[column_Index];
		const wants = (prop === "chest_Properties") ? (needs_Full || td.dataset.lazy === "1" || tr._chest_Dirty) : (td.dataset.lazy === "1");
		if(!wants) { continue; }
		const is_Hidden_Row = tr.classList.contains("is_Filtered");
		if(!is_Hidden_Row && hydrated_Vis < PROGRESSIVE_INITIAL_HYDRATE_ROWS)
		{
			_hydrate_Single_Lazy_Cell(tr, td, row, prop);
			hydrated_Vis++;
		}
		else if(obs)
		{
			td.dataset.lazy = "1";
			tr.dataset.rowLazy = "1";
			obs.observe(tr);
		}
		else
		{
			_hydrate_Single_Lazy_Cell(tr, td, row, prop);
		}
	}
	lazy_Column_Needs_Hydration.delete(column_Index);
}

function create_Table_Row_Element(row_Data, i)
{
	row_Data._search_Text = build_Search_Text(row_Data);
	const new_Table_Row = document.createElement("TR");
	const row_ID = get_Row_ID(row_Data);
	new_Table_Row.dataset.rowId = row_ID;
	row_ID_To_Index_Map.set(row_ID, i);
	table_Row_Elements[i] = new_Table_Row;

	for(let col_Index = 0; col_Index < column_Properties.length; col_Index++)
	{
		const property = column_Properties[col_Index].name;
		const col_Hidden = column_Properties[col_Index].visible === false;
		const new_Table_Data = document.createElement("TD");
		if(property === "completed")
		{
			const comp_HTML = build_Completed_Cell_HTML(row_Data);
			row_Data._last_Comp_HTML = comp_HTML;
			new_Table_Data.innerHTML = comp_HTML;
		}
		else if(property === "adventure_Name")
		{
			new_Table_Data.innerHTML = build_Adventure_Name_Cell_HTML(row_Data);
			adventure_Name_To_Table_Index_Map.set((row_Data.adventure_Tier + " " + row_Data.adventure_Name), i);
		}
		else if(property === "location")
		{
			if(row_Data.location && row_Data.location !== "-")
			{
				new_Table_Data.innerHTML = build_Location_Subsection_Links_HTML(row_Data.location, row_Data.location_Link);
			}
			else
			{
				new_Table_Data.textContent = row_Data.location || "-";
			}
			const giver_Tip = build_Quest_Giver_Tooltip_Text(row_Data);
			if(giver_Tip) { new_Table_Data.title = giver_Tip; }
		}
		else if(property === "patron")
		{
			const p_Link = PATRON_WIKI_LINKS[row_Data.patron];
			if(p_Link)
			{
				new_Table_Data.innerHTML = "<a href = \"" + escape_HTML_Attribute(p_Link) + "\">" + escape_HTML_Attribute(row_Data.patron) + "</a>";
			}
			else
			{
				new_Table_Data.textContent = row_Data.patron || "-";
			}
		}
		else if(property === "adventure_Pack")
		{
			if(row_Data.adventure_Pack_Link && row_Data.adventure_Pack_Link !== "")
			{
				new_Table_Data.innerHTML = "<a href = \"" + escape_HTML_Attribute(row_Data.adventure_Pack_Link) + "\">" + escape_HTML_Attribute(row_Data.adventure_Pack) + "</a>";
			}
			else
			{
				new_Table_Data.textContent = row_Data.adventure_Pack;
			}
		}
		else if(property === "chest_Properties")
		{
			new_Table_Data.classList.add("object_List_Table_Data");
			if(col_Hidden)
			{
				new_Table_Data.dataset.lazy = "1";
				lazy_Column_Needs_Hydration.add(col_Index);
			}
			else
			{
				new_Table_Data.innerHTML = render_Chest_Properties_HTML(row_Data);
			}
		}
		else if(property === "available_Items")
		{
			new_Table_Data.classList.add("object_List_Table_Data");
			if(col_Hidden)
			{
				new_Table_Data.dataset.lazy = "1";
				lazy_Column_Needs_Hydration.add(col_Index);
			}
			else
			{
				new_Table_Data.innerHTML = build_Available_Items_Cell_HTML(row_Data);
			}
		}
		else if(property === "saga_Contribution")
		{
			if(row_Data.saga_Contribution && row_Data.saga_Contribution !== "-")
			{
				const saga_Names = row_Data.saga_Contribution.split(", ");
				const saga_Links = (row_Data.saga_Link || "").split(", ");
				if(saga_Names.length !== saga_Links.length || !row_Data.saga_Link)
				{
					new_Table_Data.textContent = row_Data.saga_Contribution;
				}
				else
				{
					let saga_HTML = "";
					for(let j = 0; j < saga_Names.length; j++)
					{
						saga_HTML += "<a href = \"" + escape_HTML_Attribute(saga_Links[j]) + "\">" + escape_HTML_Attribute(saga_Names[j]) + "</a>";
						if(j !== saga_Names.length - 1)
						{
							saga_HTML += ", ";
						}
					}
					new_Table_Data.innerHTML = saga_HTML;
				}
			}
			else
			{
				new_Table_Data.textContent = row_Data.saga_Contribution || "-";
			}
		}
		else if(property === "base_Experience")
		{
			new_Table_Data.textContent = get_Effective_Base_Experience(row_Data);
		}
		else if(property === "total_Experience")
		{
			set_Total_Experience(i);
			const xp_HTML = format_Total_Experience_Cell_HTML(row_Data);
			row_Data._last_Total_XP_HTML = xp_HTML;
			new_Table_Data.innerHTML = xp_HTML;
		}
		else if(property === "experience_Modifiers")
		{
			new_Table_Data.classList.add("object_List_Table_Data");
			new_Table_Data.innerHTML = build_Experience_Modifiers_HTML(row_Data);
		}
		else if(property === "optional_Objectives")
		{
			new_Table_Data.classList.add("object_List_Table_Data");
			if(row_Data.optional_Objectives && row_Data.optional_Objectives.length > 0)
			{
				for(let j = 0; j < row_Data.optional_Objectives.length; j++)
				{
					set_Optional_Objective_Parameter(i, j, 'experience');
				}
				if(col_Hidden)
				{
					new_Table_Data.dataset.lazy = "1";
					lazy_Column_Needs_Hydration.add(col_Index);
				}
				else
				{
					new_Table_Data.innerHTML = build_Optional_Objectives_HTML(row_Data);
				}
			}
		}
		else if(property === "reaper_Experience")
		{
			set_Reaper_Experience(i);
			new_Table_Data.textContent = row_Data.reaper_Experience;
		}
		else if(property === "available_Favor")
		{
			set_Available_Favor(i);
			new_Table_Data.textContent = row_Data.available_Favor;
		}
		else if(property === "average_Sentient_Experience")
		{
			set_Sentient_Experience(i, true);
			new_Table_Data.textContent = row_Data.average_Sentient_Experience;
		}
		else if(property === "average_Reaper_Fragments")
		{
			if(row_Data._reaper_Frags_Tooltip === undefined)
			{
				set_Sentient_Experience(i, true);
			}
			new_Table_Data.textContent = row_Data.average_Reaper_Fragments;
			new_Table_Data.dataset.lazyTip = "reaper_Frags";
		}
		else if(property === "cluster_Density")
		{
			const cm = Number(row_Data.cluster_Density || 0);
			new_Table_Data.textContent = (typeof format_Cluster_Density_Minutes === "function") ? format_Cluster_Density_Minutes(cm) : (Math.round(cm) + "m");
		}
		else if(property === "total_Weight")
		{
			set_Total_Weight(i);
			new_Table_Data.textContent = row_Data.total_Weight;
		}
		else if(property === "base_Time")
		{
			new_Table_Data.textContent = row_Data.base_Time[active_Timing_Profile_Name] ?? row_Data.base_Time.Default ?? 0;
		}
		else if(property === "proximity_Time")
		{
			new_Table_Data.innerHTML = "<span class = \"prox_Cell_Val\">—</span>";
		}
		else if(property === "travel_Time")
		{
			new_Table_Data.innerHTML = format_Travel_Time_Cell_HTML(row_Data);
			new_Table_Data.dataset.lazyTip = "travel_Time";
		}
		else if(property === "total_Time")
		{
			set_Total_Time(i);
			new_Table_Data.textContent = row_Data.total_Time;
			new_Table_Data.dataset.lazyTip = "total_Time";
		}
		else if(property === "total_Weight_Over_Time")
		{
			set_Total_Weight_Over_Time(i);
			new_Table_Data.textContent = row_Data.total_Weight_Over_Time;
			new_Table_Data.dataset.lazyTip = "wt";
		}
		else if(property === "collectables")
		{
			new_Table_Data.innerHTML = build_Collectables_Cell_HTML(row_Data);
		}
		else if(property === "monster_Kills")
		{
			new_Table_Data.classList.add("object_List_Table_Data");
			if(col_Hidden)
			{
				new_Table_Data.dataset.lazy = "1";
				lazy_Column_Needs_Hydration.add(col_Index);
			}
			else
			{
				new_Table_Data.innerHTML = build_Monster_Kills_Cell_HTML(row_Data);
			}
		}
		else if(property === "damage_Reduction_Information")
		{
			new_Table_Data.classList.add("dr_Col_Td");
			if(col_Hidden)
			{
				new_Table_Data.dataset.lazy = "1";
				lazy_Column_Needs_Hydration.add(col_Index);
			}
			else
			{
				new_Table_Data.innerHTML = build_DR_Column_Cell_HTML(row_Data);
			}
		}
		else if(property === "quest_Tags")
		{
			new_Table_Data.innerHTML = build_Quest_Tags_Cell_HTML(row_Data);
		}
		else if(property === "combat_Difficulty")
		{
			new_Table_Data.innerHTML = build_Combat_Difficulty_Cell_HTML(row_Data);
		}
		else if(property === "quest_Dangers")
		{
			if(col_Hidden)
			{
				new_Table_Data.dataset.lazy = "1";
				lazy_Column_Needs_Hydration.add(col_Index);
			}
			else
			{
				new_Table_Data.innerHTML = build_Quest_Dangers_Cell_HTML(row_Data);
			}
		}
		else if(property === "average_Platinum")
		{
			new_Table_Data.innerHTML = build_Platinum_Cell_HTML(row_Data);
		}
		else
		{
			new_Table_Data.textContent = row_Data[property];
		}
		if(property === "base_Time" || property === "custom_Weight" || property === "notes")
		{
			new_Table_Data.setAttribute("contenteditable", "true");
		}
		new_Table_Row.appendChild(new_Table_Data);
	}
	new_Table_Row._mm_Width_Ver = current_MM_Width_Version;
	return new_Table_Row;
}

function compare_Rows_Default_Order(a, b)
{
	const lvl_Diff = Number(a.level || 0) - Number(b.level || 0);
	if(lvl_Diff !== 0) { return lvl_Diff; }
	const loc_Diff = String(a.location || "").localeCompare(String(b.location || ""));
	if(loc_Diff !== 0) { return loc_Diff; }
	const wt_Diff = Number(b.total_Weight_Over_Time || 0) - Number(a.total_Weight_Over_Time || 0);
	if(wt_Diff !== 0) { return wt_Diff; }
	const name_Diff = String(a.adventure_Name || "").localeCompare(String(b.adventure_Name || ""));
	if(name_Diff !== 0) { return name_Diff; }
	return String(a.adventure_Tier || "").localeCompare(String(b.adventure_Tier || ""));
}

function apply_Table_Order_From_Pairs(paired)
{
	const fragment = document.createDocumentFragment();
	adventure_Name_To_Table_Index_Map.clear();
	row_ID_To_Index_Map.clear();
	let visible_Idx = 0;
	for(let i = 0; i < paired.length; i++)
	{
		table_Body_Array[i] = paired[i].data;
		table_Row_Elements[i] = paired[i].tr;
		row_ID_To_Index_Map.set(get_Row_ID(paired[i].data), i);
		adventure_Name_To_Table_Index_Map.set(paired[i].data.adventure_Tier + " " + paired[i].data.adventure_Name, i);
		if(!paired[i].tr.classList.contains("is_Filtered"))
		{
			if((visible_Idx & 1) === 1) { paired[i].tr.classList.add("zebra_Alt"); } else { paired[i].tr.classList.remove("zebra_Alt"); }
			visible_Idx++;
		}
		fragment.appendChild(paired[i].tr);
	}
	table_Body_Element.replaceChildren(fragment);
	hydrate_Top_Visible_Rows(PROGRESSIVE_INITIAL_HYDRATE_ROWS);
}

function reset_To_Default_Sort()
{
	if(typeof guide_Sort_Active !== "undefined")
	{
		guide_Sort_Active = false;
		if(typeof render_Guide_Filter_Controls === "function") { render_Guide_Filter_Controls(); }
	}
	const level_Col = column_Name_To_Array_Index.level;
	if(table_Header_Row_Element && table_Header_Row_Element.children[current_Sort_Selection])
	{
		table_Header_Row_Element.children[current_Sort_Selection].classList.remove("last_Sorted_Header");
	}
	current_Sort_Selection = level_Col;
	column_Properties[level_Col].ascending = 1;
	update_Table_Header_View(level_Col);
	if(table_Header_Row_Element && table_Header_Row_Element.children[level_Col])
	{
		table_Header_Row_Element.children[level_Col].classList.add("last_Sorted_Header");
	}
	const paired = new Array(table_Body_Array.length);
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		paired[i] = { data: table_Body_Array[i], tr: table_Row_Elements[i] };
	}
	paired.sort((a, b) => compare_Rows_Default_Order(a.data, b.data));
	apply_Table_Order_From_Pairs(paired);
}

function escape_HTML_Text_Fast(val)
{
	const s = String(val ?? "");
	if(s.indexOf("&") === -1 && s.indexOf("<") === -1 && s.indexOf(">") === -1) { return s; }
	return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function build_Table_Row_HTML_For_Boot(row_Data, is_Zebra, defer_Heavy = false)
{
	const row_ID = get_Row_ID(row_Data);
	const parts = ["<tr data-row-id = \"" + escape_HTML_Attribute(row_ID) + "\"" + (defer_Heavy ? " data-row-lazy = \"1\"" : "") + (is_Zebra ? " class = \"zebra_Alt\"" : "") + ">"];
	const has_Fmt_Cluster = typeof format_Cluster_Density_Minutes === "function";

	for(let col_Index = 0; col_Index < column_Properties.length; col_Index++)
	{
		const property = column_Properties[col_Index].name;
		const col_Hidden = column_Properties[col_Index].visible === false;
		const lazy_Cell = col_Hidden || defer_Heavy;
		let attrs = "";
		let inner = "";

		if(property === "completed")
		{
			inner = build_Completed_Cell_HTML(row_Data);
			row_Data._last_Comp_HTML = inner;
		}
		else if(property === "adventure_Name")
		{
			inner = build_Adventure_Name_Cell_HTML(row_Data);
		}
		else if(property === "location")
		{
			const giver_Tip = build_Quest_Giver_Tooltip_Text(row_Data);
			if(giver_Tip) { attrs += " title = \"" + escape_HTML_Attribute(giver_Tip) + "\""; }
			inner = (row_Data.location && row_Data.location !== "-")
				? build_Location_Subsection_Links_HTML(row_Data.location, row_Data.location_Link)
				: escape_HTML_Text_Fast(row_Data.location || "-");
		}
		else if(property === "patron")
		{
			const p_Link = PATRON_WIKI_LINKS[row_Data.patron];
			inner = p_Link
				? ("<a href = \"" + escape_HTML_Attribute(p_Link) + "\">" + escape_HTML_Attribute(row_Data.patron) + "</a>")
				: escape_HTML_Text_Fast(row_Data.patron || "-");
		}
		else if(property === "adventure_Pack")
		{
			inner = (row_Data.adventure_Pack_Link && row_Data.adventure_Pack_Link !== "")
				? ("<a href = \"" + escape_HTML_Attribute(row_Data.adventure_Pack_Link) + "\">" + escape_HTML_Attribute(row_Data.adventure_Pack) + "</a>")
				: escape_HTML_Text_Fast(row_Data.adventure_Pack);
		}
		else if(property === "chest_Properties")
		{
			attrs += " class = \"object_List_Table_Data\"";
			if(lazy_Cell) { attrs += " data-lazy = \"1\""; if(col_Hidden) { lazy_Column_Needs_Hydration.add(col_Index); } }
			else { inner = render_Chest_Properties_HTML(row_Data); }
		}
		else if(property === "available_Items")
		{
			attrs += " class = \"object_List_Table_Data\"";
			if(lazy_Cell) { attrs += " data-lazy = \"1\""; if(col_Hidden) { lazy_Column_Needs_Hydration.add(col_Index); } }
			else { inner = build_Available_Items_Cell_HTML(row_Data); }
		}
		else if(property === "saga_Contribution")
		{
			if(row_Data.saga_Contribution && row_Data.saga_Contribution !== "-")
			{
				const saga_Names = row_Data.saga_Contribution.split(", ");
				const saga_Links = (row_Data.saga_Link || "").split(", ");
				if(saga_Names.length !== saga_Links.length || !row_Data.saga_Link)
				{
					inner = escape_HTML_Text_Fast(row_Data.saga_Contribution);
				}
				else
				{
					let s_HTML = "";
					for(let j = 0; j < saga_Names.length; j++)
					{
						s_HTML += "<a href = \"" + escape_HTML_Attribute(saga_Links[j]) + "\">" + escape_HTML_Attribute(saga_Names[j]) + "</a>";
						if(j !== saga_Names.length - 1) { s_HTML += ", "; }
					}
					inner = s_HTML;
				}
			}
			else
			{
				inner = escape_HTML_Text_Fast(row_Data.saga_Contribution || "-");
			}
		}
		else if(property === "base_Experience")
		{
			inner = String(get_Effective_Base_Experience(row_Data));
		}
		else if(property === "total_Experience")
		{
			inner = format_Total_Experience_Cell_HTML(row_Data);
			row_Data._last_Total_XP_HTML = inner;
		}
		else if(property === "experience_Modifiers")
		{
			attrs += " class = \"object_List_Table_Data\"";
			inner = build_Experience_Modifiers_HTML(row_Data);
		}
		else if(property === "optional_Objectives")
		{
			attrs += " class = \"object_List_Table_Data\"";
			if(row_Data.optional_Objectives && row_Data.optional_Objectives.length > 0)
			{
				if(lazy_Cell) { attrs += " data-lazy = \"1\""; if(col_Hidden) { lazy_Column_Needs_Hydration.add(col_Index); } }
				else { inner = build_Optional_Objectives_HTML(row_Data); }
			}
		}
		else if(property === "reaper_Experience")
		{
			inner = String(row_Data.reaper_Experience);
		}
		else if(property === "available_Favor")
		{
			inner = String(row_Data.available_Favor);
		}
		else if(property === "average_Sentient_Experience")
		{
			inner = String(row_Data.average_Sentient_Experience);
		}
		else if(property === "average_Reaper_Fragments")
		{
			inner = String(row_Data.average_Reaper_Fragments);
			attrs += " data-lazy-tip = \"reaper_Frags\"";
		}
		else if(property === "cluster_Density")
		{
			const cm = Number(row_Data.cluster_Density || 0);
			inner = has_Fmt_Cluster ? format_Cluster_Density_Minutes(cm) : (Math.round(cm) + "m");
		}
		else if(property === "total_Weight")
		{
			inner = String(row_Data.total_Weight);
		}
		else if(property === "base_Time")
		{
			attrs += " contenteditable = \"true\"";
			inner = String(row_Data.base_Time[active_Timing_Profile_Name] ?? row_Data.base_Time.Default ?? 0);
		}
		else if(property === "proximity_Time")
		{
			inner = "<span class = \"prox_Cell_Val\">—</span>";
		}
		else if(property === "travel_Time")
		{
			attrs += " data-lazy-tip = \"travel_Time\"";
			inner = format_Travel_Time_Cell_HTML(row_Data);
		}
		else if(property === "total_Time")
		{
			attrs += " data-lazy-tip = \"total_Time\"";
			inner = String(row_Data.total_Time);
		}
		else if(property === "total_Weight_Over_Time")
		{
			attrs += " data-lazy-tip = \"wt\"";
			inner = String(row_Data.total_Weight_Over_Time);
		}
		else if(property === "collectables")
		{
			inner = build_Collectables_Cell_HTML(row_Data);
		}
		else if(property === "monster_Kills")
		{
			attrs += " class = \"object_List_Table_Data\"";
			if(lazy_Cell) { attrs += " data-lazy = \"1\""; if(col_Hidden) { lazy_Column_Needs_Hydration.add(col_Index); } }
			else { inner = build_Monster_Kills_Cell_HTML(row_Data); }
		}
		else if(property === "damage_Reduction_Information")
		{
			attrs += " class = \"dr_Col_Td\"";
			if(lazy_Cell) { attrs += " data-lazy = \"1\""; if(col_Hidden) { lazy_Column_Needs_Hydration.add(col_Index); } }
			else { inner = build_DR_Column_Cell_HTML(row_Data); }
		}
		else if(property === "quest_Tags")
		{
			inner = build_Quest_Tags_Cell_HTML(row_Data);
		}
		else if(property === "combat_Difficulty")
		{
			inner = build_Combat_Difficulty_Cell_HTML(row_Data);
		}
		else if(property === "quest_Dangers")
		{
			if(lazy_Cell) { attrs += " data-lazy = \"1\""; if(col_Hidden) { lazy_Column_Needs_Hydration.add(col_Index); } }
			else { inner = build_Quest_Dangers_Cell_HTML(row_Data); }
		}
		else if(property === "average_Platinum")
		{
			inner = build_Platinum_Cell_HTML(row_Data);
		}
		else
		{
			if(property === "custom_Weight" || property === "notes") { attrs += " contenteditable = \"true\""; }
			inner = escape_HTML_Text_Fast(row_Data[property]);
		}
		parts.push("<td" + attrs + ">" + inner + "</td>");
	}
	parts.push("</tr>");
	return parts.join("");
}

function generate_Initial_Table()	//Computes all rows, sorts data first, and stream-parses the entire tbody in ONE single HTML pass!
{
	table_Body_Loaded = false;
	adventure_Name_To_Table_Index_Map.clear();
	row_ID_To_Index_Map.clear();
	lazy_Column_Needs_Hydration.clear();
	const n = table_Body_Array.length;
	for(let i = 0; i < n; i++)
	{
		const r = table_Body_Array[i];
		row_ID_To_Index_Map.set(get_Row_ID(r), i);
		adventure_Name_To_Table_Index_Map.set((r.adventure_Tier + " " + r.adventure_Name), i);
	}
	const mk_Col_W = user_State && user_State.column_Widths
		? Number(user_State.column_Widths.monster_Kills || user_State.column_Widths[column_Name_To_Array_Index.monster_Kills] || user_State.column_Widths[21] || 0)
		: 0;
	if(mk_Col_W > 40)
	{
		sync_Cached_Monster_Kills_Width(mk_Col_W);
	}
	else
	{
		sync_Cached_Monster_Kills_Width();
	}

	// Pass 1: Pure JS calculations on every row (zero DOM allocations!)
	const ft_Mod_Idx = experience_Modifier_Names_To_Array_Index["First-time Difficulty"];
	for(let i = 0; i < n; i++)
	{
		const row = table_Body_Array[i];
		row._search_Text = build_Search_Text(row);
		const ov = user_State && user_State.row_Overrides ? user_State.row_Overrides[get_Row_ID(row)] : null;
		const has_Manual_Mods = Boolean(ov && Array.isArray(ov.experience_Modifiers));
		if(!has_Manual_Mods)
		{
			set_Delving_Bonus(i);
			set_Tome_Of_Learning_Bonus(i);
			set_Experience_Modifier(i, ft_Mod_Idx, get_Default_First_Time_Difficulty_Bonus(row));
			set_Over_Level_Penalty(i);
		}
		if(row.optional_Objectives && row.optional_Objectives.length > 0)
		{
			for(let j = 0; j < row.optional_Objectives.length; j++)
			{
				set_Optional_Objective_Parameter(i, j, "experience");
			}
		}
		set_Total_Experience(i);
		set_Reaper_Experience(i);
		set_Available_Favor(i);
		set_Sentient_Experience(i, true);
		if(typeof set_Row_Platinum === "function") { set_Row_Platinum(i); }
		set_Total_Weight(i);
		set_Total_Time(i);
		set_Total_Weight_Over_Time(i);
	}

	// Pass 2: Level-bracket XP weight recalc BEFORE sorting & rendering
	if(typeof rebuild_Level_Bracket_XP_Cache === "function")
	{
		rebuild_Level_Bracket_XP_Cache();
		const active_XPM = typeof get_Active_XP_Weight_Mode === "function" ? get_Active_XP_Weight_Mode() : "flat";
		if(active_XPM !== "flat")
		{
			for(let i = 0; i < n; i++)
			{
				set_Total_Weight(i);
				set_Total_Weight_Over_Time(i);
			}
		}
	}

	// Pass 3: Sort table_Body_Array in pure JS BEFORE creating a single DOM node!
	table_Body_Array.sort(compare_Rows_Default_Order);
	if(user_State && user_State.sort && (current_Sort_Selection !== column_Name_To_Array_Index.level || column_Properties[current_Sort_Selection].ascending !== 1))
	{
		const col_Name = index_To_Column_Name_Array[current_Sort_Selection];
		const sort_Dir = column_Properties[current_Sort_Selection].ascending;
		const keyed = new Array(n);
		for(let i = 0; i < n; i++) { keyed[i] = { data: table_Body_Array[i], key: get_Sort_Column_Value(table_Body_Array[i], col_Name) }; }
		keyed.sort((a, b) => (a.key < b.key ? -sort_Dir : (a.key > b.key ? sort_Dir : 0)));
		for(let i = 0; i < n; i++) { table_Body_Array[i] = keyed[i].data; }
	}
	adventure_Name_To_Table_Index_Map.clear();
	row_ID_To_Index_Map.clear();
	for(let i = 0; i < n; i++)
	{
		const r = table_Body_Array[i];
		row_ID_To_Index_Map.set(get_Row_ID(r), i);
		adventure_Name_To_Table_Index_Map.set((r.adventure_Tier + " " + r.adventure_Name), i);
	}

	// Pass 4: Single-pass progressive HTML stream parse (first 45 rows full; offscreen heavy cells hydrate on scroll via IntersectionObserver!)
	if(_table_Row_Hydration_Observer) { _table_Row_Hydration_Observer.disconnect(); }
	const row_Obs = ensure_Table_Row_Hydration_Observer();
	const use_Prog_Defer = Boolean(row_Obs);
	const row_HTML_List = new Array(n);
	for(let i = 0; i < n; i++)
	{
		row_HTML_List[i] = build_Table_Row_HTML_For_Boot(table_Body_Array[i], (i & 1) === 1, use_Prog_Defer && i >= PROGRESSIVE_INITIAL_HYDRATE_ROWS);
	}
	table_Body_Element.innerHTML = row_HTML_List.join("");
	const tr_Nodes = table_Body_Element.children;
	table_Row_Elements = new Array(n);
	for(let i = 0; i < n; i++)
	{
		const tr = tr_Nodes[i];
		tr._mm_Width_Ver = current_MM_Width_Version;
		table_Row_Elements[i] = tr;
		if(row_Obs && tr.dataset.rowLazy === "1") { row_Obs.observe(tr); }
	}

	filter_Table_Rows({ skip_Proximity_Rebuild: true });
	table_Body_Loaded = true;
	if(user_State && user_State.column_Widths && Object.keys(user_State.column_Widths).length > 0)
	{
		lock_Visible_Column_Widths();
		for(const col_Key of Object.keys(user_State.column_Widths))
		{
			const resolved_Idx = (column_Name_To_Array_Index[col_Key] !== undefined)
				? column_Name_To_Array_Index[col_Key]
				: (typeof get_Current_Column_Index_By_Orig === "function" ? get_Current_Column_Index_By_Orig(Number(col_Key)) : Number(col_Key));
			if(resolved_Idx >= 0 && resolved_Idx < column_Properties.length)
			{
				apply_Column_Width(resolved_Idx, Number(user_State.column_Widths[col_Key]));
			}
		}
		recalculate_Table_Width();
	}
	set_Table_Load_Status("Ready (" + table_Body_Array.length + " total entries loaded)", true, true);
}

let table_Load_Status_Fade_Timer_ID = null;
function set_Table_Load_Status(message, is_Ready = true, auto_Fade = true)
{
	if(!table_Load_Status_Element) { return; }
	if(table_Load_Status_Fade_Timer_ID)
	{
		clearTimeout(table_Load_Status_Fade_Timer_ID);
		table_Load_Status_Fade_Timer_ID = null;
	}
	table_Load_Status_Element.classList.remove("is_Faded_Out");
	table_Load_Status_Element.classList.toggle("is_Ready", Boolean(is_Ready));
	table_Load_Status_Element.textContent = String(message || "");
	if(auto_Fade)
	{
		table_Load_Status_Fade_Timer_ID = setTimeout(function()
		{
			if(table_Load_Status_Element)
			{
				table_Load_Status_Element.classList.add("is_Faded_Out");
			}
		}, 2500);
	}
}


function reset_All_Completions()
{
	let changed = 0;
	const comp_Col = column_Name_To_Array_Index.completed;
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		if(row && (row.completed === true || (Array.isArray(row.completed_Difficulties) && row.completed_Difficulties.length > 0)))
		{
			row.completed = false;
			row.completed_Difficulties = [];
			if(table_Row_Elements[i] && table_Row_Elements[i].children[comp_Col])
			{
				const cb = table_Row_Elements[i].children[comp_Col].querySelector("input[type='checkbox']");
				if(cb) { cb.checked = false; }
			}
			set_Available_Favor(i);
			set_Total_Weight(i);
			set_Total_Weight_Over_Time(i);
			changed++;
		}
	}
	if(changed > 0)
	{
		filter_Table_Rows();
		mark_State_Dirty();
	}
}


function update_Table_Header_View(header_Index)
{
	table_Header_Row_Element.children[header_Index].classList.remove("ascending_Column", "descending_Column");
	if(column_Properties[header_Index].ascending === 1)
	{
		table_Header_Row_Element.children[header_Index].classList.add("ascending_Column");
	}
	else
	{
		table_Header_Row_Element.children[header_Index].classList.add("descending_Column");
	}
}

function get_Sort_Column_Value(row_Data, column_Name)
{
	if(column_Name === "base_Time")
	{
		return row_Data.base_Time[active_Timing_Profile_Name];
	}
	else if(column_Name === "travel_Time")
	{
		return typeof get_Row_Effective_Travel_Parts === "function"
			? get_Row_Effective_Travel_Parts(row_Data).effective_Travel
			: (Number(row_Data.travel_Time[active_Timing_Profile_Name] || 0) + Number(row_Data._proximity_Minutes || 0));
	}
	else if(column_Name === "proximity_Time")
	{
		return Number(row_Data._proximity_Minutes || 0);
	}
	else if(column_Name === "cluster_Density")
	{
		return Number(row_Data.cluster_Density || 0);
	}
	else if(column_Name === "monster_Kills")
	{
		return Number(row_Data._monster_Manual_XP || 0);
	}
	else if(column_Name === "collectables")
	{
		return typeof get_Effective_Collectables === "function" ? get_Effective_Collectables(row_Data) : Number(row_Data.collectables || 0);
	}
	else if(column_Name === "completed")
	{
		const done = get_Completed_Difficulties_For_Row(row_Data);
		if(done.includes("Reaper")) { return 5; }
		if(done.includes("Elite"))  { return 4; }
		if(done.includes("Hard"))   { return 3; }
		if(done.includes("Normal")) { return 2; }
		if(done.includes("Casual")) { return 1; }
		return row_Data.completed === true ? 4 : 0;
	}
	else if(column_Name === "quest_Tags")
	{
		return (Array.isArray(row_Data.quest_Tags) && row_Data.quest_Tags.length > 0) ? row_Data.quest_Tags.join(", ") : "\uffff";
	}
	else if(column_Name === "combat_Difficulty")
	{
		return typeof get_Effective_Combat_Difficulty === "function" ? get_Effective_Combat_Difficulty(row_Data).score_100 : 30;
	}
	else if(column_Name === "quest_Dangers")
	{
		const qid = (typeof get_Row_ID === "function") ? get_Row_ID(row_Data) : ((row_Data.adventure_Tier || "Heroic") + "::" + (row_Data.adventure_Name || ""));
		const list = (typeof DEFAULT_QUEST_DANGERS !== "undefined" && Array.isArray(DEFAULT_QUEST_DANGERS[qid])) ? DEFAULT_QUEST_DANGERS[qid] : null;
		if(!list || list.length === 0) { return 0; }
		let score = list.length;
		for(let i = 0; i < list.length; i++) { if(list[i].h) { score += 10; } }
		return score;
	}
	else
	{
		return row_Data[column_Name];
	}
}

function sort_Table(sort_Selection)    //Orders the table by a column using a single synchronous DocumentFragment swap
{
	if(suppress_Next_Header_Sort === true)
	{
		return;
	}
	if(typeof guide_Sort_Active !== "undefined" && guide_Sort_Active)
	{
		guide_Sort_Active = false;
		if(typeof render_Guide_Filter_Controls === "function") { render_Guide_Filter_Controls(); }
	}
	if(sort_Selection === current_Sort_Selection)
	{
		column_Properties[sort_Selection].ascending = column_Properties[sort_Selection].ascending * -1;
		update_Table_Header_View(sort_Selection);
	}
	table_Header_Row_Element.children[current_Sort_Selection].classList.remove("last_Sorted_Header");
	current_Sort_Selection = sort_Selection;
	table_Header_Row_Element.children[current_Sort_Selection].classList.add("last_Sorted_Header");

	const col_Name = index_To_Column_Name_Array[current_Sort_Selection];
	const sort_Dir = column_Properties[current_Sort_Selection].ascending;
	const paired = new Array(table_Body_Array.length);
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		paired[i] = { data: table_Body_Array[i], tr: table_Row_Elements[i], key: get_Sort_Column_Value(table_Body_Array[i], col_Name) };
	}
	paired.sort((a, b) => (a.key < b.key ? -sort_Dir : (a.key > b.key ? sort_Dir : 0)));
	apply_Table_Order_From_Pairs(paired);
}


function log_Difficulty_Runs_For_Row(table_Row, diffs_To_Log, final_Checked_Diffs = null, skip_Snapshot = false, actual_Duration_Min = null)
{
	const row = table_Body_Array[table_Row];
	if(!row) { return; }
	const orig_Override = row.difficulty_Override || "Global";
	let already_Done_Any_Tier = has_Quest_Been_Completed_This_Life(row);

	const run_List = Array.isArray(diffs_To_Log) && diffs_To_Log.length > 0
		? diffs_To_Log
		: [get_Effective_Difficulty(row)];

	if(!Array.isArray(row.completed_Difficulties)) { row.completed_Difficulties = []; }

	for(let i = 0; i < run_List.length; i++)
	{
		const diff = run_List[i];
		const is_Standard_Diff = (diff === "Reaper" || diff === "Elite" || diff === "Hard" || diff === "Normal" || diff === "Casual");
		if(is_Standard_Diff)
		{
			row.difficulty_Override = diff;
			apply_Difficulty_To_Row(table_Row, true);
		}
		else
		{
			recalculate_Row(table_Row, false);
		}
		if(!skip_Snapshot)
		{
			record_Quest_Completion_Snapshot(table_Row, actual_Duration_Min);
		}
		const recorded_Diff = (diff === "Challenge" && row.adventure_Type === "Challenge")
			? ("Challenge_" + get_Challenge_Effective_Star_Count(row))
			: diff;
		if(!row.completed_Difficulties.includes(recorded_Diff))
		{
			row.completed_Difficulties.push(recorded_Diff);
		}
		row.completed = true;
		if(typeof clear_Active_Party_Quest_For_Row === "function")
		{
			clear_Active_Party_Quest_For_Row(row);
		}
		if(typeof mark_Next_Active_Guide_Step_Done === "function")
		{
			mark_Next_Active_Guide_Step_Done(row);
		}
		apply_Quest_MM_Kills_Delta(row, 1, !already_Done_Any_Tier);
		already_Done_Any_Tier = true;
		set_Tome_Of_Learning_Bonus(table_Row);
		if(row.adventure_Type !== "Challenge" && row.adventure_Type !== "Non-Adventure" && row.adventure_Type !== "Adventure Area" && row.adventure_Type !== "Seasonal / Event")
		{
			set_Experience_Modifier(table_Row, 3, 0);
		}
	}

	row.difficulty_Override = orig_Override;
	if(Array.isArray(final_Checked_Diffs))
	{
		const merged = [];
		const order = ["Reaper", "Elite", "Hard", "Normal", "Casual"];
		for(let i = 0; i < order.length; i++)
		{
			if(final_Checked_Diffs.includes(order[i]) || run_List.includes(order[i]))
			{
				merged.push(order[i]);
			}
		}
		row.completed_Difficulties = merged;
		row.completed = merged.length > 0;
	}

	set_Tome_Of_Learning_Bonus(table_Row);
	apply_Difficulty_To_Row(table_Row, true);

	let available_Difficulties = row.available_Adventure_Tiers.split(", ");
	for(let i = 0; i < available_Difficulties.length; i++)
	{
		let current_Entry_Index = adventure_Name_To_Table_Index_Map.get(available_Difficulties[i] + " " + row.adventure_Name);
		if(current_Entry_Index !== undefined)
		{
			set_Available_Favor(current_Entry_Index);
			set_Total_Experience(current_Entry_Index);
			set_Total_Weight(current_Entry_Index);
			set_Total_Weight_Over_Time(current_Entry_Index);
		}
	}
	refresh_Row_Action_Buttons(table_Row);
	refresh_Chain_Badges_For_Quest(row.adventure_Name);
	filter_Table_Rows();
	mark_State_Dirty();
}

function log_Additional_Difficulty_Completion(table_Row, skip_Snapshot = false)
{
	const row = table_Body_Array[table_Row];
	if(!row) { return; }
	log_Difficulty_Runs_For_Row(table_Row, [get_Effective_Difficulty(row)], null, skip_Snapshot);
}

function table_Data_Changed(table_Row, table_Column, skip_Snapshot = false)
{
	if(table_Column === column_Name_To_Array_Index.completed)
	{
		const row = table_Body_Array[table_Row];
		const row_ID = get_Row_ID(row);
		const prev_Completed = Boolean(row.completed);
		const prev_Diffs = Array.isArray(row.completed_Difficulties) ? row.completed_Difficulties.slice() : [];
		const prev_Daily = row.experience_Modifiers[3];
		const snap_Before_ID = (Array.isArray(recent_Completions) && recent_Completions.length > 0) ? recent_Completions[0].id : null;
		let added_Snap_ID = null;
		const becoming_Completed = (row.completed === false);
		let should_Update_Uniques = false;
		if(!becoming_Completed)
		{
			row.completed = false;
			row.completed_Difficulties = [];
			should_Update_Uniques = !has_Quest_Been_Completed_This_Life(row);
			const prev_Suppress = suppress_Modifier_Cascade;
			suppress_Modifier_Cascade = true;
			set_Tome_Of_Learning_Bonus(table_Row);
			if(row.adventure_Type !== "Challenge" && row.adventure_Type !== "Non-Adventure" && row.adventure_Type !== "Adventure Area" && row.adventure_Type !== "Seasonal / Event")
			{
				set_Experience_Modifier(table_Row, 3, row.adventure_Tier === "Heroic" ? .25 : .4);
			}
			suppress_Modifier_Cascade = prev_Suppress;
			apply_Difficulty_To_Row(table_Row, true);
		}
		else
		{
			should_Update_Uniques = !has_Quest_Been_Completed_This_Life(row);
			const eff_Diff = get_Effective_Difficulty(row);
			const recorded_Diff = (eff_Diff === "Challenge" && row.adventure_Type === "Challenge")
				? ("Challenge_" + get_Challenge_Effective_Star_Count(row))
				: eff_Diff;
			if(!skip_Snapshot)
			{
				record_Quest_Completion_Snapshot(table_Row, null);
				if(Array.isArray(recent_Completions) && recent_Completions.length > 0 && recent_Completions[0].id !== snap_Before_ID)
				{
					added_Snap_ID = recent_Completions[0].id;
				}
			}
			row.completed = true;
			if(!Array.isArray(row.completed_Difficulties)) { row.completed_Difficulties = []; }
			if(!row.completed_Difficulties.includes(recorded_Diff))
			{
				row.completed_Difficulties.push(recorded_Diff);
			}
			if(typeof clear_Active_Party_Quest_For_Row === "function")
			{
				clear_Active_Party_Quest_For_Row(row);
			}
			if(typeof mark_Next_Active_Guide_Step_Done === "function")
			{
				mark_Next_Active_Guide_Step_Done(row);
			}
			const prev_Suppress = suppress_Modifier_Cascade;
			suppress_Modifier_Cascade = true;
			set_Tome_Of_Learning_Bonus(table_Row);
			if(row.adventure_Type !== "Challenge" && row.adventure_Type !== "Non-Adventure" && row.adventure_Type !== "Adventure Area" && row.adventure_Type !== "Seasonal / Event")
			{
				set_Experience_Modifier(table_Row, 3, 0);
			}
			suppress_Modifier_Cascade = prev_Suppress;
			apply_Difficulty_To_Row(table_Row, true);
		}

		apply_Quest_MM_Kills_Delta(row, becoming_Completed ? 1 : -1, should_Update_Uniques);
		let available_Difficulties = row.available_Adventure_Tiers.split(", ");
		for(let i = 0; i < available_Difficulties.length; i++)
		{
			let current_Entry_Index = adventure_Name_To_Table_Index_Map.get(available_Difficulties[i] + " " + row.adventure_Name);
			if(current_Entry_Index !== undefined)
			{
				set_Available_Favor(current_Entry_Index);
				set_Total_Experience(current_Entry_Index);
				set_Total_Weight(current_Entry_Index);
				set_Total_Weight_Over_Time(current_Entry_Index);
			}
		}
		refresh_Chain_Badges_For_Quest(row.adventure_Name);

		if(typeof push_Undo_Action === "function")
		{
			push_Undo_Action((becoming_Completed ? "Complete " : "Uncomplete ") + row.adventure_Name, function()
			{
				const cur_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(row_ID) : table_Row;
				if(cur_Idx === -1) { return; }
				const r = table_Body_Array[cur_Idx];
				r.completed = prev_Completed;
				r.completed_Difficulties = prev_Diffs.slice();
				if(added_Snap_ID && Array.isArray(recent_Completions))
				{
					const s_Idx = recent_Completions.findIndex(s => s && s.id === added_Snap_ID);
					if(s_Idx !== -1) { recent_Completions.splice(s_Idx, 1); }
					render_Last_Completed_Bar(0);
					const hist_Modal = document.getElementById("completion_History_Modal");
					if(hist_Modal && hist_Modal.style.display !== "none") { render_Completion_History_Table(); }
				}
				const cb = table_Row_Elements[cur_Idx] && table_Row_Elements[cur_Idx].querySelector(".completed_Main_Checkbox");
				if(cb) { cb.checked = prev_Completed; }
				set_Tome_Of_Learning_Bonus(cur_Idx);
				set_Experience_Modifier(cur_Idx, 3, prev_Daily);
				apply_Difficulty_To_Row(cur_Idx, true);
				apply_Quest_MM_Kills_Delta(r, becoming_Completed ? -1 : 1, should_Update_Uniques);
				set_Sentient_Experience(cur_Idx, false);
				const avail = r.available_Adventure_Tiers.split(", ");
				for(let k = 0; k < avail.length; k++)
				{
					const sib = adventure_Name_To_Table_Index_Map.get(avail[k] + " " + r.adventure_Name);
					if(sib !== undefined)
					{
						set_Available_Favor(sib);
						set_Total_Experience(sib);
						set_Total_Weight(sib);
						set_Total_Weight_Over_Time(sib);
					}
				}
				refresh_Chain_Badges_For_Quest(r.adventure_Name);
				refresh_Row_Action_Buttons(cur_Idx);
				filter_Table_Rows();
			});
		}
	}
	else if(table_Column === column_Name_To_Array_Index.experience_Modifiers || table_Column === column_Name_To_Array_Index.optional_Objectives || table_Column === column_Name_To_Array_Index.available_Items || table_Column === column_Name_To_Array_Index.chest_Properties || table_Column === column_Name_To_Array_Index.monster_Kills)
	{
		//Handled by dedicated controls inside these cells
		return;
	}
	else if(table_Column === column_Name_To_Array_Index.collectables || table_Column === column_Name_To_Array_Index.average_Sentient_Experience || table_Column === column_Name_To_Array_Index.average_Reaper_Fragments || table_Column === column_Name_To_Array_Index.custom_Weight)
	{
		table_Body_Array[table_Row][index_To_Column_Name_Array[table_Column]] = Number(table_Row_Elements[table_Row].children[table_Column].textContent);
		set_Total_Weight(table_Row);
		set_Total_Weight_Over_Time(table_Row);
	}
	else if(table_Column === column_Name_To_Array_Index.base_Time)
	{
		const parsed_Base = Number(table_Row_Elements[table_Row].children[table_Column].textContent);
		if(Number.isFinite(parsed_Base))
		{
			table_Body_Array[table_Row].base_Time[active_Timing_Profile_Name] = parsed_Base;
			set_Total_Time(table_Row);
			set_Total_Weight_Over_Time(table_Row);
		}
	}
	else if(table_Column === column_Name_To_Array_Index.travel_Time)
	{
		const td = table_Row_Elements[table_Row].children[table_Column];
		const edit_Span = td.querySelector(".travel_Base_Editable");
		const raw_Txt = edit_Span ? edit_Span.textContent : td.textContent;
		const parsed_Travel = Number(raw_Txt);
		if(Number.isFinite(parsed_Travel))
		{
			const mode = typeof get_Active_Travel_Time_Mode === "function" ? get_Active_Travel_Time_Mode() : "hybrid";
			if(mode === "dynamic")
			{
				table_Body_Array[table_Row].hub_Door_Time = parsed_Travel;
			}
			else
			{
				table_Body_Array[table_Row].travel_Time[active_Timing_Profile_Name] = parsed_Travel;
			}
			set_Total_Time(table_Row);
			set_Total_Weight_Over_Time(table_Row);
			if(typeof build_Travel_Time_Cell_Tooltip === "function")
			{
				td.title = build_Travel_Time_Cell_Tooltip(table_Body_Array[table_Row]);
			}
		}
	}
	else
	{
		table_Body_Array[table_Row][index_To_Column_Name_Array[table_Column]] = table_Row_Elements[table_Row].children[table_Column].textContent;
		table_Body_Array[table_Row]._search_Text = build_Search_Text(table_Body_Array[table_Row]);
	}
	refresh_Row_Action_Buttons(table_Row);
	filter_Table_Rows();
	mark_State_Dirty();	//Sets a warning if the user navigates away after making changes, warning is removed when local storage is saved
}


function escape_HTML_Attribute(str)
{
	return String(str).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escape_JS_Single_Attr(str)
{
	const js_Safe = String(str)
		.replace(/\\/g, "\\\\")
		.replace(/'/g, "\\'")
		.replace(/\r/g, "\\r")
		.replace(/\n/g, "\\n");
	return escape_HTML_Attribute(js_Safe);
}

function format_Percent_Value(val)
{
	const pct = val * 100;
	if(pct > 0 && pct < 1)
	{
		return Number(pct.toFixed(2)) + "%";
	}
	return Number(pct.toFixed(1)) + "%";
}

function get_Chest_Sort_Rank(chest_Name)
{
	if(chest_Name === "Main_Chest")
	{
		return 0;
	}
	if(chest_Name === "End_Reward_Selection")
	{
		return 9999;
	}
	if(chest_Name.endsWith("_Main_Chest"))
	{
		return 1;
	}
	const opt_Match = chest_Name.match(/^Optional(\d+)$/);
	if(opt_Match)
	{
		return 100 + Number(opt_Match[1]);
	}
	return 1000;
}

function compare_Chest_Names(a, b)
{
	const ra = get_Chest_Sort_Rank(a);
	const rb = get_Chest_Sort_Rank(b);
	if(ra !== rb)
	{
		return ra - rb;
	}
	return a.localeCompare(b);
}

function compare_Items_By_Chest_Priority(a, b)
{
	const a_Is_Ing = a.item_Type === "Crafting_Ingredient" ? 1 : 0;
	const b_Is_Ing = b.item_Type === "Crafting_Ingredient" ? 1 : 0;
	if(a_Is_Ing !== b_Is_Ing)
	{
		return a_Is_Ing - b_Is_Ing;
	}
	const a_Chests = (a.drops_From || []).slice().sort(compare_Chest_Names);
	const b_Chests = (b.drops_From || []).slice().sort(compare_Chest_Names);
	const a_First = a_Chests.length > 0 ? a_Chests[0] : "End_Reward_Selection";
	const b_First = b_Chests.length > 0 ? b_Chests[0] : "End_Reward_Selection";
	return compare_Chest_Names(a_First, b_First);
}

function get_Chest_Display_Name(chest_Name, row)
{
	const opt_Match = chest_Name.match(/^Optional(\d+)$/);
	if(opt_Match && row && row.optional_Objectives)
	{
		const opt_Index = Number(opt_Match[1]);
		if(opt_Index >= 0 && opt_Index < row.optional_Objectives.length)
		{
			const title = String(row.optional_Objectives[opt_Index].title || "").trim();
			return { short: "Optional: " + title, full: "Optional: " + title };
		}
	}
	let clean = chest_Name
		.replace(/_chest_Bonus_Chest$/i, "_Bonus_Chest")
		.replace(/_s_/g, "'s_")
		.replace(/_/g, " ")
		.replace(/\s+/g, " ")
		.trim();
	return { short: clean, full: clean };
}

function format_Precise_Drop_Percent(val)
{
	const n = Number(val || 0) * 100;
	if(n <= 0) { return "0%"; }
	if(n < 5) { return Number(n.toFixed(2)) + "%"; }
	return format_Percent_Value(val);
}

function render_Chest_Properties_HTML(row)
{
	if(typeof render_Redesigned_Chest_Properties_HTML === "function")
	{
		return render_Redesigned_Chest_Properties_HTML(row);
	}
	const chest_Props = row.chest_Properties || {};
	const buckets = get_Row_Chest_Buckets(row);
	const diff = get_Effective_Difficulty(row);
	const bonus = get_Total_Named_Item_Bonus(row);
	const reaper_Hit_Rate = get_Reaper_Bonus_Drop_Rate(row);

	const chest_Entries = buckets.chests.slice().sort((a, b) => compare_Chest_Names(a.name, b.name));

	let html = "<div class = \"chest_Properties\">";
	const ransack = get_Quest_Ransack_Info(row);
	if(ransack.count > 0 && chest_Entries.length > 0)
	{
		const r_Cls = ransack.is_Ransacked ? "ransack_Badge is_Ransacked" : (ransack.is_Warning ? "ransack_Badge is_Warning" : "ransack_Badge");
		const r_Text = ransack.is_Ransacked ? ("Ransacked (" + ransack.count + "/7)") : (ransack.count + "/7 (7d)");
		const r_Title = ransack.count + " completion(s) recorded in the last 7 days.\nEarliest run in window expires in ~" + (ransack.reset_Text || "0h") + "."
			+ (ransack.is_Ransacked ? "\nChest loot is ransacked until oldest run drops off the 7-day window." : "");
		html += "<div class = \"ransack_Badge_Row\"><span class = \"" + r_Cls + "\" title = \"" + escape_HTML_Attribute(r_Title) + "\">" + escape_HTML_Attribute(r_Text) + "</span></div>";
	}
	for(let i = 0; i < chest_Entries.length; i++)
	{
		const ch_Entry = chest_Entries[i];
		const chest_Name = ch_Entry.name;
		const ch_Rec = ch_Entry.dat_Rec;
		const display_Info = get_Chest_Display_Name(chest_Name, row);
		const lines_HTML = [];
		const guaranteed_Lines = [];
		const drop_Lines = [];
		const bonus_Tooltip_Lines = [];
		const note_Lines = [];
		let chest_Total_SXP = 0;
		let chest_Total_RF = 0;

		for(let c = 0; c < SENTIENT_CHANNEL_DEFS.length; c++)
		{
			const ch = SENTIENT_CHANNEL_DEFS[c];
			const raw_B = ch_Entry.by_Table.get(ch.table);
			const b = (raw_B && typeof get_Difficulty_Filtered_Bucket === "function") ? get_Difficulty_Filtered_Bucket(raw_B, diff) : raw_B;
			const ev = evaluate_Chest_Channel(row, chest_Name, ch, diff, bonus, chest_Props);
			if(!ev.active) { continue; }
			const is_Approx = !ev.from_Dat && chest_Props[chest_Name + ch.suffix + "_Approx"] === true;
			const approx_Prefix = is_Approx ? "~" : "";

			let rate_Text = "";
			if(ch.table === "Rare_Item_Drop")
			{
				rate_Text = approx_Prefix + format_Percent_Value(ev.rare_Frac) + " of Named (" + format_Precise_Drop_Percent(ev.pool_Chance) + " eff.)";
			}
			else
			{
				const base_Str = approx_Prefix + format_Percent_Value(ev.raw_Base);
				const eff_Str = approx_Prefix + format_Percent_Value(ev.eff_Gate);
				if(ev.pa > 0 && bonus !== 0 && Math.abs(ev.eff_Gate - ev.raw_Base) > 0.0001)
				{
					rate_Text = base_Str + " → " + eff_Str;
				}
				else if(ev.pa < 0 && bonus !== 0 && Math.abs(ev.eff_Gate - ev.raw_Base) > 0.0001)
				{
					rate_Text = base_Str + " → <span class = \"chest_Rate_Inv\">" + eff_Str + " (Inverted!)</span>";
				}
				else
				{
					rate_Text = eff_Str + (ev.from_Dat && ev.pa === 0 && ev.raw_Base < 0.999 && (ch.table === "Named_Item_Drop" || ch.table === "Extra_Item_Drop") ? " <span class = \"chest_Rate_Flat\">(Flat)</span>" : "");
				}
			}
			lines_HTML.push("<div class = \"chest_Group_Line\">" + ch.label + ": " + rate_Text + "</div>");

			if(b && b.total_Weight > 0 && ev.pool_Chance > 0)
			{
				let ch_SXP = 0;
				let ch_RF = 0;
				for(let k = 0; k < b.items.length; k++)
				{
					const share = get_Item_Share_In_Bucket(b, k, ev.my_Split);
					ch_SXP += b.sxps[k] * share;
					if(reaper_Hit_Rate > 0 && ev.can_Reaper && b.rfs[k] > 0)
					{
						ch_RF += b.rfs[k] * share;
					}
					const actual_Chance = ev.pool_Chance * share;
					const qty = b.items[k].drop_Quantity ? (b.items[k].drop_Quantity + " ") : "";
					if(ev.eff_Gate >= 1 && ch.table !== "Rare_Item_Drop" && b.items.length === 1 && !is_Approx && ev.rep >= 0.99)
					{
						guaranteed_Lines.push("  - " + qty + b.items[k].item_Name);
					}
					else
					{
						const my_Tag = (ev.my_Split > 0 && b.my_Eats[k]) ? " [omitted from Mythic pool]" : "";
						drop_Lines.push("  - " + qty + b.items[k].item_Name + " (" + approx_Prefix + format_Precise_Drop_Percent(actual_Chance) + my_Tag + ")");
					}
				}
				chest_Total_SXP += ch_SXP * ev.pool_Chance;
				if(reaper_Hit_Rate > 0 && ev.can_Reaper && ch_RF > 0)
				{
					chest_Total_RF += ch_RF * ev.pool_Chance * reaper_Hit_Rate;
				}
				if(ev.rep < 0.98)
				{
					note_Lines.push("• " + ch.label + " roll: " + Math.round(ev.rep * 100) + "% listed gear / " + Math.round((1 - ev.rep) * 100) + "% unlisted augments or ingredients.");
				}
			}
		}

		// Expansion-wide bonus rolls (Minor Artifacts, Filigrees + 5% 1k SXP Gem, Fallen Age / Duergarcraft weapons)
		const bonus_Rolls = evaluate_Chest_Bonus_Rolls(row, chest_Name, diff, bonus);
		for(let bi = 0; bi < bonus_Rolls.length; bi++)
		{
			const br = bonus_Rolls[bi];
			const br_Rate_Txt = (br.pa > 0 && bonus !== 0 && Math.abs(br.eff_Rate - br.raw_Base) > 0.0001)
				? (format_Percent_Value(br.raw_Base) + " → " + format_Percent_Value(br.eff_Rate))
				: format_Percent_Value(br.eff_Rate);
			let short_Lbl = br.label;
			if(br.kind === "minor_artifact") { short_Lbl = "Minor Artifact"; }
			else if(br.kind === "filigree") { short_Lbl = br.sharn ? "Sharn Filigree" : (br.sxp > 0 ? "Filigree + SXP Gem" : "Filigree"); }
			else if(br.kind === "extra_equipment") { short_Lbl = br.label.replace(/\s*\(ML.*\)/, ""); }
			lines_HTML.push("<div class = \"chest_Group_Line chest_Bonus_Line\">+ " + escape_HTML_Attribute(short_Lbl) + ": " + br_Rate_Txt + "</div>");

			const br_SXP = br.sxp > 0 ? Number((br.sxp * br.eff_Rate).toFixed(2)) : 0;
			chest_Total_SXP += br_SXP;
			if(reaper_Hit_Rate > 0 && br.can_Reaper && br.rf > 0)
			{
				chest_Total_RF += br.rf * br.eff_Rate * reaper_Hit_Rate;
			}
			bonus_Tooltip_Lines.push("  - " + br.label + ": " + br_Rate_Txt + (br_SXP > 0 ? (" (+" + br_SXP + " SXP)") : ""));
		}

		// Notable chest anomaly badge & tooltip notes from DAT_LOOT_QUIRK_TEXT
		const flags = (ch_Rec && Array.isArray(ch_Rec.flags)) ? ch_Rec.flags : [];
		const badge_Tags = [];
		for(let fi = 0; fi < flags.length; fi++)
		{
			const fl = flags[fi];
			if(fl === "inverted_postadder") { badge_Tags.push("⚠ Inverted"); }
			else if(fl === "hard_lt_normal" && !flags.includes("inverted_postadder")) { badge_Tags.push("⚠ Hard<Norm"); }
			else if(fl === "reaper_lt_elite") { badge_Tags.push("⚠ Reap<Elite"); }
			else if(fl === "reaper_missing_gems") { badge_Tags.push("⚠ No R-Gems"); }
			if(typeof DAT_LOOT_QUIRK_TEXT !== "undefined" && DAT_LOOT_QUIRK_TEXT[fl])
			{
				note_Lines.push("⚠ " + DAT_LOOT_QUIRK_TEXT[fl]);
			}
		}

		if(lines_HTML.length > 0)
		{
			const avg_SXP = Number(chest_Total_SXP.toFixed(2));
			const avg_RF = Number(chest_Total_RF.toFixed(4));
			const header_Line = display_Info.full + " — Avg Sentient Exp: " + avg_SXP + (avg_RF > 0 ? (" · Avg Reaper Frags: " + avg_RF) : "");
			const tooltip_Lines = [header_Line];
			if(guaranteed_Lines.length > 0)
			{
				tooltip_Lines.push("Guaranteed:");
				tooltip_Lines.push(...guaranteed_Lines);
			}
			if(drop_Lines.length > 0)
			{
				tooltip_Lines.push("Drops:");
				tooltip_Lines.push(...drop_Lines);
			}
			if(bonus_Tooltip_Lines.length > 0)
			{
				tooltip_Lines.push("Bonus Rolls:");
				tooltip_Lines.push(...bonus_Tooltip_Lines);
			}
			if(note_Lines.length > 0)
			{
				tooltip_Lines.push("Chest Notes:");
				tooltip_Lines.push(...note_Lines);
			}
			tooltip_Lines.push("Generic Chest Loot: Click chest for full drop table (Potions, Scrolls, Ammo, Gems, Card of Curse Cleansing 0.01%, XP Elixirs, Tomes…)");
			const sxp_Badge = avg_SXP > 0 ? "<span class = \"chest_Group_SXP\">" + avg_SXP + " Sentient Exp</span>" : "";
			const quirk_Badge = badge_Tags.length > 0 ? (" <span class = \"chest_Quirk_Badge\">" + escape_HTML_Attribute(badge_Tags.join(" · ")) + "</span>") : "";
			const safe_Rid = escape_JS_Single_Attr(get_Row_ID(row));
			const safe_Cn  = escape_JS_Single_Attr(chest_Name);
			html += "<div class = \"chest_Group_Card is_Clickable_Chest\" onclick = \"event.stopPropagation(); open_Chest_Drop_Modal('" + safe_Rid + "', '" + safe_Cn + "', 'chest')\" title = \"" + escape_HTML_Attribute(tooltip_Lines.join("\n")) + "\"><div class = \"chest_Group_Title\"><span class = \"chest_Group_Name\">" + escape_HTML_Attribute(display_Info.short) + quirk_Badge + "</span>" + sxp_Badge + "</div>" + lines_HTML.join("") + "</div>";
		}
	}

	const end_Rate = Number(chest_Props.end_Reward_Item_Chance || 0);
	const end_Items = buckets.end_Items || [];
	if(end_Rate > 0 && end_Items.length > 0)
	{
		const end_Approx = chest_Props.end_Reward_Item_Chance_Approx === true ? "~" : "";
		const end_Stats = get_End_Reward_Stats(end_Items, end_Rate, chest_Props.end_Reward_Choices, row);
		const tooltip_Lines = ["End Reward — Avg Sentient Exp: " + end_Stats.avg_SXP];
		const capped_Rate = Math.min(1, end_Rate);
		if(end_Stats.is_Full_List)
		{
			tooltip_Lines.push(capped_Rate >= 1 ? "Guaranteed (choose 1):" : (end_Approx + format_Percent_Value(capped_Rate) + " chance (choose 1):"));
			for(let k = 0; k < end_Items.length; k++)
			{
				const qty = end_Items[k].drop_Quantity ? (end_Items[k].drop_Quantity + " ") : "";
				tooltip_Lines.push("  - " + qty + end_Items[k].item_Name);
			}
		}
		else
		{
			tooltip_Lines.push((capped_Rate >= 1 ? "Guaranteed" : (end_Approx + format_Percent_Value(capped_Rate) + " chance")) + " (" + end_Stats.k + " of " + end_Stats.n + " offered):");
			for(let k = 0; k < end_Items.length; k++)
			{
				const item_Pct = end_Approx + format_Precise_Drop_Percent(end_Stats.get_Item_Chance(end_Items[k]));
				const qty = end_Items[k].drop_Quantity ? (end_Items[k].drop_Quantity + " ") : "";
				tooltip_Lines.push("  - " + qty + end_Items[k].item_Name + " (" + item_Pct + ")");
			}
		}
		tooltip_Lines.push("Click to inspect full quest drop menu & Generic Chest Loot Table.");
		const sxp_Badge = end_Stats.avg_SXP > 0 ? "<span class = \"chest_Group_SXP\">" + end_Stats.avg_SXP + " Sentient Exp</span>" : "";
		const choice_Suffix = end_Stats.is_Full_List ? "" : (" (" + end_Stats.k + "/" + end_Stats.n + ")");
		const safe_Rid_E = escape_JS_Single_Attr(get_Row_ID(row));
		html += "<div class = \"chest_Group_Card is_Clickable_Chest\" onclick = \"event.stopPropagation(); open_Chest_Drop_Modal('" + safe_Rid_E + "', 'End_Reward', 'chest')\" title = \"" + escape_HTML_Attribute(tooltip_Lines.join("\n")) + "\"><div class = \"chest_Group_Title\"><span class = \"chest_Group_Name\">End Reward</span>" + sxp_Badge + "</div><div class = \"chest_Group_Line\">Named Reward: " + end_Approx + format_Percent_Value(capped_Rate) + choice_Suffix + "</div></div>";
	}

	// Generic Chest Count, Locked Chest / Open Lock DC Indicator & Tiered Pack Drops Card (clicks open the full Generic Loot Pop-Up!)
	const ch_Extras = (typeof get_Quest_Chest_Extras === "function") ? get_Quest_Chest_Extras(row) : null;
	const lock_Info = (typeof get_Quest_Lock_Display_Info === "function") ? get_Quest_Lock_Display_Info(row, diff) : { locked_Chests: 0, dc_Short: "", dc_Detail: "", dc_Source: "", wiki_Url: "" };
	const has_Generic_Card = Boolean(
		(ch_Extras && (Number(ch_Extras.gc || 0) > 0 || (Array.isArray(ch_Extras.ing) && ch_Extras.ing.length > 0) || lock_Info.locked_Chests > 0))
		|| chest_Entries.length > 0
	);
	if(has_Generic_Card)
	{
		const gc = ch_Extras ? Number(ch_Extras.gc || 0) : 0;
		const tot = ch_Extras ? Number(ch_Extras.tot || (chest_Entries.length + gc)) : chest_Entries.length;
		const safe_Rid_G = escape_JS_Single_Attr(get_Row_ID(row));
		const src_Txt = !ch_Extras ? "est." : (ch_Extras.src === "wiki" ? "Wiki cross-ref" : (ch_Extras.src === "dat" ? "Verified" : "Length est."));
		const tip_Lines = [];
		if(gc > 0)
		{
			tip_Lines.push(gc + " generic / non-named chest(s) (" + src_Txt + " · " + tot + " total chests)");
		}
		if(lock_Info.locked_Chests > 0)
		{
			tip_Lines.push("🔒 " + lock_Info.locked_Chests + " locked chest" + (lock_Info.locked_Chests > 1 ? "s" : "")
				+ (lock_Info.dc_Detail ? (" · " + lock_Info.dc_Detail + " [" + lock_Info.dc_Source + "]") : " (Open Lock / Knock)"));
		}
		else if(lock_Info.dc_Detail)
		{
			tip_Lines.push("🔒 Dungeon Lock: " + lock_Info.dc_Detail + " [" + lock_Info.dc_Source + "]");
		}
		tip_Lines.push("Generic Chest Loot: Random-Gen Gear, Potions, Scrolls, Wands, Ammo, Gems, Platinum, Augments, Tomes, XP Elixirs & Card of Curse Cleansing (0.01%).");
		if(ch_Extras && Array.isArray(ch_Extras.ing) && ch_Extras.ing.length > 0)
		{
			tip_Lines.push("Special Pack/Quest Drops (" + row.adventure_Tier + "): " + ch_Extras.ing.join(", "));
		}
		tip_Lines.push("Click to open the full Generic Chest Loot Table pop-up.");
		const gc_Lbl = gc > 0
			? ("📦 " + (chest_Entries.length > 0 ? ("+" + gc + " Generic") : (gc + " Generic Chest" + (gc > 1 ? "s" : ""))))
			: "🎲 Generic Loot Table";
		const lock_HTML = lock_Info.locked_Chests > 0
			? ("<div class = \"chest_Lock_Row\"><span class = \"chest_Lock_Badge\">🔒 " + lock_Info.locked_Chests + " Locked"
				+ (lock_Info.dc_Short ? (" · " + escape_HTML_Attribute(lock_Info.dc_Short)) : "") + "</span></div>")
			: "";
		const ing_Chips = (ch_Extras && Array.isArray(ch_Extras.ing) && ch_Extras.ing.length > 0)
			? ("<div class = \"chest_Ing_Tags\">" + ch_Extras.ing.slice(0, 3).map(t => "<span class = \"chest_Ing_Tag\">" + escape_HTML_Attribute(t) + "</span>").join("") + "</div>")
			: "";
		html += "<div class = \"chest_Generic_Card is_Clickable_Chest\" onclick = \"event.stopPropagation(); open_Chest_Drop_Modal('" + safe_Rid_G + "', '', 'generic')\" title = \"" + escape_HTML_Attribute(tip_Lines.join("\n")) + "\">"
			+ "<div class = \"chest_Generic_Row\"><span>" + gc_Lbl + "</span><span class = \"chest_Generic_Link\">Drop Table ↗</span></div>"
			+ lock_HTML + ing_Chips + "</div>";
	}

	html += "</div>";
	return html;
}

function build_Platinum_Cell_HTML(row)
{
	const bd = row._platinum_Breakdown || (typeof compute_Row_Platinum_Breakdown === "function" ? compute_Row_Platinum_Breakdown(row) : null);
	const val = Number(row.average_Platinum || (bd ? bd.total_Plat : 0) || 0);
	const disp = val >= 10000 ? ((val / 1000).toFixed(1) + "k") : (val >= 1000 ? ((val / 1000).toFixed(2) + "k") : String(Math.round(val)));
	let tip = "Expected Platinum: " + Math.round(val).toLocaleString() + " pp";
	if(bd)
	{
		tip += "\nStyle: " + bd.style_Label + (bd.style === "vendor" || bd.style === "gems" ? (" (Haggle " + bd.haggle + ")") : "")
			+ "\nChests: " + bd.total_Chests + " total (" + bd.named_Chests + " named + " + bd.generic_Chests + " generic)"
			+ "\n• Direct Chest Coins: " + bd.coin_Plat.toLocaleString() + " pp"
			+ (bd.end_Plat > 0 ? ("\n• Quest End Reward: " + bd.end_Plat.toLocaleString() + " pp") : "")
			+ (bd.gem_Plat > 0 ? ("\n• Gems & Valuables: " + bd.gem_Plat.toLocaleString() + " pp") : "")
			+ (bd.junk_Plat > 0 ? ("\n• " + (bd.style === "decon" ? "Cannith Decon Value: " : "Vendor Junk Gear: ") + bd.junk_Plat.toLocaleString() + " pp") : "");
	}
	return "<span class = \"plat_Cell_Value\" title = \"" + escape_HTML_Attribute(tip) + "\">" + disp + " <span class = \"plat_Unit\">pp</span></span>";
}

let _cdm_Active_State = { row_ID: "", chest_Name: "", tab: "chest" };

function open_Chest_Drop_Modal(row_ID, chest_Name = "", initial_Tab = "chest")
{
	const modal = ensure_Modal_Mounted("chest_Drop_Modal");
	if(!modal) { return; }
	if(typeof _cdm_Preview_Diff !== "undefined") { _cdm_Preview_Diff = ""; }
	if(shared_Rich_Tooltip_Element) { shared_Rich_Tooltip_Element.style.display = "none"; }
	_cdm_Active_State = { row_ID: String(row_ID || ""), chest_Name: String(chest_Name || ""), tab: initial_Tab || "chest" };
	modal.style.display = "flex";
	render_Chest_Drop_Modal();
}

function close_Chest_Drop_Modal()
{
	const modal = document.getElementById("chest_Drop_Modal");
	if(modal) { modal.style.display = "none"; }
}

function switch_Chest_Drop_Modal_Tab(tab)
{
	_cdm_Active_State.tab = (tab === "generic") ? "generic" : "chest";
	render_Chest_Drop_Modal();
}

function render_Chest_Drop_Modal()
{
	if(typeof render_Chest_Drop_Modal_V2 === "function")
	{
		render_Chest_Drop_Modal_V2();
		return;
	}
	const title_El = document.getElementById("cdm_Title");
	const body_El = document.getElementById("cdm_Body");
	const t_Chest = document.getElementById("cdm_Tab_Chest");
	const t_Gen = document.getElementById("cdm_Tab_Generic");
	if(!body_El) { return; }

	const is_Gen = _cdm_Active_State.tab === "generic";
	if(t_Chest) { t_Chest.classList.toggle("primary_Action_Btn", !is_Gen); }
	if(t_Gen) { t_Gen.classList.toggle("primary_Action_Btn", is_Gen); }

	const row_Idx = (typeof get_Current_Row_Index_By_ID === "function") ? get_Current_Row_Index_By_ID(_cdm_Active_State.row_ID) : -1;
	const row = row_Idx >= 0 ? table_Body_Array[row_Idx] : null;
	const active_Diff = row ? get_Effective_Difficulty(row) : "Elite";
	const lock_Info = (row && typeof get_Quest_Lock_Display_Info === "function") ? get_Quest_Lock_Display_Info(row, active_Diff) : null;

	const build_Lock_Banner_HTML = () =>
	{
		if(!lock_Info || (lock_Info.locked_Chests <= 0 && !lock_Info.dc_Detail && !lock_Info.wiki_Url)) { return ""; }
		const left_Parts = [];
		if(lock_Info.locked_Chests > 0)
		{
			left_Parts.push("<strong>🔒 " + lock_Info.locked_Chests + " Locked Chest" + (lock_Info.locked_Chests > 1 ? "s" : "") + "</strong>");
		}
		else
		{
			left_Parts.push("<strong>🔒 Quest Locks</strong>");
		}
		if(lock_Info.dc_Detail)
		{
			left_Parts.push(escape_HTML_Attribute(lock_Info.dc_Detail) + " <span class = \"pl_Sub_Hint\">(" + escape_HTML_Attribute(lock_Info.dc_Source) + ")</span>");
		}
		else if(lock_Info.locked_Chests > 0)
		{
			left_Parts.push("Requires Open Lock or Knock (exact DC not cached locally)");
		}
		const wiki_Link = lock_Info.wiki_Url
			? ("<a class = \"cdm_Lock_Wiki_Link\" href = \"" + escape_HTML_Attribute(lock_Info.wiki_Url) + "\" target = \"_blank\" rel = \"noopener\">DDO Wiki Lock DCs ↗</a>")
			: "";
		return "<div class = \"cdm_Lock_Banner\"><span>" + left_Parts.join(" · ") + "</span>" + wiki_Link + "</div>";
	};

	if(is_Gen)
	{
		if(title_El)
		{
			title_El.textContent = row
				? ("🎲 " + row.adventure_Name + " — Generic Chest Loot Table")
				: "🎲 Generic Chest Loot Table";
		}
		const gt = (typeof DDO_GENERIC_CHEST_TABLE !== "undefined" && DDO_GENERIC_CHEST_TABLE) ? DDO_GENERIC_CHEST_TABLE : null;
		if(!gt) { body_El.innerHTML = "<p>Generic chest table not loaded.</p>"; return; }
		const bd = row ? (row._platinum_Breakdown || compute_Row_Platinum_Breakdown(row)) : null;
		let html = "<div class = \"cdm_Section_Lead\">" + escape_HTML_Attribute(gt.source || "") + "</div>";
		if(row && bd)
		{
			html += "<div class = \"cdm_Context_Strip\">"
				+ "<span><strong>" + escape_HTML_Attribute(row.adventure_Name) + "</strong> (L" + row.level + " " + escape_HTML_Attribute(row.adventure_Tier) + ")</span>"
				+ "<span><strong>" + bd.total_Chests + " total chests</strong> (" + bd.named_Chests + " named + " + bd.generic_Chests + " generic)</span>"
				+ "<span>Est. Platinum: <strong class = \"cdm_Plat_Highlight\">" + bd.total_Plat.toLocaleString() + " pp</strong> (" + escape_HTML_Attribute(bd.style_Label) + ")</span>"
				+ "</div>";
			html += build_Lock_Banner_HTML();
			if(bd.ingredients && bd.ingredients.length > 0)
			{
				html += "<div class = \"cdm_Ing_Banner\"><strong>🧪 " + escape_HTML_Attribute(row.adventure_Tier) + " Pack / Quest Special Drops:</strong> "
					+ bd.ingredients.map(t => "<span class = \"chest_Ing_Tag\">" + escape_HTML_Attribute(t) + "</span>").join(" ")
					+ "</div>";
			}
		}
		html += "<h4 class = \"cdm_Subhead\">✨ Prominent Rare Generic Drops</h4><div class = \"cdm_Rare_Grid\">";
		const rares = gt.prominent_Rare_Drops || [];
		for(let i = 0; i < rares.length; i++)
		{
			const r = rares[i];
			html += "<div class = \"cdm_Rare_Card\">"
				+ "<div class = \"cdm_Rare_Title\"><strong>" + escape_HTML_Attribute(r.name) + "</strong><span class = \"cdm_Rate_Pill\">" + escape_HTML_Attribute(r.chance) + "</span></div>"
				+ "<div class = \"cdm_Rare_Scope\">" + escape_HTML_Attribute(r.scope) + "</div>"
				+ "<div class = \"cdm_Rare_Note\">" + escape_HTML_Attribute(r.note) + "</div>"
				+ "</div>";
		}
		html += "</div><h4 class = \"cdm_Subhead\">📦 Grouped Standard Generic Loot Categories</h4><table class = \"cdm_Table\"><thead><tr><th>Category</th><th>Drop Rate</th><th>Value / Utility</th><th>Representative Drops</th></tr></thead><tbody>";
		const cats = gt.grouped_Categories || [];
		for(let i = 0; i < cats.length; i++)
		{
			const c = cats[i];
			html += "<tr><td><strong>" + escape_HTML_Attribute(c.category) + "</strong></td>"
				+ "<td style = \"white-space:nowrap;\">" + escape_HTML_Attribute(c.rate) + "</td>"
				+ "<td>" + escape_HTML_Attribute(c.value) + "</td>"
				+ "<td class = \"cdm_Muted_Cell\">" + escape_HTML_Attribute(c.examples) + "</td></tr>";
		}
		html += "</tbody></table>";
		body_El.innerHTML = html;
		return;
	}

	if(!row)
	{
		if(title_El) { title_El.textContent = "📦 Chest Drop Table"; }
		body_El.innerHTML = "<p>Select a quest chest to inspect its full drop table.</p>";
		return;
	}
	const diff = get_Effective_Difficulty(row);
	const bonus = get_Total_Named_Item_Bonus(row);
	const reaper_Hit = get_Reaper_Bonus_Drop_Rate(row);
	const chest_Props = row.chest_Properties || {};
	const buckets = get_Row_Chest_Buckets(row);
	const bd = row._platinum_Breakdown || compute_Row_Platinum_Breakdown(row);
	const target_Cn = _cdm_Active_State.chest_Name;
	const ch_List = buckets.chests.slice().sort((a, b) => compare_Chest_Names(a.name, b.name));
	const filtered_Ch = (target_Cn && target_Cn !== "End_Reward") ? ch_List.filter(c => c.name === target_Cn) : ch_List;
	const show_Ch = filtered_Ch.length > 0 ? filtered_Ch : ch_List;

	if(title_El)
	{
		const ch_Label = target_Cn === "End_Reward" ? "End Reward" : (target_Cn ? get_Chest_Display_Name(target_Cn, row).full : "All Quest Chests");
		title_El.textContent = "📦 " + row.adventure_Name + " — " + ch_Label + " (" + diff + ")";
	}

	let html = "<div class = \"cdm_Context_Strip\">"
		+ "<span>Difficulty: <strong>" + escape_HTML_Attribute(diff) + "</strong></span>"
		+ "<span>Named Bonus: <strong>" + (bonus >= 0 ? "+" : "") + Math.round(bonus * 100) + "%</strong></span>"
		+ (reaper_Hit > 0 ? ("<span>Reaper Bonus Rate: <strong>" + (reaper_Hit * 100).toFixed(1) + "%</strong></span>") : "")
		+ "<span>Total Chests: <strong>" + bd.total_Chests + "</strong> (" + bd.named_Chests + " named + " + bd.generic_Chests + " generic)</span>"
		+ "<span>Quest Platinum: <strong class = \"cdm_Plat_Highlight\">" + bd.total_Plat.toLocaleString() + " pp</strong></span>"
		+ "</div>";

	html += build_Lock_Banner_HTML();

	if(bd.ingredients && bd.ingredients.length > 0)
	{
		html += "<div class = \"cdm_Ing_Banner\"><strong>🧪 " + escape_HTML_Attribute(row.adventure_Tier) + " Pack / Quest Special Drops:</strong> "
			+ bd.ingredients.map(t => "<span class = \"chest_Ing_Tag\">" + escape_HTML_Attribute(t) + "</span>").join(" ")
			+ "</div>";
	}

	if(target_Cn && ch_List.length > 1)
	{
		html += "<div style = \"margin-bottom:8px;\"><button type = \"button\" class = \"inline_Small_Button\" onclick = \"_cdm_Active_State.chest_Name=''; render_Chest_Drop_Modal();\">Show All " + ch_List.length + " Named Chests in Quest</button></div>";
	}

	for(let i = 0; i < show_Ch.length; i++)
	{
		const ch = show_Ch[i];
		const d_Info = get_Chest_Display_Name(ch.name, row);
		html += "<div class = \"cdm_Chest_Block\">"
			+ "<div class = \"cdm_Chest_Hdr\"><strong>" + escape_HTML_Attribute(d_Info.full) + "</strong></div>";

		for(let c = 0; c < SENTIENT_CHANNEL_DEFS.length; c++)
		{
			const ch_Def = SENTIENT_CHANNEL_DEFS[c];
			const raw_B = ch.by_Table.get(ch_Def.table);
			const b = (raw_B && typeof get_Difficulty_Filtered_Bucket === "function") ? get_Difficulty_Filtered_Bucket(raw_B, diff) : raw_B;
			const ev = evaluate_Chest_Channel(row, ch.name, ch_Def, diff, bonus, chest_Props);
			if(!ev.active) { continue; }
			const pa_Txt = ev.pa > 0 ? "Boosted by Discovery/VIP/Skulls" : (ev.pa < 0 ? "⚠ Inverted Scaling (Discovery/VIP/Skulls lowers drop rate!)" : "Flat (unaffected by Discovery/VIP/Skulls)");
			const var_Note = (b && b.filtered_Variants) ? (" · Showing " + diff + " variants") : "";
			html += "<div class = \"cdm_Channel_Hdr\"><span><strong>" + escape_HTML_Attribute(ch_Def.label) + "</strong> · Pool Gate: <strong>" + format_Precise_Drop_Percent(ev.pool_Chance) + "</strong>" + escape_HTML_Attribute(var_Note) + "</span>"
				+ "<span class = \"pl_Sub_Hint\">" + escape_HTML_Attribute(pa_Txt) + "</span></div>";
			if(b && b.items.length > 0)
			{
				html += "<table class = \"cdm_Table\"><thead><tr><th>Item</th><th>ML</th><th>Weight</th><th>Drop Chance</th><th>SXP</th><th>Reaper Frags</th></tr></thead><tbody>";
				for(let k = 0; k < b.items.length; k++)
				{
					const it = b.items[k];
					const share = get_Item_Share_In_Bucket(b, k, ev.my_Split);
					const chance = ev.pool_Chance * share;
					const it_Key = (typeof get_Item_Registry_Key === "function") ? get_Item_Registry_Key(it.item_Name, it.item_Minimum_Level) : "";
					const is_Wish = (typeof wishlisted_Item_Keys !== "undefined" && Array.isArray(wishlisted_Item_Keys) && wishlisted_Item_Keys.includes(it_Key));
					const rf_Val = (reaper_Hit > 0 && ev.can_Reaper && b.rfs[k] > 0) ? (b.rfs[k] * chance * reaper_Hit).toFixed(4) : "0";
					const safe_K = escape_JS_Single_Attr(it_Key);
					const wish_Btn = it_Key ? ("<button type = \"button\" class = \"cdm_Wish_Btn" + (is_Wish ? " is_Wished" : "") + "\" onclick = \"toggle_Item_Wishlist('" + safe_K + "'); render_Chest_Drop_Modal();\" title = \"Toggle Wishlist\">" + (is_Wish ? "★" : "☆") + "</button> ") : "";
					html += "<tr><td>" + wish_Btn + "<a href = \"" + escape_HTML_Attribute(it.item_Link || "#") + "\" target = \"_blank\" rel = \"noopener\">" + escape_HTML_Attribute(it.item_Name) + "</a>"
						+ (b.my_Eats[k] ? " <span class = \"chest_Quirk_Badge\">Excluded from Mythic</span>" : "") + "</td>"
						+ "<td>" + (it.item_Minimum_Level || "—") + "</td>"
						+ "<td>" + Number(it.drop_Table_Weight || 1) + "</td>"
						+ "<td><strong>" + format_Precise_Drop_Percent(chance) + "</strong></td>"
						+ "<td>" + (b.sxps[k] || 0) + "</td>"
						+ "<td>" + rf_Val + "</td></tr>";
				}
				html += "</tbody></table>";
			}
		}

		const b_Rolls = evaluate_Chest_Bonus_Rolls(row, ch.name, diff, bonus);
		if(b_Rolls.length > 0)
		{
			html += "<div class = \"cdm_Channel_Hdr\"><strong>✨ Independent Expansion Bonus Rolls</strong></div><ul class = \"cdm_Bonus_List\">";
			for(let bi = 0; bi < b_Rolls.length; bi++)
			{
				const br = b_Rolls[bi];
				html += "<li><strong>" + escape_HTML_Attribute(br.label) + ":</strong> " + format_Precise_Drop_Percent(br.eff_Rate)
					+ (br.sxp > 0 ? (" · +" + Number((br.sxp * br.eff_Rate).toFixed(2)) + " avg SXP") : "") + "</li>";
			}
			html += "</ul>";
		}

		html += "<div class = \"cdm_Generic_Link_Row\">"
			+ "<span>🎲 <strong>Generic Chest Loot Roll:</strong> Random-Gen Gear, Potions, Scrolls, Wands, Ammo, Gems, Platinum, Tomes, XP Elixirs &amp; Card of Curse Cleansing (0.01%)</span>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"switch_Chest_Drop_Modal_Tab('generic')\">Open Generic Loot Table →</button>"
			+ "</div></div>";
	}

	const end_Rate = Number(chest_Props.end_Reward_Item_Chance || 0);
	const end_Items = buckets.end_Items || [];
	if(end_Rate > 0 && end_Items.length > 0 && (!target_Cn || target_Cn === "End_Reward"))
	{
		const end_Stats = get_End_Reward_Stats(end_Items, end_Rate, chest_Props.end_Reward_Choices, row);
		html += "<div class = \"cdm_Chest_Block\"><div class = \"cdm_Chest_Hdr\"><strong>🏆 Quest End Reward List</strong> · " + format_Percent_Value(Math.min(1, end_Rate)) + " (" + (end_Stats.is_Full_List ? "Full List" : (end_Stats.k + " of " + end_Stats.n + " offered")) + ")</div>"
			+ "<table class = \"cdm_Table\"><thead><tr><th>Item</th><th>ML</th><th>Offer Chance</th></tr></thead><tbody>";
		for(let k = 0; k < end_Items.length; k++)
		{
			const it = end_Items[k];
			html += "<tr><td><a href = \"" + escape_HTML_Attribute(it.item_Link || "#") + "\" target = \"_blank\" rel = \"noopener\">" + escape_HTML_Attribute(it.item_Name) + "</a></td>"
				+ "<td>" + (it.item_Minimum_Level || "—") + "</td>"
				+ "<td><strong>" + format_Precise_Drop_Percent(end_Stats.get_Item_Chance(it)) + "</strong></td></tr>";
		}
		html += "</tbody></table></div>";
	}

	if(show_Ch.length === 0 && !(end_Rate > 0 && end_Items.length > 0))
	{
		html += "<div class = \"cdm_Chest_Block\"><div class = \"cdm_Chest_Hdr\"><strong>📦 Generic Chests Only (" + bd.generic_Chests + " chest" + (bd.generic_Chests === 1 ? "" : "s") + ")</strong></div>"
			+ "<p style = \"margin:6px 0;\">This quest has no named-item chest pool — all chests roll from the global DDO Generic Chest Loot Table.</p>"
			+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"switch_Chest_Drop_Modal_Tab('generic')\">View Full Generic Chest Loot Table →</button></div>";
	}

	body_El.innerHTML = html;
}


/* Single shared floating tooltip for item modifiers (lazy lookup against deferred ITEM_TOOLTIPS) */
let shared_Item_Tooltip_Element = null;
let _shared_Item_TT_W = 0;
let _shared_Item_TT_H = 0;
let _shared_Item_TT_Raf = 0;
let _shared_Item_TT_X = 0;
let _shared_Item_TT_Y = 0;

function position_Shared_Item_Tooltip(client_X, client_Y, remeasure = false)
{
	if(!shared_Item_Tooltip_Element)
	{
		return;
	}
	const pad = 14;
	if(remeasure || _shared_Item_TT_W <= 0)
	{
		_shared_Item_TT_W = shared_Item_Tooltip_Element.offsetWidth || 320;
		_shared_Item_TT_H = shared_Item_Tooltip_Element.offsetHeight || 120;
	}
	let left = client_X + pad;
	let top = client_Y + pad;
	if(left + _shared_Item_TT_W > window.innerWidth - 8)
	{
		left = Math.max(8, client_X - _shared_Item_TT_W - pad);
	}
	if(top + _shared_Item_TT_H > window.innerHeight - 8)
	{
		top = Math.max(8, window.innerHeight - _shared_Item_TT_H - 8);
	}
	shared_Item_Tooltip_Element.style.transform = "translate3d(" + Math.round(left) + "px," + Math.round(top) + "px,0)";
}

function get_Item_Drop_Sources_Lines(item_Key)
{
	const registry_Entry = ITEMS_BY_ID.get(item_Key);
	if(!registry_Entry || !registry_Entry.row_IDs || registry_Entry.row_IDs.length === 0)
	{
		return [];
	}
	const results = [];
	for(let r_Idx = 0; r_Idx < registry_Entry.row_IDs.length; r_Idx++)
	{
		const row_Index = row_ID_To_Index_Map.get(registry_Entry.row_IDs[r_Idx]);
		if(row_Index === undefined)
		{
			continue;
		}
		const row = table_Body_Array[row_Index];
		const diff = get_Effective_Difficulty(row);
		const bonus = get_Total_Named_Item_Bonus(row);
		const chest_Props = row.chest_Properties || {};
		const buckets = get_Row_Chest_Buckets(row);
		const items = row.available_Items || [];
		const matching_Item = items.find(it => get_Item_Short_Key(it.item_Link) === item_Key);
		if(!matching_Item)
		{
			continue;
		}
		const quest_Label = row.adventure_Tier + " " + row.level + " — " + row.adventure_Name;
		const chest_Names = (matching_Item.drops_From || []).slice().sort(compare_Chest_Names);
		for(let c_Idx = 0; c_Idx < chest_Names.length; c_Idx++)
		{
			const chest_Name = chest_Names[c_Idx];
			if(chest_Name === "End_Reward_Selection")
			{
				const end_Rate = Math.min(1, Number(chest_Props.end_Reward_Item_Chance || 0));
				if(end_Rate > 0)
				{
					const end_Approx = chest_Props.end_Reward_Item_Chance_Approx === true ? "~" : "";
					const end_Items = buckets.end_Items || [];
					const end_Stats = get_End_Reward_Stats(end_Items, end_Rate, chest_Props.end_Reward_Choices, row);
					const item_Chance = end_Stats.get_Item_Chance(matching_Item);
					const qty = matching_Item.drop_Quantity ? (" " + matching_Item.drop_Quantity) : "";
					const end_Text = end_Stats.mode === "independent"
						? (format_Precise_Drop_Percent(end_Stats.get_Item_Std_Chance(matching_Item)) + " / run" + (end_Stats.repeat_Every > 1 ? (", 100% @" + end_Stats.repeat_Every + (end_Stats.repeat_Every === 3 ? "rd" : "th") + " → " + format_Precise_Drop_Percent(item_Chance) + " avg") : "") + qty)
						: (end_Stats.is_Full_List
							? ((end_Rate >= 1 && !end_Approx) ? ("100% choose 1" + qty) : (end_Approx + format_Precise_Drop_Percent(item_Chance) + qty))
							: (end_Approx + format_Precise_Drop_Percent(item_Chance) + ", " + end_Stats.k + " of " + end_Stats.n + qty));
					results.push(quest_Label + " — End Reward (" + end_Text + ")");
				}
				else
				{
					results.push(quest_Label + " — End Reward");
				}
				continue;
			}
			const display_Chest = get_Chest_Display_Name(chest_Name, row).full;
			const ch_Entry = buckets.chests.find(ce => ce.name === chest_Name);
			const ing_Calc = (matching_Item.item_Type === "Crafting_Ingredient" && typeof get_Difficulty_Ingredient_Calc === "function")
				? get_Difficulty_Ingredient_Calc(matching_Item.item_Name || matching_Item.drop_Quantity || "", row, diff)
				: null;
			const qty_Suffix = ing_Calc
				? (" · " + ing_Calc.badge_Text + " (" + ing_Calc.range_Text + " on " + diff + ")")
				: (matching_Item.drop_Quantity ? (" " + matching_Item.drop_Quantity) : "");
			const chances = [];
			if(ch_Entry)
			{
				for(let d = 0; d < SENTIENT_CHANNEL_DEFS.length; d++)
				{
					const ch = SENTIENT_CHANNEL_DEFS[d];
					const raw_B = ch_Entry.by_Table.get(ch.table);
					if(!raw_B || raw_B.total_Weight <= 0) { continue; }
					let b = (typeof get_Difficulty_Filtered_Bucket === "function") ? get_Difficulty_Filtered_Bucket(raw_B, diff) : raw_B;
					let var_Suffix = "";
					if(b !== raw_B && !b.keys.includes(item_Key))
					{
						// Item is a Normal/Hard/Elite variant from another difficulty; compute exact drop share in its own difficulty tier
						const alt_Tiers = [["Normal", "Normal"], ["Hard", "Hard"], ["Elite", "Elite/Reaper"]];
						for(let at = 0; at < alt_Tiers.length; at++)
						{
							const ab = get_Difficulty_Filtered_Bucket(raw_B, alt_Tiers[at][0]);
							if(ab.keys.includes(item_Key)) { b = ab; var_Suffix = " on " + alt_Tiers[at][1]; break; }
						}
					}
					const ev = evaluate_Chest_Channel(row, chest_Name, ch, diff, bonus, chest_Props);
					if(!ev.active || ev.pool_Chance <= 0) { continue; }
					let share = 0;
					for(let k = 0; k < b.items.length; k++)
					{
						if(b.keys[k] === item_Key) { share += get_Item_Share_In_Bucket(b, k, ev.my_Split); }
					}
					if(share <= 0) { continue; }
					const is_Approx = !ev.from_Dat && (chest_Props[chest_Name + ch.suffix + "_Approx"] === true || (ch.table === "Rare_Item_Drop" && chest_Props[chest_Name + "_Named_Item_Chance_Approx"] === true));
					const actual_Chance = ev.pool_Chance * share;
					chances.push((is_Approx ? "~" : "") + format_Precise_Drop_Percent(actual_Chance) + var_Suffix);
				}
			}
			results.push(quest_Label + " — " + display_Chest + (chances.length > 0 ? (" (" + chances.join(" / ") + qty_Suffix + ")") : (qty_Suffix ? (" (" + qty_Suffix.trim() + ")") : "")));
		}
	}
	return results;
}

function build_Shared_Item_Tooltip_HTML(item_El)
{
	const key = item_El.dataset.itemKey || "";
	const name = item_El.dataset.itemName || "";
	const ml = item_El.dataset.itemMl || "";
	const raw_Type = item_El.dataset.itemType || "";
	const type_Label = raw_Type.replace(/_/g, " ");
	const note = item_El.getAttribute("data-item-note") || "";
	const data = (typeof ITEM_TOOLTIPS !== "undefined" && key) ? ITEM_TOOLTIPS[key] : null;
	const dat_Meta = key ? get_Dat_Item_Meta(key) : null;
	const drop_Sources = key ? get_Item_Drop_Sources_Lines(key) : [];

	const lines = [];
	lines.push("<div class = \"tt_Header\">" + escape_HTML_Attribute(name) + (dat_Meta && dat_Meta.ma === 1 ? " <span class = \"tt_MA_Badge\">★ Minor Artifact</span>" : "") + "</div>");
	const meta_Parts = [];
	if(ml) { meta_Parts.push("ML " + escape_HTML_Attribute(ml)); }
	if(data && data.t) { meta_Parts.push(escape_HTML_Attribute(data.t)); }
	else if(type_Label) { meta_Parts.push(escape_HTML_Attribute(type_Label)); }
	if(data && data.s) { meta_Parts.push(escape_HTML_Attribute(data.s)); }
	if(data && data.b) { meta_Parts.push(escape_HTML_Attribute(data.b)); }
	if(meta_Parts.length > 0)
	{
		lines.push("<div class = \"tt_Meta\">" + meta_Parts.join(" · ") + "</div>");
	}

	// Exact .dat Sentient XP, Mythic odds, Reaper Forge Fragment yield, and anomaly callouts
	if(dat_Meta || raw_Type === "Named_Equipment" || raw_Type === "Non_Sentient_Equipment")
	{
		const synth_Item = { item_Link: key ? ("https://ddowiki.com/page/" + key) : "", item_Type: raw_Type, item_Minimum_Level: Number(ml || (dat_Meta && dat_Meta.ml) || 0) };
		const sxp = get_Item_Sentient_Experience(synth_Item);
		const rf = get_Item_Reaper_Fragment_Yield(synth_Item);
		const dat_Pills = [];
		dat_Pills.push("<span class = \"tt_Dat_Pill" + (sxp > 0 ? " is_Sxp" : " is_Muted") + "\">Sentient: " + (sxp > 0 ? (sxp + " SXP") : "Not Feedable") + "</span>");
		if(dat_Meta && Array.isArray(dat_Meta.my) && dat_Meta.my.length >= 2)
		{
			const my_Txt = dat_Meta.my[0] + "% EE" + (dat_Meta.my[1] > 0 && dat_Meta.my[1] < 100 ? (" (" + dat_Meta.my[1] + "% +3/+4)") : "");
			dat_Pills.push("<span class = \"tt_Dat_Pill is_Mythic\">Mythic: " + my_Txt + "</span>");
		}
		if(rf > 0)
		{
			const is_Broken_Helm = dat_Meta && Array.isArray(dat_Meta.q) && dat_Meta.q.includes("broken_helm_reaper");
			const rf_Detail = rf >= 1.99 ? "2.0 frags/hit" : (is_Broken_Helm ? "0.75 frags/hit ⚠" : (rf + " frags/hit"));
			dat_Pills.push("<span class = \"tt_Dat_Pill" + (is_Broken_Helm ? " is_Warn" : " is_Reaper") + "\">Reaper: " + rf_Detail + "</span>");
		}
		else if(raw_Type === "Named_Equipment" || (dat_Meta && (dat_Meta.tt === "N" || dat_Meta.tt === "R")))
		{
			dat_Pills.push("<span class = \"tt_Dat_Pill is_Muted\">Reaper: 0 frags</span>");
		}
		lines.push("<div class = \"tt_Dat_Loot\">" + dat_Pills.join(" ") + "</div>");

		if(dat_Meta && Array.isArray(dat_Meta.q) && dat_Meta.q.length > 0 && typeof DAT_LOOT_QUIRK_TEXT !== "undefined")
		{
			for(let qi = 0; qi < dat_Meta.q.length; qi++)
			{
				const q_Msg = DAT_LOOT_QUIRK_TEXT[dat_Meta.q[qi]];
				if(q_Msg)
				{
					lines.push("<div class = \"tt_Quirk_Warn\">⚠ " + escape_HTML_Attribute(q_Msg) + "</div>");
				}
			}
		}
	}

	const reg = key ? ITEMS_BY_ID.get(key) : null;
	if(reg && (reg.obtained || reg.custom_Value !== 0))
	{
		const user_Parts = [];
		if(reg.obtained) { user_Parts.push("✓ Obtained"); }
		if(reg.custom_Value !== 0)
		{
			user_Parts.push("Custom Weight: " + (reg.custom_Value > 0 ? "+" : "") + reg.custom_Value + (reg.obtained ? " (paused while obtained)" : ""));
		}
		lines.push("<div class = \"tt_User_Meta\">" + user_Parts.join(" · ") + "</div>");
	}
	if(data)
	{
		if(data.d) { lines.push("<div class = \"tt_Stat\">Damage: " + escape_HTML_Attribute(data.d) + "</div>"); }
		if(data.ac) { lines.push("<div class = \"tt_Stat\">Armor Class: " + escape_HTML_Attribute(data.ac) + "</div>"); }
		if(data.sb) { lines.push("<div class = \"tt_Stat\">Shield Bonus: " + escape_HTML_Attribute(data.sb) + "</div>"); }
		if(data.set) { lines.push("<div class = \"tt_Set\">Set: " + escape_HTML_Attribute(data.set) + "</div>"); }
		if(Array.isArray(data.e) && data.e.length > 0)
		{
			lines.push("<ul class = \"tt_Enhancements\">" + data.e.map(e => "<li>" + escape_HTML_Attribute(e) + "</li>").join("") + "</ul>");
		}
	}
	if(note)
	{
		lines.push("<div class = \"tt_Note\">" + escape_HTML_Attribute(note) + "</div>");
	}
	if(drop_Sources.length > 0)
	{
		const max_Shown = 12;
		const shown = drop_Sources.slice(0, max_Shown);
		const extra = drop_Sources.length - shown.length;
		lines.push("<div class = \"tt_Drops\"><div class = \"tt_Drops_Title\">Drops From (" + drop_Sources.length + "):</div><ul class = \"tt_Drops_List\">" + shown.map(s => "<li>" + escape_HTML_Attribute(s) + "</li>").join("") + (extra > 0 ? "<li class = \"tt_More\">…and " + extra + " more</li>" : "") + "</ul></div>");
	}
	if(!data && !dat_Meta && !note && drop_Sources.length === 0)
	{
		return "";
	}
	if(typeof loot_Display_Settings !== "undefined" && loot_Display_Settings.open_Internal_Page)
	{
		lines.push("<div class = \"tt_Inspect_Hint\">Click item name for full Item Page · Ctrl+Click for DDO Wiki</div>");
	}
	return lines.join("");
}

function init_Shared_Item_Tooltip()
{
	if(shared_Item_Tooltip_Element)
	{
		return;
	}
	shared_Item_Tooltip_Element = document.createElement("div");
	shared_Item_Tooltip_Element.id = "shared_Item_Tooltip";
	shared_Item_Tooltip_Element.style.display = "none";
	shared_Item_Tooltip_Element.style.left = "0px";
	shared_Item_Tooltip_Element.style.top = "0px";
	document.body.appendChild(shared_Item_Tooltip_Element);

	let active_Item_El = null;
	document.addEventListener("pointerover", function(event)
	{
		const lazy_Td = event.target && event.target.closest ? event.target.closest("td[data-lazy-tip]") : null;
		if(lazy_Td && !lazy_Td.title)
		{
			const r_Idx = (typeof get_Row_Index_From_Element === "function") ? get_Row_Index_From_Element(lazy_Td) : -1;
			const row = (r_Idx >= 0 && table_Body_Array[r_Idx]) ? table_Body_Array[r_Idx] : null;
			if(row)
			{
				const kind = lazy_Td.dataset.lazyTip;
				if(kind === "wt" && typeof build_Weight_Over_Time_Tooltip === "function")
				{
					lazy_Td.title = build_Weight_Over_Time_Tooltip(row);
				}
				else if(kind === "total_Time" && typeof build_Total_Time_Cell_Tooltip === "function")
				{
					const pts = row._tt_Tip_Parts || [0, 0, 0];
					lazy_Td.title = build_Total_Time_Cell_Tooltip(row, pts[0], pts[1], pts[2]);
				}
				else if(kind === "reaper_Frags")
				{
					if(row._reaper_Frags_Tooltip) { lazy_Td.title = row._reaper_Frags_Tooltip; }
				}
				else if(kind === "travel_Time" && typeof build_Travel_Time_Cell_Tooltip === "function")
				{
					lazy_Td.title = build_Travel_Time_Cell_Tooltip(row);
				}
			}
		}

		const item_El = event.target && event.target.closest ? event.target.closest(".item_Single_Entry") : null;
		if(!item_El || item_El === active_Item_El)
		{
			return;
		}
		const html = build_Shared_Item_Tooltip_HTML(item_El);
		if(!html)
		{
			return;
		}
		active_Item_El = item_El;
		shared_Item_Tooltip_Element.innerHTML = html;
		shared_Item_Tooltip_Element.style.display = "block";
		position_Shared_Item_Tooltip(event.clientX, event.clientY, true);
	});

	document.addEventListener("pointermove", function(event)
	{
		if(active_Item_El && shared_Item_Tooltip_Element.style.display === "block")
		{
			_shared_Item_TT_X = event.clientX;
			_shared_Item_TT_Y = event.clientY;
			if(!_shared_Item_TT_Raf)
			{
				_shared_Item_TT_Raf = requestAnimationFrame(function()
				{
					_shared_Item_TT_Raf = 0;
					if(active_Item_El && shared_Item_Tooltip_Element.style.display === "block")
					{
						position_Shared_Item_Tooltip(_shared_Item_TT_X, _shared_Item_TT_Y, false);
					}
				});
			}
		}
	});

	document.addEventListener("pointerout", function(event)
	{
		if(!active_Item_El)
		{
			return;
		}
		const related = event.relatedTarget;
		if(related && active_Item_El.contains(related))
		{
			return;
		}
		active_Item_El = null;
		shared_Item_Tooltip_Element.style.display = "none";
	});

	init_Shared_Rich_Hover_Tooltip();
}

/* ---------- Rich Floating HTML Tooltip for Monster Stats, Quest Dangers & Damage Vulnerabilities ---------- */
let shared_Rich_Tooltip_Element = null;
let _shared_Rich_TT_W = 0;
let _shared_Rich_TT_H = 0;
let _shared_Rich_TT_Raf = 0;
let _shared_Rich_TT_X = 0;
let _shared_Rich_TT_Y = 0;

function position_Shared_Rich_Tooltip(client_X, client_Y, remeasure = false)
{
	if(!shared_Rich_Tooltip_Element) { return; }
	const pad = 14;
	if(remeasure || _shared_Rich_TT_W <= 0)
	{
		_shared_Rich_TT_W = shared_Rich_Tooltip_Element.offsetWidth || 320;
		_shared_Rich_TT_H = shared_Rich_Tooltip_Element.offsetHeight || 120;
	}
	let left = client_X + pad;
	let top = client_Y + pad;
	if(left + _shared_Rich_TT_W > window.innerWidth - 10)
	{
		left = Math.max(10, client_X - _shared_Rich_TT_W - pad);
	}
	if(top + _shared_Rich_TT_H > window.innerHeight - 10)
	{
		top = Math.max(10, window.innerHeight - _shared_Rich_TT_H - 10);
	}
	shared_Rich_Tooltip_Element.style.transform = "translate3d(" + Math.round(left) + "px," + Math.round(top) + "px,0)";
}

function get_Element_Icon_HTML_By_Name(elem_Name)
{
	const e = String(elem_Name || "");
	if(/Fire/i.test(e))    { return DR_ICON_SVG.Fire; }
	if(/Cold/i.test(e))    { return DR_ICON_SVG.Cold; }
	if(/Elec/i.test(e))    { return DR_ICON_SVG.Elec; }
	if(/Acid/i.test(e))    { return DR_ICON_SVG.Acid; }
	if(/Poison/i.test(e))  { return DR_ICON_SVG.Poison; }
	if(/Sonic/i.test(e))   { return DR_ICON_SVG.Sonic; }
	if(/Force/i.test(e))   { return DR_ICON_SVG.Force; }
	if(/Light/i.test(e))   { return DR_ICON_SVG.Light; }
	if(/\bGood\b/i.test(e)){ return DR_ICON_SVG.Good; }
	if(/\bEvil\b/i.test(e)){ return DR_ICON_SVG.Evil; }
	if(/Lawful/i.test(e))  { return DR_ICON_SVG.Lawful; }
	if(/Chaotic/i.test(e)) { return DR_ICON_SVG.Chaotic; }
	if(/Negative/i.test(e)){ return DR_ICON_SVG.Negative; }
	if(/Positive/i.test(e)){ return DR_ICON_SVG.Positive; }
	if(/Rust/i.test(e))    { return DR_ICON_SVG.Rust; }
	return DR_ICON_SVG.Vuln;
}

function get_CR_P90_Bench(cr_Val)
{
	if(typeof DAT_CR_P90_BENCHMARKS === "undefined" || !DAT_CR_P90_BENCHMARKS) { return null; }
	const clamped = Math.max(1, Math.min(45, Math.round(Number(cr_Val || 1))));
	return DAT_CR_P90_BENCHMARKS[String(clamped)] || null;
}

function build_Rich_Monster_Tooltip_HTML(chip_El)
{
	const qid = chip_El.dataset.qid || "";
	const grp_Name = chip_El.dataset.mgroup || "";
	if(!qid || !grp_Name || typeof DEFAULT_QUEST_BESTIARY_ENEMIES === "undefined") { return ""; }
	const list = DEFAULT_QUEST_BESTIARY_ENEMIES[qid];
	if(!Array.isArray(list)) { return ""; }
	let entry = null;
	for(let i = 0; i < list.length; i++)
	{
		if(list[i].g === grp_Name) { entry = list[i]; break; }
	}
	if(!entry || !entry.st) { return ""; }
	const st = entry.st;
	const cr_Num = Number(st.cr || 0);
	const bench = get_CR_P90_Bench(cr_Num);
	const is_High = (val, key) => Boolean(bench && bench[key] > 0 && Number(val) >= bench[key]);
	const fmt_Num = (n) => Number(n || 0).toLocaleString();
	const hi_Tag = "<span class = \"rt_High_P90\" title = \"Exceptionally high for CR (top 10% / P90+)\">▲ High</span>";

	const out = [];
	const tier_Lbl = qid.split("::")[0] || "";
	const mm_Meta = (entry.mm && typeof MONSTER_MANUAL_BY_NAME !== "undefined") ? MONSTER_MANUAL_BY_NAME.get(entry.mm) : null;
	const mm_Owned = mm_Meta && (typeof owned_Monster_Manual_Volumes === "undefined" || owned_Monster_Manual_Volumes.has(mm_Meta.vol));
	const mm_Badge = mm_Meta
		? ("<span class = \"rt_MM_Pill " + (mm_Owned ? "is_Owned" : "is_Unowned") + "\">" + (mm_Meta.vol === 0 ? "MM Prologue" : ("MM Vol." + mm_Meta.vol)) + (mm_Owned ? "" : " (Unowned)") + "</span>")
		: "<span class = \"rt_MM_Pill is_Non_MM\">Non-MM</span>";

	const cr_Rng = (Array.isArray(st.crR) && st.crR.length === 2 && st.crR[1] > st.crR[0]) ? (" (" + st.crR[0] + "–" + st.crR[1] + ")") : "";
	out.push("<div class = \"rt_Head\"><span class = \"rt_Title\">" + escape_HTML_Attribute(grp_Name) + "</span><span class = \"rt_CR_Pill\">" + escape_HTML_Attribute(tier_Lbl) + " · CR " + escape_HTML_Attribute(String(cr_Num || "?") + cr_Rng) + "</span>" + mm_Badge + "</div>");

	if(Array.isArray(entry.n) && entry.n.length > 0)
	{
		const names_Str = entry.n.length > 8 ? (entry.n.slice(0, 8).join(", ") + " (+" + (entry.n.length - 8) + " more)") : entry.n.join(", ");
		out.push("<div class = \"rt_Sub_List\">Types (" + entry.n.length + "): " + escape_HTML_Attribute(names_Str) + "</div>");
	}

	const fmt_Rng = (rng, unit = "") => (Array.isArray(rng) && rng.length === 2 && Number(rng[1]) > Number(rng[0]))
		? (" <span class = \"rt_Dim\">(" + fmt_Num(rng[0]) + "–" + fmt_Num(rng[1]) + unit + ")</span>")
		: "";
	const fmt_Signed = (v) => (Number(v) >= 0 ? "+" : "") + Number(v);

	// Core stats grid: Avg HP, AC, Fortification (incl. 0%), Sneak-Attack Immune, SR / PRR / MRR (all showing avg + [min–max] range!)
	const stat_Cells = [];
	if(st.hp > 0)
	{
		stat_Cells.push("<div class = \"rt_Stat_Box" + (is_High(st.hp, "hp") ? " is_High_Stat" : "") + "\"><span class = \"rt_Stat_K\">Avg HP</span><span class = \"rt_Stat_V\">" + fmt_Num(st.hp) + fmt_Rng(st.hr) + (is_High(st.hp, "hp") ? (" " + hi_Tag) : "") + "</span></div>");
	}
	if(st.ac > 0)
	{
		stat_Cells.push("<div class = \"rt_Stat_Box" + (is_High(st.ac, "ac") ? " is_High_Stat" : "") + "\"><span class = \"rt_Stat_K\">AC</span><span class = \"rt_Stat_V\">" + st.ac + fmt_Rng(st.aR) + (is_High(st.ac, "ac") ? (" " + hi_Tag) : "") + "</span></div>");
	}
	const fortif_Val = Number(st.ft || 0);
	const fortif_High = (cr_Num < 15 && fortif_Val >= 100);
	stat_Cells.push("<div class = \"rt_Stat_Box\"><span class = \"rt_Stat_K\">Fortification</span><span class = \"rt_Stat_V\">" + fortif_Val + "%" + fmt_Rng(st.fR, "%") + (st.si ? " <span class = \"rt_Sneak_Imm\">● Sneak-Attack Immune</span>" : "") + (fortif_High && !st.si && !st.fR ? " <span class = \"rt_Dim\">(100%)</span>" : "") + "</span></div>");
	if(st.sr > 0)
	{
		const sr_Imm = st.sr >= 900;
		const sr_Hi = !sr_Imm && is_High(st.sr, "sr");
		stat_Cells.push("<div class = \"rt_Stat_Box" + ((sr_Imm || sr_Hi) ? " is_High_Stat" : "") + "\"><span class = \"rt_Stat_K\">Spell Res.</span><span class = \"rt_Stat_V\">" + (sr_Imm ? ("<span class = \"rt_SR_Imm\">SR Immune (" + st.sr + ")</span>") : (st.sr + fmt_Rng(st.srR) + (sr_Hi ? (" " + hi_Tag) : ""))) + "</span></div>");
	}
	if(st.pr > 0)
	{
		stat_Cells.push("<div class = \"rt_Stat_Box is_High_Stat\"><span class = \"rt_Stat_K\">PRR</span><span class = \"rt_Stat_V\">" + st.pr + fmt_Rng(st.prR) + "</span></div>");
	}
	if(st.mr > 0)
	{
		stat_Cells.push("<div class = \"rt_Stat_Box is_High_Stat\"><span class = \"rt_Stat_K\">MRR</span><span class = \"rt_Stat_V\">" + st.mr + fmt_Rng(st.mrR) + "</span></div>");
	}
	if(stat_Cells.length > 0)
	{
		out.push("<div class = \"rt_Stat_Grid\">" + stat_Cells.join("") + "</div>");
	}

	// 3 Main Saves — In-Game Colors: Fortitude (Red), Reflex (Green), Will (Blue), with avg + [min–max] range!
	if(Array.isArray(st.sv) && st.sv.length === 3)
	{
		const sF = Number(st.sv[0] || 0), sR = Number(st.sv[1] || 0), sW = Number(st.sv[2] || 0);
		const f_Hi = is_High(sF, "fort"), r_Hi = is_High(sR, "ref"), w_Hi = is_High(sW, "will");
		const svR = Array.isArray(st.sR) && st.sR.length === 3 ? st.sR : null;
		const fmt_Save_Rng = (pair) => (Array.isArray(pair) && pair.length === 2 && Number(pair[1]) > Number(pair[0]))
			? ("<div class = \"rt_Save_Rng\">(" + fmt_Signed(pair[0]) + " to " + fmt_Signed(pair[1]) + ")</div>")
			: "";
		out.push("<div class = \"rt_Saves_Row\">"
			+ "<span class = \"rt_Save_Chip rt_Save_Fort" + (f_Hi ? " is_High_Save" : "") + "\">Fort <b>" + fmt_Signed(sF) + "</b>" + (f_Hi ? " ▲" : "") + (svR ? fmt_Save_Rng(svR[0]) : "") + "</span>"
			+ "<span class = \"rt_Save_Chip rt_Save_Ref" + (r_Hi ? " is_High_Save" : "") + "\">Ref <b>" + fmt_Signed(sR) + "</b>" + (r_Hi ? " ▲" : "") + (svR ? fmt_Save_Rng(svR[1]) : "") + "</span>"
			+ "<span class = \"rt_Save_Chip rt_Save_Will" + (w_Hi ? " is_High_Save" : "") + "\">Will <b>" + fmt_Signed(sW) + "</b>" + (w_Hi ? " ▲" : "") + (svR ? fmt_Save_Rng(svR[2]) : "") + "</span>"
			+ "</div>");
	}

	// Combat Traits: Improved Evasion (overrides Evasion), Ghost Touch, True Seeing
	const traits_HTML = [];
	if(st.ev === 2) { traits_HTML.push("<span class = \"rt_Trait_Pill is_Eva\">Improved Evasion</span>"); }
	else if(st.ev === 1) { traits_HTML.push("<span class = \"rt_Trait_Pill is_Eva\">Evasion</span>"); }
	if(st.gt) { traits_HTML.push("<span class = \"rt_Trait_Pill is_GT\">Ghost Touch</span>"); }
	if(st.ts) { traits_HTML.push("<span class = \"rt_Trait_Pill is_TS\">True Seeing</span>"); }
	if(traits_HTML.length > 0)
	{
		out.push("<div class = \"rt_Traits_Row\">" + traits_HTML.join("") + "</div>");
	}

	// Defenses & Vulnerabilities Breakdown (exact values!)
	const def_Lines = [];
	if(Array.isArray(entry.dr) && entry.dr.length > 0)
	{
		const dr_Byp = [], abs_List = [], imm_List = [], spell_List = [];
		for(let i = 0; i < entry.dr.length; i++)
		{
			const t = entry.dr[i];
			const db = t[0], dk = t[1], dp = t[2], dd = t[3] || "";
			if(dk === "vuln") { continue; }
			if(dk === "absorb")
			{
				abs_List.push(normalize_DR_Display_Label(db) + (dp > 0 && dp < 100 ? (" (" + dp + "% heals)") : " (heals)"));
			}
			else if(dk === "imm") { imm_List.push(normalize_DR_Display_Label(db).replace(/\s*Immunity$/i, "")); }
			else if(dk === "spell" || dk === "mantle") { spell_List.push(normalize_DR_Display_Label(db) + (dd ? (" — " + dd) : "")); }
			else if(dk === "incorp") { dr_Byp.push("Incorporeal (50% — Ghost Touch)"); }
			else if(dk === "unbypass") { dr_Byp.push("Physical -" + dp + "%"); }
			else { dr_Byp.push(db + " (-" + dp + "%)"); }
		}
		if(dr_Byp.length > 0) { def_Lines.push("<div><b>DR:</b> " + escape_HTML_Attribute(dr_Byp.join(" · ")) + "</div>"); }
		if(spell_List.length > 0) { def_Lines.push("<div><b>Magic Def:</b> " + escape_HTML_Attribute(spell_List.join(" · ")) + "</div>"); }
		if(abs_List.length > 0) { def_Lines.push("<div class = \"rt_Abs_Line\"><b>Absorbs (Heals):</b> " + escape_HTML_Attribute(abs_List.join(", ")) + "</div>"); }
		if(imm_List.length > 0) { def_Lines.push("<div><b>Immune:</b> " + escape_HTML_Attribute(imm_List.join(", ")) + "</div>"); }
	}
	if(st.r5 && typeof st.r5 === "object")
	{
		const r_Parts = Object.keys(st.r5).map(k => k + " " + st.r5[k]);
		if(r_Parts.length > 0) { def_Lines.push("<div><b>High Resist (50+):</b> " + escape_HTML_Attribute(r_Parts.join(", ")) + "</div>"); }
	}
	if(st.vu && typeof st.vu === "object")
	{
		const v_Parts = Object.keys(st.vu).map(k => "<span class = \"rt_Vuln_Item\">" + get_Element_Icon_HTML_By_Name(k) + escape_HTML_Attribute(k + " +" + st.vu[k] + "%") + "</span>");
		if(v_Parts.length > 0) { def_Lines.push("<div class = \"rt_Vuln_Line\"><b>Vulnerability:</b> " + v_Parts.join(" ") + "</div>"); }
	}
	if(def_Lines.length > 0)
	{
		out.push("<div class = \"rt_Section\">" + def_Lines.join("") + "</div>");
	}

	// Dangerous Spells, DoTs, Cursed Wounds, Negative Levels, Stat Drains, Anti-Magic (with Resistance Icons & Mitigation!)
	if(Array.isArray(st.hz) && st.hz.length > 0)
	{
		const by_Cat = new Map();
		const other_Spells = [];
		for(let i = 0; i < st.hz.length; i++)
		{
			const h_Name = st.hz[i];
			const cks = (typeof get_Spell_Hazard_Category_Keys === "function")
				? get_Spell_Hazard_Category_Keys(h_Name)
				: ((typeof get_Spell_Hazard_Category_Key === "function" && get_Spell_Hazard_Category_Key(h_Name)) ? [get_Spell_Hazard_Category_Key(h_Name)] : []);
			let matched_Any = false;
			for(let c = 0; c < cks.length; c++)
			{
				const ck = cks[c];
				if(ck && typeof QUEST_DANGER_CATALOG !== "undefined" && QUEST_DANGER_CATALOG[ck])
				{
					if(!by_Cat.has(ck)) { by_Cat.set(ck, []); }
					if(!by_Cat.get(ck).includes(h_Name)) { by_Cat.get(ck).push(h_Name); }
					matched_Any = true;
				}
			}
			if(!matched_Any && !/^Poison Ward$/i.test(h_Name))
			{
				other_Spells.push(h_Name);
			}
		}
		const hz_Rows = [];
		for(const [ck, names] of by_Cat.entries())
		{
			const meta = QUEST_DANGER_CATALOG[ck];
			const quick_Mit = meta.mitigation[0] + (ck === "dot_acid" && names.some(x => /Melf/i.test(x)) ? " (Melf's cannot be dispelled)" : (ck === "dot_bleed" ? " · Ablative Armor & PRR work on all bleeds" : ""));
			let dot_Line = "";
			if(typeof compute_DoT_Mitigation_Report === "function")
			{
				const rep = compute_DoT_Mitigation_Report(ck, names, Math.max(1, Math.round(cr_Num || 10)), 1.0);
				if(rep)
				{
					dot_Line = "<div class = \"rt_Dot_Inline\">1-stack tick (CL " + rep.caster_Lvl + "): <b>" + escape_HTML_Attribute(rep.base_Text) + "</b> → Your Def: <b>" + escape_HTML_Attribute(rep.curr_Text) + "</b> · w/ " + escape_HTML_Attribute(rep.rec_Label) + ": <b>" + escape_HTML_Attribute(rep.rec_Text) + "</b></div>";
				}
			}
			hz_Rows.push("<div class = \"rt_Hazard_Row\"><span class = \"qd_Mini_Ico " + meta.cls + "\">" + meta.icon_HTML + "</span><div class = \"rt_Hazard_Body\"><div><b>" + escape_HTML_Attribute(names.join(", ")) + "</b> <span class = \"rt_Dim\">(" + escape_HTML_Attribute(meta.dmg_Type) + ")</span></div>" + dot_Line + "<div class = \"rt_Hazard_Mit\">Counter: " + escape_HTML_Attribute(quick_Mit) + "</div></div></div>");
		}
		if(other_Spells.length > 0)
		{
			hz_Rows.push("<div class = \"rt_Other_Spells\"><b>Other Abilities:</b> " + escape_HTML_Attribute(other_Spells.slice(0, 10).join(", ")) + "</div>");
		}
		if(hz_Rows.length > 0)
		{
			out.push("<div class = \"rt_Section rt_Hazards_Section\"><div class = \"rt_Sec_Title\">Dangerous Effects &amp; Spells</div>" + hz_Rows.join("") + "</div>");
		}
	}

	if(entry.nt)
	{
		out.push("<div class = \"rt_Special_Note\">★ " + escape_HTML_Attribute(entry.nt) + "</div>");
	}
	return out.join("");
}

function build_Rich_Quest_Danger_Tooltip_HTML(badge_El)
{
	const qid = badge_El.dataset.qid || "";
	const qd_Key = badge_El.dataset.qdKey || "";
	if(!qd_Key || typeof QUEST_DANGER_CATALOG === "undefined" || !QUEST_DANGER_CATALOG[qd_Key]) { return ""; }
	const meta = QUEST_DANGER_CATALOG[qd_Key];
	let rec = null;
	if(qid && typeof DEFAULT_QUEST_DANGERS !== "undefined" && Array.isArray(DEFAULT_QUEST_DANGERS[qid]))
	{
		const list = DEFAULT_QUEST_DANGERS[qid];
		for(let i = 0; i < list.length; i++)
		{
			if(list[i].k === qd_Key) { rec = list[i]; break; }
		}
	}
	const out = [];
	const heavy_Badge = (rec && rec.h)
		? ("<span class = \"rt_Heavy_Tag\">HEAVY" + (rec.p ? (" · ~" + rec.p + "% enemies") : "") + "</span>")
		: (rec && rec.p ? ("<span class = \"rt_CR_Pill\">~" + rec.p + "% enemies</span>") : "");
	out.push("<div class = \"rt_Head\"><span class = \"qd_Mini_Ico " + meta.cls + "\">" + meta.icon_HTML + "</span><span class = \"rt_Title\">" + escape_HTML_Attribute(meta.label) + "</span>" + heavy_Badge + "</div>");
	out.push("<div class = \"rt_Sub_List\">" + escape_HTML_Attribute(meta.summary) + "</div>");
	if(rec)
	{
		const src_Lines = [];
		if(Array.isArray(rec.s) && rec.s.length > 0) { src_Lines.push("<div><b>Effects / Spells Here:</b> " + escape_HTML_Attribute(rec.s.join(", ")) + "</div>"); }
		if(Array.isArray(rec.e) && rec.e.length > 0) { src_Lines.push("<div><b>Inflicted By:</b> " + escape_HTML_Attribute(rec.e.join(", ")) + "</div>"); }
		if(src_Lines.length > 0) { out.push("<div class = \"rt_Section\">" + src_Lines.join("") + "</div>"); }

		// Live .dat-Verified Expected Tick Damage (1 Stack) + Player Defenses + Recommended Buffs + Ablative Hits Absorbed!
		if(typeof compute_DoT_Mitigation_Report === "function")
		{
			const rep = compute_DoT_Mitigation_Report(qd_Key, rec.s || [], rec.cl || 10, rec.sm || 1.0);
			if(rep)
			{
				const sm_Note = rep.sp_Mult > 1.05 ? (" × " + rep.sp_Mult + " SpPow") : "";
				const st_Note = rep.spec.max_Stacks > 1 ? (" (1 stack; max " + rep.spec.max_Stacks + ")") : "";
				let calc_HTML = "<div class = \"rt_Section rt_Dot_Calc_Box\">"
					+ "<div class = \"rt_Sec_Title\">Expected Tick Damage — " + escape_HTML_Attribute(rep.spec.spell_Label) + " · CL " + rep.caster_Lvl + escape_HTML_Attribute(sm_Note + st_Note) + "</div>"
					+ "<div class = \"rt_Dot_Row\"><span>Base Tick (" + escape_HTML_Attribute(rep.spec.formula) + "):</span><b>" + escape_HTML_Attribute(rep.base_Text) + "</b></div>"
					+ "<div class = \"rt_Dot_Row\"><span>With Your Defenses:</span><b class = \"rt_Dot_Curr\">" + escape_HTML_Attribute(rep.curr_Text) + "</b></div>"
					+ "<div class = \"rt_Dot_Row\"><span>w/ " + escape_HTML_Attribute(rep.rec_Label) + ":</span><b class = \"rt_Dot_Rec\">" + escape_HTML_Attribute(rep.rec_Text) + "</b></div>";
				if(Array.isArray(rep.ablative_Rows) && rep.ablative_Rows.length > 0)
				{
					calc_HTML += "<div class = \"rt_Abl_Title\">Ablative &amp; Absorption Options (after resist/MRR/PRR):</div><ul class = \"rt_Abl_List\">"
						+ rep.ablative_Rows.map(a => "<li" + (a.active ? " class = \"is_Active_Abl\"" : "") + "><b>" + escape_HTML_Attribute(a.name) + (a.active ? " [ON]" : "") + ":</b> " + escape_HTML_Attribute(a.text) + "</li>").join("")
						+ "</ul>";
				}
				calc_HTML += "</div>";
				out.push(calc_HTML);
			}
		}
	}
	if(Array.isArray(meta.mitigation) && meta.mitigation.length > 0)
	{
		out.push("<div class = \"rt_Section\"><div class = \"rt_Sec_Title\">How to Mitigate / Remove</div><ul class = \"rt_Mit_List\">" + meta.mitigation.map(m => "<li>" + escape_HTML_Attribute(m) + "</li>").join("") + "</ul></div>");
	}
	return out.join("");
}

function build_Rich_Vuln_Tooltip_HTML(vuln_El)
{
	const raw = vuln_El.dataset.vulnList || "";
	if(!raw) { return ""; }
	const src = vuln_El.dataset.vulnSrc || "";
	const parts = raw.split(",").map(s => s.trim()).filter(Boolean);
	const rows = parts.map(p =>
	{
		const m = p.match(/^([A-Za-z]+)\s+(\+?\d+%)$/);
		const el = m ? m[1] : p;
		const mult = m ? (m[2].startsWith("+") ? m[2] : ("+" + m[2])) : "";
		return "<div class = \"rt_Vuln_Row\">" + get_Element_Icon_HTML_By_Name(el) + "<b>" + escape_HTML_Attribute(el) + "</b><span class = \"rt_Vuln_Mult\">" + escape_HTML_Attribute(mult) + " extra damage</span></div>";
	});
	return "<div class = \"rt_Head\"><span class = \"qd_Mini_Ico mm_DR_Vuln\">" + DR_ICON_SVG.Vuln + "</span><span class = \"rt_Title\">Damage Vulnerability</span></div>"
		+ "<div class = \"rt_Section\">" + rows.join("") + "</div>"
		+ (src ? ("<div class = \"rt_Sub_List\">Applies to: " + escape_HTML_Attribute(src) + "</div>") : "");
}

function init_Shared_Rich_Hover_Tooltip()
{
	if(shared_Rich_Tooltip_Element) { return; }
	shared_Rich_Tooltip_Element = document.createElement("div");
	shared_Rich_Tooltip_Element.id = "shared_Rich_Tooltip";
	shared_Rich_Tooltip_Element.style.display = "none";
	shared_Rich_Tooltip_Element.style.left = "0px";
	shared_Rich_Tooltip_Element.style.top = "0px";
	document.body.appendChild(shared_Rich_Tooltip_Element);

	let active_Rich_El = null;
	document.addEventListener("pointerover", function(event)
	{
		const target = event.target && event.target.closest
			? event.target.closest(".mm_Chip[data-qid][data-mgroup], .qd_Icon_Badge[data-qd-key], .mm_DR_Vuln[data-vuln-list], .chest_Group_Card[data-chest-rid], .chest_Generic_Card[data-chest-rid]")
			: null;
		if(!target || target === active_Rich_El) { return; }
		let html = "";
		if(target.classList.contains("mm_Chip"))
		{
			html = build_Rich_Monster_Tooltip_HTML(target);
			if(!html && !window._monster_Bestiary_Details_Hydrated && typeof ensure_Lazy_Script_Group === "function")
			{
				const hover_Target = target;
				const hover_X = event.clientX;
				const hover_Y = event.clientY;
				active_Rich_El = target;
				shared_Rich_Tooltip_Element.innerHTML = "<div class = \"rt_Head\"><span class = \"rt_Title\">" + escape_HTML_Attribute(target.dataset.mgroup || "Enemy") + "</span></div><div class = \"rt_Sub_List\">Loading monster stats…</div>";
				shared_Rich_Tooltip_Element.style.display = "block";
				position_Shared_Rich_Tooltip(hover_X, hover_Y, true);
				ensure_Lazy_Script_Group("bestiary_details").then(function()
				{
					if(active_Rich_El === hover_Target)
					{
						const loaded_HTML = build_Rich_Monster_Tooltip_HTML(hover_Target);
						if(loaded_HTML)
						{
							shared_Rich_Tooltip_Element.innerHTML = loaded_HTML;
							position_Shared_Rich_Tooltip(_shared_Rich_TT_X || hover_X, _shared_Rich_TT_Y || hover_Y, true);
						}
						else
						{
							shared_Rich_Tooltip_Element.style.display = "none";
							active_Rich_El = null;
						}
					}
				});
				return;
			}
		}
		else if(target.classList.contains("qd_Icon_Badge")) { html = build_Rich_Quest_Danger_Tooltip_HTML(target); }
		else if(target.classList.contains("mm_DR_Vuln")) { html = build_Rich_Vuln_Tooltip_HTML(target); }
		else if((target.classList.contains("chest_Group_Card") || target.classList.contains("chest_Generic_Card")) && typeof build_Rich_Chest_Tooltip_HTML === "function")
		{
			html = build_Rich_Chest_Tooltip_HTML(target);
		}
		if(!html) { return; }
		active_Rich_El = target;
		shared_Rich_Tooltip_Element.innerHTML = html;
		shared_Rich_Tooltip_Element.style.display = "block";
		position_Shared_Rich_Tooltip(event.clientX, event.clientY, true);
	});
	document.addEventListener("pointermove", function(event)
	{
		if(active_Rich_El && shared_Rich_Tooltip_Element.style.display === "block")
		{
			_shared_Rich_TT_X = event.clientX;
			_shared_Rich_TT_Y = event.clientY;
			if(!_shared_Rich_TT_Raf)
			{
				_shared_Rich_TT_Raf = requestAnimationFrame(function()
				{
					_shared_Rich_TT_Raf = 0;
					if(active_Rich_El && shared_Rich_Tooltip_Element.style.display === "block")
					{
						position_Shared_Rich_Tooltip(_shared_Rich_TT_X, _shared_Rich_TT_Y, false);
					}
				});
			}
		}
	});
	document.addEventListener("pointerout", function(event)
	{
		if(!active_Rich_El) { return; }
		const related = event.relatedTarget;
		if(related && active_Rich_El.contains(related)) { return; }
		active_Rich_El = null;
		shared_Rich_Tooltip_Element.style.display = "none";
	});
}


/* Inline Item Obtained & Custom Item Weight Value Popover */
let item_Value_Popover_Element = null;
let item_Value_Popover_Active_Key = null;

function sync_Item_UI_And_Recalculate(item_Key)
{
	const reg = ITEMS_BY_ID.get(item_Key);
	if(!reg)
	{
		return;
	}
	const val_Text = reg.custom_Value !== 0 ? ((reg.custom_Value > 0 ? "+" : "") + reg.custom_Value) : "+";
	for(let i = 0; i < reg.row_IDs.length; i++)
	{
		const row_Idx = row_ID_To_Index_Map.get(reg.row_IDs[i]);
		if(row_Idx === undefined)
		{
			continue;
		}
		const tr = table_Row_Elements[row_Idx];
		if(tr)
		{
			const ai_Col = column_Name_To_Array_Index.available_Items;
			if(ai_Col !== undefined && (!column_Properties[ai_Col] || column_Properties[ai_Col].visible !== false) && tr.children[ai_Col] && typeof build_Redesigned_Available_Items_Cell_HTML === "function")
			{
				tr.children[ai_Col].innerHTML = build_Redesigned_Available_Items_Cell_HTML(table_Body_Array[row_Idx]);
			}
			else
			{
				const entries = tr.getElementsByClassName("item_Single_Entry");
				for(let j = 0; j < entries.length; j++)
				{
					const el = entries[j];
					if(el.dataset.itemKey !== item_Key)
					{
						continue;
					}
					el.classList.toggle("is_Obtained", reg.obtained);
					const cb = el.querySelector(".item_Obtained_Checkbox");
					if(cb) { cb.checked = reg.obtained; }
					const btn = el.querySelector(".item_Value_Btn");
					if(btn)
					{
						btn.textContent = val_Text;
						btn.classList.toggle("has_Value", reg.custom_Value !== 0);
					}
				}
			}
		}
		set_Sentient_Experience(row_Idx, false);
		set_Total_Weight(row_Idx);
		set_Total_Weight_Over_Time(row_Idx);
	}
	filter_Table_Rows();
	mark_State_Dirty();
}

function set_Item_Obtained(item_Key, obtained)
{
	const reg = ITEMS_BY_ID.get(item_Key);
	if(!reg)
	{
		return;
	}
	const prev_Obtained = Boolean(reg.obtained);
	const next_Obtained = Boolean(obtained);
	if(prev_Obtained !== next_Obtained && typeof push_Undo_Action === "function")
	{
		push_Undo_Action((next_Obtained ? "Mark " : "Unmark ") + reg.name + " obtained", function()
		{
			reg.obtained = prev_Obtained;
			sync_Item_UI_And_Recalculate(item_Key);
		});
	}
	reg.obtained = next_Obtained;
	sync_Item_UI_And_Recalculate(item_Key);
}

function set_Item_Custom_Value(item_Key, raw_Value)
{
	const reg = ITEMS_BY_ID.get(item_Key);
	if(!reg)
	{
		return;
	}
	const prev_Val = Number(reg.custom_Value || 0);
	const parsed = Number(raw_Value);
	const next_Val = Number.isFinite(parsed) ? parsed : 0;
	if(prev_Val !== next_Val && typeof push_Undo_Action === "function")
	{
		push_Undo_Action("Item weight on " + reg.name, function()
		{
			reg.custom_Value = prev_Val;
			sync_Item_UI_And_Recalculate(item_Key);
		});
	}
	reg.custom_Value = next_Val;
	sync_Item_UI_And_Recalculate(item_Key);
}

function close_Item_Value_Popover()
{
	if(item_Value_Popover_Element)
	{
		item_Value_Popover_Element.style.display = "none";
	}
	item_Value_Popover_Active_Key = null;
}

function open_Item_Value_Popover(trigger_Btn, item_Key)
{
	const reg = ITEMS_BY_ID.get(item_Key);
	if(!reg || !item_Value_Popover_Element)
	{
		return;
	}
	item_Value_Popover_Active_Key = item_Key;
	if(shared_Item_Tooltip_Element)
	{
		shared_Item_Tooltip_Element.style.display = "none";
	}
	const title_El = item_Value_Popover_Element.querySelector(".popover_Item_Title");
	const input_El = item_Value_Popover_Element.querySelector("#item_Value_Popover_Input");
	const wl_Btn = item_Value_Popover_Element.querySelector("#item_Value_Popover_Wishlist");
	title_El.textContent = reg.name + " (ML " + reg.ml + ")";
	input_El.value = reg.custom_Value || 0;
	if(wl_Btn && typeof is_Item_Wishlisted === "function")
	{
		wl_Btn.textContent = is_Item_Wishlisted(item_Key) ? "★ In Wishlist" : "☆ Wishlist";
	}
	item_Value_Popover_Element.style.display = "block";

	const btn_Rect = trigger_Btn.getBoundingClientRect();
	const pop_Rect = item_Value_Popover_Element.getBoundingClientRect();
	let left = btn_Rect.left;
	let top = btn_Rect.bottom + 4;
	if(left + pop_Rect.width > window.innerWidth - 10)
	{
		left = Math.max(8, window.innerWidth - pop_Rect.width - 10);
	}
	if(top + pop_Rect.height > window.innerHeight - 10)
	{
		top = Math.max(8, btn_Rect.top - pop_Rect.height - 4);
	}
	item_Value_Popover_Element.style.left = left + "px";
	item_Value_Popover_Element.style.top = top + "px";
	input_El.focus();
	input_El.select();
}

function init_Item_Value_Popover()
{
	if(item_Value_Popover_Element)
	{
		return;
	}
	item_Value_Popover_Element = document.createElement("div");
	item_Value_Popover_Element.id = "item_Value_Popover";
	item_Value_Popover_Element.style.display = "none";
	item_Value_Popover_Element.innerHTML = "<div class = \"popover_Item_Title\"></div>"
		+ "<div class = \"popover_Item_Hint\">Bonus weight scaled by drop chance (ignored once obtained).</div>"
		+ "<div class = \"popover_Controls\">"
		+ "<input type = \"number\" id = \"item_Value_Popover_Input\" step = \"1\" value = \"0\">"
		+ "<button type = \"button\" id = \"item_Value_Popover_Save\">Save</button>"
		+ "<button type = \"button\" id = \"item_Value_Popover_Clear\">Clear</button>"
		+ "<button type = \"button\" id = \"item_Value_Popover_Wishlist\" title = \"Pin/unpin item in Loot Wishlist & Expected Runs Planner\">☆ Wishlist</button>"
		+ "</div>";
	document.body.appendChild(item_Value_Popover_Element);

	const input_El = item_Value_Popover_Element.querySelector("#item_Value_Popover_Input");
	const save_Btn = item_Value_Popover_Element.querySelector("#item_Value_Popover_Save");
	const clear_Btn = item_Value_Popover_Element.querySelector("#item_Value_Popover_Clear");
	const wl_Btn = item_Value_Popover_Element.querySelector("#item_Value_Popover_Wishlist");

	if(wl_Btn)
	{
		wl_Btn.addEventListener("click", function()
		{
			if(item_Value_Popover_Active_Key && typeof toggle_Item_Wishlist === "function")
			{
				toggle_Item_Wishlist(item_Value_Popover_Active_Key);
				wl_Btn.textContent = is_Item_Wishlisted(item_Value_Popover_Active_Key) ? "★ In Wishlist" : "☆ Wishlist";
			}
		});
	}

	save_Btn.addEventListener("click", function()
	{
		if(item_Value_Popover_Active_Key)
		{
			set_Item_Custom_Value(item_Value_Popover_Active_Key, input_El.value);
		}
		close_Item_Value_Popover();
	});

	clear_Btn.addEventListener("click", function()
	{
		if(item_Value_Popover_Active_Key)
		{
			set_Item_Custom_Value(item_Value_Popover_Active_Key, 0);
		}
		close_Item_Value_Popover();
	});

	input_El.addEventListener("keydown", function(ev)
	{
		if(ev.key === "Enter")
		{
			ev.preventDefault();
			save_Btn.click();
		}
		else if(ev.key === "Escape")
		{
			ev.preventDefault();
			close_Item_Value_Popover();
		}
	});

	table_Body_Element.addEventListener("click", function(ev)
	{
		const btn = ev.target && ev.target.closest ? ev.target.closest(".item_Value_Btn") : null;
		if(!btn || !table_Body_Element.contains(btn))
		{
			return;
		}
		ev.stopPropagation();
		open_Item_Value_Popover(btn, btn.dataset.itemKey);
	});

	document.addEventListener("click", function(ev)
	{
		if(item_Value_Popover_Active_Key && item_Value_Popover_Element && !item_Value_Popover_Element.contains(ev.target))
		{
			close_Item_Value_Popover();
		}
	});
}


/* Floating Last Completed Quest Snapshot Strip, Editable Snapshots & Full Completion History Modal */
let last_Completed_Bar_Hidden = false;
let current_Selected_Snapshot_Index = 0;
let editing_Snapshot_Index = -1;

let sticky_Header_Offset_RAF_ID = 0;
function update_Sticky_Header_Offset()
{
	if(sticky_Header_Offset_RAF_ID) { return; }
	sticky_Header_Offset_RAF_ID = requestAnimationFrame(function()
	{
		sticky_Header_Offset_RAF_ID = 0;
		if(sticky_Top_Bars_Wrapper_Element)
		{
			const h = sticky_Top_Bars_Wrapper_Element.offsetHeight || 0;
			document.documentElement.style.setProperty("--sticky_Header_Offset", h + "px");
			return;
		}
		if(!last_Completed_Bar_Element || last_Completed_Bar_Element.style.display === "none")
		{
			document.documentElement.style.setProperty("--sticky_Header_Offset", "0px");
			return;
		}
		document.documentElement.style.setProperty("--sticky_Header_Offset", last_Completed_Bar_Element.offsetHeight + "px");
	});
}

function scroll_To_And_Highlight_Quest_Row(row_ID, adventure_Name)
{
	let idx = (row_ID && row_ID_To_Index_Map.has(row_ID)) ? row_ID_To_Index_Map.get(row_ID) : undefined;
	if(idx === undefined && adventure_Name && typeof resolve_Tracked_Adventure_Row_Index === "function")
	{
		idx = resolve_Tracked_Adventure_Row_Index(adventure_Name);
	}
	if(idx === undefined || !table_Row_Elements[idx])
	{
		return;
	}
	const tr = table_Row_Elements[idx];
	tr.scrollIntoView({ behavior: "smooth", block: "center" });
	tr.classList.remove("flash_Highlight_Row");
	void tr.offsetWidth;
	tr.classList.add("flash_Highlight_Row");
	setTimeout(function()
	{
		tr.classList.remove("flash_Highlight_Row");
	}, 2200);
}

function record_Quest_Completion_Snapshot(row_Index, duration_Min = null)
{
	const row = table_Body_Array[row_Index];
	if(!row)
	{
		return;
	}
	const now = new Date();
	const snap = {
		id: now.getTime() + "_" + Math.random().toString(36).slice(2, 6),
		ts_Ms: now.getTime(),
		date: now.toISOString().slice(0, 10),
		timestamp: now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
		row_ID: get_Row_ID(row),
		tier: row.adventure_Tier,
		level: row.level,
		name: row.adventure_Name,
		pack: row.adventure_Pack,
		difficulty: get_Effective_Difficulty_Label(row),
		total_Experience: row.total_Experience,
		reaper_Experience: row.reaper_Experience,
		available_Favor: row.available_Favor,
		average_Sentient_Experience: row.average_Sentient_Experience,
		average_Reaper_Fragments: row.average_Reaper_Fragments,
		total_Weight: row.total_Weight,
		total_Time: row.total_Time,
		total_Weight_Over_Time: row.total_Weight_Over_Time,
		completed_At_Level: get_Effective_Level(row),
		duration_Min: (duration_Min !== null && duration_Min !== undefined && Number.isFinite(Number(duration_Min))) ? Number(duration_Min) : null,
		notes: ""
	};
	recent_Completions.unshift(snap);
	if(recent_Completions.length > 1000)
	{
		recent_Completions.length = 1000;
	}
	last_Completed_Bar_Hidden = false;
	render_Last_Completed_Bar(0);
	const hist_Modal = document.getElementById("completion_History_Modal");
	if(hist_Modal && hist_Modal.style.display !== "none")
	{
		render_Completion_History_Table();
	}
	if(table_Body_Loaded === true)
	{
		set_Sentient_Experience(row_Index, false);
		set_Total_Weight(row_Index);
		set_Total_Weight_Over_Time(row_Index);
	}
}

function render_Last_Completed_Bar(selected_Index = 0)
{
	if(!last_Completed_Bar_Element || !recent_Completions_Dropdown_Element || !last_Completed_Summary_Element)
	{
		return;
	}
	const hist_Btn = document.getElementById("open_History_Modal_Btn");
	if(hist_Btn)
	{
		hist_Btn.textContent = "History (" + (Array.isArray(recent_Completions) ? recent_Completions.length : 0) + ")";
	}
	if(!Array.isArray(recent_Completions) || recent_Completions.length === 0 || last_Completed_Bar_Hidden)
	{
		last_Completed_Bar_Element.style.display = "none";
		update_Sticky_Header_Offset();
		return;
	}
	last_Completed_Bar_Element.style.display = "flex";

	const idx = Math.max(0, Math.min(Number(selected_Index) || 0, recent_Completions.length - 1));
	current_Selected_Snapshot_Index = idx;

	recent_Completions_Dropdown_Element.replaceChildren();
	const quick_Max = Math.min(recent_Completions.length, 30);
	for(let i = 0; i < quick_Max; i++)
	{
		const s = recent_Completions[i];
		const opt = document.createElement("option");
		opt.value = String(i);
		opt.textContent = "#" + (i + 1) + " [" + (s.timestamp || "-") + "] " + (s.difficulty ? (s.difficulty + " ") : "") + s.tier + " " + s.level + " " + s.name;
		recent_Completions_Dropdown_Element.appendChild(opt);
	}
	if(idx >= quick_Max)
	{
		const s = recent_Completions[idx];
		const opt = document.createElement("option");
		opt.value = String(idx);
		opt.textContent = "#" + (idx + 1) + " [" + (s.date || "") + " " + (s.timestamp || "-") + "] " + s.tier + " " + s.level + " " + s.name;
		recent_Completions_Dropdown_Element.appendChild(opt);
	}
	recent_Completions_Dropdown_Element.value = String(idx);

	const snap = recent_Completions[idx];
	const pills = [
		"<span class = \"lc_Pill lc_Pill_Title\">" + escape_HTML_Attribute(snap.tier + " L" + snap.level + " — " + snap.name) + "</span>"
	];
	if(snap.difficulty)
	{
		pills.push("<span class = \"lc_Pill lc_Pill_Diff\">" + escape_HTML_Attribute(snap.difficulty) + "</span>");
	}
	pills.push(
		"<span class = \"lc_Pill\">Total Experience: <strong>" + Number(snap.total_Experience || 0).toLocaleString() + "</strong></span>",
		"<span class = \"lc_Pill\">Reaper Exp: <strong>" + Number(snap.reaper_Experience || 0).toLocaleString() + "</strong></span>",
		"<span class = \"lc_Pill\">Favor: <strong>" + Number(snap.available_Favor || 0) + "</strong></span>",
		"<span class = \"lc_Pill\">Sentient Exp: <strong>" + Number(snap.average_Sentient_Experience || 0) + "</strong></span>",
		"<span class = \"lc_Pill\">Reaper Fragments: <strong>" + Number(snap.average_Reaper_Fragments || 0) + "</strong></span>",
		"<span class = \"lc_Pill\">Weight: <strong>" + Number(snap.total_Weight || 0) + "</strong></span>",
		"<span class = \"lc_Pill\">Est Time: <strong>" + Number(snap.total_Time || 0) + "m</strong></span>",
		"<span class = \"lc_Pill\">W/T: <strong>" + Number(snap.total_Weight_Over_Time || 0) + "</strong></span>",
		"<span class = \"lc_Pill\">Char Lvl: <strong>" + Number(snap.completed_At_Level || 1) + "</strong></span>"
	);
	if(snap.duration_Min !== null && snap.duration_Min !== undefined && snap.duration_Min !== "")
	{
		pills.push("<span class = \"lc_Pill lc_Pill_Duration\">Actual: <strong>" + Number(snap.duration_Min).toFixed(2) + "m</strong></span>");
	}
	if(snap.notes)
	{
		pills.push("<span class = \"lc_Pill\" title = \"" + escape_HTML_Attribute(snap.notes) + "\">Note: " + escape_HTML_Attribute(snap.notes.length > 28 ? (snap.notes.slice(0, 28) + "…") : snap.notes) + "</span>");
	}
	last_Completed_Summary_Element.innerHTML = pills.join("");
	update_Sticky_Header_Offset();
}

function on_Recent_Completion_Selected()
{
	if(!recent_Completions_Dropdown_Element)
	{
		return;
	}
	render_Last_Completed_Bar(Number(recent_Completions_Dropdown_Element.value || 0));
}

function show_Last_Completed_Bar()
{
	last_Completed_Bar_Hidden = false;
	render_Last_Completed_Bar(current_Selected_Snapshot_Index);
}

function hide_Last_Completed_Bar()
{
	last_Completed_Bar_Hidden = true;
	render_Last_Completed_Bar(0);
}

function clear_Recent_Completions()
{
	if(recent_Completions.length > 0 && !window.confirm("Clear all " + recent_Completions.length + " recorded completion history entries?"))
	{
		return;
	}
	recent_Completions = [];
	render_Last_Completed_Bar(0);
	const hist_Modal = document.getElementById("completion_History_Modal");
	if(hist_Modal && hist_Modal.style.display !== "none")
	{
		render_Completion_History_Table();
	}
	set_Total_Sentient_Experience_For_All_Rows();
	mark_State_Dirty();
}

function open_Edit_Snapshot_Modal(snap_Index = -1)
{
	const idx = snap_Index >= 0 ? snap_Index : current_Selected_Snapshot_Index;
	const snap = recent_Completions[idx];
	const modal = ensure_Modal_Mounted("edit_Snapshot_Modal");
	if(!snap || !modal)
	{
		return;
	}
	editing_Snapshot_Index = idx;
	document.getElementById("es_Name").value = snap.name || "";
	document.getElementById("es_Tier").value = snap.tier || "Heroic";
	document.getElementById("es_Level").value = snap.level || 1;
	document.getElementById("es_Difficulty").value = snap.difficulty || "R1";
	document.getElementById("es_Char_Level").value = snap.completed_At_Level || 1;
	document.getElementById("es_Date").value = snap.date || "";
	document.getElementById("es_Time_Stamp").value = snap.timestamp || "";
	document.getElementById("es_Total_XP").value = snap.total_Experience || 0;
	document.getElementById("es_Reaper_XP").value = snap.reaper_Experience || 0;
	document.getElementById("es_Favor").value = snap.available_Favor || 0;
	document.getElementById("es_Sentient").value = snap.average_Sentient_Experience || 0;
	document.getElementById("es_Frags").value = snap.average_Reaper_Fragments || 0;
	document.getElementById("es_Weight").value = snap.total_Weight || 0;
	document.getElementById("es_Est_Time").value = snap.total_Time || 0;
	document.getElementById("es_Actual_Time").value = (snap.duration_Min !== null && snap.duration_Min !== undefined) ? snap.duration_Min : "";
	document.getElementById("es_Notes").value = snap.notes || "";
	modal.style.display = "flex";
}

function close_Edit_Snapshot_Modal()
{
	const modal = document.getElementById("edit_Snapshot_Modal");
	if(modal) { modal.style.display = "none"; }
	editing_Snapshot_Index = -1;
}

function save_Edit_Snapshot_Form()
{
	const snap = recent_Completions[editing_Snapshot_Index];
	if(!snap)
	{
		close_Edit_Snapshot_Modal();
		return;
	}
	snap.name = document.getElementById("es_Name").value.trim() || snap.name;
	snap.tier = document.getElementById("es_Tier").value;
	snap.level = Math.max(1, Number(document.getElementById("es_Level").value || 1));
	snap.difficulty = document.getElementById("es_Difficulty").value.trim();
	snap.completed_At_Level = Math.max(1, Number(document.getElementById("es_Char_Level").value || 1));
	snap.date = document.getElementById("es_Date").value.trim();
	snap.timestamp = document.getElementById("es_Time_Stamp").value.trim();
	const reparsed_Ms = Date.parse(snap.date + "T" + (snap.timestamp && snap.timestamp.length >= 4 ? snap.timestamp : "00:00") + ":00");
	if(Number.isFinite(reparsed_Ms)) { snap.ts_Ms = reparsed_Ms; }
	snap.total_Experience = Number(document.getElementById("es_Total_XP").value || 0);
	snap.reaper_Experience = Number(document.getElementById("es_Reaper_XP").value || 0);
	snap.available_Favor = Number(document.getElementById("es_Favor").value || 0);
	snap.average_Sentient_Experience = Number(document.getElementById("es_Sentient").value || 0);
	snap.average_Reaper_Fragments = Number(document.getElementById("es_Frags").value || 0);
	snap.total_Weight = Number(document.getElementById("es_Weight").value || 0);
	snap.total_Time = Math.max(0.001, Number(document.getElementById("es_Est_Time").value || 0.001));
	const raw_Act = document.getElementById("es_Actual_Time").value.trim();
	snap.duration_Min = raw_Act === "" ? null : Number(raw_Act);
	const eff_Time_For_WT = (snap.duration_Min !== null && snap.duration_Min > 0) ? snap.duration_Min : snap.total_Time;
	snap.total_Weight_Over_Time = Number((snap.total_Weight / eff_Time_For_WT).toFixed(3));
	snap.notes = document.getElementById("es_Notes").value.trim();

	const saved_Idx = editing_Snapshot_Index;
	close_Edit_Snapshot_Modal();
	render_Last_Completed_Bar(saved_Idx);
	const hist_Modal = document.getElementById("completion_History_Modal");
	if(hist_Modal && hist_Modal.style.display !== "none")
	{
		render_Completion_History_Table();
	}
	const r_Idx = adventure_Name_To_Table_Index_Map.get(snap.tier + " " + snap.name);
	if(r_Idx !== undefined)
	{
		set_Sentient_Experience(r_Idx, false);
		set_Total_Weight(r_Idx);
		set_Total_Weight_Over_Time(r_Idx);
	}
	mark_State_Dirty();
}

function delete_Completion_Snapshot(snap_Index)
{
	const idx = snap_Index >= 0 ? snap_Index : editing_Snapshot_Index;
	if(idx < 0 || idx >= recent_Completions.length)
	{
		return;
	}
	const snap = recent_Completions[idx];
	if(!window.confirm("Delete history entry \"" + snap.tier + " L" + snap.level + " " + snap.name + "\"?"))
	{
		return;
	}
	recent_Completions.splice(idx, 1);
	if(editing_Snapshot_Index === idx) { close_Edit_Snapshot_Modal(); }
	render_Last_Completed_Bar(Math.min(current_Selected_Snapshot_Index, Math.max(0, recent_Completions.length - 1)));
	const hist_Modal = document.getElementById("completion_History_Modal");
	if(hist_Modal && hist_Modal.style.display !== "none")
	{
		render_Completion_History_Table();
	}
	const r_Idx = adventure_Name_To_Table_Index_Map.get(snap.tier + " " + snap.name);
	if(r_Idx !== undefined)
	{
		set_Sentient_Experience(r_Idx, false);
		set_Total_Weight(r_Idx);
		set_Total_Weight_Over_Time(r_Idx);
	}
	mark_State_Dirty();
}

function open_Completion_History_Modal()
{
	const modal = ensure_Modal_Mounted("completion_History_Modal");
	if(!modal) { return; }
	modal.style.display = "flex";
	render_Completion_History_Table();
}

function close_Completion_History_Modal()
{
	const modal = document.getElementById("completion_History_Modal");
	if(modal) { modal.style.display = "none"; }
}

function render_Completion_History_Table()
{
	const tbody = document.getElementById("history_Table_Body");
	const summary_El = document.getElementById("history_Summary_Bar");
	if(!tbody) { return; }
	const search = (document.getElementById("history_Search_Input")?.value || "").trim().toLowerCase();
	const tier_F = document.getElementById("history_Tier_Filter")?.value || "ALL";

	let tot_XP = 0, tot_RXP = 0, tot_Fav = 0, tot_SXP = 0, tot_Frags = 0, tot_Wt = 0, tot_Time = 0, matched = 0;
	const rows_HTML = [];
	for(let i = 0; i < recent_Completions.length; i++)
	{
		const s = recent_Completions[i];
		if(tier_F !== "ALL" && s.tier !== tier_F) { continue; }
		if(search)
		{
			const hay = ((s.name || "") + " " + (s.difficulty || "") + " " + (s.pack || "") + " " + (s.date || "") + " " + (s.notes || "")).toLowerCase();
			if(!hay.includes(search)) { continue; }
		}
		matched++;
		const t_Used = (s.duration_Min !== null && s.duration_Min !== undefined && s.duration_Min > 0) ? Number(s.duration_Min) : Number(s.total_Time || 0);
		tot_XP += Number(s.total_Experience || 0);
		tot_RXP += Number(s.reaper_Experience || 0);
		tot_Fav += Number(s.available_Favor || 0);
		tot_SXP += Number(s.average_Sentient_Experience || 0);
		tot_Frags += Number(s.average_Reaper_Fragments || 0);
		tot_Wt += Number(s.total_Weight || 0);
		tot_Time += t_Used;

		const when_Text = ((s.date ? (s.date + " ") : "") + (s.timestamp || "")).trim();
		const time_Text = (s.duration_Min !== null && s.duration_Min !== undefined)
			? (Number(s.duration_Min).toFixed(2) + "m (act)")
			: (Number(s.total_Time || 0) + "m");
		rows_HTML.push(
			"<tr>"
			+ "<td>" + (i + 1) + "</td>"
			+ "<td>" + escape_HTML_Attribute(when_Text) + "</td>"
			+ "<td class = \"hist_Name_Cell\" title = \"" + escape_HTML_Attribute(s.notes || "") + "\">" + escape_HTML_Attribute(s.tier + " L" + s.level + " " + s.name) + (s.notes ? (" <span class = \"hist_Note_Hint\">[" + escape_HTML_Attribute(s.notes) + "]</span>") : "") + "</td>"
			+ "<td>" + escape_HTML_Attribute(s.difficulty || "-") + "</td>"
			+ "<td>" + Number(s.completed_At_Level || 1) + "</td>"
			+ "<td>" + Number(s.total_Experience || 0).toLocaleString() + "</td>"
			+ "<td>" + Number(s.reaper_Experience || 0).toLocaleString() + "</td>"
			+ "<td>" + Number(s.available_Favor || 0) + "</td>"
			+ "<td>" + Number(s.average_Sentient_Experience || 0) + "</td>"
			+ "<td>" + Number(s.average_Reaper_Fragments || 0) + "</td>"
			+ "<td>" + escape_HTML_Attribute(time_Text) + "</td>"
			+ "<td>" + Number(s.total_Weight_Over_Time || 0) + "</td>"
			+ "<td class = \"hist_Actions_Cell\"><button type = \"button\" class = \"inline_Small_Button\" onclick = \"render_Last_Completed_Bar(" + i + "); open_Edit_Snapshot_Modal(" + i + ")\">Edit</button><button type = \"button\" class = \"inline_Small_Button\" onclick = \"delete_Completion_Snapshot(" + i + ")\">✕</button></td>"
			+ "</tr>"
		);
	}
	if(rows_HTML.length === 0)
	{
		tbody.innerHTML = "<tr><td colspan = \"13\" style = \"padding: 12px; text-align: center;\">No matching completion history entries.</td></tr>";
	}
	else
	{
		tbody.innerHTML = rows_HTML.join("");
	}
	if(summary_El)
	{
		const avg_WT = tot_Time > 0 ? (tot_Wt / tot_Time).toFixed(2) : "-";
		summary_El.innerHTML =
			"<span class = \"fs_Pill fs_Pill_Count\">Entries: <strong>" + matched + "</strong> / " + recent_Completions.length + "</span>"
			+ "<span class = \"fs_Pill\">Total Experience: <strong>" + Math.round(tot_XP).toLocaleString() + "</strong></span>"
			+ "<span class = \"fs_Pill\">Reaper Exp: <strong>" + Math.round(tot_RXP).toLocaleString() + "</strong></span>"
			+ "<span class = \"fs_Pill\">Favor: <strong>" + Math.round(tot_Fav).toLocaleString() + "</strong></span>"
			+ "<span class = \"fs_Pill\">Sentient Exp: <strong>" + Math.round(tot_SXP).toLocaleString() + "</strong></span>"
			+ "<span class = \"fs_Pill\">Reaper Fragments: <strong>" + tot_Frags.toFixed(2) + "</strong></span>"
			+ "<span class = \"fs_Pill\">Time: <strong>" + format_Duration_Hours_Minutes(tot_Time) + "</strong></span>"
			+ "<span class = \"fs_Pill fs_Pill_WT\">Avg W/T: <strong>" + avg_WT + "</strong></span>";
	}
}

function export_Completion_History_CSV()
{
	if(recent_Completions.length === 0)
	{
		window.alert("No completion history to export.");
		return;
	}
	const esc = v => "\"" + String(v ?? "").replace(/"/g, "\"\"") + "\"";
	const header = ["Date","Time","Tier","Level","Adventure Name","Difficulty","Char Level","Total Experience","Reaper Exp","Favor","Sentient Exp","Reaper Fragments","Weight","Est Time (m)","Actual Time (m)","Weight/Time","Notes"];
	const lines = [header.join(",")];
	for(let i = 0; i < recent_Completions.length; i++)
	{
		const s = recent_Completions[i];
		lines.push([
			esc(s.date || ""), esc(s.timestamp || ""), esc(s.tier), s.level, esc(s.name),
			esc(s.difficulty || ""), s.completed_At_Level, s.total_Experience, s.reaper_Experience,
			s.available_Favor, s.average_Sentient_Experience, s.average_Reaper_Fragments,
			s.total_Weight, s.total_Time, s.duration_Min ?? "", s.total_Weight_Over_Time, esc(s.notes || "")
		].join(","));
	}
	const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
	const a = document.createElement("a");
	a.download = "ddo_completion_history.csv";
	a.href = window.URL.createObjectURL(blob);
	a.click();
	setTimeout(() => window.URL.revokeObjectURL(a.href), 1500);
}


/* Per-Row Difficulty & Completed-Tiers Popover, Single-Row Reset, and Custom Entry Modal */
let row_Difficulty_Popover_Element = null;
let row_Difficulty_Popover_Active_Index = -1;
let row_Difficulty_Popover_Initial_Done = [];
let editing_Custom_Row_Index = -1;

function update_Difficulty_Popover_Buttons()
{
	if(!row_Difficulty_Popover_Element || row_Difficulty_Popover_Active_Index < 0)
	{
		return;
	}
	const row = table_Body_Array[row_Difficulty_Popover_Active_Index];
	if(!row) { return; }
	const cbs = row_Difficulty_Popover_Element.querySelectorAll(".rd_Done_Checkbox");
	const checked = [];
	for(let i = 0; i < cbs.length; i++)
	{
		if(cbs[i].checked) { checked.push(cbs[i].value); }
	}
	const prog_Order = ["Casual", "Normal", "Hard", "Elite", "Reaper"];
	const newly_Checked = prog_Order.filter(d => checked.includes(d) && !row_Difficulty_Popover_Initial_Done.includes(d));
	const ticks_Changed = (checked.length !== row_Difficulty_Popover_Initial_Done.length)
		|| checked.some(d => !row_Difficulty_Popover_Initial_Done.includes(d));

	const log_Btn = row_Difficulty_Popover_Element.querySelector("#row_Log_Run_Btn");
	const save_Ticks_Btn = row_Difficulty_Popover_Element.querySelector("#row_Apply_Ticks_Btn");
	if(log_Btn)
	{
		if(newly_Checked.length > 0)
		{
			const short_Tags = newly_Checked.map(d => d === "Reaper" ? ("R" + get_Preferred_Reaper_Level(row)) : d[0]);
			log_Btn.textContent = "+ Log " + newly_Checked.length + " Run" + (newly_Checked.length > 1 ? "s" : "") + " (" + short_Tags.join(", ") + ")";
		}
		else
		{
			log_Btn.textContent = "+ Log Run (" + get_Effective_Difficulty_Label(row) + ")";
		}
	}
	if(save_Ticks_Btn)
	{
		save_Ticks_Btn.style.display = ticks_Changed ? "inline-block" : "none";
	}
}

function close_Row_Difficulty_Popover()
{
	if(row_Difficulty_Popover_Element)
	{
		row_Difficulty_Popover_Element.style.display = "none";
	}
	row_Difficulty_Popover_Active_Index = -1;
}

function open_Row_Difficulty_Popover(trigger_Btn, row_Index)
{
	const row = table_Body_Array[row_Index];
	if(!row || !row_Difficulty_Popover_Element)
	{
		return;
	}
	row_Difficulty_Popover_Active_Index = row_Index;
	const title_El = row_Difficulty_Popover_Element.querySelector(".popover_Item_Title");
	const quest_Panel = row_Difficulty_Popover_Element.querySelector("#rd_Quest_Panel");
	const chal_Panel = row_Difficulty_Popover_Element.querySelector("#rd_Challenge_Panel");
	title_El.textContent = row.adventure_Tier + " L" + row.level + " " + row.adventure_Name;

	if(is_Challenge_Like_Row(row))
	{
		quest_Panel.style.display = "none";
		chal_Panel.style.display = "block";
		const bounds = get_Challenge_Level_Bounds(row);
		const chal_Inp = row_Difficulty_Popover_Element.querySelector("#row_Challenge_Level_Input");
		const star_Row = row_Difficulty_Popover_Element.querySelector("#rd_Challenge_Stars_Row");
		const star_Sel = row_Difficulty_Popover_Element.querySelector("#row_Challenge_Stars_Select");
		chal_Inp.min = "0";
		chal_Inp.max = String(bounds.max);
		chal_Inp.value = String(Number(row.challenge_Level_Override || 0));
		const eff_Lvl = get_Effective_Challenge_Level(row);
		const at_Max = eff_Lvl >= bounds.max;
		const offset = get_Default_Challenge_Level_Offset();
		const offset_Txt = (offset >= 0 ? ("+" + offset) : String(offset));
		row_Difficulty_Popover_Element.querySelector("#rd_Challenge_Hint").textContent = "Range L" + bounds.min + "–L" + bounds.max + " · Active: L" + eff_Lvl + " (0 = Char " + offset_Txt + ", max L" + bounds.max + ")" + (row.adventure_Type === "Challenge" ? (at_Max ? " · 6th star active" : " · 6th star missed") : "");
		if(star_Row && star_Sel)
		{
			if(row.adventure_Type === "Challenge" && Array.isArray(row.optional_Objectives) && row.optional_Objectives.length > 0)
			{
				star_Row.style.display = "flex";
				const opt6 = star_Sel.querySelector("option[value='6']");
				if(opt6) { opt6.disabled = !at_Max; }
				star_Sel.value = String(get_Challenge_Effective_Star_Count(row));
			}
			else
			{
				star_Row.style.display = "none";
			}
		}
	}
	else
	{
		quest_Panel.style.display = "block";
		chal_Panel.style.display = "none";
		row_Difficulty_Popover_Element.querySelector("#row_Difficulty_Popover_Select").value = row.difficulty_Override || "Global";
		row_Difficulty_Popover_Element.querySelector("#row_Reaper_Level_Override_Input").value = String(Number(row.reaper_Level_Override || 0));
		const done = get_Completed_Difficulties_For_Row(row);
		row_Difficulty_Popover_Initial_Done = done.slice();
		const cbs = row_Difficulty_Popover_Element.querySelectorAll(".rd_Done_Checkbox");
		for(let i = 0; i < cbs.length; i++)
		{
			cbs[i].checked = done.includes(cbs[i].value);
			cbs[i].disabled = (cbs[i].value === "Reaper" && row.adventure_Type === "Reaper Unavailable");
		}
		update_Difficulty_Popover_Buttons();
	}

	row_Difficulty_Popover_Element.style.display = "block";
	const rect = trigger_Btn.getBoundingClientRect();
	const pop_Rect = row_Difficulty_Popover_Element.getBoundingClientRect();
	let left = rect.left;
	let top = rect.bottom + 4;
	if(left + pop_Rect.width > window.innerWidth - 10)
	{
		left = Math.max(8, window.innerWidth - pop_Rect.width - 10);
	}
	if(top + pop_Rect.height > window.innerHeight - 10)
	{
		top = Math.max(8, rect.top - pop_Rect.height - 4);
	}
	row_Difficulty_Popover_Element.style.left = left + "px";
	row_Difficulty_Popover_Element.style.top = top + "px";
}

function set_Row_Difficulty_Override(row_Index, new_Diff)
{
	const row = table_Body_Array[row_Index];
	if(!row)
	{
		return;
	}
	const prev_Diff = row.difficulty_Override || "Global";
	const next_Diff = (new_Diff && new_Diff !== "Global") ? new_Diff : "Global";
	if(prev_Diff !== next_Diff && typeof push_Undo_Action === "function")
	{
		push_Undo_Action("Difficulty override on " + row.adventure_Name, function()
		{
			row.difficulty_Override = prev_Diff;
			apply_Difficulty_To_Row(row_Index, false);
			refresh_Row_Action_Buttons(row_Index);
			filter_Table_Rows();
		});
	}
	row.difficulty_Override = next_Diff;
	apply_Difficulty_To_Row(row_Index, true);
	refresh_Row_Action_Buttons(row_Index);
	filter_Table_Rows();
	mark_State_Dirty();
}

function reset_Single_Row_To_Defaults(row_Index)
{
	const row = table_Body_Array[row_Index];
	if(!row)
	{
		return;
	}
	const base = BASE_ROWS_BY_ID.get(get_Row_ID(row));
	if(!base)
	{
		return;
	}
	if(!window.confirm("Reset \"" + row.adventure_Tier + " " + row.adventure_Name + "\" back to its default values?"))
	{
		return;
	}
	const row_ID = get_Row_ID(row);
	const prev_Snap = {
		completed: row.completed,
		completed_Difficulties: (row.completed_Difficulties || []).slice(),
		experience_Modifiers: (row.experience_Modifiers || []).slice(),
		optional_Included: (row.optional_Objectives || []).map(o => Boolean(o.included)),
		base_Time: Object.assign({}, row.base_Time || {}),
		travel_Time: Object.assign({}, row.travel_Time || {}),
		hub_Door_Time: row.hub_Door_Time,
		travel_Measured_From: row.travel_Measured_From,
		collectables: row.collectables,
		collectables_Typical: row.collectables_Typical ?? null,
		collectables_Manual: Boolean(row.collectables_Manual),
		custom_Weight: row.custom_Weight,
		notes: row.notes,
		quest_Tags: Array.isArray(row.quest_Tags) ? row.quest_Tags.slice() : [],
		combat_Difficulty_Override: Number(row.combat_Difficulty_Override || 0),
		damage_Reduction_Information: row.damage_Reduction_Information,
		difficulty_Override: row.difficulty_Override,
		reaper_Level_Override: row.reaper_Level_Override,
		challenge_Level_Override: row.challenge_Level_Override,
		monster_Kills: Object.assign({}, row.monster_Kills || {}),
		monster_Kills_Max: Object.assign({}, row.monster_Kills_Max || {}),
		monster_Kills_Confirmed: Object.assign({}, row.monster_Kills_Confirmed || {}),
		monster_Kills_Manual: Boolean(row.monster_Kills_Manual)
	};
	if(typeof push_Undo_Action === "function")
	{
		push_Undo_Action("Reset row " + row.adventure_Name, function()
		{
			const cur_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(row_ID) : row_Index;
			if(cur_Idx === -1) { return; }
			const r = table_Body_Array[cur_Idx];
			r.completed = prev_Snap.completed;
			r.completed_Difficulties = prev_Snap.completed_Difficulties.slice();
			r.experience_Modifiers = prev_Snap.experience_Modifiers.slice();
			for(let j = 0; j < (r.optional_Objectives || []).length; j++)
			{
				r.optional_Objectives[j].included = Boolean(prev_Snap.optional_Included[j]);
			}
			r.base_Time = Object.assign({}, prev_Snap.base_Time);
			r.travel_Time = Object.assign({}, prev_Snap.travel_Time);
			if(prev_Snap.hub_Door_Time === undefined) { delete r.hub_Door_Time; } else { r.hub_Door_Time = prev_Snap.hub_Door_Time; }
			if(prev_Snap.travel_Measured_From === undefined) { delete r.travel_Measured_From; } else { r.travel_Measured_From = prev_Snap.travel_Measured_From; }
			r.collectables = prev_Snap.collectables;
			r.collectables_Typical = prev_Snap.collectables_Typical;
			r.collectables_Manual = prev_Snap.collectables_Manual;
			r.custom_Weight = prev_Snap.custom_Weight;
			r.notes = prev_Snap.notes;
			r.quest_Tags = prev_Snap.quest_Tags.slice();
			if(prev_Snap.combat_Difficulty_Override >= 1 && prev_Snap.combat_Difficulty_Override <= 5) { r.combat_Difficulty_Override = prev_Snap.combat_Difficulty_Override; }
			else { delete r.combat_Difficulty_Override; }
			r.damage_Reduction_Information = prev_Snap.damage_Reduction_Information;
			r.difficulty_Override = prev_Snap.difficulty_Override;
			r.reaper_Level_Override = prev_Snap.reaper_Level_Override;
			r.challenge_Level_Override = prev_Snap.challenge_Level_Override;
			r.monster_Kills = Object.assign({}, prev_Snap.monster_Kills);
			r.monster_Kills_Max = Object.assign({}, prev_Snap.monster_Kills_Max);
			r.monster_Kills_Confirmed = Object.assign({}, prev_Snap.monster_Kills_Confirmed || {});
			r.monster_Kills_Manual = prev_Snap.monster_Kills_Manual;
			const old_El = table_Row_Elements[cur_Idx];
			table_Body_Loaded = false;
			const restored_Tr = create_Table_Row_Element(r, cur_Idx);
			table_Body_Loaded = true;
			if(old_El && old_El.parentNode) { old_El.parentNode.replaceChild(restored_Tr, old_El); }
			const avail = r.available_Adventure_Tiers.split(", ");
			for(let i = 0; i < avail.length; i++)
			{
				const idx = adventure_Name_To_Table_Index_Map.get(avail[i] + " " + r.adventure_Name);
				if(idx !== undefined)
				{
					set_Available_Favor(idx);
					set_Total_Weight(idx);
					set_Total_Weight_Over_Time(idx);
				}
			}
			filter_Table_Rows();
		});
	}
	row.completed = base.completed;
	row.completed_Difficulties = (base.completed_Difficulties || []).slice();
	row.experience_Modifiers = base.experience_Modifiers.slice();
	for(let j = 0; j < row.optional_Objectives.length; j++)
	{
		const idx = base.optional_Titles.indexOf(row.optional_Objectives[j].title);
		row.optional_Objectives[j].included = idx !== -1 ? base.optional_Included[idx] : false;
	}
	row.base_Time = Object.assign({}, base.base_Time);
	row.travel_Time = Object.assign({}, base.travel_Time);
	delete row.hub_Door_Time;
	delete row.travel_Measured_From;
	for(let p = 0; p < timing_Profile_Names.length; p++)
	{
		const pn = timing_Profile_Names[p];
		if(row.base_Time[pn] === undefined) { row.base_Time[pn] = base.base_Time.Default ?? 0; }
		if(row.travel_Time[pn] === undefined) { row.travel_Time[pn] = base.travel_Time.Default ?? 0; }
	}
	row.collectables = base.collectables;
	row.collectables_Typical = base.collectables_Typical ?? null;
	row.collectables_Manual = Boolean(base.collectables_Manual);
	row.custom_Weight = base.custom_Weight;
	row.notes = base.notes;
	row.quest_Tags = Array.isArray(base.quest_Tags) ? base.quest_Tags.slice() : [];
	delete row.combat_Difficulty_Override;
	row.damage_Reduction_Information = base.damage_Reduction_Information;
	row.difficulty_Override = base.difficulty_Override || "Global";
	row.reaper_Level_Override = Number(base.reaper_Level_Override || 0);
	row.challenge_Level_Override = Number(base.challenge_Level_Override || 0);
	row.monster_Kills = Object.assign({}, base.monster_Kills || {});
	row.monster_Kills_Max = Object.assign({}, base.monster_Kills_Max || {});
	row.monster_Kills_Confirmed = Object.assign({}, base.monster_Kills_Confirmed || {});
	row.monster_Kills_Manual = Boolean(base.monster_Kills_Manual);

	const old_Tr = table_Row_Elements[row_Index];
	table_Body_Loaded = false;
	const new_Tr = create_Table_Row_Element(row, row_Index);
	table_Body_Loaded = true;
	if(old_Tr && old_Tr.parentNode)
	{
		old_Tr.parentNode.replaceChild(new_Tr, old_Tr);
	}
	let available_Difficulties = row.available_Adventure_Tiers.split(", ");
	for(let i = 0; i < available_Difficulties.length; i++)
	{
		let idx = adventure_Name_To_Table_Index_Map.get(available_Difficulties[i] + " " + row.adventure_Name);
		if(idx !== undefined)
		{
			set_Available_Favor(idx);
			set_Total_Weight(idx);
			set_Total_Weight_Over_Time(idx);
		}
	}
	filter_Table_Rows();
	mark_State_Dirty();
}

function init_Row_Action_Controls()
{
	if(!row_Difficulty_Popover_Element)
	{
		row_Difficulty_Popover_Element = document.createElement("div");
		row_Difficulty_Popover_Element.id = "row_Difficulty_Popover";
		row_Difficulty_Popover_Element.style.display = "none";
		row_Difficulty_Popover_Element.innerHTML = "<div class = \"popover_Item_Title\"></div>"
			+ "<div id = \"rd_Quest_Panel\">"
			+ "<div class = \"popover_Item_Hint\">Per-quest difficulty override:</div>"
			+ "<div class = \"popover_Controls\">"
			+ "<select id = \"row_Difficulty_Popover_Select\">"
			+ "<option value = \"Global\">Use Global Rule</option>"
			+ "<option value = \"Reaper\">Reaper</option>"
			+ "<option value = \"Elite\">Elite</option>"
			+ "<option value = \"Hard\">Hard</option>"
			+ "<option value = \"Normal\">Normal</option>"
			+ "<option value = \"Casual\">Casual</option>"
			+ "</select>"
			+ "</div>"
			+ "<div class = \"rd_Row_Line\"><span>Reaper Skulls (0 = Global):</span><input type = \"number\" id = \"row_Reaper_Level_Override_Input\" min = \"0\" max = \"10\" step = \"1\" value = \"0\"></div>"
			+ "<div class = \"popover_Item_Hint\" style = \"margin-top:6px;\">Completed difficulties this life:</div>"
			+ "<div class = \"rd_Done_Grid\">"
			+ "<label><input type = \"checkbox\" class = \"rd_Done_Checkbox\" value = \"Reaper\"> R</label>"
			+ "<label><input type = \"checkbox\" class = \"rd_Done_Checkbox\" value = \"Elite\"> E</label>"
			+ "<label><input type = \"checkbox\" class = \"rd_Done_Checkbox\" value = \"Hard\"> H</label>"
			+ "<label><input type = \"checkbox\" class = \"rd_Done_Checkbox\" value = \"Normal\"> N</label>"
			+ "<label><input type = \"checkbox\" class = \"rd_Done_Checkbox\" value = \"Casual\"> C</label>"
			+ "</div>"
			+ "<div class = \"rd_Footer_Actions\"><button type = \"button\" id = \"row_Log_Run_Btn\" class = \"inline_Small_Button primary_Action_Btn\">+ Log Run</button><button type = \"button\" id = \"row_Apply_Ticks_Btn\" class = \"inline_Small_Button\" style = \"display:none;\" title = \"Save checked/unchecked difficulties without logging new history runs\">Ticks Only</button><button type = \"button\" id = \"row_Report_Issue_Btn\" class = \"inline_Small_Button\" title = \"Report incorrect XP, drop rate, or time on GitHub\">⚑ Report</button><button type = \"button\" id = \"row_Difficulty_Popover_Close\" class = \"inline_Small_Button\">Close</button></div>"
			+ "</div>"
			+ "<div id = \"rd_Challenge_Panel\" style = \"display:none;\">"
			+ "<div id = \"rd_Challenge_Hint\" class = \"popover_Item_Hint\"></div>"
			+ "<div class = \"popover_Controls\"><span>Challenge Lvl:</span><input type = \"number\" id = \"row_Challenge_Level_Input\" min = \"0\" max = \"41\" step = \"1\" value = \"0\"><button type = \"button\" id = \"row_Chal_Close_Btn\" class = \"inline_Small_Button\">Close</button></div>"
			+ "<div id = \"rd_Challenge_Stars_Row\" class = \"rd_Row_Line\" style = \"margin-top:6px;\"><span>Target Stars:</span><select id = \"row_Challenge_Stars_Select\">"
			+ "<option value = \"6\">6★ (All + Max Lvl)</option>"
			+ "<option value = \"5\">5★ (All Objectives)</option>"
			+ "<option value = \"4\">4★</option>"
			+ "<option value = \"3\">3★</option>"
			+ "<option value = \"2\">2★</option>"
			+ "<option value = \"1\">1★ (Primary Only)</option>"
			+ "<option value = \"0\">0★ (Repeat Run)</option>"
			+ "</select></div>"
			+ "</div>";
		document.body.appendChild(row_Difficulty_Popover_Element);

		const sel_El = row_Difficulty_Popover_Element.querySelector("#row_Difficulty_Popover_Select");
		const rl_Inp = row_Difficulty_Popover_Element.querySelector("#row_Reaper_Level_Override_Input");
		const chal_Inp = row_Difficulty_Popover_Element.querySelector("#row_Challenge_Level_Input");
		const chal_Stars_Sel = row_Difficulty_Popover_Element.querySelector("#row_Challenge_Stars_Select");
		const log_Btn = row_Difficulty_Popover_Element.querySelector("#row_Log_Run_Btn");
		const apply_Ticks_Btn = row_Difficulty_Popover_Element.querySelector("#row_Apply_Ticks_Btn");
		const report_Btn = row_Difficulty_Popover_Element.querySelector("#row_Report_Issue_Btn");
		const close_Btn = row_Difficulty_Popover_Element.querySelector("#row_Difficulty_Popover_Close");
		const chal_Close = row_Difficulty_Popover_Element.querySelector("#row_Chal_Close_Btn");

		if(report_Btn)
		{
			report_Btn.addEventListener("click", function()
			{
				if(typeof open_Report_Data_Issue_For_Row === "function")
				{
					open_Report_Data_Issue_For_Row(row_Difficulty_Popover_Active_Index);
				}
			});
		}

		sel_El.addEventListener("change", function()
		{
			if(row_Difficulty_Popover_Active_Index >= 0)
			{
				set_Row_Difficulty_Override(row_Difficulty_Popover_Active_Index, sel_El.value);
				update_Difficulty_Popover_Buttons();
			}
		});
		rl_Inp.addEventListener("change", function()
		{
			if(row_Difficulty_Popover_Active_Index < 0) { return; }
			const row = table_Body_Array[row_Difficulty_Popover_Active_Index];
			row.reaper_Level_Override = Math.max(0, Math.min(10, Math.round(Number(rl_Inp.value || 0))));
			apply_Difficulty_To_Row(row_Difficulty_Popover_Active_Index, false);
			refresh_Row_Action_Buttons(row_Difficulty_Popover_Active_Index);
			update_Difficulty_Popover_Buttons();
			filter_Table_Rows();
			mark_State_Dirty();
		});
		chal_Inp.addEventListener("change", function()
		{
			if(row_Difficulty_Popover_Active_Index < 0) { return; }
			const idx = row_Difficulty_Popover_Active_Index;
			const row = table_Body_Array[idx];
			row.challenge_Level_Override = Math.max(0, Math.min(41, Math.round(Number(chal_Inp.value || 0))));
			set_Tome_Of_Learning_Bonus(idx);
			set_Over_Level_Penalty(idx);
			recalculate_Row(idx, false);
			refresh_Row_Action_Buttons(idx);
			const bounds = get_Challenge_Level_Bounds(row);
			const eff_Lvl = get_Effective_Challenge_Level(row);
			const at_Max = eff_Lvl >= bounds.max;
			const offset = get_Default_Challenge_Level_Offset();
			const offset_Txt = (offset >= 0 ? ("+" + offset) : String(offset));
			row_Difficulty_Popover_Element.querySelector("#rd_Challenge_Hint").textContent = "Range L" + bounds.min + "–L" + bounds.max + " · Active: L" + eff_Lvl + " (0 = Char " + offset_Txt + ", max L" + bounds.max + ")" + (row.adventure_Type === "Challenge" ? (at_Max ? " · 6th star active" : " · 6th star missed") : "");
			if(chal_Stars_Sel && row.adventure_Type === "Challenge")
			{
				const opt6 = chal_Stars_Sel.querySelector("option[value='6']");
				if(opt6) { opt6.disabled = !at_Max; }
				chal_Stars_Sel.value = String(get_Challenge_Effective_Star_Count(row));
			}
			filter_Table_Rows();
			mark_State_Dirty();
		});
		if(chal_Stars_Sel)
		{
			chal_Stars_Sel.addEventListener("change", function()
			{
				if(row_Difficulty_Popover_Active_Index < 0) { return; }
				const idx = row_Difficulty_Popover_Active_Index;
				const row = table_Body_Array[idx];
				if(!row || row.adventure_Type !== "Challenge" || !Array.isArray(row.optional_Objectives)) { return; }
				const at_Max = is_Challenge_At_Max_Level(row);
				const target_Stars = Math.max(0, Math.min(at_Max ? 6 : 5, Math.round(Number(chal_Stars_Sel.value || 0))));
				// Include the first N non-locked star objectives
				let count = 0;
				for(let j = 0; j < row.optional_Objectives.length; j++)
				{
					const opt = row.optional_Objectives[j];
					if(is_Challenge_Star_6_Objective(opt))
					{
						opt.included = at_Max ? (count < target_Stars) : true;
						if(at_Max && opt.included) { count++; }
					}
					else
					{
						opt.included = count < target_Stars;
						if(opt.included) { count++; }
					}
				}
				recalculate_Row(idx, false);
				refresh_Row_Action_Buttons(idx);
				filter_Table_Rows();
				mark_State_Dirty();
			});
		}
		const cbs = row_Difficulty_Popover_Element.querySelectorAll(".rd_Done_Checkbox");
		for(let i = 0; i < cbs.length; i++)
		{
			cbs[i].addEventListener("change", function()
			{
				update_Difficulty_Popover_Buttons();
			});
		}
		apply_Ticks_Btn.addEventListener("click", function(ev)
		{
			ev.stopPropagation();
			if(row_Difficulty_Popover_Active_Index < 0) { return; }
			const idx = row_Difficulty_Popover_Active_Index;
			const row = table_Body_Array[idx];
			const next_Done = [];
			for(let j = 0; j < cbs.length; j++)
			{
				if(cbs[j].checked) { next_Done.push(cbs[j].value); }
			}
			row.completed_Difficulties = next_Done;
			row.completed = next_Done.length > 0;
			set_Tome_Of_Learning_Bonus(idx);
			apply_Difficulty_To_Row(idx, true);
			let avail = row.available_Adventure_Tiers.split(", ");
			for(let k = 0; k < avail.length; k++)
			{
				const p_Idx = adventure_Name_To_Table_Index_Map.get(avail[k] + " " + row.adventure_Name);
				if(p_Idx !== undefined)
				{
					set_Available_Favor(p_Idx);
					set_Total_Experience(p_Idx);
					set_Total_Weight(p_Idx);
					set_Total_Weight_Over_Time(p_Idx);
				}
			}
			refresh_Row_Action_Buttons(idx);
			refresh_Chain_Badges_For_Quest(row.adventure_Name);
			filter_Table_Rows();
			mark_State_Dirty();
			close_Row_Difficulty_Popover();
		});
		log_Btn.addEventListener("click", function(ev)
		{
			ev.stopPropagation();
			if(row_Difficulty_Popover_Active_Index >= 0)
			{
				const idx = row_Difficulty_Popover_Active_Index;
				const checked = [];
				for(let j = 0; j < cbs.length; j++)
				{
					if(cbs[j].checked) { checked.push(cbs[j].value); }
				}
				const prog_Order = ["Casual", "Normal", "Hard", "Elite", "Reaper"];
				const newly_Checked = prog_Order.filter(d => checked.includes(d) && !row_Difficulty_Popover_Initial_Done.includes(d));
				if(newly_Checked.length > 0)
				{
					log_Difficulty_Runs_For_Row(idx, newly_Checked, checked, false);
				}
				else
				{
					log_Difficulty_Runs_For_Row(idx, [get_Effective_Difficulty(table_Body_Array[idx])], checked.length > 0 ? checked : null, false);
				}
				close_Row_Difficulty_Popover();
			}
		});
		close_Btn.addEventListener("click", close_Row_Difficulty_Popover);
		chal_Close.addEventListener("click", close_Row_Difficulty_Popover);
	}

	table_Body_Element.addEventListener("click", function(ev)
	{
		const chain_Btn = ev.target && ev.target.closest ? ev.target.closest(".chain_Flag_Badge") : null;
		if(chain_Btn && table_Body_Element.contains(chain_Btn))
		{
			ev.stopPropagation();
			toggle_Chain_Filter(chain_Btn.dataset.chainId);
			return;
		}
		const diff_Btn = ev.target && ev.target.closest ? ev.target.closest(".row_Diff_Btn") : null;
		if(diff_Btn && table_Body_Element.contains(diff_Btn))
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(diff_Btn);
			if(idx >= 0) { open_Row_Difficulty_Popover(diff_Btn, idx); }
			return;
		}
		const reset_Btn = ev.target && ev.target.closest ? ev.target.closest(".row_Reset_Btn") : null;
		if(reset_Btn && table_Body_Element.contains(reset_Btn))
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(reset_Btn);
			if(idx >= 0) { reset_Single_Row_To_Defaults(idx); }
			return;
		}
		const edit_Btn = ev.target && ev.target.closest ? ev.target.closest(".row_Edit_Custom_Btn") : null;
		if(edit_Btn && table_Body_Element.contains(edit_Btn))
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(edit_Btn);
			if(idx >= 0) { open_Custom_Entry_Modal(idx); }
			return;
		}
		const del_Btn = ev.target && ev.target.closest ? ev.target.closest(".row_Delete_Custom_Btn") : null;
		if(del_Btn && table_Body_Element.contains(del_Btn))
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(del_Btn);
			if(idx >= 0) { delete_Custom_Entry(idx); }
			return;
		}
		const exp_Mod_Cell = ev.target && ev.target.closest ? ev.target.closest(".exp_Mod_Summary_Cell") : null;
		if(exp_Mod_Cell && table_Body_Element.contains(exp_Mod_Cell))
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(exp_Mod_Cell);
			if(idx >= 0) { open_Experience_Modifiers_Popover(exp_Mod_Cell, idx); }
			return;
		}
		const mm_Btn = ev.target && ev.target.closest ? ev.target.closest(".row_Edit_MM_Btn") : null;
		if(mm_Btn && table_Body_Element.contains(mm_Btn))
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(mm_Btn);
			if(idx >= 0) { open_Monster_Kills_Popover(mm_Btn, idx); }
			return;
		}
		const col_Btn = ev.target && ev.target.closest ? ev.target.closest(".col_Cell_Btn") : null;
		if(col_Btn && table_Body_Element.contains(col_Btn))
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(col_Btn);
			if(idx >= 0) { open_Collectables_Popover(col_Btn, idx); }
			return;
		}
		const dr_Btn = ev.target && ev.target.closest ? ev.target.closest(".row_Edit_DR_Note_Btn") : null;
		if(dr_Btn && table_Body_Element.contains(dr_Btn))
		{
			ev.stopPropagation();
			const idx = get_Row_Index_From_Element(dr_Btn);
			if(idx >= 0 && table_Body_Array[idx])
			{
				const row = table_Body_Array[idx];
				const prev = row.damage_Reduction_Information || "-";
				const next = window.prompt("Custom DR / Combat Prep note for " + row.adventure_Name + " (leave blank to clear):", prev === "-" ? "" : prev);
				if(next !== null)
				{
					const cleaned = next.trim() || "-";
					const row_ID = get_Row_ID(row);
					row.damage_Reduction_Information = cleaned;
					row._search_Text = build_Search_Text(row);
					if(typeof push_Undo_Action === "function")
					{
						push_Undo_Action("Edit DR note (" + row.adventure_Name + ")", function()
						{
							const cur_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(row_ID) : idx;
							if(cur_Idx === -1) { return; }
							table_Body_Array[cur_Idx].damage_Reduction_Information = prev;
							table_Body_Array[cur_Idx]._search_Text = build_Search_Text(table_Body_Array[cur_Idx]);
							const r_Tr = table_Row_Elements[cur_Idx];
							if(r_Tr && column_Name_To_Array_Index.damage_Reduction_Information !== undefined)
							{
								r_Tr.children[column_Name_To_Array_Index.damage_Reduction_Information].innerHTML = build_DR_Column_Cell_HTML(table_Body_Array[cur_Idx]);
							}
						});
					}
					const r_Tr = table_Row_Elements[idx];
					if(r_Tr && column_Name_To_Array_Index.damage_Reduction_Information !== undefined)
					{
						r_Tr.children[column_Name_To_Array_Index.damage_Reduction_Information].innerHTML = build_DR_Column_Cell_HTML(row);
					}
					mark_State_Dirty();
				}
			}
		}
	});

	table_Body_Element.addEventListener("keydown", function(ev)
	{
		if(ev.key !== "Enter" && ev.key !== " ") { return; }
		const exp_Mod_Cell = ev.target && ev.target.closest ? ev.target.closest(".exp_Mod_Summary_Cell") : null;
		if(exp_Mod_Cell && table_Body_Element.contains(exp_Mod_Cell))
		{
			ev.preventDefault();
			const idx = get_Row_Index_From_Element(exp_Mod_Cell);
			if(idx >= 0) { open_Experience_Modifiers_Popover(exp_Mod_Cell, idx); }
		}
	});

	document.addEventListener("click", function(ev)
	{
		if(row_Difficulty_Popover_Active_Index >= 0 && row_Difficulty_Popover_Element && !row_Difficulty_Popover_Element.contains(ev.target))
		{
			close_Row_Difficulty_Popover();
		}
	});
}

function open_Custom_Entry_Modal(edit_Row_Index = -1)
{
	const modal = ensure_Modal_Mounted("custom_Entry_Modal");
	if(!modal)
	{
		return;
	}
	editing_Custom_Row_Index = edit_Row_Index;
	const heading = document.getElementById("custom_Entry_Modal_Heading");
	const save_Btn = document.getElementById("custom_Entry_Save_Btn");
	if(edit_Row_Index >= 0 && table_Body_Array[edit_Row_Index])
	{
		const r = table_Body_Array[edit_Row_Index];
		heading.textContent = "Edit Custom Entry";
		save_Btn.textContent = "Update Entry";
		document.getElementById("ce_Name").value = r.adventure_Name || "";
		document.getElementById("ce_Tier").value = r.adventure_Tier || "Heroic";
		document.getElementById("ce_Level").value = r.level || 1;
		document.getElementById("ce_Type").value = r.adventure_Type || "Standard";
		document.getElementById("ce_Length").value = r.adventure_Length || "Medium";
		document.getElementById("ce_Location").value = r.location || "Custom";
		document.getElementById("ce_Pack").value = r.adventure_Pack || "Custom";
		document.getElementById("ce_Patron").value = r.patron || "-";
		document.getElementById("ce_Saga").value = r.saga_Contribution || "-";
		document.getElementById("ce_Base_XP").value = r.base_Experience || 0;
		document.getElementById("ce_Favor").value = r.total_Favor || 0;
		document.getElementById("ce_Collectables").value = r.collectables || 0;
		document.getElementById("ce_Base_Time").value = r.base_Time[active_Timing_Profile_Name] ?? r.base_Time.Default ?? 5;
		document.getElementById("ce_Travel_Time").value = r.travel_Time[active_Timing_Profile_Name] ?? r.travel_Time.Default ?? 1;
		document.getElementById("ce_Custom_Weight").value = r.custom_Weight || 0;
		document.getElementById("ce_Notes").value = r.notes || "-";
	}
	else
	{
		heading.textContent = "Add Custom Entry";
		save_Btn.textContent = "Add Entry";
		document.getElementById("ce_Name").value = "";
		document.getElementById("ce_Tier").value = "Heroic";
		document.getElementById("ce_Level").value = (typeof has_Explicit_Level_Or_Character === "function" && !has_Explicit_Level_Or_Character()) ? 1 : get_Effective_Level();
		document.getElementById("ce_Type").value = "Standard";
		document.getElementById("ce_Length").value = "Medium";
		document.getElementById("ce_Location").value = "Custom";
		document.getElementById("ce_Pack").value = "Custom";
		document.getElementById("ce_Patron").value = "-";
		document.getElementById("ce_Saga").value = "-";
		document.getElementById("ce_Base_XP").value = 1000;
		document.getElementById("ce_Favor").value = 0;
		document.getElementById("ce_Collectables").value = 0;
		document.getElementById("ce_Base_Time").value = 5;
		document.getElementById("ce_Travel_Time").value = 1;
		document.getElementById("ce_Custom_Weight").value = 0;
		document.getElementById("ce_Notes").value = "-";
	}
	modal.style.display = "flex";
	document.getElementById("ce_Name").focus();
}

function close_Custom_Entry_Modal()
{
	const modal = document.getElementById("custom_Entry_Modal");
	if(modal)
	{
		modal.style.display = "none";
	}
	editing_Custom_Row_Index = -1;
}

function refresh_Dynamic_Filters_Preserving_Selections()
{
	const prev_Packs = collect_Checkbox_Map_State(adventure_Pack_Name_To_Checkbox_Element_Map);
	const prev_Sagas = collect_Checkbox_Map_State(saga_Name_To_Checkbox_Element_Map);
	const prev_Patrons = collect_Checkbox_Map_State(patron_Name_To_Checkbox_Element_Map);
	const prev_Locs = collect_Checkbox_Map_State(location_Name_To_Checkbox_Element_Map);
	const prev_Tags = collect_Checkbox_Map_State(quest_Tag_Name_To_Checkbox_Element_Map);
	populate_Dynamic_Filter_Sections();
	restore_Checkbox_Map_State(adventure_Pack_Name_To_Checkbox_Element_Map, prev_Packs);
	restore_Checkbox_Map_State(saga_Name_To_Checkbox_Element_Map, prev_Sagas);
	restore_Checkbox_Map_State(patron_Name_To_Checkbox_Element_Map, prev_Patrons);
	restore_Checkbox_Map_State(location_Name_To_Checkbox_Element_Map, prev_Locs);
	restore_Checkbox_Map_State(quest_Tag_Name_To_Checkbox_Element_Map, prev_Tags);
	sync_Patron_Weight_Inputs();
}

function save_Custom_Entry_Form()
{
	const name = document.getElementById("ce_Name").value.trim();
	if(!name)
	{
		window.alert("Please enter an adventure/entry name.");
		return;
	}
	const tier = document.getElementById("ce_Tier").value;
	const level = Math.max(1, Number(document.getElementById("ce_Level").value || 1));
	const type = document.getElementById("ce_Type").value;
	const length = document.getElementById("ce_Length").value;
	const loc = document.getElementById("ce_Location").value.trim() || "Custom";
	const pack = document.getElementById("ce_Pack").value.trim() || "Custom";
	const patron = document.getElementById("ce_Patron").value.trim() || "-";
	const saga = document.getElementById("ce_Saga").value.trim() || "-";
	const base_XP = Math.max(0, Number(document.getElementById("ce_Base_XP").value || 0));
	const favor = Math.max(0, Number(document.getElementById("ce_Favor").value || 0));
	const collectables = Math.max(0, Number(document.getElementById("ce_Collectables").value || 0));
	const base_T = Math.max(0, Number(document.getElementById("ce_Base_Time").value || 0));
	const travel_T = Math.max(0, Number(document.getElementById("ce_Travel_Time").value || 0));
	const custom_W = Number(document.getElementById("ce_Custom_Weight").value || 0);
	const notes = document.getElementById("ce_Notes").value.trim() || "-";

	if(editing_Custom_Row_Index >= 0 && table_Body_Array[editing_Custom_Row_Index])
	{
		const row = table_Body_Array[editing_Custom_Row_Index];
		row_ID_To_Index_Map.delete(get_Row_ID(row));
		adventure_Name_To_Table_Index_Map.delete(row.adventure_Tier + " " + row.adventure_Name);
		row.adventure_Name = name;
		row.adventure_Tier = tier;
		row.available_Adventure_Tiers = tier;
		row.level = level;
		row.adventure_Type = type;
		row.adventure_Length = length;
		row.location = loc;
		row.adventure_Pack = pack;
		row.patron = patron;
		row.saga_Contribution = saga;
		row.base_Experience = base_XP;
		row.total_Favor = favor;
		row.collectables = collectables;
		row.base_Time[active_Timing_Profile_Name] = base_T;
		row.travel_Time[active_Timing_Profile_Name] = travel_T;
		row.custom_Weight = custom_W;
		row.notes = notes;
		row._row_ID = "custom::" + tier + "::" + name;

		const old_Tr = table_Row_Elements[editing_Custom_Row_Index];
		table_Body_Loaded = false;
		const new_Tr = create_Table_Row_Element(row, editing_Custom_Row_Index);
		table_Body_Loaded = true;
		if(old_Tr && old_Tr.parentNode)
		{
			old_Tr.parentNode.replaceChild(new_Tr, old_Tr);
		}
	}
	else
	{
		const bt_Obj = {};
		const tt_Obj = {};
		for(let p = 0; p < timing_Profile_Names.length; p++)
		{
			bt_Obj[timing_Profile_Names[p]] = base_T;
			tt_Obj[timing_Profile_Names[p]] = travel_T;
		}
		const new_Row = {
			entry_Kind: "custom",
			completed: false,
			level: level,
			adventure_Tier: tier,
			available_Adventure_Tiers: tier,
			adventure_Name: name,
			adventure_Link: "",
			adventure_Type: type,
			adventure_Length: length,
			location: loc,
			location_Link: "",
			adventure_Pack: pack,
			adventure_Pack_Link: "",
			patron: patron,
			chest_Properties: {},
			available_Items: [],
			saga_Contribution: saga,
			saga_Link: "",
			saga_Experience: 0,
			base_Experience: base_XP,
			experience_Modifiers: [],
			optional_Objectives: [],
			total_Experience: 0,
			reaper_Experience: 0,
			total_Favor: favor,
			available_Favor: 0,
			collectables: collectables,
			average_Sentient_Experience: 0,
			average_Reaper_Fragments: 0,
			custom_Weight: custom_W,
			cluster_Density: 0,
			total_Weight: 0,
			base_Time: bt_Obj,
			proximity_Time: 0,
			travel_Time: tt_Obj,
			total_Time: 0,
			total_Weight_Over_Time: 0,
			damage_Reduction_Information: "-",
			notes: notes,
			quest_Tags: [],
			monster_Kills: {},
			difficulty_Override: "Global"
		};
		new_Row.experience_Modifiers = get_Default_Experience_Modifiers(new_Row);
		const new_Idx = table_Body_Array.length;
		table_Body_Array.push(new_Row);
		table_Body_Loaded = false;
		const new_Tr = create_Table_Row_Element(new_Row, new_Idx);
		table_Body_Loaded = true;
		table_Body_Element.appendChild(new_Tr);
		apply_Difficulty_To_Row(new_Idx, true);
	}

	refresh_Dynamic_Filters_Preserving_Selections();
	filter_Table_Rows();
	close_Custom_Entry_Modal();
	mark_State_Dirty();
}

function delete_Custom_Entry(row_Index)
{
	const row = table_Body_Array[row_Index];
	if(!row)
	{
		return;
	}
	if(!window.confirm("Delete custom entry \"" + row.adventure_Tier + " " + row.adventure_Name + "\"?"))
	{
		return;
	}
	const tr = table_Row_Elements[row_Index];
	if(tr && tr.parentNode)
	{
		tr.parentNode.removeChild(tr);
	}
	table_Body_Array.splice(row_Index, 1);
	table_Row_Elements.splice(row_Index, 1);
	row_ID_To_Index_Map.clear();
	adventure_Name_To_Table_Index_Map.clear();
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		row_ID_To_Index_Map.set(get_Row_ID(table_Body_Array[i]), i);
		adventure_Name_To_Table_Index_Map.set(table_Body_Array[i].adventure_Tier + " " + table_Body_Array[i].adventure_Name, i);
	}
	refresh_Dynamic_Filters_Preserving_Selections();
	filter_Table_Rows();
	mark_State_Dirty();
}


/* Per-Quest Monster Kills Editor Popover & Monster Manual Tracker Panel */
let monster_Kills_Popover_Element = null;
let monster_Kills_Popover_Row_Index = -1;

function close_Monster_Kills_Popover()
{
	if(monster_Kills_Popover_Element)
	{
		monster_Kills_Popover_Element.style.display = "none";
	}
	monster_Kills_Popover_Row_Index = -1;
}

function update_Quest_Monster_Kills_And_Refresh(row_Index)
{
	const row = table_Body_Array[row_Index];
	if(!row)
	{
		return;
	}
	row._search_Text = build_Search_Text(row);
	set_Total_Experience(row_Index);
	set_Total_Weight(row_Index);
	set_Total_Weight_Over_Time(row_Index);
	const tr = table_Row_Elements[row_Index];
	if(tr && column_Name_To_Array_Index.monster_Kills !== undefined)
	{
		tr.children[column_Name_To_Array_Index.monster_Kills].innerHTML = build_Monster_Kills_Cell_HTML(row);
	}
	if(tr && column_Name_To_Array_Index.damage_Reduction_Information !== undefined)
	{
		tr.children[column_Name_To_Array_Index.damage_Reduction_Information].innerHTML = build_DR_Column_Cell_HTML(row);
	}
	refresh_Row_Action_Buttons(row_Index);
	filter_Table_Rows();
	mark_State_Dirty();
}

function sync_Monster_Kills_Manual_Flag(row, active_Names)
{
	if(!row) { return; }
	const names = Array.isArray(active_Names) ? active_Names : Object.keys(row.monster_Kills || {}).filter(k => Number(row.monster_Kills[k] || 0) > 0);
	const conf_Map = (row.monster_Kills_Confirmed && typeof row.monster_Kills_Confirmed === "object") ? row.monster_Kills_Confirmed : {};
	row.monster_Kills_Manual = names.length > 0 && names.every(n => conf_Map[n] === true);
}

function render_Monster_Kills_Popover_Rows()
{
	if(!monster_Kills_Popover_Element || monster_Kills_Popover_Row_Index < 0)
	{
		return;
	}
	const row = table_Body_Array[monster_Kills_Popover_Row_Index];
	const manual_Cb = monster_Kills_Popover_Element.querySelector("#mm_Pop_Manual_Checkbox");
	const summary_El = monster_Kills_Popover_Element.querySelector("#mm_Pop_Totals_Summary");
	const list_El = monster_Kills_Popover_Element.querySelector("#mm_Pop_List");
	list_El.replaceChildren();
	if(!row.monster_Kills_Max || typeof row.monster_Kills_Max !== "object") { row.monster_Kills_Max = {}; }
	if(!row.monster_Kills_Confirmed || typeof row.monster_Kills_Confirmed !== "object") { row.monster_Kills_Confirmed = {}; }
	const mk_Max = row.monster_Kills_Max;
	const disp_Data = get_Quest_Enemy_Display_Data(row);
	const names = disp_Data.rows.map(r => r.name);
	const display_Map = {};
	for(let i = 0; i < disp_Data.rows.length; i++)
	{
		display_Map[disp_Data.rows[i].name] = disp_Data.rows[i].raw_Kills;
	}

	const ensure_Seeded_Map = () =>
	{
		const has_Conf = Object.keys(row.monster_Kills_Confirmed).length > 0;
		if(!row.monster_Kills_Manual && !has_Conf)
		{
			row.monster_Kills = Object.assign({}, display_Map);
			for(let i = 0; i < names.length; i++)
			{
				row.monster_Kills_Confirmed[names[i]] = false;
			}
		}
		else if(row.monster_Kills_Manual && !has_Conf)
		{
			for(let i = 0; i < names.length; i++)
			{
				row.monster_Kills_Confirmed[names[i]] = true;
			}
		}
	};

	if(manual_Cb)
	{
		manual_Cb.checked = disp_Data.all_Typ_Confirmed;
		manual_Cb.indeterminate = !disp_Data.all_Typ_Confirmed && disp_Data.confirmed_Typ_Count > 0;
	}
	if(summary_El)
	{
		const t_Str = (disp_Data.all_Typ_Confirmed ? "" : "~") + disp_Data.total_Typ;
		const m_Str = (disp_Data.all_Max_Confirmed ? "" : "~") + disp_Data.total_Max;
		summary_El.textContent = "Total: " + t_Str + " (" + disp_Data.confirmed_Typ_Count + "/" + names.length + " confirmed) · Max: " + m_Str + " (" + disp_Data.confirmed_Max_Count + "/" + names.length + " logged)";
	}

	if(names.length === 0)
	{
		const empty = document.createElement("div");
		empty.className = "popover_Item_Hint";
		empty.textContent = "No enemy counts logged yet.";
		list_El.appendChild(empty);
		return;
	}
	const hdr = document.createElement("div");
	hdr.className = "mm_Pop_Cols_Header";
	hdr.innerHTML = "<span class = \"mm_Pop_Col_Conf\" title = \"Check when this enemy type's Typical count is confirmed actual data\">✓</span><span class = \"mm_Pop_Col_Name\">Enemy</span><span class = \"mm_Pop_Col_Num\" title = \"Typically encountered per run (used for Monster Manual XP)\">Typical</span><span class = \"mm_Pop_Col_Num\" title = \"Maximum present in quest (Conquest / full-clear ceiling)\">Max</span><span class = \"mm_Pop_Col_Act\"></span>";
	list_El.appendChild(hdr);
	for(let i = 0; i < disp_Data.rows.length; i++)
	{
		const rec = disp_Data.rows[i];
		const m_Name = rec.name;
		const r_Div = document.createElement("div");
		r_Div.className = "mm_Pop_Row";
		const conf_Cb = document.createElement("input");
		conf_Cb.type = "checkbox";
		conf_Cb.className = "mm_Pop_Conf_Cb";
		conf_Cb.checked = rec.is_Confirmed;
		conf_Cb.title = rec.is_Confirmed ? "Confirmed actual count (uncheck to revert to estimate ~)" : "Check to mark this enemy's count as confirmed actual data";
		conf_Cb.addEventListener("change", function()
		{
			ensure_Seeded_Map();
			row.monster_Kills_Confirmed[m_Name] = conf_Cb.checked;
			sync_Monster_Kills_Manual_Flag(row, names);
			update_Quest_Monster_Kills_And_Refresh(monster_Kills_Popover_Row_Index);
			render_Monster_Kills_Popover_Rows();
		});
		const lbl = document.createElement("span");
		lbl.className = "mm_Pop_Enemy_Lbl" + (rec.is_MM && !rec.is_MM_Owned ? " is_Unowned_MM_Lbl" : "");
		lbl.textContent = (rec.is_MM ? "📖 " : "") + m_Name;
		lbl.title = m_Name + (rec.is_MM
			? (rec.is_MM_Owned
				? (" (Monster Manual: " + rec.mm_Key + ")")
				: (" (In an unowned Monster Manual: " + rec.mm_Key + " Vol. " + rec.mm_Meta.vol + ")"))
			: " (Not in Monster Manual)");
		const inp_Typ = document.createElement("input");
		inp_Typ.type = "number";
		inp_Typ.min = "0";
		inp_Typ.step = "1";
		inp_Typ.placeholder = "Typ";
		inp_Typ.title = "Typically encountered per run (editing confirms this enemy type)";
		inp_Typ.value = String(Number(rec.raw_Kills || 0));
		inp_Typ.addEventListener("change", function()
		{
			ensure_Seeded_Map();
			const v = Math.max(0, Math.round(Number(inp_Typ.value || 0)));
			if(v === 0)
			{
				delete row.monster_Kills[m_Name];
				delete row.monster_Kills_Confirmed[m_Name];
			}
			else
			{
				row.monster_Kills[m_Name] = v;
				row.monster_Kills_Confirmed[m_Name] = true;
			}
			sync_Monster_Kills_Manual_Flag(row);
			update_Quest_Monster_Kills_And_Refresh(monster_Kills_Popover_Row_Index);
			render_Monster_Kills_Popover_Rows();
		});
		const inp_Max = document.createElement("input");
		inp_Max.type = "number";
		inp_Max.min = "0";
		inp_Max.step = "1";
		inp_Max.placeholder = "Max";
		inp_Max.title = "Maximum count in quest (full-clear / Conquest reference)";
		inp_Max.value = mk_Max[m_Name] > 0 ? String(Number(mk_Max[m_Name])) : "";
		inp_Max.addEventListener("change", function()
		{
			const raw_M = inp_Max.value.trim();
			if(raw_M === "" || Number(raw_M) <= 0) { delete row.monster_Kills_Max[m_Name]; }
			else { row.monster_Kills_Max[m_Name] = Math.round(Number(raw_M)); }
			update_Quest_Monster_Kills_And_Refresh(monster_Kills_Popover_Row_Index);
			render_Monster_Kills_Popover_Rows();
		});
		const rm = document.createElement("button");
		rm.type = "button";
		rm.className = "inline_Small_Button";
		rm.textContent = "✕";
		rm.addEventListener("click", function(ev)
		{
			ev.stopPropagation();
			ensure_Seeded_Map();
			delete row.monster_Kills[m_Name];
			delete row.monster_Kills_Max[m_Name];
			delete row.monster_Kills_Confirmed[m_Name];
			sync_Monster_Kills_Manual_Flag(row);
			update_Quest_Monster_Kills_And_Refresh(monster_Kills_Popover_Row_Index);
			render_Monster_Kills_Popover_Rows();
		});
		r_Div.appendChild(conf_Cb);
		r_Div.appendChild(lbl);
		r_Div.appendChild(inp_Typ);
		r_Div.appendChild(inp_Max);
		r_Div.appendChild(rm);
		list_El.appendChild(r_Div);
	}
	const u_Yield = get_Quest_Unique_Monster_Yield(row, false);
	const u_Names = Object.keys(u_Yield.by_Monster);
	if(u_Names.length > 0)
	{
		const u_Box = document.createElement("div");
		u_Box.className = "popover_Item_Hint";
		u_Box.style.marginTop = "6px";
		const parts = u_Names.map(n => {
			const r = u_Yield.by_Monster[n];
			return n + " (" + r.base + (r.optional > 0 ? ("+" + r.optional + " opt") : "") + " → ~" + r.est_New + " new)";
		});
		u_Box.textContent = "Unique Monsters (Hunter): " + (u_Yield.already_Done ? "Already run this life (0 new) — " : "") + parts.join(", ");
		list_El.appendChild(u_Box);
	}
}

function open_Monster_Kills_Popover(trigger_Btn, row_Index)
{
	const row = table_Body_Array[row_Index];
	if(!row || !monster_Kills_Popover_Element)
	{
		return;
	}
	close_Collectables_Popover();
	monster_Kills_Popover_Row_Index = row_Index;
	monster_Kills_Popover_Element.querySelector(".popover_Item_Title").textContent = row.adventure_Tier + " L" + row.level + " " + row.adventure_Name;
	render_Monster_Kills_Popover_Rows();
	monster_Kills_Popover_Element.style.display = "block";

	const rect = trigger_Btn.getBoundingClientRect();
	const pop_Rect = monster_Kills_Popover_Element.getBoundingClientRect();
	let left = rect.left - pop_Rect.width + rect.width;
	let top = rect.bottom + 4;
	if(left < 8) { left = 8; }
	if(left + pop_Rect.width > window.innerWidth - 10) { left = Math.max(8, window.innerWidth - pop_Rect.width - 10); }
	if(top + pop_Rect.height > window.innerHeight - 10) { top = Math.max(8, rect.top - pop_Rect.height - 4); }
	monster_Kills_Popover_Element.style.left = left + "px";
	monster_Kills_Popover_Element.style.top = top + "px";
}

function init_Monster_Kills_Popover()
{
	if(monster_Kills_Popover_Element)
	{
		return;
	}
	monster_Kills_Popover_Element = document.createElement("div");
	monster_Kills_Popover_Element.id = "monster_Kills_Popover";
	monster_Kills_Popover_Element.style.display = "none";

	const name_Pool = new Set(MONSTER_MANUAL_BY_NAME.keys());
	if(typeof BESTIARY_SUBRACE_TO_MM !== "undefined")
	{
		for(const k of Object.keys(BESTIARY_SUBRACE_TO_MM)) { name_Pool.add(k); }
	}
	const names_Sorted = Array.from(name_Pool).sort((a, b) => a.localeCompare(b));
	const opts_HTML = names_Sorted.map(n => "<option value = \"" + escape_HTML_Attribute(n) + "\">").join("");

	monster_Kills_Popover_Element.innerHTML = "<div class = \"popover_Item_Title\"></div>"
		+ "<div class = \"popover_Item_Hint\" style = \"margin-bottom: 5px;\"><strong>✓</strong> = confirmed actual count. <strong>Typical</strong> drives MM XP; <strong>Max</strong> = quest ceiling. Total switches from <code>~</code> to actuals once all enemy types are confirmed.</div>"
		+ "<label class = \"mm_Pop_Manual_Toggle\"><input type = \"checkbox\" id = \"mm_Pop_Manual_Checkbox\"> Mark all enemy types as confirmed actuals</label>"
		+ "<div id = \"mm_Pop_Totals_Summary\" class = \"mm_Pop_Totals_Summary\"></div>"
		+ "<div id = \"mm_Pop_List\"></div>"
		+ "<div class = \"mm_Pop_Add_Row\">"
		+ "<input type = \"text\" id = \"mm_Pop_Add_Input\" list = \"mm_Pop_Enemy_Datalist\" placeholder = \"Enemy type…\">"
		+ "<datalist id = \"mm_Pop_Enemy_Datalist\">" + opts_HTML + "</datalist>"
		+ "<input type = \"number\" id = \"mm_Pop_Add_Count\" min = \"1\" step = \"1\" value = \"10\" title = \"Typical count\" placeholder = \"Typ\">"
		+ "<input type = \"number\" id = \"mm_Pop_Add_Max\" min = \"0\" step = \"1\" value = \"\" title = \"Optional Max count\" placeholder = \"Max\">"
		+ "<button type = \"button\" id = \"mm_Pop_Add_Btn\" class = \"inline_Small_Button primary_Action_Btn\">Add</button>"
		+ "</div>"
		+ "<div class = \"mm_Pop_Footer\"><button type = \"button\" id = \"mm_Pop_Reset_Btn\" class = \"inline_Small_Button\">Reset to Estimates</button><button type = \"button\" id = \"mm_Pop_Close_Btn\" class = \"inline_Small_Button\">Close</button></div>";
	document.body.appendChild(monster_Kills_Popover_Element);

	const manual_Cb = monster_Kills_Popover_Element.querySelector("#mm_Pop_Manual_Checkbox");
	const add_Inp = monster_Kills_Popover_Element.querySelector("#mm_Pop_Add_Input");
	const add_Cnt = monster_Kills_Popover_Element.querySelector("#mm_Pop_Add_Count");
	const add_Max = monster_Kills_Popover_Element.querySelector("#mm_Pop_Add_Max");
	const add_Btn = monster_Kills_Popover_Element.querySelector("#mm_Pop_Add_Btn");
	const reset_Btn = monster_Kills_Popover_Element.querySelector("#mm_Pop_Reset_Btn");
	const close_Btn = monster_Kills_Popover_Element.querySelector("#mm_Pop_Close_Btn");

	manual_Cb.addEventListener("change", function()
	{
		if(monster_Kills_Popover_Row_Index < 0) { return; }
		const row = table_Body_Array[monster_Kills_Popover_Row_Index];
		const disp = get_Quest_Enemy_Display_Data(row);
		if(!row.monster_Kills_Confirmed || typeof row.monster_Kills_Confirmed !== "object") { row.monster_Kills_Confirmed = {}; }
		if(manual_Cb.checked)
		{
			if(!row.monster_Kills_Manual && Object.keys(row.monster_Kills_Confirmed).length === 0)
			{
				const seeded = {};
				for(let i = 0; i < disp.rows.length; i++) { seeded[disp.rows[i].name] = disp.rows[i].raw_Kills; }
				row.monster_Kills = seeded;
			}
			for(let i = 0; i < disp.rows.length; i++) { row.monster_Kills_Confirmed[disp.rows[i].name] = true; }
			row.monster_Kills_Manual = true;
		}
		else
		{
			for(let i = 0; i < disp.rows.length; i++) { row.monster_Kills_Confirmed[disp.rows[i].name] = false; }
			row.monster_Kills_Manual = false;
		}
		update_Quest_Monster_Kills_And_Refresh(monster_Kills_Popover_Row_Index);
		render_Monster_Kills_Popover_Rows();
	});

	add_Btn.addEventListener("click", function(ev)
	{
		ev.stopPropagation();
		if(monster_Kills_Popover_Row_Index < 0) { return; }
		const row = table_Body_Array[monster_Kills_Popover_Row_Index];
		const disp = get_Quest_Enemy_Display_Data(row);
		if(!row.monster_Kills_Confirmed || typeof row.monster_Kills_Confirmed !== "object") { row.monster_Kills_Confirmed = {}; }
		if(!row.monster_Kills_Manual && Object.keys(row.monster_Kills_Confirmed).length === 0)
		{
			const seeded = {};
			for(let i = 0; i < disp.rows.length; i++)
			{
				seeded[disp.rows[i].name] = disp.rows[i].raw_Kills;
				row.monster_Kills_Confirmed[disp.rows[i].name] = false;
			}
			row.monster_Kills = seeded;
		}
		if(!row.monster_Kills) { row.monster_Kills = {}; }
		if(!row.monster_Kills_Max) { row.monster_Kills_Max = {}; }
		const m_Name = String(add_Inp.value || "").trim();
		if(!m_Name) { add_Inp.focus(); return; }
		const cnt = Math.max(1, Math.round(Number(add_Cnt.value || 10)));
		const max_V = add_Max.value.trim() !== "" ? Math.max(cnt, Math.round(Number(add_Max.value))) : 0;
		row.monster_Kills[m_Name] = cnt;
		row.monster_Kills_Confirmed[m_Name] = true;
		if(max_V > 0) { row.monster_Kills_Max[m_Name] = max_V; }
		sync_Monster_Kills_Manual_Flag(row);
		add_Inp.value = "";
		add_Max.value = "";
		update_Quest_Monster_Kills_And_Refresh(monster_Kills_Popover_Row_Index);
		render_Monster_Kills_Popover_Rows();
	});

	reset_Btn.addEventListener("click", function(ev)
	{
		ev.stopPropagation();
		if(monster_Kills_Popover_Row_Index < 0) { return; }
		const row = table_Body_Array[monster_Kills_Popover_Row_Index];
		const base = BASE_ROWS_BY_ID.get(get_Row_ID(row));
		row.monster_Kills = base ? Object.assign({}, base.monster_Kills || {}) : {};
		row.monster_Kills_Max = {};
		row.monster_Kills_Confirmed = {};
		row.monster_Kills_Manual = false;
		update_Quest_Monster_Kills_And_Refresh(monster_Kills_Popover_Row_Index);
		render_Monster_Kills_Popover_Rows();
	});

	close_Btn.addEventListener("click", close_Monster_Kills_Popover);

	document.addEventListener("click", function(ev)
	{
		if(monster_Kills_Popover_Row_Index >= 0 && monster_Kills_Popover_Element && !monster_Kills_Popover_Element.contains(ev.target))
		{
			close_Monster_Kills_Popover();
		}
	});
}

/* Per-Quest Collectables Popover (Typical vs. Max Logging + Global Estimator Override) */
let collectables_Popover_Element = null;
let collectables_Popover_Row_Index = -1;

function close_Collectables_Popover()
{
	if(collectables_Popover_Element)
	{
		collectables_Popover_Element.style.display = "none";
	}
	collectables_Popover_Row_Index = -1;
}

function open_Collectables_Popover(trigger_Btn, row_Index)
{
	const row = table_Body_Array[row_Index];
	if(!row || !collectables_Popover_Element) { return; }
	close_Monster_Kills_Popover();
	collectables_Popover_Row_Index = row_Index;
	const pct = typeof get_Collectable_Estimator_Pct === "function" ? get_Collectable_Estimator_Pct() : 50;
	const max_Val = Math.max(0, Number(row.collectables || 0));
	const is_Manual = row.collectables_Manual === true && row.collectables_Typical !== undefined && row.collectables_Typical !== null;
	const est_Val = Number((max_Val * (pct / 100)).toFixed(1));

	collectables_Popover_Element.querySelector(".popover_Item_Title").textContent = "Collectables — " + row.adventure_Name;
	collectables_Popover_Element.querySelector("#col_Pop_Max_Input").value = String(max_Val);
	collectables_Popover_Element.querySelector("#col_Pop_Typ_Input").value = is_Manual ? String(Number(row.collectables_Typical)) : String(est_Val);
	collectables_Popover_Element.querySelector("#col_Pop_Use_Est_Checkbox").checked = !is_Manual;
	collectables_Popover_Element.querySelector("#col_Pop_Est_Label").textContent = "Use global estimator (" + pct + "% of Max = ~" + est_Val + ")";
	collectables_Popover_Element.querySelector("#col_Pop_Typ_Input").disabled = !is_Manual;

	collectables_Popover_Element.style.display = "block";
	const rect = trigger_Btn.getBoundingClientRect();
	const pop_Rect = collectables_Popover_Element.getBoundingClientRect();
	let left = rect.left - Math.round((pop_Rect.width - rect.width) / 2);
	let top = rect.bottom + 4;
	if(left < 8) { left = 8; }
	if(left + pop_Rect.width > window.innerWidth - 10) { left = Math.max(8, window.innerWidth - pop_Rect.width - 10); }
	if(top + pop_Rect.height > window.innerHeight - 10) { top = Math.max(8, rect.top - pop_Rect.height - 4); }
	collectables_Popover_Element.style.left = left + "px";
	collectables_Popover_Element.style.top = top + "px";
}

function init_Collectables_Popover()
{
	if(collectables_Popover_Element) { return; }
	collectables_Popover_Element = document.createElement("div");
	collectables_Popover_Element.id = "collectables_Popover";
	collectables_Popover_Element.style.display = "none";
	collectables_Popover_Element.innerHTML = "<div class = \"popover_Item_Title\"></div>"
		+ "<div class = \"popover_Item_Hint\" style = \"margin-bottom: 6px;\">Wiki node counts reflect near-maximums (including side paths). Log your typical pickup count or adjust the global estimator %.</div>"
		+ "<label class = \"mm_Pop_Manual_Toggle\"><input type = \"checkbox\" id = \"col_Pop_Use_Est_Checkbox\"> <span id = \"col_Pop_Est_Label\">Use global estimator</span></label>"
		+ "<div class = \"col_Pop_Grid\">"
		+ "<label>Typically Encountered:<input type = \"number\" id = \"col_Pop_Typ_Input\" min = \"0\" step = \"0.5\"></label>"
		+ "<label>Max Nodes in Quest:<input type = \"number\" id = \"col_Pop_Max_Input\" min = \"0\" step = \"1\"></label>"
		+ "</div>"
		+ "<div class = \"mm_Pop_Footer\"><button type = \"button\" id = \"col_Pop_Save_Btn\" class = \"inline_Small_Button primary_Action_Btn\">Apply</button><button type = \"button\" id = \"col_Pop_Close_Btn\" class = \"inline_Small_Button\">Close</button></div>";
	document.body.appendChild(collectables_Popover_Element);

	const use_Est_Cb = collectables_Popover_Element.querySelector("#col_Pop_Use_Est_Checkbox");
	const typ_Inp = collectables_Popover_Element.querySelector("#col_Pop_Typ_Input");
	const max_Inp = collectables_Popover_Element.querySelector("#col_Pop_Max_Input");
	const est_Lbl = collectables_Popover_Element.querySelector("#col_Pop_Est_Label");
	const save_Btn = collectables_Popover_Element.querySelector("#col_Pop_Save_Btn");
	const close_Btn = collectables_Popover_Element.querySelector("#col_Pop_Close_Btn");

	const update_Preview = function()
	{
		const pct = typeof get_Collectable_Estimator_Pct === "function" ? get_Collectable_Estimator_Pct() : 50;
		const m = Math.max(0, Number(max_Inp.value || 0));
		const e = Number((m * (pct / 100)).toFixed(1));
		est_Lbl.textContent = "Use global estimator (" + pct + "% of Max = ~" + e + ")";
		typ_Inp.disabled = use_Est_Cb.checked;
		if(use_Est_Cb.checked) { typ_Inp.value = String(e); }
	};

	use_Est_Cb.addEventListener("change", update_Preview);
	max_Inp.addEventListener("input", update_Preview);

	save_Btn.addEventListener("click", function(ev)
	{
		ev.stopPropagation();
		if(collectables_Popover_Row_Index < 0) { return; }
		const idx = collectables_Popover_Row_Index;
		const row = table_Body_Array[idx];
		if(!row) { return; }
		const row_ID = get_Row_ID(row);
		const prev_Max = row.collectables;
		const prev_Typ = row.collectables_Typical;
		const prev_Man = Boolean(row.collectables_Manual);

		row.collectables = Math.max(0, Math.round(Number(max_Inp.value || 0)));
		if(use_Est_Cb.checked)
		{
			row.collectables_Manual = false;
			row.collectables_Typical = null;
		}
		else
		{
			row.collectables_Manual = true;
			row.collectables_Typical = Math.max(0, Number(typ_Inp.value || 0));
		}
		if(typeof push_Undo_Action === "function")
		{
			push_Undo_Action("Edit collectables (" + row.adventure_Name + ")", function()
			{
				const cur_Idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(row_ID) : idx;
				if(cur_Idx === -1) { return; }
				const r = table_Body_Array[cur_Idx];
				r.collectables = prev_Max;
				r.collectables_Typical = prev_Typ;
				r.collectables_Manual = prev_Man;
				refresh_Collectables_Cell(cur_Idx);
				set_Total_Weight(cur_Idx);
				set_Total_Weight_Over_Time(cur_Idx);
				filter_Table_Rows();
			});
		}
		refresh_Collectables_Cell(idx);
		set_Total_Weight(idx);
		set_Total_Weight_Over_Time(idx);
		filter_Table_Rows();
		mark_State_Dirty();
		close_Collectables_Popover();
	});

	close_Btn.addEventListener("click", close_Collectables_Popover);

	document.addEventListener("click", function(ev)
	{
		if(collectables_Popover_Row_Index >= 0 && collectables_Popover_Element && !collectables_Popover_Element.contains(ev.target))
		{
			close_Collectables_Popover();
		}
	});
}

function set_MM_Volume_Owned(vol_Num, is_Owned)
{
	if(is_Owned) { owned_Monster_Manual_Volumes.add(Number(vol_Num)); }
	else { owned_Monster_Manual_Volumes.delete(Number(vol_Num)); }
	on_Monster_Manual_Settings_Changed("volumes");
}

function set_All_MM_Volumes_Owned(all_Owned)
{
	owned_Monster_Manual_Volumes.clear();
	owned_Monster_Manual_Volumes.add(0);
	if(all_Owned)
	{
		for(let v = 1; v <= 9; v++) { owned_Monster_Manual_Volumes.add(v); }
	}
	on_Monster_Manual_Settings_Changed("volumes");
}

function set_MM_Kills_This_Life(monster_Name, raw_Value)
{
	const val = Math.max(0, Math.round(Number(raw_Value || 0)));
	if(val === 0) { delete monster_Manual_Kills_This_Life[monster_Name]; }
	else { monster_Manual_Kills_This_Life[monster_Name] = val; }
	on_Monster_Manual_Settings_Changed("xp_toggle");
}

function set_MM_Uniques_This_Life(monster_Name, raw_Value)
{
	const info = MONSTER_MANUAL_BY_NAME.get(monster_Name);
	const max_H = info ? info.cHunt : 999;
	const val = Math.max(0, Math.min(max_H, Math.round(Number(raw_Value || 0))));
	if(val === 0) { delete monster_Manual_Uniques_This_Life[monster_Name]; }
	else { monster_Manual_Uniques_This_Life[monster_Name] = val; }
	on_Monster_Manual_Settings_Changed("xp_toggle");
}

function reset_All_MM_Kills()
{
	if(!window.confirm("Reset all Monster Manual kills and unique monster counts tracked for this life back to 0?"))
	{
		return;
	}
	monster_Manual_Kills_This_Life = {};
	monster_Manual_Uniques_This_Life = {};
	current_Life_Started_At = Date.now();
	on_Monster_Manual_Settings_Changed("xp_toggle");
}

let _mm_Tracker_Initialized = false;

function init_Monster_Manual_Tracker()
{
	if(!_mm_Tracker_Initialized && mm_Volumes_Container_Element)
	{
		_mm_Tracker_Initialized = true;
		mm_Volumes_Container_Element.replaceChildren();
		for(let v = 0; v <= 9; v++)
		{
			const lbl = document.createElement("label");
			lbl.className = "mm_Vol_Check";
			const cb = document.createElement("input");
			cb.type = "checkbox";
			cb.dataset.mmVol = String(v);
			cb.checked = owned_Monster_Manual_Volumes.has(v);
			cb.addEventListener("change", function()
			{
				set_MM_Volume_Owned(v, cb.checked);
			});
			lbl.appendChild(cb);
			lbl.appendChild(document.createTextNode(v === 0 ? " Prologue" : (" Vol " + v)));
			mm_Volumes_Container_Element.appendChild(lbl);
		}
	}
	render_Monster_Manual_Tracker();
}

function render_Monster_Manual_Tracker()
{
	if(!mm_Tracker_List_Element)
	{
		return;
	}
	if(mm_Volumes_Container_Element)
	{
		const cbs = mm_Volumes_Container_Element.querySelectorAll("input[data-mm-vol]");
		for(let i = 0; i < cbs.length; i++)
		{
			cbs[i].checked = owned_Monster_Manual_Volumes.has(Number(cbs[i].dataset.mmVol));
		}
	}
	const q = (mm_Search_Input_Box_Element ? mm_Search_Input_Box_Element.value.trim().toLowerCase() : "");
	const pers_Mult = Math.fround(personal_Experience_Multiplier_Input_Box_Element ? personal_Experience_Multiplier_Input_Box_Element.value : 1);

	let total_Kills = 0;
	let total_Uniques = 0;
	let deeds_Done = 0;
	let deeds_Total = 0;
	let hunt_Deeds_Done = 0;
	let hunt_Deeds_Total = 0;
	const fragment = document.createDocumentFragment();

	if(typeof MONSTER_MANUAL_TYPES !== "undefined")
	{
		for(let i = 0; i < MONSTER_MANUAL_TYPES.length; i++)
		{
			const m = MONSTER_MANUAL_TYPES[i];
			const owned = owned_Monster_Manual_Volumes.has(m.vol);
			const curr = Math.max(0, Number(monster_Manual_Kills_This_Life[m.name] || 0));
			const curr_H = Math.min(m.cHunt, Math.max(0, Number(monster_Manual_Uniques_This_Life[m.name] || 0)));
			const tiers = get_Monster_Manual_Tiers(m.cSlay);
			const h_Tiers = get_Monster_Manual_Hunter_Tiers(m.cHunt);
			total_Kills += curr;
			total_Uniques += curr_H;
			if(owned)
			{
				deeds_Total += tiers.length;
				hunt_Deeds_Total += h_Tiers.length;
			}

			let next_Cap = m.cSlay;
			let next_Tier_Idx = -1;
			for(let t = 0; t < tiers.length; t++)
			{
				if(curr >= tiers[t])
				{
					if(owned) { deeds_Done++; }
				}
				else if(next_Tier_Idx === -1)
				{
					next_Tier_Idx = t;
					next_Cap = tiers[t];
				}
			}

			let next_H_Cap = m.cHunt;
			let next_H_Idx = -1;
			for(let t = 0; t < h_Tiers.length; t++)
			{
				if(curr_H >= h_Tiers[t])
				{
					if(owned) { hunt_Deeds_Done++; }
				}
				else if(next_H_Idx === -1)
				{
					next_H_Idx = t;
					next_H_Cap = h_Tiers[t];
				}
			}

			if(q && !m.name.toLowerCase().includes(q) && !m.group.toLowerCase().includes(q) && !("vol " + m.vol).includes(q))
			{
				continue;
			}

			const row_Div = document.createElement("div");
			row_Div.className = "mm_Tracker_Row" + (owned ? "" : " is_Unowned") + (next_Tier_Idx === -1 && next_H_Idx === -1 ? " is_Maxed" : "");

			const vol_Span = document.createElement("span");
			vol_Span.className = "mm_Tracker_Vol";
			vol_Span.textContent = m.vol === 0 ? "Pro" : ("V" + m.vol);

			const name_Span = document.createElement("span");
			name_Span.className = "mm_Tracker_Name";
			name_Span.textContent = m.name;
			name_Span.title = m.group + " · Max Hunter (Uniques): " + m.cHunt + " · Max Exterminator (Kills): " + m.cSlay;

			const inp = document.createElement("input");
			inp.type = "number";
			inp.className = "mm_Tracker_Input";
			inp.min = "0";
			inp.step = "1";
			inp.title = "Exterminator kills this life";
			inp.value = String(curr);
			inp.addEventListener("change", function()
			{
				set_MM_Kills_This_Life(m.name, inp.value);
			});

			const h_Inp = document.createElement("input");
			h_Inp.type = "number";
			h_Inp.className = "mm_Tracker_Input mm_Tracker_Hunt_Input";
			h_Inp.min = "0";
			h_Inp.max = String(m.cHunt);
			h_Inp.step = "1";
			h_Inp.title = "Hunter unique monsters discovered this life (max " + m.cHunt + ")";
			h_Inp.value = String(curr_H);
			h_Inp.addEventListener("change", function()
			{
				set_MM_Uniques_This_Life(m.name, h_Inp.value);
			});

			const prog_Span = document.createElement("span");
			prog_Span.className = "mm_Tracker_Prog";
			if(!owned)
			{
				prog_Span.textContent = "Unowned";
			}
			else
			{
				const ext_Txt = next_Tier_Idx === -1
					? ("Ext: Max")
					: ("Ext T" + (next_Tier_Idx + 1) + ": " + curr + "/" + next_Cap + " (+" + Math.trunc(get_Monster_Manual_Tier_Base_XP(next_Tier_Idx, m.cSlay) * pers_Mult) + ")");
				const hunt_Txt = next_H_Idx === -1
					? ("Hunt: Max")
					: ("Hunt T" + (next_H_Idx + 1) + ": " + curr_H + "/" + next_H_Cap + " (+" + Math.trunc(get_Monster_Manual_Hunter_Tier_Base_XP(next_H_Idx, m.cHunt) * pers_Mult) + ")");
				prog_Span.textContent = ext_Txt + " · " + hunt_Txt;
			}

			row_Div.appendChild(vol_Span);
			row_Div.appendChild(name_Span);
			row_Div.appendChild(inp);
			row_Div.appendChild(h_Inp);
			row_Div.appendChild(prog_Span);
			fragment.appendChild(row_Div);
		}
	}
	mm_Tracker_List_Element.replaceChildren(fragment);

	if(mm_Summary_Stats_Element)
	{
		mm_Summary_Stats_Element.textContent = "Kills: " + total_Kills.toLocaleString()
			+ " (Ext: " + deeds_Done + "/" + deeds_Total + ")"
			+ " · Uniques: " + total_Uniques.toLocaleString()
			+ " (Hunter: " + hunt_Deeds_Done + "/" + hunt_Deeds_Total + ")"
			+ " · Volumes: " + owned_Monster_Manual_Volumes.size + "/10";
	}
}


/* Start New Life (TR / ETR) Modal */
function open_New_Life_Modal()
{
	const modal = ensure_Modal_Mounted("new_Life_Modal");
	if(!modal) { return; }
	if(typeof populate_New_Life_Past_Life_Dropdown === "function")
	{
		populate_New_Life_Past_Life_Dropdown();
	}
	apply_New_Life_Preset();
	modal.style.display = "flex";
}

function close_New_Life_Modal()
{
	const modal = document.getElementById("new_Life_Modal");
	if(modal) { modal.style.display = "none"; }
}

function apply_New_Life_Preset()
{
	const preset = document.getElementById("nl_Preset_Select")?.value || "heroic_tr";
	const cb_Heroic = document.getElementById("nl_Reset_Heroic");
	const cb_Epic = document.getElementById("nl_Reset_Epic_Leg");
	const cb_Daily = document.getElementById("nl_Reset_Daily_Ransack");
	const cb_MM = document.getElementById("nl_Reset_MM_Kills");
	const lvl_Inp = document.getElementById("nl_Target_Level_Override");
	if(preset === "etr")
	{
		if(cb_Heroic) { cb_Heroic.checked = false; }
		if(cb_Epic) { cb_Epic.checked = true; }
		if(cb_Daily) { cb_Daily.checked = true; }
		if(cb_MM) { cb_MM.checked = false; }
		if(lvl_Inp) { lvl_Inp.value = "20"; }
	}
	else if(preset === "iconic_tr")
	{
		if(cb_Heroic) { cb_Heroic.checked = true; }
		if(cb_Epic) { cb_Epic.checked = true; }
		if(cb_Daily) { cb_Daily.checked = true; }
		if(cb_MM) { cb_MM.checked = true; }
		if(lvl_Inp) { lvl_Inp.value = "15"; }
	}
	else
	{
		if(cb_Heroic) { cb_Heroic.checked = true; }
		if(cb_Epic) { cb_Epic.checked = true; }
		if(cb_Daily) { cb_Daily.checked = true; }
		if(cb_MM) { cb_MM.checked = true; }
		if(lvl_Inp) { lvl_Inp.value = "1"; }
	}
}

function execute_New_Life_Reset()
{
	const reset_Heroic = Boolean(document.getElementById("nl_Reset_Heroic")?.checked);
	const reset_Epic_Leg = Boolean(document.getElementById("nl_Reset_Epic_Leg")?.checked);
	const reset_Daily = Boolean(document.getElementById("nl_Reset_Daily_Ransack")?.checked);
	const reset_MM = Boolean(document.getElementById("nl_Reset_MM_Kills")?.checked);
	const keep_History = Boolean(document.getElementById("nl_Keep_History")?.checked);
	const target_Lvl = Math.max(0, Math.min(MAX_CHARACTER_LEVEL, Math.round(Number(document.getElementById("nl_Target_Level_Override")?.value || 0))));

	if(!window.confirm("Apply Start New Life reset with these selections? Your custom times, obtained items, owned MM volumes, and custom entries will remain intact."))
	{
		return;
	}

	const selected_PL_ID = document.getElementById("nl_Past_Life_Select")?.value || "";
	const grant_Linked_Class = Boolean(document.getElementById("nl_Also_Grant_Iconic_Class_Cb")?.checked);
	if(selected_PL_ID && typeof record_Completed_Past_Life_From_Reset === "function")
	{
		record_Completed_Past_Life_From_Reset(selected_PL_ID, grant_Linked_Class);
	}

	if(target_Lvl >= 1 && use_Level_Override_Checkbox_Element && level_Override_Input_Box_Element)
	{
		use_Level_Override_Checkbox_Element.checked = true;
		level_Override_Input_Box_Element.value = String(target_Lvl);
	}
	if(reset_MM)
	{
		monster_Manual_Kills_This_Life = {};
		monster_Manual_Uniques_This_Life = {};
		current_Life_Started_At = Date.now();
	}
	if(!keep_History)
	{
		recent_Completions = [];
		render_Last_Completed_Bar(0);
	}

	const daily_Idx = experience_Modifier_Names_To_Array_Index["Daily Bonus"];
	const ransack_Idx = experience_Modifier_Names_To_Array_Index["Quest Ransack"];
	const prev_Suppress = suppress_Modifier_Cascade;
	suppress_Modifier_Cascade = true;

	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		const is_Heroic = row.adventure_Tier === "Heroic";
		const should_Reset_Tier = (is_Heroic && reset_Heroic) || (!is_Heroic && reset_Epic_Leg);
		if(should_Reset_Tier)
		{
			row.completed = false;
			row.completed_Difficulties = [];
			row.skip_This_Life = false;
			row.force_Include_This_Life = false;
			if(row.adventure_Type === "Adventure Area")
			{
				row.wilderness_Time_Tracked = false;
			}
			if(reset_Daily && row.adventure_Type !== "Challenge" && row.adventure_Type !== "Non-Adventure" && row.adventure_Type !== "Adventure Area" && row.adventure_Type !== "Seasonal / Event")
			{
				set_Experience_Modifier(i, daily_Idx, is_Heroic ? 0.25 : 0.4);
				set_Experience_Modifier(i, ransack_Idx, 0);
			}
			set_Tome_Of_Learning_Bonus(i);
			apply_Difficulty_To_Row(i, true);
		}
		else if(reset_Daily && row.adventure_Type !== "Challenge" && row.adventure_Type !== "Non-Adventure" && row.adventure_Type !== "Adventure Area" && row.adventure_Type !== "Seasonal / Event")
		{
			set_Experience_Modifier(i, daily_Idx, is_Heroic ? 0.25 : 0.4);
			set_Experience_Modifier(i, ransack_Idx, 0);
			recalculate_Row(i, false);
		}
		else if(target_Lvl >= 1 || reset_MM)
		{
			set_Tome_Of_Learning_Bonus(i);
			apply_Difficulty_To_Row(i, false);
		}
		refresh_Experience_Modifiers_Cell(i);
		refresh_Row_Action_Buttons(i);
	}
	suppress_Modifier_Cascade = prev_Suppress;
	// Second pass for cross-tier Available Favor after all completions are cleared
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		set_Available_Favor(i);
		set_Total_Weight(i);
		set_Total_Weight_Over_Time(i);
	}
	if(typeof render_Monster_Manual_Tracker === "function") { render_Monster_Manual_Tracker(); }
	if(typeof reset_All_Guides_Progress_For_New_Life === "function") { reset_All_Guides_Progress_For_New_Life(); }
	close_New_Life_Modal();
	filter_Table_Rows();
	mark_State_Dirty();
	if(table_Load_Status_Element)
	{
		table_Load_Status_Element.textContent = "New Life reset complete" + (target_Lvl >= 1 ? (" (Level Override set to L" + target_Lvl + ")") : "");
	}
}


/* Favor Breakpoints & XP-to-Goal Leveling Planner Panel */
function render_Goals_And_Favor_Panel()
{
	const xp_Box = document.getElementById("goal_XP_Summary_Box");
	const fav_Box = document.getElementById("goal_Total_Favor_Box");
	const pat_Grid = document.getElementById("goal_Patron_Grid");
	if(!xp_Box || !fav_Box || !pat_Grid)
	{
		return;
	}

	// 1. XP-to-Goal Leveling Planner
	const life_Type = Number(goal_Life_Type_Select_Element ? goal_Life_Type_Select_Element.value : 3);
	const target_Lvl = Number(goal_Target_Level_Select_Element ? goal_Target_Level_Select_Element.value : 20);
	const has_Exp_Lvl = (typeof has_Explicit_Level_Or_Character === "function") ? has_Explicit_Level_Or_Character() : true;
	const eff_Lvl = has_Exp_Lvl ? get_Effective_Level() : 1;
	const raw_Curr_XP = goal_Current_XP_Input_Element ? goal_Current_XP_Input_Element.value.trim() : "";
	const curr_XP = raw_Curr_XP !== "" ? Math.max(0, Number(raw_Curr_XP) || 0) : get_Cumulative_XP_For_Level(eff_Lvl, life_Type);
	const target_XP = get_Cumulative_XP_For_Level(target_Lvl, life_Type);
	const rem_XP = Math.max(0, target_XP - curr_XP);
	const pct_XP = target_XP > 0 ? Math.min(100, (curr_XP / target_XP) * 100) : 100;

	const vis = window._last_Filtered_Totals || { xp: 0, time: 0, count: 0 };
	const vis_XP = Math.round(vis.xp || 0);
	const coverage_Pct = rem_XP > 0 ? Math.min(999, Math.round((vis_XP / rem_XP) * 100)) : 100;
	const delta_XP = vis_XP - rem_XP;
	const est_Time_To_Goal = (vis_XP > 0 && rem_XP > 0) ? ((rem_XP / vis_XP) * (vis.time || 0)) : 0;

	xp_Box.innerHTML =
		"<div class = \"goal_Top_Metrics\">"
		+ "<span>Current (L" + eff_Lvl + "): <strong>" + curr_XP.toLocaleString() + " XP</strong></span>"
		+ "<span>Target (L" + target_Lvl + "): <strong>" + target_XP.toLocaleString() + " XP</strong></span>"
		+ "<span>Remaining: <strong>" + rem_XP.toLocaleString() + " XP</strong></span>"
		+ "</div>"
		+ "<div class = \"goal_Progress_Track\"><div class = \"goal_Progress_Fill\" style = \"width: " + pct_XP.toFixed(1) + "%;\"></div></div>"
		+ "<div class = \"goal_Sub_Metrics\">"
		+ "Visible quests (" + (vis.count || 0) + "): <strong>" + vis_XP.toLocaleString() + " XP</strong> (" + coverage_Pct + "% of goal · "
		+ (rem_XP === 0 ? "<strong class = \"goal_Good\">Target level reached!</strong>" : (delta_XP >= 0 ? ("<strong class = \"goal_Good\">+" + delta_XP.toLocaleString() + " surplus</strong> · est. ~" + format_Duration_Hours_Minutes(est_Time_To_Goal)) : ("<strong class = \"goal_Short\">" + Math.abs(delta_XP).toLocaleString() + " short</strong>")))
		+ ")</div>";

	// 2. Total Favor Milestones
	const fav = compute_Favor_Summary();
	const milestones = (typeof TOTAL_FAVOR_MILESTONES !== "undefined") ? TOTAL_FAVOR_MILESTONES : [];
	let next_M = null;
	const chips = [];
	for(let i = 0; i < milestones.length; i++)
	{
		const m = milestones[i];
		const reached = fav.total_Earned >= m.favor;
		if(!reached && !next_M) { next_M = m; }
		chips.push("<span class = \"goal_Milestone_Chip" + (reached ? " is_Reached" : "") + "\" title = \"" + escape_HTML_Attribute(m.favor.toLocaleString() + " Favor: " + m.reward) + "\">" + (reached ? "✓ " : "") + m.favor.toLocaleString() + " (" + escape_HTML_Attribute(m.reward) + ")</span>");
	}
	const next_Cap = next_M ? next_M.favor : (milestones.length > 0 ? milestones[milestones.length - 1].favor : 5000);
	const fav_Pct = next_Cap > 0 ? Math.min(100, (fav.total_Earned / next_Cap) * 100) : 100;
	const ddo_Pts = Math.floor(fav.total_Earned / 100) * 25;

	fav_Box.innerHTML =
		"<div class = \"goal_Top_Metrics\">"
		+ "<span>Earned Total Favor: <strong>" + fav.total_Earned.toLocaleString() + "</strong> / " + fav.total_Max.toLocaleString() + "</span>"
		+ "<span>Visible Available: <strong>+" + fav.total_Visible_Avail.toLocaleString() + "</strong></span>"
		+ "<span>~DDO Points (100-favor ticks): <strong>" + ddo_Pts.toLocaleString() + "</strong></span>"
		+ "</div>"
		+ "<div class = \"goal_Progress_Track\"><div class = \"goal_Progress_Fill is_Favor\" style = \"width: " + fav_Pct.toFixed(1) + "%;\"></div></div>"
		+ "<div class = \"goal_Milestones_Row\">" + chips.join("") + "</div>";

	// 3. Per-Patron Breakpoint Cards
	const search = (document.getElementById("goal_Patron_Search_Input")?.value || "").trim().toLowerCase();
	const tiers_Map = (typeof PATRON_FAVOR_TIERS !== "undefined") ? PATRON_FAVOR_TIERS : {};
	const patron_Names = Array.from(new Set(Object.keys(tiers_Map).concat(Array.from(fav.by_Patron.keys())))).sort((a, b) => a.localeCompare(b));
	const cards = [];

	for(let i = 0; i < patron_Names.length; i++)
	{
		const p_Name = patron_Names[i];
		const rec = fav.by_Patron.get(p_Name) || { earned: 0, max_Total: 0, visible_Avail: 0 };
		const tiers = tiers_Map[p_Name] || [{ favor: 75, reward: "Tier 1" }, { favor: 150, reward: "Tier 2" }];
		if(search)
		{
			const reward_Txt = tiers.map(t => t.reward).join(" ").toLowerCase();
			if(!p_Name.toLowerCase().includes(search) && !reward_Txt.includes(search))
			{
				continue;
			}
		}
		let next_Tier = null;
		for(let t = 0; t < tiers.length; t++)
		{
			if(rec.earned < tiers[t].favor)
			{
				next_Tier = tiers[t];
				break;
			}
		}
		const max_Tier_Fav = tiers[tiers.length - 1].favor;
		const bar_Denom = next_Tier ? next_Tier.favor : max_Tier_Fav;
		const bar_Pct = bar_Denom > 0 ? Math.min(100, (rec.earned / bar_Denom) * 100) : 100;
		const p_Link = (typeof PATRON_WIKI_LINKS !== "undefined" && PATRON_WIKI_LINKS[p_Name]) ? PATRON_WIKI_LINKS[p_Name] : "";
		const title_HTML = p_Link
			? ("<a href = \"" + escape_HTML_Attribute(p_Link) + "\">" + escape_HTML_Attribute(p_Name) + "</a>")
			: escape_HTML_Attribute(p_Name);
		const tier_Desc = next_Tier
			? ("Next: <strong>" + next_Tier.favor + "</strong> (" + (next_Tier.favor - rec.earned) + " left) — " + escape_HTML_Attribute(next_Tier.reward))
			: ("<strong class = \"goal_Good\">All tiers unlocked ✓</strong> (" + max_Tier_Fav + "+)");
		const tt_All = tiers.map(t => (rec.earned >= t.favor ? "✓ " : "○ ") + t.favor + ": " + t.reward).join("\n");

		cards.push(
			"<div class = \"goal_Patron_Card" + (!next_Tier ? " is_Complete" : "") + "\" title = \"" + escape_HTML_Attribute(tt_All) + "\">"
			+ "<div class = \"goal_Patron_Head\">"
			+ "<span class = \"goal_Patron_Name\">" + title_HTML + "</span>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"filter_To_Single_Patron('" + escape_HTML_Attribute(p_Name.replace(/'/g, "\\'")) + "')\" title = \"Show only quests for " + escape_HTML_Attribute(p_Name) + "\">Filter</button>"
			+ "</div>"
			+ "<div class = \"goal_Patron_Nums\"><strong>" + rec.earned + "</strong> / " + bar_Denom + " <span class = \"goal_Patron_Avail\">(+" + rec.visible_Avail + " visible · max " + rec.max_Total + ")</span></div>"
			+ "<div class = \"goal_Progress_Track is_Thin\"><div class = \"goal_Progress_Fill is_Favor\" style = \"width: " + bar_Pct.toFixed(1) + "%;\"></div></div>"
			+ "<div class = \"goal_Patron_Next\">" + tier_Desc + "</div>"
			+ "</div>"
		);
	}
	pat_Grid.innerHTML = cards.length > 0 ? cards.join("") : "<div class = \"popover_Item_Hint\">No matching patrons.</div>";
}


/* Help / Legend Modal & Data Update Banner */
function open_Help_Legend_Modal()
{
	const modal = ensure_Modal_Mounted("help_Legend_Modal");
	if(modal) { modal.style.display = "flex"; }
}

function close_Help_Legend_Modal()
{
	const modal = document.getElementById("help_Legend_Modal");
	if(modal) { modal.style.display = "none"; }
}

function show_Data_Update_Banner(prev_Ver, new_Ver)
{
	const banner = document.getElementById("data_Update_Banner");
	const txt = document.getElementById("data_Update_Banner_Text");
	if(!banner || !txt) { return; }
	txt.textContent = "Quest & item data updated to " + new_Ver + (prev_Ver ? (" (from " + prev_Ver + ")") : "") + " — your completions, times, custom entries, and preferences were safely preserved.";
	banner.style.display = "flex";
}

function dismiss_Data_Update_Banner()
{
	const banner = document.getElementById("data_Update_Banner");
	if(banner) { banner.style.display = "none"; }
	if(user_State)
	{
		user_State.last_Seen_Data_Version = APP_DATA_VERSION;
	}
	save_User_State();
}
