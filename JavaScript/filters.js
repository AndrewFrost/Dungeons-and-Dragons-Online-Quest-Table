/* Dynamic filter generation, row filtering (.is_Filtered + .zebra_Alt), and column visibility */
let filter_Group_Stats_Dirty = true;
function toggle_Collapse_Target_Element(triggering_Button, toggled_Element_ID_String)
{
	if(triggering_Button.textContent[0] === 'S')
	{
		triggering_Button.textContent = "Hide" + triggering_Button.textContent.slice(4);
	}
	else
	{
		triggering_Button.textContent = "Show" + triggering_Button.textContent.slice(4);
	}
	const target = document.getElementById(toggled_Element_ID_String);
	if(!target) { return; }
	const now_Expanded = target.classList.toggle("expanded_Element");
	if(now_Expanded)
	{
		if(filter_Group_Stats_Dirty && (toggled_Element_ID_String === "filters_Section" || target.closest("#filters_Section")))
		{
			filter_Group_Stats_Dirty = false;
			if(typeof update_Filter_Group_Weight_Over_Time_Stats === "function") { update_Filter_Group_Weight_Over_Time_Stats(); }
		}
		if(toggled_Element_ID_String === "monster_Manual_Section")
		{
			if(typeof init_Monster_Manual_Tracker === "function") { init_Monster_Manual_Tracker(); }
			else if(typeof render_Monster_Manual_Tracker === "function") { render_Monster_Manual_Tracker(); }
		}
	}
	if(toggled_Element_ID_String === "table_Options_Holder" && typeof sync_View_Mode_Quick_Bar === "function")
	{
		sync_View_Mode_Quick_Bar();
	}
}

function invert_Checkboxes(checkbox_Class_Name)
{
	let checkboxes_To_Invert = document.getElementsByClassName(checkbox_Class_Name);
	for(let i = 0; i < checkboxes_To_Invert.length; i++)
	{
		checkboxes_To_Invert[i].checked = !checkboxes_To_Invert[i].checked;
	}
	filter_Table_Rows();
}

let adventure_Pack_WT_Element_Map = new Map();
let saga_WT_Element_Map = new Map();
let saga_Progress_Element_Map = new Map();
let patron_WT_Element_Map = new Map();
let location_WT_Element_Map = new Map();
let quest_Tag_WT_Element_Map = new Map();
let patron_Weight_Input_Element_Map = new Map();
let filter_Search_Debounce_Timer = null;
let active_Chain_Filter_ID = "";
let active_Gear_Planner_Quest_Filter_Set = null;

function set_Gear_Planner_Quest_Filter(quest_Names_Iterable)
{
	const s = new Set();
	if(quest_Names_Iterable)
	{
		for(const qn of quest_Names_Iterable) { if(qn) { s.add(String(qn)); } }
	}
	active_Gear_Planner_Quest_Filter_Set = s.size > 0 ? s : null;
	if(typeof filter_Table_Rows === "function") { filter_Table_Rows(); }
}

function clear_Gear_Planner_Quest_Filter()
{
	if(!active_Gear_Planner_Quest_Filter_Set) { return; }
	active_Gear_Planner_Quest_Filter_Set = null;
	if(typeof filter_Table_Rows === "function") { filter_Table_Rows(); }
}

function toggle_Chain_Filter(chain_ID)
{
	active_Chain_Filter_ID = (active_Chain_Filter_ID === chain_ID) ? "" : String(chain_ID || "");
	filter_Table_Rows();
}

function clear_Chain_Filter()
{
	if(!active_Chain_Filter_ID) { return; }
	active_Chain_Filter_ID = "";
	filter_Table_Rows();
}

function filter_To_Single_Patron(patron_Name)
{
	if(!patron_Name || patron_Name_To_Checkbox_Element_Map.size === 0)
	{
		return;
	}
	// Check every patron except the target (since checked checkboxes exclude that patron)
	for(const entry of patron_Name_To_Checkbox_Element_Map)
	{
		entry[1].checked = (entry[0] !== patron_Name);
	}
	filter_Table_Rows();
}

const BUILTIN_FILTER_PRESETS = {
	"__default__": {
		label: "Default (All Quests)",
		reset_All: true
	},
	"__heroic_tr__": {
		label: "Heroic TR (1–20)",
		filter_Completed_Mode: "any",
		level_Min: 1,
		level_Max: 20,
		exclude_Tiers: ["Epic", "Legendary"],
		exclude_Types: ["Raid", "Challenge", "Non-Adventure", "Adventure Area", "Seasonal / Event"],
		weights: { xp: 5000, rxp: 500, favor: 4, collectable: 7.5, sxp: 500, frags: 10, custom: 1 }
	},
	"__epic_level__": {
		label: "Epic Leveling (20–29)",
		filter_Completed_Mode: "any",
		level_Min: 20,
		level_Max: 29,
		exclude_Tiers: ["Heroic", "Legendary"],
		exclude_Types: ["Raid", "Challenge", "Non-Adventure", "Adventure Area", "Seasonal / Event"],
		weights: { xp: 5000, rxp: 500, favor: 4, collectable: 7.5, sxp: 500, frags: 10, custom: 1 }
	},
	"__legendary_loot__": {
		label: "Legendary SXP & Loot Farm (30+)",
		filter_Completed_Mode: "none",
		level_Min: 30,
		level_Max: 41,
		exclude_Tiers: ["Heroic", "Epic"],
		exclude_Types: ["Challenge", "Non-Adventure", "Adventure Area", "Seasonal / Event"],
		weights: { xp: 50000, rxp: 300, favor: 10, collectable: 7.5, sxp: 200, frags: 25, custom: 1 }
	},
	"__favor_run__": {
		label: "Favor Run",
		filter_Completed_Mode: "elite_plus",
		level_Min: 1,
		level_Max: 41,
		avail_Favor_Min: 1,
		exclude_Tiers: [],
		exclude_Types: ["Challenge", "Non-Adventure", "Adventure Area", "Seasonal / Event"],
		weights: { xp: 50000, rxp: 5000, favor: 1, collectable: 20, sxp: 2000, frags: 5, custom: 1 }
	}
};

function schedule_Debounced_Filter_Rows()
{
	clearTimeout(filter_Search_Debounce_Timer);
	filter_Search_Debounce_Timer = setTimeout(filter_Table_Rows, 160);
}

function populate_Filter_Preset_Dropdown()
{
	if(!filter_Preset_Dropdown_Element)
	{
		return;
	}
	const prev_Val = filter_Preset_Dropdown_Element.value;
	filter_Preset_Dropdown_Element.replaceChildren();

	const built_Group = document.createElement("optgroup");
	built_Group.label = "Built-in Presets";
	for(const key of Object.keys(BUILTIN_FILTER_PRESETS))
	{
		const opt = document.createElement("option");
		opt.value = key;
		opt.textContent = BUILTIN_FILTER_PRESETS[key].label;
		built_Group.appendChild(opt);
	}
	filter_Preset_Dropdown_Element.appendChild(built_Group);

	const custom_Keys = Object.keys(custom_Filter_Presets || {}).sort((a, b) => a.localeCompare(b));
	if(custom_Keys.length > 0)
	{
		const cust_Group = document.createElement("optgroup");
		cust_Group.label = "Saved Presets";
		for(let i = 0; i < custom_Keys.length; i++)
		{
			const opt = document.createElement("option");
			opt.value = "custom::" + custom_Keys[i];
			opt.textContent = custom_Keys[i];
			cust_Group.appendChild(opt);
		}
		filter_Preset_Dropdown_Element.appendChild(cust_Group);
	}

	if(prev_Val && Array.from(filter_Preset_Dropdown_Element.options).some(o => o.value === prev_Val))
	{
		filter_Preset_Dropdown_Element.value = prev_Val;
	}
}

