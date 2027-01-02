/* State management, multi-character profiles, sparse IndexedDB + localStorage overlay, item registry, presets, theme, and JSON export/import */
const USER_STATE_SCHEMA_VERSION = 5;
const APP_DATA_VERSION = "2026.12-U82-cap36";
const USER_STATE_STORAGE_KEY = "ddo_quest_table_user_state_v1";
const PROFILES_META_STORAGE_KEY = "ddo_quest_table_profiles_v1";
const LEGACY_TABLE_STORAGE_KEY = "table_Body_Data";
const THEME_STORAGE_KEY = "ddo_quest_table_theme";
const AUTO_SAVE_STORAGE_KEY = "ddo_quest_table_auto_save_v1";
const AUTO_SAVE_DEBOUNCE_MS = 1200;
const IDB_NAME = "ddo_quest_table_db";
const IDB_STORE = "app_state";
const IDB_KEY = "user_state";
const IDB_PROFILES_KEY = "profiles_meta";
const LOCAL_STORAGE_MAX_BYTES = 1800000;

let auto_Save_Enabled = false;
let auto_Save_Debounce_Timer = null;
let has_Unsaved_Changes = false;
let last_Auto_Save_Time_Str = "";

function sync_Auto_Save_UI()
{
	const cb = document.getElementById("auto_Save_Enabled_Checkbox");
	const lbl = document.getElementById("auto_Save_Toggle_Label");
	if(cb) { cb.checked = auto_Save_Enabled; }
	if(lbl)
	{
		lbl.classList.toggle("is_Auto_Save_On", auto_Save_Enabled);
		lbl.title = auto_Save_Enabled
			? ("Auto-Save ON — saves ~1.2s after any edit" + (last_Auto_Save_Time_Str ? (" (last saved " + last_Auto_Save_Time_Str + ")") : ""))
			: "Auto-Save OFF — click to automatically save changes ~1.2s after edits";
	}
}

function init_Auto_Save_Preference()
{
	try
	{
		auto_Save_Enabled = window.localStorage.getItem(AUTO_SAVE_STORAGE_KEY) === "1";
	}
	catch(err)
	{
		auto_Save_Enabled = false;
	}
	sync_Auto_Save_UI();
}

function toggle_Auto_Save_Enabled(checked)
{
	auto_Save_Enabled = Boolean(checked);
	try
	{
		window.localStorage.setItem(AUTO_SAVE_STORAGE_KEY, auto_Save_Enabled ? "1" : "0");
	}
	catch(err)
	{
		console.warn("Could not persist Auto-Save preference:", err);
	}
	sync_Auto_Save_UI();
	if(auto_Save_Enabled)
	{
		if(has_Unsaved_Changes)
		{
			run_Auto_Save_Now();
		}
		else if(typeof show_Toast_Message === "function")
		{
			show_Toast_Message("Auto-Save enabled (~1.2s after edits)", 2200);
		}
	}
	else
	{
		if(auto_Save_Debounce_Timer)
		{
			clearTimeout(auto_Save_Debounce_Timer);
			auto_Save_Debounce_Timer = null;
		}
		if(typeof show_Toast_Message === "function")
		{
			show_Toast_Message("Auto-Save disabled (use Save Changes manually)", 2200);
		}
	}
}

let _auto_Save_Idle_Handle = null;

function mark_State_Dirty()
{
	has_Unsaved_Changes = true;
	window.onbeforeunload = function(){return true};
	if(auto_Save_Enabled)
	{
		if(auto_Save_Debounce_Timer) { clearTimeout(auto_Save_Debounce_Timer); }
		if(_auto_Save_Idle_Handle && typeof cancelIdleCallback === "function")
		{
			cancelIdleCallback(_auto_Save_Idle_Handle);
			_auto_Save_Idle_Handle = null;
		}
		auto_Save_Debounce_Timer = setTimeout(function()
		{
			auto_Save_Debounce_Timer = null;
			if(typeof requestIdleCallback === "function")
			{
				_auto_Save_Idle_Handle = requestIdleCallback(function()
				{
					_auto_Save_Idle_Handle = null;
					run_Auto_Save_Now();
				}, { timeout: 1200 });
			}
			else
			{
				run_Auto_Save_Now();
			}
		}, AUTO_SAVE_DEBOUNCE_MS);
	}
}

function run_Auto_Save_Now()
{
	if(auto_Save_Debounce_Timer)
	{
		clearTimeout(auto_Save_Debounce_Timer);
		auto_Save_Debounce_Timer = null;
	}
	if(_auto_Save_Idle_Handle && typeof cancelIdleCallback === "function")
	{
		cancelIdleCallback(_auto_Save_Idle_Handle);
		_auto_Save_Idle_Handle = null;
	}
	if(!auto_Save_Enabled) { return; }
	save_User_State(true);
}

let profiles_List = [{ id: "default", name: "Default Character" }];
let active_Profile_ID = "default";
let character_Profile_Select_Element = document.getElementById("character_Profile_Select");

function get_Profile_LS_Key(profile_ID)
{
	return (!profile_ID || profile_ID === "default") ? USER_STATE_STORAGE_KEY : (USER_STATE_STORAGE_KEY + "__" + profile_ID);
}

function get_Profile_IDB_Key(profile_ID)
{
	return (!profile_ID || profile_ID === "default") ? IDB_KEY : (IDB_KEY + "__" + profile_ID);
}

function init_Profiles_Registry()
{
	try
	{
		const raw = window.localStorage.getItem(PROFILES_META_STORAGE_KEY);
		if(raw)
		{
			const parsed = JSON.parse(raw);
			if(parsed && Array.isArray(parsed.profiles) && parsed.profiles.length > 0)
			{
				profiles_List = parsed.profiles.filter(p => p && p.id && p.name);
				if(profiles_List.length === 0)
				{
					profiles_List = [{ id: "default", name: "Default Character" }];
				}
				active_Profile_ID = profiles_List.some(p => p.id === parsed.active_ID) ? parsed.active_ID : profiles_List[0].id;
			}
		}
	}
	catch(err)
	{
		console.warn("Could not read character profiles metadata:", err);
	}
	populate_Profile_Dropdown();
}

function save_Profiles_Registry()
{
	const meta = { active_ID: active_Profile_ID, profiles: profiles_List };
	try
	{
		window.localStorage.setItem(PROFILES_META_STORAGE_KEY, JSON.stringify(meta));
	}
	catch(err)
	{
		console.warn("Could not save profiles metadata to localStorage:", err);
	}
	open_User_State_IDB().then(function(db)
	{
		const tx = db.transaction(IDB_STORE, "readwrite");
		tx.objectStore(IDB_STORE).put(meta, IDB_PROFILES_KEY);
	}).catch(function() {});
}

function populate_Profile_Dropdown()
{
	if(!character_Profile_Select_Element)
	{
		return;
	}
	character_Profile_Select_Element.replaceChildren();
	for(let i = 0; i < profiles_List.length; i++)
	{
		const opt = document.createElement("option");
		opt.value = profiles_List[i].id;
		opt.textContent = profiles_List[i].name;
		character_Profile_Select_Element.appendChild(opt);
	}
	character_Profile_Select_Element.value = active_Profile_ID;
}

function switch_Character_Profile(new_Profile_ID)
{
	if(!new_Profile_ID || new_Profile_ID === active_Profile_ID)
	{
		return;
	}
	if(!profiles_List.some(p => p.id === new_Profile_ID))
	{
		return;
	}
	// Auto-save current profile before switching so edits aren't lost
	save_User_State();
	active_Profile_ID = new_Profile_ID;
	save_Profiles_Registry();
	window.onbeforeunload = null;
	window.location.reload();
}

function create_New_Character_Profile()
{
	const name = window.prompt("New character profile name (e.g. Main Tank, HC Alt, Iconic Farm):", "");
	if(!name || !name.trim())
	{
		return;
	}
	const clean = name.trim();
	const clone_Prefs = window.confirm("Copy your custom times, timing profiles, item obtained flags, owned Monster Manual volumes, and saved presets into \"" + clean + "\" (with fresh quest completions)?\n\nClick OK to copy shared preferences, or Cancel to start completely blank.");
	save_User_State();
	const new_ID = "p_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
	profiles_List.push({ id: new_ID, name: clean });

	const new_State = create_Empty_User_State();
	new_State.saved_At = Date.now();
	new_State.last_Seen_Data_Version = APP_DATA_VERSION;
	if(clone_Prefs)
	{
		const curr = build_Current_User_State_Payload();
		new_State.theme = curr.theme;
		new_State.items = JSON.parse(JSON.stringify(curr.items || {}));
		new_State.custom_Rows = JSON.parse(JSON.stringify(curr.custom_Rows || []));
		new_State.presets = JSON.parse(JSON.stringify(curr.presets || {}));
		if(curr.quest_Guides && Array.isArray(curr.quest_Guides.saved_Guides))
		{
			new_State.quest_Guides = {
				saved_Guides: JSON.parse(JSON.stringify(curr.quest_Guides.saved_Guides)),
				active_Guide_ID: curr.quest_Guides.active_Guide_ID || "",
				filter_Only: false,
				hide_Done: false,
				step_Min: "",
				step_Max: "",
				sort_Active: false,
				sort_Mode: curr.quest_Guides.sort_Mode || "next_step",
				sort_Dir: 1,
				step_Done_Map: {}
			};
		}
		new_State.timing = JSON.parse(JSON.stringify(curr.timing || null));
		new_State.column_Widths = JSON.parse(JSON.stringify(curr.column_Widths || {}));
		if(curr.monster_Manual)
		{
			new_State.monster_Manual = {
				owned_Volumes: (curr.monster_Manual.owned_Volumes || []).slice(),
				kills_This_Life: {},
				uniques_This_Life: {},
				current_Life_Started_At: Date.now(),
				include_MM_XP: curr.monster_Manual.include_MM_XP,
				auto_Track_MM_Kills: curr.monster_Manual.auto_Track_MM_Kills,
				kill_Scale: curr.monster_Manual.kill_Scale
			};
		}
		// Copy time overrides & notes only (not completions)
		if(curr.row_Overrides)
		{
			for(const row_ID of Object.keys(curr.row_Overrides))
			{
				const ov = curr.row_Overrides[row_ID];
				const keep = {};
				if(ov.base_Time) { keep.base_Time = ov.base_Time; }
				if(ov.travel_Time) { keep.travel_Time = ov.travel_Time; }
				if(ov.custom_Weight !== undefined) { keep.custom_Weight = ov.custom_Weight; }
				if(ov.notes !== undefined) { keep.notes = ov.notes; }
				if(ov.collectables !== undefined) { keep.collectables = ov.collectables; }
				if(ov.collectables_Typical !== undefined) { keep.collectables_Typical = ov.collectables_Typical; }
				if(ov.collectables_Manual !== undefined) { keep.collectables_Manual = ov.collectables_Manual; }
				if(ov.monster_Kills) { keep.monster_Kills = ov.monster_Kills; }
				if(ov.monster_Kills_Max) { keep.monster_Kills_Max = ov.monster_Kills_Max; }
				if(ov.monster_Kills_Confirmed) { keep.monster_Kills_Confirmed = ov.monster_Kills_Confirmed; }
				if(ov.monster_Kills_Manual !== undefined) { keep.monster_Kills_Manual = ov.monster_Kills_Manual; }
				if(Object.keys(keep).length > 0)
				{
					new_State.row_Overrides[row_ID] = keep;
				}
			}
		}
	}

	active_Profile_ID = new_ID;
	save_Profiles_Registry();
	const json = JSON.stringify(new_State);
	try
	{
		if(json.length <= LOCAL_STORAGE_MAX_BYTES)
		{
			window.localStorage.setItem(get_Profile_LS_Key(new_ID), json);
		}
	}
	catch(err) {}
	save_User_State_To_IDB(new_State, new_ID).finally(function()
	{
		window.onbeforeunload = null;
		window.location.reload();
	});
}

function rename_Active_Character_Profile()
{
	const cur = profiles_List.find(p => p.id === active_Profile_ID);
	if(!cur) { return; }
	const next = window.prompt("Rename character profile:", cur.name);
	if(!next || !next.trim()) { return; }
	cur.name = next.trim();
	save_Profiles_Registry();
	populate_Profile_Dropdown();
}

function delete_Active_Character_Profile()
{
	if(profiles_List.length <= 1)
	{
		window.alert("You must keep at least one character profile. Use 'Reset Saved Data' or 'Start New Life' to clear it instead.");
		return;
	}
	const cur = profiles_List.find(p => p.id === active_Profile_ID);
	if(!cur) { return; }
	if(!window.confirm("Permanently delete character profile \"" + cur.name + "\" and its saved completions/history?"))
	{
		return;
	}
	const del_ID = active_Profile_ID;
	profiles_List = profiles_List.filter(p => p.id !== del_ID);
	active_Profile_ID = profiles_List[0].id;
	try { window.localStorage.removeItem(get_Profile_LS_Key(del_ID)); } catch(err) {}
	clear_User_State_IDB(del_ID).finally(function()
	{
		save_Profiles_Registry();
		window.onbeforeunload = null;
		window.location.reload();
	});
}

let table_Body_Element = document.getElementById("table_Body");
let table_Header_Row_Element = document.getElementById("table_Header_Row");
let download_JSON_Table_Link_Element = document.getElementById("download_JSON_Table_Link");
let download_User_State_Link_Element = document.getElementById("download_User_State_Link");

let filter_Completed_Mode_Select_Element = document.getElementById("filter_Completed_Mode_Select");

let adventure_Tier_Name_To_Checkbox_Element_Map = new Map();
{
	let adventure_Tier_Checkbox_Elements = document.getElementById("adventure_Tiers_Selection_Section").getElementsByClassName("adventure_Tier_Checkbox");
	for(let i = 0; i < adventure_Tier_Checkbox_Elements.length; i++)
	{
		adventure_Tier_Name_To_Checkbox_Element_Map.set(adventure_Tier_Checkbox_Elements[i].value, adventure_Tier_Checkbox_Elements[i]);
	}
}

let available_Adventure_Tiers_Name_To_Checkbox_Element_Map = new Map();
{
	let available_Adventure_Tiers_Checkbox_Elements = document.getElementById("adventure_Tiers_Selection_Section").getElementsByClassName("available_Adventure_Tiers_Checkbox");
	for(let i = 0; i < available_Adventure_Tiers_Checkbox_Elements.length; i++)
	{
		available_Adventure_Tiers_Name_To_Checkbox_Element_Map.set(available_Adventure_Tiers_Checkbox_Elements[i].value, available_Adventure_Tiers_Checkbox_Elements[i]);
	}
}

let adventure_Type_Name_To_Checkbox_Element_Map = new Map();
{
	let adventure_Type_Checkbox_Elements = document.getElementById("adventure_Types_Selection_Section").getElementsByClassName("adventure_Type_Checkbox");
	for(let i = 0; i < adventure_Type_Checkbox_Elements.length; i++)
	{
		adventure_Type_Name_To_Checkbox_Element_Map.set(adventure_Type_Checkbox_Elements[i].value, adventure_Type_Checkbox_Elements[i]);
	}
}

