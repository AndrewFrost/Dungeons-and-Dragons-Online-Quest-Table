/* Planners & Dashboards: Saga Banking, XP Curve Simulator, Loot Wishlist & 7-Day Ransack Monitor, Set Bonus Filter, Session Pace & TR ETA, Undo Stack, Keyboard Shortcuts, Timing Profile Sharing, Quick-Start Banner & GitHub Issue Reporter */

let claimed_Sagas_This_Life = {}; // saga_Key -> { claimed_At, tier, xp }
let wishlisted_Item_Keys = []; // Array<string> of item_Key (e.g. "item name||ml")
let wishlist_Filter_Only_Active = false;
let active_Set_Bonus_Filter = "";
let live_LFM_Filter_Only_Active = false;

let undo_History_Stack = [];
const MAX_UNDO_STACK_SIZE = 60;
let is_Performing_Undo = false;
let toast_Hide_Timer_ID = null;

const GITHUB_ISSUES_BASE_URL = "https://github.com/AndrewFrost/Dungeons-and-Dragons-Online-Quest-Table/issues/new";

const DIFFICULTY_RANK_FOR_SAGA = {
	"Casual": 1,
	"Normal": 2,
	"Hard": 3,
	"Elite": 4,
	"Reaper": 5
};

/* ---------- Toast Notification & Undo Stack ---------- */
function show_Toast_Message(msg, duration_Ms = 2800)
{
	let el = document.getElementById("global_Toast_Banner");
	if(!el)
	{
		el = document.createElement("div");
		el.id = "global_Toast_Banner";
		document.body.appendChild(el);
	}
	el.textContent = String(msg || "");
	el.classList.add("is_Visible");
	if(toast_Hide_Timer_ID) { clearTimeout(toast_Hide_Timer_ID); }
	toast_Hide_Timer_ID = setTimeout(function()
	{
		el.classList.remove("is_Visible");
	}, duration_Ms);
}

function get_Current_Row_Index_By_ID(row_ID)
{
	if(!row_ID) { return -1; }
	if(typeof row_ID_To_Index_Map !== "undefined" && row_ID_To_Index_Map.has(row_ID))
	{
		const idx = row_ID_To_Index_Map.get(row_ID);
		if(table_Body_Array[idx] && get_Row_ID(table_Body_Array[idx]) === row_ID)
		{
			return idx;
		}
	}
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		if(get_Row_ID(table_Body_Array[i]) === row_ID)
		{
			return i;
		}
	}
	return -1;
}

function update_Undo_Button_UI()
{
	const btn = document.getElementById("top_Undo_Button");
	if(!btn) { return; }
	if(undo_History_Stack.length > 0)
	{
		const top = undo_History_Stack[undo_History_Stack.length - 1];
		btn.title = "Undo: " + top.label + " (Ctrl+Z · " + undo_History_Stack.length + " saved)";
	}
	else
	{
		btn.title = "Nothing to undo (Ctrl+Z)";
	}
}

function push_Undo_Action(label, undo_Fn)
{
	if(is_Performing_Undo) { return; }
	if(typeof undo_Fn !== "function") { return; }
	const prev_Map_Start = (typeof active_Hub_Map_Custom_Start_Pt !== "undefined" && active_Hub_Map_Custom_Start_Pt)
		? Object.assign({}, active_Hub_Map_Custom_Start_Pt)
		: null;
	const capture_Map_Start = typeof is_Hub_Map_Modal_Open === "function" && is_Hub_Map_Modal_Open();
	undo_History_Stack.push({
		label: String(label || "Last change"),
		undo: undo_Fn,
		ts: Date.now(),
		has_Map_Start: capture_Map_Start,
		prev_Map_Start: prev_Map_Start
	});
	if(undo_History_Stack.length > MAX_UNDO_STACK_SIZE)
	{
		undo_History_Stack.shift();
	}
	update_Undo_Button_UI();
}

function perform_Undo()
{
	if(undo_History_Stack.length === 0)
	{
		show_Toast_Message("Nothing to undo.", 1600);
		return;
	}
	const entry = undo_History_Stack.pop();
	is_Performing_Undo = true;
	try
	{
		entry.undo();
		if(entry.has_Map_Start && typeof active_Hub_Map_Custom_Start_Pt !== "undefined")
		{
			active_Hub_Map_Custom_Start_Pt = entry.prev_Map_Start ? Object.assign({}, entry.prev_Map_Start) : null;
		}
		else if(typeof active_Hub_Map_Custom_Start_Pt !== "undefined" && active_Hub_Map_Custom_Start_Pt && active_Hub_Map_Custom_Start_Pt.source_Quest)
		{
			const sq = active_Hub_Map_Custom_Start_Pt.source_Quest;
			const sq_Name = String(typeof sq === "string" ? sq : (sq.name || "")).toLowerCase();
			const match_Row = sq_Name ? table_Body_Array.find(r => String(r.adventure_Name || "").toLowerCase() === sq_Name) : null;
			if(match_Row && match_Row.completed !== true)
			{
				active_Hub_Map_Custom_Start_Pt = null;
			}
		}
		if(typeof is_Hub_Map_Modal_Open === "function" && is_Hub_Map_Modal_Open() && typeof render_Hub_Map_Tab === "function")
		{
			render_Hub_Map_Tab();
		}
		show_Toast_Message("Undid: " + entry.label);
		mark_State_Dirty();
	}
	catch(err)
	{
		console.warn("Undo failed:", err);
		show_Toast_Message("Could not undo last action.");
	}
	finally
	{
		is_Performing_Undo = false;
		update_Undo_Button_UI();
	}
}

/* ---------- Global Keyboard Shortcuts ---------- */
function init_Global_Keyboard_Shortcuts()
{
	document.addEventListener("keydown", function(ev)
	{
		const tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toUpperCase() : "";
		const inp_Type = (tag === "INPUT" && ev.target.type) ? String(ev.target.type).toLowerCase() : "";
		const is_Text_Input = tag === "INPUT" && !["checkbox", "radio", "button", "submit", "reset", "range"].includes(inp_Type);
		const is_Typing = is_Text_Input || tag === "TEXTAREA" || tag === "SELECT" || (ev.target && ev.target.isContentEditable);

		if(ev.key === "Escape")
		{
			let closed_Any = false;
			const close_Fns = [
				typeof close_Planners_Modal === "function" ? close_Planners_Modal : null,
				typeof close_Quest_Guides_Modal === "function" ? close_Quest_Guides_Modal : null,
				typeof close_Custom_Entry_Modal === "function" ? close_Custom_Entry_Modal : null,
				typeof close_Edit_Snapshot_Modal === "function" ? close_Edit_Snapshot_Modal : null,
				typeof close_Completion_History_Modal === "function" ? close_Completion_History_Modal : null,
				typeof close_New_Life_Modal === "function" ? close_New_Life_Modal : null,
				typeof close_Help_Legend_Modal === "function" ? close_Help_Legend_Modal : null,
				typeof close_Chest_Drop_Modal === "function" ? close_Chest_Drop_Modal : null,
				typeof close_Item_Inspector_Modal === "function" ? close_Item_Inspector_Modal : null,
				typeof close_Travel_Access_Modal === "function" ? close_Travel_Access_Modal : null,
				typeof close_Puzzle_Solver_Modal === "function" ? close_Puzzle_Solver_Modal : null,
				typeof close_Row_Difficulty_Popover === "function" ? close_Row_Difficulty_Popover : null,
				typeof close_Item_Value_Popover === "function" ? close_Item_Value_Popover : null,
				typeof close_Monster_Kills_Popover === "function" ? close_Monster_Kills_Popover : null,
				typeof close_Quest_Tags_Popover === "function" ? close_Quest_Tags_Popover : null,
				typeof close_Experience_Modifiers_Popover === "function" ? close_Experience_Modifiers_Popover : null,
				typeof close_Combat_Difficulty_Popover === "function" ? close_Combat_Difficulty_Popover : null,
				typeof close_Collectables_Popover === "function" ? close_Collectables_Popover : null
			];
			const modal_Ids = [
				"planners_Modal", "quest_Guides_Modal", "custom_Entry_Modal",
				"edit_Snapshot_Modal", "completion_History_Modal", "new_Life_Modal", "help_Legend_Modal",
				"chest_Drop_Modal", "item_Inspector_Modal", "travel_Access_Modal", "puzzle_Solver_Modal"
			];
			for(let i = 0; i < modal_Ids.length; i++)
			{
				const m = document.getElementById(modal_Ids[i]);
				if(m && m.style.display !== "none")
				{
					closed_Any = true;
				}
			}
			for(let i = 0; i < close_Fns.length; i++)
			{
				if(close_Fns[i]) { close_Fns[i](); }
			}
			if(closed_Any) { ev.preventDefault(); }
			return;
		}

		if((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && ev.key.toLowerCase() === "z" && !is_Typing)
		{
			ev.preventDefault();
			perform_Undo();
			return;
		}

		if(ev.key === "/" && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !is_Typing)
		{
			ev.preventDefault();
			if(active_View_Mode === "loot_finder")
			{
				const vm_Search = document.getElementById("vm_Loot_Search_Input");
				if(vm_Search)
				{
					vm_Search.focus();
					vm_Search.select();
					return;
				}
			}
			set_Table_Options_Expanded(true);
			set_Options_Subsection_Expanded("filters_Section", true);
			const search_El = document.getElementById("contains_Phrases_Input_Box");
			if(search_El)
			{
				search_El.focus();
				search_El.select();
				search_El.scrollIntoView({ behavior: "smooth", block: "center" });
			}
		}
	});
}

/* ---------- One-Click GitHub Data Issue Reporter ---------- */
function build_Report_Data_Issue_URL(row = null)
{
	if(!row)
	{
		const title = encodeURIComponent("[Data Issue] ");
		const body = encodeURIComponent("## Quest / Item Affected\n- Quest / Pack:\n- Field (XP / Drop Rate / Time / Monster Manual / Other):\n\n## Expected vs. Current Value\n- Current:\n- Expected:\n\n## Source (DDO Wiki / In-game verification)\n");
		return GITHUB_ISSUES_BASE_URL + "?title=" + title + "&body=" + body;
	}
	const title = encodeURIComponent("[Data] " + row.adventure_Tier + " L" + row.level + " " + row.adventure_Name);
	const body_Lines = [
		"## Quest Info",
		"- **Quest:** " + row.adventure_Tier + " — " + row.adventure_Name + " (Level " + row.level + ")",
		"- **Pack / Location:** " + (row.adventure_Pack || "-") + " / " + (row.location || "-"),
		"- **Current Base XP:** " + Number(row.base_Experience || 0).toLocaleString(),
		"- **Current Base / Travel Time:** " + ((row.base_Time && row.base_Time.Default) || 0) + "m / " + ((row.travel_Time && row.travel_Time.Default) || 0) + "m",
		"- **Wiki Link:** " + (row.adventure_Link || "-"),
		"",
		"## What Needs Fixing?",
		"- Field (XP / Chest Drop Rate / Optionals / Timing / Monsters / Notes):",
		"- Observed in-game / Wiki value:"
	];
	return GITHUB_ISSUES_BASE_URL + "?title=" + title + "&body=" + encodeURIComponent(body_Lines.join("\n"));
}

function open_Report_Data_Issue_For_Row(row_Index)
{
	const row = (row_Index >= 0 && table_Body_Array[row_Index]) ? table_Body_Array[row_Index] : null;
	window.open(build_Report_Data_Issue_URL(row), "_blank", "noopener");
}

/* ---------- Timing Profile Share / Import (DDO-TIMING-PROFILE-V1:) ---------- */
const TIMING_PROFILE_SHARE_PREFIX = "DDO-TIMING-PROFILE-V1:";
function export_Active_Timing_Profile_Code()
{
	const prof = active_Timing_Profile_Name || "Default";
	const times = {};
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		const id = get_Row_ID(r);
		const bt = (r.base_Time && r.base_Time[prof] !== undefined) ? Number(r.base_Time[prof]) : Number((r.base_Time && r.base_Time.Default) || 0);
		const tt = (r.travel_Time && r.travel_Time[prof] !== undefined) ? Number(r.travel_Time[prof]) : Number((r.travel_Time && r.travel_Time.Default) || 0);
		const base_Row = BASE_ROWS_BY_ID.get(id);
		const def_Bt = base_Row && base_Row.base_Time ? Number(base_Row.base_Time.Default || 0) : null;
		const def_Tt = base_Row && base_Row.travel_Time ? Number(base_Row.travel_Time.Default || 0) : null;
		if(prof !== "Default" || bt !== def_Bt || tt !== def_Tt)
		{
			times[id] = [Number(bt.toFixed(3)), Number(tt.toFixed(3))];
		}
	}
	const payload = { v: 1, name: prof, times: times };
	const json_Str = JSON.stringify(payload);
	const bytes = new TextEncoder().encode(json_Str);
	let bin = "";
	for(let i = 0; i < bytes.length; i++) { bin += String.fromCharCode(bytes[i]); }
	const code = TIMING_PROFILE_SHARE_PREFIX + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

	const out_El = document.getElementById("timing_Profile_Share_Textarea");
	if(out_El) { out_El.value = code; }
	if(navigator.clipboard && navigator.clipboard.writeText)
	{
		navigator.clipboard.writeText(code).then(
			() => show_Toast_Message("Copied timing profile \"" + prof + "\" (" + Object.keys(times).length + " quests) to clipboard!"),
			() => show_Toast_Message("Timing profile code generated in box below.")
		);
	}
	else
	{
		show_Toast_Message("Timing profile code generated in box below.");
	}
}

