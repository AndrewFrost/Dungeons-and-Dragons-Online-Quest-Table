/* Quick View Modes, 66-Hour Raid Lockouts, Loot ML/Slot Filter, Quest Tags Popover & Multi-Life Past-Life Tracker */
/* ---------- Simplified Quick View Modes (Streamlined Workspaces by Player Use Case) ---------- */
const VIEW_MODE_DEFINITIONS = {
	full: {
		label: "Full View",
		hint: "Default / Custom columns (edit under Show Filters → Column Options)",
		columns: null
	},
	map_mode: {
		label: "Map Mode",
		hint: "Prominent Interactive Map + 11 companion cols · collapses Options (click Options for side-by-side)",
		columns: [0, 1, 4, 8, 30, 33, 34, 35, 36, 39, 40]
	},
	tracker: {
		label: "Tracker",
		hint: "11 cols · overrides Column Options (Full View restores default/custom)",
		columns: [0, 1, 4, 8, 10, 32, 33, 34, 35, 38, 39]
	},
	best_now: {
		label: "Best Quests",
		hint: "15 cols · overrides Column Options (Full View restores default/custom)",
		columns: [0, 1, 4, 8, 10, 15, 22, 23, 25, 30, 33, 35, 36, 39, 40]
	},
	route_builder: {
		label: "Route Builder",
		hint: "15 cols · overrides Column Options (Full View restores default/custom)",
		columns: [0, 1, 4, 8, 10, 15, 20, 22, 30, 33, 34, 35, 36, 38, 39]
	},
	loot_finder: {
		label: "Loot Finder",
		hint: "10 cols · overrides Column Options (Full View restores default/custom)",
		columns: [0, 1, 4, 8, 10, 13, 14, 27, 28, 35]
	},
	favor_reaper: {
		label: "Favor & Reaper",
		hint: "15 cols · overrides Column Options (Full View restores default/custom)",
		columns: [0, 1, 4, 8, 10, 12, 23, 24, 25, 30, 33, 35, 36, 39, 40]
	},
	hardcore_favor: {
		label: "Hardcore / Favor Cap",
		hint: "11 cols · Hardcore +2/+4 entry cap, Combat Difficulty safety & live Favor milestone tracker",
		columns: [0, 1, 4, 8, 12, 25, 35, 36, 37, 39, 40]
	}
};

let active_View_Mode = "full";
let saved_Full_Mode_Columns = null;
let last_Rendered_View_Mode = "";

function set_Table_Options_Expanded(should_Expand)
{
	const holder = document.getElementById("table_Options_Holder");
	const btn = document.querySelector(".top_Bar_Collapse_Btn");
	if(!holder) { return; }
	holder.classList.toggle("expanded_Element", Boolean(should_Expand));
	if(btn)
	{
		btn.textContent = should_Expand ? "Hide Table Options" : "Show Table Options";
	}
}

function set_Options_Subsection_Expanded(section_ID, should_Expand)
{
	const el = document.getElementById(section_ID);
	if(!el) { return; }
	el.classList.toggle("expanded_Element", Boolean(should_Expand));
	const row_Btns = document.querySelectorAll("#table_Options_Holder .collapse_Toggle_Button");
	for(let i = 0; i < row_Btns.length; i++)
	{
		const oc = row_Btns[i].getAttribute("onclick") || "";
		if(oc.includes("'" + section_ID + "'"))
		{
			const txt = row_Btns[i].textContent || "";
			if(should_Expand && txt.startsWith("Show")) { row_Btns[i].textContent = "Hide" + txt.slice(4); }
			else if(!should_Expand && txt.startsWith("Hide")) { row_Btns[i].textContent = "Show" + txt.slice(4); }
		}
	}
}

function capture_Current_Column_Visibility_Array()
{
	return column_Properties.map(c => Boolean(c.visible));
}

function apply_Batch_Column_Visibility(visibility_Bool_Array)
{
	if(!Array.isArray(visibility_Bool_Array) || visibility_Bool_Array.length === 0) { return; }
	const lim = Math.min(column_Properties.length, visibility_Bool_Array.length);
	for(let c = 0; c < lim; c++)
	{
		const want = Boolean(visibility_Bool_Array[c]);
		column_Properties[c].visible = want;
		const cb = document.getElementById("filter_Column_" + c);
		if(cb) { cb.checked = want; }
	}
	if(typeof sync_Table_Column_Visibility_CSS === "function")
	{
		sync_Table_Column_Visibility_CSS();
	}
	if(typeof get_Table_Element === "function" && get_Table_Element() && get_Table_Element().dataset.columnsLocked === "1")
	{
		recalculate_Table_Width();
	}
}

function record_Full_Mode_Column_Visibility_Change(col_Index, is_Visible)
{
	if(active_View_Mode === "full")
	{
		if(!Array.isArray(saved_Full_Mode_Columns) || saved_Full_Mode_Columns.length !== column_Properties.length)
		{
			saved_Full_Mode_Columns = capture_Current_Column_Visibility_Array();
		}
		saved_Full_Mode_Columns[col_Index] = Boolean(is_Visible);
	}
}

function get_View_Mode_State_For_Save()
{
	return {
		active_Mode: active_View_Mode,
		full_Columns: Array.isArray(saved_Full_Mode_Columns) ? saved_Full_Mode_Columns.slice() : capture_Current_Column_Visibility_Array(),
		inline_Map_Open: Boolean(inline_Hub_Map_Expanded),
		inline_Map_Tall: Boolean(inline_Hub_Map_Tall)
	};
}

function restore_View_Mode_State_From_Save(saved_VM)
{
	if(!saved_VM || typeof saved_VM !== "object") { return; }
	if(typeof saved_VM.inline_Map_Open === "boolean")
	{
		inline_Hub_Map_Expanded = saved_VM.inline_Map_Open;
	}
	if(typeof saved_VM.inline_Map_Tall === "boolean")
	{
		inline_Hub_Map_Tall = saved_VM.inline_Map_Tall;
	}
	if(Array.isArray(saved_VM.full_Columns) && saved_VM.full_Columns.length > 0)
	{
		const padded = saved_VM.full_Columns.map(Boolean);
		while(padded.length < column_Properties.length)
		{
			padded.push(Boolean(column_Properties[padded.length].visible));
		}
		saved_Full_Mode_Columns = padded.slice(0, column_Properties.length);
	}
	const mode_ID = (typeof saved_VM.active_Mode === "string" && VIEW_MODE_DEFINITIONS[saved_VM.active_Mode])
		? saved_VM.active_Mode
		: "full";
	active_View_Mode = mode_ID;
	if(mode_ID === "full")
	{
		if(Array.isArray(saved_Full_Mode_Columns))
		{
			apply_Batch_Column_Visibility(saved_Full_Mode_Columns);
		}
	}
	else
	{
		const set = new Set(VIEW_MODE_DEFINITIONS[mode_ID].columns);
		apply_Batch_Column_Visibility(column_Properties.map((_, idx) => set.has(idx)));
	}
	if(typeof table_Body_Loaded !== "undefined" && table_Body_Loaded === true)
	{
		init_View_Mode_UI();
	}
}

function mirror_Select_Options(source_El, target_El)
{
	if(!source_El || !target_El) { return; }
	const src_HTML = source_El.innerHTML;
	if(target_El.dataset.mirroredHtml !== src_HTML)
	{
		target_El.innerHTML = src_HTML;
		target_El.dataset.mirroredHtml = src_HTML;
	}
	target_El.value = source_El.value;
}

function is_Heroic_Only_No_Epic_Filter_Active()
{
	if(typeof available_Adventure_Tiers_Name_To_Checkbox_Element_Map === "undefined" || available_Adventure_Tiers_Name_To_Checkbox_Element_Map.size === 0)
	{
		return false;
	}
	const heroic_Cb = available_Adventure_Tiers_Name_To_Checkbox_Element_Map.get("Heroic");
	if(!heroic_Cb || heroic_Cb.checked) { return false; }
	let others_Checked = 0;
	let others_Total = 0;
	for(const [k, cb] of available_Adventure_Tiers_Name_To_Checkbox_Element_Map.entries())
	{
		if(k === "Heroic") { continue; }
		others_Total++;
		if(cb.checked) { others_Checked++; }
	}
	return others_Total > 0 && others_Checked === others_Total;
}

