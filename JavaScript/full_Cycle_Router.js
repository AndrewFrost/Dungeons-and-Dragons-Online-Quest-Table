/* Full-Cycle Reincarnation Route Engine, 3-Zone Airship Buff & Service Scheduler, Two-Tier Inventory/Favor-Bag Pressure & Multi-Pass Hub Extractor */

const FULL_CYCLE_DEFAULTS = {
	life_Type: 3,                     // 1 = 1st Life, 2 = 2nd Life, 3 = 3rd+ Life
	ideal_Level_Offset: 2,            // Peak XP & speed at character_Level = base_Level + 2
	allow_Level_Banking: true,        // Hold 1 banked level to finish strong (L-2) hub clusters
	gear_Swap_Levels: "5, 10, 15, 20, 29, 32",
	airship_Buff_Hours: 5.0,          // 3.0h to 5.0h in 0.5h (30-min) increments
	airship_Buff_Refresh_Sec: 3,      // Nearly instant press on Airship arrival deck
	include_Start_Of_Life_Prep: true, // Start full-life route with Bank gear prep + Airship Buffs
	store_Inv_Tabs: 0,                // 0..2 permanent DDO Store backpack tabs (+20 slots each)
	coin_Lords_Favor_Auto_Bags: true, // +20 slots at 75 Coin Lords favor, +20 at 150 Coin Lords favor
	reserved_Inv_Slots: 35,           // Potions, scrolls, clickies, gear swaps, bags
	loot_Junk_Policy: "loot_all",     // "loot_all" (sell at shops) | "ignore_junk"
	open_Chests_Reaper: true,         // On Reaper, open named-chance chests for Reaper Fragments
	elite_Min_Chest_ML: 20,           // On Elite/lower, skip non-wishlist chests below this ML
	min_Keep_Sentient_XP: 20,         // Named fodder below this SXP ignored unless Wishlisted/unobtained
	include_Favor_Pickups: true,      // Route high-value & nearby Favor reward pickups (+2/+5 Tomes, Inv/Bank tabs, Trees, HP)
	owned_Universal_Trees: [],        // IDs of 1-time char unlocks owned outright or already unlocked (Trees + Greater Harper Pin -> 0 wt)
	capped_Favor_Tomes: [],           // IDs of Tome tiers already capped ("tome_2", "tome_5", "tome_8") -> lowers weight to Shard / minimal value
	favor_Reward_Overrides: {},       // { [reward_Id]: { mode: "route"|"nearby"|"pre_tr"|"skip", weight: Number } }
	saga_Claim_Strategy: "immediate", // "immediate" (always claim) | "dynamic_slump" (bank to skip low-W/T level slumps) | "skip"
	saga_Use_VIP_Skip: false,         // Allow completing Sagas 1 quest early via VIP Skip
	xp_Potion_Hours: 3.0,             // Preferred XP Potion duration (1.0h, 3.0h, or 6.0h) for route boundary markers
	xp_Stone_Budget_XP: 8000,         // Banked Daily Dice XP Gems / XP Stones budget (default 8,000 = L2 on 3rd+ life)
	xp_Stone_Strategy: "auto_optimal" // "auto_optimal" (L1-2 power spike + slump skip) | "frontload" | "slump_only"
};

let full_Cycle_Settings = Object.assign({}, FULL_CYCLE_DEFAULTS);
let active_Hub_Map_Pass_Selections = {}; // { [hub_Name]: "auto" | "all" | Number(pass_Index) }

/* ---------- Live Active In-Quest / Wilderness Time Log & Optional Interactive XP Potion / Guild Buff Timers ---------- */
const ACTIVE_TIME_LOG_DEFAULTS = {
	life_Quest_Min: 0,
	life_Wilderness_Min: 0,
	session_Quest_Min: 0,
	session_Wilderness_Min: 0,
	entries: [],
	xp_Pot_Active: false,             // Off by default; pauses automatically in public areas!
	xp_Pot_Duration_Min: 180,         // 60 (1h), 180 (3h), or 360 (6h)
	xp_Pot_Remaining_Min: 180,
	guild_Buff_Active: false,         // Optional live Guild Ship Buff tracker (pauses in public areas)
	guild_Buff_Duration_Min: 300,     // Synced with Airship Buff duration (180..300m)
	guild_Buff_Remaining_Min: 300
};

let active_Time_Log = Object.assign({}, ACTIVE_TIME_LOG_DEFAULTS, { entries: [] });
let live_Active_Time_Ticker_ID = "";

function format_XP_Potion_Estimate_Text(active_Min, pref_Pot_Hours = 3)
{
	const m = Math.max(0, Number(active_Min || 0));
	if(m <= 0.05) { return "0 pots"; }
	const p1 = Math.ceil(m / 60);
	const p3 = Math.ceil(m / 180);
	const p6 = Math.ceil(m / 360);
	if(Number(pref_Pot_Hours) === 1)
	{
		return "~" + p1 + "×1h (" + p3 + "×3h)";
	}
	if(Number(pref_Pot_Hours) === 6)
	{
		return "~" + p6 + "×6h (" + p3 + "×3h)";
	}
	return "~" + p3 + "×3h / " + p6 + "×6h";
}

function get_Active_Time_Log_For_Save()
{
	return {
		life_Quest_Min: Number((active_Time_Log.life_Quest_Min || 0).toFixed(3)),
		life_Wilderness_Min: Number((active_Time_Log.life_Wilderness_Min || 0).toFixed(3)),
		entries: Array.isArray(active_Time_Log.entries) ? active_Time_Log.entries.slice(-150) : [],
		xp_Pot_Active: Boolean(active_Time_Log.xp_Pot_Active),
		xp_Pot_Duration_Min: Number(active_Time_Log.xp_Pot_Duration_Min || 180),
		xp_Pot_Remaining_Min: Number((active_Time_Log.xp_Pot_Remaining_Min || 0).toFixed(2)),
		guild_Buff_Active: Boolean(active_Time_Log.guild_Buff_Active),
		guild_Buff_Duration_Min: Number(active_Time_Log.guild_Buff_Duration_Min || 300),
		guild_Buff_Remaining_Min: Number((active_Time_Log.guild_Buff_Remaining_Min || 0).toFixed(2))
	};
}

function restore_Active_Time_Log_From_Save(saved_Obj)
{
	if(!saved_Obj || typeof saved_Obj !== "object") { return; }
	active_Time_Log = Object.assign({}, ACTIVE_TIME_LOG_DEFAULTS, saved_Obj, {
		session_Quest_Min: 0,
		session_Wilderness_Min: 0,
		entries: Array.isArray(saved_Obj.entries) ? saved_Obj.entries.slice(-150) : []
	});
	update_Live_Active_Time_UI();
}

function get_Live_Current_Instance_Status()
{
	const now_Ms = Date.now();
	if(typeof current_Self_Instance_Start_Ms !== "undefined" && current_Self_Instance_Start_Ms > 0)
	{
		if(typeof current_Adventure_Entered_String !== "undefined" && current_Adventure_Entered_String !== "")
		{
			return { in_Instance: true, kind: "quest", name: current_Adventure_Entered_String, elapsed_Min: Math.max(0, (now_Ms - current_Self_Instance_Start_Ms) / 60000) };
		}
		if(typeof current_Wilderness_Row_ID !== "undefined" && current_Wilderness_Row_ID !== "")
		{
			return { in_Instance: true, kind: "wilderness", name: (typeof last_Location_Entered_String !== "undefined" && last_Location_Entered_String) ? last_Location_Entered_String : "Wilderness", elapsed_Min: Math.max(0, (now_Ms - current_Self_Instance_Start_Ms) / 60000) };
		}
	}
	return { in_Instance: false, kind: "public", name: "", elapsed_Min: 0 };
}

function sync_Live_Active_Time_Ticker()
{
	const st = get_Live_Current_Instance_Status();
	const need_Tick = st.in_Instance && (Boolean(active_Time_Log.xp_Pot_Active) || Boolean(active_Time_Log.guild_Buff_Active) || (typeof location_Retrieval_Interval_ID !== "undefined" && location_Retrieval_Interval_ID !== ""));
	if(need_Tick && live_Active_Time_Ticker_ID === "")
	{
		live_Active_Time_Ticker_ID = setInterval(function()
		{
			const cur = get_Live_Current_Instance_Status();
			update_Live_Active_Time_UI();
			if(!cur.in_Instance)
			{
				clearInterval(live_Active_Time_Ticker_ID);
				live_Active_Time_Ticker_ID = "";
			}
		}, 5000);
	}
	else if(!need_Tick && live_Active_Time_Ticker_ID !== "")
	{
		clearInterval(live_Active_Time_Ticker_ID);
		live_Active_Time_Ticker_ID = "";
	}
}

function record_Active_Instance_Time(kind, instance_Name, minutes)
{
	const mins = Number(minutes);
	if(!Number.isFinite(mins) || mins < 0.05 || mins > 480) { return; }
	const is_Wild = kind === "wilderness";
	if(is_Wild)
	{
		active_Time_Log.life_Wilderness_Min = Number(((active_Time_Log.life_Wilderness_Min || 0) + mins).toFixed(3));
		active_Time_Log.session_Wilderness_Min = Number(((active_Time_Log.session_Wilderness_Min || 0) + mins).toFixed(3));
	}
	else
	{
		active_Time_Log.life_Quest_Min = Number(((active_Time_Log.life_Quest_Min || 0) + mins).toFixed(3));
		active_Time_Log.session_Quest_Min = Number(((active_Time_Log.session_Quest_Min || 0) + mins).toFixed(3));
	}
	if(!Array.isArray(active_Time_Log.entries)) { active_Time_Log.entries = []; }
	active_Time_Log.entries.push({
		ts: Date.now(),
		kind: is_Wild ? "wilderness" : "quest",
		name: String(instance_Name || (is_Wild ? "Wilderness" : "Quest")),
		minutes: Number(mins.toFixed(2))
	});
	if(active_Time_Log.entries.length > 150) { active_Time_Log.entries.shift(); }

	// Tick optional interactive timers ONLY on active Quest / Wilderness time!
	if(active_Time_Log.xp_Pot_Active)
	{
		const prev_Rem = Number(active_Time_Log.xp_Pot_Remaining_Min || 0);
		const next_Rem = Math.max(0, Number((prev_Rem - mins).toFixed(2)));
		active_Time_Log.xp_Pot_Remaining_Min = next_Rem;
		if(prev_Rem > 0 && next_Rem <= 0 && typeof show_Toast_Message === "function")
		{
			show_Toast_Message("🧪 XP Potion timer reached 0m! Pop a fresh potion before turning in Sagas or entering the next quest.");
		}
		else if(prev_Rem > 10 && next_Rem <= 10 && typeof show_Toast_Message === "function")
		{
			show_Toast_Message("🧪 XP Potion low (~" + Math.round(next_Rem) + "m active time left — paused while in public areas).");
		}
	}
	if(active_Time_Log.guild_Buff_Active)
	{
		const prev_B = Number(active_Time_Log.guild_Buff_Remaining_Min || 0);
		const next_B = Math.max(0, Number((prev_B - mins).toFixed(2)));
		active_Time_Log.guild_Buff_Remaining_Min = next_B;
		if(prev_B > 20 && next_B <= 20 && typeof show_Toast_Message === "function")
		{
			show_Toast_Message("⛵ Guild Airship Buffs low (~" + Math.round(next_B) + "m active quest time left — pass through Airship to refresh for +3s).");
		}
	}

	update_Live_Active_Time_UI();
	if(typeof render_Session_Pace_Tab === "function")
	{
		const p_Panel = document.getElementById("pl_Panel_pace");
		if(p_Panel && p_Panel.style.display !== "none") { render_Session_Pace_Tab(); }
	}
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function on_Live_Airship_Entered_Refresh_Buffs()
{
	if(!active_Time_Log.guild_Buff_Active) { return; }
	const s = get_Full_Cycle_Settings();
	const cap_Min = Math.round(Number(s.airship_Buff_Hours || 5.0) * 60);
	active_Time_Log.guild_Buff_Duration_Min = cap_Min;
	active_Time_Log.guild_Buff_Remaining_Min = cap_Min;
	update_Live_Active_Time_UI();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function on_Live_XP_Pot_Config_Changed()
{
	const mode_Sel = document.getElementById("live_XP_Pot_Mode_Select");
	const rem_Inp = document.getElementById("live_XP_Pot_Rem_Input");
	const gb_Cb = document.getElementById("live_Guild_Buff_Track_Cb");
	if(mode_Sel)
	{
		const v = mode_Sel.value;
		if(v === "off")
		{
			active_Time_Log.xp_Pot_Active = false;
		}
		else
		{
			const mins = Math.max(60, Math.min(360, Number(v) || 180));
			const was_Off = !active_Time_Log.xp_Pot_Active;
			const dur_Changed = active_Time_Log.xp_Pot_Duration_Min !== mins;
			active_Time_Log.xp_Pot_Active = true;
			active_Time_Log.xp_Pot_Duration_Min = mins;
			if(was_Off || dur_Changed)
			{
				active_Time_Log.xp_Pot_Remaining_Min = mins;
				if(rem_Inp) { rem_Inp.value = String(mins); }
			}
		}
	}
	if(rem_Inp && active_Time_Log.xp_Pot_Active)
	{
		const r_Val = Number(rem_Inp.value);
		if(Number.isFinite(r_Val) && r_Val >= 0)
		{
			active_Time_Log.xp_Pot_Remaining_Min = Math.min(360, Number(r_Val.toFixed(1)));
		}
	}
	if(gb_Cb)
	{
		const was_Off = !active_Time_Log.guild_Buff_Active;
		active_Time_Log.guild_Buff_Active = Boolean(gb_Cb.checked);
		if(active_Time_Log.guild_Buff_Active && was_Off)
		{
			const s = get_Full_Cycle_Settings();
			const cap = Math.round(Number(s.airship_Buff_Hours || 5.0) * 60);
			active_Time_Log.guild_Buff_Duration_Min = cap;
			if(active_Time_Log.guild_Buff_Remaining_Min <= 0 || active_Time_Log.guild_Buff_Remaining_Min > cap)
			{
				active_Time_Log.guild_Buff_Remaining_Min = cap;
			}
		}
	}
	update_Live_Active_Time_UI();
	sync_Live_Active_Time_Ticker();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
}

function pop_Fresh_XP_Potion_Now()
{
	const mode_Sel = document.getElementById("live_XP_Pot_Mode_Select");
	const dur = (mode_Sel && mode_Sel.value !== "off") ? (Number(mode_Sel.value) || 180) : (active_Time_Log.xp_Pot_Duration_Min || 180);
	active_Time_Log.xp_Pot_Active = true;
	active_Time_Log.xp_Pot_Duration_Min = dur;
	active_Time_Log.xp_Pot_Remaining_Min = dur;
	update_Live_Active_Time_UI();
	sync_Live_Active_Time_Ticker();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message("🧪 Started fresh " + (dur / 60) + "h XP Potion timer (ticks in quests & wilderness only, pauses in public areas).");
	}
}

function refresh_Live_Guild_Buffs_Now()
{
	const s = get_Full_Cycle_Settings();
	const cap = Math.round(Number(s.airship_Buff_Hours || 5.0) * 60);
	active_Time_Log.guild_Buff_Active = true;
	active_Time_Log.guild_Buff_Duration_Min = cap;
	active_Time_Log.guild_Buff_Remaining_Min = cap;
	update_Live_Active_Time_UI();
	sync_Live_Active_Time_Ticker();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message("⛵ Refreshed live Guild Airship Buff timer to " + Number(s.airship_Buff_Hours || 5.0).toFixed(1) + "h (active quest/wilderness time).");
	}
}

function reset_Active_Time_Log(scope)
{
	if(scope === "life")
	{
		active_Time_Log.life_Quest_Min = 0;
		active_Time_Log.life_Wilderness_Min = 0;
		active_Time_Log.session_Quest_Min = 0;
		active_Time_Log.session_Wilderness_Min = 0;
		active_Time_Log.entries = [];
	}
	else
	{
		active_Time_Log.session_Quest_Min = 0;
		active_Time_Log.session_Wilderness_Min = 0;
	}
	update_Live_Active_Time_UI();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof show_Toast_Message === "function")
	{
		show_Toast_Message(scope === "life" ? "Reset life Active Quest/Wilderness time log." : "Reset current session Active Quest/Wilderness time log.");
	}
}

