/* Application bootstrap: wires profiles, base snapshot, Monster Manual, item registry, dynamic filters, sparse state overlay, table render, overlays, and IndexedDB sync */
init_Profiles_Registry();
init_Monster_Manual_Registry();
capture_Base_Snapshot();
populate_Dynamic_Filter_Sections();
populate_Filter_Preset_Dropdown();
generate_Table_Headers();
const _boot_State_Status = load_User_State();
if(typeof init_Auto_Save_Preference === "function") { init_Auto_Save_Preference(); }
let _set_Bonus_Index_Built_Once = false;

function _finish_App_Bootstrap(skip_IDB_Check)
{
	build_Items_Registry();
	generate_Initial_Table();
	if(Object.keys(monster_Manual_Uniques_This_Life).length === 0 && (table_Body_Array.some(r => r.completed === true) || recent_Completions.length > 0))
	{
		estimate_MM_Uniques_From_Life_History(true);
	}
	init_Shared_Item_Tooltip();
	init_Item_Value_Popover();
	init_Row_Action_Controls();
	if(typeof init_Experience_Modifiers_Popover === "function") { init_Experience_Modifiers_Popover(); }
	init_Monster_Kills_Popover();
	if(typeof init_Monster_Kills_Column_Observer === "function") { init_Monster_Kills_Column_Observer(); }
	if(typeof init_Collectables_Popover === "function") { init_Collectables_Popover(); }
	if(typeof init_Quest_Tags_Popover === "function") { init_Quest_Tags_Popover(); }
	render_Last_Completed_Bar(0);
	if(typeof render_Guide_Filter_Controls === "function")
	{
		seed_Builtin_Sample_Guides_If_Empty();
		render_Guide_Filter_Controls();
		render_Active_Guide_Route_Drawer();
		if(guide_Sort_Active && get_Active_Quest_Guide())
		{
			apply_Guide_Sort_To_Table();
		}
		check_URL_For_Shared_Guide();
	}
	if(typeof init_Global_Keyboard_Shortcuts === "function") { init_Global_Keyboard_Shortcuts(); }
	if(typeof update_Undo_Button_UI === "function") { update_Undo_Button_UI(); }
	if(typeof update_XP_Weight_Mode_Control_Visibility === "function") { update_XP_Weight_Mode_Control_Visibility(); }
	if(typeof build_Set_Bonus_Index === "function" && typeof ITEM_TOOLTIPS !== "undefined")
	{
		build_Set_Bonus_Index();
		_set_Bonus_Index_Built_Once = true;
	}
	if(typeof populate_Proximity_Hub_Dropdown === "function") { populate_Proximity_Hub_Dropdown(); }
	if(typeof sync_Travel_Access_Status_Hint === "function") { sync_Travel_Access_Status_Hint(); }
	if(typeof sync_Travel_Map_Summary_Label === "function") { sync_Travel_Map_Summary_Label(); }
	if(typeof rebuild_Hub_Proximity_Cache === "function") { rebuild_Hub_Proximity_Cache(); }
	if(typeof init_View_Mode_UI === "function") { init_View_Mode_UI(); }
	if(typeof sync_Map_Quick_Audit_UI === "function") { sync_Map_Quick_Audit_UI(); }
	window.addEventListener("resize", update_Sticky_Header_Offset);
	if(!skip_IDB_Check) { hydrate_From_IndexedDB_If_Newer(); }
	if(autocomplete_Adventures_On_Exit_Checkbox_Element && autocomplete_Adventures_On_Exit_Checkbox_Element.checked && location_Retrieval_Interval_ID === "")
	{
		toggle_Location_Retrieval();
	}
}

if(_boot_State_Status === "idb_pending" && typeof load_User_State_From_IDB === "function")
{
	let _idb_Boot_Done = false;
	const _run_Once = function(idb_State)
	{
		if(_idb_Boot_Done) { return; }
		_idb_Boot_Done = true;
		if(idb_State && typeof idb_State === "object")
		{
			apply_User_State_To_App(idb_State);
			check_And_Show_Data_Update_Banner(idb_State);
		}
		_finish_App_Bootstrap(true);
	};
	const _idb_Guard = setTimeout(function() { _run_Once(null); }, 2000);
	load_User_State_From_IDB().then(function(st) { clearTimeout(_idb_Guard); _run_Once(st); }).catch(function() { clearTimeout(_idb_Guard); _run_Once(null); });
}
else
{
	_finish_App_Bootstrap(false);
}
window.addEventListener("load", function()
{
	if(!_set_Bonus_Index_Built_Once && typeof build_Set_Bonus_Index === "function")
	{
		build_Set_Bonus_Index();
		_set_Bonus_Index_Built_Once = true;
	}
	if(typeof sync_View_Mode_Quick_Bar === "function") { sync_View_Mode_Quick_Bar(); }
	if(typeof ITEM_TOOLTIPS !== "undefined" && ((contains_Phrases_Input_Box_Element && contains_Phrases_Input_Box_Element.value.trim() !== "") || (does_Not_Contain_Phrases_Input_Box_Element && does_Not_Contain_Phrases_Input_Box_Element.value.trim() !== "") || (typeof active_Set_Bonus_Filter !== "undefined" && active_Set_Bonus_Filter)))
	{
		filter_Table_Rows();
	}
});