// Populated dynamically by populate_Dynamic_Filter_Sections() in filters.js
let adventure_Pack_Name_To_Checkbox_Element_Map = new Map();
let saga_Name_To_Checkbox_Element_Map = new Map();
let patron_Name_To_Checkbox_Element_Map = new Map();
let location_Name_To_Checkbox_Element_Map = new Map();
let quest_Tag_Name_To_Checkbox_Element_Map = new Map();

let level_Lower_Limit_Input_Box_Element = document.getElementById("level_Lower_Limit_Input_Box");
let level_Upper_Limit_Input_Box_Element = document.getElementById("level_Upper_Limit_Input_Box");

let total_Experience_Lower_Limit_Input_Box_Element = document.getElementById("total_Experience_Lower_Limit_Input_Box");
let total_Experience_Upper_Limit_Input_Box_Element = document.getElementById("total_Experience_Upper_Limit_Input_Box");

let time_Lower_Limit_Input_Box_Element = document.getElementById("time_Lower_Limit_Input_Box");
let time_Upper_Limit_Input_Box_Element = document.getElementById("time_Upper_Limit_Input_Box");

let available_Favor_Lower_Limit_Input_Box_Element = document.getElementById("available_Favor_Lower_Limit_Input_Box");
let available_Favor_Upper_Limit_Input_Box_Element = document.getElementById("available_Favor_Upper_Limit_Input_Box");

let total_Favor_Lower_Limit_Input_Box_Element = document.getElementById("total_Favor_Lower_Limit_Input_Box");
let total_Favor_Upper_Limit_Input_Box_Element = document.getElementById("total_Favor_Upper_Limit_Input_Box");

let experience_Weight_Input_Box_Element = document.getElementById("experience_Weight_Input_Box");
let reaper_Experience_Weight_Input_Box_Element = document.getElementById("reaper_Experience_Weight_Input_Box");
let favor_Weight_Input_Box_Element = document.getElementById("favor_Weight_Input_Box");
let collectable_Weight_Input_Box_Element = document.getElementById("collectable_Weight_Input_Box");
let collectable_Estimator_Pct_Input_Box_Element = document.getElementById("collectable_Estimator_Pct_Input_Box");
let sentient_Experience_Weight_Input_Box_Element = document.getElementById("sentient_Experience_Weight_Input_Box");
let reaper_Fragment_Weight_Input_Box_Element = document.getElementById("reaper_Fragment_Weight_Input_Box");
let platinum_Weight_Input_Box_Element = document.getElementById("platinum_Weight_Input_Box");
let platinum_Loot_Style_Select_Element = document.getElementById("platinum_Loot_Style_Select");
let platinum_Haggle_Input_Box_Element = document.getElementById("platinum_Haggle_Input_Box");
let custom_Weight_Multiplier_Input_Box_Element = document.getElementById("custom_Weight_Multiplier_Input_Box");
let proximity_Min_Per_Load_Input_Box_Element = document.getElementById("proximity_Min_Per_Load_Input_Box");
let proximity_Walk_Extra_Min_Input_Box_Element = document.getElementById("proximity_Walk_Extra_Min_Input_Box");
let proximity_Amortize_Mode_Select_Element = document.getElementById("proximity_Amortize_Mode_Select");
let travel_Time_Mode_Select_Element = document.getElementById("travel_Time_Mode_Select");
let cluster_Density_Weight_Input_Box_Element = document.getElementById("cluster_Density_Weight_Input_Box");
let weight_Over_Time_Lower_Limit_Input_Box_Element = document.getElementById("weight_Over_Time_Lower_Limit_Input_Box");

let contains_Phrases_Input_Box_Element = document.getElementById("contains_Phrases_Input_Box");
let does_Not_Contain_Phrases_Input_Box_Element = document.getElementById("does_Not_Contain_Phrases_Input_Box");
let search_Item_Modifiers_Checkbox_Element = document.getElementById("search_Item_Modifiers_Checkbox");
let filter_Preset_Dropdown_Element = document.getElementById("filter_Preset_Dropdown");
let new_Preset_Name_Input_Box_Element = document.getElementById("new_Preset_Name_Input_Box");
let dark_Mode_Toggle_Button_Element = document.getElementById("dark_Mode_Toggle_Button");
let filtered_Summary_Bar_Element = document.getElementById("filtered_Summary_Bar");
let number_Of_Items_Sorted_Element = document.getElementById("number_Of_Items_Sorted");
let table_Load_Status_Element = document.getElementById("table_Load_Status");

let personal_Experience_Multiplier_Input_Box_Element = document.getElementById("personal_Experience_Multiplier_Input_Box");
let server_Modifier_Input_Box_Element = document.getElementById("server_Modifier_Input_Box");
let difficulty_Rule_Dropdown_Element = document.getElementById("difficulty_Rule_Dropdown");
let subsequent_Completion_Rule_Dropdown_Element = document.getElementById("subsequent_Completion_Rule_Dropdown");
let legendary_Repeat_Reaper_Checkbox_Element = document.getElementById("legendary_Repeat_Reaper_Checkbox");
let assumed_Reaper_Level_Input_Box_Element = document.getElementById("assumed_Reaper_Level_Input_Box");
let legendary_Reaper_Level_Input_Box_Element = document.getElementById("legendary_Reaper_Level_Input_Box");
let default_Challenge_Level_Input_Box_Element = document.getElementById("default_Challenge_Level_Input_Box");
let use_Level_Override_Checkbox_Element = document.getElementById("use_Level_Override_Checkbox");
let level_Override_Input_Box_Element = document.getElementById("level_Override_Input_Box");
let use_Personal_Level_Only_Checkbox_Element = document.getElementById("use_Personal_Level_Only_Checkbox");
let underlevel_Time_Slowdown_Input_Box_Element = document.getElementById("underlevel_Time_Slowdown_Input_Box");
let vip_Drop_Bonus_Input_Box_Element = document.getElementById("vip_Drop_Bonus_Input_Box");
let elixir_Drop_Bonus_Input_Box_Element = document.getElementById("elixir_Drop_Bonus_Input_Box");
let djinn_Drop_Bonus_Input_Box_Element = document.getElementById("djinn_Drop_Bonus_Input_Box");
let auto_Reaper_Drop_Bonus_Checkbox_Element = document.getElementById("auto_Reaper_Drop_Bonus_Checkbox");
let named_Item_Chance_Increase_Input_Box_Element = document.getElementById("named_Item_Chance_Increase_Input_Box");
let zero_Loot_When_Ransacked_Checkbox_Element = document.getElementById("zero_Loot_When_Ransacked_Checkbox");
let smart_Optional_XP_Threshold_Input_Element = document.getElementById("smart_Optional_XP_Threshold_Input");
let smart_Optional_Named_Chests_Checkbox_Element = document.getElementById("smart_Optional_Named_Chests_Checkbox");
let smart_Optional_Wilderness_Checkbox_Element = document.getElementById("smart_Optional_Wilderness_Checkbox");
let goal_Life_Type_Select_Element = document.getElementById("goal_Life_Type_Select");
let goal_Target_Level_Select_Element = document.getElementById("goal_Target_Level_Select");
let goal_Current_XP_Input_Element = document.getElementById("goal_Current_XP_Input");
let include_Saga_Experience_In_Total_Experience_Checkbox_Element = document.getElementById("include_Saga_Experience_In_Total_Experience_Checkbox");
let include_Monster_Manual_XP_Checkbox_Element = document.getElementById("include_Monster_Manual_XP_Checkbox");
let combine_Monster_Manual_XP_Display_Checkbox_Element = document.getElementById("combine_Monster_Manual_XP_Display_Checkbox");
let auto_Track_MM_Kills_Checkbox_Element = document.getElementById("auto_Track_MM_Kills_Checkbox");
let mm_Kill_Scale_Input_Box_Element = document.getElementById("mm_Kill_Scale_Input_Box");
let mm_Volumes_Container_Element = document.getElementById("mm_Volumes_Container");
let mm_Search_Input_Box_Element = document.getElementById("mm_Search_Input_Box");
let mm_Tracker_List_Element = document.getElementById("mm_Tracker_List");
let mm_Summary_Stats_Element = document.getElementById("mm_Summary_Stats");

let timing_Profile_Names = ["Default"];
let active_Timing_Profile_Name = "Default";

let active_Timing_Profile_Dropdown_Element = document.getElementById("active_Timing_Profile_Dropdown");
let new_Timing_Profile_Name_Input_Box_Element = document.getElementById("new_Timing_Profile_Name_Input_Box");
let new_Timing_Profile_Source_Dropdown_Element = document.getElementById("new_Timing_Profile_Source_Dropdown");
let new_Timing_Profile_Base_Time_Multiplier_Input_Box_Element = document.getElementById("new_Timing_Profile_Base_Time_Multiplier_Input_Box");
let new_Timing_Profile_Base_Time_Addition_Input_Box_Element = document.getElementById("new_Timing_Profile_Base_Time_Addition_Input_Box");
let new_Timing_Profile_Base_Time_Minimum_Input_Box_Element = document.getElementById("new_Timing_Profile_Base_Time_Minimum_Input_Box");
let new_Timing_Profile_Base_Time_Maximum_Input_Box_Element = document.getElementById("new_Timing_Profile_Base_Time_Maximum_Input_Box");
let new_Timing_Profile_Travel_Time_Multiplier_Input_Box_Element = document.getElementById("new_Timing_Profile_Travel_Time_Multiplier_Input_Box");
let new_Timing_Profile_Travel_Time_Addition_Input_Box_Element = document.getElementById("new_Timing_Profile_Travel_Time_Addition_Input_Box");
let new_Timing_Profile_Travel_Time_Minimum_Input_Box_Element = document.getElementById("new_Timing_Profile_Travel_Time_Minimum_Input_Box");
let new_Timing_Profile_Travel_Time_Maximum_Input_Box_Element = document.getElementById("new_Timing_Profile_Travel_Time_Maximum_Input_Box");
let rename_Timing_Profile_Name_Input_Box_Element = document.getElementById("rename_Timing_Profile_Name_Input_Box");

let character_Name_Input_Box_Element = document.getElementById("character_Name_Input_Box");
let server_Dropdown_Menu_Element = document.getElementById("server_Dropdown_Menu");
let autocomplete_Adventures_On_Exit_Checkbox_Element = document.getElementById("autocomplete_Adventures_On_Exit_Checkbox");
let autocomplete_Adventures_Error_Message_Element = document.getElementById("autocomplete_Adventures_Error_Message");
let current_Character_Name_Element = document.getElementById("current_Character_Name");
let current_Character_Level_Element = document.getElementById("current_Character_Level");
let highest_Level_Of_Group_Members_Element = document.getElementById("highest_Level_Of_Group_Members");
let current_Adventure_Element = document.getElementById("current_Adventure");
let current_Location_Element = document.getElementById("current_Location");
let last_Completed_Adventure_Name_Element = document.getElementById("last_Completed_Adventure_Name");
let last_Completed_Adventure_Duration_Element = document.getElementById("last_Completed_Adventure_Duration");
let held_Party_Quests_Status_Element = document.getElementById("held_Party_Quests_Status");
let auto_Track_Travel_Time_Checkbox_Element = document.getElementById("auto_Track_Travel_Time_Checkbox");
let time_Update_Mode_Dropdown_Element = document.getElementById("time_Update_Mode_Dropdown");
let time_Update_Min_Minutes_Input_Box_Element = document.getElementById("time_Update_Min_Minutes_Input_Box");
let time_Update_Within_Pct_Input_Box_Element = document.getElementById("time_Update_Within_Pct_Input_Box");
let sticky_Top_Bars_Wrapper_Element = document.getElementById("sticky_Top_Bars_Wrapper");
let active_Party_Quests_Bar_Element = document.getElementById("active_Party_Quests_Bar");
let active_Party_Quests_List_Element = document.getElementById("active_Party_Quests_List");
let last_Completed_Bar_Element = document.getElementById("last_Completed_Bar");
let recent_Completions_Dropdown_Element = document.getElementById("recent_Completions_Dropdown");
let last_Completed_Summary_Element = document.getElementById("last_Completed_Summary");

let adventure_Name_To_Table_Index_Map = new Map();
let row_ID_To_Index_Map = new Map();
let table_Row_Elements = [];
let BASE_ROWS_BY_ID = new Map();
let ITEMS_BY_ID = new Map();
let owned_Legacy_Item_Keys = new Set();

function is_Legacy_Item_Owned(item_Key)
{
	return Boolean(item_Key && owned_Legacy_Item_Keys.has(item_Key));
}

function set_Legacy_Item_Owned(item_Key, is_Owned)
{
	if(!item_Key) { return; }
	const prev = owned_Legacy_Item_Keys.has(item_Key);
	const next = Boolean(is_Owned);
	if(prev === next) { return; }
	const apply_Legacy_Owned = (val) =>
	{
		if(val) { owned_Legacy_Item_Keys.add(item_Key); }
		else { owned_Legacy_Item_Keys.delete(item_Key); }
		mark_State_Dirty();
		if(typeof _gp_Catalog_Cache !== "undefined") { _gp_Catalog_Cache = null; }
		if(typeof render_Gear_Planner_Tab === "function")
		{
			const gp_Host = typeof document !== "undefined" ? document.getElementById("pl_Panel_gear_planner") : null;
			if(gp_Host && gp_Host.innerHTML) { render_Gear_Planner_Tab(); }
		}
		if(typeof render_Item_Inspector_Modal === "function" && typeof _item_Inspector_Active_Key !== "undefined" && _item_Inspector_Active_Key === item_Key)
		{
			render_Item_Inspector_Modal();
		}
	};
	if(typeof push_Undo_Action === "function")
	{
		push_Undo_Action((next ? "Mark legacy item owned in bank: " : "Remove legacy item from bank: ") + item_Key, function()
		{
			apply_Legacy_Owned(prev);
		});
	}
	apply_Legacy_Owned(next);
}
let patron_Extra_Favor_Weights = new Map();
let recent_Completions = [];
let custom_Filter_Presets = {};
let current_Theme = "light";
let MONSTER_MANUAL_BY_NAME = new Map();
let owned_Monster_Manual_Volumes = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
let monster_Manual_Kills_This_Life = {};
let monster_Manual_Uniques_This_Life = {};
let current_Life_Started_At = 0;
let current_Sort_Selection = 1;
let current_Character_Level = 1;
let highest_Level_Of_Group_Members = 1;
let has_Live_Character_Loaded = false;
let user_State = create_Empty_User_State();

function create_Empty_User_State()
{
	return {
		schema_Version: USER_STATE_SCHEMA_VERSION,
		saved_At: 0,
		last_Seen_Data_Version: APP_DATA_VERSION,
		theme: "light",
		row_Overrides: {},
		items: {},
		custom_Rows: [],
		presets: {},
		filters: null,
		global_Modifiers: null,
		goal_Planner: null,
		patron_Favor_Weights: {},
		recent_Completions: [],
		monster_Manual: null,
		sort: null,
		timing: null,
		column_Widths: {},
		column_Order: null,
		autocomplete: null
	};
}