function import_Timing_Profile_From_Code()
{
	const inp_El = document.getElementById("timing_Profile_Share_Textarea");
	const raw = inp_El ? inp_El.value.trim() : "";
	if(!raw)
	{
		window.alert("Paste a " + TIMING_PROFILE_SHARE_PREFIX + " timing profile code first.");
		return;
	}
	try
	{
		let obj = null;
		let b64_Payload = "";
		if(raw.startsWith(TIMING_PROFILE_SHARE_PREFIX))
		{
			b64_Payload = raw.slice(TIMING_PROFILE_SHARE_PREFIX.length);
		}
		else if(raw.startsWith("DDOTIME1:"))
		{
			b64_Payload = raw.slice("DDOTIME1:".length);
		}
		if(b64_Payload)
		{
			let b64 = b64_Payload.replace(/-/g, "+").replace(/_/g, "/");
			while(b64.length % 4 !== 0) { b64 += "="; }
			const bin = atob(b64);
			const bytes = new Uint8Array(bin.length);
			for(let i = 0; i < bin.length; i++) { bytes[i] = bin.charCodeAt(i); }
			obj = JSON.parse(new TextDecoder().decode(bytes));
		}
		else
		{
			obj = JSON.parse(raw);
		}
		if(!obj || !obj.times || typeof obj.times !== "object")
		{
			throw new Error("Missing timing map.");
		}
		let prof_Name = String(obj.name || "Imported Profile").trim();
		if(prof_Name === "Default") { prof_Name = "Imported Default"; }
		if(timing_Profile_Names.includes(prof_Name))
		{
			if(!window.confirm("Timing profile \"" + prof_Name + "\" already exists. Overwrite its times?"))
			{
				prof_Name = prof_Name + " (Imported)";
			}
		}
		if(!timing_Profile_Names.includes(prof_Name))
		{
			timing_Profile_Names.push(prof_Name);
		}
		let applied = 0;
		for(let i = 0; i < table_Body_Array.length; i++)
		{
			const r = table_Body_Array[i];
			const id = get_Row_ID(r);
			const pair = obj.times[id];
			if(Array.isArray(pair) && pair.length >= 2)
			{
				r.base_Time[prof_Name] = Number(pair[0]);
				r.travel_Time[prof_Name] = Number(pair[1]);
				applied++;
			}
			else
			{
				r.base_Time[prof_Name] = Number((r.base_Time && r.base_Time.Default) || 0);
				r.travel_Time[prof_Name] = Number((r.travel_Time && r.travel_Time.Default) || 0);
			}
		}
		active_Timing_Profile_Name = prof_Name;
		if(typeof populate_Timing_Profile_Dropdown_Options === "function")
		{
			populate_Timing_Profile_Dropdown_Options();
		}
		const dd = document.getElementById("active_Timing_Profile_Dropdown");
		if(dd) { dd.value = prof_Name; }
		if(typeof refresh_Timing_Columns_For_All_Rows === "function")
		{
			refresh_Timing_Columns_For_All_Rows();
		}
		else
		{
			update_Table_Columns("total_Weight, total_Weight_Over_Time");
			filter_Table_Rows();
		}
		mark_State_Dirty();
		show_Toast_Message("Imported timing profile \"" + prof_Name + "\" (" + applied + " custom quest times)!");
	}
	catch(err)
	{
		window.alert("Could not parse timing profile code: " + err.message);
	}
}

/* ---------- 2c. Set Bonus Extractor & Filter ---------- */
let set_Bonus_Names_Cache = [];
let set_Bonus_To_Row_IDs_Map = new Map();

function extract_Set_Bonuses_From_Tooltip(tt)
{
	if(!tt || !Array.isArray(tt.e)) { return []; }
	const found = [];
	for(let i = 0; i < tt.e.length; i++)
	{
		const line = String(tt.e[i] || "");
		if(line.startsWith("Set: "))
		{
			const name = line.slice(5).trim();
			if(name && !found.includes(name)) { found.push(name); }
		}
		else if(line.startsWith("Crafting: ") && line.includes("Set Bonus"))
		{
			const name = line.slice(10).trim();
			if(name && !found.includes(name)) { found.push(name); }
		}
	}
	return found;
}

function build_Set_Bonus_Index()
{
	set_Bonus_To_Row_IDs_Map = new Map();
	if(typeof ITEM_TOOLTIPS === "undefined")
	{
		set_Bonus_Names_Cache = [];
		return;
	}
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		const items = row.available_Items || [];
		if(items.length === 0) { continue; }
		const r_ID = get_Row_ID(row);
		const row_Sets = new Set();
		for(let j = 0; j < items.length; j++)
		{
			const key = typeof get_Item_Short_Key === "function" ? get_Item_Short_Key(items[j].item_Link) : "";
			if(!key || !ITEM_TOOLTIPS[key]) { continue; }
			const sets = extract_Set_Bonuses_From_Tooltip(ITEM_TOOLTIPS[key]);
			for(let s = 0; s < sets.length; s++)
			{
				row_Sets.add(sets[s]);
			}
		}
		for(const set_Name of row_Sets)
		{
			if(!set_Bonus_To_Row_IDs_Map.has(set_Name))
			{
				set_Bonus_To_Row_IDs_Map.set(set_Name, new Set());
			}
			set_Bonus_To_Row_IDs_Map.get(set_Name).add(r_ID);
		}
	}
	set_Bonus_Names_Cache = Array.from(set_Bonus_To_Row_IDs_Map.keys()).sort((a, b) => a.localeCompare(b));
	populate_Set_Bonus_Filter_Dropdown();
}

function populate_Set_Bonus_Filter_Dropdown()
{
	const sel = document.getElementById("set_Bonus_Filter_Select");
	if(!sel) { return; }
	const prev = active_Set_Bonus_Filter || sel.value || "";
	sel.replaceChildren();
	const def = document.createElement("option");
	def.value = "";
	def.textContent = set_Bonus_Names_Cache.length > 0
		? ("All Set Bonuses (" + set_Bonus_Names_Cache.length + " sets)")
		: "Loading Set Bonuses…";
	sel.appendChild(def);
	for(let i = 0; i < set_Bonus_Names_Cache.length; i++)
	{
		const name = set_Bonus_Names_Cache[i];
		const cnt = set_Bonus_To_Row_IDs_Map.get(name) ? set_Bonus_To_Row_IDs_Map.get(name).size : 0;
		const opt = document.createElement("option");
		opt.value = name;
		opt.textContent = name + " (" + cnt + " quests)";
		sel.appendChild(opt);
	}
	sel.value = set_Bonus_To_Row_IDs_Map.has(prev) ? prev : "";
}

function on_Set_Bonus_Filter_Changed(val)
{
	active_Set_Bonus_Filter = String(val || "");
	filter_Table_Rows();
}

function clear_Set_Bonus_Filter()
{
	active_Set_Bonus_Filter = "";
	const sel = document.getElementById("set_Bonus_Filter_Select");
	if(sel) { sel.value = ""; }
	filter_Table_Rows();
}

function is_Row_Filtered_By_Set_Bonus(row)
{
	if(!active_Set_Bonus_Filter) { return false; }
	const row_Set = set_Bonus_To_Row_IDs_Map.get(active_Set_Bonus_Filter);
	if(!row_Set) { return false; }
	return !row_Set.has(get_Row_ID(row));
}

/* ---------- 1c. Chain Prerequisite Auto-Insertion for Guides ---------- */
function insert_Missing_Chain_Prereqs_Into_Steps(steps, allow_Opener_Bypass)
{
	if(!Array.isArray(steps) || steps.length === 0 || typeof QUEST_CHAINS_BY_TARGET === "undefined")
	{
		return steps;
	}
	const out = [];
	const seen_Before = new Set();
	for(let i = 0; i < steps.length; i++)
	{
		const st = steps[i];
		const r_Idx = row_ID_To_Index_Map.get(st.row_ID);
		const row = r_Idx !== undefined ? table_Body_Array[r_Idx] : null;
		if(row)
		{
			const prereqs = typeof get_Effective_Flagging_Prereqs_For_Quest === "function"
				? get_Effective_Flagging_Prereqs_For_Quest(row.adventure_Name, Boolean(allow_Opener_Bypass))
				: null;
			if(prereqs && prereqs.length > 0)
			{
				for(let p = 0; p < prereqs.length; p++)
				{
					const p_Name = prereqs[p];
					if(p_Name === row.adventure_Name) { continue; }
					const p_ID = row.adventure_Tier + "::" + p_Name;
					if(!seen_Before.has(p_ID) && row_ID_To_Index_Map.has(p_ID))
					{
						const p_Row = table_Body_Array[row_ID_To_Index_Map.get(p_ID)];
						out.push({
							row_ID: p_ID,
							difficulty: typeof get_Repeat_Difficulty_Label === "function" ? get_Repeat_Difficulty_Label(p_Row, 1) : (st.difficulty || "R1"),
							note: "Flagging prereq for " + row.adventure_Name
						});
						seen_Before.add(p_ID);
					}
				}
			}
		}
		out.push(st);
		seen_Before.add(st.row_ID);
	}
	return out;
}