function update_Live_Active_Time_UI()
{
	const cur = get_Live_Current_Instance_Status();
	const live_Extra_Q = (cur.in_Instance && cur.kind === "quest") ? cur.elapsed_Min : 0;
	const live_Extra_W = (cur.in_Instance && cur.kind === "wilderness") ? cur.elapsed_Min : 0;
	const sess_Tot = (active_Time_Log.session_Quest_Min || 0) + (active_Time_Log.session_Wilderness_Min || 0) + live_Extra_Q + live_Extra_W;
	const life_Q = (active_Time_Log.life_Quest_Min || 0) + live_Extra_Q;
	const life_W = (active_Time_Log.life_Wilderness_Min || 0) + live_Extra_W;
	const life_Tot = life_Q + life_W;

	const sum_El = document.getElementById("live_Active_Time_Summary");
	if(sum_El)
	{
		const fmt = typeof format_Duration_Hours_Minutes === "function" ? format_Duration_Hours_Minutes : (m => m.toFixed(1) + "m");
		const state_Pill = cur.in_Instance
			? ("<span class = \"active_Timer_Badge is_Ticking\" title = \"Currently inside " + escape_HTML_Attribute(cur.name) + " — XP Potions &amp; Guild Buffs are ticking!\">▶ Ticking (" + (cur.kind === "wilderness" ? "Wilderness" : "Quest") + ")</span>")
			: "<span class = \"active_Timer_Badge is_Paused\" title = \"Public area / offline — XP Potions &amp; Guild Buffs are paused.\">⏸ Paused (Public)</span>";
		const pot_Rem_Live = active_Time_Log.xp_Pot_Active ? Math.max(0, (active_Time_Log.xp_Pot_Remaining_Min || 0) - (live_Extra_Q + live_Extra_W)) : 0;
		const gb_Rem_Live = active_Time_Log.guild_Buff_Active ? Math.max(0, (active_Time_Log.guild_Buff_Remaining_Min || 0) - (live_Extra_Q + live_Extra_W)) : 0;
		const pot_Txt = active_Time_Log.xp_Pot_Active
			? (" · <span class = \"active_Timer_Badge" + (pot_Rem_Live <= 10 ? " is_Low" : "") + "\">🧪 Pot: <strong>" + fmt(pot_Rem_Live) + "</strong> left</span>")
			: "";
		const gb_Txt = active_Time_Log.guild_Buff_Active
			? (" · <span class = \"active_Timer_Badge" + (gb_Rem_Live <= 20 ? " is_Low" : "") + "\">⛵ Buffs: <strong>" + fmt(gb_Rem_Live) + "</strong> left</span>")
			: "";
		sum_El.innerHTML = "<strong>" + fmt(sess_Tot) + "</strong> session · <strong>" + fmt(life_Tot) + "</strong> life"
			+ " <span class = \"option_Inline_Hint\" style = \"margin-left: 2px;\">(Q: " + fmt(life_Q) + " · W: " + fmt(life_W) + " · " + format_XP_Potion_Estimate_Text(life_Tot) + ")</span> "
			+ state_Pill + pot_Txt + gb_Txt;
	}
	const mode_Sel = document.getElementById("live_XP_Pot_Mode_Select");
	if(mode_Sel)
	{
		mode_Sel.value = active_Time_Log.xp_Pot_Active ? String(active_Time_Log.xp_Pot_Duration_Min || 180) : "off";
	}
	const rem_Inp = document.getElementById("live_XP_Pot_Rem_Input");
	if(rem_Inp)
	{
		rem_Inp.disabled = !active_Time_Log.xp_Pot_Active;
		if(document.activeElement !== rem_Inp)
		{
			const disp_Rem = active_Time_Log.xp_Pot_Active
				? Math.max(0, Number(((active_Time_Log.xp_Pot_Remaining_Min || 0) - (live_Extra_Q + live_Extra_W)).toFixed(1)))
				: Number(active_Time_Log.xp_Pot_Duration_Min || 180);
			rem_Inp.value = String(disp_Rem);
		}
	}
	const gb_Cb = document.getElementById("live_Guild_Buff_Track_Cb");
	if(gb_Cb) { gb_Cb.checked = Boolean(active_Time_Log.guild_Buff_Active); }
}

function set_XP_Stone_Budget_Preset(xp_Val)
{
	const inp = document.getElementById("fc_XP_Stone_Budget_Input");
	if(inp) { inp.value = String(Math.max(0, Math.round(Number(xp_Val || 0)))); }
	on_Full_Cycle_Settings_Changed();
}

function get_Full_Cycle_Settings()
{
	return Object.assign({}, FULL_CYCLE_DEFAULTS, full_Cycle_Settings || {});
}

function get_Full_Cycle_Settings_For_Save()
{
	return get_Full_Cycle_Settings();
}

function restore_Full_Cycle_Settings_From_Save(saved_Obj)
{
	if(!saved_Obj || typeof saved_Obj !== "object") { return; }
	full_Cycle_Settings = Object.assign({}, FULL_CYCLE_DEFAULTS, saved_Obj);
	sync_Full_Cycle_Settings_To_UI();
}

function parse_Gear_Swap_Levels_List(str)
{
	const set = new Set();
	const parts = String(str || "").split(/[,\s]+/);
	for(let i = 0; i < parts.length; i++)
	{
		const n = parseInt(parts[i], 10);
		if(Number.isFinite(n) && n >= 2 && n <= 36) { set.add(n); }
	}
	return set;
}

function compute_Cycle_Inventory_Capacity(cfg, coin_Lords_Favor = 0, claimed_Inv_Slots_Override = null)
{
	const s = cfg || get_Full_Cycle_Settings();
	const base_Slots = 60; // 3 base backpack tabs
	const store_Tabs = Math.max(0, Math.min(2, Math.round(Number(s.store_Inv_Tabs || 0))));
	const store_Slots = store_Tabs * 20;
	let favor_Slots = 0;
	let favor_Tabs = 0;
	if(claimed_Inv_Slots_Override !== null && claimed_Inv_Slots_Override !== undefined)
	{
		favor_Slots = Math.max(0, Math.round(Number(claimed_Inv_Slots_Override || 0)));
		favor_Tabs = Math.floor(favor_Slots / 20);
	}
	else if(s.coin_Lords_Favor_Auto_Bags !== false)
	{
		if(coin_Lords_Favor >= 150) { favor_Tabs = 2; }
		else if(coin_Lords_Favor >= 75) { favor_Tabs = 1; }
		favor_Slots = favor_Tabs * 20;
	}
	const total_Slots = base_Slots + store_Slots + favor_Slots;
	const reserved = Math.max(0, Math.min(total_Slots - 4, Math.round(Number(s.reserved_Inv_Slots || 0))));
	const free_Slots = Math.max(4, total_Slots - reserved);
	return {
		base_Slots: base_Slots,
		store_Tabs: store_Tabs,
		store_Slots: store_Slots,
		favor_Tabs: favor_Tabs,
		favor_Slots: favor_Slots,
		total_Slots: total_Slots,
		reserved: reserved,
		free_Slots: free_Slots
	};
}

function get_Current_Earned_Patron_Favor_Map()
{
	const map = new Map();
	let total_Favor = 0;
	if(typeof table_Body_Array === "undefined") { return { by_Patron: map, total: 0 }; }
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		if(!r) { continue; }
		const is_Done = r.completed === true || (typeof get_Completed_Difficulties_For_Row === "function" && get_Completed_Difficulties_For_Row(r).length > 0);
		if(!is_Done) { continue; }
		const fav = Number(r.total_Favor || 0);
		if(fav <= 0) { continue; }
		total_Favor += fav;
		const p = String(r.patron || "").trim();
		if(p && p !== "-") { map.set(p, (map.get(p) || 0) + fav); }
	}
	return { by_Patron: map, total: total_Favor };
}

function resolve_Effective_Favor_Reward_Rule(rew, cfg)
{
	const s = cfg || get_Full_Cycle_Settings();
	const owned_Arr = Array.isArray(s.owned_Universal_Trees) ? s.owned_Universal_Trees : null;
	if(rew.category === "universal_tree" && owned_Arr && owned_Arr.indexOf(rew.id) >= 0)
	{
		return { mode: "skip", weight: 0, owned_Zeroed: true, dynamic_Note: "" };
	}
	const capped_Arr = Array.isArray(s.capped_Favor_Tomes) ? s.capped_Favor_Tomes : null;
	let def_Mode = rew.default_Mode;
	let def_Weight = Number(rew.default_Weight || 0);
	let dynamic_Note = "";

	// Tome capping valuation: +2/+5 drop to Purified Eberron Dragonshard turn-in value; +8 drops sharply (no trade-in yet)
	if(rew.tome_Key && capped_Arr && capped_Arr.indexOf(rew.tome_Key) >= 0)
	{
		def_Weight = Number(rew.capped_Weight !== undefined ? rew.capped_Weight : def_Weight);
		def_Mode = rew.capped_Mode || def_Mode;
		dynamic_Note = rew.tome_Key === "tome_8" ? "Capped (+8 stash only)" : "Capped (Purified Shard value)";
	}

	// Dynamic inventory upgrade valuation: higher when looting all junk with tight bags, lower when ignoring junk!
	if(rew.category === "inventory")
	{
		const cap = compute_Cycle_Inventory_Capacity(s, 0);
		if(s.loot_Junk_Policy === "ignore_junk")
		{
			def_Weight = Math.round(def_Weight * 0.55);
			dynamic_Note = "Lowered (Ignoring junk)";
		}
		else if(cap.free_Slots <= 25)
		{
			def_Weight = Math.round(def_Weight * 1.35);
			if(rew.id === "cl_inv_2") { def_Mode = "route"; }
			dynamic_Note = "Boosted (Loot-all & tight bags)";
		}
		else if(cap.free_Slots >= 60)
		{
			def_Weight = Math.round(def_Weight * 0.80);
			dynamic_Note = "Moderate (Ample free slots)";
		}
	}

	const ov = (s.favor_Reward_Overrides && s.favor_Reward_Overrides[rew.id]) ? s.favor_Reward_Overrides[rew.id] : null;
	const mode = ov && ov.mode ? ov.mode : def_Mode;
	const weight = (ov && ov.weight !== undefined && ov.weight !== null && Number.isFinite(Number(ov.weight)))
		? Math.max(0, Number(ov.weight))
		: def_Weight;
	if(weight <= 0 && mode !== "pre_tr")
	{
		return { mode: "skip", weight: 0, owned_Zeroed: false, dynamic_Note: dynamic_Note };
	}
	return { mode: mode, weight: weight, owned_Zeroed: false, dynamic_Note: dynamic_Note };
}

function render_Favor_Rewards_Routing_Editor()
{
	const tbody = document.getElementById("fc_Favor_Rewards_Body");
	if(!tbody || typeof DDO_FAVOR_REWARD_ROUTING === "undefined") { return; }
	const s = get_Full_Cycle_Settings();
	const cat_Labels = {
		universal_tree: "Universal Tree",
		total_tome: "Total Favor Tome",
		inventory: "Inventory",
		bank: "Bank Space",
		hp_combat: "Combat / HP",
		utility: "Utility"
	};
	tbody.innerHTML = DDO_FAVOR_REWARD_ROUTING.map(rew =>
	{
		const eff = resolve_Effective_Favor_Reward_Rule(rew, s);
		const safe_ID = escape_HTML_Attribute(rew.id).replace(/'/g, "\\'");
		const pat_Disp = rew.patron === "__Total_Favor__" ? "Total Favor" : rew.patron;
		const dis = eff.owned_Zeroed ? " disabled" : "";
		const zero_Badge = eff.owned_Zeroed
			? " <span class = \"pl_Sub_Hint\">(Owned/Unlocked → 0)</span>"
			: (eff.dynamic_Note ? (" <span class = \"pl_Sub_Hint\">(" + escape_HTML_Attribute(eff.dynamic_Note) + ")</span>") : "");
		return "<tr>"
			+ "<td><strong>" + escape_HTML_Attribute(rew.name) + "</strong>" + zero_Badge + "<br><span class = \"pl_Sub_Hint\">" + escape_HTML_Attribute(rew.note || "") + "</span></td>"
			+ "<td>" + escape_HTML_Attribute(pat_Disp) + " (" + rew.favor + ")</td>"
			+ "<td>" + escape_HTML_Attribute(rew.hub) + "<br><span class = \"pl_Sub_Hint\">" + escape_HTML_Attribute(rew.npc) + "</span></td>"
			+ "<td><span class = \"pl_Sub_Hint\">" + escape_HTML_Attribute(cat_Labels[rew.category] || rew.category) + "</span></td>"
			+ "<td><select class = \"fc_Favor_Mode_Sel\"" + dis + " onchange = \"on_Favor_Reward_Rule_Changed('" + safe_ID + "', this.value, null)\">"
				+ "<option value = \"route\"" + (eff.mode === "route" ? " selected" : "") + ">Route Actively</option>"
				+ "<option value = \"nearby\"" + (eff.mode === "nearby" ? " selected" : "") + ">Grab When Nearby</option>"
				+ "<option value = \"pre_tr\"" + (eff.mode === "pre_tr" ? " selected" : "") + ">Before TR</option>"
				+ "<option value = \"skip\"" + (eff.mode === "skip" ? " selected" : "") + ">Skip</option>"
			+ "</select></td>"
			+ "<td><input type = \"number\" class = \"filter_Number_Input\" style = \"width: 54px;\" value = \"" + eff.weight + "\" min = \"0\" max = \"500\" step = \"5\"" + dis + " onchange = \"on_Favor_Reward_Rule_Changed('" + safe_ID + "', null, this.value)\"></td>"
			+ "</tr>";
	}).join("");
}

function on_Favor_Tree_Owned_Toggled(tree_ID, is_Owned)
{
	const s = get_Full_Cycle_Settings();
	const set = new Set(Array.isArray(s.owned_Universal_Trees) ? s.owned_Universal_Trees : []);
	if(is_Owned) { set.add(tree_ID); } else { set.delete(tree_ID); }
	s.owned_Universal_Trees = Array.from(set);
	full_Cycle_Settings = s;
	render_Favor_Rewards_Routing_Editor();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	const budget_Sel = document.getElementById("opt_Route_Budget_Select");
	if(budget_Sel && is_Full_Cycle_Budget(budget_Sel.value) && typeof last_Generated_Optimal_Route !== "undefined" && last_Generated_Optimal_Route)
	{
		generate_And_Render_Optimal_Route();
	}
}

function on_Favor_Tome_Capped_Toggled(tome_Key, is_Capped)
{
	const s = get_Full_Cycle_Settings();
	const set = new Set(Array.isArray(s.capped_Favor_Tomes) ? s.capped_Favor_Tomes : []);
	if(is_Capped) { set.add(tome_Key); } else { set.delete(tome_Key); }
	s.capped_Favor_Tomes = Array.from(set);
	full_Cycle_Settings = s;
	render_Favor_Rewards_Routing_Editor();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	const budget_Sel = document.getElementById("opt_Route_Budget_Select");
	if(budget_Sel && is_Full_Cycle_Budget(budget_Sel.value) && typeof last_Generated_Optimal_Route !== "undefined" && last_Generated_Optimal_Route)
	{
		generate_And_Render_Optimal_Route();
	}
}

function on_Favor_Reward_Rule_Changed(reward_ID, mode_Val, weight_Val)
{
	const s = get_Full_Cycle_Settings();
	if(!s.favor_Reward_Overrides || typeof s.favor_Reward_Overrides !== "object") { s.favor_Reward_Overrides = {}; }
	const base = (typeof DDO_FAVOR_REWARD_ROUTING !== "undefined") ? DDO_FAVOR_REWARD_ROUTING.find(r => r.id === reward_ID) : null;
	const cur = Object.assign({
		mode: base ? base.default_Mode : "skip",
		weight: base ? base.default_Weight : 0
	}, s.favor_Reward_Overrides[reward_ID] || {});
	if(mode_Val !== null && mode_Val !== undefined)
	{
		cur.mode = String(mode_Val);
		if(cur.mode !== "skip" && cur.weight <= 0 && base) { cur.weight = Math.max(10, Number(base.default_Weight || 10)); }
	}
	if(weight_Val !== null && weight_Val !== undefined)
	{
		const w = Math.max(0, Number(weight_Val) || 0);
		cur.weight = w;
		if(w === 0) { cur.mode = "skip"; }
	}
	s.favor_Reward_Overrides[reward_ID] = cur;
	full_Cycle_Settings = s;
	render_Favor_Rewards_Routing_Editor();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	const budget_Sel = document.getElementById("opt_Route_Budget_Select");
	if(budget_Sel && is_Full_Cycle_Budget(budget_Sel.value) && typeof last_Generated_Optimal_Route !== "undefined" && last_Generated_Optimal_Route)
	{
		generate_And_Render_Optimal_Route();
	}
}

function reset_Favor_Reward_Routing_Defaults()
{
	const s = get_Full_Cycle_Settings();
	s.favor_Reward_Overrides = {};
	full_Cycle_Settings = s;
	render_Favor_Rewards_Routing_Editor();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	if(typeof show_Toast_Message === "function") { show_Toast_Message("Reset all Favor Reward routing modes & weights to assessed defaults"); }
}

function get_Current_Earned_Coin_Lords_Favor()
{
	let total = 0;
	if(typeof table_Body_Array === "undefined") { return 0; }
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		if(!r || String(r.patron || "").toLowerCase() !== "the coin lords") { continue; }
		const is_Done = r.completed === true || (typeof get_Completed_Difficulties_For_Row === "function" && get_Completed_Difficulties_For_Row(r).length > 0);
		if(!is_Done) { continue; }
		total += Number(r.total_Favor || 0);
	}
	return total;
}