function apply_Theme(theme_Name)
{
	current_Theme = (theme_Name === "dark") ? "dark" : "light";
	document.body.classList.toggle("dark_Mode", current_Theme === "dark");
	if(dark_Mode_Toggle_Button_Element)
	{
		dark_Mode_Toggle_Button_Element.textContent = current_Theme === "dark" ? "Light" : "Dark";
	}
	try
	{
		window.localStorage.setItem(THEME_STORAGE_KEY, current_Theme);
	}
	catch(err)
	{
		// ignore storage errors for theme hint
	}
}

function toggle_Dark_Mode()
{
	apply_Theme(current_Theme === "dark" ? "light" : "dark");
	if(typeof is_Hub_Map_Visible === "function" && is_Hub_Map_Visible() && typeof render_Hub_Map_Tab === "function")
	{
		render_Hub_Map_Tab();
	}
}

function get_Row_ID(row)
{
	if(row._row_ID)
	{
		return row._row_ID;
	}
	const prefix = row.entry_Kind === "custom" ? "custom::" : "";
	const id = prefix + row.adventure_Tier + "::" + row.adventure_Name;
	row._row_ID = id;
	return id;
}

function get_Row_Index_From_Element(el)
{
	const tr = el && el.closest ? el.closest("tr") : null;
	if(!tr)
	{
		return -1;
	}
	if(tr.dataset && tr.dataset.rowId && row_ID_To_Index_Map.has(tr.dataset.rowId))
	{
		return row_ID_To_Index_Map.get(tr.dataset.rowId);
	}
	return tr.rowIndex - 1;
}

function get_Item_Short_Key(item_Link)
{
	return String(item_Link || "").replace(/^https:\/\/ddowiki\.com\/page\//, "");
}

function init_Monster_Manual_Registry()
{
	MONSTER_MANUAL_BY_NAME.clear();
	if(typeof MONSTER_MANUAL_TYPES === "undefined" || !Array.isArray(MONSTER_MANUAL_TYPES))
	{
		return;
	}
	for(let i = 0; i < MONSTER_MANUAL_TYPES.length; i++)
	{
		const entry = MONSTER_MANUAL_TYPES[i];
		MONSTER_MANUAL_BY_NAME.set(entry.name, entry);
	}
}

const _BASE_EMPTY_ARR = Object.freeze([]);
const _BASE_EMPTY_OBJ = Object.freeze({});

function capture_Base_Snapshot()
{
	BASE_ROWS_BY_ID.clear();
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		if(!row.entry_Kind)
		{
			row.entry_Kind = row.adventure_Type === "Raid" ? "raid" : "quest";
		}
		const id = get_Row_ID(row);
		if(!row.monster_Kills || typeof row.monster_Kills !== "object")
		{
			const def_Kills = (typeof DEFAULT_QUEST_MONSTER_KILLS !== "undefined" && DEFAULT_QUEST_MONSTER_KILLS[id])
				? Object.assign({}, DEFAULT_QUEST_MONSTER_KILLS[id])
				: {};
			row.monster_Kills = def_Kills;
		}
		if(!Array.isArray(row.completed_Difficulties))
		{
			row.completed_Difficulties = [];
		}
		if(!Array.isArray(row.quest_Tags))
		{
			row.quest_Tags = [];
		}
		if(typeof DEFAULT_QUEST_DANGER_TAGS !== "undefined" && Array.isArray(DEFAULT_QUEST_DANGER_TAGS[id]))
		{
			const d_Tags = DEFAULT_QUEST_DANGER_TAGS[id];
			for(let dt = 0; dt < d_Tags.length; dt++)
			{
				if(!row.quest_Tags.includes(d_Tags[dt])) { row.quest_Tags.push(d_Tags[dt]); }
			}
		}
		const opts = row.optional_Objectives;
		const opt_Len = opts ? opts.length : 0;
		const opt_Inc = opt_Len > 0 ? new Array(opt_Len) : _BASE_EMPTY_ARR;
		const opt_Titles = opt_Len > 0 ? new Array(opt_Len) : _BASE_EMPTY_ARR;
		for(let j = 0; j < opt_Len; j++)
		{
			opt_Inc[j] = opts[j].included;
			opt_Titles[j] = opts[j].title;
		}
		const has_MK = Object.keys(row.monster_Kills).length > 0;
		const has_MK_Max = Boolean(row.monster_Kills_Max && Object.keys(row.monster_Kills_Max).length > 0);
		const has_MK_Conf = Boolean(row.monster_Kills_Confirmed && Object.keys(row.monster_Kills_Confirmed).length > 0);
		BASE_ROWS_BY_ID.set(id, {
			completed: row.completed,
			completed_Difficulties: row.completed_Difficulties.length > 0 ? row.completed_Difficulties.slice() : _BASE_EMPTY_ARR,
			experience_Modifiers: row.experience_Modifiers.slice(),
			optional_Included: opt_Inc,
			optional_Titles: opt_Titles,
			base_Time: Object.assign({}, row.base_Time),
			travel_Time: Object.assign({}, row.travel_Time),
			collectables: row.collectables,
			collectables_Typical: row.collectables_Typical ?? null,
			collectables_Manual: Boolean(row.collectables_Manual),
			custom_Weight: row.custom_Weight,
			notes: row.notes,
			quest_Tags: row.quest_Tags.length > 0 ? row.quest_Tags.slice() : _BASE_EMPTY_ARR,
			damage_Reduction_Information: row.damage_Reduction_Information,
			difficulty_Override: row.difficulty_Override || "Global",
			reaper_Level_Override: Number(row.reaper_Level_Override || 0),
			challenge_Level_Override: Number(row.challenge_Level_Override || 0),
			monster_Kills: has_MK ? Object.assign({}, row.monster_Kills) : _BASE_EMPTY_OBJ,
			monster_Kills_Max: has_MK_Max ? Object.assign({}, row.monster_Kills_Max) : _BASE_EMPTY_OBJ,
			monster_Kills_Confirmed: has_MK_Conf ? Object.assign({}, row.monster_Kills_Confirmed) : _BASE_EMPTY_OBJ,
			monster_Kills_Manual: Boolean(row.monster_Kills_Manual)
		});
	}
}

function build_Items_Registry()
{
	ITEMS_BY_ID.clear();
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const items = table_Body_Array[i].available_Items || [];
		for(let j = 0; j < items.length; j++)
		{
			const it = items[j];
			const key = get_Item_Short_Key(it.item_Link);
			if(!key)
			{
				continue;
			}
			let entry = ITEMS_BY_ID.get(key);
			if(!entry)
			{
				const saved_Item = (user_State.items && user_State.items[key]) || {};
				entry = {
					id: key,
					name: it.item_Name,
					link: it.item_Link,
					ml: it.item_Minimum_Level,
					type: it.item_Type,
					note: it.item_Note || "",
					obtained: Boolean(saved_Item.obtained),
					custom_Value: Number(saved_Item.custom_Value || 0),
					row_IDs: []
				};
				ITEMS_BY_ID.set(key, entry);
			}
			const r_ID = get_Row_ID(table_Body_Array[i]);
			if(!entry.row_IDs.includes(r_ID))
			{
				entry.row_IDs.push(r_ID);
			}
		}
	}
}

function shallow_Object_Diff(curr, base)
{
	if(curr === base) { return null; }
	const c = curr || _BASE_EMPTY_OBJ;
	const b = base || _BASE_EMPTY_OBJ;
	let diff = null;
	for(const k in c)
	{
		if(Object.prototype.hasOwnProperty.call(c, k) && c[k] !== b[k])
		{
			if(!diff) { diff = {}; }
			diff[k] = c[k];
		}
	}
	for(const k in b)
	{
		if(Object.prototype.hasOwnProperty.call(b, k) && !Object.prototype.hasOwnProperty.call(c, k) && b[k] !== undefined)
		{
			if(!diff) { diff = {}; }
			diff[k] = undefined;
		}
	}
	return diff;
}

function arrays_Equal(a, b)
{
	if(!a || !b || a.length !== b.length)
	{
		return false;
	}
	for(let i = 0; i < a.length; i++)
	{
		if(a[i] !== b[i])
		{
			return false;
		}
	}
	return true;
}

function compute_Row_Override(row, base)
{
	const diff = {};
	let has_Change = false;
	if(row.completed !== base.completed)
	{
		diff.completed = row.completed;
		has_Change = true;
	}
	if(!arrays_Equal(row.experience_Modifiers, base.experience_Modifiers))
	{
		diff.experience_Modifiers = row.experience_Modifiers.slice();
		has_Change = true;
	}
	const opt_Diff = {};
	let opt_Changed = false;
	for(let i = 0; i < row.optional_Objectives.length; i++)
	{
		const opt = row.optional_Objectives[i];
		const base_Idx = base.optional_Titles.indexOf(opt.title);
		const base_Inc = base_Idx !== -1 ? base.optional_Included[base_Idx] : false;
		if(opt.included !== base_Inc)
		{
			opt_Diff[opt.title] = opt.included;
			opt_Changed = true;
		}
	}
	if(opt_Changed)
	{
		diff.optional_Included = opt_Diff;
		has_Change = true;
	}
	const base_Time_Diff = shallow_Object_Diff(row.base_Time, base.base_Time);
	if(base_Time_Diff)
	{
		diff.base_Time = base_Time_Diff;
		has_Change = true;
	}
	const travel_Time_Diff = shallow_Object_Diff(row.travel_Time, base.travel_Time);
	if(travel_Time_Diff)
	{
		diff.travel_Time = travel_Time_Diff;
		has_Change = true;
	}
	const scalar_Keys = ["collectables", "custom_Weight", "notes", "damage_Reduction_Information"];
	for(let i = 0; i < scalar_Keys.length; i++)
	{
		const k = scalar_Keys[i];
		if(row[k] !== base[k])
		{
			diff[k] = row[k];
			has_Change = true;
		}
	}
	const curr_CD = Array.isArray(row.completed_Difficulties) ? row.completed_Difficulties : [];
	if(!arrays_Equal(curr_CD, base.completed_Difficulties || []))
	{
		diff.completed_Difficulties = curr_CD.slice();
		has_Change = true;
	}
	const curr_Diff = row.difficulty_Override || "Global";
	if(curr_Diff !== (base.difficulty_Override || "Global"))
	{
		diff.difficulty_Override = curr_Diff;
		has_Change = true;
	}
	const curr_RL = Number(row.reaper_Level_Override || 0);
	if(curr_RL !== Number(base.reaper_Level_Override || 0))
	{
		diff.reaper_Level_Override = curr_RL;
		has_Change = true;
	}
	const curr_CL = Number(row.challenge_Level_Override || 0);
	if(curr_CL !== Number(base.challenge_Level_Override || 0))
	{
		diff.challenge_Level_Override = curr_CL;
		has_Change = true;
	}
	const mk_Diff = shallow_Object_Diff(row.monster_Kills || {}, base.monster_Kills || {});
	if(mk_Diff)
	{
		diff.monster_Kills = Object.assign({}, row.monster_Kills || {});
		has_Change = true;
	}
	const mk_Max_Diff = shallow_Object_Diff(row.monster_Kills_Max || {}, base.monster_Kills_Max || {});
	if(mk_Max_Diff)
	{
		diff.monster_Kills_Max = Object.assign({}, row.monster_Kills_Max || {});
		has_Change = true;
	}
	const mk_Conf_Diff = shallow_Object_Diff(row.monster_Kills_Confirmed || {}, base.monster_Kills_Confirmed || {});
	if(mk_Conf_Diff)
	{
		diff.monster_Kills_Confirmed = Object.assign({}, row.monster_Kills_Confirmed || {});
		has_Change = true;
	}
	if(Boolean(row.monster_Kills_Manual) !== Boolean(base.monster_Kills_Manual))
	{
		diff.monster_Kills_Manual = Boolean(row.monster_Kills_Manual);
		has_Change = true;
	}
	if(Boolean(row.collectables_Manual) !== Boolean(base.collectables_Manual))
	{
		diff.collectables_Manual = Boolean(row.collectables_Manual);
		has_Change = true;
	}
	const cur_Col_Typ = (row.collectables_Typical !== undefined && row.collectables_Typical !== null) ? Number(row.collectables_Typical) : null;
	const base_Col_Typ = (base.collectables_Typical !== undefined && base.collectables_Typical !== null) ? Number(base.collectables_Typical) : null;
	if(cur_Col_Typ !== base_Col_Typ)
	{
		diff.collectables_Typical = cur_Col_Typ;
		has_Change = true;
	}
	if(Boolean(row.wilderness_Time_Tracked) === true)
	{
		diff.wilderness_Time_Tracked = true;
		has_Change = true;
	}
	if(Boolean(row.skip_This_Life) === true)
	{
		diff.skip_This_Life = true;
		has_Change = true;
	}
	if(Boolean(row.force_Include_This_Life) === true)
	{
		diff.force_Include_This_Life = true;
		has_Change = true;
	}
	if(row.hub_Door_Time !== undefined && row.hub_Door_Time !== null && Number.isFinite(Number(row.hub_Door_Time)))
	{
		const def_Door = Number((base.travel_Time && base.travel_Time.Default) || 0);
		if(Math.abs(Number(row.hub_Door_Time) - def_Door) > 0.0005)
		{
			diff.hub_Door_Time = Number(row.hub_Door_Time);
			has_Change = true;
		}
	}
	if(row.travel_Measured_From)
	{
		diff.travel_Measured_From = String(row.travel_Measured_From);
		has_Change = true;
	}
	const curr_Tags = Array.isArray(row.quest_Tags) ? row.quest_Tags : [];
	const base_Tags = Array.isArray(base.quest_Tags) ? base.quest_Tags : [];
	if(!arrays_Equal(curr_Tags, base_Tags))
	{
		diff.quest_Tags = curr_Tags.slice();
		has_Change = true;
	}
	const curr_Combat_Diff = Number(row.combat_Difficulty_Override || 0);
	if(curr_Combat_Diff >= 1 && curr_Combat_Diff <= 5)
	{
		diff.combat_Difficulty_Override = curr_Combat_Diff;
		has_Change = true;
	}
	return has_Change ? diff : null;
}