function apply_Selected_Filter_Preset()
{
	if(!filter_Preset_Dropdown_Element)
	{
		return;
	}
	const key = filter_Preset_Dropdown_Element.value;
	if(Object.prototype.hasOwnProperty.call(BUILTIN_FILTER_PRESETS, key))
	{
		const p = BUILTIN_FILTER_PRESETS[key];
		reset_Filters();
		if(p.reset_All)
		{
			return;
		}
		if(filter_Completed_Mode_Select_Element && p.filter_Completed_Mode !== undefined)
		{
			filter_Completed_Mode_Select_Element.value = p.filter_Completed_Mode;
		}
		else if(filter_Completed_Mode_Select_Element && p.filter_Completed !== undefined)
		{
			filter_Completed_Mode_Select_Element.value = p.filter_Completed ? "any" : "none";
		}
		if(p.level_Min !== undefined) { level_Lower_Limit_Input_Box_Element.value = p.level_Min; }
		if(p.level_Max !== undefined) { level_Upper_Limit_Input_Box_Element.value = p.level_Max; }
		if(p.avail_Favor_Min !== undefined) { available_Favor_Lower_Limit_Input_Box_Element.value = p.avail_Favor_Min; }
		if(Array.isArray(p.exclude_Tiers))
		{
			restore_Checkbox_Map_State(adventure_Tier_Name_To_Checkbox_Element_Map, p.exclude_Tiers);
		}
		if(Array.isArray(p.exclude_Types))
		{
			restore_Checkbox_Map_State(adventure_Type_Name_To_Checkbox_Element_Map, p.exclude_Types);
		}
		if(p.weights)
		{
			experience_Weight_Input_Box_Element.value = p.weights.xp;
			reaper_Experience_Weight_Input_Box_Element.value = p.weights.rxp;
			favor_Weight_Input_Box_Element.value = p.weights.favor;
			collectable_Weight_Input_Box_Element.value = p.weights.collectable;
			sentient_Experience_Weight_Input_Box_Element.value = p.weights.sxp;
			reaper_Fragment_Weight_Input_Box_Element.value = p.weights.frags;
			custom_Weight_Multiplier_Input_Box_Element.value = p.weights.custom;
		}
		update_Table_Columns("total_Weight, total_Weight_Over_Time");
		return;
	}
	if(key.startsWith("custom::"))
	{
		const name = key.slice(8);
		const saved = custom_Filter_Presets[name];
		if(!saved || !saved.filters)
		{
			return;
		}
		const f = saved.filters;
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
		set_Val(reaper_Experience_Weight_Input_Box_Element, f.weight_Reaper);
		set_Val(favor_Weight_Input_Box_Element, f.weight_Favor);
		set_Val(collectable_Weight_Input_Box_Element, f.weight_Collectable);
		set_Val(sentient_Experience_Weight_Input_Box_Element, f.weight_Sentient);
		set_Val(reaper_Fragment_Weight_Input_Box_Element, f.weight_Fragments);
		set_Val(custom_Weight_Multiplier_Input_Box_Element, f.weight_Custom);
		set_Val(proximity_Min_Per_Load_Input_Box_Element, f.proximity_Min_Per_Load);
		set_Val(proximity_Walk_Extra_Min_Input_Box_Element, f.proximity_Walk_Extra_Min);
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
		restore_Checkbox_Map_State(adventure_Tier_Name_To_Checkbox_Element_Map, f.tiers);
		restore_Checkbox_Map_State(available_Adventure_Tiers_Name_To_Checkbox_Element_Map, f.available_Tiers);
		restore_Checkbox_Map_State(adventure_Type_Name_To_Checkbox_Element_Map, f.types);
		restore_Checkbox_Map_State(adventure_Pack_Name_To_Checkbox_Element_Map, f.packs);
		restore_Checkbox_Map_State(saga_Name_To_Checkbox_Element_Map, f.sagas);
		restore_Checkbox_Map_State(patron_Name_To_Checkbox_Element_Map, f.patrons);
		restore_Checkbox_Map_State(location_Name_To_Checkbox_Element_Map, f.locations);
		patron_Extra_Favor_Weights.clear();
		if(saved.patron_Favor_Weights)
		{
			for(const pk of Object.keys(saved.patron_Favor_Weights))
			{
				patron_Extra_Favor_Weights.set(pk, Number(saved.patron_Favor_Weights[pk] || 0));
			}
		}
		sync_Patron_Weight_Inputs();
		if(saved.difficulty_Rule && difficulty_Rule_Dropdown_Element)
		{
			difficulty_Rule_Dropdown_Element.value = saved.difficulty_Rule;
			if(saved.subsequent_Completion_Rule && subsequent_Completion_Rule_Dropdown_Element)
			{
				subsequent_Completion_Rule_Dropdown_Element.value = saved.subsequent_Completion_Rule;
			}
			on_Difficulty_Settings_Changed();
		}
		else
		{
			update_Table_Columns("total_Weight, total_Weight_Over_Time");
		}
	}
}

function save_Current_As_Filter_Preset()
{
	const raw_Name = new_Preset_Name_Input_Box_Element ? new_Preset_Name_Input_Box_Element.value.trim() : "";
	if(!raw_Name)
	{
		window.alert("Please enter a name for the preset.");
		return;
	}
	const snap = build_Current_User_State_Payload();
	custom_Filter_Presets[raw_Name] = {
		filters: snap.filters,
		patron_Favor_Weights: snap.patron_Favor_Weights,
		difficulty_Rule: snap.global_Modifiers ? snap.global_Modifiers.difficulty_Rule : "highest_incomplete_reaper",
		subsequent_Completion_Rule: snap.global_Modifiers ? snap.global_Modifiers.subsequent_Completion_Rule : "step_down"
	};
	populate_Filter_Preset_Dropdown();
	if(filter_Preset_Dropdown_Element)
	{
		filter_Preset_Dropdown_Element.value = "custom::" + raw_Name;
	}
	if(new_Preset_Name_Input_Box_Element)
	{
		new_Preset_Name_Input_Box_Element.value = "";
	}
	mark_State_Dirty();
}

function delete_Selected_Filter_Preset()
{
	if(!filter_Preset_Dropdown_Element)
	{
		return;
	}
	const key = filter_Preset_Dropdown_Element.value;
	if(!key.startsWith("custom::"))
	{
		window.alert("Built-in presets cannot be deleted.");
		return;
	}
	const name = key.slice(8);
	if(!window.confirm("Delete saved preset \"" + name + "\"?"))
	{
		return;
	}
	delete custom_Filter_Presets[name];
	populate_Filter_Preset_Dropdown();
	mark_State_Dirty();
}

function sync_Patron_Weight_Inputs()
{
	for(const entry of patron_Weight_Input_Element_Map)
	{
		const patron_Name = entry[0];
		const input_El = entry[1];
		input_El.value = patron_Extra_Favor_Weights.get(patron_Name) || 0;
	}
}

function set_Patron_Extra_Favor_Weight(patron_Name, raw_Value)
{
	const val = Number(raw_Value) || 0;
	if(val === 0)
	{
		patron_Extra_Favor_Weights.delete(patron_Name);
	}
	else
	{
		patron_Extra_Favor_Weights.set(patron_Name, val);
	}
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		if(table_Body_Array[i].patron === patron_Name)
		{
			set_Total_Weight(i);
			set_Total_Weight_Over_Time(i);
		}
	}
	filter_Table_Rows();
	mark_State_Dirty();
}

const PATRON_WIKI_LINKS = {
	"Agents of Argonnessen": "https://ddowiki.com/page/Agents_of_Argonnessen",
	"Battlehammer Expedition": "https://ddowiki.com/page/Battlehammer_Expedition",
	"Cormanthor Elves": "https://ddowiki.com/page/Cormanthor_Elves",
	"House Cannith": "https://ddowiki.com/page/House_Cannith",
	"House Deneith": "https://ddowiki.com/page/House_Deneith",
	"House Jorasco": "https://ddowiki.com/page/House_Jorasco",
	"House Kundarak": "https://ddowiki.com/page/House_Kundarak",
	"House Phiarlan": "https://ddowiki.com/page/House_Phiarlan",
	"Keepers of Barovia": "https://ddowiki.com/page/Keepers_of_Barovia",
	"Keepers of Lamordia": "https://ddowiki.com/page/Keepers_of_Lamordia",
	"Morgrave University": "https://ddowiki.com/page/Morgrave_University",
	"Purple Dragon Knights": "https://ddowiki.com/page/Purple_Dragon_Knights",
	"Sharn City Council": "https://ddowiki.com/page/Sharn_City_Council",
	"The Coin Lords": "https://ddowiki.com/page/The_Coin_Lords",
	"The Free Agents": "https://ddowiki.com/page/The_Free_Agents",
	"The Gatekeepers": "https://ddowiki.com/page/The_Gatekeepers",
	"The Harpers": "https://ddowiki.com/page/The_Harpers",
	"The Silver Flame": "https://ddowiki.com/page/The_Silver_Flame",
	"The Summer Court": "https://ddowiki.com/page/The_Summer_Court",
	"The Twelve": "https://ddowiki.com/page/The_Twelve",
	"The Yugoloth": "https://ddowiki.com/page/The_Yugoloth"
};

