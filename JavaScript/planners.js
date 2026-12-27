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
			const sq_Name = String(active_Hub_Map_Custom_Start_Pt.source_Quest.name || "").toLowerCase();
			const match_Row = table_Body_Array.find(r => String(r.adventure_Name || "").toLowerCase() === sq_Name);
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
				typeof close_Row_Difficulty_Popover === "function" ? close_Row_Difficulty_Popover : null,
				typeof close_Item_Value_Popover === "function" ? close_Item_Value_Popover : null,
				typeof close_Monster_Kills_Popover === "function" ? close_Monster_Kills_Popover : null,
				typeof close_Quest_Tags_Popover === "function" ? close_Quest_Tags_Popover : null
			];
			const modal_Ids = [
				"planners_Modal", "quest_Guides_Modal", "custom_Entry_Modal",
				"edit_Snapshot_Modal", "completion_History_Modal", "new_Life_Modal", "help_Legend_Modal"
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
		"- Field (XP / Chest Drop Rate / Optionals / Timing / Monster Kills / Notes):",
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
		update_Table_Columns("base_Time, travel_Time, total_Time, total_Weight_Over_Time");
		filter_Table_Rows();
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
function insert_Missing_Chain_Prereqs_Into_Steps(steps)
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
			const chains = QUEST_CHAINS_BY_TARGET.get(row.adventure_Name);
			if(chains && chains.length > 0)
			{
				for(let c = 0; c < chains.length; c++)
				{
					const prereqs = chains[c].prereqs || [];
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

function is_Item_Wishlisted(item_Key)
{
	return Boolean(item_Key && wishlisted_Item_Keys.includes(item_Key));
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
	if(wishlist_Filter_Only_Active) { filter_Table_Rows(); }
	const pl_Modal = document.getElementById("planners_Modal");
	if(pl_Modal && pl_Modal.style.display !== "none") { render_Wishlist_And_Ransack_Tab(); }
	mark_State_Dirty();
}

function compute_Item_Pull_Probability_In_Row(row, item_Key)
{
	if(!row || !Array.isArray(row.available_Items)) { return { prob: 0, sources: [] }; }
	const chest_Props = row.chest_Properties || {};
	const items = row.available_Items;
	const diff = get_Effective_Difficulty(row);
	const bonus = get_Total_Named_Item_Bonus(row);

	const channel_Defs = [
		{ suffix: "_Named_Item_Chance", table: "Named_Item_Drop", uses_Bonus: true },
		{ suffix: "_Rare_Item_Upgrade_Chance", table: "Rare_Item_Drop", uses_Bonus: false },
		{ suffix: "_Extra_Item_Chance", table: "Extra_Item_Drop", uses_Bonus: false },
		{ suffix: "_Extra_Item_2_Chance", table: "Extra_Item_Drop_2", uses_Bonus: false },
		{ suffix: "_Ingredient_Chance", table: "Ingredient_Drop", uses_Bonus: false },
		{ suffix: "_Ingredient_2_Chance", table: "Ingredient_Drop_2", uses_Bonus: false },
		{ suffix: "_Filigree_Chance", table: "Filigree_Drop", uses_Bonus: false },
		{ suffix: "_Creature_Companion_Chance", table: "Creature_Companion_Drop", uses_Bonus: false }
	];

	let miss_Prob = 1.0;
	const sources = [];

	// Check End Reward Selection
	const end_Chance = Number(chest_Props.end_Reward_Item_Chance || 0);
	if(end_Chance > 0)
	{
		let end_Total_W = 0;
		let end_Target_W = 0;
		for(let i = 0; i < items.length; i++)
		{
			if(Array.isArray(items[i].drops_From) && items[i].drops_From.includes("End_Reward_Selection"))
			{
				const w = Number(items[i].drop_Table_Weight || 1);
				end_Total_W += w;
				if(get_Item_Key(items[i]) === item_Key) { end_Target_W += w; }
			}
		}
		if(end_Target_W > 0 && end_Total_W > 0)
		{
			const choices = Number(chest_Props.end_Reward_Choices || 0);
			const p_End = choices > 0 ? Math.min(1, end_Chance * Math.min(1, choices * (end_Target_W / end_Total_W))) : Math.min(1, end_Chance * (end_Target_W / end_Total_W));
			miss_Prob *= (1 - p_End);
			sources.push("End Reward (" + (p_End * 100).toFixed(1) + "%)");
		}
	}

	// Collect chests where target item drops
	const target_Chests = new Set();
	for(let i = 0; i < items.length; i++)
	{
		if(get_Item_Key(items[i]) === item_Key && Array.isArray(items[i].drops_From))
		{
			for(let j = 0; j < items[i].drops_From.length; j++)
			{
				if(items[i].drops_From[j] !== "End_Reward_Selection")
				{
					target_Chests.add(items[i].drops_From[j]);
				}
			}
		}
	}

	for(const chest_Name of target_Chests)
	{
		const rare_Upgrade_Rate = Math.min(1, Number(chest_Props[chest_Name + "_Rare_Item_Upgrade_Chance"] || 0));
		for(let c = 0; c < channel_Defs.length; c++)
		{
			const ch = channel_Defs[c];
			const base_Rate = Number(chest_Props[chest_Name + ch.suffix] || 0);
			if(base_Rate <= 0) { continue; }
			let total_W = 0;
			let target_W = 0;
			for(let k = 0; k < items.length; k++)
			{
				const it = items[k];
				if(Array.isArray(it.drops_From) && it.drops_From.includes(chest_Name) && Array.isArray(it.drop_Table) && it.drop_Table.includes(ch.table))
				{
					const w = Number(it.drop_Table_Weight || 1);
					total_W += w;
					if(get_Item_Key(it) === item_Key) { target_W += w; }
				}
			}
			if(target_W <= 0 || total_W <= 0) { continue; }
			let pool_Chance = ch.uses_Bonus ? Math.min(1, scale_Named_Item_Rate_For_Difficulty(base_Rate, diff) + bonus) : Math.min(1, base_Rate);
			if(ch.table === "Named_Item_Drop") { pool_Chance *= (1 - rare_Upgrade_Rate); }
			else if(ch.table === "Rare_Item_Drop")
			{
				const base_Named = Math.min(1, scale_Named_Item_Rate_For_Difficulty(Number(chest_Props[chest_Name + "_Named_Item_Chance"] || 0), diff) + bonus);
				pool_Chance = base_Named * rare_Upgrade_Rate;
			}
			const p = Math.min(1, pool_Chance * (target_W / total_W));
			if(p > 0)
			{
				miss_Prob *= (1 - p);
				sources.push(chest_Name.replace(/_/g, " ") + " (" + (p * 100).toFixed(1) + "%)");
			}
		}
	}
	return { prob: Math.max(0, Math.min(1, 1 - miss_Prob)), sources: sources };
}

function get_Wishlist_Row_ID_Set()
{
	const set = new Set();
	for(let i = 0; i < wishlisted_Item_Keys.length; i++)
	{
		const reg = ITEMS_BY_ID.get(wishlisted_Item_Keys[i]);
		if(!reg || reg.obtained) { continue; }
		for(let j = 0; j < reg.row_Indices.length; j++)
		{
			const r = table_Body_Array[reg.row_Indices[j]];
			if(r) { set.add(get_Row_ID(r)); }
		}
	}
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
			for(let r = 0; r < reg.row_Indices.length; r++)
			{
				const row = table_Body_Array[reg.row_Indices[r]];
				if(!row) { continue; }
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
				return "<div><strong>" + escape_HTML_Attribute(d.row.adventure_Name) + "</strong> (" + d.row.adventure_Tier + " L" + d.row.level + ") — " + (d.prob * 100).toFixed(1) + "%" + rk_Tag + "</div>";
			}).join("");

			rows.push(
				"<tr class = \"" + (reg.obtained ? "is_Step_Done" : "") + "\">"
				+ "<td><strong>" + (reg.link ? ("<a href = \"" + escape_HTML_Attribute(reg.link) + "\" target = \"_blank\" rel = \"noopener\">" + escape_HTML_Attribute(reg.name) + "</a>") : escape_HTML_Attribute(reg.name)) + "</strong> (ML " + reg.ml + ")" + (reg.obtained ? " <span class = \"pl_Pill is_Claimed\">Obtained ✓</span>" : "") + "</td>"
				+ "<td>" + (quest_List_HTML || "-") + "</td>"
				+ "<td>" + (p > 0 ? ("<strong>" + (p * 100).toFixed(1) + "%</strong>") : "—") + "</td>"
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

	// Render Live 7-Day Chest Ransack Monitor
	if(rk_Body)
	{
		const active_Ransacks = [];
		for(let i = 0; i < table_Body_Array.length; i++)
		{
			const r = table_Body_Array[i];
			const info = get_Quest_Ransack_Info(r);
			if(info.count > 0)
			{
				active_Ransacks.push({ row: r, info: info });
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
	const rxp_Per_Hr = Math.round(sum_RXP / eff_Hours);
	const favor_Per_Hr = (sum_Favor / eff_Hours).toFixed(1);
	const quests_Per_Hr = (entries.length / eff_Hours).toFixed(1);
	const quest_Ratio_Pct = session_Wall_Min > 0 ? Math.min(100, Math.round((sum_Quest_Min / session_Wall_Min) * 100)) : 100;
	const downtime_Pct = Math.max(0, 100 - quest_Ratio_Pct);

	grid_El.innerHTML =
		"<div class = \"pl_Pace_Card\"><div class = \"pl_Pace_Lbl\">Experience Pace</div><div class = \"pl_Pace_Val\">" + xp_Per_Hr.toLocaleString() + " XP/hr</div><div class = \"pl_Sub_Hint\">" + sum_XP.toLocaleString() + " XP across " + entries.length + " runs</div></div>"
		+ "<div class = \"pl_Pace_Card\"><div class = \"pl_Pace_Lbl\">Reaper XP Pace</div><div class = \"pl_Pace_Val\">" + rxp_Per_Hr.toLocaleString() + " RXP/hr</div><div class = \"pl_Sub_Hint\">" + sum_RXP.toLocaleString() + " RXP · " + sum_Frags.toFixed(1) + " Frags</div></div>"
		+ "<div class = \"pl_Pace_Card\"><div class = \"pl_Pace_Lbl\">Favor &amp; Loot Pace</div><div class = \"pl_Pace_Val\">" + favor_Per_Hr + " Favor/hr</div><div class = \"pl_Sub_Hint\">" + quests_Per_Hr + " quests/hr · " + Math.round(sum_SXP).toLocaleString() + " SXP</div></div>"
		+ "<div class = \"pl_Pace_Card\"><div class = \"pl_Pace_Lbl\">Quest vs. Travel/Tavern</div><div class = \"pl_Pace_Val\">" + quest_Ratio_Pct + "% in quest</div><div class = \"pl_Sub_Hint\">" + downtime_Pct + "% travel/tavern (" + sum_Quest_Min.toFixed(0) + "m / " + session_Wall_Min.toFixed(0) + "m active)</div></div>";

	if(eta_El)
	{
		const cur_Lvl = typeof get_Effective_Level === "function" ? get_Effective_Level() : 1;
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
				const eta_Txt = Number.isFinite(hrs) ? (hrs < 1 ? (Math.round(hrs * 60) + " min") : (hrs.toFixed(1) + " hrs")) : "—";
				return "<div class = \"pl_Curve_Row\"><strong>To Level " + t + ":</strong> <span>" + rem_XP.toLocaleString() + " XP remaining → Est. <strong>" + eta_Txt + "</strong> at current pace (" + xp_Per_Hr.toLocaleString() + " XP/hr)</span></div>";
			});
			eta_El.innerHTML = "<div class = \"option_Subgroup\"><div class = \"option_Section_Heading\">Estimated TR / Leveling ETA (from L" + cur_Lvl + ")</div>" + rows.join("") + "</div>";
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
	const cache = rebuild_Level_Bracket_XP_Cache(win);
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
	const tabs = ["sagas", "xp_curve", "brackets", "proximity", "hub_map", "travel_map", "wishlist", "past_lives", "pace"];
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
	else if(tab_Name === "past_lives") { render_Past_Lives_Tab(); }
	else if(tab_Name === "pace") { render_Session_Pace_Tab(); }
}

function reset_Planners_State_For_New_Life()
{
	claimed_Sagas_This_Life = {};
}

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

/* ---------- 6. Hub Proximity Score & Dense Area Cluster Planner ---------- */
let proximity_Current_Hub = "auto"; // "auto" | "none" | canonical hub name
let proximity_Min_WT_Cutoff = 0.5;
let active_Hub_Filter = "";
let hub_Proximity_Cache = new Map(); // hubName -> metrics object

function get_Effective_Current_Hub_Info()
{
	if(proximity_Current_Hub === "none")
	{
		return { hub: "", realm: "", raw_Loc: "", source: "none" };
	}
	if(proximity_Current_Hub === "auto")
	{
		const is_Tracking_On = Boolean(typeof location_Retrieval_Interval_ID !== "undefined" && location_Retrieval_Interval_ID !== "");
		const is_Online = Boolean(typeof is_Tracked_Character_Online === "undefined" || is_Tracked_Character_Online === true);
		if(!is_Tracking_On || !is_Online)
		{
			return { hub: "", realm: "", raw_Loc: "", source: !is_Tracking_On ? "auto_idle" : "auto_offline" };
		}
		const live_Loc = (typeof last_Location_Entered_String !== "undefined" && last_Location_Entered_String)
			? last_Location_Entered_String
			: (current_Location_Element && current_Location_Element.textContent !== "Unknown Location" ? current_Location_Element.textContent : "");
		if(!live_Loc)
		{
			return { hub: "", realm: "", raw_Loc: "", source: "auto_idle" };
		}
		if(/\b(daedalean|stormglory|windspyre|volant)\b|guild airship/i.test(live_Loc))
		{
			return { hub: "Guild Airship", realm: "Stormreach", raw_Loc: live_Loc, source: "auto_live" };
		}
		const info = get_Location_Hub_Info(live_Loc);
		return { hub: info.hub, realm: info.realm, raw_Loc: live_Loc, source: "auto_live" };
	}
	const info = get_Location_Hub_Info(proximity_Current_Hub);
	return { hub: proximity_Current_Hub, realm: info.realm, raw_Loc: proximity_Current_Hub, source: "manual" };
}

function populate_Proximity_Hub_Dropdown()
{
	const sel = document.getElementById("pl_Prox_Current_Hub_Select");
	if(!sel || typeof get_Location_Hub_Info !== "function") { return; }
	const hubs = new Set();
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const info = get_Location_Hub_Info(table_Body_Array[i].location);
		if(info.hub && info.hub !== "Other") { hubs.add(info.hub); }
	}
	const sorted = Array.from(hubs).sort((a, b) => a.localeCompare(b));
	sel.replaceChildren();
	const opt_Auto = document.createElement("option");
	opt_Auto.value = "auto";
	opt_Auto.textContent = "Auto (Live DDO Audit)";
	sel.appendChild(opt_Auto);
	const opt_None = document.createElement("option");
	opt_None.value = "none";
	opt_None.textContent = "None (Pure Density)";
	sel.appendChild(opt_None);
	for(let i = 0; i < sorted.length; i++)
	{
		const opt = document.createElement("option");
		opt.value = sorted[i];
		opt.textContent = sorted[i];
		sel.appendChild(opt);
	}
	sel.value = (proximity_Current_Hub === "auto" || proximity_Current_Hub === "none" || hubs.has(proximity_Current_Hub)) ? proximity_Current_Hub : "auto";
}

function get_Proximity_Settings_For_Save()
{
	const rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
	const amort = typeof get_Proximity_Amortize_Mode === "function" ? get_Proximity_Amortize_Mode() : "soft";
	return {
		current_Hub: proximity_Current_Hub,
		min_WT_Cutoff: proximity_Min_WT_Cutoff,
		min_Per_Load: rules.min_Per_Load,
		walk_Extra_Min: rules.walk_Extra_Min,
		recall_Overhead_Sec: rules.recall_Overhead_Sec,
		teleport_Overhead_Sec: rules.teleport_Overhead_Sec,
		hall_Of_Heroes_Overhead_Sec: rules.hall_Of_Heroes_Overhead_Sec,
		amortize_Mode: amort
	};
}

function restore_Proximity_Settings_From_Save(saved_Prox)
{
	if(!saved_Prox || typeof saved_Prox !== "object") { return; }
	if(typeof saved_Prox.current_Hub === "string") { proximity_Current_Hub = saved_Prox.current_Hub; }
	if(saved_Prox.min_WT_Cutoff !== undefined && Number.isFinite(Number(saved_Prox.min_WT_Cutoff)))
	{
		proximity_Min_WT_Cutoff = Math.max(0, Number(saved_Prox.min_WT_Cutoff));
	}
	const min_Inp = document.getElementById("pl_Prox_Min_WT_Input");
	if(min_Inp) { min_Inp.value = String(proximity_Min_WT_Cutoff); }
	if(saved_Prox.min_Per_Load !== undefined && typeof proximity_Min_Per_Load_Input_Box_Element !== "undefined" && proximity_Min_Per_Load_Input_Box_Element)
	{
		proximity_Min_Per_Load_Input_Box_Element.value = String(Math.max(0, Number(saved_Prox.min_Per_Load)));
	}
	if(saved_Prox.walk_Extra_Min !== undefined && typeof proximity_Walk_Extra_Min_Input_Box_Element !== "undefined" && proximity_Walk_Extra_Min_Input_Box_Element)
	{
		proximity_Walk_Extra_Min_Input_Box_Element.value = String(Math.max(0, Number(saved_Prox.walk_Extra_Min)));
	}
	if(saved_Prox.recall_Overhead_Sec !== undefined && Number.isFinite(Number(saved_Prox.recall_Overhead_Sec)))
	{
		const rc_El = document.getElementById("proximity_Recall_Overhead_Sec_Input");
		if(rc_El) { rc_El.value = String(Math.max(0, Number(saved_Prox.recall_Overhead_Sec))); }
	}
	if(saved_Prox.teleport_Overhead_Sec !== undefined && Number.isFinite(Number(saved_Prox.teleport_Overhead_Sec)))
	{
		const tp_El = document.getElementById("proximity_Teleport_Overhead_Sec_Input");
		if(tp_El) { tp_El.value = String(Math.max(0, Number(saved_Prox.teleport_Overhead_Sec))); }
	}
	if(saved_Prox.hall_Of_Heroes_Overhead_Sec !== undefined && Number.isFinite(Number(saved_Prox.hall_Of_Heroes_Overhead_Sec)))
	{
		const hoh_El = document.getElementById("proximity_HoH_Overhead_Sec_Input");
		if(hoh_El) { hoh_El.value = String(Math.max(0, Number(saved_Prox.hall_Of_Heroes_Overhead_Sec))); }
	}
	if(typeof saved_Prox.amortize_Mode === "string" && typeof proximity_Amortize_Mode_Select_Element !== "undefined" && proximity_Amortize_Mode_Select_Element)
	{
		proximity_Amortize_Mode_Select_Element.value = saved_Prox.amortize_Mode;
	}
}

/* ---------- Dynamic Editable & Auto-Learning Travel Map State ---------- */
let travel_Map_State = {
	auto_Learn_Mode: "smart_avg",
	max_Learn_Min: 3.5,
	strict_Transit_Only: true,
	mobility: Object.assign({}, typeof DDO_MOBILITY_DEFAULTS !== "undefined" ? DDO_MOBILITY_DEFAULTS : { preset: "standard_mount", sustained_Speed_Pct: 130, sprint_Boost_Pct: 0, sprint_Uptime_Pct: 0, mount_Speed_Pct: 200, mount_Summon_Sec: 1.5, pathing_Factor: 1.2, leaps: [] }),
	method_Costs: {},
	edge_Overrides: {},
	turn_Overrides: {},
	portal_Coords: {},
	custom_Edges: [],
	recent_Observations: []
};

function get_Active_Travel_Map_State()
{
	return travel_Map_State;
}

function get_Travel_Map_State_For_Save()
{
	return {
		auto_Learn_Mode: travel_Map_State.auto_Learn_Mode || "smart_avg",
		max_Learn_Min: Number(travel_Map_State.max_Learn_Min || 3.5),
		strict_Transit_Only: travel_Map_State.strict_Transit_Only !== false,
		mobility: JSON.parse(JSON.stringify(travel_Map_State.mobility || DDO_MOBILITY_DEFAULTS)),
		method_Costs: Object.assign({}, travel_Map_State.method_Costs || {}),
		edge_Overrides: JSON.parse(JSON.stringify(travel_Map_State.edge_Overrides || {})),
		turn_Overrides: JSON.parse(JSON.stringify(travel_Map_State.turn_Overrides || {})),
		portal_Coords: JSON.parse(JSON.stringify(travel_Map_State.portal_Coords || {})),
		custom_Edges: JSON.parse(JSON.stringify(travel_Map_State.custom_Edges || [])),
		recent_Observations: (travel_Map_State.recent_Observations || []).slice(0, 30)
	};
}

function restore_Travel_Map_State_From_Save(saved_Map)
{
	if(!saved_Map || typeof saved_Map !== "object") { return; }
	const base_Mob = typeof DDO_MOBILITY_DEFAULTS !== "undefined" ? DDO_MOBILITY_DEFAULTS : {};
	travel_Map_State = {
		auto_Learn_Mode: ["smart_avg", "faster_only", "overwrite", "off"].includes(saved_Map.auto_Learn_Mode) ? saved_Map.auto_Learn_Mode : "smart_avg",
		max_Learn_Min: (Number.isFinite(Number(saved_Map.max_Learn_Min)) && Number(saved_Map.max_Learn_Min) > 0) ? Number(saved_Map.max_Learn_Min) : 3.5,
		strict_Transit_Only: saved_Map.strict_Transit_Only !== false,
		mobility: Object.assign({}, base_Mob, (saved_Map.mobility && typeof saved_Map.mobility === "object") ? JSON.parse(JSON.stringify(saved_Map.mobility)) : {}),
		method_Costs: (saved_Map.method_Costs && typeof saved_Map.method_Costs === "object") ? Object.assign({}, saved_Map.method_Costs) : {},
		edge_Overrides: (saved_Map.edge_Overrides && typeof saved_Map.edge_Overrides === "object") ? JSON.parse(JSON.stringify(saved_Map.edge_Overrides)) : {},
		turn_Overrides: (saved_Map.turn_Overrides && typeof saved_Map.turn_Overrides === "object") ? JSON.parse(JSON.stringify(saved_Map.turn_Overrides)) : {},
		portal_Coords: (saved_Map.portal_Coords && typeof saved_Map.portal_Coords === "object") ? JSON.parse(JSON.stringify(saved_Map.portal_Coords)) : {},
		custom_Edges: Array.isArray(saved_Map.custom_Edges) ? JSON.parse(JSON.stringify(saved_Map.custom_Edges)) : [],
		recent_Observations: Array.isArray(saved_Map.recent_Observations) ? saved_Map.recent_Observations.slice(0, 30) : []
	};
	if(!Array.isArray(travel_Map_State.mobility.leaps)) { travel_Map_State.mobility.leaps = []; }
	sync_Travel_Map_Summary_Label();
}

function on_Travel_Time_Mode_Changed()
{
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		set_Total_Time(i);
		update_Travel_Time_To_Active_Timing_Profile(i);
		set_Total_Weight_Over_Time(i);
	}
	filter_Table_Rows();
	mark_State_Dirty();
}

function push_Mobility_Undo_Snapshot(label)
{
	const prev_Mob = JSON.parse(JSON.stringify(travel_Map_State.mobility || DDO_MOBILITY_DEFAULTS));
	push_Undo_Action(label, function()
	{
		travel_Map_State.mobility = prev_Mob;
		render_Mobility_Profile_UI();
		render_Portal_Coords_Preview();
		filter_Table_Rows();
	});
}

function apply_Mobility_Preset(preset_Key)
{
	if(typeof DDO_MOBILITY_PRESETS === "undefined" || !DDO_MOBILITY_PRESETS[preset_Key]) { return; }
	const p = DDO_MOBILITY_PRESETS[preset_Key];
	push_Mobility_Undo_Snapshot("Mobility preset (" + p.label + ")");
	travel_Map_State.mobility = {
		preset: preset_Key,
		sustained_Speed_Pct: p.sustained_Speed_Pct,
		sprint_Boost_Pct: p.sprint_Boost_Pct,
		sprint_Uptime_Pct: p.sprint_Uptime_Pct,
		mount_Speed_Pct: p.mount_Speed_Pct,
		mount_Summon_Sec: p.mount_Summon_Sec,
		pathing_Factor: p.pathing_Factor,
		leaps: Array.isArray(p.leaps) ? p.leaps.slice() : [],
		tumble_Skill: p.tumble_Skill !== undefined ? Number(p.tumble_Skill) : 0,
		tumble_Charges: p.tumble_Charges !== undefined ? Number(p.tumble_Charges) : 2,
		tumble_Feat_Defensive: Boolean(p.tumble_Feat_Defensive),
		tumble_Feat_Trick_Shot: Boolean(p.tumble_Feat_Trick_Shot),
		tumble_Feat_Leg_Trick_Shot: Boolean(p.tumble_Feat_Leg_Trick_Shot),
		jump_Skill: p.jump_Skill !== undefined ? Number(p.jump_Skill) : 40,
		feather_Fall: p.feather_Fall !== undefined ? Boolean(p.feather_Fall) : true
	};
	render_Mobility_Profile_UI();
	render_Portal_Coords_Preview();
	filter_Table_Rows();
	if(typeof is_Hub_Map_Visible === "function" && is_Hub_Map_Visible()) { render_Hub_Map_Tab(); }
	mark_State_Dirty();
}

function on_Mobility_Profile_Changed()
{
	push_Mobility_Undo_Snapshot("Mobility profile settings");
	const mob = travel_Map_State.mobility || Object.assign({}, DDO_MOBILITY_DEFAULTS);
	const read_Num = (id, fallback, lo, hi) =>
	{
		const el = document.getElementById(id);
		if(!el) { return fallback; }
		const v = Number(el.value);
		return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;
	};
	const read_Bool = (id) =>
	{
		const el = document.getElementById(id);
		return Boolean(el && el.checked);
	};
	mob.preset = "custom";
	mob.sustained_Speed_Pct = read_Num("tm_Mob_Sustained_Pct", 130, 50, 350);
	mob.sprint_Boost_Pct = read_Num("tm_Mob_Sprint_Pct", 0, 0, 100);
	mob.sprint_Uptime_Pct = read_Num("tm_Mob_Sprint_Uptime", 0, 0, 100);
	mob.mount_Speed_Pct = read_Num("tm_Mob_Mount_Select", 200, 0, 250);
	mob.mount_Summon_Sec = read_Num("tm_Mob_Mount_Cast", 1.5, 0, 5);
	mob.pathing_Factor = read_Num("tm_Mob_Pathing_Factor", 1.2, 1, 2);
	mob.tumble_Skill = Math.floor(read_Num("tm_Mob_Tumble_Skill", 0, 0, 200));
	mob.tumble_Charges = Math.round(read_Num("tm_Mob_Tumble_Charges", 2, 2, 6));
	mob.tumble_Feat_Defensive = read_Bool("tm_Mob_Tumble_Def");
	mob.tumble_Feat_Trick_Shot = read_Bool("tm_Mob_Tumble_Trick");
	mob.tumble_Feat_Leg_Trick_Shot = read_Bool("tm_Mob_Tumble_Leg_Trick");
	mob.jump_Skill = Math.round(read_Num("tm_Mob_Jump_Skill", 40, 0, 40));
	mob.feather_Fall = read_Bool("tm_Mob_Feather_Fall");
	travel_Map_State.mobility = mob;
	render_Mobility_Profile_UI();
	render_Portal_Coords_Preview();
	if(typeof is_Hub_Map_Visible === "function" && is_Hub_Map_Visible()) { render_Hub_Map_Tab(); }
	filter_Table_Rows();
	mark_State_Dirty();
}

function toggle_Mobility_Leap(leap_ID, checked)
{
	push_Mobility_Undo_Snapshot("Toggle leap (" + leap_ID + ")");
	const mob = travel_Map_State.mobility || Object.assign({}, DDO_MOBILITY_DEFAULTS);
	if(!Array.isArray(mob.leaps)) { mob.leaps = []; }
	mob.preset = "custom";
	if(checked && !mob.leaps.includes(leap_ID)) { mob.leaps.push(leap_ID); }
	else if(!checked) { mob.leaps = mob.leaps.filter(id => id !== leap_ID); }
	travel_Map_State.mobility = mob;
	render_Mobility_Profile_UI();
	render_Portal_Coords_Preview();
	filter_Table_Rows();
	mark_State_Dirty();
}

function render_Mobility_Profile_UI()
{
	const preset_Sel = document.getElementById("tm_Mob_Preset_Select");
	const mob = travel_Map_State.mobility || Object.assign({}, DDO_MOBILITY_DEFAULTS);
	if(preset_Sel && typeof DDO_MOBILITY_PRESETS !== "undefined")
	{
		if(preset_Sel.options.length === 0)
		{
			let html = "<option value = \"custom\">Custom Mobility Setup</option>";
			for(const k of Object.keys(DDO_MOBILITY_PRESETS))
			{
				html += "<option value = \"" + escape_HTML_Attribute(k) + "\">" + escape_HTML_Attribute(DDO_MOBILITY_PRESETS[k].label) + "</option>";
			}
			preset_Sel.innerHTML = html;
		}
		preset_Sel.value = (mob.preset && DDO_MOBILITY_PRESETS[mob.preset]) ? mob.preset : "custom";
	}
	const set_V = (id, v) => { const el = document.getElementById(id); if(el) { el.value = String(v); } };
	const set_Cb = (id, v) => { const el = document.getElementById(id); if(el) { el.checked = Boolean(v); } };
	set_V("tm_Mob_Sustained_Pct", mob.sustained_Speed_Pct ?? 130);
	set_V("tm_Mob_Sprint_Pct", mob.sprint_Boost_Pct ?? 0);
	set_V("tm_Mob_Sprint_Uptime", mob.sprint_Uptime_Pct ?? 0);
	set_V("tm_Mob_Mount_Select", mob.mount_Speed_Pct ?? 200);
	set_V("tm_Mob_Mount_Cast", mob.mount_Summon_Sec ?? 1.5);
	set_V("tm_Mob_Pathing_Factor", mob.pathing_Factor ?? 1.2);
	set_V("tm_Mob_Tumble_Skill", mob.tumble_Skill ?? 0);
	set_V("tm_Mob_Tumble_Charges", mob.tumble_Charges ?? 2);
	set_Cb("tm_Mob_Tumble_Def", mob.tumble_Feat_Defensive);
	set_Cb("tm_Mob_Tumble_Trick", mob.tumble_Feat_Trick_Shot);
	set_Cb("tm_Mob_Tumble_Leg_Trick", mob.tumble_Feat_Leg_Trick_Shot);
	set_V("tm_Mob_Jump_Skill", mob.jump_Skill !== undefined ? mob.jump_Skill : 40);
	set_Cb("tm_Mob_Feather_Fall", mob.feather_Fall !== false);
	const j_Status = document.getElementById("tm_Mob_Jump_Status");
	if(j_Status && typeof get_Jump_Physics_Profile === "function")
	{
		const jp = get_Jump_Physics_Profile(mob);
		j_Status.textContent = jp.direct_Height_M + "m apex · " + jp.ledge_Grab_M + "m flat-ledge"
			+ (jp.can_Vault_Low_Roof ? " (Roofs + Terraces)" : (jp.can_Jump_Terrace ? " (Terraces)" : " (Stairs Only)"))
			+ (jp.feather_Fall ? " · FF Glide" : "");
		j_Status.className = "tm_Tumble_Badge " + (jp.can_Vault_Low_Roof ? "is_Tumble_Flip" : (jp.can_Jump_Terrace ? "is_Tumble_Roll" : ""));
	}

	const t_Status = document.getElementById("tm_Mob_Tumble_Status");
	if(t_Status && typeof get_Tumble_Mechanics_Profile === "function")
	{
		const tp = get_Tumble_Mechanics_Profile(mob);
		if(!tp.enabled)
		{
			t_Status.textContent = "<1 Tumble (Off)";
			t_Status.className = "tm_Tumble_Badge";
			t_Status.title = "Enter Tumble 1+ to factor ground tumble bursts into on-foot transit speed.";
		}
		else
		{
			const est_Suffix = tp.is_Estimated_Tier ? "m est." : "m";
			t_Status.textContent = tp.tier_Label + " (~" + tp.extra_Dist_M + est_Suffix + ", +" + tp.burst_Bonus_MPS + " m/s · " + tp.charges + " chg / " + tp.recharge_Sec + "s)";
			t_Status.className = "tm_Tumble_Badge " + (tp.tier === "flip" ? "is_Tumble_Flip" : "is_Tumble_Roll");
			t_Status.title = "Ground-only on-foot burst: +" + tp.extra_Dist_M + "m over " + tp.anim_Sec + "s (+" + tp.sustained_Bonus_MPS + " m/s sustained, " + tp.charges + " burst charges, " + tp.recharge_Sec + "s recharge)." + (tp.is_Estimated_Tier ? " Note: 1–35 roll distance is estimated pending exact /loc tests." : "");
		}
	}

	const leaps_Grid = document.getElementById("tm_Mob_Leaps_Grid");
	if(leaps_Grid && typeof DDO_LEAP_CATALOG !== "undefined")
	{
		const active_Set = new Set(Array.isArray(mob.leaps) ? mob.leaps : []);
		leaps_Grid.innerHTML = DDO_LEAP_CATALOG.map(lp =>
		{
			const safe_ID = escape_HTML_Attribute(lp.id);
			return "<label class = \"inline_Check_Label\" style = \"font-size:0.84em;\" title = \"" + escape_HTML_Attribute(lp.note) + "\"><input type = \"checkbox\" onchange = \"toggle_Mobility_Leap('" + safe_ID + "', this.checked)\"" + (active_Set.has(lp.id) ? " checked" : "") + "> " + escape_HTML_Attribute(lp.name) + "</label>";
		}).join("");
	}

	const prev_Bar = document.getElementById("tm_Mob_Preview_Bar");
	if(prev_Bar && typeof simulate_Distance_Transit_Seconds === "function")
	{
		const mode_Labels = {
			"mount": "Mount",
			"foot+leap+tumble": "Foot+Leap+Tumble",
			"foot+leap": "Foot+Leap",
			"foot+tumble": "Foot+Tumble",
			"foot": "Foot"
		};
		const fmt_Sim = (d, z) =>
		{
			const r = simulate_Distance_Transit_Seconds(d, z, mob);
			const m_Lbl = mode_Labels[r.mode] || "Foot";
			return "<strong>" + r.seconds + "s</strong> (" + m_Lbl + ", " + r.effective_MPS + " m/s)";
		};
		prev_Bar.innerHTML = "<span>50m Outdoor: " + fmt_Sim(50, "Marketplace") + "</span>"
			+ "<span>150m Outdoor: " + fmt_Sim(150, "Marketplace") + "</span>"
			+ "<span>300m Outdoor: " + fmt_Sim(300, "Marketplace") + "</span>"
			+ "<span>150m Indoor (No Mount): " + fmt_Sim(150, "Eveningstar Cavern") + "</span>";
	}
}

function import_Portal_Locs_From_Textarea()
{
	const ta = document.getElementById("tm_Portal_Loc_Textarea");
	const st = document.getElementById("tm_Portal_Import_Status");
	if(!ta || typeof parse_Portal_Locs_Text_Block !== "function") { return; }
	const res = parse_Portal_Locs_Text_Block(ta.value);
	if(res.count === 0)
	{
		if(st) { st.textContent = res.skipped.length > 0 ? ("No coords parsed (" + res.skipped[0] + ")") : "Paste # Zone and Portal: /loc lines first."; }
		return;
	}
	if(!travel_Map_State.portal_Coords || typeof travel_Map_State.portal_Coords !== "object")
	{
		travel_Map_State.portal_Coords = {};
	}
	for(const z of Object.keys(res.zones))
	{
		if(!travel_Map_State.portal_Coords[z]) { travel_Map_State.portal_Coords[z] = {}; }
		Object.assign(travel_Map_State.portal_Coords[z], res.zones[z]);
	}
	if(st)
	{
		const warn_Txt = (res.warnings && res.warnings.length > 0) ? (" · WARNING: " + res.warnings.join("; ")) : "";
		st.textContent = "Imported " + res.count + " portal /loc entries across " + Object.keys(res.zones).length + " zone(s)" + (res.skipped.length > 0 ? (" (" + res.skipped.length + " skipped)") : "") + warn_Txt;
	}
	ta.value = "";
	filter_Table_Rows();
	render_Travel_Map_Tab();
	show_Toast_Message("Imported " + res.count + " portal /loc coordinates" + ((res.warnings && res.warnings.length > 0) ? (" (" + res.warnings.length + " wrong-zone warning)") : "!"), 3600);
	mark_State_Dirty();
}

function export_Portal_Locs_JSON()
{
	const json = JSON.stringify(travel_Map_State.portal_Coords || {}, null, 2);
	const ta = document.getElementById("tm_Portal_Loc_Textarea");
	if(ta) { ta.value = json; }
	if(navigator.clipboard && navigator.clipboard.writeText)
	{
		navigator.clipboard.writeText(json).then(
			() => show_Toast_Message("Copied Portal /loc JSON to clipboard!"),
			() => show_Toast_Message("Portal /loc JSON placed in textarea.")
		);
	}
}

function clear_User_Portal_Locs()
{
	if(!window.confirm("Clear all imported user /loc portal coordinates for this character profile?")) { return; }
	travel_Map_State.portal_Coords = {};
	filter_Table_Rows();
	render_Travel_Map_Tab();
	show_Toast_Message("Cleared user /loc portal coordinates.");
	mark_State_Dirty();
}

function render_Portal_Coords_Preview()
{
	const wrap = document.getElementById("tm_Portal_Preview_Wrap");
	if(!wrap) { return; }
	const all_Zones = new Set([
		...Object.keys(typeof DDO_BUILTIN_PORTAL_COORDS !== "undefined" ? DDO_BUILTIN_PORTAL_COORDS : {}),
		...Object.keys(travel_Map_State.portal_Coords || {})
	]);
	if(all_Zones.size === 0)
	{
		wrap.innerHTML = "<div class = \"option_Inline_Hint\" style = \"margin-left:0;\">No hub portal /loc coordinates loaded yet. Paste raw DDO /loc lines above (or run Scripts/import_portal_locs.ps1) to unlock exact meter-based A → B → C hub routing!</div>";
		return;
	}
	const mob = travel_Map_State.mobility || DDO_MOBILITY_DEFAULTS;
	const chips = [];
	for(const z of Array.from(all_Zones).sort())
	{
		const p_Map = get_Merged_Portal_Coords_For_Zone(z, travel_Map_State);
		const keys = p_Map ? Object.keys(p_Map) : [];
		if(keys.length === 0) { continue; }
		let max_Pair = null;
		for(let i = 0; i < keys.length; i++)
		{
			for(let j = i + 1; j < keys.length; j++)
			{
				const d = compute_Portal_Distance_Meters(p_Map[keys[i]], p_Map[keys[j]]);
				if(d !== null && (!max_Pair || d > max_Pair.d))
				{
					max_Pair = { a: keys[i], b: keys[j], d: d };
				}
			}
		}
		let span_Txt = "";
		if(max_Pair && typeof simulate_Distance_Transit_Seconds === "function")
		{
			const sim = simulate_Distance_Transit_Seconds(max_Pair.d, z, mob);
			span_Txt = " · Max span " + Math.round(max_Pair.d) + "m (" + format_Portal_Key_Display_Name(max_Pair.a) + " ↔ " + format_Portal_Key_Display_Name(max_Pair.b) + ": " + sim.seconds + "s " + (sim.mode === "mount" ? "Mount" : sim.mode) + ")";
		}
		chips.push("<span class = \"tm_Portal_Chip\"><strong>" + escape_HTML_Attribute(format_Travel_Node_Display_Name(z)) + "</strong>: " + keys.length + " portals" + escape_HTML_Attribute(span_Txt) + "</span>");
	}
	wrap.innerHTML = "<div class = \"tm_Portal_Summary_List\">" + chips.join("") + "</div>";
}

function sync_Travel_Map_Summary_Label()
{
	const el = document.getElementById("autocomplete_Travel_Learn_Summary");
	if(!el) { return; }
	const mode_Names = {
		smart_avg: "Smart Average (EMA)",
		faster_only: "Faster Only",
		overwrite: "Overwrite Latest",
		off: "Off (Manual Only)"
	};
	const ov_Count = Object.keys(travel_Map_State.edge_Overrides || {}).length;
	const cust_Count = (travel_Map_State.custom_Edges || []).length;
	el.textContent = (mode_Names[travel_Map_State.auto_Learn_Mode] || "Smart Average")
		+ (ov_Count + cust_Count > 0 ? (" · " + ov_Count + " overrides" + (cust_Count > 0 ? (", " + cust_Count + " custom") : "")) : "");
}

function on_Travel_Map_Settings_Changed()
{
	const mode_Sel = document.getElementById("tm_Auto_Learn_Mode_Select");
	const max_Inp = document.getElementById("tm_Max_Learn_Min_Input");
	const strict_Cb = document.getElementById("tm_Strict_Transit_Cb");
	if(mode_Sel) { travel_Map_State.auto_Learn_Mode = mode_Sel.value || "smart_avg"; }
	if(max_Inp)
	{
		const v = Number(max_Inp.value);
		if(Number.isFinite(v) && v >= 0.25) { travel_Map_State.max_Learn_Min = v; }
	}
	if(strict_Cb) { travel_Map_State.strict_Transit_Only = Boolean(strict_Cb.checked); }
	sync_Travel_Map_Summary_Label();
	render_Travel_Map_Tab();
	mark_State_Dirty();
}

function push_Travel_Map_Undo_Snapshot(label)
{
	const snap = JSON.parse(JSON.stringify({
		method_Costs: travel_Map_State.method_Costs || {},
		edge_Overrides: travel_Map_State.edge_Overrides || {},
		turn_Overrides: travel_Map_State.turn_Overrides || {},
		custom_Edges: travel_Map_State.custom_Edges || []
	}));
	push_Undo_Action(label, function()
	{
		travel_Map_State.method_Costs = snap.method_Costs;
		travel_Map_State.edge_Overrides = snap.edge_Overrides;
		travel_Map_State.turn_Overrides = snap.turn_Overrides;
		travel_Map_State.custom_Edges = snap.custom_Edges;
		filter_Table_Rows();
		render_Travel_Map_Tab();
		sync_Travel_Map_Summary_Label();
	});
}

function on_Travel_Method_Cost_Changed(method_Key, raw_Val)
{
	push_Travel_Map_Undo_Snapshot("Travel method cost (" + method_Key + ")");
	const clean = String(raw_Val ?? "").trim();
	if(clean === "")
	{
		delete travel_Map_State.method_Costs[method_Key];
	}
	else
	{
		const v = Number(clean);
		if(Number.isFinite(v) && v >= 0)
		{
			travel_Map_State.method_Costs[method_Key] = Number(v.toFixed(2));
		}
	}
	filter_Table_Rows();
	render_Travel_Map_Edges_Table();
	sync_Travel_Map_Summary_Label();
	mark_State_Dirty();
}

function on_Travel_Edge_Minutes_Changed(edge_Key, from_Node, to_Node, is_Directed, custom_Idx, raw_Val)
{
	const v = Number(raw_Val);
	if(!Number.isFinite(v) || v < 0) { return; }
	push_Travel_Map_Undo_Snapshot("Travel edge " + from_Node + " → " + to_Node);
	const rounded = Number(v.toFixed(2));
	if(custom_Idx >= 0 && travel_Map_State.custom_Edges[custom_Idx])
	{
		travel_Map_State.custom_Edges[custom_Idx].minutes = rounded;
	}
	else if(String(edge_Key).startsWith("turn::"))
	{
		if(!travel_Map_State.turn_Overrides) { travel_Map_State.turn_Overrides = {}; }
		const prev = travel_Map_State.turn_Overrides[edge_Key];
		travel_Map_State.turn_Overrides[edge_Key] = {
			minutes: rounded,
			samples: prev ? Number(prev.samples || 0) : 0,
			source: "manual",
			locked: prev ? Boolean(prev.locked) : true,
			last_Updated: Date.now()
		};
	}
	else
	{
		const prev = travel_Map_State.edge_Overrides[edge_Key];
		travel_Map_State.edge_Overrides[edge_Key] = {
			minutes: rounded,
			samples: prev ? Number(prev.samples || 0) : 0,
			source: "manual",
			locked: prev ? Boolean(prev.locked) : true,
			last_Updated: Date.now()
		};
	}
	filter_Table_Rows();
	render_Travel_Map_Tab();
	sync_Travel_Map_Summary_Label();
	mark_State_Dirty();
}

function toggle_Travel_Edge_Lock(edge_Key, default_Min, checked)
{
	push_Travel_Map_Undo_Snapshot("Lock travel edge " + edge_Key);
	const target_Map = String(edge_Key).startsWith("turn::")
		? (travel_Map_State.turn_Overrides || (travel_Map_State.turn_Overrides = {}))
		: travel_Map_State.edge_Overrides;
	const prev = target_Map[edge_Key];
	if(prev)
	{
		prev.locked = Boolean(checked);
	}
	else if(checked)
	{
		target_Map[edge_Key] = {
			minutes: Number(Number(default_Min || 0).toFixed(2)),
			samples: 0,
			source: "manual",
			locked: true,
			last_Updated: Date.now()
		};
	}
	render_Travel_Map_Tab();
	mark_State_Dirty();
}

function split_Travel_Edge_Into_Directed(from_Node, to_Node, current_Min)
{
	push_Travel_Map_Undo_Snapshot("Split travel edge " + from_Node + " ↔ " + to_Node);
	const bi_K = make_Undirected_Travel_Edge_Key(from_Node, to_Node);
	const prev = travel_Map_State.edge_Overrides[bi_K];
	const base_M = prev ? Number(prev.minutes) : Number(Number(current_Min || 0.5).toFixed(2));
	const fwd_K = make_Directed_Travel_Edge_Key(from_Node, to_Node);
	const rev_K = make_Directed_Travel_Edge_Key(to_Node, from_Node);
	if(!travel_Map_State.edge_Overrides[fwd_K])
	{
		travel_Map_State.edge_Overrides[fwd_K] = { minutes: base_M, samples: prev ? Number(prev.samples || 0) : 0, source: prev ? prev.source : "manual", locked: Boolean(prev && prev.locked), last_Updated: Date.now() };
	}
	if(!travel_Map_State.edge_Overrides[rev_K])
	{
		travel_Map_State.edge_Overrides[rev_K] = { minutes: base_M, samples: 0, source: prev ? prev.source : "manual", locked: Boolean(prev && prev.locked), last_Updated: Date.now() };
	}
	delete travel_Map_State.edge_Overrides[bi_K];
	filter_Table_Rows();
	render_Travel_Map_Tab();
	mark_State_Dirty();
}

function reset_Single_Travel_Edge(edge_Key, custom_Idx)
{
	push_Travel_Map_Undo_Snapshot("Reset travel edge");
	if(custom_Idx >= 0 && travel_Map_State.custom_Edges[custom_Idx])
	{
		const ce = travel_Map_State.custom_Edges[custom_Idx];
		travel_Map_State.custom_Edges.splice(custom_Idx, 1);
		delete travel_Map_State.edge_Overrides[make_Directed_Travel_Edge_Key(ce.from, ce.to)];
		delete travel_Map_State.edge_Overrides[make_Directed_Travel_Edge_Key(ce.to, ce.from)];
		delete travel_Map_State.edge_Overrides[make_Undirected_Travel_Edge_Key(ce.from, ce.to)];
	}
	else if(String(edge_Key).startsWith("turn::"))
	{
		if(travel_Map_State.turn_Overrides) { delete travel_Map_State.turn_Overrides[edge_Key]; }
	}
	else
	{
		delete travel_Map_State.edge_Overrides[edge_Key];
	}
	filter_Table_Rows();
	render_Travel_Map_Tab();
	sync_Travel_Map_Summary_Label();
	mark_State_Dirty();
}

function add_Custom_Travel_Edge_From_UI()
{
	const from_El = document.getElementById("tm_Custom_From_Select");
	const to_El = document.getElementById("tm_Custom_To_Select");
	const min_El = document.getElementById("tm_Custom_Min_Input");
	const bi_El = document.getElementById("tm_Custom_Bidir_Cb");
	const lbl_El = document.getElementById("tm_Custom_Label_Input");
	const from = from_El ? from_El.value : "";
	const to = to_El ? to_El.value : "";
	if(!from || !to || from === to)
	{
		window.alert("Choose two different zones to connect.");
		return;
	}
	const mins = Math.max(0, Number((min_El && min_El.value) || 0.5));
	travel_Map_State.custom_Edges.push({
		from: from,
		to: to,
		minutes: Number(mins.toFixed(2)),
		bidirectional: bi_El ? Boolean(bi_El.checked) : true,
		label: (lbl_El && lbl_El.value.trim()) ? lbl_El.value.trim() : "Custom"
	});
	if(lbl_El) { lbl_El.value = ""; }
	filter_Table_Rows();
	render_Travel_Map_Tab();
	sync_Travel_Map_Summary_Label();
	show_Toast_Message("Added custom travel link: " + format_Travel_Node_Display_Name(from) + " → " + format_Travel_Node_Display_Name(to));
	mark_State_Dirty();
}

function add_Custom_Travel_Edge_Quick(from_Node, to_Node, measured_Min)
{
	if(!from_Node || !to_Node || from_Node === to_Node) { return; }
	const m = Number(Math.max(0.05, Number(measured_Min || 0.5)).toFixed(2));
	travel_Map_State.custom_Edges.push({
		from: from_Node,
		to: to_Node,
		minutes: m,
		bidirectional: false,
		label: "Observed Shortcut"
	});
	filter_Table_Rows();
	render_Travel_Map_Tab();
	sync_Travel_Map_Summary_Label();
	show_Toast_Message("Added shortcut: " + format_Travel_Node_Display_Name(from_Node) + " → " + format_Travel_Node_Display_Name(to_Node) + " (" + m + "m)");
	mark_State_Dirty();
}

function reset_Auto_Learned_Travel_Edges()
{
	let removed = 0;
	for(const k of Object.keys(travel_Map_State.edge_Overrides || {}))
	{
		const rec = travel_Map_State.edge_Overrides[k];
		if(rec && rec.source === "auto" && !rec.locked)
		{
			delete travel_Map_State.edge_Overrides[k];
			removed++;
		}
	}
	for(const k of Object.keys(travel_Map_State.turn_Overrides || {}))
	{
		const rec = travel_Map_State.turn_Overrides[k];
		if(rec && rec.source === "auto" && !rec.locked)
		{
			delete travel_Map_State.turn_Overrides[k];
			removed++;
		}
	}
	filter_Table_Rows();
	render_Travel_Map_Tab();
	sync_Travel_Map_Summary_Label();
	show_Toast_Message("Reset " + removed + " auto-learned connection/turn weight(s) back to defaults.");
	mark_State_Dirty();
}

function reset_All_Travel_Map_Weights()
{
	if(!window.confirm("Reset all manual overrides, turn overrides, auto-learned connection times, method costs, and custom connections for this character profile?"))
	{
		return;
	}
	travel_Map_State.method_Costs = {};
	travel_Map_State.edge_Overrides = {};
	travel_Map_State.turn_Overrides = {};
	travel_Map_State.custom_Edges = [];
	filter_Table_Rows();
	render_Travel_Map_Tab();
	sync_Travel_Map_Summary_Label();
	show_Toast_Message("Travel Map weights reset to defaults.");
	mark_State_Dirty();
}

function clear_Travel_Observations_Log()
{
	travel_Map_State.recent_Observations = [];
	render_Travel_Map_Observations_Table();
	mark_State_Dirty();
}

function record_Live_Travel_Observation(from_Node, to_Node, elapsed_Min, arrival_Kind, prev_Entry_Portal = "")
{
	if(!from_Node || !to_Node || from_Node === to_Node) { return { kind: "ignored" }; }
	const access_Cfg = get_Active_Travel_Access_Config();
	const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
	const now_Time_Str = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
	const max_Cap = Math.max(0.25, Number(travel_Map_State.max_Learn_Min || 3.5));
	const mode = travel_Map_State.auto_Learn_Mode || "smart_avg";
	const measured = Number(Math.max(0, Number(elapsed_Min || 0)).toFixed(2));

	const direct = typeof find_Direct_Travel_Edge_Info === "function"
		? find_Direct_Travel_Edge_Info(from_Node, to_Node, access_Cfg, time_Rules, travel_Map_State)
		: null;

	const push_Obs = (entry) =>
	{
		travel_Map_State.recent_Observations.unshift(entry);
		if(travel_Map_State.recent_Observations.length > 30)
		{
			travel_Map_State.recent_Observations.length = 30;
		}
		const pl_Modal = document.getElementById("planners_Modal");
		const tm_Panel = document.getElementById("pl_Panel_travel_map");
		if(pl_Modal && pl_Modal.style.display !== "none" && tm_Panel && tm_Panel.style.display !== "none")
		{
			render_Travel_Map_Tab();
		}
	};

	if(direct)
	{
		const is_Post_TP = arrival_Kind === "teleport";
		const is_Airship = arrival_Kind === "airship" || from_Node === "__Guild_Airship__" || to_Node === "__Guild_Airship__";
		const known_Entry = is_Post_TP ? "__Teleport__" : (prev_Entry_Portal || "");
		const tag_Prefix = is_Post_TP
			? "Post-Teleport · "
			: (is_Airship ? "Airship · " : (known_Entry ? ("via " + format_Portal_Key_Display_Name(known_Entry) + " · ") : ""));

		// Guard 1: ALWAYS ignore A -> B -> A bounce-backs (stepping through a gate and stepping right back!)
		if(!is_Post_TP && !is_Airship && known_Entry && known_Entry === to_Node)
		{
			push_Obs({
				ts: Date.now(),
				time_Str: now_Time_Str,
				from: from_Node,
				to: to_Node,
				measured: measured,
				kind: "bounce_back_ignored",
				result_Text: "Bounce-back ignored (" + format_Travel_Node_Display_Name(known_Entry) + " → " + format_Travel_Node_Display_Name(from_Node) + " → " + format_Travel_Node_Display_Name(to_Node) + ")",
				can_Add_Custom: false
			});
			return { kind: "bounce_back_ignored" };
		}

		// Guard 2: Sanity min/max transit cap (filters out AFK / banking / grouping)
		if(measured < 0.05 || measured > max_Cap)
		{
			push_Obs({
				ts: Date.now(),
				time_Str: now_Time_Str,
				from: from_Node,
				to: to_Node,
				measured: measured,
				kind: "direct_skipped",
				result_Text: tag_Prefix + (measured > max_Cap ? ("Ignored (> " + max_Cap + "m AFK cap)") : "Ignored (< 0.05m)"),
				can_Add_Custom: false
			});
			return { kind: "direct_skipped" };
		}

		// Guard 3: Strict A->B->C / Post-Teleport mode requires a known entry portal
		if(travel_Map_State.strict_Transit_Only !== false && !is_Post_TP && !is_Airship && (!known_Entry || known_Entry === "__Default__" || known_Entry === "__Start__"))
		{
			push_Obs({
				ts: Date.now(),
				time_Str: now_Time_Str,
				from: from_Node,
				to: to_Node,
				measured: measured,
				kind: "direct_observed",
				result_Text: "Observed (strict A→B→C: unknown entry gate)",
				can_Add_Custom: false
			});
			return { kind: "direct_observed" };
		}

		if(mode === "off")
		{
			push_Obs({
				ts: Date.now(),
				time_Str: now_Time_Str,
				from: from_Node,
				to: to_Node,
				measured: measured,
				kind: "direct_observed",
				result_Text: tag_Prefix + "Observed (auto-learn Off)",
				can_Add_Custom: false
			});
			return { kind: "direct_observed" };
		}

		const blend_Record = (store, key, default_Baseline) =>
		{
			const existing = store[key];
			if(existing && existing.locked) { return { status: "locked", cur: Number(existing.minutes) }; }
			const cur_Min = existing ? Number(existing.minutes) : default_Baseline;
			const prev_Samples = existing ? Number(existing.samples || 0) : 0;
			let next_Min = cur_Min;
			let updated = false;
			if(mode === "faster_only")
			{
				if(measured < cur_Min - 0.01) { next_Min = measured; updated = true; }
			}
			else if(mode === "overwrite")
			{
				next_Min = measured; updated = true;
			}
			else
			{
				next_Min = (prev_Samples === 0 && (!existing || existing.source !== "manual"))
					? measured
					: Number(((cur_Min * 0.65) + (measured * 0.35)).toFixed(2));
				updated = true;
			}
			if(updated)
			{
				store[key] = {
					minutes: Number(next_Min.toFixed(2)),
					samples: prev_Samples + 1,
					source: "auto",
					locked: false,
					last_Updated: Date.now()
				};
				return { status: "updated", prev: cur_Min, next: next_Min, samples: prev_Samples + 1 };
			}
			return { status: "kept", cur: cur_Min };
		};

		// Update exact turn triple (turn::A->B->C) whenever entry portal is known!
		let primary_Res = null;
		if(known_Entry && known_Entry !== "__Start__" && known_Entry !== "__Default__" && typeof make_Turn_Travel_Key === "function")
		{
			if(!travel_Map_State.turn_Overrides) { travel_Map_State.turn_Overrides = {}; }
			const tk = make_Turn_Travel_Key(known_Entry, from_Node, to_Node);
			primary_Res = blend_Record(travel_Map_State.turn_Overrides, tk, direct.default_Min);
		}
		// Also update general directed edge when hub has no portal /loc coords (or entry unknown)
		const has_Portals = Boolean(typeof get_Merged_Portal_Coords_For_Zone === "function" && get_Merged_Portal_Coords_For_Zone(from_Node, travel_Map_State));
		if(!primary_Res || !has_Portals)
		{
			const edge_Res = blend_Record(travel_Map_State.edge_Overrides, direct.dir_Key, direct.default_Min);
			if(!primary_Res) { primary_Res = edge_Res; }
		}

		if(primary_Res && primary_Res.status === "locked")
		{
			push_Obs({
				ts: Date.now(),
				time_Str: now_Time_Str,
				from: from_Node,
				to: to_Node,
				measured: measured,
				kind: "direct_locked",
				result_Text: tag_Prefix + "Locked at " + primary_Res.cur.toFixed(2) + "m (not changed)",
				can_Add_Custom: false
			});
			return { kind: "direct_locked" };
		}
		if(primary_Res && primary_Res.status === "updated")
		{
			sync_Travel_Map_Summary_Label();
			push_Obs({
				ts: Date.now(),
				time_Str: now_Time_Str,
				from: from_Node,
				to: to_Node,
				measured: measured,
				kind: "auto_updated",
				result_Text: tag_Prefix + "Updated " + primary_Res.prev.toFixed(2) + "m → " + primary_Res.next.toFixed(2) + "m (" + primary_Res.samples + "×)",
				can_Add_Custom: false
			});
			mark_State_Dirty();
			return { kind: "auto_updated", prev_Min: primary_Res.prev, new_Min: primary_Res.next };
		}
		push_Obs({
			ts: Date.now(),
			time_Str: now_Time_Str,
			from: from_Node,
			to: to_Node,
			measured: measured,
			kind: "direct_observed",
			result_Text: tag_Prefix + "Slower than " + (primary_Res ? primary_Res.cur.toFixed(2) : direct.default_Min.toFixed(2)) + "m (kept)",
			can_Add_Custom: false
		});
		return { kind: "direct_observed" };
	}

	// Unconnected jump: check if destination is a valid Teleport / Clicky destination!
	const tp_Method = typeof detect_Teleport_Method_For_Destination === "function"
		? detect_Teleport_Method_For_Destination(to_Node, access_Cfg)
		: null;
	if(tp_Method)
	{
		push_Obs({
			ts: Date.now(),
			time_Str: now_Time_Str,
			from: from_Node,
			to: to_Node,
			measured: measured,
			kind: "teleport_detected",
			result_Text: "Teleport detected (" + tp_Method + ") — timing next leg from " + format_Travel_Node_Display_Name(to_Node),
			can_Add_Custom: false
		});
		return { kind: "teleport_detected", method: tp_Method };
	}

	push_Obs({
		ts: Date.now(),
		time_Str: now_Time_Str,
		from: from_Node,
		to: to_Node,
		measured: measured,
		kind: "unconnected_jump",
		result_Text: "Unconnected jump (Recall / Bind / Shortcut)",
		can_Add_Custom: measured >= 0.05 && measured <= max_Cap
	});
	return { kind: "unconnected_jump" };
}

function populate_Travel_Map_Node_Selects()
{
	const from_Sel = document.getElementById("tm_Custom_From_Select");
	const to_Sel = document.getElementById("tm_Custom_To_Select");
	if(!from_Sel || !to_Sel || typeof get_All_Known_Travel_Nodes !== "function") { return; }
	if(from_Sel.options.length > 5 && to_Sel.options.length > 5) { return; }
	const nodes = get_All_Known_Travel_Nodes();
	const opts_HTML = nodes.map(n => "<option value = \"" + escape_HTML_Attribute(n) + "\">" + escape_HTML_Attribute(format_Travel_Node_Display_Name(n)) + "</option>").join("");
	from_Sel.innerHTML = opts_HTML;
	to_Sel.innerHTML = opts_HTML;
	from_Sel.value = "Marketplace";
	to_Sel.value = "Harbor";
}

function render_Travel_Map_Tab()
{
	const mode_Sel = document.getElementById("tm_Auto_Learn_Mode_Select");
	const max_Inp = document.getElementById("tm_Max_Learn_Min_Input");
	const strict_Cb = document.getElementById("tm_Strict_Transit_Cb");
	if(mode_Sel) { mode_Sel.value = travel_Map_State.auto_Learn_Mode || "smart_avg"; }
	if(max_Inp) { max_Inp.value = String(travel_Map_State.max_Learn_Min || 3.5); }
	if(strict_Cb) { strict_Cb.checked = travel_Map_State.strict_Transit_Only !== false; }
	populate_Travel_Map_Node_Selects();
	render_Mobility_Profile_UI();
	render_Portal_Coords_Preview();

	const sum_El = document.getElementById("tm_Summary_Bar");
	if(sum_El)
	{
		let manual_Cnt = 0, auto_Cnt = 0, turn_Cnt = 0;
		for(const k of Object.keys(travel_Map_State.edge_Overrides || {}))
		{
			if(travel_Map_State.edge_Overrides[k] && travel_Map_State.edge_Overrides[k].source === "auto") { auto_Cnt++; }
			else { manual_Cnt++; }
		}
		for(const k of Object.keys(travel_Map_State.turn_Overrides || {}))
		{
			turn_Cnt++;
			if(travel_Map_State.turn_Overrides[k] && travel_Map_State.turn_Overrides[k].source === "auto") { auto_Cnt++; }
			else { manual_Cnt++; }
		}
		let portal_Total = 0;
		for(const z of Object.keys(travel_Map_State.portal_Coords || {})) { portal_Total += Object.keys(travel_Map_State.portal_Coords[z] || {}).length; }
		sum_El.innerHTML = "<span>Auto-Learned: <strong>" + auto_Cnt + "</strong></span>"
			+ "<span>Manual Overrides: <strong>" + manual_Cnt + "</strong></span>"
			+ "<span>Turn (A→B→C): <strong>" + turn_Cnt + "</strong></span>"
			+ "<span>Portal /locs: <strong>" + portal_Total + "</strong></span>"
			+ "<span>Custom Links: <strong>" + (travel_Map_State.custom_Edges || []).length + "</strong></span>";
	}

	const m_Grid = document.getElementById("tm_Method_Costs_Grid");
	if(m_Grid && typeof DDO_TRAVEL_METHOD_LABELS !== "undefined")
	{
		const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
		const load_Min = Number(time_Rules.min_Per_Load || 0.15);
		const std_TP_Ph = (load_Min + Number(time_Rules.teleport_Overhead_Sec !== undefined ? time_Rules.teleport_Overhead_Sec : 6) / 60).toFixed(2);
		const hoh_TP_Ph = (load_Min + Number(time_Rules.hall_Of_Heroes_Overhead_Sec !== undefined ? time_Rules.hall_Of_Heroes_Overhead_Sec : 25) / 60).toFixed(2);
		const non_TP_Keys = new Set(["stormreach_Teleporter", "airship_Board", "airship_Navigate"]);
		m_Grid.innerHTML = Object.keys(DDO_TRAVEL_METHOD_LABELS).map(mk =>
		{
			const cur_V = (travel_Map_State.method_Costs && travel_Map_State.method_Costs[mk] !== undefined) ? String(travel_Map_State.method_Costs[mk]) : "";
			const def_Ph = mk === "hall_Of_Heroes_Passport" ? hoh_TP_Ph : (non_TP_Keys.has(mk) ? load_Min.toFixed(2) : std_TP_Ph);
			return "<div class = \"tm_Method_Item\"><span>" + escape_HTML_Attribute(DDO_TRAVEL_METHOD_LABELS[mk]) + "</span>"
				+ "<input type = \"number\" class = \"tm_Min_Input\" min = \"0\" max = \"10\" step = \"0.02\" value = \"" + escape_HTML_Attribute(cur_V) + "\" placeholder = \"" + escape_HTML_Attribute(def_Ph) + "\" onchange = \"on_Travel_Method_Cost_Changed('" + mk + "', this.value)\"></div>";
		}).join("");
	}

	render_Travel_Map_Edges_Table();
	render_Travel_Map_Observations_Table();
	sync_Travel_Map_Summary_Label();
}

function render_Travel_Map_Edges_Table()
{
	const tbody = document.getElementById("tm_Edges_Body");
	if(!tbody || typeof get_All_Editable_Travel_Edges !== "function") { return; }
	const q = ((document.getElementById("tm_Search_Input") || {}).value || "").trim().toLowerCase();
	const kind_F = ((document.getElementById("tm_Kind_Filter_Select") || {}).value || "all");
	const access_Cfg = get_Active_Travel_Access_Config();
	const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;

	let rows = get_All_Editable_Travel_Edges(access_Cfg, time_Rules, travel_Map_State);
	// Append turn-specific (A -> B -> C) overrides so users can view/edit/lock/reset them
	const t_Ov = travel_Map_State.turn_Overrides || {};
	for(const tk of Object.keys(t_Ov))
	{
		if(!tk.startsWith("turn::")) { continue; }
		const parts = tk.slice(6).split("->");
		if(parts.length !== 3) { continue; }
		const rec = t_Ov[tk];
		rows.unshift({
			key: tk,
			bidir_Key: tk,
			from: parts[0] + " → " + parts[1],
			to: parts[2],
			directed: true,
			kind: "turn",
			label: "Turn (A→B→C)",
			custom_Index: -1,
			default_Min: Number((time_Rules.min_Per_Load + time_Rules.walk_Extra_Min).toFixed(2)),
			minutes: Number(rec.minutes || 0),
			source: rec.source || "auto",
			samples: Number(rec.samples || 0),
			locked: Boolean(rec.locked)
		});
	}
	rows = rows.filter(r =>
	{
		if(kind_F === "modified" && r.source === "default" && r.kind !== "custom") { return false; }
		else if(kind_F !== "all" && kind_F !== "modified" && r.kind !== kind_F) { return false; }
		if(q)
		{
			const hay = (format_Travel_Node_Display_Name(r.from) + " " + format_Travel_Node_Display_Name(r.to) + " " + r.label + " " + r.source).toLowerCase();
			if(!hay.includes(q)) { return false; }
		}
		return true;
	});

	if(rows.length === 0)
	{
		tbody.innerHTML = "<tr><td colspan = \"7\" style = \"text-align:center;padding:10px;\">No matching connections.</td></tr>";
		return;
	}

	tbody.innerHTML = rows.map(r =>
	{
		const from_Disp = format_Travel_Node_Display_Name(r.from);
		const to_Disp = format_Travel_Node_Display_Name(r.to);
		const arrow = r.directed ? " → " : " ↔ ";
		const safe_K = escape_HTML_Attribute(r.key).replace(/'/g, "\\'");
		const safe_F = escape_HTML_Attribute(r.from).replace(/'/g, "\\'");
		const safe_T = escape_HTML_Attribute(r.to).replace(/'/g, "\\'");
		const badge_Cls = r.source === "auto" ? "tm_Badge_Auto" : (r.source === "manual" || r.kind === "custom" ? "tm_Badge_Manual" : "tm_Badge_Default");
		const badge_Txt = r.kind === "custom" ? "Custom" : (r.source === "auto" ? ("Auto (" + r.samples + "×)") : (r.source === "manual" ? "Manual" : "Default"));
		const split_Btn = (!r.directed && r.kind === "walk")
			? ("<button type = \"button\" class = \"inline_Small_Button\" onclick = \"split_Travel_Edge_Into_Directed('" + safe_F + "', '" + safe_T + "', " + r.minutes + ")\" title = \"Split into separate A→B and B→A directional times\">Split</button> ")
			: "";
		const reset_Btn = (r.source !== "default" || r.kind === "custom")
			? ("<button type = \"button\" class = \"inline_Small_Button\" onclick = \"reset_Single_Travel_Edge('" + safe_K + "', " + r.custom_Index + ")\">" + (r.kind === "custom" ? "Delete" : "Reset") + "</button>")
			: "";
		return "<tr>"
			+ "<td><strong>" + escape_HTML_Attribute(from_Disp) + "</strong>" + arrow + "<strong>" + escape_HTML_Attribute(to_Disp) + "</strong></td>"
			+ "<td><span class = \"pl_Sub_Hint\">" + escape_HTML_Attribute(r.label || r.kind) + "</span></td>"
			+ "<td>" + r.default_Min.toFixed(2) + "m</td>"
			+ "<td><input type = \"number\" class = \"tm_Min_Input\" min = \"0\" max = \"20\" step = \"0.05\" value = \"" + r.minutes.toFixed(2) + "\" onchange = \"on_Travel_Edge_Minutes_Changed('" + safe_K + "', '" + safe_F + "', '" + safe_T + "', " + (r.directed ? "true" : "false") + ", " + r.custom_Index + ", this.value)\"></td>"
			+ "<td><span class = \"tm_Badge " + badge_Cls + "\">" + escape_HTML_Attribute(badge_Txt) + "</span></td>"
			+ "<td style = \"text-align:center;\"><input type = \"checkbox\"" + (r.locked ? " checked" : "") + (r.kind === "custom" ? " disabled" : (" onchange = \"toggle_Travel_Edge_Lock('" + safe_K + "', " + r.default_Min + ", this.checked)\"")) + " title = \"Lock prevents auto-learning from overwriting this connection\"></td>"
			+ "<td>" + split_Btn + reset_Btn + "</td>"
			+ "</tr>";
	}).join("");
}

function render_Travel_Map_Observations_Table()
{
	const tbody = document.getElementById("tm_Obs_Body");
	if(!tbody) { return; }
	const list = travel_Map_State.recent_Observations || [];
	if(list.length === 0)
	{
		tbody.innerHTML = "<tr><td colspan = \"4\" style = \"text-align:center;padding:10px;\">No live zone transits recorded yet. Enable DDO Audit tracking and travel between zones, ride your Guild Airship, or cast Teleport to auto-calibrate your map!</td></tr>";
		return;
	}
	tbody.innerHTML = list.map(o =>
	{
		const badge_Cls = o.kind === "teleport_detected" ? "tm_Badge_Teleport" : (o.kind === "auto_updated" ? "tm_Badge_Auto" : "tm_Badge_Default");
		const safe_F = escape_HTML_Attribute(o.from).replace(/'/g, "\\'");
		const safe_T = escape_HTML_Attribute(o.to).replace(/'/g, "\\'");
		const add_Btn = o.can_Add_Custom
			? (" <button type = \"button\" class = \"inline_Small_Button\" onclick = \"add_Custom_Travel_Edge_Quick('" + safe_F + "', '" + safe_T + "', " + Number(o.measured || 0.5) + ")\">+ Add Shortcut</button>")
			: "";
		return "<tr>"
			+ "<td>" + escape_HTML_Attribute(o.time_Str || "") + "</td>"
			+ "<td>" + escape_HTML_Attribute(format_Travel_Node_Display_Name(o.from)) + " → " + escape_HTML_Attribute(format_Travel_Node_Display_Name(o.to)) + "</td>"
			+ "<td>" + Number(o.measured || 0).toFixed(2) + "m</td>"
			+ "<td><span class = \"tm_Badge " + badge_Cls + "\">" + escape_HTML_Attribute(o.result_Text || "") + "</span>" + add_Btn + "</td>"
			+ "</tr>";
	}).join("");
}

const TRAVEL_ACCESS_CHECKBOX_MAP = {
	guild_Airship: "ta_Guild_Airship",
	guild_Airship_Teleporter: "ta_Guild_Airship_Teleporter",
	marketplace_D12: "ta_Marketplace_D12",
	teleport_Spell: "ta_Teleport_Spell",
	royal_Guard_Mask: "ta_Royal_Guard_Mask",
	greater_Teleport: "ta_Greater_Teleport",
	dragonmark_Passage: "ta_Dragonmark_Passage",
	key_Eveningstar: "ta_Key_Eveningstar",
	hall_Of_Heroes_Passport: "ta_Hall_Of_Heroes_Passport",
	bottle_Of_Mist: "ta_Bottle_Of_Mist",
	sharn_Boarding_Pass: "ta_Sharn_Boarding_Pass",
	feywild_Tuning_Fork: "ta_Feywild_Tuning_Fork",
	saltmarsh_Teleport: "ta_Saltmarsh_Teleport",
	isle_Of_Dread_Teleport: "ta_Isle_Of_Dread_Teleport",
	morgrave_Teleport: "ta_Morgrave_Teleport",
	myth_Drannor_Teleport: "ta_Myth_Drannor_Teleport",
	lamordia_Teleport: "ta_Lamordia_Teleport",
	darklake_Teleport: "ta_Darklake_Teleport"
};

function get_Raw_Travel_Access_Config()
{
	const defaults = (typeof DDO_TRAVEL_ACCESS_DEFAULTS !== "undefined") ? DDO_TRAVEL_ACCESS_DEFAULTS : {};
	const cfg = Object.assign({}, defaults);
	for(const key of Object.keys(TRAVEL_ACCESS_CHECKBOX_MAP))
	{
		const el = document.getElementById(TRAVEL_ACCESS_CHECKBOX_MAP[key]);
		if(el)
		{
			cfg[key] = Boolean(el.checked);
		}
	}
	return cfg;
}

function get_Active_Travel_Access_Config()
{
	const raw = get_Raw_Travel_Access_Config();
	const eff_Lvl = (typeof get_Effective_Level === "function") ? get_Effective_Level() : 1;
	const char_Classes = (typeof current_Character_Classes !== "undefined" && Array.isArray(current_Character_Classes)) ? current_Character_Classes : [];
	if(typeof resolve_Effective_Travel_Access_Config === "function")
	{
		return resolve_Effective_Travel_Access_Config(raw, eff_Lvl, char_Classes);
	}
	return raw;
}

function sync_Travel_Access_Status_Hint()
{
	const el = document.getElementById("travel_Access_Status_Hint");
	if(!el) { return; }
	const eff = get_Active_Travel_Access_Config();
	const m = eff && eff._meta ? eff._meta : null;
	if(!m) { el.textContent = ""; return; }
	const parts = ["Effective L" + m.effective_Level + (m.class_Cap && m.class_Cap.class_Summary ? (" (" + m.class_Cap.class_Summary + ")") : "")];
	if(m.auto_By_Class && m.auto_By_Class.length > 0)
	{
		parts.push("Class-cast: " + m.auto_By_Class.join(", ") + " ✓");
	}
	if(m.locked_By_Level && m.locked_By_Level.length > 0)
	{
		parts.push("Awaiting ML: " + m.locked_By_Level.join(", "));
	}
	else
	{
		parts.push("All checked teleports active");
	}
	el.textContent = parts.join(" · ");
}

function get_Travel_Access_State_For_Save()
{
	return get_Raw_Travel_Access_Config();
}

function restore_Travel_Access_State_From_Save(saved_Cfg)
{
	if(!saved_Cfg || typeof saved_Cfg !== "object") { return; }
	for(const key of Object.keys(TRAVEL_ACCESS_CHECKBOX_MAP))
	{
		if(saved_Cfg[key] !== undefined)
		{
			const el = document.getElementById(TRAVEL_ACCESS_CHECKBOX_MAP[key]);
			if(el)
			{
				el.checked = Boolean(saved_Cfg[key]);
			}
		}
	}
	sync_Travel_Access_Status_Hint();
}

function on_Travel_Access_Settings_Changed()
{
	sync_Travel_Access_Status_Hint();
	if(typeof filter_Table_Rows === "function")
	{
		filter_Table_Rows();
	}
	const pl_Modal = document.getElementById("planners_Modal");
	if(pl_Modal && pl_Modal.style.display !== "none")
	{
		render_Hub_Proximity_Tab();
		const tm_P = document.getElementById("pl_Panel_travel_map");
		if(tm_P && tm_P.style.display !== "none" && typeof render_Travel_Map_Tab === "function") { render_Travel_Map_Tab(); }
	}
	if(typeof is_Hub_Map_Visible === "function" && is_Hub_Map_Visible() && typeof render_Hub_Map_Tab === "function")
	{
		render_Hub_Map_Tab();
	}
	mark_State_Dirty();
}

function set_All_Expansion_Teleports(enabled)
{
	const cbs = document.querySelectorAll(".ta_Exp_Cb");
	for(let i = 0; i < cbs.length; i++)
	{
		cbs[i].checked = Boolean(enabled);
	}
	on_Travel_Access_Settings_Changed();
}

function open_Travel_Access_Settings()
{
	close_Planners_Modal();
	const ensure_Expanded = (section_ID) =>
	{
		const sec = document.getElementById(section_ID);
		if(!sec || sec.classList.contains("expanded_Element")) { return; }
		sec.classList.add("expanded_Element");
		const btns = document.querySelectorAll("button.collapse_Toggle_Button");
		for(let i = 0; i < btns.length; i++)
		{
			const oc = btns[i].getAttribute("onclick") || "";
			if(oc.includes(section_ID) && btns[i].textContent.startsWith("Show"))
			{
				btns[i].textContent = "Hide" + btns[i].textContent.slice(4);
			}
		}
	};
	ensure_Expanded("table_Options_Section");
	ensure_Expanded("global_Modifiers_Section");
	const sub = document.getElementById("travel_Access_Subgroup");
	if(sub)
	{
		sub.scrollIntoView({ behavior: "smooth", block: "center" });
		sub.style.outline = "2px solid #2b6cb0";
		setTimeout(function() { sub.style.outline = ""; }, 1800);
	}
}

function format_Short_Travel_Via_Label(via_Label)
{
	const v = String(via_Label || "").trim();
	if(!v || v === "walk/gate") { return "Walk/Gate"; }
	if(v === "Stormreach Teleporter") { return "Teleporter"; }
	if(v === "Guild Airship") { return "Airship"; }
	if(v === "Hall of Heroes Passport") { return "HoH Pass"; }
	if(v === "Key to Eveningstar") { return "Est. Key"; }
	if(v === "Marketplace D12") { return "Mkt D12"; }
	if(v === "Sharn Boarding Pass") { return "Sharn Pass"; }
	if(v === "Feywild Tuning Fork") { return "Feywild"; }
	if(v === "Bottle of Mist") { return "Barovia"; }
	if(v.endsWith(" Teleport")) { return v.slice(0, -9); }
	return v;
}

function rebuild_Hub_Proximity_Cache()
{
	hub_Proximity_Cache = new Map();
	if(typeof get_Location_Hub_Info !== "function" || !Array.isArray(table_Body_Array)) { return hub_Proximity_Cache; }

	const min_WT = Math.max(0, Number(proximity_Min_WT_Cutoff || 0));
	const cur = get_Effective_Current_Hub_Info();
	const is_Anchored = Boolean(cur.hub);
	const cluster_Mult_Weight = typeof get_Cluster_Density_Weight_Multiplier === "function" ? get_Cluster_Density_Weight_Multiplier() : 0.5;
	const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : { min_Per_Load: 0.35, walk_Extra_Min: 0.15 };
	const amortize_Mode = typeof get_Proximity_Amortize_Mode === "function" ? get_Proximity_Amortize_Mode() : "soft";

	// Run Dijkstra loading-zone pathfinding from current location when anchored
	let travel_Paths = null;
	if(is_Anchored && typeof compute_Shortest_Travel_Paths_From === "function" && typeof get_Travel_Nodes_For_Location === "function")
	{
		let start_Nodes = get_Travel_Nodes_For_Location(cur.raw_Loc);
		if(start_Nodes.length === 0 && cur.hub)
		{
			start_Nodes = get_Travel_Nodes_For_Location(cur.hub);
		}
		if(start_Nodes.length > 0)
		{
			const live_Entry = (cur.source === "auto_live" && typeof get_Current_Live_Entry_Portal === "function") ? get_Current_Live_Entry_Portal() : "";
			travel_Paths = compute_Shortest_Travel_Paths_From(start_Nodes, get_Active_Travel_Access_Config(), time_Rules, travel_Map_State, travel_Map_State.mobility, live_Entry);
		}
	}

	const get_Best_Path_For_Nodes = (nodes_List) =>
	{
		if(!travel_Paths || !Array.isArray(nodes_List) || nodes_List.length === 0) { return null; }
		let best = null;
		for(let k = 0; k < nodes_List.length; k++)
		{
			const p = travel_Paths.get(nodes_List[k]);
			if(p && (!best || p.minutes < best.minutes - 1e-6 || (Math.abs(p.minutes - best.minutes) <= 1e-6 && p.loads < best.loads)))
			{
				best = p;
			}
		}
		return best;
	};

	// Pass 1: Use non-proximity base Weight / Time to evaluate qualifying hub clusters (zero circular feedback)
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		const tr = table_Row_Elements[i];
		if(tr && tr.classList.contains("is_Filtered")) { continue; }
		const base_W = (row._base_Weight_No_Proximity !== undefined)
			? Number(row._base_Weight_No_Proximity)
			: (typeof compute_Base_Weight_Without_Proximity === "function" ? compute_Base_Weight_Without_Proximity(row) : Number(row.total_Weight || 0));
		const base_T_Raw = Number(row.base_Time[active_Timing_Profile_Name] || 0);
		const travel_T_Raw = Number(row.travel_Time[active_Timing_Profile_Name] || 0);
		const row_Time_No_Prox = (row._base_Time_No_Proximity !== undefined)
			? Number(row._base_Time_No_Proximity)
			: Math.max(0.001, base_T_Raw + travel_T_Raw);
		const base_WT = base_W / Math.max(0.001, row_Time_No_Prox);
		if(base_WT < min_WT) { continue; }

		const info = get_Location_Hub_Info(row.location);
		let h = hub_Proximity_Cache.get(info.hub);
		if(!h)
		{
			const seed_Nodes = typeof get_Travel_Nodes_For_Location === "function" ? get_Travel_Nodes_For_Location(info.hub) : [];
			h = {
				hub: info.hub,
				realm: info.realm,
				overhead: info.overhead,
				nodes: new Set(seed_Nodes),
				count: 0,
				total_XP: 0,
				total_Favor: 0,
				total_Weight: 0,
				sum_Quest_Time: 0,
				amortized_Time: info.overhead,
				cluster_WT: 0,
				density_Points: 0,
				density_Factor: 1,
				optimal_Loads: null,
				optimal_Minutes: 0,
				optimal_Via: "",
				optimal_Route_Text: "",
				proximity_Mult: 1,
				proximity_Points: 0,
				proximity_Label: "Density Only",
				density_Score: 0
			};
			hub_Proximity_Cache.set(info.hub, h);
		}
		if(typeof get_Travel_Nodes_For_Location === "function")
		{
			const r_Nodes = get_Travel_Nodes_For_Location(row.location);
			for(let n = 0; n < r_Nodes.length; n++) { h.nodes.add(r_Nodes[n]); }
		}
		h.count++;
		h.total_XP += Number(row.total_Experience || 0);
		h.total_Favor += Number(row.available_Favor || 0);
		h.total_Weight += base_W;
		// Intra-hub hops cap travel overhead per subsequent quest once you arrive in the hub
		h.sum_Quest_Time += Math.max(0.05, base_T_Raw + Math.min(travel_T_Raw, 0.75));
	}

	// Pass 2: Score each hub using optimal transit minutes + cluster density
	for(const h of hub_Proximity_Cache.values())
	{
		let prox_Mult = 1.0;
		let prox_Pts = 0.0;
		let prox_Lbl = "Density Only";
		let entry_Cost = h.overhead;
		let best_Loads = null;
		let best_Min = 0;
		let best_Via = "";
		let best_Route = "";

		if(is_Anchored)
		{
			if(h.hub === cur.hub)
			{
				best_Loads = 0;
				best_Min = 0;
				best_Via = "Here";
				best_Route = "0 loads (Already here)";
			}
			else
			{
				const p = get_Best_Path_For_Nodes(Array.from(h.nodes));
				if(p)
				{
					best_Loads = p.loads;
					best_Min = p.minutes;
					best_Via = p.via_Label;
					best_Route = p.route_Text;
				}
				else if(cur.realm && h.realm === cur.realm && cur.realm !== "Other")
				{
					best_Loads = 2;
					best_Min = Number(((2 * time_Rules.min_Per_Load) + (2 * time_Rules.walk_Extra_Min)).toFixed(2));
					best_Via = cur.realm;
					best_Route = "~2 loads (" + cur.realm + ")";
				}
			}
			if(best_Loads !== null)
			{
				prox_Pts = typeof convert_Loading_Zones_To_Proximity_Score === "function"
					? convert_Loading_Zones_To_Proximity_Score(best_Loads, h.hub === cur.hub)
					: 0.0;
				const min_Tag = best_Min > 0 ? (" · ~" + Number(best_Min.toFixed(2)) + "m") : " · 0m";
				entry_Cost = best_Min;
				if(best_Loads === 0)
				{
					prox_Mult = 1.30;
					prox_Lbl = "0L · Here (0m)";
				}
				else if(best_Loads === 1)
				{
					prox_Mult = 1.18;
					prox_Lbl = "1L" + min_Tag + " (" + format_Short_Travel_Via_Label(best_Via) + ")";
				}
				else if(best_Loads === 2)
				{
					prox_Mult = 1.08;
					prox_Lbl = "2L" + min_Tag + " (" + format_Short_Travel_Via_Label(best_Via) + ")";
				}
				else if(best_Loads === 3)
				{
					prox_Mult = 1.02;
					prox_Lbl = "3L" + min_Tag + " (" + format_Short_Travel_Via_Label(best_Via) + ")";
				}
				else
				{
					prox_Mult = 1.0;
					prox_Lbl = best_Loads + "L" + min_Tag + " (" + format_Short_Travel_Via_Label(best_Via) + ")";
				}
			}
			else
			{
				prox_Lbl = "Far / Unmapped";
			}
		}

		h.optimal_Loads = best_Loads;
		h.optimal_Minutes = best_Min;
		h.optimal_Via = best_Via;
		h.optimal_Route_Text = best_Route;
		h.amortized_Time = Math.max(0.1, entry_Cost + h.sum_Quest_Time);
		h.cluster_WT = h.total_Weight / h.amortized_Time;
		h.density_Points = Math.min(5.0, Number((0.5 + (Math.max(0, h.count - 1) * 0.65)).toFixed(1)));
		h.density_Factor = 1 + 0.12 * Math.min(Math.max(0, h.count - 1), 10);
		h.proximity_Mult = prox_Mult;
		h.proximity_Points = prox_Pts;
		h.proximity_Label = prox_Lbl;
		h.density_Score = h.cluster_WT * h.density_Factor * h.proximity_Mult;
	}

	// Pass 3: Score every row for Cluster Density (weight) and Proximity (minutes added to Travel Time -> Total Time)
	const cluster_Col = column_Name_To_Array_Index.cluster_Density;
	const tw_Col = column_Name_To_Array_Index.total_Weight;
	const prox_Col = column_Name_To_Array_Index.proximity_Time;
	const travel_Col = column_Name_To_Array_Index.travel_Time;
	const tt_Col = column_Name_To_Array_Index.total_Time;
	const wt_Col = column_Name_To_Array_Index.total_Weight_Over_Time;
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		const info = get_Location_Hub_Info(row.location);
		const h = hub_Proximity_Cache.get(info.hub);
		const density_Pts = h ? h.density_Points : 0.0;

		let loc_Score = 0.0;
		let best_Loads = null;
		let best_Walks = 0;
		let raw_Prox_Min = 0.0;
		let prox_Min = 0.0;
		let used_Custom_Map = false;
		let best_Route = "";
		if(is_Anchored)
		{
			const same_Exact_Zone = Boolean(cur.raw_Loc && row.location && row.location.toLowerCase() === cur.raw_Loc.toLowerCase());
			const row_Nodes = typeof get_Travel_Nodes_For_Location === "function" ? get_Travel_Nodes_For_Location(row.location) : [];
			const p = get_Best_Path_For_Nodes(row_Nodes);
			if(same_Exact_Zone)
			{
				best_Loads = 0;
				best_Walks = 0;
				raw_Prox_Min = 0.0;
				best_Route = "0 loads (Already in this zone)";
			}
			else if(p)
			{
				best_Loads = p.loads;
				best_Walks = p.walk_Hops || 0;
				raw_Prox_Min = Number(p.minutes || 0);
				used_Custom_Map = Boolean(p.used_Custom);
				best_Route = p.route_Text;
			}
			else if(info.hub === cur.hub)
			{
				best_Loads = 0;
				best_Walks = 0;
				raw_Prox_Min = 0.0;
				best_Route = "0 loads (Same hub: " + cur.hub + ")";
			}
			else if(h && h.optimal_Loads !== null)
			{
				best_Loads = h.optimal_Loads;
				best_Walks = 0;
				raw_Prox_Min = Number(h.optimal_Minutes || 0);
				best_Route = h.optimal_Route_Text;
			}
			else if(cur.realm && info.realm === cur.realm && cur.realm !== "Other")
			{
				best_Loads = 2;
				best_Walks = 2;
				raw_Prox_Min = Number(((2 * time_Rules.min_Per_Load) + (2 * time_Rules.walk_Extra_Min)).toFixed(2));
				best_Route = "~2 loads (Same realm: " + cur.realm + ")";
			}
			if(best_Loads !== null && typeof convert_Loading_Zones_To_Proximity_Score === "function")
			{
				loc_Score = convert_Loading_Zones_To_Proximity_Score(best_Loads, same_Exact_Zone);
			}
		}

		const hub_Count = h ? h.count : 1;
		const amort_Res = (is_Anchored && raw_Prox_Min > 0 && typeof compute_Amortized_Proximity_Minutes === "function")
			? compute_Amortized_Proximity_Minutes(raw_Prox_Min, hub_Count, amortize_Mode)
			: { minutes: Number(raw_Prox_Min.toFixed(2)), divisor: 1, label: "" };
		prox_Min = amort_Res.minutes;

		const prev_Cluster = Number(row.cluster_Density || 0);
		const prev_Prox_Min = Number(row._proximity_Minutes || 0);

		row.cluster_Density = density_Pts;
		row._hub_Cluster_Score = density_Pts;
		row._loc_Proximity_Score = loc_Score;
		row._raw_Proximity_Minutes = raw_Prox_Min;
		row._proximity_Minutes = prox_Min;
		row.proximity_Time = prox_Min;
		row._optimal_Loads = best_Loads;
		row._optimal_Walks = best_Walks;
		row._optimal_Route_Text = best_Route;

		const cluster_Wt_Added = density_Pts * cluster_Mult_Weight;
		row._cluster_Density_Detail = "Hub: " + info.hub + " (" + info.realm + ")\n"
			+ (h
				? ("Qualifying Cluster: " + h.count + " visible quests ≥ " + min_WT + " base W/T · Cluster W/T " + h.cluster_WT.toFixed(2) + "\n")
				: ("Qualifying Cluster: 0 visible quests ≥ " + min_WT + " base W/T\n"))
			+ "Cluster Density Score: " + density_Pts.toFixed(1) + " / 5.0 × " + cluster_Mult_Weight + " Cluster Weight = +" + cluster_Wt_Added.toFixed(2) + " wt";

		if(is_Anchored && best_Loads !== null)
		{
			const raw_Formula = best_Loads === 0
				? "0 loads = +0m"
				: (used_Custom_Map
					? ("Dynamic Travel Map: ~" + Number(raw_Prox_Min.toFixed(2)) + "m")
					: (best_Loads + "L × " + time_Rules.min_Per_Load + "m"
						+ (best_Walks > 0 && time_Rules.walk_Extra_Min > 0 ? (" + " + best_Walks + " walk × " + time_Rules.walk_Extra_Min + "m") : "")
						+ " = ~" + Number(raw_Prox_Min.toFixed(2)) + "m"));
			const amort_Line = (amort_Res.divisor > 1)
				? ("\nHybrid Cluster Amortization: ~" + Number(raw_Prox_Min.toFixed(2)) + "m " + amort_Res.label + " = +~" + Number(prox_Min.toFixed(2)) + "m added to Travel Time")
				: (best_Loads > 0 ? (" → +~" + Number(prox_Min.toFixed(2)) + "m added to Travel Time") : "");
			row._proximity_Time_Detail = "Optimal Path: " + best_Route + (row_Has_Dual_Entrance_Tag(row) ? " (closer of 2 entrances)" : "")
				+ "\nProximity Score: " + loc_Score.toFixed(1) + " / 5.0"
				+ "\nTransit Time: " + raw_Formula + amort_Line;
		}
		else
		{
			row._proximity_Time_Detail = "Proximity: Off (logged out / tracker off / Current Hub = None)\n+0 min added to Travel Time (Cluster Density still active)";
		}

		const cluster_Changed = Math.abs(density_Pts - prev_Cluster) > 0.001;
		const prox_Changed = Math.abs(prox_Min - prev_Prox_Min) > 0.001;
		if(cluster_Changed)
		{
			set_Total_Weight(i);
		}
		if(prox_Changed || row._base_Time_No_Proximity === undefined)
		{
			set_Total_Time(i);
		}
		if(cluster_Changed || prox_Changed)
		{
			set_Total_Weight_Over_Time(i);
		}
		if(table_Body_Loaded === true && table_Row_Elements[i])
		{
			if(cluster_Col !== undefined && table_Row_Elements[i].children[cluster_Col])
			{
				const c_Td = table_Row_Elements[i].children[cluster_Col];
				c_Td.textContent = density_Pts.toFixed(1);
				c_Td.title = row._cluster_Density_Detail;
			}
			if(tw_Col !== undefined && table_Row_Elements[i].children[tw_Col])
			{
				table_Row_Elements[i].children[tw_Col].textContent = row.total_Weight;
			}
			if(prox_Col !== undefined && table_Row_Elements[i].children[prox_Col])
			{
				const p_Td = table_Row_Elements[i].children[prox_Col];
				if(is_Anchored && best_Loads !== null)
				{
					const min_Disp = prox_Min > 0.001 ? ("~" + Number(prox_Min.toFixed(2)) + "m") : "0m";
					const load_Cls = best_Loads === 0 ? "is_L0" : (best_Loads === 1 ? "is_L1" : (best_Loads === 2 ? "is_L2" : ""));
					p_Td.innerHTML = "<span class = \"prox_Cell_Val\">" + min_Disp + "</span> <span class = \"prox_Loads_Tag " + load_Cls + "\">" + best_Loads + "L</span>";
				}
				else
				{
					p_Td.innerHTML = "<span class = \"prox_Cell_Val\">—</span>";
				}
				p_Td.title = row._proximity_Time_Detail;
			}
			if(travel_Col !== undefined && table_Row_Elements[i].children[travel_Col] && typeof update_Travel_Time_To_Active_Timing_Profile === "function")
			{
				update_Travel_Time_To_Active_Timing_Profile(i);
			}
			if(tt_Col !== undefined && table_Row_Elements[i].children[tt_Col])
			{
				const tt_Td = table_Row_Elements[i].children[tt_Col];
				tt_Td.textContent = row.total_Time;
				if(typeof build_Total_Time_Cell_Tooltip === "function")
				{
					const base_T = Number(row.base_Time[active_Timing_Profile_Name] || 0);
					const travel_T = Number(row.travel_Time[active_Timing_Profile_Name] || 0);
					const slowdown = Math.max(0, Number((underlevel_Time_Slowdown_Input_Box_Element && underlevel_Time_Slowdown_Input_Box_Element.value) || 0)) / 100;
					const under_Lvls = Math.max(0, Number(row.level) - get_Effective_Level());
					tt_Td.title = build_Total_Time_Cell_Tooltip(row, base_T * (1 + (under_Lvls * slowdown)), travel_T, prox_Min);
				}
			}
			if(wt_Col !== undefined && table_Row_Elements[i].children[wt_Col])
			{
				table_Row_Elements[i].children[wt_Col].textContent = row.total_Weight_Over_Time;
				if(typeof build_Weight_Over_Time_Tooltip === "function")
				{
					table_Row_Elements[i].children[wt_Col].title = build_Weight_Over_Time_Tooltip(row);
				}
			}
		}
	}
	return hub_Proximity_Cache;
}

function row_Has_Dual_Entrance_Tag(row)
{
	return Boolean(row && Array.isArray(row.quest_Tags) && row.quest_Tags.includes("Dual Entrance"));
}

function get_Row_Hub_Proximity_Tooltip_Line(row)
{
	if(!row || typeof get_Location_Hub_Info !== "function") { return ""; }
	const info = get_Location_Hub_Info(row.location);
	const h = hub_Proximity_Cache.get(info.hub);
	const loc_Pts = Number(row._loc_Proximity_Score || 0);
	const prox_Min = Number(row._proximity_Minutes || 0);
	const cluster_Pts = Number(row.cluster_Density || 0);
	const cw = typeof get_Cluster_Density_Weight_Multiplier === "function" ? get_Cluster_Density_Weight_Multiplier() : 0.5;
	const loc_Part = (row._optimal_Loads !== null && row._optimal_Loads !== undefined)
		? ("Proximity: " + row._optimal_Loads + "L (+~" + Number(prox_Min.toFixed(2)) + "m, Score " + loc_Pts.toFixed(1) + "/5)")
		: "Proximity: Off (+0m)";
	const cluster_Part = (h && h.count > 0)
		? ("Cluster (" + h.hub + ", " + h.count + " quests): " + cluster_Pts.toFixed(1) + "/5 (+" + (cluster_Pts * cw).toFixed(2) + " wt)")
		: ("Cluster (" + info.hub + "): " + cluster_Pts.toFixed(1) + "/5 (+" + (cluster_Pts * cw).toFixed(2) + " wt)");
	return loc_Part + " · " + cluster_Part;
}

function on_Proximity_Settings_Changed()
{
	const sel = document.getElementById("pl_Prox_Current_Hub_Select");
	const min_Inp = document.getElementById("pl_Prox_Min_WT_Input");
	if(sel) { proximity_Current_Hub = sel.value || "auto"; }
	if(min_Inp) { proximity_Min_WT_Cutoff = Math.max(0, Number(min_Inp.value || 0)); }
	filter_Table_Rows();
	render_Hub_Proximity_Tab();
	mark_State_Dirty();
}

function on_VM_Proximity_Hub_Changed(val)
{
	proximity_Current_Hub = val || "auto";
	const sel = document.getElementById("pl_Prox_Current_Hub_Select");
	if(sel) { sel.value = proximity_Current_Hub; }
	filter_Table_Rows();
	const pl_Modal = document.getElementById("planners_Modal");
	if(pl_Modal && pl_Modal.style.display !== "none") { render_Hub_Proximity_Tab(); }
	mark_State_Dirty();
}

function set_Current_Proximity_Hub(hub_Name)
{
	proximity_Current_Hub = hub_Name || "auto";
	const sel = document.getElementById("pl_Prox_Current_Hub_Select");
	if(sel) { sel.value = proximity_Current_Hub; }
	filter_Table_Rows();
	render_Hub_Proximity_Tab();
	show_Toast_Message("Current Hub set to " + (hub_Name === "auto" ? "Auto" : hub_Name));
}

function is_Row_Filtered_By_Hub_Filter(row)
{
	if(!active_Hub_Filter || typeof get_Location_Hub_Info !== "function") { return false; }
	return get_Location_Hub_Info(row.location).hub !== active_Hub_Filter;
}

function get_Active_Hub_Filter_Pill_HTML()
{
	if(!active_Hub_Filter) { return ""; }
	return "<span class = \"fs_Pill fs_Pill_Chain\">Hub: <strong>" + escape_HTML_Attribute(active_Hub_Filter) + "</strong> <button type = \"button\" class = \"fs_Pill_Clear_Btn\" onclick = \"clear_Hub_Filter()\" title = \"Clear Hub filter\">✕</button></span>";
}

function filter_Table_To_Hub(hub_Name)
{
	active_Hub_Filter = String(hub_Name || "");
	filter_Table_Rows();
	sort_Table_Descending_By_Column("total_Weight_Over_Time");
	close_Planners_Modal();
	show_Toast_Message("Filtered to hub: " + active_Hub_Filter + " (sorted by Weight / Time)");
}

function clear_Hub_Filter()
{
	if(!active_Hub_Filter) { return; }
	active_Hub_Filter = "";
	filter_Table_Rows();
}

function sort_Table_By_Proximity_Score()
{
	rebuild_Hub_Proximity_Cache();
	const cur = get_Effective_Current_Hub_Info();
	if(cur.hub)
	{
		const col_Idx = column_Name_To_Array_Index.proximity_Time;
		if(col_Idx !== undefined && typeof sort_Table === "function")
		{
			column_Properties[col_Idx].ascending = 1;
			if(current_Sort_Selection === col_Idx) { column_Properties[col_Idx].ascending = -1; }
			sort_Table(col_Idx);
		}
		close_Planners_Modal();
		show_Toast_Message("Sorted by Closest Proximity (anchored to " + cur.hub + ")");
	}
	else
	{
		sort_Table_Descending_By_Column("cluster_Density");
		close_Planners_Modal();
		show_Toast_Message("Sorted by Cluster Density (pure area density)");
	}
}

function render_Hub_Proximity_Tab()
{
	const tbody = document.getElementById("pl_Prox_Body");
	const sum_El = document.getElementById("pl_Prox_Summary");
	const sel = document.getElementById("pl_Prox_Current_Hub_Select");
	const min_Inp = document.getElementById("pl_Prox_Min_WT_Input");
	if(!tbody) { return; }
	if(sel && sel.options.length <= 2) { populate_Proximity_Hub_Dropdown(); }
	if(sel) { sel.value = proximity_Current_Hub; }
	if(min_Inp) { min_Inp.value = String(proximity_Min_WT_Cutoff); }

	rebuild_Hub_Proximity_Cache();
	const cur = get_Effective_Current_Hub_Info();
	const list = Array.from(hub_Proximity_Cache.values()).sort((a, b) => b.density_Score - a.density_Score);
	const access_Cfg = get_Active_Travel_Access_Config();
	const enabled_Transports = Object.keys(access_Cfg).filter(k => access_Cfg[k] === true).length;

	if(sum_El)
	{
		const anchor_Txt = cur.hub
			? (cur.hub + " (" + (cur.source === "auto_live" ? "Live DDO Audit" : "Selected") + ")")
			: (cur.source === "auto_offline"
				? "Auto (character offline — pure density)"
				: (proximity_Current_Hub === "auto" ? "Auto (tracker off / no live location — pure density)" : "None (pure area density)"));
		sum_El.innerHTML = "<span>Current Hub Anchor: <strong>" + escape_HTML_Attribute(anchor_Txt) + "</strong></span>"
			+ "<span>Qualifying Hubs: <strong>" + list.length + "</strong> (visible quests with base W/T &ge; " + proximity_Min_WT_Cutoff + ")</span>"
			+ "<span>Travel Options Enabled: <strong>" + enabled_Transports + "</strong> / " + Object.keys(TRAVEL_ACCESS_CHECKBOX_MAP).length + "</span>";
	}

	if(list.length === 0)
	{
		tbody.innerHTML = "<tr><td colspan = \"8\" style = \"text-align:center;padding:12px;\">No visible quests meet base W/T &ge; " + proximity_Min_WT_Cutoff + ". Try lowering the Min W/T Cutoff or widening your table filters.</td></tr>";
		return;
	}

	tbody.innerHTML = list.map(h =>
	{
		const safe_Hub = escape_HTML_Attribute(h.hub).replace(/'/g, "\\'");
		const pill_Class = (h.optimal_Loads === 0)
			? "pl_Pill is_Ready"
			: ((h.optimal_Loads === 1 || h.optimal_Loads === 2)
				? "pl_Pill is_Vip"
				: "pl_Pill is_Progress");
		const route_Title = h.optimal_Route_Text
			? (" title = \"" + escape_HTML_Attribute(h.optimal_Route_Text) + "\"")
			: " title = \"Pure Cluster Density mode (set Current Hub or enable DDO Audit tracking for loading-zone pathing)\"";
		const prox_Pill = "<span class = \"" + pill_Class + "\"" + route_Title + ">" + escape_HTML_Attribute(h.proximity_Label) + "</span>";
		return "<tr>"
			+ "<td><strong>" + escape_HTML_Attribute(h.hub) + "</strong> <span class = \"pl_Sub_Hint\">(" + escape_HTML_Attribute(h.realm) + ")</span></td>"
			+ "<td>" + prox_Pill + "</td>"
			+ "<td><strong>" + h.count + "</strong></td>"
			+ "<td>" + Math.round(h.total_XP).toLocaleString() + "</td>"
			+ "<td>" + format_Duration_Hours_Minutes(h.amortized_Time) + "</td>"
			+ "<td>" + h.cluster_WT.toFixed(2) + "</td>"
			+ "<td><strong>" + h.density_Score.toFixed(2) + "</strong></td>"
			+ "<td><button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"filter_Table_To_Hub('" + safe_Hub + "')\">Filter Hub</button> "
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"set_Current_Proximity_Hub('" + safe_Hub + "')\" title = \"Set as your current hub for loading-zone proximity bonuses\">Set Here</button></td>"
			+ "</tr>";
	}).join("");
}

/* ---------- 7. Smart "Suggest Optimal Next Route From Here" Optimizer ---------- */
let last_Generated_Optimal_Route = null;

function open_Optimal_Next_Route_Planner()
{
	open_Planners_Modal("proximity");
	generate_And_Render_Optimal_Route();
}

function get_Optimal_Route_Remaining_Saga_Counts()
{
	const saga_Rem = new Map();
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		if(!r.saga_Contribution || r.saga_Contribution === "-") { continue; }
		const is_Done = r.completed === true || (typeof get_Completed_Difficulties_For_Row === "function" && get_Completed_Difficulties_For_Row(r).length > 0);
		if(is_Done) { continue; }
		const parts = r.saga_Contribution.split(", ");
		for(let p = 0; p < parts.length; p++)
		{
			const sk = parts[p].trim();
			if(sk && sk !== "-") { saga_Rem.set(sk, (saga_Rem.get(sk) || 0) + 1); }
		}
	}
	return saga_Rem;
}

function compute_Optimal_Session_Route(opts)
{
	const budget_Str = String((opts && opts.budget) || "60m");
	const skip_Done = opts ? Boolean(opts.skip_Done) : true;
	const skip_Raids = opts ? Boolean(opts.skip_Raids) : true;
	const skip_Ransack = opts ? Boolean(opts.skip_Ransack) : true;
	const flag_First = opts ? Boolean(opts.flag_First) : true;

	let max_Time_Min = Infinity;
	let max_Quests = 25;
	let target_XP = Infinity;
	if(budget_Str.endsWith("m"))
	{
		max_Time_Min = Math.max(5, Number(budget_Str.slice(0, -1)) || 60);
		max_Quests = 40;
	}
	else if(budget_Str.endsWith("q"))
	{
		max_Quests = Math.max(1, Number(budget_Str.slice(0, -1)) || 10);
	}
	else if(budget_Str === "next_lvl")
	{
		const eff_Lvl = Math.max(1, Math.min(35, Math.round(typeof get_Effective_Level === "function" ? get_Effective_Level() : 1)));
		const life_Sel = document.getElementById("goal_Life_Type_Select");
		const life_T = life_Sel ? Number(life_Sel.value || 3) : 3;
		const req_Cur = typeof get_Cumulative_XP_For_Level === "function" ? get_Cumulative_XP_For_Level(eff_Lvl, life_T) : 0;
		const req_Next = typeof get_Cumulative_XP_For_Level === "function" ? get_Cumulative_XP_For_Level(eff_Lvl + 1, life_T) : 200000;
		target_XP = Math.max(1000, req_Next - req_Cur);
		max_Quests = 40;
	}

	// Build candidate pool from currently visible table rows
	const pool = [];
	const done_Names_Sim = new Set();
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		const is_Done = r.completed === true || (typeof get_Completed_Difficulties_For_Row === "function" && get_Completed_Difficulties_For_Row(r).length > 0);
		if(is_Done) { done_Names_Sim.add(r.adventure_Name); }
	}
	const min_WT_Cut = Math.max(0, Number(proximity_Min_WT_Cutoff || 0));
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		const tr = table_Row_Elements[i];
		if(tr && tr.classList.contains("is_Filtered")) { continue; }
		if(r.skip_This_Life === true) { continue; }
		if(r.adventure_Type === "Adventure Area" || r.adventure_Type === "Non-Adventure") { continue; }
		const is_Done = r.completed === true || (typeof get_Completed_Difficulties_For_Row === "function" && get_Completed_Difficulties_For_Row(r).length > 0);
		if(skip_Done && is_Done) { continue; }
		if(skip_Raids && typeof get_Raid_Lockout_Info === "function")
		{
			const rl = get_Raid_Lockout_Info(r);
			if(rl && rl.on_Timer) { continue; }
		}
		if(skip_Ransack && typeof get_Quest_Ransack_Info === "function")
		{
			const rk = get_Quest_Ransack_Info(r);
			if(rk && rk.is_Ransacked) { continue; }
		}
		const base_W = (r._base_Weight_No_Proximity !== undefined)
			? Number(r._base_Weight_No_Proximity)
			: (typeof compute_Base_Weight_Without_Proximity === "function" ? compute_Base_Weight_Without_Proximity(r) : Number(r.total_Weight || 0));
		const base_T = Number((r.base_Time && r.base_Time[active_Timing_Profile_Name]) || 0);
		const door_T = typeof get_Row_Hub_Door_Time === "function" ? get_Row_Hub_Door_Time(r) : Number((r.travel_Time && r.travel_Time[active_Timing_Profile_Name]) || 0);
		const slowdown = Math.max(0, Number((underlevel_Time_Slowdown_Input_Box_Element && underlevel_Time_Slowdown_Input_Box_Element.value) || 0)) / 100;
		const under_L = Math.max(0, Number(r.level) - (typeof get_Effective_Level === "function" ? get_Effective_Level() : 1));
		const local_Time = Math.max(0.1, (base_T * (1 + under_L * slowdown)) + door_T);
		const info = typeof get_Location_Hub_Info === "function" ? get_Location_Hub_Info(r.location) : { hub: "Other", realm: "Other", overhead: 1 };
		const nodes = typeof get_Travel_Nodes_For_Location === "function" ? get_Travel_Nodes_For_Location(r.location) : [];
		pool.push({
			row: r,
			row_ID: get_Row_ID(r),
			base_W: base_W,
			local_Time: Number(local_Time.toFixed(2)),
			local_WT: base_W / local_Time,
			hub: info.hub,
			realm: info.realm,
			nodes: nodes
		});
	}
	if(pool.length === 0)
	{
		return { steps: [], total_Time: 0, total_Transit: 0, total_XP: 0, total_Favor: 0, total_Weight: 0, hubs_Visited: 0, start_Label: "None" };
	}

	const access_Cfg = get_Active_Travel_Access_Config();
	const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
	const mob_Cfg = (travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;
	const cur = get_Effective_Current_Hub_Info();
	const saga_Rem = get_Optimal_Route_Remaining_Saga_Counts();

	let sim_Hub = cur.hub || "";
	let sim_Nodes = cur.hub ? get_Travel_Nodes_For_Location(cur.raw_Loc || cur.hub) : [];
	let sim_Entry_Portal = (cur.source === "auto_live" && typeof get_Current_Live_Entry_Portal === "function") ? get_Current_Live_Entry_Portal() : "";
	const start_Label = cur.hub ? (cur.hub + (cur.source === "auto_live" ? " (Live)" : "")) : "Best Dense Hub (Auto)";

	const used_IDs = new Set();
	const left_Hubs = new Set();
	const steps = [];
	let acc_Time = 0;
	let acc_Transit = 0;
	let acc_XP = 0;
	let acc_Favor = 0;
	let acc_Weight = 0;
	const hubs_Set = new Set();
	let hub_Revisits = 0;

	// Compute global cycle reference W/T (60th percentile of eligible quests) so hub batches don't get padded with junk
	const sorted_Pool_WTs = pool.map(c => c.local_WT).filter(v => v > 0).sort((a, b) => a - b);
	const global_Ref_WT = sorted_Pool_WTs.length > 0 ? sorted_Pool_WTs[Math.floor(sorted_Pool_WTs.length * 0.55)] : min_WT_Cut;
	const batch_Floor_WT = Math.max(min_WT_Cut, global_Ref_WT * 0.72);

	const is_Blocked_By_Flagging = (cand) =>
	{
		if(!flag_First || typeof QUEST_CHAINS_BY_TARGET === "undefined") { return false; }
		const chains = QUEST_CHAINS_BY_TARGET.get(cand.row.adventure_Name);
		if(!chains || chains.length === 0) { return false; }
		const ch = chains[0];
		for(let i = 0; i < ch.prereqs.length; i++)
		{
			if(!done_Names_Sim.has(ch.prereqs[i])) { return true; }
		}
		return false;
	};

	const get_Saga_Momentum_Mult = (row) =>
	{
		if(!row.saga_Contribution || row.saga_Contribution === "-") { return { mult: 1.0, note: "" }; }
		const parts = row.saga_Contribution.split(", ");
		for(let i = 0; i < parts.length; i++)
		{
			const sk = parts[i].trim();
			const rem = saga_Rem.get(sk) || 99;
			if(rem === 1) { return { mult: 1.22, note: "Finishes Saga!" }; }
			if(rem === 2) { return { mult: 1.10, note: "2 left for Saga" }; }
		}
		return { mult: 1.0, note: "" };
	};

	for(let step_Num = 0; step_Num < max_Quests; step_Num++)
	{
		if(acc_XP >= target_XP) { break; }
		const remaining = pool.filter(c => !used_IDs.has(c.row_ID) && !is_Blocked_By_Flagging(c));
		if(remaining.length === 0) { break; }

		// Compute live Turn-Aware Dijkstra paths from current simulated hub
		const paths = (sim_Nodes.length > 0 && typeof compute_Shortest_Travel_Paths_From === "function")
			? compute_Shortest_Travel_Paths_From(sim_Nodes, access_Cfg, time_Rules, travel_Map_State, mob_Cfg, sim_Entry_Portal)
			: null;

		const get_Transit_To = (cand) =>
		{
			if(!sim_Hub) { return { loads: 0, minutes: 0, via: "Start Here", route: "Starting hub" }; }
			if(cand.hub === sim_Hub) { return { loads: 0, minutes: 0, via: "Same Hub", route: "0 loads (Same hub)" }; }
			let best = null;
			if(paths)
			{
				for(let k = 0; k < cand.nodes.length; k++)
				{
					const p = paths.get(cand.nodes[k]);
					if(p && (!best || p.minutes < best.minutes - 1e-6)) { best = p; }
				}
			}
			if(best) { return { loads: best.loads, minutes: best.minutes, via: format_Short_Travel_Via_Label(best.via_Label), route: best.route_Text }; }
			return { loads: 2, minutes: Number((2 * time_Rules.min_Per_Load + 2 * time_Rules.walk_Extra_Min).toFixed(2)), via: "Transit", route: "~2 loads" };
		};

		// Group remaining quests by hub to score uncapped amortized Hub Batch W/T (maximizing full-cycle ΣW / ΣT)!
		const by_Hub = new Map();
		for(let i = 0; i < remaining.length; i++)
		{
			const c = remaining[i];
			if(!by_Hub.has(c.hub)) { by_Hub.set(c.hub, []); }
			by_Hub.get(c.hub).push(c);
		}

		// Precompute amortized Hub Batch W/T for every candidate hub (no arbitrary 5-quest cap!)
		const hub_Evals = [];
		for(const [hub_Name, hub_Cands] of by_Hub.entries())
		{
			hub_Cands.sort((a, b) => (b.local_WT * get_Saga_Momentum_Mult(b.row).mult) - (a.local_WT * get_Saga_Momentum_Mult(a.row).mult));
			const lead = hub_Cands[0];
			const transit = get_Transit_To(lead);

			// Time budget check (always allow at least 1 quest if none picked yet)
			if(steps.length > 0 && (acc_Time + transit.minutes + lead.local_Time) > max_Time_Min + 1.5)
			{
				continue;
			}

			let batch_W = 0;
			let batch_T = transit.minutes;
			let batch_Cnt = 0;
			const rem_Budget_Min = Math.max(lead.local_Time + transit.minutes, max_Time_Min - acc_Time);
			for(let j = 0; j < hub_Cands.length; j++)
			{
				const cj = hub_Cands[j];
				if(j > 0 && (batch_T + cj.local_Time) > rem_Budget_Min + 2.0) { break; }
				const sm = get_Saga_Momentum_Mult(cj.row);
				const q_W = cj.base_W * sm.mult;
				const q_Eff_WT = q_W / Math.max(0.1, cj.local_Time);
				if(j > 0)
				{
					const cur_Batch_WT = batch_W / Math.max(0.1, batch_T);
					// Include quest in hub batch if it improves/holds batch W/T OR clears our cycle reference floor!
					if(q_Eff_WT < Math.min(cur_Batch_WT * 0.78, batch_Floor_WT) && sm.mult <= 1.0)
					{
						break;
					}
				}
				batch_W += q_W;
				batch_T += cj.local_Time;
				batch_Cnt++;
			}
			const batch_Eff_WT = batch_W / Math.max(0.1, batch_T);
			const is_Same_Hub = Boolean(sim_Hub && hub_Name === sim_Hub);
			const is_Revisit = Boolean(!is_Same_Hub && left_Hubs.has(hub_Name));
			// Anti-revisit penalty discourages leaving a hub and zig-zagging back to it later
			const revisit_Mult = is_Revisit ? 0.72 : 1.0;
			// Small cluster synergy bonus (rewards combining more solid quests in one visit) + stay-to-finish hysteresis
			const cluster_Synergy = 1 + Math.min(0.14, Math.max(0, batch_Cnt - 1) * 0.015);
			const stay_Bonus = is_Same_Hub ? 1.12 : 1.0;
			const final_Score = batch_Eff_WT * cluster_Synergy * stay_Bonus * revisit_Mult;
			hub_Evals.push({
				hub_Name: hub_Name,
				lead: lead,
				transit: transit,
				batch_Cnt: batch_Cnt,
				batch_Eff_WT: batch_Eff_WT,
				is_Same_Hub: is_Same_Hub,
				is_Revisit: is_Revisit,
				final_Score: final_Score
			});
		}
		if(hub_Evals.length === 0) { break; }
		hub_Evals.sort((a, b) => b.final_Score - a.final_Score);

		// Finish-current-hub hysteresis: if current hub still has solid quests (>= 85% of best competing hub's amortized batch W/T AND above cycle floor), finish it before leaving so we never revisit!
		let win = hub_Evals[0];
		if(sim_Hub && !win.is_Same_Hub)
		{
			const cur_Eval = hub_Evals.find(h => h.is_Same_Hub);
			if(cur_Eval && cur_Eval.lead.local_WT >= batch_Floor_WT && cur_Eval.lead.local_WT >= (win.batch_Eff_WT * 0.86))
			{
				win = cur_Eval;
			}
		}

		const lead_Saga = get_Saga_Momentum_Mult(win.lead.row);
		let why = lead_Saga.note;
		if(!why)
		{
			if(!sim_Hub) { why = win.batch_Cnt > 1 ? ("Best dense start (" + win.batch_Cnt + "-quest batch)") : "Highest W/T start"; }
			else if(win.is_Same_Hub) { why = "Finish hub sweep (0m hop)"; }
			else if(win.batch_Cnt >= 4) { why = "Dense " + win.batch_Cnt + "-quest hub batch"; }
			else if(win.batch_Cnt >= 2) { why = win.batch_Cnt + "-quest cluster (" + win.transit.loads + "L)"; }
			else if(win.transit.loads <= 1) { why = "Standout fast hop (1L)"; }
			else { why = "Standout high W/T"; }
		}
		const best_Pick = {
			cand: win.lead,
			transit: win.transit,
			cluster_Cnt: win.batch_Cnt,
			eff_WT: win.lead.base_W / Math.max(0.1, win.transit.minutes + win.lead.local_Time),
			why: why
		};

		const chosen = best_Pick.cand;
		const tr = best_Pick.transit;
		if(sim_Hub && chosen.hub !== sim_Hub)
		{
			left_Hubs.add(sim_Hub);
			if(left_Hubs.has(chosen.hub)) { hub_Revisits++; }
		}
		const step_Time = Number((tr.minutes + chosen.local_Time).toFixed(2));
		used_IDs.add(chosen.row_ID);
		done_Names_Sim.add(chosen.row.adventure_Name);
		hubs_Set.add(chosen.hub);
		if(chosen.row.saga_Contribution && chosen.row.saga_Contribution !== "-")
		{
			const parts = chosen.row.saga_Contribution.split(", ");
			for(let p = 0; p < parts.length; p++)
			{
				const sk = parts[p].trim();
				if(saga_Rem.has(sk)) { saga_Rem.set(sk, Math.max(0, saga_Rem.get(sk) - 1)); }
			}
		}

		acc_Time += step_Time;
		acc_Transit += tr.minutes;
		acc_XP += Number(chosen.row.total_Experience || 0);
		acc_Favor += Number(chosen.row.available_Favor || 0);
		acc_Weight += chosen.base_W;

		const eff_Diff = typeof get_Effective_Difficulty === "function" ? get_Effective_Difficulty(chosen.row) : "R1";
		const diff_Short = eff_Diff === "Reaper"
			? ("R" + (typeof get_Preferred_Reaper_Level === "function" ? get_Preferred_Reaper_Level(chosen.row) : 1))
			: eff_Diff;
		steps.push({
			step_Num: steps.length + 1,
			row: chosen.row,
			row_ID: chosen.row_ID,
			difficulty: diff_Short,
			hub: chosen.hub,
			transit: tr,
			step_Time: step_Time,
			eff_WT: Number(best_Pick.eff_WT.toFixed(2)),
			why: best_Pick.why
		});

		// Advance simulated character position to this quest's hub!
		sim_Hub = chosen.hub;
		sim_Nodes = chosen.nodes.length > 0 ? chosen.nodes : get_Travel_Nodes_For_Location(chosen.hub);
		sim_Entry_Portal = "__Default__";
	}

	// Post-pass: spatially uncross (2-Opt) consecutive runs of steps inside hubs that have a calibrated street map!
	if(typeof DDO_HUB_MAP_DATA !== "undefined" && typeof compute_Hub_Obstacle_Route === "function" && steps.length >= 3)
	{
		let run_Start = 0;
		while(run_Start < steps.length)
		{
			const h_Name = steps[run_Start].hub;
			let run_End = run_Start;
			while(run_End + 1 < steps.length && steps[run_End + 1].hub === h_Name) { run_End++; }
			const run_Len = run_End - run_Start + 1;
			const h_Data = DDO_HUB_MAP_DATA[h_Name];
			if(run_Len >= 3 && h_Data && Array.isArray(h_Data.quests))
			{
				const q_Map = new Map(h_Data.quests.map(q => [q.name.toLowerCase(), q]));
				const sub = steps.slice(run_Start, run_End + 1);
				// Only reorder if no step in this sub-run depends on another step in this sub-run via flagging
				const sub_Names = new Set(sub.map(s => s.row.adventure_Name));
				let has_Internal_Flag = false;
				if(flag_First && typeof QUEST_CHAINS_BY_TARGET !== "undefined")
				{
					for(let k = 0; k < sub.length; k++)
					{
						const chs = QUEST_CHAINS_BY_TARGET.get(sub[k].row.adventure_Name);
						if(chs && chs[0] && chs[0].prereqs.some(pr => sub_Names.has(pr))) { has_Internal_Flag = true; break; }
					}
				}
				const pts = sub.map(s => q_Map.get(String(s.row.adventure_Name || "").toLowerCase()) || null);
				if(!has_Internal_Flag && pts.every(Boolean))
				{
					const arr_P = get_Hub_Map_Portal_UV(h_Name, h_Data.default_Arrival || "__Teleport__");
					const origin = arr_P || pts[0];
					const allow_Mid_TP_El = document.getElementById("hm_Mid_Hub_TP_Cb");
					const allow_Mid_TP = allow_Mid_TP_El ? Boolean(allow_Mid_TP_El.checked) : true;
					const mid_TP_Opts = (allow_Mid_TP && typeof get_Available_Mid_Hub_Teleport_Options === "function")
						? get_Available_Mid_Hub_Teleport_Options(h_Name, access_Cfg, time_Rules, travel_Map_State)
						: [];
					const ordered = order_Hub_Points_With_2Opt(h_Name, origin, sub.map((s, idx) => ({ item: s, u: pts[idx].u, v: pts[idx].v })), mob_Cfg, mid_TP_Opts, false);
					const first_Transit = sub[0].transit;
					for(let k = 0; k < ordered.length; k++)
					{
						const st = ordered[k].item;
						if(k === 0)
						{
							st.transit = first_Transit;
						}
						else
						{
							const leg = typeof compute_Hub_Optimal_Leg === "function"
								? compute_Hub_Optimal_Leg(h_Name, ordered[k - 1], ordered[k], mob_Cfg, mid_TP_Opts, true)
								: null;
							if(leg && leg.used_TP && leg.tp_Landing)
							{
								st.transit = {
									loads: 0,
									minutes: Number((leg.seconds / 60).toFixed(2)),
									via: leg.tp_Landing.method_Label,
									route: "⚡ " + leg.tp_Landing.method_Label + " from inside quest (−" + Math.round(leg.saved_Sec) + "s vs Recall+walk)"
								};
							}
							else
							{
								st.transit = { loads: 0, minutes: 0, via: "Same Hub", route: "0 extra loads (Recall & walk)" };
							}
						}
						steps[run_Start + k] = st;
					}
				}
			}
			run_Start = run_End + 1;
		}
		for(let i = 0; i < steps.length; i++) { steps[i].step_Num = i + 1; }
	}

	return {
		steps: steps,
		total_Time: Number(acc_Time.toFixed(1)),
		total_Transit: Number(acc_Transit.toFixed(1)),
		total_XP: Math.round(acc_XP),
		total_Favor: Math.round(acc_Favor),
		total_Weight: Number(acc_Weight.toFixed(2)),
		hubs_Visited: hubs_Set.size,
		hub_Revisits: hub_Revisits,
		start_Label: start_Label,
		budget_Str: budget_Str
	};
}

function order_Hub_Points_With_2Opt(hub_Name, origin_Pt, point_Items, mob_Cfg = null, mid_TP_Options = [], origin_Is_Quest = false)
{
	if(!Array.isArray(point_Items) || point_Items.length <= 1) { return point_Items || []; }
	const eff_Mob = mob_Cfg || ((travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS);
	const use_Time = Array.isArray(mid_TP_Options) && mid_TP_Options.length > 0 && typeof compute_Hub_Optimal_Leg === "function";
	const dist_Cache = new Map();
	const leg_Cost = (pA, pB, from_Quest) =>
	{
		const k = (from_Quest ? "Q:" : "P:") + pA.u.toFixed(1) + "," + pA.v.toFixed(1) + "->" + pB.u.toFixed(1) + "," + pB.v.toFixed(1);
		if(dist_Cache.has(k)) { return dist_Cache.get(k); }
		const c = use_Time
			? compute_Hub_Optimal_Leg(hub_Name, pA, pB, eff_Mob, mid_TP_Options, from_Quest).seconds
			: compute_Hub_Obstacle_Route(hub_Name, pA, pB).meters;
		dist_Cache.set(k, c);
		return c;
	};
	const origin = origin_Pt || point_Items[0];
	const remaining = point_Items.slice();
	const seq = [];
	let cur = origin;
	let cur_Is_Quest = Boolean(origin_Is_Quest);
	while(remaining.length > 0)
	{
		let best_Idx = 0;
		let best_C = Infinity;
		for(let i = 0; i < remaining.length; i++)
		{
			const c = leg_Cost(cur, remaining[i], cur_Is_Quest);
			if(c < best_C) { best_C = c; best_Idx = i; }
		}
		const chosen = remaining.splice(best_Idx, 1)[0];
		seq.push(chosen);
		cur = chosen;
		cur_Is_Quest = true;
	}
	const tour_Cost = (arr) =>
	{
		if(arr.length === 0) { return 0; }
		let tot = leg_Cost(origin, arr[0], Boolean(origin_Is_Quest));
		for(let i = 0; i < arr.length - 1; i++) { tot += leg_Cost(arr[i], arr[i + 1], true); }
		return tot;
	};
	let best_Total = tour_Cost(seq);
	for(let pass = 0; pass < 14; pass++)
	{
		let improved = false;
		for(let i = 0; i < seq.length - 1; i++)
		{
			for(let j = i + 1; j < seq.length; j++)
			{
				const cand = seq.slice(0, i).concat(seq.slice(i, j + 1).reverse(), seq.slice(j + 1));
				const c_Val = tour_Cost(cand);
				if(c_Val < best_Total - 0.25)
				{
					for(let k = 0; k < seq.length; k++) { seq[k] = cand[k]; }
					best_Total = c_Val;
					improved = true;
				}
			}
		}
		if(!improved) { break; }
	}
	return seq;
}

function generate_And_Render_Optimal_Route()
{
	const budget_Sel = document.getElementById("opt_Route_Budget_Select");
	const skip_Done_Cb = document.getElementById("opt_Route_Skip_Done_Cb");
	const skip_Raids_Cb = document.getElementById("opt_Route_Skip_Raids_Cb");
	const skip_Rk_Cb = document.getElementById("opt_Route_Skip_Ransack_Cb");
	const flag_Cb = document.getElementById("opt_Route_Flag_First_Cb");
	const budget_Val = budget_Sel ? budget_Sel.value : "60m";
	const route_Opts = {
		budget: budget_Val,
		skip_Done: skip_Done_Cb ? skip_Done_Cb.checked : true,
		skip_Raids: skip_Raids_Cb ? skip_Raids_Cb.checked : true,
		skip_Ransack: skip_Rk_Cb ? skip_Rk_Cb.checked : true,
		flag_First: flag_Cb ? flag_Cb.checked : true
	};
	const is_Cycle = typeof is_Full_Cycle_Budget === "function" && is_Full_Cycle_Budget(budget_Val);
	const res = (is_Cycle && typeof compute_Full_Cycle_Route === "function")
		? compute_Full_Cycle_Route(route_Opts)
		: compute_Optimal_Session_Route(route_Opts);
	if(!res.hub_Passes && typeof build_Hub_Passes_From_Steps === "function")
	{
		res.hub_Passes = build_Hub_Passes_From_Steps(res.steps, res.timeline || null);
	}
	last_Generated_Optimal_Route = res;
	if(typeof active_Hub_Map_Pass_Selections !== "undefined") { active_Hub_Map_Pass_Selections = {}; }

	const sum_El = document.getElementById("opt_Route_Summary");
	const wrap_El = document.getElementById("opt_Route_Wrap");
	const body_El = document.getElementById("opt_Route_Body");
	const act_Btn = document.getElementById("opt_Route_Activate_Btn");
	const map_Btn = document.getElementById("opt_Route_View_Map_Btn");
	if(!body_El) { return; }

	if(res.steps.length === 0)
	{
		if(sum_El) { sum_El.style.display = "flex"; sum_El.innerHTML = "<span>No eligible quests found. Try widening your level/completed/pack filters!</span>"; }
		if(wrap_El) { wrap_El.style.display = "none"; }
		if(act_Btn) { act_Btn.style.display = "none"; }
		if(map_Btn) { map_Btn.style.display = "none"; }
		return;
	}

	const overall_WT = res.total_Time > 0 ? (res.total_Weight / res.total_Time).toFixed(2) : "0.00";
	const transit_Pct = res.total_Time > 0 ? ((res.total_Transit / res.total_Time) * 100).toFixed(1) : "0.0";
	const pass_Cnt = Array.isArray(res.hub_Passes) ? res.hub_Passes.length : res.hubs_Visited;
	if(sum_El)
	{
		sum_El.style.display = "flex";
		if(res.is_Full_Cycle)
		{
			sum_El.innerHTML = "<span><strong>" + escape_HTML_Attribute(res.cycle_Label) + "</strong> (Reached <strong>L" + res.end_Level + "</strong>)</span>"
				+ "<span>Route: <strong>" + res.steps.length + " quests</strong> · <strong>" + pass_Cnt + " hub passes</strong> (" + res.hubs_Visited + " hubs)</span>"
				+ "<span>Services: <strong>" + res.trainer_Count + "</strong> Trainers · <strong>" + res.bank_Count + "</strong> Banks · <strong>" + res.shop_Count + "</strong> Shops · <strong>" + res.buff_Refreshes + "</strong> Airship Buffs"
					+ (res.favor_Pickups_Count ? (" · <strong>" + res.favor_Pickups_Count + "</strong> Favor") : "")
					+ (res.sagas_Claimed_Count ? (" · <strong>" + res.sagas_Claimed_Count + "</strong> Sagas") : "")
				+ "</span>"
				+ "<span>Est. Time: <strong>" + format_Duration_Hours_Minutes(res.total_Time) + "</strong> (" + res.total_Transit + "m transit · " + transit_Pct + "%)</span>"
				+ "<span>Total XP: <strong>" + res.total_XP.toLocaleString() + "</strong> · Favor: <strong>" + (res.final_Total_Favor || res.total_Favor) + "</strong> (CL " + res.final_Coin_Lords_Favor + ")</span>"
				+ "<span>Cycle W/T: <strong>" + overall_WT + "</strong></span>";
		}
		else
		{
			sum_El.innerHTML = "<span>Start: <strong>" + escape_HTML_Attribute(res.start_Label) + "</strong></span>"
				+ "<span>Route: <strong>" + res.steps.length + " quests</strong> across <strong>" + res.hubs_Visited + " hub" + (res.hubs_Visited === 1 ? "" : "s") + "</strong>" + (res.hub_Revisits ? (" (" + res.hub_Revisits + " revisit)") : " (0 revisits)") + "</span>"
				+ "<span>Est. Time: <strong>" + format_Duration_Hours_Minutes(res.total_Time) + "</strong> (" + res.total_Transit + "m transit · " + transit_Pct + "%)</span>"
				+ "<span>Total XP: <strong>" + res.total_XP.toLocaleString() + "</strong></span>"
				+ "<span>Favor: <strong>+" + res.total_Favor + "</strong></span>"
				+ "<span>Cycle W/T (ΣW/ΣT): <strong>" + overall_WT + "</strong></span>";
		}
	}
	if(wrap_El)
	{
		wrap_El.style.display = "block";
		wrap_El.style.maxHeight = res.is_Full_Cycle ? "270px" : "205px";
	}
	if(act_Btn) { act_Btn.style.display = "inline-block"; }
	if(map_Btn) { map_Btn.style.display = "inline-block"; }

	const rows_Src = (res.is_Full_Cycle && Array.isArray(res.timeline)) ? res.timeline : res.steps;
	const svc_Icons = { trainer: "🎓", bank: "🏦", shop: "💰", airship_buff: "⛵", start_prep: "🎒", favor_pickup: "🏆", saga_claim: "📜" };
	body_El.innerHTML = rows_Src.map(st =>
	{
		if(st.type === "service")
		{
			const ico = svc_Icons[st.service_Kind] || "⚙";
			const disp_Hub = typeof format_Travel_Node_Display_Name === "function" ? format_Travel_Node_Display_Name(st.hub) : st.hub;
			const xp_Col = st.xp_Gain > 0 ? ("<strong>+" + Number(st.xp_Gain).toLocaleString() + "</strong>") : "—";
			const wt_Col = st.weight_Gain > 0 ? ("+" + Number(st.weight_Gain).toFixed(1)) : "—";
			return "<tr class = \"opt_Route_Service_Row is_Svc_" + escape_HTML_Attribute(st.service_Kind) + "\">"
				+ "<td><strong>" + ico + "</strong></td>"
				+ "<td><strong>" + escape_HTML_Attribute(st.title) + "</strong> <span class = \"pl_Sub_Hint\">(L" + st.sim_Level + " · Buff " + format_Duration_Hours_Minutes(st.buff_Min_Left) + ")</span></td>"
				+ "<td><strong>" + escape_HTML_Attribute(disp_Hub) + "</strong>" + (st.transit_Min > 0 ? (" <span class = \"pl_Sub_Hint\">(~" + st.transit_Min + "m hop)</span>") : "") + "</td>"
				+ "<td>" + st.step_Time.toFixed(2) + "m</td>"
				+ "<td>" + xp_Col + "</td>"
				+ "<td>" + wt_Col + "</td>"
				+ "<td><span class = \"pl_Sub_Hint\">" + escape_HTML_Attribute(st.detail || "") + "</span></td>"
				+ "</tr>";
		}
		const safe_RID = escape_HTML_Attribute(st.row_ID).replace(/'/g, "\\'");
		const safe_Name = escape_HTML_Attribute(st.row.adventure_Name).replace(/'/g, "\\'");
		const hop_Cls = st.transit.loads === 0 ? "is_L0" : (st.transit.loads === 1 ? "is_L1" : (st.transit.loads === 2 ? "is_L2" : ""));
		const hop_Txt = st.transit.loads === 0
			? "0L · Same Hub"
			: (st.transit.loads + "L · ~" + Number(st.transit.minutes.toFixed(2)) + "m (" + st.transit.via + ")");
		const lvl_Extra = res.is_Full_Cycle
			? (" · Run @ L" + st.sim_Level + " · Bag " + st.inv_Used + "/" + st.inv_Free)
			: "";
		const xp_Val = res.is_Full_Cycle ? st.sim_XP : Math.round(st.row.total_Experience || 0);
		return "<tr>"
			+ "<td><strong>#" + st.step_Num + "</strong></td>"
			+ "<td><button type = \"button\" class = \"gr_Quest_Jump_Btn\" onclick = \"close_Planners_Modal(); scroll_To_And_Highlight_Quest_Row('" + safe_RID + "', '" + safe_Name + "')\">" + escape_HTML_Attribute(st.row.adventure_Name) + "</button> <span class = \"pl_Sub_Hint\">(" + escape_HTML_Attribute(st.row.adventure_Tier[0]) + " L" + st.row.level + " · " + escape_HTML_Attribute(st.difficulty) + lvl_Extra + ")</span></td>"
			+ "<td><strong>" + escape_HTML_Attribute(st.hub) + "</strong> <span class = \"prox_Loads_Tag " + hop_Cls + "\" title = \"" + escape_HTML_Attribute(st.transit.route) + "\">" + escape_HTML_Attribute(hop_Txt) + "</span></td>"
			+ "<td>" + st.step_Time.toFixed(1) + "m</td>"
			+ "<td>" + Number(xp_Val || 0).toLocaleString() + "</td>"
			+ "<td><strong>" + st.eff_WT.toFixed(2) + "</strong></td>"
			+ "<td><span class = \"pl_Sub_Hint\">" + escape_HTML_Attribute(st.why) + "</span></td>"
			+ "</tr>";
	}).join("");
}

function open_Optimal_Route_On_World_Atlas()
{
	if(!last_Generated_Optimal_Route || !Array.isArray(last_Generated_Optimal_Route.steps) || last_Generated_Optimal_Route.steps.length === 0)
	{
		return;
	}
	const w_Route_Sel = document.getElementById("hm_World_Route_Select");
	if(w_Route_Sel) { w_Route_Sel.value = "optimal"; }
	const h_Route_Sel = document.getElementById("hm_Route_Source_Select");
	if(h_Route_Sel) { h_Route_Sel.value = "optimal"; }
	active_Hub_Map_View_Layer = "world";
	switch_Planners_Tab("hub_map");
}

function activate_Optimal_Route_As_Guide()
{
	if(!last_Generated_Optimal_Route || !Array.isArray(last_Generated_Optimal_Route.steps) || last_Generated_Optimal_Route.steps.length === 0)
	{
		return;
	}
	if(typeof saved_Quest_Guides === "undefined" || typeof select_Active_Quest_Guide !== "function")
	{
		return;
	}
	const res = last_Generated_Optimal_Route;
	const guide_ID = res.is_Full_Cycle ? ("suggested_full_cycle_" + res.budget_Str) : "suggested_optimal_session";
	const eff_Lvl = Math.round(typeof get_Effective_Level === "function" ? get_Effective_Level() : 1);
	const g_Name = res.is_Full_Cycle
		? (res.cycle_Label + " (" + res.steps.length + " quests · " + (Array.isArray(res.hub_Passes) ? res.hub_Passes.length : res.hubs_Visited) + " passes)")
		: ("Suggested Route (" + res.steps.length + " quests · " + res.budget_Str + " from " + res.start_Label.replace(/\s*\(.*\)$/, "") + ")");
	const g_Obj = {
		id: guide_ID,
		name: g_Name,
		author: res.is_Full_Cycle ? "Full-Cycle Reincarnation Router" : "Optimal Route Optimizer",
		description: "Generated from " + res.start_Label + " (" + res.hubs_Visited + " hubs, " + format_Duration_Hours_Minutes(res.total_Time) + ", " + res.total_XP.toLocaleString() + " XP" + (res.is_Full_Cycle ? (", " + res.trainer_Count + " Trainers, " + res.bank_Count + " Banks, " + res.shop_Count + " Shops, " + res.buff_Refreshes + " Airship Buffs") : "") + ").",
		life_Type: (typeof get_Full_Cycle_Settings === "function" ? get_Full_Cycle_Settings().life_Type : 3),
		start_Level: res.is_Full_Cycle ? res.start_Level : eff_Lvl,
		target_Level: res.is_Full_Cycle ? res.target_Level : Math.min(36, eff_Lvl + 2),
		created_At: Date.now(),
		steps: res.steps.map(st => ({
			row_ID: st.row_ID,
			difficulty: st.difficulty,
			note: (st.sim_Level ? ("@ L" + st.sim_Level + " · ") : "") + (st.transit && st.transit.loads > 0 ? (st.transit.route + " · ") : "") + st.why
		}))
	};
	const existing_Idx = saved_Quest_Guides.findIndex(g => g.id === guide_ID);
	if(existing_Idx >= 0) { saved_Quest_Guides[existing_Idx] = g_Obj; }
	else { saved_Quest_Guides.unshift(g_Obj); }
	guide_Step_Done_Map[guide_ID] = g_Obj.steps.map(() => false);
	select_Active_Quest_Guide(guide_ID, true);
	if(typeof toggle_Guide_Route_Drawer === "function") { toggle_Guide_Route_Drawer(true); }
	close_Planners_Modal();
	show_Toast_Message("Activated Optimal Route (" + g_Obj.steps.length + " quests) as your active Quest Guide!");
	mark_State_Dirty();
}

/* ---------- Interactive Hub Maps Viewer (2-Layer World Atlas <-> Street-Level Hub Maps) ---------- */
let active_Hub_Map_View_Layer = "hub"; // "world" | "hub" — defaults to calibrated Marketplace street view (1-click World Atlas right beside it)
let active_Hub_Map_Key = "Marketplace";
let active_Hub_Map_Custom_Start_Pt = null; // Optional { label, u, v, disp_U, disp_V, is_Quest, auto_Mode, source_Quest, tp_Portal }
let hub_Map_Live_Inside_Quest = null;      // Live DDO Audit quest currently inside: { hub, name, u, v, disp_U, disp_V }
let hub_Map_Last_Route_Exit_Hints = new Map(); // questNameLC -> { used_TP, tp_Landing, next_Name }
let active_Hub_Map_Selected_Quest = "";
let active_World_Atlas_Selected_Hub = "";
let hub_Map_Last_Rendered_Entries = [];
let world_Atlas_Last_Stats_Map = new Map();
let hub_Map_Zoom_State = { scale: 1, tx: 0, ty: 0, dragging: false, moved: false, start_X: 0, start_Y: 0, orig_TX: 0, orig_TY: 0, listeners_Bound: false };
let world_Atlas_Zoom_State = { scale: 1, tx: 0, ty: 0, dragging: false, moved: false, start_X: 0, start_Y: 0, orig_TX: 0, orig_TY: 0, listeners_Bound: false };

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
		const factor = ev.deltaY < 0 ? 1.18 : (1 / 1.18);
		const rect = vp.getBoundingClientRect();
		adjust_World_Atlas_Zoom(factor, ev.clientX - rect.left, ev.clientY - rect.top);
	}, { passive: false });

	vp.addEventListener("mousedown", function(ev)
	{
		if(ev.button !== 0) { return; }
		if(ev.target && ev.target.closest && ev.target.closest(".hm_Zoom_Controls")) { return; }
		world_Atlas_Zoom_State.dragging = true;
		world_Atlas_Zoom_State.moved = false;
		world_Atlas_Zoom_State.start_X = ev.clientX;
		world_Atlas_Zoom_State.start_Y = ev.clientY;
		world_Atlas_Zoom_State.orig_TX = world_Atlas_Zoom_State.tx;
		world_Atlas_Zoom_State.orig_TY = world_Atlas_Zoom_State.ty;
		vp.classList.add("is_Panning");
	});

	window.addEventListener("mousemove", function(ev)
	{
		if(!world_Atlas_Zoom_State.dragging) { return; }
		const dx = ev.clientX - world_Atlas_Zoom_State.start_X;
		const dy = ev.clientY - world_Atlas_Zoom_State.start_Y;
		if(Math.hypot(dx, dy) > 4) { world_Atlas_Zoom_State.moved = true; }
		if(world_Atlas_Zoom_State.scale <= 1.001) { return; }
		world_Atlas_Zoom_State.tx = world_Atlas_Zoom_State.orig_TX + dx;
		world_Atlas_Zoom_State.ty = world_Atlas_Zoom_State.orig_TY + dy;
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
	const vp = document.getElementById("hm_World_Viewport");
	const stage = document.getElementById("hm_World_Zoom_Stage");
	const btn = document.getElementById("hm_World_Zoom_Reset_Btn");
	if(!vp || !stage) { return; }
	const s = Math.max(1, Math.min(3.2, world_Atlas_Zoom_State.scale));
	world_Atlas_Zoom_State.scale = s;
	if(s <= 1.001)
	{
		world_Atlas_Zoom_State.tx = 0;
		world_Atlas_Zoom_State.ty = 0;
	}
	else
	{
		const vw = vp.clientWidth || 880;
		const vh = vp.clientHeight || 540;
		world_Atlas_Zoom_State.tx = Math.min(0, Math.max(vw - (vw * s), world_Atlas_Zoom_State.tx));
		world_Atlas_Zoom_State.ty = Math.min(0, Math.max(vh - (vh * s), world_Atlas_Zoom_State.ty));
	}
	stage.style.transform = "translate(" + world_Atlas_Zoom_State.tx.toFixed(1) + "px, " + world_Atlas_Zoom_State.ty.toFixed(1) + "px) scale(" + s.toFixed(3) + ")";
	if(btn) { btn.textContent = Math.round(s * 100) + "%"; }
}

function adjust_World_Atlas_Zoom(factor, pivot_X = null, pivot_Y = null)
{
	const vp = document.getElementById("hm_World_Viewport");
	if(!vp) { return; }
	const old_S = world_Atlas_Zoom_State.scale;
	const new_S = Math.max(1, Math.min(3.2, old_S * factor));
	if(Math.abs(new_S - old_S) < 1e-4) { return; }
	const px = (pivot_X !== null) ? pivot_X : (vp.clientWidth / 2);
	const py = (pivot_Y !== null) ? pivot_Y : (vp.clientHeight / 2);
	const ratio = new_S / old_S;
	world_Atlas_Zoom_State.tx = px - (px - world_Atlas_Zoom_State.tx) * ratio;
	world_Atlas_Zoom_State.ty = py - (py - world_Atlas_Zoom_State.ty) * ratio;
	world_Atlas_Zoom_State.scale = new_S;
	apply_World_Atlas_Zoom_Transform();
}

function reset_World_Atlas_Zoom_Pan()
{
	world_Atlas_Zoom_State.scale = 1;
	world_Atlas_Zoom_State.tx = 0;
	world_Atlas_Zoom_State.ty = 0;
	apply_World_Atlas_Zoom_Transform();
}

function init_Hub_Map_Zoom_Pan_Listeners()
{
	if(hub_Map_Zoom_State.listeners_Bound) { return; }
	const vp = document.getElementById("hm_Map_Viewport");
	if(!vp) { return; }
	hub_Map_Zoom_State.listeners_Bound = true;

	vp.addEventListener("wheel", function(ev)
	{
		if(active_Hub_Map_View_Layer !== "hub") { return; }
		ev.preventDefault();
		const factor = ev.deltaY < 0 ? 1.18 : (1 / 1.18);
		const rect = vp.getBoundingClientRect();
		const mx = ev.clientX - rect.left;
		const my = ev.clientY - rect.top;
		adjust_Hub_Map_Zoom(factor, mx, my);
	}, { passive: false });

	vp.addEventListener("mousedown", function(ev)
	{
		if(ev.button !== 0) { return; }
		if(ev.target && ev.target.closest && (ev.target.closest(".hm_Zoom_Controls") || ev.target.closest(".hm_Floating_Back_Btn"))) { return; }
		if(hub_Map_Terrain_Edit_Mode && !ev.shiftKey)
		{
			ev.preventDefault();
			hub_Map_Terrain_Painting = true;
			paint_Hub_Map_Terrain_At_Event(ev);
			return;
		}
		hub_Map_Zoom_State.dragging = true;
		hub_Map_Zoom_State.moved = false;
		hub_Map_Zoom_State.start_X = ev.clientX;
		hub_Map_Zoom_State.start_Y = ev.clientY;
		hub_Map_Zoom_State.orig_TX = hub_Map_Zoom_State.tx;
		hub_Map_Zoom_State.orig_TY = hub_Map_Zoom_State.ty;
		vp.classList.add("is_Panning");
	});

	window.addEventListener("mousemove", function(ev)
	{
		if(hub_Map_Terrain_Painting)
		{
			paint_Hub_Map_Terrain_At_Event(ev);
			return;
		}
		if(!hub_Map_Zoom_State.dragging) { return; }
		const dx = ev.clientX - hub_Map_Zoom_State.start_X;
		const dy = ev.clientY - hub_Map_Zoom_State.start_Y;
		if(Math.hypot(dx, dy) > 4) { hub_Map_Zoom_State.moved = true; }
		if(hub_Map_Zoom_State.scale <= 1.001) { return; }
		hub_Map_Zoom_State.tx = hub_Map_Zoom_State.orig_TX + dx;
		hub_Map_Zoom_State.ty = hub_Map_Zoom_State.orig_TY + dy;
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
		if(hub_Map_Terrain_Painting)
		{
			hub_Map_Terrain_Painting = false;
		}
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
	const vp = document.getElementById("hm_Map_Viewport");
	const stage = document.getElementById("hm_Zoom_Stage");
	const btn = document.getElementById("hm_Zoom_Reset_Btn");
	if(!vp || !stage) { return; }
	const s = Math.max(1, Math.min(3.8, hub_Map_Zoom_State.scale));
	hub_Map_Zoom_State.scale = s;
	if(s <= 1.001)
	{
		hub_Map_Zoom_State.tx = 0;
		hub_Map_Zoom_State.ty = 0;
	}
	else
	{
		const vw = vp.clientWidth || 810;
		const vh = vp.clientHeight || 695;
		const min_TX = vw - (vw * s);
		const min_TY = vh - (vh * s);
		hub_Map_Zoom_State.tx = Math.min(0, Math.max(min_TX, hub_Map_Zoom_State.tx));
		hub_Map_Zoom_State.ty = Math.min(0, Math.max(min_TY, hub_Map_Zoom_State.ty));
	}
	stage.style.transform = "translate(" + hub_Map_Zoom_State.tx.toFixed(1) + "px, " + hub_Map_Zoom_State.ty.toFixed(1) + "px) scale(" + s.toFixed(3) + ")";
	if(btn) { btn.textContent = Math.round(s * 100) + "%"; }
}

function adjust_Hub_Map_Zoom(factor, pivot_X = null, pivot_Y = null)
{
	const vp = document.getElementById("hm_Map_Viewport");
	if(!vp) { return; }
	const old_S = hub_Map_Zoom_State.scale;
	const new_S = Math.max(1, Math.min(3.8, old_S * factor));
	if(Math.abs(new_S - old_S) < 1e-4) { return; }
	const px = (pivot_X !== null) ? pivot_X : (vp.clientWidth / 2);
	const py = (pivot_Y !== null) ? pivot_Y : (vp.clientHeight / 2);
	const ratio = new_S / old_S;
	hub_Map_Zoom_State.tx = px - (px - hub_Map_Zoom_State.tx) * ratio;
	hub_Map_Zoom_State.ty = py - (py - hub_Map_Zoom_State.ty) * ratio;
	hub_Map_Zoom_State.scale = new_S;
	apply_Hub_Map_Zoom_Transform();
}

function reset_Hub_Map_Zoom_Pan()
{
	hub_Map_Zoom_State.scale = 1;
	hub_Map_Zoom_State.tx = 0;
	hub_Map_Zoom_State.ty = 0;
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
let hub_Map_Terrain_Edit_Mode = false;
let hub_Map_Terrain_Brush = "o";
let hub_Map_Terrain_Painting = false;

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
	btn.textContent = inline_Hub_Map_Expanded ? "🗺️ Hide Interactive Map" : "🗺️ Show Interactive Map";
	btn.classList.toggle("vm_Quick_Btn_Active", inline_Hub_Map_Expanded);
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
	if(btn) { btn.textContent = inline_Hub_Map_Tall ? "↕ Compact View" : "↕ Tall View"; }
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

function toggle_Hub_Map_Terrain_Edit_Mode(force_State)
{
	hub_Map_Terrain_Edit_Mode = (typeof force_State === "boolean") ? force_State : !hub_Map_Terrain_Edit_Mode;
	const bar = document.getElementById("hm_Edit_Terrain_Bar");
	const btn = document.getElementById("hm_Edit_Terrain_Btn");
	const vp = document.getElementById("hm_Map_Viewport");
	if(bar) { bar.style.display = hub_Map_Terrain_Edit_Mode ? "flex" : "none"; }
	if(btn) { btn.classList.toggle("vm_Quick_Btn_Active", hub_Map_Terrain_Edit_Mode); }
	if(vp) { vp.classList.toggle("is_Terrain_Editing", hub_Map_Terrain_Edit_Mode); }
	if(hub_Map_Terrain_Edit_Mode)
	{
		const cb = document.getElementById("hm_Show_Terrain_Cb");
		if(cb) { cb.checked = true; }
		if(active_Hub_Map_View_Layer !== "hub") { active_Hub_Map_View_Layer = "hub"; }
	}
	render_Hub_Map_Tab();
}

function set_Hub_Map_Terrain_Brush(brush_Char)
{
	hub_Map_Terrain_Brush = String(brush_Char || "o");
	const btns = document.querySelectorAll("#hm_Edit_Terrain_Bar .hm_Brush_Btn");
	for(let i = 0; i < btns.length; i++)
	{
		btns[i].classList.toggle("is_Active", btns[i].getAttribute("data-brush") === hub_Map_Terrain_Brush);
	}
}

function paint_Hub_Map_Terrain_At_Event(ev)
{
	if(!hub_Map_Terrain_Edit_Mode || active_Hub_Map_View_Layer !== "hub") { return; }
	const svg = document.getElementById("hm_Overlay_SVG");
	if(!svg || typeof paint_Hub_NavGrid_Cell !== "function") { return; }
	const hub = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[active_Hub_Map_Key] : null;
	if(!hub || !hub.navGrid) { return; }
	let u = 0, v = 0;
	const ctm = svg.getScreenCTM ? svg.getScreenCTM() : null;
	if(ctm && typeof svg.createSVGPoint === "function")
	{
		const pt = svg.createSVGPoint();
		pt.x = ev.clientX;
		pt.y = ev.clientY;
		const local = pt.matrixTransform(ctm.inverse());
		u = local.x;
		v = local.y;
	}
	else
	{
		const rect = svg.getBoundingClientRect();
		if(rect.width <= 0 || rect.height <= 0) { return; }
		u = ((ev.clientX - rect.left) / rect.width) * hub.width;
		v = ((ev.clientY - rect.top) / rect.height) * hub.height;
	}
	if(paint_Hub_NavGrid_Cell(active_Hub_Map_Key, u, v, hub_Map_Terrain_Brush))
	{
		render_Hub_Map_Tab();
	}
}

function copy_Active_Hub_NavGrid_JSON()
{
	const hub = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[active_Hub_Map_Key] : null;
	if(!hub || !hub.navGrid)
	{
		show_Toast_Message("No NavGrid loaded for this hub yet.");
		return;
	}
	const txt = JSON.stringify({ hub: active_Hub_Map_Key, cellSize: hub.navGrid.cellSize, cols: hub.navGrid.cols, rows: hub.navGrid.rows, grid: hub.navGrid.grid }, null, 2);
	if(navigator.clipboard && navigator.clipboard.writeText)
	{
		navigator.clipboard.writeText(txt).then(() => show_Toast_Message("Copied " + active_Hub_Map_Key + " NavGrid JSON to clipboard!"));
	}
	else
	{
		show_Toast_Message("NavGrid JSON logged to console.");
		console.log(txt);
	}
}

function reset_Active_Hub_NavGrid()
{
	if(typeof reset_Hub_NavGrid_To_Default === "function" && reset_Hub_NavGrid_To_Default(active_Hub_Map_Key))
	{
		render_Hub_Map_Tab();
		show_Toast_Message("Reset " + active_Hub_Map_Key + " NavGrid to default.");
	}
	else
	{
		show_Toast_Message("NavGrid is already at default.");
	}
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
	active_Hub_Map_View_Layer = (layer === "hub") ? "hub" : "world";
	render_Hub_Map_Tab();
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
				return { hub: hub_Key, name: q.name, u: q.u, v: q.v, z: q.z, disp_U: dq.u, disp_V: dq.v };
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
	hub_Sel.innerHTML = keys.map(k =>
	{
		const h = DDO_HUB_MAP_DATA[k];
		const lfm_N = lfm_Counts.get(k) || 0;
		const lfm_Txt = lfm_N > 0 ? (" · 🟣 " + lfm_N + " LFM" + (lfm_N === 1 ? "" : "s")) : "";
		return "<option value = \"" + escape_HTML_Attribute(k) + "\">" + escape_HTML_Attribute(h.label + " (" + (h.quests ? h.quests.length : 0) + " quests" + lfm_Txt + ")") + "</option>";
	}).join("");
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

function resolve_Best_Table_Row_For_Hub_Quest(quest_Name)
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
	if(matches.length === 0) { return null; }
	if(matches.length === 1) { return matches[0]; }
	// Prefer currently visible tier, then closest to character effective level, then highest W/T
	const eff_Lvl = typeof get_Effective_Level === "function" ? get_Effective_Level() : 1;
	matches.sort((a, b) =>
	{
		if(a.visible !== b.visible) { return a.visible ? -1 : 1; }
		const da = Math.abs(Number(a.row.level || 0) - eff_Lvl);
		const db = Math.abs(Number(b.row.level || 0) - eff_Lvl);
		if(da !== db) { return da - db; }
		return Number(b.row.total_Weight_Over_Time || 0) - Number(a.row.total_Weight_Over_Time || 0);
	});
	return matches[0];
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
		const match = resolve_Best_Table_Row_For_Hub_Quest(q.name);
		if(!match) { continue; }
		const r = match.row;
		const r_ID = get_Row_ID(r);
		const tags = Array.isArray(r.quest_Tags) ? r.quest_Tags : [];
		const is_Extreme = tags.some(t => /extreme challenge/i.test(t));
		const is_Often_Skipped = tags.some(t => /often skipped/i.test(t));
		const ransack_Info = typeof get_Quest_Ransack_Info === "function" ? get_Quest_Ransack_Info(r) : { count: 0 };
		const is_Ransacked = Number(ransack_Info.count || 0) >= 7;
		const raid_Lock = typeof get_Raid_Lockout_Info === "function" ? get_Raid_Lockout_Info(r) : null;
		const is_Raid_Locked = Boolean(raid_Lock && raid_Lock.locked);
		const wl_Items = [];
		if(Array.isArray(r.available_Items))
		{
			for(let k = 0; k < r.available_Items.length; k++)
			{
				const it = r.available_Items[k];
				const key = typeof get_Item_Key === "function" ? get_Item_Key(it) : "";
				if(key && wl_Set.has(key))
				{
					const reg = ITEMS_BY_ID.get(key);
					if(!reg || !reg.obtained) { wl_Items.push(it.name); }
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
			disp_U: dp.u,
			disp_V: dp.v,
			kind: q.kind || "door",
			row_Index: match.idx,
			row_ID: r_ID,
			row: r,
			visible: match.visible,
			completed: Boolean(r.completed),
			skip_This_Life: r.skip_This_Life === true,
			wt: Number(r.total_Weight_Over_Time || 0),
			xp: Number(r.total_Experience || 0),
			time: Number(r.total_Time || 0),
			favor: Number(r.available_Favor || 0),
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
			route_Step: 0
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

function build_Hub_Map_Sweep_Sequence(hub_Name, entries, start_Pt, route_Mode, mob_Cfg = null, mid_TP_Options = [])
{
	if(route_Mode === "none" || !entries || entries.length === 0) { return { label: "None", steps: [], pass_Info: null, selected_Pass: null }; }
	const by_Row_ID = new Map(entries.map(e => [e.row_ID, e]));
	const by_Name = new Map(entries.map(e => [e.name.toLowerCase(), e]));

	const try_Unified_Passes = (src_Mode) =>
	{
		if(typeof get_Selected_Hub_Pass_Info !== "function") { return null; }
		const p_Info = get_Selected_Hub_Pass_Info(hub_Name, src_Mode);
		if(!p_Info || !p_Info.hub_Passes || p_Info.hub_Passes.length === 0) { return null; }
		const target_Passes = p_Info.selected_Mode === "all" ? p_Info.hub_Passes : (p_Info.selected_Pass ? [p_Info.selected_Pass] : []);
		const seq = [];
		const seen = new Set();
		const allow_Done = Boolean(p_Info.selected_Pass && p_Info.selected_Pass.all_Done);
		for(let p = 0; p < target_Passes.length; p++)
		{
			const qs = target_Passes[p].quests || [];
			for(let i = 0; i < qs.length; i++)
			{
				const st = qs[i];
				const e = by_Row_ID.get(st.row_ID) || by_Name.get(String(st.row && st.row.adventure_Name || "").toLowerCase());
				if(e && !e.skip_This_Life && (!e.completed || allow_Done) && !seen.has(e.name))
				{
					seen.add(e.name);
					seq.push(e);
				}
			}
		}
		if(seq.length === 0) { return null; }
		const base_Lbl = p_Info.unified ? p_Info.unified.label : "Route";
		const pass_Lbl = p_Info.selected_Mode === "all"
			? (base_Lbl + " (All " + p_Info.hub_Passes.length + " Passes)")
			: (base_Lbl + " · Pass #" + p_Info.selected_Pass.pass_Num + " (L" + p_Info.selected_Pass.level_Start + (p_Info.selected_Pass.level_End > p_Info.selected_Pass.level_Start ? ("–" + p_Info.selected_Pass.level_End) : "") + ")");
		return { label: pass_Lbl, steps: seq, pass_Info: p_Info, selected_Pass: p_Info.selected_Pass };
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
				seq.push(e);
			}
		}
		return seq.length > 0 ? { label: "Guide: " + g.name, steps: seq, pass_Info: null, selected_Pass: null } : null;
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
				seq.push(e);
			}
		}
		return seq.length > 0 ? { label: "Suggested Optimal Route", steps: seq, pass_Info: null, selected_Pass: null } : null;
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
		if(pool.length === 0) { return { label: "No incomplete quests", steps: [] }; }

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
		return { label: "Optimal Full-Hub Sweep (" + seq.length + " qualifying quests)", steps: seq };
	};

	if(route_Mode === "guide") { return try_Guide() || { label: "No remaining steps in active guide for this hub", steps: [] }; }
	if(route_Mode === "optimal") { return try_Optimal() || { label: "Generate an Optimal Route first (Proximity tab)", steps: [] }; }
	if(route_Mode === "wt_sweep") { return build_WT_Sweep(); }
	return try_Guide() || try_Optimal() || build_WT_Sweep();
}

function render_Hub_Map_Tab()
{
	if(typeof DDO_HUB_MAP_DATA === "undefined") { return; }
	populate_Hub_Map_Dropdowns();

	const btn_W = document.getElementById("hm_Mode_Btn_world");
	const btn_H = document.getElementById("hm_Mode_Btn_hub");
	const w_Ctrl = document.getElementById("hm_World_Inline_Controls");
	const h_Ctrl = document.getElementById("hm_Hub_Controls");
	const w_VP = document.getElementById("hm_World_Viewport");
	const h_VP = document.getElementById("hm_Map_Viewport");
	const is_World = active_Hub_Map_View_Layer === "world";
	if(btn_W) { btn_W.classList.toggle("primary_Action_Btn", is_World); }
	if(btn_H) { btn_H.classList.toggle("primary_Action_Btn", !is_World); }
	if(w_Ctrl) { w_Ctrl.style.display = is_World ? "inline-flex" : "none"; }
	if(h_Ctrl) { h_Ctrl.style.display = is_World ? "none" : "block"; }
	if(w_VP) { w_VP.style.display = is_World ? "block" : "none"; }
	if(h_VP) { h_VP.style.display = is_World ? "none" : "block"; }

	if(is_World)
	{
		const strip = document.getElementById("hm_Route_Order_Strip");
		if(strip) { strip.style.display = "none"; }
		render_World_Atlas_View();
		return;
	}
	init_Hub_Map_Zoom_Pan_Listeners();
	apply_Hub_Map_Zoom_Transform();

	const hub = DDO_HUB_MAP_DATA[active_Hub_Map_Key];
	if(!hub) { return; }

	const img_El = document.getElementById("hm_Base_Image");
	const svg_El = document.getElementById("hm_Overlay_SVG");
	const sum_El = document.getElementById("hm_Summary_Bar");
	const leg_El = document.getElementById("hm_Legend_Strip");
	if(!img_El || !svg_El) { return; }

	if(img_El.getAttribute("src") !== hub.image)
	{
		img_El.src = hub.image;
	}
	if(leg_El)
	{
		leg_El.innerHTML = "<span><span class = \"hm_Dot hm_Dot_Rec\"></span> Top W/T / ★ Wishlist</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Std\"></span> Standard</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Skip\">✕</span> Better to Skip</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Warn\">!</span> Extreme Challenge</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Done\">✓</span> Completed</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_HubStar\">✦</span> Hub Gate</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_WildX\">✕</span> Wilderness</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_TP\">◎</span> Teleport Spawn</span>"
			+ "<span class = \"hm_Attribution_Text\">Scroll to zoom · Drag to pan · " + escape_HTML_Attribute(hub.attribution || "") + "</span>";
	}

	const hide_Done = Boolean((document.getElementById("hm_Hide_Done_Cb") || {}).checked);
	const hide_Skip_Life = (document.getElementById("hm_Hide_Skip_Life_Cb") || {}).checked !== false;
	const vis_Only = Boolean((document.getElementById("hm_Visible_Only_Cb") || {}).checked);
	const show_Portals = Boolean((document.getElementById("hm_Show_Portals_Cb") || {}).checked);
	const show_POIs = Boolean((document.getElementById("hm_Show_POIs_Cb") || {}).checked);
	const show_Route = Boolean((document.getElementById("hm_Show_Route_Cb") || {}).checked);
	const allow_Mid_TP = Boolean((document.getElementById("hm_Mid_Hub_TP_Cb") || {}).checked);
	const show_Labels = Boolean((document.getElementById("hm_Show_Labels_Cb") || {}).checked);
	const show_Terrain = Boolean((document.getElementById("hm_Show_Terrain_Cb") || {}).checked) || hub_Map_Terrain_Edit_Mode;
	const route_Mode = (document.getElementById("hm_Route_Source_Select") || {}).value || "auto";
	const arr_Key = (document.getElementById("hm_Arrival_Select") || {}).value || hub.default_Arrival || "__Teleport__";

	const arr_Portal = get_Hub_Map_Portal_UV(active_Hub_Map_Key, arr_Key);
	const arr_Disp = arr_Portal && typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(arr_Portal) : arr_Portal;
	const live_Inside_Here = (hub_Map_Live_Inside_Quest && hub_Map_Live_Inside_Quest.hub === active_Hub_Map_Key) ? hub_Map_Live_Inside_Quest : null;
	const start_Pt = active_Hub_Map_Custom_Start_Pt
		|| (live_Inside_Here ? { label: live_Inside_Here.name, name: live_Inside_Here.name, u: live_Inside_Here.u, v: live_Inside_Here.v, z: live_Inside_Here.z, disp_U: live_Inside_Here.disp_U, disp_V: live_Inside_Here.disp_V, is_Quest: true, is_Live_Inside: true } : null)
		|| (arr_Portal ? { label: arr_Portal.label, u: arr_Portal.u, v: arr_Portal.v, z: arr_Portal.z, disp_U: arr_Disp.u, disp_V: arr_Disp.v, is_Quest: false } : null);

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
	const route_Info = show_Route ? build_Hub_Map_Sweep_Sequence(active_Hub_Map_Key, route_Candidate_Entries, start_Pt, route_Mode, mob_Cfg, mid_TP_Options) : { label: "Hidden", steps: [], pass_Info: null, selected_Pass: null };
	for(let i = 0; i < route_Info.steps.length; i++)
	{
		route_Info.steps[i].route_Step = i + 1;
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
				const tag_Txt = hp.all_Done ? " ✓" : (is_Up ? " • Next" : "");
				const exit_Tip = hp.exit_Next_Hub ? (" → Exit to " + hp.exit_Next_Hub + " via " + (hp.exit_Method || "Transit")) : " (Final hub)";
				return "<button type = \"button\" class = \"hm_Pass_Pill" + (is_Act ? " is_Active" : "") + (hp.all_Done ? " is_Done" : "") + "\" onclick = \"select_Hub_Map_Pass('" + safe_H + "', " + hp.pass_Index + ")\" title = \"Route Pass #" + hp.pass_Num + " (" + hp.quests.length + " quests, " + lvl_Span + ")" + escape_HTML_Attribute(exit_Tip) + "\">Pass " + (k + 1) + " (" + lvl_Span + " · " + hp.quests.length + "q" + tag_Txt + ")</button>";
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
		if(hide_Done && e.completed && e.route_Step === 0) { return false; }
		if(hide_Skip_Life && e.skip_This_Life) { return false; }
		if(vis_Only && !e.visible && e.route_Step === 0) { return false; }
		return true;
	});

	// Build SVG contents in exact map viewBox coordinate space
	svg_El.setAttribute("viewBox", "0 0 " + hub.width + " " + hub.height);
	let svg_Parts = [];
	svg_Parts.push("<defs>"
		+ "<marker id = \"hm_Arrow\" viewBox = \"0 0 10 10\" refX = \"8\" refY = \"5\" markerWidth = \"5.5\" markerHeight = \"5.5\" orient = \"auto-start-reverse\">"
		+ "<path d = \"M 0 1 L 10 5 L 0 9 z\" fill = \"#38bdf8\"/>"
		+ "</marker>"
		+ "<marker id = \"hm_TP_Arrow\" viewBox = \"0 0 10 10\" refX = \"8\" refY = \"5\" markerWidth = \"5.5\" markerHeight = \"5.5\" orient = \"auto-start-reverse\">"
		+ "<path d = \"M 0 1 L 10 5 L 0 9 z\" fill = \"#c084fc\"/>"
		+ "</marker>"
		+ "<marker id = \"hm_Exit_Arrow\" viewBox = \"0 0 10 10\" refX = \"8\" refY = \"5\" markerWidth = \"6\" markerHeight = \"6\" orient = \"auto-start-reverse\">"
		+ "<path d = \"M 0 1 L 10 5 L 0 9 z\" fill = \"#f59e0b\"/>"
		+ "</marker>"
		+ "</defs>");

	// -1. Multi-Z Weighted Terrain Navigation Grid overlay (drawn beneath POIs, routes & pins)
	if(show_Terrain && typeof render_Hub_NavGrid_Overlay_SVG === "function")
	{
		const ng_SVG = render_Hub_NavGrid_Overlay_SVG(active_Hub_Map_Key, hub_Map_Terrain_Edit_Mode);
		if(ng_SVG) { svg_Parts.push(ng_SVG); }
	}

	// 0. Service / NPC Hover Hotspots (drawn beneath routes & quest pins so they never obstruct clicking quests!)
	if(show_POIs && Array.isArray(hub.pois))
	{
		for(let i = 0; i < hub.pois.length; i++)
		{
			const poi = hub.pois[i];
			svg_Parts.push("<g class = \"hm_POI_Hotspot\" onmouseenter = \"show_Hub_Map_POI_Tooltip(event, " + i + ")\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()\">"
				+ "<circle class = \"hm_POI_Circle\" cx = \"" + poi.u.toFixed(1) + "\" cy = \"" + poi.v.toFixed(1) + "\" r = \"" + Number(poi.r || 12).toFixed(1) + "\"/>"
				+ (show_Labels ? ("<text class = \"hm_POI_Label\" x = \"" + poi.u.toFixed(1) + "\" y = \"" + (poi.v + Number(poi.r || 12) + 9).toFixed(1) + "\">" + escape_HTML_Attribute(poi.name) + "</text>") : "")
				+ "</g>");
		}
	}

	// 1. Obstacle-aware uncrossed route polylines + predictive mid-hub teleport arcs
	let total_Route_M = 0;
	let total_Route_Sec = 0;
	let mid_TP_Count = 0;
	let best_Near_Miss_TP = null;
	const leg_Summary_Parts = [];
	hub_Map_Last_Route_Exit_Hints = new Map();
	if(show_Route && route_Info.steps.length > 0 && start_Pt)
	{
		let cur_Pt = start_Pt;
		let cur_From_Quest = Boolean(start_Pt && start_Pt.is_Quest);
		for(let i = 0; i < route_Info.steps.length; i++)
		{
			const st = route_Info.steps[i];
			const leg = (typeof compute_Hub_Optimal_Leg === "function")
				? compute_Hub_Optimal_Leg(active_Hub_Map_Key, cur_Pt, st, mob_Cfg, mid_TP_Options, cur_From_Quest)
				: Object.assign({ used_TP: false, saved_Sec: 0, seconds: 0 }, compute_Hub_Obstacle_Route(active_Hub_Map_Key, cur_Pt, st));
			total_Route_M += leg.meters;
			total_Route_Sec += Number(leg.seconds || 0);
			const idx_In_All = all_Entries.indexOf(st);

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
				const b = { u: (leg.tp_Landing.disp_U !== undefined ? leg.tp_Landing.disp_U : leg.tp_Landing.u), v: (leg.tp_Landing.disp_V !== undefined ? leg.tp_Landing.disp_V : leg.tp_Landing.v) };
				const mx = (a.u + b.u) / 2;
				const my = (a.v + b.v) / 2;
				const dx = b.u - a.u;
				const dy = b.v - a.v;
				const len = Math.max(1, Math.hypot(dx, dy));
				const bend = Math.min(34, len * 0.22);
				const cx = mx - (dy / len) * bend;
				const cy = my + (dx / len) * bend;
				const d_Arc = "M " + a.u.toFixed(1) + "," + a.v.toFixed(1) + " Q " + cx.toFixed(1) + "," + cy.toFixed(1) + " " + b.u.toFixed(1) + "," + b.v.toFixed(1);
				svg_Parts.push("<path class = \"hm_TP_Arc_Halo\" d = \"" + d_Arc + "\"/>");
				svg_Parts.push("<path class = \"hm_TP_Arc_Line\" d = \"" + d_Arc + "\" marker-end = \"url(#hm_TP_Arrow)\"/>");
				const lx = (0.25 * a.u + 0.5 * cx + 0.25 * b.u).toFixed(1);
				const ly = (0.25 * a.v + 0.5 * cy + 0.25 * b.v).toFixed(1);
				svg_Parts.push("<text class = \"hm_TP_Arc_Label\" x = \"" + lx + "\" y = \"" + ly + "\">⚡ TP</text>");
				const prev_Nm = cur_Pt.name || cur_Pt.label || "Quest";
				const tp_Tip = leg.from_Inside_Quest
					? ("Cast " + leg.tp_Landing.method_Label + " directly from inside " + prev_Nm + " (" + leg.tp_Landing.cost_Sec + "s incl. load + " + leg.post_Walk_Sec + "s from Spawn) instead of Recalling (" + leg.tp_Landing.recall_Exit_Sec + "s incl. load) & walking (" + leg.walk_Sec + "s) — saves ~" + leg.saved_Sec + "s! (Both share 1 dungeon-exit load screen.)")
					: ("Mid-hub " + leg.tp_Landing.method_Label + " to " + leg.tp_Landing.label + " (" + leg.tp_Landing.cost_Sec + "s load+cast + " + leg.post_Walk_Sec + "s) saves ~" + leg.saved_Sec + "s vs walking (" + leg.walk_Sec + "s)!");
				leg_Summary_Parts.push("<span class = \"hm_Route_TP_Pill\" title = \"" + escape_HTML_Attribute(tp_Tip) + "\">⚡ " + escape_HTML_Attribute(leg.tp_Landing.method_Label) + " (−" + Math.round(leg.saved_Sec) + "s)</span>");
			}

			const drop_Badge = leg.has_Drop ? " <span class = \"hm_Drop_Tag\" title = \"Uses elevated Z=1 → Z=0 Feather Fall drop-down shortcut\">⬇</span>" : "";
			const jump_Badge = leg.has_Jump ? " <span class = \"hm_Jump_Tag\" title = \"Uses Jump / flat-ledge climb shortcut onto terrace or low rooftop\">⬆</span>" : "";
			const vert_Note = (leg.has_Jump ? " · includes Jump climb" : "") + (leg.has_Drop ? " · includes Z=1→Z=0 drop-down" : "");
			leg_Summary_Parts.push("<button type = \"button\" class = \"hm_Route_Step_Chip\" onclick = \"select_Hub_Map_Quest_Pin(" + idx_In_All + ")\" oncontextmenu = \"open_Hub_Map_Quest_Context_Menu(event, " + idx_In_All + ")\" title = \"Road leg: " + Math.round(leg.meters) + "m (~" + Math.round(leg.seconds) + "s" + vert_Note + ") · W/T: " + st.wt.toFixed(2) + " · Right-click to Skip This Life\"><span class = \"hm_Step_Num\">" + (i + 1) + "</span> " + escape_HTML_Attribute(st.name) + jump_Badge + drop_Badge + " <span class = \"hm_Step_Dist\">(" + Math.round(leg.meters) + "m)</span></button>");
			if(leg.points && leg.points.length >= 2)
			{
				const pts_Str = leg.points.map(p => p.u.toFixed(1) + "," + p.v.toFixed(1)).join(" ");
				svg_Parts.push("<polyline class = \"hm_Route_Halo\" points = \"" + pts_Str + "\"/>");
				svg_Parts.push("<polyline class = \"hm_Route_Line\" points = \"" + pts_Str + "\" marker-end = \"url(#hm_Arrow)\"/>");
			}
			cur_Pt = st;
			cur_From_Quest = true;
		}

		// Exit Handoff Leg & Clickable Next-Hub Pill on the final quest of this Hub Pass!
		const sel_Pass = route_Info.selected_Pass;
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
					svg_Parts.push("<polyline class = \"hm_Exit_Handoff_Line\" points = \"" + ex_Str + "\" marker-end = \"url(#hm_Exit_Arrow)\"/>");
				}
				const ex_Disp = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(exit_P) : exit_P;
				svg_Parts.push("<text class = \"hm_Exit_Handoff_Label\" x = \"" + ex_Disp.u.toFixed(1) + "\" y = \"" + (ex_Disp.v + 18).toFixed(1) + "\">EXIT → " + escape_HTML_Attribute(sel_Pass.exit_Next_Hub) + "</text>");
			}
			else
			{
				svg_Parts.push("<text class = \"hm_Exit_Handoff_Label\" x = \"" + cur_Disp.u.toFixed(1) + "\" y = \"" + (cur_Disp.v - 18).toFixed(1) + "\">⚡ " + escape_HTML_Attribute(sel_Pass.exit_Method || "TP") + " → " + escape_HTML_Attribute(sel_Pass.exit_Next_Hub) + "</text>");
			}
			const safe_Nxt = escape_HTML_Attribute(sel_Pass.exit_Next_Hub).replace(/'/g, "\\'");
			const safe_Arr = escape_HTML_Attribute(sel_Pass.exit_Next_Arrival || "__Default__").replace(/'/g, "\\'");
			const exit_Lbl = "Exit → " + sel_Pass.exit_Next_Hub + " (" + (sel_Pass.exit_Method || "Transit") + (sel_Pass.exit_Min > 0 ? (" · " + sel_Pass.exit_Min + "m") : "") + ") ↗";
			leg_Summary_Parts.push("<button type = \"button\" class = \"hm_Exit_Handoff_Chip\" onclick = \"jump_To_Exit_Handoff_Hub('" + safe_Nxt + "', '" + safe_Arr + "')\" title = \"" + escape_HTML_Attribute(sel_Pass.exit_Route_Text || ("Jump to " + sel_Pass.exit_Next_Hub)) + "\">" + escape_HTML_Attribute(exit_Lbl) + "</button>");
		}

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

	// 2. In-game style Portal Markers (visually snapped to painted map icons via disp_U/disp_V while preserving exact /loc routing!)
	if(show_Portals && Array.isArray(hub.portals))
	{
		for(let i = 0; i < hub.portals.length; i++)
		{
			const p = hub.portals[i];
			const dp = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(p) : { u: p.u, v: p.v };
			const is_Start = !active_Hub_Map_Custom_Start_Pt && arr_Portal && arr_Portal.key === p.key;
			if(p.arrival_Only && !is_Start) { continue; }
			const safe_Key = escape_HTML_Attribute(p.key);
			const safe_Lbl = escape_HTML_Attribute(p.label);
			const p_Kind = p.kind || "hub";
			const marker_SVG = typeof render_Hub_Portal_Marker_SVG === "function"
				? render_Hub_Portal_Marker_SVG(p_Kind, dp.u, dp.v, is_Start)
				: ("<polygon points = \"" + dp.u.toFixed(1) + "," + (dp.v - 7).toFixed(1) + " " + (dp.u + 7).toFixed(1) + "," + dp.v.toFixed(1) + " " + dp.u.toFixed(1) + "," + (dp.v + 7).toFixed(1) + " " + (dp.u - 7).toFixed(1) + "," + dp.v.toFixed(1) + "\"/>");
			svg_Parts.push("<g class = \"hm_Portal_Pin is_Kind_" + p_Kind + (is_Start ? " is_Start_Portal" : "") + "\" data-portal-key = \"" + safe_Key + "\" onclick = \"select_Hub_Map_Arrival_Portal('" + safe_Key.replace(/'/g, "\\'") + "')\" oncontextmenu = \"open_Hub_Map_Portal_Context_Menu(event, '" + safe_Key.replace(/'/g, "\\'") + "')\" onmouseenter = \"show_Hub_Map_Portal_Tooltip(event, '" + safe_Lbl.replace(/'/g, "\\'") + "', '" + p_Kind + "')\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()\">"
				+ marker_SVG
				+ (show_Labels || is_Start || p_Kind === "teleport" ? ("<text x = \"" + dp.u.toFixed(1) + "\" y = \"" + (dp.v - 11).toFixed(1) + "\" class = \"hm_Portal_Label\">" + safe_Lbl + "</text>") : "")
				+ "</g>");
		}
	}

	// 3. Quest Pins (draw completed/skip first so recommended & route steps stay crisp on top!)
	const z_Order = { completed: 0, skip: 1, standard: 2, recommended: 3 };
	const sorted_Drawn = drawn_Entries.slice().sort((a, b) =>
	{
		const ra = (a.route_Step > 0 ? 10 : 0) + (z_Order[a.status] || 0);
		const rb = (b.route_Step > 0 ? 10 : 0) + (z_Order[b.status] || 0);
		return ra - rb;
	});

	for(let i = 0; i < sorted_Drawn.length; i++)
	{
		const e = sorted_Drawn[i];
		const dq = typeof get_Hub_Display_UV === "function" ? get_Hub_Display_UV(e) : { u: e.u, v: e.v };
		const is_Sel = active_Hub_Map_Selected_Quest === e.name;
		const r_Pin = (e.route_Step > 0 || is_Sel) ? 10.5 : (e.status === "recommended" ? 9.5 : (e.status === "completed" ? 7.5 : 8.5));
		const cls = "hm_Quest_Pin is_Status_" + e.status + (e.wishlist_Items.length > 0 ? " has_Wishlist" : "") + (is_Sel ? " is_Selected" : "") + (!e.visible ? " is_Filtered_Row" : "");
		const idx_In_All = all_Entries.indexOf(e);
		const inner_Glyph = e.route_Step > 0
			? String(e.route_Step)
			: (e.status === "completed" ? "✓" : (e.status === "skip" ? "✕" : (e.wishlist_Items.length > 0 ? "★" : (e.kind === "raid_npc" ? "R" : ""))));

		let g_Html = "<g class = \"" + cls + "\" onclick = \"select_Hub_Map_Quest_Pin(" + idx_In_All + ")\" oncontextmenu = \"open_Hub_Map_Quest_Context_Menu(event, " + idx_In_All + ")\" onmouseenter = \"show_Hub_Map_Quest_Tooltip(event, " + idx_In_All + ")\" onmousemove = \"move_Hub_Map_Tooltip(event)\" onmouseleave = \"hide_Hub_Map_Tooltip()\">";
		if(e.live_LFM)
		{
			g_Html += "<circle class = \"hm_LFM_Ring\" cx = \"" + dq.u.toFixed(1) + "\" cy = \"" + dq.v.toFixed(1) + "\" r = \"" + (r_Pin + 4.5).toFixed(1) + "\"/>";
		}
		g_Html += "<circle class = \"hm_Pin_Circle\" cx = \"" + dq.u.toFixed(1) + "\" cy = \"" + dq.v.toFixed(1) + "\" r = \"" + r_Pin.toFixed(1) + "\"/>";
		if(e.route_Step > 0)
		{
			g_Html += "<text class = \"hm_Pin_Text\" x = \"" + dq.u.toFixed(1) + "\" y = \"" + (dq.v + 3.4).toFixed(1) + "\">" + e.route_Step + "</text>";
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
		if(show_Labels || is_Sel)
		{
			g_Html += "<text class = \"hm_Quest_Label\" x = \"" + dq.u.toFixed(1) + "\" y = \"" + (dq.v - r_Pin - 4).toFixed(1) + "\">" + escape_HTML_Attribute(e.name) + "</text>";
		}
		g_Html += "</g>";
		svg_Parts.push(g_Html);
	}

	svg_El.innerHTML = svg_Parts.join("");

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
		sum_El.innerHTML = "<span><strong>" + escape_HTML_Attribute(hub.label) + ":</strong> " + c_Rec + " Recommended · " + c_Std + " Standard · " + c_Skip + " Skip · " + c_Done + " Done" + (c_Ext > 0 ? (" · " + c_Ext + " ⚠️ Extreme") : "") + (has_NG ? " · <span class = \"pl_Sub_Hint\">Multi-Z NavGrid</span>" : "") + "</span>"
			+ "<span><strong>Route:</strong> " + escape_HTML_Attribute(route_Info.label)
			+ (total_Route_M > 0 ? (" · <strong>" + Math.round(total_Route_M) + "m</strong> (~" + Math.round(total_Route_Sec) + "s transit" + tp_Hint_HTML + ")") : "") + "</span>";
	}
	render_Hub_Map_Selected_Pin_Bar();
	if(active_View_Mode === "map_mode" && typeof sync_View_Mode_Quick_Bar === "function")
	{
		sync_View_Mode_Quick_Bar();
	}
}

function select_Hub_Map_Arrival_Portal(portal_Key)
{
	if(hub_Map_Zoom_State.moved || hub_Map_Terrain_Edit_Mode) { return; }
	active_Hub_Map_Custom_Start_Pt = null;
	const arr_Sel = document.getElementById("hm_Arrival_Select");
	if(arr_Sel) { arr_Sel.value = portal_Key; }
	render_Hub_Map_Tab();
}

function select_Hub_Map_Quest_Pin(entry_Index)
{
	if(hub_Map_Zoom_State.moved || hub_Map_Terrain_Edit_Mode) { return; }
	const e = hub_Map_Last_Rendered_Entries[entry_Index];
	if(!e) { return; }
	active_Hub_Map_Selected_Quest = e.name;
	render_Hub_Map_Tab();
}

function render_Hub_Map_Selected_Pin_Bar()
{
	const bar = document.getElementById("hm_Selected_Pin_Bar");
	if(!bar) { return; }
	const idx = hub_Map_Last_Rendered_Entries.findIndex(e => e.name === active_Hub_Map_Selected_Quest);
	if(idx === -1)
	{
		bar.style.display = "none";
		return;
	}
	const e = hub_Map_Last_Rendered_Entries[idx];
	const wiki_Map_URL = typeof get_DDO_Wiki_Quest_Map_URL === "function" ? get_DDO_Wiki_Quest_Map_URL(e.name) : "";
	const kind_Lbl = e.kind === "raid_npc" ? "Raid NPC" : (e.kind === "npc" ? "NPC Teleport" : "Quest Door");
	bar.style.display = "flex";
	bar.innerHTML = "<div class = \"hm_Sel_Info\">"
		+ "<strong>" + escape_HTML_Attribute(e.name) + "</strong> (" + escape_HTML_Attribute(e.row.adventure_Tier) + " L" + e.row.level + " · " + kind_Lbl + ")"
		+ " · W/T: <strong>" + e.wt.toFixed(2) + "</strong> · Exp: " + Math.round(e.xp).toLocaleString() + " · Time: " + e.time.toFixed(1) + "m"
		+ (e.is_Extreme ? " · <span class = \"hm_Warn_Badge_Inline\">⚠️ Extreme Challenge</span>" : "")
		+ (e.skip_Reason ? (" · <span class = \"hm_Skip_Badge_Inline\">Skip: " + escape_HTML_Attribute(e.skip_Reason) + "</span>") : "")
		+ (!e.skip_Reason && e.route_Step === 0 && e.not_Routed_Reason ? (" · <span style = \"color:#38bdf8;\">ℹ " + escape_HTML_Attribute(e.not_Routed_Reason) + "</span>") : "")
		+ "</div>"
		+ "<div class = \"hm_Sel_Actions\">"
		+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"jump_To_Quest_Row_From_Hub_Map(" + idx + ")\">Jump to Row</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"toggle_Skip_This_Life_From_Hub_Map(" + idx + ")\">" + (e.skip_This_Life ? "↩ Unskip This Life" : "⏭ Skip This Life") + "</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"toggle_Completed_From_Hub_Map(" + idx + ")\">" + (e.completed ? "Mark Incomplete" : "Mark Completed ✓") + "</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"start_Hub_Map_Sweep_From_Quest(" + idx + ")\">Route From Here</button>"
		+ (wiki_Map_URL ? ("<a class = \"inline_Small_Button hm_Map_Link_Btn\" href = \"" + escape_HTML_Attribute(wiki_Map_URL) + "\" target = \"_blank\" rel = \"noopener noreferrer\">DDO Wiki Map ↗</a>") : "")
		+ "</div>";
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
	const html = "<div class = \"hm_Ctx_Header\">" + escape_HTML_Attribute(e.name) + " <span class = \"hm_Ctx_Sub\">(W/T " + e.wt.toFixed(2) + ")</span></div>"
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

function open_Hub_Map_Portal_Context_Menu(ev, portal_Key = "")
{
	ev.preventDefault();
	ev.stopPropagation();
	const hub = (typeof DDO_HUB_MAP_DATA !== "undefined") ? DDO_HUB_MAP_DATA[active_Hub_Map_Key] : null;
	const portal = (hub && portal_Key && Array.isArray(hub.portals)) ? hub.portals.find(p => p.key === portal_Key) : null;
	const raw = get_Raw_Travel_Access_Config();
	const eff = get_Active_Travel_Access_Config();
	const rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
	const cur_Load_Sec = Math.round(Number(rules.min_Per_Load || 0.15) * 60);
	const cur_Recall_Sec = Math.round(Number(rules.recall_Overhead_Sec !== undefined ? rules.recall_Overhead_Sec : 6));
	const cur_TP_Sec = Math.round(Number(rules.teleport_Overhead_Sec !== undefined ? rules.teleport_Overhead_Sec : 6));
	const allow_Mid = Boolean((document.getElementById("hm_Mid_Hub_TP_Cb") || {}).checked);

	const tp_Items = [
		{ key: "marketplace_D12", label: "Marketplace D12 (L1+)" },
		{ key: "teleport_Spell", label: "Teleport Spell / Scrolls (L7+)" },
		{ key: "royal_Guard_Mask", label: "Royal Guard Mask (L11+)" },
		{ key: "greater_Teleport", label: "Greater Teleport (L11+)" },
		{ key: "dragonmark_Passage", label: "Dragonmark of Passage" },
		{ key: "guild_Airship", label: "Guild Airship" },
		{ key: "guild_Airship_Teleporter", label: "Airship Stormreach Teleporter (outbound)" }
	];

	let html = "<div class = \"hm_Ctx_Header\">" + escape_HTML_Attribute(portal ? portal.label : (hub ? hub.label + " — Quick Travel" : "Quick Travel Options")) + "</div>";
	if(portal)
	{
		const sk = escape_HTML_Attribute(portal.key).replace(/'/g, "\\'");
		html += "<button type = \"button\" class = \"hm_Ctx_Item is_Accent\" onclick = \"select_Hub_Map_Arrival_Portal('" + sk + "'); close_Hub_Map_Context_Menu();\">📍 Set as Sweep Starting Point</button>";
		html += "<div class = \"hm_Ctx_Sep\"></div>";
	}
	html += "<div class = \"hm_Ctx_Section\">Quick Teleport Options (Active L" + (eff._meta ? eff._meta.effective_Level : 1) + ")</div>";
	html += "<label class = \"hm_Ctx_Check\"><input type = \"checkbox\" " + (allow_Mid ? "checked " : "") + "onchange = \"document.getElementById('hm_Mid_Hub_TP_Cb').checked = this.checked; render_Hub_Map_Tab();\"> ⚡ Allow Mid-Hub Teleports</label>";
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
	html += "<div class = \"hm_Ctx_Section\">Teleport Cast / Menu (" + cur_TP_Sec + "s + load)</div>";
	html += "<div class = \"hm_Ctx_Preset_Row\">"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (cur_TP_Sec <= 2 ? " primary_Action_Btn" : "") + "\" onclick = \"quick_Set_TP_Overhead_From_Map(2)\">2s</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (cur_TP_Sec === 6 ? " primary_Action_Btn" : "") + "\" onclick = \"quick_Set_TP_Overhead_From_Map(6)\">6s Def</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (cur_TP_Sec >= 10 ? " primary_Action_Btn" : "") + "\" onclick = \"quick_Set_TP_Overhead_From_Map(10)\">10s</button>"
		+ "<input type = \"number\" class = \"hm_Ctx_Num\" value = \"" + cur_TP_Sec + "\" min = \"0\" max = \"60\" step = \"1\" title = \"Custom teleport cast+menu overhead seconds\" onchange = \"quick_Set_TP_Overhead_From_Map(this.value)\"><span>s</span>"
		+ "</div>";
	html += "<div class = \"hm_Ctx_Sep\"></div>";
	html += "<button type = \"button\" class = \"hm_Ctx_Item\" onclick = \"close_Hub_Map_Context_Menu(); open_Travel_Access_Settings();\">⚙ Open Full Teleports &amp; Airship Settings</button>";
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
	active_Hub_Map_Custom_Start_Pt = { label: e.name, u: e.u, v: e.v, disp_U: dq.u, disp_V: dq.v, is_Quest: true };
	render_Hub_Map_Tab();
}

function show_Hub_Map_Portal_Tooltip(ev, portal_Label, portal_Kind = "hub")
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	if(!tip) { return; }
	const kind_Meta = {
		teleport:   { icon: "◎", desc: "Teleport Arrival Point (Teleport / D12 / Recall)" },
		teleporter: { icon: "✦", desc: "Stormreach Public Teleporter" },
		airship:    { icon: "⚓", desc: "Guild Airship Tower Entrance" },
		wilderness: { icon: "✕", desc: "Wilderness / Adventure Area Exit" },
		hub:        { icon: "✦", desc: "Public Hub / Connecting Ward" }
	};
	const km = kind_Meta[portal_Kind] || kind_Meta.hub;
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + km.icon + " " + escape_HTML_Attribute(portal_Label) + "</div>"
		+ "<div class = \"hm_Tip_Sub\">" + km.desc + " · Left-click to start route here · Right-click for quick Teleports &amp; Load Speed</div>";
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
	if(start_Pt && typeof compute_Hub_Obstacle_Route === "function")
	{
		const leg = compute_Hub_Obstacle_Route(active_Hub_Map_Key, start_Pt, poi);
		const mob_Cfg = (travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;
		const sim = typeof simulate_Distance_Transit_Seconds === "function" ? simulate_Distance_Transit_Seconds(leg.meters, active_Hub_Map_Key, mob_Cfg) : null;
		dist_Line = "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px;\">Road from " + escape_HTML_Attribute(start_Pt.label || "Start") + ": <strong>" + Math.round(leg.meters) + "m</strong>" + (sim ? (" (~" + sim.seconds + "s)") : "") + "</div>";
	}
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + escape_HTML_Attribute(poi.name) + " <span class = \"hm_Tip_Pill is_Std\">" + escape_HTML_Attribute(poi.category || "Service") + "</span></div>"
		+ "<div class = \"hm_Tip_Row\">" + escape_HTML_Attribute(poi.detail || "") + "</div>"
		+ dist_Line;
	tip.style.display = "block";
	move_Hub_Map_Tooltip(ev);
}

function show_Hub_Map_Quest_Tooltip(ev, entry_Index)
{
	const tip = document.getElementById("hm_Hover_Tooltip");
	const e = hub_Map_Last_Rendered_Entries[entry_Index];
	if(!tip || !e) { return; }
	const arr_Key = (document.getElementById("hm_Arrival_Select") || {}).value || "__Teleport__";
	const arr_P = get_Hub_Map_Portal_UV(active_Hub_Map_Key, arr_Key);
	const start_Pt = active_Hub_Map_Custom_Start_Pt || arr_P;
	let dist_Line = "";
	if(start_Pt && typeof compute_Hub_Obstacle_Route === "function")
	{
		const mob_Cfg = (travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;
		const leg = compute_Hub_Obstacle_Route(active_Hub_Map_Key, start_Pt, e, mob_Cfg);
		const sim = typeof simulate_Distance_Transit_Seconds === "function" ? simulate_Distance_Transit_Seconds(leg.meters, active_Hub_Map_Key, mob_Cfg) : null;
		dist_Line = "<div class = \"hm_Tip_Row\"><strong>Road from " + escape_HTML_Attribute(start_Pt.label || "Start") + ":</strong> " + Math.round(leg.meters) + "m" + (sim ? (" (~" + sim.seconds + "s, " + sim.mode + ")") : "") + "</div>";
	}
	const status_Map = {
		recommended: "<span class = \"hm_Tip_Pill is_Rec\">Recommended</span>",
		standard: "<span class = \"hm_Tip_Pill is_Std\">Standard</span>",
		skip: "<span class = \"hm_Tip_Pill is_Skip\">Better to Skip</span>",
		completed: "<span class = \"hm_Tip_Pill is_Done\">Completed ✓</span>"
	};
	const kind_Lbl = e.kind === "raid_npc" ? "Raid NPC" : (e.kind === "npc" ? "NPC Teleporter" : "Quest Entrance");
	const cd_Info = typeof get_Effective_Combat_Difficulty === "function" ? get_Effective_Combat_Difficulty(e.row) : null;
	const cd_Pill = cd_Info ? (" <span class = \"hm_Tip_Pill " + cd_Info.cls + "\">Diff " + (cd_Info.is_Manual ? "" : "~") + cd_Info.rating + " " + escape_HTML_Attribute(cd_Info.label) + "</span>") : "";
	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + (e.route_Step > 0 ? ("#" + e.route_Step + " · ") : "") + escape_HTML_Attribute(e.name) + "</div>"
		+ "<div class = \"hm_Tip_Sub\">" + escape_HTML_Attribute(e.row.adventure_Tier) + " L" + e.row.level + " · " + kind_Lbl + " " + (status_Map[e.status] || "") + cd_Pill + (!e.visible ? " <span class = \"hm_Tip_Pill is_Filtered\">Filtered Out</span>" : "") + "</div>"
		+ "<div class = \"hm_Tip_Row\"><strong>W/T:</strong> " + e.wt.toFixed(2) + " · <strong>Exp:</strong> " + Math.round(e.xp).toLocaleString() + " · <strong>Time:</strong> " + e.time.toFixed(1) + "m · <strong>Favor:</strong> " + e.favor + "</div>"
		+ dist_Line
		+ (e.is_Extreme ? "<div class = \"hm_Tip_Warn\">⚠️ <strong>Extreme Challenge:</strong> Likely to contain more difficult and more abundant enemies and traps for its level.</div>" : "")
		+ (e.skip_Reason ? ("<div class = \"hm_Tip_Skip\">✕ <strong>Skip reason:</strong> " + escape_HTML_Attribute(e.skip_Reason) + "</div>") : "")
		+ (!e.skip_Reason && e.route_Step === 0 && e.not_Routed_Reason ? ("<div class = \"hm_Tip_Row\" style = \"color:#93c5fd;\">ℹ️ <strong>Not in current route:</strong> " + escape_HTML_Attribute(e.not_Routed_Reason) + "</div>") : "")
		+ (e.wishlist_Items.length > 0 ? ("<div class = \"hm_Tip_Row\"><strong>★ Wishlist:</strong> " + escape_HTML_Attribute(e.wishlist_Items.join(", ")) + "</div>") : "")
		+ (e.live_LFM ? ("<div class = \"hm_Tip_Row\"><strong>🟣 Live LFM:</strong> " + escape_HTML_Attribute(e.live_LFM.difficulty || "") + " (" + e.live_LFM.members + "/" + e.live_LFM.max_Members + ")</div>") : "")
		+ (e.dr_Text && e.dr_Text !== "-" ? ("<div class = \"hm_Tip_Row\"><strong>DR:</strong> " + escape_HTML_Attribute(e.dr_Text) + "</div>") : "")
		+ (e.tags.length > 0 ? ("<div class = \"hm_Tip_Sub\">Tags: " + escape_HTML_Attribute(e.tags.join(", ")) + "</div>") : "")
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:3px; opacity:0.8;\">Click pin for Table Jump, Complete toggle &amp; DDO Wiki Dungeon Map ↗</div>";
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
	const cur_Hub = typeof get_Active_Current_Hub_Node === "function" ? get_Active_Current_Hub_Node() : "";
	let travel_Paths = new Map();
	if(cur_Hub && typeof compute_Shortest_Travel_Paths_From === "function")
	{
		const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
		const mob_Cfg = (travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;
		travel_Paths = compute_Shortest_Travel_Paths_From([cur_Hub], get_Active_Travel_Access_Config(), time_Rules, travel_Map_State, mob_Cfg);
	}

	for(let i = 0; i < DDO_WORLD_ATLAS_NODES.length; i++)
	{
		const n = DDO_WORLD_ATLAS_NODES[i];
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
			has_Detailed_Map: Boolean(typeof DDO_HUB_MAP_DATA !== "undefined" && DDO_HUB_MAP_DATA[n.id]),
			is_Current: cur_Hub === n.id,
			transit: travel_Paths.get(n.id) || null,
			route_Order: 0
		});
	}

	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		const is_Vis = Boolean(table_Row_Elements[i] && !table_Row_Elements[i].classList.contains("is_Filtered"));
		if(vis_Only && !is_Vis) { continue; }
		const nodes = typeof get_Travel_Nodes_For_Location === "function" ? get_Travel_Nodes_For_Location(r.location) : [];
		const lfm = typeof get_Live_LFM_For_Row === "function" ? get_Live_LFM_For_Row(r) : null;
		const tags = Array.isArray(r.quest_Tags) ? r.quest_Tags : [];
		const is_Extreme = tags.some(t => /extreme challenge/i.test(t));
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
				if(wt >= min_WT) { st.qualifying_Count++; }
				if(wt > st.best_WT) { st.best_WT = wt; }
				st.incomplete_Quests.push({
					name: r.adventure_Name,
					tier: r.adventure_Tier,
					level: r.level,
					wt: wt,
					xp: Number(r.total_Experience || 0),
					time: Number(r.total_Time || 0),
					is_Extreme: is_Extreme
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

	const eff_Lvl = Math.max(1, Math.round(typeof get_Effective_Level === "function" ? get_Effective_Level() : 1));
	const all_Passes = unified.passes;
	const first_Inc_Idx = all_Passes.findIndex(p => !p.all_Done);
	const start_Idx = first_Inc_Idx >= 0 ? first_Inc_Idx : 0;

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
		const h_ID = nodes.find(nid => DDO_WORLD_ATLAS_NODE_BY_ID.has(nid)) || (DDO_WORLD_ATLAS_NODE_BY_ID.has(sp.hub) ? sp.hub : "");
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

function render_World_Atlas_View()
{
	const svg_El = document.getElementById("hm_World_SVG");
	const sum_El = document.getElementById("hm_Summary_Bar");
	const leg_El = document.getElementById("hm_Legend_Strip");
	if(!svg_El || typeof DDO_WORLD_ATLAS_NODES === "undefined") { return; }

	const show_Outer = Boolean((document.getElementById("hm_World_Show_Outer_Cb") || {}).checked);
	const show_TP = Boolean((document.getElementById("hm_World_Show_TP_Cb") || {}).checked);
	const route_Mode = (document.getElementById("hm_World_Route_Select") || {}).value || "auto";

	const stats_Map = build_World_Atlas_Hub_Stats();
	world_Atlas_Last_Stats_Map = stats_Map;

	const visible_Nodes = DDO_WORLD_ATLAS_NODES.filter(n =>
	{
		if(show_Outer || n.major) { return true; }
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
	apply_World_Atlas_Zoom_Transform();
	svg_El.setAttribute("viewBox", "0 0 " + vb.width + " " + vb.height);
	const parts = [];
	parts.push("<defs>"
		+ "<marker id = \"hm_World_Arrow\" viewBox = \"0 0 10 10\" refX = \"8\" refY = \"5\" markerWidth = \"6\" markerHeight = \"6\" orient = \"auto-start-reverse\">"
		+ "<path d = \"M 0 1 L 10 5 L 0 9 z\" fill = \"#f59e0b\"/>"
		+ "</marker>"
		+ "</defs>");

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
	// Compass rose in Stormreach top-left corner
	parts.push("<g class = \"hm_Atlas_Compass\" transform = \"translate(326, 56)\">"
		+ "<circle cx = \"0\" cy = \"0\" r = \"15\"/>"
		+ "<polygon points = \"0,-13 3,-2 0,-4 -3,-2\" class = \"hm_Compass_N\"/>"
		+ "<polygon points = \"0,13 3,2 0,4 -3,2\"/>"
		+ "<text x = \"0\" y = \"-17\">N</text>"
		+ "</g>");

	// 2. Base walk/gate edges from DDO_TRAVEL_BASE_EDGES
	if(typeof DDO_TRAVEL_BASE_EDGES !== "undefined")
	{
		for(let i = 0; i < DDO_TRAVEL_BASE_EDGES.length; i++)
		{
			const [a_ID, b_ID] = DDO_TRAVEL_BASE_EDGES[i];
			if(!visible_Set.has(a_ID) || !visible_Set.has(b_ID)) { continue; }
			const a = DDO_WORLD_ATLAS_NODE_BY_ID.get(a_ID);
			const b = DDO_WORLD_ATLAS_NODE_BY_ID.get(b_ID);
			if(!a || !b) { continue; }
			const cross_Reg = a.region !== b.region;
			parts.push("<line class = \"hm_Atlas_Edge" + (cross_Reg ? " is_Cross_Region" : "") + "\" x1 = \"" + a.x + "\" y1 = \"" + a.y + "\" x2 = \"" + b.x + "\" y2 = \"" + b.y + "\"/>");
		}
	}

	// 3. Optional Airship / Teleporter links
	if(show_TP)
	{
		const ship = DDO_WORLD_ATLAS_NODE_BY_ID.get("__Guild_Airship__");
		if(ship && typeof DDO_AIRSHIP_DESTINATION_NODES !== "undefined")
		{
			for(let i = 0; i < DDO_AIRSHIP_DESTINATION_NODES.length; i++)
			{
				const dst_ID = DDO_AIRSHIP_DESTINATION_NODES[i];
				if(!visible_Set.has(dst_ID)) { continue; }
				const dst = DDO_WORLD_ATLAS_NODE_BY_ID.get(dst_ID);
				if(!dst) { continue; }
				parts.push("<line class = \"hm_Atlas_Edge_Airship\" x1 = \"" + ship.x + "\" y1 = \"" + ship.y + "\" x2 = \"" + dst.x + "\" y2 = \"" + dst.y + "\"/>");
			}
		}
	}

	// 4. Active cross-hub route overlay (with gentle curved arcs so sequential jumps are unmistakable!)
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
		}
	}

	// 5. Hub Nodes with Landmark SVG Emblems, Density Scaling, Live LFM Rings, Wishlist Stars & Current Location Beacon
	let hot_Hubs = 0;
	let lfm_Hubs = 0;
	let mapped_Count = 0;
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

		const r = n.major ? (st.has_Detailed_Map ? 18 : 15) : 11.5;
		const is_Sel = active_World_Atlas_Selected_Hub === n.id;
		const safe_ID = escape_HTML_Attribute(n.id).replace(/'/g, "\\'");

		let g = "<g class = \"hm_Atlas_Node " + heat_Cls + (st.has_Detailed_Map ? " has_Detail_Map" : "") + (st.is_Current ? " is_Current_Hub" : "") + (is_Sel ? " is_Selected" : "") + "\" onclick = \"on_World_Atlas_Node_Clicked('" + safe_ID + "')\" onmouseenter = \"show_World_Atlas_Node_Tooltip(event, '" + safe_ID + "')\" onmousemove = \"move_World_Atlas_Tooltip(event)\" onmouseleave = \"hide_World_Atlas_Tooltip()\">";

		if(st.is_Current)
		{
			g += "<circle class = \"hm_Atlas_Current_Ring\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + (r + 7) + "\"/>";
		}
		if(st.lfm_List.length > 0)
		{
			g += "<circle class = \"hm_Atlas_LFM_Ring\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + (r + 4) + "\"/>";
		}
		g += "<circle class = \"hm_Atlas_Circle\" cx = \"" + n.x + "\" cy = \"" + n.y + "\" r = \"" + r + "\"/>";
		g += render_World_Atlas_Landmark_SVG(n.icon, n.x, n.y, n.id);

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
		// Live LFM count badge (top-right)
		if(st.lfm_List.length > 0)
		{
			const lx = n.x + r * 0.85;
			const ly = n.y - r * 0.75;
			g += "<circle class = \"hm_Atlas_LFM_Badge\" cx = \"" + lx.toFixed(1) + "\" cy = \"" + ly.toFixed(1) + "\" r = \"7.5\"/>";
			g += "<text class = \"hm_Atlas_Badge_Txt\" x = \"" + lx.toFixed(1) + "\" y = \"" + (ly + 3.1).toFixed(1) + "\">" + st.lfm_List.length + "</text>";
		}
		// Wishlist star badge (bottom-right)
		if(st.wishlist_Items.length > 0)
		{
			const wx = n.x + r * 0.82;
			const wy = n.y + r * 0.72;
			g += "<circle class = \"hm_Atlas_WL_Badge\" cx = \"" + wx.toFixed(1) + "\" cy = \"" + wy.toFixed(1) + "\" r = \"6.5\"/>";
			g += "<text class = \"hm_Atlas_Badge_Txt_Dark\" x = \"" + wx.toFixed(1) + "\" y = \"" + (wy + 3.0).toFixed(1) + "\">★</text>";
		}
		// Detailed map zoom indicator (bottom-left)
		if(st.has_Detailed_Map)
		{
			const mx = n.x - r * 0.82;
			const my = n.y + r * 0.72;
			g += "<circle class = \"hm_Atlas_Zoom_Badge\" cx = \"" + mx.toFixed(1) + "\" cy = \"" + my.toFixed(1) + "\" r = \"6.5\"/>";
			g += "<text class = \"hm_Atlas_Badge_Txt\" x = \"" + mx.toFixed(1) + "\" y = \"" + (my + 2.8).toFixed(1) + "\">+</text>";
		}

		g += "<text class = \"hm_Atlas_Label" + (n.major ? " is_Major" : "") + "\" x = \"" + n.x + "\" y = \"" + (n.y + r + 12) + "\">" + escape_HTML_Attribute(n.short || n.label) + "</text>";
		g += "</g>";
		parts.push(g);
	}

	svg_El.innerHTML = parts.join("");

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
					return "<button type = \"button\" class = \"hm_Route_Step_Chip\" onclick = \"on_World_Atlas_Node_Clicked('" + safe_H + "')\" title = \"" + (st && st.has_Detailed_Map ? "Click to zoom into street-level Hub Map" : "Click to inspect hub summary") + "\"><span class = \"hm_Step_Num\">" + (idx + 1) + "</span> " + escape_HTML_Attribute(hid) + map_Tag + "</button>";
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
		sum_El.innerHTML = "<span><strong>World Atlas:</strong> " + visible_Nodes.length + " hubs shown · <strong>" + hot_Hubs + "</strong> high-W/T hotspots · <strong>" + lfm_Hubs + "</strong> hubs w/ Live LFMs · <strong>" + mapped_Count + "</strong> zoomable street map(s)</span>"
			+ "<span><strong>Current Hub:</strong> " + escape_HTML_Attribute(cur_Hub || "None (Set in Proximity)") + " · <strong>Route:</strong> " + escape_HTML_Attribute(route_Info.label) + "</span>";
	}
	if(leg_El)
	{
		leg_El.innerHTML = "<span><span class = \"hm_Dot hm_Dot_Rec\"></span> High-W/T Hotspot</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Std\"></span> Active Quests</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Done\"></span> Quiet / Done</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_LFM\">1</span> Live LFM Count</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_WL\">★</span> Wishlist Loot</span>"
			+ "<span><span class = \"hm_Dot hm_Dot_Zoom\">+</span> Click to Zoom Into Street Map</span>"
			+ "<span class = \"hm_Attribution_Text\">Stormreach layout aligned to Marketplace-exit directional feel</span>";
	}
	render_World_Atlas_Selected_Hub_Bar();
}

function on_World_Atlas_Node_Clicked(node_ID)
{
	if(world_Atlas_Zoom_State.moved) { return; }
	if(typeof DDO_HUB_MAP_DATA !== "undefined" && DDO_HUB_MAP_DATA[node_ID])
	{
		active_Hub_Map_Key = node_ID;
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
	bar.style.display = "flex";
	bar.innerHTML = "<div class = \"hm_Sel_Info\">"
		+ "<strong>" + escape_HTML_Attribute(st.node.label) + "</strong> · "
		+ st.qualifying_Count + " qualifying / " + st.incomplete_Quests.length + " incomplete quests"
		+ (st.transit ? (" · Transit: <strong>" + st.transit.minutes.toFixed(2) + "m</strong> (" + escape_HTML_Attribute(st.transit.route) + ")") : "")
		+ (top_Names ? (" · Top: " + top_Names) : "")
		+ "</div>"
		+ "<div class = \"hm_Sel_Actions\">"
		+ (st.has_Detailed_Map ? ("<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"on_World_Atlas_Node_Clicked('" + safe_ID + "')\">Zoom Into Hub Map</button>") : "")
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"set_World_Atlas_Current_Hub('" + safe_ID + "')\">Set as Current Hub</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"filter_Table_To_World_Atlas_Hub('" + safe_ID + "')\">Filter Table to Hub</button>"
		+ "</div>";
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

function show_World_Atlas_Node_Tooltip(ev, node_ID)
{
	const tip = document.getElementById("hm_World_Hover_Tooltip");
	const st = world_Atlas_Last_Stats_Map.get(node_ID);
	if(!tip || !st) { return; }

	const transit_HTML = st.is_Current
		? "<div class = \"hm_Tip_Row\">📍 <strong>You are currently here</strong></div>"
		: (st.transit
			? ("<div class = \"hm_Tip_Row\"><strong>Transit:</strong> " + st.transit.minutes.toFixed(2) + "m (" + st.transit.loads + " load" + (st.transit.loads === 1 ? "" : "s") + ") — " + escape_HTML_Attribute(st.transit.route) + "</div>")
			: "");

	const top_HTML = st.incomplete_Quests.length > 0
		? ("<div class = \"hm_Tip_Row\"><strong>Top W/T Quests:</strong><br>"
			+ st.incomplete_Quests.slice(0, 4).map(q =>
				"• " + escape_HTML_Attribute(q.name) + " (L" + q.level + ", W/T <strong>" + q.wt.toFixed(2) + "</strong>" + (q.is_Extreme ? " ⚠️" : "") + ")"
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

	tip.innerHTML = "<div class = \"hm_Tip_Title\">" + escape_HTML_Attribute(st.node.label)
		+ (st.has_Detailed_Map ? " <span class = \"hm_Tip_Pill is_Rec\">Street Map ✓</span>" : "")
		+ "</div>"
		+ "<div class = \"hm_Tip_Sub\">" + st.qualifying_Count + " high-W/T · " + st.incomplete_Quests.length + " incomplete / " + st.total_Quests + " total" + (st.extreme_Count > 0 ? (" · " + st.extreme_Count + " ⚠️ Extreme") : "") + "</div>"
		+ transit_HTML
		+ pass_HTML
		+ top_HTML
		+ lfm_HTML
		+ wl_HTML
		+ "<div class = \"hm_Tip_Sub\" style = \"margin-top:4px; opacity:0.85;\">" + (st.has_Detailed_Map ? "Click to zoom into detailed Hub Map →" : "Click to set Current Hub or filter table") + "</div>";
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
}
