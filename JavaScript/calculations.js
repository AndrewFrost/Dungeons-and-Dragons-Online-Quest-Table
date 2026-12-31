/* Centralized XP, Reaper, Favor, Sentient Exp, Weight, Time, and Timing Profile calculations */
const MAX_CHARACTER_LEVEL = 36;

function get_Default_Experience_Modifiers(row)
{
	if(row.adventure_Type === "Non-Adventure" || row.adventure_Type === "Adventure Area" || row.adventure_Type === "Seasonal / Event")
	{
		return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
	}
	const tome = row.adventure_Tier === "Heroic" ? 0.5 : (row.adventure_Tier === "Epic" ? 0.25 : 0);
	if(row.adventure_Type === "Challenge")
	{
		return [0, 0, tome, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
	}
	const daily = row.adventure_Tier === "Heroic" ? 0.25 : 0.4;
	if(row.adventure_Type === "Solo Quest")
	{
		return [0, 0.2, tome, daily, 0.1, 0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
	}
	const is_Non_Reaper = row.adventure_Type === "Reaper Unavailable"
		|| row.adventure_Name === "Haverdasher"
		|| row.adventure_Name === "Return to Delera's Tomb"
		|| row.adventure_Name === "The Gate Chamber";
	if(is_Non_Reaper)
	{
		return [1, 0.45, tome, daily, 0.1, 0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
	}
	// Standard and Raid (Reaper eligible)
	return [1.5, 0.45, tome, daily, 0.1, 0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
}

function get_Highest_Non_Reaper_Difficulty(row)
{
	if(!row) { return "Elite"; }
	if(row.adventure_Type === "Solo Quest") { return "Solo"; }
	if(is_Challenge_Like_Row(row)) { return "Challenge"; }
	if(row.adventure_Type === "Non-Adventure" || row.adventure_Type === "Adventure Area") { return "Non-Adventure"; }
	if(row.adventure_Type === "Seasonal / Event") { return "Solo"; }
	return "Elite";
}

// Fallback non-reaper-crunchable Quivers (used only when an item is not in DAT_ITEM_META;
// Named Runearms ARE crunchable at 0.75 frags/hit per client_gamelogic.dat 0x70038220, while Quivers/Random-TT/ML<=2 are 0!)
const FALLBACK_NON_REAPER_QUIVERS = new Set(["Item:Dynamistic_Quiver","Item:Epic_Dynamistic_Quiver","Item:Epic_Purifying_Quiver","Item:Epic_Quiver_of_Alacrity","Item:Purifying_Quiver","Item:Quiver_of_Alacrity","Item:Quiver_of_Poison_(level_12)","Item:Quiver_of_Poison_(level_13)","Item:Quiver_of_Poison_(level_14)","Item:Quiver_of_Poison_(level_23)","Item:Quiver_of_Poison_(level_24)","Item:Quiver_of_Poison_(level_25)","Item:Quivering_Quiver"]);

const DAT_DIFF_TO_INDEX = { "Casual": 0, "Normal": 1, "Hard": 2, "Elite": 3, "Reaper": 4 };

function get_Dat_Diff_Index(diff)
{
	return (DAT_DIFF_TO_INDEX[diff] !== undefined) ? DAT_DIFF_TO_INDEX[diff] : 3;
}

function get_Dat_Item_Meta(item_Or_Key)
{
	if(typeof DAT_ITEM_META === "undefined" || !item_Or_Key) { return null; }
	const key = typeof item_Or_Key === "string"
		? item_Or_Key
		: (item_Or_Key.item_Link ? get_Item_Short_Key(item_Or_Key.item_Link) : "");
	return key ? (DAT_ITEM_META[key] || null) : null;
}

function get_Dat_Chest_Record(row, chest_Name)
{
	if(typeof DAT_CHEST_RATES === "undefined" || !row || !chest_Name) { return null; }
	return DAT_CHEST_RATES[get_Row_ID(row) + "|" + chest_Name] || null;
}

// Centralized level accessors (supports Level Override & Personal-vs-Group toggle)
// When no live character or explicit Level Override is entered:
//   - General options (teleports, quest givers, trainers, defenses) assume MAX_CHARACTER_LEVEL (36).
//   - Quest-specific calculations (when a quest row is passed) assume base + 2 (capped to 1..MAX_CHARACTER_LEVEL).
function has_Explicit_Level_Or_Character()
{
	if(use_Level_Override_Checkbox_Element && use_Level_Override_Checkbox_Element.checked)
	{
		return true;
	}
	return Boolean(typeof has_Live_Character_Loaded !== "undefined" && has_Live_Character_Loaded);
}

function get_Default_Quest_Assumed_Level(row)
{
	if(!row) { return MAX_CHARACTER_LEVEL; }
	const base_Lvl = Number(row.level || 1);
	if(!Number.isFinite(base_Lvl) || base_Lvl <= 0) { return MAX_CHARACTER_LEVEL; }
	return Math.max(1, Math.min(MAX_CHARACTER_LEVEL, Math.round(base_Lvl + 2)));
}

function get_Effective_Level(row = null)
{
	if(use_Level_Override_Checkbox_Element && use_Level_Override_Checkbox_Element.checked && level_Override_Input_Box_Element)
	{
		return Math.max(1, Number(level_Override_Input_Box_Element.value || 1));
	}
	if(typeof has_Live_Character_Loaded !== "undefined" && has_Live_Character_Loaded)
	{
		return current_Character_Level;
	}
	return row ? get_Default_Quest_Assumed_Level(row) : MAX_CHARACTER_LEVEL;
}

function get_Effective_Group_Level(row = null)
{
	if(use_Level_Override_Checkbox_Element && use_Level_Override_Checkbox_Element.checked && level_Override_Input_Box_Element)
	{
		return Math.max(1, Number(level_Override_Input_Box_Element.value || 1));
	}
	if(typeof has_Live_Character_Loaded !== "undefined" && has_Live_Character_Loaded)
	{
		if(use_Personal_Level_Only_Checkbox_Element && use_Personal_Level_Only_Checkbox_Element.checked)
		{
			return current_Character_Level;
		}
		return highest_Level_Of_Group_Members;
	}
	return row ? get_Default_Quest_Assumed_Level(row) : MAX_CHARACTER_LEVEL;
}

const STANDARD_DIFFICULTY_LADDER = ["Reaper", "Elite", "Hard", "Normal", "Casual"];
const ELITE_MAX_DIFFICULTY_LADDER = ["Elite", "Hard", "Normal", "Casual"];

function get_Difficulty_Rule()
{
	return (difficulty_Rule_Dropdown_Element && difficulty_Rule_Dropdown_Element.value)
		? difficulty_Rule_Dropdown_Element.value
		: "highest_incomplete_reaper";
}

function get_Subsequent_Completion_Rule()
{
	return (subsequent_Completion_Rule_Dropdown_Element && subsequent_Completion_Rule_Dropdown_Element.value)
		? subsequent_Completion_Rule_Dropdown_Element.value
		: "step_down";
}

function is_Legendary_Repeat_Reaper_Enabled()
{
	return legendary_Repeat_Reaper_Checkbox_Element ? legendary_Repeat_Reaper_Checkbox_Element.checked : true;
}

function get_Preferred_Reaper_Level(row)
{
	if(row && Number(row.reaper_Level_Override || 0) >= 1)
	{
		return Math.max(1, Math.min(10, Math.round(Number(row.reaper_Level_Override))));
	}
	if(row && (row.adventure_Tier === "Legendary" || Number(row.level || 0) >= 30))
	{
		return Math.max(1, Math.min(10, Math.round(Number((legendary_Reaper_Level_Input_Box_Element && legendary_Reaper_Level_Input_Box_Element.value) || 1))));
	}
	return Math.max(1, Math.min(10, Math.round(Number((assumed_Reaper_Level_Input_Box_Element && assumed_Reaper_Level_Input_Box_Element.value) || 1))));
}

function is_Challenge_Like_Row(row)
{
	if(!row) { return false; }
	if(row.adventure_Type === "Challenge") { return true; }
	if(row.adventure_Type === "Seasonal / Event" && row.adventure_Name !== "The Court of Strahd" && row.adventure_Name !== "The Snowpeaks")
	{
		return true;
	}
	return false;
}

function get_Challenge_Level_Bounds(row)
{
	if(!row) { return { min: 1, max: 35 }; }
	let parsed_Min = null;
	let parsed_Max = null;
	if(row.notes)
	{
		const m = String(row.notes).match(/levels?\s*(\d+)\s*[-–]\s*(\d+)/i);
		if(m)
		{
			parsed_Min = Number(m[1]);
			parsed_Max = Number(m[2]);
		}
	}
	if(parsed_Min !== null && parsed_Max !== null && parsed_Max >= parsed_Min)
	{
		// For seasonal challenges split into Heroic/Epic representative rows, default Heroic ceiling to 19
		if(row.adventure_Type === "Seasonal / Event" && row.adventure_Tier === "Heroic" && parsed_Max > 19)
		{
			return { min: parsed_Min, max: 19 };
		}
		return { min: parsed_Min, max: parsed_Max };
	}
	if(row.adventure_Name === "Anniversary Party") { return { min: 1, max: row.adventure_Tier === "Heroic" ? 19 : 39 }; }
	if(row.adventure_Name === "Crystal Cove") { return { min: 1, max: row.adventure_Tier === "Heroic" ? 19 : 41 }; }
	if(row.adventure_Type === "Seasonal / Event") { return { min: 7, max: row.adventure_Tier === "Heroic" ? 19 : 41 }; }
	const base_L = Math.max(1, Number(row.level || 1));
	return { min: Math.max(1, base_L - 5), max: base_L };
}

function get_Default_Challenge_Level_Offset()
{
	if(!default_Challenge_Level_Input_Box_Element || default_Challenge_Level_Input_Box_Element.value === "")
	{
		return 5;
	}
	const v = Number(default_Challenge_Level_Input_Box_Element.value);
	return Number.isFinite(v) ? Math.round(v) : 5;
}

function get_Effective_Challenge_Level(row)
{
	const bounds = get_Challenge_Level_Bounds(row);
	const row_Ov = Number((row && row.challenge_Level_Override) || 0);
	if(row_Ov >= 1)
	{
		return Math.max(bounds.min, Math.min(bounds.max, Math.round(row_Ov)));
	}
	const offset = get_Default_Challenge_Level_Offset();
	const target = get_Effective_Level(row) + offset;
	return Math.max(bounds.min, Math.min(bounds.max, Math.round(target)));
}

function is_Challenge_At_Max_Level(row)
{
	if(!row || !is_Challenge_Like_Row(row))
	{
		return true;
	}
	const bounds = get_Challenge_Level_Bounds(row);
	return get_Effective_Challenge_Level(row) >= bounds.max;
}

function is_Challenge_Star_6_Objective(opt)
{
	if(!opt) { return false; }
	if(opt.star_Kind === "max_level") { return true; }
	return typeof opt.title === "string" && opt.title.startsWith("Star 6:");
}

function get_Challenge_Effective_Star_Count(row)
{
	if(!row || row.adventure_Type !== "Challenge")
	{
		return 0;
	}
	const opts = Array.isArray(row.optional_Objectives) ? row.optional_Objectives : [];
	if(opts.length === 0)
	{
		return is_Challenge_At_Max_Level(row) ? 6 : 5;
	}
	const at_Max = is_Challenge_At_Max_Level(row);
	let stars = 0;
	for(let i = 0; i < opts.length; i++)
	{
		if(opts[i].included !== true) { continue; }
		if(is_Challenge_Star_6_Objective(opts[i]) && !at_Max) { continue; }
		stars++;
	}
	return Math.min(Number(row.total_Favor || 6), stars);
}

function can_Quest_Run_Reaper(row)
{
	if(!row) { return false; }
	if(row.adventure_Type === "Challenge" || row.adventure_Type === "Solo Quest" || row.adventure_Type === "Reaper Unavailable" || row.adventure_Type === "Non-Adventure" || row.adventure_Type === "Adventure Area" || row.adventure_Type === "Seasonal / Event")
	{
		return false;
	}
	if(row.adventure_Name === "Haverdasher" || row.adventure_Name === "Return to Delera's Tomb" || row.adventure_Name === "The Gate Chamber")
	{
		return false;
	}
	if(get_Effective_Level(row) >= 30 && row.adventure_Tier !== "Legendary")
	{
		return false;
	}
	if(row.adventure_Tier === "Heroic")
	{
		if(get_Effective_Group_Level(row) - 4 > row.level) { return false; }
	}
	else
	{
		if(get_Effective_Group_Level(row) - 6 > row.level) { return false; }
	}
	return true;
}

function get_Completed_Difficulties_For_Row(row)
{
	if(!row) { return []; }
	if(Array.isArray(row.completed_Difficulties))
	{
		return row.completed_Difficulties;
	}
	return [];
}

function get_Effective_Difficulty(row)
{
	if(!row)
	{
		return "Reaper";
	}
	if(row.adventure_Type === "Solo Quest")
	{
		return "Solo";
	}
	if(is_Challenge_Like_Row(row))
	{
		return "Challenge";
	}
	if(row.adventure_Type === "Non-Adventure" || row.adventure_Type === "Adventure Area")
	{
		return "Non-Adventure";
	}
	if(row.adventure_Type === "Seasonal / Event")
	{
		return "Solo";
	}

	const can_Reaper = can_Quest_Run_Reaper(row);
	const clamp_Diff = (d) => (d === "Reaper" && !can_Reaper) ? "Elite" : d;

	if(row.difficulty_Override && row.difficulty_Override !== "Global")
	{
		return clamp_Diff(row.difficulty_Override);
	}

	const rule = get_Difficulty_Rule();
	if(rule === "always_reaper") { return clamp_Diff("Reaper"); }
	if(rule === "always_elite")  { return "Elite"; }
	if(rule === "always_hard")   { return "Hard"; }
	if(rule === "always_normal") { return "Normal"; }
	if(rule === "always_casual") { return "Casual"; }

	const done = get_Completed_Difficulties_For_Row(row);
	const allow_Reaper = (rule === "highest_incomplete_reaper") && can_Reaper;
	const ladder = allow_Reaper ? STANDARD_DIFFICULTY_LADDER : ELITE_MAX_DIFFICULTY_LADDER;

	if(done.length === 0)
	{
		return ladder[0];
	}

	if(allow_Reaper && row.adventure_Tier === "Legendary" && is_Legendary_Repeat_Reaper_Enabled())
	{
		return "Reaper";
	}

	const sub_Rule = get_Subsequent_Completion_Rule();
	if(sub_Rule === "repeat_reaper") { return allow_Reaper ? "Reaper" : "Elite"; }
	if(sub_Rule === "repeat_elite")  { return "Elite"; }
	if(sub_Rule === "repeat_hard")   { return "Hard"; }
	if(sub_Rule === "repeat_normal") { return "Normal"; }
	if(sub_Rule === "repeat_casual") { return "Casual"; }

	// Default "step_down": pick highest incomplete difficulty in the ladder
	for(let i = 0; i < ladder.length; i++)
	{
		if(!done.includes(ladder[i]))
		{
			return ladder[i];
		}
	}
	// All difficulties in ladder completed -> repeat highest available
	return ladder[0];
}

function get_Effective_Difficulty_Label(row)
{
	const diff = get_Effective_Difficulty(row);
	if(diff === "Reaper")
	{
		return "R" + get_Preferred_Reaper_Level(row);
	}
	if(diff === "Challenge")
	{
		const lvl = get_Effective_Challenge_Level(row);
		if(row && row.adventure_Type === "Challenge")
		{
			return "L" + lvl + "·" + get_Challenge_Effective_Star_Count(row) + "★";
		}
		return "L" + lvl;
	}
	return diff;
}

function get_Effective_Base_Experience(row)
{
	if(!row)
	{
		return 0;
	}
	const elite_XP = Number(row.base_Experience || 0);
	const diff = get_Effective_Difficulty(row);
	if(diff === "Challenge")
	{
		const chal_Lvl = get_Effective_Challenge_Level(row);
		if(row.adventure_Name === "Anniversary Party")
		{
			return 240 * chal_Lvl;
		}
		if(row.adventure_Type === "Seasonal / Event" && row.adventure_Name !== "Crystal Cove")
		{
			// Night Revels exact XP/level formula (Heroic rate for <20, Epic rate = 2.4x for 20+)
			const ref_Lvl = Math.max(1, Number(row.level || 10));
			const per_Lvl = elite_XP / ref_Lvl;
			const row_Is_Epic = row.adventure_Tier === "Epic";
			if(!row_Is_Epic && chal_Lvl >= 20)
			{
				return Math.round(per_Lvl * 2.4 * chal_Lvl);
			}
			if(row_Is_Epic && chal_Lvl < 20)
			{
				return Math.round((per_Lvl / 2.4) * chal_Lvl);
			}
			return Math.round(per_Lvl * chal_Lvl);
		}
		const base_L = Math.max(1, Number(row.level || 1));
		return Math.round(elite_XP * (chal_Lvl / base_L));
	}
	if(diff === "Reaper" || diff === "Elite" || diff === "Solo" || diff === "Non-Adventure")
	{
		return elite_XP;
	}
	if(typeof DIFFICULTY_BASE_XP !== "undefined")
	{
		const tuple = DIFFICULTY_BASE_XP[get_Row_ID(row)];
		if(Array.isArray(tuple) && tuple.length === 3)
		{
			if(diff === "Hard") { return tuple[2]; }
			if(diff === "Normal") { return tuple[1]; }
			if(diff === "Casual") { return tuple[0]; }
		}
	}
	if(diff === "Hard") { return Math.trunc(elite_XP * 0.94); }
	if(diff === "Normal") { return Math.trunc(elite_XP * 0.88); }
	if(diff === "Casual") { return Math.trunc(elite_XP * 0.53); }
	return elite_XP;
}

function scale_Named_Item_Rate_For_Difficulty(base_Rate, diff)
{
	const r = Number(base_Rate || 0);
	if(r <= 0 || r >= 1 || diff === "Reaper" || diff === "Elite" || diff === "Solo" || diff === "Challenge" || diff === "Non-Adventure")
	{
		return r;
	}
	if(diff === "Hard")
	{
		return Math.abs(r - 0.33) < 0.001 ? 0.16 : Number((r * (0.16 / 0.33)).toFixed(4));
	}
	if(diff === "Normal")
	{
		return Math.abs(r - 0.33) < 0.001 ? 0.10 : Number((r * (0.10 / 0.33)).toFixed(4));
	}
	if(diff === "Casual")
	{
		return Math.abs(r - 0.33) < 0.001 ? 0.05 : Number((r * (0.05 / 0.33)).toFixed(4));
	}
	return r;
}

function get_Difficulty_Level_Bump(row)
{
	const diff = get_Effective_Difficulty(row);
	if(diff === "Reaper" || diff === "Elite")
	{
		return 2;
	}
	if(diff === "Hard")
	{
		return 1;
	}
	return 0;
}

function get_Favor_For_Difficulty(total_Favor, diff)
{
	const fav = Number(total_Favor || 0);
	if(typeof diff === "string" && diff.startsWith("Challenge_"))
	{
		const s = Number(diff.slice("Challenge_".length));
		if(Number.isFinite(s) && s >= 0)
		{
			return Math.min(fav, Math.round(s));
		}
	}
	if(diff === "Reaper" || diff === "Elite" || diff === "Solo" || diff === "Challenge" || diff === "Non-Adventure")
	{
		return fav;
	}
	if(diff === "Hard")
	{
		return Math.round((fav * 2) / 3);
	}
	if(diff === "Normal")
	{
		return Math.round(fav / 3);
	}
	if(diff === "Casual")
	{
		return Math.floor(fav / 6);
	}
	return fav;
}

function get_Difficulty_Favor(row)
{
	if(row && row.adventure_Type === "Challenge")
	{
		return get_Challenge_Effective_Star_Count(row);
	}
	return get_Favor_For_Difficulty(row.total_Favor, get_Effective_Difficulty(row));
}

function get_Default_First_Time_Difficulty_Bonus(row)
{
	if(!row || row.adventure_Type === "Seasonal / Event")
	{
		return 0;
	}
	const diff = get_Effective_Difficulty(row);
	if(diff === "Challenge" || diff === "Non-Adventure")
	{
		return 0;
	}
	const done = get_Completed_Difficulties_For_Row(row);
	if(diff === "Solo")
	{
		return done.includes("Solo") ? 0 : 0.2;
	}
	if(diff === "Reaper" || diff === "Elite")
	{
		return (done.includes("Reaper") || done.includes("Elite")) ? 0 : 0.45;
	}
	if(done.includes(diff))
	{
		return 0;
	}
	if(diff === "Hard" || diff === "Normal") { return 0.2; }
	return 0;
}

function is_Quest_Reaper_Eligible(row)
{
	if(!row)
	{
		return false;
	}
	if(get_Effective_Difficulty(row) !== "Reaper")
	{
		return false;
	}
	if(!can_Quest_Run_Reaper(row))
	{
		return false;
	}
	if(row.experience_Modifiers[experience_Modifier_Names_To_Array_Index["Over-level Penalty"]] + row.experience_Modifiers[experience_Modifier_Names_To_Array_Index["Power-leveling Penalty"]] <= -1)
	{
		return false;
	}
	return true;
}

function get_Total_Named_Item_Bonus(row)
{
	const vip = Number((vip_Drop_Bonus_Input_Box_Element && vip_Drop_Bonus_Input_Box_Element.value) || 0) / 100;
	const elixir = Number((elixir_Drop_Bonus_Input_Box_Element && elixir_Drop_Bonus_Input_Box_Element.value) || 0) / 100;
	const djinn = Number((djinn_Drop_Bonus_Input_Box_Element && djinn_Drop_Bonus_Input_Box_Element.value) || 0) / 100;
	const manual = Number((named_Item_Chance_Increase_Input_Box_Element && named_Item_Chance_Increase_Input_Box_Element.value) || 0);
	let reaper_Bonus = 0;
	if(auto_Reaper_Drop_Bonus_Checkbox_Element && auto_Reaper_Drop_Bonus_Checkbox_Element.checked && is_Quest_Reaper_Eligible(row))
	{
		reaper_Bonus = get_Preferred_Reaper_Level(row) * 0.01;
	}
	return vip + elixir + djinn + manual + reaper_Bonus;
}

// Exact Reaper mutation hit probability from 0x7002DF29 / 0x7002DF2B:
// 1% base + Treasure_ReaperDiceRollBonus (+1% per Reaper skull => R1 = 2%, R4 = 5%, R10 = 11%)
function get_Reaper_Bonus_Drop_Rate(row)
{
	if(!is_Quest_Reaper_Eligible(row))
	{
		return 0;
	}
	return Math.min(1, 0.01 + (0.01 * get_Preferred_Reaper_Level(row)));
}

// Exact expected Reaper Forge Fragments per Reaper bonus hit from client_gamelogic.dat (0x70038220 & 0x70038274):
//   2.00 = working slot-specific Reaper slot (75% * 1 + 25% * 5)
//   0.75 = generic-only slot (Weapons/Orbs/Trinkets/Named Runearms) or 105 modern Helms on broken 0x7002DF2B (75% * 1 + 25% * 0)
//   0.00 = ML <= 2, Quivers, non-Named/Random TT, or no Reaper mutation
function get_Item_Reaper_Fragment_Yield(item, row = null, chest_Name = "")
{
	if(!item) { return 0; }
	const key = item.item_Link ? get_Item_Short_Key(item.item_Link) : "";
	if(row && chest_Name && key)
	{
		const ch_Rec = get_Dat_Chest_Record(row, chest_Name);
		if(ch_Rec && ch_Rec.items && ch_Rec.items[key] && ch_Rec.items[key].rf !== undefined)
		{
			return Number(ch_Rec.items[key].rf);
		}
	}
	const meta = key ? get_Dat_Item_Meta(key) : null;
	if(meta && meta.rf !== undefined)
	{
		return Number(meta.rf);
	}
	if(item.item_Type !== "Named_Equipment") { return 0; }
	if(Number(item.item_Minimum_Level || 0) <= 2) { return 0; }
	if(key && FALLBACK_NON_REAPER_QUIVERS.has(key)) { return 0; }
	return 1.4;
}

function is_Item_Reaper_Fragment_Eligible(item, row = null, chest_Name = "")
{
	return get_Item_Reaper_Fragment_Yield(item, row, chest_Name) > 0;
}

function get_Item_Effective_Custom_Value(item)
{
	if(!item || !item.item_Link)
	{
		return 0;
	}
	const reg = ITEMS_BY_ID.get(get_Item_Short_Key(item.item_Link));
	if(!reg || reg.obtained === true)
	{
		return 0;
	}
	return Number(reg.custom_Value || 0);
}

function recalculate_Row(adventure_Index, skip_DOM_Update = false)
{
	const row = table_Body_Array[adventure_Index];
	if(!row)
	{
		return;
	}
	if(skip_DOM_Update !== true && table_Body_Loaded === true && table_Row_Elements[adventure_Index])
	{
		table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.base_Experience].textContent = get_Effective_Base_Experience(row);
	}
	for(let j = 0; j < row.optional_Objectives.length; j++)
	{
		set_Optional_Objective_Parameter(adventure_Index, j, "experience");
	}
	if(skip_DOM_Update !== true && table_Body_Loaded === true && table_Row_Elements[adventure_Index] && row.adventure_Type === "Challenge" && typeof build_Optional_Objectives_HTML === "function")
	{
		table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.optional_Objectives].innerHTML = build_Optional_Objectives_HTML(row);
	}
	set_Total_Experience(adventure_Index);
	set_Reaper_Experience(adventure_Index);
	set_Available_Favor(adventure_Index);
	set_Sentient_Experience(adventure_Index, skip_DOM_Update);
	set_Total_Weight(adventure_Index);
	set_Total_Time(adventure_Index);
	set_Total_Weight_Over_Time(adventure_Index);
}

let suppress_Modifier_Cascade = false;

function apply_Difficulty_To_Row(adventure_Index, update_First_Time_Mod = true)
{
	const row = table_Body_Array[adventure_Index];
	if(!row)
	{
		return;
	}
	const prev_Suppress = suppress_Modifier_Cascade;
	suppress_Modifier_Cascade = true;
	const d_Idx = experience_Modifier_Names_To_Array_Index["Delving Bonus"];
	const t_Idx = experience_Modifier_Names_To_Array_Index["Tome of Learning"];
	const f_Idx = experience_Modifier_Names_To_Array_Index["First-time Difficulty"];
	const ol_Idx = experience_Modifier_Names_To_Array_Index["Over-level Penalty"];
	const prev_D = row.experience_Modifiers[d_Idx];
	const prev_T = row.experience_Modifiers[t_Idx];
	const prev_F = row.experience_Modifiers[f_Idx];
	const prev_OL = row.experience_Modifiers[ol_Idx];
	set_Delving_Bonus(adventure_Index);
	if(row.adventure_Type === "Challenge")
	{
		set_Tome_Of_Learning_Bonus(adventure_Index);
	}
	if(update_First_Time_Mod)
	{
		set_Experience_Modifier(adventure_Index, f_Idx, get_Default_First_Time_Difficulty_Bonus(row));
	}
	set_Over_Level_Penalty(adventure_Index);
	suppress_Modifier_Cascade = prev_Suppress;
	const mods_Changed = (prev_D !== row.experience_Modifiers[d_Idx]
		|| prev_T !== row.experience_Modifiers[t_Idx]
		|| prev_F !== row.experience_Modifiers[f_Idx]
		|| prev_OL !== row.experience_Modifiers[ol_Idx]);
	if(!suppress_Modifier_Cascade && mods_Changed && table_Body_Loaded === true && typeof refresh_Experience_Modifiers_Cell === "function")
	{
		refresh_Experience_Modifiers_Cell(adventure_Index);
	}
	recalculate_Row(adventure_Index, false);
}

function on_Difficulty_Settings_Changed()
{
	const comp_Col = column_Name_To_Array_Index.completed;
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		apply_Difficulty_To_Row(i, true);
		if(table_Body_Loaded === true && table_Row_Elements[i] && typeof build_Completed_Cell_HTML === "function")
		{
			const comp_Td = table_Row_Elements[i].children[comp_Col];
			if(comp_Td)
			{
				const next_HTML = build_Completed_Cell_HTML(table_Body_Array[i]);
				if(table_Body_Array[i]._last_Comp_HTML !== next_HTML)
				{
					table_Body_Array[i]._last_Comp_HTML = next_HTML;
					comp_Td.innerHTML = next_HTML;
				}
			}
		}
	}
	if(table_Body_Loaded === true)
	{
		filter_Table_Rows();
	}
	mark_State_Dirty();
}

function reset_All_Modifiers_To_Smart_Defaults()
{
	if(!window.confirm("Reset Experience Modifiers on all quests to smart defaults for your current level and difficulty? Your times, completions, notes, and items will be kept."))
	{
		return;
	}
	const prev_Suppress = suppress_Modifier_Cascade;
	suppress_Modifier_Cascade = true;
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		const base = BASE_ROWS_BY_ID.get(get_Row_ID(row));
		const defaults = get_Default_Experience_Modifiers(row);
		// Preserve quest-specific Kills/Traps/Secret Doors/Breakables (indices 6-9) from base table
		if(base && Array.isArray(base.experience_Modifiers))
		{
			for(let qm = 6; qm <= 9; qm++)
			{
				defaults[qm] = Number(base.experience_Modifiers[qm] || 0);
			}
		}
		for(let m = 0; m < defaults.length; m++)
		{
			row.experience_Modifiers[m] = defaults[m];
		}
		set_Delving_Bonus(i);
		set_Tome_Of_Learning_Bonus(i);
		set_Experience_Modifier(i, experience_Modifier_Names_To_Array_Index["First-time Difficulty"], get_Default_First_Time_Difficulty_Bonus(row));
		set_Over_Level_Penalty(i);
		set_Power_Leveling_Penalty(i);
		if(typeof refresh_Experience_Modifiers_Cell === "function") { refresh_Experience_Modifiers_Cell(i); }
		recalculate_Row(i, false);
	}
	suppress_Modifier_Cascade = prev_Suppress;
	filter_Table_Rows();
	mark_State_Dirty();
}