function sync_Full_Cycle_Settings_To_UI()
{
	const s = get_Full_Cycle_Settings();
	const set_Val = (id, v) => { const el = document.getElementById(id); if(el) { el.value = String(v); } };
	const set_Chk = (id, v) => { const el = document.getElementById(id); if(el) { el.checked = Boolean(v); } };

	set_Val("fc_Ideal_Offset_Select", s.ideal_Level_Offset);
	set_Chk("fc_Allow_Banking_Cb", s.allow_Level_Banking);
	set_Val("fc_Gear_Swaps_Input", s.gear_Swap_Levels);
	set_Val("fc_Airship_Buff_Hours_Select", Number(s.airship_Buff_Hours).toFixed(1));
	set_Chk("fc_Start_Prep_Cb", s.include_Start_Of_Life_Prep);
	set_Val("fc_Store_Tabs_Select", s.store_Inv_Tabs);
	set_Chk("fc_Coin_Lords_Bags_Cb", s.coin_Lords_Favor_Auto_Bags);
	set_Val("fc_Reserved_Slots_Input", s.reserved_Inv_Slots);
	set_Val("fc_Junk_Policy_Select", s.loot_Junk_Policy);
	set_Chk("fc_Reaper_Chests_Cb", s.open_Chests_Reaper);
	set_Val("fc_Elite_Min_ML_Input", s.elite_Min_Chest_ML);
	set_Val("fc_Min_Keep_SXP_Input", s.min_Keep_Sentient_XP);
	set_Chk("fc_Include_Favor_Cb", s.include_Favor_Pickups);
	set_Val("fc_Saga_Strategy_Select", s.saga_Claim_Strategy);
	set_Chk("fc_Saga_VIP_Skip_Cb", s.saga_Use_VIP_Skip);
	set_Val("fc_XP_Pot_Hours_Select", Number(s.xp_Potion_Hours || 3.0).toFixed(1));
	set_Val("fc_XP_Stone_Budget_Input", Math.max(0, Math.round(Number(s.xp_Stone_Budget_XP || 0))));
	set_Val("fc_XP_Stone_Strategy_Select", s.xp_Stone_Strategy || "auto_optimal");
	const owned_Set = new Set(Array.isArray(s.owned_Universal_Trees) ? s.owned_Universal_Trees : []);
	const tree_Cbs = document.querySelectorAll(".fc_Owned_Tree_Cb");
	for(let i = 0; i < tree_Cbs.length; i++)
	{
		tree_Cbs[i].checked = owned_Set.has(tree_Cbs[i].value);
	}
	const capped_Set = new Set(Array.isArray(s.capped_Favor_Tomes) ? s.capped_Favor_Tomes : []);
	const tome_Cbs = document.querySelectorAll(".fc_Capped_Tome_Cb");
	for(let i = 0; i < tome_Cbs.length; i++)
	{
		tome_Cbs[i].checked = capped_Set.has(tome_Cbs[i].value);
	}
	render_Favor_Rewards_Routing_Editor();
	update_Full_Cycle_Capacity_Hint();
}

function read_Full_Cycle_Settings_From_UI()
{
	const s = get_Full_Cycle_Settings();
	const get_Num = (id, def, mn, mx) =>
	{
		const el = document.getElementById(id);
		if(!el) { return def; }
		const v = Number(el.value);
		return Number.isFinite(v) ? Math.max(mn, Math.min(mx, v)) : def;
	};
	const get_Chk = (id, def) => { const el = document.getElementById(id); return el ? Boolean(el.checked) : def; };

	s.ideal_Level_Offset = Math.round(get_Num("fc_Ideal_Offset_Select", s.ideal_Level_Offset, 0, 3));
	s.allow_Level_Banking = get_Chk("fc_Allow_Banking_Cb", s.allow_Level_Banking);
	const gs_El = document.getElementById("fc_Gear_Swaps_Input");
	if(gs_El) { s.gear_Swap_Levels = String(gs_El.value || "").trim(); }
	s.airship_Buff_Hours = get_Num("fc_Airship_Buff_Hours_Select", s.airship_Buff_Hours, 3.0, 5.0);
	s.include_Start_Of_Life_Prep = get_Chk("fc_Start_Prep_Cb", s.include_Start_Of_Life_Prep);
	s.store_Inv_Tabs = Math.round(get_Num("fc_Store_Tabs_Select", s.store_Inv_Tabs, 0, 2));
	s.coin_Lords_Favor_Auto_Bags = get_Chk("fc_Coin_Lords_Bags_Cb", s.coin_Lords_Favor_Auto_Bags);
	s.reserved_Inv_Slots = Math.round(get_Num("fc_Reserved_Slots_Input", s.reserved_Inv_Slots, 0, 130));
	const jp_El = document.getElementById("fc_Junk_Policy_Select");
	if(jp_El) { s.loot_Junk_Policy = jp_El.value === "ignore_junk" ? "ignore_junk" : "loot_all"; }
	s.open_Chests_Reaper = get_Chk("fc_Reaper_Chests_Cb", s.open_Chests_Reaper);
	s.elite_Min_Chest_ML = Math.round(get_Num("fc_Elite_Min_ML_Input", s.elite_Min_Chest_ML, 1, 36));
	s.min_Keep_Sentient_XP = Math.round(get_Num("fc_Min_Keep_SXP_Input", s.min_Keep_Sentient_XP, 0, 500));
	s.include_Favor_Pickups = get_Chk("fc_Include_Favor_Cb", s.include_Favor_Pickups);
	const ss_El = document.getElementById("fc_Saga_Strategy_Select");
	if(ss_El) { s.saga_Claim_Strategy = ss_El.value || "immediate"; }
	s.saga_Use_VIP_Skip = get_Chk("fc_Saga_VIP_Skip_Cb", s.saga_Use_VIP_Skip);
	s.xp_Potion_Hours = get_Num("fc_XP_Pot_Hours_Select", s.xp_Potion_Hours || 3.0, 1.0, 6.0);
	s.xp_Stone_Budget_XP = Math.round(get_Num("fc_XP_Stone_Budget_Input", s.xp_Stone_Budget_XP || 0, 0, 50000000));
	const xs_El = document.getElementById("fc_XP_Stone_Strategy_Select");
	if(xs_El) { s.xp_Stone_Strategy = xs_El.value || "auto_optimal"; }

	const life_Sel = document.getElementById("goal_Life_Type_Select");
	if(life_Sel) { s.life_Type = Math.max(1, Math.min(3, Number(life_Sel.value || 3))); }

	full_Cycle_Settings = s;
	update_Full_Cycle_Capacity_Hint();
	return s;
}

function update_Full_Cycle_Capacity_Hint()
{
	const el = document.getElementById("fc_Inv_Capacity_Hint");
	if(!el) { return; }
	const s = get_Full_Cycle_Settings();
	const cur_CL = get_Current_Earned_Coin_Lords_Favor();
	const cap = compute_Cycle_Inventory_Capacity(s, cur_CL);
	const cl_Txt = s.coin_Lords_Favor_Auto_Bags
		? (cur_CL >= 150 ? "2/2 CL favor tabs active" : (cur_CL >= 75 ? "1/2 CL tabs active (+20 @ 150)" : "+20 @ 75 & +20 @ 150 CL favor"))
		: "CL auto-bags off";
	el.textContent = "Free Loot Space: " + cap.free_Slots + " slots (" + cap.total_Slots + " total − " + cap.reserved + " reserved · " + cl_Txt + ")";
}

function on_Full_Cycle_Settings_Changed()
{
	read_Full_Cycle_Settings_From_UI();
	if(typeof mark_State_Dirty === "function") { mark_State_Dirty(); }
	const budget_Sel = document.getElementById("opt_Route_Budget_Select");
	if(budget_Sel && String(budget_Sel.value || "").startsWith("cycle_") && last_Generated_Optimal_Route)
	{
		generate_And_Render_Optimal_Route();
	}
}

function on_Opt_Route_Budget_Changed()
{
	const budget_Sel = document.getElementById("opt_Route_Budget_Select");
	const panel = document.getElementById("fc_Options_Panel");
	const is_Cycle = Boolean(budget_Sel && String(budget_Sel.value || "").startsWith("cycle_"));
	if(panel) { panel.style.display = is_Cycle ? "block" : "none"; }
	update_Full_Cycle_Capacity_Hint();
}

function is_Full_Cycle_Budget(budget_Str)
{
	return String(budget_Str || "").startsWith("cycle_");
}

function estimate_Quest_Loot_Slots(row, eff_Diff_Short, cfg, wishlist_Set)
{
	if(!row || row.adventure_Type === "Challenge" || row.adventure_Type === "Non-Adventure" || row.adventure_Type === "Adventure Area")
	{
		return { open_Chests: false, junk_Slots: 0, named_Slots: 0 };
	}
	const cp = row.chest_Properties || {};
	const chest_Keys = Object.keys(cp);
	let named_Chest_Cnt = 0;
	let named_Chance_Sum = 0;
	for(let i = 0; i < chest_Keys.length; i++)
	{
		const k = chest_Keys[i];
		if(/_Named_Item_Chance$/i.test(k))
		{
			named_Chest_Cnt++;
			named_Chance_Sum += Math.min(1, Math.max(0, Number(cp[k] || 0)));
		}
	}
	const total_Chests = Math.max(1, named_Chest_Cnt || (chest_Keys.length > 0 ? 1 : 0));
	const items = Array.isArray(row.available_Items) ? row.available_Items : [];
	let max_ML = Number(row.level || 1);
	let has_Wishlist = false;
	for(let i = 0; i < items.length; i++)
	{
		const it = items[i];
		if(!it) { continue; }
		const ml = Number(it.item_Minimum_Level || 0);
		if(ml > max_ML) { max_ML = ml; }
		const ik = typeof get_Item_Key === "function" ? get_Item_Key(it) : "";
		if(ik && wishlist_Set && wishlist_Set.has(ik)) { has_Wishlist = true; }
	}
	const is_Reaper = /^R\d+/i.test(String(eff_Diff_Short || ""));
	let open_Chests = false;
	if(has_Wishlist) { open_Chests = true; }
	else if(is_Reaper && cfg.open_Chests_Reaper && Number(row.average_Reaper_Fragments || 0) > 0) { open_Chests = true; }
	else if(!is_Reaper && max_ML >= Number(cfg.elite_Min_Chest_ML || 20)) { open_Chests = true; }

	if(!open_Chests)
	{
		return { open_Chests: false, junk_Slots: 0, named_Slots: 0 };
	}
	const junk_Slots = cfg.loot_Junk_Policy === "loot_all" ? Number((total_Chests * 2.1).toFixed(2)) : 0;
	const avg_SXP = Number(row.average_Sentient_Experience || 0);
	const keep_Named = has_Wishlist || (avg_SXP >= Number(cfg.min_Keep_Sentient_XP || 0)) || (max_ML >= 28);
	const named_Slots = keep_Named ? Number(Math.min(2.0, Math.max(0.15, named_Chance_Sum * 0.55)).toFixed(2)) : 0;
	return { open_Chests: true, junk_Slots: junk_Slots, named_Slots: named_Slots };
}

function pick_Best_Service_Hub_For(service_Type, cur_Hub, cur_Nodes, cur_Entry_Portal, access_Cfg, time_Rules, mob_Cfg, path_Resolver = null)
{
	const cur_Cap = typeof get_Hub_Service_Capabilities === "function" ? get_Hub_Service_Capabilities(cur_Hub) : {};
	const min_Per_Load = Math.max(0, Number(time_Rules.min_Per_Load || 0.15));
	const ship_Phys = typeof DDO_AIRSHIP_PHYSICS_DEFAULTS !== "undefined" ? DDO_AIRSHIP_PHYSICS_DEFAULTS : { buff_Refresh_Sec: 3, captain_Walk_Sec: 5, bank_Extra_Loads: 2, bank_Service_Sec: 18 };
	const resolve_Paths = (nodes_Arr, entry_P) =>
	{
		if(typeof path_Resolver === "function") { return path_Resolver(nodes_Arr, access_Cfg, entry_P); }
		return (nodes_Arr && nodes_Arr.length > 0 && typeof compute_Shortest_Travel_Paths_From === "function")
			? compute_Shortest_Travel_Paths_From(nodes_Arr, access_Cfg, time_Rules, travel_Map_State, mob_Cfg, entry_P)
			: null;
	};

	if(service_Type === "shop")
	{
		const sec = cur_Cap.shop_Sec || 12;
		return { hub: cur_Hub || "Marketplace", transit_Min: 0, service_Min: Number((sec / 60).toFixed(2)), loads: 0, via: "On-path Vendor", used_Airship: false };
	}
	if(service_Type === "airship_buff")
	{
		const paths = resolve_Paths(cur_Nodes, cur_Entry_Portal);
		const p_Ship = paths ? paths.get("__Guild_Airship__") : null;
		const board_Min = p_Ship ? p_Ship.minutes : (min_Per_Load + 0.15);
		const svc_Min = Number((ship_Phys.buff_Refresh_Sec / 60).toFixed(2));
		return { hub: "__Guild_Airship__", transit_Min: Number(board_Min.toFixed(2)), service_Min: svc_Min, loads: p_Ship ? p_Ship.loads : 1, via: "Guild Airship Deck (+3s Buff Bar)", used_Airship: true };
	}
	if(service_Type === "trainer" && cur_Cap.has_Trainers)
	{
		return { hub: cur_Hub, transit_Min: 0, service_Min: Number(((cur_Cap.trainer_Sec || 15) / 60).toFixed(2)), loads: 0, via: "Local Class Trainer", used_Airship: false };
	}
	if(service_Type === "bank" && cur_Cap.has_Outdoor_Bank)
	{
		return { hub: cur_Hub, transit_Min: 0, service_Min: Number(((cur_Cap.bank_Sec || 14) / 60).toFixed(2)), loads: 0, via: "Local Hub Bank", used_Airship: false };
	}

	// Otherwise evaluate nearest reachable hub offering that service (properly penalizing Airship Cargo Bank's 2 extra loads!)
	const paths = resolve_Paths(cur_Nodes, cur_Entry_Portal);
	const candidates = service_Type === "trainer"
		? ["Marketplace", "Harbor", "Hall of Heroes", "Eveningstar", "Sharn", "Korthos"]
		: ["Marketplace", "Harbor", "House Kundarak", "Hall of Heroes", "Eveningstar", "Sharn", "Gianthold", "Meridia", "__Guild_Airship__"];

	let best = null;
	for(let i = 0; i < candidates.length; i++)
	{
		const cand = candidates[i];
		const cap = get_Hub_Service_Capabilities(cand);
		const p = paths ? paths.get(cand) : null;
		const t_Min = p ? p.minutes : (cand === cur_Hub ? 0 : (min_Per_Load * 2 + 0.2));
		let svc_Min = 0;
		let extra_Loads = 0;
		let via = p ? format_Short_Travel_Via_Label(p.via_Label) : "Transit";
		if(cand === "__Guild_Airship__")
		{
			if(!access_Cfg.guild_Airship) { continue; }
			// 1 load down to Cargo/Amenity Deck Banker + 1 load back up to Captain deck + 5s walk to Captain + bank interaction
			extra_Loads = ship_Phys.bank_Extra_Loads;
			svc_Min = (ship_Phys.bank_Extra_Loads * min_Per_Load) + ((ship_Phys.bank_Service_Sec + ship_Phys.captain_Walk_Sec) / 60);
			via = "Airship Cargo Banker (+2 loads)";
		}
		else
		{
			svc_Min = ((service_Type === "trainer" ? (cap.trainer_Sec || 15) : (cap.bank_Sec || 14)) / 60);
		}
		const tot = t_Min + svc_Min;
		if(!best || tot < best.total_Min - 1e-6)
		{
			best = {
				hub: cand,
				transit_Min: Number(t_Min.toFixed(2)),
				service_Min: Number(svc_Min.toFixed(2)),
				total_Min: tot,
				loads: (p ? p.loads : 1) + extra_Loads,
				via: via,
				used_Airship: cand === "__Guild_Airship__" || Boolean(p && /airship/i.test(p.route_Text || p.via_Label || ""))
			};
		}
	}
	return best || { hub: "Marketplace", transit_Min: 0.25, service_Min: 0.25, loads: 1, via: "Marketplace", used_Airship: false };
}