function render_View_Mode_Quick_Bar_HTML()
{
	const bar = document.getElementById("view_Mode_Quick_Bar");
	if(!bar) { return; }
	last_Rendered_View_Mode = active_View_Mode;
	if(active_View_Mode === "full")
	{
		bar.style.display = "none";
		bar.innerHTML = "";
		return;
	}

	let html = "";
	if(active_View_Mode === "map_mode")
	{
		html = ""
			+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"open_Optimal_Next_Route_Planner()\" title = \"Generate a multi-hub optimal quest route to plot across the World Atlas and Hub Maps\">Suggest Next Route</button>"
			+ "<button type = \"button\" id = \"vm_Map_Filter_Hub_Btn\" class = \"inline_Small_Button\" onclick = \"toggle_VM_Filter_Table_To_Active_Hub()\" title = \"Filter the companion table below to quests located in the currently viewed Hub\">Filter Table to Hub</button>"
			+ "<label class = \"vm_Quick_Item inline_Check_Label\" title = \"Overlay the multi-Z weighted terrain navigation grid on calibrated hubs\"><input type = \"checkbox\" id = \"vm_Map_Terrain_Cb\" onchange = \"on_VM_Map_Terrain_Grid_Changed(this.checked)\"> Terrain Grid</label>"
			+ "<button type = \"button\" id = \"vm_Map_Brush_Btn\" class = \"inline_Small_Button\" onclick = \"toggle_Hub_Map_Terrain_Edit_Mode(); sync_View_Mode_Quick_Bar();\" title = \"Toggle interactive terrain cell brush on the active hub map\">🖌 Edit Terrain</button>"
			+ "<button type = \"button\" id = \"vm_Map_Height_Btn\" class = \"inline_Small_Button\" onclick = \"toggle_Inline_Map_Height()\" title = \"Toggle inline map viewport height between Compact and Tall\">↕ Tall View</button>"
			+ "<button type = \"button\" id = \"vm_Map_Opts_Toggle_Btn\" class = \"inline_Small_Button\" onclick = \"toggle_Table_Options_Beside_Map()\" title = \"Expand Table Options side-by-side next to the map on wide screens\">Show Options</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"reset_Filters()\">Reset Filters</button>";
	}
	else if(active_View_Mode === "tracker")
	{
		html = ""
			+ "<span class = \"vm_Quick_Item\"><span class = \"vm_Quick_Label\">Completed:</span>"
			+ "<select id = \"vm_Tracker_Completed_Select\" onchange = \"on_VM_Completed_Filter_Changed(this.value)\">"
			+ "<option value = \"none\">Show all</option>"
			+ "<option value = \"any\">Hide any completed</option>"
			+ "<option value = \"elite_plus\">Hide Elite+ / max</option>"
			+ "<option value = \"reaper\">Hide Reaper / max</option>"
			+ "<option value = \"only_completed\">Completed only</option>"
			+ "</select></span>"
			+ "<span class = \"vm_Quick_Item\"><span class = \"vm_Quick_Label\">Timing Profile:</span>"
			+ "<select id = \"vm_Tracker_Timing_Select\" onchange = \"on_VM_Timing_Profile_Changed(this.value)\"></select></span>"
			+ "<label class = \"vm_Quick_Item inline_Check_Label\" title = \"Toggle live DDO Audit character &amp; party quest tracking\"><input type = \"checkbox\" id = \"vm_Tracker_Audit_Cb\" onchange = \"on_VM_Audit_Toggle_Changed(this.checked)\"> Live Autocomplete</label>"
			+ "<span id = \"vm_Tracker_Audit_Status\" class = \"vm_Quick_Status\">Tracking off</span>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"open_DDO_Audit_Setup_Section()\" title = \"Open Autocomplete Options to set character name, server, or time rules\">Character / Timing Setup</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"open_Completion_History_Modal()\">History</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"open_Planners_Modal('pace')\">Pace / ETA</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"reset_Filters()\">Reset Filters</button>";
	}
	else if(active_View_Mode === "best_now")
	{
		html = ""
			+ "<span class = \"vm_Quick_Item\" title = \"Set a fixed character level (or leave unchecked to use your live DDO Audit level)\">"
			+ "<label class = \"inline_Check_Label\"><input type = \"checkbox\" id = \"vm_Best_Lvl_Override_Cb\" onchange = \"on_VM_Level_Override_Changed()\"> Level:</label>"
			+ "<input type = \"number\" id = \"vm_Best_Lvl_Override_Inp\" class = \"filter_Number_Input\" min = \"1\" max = \"36\" step = \"1\" value = \"1\" style = \"width: 54px;\" onchange = \"on_VM_Level_Override_Changed()\"></span>"
			+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"apply_Best_Quests_For_Current_Level()\" title = \"Filter to quests within ±2 levels of your effective level (matching tier), hide Elite+ completed quests, and sort by Weight / Time\">Match My Level (±2)</button>"
			+ "<span class = \"vm_Quick_Item\" title = \"Choose how XP is scored in Weight / Time\"><span class = \"vm_Quick_Label\">XP Mode:</span>"
			+ "<select id = \"vm_Best_XP_Mode_Select\" onchange = \"on_VM_XP_Mode_Changed(this.value)\">"
			+ "<option value = \"flat\">Flat</option>"
			+ "<option value = \"level_relative\">Level-Scaled (% Lvl)</option>"
			+ "<option value = \"bracket_median\">Bracket XP/min</option>"
			+ "</select></span>"
			+ "<span class = \"vm_Quick_Item\" title = \"Choose your current hub (or Auto from DDO Audit) to score nearby dense quest clusters\"><span class = \"vm_Quick_Label\">Hub:</span>"
			+ "<select id = \"vm_Best_Hub_Select\" onchange = \"on_VM_Proximity_Hub_Changed(this.value)\" style = \"max-width: 150px;\"></select></span>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"sort_Table_By_Proximity_Score()\" title = \"Sort visible quests by closest Proximity transit time (or by Cluster Density when logged out / unanchored)\">Sort by Proximity</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"open_Optimal_Next_Route_Planner()\" title = \"Generate a step-by-step optimal quest route starting from your current location using your Teleports, Mobility Profile, Hub Clusters, and Sagas\">Suggest Next Route</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"open_Hub_Map_For('')\" title = \"Open interactive Hub Maps with recommended vs. skip pins, Extreme Challenge warnings, and obstacle-aware sweep routes\">Hub Maps</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"open_Planners_Modal('proximity')\" title = \"Rank all travel hubs by dense clusters of quests above your W/T cutoff\">Dense Hubs</button>"
			+ "<button type = \"button\" id = \"vm_Best_Skip_Btn\" class = \"inline_Small_Button\" onclick = \"toggle_Skip_Often_Skipped_Tag()\" title = \"Quickly hide quests tagged 'Often Skipped'\">Skip Often-Skipped</button>"
			+ "<label class = \"vm_Quick_Item inline_Check_Label\" title = \"Show only quests with an open public LFM on your server\"><input type = \"checkbox\" id = \"vm_Best_LFM_Cb\" onchange = \"toggle_Live_LFM_Only_Filter(this.checked)\"> Live LFMs</label>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"reset_Filters()\">Reset</button>";
	}
	else if(active_View_Mode === "route_builder")
	{
		html = ""
			+ "<span class = \"vm_Quick_Item\"><span class = \"vm_Quick_Label\">Active Guide:</span>"
			+ "<select id = \"vm_Route_Guide_Select\" onchange = \"on_VM_Guide_Select_Changed(this.value)\" style = \"max-width: 220px;\"></select></span>"
			+ "<label class = \"vm_Quick_Item inline_Check_Label\"><input type = \"checkbox\" id = \"vm_Route_Guide_Only_Cb\" onchange = \"toggle_Guide_Only_Filter(this.checked)\"> Guide Only</label>"
			+ "<label class = \"vm_Quick_Item inline_Check_Label\"><input type = \"checkbox\" id = \"vm_Route_Hide_Done_Cb\" onchange = \"toggle_Guide_Hide_Done_Filter(this.checked)\"> Hide Done</label>"
			+ "<button type = \"button\" id = \"vm_Route_Sort_Btn\" class = \"inline_Small_Button\" onclick = \"toggle_Sort_By_Guide_Order()\">Sort by Order</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"toggle_Guide_Route_Drawer()\">Route Drawer</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"open_Quest_Guides_Modal('edit')\">Generate / Edit</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"open_Hub_Map_For('')\" title = \"Visualize your active Quest Guide or optimal sweep directly on calibrated Hub Maps\">Hub Maps</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"open_Planners_Modal('proximity')\">Dense Hubs</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"open_Planners_Modal('xp_curve')\">XP Curve</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"open_Planners_Modal('sagas')\">Sagas</button>";
	}
	else if(active_View_Mode === "loot_finder")
	{
		html = ""
			+ "<span class = \"vm_Quick_Item\"><span class = \"vm_Quick_Label\">Find Item / Stat:</span>"
			+ "<input type = \"text\" id = \"vm_Loot_Search_Input\" class = \"filter_Text_Input\" style = \"width: 210px;\" placeholder = \"Item, stat, augment (2 spaces = AND)…\" oninput = \"on_VM_Loot_Search_Input(this.value)\"></span>"
			+ "<span class = \"vm_Quick_Item\" title = \"Filter to quests dropping items within this Minimum Level range\"><span class = \"vm_Quick_Label\">ML:</span>"
			+ "<input type = \"number\" id = \"vm_Loot_ML_Min\" class = \"filter_Number_Input\" min = \"1\" max = \"36\" placeholder = \"Min\" style = \"width: 52px;\" onchange = \"on_VM_Loot_ML_Slot_Changed()\">–"
			+ "<input type = \"number\" id = \"vm_Loot_ML_Max\" class = \"filter_Number_Input\" min = \"1\" max = \"36\" placeholder = \"Max\" style = \"width: 52px;\" onchange = \"on_VM_Loot_ML_Slot_Changed()\"></span>"
			+ "<span class = \"vm_Quick_Item\"><span class = \"vm_Quick_Label\">Slot:</span>"
			+ "<select id = \"vm_Loot_Slot_Select\" onchange = \"on_VM_Loot_ML_Slot_Changed()\" style = \"max-width: 165px;\"></select></span>"
			+ "<span class = \"vm_Quick_Item\"><span class = \"vm_Quick_Label\">Set:</span>"
			+ "<select id = \"vm_Loot_Set_Select\" onchange = \"on_VM_Set_Bonus_Changed(this.value)\" style = \"max-width: 185px;\"></select></span>"
			+ "<label class = \"vm_Quick_Item inline_Check_Label\"><input type = \"checkbox\" id = \"vm_Loot_Wishlist_Cb\" onchange = \"toggle_Wishlist_Only_Filter(this.checked)\"> Wishlist</label>"
			+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"open_Planners_Modal('wishlist')\">Wishlist / Ransack / Raids</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"clear_Loot_Finder_Search()\">Clear</button>";
	}
	else if(active_View_Mode === "favor_reaper")
	{
		html = ""
			+ "<span class = \"vm_Quick_Item\"><span class = \"vm_Quick_Label\">Completed:</span>"
			+ "<select id = \"vm_FR_Completed_Select\" onchange = \"on_VM_Completed_Filter_Changed(this.value)\">"
			+ "<option value = \"none\">Show all</option>"
			+ "<option value = \"any\">Hide any completed</option>"
			+ "<option value = \"elite_plus\">Hide Elite+ / max</option>"
			+ "<option value = \"reaper\">Hide Reaper / max</option>"
			+ "<option value = \"only_completed\">Completed only</option>"
			+ "</select></span>"
			+ "<button type = \"button\" id = \"vm_FR_Heroic_Only_Btn\" class = \"inline_Small_Button\" onclick = \"toggle_Heroic_Only_No_Epic_Filter()\" title = \"Show only Heroic quests that have NO Epic or Legendary version (avoids double-running favor quests you'll hit later in Epics)\">Heroic-Only (No Epic/Leg)</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"apply_Favor_Run_Quick_Setup()\" title = \"Apply the Favor Run weight preset, hide Elite+ completed quests, and sort by Weight / Time\">Favor Run Setup</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"sort_Table_Descending_By_Column('reaper_Experience')\" title = \"Sort visible quests by highest first-time Reaper Exp\">Sort by Reaper Exp</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"open_Favor_And_Patron_Breakpoints()\">Patron Breakpoints</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"reset_Filters()\">Reset Filters</button>";
	}
	else if(active_View_Mode === "hardcore_favor")
	{
		html = ""
			+ "<span class = \"vm_Quick_Item\" title = \"Your current character level — used with the Hardcore lockout ruleset below (note: taking Level 20 locks ALL Heroic quests, including L18–L20 Heroics!)\"><span class = \"vm_Quick_Label\">Char Lvl:</span>"
			+ "<input type = \"number\" id = \"vm_HC_Char_Lvl_Inp\" class = \"filter_Number_Input\" min = \"1\" max = \"36\" step = \"1\" value = \"4\" style = \"width: 50px;\" onchange = \"on_VM_HC_Level_Changed()\"></span>"
			+ "<span class = \"vm_Quick_Item\" title = \"Hardcore League lockout ruleset:&#10;• +2 Heroic / +4 Epic (L20 locks Heroics): Classic HC consensus — Heroic Base ≥ L−2 at L1–19; taking L20 permanently locks ALL Heroic quests (incl. L18–20 Heroics); Epic/Leg Base ≥ L−4 at L20+.&#10;• +4 Heroic & Epic (L20 locks Heroics): Later HC seasons (S6–S8).&#10;• +2 Strict All Tiers: +2 in both Heroic & Epic (Epic L20 locks at L23+).&#10;• Strict L20 Lockout: Conservative mode locking BOTH Heroics AND Base L20 Epic quests at Char L20+.\"><span class = \"vm_Quick_Label\">HC Rule:</span>"
			+ "<select id = \"vm_HC_Cap_Select\" onchange = \"sync_View_Mode_Quick_Bar()\">"
			+ "<option value = \"hc_2_4\" selected>+2 Heroic / +4 Epic (L20 locks Heroics)</option>"
			+ "<option value = \"hc_4_4\">+4 Heroic &amp; Epic (L20 locks Heroics)</option>"
			+ "<option value = \"hc_2_2\">+2 Strict All Tiers (L20 locks Heroics)</option>"
			+ "<option value = \"hc_20_strict\">Strict L20 (Locks Heroics + Base L20)</option>"
			+ "<option value = \"all_below\">All &le; Char Lvl (Tier-Split Only)</option>"
			+ "</select></span>"
			+ "<span class = \"vm_Quick_Item\" title = \"Hide quests above this Combat Difficulty rating (1 Easy – 5 Brutal) for safe Hardcore survival\"><span class = \"vm_Quick_Label\">Max Diff:</span>"
			+ "<select id = \"vm_HC_Max_Diff_Select\" onchange = \"on_VM_Max_Combat_Difficulty_Changed(this.value)\">"
			+ "<option value = \"5\">Any (1–5)</option>"
			+ "<option value = \"4\">&le; 4</option>"
			+ "<option value = \"3\" selected>&le; 3 Safe</option>"
			+ "<option value = \"2\">&le; 2 Easy/Std</option>"
			+ "<option value = \"1\">1 Easy</option>"
			+ "</select></span>"
			+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"apply_Hardcore_Favor_Cap_Window()\" title = \"Apply exact Hardcore tier + level-lockout rules (strict L20 Heroic cutoff), hide Elite+ completed quests, exclude Raids, enforce Max Combat Difficulty, and sort by Favor/min\">Apply HC Safe Window</button>"
			+ "<span id = \"vm_HC_Transition_Warn\" class = \"vm_HC_Warn_Pill\" style = \"display: none;\"></span>"
			+ "<span class = \"vm_Quick_Item\" title = \"Track live progress toward classic Hardcore &amp; DDO Total Favor milestones\"><span class = \"vm_Quick_Label\">Goal:</span>"
			+ "<select id = \"vm_HC_Favor_Goal_Select\" onchange = \"update_HC_Favor_Goal_Progress_Pill()\">"
			+ "<option value = \"1750\" selected>1750 (+2 Tome / Cloak)</option>"
			+ "<option value = \"2500\">2500 (Favored Soul)</option>"
			+ "<option value = \"3000\">3000 (Vet L7)</option>"
			+ "<option value = \"5000\">5000 (+5 Tome / Wings)</option>"
			+ "<option value = \"7500\">7500 (+8 Tome)</option>"
			+ "</select></span>"
			+ "<span id = \"vm_HC_Favor_Progress\" class = \"vm_Quick_Status vm_HC_Progress_Pill\"></span>"
			+ "<button type = \"button\" id = \"vm_HC_Heroic_Only_Btn\" class = \"inline_Small_Button\" onclick = \"toggle_Heroic_Only_No_Epic_Filter()\" title = \"Show only Heroic-only quests (no Epic/Legendary version)\">Heroic-Only</button>"
			+ "<button type = \"button\" id = \"vm_HC_No_Raids_Btn\" class = \"inline_Small_Button\" onclick = \"toggle_HC_Exclude_Raids_Filter()\" title = \"Toggle hiding Raid entries\">No Raids</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"open_Favor_And_Patron_Breakpoints()\">Patrons</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"reset_Filters()\">Reset</button>";
	}

	bar.innerHTML = html;
	bar.style.display = "flex";
}