function reset_All_Optionals_To_Defaults()
{
	if(!window.confirm("Reset all Optional Objective checkboxes back to their default inclusions?"))
	{
		return;
	}
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		const base = BASE_ROWS_BY_ID.get(get_Row_ID(row));
		for(let j = 0; j < row.optional_Objectives.length; j++)
		{
			let def_Inc = false;
			if(base)
			{
				const idx = base.optional_Titles.indexOf(row.optional_Objectives[j].title);
				def_Inc = idx !== -1 ? base.optional_Included[idx] : false;
			}
			row.optional_Objectives[j].included = def_Inc;
			const opt_Cell = table_Row_Elements[i] && table_Row_Elements[i].children[column_Name_To_Array_Index.optional_Objectives];
			if(opt_Cell && opt_Cell.children[j])
			{
				opt_Cell.children[j].children[optional_Objective_Property_Name_To_Index.included].checked = def_Inc;
			}
		}
		recalculate_Row(i, false);
	}
	filter_Table_Rows();
	mark_State_Dirty();
}

function does_Optional_Have_Named_Chest(row, opt_Index)
{
	const key = "Optional" + opt_Index;
	const cp = row.chest_Properties || {};
	if(Number(cp[key + "_Named_Item_Chance"] || 0) > 0
		|| Number(cp[key + "_Rare_Item_Upgrade_Chance"] || 0) > 0
		|| Number(cp[key + "_Extra_Item_Chance"] || 0) > 0
		|| Number(cp[key + "_Filigree_Chance"] || 0) > 0
		|| Number(cp[key + "_Creature_Companion_Chance"] || 0) > 0)
	{
		return true;
	}
	const items = row.available_Items || [];
	for(let k = 0; k < items.length; k++)
	{
		if(items[k].item_Type !== "Crafting_Ingredient" && Array.isArray(items[k].drops_From) && items[k].drops_From.includes(key))
		{
			return true;
		}
	}
	return false;
}

function apply_Smart_Optional_Rule()
{
	const threshold_Pct = Math.max(0, Number((smart_Optional_XP_Threshold_Input_Element && smart_Optional_XP_Threshold_Input_Element.value) ?? 15));
	const include_Named_Chests = Boolean(smart_Optional_Named_Chests_Checkbox_Element && smart_Optional_Named_Chests_Checkbox_Element.checked);
	const include_Wilderness = Boolean(smart_Optional_Wilderness_Checkbox_Element && smart_Optional_Wilderness_Checkbox_Element.checked);
	let enabled_Count = 0;
	let total_Checked_Quests = 0;

	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		const opts = row.optional_Objectives || [];
		if(opts.length === 0) { continue; }
		const is_Wild = row.adventure_Type === "Adventure Area";
		if(is_Wild && !include_Wilderness)
		{
			continue;
		}
		if(row.adventure_Type === "Challenge")
		{
			continue;
		}
		let changed = false;
		for(let j = 0; j < opts.length; j++)
		{
			const opt = opts[j];
			let should_Include = false;
			if(is_Wild)
			{
				should_Include = include_Wilderness && (opt.flat_Experience !== undefined && opt.flat_Experience !== null && !/slayer/i.test(opt.title || ""));
			}
			else
			{
				const pct = Number(opt.value || 0) * 100;
				if(pct >= threshold_Pct && threshold_Pct >= 0 && opt.value > 0)
				{
					should_Include = true;
				}
				if(!should_Include && include_Named_Chests && does_Optional_Have_Named_Chest(row, j))
				{
					should_Include = true;
				}
			}
			if(should_Include) { enabled_Count++; }
			if(opt.included !== should_Include)
			{
				opt.included = should_Include;
				changed = true;
				const opt_Cell = table_Row_Elements[i] && table_Row_Elements[i].children[column_Name_To_Array_Index.optional_Objectives];
				if(opt_Cell && opt_Cell.children[j])
				{
					opt_Cell.children[j].children[optional_Objective_Property_Name_To_Index.included].checked = should_Include;
				}
			}
		}
		if(changed)
		{
			total_Checked_Quests++;
			recalculate_Row(i, false);
		}
	}
	filter_Table_Rows();
	mark_State_Dirty();
	if(table_Load_Status_Element)
	{
		table_Load_Status_Element.textContent = "Smart Optional Rule applied (" + enabled_Count + " optionals included across " + total_Checked_Quests + " updated quests)";
	}
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function parse_Snapshot_Timestamp_Ms(snap)
{
	if(!snap) { return NaN; }
	if(typeof snap.ts_Ms === "number" && Number.isFinite(snap.ts_Ms))
	{
		return snap.ts_Ms;
	}
	if(snap.date)
	{
		const iso = snap.date + "T" + (snap.timestamp && snap.timestamp.length >= 4 ? snap.timestamp : "00:00") + ":00";
		const parsed = Date.parse(iso);
		if(Number.isFinite(parsed)) { return parsed; }
	}
	return NaN;
}

let _ransack_Cache_Ref = null;
let _ransack_Cache_Len = -1;
let _ransack_Cache_Top = "";
let _ransack_Cache_Min = -1;
let _ransack_Cache_Map = null;
const _RANSACK_EMPTY = { count: 0, is_Ransacked: false, is_Warning: false, reset_Text: "" };

function get_Quest_Ransack_Info(row)
{
	if(!row || !Array.isArray(recent_Completions) || recent_Completions.length === 0)
	{
		return _RANSACK_EMPTY;
	}
	const now = Date.now();
	const min_Bucket = Math.floor(now / 60000);
	const top_Id = (recent_Completions[0] && recent_Completions[0].id) ? String(recent_Completions[0].id) : "";
	if(_ransack_Cache_Ref !== recent_Completions || _ransack_Cache_Len !== recent_Completions.length || _ransack_Cache_Top !== top_Id || _ransack_Cache_Min !== min_Bucket || !_ransack_Cache_Map)
	{
		const map = new Map();
		for(let i = 0; i < recent_Completions.length; i++)
		{
			const s = recent_Completions[i];
			if(!s || !s.name) { continue; }
			const ts = parse_Snapshot_Timestamp_Ms(s);
			if(Number.isFinite(ts) && (now - ts) <= SEVEN_DAYS_MS && (ts - now) <= 60000)
			{
				const key = (s.tier || "") + "||" + s.name;
				let rec = map.get(key);
				if(!rec) { rec = { count: 0, oldest_Ts: Infinity }; map.set(key, rec); }
				rec.count++;
				if(ts < rec.oldest_Ts) { rec.oldest_Ts = ts; }
			}
		}
		// Pre-format compact result objects once per active quest in 7d window
		const res_Map = new Map();
		for(const [k, rec] of map.entries())
		{
			let reset_Text = "";
			if(rec.count > 0 && Number.isFinite(rec.oldest_Ts))
			{
				const rem_Ms = Math.max(0, (rec.oldest_Ts + SEVEN_DAYS_MS) - now);
				const rem_Hrs = Math.floor(rem_Ms / 3600000);
				const d = Math.floor(rem_Hrs / 24);
				const h = rem_Hrs % 24;
				reset_Text = d > 0 ? (d + "d " + h + "h") : (h + "h");
			}
			res_Map.set(k, {
				count: rec.count,
				is_Ransacked: rec.count >= 7,
				is_Warning: rec.count >= 5 && rec.count < 7,
				reset_Text: reset_Text
			});
		}
		_ransack_Cache_Ref = recent_Completions;
		_ransack_Cache_Len = recent_Completions.length;
		_ransack_Cache_Top = top_Id;
		_ransack_Cache_Min = min_Bucket;
		_ransack_Cache_Map = res_Map;
	}
	return _ransack_Cache_Map.get((row.adventure_Tier || "") + "||" + row.adventure_Name) || _RANSACK_EMPTY;
}

function get_Cumulative_XP_For_Level(target_Level, life_Type)
{
	const lvl = Math.max(1, Math.min(MAX_CHARACTER_LEVEL, Math.round(Number(target_Level || 1))));
	const mult = (Number(life_Type) === 1) ? 1 : (Number(life_Type) === 2 ? 1.5 : 2);
	if(typeof HEROIC_XP_TABLE_1ST_LIFE === "undefined" || typeof EPIC_LEGENDARY_XP_OFFSET_TABLE === "undefined")
	{
		return 0;
	}
	if(lvl <= 20)
	{
		return Math.round(HEROIC_XP_TABLE_1ST_LIFE[lvl - 1] * mult);
	}
	const cap_20 = Math.round(HEROIC_XP_TABLE_1ST_LIFE[19] * mult);
	return cap_20 + EPIC_LEGENDARY_XP_OFFSET_TABLE[lvl - 20];
}

function compute_Favor_Summary()
{
	const earned_By_Quest = new Map(); // questName -> { patron, earned, max_Total }
	const avail_Visible_By_Quest = new Map(); // questName -> { patron, avail }

	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		if(!row || !row.patron || row.patron === "-" || row.patron === "None") { continue; }
		const tot_Fav = Number(row.total_Favor || 0);
		if(tot_Fav <= 0) { continue; }
		const key = row.patron + "||" + row.adventure_Name;

		let earned = 0;
		const done = get_Completed_Difficulties_For_Row(row);
		if(done.length > 0)
		{
			for(let d = 0; d < done.length; d++)
			{
				earned = Math.max(earned, get_Favor_For_Difficulty(tot_Fav, done[d]));
			}
		}
		else if(row.completed === true)
		{
			earned = tot_Fav;
		}
		const prev = earned_By_Quest.get(key);
		if(!prev)
		{
			earned_By_Quest.set(key, { patron: row.patron, earned: earned, max_Total: tot_Fav });
		}
		else
		{
			prev.earned = Math.max(prev.earned, earned);
			prev.max_Total = Math.max(prev.max_Total, tot_Fav);
		}

		const tr = table_Row_Elements[i];
		const is_Vis = tr ? !tr.classList.contains("is_Filtered") : true;
		if(is_Vis)
		{
			const av = Number(row.available_Favor || 0);
			const prev_Av = avail_Visible_By_Quest.get(key);
			if(!prev_Av || av > prev_Av.avail)
			{
				avail_Visible_By_Quest.set(key, { patron: row.patron, avail: av });
			}
		}
	}

	const by_Patron = new Map();
	let total_Earned = 0;
	let total_Max = 0;
	let total_Visible_Avail = 0;

	for(const rec of earned_By_Quest.values())
	{
		total_Earned += rec.earned;
		total_Max += rec.max_Total;
		let p = by_Patron.get(rec.patron);
		if(!p)
		{
			p = { patron: rec.patron, earned: 0, max_Total: 0, visible_Avail: 0 };
			by_Patron.set(rec.patron, p);
		}
		p.earned += rec.earned;
		p.max_Total += rec.max_Total;
	}
	for(const rec of avail_Visible_By_Quest.values())
	{
		total_Visible_Avail += rec.avail;
		let p = by_Patron.get(rec.patron);
		if(!p)
		{
			p = { patron: rec.patron, earned: 0, max_Total: 0, visible_Avail: 0 };
			by_Patron.set(rec.patron, p);
		}
		p.visible_Avail += rec.avail;
	}
	return {
		total_Earned: total_Earned,
		total_Max: total_Max,
		total_Visible_Avail: total_Visible_Avail,
		by_Patron: by_Patron
	};
}

function is_Quest_Name_Completed_Any_Tier(quest_Name)
{
	const tiers = ["Heroic", "Epic", "Legendary"];
	for(let t = 0; t < tiers.length; t++)
	{
		const idx = adventure_Name_To_Table_Index_Map.get(tiers[t] + " " + quest_Name);
		if(idx !== undefined && table_Body_Array[idx])
		{
			const r = table_Body_Array[idx];
			if(r.completed === true || get_Completed_Difficulties_For_Row(r).length > 0)
			{
				return true;
			}
		}
	}
	return false;
}

function get_Chain_Rollup_Stats(chain, preferred_Tier)
{
	if(!chain) { return { xp: 0, time: 0, weight: 0, wt: 0, count: 0 }; }
	const all_Names = chain.prereqs.concat(chain.targets);
	const tier_Order = preferred_Tier === "Legendary"
		? ["Legendary", "Epic", "Heroic"]
		: (preferred_Tier === "Epic" ? ["Epic", "Legendary", "Heroic"] : ["Heroic", "Epic", "Legendary"]);
	let xp = 0, time = 0, weight = 0, count = 0;
	for(let i = 0; i < all_Names.length; i++)
	{
		let row = null;
		for(let t = 0; t < tier_Order.length; t++)
		{
			const idx = adventure_Name_To_Table_Index_Map.get(tier_Order[t] + " " + all_Names[i]);
			if(idx !== undefined && table_Body_Array[idx])
			{
				row = table_Body_Array[idx];
				break;
			}
		}
		if(row)
		{
			xp += Number(row.total_Experience || 0);
			time += Number(row.total_Time || 0);
			weight += Number(row.total_Weight || 0);
			count++;
		}
	}
	return {
		xp: Math.round(xp),
		time: Number(time.toFixed(1)),
		weight: Number(weight.toFixed(2)),
		wt: time > 0 ? Number((weight / time).toFixed(2)) : 0,
		count: count
	};
}

function get_Quest_Chain_Status(row)
{
	if(!row || typeof QUEST_CHAINS_BY_TARGET === "undefined")
	{
		return null;
	}
	const target_Chains = QUEST_CHAINS_BY_TARGET.get(row.adventure_Name);
	if(target_Chains && target_Chains.length > 0)
	{
		const ch = target_Chains[0];
		let done_Count = 0;
		const prereq_States = [];
		for(let i = 0; i < ch.prereqs.length; i++)
		{
			const is_Done = is_Quest_Name_Completed_Any_Tier(ch.prereqs[i]);
			if(is_Done) { done_Count++; }
			prereq_States.push({ name: ch.prereqs[i], done: is_Done });
		}
		return {
			chain: ch,
			is_Target: true,
			walk_Up_Target: Boolean(ch.walk_Up_Target),
			opener_Bypassable: Boolean(ch.opener_Bypassable),
			done_Count: done_Count,
			total_Count: ch.prereqs.length,
			is_Flagged: Boolean(ch.walk_Up_Target) || done_Count >= ch.prereqs.length,
			prereq_States: prereq_States
		};
	}
	const member_Chains = QUEST_CHAINS_BY_MEMBER.get(row.adventure_Name);
	if(member_Chains && member_Chains.length > 0)
	{
		const ch = member_Chains[0];
		const all_Members = ch.prereqs.concat(ch.targets);
		let done_Count = 0;
		const prereq_States = [];
		for(let i = 0; i < all_Members.length; i++)
		{
			const is_Done = is_Quest_Name_Completed_Any_Tier(all_Members[i]);
			if(is_Done) { done_Count++; }
			prereq_States.push({ name: all_Members[i], done: is_Done });
		}
		return {
			chain: ch,
			is_Target: false,
			done_Count: done_Count,
			total_Count: all_Members.length,
			is_Flagged: done_Count >= all_Members.length,
			prereq_States: prereq_States
		};
	}
	return null;
}

function on_Level_Settings_Changed()
{
	// Single fused pass over all rows (eliminates the legacy double-loop cascade across Experience, Sentient, Time, Weight & W/T)
	const prev_Suppress = suppress_Modifier_Cascade;
	suppress_Modifier_Cascade = true;
	const d_Idx = experience_Modifier_Names_To_Array_Index["Delving Bonus"];
	const t_Idx = experience_Modifier_Names_To_Array_Index["Tome of Learning"];
	const ol_Idx = experience_Modifier_Names_To_Array_Index["Over-level Penalty"];
	const pl_Idx = experience_Modifier_Names_To_Array_Index["Power-leveling Penalty"];
	const has_Mod_Refresh = typeof refresh_Experience_Modifiers_Cell === "function";
	const has_Act_Refresh = typeof refresh_Row_Action_Buttons === "function";
	const has_Opt_HTML = typeof build_Optional_Objectives_HTML === "function";
	const base_XP_Col = column_Name_To_Array_Index.base_Experience;
	const opt_Col = column_Name_To_Array_Index.optional_Objectives;

	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		const prev_D = row.experience_Modifiers[d_Idx];
		const prev_T = row.experience_Modifiers[t_Idx];
		const prev_OL = row.experience_Modifiers[ol_Idx];
		const prev_PL = row.experience_Modifiers[pl_Idx];

		set_Delving_Bonus(i);
		set_Tome_Of_Learning_Bonus(i);
		set_Over_Level_Penalty(i);
		set_Power_Leveling_Penalty(i);

		const mods_Changed = (prev_D !== row.experience_Modifiers[d_Idx]
			|| prev_T !== row.experience_Modifiers[t_Idx]
			|| prev_OL !== row.experience_Modifiers[ol_Idx]
			|| prev_PL !== row.experience_Modifiers[pl_Idx]);
		const ol_Or_PL_Changed = (prev_OL !== row.experience_Modifiers[ol_Idx] || prev_PL !== row.experience_Modifiers[pl_Idx]);
		const is_Chal = is_Challenge_Like_Row(row);

		if(table_Body_Loaded === true)
		{
			if(mods_Changed && has_Mod_Refresh) { refresh_Experience_Modifiers_Cell(i); }
			if(is_Chal)
			{
				if(table_Row_Elements[i])
				{
					table_Row_Elements[i].children[base_XP_Col].textContent = get_Effective_Base_Experience(row);
				}
				for(let k = 0; k < row.optional_Objectives.length; k++)
				{
					set_Optional_Objective_Parameter(i, k, "experience");
				}
				if(table_Row_Elements[i] && row.adventure_Type === "Challenge" && has_Opt_HTML)
				{
					table_Row_Elements[i].children[opt_Col].innerHTML = build_Optional_Objectives_HTML(row);
				}
				set_Available_Favor(i);
				if(has_Act_Refresh) { refresh_Row_Action_Buttons(i); }
			}
			else if(ol_Or_PL_Changed)
			{
				for(let k = 0; k < row.optional_Objectives.length; k++)
				{
					set_Optional_Objective_Parameter(i, k, "experience");
				}
			}
		}
		set_Total_Experience(i);
		set_Reaper_Experience(i);
		set_Sentient_Experience(i, false);
		set_Total_Time(i);
		set_Total_Weight(i);
		set_Total_Weight_Over_Time(i);
	}
	suppress_Modifier_Cascade = prev_Suppress;

	filter_Table_Rows();
	if(typeof sync_Travel_Access_Status_Hint === "function")
	{
		sync_Travel_Access_Status_Hint();
	}
	if(typeof render_Hub_Map_Tab === "function")
	{
		const hm_WS = document.getElementById("hub_Map_Workspace");
		if(hm_WS && hm_WS.offsetParent !== null)
		{
			render_Hub_Map_Tab();
		}
	}
}
let experience_Modifier_Names = ["Delving Bonus","First-time Difficulty", "Tome of Learning", "Daily Bonus", "Persistence", "Flawless Victory", "Kills", "Traps", "Secret Doors", "Breakables", "Quest Ransack", "Over-level Penalty", "Power-leveling Penalty", "Reentry", "Late Entry", "Other"];
let experience_Modifier_Names_To_Array_Index = {};
for(let i = 0; i < experience_Modifier_Names.length; i++)
{
	experience_Modifier_Names_To_Array_Index[experience_Modifier_Names[i]] = i;
}