function apply_Row_Override(row, ov)
{
	if(!ov)
	{
		return;
	}
	if(typeof ov.completed === "boolean") { row.completed = ov.completed; }
	if(Array.isArray(ov.experience_Modifiers) && ov.experience_Modifiers.length === row.experience_Modifiers.length)
	{
		row.experience_Modifiers = ov.experience_Modifiers.map(Number);
	}
	if(ov.optional_Included && typeof ov.optional_Included === "object")
	{
		for(let i = 0; i < row.optional_Objectives.length; i++)
		{
			const opt = row.optional_Objectives[i];
			if(Object.prototype.hasOwnProperty.call(ov.optional_Included, opt.title))
			{
				opt.included = Boolean(ov.optional_Included[opt.title]);
			}
		}
	}
	if(ov.base_Time && typeof ov.base_Time === "object")
	{
		for(const k of Object.keys(ov.base_Time))
		{
			if(ov.base_Time[k] === undefined) { delete row.base_Time[k]; } else { row.base_Time[k] = ov.base_Time[k]; }
		}
	}
	if(ov.travel_Time && typeof ov.travel_Time === "object")
	{
		for(const k of Object.keys(ov.travel_Time))
		{
			if(ov.travel_Time[k] === undefined) { delete row.travel_Time[k]; } else { row.travel_Time[k] = ov.travel_Time[k]; }
		}
	}
	const scalar_Keys = ["collectables", "custom_Weight", "notes", "damage_Reduction_Information"];
	for(let i = 0; i < scalar_Keys.length; i++)
	{
		const k = scalar_Keys[i];
		if(Object.prototype.hasOwnProperty.call(ov, k))
		{
			row[k] = ov[k];
		}
	}
	if(Array.isArray(ov.completed_Difficulties))
	{
		row.completed_Difficulties = ov.completed_Difficulties.slice();
	}
	else if(row.completed === true && (!Array.isArray(row.completed_Difficulties) || row.completed_Difficulties.length === 0))
	{
		// Backwards-compatible migration from legacy boolean completed flag
		row.completed_Difficulties = [row.adventure_Type === "Solo Quest" ? "Solo" : (row.adventure_Type === "Reaper Unavailable" ? "Elite" : "Reaper")];
	}
	if(typeof ov.difficulty_Override === "string")
	{
		row.difficulty_Override = ov.difficulty_Override;
	}
	if(ov.reaper_Level_Override !== undefined)
	{
		row.reaper_Level_Override = Number(ov.reaper_Level_Override || 0);
	}
	if(ov.challenge_Level_Override !== undefined)
	{
		row.challenge_Level_Override = Number(ov.challenge_Level_Override || 0);
	}
	if(ov.monster_Kills && typeof ov.monster_Kills === "object")
	{
		row.monster_Kills = Object.assign({}, ov.monster_Kills);
	}
	if(ov.monster_Kills_Max && typeof ov.monster_Kills_Max === "object")
	{
		row.monster_Kills_Max = Object.assign({}, ov.monster_Kills_Max);
	}
	if(ov.monster_Kills_Confirmed && typeof ov.monster_Kills_Confirmed === "object")
	{
		row.monster_Kills_Confirmed = Object.assign({}, ov.monster_Kills_Confirmed);
	}
	if(ov.monster_Kills_Manual !== undefined)
	{
		row.monster_Kills_Manual = Boolean(ov.monster_Kills_Manual);
	}
	if(ov.collectables_Manual !== undefined)
	{
		row.collectables_Manual = Boolean(ov.collectables_Manual);
	}
	if(ov.collectables_Typical !== undefined)
	{
		row.collectables_Typical = (ov.collectables_Typical === null) ? null : Number(ov.collectables_Typical);
	}
	if(ov.wilderness_Time_Tracked !== undefined)
	{
		row.wilderness_Time_Tracked = Boolean(ov.wilderness_Time_Tracked);
	}
	if(ov.skip_This_Life !== undefined)
	{
		row.skip_This_Life = Boolean(ov.skip_This_Life);
	}
	if(ov.force_Include_This_Life !== undefined)
	{
		row.force_Include_This_Life = Boolean(ov.force_Include_This_Life);
	}
	if(ov.hub_Door_Time !== undefined && Number.isFinite(Number(ov.hub_Door_Time)))
	{
		row.hub_Door_Time = Number(ov.hub_Door_Time);
	}
	if(typeof ov.travel_Measured_From === "string")
	{
		row.travel_Measured_From = ov.travel_Measured_From;
	}
	if(Array.isArray(ov.quest_Tags))
	{
		row.quest_Tags = ov.quest_Tags.map(t => String(t) === "Auto-Fail" ? "Failure Mechanic" : String(t));
	}
	if(ov.combat_Difficulty_Override !== undefined)
	{
		const n_CD = Number(ov.combat_Difficulty_Override || 0);
		if(Number.isInteger(n_CD) && n_CD >= 1 && n_CD <= 5) { row.combat_Difficulty_Override = n_CD; }
		else { delete row.combat_Difficulty_Override; }
	}
}

function collect_Checkbox_Map_State(map)
{
	const checked = [];
	for(const entry of map)
	{
		if(entry[1].checked === true)
		{
			checked.push(entry[0]);
		}
	}
	return checked;
}

function restore_Checkbox_Map_State(map, checked_List)
{
	if(!Array.isArray(checked_List))
	{
		return;
	}
	const set = new Set(checked_List);
	for(const entry of map)
	{
		entry[1].checked = set.has(entry[0]);
	}
}

function build_Current_User_State_Payload()
{
	const row_Overrides = {};
	const custom_Rows = [];
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		const id = get_Row_ID(row);
		const base = BASE_ROWS_BY_ID.get(id);
		if(!base)
		{
			custom_Rows.push(row);
			continue;
		}
		const diff = compute_Row_Override(row, base);
		if(diff)
		{
			row_Overrides[id] = diff;
		}
	}

	const items_Overlay = {};
	for(const entry of ITEMS_BY_ID)
	{
		const it = entry[1];
		if(it.obtained || it.custom_Value !== 0)
		{
			items_Overlay[it.id] = { obtained: it.obtained, custom_Value: it.custom_Value };
		}
	}

	const patron_Weights_Obj = {};
	for(const entry of patron_Extra_Favor_Weights)
	{
		if(Number(entry[1]) !== 0)
		{
			patron_Weights_Obj[entry[0]] = Number(entry[1]);
		}
	}

	return {
		schema_Version: USER_STATE_SCHEMA_VERSION,
		saved_At: Date.now(),
		last_Seen_Data_Version: APP_DATA_VERSION,
		theme: current_Theme,
		row_Overrides: row_Overrides,
		items: items_Overlay,
		custom_Rows: custom_Rows,
		presets: Object.assign({}, custom_Filter_Presets),
		patron_Favor_Weights: patron_Weights_Obj,
		recent_Completions: recent_Completions.slice(0, 1000),
		monster_Manual: {
			owned_Volumes: Array.from(owned_Monster_Manual_Volumes).sort((a, b) => a - b),
			kills_This_Life: Object.assign({}, monster_Manual_Kills_This_Life),
			uniques_This_Life: Object.assign({}, monster_Manual_Uniques_This_Life),
			current_Life_Started_At: Number(current_Life_Started_At || 0),
			include_MM_XP: include_Monster_Manual_XP_Checkbox_Element ? include_Monster_Manual_XP_Checkbox_Element.checked : true,
			combine_MM_XP_Display: Boolean(combine_Monster_Manual_XP_Display_Checkbox_Element && combine_Monster_Manual_XP_Display_Checkbox_Element.checked),
			auto_Track_MM_Kills: auto_Track_MM_Kills_Checkbox_Element ? auto_Track_MM_Kills_Checkbox_Element.checked : true,
			kill_Scale: mm_Kill_Scale_Input_Box_Element ? mm_Kill_Scale_Input_Box_Element.value : "1"
		},
		global_Modifiers: {
			personal_XP: personal_Experience_Multiplier_Input_Box_Element ? personal_Experience_Multiplier_Input_Box_Element.value : "1.15",
			server_Bonus: server_Modifier_Input_Box_Element ? server_Modifier_Input_Box_Element.value : "0",
			difficulty_Rule: difficulty_Rule_Dropdown_Element ? difficulty_Rule_Dropdown_Element.value : "highest_incomplete_reaper",
			subsequent_Completion_Rule: subsequent_Completion_Rule_Dropdown_Element ? subsequent_Completion_Rule_Dropdown_Element.value : "step_down",
			legendary_Repeat_Reaper: legendary_Repeat_Reaper_Checkbox_Element ? legendary_Repeat_Reaper_Checkbox_Element.checked : true,
			reaper_Level: assumed_Reaper_Level_Input_Box_Element ? assumed_Reaper_Level_Input_Box_Element.value : "1",
			legendary_Reaper_Level: legendary_Reaper_Level_Input_Box_Element ? legendary_Reaper_Level_Input_Box_Element.value : "1",
			default_Challenge_Level_Offset: default_Challenge_Level_Input_Box_Element ? default_Challenge_Level_Input_Box_Element.value : "5",
			use_Level_Override: Boolean(use_Level_Override_Checkbox_Element && use_Level_Override_Checkbox_Element.checked),
			level_Override: level_Override_Input_Box_Element ? level_Override_Input_Box_Element.value : "1",
			use_Personal_Level_Only: Boolean(use_Personal_Level_Only_Checkbox_Element && use_Personal_Level_Only_Checkbox_Element.checked),
			underlevel_Time_Slowdown: underlevel_Time_Slowdown_Input_Box_Element ? underlevel_Time_Slowdown_Input_Box_Element.value : "0",
			vip_Drop_Bonus: vip_Drop_Bonus_Input_Box_Element ? vip_Drop_Bonus_Input_Box_Element.value : "0",
			elixir_Drop_Bonus: elixir_Drop_Bonus_Input_Box_Element ? elixir_Drop_Bonus_Input_Box_Element.value : "0",
			djinn_Drop_Bonus: djinn_Drop_Bonus_Input_Box_Element ? djinn_Drop_Bonus_Input_Box_Element.value : "0",
			auto_Reaper_Drop_Bonus: auto_Reaper_Drop_Bonus_Checkbox_Element ? auto_Reaper_Drop_Bonus_Checkbox_Element.checked : true,
			named_Item_Bonus: named_Item_Chance_Increase_Input_Box_Element ? named_Item_Chance_Increase_Input_Box_Element.value : "0",
			zero_Loot_When_Ransacked: Boolean(zero_Loot_When_Ransacked_Checkbox_Element && zero_Loot_When_Ransacked_Checkbox_Element.checked),
			smart_Optional_Threshold: smart_Optional_XP_Threshold_Input_Element ? smart_Optional_XP_Threshold_Input_Element.value : "15",
			smart_Optional_Named_Chests: smart_Optional_Named_Chests_Checkbox_Element ? smart_Optional_Named_Chests_Checkbox_Element.checked : true,
			smart_Optional_Wilderness: Boolean(smart_Optional_Wilderness_Checkbox_Element && smart_Optional_Wilderness_Checkbox_Element.checked),
			include_Saga_XP: include_Saga_Experience_In_Total_Experience_Checkbox_Element ? include_Saga_Experience_In_Total_Experience_Checkbox_Element.checked : true
		},
		goal_Planner: {
			life_Type: goal_Life_Type_Select_Element ? goal_Life_Type_Select_Element.value : "3",
			target_Level: goal_Target_Level_Select_Element ? goal_Target_Level_Select_Element.value : "20",
			current_XP: goal_Current_XP_Input_Element ? goal_Current_XP_Input_Element.value : ""
		},
		filters: {
			level_Min: level_Lower_Limit_Input_Box_Element.value,
			level_Max: level_Upper_Limit_Input_Box_Element.value,
			xp_Min: total_Experience_Lower_Limit_Input_Box_Element.value,
			xp_Max: total_Experience_Upper_Limit_Input_Box_Element.value,
			time_Min: time_Lower_Limit_Input_Box_Element.value,
			time_Max: time_Upper_Limit_Input_Box_Element.value,
			avail_Favor_Min: available_Favor_Lower_Limit_Input_Box_Element.value,
			avail_Favor_Max: available_Favor_Upper_Limit_Input_Box_Element.value,
			total_Favor_Min: total_Favor_Lower_Limit_Input_Box_Element.value,
			total_Favor_Max: total_Favor_Upper_Limit_Input_Box_Element.value,
			weight_XP: experience_Weight_Input_Box_Element.value,
			xp_Weight_Mode: (document.getElementById("xp_Weight_Mode_Select") || {}).value || "flat",
			xp_Weight_Per_Level: (document.getElementById("xp_Weight_Per_Level_Input") || {}).value || "25",
			xp_Bracket_Window: (document.getElementById("xp_Bracket_Window_Input") || {}).value || "1",
			xp_Bracket_Median_Weight: (document.getElementById("xp_Bracket_Median_Weight_Input") || {}).value || "1",
			weight_Reaper: reaper_Experience_Weight_Input_Box_Element.value,
			weight_Favor: favor_Weight_Input_Box_Element.value,
			weight_Collectable: collectable_Weight_Input_Box_Element.value,
			collectable_Est_Pct: collectable_Estimator_Pct_Input_Box_Element ? collectable_Estimator_Pct_Input_Box_Element.value : "50",
			weight_Sentient: sentient_Experience_Weight_Input_Box_Element.value,
			weight_Fragments: reaper_Fragment_Weight_Input_Box_Element.value,
			weight_Platinum: platinum_Weight_Input_Box_Element ? platinum_Weight_Input_Box_Element.value : "0",
			platinum_Loot_Style: platinum_Loot_Style_Select_Element ? platinum_Loot_Style_Select_Element.value : "vendor",
			platinum_Haggle: platinum_Haggle_Input_Box_Element ? platinum_Haggle_Input_Box_Element.value : "20",
			weight_Custom: custom_Weight_Multiplier_Input_Box_Element.value,
			proximity_Min_Per_Load: proximity_Min_Per_Load_Input_Box_Element ? proximity_Min_Per_Load_Input_Box_Element.value : "0.15",
			proximity_Walk_Extra_Min: proximity_Walk_Extra_Min_Input_Box_Element ? proximity_Walk_Extra_Min_Input_Box_Element.value : "0.15",
			proximity_Recall_Overhead_Sec: (document.getElementById("proximity_Recall_Overhead_Sec_Input") || {}).value || "6",
			proximity_Teleport_Overhead_Sec: (document.getElementById("proximity_Teleport_Overhead_Sec_Input") || {}).value || "6",
			proximity_HoH_Overhead_Sec: (document.getElementById("proximity_HoH_Overhead_Sec_Input") || {}).value || "25",
			proximity_Amortize_Mode: proximity_Amortize_Mode_Select_Element ? proximity_Amortize_Mode_Select_Element.value : "soft",
			travel_Time_Mode: travel_Time_Mode_Select_Element ? travel_Time_Mode_Select_Element.value : "hybrid",
			weight_Cluster_Density: cluster_Density_Weight_Input_Box_Element ? cluster_Density_Weight_Input_Box_Element.value : "0.5",
			min_Weight_Over_Time: weight_Over_Time_Lower_Limit_Input_Box_Element.value,
			filter_Completed_Mode: filter_Completed_Mode_Select_Element ? filter_Completed_Mode_Select_Element.value : "none",
			filter_Completed: filter_Completed_Mode_Select_Element ? (filter_Completed_Mode_Select_Element.value !== "none") : false,
			max_Combat_Difficulty: (document.getElementById("filter_Max_Combat_Difficulty_Select") || {}).value || "5",
			hide_Skip_This_Life: (document.getElementById("filter_Skip_This_Life_Checkbox") || {}).checked !== false,
			contains: contains_Phrases_Input_Box_Element.value,
			not_Contains: does_Not_Contain_Phrases_Input_Box_Element.value,
			search_Item_Modifiers: search_Item_Modifiers_Checkbox_Element ? search_Item_Modifiers_Checkbox_Element.checked : true,
			tiers: collect_Checkbox_Map_State(adventure_Tier_Name_To_Checkbox_Element_Map),
			available_Tiers: collect_Checkbox_Map_State(available_Adventure_Tiers_Name_To_Checkbox_Element_Map),
			types: collect_Checkbox_Map_State(adventure_Type_Name_To_Checkbox_Element_Map),
			packs: collect_Checkbox_Map_State(adventure_Pack_Name_To_Checkbox_Element_Map),
			sagas: collect_Checkbox_Map_State(saga_Name_To_Checkbox_Element_Map),
			patrons: collect_Checkbox_Map_State(patron_Name_To_Checkbox_Element_Map),
			locations: collect_Checkbox_Map_State(location_Name_To_Checkbox_Element_Map),
			quest_Tags: collect_Checkbox_Map_State(quest_Tag_Name_To_Checkbox_Element_Map),
			loot_ML_Min: (document.getElementById("loot_ML_Min_Input") || {}).value || "",
			loot_ML_Max: (document.getElementById("loot_ML_Max_Input") || {}).value || "",
			loot_Slot: (document.getElementById("loot_Slot_Filter_Select") || {}).value || ""
		},
		sort: {
			column: current_Sort_Selection,
			column_Name: index_To_Column_Name_Array[current_Sort_Selection] || "level",
			ascending_States: column_Properties.map(col => col.ascending)
		},
		timing: {
			profile_Names: timing_Profile_Names.slice(),
			active_Profile: active_Timing_Profile_Name
		},
		column_Widths: Object.assign({}, user_State.column_Widths || {}),
		column_Order: column_Properties.map(col => col.name),
		quest_Guides: typeof saved_Quest_Guides !== "undefined" ? {
			saved_Guides: saved_Quest_Guides || [],
			active_Guide_ID: active_Guide_ID || "",
			filter_Only: Boolean(guide_Filter_Only_Active),
			hide_Done: Boolean(guide_Hide_Completed_Steps),
			step_Min: guide_Filter_Step_Min || "",
			step_Max: guide_Filter_Step_Max || "",
			sort_Active: Boolean(guide_Sort_Active),
			sort_Mode: guide_Sort_Mode || "next_step",
			sort_Dir: guide_Sort_Direction === -1 ? -1 : 1,
			step_Done_Map: guide_Step_Done_Map || {}
		} : null,
		planners: typeof claimed_Sagas_This_Life !== "undefined" ? {
			claimed_Sagas: claimed_Sagas_This_Life || {},
			wishlisted_Items: Array.isArray(wishlisted_Item_Keys) ? wishlisted_Item_Keys.slice() : [],
			owned_Legacy_Items: Array.from(owned_Legacy_Item_Keys),
			raid_Timer_Bypasses: typeof raid_Timer_Bypasses !== "undefined" ? Object.assign({}, raid_Timer_Bypasses) : {},
			past_Lives: typeof get_Past_Lives_State_For_Save === "function" ? get_Past_Lives_State_For_Save() : null,
			proximity: typeof get_Proximity_Settings_For_Save === "function" ? get_Proximity_Settings_For_Save() : null,
			travel_Access: typeof get_Travel_Access_State_For_Save === "function" ? get_Travel_Access_State_For_Save() : null,
			travel_Map: typeof get_Travel_Map_State_For_Save === "function" ? get_Travel_Map_State_For_Save() : null,
			full_Cycle: typeof get_Full_Cycle_Settings_For_Save === "function" ? get_Full_Cycle_Settings_For_Save() : null,
			active_Time_Log: typeof get_Active_Time_Log_For_Save === "function" ? get_Active_Time_Log_For_Save() : null,
			trainer_Plan: typeof get_Hub_Map_Trainer_Plan_For_Save === "function" ? get_Hub_Map_Trainer_Plan_For_Save() : null,
			pin_Filters: typeof get_Hub_Map_Pin_Filters_For_Save === "function" ? get_Hub_Map_Pin_Filters_For_Save() : null,
			player_Defenses: typeof get_Player_Defenses_State_For_Save === "function" ? get_Player_Defenses_State_For_Save() : null,
			quest_Interior_Optionals: typeof get_Quest_Interior_Optional_Overrides_For_Save === "function" ? get_Quest_Interior_Optional_Overrides_For_Save() : null,
			quest_Interior_Forced_Waypoints: (typeof quest_Interior_Forced_Waypoints !== "undefined" && quest_Interior_Forced_Waypoints && Object.keys(quest_Interior_Forced_Waypoints).length > 0) ? JSON.parse(JSON.stringify(quest_Interior_Forced_Waypoints)) : null,
			quest_Interior_Skipped_DDoors: (typeof quest_Interior_Skipped_DDoors !== "undefined" && quest_Interior_Skipped_DDoors && Object.keys(quest_Interior_Skipped_DDoors).length > 0) ? JSON.parse(JSON.stringify(quest_Interior_Skipped_DDoors)) : null,
			loot_Display: typeof get_Loot_Display_Settings_For_Save === "function" ? get_Loot_Display_Settings_For_Save() : null,
			gear_Planner: typeof get_Gear_Planner_State_For_Save === "function" ? get_Gear_Planner_State_For_Save() : null,
			combat_Calc: typeof get_Combat_Calc_State_For_Save === "function" ? get_Combat_Calc_State_For_Save() : null,
			rotation_Opt: typeof get_Rotation_State_For_Save === "function" ? get_Rotation_State_For_Save() : null,
			level_Planner: typeof get_Level_Planner_State_For_Save === "function" ? get_Level_Planner_State_For_Save() : null,
			prowess_Profile: typeof get_Prowess_Profile_For_Save === "function" ? get_Prowess_Profile_For_Save() : null,
			party_Debuffs: typeof get_Party_Debuff_State_For_Save === "function" ? get_Party_Debuff_State_For_Save() : null,
			quest_Interior_UI_Prefs: typeof get_Quest_Interior_UI_Prefs_For_Save === "function" ? get_Quest_Interior_UI_Prefs_For_Save() : null,
			hub_Map_UI_Prefs: typeof get_Hub_Map_UI_Prefs_For_Save === "function" ? get_Hub_Map_UI_Prefs_For_Save() : null
		} : null,
		autocomplete: {
			character_Name: character_Name_Input_Box_Element.value,
			server: server_Dropdown_Menu_Element.value,
			enabled: autocomplete_Adventures_On_Exit_Checkbox_Element.checked,
			auto_Track_Travel_Time: Boolean(auto_Track_Travel_Time_Checkbox_Element && auto_Track_Travel_Time_Checkbox_Element.checked),
			time_Update_Mode: time_Update_Mode_Dropdown_Element ? time_Update_Mode_Dropdown_Element.value : "on",
			min_Time_Minutes: time_Update_Min_Minutes_Input_Box_Element ? time_Update_Min_Minutes_Input_Box_Element.value : "0.5",
			within_Pct: time_Update_Within_Pct_Input_Box_Element ? time_Update_Within_Pct_Input_Box_Element.value : "100"
		},
		view_Mode: typeof get_View_Mode_State_For_Save === "function" ? get_View_Mode_State_For_Save() : null
	};
}

