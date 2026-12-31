/* DDO Audit live character tracking & adventure autocompletion */
let location_Retrieval_Interval_ID = "";
const PARTY_HOLD_WINDOW_MS = 5 * 60 * 1000;
let held_Party_Quests = new Map();
let active_Party_Quests = new Map();
let party_Quest_Start_Times = new Map();
let party_Member_Last_Location = new Map();
let active_Party_Quests_Bar_Hidden = false;
let active_Party_Bar_Ticker_ID = "";
let current_Adventure_Location_ID = "";
let current_Adventure_Start_Ms = 0;
let current_Self_Instance_Start_Ms = 0; // Player's OWN entry timestamp for active XP Potion & Guild Buff timers (distinct from first-party-member start!)
let current_Adventure_Started_By = "";
let active_Held_Return_Location_ID = "";
let current_Wilderness_Row_ID = "";
let last_Wilderness_Time_Entered_String = "";
let current_Character_Classes = [];

function parse_DDO_Timestamp_Ms(ts_Value, fallback_Ms)
{
	if(ts_Value !== null && ts_Value !== undefined && ts_Value !== "")
	{
		const parsed = Date.parse(ts_Value);
		if(Number.isFinite(parsed))
		{
			return parsed;
		}
	}
	return Number.isFinite(fallback_Ms) ? fallback_Ms : Date.now();
}

function get_Min_Completion_Time_Minutes()
{
	if(!time_Update_Min_Minutes_Input_Box_Element)
	{
		return 0.5;
	}
	const raw = String(time_Update_Min_Minutes_Input_Box_Element.value ?? "").trim();
	if(raw === "")
	{
		return 0.5;
	}
	const val = Number(raw);
	return (Number.isFinite(val) && val >= 0) ? val : 0.5;
}

function get_Time_Update_Within_Pct()
{
	if(!time_Update_Within_Pct_Input_Box_Element)
	{
		return 100;
	}
	const raw = String(time_Update_Within_Pct_Input_Box_Element.value ?? "").trim();
	if(raw === "")
	{
		return 100;
	}
	const val = Number(raw);
	return (Number.isFinite(val) && val >= 0) ? val : 100;
}

function is_Any_Other_Party_Member_In_Location(loc_Key)
{
	for(const entry of party_Member_Last_Location.values())
	{
		if(entry && entry.loc_Key === loc_Key)
		{
			return true;
		}
	}
	return false;
}

const DDO_AUDIT_WILDERNESS_ALIASES = {
	"Lamordia": "Land of Lamordia",
	"The Land of Barovia": "Barovia",
	"Restless Isles": "The Restless Isles",
	"Vale of Twilight": "The Vale of Twilight",
	"Darklake": "The Darklake"
};

function resolve_Wilderness_Row_Index_For_Location_ID(raw_Loc_ID)
{
	if(raw_Loc_ID === null || raw_Loc_ID === undefined || raw_Loc_ID === "")
	{
		return undefined;
	}
	let area_Name = DDO_Audit_Location_ID_To_Area_Name_Map.get(raw_Loc_ID);
	if(!area_Name)
	{
		const num_ID = Number(raw_Loc_ID);
		if(Number.isFinite(num_ID)) { area_Name = DDO_Audit_Location_ID_To_Area_Name_Map.get(num_ID); }
	}
	if(!area_Name) { return undefined; }
	const mapped = DDO_AUDIT_WILDERNESS_ALIASES[area_Name] || area_Name;
	const cand_Names = [mapped + " (Wilderness)", area_Name + " (Wilderness)"];
	for(let i = 0; i < cand_Names.length; i++)
	{
		const idx = resolve_Tracked_Adventure_Row_Index(cand_Names[i]);
		if(idx !== undefined && table_Body_Array[idx] && table_Body_Array[idx].adventure_Type === "Adventure Area")
		{
			return idx;
		}
	}
	return undefined;
}

function record_Wilderness_Visit_Exit(exit_Timestamp_Str)
{
	if(current_Wilderness_Row_ID === "" || last_Wilderness_Time_Entered_String === "")
	{
		return;
	}
	const spent_Minutes = Number(((new Date(exit_Timestamp_Str) - new Date(last_Wilderness_Time_Entered_String)) / 60000).toFixed(3));
	if(Number.isFinite(spent_Minutes) && spent_Minutes >= 0.05 && spent_Minutes < 480 && typeof record_Active_Instance_Time === "function")
	{
		const w_Row_Ref = row_ID_To_Index_Map.has(current_Wilderness_Row_ID) ? table_Body_Array[row_ID_To_Index_Map.get(current_Wilderness_Row_ID)] : null;
		record_Active_Instance_Time("wilderness", w_Row_Ref ? w_Row_Ref.adventure_Name : "Wilderness", spent_Minutes);
	}
	const mode = time_Update_Mode_Dropdown_Element ? time_Update_Mode_Dropdown_Element.value : "on";
	if(mode !== "off" && mode !== "none" && Number.isFinite(spent_Minutes) && spent_Minutes >= 0.05 && spent_Minutes < 480)
	{
		const w_Idx = row_ID_To_Index_Map.get(current_Wilderness_Row_ID);
		if(w_Idx !== undefined && table_Body_Array[w_Idx] && table_Row_Elements[w_Idx])
		{
			const row = table_Body_Array[w_Idx];
			const existing = Number(row.base_Time[active_Timing_Profile_Name] || 0);
			const base_Ref = BASE_ROWS_BY_ID.get(current_Wilderness_Row_ID);
			const default_Placeholder = (base_Ref && base_Ref.base_Time) ? Number(base_Ref.base_Time.Default ?? 0) : 0;
			let new_Total;
			if(row.wilderness_Time_Tracked === true)
			{
				new_Total = Number((existing + spent_Minutes).toFixed(3));
			}
			else if(existing === default_Placeholder && default_Placeholder > 0)
			{
				new_Total = spent_Minutes;
			}
			else
			{
				new_Total = Number((existing + spent_Minutes).toFixed(3));
			}
			row.wilderness_Time_Tracked = true;
			const new_Total_Text = new_Total.toFixed(3);
			table_Row_Elements[w_Idx].children[column_Name_To_Array_Index.base_Time].textContent = new_Total_Text;
			table_Data_Changed(w_Idx, column_Name_To_Array_Index.base_Time);
			table_Row_Elements[w_Idx].children[column_Name_To_Array_Index.notes].textContent = table_Row_Elements[w_Idx].children[column_Name_To_Array_Index.notes].textContent + " Wilderness time +" + spent_Minutes.toFixed(3) + "m (total: " + new_Total_Text + "m).";
			table_Data_Changed(w_Idx, column_Name_To_Array_Index.notes);
		}
	}
	current_Wilderness_Row_ID = "";
	last_Wilderness_Time_Entered_String = "";
	current_Self_Instance_Start_Ms = 0;
	if(typeof sync_Live_Active_Time_Ticker === "function") { sync_Live_Active_Time_Ticker(); }
	if(typeof update_Live_Active_Time_UI === "function") { update_Live_Active_Time_UI(); }
}

function get_Adventure_Name_For_Location_ID(raw_Loc_ID)
{
	if(raw_Loc_ID === null || raw_Loc_ID === undefined || raw_Loc_ID === "")
	{
		return "";
	}
	if(DDO_Audit_Location_ID_To_Adventure_Name_Map.has(raw_Loc_ID))
	{
		return DDO_Audit_Location_ID_To_Adventure_Name_Map.get(raw_Loc_ID);
	}
	const num_ID = Number(raw_Loc_ID);
	if(Number.isFinite(num_ID) && DDO_Audit_Location_ID_To_Adventure_Name_Map.has(num_ID))
	{
		return DDO_Audit_Location_ID_To_Adventure_Name_Map.get(num_ID);
	}
	return "";
}

function format_Countdown_Min_Sec(remaining_Ms)
{
	const rem_Sec = Math.max(0, Math.ceil(remaining_Ms / 1000));
	const rm = Math.floor(rem_Sec / 60);
	const rs = rem_Sec % 60;
	return rm + "m " + String(rs).padStart(2, "0") + "s";
}

function sync_Active_Party_Bar_Ticker()
{
	let needs_Tick = false;
	for(const entry of active_Party_Quests.values())
	{
		if(entry && (entry.status === "waiting" || entry.start_Ms > 0)) { needs_Tick = true; break; }
	}
	if(!needs_Tick)
	{
		for(const entry of held_Party_Quests.values())
		{
			if(entry && (entry.status === "waiting_for_party" || entry.quest_Start_Ms > 0)) { needs_Tick = true; break; }
		}
	}
	if(needs_Tick && active_Party_Bar_Ticker_ID === "")
	{
		active_Party_Bar_Ticker_ID = setInterval(function()
		{
			if(typeof document !== "undefined" && document.hidden) { return; }
			const now_Ms = Date.now();
			for(const [loc_Key, entry] of Array.from(active_Party_Quests.entries()))
			{
				if(entry.status === "waiting" && now_Ms >= entry.expires_At_Ms)
				{
					active_Party_Quests.delete(loc_Key);
					if(current_Adventure_Location_ID !== loc_Key && !held_Party_Quests.has(loc_Key) && !is_Any_Other_Party_Member_In_Location(loc_Key))
					{
						party_Quest_Start_Times.delete(loc_Key);
					}
				}
			}
			for(const [loc_Key, entry] of Array.from(held_Party_Quests.entries()))
			{
				if(entry.status === "waiting_for_party" && (now_Ms - entry.left_At_Ms) > PARTY_HOLD_WINDOW_MS)
				{
					held_Party_Quests.delete(loc_Key);
					if(current_Adventure_Location_ID !== loc_Key && !active_Party_Quests.has(loc_Key) && !is_Any_Other_Party_Member_In_Location(loc_Key))
					{
						party_Quest_Start_Times.delete(loc_Key);
					}
				}
			}
			update_Held_Party_Quests_Status_UI();
			render_Active_Party_Quests_Bar();
			if(active_Party_Quests.size === 0 && held_Party_Quests.size === 0)
			{
				clearInterval(active_Party_Bar_Ticker_ID);
				active_Party_Bar_Ticker_ID = "";
			}
		}, 1000);
	}
	else if(!needs_Tick && active_Party_Bar_Ticker_ID !== "")
	{
		clearInterval(active_Party_Bar_Ticker_ID);
		active_Party_Bar_Ticker_ID = "";
	}
}

