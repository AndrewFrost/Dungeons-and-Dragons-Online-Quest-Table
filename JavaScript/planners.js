/* Planners & Dashboards: Saga Banking, XP Curve Simulator, Loot Wishlist & 7-Day Ransack Monitor, Set Bonus Filter, Session Pace & TR ETA, Undo Stack, Keyboard Shortcuts, Timing Profile Sharing, Quick-Start Banner & GitHub Issue Reporter */

let claimed_Sagas_This_Life = {}; // saga_Key -> { claimed_At, tier, xp }
let wishlisted_Item_Keys = []; // Array<string> of item_Key (e.g. "item name||ml")
let wishlist_Filter_Only_Active = false;
let active_Set_Bonus_Filter = "";
let live_LFM_Filter_Only_Active = false;

let undo_History_Stack = [];
const MAX_UNDO_STACK_SIZE = 40;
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

function push_Undo_Action(label, undo_Fn)
{
	if(typeof undo_Fn !== "function") { return; }
	undo_History_Stack.push({ label: String(label || "Last change"), undo: undo_Fn, ts: Date.now() });
	if(undo_History_Stack.length > MAX_UNDO_STACK_SIZE)
	{
		undo_History_Stack.shift();
	}
}

function perform_Undo()
{
	if(undo_History_Stack.length === 0)
	{
		show_Toast_Message("Nothing to undo.", 1600);
		return;
	}
	const entry = undo_History_Stack.pop();
	try
	{
		entry.undo();
		show_Toast_Message("Undid: " + entry.label);
		window.onbeforeunload = function(){return true};
	}
	catch(err)
	{
		console.warn("Undo failed:", err);
		show_Toast_Message("Could not undo last action.");
	}
}