function record_Column_Width(column_Index, width_Px)
{
	if(!user_State.column_Widths)
	{
		user_State.column_Widths = {};
	}
	const col_Name = (column_Properties[column_Index] && column_Properties[column_Index].name) ? column_Properties[column_Index].name : String(column_Index);
	user_State.column_Widths[col_Name] = Math.round(width_Px);
}

function apply_User_State_To_App(state)
{
	if(!state || typeof state !== "object")
	{
		return;
	}
	user_State = Object.assign(create_Empty_User_State(), state);

	if(user_State.timing && Array.isArray(user_State.timing.profile_Names) && user_State.timing.profile_Names.length > 0)
	{
		timing_Profile_Names = user_State.timing.profile_Names.slice();
		active_Timing_Profile_Name = timing_Profile_Names.includes(user_State.timing.active_Profile)
			? user_State.timing.active_Profile
			: timing_Profile_Names[0];
		populate_Timing_Profile_Dropdown_Options();
	}

	if(user_State.row_Overrides)
	{
		for(let i = 0; i < table_Body_Array.length; i++)
		{
			const row = table_Body_Array[i];
			const ov = user_State.row_Overrides[get_Row_ID(row)];
			if(ov)
			{
				apply_Row_Override(row, ov);
			}
		}
	}

	if(Array.isArray(user_State.custom_Rows) && user_State.custom_Rows.length > 0)
	{
		const existing_IDs = new Set(table_Body_Array.map(r => get_Row_ID(r)));
		let added_Custom = false;
		for(let i = 0; i < user_State.custom_Rows.length; i++)
		{
			const cr = user_State.custom_Rows[i];
			cr.entry_Kind = "custom";
			const cid = get_Row_ID(cr);
			if(!existing_IDs.has(cid))
			{
				table_Body_Array.push(cr);
				existing_IDs.add(cid);
				added_Custom = true;
			}
		}
		if(added_Custom && typeof populate_Dynamic_Filter_Sections === "function")
		{
			populate_Dynamic_Filter_Sections();
		}
	}

	if(user_State.presets && typeof user_State.presets === "object")
	{
		custom_Filter_Presets = Object.assign({}, user_State.presets);
		if(typeof populate_Filter_Preset_Dropdown === "function")
		{
			populate_Filter_Preset_Dropdown();
		}
	}

	if(user_State.theme)
	{
		apply_Theme(user_State.theme);
	}

	if(user_State.filters)
	{
		const f = user_State.filters;
		const set_Val = (el, val) => { if(el && val !== null && val !== undefined) { el.value = val; } };
		set_Val(level_Lower_Limit_Input_Box_Element, f.level_Min);
		set_Val(level_Upper_Limit_Input_Box_Element, f.level_Max);
		set_Val(total_Experience_Lower_Limit_Input_Box_Element, f.xp_Min);
		set_Val(total_Experience_Upper_Limit_Input_Box_Element, f.xp_Max);
		set_Val(time_Lower_Limit_Input_Box_Element, f.time_Min);
		set_Val(time_Upper_Limit_Input_Box_Element, f.time_Max);
		set_Val(available_Favor_Lower_Limit_Input_Box_Element, f.avail_Favor_Min);
		set_Val(available_Favor_Upper_Limit_Input_Box_Element, f.avail_Favor_Max);
		set_Val(total_Favor_Lower_Limit_Input_Box_Element, f.total_Favor_Min);
		set_Val(total_Favor_Upper_Limit_Input_Box_Element, f.total_Favor_Max);
		set_Val(experience_Weight_Input_Box_Element, f.weight_XP);
		set_Val(document.getElementById("xp_Weight_Mode_Select"), f.xp_Weight_Mode);
		set_Val(document.getElementById("xp_Weight_Per_Level_Input"), f.xp_Weight_Per_Level);
		set_Val(document.getElementById("xp_Bracket_Window_Input"), f.xp_Bracket_Window);
		set_Val(document.getElementById("xp_Bracket_Median_Weight_Input"), f.xp_Bracket_Median_Weight);
		if(typeof update_XP_Weight_Mode_Control_Visibility === "function") { update_XP_Weight_Mode_Control_Visibility(); }
		set_Val(reaper_Experience_Weight_Input_Box_Element, f.weight_Reaper);
		set_Val(favor_Weight_Input_Box_Element, f.weight_Favor);
		set_Val(collectable_Weight_Input_Box_Element, f.weight_Collectable);
		set_Val(collectable_Estimator_Pct_Input_Box_Element, f.collectable_Est_Pct);
		set_Val(sentient_Experience_Weight_Input_Box_Element, f.weight_Sentient);
		set_Val(reaper_Fragment_Weight_Input_Box_Element, f.weight_Fragments);
		set_Val(platinum_Weight_Input_Box_Element, f.weight_Platinum);
		set_Val(platinum_Loot_Style_Select_Element, f.platinum_Loot_Style);
		set_Val(platinum_Haggle_Input_Box_Element, f.platinum_Haggle);
		set_Val(custom_Weight_Multiplier_Input_Box_Element, f.weight_Custom);
		set_Val(proximity_Min_Per_Load_Input_Box_Element, f.proximity_Min_Per_Load);
		set_Val(proximity_Walk_Extra_Min_Input_Box_Element, f.proximity_Walk_Extra_Min);
		set_Val(document.getElementById("proximity_Recall_Overhead_Sec_Input"), f.proximity_Recall_Overhead_Sec);
		set_Val(document.getElementById("proximity_Teleport_Overhead_Sec_Input"), f.proximity_Teleport_Overhead_Sec);
		set_Val(document.getElementById("proximity_HoH_Overhead_Sec_Input"), f.proximity_HoH_Overhead_Sec);
		set_Val(proximity_Amortize_Mode_Select_Element, f.proximity_Amortize_Mode);
		set_Val(travel_Time_Mode_Select_Element, f.travel_Time_Mode);
		set_Val(cluster_Density_Weight_Input_Box_Element, f.weight_Cluster_Density);
		set_Val(weight_Over_Time_Lower_Limit_Input_Box_Element, f.min_Weight_Over_Time);
		set_Val(contains_Phrases_Input_Box_Element, f.contains);
		set_Val(does_Not_Contain_Phrases_Input_Box_Element, f.not_Contains);
		if(search_Item_Modifiers_Checkbox_Element && f.search_Item_Modifiers !== undefined)
		{
			search_Item_Modifiers_Checkbox_Element.checked = Boolean(f.search_Item_Modifiers);
		}
		if(filter_Completed_Mode_Select_Element)
		{
			filter_Completed_Mode_Select_Element.value = f.filter_Completed_Mode || (f.filter_Completed ? "any" : "none");
		}
		set_Val(document.getElementById("filter_Max_Combat_Difficulty_Select"), f.max_Combat_Difficulty);
		const skip_Life_Cb = document.getElementById("filter_Skip_This_Life_Checkbox");
		if(skip_Life_Cb && f.hide_Skip_This_Life !== undefined)
		{
			skip_Life_Cb.checked = Boolean(f.hide_Skip_This_Life);
			const show_Skipped = !skip_Life_Cb.checked;
			if(typeof hub_Map_Pin_Filters !== "undefined" && hub_Map_Pin_Filters)
			{
				hub_Map_Pin_Filters.show_Skip_Life = show_Skipped;
			}
			const hm_Skip_Cb = document.getElementById("hm_Pin_Show_Skip_Life_Cb");
			if(hm_Skip_Cb) { hm_Skip_Cb.checked = show_Skipped; }
		}
		restore_Checkbox_Map_State(adventure_Tier_Name_To_Checkbox_Element_Map, f.tiers);
		restore_Checkbox_Map_State(available_Adventure_Tiers_Name_To_Checkbox_Element_Map, f.available_Tiers);
		restore_Checkbox_Map_State(adventure_Type_Name_To_Checkbox_Element_Map, f.types);
		restore_Checkbox_Map_State(adventure_Pack_Name_To_Checkbox_Element_Map, f.packs);
		restore_Checkbox_Map_State(saga_Name_To_Checkbox_Element_Map, f.sagas);
		restore_Checkbox_Map_State(patron_Name_To_Checkbox_Element_Map, f.patrons);
		restore_Checkbox_Map_State(location_Name_To_Checkbox_Element_Map, f.locations);
		if(f.quest_Tags && f.quest_Tags["Auto-Fail"] !== undefined && f.quest_Tags["Failure Mechanic"] === undefined)
		{
			f.quest_Tags["Failure Mechanic"] = f.quest_Tags["Auto-Fail"];
		}
		restore_Checkbox_Map_State(quest_Tag_Name_To_Checkbox_Element_Map, f.quest_Tags);
		set_Val(document.getElementById("loot_ML_Min_Input"), f.loot_ML_Min);
		set_Val(document.getElementById("loot_ML_Max_Input"), f.loot_ML_Max);
		set_Val(document.getElementById("loot_Slot_Filter_Select"), f.loot_Slot);
	}

	// Migrate pre-v3 column indices (when Monster Kills moved from col 36 -> col 21 before Total Experience)
	if(Number(state.schema_Version || 0) < 3)
	{
		const remap_Col = (idx) => {
			if(idx === 36) { return 21; }
			if(idx >= 21 && idx <= 35) { return idx + 1; }
			return idx;
		};
		if(user_State.column_Widths && typeof user_State.column_Widths === "object")
		{
			const remapped_W = {};
			for(const k of Object.keys(user_State.column_Widths))
			{
				remapped_W[remap_Col(Number(k))] = user_State.column_Widths[k];
			}
			user_State.column_Widths = remapped_W;
		}
		if(user_State.sort)
		{
			if(typeof user_State.sort.column === "number")
			{
				user_State.sort.column = remap_Col(user_State.sort.column);
			}
			if(Array.isArray(user_State.sort.ascending_States) && user_State.sort.ascending_States.length === 37)
			{
				const old_Arr = user_State.sort.ascending_States;
				const new_Arr = new Array(37);
				for(let c = 0; c < 37; c++) { new_Arr[remap_Col(c)] = old_Arr[c]; }
				user_State.sort.ascending_States = new_Arr;
			}
		}
	}

	// Migrate pre-v4 column indices (when Proximity was inserted at col 30 before Total Weight)
	if(Number(state.schema_Version || 0) < 4)
	{
		const remap_V4 = (idx) => (idx >= 30 ? idx + 1 : idx);
		if(user_State.column_Widths && typeof user_State.column_Widths === "object")
		{
			const remapped_W4 = {};
			for(const k of Object.keys(user_State.column_Widths))
			{
				remapped_W4[remap_V4(Number(k))] = user_State.column_Widths[k];
			}
			user_State.column_Widths = remapped_W4;
		}
		if(user_State.sort)
		{
			if(typeof user_State.sort.column === "number")
			{
				user_State.sort.column = remap_V4(user_State.sort.column);
			}
			if(Array.isArray(user_State.sort.ascending_States) && user_State.sort.ascending_States.length >= 30 && user_State.sort.ascending_States.length < column_Properties.length)
			{
				const arr = user_State.sort.ascending_States.slice();
				arr.splice(30, 0, -1);
				user_State.sort.ascending_States = arr;
			}
		}
		if(user_State.view_Mode && Array.isArray(user_State.view_Mode.full_Columns) && user_State.view_Mode.full_Columns.length >= 30 && user_State.view_Mode.full_Columns.length < column_Properties.length)
		{
			const fc = user_State.view_Mode.full_Columns.slice();
			fc.splice(30, 0, true);
			user_State.view_Mode.full_Columns = fc;
		}
	}

	// Migrate pre-v5 column indices (Cluster Density at col 30, Proximity inserted at col 33 before Travel Time)
	if(Number(state.schema_Version || 0) < 5)
	{
		const remap_V5 = (idx) => (idx >= 33 ? idx + 1 : idx);
		if(user_State.column_Widths && typeof user_State.column_Widths === "object")
		{
			const remapped_W5 = {};
			for(const k of Object.keys(user_State.column_Widths))
			{
				remapped_W5[remap_V5(Number(k))] = user_State.column_Widths[k];
			}
			user_State.column_Widths = remapped_W5;
		}
		if(user_State.sort)
		{
			if(typeof user_State.sort.column === "number")
			{
				user_State.sort.column = remap_V5(user_State.sort.column);
			}
			if(Array.isArray(user_State.sort.ascending_States) && user_State.sort.ascending_States.length >= 33 && user_State.sort.ascending_States.length < column_Properties.length)
			{
				const arr = user_State.sort.ascending_States.slice();
				arr.splice(33, 0, 1);
				user_State.sort.ascending_States = arr;
			}
		}
		if(user_State.view_Mode && Array.isArray(user_State.view_Mode.full_Columns) && user_State.view_Mode.full_Columns.length >= 33 && user_State.view_Mode.full_Columns.length < column_Properties.length)
		{
			const fc = user_State.view_Mode.full_Columns.slice();
			fc.splice(33, 0, true);
			user_State.view_Mode.full_Columns = fc;
		}
	}

	if(Array.isArray(user_State.column_Order) && user_State.column_Order.length > 0 && typeof apply_Saved_Column_Order === "function")
	{
		apply_Saved_Column_Order(user_State.column_Order);
	}

	if(user_State.sort)
	{
		const states = user_State.sort.ascending_States;
		if(Array.isArray(states) && states.length > 0)
		{
			const lim = Math.min(states.length, table_Header_Row_Element.children.length);
			for(let i = 0; i < lim; i++)
			{
				column_Properties[i].ascending = states[i];
				update_Table_Header_View(i);
			}
		}
		const saved_Sort_Idx = (user_State.sort.column_Name && column_Name_To_Array_Index[user_State.sort.column_Name] !== undefined)
			? column_Name_To_Array_Index[user_State.sort.column_Name]
			: user_State.sort.column;
		if(typeof saved_Sort_Idx === "number" && table_Header_Row_Element.children[saved_Sort_Idx])
		{
			if(table_Header_Row_Element.children[current_Sort_Selection])
			{
				table_Header_Row_Element.children[current_Sort_Selection].classList.remove("last_Sorted_Header");
			}
			current_Sort_Selection = saved_Sort_Idx;
			table_Header_Row_Element.children[current_Sort_Selection].classList.add("last_Sorted_Header");
		}
	}

	if(user_State.patron_Favor_Weights && typeof user_State.patron_Favor_Weights === "object")
	{
		patron_Extra_Favor_Weights.clear();
		for(const pk of Object.keys(user_State.patron_Favor_Weights))
		{
			patron_Extra_Favor_Weights.set(pk, Number(user_State.patron_Favor_Weights[pk] || 0));
		}
		if(typeof sync_Patron_Weight_Inputs === "function")
		{
			sync_Patron_Weight_Inputs();
		}
	}

	if(Array.isArray(user_State.recent_Completions))
	{
		recent_Completions = user_State.recent_Completions.slice(0, 1000);
	}

	if(user_State.monster_Manual && typeof user_State.monster_Manual === "object")
	{
		const mm = user_State.monster_Manual;
		if(Array.isArray(mm.owned_Volumes))
		{
			owned_Monster_Manual_Volumes = new Set(mm.owned_Volumes.map(Number));
		}
		if(mm.kills_This_Life && typeof mm.kills_This_Life === "object")
		{
			monster_Manual_Kills_This_Life = Object.assign({}, mm.kills_This_Life);
		}
		if(mm.uniques_This_Life && typeof mm.uniques_This_Life === "object")
		{
			monster_Manual_Uniques_This_Life = Object.assign({}, mm.uniques_This_Life);
		}
		if(mm.current_Life_Started_At !== undefined)
		{
			current_Life_Started_At = Number(mm.current_Life_Started_At || 0);
		}
		if(include_Monster_Manual_XP_Checkbox_Element && mm.include_MM_XP !== undefined)
		{
			include_Monster_Manual_XP_Checkbox_Element.checked = Boolean(mm.include_MM_XP);
		}
		if(combine_Monster_Manual_XP_Display_Checkbox_Element && mm.combine_MM_XP_Display !== undefined)
		{
			combine_Monster_Manual_XP_Display_Checkbox_Element.checked = Boolean(mm.combine_MM_XP_Display);
		}
		if(auto_Track_MM_Kills_Checkbox_Element && mm.auto_Track_MM_Kills !== undefined)
		{
			auto_Track_MM_Kills_Checkbox_Element.checked = Boolean(mm.auto_Track_MM_Kills);
		}
		if(mm_Kill_Scale_Input_Box_Element && mm.kill_Scale !== undefined)
		{
			mm_Kill_Scale_Input_Box_Element.value = mm.kill_Scale;
		}
	}

	if(user_State.global_Modifiers && typeof user_State.global_Modifiers === "object")
	{
		const g = user_State.global_Modifiers;
		const set_Val = (el, val) => { if(el && val !== null && val !== undefined) { el.value = val; } };
		set_Val(personal_Experience_Multiplier_Input_Box_Element, g.personal_XP);
		set_Val(server_Modifier_Input_Box_Element, g.server_Bonus);
		if(g.difficulty_Rule)
		{
			set_Val(difficulty_Rule_Dropdown_Element, g.difficulty_Rule);
		}
		else if(g.assumed_Difficulty)
		{
			// Backwards-compatible migration from older assumed_Difficulty dropdown
			const legacy_Map = { Reaper: "highest_incomplete_reaper", Elite: "highest_incomplete_elite", Hard: "always_hard", Normal: "always_normal", Casual: "always_casual" };
			set_Val(difficulty_Rule_Dropdown_Element, legacy_Map[g.assumed_Difficulty] || "highest_incomplete_reaper");
		}
		if(g.subsequent_Completion_Rule)
		{
			set_Val(subsequent_Completion_Rule_Dropdown_Element, g.subsequent_Completion_Rule);
		}
		else if(g.repeat_Highest_Difficulty === true)
		{
			set_Val(subsequent_Completion_Rule_Dropdown_Element, "repeat_reaper");
		}
		if(legendary_Repeat_Reaper_Checkbox_Element && g.legendary_Repeat_Reaper !== undefined)
		{
			legendary_Repeat_Reaper_Checkbox_Element.checked = Boolean(g.legendary_Repeat_Reaper);
		}
		set_Val(assumed_Reaper_Level_Input_Box_Element, g.reaper_Level);
		set_Val(legendary_Reaper_Level_Input_Box_Element, g.legendary_Reaper_Level);
		if(g.default_Challenge_Level_Offset !== undefined)
		{
			set_Val(default_Challenge_Level_Input_Box_Element, g.default_Challenge_Level_Offset);
		}
		set_Val(level_Override_Input_Box_Element, g.level_Override);
		set_Val(underlevel_Time_Slowdown_Input_Box_Element, g.underlevel_Time_Slowdown);
		set_Val(vip_Drop_Bonus_Input_Box_Element, g.vip_Drop_Bonus);
		set_Val(elixir_Drop_Bonus_Input_Box_Element, g.elixir_Drop_Bonus);
		set_Val(djinn_Drop_Bonus_Input_Box_Element, g.djinn_Drop_Bonus);
		set_Val(named_Item_Chance_Increase_Input_Box_Element, g.named_Item_Bonus);
		set_Val(smart_Optional_XP_Threshold_Input_Element, g.smart_Optional_Threshold);
		if(zero_Loot_When_Ransacked_Checkbox_Element && g.zero_Loot_When_Ransacked !== undefined) { zero_Loot_When_Ransacked_Checkbox_Element.checked = Boolean(g.zero_Loot_When_Ransacked); }
		if(smart_Optional_Named_Chests_Checkbox_Element && g.smart_Optional_Named_Chests !== undefined) { smart_Optional_Named_Chests_Checkbox_Element.checked = Boolean(g.smart_Optional_Named_Chests); }
		if(smart_Optional_Wilderness_Checkbox_Element && g.smart_Optional_Wilderness !== undefined) { smart_Optional_Wilderness_Checkbox_Element.checked = Boolean(g.smart_Optional_Wilderness); }
		if(use_Level_Override_Checkbox_Element) { use_Level_Override_Checkbox_Element.checked = Boolean(g.use_Level_Override); }
		if(use_Personal_Level_Only_Checkbox_Element) { use_Personal_Level_Only_Checkbox_Element.checked = Boolean(g.use_Personal_Level_Only); }
		if(auto_Reaper_Drop_Bonus_Checkbox_Element && g.auto_Reaper_Drop_Bonus !== undefined) { auto_Reaper_Drop_Bonus_Checkbox_Element.checked = Boolean(g.auto_Reaper_Drop_Bonus); }
		if(include_Saga_Experience_In_Total_Experience_Checkbox_Element && g.include_Saga_XP !== undefined) { include_Saga_Experience_In_Total_Experience_Checkbox_Element.checked = Boolean(g.include_Saga_XP); }
	}

	if(user_State.goal_Planner && typeof user_State.goal_Planner === "object")
	{
		const gp = user_State.goal_Planner;
		if(goal_Life_Type_Select_Element && gp.life_Type) { goal_Life_Type_Select_Element.value = gp.life_Type; }
		if(goal_Target_Level_Select_Element && gp.target_Level) { goal_Target_Level_Select_Element.value = gp.target_Level; }
		if(goal_Current_XP_Input_Element && gp.current_XP !== undefined) { goal_Current_XP_Input_Element.value = gp.current_XP; }
	}

	if(user_State.autocomplete)
	{
		const ac = user_State.autocomplete;
		if(ac.character_Name !== null && ac.character_Name !== undefined)
		{
			character_Name_Input_Box_Element.value = ac.character_Name;
		}
		if(ac.server && server_Dropdown_Menu_Element)
		{
			const valid_Srv = Array.from(server_Dropdown_Menu_Element.options).some(o => o.value === ac.server);
			server_Dropdown_Menu_Element.value = valid_Srv ? ac.server : "Cormyr";
		}
		if(auto_Track_Travel_Time_Checkbox_Element) { auto_Track_Travel_Time_Checkbox_Element.checked = Boolean(ac.auto_Track_Travel_Time); }
		if(time_Update_Mode_Dropdown_Element && ac.time_Update_Mode)
		{
			const m = ac.time_Update_Mode;
			time_Update_Mode_Dropdown_Element.value = (m === "off" || m === "none") ? "off" : "on";
		}
		if(time_Update_Min_Minutes_Input_Box_Element && ac.min_Time_Minutes !== undefined) { time_Update_Min_Minutes_Input_Box_Element.value = ac.min_Time_Minutes; }
		if(time_Update_Within_Pct_Input_Box_Element && ac.within_Pct !== undefined) { time_Update_Within_Pct_Input_Box_Element.value = ac.within_Pct; }
		if(autocomplete_Adventures_On_Exit_Checkbox_Element)
		{
			autocomplete_Adventures_On_Exit_Checkbox_Element.checked = Boolean(ac.enabled);
		}
		if(typeof sync_Map_Quick_Audit_UI === "function") { sync_Map_Quick_Audit_UI(); }
	}

	if(user_State.quest_Guides && typeof user_State.quest_Guides === "object" && typeof saved_Quest_Guides !== "undefined")
	{
		const qg = user_State.quest_Guides;
		saved_Quest_Guides = Array.isArray(qg.saved_Guides) ? JSON.parse(JSON.stringify(qg.saved_Guides)) : [];
		active_Guide_ID = typeof qg.active_Guide_ID === "string" ? qg.active_Guide_ID : "";
		guide_Filter_Only_Active = Boolean(qg.filter_Only);
		guide_Hide_Completed_Steps = Boolean(qg.hide_Done);
		guide_Filter_Step_Min = qg.step_Min !== undefined ? String(qg.step_Min) : "";
		guide_Filter_Step_Max = qg.step_Max !== undefined ? String(qg.step_Max) : "";
		guide_Sort_Active = Boolean(qg.sort_Active);
		guide_Sort_Mode = qg.sort_Mode === "first_step" ? "first_step" : "next_step";
		guide_Sort_Direction = qg.sort_Dir === -1 ? -1 : 1;
		guide_Step_Done_Map = (qg.step_Done_Map && typeof qg.step_Done_Map === "object") ? JSON.parse(JSON.stringify(qg.step_Done_Map)) : {};
	}

	if(user_State.planners && typeof user_State.planners === "object" && typeof claimed_Sagas_This_Life !== "undefined")
	{
		claimed_Sagas_This_Life = (user_State.planners.claimed_Sagas && typeof user_State.planners.claimed_Sagas === "object")
			? JSON.parse(JSON.stringify(user_State.planners.claimed_Sagas))
			: {};
		wishlisted_Item_Keys = Array.isArray(user_State.planners.wishlisted_Items)
			? user_State.planners.wishlisted_Items.slice()
			: [];
		owned_Legacy_Item_Keys = Array.isArray(user_State.planners.owned_Legacy_Items)
			? new Set(user_State.planners.owned_Legacy_Items.filter(Boolean))
			: new Set();
		if(typeof raid_Timer_Bypasses !== "undefined")
		{
			raid_Timer_Bypasses = (user_State.planners.raid_Timer_Bypasses && typeof user_State.planners.raid_Timer_Bypasses === "object")
				? Object.assign({}, user_State.planners.raid_Timer_Bypasses)
				: {};
		}
		if(user_State.planners.past_Lives && typeof restore_Past_Lives_State_From_Save === "function")
		{
			restore_Past_Lives_State_From_Save(user_State.planners.past_Lives);
		}
		if(user_State.planners.proximity && typeof restore_Proximity_Settings_From_Save === "function")
		{
			restore_Proximity_Settings_From_Save(user_State.planners.proximity);
		}
		if(user_State.planners.travel_Access && typeof restore_Travel_Access_State_From_Save === "function")
		{
			restore_Travel_Access_State_From_Save(user_State.planners.travel_Access);
		}
		if(user_State.planners.travel_Map && typeof restore_Travel_Map_State_From_Save === "function")
		{
			restore_Travel_Map_State_From_Save(user_State.planners.travel_Map);
		}
		if(user_State.planners.full_Cycle && typeof restore_Full_Cycle_Settings_From_Save === "function")
		{
			restore_Full_Cycle_Settings_From_Save(user_State.planners.full_Cycle);
		}
		if(user_State.planners.active_Time_Log && typeof restore_Active_Time_Log_From_Save === "function")
		{
			restore_Active_Time_Log_From_Save(user_State.planners.active_Time_Log);
		}
		if(user_State.planners.trainer_Plan && typeof restore_Hub_Map_Trainer_Plan_From_Save === "function")
		{
			restore_Hub_Map_Trainer_Plan_From_Save(user_State.planners.trainer_Plan);
		}
		if(user_State.planners.loot_Display && typeof restore_Loot_Display_Settings_From_Save === "function")
		{
			restore_Loot_Display_Settings_From_Save(user_State.planners.loot_Display);
		}
		if(user_State.planners.player_Defenses && typeof restore_Player_Defenses_State_From_Save === "function")
		{
			restore_Player_Defenses_State_From_Save(user_State.planners.player_Defenses);
		}
		if(user_State.planners.pin_Filters && typeof restore_Hub_Map_Pin_Filters_From_Save === "function")
		{
			restore_Hub_Map_Pin_Filters_From_Save(user_State.planners.pin_Filters);
		}
		if(user_State.planners.quest_Interior_Optionals && typeof restore_Quest_Interior_Optional_Overrides_From_Save === "function")
		{
			restore_Quest_Interior_Optional_Overrides_From_Save(user_State.planners.quest_Interior_Optionals);
		}
		if(user_State.planners.quest_Interior_Forced_Waypoints && typeof quest_Interior_Forced_Waypoints !== "undefined")
		{
			quest_Interior_Forced_Waypoints = JSON.parse(JSON.stringify(user_State.planners.quest_Interior_Forced_Waypoints));
		}
		if(user_State.planners.quest_Interior_Skipped_DDoors && typeof quest_Interior_Skipped_DDoors !== "undefined")
		{
			quest_Interior_Skipped_DDoors = JSON.parse(JSON.stringify(user_State.planners.quest_Interior_Skipped_DDoors));
		}
		if(user_State.planners.gear_Planner && typeof restore_Gear_Planner_State_From_Save === "function")
		{
			restore_Gear_Planner_State_From_Save(user_State.planners.gear_Planner);
		}
		if(user_State.planners.combat_Calc && typeof restore_Combat_Calc_State_From_Save === "function")
		{
			restore_Combat_Calc_State_From_Save(user_State.planners.combat_Calc);
		}
		if(user_State.planners.rotation_Opt && typeof restore_Rotation_State_From_Save === "function")
		{
			restore_Rotation_State_From_Save(user_State.planners.rotation_Opt);
		}
		if(user_State.planners.level_Planner && typeof restore_Level_Planner_State_From_Save === "function")
		{
			restore_Level_Planner_State_From_Save(user_State.planners.level_Planner);
		}
		if(user_State.planners.prowess_Profile && typeof restore_Prowess_Profile_From_Save === "function")
		{
			restore_Prowess_Profile_From_Save(user_State.planners.prowess_Profile);
		}
		if(user_State.planners.party_Debuffs && typeof restore_Party_Debuff_State_From_Save === "function")
		{
			restore_Party_Debuff_State_From_Save(user_State.planners.party_Debuffs);
		}
		if(user_State.planners.quest_Interior_UI_Prefs && typeof restore_Quest_Interior_UI_Prefs_From_Save === "function")
		{
			restore_Quest_Interior_UI_Prefs_From_Save(user_State.planners.quest_Interior_UI_Prefs);
		}
		if(user_State.planners.hub_Map_UI_Prefs && typeof restore_Hub_Map_UI_Prefs_From_Save === "function")
		{
			restore_Hub_Map_UI_Prefs_From_Save(user_State.planners.hub_Map_UI_Prefs);
		}
	}

	if(user_State.view_Mode && typeof restore_View_Mode_State_From_Save === "function")
	{
		restore_View_Mode_State_From_Save(user_State.view_Mode);
	}
	if(typeof sync_Table_Column_Visibility_CSS === "function")
	{
		sync_Table_Column_Visibility_CSS();
	}
}