function set_Experience_Modifier(adventure_Index, modifier_Index, new_Value)
{
	const prev_Val = table_Body_Array[adventure_Index].experience_Modifiers[modifier_Index];
	table_Body_Array[adventure_Index].experience_Modifiers[modifier_Index] = new_Value;
	if(table_Body_Loaded !== true || suppress_Modifier_Cascade === true)
	{
		return;
	}
	if(typeof refresh_Experience_Modifiers_Cell === "function")
	{
		refresh_Experience_Modifiers_Cell(adventure_Index);
	}
	else
	{
		const mod_Cell = table_Row_Elements[adventure_Index] && table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.experience_Modifiers];
		if(mod_Cell && mod_Cell.children[modifier_Index] && mod_Cell.children[modifier_Index].children[1])
		{
			mod_Cell.children[modifier_Index].children[1].value = new_Value;
		}
	}
	if(prev_Val === new_Value)
	{
		return;
	}
	if(modifier_Index === experience_Modifier_Names_To_Array_Index["Over-level Penalty"] || modifier_Index === experience_Modifier_Names_To_Array_Index["Power-leveling Penalty"] || modifier_Index === experience_Modifier_Names_To_Array_Index["Reentry"] || modifier_Index === experience_Modifier_Names_To_Array_Index["Late Entry"])	//Experience Modifiers that impact Optional Objective experience
	{
		for(let i = 0; i < table_Body_Array[adventure_Index].optional_Objectives.length; i++)
		{
			set_Optional_Objective_Parameter(adventure_Index, i, 'experience');
		}
	}
	set_Total_Experience(adventure_Index);
	set_Reaper_Experience(adventure_Index);
	set_Total_Weight(adventure_Index);
	set_Total_Weight_Over_Time(adventure_Index);
}

function reset_All_Daily_Bonuses()
{
	const daily_Idx = experience_Modifier_Names_To_Array_Index["Daily Bonus"];
	const ransack_Idx = experience_Modifier_Names_To_Array_Index["Quest Ransack"];
	const prev_Suppress = suppress_Modifier_Cascade;
	suppress_Modifier_Cascade = true;
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const row = table_Body_Array[i];
		const a_Type = row.adventure_Type;
		const prev_D = row.experience_Modifiers[daily_Idx];
		const prev_R = row.experience_Modifiers[ransack_Idx];
		let next_D = prev_D;
		if(a_Type === "Challenge" || a_Type === "Non-Adventure" || a_Type === "Adventure Area" || a_Type === "Seasonal / Event")
		{
			next_D = 0;
		}
		else if(row.adventure_Tier === "Heroic")
		{
			next_D = .25;	//Heroic Daily Bonus is 25%
		}
		else
		{
			next_D = .4;	//Epic and Legendary Daily Bonus is 40%
		}
		row.experience_Modifiers[daily_Idx] = next_D;
		row.experience_Modifiers[ransack_Idx] = 0;
		if(prev_D !== next_D || prev_R !== 0)
		{
			if(typeof refresh_Experience_Modifiers_Cell === "function") { refresh_Experience_Modifiers_Cell(i); }
			set_Total_Experience(i);
			set_Reaper_Experience(i);
			set_Total_Weight(i);
			set_Total_Weight_Over_Time(i);
		}
	}
	suppress_Modifier_Cascade = prev_Suppress;
	filter_Table_Rows();
}

function set_Delving_Bonus(adventure_Index)
{
	const row = table_Body_Array[adventure_Index];
	if(row.completed === true)
	{
		set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Delving Bonus"], 0);
		return;
	}
	const diff = get_Effective_Difficulty(row);
	const is_Heroic = row.adventure_Tier === "Heroic";
	const eff_Group = get_Effective_Group_Level(row);
	switch(diff)
	{
		case "Solo":
		case "Challenge":
		case "Non-Adventure":
		case "Normal":
		case "Casual":
			set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Delving Bonus"], 0);
			break;
		case "Hard":
			if((is_Heroic && eff_Group - 2 > row.level) || (!is_Heroic && eff_Group - 4 > row.level))
			{
				set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Delving Bonus"], .25);
			}
			else
			{
				set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Delving Bonus"], .5);
			}
			break;
		case "Elite":
			if((is_Heroic && eff_Group - 2 > row.level) || (!is_Heroic && eff_Group - 4 > row.level))
			{
				set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Delving Bonus"], .5);
			}
			else
			{
				set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Delving Bonus"], 1);
			}
			break;
		case "Reaper":
			if(is_Heroic)
			{
				if(eff_Group - 4 > row.level)
				{
					set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Delving Bonus"], .5);
				}
				else if(eff_Group - 2 > row.level)
				{
					set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Delving Bonus"], .75);
				}
				else
				{
					set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Delving Bonus"], 1.5);
				}
			}
			else
			{
				if(eff_Group - 6 > row.level)
				{
					set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Delving Bonus"], .5);
				}
				else if(eff_Group - 4 > row.level)
				{
					set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Delving Bonus"], .75);
				}
				else
				{
					set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Delving Bonus"], 1.5);
				}
			}
			break;
	}
}

function set_Tome_Of_Learning_Bonus(adventure_Index)
{
	const row = table_Body_Array[adventure_Index];
	const a_Type = row.adventure_Type;
	if(a_Type === "Non-Adventure" || a_Type === "Adventure Area" || a_Type === "Seasonal / Event")
	{
		set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Tome of Learning"], 0);
		return;
	}
	const eff_Lvl = get_Effective_Level(row);
	if(a_Type === "Challenge")
	{
		const chal_Lvl = get_Effective_Challenge_Level(row);
		if(eff_Lvl >= 30)
		{
			set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Tome of Learning"], 0);
		}
		else if(eff_Lvl < 20 && (row.adventure_Tier === "Heroic" || chal_Lvl < 20))
		{
			set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Tome of Learning"], row.completed === false ? 0.5 : 0.2);
		}
		else
		{
			set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Tome of Learning"], row.completed === false ? 0.25 : 0.1);
		}
		return;
	}
	if(eff_Lvl >= 30 || row.adventure_Tier === "Legendary")
	{
		set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Tome of Learning"], 0);	//No Legendary Tomes of Learning currently available
	}
	else if(row.adventure_Tier === "Heroic" && eff_Lvl < 20)
	{
		set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Tome of Learning"], row.completed === false ? 0.5 : 0.2);	//Greater Heroic Tome of Learning
	}
	else if(row.adventure_Tier === "Epic" || (eff_Lvl >= 20 && eff_Lvl < 30))
	{
		set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Tome of Learning"], row.completed === false ? 0.25 : 0.1);	//Greater Epic Tome of Learning
	}
	else
	{
		set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Tome of Learning"], 0);
	}
}

const over_Level_Penalties = [0, 0, -.1, -.25, -.5, -.75, -.99, -1];
function set_Over_Level_Penalty(adventure_Index)
{
	const row = table_Body_Array[adventure_Index];
	if(row.adventure_Type === "Non-Adventure" || row.adventure_Type === "Adventure Area")
	{
		set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Over-level Penalty"], 0);
		return;
	}
	if(get_Effective_Level(row) >= 30 && row.adventure_Tier !== "Legendary")
	{
		set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Over-level Penalty"], -1);
		return;
	}
	let effective_Adventure_Level = is_Challenge_Like_Row(row)
		? get_Effective_Challenge_Level(row)
		: (row.level + get_Difficulty_Level_Bump(row));
	if(row.adventure_Name === "Devil Assault" && row.adventure_Tier === "Heroic")
	{
		effective_Adventure_Level = 16 + get_Difficulty_Level_Bump(row);
	}
	if(effective_Adventure_Level >= 20)
	{
		set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Over-level Penalty"], 0);
		return;
	}
	else
	{
		set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Over-level Penalty"], over_Level_Penalties[Math.max(0, Math.min(7, get_Effective_Group_Level(row) - effective_Adventure_Level))]);
		return;
	}
}

function set_Power_Leveling_Penalty(adventure_Index)
{
	const row = table_Body_Array[adventure_Index];
	if(get_Effective_Level(row) >= 20)
	{
		set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Power-leveling Penalty"], 0);
	}
	else
	{
		let current_Multiplier = 1;
		for(let i = 3; i < get_Effective_Group_Level(row) - get_Effective_Level(row); i++)
		{
			current_Multiplier = current_Multiplier * .5;
		}
		set_Experience_Modifier(adventure_Index, experience_Modifier_Names_To_Array_Index["Power-leveling Penalty"], current_Multiplier - 1);
	}
}

let optional_Objective_Property_Name_To_Index = {title: 0, value: 1, experience: 2, included: 3};
function set_Optional_Objective_Parameter(adventure_Index, optional_Objective_Index, property_Name, new_Value = 0)
{
	if(property_Name === "title")
	{
		table_Body_Array[adventure_Index].optional_Objectives[optional_Objective_Index].title = new_Value;
		if(table_Body_Loaded === true)
		{
			const opt_Cell = table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.optional_Objectives];
			const target_El = opt_Cell.children[optional_Objective_Index].children[optional_Objective_Property_Name_To_Index[property_Name]];
			target_El.textContent = new_Value;
			target_El.title = new_Value;
		}
	}
	else if(property_Name === "value")
	{
		table_Body_Array[adventure_Index].optional_Objectives[optional_Objective_Index].value = new_Value;
		if(table_Body_Loaded === true)
		{
			const opt_Cell = table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.optional_Objectives];
			const target_El = opt_Cell.children[optional_Objective_Index].children[optional_Objective_Property_Name_To_Index[property_Name]];
			target_El.textContent = format_Percent_Value(Number(new_Value || 0));
		}
		set_Optional_Objective_Parameter(adventure_Index, optional_Objective_Index, 'experience');
	}
	else if(property_Name === "experience")
	{
		const row = table_Body_Array[adventure_Index];
		const opt = row.optional_Objectives[optional_Objective_Index];
		if(row.adventure_Type === "Challenge" && is_Challenge_Star_6_Objective(opt) && !is_Challenge_At_Max_Level(row))
		{
			opt.experience = 0;
		}
		else if(opt.flat_Experience !== undefined && opt.flat_Experience !== null)
		{
			opt.experience = Math.trunc(Number(opt.flat_Experience) * Math.fround(personal_Experience_Multiplier_Input_Box_Element.value));
		}
		else
		{
			const eff_Base_XP = get_Effective_Base_Experience(row);
			opt.experience = 
			Math.trunc
			(
				Math.trunc(
					Math.max(0,
						Math.fround(opt.value)
						*
						(
							eff_Base_XP
							+ Math.trunc(eff_Base_XP * Math.fround(row.experience_Modifiers[experience_Modifier_Names_To_Array_Index["Over-level Penalty"]]))
							+ Math.trunc(eff_Base_XP * Math.fround(row.experience_Modifiers[experience_Modifier_Names_To_Array_Index["Power-leveling Penalty"]]))
							+ Math.trunc(eff_Base_XP * Math.fround(row.experience_Modifiers[experience_Modifier_Names_To_Array_Index["Reentry"]]))
							+ Math.trunc(eff_Base_XP * Math.fround(row.experience_Modifiers[experience_Modifier_Names_To_Array_Index["Late Entry"]]))
							+ Math.trunc(eff_Base_XP * Math.fround(server_Modifier_Input_Box_Element.value))
						)
					)
				)
				* Math.fround(personal_Experience_Multiplier_Input_Box_Element.value)
			);
		}
		if(table_Body_Loaded === true && table_Row_Elements[adventure_Index] && table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.optional_Objectives].children[optional_Objective_Index])
		{
			table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.optional_Objectives].children[optional_Objective_Index].children[optional_Objective_Property_Name_To_Index[property_Name]].textContent = "(" + opt.experience + " Exp)";
		}
	}
	else if(property_Name === "included")
	{
		table_Body_Array[adventure_Index].optional_Objectives[optional_Objective_Index].included = new_Value;
		if(table_Body_Loaded === true)
		{
			const opt_Cell = table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.optional_Objectives];
			const target_El = opt_Cell.children[optional_Objective_Index].children[optional_Objective_Property_Name_To_Index[property_Name]];
			target_El.checked = new_Value;
		}
	}
	if(property_Name === "included")
	{
		set_Sentient_Experience(adventure_Index, !table_Body_Loaded);
		if(table_Body_Array[adventure_Index].adventure_Type === "Challenge")
		{
			set_Available_Favor(adventure_Index);
			if(table_Body_Loaded === true && typeof refresh_Row_Action_Buttons === "function")
			{
				refresh_Row_Action_Buttons(adventure_Index);
			}
		}
	}
	if(property_Name === "value" || property_Name === "included")
	{
		set_Total_Experience(adventure_Index);
		set_Total_Weight(adventure_Index);
		set_Total_Weight_Over_Time(adventure_Index);
		if(property_Name === "included" && table_Body_Loaded === true && table_Row_Elements[adventure_Index] && column_Name_To_Array_Index.monster_Kills !== undefined && typeof build_Monster_Kills_Cell_HTML === "function")
		{
			table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.monster_Kills].innerHTML = build_Monster_Kills_Cell_HTML(table_Body_Array[adventure_Index]);
		}
		if(table_Body_Loaded === true)
		{
			filter_Table_Rows();
		}
	}
}

function get_Monster_Manual_Tiers(cSlay)
{
	const cap = Number(cSlay || 1200);
	if(cap >= 6000) { return [50, 250, 750, 2000, cap]; }
	if(cap >= 3000) { return [30, 150, 450, 1200, cap]; }
	if(cap >= 1700) { return [20, 80, 250, 700, cap]; }
	if(cap >= 1000) { return [15, 60, 180, 500, cap]; }
	if(cap >= 500)  { return [10, 35, 100, 250, cap]; }
	if(cap >= 200)  { return [5, 20, 50, 110, cap]; }
	return [3, 10, 30, cap];
}

function get_Monster_Manual_Tier_Base_XP(tier_Index, cSlay)
{
	// Monster Manual Character Exterminator deeds award fixed flat XP per tier (not scaled by character level)
	const cap = Number(cSlay || 1200);
	let table;
	if(cap >= 6000)      { table = [250, 500, 1000, 2000, 3500]; }
	else if(cap >= 3000) { table = [250, 500, 1000, 1750, 3000]; }
	else if(cap >= 1700) { table = [200, 450, 900, 1500, 2500]; }
	else if(cap >= 500)  { table = [250, 500, 1000, 1750, 2750]; }
	else if(cap >= 200)  { table = [300, 600, 1200, 2000, 3250]; }
	else                 { table = [350, 750, 1500, 3000]; }
	return table[Math.min(tier_Index, table.length - 1)];
}

function get_Monster_Manual_Hunter_Tiers(cHunt)
{
	const cap = Math.max(1, Math.round(Number(cHunt || 12)));
	if(cap <= 3) { return cap === 1 ? [1] : (cap === 2 ? [1, 2] : [1, 2, 3]); }
	if(cap <= 5) { return [1, 2, Math.max(3, cap - 1), cap].filter((v, i, a) => i === 0 || v > a[i - 1]); }
	const raw = [
		Math.max(1, Math.round(cap * 0.06)),
		Math.max(2, Math.round(cap * 0.18)),
		Math.max(3, Math.round(cap * 0.38)),
		Math.max(4, Math.round(cap * 0.65)),
		cap
	];
	const dedup = [];
	for(let i = 0; i < raw.length; i++)
	{
		const v = Math.min(cap, raw[i]);
		if(dedup.length === 0 || v > dedup[dedup.length - 1])
		{
			dedup.push(v);
		}
	}
	if(dedup[dedup.length - 1] !== cap) { dedup.push(cap); }
	return dedup;
}

function get_Monster_Manual_Hunter_Tier_Base_XP(tier_Index, cHunt)
{
	const cap = Number(cHunt || 12);
	let table;
	if(cap >= 50)      { table = [250, 500, 1000, 1800, 3000]; }
	else if(cap >= 15) { table = [200, 450, 900, 1600, 2500]; }
	else if(cap >= 6)  { table = [175, 400, 800, 1400, 2200]; }
	else               { table = [200, 500, 1000, 1800]; }
	return table[Math.min(tier_Index, table.length - 1)];
}

let _recent_Comp_Cache_Ref = null;
let _recent_Comp_Cache_Len = -1;
let _recent_Comp_Cache_Start = -1;
let _recent_Comp_Cache_Top_ID = null;
let _recent_Comp_By_Name = new Map();

function get_Recent_Completions_This_Life_Map()
{
	const arr = Array.isArray(recent_Completions) ? recent_Completions : [];
	const start_Ms = Number(current_Life_Started_At || 0);
	const top_ID = arr.length > 0 ? arr[0].id : null;
	if(_recent_Comp_Cache_Ref === arr && _recent_Comp_Cache_Len === arr.length && _recent_Comp_Cache_Start === start_Ms && _recent_Comp_Cache_Top_ID === top_ID)
	{
		return _recent_Comp_By_Name;
	}
	_recent_Comp_Cache_Ref = arr;
	_recent_Comp_Cache_Len = arr.length;
	_recent_Comp_Cache_Start = start_Ms;
	_recent_Comp_Cache_Top_ID = top_ID;
	_recent_Comp_By_Name = new Map();
	for(let i = 0; i < arr.length; i++)
	{
		const s = arr[i];
		if(!s || !s.name) { continue; }
		const ts = parse_Snapshot_Timestamp_Ms(s);
		if(start_Ms === 0 || !Number.isFinite(ts) || ts >= start_Ms)
		{
			let tiers = _recent_Comp_By_Name.get(s.name);
			if(!tiers) { tiers = new Set(); _recent_Comp_By_Name.set(s.name, tiers); }
			tiers.add(s.tier || "");
		}
	}
	return _recent_Comp_By_Name;
}

function get_Quest_Life_Completion_Status(row)
{
	const res = { done_Same_Tier: false, done_Other_Tier: false, done_Any: false };
	if(!row) { return res; }
	if(row.completed === true || get_Completed_Difficulties_For_Row(row).length > 0)
	{
		res.done_Same_Tier = true;
		res.done_Any = true;
	}
	const tiers = ["Heroic", "Epic", "Legendary"];
	for(let t = 0; t < tiers.length; t++)
	{
		if(tiers[t] === row.adventure_Tier) { continue; }
		const idx = adventure_Name_To_Table_Index_Map.get(tiers[t] + " " + row.adventure_Name);
		if(idx !== undefined && table_Body_Array[idx])
		{
			const peer = table_Body_Array[idx];
			if(peer.completed === true || get_Completed_Difficulties_For_Row(peer).length > 0)
			{
				res.done_Other_Tier = true;
				res.done_Any = true;
			}
		}
	}
	const rec_Tiers = get_Recent_Completions_This_Life_Map().get(row.adventure_Name);
	if(rec_Tiers && rec_Tiers.size > 0)
	{
		res.done_Any = true;
		if(rec_Tiers.has(row.adventure_Tier)) { res.done_Same_Tier = true; }
		if(rec_Tiers.size > 1 || !rec_Tiers.has(row.adventure_Tier)) { res.done_Other_Tier = true; }
	}
	return res;
}

function has_Quest_Been_Completed_This_Life(row)
{
	return get_Quest_Life_Completion_Status(row).done_Any;
}

function get_Quest_Unique_Monster_Yield(row, ignore_Completed_Check = false)
{
	const result = { by_Monster: {}, total_Opt_Uniques: 0, already_Done: false, done_Other_Tier: false };
	if(!row) { return result; }
	const id = get_Row_ID(row);
	const base_Map = (typeof DEFAULT_QUEST_MONSTER_UNIQUES !== "undefined" && DEFAULT_QUEST_MONSTER_UNIQUES[id])
		? DEFAULT_QUEST_MONSTER_UNIQUES[id]
		: {};
	const opt_Map = (typeof DEFAULT_QUEST_OPTIONAL_UNIQUES !== "undefined" && DEFAULT_QUEST_OPTIONAL_UNIQUES[id])
		? DEFAULT_QUEST_OPTIONAL_UNIQUES[id]
		: {};

	const names = new Set(Object.keys(base_Map));
	const opt_Counts = {};
	const opts = row.optional_Objectives || [];
	for(let j = 0; j < opts.length; j++)
	{
		if(opts[j].included === true && opt_Map[String(j)])
		{
			const om = opt_Map[String(j)];
			for(const m_Name of Object.keys(om))
			{
				const c = Number(om[m_Name] || 0);
				if(c > 0)
				{
					opt_Counts[m_Name] = (opt_Counts[m_Name] || 0) + c;
					result.total_Opt_Uniques += c;
					names.add(m_Name);
				}
			}
		}
	}

	const life_Status = ignore_Completed_Check ? { done_Any: false, done_Same_Tier: false, done_Other_Tier: false } : get_Quest_Life_Completion_Status(row);
	const already_Done = life_Status.done_Any;
	result.already_Done = already_Done;
	result.done_Other_Tier = !life_Status.done_Same_Tier && life_Status.done_Other_Tier;

	for(const m_Name of names)
	{
		const info = MONSTER_MANUAL_BY_NAME.get(m_Name);
		if(!info) { continue; }
		const base_U = Number(base_Map[m_Name] || 0);
		const opt_U = Number(opt_Counts[m_Name] || 0);
		if(base_U <= 0 && opt_U <= 0) { continue; }
		const curr_H = Math.min(info.cHunt, Math.max(0, Number(monster_Manual_Uniques_This_Life[m_Name] || 0)));
		const room = Math.max(0, info.cHunt - curr_H);
		let est_New = 0;
		if(!already_Done && room > 0)
		{
			const overlap = Math.max(0.2, 1 - (curr_H / (info.cHunt * 1.1)));
			const opt_Overlap = Math.max(0.35, 1 - (curr_H / (info.cHunt * 1.25)));
			// Assume player kills all non-optional uniques in the quest + checked optional uniques
			est_New = Math.min(room, (base_U * overlap) + (opt_U * opt_Overlap));
		}
		result.by_Monster[m_Name] = {
			base: base_U,
			optional: opt_U,
			est_New: Number(est_New.toFixed(2)),
			curr: curr_H,
			cHunt: info.cHunt
		};
	}
	return result;
}