const LOCATION_SUBSECTION_LINKS = {
	"Harbor": "https://ddowiki.com/page/The_Harbor",
	"The Harbor": "https://ddowiki.com/page/The_Harbor",
	"Marketplace": "https://ddowiki.com/page/The_Marketplace",
	"The Marketplace": "https://ddowiki.com/page/The_Marketplace",
	"Korthos": "https://ddowiki.com/page/Korthos_Village",
	"Korthos Village": "https://ddowiki.com/page/Korthos_Village",
	"Korthos Island": "https://ddowiki.com/page/Korthos_Island",
	"Shipwreck Shore": "https://ddowiki.com/page/Shipwreck_Shore",
	"House Cannith": "https://ddowiki.com/page/House_Cannith_(enclave)",
	"House Deneith": "https://ddowiki.com/page/House_Deneith_(enclave)",
	"House Jorasco": "https://ddowiki.com/page/House_Jorasco_(enclave)",
	"House Kundarak": "https://ddowiki.com/page/House_Kundarak_(enclave)",
	"House Phiarlan": "https://ddowiki.com/page/House_Phiarlan_(enclave)",
	"The Twelve": "https://ddowiki.com/page/The_Twelve_(enclave)",
	"Tower": "https://ddowiki.com/page/Tower_of_the_Twelve",
	"Gatekeeper's Grove": "https://ddowiki.com/page/Gatekeepers%27_Grove",
	"Eveningstar": "https://ddowiki.com/page/Eveningstar",
	"Cavern": "https://ddowiki.com/page/Eveningstar_Cavern",
	"Underdark": "https://ddowiki.com/page/The_Underdark",
	"The Underdark": "https://ddowiki.com/page/The_Underdark",
	"Sschindylryn": "https://ddowiki.com/page/Sschindylryn",
	"Demonweb": "https://ddowiki.com/page/The_Demonweb",
	"The Demonweb": "https://ddowiki.com/page/The_Demonweb",
	"King's Forest": "https://ddowiki.com/page/The_King%27s_Forest",
	"Storm Horns": "https://ddowiki.com/page/The_Storm_Horns",
	"Tethyamar": "https://ddowiki.com/page/The_Mines_of_Tethyamar",
	"Thunder Peaks": "https://ddowiki.com/page/The_Ruins_of_Thunderholme",
	"Wheloon": "https://ddowiki.com/page/Wheloon_Prison",
	"Cerulean Hills": "https://ddowiki.com/page/The_Cerulean_Hills",
	"Ataraxia's Haven": "https://ddowiki.com/page/Ataraxia%27s_Haven",
	"Searing Heights": "https://ddowiki.com/page/Searing_Heights",
	"Lordsmarch Plaza": "https://ddowiki.com/page/Lordsmarch_Plaza",
	"Ruins of Myth Drannor": "https://ddowiki.com/page/Ruins_of_Myth_Drannor",
	"The Hut from Beyond": "https://ddowiki.com/page/The_Hut_from_Beyond",
	"The Feywild": "https://ddowiki.com/page/The_Feywild",
	"Court of the Wild Hunt": "https://ddowiki.com/page/Court_of_the_Wild_Hunt",
	"Wynwood Hall": "https://ddowiki.com/page/Wynwood_Hall",
	"Leaky Dinghy Tavern": "https://ddowiki.com/page/The_Leaky_Dinghy",
	"Wayward Lobster": "https://ddowiki.com/page/The_Wayward_Lobster",
	"The Inspired Quarter": "https://ddowiki.com/page/The_Inspired_Quarter",
	"The Spinner's Prison": "https://ddowiki.com/page/The_Spinner%27s_Prison",
	"The Waterworks": "https://ddowiki.com/page/The_Waterworks",
	"Waterworks": "https://ddowiki.com/page/The_Waterworks",
	"Village of Tanaroa": "https://ddowiki.com/page/Village_of_Tanaroa",
	"The Isle of Dread (North)": "https://ddowiki.com/page/Isle_of_Dread_(wilderness)",
	"Sorrowdusk Isle": "https://ddowiki.com/page/Sorrowdusk_Isle",
	"Black Anvil Forest": "https://ddowiki.com/page/Black_Anvil_Forest",
	"Delera's Tomb": "https://ddowiki.com/page/Delera%27s_Graveyard",
	"Delera's Graveyard": "https://ddowiki.com/page/Delera%27s_Graveyard",
	"The Red Fens": "https://ddowiki.com/page/The_Red_Fens",
	"Tangleroot Gorge": "https://ddowiki.com/page/Tangleroot_Gorge",
	"The Necropolis": "https://ddowiki.com/page/The_Necropolis",
	"The Necropolis (Upper)": "https://ddowiki.com/page/Upper_Necropolis",
	"Orchard of the Macabre": "https://ddowiki.com/page/Orchard_of_the_Macabre",
	"Threnal": "https://ddowiki.com/page/Ruins_of_Threnal",
	"Ruins of Threnal": "https://ddowiki.com/page/Ruins_of_Threnal",
	"Menechtarun": "https://ddowiki.com/page/Sands_of_Menechtarun",
	"Gianthold": "https://ddowiki.com/page/Ruins_of_Gianthold",
	"Hall of Heroes": "https://ddowiki.com/page/Hall_of_Heroes",
	"Phoenix Tavern": "https://ddowiki.com/page/The_Phoenix_Tavern",
	"Restless Isles": "https://ddowiki.com/page/The_Restless_Isles",
	"Steam Tunnels": "https://ddowiki.com/page/Steam_Tunnels",
	"The Catacombs": "https://ddowiki.com/page/The_Catacombs_(zone)",
	"The Subterrane": "https://ddowiki.com/page/The_Subterrane",
	"Meridia": "https://ddowiki.com/page/Meridia",
	"Reaver's Refuge": "https://ddowiki.com/page/Reaver%27s_Refuge",
	"Aussircaex's Valley": "https://ddowiki.com/page/Aussircaex%27s_Valley",
	"Eerie Forest": "https://ddowiki.com/page/Eerie_Forest",
	"Mount Reysalon": "https://ddowiki.com/page/Mount_Reysalon",
	"Soami Gardens": "https://ddowiki.com/page/Soami_Gardens",
	"Tower of the Twelve": "https://ddowiki.com/page/Tower_of_the_Twelve",
	"Eveningstar Cavern": "https://ddowiki.com/page/Eveningstar_Cavern",
	"Upper Necropolis": "https://ddowiki.com/page/Upper_Necropolis",
	"Lamordia": "https://ddowiki.com/page/Land_of_Lamordia",
	"Gravenhollow": "https://ddowiki.com/page/Gravenhollow",
	"Shavarath": "https://ddowiki.com/page/Amrath",
	"Temple of Elemental Evil": "https://ddowiki.com/page/The_Temple_of_Elemental_Evil",
	"The Keep on the Borderlands": "https://ddowiki.com/page/The_Borderlands",
	"Sharn": "https://ddowiki.com/page/City_of_Sharn",
	"Cliffside Docks District": "https://ddowiki.com/page/Cliffside_Docks_District",
	"Clifftop Tower District": "https://ddowiki.com/page/Clifftop_Tower_District",
	"Morgrave University": "https://ddowiki.com/page/Morgrave_University_(zone)",
	"Lower Quad": "https://ddowiki.com/page/Morgrave_University_(zone)",
	"Nymph's Court": "https://ddowiki.com/page/Morgrave_University_(zone)",
	"Upper Commons": "https://ddowiki.com/page/Morgrave_University_(zone)",
	"The Cogs": "https://ddowiki.com/page/The_Cogs",
	"Alcorin's Forge": "https://ddowiki.com/page/Alcorin%27s_Forge",
	"Smuggler's Rest": "https://ddowiki.com/page/Smuggler%27s_Rest"
};

function get_Location_Subsection_URL(part_Text, fallback_Link)
{
	const clean = String(part_Text || "").trim();
	if(!clean || clean === "-" || clean === "Custom" || clean === "Unknown")
	{
		return "";
	}
	if(Object.prototype.hasOwnProperty.call(LOCATION_SUBSECTION_LINKS, clean))
	{
		return LOCATION_SUBSECTION_LINKS[clean];
	}
	if(fallback_Link)
	{
		return fallback_Link;
	}
	return "https://ddowiki.com/page/" + encodeURIComponent(clean.replace(/ /g, "_")).replace(/%3A/g, ":").replace(/%28/g, "(").replace(/%29/g, ")").replace(/%27/g, "'");
}

function build_Location_Subsection_Links_HTML(location_Text, fallback_Link)
{
	const str = String(location_Text || "");
	if(!str || str === "-") { return str; }
	const tokens = str.split(/(\s+-\s+|\s+\/\s+|\(|\))/);
	const single_Part = (tokens.length === 1);
	let html = "";
	for(let i = 0; i < tokens.length; i++)
	{
		const tok = tokens[i];
		if(!tok) { continue; }
		if(/^(\s+-\s+|\s+\/\s+|\(|\))$/.test(tok))
		{
			html += escape_HTML_Attribute(tok);
		}
		else
		{
			const url = get_Location_Subsection_URL(tok, single_Part ? fallback_Link : "");
			if(url)
			{
				html += "<a href = \"" + escape_HTML_Attribute(url) + "\">" + escape_HTML_Attribute(tok) + "</a>";
			}
			else
			{
				html += escape_HTML_Attribute(tok);
			}
		}
	}
	return html;
}

const LOCATION_FILTER_SHORT_LABEL_OVERRIDES = {
	"Marketplace - The Twelve - Tower": "Tower of the Twelve",
	"Eveningstar - Cavern": "Eveningstar Cavern",
	"Eveningstar - Cavern - Underdark": "The Underdark (Eveningstar)",
	"Eveningstar - Cavern - Demonweb": "The Demonweb (Eveningstar)",
	"Eveningstar - Cavern - Underdark - Sschindylryn": "Sschindylryn (Underdark)",
	"House Kundarak - Black Anvil Forest": "Black Anvil Forest (Kundarak)",
	"Harbor - The Spinner's Prison / Eveningstar - Cavern": "Spinner's Prison / Eveningstar Cavern",
	"Sharn - Morgrave University - Upper Commons": "Upper Commons (Morgrave)",
	"Sharn - Morgrave University - Nymph's Court": "Nymph's Court (Morgrave)",
	"Sharn - Morgrave University - Lower Quad": "Lower Quad (Morgrave)",
	"Sharn - The Cogs - Alcorin's Forge": "Alcorin's Forge (Cogs)",
	"Sharn - Clifftop Tower District": "Clifftop Tower District (Sharn)",
	"Sharn - Cliffside Docks District": "Cliffside Docks District (Sharn)",
	"Sharn - The Cogs": "The Cogs (Sharn)",
	"Marketplace - Reaver's Refuge - Aussircaex's Valley": "Aussircaex's Valley (Reaver's Refuge)",
	"Marketplace - Reaver's Refuge - Eerie Forest": "Eerie Forest (Reaver's Refuge)",
	"Marketplace - Reaver's Refuge - Mount Reysalon": "Mount Reysalon (Reaver's Refuge)",
	"Marketplace - Reaver's Refuge - Soami Gardens": "Soami Gardens (Reaver's Refuge)",
	"House Phiarlan - The Necropolis (Upper) - Orchard of the Macabre": "Orchard of the Macabre (Necropolis)",
	"House Phiarlan - The Necropolis (Upper)": "Upper Necropolis",
	"House Phiarlan - The Necropolis": "The Necropolis",
	"House Jorasco - Delera's Tomb": "Delera's Tomb",
	"Village of Tanaroa - The Isle of Dread (North)": "Isle of Dread (North)",
	"(Harbor - The Hut from Beyond / The Feywild) - Court of the Wild Hunt": "Court of the Wild Hunt (Feywild)",
	"Harbor - The Hut from Beyond": "The Hut from Beyond",
	"The Feywild - Wynwood Hall": "Wynwood Hall (Feywild)",
	"Marketplace - The Twelve": "The Twelve (Marketplace)",
	"Harbor - Waterworks": "Waterworks (Harbor)",
	"Harbor - The Waterworks": "The Waterworks (Harbor)"
};