function compute_Full_Cycle_Route(opts)
{
	const budget_Str = String((opts && opts.budget) || "cycle_heroic");
	const skip_Done = opts ? Boolean(opts.skip_Done) : true;
	const skip_Raids = opts ? Boolean(opts.skip_Raids) : true;
	const skip_Ransack = opts ? Boolean(opts.skip_Ransack) : true;
	const flag_First = opts ? Boolean(opts.flag_First) : true;
	const opener_Bypass = opts ? Boolean(opts.opener_Bypass) : false;
	const cfg = read_Full_Cycle_Settings_From_UI();

	const has_Exp_Lvl = (typeof has_Explicit_Level_Or_Character === "function") ? has_Explicit_Level_Or_Character() : true;
	const eff_Start = has_Exp_Lvl
		? Math.max(1, Math.min(35, Math.round(typeof get_Effective_Level === "function" ? get_Effective_Level() : 1)))
		: 1;
	let start_Level = eff_Start;
	let target_Level = 20;
	let cycle_Label = "Heroic TR";
	if(budget_Str === "cycle_heroic")
	{
		start_Level = Math.min(19, eff_Start);
		target_Level = 20;
		cycle_Label = "Heroic TR (L" + start_Level + "→20)";
	}
	else if(budget_Str === "cycle_iconic")
	{
		start_Level = Math.max(15, Math.min(29, eff_Start));
		target_Level = 30;
		cycle_Label = "Iconic Life (L" + start_Level + "→30)";
	}
	else if(budget_Str === "cycle_epic")
	{
		start_Level = Math.max(20, Math.min(29, eff_Start));
		target_Level = 30;
		cycle_Label = "Epic TR (L" + start_Level + "→30)";
	}
	else
	{
		start_Level = eff_Start;
		target_Level = 36;
		cycle_Label = "Full Cycle (L" + start_Level + "→36)";
	}

	const life_Type = Math.max(1, Math.min(3, Number(cfg.life_Type || 3)));
	const ideal_Offset = Math.max(0, Math.min(3, Number(cfg.ideal_Level_Offset !== undefined ? cfg.ideal_Level_Offset : 2)));
	const gear_Swap_Set = parse_Gear_Swap_Levels_List(cfg.gear_Swap_Levels);
	const buff_Cap_Min = Math.max(180, Math.min(300, Math.round(Number(cfg.airship_Buff_Hours || 5.0) * 60)));
	const buff_Ref_Min = Number((Math.max(1, Number(cfg.airship_Buff_Refresh_Sec || 3)) / 60).toFixed(2));
	const slowdown_Pct = Math.max(0, Number((typeof underlevel_Time_Slowdown_Input_Box_Element !== "undefined" && underlevel_Time_Slowdown_Input_Box_Element && underlevel_Time_Slowdown_Input_Box_Element.value) || 0)) / 100;

	const raw_Access = typeof get_Raw_Travel_Access_Config === "function" ? get_Raw_Travel_Access_Config() : DDO_TRAVEL_ACCESS_DEFAULTS;
	const char_Classes = (typeof current_Character_Classes !== "undefined" && Array.isArray(current_Character_Classes)) ? current_Character_Classes : [];
	const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
	const mob_Cfg = (typeof travel_Map_State !== "undefined" && travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;
	const wl_Set = new Set(typeof wishlisted_Item_Keys !== "undefined" && Array.isArray(wishlisted_Item_Keys) ? wishlisted_Item_Keys : []);

	// Gather full cycle quest pool (ignores current narrow table level filter so L1 can plan all the way to L20/L36, while respecting owned packs, skips, raids, and ransack)
	const done_Names_Sim = new Set();
	const pool = [];
	const unowned_Packs = new Set();
	if(typeof adventure_Pack_Name_To_Checkbox_Element_Map !== "undefined" && adventure_Pack_Name_To_Checkbox_Element_Map instanceof Map)
	{
		adventure_Pack_Name_To_Checkbox_Element_Map.forEach((cb, pack_Name) =>
		{
			if(cb && cb.checked) { unowned_Packs.add(String(pack_Name)); }
		});
	}
	const forced_Prereq_Keys = new Set();
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		const is_Done = r.completed === true || (typeof get_Completed_Difficulties_For_Row === "function" && get_Completed_Difficulties_For_Row(r).length > 0);
		if(!is_Done && r.force_Include_This_Life === true && flag_First && typeof get_Effective_Flagging_Prereqs_For_Quest === "function")
		{
			const tier_Key = (r.adventure_Tier === "Heroic" ? "H::" : "E::");
			const prs = get_Effective_Flagging_Prereqs_For_Quest(r.adventure_Name, opener_Bypass);
			if(Array.isArray(prs))
			{
				for(let k = 0; k < prs.length; k++) { forced_Prereq_Keys.add(tier_Key + prs[k]); }
			}
		}
	}
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		const cur_Eff_Lvl_Global = Math.max(1, Math.round(typeof get_Effective_Level === "function" ? get_Effective_Level(r) : 1));
		const is_Done = r.completed === true || (typeof get_Completed_Difficulties_For_Row === "function" && get_Completed_Difficulties_For_Row(r).length > 0);
		if(is_Done) { done_Names_Sim.add(r.adventure_Name); }
		const is_Forced = r.force_Include_This_Life === true && !is_Done;
		const is_Forced_Prereq = !is_Done && forced_Prereq_Keys.has((r.adventure_Tier === "Heroic" ? "H::" : "E::") + r.adventure_Name);
		const min_Entry_Lvl = typeof get_Quest_Min_Entry_Level === "function" ? get_Quest_Min_Entry_Level(r) : 1;
		if(!is_Forced && !is_Forced_Prereq && r.skip_This_Life === true) { continue; }
		if(r.adventure_Type === "Adventure Area" || r.adventure_Type === "Non-Adventure" || r.adventure_Type === "Seasonal / Event") { continue; }
		if(!is_Forced && !is_Forced_Prereq && unowned_Packs.has(String(r.adventure_Pack || ""))) { continue; }
		if(skip_Done && is_Done) { continue; }
		if(!is_Forced && !is_Forced_Prereq && skip_Raids && r.adventure_Type === "Raid")
		{
			const rl = typeof get_Raid_Lockout_Info === "function" ? get_Raid_Lockout_Info(r) : null;
			if(rl && rl.on_Timer) { continue; }
		}
		if(!is_Forced && !is_Forced_Prereq && skip_Ransack && typeof get_Quest_Ransack_Info === "function")
		{
			const rk = get_Quest_Ransack_Info(r);
			if(rk && rk.is_Ransacked) { continue; }
		}
		if(!is_Forced && !is_Forced_Prereq)
		{
			if(target_Level <= 20 && r.adventure_Tier !== "Heroic") { continue; }
			if(start_Level >= 20 && r.adventure_Tier === "Heroic") { continue; }
		}
		else if(min_Entry_Lvl > target_Level) { continue; }
		const info = r._cached_Hub_Info || (r._cached_Hub_Info = (typeof get_Location_Hub_Info === "function" ? get_Location_Hub_Info(r.location) : { hub: "Other", realm: "Other", overhead: 1 }));
		const nodes = r._cached_Travel_Nodes || (r._cached_Travel_Nodes = (typeof get_Travel_Nodes_For_Location === "function" ? get_Travel_Nodes_For_Location(r.location) : []));
		// Precompute invariant per-quest XP / Weight / Timing baselines once (avoids ~130,000 redundant evaluations in the simulation loop)
		const q_Lvl = Math.max(1, Number(r.level || 1));
		const is_Heroic = String(r.adventure_Tier || "Heroic") === "Heroic";
		const base_T = Number((r.base_Time && r.base_Time[active_Timing_Profile_Name]) || 0);
		const door_Min = Math.max(0, Number((typeof get_Row_Hub_Door_Time === "function" ? get_Row_Hub_Door_Time(r) : Number((r.travel_Time && r.travel_Time[active_Timing_Profile_Name]) || 0)) || 0));
		const cur_Row_XP = Math.max(0, Number(r.total_Experience || 0));
		let cur_OL_Mult = 1.0;
		if(is_Heroic)
		{
			const cur_Diff = cur_Eff_Lvl_Global - q_Lvl;
			if(cur_Diff <= 2) { cur_OL_Mult = 1.0; }
			else if(cur_Diff === 3) { cur_OL_Mult = 0.90; }
			else if(cur_Diff === 4) { cur_OL_Mult = 0.75; }
			else if(cur_Diff === 5) { cur_OL_Mult = 0.50; }
			else if(cur_Diff === 6) { cur_OL_Mult = 0.25; }
			else if(cur_Diff === 7) { cur_OL_Mult = 0.10; }
			else { cur_OL_Mult = 0.01; }
		}
		const unpenalized_XP = cur_OL_Mult > 0.01 ? (cur_Row_XP / cur_OL_Mult) : (Number(r.base_Experience || 0) * 3.0);
		const raw_Base_W = (r._base_Weight_No_Proximity !== undefined)
			? Number(r._base_Weight_No_Proximity)
			: (typeof compute_Base_Weight_Without_Proximity === "function" ? compute_Base_Weight_Without_Proximity(r) : Number(r.total_Weight || 0));
		const unpenalized_W = cur_OL_Mult > 0.01 ? (raw_Base_W / cur_OL_Mult) : Math.max(0.5, unpenalized_XP / 10000);
		const chain_Prereqs = (flag_First && typeof get_Effective_Flagging_Prereqs_For_Quest === "function")
			? get_Effective_Flagging_Prereqs_For_Quest(r.adventure_Name, opener_Bypass)
			: null;
		pool.push({
			row: r,
			row_ID: get_Row_ID(r),
			hub: info.hub,
			realm: info.realm,
			nodes: nodes,
			q_Lvl: q_Lvl,
			is_Heroic: is_Heroic,
			base_T: base_T,
			door_Min: door_Min,
			unpenalized_XP: unpenalized_XP,
			unpenalized_W: unpenalized_W,
			chain_Prereqs: chain_Prereqs,
			is_Forced: is_Forced,
			is_Forced_Prereq: is_Forced_Prereq,
			min_Entry_Lvl: min_Entry_Lvl
		});
	}

	const get_XP_For_Lvl = (lv) => typeof get_Cumulative_XP_For_Level === "function" ? get_Cumulative_XP_For_Level(lv, life_Type) : (lv * 100000);
	let sim_Level = start_Level;
	let sim_XP = get_XP_For_Lvl(start_Level);
	const goal_XP = get_XP_For_Lvl(target_Level);
	let sim_Elapsed_Min = 0;
	let sim_Active_Quest_Min = 0;
	let sim_Transit_Min = 0;
	let sim_Service_Min = 0;
	let sim_Buff_Min_Left = buff_Cap_Min;
	const xp_Pot_Hours = Math.max(1.0, Math.min(6.0, Number(cfg.xp_Potion_Hours || 3.0)));
	const xp_Pot_Cap_Min = Math.round(xp_Pot_Hours * 60);
	let sim_XP_Pot_Min_Left = (active_Time_Log && active_Time_Log.xp_Pot_Active && active_Time_Log.xp_Pot_Remaining_Min > 0)
		? Math.min(xp_Pot_Cap_Min, Number(active_Time_Log.xp_Pot_Remaining_Min))
		: xp_Pot_Cap_Min;
	let sim_XP_Pot_Num = 1;
	const xp_Pot_Boundaries = [];
	const xp_Stone_Budget_Total = Math.max(0, Math.round(Number(cfg.xp_Stone_Budget_XP || 0)));
	let sim_Stone_XP_Left = xp_Stone_Budget_Total;
	let xp_Stones_Used_XP = 0;
	const xp_Stone_Strategy = String(cfg.xp_Stone_Strategy || "auto_optimal");
	const init_Fav = get_Current_Earned_Patron_Favor_Map();
	const sim_Patron_Favor = new Map(init_Fav.by_Patron);
	let sim_Total_Favor = init_Fav.total;
	let sim_Coin_Lords_Favor = sim_Patron_Favor.get("The Coin Lords") || 0;
	let sim_Claimed_Favor_Inv_Slots = (cfg.coin_Lords_Favor_Auto_Bags && !cfg.include_Favor_Pickups)
		? (sim_Coin_Lords_Favor >= 150 ? 40 : (sim_Coin_Lords_Favor >= 75 ? 20 : 0))
		: 0;
	let sim_Junk_Slots = 0;
	let sim_Named_Slots = 0;
	let acc_Favor = 0;
	let acc_Weight = 0;
	let trainer_Count = 0;
	let bank_Count = 0;
	let shop_Count = 0;
	let buff_Refreshes = 0;
	let favor_Pickups_Count = 0;
	let sagas_Claimed_Count = 0;
	const claimed_Favor_IDs = new Set();

	// Initialize Saga progress tracker from table_Body_Array for automatic Saga Turn-In scheduling!
	const sim_Sagas = new Map();
	const claimed_Map = (typeof claimed_Sagas_This_Life !== "undefined" && claimed_Sagas_This_Life) ? claimed_Sagas_This_Life : {};
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		if(!r || !r.saga_Contribution || r.saga_Contribution === "-") { continue; }
		const is_Done = r.completed === true || (typeof get_Completed_Difficulties_For_Row === "function" && get_Completed_Difficulties_For_Row(r).length > 0);
		const parts = String(r.saga_Contribution).split(", ");
		for(let p = 0; p < parts.length; p++)
		{
			const sk = parts[p].trim();
			if(!sk || sk === "-") { continue; }
			if(!sim_Sagas.has(sk))
			{
				const ti = typeof get_Saga_TurnIn_Info === "function" ? get_Saga_TurnIn_Info(sk) : { hub: "Eveningstar", npc: "Saga Giver", walk_Sec: 14 };
				sim_Sagas.set(sk, { name: sk, total: 0, done: 0, xp: 0, claimed: Boolean(claimed_Map[sk]), hub: ti.hub, npc: ti.npc, walk_Sec: ti.walk_Sec });
			}
			const s_Rec = sim_Sagas.get(sk);
			s_Rec.total++;
			s_Rec.xp += Number(r.saga_Experience || 0);
			if(is_Done) { s_Rec.done++; }
		}
	}
	const banked_Ready_Sagas = [];

	const cur_Start = typeof get_Effective_Current_Hub_Info === "function" ? get_Effective_Current_Hub_Info() : { hub: "Marketplace", source: "default" };
	let sim_Hub = cur_Start.hub || "Marketplace";
	let sim_Nodes = get_Travel_Nodes_For_Location(cur_Start.raw_Loc || sim_Hub);
	let sim_Entry_Portal = "__Default__";
	const start_Label = sim_Hub + (cur_Start.source === "auto_live" ? " (Live)" : "");

	const used_IDs = new Set();
	const quest_Steps = [];
	const timeline = [];
	const hubs_Set = new Set();
	const saga_Rem = typeof get_Optimal_Route_Remaining_Saga_Counts === "function" ? get_Optimal_Route_Remaining_Saga_Counts() : new Map();

	const get_Active_Inv_Cap = () =>
	{
		const ov = cfg.include_Favor_Pickups ? sim_Claimed_Favor_Inv_Slots : null;
		return compute_Cycle_Inventory_Capacity(cfg, sim_Coin_Lords_Favor, ov);
	};

	const push_Service = (kind, title, hub_Name, transit_Min, service_Min, detail_Note, used_Airship = false, xp_Gain = 0, weight_Gain = 0) =>
	{
		const tot = Number((transit_Min + service_Min).toFixed(2));
		sim_Elapsed_Min += tot;
		sim_Transit_Min += transit_Min;
		sim_Service_Min += service_Min;
		if(xp_Gain > 0)
		{
			const b_Cap = cfg.allow_Level_Banking && (sim_Level + 2 <= target_Level)
				? (get_XP_For_Lvl(sim_Level + 2) - 1)
				: get_XP_For_Lvl(Math.min(target_Level, sim_Level + 1));
			sim_XP = Math.min(Math.max(b_Cap, goal_XP), sim_XP + xp_Gain);
		}
		if(weight_Gain > 0) { acc_Weight += weight_Gain; }
		if(used_Airship)
		{
			sim_Buff_Min_Left = buff_Cap_Min;
			buff_Refreshes++;
		}
		// Guild Ship Buffs & XP Potions PAUSE in public areas (trainers, banks, shops, hub walks, airship, favor/saga NPCs)!
		if(kind === "trainer") { trainer_Count++; }
		else if(kind === "bank" || kind === "start_prep") { bank_Count++; }
		else if(kind === "shop") { shop_Count++; }
		else if(kind === "favor_pickup") { favor_Pickups_Count++; }
		else if(kind === "saga_claim") { sagas_Claimed_Count++; }
		const cap = get_Active_Inv_Cap();
		timeline.push({
			type: "service",
			service_Kind: kind,
			title: title,
			hub: hub_Name,
			transit_Min: transit_Min,
			service_Min: service_Min,
			step_Time: tot,
			sim_Level: sim_Level,
			sim_XP: sim_XP,
			xp_Gain: Math.round(xp_Gain || 0),
			weight_Gain: Number((weight_Gain || 0).toFixed(2)),
			elapsed_Min: Number(sim_Elapsed_Min.toFixed(1)),
			active_Quest_Min: Number(sim_Active_Quest_Min.toFixed(1)),
			buff_Min_Left: Math.round(sim_Buff_Min_Left),
			xp_Pot_Min_Left: Math.round(sim_XP_Pot_Min_Left),
			inv_Used: Math.round(sim_Junk_Slots + sim_Named_Slots),
			inv_Free: cap.free_Slots,
			detail: detail_Note
		});
	};

	// Memoize Turn-Aware Dijkstra paths per (nodes, entry_Portal, effective teleport tier) for the duration of this route run
	const path_Memo = new Map();
	const get_Memo_Paths = (nodes_Arr, a_Cfg, entry_P) =>
	{
		if(!nodes_Arr || nodes_Arr.length === 0 || typeof compute_Shortest_Travel_Paths_From !== "function") { return null; }
		const c = a_Cfg || raw_Access;
		const key = nodes_Arr.join(",") + "|" + (entry_P || "")
			+ "|" + (c.teleport_Spell ? 1 : 0) + (c.greater_Teleport ? 1 : 0)
			+ (c.royal_Guard_Mask ? 1 : 0) + (c.belt_Braided_Beards ? 1 : 0)
			+ (c.dragonmark_Passage ? 1 : 0) + (c.guild_Airship ? 1 : 0);
		let cached = path_Memo.get(key);
		if(!cached)
		{
			cached = compute_Shortest_Travel_Paths_From(nodes_Arr, c, time_Rules, travel_Map_State, mob_Cfg, entry_P);
			path_Memo.set(key, cached);
		}
		return cached;
	};

	const compute_Hop_To_Hub = (dest_Hub, access_Cfg) =>
	{
		if(!dest_Hub || dest_Hub === sim_Hub) { return { minutes: 0, via: "Same Hub", route: "Already in " + dest_Hub, used_Airship: false }; }
		const dest_Nodes = typeof get_Travel_Nodes_For_Location === "function" ? get_Travel_Nodes_For_Location(dest_Hub) : [dest_Hub];
		if(sim_Nodes && sim_Nodes.length > 0 && dest_Nodes.length > 0)
		{
			const paths = get_Memo_Paths(sim_Nodes, access_Cfg, sim_Entry_Portal);
			let best = null;
			for(let k = 0; k < dest_Nodes.length; k++)
			{
				const p = paths ? paths.get(dest_Nodes[k]) : null;
				if(p && (!best || p.minutes < best.minutes - 1e-6)) { best = p; }
			}
			if(best)
			{
				const used_Ship = /airship/i.test(best.route_Text || best.via_Label || "");
				return {
					minutes: Number((best.minutes + (used_Ship ? buff_Ref_Min : 0)).toFixed(2)),
					via: format_Short_Travel_Via_Label(best.via_Label) + (used_Ship ? " (+3s Buffs)" : ""),
					route: best.route_Text,
					used_Airship: used_Ship
				};
			}
		}
		return { minutes: Number((2 * time_Rules.min_Per_Load + 0.25).toFixed(2)), via: "Transit", route: "Transit to " + dest_Hub, used_Airship: false };
	};

	const run_Eligible_Favor_Pickups = (access_Cfg, allow_Remote_Route, is_Pre_TR_Sweep) =>
	{
		if(!cfg.include_Favor_Pickups || typeof DDO_FAVOR_REWARD_ROUTING === "undefined") { return; }
		const ready_Local = [];
		const ready_Remote = [];
		const ready_Pre_TR = [];
		for(let i = 0; i < DDO_FAVOR_REWARD_ROUTING.length; i++)
		{
			const rew = DDO_FAVOR_REWARD_ROUTING[i];
			if(claimed_Favor_IDs.has(rew.id)) { continue; }
			const rule = resolve_Effective_Favor_Reward_Rule(rew, cfg);
			if(rule.mode === "skip") { continue; }
			const cur_F = rew.patron === "__Total_Favor__" ? sim_Total_Favor : (sim_Patron_Favor.get(rew.patron) || 0);
			if(cur_F < rew.favor) { continue; }
			if(rule.mode === "pre_tr")
			{
				if(is_Pre_TR_Sweep) { ready_Pre_TR.push({ rew: rew, rule: rule }); }
			}
			else if(rew.hub === sim_Hub)
			{
				ready_Local.push({ rew: rew, rule: rule });
			}
			else if(allow_Remote_Route && rule.mode === "route")
			{
				ready_Remote.push({ rew: rew, rule: rule });
			}
		}

		// 1. Grab any ready reward right in our current hub (0 transit!)
		for(let i = 0; i < ready_Local.length; i++)
		{
			const { rew, rule } = ready_Local[i];
			claimed_Favor_IDs.add(rew.id);
			let extra_Note = "";
			if(rew.grants_Inv_Slots && cfg.coin_Lords_Favor_Auto_Bags)
			{
				sim_Claimed_Favor_Inv_Slots = Math.min(40, sim_Claimed_Favor_Inv_Slots + rew.grants_Inv_Slots);
				extra_Note = " · 🎒 +" + rew.grants_Inv_Slots + " Backpack Slots!";
			}
			const svc_M = Number(((rew.walk_Sec || 12) / 60).toFixed(2));
			push_Service("favor_pickup", "Favor Reward: " + rew.name, sim_Hub, 0, svc_M, rew.npc + " (" + rew.favor + " favor · W+" + rule.weight + ")" + extra_Note, false, 0, rule.weight);
		}

		// 2. Actively route to high-priority "route" rewards (e.g. Universal Trees, Coin Lords Tab #1, or user-promoted rewards)
		for(let i = 0; i < ready_Remote.length; i++)
		{
			const { rew, rule } = ready_Remote[i];
			if(claimed_Favor_IDs.has(rew.id)) { continue; }
			claimed_Favor_IDs.add(rew.id);
			const hop = compute_Hop_To_Hub(rew.hub, access_Cfg);
			let extra_Note = "";
			if(rew.grants_Inv_Slots && cfg.coin_Lords_Favor_Auto_Bags)
			{
				sim_Claimed_Favor_Inv_Slots = Math.min(40, sim_Claimed_Favor_Inv_Slots + rew.grants_Inv_Slots);
				extra_Note = " · 🎒 +" + rew.grants_Inv_Slots + " Backpack Slots!";
			}
			const svc_M = Number(((rew.walk_Sec || 12) / 60).toFixed(2));
			push_Service("favor_pickup", "Favor Reward: " + rew.name, rew.hub, hop.minutes, svc_M, rew.npc + " via " + hop.via + " (W+" + rule.weight + ")" + extra_Note, hop.used_Airship, 0, rule.weight);
			sim_Hub = rew.hub;
			sim_Nodes = get_Travel_Nodes_For_Location(sim_Hub);
			sim_Entry_Portal = "__Default__";
		}

		// 3. Pre-TR Sweep: bundle back-to-back Tomes (+2 @ 1750 & +5 @ 5000) in a single Harbor visit!
		if(is_Pre_TR_Sweep && ready_Pre_TR.length > 0)
		{
			const by_Hub = new Map();
			for(let i = 0; i < ready_Pre_TR.length; i++)
			{
				const h = ready_Pre_TR[i].rew.hub;
				if(!by_Hub.has(h)) { by_Hub.set(h, []); }
				by_Hub.get(h).push(ready_Pre_TR[i]);
			}
			by_Hub.forEach((items, h_Name) =>
			{
				const hop = compute_Hop_To_Hub(h_Name, access_Cfg);
				const names = items.map(x => x.rew.name).join(" + ");
				const tot_W = items.reduce((a, x) => a + x.rule.weight, 0);
				const tot_Sec = items.reduce((a, x) => a + (x.rew.walk_Sec || 12), 0) - (items.length > 1 ? ((items.length - 1) * 8) : 0);
				items.forEach(x => claimed_Favor_IDs.add(x.rew.id));
				const det = items[0].rew.npc + (items.length > 1 ? " (back-to-back pre-TR pickup!)" : " (pre-TR pickup)") + " · via " + hop.via + " · W+" + tot_W;
				push_Service("favor_pickup", "Pre-TR Favor Pickup: " + names, h_Name, hop.minutes, Number((tot_Sec / 60).toFixed(2)), det, hop.used_Airship, 0, tot_W);
				sim_Hub = h_Name;
				sim_Nodes = get_Travel_Nodes_For_Location(sim_Hub);
				sim_Entry_Portal = "__Default__";
			});
		}
	};

	const flush_Banked_Sagas_Tour = (access_Cfg, reason_Label) =>
	{
		if(banked_Ready_Sagas.length === 0) { return; }
		const by_Hub = new Map();
		while(banked_Ready_Sagas.length > 0)
		{
			const sg = banked_Ready_Sagas.shift();
			if(sg.claimed) { continue; }
			if(!by_Hub.has(sg.hub)) { by_Hub.set(sg.hub, []); }
			by_Hub.get(sg.hub).push(sg);
		}
		// Visit current hub first if it has banked sagas!
		const hub_Order = Array.from(by_Hub.keys()).sort((a, b) => (a === sim_Hub ? -1 : (b === sim_Hub ? 1 : 0)));
		for(let i = 0; i < hub_Order.length; i++)
		{
			const h_Name = hub_Order[i];
			const list = by_Hub.get(h_Name);
			const hop = compute_Hop_To_Hub(h_Name, access_Cfg);
			let tot_XP = 0;
			for(let k = 0; k < list.length; k++)
			{
				list[k].claimed = true;
				tot_XP += Math.round(list[k].xp || 0);
			}
			const svc_M = Number(((12 + (list.length - 1) * 6) / 60).toFixed(2));
			const saga_W = Number((tot_XP / 15000).toFixed(2));
			const title = list.length === 1
				? ("Saga Turn-In: " + list[0].name)
				: ("Saga Turn-In Bundle (" + list.length + " Sagas in " + h_Name + ")");
			const det = reason_Label + " · +" + tot_XP.toLocaleString() + " XP (" + list.map(s => s.name).join(", ") + ")";
			push_Service("saga_claim", title, h_Name, hop.minutes, svc_M, det, hop.used_Airship, tot_XP, saga_W);
			sim_Hub = h_Name;
			sim_Nodes = get_Travel_Nodes_For_Location(sim_Hub);
			sim_Entry_Portal = "__Default__";
		}
	};

	// Optional Opening Prep: Life Gear Setup at Bank + Guild Airship Buffs (+5% XP)
	if(cfg.include_Start_Of_Life_Prep)
	{
		const prep_Detail = raw_Access.guild_Airship
			? ("Withdraw life gear at Bank & click Guild Buff Bar (+5% XP, " + Number(cfg.airship_Buff_Hours).toFixed(1) + "h active quest duration; paused in public, +3s on deck)")
			: "Withdraw starting gear & consumables at Bank";
		push_Service("start_prep", "Start-of-Life Prep: Bank + Airship Buffs", sim_Hub, 0, raw_Access.guild_Airship ? 0.55 : 0.35, prep_Detail, Boolean(raw_Access.guild_Airship));
	}

	const apply_XP_Stones = (amount_XP, reason_Text) =>
	{
		const avail = Math.min(sim_Stone_XP_Left, Math.max(0, Math.round(amount_XP || 0)));
		if(avail <= 0) { return 0; }
		sim_Stone_XP_Left -= avail;
		xp_Stones_Used_XP += avail;
		const old_L = sim_Level;
		sim_XP = Math.min(goal_XP, sim_XP + avail);
		let new_L = sim_Level;
		while(new_L < target_Level && sim_XP >= get_XP_For_Lvl(new_L + 1)) { new_L++; }
		const lbl = "XP Stones: +" + avail.toLocaleString() + " XP" + (new_L > old_L ? (" (L" + old_L + " → L" + new_L + ")") : "");
		const stone_W = Number((avail / 15000).toFixed(2));
		push_Service("xp_stone", lbl, sim_Hub, 0, 0.10, reason_Text + " · Remaining budget: " + sim_Stone_XP_Left.toLocaleString() + " XP (0 active potion time used!)", false, 0, stone_W);
		if(new_L > old_L)
		{
			sim_Level = new_L;
			const tr_Access = typeof resolve_Effective_Travel_Access_Config === "function"
				? resolve_Effective_Travel_Access_Config(raw_Access, sim_Level, char_Classes)
				: raw_Access;
			const tr_Svc = pick_Best_Service_Hub_For("trainer", sim_Hub, sim_Nodes, sim_Entry_Portal, tr_Access, time_Rules, mob_Cfg, get_Memo_Paths);
			sim_Hub = tr_Svc.hub;
			sim_Nodes = get_Travel_Nodes_For_Location(sim_Hub);
			sim_Entry_Portal = "__Default__";
			const tr_Plan_Tgt = typeof get_Target_Trainer_Class_For_Level === "function" ? get_Target_Trainer_Class_For_Level(new_L) : null;
			const tr_Cls_Note = (tr_Plan_Tgt && tr_Plan_Tgt.exact_Class)
				? (" · " + (tr_Plan_Tgt.exact_Class === "Epic" ? "The Fatespinner" : (tr_Plan_Tgt.exact_Class + " Trainer")))
				: ((tr_Plan_Tgt && tr_Plan_Tgt.candidate_Classes && tr_Plan_Tgt.candidate_Classes.length > 1) ? (" · Nearest: " + tr_Plan_Tgt.candidate_Classes.join(" / ")) : "");
			push_Service("trainer", "Trainer: Level " + old_L + " → L" + new_L + " (from XP Stones)", sim_Hub, tr_Svc.transit_Min, tr_Svc.service_Min, tr_Svc.via + tr_Cls_Note + " · Immediate early-life power spike", tr_Svc.used_Airship);
		}
		return avail;
	};

	// Phase 1 Experience Stone Budget: Front-load start-of-life power spike (skip sluggish L1–L2 in auto_optimal, or burn full budget in frontload)
	if(sim_Stone_XP_Left > 0 && sim_Level < target_Level)
	{
		if(xp_Stone_Strategy === "frontload")
		{
			const need_Goal = Math.max(0, goal_XP - sim_XP);
			apply_XP_Stones(Math.min(sim_Stone_XP_Left, need_Goal), "Front-loaded XP Stone Budget at start of life");
		}
		else if(xp_Stone_Strategy === "auto_optimal" && sim_Level <= 2 && target_Level >= 3)
		{
			const xp_To_L3 = Math.max(0, get_XP_For_Lvl(Math.min(target_Level, 3)) - sim_XP);
			if(xp_To_L3 > 0)
			{
				apply_XP_Stones(Math.min(sim_Stone_XP_Left, xp_To_L3), "Auto-Optimal: Front-load L1–L2 power spike (L3 baseline unlocked)");
			}
		}
	}

	const is_Blocked_By_Flagging = (cand) =>
	{
		if(!cand.chain_Prereqs) { return false; }
		const prereqs = cand.chain_Prereqs;
		for(let i = 0; i < prereqs.length; i++)
		{
			if(!done_Names_Sim.has(prereqs[i])) { return true; }
		}
		return false;
	};

	// Dynamic Gianthold Farshifter unlock tracker (shared across Heroic & Epic this life!):
	// Discovering a giant territory in Heroic unlocks its Farshifter warp for Epic, cutting Epic door travel time!
	const sim_GH_Farshifts = (typeof get_Gianthold_Farshift_Unlock_States === "function")
		? get_Gianthold_Farshift_Unlock_States()
		: { stormeye: { unlocked: false }, stormfist: { unlocked: false }, stormheart: { unlocked: false } };
	const gh_Epic_Pool_By_Terr = { stormeye: 0, stormfist: 0, stormheart: 0 };
	if(target_Level >= 22 && typeof get_Gianthold_Quest_Territory_Id === "function")
	{
		for(let i = 0; i < pool.length; i++)
		{
			if(!pool[i].is_Heroic && pool[i].hub === "Gianthold")
			{
				const tid = get_Gianthold_Quest_Territory_Id(pool[i].row.adventure_Name);
				if(tid && gh_Epic_Pool_By_Terr[tid] !== undefined) { gh_Epic_Pool_By_Terr[tid]++; }
			}
		}
	}

	// Pre-evaluated per-level candidate table (reused across all iterations spent at the same sim_Level)
	const level_Eval_Cache = new Map();
	const get_Pre_Evaluated_Quests_For_Level = (lv) =>
	{
		let arr = level_Eval_Cache.get(lv);
		if(arr) { return arr; }
		arr = [];
		const gh_Mob_Cfg = (typeof travel_Map_State !== "undefined" && travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : null;
		const gh_Time_Rules = (typeof get_Proximity_Time_Rules === "function") ? get_Proximity_Time_Rules() : null;
		for(let i = 0; i < pool.length; i++)
		{
			const p = pool[i];
			const diff = lv - p.q_Lvl;
			if(p.is_Forced || p.is_Forced_Prereq)
			{
				if(lv < p.min_Entry_Lvl) { continue; }
			}
			else
			{
				if(!p.is_Heroic && lv < 20) { continue; }
				if(p.is_Heroic && lv >= 20 && diff > 4) { continue; }
				if(p.is_Heroic && (diff < -2 || diff > 5)) { continue; }
				if(!p.is_Heroic && (p.q_Lvl > lv + 4 || (lv < 28 && p.q_Lvl >= 30))) { continue; }
			}
			let ol_Mult = 1.0;
			if(p.is_Heroic)
			{
				if(diff <= 2) { ol_Mult = 1.0; }
				else if(diff === 3) { ol_Mult = 0.90; }
				else if(diff === 4) { ol_Mult = 0.75; }
				else if(diff === 5) { ol_Mult = 0.50; }
				else { ol_Mult = 0.25; }
			}
			let sweet_Mult = 1.0;
			if(p.is_Heroic)
			{
				const delta = Math.abs(diff - ideal_Offset);
				if(delta === 0) { sweet_Mult = 1.08; }
				else if(delta === 1) { sweet_Mult = 1.0; }
				else if(diff < ideal_Offset - 1) { sweet_Mult = 0.78; }
				else { sweet_Mult = 0.88; }
			}
			else
			{
				const d_Ep = Math.abs(p.q_Lvl - Math.min(34, lv + 1));
				sweet_Mult = d_Ep <= 2 ? 1.04 : (d_Ep <= 5 ? 0.96 : 0.86);
			}
			const under_L = Math.max(0, p.q_Lvl - lv);
			const over_Speed_Bonus = (diff >= ideal_Offset) ? 0.96 : 1.0;
			const quest_Active_Min = Math.max(0.15, p.base_T * (1 + under_L * slowdown_Pct) * over_Speed_Bonus);
			let eff_Door_Min = p.door_Min;
			let gh_Farshift_Info = null;
			let gh_Unlock_Credit_Min = 0;
			if(p.hub === "Gianthold" && typeof estimate_Gianthold_Quest_Door_Minutes === "function")
			{
				gh_Farshift_Info = estimate_Gianthold_Quest_Door_Minutes(p.row.adventure_Name, sim_GH_Farshifts, gh_Mob_Cfg, gh_Time_Rules);
				if(gh_Farshift_Info && Number.isFinite(gh_Farshift_Info.minutes))
				{
					eff_Door_Min = gh_Farshift_Info.minutes;
					// If Heroic will unlock a territory Farshifter that speeds up upcoming Epic quests in this cycle, credit amortized Epic transit savings!
					const tid = gh_Farshift_Info.territory_Id;
					if(p.is_Heroic && target_Level >= 22 && tid && sim_GH_Farshifts[tid] && !sim_GH_Farshifts[tid].unlocked && gh_Epic_Pool_By_Terr[tid] > 0)
					{
						gh_Unlock_Credit_Min = Math.min(0.65, gh_Epic_Pool_By_Terr[tid] * 0.22);
					}
				}
			}
			const local_Time = Math.max(0.15, quest_Active_Min + eff_Door_Min);
			const score_Time = Math.max(0.15, local_Time - gh_Unlock_Credit_Min);
			const sim_XP_Val = Math.round(p.unpenalized_XP * ol_Mult);
			const sim_Weight = Math.max(0.05, p.unpenalized_W * ol_Mult);
			arr.push({
				row: p.row,
				row_ID: p.row_ID,
				hub: p.hub,
				realm: p.realm,
				nodes: p.nodes,
				chain_Prereqs: p.chain_Prereqs,
				eligible: true,
				sim_XP: sim_XP_Val,
				sim_Weight: sim_Weight,
				quest_Active_Min: Number(quest_Active_Min.toFixed(2)),
				door_Min: Number(eff_Door_Min.toFixed(2)),
				local_Time: Number(local_Time.toFixed(2)),
				local_WT: sim_Weight / local_Time,
				score_WT: (sim_Weight * sweet_Mult) / score_Time,
				gh_Farshift_Info: gh_Farshift_Info,
				gh_Unlock_Credit_Min: gh_Unlock_Credit_Min,
				ol_Mult: ol_Mult,
				diff: diff,
				is_Forced: p.is_Forced,
				is_Forced_Prereq: p.is_Forced_Prereq,
				min_Entry_Lvl: p.min_Entry_Lvl
			});
		}
		level_Eval_Cache.set(lv, arr);
		return arr;
	};

	const max_Cycle_Steps = 280;
	let safety_Stalls = 0;
	for(let iter = 0; iter < max_Cycle_Steps; iter++)
	{
		const has_Pending_Forced_In_Cycle = pool.some(p => (p.is_Forced || p.is_Forced_Prereq) && !used_IDs.has(p.row_ID) && p.min_Entry_Lvl <= target_Level);
		if((sim_Level >= target_Level || sim_XP >= goal_XP) && !has_Pending_Forced_In_Cycle) { break; }
		const access_Cfg = typeof resolve_Effective_Travel_Access_Config === "function"
			? resolve_Effective_Travel_Access_Config(raw_Access, sim_Level, char_Classes)
			: raw_Access;

		// Build currently eligible quests at sim_Level (from pre-evaluated level cache!)
		const lvl_Pool = get_Pre_Evaluated_Quests_For_Level(sim_Level);
		const cands = [];
		for(let i = 0; i < lvl_Pool.length; i++)
		{
			const ev = lvl_Pool[i];
			if(used_IDs.has(ev.row_ID) || is_Blocked_By_Flagging(ev)) { continue; }
			cands.push(ev);
		}

		// If banked XP allows leveling AND either no eligible quests left OR we hit a good Trainer trigger, visit a Trainer!
		const next_Lvl_XP = get_XP_For_Lvl(sim_Level + 1);
		const bank_Cap_XP = cfg.allow_Level_Banking && (sim_Level + 2 <= target_Level)
			? (get_XP_For_Lvl(sim_Level + 2) - 1)
			: next_Lvl_XP;
		const can_Take_Level = sim_XP >= next_Lvl_XP;
		const has_Sweet_Spot_Now = cands.some(c => c.diff >= ideal_Offset - 1 && c.diff <= ideal_Offset);
		const cur_Has_Trainers = get_Hub_Service_Capabilities(sim_Hub).has_Trainers;
		const unlocks_Key_Milestone = (sim_Level + 1 === 7 && raw_Access.teleport_Spell)
			|| (sim_Level + 1 === 11 && (raw_Access.greater_Teleport || raw_Access.royal_Guard_Mask))
			|| (sim_Level + 1 === 26 && raw_Access.belt_Braided_Beards)
			|| gear_Swap_Set.has(sim_Level + 1);
		const near_Bank_Cap = sim_XP >= (bank_Cap_XP - 4500);

		const should_Take_Level_Now = can_Take_Level && sim_Level < target_Level && (
			cands.length === 0
			|| !cfg.allow_Level_Banking
			|| near_Bank_Cap
			|| (!has_Sweet_Spot_Now)
			|| (cur_Has_Trainers && unlocks_Key_Milestone)
			|| (sim_XP >= goal_XP && has_Pending_Forced_In_Cycle)
		);

		if(should_Take_Level_Now)
		{
			const old_Lvl = sim_Level;
			let new_Lvl = sim_Level;
			const crossed_Gear = [];
			while(new_Lvl < target_Level && sim_XP >= get_XP_For_Lvl(new_Lvl + 1))
			{
				new_Lvl++;
				if(gear_Swap_Set.has(new_Lvl)) { crossed_Gear.push("L" + new_Lvl); }
			}
			const svc = pick_Best_Service_Hub_For("trainer", sim_Hub, sim_Nodes, sim_Entry_Portal, access_Cfg, time_Rules, mob_Cfg, get_Memo_Paths);
			sim_Level = new_Lvl;
			sim_Hub = svc.hub;
			sim_Nodes = get_Travel_Nodes_For_Location(sim_Hub);
			sim_Entry_Portal = "__Default__";

			const unlocks = [];
			if(old_Lvl < 7 && new_Lvl >= 7 && raw_Access.teleport_Spell) { unlocks.push("Teleport unlocked!"); }
			if(old_Lvl < 11 && new_Lvl >= 11 && raw_Access.greater_Teleport) { unlocks.push("Greater TP unlocked!"); }
			if(old_Lvl < 11 && new_Lvl >= 11 && raw_Access.royal_Guard_Mask) { unlocks.push("Royal Guard Mask!"); }
			if(old_Lvl < 26 && new_Lvl >= 26 && raw_Access.belt_Braided_Beards) { unlocks.push("Belt of Braided Beards (3/rest TP)!"); }
			const do_Gear_Here = crossed_Gear.length > 0;
			let extra_Bank_Min = 0;
			if(do_Gear_Here)
			{
				const h_Cap = get_Hub_Service_Capabilities(sim_Hub);
				extra_Bank_Min = h_Cap.has_Outdoor_Bank ? 0.25 : 0.45;
				sim_Named_Slots = 0;
				sim_Junk_Slots = 0;
				bank_Count++;
			}
			const tr_Plan_Tgt = typeof get_Target_Trainer_Class_For_Level === "function" ? get_Target_Trainer_Class_For_Level(new_Lvl) : null;
			const tr_Cls_Label = (tr_Plan_Tgt && tr_Plan_Tgt.exact_Class)
				? (" · " + (tr_Plan_Tgt.exact_Class === "Epic" ? "The Fatespinner" : (tr_Plan_Tgt.exact_Class + " Trainer")))
				: ((tr_Plan_Tgt && tr_Plan_Tgt.candidate_Classes && tr_Plan_Tgt.candidate_Classes.length > 1) ? (" · Nearest: " + tr_Plan_Tgt.candidate_Classes.join(" / ")) : "");
			const lbl = "Trainer: Level " + old_Lvl + " → L" + new_Lvl + tr_Cls_Label + (do_Gear_Here ? (" + Bank Gear Swap (" + crossed_Gear.join("/") + ")") : "");
			const det = svc.via + (unlocks.length > 0 ? (" · " + unlocks.join(" · ")) : "") + (do_Gear_Here ? " · Swapped gear & banked loot" : "");
			push_Service("trainer", lbl, sim_Hub, svc.transit_Min, Number((svc.service_Min + extra_Bank_Min).toFixed(2)), det, svc.used_Airship);
			// Opportunistically grab any nearby Favor reward in the Trainer hub!
			run_Eligible_Favor_Pickups(access_Cfg, false, false);
			safety_Stalls = 0;
			continue;
		}

		// Dynamic Saga Slump Detector: if we banked completed Sagas and hit a low-W/T XP slump level (<78% of cycle median W/T), cash them in right now to leap past the slump!
		if(cfg.saga_Claim_Strategy === "dynamic_slump" && banked_Ready_Sagas.length > 0 && quest_Steps.length >= 6 && cands.length > 0)
		{
			const running_Avg_WT = acc_Weight / Math.max(1, sim_Elapsed_Min);
			const top_Cand_WT = cands.reduce((mx, c) => Math.max(mx, c.local_WT || 0), 0);
			if(top_Cand_WT < running_Avg_WT * 0.78)
			{
				flush_Banked_Sagas_Tour(access_Cfg, "Dynamic Slump Skip at L" + sim_Level + " (top W/T " + top_Cand_WT.toFixed(2) + " < 78% cycle avg " + running_Avg_WT.toFixed(2) + ")");
				continue;
			}
		}

		// Phase 2 & 3 Experience Stone Budget: Finish cycle cleanly, nudge Teleport/Greater TP milestones, or leap past low-W/T slumps!
		if(sim_Stone_XP_Left > 0 && sim_Level < target_Level)
		{
			const rem_To_Goal = Math.max(0, goal_XP - sim_XP);
			if(rem_To_Goal > 0 && sim_Stone_XP_Left >= rem_To_Goal)
			{
				apply_XP_Stones(rem_To_Goal, "Cycle Finish Top-Off: Completed L" + target_Level + " with remaining XP Stones");
				continue;
			}
			if(quest_Steps.length >= 4 && cands.length > 0 && xp_Stone_Strategy !== "frontload")
			{
				const running_Avg_WT = acc_Weight / Math.max(1, sim_Elapsed_Min);
				const top_Cand_WT = cands.reduce((mx, c) => Math.max(mx, c.local_WT || 0), 0);
				const rem_Next_Lvl = Math.max(0, get_XP_For_Lvl(sim_Level + 1) - sim_XP);
				const is_TP_Nudge = ((sim_Level === 6 && raw_Access.teleport_Spell) || (sim_Level === 10 && (raw_Access.greater_Teleport || raw_Access.royal_Guard_Mask)))
					&& rem_Next_Lvl >= 2000 && rem_Next_Lvl <= sim_Stone_XP_Left && rem_Next_Lvl <= (get_XP_For_Lvl(sim_Level + 1) - get_XP_For_Lvl(sim_Level)) * 0.35;
				if(is_TP_Nudge)
				{
					apply_XP_Stones(rem_Next_Lvl, "Milestone Nudge: Unlocked L" + (sim_Level + 1) + " Teleport tier early");
					continue;
				}
				if(top_Cand_WT < running_Avg_WT * 0.82 && rem_Next_Lvl >= 2500)
				{
					const spend = Math.min(sim_Stone_XP_Left, rem_Next_Lvl);
					if(spend >= 5000 || spend >= rem_Next_Lvl)
					{
						apply_XP_Stones(spend, "Dynamic Slump Skip at L" + sim_Level + " (top W/T " + top_Cand_WT.toFixed(2) + " < 82% avg " + running_Avg_WT.toFixed(2) + ")");
						continue;
					}
				}
			}
		}

		if(cands.length === 0)
		{
			// No remaining eligible quests at current level and can't level up -> widen once or stop cleanly
			safety_Stalls++;
			if(safety_Stalls >= 2) { break; }
			if(sim_Level < target_Level) { sim_Level++; continue; }
			break;
		}
		safety_Stalls = 0;

		// Compute Turn-Aware Dijkstra paths from current simulated hub (memoized!)
		const paths = get_Memo_Paths(sim_Nodes, access_Cfg, sim_Entry_Portal);

		const get_Transit_To = (cand) =>
		{
			if(cand.hub === sim_Hub) { return { loads: 0, minutes: 0, via: "Same Hub", route: "0 loads (Same hub)", used_Airship: false }; }
			let best = null;
			if(paths)
			{
				for(let k = 0; k < cand.nodes.length; k++)
				{
					const p = paths.get(cand.nodes[k]);
					if(p && (!best || p.minutes < best.minutes - 1e-6)) { best = p; }
				}
			}
			if(best)
			{
				const used_Ship = /airship/i.test(best.route_Text || best.via_Label || "");
				const extra_Buff = used_Ship ? buff_Ref_Min : 0;
				return {
					loads: best.loads,
					minutes: Number((best.minutes + extra_Buff).toFixed(2)),
					via: format_Short_Travel_Via_Label(best.via_Label) + (used_Ship ? " (+3s Buffs)" : ""),
					route: best.route_Text + (used_Ship ? " · +3s Airship Buffs refreshed" : ""),
					used_Airship: used_Ship
				};
			}
			return { loads: 2, minutes: Number((2 * time_Rules.min_Per_Load + 2 * time_Rules.walk_Extra_Min).toFixed(2)), via: "Transit", route: "~2 loads", used_Airship: false };
		};

		// Group eligible candidates by hub and score amortized Hub Batch W/T
		const by_Hub = new Map();
		for(let i = 0; i < cands.length; i++)
		{
			const c = cands[i];
			if(!by_Hub.has(c.hub)) { by_Hub.set(c.hub, []); }
			by_Hub.get(c.hub).push(c);
		}
		const sorted_WTs = cands.map(c => c.score_WT).sort((a, b) => a - b);
		const ref_WT = sorted_WTs[Math.floor(sorted_WTs.length * 0.50)] || 0.25;
		const floor_WT = ref_WT * 0.72;

		const hub_Evals = [];
		for(const [h_Name, h_Cands] of by_Hub.entries())
		{
			h_Cands.sort((a, b) => b.score_WT - a.score_WT);
			const lead = h_Cands[0];
			const tr = get_Transit_To(lead);
			let bw = 0;
			let bt = tr.minutes;
			let bcnt = 0;
			for(let j = 0; j < h_Cands.length && j < 12; j++)
			{
				const cj = h_Cands[j];
				if(j > 0 && !cj.is_Forced && !cj.is_Forced_Prereq && cj.score_WT < Math.min((bw / Math.max(0.1, bt)) * 0.78, floor_WT)) { break; }
				bw += cj.sim_Weight;
				bt += cj.local_Time;
				bcnt++;
			}
			const batch_WT = bw / Math.max(0.1, bt);
			const is_Same = h_Name === sim_Hub;
			// Small bonus if buffs are getting low (<45m) and transiting to this hub passes through the Guild Airship for free!
			const buff_Synergy = (sim_Buff_Min_Left <= 45 && tr.used_Airship) ? 1.15 : 1.0;
			const stay_Bonus = is_Same ? 1.15 : 1.0;
			const cluster_Bonus = 1 + Math.min(0.14, Math.max(0, bcnt - 1) * 0.018);
			hub_Evals.push({
				hub_Name: h_Name,
				lead: lead,
				transit: tr,
				batch_Cnt: bcnt,
				batch_WT: batch_WT,
				is_Same: is_Same,
				final_Score: batch_WT * stay_Bonus * cluster_Bonus * buff_Synergy
			});
		}
		hub_Evals.sort((a, b) => b.final_Score - a.final_Score);
		let win = hub_Evals[0];
		// Zero-detour grab: prioritize any eligible forced quest (or its prereq) right in our current hub!
		const same_Hub_Forced = cands.filter(c => c.hub === sim_Hub && (c.is_Forced || c.is_Forced_Prereq));
		if(same_Hub_Forced.length > 0)
		{
			same_Hub_Forced.sort((a, b) => (b.is_Forced_Prereq ? 1 : 0) - (a.is_Forced_Prereq ? 1 : 0) || b.score_WT - a.score_WT);
			const fc = same_Hub_Forced[0];
			win = {
				hub_Name: fc.hub,
				lead: fc,
				transit: get_Transit_To(fc),
				batch_Cnt: same_Hub_Forced.length,
				batch_WT: fc.local_WT,
				is_Same: true,
				final_Score: Infinity
			};
		}
		else if((sim_Level >= target_Level || sim_XP >= goal_XP) && has_Pending_Forced_In_Cycle)
		{
			const forced_Ready = cands.filter(c => c.is_Forced || c.is_Forced_Prereq);
			if(forced_Ready.length > 0)
			{
				let best_F = null, best_F_Tr = null;
				for(let fi = 0; fi < forced_Ready.length; fi++)
				{
					const fc = forced_Ready[fi];
					const ft = get_Transit_To(fc);
					if(!best_F || ft.minutes < best_F_Tr.minutes - 1e-6 || (Math.abs(ft.minutes - best_F_Tr.minutes) <= 1e-6 && fc.score_WT > best_F.score_WT))
					{
						best_F = fc; best_F_Tr = ft;
					}
				}
				win = {
					hub_Name: best_F.hub,
					lead: best_F,
					transit: best_F_Tr,
					batch_Cnt: 1,
					batch_WT: best_F.local_WT,
					is_Same: best_F.hub === sim_Hub,
					final_Score: Infinity
				};
			}
			else
			{
				break;
			}
		}
		else if(!win.is_Same)
		{
			// Also promote a pending forced quest if it sits in a 0-1 load hub once we hit its base level!
			const ready_At_Lvl_Forced = cands.filter(c => (c.is_Forced || c.is_Forced_Prereq) && sim_Level >= Number(c.row.level || 1));
			let cheap_Forced = null, cheap_Tr = null;
			for(let fi = 0; fi < ready_At_Lvl_Forced.length; fi++)
			{
				const fc = ready_At_Lvl_Forced[fi];
				const ft = get_Transit_To(fc);
				if(ft.loads <= 1 && (!cheap_Forced || ft.minutes < cheap_Tr.minutes - 1e-6))
				{
					cheap_Forced = fc; cheap_Tr = ft;
				}
			}
			if(cheap_Forced)
			{
				win = {
					hub_Name: cheap_Forced.hub,
					lead: cheap_Forced,
					transit: cheap_Tr,
					batch_Cnt: 1,
					batch_WT: cheap_Forced.local_WT,
					is_Same: cheap_Forced.hub === sim_Hub,
					final_Score: Infinity
				};
			}
			else
			{
				const cur_Ev = hub_Evals.find(h => h.is_Same);
				if(cur_Ev && cur_Ev.lead.score_WT >= floor_WT && cur_Ev.lead.score_WT >= win.batch_WT * 0.84)
				{
					win = cur_Ev;
				}
			}
		}

		// If buffs are critically low (<= 25m) and we are changing hubs WITHOUT an Airship hop, insert a dedicated Airship Buff Refresh!
		if(raw_Access.guild_Airship && !win.is_Same && !win.transit.used_Airship && sim_Buff_Min_Left <= 25)
		{
			const buff_Svc = pick_Best_Service_Hub_For("airship_buff", sim_Hub, sim_Nodes, sim_Entry_Portal, access_Cfg, time_Rules, mob_Cfg, get_Memo_Paths);
			push_Service("airship_buff", "Airship Buff Refresh (+5% XP · " + Number(cfg.airship_Buff_Hours).toFixed(1) + "h)", "__Guild_Airship__", buff_Svc.transit_Min, buff_Svc.service_Min, "Buffs low (" + Math.round(sim_Buff_Min_Left) + "m left) — quick +3s deck refresh", true);
			sim_Hub = "__Guild_Airship__";
			sim_Nodes = ["__Guild_Airship__"];
			sim_Entry_Portal = "__Default__";
			// Re-evaluate transit directly from Guild Airship to win.lead (memoized!)
			const p_From_Ship = get_Memo_Paths(["__Guild_Airship__"], access_Cfg, "__Default__");
			let best_S = null;
			for(let k = 0; k < win.lead.nodes.length; k++)
			{
				const p = p_From_Ship.get(win.lead.nodes[k]);
				if(p && (!best_S || p.minutes < best_S.minutes)) { best_S = p; }
			}
			if(best_S)
			{
				win.transit = { loads: best_S.loads, minutes: best_S.minutes, via: format_Short_Travel_Via_Label(best_S.via_Label), route: best_S.route_Text, used_Airship: true };
			}
		}

		const chosen = win.lead;
		const tr = win.transit;
		const step_Time = Number((tr.minutes + chosen.local_Time).toFixed(2));
		used_IDs.add(chosen.row_ID);
		done_Names_Sim.add(chosen.row.adventure_Name);
		hubs_Set.add(chosen.hub);

		// Unlock Gianthold Farshifter territory when completing any quest there (Heroic unlocks Epic too!)
		let gh_Unlocked_Now_Lbl = "";
		if(chosen.hub === "Gianthold" && typeof get_Gianthold_Quest_Territory_Id === "function")
		{
			const tid = get_Gianthold_Quest_Territory_Id(chosen.row.adventure_Name);
			if(tid && sim_GH_Farshifts[tid] && !sim_GH_Farshifts[tid].unlocked)
			{
				const fp_U = typeof get_Gianthold_Farshift_Point_By_Id === "function" ? get_Gianthold_Farshift_Point_By_Id(tid) : null;
				sim_GH_Farshifts[tid] = {
					unlocked: true,
					mode: "sim",
					unlocked_By: chosen.row.adventure_Name + (sim_Level < 20 ? " (Heroic)" : " (Epic)")
				};
				level_Eval_Cache.clear();
				gh_Unlocked_Now_Lbl = fp_U ? ("🔓 Unlocks Farshifter: " + fp_U.short + (sim_Level < 20 && target_Level >= 22 ? " (for Epic!)" : "")) : "";
			}
		}

		// Advance clock, Active In-Quest Time, Airship Buff timer (quest-only!), XP Potion boundaries (quest-only!), XP, Favor, & Coin Lords Backpack Unlocks
		const q_Active = Number(chosen.quest_Active_Min || chosen.local_Time || 0);
		sim_Elapsed_Min += step_Time;
		sim_Active_Quest_Min += q_Active;
		sim_Transit_Min += tr.minutes + Number(chosen.door_Min || 0);
		if(tr.used_Airship)
		{
			sim_Buff_Min_Left = Math.max(0, buff_Cap_Min - q_Active);
			buff_Refreshes++;
		}
		else
		{
			// Guild Ship Buffs pause in public areas — tick down ONLY by active in-quest time!
			sim_Buff_Min_Left = Math.max(0, sim_Buff_Min_Left - q_Active);
		}
		let xp_Pot_Expired_Here = false;
		let xp_Pot_Expired_Num = 0;
		sim_XP_Pot_Min_Left -= q_Active;
		while(sim_XP_Pot_Min_Left <= 0)
		{
			xp_Pot_Expired_Here = true;
			xp_Pot_Expired_Num = sim_XP_Pot_Num;
			xp_Pot_Boundaries.push({ pot_Num: sim_XP_Pot_Num, step_Num: quest_Steps.length + 1, quest_Name: chosen.row.adventure_Name, active_Min: Number(sim_Active_Quest_Min.toFixed(1)) });
			sim_XP_Pot_Num++;
			sim_XP_Pot_Min_Left += xp_Pot_Cap_Min;
		}
		sim_XP = Math.min(bank_Cap_XP, sim_XP + chosen.sim_XP);
		acc_Weight += chosen.sim_Weight;
		const q_Favor = Number(chosen.row.available_Favor || chosen.row.total_Favor || 0);
		acc_Favor += q_Favor;
		const q_Total_Fav = Number(chosen.row.total_Favor || q_Favor || 0);
		sim_Total_Favor += q_Total_Fav;
		const pat_Key = String(chosen.row.patron || "").trim();
		if(pat_Key && pat_Key !== "-")
		{
			sim_Patron_Favor.set(pat_Key, (sim_Patron_Favor.get(pat_Key) || 0) + q_Total_Fav);
		}

		let favor_Unlock_Note = "";
		if(pat_Key.toLowerCase() === "the coin lords")
		{
			const prev_CL = sim_Coin_Lords_Favor;
			sim_Coin_Lords_Favor = sim_Patron_Favor.get(pat_Key) || sim_Coin_Lords_Favor;
			if(cfg.coin_Lords_Favor_Auto_Bags)
			{
				if(prev_CL < 75 && sim_Coin_Lords_Favor >= 75) { favor_Unlock_Note = "🎒 Coin Lords 75 Ready (Marketplace NPC)"; }
				else if(prev_CL < 150 && sim_Coin_Lords_Favor >= 150) { favor_Unlock_Note = "🎒 Coin Lords 150 Ready (Harbor Portable Hole NPC)"; }
			}
		}

		// Two-tier inventory pressure update (Junk vs. Keepable Named items)
		const eff_Diff = typeof get_Effective_Difficulty === "function" ? get_Effective_Difficulty(chosen.row) : "R1";
		const diff_Short = eff_Diff === "Reaper"
			? ("R" + (typeof get_Preferred_Reaper_Level === "function" ? get_Preferred_Reaper_Level(chosen.row) : 1))
			: eff_Diff;
		const loot_Est = estimate_Quest_Loot_Slots(chosen.row, diff_Short, cfg, wl_Set);
		sim_Junk_Slots += loot_Est.junk_Slots;
		sim_Named_Slots += loot_Est.named_Slots;
		const cap_Now = get_Active_Inv_Cap();

		const sweet_Tag = chosen.is_Forced
			? ("🎯 Forced Quest (fastest detour at L" + sim_Level + ")")
			: (chosen.is_Forced_Prereq
				? ("🎯 Prereq for Forced Quest (at L" + sim_Level + ")")
				: (chosen.diff === ideal_Offset ? ("Ideal +" + ideal_Offset + " lvl") : ("at L" + sim_Level + " (Q L" + chosen.row.level + ")")));
		let why = sweet_Tag + (win.is_Same ? " · Hub sweep" : (" · " + win.batch_Cnt + "q hub batch"));
		if(chosen.gh_Farshift_Info && chosen.gh_Farshift_Info.used_Farshifter)
		{
			why += " · ⚡ Farshifter: " + chosen.gh_Farshift_Info.farshift_Label + (chosen.gh_Farshift_Info.unlocked_By ? (" (via " + chosen.gh_Farshift_Info.unlocked_By + ")") : "") + " (−" + chosen.gh_Farshift_Info.saved_Min.toFixed(2) + "m)";
		}
		else if(gh_Unlocked_Now_Lbl)
		{
			why += " · " + gh_Unlocked_Now_Lbl;
		}
		if(tr.used_Airship) { why += " · ⚡ +3s Airship Buffs"; }
		if(xp_Pot_Expired_Here) { why += " · 🧪 " + xp_Pot_Hours + "h Pot #" + xp_Pot_Expired_Num + " expires"; }
		if(favor_Unlock_Note) { why += " · " + favor_Unlock_Note; }

		const q_Step_Obj = {
			type: "quest",
			step_Num: quest_Steps.length + 1,
			row: chosen.row,
			row_ID: chosen.row_ID,
			difficulty: diff_Short,
			hub: chosen.hub,
			transit: tr,
			step_Time: step_Time,
			quest_Active_Min: q_Active,
			sim_Level: sim_Level,
			sim_XP: chosen.sim_XP,
			cum_XP: sim_XP,
			elapsed_Min: Number(sim_Elapsed_Min.toFixed(1)),
			active_Quest_Min: Number(sim_Active_Quest_Min.toFixed(1)),
			buff_Min_Left: Math.round(sim_Buff_Min_Left),
			xp_Pot_Num: sim_XP_Pot_Num,
			xp_Pot_Min_Left: Math.round(sim_XP_Pot_Min_Left),
			xp_Pot_Expired_Here: xp_Pot_Expired_Here,
			xp_Pot_Expired_Num: xp_Pot_Expired_Num,
			inv_Used: Math.round(sim_Junk_Slots + sim_Named_Slots),
			inv_Free: cap_Now.free_Slots,
			eff_WT: Number((chosen.sim_Weight / Math.max(0.1, step_Time)).toFixed(2)),
			is_Forced_Quest: Boolean(chosen.is_Forced),
			why: why
		};
		quest_Steps.push(q_Step_Obj);
		timeline.push(q_Step_Obj);

		sim_Hub = chosen.hub;
		sim_Nodes = chosen.nodes.length > 0 ? chosen.nodes : get_Travel_Nodes_For_Location(chosen.hub);
		sim_Entry_Portal = "__Default__";

		// Check Saga completion & schedule immediate turn-in or L20 Epic bank!
		if(cfg.saga_Claim_Strategy !== "skip" && chosen.row.saga_Contribution && chosen.row.saga_Contribution !== "-")
		{
			const s_Parts = String(chosen.row.saga_Contribution).split(", ");
			const vip_Off = cfg.saga_Use_VIP_Skip ? 1 : 0;
			for(let sp = 0; sp < s_Parts.length; sp++)
			{
				const sk = s_Parts[sp].trim();
				const s_Rec = sim_Sagas.get(sk);
				if(!s_Rec || s_Rec.claimed) { continue; }
				s_Rec.done++;
				if(s_Rec.done >= Math.max(1, s_Rec.total - vip_Off))
				{
					const running_Avg_WT = quest_Steps.length >= 4 ? (acc_Weight / Math.max(1, sim_Elapsed_Min)) : 0;
					const in_Slump_Now = running_Avg_WT > 0 && win.batch_WT < running_Avg_WT * 0.80;
					if(cfg.saga_Claim_Strategy === "dynamic_slump" && !in_Slump_Now && sim_Level < target_Level - 1)
					{
						if(!banked_Ready_Sagas.includes(s_Rec)) { banked_Ready_Sagas.push(s_Rec); }
					}
					else
					{
						s_Rec.claimed = true;
						const hop_S = compute_Hop_To_Hub(s_Rec.hub, access_Cfg);
						const svc_M = Number(((s_Rec.walk_Sec || 12) / 60).toFixed(2));
						const saga_XP = Math.round(s_Rec.xp || 0);
						const saga_W = Number((saga_XP / 15000).toFixed(2));
						push_Service("saga_claim", "Saga Turn-In: " + s_Rec.name, s_Rec.hub, hop_S.minutes, svc_M, s_Rec.npc + " · +" + saga_XP.toLocaleString() + " XP" + (vip_Off ? " (VIP Skip)" : ""), hop_S.used_Airship, saga_XP, saga_W);
						sim_Hub = s_Rec.hub;
						sim_Nodes = get_Travel_Nodes_For_Location(sim_Hub);
						sim_Entry_Portal = "__Default__";
					}
				}
			}
		}

		// Opportunistically grab any "nearby" Favor reward in this hub AND actively route any "route" reward whose threshold we just crossed!
		run_Eligible_Favor_Pickups(access_Cfg, true, false);

		// Trigger Shop Sell-Off or Bank Dump if inventory pressure crosses 88% of free slots!
		const inv_Total = sim_Junk_Slots + sim_Named_Slots;
		if(inv_Total >= cap_Now.free_Slots * 0.88)
		{
			if(sim_Named_Slots >= cap_Now.free_Slots * 0.52)
			{
				const b_Svc = pick_Best_Service_Hub_For("bank", sim_Hub, sim_Nodes, sim_Entry_Portal, access_Cfg, time_Rules, mob_Cfg, get_Memo_Paths);
				const cleared_Named = Math.round(sim_Named_Slots);
				const cleared_Junk = Math.round(sim_Junk_Slots);
				sim_Named_Slots = 0;
				sim_Junk_Slots = 0;
				push_Service("bank", "Bank Deposit (Named Loot Full)", b_Svc.hub, b_Svc.transit_Min, b_Svc.service_Min, "Stowed ~" + cleared_Named + " named items" + (cleared_Junk > 0 ? (" & sold ~" + cleared_Junk + " junk") : "") + " (" + b_Svc.via + ")", b_Svc.used_Airship);
				if(b_Svc.hub !== sim_Hub)
				{
					sim_Hub = b_Svc.hub;
					sim_Nodes = get_Travel_Nodes_For_Location(sim_Hub);
					sim_Entry_Portal = "__Default__";
				}
			}
			else if(sim_Junk_Slots > 0)
			{
				const s_Svc = pick_Best_Service_Hub_For("shop", sim_Hub, sim_Nodes, sim_Entry_Portal, access_Cfg, time_Rules, mob_Cfg);
				const cleared_Junk = Math.round(sim_Junk_Slots);
				sim_Junk_Slots = 0;
				push_Service("shop", "Quick Shop Sell-Off (Junk Loot)", s_Svc.hub, 0, s_Svc.service_Min, "Sold ~" + cleared_Junk + " random items (" + Math.round(sim_Named_Slots) + "/" + cap_Now.free_Slots + " named slots kept)", false);
			}
		}
	}

	// End-of-cycle: flush any remaining banked Sagas & run Pre-TR Favor Tome sweep (+2 & +5 back-to-back in Harbor!)
	const final_Access_Cfg = typeof resolve_Effective_Travel_Access_Config === "function"
		? resolve_Effective_Travel_Access_Config(raw_Access, sim_Level, char_Classes)
		: raw_Access;
	if(banked_Ready_Sagas.length > 0)
	{
		flush_Banked_Sagas_Tour(final_Access_Cfg, "End-of-Cycle Banked Saga Turn-In");
	}
	run_Eligible_Favor_Pickups(final_Access_Cfg, true, true);

	// Spatially uncross (2-Opt) consecutive quest runs inside mapped hubs so each Hub Pass flows smoothly!
	if(typeof DDO_HUB_MAP_DATA !== "undefined" && typeof order_Hub_Points_With_2Opt === "function" && quest_Steps.length >= 3)
	{
		let run_S = 0;
		while(run_S < quest_Steps.length)
		{
			const h_Name = quest_Steps[run_S].hub;
			let run_E = run_S;
			while(run_E + 1 < quest_Steps.length && quest_Steps[run_E + 1].hub === h_Name && quest_Steps[run_E + 1].sim_Level === quest_Steps[run_S].sim_Level)
			{
				run_E++;
			}
			const h_Data = DDO_HUB_MAP_DATA[h_Name];
			const uv_Stub = (!h_Data && typeof DDO_HUB_MAP_MANIFEST !== "undefined" && DDO_HUB_MAP_MANIFEST && DDO_HUB_MAP_MANIFEST.uv_Stubs)
				? DDO_HUB_MAP_MANIFEST.uv_Stubs[h_Name]
				: null;
			if((run_E - run_S + 1) >= 3 && ((h_Data && Array.isArray(h_Data.quests)) || (uv_Stub && uv_Stub.quests)))
			{
				const q_Map = h_Data
					? new Map(h_Data.quests.map(q => [q.name.toLowerCase(), q]))
					: new Map(Object.keys(uv_Stub.quests).map(k => [k.toLowerCase(), { u: uv_Stub.quests[k][0], v: uv_Stub.quests[k][1] }]));
				const sub = quest_Steps.slice(run_S, run_E + 1);
				const pts = sub.map(s => q_Map.get(String(s.row.adventure_Name || "").toLowerCase()) || null);
				if(pts.every(Boolean))
				{
					const stub_Arr = uv_Stub
						? (Array.isArray(uv_Stub.arrival) ? uv_Stub.arrival : (uv_Stub.portals && uv_Stub.portals[uv_Stub.default_Arrival || "__Teleport__"]))
						: null;
					const arr_P = h_Data
						? (typeof get_Hub_Map_Portal_UV === "function" ? get_Hub_Map_Portal_UV(h_Name, h_Data.default_Arrival || "__Teleport__") : null)
						: (Array.isArray(stub_Arr) ? { u: stub_Arr[0], v: stub_Arr[1] } : null);
					const origin = arr_P || pts[0];
					const ordered = order_Hub_Points_With_2Opt(h_Name, origin, sub.map((s, idx) => ({ item: s, u: pts[idx].u, v: pts[idx].v })), mob_Cfg, [], false);
					const first_Tr = sub[0].transit;
					for(let k = 0; k < ordered.length; k++)
					{
						ordered[k].item.transit = (k === 0) ? first_Tr : { loads: 0, minutes: 0, via: "Same Hub", route: "0 extra loads (Same hub)", used_Airship: false };
						quest_Steps[run_S + k] = ordered[k].item;
					}
				}
			}
			run_S = run_E + 1;
		}
		for(let i = 0; i < quest_Steps.length; i++) { quest_Steps[i].step_Num = i + 1; }
	}

	// Build grouped Hub Passes with exit handoffs
	const hub_Passes = build_Hub_Passes_From_Steps(quest_Steps, timeline);

	return {
		is_Full_Cycle: true,
		cycle_Label: cycle_Label,
		start_Level: start_Level,
		end_Level: sim_Level,
		target_Level: target_Level,
		steps: quest_Steps,
		timeline: timeline,
		hub_Passes: hub_Passes,
		total_Time: Number(sim_Elapsed_Min.toFixed(1)),
		total_Active_Quest_Min: Number(sim_Active_Quest_Min.toFixed(1)),
		total_Transit: Number(sim_Transit_Min.toFixed(1)),
		total_Service_Min: Number(sim_Service_Min.toFixed(1)),
		xp_Pot_Hours: xp_Pot_Hours,
		xp_Pot_Count: Math.max(1, Math.ceil(sim_Active_Quest_Min / Math.max(60, xp_Pot_Cap_Min))),
		xp_Pot_Boundaries: xp_Pot_Boundaries,
		xp_Stones_Used_XP: xp_Stones_Used_XP,
		xp_Stones_Remaining_XP: sim_Stone_XP_Left,
		total_XP: Math.round(sim_XP - get_XP_For_Lvl(start_Level)),
		total_Favor: Math.round(acc_Favor),
		total_Weight: Number(acc_Weight.toFixed(2)),
		hubs_Visited: hubs_Set.size,
		hub_Revisits: Math.max(0, hub_Passes.length - hubs_Set.size),
		trainer_Count: trainer_Count,
		bank_Count: bank_Count,
		shop_Count: shop_Count,
		buff_Refreshes: buff_Refreshes,
		favor_Pickups_Count: favor_Pickups_Count,
		sagas_Claimed_Count: sagas_Claimed_Count,
		final_Total_Favor: sim_Total_Favor,
		final_Coin_Lords_Favor: sim_Coin_Lords_Favor,
		start_Label: start_Label,
		budget_Str: budget_Str
	};
}