function get_Marginal_MM_Hunter_For_Type(monster_Name, est_New_Uniques)
{
	const empty = { xp: 0, will_Unlock: false, unlock_Tier: 0, next_Tier: 0, curr: 0, next_Cap: 0, needed: 0 };
	const u = Number(est_New_Uniques || 0);
	if(u <= 0 || (has_Explicit_Level_Or_Character() && get_Effective_Level() >= MAX_CHARACTER_LEVEL))
	{
		return empty;
	}
	const info = MONSTER_MANUAL_BY_NAME.get(monster_Name);
	if(!info || !owned_Monster_Manual_Volumes.has(info.vol))
	{
		return empty;
	}
	const tiers = get_Monster_Manual_Hunter_Tiers(info.cHunt);
	const curr = Math.min(info.cHunt, Math.max(0, Number(monster_Manual_Uniques_This_Life[monster_Name] || 0)));
	const end = Math.min(info.cHunt, curr + u);
	if(curr >= info.cHunt)
	{
		return empty;
	}

	let xp = 0;
	let prev = 0;
	let next_Tier = 0;
	let next_Cap = info.cHunt;
	let needed = 0;
	let unlock_Tier = 0;

	for(let t = 0; t < tiers.length; t++)
	{
		const cap = tiers[t];
		const span = cap - prev;
		if(next_Tier === 0 && curr < cap)
		{
			next_Tier = t + 1;
			next_Cap = cap;
			needed = cap - curr;
		}
		if(span > 0 && end > prev && curr < cap)
		{
			const overlap = Math.min(end, cap) - Math.max(curr, prev);
			if(overlap > 0)
			{
				xp += (overlap / span) * get_Monster_Manual_Hunter_Tier_Base_XP(t, info.cHunt);
			}
			if(end >= cap)
			{
				unlock_Tier = t + 1;
			}
		}
		prev = cap;
	}
	const mult = Math.fround(personal_Experience_Multiplier_Input_Box_Element ? personal_Experience_Multiplier_Input_Box_Element.value : 1);
	return {
		xp: xp * mult,
		will_Unlock: unlock_Tier > 0,
		unlock_Tier: unlock_Tier,
		next_Tier: next_Tier,
		curr: curr,
		next_Cap: next_Cap,
		needed: needed
	};
}

function get_Marginal_MM_XP_For_Type(monster_Name, kills_Count)
{
	const k = Number(kills_Count || 0);
	if(k <= 0 || (has_Explicit_Level_Or_Character() && get_Effective_Level() >= MAX_CHARACTER_LEVEL))
	{
		return 0;
	}
	const info = MONSTER_MANUAL_BY_NAME.get(monster_Name);
	if(!info || !owned_Monster_Manual_Volumes.has(info.vol))
	{
		return 0;
	}
	const tiers = get_Monster_Manual_Tiers(info.cSlay);
	const curr = Math.max(0, Number(monster_Manual_Kills_This_Life[monster_Name] || 0));
	const end = curr + k;
	let xp = 0;
	let prev = 0;
	for(let t = 0; t < tiers.length; t++)
	{
		const cap = tiers[t];
		const span = cap - prev;
		if(span > 0 && end > prev && curr < cap)
		{
			const overlap = Math.min(end, cap) - Math.max(curr, prev);
			if(overlap > 0)
			{
				xp += (overlap / span) * get_Monster_Manual_Tier_Base_XP(t, info.cSlay);
			}
		}
		prev = cap;
	}
	return xp * Math.fround(personal_Experience_Multiplier_Input_Box_Element ? personal_Experience_Multiplier_Input_Box_Element.value : 1);
}

function resolve_Monster_Manual_Name(raw_Name)
{
	if(!raw_Name) { return ""; }
	if(MONSTER_MANUAL_BY_NAME.has(raw_Name)) { return raw_Name; }
	if(typeof BESTIARY_SUBRACE_TO_MM !== "undefined" && BESTIARY_SUBRACE_TO_MM[raw_Name] && MONSTER_MANUAL_BY_NAME.has(BESTIARY_SUBRACE_TO_MM[raw_Name]))
	{
		return BESTIARY_SUBRACE_TO_MM[raw_Name];
	}
	return "";
}

function get_Effective_MM_Rolled_Kills(row)
{
	const raw_MK = get_Effective_Quest_Monster_Kills(row);
	const rolled = {};
	for(const m_Name of Object.keys(raw_MK))
	{
		const cnt = Number(raw_MK[m_Name] || 0);
		if(cnt <= 0) { continue; }
		const mm_Key = resolve_Monster_Manual_Name(m_Name);
		if(mm_Key)
		{
			rolled[mm_Key] = (rolled[mm_Key] || 0) + cnt;
		}
	}
	return rolled;
}

function get_Quest_Monster_Manual_Breakdown(row)
{
	if(!row || (has_Explicit_Level_Or_Character() && get_Effective_Level(row) >= MAX_CHARACTER_LEVEL) || !include_Monster_Manual_XP_Checkbox_Element || !include_Monster_Manual_XP_Checkbox_Element.checked)
	{
		return { total_XP: 0, exterminator_XP: 0, hunter_XP: 0, unlocks_Milestone: false, total_Opt_Uniques: 0, lines: [] };
	}
	const mk = get_Effective_MM_Rolled_Kills(row);
	let ext_Sum = 0;
	let hunt_Sum = 0;
	let unlocks_Milestone = false;
	const ext_Lines = [];
	const hunt_Lines = [];

	for(const m_Name of Object.keys(mk))
	{
		const cnt = Number(mk[m_Name] || 0);
		if(cnt <= 0) { continue; }
		const info = MONSTER_MANUAL_BY_NAME.get(m_Name);
		const xp = get_Marginal_MM_XP_For_Type(m_Name, cnt);
		ext_Sum += xp;
		if(!info) { continue; }
		if(!owned_Monster_Manual_Volumes.has(info.vol))
		{
			ext_Lines.push("  - " + m_Name + " (" + cnt + " kills): +0 Exp (Vol " + info.vol + " unowned)");
		}
		else
		{
			const curr = Math.max(0, Number(monster_Manual_Kills_This_Life[m_Name] || 0));
			const tiers = get_Monster_Manual_Tiers(info.cSlay);
			let tier_Txt = "Maxed";
			let star = "";
			for(let t = 0; t < tiers.length; t++)
			{
				if(curr < tiers[t])
				{
					tier_Txt = "Tier " + (t + 1) + ": " + curr + "/" + tiers[t] + " (" + get_Monster_Manual_Tier_Base_XP(t, info.cSlay) + " base)";
					if(curr + cnt >= tiers[t])
					{
						unlocks_Milestone = true;
						star = " ★ Unlocks Tier " + (t + 1) + "!";
					}
					break;
				}
			}
			ext_Lines.push("  - " + m_Name + " (" + cnt + " kills): +" + Math.round(xp) + " Exp [" + tier_Txt + "]" + star);
		}
	}

	const u_Yield = get_Quest_Unique_Monster_Yield(row, false);
	for(const m_Name of Object.keys(u_Yield.by_Monster))
	{
		const rec = u_Yield.by_Monster[m_Name];
		const info = MONSTER_MANUAL_BY_NAME.get(m_Name);
		if(!info) { continue; }
		const src_Txt = rec.optional > 0 ? (rec.base + " base + " + rec.optional + " opt") : (rec.base + " base");
		if(!owned_Monster_Manual_Volumes.has(info.vol))
		{
			hunt_Lines.push("  - " + m_Name + " (" + src_Txt + "): +0 Exp (Vol " + info.vol + " unowned)");
			continue;
		}
		if(u_Yield.already_Done)
		{
			hunt_Lines.push("  - " + m_Name + " (" + src_Txt + "): +0 Exp (" + (u_Yield.done_Other_Tier ? "already run on another tier this life" : "already run this life") + ")");
			continue;
		}
		const h_Res = get_Marginal_MM_Hunter_For_Type(m_Name, rec.est_New);
		hunt_Sum += h_Res.xp;
		if(h_Res.will_Unlock) { unlocks_Milestone = true; }
		const tier_Txt = h_Res.next_Tier > 0
			? ("Hunter T" + h_Res.next_Tier + ": " + h_Res.curr + "/" + h_Res.next_Cap)
			: ("Maxed (" + info.cHunt + ")");
		const star = h_Res.will_Unlock ? (" ★ Unlocks Hunter T" + h_Res.unlock_Tier + "!") : "";
		hunt_Lines.push("  - " + m_Name + " (~" + rec.est_New + " new; " + src_Txt + "): +" + Math.round(h_Res.xp) + " Exp [" + tier_Txt + "]" + star);
	}

	const lines = [];
	if(ext_Lines.length > 0)
	{
		lines.push("Exterminator (Kills): +" + Math.round(ext_Sum) + " Exp");
		lines.push(...ext_Lines);
	}
	if(hunt_Lines.length > 0)
	{
		lines.push("Hunter (Unique Monsters): +" + Math.round(hunt_Sum) + " Exp");
		lines.push(...hunt_Lines);
	}
	return {
		total_XP: Math.trunc(ext_Sum + hunt_Sum),
		exterminator_XP: Math.trunc(ext_Sum),
		hunter_XP: Math.trunc(hunt_Sum),
		unlocks_Milestone: unlocks_Milestone,
		total_Opt_Uniques: u_Yield.total_Opt_Uniques,
		lines: lines
	};
}

function get_MM_Kill_Scale()
{
	const raw = Number((mm_Kill_Scale_Input_Box_Element && mm_Kill_Scale_Input_Box_Element.value) ?? 1);
	return (Number.isFinite(raw) && raw >= 0) ? raw : 1;
}

function is_Enemy_Kill_Count_Confirmed(row, enemy_Name)
{
	if(!row) { return false; }
	if(row.monster_Kills_Confirmed && typeof row.monster_Kills_Confirmed === "object")
	{
		if(Object.prototype.hasOwnProperty.call(row.monster_Kills_Confirmed, enemy_Name))
		{
			return Boolean(row.monster_Kills_Confirmed[enemy_Name]);
		}
		if(Object.keys(row.monster_Kills_Confirmed).length > 0)
		{
			return false;
		}
	}
	return row.monster_Kills_Manual === true;
}

function get_Effective_Quest_Monster_Kills(row)
{
	if(!row || !row.monster_Kills || typeof row.monster_Kills !== "object")
	{
		return {};
	}
	const scale = get_MM_Kill_Scale();
	const has_Per_Enemy_Conf = Boolean(row.monster_Kills_Confirmed && typeof row.monster_Kills_Confirmed === "object" && Object.keys(row.monster_Kills_Confirmed).length > 0);
	if(!has_Per_Enemy_Conf && row.monster_Kills_Manual === true)
	{
		return row.monster_Kills;
	}
	if(scale === 1)
	{
		return row.monster_Kills;
	}
	const scaled = {};
	for(const m_Name of Object.keys(row.monster_Kills))
	{
		const base_Cnt = Number(row.monster_Kills[m_Name] || 0);
		if(base_Cnt > 0)
		{
			if(is_Enemy_Kill_Count_Confirmed(row, m_Name))
			{
				scaled[m_Name] = base_Cnt;
			}
			else
			{
				const adj = Math.round(base_Cnt * scale);
				if(adj > 0) { scaled[m_Name] = adj; }
			}
		}
	}
	return scaled;
}

function get_Quest_Monster_Manual_XP(row)
{
	if(!row)
	{
		return 0;
	}
	const eff_Lvl = get_Effective_Level(row);
	if((has_Explicit_Level_Or_Character() && eff_Lvl >= MAX_CHARACTER_LEVEL) || !include_Monster_Manual_XP_Checkbox_Element || !include_Monster_Manual_XP_Checkbox_Element.checked)
	{
		row._monster_Manual_XP = 0;
		return 0;
	}
	const mk = get_Effective_MM_Rolled_Kills(row);
	let sum = 0;
	for(const m_Name of Object.keys(mk))
	{
		const cnt = Number(mk[m_Name] || 0);
		if(cnt > 0)
		{
			sum += get_Marginal_MM_XP_For_Type(m_Name, cnt);
		}
	}
	const u_Yield = get_Quest_Unique_Monster_Yield(row, false);
	if(!u_Yield.already_Done)
	{
		for(const m_Name of Object.keys(u_Yield.by_Monster))
		{
			const est_New = u_Yield.by_Monster[m_Name].est_New;
			if(est_New > 0)
			{
				sum += get_Marginal_MM_Hunter_For_Type(m_Name, est_New).xp;
			}
		}
	}
	const rounded = Math.trunc(sum);
	row._monster_Manual_XP = rounded;
	return rounded;
}

function estimate_MM_Uniques_From_Life_History(trigger_Refresh = true)
{
	const estimated = {};
	const seen_Quests = new Set();
	const start_Ms = Number(current_Life_Started_At || 0);

	const apply_Row_Uniques = (row) => {
		if(!row) { return; }
		// Share unique monster discovery across Heroic / Epic / Legendary versions of the same quest
		const q_Key = String(row.adventure_Name || "");
		if(!q_Key || seen_Quests.has(q_Key)) { return; }
		seen_Quests.add(q_Key);
		const u_Yield = get_Quest_Unique_Monster_Yield(row, true);
		for(const m_Name of Object.keys(u_Yield.by_Monster))
		{
			const info = MONSTER_MANUAL_BY_NAME.get(m_Name);
			if(!info) { continue; }
			const rec = u_Yield.by_Monster[m_Name];
			const curr = Number(estimated[m_Name] || 0);
			const overlap = Math.max(0.2, 1 - (curr / (info.cHunt * 1.1)));
			const gain = Math.min(info.cHunt - curr, (rec.base * overlap) + (rec.optional * 0.85));
			const next = Math.min(info.cHunt, curr + gain);
			if(next > 0) { estimated[m_Name] = next; }
		}
	};

	// 1. All quests currently marked completed in the table
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		if(r.completed === true || get_Completed_Difficulties_For_Row(r).length > 0)
		{
			apply_Row_Uniques(r);
		}
	}
	// 2. Any this-life snapshots from completion history
	if(Array.isArray(recent_Completions))
	{
		for(let i = recent_Completions.length - 1; i >= 0; i--)
		{
			const s = recent_Completions[i];
			const ts = parse_Snapshot_Timestamp_Ms(s);
			if(start_Ms > 0 && Number.isFinite(ts) && ts < start_Ms) { continue; }
			const idx = adventure_Name_To_Table_Index_Map.get(s.tier + " " + s.name);
			if(idx !== undefined && table_Body_Array[idx])
			{
				apply_Row_Uniques(table_Body_Array[idx]);
			}
		}
	}

	monster_Manual_Uniques_This_Life = {};
	for(const m_Name of Object.keys(estimated))
	{
		const rounded = Math.max(1, Math.round(estimated[m_Name]));
		monster_Manual_Uniques_This_Life[m_Name] = rounded;
	}
	if(trigger_Refresh)
	{
		on_Monster_Manual_Settings_Changed("xp_toggle");
	}
}

function apply_Quest_MM_Kills_Delta(row, sign, update_Uniques = true)
{
	if(!row || !auto_Track_MM_Kills_Checkbox_Element || !auto_Track_MM_Kills_Checkbox_Element.checked)
	{
		return;
	}
	const mk = get_Effective_MM_Rolled_Kills(row);
	const changed_Monsters = new Set();
	for(const m_Name of Object.keys(mk))
	{
		const cnt = Number(mk[m_Name] || 0);
		if(cnt > 0 && MONSTER_MANUAL_BY_NAME.has(m_Name))
		{
			const prev = Math.max(0, Number(monster_Manual_Kills_This_Life[m_Name] || 0));
			const next = Math.max(0, prev + (sign * cnt));
			if(next === 0) { delete monster_Manual_Kills_This_Life[m_Name]; }
			else { monster_Manual_Kills_This_Life[m_Name] = next; }
			changed_Monsters.add(m_Name);
		}
	}
	if(update_Uniques)
	{
		const u_Yield = get_Quest_Unique_Monster_Yield(row, true);
		for(const m_Name of Object.keys(u_Yield.by_Monster))
		{
			const info = MONSTER_MANUAL_BY_NAME.get(m_Name);
			if(!info) { continue; }
			const rec = u_Yield.by_Monster[m_Name];
			const delta = Math.max(1, Math.round(rec.est_New));
			const prev = Math.max(0, Number(monster_Manual_Uniques_This_Life[m_Name] || 0));
			const next = Math.max(0, Math.min(info.cHunt, prev + (sign * delta)));
			if(next === 0) { delete monster_Manual_Uniques_This_Life[m_Name]; }
			else { monster_Manual_Uniques_This_Life[m_Name] = next; }
			changed_Monsters.add(m_Name);
		}
	}
	if(changed_Monsters.size === 0)
	{
		return;
	}
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		const id = get_Row_ID(r);
		let affected = false;
		if(r.monster_Kills)
		{
			for(const k of Object.keys(r.monster_Kills))
			{
				const rk = resolve_Monster_Manual_Name(k);
				if(changed_Monsters.has(k) || (rk && changed_Monsters.has(rk))) { affected = true; break; }
			}
		}
		if(!affected && typeof DEFAULT_QUEST_MONSTER_UNIQUES !== "undefined" && DEFAULT_QUEST_MONSTER_UNIQUES[id])
		{
			for(const k of Object.keys(DEFAULT_QUEST_MONSTER_UNIQUES[id]))
			{
				if(changed_Monsters.has(k)) { affected = true; break; }
			}
		}
		if(affected)
		{
			set_Total_Experience(i);
			set_Total_Weight(i);
			set_Total_Weight_Over_Time(i);
		}
	}
	if(typeof render_Monster_Manual_Tracker === "function")
	{
		const mm_Sec = document.getElementById("monster_Manual_Section");
		if(!mm_Sec || mm_Sec.classList.contains("expanded_Element"))
		{
			render_Monster_Manual_Tracker();
		}
	}
}

function on_Monster_Manual_Settings_Changed(reason = "all")
{
	const need_Full_Rebuild = (reason === "scale" || reason === "all");
	const need_Volume_Classes = (reason === "volumes");
	if(need_Full_Rebuild && typeof sync_Cached_Monster_Kills_Width === "function")
	{
		sync_Cached_Monster_Kills_Width();
	}
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		set_Total_Experience(i);
		set_Total_Weight(i);
		set_Total_Weight_Over_Time(i);
		if(need_Full_Rebuild && table_Body_Loaded === true && table_Row_Elements[i] && column_Name_To_Array_Index.monster_Kills !== undefined && typeof build_Monster_Kills_Cell_HTML === "function")
		{
			table_Row_Elements[i].children[column_Name_To_Array_Index.monster_Kills].innerHTML = build_Monster_Kills_Cell_HTML(table_Body_Array[i]);
		}
	}
	if(need_Volume_Classes && table_Body_Loaded === true && typeof refresh_Monster_Kills_MM_Ownership_Classes === "function")
	{
		refresh_Monster_Kills_MM_Ownership_Classes();
	}
	if(typeof render_Monster_Manual_Tracker === "function")
	{
		const mm_Sec = document.getElementById("monster_Manual_Section");
		if(!mm_Sec || mm_Sec.classList.contains("expanded_Element"))
		{
			render_Monster_Manual_Tracker();
		}
	}
	if(table_Body_Loaded === true)
	{
		filter_Table_Rows({ skip_Proximity_Rebuild: true });
	}
	mark_State_Dirty();
}

function format_Total_Experience_Cell_HTML(row)
{
	const static_XP = Math.trunc(Number(row._static_Experience ?? row.total_Experience ?? 0));
	const mm_XP = Math.trunc(Number(row._monster_Manual_XP || 0));
	const track_MM = Boolean(include_Monster_Manual_XP_Checkbox_Element && include_Monster_Manual_XP_Checkbox_Element.checked);
	const combine_MM = Boolean(combine_Monster_Manual_XP_Display_Checkbox_Element && combine_Monster_Manual_XP_Display_Checkbox_Element.checked);
	if(track_MM && mm_XP > 0)
	{
		if(combine_MM)
		{
			return "<span title = \"" + escape_HTML_Attribute("Quest Exp: " + static_XP.toLocaleString() + " + Est. Monster Manual Exp: ~" + mm_XP.toLocaleString()) + "\">" + (static_XP + mm_XP) + "</span>";
		}
		return static_XP + "<span class = \"xp_MM_Addition\" title = \"Estimated Monster Manual Exterminator Exp reward\"> + ~" + mm_XP + "</span>";
	}
	return String(static_XP);
}

function on_Combine_MM_XP_Display_Changed()
{
	if(table_Body_Loaded === true)
	{
		const xp_Col = column_Name_To_Array_Index.total_Experience;
		for(let i = 0; i < table_Body_Array.length; i++)
		{
			const tr = table_Row_Elements[i];
			if(tr && tr.children[xp_Col])
			{
				tr.children[xp_Col].innerHTML = format_Total_Experience_Cell_HTML(table_Body_Array[i]);
			}
		}
	}
	mark_State_Dirty();
}

function set_Total_Experience(adventure_Index)
{
	const row = table_Body_Array[adventure_Index];
	const prev_MM_XP = row._monster_Manual_XP;
	const commit_Total_XP_DOM = (html_Str, next_MM_XP) =>
	{
		if(table_Body_Loaded !== true || !table_Row_Elements[adventure_Index]) { return; }
		if(row._last_Total_XP_HTML !== html_Str)
		{
			row._last_Total_XP_HTML = html_Str;
			table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.total_Experience].innerHTML = html_Str;
		}
		if(next_MM_XP !== prev_MM_XP && typeof refresh_Monster_Kills_Cell_XP === "function")
		{
			refresh_Monster_Kills_Cell_XP(adventure_Index);
		}
	};
	if(has_Explicit_Level_Or_Character() && get_Effective_Level(row) >= MAX_CHARACTER_LEVEL)
	{
		row._static_Experience = 0;
		row._monster_Manual_XP = 0;
		row.total_Experience = 0;	//Maximum level- no regular experience can be awarded
		commit_Total_XP_DOM("0", 0);
		return;
	}
	const mm_XP = get_Quest_Monster_Manual_XP(row);
	if(row.experience_Modifiers[experience_Modifier_Names_To_Array_Index["Over-level Penalty"]] + row.experience_Modifiers[experience_Modifier_Names_To_Array_Index["Power-leveling Penalty"]] <= -1)
	{
		row._static_Experience = 0;
		row._monster_Manual_XP = mm_XP;
		row.total_Experience = mm_XP;
		commit_Total_XP_DOM(format_Total_Experience_Cell_HTML(row), mm_XP);
		return;
	}
	const eff_Base_XP = get_Effective_Base_Experience(row);
	let total_Experience = eff_Base_XP;
	for(let i = 0; i < row.experience_Modifiers.length; i++)
	{
		total_Experience = total_Experience + Math.trunc(row.experience_Modifiers[i] * eff_Base_XP);
	}
	total_Experience = total_Experience + Math.trunc(Number(server_Modifier_Input_Box_Element.value) * eff_Base_XP);
	if(include_Saga_Experience_In_Total_Experience_Checkbox_Element.checked === true)
	{
		total_Experience = total_Experience + row.saga_Experience;
	}
	total_Experience = Math.trunc(total_Experience * Math.fround(personal_Experience_Multiplier_Input_Box_Element.value));
	for(let i = 0; i < row.optional_Objectives.length; i++)
	{
		const opt = row.optional_Objectives[i];
		if(opt.included === true)
		{
			if(row.adventure_Type === "Challenge" && is_Challenge_Star_6_Objective(opt) && !is_Challenge_At_Max_Level(row))
			{
				continue;
			}
			total_Experience = total_Experience + opt.experience;
		}
	}
	row._static_Experience = total_Experience;
	row._monster_Manual_XP = mm_XP;
	row.total_Experience = total_Experience + mm_XP;
	commit_Total_XP_DOM(format_Total_Experience_Cell_HTML(row), mm_XP);
}