function format_Short_Location_Filter_Label(raw_Location)
{
	const loc = String(raw_Location || "").trim();
	if(!loc || loc === "-") { return loc; }
	if(Object.prototype.hasOwnProperty.call(LOCATION_FILTER_SHORT_LABEL_OVERRIDES, loc))
	{
		return LOCATION_FILTER_SHORT_LABEL_OVERRIDES[loc];
	}
	const parts = loc.split(" - ");
	if(parts.length > 1)
	{
		return parts[parts.length - 1].trim();
	}
	return loc;
}

function populate_Single_Dynamic_Filter_Group(container_ID, checkbox_Class, map_Target, wt_Map_Target, entries, label_Empty_As)
{
	const container = document.getElementById(container_ID);
	if(!container)
	{
		return;
	}
	map_Target.clear();
	wt_Map_Target.clear();
	if(checkbox_Class === "patron_Checkbox")
	{
		patron_Weight_Input_Element_Map.clear();
	}
	if(checkbox_Class === "saga_Checkbox")
	{
		saga_Progress_Element_Map.clear();
	}
	const list_Host = container.querySelector(".dynamic_Filter_List");
	if(!list_Host)
	{
		return;
	}
	const fragment = document.createDocumentFragment();
	const display_Label_Map = new Map();
	if(checkbox_Class === "location_Checkbox")
	{
		const counts = new Map();
		for(const k of entries.keys())
		{
			const short_L = (k === "-" || k === "") ? label_Empty_As : format_Short_Location_Filter_Label(k);
			display_Label_Map.set(k, short_L);
			counts.set(short_L, (counts.get(short_L) || 0) + 1);
		}
		for(const [k, short_L] of Array.from(display_Label_Map.entries()))
		{
			if(counts.get(short_L) > 1 && k !== short_L)
			{
				const first_Seg = k.split(" - ")[0].replace(/[()]/g, "").trim();
				if(first_Seg && first_Seg !== short_L)
				{
					display_Label_Map.set(k, short_L + " (" + first_Seg + ")");
				}
			}
		}
	}
	const sorted_Keys = Array.from(entries.keys()).sort((a, b) => {
		if(a === "-" || a === "") { return -1; }
		if(b === "-" || b === "") { return 1; }
		if(a === "Free to Play") { return -1; }
		if(b === "Free to Play") { return 1; }
		const la = display_Label_Map.get(a) || a;
		const lb = display_Label_Map.get(b) || b;
		return la.localeCompare(lb) || a.localeCompare(b);
	});
	for(let i = 0; i < sorted_Keys.length; i++)
	{
		const key = sorted_Keys[i];
		const link = entries.get(key);
		const display_Label = (key === "-" || key === "") ? label_Empty_As : (display_Label_Map.get(key) || key);

		const row_Div = document.createElement("div");
		row_Div.className = "dynamic_Filter_Row";

		const wrapper = document.createElement("span");
		wrapper.className = "adventure_Pack_Filter_Title filter_Title_Expandable";
		if(checkbox_Class === "location_Checkbox" && display_Label !== key && key !== "-" && key !== "")
		{
			wrapper.title = "Full path: " + key;
		}
		const inner = document.createElement("span");
		inner.className = "filter_Title_Inner";
		if(checkbox_Class === "location_Checkbox" && key !== "-" && key !== "")
		{
			const primary_Part = display_Label.replace(/\s*\([^)]+\)\s*$/, "").trim();
			const url = get_Location_Subsection_URL(display_Label, "") || get_Location_Subsection_URL(primary_Part, link);
			if(url)
			{
				const a = document.createElement("a");
				a.href = url;
				a.textContent = display_Label;
				inner.appendChild(a);
			}
			else
			{
				inner.appendChild(document.createTextNode(display_Label));
			}
			inner.appendChild(document.createTextNode(": "));
		}
		else if(link && key !== "-" && key !== "" && key !== "None")
		{
			const a = document.createElement("a");
			a.href = link;
			a.textContent = display_Label;
			inner.appendChild(a);
			inner.appendChild(document.createTextNode(": "));
		}
		else
		{
			inner.textContent = display_Label + ": ";
		}
		wrapper.appendChild(inner);
		wrapper.addEventListener("mouseenter", function()
		{
			wrapper.classList.toggle("is_Truncated", inner.scrollWidth > inner.clientWidth + 1);
		});
		wrapper.addEventListener("mouseleave", function()
		{
			wrapper.classList.remove("is_Truncated");
		});

		const checkbox = document.createElement("input");
		checkbox.type = "checkbox";
		checkbox.className = checkbox_Class;
		checkbox.value = key;
		map_Target.set(key, checkbox);

		row_Div.appendChild(wrapper);
		row_Div.appendChild(checkbox);

		if(checkbox_Class === "patron_Checkbox" && key !== "-" && key !== "")
		{
			const wt_Label = document.createElement("label");
			wt_Label.className = "patron_Favor_Weight_Wrap";
			wt_Label.title = "Additional weight per available favor for " + display_Label;
			wt_Label.appendChild(document.createTextNode("+"));
			const wt_Input = document.createElement("input");
			wt_Input.type = "number";
			wt_Input.className = "patron_Favor_Weight_Input";
			wt_Input.step = "0.1";
			wt_Input.value = patron_Extra_Favor_Weights.get(key) || 0;
			wt_Input.addEventListener("change", function(ev)
			{
				ev.stopPropagation();
				set_Patron_Extra_Favor_Weight(key, wt_Input.value);
			});
			wt_Label.appendChild(wt_Input);
			const unit_Span = document.createElement("span");
			unit_Span.textContent = "/fav";
			wt_Label.appendChild(unit_Span);
			patron_Weight_Input_Element_Map.set(key, wt_Input);
			row_Div.appendChild(wt_Label);
		}

		if(checkbox_Class === "saga_Checkbox" && key !== "-" && key !== "")
		{
			const prog_Badge = document.createElement("span");
			prog_Badge.className = "saga_Progress_Badge";
			prog_Badge.textContent = "0/0";
			saga_Progress_Element_Map.set(key, prog_Badge);
			row_Div.appendChild(prog_Badge);
		}

		const wt_Stat = document.createElement("span");
		wt_Stat.className = "filter_Group_WT";
		wt_Stat.textContent = "W/T: - (all: -)";
		wt_Map_Target.set(key, wt_Stat);
		row_Div.appendChild(wt_Stat);

		fragment.appendChild(row_Div);
	}
	list_Host.replaceChildren(fragment);
}

function populate_Dynamic_Filter_Sections()
{
	const packs = new Map();
	const sagas = new Map();
	const patrons = new Map();
	const locations = new Map();
	const quest_Tags = new Map();

	if(typeof QUEST_TAG_CATALOG !== "undefined")
	{
		for(let t = 0; t < QUEST_TAG_CATALOG.length; t++)
		{
			quest_Tags.set(QUEST_TAG_CATALOG[t].name, "");
		}
	}

	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		if(row.adventure_Pack && !packs.has(row.adventure_Pack))
		{
			packs.set(row.adventure_Pack, row.adventure_Pack_Link || "");
		}
		if(row.patron && !patrons.has(row.patron))
		{
			patrons.set(row.patron, PATRON_WIKI_LINKS[row.patron] || "");
		}
		if(row.location && !locations.has(row.location))
		{
			locations.set(row.location, row.location_Link || "");
		}
		if(Array.isArray(row.quest_Tags))
		{
			for(let t = 0; t < row.quest_Tags.length; t++)
			{
				const tn = String(row.quest_Tags[t] || "").trim();
				if(tn && !quest_Tags.has(tn)) { quest_Tags.set(tn, ""); }
			}
		}
		if(row.saga_Contribution)
		{
			const s_Names = row.saga_Contribution.split(", ");
			const s_Links = (row.saga_Link || "").split(", ");
			for(let j = 0; j < s_Names.length; j++)
			{
				const s_Name = s_Names[j];
				if(!sagas.has(s_Name))
				{
					sagas.set(s_Name, (s_Names.length === s_Links.length) ? (s_Links[j] || "") : "");
				}
			}
		}
	}

	populate_Single_Dynamic_Filter_Group("adventure_Packs_Selection_Section", "adventure_Pack_Checkbox", adventure_Pack_Name_To_Checkbox_Element_Map, adventure_Pack_WT_Element_Map, packs, "None");
	populate_Single_Dynamic_Filter_Group("sagas_Selection_Section", "saga_Checkbox", saga_Name_To_Checkbox_Element_Map, saga_WT_Element_Map, sagas, "No Saga");
	populate_Single_Dynamic_Filter_Group("patrons_Selection_Section", "patron_Checkbox", patron_Name_To_Checkbox_Element_Map, patron_WT_Element_Map, patrons, "No Patron");
	populate_Single_Dynamic_Filter_Group("locations_Selection_Section", "location_Checkbox", location_Name_To_Checkbox_Element_Map, location_WT_Element_Map, locations, "Unknown");
	populate_Single_Dynamic_Filter_Group("quest_Tags_Selection_Section", "quest_Tag_Checkbox", quest_Tag_Name_To_Checkbox_Element_Map, quest_Tag_WT_Element_Map, quest_Tags, "Untagged");
	if(typeof QUEST_TAG_META_BY_NAME !== "undefined")
	{
		for(const [tag_Name, cb] of quest_Tag_Name_To_Checkbox_Element_Map.entries())
		{
			const meta = QUEST_TAG_META_BY_NAME.get(tag_Name);
			if(meta && cb.parentElement) { cb.parentElement.title = meta.tip; }
		}
	}
}