function render_Active_Party_Quests_Bar()
{
	if(!active_Party_Quests_Bar_Element || !active_Party_Quests_List_Element)
	{
		return;
	}
	const all_Keys = new Set();
	for(const k of active_Party_Quests.keys()) { all_Keys.add(k); }
	for(const k of held_Party_Quests.keys()) { all_Keys.add(k); }

	if(all_Keys.size === 0 || active_Party_Quests_Bar_Hidden)
	{
		active_Party_Quests_Bar_Element.style.display = "none";
		active_Party_Quests_List_Element.innerHTML = "";
		if(typeof update_Sticky_Header_Offset === "function") { update_Sticky_Header_Offset(); }
		sync_Active_Party_Bar_Ticker();
		return;
	}

	const now_Ms = Date.now();
	const pills = [];
	for(const loc_Key of all_Keys)
	{
		const apq = active_Party_Quests.get(loc_Key);
		const held = held_Party_Quests.get(loc_Key);
		const adv_Name = (held && held.adventure_Name) || (apq && apq.adventure_Name) || "Quest";
		const row_ID = (held && held.row_ID) || (apq && apq.row_ID) || "";
		let pill_Cls = "apq_Pill";
		let status_Text = "";

		if(held && held.status === "returned_ready")
		{
			pill_Cls += " is_Held_Return";
			status_Text = "Returned — logs Elite/max on exit";
		}
		else if(held && held.status === "party_holding")
		{
			pill_Cls += " is_Held_Return";
			const who = (apq && Array.isArray(apq.members_Inside) && apq.members_Inside.length > 0)
				? (" (" + apq.members_Inside.join(", ") + ")")
				: "";
			status_Text = "Party holding" + who + " — logs Elite/max on return";
		}
		else if(apq && apq.status === "occupied")
		{
			pill_Cls += " is_Occupied";
			const who = (Array.isArray(apq.members_Inside) && apq.members_Inside.length > 0)
				? apq.members_Inside.join(", ")
				: "Party inside";
			status_Text = "Party inside: " + who;
		}
		else if(held && held.status === "waiting_for_party")
		{
			pill_Cls += " is_Waiting";
			status_Text = "You left early · waiting for party (" + format_Countdown_Min_Sec(held.left_At_Ms + PARTY_HOLD_WINDOW_MS - now_Ms) + ")";
		}
		else if(apq)
		{
			pill_Cls += " is_Waiting";
			const who_Opened = apq.last_Refreshed_By || apq.opened_By || "Party";
			status_Text = "Opened by " + who_Opened + " · " + format_Countdown_Min_Sec(apq.expires_At_Ms - now_Ms);
		}

		const safe_Key = escape_HTML_Attribute(loc_Key).replace(/'/g, "\\'");
		const safe_Row_ID = escape_HTML_Attribute(row_ID).replace(/'/g, "\\'");
		const safe_Name_Js = escape_HTML_Attribute(adv_Name).replace(/'/g, "\\'");
		pills.push(
			"<span class = \"" + pill_Cls + "\">"
			+ "<button type = \"button\" class = \"apq_Quest_Link\" onclick = \"scroll_To_And_Highlight_Quest_Row('" + safe_Row_ID + "', '" + safe_Name_Js + "')\" title = \"Jump to quest in table\">" + escape_HTML_Attribute(adv_Name) + "</button>"
			+ "<span class = \"apq_Status_Text\">" + escape_HTML_Attribute(status_Text) + "</span>"
			+ "<button type = \"button\" class = \"apq_Dismiss_Btn\" onclick = \"dismiss_Active_Party_Quest('" + safe_Key + "')\" title = \"Dismiss active quest\">✕</button>"
			+ "</span>"
		);
	}

	active_Party_Quests_List_Element.innerHTML = pills.join("");
	active_Party_Quests_Bar_Element.style.display = "flex";
	if(typeof update_Sticky_Header_Offset === "function") { update_Sticky_Header_Offset(); }
	sync_Active_Party_Bar_Ticker();
}

function dismiss_Active_Party_Quest(loc_Key)
{
	active_Party_Quests.delete(loc_Key);
	held_Party_Quests.delete(loc_Key);
	if(current_Adventure_Location_ID !== loc_Key)
	{
		party_Quest_Start_Times.delete(loc_Key);
	}
	if(active_Held_Return_Location_ID === loc_Key)
	{
		active_Held_Return_Location_ID = "";
	}
	update_Held_Party_Quests_Status_UI();
	render_Active_Party_Quests_Bar();
}

function hide_Active_Party_Quests_Bar()
{
	active_Party_Quests_Bar_Hidden = true;
	render_Active_Party_Quests_Bar();
}

function show_Active_Party_Quests_Bar()
{
	active_Party_Quests_Bar_Hidden = false;
	render_Active_Party_Quests_Bar();
}

function clear_All_Active_Party_Quests()
{
	active_Party_Quests.clear();
	held_Party_Quests.clear();
	for(const loc_Key of Array.from(party_Quest_Start_Times.keys()))
	{
		if(loc_Key !== current_Adventure_Location_ID)
		{
			party_Quest_Start_Times.delete(loc_Key);
		}
	}
	active_Held_Return_Location_ID = "";
	update_Held_Party_Quests_Status_UI();
	render_Active_Party_Quests_Bar();
}

function clear_Active_Party_Quest_For_Row(row)
{
	if(!row) { return; }
	const target_ID = get_Row_ID(row);
	const target_Name = String(row.adventure_Name || "");
	let removed = false;
	for(const [loc_Key, entry] of Array.from(active_Party_Quests.entries()))
	{
		if((entry.row_ID && entry.row_ID === target_ID) || (target_Name && entry.adventure_Name === target_Name))
		{
			active_Party_Quests.delete(loc_Key);
			if(loc_Key !== current_Adventure_Location_ID)
			{
				party_Quest_Start_Times.delete(loc_Key);
			}
			removed = true;
		}
	}
	if(removed)
	{
		render_Active_Party_Quests_Bar();
	}
}

function update_Party_Member_Quest_Tracking(group, group_Fetch_Succeeded, self_Name, self_ID, new_Loc_Key, poll_Now_Ms, server_Now_Ms)
{
	if(!group_Fetch_Succeeded)
	{
		return;
	}
	const effective_Server_Ms = Number.isFinite(server_Now_Ms) ? server_Now_Ms : poll_Now_Ms;
	const self_Lower = String(self_Name || "").toLowerCase();
	const self_ID_Str = (self_ID !== null && self_ID !== undefined) ? String(self_ID) : "";
	const current_Others = new Map();
	if(group && group.data && typeof group.data === "object")
	{
		const member_Keys = Object.keys(group.data);
		for(let i = 0; i < member_Keys.length; i++)
		{
			const m = group.data[member_Keys[i]];
			if(!m || m.location_id === null || m.location_id === undefined) { continue; }
			const m_ID_Str = String(m.id ?? member_Keys[i] ?? "");
			if(self_ID_Str && (String(member_Keys[i]) === self_ID_Str || m_ID_Str === self_ID_Str)) { continue; }
			if(self_Lower && String(m.name || "").toLowerCase() === self_Lower) { continue; }
			const m_Key = m_ID_Str || String(m.name || member_Keys[i]);
			const m_Loc_Key = String(m.location_id);
			const adv_Name = get_Adventure_Name_For_Location_ID(m.location_id);
			current_Others.set(m_Key, {
				name: String(m.name || "Party Member"),
				loc_ID: m.location_id,
				loc_Key: m_Loc_Key,
				is_Quest: adv_Name !== "",
				adventure_Name: adv_Name
			});
		}
	}

	const min_Time_Threshold = get_Min_Completion_Time_Minutes();
	const refreshed_On_This_Tick = new Set();

	// 1. Check previous party member locations for quest exits
	for(const [m_Key, prev] of Array.from(party_Member_Last_Location.entries()))
	{
		const curr = current_Others.get(m_Key);
		if(prev.is_Quest && (!curr || curr.loc_Key !== prev.loc_Key))
		{
			const stay_Min = (poll_Now_Ms - prev.entered_At_Ms) / 60000;
			if(min_Time_Threshold > 0 && stay_Min < min_Time_Threshold)
			{
				// Party member entered and left before minimum completion time -> flag quest active for 5 minutes
				const existing = active_Party_Quests.get(prev.loc_Key);
				if(existing)
				{
					existing.expires_At_Ms = poll_Now_Ms + PARTY_HOLD_WINDOW_MS;
					existing.last_Refreshed_By = prev.name;
					existing.had_Long_Stay_Exit = false;
				}
				else
				{
					const r_Idx = resolve_Tracked_Adventure_Row_Index(prev.adventure_Name);
					const r_ID = (r_Idx !== undefined && table_Body_Array[r_Idx]) ? get_Row_ID(table_Body_Array[r_Idx]) : "";
					active_Party_Quests.set(prev.loc_Key, {
						location_ID: prev.loc_Key,
						adventure_Name: prev.adventure_Name,
						row_ID: r_ID,
						status: "waiting",
						opened_By: prev.name,
						last_Refreshed_By: prev.name,
						opened_At_Ms: poll_Now_Ms,
						expires_At_Ms: poll_Now_Ms + PARTY_HOLD_WINDOW_MS,
						members_Inside: [],
						had_Party_Enter_After_Flag: false,
						had_Long_Stay_Exit: false
					});
				}
				refreshed_On_This_Tick.add(prev.loc_Key);
				active_Party_Quests_Bar_Hidden = false;
			}
			else if(active_Party_Quests.has(prev.loc_Key))
			{
				active_Party_Quests.get(prev.loc_Key).had_Long_Stay_Exit = true;
			}
		}
		if(!curr)
		{
			party_Member_Last_Location.delete(m_Key);
		}
	}

	// 2. Check current party members for quest entries (anchors first-party start timer & refreshes active quest timers)
	for(const [m_Key, curr] of current_Others.entries())
	{
		const prev = party_Member_Last_Location.get(m_Key);
		if(curr.is_Quest && (!prev || prev.loc_Key !== curr.loc_Key))
		{
			if(!party_Quest_Start_Times.has(curr.loc_Key))
			{
				party_Quest_Start_Times.set(curr.loc_Key, {
					start_Ms: effective_Server_Ms,
					started_By: curr.name,
					adventure_Name: curr.adventure_Name
				});
			}
			if(active_Party_Quests.has(curr.loc_Key))
			{
				const entry = active_Party_Quests.get(curr.loc_Key);
				entry.expires_At_Ms = poll_Now_Ms + PARTY_HOLD_WINDOW_MS;
				entry.last_Refreshed_By = curr.name;
				entry.had_Party_Enter_After_Flag = true;
				entry.had_Long_Stay_Exit = false;
				refreshed_On_This_Tick.add(curr.loc_Key);
			}
			party_Member_Last_Location.set(m_Key, Object.assign({}, curr, { entered_At_Ms: poll_Now_Ms }));
		}
		else if(!prev || prev.loc_Key !== curr.loc_Key)
		{
			party_Member_Last_Location.set(m_Key, Object.assign({}, curr, { entered_At_Ms: poll_Now_Ms }));
		}
	}

	// 3. Reconcile occupancy & expiration for all flagged active party quests
	const occupied_Quest_Locs = new Set();
	for(const curr of current_Others.values())
	{
		if(curr.is_Quest)
		{
			occupied_Quest_Locs.add(curr.loc_Key);
		}
	}
	for(const [loc_Key, entry] of Array.from(active_Party_Quests.entries()))
	{
		const inside_Names = [];
		for(const curr of current_Others.values())
		{
			if(curr.loc_Key === loc_Key)
			{
				inside_Names.push(curr.name);
			}
		}
		const self_Inside = (new_Loc_Key === loc_Key);
		if(inside_Names.length > 0)
		{
			entry.status = "occupied";
			entry.members_Inside = self_Inside ? inside_Names.concat(["You"]) : inside_Names;
			entry.expires_At_Ms = poll_Now_Ms + PARTY_HOLD_WINDOW_MS;
		}
		else if(self_Inside)
		{
			entry.status = "occupied";
			entry.members_Inside = ["You"];
			entry.expires_At_Ms = poll_Now_Ms + PARTY_HOLD_WINDOW_MS;
		}
		else
		{
			entry.members_Inside = [];
			if(entry.status === "occupied")
			{
				if(refreshed_On_This_Tick.has(loc_Key) && !entry.had_Long_Stay_Exit)
				{
					entry.status = "waiting";
				}
				else
				{
					// All party members have left the quest -> clear active flag
					active_Party_Quests.delete(loc_Key);
				}
			}
			else if(poll_Now_Ms >= entry.expires_At_Ms)
			{
				active_Party_Quests.delete(loc_Key);
			}
		}
	}

	// 4. Clean up party_Quest_Start_Times once everyone has left and quest is neither active nor held
	for(const loc_Key of Array.from(party_Quest_Start_Times.keys()))
	{
		if(!occupied_Quest_Locs.has(loc_Key) && new_Loc_Key !== loc_Key && !active_Party_Quests.has(loc_Key) && !held_Party_Quests.has(loc_Key))
		{
			party_Quest_Start_Times.delete(loc_Key);
		}
	}
}

function update_Held_Party_Quests_Status_UI()
{
	if(!held_Party_Quests_Status_Element)
	{
		return;
	}
	if(held_Party_Quests.size === 0)
	{
		held_Party_Quests_Status_Element.textContent = "None";
		return;
	}
	const now_Ms = Date.now();
	const parts = [];
	for(const entry of held_Party_Quests.values())
	{
		if(entry.status === "returned_ready")
		{
			parts.push(entry.adventure_Name + " (returned — logs Elite/max on exit)");
		}
		else if(entry.status === "party_holding")
		{
			parts.push(entry.adventure_Name + " (party holding)");
		}
		else
		{
			const rem_Sec = Math.max(0, Math.ceil((entry.left_At_Ms + PARTY_HOLD_WINDOW_MS - now_Ms) / 1000));
			const rm = Math.floor(rem_Sec / 60);
			const rs = rem_Sec % 60;
			parts.push(entry.adventure_Name + " (waiting for party, " + rm + "m " + String(rs).padStart(2, "0") + "s)");
		}
	}
	held_Party_Quests_Status_Element.textContent = parts.join(" · ");
}

function get_Other_Party_Location_IDs(group, self_Name, self_ID = null)
{
	const locs = new Set();
	if(!group || !group.data || typeof group.data !== "object")
	{
		return locs;
	}
	const self_Lower = String(self_Name || "").toLowerCase();
	const self_ID_Str = (self_ID !== null && self_ID !== undefined) ? String(self_ID) : "";
	const member_Keys = Object.keys(group.data);
	for(let i = 0; i < member_Keys.length; i++)
	{
		const m = group.data[member_Keys[i]];
		if(!m || m.location_id === null || m.location_id === undefined) { continue; }
		if(self_ID_Str && (String(member_Keys[i]) === self_ID_Str || String(m.id ?? "") === self_ID_Str)) { continue; }
		if(self_Lower && String(m.name || "").toLowerCase() === self_Lower) { continue; }
		locs.add(String(m.location_id));
	}
	return locs;
}

let _loc_Poll_Timeout_ID = null;
let _loc_Poll_In_Flight = false;
let _loc_Poll_Abort_Ctrl = null;
let _loc_Visibility_Bound = false;

function _stop_Location_Poll_Loop()
{
	if(_loc_Poll_Timeout_ID !== null) { clearTimeout(_loc_Poll_Timeout_ID); _loc_Poll_Timeout_ID = null; }
	if(_loc_Poll_Abort_Ctrl) { try { _loc_Poll_Abort_Ctrl.abort(); } catch(e) {} _loc_Poll_Abort_Ctrl = null; }
	if(location_Retrieval_Interval_ID !== "" && location_Retrieval_Interval_ID !== "active")
	{
		clearInterval(location_Retrieval_Interval_ID);
	}
	location_Retrieval_Interval_ID = "";
	_loc_Poll_In_Flight = false;
}

function _schedule_Next_Location_Poll(delay_Ms = 4000)
{
	if(location_Retrieval_Interval_ID === "") { return; }
	if(_loc_Poll_Timeout_ID !== null) { clearTimeout(_loc_Poll_Timeout_ID); }
	_loc_Poll_Timeout_ID = setTimeout(function()
	{
		_loc_Poll_Timeout_ID = null;
		if(location_Retrieval_Interval_ID === "") { return; }
		if(typeof document !== "undefined" && document.hidden)
		{
			_schedule_Next_Location_Poll(4000);
			return;
		}
		retrieve_Character_Location();
	}, delay_Ms);
}

function _ensure_Audit_Visibility_Listener()
{
	if(_loc_Visibility_Bound || typeof document === "undefined") { return; }
	_loc_Visibility_Bound = true;
	document.addEventListener("visibilitychange", function()
	{
		if(!document.hidden)
		{
			if(location_Retrieval_Interval_ID !== "" && !_loc_Poll_In_Flight)
			{
				retrieve_Character_Location();
			}
			if(typeof live_LFM_Interval_ID !== "undefined" && live_LFM_Interval_ID !== "")
			{
				poll_Live_LFMs_Now(false);
			}
		}
	});
}

function failed_Location_Retrieval(error_Message, disable_Checks)
{
	if(disable_Checks === true)
	{
		_stop_Location_Poll_Loop();
		autocomplete_Adventures_On_Exit_Checkbox_Element.checked = false;
		held_Party_Quests.clear();
		active_Party_Quests.clear();
		party_Quest_Start_Times.clear();
		party_Member_Last_Location.clear();
		current_Adventure_Location_ID = "";
		current_Adventure_Start_Ms = 0;
		current_Self_Instance_Start_Ms = 0;
		current_Adventure_Started_By = "";
		active_Held_Return_Location_ID = "";
		current_Wilderness_Row_ID = "";
		last_Wilderness_Time_Entered_String = "";
		update_Held_Party_Quests_Status_UI();
		render_Active_Party_Quests_Bar();
		if(typeof sync_Live_Active_Time_Ticker === "function") { sync_Live_Active_Time_Ticker(); }
		if(typeof update_Live_Active_Time_UI === "function") { update_Live_Active_Time_UI(); }
	}
	autocomplete_Adventures_Error_Message_Element.innerText = error_Message;
	const was_Live_Loaded = Boolean(typeof has_Live_Character_Loaded !== "undefined" && has_Live_Character_Loaded);
	has_Live_Character_Loaded = false;
	current_Character_Name_Element.textContent = "-";
	current_Character_Level_Element.textContent = "-";
	highest_Level_Of_Group_Members_Element.textContent = "-";
	if(was_Live_Loaded || highest_Level_Of_Group_Members !== 1 || current_Character_Level !== 1 || current_Character_Classes.length > 0)
	{
		current_Character_Level = 1;
		highest_Level_Of_Group_Members = 1;
		current_Character_Classes = [];
		on_Level_Settings_Changed();
	}
	last_Quest_Exit_Timestamp = null;
//		current_Group_Size_Element.textContent = "-";
	current_Adventure_Element.textContent = "None";
	current_Location_Element.textContent = "Unknown Location";
	const had_Live_Loc = (last_Location_Entered_String !== "" || is_Tracked_Character_Online === true);
	last_Location_Entered_String = "";
	is_Tracked_Character_Online = false;
	last_Public_Travel_Node = "";
	prev_Public_Entry_Portal = "";
	last_Public_Node_Arrived_Ms = 0;
	last_Public_Node_Arrival_Kind = "";
	if(typeof on_Live_Quest_Exited_Update_Hub_Map === "function")
	{
		on_Live_Quest_Exited_Update_Hub_Map("");
	}
	if(had_Live_Loc && typeof rebuild_Hub_Proximity_Cache === "function" && typeof proximity_Current_Hub !== "undefined" && proximity_Current_Hub === "auto")
	{
		filter_Table_Rows();
	}
	if(typeof sync_View_Mode_Quick_Bar === "function") { sync_View_Mode_Quick_Bar(); }
	if(typeof sync_Map_Quick_Audit_UI === "function") { sync_Map_Quick_Audit_UI(); }
}

let _last_Tracked_Audit_Identity = "";

function reset_Live_Tracking_Session_State()
{
	last_Location_ID_Entered = "";
	last_Location_Entered_String = "";
	is_Tracked_Character_Online = false;
	current_Adventure_Entered_String = "";
	last_Adventure_Time_Entered_String = "";
	if(typeof current_Adventure_Start_Ms !== "undefined") { current_Adventure_Start_Ms = 0; }
	if(typeof current_Wilderness_Row_ID !== "undefined") { current_Wilderness_Row_ID = ""; }
	if(typeof current_Wilderness_Start_Ms !== "undefined") { current_Wilderness_Start_Ms = 0; }
	if(typeof active_Held_Return_Location_ID !== "undefined") { active_Held_Return_Location_ID = ""; }
	if(typeof held_Party_Quests !== "undefined" && held_Party_Quests && typeof held_Party_Quests.clear === "function") { held_Party_Quests.clear(); }
	if(typeof active_Party_Quests !== "undefined" && active_Party_Quests && typeof active_Party_Quests.clear === "function") { active_Party_Quests.clear(); }
	if(typeof party_Quest_Start_Times !== "undefined" && party_Quest_Start_Times && typeof party_Quest_Start_Times.clear === "function") { party_Quest_Start_Times.clear(); }
	if(typeof hub_Map_Live_Inside_Quest !== "undefined") { hub_Map_Live_Inside_Quest = null; }
}

function sync_Map_Quick_Audit_UI()
{
	const srv_Sel = document.getElementById("hm_Audit_Server_Select");
	const chr_Inp = document.getElementById("hm_Audit_Char_Input");
	const trk_Btn = document.getElementById("hm_Audit_Track_Btn");
	const st_El   = document.getElementById("hm_Audit_Quick_Status");
	if(srv_Sel && server_Dropdown_Menu_Element && srv_Sel.value !== server_Dropdown_Menu_Element.value)
	{
		srv_Sel.value = server_Dropdown_Menu_Element.value;
	}
	if(chr_Inp && character_Name_Input_Box_Element && document.activeElement !== chr_Inp && chr_Inp.value !== character_Name_Input_Box_Element.value)
	{
		chr_Inp.value = character_Name_Input_Box_Element.value;
	}
	const is_Active = Boolean(location_Retrieval_Interval_ID !== "");
	if(trk_Btn)
	{
		trk_Btn.classList.toggle("is_Tracking", is_Active);
		trk_Btn.textContent = is_Active ? "● Live" : "Track";
		trk_Btn.title = is_Active ? "Live DDO Audit tracking active — click to stop" : "Start live DDO Audit tracking & auto-jump to your current map";
	}
	if(st_El)
	{
		const err_Txt = (autocomplete_Adventures_Error_Message_Element && autocomplete_Adventures_Error_Message_Element.innerText) ? autocomplete_Adventures_Error_Message_Element.innerText.trim() : "";
		if(is_Active && typeof is_Tracked_Character_Online !== "undefined" && is_Tracked_Character_Online)
		{
			const loc_Txt = (current_Adventure_Element && current_Adventure_Element.textContent && current_Adventure_Element.textContent !== "None")
				? current_Adventure_Element.textContent
				: ((current_Location_Element && current_Location_Element.textContent && current_Location_Element.textContent !== "Unknown Location") ? current_Location_Element.textContent : "Online");
			st_El.classList.remove("is_Error");
			st_El.textContent = loc_Txt;
			st_El.title = "Live DDO Audit location: " + loc_Txt;
			st_El.style.display = "inline-block";
		}
		else if(err_Txt)
		{
			st_El.classList.add("is_Error");
			st_El.textContent = "Offline / Check Name";
			st_El.title = err_Txt;
			st_El.style.display = "inline-block";
		}
		else
		{
			st_El.classList.remove("is_Error");
			st_El.textContent = "";
			st_El.style.display = "none";
		}
	}
}

function on_Autocomplete_Options_Identity_Changed(server_Changed)
{
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	const cur_Ident = String((server_Dropdown_Menu_Element && server_Dropdown_Menu_Element.value) || "") + "|" + String((character_Name_Input_Box_Element && character_Name_Input_Box_Element.value) || "").trim().toLowerCase();
	if(server_Changed)
	{
		if(location_Retrieval_Interval_ID !== "" && cur_Ident !== _last_Tracked_Audit_Identity)
		{
			reset_Live_Tracking_Session_State();
			_last_Tracked_Audit_Identity = cur_Ident;
			retrieve_Character_Location();
		}
		if(typeof live_LFM_Interval_ID !== "undefined" && live_LFM_Interval_ID !== "" && typeof poll_Live_LFMs_Now === "function")
		{
			poll_Live_LFMs_Now(false);
		}
	}
	if(typeof sync_View_Mode_Quick_Bar === "function") { sync_View_Mode_Quick_Bar(); }
	sync_Map_Quick_Audit_UI();
}

function on_Map_Quick_Audit_Server_Changed(server_Val)
{
	const prev_Srv = server_Dropdown_Menu_Element ? server_Dropdown_Menu_Element.value : "";
	if(server_Dropdown_Menu_Element && server_Val)
	{
		server_Dropdown_Menu_Element.value = server_Val;
	}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(server_Val && server_Val !== prev_Srv)
	{
		if(location_Retrieval_Interval_ID !== "")
		{
			reset_Live_Tracking_Session_State();
			_last_Tracked_Audit_Identity = server_Val + "|" + String((character_Name_Input_Box_Element && character_Name_Input_Box_Element.value) || "").trim().toLowerCase();
			retrieve_Character_Location();
		}
		if(typeof live_LFM_Interval_ID !== "undefined" && live_LFM_Interval_ID !== "" && typeof poll_Live_LFMs_Now === "function")
		{
			poll_Live_LFMs_Now(false);
		}
	}
	if(typeof sync_View_Mode_Quick_Bar === "function") { sync_View_Mode_Quick_Bar(); }
	sync_Map_Quick_Audit_UI();
}

function on_Map_Quick_Audit_Name_Changed(name_Val)
{
	if(character_Name_Input_Box_Element)
	{
		character_Name_Input_Box_Element.value = String(name_Val || "");
	}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof sync_View_Mode_Quick_Bar === "function") { sync_View_Mode_Quick_Bar(); }
}

function on_Map_Quick_Audit_Toggle_Track(force_Start)
{
	const chr_Inp = document.getElementById("hm_Audit_Char_Input");
	if(chr_Inp && character_Name_Input_Box_Element)
	{
		const trimmed = chr_Inp.value.trim();
		chr_Inp.value = trimmed;
		character_Name_Input_Box_Element.value = trimmed;
	}
	const srv_Sel = document.getElementById("hm_Audit_Server_Select");
	if(srv_Sel && server_Dropdown_Menu_Element)
	{
		server_Dropdown_Menu_Element.value = srv_Sel.value;
	}
	const cur_Ident = String((server_Dropdown_Menu_Element && server_Dropdown_Menu_Element.value) || "") + "|" + String((character_Name_Input_Box_Element && character_Name_Input_Box_Element.value) || "").trim().toLowerCase();
	const name_Ok = Boolean(character_Name_Input_Box_Element && character_Name_Input_Box_Element.value.trim().length > 0);
	const currently_On = Boolean(location_Retrieval_Interval_ID !== "");
	if(force_Start === true)
	{
		if(!name_Ok)
		{
			if(typeof show_Toast_Message === "function") { show_Toast_Message("Enter your DDO character name first to start live tracking.", 2400); }
			if(chr_Inp) { chr_Inp.focus(); }
			return;
		}
		if(typeof hub_Map_User_Locked_View_Layer !== "undefined") { hub_Map_User_Locked_View_Layer = false; }
		if(autocomplete_Adventures_On_Exit_Checkbox_Element) { autocomplete_Adventures_On_Exit_Checkbox_Element.checked = true; }
		if(!currently_On)
		{
			_last_Tracked_Audit_Identity = cur_Ident;
			toggle_Location_Retrieval();
		}
		else
		{
			if(_last_Tracked_Audit_Identity && _last_Tracked_Audit_Identity !== cur_Ident)
			{
				reset_Live_Tracking_Session_State();
			}
			_last_Tracked_Audit_Identity = cur_Ident;
			if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
			retrieve_Character_Location();
			sync_Map_Quick_Audit_UI();
		}
		return;
	}
	if(!currently_On && !name_Ok)
	{
		if(typeof show_Toast_Message === "function") { show_Toast_Message("Enter your DDO character name first to start live tracking.", 2400); }
		if(chr_Inp) { chr_Inp.focus(); }
		return;
	}
	if(!currently_On && typeof hub_Map_User_Locked_View_Layer !== "undefined")
	{
		hub_Map_User_Locked_View_Layer = false;
	}
	if(autocomplete_Adventures_On_Exit_Checkbox_Element)
	{
		autocomplete_Adventures_On_Exit_Checkbox_Element.checked = !currently_On;
	}
	toggle_Location_Retrieval();
}

function toggle_Location_Retrieval()
{
	if(location_Retrieval_Interval_ID === "")
	{
		autocomplete_Adventures_Error_Message_Element.textContent = "";
		_last_Tracked_Audit_Identity = String((server_Dropdown_Menu_Element && server_Dropdown_Menu_Element.value) || "") + "|" + String((character_Name_Input_Box_Element && character_Name_Input_Box_Element.value) || "").trim().toLowerCase();
		if(typeof hub_Map_User_Locked_View_Layer !== "undefined") { hub_Map_User_Locked_View_Layer = false; }
		location_Retrieval_Interval_ID = "active";
		_ensure_Audit_Visibility_Listener();
		retrieve_Character_Location();
	}
	else
	{
		failed_Location_Retrieval("", true);
	}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof sync_View_Mode_Quick_Bar === "function") { sync_View_Mode_Quick_Bar(); }
	sync_Map_Quick_Audit_UI();
}

let last_Location_ID_Entered = "";
let last_Location_Entered_String = "";
let is_Tracked_Character_Online = false;
let last_Public_Travel_Node = "";
let prev_Public_Entry_Portal = "";
let last_Public_Node_Arrived_Ms = 0;
let last_Public_Node_Arrival_Kind = "";

function get_Current_Live_Entry_Portal()
{
	return prev_Public_Entry_Portal || "";
}
let current_Adventure_Entered_String = "";
let last_Adventure_Time_Entered_String = "";
let last_Quest_Exit_Timestamp = null;
let last_Adventure_Time_In_Minutes = 0;
let current_Group_Size = 1;
let current_Adventure_Tier = "Heroic";
let adventure_Completion_Order = 1;
let retrieve_Character_Location_Error_Counter = 0;

function resolve_Tracked_Adventure_Row_Index(adventure_Name)
{
	let row_Index = adventure_Name_To_Table_Index_Map.get(current_Adventure_Tier + " " + adventure_Name);
	if(row_Index === undefined)
	{
		row_Index = adventure_Name_To_Table_Index_Map.get("Legendary " + adventure_Name);
	}
	if(row_Index === undefined)
	{
		row_Index = adventure_Name_To_Table_Index_Map.get("Epic " + adventure_Name);
	}
	if(row_Index === undefined)
	{
		row_Index = adventure_Name_To_Table_Index_Map.get("Heroic " + adventure_Name);
	}
	return row_Index;
}

function should_Update_Time(existing_Min, measured_Min, is_Travel = false)
{
	const mode = time_Update_Mode_Dropdown_Element ? time_Update_Mode_Dropdown_Element.value : "on";
	if(mode === "off" || mode === "none")
	{
		return false;
	}
	const meas = Number(measured_Min);
	const exist = Number(existing_Min);
	if(!Number.isFinite(meas))
	{
		return false;
	}
	if(is_Travel)
	{
		if(meas < 0.05 || meas > 30)
		{
			return false;
		}
	}
	else
	{
		const min_Min = get_Min_Completion_Time_Minutes();
		if(min_Min > 0 && meas < min_Min)
		{
			return false;
		}
	}
	if(exist <= 0)
	{
		return true;
	}
	if(meas >= exist)
	{
		return false;
	}
	const within_Pct = get_Time_Update_Within_Pct();
	return ((exist - meas) / exist) <= (within_Pct / 100);
}

async function retrieve_Character_Location()
{
	if(_loc_Poll_In_Flight) { return; }
	if(character_Name_Input_Box_Element.value === "")
	{
		failed_Location_Retrieval("Character name must be at least one character.", false);
		return;
	}
	_loc_Poll_In_Flight = true;
	const abort_Ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
	_loc_Poll_Abort_Ctrl = abort_Ctrl;
	const fetch_Timeout = abort_Ctrl ? setTimeout(function() { try { abort_Ctrl.abort(); } catch(e) {} }, 10000) : null;
	const fetch_Opts = abort_Ctrl ? { signal: abort_Ctrl.signal } : undefined;
	{
		const safe_Srv = encodeURIComponent(String(server_Dropdown_Menu_Element.value || "Cormyr").trim());
		const safe_Chr = encodeURIComponent(String(character_Name_Input_Box_Element.value || "").trim());
		const url = "https://api.ddoaudit.com/v1/characters/" + safe_Srv + "/" + safe_Chr;
		try
		{
			const response = await fetch(url, fetch_Opts);
			if(response.ok === false)
			{
				throw new Error(response.status);
			}
			const result = await response.json();
			let group = null;
			let group_Fetch_Succeeded = false;
			if(result.data.group_id !== null && result.data.group_id !== 0)
			{
				const group_Response = await fetch("https://api.ddoaudit.com/v1/characters/by-group-id/" + result.data.group_id, fetch_Opts);
				if(group_Response.ok === true)
				{
					group = await group_Response.json();
					group_Fetch_Succeeded = true;
				}
			}
			else
			{
				group_Fetch_Succeeded = true;
			}
			const other_Party_Locs = get_Other_Party_Location_IDs(group, result.data.name, result.data.id);
			const poll_Now_Ms = Date.now();
			const server_Now_Ms = parse_DDO_Timestamp_Ms(result.data.last_update, poll_Now_Ms);
			const prev_Character_Level = current_Character_Level;
			const prev_Live_Loaded = Boolean(typeof has_Live_Character_Loaded !== "undefined" && has_Live_Character_Loaded);
			const prev_Classes_Sig = JSON.stringify(current_Character_Classes || []);
			has_Live_Character_Loaded = true;
			const next_Char_Name = String(result.data.name || "");
			if(current_Character_Name_Element.textContent !== next_Char_Name) { current_Character_Name_Element.textContent = next_Char_Name; }
			current_Character_Level = result.data.total_level;
			const next_Lvl_Str = String(current_Character_Level);
			if(current_Character_Level_Element.textContent !== next_Lvl_Str) { current_Character_Level_Element.textContent = next_Lvl_Str; }
			if(Array.isArray(result.data.classes))
			{
				current_Character_Classes = result.data.classes
					.map(c => ({ name: String(c && (c.name || c.class_name || c.class) || "").trim(), level: Number(c && c.level || 0) }))
					.filter(c => c.name && c.level > 0);
			}
			const classes_Changed = (JSON.stringify(current_Character_Classes || []) !== prev_Classes_Sig);
			const new_Loc_Key = String(result.data.location_id ?? "");
			const prev_Loc_Key = String(last_Location_ID_Entered ?? "");

			// Pre-tick waiting quests before evaluating entry (handles party entry + character return in the same poll)
			for(const [h_Loc_Key, h_Entry] of Array.from(held_Party_Quests.entries()))
			{
				if(h_Entry.status === "waiting_for_party")
				{
					if(other_Party_Locs.has(h_Loc_Key) && (poll_Now_Ms - h_Entry.left_At_Ms) <= PARTY_HOLD_WINDOW_MS)
					{
						h_Entry.status = "party_holding";
						h_Entry.party_Entered_At_Ms = poll_Now_Ms;
					}
					else if((poll_Now_Ms - h_Entry.left_At_Ms) > PARTY_HOLD_WINDOW_MS)
					{
						held_Party_Quests.delete(h_Loc_Key);
						if(new_Loc_Key !== h_Loc_Key && !active_Party_Quests.has(h_Loc_Key) && !other_Party_Locs.has(h_Loc_Key))
						{
							party_Quest_Start_Times.delete(h_Loc_Key);
						}
					}
				}
			}

			if(last_Location_ID_Entered !== result.data.location_id)
			{
				if(current_Wilderness_Row_ID !== "" && last_Wilderness_Time_Entered_String !== "")
				{
					record_Wilderness_Visit_Exit(result.data.last_update);
				}
				const new_Area_Name_For_Map = DDO_Audit_Location_ID_To_Area_Name_Map.get(result.data.location_id) || "";
				let completed_Row_Index_For_Map = -1;
				let exited_Quest_For_Map = false;
				if(last_Adventure_Time_Entered_String !== "" && current_Adventure_Entered_String !== "")
				{
					exited_Quest_For_Map = true;
					// Log player's OWN active in-quest minutes toward Active Time Log / XP Potion / Guild Buff timers (even if early exit!)
					const self_Start_Ms = current_Self_Instance_Start_Ms > 0
						? current_Self_Instance_Start_Ms
						: parse_DDO_Timestamp_Ms(last_Adventure_Time_Entered_String, server_Now_Ms);
					const self_Spent_Min = Number(Math.max(0, (server_Now_Ms - self_Start_Ms) / 60000).toFixed(3));
					if(self_Spent_Min >= 0.05 && self_Spent_Min < 480 && typeof record_Active_Instance_Time === "function")
					{
						record_Active_Instance_Time("quest", current_Adventure_Entered_String, self_Spent_Min);
					}
					const quest_Start_Ms = (current_Adventure_Start_Ms > 0)
						? current_Adventure_Start_Ms
						: parse_DDO_Timestamp_Ms(last_Adventure_Time_Entered_String, server_Now_Ms);
					const measured_Minutes = Number(Math.max(0, (server_Now_Ms - quest_Start_Ms) / 60000).toFixed(3));
					last_Adventure_Time_In_Minutes = measured_Minutes.toFixed(3);
					const is_Returned_Held_Quest = (active_Held_Return_Location_ID !== "" && active_Held_Return_Location_ID === prev_Loc_Key);
					const held_Exit_Entry = is_Returned_Held_Quest ? held_Party_Quests.get(prev_Loc_Key) : null;
					let row_Index = (held_Exit_Entry && held_Exit_Entry.row_ID && row_ID_To_Index_Map.has(held_Exit_Entry.row_ID))
						? row_ID_To_Index_Map.get(held_Exit_Entry.row_ID)
						: resolve_Tracked_Adventure_Row_Index(current_Adventure_Entered_String);
					const min_Time_Threshold = get_Min_Completion_Time_Minutes();
					const meets_Min_Completion_Time = (min_Time_Threshold <= 0) || (measured_Minutes >= min_Time_Threshold);

					if(row_Index !== undefined && table_Body_Array[row_Index] && is_Returned_Held_Quest)
					{
						// Returned to a party-held quest -> log as Elite (or highest available difficulty) even if 2nd visit is very short
						const held_Diff = typeof get_Highest_Non_Reaper_Difficulty === "function"
							? get_Highest_Non_Reaper_Difficulty(table_Body_Array[row_Index])
							: "Elite";
						last_Completed_Adventure_Name_Element.innerText = current_Adventure_Entered_String;
						last_Completed_Adventure_Duration_Element.innerText = last_Adventure_Time_In_Minutes;
						if(typeof log_Difficulty_Runs_For_Row === "function")
						{
							log_Difficulty_Runs_For_Row(row_Index, [held_Diff], null, false, measured_Minutes);
						}
						table_Row_Elements[row_Index].children[column_Name_To_Array_Index.notes].textContent = table_Row_Elements[row_Index].children[column_Name_To_Array_Index.notes].textContent + " Completed via party-held return (" + held_Diff + ") at level " + current_Character_Level + ". Session order: " + adventure_Completion_Order + ".";
						table_Data_Changed(row_Index, column_Name_To_Array_Index.notes);
						adventure_Completion_Order = adventure_Completion_Order + 1;
						held_Party_Quests.delete(prev_Loc_Key);
						active_Party_Quests.delete(prev_Loc_Key);
						party_Quest_Start_Times.delete(prev_Loc_Key);
						clear_Active_Party_Quest_For_Row(table_Body_Array[row_Index]);
						active_Held_Return_Location_ID = "";
						completed_Row_Index_For_Map = row_Index;
					}
					else if(row_Index !== undefined && table_Body_Array[row_Index] && meets_Min_Completion_Time)
					{
						last_Completed_Adventure_Name_Element.innerText = current_Adventure_Entered_String;
						last_Completed_Adventure_Duration_Element.innerText = last_Adventure_Time_In_Minutes;
						if(typeof record_Quest_Completion_Snapshot === "function")
						{
							record_Quest_Completion_Snapshot(row_Index, measured_Minutes);
						}
						if(table_Body_Array[row_Index].completed === false)
						{
							//table_Data_Changed is used to update the checkbox; skip_Snapshot=true avoids duplicate snapshot
							table_Data_Changed(row_Index, column_Name_To_Array_Index.completed, true);
						}
						else if(typeof log_Additional_Difficulty_Completion === "function")
						{
							log_Additional_Difficulty_Completion(row_Index, true);
						}
						const existing_Base_Time = Number(table_Body_Array[row_Index].base_Time[active_Timing_Profile_Name] || 0);
						if(should_Update_Time(existing_Base_Time, measured_Minutes, false))
						{
							table_Row_Elements[row_Index].children[column_Name_To_Array_Index.notes].textContent = table_Row_Elements[row_Index].children[column_Name_To_Array_Index.notes].textContent + " Time changed from " + table_Row_Elements[row_Index].children[column_Name_To_Array_Index.base_Time].textContent + " to " + last_Adventure_Time_In_Minutes + ".";
							table_Data_Changed(row_Index, column_Name_To_Array_Index.notes);
							table_Row_Elements[row_Index].children[column_Name_To_Array_Index.base_Time].textContent = last_Adventure_Time_In_Minutes;
							table_Data_Changed(row_Index, column_Name_To_Array_Index.base_Time);
						}
						table_Row_Elements[row_Index].children[column_Name_To_Array_Index.notes].textContent = table_Row_Elements[row_Index].children[column_Name_To_Array_Index.notes].textContent + " Completed at level " + current_Character_Level + ". Session order: " + adventure_Completion_Order + ".";
						table_Data_Changed(row_Index, column_Name_To_Array_Index.notes);
						adventure_Completion_Order = adventure_Completion_Order + 1;
						held_Party_Quests.delete(prev_Loc_Key);
						active_Party_Quests.delete(prev_Loc_Key);
						party_Quest_Start_Times.delete(prev_Loc_Key);
						clear_Active_Party_Quest_For_Row(table_Body_Array[row_Index]);
						completed_Row_Index_For_Map = row_Index;
					}
					else if(row_Index !== undefined && table_Body_Array[row_Index] && !meets_Min_Completion_Time && prev_Loc_Key !== "")
					{
						// Exited before minimum completion time -> start watching for a party member to enter within 5 minutes
						const party_Already_Inside = other_Party_Locs.has(prev_Loc_Key);
						held_Party_Quests.set(prev_Loc_Key, {
							location_ID: prev_Loc_Key,
							row_ID: get_Row_ID(table_Body_Array[row_Index]),
							adventure_Tier: table_Body_Array[row_Index].adventure_Tier,
							adventure_Name: current_Adventure_Entered_String,
							left_At_Ms: poll_Now_Ms,
							quest_Start_Ms: quest_Start_Ms,
							started_By: current_Adventure_Started_By || String(result.data.name || "You"),
							status: party_Already_Inside ? "party_holding" : "waiting_for_party",
							party_Entered_At_Ms: party_Already_Inside ? poll_Now_Ms : null
						});
						active_Party_Quests_Bar_Hidden = false;
					}
					last_Quest_Exit_Timestamp = result.data.last_update;
					last_Adventure_Time_Entered_String = "";
					current_Adventure_Entered_String = "";
					current_Adventure_Location_ID = "";
					current_Adventure_Start_Ms = 0;
					current_Self_Instance_Start_Ms = 0;
					current_Adventure_Started_By = "";
					active_Held_Return_Location_ID = "";
					if(typeof sync_Live_Active_Time_Ticker === "function") { sync_Live_Active_Time_Ticker(); }
					if(typeof update_Live_Active_Time_UI === "function") { update_Live_Active_Time_UI(); }
				}
				const held_Entry_On_Enter = held_Party_Quests.get(new_Loc_Key);
				if(held_Entry_On_Enter && held_Entry_On_Enter.status === "party_holding")
				{
					// Returning to a quest actively held by a party member — preserve first-party-member start timestamp
					const existing_Party_Start = party_Quest_Start_Times.get(new_Loc_Key);
					const preserved_Start_Ms = (existing_Party_Start && existing_Party_Start.start_Ms > 0)
						? existing_Party_Start.start_Ms
						: ((held_Entry_On_Enter.quest_Start_Ms > 0) ? held_Entry_On_Enter.quest_Start_Ms : server_Now_Ms);
					const preserved_Starter = (existing_Party_Start && existing_Party_Start.started_By)
						|| held_Entry_On_Enter.started_By
						|| String(result.data.name || "You");
					held_Entry_On_Enter.status = "returned_ready";
					active_Held_Return_Location_ID = new_Loc_Key;
					current_Adventure_Location_ID = new_Loc_Key;
					current_Adventure_Entered_String = held_Entry_On_Enter.adventure_Name;
					current_Adventure_Start_Ms = preserved_Start_Ms;
					current_Self_Instance_Start_Ms = server_Now_Ms;
					current_Adventure_Started_By = preserved_Starter;
					current_Adventure_Element.innerText = current_Adventure_Entered_String + " (Party-Held Return)";
					last_Adventure_Time_Entered_String = result.data.last_update;
					last_Quest_Exit_Timestamp = null;
					if(typeof sync_Live_Active_Time_Ticker === "function") { sync_Live_Active_Time_Ticker(); }
					if(typeof update_Live_Active_Time_UI === "function") { update_Live_Active_Time_UI(); }
				}
				else if(DDO_Audit_Location_ID_To_Adventure_Name_Map.has(result.data.location_id))
				{
					if(held_Entry_On_Enter && held_Entry_On_Enter.status === "waiting_for_party")
					{
						// Returned before any party member entered -> start fresh as a normal quest
						held_Party_Quests.delete(new_Loc_Key);
						if(!other_Party_Locs.has(new_Loc_Key) && !active_Party_Quests.has(new_Loc_Key))
						{
							party_Quest_Start_Times.delete(new_Loc_Key);
						}
					}
					current_Adventure_Location_ID = new_Loc_Key;
					current_Adventure_Entered_String = DDO_Audit_Location_ID_To_Adventure_Name_Map.get(result.data.location_id);

					//Checks for quests with shared instances that DDO Audit's location tracking doesn't handle and applies various logic to select the most appropriate adventure. May not be stable depending on DDO Audit's implementation and should be verified after updates
					switch(current_Adventure_Entered_String)
					{
						//Harbor
						case "Stop Hazadill's Shipment":
							if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic Stop Hazadill's Shipment")].completed === true)
							{
								current_Adventure_Entered_String = "Retrieve the Stolen Goods";
							}
							break;

						//Marketplace
						case "Gladewatch Outpost Defense":
							if(current_Character_Level < 4 || (table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic Gladewatch Outpost Defense")].completed === true && table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic Kobold Assault")].completed === false))
							{
								current_Adventure_Entered_String = "Kobold Assault";
							}
							break;

						//The Catacombs
						case "The Friar's Niece":
						case "Return to the Sanctuary":
							if(current_Character_Level < 20)
							{
								if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Friar's Niece")].completed === false)
								{
									current_Adventure_Entered_String = "The Friar's Niece";
								}
								else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic Return to the Sanctuary")].completed === false)
								{
									current_Adventure_Entered_String = "Return to the Sanctuary";
								}
							}
							else
							{
								if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Epic The Friar's Niece")].completed === false)
								{
									current_Adventure_Entered_String = "The Friar's Niece";
								}
								else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Epic Return to the Sanctuary")].completed === false)
								{
									current_Adventure_Entered_String = "Return to the Sanctuary";
								}
							}
							break;
						case "Endgame: The Archbishop's Fate":
							if(current_Character_Level < 20)
							{
								if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic Endgame: Marguerite")].completed === false)
								{
									current_Adventure_Entered_String = "";
								}
							}
							else
							{
								if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Epic Endgame: Marguerite")].completed === false)
								{
									current_Adventure_Entered_String = "";
								}
							}
							break;

						//Tangleroot Gorge / Splinterskull
						case "First Strike":
						case "The Hobgoblins' Captives":
						case "Yarkuch's War-plans":
						case "Whisperdoom's Spawn":
						case "The Deadly Package: The Stronghold Key":
						case "Doom of the Witch-doctor: The Way to Zulkash":
						case "The Last Move: The Way to Yarkuch":
							if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic First Strike")].completed === false)
							{
								current_Adventure_Entered_String = "First Strike";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Hobgoblins' Captives")].completed === false)
							{
								current_Adventure_Entered_String = "The Hobgoblins' Captives";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic Yarkuch's War-plans")].completed === false)
							{
								current_Adventure_Entered_String = "Yarkuch's War-plans";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic Whisperdoom's Spawn")].completed === false)
							{
								current_Adventure_Entered_String = "Whisperdoom's Spawn";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Deadly Package: The Stronghold Key")].completed === false)
							{
								current_Adventure_Entered_String = "The Deadly Package: The Stronghold Key";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic Doom of the Witch-doctor: The Way to Zulkash")].completed === false)
							{
								current_Adventure_Entered_String = "Doom of the Witch-doctor: The Way to Zulkash";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Last Move: The Way to Yarkuch")].completed === false)
							{
								current_Adventure_Entered_String = "The Last Move: The Way to Yarkuch";
							}
							break;
						case "The Deadly Package: Agent of the Darguul":
						case "Doom of the Witch-doctor: Zulkash, Herald of Woe":
						case "The Last Move: Yarkuch's Last Stand":
							if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Deadly Package: Agent of the Darguul")].completed === false)
							{
								current_Adventure_Entered_String = "The Deadly Package: Agent of the Darguul";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic Doom of the Witch-doctor: Zulkash, Herald of Woe")].completed === false)
							{
								current_Adventure_Entered_String = "Doom of the Witch-doctor: Zulkash, Herald of Woe";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Last Move: Yarkuch's Last Stand")].completed === false)
							{
								current_Adventure_Entered_String = "The Last Move: Yarkuch's Last Stand";
							}
							break;

						//Three-Barrel Cove
						case "The Troglodytes' Get":
						case "Old Grey Garl":
							if(current_Character_Level < 20)
							{
								if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Troglodytes' Get")].completed === false)
								{
									current_Adventure_Entered_String = "The Troglodytes' Get";
								}
								else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic Old Grey Garl")].completed === false)
								{
									current_Adventure_Entered_String = "Old Grey Garl";
								}
							}
							else
							{
								if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Epic Old Grey Garl")].completed === true && table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Troglodytes' Get")].completed === false)
								{
									current_Adventure_Entered_String = "The Troglodytes' Get";
								}
							}
							break;
						case "The Stones Run Red":
						case "Brood of Flame":
							if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Stones Run Red")].completed === false || table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic Brood of Flame")].completed === true)
							{
								current_Adventure_Entered_String = "The Stones Run Red";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic Brood of Flame")].completed === false)
							{
								current_Adventure_Entered_String = "Brood of Flame";
							}
							break;

						//Delera's
						case "Free Delera":
							if(current_Character_Level < 20)
							{
								if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic Free Delera")].completed === true)
								{
									current_Adventure_Entered_String = "Return to Delera's Tomb";
								}
							}
							else
							{
								if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Epic Free Delera")].completed === true)
								{
									current_Adventure_Entered_String = "Return to Delera's Tomb";
								}
							}
							break;

						//Sorrowdusk
						case "The Iron Mines: Freeing Achka":
						case "The Iron Mines: Justice for Grust":
							if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Iron Mines: Freeing Achka")].completed === false)
							{
								current_Adventure_Entered_String = "The Iron Mines: Freeing Achka";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Iron Mines: Justice for Grust")].completed === false)
							{
								current_Adventure_Entered_String = "The Iron Mines: Justice for Grust";
							}
							break;
						case "The Grey Moon's Den: The Trollish Scourge":
						case "The Grey Moon's Den: Extermination":
							if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Grey Moon's Den: The Trollish Scourge")].completed === false)
							{
								current_Adventure_Entered_String = "The Grey Moon's Den: The Trollish Scourge";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Grey Moon's Den: Extermination")].completed === false)
							{
								current_Adventure_Entered_String = "The Grey Moon's Den: Extermination";
							}
							break;
						case "The Temple Outpost: Captives of the Cult":
						case "The Temple Outpost: The Libram of the Six":
							if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Temple Outpost: Captives of the Cult")].completed === false)
							{
								current_Adventure_Entered_String = "The Temple Outpost: Captives of the Cult";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Temple Outpost: The Libram of the Six")].completed === false)
							{
								current_Adventure_Entered_String = "The Temple Outpost: The Libram of the Six";
							}
							break;
						case "The Fane of the Six: Cleansing the Temple":
						case "The Fane of the Six: Fall of the Prelate":
							if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Fane of the Six: Cleansing the Temple")].completed === false)
							{
								current_Adventure_Entered_String = "The Fane of the Six: Cleansing the Temple";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Fane of the Six: Fall of the Prelate")].completed === false)
							{
								current_Adventure_Entered_String = "The Fane of the Six: Fall of the Prelate";
							}
							break;
						case "The Sanctum: Quench the Flames":
						case "The Sanctum: Church of the Fury":
							if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Sanctum: Quench the Flames")].completed === false)
							{
								current_Adventure_Entered_String = "The Sanctum: Quench the Flames";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Sanctum: Church of the Fury")].completed === false)
							{
								current_Adventure_Entered_String = "The Sanctum: Church of the Fury";
							}
							break;

						//Threnal
						case "Secure the Area":
							if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic In Need of Supplies")].completed === false)
							{
								current_Adventure_Entered_String = "In Need of Supplies";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Rescue")].completed === false)
							{
								current_Adventure_Entered_String = "The Rescue";
							}
							break;
						case "Hold for Reinforcements":
							if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Library of Threnal")].completed === false)
							{
								current_Adventure_Entered_String = "The Library of Threnal";
							}
							else if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic Escort the Expedition")].completed === false)
							{
								current_Adventure_Entered_String = "Escort the Expedition";
							}
							break;
						case "The Missing Expedition":
							if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic The Missing Expedition")].completed === true)
							{
								current_Adventure_Entered_String = "Entering the Gate Chamber";
							}
							break;

						//Ravenloft
						case "A Raven at the Door":
							if(current_Character_Level < 20)
							{
								if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Heroic An Invitation to Dinner")].completed === false)
								{
									current_Adventure_Entered_String = "An Invitation to Dinner";
								}
							}
							else
							{
								if(table_Body_Array[adventure_Name_To_Table_Index_Map.get("Legendary An Invitation to Dinner")].completed === false)
								{
									current_Adventure_Entered_String = "An Invitation to Dinner";
								}
							}
							break;

						//Raids
						case "Legendary Tempest's Spine":
							if(current_Character_Level < 20)
							{
								current_Adventure_Entered_String = "Tempest's Spine";
							}
							break;
						case "The Legendary Shroud":
							if(current_Character_Level < 20)
							{
								current_Adventure_Entered_String = "The Shroud";
							}
							break;
						case "Legendary Vision of Destruction":
							if(current_Character_Level < 20)
							{
								current_Adventure_Entered_String = "A Vision of Destruction";
							}
							break;
						case "Legendary Master Artificer":
							if(current_Character_Level < 20)
							{
								current_Adventure_Entered_String = "The Master Artificer";
							}
							break;
						case "Legendary Lord of Blades":
							if(current_Character_Level < 20)
							{
								current_Adventure_Entered_String = "The Lord Of Blades";
							}
							break;
						case "Legendary Hound of Xoriat":
							if(last_Location_Entered_String === "The Subterrane - East")
							{
								current_Adventure_Entered_String = "Hound of Xoriat";
							}
							break;
					}
					if(current_Adventure_Entered_String !== "")
					{
						current_Self_Instance_Start_Ms = server_Now_Ms;
						const existing_Party_Start = party_Quest_Start_Times.get(new_Loc_Key);
						const self_Name_Str = String(result.data.name || "You");
						if(existing_Party_Start && existing_Party_Start.start_Ms > 0)
						{
							current_Adventure_Start_Ms = existing_Party_Start.start_Ms;
							current_Adventure_Started_By = existing_Party_Start.started_By || self_Name_Str;
						}
						else
						{
							current_Adventure_Start_Ms = server_Now_Ms;
							current_Adventure_Started_By = self_Name_Str;
							party_Quest_Start_Times.set(new_Loc_Key, {
								start_Ms: server_Now_Ms,
								started_By: self_Name_Str,
								adventure_Name: current_Adventure_Entered_String
							});
						}
						const started_By_Other = current_Adventure_Started_By && current_Adventure_Started_By.toLowerCase() !== self_Name_Str.toLowerCase();
						current_Adventure_Element.innerText = current_Adventure_Entered_String + (started_By_Other ? (" (started by " + current_Adventure_Started_By + ")") : "");
						last_Adventure_Time_Entered_String = result.data.last_update;
						if(auto_Track_Travel_Time_Checkbox_Element && auto_Track_Travel_Time_Checkbox_Element.checked && last_Quest_Exit_Timestamp !== null)
						{
							const travel_Minutes = Number(((new Date(result.data.last_update) - new Date(last_Quest_Exit_Timestamp)) / 60000).toFixed(3));
							const entered_Row_Index = resolve_Tracked_Adventure_Row_Index(current_Adventure_Entered_String);
							if(entered_Row_Index !== undefined && table_Body_Array[entered_Row_Index])
							{
								const existing_Travel = Number(table_Body_Array[entered_Row_Index].travel_Time[active_Timing_Profile_Name] || 0);
								if(should_Update_Time(existing_Travel, travel_Minutes, true))
								{
									const travel_Text = travel_Minutes.toFixed(3);
									table_Row_Elements[entered_Row_Index].children[column_Name_To_Array_Index.notes].textContent = table_Row_Elements[entered_Row_Index].children[column_Name_To_Array_Index.notes].textContent + " Travel time changed from " + existing_Travel + " to " + travel_Text + ".";
									table_Data_Changed(entered_Row_Index, column_Name_To_Array_Index.notes);
									table_Body_Array[entered_Row_Index].travel_Time[active_Timing_Profile_Name] = Number(travel_Text);
									const prev_Q_Name = last_Completed_Adventure_Name_Element ? String(last_Completed_Adventure_Name_Element.textContent || "").trim() : "";
									if(prev_Q_Name && prev_Q_Name !== "None")
									{
										table_Body_Array[entered_Row_Index].travel_Measured_From = prev_Q_Name;
									}
									update_Travel_Time_To_Active_Timing_Profile(entered_Row_Index);
									set_Total_Time(entered_Row_Index);
									set_Total_Weight_Over_Time(entered_Row_Index);
									refresh_Row_Action_Buttons(entered_Row_Index);
									filter_Table_Rows();
									mark_State_Dirty();
								}
							}
							last_Quest_Exit_Timestamp = null;
						}
						if(typeof sync_Live_Active_Time_Ticker === "function") { sync_Live_Active_Time_Ticker(); }
						if(typeof update_Live_Active_Time_UI === "function") { update_Live_Active_Time_UI(); }
					}
					else
					{
						current_Adventure_Element.innerText = "None";
					}
				}
				else
				{
					const w_Idx = resolve_Wilderness_Row_Index_For_Location_ID(result.data.location_id);
					if(w_Idx !== undefined && table_Body_Array[w_Idx])
					{
						current_Wilderness_Row_ID = get_Row_ID(table_Body_Array[w_Idx]);
						last_Wilderness_Time_Entered_String = result.data.last_update;
						current_Self_Instance_Start_Ms = server_Now_Ms;
						current_Adventure_Element.innerText = table_Body_Array[w_Idx].adventure_Name;
						if(typeof sync_Live_Active_Time_Ticker === "function") { sync_Live_Active_Time_Ticker(); }
						if(typeof update_Live_Active_Time_UI === "function") { update_Live_Active_Time_UI(); }
					}
					else
					{
						current_Adventure_Element.innerText = "None";
					}
				}
				// Sync interactive Hub Map with live quest entry / completion / exit!
				if(completed_Row_Index_For_Map >= 0 && typeof on_Quest_Completed_Update_Hub_Map === "function")
				{
					on_Quest_Completed_Update_Hub_Map(completed_Row_Index_For_Map, new_Area_Name_For_Map, true);
				}
				else if(exited_Quest_For_Map && current_Adventure_Entered_String === "" && typeof on_Live_Quest_Exited_Update_Hub_Map === "function")
				{
					on_Live_Quest_Exited_Update_Hub_Map(new_Area_Name_For_Map);
				}
				if(current_Adventure_Entered_String !== "" && typeof on_Live_Quest_Entered_Update_Hub_Map === "function")
				{
					on_Live_Quest_Entered_Update_Hub_Map(current_Adventure_Entered_String, last_Public_Travel_Node || last_Location_Entered_String || "");
				}
			}
			// Drop any party-held quest if all party members left before the character returned
			for(const [h_Loc_Key, h_Entry] of Array.from(held_Party_Quests.entries()))
			{
				if(h_Entry.status === "party_holding")
				{
					if(group_Fetch_Succeeded && !other_Party_Locs.has(h_Loc_Key) && new_Loc_Key !== h_Loc_Key)
					{
						held_Party_Quests.delete(h_Loc_Key);
						if(!active_Party_Quests.has(h_Loc_Key))
						{
							party_Quest_Start_Times.delete(h_Loc_Key);
						}
					}
				}
			}
			update_Party_Member_Quest_Tracking(group, group_Fetch_Succeeded, result.data.name, result.data.id, new_Loc_Key, poll_Now_Ms, server_Now_Ms);
			update_Held_Party_Quests_Status_UI();
			render_Active_Party_Quests_Bar();

			const prev_Area_Str = last_Location_Entered_String;
			const prev_Online = is_Tracked_Character_Online;
			is_Tracked_Character_Online = (result.data.is_online !== false);
			last_Location_ID_Entered = result.data.location_id;
			if(DDO_Audit_Location_ID_To_Area_Name_Map.has(last_Location_ID_Entered))
			{
				last_Location_Entered_String = DDO_Audit_Location_ID_To_Area_Name_Map.get(last_Location_ID_Entered);
				current_Location_Element.innerText = DDO_Audit_Location_ID_To_Area_Name_Map.get(last_Location_ID_Entered);
			}
			else
			{
				current_Location_Element.innerText = "Unknown Location";
			}
			let learned_Travel_Edge = false;
			if(!is_Tracked_Character_Online)
			{
				last_Public_Travel_Node = "";
				prev_Public_Entry_Portal = "";
				last_Public_Node_Arrived_Ms = 0;
				last_Public_Node_Arrival_Kind = "";
			}
			else if(current_Adventure_Entered_String !== "")
			{
				last_Public_Travel_Node = "";
				prev_Public_Entry_Portal = "";
				last_Public_Node_Arrived_Ms = 0;
				last_Public_Node_Arrival_Kind = "in_quest";
			}
			else if(last_Location_Entered_String !== "" && typeof map_Single_Segment_To_Travel_Node === "function")
			{
				const cur_Travel_Node = map_Single_Segment_To_Travel_Node(last_Location_Entered_String);
				if(cur_Travel_Node)
				{
					if(last_Public_Travel_Node === "")
					{
						last_Public_Travel_Node = cur_Travel_Node;
						prev_Public_Entry_Portal = "";
						last_Public_Node_Arrived_Ms = server_Now_Ms;
						last_Public_Node_Arrival_Kind = (last_Public_Node_Arrival_Kind === "in_quest") ? "quest_exit" : "initial";
					}
					else if(cur_Travel_Node !== last_Public_Travel_Node)
					{
						const transit_Min = Math.max(0, (server_Now_Ms - last_Public_Node_Arrived_Ms) / 60000);
						const from_Node_Before = last_Public_Travel_Node;
						const obs_Res = typeof record_Live_Travel_Observation === "function"
							? record_Live_Travel_Observation(from_Node_Before, cur_Travel_Node, transit_Min, last_Public_Node_Arrival_Kind, prev_Public_Entry_Portal)
							: null;
						if(obs_Res && obs_Res.kind === "auto_updated")
						{
							learned_Travel_Edge = true;
						}
						last_Public_Travel_Node = cur_Travel_Node;
						last_Public_Node_Arrived_Ms = server_Now_Ms;
						if(obs_Res && obs_Res.kind === "teleport_detected")
						{
							last_Public_Node_Arrival_Kind = "teleport";
							prev_Public_Entry_Portal = "__Teleport__";
						}
						else if(cur_Travel_Node === "__Guild_Airship__")
						{
							last_Public_Node_Arrival_Kind = "airship";
							prev_Public_Entry_Portal = "__Default__";
							if(typeof on_Live_Airship_Entered_Refresh_Buffs === "function") { on_Live_Airship_Entered_Refresh_Buffs(); }
						}
						else if(from_Node_Before === "__Guild_Airship__")
						{
							last_Public_Node_Arrival_Kind = "airship";
							prev_Public_Entry_Portal = "__Guild_Airship__";
						}
						else if(obs_Res && (obs_Res.kind === "auto_updated" || obs_Res.kind === "direct_observed" || obs_Res.kind === "direct_locked" || obs_Res.kind === "direct_skipped" || obs_Res.kind === "bounce_back_ignored"))
						{
							last_Public_Node_Arrival_Kind = "walk";
							prev_Public_Entry_Portal = from_Node_Before;
						}
						else
						{
							last_Public_Node_Arrival_Kind = "jump";
							prev_Public_Entry_Portal = "";
						}
					}
				}
				else
				{
					// Entered an interior/tavern/bank not on the travel map -> reset transit timer so detours don't skew walk times
					last_Public_Travel_Node = "";
					prev_Public_Entry_Portal = "";
					last_Public_Node_Arrived_Ms = 0;
					last_Public_Node_Arrival_Kind = "";
				}
			}
			if((learned_Travel_Edge || ((prev_Area_Str !== last_Location_Entered_String || prev_Online !== is_Tracked_Character_Online) && typeof proximity_Current_Hub !== "undefined" && proximity_Current_Hub === "auto")) && typeof rebuild_Hub_Proximity_Cache === "function")
			{
				filter_Table_Rows();
			}
			if((prev_Area_Str !== last_Location_Entered_String || prev_Online !== is_Tracked_Character_Online) && typeof sync_Hub_Map_View_To_Player_Activity === "function")
			{
				sync_Hub_Map_View_To_Player_Activity();
			}
			if(current_Character_Level < 20)
			{
				current_Adventure_Tier = "Heroic";
			}
			else if(current_Character_Level < 30)
			{
				current_Adventure_Tier = "Epic";
			}
			else
			{
				current_Adventure_Tier = "Legendary";
			}
			if(autocomplete_Adventures_Error_Message_Element.textContent !== "") { autocomplete_Adventures_Error_Message_Element.textContent = ""; }
			retrieve_Character_Location_Error_Counter = 0;
			if(result.data.is_online === false)
			{
				const off_Txt = String(result.data.name || "") + ". Character is currently offline or location retrieval is experiencing issues and real-time character tracking may be offline";
				if(current_Character_Name_Element.textContent !== off_Txt) { current_Character_Name_Element.textContent = off_Txt; }
			}
			let levels_Changed = (!prev_Live_Loaded) || (prev_Character_Level !== current_Character_Level) || classes_Changed;
			if(group !== null)
			{
				let group_Member_IDs = Object.keys(group.data);
				let current_Highest_Level_Of_Group_Members = 1;
				for(let i = 0; i < group_Member_IDs.length; i++)
				{
					current_Highest_Level_Of_Group_Members = Math.max(current_Highest_Level_Of_Group_Members, group.data[group_Member_IDs[i]].total_level);
				}
				current_Group_Size = group_Member_IDs.length;
				if(current_Highest_Level_Of_Group_Members !== highest_Level_Of_Group_Members)
				{
					highest_Level_Of_Group_Members = current_Highest_Level_Of_Group_Members;
					highest_Level_Of_Group_Members_Element.innerText = highest_Level_Of_Group_Members;
					levels_Changed = true;
				}
			}
			else
			{
				current_Group_Size = 1;
				if(highest_Level_Of_Group_Members !== current_Character_Level)
				{
					highest_Level_Of_Group_Members = current_Character_Level;
					highest_Level_Of_Group_Members_Element.innerText = highest_Level_Of_Group_Members;
					levels_Changed = true;
				}
			}
			if(levels_Changed)
			{
				on_Level_Settings_Changed();
			}
			if(typeof sync_View_Mode_Quick_Bar === "function") { sync_View_Mode_Quick_Bar(); }
			if(typeof sync_Map_Quick_Audit_UI === "function") { sync_Map_Quick_Audit_UI(); }
		}
		catch(DDO_Audit_Error_Response)
		{
			if(DDO_Audit_Error_Response && DDO_Audit_Error_Response.name === "AbortError" && location_Retrieval_Interval_ID === "")
			{
				return;
			}
			retrieve_Character_Location_Error_Counter = retrieve_Character_Location_Error_Counter + 1;
			if(DDO_Audit_Error_Response.message === "404")
			{
				failed_Location_Retrieval("Unable to find the character \"" + character_Name_Input_Box_Element.value + "\" on the " + server_Dropdown_Menu_Element.value + " server. Please ensure both are correct.", false);
			}
			else if(DDO_Audit_Error_Response.message === "403")
			{
				failed_Location_Retrieval("Unable to find the character \"" + character_Name_Input_Box_Element.value + "\" on the " + server_Dropdown_Menu_Element.value + " server- DDO Audit does not support that name.", false);
			}
			else if(retrieve_Character_Location_Error_Counter >= 3)
			{
				retrieve_Character_Location_Error_Counter = 0;
				failed_Location_Retrieval("An error was encountered repeatedly- real-time character tracking may be offline.", false);
			}
		}
		finally
		{
			if(fetch_Timeout !== null) { clearTimeout(fetch_Timeout); }
			if(_loc_Poll_Abort_Ctrl === abort_Ctrl) { _loc_Poll_Abort_Ctrl = null; }
			_loc_Poll_In_Flight = false;
			if(location_Retrieval_Interval_ID !== "") { _schedule_Next_Location_Poll(4000); }
		}
	}
}

//Used to apply global changes to all columns. Speed can be improved by updating all changes on an entry at once in one loop rather than a loop for each column sequentially

/* ---------- Live LFM Highlighter (DDO Audit Public Groups/LFMs Feed) ---------- */
let live_LFM_Interval_ID = "";
let live_LFMs_By_Quest_Lower = new Map(); // normalized quest name -> Array<{ leader, difficulty, min_Level, max_Level, members, comment, duration }>
let live_LFMs_Total_Matched = 0;

function normalize_LFM_Quest_Name(name)
{
	return String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function resolve_LFM_Quest_Name(entry)
{
	if(!entry || typeof entry !== "object") { return ""; }
	const q_Id = entry.quest_id !== undefined ? entry.quest_id : (entry.adventure_id !== undefined ? entry.adventure_id : entry.location_id);
	if(q_Id !== undefined && q_Id !== null)
	{
		const mapped = (typeof get_Adventure_Name_For_Location_ID === "function") ? get_Adventure_Name_For_Location_ID(q_Id) : "";
		if(mapped) { return mapped; }
	}
	if(typeof entry.quest === "string" && entry.quest.trim()) { return entry.quest.trim(); }
	if(entry.quest && typeof entry.quest === "object" && entry.quest.name) { return String(entry.quest.name).trim(); }
	if(typeof entry.quest_name === "string" && entry.quest_name.trim()) { return entry.quest_name.trim(); }
	if(typeof entry.adventure === "string" && entry.adventure.trim()) { return entry.adventure.trim(); }
	return "";
}

function extract_LFM_Array_From_Payload(payload)
{
	if(!payload) { return []; }
	if(Array.isArray(payload)) { return payload; }
	if(Array.isArray(payload.groups)) { return payload.groups; }
	if(Array.isArray(payload.lfms)) { return payload.lfms; }
	if(Array.isArray(payload.data)) { return payload.data; }
	if(payload.data && typeof payload.data === "object")
	{
		if(Array.isArray(payload.data.groups)) { return payload.data.groups; }
		if(Array.isArray(payload.data.lfms)) { return payload.data.lfms; }
		const vals = Object.values(payload.data);
		if(vals.length > 0 && typeof vals[0] === "object") { return vals; }
	}
	return [];
}

function get_Live_LFMs_For_Row(row)
{
	if(!row || live_LFMs_By_Quest_Lower.size === 0) { return []; }
	const key = row._norm_LFM_Name || (row._norm_LFM_Name = normalize_LFM_Quest_Name(row.adventure_Name));
	const list = live_LFMs_By_Quest_Lower.get(key);
	if(!list || list.length === 0) { return []; }
	const q_Lvl = Number(row.level || 1);
	// Match tier broadly by LFM level range (Heroic <=20 vs Epic/Leg >=20) if level bounds exist
	return list.filter(lfm =>
	{
		if(lfm.min_Level <= 0 && lfm.max_Level <= 0) { return true; }
		if(row.adventure_Tier === "Heroic") { return lfm.min_Level <= 20; }
		return lfm.max_Level >= 20 || lfm.min_Level >= 18 || Math.abs(q_Lvl - lfm.min_Level) <= 6;
	});
}

function build_Live_LFM_Badge_HTML(row)
{
	const lfms = get_Live_LFMs_For_Row(row);
	if(!lfms || lfms.length === 0) { return ""; }
	const first = lfms[0];
	const in_Guide = typeof get_Guide_Step_Numbers_For_Row === "function" && get_Guide_Step_Numbers_For_Row(row).length > 0;
	const diff_Txt = first.difficulty ? first.difficulty : "LFM";
	const mem_Txt = first.members > 0 ? (" " + first.members + "/6") : "";
	const extra = lfms.length > 1 ? (" +" + (lfms.length - 1)) : "";
	const tip_Lines = lfms.map(l =>
		"Leader: " + (l.leader || "?")
		+ " | Diff: " + (l.difficulty || "?")
		+ (l.min_Level > 0 ? (" | Lvl " + l.min_Level + "-" + (l.max_Level || l.min_Level)) : "")
		+ (l.members > 0 ? (" | " + l.members + " in party") : "")
		+ (l.comment ? ("\n  \"" + l.comment + "\"") : "")
	);
	if(in_Guide) { tip_Lines.unshift("★ Matches your Active Quest Guide!"); }
	return "<span class = \"live_LFM_Badge" + (in_Guide ? " is_Guide_Match" : "") + "\" title = \"" + escape_HTML_Attribute(tip_Lines.join("\n")) + "\">LFM " + escape_HTML_Attribute(diff_Txt + mem_Txt + extra) + "</span>";
}

function is_Row_Filtered_By_Live_LFM(row)
{
	if(typeof live_LFM_Filter_Only_Active === "undefined" || !live_LFM_Filter_Only_Active) { return false; }
	return get_Live_LFMs_For_Row(row).length === 0;
}

function toggle_Live_LFM_Only_Filter(checked)
{
	live_LFM_Filter_Only_Active = Boolean(checked);
	const cb = document.getElementById("live_LFM_Filter_Only_Checkbox");
	if(cb) { cb.checked = live_LFM_Filter_Only_Active; }
	if(live_LFM_Filter_Only_Active && live_LFMs_By_Quest_Lower.size === 0)
	{
		poll_Live_LFMs_Now(true);
	}
	filter_Table_Rows();
}

let _working_LFM_Endpoint_Idx = 0;
let _prev_LFM_Sig_By_Key = new Map(); // normalized quest key -> compact signature string

function refresh_All_LFM_Badges_In_Table(changed_Norm_Keys = null)
{
	if(table_Body_Loaded !== true) { return; }
	const name_Col = column_Name_To_Array_Index.adventure_Name;
	if(changed_Norm_Keys instanceof Set)
	{
		if(changed_Norm_Keys.size === 0) { return; }
		for(let i = 0; i < table_Body_Array.length; i++)
		{
			const r = table_Body_Array[i];
			const nk = r._norm_LFM_Name || (r._norm_LFM_Name = normalize_LFM_Quest_Name(r.adventure_Name));
			if(!changed_Norm_Keys.has(nk)) { continue; }
			if(table_Row_Elements[i])
			{
				const td = table_Row_Elements[i].children[name_Col];
				if(td) { td.innerHTML = build_Adventure_Name_Cell_HTML(r); }
			}
		}
		return;
	}
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		if(table_Row_Elements[i])
		{
			const td = table_Row_Elements[i].children[name_Col];
			if(td) { td.innerHTML = build_Adventure_Name_Cell_HTML(table_Body_Array[i]); }
		}
	}
}

async function poll_Live_LFMs_Now(is_Manual = false)
{
	if(!is_Manual && typeof document !== "undefined" && document.hidden) { return; }
	const server = server_Dropdown_Menu_Element ? server_Dropdown_Menu_Element.value : "Cormyr";
	const status_El = document.getElementById("live_LFM_Status_Text");
	if(is_Manual && status_El) { status_El.textContent = "Checking " + server + " LFMs…"; }

	const endpoints = [
		"https://api.ddoaudit.com/v1/groups/" + encodeURIComponent(server),
		"https://api.ddoaudit.com/v1/lfms/" + encodeURIComponent(server)
	];
	let raw_List = null;
	// Try last working endpoint first so we don't pay a failed 404 request on every 30s tick!
	const order = _working_LFM_Endpoint_Idx === 1 ? [1, 0] : [0, 1];
	for(let oi = 0; oi < order.length; oi++)
	{
		const e = order[oi];
		try
		{
			const resp = await fetch(endpoints[e]);
			if(resp.ok)
			{
				const json = await resp.json();
				raw_List = extract_LFM_Array_From_Payload(json);
				_working_LFM_Endpoint_Idx = e;
				break;
			}
		}
		catch(err)
		{
			// Try fallback endpoint
		}
	}

	if(raw_List === null)
	{
		if(status_El) { status_El.textContent = "LFM feed unavailable on " + server; }
		if(is_Manual && typeof show_Toast_Message === "function")
		{
			show_Toast_Message("Could not fetch live LFMs for " + server + " right now.");
		}
		return;
	}

	const next_Map = new Map();
	let matched = 0;
	for(let i = 0; i < raw_List.length; i++)
	{
		const g = raw_List[i];
		const q_Name = resolve_LFM_Quest_Name(g);
		if(!q_Name) { continue; }
		const key = normalize_LFM_Quest_Name(q_Name);
		if(!key) { continue; }
		let min_L = Number(g.minimum_level || g.min_level || 0);
		let max_L = Number(g.maximum_level || g.max_level || 0);
		if(min_L <= 0 && typeof g.level_range === "string" && g.level_range.includes("-"))
		{
			const parts = g.level_range.split("-");
			min_L = Number(parts[0]) || 0;
			max_L = Number(parts[1]) || 0;
		}
		const mems = Number(g.member_count || (Array.isArray(g.members) ? (g.members.length + 1) : 0) || 0);
		const leader = (g.leader && typeof g.leader === "object") ? (g.leader.name || "") : String(g.leader || g.leader_name || "");
		const entry = {
			leader: leader,
			difficulty: String(g.difficulty || ""),
			min_Level: min_L,
			max_Level: max_L,
			members: mems,
			comment: String(g.comment || "")
		};
		if(!next_Map.has(key)) { next_Map.set(key, []); }
		next_Map.get(key).push(entry);
		matched++;
	}

	// Diff against previous LFM snapshot so we ONLY touch table rows whose LFM actually changed!
	const next_Sig_By_Key = new Map();
	const changed_Keys = new Set();
	next_Map.forEach((arr, key) =>
	{
		const sig = arr.map(e => e.leader + "|" + e.difficulty + "|" + e.members + "|" + e.min_Level + "-" + e.max_Level + "|" + e.comment).join(";");
		next_Sig_By_Key.set(key, sig);
		if(_prev_LFM_Sig_By_Key.get(key) !== sig) { changed_Keys.add(key); }
	});
	_prev_LFM_Sig_By_Key.forEach((_, key) =>
	{
		if(!next_Sig_By_Key.has(key)) { changed_Keys.add(key); }
	});

	live_LFMs_By_Quest_Lower = next_Map;
	_prev_LFM_Sig_By_Key = next_Sig_By_Key;
	live_LFMs_Total_Matched = matched;
	if(status_El)
	{
		const ts = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
		status_El.textContent = matched + " quest LFMs on " + server + " (" + ts + ")";
	}
	if(changed_Keys.size > 0)
	{
		refresh_All_LFM_Badges_In_Table(changed_Keys);
		if(live_LFM_Filter_Only_Active) { filter_Table_Rows(); }
	}
}

function toggle_Live_LFM_Polling(enabled)
{
	if(live_LFM_Interval_ID !== "")
	{
		clearInterval(live_LFM_Interval_ID);
		live_LFM_Interval_ID = "";
	}
	const status_El = document.getElementById("live_LFM_Status_Text");
	if(enabled)
	{
		_ensure_Audit_Visibility_Listener();
		poll_Live_LFMs_Now(false);
		live_LFM_Interval_ID = setInterval(function(){ poll_Live_LFMs_Now(false); }, 30000);
	}
	else
	{
		const prev_Keys = new Set(_prev_LFM_Sig_By_Key.keys());
		live_LFMs_By_Quest_Lower = new Map();
		_prev_LFM_Sig_By_Key = new Map();
		live_LFMs_Total_Matched = 0;
		if(status_El) { status_El.textContent = "Off"; }
		if(prev_Keys.size > 0) { refresh_All_LFM_Badges_In_Table(prev_Keys); }
		if(live_LFM_Filter_Only_Active) { filter_Table_Rows(); }
	}
}