/* ---------- 1a. Saga Progress & Banking Dashboard ---------- */
function get_Row_Highest_Completed_Difficulty(row)
{
	if(!row) { return ""; }
	const done = typeof get_Completed_Difficulties_For_Row === "function" ? get_Completed_Difficulties_For_Row(row) : [];
	let best = "";
	let best_Rank = 0;
	for(let i = 0; i < done.length; i++)
	{
		const r = DIFFICULTY_RANK_FOR_SAGA[done[i]] || 0;
		if(r > best_Rank) { best_Rank = r; best = done[i]; }
	}
	if(!best && row.completed === true)
	{
		best = "Elite";
	}
	return best;
}

function get_All_Saga_Progress_List()
{
	const saga_Map = new Map();
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		const raw = String(row.saga_Contribution || "").trim();
		if(!raw || raw === "-") { continue; }
		const names = raw.split(", ");
		for(let j = 0; j < names.length; j++)
		{
			const s_Name = names[j].trim();
			if(!s_Name || s_Name === "-") { continue; }
			if(!saga_Map.has(s_Name))
			{
				saga_Map.set(s_Name, {
					name: s_Name,
					link: row.saga_Link || "",
					tier: row.adventure_Tier || "Heroic",
					min_Level: Number(row.level || 1),
					max_Level: Number(row.level || 1),
					total_Saga_XP: 0,
					quests: []
				});
			}
			const entry = saga_Map.get(s_Name);
			const lvl = Number(row.level || 1);
			if(lvl < entry.min_Level) { entry.min_Level = lvl; }
			if(lvl > entry.max_Level) { entry.max_Level = lvl; }
			entry.total_Saga_XP += Number(row.saga_Experience || 0);
			const best_Diff = get_Row_Highest_Completed_Difficulty(row);
			entry.quests.push({
				row_ID: get_Row_ID(row),
				name: row.adventure_Name,
				level: lvl,
				best_Diff: best_Diff,
				rank: DIFFICULTY_RANK_FOR_SAGA[best_Diff] || 0,
				done: Boolean(best_Diff)
			});
		}
	}

	const list = [];
	for(const s of saga_Map.values())
	{
		const total = s.quests.length;
		const done_Quests = s.quests.filter(q => q.done);
		const done_Cnt = done_Quests.length;
		const elite_Cnt = s.quests.filter(q => q.rank >= 4).length;
		const hard_Plus_Cnt = s.quests.filter(q => q.rank >= 3).length;
		const norm_Plus_Cnt = s.quests.filter(q => q.rank >= 2).length;
		const all_Done = total > 0 && done_Cnt === total;

		let reward_Tier = "In Progress";
		let tier_Mult = 0;
		if(all_Done)
		{
			if(elite_Cnt === total) { reward_Tier = "True Elite"; tier_Mult = 1.0; }
			else if(elite_Cnt >= Math.ceil(total / 2) && hard_Plus_Cnt === total) { reward_Tier = "Elite"; tier_Mult = 0.85; }
			else if(hard_Plus_Cnt === total) { reward_Tier = "Hard"; tier_Mult = 0.7; }
			else if(norm_Plus_Cnt === total) { reward_Tier = "Normal"; tier_Mult = 0.5; }
			else { reward_Tier = "Completed (Mixed)"; tier_Mult = 0.5; }
		}
		const vip_Skip_Ready = !all_Done && total >= 3 && done_Cnt === total - 1 && elite_Cnt === total - 1;
		const vip_Upgrade_Ready = all_Done && reward_Tier !== "True Elite" && elite_Cnt === total - 1;

		// Estimate True Elite Saga XP (if per-quest saga_Experience is populated, sum it; otherwise fallback by tier)
		let true_Elite_XP = Math.round(s.total_Saga_XP);
		if(true_Elite_XP <= 0)
		{
			true_Elite_XP = s.tier === "Heroic" ? 28000 : (s.tier === "Epic" ? 96000 : 120000);
		}
		const est_Reward_XP = all_Done ? Math.round(true_Elite_XP * tier_Mult) : (vip_Skip_Ready ? true_Elite_XP : 0);
		const claimed = claimed_Sagas_This_Life[s.name] || null;

		list.push({
			name: s.name,
			link: s.link,
			tier: s.tier,
			min_Level: s.min_Level,
			max_Level: s.max_Level,
			total: total,
			done_Cnt: done_Cnt,
			elite_Cnt: elite_Cnt,
			all_Done: all_Done,
			vip_Skip_Ready: vip_Skip_Ready,
			vip_Upgrade_Ready: vip_Upgrade_Ready,
			reward_Tier: reward_Tier,
			true_Elite_XP: true_Elite_XP,
			est_Reward_XP: est_Reward_XP,
			claimed: claimed,
			quests: s.quests
		});
	}

	// Sort: Banked/Ready first -> VIP Skip ready -> highest completion % -> min_Level asc
	list.sort(function(a, b)
	{
		const a_Score = (a.all_Done && !a.claimed ? 3 : (a.vip_Skip_Ready && !a.claimed ? 2 : (a.done_Cnt > 0 && !a.claimed ? 1 : 0)));
		const b_Score = (b.all_Done && !b.claimed ? 3 : (b.vip_Skip_Ready && !b.claimed ? 2 : (b.done_Cnt > 0 && !b.claimed ? 1 : 0)));
		if(b_Score !== a_Score) { return b_Score - a_Score; }
		const a_Pct = a.total > 0 ? a.done_Cnt / a.total : 0;
		const b_Pct = b.total > 0 ? b.done_Cnt / b.total : 0;
		if(Math.abs(b_Pct - a_Pct) > 0.001) { return b_Pct - a_Pct; }
		return a.min_Level - b.min_Level;
	});
	return list;
}

function claim_Saga_Reward(saga_Name)
{
	const list = get_All_Saga_Progress_List();
	const s = list.find(x => x.name === saga_Name);
	if(!s) { return; }
	const xp = s.est_Reward_XP > 0 ? s.est_Reward_XP : s.true_Elite_XP;
	const tier_Label = s.all_Done ? s.reward_Tier : (s.vip_Skip_Ready ? "True Elite (VIP Skip)" : "Claimed");
	const prev_State = claimed_Sagas_This_Life[saga_Name] ? Object.assign({}, claimed_Sagas_This_Life[saga_Name]) : null;
	claimed_Sagas_This_Life[saga_Name] = { claimed_At: Date.now(), tier: tier_Label, xp: xp };

	// Log Saga turn-in burst into Completion History so Session Pace & History reflect it
	if(Array.isArray(recent_Completions))
	{
		const now = new Date();
		const pad = n => String(n).padStart(2, "0");
		const snap = {
			id: "saga_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
			row_ID: "Saga::" + saga_Name,
			name: "[Saga Claim] " + saga_Name,
			tier: s.tier,
			level: s.max_Level,
			difficulty: tier_Label,
			char_Level: typeof get_Effective_Level === "function" ? get_Effective_Level() : 1,
			date: now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()),
			time_Stamp: pad(now.getHours()) + ":" + pad(now.getMinutes()),
			ts_Ms: Date.now(),
			timestamp_Ms: Date.now(),
			total_XP: xp,
			reaper_XP: 0,
			favor: 0,
			sentient: 0,
			frags: 0,
			weight: 0,
			est_Time: 0.5,
			actual_Time: 0.5,
			notes: "Saga turn-in (" + s.done_Cnt + "/" + s.total + " quests)"
		};
		recent_Completions.unshift(snap);
		if(typeof render_Last_Completed_Bar === "function") { render_Last_Completed_Bar(0); }
		push_Undo_Action("Claim Saga " + saga_Name, function()
		{
			if(prev_State) { claimed_Sagas_This_Life[saga_Name] = prev_State; }
			else { delete claimed_Sagas_This_Life[saga_Name]; }
			recent_Completions = recent_Completions.filter(x => x.id !== snap.id);
			if(typeof render_Last_Completed_Bar === "function") { render_Last_Completed_Bar(0); }
			render_Saga_Dashboard_Tab();
		});
	}
	render_Saga_Dashboard_Tab();
	show_Toast_Message("Claimed Saga \"" + saga_Name + "\" (+" + xp.toLocaleString() + " XP)");
	mark_State_Dirty();
}

function unclaim_Saga_Reward(saga_Name)
{
	const prev = claimed_Sagas_This_Life[saga_Name];
	delete claimed_Sagas_This_Life[saga_Name];
	push_Undo_Action("Unclaim Saga " + saga_Name, function()
	{
		if(prev) { claimed_Sagas_This_Life[saga_Name] = prev; }
		render_Saga_Dashboard_Tab();
	});
	render_Saga_Dashboard_Tab();
	mark_State_Dirty();
}

function filter_Table_By_Saga_Name(saga_Name)
{
	if(typeof saga_Name_To_Checkbox_Element_Map === "undefined") { return; }
	for(const [name, cb] of saga_Name_To_Checkbox_Element_Map.entries())
	{
		cb.checked = (name !== saga_Name);
	}
	filter_Table_Rows();
	close_Planners_Modal();
	show_Toast_Message("Filtered table to Saga: " + saga_Name);
}