/* ---------- Universal Multi-Pass Hub Extractor (Works for Both Dynamic Routes & Custom Guides!) ---------- */
function build_Hub_Passes_From_Steps(quest_Steps, timeline_Arr = null)
{
	const passes = [];
	if(!Array.isArray(quest_Steps) || quest_Steps.length === 0) { return passes; }
	const hub_Pass_Counters = new Map();
	const access_Cfg = typeof get_Active_Travel_Access_Config === "function" ? get_Active_Travel_Access_Config() : DDO_TRAVEL_ACCESS_DEFAULTS;
	const time_Rules = typeof get_Proximity_Time_Rules === "function" ? get_Proximity_Time_Rules() : DDO_PROXIMITY_TIME_DEFAULTS;
	const mob_Cfg = (typeof travel_Map_State !== "undefined" && travel_Map_State && travel_Map_State.mobility) ? travel_Map_State.mobility : DDO_MOBILITY_DEFAULTS;

	let i = 0;
	while(i < quest_Steps.length)
	{
		const st0 = quest_Steps[i];
		const h = st0.hub || (typeof get_Location_Hub_Info === "function" ? get_Location_Hub_Info(st0.row && st0.row.location).hub : "Other");
		let j = i;
		const q_List = [];
		let min_Lvl = Infinity;
		let max_Lvl = 0;
		let all_Done = true;
		while(j < quest_Steps.length)
		{
			const stj = quest_Steps[j];
			const hj = stj.hub || (typeof get_Location_Hub_Info === "function" ? get_Location_Hub_Info(stj.row && stj.row.location).hub : "Other");
			if(hj !== h) { break; }
			q_List.push(stj);
			const lv = Number(stj.sim_Level || (stj.row && stj.row.level) || 1);
			if(lv < min_Lvl) { min_Lvl = lv; }
			if(lv > max_Lvl) { max_Lvl = lv; }
			const is_Done = Boolean(stj.guide_Done) || Boolean(stj.row && stj.row.completed === true);
			if(!is_Done) { all_Done = false; }
			j++;
		}
		const p_In_Hub = (hub_Pass_Counters.get(h) || 0) + 1;
		hub_Pass_Counters.set(h, p_In_Hub);
		passes.push({
			pass_Index: passes.length,
			pass_Num: passes.length + 1,
			hub: h,
			pass_In_Hub: p_In_Hub,
			level_Start: Number.isFinite(min_Lvl) ? min_Lvl : 1,
			level_End: max_Lvl || 1,
			quests: q_List,
			services: [],
			all_Done: all_Done,
			exit_Next_Hub: "",
			exit_Method: "",
			exit_Portal_Key: "",
			exit_Next_Arrival: "__Default__",
			exit_Min: 0,
			exit_Route_Text: ""
		});
		i = j;
	}

	// Attach any service steps from timeline_Arr onto the pass they happen in or immediately follow
	if(Array.isArray(timeline_Arr) && timeline_Arr.length > 0 && passes.length > 0)
	{
		let p_Ptr = 0;
		for(let t = 0; t < timeline_Arr.length; t++)
		{
			const item = timeline_Arr[t];
			if(item.type === "quest")
			{
				while(p_Ptr < passes.length - 1 && !passes[p_Ptr].quests.includes(item)) { p_Ptr++; }
			}
			else if(item.type === "service")
			{
				passes[Math.min(p_Ptr, passes.length - 1)].services.push(item);
			}
		}
	}

	// Compute exact Exit Handoff from each pass to the next pass's hub (portal key, method label, arrival key)
	for(let p = 0; p < passes.length - 1; p++)
	{
		const cur_P = passes[p];
		const nxt_P = passes[p + 1];
		cur_P.exit_Next_Hub = nxt_P.hub;
		const nxt_First = nxt_P.quests[0];
		if(nxt_First && nxt_First.transit && nxt_First.transit.loads > 0)
		{
			cur_P.exit_Method = nxt_First.transit.via || "Transit";
			cur_P.exit_Min = Number(nxt_First.transit.minutes || 0);
			cur_P.exit_Route_Text = nxt_First.transit.route || "";
		}
		// Resolve exact departure portal inside cur_P.hub if mapped!
		const cur_Nodes = typeof get_Travel_Nodes_For_Location === "function" ? get_Travel_Nodes_For_Location(cur_P.hub) : [cur_P.hub];
		const nxt_Nodes = typeof get_Travel_Nodes_For_Location === "function" ? get_Travel_Nodes_For_Location(nxt_P.hub) : [nxt_P.hub];
		if(typeof compute_Shortest_Travel_Paths_From === "function" && cur_Nodes.length > 0 && nxt_Nodes.length > 0)
		{
			const paths = compute_Shortest_Travel_Paths_From(cur_Nodes, access_Cfg, time_Rules, travel_Map_State, mob_Cfg, "__Default__");
			let best = null;
			for(let k = 0; k < nxt_Nodes.length; k++)
			{
				const res = paths.get(nxt_Nodes[k]);
				if(res && (!best || res.minutes < best.minutes - 1e-6)) { best = res; }
			}
			if(best)
			{
				if(!cur_P.exit_Method) { cur_P.exit_Method = format_Short_Travel_Via_Label(best.via_Label); }
				if(!cur_P.exit_Min) { cur_P.exit_Min = Number(best.minutes.toFixed(2)); }
				if(!cur_P.exit_Route_Text) { cur_P.exit_Route_Text = best.route_Text; }
				const rt = String(best.route_Text || "");
				const via = String(best.via_Label || "");
				if(/airship/i.test(via) || /guild airship/i.test(rt))
				{
					cur_P.exit_Portal_Key = "__Guild_Airship__";
					cur_P.exit_Next_Arrival = /marketplace south/i.test(rt) ? "__Teleporter_South__" : "__Guild_Airship__";
				}
				else if(/stormreach teleporter/i.test(via) || /teleporter/i.test(rt))
				{
					cur_P.exit_Portal_Key = "__Teleporter__";
					cur_P.exit_Next_Arrival = /marketplace south/i.test(rt) ? "__Teleporter_South__" : "__Teleporter__";
				}
				else if(/teleport|d12|passport|key to|boarding pass|mist|tuning fork|royal guard|braided beard|dragonmark/i.test(via))
				{
					cur_P.exit_Portal_Key = "__Direct_TP__";
					cur_P.exit_Next_Arrival = "__Teleport__";
				}
				else
				{
					cur_P.exit_Portal_Key = nxt_P.hub;
					cur_P.exit_Next_Arrival = cur_P.hub;
				}
			}
		}
	}
	return passes;
}