function sync_View_Mode_Quick_Bar()
{
	const def = VIEW_MODE_DEFINITIONS[active_View_Mode] || VIEW_MODE_DEFINITIONS.full;
	const hint_El = document.getElementById("vm_Mode_Hint");
	if(hint_El) { hint_El.textContent = def.hint; }
	for(const key of Object.keys(VIEW_MODE_DEFINITIONS))
	{
		const btn = document.getElementById("vm_Btn_" + key);
		if(btn) { btn.classList.toggle("is_Active_Mode", key === active_View_Mode); }
	}
	if(last_Rendered_View_Mode !== active_View_Mode)
	{
		render_View_Mode_Quick_Bar_HTML();
	}
	const ov_Banner = document.getElementById("column_Options_Override_Banner");
	const ov_Text = document.getElementById("column_Options_Override_Text");
	if(ov_Banner)
	{
		if(active_View_Mode === "full")
		{
			ov_Banner.style.display = "none";
		}
		else
		{
			ov_Banner.style.display = "flex";
			if(ov_Text)
			{
				ov_Text.textContent = "Quick View Mode \"" + def.label + "\" is overriding your default/custom column layout. Changes below apply temporarily to this view; switch to Full View to edit your saved default/custom columns.";
			}
		}
	}
	if(active_View_Mode === "full") { return; }

	if(active_View_Mode === "map_mode")
	{
		const fh_Btn = document.getElementById("vm_Map_Filter_Hub_Btn");
		if(fh_Btn)
		{
			const is_Filtered_Here = typeof active_Hub_Filter !== "undefined" && active_Hub_Filter === active_Hub_Map_Key;
			fh_Btn.textContent = is_Filtered_Here ? ("Showing: " + active_Hub_Map_Key + " ✕") : ("Filter Table to " + active_Hub_Map_Key);
			fh_Btn.classList.toggle("vm_Quick_Btn_Active", is_Filtered_Here);
		}
		const ter_Cb = document.getElementById("vm_Map_Terrain_Cb");
		const main_Ter_Cb = document.getElementById("hm_Show_Terrain_Cb");
		if(ter_Cb && main_Ter_Cb) { ter_Cb.checked = Boolean(main_Ter_Cb.checked); }
		const br_Btn = document.getElementById("vm_Map_Brush_Btn");
		if(br_Btn) { br_Btn.classList.toggle("vm_Quick_Btn_Active", Boolean(hub_Map_Terrain_Edit_Mode)); }
		const hgt_Btn = document.getElementById("vm_Map_Height_Btn");
		if(hgt_Btn) { hgt_Btn.textContent = inline_Hub_Map_Tall ? "↕ Compact View" : "↕ Tall View"; }
		const opt_Btn = document.getElementById("vm_Map_Opts_Toggle_Btn");
		const opts_El = document.getElementById("table_Options_Holder");
		if(opt_Btn && opts_El)
		{
			const is_Exp = opts_El.classList.contains("expanded_Element");
			opt_Btn.textContent = is_Exp ? "Hide Options" : "Show Options";
			opt_Btn.classList.toggle("vm_Quick_Btn_Active", is_Exp);
		}
	}
	else if(active_View_Mode === "tracker")
	{
		const c_Sel = document.getElementById("vm_Tracker_Completed_Select");
		if(c_Sel && filter_Completed_Mode_Select_Element) { c_Sel.value = filter_Completed_Mode_Select_Element.value; }
		mirror_Select_Options(active_Timing_Profile_Dropdown_Element, document.getElementById("vm_Tracker_Timing_Select"));
		const a_Cb = document.getElementById("vm_Tracker_Audit_Cb");
		if(a_Cb && autocomplete_Adventures_On_Exit_Checkbox_Element) { a_Cb.checked = autocomplete_Adventures_On_Exit_Checkbox_Element.checked; }
		const st_El = document.getElementById("vm_Tracker_Audit_Status");
		if(st_El)
		{
			const is_On = Boolean(autocomplete_Adventures_On_Exit_Checkbox_Element && autocomplete_Adventures_On_Exit_Checkbox_Element.checked);
			const c_Name = current_Character_Name_Element ? current_Character_Name_Element.textContent : "-";
			const c_Adv = current_Adventure_Element ? current_Adventure_Element.textContent : "None";
			if(!is_On)
			{
				const cfg_Name = character_Name_Input_Box_Element ? character_Name_Input_Box_Element.value.trim() : "";
				st_El.textContent = cfg_Name ? ("Off (" + cfg_Name + ")") : "Off — click Character Setup";
			}
			else if(c_Adv && c_Adv !== "None")
			{
				st_El.textContent = c_Name + " (L" + current_Character_Level + ") · In: " + c_Adv;
			}
			else
			{
				st_El.textContent = c_Name + " (L" + current_Character_Level + ") · Listening";
			}
		}
	}
	else if(active_View_Mode === "best_now")
	{
		const ov_Cb = document.getElementById("vm_Best_Lvl_Override_Cb");
		const ov_Inp = document.getElementById("vm_Best_Lvl_Override_Inp");
		if(ov_Cb && use_Level_Override_Checkbox_Element) { ov_Cb.checked = use_Level_Override_Checkbox_Element.checked; }
		if(ov_Inp && level_Override_Input_Box_Element && document.activeElement !== ov_Inp)
		{
			ov_Inp.value = use_Level_Override_Checkbox_Element && use_Level_Override_Checkbox_Element.checked
				? level_Override_Input_Box_Element.value
				: String(typeof get_Effective_Level === "function" ? get_Effective_Level() : current_Character_Level);
		}
		const xp_Sel = document.getElementById("vm_Best_XP_Mode_Select");
		const main_XP_Sel = document.getElementById("xp_Weight_Mode_Select");
		if(xp_Sel && main_XP_Sel) { xp_Sel.value = main_XP_Sel.value; }
		const lfm_Cb = document.getElementById("vm_Best_LFM_Cb");
		const main_LFM_Cb = document.getElementById("live_LFM_Filter_Only_Checkbox");
		if(lfm_Cb && main_LFM_Cb) { lfm_Cb.checked = main_LFM_Cb.checked; }
		mirror_Select_Options(document.getElementById("pl_Prox_Current_Hub_Select"), document.getElementById("vm_Best_Hub_Select"));
		const skip_Btn = document.getElementById("vm_Best_Skip_Btn");
		if(skip_Btn)
		{
			const skip_Cb = typeof quest_Tag_Name_To_Checkbox_Element_Map !== "undefined" ? quest_Tag_Name_To_Checkbox_Element_Map.get("Often Skipped") : null;
			skip_Btn.classList.toggle("vm_Quick_Btn_Active", Boolean(skip_Cb && skip_Cb.checked));
		}
	}
	else if(active_View_Mode === "route_builder")
	{
		mirror_Select_Options(document.getElementById("active_Guide_Select"), document.getElementById("vm_Route_Guide_Select"));
		const go_Cb = document.getElementById("vm_Route_Guide_Only_Cb");
		if(go_Cb && typeof guide_Filter_Only_Active !== "undefined") { go_Cb.checked = Boolean(guide_Filter_Only_Active); }
		const hd_Cb = document.getElementById("vm_Route_Hide_Done_Cb");
		if(hd_Cb && typeof guide_Hide_Completed_Steps !== "undefined") { hd_Cb.checked = Boolean(guide_Hide_Completed_Steps); }
		const sort_Btn = document.getElementById("vm_Route_Sort_Btn");
		if(sort_Btn && typeof guide_Sort_Active !== "undefined")
		{
			sort_Btn.classList.toggle("vm_Quick_Btn_Active", Boolean(guide_Sort_Active));
		}
	}
	else if(active_View_Mode === "loot_finder")
	{
		const s_Inp = document.getElementById("vm_Loot_Search_Input");
		if(s_Inp && contains_Phrases_Input_Box_Element && document.activeElement !== s_Inp)
		{
			s_Inp.value = contains_Phrases_Input_Box_Element.value;
		}
		const ml_Min_Main = document.getElementById("loot_ML_Min_Input");
		const ml_Max_Main = document.getElementById("loot_ML_Max_Input");
		const vm_Min = document.getElementById("vm_Loot_ML_Min");
		const vm_Max = document.getElementById("vm_Loot_ML_Max");
		if(vm_Min && ml_Min_Main && document.activeElement !== vm_Min) { vm_Min.value = ml_Min_Main.value; }
		if(vm_Max && ml_Max_Main && document.activeElement !== vm_Max) { vm_Max.value = ml_Max_Main.value; }
		mirror_Select_Options(document.getElementById("loot_Slot_Filter_Select"), document.getElementById("vm_Loot_Slot_Select"));
		mirror_Select_Options(document.getElementById("set_Bonus_Filter_Select"), document.getElementById("vm_Loot_Set_Select"));
		const wl_Cb = document.getElementById("vm_Loot_Wishlist_Cb");
		if(wl_Cb) { wl_Cb.checked = Boolean(wishlist_Filter_Only_Active); }
	}
	else if(active_View_Mode === "favor_reaper")
	{
		const c_Sel = document.getElementById("vm_FR_Completed_Select");
		if(c_Sel && filter_Completed_Mode_Select_Element) { c_Sel.value = filter_Completed_Mode_Select_Element.value; }
		const ho_Btn = document.getElementById("vm_FR_Heroic_Only_Btn");
		if(ho_Btn) { ho_Btn.classList.toggle("vm_Quick_Btn_Active", is_Heroic_Only_No_Epic_Filter_Active()); }
	}
	else if(active_View_Mode === "hardcore_favor")
	{
		const lvl_Inp = document.getElementById("vm_HC_Char_Lvl_Inp");
		if(lvl_Inp && document.activeElement !== lvl_Inp)
		{
			const eff = typeof get_Effective_Level === "function" ? get_Effective_Level() : (Number(current_Character_Level) || 4);
			lvl_Inp.value = String(Math.max(1, Math.min(36, eff)));
		}
		const md_Sel = document.getElementById("vm_HC_Max_Diff_Select");
		const main_MD = document.getElementById("filter_Max_Combat_Difficulty_Select");
		if(md_Sel && main_MD) { md_Sel.value = main_MD.value; }
		const ho_Btn = document.getElementById("vm_HC_Heroic_Only_Btn");
		if(ho_Btn) { ho_Btn.classList.toggle("vm_Quick_Btn_Active", is_Heroic_Only_No_Epic_Filter_Active()); }
		const nr_Btn = document.getElementById("vm_HC_No_Raids_Btn");
		const raid_Cb = document.getElementById("filter_Raid_Checkbox");
		if(nr_Btn && raid_Cb) { nr_Btn.classList.toggle("vm_Quick_Btn_Active", Boolean(raid_Cb.checked)); }
		update_HC_Transition_Warning_Pill();
		update_HC_Favor_Goal_Progress_Pill();
	}
}