function migrate_Legacy_Local_Storage()
{
	const legacy_Raw = window.localStorage.getItem(LEGACY_TABLE_STORAGE_KEY);
	if(legacy_Raw === null)
	{
		return null;
	}
	try
	{
		const legacy_Rows = JSON.parse(legacy_Raw);
		const migrated = create_Empty_User_State();
		if(Array.isArray(legacy_Rows))
		{
			for(let i = 0; i < legacy_Rows.length; i++)
			{
				const lr = legacy_Rows[i];
				const id = get_Row_ID(lr);
				const base = BASE_ROWS_BY_ID.get(id);
				if(!base)
				{
					continue;
				}
				const diff = compute_Row_Override(lr, base);
				if(diff)
				{
					migrated.row_Overrides[id] = diff;
				}
			}
		}
		const saved_Profiles = window.localStorage.getItem("timing_Profile_Names");
		if(saved_Profiles)
		{
			migrated.timing = {
				profile_Names: JSON.parse(saved_Profiles),
				active_Profile: window.localStorage.getItem("active_Timing_Profile_Name") || "Default"
			};
		}
		const saved_Asc = window.localStorage.getItem("last_Sort_Selection_Ascending_State_Array");
		migrated.sort = {
			column: Number(window.localStorage.getItem("last_Sort_Selection") || 1),
			ascending_States: saved_Asc ? JSON.parse(saved_Asc) : null
		};
		migrated.filters = {
			level_Min: window.localStorage.getItem("table_Filter_Level_Lower_Limit"),
			level_Max: window.localStorage.getItem("table_Filter_Level_Upper_Limit"),
			xp_Min: window.localStorage.getItem("table_Filter_Experience_Lower_Limit"),
			xp_Max: window.localStorage.getItem("table_Filter_Experience_Upper_Limit"),
			time_Min: window.localStorage.getItem("table_Filter_Time_Lower_Limit"),
			time_Max: window.localStorage.getItem("table_Filter_Time_Upper_Limit"),
			total_Favor_Min: window.localStorage.getItem("table_Filter_Favor_Lower_Limit"),
			total_Favor_Max: window.localStorage.getItem("table_Filter_Favor_Upper_Limit"),
			weight_XP: window.localStorage.getItem("table_Filter_Experience_Weight"),
			weight_Reaper: window.localStorage.getItem("table_Filter_Reaper_Experience_Weight"),
			weight_Favor: window.localStorage.getItem("table_Filter_Favor_Weight"),
			weight_Custom: window.localStorage.getItem("table_Filter_Custom_Weight_Multiplier"),
			min_Weight_Over_Time: window.localStorage.getItem("table_Filter_weight_Over_Time_Lower_Limit_Input_Box"),
			filter_Completed_Mode: window.localStorage.getItem("filter_Completed_Checkbox") === "true" ? "any" : "none",
			filter_Completed: window.localStorage.getItem("filter_Completed_Checkbox") === "true",
			contains: window.localStorage.getItem("table_Filter_Contains_Phrases_Input_Box"),
			not_Contains: window.localStorage.getItem("table_Filter_Does_Not_Contain_Phrases_Input_Box"),
			tiers: [],
			available_Tiers: [],
			types: [],
			packs: [],
			sagas: [],
			patrons: [],
			locations: []
		};
		for(const e of adventure_Tier_Name_To_Checkbox_Element_Map)
		{
			if(window.localStorage.getItem(e[0] + " Adventure Tier Filter Checkbox") === "true") { migrated.filters.tiers.push(e[0]); }
		}
		for(const e of available_Adventure_Tiers_Name_To_Checkbox_Element_Map)
		{
			if(window.localStorage.getItem(e[0] + " Available Adventure Tiers Filter Checkbox") === "true") { migrated.filters.available_Tiers.push(e[0]); }
		}
		for(const e of adventure_Type_Name_To_Checkbox_Element_Map)
		{
			if(window.localStorage.getItem(e[0] + " Adventure Type Filter Checkbox") === "true") { migrated.filters.types.push(e[0]); }
		}
		for(const e of adventure_Pack_Name_To_Checkbox_Element_Map)
		{
			if(window.localStorage.getItem(e[0] + " Filter Checkbox") === "true") { migrated.filters.packs.push(e[0]); }
		}
		migrated.autocomplete = {
			character_Name: window.localStorage.getItem("character_Name_Input_Box_Element"),
			server: window.localStorage.getItem("server_Dropdown_Menu_Element"),
			enabled: window.localStorage.getItem("autocomplete_Adventures_On_Exit_Checkbox_Element") === "true"
		};
		window.localStorage.setItem(USER_STATE_STORAGE_KEY, JSON.stringify(migrated));
		window.localStorage.removeItem(LEGACY_TABLE_STORAGE_KEY);
		console.info("Migrated legacy table_Body_Data into compact sparse overlay.");
		return migrated;
	}
	catch(err)
	{
		console.warn("Could not migrate legacy localStorage data:", err);
		return null;
	}
}