function get_Active_Unified_Route_Passes(route_Mode)
{
	const mode = route_Mode || "auto";
	const build_From_Guide = () =>
	{
		const g = typeof get_Active_Quest_Guide === "function" ? get_Active_Quest_Guide() : null;
		if(!g || !Array.isArray(g.steps) || g.steps.length === 0) { return null; }
		const done_Arr = (typeof guide_Step_Done_Map !== "undefined" && guide_Step_Done_Map[g.id]) ? guide_Step_Done_Map[g.id] : [];
		const q_Steps = [];
		for(let i = 0; i < g.steps.length; i++)
		{
			const st = g.steps[i];
			const idx = typeof get_Current_Row_Index_By_ID === "function" ? get_Current_Row_Index_By_ID(st.row_ID) : -1;
			if(idx < 0) { continue; }
			const row = table_Body_Array[idx];
			const info = typeof get_Location_Hub_Info === "function" ? get_Location_Hub_Info(row.location) : { hub: "Other" };
			q_Steps.push({
				type: "quest",
				step_Num: i + 1,
				row: row,
				row_ID: st.row_ID,
				difficulty: st.difficulty || "R1",
				hub: info.hub,
				sim_Level: Number(row.level || 1),
				guide_Done: Boolean(done_Arr[i]) || row.completed === true
			});
		}
		if(q_Steps.length === 0) { return null; }
		const access_Cfg = typeof get_Active_Travel_Access_Config === "function" ? get_Active_Travel_Access_Config() : null;
		const cache_Key = (g.id || g.name) + "|" + q_Steps.length + "|" + (access_Cfg ? JSON.stringify(access_Cfg) : "");
		let passes = null;
		if(g._cached_Passes_Key === cache_Key && Array.isArray(g._cached_Passes))
		{
			passes = g._cached_Passes;
			for(let p = 0; p < passes.length; p++)
			{
				passes[p].all_Done = passes[p].quests.every(q => Boolean(done_Arr[q.step_Num - 1]) || (q.row && q.row.completed === true));
			}
		}
		else
		{
			passes = build_Hub_Passes_From_Steps(q_Steps, null);
			g._cached_Passes_Key = cache_Key;
			g._cached_Passes = passes;
		}
		return {
			source: "guide",
			label: "Guide: " + g.name,
			passes: passes,
			steps: q_Steps
		};
	};

	const build_From_Optimal = () =>
	{
		if(typeof last_Generated_Optimal_Route === "undefined" || !last_Generated_Optimal_Route || !Array.isArray(last_Generated_Optimal_Route.steps) || last_Generated_Optimal_Route.steps.length === 0)
		{
			return null;
		}
		const res = last_Generated_Optimal_Route;
		const passes = Array.isArray(res.hub_Passes) && res.hub_Passes.length > 0
			? res.hub_Passes
			: build_Hub_Passes_From_Steps(res.steps, res.timeline || null);
		// Refresh live completion flags so pass auto-selection advances as you check quests off!
		for(let p = 0; p < passes.length; p++)
		{
			passes[p].all_Done = passes[p].quests.every(q => q.row && (q.row.completed === true || q.row.skip_This_Life === true));
		}
		return {
			source: "optimal",
			label: res.is_Full_Cycle ? ("Full Cycle: " + res.cycle_Label) : "Suggested Optimal Route",
			passes: passes,
			steps: res.steps,
			is_Full_Cycle: Boolean(res.is_Full_Cycle)
		};
	};

	if(mode === "guide") { return build_From_Guide(); }
	if(mode === "optimal") { return build_From_Optimal(); }
	if(mode === "none" || mode === "wt_sweep") { return null; }
	return build_From_Guide() || build_From_Optimal();
}