function update_Filter_Group_Weight_Over_Time_Stats()
{
	const groups = [
		{ wt_Map: adventure_Pack_WT_Element_Map, totals: new Map() },
		{ wt_Map: saga_WT_Element_Map, totals: new Map() },
		{ wt_Map: patron_WT_Element_Map, totals: new Map() },
		{ wt_Map: location_WT_Element_Map, totals: new Map() },
		{ wt_Map: quest_Tag_WT_Element_Map, totals: new Map() }
	];
	const saga_Prog = new Map();
	const add_Stat = (map, key, w, t, is_Visible) => {
		let acc = map.get(key);
		if(!acc)
		{
			acc = { vis_W: 0, vis_T: 0, all_W: 0, all_T: 0, vis_N: 0, all_N: 0 };
			map.set(key, acc);
		}
		acc.all_W += w;
		acc.all_T += t;
		acc.all_N++;
		if(is_Visible)
		{
			acc.vis_W += w;
			acc.vis_T += t;
			acc.vis_N++;
		}
	};

	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		const tr = table_Row_Elements[i];
		const is_Visible = tr ? !tr.classList.contains("is_Filtered") : true;
		const w = Number(row.total_Weight || 0);
		const t = Number(row.total_Time || 0);
		if(row.adventure_Pack) { add_Stat(groups[0].totals, row.adventure_Pack, w, t, is_Visible); }
		if(row.saga_Contribution)
		{
			const s_Names = row.saga_Contribution.split(", ");
			for(let j = 0; j < s_Names.length; j++)
			{
				const s_Key = s_Names[j];
				add_Stat(groups[1].totals, s_Key, w, t, is_Visible);
				if(s_Key !== "-" && s_Key !== "")
				{
					let sp = saga_Prog.get(s_Key);
					if(!sp)
					{
						sp = { done: 0, total: 0, remaining: [] };
						saga_Prog.set(s_Key, sp);
					}
					sp.total++;
					if(row.completed === true)
					{
						sp.done++;
					}
					else if(sp.remaining.length < 15)
					{
						sp.remaining.push(row.adventure_Tier[0] + row.level + " " + row.adventure_Name);
					}
				}
			}
		}
		if(row.patron) { add_Stat(groups[2].totals, row.patron, w, t, is_Visible); }
		if(row.location) { add_Stat(groups[3].totals, row.location, w, t, is_Visible); }
		if(Array.isArray(row.quest_Tags))
		{
			for(let t_Idx = 0; t_Idx < row.quest_Tags.length; t_Idx++)
			{
				add_Stat(groups[4].totals, row.quest_Tags[t_Idx], w, t, is_Visible);
			}
		}
	}

	for(const entry of saga_Progress_Element_Map)
	{
		const key = entry[0];
		const badge = entry[1];
		const sp = saga_Prog.get(key);
		if(!sp)
		{
			badge.textContent = "0/0";
			badge.classList.remove("is_Saga_Complete");
			badge.title = "";
			continue;
		}
		badge.textContent = sp.done + "/" + sp.total;
		badge.classList.toggle("is_Saga_Complete", sp.total > 0 && sp.done === sp.total);
		badge.title = "Completed " + sp.done + " of " + sp.total + " quests"
			+ (sp.remaining.length > 0 ? ("\nRemaining:\n  - " + sp.remaining.join("\n  - ")) : "\nAll quests in saga completed!");
	}

	for(let g = 0; g < groups.length; g++)
	{
		const wt_Map = groups[g].wt_Map;
		const totals = groups[g].totals;
		for(const entry of wt_Map)
		{
			const key = entry[0];
			const span = entry[1];
			const acc = totals.get(key);
			if(!acc)
			{
				span.textContent = "W/T: - (all: -)";
				span.title = "";
				continue;
			}
			const vis_WT = acc.vis_T > 0 ? (acc.vis_W / acc.vis_T).toFixed(2) : "-";
			const all_WT = acc.all_T > 0 ? (acc.all_W / acc.all_T).toFixed(2) : "-";
			span.textContent = "W/T: " + vis_WT + " (all: " + all_WT + ")";
			span.title = "Filtered (" + acc.vis_N + " quests): " + acc.vis_W.toFixed(1) + " wt / " + acc.vis_T.toFixed(1) + "m = " + vis_WT
				+ " | Unfiltered (" + acc.all_N + " quests): " + acc.all_W.toFixed(1) + " wt / " + acc.all_T.toFixed(1) + "m = " + all_WT;
		}
	}
}

function set_Row_Filtered_State(tr, is_Filtered, visible_Index)
{
	if(!tr) { return false; }
	const was_Filtered = tr.classList.contains("is_Filtered");
	if(is_Filtered)
	{
		if(!was_Filtered) { tr.classList.add("is_Filtered"); }
		tr.classList.remove("zebra_Alt");
	}
	else
	{
		if(was_Filtered) { tr.classList.remove("is_Filtered"); }
		if((visible_Index & 1) === 1)
		{
			tr.classList.add("zebra_Alt");
		}
		else
		{
			tr.classList.remove("zebra_Alt");
		}
	}
	return was_Filtered !== is_Filtered;
}

function build_Item_Search_Text(row)
{
	const items = row.available_Items || [];
	if(items.length === 0)
	{
		row._item_Search_Has_Tooltips = true;
		return "";
	}
	const has_TT = typeof ITEM_TOOLTIPS !== "undefined";
	const parts = [];
	for(let i = 0; i < items.length; i++)
	{
		const it = items[i];
		parts.push(it.item_Name || "");
		if(it.item_Type) { parts.push(it.item_Type.replace(/_/g, " ")); }
		if(it.item_Note) { parts.push(it.item_Note); }
		if(has_TT && it.item_Link)
		{
			const tt = ITEM_TOOLTIPS[get_Item_Short_Key(it.item_Link)];
			if(tt)
			{
				if(tt.t) { parts.push(tt.t); }
				if(tt.s) { parts.push(tt.s); }
				if(tt.b) { parts.push(tt.b); }
				if(tt.set) { parts.push(tt.set); }
				if(Array.isArray(tt.e) && tt.e.length > 0)
				{
					parts.push(tt.e.join(" "));
				}
			}
		}
	}
	row._item_Search_Has_Tooltips = has_TT;
	return parts.join(" ").toLowerCase();
}

function format_Duration_Hours_Minutes(total_Minutes)
{
	const mins = Math.max(0, Number(total_Minutes || 0));
	if(mins < 60)
	{
		return mins.toFixed(1) + "m";
	}
	const h = Math.floor(mins / 60);
	const m = Math.round(mins % 60);
	return h + "h " + m + "m";
}