let active_Hardcore_Lockout_Rule = null; // { char_Lvl, rule } when HC Safe Window is applied

function is_Row_Filtered_By_Hardcore_Lockout(row)
{
	if(!active_Hardcore_Lockout_Rule || !row) { return false; }
	const char_Lvl = Number(active_Hardcore_Lockout_Rule.char_Lvl || 1);
	const rule = String(active_Hardcore_Lockout_Rule.rule || "hc_2_4");
	const tier = String(row.adventure_Tier || "Heroic");
	const q_Lvl = Number(row.level || 1);

	if(char_Lvl <= 19)
	{
		// Below L20: strictly Heroic quests only (Epic/Legendary require Level 20 to enter!)
		if(tier !== "Heroic") { return true; }
		if(rule === "all_below") { return q_Lvl > Math.min(20, char_Lvl + (char_Lvl === 19 ? 1 : 0)); }
		const h_Cap = (rule === "hc_4_4") ? 4 : 2;
		const min_Base = Math.max(1, char_Lvl - h_Cap);
		// At L19, Heroic L20 quests (e.g. Dreaming Dark) are still enterable BEFORE taking L20!
		const max_Base = char_Lvl === 19 ? 20 : char_Lvl;
		return q_Lvl < min_Base || q_Lvl > max_Base;
	}

	// Character Level >= 20: Taking Level 20 permanently locks out ALL Heroic-tier quests (even L18–L20 Heroics!)
	if(tier === "Heroic") { return true; }
	if(rule === "hc_20_strict" && q_Lvl <= 20) { return true; }
	const max_Epic = (rule === "hc_20_strict" && char_Lvl === 20) ? 22 : Math.min(41, char_Lvl + 1);
	if(rule === "all_below") { return q_Lvl > max_Epic; }
	const e_Cap = (rule === "hc_2_2") ? 2 : 4;
	const min_Epic = Math.max(rule === "hc_20_strict" ? 21 : 20, char_Lvl - e_Cap);
	return q_Lvl < min_Epic || q_Lvl > max_Epic;
}

function update_HC_Transition_Warning_Pill()
{
	const warn_El = document.getElementById("vm_HC_Transition_Warn");
	if(!warn_El) { return; }
	const lvl = parseInt((document.getElementById("vm_HC_Char_Lvl_Inp") || {}).value || "1", 10) || 1;
	const rule = (document.getElementById("vm_HC_Cap_Select") || {}).value || "hc_2_4";
	if(lvl === 18 || lvl === 19)
	{
		warn_El.style.display = "inline-block";
		warn_El.classList.remove("is_Locked_L20");
		warn_El.textContent = lvl === 19 ? "⚠️ Hold L19! L20 locks ALL Heroics" : "⚠️ Approaching L20 Heroic Cutoff";
		warn_El.title = "Hardcore League Rule: Once you take Character Level 20, you are permanently locked out of ALL Heroic-tier quests — including Level 18, 19, and 20 Heroics (like The Dreaming Dark). Bank XP at Level 19 until you finish remaining Heroic favor!";
	}
	else if(lvl >= 20)
	{
		warn_El.style.display = "inline-block";
		warn_El.classList.add("is_Locked_L20");
		warn_El.textContent = rule === "hc_20_strict" ? "🔒 L20+: Heroics & Base L20 Locked" : "🔒 L20+: All Heroics Locked";
		warn_El.title = rule === "hc_20_strict"
			? "Strict L20 Lockout active: ALL Heroic quests AND Base Level 20 quests are excluded at Character Level 20+. Only Epic/Legendary Base L21+ within your cap are shown."
			: "Hardcore L20+ Lockout active: ALL Heroic-tier quests (including Heroic L18–L20) are locked out. Showing enterable Epic/Legendary quests (Base L20+ within your Epic cap).";
	}
	else
	{
		warn_El.style.display = "none";
	}
}

function toggle_VM_Filter_Table_To_Active_Hub()
{
	if(typeof active_Hub_Filter === "undefined") { return; }
	if(active_Hub_Filter === active_Hub_Map_Key)
	{
		active_Hub_Filter = "";
	}
	else
	{
		active_Hub_Filter = active_Hub_Map_Key;
	}
	filter_Table_Rows();
	if(typeof sync_View_Mode_Quick_Bar === "function") { sync_View_Mode_Quick_Bar(); }
}

function on_VM_Map_Terrain_Grid_Changed(is_Checked)
{
	const cb = document.getElementById("hm_Show_Terrain_Cb");
	if(cb) { cb.checked = Boolean(is_Checked); }
	if(is_Checked && active_Hub_Map_View_Layer !== "hub")
	{
		active_Hub_Map_View_Layer = "hub";
	}
	render_Hub_Map_Tab();
	sync_View_Mode_Quick_Bar();
}

function toggle_Table_Options_Beside_Map()
{
	const holder = document.getElementById("table_Options_Holder");
	const will_Expand = !(holder && holder.classList.contains("expanded_Element"));
	set_Table_Options_Expanded(will_Expand);
	sync_View_Mode_Quick_Bar();
}

function on_VM_Max_Combat_Difficulty_Changed(val)
{
	const main_MD = document.getElementById("filter_Max_Combat_Difficulty_Select");
	if(main_MD)
	{
		main_MD.value = String(val || "5");
		filter_Table_Rows();
	}
	sync_View_Mode_Quick_Bar();
}

function on_VM_HC_Level_Changed()
{
	const inp = document.getElementById("vm_HC_Char_Lvl_Inp");
	if(!inp) { return; }
	const lvl = Math.max(1, Math.min(36, parseInt(inp.value, 10) || 1));
	if(use_Level_Override_Checkbox_Element) { use_Level_Override_Checkbox_Element.checked = true; }
	if(level_Override_Input_Box_Element) { level_Override_Input_Box_Element.value = String(lvl); }
	if(typeof on_Level_Override_Changed === "function") { on_Level_Override_Changed(); }
}

function toggle_HC_Exclude_Raids_Filter()
{
	const raid_Cb = document.getElementById("filter_Raid_Checkbox");
	if(!raid_Cb) { return; }
	raid_Cb.checked = !raid_Cb.checked;
	filter_Table_Rows();
	sync_View_Mode_Quick_Bar();
}

function update_HC_Favor_Goal_Progress_Pill()
{
	const pill = document.getElementById("vm_HC_Favor_Progress");
	if(!pill) { return; }
	const goal = Math.max(100, Number((document.getElementById("vm_HC_Favor_Goal_Select") || {}).value || 1750));
	const f_Totals = (typeof compute_Favor_Totals === "function") ? compute_Favor_Totals() : { total_Earned: 0 };
	const earned = Math.round(Number(f_Totals.total_Earned || 0));
	let vis_Avail_Favor = 0;
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		if(table_Row_Elements[i] && !table_Row_Elements[i].classList.contains("is_Filtered"))
		{
			vis_Avail_Favor += Number(table_Body_Array[i].available_Favor || 0);
		}
	}
	const rem = Math.max(0, goal - earned);
	const pct = Math.min(100, Math.round((earned / goal) * 100));
	if(rem === 0)
	{
		pill.innerHTML = "<strong>✓ " + earned.toLocaleString() + " / " + goal.toLocaleString() + " Favor</strong> (Goal Reached!)";
		pill.classList.add("is_Goal_Met");
	}
	else
	{
		pill.innerHTML = "<strong>" + earned.toLocaleString() + " / " + goal.toLocaleString() + "</strong> (" + pct + "% · <strong>" + rem.toLocaleString() + "</strong> left · +" + Math.round(vis_Avail_Favor).toLocaleString() + " in view)";
		pill.classList.remove("is_Goal_Met");
	}
}

function apply_Hardcore_Favor_Cap_Window()
{
	const lvl_Inp = document.getElementById("vm_HC_Char_Lvl_Inp");
	const cap_Sel = document.getElementById("vm_HC_Cap_Select");
	const md_Sel = document.getElementById("vm_HC_Max_Diff_Select");
	const lvl = Math.max(1, Math.min(36, parseInt(lvl_Inp ? lvl_Inp.value : "4", 10) || 4));
	const rule = cap_Sel ? cap_Sel.value : "hc_2_4";

	// Compute exact tier & base-level window accounting for the L19 -> L20 Heroic/Epic Hardcore transition!
	let min_Lvl = 1;
	let max_Lvl = lvl;
	let allow_Heroic = false, allow_Epic = false, allow_Leg = false;
	if(lvl <= 19)
	{
		allow_Heroic = true;
		const h_Cap = (rule === "hc_4_4") ? 4 : 2;
		min_Lvl = (rule === "all_below") ? 1 : Math.max(1, lvl - h_Cap);
		max_Lvl = (lvl === 19) ? 20 : lvl; // Allow Heroic L20 quests at Char L19 before taking L20!
	}
	else
	{
		// Level 20+: ALL Heroic quests are strictly locked out!
		allow_Epic = true;
		allow_Leg = lvl >= 29;
		const e_Cap = (rule === "hc_2_2") ? 2 : 4;
		const epic_Floor = (rule === "hc_20_strict") ? 21 : 20;
		min_Lvl = (rule === "all_below") ? epic_Floor : Math.max(epic_Floor, lvl - e_Cap);
		max_Lvl = (rule === "hc_20_strict" && lvl === 20) ? 22 : Math.min(41, lvl + 1);
	}

	active_Hardcore_Lockout_Rule = { char_Lvl: lvl, rule: rule };

	if(use_Level_Override_Checkbox_Element) { use_Level_Override_Checkbox_Element.checked = true; }
	if(level_Override_Input_Box_Element) { level_Override_Input_Box_Element.value = String(lvl); }

	if(level_Lower_Limit_Input_Box_Element) { level_Lower_Limit_Input_Box_Element.value = String(min_Lvl); }
	if(level_Upper_Limit_Input_Box_Element) { level_Upper_Limit_Input_Box_Element.value = String(max_Lvl); }
	if(filter_Completed_Mode_Select_Element) { filter_Completed_Mode_Select_Element.value = "elite_plus"; }

	const raid_Cb = document.getElementById("filter_Raid_Checkbox");
	if(raid_Cb) { raid_Cb.checked = true; }
	const main_MD = document.getElementById("filter_Max_Combat_Difficulty_Select");
	const chosen_MD = (md_Sel && Number(md_Sel.value) < 5) ? md_Sel.value : "3";
	if(main_MD) { main_MD.value = chosen_MD; }
	if(md_Sel) { md_Sel.value = chosen_MD; }

	if(typeof adventure_Tier_Name_To_Checkbox_Element_Map !== "undefined")
	{
		for(const [k, cb] of adventure_Tier_Name_To_Checkbox_Element_Map.entries())
		{
			if(k === "Heroic") { cb.checked = !allow_Heroic; }
			else if(k === "Epic") { cb.checked = !allow_Epic; }
			else if(k === "Legendary") { cb.checked = !allow_Leg; }
		}
	}

	if(favor_Weight_Input_Box_Element) { favor_Weight_Input_Box_Element.value = "1"; }
	if(experience_Weight_Input_Box_Element) { experience_Weight_Input_Box_Element.value = "0"; }
	if(reaper_Experience_Weight_Input_Box_Element) { reaper_Experience_Weight_Input_Box_Element.value = "0"; }

	if(typeof on_Level_Override_Changed === "function") { on_Level_Override_Changed(); }
	else { update_Table_Columns("total_Weight, total_Weight_Over_Time"); }
	sort_Table_Descending_By_Column("total_Weight_Over_Time");
	sync_View_Mode_Quick_Bar();
	const tier_Lbl = lvl <= 19 ? "Heroic" : (allow_Leg ? "Epic/Leg (Heroics Locked)" : "Epic (Heroics Locked)");
	show_Toast_Message("Hardcore Safe Window: " + tier_Lbl + " Base L" + min_Lvl + "–" + max_Lvl + " (Max Diff ≤ " + chosen_MD + ", No Raids, Favor/min)");
}