function set_Reaper_Experience(adventure_Index)
{
	if(!is_Quest_Reaper_Eligible(table_Body_Array[adventure_Index]))
	{
		table_Body_Array[adventure_Index].reaper_Experience = 0;
		if(table_Body_Loaded === true)
		{
			table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.reaper_Experience].textContent = table_Body_Array[adventure_Index].reaper_Experience;
		}
		return;
	}
	let adventure_Length_Multplier = 1;
	switch(table_Body_Array[adventure_Index].adventure_Length)
	{
		case "Short":
			adventure_Length_Multplier = 0.8;
			break;
		case "Medium":
			adventure_Length_Multplier = 1;
			break;
		case "Long":
			adventure_Length_Multplier = 1.2;
			break;
		case "Very Long":
			adventure_Length_Multplier = 1.4;
			break;
		default:
			console.warn(table_Body_Array[adventure_Index].adventure_Tier + " " + table_Body_Array[adventure_Index].adventure_Name + " has an unrecognized adventure_Length.");
			break;
	}
	let legendary_Adventure_Multiplier = table_Body_Array[adventure_Index].level >= 30 ? 2 : 1;
	const reaper_Done_Already = get_Completed_Difficulties_For_Row(table_Body_Array[adventure_Index]).includes("Reaper");
	let first_Time_Reaper_Completion_Multiplier = reaper_Done_Already ? 1 : 3;
	let reaper_Level = get_Preferred_Reaper_Level(table_Body_Array[adventure_Index]);
	let base_Reaper_Experience = Math.trunc((50 + table_Body_Array[adventure_Index].level * 3 * reaper_Level) * adventure_Length_Multplier) * legendary_Adventure_Multiplier;
	let total_Reaper_Experience = Math.trunc(base_Reaper_Experience * Math.fround(first_Time_Reaper_Completion_Multiplier));
	for(let i = 0; i < experience_Modifier_Names.length; i++)	//Most experience modifiers affect Reaper Experience
	{
		if(i !== experience_Modifier_Names_To_Array_Index["Delving Bonus"] && i !== experience_Modifier_Names_To_Array_Index["First-time Difficulty"] && i !== experience_Modifier_Names_To_Array_Index["Tome of Learning"] && i !== experience_Modifier_Names_To_Array_Index["Power-leveling Penalty"] && i !== experience_Modifier_Names_To_Array_Index["Reentry"])	//Exceptions that do not impact experience or cannot be anything but 0 in normal circumstances
		{
			if(i === experience_Modifier_Names_To_Array_Index["Over-level Penalty"])	//Penalties seem to be impacted by the First Time Reaper multiplier in steps- test Late Entry and if it behaves the same handle it here as well
			{
				for(let j = 0; j < first_Time_Reaper_Completion_Multiplier; j++)
				{
					total_Reaper_Experience = total_Reaper_Experience + Math.trunc(base_Reaper_Experience * Math.fround(table_Body_Array[adventure_Index].experience_Modifiers[i]));
				}
			}
			else
			{
				total_Reaper_Experience = total_Reaper_Experience + Math.trunc(base_Reaper_Experience * Math.fround(table_Body_Array[adventure_Index].experience_Modifiers[i]));
			}
		}
	}
	total_Reaper_Experience = Math.trunc(total_Reaper_Experience * Math.fround(personal_Experience_Multiplier_Input_Box_Element.value));
	table_Body_Array[adventure_Index].reaper_Experience = total_Reaper_Experience;
	if(table_Body_Loaded === true)
	{
		table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.reaper_Experience].textContent = table_Body_Array[adventure_Index].reaper_Experience;
	}
}

function set_Available_Favor(adventure_Index)
{
	const row = table_Body_Array[adventure_Index];
	let available_Difficulties = row.available_Adventure_Tiers.split(", ");
	let max_Earned_Favor = 0;
	for(let i = 0; i < available_Difficulties.length; i++)
	{
		const peer_Idx = adventure_Name_To_Table_Index_Map.get(available_Difficulties[i] + " " + row.adventure_Name);
		if(peer_Idx !== undefined && table_Body_Array[peer_Idx])
		{
			const peer = table_Body_Array[peer_Idx];
			const peer_Done = get_Completed_Difficulties_For_Row(peer);
			if(peer_Done.length > 0)
			{
				for(let d = 0; d < peer_Done.length; d++)
				{
					max_Earned_Favor = Math.max(max_Earned_Favor, get_Favor_For_Difficulty(peer.total_Favor, peer_Done[d]));
				}
			}
			else if(peer.completed === true)
			{
				max_Earned_Favor = Math.max(max_Earned_Favor, Number(peer.total_Favor || 0));
			}
		}
	}
	const target_Favor = get_Difficulty_Favor(row);
	row.available_Favor = Math.max(0, target_Favor - max_Earned_Favor);
	if(table_Body_Loaded === true && table_Row_Elements[adventure_Index])
	{
		table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.available_Favor].textContent = row.available_Favor;
	}
}

/* ---------- Level-Range Experience Weighting & Level-Bracket XP/min Evaluation ---------- */
let level_Bracket_XP_Cache = new Map(); // "Tier||Level" -> { median, count, sorted_XPM, top_Row, top_XPM, min_Lvl, max_Lvl }
let level_Bracket_XP_Cache_Window = -1;
let _cached_XP_Weight_Mode_El = null;
let _cached_XP_Bracket_Win_El = null;
let _cached_Goal_Life_Type_El = null;
let _cached_XP_Weight_Per_Lvl_El = null;
let _cached_XP_Bracket_Med_W_El = null;

function get_Active_XP_Weight_Mode()
{
	if(!_cached_XP_Weight_Mode_El) { _cached_XP_Weight_Mode_El = document.getElementById("xp_Weight_Mode_Select"); }
	const v = _cached_XP_Weight_Mode_El ? _cached_XP_Weight_Mode_El.value : "flat";
	return (v === "level_relative" || v === "bracket_median") ? v : "flat";
}

function get_Active_XP_Bracket_Window()
{
	if(!_cached_XP_Bracket_Win_El) { _cached_XP_Bracket_Win_El = document.getElementById("xp_Bracket_Window_Input"); }
	return Math.max(0, Math.min(5, Math.round(Number(_cached_XP_Bracket_Win_El ? _cached_XP_Bracket_Win_El.value : 1))));
}

function get_Active_Life_Type_For_XP_Weight()
{
	if(!_cached_Goal_Life_Type_El) { _cached_Goal_Life_Type_El = document.getElementById("goal_Life_Type_Select"); }
	return _cached_Goal_Life_Type_El ? Number(_cached_Goal_Life_Type_El.value || 3) : 3;
}

function get_Level_XP_Requirement_For_Row(row)
{
	const life_Type = get_Active_Life_Type_For_XP_Weight();
	const raw_Lvl = Math.max(1, Math.round(Number((row && row.level) || 1)));
	const tier = (row && row.adventure_Tier) ? row.adventure_Tier : (raw_Lvl < 20 ? "Heroic" : (raw_Lvl < 30 ? "Epic" : "Legendary"));
	let base_L = raw_Lvl;
	if(tier === "Heroic") { base_L = Math.max(1, Math.min(19, raw_Lvl)); }
	else if(tier === "Epic") { base_L = Math.max(20, Math.min(29, raw_Lvl)); }
	else { base_L = Math.max(30, Math.min(35, raw_Lvl)); }
	const step = get_Cumulative_XP_For_Level(base_L + 1, life_Type) - get_Cumulative_XP_For_Level(base_L, life_Type);
	return Math.max(1000, Number(step || 1000));
}

function rebuild_Level_Bracket_XP_Cache(custom_Window = null, preview_Only = false)
{
	const win = (custom_Window !== null && custom_Window !== undefined)
		? Math.max(0, Math.min(5, Math.round(Number(custom_Window))))
		: get_Active_XP_Bracket_Window();
	const out_Map = new Map();

	// Bucket eligible quests once by (tier, level) in O(N) instead of rescanning pool per level!
	const by_Tier_Lvl = { "Heroic": new Map(), "Epic": new Map(), "Legendary": new Map() };
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		if(!r || r.adventure_Type === "Adventure Area" || r.adventure_Type === "Non-Adventure" || r.adventure_Type === "Seasonal / Event")
		{
			continue;
		}
		const xp = Number(r.total_Experience || 0);
		const t = Number(r.total_Time || 0);
		if(xp <= 0 || t <= 0) { continue; }
		const tier = r.adventure_Tier || "Heroic";
		if(!by_Tier_Lvl[tier]) { by_Tier_Lvl[tier] = new Map(); }
		const lvl = Math.round(Number(r.level || 1));
		let bucket = by_Tier_Lvl[tier].get(lvl);
		if(!bucket) { bucket = []; by_Tier_Lvl[tier].set(lvl, bucket); }
		bucket.push({ row: r, lvl: lvl, xpm: xp / t });
	}

	const tier_Bounds = {
		"Heroic": [1, 20],
		"Epic": [20, 30],
		"Legendary": [30, 38]
	};

	for(const tier of Object.keys(by_Tier_Lvl))
	{
		const lvl_Map = by_Tier_Lvl[tier];
		const [lo, hi] = tier_Bounds[tier] || [1, 38];
		for(let L = lo; L <= hi; L++)
		{
			const min_L = Math.max(lo, L - win);
			const max_L = Math.min(hi, L + win);
			const in_Bracket = [];
			for(let lv = min_L; lv <= max_L; lv++)
			{
				const arr = lvl_Map.get(lv);
				if(arr) { for(let k = 0; k < arr.length; k++) { in_Bracket.push(arr[k]); } }
			}
			if(in_Bracket.length === 0) { continue; }
			in_Bracket.sort((a, b) => b.xpm - a.xpm);
			const mid = Math.floor(in_Bracket.length / 2);
			const median = (in_Bracket.length % 2 === 1)
				? in_Bracket[mid].xpm
				: (in_Bracket[mid - 1].xpm + in_Bracket[mid].xpm) / 2;
			out_Map.set(tier + "||" + L, {
				tier: tier,
				level: L,
				min_Lvl: min_L,
				max_Lvl: max_L,
				count: in_Bracket.length,
				median: median,
				top_Row: in_Bracket[0].row,
				top_XPM: in_Bracket[0].xpm,
				sorted_XPM: in_Bracket.map(x => x.xpm)
			});
		}
	}
	if(!preview_Only)
	{
		level_Bracket_XP_Cache = out_Map;
		level_Bracket_XP_Cache_Window = win;
	}
	return out_Map;
}

function get_Row_Level_Bracket_Stats(row)
{
	if(!row) { return null; }
	const xp = Number(row.total_Experience || 0);
	const t = Math.max(0.001, Number(row.total_Time || 0));
	const xpm = xp > 0 ? (xp / t) : 0;
	const lvl_Req = get_Level_XP_Requirement_For_Row(row);
	const pct_Lvl_Per_Min = (xpm / lvl_Req) * 100;
	const tier = row.adventure_Tier || "Heroic";
	const lvl = Math.round(Number(row.level || 1));
	if(level_Bracket_XP_Cache.size === 0)
	{
		rebuild_Level_Bracket_XP_Cache();
	}
	const b = level_Bracket_XP_Cache.get(tier + "||" + lvl) || null;
	if(!b || b.median <= 0)
	{
		return {
			xp_Per_Min: xpm,
			level_XP_Req: lvl_Req,
			pct_Level_Per_Min: pct_Lvl_Per_Min,
			median_XP_Per_Min: 0,
			ratio_To_Median: 0,
			rank: 0,
			bracket_Count: 0,
			min_Lvl: lvl,
			max_Lvl: lvl
		};
	}
	// Binary search descending sorted_XPM for exact rank in O(log B)
	const arr = b.sorted_XPM;
	const target = xpm + 0.01;
	let lo_I = 0, hi_I = arr.length;
	while(lo_I < hi_I)
	{
		const mid_I = (lo_I + hi_I) >>> 1;
		if(arr[mid_I] > target) { lo_I = mid_I + 1; }
		else { hi_I = mid_I; }
	}
	const rank = lo_I + 1;
	return {
		xp_Per_Min: xpm,
		level_XP_Req: lvl_Req,
		pct_Level_Per_Min: pct_Lvl_Per_Min,
		median_XP_Per_Min: b.median,
		ratio_To_Median: xpm / b.median,
		rank: rank,
		bracket_Count: b.count,
		min_Lvl: b.min_Lvl,
		max_Lvl: b.max_Lvl
	};
}

function build_Weight_Over_Time_Tooltip(row)
{
	const st = get_Row_Level_Bracket_Stats(row);
	if(!st || st.xp_Per_Min <= 0) { return ""; }
	const mode = get_Active_XP_Weight_Mode();
	const mode_Lbl = mode === "level_relative"
		? "Level-Scaled (% of Level XP)"
		: (mode === "bracket_median" ? "Level-Bracket XP/min Normalized" : "Flat Exp Divisor");
	const lines = [
		"XP/min: " + Math.round(st.xp_Per_Min).toLocaleString() + " (" + st.pct_Level_Per_Min.toFixed(2) + "% of L" + row.level + "/min)"
	];
	if(st.bracket_Count > 0)
	{
		lines.push("Bracket (" + row.adventure_Tier + " L" + st.min_Lvl + "–" + st.max_Lvl + "): #" + st.rank + " of " + st.bracket_Count + " · " + st.ratio_To_Median.toFixed(2) + "× median (" + Math.round(st.median_XP_Per_Min).toLocaleString() + " XP/min)");
	}
	if(typeof get_Row_Hub_Proximity_Tooltip_Line === "function")
	{
		const prox_Line = get_Row_Hub_Proximity_Tooltip_Line(row);
		if(prox_Line) { lines.push(prox_Line); }
	}
	lines.push("XP Weight Mode: " + mode_Lbl);
	return lines.join("\n");
}

function update_XP_Weight_Mode_Control_Visibility()
{
	const mode = get_Active_XP_Weight_Mode();
	const flat_Row = document.getElementById("xp_Weight_Flat_Row");
	const rel_Row = document.getElementById("xp_Weight_Level_Rel_Row");
	const brk_Row = document.getElementById("xp_Weight_Bracket_Row");
	if(flat_Row) { flat_Row.style.display = (mode === "flat") ? "block" : "none"; }
	if(rel_Row) { rel_Row.style.display = (mode === "level_relative") ? "block" : "none"; }
	if(brk_Row) { brk_Row.style.display = (mode === "bracket_median") ? "block" : "none"; }
}

function on_XP_Weight_Mode_Changed()
{
	update_XP_Weight_Mode_Control_Visibility();
	rebuild_Level_Bracket_XP_Cache();
	update_Table_Columns("total_Weight, total_Weight_Over_Time");
	mark_State_Dirty();
}

function compute_Experience_Weight_For_Row(row)
{
	const xp = Number(row.total_Experience || 0);
	if(xp <= 0) { return 0; }
	const mode = get_Active_XP_Weight_Mode();
	if(mode === "level_relative")
	{
		if(!_cached_XP_Weight_Per_Lvl_El) { _cached_XP_Weight_Per_Lvl_El = document.getElementById("xp_Weight_Per_Level_Input"); }
		const w_Per_Lvl = Number((_cached_XP_Weight_Per_Lvl_El && _cached_XP_Weight_Per_Lvl_El.value) || 25);
		const lvl_Req = get_Level_XP_Requirement_For_Row(row);
		return (xp / lvl_Req) * w_Per_Lvl;
	}
	if(mode === "bracket_median")
	{
		if(!_cached_XP_Bracket_Med_W_El) { _cached_XP_Bracket_Med_W_El = document.getElementById("xp_Bracket_Median_Weight_Input"); }
		const med_W = Number((_cached_XP_Bracket_Med_W_El && _cached_XP_Bracket_Med_W_El.value) || 1);
		const st = get_Row_Level_Bracket_Stats(row);
		const t = Math.max(0.001, Number(row.total_Time || 0));
		if(st && st.median_XP_Per_Min > 0)
		{
			return st.ratio_To_Median * med_W * t;
		}
	}
	const div = Number(experience_Weight_Input_Box_Element ? experience_Weight_Input_Box_Element.value : 5000);
	return div > 0 ? (xp * (1 / div)) : 0;
}

function get_Proximity_Time_Rules()
{
	const def_Load = (typeof DDO_PROXIMITY_TIME_DEFAULTS !== "undefined") ? DDO_PROXIMITY_TIME_DEFAULTS.min_Per_Load : 0.15;
	const def_Walk = (typeof DDO_PROXIMITY_TIME_DEFAULTS !== "undefined") ? DDO_PROXIMITY_TIME_DEFAULTS.walk_Extra_Min : 0.15;
	const def_Recall_Sec = (typeof DDO_PROXIMITY_TIME_DEFAULTS !== "undefined") ? DDO_PROXIMITY_TIME_DEFAULTS.recall_Overhead_Sec : 6;
	const def_TP_Sec = (typeof DDO_PROXIMITY_TIME_DEFAULTS !== "undefined") ? DDO_PROXIMITY_TIME_DEFAULTS.teleport_Overhead_Sec : 6;
	const def_HoH_Sec = (typeof DDO_PROXIMITY_TIME_DEFAULTS !== "undefined") ? DDO_PROXIMITY_TIME_DEFAULTS.hall_Of_Heroes_Overhead_Sec : 25;
	let min_Per_Load = def_Load;
	let walk_Extra_Min = def_Walk;
	let recall_Overhead_Sec = def_Recall_Sec;
	let teleport_Overhead_Sec = def_TP_Sec;
	let hall_Of_Heroes_Overhead_Sec = def_HoH_Sec;
	const read_El_Num = (el, fallback) =>
	{
		if(!el) { return fallback; }
		const raw = String(el.value ?? "").trim();
		if(raw === "") { return fallback; }
		const v = Number(raw);
		return (Number.isFinite(v) && v >= 0) ? v : fallback;
	};
	if(typeof proximity_Min_Per_Load_Input_Box_Element !== "undefined") { min_Per_Load = read_El_Num(proximity_Min_Per_Load_Input_Box_Element, def_Load); }
	if(typeof proximity_Walk_Extra_Min_Input_Box_Element !== "undefined") { walk_Extra_Min = read_El_Num(proximity_Walk_Extra_Min_Input_Box_Element, def_Walk); }
	recall_Overhead_Sec = read_El_Num(document.getElementById("proximity_Recall_Overhead_Sec_Input"), def_Recall_Sec);
	teleport_Overhead_Sec = read_El_Num(document.getElementById("proximity_Teleport_Overhead_Sec_Input"), def_TP_Sec);
	hall_Of_Heroes_Overhead_Sec = read_El_Num(document.getElementById("proximity_HoH_Overhead_Sec_Input"), def_HoH_Sec);
	return {
		min_Per_Load: min_Per_Load,
		walk_Extra_Min: walk_Extra_Min,
		recall_Overhead_Sec: recall_Overhead_Sec,
		teleport_Overhead_Sec: teleport_Overhead_Sec,
		hall_Of_Heroes_Overhead_Sec: hall_Of_Heroes_Overhead_Sec
	};
}

function get_Proximity_Amortize_Mode()
{
	if(typeof proximity_Amortize_Mode_Select_Element !== "undefined" && proximity_Amortize_Mode_Select_Element)
	{
		const v = String(proximity_Amortize_Mode_Select_Element.value || "soft");
		if(v === "off" || v === "soft" || v === "full") { return v; }
	}
	return "soft";
}

function compute_Amortized_Proximity_Minutes(raw_Min, hub_Quest_Count, amortize_Mode)
{
	const raw = Math.max(0, Number(raw_Min || 0));
	const n = Math.max(1, Math.round(Number(hub_Quest_Count || 1)));
	if(raw <= 0 || amortize_Mode === "off" || n <= 1)
	{
		return { minutes: Number(raw.toFixed(2)), divisor: 1, label: "" };
	}
	if(amortize_Mode === "full")
	{
		return {
			minutes: Number((raw / n).toFixed(2)),
			divisor: n,
			label: "÷ " + n + " hub quests"
		};
	}
	const sqrt_N = Math.sqrt(n);
	return {
		minutes: Number((raw / sqrt_N).toFixed(2)),
		divisor: sqrt_N,
		label: "÷ √" + n + " (" + sqrt_N.toFixed(2) + ")"
	};
}

function get_Cluster_Density_Weight_Multiplier()
{
	if(!cluster_Density_Weight_Input_Box_Element) { return 0.5; }
	const raw = String(cluster_Density_Weight_Input_Box_Element.value ?? "").trim();
	if(raw === "") { return 0.5; }
	const v = Number(raw);
	return (Number.isFinite(v) && v >= 0) ? v : 0.5;
}

function get_Collectable_Estimator_Pct()
{
	const el = (typeof collectable_Estimator_Pct_Input_Box_Element !== "undefined" && collectable_Estimator_Pct_Input_Box_Element)
		? collectable_Estimator_Pct_Input_Box_Element
		: document.getElementById("collectable_Estimator_Pct_Input_Box");
	const raw = el ? Number(el.value) : 50;
	if(!Number.isFinite(raw)) { return 50; }
	return Math.max(0, Math.min(100, raw));
}

function get_Effective_Collectables(row)
{
	if(!row) { return 0; }
	if(row.collectables_Manual === true && row.collectables_Typical !== undefined && row.collectables_Typical !== null && Number.isFinite(Number(row.collectables_Typical)))
	{
		return Math.max(0, Number(row.collectables_Typical));
	}
	const max_Nodes = Math.max(0, Number(row.collectables || 0));
	const pct = get_Collectable_Estimator_Pct();
	return Number((max_Nodes * (pct / 100)).toFixed(1));
}

function on_Collectable_Estimator_Changed()
{
	if(table_Body_Loaded === true)
	{
		const col_Idx = column_Name_To_Array_Index.collectables;
		const pct = get_Collectable_Estimator_Pct();
		for(let i = 0; i < table_Body_Array.length; i++)
		{
			const row = table_Body_Array[i];
			const tr = table_Row_Elements[i];
			if(tr && col_Idx !== undefined && row.collectables_Manual !== true)
			{
				const max_Val = Math.max(0, Number(row.collectables || 0));
				if(max_Val > 0)
				{
					const td = tr.children[col_Idx];
					const val_Span = td ? td.querySelector(".col_Val_Text") : null;
					const btn = td ? td.firstElementChild : null;
					const eff_Val = get_Effective_Collectables(row);
					const eff_Str = Number.isInteger(eff_Val) ? String(eff_Val) : eff_Val.toFixed(1);
					if(val_Span) { val_Span.textContent = "~" + eff_Str; }
					if(btn) { btn.title = "Estimated Collectables: ~" + eff_Str + " of " + max_Val + " max nodes (" + pct + "% global estimator)\nClick to log your actual Typical & Max collectables"; }
				}
			}
			set_Total_Weight(i);
			set_Total_Weight_Over_Time(i);
		}
		filter_Table_Rows({ skip_Proximity_Rebuild: true });
		mark_State_Dirty();
	}
}

function get_Active_Platinum_Settings()
{
	const style = (typeof platinum_Loot_Style_Select_Element !== "undefined" && platinum_Loot_Style_Select_Element)
		? String(platinum_Loot_Style_Select_Element.value || "vendor")
		: "vendor";
	const haggle = (typeof platinum_Haggle_Input_Box_Element !== "undefined" && platinum_Haggle_Input_Box_Element)
		? Math.max(0, Math.min(200, Number(platinum_Haggle_Input_Box_Element.value || 0)))
		: 20;
	const weight_Per_10k = (typeof platinum_Weight_Input_Box_Element !== "undefined" && platinum_Weight_Input_Box_Element)
		? Math.max(0, Number(platinum_Weight_Input_Box_Element.value || 0))
		: 0;
	// DDO vendor formula: base sell = 10% of item base value; each point of Haggle adds +0.25% (so Haggle 20 = 15% = 1.5x base)
	const haggle_Mult = 1.0 + (haggle * 0.025);
	return { style: style, haggle: haggle, haggle_Mult: haggle_Mult, weight_Per_10k: weight_Per_10k };
}

function get_Quest_Chest_Extras(row)
{
	if(!row || typeof DDO_QUEST_CHEST_EXTRAS === "undefined" || !DDO_QUEST_CHEST_EXTRAS) { return null; }
	const rid = typeof get_Row_ID === "function" ? get_Row_ID(row) : (row.adventure_Tier + "::" + row.adventure_Name);
	return DDO_QUEST_CHEST_EXTRAS[rid] || null;
}

const DDO_LOCK_TIER_NAMES = [
	"Trivial", "Extremely Easy", "Very Easy", "Fairly Easy", "Slightly Easy",
	"Standard", "Slightly Hard", "Somewhat Hard", "Fairly Hard", "Very Hard", "Extremely Hard"
];