function update_Filtered_Summary_Bar(vis_Count, total_Count, vis_XP, vis_RXP, vis_Favor, vis_SXP, vis_Frags, vis_Weight, vis_Time, vis_Active_Time = null)
{
	if(!filtered_Summary_Bar_Element)
	{
		return;
	}
	const agg_WT = vis_Time > 0 ? (vis_Weight / vis_Time).toFixed(2) : "-";
	const eff_Active_Min = Number.isFinite(Number(vis_Active_Time)) ? Number(vis_Active_Time) : vis_Time;
	const eff_Travel_Min = Math.max(0, vis_Time - eff_Active_Min);
	const pot_Str = typeof format_XP_Potion_Estimate_Text === "function" ? format_XP_Potion_Estimate_Text(eff_Active_Min) : "";
	const time_Tip = "Total Wall Time: " + format_Duration_Hours_Minutes(vis_Time)
		+ " | Active In-Quest/Wilderness (Buffs & XP Pots tick here only): " + format_Duration_Hours_Minutes(eff_Active_Min)
		+ " | Hub Travel/Transit (Paused): " + format_Duration_Hours_Minutes(eff_Travel_Min)
		+ (pot_Str ? (" | Est. XP Pots: " + pot_Str) : "");
	let chain_Pill = "";
	if(active_Chain_Filter_ID && typeof QUEST_CHAIN_BY_ID !== "undefined" && QUEST_CHAIN_BY_ID.has(active_Chain_Filter_ID))
	{
		const ch = QUEST_CHAIN_BY_ID.get(active_Chain_Filter_ID);
		chain_Pill = "<span class = \"fs_Pill fs_Pill_Chain\">Chain: <strong>" + escape_HTML_Attribute(ch.name) + "</strong> <button type = \"button\" class = \"fs_Pill_Clear_Btn\" onclick = \"clear_Chain_Filter()\" title = \"Clear chain filter\">✕</button></span>";
	}
	const guide_Pill = typeof get_Active_Guide_Summary_Pill_HTML === "function" ? get_Active_Guide_Summary_Pill_HTML() : "";
	const set_Pill = (typeof active_Set_Bonus_Filter !== "undefined" && active_Set_Bonus_Filter)
		? ("<span class = \"fs_Pill fs_Pill_Chain\">Set: <strong>" + escape_HTML_Attribute(active_Set_Bonus_Filter) + "</strong> <button type = \"button\" class = \"fs_Pill_Clear_Btn\" onclick = \"clear_Set_Bonus_Filter()\" title = \"Clear Set Bonus filter\">✕</button></span>")
		: "";
	const wl_Pill = (typeof wishlist_Filter_Only_Active !== "undefined" && wishlist_Filter_Only_Active)
		? "<span class = \"fs_Pill fs_Pill_Chain\"><strong>★ Wishlist Only</strong> <button type = \"button\" class = \"fs_Pill_Clear_Btn\" onclick = \"toggle_Wishlist_Only_Filter(false)\" title = \"Clear Wishlist filter\">✕</button></span>"
		: "";
	const lfm_Pill = (typeof live_LFM_Filter_Only_Active !== "undefined" && live_LFM_Filter_Only_Active)
		? "<span class = \"fs_Pill fs_Pill_LFM\"><strong>Open LFMs Only</strong> <button type = \"button\" class = \"fs_Pill_Clear_Btn\" onclick = \"toggle_Live_LFM_Only_Filter(false)\" title = \"Clear Live LFM filter\">✕</button></span>"
		: "";
	const loot_Pill = typeof get_Loot_ML_Slot_Summary_Pill_HTML === "function" ? get_Loot_ML_Slot_Summary_Pill_HTML() : "";
	const hub_Pill = typeof get_Active_Hub_Filter_Pill_HTML === "function" ? get_Active_Hub_Filter_Pill_HTML() : "";
	filtered_Summary_Bar_Element.innerHTML =
		"<span class = \"fs_Pill fs_Pill_Count\">Showing <strong>" + vis_Count + "</strong> / " + total_Count + " Entries</span>"
		+ guide_Pill
		+ chain_Pill
		+ hub_Pill
		+ set_Pill
		+ loot_Pill
		+ wl_Pill
		+ lfm_Pill
		+ "<span class = \"fs_Pill fs_Pill_XP\">Total Exp: <strong>" + Math.round(vis_XP).toLocaleString() + "</strong></span>"
		+ "<span class = \"fs_Pill fs_Pill_RXP\">Total Reaper Exp: <strong>" + Math.round(vis_RXP).toLocaleString() + "</strong></span>"
		+ "<span class = \"fs_Pill fs_Pill_Favor\">Total Favor: <strong>" + Math.round(vis_Favor).toLocaleString() + "</strong></span>"
		+ "<span class = \"fs_Pill fs_Pill_SXP\">Total Sentient Exp: <strong>" + Math.round(vis_SXP).toLocaleString() + "</strong></span>"
		+ "<span class = \"fs_Pill fs_Pill_Frags\">Total Reaper Fragments: <strong>" + vis_Frags.toFixed(2) + "</strong></span>"
		+ "<span class = \"fs_Pill fs_Pill_Time has_Tooltip\" title = \"" + escape_HTML_Attribute(time_Tip) + "\">Total Time: <strong>" + format_Duration_Hours_Minutes(vis_Time) + "</strong>" + (eff_Active_Min > 0 && eff_Travel_Min >= 0.5 ? (" <span class = \"fs_Sub_Active\">(" + format_Duration_Hours_Minutes(eff_Active_Min) + " active)</span>") : "") + "</span>"
		+ "<span class = \"fs_Pill fs_Pill_WT\">Average Weight / Time: <strong>" + agg_WT + "</strong></span>";
	window._last_Filtered_Totals = { count: vis_Count, xp: vis_XP, rxp: vis_RXP, favor: vis_Favor, sxp: vis_SXP, frags: vis_Frags, weight: vis_Weight, time: vis_Time, active_Time: eff_Active_Min };
}

function is_Row_Filtered_By_Completion(row, mode)
{
	if(!mode || mode === "none")
	{
		return false;
	}
	const done = get_Completed_Difficulties_For_Row(row);
	const is_Any_Done = (row.completed === true) || (done.length > 0);
	if(mode === "only_completed")
	{
		return !is_Any_Done;
	}
	if(mode === "any")
	{
		return is_Any_Done;
	}
	const has_Standard_Diffs = row.adventure_Type === "Standard" || row.adventure_Type === "Raid" || row.adventure_Type === "Reaper Unavailable";
	if(!has_Standard_Diffs)
	{
		return is_Any_Done;
	}
	if(mode === "elite_plus")
	{
		if(done.length === 0) { return row.completed === true; }
		return done.includes("Elite") || done.includes("Reaper");
	}
	if(mode === "reaper")
	{
		if(done.length === 0) { return row.completed === true; }
		if(row.adventure_Type === "Reaper Unavailable")
		{
			return done.includes("Elite") || done.includes("Reaper");
		}
		return done.includes("Reaper");
	}
	return false;
}