function apply_View_Mode(mode_ID, from_User_Click = true)
{
	if(!VIEW_MODE_DEFINITIONS[mode_ID]) { mode_ID = "full"; }
	const prev_Mode = active_View_Mode;
	if(active_View_Mode === "full" && mode_ID !== "full")
	{
		saved_Full_Mode_Columns = capture_Current_Column_Visibility_Array();
	}
	active_View_Mode = mode_ID;
	const def = VIEW_MODE_DEFINITIONS[mode_ID];
	if(mode_ID === "full")
	{
		if(Array.isArray(saved_Full_Mode_Columns) && saved_Full_Mode_Columns.length === column_Properties.length)
		{
			apply_Batch_Column_Visibility(saved_Full_Mode_Columns);
		}
	}
	else
	{
		const col_Set = new Set(def.columns);
		apply_Batch_Column_Visibility(column_Properties.map((_, idx) => col_Set.has(idx)));
		if(from_User_Click)
		{
			set_Table_Options_Expanded(false);
		}
	}
	if(mode_ID === "map_mode")
	{
		set_Table_Options_Expanded(false);
		toggle_Inline_Hub_Map_Dock(true);
	}
	if(mode_ID === "loot_finder" && search_Item_Modifiers_Checkbox_Element && !search_Item_Modifiers_Checkbox_Element.checked)
	{
		search_Item_Modifiers_Checkbox_Element.checked = true;
	}
	render_View_Mode_Quick_Bar_HTML();
	sync_View_Mode_Quick_Bar();
	if(from_User_Click)
	{
		if(mode_ID === "loot_finder")
		{
			const inp = document.getElementById("vm_Loot_Search_Input");
			if(inp) { inp.focus(); }
		}
		show_Toast_Message("Switched to " + def.label + " mode");
		mark_State_Dirty();
	}
}

function init_View_Mode_UI()
{
	if(active_View_Mode !== "full")
	{
		set_Table_Options_Expanded(false);
	}
	const mount = document.getElementById("inline_Hub_Map_Mount");
	if(mount)
	{
		mount.classList.toggle("hm_Inline_Compact", !inline_Hub_Map_Tall);
		mount.classList.toggle("hm_Inline_Tall", inline_Hub_Map_Tall);
	}
	const h_Btn = document.getElementById("hm_Dock_Height_Btn");
	if(h_Btn) { h_Btn.textContent = inline_Hub_Map_Tall ? "↕ Compact View" : "↕ Tall View"; }
	if(active_View_Mode === "map_mode")
	{
		inline_Hub_Map_Expanded = true;
	}
	toggle_Inline_Hub_Map_Dock(Boolean(inline_Hub_Map_Expanded), true);
	render_View_Mode_Quick_Bar_HTML();
	sync_View_Mode_Quick_Bar();
}

function on_VM_Completed_Filter_Changed(val)
{
	if(filter_Completed_Mode_Select_Element)
	{
		filter_Completed_Mode_Select_Element.value = val;
		filter_Table_Rows();
	}
}

function on_VM_Timing_Profile_Changed(val)
{
	if(active_Timing_Profile_Dropdown_Element)
	{
		active_Timing_Profile_Dropdown_Element.value = val;
		switch_Active_Timing_Profile();
	}
}

function on_VM_Audit_Toggle_Changed(checked)
{
	if(!autocomplete_Adventures_On_Exit_Checkbox_Element) { return; }
	if(checked && (!character_Name_Input_Box_Element || character_Name_Input_Box_Element.value.trim() === ""))
	{
		autocomplete_Adventures_On_Exit_Checkbox_Element.checked = false;
		open_DDO_Audit_Setup_Section();
		show_Toast_Message("Enter your DDO character name & server to enable Live Autocomplete");
		sync_View_Mode_Quick_Bar();
		return;
	}
	autocomplete_Adventures_On_Exit_Checkbox_Element.checked = Boolean(checked);
	toggle_Location_Retrieval();
	sync_View_Mode_Quick_Bar();
}

function on_VM_Level_Override_Changed()
{
	const ov_Cb = document.getElementById("vm_Best_Lvl_Override_Cb");
	const ov_Inp = document.getElementById("vm_Best_Lvl_Override_Inp");
	if(ov_Inp && level_Override_Input_Box_Element)
	{
		level_Override_Input_Box_Element.value = ov_Inp.value;
		// Typing a level directly automatically activates override so the user sees instant feedback
		if(document.activeElement === ov_Inp && ov_Cb && !ov_Cb.checked)
		{
			ov_Cb.checked = true;
		}
	}
	if(ov_Cb && use_Level_Override_Checkbox_Element)
	{
		use_Level_Override_Checkbox_Element.checked = ov_Cb.checked;
	}
	on_Level_Settings_Changed();
	sync_View_Mode_Quick_Bar();
}

function on_VM_XP_Mode_Changed(val)
{
	const main_Sel = document.getElementById("xp_Weight_Mode_Select");
	if(main_Sel)
	{
		main_Sel.value = val;
		on_XP_Weight_Mode_Changed();
	}
}

function on_VM_Guide_Select_Changed(val)
{
	const main_Sel = document.getElementById("active_Guide_Select");
	if(main_Sel)
	{
		main_Sel.value = val;
		select_Active_Quest_Guide(val, false);
	}
}

function on_VM_Loot_Search_Input(val)
{
	if(search_Item_Modifiers_Checkbox_Element && !search_Item_Modifiers_Checkbox_Element.checked)
	{
		search_Item_Modifiers_Checkbox_Element.checked = true;
	}
	if(contains_Phrases_Input_Box_Element)
	{
		contains_Phrases_Input_Box_Element.value = val;
		schedule_Debounced_Filter_Rows();
	}
}

function on_VM_Set_Bonus_Changed(val)
{
	const main_Sel = document.getElementById("set_Bonus_Filter_Select");
	if(main_Sel)
	{
		main_Sel.value = val;
		on_Set_Bonus_Filter_Changed(val);
	}
}

function clear_Loot_Finder_Search()
{
	if(contains_Phrases_Input_Box_Element) { contains_Phrases_Input_Box_Element.value = ""; }
	if(does_Not_Contain_Phrases_Input_Box_Element) { does_Not_Contain_Phrases_Input_Box_Element.value = ""; }
	const ml_Min = document.getElementById("loot_ML_Min_Input");
	const ml_Max = document.getElementById("loot_ML_Max_Input");
	const slot_Sel = document.getElementById("loot_Slot_Filter_Select");
	if(ml_Min) { ml_Min.value = ""; }
	if(ml_Max) { ml_Max.value = ""; }
	if(slot_Sel) { slot_Sel.value = ""; }
	if(typeof clear_Set_Bonus_Filter === "function") { clear_Set_Bonus_Filter(); }
	if(wishlist_Filter_Only_Active) { toggle_Wishlist_Only_Filter(false); }
	filter_Table_Rows();
}

function sort_Table_Descending_By_Column(col_Name)
{
	const col_Idx = column_Name_To_Array_Index[col_Name];
	if(col_Idx === undefined || typeof sort_Table !== "function") { return; }
	column_Properties[col_Idx].ascending = -1;
	if(current_Sort_Selection === col_Idx) { column_Properties[col_Idx].ascending = 1; }
	sort_Table(col_Idx);
}

function apply_Best_Quests_For_Current_Level()
{
	const eff_Lvl = Math.max(1, Math.min(36, Math.round(typeof get_Effective_Level === "function" ? get_Effective_Level() : current_Character_Level)));
	const lo = Math.max(1, eff_Lvl - 2);
	const hi = Math.min(41, eff_Lvl + 2);
	const target_Tier = eff_Lvl < 20 ? "Heroic" : (eff_Lvl < 30 ? "Epic" : "Legendary");

	if(level_Lower_Limit_Input_Box_Element) { level_Lower_Limit_Input_Box_Element.value = String(lo); }
	if(level_Upper_Limit_Input_Box_Element) { level_Upper_Limit_Input_Box_Element.value = String(hi); }
	if(filter_Completed_Mode_Select_Element) { filter_Completed_Mode_Select_Element.value = "elite_plus"; }
	for(const [t_Name, cb] of adventure_Tier_Name_To_Checkbox_Element_Map.entries())
	{
		cb.checked = (t_Name !== target_Tier);
	}
	const skip_Types = new Set(["Raid", "Challenge", "Non-Adventure", "Adventure Area", "Seasonal / Event"]);
	for(const [type_Name, cb] of adventure_Type_Name_To_Checkbox_Element_Map.entries())
	{
		cb.checked = skip_Types.has(type_Name);
	}
	filter_Table_Rows();
	sort_Table_Descending_By_Column("total_Weight_Over_Time");
	show_Toast_Message("Showing best incomplete " + target_Tier + " quests for L" + eff_Lvl + " (L" + lo + "–L" + hi + ")");
}

function toggle_Heroic_Only_No_Epic_Filter()
{
	const currently_On = is_Heroic_Only_No_Epic_Filter_Active();
	if(currently_On)
	{
		for(const cb of available_Adventure_Tiers_Name_To_Checkbox_Element_Map.values())
		{
			cb.checked = false;
		}
		show_Toast_Message("Cleared Heroic-Only (No Epic/Leg) filter");
	}
	else
	{
		for(const [k, cb] of available_Adventure_Tiers_Name_To_Checkbox_Element_Map.entries())
		{
			cb.checked = (k !== "Heroic");
		}
		for(const [t_Name, cb] of adventure_Tier_Name_To_Checkbox_Element_Map.entries())
		{
			cb.checked = (t_Name !== "Heroic");
		}
		show_Toast_Message("Showing Heroic-Only quests (no Epic or Legendary versions)");
	}
	filter_Table_Rows();
}