function compute_Calibrated_Open_Lock_DC(quest_Level, diff, tier_Num)
{
	const t = Math.max(0, Math.min(10, Math.round(Number(tier_Num))));
	if(t === 0) { return 1; }
	const L = Math.max(1, Number(quest_Level || 1));
	// Effective Quest Level (+0 Normal, +1 Hard, +2 Elite/Reaper) with shared T10 ceiling (2.60 * EffL + 8)
	// and unified tier constant (t - 2): T5 baselines (N: 1.40, H: 1.85, E: 2.20) interpolate linearly to T10 (2.60).
	const frac = (t - 5) / 5.0;
	const base_C = t - 2; // +3 at T5, +1 per tier up to +8 at T10
	if(diff === "Casual")
	{
		const n_Mult = 1.40 + (2.60 - 1.40) * frac;
		const n_DC = Math.max(1, Math.floor(n_Mult * L + base_C));
		return Math.max(1, Math.floor(n_DC * 0.75));
	}
	let eff_L = L;
	let m5 = 1.40;
	if(diff === "Normal" || diff === "Solo")
	{
		eff_L = L;
		m5 = 1.40;
	}
	else if(diff === "Hard")
	{
		eff_L = L + 1;
		m5 = 1.85;
	}
	else
	{
		// Elite and Reaper share identical Open Lock DCs in DDO
		eff_L = L + 2;
		m5 = 2.20;
	}
	const mult = m5 + (2.60 - m5) * frac;
	return Math.max(1, Math.floor(mult * eff_L + base_C));
}

function get_Quest_Lock_Display_Info(row, diff_Override = "")
{
	const ex = get_Quest_Chest_Extras(row);
	if(!ex)
	{
		return { locked_Chests: 0, dc_Short: "", dc_Detail: "", dc_Source: "", wiki_Url: "" };
	}
	const diff = diff_Override || (typeof get_Effective_Difficulty === "function" ? get_Effective_Difficulty(row) : "Elite");
	const lvl = Number((row && row.level) || ex.clvl || 1);
	const lc = Number(ex.lc || 0);
	const raw_DC = ex.ldc || null;
	const src = String(ex.ldcSrc || "");
	const url = String(ex.lurl || "");
	const lt = Array.isArray(ex.lt) && ex.lt.length >= 2 ? ex.lt : null;
	const lb = Array.isArray(ex.lb) && ex.lb.length >= 2 ? ex.lb : null;

	const fmt_Range = (a, b, prefix = "") => (a === b ? (prefix + a) : (prefix + a + "–" + b));
	const fmt_Wiki_Brk = (brk) =>
	{
		if(!Array.isArray(brk) || brk.length < 2) { return ""; }
		const lo = Number(brk[0] || 0), hi = Number(brk[1] || 0);
		if(lo > 0 && hi > 0) { return lo === hi ? String(lo) : (lo + "–" + hi); }
		if(lo > 0) { return "≥" + lo; }
		if(hi > 0) { return "≤" + hi; }
		return "";
	};

	const resolve_For_Diff = (d_Name) =>
	{
		const dk = d_Name === "Casual" ? "c" : (d_Name === "Normal" ? "n" : (d_Name === "Hard" ? "h" : "e"));
		let w_Brk = (raw_DC && typeof raw_DC === "object") ? raw_DC[dk] : null;
		// For Casual without explicit Casual data, fall back to Normal wiki only if no tier scaling model exists
		const has_Wiki_Obj = Boolean(raw_DC && typeof raw_DC === "object");

		// Compute model estimate if lb (legacy fixed DC) or lt (modern difficulty tier) is available
		let has_Model = false;
		let is_Fixed = false;
		let m_Lo = 0, m_Hi = 0;
		if(lb)
		{
			has_Model = true;
			is_Fixed = true;
			m_Lo = Number(lb[0]);
			m_Hi = Number(lb[1]);
		}
		else if(lt)
		{
			has_Model = true;
			m_Lo = compute_Calibrated_Open_Lock_DC(lvl, d_Name, lt[0]);
			m_Hi = compute_Calibrated_Open_Lock_DC(lvl, d_Name, lt[1]);
		}

		if(Array.isArray(w_Brk) && w_Brk.length >= 2)
		{
			const lo = Number(w_Brk[0] || 0), hi = Number(w_Brk[1] || 0);
			if(lo > 0 && hi > 0)
			{
				// Tight verified wiki bracket (<= 12 width) or no calibrated model -> show exact wiki value!
				if(!has_Model || (hi - lo) <= 12)
				{
					return { text: fmt_Range(lo, hi), source: "DDO Wiki", wiki_Note: "" };
				}
				// Wide wiki bracket + calibrated model -> clamp estimate cleanly inside the observed wiki bounds
				const c_Lo = Math.max(lo, Math.min(hi, m_Lo));
				const c_Hi = Math.max(c_Lo, Math.min(hi, m_Hi));
				return {
					text: fmt_Range(c_Lo, c_Hi, is_Fixed ? "" : "~"),
					source: is_Fixed ? "Fixed Lock DC (Wiki verified)" : "Difficulty-Scaled Estimate (Wiki-bounded)",
					wiki_Note: "Wiki " + fmt_Range(lo, hi)
				};
			}
			if(lo > 0 || hi > 0)
			{
				if(has_Model)
				{
					let c_Lo = m_Lo, c_Hi = m_Hi;
					if(lo > 0) { c_Lo = Math.max(lo, c_Lo); c_Hi = Math.max(lo, c_Hi); }
					if(hi > 0) { c_Hi = Math.min(hi, c_Hi); c_Lo = Math.min(c_Hi, c_Lo); }
					return {
						text: fmt_Range(c_Lo, c_Hi, is_Fixed ? "" : "~"),
						source: is_Fixed ? "Fixed Lock DC (Wiki-bounded)" : "Difficulty-Scaled Estimate (Wiki-bounded)",
						wiki_Note: "Wiki " + fmt_Wiki_Brk(w_Brk)
					};
				}
				return { text: fmt_Wiki_Brk(w_Brk), source: "DDO Wiki", wiki_Note: "" };
			}
		}

		if(has_Model)
		{
			if(is_Fixed)
			{
				return { text: fmt_Range(m_Lo, m_Hi), source: "Fixed Lock DC", wiki_Note: "" };
			}
			const t_Lbl = lt[0] === lt[1]
				? (DDO_LOCK_TIER_NAMES[lt[0]] || ("Tier " + lt[0]))
				: ((DDO_LOCK_TIER_NAMES[lt[0]] || ("Tier " + lt[0])) + "–" + (DDO_LOCK_TIER_NAMES[lt[1]] || ("Tier " + lt[1])));
			return { text: fmt_Range(m_Lo, m_Hi, "~"), source: "Scaled (" + t_Lbl + " Lock)", wiki_Note: "" };
		}

		// Fallback if wiki has other difficulties but not this one (and no model)
		if(has_Wiki_Obj)
		{
			const fb = raw_DC.e || raw_DC.h || raw_DC.n || raw_DC.c;
			const fb_Txt = fmt_Wiki_Brk(fb);
			if(fb_Txt) { return { text: fb_Txt, source: "DDO Wiki", wiki_Note: "" }; }
		}
		return null;
	};

	let dc_Short = "";
	let dc_Detail = "";
	let dc_Source = "";

	const active = resolve_For_Diff(diff);
	if(active && active.text)
	{
		const is_Est = active.text.charAt(0) === "~";
		const bare_Txt = is_Est ? active.text.slice(1) : active.text;
		dc_Short = (is_Est ? "~DC " : "DC ") + bare_Txt;
		const r_N = resolve_For_Diff("Normal");
		const r_H = resolve_For_Diff("Hard");
		const r_E = resolve_For_Diff("Elite");
		const parts = [];
		if(r_N && r_N.text) { parts.push("N: " + r_N.text); }
		if(r_H && r_H.text) { parts.push("H: " + r_H.text); }
		if(r_E && r_E.text) { parts.push("E/R: " + r_E.text); }
		const all_Same = r_N && r_H && r_E && (r_N.text === r_H.text && r_H.text === r_E.text);
		const breakdown = (parts.length > 0 && !all_Same) ? (" [" + parts.join(" / ") + "]") : (all_Same ? " [Fixed across difficulties]" : "");
		const w_Note = active.wiki_Note ? (" · " + active.wiki_Note) : "";
		dc_Detail = "Open Lock " + dc_Short + " (" + diff + ")" + breakdown + w_Note;
		dc_Source = active.source;
	}
	else if(typeof raw_DC === "string" && raw_DC.trim() !== "")
	{
		dc_Short = raw_DC;
		dc_Detail = "Open Lock " + raw_DC;
		dc_Source = src === "wiki" ? "DDO Wiki" : "Fixed Lock DC";
	}

	return {
		locked_Chests: lc,
		dc_Short: dc_Short,
		dc_Detail: dc_Detail,
		dc_Source: dc_Source,
		wiki_Url: url
	};
}

function compute_Row_Platinum_Breakdown(row)
{
	const cfg = get_Active_Platinum_Settings();
	const ex = get_Quest_Chest_Extras(row);
	const diff = typeof get_Effective_Difficulty === "function" ? get_Effective_Difficulty(row) : "Elite";
	// Higher difficulty bumps chest level (+1 Hard, +2 Elite/Reaper) slightly boosting coin/junk value
	const diff_Mult = diff === "Casual" ? 0.78 : (diff === "Normal" ? 0.90 : (diff === "Hard" ? 1.0 : (diff === "Reaper" ? 1.16 : 1.10)));

	let coin = ex ? Number(ex.coin || 0) : 0;
	let end_Coin = ex ? Number(ex.endC || 0) : 0;
	let gem = ex ? Number(ex.gem || 0) : 0;
	let junk_0 = ex ? Number(ex.jnk0 || 0) : 0;
	if(!ex)
	{
		const L = Math.max(1, Math.min(37, Number(row && row.level || 5)));
		coin = Math.round((15 + L * L * 3.1) * 2);
		end_Coin = Math.round(25 + L * L * 4.2);
		gem = Math.round((35 + L * L * 5.6) * 2);
		junk_0 = Math.round((55 + L * L * 11.5) * 2);
	}
	coin = Math.round(coin * diff_Mult);
	end_Coin = Math.round(end_Coin * diff_Mult);
	gem = Math.round(gem * diff_Mult * cfg.haggle_Mult);

	let junk = 0;
	let style_Label = "Loot & Vendor Junk";
	if(cfg.style === "none")
	{
		gem = 0;
		junk = 0;
		style_Label = "Coins & End Reward Only";
	}
	else if(cfg.style === "gems")
	{
		junk = 0;
		style_Label = "Coins + Gems Only";
	}
	else if(cfg.style === "decon")
	{
		// Cannith Crafting Essence market value equivalent (~1.35x base vendor trash)
		junk = Math.round(junk_0 * diff_Mult * 1.35);
		style_Label = "Loot & Cannith Deconstruct";
	}
	else
	{
		junk = Math.round(junk_0 * diff_Mult * cfg.haggle_Mult);
		style_Label = "Loot & Vendor Junk";
	}
	const total_Plat = Math.max(0, coin + end_Coin + gem + junk);
	const lock_Info = get_Quest_Lock_Display_Info(row, diff);
	return {
		total_Plat: total_Plat,
		coin_Plat: coin,
		end_Plat: end_Coin,
		gem_Plat: gem,
		junk_Plat: junk,
		style: cfg.style,
		style_Label: style_Label,
		haggle: cfg.haggle,
		named_Chests: ex ? Number(ex.nc || 0) : 0,
		generic_Chests: ex ? Number(ex.gc || 0) : 0,
		total_Chests: ex ? Number(ex.tot || 1) : 2,
		src: ex ? String(ex.src || "est") : "est",
		ingredients: (ex && Array.isArray(ex.ing)) ? ex.ing : [],
		locked_Chests: lock_Info.locked_Chests,
		lock_Info: lock_Info
	};
}

function set_Row_Platinum(adventure_Index)
{
	const row = table_Body_Array[adventure_Index];
	if(!row) { return; }
	const bd = compute_Row_Platinum_Breakdown(row);
	row.average_Platinum = bd.total_Plat;
	row._platinum_Breakdown = bd;
	if(table_Body_Loaded === true && column_Name_To_Array_Index.average_Platinum !== undefined)
	{
		const tr = table_Row_Elements[adventure_Index];
		const td = tr && tr.children[column_Name_To_Array_Index.average_Platinum];
		if(td && typeof build_Platinum_Cell_HTML === "function")
		{
			td.innerHTML = build_Platinum_Cell_HTML(row);
		}
	}
}

function on_Platinum_Economy_Settings_Changed()
{
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		set_Row_Platinum(i);
	}
	update_Table_Columns("total_Weight, total_Weight_Over_Time");
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function compute_Base_Weight_Without_Proximity(row)
{
	const patron_Extra = Number(patron_Extra_Favor_Weights.get(row.patron) || 0);
	const item_Custom_Weight = Number(row._expected_Item_Custom_Weight || 0);
	const xp_Weight = compute_Experience_Weight_For_Row(row);
	const rxp_Div = Number(reaper_Experience_Weight_Input_Box_Element.value);
	const fav_Div = Number(favor_Weight_Input_Box_Element.value);
	const col_Div = Number(collectable_Weight_Input_Box_Element.value);
	const sxp_Div = Number(sentient_Experience_Weight_Input_Box_Element.value);
	const plat_Wt_Per_10k = (typeof platinum_Weight_Input_Box_Element !== "undefined" && platinum_Weight_Input_Box_Element)
		? Math.max(0, Number(platinum_Weight_Input_Box_Element.value || 0))
		: 0;
	const eff_Collectables = get_Effective_Collectables(row);
	return (
		xp_Weight
		+ (rxp_Div > 0 ? (row.reaper_Experience * (1 / rxp_Div)) : 0)
		+ (row.available_Favor * ((fav_Div > 0 ? (1 / fav_Div) : 0) + patron_Extra))
		+ (col_Div > 0 ? (eff_Collectables * (1 / col_Div)) : 0)
		+ (sxp_Div > 0 ? (row.average_Sentient_Experience * (1 / sxp_Div)) : 0)
		+ (row.average_Reaper_Fragments * Number(reaper_Fragment_Weight_Input_Box_Element.value))
		+ (plat_Wt_Per_10k > 0 ? ((Number(row.average_Platinum || 0) / 10000.0) * plat_Wt_Per_10k) : 0)
		+ (row.custom_Weight * Number(custom_Weight_Multiplier_Input_Box_Element.value))
		+ item_Custom_Weight
	);
}

function set_Total_Weight(adventure_Index)	//Sets the total weight in the array based on the constituent parts of the array and appropriate multipliers
{
	const row = table_Body_Array[adventure_Index];
	const base_Weight = compute_Base_Weight_Without_Proximity(row);
	row._base_Weight_No_Proximity = base_Weight;
	const cluster_Score = (row._hub_Cluster_Score !== undefined) ? Number(row._hub_Cluster_Score) : 0;
	// Duration-neutral cluster bonus: scale by (base_Time / 10m) so short 1–3m quests don't get 5–10x Δ(W/T) inflation over 15m quests in the same hub
	const row_Base_T = Number((row.base_Time && row.base_Time[active_Timing_Profile_Name]) || (row.base_Time && row.base_Time.Default) || 10);
	const dur_Scale = Math.max(0.15, Math.min(2.5, (row_Base_T > 0 ? row_Base_T : 10) / 10));
	const cluster_Weight = cluster_Score * get_Cluster_Density_Weight_Multiplier() * dur_Scale;
	row.total_Weight = Number((base_Weight + cluster_Weight).toFixed(3));
	if(table_Body_Loaded === true)
	{
		table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.total_Weight].textContent = row.total_Weight;
	}
}

function update_Base_Time_To_Active_Timing_Profile(adventure_Index)
{
	if(table_Body_Loaded === true)
	{
		table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.base_Time].textContent = table_Body_Array[adventure_Index].base_Time[active_Timing_Profile_Name];
	}
}

function get_Active_Travel_Time_Mode()
{
	if(typeof travel_Time_Mode_Select_Element !== "undefined" && travel_Time_Mode_Select_Element)
	{
		const v = String(travel_Time_Mode_Select_Element.value || "hybrid");
		if(v === "hybrid" || v === "dynamic" || v === "exact") { return v; }
	}
	return "hybrid";
}

let _hub_Baked_Door_Min_Map = null;
function get_Hub_Baked_Door_Minutes(quest_Name)
{
	if(!quest_Name) { return null; }
	const q_LC = String(quest_Name).toLowerCase();
	if(typeof DDO_HUB_MAP_MANIFEST !== "undefined" && DDO_HUB_MAP_MANIFEST && DDO_HUB_MAP_MANIFEST.door_Min && DDO_HUB_MAP_MANIFEST.door_Min[q_LC] !== undefined)
	{
		const mv = Number(DDO_HUB_MAP_MANIFEST.door_Min[q_LC]);
		if(Number.isFinite(mv)) { return mv; }
	}
	if(_hub_Baked_Door_Min_Map === null && typeof DDO_HUB_MAP_DATA !== "undefined")
	{
		_hub_Baked_Door_Min_Map = new Map();
		const hubs = Object.keys(DDO_HUB_MAP_DATA);
		for(let h = 0; h < hubs.length; h++)
		{
			const hd = DDO_HUB_MAP_DATA[hubs[h]];
			if(!hd || !Array.isArray(hd.quests)) { continue; }
			for(let q = 0; q < hd.quests.length; q++)
			{
				const qObj = hd.quests[q];
				if(qObj && qObj.name && Number.isFinite(Number(qObj.door_Min)))
				{
					const k = String(qObj.name).toLowerCase();
					const dm = Number(qObj.door_Min);
					if(!_hub_Baked_Door_Min_Map.has(k) || dm < _hub_Baked_Door_Min_Map.get(k))
					{
						_hub_Baked_Door_Min_Map.set(k, dm);
					}
				}
			}
		}
	}
	if(!_hub_Baked_Door_Min_Map) { return null; }
	const v = _hub_Baked_Door_Min_Map.get(q_LC);
	return v !== undefined ? v : null;
}

function get_Row_Hub_Door_Time(row)
{
	if(!row) { return 0; }
	if(row.hub_Door_Time !== undefined && row.hub_Door_Time !== null && Number.isFinite(Number(row.hub_Door_Time)))
	{
		return Math.max(0, Number(row.hub_Door_Time));
	}
	const baked_Door = get_Hub_Baked_Door_Minutes(row.adventure_Name);
	if(baked_Door !== null)
	{
		return Math.max(0, baked_Door);
	}
	const base = (typeof BASE_ROWS_BY_ID !== "undefined" && typeof get_Row_ID === "function") ? BASE_ROWS_BY_ID.get(get_Row_ID(row)) : null;
	if(base && base.travel_Time && base.travel_Time.Default !== undefined)
	{
		return Math.max(0, Number(base.travel_Time.Default));
	}
	return Math.max(0, Number((row.travel_Time && row.travel_Time.Default !== undefined) ? row.travel_Time.Default : 0));
}

function get_Row_Measured_Travel_Time(row)
{
	if(!row || !row.travel_Time) { return 0; }
	const v = row.travel_Time[active_Timing_Profile_Name] !== undefined
		? row.travel_Time[active_Timing_Profile_Name]
		: (row.travel_Time.Default !== undefined ? row.travel_Time.Default : 0);
	return Math.max(0, Number(v || 0));
}

function get_Row_Effective_Travel_Parts(row)
{
	const mode = get_Active_Travel_Time_Mode();
	const measured = get_Row_Measured_Travel_Time(row);
	const door = get_Row_Hub_Door_Time(row);
	const prox = Number(row._proximity_Minutes || 0);
	if(mode === "exact")
	{
		return { mode: mode, base_Shown: measured, prox_Added: 0, effective_Travel: measured, measured: measured, door: door, raw_Prox: prox };
	}
	if(mode === "dynamic")
	{
		return { mode: mode, base_Shown: door, prox_Added: prox, effective_Travel: door + prox, measured: measured, door: door, raw_Prox: prox };
	}
	return { mode: mode, base_Shown: measured, prox_Added: prox, effective_Travel: measured + prox, measured: measured, door: door, raw_Prox: prox };
}

function format_Travel_Time_Cell_HTML(row)
{
	const parts = get_Row_Effective_Travel_Parts(row);
	const base_HTML = "<span class = \"travel_Base_Editable\" contenteditable = \"true\">" + parts.base_Shown + "</span>";
	if(parts.prox_Added > 0.001)
	{
		const prox_Disp = Number(parts.prox_Added.toFixed(2));
		const add_Tip = row._proximity_Time_Detail || ("Proximity transit: +~" + prox_Disp + " min");
		return base_HTML + "<span class = \"travel_Prox_Addition\" contenteditable = \"false\" title = \"" + escape_HTML_Attribute(add_Tip) + "\"> + ~" + prox_Disp + "</span>";
	}
	return base_HTML;
}

function build_Travel_Time_Cell_Tooltip(row)
{
	const parts = get_Row_Effective_Travel_Parts(row);
	const mode_Names = {
		hybrid: "Hybrid (Measured + Proximity)",
		dynamic: "Dynamic Estimate (Hub Door + Proximity)",
		exact: "Exact Measured Route Only (Proximity excluded)"
	};
	const from_Txt = row.travel_Measured_From ? (" (timed from " + row.travel_Measured_From + ")") : "";
	const lines = [
		"Mode: " + (mode_Names[parts.mode] || parts.mode),
		"Measured Route Travel (" + active_Timing_Profile_Name + "): " + parts.measured + "m" + from_Txt,
		"Hub-Door Estimate: " + parts.door + "m" + (parts.mode === "dynamic" ? " (click number to edit)" : "")
	];
	if(row._proximity_Time_Detail)
	{
		lines.push(row._proximity_Time_Detail);
	}
	lines.push("Effective Travel Time: " + Number(parts.effective_Travel.toFixed(2)) + " min");
	return lines.join("\n");
}

function update_Travel_Time_To_Active_Timing_Profile(adventure_Index)
{
	if(table_Body_Loaded === true && table_Row_Elements[adventure_Index])
	{
		const td = table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.travel_Time];
		if(td)
		{
			const edit_Span = td.querySelector(".travel_Base_Editable");
			if(!edit_Span || document.activeElement !== edit_Span)
			{
				td.innerHTML = format_Travel_Time_Cell_HTML(table_Body_Array[adventure_Index]);
			}
			td.dataset.lazyTip = "travel_Time";
			if(td.title) { td.title = ""; }
		}
	}
}

function build_Total_Time_Cell_Tooltip(row, est_Base_T, travel_T, prox_T)
{
	const b = Number(Number(est_Base_T || 0).toFixed(2));
	const t = Number(Number(travel_T || 0).toFixed(2));
	const p = Number(Number(prox_T || 0).toFixed(2));
	const mode = get_Active_Travel_Time_Mode();
	const tr_Lbl = mode === "dynamic" ? "Hub-Door" : (mode === "exact" ? "Measured Route" : "Travel");
	const parts = ["Base: " + b + "m", tr_Lbl + ": " + t + "m"];
	if(p > 0)
	{
		parts.push("Proximity: ~" + p + "m" + (row._optimal_Loads !== null && row._optimal_Loads !== undefined ? (" (" + row._optimal_Loads + "L)") : ""));
	}
	return parts.join(" + ") + " = " + row.total_Time + "m";
}

function set_Total_Time(adventure_Index)
{
	const row = table_Body_Array[adventure_Index];
	const base_T = Number(row.base_Time[active_Timing_Profile_Name] || 0);
	const parts = get_Row_Effective_Travel_Parts(row);
	const slowdown_Per_Level = Math.max(0, Number((underlevel_Time_Slowdown_Input_Box_Element && underlevel_Time_Slowdown_Input_Box_Element.value) || 0)) / 100;
	const under_Levels = Math.max(0, Number(row.level) - get_Effective_Level(row));
	const est_Base_T = base_T * (1 + (under_Levels * slowdown_Per_Level));
	row._base_Time_No_Proximity = Math.max(Number((est_Base_T + parts.base_Shown).toFixed(3)), .001);
	row.total_Time = Math.max(Number((est_Base_T + parts.effective_Travel).toFixed(3)), .001);
	row._tt_Tip_Parts = [est_Base_T, parts.base_Shown, parts.prox_Added];
	if(table_Body_Loaded === true && table_Row_Elements[adventure_Index])
	{
		const td = table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.total_Time];
		if(td)
		{
			td.textContent = row.total_Time;
			// Build tooltip lazily on hover instead of formatting 969 strings per pass
			td.dataset.lazyTip = "total_Time";
			if(td.title) { td.title = ""; }
		}
	}
}

