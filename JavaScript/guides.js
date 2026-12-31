/* Suggested Quest Guides: generation (with repeats), editing, sharing (code/URL/JSON/Markdown), route drawer, and table sort/filter integration */
let saved_Quest_Guides = [];
let active_Guide_ID = "";
let guide_Filter_Only_Active = false;
let guide_Hide_Completed_Steps = false;
let guide_Filter_Step_Min = "";
let guide_Filter_Step_Max = "";
let guide_Sort_Active = false;
let guide_Sort_Mode = "next_step"; // "next_step" | "first_step"
let guide_Sort_Direction = 1; // 1 = asc (#1 -> #N), -1 = desc (#N -> #1)
let guide_Step_Done_Map = {}; // guide_ID -> Array<boolean>
let guide_Route_Drawer_Open = false;
let editing_Guide_ID = "";

const BUILTIN_SAMPLE_QUEST_GUIDES = [
	{
		id: "sample_heroic_tr_r1",
		name: "[Sample] Heroic 1–20 Fast R1 TR Guide",
		author: "Community Meta Route",
		description: "High W/T Reaper 1 True Reincarnation leveling path using Borderlands, Harbor staples, Saltmarsh, Feywild, Isle of Dread, VoN, Ravenloft, Gianthold, Myth Drannor, Sharn/Cogs, and Vecna/Stormhorns. Bank expansion Sagas for the L18–20 push.",
		life_Type: 3,
		start_Level: 1,
		target_Level: 20,
		created_At: 1735000000001,
		steps: [
			{ row_ID: "Heroic::Watch Your Step", difficulty: "R1", note: "Fast Borderlands opener; grab horse & L1 weapons" },
			{ row_ID: "Heroic::Violent Delights", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Bugbear Bandits", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Obstructing the Orcs", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Caged Beast", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Treasure Hunt", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Hobgoblin Horde", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Total Chaos", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Bringing the Light", difficulty: "R1", note: "Quick Harbor XP" },
			{ row_ID: "Heroic::Information is Key", difficulty: "R1", note: "Fast zerg" },
			{ row_ID: "Heroic::The Kobolds' New Ringleader", difficulty: "R1", note: "Top L2 XP/min" },
			{ row_ID: "Heroic::Stealthy Repossession", difficulty: "R1", note: "Fast invis/run-through" },
			{ row_ID: "Heroic::Garrison's Missing Pack", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Haverdasher", difficulty: "Elite", note: "Under 1 min (no Reaper)" },
			{ row_ID: "Heroic::The Swiped Signet", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Sunken Sewer", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Missing in Action", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Captives", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Back to Basics", difficulty: "R1", note: "Start Saltmarsh chain (L3 gear)" },
			{ row_ID: "Heroic::Swim at Your Own Risk", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Hijacked Haul", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Down You Go", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Final Enemy", difficulty: "R1", note: "Huge L3 XP; skip slow Dunwater if solo" },
			{ row_ID: "Heroic::The Depths of Despair", difficulty: "R1", note: "House D fast 4-pack" },
			{ row_ID: "Heroic::The Depths of Darkness", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Rest for the Restless", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Irestone Inlet", difficulty: "R1", note: "Great XP + favor" },
			{ row_ID: "Heroic::Stand Your Ground", difficulty: "R1", note: "Fast Sharn Syndicate" },
			{ row_ID: "Heroic::Dirty Laundry", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Stormreaver Fresco", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Come Out and Slay", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Depths of Discord", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Depths of Doom", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Lair of Summoning", difficulty: "R1", note: "1 min House K zerg" },
			{ row_ID: "Heroic::The Legend of the Lost Locket", difficulty: "R1", note: "Start Feywild Saga (L5 gear)" },
			{ row_ID: "Heroic::Witch Hunt", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Wake Me Up Inside", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Make Believe", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Endless Revels", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::A Frosty Reception", difficulty: "R1", note: "High XP" },
			{ row_ID: "Heroic::The Knight Who Cried Windmill", difficulty: "R1", note: "Very fast" },
			{ row_ID: "Heroic::The Thornwright", difficulty: "R1", note: "Very fast" },
			{ row_ID: "Heroic::Needle in a Fey Stack", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Quid Pro Quo", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Icemount Curse", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Immortality Lessons", difficulty: "R1", note: "Bank Feywild Saga for L18–20" },
			{ row_ID: "Heroic::Purge the Heretics", difficulty: "R1", note: "Sub-1m House P zerg" },
			{ row_ID: "Heroic::Dead Predators", difficulty: "R1", note: "Sub-1m" },
			{ row_ID: "Heroic::Ruined Halls", difficulty: "R1", note: "1 min" },
			{ row_ID: "Heroic::Redwillow's Ruins", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Mystery of Delera's Tomb", difficulty: "R1", note: "Start Delera's for Voice/XP" },
			{ row_ID: "Heroic::Wild Thing", difficulty: "R1", note: "Start Isle of Dread Saga (L7 gear)" },
			{ row_ID: "Heroic::All Hail the King", difficulty: "R1", note: "Huge XP/min" },
			{ row_ID: "Heroic::Plundering Pirates' Point", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Trouble with Tar Pits", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Curse and the Captive Crustacean", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Whispers of Return", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Trials of the Triceratops", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Bullywugs and Booby Traps", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Spiders and Flies", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Fall of the Forbidden Temple", difficulty: "R1", note: "Bank Isle of Dread Saga" },
			{ row_ID: "Heroic::The Tear of Dhakaan", difficulty: "R1", note: "Huge L7 XP" },
			{ row_ID: "Heroic::Gwylan's Stand", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Old Grey Garl", difficulty: "R1", note: "Fast 3BC zerg" },
			{ row_ID: "Heroic::The Xorian Cipher", difficulty: "R1", note: "Top L8 XP/min" },
			{ row_ID: "Heroic::Spies in the House", difficulty: "R1", note: "Fast once route is learned" },
			{ row_ID: "Heroic::The Prisoner", difficulty: "R1", note: "VoN 2" },
			{ row_ID: "Heroic::Gateway to Khyber", difficulty: "R1", note: "VoN 3 flag" },
			{ row_ID: "Heroic::The Jungle of Khyber", difficulty: "R1", note: "VoN 3 — huge Heroic XP" },
			{ row_ID: "Heroic::Haywire Foundry", difficulty: "R1", note: "VoN 4" },
			{ row_ID: "Heroic::Fathom the Depths", difficulty: "R1", note: "Fast Red Fens" },
			{ row_ID: "Heroic::The Claw of Vulkoor", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Into the Deep", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Shadow Crypt", difficulty: "R1", note: "Massive L9 XP/min (with opener)" },
			{ row_ID: "Heroic::The Shadow Crypt", difficulty: "Elite", note: "Repeat #2 — classic heroic opener farm" },
			{ row_ID: "Heroic::White Plume Mountain", difficulty: "R1", note: "Huge XP + great loot" },
			{ row_ID: "Heroic::Into the Mists", difficulty: "R1", note: "Start Ravenloft Saga (L10 gear)" },
			{ row_ID: "Heroic::Death House", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Fresh-baked Dreams", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::An Invitation to Dinner", difficulty: "R1", note: "Massive XP" },
			{ row_ID: "Heroic::Sealed in Amber", difficulty: "R1", note: "Fastest Ravenloft XP/min" },
			{ row_ID: "Heroic::Oath of Vengeance", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::A Raven at the Door", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Mad Tea Party", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Wrath of the Earth", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Final Vintage", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Ravens' Bane", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Sunrise", difficulty: "R1", note: "Bank Ravenloft Saga for L18–20" },
			{ row_ID: "Heroic::An Offering of Blood", difficulty: "R1", note: "Fast Sands zerg" },
			{ row_ID: "Heroic::Maraud the Mines", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Chamber of Raiyum", difficulty: "R1", note: "Wizard King — massive XP" },
			{ row_ID: "Heroic::Frame Work", difficulty: "R1", note: "Fast Lordsmarch" },
			{ row_ID: "Heroic::Eyes of Stone", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Diplomatic Impunity", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Trial by Fire", difficulty: "R1", note: "Start Gianthold Saga" },
			{ row_ID: "Heroic::Feast or Famine", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Maze of Madness", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Foundation of Discord", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::A Cry for Help", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::A Cabal for One", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Gianthold Tor", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Crucible", difficulty: "R1", note: "Huge XP; skip if solo without swim" },
			{ row_ID: "Heroic::Book Burning", difficulty: "R1", note: "Quick Myth Drannor picks" },
			{ row_ID: "Heroic::Ettercap Incursion", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Seeds of Decay", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Secrets of the Red Wizards", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Key to the Mythal", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::A Light in the Attic", difficulty: "R1", note: "Fast Chill of Ravenloft picks (L13–14)" },
			{ row_ID: "Heroic::Special Delivery", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Ends and Means", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Zoo Creeper", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Cold Snap", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Wish", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Ghosts of Perdition", difficulty: "R1", note: "Fast Orchard 4-pack" },
			{ row_ID: "Heroic::Desecrated Temple of Vol", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Flesh Maker's Laboratory", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Inferno of the Damned", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Grim and Barett", difficulty: "R1", note: "Very fast Devil's Gambit" },
			{ row_ID: "Heroic::Tavern Brawl", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Subversion", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::A Sharn Welcome", difficulty: "R1", note: "Start Sharn Part 1 Saga (L15 gear)" },
			{ row_ID: "Heroic::The Same Old Song", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Red Rain", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Best Laid Plans", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Smash and Burn", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Just Business", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Blown Deadline", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::No Refunds", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::House of Pain", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Reach for the Sky", difficulty: "R1", note: "Bank Sharn Saga" },
			{ row_ID: "Heroic::The Wraithcallers", difficulty: "R1", note: "Fast Cogs Saga" },
			{ row_ID: "Heroic::Thralls of the Fungus Lord", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Magma Must Flow", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Security Detail", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Scavenger Hunt", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Roll Call", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Ruinous Schemes", difficulty: "R1", note: "Bank Cogs Saga" },
			{ row_ID: "Heroic::Tower of Vengeance", difficulty: "R1", note: "Terror of Demogorgon fast L15–16 picks" },
			{ row_ID: "Heroic::The Price of an Egg", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Flocked Together", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Raiding the Raiders", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Fetid Wedding", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Running with the Devils", difficulty: "R1", note: "Fast Vale XP" },
			{ row_ID: "Heroic::Rainbow in the Dark", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Ritual Sacrifice", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Coalescence Chamber", difficulty: "R1", note: "Huge Vale XP" },
			{ row_ID: "Heroic::The Lords of Dust", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Servants of the Overlord", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Beyond the Rift", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::A Lesson in Deception", difficulty: "R1", note: "Wheloon Saga (unlocks Mirror Darkly)" },
			{ row_ID: "Heroic::The Thrill of the Hunt", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Army of Shadow", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Friends in Low Places", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Through a Mirror Darkly", difficulty: "R1", note: "Huge Wheloon XP" },
			{ row_ID: "Heroic::Outbreak", difficulty: "R1", note: "Fast Druid's Deep XP" },
			{ row_ID: "Heroic::Good Intentions", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Rest Stop", difficulty: "R1", note: "Fast High Road" },
			{ row_ID: "Heroic::Lost in the Swamp", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The End of the Road", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Party 101", difficulty: "R1", note: "Fast Vecna picks" },
			{ row_ID: "Heroic::The Devils to Pay", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::What Dreams May Come", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Paper Trail", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Enemy of My Enemy", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Taken in Hand", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Law and Order", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Vecna Denied", difficulty: "R1", note: "Bank Vecna Saga" },
			{ row_ID: "Heroic::The Tracker's Trap", difficulty: "R1", note: "Storm Horns push" },
			{ row_ID: "Heroic::Breaking the Ranks", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::A Break In the Ice", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::What Goes Up", difficulty: "R1", note: "Turn in banked Sagas to hit L20!" }
		]
	},
	{
		id: "sample_epic_etr_dailies",
		name: "[Sample] Epic 20–30 ETR Speed Route (w/ Dailies & Repeats)",
		author: "Community ETR Route",
		description: "Classic Epic True Reincarnation route (6.6M XP) combining fast L20–29 chains, 6-star Eveningstar Challenges, Sagas, and high-W/T Daily/Repeat runs of Spies in the House, VoN 3, Wizard King, Mirror Darkly, and What Goes Up.",
		life_Type: 3,
		start_Level: 20,
		target_Level: 30,
		created_At: 1735000000002,
		steps: [
			{ row_ID: "Epic::Watch Your Step", difficulty: "R1", note: "Fast L20 kickoff + L21 Borderlands weapons" },
			{ row_ID: "Epic::Violent Delights", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Bugbear Bandits", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Obstructing the Orcs", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Caged Beast", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Treasure Hunt", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Hobgoblin Horde", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Total Chaos", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Bargain of Blood", difficulty: "R1", note: "Fast L20 Sentinels" },
			{ row_ID: "Epic::The Snitch", difficulty: "R1", note: "Fast Carnival" },
			{ row_ID: "Epic::Partycrashers", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Lords of Dust", difficulty: "R1", note: "LoD chain — huge XP + Tokens" },
			{ row_ID: "Epic::Servants of the Overlord", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Beyond the Rift", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Spies in the House", difficulty: "R1", note: "Core Epic Daily #1 (1st run)" },
			{ row_ID: "Epic::The Prisoner", difficulty: "R1", note: "VoN 2" },
			{ row_ID: "Epic::The Jungle of Khyber", difficulty: "R1", note: "VoN 3 — Core Epic Daily #1 (1st run)" },
			{ row_ID: "Epic::Haywire Foundry", difficulty: "R1", note: "VoN 4" },
			{ row_ID: "Epic::An Offering of Blood", difficulty: "R1", note: "Fast Sands zerg" },
			{ row_ID: "Epic::The Chamber of Raiyum", difficulty: "R1", note: "Wizard King — Core Epic Daily #1 (1st run)" },
			{ row_ID: "Epic::Fathom the Depths", difficulty: "R1", note: "Fast Red Fens" },
			{ row_ID: "Epic::The Claw of Vulkoor", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Impossible Demands", difficulty: "R1", note: "1 min Eveningstar opener" },
			{ row_ID: "Epic::The Unquiet Graves", difficulty: "R1", note: "1 min" },
			{ row_ID: "Epic::The Battle for Eveningstar", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The House of Rusted Blades", difficulty: "R1", note: "2 min Underdark zerg" },
			{ row_ID: "Epic::The House of Death Undone", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Don't Drink the Water", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Outbreak", difficulty: "R1", note: "Fast Druid's Deep Saga" },
			{ row_ID: "Epic::Thorn and Paw", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Druid's Curse", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Trial by Fire", difficulty: "R1", note: "Start Epic Gianthold Saga" },
			{ row_ID: "Epic::Foundation of Discord", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Maze of Madness", difficulty: "R1", note: "" },
			{ row_ID: "Epic::A Cry for Help", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Feast or Famine", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Crucible", difficulty: "R1", note: "Massive Epic XP" },
			{ row_ID: "Epic::Gianthold Tor", difficulty: "R1", note: "Complete Gianthold Saga" },
			{ row_ID: "Epic::Rest Stop", difficulty: "R1", note: "Fast High Road" },
			{ row_ID: "Epic::Lost in the Swamp", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The End of the Road", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Ghost of a Chance", difficulty: "R1", note: "Fast 3BC Saga" },
			{ row_ID: "Epic::Old Grey Garl", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Prove Your Worth", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Legend of Two-Toed Tobias", difficulty: "R1", note: "Jack Jibbers farm!" },
			{ row_ID: "Epic::Spies in the House", difficulty: "Elite", note: "Repeat #2 — Daily Bonus rotation" },
			{ row_ID: "Epic::The Jungle of Khyber", difficulty: "Elite", note: "Repeat #2 — VoN 3 Daily Bonus rotation" },
			{ row_ID: "Epic::The Chamber of Raiyum", difficulty: "Elite", note: "Repeat #2 — Wizard King Daily rotation" },
			{ row_ID: "Legendary::Dryad Grove: Defenseless", difficulty: "L30·6★", note: "Run at L25+ for CR 30 6th star burst XP" },
			{ row_ID: "Legendary::Dryad Grove: The Great Tree", difficulty: "L30·6★", note: "1st-time 6★ burst XP" },
			{ row_ID: "Legendary::Ruined Keep: The Daybreak Ritual", difficulty: "L30·6★", note: "1st-time 6★ burst XP" },
			{ row_ID: "Legendary::Ruined Keep: The Sunset Ritual", difficulty: "L30·6★", note: "1st-time 6★ burst XP" },
			{ row_ID: "Legendary::Underdark Arena: Ring of Fire", difficulty: "L30·6★", note: "1st-time 6★ burst XP" },
			{ row_ID: "Legendary::Underdark Arena: Fight to the Finish", difficulty: "L30·6★", note: "1st-time 6★ burst XP" },
			{ row_ID: "Epic::A Lesson in Deception", difficulty: "R1", note: "Start Wheloon Saga" },
			{ row_ID: "Epic::The Thrill of the Hunt", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Army of Shadow", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Friends in Low Places", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Through a Mirror Darkly", difficulty: "R1", note: "Massive Wheloon XP" },
			{ row_ID: "Epic::The Mystery of Delera's Tomb", difficulty: "R1", note: "Fast Epic Delera's chain" },
			{ row_ID: "Epic::The Missing Party", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Free Delera", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Thrall of the Necromancer", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Tracker's Trap", difficulty: "R1", note: "Start Storm Horns Saga" },
			{ row_ID: "Epic::Breaking the Ranks", difficulty: "R1", note: "" },
			{ row_ID: "Epic::A Break In the Ice", difficulty: "R1", note: "" },
			{ row_ID: "Epic::What Goes Up", difficulty: "R1", note: "Biggest single Epic XP chunk" },
			{ row_ID: "Epic::Ghosts of Perdition", difficulty: "R1", note: "Epic Orchard Saga" },
			{ row_ID: "Epic::Desecrated Temple of Vol", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Flesh Maker's Laboratory", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Inferno of the Damned", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Spies in the House", difficulty: "Hard", note: "Repeat #3 — Daily XP top-off if needed" },
			{ row_ID: "Epic::The Jungle of Khyber", difficulty: "Hard", note: "Repeat #3 — VoN 3 top-off" },
			{ row_ID: "Epic::Through a Mirror Darkly", difficulty: "Elite", note: "Repeat #2 — High XP finish" },
			{ row_ID: "Epic::What Goes Up", difficulty: "Elite", note: "Repeat #2 + Turn in Epic Sagas to cap L30!" }
		]
	},
	{
		id: "sample_iconic_15_30",
		name: "[Sample] Iconic 15–30 Fast Route (Sharn → Epics w/ Repeats)",
		author: "Community Iconic Route",
		description: "Streamlined Iconic TR path starting at Level 15: Heroic Sharn, Cogs, Devil's Gambit, Stormhorns & Vecna to hit 20, followed by Epic Borderlands, VoN 3, Spies, Gianthold, Eveningstar Challenges, Orchard, and top daily repeats to 30.",
		life_Type: 3,
		start_Level: 15,
		target_Level: 30,
		created_At: 1735000000003,
		steps: [
			{ row_ID: "Heroic::A Sharn Welcome", difficulty: "R1", note: "Start Sharn Part 1 at L15" },
			{ row_ID: "Heroic::The Same Old Song", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Red Rain", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Best Laid Plans", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Smash and Burn", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Just Business", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Blown Deadline", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::No Refunds", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::House of Pain", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Reach for the Sky", difficulty: "R1", note: "Sharn Saga ready" },
			{ row_ID: "Heroic::The Wraithcallers", difficulty: "R1", note: "Fast Cogs Saga" },
			{ row_ID: "Heroic::Thralls of the Fungus Lord", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Magma Must Flow", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Security Detail", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Scavenger Hunt", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Roll Call", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Ruinous Schemes", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Grim and Barett", difficulty: "R1", note: "Fast L14 zerg" },
			{ row_ID: "Heroic::Tower of Vengeance", difficulty: "R1", note: "Terror of Demogorgon fast L15–16 XP" },
			{ row_ID: "Heroic::The Price of an Egg", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Flocked Together", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Raiding the Raiders", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Fetid Wedding", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Running with the Devils", difficulty: "R1", note: "Fast Vale XP" },
			{ row_ID: "Heroic::Rainbow in the Dark", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Lords of Dust", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Servants of the Overlord", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Beyond the Rift", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Through a Mirror Darkly", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Good Intentions", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Party 101", difficulty: "R1", note: "Vecna fast XP" },
			{ row_ID: "Heroic::The Devils to Pay", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::What Dreams May Come", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Paper Trail", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Enemy of My Enemy", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Taken in Hand", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Law and Order", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Vecna Denied", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Rest Stop", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::Lost in the Swamp", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The End of the Road", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::The Tracker's Trap", difficulty: "R1", note: "Storm Horns push" },
			{ row_ID: "Heroic::Breaking the Ranks", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::A Break In the Ice", difficulty: "R1", note: "" },
			{ row_ID: "Heroic::What Goes Up", difficulty: "R1", note: "Claim Heroic Sagas to reach L20" },
			{ row_ID: "Epic::Watch Your Step", difficulty: "R1", note: "Epic Borderlands blitz" },
			{ row_ID: "Epic::Violent Delights", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Bugbear Bandits", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Obstructing the Orcs", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Caged Beast", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Treasure Hunt", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Hobgoblin Horde", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Total Chaos", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Bargain of Blood", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Snitch", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Partycrashers", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Lords of Dust", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Servants of the Overlord", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Beyond the Rift", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Spies in the House", difficulty: "R1", note: "Daily #1" },
			{ row_ID: "Epic::The Prisoner", difficulty: "R1", note: "VoN 2" },
			{ row_ID: "Epic::The Jungle of Khyber", difficulty: "R1", note: "VoN 3 Daily #1" },
			{ row_ID: "Epic::Haywire Foundry", difficulty: "R1", note: "VoN 4" },
			{ row_ID: "Epic::An Offering of Blood", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Chamber of Raiyum", difficulty: "R1", note: "Wizard King Daily #1" },
			{ row_ID: "Epic::Fathom the Depths", difficulty: "R1", note: "Fast Red Fens" },
			{ row_ID: "Epic::The Claw of Vulkoor", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Impossible Demands", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Unquiet Graves", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Battle for Eveningstar", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The House of Rusted Blades", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The House of Death Undone", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Don't Drink the Water", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Outbreak", difficulty: "R1", note: "Fast Druid's Deep Saga" },
			{ row_ID: "Epic::Thorn and Paw", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Druid's Curse", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Trial by Fire", difficulty: "R1", note: "Epic Gianthold Saga" },
			{ row_ID: "Epic::Foundation of Discord", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Maze of Madness", difficulty: "R1", note: "" },
			{ row_ID: "Epic::A Cry for Help", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Feast or Famine", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Crucible", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Gianthold Tor", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Rest Stop", difficulty: "R1", note: "Fast High Road" },
			{ row_ID: "Epic::Lost in the Swamp", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The End of the Road", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Ghost of a Chance", difficulty: "R1", note: "Fast 3BC Saga" },
			{ row_ID: "Epic::Old Grey Garl", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Prove Your Worth", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Legend of Two-Toed Tobias", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Spies in the House", difficulty: "Elite", note: "Repeat #2 — Daily Bonus" },
			{ row_ID: "Epic::The Jungle of Khyber", difficulty: "Elite", note: "Repeat #2 — VoN 3 Daily Bonus" },
			{ row_ID: "Epic::The Chamber of Raiyum", difficulty: "Elite", note: "Repeat #2 — Wizard King Daily" },
			{ row_ID: "Legendary::Dryad Grove: Defenseless", difficulty: "L30·6★", note: "6★ Eveningstar Challenge burst" },
			{ row_ID: "Legendary::Dryad Grove: The Great Tree", difficulty: "L30·6★", note: "" },
			{ row_ID: "Legendary::Ruined Keep: The Daybreak Ritual", difficulty: "L30·6★", note: "" },
			{ row_ID: "Legendary::Ruined Keep: The Sunset Ritual", difficulty: "L30·6★", note: "" },
			{ row_ID: "Legendary::Underdark Arena: Ring of Fire", difficulty: "L30·6★", note: "" },
			{ row_ID: "Legendary::Underdark Arena: Fight to the Finish", difficulty: "L30·6★", note: "" },
			{ row_ID: "Epic::A Lesson in Deception", difficulty: "R1", note: "Start Wheloon Saga" },
			{ row_ID: "Epic::The Thrill of the Hunt", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Army of Shadow", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Friends in Low Places", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Through a Mirror Darkly", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Mystery of Delera's Tomb", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Missing Party", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Free Delera", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Thrall of the Necromancer", difficulty: "R1", note: "" },
			{ row_ID: "Epic::The Tracker's Trap", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Breaking the Ranks", difficulty: "R1", note: "" },
			{ row_ID: "Epic::A Break In the Ice", difficulty: "R1", note: "" },
			{ row_ID: "Epic::What Goes Up", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Ghosts of Perdition", difficulty: "R1", note: "Epic Orchard 4" },
			{ row_ID: "Epic::Desecrated Temple of Vol", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Flesh Maker's Laboratory", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Inferno of the Damned", difficulty: "R1", note: "" },
			{ row_ID: "Epic::Through a Mirror Darkly", difficulty: "Elite", note: "Repeat #2 — High XP finish" },
			{ row_ID: "Epic::What Goes Up", difficulty: "Elite", note: "Repeat #2 + Turn in Sagas for L30!" }
		]
	},
	{
		id: "sample_legendary_30_36",
		name: "[Sample] Legendary 30–36 Cap & Reaper XP Route",
		author: "Community Endgame Route",
		description: "Modern Legendary 30→36 cap & high-skull RXP progression through Devil's Gambit, Ravenloft, Sharn/Cogs, Feywild, Saltmarsh, Isle of Dread, Vecna Unleashed, Myth Drannor, Chill of Ravenloft, and Terror of Demogorgon.",
		life_Type: 3,
		start_Level: 30,
		target_Level: 36,
		created_At: 1735000000004,
		steps: [
			{ row_ID: "Legendary::Mask of Deception", difficulty: "Elite", note: "Very fast L30 XP opener (Reaper unavailable)" },
			{ row_ID: "Legendary::Grim and Barett", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Tavern Brawl", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Into the Mists", difficulty: "R4", note: "Ravenloft fast RXP picks" },
			{ row_ID: "Legendary::Death House", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Oath of Vengeance", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Sealed in Amber", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::An Invitation to Dinner", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::A Sharn Welcome", difficulty: "R4", note: "Sharn Saga + SXP" },
			{ row_ID: "Legendary::The Same Old Song", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Red Rain", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Best Laid Plans", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Blown Deadline", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::No Refunds", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::House of Pain", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Reach for the Sky", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::The Wraithcallers", difficulty: "R4", note: "Cogs Saga — fastest L32 RXP" },
			{ row_ID: "Legendary::Thralls of the Fungus Lord", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::The Magma Must Flow", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Security Detail", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Scavenger Hunt", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Roll Call", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::The Legend of the Lost Locket", difficulty: "R4", note: "Feywild fast picks" },
			{ row_ID: "Legendary::Witch Hunt", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Wake Me Up Inside", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::The Endless Revels", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::The Knight Who Cried Windmill", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::The Thornwright", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Needle in a Fey Stack", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::A Frosty Reception", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Back to Basics", difficulty: "R4", note: "Saltmarsh SXP + Star Fragments" },
			{ row_ID: "Legendary::Swim at Your Own Risk", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::The Final Enemy", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Wild Thing", difficulty: "R4", note: "Isle of Dread Saga (L33–34)" },
			{ row_ID: "Legendary::All Hail the King", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Plundering Pirates' Point", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::The Trouble with Tar Pits", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::The Curse and the Captive Crustacean", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Whispers of Return", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Trials of the Triceratops", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Bullywugs and Booby Traps", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Fall of the Forbidden Temple", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Horde of the Illithid Controller", difficulty: "R4", note: "Fast L34 F2P RXP" },
			{ row_ID: "Legendary::Astral Ambush", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Stolen Power", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Party 101", difficulty: "R4", note: "Vecna Unleashed Saga" },
			{ row_ID: "Legendary::The Devils to Pay", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::What Dreams May Come", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Paper Trail", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Enemy of My Enemy", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Taken in Hand", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Law and Order", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Vecna Denied", difficulty: "R4", note: "" },
			{ row_ID: "Legendary::Book Burning", difficulty: "R6", note: "Myth Drannor Saga (L35)" },
			{ row_ID: "Legendary::Ettercap Incursion", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::Portal to Below", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::Secrets of the Red Wizards", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::Seeds of Decay", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::The House of Gems", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::The Safehold", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::Voices of the Dead", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::The Zulkir's Plan", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::Body and Mind", difficulty: "R6", note: "L36 F2P Lamordia intro" },
			{ row_ID: "Legendary::A Light in the Attic", difficulty: "R6", note: "Chill of Ravenloft Saga (L36)" },
			{ row_ID: "Legendary::Special Delivery", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::Ends and Means", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::Zoo Creeper", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::A Miner Sacrifice", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::The Proper Authorities", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::Cold Snap", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::The Wish", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::Tower of Vengeance", difficulty: "R6", note: "Terror of Demogorgon Saga (L37)" },
			{ row_ID: "Legendary::The Price of an Egg", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::Flocked Together", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::Raiding the Raiders", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::Hideous to Behold", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::A Blood Pact", difficulty: "R6", note: "" },
			{ row_ID: "Legendary::The Fetid Wedding", difficulty: "R6", note: "Cap L36 + claim Legendary Sagas!" }
		]
	},
	{
		id: "sample_f2p_heroic_1_20",
		name: "[Sample] Free-to-Play Heroic 1–20 Leveling & Favor Guide",
		author: "Community F2P Route",
		description: "100% Free-to-Play Heroic 1→20 leveling path (zero paid packs required) with high-W/T repeats on top F2P quests so new or F2P players reach 20 while farming DDO Points from Favor.",
		life_Type: 1,
		start_Level: 1,
		target_Level: 20,
		created_At: 1735000000005,
		steps: [
			{ row_ID: "Heroic::Heyton's Rest", difficulty: "Elite", note: "Korthos starter chain" },
			{ row_ID: "Heroic::The Storehouse's Secret", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Cannith Crystal", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Collaborator", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Necromancer's Doom", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Sacrifices", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Redemption", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Stopping the Sahuagin", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Misery's Peak", difficulty: "Elite", note: "Finish Korthos for starter set" },
			{ row_ID: "Heroic::Bringing the Light", difficulty: "Elite", note: "Harbor blitz" },
			{ row_ID: "Heroic::Information is Key", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Kobolds' New Ringleader", difficulty: "Elite", note: "Top L2 XP/min" },
			{ row_ID: "Heroic::Stealthy Repossession", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Garrison's Missing Pack", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Haverdasher", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Durk's Got A Secret", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Walk the Butcher's Path", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Kobolds' New Ringleader", difficulty: "Hard", note: "Repeat #2 — fast L2–3 XP" },
			{ row_ID: "Heroic::Recovering the Lost Tome", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Sunken Sewer", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Missing in Action", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Swiped Signet", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Captives", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Where There's Smoke...", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Redfang the Unruled", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Kobolds' Den: Clan Gnashtooth", difficulty: "Elite", note: "Waterworks chain" },
			{ row_ID: "Heroic::The Kobold's Den: Rescuing Arlos", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Depths of Despair", difficulty: "Elite", note: "House D fast 4" },
			{ row_ID: "Heroic::The Depths of Darkness", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Rest for the Restless", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::An Explosive Situation", difficulty: "Elite", note: "1 min zerg" },
			{ row_ID: "Heroic::Catastrophe", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Proof is in the Poison", difficulty: "Elite", note: "High L4 F2P XP" },
			{ row_ID: "Heroic::Freshen The Air", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Irestone Inlet", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Venn's Trail: Clan Tunnelworm", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Venn's Trail: Venn's Fate", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Depths of Discord", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Depths of Doom", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Lair of Summoning", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Chamber of Insanity", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Archer Point Defense", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Purge the Heretics", difficulty: "Elite", note: "House P / J fast L6s" },
			{ row_ID: "Heroic::Dead Predators", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Ruined Halls", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Mirra's Sleepless Nights", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Forgotten Caverns", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Bounty Hunter", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Redwillow's Ruins", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Graverobber", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Caged Trolls", difficulty: "Elite", note: "Fast House K" },
			{ row_ID: "Heroic::Dread Sea Scrolls", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Promise of Fire", difficulty: "Elite", note: "Fast L7 F2P" },
			{ row_ID: "Heroic::Taming the Flames", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Tear of Dhakaan", difficulty: "Elite", note: "Best F2P mid-Heroic XP" },
			{ row_ID: "Heroic::Gwylan's Stand", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Pit", difficulty: "Elite", note: "Biggest single F2P Heroic XP quest!" },
			{ row_ID: "Heroic::The Tear of Dhakaan", difficulty: "Hard", note: "Repeat #2 — strong F2P XP" },
			{ row_ID: "Heroic::The Xorian Cipher", difficulty: "Elite", note: "Huge L8 XP" },
			{ row_ID: "Heroic::The Path to Madness", difficulty: "Elite", note: "Sub-1m zerg" },
			{ row_ID: "Heroic::Stromvauld's Mine", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Caverns of Korromar", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Haunted Library", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Body and Mind", difficulty: "Elite", note: "Free L8 Lamordia intro" },
			{ row_ID: "Heroic::Stormcleave Outpost", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Xorian Cipher", difficulty: "Hard", note: "Repeat #2 — quick XP" },
			{ row_ID: "Heroic::The Church and the Cult", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Tempest's Spine", difficulty: "Elite", note: "Fast L10 F2P Raid (huge XP!)" },
			{ row_ID: "Heroic::Reclamation", difficulty: "Elite", note: "Ataraxia" },
			{ row_ID: "Heroic::Sykros' Jewel", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Hiding in Plain Sight", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Made to Order", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Dreams of Insanity", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Enemy Within", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Spawn of Whisperdoom", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Frame Work", difficulty: "Elite", note: "Lordsmarch F2P 3-pack" },
			{ row_ID: "Heroic::Diplomatic Impunity", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Eyes of Stone", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::A Relic of a Sovereign Past", difficulty: "Elite", note: "Huge XP + Adamantine Ore" },
			{ row_ID: "Heroic::Invaders!", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Frame Work", difficulty: "Hard", note: "Repeat #2 — super fast F2P XP" },
			{ row_ID: "Heroic::A Relic of a Sovereign Past", difficulty: "Hard", note: "Repeat #2 — strong L12–14 XP" },
			{ row_ID: "Heroic::Mired in Kobolds", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Dinosaur Crisis", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Tower of Frost", difficulty: "Elite", note: "Big L14 F2P XP chunk" },
			{ row_ID: "Heroic::Lost at Sea", difficulty: "Elite", note: "Very fast L15 F2P" },
			{ row_ID: "Heroic::Escape Plan", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Disciples of Shar", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Search and Rescue", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Acid Wit", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Delirium", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Lost at Sea", difficulty: "Hard", note: "Repeat #2 — 3 min L15 XP" },
			{ row_ID: "Heroic::Search and Rescue", difficulty: "Hard", note: "Repeat #2 — big L15 XP" },
			{ row_ID: "Heroic::The Lords of Dust", difficulty: "Elite", note: "Top F2P L16 chain" },
			{ row_ID: "Heroic::Servants of the Overlord", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Spinner of Shadows", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Beyond the Rift", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Mask of Deception", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Good Intentions", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::In the Demon's Den", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::Kill Ten Rats", difficulty: "Elite", note: "" },
			{ row_ID: "Heroic::The Lords of Dust", difficulty: "Hard", note: "Repeat #2 — L17–19 F2P core repeat" },
			{ row_ID: "Heroic::Servants of the Overlord", difficulty: "Hard", note: "Repeat #2" },
			{ row_ID: "Heroic::Beyond the Rift", difficulty: "Hard", note: "Repeat #2 — huge F2P XP" },
			{ row_ID: "Heroic::Good Intentions", difficulty: "Hard", note: "Repeat #2 — strong L17 XP" },
			{ row_ID: "Heroic::In the Demon's Den", difficulty: "Hard", note: "Repeat #2 — fast L18 XP" },
			{ row_ID: "Heroic::Mask of Deception", difficulty: "Hard", note: "Repeat #2" },
			{ row_ID: "Heroic::The Lords of Dust", difficulty: "Normal", note: "Repeat #3 — Daily Bonus top-off" },
			{ row_ID: "Heroic::Servants of the Overlord", difficulty: "Normal", note: "Repeat #3 — Daily Bonus top-off" },
			{ row_ID: "Heroic::Good Intentions", difficulty: "Normal", note: "Repeat #3 — Daily Bonus top-off" },
			{ row_ID: "Heroic::Beyond the Rift", difficulty: "Normal", note: "Repeat #3 — Daily Bonus top-off" },
			{ row_ID: "Heroic::The Spinner of Shadows", difficulty: "Hard", note: "Repeat #2 — high L16 XP" },
			{ row_ID: "Heroic::Search and Rescue", difficulty: "Normal", note: "Repeat #3 — strong L15 XP" },
			{ row_ID: "Heroic::In the Demon's Den", difficulty: "Normal", note: "Repeat #3 — fast L18 XP" },
			{ row_ID: "Heroic::A Relic of a Sovereign Past", difficulty: "Normal", note: "Repeat #3 — finish L20 F2P!" }
		]
	}
];

function clone_Builtin_Sample_Guide(sample)
{
	return {
		id: sample.id,
		name: sample.name,
		author: sample.author,
		description: sample.description,
		life_Type: sample.life_Type,
		start_Level: sample.start_Level,
		target_Level: sample.target_Level,
		created_At: sample.created_At,
		steps: sample.steps.map(st => ({ row_ID: st.row_ID, difficulty: st.difficulty || "", note: st.note || "" }))
	};
}

function seed_Builtin_Sample_Guides_If_Empty()
{
	if(!Array.isArray(saved_Quest_Guides) || saved_Quest_Guides.length > 0)
	{
		return;
	}
	for(let i = 0; i < BUILTIN_SAMPLE_QUEST_GUIDES.length; i++)
	{
		saved_Quest_Guides.push(clone_Builtin_Sample_Guide(BUILTIN_SAMPLE_QUEST_GUIDES[i]));
	}
}

function load_Builtin_Sample_Guides()
{
	let added = 0;
	for(let i = 0; i < BUILTIN_SAMPLE_QUEST_GUIDES.length; i++)
	{
		const s = BUILTIN_SAMPLE_QUEST_GUIDES[i];
		if(!saved_Quest_Guides.some(g => g.id === s.id))
		{
			saved_Quest_Guides.push(clone_Builtin_Sample_Guide(s));
			added++;
		}
	}
	if(added === 0)
	{
		if(window.confirm("All " + BUILTIN_SAMPLE_QUEST_GUIDES.length + " built-in sample guides are already in your library. Reset the built-in samples back to their original steps?"))
		{
			for(let i = 0; i < BUILTIN_SAMPLE_QUEST_GUIDES.length; i++)
			{
				const s = BUILTIN_SAMPLE_QUEST_GUIDES[i];
				const idx = saved_Quest_Guides.findIndex(g => g.id === s.id);
				if(idx !== -1)
				{
					saved_Quest_Guides[idx] = clone_Builtin_Sample_Guide(s);
					delete guide_Step_Done_Map[s.id];
				}
			}
		}
		else
		{
			return;
		}
	}
	if(!editing_Guide_ID && saved_Quest_Guides.length > 0)
	{
		editing_Guide_ID = saved_Quest_Guides[0].id;
	}
	render_Quest_Guides_Modal_Library();
	render_Quest_Guide_Editor();
	render_Guide_Filter_Controls();
	refresh_All_Guide_Badges_In_Table();
	render_Active_Guide_Route_Drawer();
	mark_State_Dirty();
}

function get_Active_Quest_Guide()
{
	if(!active_Guide_ID || !Array.isArray(saved_Quest_Guides))
	{
		return null;
	}
	return saved_Quest_Guides.find(g => g.id === active_Guide_ID) || null;
}

function get_Guide_By_ID(guide_ID)
{
	if(!guide_ID || !Array.isArray(saved_Quest_Guides))
	{
		return null;
	}
	return saved_Quest_Guides.find(g => g.id === guide_ID) || null;
}

function ensure_Guide_Done_Array(guide)
{
	if(!guide || !guide.id) { return []; }
	const len = Array.isArray(guide.steps) ? guide.steps.length : 0;
	let arr = guide_Step_Done_Map[guide.id];
	if(!Array.isArray(arr))
	{
		arr = new Array(len).fill(false);
		guide_Step_Done_Map[guide.id] = arr;
	}
	else if(arr.length < len)
	{
		while(arr.length < len) { arr.push(false); }
	}
	else if(arr.length > len)
	{
		arr.length = len;
	}
	return arr;
}

let _guide_Step_Index_Cache_Ref = null;
let _guide_Step_Index_Cache_Len = -1;
let _guide_Step_Index_Cache_First = null;
let _guide_Step_Index_Cache_Last = null;
let _guide_Step_Index_Cache_Map = null; // row_ID -> Array<step_Index>

function _get_Guide_Step_Index_Map(g)
{
	if(!g || !Array.isArray(g.steps)) { return null; }
	const steps = g.steps;
	const len = steps.length;
	const first = len > 0 ? steps[0] : null;
	const last = len > 0 ? steps[len - 1] : null;
	if(_guide_Step_Index_Cache_Ref === steps && _guide_Step_Index_Cache_Len === len && _guide_Step_Index_Cache_First === first && _guide_Step_Index_Cache_Last === last && _guide_Step_Index_Cache_Map)
	{
		return _guide_Step_Index_Cache_Map;
	}
	const map = new Map();
	for(let i = 0; i < len; i++)
	{
		const st = steps[i];
		if(!st || !st.row_ID) { continue; }
		let arr = map.get(st.row_ID);
		if(!arr) { arr = []; map.set(st.row_ID, arr); }
		arr.push(i);
	}
	_guide_Step_Index_Cache_Ref = steps;
	_guide_Step_Index_Cache_Len = len;
	_guide_Step_Index_Cache_First = first;
	_guide_Step_Index_Cache_Last = last;
	_guide_Step_Index_Cache_Map = map;
	return map;
}

function invalidate_Guide_Step_Index_Cache()
{
	_guide_Step_Index_Cache_Ref = null;
	_guide_Step_Index_Cache_Map = null;
}

function get_Guide_Step_Numbers_For_Row(row, guide = null)
{
	const g = guide || get_Active_Quest_Guide();
	if(!g || !row || !Array.isArray(g.steps) || g.steps.length === 0)
	{
		return [];
	}
	const row_ID = get_Row_ID(row);
	const map = _get_Guide_Step_Index_Map(g);
	const idxs = map ? map.get(row_ID) : null;
	if(!idxs || idxs.length === 0) { return []; }
	const done_Arr = ensure_Guide_Done_Array(g);
	const matches = new Array(idxs.length);
	for(let k = 0; k < idxs.length; k++)
	{
		const i = idxs[k];
		const st = g.steps[i];
		matches[k] = {
			step_Num: i + 1,
			step_Index: i,
			difficulty: (st && st.difficulty) || "",
			note: (st && st.note) || "",
			done: Boolean(done_Arr[i])
		};
	}
	return matches;
}

function get_Guide_Sort_Key_For_Row(row)
{
	const g = get_Active_Quest_Guide();
	if(!g) { return Infinity; }
	const matches = get_Guide_Step_Numbers_For_Row(row, g);
	if(matches.length === 0)
	{
		return Infinity;
	}
	if(guide_Sort_Mode === "next_step")
	{
		for(let i = 0; i < matches.length; i++)
		{
			if(!matches[i].done)
			{
				return matches[i].step_Num;
			}
		}
		// All steps for this quest are completed -> place cleanly after active steps in original order
		return 100000 + matches[0].step_Num;
	}
	return matches[0].step_Num;
}

function is_Row_Filtered_By_Active_Guide(row)
{
	const g = get_Active_Quest_Guide();
	if(!g)
	{
		return false;
	}
	const min_Step = guide_Filter_Step_Min !== "" ? Math.max(1, Number(guide_Filter_Step_Min) || 1) : null;
	const max_Step = guide_Filter_Step_Max !== "" ? Math.max(1, Number(guide_Filter_Step_Max) || 99999) : null;
	const needs_Guide_Match = guide_Filter_Only_Active || min_Step !== null || max_Step !== null || guide_Hide_Completed_Steps;
	if(!needs_Guide_Match)
	{
		return false;
	}
	const matches = get_Guide_Step_Numbers_For_Row(row, g);
	if(matches.length === 0)
	{
		return true;
	}
	const eligible = matches.filter(m =>
	{
		if(guide_Hide_Completed_Steps && m.done) { return false; }
		if(min_Step !== null && m.step_Num < min_Step) { return false; }
		if(max_Step !== null && m.step_Num > max_Step) { return false; }
		return true;
	});
	return eligible.length === 0;
}

function build_Guide_Badge_HTML(row_Data)
{
	const g = get_Active_Quest_Guide();
	if(!g) { return ""; }
	const matches = get_Guide_Step_Numbers_For_Row(row_Data, g);
	if(matches.length === 0) { return ""; }

	const all_Done = matches.every(m => m.done);
	const next_Open = matches.find(m => !m.done);
	let label = "";
	if(matches.length === 1)
	{
		label = (matches[0].done ? "✓#" : "#") + matches[0].step_Num;
	}
	else if(all_Done)
	{
		label = "✓#" + matches.map(m => m.step_Num).join(",#");
	}
	else
	{
		const parts = matches.map(m => (m.done ? ("✓#" + m.step_Num) : ("#" + m.step_Num)));
		label = parts.join(",");
	}

	const tip_Lines = ["Guide: " + g.name];
	for(let i = 0; i < matches.length; i++)
	{
		const m = matches[i];
		const rep_Tag = i > 0 ? (" (Repeat #" + (i + 1) + ")") : "";
		tip_Lines.push("  " + (m.done ? "✓ " : "○ ") + "Step #" + m.step_Num + (m.difficulty ? (" [" + m.difficulty + "]") : "") + rep_Tag + (m.note ? (" — " + m.note) : ""));
	}
	tip_Lines.push("(Click to view/toggle in Guide Route)");

	const cls = "guide_Order_Badge" + (all_Done ? " is_Guide_Done" : (matches.length > 1 ? " has_Repeats" : ""));
	const jump_Idx = next_Open ? next_Open.step_Index : matches[0].step_Index;
	return "<button type = \"button\" class = \"" + cls + "\" onclick = \"event.stopPropagation(); open_Guide_Route_At_Step(" + jump_Idx + ")\" title = \"" + escape_HTML_Attribute(tip_Lines.join("\n")) + "\">" + escape_HTML_Attribute(label) + "</button>";
}

let _last_Badged_Guide_Row_IDs = new Set();

function refresh_All_Guide_Badges_In_Table()
{
	if(table_Body_Loaded !== true) { return; }
	invalidate_Guide_Step_Index_Cache();
	const g = get_Active_Quest_Guide();
	const next_Set = new Set();
	if(g && Array.isArray(g.steps))
	{
		for(let i = 0; i < g.steps.length; i++)
		{
			if(g.steps[i] && g.steps[i].row_ID) { next_Set.add(g.steps[i].row_ID); }
		}
	}
	const name_Col = column_Name_To_Array_Index.adventure_Name;
	const to_Update = new Set(_last_Badged_Guide_Row_IDs);
	for(const rid of next_Set) { to_Update.add(rid); }
	_last_Badged_Guide_Row_IDs = next_Set;
	if(to_Update.size === 0) { return; }
	if(typeof row_ID_To_Index_Map !== "undefined" && row_ID_To_Index_Map && row_ID_To_Index_Map.size > 0)
	{
		for(const rid of to_Update)
		{
			const idx = row_ID_To_Index_Map.get(rid);
			if(idx !== undefined && table_Row_Elements[idx] && table_Body_Array[idx])
			{
				const name_Td = table_Row_Elements[idx].children[name_Col];
				if(name_Td) { name_Td.innerHTML = build_Adventure_Name_Cell_HTML(table_Body_Array[idx]); }
			}
		}
		return;
	}
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		if(table_Row_Elements[i] && to_Update.has(get_Row_ID(table_Body_Array[i])))
		{
			const name_Td = table_Row_Elements[i].children[name_Col];
			if(name_Td) { name_Td.innerHTML = build_Adventure_Name_Cell_HTML(table_Body_Array[i]); }
		}
	}
}

function mark_Next_Active_Guide_Step_Done(row)
{
	const g = get_Active_Quest_Guide();
	if(!g || !row) { return; }
	const row_ID = get_Row_ID(row);
	const done_Arr = ensure_Guide_Done_Array(g);
	let changed = false;
	for(let i = 0; i < g.steps.length; i++)
	{
		if(g.steps[i] && g.steps[i].row_ID === row_ID && !done_Arr[i])
		{
			done_Arr[i] = true;
			changed = true;
			break;
		}
	}
	if(changed)
	{
		const idx = row_ID_To_Index_Map.get(row_ID);
		if(idx !== undefined && table_Row_Elements[idx])
		{
			const name_Td = table_Row_Elements[idx].children[column_Name_To_Array_Index.adventure_Name];
			if(name_Td) { name_Td.innerHTML = build_Adventure_Name_Cell_HTML(table_Body_Array[idx]); }
		}
		if(guide_Sort_Active && guide_Sort_Mode === "next_step")
		{
			apply_Guide_Sort_To_Table();
		}
		render_Active_Guide_Route_Drawer();
		render_Guide_Filter_Controls();
	}
}

function reset_Active_Guide_Progress(skip_Confirm = false)
{
	const g = get_Active_Quest_Guide();
	if(!g) { return; }
	if(!skip_Confirm && !window.confirm("Reset step completion checkboxes for guide \"" + g.name + "\"?"))
	{
		return;
	}
	guide_Step_Done_Map[g.id] = new Array(g.steps.length).fill(false);
	refresh_All_Guide_Badges_In_Table();
	if(guide_Sort_Active) { apply_Guide_Sort_To_Table(); }
	render_Active_Guide_Route_Drawer();
	filter_Table_Rows();
	mark_State_Dirty();
}

function reset_All_Guides_Progress_For_New_Life()
{
	for(let i = 0; i < saved_Quest_Guides.length; i++)
	{
		const g = saved_Quest_Guides[i];
		if(g && g.id)
		{
			guide_Step_Done_Map[g.id] = new Array((g.steps || []).length).fill(false);
		}
	}
	if(typeof reset_Planners_State_For_New_Life === "function")
	{
		reset_Planners_State_For_New_Life();
	}
	refresh_All_Guide_Badges_In_Table();
	render_Active_Guide_Route_Drawer();
}

function apply_Guide_Sort_To_Table()
{
	const g = get_Active_Quest_Guide();
	if(!g || table_Row_Elements.length === 0)
	{
		return;
	}
	guide_Sort_Active = true;
	if(table_Header_Row_Element && table_Header_Row_Element.children[current_Sort_Selection])
	{
		table_Header_Row_Element.children[current_Sort_Selection].classList.remove("last_Sorted_Header");
	}
	const paired = new Array(table_Body_Array.length);
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		paired[i] = {
			data: table_Body_Array[i],
			tr: table_Row_Elements[i],
			gKey: get_Guide_Sort_Key_For_Row(table_Body_Array[i])
		};
	}
	paired.sort(function(a, b)
	{
		const a_In = Number.isFinite(a.gKey);
		const b_In = Number.isFinite(b.gKey);
		if(a_In && !b_In) { return -1; }
		if(!a_In && b_In) { return 1; }
		if(a_In && b_In && a.gKey !== b.gKey)
		{
			return (a.gKey - b.gKey) * guide_Sort_Direction;
		}
		return compare_Rows_Default_Order(a.data, b.data);
	});
	apply_Table_Order_From_Pairs(paired);
	render_Guide_Filter_Controls();
	filter_Table_Rows();
}

function toggle_Sort_By_Guide_Order()
{
	const g = get_Active_Quest_Guide();
	if(!g)
	{
		open_Quest_Guides_Modal("generate");
		return;
	}
	if(guide_Sort_Active)
	{
		guide_Sort_Direction = guide_Sort_Direction * -1;
	}
	else
	{
		guide_Sort_Direction = 1;
	}
	apply_Guide_Sort_To_Table();
}

function set_Guide_Sort_Mode(mode)
{
	guide_Sort_Mode = (mode === "first_step") ? "first_step" : "next_step";
	if(guide_Sort_Active)
	{
		apply_Guide_Sort_To_Table();
	}
	else
	{
		render_Guide_Filter_Controls();
	}
}

function select_Active_Quest_Guide(guide_ID, auto_Filter_And_Sort = false)
{
	active_Guide_ID = guide_ID || "";
	if(!active_Guide_ID)
	{
		guide_Sort_Active = false;
		guide_Filter_Only_Active = false;
		guide_Hide_Completed_Steps = false;
		guide_Filter_Step_Min = "";
		guide_Filter_Step_Max = "";
		guide_Route_Drawer_Open = false;
	}
	else if(auto_Filter_And_Sort)
	{
		guide_Filter_Only_Active = true;
		guide_Sort_Direction = 1;
		apply_Guide_Sort_To_Table();
	}
	refresh_All_Guide_Badges_In_Table();
	render_Guide_Filter_Controls();
	render_Active_Guide_Route_Drawer();
	filter_Table_Rows();
	mark_State_Dirty();
}

function toggle_Guide_Only_Filter(checked)
{
	guide_Filter_Only_Active = Boolean(checked);
	render_Guide_Filter_Controls();
	filter_Table_Rows();
}

function toggle_Guide_Hide_Done_Filter(checked)
{
	guide_Hide_Completed_Steps = Boolean(checked);
	render_Guide_Filter_Controls();
	filter_Table_Rows();
}

function on_Guide_Step_Range_Changed()
{
	const min_El = document.getElementById("guide_Filter_Step_Min_Input");
	const max_El = document.getElementById("guide_Filter_Step_Max_Input");
	guide_Filter_Step_Min = min_El ? min_El.value.trim() : "";
	guide_Filter_Step_Max = max_El ? max_El.value.trim() : "";
	filter_Table_Rows();
}

function toggle_Guide_Route_Drawer(force_State = null)
{
	const g = get_Active_Quest_Guide();
	if(!g)
	{
		guide_Route_Drawer_Open = false;
	}
	else if(force_State === true || force_State === false)
	{
		guide_Route_Drawer_Open = force_State;
	}
	else
	{
		guide_Route_Drawer_Open = !guide_Route_Drawer_Open;
	}
	render_Active_Guide_Route_Drawer();
	render_Guide_Filter_Controls();
}

function open_Guide_Route_At_Step(step_Index)
{
	guide_Route_Drawer_Open = true;
	render_Active_Guide_Route_Drawer();
	render_Guide_Filter_Controls();
	const row_El = document.getElementById("guide_Route_Step_Row_" + step_Index);
	if(row_El)
	{
		row_El.scrollIntoView({ behavior: "smooth", block: "nearest" });
		row_El.classList.add("is_Highlighted_Step");
		setTimeout(() => row_El.classList.remove("is_Highlighted_Step"), 1800);
	}
}

function toggle_Guide_Step_Done(guide_ID, step_Index, checked, skip_Undo = false)
{
	const g = get_Guide_By_ID(guide_ID);
	if(!g) { return; }
	const done_Arr = ensure_Guide_Done_Array(g);
	if(step_Index < 0 || step_Index >= done_Arr.length) { return; }
	const prev_Val = Boolean(done_Arr[step_Index]);
	done_Arr[step_Index] = Boolean(checked);
	if(!skip_Undo && prev_Val !== done_Arr[step_Index] && typeof push_Undo_Action === "function")
	{
		push_Undo_Action("Guide step #" + (step_Index + 1) + " toggle", function()
		{
			toggle_Guide_Step_Done(guide_ID, step_Index, prev_Val, true);
		});
	}
	const step = g.steps[step_Index];
	if(step && row_ID_To_Index_Map.has(step.row_ID))
	{
		const row_Idx = row_ID_To_Index_Map.get(step.row_ID);
		if(table_Row_Elements[row_Idx])
		{
			const name_Td = table_Row_Elements[row_Idx].children[column_Name_To_Array_Index.adventure_Name];
			if(name_Td) { name_Td.innerHTML = build_Adventure_Name_Cell_HTML(table_Body_Array[row_Idx]); }
		}
	}
	if(guide_Sort_Active && guide_Sort_Mode === "next_step")
	{
		apply_Guide_Sort_To_Table();
	}
	else
	{
		filter_Table_Rows();
	}
	render_Active_Guide_Route_Drawer();
	render_Guide_Filter_Controls();
	mark_State_Dirty();
}

function estimate_Level_For_Cumulative_XP(cum_XP, life_Type)
{
	let lvl = 1;
	for(let L = 2; L <= MAX_CHARACTER_LEVEL; L++)
	{
		if(cum_XP >= get_Cumulative_XP_For_Level(L, life_Type))
		{
			lvl = L;
		}
		else
		{
			break;
		}
	}
	return lvl;
}

function estimate_Step_Stats(step, occurrence_Num)
{
	const row_Idx = row_ID_To_Index_Map.get(step.row_ID);
	const row = (row_Idx !== undefined && table_Body_Array[row_Idx]) ? table_Body_Array[row_Idx] : null;
	if(!row)
	{
		return { row: null, xp: 0, time: 0, favor: 0, sxp: 0, weight: 0, wt: 0 };
	}
	let xp = Number(row.total_Experience || 0);
	// On repeat steps (occurrence_Num >= 2), discount first-time Delving/First-Time/Daily bonuses for a realistic route estimate
	if(occurrence_Num >= 2 && xp > 0)
	{
		const repeat_Scale = occurrence_Num === 2 ? 0.55 : (occurrence_Num === 3 ? 0.42 : 0.35);
		xp = Math.round(xp * repeat_Scale);
	}
	const time = Number(row.total_Time || 0);
	const favor = occurrence_Num === 1 ? Number(row.available_Favor || row.total_Favor || 0) : 0;
	const sxp = Number(row.average_Sentient_Experience || 0);
	const weight = Number(row.total_Weight || 0);
	const wt = time > 0 ? Number((weight / time).toFixed(2)) : 0;
	return { row: row, xp: xp, time: time, favor: favor, sxp: sxp, weight: weight, wt: wt };
}

function compute_Guide_Summary(guide)
{
	if(!guide || !Array.isArray(guide.steps))
	{
		return { total_Steps: 0, unique_Quests: 0, repeats: 0, done_Steps: 0, total_XP: 0, total_Time: 0, end_Level: 1, step_Rows: [] };
	}
	const done_Arr = ensure_Guide_Done_Array(guide);
	const seen_Count = new Map();
	const life_Type = Number(guide.life_Type || 3);
	const start_Lvl = Math.max(1, Number(guide.start_Level || 1));
	let cum_XP = get_Cumulative_XP_For_Level(start_Lvl, life_Type);
	let total_XP = 0;
	let total_Time = 0;
	let done_Steps = 0;
	const step_Rows = [];

	for(let i = 0; i < guide.steps.length; i++)
	{
		const st = guide.steps[i];
		const occ = (seen_Count.get(st.row_ID) || 0) + 1;
		seen_Count.set(st.row_ID, occ);
		const stats = estimate_Step_Stats(st, occ);
		total_XP += stats.xp;
		cum_XP += stats.xp;
		total_Time += stats.time;
		if(done_Arr[i]) { done_Steps++; }
		step_Rows.push({
			step_Index: i,
			step_Num: i + 1,
			step: st,
			occurrence: occ,
			done: Boolean(done_Arr[i]),
			stats: stats,
			est_Level_After: estimate_Level_For_Cumulative_XP(cum_XP, life_Type),
			cum_XP: cum_XP,
			cum_Time: total_Time
		});
	}
	return {
		total_Steps: guide.steps.length,
		unique_Quests: seen_Count.size,
		repeats: Math.max(0, guide.steps.length - seen_Count.size),
		done_Steps: done_Steps,
		total_XP: Math.round(total_XP),
		total_Time: Number(total_Time.toFixed(1)),
		end_Level: estimate_Level_For_Cumulative_XP(cum_XP, life_Type),
		step_Rows: step_Rows
	};
}

function render_Guide_Filter_Controls()
{
	const sel = document.getElementById("active_Guide_Select");
	const only_Cb = document.getElementById("guide_Filter_Only_Checkbox");
	const hide_Done_Cb = document.getElementById("guide_Hide_Done_Steps_Checkbox");
	const min_Inp = document.getElementById("guide_Filter_Step_Min_Input");
	const max_Inp = document.getElementById("guide_Filter_Step_Max_Input");
	const sort_Mode_Sel = document.getElementById("guide_Sort_Mode_Select");
	const sort_Btn = document.getElementById("guide_Sort_Order_Btn");
	const drawer_Btn = document.getElementById("guide_Toggle_Route_Drawer_Btn");
	const opts_Wrap = document.getElementById("active_Guide_Options_Wrap");

	if(sel)
	{
		sel.replaceChildren();
		const none_Opt = document.createElement("option");
		none_Opt.value = "";
		none_Opt.textContent = saved_Quest_Guides.length > 0 ? "None (No Active Guide)" : "None — Create or Import a Guide";
		sel.appendChild(none_Opt);
		for(let i = 0; i < saved_Quest_Guides.length; i++)
		{
			const g = saved_Quest_Guides[i];
			const opt = document.createElement("option");
			opt.value = g.id;
			opt.textContent = g.name + " (" + (g.steps ? g.steps.length : 0) + " steps)";
			sel.appendChild(opt);
		}
		sel.value = active_Guide_ID || "";
	}
	const active_G = get_Active_Quest_Guide();
	if(opts_Wrap) { opts_Wrap.style.display = active_G ? "block" : "none"; }
	if(only_Cb) { only_Cb.checked = guide_Filter_Only_Active; }
	if(hide_Done_Cb) { hide_Done_Cb.checked = guide_Hide_Completed_Steps; }
	if(min_Inp && document.activeElement !== min_Inp) { min_Inp.value = guide_Filter_Step_Min; }
	if(max_Inp && document.activeElement !== max_Inp) { max_Inp.value = guide_Filter_Step_Max; }
	if(sort_Mode_Sel) { sort_Mode_Sel.value = guide_Sort_Mode; }
	if(sort_Btn)
	{
		sort_Btn.textContent = guide_Sort_Active
			? ("Sorted by Guide Order " + (guide_Sort_Direction === 1 ? "▲" : "▼"))
			: "Sort Table by Guide Order";
		sort_Btn.classList.toggle("primary_Action_Btn", guide_Sort_Active);
	}
	if(drawer_Btn && active_G)
	{
		const done_Cnt = ensure_Guide_Done_Array(active_G).filter(Boolean).length;
		drawer_Btn.textContent = (guide_Route_Drawer_Open ? "Hide Route Steps (" : "Show Route Steps (") + done_Cnt + "/" + active_G.steps.length + ")";
	}
}

function render_Active_Guide_Route_Drawer()
{
	const drawer = document.getElementById("guide_Route_Drawer");
	if(!drawer) { return; }
	const g = get_Active_Quest_Guide();
	if(!g || !guide_Route_Drawer_Open)
	{
		drawer.style.display = "none";
		return;
	}
	drawer.style.display = "block";
	const summary = compute_Guide_Summary(g);
	const head_El = document.getElementById("guide_Route_Drawer_Header_Info");
	const tbody = document.getElementById("guide_Route_Drawer_Body");
	if(head_El)
	{
		head_El.innerHTML =
			"<strong>" + escape_HTML_Attribute(g.name) + "</strong>"
			+ (g.author ? (" <span class = \"gr_Meta\">by " + escape_HTML_Attribute(g.author) + "</span>") : "")
			+ " · <span class = \"gr_Meta\">" + summary.done_Steps + "/" + summary.total_Steps + " steps done (" + summary.unique_Quests + " quests" + (summary.repeats > 0 ? (", " + summary.repeats + " repeat" + (summary.repeats > 1 ? "s" : "")) : "") + ")</span>"
			+ " · <span class = \"gr_Meta\">Est. XP: <strong>" + summary.total_XP.toLocaleString() + "</strong> (→ L" + summary.end_Level + ")</span>"
			+ " · <span class = \"gr_Meta\">Est. Time: <strong>" + format_Duration_Hours_Minutes(summary.total_Time) + "</strong></span>";
	}
	if(!tbody) { return; }
	const rows_HTML = [];
	const safe_GID = escape_HTML_Attribute(g.id).replace(/'/g, "\\'");
	for(let i = 0; i < summary.step_Rows.length; i++)
	{
		const sr = summary.step_Rows[i];
		const st = sr.step;
		const r = sr.stats.row;
		const q_Name = r ? r.adventure_Name : st.row_ID;
		const q_Tier = r ? r.adventure_Tier : "";
		const q_Lvl = r ? ("L" + r.level) : "-";
		const q_Loc = r ? r.location : "-";
		const rep_Badge = sr.occurrence > 1 ? (" <span class = \"gr_Repeat_Badge\">Repeat ×" + sr.occurrence + "</span>") : "";
		const safe_RID = escape_HTML_Attribute(st.row_ID).replace(/'/g, "\\'");
		const safe_Name = escape_HTML_Attribute(q_Name).replace(/'/g, "\\'");
		rows_HTML.push(
			"<tr id = \"guide_Route_Step_Row_" + sr.step_Index + "\" class = \"" + (sr.done ? "is_Step_Done" : "") + "\">"
			+ "<td><input type = \"checkbox\" " + (sr.done ? "checked " : "") + "onchange = \"toggle_Guide_Step_Done('" + safe_GID + "', " + sr.step_Index + ", this.checked)\"></td>"
			+ "<td><strong>#" + sr.step_Num + "</strong></td>"
			+ "<td>" + escape_HTML_Attribute(q_Tier + " " + q_Lvl) + "</td>"
			+ "<td><button type = \"button\" class = \"gr_Quest_Jump_Btn\" onclick = \"scroll_To_And_Highlight_Quest_Row('" + safe_RID + "', '" + safe_Name + "')\" title = \"Jump to quest in table\">" + escape_HTML_Attribute(q_Name) + "</button>" + rep_Badge + "</td>"
			+ "<td>" + escape_HTML_Attribute(st.difficulty || "-") + "</td>"
			+ "<td>" + escape_HTML_Attribute(q_Loc) + "</td>"
			+ "<td>" + sr.stats.xp.toLocaleString() + "</td>"
			+ "<td>L" + sr.est_Level_After + "</td>"
			+ "<td>" + sr.stats.time.toFixed(1) + "m</td>"
			+ "<td class = \"gr_Note_Cell\">" + escape_HTML_Attribute(st.note || "") + "</td>"
			+ "</tr>"
		);
	}
	tbody.innerHTML = rows_HTML.length > 0
		? rows_HTML.join("")
		: "<tr><td colspan = \"10\" style = \"padding:10px;text-align:center;\">This guide has no steps yet. Click Edit Guide to add quests.</td></tr>";
}

function get_Active_Guide_Summary_Pill_HTML()
{
	const g = get_Active_Quest_Guide();
	if(!g) { return ""; }
	const done_Cnt = ensure_Guide_Done_Array(g).filter(Boolean).length;
	const sort_Arrow = guide_Sort_Active ? (guide_Sort_Direction === 1 ? " ▲" : " ▼") : "";
	return "<span class = \"fs_Pill fs_Pill_Guide\">Guide: <strong>" + escape_HTML_Attribute(g.name) + "</strong> (" + done_Cnt + "/" + g.steps.length + ")"
		+ " <button type = \"button\" class = \"fs_Pill_Action_Btn\" onclick = \"toggle_Sort_By_Guide_Order()\" title = \"Sort table by guide completion order\">Order" + sort_Arrow + "</button>"
		+ " <button type = \"button\" class = \"fs_Pill_Action_Btn\" onclick = \"toggle_Guide_Only_Filter(!guide_Filter_Only_Active)\" title = \"Toggle filtering to only quests in this guide\">" + (guide_Filter_Only_Active ? "Guide Only ✓" : "All Quests") + "</button>"
		+ " <button type = \"button\" class = \"fs_Pill_Action_Btn\" onclick = \"toggle_Guide_Route_Drawer()\" title = \"Expand full step-by-step route including repeats\">" + (guide_Route_Drawer_Open ? "Hide Steps" : "Steps") + "</button>"
		+ " <button type = \"button\" class = \"fs_Pill_Clear_Btn\" onclick = \"select_Active_Quest_Guide('', false)\" title = \"Deactivate active guide\">✕</button></span>";
}


/* Quest Guide Generator Engine (supports Smart Leveling Route, Greedy XP Optimizer w/ Repeats, Table Order, and Completion History) */
function get_Repeat_Difficulty_Label(row, occurrence_Num)
{
	if(!row) { return ""; }
	if(is_Challenge_Like_Row(row)) { return "L" + get_Effective_Challenge_Level(row); }
	if(row.adventure_Type === "Solo Quest") { return "Solo"; }
	if(row.adventure_Type === "Non-Adventure" || row.adventure_Type === "Adventure Area") { return "-"; }
	if(occurrence_Num <= 1) { return get_Effective_Difficulty_Label(row); }
	const sub_Rule = get_Subsequent_Completion_Rule();
	const can_R = can_Quest_Run_Reaper(row);
	if(row.adventure_Tier === "Legendary" && can_R && is_Legendary_Repeat_Reaper_Enabled()) { return "R" + get_Preferred_Reaper_Level(row); }
	if(sub_Rule === "repeat_reaper") { return can_R ? ("R" + get_Preferred_Reaper_Level(row)) : "Elite"; }
	if(sub_Rule === "repeat_elite")  { return "Elite"; }
	if(sub_Rule === "repeat_hard")   { return "Hard"; }
	if(sub_Rule === "repeat_normal") { return "Normal"; }
	if(sub_Rule === "repeat_casual") { return "Casual"; }
	// Default step-down ladder
	const ladder = can_R ? ["R" + get_Preferred_Reaper_Level(row), "Elite", "Hard", "Normal", "Casual"] : ["Elite", "Hard", "Normal", "Casual"];
	return ladder[Math.min(occurrence_Num - 1, ladder.length - 1)];
}

function generate_Suggested_Quest_Guide_From_Form()
{
	const name_Inp = document.getElementById("qg_Gen_Name");
	const author_Inp = document.getElementById("qg_Gen_Author");
	const desc_Inp = document.getElementById("qg_Gen_Desc");
	const source_Sel = document.getElementById("qg_Gen_Source");
	const strat_Sel = document.getElementById("qg_Gen_Strategy");
	const max_Rep_Inp = document.getElementById("qg_Gen_Max_Repeats");
	const top_Rep_Inp = document.getElementById("qg_Gen_Top_Repeat_Count");
	const stop_Target_Cb = document.getElementById("qg_Gen_Stop_At_Target");
	const life_Sel = document.getElementById("qg_Gen_Life_Type");
	const start_Lvl_Inp = document.getElementById("qg_Gen_Start_Level");
	const target_Lvl_Inp = document.getElementById("qg_Gen_Target_Level");

	const source = source_Sel ? source_Sel.value : "filtered_table";
	const strategy = strat_Sel ? strat_Sel.value : "smart_leveling";
	const max_Repeats = Math.max(0, Math.min(5, Math.round(Number(max_Rep_Inp ? max_Rep_Inp.value : 0))));
	const top_Repeat_Count = Math.max(0, Math.min(50, Math.round(Number(top_Rep_Inp ? top_Rep_Inp.value : 0))));
	const stop_At_Target = Boolean(stop_Target_Cb && stop_Target_Cb.checked);
	const life_Type = Number(life_Sel ? life_Sel.value : 3);
	const has_Exp_Lvl = (typeof has_Explicit_Level_Or_Character === "function") ? has_Explicit_Level_Or_Character() : true;
	const start_Level = Math.max(1, Math.min(MAX_CHARACTER_LEVEL, Math.round(Number(start_Lvl_Inp ? start_Lvl_Inp.value : (has_Exp_Lvl ? get_Effective_Level() : 1)))));
	const target_Level = Math.max(start_Level, Math.min(MAX_CHARACTER_LEVEL, Math.round(Number(target_Lvl_Inp ? target_Lvl_Inp.value : 20))));

	let steps = [];
	if(source === "blank")
	{
		steps = [];
	}
	else if(source === "history")
	{
		if(!Array.isArray(recent_Completions) || recent_Completions.length === 0)
		{
			window.alert("Your Completion History is currently empty. Complete or log quests first, or generate from the Filtered Table.");
			return;
		}
		// Chronological order (oldest -> newest)
		for(let i = recent_Completions.length - 1; i >= 0; i--)
		{
			const s = recent_Completions[i];
			const r_ID = s.row_ID || (s.tier + "::" + s.name);
			steps.push({
				row_ID: r_ID,
				difficulty: s.difficulty || "",
				note: s.notes || ""
			});
		}
	}
	else
	{
		// Gather currently visible rows from the table
		const visible_Rows = [];
		for(let i = 0; i < table_Body_Array.length; i++)
		{
			const tr = table_Row_Elements[i];
			if(!tr || !tr.classList.contains("is_Filtered"))
			{
				visible_Rows.push(table_Body_Array[i]);
			}
		}
		if(visible_Rows.length === 0)
		{
			window.alert("No visible quests in the table to build a guide from. Adjust your filters first.");
			return;
		}

		const target_XP = get_Cumulative_XP_For_Level(target_Level, life_Type);
		let cum_XP = get_Cumulative_XP_For_Level(start_Level, life_Type);

		if(strategy === "xp_optimizer")
		{
			// Greedy leveling simulator: step through character levels picking top W/T quests (and repeats if allowed) within level window
			const run_Count = new Map();
			const max_Total_Steps = 400;
			let guard = 0;
			while(guard < max_Total_Steps)
			{
				guard++;
				if(stop_At_Target && cum_XP >= target_XP) { break; }
				const sim_Lvl = estimate_Level_For_Cumulative_XP(cum_XP, life_Type);
				let best_Row = null;
				let best_Score = -1;
				let best_Occ = 1;
				let best_XP = 0;

				for(let i = 0; i < visible_Rows.length; i++)
				{
					const r = visible_Rows[i];
					const r_ID = get_Row_ID(r);
					const prev_Runs = run_Count.get(r_ID) || 0;
					if(prev_Runs >= (1 + max_Repeats)) { continue; }
					const q_Lvl = Number(r.level || 1);
					// Prefer quests near simulated character level (Heroic within [sim-2, sim+2], Epic/Leg within [sim-4, sim+4])
					const max_Above = sim_Lvl < 20 ? 2 : 5;
					const max_Below = sim_Lvl < 20 ? 3 : 5;
					if(stop_At_Target && (q_Lvl > sim_Lvl + max_Above || q_Lvl < sim_Lvl - max_Below))
					{
						continue;
					}
					const occ = prev_Runs + 1;
					const rep_Mult = occ === 1 ? 1 : (occ === 2 ? 0.55 : (occ === 3 ? 0.42 : 0.35));
					const score = Number(r.total_Weight_Over_Time || 0) * rep_Mult;
					if(score > best_Score)
					{
						best_Score = score;
						best_Row = r;
						best_Occ = occ;
						best_XP = Math.round(Number(r.total_Experience || 0) * rep_Mult);
					}
				}
				// Fallback if no quest in tight level band: widen to any remaining visible quest
				if(!best_Row)
				{
					for(let i = 0; i < visible_Rows.length; i++)
					{
						const r = visible_Rows[i];
						const r_ID = get_Row_ID(r);
						const prev_Runs = run_Count.get(r_ID) || 0;
						if(prev_Runs >= (1 + max_Repeats)) { continue; }
						const occ = prev_Runs + 1;
						const rep_Mult = occ === 1 ? 1 : (occ === 2 ? 0.55 : 0.42);
						const q_Lvl = Number(r.level || 1);
						const lvl_Dist = Math.abs(q_Lvl - sim_Lvl);
						const score = (Number(r.total_Weight_Over_Time || 0) * rep_Mult) / (1 + lvl_Dist * 0.25);
						if(score > best_Score)
						{
							best_Score = score;
							best_Row = r;
							best_Occ = occ;
							best_XP = Math.round(Number(r.total_Experience || 0) * rep_Mult);
						}
					}
				}
				if(!best_Row) { break; }
				const r_ID = get_Row_ID(best_Row);
				run_Count.set(r_ID, best_Occ);
				steps.push({
					row_ID: r_ID,
					difficulty: get_Repeat_Difficulty_Label(best_Row, best_Occ),
					note: best_Occ > 1 ? ("Suggested repeat #" + best_Occ + " (high W/T)") : ""
				});
				cum_XP += best_XP;
			}
		}
		else
		{
			let ordered = visible_Rows.slice();
			if(strategy === "smart_leveling")
			{
				// Group by Level -> Location (ordered by best average W/T in that level+location hub) -> W/T desc
				const hub_WT = new Map();
				for(let i = 0; i < ordered.length; i++)
				{
					const r = ordered[i];
					const key = r.level + "||" + r.location;
					const cur = hub_WT.get(key) || { sum: 0, cnt: 0 };
					cur.sum += Number(r.total_Weight_Over_Time || 0);
					cur.cnt += 1;
					hub_WT.set(key, cur);
				}
				ordered.sort(function(a, b)
				{
					const ld = Number(a.level || 0) - Number(b.level || 0);
					if(ld !== 0) { return ld; }
					const ha = hub_WT.get(a.level + "||" + a.location);
					const hb = hub_WT.get(b.level + "||" + b.location);
					const avg_Diff = (hb.sum / hb.cnt) - (ha.sum / ha.cnt);
					if(Math.abs(avg_Diff) > 0.001) { return avg_Diff; }
					const loc_Diff = String(a.location || "").localeCompare(String(b.location || ""));
					if(loc_Diff !== 0) { return loc_Diff; }
					return Number(b.total_Weight_Over_Time || 0) - Number(a.total_Weight_Over_Time || 0);
				});
			}

			// Determine top N quests to insert optional repeats for (when max_Repeats > 0 and top_Repeat_Count > 0)
			const repeat_Set = new Set();
			if(max_Repeats > 0 && top_Repeat_Count > 0)
			{
				const by_WT = ordered.slice().sort((a, b) => Number(b.total_Weight_Over_Time || 0) - Number(a.total_Weight_Over_Time || 0));
				for(let i = 0; i < Math.min(top_Repeat_Count, by_WT.length); i++)
				{
					repeat_Set.add(get_Row_ID(by_WT[i]));
				}
			}

			for(let i = 0; i < ordered.length; i++)
			{
				if(stop_At_Target && cum_XP >= target_XP) { break; }
				const r = ordered[i];
				const r_ID = get_Row_ID(r);
				steps.push({
					row_ID: r_ID,
					difficulty: get_Repeat_Difficulty_Label(r, 1),
					note: ""
				});
				cum_XP += Number(r.total_Experience || 0);

				if(repeat_Set.has(r_ID))
				{
					for(let rep = 2; rep <= 1 + max_Repeats; rep++)
					{
						if(stop_At_Target && cum_XP >= target_XP) { break; }
						steps.push({
							row_ID: r_ID,
							difficulty: get_Repeat_Difficulty_Label(r, rep),
							note: "Repeat #" + rep
						});
						cum_XP += Math.round(Number(r.total_Experience || 0) * (rep === 2 ? 0.55 : 0.42));
					}
				}
			}

			// If stop_At_Target was checked and XP is still short, automatically repeat top W/T quests (up to max_Repeats)
			if(stop_At_Target && cum_XP < target_XP && max_Repeats > 0)
			{
				const by_WT = ordered.slice().sort((a, b) => Number(b.total_Weight_Over_Time || 0) - Number(a.total_Weight_Over_Time || 0));
				for(let rep = 2; rep <= 1 + max_Repeats && cum_XP < target_XP; rep++)
				{
					for(let i = 0; i < by_WT.length && cum_XP < target_XP; i++)
					{
						const r = by_WT[i];
						const r_ID = get_Row_ID(r);
						if(repeat_Set.has(r_ID)) { continue; }
						steps.push({
							row_ID: r_ID,
							difficulty: get_Repeat_Difficulty_Label(r, rep),
							note: "Repeat #" + rep + " (XP fill)"
						});
						cum_XP += Math.round(Number(r.total_Experience || 0) * (rep === 2 ? 0.55 : 0.42));
					}
				}
			}
		}
	}

	const inc_Prereqs_Cb = document.getElementById("qg_Gen_Include_Prereqs");
	const opener_Bypass_Cb = document.getElementById("qg_Gen_Opener_Bypass_Cb");
	if(inc_Prereqs_Cb && inc_Prereqs_Cb.checked && source !== "blank" && typeof insert_Missing_Chain_Prereqs_Into_Steps === "function")
	{
		steps = insert_Missing_Chain_Prereqs_Into_Steps(steps, Boolean(opener_Bypass_Cb && opener_Bypass_Cb.checked));
	}

	const default_Name = source === "history"
		? ("Run Guide (" + new Date().toISOString().slice(0, 10) + ")")
		: (source === "blank" ? "Custom Quest Guide" : ("Suggested Guide L" + start_Level + "–" + target_Level));
	const guide = {
		id: "g_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
		name: (name_Inp && name_Inp.value.trim()) ? name_Inp.value.trim() : default_Name,
		author: (author_Inp && author_Inp.value.trim()) ? author_Inp.value.trim() : (character_Name_Input_Box_Element ? character_Name_Input_Box_Element.value.trim() : ""),
		description: desc_Inp ? desc_Inp.value.trim() : "",
		life_Type: life_Type,
		start_Level: start_Level,
		target_Level: target_Level,
		created_At: Date.now(),
		steps: steps
	};

	saved_Quest_Guides.unshift(guide);
	guide_Step_Done_Map[guide.id] = new Array(steps.length).fill(false);
	editing_Guide_ID = guide.id;
	active_Guide_ID = guide.id;
	guide_Filter_Only_Active = true;
	guide_Sort_Direction = 1;
	guide_Route_Drawer_Open = true;
	apply_Guide_Sort_To_Table();
	refresh_All_Guide_Badges_In_Table();
	render_Guide_Filter_Controls();
	render_Active_Guide_Route_Drawer();
	render_Quest_Guides_Modal_Library();
	switch_Quest_Guides_Tab("edit");
	mark_State_Dirty();
}


/* Share / Export / Import Encoding (UTF-8 safe Base64URL, DDOGUIDE1:...) */
function encode_Quest_Guide_To_Code(guide)
{
	const compact = {
		v: 1,
		n: guide.name || "Shared Guide",
		a: guide.author || "",
		d: guide.description || "",
		lt: Number(guide.life_Type || 3),
		sl: Number(guide.start_Level || 1),
		tl: Number(guide.target_Level || 20),
		s: (guide.steps || []).map(st =>
		{
			if(st.note) { return [st.row_ID, st.difficulty || "", st.note]; }
			if(st.difficulty) { return [st.row_ID, st.difficulty]; }
			return [st.row_ID];
		})
	};
	const json = JSON.stringify(compact);
	const bytes = new TextEncoder().encode(json);
	let bin = "";
	for(let i = 0; i < bytes.length; i++)
	{
		bin += String.fromCharCode(bytes[i]);
	}
	const b64 = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
	return "DDOGUIDE1:" + b64;
}

function decode_Quest_Guide_From_Input(raw_Input)
{
	let str = String(raw_Input || "").trim();
	if(!str) { throw new Error("Input is empty."); }
	// Extract from full share URL (#guide=...)
	const hash_Idx = str.indexOf("#guide=");
	if(hash_Idx !== -1)
	{
		str = decodeURIComponent(str.slice(hash_Idx + 7).split("&")[0].trim());
	}
	let obj = null;
	if(str.startsWith("DDOGUIDE1:"))
	{
		let b64 = str.slice("DDOGUIDE1:".length).replace(/-/g, "+").replace(/_/g, "/");
		while(b64.length % 4 !== 0) { b64 += "="; }
		const bin = atob(b64);
		const bytes = new Uint8Array(bin.length);
		for(let i = 0; i < bin.length; i++) { bytes[i] = bin.charCodeAt(i); }
		const json = new TextDecoder().decode(bytes);
		obj = JSON.parse(json);
	}
	else if(str.startsWith("{"))
	{
		obj = JSON.parse(str);
	}
	else
	{
		throw new Error("Unrecognized guide format. Paste a DDOGUIDE1: share code, a #guide= link, or a .json guide.");
	}

	// Normalize either compact (v:1) or full guide JSON
	let steps = [];
	if(Array.isArray(obj.s))
	{
		steps = obj.s.map(tup =>
		{
			if(Array.isArray(tup))
			{
				return { row_ID: String(tup[0] || ""), difficulty: String(tup[1] || ""), note: String(tup[2] || "") };
			}
			return { row_ID: String(tup.row_ID || ""), difficulty: String(tup.difficulty || ""), note: String(tup.note || "") };
		}).filter(st => st.row_ID !== "");
	}
	else if(Array.isArray(obj.steps))
	{
		steps = obj.steps.map(st => ({
			row_ID: String(st.row_ID || ""),
			difficulty: String(st.difficulty || ""),
			note: String(st.note || "")
		})).filter(st => st.row_ID !== "");
	}
	return {
		id: "g_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
		name: String(obj.n || obj.name || "Imported Guide").trim(),
		author: String(obj.a || obj.author || "").trim(),
		description: String(obj.d || obj.description || "").trim(),
		life_Type: Number(obj.lt || obj.life_Type || 3),
		start_Level: Number(obj.sl || obj.start_Level || 1),
		target_Level: Number(obj.tl || obj.target_Level || 20),
		created_At: Number(obj.created_At || Date.now()),
		steps: steps
	};
}

function build_Quest_Guide_Markdown(guide)
{
	const summary = compute_Guide_Summary(guide);
	const lines = [];
	lines.push("# " + guide.name + (guide.author ? (" (by " + guide.author + ")") : ""));
	if(guide.description) { lines.push(guide.description); }
	lines.push("Steps: " + summary.total_Steps + " (" + summary.unique_Quests + " unique quests, " + summary.repeats + " repeats) | Est. XP: " + summary.total_XP.toLocaleString() + " (→ L" + summary.end_Level + ") | Est. Time: " + format_Duration_Hours_Minutes(summary.total_Time));
	lines.push("");
	for(let i = 0; i < summary.step_Rows.length; i++)
	{
		const sr = summary.step_Rows[i];
		const r = sr.stats.row;
		const label = r ? ("[" + r.adventure_Tier + " L" + r.level + "] " + r.adventure_Name) : sr.step.row_ID;
		const diff = sr.step.difficulty ? (" (" + sr.step.difficulty + ")") : "";
		const rep = sr.occurrence > 1 ? (" [Repeat #" + sr.occurrence + "]") : "";
		const note = sr.step.note ? (" — " + sr.step.note) : "";
		lines.push(sr.step_Num + ". " + label + diff + rep + note);
	}
	return lines.join("\n");
}

function copy_Text_With_Feedback(text, status_El_ID, ok_Msg)
{
	const el = document.getElementById(status_El_ID);
	const done = (msg) => { if(el) { el.textContent = msg; } };
	if(navigator.clipboard && navigator.clipboard.writeText)
	{
		navigator.clipboard.writeText(text).then(() => done(ok_Msg)).catch(() =>
		{
			const ta = document.createElement("textarea");
			ta.value = text;
			document.body.appendChild(ta);
			ta.select();
			document.execCommand("copy");
			document.body.removeChild(ta);
			done(ok_Msg);
		});
	}
	else
	{
		const ta = document.createElement("textarea");
		ta.value = text;
		document.body.appendChild(ta);
		ta.select();
		document.execCommand("copy");
		document.body.removeChild(ta);
		done(ok_Msg);
	}
}

function copy_Guide_Share_Code()
{
	const g = get_Guide_By_ID(editing_Guide_ID) || get_Active_Quest_Guide();
	if(!g) { window.alert("Select or create a guide first."); return; }
	const code = encode_Quest_Guide_To_Code(g);
	const box = document.getElementById("qg_Share_Output_Text");
	if(box) { box.value = code; }
	copy_Text_With_Feedback(code, "qg_Share_Status", "Copied share code (" + code.length + " chars) to clipboard!");
}

function copy_Guide_Share_URL()
{
	const g = get_Guide_By_ID(editing_Guide_ID) || get_Active_Quest_Guide();
	if(!g) { window.alert("Select or create a guide first."); return; }
	const code = encode_Quest_Guide_To_Code(g);
	const base_URL = window.location.href.split("#")[0];
	const url = base_URL + "#guide=" + encodeURIComponent(code);
	const box = document.getElementById("qg_Share_Output_Text");
	if(box) { box.value = url; }
	const warn = url.length > 8000 ? " (Note: very long URL — for huge guides, Share Code or .json file is even more reliable!)" : "";
	copy_Text_With_Feedback(url, "qg_Share_Status", "Copied shareable link (" + url.length + " chars)!" + warn);
}

function copy_Guide_Markdown_Text()
{
	const g = get_Guide_By_ID(editing_Guide_ID) || get_Active_Quest_Guide();
	if(!g) { window.alert("Select or create a guide first."); return; }
	const md = build_Quest_Guide_Markdown(g);
	const box = document.getElementById("qg_Share_Output_Text");
	if(box) { box.value = md; }
	copy_Text_With_Feedback(md, "qg_Share_Status", "Copied readable guide list to clipboard!");
}

function export_Guide_JSON_File()
{
	const g = get_Guide_By_ID(editing_Guide_ID) || get_Active_Quest_Guide();
	if(!g) { window.alert("Select or create a guide first."); return; }
	const safe_Name = (g.name || "quest_guide").replace(/[^a-z0-9_\-]+/gi, "_").toLowerCase();
	const blob = new Blob([JSON.stringify(g, null, 2)], { type: "application/json" });
	const a = document.createElement("a");
	a.download = safe_Name + ".ddoguide.json";
	a.href = window.URL.createObjectURL(blob);
	a.click();
	setTimeout(() => window.URL.revokeObjectURL(a.href), 1500);
	const el = document.getElementById("qg_Share_Status");
	if(el) { el.textContent = "Downloaded " + safe_Name + ".ddoguide.json"; }
}

function import_Quest_Guide_From_Text()
{
	const box = document.getElementById("qg_Import_Input_Text");
	const status = document.getElementById("qg_Import_Status");
	if(!box) { return; }
	try
	{
		const imported = decode_Quest_Guide_From_Input(box.value);
		saved_Quest_Guides.unshift(imported);
		guide_Step_Done_Map[imported.id] = new Array(imported.steps.length).fill(false);
		editing_Guide_ID = imported.id;
		active_Guide_ID = imported.id;
		guide_Filter_Only_Active = true;
		guide_Sort_Direction = 1;
		guide_Route_Drawer_Open = true;
		box.value = "";
		if(status) { status.textContent = "Imported \"" + imported.name + "\" (" + imported.steps.length + " steps)!"; }
		apply_Guide_Sort_To_Table();
		refresh_All_Guide_Badges_In_Table();
		render_Guide_Filter_Controls();
		render_Active_Guide_Route_Drawer();
		render_Quest_Guides_Modal_Library();
		switch_Quest_Guides_Tab("edit");
		mark_State_Dirty();
	}
	catch(err)
	{
		if(status) { status.textContent = "Import failed: " + err.message; }
	}
}

function import_Quest_Guide_From_File(file_Input)
{
	const file = file_Input && file_Input.files ? file_Input.files[0] : null;
	if(!file) { return; }
	const reader = new FileReader();
	reader.onload = function()
	{
		const box = document.getElementById("qg_Import_Input_Text");
		if(box) { box.value = String(reader.result || ""); }
		import_Quest_Guide_From_Text();
		file_Input.value = "";
	};
	reader.readAsText(file);
}

function check_URL_For_Shared_Guide()
{
	if(!window.location.hash || !window.location.hash.includes("guide="))
	{
		return;
	}
	try
	{
		const imported = decode_Quest_Guide_From_Input(window.location.hash);
		if(!imported || !imported.steps || imported.steps.length === 0)
		{
			return;
		}
		// Avoid duplicating if the exact same guide name + step signature already exists
		const sig = imported.name + "::" + imported.steps.map(s => s.row_ID + "|" + s.difficulty).join(",");
		let existing = saved_Quest_Guides.find(g => (g.name + "::" + (g.steps || []).map(s => s.row_ID + "|" + s.difficulty).join(",")) === sig);
		if(!existing)
		{
			saved_Quest_Guides.unshift(imported);
			guide_Step_Done_Map[imported.id] = new Array(imported.steps.length).fill(false);
			existing = imported;
		}
		active_Guide_ID = existing.id;
		editing_Guide_ID = existing.id;
		guide_Filter_Only_Active = true;
		guide_Sort_Direction = 1;
		guide_Route_Drawer_Open = true;
		apply_Guide_Sort_To_Table();
		refresh_All_Guide_Badges_In_Table();
		render_Guide_Filter_Controls();
		render_Active_Guide_Route_Drawer();
		if(table_Load_Status_Element)
		{
			table_Load_Status_Element.textContent = "Loaded shared guide: " + existing.name + " (" + existing.steps.length + " steps)";
		}
	}
	catch(err)
	{
		console.warn("Could not load shared quest guide from URL hash:", err);
	}
}


/* Quest Guides Modal UI (Library, Generator, Step Editor, Share/Import) */
function open_Quest_Guides_Modal(tab = "edit")
{
	const modal = document.getElementById("quest_Guides_Modal");
	if(!modal) { return; }
	if(!editing_Guide_ID && active_Guide_ID) { editing_Guide_ID = active_Guide_ID; }
	if(!editing_Guide_ID && saved_Quest_Guides.length > 0) { editing_Guide_ID = saved_Quest_Guides[0].id; }
	const eff_Tab = (tab === "edit" && !get_Guide_By_ID(editing_Guide_ID)) ? "generate" : tab;
	render_Quest_Guides_Modal_Library();
	switch_Quest_Guides_Tab(eff_Tab);
	modal.style.display = "flex";
}

function close_Quest_Guides_Modal()
{
	const modal = document.getElementById("quest_Guides_Modal");
	if(modal) { modal.style.display = "none"; }
}

function switch_Quest_Guides_Tab(tab_Name)
{
	const tabs = ["generate", "edit", "share"];
	for(let i = 0; i < tabs.length; i++)
	{
		const t = tabs[i];
		const btn = document.getElementById("qg_Tab_Btn_" + t);
		const panel = document.getElementById("qg_Panel_" + t);
		if(btn) { btn.classList.toggle("is_Active_Tab", t === tab_Name); }
		if(panel) { panel.style.display = (t === tab_Name) ? "block" : "none"; }
	}
	if(tab_Name === "edit")
	{
		render_Quest_Guide_Editor();
	}
	else if(tab_Name === "share")
	{
		const g = get_Guide_By_ID(editing_Guide_ID) || get_Active_Quest_Guide();
		const lbl = document.getElementById("qg_Share_Active_Name");
		if(lbl) { lbl.textContent = g ? (g.name + " (" + g.steps.length + " steps)") : "None selected"; }
		const out = document.getElementById("qg_Share_Output_Text");
		if(out) { out.value = g ? encode_Quest_Guide_To_Code(g) : ""; }
		const st = document.getElementById("qg_Share_Status");
		if(st) { st.textContent = ""; }
	}
}

function render_Quest_Guides_Modal_Library()
{
	const sel = document.getElementById("qg_Library_Select");
	if(!sel) { return; }
	sel.replaceChildren();
	if(saved_Quest_Guides.length === 0)
	{
		const opt = document.createElement("option");
		opt.value = "";
		opt.textContent = "(No saved guides yet — Generate or Import one!)";
		sel.appendChild(opt);
		return;
	}
	for(let i = 0; i < saved_Quest_Guides.length; i++)
	{
		const g = saved_Quest_Guides[i];
		const opt = document.createElement("option");
		opt.value = g.id;
		opt.textContent = (g.id === active_Guide_ID ? "★ " : "") + g.name + " (" + (g.steps ? g.steps.length : 0) + " steps)";
		sel.appendChild(opt);
	}
	if(!editing_Guide_ID || !get_Guide_By_ID(editing_Guide_ID))
	{
		editing_Guide_ID = saved_Quest_Guides[0].id;
	}
	sel.value = editing_Guide_ID;
}

function on_Quest_Guide_Library_Selected(guide_ID)
{
	editing_Guide_ID = guide_ID || "";
	render_Quest_Guide_Editor();
	const share_Panel = document.getElementById("qg_Panel_share");
	if(share_Panel && share_Panel.style.display !== "none")
	{
		switch_Quest_Guides_Tab("share");
	}
}

function activate_Editing_Guide()
{
	if(!editing_Guide_ID || !get_Guide_By_ID(editing_Guide_ID)) { return; }
	select_Active_Quest_Guide(editing_Guide_ID, true);
	guide_Route_Drawer_Open = true;
	render_Active_Guide_Route_Drawer();
	render_Quest_Guides_Modal_Library();
	close_Quest_Guides_Modal();
}

function delete_Editing_Guide()
{
	const g = get_Guide_By_ID(editing_Guide_ID);
	if(!g) { return; }
	if(!window.confirm("Delete quest guide \"" + g.name + "\"?"))
	{
		return;
	}
	saved_Quest_Guides = saved_Quest_Guides.filter(x => x.id !== g.id);
	delete guide_Step_Done_Map[g.id];
	if(active_Guide_ID === g.id)
	{
		select_Active_Quest_Guide("", false);
	}
	editing_Guide_ID = saved_Quest_Guides.length > 0 ? saved_Quest_Guides[0].id : "";
	render_Quest_Guides_Modal_Library();
	render_Quest_Guide_Editor();
	render_Guide_Filter_Controls();
	mark_State_Dirty();
}

function update_Editing_Guide_Metadata()
{
	const g = get_Guide_By_ID(editing_Guide_ID);
	if(!g) { return; }
	const n_El = document.getElementById("qg_Edit_Name");
	const a_El = document.getElementById("qg_Edit_Author");
	const d_El = document.getElementById("qg_Edit_Desc");
	if(n_El && n_El.value.trim()) { g.name = n_El.value.trim(); }
	if(a_El) { g.author = a_El.value.trim(); }
	if(d_El) { g.description = d_El.value.trim(); }
	render_Quest_Guides_Modal_Library();
	render_Guide_Filter_Controls();
	if(g.id === active_Guide_ID)
	{
		refresh_All_Guide_Badges_In_Table();
		render_Active_Guide_Route_Drawer();
		filter_Table_Rows();
	}
	mark_State_Dirty();
}

function populate_Guide_Add_Quest_Options(search_Term = "")
{
	const sel = document.getElementById("qg_Add_Quest_Select");
	if(!sel) { return; }
	const q = String(search_Term || "").trim().toLowerCase();
	sel.replaceChildren();
	let count = 0;
	for(let i = 0; i < table_Body_Array.length; i++)
	{
		const r = table_Body_Array[i];
		const label = r.adventure_Tier + " L" + r.level + " — " + r.adventure_Name + " (" + r.location + ")";
		if(q && !label.toLowerCase().includes(q)) { continue; }
		const opt = document.createElement("option");
		opt.value = get_Row_ID(r);
		opt.textContent = label;
		sel.appendChild(opt);
		count++;
		if(count >= 120) { break; }
	}
}

function add_Step_To_Editing_Guide()
{
	const g = get_Guide_By_ID(editing_Guide_ID);
	if(!g) { window.alert("Create or select a guide first."); return; }
	const sel = document.getElementById("qg_Add_Quest_Select");
	const diff_Inp = document.getElementById("qg_Add_Step_Diff");
	const note_Inp = document.getElementById("qg_Add_Step_Note");
	if(!sel || !sel.value) { return; }
	const r_ID = sel.value;
	const row_Idx = row_ID_To_Index_Map.get(r_ID);
	const row = row_Idx !== undefined ? table_Body_Array[row_Idx] : null;
	const existing_Count = g.steps.filter(s => s.row_ID === r_ID).length;
	const diff_Val = (diff_Inp && diff_Inp.value.trim()) ? diff_Inp.value.trim() : get_Repeat_Difficulty_Label(row, existing_Count + 1);
	const note_Val = (note_Inp && note_Inp.value.trim()) ? note_Inp.value.trim() : (existing_Count > 0 ? ("Repeat #" + (existing_Count + 1)) : "");
	g.steps.push({ row_ID: r_ID, difficulty: diff_Val, note: note_Val });
	ensure_Guide_Done_Array(g);
	if(note_Inp) { note_Inp.value = ""; }
	on_Editing_Guide_Steps_Mutated(g);
}

function move_Editing_Guide_Step(step_Index, delta)
{
	const g = get_Guide_By_ID(editing_Guide_ID);
	if(!g) { return; }
	const target = step_Index + delta;
	if(target < 0 || target >= g.steps.length) { return; }
	const tmp = g.steps[step_Index];
	g.steps[step_Index] = g.steps[target];
	g.steps[target] = tmp;
	const done_Arr = ensure_Guide_Done_Array(g);
	const tmp_D = done_Arr[step_Index];
	done_Arr[step_Index] = done_Arr[target];
	done_Arr[target] = tmp_D;
	on_Editing_Guide_Steps_Mutated(g);
}

function duplicate_Editing_Guide_Step_As_Repeat(step_Index)
{
	const g = get_Guide_By_ID(editing_Guide_ID);
	if(!g || !g.steps[step_Index]) { return; }
	const orig = g.steps[step_Index];
	const row_Idx = row_ID_To_Index_Map.get(orig.row_ID);
	const row = row_Idx !== undefined ? table_Body_Array[row_Idx] : null;
	const occ = g.steps.filter(s => s.row_ID === orig.row_ID).length + 1;
	const clone = {
		row_ID: orig.row_ID,
		difficulty: get_Repeat_Difficulty_Label(row, occ),
		note: "Repeat #" + occ
	};
	g.steps.splice(step_Index + 1, 0, clone);
	const done_Arr = ensure_Guide_Done_Array(g);
	done_Arr.splice(step_Index + 1, 0, false);
	on_Editing_Guide_Steps_Mutated(g);
}

function remove_Editing_Guide_Step(step_Index)
{
	const g = get_Guide_By_ID(editing_Guide_ID);
	if(!g || !g.steps[step_Index]) { return; }
	g.steps.splice(step_Index, 1);
	const done_Arr = ensure_Guide_Done_Array(g);
	done_Arr.splice(step_Index, 1);
	on_Editing_Guide_Steps_Mutated(g);
}

function edit_Editing_Guide_Step_Field(step_Index, field, value)
{
	const g = get_Guide_By_ID(editing_Guide_ID);
	if(!g || !g.steps[step_Index]) { return; }
	g.steps[step_Index][field] = String(value || "").trim();
	if(g.id === active_Guide_ID)
	{
		refresh_All_Guide_Badges_In_Table();
		render_Active_Guide_Route_Drawer();
	}
	mark_State_Dirty();
}

function on_Editing_Guide_Steps_Mutated(g)
{
	render_Quest_Guide_Editor();
	render_Quest_Guides_Modal_Library();
	render_Guide_Filter_Controls();
	if(g.id === active_Guide_ID)
	{
		refresh_All_Guide_Badges_In_Table();
		if(guide_Sort_Active) { apply_Guide_Sort_To_Table(); }
		else { filter_Table_Rows(); }
		render_Active_Guide_Route_Drawer();
	}
	mark_State_Dirty();
}

function render_Quest_Guide_Editor()
{
	const empty_Box = document.getElementById("qg_Edit_Empty_Hint");
	const body_Box = document.getElementById("qg_Edit_Content");
	const g = get_Guide_By_ID(editing_Guide_ID);
	if(!g)
	{
		if(empty_Box) { empty_Box.style.display = "block"; }
		if(body_Box) { body_Box.style.display = "none"; }
		return;
	}
	if(empty_Box) { empty_Box.style.display = "none"; }
	if(body_Box) { body_Box.style.display = "block"; }

	const n_El = document.getElementById("qg_Edit_Name");
	const a_El = document.getElementById("qg_Edit_Author");
	const d_El = document.getElementById("qg_Edit_Desc");
	if(n_El) { n_El.value = g.name || ""; }
	if(a_El) { a_El.value = g.author || ""; }
	if(d_El) { d_El.value = g.description || ""; }

	populate_Guide_Add_Quest_Options(document.getElementById("qg_Add_Quest_Search")?.value || "");

	const summary = compute_Guide_Summary(g);
	const stats_El = document.getElementById("qg_Edit_Stats_Bar");
	if(stats_El)
	{
		stats_El.innerHTML =
			"<span class = \"fs_Pill fs_Pill_Count\">Steps: <strong>" + summary.total_Steps + "</strong> (" + summary.unique_Quests + " unique, " + summary.repeats + " repeats)</span>"
			+ "<span class = \"fs_Pill\">Est. XP: <strong>" + summary.total_XP.toLocaleString() + "</strong> (L" + (g.start_Level || 1) + " → L" + summary.end_Level + ")</span>"
			+ "<span class = \"fs_Pill\">Est. Time: <strong>" + format_Duration_Hours_Minutes(summary.total_Time) + "</strong></span>";
	}

	const tbody = document.getElementById("qg_Edit_Steps_Body");
	if(!tbody) { return; }
	const rows_HTML = [];
	for(let i = 0; i < summary.step_Rows.length; i++)
	{
		const sr = summary.step_Rows[i];
		const r = sr.stats.row;
		const q_Title = r ? (r.adventure_Tier + " L" + r.level + " " + r.adventure_Name) : sr.step.row_ID;
		const rep_Tag = sr.occurrence > 1 ? (" <span class = \"gr_Repeat_Badge\">×" + sr.occurrence + "</span>") : "";
		rows_HTML.push(
			"<tr>"
			+ "<td><strong>#" + sr.step_Num + "</strong></td>"
			+ "<td>" + escape_HTML_Attribute(q_Title) + rep_Tag + "</td>"
			+ "<td><input type = \"text\" class = \"qg_Step_Diff_Input\" value = \"" + escape_HTML_Attribute(sr.step.difficulty || "") + "\" onchange = \"edit_Editing_Guide_Step_Field(" + i + ", 'difficulty', this.value)\"></td>"
			+ "<td><input type = \"text\" class = \"qg_Step_Note_Input\" value = \"" + escape_HTML_Attribute(sr.step.note || "") + "\" placeholder = \"Step note…\" onchange = \"edit_Editing_Guide_Step_Field(" + i + ", 'note', this.value)\"></td>"
			+ "<td>" + sr.stats.xp.toLocaleString() + " (L" + sr.est_Level_After + ")</td>"
			+ "<td class = \"qg_Step_Actions_Cell\">"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"move_Editing_Guide_Step(" + i + ", -1)\" title = \"Move up\"" + (i === 0 ? " disabled" : "") + ">▲</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"move_Editing_Guide_Step(" + i + ", 1)\" title = \"Move down\"" + (i === summary.step_Rows.length - 1 ? " disabled" : "") + ">▼</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"duplicate_Editing_Guide_Step_As_Repeat(" + i + ")\" title = \"Insert a repeat run of this quest\">+Rep</button>"
			+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"remove_Editing_Guide_Step(" + i + ")\" title = \"Remove step\">✕</button>"
			+ "</td>"
			+ "</tr>"
		);
	}
	tbody.innerHTML = rows_HTML.length > 0
		? rows_HTML.join("")
		: "<tr><td colspan = \"6\" style = \"padding:12px;text-align:center;\">No steps yet — use the quest picker above to add quests, or generate one in the Generate tab.</td></tr>";
}