function apply_Favor_Run_Quick_Setup()
{
	if(filter_Preset_Dropdown_Element)
	{
		filter_Preset_Dropdown_Element.value = "__favor_run__";
		apply_Selected_Filter_Preset();
	}
	sort_Table_Descending_By_Column("total_Weight_Over_Time");
	show_Toast_Message("Applied Favor Run weights, hid Elite+ completed quests, sorted by W/T");
}

function open_Favor_And_Patron_Breakpoints()
{
	set_Table_Options_Expanded(true);
	set_Options_Subsection_Expanded("goals_And_Favor_Section", true);
	if(typeof render_Goals_And_Favor_Panel === "function") { render_Goals_And_Favor_Panel(); }
	const el = document.getElementById("goals_And_Favor_Section");
	if(el) { el.scrollIntoView({ behavior: "smooth", block: "nearest" }); }
}

function open_DDO_Audit_Setup_Section()
{
	set_Table_Options_Expanded(true);
	set_Options_Subsection_Expanded("autocomplete_Section", true);
	if(character_Name_Input_Box_Element)
	{
		character_Name_Input_Box_Element.scrollIntoView({ behavior: "smooth", block: "nearest" });
		character_Name_Input_Box_Element.focus();
	}
}

function toggle_Skip_Often_Skipped_Tag()
{
	const cb = typeof quest_Tag_Name_To_Checkbox_Element_Map !== "undefined" ? quest_Tag_Name_To_Checkbox_Element_Map.get("Often Skipped") : null;
	if(!cb) { return; }
	cb.checked = !cb.checked;
	filter_Table_Rows();
	show_Toast_Message(cb.checked ? "Hiding quests tagged 'Often Skipped'" : "Showing quests tagged 'Often Skipped'");
}

/* ---------- 2. Live 66-Hour Raid Lockout Timers (2d 18h) ---------- */
const RAID_LOCKOUT_MS = 66 * 60 * 60 * 1000;
let raid_Timer_Bypasses = {}; // row_ID -> timestamp_Ms when bypassed

function format_Raid_Lockout_Short(ms)
{
	const rem_Min = Math.max(0, Math.ceil(ms / 60000));
	const d = Math.floor(rem_Min / 1440);
	const h = Math.floor((rem_Min % 1440) / 60);
	const m = rem_Min % 60;
	if(d > 0) { return d + "d " + h + "h"; }
	if(h > 0) { return h + "h " + m + "m"; }
	return m + "m";
}

function get_Raid_Lockout_Info(row)
{
	if(!row || row.adventure_Type !== "Raid")
	{
		return { on_Timer: false, remaining_Ms: 0, remaining_Short: "", unlocks_Text: "", last_Run_At: 0 };
	}
	const r_ID = get_Row_ID(row);
	const bypass_At = Number(raid_Timer_Bypasses[r_ID] || 0);
	const now_Ms = Date.now();
	let latest_Run_Ms = 0;

	if(Array.isArray(recent_Completions))
	{
		for(let i = 0; i < recent_Completions.length; i++)
		{
			const s = recent_Completions[i];
			const matches = (s.row_ID && s.row_ID === r_ID)
				|| (s.adventure_Name === row.adventure_Name && (!s.adventure_Tier || s.adventure_Tier === row.adventure_Tier));
			if(!matches) { continue; }
			const ts = typeof parse_Snapshot_Timestamp_Ms === "function" ? parse_Snapshot_Timestamp_Ms(s) : Number(s.timestamp_Ms || 0);
			if(Number.isFinite(ts) && ts > latest_Run_Ms) { latest_Run_Ms = ts; }
		}
	}

	if(latest_Run_Ms <= 0 || latest_Run_Ms <= bypass_At)
	{
		return { on_Timer: false, remaining_Ms: 0, remaining_Short: "", unlocks_Text: "", last_Run_At: latest_Run_Ms };
	}
	const expires_At = latest_Run_Ms + RAID_LOCKOUT_MS;
	const rem = expires_At - now_Ms;
	if(rem <= 0)
	{
		return { on_Timer: false, remaining_Ms: 0, remaining_Short: "", unlocks_Text: "", last_Run_At: latest_Run_Ms };
	}
	const dt = new Date(expires_At);
	const unlocks_Text = dt.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })
		+ " " + dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
	return {
		on_Timer: true,
		remaining_Ms: rem,
		remaining_Short: format_Raid_Lockout_Short(rem),
		unlocks_Text: unlocks_Text,
		last_Run_At: latest_Run_Ms
	};
}

function bypass_Raid_Lockout_Timer(row_ID)
{
	if(!row_ID) { return; }
	raid_Timer_Bypasses[row_ID] = Date.now();
	const idx = row_ID_To_Index_Map.get(row_ID);
	if(idx !== undefined && typeof refresh_Row_Action_Buttons === "function")
	{
		refresh_Row_Action_Buttons(idx);
	}
	render_Raid_Timers_Section();
	show_Toast_Message("Applied Raid Timer Bypass");
	mark_State_Dirty();
}

function render_Raid_Timers_Section()
{
	const tbody = document.getElementById("pl_Raid_Timers_Body");
	if(!tbody) { return; }
	const active = [];
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		if(r.adventure_Type !== "Raid") { continue; }
		const info = get_Raid_Lockout_Info(r);
		if(info.on_Timer)
		{
			active.push({ row: r, info: info });
		}
	}
	active.sort((a, b) => a.info.remaining_Ms - b.info.remaining_Ms);
	if(active.length === 0)
	{
		tbody.innerHTML = "<tr><td colspan = \"5\" style = \"text-align:center;padding:10px;\">No active 66-hour raid lockouts — all raids are off timer!</td></tr>";
		return;
	}
	tbody.innerHTML = active.map(item =>
	{
		const r = item.row;
		const inf = item.info;
		const r_ID = get_Row_ID(r);
		const safe_ID = escape_HTML_Attribute(r_ID).replace(/'/g, "\\'");
		const last_Dt = new Date(inf.last_Run_At);
		const last_Txt = last_Dt.toLocaleDateString([], { month: "short", day: "numeric" }) + " " + last_Dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
		return "<tr>"
			+ "<td><strong>" + escape_HTML_Attribute(r.adventure_Name) + "</strong> (" + r.adventure_Tier + " L" + r.level + ")</td>"
			+ "<td>" + escape_HTML_Attribute(last_Txt) + "</td>"
			+ "<td><span class = \"raid_Lockout_Badge\">🔒 " + escape_HTML_Attribute(inf.remaining_Short) + "</span></td>"
			+ "<td>" + escape_HTML_Attribute(inf.unlocks_Text) + "</td>"
			+ "<td><button type = \"button\" class = \"inline_Small_Button\" onclick = \"bypass_Raid_Lockout_Timer('" + safe_ID + "')\">Bypass Timer</button></td>"
			+ "</tr>";
	}).join("");
}

/* ---------- 3. Loot Finder ML Range & Item Slot Filter ---------- */
function get_Normalized_Item_Slot_Category(item_Obj, tt)
{
	if(item_Obj && item_Obj.item_Type === "Augment") { return "Augment"; }
	if(item_Obj && (item_Obj.item_Type === "Crafting_Ingredient" || item_Obj.item_Type === "Consumable" || item_Obj.item_Type === "Creature_Companion"))
	{
		return "Other";
	}
	const s = String((tt && tt.s) || "").trim();
	const t = String((tt && tt.t) || "").trim();
	const s_Low = s.toLowerCase();
	const t_Low = t.toLowerCase();

	if(s_Low === "head") { return "Head"; }
	if(s_Low === "eye") { return "Eye"; }
	if(s_Low === "neck") { return "Neck"; }
	if(s_Low === "trinket") { return "Trinket"; }
	if(s_Low === "back") { return "Back"; }
	if(s_Low === "wrist") { return "Wrist"; }
	if(s_Low === "hand") { return "Hand"; }
	if(s_Low === "waist") { return "Waist"; }
	if(s_Low === "feet") { return "Feet"; }
	if(s_Low === "finger") { return "Finger"; }
	if(s_Low === "armor" || /light armor|medium armor|heavy armor|clothing|docent|robe|outfit/i.test(t_Low)) { return "Armor"; }
	if(s_Low === "off hand" || /^(orb|large|tower|small|buckler|rune arm)$/i.test(t_Low) || /shield|rune arm/i.test(t_Low)) { return "Off Hand"; }
	if(s_Low === "one-handed" || s_Low === "simple") { return "One-Handed"; }
	if(s_Low === "two-handed") { return "Two-Handed"; }
	if(s_Low === "ranged" || s_Low === "thrown") { return "Ranged / Thrown"; }
	if(/quiver/i.test(t_Low)) { return "Quiver"; }
	if(/^(sun|moon|red|blue|yellow|green|orange|purple|colorless)$/i.test(t_Low) || /isle of dread:|augment/i.test(t_Low)) { return "Augment"; }
	return "Other";
}

function get_Active_Loot_ML_Slot_Filter()
{
	const min_El = document.getElementById("loot_ML_Min_Input");
	const max_El = document.getElementById("loot_ML_Max_Input");
	const slot_El = document.getElementById("loot_Slot_Filter_Select");
	const raw_Min = min_El ? String(min_El.value || "").trim() : "";
	const raw_Max = max_El ? String(max_El.value || "").trim() : "";
	const slot = slot_El ? String(slot_El.value || "").trim() : "";
	const min_ML = raw_Min !== "" && Number.isFinite(Number(raw_Min)) ? Number(raw_Min) : null;
	const max_ML = raw_Max !== "" && Number.isFinite(Number(raw_Max)) ? Number(raw_Max) : null;
	return { min_ML: min_ML, max_ML: max_ML, slot: slot, active: (min_ML !== null || max_ML !== null || slot !== "") };
}

function is_Row_Filtered_By_Item_ML_Or_Slot(row)
{
	const f = get_Active_Loot_ML_Slot_Filter();
	if(!f.active) { return false; }
	const items = Array.isArray(row.available_Items) ? row.available_Items : [];
	if(items.length === 0) { return true; }
	const has_TT = typeof ITEM_TOOLTIPS !== "undefined";
	const want_Set = (typeof active_Set_Bonus_Filter !== "undefined" && active_Set_Bonus_Filter) ? active_Set_Bonus_Filter : "";

	for(let i = 0; i < items.length; i++)
	{
		const it = items[i];
		const tt = (has_TT && it.item_Link) ? ITEM_TOOLTIPS[get_Item_Short_Key(it.item_Link)] : null;
		const ml = Number((tt && tt.ml !== undefined && tt.ml !== null && tt.ml !== "") ? tt.ml : it.item_Minimum_Level);
		if(f.min_ML !== null && (!Number.isFinite(ml) || ml < f.min_ML)) { continue; }
		if(f.max_ML !== null && (!Number.isFinite(ml) || ml > f.max_ML)) { continue; }
		if(f.slot !== "")
		{
			const cat = get_Normalized_Item_Slot_Category(it, tt);
			if(cat !== f.slot) { continue; }
		}
		if(want_Set && (!tt || tt.set !== want_Set)) { continue; }
		return false;
	}
	return true;
}