function get_Selected_Hub_Pass_Info(hub_Name, route_Mode)
{
	const unified = get_Active_Unified_Route_Passes(route_Mode);
	if(!unified || !Array.isArray(unified.passes) || unified.passes.length === 0)
	{
		return { unified: null, hub_Passes: [], selected_Pass: null, selected_Mode: "auto" };
	}
	const hub_Passes = unified.passes.filter(p => p.hub === hub_Name);
	if(hub_Passes.length === 0)
	{
		return { unified: unified, hub_Passes: [], selected_Pass: null, selected_Mode: "auto" };
	}
	const saved_Sel = active_Hub_Map_Pass_Selections[hub_Name];
	if(saved_Sel === "all")
	{
		return { unified: unified, hub_Passes: hub_Passes, selected_Pass: null, selected_Mode: "all" };
	}
	if(typeof saved_Sel === "number")
	{
		const found = hub_Passes.find(p => p.pass_Index === saved_Sel);
		if(found)
		{
			return { unified: unified, hub_Passes: hub_Passes, selected_Pass: found, selected_Mode: saved_Sel };
		}
	}
	// Default: pick the FIRST incomplete (current or upcoming) pass in this hub, or the last pass if all are complete!
	const next_Active = hub_Passes.find(p => !p.all_Done) || hub_Passes[hub_Passes.length - 1];
	return { unified: unified, hub_Passes: hub_Passes, selected_Pass: next_Active, selected_Mode: "auto" };
}