function filter_Table_Rows(options = null)
{
	const skip_Prox = Boolean(options && options.skip_Proximity_Rebuild);
	let number_Of_Items_Filtered = 0;
	let visible_Count = 0;
	let vis_XP = 0;
	let vis_RXP = 0;
	let vis_Favor = 0;
	let vis_SXP = 0;
	let vis_Frags = 0;
	let vis_Weight = 0;
	let vis_Time = 0;
	let vis_Active_Time = 0;
	let visibility_Changed = false;

	let contains_Phrases_Array = contains_Phrases_Input_Box_Element.value.toLowerCase().split("  ").filter(s => s !== "");
	let does_Not_Contain_Phrases_Array = does_Not_Contain_Phrases_Input_Box_Element.value.toLowerCase().split("  ").filter(s => s !== "");
	const include_Item_Search = Boolean(search_Item_Modifiers_Checkbox_Element && search_Item_Modifiers_Checkbox_Element.checked);
	const tooltips_Ready = typeof ITEM_TOOLTIPS !== "undefined";

	const filter_Completed_Mode = filter_Completed_Mode_Select_Element ? filter_Completed_Mode_Select_Element.value : "none";
	const max_CD_Sel = document.getElementById("filter_Max_Combat_Difficulty_Select");
	const max_Combat_Difficulty = max_CD_Sel ? Number(max_CD_Sel.value || 5) : 5;
	const skip_Life_Cb = document.getElementById("filter_Skip_This_Life_Checkbox");
	const hide_Skip_This_Life = skip_Life_Cb ? Boolean(skip_Life_Cb.checked) : true;
	let total_Skipped_This_Life = 0;
	const min_Level = Number(level_Lower_Limit_Input_Box_Element.value);
	const max_Level = Number(level_Upper_Limit_Input_Box_Element.value);
	const min_Total_XP = Number(total_Experience_Lower_Limit_Input_Box_Element.value);
	const max_Total_XP = Number(total_Experience_Upper_Limit_Input_Box_Element.value);
	const min_Time = Number(time_Lower_Limit_Input_Box_Element.value);
	const max_Time = Number(time_Upper_Limit_Input_Box_Element.value);
	const min_Avail_Favor = Number(available_Favor_Lower_Limit_Input_Box_Element.value);
	const max_Avail_Favor = Number(available_Favor_Upper_Limit_Input_Box_Element.value);
	const min_Total_Favor = Number(total_Favor_Lower_Limit_Input_Box_Element.value);
	const max_Total_Favor = Number(total_Favor_Upper_Limit_Input_Box_Element.value);
	const min_Weight_Over_Time = Number(weight_Over_Time_Lower_Limit_Input_Box_Element.value);

	const active_Chain_Obj = (active_Chain_Filter_ID && typeof QUEST_CHAIN_BY_ID !== "undefined") ? QUEST_CHAIN_BY_ID.get(active_Chain_Filter_ID) : null;
	const active_Chain_Set = active_Chain_Obj ? new Set(active_Chain_Obj.prereqs.concat(active_Chain_Obj.targets)) : null;

	// Hoist all checkbox exclusions & active modal filters ONCE outside the 968-row loop!
	const _build_Checked_Set = (cb_Map) =>
	{
		if(!cb_Map || cb_Map.size === 0) { return null; }
		let s = null;
		for(const [k, cb] of cb_Map.entries())
		{
			if(cb && cb.checked === true)
			{
				if(!s) { s = new Set(); }
				s.add(k);
			}
		}
		return s;
	};
	const excl_Tier_Set      = _build_Checked_Set(adventure_Tier_Name_To_Checkbox_Element_Map);
	const excl_Avail_Set     = _build_Checked_Set(available_Adventure_Tiers_Name_To_Checkbox_Element_Map);
	const excl_Type_Set      = _build_Checked_Set(adventure_Type_Name_To_Checkbox_Element_Map);
	const excl_Pack_Set      = _build_Checked_Set(adventure_Pack_Name_To_Checkbox_Element_Map);
	const excl_Patron_Set    = _build_Checked_Set(patron_Name_To_Checkbox_Element_Map);
	const excl_Location_Set  = _build_Checked_Set(location_Name_To_Checkbox_Element_Map);
	const excl_Tag_Set       = _build_Checked_Set(quest_Tag_Name_To_Checkbox_Element_Map);
	const excl_Saga_Set      = _build_Checked_Set(saga_Name_To_Checkbox_Element_Map);
	const has_HC_Filter      = (typeof is_Row_Filtered_By_Hardcore_Lockout === "function");
	const has_Guide_Filter   = (typeof is_Row_Filtered_By_Active_Guide === "function");
	const has_Set_Filter     = (typeof active_Set_Bonus_Filter !== "undefined" && Boolean(active_Set_Bonus_Filter) && typeof is_Row_Filtered_By_Set_Bonus === "function");
	const loot_ML_Slot_Cfg   = (typeof get_Active_Loot_ML_Slot_Filter === "function") ? get_Active_Loot_ML_Slot_Filter() : null;
	const has_ML_Slot_Filter = Boolean(loot_ML_Slot_Cfg && loot_ML_Slot_Cfg.active && typeof is_Row_Filtered_By_Item_ML_Or_Slot === "function");
	const has_Hub_Filter     = (typeof is_Row_Filtered_By_Hub_Filter === "function");
	const wl_Row_Set         = (typeof wishlist_Filter_Only_Active !== "undefined" && wishlist_Filter_Only_Active && typeof get_Wishlist_Row_ID_Set === "function") ? get_Wishlist_Row_ID_Set() : null;
	const has_LFM_Filter     = (typeof live_LFM_Filter_Only_Active !== "undefined" && live_LFM_Filter_Only_Active && typeof is_Row_Filtered_By_Live_LFM === "function");

	const row_Count = table_Row_Elements.length;
	adventure_Entry_Loop: for(let i = 0; i < row_Count; i++)
	{
		const row = table_Body_Array[i];
		const tr = table_Row_Elements[i];
		if(row.skip_This_Life === true) { total_Skipped_This_Life++; }
		if(tr) { tr.classList.toggle("is_Skipped_This_Life", row.skip_This_Life === true); }

		if(hide_Skip_This_Life && row.skip_This_Life === true)
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(max_Combat_Difficulty < 5 && typeof get_Effective_Combat_Difficulty === "function" && get_Effective_Combat_Difficulty(row).rating > max_Combat_Difficulty)
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(has_HC_Filter && is_Row_Filtered_By_Hardcore_Lockout(row))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}

		if(active_Chain_Set && !active_Chain_Set.has(row.adventure_Name))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(active_Gear_Planner_Quest_Filter_Set && !active_Gear_Planner_Quest_Filter_Set.has(row.adventure_Name))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(has_Guide_Filter && is_Row_Filtered_By_Active_Guide(row))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(has_Set_Filter && is_Row_Filtered_By_Set_Bonus(row))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(has_ML_Slot_Filter && is_Row_Filtered_By_Item_ML_Or_Slot(row, loot_ML_Slot_Cfg))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(has_Hub_Filter && is_Row_Filtered_By_Hub_Filter(row))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(wl_Row_Set && !wl_Row_Set.has(get_Row_ID(row)))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(has_LFM_Filter && is_Row_Filtered_By_Live_LFM(row))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(filter_Completed_Mode !== "none" && is_Row_Filtered_By_Completion(row, filter_Completed_Mode))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(excl_Tier_Set && excl_Tier_Set.has(row.adventure_Tier))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(excl_Avail_Set && excl_Avail_Set.has(row.available_Adventure_Tiers))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(excl_Type_Set && excl_Type_Set.has(row.adventure_Type))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(excl_Pack_Set && excl_Pack_Set.has(row.adventure_Pack))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(excl_Patron_Set && excl_Patron_Set.has(row.patron))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(excl_Location_Set && excl_Location_Set.has(row.location))
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}
		if(excl_Tag_Set && Array.isArray(row.quest_Tags) && row.quest_Tags.length > 0)
		{
			for(let t_Idx = 0; t_Idx < row.quest_Tags.length; t_Idx++)
			{
				if(excl_Tag_Set.has(row.quest_Tags[t_Idx]))
				{
					if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
					number_Of_Items_Filtered++;
					continue adventure_Entry_Loop;
				}
			}
		}

		if(excl_Saga_Set && row.saga_Contribution)
		{
			const saga_Contribution_Titles = row._saga_Titles || (row._saga_Titles = row.saga_Contribution.split(", "));
			for(let j = 0; j < saga_Contribution_Titles.length; j++)
			{
				if(excl_Saga_Set.has(saga_Contribution_Titles[j]))
				{
					if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
					number_Of_Items_Filtered++;
					continue adventure_Entry_Loop;
				}
			}
		}

		if
		(
			Number(row.level) < min_Level || Number(row.level) > max_Level
			|| Number(row.total_Experience) < min_Total_XP || Number(row.total_Experience) > max_Total_XP
			|| Number(row.total_Time) < min_Time || Number(row.total_Time) > max_Time
			|| Number(row.available_Favor) < min_Avail_Favor || Number(row.available_Favor) > max_Avail_Favor
			|| Number(row.total_Favor) < min_Total_Favor || Number(row.total_Favor) > max_Total_Favor
			|| row.total_Weight_Over_Time < min_Weight_Over_Time
		)
		{
			if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
			number_Of_Items_Filtered++;
			continue adventure_Entry_Loop;
		}

		if(contains_Phrases_Array.length > 0 || does_Not_Contain_Phrases_Array.length > 0)
		{
			let search_Text = row._search_Text || (row._search_Text = build_Search_Text(row));
			if(include_Item_Search)
			{
				if(row._item_Search_Text === undefined || (tooltips_Ready && !row._item_Search_Has_Tooltips))
				{
					row._item_Search_Text = build_Item_Search_Text(row);
				}
				if(row._item_Search_Text)
				{
					search_Text = search_Text + "\n" + row._item_Search_Text;
				}
			}
			for(let j = 0; j < contains_Phrases_Array.length; j++)
			{
				if(search_Text.includes(contains_Phrases_Array[j]) === false)
				{
					if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
					number_Of_Items_Filtered++;
					continue adventure_Entry_Loop;
				}
			}
			for(let j = 0; j < does_Not_Contain_Phrases_Array.length; j++)
			{
				if(search_Text.includes(does_Not_Contain_Phrases_Array[j]) === true)
				{
					if(set_Row_Filtered_State(tr, true, 0)) { visibility_Changed = true; }
					number_Of_Items_Filtered++;
					continue adventure_Entry_Loop;
				}
			}
		}
		if(set_Row_Filtered_State(tr, false, visible_Count)) { visibility_Changed = true; }
		if(tr && typeof sync_Row_Monster_Kills_Width_If_Stale === "function")
		{
			sync_Row_Monster_Kills_Width_If_Stale(tr);
		}
		visible_Count++;
		vis_XP += Number(row.total_Experience || 0);
		vis_RXP += Number(row.reaper_Experience || 0);
		vis_Favor += Number(row.available_Favor || 0);
		vis_SXP += Number(row.average_Sentient_Experience || 0);
		vis_Frags += Number(row.average_Reaper_Fragments || 0);
		vis_Weight += Number(row.total_Weight || 0);
		vis_Time += Number(row.total_Time || 0);
		vis_Active_Time += Number((row.base_Time && row.base_Time[active_Timing_Profile_Name]) || 0);
	}

	number_Of_Items_Sorted_Element.textContent = number_Of_Items_Filtered + " Items Filtered";
	const force_Prox = Boolean(options && options.force_Proximity_Rebuild);
	if(!skip_Prox && (visibility_Changed || force_Prox || !window._hub_Proximity_Initialized) && typeof rebuild_Hub_Proximity_Cache === "function")
	{
		window._hub_Proximity_Initialized = true;
		rebuild_Hub_Proximity_Cache();
		vis_Weight = 0;
		vis_Time = 0;
		vis_Active_Time = 0;
		for(let i = 0; i < row_Count; i++)
		{
			if(table_Row_Elements[i] && !table_Row_Elements[i].classList.contains("is_Filtered"))
			{
				vis_Weight += Number(table_Body_Array[i].total_Weight || 0);
				vis_Time += Number(table_Body_Array[i].total_Time || 0);
				vis_Active_Time += Number((table_Body_Array[i].base_Time && table_Body_Array[i].base_Time[active_Timing_Profile_Name]) || 0);
			}
		}
	}
	const skip_Hint = document.getElementById("skip_This_Life_Count_Hint");
	if(skip_Hint) { skip_Hint.textContent = "(" + total_Skipped_This_Life + " skipped)"; }
	const skip_Clr_Btn = document.getElementById("clear_All_Skip_This_Life_Btn");
	if(skip_Clr_Btn) { skip_Clr_Btn.style.display = total_Skipped_This_Life > 0 ? "inline-block" : "none"; }
	if(typeof hydrate_Top_Visible_Rows === "function") { hydrate_Top_Visible_Rows(45); }

	update_Filtered_Summary_Bar(visible_Count, row_Count, vis_XP, vis_RXP, vis_Favor, vis_SXP, vis_Frags, vis_Weight, vis_Time, vis_Active_Time);
	const cur_Phrase_Q = (include_Item_Search && contains_Phrases_Input_Box_Element) ? String(contains_Phrases_Input_Box_Element.value || "").trim().toLowerCase() : "";
	if(typeof window._last_Item_Highlight_Query === "undefined") { window._last_Item_Highlight_Query = ""; }
	if(cur_Phrase_Q !== window._last_Item_Highlight_Query && typeof refresh_Available_Items_For_Row_Indices === "function")
	{
		window._last_Item_Highlight_Query = cur_Phrase_Q;
		const vis_Idxs = [];
		for(let i = 0; i < row_Count; i++)
		{
			if(table_Row_Elements[i] && !table_Row_Elements[i].classList.contains("is_Filtered"))
			{
				vis_Idxs.push(i);
			}
		}
		refresh_Available_Items_For_Row_Indices(vis_Idxs);
	}
	const filters_Sec = document.getElementById("filters_Section");
	if(filters_Sec && filters_Sec.classList.contains("expanded_Element"))
	{
		filter_Group_Stats_Dirty = false;
		update_Filter_Group_Weight_Over_Time_Stats();
	}
	else
	{
		filter_Group_Stats_Dirty = true;
	}
	if(typeof render_Goals_And_Favor_Panel === "function")
	{
		const g_Sec = document.getElementById("goals_And_Favor_Section");
		if(g_Sec && g_Sec.classList.contains("expanded_Element"))
		{
			render_Goals_And_Favor_Panel();
		}
	}
	if(typeof sync_View_Mode_Quick_Bar === "function")
	{
		sync_View_Mode_Quick_Bar();
	}
}