function get_Loot_ML_Slot_Summary_Pill_HTML()
{
	const f = get_Active_Loot_ML_Slot_Filter();
	if(!f.active) { return ""; }
	const parts = [];
	if(f.min_ML !== null || f.max_ML !== null)
	{
		parts.push("ML " + (f.min_ML !== null ? f.min_ML : "1") + "–" + (f.max_ML !== null ? f.max_ML : "36"));
	}
	if(f.slot) { parts.push(f.slot); }
	return "<span class = \"fs_Pill fs_Pill_Chain\">Loot: <strong>" + escape_HTML_Attribute(parts.join(" · ")) + "</strong> <button type = \"button\" class = \"fs_Pill_Clear_Btn\" onclick = \"clear_Loot_ML_Slot_Filter()\" title = \"Clear Item ML &amp; Slot filter\">✕</button></span>";
}

function clear_Loot_ML_Slot_Filter()
{
	const min_El = document.getElementById("loot_ML_Min_Input");
	const max_El = document.getElementById("loot_ML_Max_Input");
	const slot_El = document.getElementById("loot_Slot_Filter_Select");
	if(min_El) { min_El.value = ""; }
	if(max_El) { max_El.value = ""; }
	if(slot_El) { slot_El.value = ""; }
	filter_Table_Rows();
}

function on_VM_Loot_ML_Slot_Changed()
{
	const vm_Min = document.getElementById("vm_Loot_ML_Min");
	const vm_Max = document.getElementById("vm_Loot_ML_Max");
	const vm_Slot = document.getElementById("vm_Loot_Slot_Select");
	const min_El = document.getElementById("loot_ML_Min_Input");
	const max_El = document.getElementById("loot_ML_Max_Input");
	const slot_El = document.getElementById("loot_Slot_Filter_Select");
	if(min_El && vm_Min) { min_El.value = vm_Min.value; }
	if(max_El && vm_Max) { max_El.value = vm_Max.value; }
	if(slot_El && vm_Slot) { slot_El.value = vm_Slot.value; }
	filter_Table_Rows();
}

/* ---------- 4. Quest Tags Interactive Popover ---------- */
let quest_Tags_Popover_El = null;
let quest_Tags_Popover_Row_Index = -1;

function init_Quest_Tags_Popover()
{
	if(quest_Tags_Popover_El) { return; }
	const pop = document.createElement("div");
	pop.id = "quest_Tags_Popover";
	pop.className = "item_Value_Popover";
	pop.style.display = "none";
	pop.style.width = "300px";
	pop.innerHTML = ""
		+ "<div class = \"popover_Item_Title\" id = \"qt_Pop_Title\">Edit Quest Tags</div>"
		+ "<div id = \"qt_Pop_Checks\" style = \"display:grid;grid-template-columns:1fr 1fr;gap:4px 8px;max-height:210px;overflow-y:auto;margin:6px 0;\"></div>"
		+ "<div style = \"display:flex;gap:4px;margin-top:6px;\">"
		+ "<input type = \"text\" id = \"qt_Pop_Custom_Input\" class = \"filter_Text_Input\" style = \"flex:1;min-width:0;\" placeholder = \"Add custom tag…\" onkeydown = \"if(event.key==='Enter'){event.preventDefault();add_Custom_Quest_Tag_To_Row();}\">"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"add_Custom_Quest_Tag_To_Row()\">Add</button>"
		+ "</div>"
		+ "<div class = \"popover_Actions\" style = \"margin-top:8px;\">"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"reset_Row_Quest_Tags_To_Default()\">Reset Default</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"close_Quest_Tags_Popover()\">Done</button>"
		+ "</div>";
	document.body.appendChild(pop);
	quest_Tags_Popover_El = pop;

	document.addEventListener("mousedown", function(ev)
	{
		if(quest_Tags_Popover_El && quest_Tags_Popover_El.style.display !== "none")
		{
			if(!quest_Tags_Popover_El.contains(ev.target) && !(ev.target && ev.target.closest && ev.target.closest(".q_Tag_Edit_Btn")))
			{
				close_Quest_Tags_Popover();
			}
		}
	});
}

function close_Quest_Tags_Popover()
{
	if(quest_Tags_Popover_El) { quest_Tags_Popover_El.style.display = "none"; }
	quest_Tags_Popover_Row_Index = -1;
}