function set_Total_Weight_Over_Time(adventure_Index)	//Sets the total weight over time in the array based on the total weight and time
{
	const row = table_Body_Array[adventure_Index];
	row.total_Weight_Over_Time = Number((row.total_Weight / row.total_Time).toFixed(3));
	if(table_Body_Loaded === true)
	{
		const td = table_Row_Elements[adventure_Index].children[column_Name_To_Array_Index.total_Weight_Over_Time];
		td.textContent = row.total_Weight_Over_Time;
		// Lazy hover tooltip avoids 969x bracket scans & 1,938x toLocaleString() calls per pass!
		td.dataset.lazyTip = "wt";
		if(td.title) { td.title = ""; }
	}
}

function refresh_Timing_Columns_For_All_Rows()
{
	if(table_Body_Loaded === false)
	{
		return;
	}
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		update_Base_Time_To_Active_Timing_Profile(i);
		update_Travel_Time_To_Active_Timing_Profile(i);
		set_Total_Time(i);
		set_Total_Weight_Over_Time(i);
	}
	filter_Table_Rows();
}

function switch_Active_Timing_Profile()
{
	active_Timing_Profile_Name = active_Timing_Profile_Dropdown_Element.value;
	rename_Timing_Profile_Name_Input_Box_Element.value = active_Timing_Profile_Name;
	refresh_Timing_Columns_For_All_Rows();
}

function apply_Timing_Profile_Formula(source_Value, multiplier, addition, minimum, maximum)
{
	let calculated_Value = (Number(source_Value) * Number(multiplier)) + Number(addition);
	calculated_Value = Math.max(Number(minimum), calculated_Value);
	calculated_Value = Math.min(Number(maximum), calculated_Value);
	return Number(calculated_Value.toFixed(3));
}

function create_Timing_Profile()
{
	let new_Profile_Name = new_Timing_Profile_Name_Input_Box_Element.value;
	if(new_Profile_Name.trim() === "")
	{
		window.alert("The timing profile name must contain at least one non-space character.");
		return;
	}
	if(timing_Profile_Names.includes(new_Profile_Name) === true)
	{
		window.alert("A timing profile with that name already exists- please choose a unique timing profile name.");
		return;
	}
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		table_Body_Array[i].base_Time[new_Profile_Name] = apply_Timing_Profile_Formula(table_Body_Array[i].base_Time[new_Timing_Profile_Source_Dropdown_Element.value], new_Timing_Profile_Base_Time_Multiplier_Input_Box_Element.value, new_Timing_Profile_Base_Time_Addition_Input_Box_Element.value, new_Timing_Profile_Base_Time_Minimum_Input_Box_Element.value, new_Timing_Profile_Base_Time_Maximum_Input_Box_Element.value);
		table_Body_Array[i].travel_Time[new_Profile_Name] = apply_Timing_Profile_Formula(table_Body_Array[i].travel_Time[new_Timing_Profile_Source_Dropdown_Element.value], new_Timing_Profile_Travel_Time_Multiplier_Input_Box_Element.value, new_Timing_Profile_Travel_Time_Addition_Input_Box_Element.value, new_Timing_Profile_Travel_Time_Minimum_Input_Box_Element.value, new_Timing_Profile_Travel_Time_Maximum_Input_Box_Element.value);
	}
	timing_Profile_Names.push(new_Profile_Name);
	active_Timing_Profile_Name = new_Profile_Name;
	populate_Timing_Profile_Dropdown_Options();
	new_Timing_Profile_Name_Input_Box_Element.value = "";
	refresh_Timing_Columns_For_All_Rows();
	mark_State_Dirty();
}

function rename_Active_Timing_Profile()
{
	let new_Profile_Name = rename_Timing_Profile_Name_Input_Box_Element.value;
	if(new_Profile_Name.trim() === "")
	{
		window.alert("The timing profile name must contain at least one non-space character.");
		return;
	}
	if(new_Profile_Name === active_Timing_Profile_Name)
	{
		return;
	}
	if(timing_Profile_Names.includes(new_Profile_Name) === true)
	{
		window.alert("A timing profile with that name already exists- please choose a unique timing profile name.");
		return;
	}
	let old_Profile_Name = active_Timing_Profile_Name;
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		table_Body_Array[i].base_Time[new_Profile_Name] = table_Body_Array[i].base_Time[old_Profile_Name];
		table_Body_Array[i].travel_Time[new_Profile_Name] = table_Body_Array[i].travel_Time[old_Profile_Name];
		delete table_Body_Array[i].base_Time[old_Profile_Name];
		delete table_Body_Array[i].travel_Time[old_Profile_Name];
	}
	timing_Profile_Names[timing_Profile_Names.indexOf(old_Profile_Name)] = new_Profile_Name;
	active_Timing_Profile_Name = new_Profile_Name;
	populate_Timing_Profile_Dropdown_Options();
	refresh_Timing_Columns_For_All_Rows();
	mark_State_Dirty();
}

function delete_Active_Timing_Profile()
{
	if(timing_Profile_Names.length <= 1)
	{
		window.alert("At least one timing profile must remain.");
		return;
	}
	if(window.confirm("Click 'Okay' to confirm you would like to delete all Base Times and Travel Times associated with " + active_Timing_Profile_Name + ".") === true)
	{
		let profile_Name_To_Delete = active_Timing_Profile_Name;
		for(let i = 0; i < table_Body_Array.length; i++)
		{
			delete table_Body_Array[i].base_Time[profile_Name_To_Delete];
			delete table_Body_Array[i].travel_Time[profile_Name_To_Delete];
		}
		timing_Profile_Names.splice(timing_Profile_Names.indexOf(profile_Name_To_Delete), 1);
		active_Timing_Profile_Name = timing_Profile_Names[0];
		populate_Timing_Profile_Dropdown_Options();
		refresh_Timing_Columns_For_All_Rows();
		mark_State_Dirty();
	}
}

function update_Table_Columns(column_Names)
{
	const cols = column_Names.split(", ");
	let do_Opt = false, do_XP = false, do_RXP = false, do_Weight = false, do_WT = false;
	for(let i = 0; i < cols.length; i++)
	{
		if(cols[i] === "optional_Objectives") { do_Opt = true; }
		else if(cols[i] === "total_Experience") { do_XP = true; }
		else if(cols[i] === "reaper_Experience") { do_RXP = true; }
		else if(cols[i] === "total_Weight") { do_Weight = true; }
		else if(cols[i] === "total_Weight_Over_Time") { do_WT = true; }
	}
	if(do_Weight) { rebuild_Level_Bracket_XP_Cache(); }
	// Single fused pass over all rows (eliminates 3-5 separate full-table passes)
	for(let j = 0; j < table_Body_Array.length; j++)
	{
		if(do_Opt)
		{
			const opts = table_Body_Array[j].optional_Objectives;
			for(let k = 0; k < opts.length; k++)
			{
				set_Optional_Objective_Parameter(j, k, "experience");
			}
		}
		if(do_XP) { set_Total_Experience(j); }
		if(do_RXP) { set_Reaper_Experience(j); }
		if(do_Weight) { set_Total_Weight(j); }
		if(do_WT) { set_Total_Weight_Over_Time(j); }
	}
	if(table_Body_Loaded === true)
	{
		filter_Table_Rows();
	}
}

function n_Choose_k(n, k)
{
	if(k < 0 || k > n)
	{
		return 0;
	}
	if(k === 0 || k === n)
	{
		return 1;
	}
	const m = Math.min(k, n - k);
	let res = 1;
	for(let i = 1; i <= m; i++)
	{
		res = (res * (n - m + i)) / i;
	}
	return res;
}

// Exact per-quest End Reward offer mechanics (single-run independent appearance rate + Nth-completion repeat list).
// Modes: "full" (100% full list every run), "independent" (each named item rolls p_Std independently, with p_Rep every repeat_Every runs).
const DDO_END_REWARD_PROFILES = {
	// Guaranteed 100% full list every completion
	"Heyton's Rest": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "Full reward list offered every completion" },
	"Necromancer's Doom": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "Full reward list offered every completion" },
	"Redemption": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "Full reward list offered every completion" },
	"Sacrifices": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "Full reward list offered every completion" },
	"Stopping the Sahuagin": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "Full reward list offered every completion" },
	"The Cannith Crystal": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "Full reward list offered every completion" },
	"The Collaborator": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "Full reward list offered every completion" },
	"The Storehouse's Secret": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "Full reward list offered every completion" },
	"Misery's Peak": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "Full reward list offered every completion" },
	"A Lesson in Deception": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "All 3 named items offered every completion" },
	"Army of Shadow": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "All 3 named items offered every completion" },
	"Friends in Low Places": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "All 3 named items offered every completion" },
	"The Thrill of the Hunt": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "All 3 named items offered every completion" },
	"Through a Mirror Darkly": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "Full named armor list offered every completion" },
	"A Break In the Ice": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "All 3 named items offered every completion" },
	"Breaking the Ranks": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "All 3 named items offered every completion" },
	"Lines of Supply": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "All 3 named items offered every completion" },
	"The Tracker's Trap": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "All 3 named items offered every completion" },
	"What Goes Up": { mode: "full", p_Std: 1, repeat_Every: 1, p_Rep: 1, note: "All 3 named items offered every completion" },

	// Independent 50% per-item appearance + 100% guaranteed full list on every 3rd completion
	"Venn's Trail: Venn's Fate": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Each item rolls 50% per turn-in; 100% full list every 3rd completion" },
	"Halls of Shan-To-Kor": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Each item rolls 50% per turn-in; 100% full list every 3rd completion" },
	"Endgame: The Archbishop's Fate": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Each item rolls 50% per turn-in; 100% full list every 3rd completion" },
	"The Last Move: Yarkuch's Last Stand": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Each item rolls 50% per turn-in; 100% full list every 3rd completion" },
	"The Sanctum: Church of the Fury": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Each item rolls 50% per turn-in; 100% full list every 3rd completion" },
	"The Gate Chamber": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Each item rolls 50% per turn-in; 100% full list every 3rd completion" },
	"Thrall of the Necromancer": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Each item rolls 50% per turn-in (Voice of the Master 100%); full list every 3rd completion" },
	"The Claw of Vulkoor": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Each named item rolls 50% per turn-in; 100% full list every 3rd completion" },
	"Fathom the Depths": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Each named item rolls 50% per turn-in; 100% full list every 3rd completion" },
	"Into the Deep": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Each named item rolls 50% per turn-in; 100% full list every 3rd completion" },
	"The Last Stand": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Each named item rolls 50% per turn-in; 100% full list every 3rd completion" },
	"In The Flesh": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Each named item rolls 50% per turn-in; 100% full list every 3rd completion" },
	"Eyes of Stone": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Each chain item rolls 50% per turn-in; 100% full list every 3rd completion" },
	"Acute Delirium": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Each chain item rolls 50% per turn-in; 100% full list every 3rd completion" },
	"The Tide Turns": { mode: "independent", p_Std: 0.67, repeat_Every: 3, p_Rep: 1.0, note: "Each named item rolls 67% per turn-in; 100% full list every 3rd completion" },

	// Sharn Syndicate & Three-Barrel Cove partial named end rewards
	"Dirty Laundry": { mode: "independent", p_Std: 0.25, repeat_Every: 0, p_Rep: 0, note: "Partial random list; ~25% chance per named item" },
	"Repossession": { mode: "independent", p_Std: 0.25, repeat_Every: 0, p_Rep: 0, note: "Partial random list; ~25% chance per named item" },
	"Stand Your Ground": { mode: "independent", p_Std: 0.50, repeat_Every: 3, p_Rep: 1.0, note: "Sharn Syndicate chain: 50% per Nicked item; 100% full list every 3rd completion" },
	"Brood of Flame": { mode: "independent", p_Std: 0.10, repeat_Every: 3, p_Rep: 1.0, note: "Each Scoundrel item rolls 10% per turn-in; 100% full list every 3rd completion" },
	"The Stones Run Red": { mode: "independent", p_Std: 0.10, repeat_Every: 3, p_Rep: 1.0, note: "Each Scoundrel item rolls 10% per turn-in; 100% full list every 3rd completion" },
	"The Legend of Two-Toed Tobias": { mode: "independent", p_Std: 0.10, repeat_Every: 3, p_Rep: 1.0, note: "Each Scoundrel item rolls 10% per turn-in; 100% full list every 3rd completion" },
	"Old Grey Garl": { mode: "independent", p_Std: 0.10, repeat_Every: 3, p_Rep: 1.0, note: "Each Scoundrel item rolls 10% per turn-in; 100% full list every 3rd completion" },
	"The Scoundrel's Run": { mode: "independent", p_Std: 0.10, repeat_Every: 3, p_Rep: 1.0, note: "Each Scoundrel item rolls 10% per turn-in; 100% full list every 3rd completion" },
	"Ghost of a Chance": { mode: "independent", p_Std: 0.10, repeat_Every: 0, p_Rep: 0, note: "Each named item rolls 10% per turn-in" },
	"Prove Your Worth": { mode: "independent", p_Std: 0.10, repeat_Every: 0, p_Rep: 0, note: "Each named item rolls 10% per turn-in" },

	// Inspired Quarter / Dreaming Dark & Classic Raids (20th list)
	"The Mindsunder": { mode: "independent", p_Std: 0.22, repeat_Every: 3, p_Rep: 1.0, note: "Shards roll ~22% (Discs ~3%) per run; expanded guaranteed list every 3rd completion" },
	"The Dreaming Dark": { mode: "independent", p_Std: 0.25, repeat_Every: 3, p_Rep: 0.55, note: "Shards ~25%, Discs ~3%, Ioun Stones ~1% per run; boosted list every 3rd completion" },
	"The Chronoscope": { mode: "independent", p_Std: 0.50, repeat_Every: 20, p_Rep: 1.0, note: "Each Heroic raid item rolls 50% per turn-in; full list every 20th completion" }
};

function get_End_Reward_Profile(row)
{
	if(!row || !row.adventure_Name) { return null; }
	const p = DDO_END_REWARD_PROFILES[row.adventure_Name];
	return p || null;
}

function compute_End_Reward_Expected_Runs(p_Std, repeat_Every, p_Rep)
{
	const p = Math.max(0, Math.min(1, Number(p_Std || 0)));
	const R = Math.max(0, Math.floor(Number(repeat_Every || 0)));
	const q = Math.max(0, Math.min(1, Number(p_Rep || 0)));
	if(R <= 1 || q <= p)
	{
		return p > 0 ? (1 / p) : Infinity;
	}
	if(p <= 0 && q <= 0) { return Infinity; }
	// Exact cycle expectation over runs 1..R (runs 1..R-1 succeed with prob p; run R succeeds with prob q)
	const q_Miss = Math.pow(1 - p, R - 1);
	let e_Cycle = 0;
	for(let t = 1; t < R; t++)
	{
		e_Cycle += t * Math.pow(1 - p, t - 1) * p;
	}
	e_Cycle += R * q_Miss * q;
	const miss_All = q_Miss * (1 - q);
	if(miss_All >= 0.999999) { return Infinity; }
	return (e_Cycle + R * miss_All) / (1 - miss_All);
}

function get_End_Reward_Stats(end_Items, end_Rate, end_Choices, quest_Row = null)
{
	const n = end_Items.length;
	const rate = Math.min(1, Number(end_Rate || 0));
	if(n === 0 || rate <= 0)
	{
		return { avg_SXP: 0, k: 0, n: n, is_Full_List: true, mode: "full", p_Std: 0, p_Eff: 0, repeat_Every: 0, p_Rep: 0, profile_Note: "", get_Item_Chance: function() { return 0; }, get_Item_Std_Chance: function() { return 0; }, get_Item_Expected_Runs: function() { return Infinity; } };
	}

	const prof = get_End_Reward_Profile(quest_Row);
	if(prof && prof.mode === "independent")
	{
		const p_Std = Math.max(0, Math.min(1, prof.p_Std));
		const R = Number(prof.repeat_Every || 0);
		const p_Rep = Number(prof.p_Rep || 0);
		const p_Eff = (R > 1 && p_Rep > 0) ? (((R - 1) * p_Std + p_Rep) / R) : p_Std;
		const avg_Offered = Math.max(1, Number((n * p_Std).toFixed(1)));
		let max_SXP = 0;
		let sum_SXP = 0;
		for(let i = 0; i < n; i++)
		{
			const sxp = get_Item_Sentient_Experience(end_Items[i]);
			if(sxp > max_SXP) { max_SXP = sxp; }
			sum_SXP += sxp;
		}
		// Probability at least 1 named item appears on a standard run = 1 - (1 - p_Std)^n
		const p_Any_Named = 1 - Math.pow(1 - p_Std, n);
		const avg_Single_SXP = n > 0 ? (sum_SXP / n) : 0;
		const expected_SXP = ((R > 1 && p_Rep >= 0.99) ? (((R - 1) * p_Any_Named * avg_Single_SXP + max_SXP) / R) : (p_Any_Named * avg_Single_SXP));
		return {
			avg_SXP: Number(expected_SXP.toFixed(2)),
			k: avg_Offered,
			n: n,
			is_Full_List: false,
			mode: "independent",
			p_Std: p_Std,
			p_Eff: p_Eff,
			repeat_Every: R,
			p_Rep: p_Rep,
			profile_Note: prof.note || "",
			get_Item_Chance: function(item)
			{
				if(item && /Voice of the Master/i.test(String(item.item_Name || ""))) { return 1; }
				return p_Eff;
			},
			get_Item_Std_Chance: function(item)
			{
				if(item && /Voice of the Master/i.test(String(item.item_Name || ""))) { return 1; }
				return p_Std;
			},
			get_Item_Expected_Runs: function(item)
			{
				if(item && /Voice of the Master/i.test(String(item.item_Name || ""))) { return 1; }
				return compute_End_Reward_Expected_Runs(p_Std, R, p_Rep);
			}
		};
	}

	const raw_K = Number(end_Choices || 0);
	const is_Full_List = !(raw_K > 0 && raw_K < n);
	const k = is_Full_List ? n : Math.max(1, Math.floor(raw_K));

	let total_Weight = 0;
	let weighted_SXP = 0;
	let weights_Equal = true;
	const first_W = Number(end_Items[0].drop_Table_Weight || 1);
	const sxp_List = new Array(n);
	for(let i = 0; i < n; i++)
	{
		const w = Number(end_Items[i].drop_Table_Weight || 1);
		const sxp = get_Item_Sentient_Experience(end_Items[i]);
		sxp_List[i] = sxp;
		total_Weight += w;
		weighted_SXP += sxp * w;
		if(w !== first_W)
		{
			weights_Equal = false;
		}
	}

	let expected_SXP = 0;
	if(is_Full_List)
	{
		expected_SXP = Math.max(...sxp_List) * rate;
	}
	else if(k === 1)
	{
		expected_SXP = (total_Weight > 0 ? (weighted_SXP / total_Weight) : 0) * rate;
	}
	else if(weights_Equal && n <= 30)
	{
		const sorted_Desc = sxp_List.slice().sort((a, b) => b - a);
		const denom = n_Choose_k(n, k);
		let sum = 0;
		for(let i = 0; i <= n - k; i++)
		{
			sum += sorted_Desc[i] * (n_Choose_k(n - 1 - i, k - 1) / denom);
		}
		expected_SXP = sum * rate;
	}
	else
	{
		expected_SXP = (total_Weight > 0 ? (weighted_SXP / total_Weight) : 0) * rate;
	}

	const get_Ch = function(item)
	{
		if(is_Full_List)
		{
			return rate;
		}
		const w = Number((item && item.drop_Table_Weight) || 1);
		return total_Weight > 0 ? (rate * Math.min(1, k * (w / total_Weight))) : 0;
	};

	return {
		avg_SXP: Number(expected_SXP.toFixed(2)),
		k: k,
		n: n,
		is_Full_List: is_Full_List,
		mode: is_Full_List ? "full" : "subset",
		p_Std: is_Full_List ? rate : (rate * (k / n)),
		p_Eff: is_Full_List ? rate : (rate * (k / n)),
		repeat_Every: (prof && prof.repeat_Every) ? prof.repeat_Every : 0,
		p_Rep: (prof && prof.p_Rep) ? prof.p_Rep : 0,
		profile_Note: (prof && prof.note) ? prof.note : (is_Full_List ? "Full reward list offered every completion" : ("Offers " + k + " of " + n + " items")),
		get_Item_Chance: get_Ch,
		get_Item_Std_Chance: get_Ch,
		get_Item_Expected_Runs: function(item)
		{
			const c = get_Ch(item);
			return c > 0 ? (1 / c) : Infinity;
		}
	};
}

function get_Item_Sentient_Experience(item)
{
	if(!item)
	{
		return 0;
	}
	const meta = get_Dat_Item_Meta(item);
	if(meta && meta.sxp !== undefined)
	{
		return Number(meta.sxp);
	}
	if(item.item_Type !== "Named_Equipment")
	{
		return 0;
	}
	const ml = Number(item.item_Minimum_Level || (meta && meta.ml) || 0);
	if(ml <= 0)
	{
		return 0;
	}
	if(ml <= 20)
	{
		return ml;
	}
	else if(ml <= 27)
	{
		return ml * 5;
	}
	return ml * 10;
}

const SENTIENT_CHANNEL_DEFS = [
	{ suffix: "_Named_Item_Chance", label: "Named Item", table: "Named_Item_Drop", uses_Bonus: true },
	{ suffix: "_Rare_Item_Upgrade_Chance", label: "Rare Upgrade", table: "Rare_Item_Drop", uses_Bonus: false },
	{ suffix: "_Extra_Item_Chance", label: "Extra Item", table: "Extra_Item_Drop", uses_Bonus: false },
	{ suffix: "_Extra_Item_2_Chance", label: "Extra Item 2", table: "Extra_Item_Drop_2", uses_Bonus: false },
	{ suffix: "_Extra_Item_3_Chance", label: "Extra Item 3", table: "Extra_Item_Drop_3", uses_Bonus: false },
	{ suffix: "_Ingredient_Chance", label: "Ingredient", table: "Ingredient_Drop", uses_Bonus: false },
	{ suffix: "_Ingredient_2_Chance", label: "Ingredient 2", table: "Ingredient_Drop_2", uses_Bonus: false },
	{ suffix: "_Filigree_Chance", label: "Filigree", table: "Filigree_Drop", uses_Bonus: false },
	{ suffix: "_Creature_Companion_Chance", label: "Companion", table: "Creature_Companion_Drop", uses_Bonus: false }
];