function select_Hub_Map_Pass(hub_Name, pass_Sel)
{
	active_Hub_Map_Pass_Selections[hub_Name] = pass_Sel;
	const scope_Sel = document.getElementById("hm_Hub_Route_Scope_Select");
	if(scope_Sel)
	{
		if(pass_Sel === "all") { scope_Sel.value = "all_hub"; }
		else if(scope_Sel.value === "all_hub") { scope_Sel.value = "until_exit"; }
	}
	if(typeof render_Hub_Map_Tab === "function") { render_Hub_Map_Tab(); }
}

function jump_To_Exit_Handoff_Hub(next_Hub, arrival_Portal_Key)
{
	if(!next_Hub) { return; }
	const is_Mapped = (typeof has_Mapped_Hub === "function" && has_Mapped_Hub(next_Hub))
		|| (typeof DDO_HUB_MAP_DATA !== "undefined" && Boolean(DDO_HUB_MAP_DATA[next_Hub]));
	if(is_Mapped)
	{
		if(typeof hub_Map_User_Locked_View_Layer !== "undefined") { hub_Map_User_Locked_View_Layer = true; }
		active_Hub_Map_Key = next_Hub;
		active_Hub_Map_View_Layer = "hub";
		active_Hub_Map_Custom_Start_Pt = null;
		active_Hub_Map_Selected_Quest = "";
		active_Hub_Map_Pass_Selections[next_Hub] = "auto";
		if(typeof reset_Hub_Map_Zoom_Pan === "function") { reset_Hub_Map_Zoom_Pan(); }
		if(typeof _pending_Hub_Arrival_Hint !== "undefined" && arrival_Portal_Key)
		{
			_pending_Hub_Arrival_Hint = { hub: next_Hub, arrival_Key: arrival_Portal_Key };
		}
		if(typeof populate_Hub_Map_Dropdowns === "function") { populate_Hub_Map_Dropdowns(); }
		render_Hub_Map_Tab();
		return;
	}
	// Hub doesn't have a street map yet -> zoom cleanly to World Atlas with that hub selected!
	if(typeof hub_Map_User_Locked_View_Layer !== "undefined") { hub_Map_User_Locked_View_Layer = true; }
	active_World_Atlas_Selected_Hub = next_Hub;
	active_Hub_Map_View_Layer = "world";
	render_Hub_Map_Tab();
}

if(typeof document !== "undefined")
{
	document.addEventListener("DOMContentLoaded", function()
	{
		sync_Full_Cycle_Settings_To_UI();
		on_Opt_Route_Budget_Changed();
		update_Live_Active_Time_UI();
	});
}