function render_Quest_Tags_Popover_Checkboxes()
{
	const box = document.getElementById("qt_Pop_Checks");
	const row = table_Body_Array[quest_Tags_Popover_Row_Index];
	if(!box || !row) { return; }
	const current_Set = new Set(Array.isArray(row.quest_Tags) ? row.quest_Tags : []);
	const all_Names = [];
	const seen = new Set();
	if(typeof QUEST_TAG_CATALOG !== "undefined")
	{
		for(let i = 0; i < QUEST_TAG_CATALOG.length; i++)
		{
			all_Names.push(QUEST_TAG_CATALOG[i].name);
			seen.add(QUEST_TAG_CATALOG[i].name);
		}
	}
	for(const t of current_Set)
	{
		if(!seen.has(t)) { all_Names.push(t); seen.add(t); }
	}
	box.innerHTML = all_Names.map(t =>
	{
		const safe_T = escape_HTML_Attribute(t).replace(/'/g, "\\'");
		const meta = (typeof QUEST_TAG_META_BY_NAME !== "undefined") ? QUEST_TAG_META_BY_NAME.get(t) : null;
		const tip = meta ? meta.tip : ("Custom tag: " + t);
		return "<label class = \"inline_Check_Label\" style = \"font-size:0.84em;\" title = \"" + escape_HTML_Attribute(tip) + "\"><input type = \"checkbox\" onchange = \"toggle_Quest_Tag_On_Row('" + safe_T + "', this.checked)\"" + (current_Set.has(t) ? " checked" : "") + "> " + escape_HTML_Attribute(t) + "</label>";
	}).join("");
}

function open_Quest_Tags_Popover(btn_El)
{
	if(!quest_Tags_Popover_El) { init_Quest_Tags_Popover(); }
	const row_Index = get_Row_Index_From_Element(btn_El);
	if(row_Index < 0 || !table_Body_Array[row_Index]) { return; }
	quest_Tags_Popover_Row_Index = row_Index;
	const row = table_Body_Array[row_Index];
	const title_El = document.getElementById("qt_Pop_Title");
	if(title_El) { title_El.textContent = "Tags — " + row.adventure_Name; }
	const custom_Inp = document.getElementById("qt_Pop_Custom_Input");
	if(custom_Inp) { custom_Inp.value = ""; }
	render_Quest_Tags_Popover_Checkboxes();

	quest_Tags_Popover_El.style.display = "block";
	const rect = btn_El.getBoundingClientRect();
	const pop_W = 310;
	const pop_H = quest_Tags_Popover_El.offsetHeight || 280;
	let left = rect.left + window.scrollX - 180;
	let top = rect.bottom + window.scrollY + 4;
	if(left < 10) { left = 10; }
	if(left + pop_W > window.scrollX + window.innerWidth - 10) { left = Math.max(10, window.scrollX + window.innerWidth - pop_W - 10); }
	if(top + pop_H > window.scrollY + window.innerHeight - 10) { top = Math.max(10, rect.top + window.scrollY - pop_H - 4); }
	quest_Tags_Popover_El.style.left = left + "px";
	quest_Tags_Popover_El.style.top = top + "px";
}

function apply_Updated_Row_Tags(row_Index, rebuild_Dynamic_Filters = false)
{
	const row = table_Body_Array[row_Index];
	const tr = table_Row_Elements[row_Index];
	if(!row || !tr) { return; }
	row._search_Text = build_Search_Text(row);
	const col_Idx = column_Name_To_Array_Index.quest_Tags;
	if(col_Idx !== undefined && tr.children[col_Idx])
	{
		tr.children[col_Idx].innerHTML = build_Quest_Tags_Cell_HTML(row);
	}
	delete row._auto_CD_Cache;
	const cd_Col = column_Name_To_Array_Index.combat_Difficulty;
	if(cd_Col !== undefined && tr.children[cd_Col] && typeof build_Combat_Difficulty_Cell_HTML === "function")
	{
		tr.children[cd_Col].innerHTML = build_Combat_Difficulty_Cell_HTML(row);
	}
	if(rebuild_Dynamic_Filters && typeof refresh_Dynamic_Filters_Preserving_Selections === "function")
	{
		refresh_Dynamic_Filters_Preserving_Selections();
	}
	if(typeof refresh_Row_Action_Buttons === "function") { refresh_Row_Action_Buttons(row_Index); }
	filter_Table_Rows();
	mark_State_Dirty();
}

function push_Quest_Tags_Undo_Snapshot(row_Index, label)
{
	const row = table_Body_Array[row_Index];
	if(!row) { return; }
	const row_ID = get_Row_ID(row);
	const prev_Tags = Array.isArray(row.quest_Tags) ? row.quest_Tags.slice() : [];
	push_Undo_Action(label, function()
	{
		const cur_Idx = get_Current_Row_Index_By_ID(row_ID);
		if(cur_Idx === -1) { return; }
		table_Body_Array[cur_Idx].quest_Tags = prev_Tags.slice();
		apply_Updated_Row_Tags(cur_Idx, true);
		if(quest_Tags_Popover_Row_Index === cur_Idx)
		{
			render_Quest_Tags_Popover_Checkboxes();
		}
	});
}

function toggle_Quest_Tag_On_Row(tag_Name, is_Checked)
{
	const row = table_Body_Array[quest_Tags_Popover_Row_Index];
	if(!row) { return; }
	if(!Array.isArray(row.quest_Tags)) { row.quest_Tags = []; }
	const idx = row.quest_Tags.indexOf(tag_Name);
	if((is_Checked && idx === -1) || (!is_Checked && idx !== -1))
	{
		push_Quest_Tags_Undo_Snapshot(quest_Tags_Popover_Row_Index, "Tag \"" + tag_Name + "\" on " + row.adventure_Name);
	}
	if(is_Checked && idx === -1) { row.quest_Tags.push(tag_Name); }
	else if(!is_Checked && idx !== -1) { row.quest_Tags.splice(idx, 1); }
	apply_Updated_Row_Tags(quest_Tags_Popover_Row_Index, false);
}

function add_Custom_Quest_Tag_To_Row()
{
	const inp = document.getElementById("qt_Pop_Custom_Input");
	const row = table_Body_Array[quest_Tags_Popover_Row_Index];
	if(!inp || !row) { return; }
	const clean = inp.value.trim();
	if(!clean) { return; }
	if(!Array.isArray(row.quest_Tags)) { row.quest_Tags = []; }
	if(!row.quest_Tags.includes(clean))
	{
		push_Quest_Tags_Undo_Snapshot(quest_Tags_Popover_Row_Index, "Add tag \"" + clean + "\" on " + row.adventure_Name);
		row.quest_Tags.push(clean);
		apply_Updated_Row_Tags(quest_Tags_Popover_Row_Index, true);
		render_Quest_Tags_Popover_Checkboxes();
	}
	inp.value = "";
}

function reset_Row_Quest_Tags_To_Default()
{
	const row = table_Body_Array[quest_Tags_Popover_Row_Index];
	if(!row) { return; }
	push_Quest_Tags_Undo_Snapshot(quest_Tags_Popover_Row_Index, "Reset tags on " + row.adventure_Name);
	const base = BASE_ROWS_BY_ID.get(get_Row_ID(row));
	row.quest_Tags = (base && Array.isArray(base.quest_Tags)) ? base.quest_Tags.slice() : [];
	apply_Updated_Row_Tags(quest_Tags_Popover_Row_Index, false);
	render_Quest_Tags_Popover_Checkboxes();
}

/* ---------- 5. Account-Wide / Multi-Life Past-Life Tracker ---------- */
let past_Lives_Counts = {}; // past_life_id -> 0..3
let past_Lives_Log = [];    // Array<{ date, id, name, category, linked_Name, profile_Name, runs_Count }>
let active_Past_Lives_Category = "heroic";

function get_All_Past_Life_Entries_Flat()
{
	const out = [];
	if(typeof PAST_LIVES_CATALOG === "undefined") { return out; }
	const cats = ["heroic", "racial", "iconic", "epic"];
	for(let c = 0; c < cats.length; c++)
	{
		const list = PAST_LIVES_CATALOG[cats[c]] || [];
		for(let i = 0; i < list.length; i++)
		{
			out.push(Object.assign({ category: cats[c] }, list[i]));
		}
	}
	return out;
}

function get_Past_Life_By_ID(pl_ID)
{
	return get_All_Past_Life_Entries_Flat().find(e => e.id === pl_ID) || null;
}

function get_Past_Lives_State_For_Save()
{
	const clean_Counts = {};
	for(const k of Object.keys(past_Lives_Counts))
	{
		const v = Math.max(0, Math.min(3, Math.round(Number(past_Lives_Counts[k] || 0))));
		if(v > 0) { clean_Counts[k] = v; }
	}
	return {
		counts: clean_Counts,
		log: past_Lives_Log.slice(0, 300)
	};
}

function restore_Past_Lives_State_From_Save(saved_PL)
{
	if(!saved_PL || typeof saved_PL !== "object") { return; }
	past_Lives_Counts = (saved_PL.counts && typeof saved_PL.counts === "object")
		? Object.assign({}, saved_PL.counts)
		: {};
	past_Lives_Log = Array.isArray(saved_PL.log) ? saved_PL.log.slice(0, 300) : [];
}

function adjust_Past_Life_Stack(pl_ID, delta)
{
	const entry = get_Past_Life_By_ID(pl_ID);
	if(!entry) { return; }
	const prev = Math.max(0, Math.min(entry.max, Number(past_Lives_Counts[pl_ID] || 0)));
	const next = Math.max(0, Math.min(entry.max, prev + delta));
	if(next === prev) { return; }
	if(next === 0) { delete past_Lives_Counts[pl_ID]; }
	else { past_Lives_Counts[pl_ID] = next; }
	render_Past_Lives_Tab();
	mark_State_Dirty();
}

function switch_Past_Lives_Category(cat)
{
	active_Past_Lives_Category = cat || "heroic";
	const cats = ["heroic", "racial", "iconic", "epic", "log"];
	for(let i = 0; i < cats.length; i++)
	{
		const btn = document.getElementById("pl_PL_Cat_" + cats[i]);
		if(btn) { btn.classList.toggle("primary_Action_Btn", cats[i] === active_Past_Lives_Category); }
	}
	render_Past_Lives_Tab();
}

function compute_Past_Lives_Category_Summary(cat)
{
	const list = (typeof PAST_LIVES_CATALOG !== "undefined" && PAST_LIVES_CATALOG[cat]) ? PAST_LIVES_CATALOG[cat] : [];
	let earned = 0;
	let max_Total = 0;
	let at_Least_One = 0;
	let maxed = 0;
	for(let i = 0; i < list.length; i++)
	{
		const v = Math.max(0, Math.min(list[i].max, Number(past_Lives_Counts[list[i].id] || 0)));
		earned += v;
		max_Total += list[i].max;
		if(v >= 1) { at_Least_One++; }
		if(v >= list[i].max) { maxed++; }
	}
	return { earned: earned, max_Total: max_Total, at_Least_One: at_Least_One, maxed: maxed, distinct_Total: list.length };
}

function render_Past_Lives_Tab()
{
	const sum_El = document.getElementById("pl_Past_Lives_Summary");
	const grid_El = document.getElementById("pl_Past_Lives_Grid");
	if(!grid_El || typeof PAST_LIVES_CATALOG === "undefined") { return; }

	const h = compute_Past_Lives_Category_Summary("heroic");
	const r = compute_Past_Lives_Category_Summary("racial");
	const ic = compute_Past_Lives_Category_Summary("iconic");
	const e = compute_Past_Lives_Category_Summary("epic");
	const total_Earned = h.earned + r.earned + ic.earned + e.earned;
	const total_Max = h.max_Total + r.max_Total + ic.max_Total + e.max_Total;

	const h_Comp = h.at_Least_One >= h.distinct_Total ? " ✓ Completionist" : (" (" + h.at_Least_One + "/" + h.distinct_Total + " classes)");
	const r_Comp = r.maxed >= r.distinct_Total ? " ✓ Racial Comp" : (" (" + r.maxed + "/" + r.distinct_Total + " ×3)");
	const e_Comp = e.maxed >= e.distinct_Total ? " ✓ Triple Epic" : "";

	if(sum_El)
	{
		sum_El.innerHTML = ""
			+ "<span>Total Past Lives: <strong>" + total_Earned + " / " + total_Max + "</strong></span>"
			+ "<span>Heroic: <strong>" + h.earned + "/" + h.max_Total + "</strong>" + h_Comp + "</span>"
			+ "<span>Racial: <strong>" + r.earned + "/" + r.max_Total + "</strong>" + r_Comp + "</span>"
			+ "<span>Iconic: <strong>" + ic.earned + "/" + ic.max_Total + "</strong></span>"
			+ "<span>Epic: <strong>" + e.earned + "/" + e.max_Total + "</strong>" + e_Comp + "</span>";
	}

	if(active_Past_Lives_Category === "log")
	{
		if(past_Lives_Log.length === 0)
		{
			grid_El.innerHTML = "<div style = \"grid-column:1/-1;padding:14px;text-align:center;opacity:0.8;\">No reincarnations logged yet. Choose a Past Life inside <strong>Start New Life (TR/ETR)</strong> to log each completed life automatically!</div>";
			return;
		}
		grid_El.innerHTML = "<div style = \"grid-column:1/-1;\"><table class = \"history_Table\"><thead><tr><th>Date</th><th>Category</th><th>Past Life Earned</th><th>Character Profile</th><th>Runs Logged</th></tr></thead><tbody>"
			+ past_Lives_Log.map(entry =>
				"<tr><td>" + escape_HTML_Attribute(entry.date || "-") + "</td>"
				+ "<td>" + escape_HTML_Attribute((entry.category || "").toUpperCase()) + "</td>"
				+ "<td><strong>" + escape_HTML_Attribute(entry.name || "-") + "</strong>" + (entry.linked_Name ? (" + " + escape_HTML_Attribute(entry.linked_Name)) : "") + "</td>"
				+ "<td>" + escape_HTML_Attribute(entry.profile_Name || "-") + "</td>"
				+ "<td>" + Number(entry.runs_Count || 0) + "</td></tr>"
			).join("")
			+ "</tbody></table></div>";
		return;
	}

	const list = PAST_LIVES_CATALOG[active_Past_Lives_Category] || [];
	grid_El.innerHTML = list.map(item =>
	{
		const count = Math.max(0, Math.min(item.max, Number(past_Lives_Counts[item.id] || 0)));
		const cls = "pl_PL_Card" + (count >= item.max ? " is_Maxed" : (count > 0 ? " is_Partial" : ""));
		const safe_ID = escape_HTML_Attribute(item.id).replace(/'/g, "\\'");
		const sphere_Badge = item.sphere ? (" <span class = \"pl_PL_Sphere_Tag\">" + escape_HTML_Attribute(item.sphere) + "</span>") : "";
		return "<div class = \"" + cls + "\">"
			+ "<div class = \"pl_PL_Card_Top\">"
			+ "<span class = \"pl_PL_Name\">" + escape_HTML_Attribute(item.name) + sphere_Badge + "</span>"
			+ "<span class = \"pl_PL_Stepper\">"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"adjust_Past_Life_Stack('" + safe_ID + "', -1)\">−</button>"
			+ "<span class = \"pl_PL_Count\">" + count + "/" + item.max + "</span>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"adjust_Past_Life_Stack('" + safe_ID + "', 1)\">+</button>"
			+ "</span></div>"
			+ "<div class = \"pl_PL_Bonus\">" + escape_HTML_Attribute(item.bonus) + "</div>"
			+ "</div>";
	}).join("");
}

function populate_New_Life_Past_Life_Dropdown()
{
	const sel = document.getElementById("nl_Past_Life_Select");
	if(!sel || typeof PAST_LIVES_CATALOG === "undefined") { return; }
	sel.replaceChildren();
	const blank = document.createElement("option");
	blank.value = "";
	blank.textContent = "(Don't record a past life)";
	sel.appendChild(blank);

	const groups = [
		{ key: "heroic", label: "Heroic Class Past Lives" },
		{ key: "racial", label: "Racial Past Lives" },
		{ key: "iconic", label: "Iconic Past Lives" },
		{ key: "epic",   label: "Epic Past Lives" }
	];
	for(let g = 0; g < groups.length; g++)
	{
		const og = document.createElement("optgroup");
		og.label = groups[g].label;
		const list = PAST_LIVES_CATALOG[groups[g].key] || [];
		for(let i = 0; i < list.length; i++)
		{
			const it = list[i];
			const cur = Number(past_Lives_Counts[it.id] || 0);
			const opt = document.createElement("option");
			opt.value = it.id;
			opt.textContent = it.name + (it.sphere ? (" [" + it.sphere + "]") : "") + " (" + cur + "/" + it.max + ")";
			og.appendChild(opt);
		}
		sel.appendChild(og);
	}
	on_New_Life_Past_Life_Selected();
}

function on_New_Life_Past_Life_Selected()
{
	const sel = document.getElementById("nl_Past_Life_Select");
	const row_El = document.getElementById("nl_Iconic_Linked_Row");
	const name_El = document.getElementById("nl_Iconic_Linked_Class_Name");
	if(!sel || !row_El) { return; }
	const entry = get_Past_Life_By_ID(sel.value);
	if(entry && entry.linked_Class)
	{
		const linked = get_Past_Life_By_ID(entry.linked_Class);
		row_El.style.display = "flex";
		if(name_El) { name_El.textContent = linked ? linked.name : ""; }
	}
	else
	{
		row_El.style.display = "none";
	}
}

function record_Completed_Past_Life_From_Reset(pl_ID, grant_Linked_Class = true)
{
	const entry = get_Past_Life_By_ID(pl_ID);
	if(!entry) { return; }
	const prev = Math.max(0, Math.min(entry.max, Number(past_Lives_Counts[pl_ID] || 0)));
	past_Lives_Counts[pl_ID] = Math.min(entry.max, prev + 1);
	let linked_Name = "";
	if(grant_Linked_Class && entry.linked_Class)
	{
		const linked = get_Past_Life_By_ID(entry.linked_Class);
		if(linked)
		{
			const l_Prev = Math.max(0, Math.min(linked.max, Number(past_Lives_Counts[linked.id] || 0)));
			past_Lives_Counts[linked.id] = Math.min(linked.max, l_Prev + 1);
			linked_Name = linked.name;
		}
	}
	const prof_Obj = typeof profiles_List !== "undefined" ? profiles_List.find(p => p.id === active_Profile_ID) : null;
	const runs_Done = table_Body_Array.filter(r => r.completed === true).length;
	const today = new Date().toISOString().slice(0, 10);
	past_Lives_Log.unshift({
		date: today,
		id: entry.id,
		name: entry.name,
		category: entry.category,
		linked_Name: linked_Name,
		profile_Name: prof_Obj ? prof_Obj.name : "Default Character",
		runs_Count: runs_Done
	});
	show_Toast_Message("Recorded Past Life: " + entry.name + (linked_Name ? (" + " + linked_Name) : ""));
}