let _cached_IDB_Promise = null;
let _pending_IDB_Only_Boot = false;

function open_User_State_IDB()
{
	if(_cached_IDB_Promise) { return _cached_IDB_Promise; }
	_cached_IDB_Promise = new Promise(function(resolve, reject)
	{
		if(typeof window.indexedDB === "undefined")
		{
			_cached_IDB_Promise = null;
			reject(new Error("IndexedDB unavailable"));
			return;
		}
		const req = window.indexedDB.open(IDB_NAME, 1);
		req.onupgradeneeded = function(ev)
		{
			const db = ev.target.result;
			if(!db.objectStoreNames.contains(IDB_STORE))
			{
				db.createObjectStore(IDB_STORE);
			}
		};
		req.onsuccess = function(ev)
		{
			const db = ev.target.result;
			db.onclose = function() { _cached_IDB_Promise = null; };
			db.onversionchange = function() { db.close(); _cached_IDB_Promise = null; };
			resolve(db);
		};
		req.onerror = function(ev)
		{
			_cached_IDB_Promise = null;
			reject(ev.target.error || new Error("IndexedDB open failed"));
		};
	});
	return _cached_IDB_Promise;
}

function save_User_State_To_IDB(payload, profile_ID = active_Profile_ID)
{
	return open_User_State_IDB().then(function(db)
	{
		return new Promise(function(resolve, reject)
		{
			const tx = db.transaction(IDB_STORE, "readwrite");
			tx.objectStore(IDB_STORE).put(payload, get_Profile_IDB_Key(profile_ID));
			tx.oncomplete = function() { resolve(true); };
			tx.onerror = function(ev) { reject(ev.target.error || new Error("IndexedDB write failed")); };
		});
	});
}

function load_User_State_From_IDB(profile_ID = active_Profile_ID)
{
	return open_User_State_IDB().then(function(db)
	{
		return new Promise(function(resolve, reject)
		{
			const tx = db.transaction(IDB_STORE, "readonly");
			const req = tx.objectStore(IDB_STORE).get(get_Profile_IDB_Key(profile_ID));
			req.onsuccess = function() { resolve(req.result || null); };
			req.onerror = function(ev) { reject(ev.target.error || new Error("IndexedDB read failed")); };
		});
	});
}

function clear_User_State_IDB(profile_ID = active_Profile_ID)
{
	return open_User_State_IDB().then(function(db)
	{
		return new Promise(function(resolve)
		{
			const tx = db.transaction(IDB_STORE, "readwrite");
			tx.objectStore(IDB_STORE).delete(get_Profile_IDB_Key(profile_ID));
			tx.oncomplete = function() { resolve(true); };
			tx.onerror = function() { resolve(false); };
		});
	}).catch(function() { return false; });
}

function check_And_Show_Data_Update_Banner(loaded_State)
{
	if(!loaded_State || !loaded_State.saved_At)
	{
		return;
	}
	const prev_Ver = loaded_State.last_Seen_Data_Version || "";
	if(prev_Ver !== APP_DATA_VERSION && typeof show_Data_Update_Banner === "function")
	{
		show_Data_Update_Banner(prev_Ver, APP_DATA_VERSION);
	}
}