/* ---------- Global Keyboard Shortcuts ---------- */
function init_Global_Keyboard_Shortcuts()
{
	document.addEventListener("keydown", function(ev)
	{
		const tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toUpperCase() : "";
		const is_Typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (ev.target && ev.target.isContentEditable);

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
		if(typeof populate_Timing_Profile_Dropdowns === "function")
		{
			populate_Timing_Profile_Dropdowns();
		}
		const dd = document.getElementById("active_Timing_Profile_Dropdown");
		if(dd) { dd.value = prof_Name; }
		update_Table_Columns("base_Time, travel_Time, total_Time, total_Weight_Over_Time");
		filter_Table_Rows();
		window.onbeforeunload = function(){return true};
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
			const key = typeof get_Tooltip_Key_From_Item_Link === "function" ? get_Tooltip_Key_From_Item_Link(items[j].item_Link) : "";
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
	window.onbeforeunload = function(){return true};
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
	window.onbeforeunload = function(){return true};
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
	window.onbeforeunload = function(){return true};
}

/* ---------- 2a & 2b. Loot Wishlist, Expected Runs to Drop & 7-Day Ransack Monitor ---------- */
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
	window.onbeforeunload = function(){return true};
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
		window.onbeforeunload = function(){return true};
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
	const tabs = ["sagas", "xp_curve", "brackets", "proximity", "travel_map", "wishlist", "past_lives", "pace"];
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
	tracker: {
		label: "Tracker",
		hint: "11 cols · overrides Column Options (Full View restores default/custom)",
		columns: [0, 1, 4, 8, 10, 32, 33, 34, 35, 38, 39]
	},
	best_now: {
		label: "Best Quests",
		hint: "14 cols · overrides Column Options (Full View restores default/custom)",
		columns: [0, 1, 4, 8, 10, 15, 22, 23, 25, 30, 33, 35, 36, 39]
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
		hint: "14 cols · overrides Column Options (Full View restores default/custom)",
		columns: [0, 1, 4, 8, 10, 12, 23, 24, 25, 30, 33, 35, 36, 39]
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
	const has_Rows = Array.isArray(table_Row_Elements) && table_Row_Elements.length > 0;
	if(has_Rows && table_Body_Element)
	{
		table_Body_Element.style.display = "none";
	}
	const lim = Math.min(column_Properties.length, visibility_Bool_Array.length);
	for(let c = 0; c < lim; c++)
	{
		const want = Boolean(visibility_Bool_Array[c]);
		const disp = want ? "table-cell" : "none";
		column_Properties[c].visible = want;
		if(table_Header_Row_Element && table_Header_Row_Element.children[c])
		{
			table_Header_Row_Element.children[c].style.display = disp;
		}
		if(has_Rows)
		{
			for(let r = 0; r < table_Row_Elements.length; r++)
			{
				const cell = table_Row_Elements[r] && table_Row_Elements[r].children[c];
				if(cell) { cell.style.display = disp; }
			}
		}
		const cb = document.getElementById("filter_Column_" + c);
		if(cb) { cb.checked = want; }
	}
	if(has_Rows && table_Body_Element)
	{
		table_Body_Element.style.display = "table-row-group";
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
		full_Columns: Array.isArray(saved_Full_Mode_Columns) ? saved_Full_Mode_Columns.slice() : capture_Current_Column_Visibility_Array()
	};
}

function restore_View_Mode_State_From_Save(saved_VM)
{
	if(!saved_VM || typeof saved_VM !== "object") { return; }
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
	if(active_View_Mode === "tracker")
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

	if(active_View_Mode === "tracker")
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
}

function apply_View_Mode(mode_ID, from_User_Click = true)
{
	if(!VIEW_MODE_DEFINITIONS[mode_ID]) { mode_ID = "full"; }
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
		window.onbeforeunload = function(){return true};
	}
}

function init_View_Mode_UI()
{
	if(active_View_Mode !== "full")
	{
		set_Table_Options_Expanded(false);
	}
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
	window.onbeforeunload = function(){return true};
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
	if(rebuild_Dynamic_Filters && typeof refresh_Dynamic_Filters_Preserving_Selections === "function")
	{
		refresh_Dynamic_Filters_Preserving_Selections();
	}
	if(typeof refresh_Row_Action_Buttons === "function") { refresh_Row_Action_Buttons(row_Index); }
	filter_Table_Rows();
	window.onbeforeunload = function(){return true};
}

function toggle_Quest_Tag_On_Row(tag_Name, is_Checked)
{
	const row = table_Body_Array[quest_Tags_Popover_Row_Index];
	if(!row) { return; }
	if(!Array.isArray(row.quest_Tags)) { row.quest_Tags = []; }
	const idx = row.quest_Tags.indexOf(tag_Name);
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
	window.onbeforeunload = function(){return true};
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
	const rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : { min_Per_Load: 0.35, walk_Extra_Min: 0.15 };
	const amort = typeof get_Proximity_Amortize_Mode === "function" ? get_Proximity_Amortize_Mode() : "soft";
	return {
		current_Hub: proximity_Current_Hub,
		min_WT_Cutoff: proximity_Min_WT_Cutoff,
		min_Per_Load: rules.min_Per_Load,
		walk_Extra_Min: rules.walk_Extra_Min,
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
	window.onbeforeunload = function(){return true};
}

function apply_Mobility_Preset(preset_Key)
{
	if(typeof DDO_MOBILITY_PRESETS === "undefined" || !DDO_MOBILITY_PRESETS[preset_Key]) { return; }
	const p = DDO_MOBILITY_PRESETS[preset_Key];
	travel_Map_State.mobility = {
		preset: preset_Key,
		sustained_Speed_Pct: p.sustained_Speed_Pct,
		sprint_Boost_Pct: p.sprint_Boost_Pct,
		sprint_Uptime_Pct: p.sprint_Uptime_Pct,
		mount_Speed_Pct: p.mount_Speed_Pct,
		mount_Summon_Sec: p.mount_Summon_Sec,
		pathing_Factor: p.pathing_Factor,
		leaps: Array.isArray(p.leaps) ? p.leaps.slice() : []
	};
	render_Mobility_Profile_UI();
	render_Portal_Coords_Preview();
	filter_Table_Rows();
	window.onbeforeunload = function(){return true};
}

function on_Mobility_Profile_Changed()
{
	const mob = travel_Map_State.mobility || Object.assign({}, DDO_MOBILITY_DEFAULTS);
	const read_Num = (id, fallback, lo, hi) =>
	{
		const el = document.getElementById(id);
		if(!el) { return fallback; }
		const v = Number(el.value);
		return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;
	};
	mob.preset = "custom";
	mob.sustained_Speed_Pct = read_Num("tm_Mob_Sustained_Pct", 130, 50, 350);
	mob.sprint_Boost_Pct = read_Num("tm_Mob_Sprint_Pct", 0, 0, 100);
	mob.sprint_Uptime_Pct = read_Num("tm_Mob_Sprint_Uptime", 0, 0, 100);
	mob.mount_Speed_Pct = read_Num("tm_Mob_Mount_Select", 200, 0, 250);
	mob.mount_Summon_Sec = read_Num("tm_Mob_Mount_Cast", 1.5, 0, 5);
	mob.pathing_Factor = read_Num("tm_Mob_Pathing_Factor", 1.2, 1, 2);
	travel_Map_State.mobility = mob;
	render_Mobility_Profile_UI();
	render_Portal_Coords_Preview();
	filter_Table_Rows();
	window.onbeforeunload = function(){return true};
}

function toggle_Mobility_Leap(leap_ID, checked)
{
	const mob = travel_Map_State.mobility || Object.assign({}, DDO_MOBILITY_DEFAULTS);
	if(!Array.isArray(mob.leaps)) { mob.leaps = []; }
	mob.preset = "custom";
	if(checked && !mob.leaps.includes(leap_ID)) { mob.leaps.push(leap_ID); }
	else if(!checked) { mob.leaps = mob.leaps.filter(id => id !== leap_ID); }
	travel_Map_State.mobility = mob;
	render_Mobility_Profile_UI();
	render_Portal_Coords_Preview();
	filter_Table_Rows();
	window.onbeforeunload = function(){return true};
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
	set_V("tm_Mob_Sustained_Pct", mob.sustained_Speed_Pct ?? 130);
	set_V("tm_Mob_Sprint_Pct", mob.sprint_Boost_Pct ?? 0);
	set_V("tm_Mob_Sprint_Uptime", mob.sprint_Uptime_Pct ?? 0);
	set_V("tm_Mob_Mount_Select", mob.mount_Speed_Pct ?? 200);
	set_V("tm_Mob_Mount_Cast", mob.mount_Summon_Sec ?? 1.5);
	set_V("tm_Mob_Pathing_Factor", mob.pathing_Factor ?? 1.2);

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
		const fmt_Sim = (d, z) =>
		{
			const r = simulate_Distance_Transit_Seconds(d, z, mob);
			const m_Lbl = r.mode === "mount" ? "Mount" : (r.mode === "foot+leap" ? "Foot+Leap" : "Foot");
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
		st.textContent = "Imported " + res.count + " portal /loc entries across " + Object.keys(res.zones).length + " zone(s)" + (res.skipped.length > 0 ? (" (" + res.skipped.length + " skipped)") : "") + "!";
	}
	ta.value = "";
	filter_Table_Rows();
	render_Travel_Map_Tab();
	show_Toast_Message("Imported " + res.count + " portal /loc coordinates!");
	window.onbeforeunload = function(){return true};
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
	window.onbeforeunload = function(){return true};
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
	window.onbeforeunload = function(){return true};
}

function on_Travel_Method_Cost_Changed(method_Key, raw_Val)
{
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
	window.onbeforeunload = function(){return true};
}

function on_Travel_Edge_Minutes_Changed(edge_Key, from_Node, to_Node, is_Directed, custom_Idx, raw_Val)
{
	const v = Number(raw_Val);
	if(!Number.isFinite(v) || v < 0) { return; }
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
	window.onbeforeunload = function(){return true};
}

function toggle_Travel_Edge_Lock(edge_Key, default_Min, checked)
{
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
	window.onbeforeunload = function(){return true};
}

function split_Travel_Edge_Into_Directed(from_Node, to_Node, current_Min)
{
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
	window.onbeforeunload = function(){return true};
}

function reset_Single_Travel_Edge(edge_Key, custom_Idx)
{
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
	window.onbeforeunload = function(){return true};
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
	window.onbeforeunload = function(){return true};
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
	window.onbeforeunload = function(){return true};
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
	window.onbeforeunload = function(){return true};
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
	window.onbeforeunload = function(){return true};
}

function clear_Travel_Observations_Log()
{
	travel_Map_State.recent_Observations = [];
	render_Travel_Map_Observations_Table();
	window.onbeforeunload = function(){return true};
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
			window.onbeforeunload = function(){return true};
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
		const def_Ph = String(time_Rules.min_Per_Load);
		m_Grid.innerHTML = Object.keys(DDO_TRAVEL_METHOD_LABELS).map(mk =>
		{
			const cur_V = (travel_Map_State.method_Costs && travel_Map_State.method_Costs[mk] !== undefined) ? String(travel_Map_State.method_Costs[mk]) : "";
			return "<div class = \"tm_Method_Item\"><span>" + escape_HTML_Attribute(DDO_TRAVEL_METHOD_LABELS[mk]) + "</span>"
				+ "<input type = \"number\" class = \"tm_Min_Input\" min = \"0\" max = \"10\" step = \"0.05\" value = \"" + escape_HTML_Attribute(cur_V) + "\" placeholder = \"" + escape_HTML_Attribute(def_Ph) + "\" onchange = \"on_Travel_Method_Cost_Changed('" + mk + "', this.value)\"></div>";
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
	stormreach_Teleporters: "ta_Stormreach_Teleporters",
	guild_Airship: "ta_Guild_Airship",
	teleport_Spell: "ta_Teleport_Spell",
	greater_Teleport: "ta_Greater_Teleport",
	marketplace_D12: "ta_Marketplace_D12",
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

function get_Active_Travel_Access_Config()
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

function get_Travel_Access_State_For_Save()
{
	return get_Active_Travel_Access_Config();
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
}

function on_Travel_Access_Settings_Changed()
{
	if(typeof filter_Table_Rows === "function")
	{
		filter_Table_Rows();
	}
	const pl_Modal = document.getElementById("planners_Modal");
	if(pl_Modal && pl_Modal.style.display !== "none")
	{
		render_Hub_Proximity_Tab();
	}
	window.onbeforeunload = function(){return true};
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
	window.onbeforeunload = function(){return true};
}

function on_VM_Proximity_Hub_Changed(val)
{
	proximity_Current_Hub = val || "auto";
	const sel = document.getElementById("pl_Prox_Current_Hub_Select");
	if(sel) { sel.value = proximity_Current_Hub; }
	filter_Table_Rows();
	const pl_Modal = document.getElementById("planners_Modal");
	if(pl_Modal && pl_Modal.style.display !== "none") { render_Hub_Proximity_Tab(); }
	window.onbeforeunload = function(){return true};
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