function reset_Filters()
{
	level_Lower_Limit_Input_Box_Element.value = level_Lower_Limit_Input_Box_Element.getAttribute("value");
	level_Upper_Limit_Input_Box_Element.value = level_Upper_Limit_Input_Box_Element.getAttribute("value");
	total_Experience_Lower_Limit_Input_Box_Element.value = total_Experience_Lower_Limit_Input_Box_Element.getAttribute("value");
	total_Experience_Upper_Limit_Input_Box_Element.value = total_Experience_Upper_Limit_Input_Box_Element.getAttribute("value");
	time_Lower_Limit_Input_Box_Element.value = time_Lower_Limit_Input_Box_Element.getAttribute("value");
	time_Upper_Limit_Input_Box_Element.value = time_Upper_Limit_Input_Box_Element.getAttribute("value");
	available_Favor_Lower_Limit_Input_Box_Element.value = available_Favor_Lower_Limit_Input_Box_Element.getAttribute("value");
	available_Favor_Upper_Limit_Input_Box_Element.value = available_Favor_Upper_Limit_Input_Box_Element.getAttribute("value");
	total_Favor_Lower_Limit_Input_Box_Element.value = total_Favor_Lower_Limit_Input_Box_Element.getAttribute("value");
	total_Favor_Upper_Limit_Input_Box_Element.value = total_Favor_Upper_Limit_Input_Box_Element.getAttribute("value");
	experience_Weight_Input_Box_Element.value = experience_Weight_Input_Box_Element.getAttribute("value");
	const xwm_Sel = document.getElementById("xp_Weight_Mode_Select");
	if(xwm_Sel) { xwm_Sel.value = "flat"; }
	const xwpl_Inp = document.getElementById("xp_Weight_Per_Level_Input");
	if(xwpl_Inp) { xwpl_Inp.value = "25"; }
	const xbw_Inp = document.getElementById("xp_Bracket_Window_Input");
	if(xbw_Inp) { xbw_Inp.value = "1"; }
	const xbmw_Inp = document.getElementById("xp_Bracket_Median_Weight_Input");
	if(xbmw_Inp) { xbmw_Inp.value = "1"; }
	if(typeof update_XP_Weight_Mode_Control_Visibility === "function") { update_XP_Weight_Mode_Control_Visibility(); }
	reaper_Experience_Weight_Input_Box_Element.value = reaper_Experience_Weight_Input_Box_Element.getAttribute("value");
	favor_Weight_Input_Box_Element.value = favor_Weight_Input_Box_Element.getAttribute("value");
	collectable_Weight_Input_Box_Element.value = collectable_Weight_Input_Box_Element.getAttribute("value");
	sentient_Experience_Weight_Input_Box_Element.value = sentient_Experience_Weight_Input_Box_Element.getAttribute("value");
	reaper_Fragment_Weight_Input_Box_Element.value = reaper_Fragment_Weight_Input_Box_Element.getAttribute("value");
	custom_Weight_Multiplier_Input_Box_Element.value = custom_Weight_Multiplier_Input_Box_Element.getAttribute("value");
	if(cluster_Density_Weight_Input_Box_Element) { cluster_Density_Weight_Input_Box_Element.value = cluster_Density_Weight_Input_Box_Element.getAttribute("value"); }
	weight_Over_Time_Lower_Limit_Input_Box_Element.value = weight_Over_Time_Lower_Limit_Input_Box_Element.getAttribute("value");
	if(filter_Completed_Mode_Select_Element) { filter_Completed_Mode_Select_Element.value = "none"; }
	const max_CD_El = document.getElementById("filter_Max_Combat_Difficulty_Select");
	if(max_CD_El) { max_CD_El.value = "5"; }
	active_Chain_Filter_ID = "";
	active_Gear_Planner_Quest_Filter_Set = null;
	if(typeof guide_Filter_Only_Active !== "undefined")
	{
		guide_Filter_Only_Active = false;
		guide_Hide_Completed_Steps = false;
		guide_Filter_Step_Min = "";
		guide_Filter_Step_Max = "";
		if(typeof render_Guide_Filter_Controls === "function") { render_Guide_Filter_Controls(); }
	}
	if(typeof active_Set_Bonus_Filter !== "undefined")
	{
		active_Set_Bonus_Filter = "";
		const sb_Sel = document.getElementById("set_Bonus_Filter_Select");
		if(sb_Sel) { sb_Sel.value = ""; }
	}
	if(typeof wishlist_Filter_Only_Active !== "undefined")
	{
		wishlist_Filter_Only_Active = false;
		const wl_Cb = document.getElementById("wishlist_Filter_Only_Checkbox");
		if(wl_Cb) { wl_Cb.checked = false; }
	}
	if(typeof live_LFM_Filter_Only_Active !== "undefined")
	{
		live_LFM_Filter_Only_Active = false;
		const lfm_Cb = document.getElementById("live_LFM_Filter_Only_Checkbox");
		if(lfm_Cb) { lfm_Cb.checked = false; }
	}
	const ml_Min_El = document.getElementById("loot_ML_Min_Input");
	if(ml_Min_El) { ml_Min_El.value = ""; }
	const ml_Max_El = document.getElementById("loot_ML_Max_Input");
	if(ml_Max_El) { ml_Max_El.value = ""; }
	const slot_El = document.getElementById("loot_Slot_Filter_Select");
	if(slot_El) { slot_El.value = ""; }
	if(typeof active_Hub_Filter !== "undefined") { active_Hub_Filter = ""; }
	if(typeof active_Hardcore_Lockout_Rule !== "undefined") { active_Hardcore_Lockout_Rule = null; }

	const maps = [
		adventure_Tier_Name_To_Checkbox_Element_Map,
		available_Adventure_Tiers_Name_To_Checkbox_Element_Map,
		adventure_Type_Name_To_Checkbox_Element_Map,
		adventure_Pack_Name_To_Checkbox_Element_Map,
		saga_Name_To_Checkbox_Element_Map,
		patron_Name_To_Checkbox_Element_Map,
		location_Name_To_Checkbox_Element_Map,
		quest_Tag_Name_To_Checkbox_Element_Map
	];
	for(let m = 0; m < maps.length; m++)
	{
		for(const entry of maps[m])
		{
			entry[1].checked = Boolean(entry[1].defaultChecked);
		}
	}

	patron_Extra_Favor_Weights.clear();
	sync_Patron_Weight_Inputs();

	contains_Phrases_Input_Box_Element.value = contains_Phrases_Input_Box_Element.getAttribute("value");
	does_Not_Contain_Phrases_Input_Box_Element.value = does_Not_Contain_Phrases_Input_Box_Element.getAttribute("value");
	update_Table_Columns("total_Weight, total_Weight_Over_Time");
}

let table_Col_Visibility_Style_El = null;
function sync_Table_Column_Visibility_CSS()
{
	if(!table_Col_Visibility_Style_El)
	{
		table_Col_Visibility_Style_El = document.getElementById("table_Col_Visibility_Style");
		if(!table_Col_Visibility_Style_El)
		{
			table_Col_Visibility_Style_El = document.createElement("style");
			table_Col_Visibility_Style_El.id = "table_Col_Visibility_Style";
			document.head.appendChild(table_Col_Visibility_Style_El);
		}
	}
	const rules = [];
	for(let c = 0; c < column_Properties.length; c++)
	{
		if(column_Properties[c].visible === false)
		{
			const nth = c + 1;
			rules.push("#table_Col_Group col:nth-child(" + nth + "), #table_Header_Row th:nth-child(" + nth + "), #table_Body td:nth-child(" + nth + ") { display: none !important; }");
		}
	}
	table_Col_Visibility_Style_El.textContent = rules.join("\n");
	if(typeof recalculate_Table_Width === "function") { recalculate_Table_Width(); }
}

function get_Current_Column_Index_By_Orig(orig_Idx)
{
	for(let i = 0; i < column_Properties.length; i++)
	{
		if(column_Properties[i].orig_Index === orig_Idx) { return i; }
	}
	return (orig_Idx >= 0 && orig_Idx < column_Properties.length) ? orig_Idx : -1;
}

function set_Column_Visibility(orig_Column_Index, new_Visibility)
{
	const column_Index = get_Current_Column_Index_By_Orig(orig_Column_Index);
	if(column_Index < 0 || !column_Properties[column_Index]) { return; }
	if(column_Properties[column_Index].visible !== new_Visibility)
	{
		column_Properties[column_Index].visible = new_Visibility;
		if(new_Visibility === true && typeof hydrate_Lazy_Column_Cells === "function")
		{
			hydrate_Lazy_Column_Cells(column_Index);
		}
		if(typeof record_Full_Mode_Column_Visibility_Change === "function")
		{
			record_Full_Mode_Column_Visibility_Change(orig_Column_Index, new_Visibility);
		}
		sync_Table_Column_Visibility_CSS();
		if(get_Table_Element() && get_Table_Element().dataset.columnsLocked === "1")
		{
			recalculate_Table_Width();
		}
	}
}