function load_User_State()
{
	try
	{
		const saved_Theme = window.localStorage.getItem(THEME_STORAGE_KEY);
		if(saved_Theme === "dark" || saved_Theme === "light")
		{
			apply_Theme(saved_Theme);
		}
	}
	catch(err)
	{
		// ignore
	}
	_pending_IDB_Only_Boot = false;
	const raw = window.localStorage.getItem(get_Profile_LS_Key(active_Profile_ID));
	if(raw !== null)
	{
		try
		{
			const parsed = JSON.parse(raw);
			if(parsed && parsed.__idb_Only === true)
			{
				_pending_IDB_Only_Boot = true;
				return "idb_pending";
			}
			apply_User_State_To_App(parsed);
			check_And_Show_Data_Update_Banner(parsed);
			return true;
		}
		catch(err)
		{
			console.warn("Failed to parse saved user state:", err);
			return false;
		}
	}
	if(active_Profile_ID === "default")
	{
		const migrated = migrate_Legacy_Local_Storage();
		if(migrated)
		{
			apply_User_State_To_App(migrated);
			return true;
		}
	}
	return false;
}

function hydrate_From_IndexedDB_If_Newer()
{
	load_User_State_From_IDB().then(function(idb_State)
	{
		if(!idb_State || typeof idb_State !== "object")
		{
			return;
		}
		const local_Time = Number((user_State && user_State.saved_At) || 0);
		const idb_Time = Number(idb_State.saved_At || 0);
		if(idb_Time > local_Time)
		{
			apply_User_State_To_App(idb_State);
			if(typeof autocomplete_Adventures_On_Exit_Checkbox_Element !== "undefined" && autocomplete_Adventures_On_Exit_Checkbox_Element && typeof location_Retrieval_Interval_ID !== "undefined")
			{
				const want_Live = Boolean(autocomplete_Adventures_On_Exit_Checkbox_Element.checked);
				const is_Live_Now = Boolean(location_Retrieval_Interval_ID !== "");
				if(want_Live && !is_Live_Now && typeof toggle_Location_Retrieval === "function")
				{
					toggle_Location_Retrieval();
				}
				else if(!want_Live && is_Live_Now && typeof failed_Location_Retrieval === "function")
				{
					failed_Location_Retrieval("", true);
				}
				if(typeof sync_Map_Quick_Audit_UI === "function") { sync_Map_Quick_Audit_UI(); }
			}
			build_Items_Registry();
			populate_Dynamic_Filter_Sections();
			if(idb_State.filters)
			{
				restore_Checkbox_Map_State(adventure_Pack_Name_To_Checkbox_Element_Map, idb_State.filters.packs);
				restore_Checkbox_Map_State(saga_Name_To_Checkbox_Element_Map, idb_State.filters.sagas);
				restore_Checkbox_Map_State(patron_Name_To_Checkbox_Element_Map, idb_State.filters.patrons);
				restore_Checkbox_Map_State(location_Name_To_Checkbox_Element_Map, idb_State.filters.locations);
			}
			sync_Patron_Weight_Inputs();
			generate_Initial_Table();
			render_Last_Completed_Bar(0);
			if(typeof render_Monster_Manual_Tracker === "function") { render_Monster_Manual_Tracker(); }
			if(typeof render_Goals_And_Favor_Panel === "function") { render_Goals_And_Favor_Panel(); }
			if(typeof render_Guide_Filter_Controls === "function")
			{
				seed_Builtin_Sample_Guides_If_Empty();
				render_Guide_Filter_Controls();
				render_Active_Guide_Route_Drawer();
				if(guide_Sort_Active && get_Active_Quest_Guide()) { apply_Guide_Sort_To_Table(); }
			}
			check_And_Show_Data_Update_Banner(idb_State);
			if(typeof set_Table_Load_Status === "function")
			{
				set_Table_Load_Status("Ready (" + table_Body_Array.length + " total entries loaded · IndexedDB synced)", true, true);
			}
			else if(table_Load_Status_Element)
			{
				table_Load_Status_Element.textContent = "Ready (" + table_Body_Array.length + " total entries loaded · IndexedDB synced)";
			}
		}
	}).catch(function(err)
	{
		console.warn("IndexedDB check skipped:", err);
	});
}

function save_User_State(is_Auto_Save = false)
{
	if(auto_Save_Debounce_Timer)
	{
		clearTimeout(auto_Save_Debounce_Timer);
		auto_Save_Debounce_Timer = null;
	}
	const payload = build_Current_User_State_Payload();
	const json = JSON.stringify(payload);
	user_State = payload;
	let wrote_Local = false;
	const ls_Key = get_Profile_LS_Key(active_Profile_ID);
	try
	{
		if(json.length <= LOCAL_STORAGE_MAX_BYTES)
		{
			window.localStorage.setItem(ls_Key, json);
			wrote_Local = true;
		}
		else
		{
			window.localStorage.setItem(ls_Key, JSON.stringify({ __idb_Only: true, saved_At: payload.saved_At }));
		}
		if(active_Profile_ID === "default")
		{
			window.localStorage.removeItem(LEGACY_TABLE_STORAGE_KEY);
		}
	}
	catch(err)
	{
		console.warn("localStorage write skipped (using IndexedDB):", err);
	}

	has_Unsaved_Changes = false;
	window.onbeforeunload = null;

	save_User_State_To_IDB(payload, active_Profile_ID).then(function()
	{
		const kb = (json.length / 1024).toFixed(1);
		const now = new Date();
		const time_Str = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
		if(is_Auto_Save)
		{
			last_Auto_Save_Time_Str = time_Str;
			sync_Auto_Save_UI();
		}
		const msg = is_Auto_Save
			? ("Auto-saved (" + kb + " KB · " + time_Str + ")")
			: (wrote_Local
				? ("Saved to IndexedDB + localStorage (" + kb + " KB)")
				: ("Saved to IndexedDB (" + kb + " KB)"));
		if(typeof set_Table_Load_Status === "function")
		{
			set_Table_Load_Status(msg, true, true);
		}
		else if(table_Load_Status_Element)
		{
			table_Load_Status_Element.textContent = msg;
		}
	}).catch(function(err)
	{
		if(!wrote_Local)
		{
			console.error("Failed to save user state:", err);
			if(!is_Auto_Save)
			{
				window.alert("Unable to save changes to IndexedDB or localStorage: " + err.message);
			}
			else if(typeof show_Toast_Message === "function")
			{
				show_Toast_Message("Auto-Save warning: could not write to browser storage.", 3500);
			}
		}
	});
	return { ok: true, bytes: json.length, wrote_Local: wrote_Local };
}

function save_To_Local_Storage()
{
	const result = save_User_State(false);
	if(result.ok)
	{
		window.onbeforeunload = null;
		if(table_Load_Status_Element)
		{
			table_Load_Status_Element.textContent = "Saving (" + (result.bytes / 1024).toFixed(1) + " KB)…";
		}
	}
}

function delete_Local_Storage()
{
	const cur = profiles_List.find(p => p.id === active_Profile_ID);
	const prof_Label = cur ? cur.name : "this profile";
	if(window.confirm("This clears saved local edits, custom entries, presets, and preferences for \"" + prof_Label + "\" from IndexedDB and localStorage so the next page load starts cleanly from the default quest table. Click 'OK' to reset saved data."))
	{
		if(auto_Save_Debounce_Timer)
		{
			clearTimeout(auto_Save_Debounce_Timer);
			auto_Save_Debounce_Timer = null;
		}
		has_Unsaved_Changes = false;
		try { window.localStorage.removeItem(get_Profile_LS_Key(active_Profile_ID)); } catch(err) {}
		if(active_Profile_ID === "default")
		{
			try { window.localStorage.removeItem(LEGACY_TABLE_STORAGE_KEY); } catch(err) {}
			const orphan_Keys = [
				"ddo_qt_combat_calc_v1", "ddo_qt_rotation_v2", "ddo_qt_rotation_v1",
				"ddo_qt_level_planner_v1", "ddo_qt_prowess_v1", "ddo_qt_party_debuffs_v2",
				"ddo_qt_enemy_view_mode_v1", "ddo_qt_stealth_v1", "ddo_hub_forced_detours",
				"ddo_deneith_spell_default", "ddo_world_atlas_line_hover", "ddo_map_compass_scale_visible"
			];
			for(let oi = 0; oi < orphan_Keys.length; oi++)
			{
				try { window.localStorage.removeItem(orphan_Keys[oi]); } catch(err) {}
			}
		}
		clear_User_State_IDB(active_Profile_ID);
		user_State = create_Empty_User_State();
		window.onbeforeunload = null;
		if(table_Load_Status_Element)
		{
			table_Load_Status_Element.textContent = "Saved data cleared for " + prof_Label + " — reload to start fresh";
		}
	}
}

function export_User_State()
{
	const payload = build_Current_User_State_Payload();
	const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
	if(download_User_State_Link_Element)
	{
		window.URL.revokeObjectURL(download_User_State_Link_Element.href);
		download_User_State_Link_Element.href = window.URL.createObjectURL(blob);
	}
	else
	{
		const a = document.createElement("a");
		a.download = "ddo_quest_table_user_state.json";
		a.href = window.URL.createObjectURL(blob);
		a.click();
		setTimeout(() => window.URL.revokeObjectURL(a.href), 1000);
	}
}

function import_User_State(file_Input_El)
{
	const file = file_Input_El && file_Input_El.files && file_Input_El.files[0];
	if(!file)
	{
		return;
	}
	const reader = new FileReader();
	reader.onload = function()
	{
		try
		{
			const parsed = JSON.parse(String(reader.result || ""));
			if(!parsed || typeof parsed !== "object" || (!parsed.row_Overrides && !parsed.schema_Version))
			{
				throw new Error("Invalid user state file format.");
			}
			parsed.saved_At = Date.now();
			const json = JSON.stringify(parsed);
			const ls_Key = get_Profile_LS_Key(active_Profile_ID);
			if(json.length <= LOCAL_STORAGE_MAX_BYTES)
			{
				window.localStorage.setItem(ls_Key, json);
			}
			else
			{
				window.localStorage.removeItem(ls_Key);
			}
			save_User_State_To_IDB(parsed, active_Profile_ID).finally(function()
			{
				window.onbeforeunload = null;
				window.location.reload();
			});
		}
		catch(err)
		{
			window.alert("Could not import user state: " + err.message);
		}
	};
	reader.readAsText(file);
	file_Input_El.value = "";
}

function convert_Table_Body_Array_To_Custom_JSON()
{
	const parts = ["[\n"];
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		parts.push("{\n");
		for(let j = 0; j < column_Properties.length; j++)
		{
			const col_Name = index_To_Column_Name_Array[j];
			parts.push("\t\"", col_Name, "\": ");
			if(column_Properties[j].type === "Alphabetical")
			{
				parts.push(JSON.stringify(String(table_Body_Array[i][col_Name] ?? "")));
			}
			else if(column_Properties[j].name === "chest_Properties")
			{
				parts.push(JSON.stringify(table_Body_Array[i].chest_Properties || {}));
			}
			else if(column_Properties[j].name === "monster_Kills")
			{
				parts.push(JSON.stringify(table_Body_Array[i].monster_Kills || {}));
			}
			else if(column_Properties[j].name === "available_Items")
			{
				const items_Arr = table_Body_Array[i][col_Name] || [];
				parts.push("[");
				for(let k = 0; k < items_Arr.length; k++)
				{
					const it = items_Arr[k];
					const clean_Item = {
						item_Name: it.item_Name,
						item_Link: it.item_Link,
						item_Minimum_Level: it.item_Minimum_Level,
						item_Type: it.item_Type,
						drops_From: it.drops_From,
						drop_Table: it.drop_Table,
						drop_Table_Weight: it.drop_Table_Weight
					};
					if(it.item_Note) { clean_Item.item_Note = it.item_Note; }
					if(it.drop_Quantity) { clean_Item.drop_Quantity = it.drop_Quantity; }
					parts.push(JSON.stringify(clean_Item), k === items_Arr.length - 1 ? "" : ", ");
				}
				parts.push("]");
			}
			else if(column_Properties[j].name === "experience_Modifiers")
			{
				parts.push(JSON.stringify(table_Body_Array[i][col_Name] || []));
			}
			else if(column_Properties[j].name === "optional_Objectives")
			{
				const opts = table_Body_Array[i][col_Name] || [];
				parts.push("[");
				for(let k = 0; k < opts.length; k++)
				{
					const clean_Opt = {
						title: opts[k].title,
						value: opts[k].value,
						experience: 0,
						included: opts[k].included
					};
					if(opts[k].flat_Experience !== undefined && opts[k].flat_Experience !== null)
					{
						clean_Opt.flat_Experience = opts[k].flat_Experience;
					}
					parts.push(JSON.stringify(clean_Opt), k === opts.length - 1 ? "" : ", ");
				}
				parts.push("]");
			}
			else if(column_Properties[j].name === "base_Time" || column_Properties[j].name === "travel_Time")
			{
				parts.push(JSON.stringify(table_Body_Array[i][col_Name]));
			}
			else if(column_Properties[j].calculated === true)
			{
				parts.push("0");
			}
			else
			{
				parts.push(JSON.stringify(table_Body_Array[i][col_Name]));
			}
			parts.push((j !== column_Properties.length - 1) ? ",\n" : "\n");
		}
		parts.push((i !== table_Body_Array.length - 1) ? "},\n" : "}\n");
	}
	parts.push("]");
	return parts.join("");
}

function download_JSON_Table()
{
	let JSON_Table_String = "let column_Properties = [\n";
	for(let i = 0; i < column_Properties.length; i++)
	{
		JSON_Table_String += "{\n";
		let keys = Object.keys(column_Properties[i]);
		for(let k = 0; k < keys.length; k++)
		{
			let value = column_Properties[i][keys[k]];
			value = (typeof value === "string") ? JSON.stringify(value) : value;
			JSON_Table_String += "\t" + keys[k] + ": " + value;
			if(k < keys.length - 1)
			{
				JSON_Table_String += ",";
			}
			JSON_Table_String += "\n";
		}
		JSON_Table_String += (i !== column_Properties.length - 1) ? "},\n" : "}\n";
	}
	JSON_Table_String += "];\n\n"
		+ "let column_Name_To_Array_Index = {};\n"
		+ "let index_To_Column_Name_Array = [];\n\n"
		+ "for(let i = 0; i < column_Properties.length; i++)\n{\n"
		+ "\tcolumn_Name_To_Array_Index[column_Properties[i].name] = i;\n"
		+ "\tindex_To_Column_Name_Array.push(column_Properties[i].name);\n}\n\n"
		+ "let table_Body_Array = "
		+ convert_Table_Body_Array_To_Custom_JSON()
		+ ";";

	window.URL.revokeObjectURL(download_JSON_Table_Link_Element.href);
	let table_Blob = new Blob([JSON_Table_String], { type: "text/javascript" });
	download_JSON_Table_Link_Element.href = window.URL.createObjectURL(table_Blob);
}