// Single authoritative chest-channel rate evaluator shared by calculations.js, render.js, and planners.js!
// Applies exact .dat 5-difficulty rates, PostAdder (+1 / 0 / -1), Rare sub-table splits, unrepresented-item coverage (rep),
// and legacy [Non-Mythic | Mythic] split ratios (mySplit).
function evaluate_Chest_Channel(row, chest_Name, ch_Def, diff, bonus, chest_Props = null)
{
	const cp = chest_Props || (row && row.chest_Properties) || {};
	const ch_Rec = get_Dat_Chest_Record(row, chest_Name);
	const dat_Ch = (ch_Rec && ch_Rec.ch) ? (ch_Rec.ch[ch_Def.table] || null) : null;
	const d_Idx = get_Dat_Diff_Index(diff);

	let raw_Base = 0;
	let pa = 0;
	let eff_Gate = 0;
	let rare_Frac = 0;
	let rep = 1.0;
	let can_Reaper = false;
	let my_Split = 0;
	let from_Dat = false;

	if(dat_Ch && Array.isArray(dat_Ch.r))
	{
		from_Dat = true;
		raw_Base = Number(dat_Ch.r[d_Idx] || 0);
		pa = Number(dat_Ch.pa || 0);
		const cap = raw_Base > 1.001 ? Math.ceil(raw_Base) : 1;
		if(raw_Base <= 0)
		{
			eff_Gate = 0;
		}
		else if(pa > 0)
		{
			eff_Gate = Math.min(cap, Math.max(0, raw_Base + bonus));
		}
		else if(pa < 0)
		{
			eff_Gate = Math.max(0, Math.min(cap, raw_Base - bonus));
		}
		else
		{
			eff_Gate = raw_Base;
		}
		rare_Frac = dat_Ch.rare !== undefined ? Number(dat_Ch.rare) : 0;
		rep = dat_Ch.rep !== undefined ? Number(dat_Ch.rep) : 1.0;
		can_Reaper = dat_Ch.reap === 1;
		my_Split = (Array.isArray(dat_Ch.mySplit) && dat_Ch.mySplit[d_Idx] !== undefined) ? Number(dat_Ch.mySplit[d_Idx]) : 0;
	}
	else
	{
		const base_Rate = Number(cp[chest_Name + ch_Def.suffix] || 0);
		if(base_Rate <= 0)
		{
			return { active: false, from_Dat: false, raw_Base: 0, eff_Gate: 0, pool_Chance: 0, pa: 0, rare_Frac: 0, rep: 1, can_Reaper: false, my_Split: 0 };
		}
		raw_Base = ch_Def.uses_Bonus ? scale_Named_Item_Rate_For_Difficulty(base_Rate, diff) : base_Rate;
		pa = ch_Def.uses_Bonus ? 1 : 0;
		eff_Gate = (raw_Base > 0 && pa > 0) ? Math.min(1, raw_Base + bonus) : Math.min(1, raw_Base);
		rare_Frac = Math.min(1, Number(cp[chest_Name + "_Rare_Item_Upgrade_Chance"] || 0));
		can_Reaper = (ch_Def.table === "Named_Item_Drop" || ch_Def.table === "Rare_Item_Drop");
	}

	let pool_Chance = eff_Gate;
	if(ch_Def.table === "Named_Item_Drop")
	{
		pool_Chance = eff_Gate * (1 - rare_Frac) * rep;
	}
	else if(ch_Def.table === "Rare_Item_Drop")
	{
		if(from_Dat)
		{
			pool_Chance = eff_Gate * rare_Frac * rep;
		}
		else
		{
			const named_Base = scale_Named_Item_Rate_For_Difficulty(Number(cp[chest_Name + "_Named_Item_Chance"] || 0), diff);
			const named_Eff = named_Base > 0 ? Math.min(1, named_Base + bonus) : 0;
			pool_Chance = named_Eff * rare_Frac;
		}
	}
	else
	{
		pool_Chance = eff_Gate * rep;
	}

	return {
		active: (from_Dat ? (raw_Base > 0 || eff_Gate > 0) : (eff_Gate > 0)),
		from_Dat: from_Dat,
		raw_Base: raw_Base,
		eff_Gate: eff_Gate,
		pool_Chance: Math.max(0, pool_Chance),
		pa: pa,
		rare_Frac: rare_Frac,
		rep: rep,
		can_Reaper: can_Reaper,
		my_Split: my_Split
	};
}

function prettify_Bonus_Roll_Label(row, raw_Label)
{
	const lbl = String(raw_Label || "Bonus Roll");
	const pack = String((row && row.adventure_Pack) || "");
	if(lbl.indexOf("Bonus Equipment Pool") === 0)
	{
		if(pack === "Fables of the Feywild")
		{
			if(lbl.indexOf("ML 5") !== -1) { return "Ferrocrystal Weapon (Heroic ML 5)"; }
			if(lbl.indexOf("ML 29") !== -1) { return "Legendary Ferrocrystal Weapon (ML 29)"; }
		}
		if(pack === "The Temple of Elemental Evil")
		{
			return "ToEE Elemental Weapon Pool (Heroic ML 4)";
		}
		if(lbl.indexOf("ML 1,") !== -1)
		{
			return "Rare Cosmetic / Bonus Pool (1%)";
		}
	}
	return lbl;
}

// Evaluates expansion-wide unlisted bonus rolls (Minor Artifacts, Modern/Sharn Filigrees + 5% 1k SXP Gem,
// Fallen Age / Duergarcraft / Shining Reliquary / Ferrocrystal weapon pools) from DAT_CHEST_RATES[key].bonus.
function evaluate_Chest_Bonus_Rolls(row, chest_Name, diff, bonus)
{
	const ch_Rec = get_Dat_Chest_Record(row, chest_Name);
	if(!ch_Rec || !Array.isArray(ch_Rec.bonus) || ch_Rec.bonus.length === 0)
	{
		return [];
	}
	const d_Idx = get_Dat_Diff_Index(diff);
	const out = [];
	for(let i = 0; i < ch_Rec.bonus.length; i++)
	{
		const b = ch_Rec.bonus[i];
		const raw_Base = (Array.isArray(b.r) && b.r[d_Idx] !== undefined) ? Number(b.r[d_Idx]) : 0;
		if(raw_Base <= 0) { continue; }
		const pa = Number(b.pa || 0);
		const eff_Rate = pa > 0
			? Math.min(1, Math.max(0, raw_Base + bonus))
			: (pa < 0 ? Math.max(0, Math.min(1, raw_Base - bonus)) : raw_Base);
		out.push({
			label: prettify_Bonus_Roll_Label(row, b.label),
			kind: b.kind || "bonus",
			raw_Base: raw_Base,
			eff_Rate: eff_Rate,
			pa: pa,
			sxp: Number(b.sxp || 0),
			rf: Number(b.rf || 0),
			can_Reaper: b.reap === 1,
			sharn: b.sharn === 1
		});
	}
	return out;
}

// Exact conditional share of each item within a bucket (handles per-chest .dat weights AND legacy Mythic-omitted items like Jack Jibbers!)
function get_Item_Share_In_Bucket(bucket, item_Index, my_Split)
{
	if(!bucket || bucket.total_Weight <= 0) { return 0; }
	const w = bucket.weights[item_Index];
	if(w <= 0) { return 0; }
	if(my_Split > 0 && bucket.has_MyEats && bucket.non_Omitted_Weight > 0)
	{
		const is_Omitted = bucket.my_Eats[item_Index];
		if(is_Omitted)
		{
			return (1 - my_Split) * (w / bucket.total_Weight);
		}
		return ((1 - my_Split) * (w / bucket.total_Weight)) + (my_Split * (w / bucket.non_Omitted_Weight));
	}
	return w / bucket.total_Weight;
}

function get_Row_Chest_Buckets(row)
{
	const items = row.available_Items || [];
	if(row._chest_Buckets && row._chest_Buckets_Item_Count === items.length)
	{
		return row._chest_Buckets;
	}
	const chest_Map = new Map();
	const end_Items = [];
	for(let i = 0; i < items.length; i++)
	{
		const it = items[i];
		const drops = it.drops_From;
		const tables = it.drop_Table;
		const key = it.item_Link ? get_Item_Short_Key(it.item_Link) : "";
		const sxp = get_Item_Sentient_Experience(it);
		for(let j = 0; j < drops.length; j++)
		{
			const df = drops[j];
			if(df === "End_Reward_Selection")
			{
				end_Items.push(it);
				continue;
			}
			let entry = chest_Map.get(df);
			if(!entry)
			{
				let opt_Idx = -1;
				if(df.indexOf("Optional") !== -1)
				{
					const parsed = Number(df.split("Optional")[1]);
					if(Number.isFinite(parsed) && parsed >= 0) { opt_Idx = parsed; }
				}
				entry = { name: df, opt_Idx: opt_Idx, by_Table: new Map(), dat_Rec: get_Dat_Chest_Record(row, df) };
				chest_Map.set(df, entry);
			}
			const ch_Ov = (entry.dat_Rec && entry.dat_Rec.items && key) ? (entry.dat_Rec.items[key] || null) : null;
			const w = (ch_Ov && ch_Ov.w !== undefined) ? Number(ch_Ov.w) : Number(it.drop_Table_Weight || 1);
			const my_Eats = Boolean(ch_Ov && ch_Ov.myEats === 1);
			const rf = get_Item_Reaper_Fragment_Yield(it, row, df);
			for(let t = 0; t < tables.length; t++)
			{
				const tbl = tables[t];
				let bucket = entry.by_Table.get(tbl);
				if(!bucket)
				{
					bucket = {
						items: [], keys: [], weights: [], sxps: [], rfs: [], my_Eats: [],
						total_Weight: 0, non_Omitted_Weight: 0, has_MyEats: false,
						weighted_SXP: 0, weighted_RF: 0
					};
					entry.by_Table.set(tbl, bucket);
				}
				bucket.items.push(it);
				bucket.keys.push(key);
				bucket.weights.push(w);
				bucket.sxps.push(sxp);
				bucket.rfs.push(rf);
				bucket.my_Eats.push(my_Eats);
				bucket.total_Weight += w;
				if(my_Eats) { bucket.has_MyEats = true; }
				else { bucket.non_Omitted_Weight += w; }
				bucket.weighted_SXP += sxp * w;
				bucket.weighted_RF += rf * w;
			}
		}
	}
	const built = { chests: Array.from(chest_Map.values()), end_Items: end_Items };
	row._chest_Buckets = built;
	row._chest_Buckets_Item_Count = items.length;
	return built;
}

// Filters exact 3-step consecutive "(level L) / (level L+1) / (level L+2)" Normal/Hard/Elite item variants
// (Gianthold, Shadowfell, Druid's Deep, High Road, etc.) down to ONLY the active difficulty's dropping tier!
function get_Difficulty_Filtered_Bucket(bucket, diff)
{
	if(!bucket || !bucket.items || bucket.items.length < 3) { return bucket; }
	if(bucket._has_Diff_Variants === false) { return bucket; }
	const tier_Key = (diff === "Casual" || diff === "Normal") ? "N" : (diff === "Hard" ? "H" : "E");
	if(bucket._by_Diff && bucket._by_Diff[tier_Key]) { return bucket._by_Diff[tier_Key]; }

	// Detect exact 3-step consecutive (level L, L+1, L+2) triplets by base item name
	const groups = new Map();
	const item_Parsed = new Array(bucket.items.length);
	for(let i = 0; i < bucket.items.length; i++)
	{
		const nm = String(bucket.items[i].item_Name || "");
		const m = nm.match(/^(.*?)\s*\(level (\d+)\)$/);
		if(m)
		{
			const base = m[1].trim();
			const ml = Number(m[2]);
			item_Parsed[i] = { base: base, ml: ml };
			let arr = groups.get(base);
			if(!arr) { arr = []; groups.set(base, arr); }
			arr.push(ml);
		}
		else
		{
			item_Parsed[i] = null;
		}
	}
	const triplet_Target_ML = new Map();
	groups.forEach((mls, base) =>
	{
		const uniq = Array.from(new Set(mls)).sort((a, b) => a - b);
		if(uniq.length === 3 && (uniq[1] - uniq[0]) === 1 && (uniq[2] - uniq[1]) === 1)
		{
			const target = tier_Key === "N" ? uniq[0] : (tier_Key === "H" ? uniq[1] : uniq[2]);
			triplet_Target_ML.set(base, target);
		}
	});
	if(triplet_Target_ML.size === 0)
	{
		bucket._has_Diff_Variants = false;
		return bucket;
	}
	bucket._has_Diff_Variants = true;
	if(!bucket._by_Diff) { bucket._by_Diff = {}; }

	const fb = {
		items: [], keys: [], weights: [], sxps: [], rfs: [], my_Eats: [],
		total_Weight: 0, non_Omitted_Weight: 0, has_MyEats: false,
		weighted_SXP: 0, weighted_RF: 0, filtered_Variants: true, variant_Tier: tier_Key
	};
	for(let i = 0; i < bucket.items.length; i++)
	{
		const p = item_Parsed[i];
		if(p && triplet_Target_ML.has(p.base) && p.ml !== triplet_Target_ML.get(p.base))
		{
			continue;
		}
		const w = bucket.weights[i];
		const my_Eats = bucket.my_Eats[i];
		fb.items.push(bucket.items[i]);
		fb.keys.push(bucket.keys[i]);
		fb.weights.push(w);
		fb.sxps.push(bucket.sxps[i]);
		fb.rfs.push(bucket.rfs[i]);
		fb.my_Eats.push(my_Eats);
		fb.total_Weight += w;
		if(my_Eats) { fb.has_MyEats = true; }
		else { fb.non_Omitted_Weight += w; }
		fb.weighted_SXP += bucket.sxps[i] * w;
		fb.weighted_RF += bucket.rfs[i] * w;
	}
	bucket._by_Diff[tier_Key] = fb;
	return fb;
}

function set_Sentient_Experience(adventure_Index, skip_DOM_Update = false)
{
	const row = table_Body_Array[adventure_Index];
	const prev_SXP = row.average_Sentient_Experience;
	const prev_Frags = row.average_Reaper_Fragments;
	row.average_Sentient_Experience = 0;
	row._expected_Item_Custom_Weight = 0;
	const chest_Props = row.chest_Properties || {};
	const buckets = get_Row_Chest_Buckets(row);
	const diff = get_Effective_Difficulty(row);
	const bonus = get_Total_Named_Item_Bonus(row);
	const reaper_Eligible = is_Quest_Reaper_Eligible(row);
	const reaper_Hit_Rate = reaper_Eligible ? get_Reaper_Bonus_Drop_Rate(row) : 0;

	let expected_Reaper_Fragments = 0;
	const rf_Lines = [];
	const suppress_Ransacked_Chests = Boolean(zero_Loot_When_Ransacked_Checkbox_Element && zero_Loot_When_Ransacked_Checkbox_Element.checked && get_Quest_Ransack_Info(row).is_Ransacked);

	if(!suppress_Ransacked_Chests && buckets.chests.length > 0)
	{
		const opts = row.optional_Objectives || [];
		for(let ci = 0; ci < buckets.chests.length; ci++)
		{
			const ch_Entry = buckets.chests[ci];
			if(ch_Entry.opt_Idx >= 0)
			{
				if(ch_Entry.opt_Idx >= opts.length || opts[ch_Entry.opt_Idx].included !== true) { continue; }
			}
			const chest_Name = ch_Entry.name;
			let chest_RF = 0;
			let chest_Has_NonReap_Named = false;
			let chest_Avg_Yield_Sum = 0;
			let chest_Avg_Yield_Prob = 0;
			for(let c = 0; c < SENTIENT_CHANNEL_DEFS.length; c++)
			{
				const ch = SENTIENT_CHANNEL_DEFS[c];
				const raw_B = ch_Entry.by_Table.get(ch.table);
				const b = raw_B ? get_Difficulty_Filtered_Bucket(raw_B, diff) : null;
				if(!b || b.total_Weight <= 0) { continue; }
				const ev = evaluate_Chest_Channel(row, chest_Name, ch, diff, bonus, chest_Props);
				if(!ev.active || ev.pool_Chance <= 0) { continue; }

				let ch_SXP = 0;
				let ch_RF = 0;
				let ch_Custom = 0;
				const b_Items = b.items;
				if(ev.my_Split > 0 && b.has_MyEats && b.non_Omitted_Weight > 0)
				{
					for(let k = 0; k < b_Items.length; k++)
					{
						const share = get_Item_Share_In_Bucket(b, k, ev.my_Split);
						ch_SXP += b.sxps[k] * share;
						if(reaper_Hit_Rate > 0 && ev.can_Reaper && b.rfs[k] > 0)
						{
							ch_RF += b.rfs[k] * share;
						}
						const cv = get_Item_Effective_Custom_Value(b_Items[k]);
						if(cv !== 0) { ch_Custom += cv * share; }
					}
				}
				else
				{
					ch_SXP = b.weighted_SXP / b.total_Weight;
					if(reaper_Hit_Rate > 0 && ev.can_Reaper && b.weighted_RF > 0)
					{
						ch_RF = b.weighted_RF / b.total_Weight;
					}
					for(let k = 0; k < b_Items.length; k++)
					{
						const cv = get_Item_Effective_Custom_Value(b_Items[k]);
						if(cv !== 0) { ch_Custom += cv * (b.weights[k] / b.total_Weight); }
					}
				}

				row.average_Sentient_Experience += ch_SXP * ev.pool_Chance;
				if(reaper_Hit_Rate > 0)
				{
					if(ev.can_Reaper && ch_RF > 0)
					{
						const add_RF = ch_RF * ev.pool_Chance * reaper_Hit_Rate;
						expected_Reaper_Fragments += add_RF;
						chest_RF += add_RF;
						chest_Avg_Yield_Sum += ch_RF * ev.pool_Chance;
						chest_Avg_Yield_Prob += ev.pool_Chance;
					}
					else if(ch.table === "Named_Item_Drop" && !ev.can_Reaper)
					{
						chest_Has_NonReap_Named = true;
					}
				}
				if(ch_Custom !== 0)
				{
					row._expected_Item_Custom_Weight += ch_Custom * ev.pool_Chance;
				}
			}

			// Add unlisted expansion-wide bonus rolls (Minor Artifacts, Filigree 5% 1k SXP Gems, Fallen Age / Duergarcraft weapons)
			const bonus_Rolls = evaluate_Chest_Bonus_Rolls(row, chest_Name, diff, bonus);
			for(let bi = 0; bi < bonus_Rolls.length; bi++)
			{
				const br = bonus_Rolls[bi];
				if(br.sxp > 0)
				{
					row.average_Sentient_Experience += br.sxp * br.eff_Rate;
				}
				if(reaper_Hit_Rate > 0 && br.can_Reaper && br.rf > 0)
				{
					const add_BRF = br.rf * br.eff_Rate * reaper_Hit_Rate;
					expected_Reaper_Fragments += add_BRF;
					chest_RF += add_BRF;
					chest_Avg_Yield_Sum += br.rf * br.eff_Rate;
					chest_Avg_Yield_Prob += br.eff_Rate;
				}
			}

			if(reaper_Hit_Rate > 0)
			{
				const nice_Ch = (typeof get_Chest_Display_Name === "function") ? get_Chest_Display_Name(chest_Name, row).full : chest_Name.replace(/_/g, " ");
				if(chest_RF > 0)
				{
					const avg_Y = chest_Avg_Yield_Prob > 0 ? (chest_Avg_Yield_Sum / chest_Avg_Yield_Prob).toFixed(2) : "0";
					rf_Lines.push("• " + nice_Ch + ": " + chest_RF.toFixed(4) + " frags (avg " + avg_Y + " frags/Reaper hit)");
				}
				else if(chest_Has_NonReap_Named)
				{
					rf_Lines.push("• " + nice_Ch + ": 0 frags (no Reaper bonuses)");
				}
			}
		}
	}

	const end_Items = buckets.end_Items;
	if(end_Items.length > 0)
	{
		const end_Stats = get_End_Reward_Stats(end_Items, chest_Props.end_Reward_Item_Chance, chest_Props.end_Reward_Choices, row);
		row.average_Sentient_Experience += end_Stats.avg_SXP;
		let best_End_Val = 0;
		for(let k = 0; k < end_Items.length; k++)
		{
			const cv = get_Item_Effective_Custom_Value(end_Items[k]);
			if(cv !== 0)
			{
				best_End_Val = Math.max(best_End_Val, cv * end_Stats.get_Item_Chance(end_Items[k]));
			}
		}
		row._expected_Item_Custom_Weight += best_End_Val;
	}

	row.average_Sentient_Experience = Number((row.average_Sentient_Experience).toFixed(3));
	row.average_Reaper_Fragments = reaper_Eligible ? Number((expected_Reaper_Fragments).toFixed(4)) : 0;
	if(!reaper_Eligible)
	{
		row._reaper_Frags_Tooltip = "Reaper Fragments: 0 (not running Reaper difficulty / not Reaper-eligible)";
	}
	else if(suppress_Ransacked_Chests)
	{
		row._reaper_Frags_Tooltip = "Reaper Fragments: 0 (chest ransacked — 7+ runs in last 7 days)";
	}
	else
	{
		const sk = get_Preferred_Reaper_Level(row);
		const hit_Pct = Math.round(reaper_Hit_Rate * 100);
		const tip_Parts = [
			"Expected Reaper Forge Fragments: " + row.average_Reaper_Fragments,
			"Reaper Hit Chance (R" + sk + "): " + hit_Pct + "% (1% base + " + sk + "% skulls)",
			"Crunch Yield: 2.0/hit (standard slot) · 0.75/hit (Weapons/Orbs/Trinkets/Named Runearms & certain Helms) · 0 (ML ≤ 2, Quivers, non-crunchable items, or non-Reaper chests)"
		];
		if(rf_Lines.length > 0) { tip_Parts.push(...rf_Lines); }
		else if(row.average_Reaper_Fragments === 0) { tip_Parts.push("• No Reaper-crunchable chest drops (ML ≤ 2, End-Reward only, or pre-Reaper chest)"); }
		row._reaper_Frags_Tooltip = tip_Parts.join("\n");
	}

	if(skip_DOM_Update !== true && table_Body_Loaded === true && table_Row_Elements[adventure_Index])
	{
		const tr = table_Row_Elements[adventure_Index];
		if(row.average_Sentient_Experience !== prev_SXP)
		{
			tr.children[column_Name_To_Array_Index.average_Sentient_Experience].textContent = row.average_Sentient_Experience;
		}
		const rf_Td = tr.children[column_Name_To_Array_Index.average_Reaper_Fragments];
		if(rf_Td)
		{
			if(row.average_Reaper_Fragments !== prev_Frags)
			{
				rf_Td.textContent = row.average_Reaper_Fragments;
			}
			rf_Td.dataset.lazyTip = "reaper_Frags";
			if(rf_Td.title) { rf_Td.title = ""; }
		}
		// Compute a lightweight fingerprint so unchanged rows skip full chest/item innerHTML rebuilds!
		const opts_Arr = row.optional_Objectives || [];
		let opt_Bits = 0;
		for(let oi = 0; oi < opts_Arr.length && oi < 30; oi++) { if(opts_Arr[oi] && opts_Arr[oi].included) { opt_Bits |= (1 << oi); } }
		const rk_Cnt = suppress_Ransacked_Chests ? 7 : 0;
		const loot_Sig = diff + "|" + bonus + "|" + reaper_Hit_Rate + "|" + rk_Cnt + "|" + opt_Bits + "|" + row.average_Sentient_Experience + "|" + row.average_Reaper_Fragments + "|" + (typeof loot_Display_Settings !== "undefined" ? (loot_Display_Settings.item_Grouping + loot_Display_Settings.max_Visible_Items + (loot_Display_Settings.show_Drop_Pct ? 1 : 0)) : "") + "|" + (typeof ITEM_TOOLTIPS !== "undefined" ? 1 : 0);
		const loot_Changed = (row._last_Loot_DOM_Sig !== loot_Sig);
		if(loot_Changed)
		{
			row._last_Loot_DOM_Sig = loot_Sig;
			const cp_Col = column_Name_To_Array_Index.chest_Properties;
			if(column_Properties[cp_Col] && column_Properties[cp_Col].visible === false)
			{
				tr._chest_Dirty = true;
			}
			else
			{
				tr.children[cp_Col].innerHTML = render_Chest_Properties_HTML(row);
				tr._chest_Dirty = false;
			}
			const ai_Col = column_Name_To_Array_Index.available_Items;
			if(ai_Col !== undefined && (row.available_Items && row.available_Items.length > 0))
			{
				if(column_Properties[ai_Col] && column_Properties[ai_Col].visible === false)
				{
					lazy_Column_Needs_Hydration.add(ai_Col);
				}
				else if(tr.children[ai_Col] && typeof build_Available_Items_Cell_HTML === "function")
				{
					tr.children[ai_Col].innerHTML = build_Available_Items_Cell_HTML(row);
				}
			}
		}
	}
}

function set_Total_Sentient_Experience_For_All_Rows()
{
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		set_Sentient_Experience(i);
		set_Total_Weight(i);
		set_Total_Weight_Over_Time(i);
	}
	filter_Table_Rows();
}