function render_Saga_Dashboard_Tab()
{
	const summary_El = document.getElementById("pl_Sagas_Summary");
	const body_El = document.getElementById("pl_Sagas_Body");
	const tier_Sel = document.getElementById("pl_Sagas_Tier_Filter");
	const tier_Filter = tier_Sel ? tier_Sel.value : "ALL";
	if(!body_El) { return; }

	const all = get_All_Saga_Progress_List();
	const banked = all.filter(s => (s.all_Done || s.vip_Skip_Ready) && !s.claimed);
	const banked_XP = banked.reduce((sum, s) => sum + (s.est_Reward_XP || s.true_Elite_XP), 0);
	const claimed_List = all.filter(s => Boolean(s.claimed));
	const claimed_XP = claimed_List.reduce((sum, s) => sum + Number((s.claimed && s.claimed.xp) || 0), 0);

	if(summary_El)
	{
		summary_El.innerHTML = "<span><strong>" + banked.length + "</strong> Banked / Ready Sagas (<strong>+" + banked_XP.toLocaleString() + " XP</strong>)</span>"
			+ "<span><strong>" + claimed_List.length + "</strong> Claimed This Life (<strong>" + claimed_XP.toLocaleString() + " XP</strong>)</span>"
			+ "<span><strong>" + all.length + "</strong> Total Sagas Tracked</span>";
	}

	const filtered = tier_Filter === "ALL" ? all : all.filter(s => s.tier === tier_Filter);
	const rows = [];
	for(let i = 0; i < filtered.length; i++)
	{
		const s = filtered[i];
		const pct = s.total > 0 ? Math.round((s.done_Cnt / s.total) * 100) : 0;
		const safe_Name = escape_HTML_Attribute(s.name).replace(/'/g, "\\'");
		const missing_Names = s.quests.filter(q => !q.done).map(q => q.name);
		const lower_Names = s.quests.filter(q => q.done && q.rank < 4).map(q => q.name + " (" + q.best_Diff + ")");
		let status_HTML = "";
		if(s.claimed)
		{
			status_HTML = "<span class = \"pl_Pill is_Claimed\">Claimed (" + escape_HTML_Attribute(s.claimed.tier) + ")</span>";
		}
		else if(s.all_Done)
		{
			status_HTML = "<span class = \"pl_Pill is_Ready\">Banked · " + escape_HTML_Attribute(s.reward_Tier) + "</span>"
				+ (s.vip_Upgrade_Ready ? " <span class = \"pl_Pill is_Vip\" title = \"Skip 1 non-Elite quest with VIP/Astral Shards for True Elite\">VIP→True Elite</span>" : "");
		}
		else if(s.vip_Skip_Ready)
		{
			status_HTML = "<span class = \"pl_Pill is_Vip\" title = \"Missing: " + escape_HTML_Attribute(missing_Names.join(", ")) + "\">VIP Skip Ready (" + s.done_Cnt + "/" + s.total + ")</span>";
		}
		else
		{
			status_HTML = "<span class = \"pl_Pill is_Progress\">" + s.done_Cnt + "/" + s.total + " (" + pct + "%)</span>";
		}

		const detail_Hint = missing_Names.length > 0
			? ("Remaining: " + missing_Names.slice(0, 4).join(", ") + (missing_Names.length > 4 ? (" +" + (missing_Names.length - 4) + " more") : ""))
			: (lower_Names.length > 0 ? ("Below Elite: " + lower_Names.join(", ")) : "All quests completed on Elite / Reaper!");

		const action_Btn = s.claimed
			? "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"unclaim_Saga_Reward('" + safe_Name + "')\">Unclaim</button>"
			: "<button type = \"button\" class = \"inline_Small_Button" + ((s.all_Done || s.vip_Skip_Ready) ? " primary_Action_Btn" : "") + "\" onclick = \"claim_Saga_Reward('" + safe_Name + "')\">Claim</button>";

		rows.push(
			"<tr class = \"" + (s.claimed ? "is_Step_Done" : "") + "\">"
			+ "<td><strong>" + (s.link ? ("<a href = \"" + escape_HTML_Attribute(s.link) + "\" target = \"_blank\" rel = \"noopener\">" + escape_HTML_Attribute(s.name) + "</a>") : escape_HTML_Attribute(s.name)) + "</strong>"
			+ "<div class = \"pl_Sub_Hint\">" + escape_HTML_Attribute(detail_Hint) + "</div></td>"
			+ "<td>" + escape_HTML_Attribute(s.tier) + " L" + s.min_Level + (s.max_Level > s.min_Level ? ("–" + s.max_Level) : "") + "</td>"
			+ "<td><div class = \"pl_Bar_Wrap\"><div class = \"pl_Bar_Fill\" style = \"width:" + pct + "%;\"></div></div>" + s.done_Cnt + "/" + s.total + " (" + s.elite_Cnt + " E+)</td>"
			+ "<td>" + status_HTML + "</td>"
			+ "<td>" + (s.est_Reward_XP > 0 ? ("<strong>+" + s.est_Reward_XP.toLocaleString() + "</strong>") : ("~" + s.true_Elite_XP.toLocaleString())) + "</td>"
			+ "<td style = \"white-space:nowrap;\">" + action_Btn + " <button type = \"button\" class = \"inline_Small_Button\" onclick = \"filter_Table_By_Saga_Name('" + safe_Name + "')\" title = \"Show only this Saga's quests in the table\">Filter</button></td>"
			+ "</tr>"
		);
	}
	body_El.innerHTML = rows.length > 0 ? rows.join("") : "<tr><td colspan = \"6\" style = \"text-align:center;padding:12px;\">No Sagas match the selected tier.</td></tr>";
}

/* ---------- 1b. XP Curve & Budget Simulator (Informational Overlevel Note, No Bravery Break Warning) ---------- */
function render_XP_Curve_Tab()
{
	const summary_El = document.getElementById("pl_XP_Summary");
	const chart_El = document.getElementById("pl_XP_Chart");
	const gaps_El = document.getElementById("pl_XP_Gaps");
	if(!chart_El) { return; }

	const src_Val = (document.getElementById("pl_XP_Source") || {}).value || "active_guide";
	const start_Lvl = Math.max(1, Math.min(35, Math.round(Number((document.getElementById("pl_XP_Start_Lvl") || {}).value || 1))));
	const target_Lvl = Math.max(start_Lvl + 1, Math.min(36, Math.round(Number((document.getElementById("pl_XP_Target_Lvl") || {}).value || 20))));
	const life_Type = Number((document.getElementById("pl_XP_Life_Type") || {}).value || 3);
	const pot_Pct = Math.max(0, Number((document.getElementById("pl_XP_Pot_Pct") || {}).value || 0));
	const voice_On = Boolean((document.getElementById("pl_XP_Voice_Cb") || {}).checked);
	const ship_On = Boolean((document.getElementById("pl_XP_Ship_Cb") || {}).checked);
	const sagas_On = Boolean((document.getElementById("pl_XP_Sagas_Cb") || {}).checked);

	const extra_Mult = 1 + (pot_Pct / 100) + (voice_On ? 0.05 : 0) + (ship_On ? 0.05 : 0);

	// Build step list from Active Guide or Visible Table
	const sim_Steps = [];
	const included_Row_IDs = new Set();
	const active_Guide = typeof get_Active_Quest_Guide === "function" ? get_Active_Quest_Guide() : null;

	if(src_Val === "active_guide" && active_Guide && Array.isArray(active_Guide.steps) && active_Guide.steps.length > 0)
	{
		const seen = new Map();
		for(let i = 0; i < active_Guide.steps.length; i++)
		{
			const st = active_Guide.steps[i];
			const occ = (seen.get(st.row_ID) || 0) + 1;
			seen.set(st.row_ID, occ);
			included_Row_IDs.add(st.row_ID);
			const idx = row_ID_To_Index_Map.get(st.row_ID);
			const row = idx !== undefined ? table_Body_Array[idx] : null;
			if(!row) { continue; }
			const rep_Scale = occ === 1 ? 1 : (occ === 2 ? 0.55 : (occ === 3 ? 0.42 : 0.35));
			sim_Steps.push({
				row: row,
				row_ID: st.row_ID,
				xp_Base: Math.round(Number(row.total_Experience || 0) * rep_Scale),
				time: Number(row.total_Time || 0),
				step_Num: i + 1
			});
		}
	}
	else
	{
		for(let i = 0; i < table_Body_Array.length; i++)
		{
			const tr = table_Row_Elements[i];
			if(tr && tr.classList.contains("is_Filtered")) { continue; }
			const row = table_Body_Array[i];
			const q_Lvl = Number(row.level || 1);
			if(q_Lvl < start_Lvl - 2 || q_Lvl > target_Lvl + 2) { continue; }
			const r_ID = get_Row_ID(row);
			included_Row_IDs.add(r_ID);
			sim_Steps.push({
				row: row,
				row_ID: r_ID,
				xp_Base: Number(row.total_Experience || 0),
				time: Number(row.total_Time || 0),
				step_Num: sim_Steps.length + 1
			});
		}
		sim_Steps.sort((a, b) => Number(a.row.level || 1) - Number(b.row.level || 1));
	}

	const start_Cum_XP = get_Cumulative_XP_For_Level(start_Lvl, life_Type);
	const target_Cum_XP = get_Cumulative_XP_For_Level(target_Lvl, life_Type);
	const needed_Total_XP = Math.max(1, target_Cum_XP - start_Cum_XP);

	let cum_XP = start_Cum_XP;
	let total_Earned_XP = 0;
	let total_Time_Min = 0;
	let overlevel_Info_Count = 0;
	const level_XP_Gained = {};
	for(let L = start_Lvl; L < target_Lvl; L++) { level_XP_Gained[L] = 0; }

	for(let i = 0; i < sim_Steps.length; i++)
	{
		const s = sim_Steps[i];
		const cur_Sim_Lvl = estimate_Level_For_Cumulative_XP(cum_XP, life_Type);
		const q_Lvl = Number(s.row.level || 1);
		// Informational soft overlevel check for Heroic (only if char is >= 4 levels above base quest level)
		let ol_Factor = 1.0;
		if(s.row.adventure_Tier === "Heroic" && cur_Sim_Lvl - q_Lvl >= 4)
		{
			overlevel_Info_Count++;
			const diff = cur_Sim_Lvl - q_Lvl;
			ol_Factor = diff === 4 ? 0.75 : (diff === 5 ? 0.5 : (diff === 6 ? 0.25 : 0.1));
		}
		const gained = Math.round(s.xp_Base * extra_Mult * ol_Factor);
		const bucket_Lvl = Math.max(start_Lvl, Math.min(target_Lvl - 1, cur_Sim_Lvl));
		level_XP_Gained[bucket_Lvl] = (level_XP_Gained[bucket_Lvl] || 0) + gained;
		cum_XP += gained;
		total_Earned_XP += gained;
		total_Time_Min += s.time;
	}

	let banked_Saga_Bonus = 0;
	if(sagas_On)
	{
		const sagas = get_All_Saga_Progress_List();
		for(let i = 0; i < sagas.length; i++)
		{
			const sg = sagas[i];
			if(!sg.claimed && (sg.all_Done || sg.vip_Skip_Ready))
			{
				const matches_Bracket = (target_Lvl <= 20 && sg.tier === "Heroic") || (target_Lvl > 20 && sg.tier !== "Heroic");
				if(matches_Bracket)
				{
					banked_Saga_Bonus += Math.round((sg.est_Reward_XP || sg.true_Elite_XP) * extra_Mult);
				}
			}
		}
		cum_XP += banked_Saga_Bonus;
		total_Earned_XP += banked_Saga_Bonus;
		level_XP_Gained[target_Lvl - 1] = (level_XP_Gained[target_Lvl - 1] || 0) + banked_Saga_Bonus;
	}

	const end_Lvl = estimate_Level_For_Cumulative_XP(cum_XP, life_Type);
	const delta_XP = total_Earned_XP - needed_Total_XP;
	const src_Label = (src_Val === "active_guide" && active_Guide) ? ("Active Guide: " + active_Guide.name) : "Current Visible Table Quests";

	if(summary_El)
	{
		summary_El.innerHTML =
			"<span>Source: <strong>" + escape_HTML_Attribute(src_Label) + "</strong> (" + sim_Steps.length + " runs, " + (total_Time_Min / 60).toFixed(1) + "h)</span>"
			+ "<span>Projected XP: <strong>" + total_Earned_XP.toLocaleString() + "</strong> / " + needed_Total_XP.toLocaleString()
			+ " (<strong style = \"color:" + (delta_XP >= 0 ? "#15803d" : "#b91c1c") + ";\">" + (delta_XP >= 0 ? ("+" + delta_XP.toLocaleString() + " surplus") : (delta_XP.toLocaleString() + " short")) + "</strong>)</span>"
			+ "<span>Projected End Level: <strong>L" + end_Lvl + "</strong>" + (banked_Saga_Bonus > 0 ? (" (incl. +" + banked_Saga_Bonus.toLocaleString() + " Banked Sagas)") : "") + "</span>"
			+ (overlevel_Info_Count > 0 ? ("<span class = \"pl_Sub_Hint\">Info: " + overlevel_Info_Count + " Heroic step(s) run 4+ levels over base (overlevel XP scaling applied; often still fine for speed).</span>") : "");
	}

	// Render level-by-level horizontal bar chart
	const bar_Rows = [];
	const gap_Levels = [];
	for(let L = start_Lvl; L < target_Lvl; L++)
	{
		const req = Math.max(1, get_Cumulative_XP_For_Level(L + 1, life_Type) - get_Cumulative_XP_For_Level(L, life_Type));
		const got = Math.round(level_XP_Gained[L] || 0);
		const pct = Math.min(100, Math.round((got / req) * 100));
		if(got < req * 0.75) { gap_Levels.push({ lvl: L, short_XP: req - got }); }
		bar_Rows.push(
			"<div class = \"pl_Curve_Row\">"
			+ "<span class = \"pl_Curve_Lvl\">L" + L + "→" + (L + 1) + "</span>"
			+ "<div class = \"pl_Bar_Wrap pl_Curve_Bar\"><div class = \"pl_Bar_Fill" + (got >= req ? " is_Full" : (pct < 60 ? " is_Low" : "")) + "\" style = \"width:" + pct + "%;\"></div></div>"
			+ "<span class = \"pl_Curve_Vals\">" + got.toLocaleString() + " / " + req.toLocaleString() + " (" + pct + "%)</span>"
			+ "</div>"
		);
	}
	chart_El.innerHTML = bar_Rows.join("");

	// Suggest top unrun high-W/T filler quests for shortfalls
	if(gaps_El)
	{
		if(delta_XP >= 0 && gap_Levels.length === 0)
		{
			gaps_El.innerHTML = "<div class = \"pl_Good_Box\">This route smoothly covers every level bracket from L" + start_Lvl + " to L" + target_Lvl + " with +" + delta_XP.toLocaleString() + " XP to spare!</div>";
		}
		else
		{
			const target_Gap_Lvls = gap_Levels.slice(0, 4);
			if(target_Gap_Lvls.length === 0 && delta_XP < 0)
			{
				target_Gap_Lvls.push({ lvl: Math.max(start_Lvl, end_Lvl), short_XP: Math.abs(delta_XP) });
			}
			const blocks = [];
			for(let g = 0; g < target_Gap_Lvls.length; g++)
			{
				const gl = target_Gap_Lvls[g];
				const tier_Want = gl.lvl < 20 ? "Heroic" : (gl.lvl < 30 ? "Epic" : "Legendary");
				const cands = [];
				for(let i = 0; i < table_Body_Array.length; i++)
				{
					const r = table_Body_Array[i];
					if(r.adventure_Type === "Adventure Area" || r.adventure_Type === "Non-Adventure" || r.adventure_Type === "Seasonal / Event") { continue; }
					const r_ID = get_Row_ID(r);
					if(included_Row_IDs.has(r_ID)) { continue; }
					const rl = Number(r.level || 1);
					if(Math.abs(rl - gl.lvl) <= 2 && (r.adventure_Tier === tier_Want || gl.lvl >= 20))
					{
						cands.push({ row: r, r_ID: r_ID, wt: Number(r.total_Weight_Over_Time || 0) });
					}
				}
				cands.sort((a, b) => b.wt - a.wt);
				const top3 = cands.slice(0, 3);
				const items_HTML = top3.map(c =>
				{
					const safe_ID = escape_HTML_Attribute(c.r_ID).replace(/'/g, "\\'");
					const add_Btn = (src_Val === "active_guide" && active_Guide)
						? (" <button type = \"button\" class = \"inline_Small_Button\" onclick = \"add_Gap_Filler_To_Active_Guide('" + safe_ID + "')\">+ Add to Guide</button>")
						: "";
					return "<li><strong>" + escape_HTML_Attribute(c.row.adventure_Name) + "</strong> (" + c.row.adventure_Tier + " L" + c.row.level + " · " + Number(c.row.total_Experience || 0).toLocaleString() + " XP · W/T " + c.wt.toFixed(2) + ")" + add_Btn + "</li>";
				}).join("");
				blocks.push("<div class = \"pl_Gap_Card\"><strong>Bracket L" + gl.lvl + "→" + (gl.lvl + 1) + "</strong> (~" + gl.short_XP.toLocaleString() + " XP light) — Top unincluded W/T fillers:<ul>" + (items_HTML || "<li>No additional unincluded quests in this level range; consider repeating a top W/T quest.</li>") + "</ul></div>");
			}
			gaps_El.innerHTML = blocks.join("");
		}
	}
}

function add_Gap_Filler_To_Active_Guide(row_ID)
{
	const g = typeof get_Active_Quest_Guide === "function" ? get_Active_Quest_Guide() : null;
	if(!g) { return; }
	const idx = row_ID_To_Index_Map.get(row_ID);
	const row = idx !== undefined ? table_Body_Array[idx] : null;
	if(!row) { return; }
	const diff = typeof get_Repeat_Difficulty_Label === "function" ? get_Repeat_Difficulty_Label(row, 1) : "R1";
	// Insert near quests of similar level
	let insert_At = g.steps.length;
	for(let i = 0; i < g.steps.length; i++)
	{
		const s_Idx = row_ID_To_Index_Map.get(g.steps[i].row_ID);
		const s_Row = s_Idx !== undefined ? table_Body_Array[s_Idx] : null;
		if(s_Row && Number(s_Row.level || 1) > Number(row.level || 1))
		{
			insert_At = i;
			break;
		}
	}
	g.steps.splice(insert_At, 0, { row_ID: row_ID, difficulty: diff, note: "XP gap filler" });
	if(typeof ensure_Guide_Done_Array === "function")
	{
		const arr = ensure_Guide_Done_Array(g);
		arr.splice(insert_At, 0, false);
	}
	if(typeof refresh_All_Guide_Badges_In_Table === "function") { refresh_All_Guide_Badges_In_Table(); }
	if(typeof render_Active_Guide_Route_Drawer === "function") { render_Active_Guide_Route_Drawer(); }
	render_XP_Curve_Tab();
	show_Toast_Message("Added " + row.adventure_Name + " at Step #" + (insert_At + 1));
	mark_State_Dirty();
}

/* ---------- 2a & 2b. Loot Wishlist, Expected Runs to Drop & 7-Day Ransack Monitor ---------- */
function get_Item_Key(item)
{
	if(!item) { return ""; }
	return (typeof get_Item_Short_Key === "function") ? get_Item_Short_Key(item.item_Link) : "";
}

let _wishlisted_Item_Set_Cache = null;
let _wishlisted_Item_Set_Ref = null;
let _wishlisted_Item_Set_Len = -1;
let _wishlist_Row_ID_Set_Cache = null;
let _wishlist_Row_ID_Cache_Sig = "";

function invalidate_Wishlist_Caches()
{
	_wishlisted_Item_Set_Cache = null;
	_wishlist_Row_ID_Set_Cache = null;
	_wishlist_Row_ID_Cache_Sig = "";
}

function is_Item_Wishlisted(item_Key)
{
	if(!item_Key || !Array.isArray(wishlisted_Item_Keys) || wishlisted_Item_Keys.length === 0) { return false; }
	if(!_wishlisted_Item_Set_Cache || _wishlisted_Item_Set_Ref !== wishlisted_Item_Keys || _wishlisted_Item_Set_Len !== wishlisted_Item_Keys.length)
	{
		_wishlisted_Item_Set_Cache = new Set(wishlisted_Item_Keys);
		_wishlisted_Item_Set_Ref = wishlisted_Item_Keys;
		_wishlisted_Item_Set_Len = wishlisted_Item_Keys.length;
	}
	return _wishlisted_Item_Set_Cache.has(item_Key);
}

function toggle_Item_Wishlist(item_Key)
{
	if(!item_Key) { return; }
	const idx = wishlisted_Item_Keys.indexOf(item_Key);
	const reg = ITEMS_BY_ID.get(item_Key);
	const label = reg ? reg.name : item_Key;
	const was_Wishlisted = idx !== -1;
	push_Undo_Action((was_Wishlisted ? "Unpin " : "Pin ") + label + " wishlist", function()
	{
		const cur_Idx = wishlisted_Item_Keys.indexOf(item_Key);
		if(was_Wishlisted && cur_Idx === -1) { wishlisted_Item_Keys.push(item_Key); }
		else if(!was_Wishlisted && cur_Idx !== -1) { wishlisted_Item_Keys.splice(cur_Idx, 1); }
		invalidate_Wishlist_Caches();
		if(wishlist_Filter_Only_Active) { filter_Table_Rows(); }
		const pl_Modal = document.getElementById("planners_Modal");
		if(pl_Modal && pl_Modal.style.display !== "none") { render_Wishlist_And_Ransack_Tab(); }
	});
	if(idx === -1)
	{
		wishlisted_Item_Keys.push(item_Key);
		show_Toast_Message("Pinned \"" + label + "\" to Loot Wishlist");
	}
	else
	{
		wishlisted_Item_Keys.splice(idx, 1);
		show_Toast_Message("Removed \"" + label + "\" from Loot Wishlist");
	}
	invalidate_Wishlist_Caches();
	if(reg && Array.isArray(reg.row_IDs) && typeof refresh_Available_Items_For_Row_Indices === "function")
	{
		const idxs = [];
		for(let ri = 0; ri < reg.row_IDs.length; ri++)
		{
			const r_Idx = row_ID_To_Index_Map.get(reg.row_IDs[ri]);
			if(r_Idx !== undefined) { idxs.push(r_Idx); }
		}
		refresh_Available_Items_For_Row_Indices(idxs);
	}
	if(wishlist_Filter_Only_Active) { filter_Table_Rows(); }
	const pl_Modal = document.getElementById("planners_Modal");
	if(pl_Modal && pl_Modal.style.display !== "none") { render_Wishlist_And_Ransack_Tab(); }
	mark_State_Dirty();
}

function compute_Item_Pull_Probability_In_Row(row, item_Key)
{
	if(!row || !Array.isArray(row.available_Items)) { return { prob: 0, sources: [] }; }
	const chest_Props = row.chest_Properties || {};
	const buckets = get_Row_Chest_Buckets(row);
	const diff = get_Effective_Difficulty(row);
	const bonus = get_Total_Named_Item_Bonus(row);

	const fmt_Pct = (p) => (p * 100) < 5 ? ((p * 100).toFixed(2) + "%") : ((p * 100).toFixed(1) + "%");
	let miss_Prob = 1.0;
	const sources = [];

	// Check End Reward Selection
	const end_Chance = Number(chest_Props.end_Reward_Item_Chance || 0);
	const end_Items = buckets.end_Items || [];
	if(end_Chance > 0 && end_Items.length > 0)
	{
		const match_End = end_Items.find(it => get_Item_Key(it) === item_Key);
		if(match_End)
		{
			const end_Stats = get_End_Reward_Stats(end_Items, end_Chance, chest_Props.end_Reward_Choices, row);
			const p_End = Math.max(0, Math.min(1, end_Stats.get_Item_Chance(match_End)));
			if(p_End > 0)
			{
				miss_Prob *= (1 - p_End);
				sources.push("End Reward (" + fmt_Pct(p_End) + ")");
			}
		}
	}

	// Evaluate every chest using the exact same .dat channel + Mythic-split math as the main table!
	for(let ci = 0; ci < buckets.chests.length; ci++)
	{
		const ch_Entry = buckets.chests[ci];
		const chest_Name = ch_Entry.name;
		for(let c = 0; c < SENTIENT_CHANNEL_DEFS.length; c++)
		{
			const ch = SENTIENT_CHANNEL_DEFS[c];
			const raw_B = ch_Entry.by_Table.get(ch.table);
			if(!raw_B || raw_B.total_Weight <= 0) { continue; }
			// Fast pre-check: skip evaluate_Chest_Channel completely if item_Key is not in this bucket!
			let has_Item = false;
			for(let k = 0; k < raw_B.keys.length; k++) { if(raw_B.keys[k] === item_Key) { has_Item = true; break; } }
			if(!has_Item) { continue; }
			const b = (typeof get_Difficulty_Filtered_Bucket === "function") ? get_Difficulty_Filtered_Bucket(raw_B, diff) : raw_B;
			if(!b || b.total_Weight <= 0) { continue; }
			const ev = evaluate_Chest_Channel(row, chest_Name, ch, diff, bonus, chest_Props);
			if(!ev.active || ev.pool_Chance <= 0) { continue; }

			let item_Share = 0;
			for(let k = 0; k < b.items.length; k++)
			{
				if(b.keys[k] === item_Key)
				{
					item_Share += get_Item_Share_In_Bucket(b, k, ev.my_Split);
				}
			}
			if(item_Share <= 0) { continue; }

			// Handle multi-drop Raid rolls (pool_Chance > 1): expected drops = pool_Chance * item_Share
			const p = ev.pool_Chance > 1.001
				? Math.min(1, 1 - Math.pow(Math.max(0, 1 - (ev.pool_Chance / Math.ceil(ev.pool_Chance)) * item_Share), Math.ceil(ev.pool_Chance)))
				: Math.min(1, ev.pool_Chance * item_Share);
			if(p > 0)
			{
				miss_Prob *= (1 - p);
				const ch_Disp = (typeof get_Chest_Display_Name === "function") ? get_Chest_Display_Name(chest_Name, row).full : chest_Name.replace(/_/g, " ");
				sources.push(ch_Disp + " (" + fmt_Pct(p) + ")");
			}
		}
	}
	return { prob: Math.max(0, Math.min(1, 1 - miss_Prob)), sources: sources };
}

function get_Wishlist_Row_ID_Set()
{
	let sig = wishlisted_Item_Keys.length + "|";
	for(let i = 0; i < wishlisted_Item_Keys.length; i++)
	{
		const k = wishlisted_Item_Keys[i];
		const reg = ITEMS_BY_ID.get(k);
		sig += k + ":" + (reg && reg.obtained ? "1" : "0") + ",";
	}
	if(_wishlist_Row_ID_Set_Cache && _wishlist_Row_ID_Cache_Sig === sig)
	{
		return _wishlist_Row_ID_Set_Cache;
	}
	const set = new Set();
	for(let i = 0; i < wishlisted_Item_Keys.length; i++)
	{
		const reg = ITEMS_BY_ID.get(wishlisted_Item_Keys[i]);
		if(!reg || reg.obtained) { continue; }
		if(Array.isArray(reg.row_IDs))
		{
			for(let j = 0; j < reg.row_IDs.length; j++) { set.add(reg.row_IDs[j]); }
		}
		else if(Array.isArray(reg.row_Indices))
		{
			for(let j = 0; j < reg.row_Indices.length; j++)
			{
				const r = table_Body_Array[reg.row_Indices[j]];
				if(r) { set.add(get_Row_ID(r)); }
			}
		}
	}
	_wishlist_Row_ID_Set_Cache = set;
	_wishlist_Row_ID_Cache_Sig = sig;
	return set;
}

function toggle_Wishlist_Only_Filter(checked)
{
	wishlist_Filter_Only_Active = Boolean(checked);
	const cb = document.getElementById("wishlist_Filter_Only_Checkbox");
	if(cb) { cb.checked = wishlist_Filter_Only_Active; }
	filter_Table_Rows();
}

function is_Row_Filtered_By_Wishlist(row)
{
	if(!wishlist_Filter_Only_Active) { return false; }
	const set = get_Wishlist_Row_ID_Set();
	return !set.has(get_Row_ID(row));
}

function add_Wishlist_Item_From_Search()
{
	const sel = document.getElementById("pl_Wishlist_Add_Select");
	if(!sel || !sel.value) { return; }
	if(!wishlisted_Item_Keys.includes(sel.value))
	{
		wishlisted_Item_Keys.push(sel.value);
		invalidate_Wishlist_Caches();
		mark_State_Dirty();
	}
	render_Wishlist_And_Ransack_Tab();
}

function populate_Wishlist_Search_Dropdown(query = "")
{
	const sel = document.getElementById("pl_Wishlist_Add_Select");
	if(!sel || typeof ITEMS_BY_ID === "undefined") { return; }
	const q = String(query || "").trim().toLowerCase();
	sel.replaceChildren();
	let count = 0;
	for(const [k, reg] of ITEMS_BY_ID.entries())
	{
		const label = reg.name + " (ML " + reg.ml + ")";
		if(q && !label.toLowerCase().includes(q)) { continue; }
		const opt = document.createElement("option");
		opt.value = k;
		opt.textContent = label + (reg.obtained ? " [Obtained]" : "");
		sel.appendChild(opt);
		count++;
		if(count >= 120) { break; }
	}
}

function render_Wishlist_And_Ransack_Tab()
{
	const wl_Body = document.getElementById("pl_Wishlist_Body");
	const rk_Body = document.getElementById("pl_Ransack_Body");
	const wl_Summary = document.getElementById("pl_Wishlist_Summary");
	const cb = document.getElementById("pl_Wishlist_Filter_Cb");
	if(cb) { cb.checked = wishlist_Filter_Only_Active; }

	if(wl_Body)
	{
		const rows = [];
		let unobtained_Cnt = 0;
		for(let i = 0; i < wishlisted_Item_Keys.length; i++)
		{
			const key = wishlisted_Item_Keys[i];
			const reg = ITEMS_BY_ID.get(key);
			if(!reg) { continue; }
			if(!reg.obtained) { unobtained_Cnt++; }
			const safe_Key = escape_HTML_Attribute(key).replace(/'/g, "\\'");

			// Rank quests dropping this item by highest pull chance
			const drops = [];
			const row_List = [];
			if(Array.isArray(reg.row_IDs))
			{
				for(let r = 0; r < reg.row_IDs.length; r++)
				{
					const idx_R = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(reg.row_IDs[r]) : -1;
					if(idx_R >= 0 && table_Body_Array[idx_R]) { row_List.push(table_Body_Array[idx_R]); }
				}
			}
			else if(Array.isArray(reg.row_Indices))
			{
				for(let r = 0; r < reg.row_Indices.length; r++)
				{
					if(table_Body_Array[reg.row_Indices[r]]) { row_List.push(table_Body_Array[reg.row_Indices[r]]); }
				}
			}
			for(let r = 0; r < row_List.length; r++)
			{
				const row = row_List[r];
				const calc = compute_Item_Pull_Probability_In_Row(row, key);
				const rk = get_Quest_Ransack_Info(row);
				drops.push({ row: row, prob: calc.prob, sources: calc.sources, rk: rk });
			}
			drops.sort((a, b) => b.prob - a.prob);
			const best = drops[0];
			const p = best ? best.prob : 0;
			const exp_Runs = p > 0 ? (1 / p) : Infinity;
			const runs_50 = p > 0 && p < 1 ? Math.ceil(Math.log(0.5) / Math.log(1 - p)) : (p >= 1 ? 1 : Infinity);
			const runs_90 = p > 0 && p < 1 ? Math.ceil(Math.log(0.1) / Math.log(1 - p)) : (p >= 1 ? 1 : Infinity);
			const ransack_Fit = Number.isFinite(exp_Runs) ? (exp_Runs <= 7 ? "<span class = \"pl_Pill is_Ready\">Fits in 7 runs</span>" : "<span class = \"pl_Pill is_Warn\">" + Math.ceil(exp_Runs / 7) + "× ransack cycles</span>") : "-";

			const quest_List_HTML = drops.slice(0, 3).map(d =>
			{
				const rk_Tag = d.rk.count > 0 ? (" <span class = \"ransack_Badge" + (d.rk.is_Ransacked ? " is_Ransacked" : (d.rk.is_Warning ? " is_Warning" : "")) + "\">" + d.rk.count + "/7</span>") : "";
				const pct_Str = (d.prob * 100) < 5 ? (d.prob * 100).toFixed(2) : (d.prob * 100).toFixed(1);
				return "<div><strong>" + escape_HTML_Attribute(d.row.adventure_Name) + "</strong> (" + d.row.adventure_Tier + " L" + d.row.level + ") — " + pct_Str + "%" + rk_Tag + "</div>";
			}).join("");

			const best_Pct_Str = p > 0 ? ((p * 100) < 5 ? (p * 100).toFixed(2) : (p * 100).toFixed(1)) : "";
			rows.push(
				"<tr class = \"" + (reg.obtained ? "is_Step_Done" : "") + "\">"
				+ "<td><strong>" + (reg.link ? ("<a href = \"" + escape_HTML_Attribute(reg.link) + "\" onclick = \"return handle_Item_Name_Click(event, '" + safe_Key + "', '');\">" + escape_HTML_Attribute(reg.name) + "</a>") : escape_HTML_Attribute(reg.name)) + "</strong> (ML " + reg.ml + ")" + (reg.obtained ? " <span class = \"pl_Pill is_Claimed\">Obtained ✓</span>" : "") + "</td>"
				+ "<td>" + (quest_List_HTML || "-") + "</td>"
				+ "<td>" + (p > 0 ? ("<strong>" + best_Pct_Str + "%</strong>") : "—") + "</td>"
				+ "<td>" + (Number.isFinite(exp_Runs) ? ("<strong>" + exp_Runs.toFixed(1) + "</strong> runs<div class = \"pl_Sub_Hint\">50%: " + runs_50 + " · 90%: " + runs_90 + "</div>") : "—") + "</td>"
				+ "<td>" + ransack_Fit + "</td>"
				+ "<td><button type = \"button\" class = \"inline_Small_Button danger_Action_Btn\" onclick = \"toggle_Item_Wishlist('" + safe_Key + "')\">✕</button></td>"
				+ "</tr>"
			);
		}
		if(wl_Summary)
		{
			wl_Summary.innerHTML = "<span><strong>" + unobtained_Cnt + "</strong> Active Chase Items (<strong>" + wishlisted_Item_Keys.length + "</strong> pinned total)</span>"
				+ "<span class = \"pl_Sub_Hint\">Drop probabilities automatically include your active VIP, Elixir of Discovery, Djinn Boost, and Reaper skull bonuses!</span>";
		}
		wl_Body.innerHTML = rows.length > 0
			? rows.join("")
			: "<tr><td colspan = \"6\" style = \"text-align:center;padding:12px;\">No items pinned yet. Add items above or click <strong>★ Wishlist</strong> inside any item's <code>+</code> value popover in the table!</td></tr>";
	}

	// Render Live 7-Day Chest Ransack Monitor (scan recent_Completions directly instead of 968 rows)
	if(rk_Body)
	{
		const active_Ransacks = [];
		const seen_R_Keys = new Set();
		if(Array.isArray(recent_Completions) && typeof row_ID_To_Index_Map !== "undefined")
		{
			for(let i = 0; i < recent_Completions.length; i++)
			{
				const s = recent_Completions[i];
				if(!s || !s.name) { continue; }
				const rid = (s.tier || "Heroic") + "::" + s.name;
				if(seen_R_Keys.has(rid)) { continue; }
				seen_R_Keys.add(rid);
				const r_Idx = row_ID_To_Index_Map.get(rid);
				if(r_Idx === undefined) { continue; }
				const r = table_Body_Array[r_Idx];
				if(!r) { continue; }
				const info = get_Quest_Ransack_Info(r);
				if(info.count > 0)
				{
					active_Ransacks.push({ row: r, info: info });
				}
			}
		}
		active_Ransacks.sort((a, b) => b.info.count - a.info.count);
		const rk_Rows = active_Ransacks.map(item =>
		{
			const r = item.row;
			const inf = item.info;
			const pct = Math.min(100, Math.round((inf.count / 7) * 100));
			const status = inf.is_Ransacked
				? "<span class = \"ransack_Badge is_Ransacked\">RANSACKED (" + inf.count + "/7)</span>"
				: (inf.is_Warning ? "<span class = \"ransack_Badge is_Warning\">Warning (" + inf.count + "/7)</span>" : "<span class = \"pl_Pill is_Progress\">" + inf.count + "/7 runs</span>");
			return "<tr>"
				+ "<td><strong>" + escape_HTML_Attribute(r.adventure_Name) + "</strong> (" + r.adventure_Tier + " L" + r.level + ")</td>"
				+ "<td><div class = \"pl_Bar_Wrap\"><div class = \"pl_Bar_Fill" + (inf.is_Ransacked ? " is_Low" : (inf.is_Warning ? " is_Warn" : "")) + "\" style = \"width:" + pct + "%;\"></div></div></td>"
				+ "<td>" + status + "</td>"
				+ "<td>Oldest clears in <strong>" + escape_HTML_Attribute(inf.reset_Text || "<1h") + "</strong></td>"
				+ "</tr>";
		});
		rk_Body.innerHTML = rk_Rows.length > 0
			? rk_Rows.join("")
			: "<tr><td colspan = \"4\" style = \"text-align:center;padding:10px;\">No quests logged in the last 7 days — all chests are fresh (0/7)!</td></tr>";
	}
	render_Raid_Timers_Section();
}

/* ---------- 3b. Session Pace & TR ETA Dashboard ---------- */
function render_Session_Pace_Tab()
{
	const grid_El = document.getElementById("pl_Pace_Cards");
	const eta_El = document.getElementById("pl_Pace_ETA");
	const win_Sel = document.getElementById("pl_Pace_Window_Select");
	const win_Val = win_Sel ? win_Sel.value : "24h";
	if(!grid_El) { return; }

	const now_Ms = Date.now();
	const cutoffs = { "2h": 2 * 3600000, "24h": 24 * 3600000, "7d": 7 * 86400000, "all": Infinity };
	const max_Age = cutoffs[win_Val] || 24 * 3600000;

	const entries = [];
	if(Array.isArray(recent_Completions))
	{
		for(let i = 0; i < recent_Completions.length; i++)
		{
			const s = recent_Completions[i];
			const ts = typeof parse_Snapshot_Timestamp_Ms === "function" ? parse_Snapshot_Timestamp_Ms(s) : Number(s.timestamp_Ms || 0);
			if(max_Age === Infinity || (Number.isFinite(ts) && (now_Ms - ts) <= max_Age))
			{
				entries.push({ snap: s, ts: ts });
			}
		}
	}

	if(entries.length === 0)
	{
		grid_El.innerHTML = "<div class = \"pl_Gap_Card\">No completions logged in this window yet. Complete quests or click <strong>+ Log Run</strong> to start tracking XP/hr, RXP/hr, and TR ETA!</div>";
		if(eta_El) { eta_El.innerHTML = ""; }
		return;
	}

	let sum_XP = 0, sum_RXP = 0, sum_Favor = 0, sum_SXP = 0, sum_Frags = 0, sum_Quest_Min = 0;
	let min_Ts = Infinity, max_Ts = 0;
	for(let i = 0; i < entries.length; i++)
	{
		const s = entries[i].snap;
		sum_XP += Number(s.total_XP || 0);
		sum_RXP += Number(s.reaper_XP || 0);
		sum_Favor += Number(s.favor || 0);
		sum_SXP += Number(s.sentient || 0);
		sum_Frags += Number(s.frags || 0);
		const dur = (s.actual_Time !== null && s.actual_Time !== undefined && s.actual_Time !== "" && Number(s.actual_Time) > 0)
			? Number(s.actual_Time)
			: Number(s.est_Time || 0);
		sum_Quest_Min += Math.max(0, dur);
		if(Number.isFinite(entries[i].ts) && entries[i].ts > 0)
		{
			if(entries[i].ts < min_Ts) { min_Ts = entries[i].ts; }
			if(entries[i].ts > max_Ts) { max_Ts = entries[i].ts; }
		}
	}

	// Calculate active wall-clock span across clustered sessions (ignore gaps > 45 min between separate play sessions)
	const sorted_Ts = entries.filter(e => Number.isFinite(e.ts) && e.ts > 0).sort((a, b) => a.ts - b.ts);
	let session_Wall_Min = 0;
	for(let i = 0; i < sorted_Ts.length; i++)
	{
		const s = sorted_Ts[i].snap;
		const dur = Math.max(0.5, Number((s.actual_Time > 0 ? s.actual_Time : s.est_Time) || 1));
		if(i === 0)
		{
			session_Wall_Min += dur;
		}
		else
		{
			const gap_Min = (sorted_Ts[i].ts - sorted_Ts[i - 1].ts) / 60000;
			session_Wall_Min += (gap_Min > 45) ? dur : Math.max(dur, gap_Min);
		}
	}
	const eff_Hours = Math.max(1 / 60, (session_Wall_Min > 0 ? session_Wall_Min : sum_Quest_Min) / 60);
	const xp_Per_Hr = Math.round(sum_XP / eff_Hours);
	const active_Hours = Math.max(1 / 60, sum_Quest_Min / 60);
	const active_XP_Per_Hr = Math.round(sum_XP / active_Hours);
	const rxp_Per_Hr = Math.round(sum_RXP / eff_Hours);
	const favor_Per_Hr = (sum_Favor / eff_Hours).toFixed(1);
	const quests_Per_Hr = (entries.length / eff_Hours).toFixed(1);
	const quest_Ratio_Pct = session_Wall_Min > 0 ? Math.min(100, Math.round((sum_Quest_Min / session_Wall_Min) * 100)) : 100;
	const downtime_Pct = Math.max(0, 100 - quest_Ratio_Pct);
	const logged_Life_Active = (typeof active_Time_Log !== "undefined" && active_Time_Log)
		? Number((active_Time_Log.life_Quest_Min || 0) + (active_Time_Log.life_Wilderness_Min || 0))
		: 0;
	const pot_Str_Window = typeof format_XP_Potion_Estimate_Text === "function" ? format_XP_Potion_Estimate_Text(sum_Quest_Min) : "";
	const pot_Str_Life = typeof format_XP_Potion_Estimate_Text === "function" ? format_XP_Potion_Estimate_Text(logged_Life_Active) : "";

	grid_El.innerHTML =
		"<div class = \"pl_Pace_Card\"><div class = \"pl_Pace_Lbl\">Experience Pace</div><div class = \"pl_Pace_Val\">" + xp_Per_Hr.toLocaleString() + " XP/hr</div><div class = \"pl_Sub_Hint\">" + sum_XP.toLocaleString() + " XP across " + entries.length + " runs (" + active_XP_Per_Hr.toLocaleString() + " XP/active hr)</div></div>"
		+ "<div class = \"pl_Pace_Card\"><div class = \"pl_Pace_Lbl\">Reaper XP Pace</div><div class = \"pl_Pace_Val\">" + rxp_Per_Hr.toLocaleString() + " RXP/hr</div><div class = \"pl_Sub_Hint\">" + sum_RXP.toLocaleString() + " RXP · " + sum_Frags.toFixed(1) + " Frags</div></div>"
		+ "<div class = \"pl_Pace_Card\"><div class = \"pl_Pace_Lbl\">Favor &amp; Loot Pace</div><div class = \"pl_Pace_Val\">" + favor_Per_Hr + " Favor/hr</div><div class = \"pl_Sub_Hint\">" + quests_Per_Hr + " quests/hr · " + Math.round(sum_SXP).toLocaleString() + " SXP</div></div>"
		+ "<div class = \"pl_Pace_Card\"><div class = \"pl_Pace_Lbl\">Active Quest/Wilderness (Potion Time)</div><div class = \"pl_Pace_Val\">" + format_Duration_Hours_Minutes(sum_Quest_Min) + " (" + quest_Ratio_Pct + "%)</div><div class = \"pl_Sub_Hint\">Window pots: " + escape_HTML_Attribute(pot_Str_Window || "—") + " · " + downtime_Pct + "% public/travel paused" + (logged_Life_Active > 0 ? (" · Live life log: " + format_Duration_Hours_Minutes(logged_Life_Active) + " (" + escape_HTML_Attribute(pot_Str_Life) + ")") : "") + "</div></div>";

	if(eta_El)
	{
		const has_Exp_Lvl = (typeof has_Explicit_Level_Or_Character === "function") ? has_Explicit_Level_Or_Character() : true;
		const cur_Lvl = has_Exp_Lvl
			? (typeof get_Effective_Level === "function" ? get_Effective_Level() : 1)
			: 1;
		const life_Type = Number((document.getElementById("goal_Life_Type_Select") || {}).value || 3);
		const cur_Cum_XP = get_Cumulative_XP_For_Level(cur_Lvl, life_Type);
		const milestones = [20, 30, 36].filter(t => t > cur_Lvl);
		if(milestones.length === 0)
		{
			eta_El.innerHTML = "<div class = \"pl_Good_Box\">You are already at Level Cap (L" + cur_Lvl + ")!</div>";
		}
		else
		{
			const rows = milestones.map(t =>
			{
				const rem_XP = Math.max(0, get_Cumulative_XP_For_Level(t, life_Type) - cur_Cum_XP);
				const hrs = xp_Per_Hr > 0 ? (rem_XP / xp_Per_Hr) : Infinity;
				const active_Min_Needed = active_XP_Per_Hr > 0 ? ((rem_XP / active_XP_Per_Hr) * 60) : Infinity;
				const eta_Txt = Number.isFinite(hrs) ? (hrs < 1 ? (Math.round(hrs * 60) + " min") : (hrs.toFixed(1) + " hrs")) : "—";
				const pot_Eta = Number.isFinite(active_Min_Needed) && typeof format_XP_Potion_Estimate_Text === "function"
					? (" · Active Quest/Wild: <strong>" + format_Duration_Hours_Minutes(active_Min_Needed) + "</strong> (" + format_XP_Potion_Estimate_Text(active_Min_Needed) + ")")
					: "";
				return "<div class = \"pl_Curve_Row\"><strong>To Level " + t + ":</strong> <span>" + rem_XP.toLocaleString() + " XP remaining → Est. <strong>" + eta_Txt + "</strong> wall" + pot_Eta + "</span></div>";
			});
			eta_El.innerHTML = "<div class = \"option_Subgroup\"><div class = \"option_Section_Heading\">Estimated TR / Leveling ETA &amp; XP Potion Budget (from L" + cur_Lvl + ")</div>" + rows.join("") + "</div>";
		}
	}
}

/* ---------- Level-Bracket XP/min Evaluator Tab ---------- */
function apply_Bracket_Median_Weight_Mode()
{
	const sel = document.getElementById("xp_Weight_Mode_Select");
	const win_Prev = document.getElementById("pl_Bracket_Window_Preview");
	const win_Main = document.getElementById("xp_Bracket_Window_Input");
	if(win_Prev && win_Main) { win_Main.value = win_Prev.value; }
	if(sel) { sel.value = "bracket_median"; }
	if(typeof on_XP_Weight_Mode_Changed === "function") { on_XP_Weight_Mode_Changed(); }
	show_Toast_Message("Switched XP Weight to Level-Bracket XP/min Normalized!");
	render_Level_Brackets_Tab();
}

function apply_Level_Relative_Weight_Mode()
{
	const sel = document.getElementById("xp_Weight_Mode_Select");
	if(sel) { sel.value = "level_relative"; }
	if(typeof on_XP_Weight_Mode_Changed === "function") { on_XP_Weight_Mode_Changed(); }
	show_Toast_Message("Switched XP Weight to Level-Scaled (% of Quest Level XP)!");
	render_Level_Brackets_Tab();
}

function filter_Table_To_Level_Bracket(tier, level, win)
{
	const lo = Math.max(1, level - win);
	const hi = Math.min(41, level + win);
	if(level_Lower_Limit_Input_Box_Element) { level_Lower_Limit_Input_Box_Element.value = String(lo); }
	if(level_Upper_Limit_Input_Box_Element) { level_Upper_Limit_Input_Box_Element.value = String(hi); }
	if(typeof adventure_Tier_Name_To_Checkbox_Element_Map !== "undefined")
	{
		for(const [t_Name, cb] of adventure_Tier_Name_To_Checkbox_Element_Map.entries())
		{
			cb.checked = (t_Name !== tier);
		}
	}
	filter_Table_Rows();
	const wt_Col = column_Name_To_Array_Index.total_Weight_Over_Time;
	if(wt_Col !== undefined && typeof sort_Table === "function")
	{
		column_Properties[wt_Col].ascending = -1;
		if(current_Sort_Selection === wt_Col) { column_Properties[wt_Col].ascending = 1; }
		sort_Table(wt_Col);
	}
	close_Planners_Modal();
	show_Toast_Message("Filtered to " + tier + " L" + lo + "–" + hi + " sorted by Weight / Time");
}

function render_Level_Brackets_Tab()
{
	const body_El = document.getElementById("pl_Brackets_Body");
	const summary_El = document.getElementById("pl_Brackets_Summary");
	const tier_Sel = document.getElementById("pl_Bracket_Tier_Filter");
	const win_Inp = document.getElementById("pl_Bracket_Window_Preview");
	if(!body_El || typeof rebuild_Level_Bracket_XP_Cache !== "function") { return; }

	const tier_Filter = tier_Sel ? tier_Sel.value : "ALL";
	const win = Math.max(0, Math.min(5, Math.round(Number(win_Inp ? win_Inp.value : 1))));
	const cache = rebuild_Level_Bracket_XP_Cache(win, true);
	const life_Type = typeof get_Active_Life_Type_For_XP_Weight === "function" ? get_Active_Life_Type_For_XP_Weight() : 3;
	const active_Mode = typeof get_Active_XP_Weight_Mode === "function" ? get_Active_XP_Weight_Mode() : "flat";

	const entries = Array.from(cache.values()).filter(b => tier_Filter === "ALL" || b.tier === tier_Filter);
	entries.sort((a, b) => (a.level - b.level) || a.tier.localeCompare(b.tier));

	if(summary_El)
	{
		const mode_Txt = active_Mode === "bracket_median" ? "Level-Bracket XP/min" : (active_Mode === "level_relative" ? "Level-Scaled (% of Level)" : "Flat Divisor");
		summary_El.innerHTML = "<span>Active XP Weight Mode: <strong>" + mode_Txt + "</strong></span>"
			+ "<span>Brackets Evaluated: <strong>" + entries.length + "</strong> (±" + win + " level window · " + (life_Type === 1 ? "1st" : (life_Type === 2 ? "2nd" : "3rd+")) + " Life)</span>";
	}

	const rows = [];
	for(let i = 0; i < entries.length; i++)
	{
		const b = entries[i];
		const base_L = b.tier === "Heroic" ? Math.max(1, Math.min(19, b.level)) : (b.tier === "Epic" ? Math.max(20, Math.min(29, b.level)) : Math.max(30, Math.min(35, b.level)));
		const lvl_XP = Math.max(1000, get_Cumulative_XP_For_Level(base_L + 1, life_Type) - get_Cumulative_XP_For_Level(base_L, life_Type));
		const med_Pct = (b.median / lvl_XP) * 100;
		const top_Pct = (b.top_XPM / lvl_XP) * 100;
		const top_Name = b.top_Row ? b.top_Row.adventure_Name : "-";
		const safe_RID = b.top_Row ? escape_HTML_Attribute(get_Row_ID(b.top_Row)).replace(/'/g, "\\'") : "";
		const safe_Name = escape_HTML_Attribute(top_Name).replace(/'/g, "\\'");

		rows.push(
			"<tr>"
			+ "<td><strong>" + escape_HTML_Attribute(b.tier) + " L" + b.level + "</strong> <span class = \"pl_Sub_Hint\">(L" + b.min_Lvl + "–" + b.max_Lvl + ")</span></td>"
			+ "<td>" + b.count + "</td>"
			+ "<td>" + Math.round(lvl_XP).toLocaleString() + "</td>"
			+ "<td><strong>" + Math.round(b.median).toLocaleString() + "</strong> /m</td>"
			+ "<td>" + med_Pct.toFixed(2) + "% /m</td>"
			+ "<td><button type = \"button\" class = \"gr_Quest_Jump_Btn\" onclick = \"close_Planners_Modal(); scroll_To_And_Highlight_Quest_Row('" + safe_RID + "', '" + safe_Name + "')\">" + escape_HTML_Attribute(top_Name) + "</button> <span class = \"pl_Sub_Hint\">" + Math.round(b.top_XPM).toLocaleString() + "/m (" + top_Pct.toFixed(1) + "%/m)</span></td>"
			+ "<td><button type = \"button\" class = \"inline_Small_Button\" onclick = \"filter_Table_To_Level_Bracket('" + b.tier + "', " + b.level + ", " + win + ")\">Filter &amp; Sort</button></td>"
			+ "</tr>"
		);
	}
	body_El.innerHTML = rows.length > 0 ? rows.join("") : "<tr><td colspan = \"7\" style = \"text-align:center;padding:12px;\">No quests available for selected tier.</td></tr>";
}

/* ---------- Unified Planners & Dashboards Modal Controls ---------- */
function open_Planners_Modal(tab = "sagas")
{
	const modal = document.getElementById("planners_Modal");
	if(!modal) { return; }
	modal.style.display = "flex";
	switch_Planners_Tab(tab);
}

function close_Planners_Modal()
{
	const modal = document.getElementById("planners_Modal");
	if(modal) { modal.style.display = "none"; }
}

function switch_Planners_Tab(tab_Name)
{
	const tabs = ["sagas", "xp_curve", "brackets", "proximity", "hub_map", "travel_map", "wishlist", "gear_planner", "combat_calc", "level_planner", "past_lives", "pace"];
	for(let i = 0; i < tabs.length; i++)
	{
		const t = tabs[i];
		const btn = document.getElementById("pl_Tab_Btn_" + t);
		const panel = document.getElementById("pl_Panel_" + t);
		if(btn) { btn.classList.toggle("is_Active_Tab", t === tab_Name); }
		if(panel) { panel.style.display = (t === tab_Name) ? "block" : "none"; }
	}
	if(tab_Name === "sagas") { render_Saga_Dashboard_Tab(); }
	else if(tab_Name === "xp_curve") { render_XP_Curve_Tab(); }
	else if(tab_Name === "brackets") { render_Level_Brackets_Tab(); }
	else if(tab_Name === "proximity") { render_Hub_Proximity_Tab(); }
	else if(tab_Name === "hub_map")
	{
		if(typeof mount_Hub_Map_Workspace === "function") { mount_Hub_Map_Workspace("modal"); }
		render_Hub_Map_Tab();
	}
	else if(tab_Name === "travel_map") { render_Travel_Map_Tab(); }
	else if(tab_Name === "wishlist")
	{
		populate_Wishlist_Search_Dropdown((document.getElementById("pl_Wishlist_Search") || {}).value || "");
		render_Wishlist_And_Ransack_Tab();
	}
	else if(tab_Name === "gear_planner")
	{
		if(typeof render_Gear_Planner_Tab === "function") { render_Gear_Planner_Tab(); }
		else if(typeof ensure_Lazy_Script_Group === "function")
		{
			const p_El = document.getElementById("pl_Panel_gear_planner");
			if(p_El) { p_El.innerHTML = "<div class = \"history_Summary_Bar\" style = \"padding:16px;text-align:center;\">Loading Gear &amp; Set Planner…</div>"; }
			ensure_Lazy_Script_Group("gear_planner").then(function()
			{
				if(typeof render_Gear_Planner_Tab === "function") { render_Gear_Planner_Tab(); }
			});
		}
	}
	else if(tab_Name === "combat_calc")
	{
		if(typeof render_Combat_Calculator_Tab === "function" && window._monster_Bestiary_Details_Hydrated && typeof DDO_CORE_ABILITIES !== "undefined" && typeof simulate_Ability_Rotation === "function") { render_Combat_Calculator_Tab(); }
		else if(typeof ensure_Lazy_Script_Group === "function")
		{
			const p_El = document.getElementById("pl_Panel_combat_calc");
			if(p_El) { p_El.innerHTML = "<div class = \"history_Summary_Bar\" style = \"padding:16px;text-align:center;\">Loading DPS, Defense &amp; Rotation Optimizer…</div>"; }
			ensure_Lazy_Script_Group("combat_calc").then(function()
			{
				if(typeof render_Combat_Calculator_Tab === "function") { render_Combat_Calculator_Tab(); }
			});
		}
	}
	else if(tab_Name === "level_planner")
	{
		if(typeof render_Level_Planner_Tab === "function") { render_Level_Planner_Tab(); }
		else if(typeof ensure_Lazy_Script_Group === "function")
		{
			const p_El = document.getElementById("pl_Panel_level_planner");
			if(p_El) { p_El.innerHTML = "<div class = \"history_Summary_Bar\" style = \"padding:16px;text-align:center;\">Loading Level Planner…</div>"; }
			ensure_Lazy_Script_Group("level_planner").then(function()
			{
				if(typeof render_Level_Planner_Tab === "function") { render_Level_Planner_Tab(); }
			});
		}
	}
	else if(tab_Name === "past_lives") { render_Past_Lives_Tab(); }
	else if(tab_Name === "pace") { render_Session_Pace_Tab(); }
}

function reset_Planners_State_For_New_Life()
{
	claimed_Sagas_This_Life = {};
}
