/* Official DDO reference tables: Heroic/Epic/Legendary XP (1–36), Patron Favor breakpoints, and Quest Chains / Raid Flagging */

const HEROIC_XP_TABLE_1ST_LIFE = [
	0,       // Level 1
	5000,    // Level 2
	20000,   // Level 3
	50000,   // Level 4
	90000,   // Level 5
	140000,  // Level 6
	200000,  // Level 7
	270000,  // Level 8
	350000,  // Level 9
	440000,  // Level 10
	550000,  // Level 11
	660000,  // Level 12
	780000,  // Level 13
	910000,  // Level 14
	1050000, // Level 15
	1200000, // Level 16
	1360000, // Level 17
	1530000, // Level 18
	1710000, // Level 19
	1900000  // Level 20
];

// Flat Epic (20–30) and Legendary (30–36) cumulative XP above Level 20 (same for all lives)
const EPIC_LEGENDARY_XP_OFFSET_TABLE = [
	0,        // Level 20
	600000,   // Level 21 (+600k)
	1250000,  // Level 22 (+650k)
	1950000,  // Level 23 (+700k)
	2700000,  // Level 24 (+750k)
	3500000,  // Level 25 (+800k)
	4350000,  // Level 26 (+850k)
	5250000,  // Level 27 (+900k)
	6200000,  // Level 28 (+950k)
	7200000,  // Level 29 (+1,000k)
	8250000,  // Level 30 (+1,050k)
	9850000,  // Level 31 (+1,600k)
	11850000, // Level 32 (+2,000k)
	14250000, // Level 33 (+2,400k)
	17050000, // Level 34 (+2,800k)
	20250000, // Level 35 (+3,200k)
	23850000  // Level 36 (+3,600k)
];

const TOTAL_FAVOR_MILESTONES = [
	{ favor: 400,  reward: "Drow Race unlock" },
	{ favor: 1000, reward: "Veteran Status (L4)" },
	{ favor: 1750, reward: "32-pt Build & +2 Ability Tome" },
	{ favor: 2500, reward: "Favored Soul unlock" },
	{ favor: 3000, reward: "Veteran Status (L7)" },
	{ favor: 5000, reward: "+5 Ability Tome" },
	{ favor: 7500, reward: "+8 Ability Tome" }
];

const PATRON_FAVOR_TIERS = {
	"The Coin Lords": [
		{ favor: 75,  reward: "+1 Inventory Tab" },
		{ favor: 150, reward: "+1 Inventory Tab (2nd)" },
		{ favor: 400, reward: "Finishing School (+2 HP/feat)" }
	],
	"House Kundarak": [
		{ favor: 75,  reward: "+1 Bank Tab" },
		{ favor: 150, reward: "+1 Bank Tab (2nd)" }
	],
	"House Phiarlan": [
		{ favor: 75,  reward: "30-min Buff Vendor" },
		{ favor: 150, reward: "Phiarlan Pendant of Time" }
	],
	"House Jorasco": [
		{ favor: 75,  reward: "30-min Buff Vendor" },
		{ favor: 150, reward: "Discounted Raising / Healing" }
	],
	"House Deneith": [
		{ favor: 75,  reward: "Sturdy Arrows & Bolts" },
		{ favor: 150, reward: "Returning Throwing Weapons" }
	],
	"House Cannith": [
		{ favor: 50,  reward: "Mark of Making Discount" },
		{ favor: 150, reward: "Artificer Unlock & Crafting Vendor" }
	],
	"The Twelve": [
		{ favor: 40,  reward: "Large Ingredients Bag" },
		{ favor: 100, reward: "Meridia / Twelve Airship & Vendor" }
	],
	"The Silver Flame": [
		{ favor: 75,  reward: "Priest Service Discount" },
		{ favor: 150, reward: "Faster Tavern Regen" },
		{ favor: 400, reward: "Silver Flame Healing Potions" }
	],
	"The Free Agents": [
		{ favor: 75,  reward: "+4/+5 Thieves' Tools & Kits" },
		{ favor: 150, reward: "Trapmaking & Alchemical Supplies" },
		{ favor: 400, reward: "Discounted Low-Damage Repair" }
	],
	"Agents of Argonnessen": [
		{ favor: 75,  reward: "Draconic Vitality (+10 HP)" },
		{ favor: 150, reward: "Collapsed Portable Hole (+1 Inv Tab)" },
		{ favor: 400, reward: "Argonnessen Vendor / Augments" }
	],
	"The Yugoloth": [
		{ favor: 75,  reward: "Yugoloth Essence Potions" }
	],
	"The Harpers": [
		{ favor: 75,  reward: "Harper Vendor Access" },
		{ favor: 150, reward: "Greater Harper Pin" },
		{ favor: 310, reward: "Harper Agent Enhancement Tree" }
	],
	"Purple Dragon Knights": [
		{ favor: 75,  reward: "Eveningstar Key / PDK Vendor" },
		{ favor: 150, reward: "PDK Commendations & Gear" },
		{ favor: 400, reward: "Eveningstar Vendor Discounts" }
	],
	"Keepers of Barovia": [
		{ favor: 75,  reward: "Vistani Knife Fighter Unlock" },
		{ favor: 150, reward: "Vistani Favor Reward" }
	],
	"Sharn City Council": [
		{ favor: 75,  reward: "Inquisitive Enhancement Tree" },
		{ favor: 150, reward: "Sharn Vendor / Cosmetics" },
		{ favor: 400, reward: "Sharn Council High Tier" }
	],
	"The Gatekeepers": [
		{ favor: 75,  reward: "Gatekeeper Grove Teleports" },
		{ favor: 150, reward: "Horizon Walker / Vendor Tier 2" },
		{ favor: 400, reward: "Gatekeeper High Tier" }
	],
	"The Summer Court": [
		{ favor: 75,  reward: "Feydark Illusionist Tree" },
		{ favor: 150, reward: "Feywild Favor Reward" }
	],
	"Morgrave University": [
		{ favor: 75,  reward: "Morgrave Scholar Reward" },
		{ favor: 150, reward: "Morgrave Favor Tier 2" }
	],
	"Cormanthor Elves": [
		{ favor: 75,  reward: "Myth Drannor Favor Tier 1" },
		{ favor: 150, reward: "Myth Drannor Favor Tier 2" }
	],
	"Keepers of Lamordia": [
		{ favor: 75,  reward: "+5% Fortification Bypass" },
		{ favor: 150, reward: "Lamordia Favor Tier 2" }
	],
	"Battlehammer Expedition": [
		{ favor: 75,  reward: "Battlehammer Favor Tier 1" },
		{ favor: 150, reward: "Battlehammer Favor Tier 2" }
	]
};

/* ---------- Assessed Favor Reward Pickup Routing & Saga Turn-In Registries ---------- */
// Modes: "route" (actively route once threshold met), "nearby" (grab when passing through hub),
//        "pre_tr" (collect before TR/cycle end — bundles +2/+5 Tomes back-to-back in Harbor!), "skip" (skip by default).
// Universal Enhancement Trees persist across TRs; if owned outright or already unlocked on character, effective weight drops to 0!
const DDO_FAVOR_REWARD_ROUTING = [
	// Universal Enhancement Trees (Very high value ONCE per character if unowned & not yet unlocked)
	{ id: "tree_inquisitive",     patron: "Sharn City Council",  favor: 75,   name: "Inquisitive Enhancement Tree",          category: "universal_tree", hub: "Sharn",              npc: "Sharn City Council Rep",     walk_Sec: 12, default_Mode: "route",  default_Weight: 95, persist_Across_TR: true,  note: "Universal Tree — persists across TRs (0 value if owned/unlocked)" },
	{ id: "tree_vistani",         patron: "Keepers of Barovia",  favor: 75,   name: "Vistani Knife Fighter Tree",            category: "universal_tree", hub: "Barovia",            npc: "Vistani Patron",             walk_Sec: 12, default_Mode: "route",  default_Weight: 90, persist_Across_TR: true,  note: "Universal Tree — persists across TRs (0 value if owned/unlocked)" },
	{ id: "tree_feydark",         patron: "The Summer Court",    favor: 75,   name: "Feydark Illusionist Tree",              category: "universal_tree", hub: "The Feywild",        npc: "Summer Court Patron",        walk_Sec: 12, default_Mode: "route",  default_Weight: 90, persist_Across_TR: true,  note: "Universal Tree — persists across TRs (0 value if owned/unlocked)" },
	{ id: "tree_horizon_walker",  patron: "The Gatekeepers",     favor: 150,  name: "Horizon Walker Tree",                   category: "universal_tree", hub: "Gatekeeper's Grove", npc: "Gatekeeper Patron",          walk_Sec: 12, default_Mode: "route",  default_Weight: 85, persist_Across_TR: true,  note: "Universal Tree — persists across TRs (0 value if owned/unlocked)" },
	{ id: "tree_harper",          patron: "The Harpers",         favor: 310,  name: "Harper Agent Enhancement Tree",         category: "universal_tree", hub: "Eveningstar",        npc: "Harper Patron (Eveningstar)",walk_Sec: 14, default_Mode: "route",  default_Weight: 80, persist_Across_TR: true,  note: "Universal Tree — persists across TRs (0 value if owned/unlocked)" },

	// Total Favor Ability Tomes (Collect back-to-back from Nyx in The Harbor before Reincarnation!)
	{ id: "total_tome_2",         patron: "__Total_Favor__",     favor: 1750, name: "+2 Ability Tome (1750 Total Favor)",    category: "total_tome",     hub: "Harbor",             npc: "Nyx (Harbor)",               walk_Sec: 14, default_Mode: "pre_tr", default_Weight: 70, capped_Weight: 15, capped_Mode: "pre_tr", tome_Key: "tome_2", persist_Across_TR: false, note: "Collect before TR from Nyx; once capped, drops to Purified Eberron Dragonshard turn-in value" },
	{ id: "total_tome_5",         patron: "__Total_Favor__",     favor: 5000, name: "+5 Ability Tome (5000 Total Favor)",    category: "total_tome",     hub: "Harbor",             npc: "Nyx (Harbor)",               walk_Sec: 14, default_Mode: "pre_tr", default_Weight: 95, capped_Weight: 20, capped_Mode: "pre_tr", tome_Key: "tome_5", persist_Across_TR: false, note: "Collect back-to-back w/ +2 Tome from Nyx; once capped, drops to Purified Eberron Dragonshard value" },
	{ id: "total_tome_8",         patron: "__Total_Favor__",     favor: 7500, name: "+8 Ability Tome (7500 Total Favor)",    category: "total_tome",     hub: "Harbor",             npc: "Nyx (Harbor)",               walk_Sec: 14, default_Mode: "pre_tr", default_Weight: 100,capped_Weight: 5,  capped_Mode: "skip",   tome_Key: "tome_8", persist_Across_TR: false, note: "Huge value until all stats are +8; once capped, drops sharply (no trade-in yet, speculative stash only)" },

	// Inventory & Bank Upgrades (High practical value every life)
	{ id: "cl_inv_1",             patron: "The Coin Lords",      favor: 75,   name: "Coin Lords Inventory Tab #1 (+20)",     category: "inventory",      hub: "Marketplace",        npc: "Montague Goudreau",          walk_Sec: 12, default_Mode: "route",  default_Weight: 45, persist_Across_TR: false, grants_Inv_Slots: 20, note: "Scales with Loot Policy & bag space — cuts shop/bank stops for the whole life" },
	{ id: "cl_inv_2",             patron: "The Coin Lords",      favor: 150,  name: "Coin Lords Inventory Tab #2 (+20 · Harbor NPC)", category: "inventory", hub: "Harbor",         npc: "Ryo Silverbrow (Harbor — Portable Hole)", walk_Sec: 16, default_Mode: "nearby", default_Weight: 28, persist_Across_TR: false, grants_Inv_Slots: 20, prereq_Hub: "Marketplace", note: "Speak to Montague (Marketplace) then hand Collapsed Portable Hole to Ryo Silverbrow in Harbor" },
	{ id: "kundarak_bank_1",      patron: "House Kundarak",      favor: 75,   name: "Kundarak Bank Tab #1 (+20)",            category: "bank",           hub: "House Kundarak",     npc: "Kundarak Patron",            walk_Sec: 12, default_Mode: "nearby", default_Weight: 25, persist_Across_TR: false, note: "Grab whenever passing through House Kundarak" },
	{ id: "kundarak_bank_2",      patron: "House Kundarak",      favor: 150,  name: "Kundarak Bank Tab #2 (+20)",            category: "bank",           hub: "House Kundarak",     npc: "Kundarak Patron",            walk_Sec: 12, default_Mode: "nearby", default_Weight: 22, persist_Across_TR: false, note: "Grab whenever passing through House Kundarak" },

	// Combat / HP & Offense Bonuses (Nice to grab if nearby, not worth detouring across town)
	{ id: "argon_draconic_hp",    patron: "Agents of Argonnessen",favor: 75,  name: "Draconic Vitality (+10 HP)",            category: "hp_combat",      hub: "Gianthold",          npc: "Argonnessen Patron",         walk_Sec: 12, default_Mode: "nearby", default_Weight: 14, persist_Across_TR: false, note: "Grab when in Gianthold — handy +10 HP bonus" },
	{ id: "cl_finishing_school",  patron: "The Coin Lords",      favor: 400,  name: "Coin Lords Finishing School (+2 HP/feat)",category: "hp_combat",    hub: "Marketplace",        npc: "Montague Goudreau",          walk_Sec: 12, default_Mode: "nearby", default_Weight: 15, persist_Across_TR: false, note: "Grab when in Marketplace — solid HP bump" },
	{ id: "lamordia_fort_bypass", patron: "Keepers of Lamordia", favor: 75,   name: "Lamordia +5% Fortification Bypass",     category: "hp_combat",      hub: "Lamordia",           npc: "Lamordia Patron",            walk_Sec: 12, default_Mode: "nearby", default_Weight: 12, persist_Across_TR: false, note: "Grab when in Lamordia — nice offensive boost" },
	{ id: "phiarlan_pendant",     patron: "House Phiarlan",      favor: 150,  name: "Phiarlan Pendant of Time (+50% Town Speed)",category: "utility",    hub: "House Phiarlan",     npc: "Phiarlan Patron",            walk_Sec: 12, default_Mode: "nearby", default_Weight: 10, persist_Across_TR: false, note: "Optional quick grab in House Phiarlan" },

	// Low-priority / situational utility rewards (Skip by default; raise weight or set mode to enable)
	{ id: "twelve_ing_bag",       patron: "The Twelve",          favor: 40,   name: "Large Ingredients Bag (Twelve)",        category: "utility",        hub: "The Twelve",         npc: "The Twelve Patron",          walk_Sec: 12, default_Mode: "skip",   default_Weight: 4,  persist_Across_TR: false, note: "Skip if you already own a Huge/Colossal bag" },
	{ id: "silver_flame_pots",    patron: "The Silver Flame",    favor: 400,  name: "Silver Flame Healing Potions",          category: "utility",        hub: "Marketplace",        npc: "Silver Flame Patron",        walk_Sec: 14, default_Mode: "skip",   default_Weight: 5,  persist_Across_TR: false, note: "Skip unless you rely on SF healing pots" },
	{ id: "yugoloth_pots",        patron: "The Yugoloth",        favor: 75,   name: "Yugoloth Essence Potions",              category: "utility",        hub: "Shavarath (Amrath)", npc: "Yugoloth Patron",            walk_Sec: 14, default_Mode: "skip",   default_Weight: 5,  persist_Across_TR: false, note: "Skip unless running endgame raids/reaper pots" },
	{ id: "cannith_crafting",     patron: "House Cannith",       favor: 150,  name: "Artificer Unlock & Cannith Vendor",     category: "utility",        hub: "House Cannith",      npc: "Cannith Patron",             walk_Sec: 14, default_Mode: "skip",   default_Weight: 3,  persist_Across_TR: true,  note: "One-time Artificer class unlock if unowned" },
	{ id: "harper_pin",           patron: "The Harpers",         favor: 150,  name: "Greater Harper Pin (Once / Character)", category: "universal_tree", hub: "Eveningstar",        npc: "Harper Patron (Eveningstar)",walk_Sec: 14, default_Mode: "route",  default_Weight: 75, persist_Across_TR: true,  note: "Great CC-break clicky — only needed once per character (0 value once owned!)" }
];

const DDO_SAGA_TURNIN_DATA = {
	"Sinister Secret of Saltmarsh (Heroic)":    { hub: "Saltmarsh",           npc: "Saltmarsh Tavern Saga Giver",   walk_Sec: 12 },
	"Sinister Secret of Saltmarsh (Legendary)": { hub: "Saltmarsh",           npc: "Saltmarsh Tavern Saga Giver",   walk_Sec: 12 },
	"The Pirates of the Thunder Sea (Heroic)":  { hub: "Three-Barrel Cove",   npc: "Three-Barrel Cove Tavern",      walk_Sec: 14 },
	"The Pirates of the Thunder Sea (Epic)":    { hub: "Three-Barrel Cove",   npc: "Three-Barrel Cove Tavern",      walk_Sec: 14 },
	"Fables of the Feywild (Heroic)":           { hub: "The Feywild",         npc: "Wynwood Hall Saga Giver",       walk_Sec: 12 },
	"Fables of the Feywild (Legendary)":        { hub: "The Feywild",         npc: "Wynwood Hall Saga Giver",       walk_Sec: 12 },
	"Isle of Dread (Heroic)":                   { hub: "Isle of Dread",       npc: "Village of Tanaroa Saga Giver", walk_Sec: 12 },
	"Isle of Dread (Legendary)":                { hub: "Isle of Dread",       npc: "Village of Tanaroa Saga Giver", walk_Sec: 12 },
	"The Chill of Ravenloft (Heroic)":          { hub: "Lamordia",            npc: "Ludendorf Saga Giver",          walk_Sec: 12 },
	"The Chill of Ravenloft (Legendary)":       { hub: "Lamordia",            npc: "Ludendorf Saga Giver",          walk_Sec: 12 },
	"Mists of Ravenloft (Heroic)":              { hub: "Barovia",             npc: "Blood on the Vine Tavern",      walk_Sec: 12 },
	"Mists of Ravenloft (Legendary)":           { hub: "Barovia",             npc: "Blood on the Vine Tavern",      walk_Sec: 12 },
	"Terror of Demogorgon (Heroic)":            { hub: "The Darklake",        npc: "Darklake Hub Saga Giver",       walk_Sec: 12 },
	"Terror of Demogorgon (Legendary)":         { hub: "The Darklake",        npc: "Darklake Hub Saga Giver",       walk_Sec: 12 },
	"In the Wastes of Gianthold (Heroic)":      { hub: "Gianthold",           npc: "Gianthold Saga Giver",          walk_Sec: 12 },
	"In the Wastes of Gianthold (Epic)":        { hub: "Gianthold",           npc: "Gianthold Saga Giver",          walk_Sec: 12 },
	"Magic of Myth Drannor (Heroic)":           { hub: "Myth Drannor",        npc: "Myth Drannor Camp Saga Giver",  walk_Sec: 12 },
	"Magic of Myth Drannor (Legendary)":        { hub: "Myth Drannor",        npc: "Myth Drannor Camp Saga Giver",  walk_Sec: 12 },
	"Masterminds of Sharn (Heroic)":            { hub: "Sharn",               npc: "Clifftop District Saga Giver",  walk_Sec: 12 },
	"Masterminds of Sharn (Legendary)":         { hub: "Sharn",               npc: "Clifftop District Saga Giver",  walk_Sec: 12 },
	"Cogs Explorer Dungeons (Heroic)":          { hub: "Sharn",               npc: "Clifftop District Saga Giver",  walk_Sec: 12 },
	"Cogs Explorer Dungeons (Legendary)":       { hub: "Sharn",               npc: "Clifftop District Saga Giver",  walk_Sec: 12 },
	"Vecna Unleashed (Heroic)":                 { hub: "Morgrave University", npc: "Morgrave Commons Saga Giver",   walk_Sec: 12 },
	"Vecna Unleashed (Legendary)":              { hub: "Morgrave University", npc: "Morgrave Commons Saga Giver",   walk_Sec: 12 },
	"Honor of the Huntsilvers (Heroic)":        { hub: "Eveningstar",         npc: "Eveningstar Square Saga Giver", walk_Sec: 14 },
	"Honor of the Huntsilvers (Epic)":          { hub: "Eveningstar",         npc: "Eveningstar Square Saga Giver", walk_Sec: 14 },
	"Perils of Cormyr (Heroic)":                { hub: "Eveningstar",         npc: "Eveningstar Square Saga Giver", walk_Sec: 14 },
	"Perils of Cormyr (Epic)":                  { hub: "Eveningstar",         npc: "Eveningstar Square Saga Giver", walk_Sec: 14 },
	"Menace of the Underdark (Epic)":           { hub: "Eveningstar",         npc: "Eveningstar Square Saga Giver", walk_Sec: 14 },
	"The End of Eberron (Epic)":                { hub: "Eveningstar",         npc: "Eveningstar Square Saga Giver", walk_Sec: 14 },
	"The Planes-walker's Path (Epic)":          { hub: "Eveningstar",         npc: "Eveningstar Square Saga Giver", walk_Sec: 14 }
};

function get_Saga_TurnIn_Info(saga_Name)
{
	return DDO_SAGA_TURNIN_DATA[String(saga_Name || "").trim()] || { hub: "Eveningstar", npc: "Saga Giver", walk_Sec: 14 };
}

// Raid Flagging Prerequisites & Classic Story Chains (quest names match JSON_Table.js verbatim)
const QUEST_CHAINS = [
	{
		id: "von_raid",
		name: "Vault of Night (VoN 1–6)",
		kind: "raid",
		targets: ["The Vault of Night", "Plane of Night"],
		prereqs: ["Tharashk Arena", "The Prisoner", "Gateway to Khyber", "The Jungle of Khyber", "Haywire Foundry"],
		note: "Complete VoN 1–4 (and Gateway to Khyber) to flag for VoN 5–6 (any tier flags)."
	},
	{
		id: "demon_queen",
		name: "Demon Sands (Zawabi's Revenge)",
		kind: "raid",
		targets: ["Zawabi's Revenge"],
		prereqs: ["An Offering of Blood", "Chains of Flame", "The Chamber of Raiyum", "Against the Demon Queen"],
		note: "Complete the 3 flagging quests then Against the Demon Queen to enter Zawabi's Revenge."
	},
	{
		id: "titan_raid",
		name: "Restless Isles (Titan Awakes)",
		kind: "raid",
		targets: ["The Twilight Forge", "The Titan Awakes"],
		prereqs: ["Bring Me the Head of Ghola-Fan!", "Slavers of the Shrieking Mines"],
		note: "Complete both Restless Isles quests to flag for The Twilight Forge & The Titan Awakes."
	},
	{
		id: "gianthold_reaver",
		name: "Gianthold (Tor & Reaver's Fate / Fall of Truth)",
		kind: "raid",
		targets: ["Gianthold Tor", "The Reaver's Fate", "The Fall of Truth"],
		prereqs: ["A Cabal for One", "Madstone Crater", "The Prison of the Planes", "The Crucible", "A Cry for Help", "Feast or Famine", "Foundation of Discord", "The Maze of Madness", "Trial by Fire"],
		note: "Complete the 3 Gianthold walkups/chains for Gianthold Tor, then Tor to flag for Reaver's Fate & Fall of Truth."
	},
	{
		id: "heroic_shroud",
		name: "Vale of Twilight (The Shroud)",
		kind: "raid",
		targets: ["The Shroud"],
		prereqs: ["Let Sleeping Dust Lie", "Rainbow in the Dark", "Ritual Sacrifice", "Running with the Devils", "The Coalescence Chamber"],
		note: "Complete all 5 Vale of Twilight quests to craft the Shavarath Signet Stone for The Shroud."
	},
	{
		id: "legendary_shroud",
		name: "The Codex War (Legendary Shroud)",
		kind: "raid",
		targets: ["The Legendary Shroud"],
		prereqs: ["Creeping Death", "To Curse the Sky"],
		note: "Complete Creeping Death and To Curse the Sky to flag for The Legendary Shroud."
	},
	{
		id: "tower_of_despair",
		name: "Devils of Shavarath (Tower of Despair)",
		kind: "raid",
		targets: ["Tower of Despair"],
		prereqs: ["A New Invasion", "Bastion of Power", "Genesis Point", "Sins of Attrition"],
		note: "Complete the 4 Amrath flagging quests to craft the Boots of Anchoring / flag for Tower of Despair."
	},
	{
		id: "necro_1",
		name: "Necropolis Part 1 (Bloody Crypt)",
		kind: "raid",
		targets: ["The Bloody Crypt"],
		prereqs: ["Tomb of the Burning Heart", "Tomb of the Crimson Heart", "Tomb of the Immortal Heart", "Tomb of the Sanguine Heart"],
		note: "Complete all 4 Part 1 tombs to unlock The Bloody Crypt."
	},
	{
		id: "necro_2",
		name: "Necropolis Part 2 (Shadow Crypt)",
		kind: "raid",
		targets: ["The Shadow Crypt"],
		prereqs: ["Tomb of the Shadow Guard", "Tomb of the Shadow King", "Tomb of the Shadow Knight", "Tomb of the Shadow Lord"],
		note: "Complete all 4 Part 2 tombs to unlock The Shadow Crypt."
	},
	{
		id: "necro_3",
		name: "Necropolis Part 3 (Cursed Crypt)",
		kind: "raid",
		targets: ["The Cursed Crypt"],
		prereqs: ["Tomb of the Blighted", "Tomb of the Forbidden", "Tomb of the Tormented", "Tomb of the Unhallowed"],
		note: "Complete all 4 Part 3 tombs to unlock The Cursed Crypt."
	},
	{
		id: "necro_4",
		name: "Necropolis Part 4 (Litany & Abbot / Mark of Death)",
		kind: "raid",
		targets: ["Litany of the Dead", "Ascension Chamber", "The Mark of Death"],
		prereqs: ["Desecrated Temple of Vol", "Flesh Maker's Laboratory", "Ghosts of Perdition", "Inferno of the Damned"],
		note: "Complete all 4 Orchard quests to flag for Litany of the Dead, Ascension Chamber, and Mark of Death."
	},
	{
		id: "cannith_raids",
		name: "Secrets of the Artificers (LoB & MA)",
		kind: "raid",
		targets: ["The Master Artificer", "The Lord Of Blades", "Legendary Master Artificer", "Legendary Lord of Blades"],
		prereqs: ["Blown to Bits", "Power Play", "Schemes of the Enemy"],
		note: "Complete the 3 House Cannith Manufactury quests to flag for Master Artificer & Lord of Blades."
	},
	{
		id: "web_of_chaos",
		name: "Web of Chaos (Lords of Dust Chain)",
		kind: "chain",
		targets: ["Beyond the Rift"],
		prereqs: ["The Lords of Dust", "Servants of the Overlord", "The Spinner of Shadows"],
		note: "Sequential chain leading from Stormreach into Eveningstar (also flags for Caught in the Web)."
	},
	{
		id: "citw_raid",
		name: "Menace of the Underdark (Caught in the Web)",
		kind: "raid",
		targets: ["Caught in the Web"],
		prereqs: [
			"Impossible Demands", "The Unquiet Graves", "The Lost Thread", "The Battle for Eveningstar",
			"The House of Rusted Blades", "The House of Broken Chains", "The House of Death Undone", "The Portal Opens",
			"Trial By Fury", "The Deal and the Demon", "Reclaiming the Rift"
		],
		note: "Complete all 3 Eveningstar / Underdark / Demonweb story chains to flag for Caught in the Web."
	},
	{
		id: "defiler_raid",
		name: "Trials of the Archons (Defiler of the Just)",
		kind: "raid",
		targets: ["Defiler of the Just"],
		prereqs: ["The Archons' Trial", "Demon Assault", "The Devil's Details"],
		note: "Complete all 3 Amrath Archon quests to flag for Defiler of the Just."
	},
	{
		id: "dragonblood_raids",
		name: "Dragonblood Prophecy (RTSO & Killing Time)",
		kind: "raid",
		targets: ["Riding the Storm Out", "Killing Time"],
		prereqs: ["Black and Blue", "The Newcomers"],
		note: "Dragonblood Prophecy arc leading to Riding the Storm Out and Killing Time."
	},
	{
		id: "ravenloft_raids",
		name: "Mists of Ravenloft (Strahd & Old Baba's Hut)",
		kind: "raid",
		targets: ["The Curse of Strahd", "Old Baba's Hut"],
		prereqs: [
			"Into the Mists", "Death House", "Fresh-baked Dreams", "An Invitation to Dinner",
			"Oath of Vengeance", "A Raven at the Door", "Mad Tea Party", "Sealed in Amber",
			"Wrath of the Earth", "Ravens' Bane", "The Final Vintage", "Sunrise"
		],
		note: "Complete all 12 Ravenloft quests (Heroic or Legendary) to flag for Curse of Strahd & Old Baba's Hut."
	},
	{
		id: "sharn_raids",
		name: "Masterminds of Sharn (Project Nemesis & THTH)",
		kind: "raid",
		targets: ["Project Nemesis", "Too Hot to Handle"],
		prereqs: [
			"A Sharn Welcome", "Red Rain", "Best Laid Plans", "The Same Old Song", "Just Business",
			"No Refunds", "House of Pain", "Blown Deadline", "Reach for the Sky"
		],
		note: "Complete the 9 Sharn storyline quests (Part 1 & Part 2) to flag for Project Nemesis & Too Hot to Handle."
	},
	{
		id: "feywild_raid",
		name: "Fables of the Feywild (Dryad & Demigod)",
		kind: "raid",
		targets: ["The Dryad and the Demigod"],
		prereqs: [
			"A Frosty Reception", "Wake Me Up Inside", "The Endless Revels", "The Legend of the Lost Locket",
			"Witch Hunt", "Make Believe", "Combatting Corruption", "Needle in a Fey Stack",
			"The Icemount Curse", "The Knight Who Cried Windmill", "Quid Pro Quo", "The Thornwright", "Immortality Lessons"
		],
		note: "Feywild storyline arc culminating in The Dryad and the Demigod."
	},
	{
		id: "iod_raid",
		name: "Isle of Dread (Skeletons in the Closet)",
		kind: "raid",
		targets: ["Skeletons in the Closet"],
		prereqs: [
			"Captive of the Hidden God", "The Curse and the Captive Crustacean", "Bullywugs and Booby Traps",
			"The Trouble with Tar Pits", "Spiders and Flies", "Whispers of Return", "Wild Thing",
			"The Stone Crypt Chronicle", "Trials of the Triceratops", "Plundering Pirates' Point",
			"All Hail the King", "Fall of the Forbidden Temple"
		],
		note: "Isle of Dread storyline culminating in Skeletons in the Closet."
	},
	{
		id: "vecna_raid",
		name: "Vecna Unleashed (Fire Over Morgrave)",
		kind: "raid",
		targets: ["Fire Over Morgrave"],
		prereqs: [
			"Paper Trail", "Party 101", "The Devils to Pay", "What Dreams May Come",
			"Enemy of My Enemy", "Grand Theft Aureon", "Law and Order", "Taken in Hand",
			"The Bark and the Blade", "The Evil We Know", "Turn the Page", "Vecna Denied", "Vecna Unleashed"
		],
		note: "Vecna Unleashed storyline leading to Fire Over Morgrave."
	},
	{
		id: "myth_drannor_raid",
		name: "Magic of Myth Drannor (Threats Old and New)",
		kind: "raid",
		targets: ["Threats Old and New"],
		prereqs: [
			"Book Burning", "Death Hosts This Banquet", "Ettercap Incursion", "Oghma's Song",
			"Portal to Below", "Secrets of the Red Wizards", "Seeds of Decay", "The House of Gems",
			"The Key to the Mythal", "The Safehold", "The Zulkir's Plan", "Times Long Past", "Voices of the Dead"
		],
		note: "Myth Drannor expansion arc culminating in Threats Old and New."
	},
	{
		id: "lamordia_raid",
		name: "The Chill of Ravenloft (Relentless)",
		kind: "raid",
		targets: ["Relentless"],
		prereqs: [
			"A Light in the Attic", "A Miner Sacrifice", "Beneath the City Streets", "Cold Snap",
			"Ends and Means", "Locked Away (Part One)", "Locked Away (Part Two)", "Snowfall and Sunlight",
			"Special Delivery", "The Body Snatchers", "The Proper Authorities", "The Wish", "Zoo Creeper"
		],
		note: "Lamordia expansion storyline leading into Relentless."
	},
	{
		id: "demogorgon_raid",
		name: "Terror of Demogorgon (Terror of the Demon Lords)",
		kind: "raid",
		targets: ["Terror of the Demon Lords"],
		prereqs: [
			"A Blood Pact", "A Long Way to Mushrooms", "Back to the Abyss", "Demon in the Rough",
			"Flocked Together", "For Want of a Heart", "Hideous to Behold", "If It Wasn't For Bad Luck",
			"Raiding the Raiders", "Stealing from Sorcere", "The Fetid Wedding", "The Price of an Egg", "Tower of Vengeance"
		],
		note: "Terror of Demogorgon storyline leading into Terror of the Demon Lords."
	},
	{
		id: "waterworks_chain",
		name: "The Waterworks Chain",
		kind: "chain",
		targets: ["Venn's Trail: Venn's Fate"],
		prereqs: ["The Kobold's Den: Rescuing Arlos", "Venn's Trail: Clan Tunnelworm"],
		note: "Sequential Harbor chain with end-of-chain named reward."
	},
	{
		id: "shantokor_chain",
		name: "The Seal of Shan-To-Kor",
		kind: "chain",
		targets: ["Halls of Shan-To-Kor"],
		prereqs: ["The Sacred Helm", "The Cloven-jaw Scourge: Blockade", "The Cloven-jaw Scourge: Caverns of Shaagh"],
		note: "Sequential chain unlocking Halls of Shan-To-Kor and end-chain named reward."
	},
	{
		id: "catacombs_chain",
		name: "The Catacombs Chain",
		kind: "chain",
		targets: ["Endgame: The Archbishop's Fate"],
		prereqs: ["The Friar's Niece", "Return to the Sanctuary", "The Old Archives", "The Crypt of Gerard Dryden", "Setting the Wards: The Lower Cathedral", "Setting the Wards: The Patriarchs' Crypt", "Endgame: Marguerite"],
		note: "Sequential Catacombs story chain with named chain reward."
	},
	{
		id: "sharn_syndicate_chain",
		name: "The Sharn Syndicate",
		kind: "chain",
		targets: ["Come Out and Slay"],
		prereqs: ["Stand Your Ground", "Dirty Laundry", "The Stormreaver Fresco", "The Bookbinder Rescue", "Repossession"],
		note: "Complete the 5 Marketplace Syndicate quests to unlock Come Out and Slay."
	},
	{
		id: "tangleroot_chain",
		name: "Tangleroot Gorge (Splinterskull)",
		kind: "chain",
		targets: ["The Last Move: Yarkuch's Last Stand"],
		prereqs: [
			"First Strike", "The Hobgoblins' Captives", "Yarkuch's War-plans", "Whisperdoom's Spawn",
			"The Deadly Package: The Stronghold Key", "The Deadly Package: Agent of the Darguul",
			"Doom of the Witch-doctor: The Way to Zulkash", "Doom of the Witch-doctor: Zulkash, Herald of Woe",
			"The Last Move: The Way to Yarkuch"
		],
		note: "10-part sequential chain in Tangleroot Gorge with chain end reward."
	},
	{
		id: "deleras_chain",
		name: "Delera's Tomb Chain",
		kind: "chain",
		targets: ["Thrall of the Necromancer"],
		prereqs: ["The Mystery of Delera's Tomb", "The Missing Party", "Free Delera", "Return to Delera's Tomb"],
		note: "Sequential Delera's chain awarding Voice of the Master / Mantle of the Worldshaper."
	},
	{
		id: "sorrowdusk_chain",
		name: "Sorrowdusk Isle (Cult of the Six)",
		kind: "chain",
		targets: ["The Sanctum: Church of the Fury"],
		prereqs: [
			"The Iron Mines: Freeing Achka", "The Iron Mines: Justice for Grust",
			"The Grey Moon's Den: The Trollish Scourge", "The Grey Moon's Den: Extermination",
			"The Temple Outpost: Captives of the Cult", "The Temple Outpost: The Libram of the Six",
			"The Fane of the Six: Cleansing the Temple", "The Fane of the Six: Fall of the Prelate",
			"The Sanctum: Quench the Flames"
		],
		note: "10-part Sorrowdusk chain with chain end reward."
	},
	{
		id: "red_fens_chain",
		name: "The Red Fens",
		kind: "chain",
		targets: ["Into the Deep"],
		prereqs: ["Fathom the Depths", "The Claw of Vulkoor", "The Last Stand"],
		note: "Complete the 3 Red Fens quests to unlock Into the Deep."
	},
	{
		id: "reavers_reach_chain",
		name: "Reaver's Refuge (Stealer of Souls)",
		kind: "chain",
		targets: ["Stealer of Souls"],
		prereqs: ["Enter the Kobold", "Monastery of the Scorpion", "Prey on the Hunter"],
		note: "Complete all 3 flagging quests to enter Stealer of Souls."
	},
	{
		id: "inspired_quarter_chain",
		name: "Path of Inspiration (The Mindsunder)",
		kind: "chain",
		targets: ["The Mindsunder"],
		prereqs: ["The Shipwrecked Spy", "Dream Conspiracy", "Finding the Path", "I Dream of Jeets"],
		note: "Complete the 4 Inspired Quarter quests to unlock The Mindsunder."
	},
	{
		id: "dreaming_dark_chain",
		name: "The Dreaming Dark",
		kind: "chain",
		targets: ["The Dreaming Dark"],
		prereqs: ["Eye of the Titan", "Mining for Ancient Secrets", "Raiding the Giants' Vault", "Reclaiming Memories"],
		note: "Complete the 4 Dreaming Dark quests to unlock the finale."
	},
	{
		id: "wheloon_chain",
		name: "Wheloon Prison",
		kind: "chain",
		targets: ["Through a Mirror Darkly"],
		prereqs: ["Friends in Low Places", "A Lesson in Deception", "Army of Shadow", "The Thrill of the Hunt"],
		note: "Complete the 4 Wheloon Prison quests to unlock Through a Mirror Darkly."
	},
	{
		id: "storm_horns_chain",
		name: "The Storm Horns",
		kind: "chain",
		targets: ["What Goes Up"],
		prereqs: ["A Break In the Ice", "Breaking the Ranks", "Lines of Supply", "The Tracker's Trap"],
		note: "Complete the 4 Storm Horns quests to unlock What Goes Up."
	}
];

const QUEST_CHAIN_BY_ID = new Map();
const QUEST_CHAINS_BY_TARGET = new Map();
const QUEST_CHAINS_BY_MEMBER = new Map();

for(let i = 0; i < QUEST_CHAINS.length; i++)
{
	const ch = QUEST_CHAINS[i];
	QUEST_CHAIN_BY_ID.set(ch.id, ch);
	for(let j = 0; j < ch.targets.length; j++)
	{
		const t = ch.targets[j];
		if(!QUEST_CHAINS_BY_TARGET.has(t)) { QUEST_CHAINS_BY_TARGET.set(t, []); }
		QUEST_CHAINS_BY_TARGET.get(t).push(ch);
		if(!QUEST_CHAINS_BY_MEMBER.has(t)) { QUEST_CHAINS_BY_MEMBER.set(t, []); }
		QUEST_CHAINS_BY_MEMBER.get(t).push(ch);
	}
	for(let j = 0; j < ch.prereqs.length; j++)
	{
		const p = ch.prereqs[j];
		if(!QUEST_CHAINS_BY_MEMBER.has(p)) { QUEST_CHAINS_BY_MEMBER.set(p, []); }
		if(!QUEST_CHAINS_BY_MEMBER.get(p).includes(ch))
		{
			QUEST_CHAINS_BY_MEMBER.get(p).push(ch);
		}
	}
}

/* ---------- Quest Tags Catalog ("What to Expect") ---------- */
const QUEST_TAG_CATALOG = [
	{ name: "Extreme Challenge", cls: "tag_Extreme",    tip: "Official DDO Extreme Challenge warning — likely to contain more difficult and more abundant enemies and traps for its level" },
	{ name: "Often Skipped",     cls: "tag_Skip",       tip: "Commonly skipped in fast TR/leveling routes due to length, mechanics, or XP/effort ratio" },
	{ name: "Dual Entrance",     cls: "tag_Dual",       tip: "Can be started from two drastically different zone entrances / either end (pathfinding checks whichever entrance is closer)" },
	{ name: "Tile Puzzle",       cls: "tag_Puzzle",     tip: "Contains a floor tile, rune wheel, valve, or light-up puzzle" },
	{ name: "Puzzle",            cls: "tag_Puzzle",     tip: "Contains a non-tile puzzle, riddle, cipher, or matching sequence" },
	{ name: "Heavy Swim",        cls: "tag_Swim",       tip: "Mandatory underwater swimming, submerged corridors, or swim checks (bring Underwater Action / Swim)" },
	{ name: "Heavy Traps",       cls: "tag_Traps",      tip: "High density of deadly or random traps (Evasion / Rogue / Artificer strongly helpful)" },
	{ name: "Escort / Protect",  cls: "tag_Escort",     tip: "Requires protecting or escorting an NPC who must survive" },
	{ name: "Failure Mechanic",  cls: "tag_Danger",     tip: "Contains a quest-failure condition (NPC death, killing forbidden enemies/NPCs, or trigger fail)" },
	{ name: "Stealth / No-Kill", cls: "tag_Stealth",    tip: "Involves stealth sections, detection avoidance, or no-kill constraints" },
	{ name: "Platforming",       cls: "tag_Platform",   tip: "Significant jumping, climbing, collapsible floors, or air-jet platforming (Feather Fall helpful)" },
	{ name: "Multi-Player",      cls: "tag_Multi",      tip: "Requires multiple players, hirelings, or pets for simultaneous levers, pressure plates, or split paths" },
	{ name: "Maze / Long",       cls: "tag_Maze",       tip: "Very Long dungeon or complex labyrinth/maze layout" },
	{ name: "Timed",             cls: "tag_Timed",      tip: "Strict quest timer or Challenge countdown" },
	{ name: "Darkness",          cls: "tag_Darkness",   tip: "Pitch-black or heavy darkness zones requiring light sources / torches" }
];
const QUEST_TAG_META_BY_NAME = new Map(QUEST_TAG_CATALOG.map(t => [t.name, t]));

/* ---------- DDO Past Lives Reference Catalog (Heroic, Racial, Iconic, Epic) ---------- */
const PAST_LIVES_CATALOG = {
	heroic: [
		{ id: "h_alchemist",    name: "Alchemist",    max: 3, bonus: "+1 Transmutation DC & +20 Spell Points / stack" },
		{ id: "h_artificer",    name: "Artificer",    max: 3, bonus: "+1 Intelligence Skills & +1 UMD / stack" },
		{ id: "h_barbarian",    name: "Barbarian",    max: 3, bonus: "+10 Hit Points / stack" },
		{ id: "h_bard",         name: "Bard",         max: 3, bonus: "+2 Saves vs. Enchantments & Illusions, +1 Bard Song / stack" },
		{ id: "h_cleric",       name: "Cleric",       max: 3, bonus: "+1 Conjuration DC & +1 Turn Undead / stack" },
		{ id: "h_druid",        name: "Druid",        max: 3, bonus: "+2 to Ability Scores of Summons & Hirelings / stack" },
		{ id: "h_favored_soul", name: "Favored Soul", max: 3, bonus: "+1 Spell Penetration & +20 Spell Points / stack" },
		{ id: "h_fighter",      name: "Fighter",      max: 3, bonus: "+1 Attack Rolls & +1 Tactical Feat DCs / stack" },
		{ id: "h_monk",         name: "Monk",         max: 3, bonus: "+1 Damage Rolls / stack" },
		{ id: "h_paladin",      name: "Paladin",      max: 3, bonus: "+10% Healing Amplification / stack" },
		{ id: "h_ranger",       name: "Ranger",       max: 3, bonus: "+2 Ranged Damage & +2 Elemental Resistance / stack" },
		{ id: "h_rogue",        name: "Rogue",        max: 3, bonus: "+2 Saves vs. Traps & +1 Sneak Attack Damage / stack" },
		{ id: "h_sorcerer",     name: "Sorcerer",     max: 3, bonus: "+1 Evocation DC & +20 Spell Points / stack" },
		{ id: "h_warlock",      name: "Warlock",      max: 3, bonus: "+3 Magical Resistance Rating / stack" },
		{ id: "h_wizard",       name: "Wizard",       max: 3, bonus: "+2 Spell Penetration & +1 Wand/Scroll DC / stack" }
	],
	racial: [
		{ id: "r_aasimar",    name: "Aasimar",    max: 3, bonus: "1: +1 Heal · 2: +1 WIS · 3: +1 Racial AP" },
		{ id: "r_dhampir",    name: "Dhampir",    max: 3, bonus: "1: +1 Hide · 2: +1 STR · 3: +1 Racial AP" },
		{ id: "r_dragonborn", name: "Dragonborn", max: 3, bonus: "1: +1 Spellcraft · 2: +1 CHA · 3: +1 Racial AP" },
		{ id: "r_drow",       name: "Drow",       max: 3, bonus: "1: +1 Search · 2: +1 INT · 3: +1 Racial AP" },
		{ id: "r_dwarf",      name: "Dwarf",      max: 3, bonus: "1: +1 Balance · 2: +1 CON · 3: +1 Racial AP" },
		{ id: "r_eladrin",    name: "Eladrin",    max: 3, bonus: "1: +1 Spellcraft · 2: +1 DEX · 3: +1 Racial AP" },
		{ id: "r_elf",        name: "Elf",        max: 3, bonus: "1: +1 Spot · 2: +1 DEX · 3: +1 Racial AP" },
		{ id: "r_gnome",      name: "Gnome",      max: 3, bonus: "1: +1 UMD · 2: +1 INT · 3: +1 Racial AP" },
		{ id: "r_half_elf",   name: "Half-Elf",   max: 3, bonus: "1: +1 Diplomacy · 2: +1 CHA · 3: +1 Racial AP" },
		{ id: "r_half_orc",   name: "Half-Orc",   max: 3, bonus: "1: +1 Intimidate · 2: +1 STR · 3: +1 Racial AP" },
		{ id: "r_halfling",   name: "Halfling",   max: 3, bonus: "1: +1 Move Silently · 2: +1 DEX · 3: +1 Racial AP" },
		{ id: "r_human",      name: "Human",      max: 3, bonus: "1: +1 Haggle · 2: +1 WIS · 3: +1 Racial AP" },
		{ id: "r_shifter",    name: "Shifter",    max: 3, bonus: "1: +1 Spot · 2: +1 DEX · 3: +1 Racial AP" },
		{ id: "r_tabaxi",     name: "Tabaxi",     max: 3, bonus: "1: +1 Tumble · 2: +1 DEX · 3: +1 Racial AP" },
		{ id: "r_tiefling",   name: "Tiefling",   max: 3, bonus: "1: +1 Spellcraft · 2: +1 CHA · 3: +1 Racial AP" },
		{ id: "r_warforged",  name: "Warforged",  max: 3, bonus: "1: +1 Repair · 2: +1 CON · 3: +1 Racial AP" },
		{ id: "r_wood_elf",   name: "Wood Elf",   max: 3, bonus: "1: +1 Hide · 2: +1 DEX · 3: +1 Racial AP" }
	],
	iconic: [
		{ id: "i_aasimar_scourge",  name: "Aasimar Scourge",      linked_Class: "h_ranger",   max: 3, bonus: "+2% Doublestrike & Stance (+10% Ghost Touch / Undead dmg)" },
		{ id: "i_bladeforged",      name: "Bladeforged",          linked_Class: "h_paladin",  max: 3, bonus: "+5% Fortification & Stance (+10% Repair Amp)" },
		{ id: "i_deep_gnome",       name: "Deep Gnome",           linked_Class: "h_wizard",   max: 3, bonus: "+3 MRR & Stance (+1 Illusion DC / +3 Acid Spell Power)" },
		{ id: "i_dhampir_bargainer",name: "Dhampir Dark Bargainer", linked_Class: "h_warlock", max: 3, bonus: "Dark Pact / Negative passive & Iconic Stance (+1 Warlock PL)" },
		{ id: "i_eladrin_chaos",    name: "Eladrin Chaosmancer",  linked_Class: "h_sorcerer", max: 3, bonus: "Chaos / Wild Magic passive & Iconic Stance (+1 Sorcerer PL)" },
		{ id: "i_morninglord",      name: "Morninglord",          linked_Class: "h_cleric",   max: 3, bonus: "+3 Positive Spell Power & Stance (+5% Light/Positive)" },
		{ id: "i_pdk",              name: "Purple Dragon Knight", linked_Class: "h_fighter",  max: 3, bonus: "+3 PRR & Stance (Sprint Boost)" },
		{ id: "i_razorclaw",        name: "Razorclaw Shifter",    linked_Class: "h_barbarian",max: 3, bonus: "+1 Attack/Damage & Stance (+5% Melee Alacrity)" },
		{ id: "i_shadar_kai",       name: "Shadar-kai",           linked_Class: "h_rogue",    max: 3, bonus: "+1% Dodge & Stance (Incorporeality on low HP)" },
		{ id: "i_tabaxi_trail",     name: "Tabaxi Trailblazer",   linked_Class: "h_monk",     max: 3, bonus: "+1 Reflex Save & Stance (+5% Movement Speed / Trip)" },
		{ id: "i_tiefling_scoundrel", name: "Tiefling Scoundrel", linked_Class: "h_bard",     max: 3, bonus: "+1 Reflex Save & Stance (+10% Movement Speed / Sonic)" }
	],
	epic: [
		{ id: "e_arcane_alacrity",   sphere: "Arcane",  name: "Arcane Alacrity",   max: 3, bonus: "+1 AC & Stance (-3% Spell Cooldown / stack)" },
		{ id: "e_enchant_weapon",    sphere: "Arcane",  name: "Enchant Weapon",    max: 3, bonus: "+1 AC & Stance (+1 Weapon Enchantment / stack)" },
		{ id: "e_energy_criticals",  sphere: "Arcane",  name: "Energy Criticals",  max: 3, bonus: "+1 AC & Stance (+3% Spell Crit Chance / stack)" },
		{ id: "e_eclipse_power",     sphere: "Arcane",  name: "Eclipse Power",     max: 3, bonus: "+1 AC & Stance (+10% Light/Alignment/Void Spell Power / stack)" },
		{ id: "e_power_life_death",  sphere: "Divine",  name: "Power Over Life & Death", max: 3, bonus: "+3 PRR & Stance (+10 Positive/Negative/Repair SP / stack)" },
		{ id: "e_brace",             sphere: "Divine",  name: "Brace",             max: 3, bonus: "+3 PRR & Stance (+1 All Saves / stack)" },
		{ id: "e_block_energy",      sphere: "Divine",  name: "Block Energy",      max: 3, bonus: "+3 PRR & Stance (+10% Elemental Absorption while blocking / stack)" },
		{ id: "e_ancient_blessings", sphere: "Divine",  name: "Ancient Blessings", max: 3, bonus: "+3 PRR & Stance (+5% Healing/Repair/Neg Amp / stack)" },
		{ id: "e_doublestrike",      sphere: "Martial", name: "Doublestrike",      max: 3, bonus: "+2 AC & Stance (+3% Doublestrike / stack)" },
		{ id: "e_skill_mastery",     sphere: "Martial", name: "Skill Mastery",     max: 3, bonus: "+2 AC & Stance (+1 All Skills / stack)" },
		{ id: "e_fortification",     sphere: "Martial", name: "Fortification",     max: 3, bonus: "+2 AC & Stance (+15% Fortification / stack)" },
		{ id: "e_ancient_tactics",   sphere: "Martial", name: "Ancient Tactics",   max: 3, bonus: "+2 AC & Stance (+2 Tactical DCs & +4% Assassinate / stack)" },
		{ id: "e_fast_healing",      sphere: "Primal",  name: "Fast Healing",      max: 3, bonus: "+3 HP (+1/2 lvls) & Stance (Periodic Healing)" },
		{ id: "e_colors_queen",      sphere: "Primal",  name: "Colors of the Queen", max: 3, bonus: "+3 HP (+1/2 lvls) & Stance (Random prismatic proc)" },
		{ id: "e_doubleshot",        sphere: "Primal",  name: "Doubleshot",        max: 3, bonus: "+3 HP (+1/2 lvls) & Stance (+3% Doubleshot / stack)" },
		{ id: "e_ancient_power",     sphere: "Primal",  name: "Ancient Power",     max: 3, bonus: "+3 HP (+1/2 lvls) & Stance (+2 Attack & +2/+4/+6 Dmg)" }
	]
};

/* ---------- DDO Travel Hub / Proximity Mapper ---------- */
const DDO_TRAVEL_HUB_RULES = [
	{ pattern: /sharn|cogs|clifftop|cliffside|alcorin/i,                   hub: "Sharn",                  realm: "Sharn",        overhead: 0.5 },
	{ pattern: /morgrave/i,                                                hub: "Morgrave University",    realm: "Sharn",        overhead: 0.6 },
	{ pattern: /myth drannor/i,                                            hub: "Myth Drannor",           realm: "Forgotten Realms", overhead: 0.6 },
	{ pattern: /darklake|gravenhollow/i,                                   hub: "The Darklake",           realm: "Underdark",    overhead: 0.7 },
	{ pattern: /lamordia/i,                                                hub: "Lamordia",               realm: "Ravenloft",    overhead: 0.6 },
	{ pattern: /barovia/i,                                                 hub: "Barovia (Ravenloft)",    realm: "Ravenloft",    overhead: 0.6 },
	{ pattern: /feywild|wynwood|wild hunt|hut from beyond/i,               hub: "The Feywild",            realm: "Feywild",      overhead: 0.6 },
	{ pattern: /saltmarsh/i,                                               hub: "Saltmarsh",              realm: "Greyhawk",     overhead: 0.6 },
	{ pattern: /isle of dread|tanaroa/i,                                   hub: "Isle of Dread",          realm: "Isle of Dread", overhead: 0.6 },
	{ pattern: /borderlands/i,                                             hub: "Keep on the Borderlands",realm: "Greyhawk",     overhead: 0.5 },
	{ pattern: /temple of elemental evil/i,                                hub: "Temple of Elemental Evil", realm: "Greyhawk",   overhead: 1.0 },
	{ pattern: /gianthold/i,                                               hub: "Gianthold",              realm: "Stormreach",   overhead: 0.7 },
	{ pattern: /orchard|necropolis/i,                                      hub: "Necropolis / Orchard",   realm: "Stormreach",   overhead: 0.6 },
	{ pattern: /delera/i,                                                  hub: "Delera's Graveyard",     realm: "Stormreach",   overhead: 0.5 },
	{ pattern: /three-barrel|smuggler's rest/i,                            hub: "Three-Barrel Cove",      realm: "Stormreach",   overhead: 0.7 },
	{ pattern: /menechtarun|sands/i,                                       hub: "Sands of Menechtarun",   realm: "Stormreach",   overhead: 1.0 },
	{ pattern: /tangleroot/i,                                              hub: "Tangleroot Gorge",       realm: "Stormreach",   overhead: 1.0 },
	{ pattern: /sorrowdusk|black anvil/i,                                  hub: "Sorrowdusk Isle",        realm: "Stormreach",   overhead: 1.1 },
	{ pattern: /red fens/i,                                                hub: "The Red Fens",           realm: "Stormreach",   overhead: 0.9 },
	{ pattern: /threnal/i,                                                 hub: "Ruins of Threnal",       realm: "Stormreach",   overhead: 1.1 },
	{ pattern: /restless isles/i,                                          hub: "Restless Isles",         realm: "Stormreach",   overhead: 1.5 },
	{ pattern: /ataraxia/i,                                                hub: "Ataraxia's Haven",       realm: "Stormreach",   overhead: 1.0 },
	{ pattern: /meridia|vale of twilight/i,                                hub: "Meridia / Vale",         realm: "Stormreach",   overhead: 0.7 },
	{ pattern: /shavarath|amrath|devil battlefield/i,                      hub: "Shavarath (Amrath)",     realm: "Planes",       overhead: 0.8 },
	{ pattern: /reaver's refuge|aussircaex|reynalon|reysalon|eerie forest|soami/i, hub: "Reaver's Refuge", realm: "Stormreach",  overhead: 0.9 },
	{ pattern: /wheloon/i,                                                 hub: "Wheloon",                realm: "Forgotten Realms", overhead: 0.7 },
	{ pattern: /storm horns/i,                                             hub: "Storm Horns",            realm: "Forgotten Realms", overhead: 0.9 },
	{ pattern: /tethyamar/i,                                               hub: "Tethyamar",              realm: "Forgotten Realms", overhead: 0.8 },
	{ pattern: /thunderholme|thunder peaks/i,                              hub: "Thunderholme",           realm: "Forgotten Realms", overhead: 1.0 },
	{ pattern: /underdark|sschindylryn|demonweb/i,                         hub: "Underdark / Demonweb",   realm: "Forgotten Realms", overhead: 1.2 },
	{ pattern: /eveningstar|king's forest|high road/i,                     hub: "Eveningstar",            realm: "Forgotten Realms", overhead: 0.6 },
	{ pattern: /korthos|shipwreck shore/i,                                 hub: "Korthos",                realm: "Korthos",      overhead: 0.5 },
	{ pattern: /inspired quarter|spinner's prison/i,                       hub: "Inspired Quarter",       realm: "Stormreach",   overhead: 0.6 },
	{ pattern: /lordsmarch/i,                                              hub: "Lordsmarch Plaza",       realm: "Stormreach",   overhead: 0.5 },
	{ pattern: /gatekeeper/i,                                              hub: "Gatekeeper's Grove",     realm: "Stormreach",   overhead: 0.5 },
	{ pattern: /catacombs/i,                                               hub: "Marketplace / Catacombs",realm: "Stormreach",   overhead: 0.5 },
	{ pattern: /subterrane/i,                                              hub: "The Subterrane",         realm: "Stormreach",   overhead: 0.9 },
	{ pattern: /steam tunnels|searing heights/i,                           hub: "Marketplace",            realm: "Stormreach",   overhead: 0.5 },
	{ pattern: /cerulean hills|waterworks|harbor|leaky dinghy|wayward lobster/i, hub: "Harbor",           realm: "Stormreach",   overhead: 0.4 },
	{ pattern: /marketplace|hall of heroes|phoenix tavern/i,               hub: "Marketplace",            realm: "Stormreach",   overhead: 0.4 },
	{ pattern: /the twelve/i,                                              hub: "The Twelve",             realm: "Stormreach",   overhead: 0.5 },
	{ pattern: /house cannith|artificer workshops|manufactury|research facility/i, hub: "House Cannith",  realm: "Stormreach",   overhead: 0.5 },
	{ pattern: /house kundarak/i,                                          hub: "House Kundarak",         realm: "Stormreach",   overhead: 0.5 },
	{ pattern: /house jorasco/i,                                           hub: "House Jorasco",          realm: "Stormreach",   overhead: 0.5 },
	{ pattern: /house phiarlan/i,                                          hub: "House Phiarlan",         realm: "Stormreach",   overhead: 0.5 },
	{ pattern: /house deneith/i,                                           hub: "House Deneith",          realm: "Stormreach",   overhead: 0.5 }
];

const _location_Hub_Info_Memo = new Map();
function get_Location_Hub_Info(raw_Location)
{
	const loc = String(raw_Location || "").trim();
	if(!loc || loc === "-" || loc === "Unknown Location")
	{
		return { hub: "Other", realm: "Other", overhead: 0.8 };
	}
	const cached = _location_Hub_Info_Memo.get(loc);
	if(cached) { return cached; }
	for(let i = 0; i < DDO_TRAVEL_HUB_RULES.length; i++)
	{
		if(DDO_TRAVEL_HUB_RULES[i].pattern.test(loc))
		{
			const res = {
				hub: DDO_TRAVEL_HUB_RULES[i].hub,
				realm: DDO_TRAVEL_HUB_RULES[i].realm,
				overhead: DDO_TRAVEL_HUB_RULES[i].overhead
			};
			_location_Hub_Info_Memo.set(loc, res);
			return res;
		}
	}
	const fallback = { hub: loc, realm: "Other", overhead: 0.8 };
	_location_Hub_Info_Memo.set(loc, fallback);
	return fallback;
}

/* ---------- DDO Loading-Zone Travel Graph & Dijkstra Shortest-Path Engine ---------- */
const DDO_TRAVEL_ACCESS_DEFAULTS = {
	guild_Airship: true,
	guild_Airship_Teleporter: true,
	marketplace_D12: true,
	teleport_Spell: true,
	royal_Guard_Mask: true,
	belt_Braided_Beards: true,
	greater_Teleport: true,
	dragonmark_Passage: false,
	key_Eveningstar: true,
	hall_Of_Heroes_Passport: true,
	bottle_Of_Mist: true,
	sharn_Boarding_Pass: true,
	feywild_Tuning_Fork: true,
	saltmarsh_Teleport: true,
	isle_Of_Dread_Teleport: true,
	morgrave_Teleport: true,
	myth_Drannor_Teleport: true,
	lamordia_Teleport: true,
	darklake_Teleport: true
};

// Exact 3-Zone Guild Airship Physics & Hub Service Registry (Trainers, Banks, Shops, Buffs)
const DDO_AIRSHIP_PHYSICS_DEFAULTS = {
	buff_Duration_Hours: 5.0,     // 3.0h to 5.0h in 30-min increments by guild level
	buff_Refresh_Sec: 3,          // Pressing the buff bar right on the Airship arrival deck
	captain_Walk_Sec: 5,          // Walk from deck arrival or below-deck stairs to Airship Captain
	bank_Extra_Loads: 2,          // 1 load down to Cargo/Amenity Deck Banker + 1 load back to Captain deck
	bank_Service_Sec: 18,         // Quick bank deposit/gear swap interaction time
	teleporter_Extra_Loads: 1,    // Third loading zone on Airship for outbound-only Stormreach Teleporter
	teleporter_Walk_Sec: 10       // Walk from arrival point to Airship Stormreach Teleporter
};

const DDO_HUB_SERVICES = {
	"Marketplace":         { has_Trainers: true,  has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 16, bank_Sec: 14, shop_Sec: 10 },
	"Harbor":              { has_Trainers: true,  has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 15, bank_Sec: 14, shop_Sec: 10 },
	"Hall of Heroes":      { has_Trainers: true,  has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 12, bank_Sec: 12, shop_Sec: 10 },
	"Hall of Heroes (FR)": { has_Trainers: true,  has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 12, bank_Sec: 12, shop_Sec: 10 },
	"Eveningstar":         { has_Trainers: true,  has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 16, bank_Sec: 14, shop_Sec: 10 },
	"Sharn":               { has_Trainers: true,  has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 16, bank_Sec: 14, shop_Sec: 10 },
	"Korthos":             { has_Trainers: true,  has_Outdoor_Bank: false, has_Shop: true,  trainer_Sec: 12, bank_Sec: 0,  shop_Sec: 10 },
	"House Kundarak":      { has_Trainers: false, has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 0,  bank_Sec: 12, shop_Sec: 10 },
	"House Phiarlan":      { has_Trainers: true,  has_Outdoor_Bank: false, has_Shop: true,  trainer_Sec: 18, bank_Sec: 0,  shop_Sec: 10 },
	"House Jorasco":       { has_Trainers: true,  has_Outdoor_Bank: false, has_Shop: true,  trainer_Sec: 18, bank_Sec: 0,  shop_Sec: 10 },
	"House Deneith":       { has_Trainers: true,  has_Outdoor_Bank: false, has_Shop: true,  trainer_Sec: 18, bank_Sec: 0,  shop_Sec: 10 },
	"House Cannith":       { has_Trainers: false, has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 0,  bank_Sec: 14, shop_Sec: 10 },
	"The Twelve":          { has_Trainers: false, has_Outdoor_Bank: false, has_Shop: true,  trainer_Sec: 0,  bank_Sec: 0,  shop_Sec: 12 },
	"Gatekeeper's Grove":  { has_Trainers: false, has_Outdoor_Bank: false, has_Shop: true,  trainer_Sec: 0,  bank_Sec: 0,  shop_Sec: 12 },
	"Lordsmarch Plaza":    { has_Trainers: false, has_Outdoor_Bank: false, has_Shop: true,  trainer_Sec: 0,  bank_Sec: 0,  shop_Sec: 12 },
	"Gianthold":           { has_Trainers: false, has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 0,  bank_Sec: 14, shop_Sec: 10 },
	"Meridia":             { has_Trainers: false, has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 0,  bank_Sec: 14, shop_Sec: 10 },
	"The Necropolis":      { has_Trainers: false, has_Outdoor_Bank: false, has_Shop: true,  trainer_Sec: 0,  bank_Sec: 0,  shop_Sec: 12 },
	"Barovia":             { has_Trainers: false, has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 0,  bank_Sec: 14, shop_Sec: 10 },
	"The Feywild":         { has_Trainers: false, has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 0,  bank_Sec: 14, shop_Sec: 10 },
	"Saltmarsh":           { has_Trainers: false, has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 0,  bank_Sec: 14, shop_Sec: 10 },
	"Isle of Dread":       { has_Trainers: false, has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 0,  bank_Sec: 14, shop_Sec: 10 },
	"Morgrave University": { has_Trainers: false, has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 0,  bank_Sec: 14, shop_Sec: 10 },
	"Myth Drannor":        { has_Trainers: false, has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 0,  bank_Sec: 14, shop_Sec: 10 },
	"Lamordia":            { has_Trainers: false, has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 0,  bank_Sec: 14, shop_Sec: 10 },
	"The Darklake":        { has_Trainers: false, has_Outdoor_Bank: true,  has_Shop: true,  trainer_Sec: 0,  bank_Sec: 14, shop_Sec: 10 },
	"Three-Barrel Cove":   { has_Trainers: false, has_Outdoor_Bank: false, has_Shop: true,  trainer_Sec: 0,  bank_Sec: 0,  shop_Sec: 14 },
	"Ataraxia's Haven":    { has_Trainers: false, has_Outdoor_Bank: false, has_Shop: true,  trainer_Sec: 0,  bank_Sec: 0,  shop_Sec: 14 },
	"Reaver's Refuge":     { has_Trainers: false, has_Outdoor_Bank: false, has_Shop: true,  trainer_Sec: 0,  bank_Sec: 0,  shop_Sec: 14 },
	"Shavarath (Amrath)":  { has_Trainers: false, has_Outdoor_Bank: false, has_Shop: true,  trainer_Sec: 0,  bank_Sec: 0,  shop_Sec: 14 },
	"__Guild_Airship__":   { has_Trainers: false, has_Outdoor_Bank: false, has_Cargo_Bank: true, has_Shop: true, has_Buffs: true, trainer_Sec: 0, bank_Sec: 18, shop_Sec: 12 }
};

function get_Hub_Service_Capabilities(hub_Name)
{
	const h = String(hub_Name || "").trim();
	const base = DDO_HUB_SERVICES[h] || { has_Trainers: false, has_Outdoor_Bank: false, has_Shop: true, trainer_Sec: 0, bank_Sec: 0, shop_Sec: 16 };
	return Object.assign({
		has_Airship_Tower: DDO_AIRSHIP_TOWER_DEPARTURE_NODES.includes(h),
		has_Stormreach_Teleporter: DDO_STORMREACH_TELEPORTER_NODES.includes(h)
	}, base);
}

function get_Character_Class_Teleport_Capabilities(classes_Arr)
{
	let wiz_Lvl = 0;
	let sorc_Lvl = 0;
	const parts = [];
	if(Array.isArray(classes_Arr))
	{
		for(let i = 0; i < classes_Arr.length; i++)
		{
			const c = classes_Arr[i];
			if(!c) { continue; }
			const nm = String(c.name || c.class_name || c.class || "").trim();
			const lv = Math.max(0, Number(c.level || 0));
			if(!nm || lv <= 0) { continue; }
			parts.push(nm + " " + lv);
			if(/^wizard$/i.test(nm)) { wiz_Lvl = Math.max(wiz_Lvl, lv); }
			else if(/^sorcerer$/i.test(nm)) { sorc_Lvl = Math.max(sorc_Lvl, lv); }
		}
	}
	const can_TP = (wiz_Lvl >= 9) || (sorc_Lvl >= 10);
	const can_GTP = (wiz_Lvl >= 13) || (sorc_Lvl >= 14);
	return {
		can_Cast_Teleport: can_TP,
		can_Cast_Greater_Teleport: can_GTP,
		wizard_Level: wiz_Lvl,
		sorcerer_Level: sorc_Lvl,
		class_Summary: parts.join(" / ")
	};
}

function resolve_Effective_Travel_Access_Config(raw_Cfg, effective_Level = 1, char_Classes = [])
{
	const raw = Object.assign({}, DDO_TRAVEL_ACCESS_DEFAULTS, raw_Cfg || {});
	const lvl = Math.max(1, Number(effective_Level || 1));
	const cls = get_Character_Class_Teleport_Capabilities(char_Classes);
	const eff = Object.assign({}, raw);

	const locked_By_Level = [];
	const auto_By_Class = [];

	// Teleport (ML 7 default unlock via scrolls/UMD, or native Wizard 9+ / Sorcerer 10+)
	if(cls.can_Cast_Teleport)
	{
		eff.teleport_Spell = true;
		auto_By_Class.push("Teleport");
	}
	else if(raw.teleport_Spell && lvl < 7)
	{
		eff.teleport_Spell = false;
		locked_By_Level.push("Teleport (L7)");
	}

	// Royal Guard Mask (ML 11, 1/rest)
	if(raw.royal_Guard_Mask && lvl < 11)
	{
		eff.royal_Guard_Mask = false;
		locked_By_Level.push("Royal Guard Mask (L11)");
	}

	// Belt of Braided Beards (ML 26, 3/rest)
	if(raw.belt_Braided_Beards && lvl < 26)
	{
		eff.belt_Braided_Beards = false;
		locked_By_Level.push("Belt of Braided Beards (L26)");
	}

	// Greater Teleport (ML 11 default unlock, or native Wizard 13+ / Sorcerer 14+)
	if(cls.can_Cast_Greater_Teleport)
	{
		eff.greater_Teleport = true;
		auto_By_Class.push("Greater Teleport");
	}
	else if(raw.greater_Teleport && lvl < 11)
	{
		eff.greater_Teleport = false;
		locked_By_Level.push("Greater Teleport (L11)");
	}

	eff._meta = {
		effective_Level: lvl,
		class_Cap: cls,
		locked_By_Level: locked_By_Level,
		auto_By_Class: auto_By_Class
	};
	return eff;
}

const DDO_STORMREACH_TELEPORTER_NODES = [
	"Marketplace", "House Phiarlan", "House Jorasco", "House Kundarak",
	"House Deneith", "House Cannith", "The Twelve", "Hall of Heroes",
	"Gatekeeper's Grove"
];

const DDO_AIRSHIP_TOWER_DEPARTURE_NODES = [
	"Harbor", "Marketplace", "House Phiarlan", "House Jorasco", "House Kundarak",
	"House Deneith", "The Twelve", "Gatekeeper's Grove", "Hall of Heroes", "Sharn",
	"Gianthold", "Sands of Menechtarun",
	"Three-Barrel Cove", "Ataraxia's Haven", "Shavarath (Amrath)"
];

const DDO_AIRSHIP_DESTINATION_NODES = [
	"Harbor", "Marketplace", "House Phiarlan", "House Jorasco", "House Kundarak",
	"House Deneith", "House Cannith", "The Twelve", "Gatekeeper's Grove", "Hall of Heroes",
	"Gianthold", "Sands of Menechtarun", "Meridia", "Shavarath (Amrath)",
	"Three-Barrel Cove", "Ataraxia's Haven", "The Necropolis", "Korthos", "Sharn",
	"Restless Isles", "Reaver's Refuge"
];

const DDO_TELEPORT_SPELL_DESTINATIONS = [
	"Harbor", "Marketplace", "House Phiarlan", "House Jorasco", "House Kundarak",
	"House Deneith", "House Cannith", "The Twelve", "Gatekeeper's Grove", "The Necropolis", "Meridia"
];

// Greater Teleport has its own separate in-game destination list (verified from DDO .dat):
// Gianthold, Zawabi's Refuge (Sands), Upper Necropolis / Orchard, Restless Isles (+ Twilight Forge), Meridia, & Portable Hole.
// It does NOT cover Stormreach wards (Marketplace, Harbor, Houses, The Twelve, Gatekeeper's Grove)!
const DDO_GREATER_TELEPORT_DESTINATIONS = [
	"Gianthold", "Sands of Menechtarun", "The Necropolis",
	"Orchard of the Macabre", "Restless Isles", "Meridia"
];
const DDO_GREATER_TELEPORT_EXTRA_DESTINATIONS = DDO_GREATER_TELEPORT_DESTINATIONS;

// Base walking/gate loading-zone connections (bidirectional unless directed: true)
const DDO_TRAVEL_BASE_EDGES = [
	["Harbor", "Marketplace"],
	["Harbor", "Waterworks"],
	["Harbor", "Inspired Quarter"],
	["Harbor", "Spinner's Prison"],
	["Harbor", "Hut from Beyond"],
	["Harbor", "Cerulean Hills"],
	["Harbor", "Three-Barrel Cove"],
	["Harbor", "Ataraxia's Haven"],
	["Harbor", "Lordsmarch Plaza"],
	["Harbor", "Gatekeeper's Grove"],
	["Harbor", "Korthos"],
	["Harbor", "Isle of Dread"],
	["Harbor", "Sharn"],
	["Harbor", "Sharn Cliffside Docks"],
	["Korthos", "Korthos Island"],
	["Marketplace", "Hall of Heroes"],
	["Marketplace", "The Catacombs"],
	["Marketplace", "House Cannith"],
	["Marketplace", "Steam Tunnels"],
	["Marketplace", "The Subterrane"],
	["Marketplace", "Searing Heights"],
	["Marketplace", "Lordsmarch Plaza"],
	["Marketplace", "Lordsmarch Bank"],
	["Marketplace", "The Twelve"],
	["Marketplace", "House Phiarlan"],
	["Marketplace", "House Jorasco"],
	["Marketplace", "House Kundarak"],
	["Marketplace", "House Deneith"],
	["Marketplace", "Gianthold"],
	["Marketplace", "Sands of Menechtarun"],
	["Marketplace", "Restless Isles"],
	["Marketplace", "Reaver's Refuge"],
	["The Twelve", "Tower of the Twelve"],
	["The Twelve", "Lordsmarch Plaza"],
	["The Twelve", "Meridia"],
	["The Twelve", "Shavarath (Amrath)"],
	["The Twelve", "Sharn"],
	["Meridia", "Vale of Twilight"],
	["House Phiarlan", "The Necropolis"],
	["The Necropolis", "Orchard of the Macabre"],
	["House Phiarlan", "Tangleroot Gorge"],
	["House Phiarlan", "Ruins of Threnal"],
	["House Jorasco", "Delera's Graveyard"],
	["House Jorasco", "Barovia"],
	["House Jorasco", "Lamordia"],
	["House Kundarak", "The Red Fens"],
	["House Kundarak", "Black Anvil Forest"],
	["House Kundarak", "Ataraxia's Haven"],
	["House Deneith", "Sorrowdusk Isle"],
	["House Deneith", "Searing Heights"],
	["House Deneith", "Ataraxia's Haven"],
	["House Deneith", "Three-Barrel Cove"],
	["Gatekeeper's Grove", "House Cannith"],
	["Gatekeeper's Grove", "The Twelve"],
	["Gatekeeper's Grove", "Keep on the Borderlands"],
	["Gatekeeper's Grove", "Temple of Elemental Evil"],
	["Gatekeeper's Grove", "Cerulean Hills"],
	["Gatekeeper's Grove", "Saltmarsh"],
	["Gatekeeper's Grove", "Myth Drannor"],
	["Gatekeeper's Grove", "The Darklake"],
	["Gatekeeper's Grove", "Wheloon"],
	["Reaver's Refuge", "Aussircaex's Valley"],
	["Reaver's Refuge", "Eerie Forest"],
	["Reaver's Refuge", "Mount Reysalon"],
	["Reaver's Refuge", "Soami Gardens"],
	["Sharn", "Sharn Cliffside Docks"],
	["Sharn", "The Cogs"],
	["Sharn", "Morgrave University"],
	["Hut from Beyond", "The Feywild"],
	["Hut from Beyond", "Court of the Wild Hunt"],
	["The Feywild", "Court of the Wild Hunt"],
	["Hall of Heroes", "Hall of Heroes (FR)"],
	["Hall of Heroes", "Eveningstar"],
	["Hall of Heroes", "Eveningstar Cavern"],
	["Hall of Heroes (FR)", "Eveningstar"],
	["Hall of Heroes (FR)", "Eveningstar Cavern"],
	["Spinner's Prison", "Eveningstar Cavern"],
	["Eveningstar", "Eveningstar Cavern"],
	["Eveningstar", "King's Forest"],
	["Eveningstar", "The High Road"],
	["Eveningstar", "Wheloon"],
	["Eveningstar", "Storm Horns"],
	["Eveningstar", "Tethyamar"],
	["Eveningstar", "Thunderholme"],
	["Eveningstar", "Myth Drannor"],
	["Eveningstar Cavern", "The Underdark"],
	["Eveningstar Cavern", "The Demonweb"],
	["The Underdark", "Sschindylryn"],
	["Sschindylryn", "The Demonweb"],
	["The Underdark", "The Darklake"]
];

const DDO_TRAVEL_NODE_RULES = [
	{ pattern: /\b(daedalean|stormglory|windspyre|volant)\b|guild airship/i, node: "__Guild_Airship__" },
	{ pattern: /aussircaex/i,                              node: "Aussircaex's Valley" },
	{ pattern: /eerie forest/i,                            node: "Eerie Forest" },
	{ pattern: /mount reysalon/i,                          node: "Mount Reysalon" },
	{ pattern: /soami gardens/i,                           node: "Soami Gardens" },
	{ pattern: /reaver's refuge/i,                         node: "Reaver's Refuge" },
	{ pattern: /morgrave/i,                                node: "Morgrave University" },
	{ pattern: /cogs|alcorin/i,                            node: "The Cogs" },
	{ pattern: /cliffside\s*docks/i,                       node: "Sharn Cliffside Docks" },
	{ pattern: /sharn|clifftop|cliffside/i,                node: "Sharn" },
	{ pattern: /myth drannor/i,                            node: "Myth Drannor" },
	{ pattern: /darklake|gravenhollow/i,                   node: "The Darklake" },
	{ pattern: /lamordia/i,                                node: "Lamordia" },
	{ pattern: /barovia/i,                                 node: "Barovia" },
	{ pattern: /court of the wild hunt/i,                  node: "Court of the Wild Hunt" },
	{ pattern: /feywild|wynwood/i,                         node: "The Feywild" },
	{ pattern: /hut from beyond/i,                         node: "Hut from Beyond" },
	{ pattern: /saltmarsh/i,                               node: "Saltmarsh" },
	{ pattern: /isle of dread|tanaroa/i,                   node: "Isle of Dread" },
	{ pattern: /borderlands/i,                             node: "Keep on the Borderlands" },
	{ pattern: /temple of elemental evil/i,                node: "Temple of Elemental Evil" },
	{ pattern: /gianthold/i,                               node: "Gianthold" },
	{ pattern: /orchard/i,                                 node: "Orchard of the Macabre" },
	{ pattern: /necropolis/i,                              node: "The Necropolis" },
	{ pattern: /delera/i,                                  node: "Delera's Graveyard" },
	{ pattern: /three-barrel|smuggler's rest/i,            node: "Three-Barrel Cove" },
	{ pattern: /menechtarun|sands/i,                       node: "Sands of Menechtarun" },
	{ pattern: /tangleroot/i,                              node: "Tangleroot Gorge" },
	{ pattern: /sorrowdusk/i,                              node: "Sorrowdusk Isle" },
	{ pattern: /black anvil/i,                             node: "Black Anvil Forest" },
	{ pattern: /red fens/i,                                node: "The Red Fens" },
	{ pattern: /threnal/i,                                 node: "Ruins of Threnal" },
	{ pattern: /restless isles/i,                          node: "Restless Isles" },
	{ pattern: /ataraxia/i,                                node: "Ataraxia's Haven" },
	{ pattern: /vale of twilight/i,                        node: "Vale of Twilight" },
	{ pattern: /meridia/i,                                 node: "Meridia" },
	{ pattern: /shavarath|amrath|devil battlefield/i,      node: "Shavarath (Amrath)" },
	{ pattern: /sschindylryn/i,                            node: "Sschindylryn" },
	{ pattern: /demonweb/i,                                node: "The Demonweb" },
	{ pattern: /underdark/i,                               node: "The Underdark" },
	{ pattern: /wheloon/i,                                 node: "Wheloon" },
	{ pattern: /storm horns/i,                             node: "Storm Horns" },
	{ pattern: /tethyamar/i,                               node: "Tethyamar" },
	{ pattern: /thunderholme|thunder peaks/i,              node: "Thunderholme" },
	{ pattern: /king's forest/i,                           node: "King's Forest" },
	{ pattern: /high road/i,                               node: "The High Road" },
	{ pattern: /eveningstar.*cavern|cavern/i,              node: "Eveningstar Cavern" },
	{ pattern: /eveningstar/i,                             node: "Eveningstar" },
	{ pattern: /spinner's prison/i,                        node: "Spinner's Prison" },
	{ pattern: /inspired quarter/i,                        node: "Inspired Quarter" },
	{ pattern: /waterworks/i,                              node: "Waterworks" },
	{ pattern: /cerulean hills/i,                          node: "Cerulean Hills" },
	{ pattern: /lordsmarch\s*bank/i,                       node: "Lordsmarch Bank" },
	{ pattern: /lordsmarch/i,                              node: "Lordsmarch Plaza" },
	{ pattern: /gatekeeper/i,                              node: "Gatekeeper's Grove" },
	{ pattern: /catacombs/i,                               node: "The Catacombs" },
	{ pattern: /subterrane/i,                              node: "The Subterrane" },
	{ pattern: /steam tunnels/i,                           node: "Steam Tunnels" },
	{ pattern: /searing heights/i,                         node: "Searing Heights" },
	{ pattern: /hall of heroes/i,                          node: "Hall of Heroes" },
	{ pattern: /tower of the twelve|the twelve.*tower/i,   node: "Tower of the Twelve" },
	{ pattern: /the twelve/i,                              node: "The Twelve" },
	{ pattern: /korthos island|shipwreck shore/i,          node: "Korthos Island" },
	{ pattern: /korthos/i,                                 node: "Korthos" },
	{ pattern: /house cannith|artificer workshops|manufactury|research facility/i, node: "House Cannith" },
	{ pattern: /house kundarak/i,                          node: "House Kundarak" },
	{ pattern: /house jorasco/i,                           node: "House Jorasco" },
	{ pattern: /house phiarlan/i,                          node: "House Phiarlan" },
	{ pattern: /house deneith/i,                           node: "House Deneith" },
	{ pattern: /harbor/i,                                  node: "Harbor" },
	{ pattern: /marketplace/i,                             node: "Marketplace" }
];

function map_Single_Segment_To_Travel_Node(seg_Str)
{
	const clean = String(seg_Str || "").trim();
	if(!clean || clean === "-" || clean === "Unknown Location") { return ""; }
	for(let i = 0; i < DDO_TRAVEL_NODE_RULES.length; i++)
	{
		if(DDO_TRAVEL_NODE_RULES[i].pattern.test(clean))
		{
			return DDO_TRAVEL_NODE_RULES[i].node;
		}
	}
	return "";
}

const _location_Travel_Nodes_Memo = new Map();
function get_Travel_Nodes_For_Location(raw_Location)
{
	const loc = String(raw_Location || "").trim();
	if(!loc || loc === "-" || loc === "Unknown Location") { return []; }
	const cached = _location_Travel_Nodes_Memo.get(loc);
	if(cached) { return cached; }
	let out = [];
	// If this is a dual-entrance location (has '/' outside parenthesized multi-hub prefixes), return BOTH destination nodes
	if(loc.includes("/") && !loc.startsWith("("))
	{
		const parts = loc.split("/");
		const nodes = [];
		for(let i = 0; i < parts.length; i++)
		{
			const n = map_Single_Segment_To_Travel_Node(parts[i]);
			if(n && !nodes.includes(n)) { nodes.push(n); }
		}
		if(nodes.length > 0)
		{
			_location_Travel_Nodes_Memo.set(loc, nodes);
			return nodes;
		}
	}
	// Otherwise resolve the destination zone (last segment after ' - ' if present, else whole string)
	const segs = loc.split(" - ");
	for(let i = segs.length - 1; i >= 0; i--)
	{
		const n = map_Single_Segment_To_Travel_Node(segs[i]);
		if(n)
		{
			out = [n];
			_location_Travel_Nodes_Memo.set(loc, out);
			return out;
		}
	}
	const fallback = map_Single_Segment_To_Travel_Node(loc);
	out = fallback ? [fallback] : [];
	_location_Travel_Nodes_Memo.set(loc, out);
	return out;
}

const DDO_PROXIMITY_TIME_DEFAULTS = {
	min_Per_Load: 0.15,
	walk_Extra_Min: 0.15,
	recall_Overhead_Sec: 6,
	teleport_Overhead_Sec: 6,
	teleport_Mishap_Pct: 3,
	hall_Of_Heroes_Overhead_Sec: 25
};

function get_Teleport_Mishap_Multiplier(rules)
{
	const raw = (rules && rules.teleport_Mishap_Pct !== undefined)
		? Number(rules.teleport_Mishap_Pct)
		: DDO_PROXIMITY_TIME_DEFAULTS.teleport_Mishap_Pct;
	const pct = Number.isFinite(raw) ? Math.max(0, Math.min(20, raw)) : 3;
	const p = pct / 100.0;
	return 1.0 + (p / Math.max(0.01, 1.0 - p));
}

const DDO_TRAVEL_METHOD_LABELS = {
	stormreach_Teleporter: "Stormreach Teleporter",
	airship_Board: "Guild Airship (Board Tower)",
	airship_Navigate: "Guild Airship (Navigator)",
	teleport_Spell: "Teleport Spell / Scrolls (ML 7)",
	royal_Guard_Mask: "Royal Guard Mask (ML 11, 1/rest)",
	belt_Braided_Beards: "Belt of Braided Beards (ML 26, 3/rest)",
	dragonmark_Passage: "Dragonmark of Passage (Teleport)",
	greater_Teleport: "Greater Teleport (ML 11)",
	marketplace_D12: "Marketplace D12 (ML 1)",
	key_Eveningstar: "Key to Eveningstar",
	hall_Of_Heroes_Passport: "Hall of Heroes Passport (Logout)",
	expansion_Teleport: "Expansion Teleport Items"
};

function format_Travel_Node_Display_Name(node)
{
	if(node === "__Guild_Airship__") { return "Guild Airship"; }
	return String(node || "");
}

function make_Directed_Travel_Edge_Key(from_Node, to_Node)
{
	return "dir::" + from_Node + "->" + to_Node;
}

function make_Undirected_Travel_Edge_Key(a, b)
{
	return "bidir::" + (String(a) < String(b) ? (a + "<->" + b) : (b + "<->" + a));
}

function get_All_Known_Travel_Nodes()
{
	const set = new Set(["__Guild_Airship__"]);
	for(let i = 0; i < DDO_TRAVEL_BASE_EDGES.length; i++)
	{
		set.add(DDO_TRAVEL_BASE_EDGES[i][0]);
		set.add(DDO_TRAVEL_BASE_EDGES[i][1]);
	}
	for(let i = 0; i < DDO_TRAVEL_NODE_RULES.length; i++)
	{
		set.add(DDO_TRAVEL_NODE_RULES[i].node);
	}
	return Array.from(set).sort((a, b) => format_Travel_Node_Display_Name(a).localeCompare(format_Travel_Node_Display_Name(b)));
}

function get_Effective_Method_Cost(method_Key, default_Val, travel_Map)
{
	const mc = travel_Map && travel_Map.method_Costs ? travel_Map.method_Costs : null;
	if(mc && mc[method_Key] !== undefined && mc[method_Key] !== null && mc[method_Key] !== "")
	{
		const v = Number(mc[method_Key]);
		if(Number.isFinite(v) && v >= 0) { return v; }
	}
	return default_Val;
}

function get_Override_Minutes_For_Edge(from_Node, to_Node, travel_Map)
{
	const ov = travel_Map && travel_Map.edge_Overrides ? travel_Map.edge_Overrides : null;
	if(!ov) { return null; }
	const dir_K = make_Directed_Travel_Edge_Key(from_Node, to_Node);
	if(ov[dir_K] && Number.isFinite(Number(ov[dir_K].minutes)) && Number(ov[dir_K].minutes) >= 0)
	{
		return { minutes: Number(ov[dir_K].minutes), entry: ov[dir_K], key: dir_K, is_Directed: true };
	}
	const bi_K = make_Undirected_Travel_Edge_Key(from_Node, to_Node);
	if(ov[bi_K] && Number.isFinite(Number(ov[bi_K].minutes)) && Number(ov[bi_K].minutes) >= 0)
	{
		return { minutes: Number(ov[bi_K].minutes), entry: ov[bi_K], key: bi_K, is_Directed: false };
	}
	return null;
}

function detect_Teleport_Method_For_Destination(dest_Node, access_Cfg)
{
	if(!dest_Node || dest_Node === "__Guild_Airship__") { return null; }
	const cfg = Object.assign({}, DDO_TRAVEL_ACCESS_DEFAULTS, access_Cfg || {});
	const candidates = [];
	const exp_Map = [
		{ key: "marketplace_D12", nodes: ["Marketplace"], label: "Marketplace D12" },
		{ key: "key_Eveningstar", nodes: ["Eveningstar"], label: "Key to Eveningstar" },
		{ key: "hall_Of_Heroes_Passport", nodes: ["Hall of Heroes"], label: "Hall of Heroes Passport" },
		{ key: "bottle_Of_Mist", nodes: ["Barovia"], label: "Bottle of Mist" },
		{ key: "sharn_Boarding_Pass", nodes: ["Sharn"], label: "Sharn Boarding Pass" },
		{ key: "feywild_Tuning_Fork", nodes: ["The Feywild"], label: "Feywild Tuning Fork" },
		{ key: "saltmarsh_Teleport", nodes: ["Saltmarsh"], label: "Saltmarsh Teleport" },
		{ key: "isle_Of_Dread_Teleport", nodes: ["Isle of Dread"], label: "Isle of Dread Teleport" },
		{ key: "morgrave_Teleport", nodes: ["Morgrave University"], label: "Morgrave Teleport" },
		{ key: "myth_Drannor_Teleport", nodes: ["Myth Drannor"], label: "Myth Drannor Teleport" },
		{ key: "lamordia_Teleport", nodes: ["Lamordia"], label: "Lamordia Teleport" },
		{ key: "darklake_Teleport", nodes: ["The Darklake"], label: "Darklake Teleport" },
		{ key: "teleport_Spell", nodes: DDO_TELEPORT_SPELL_DESTINATIONS, label: "Teleport" },
		{ key: "belt_Braided_Beards", nodes: DDO_TELEPORT_SPELL_DESTINATIONS, label: "Belt of Braided Beards" },
		{ key: "royal_Guard_Mask", nodes: DDO_TELEPORT_SPELL_DESTINATIONS, label: "Royal Guard Mask" },
		{ key: "dragonmark_Passage", nodes: DDO_TELEPORT_SPELL_DESTINATIONS, label: "Dragonmark Teleport" },
		{ key: "greater_Teleport", nodes: DDO_GREATER_TELEPORT_DESTINATIONS, label: "Greater Teleport" }
	];
	for(let i = 0; i < exp_Map.length; i++)
	{
		if(exp_Map[i].nodes.includes(dest_Node))
		{
			candidates.push({ label: exp_Map[i].label, enabled: Boolean(cfg[exp_Map[i].key]) });
		}
	}
	if(candidates.length === 0) { return null; }
	const enabled_Match = candidates.find(c => c.enabled);
	return enabled_Match ? enabled_Match.label : candidates[0].label;
}

function find_Direct_Travel_Edge_Info(from_Node, to_Node, access_Cfg, time_Rules, travel_Map)
{
	if(!from_Node || !to_Node || from_Node === to_Node) { return null; }
	const cfg = Object.assign({}, DDO_TRAVEL_ACCESS_DEFAULTS, access_Cfg || {});
	const rules = Object.assign({}, DDO_PROXIMITY_TIME_DEFAULTS, time_Rules || {});
	const min_Per_Load = Math.max(0, Number(rules.min_Per_Load));
	const walk_Extra_Min = Math.max(0, Number(rules.walk_Extra_Min));
	const dir_Key = make_Directed_Travel_Edge_Key(from_Node, to_Node);
	const bidir_Key = make_Undirected_Travel_Edge_Key(from_Node, to_Node);

	// 1. Base walk/gate edges
	for(let i = 0; i < DDO_TRAVEL_BASE_EDGES.length; i++)
	{
		const a = DDO_TRAVEL_BASE_EDGES[i][0];
		const b = DDO_TRAVEL_BASE_EDGES[i][1];
		if((a === from_Node && b === to_Node) || (b === from_Node && a === to_Node))
		{
			return {
				kind: "walk",
				label: "walk/gate",
				default_Min: Number((min_Per_Load + walk_Extra_Min).toFixed(2)),
				dir_Key: dir_Key,
				bidir_Key: bidir_Key
			};
		}
	}
	// 2. Guild Airship boarding / disembarking
	if(to_Node === "__Guild_Airship__" && DDO_AIRSHIP_TOWER_DEPARTURE_NODES.includes(from_Node))
	{
		return {
			kind: "airship_board",
			label: "Airship Tower",
			default_Min: Number(get_Effective_Method_Cost("airship_Board", min_Per_Load, travel_Map).toFixed(2)),
			dir_Key: dir_Key,
			bidir_Key: bidir_Key
		};
	}
	if(from_Node === "__Guild_Airship__" && DDO_AIRSHIP_DESTINATION_NODES.includes(to_Node))
	{
		return {
			kind: "airship_nav",
			label: "Guild Airship",
			default_Min: Number(get_Effective_Method_Cost("airship_Navigate", min_Per_Load, travel_Map).toFixed(2)),
			dir_Key: dir_Key,
			bidir_Key: bidir_Key
		};
	}
	// 3. Stormreach public teleporters (always available in-game between Stormreach wards)
	if(DDO_STORMREACH_TELEPORTER_NODES.includes(from_Node) && DDO_STORMREACH_TELEPORTER_NODES.includes(to_Node))
	{
		return {
			kind: "teleporter",
			label: "Stormreach Teleporter",
			default_Min: Number(get_Effective_Method_Cost("stormreach_Teleporter", min_Per_Load, travel_Map).toFixed(2)),
			dir_Key: dir_Key,
			bidir_Key: bidir_Key
		};
	}
	// 4. Custom user edges
	const custom_List = travel_Map && Array.isArray(travel_Map.custom_Edges) ? travel_Map.custom_Edges : [];
	for(let i = 0; i < custom_List.length; i++)
	{
		const ce = custom_List[i];
		if((ce.from === from_Node && ce.to === to_Node) || (ce.bidirectional !== false && ce.to === from_Node && ce.from === to_Node))
		{
			return {
				kind: "custom",
				label: ce.label || "Custom",
				default_Min: Number(Math.max(0, Number(ce.minutes || 0)).toFixed(2)),
				dir_Key: dir_Key,
				bidir_Key: bidir_Key,
				custom_Index: i
			};
		}
	}
	return null;
}

function get_All_Editable_Travel_Edges(access_Cfg, time_Rules, travel_Map)
{
	const rules = Object.assign({}, DDO_PROXIMITY_TIME_DEFAULTS, time_Rules || {});
	const min_Per_Load = Math.max(0, Number(rules.min_Per_Load));
	const walk_Extra_Min = Math.max(0, Number(rules.walk_Extra_Min));
	const ov = (travel_Map && travel_Map.edge_Overrides) ? travel_Map.edge_Overrides : {};
	const rows = [];
	const seen_Keys = new Set();

	const push_Pair = (from, to, kind, default_Min, directed_Only = false, custom_Idx = -1, label = "") =>
	{
		const bi_K = make_Undirected_Travel_Edge_Key(from, to);
		const dir_Fwd = make_Directed_Travel_Edge_Key(from, to);
		const dir_Rev = make_Directed_Travel_Edge_Key(to, from);
		const has_Split = directed_Only || Boolean(ov[dir_Fwd] || ov[dir_Rev]);
		if(has_Split)
		{
			const add_One_Dir = (u, v, dk) =>
			{
				if(seen_Keys.has(dk)) { return; }
				seen_Keys.add(dk);
				const rec = ov[dk] || (!directed_Only ? ov[bi_K] : null);
				rows.push({
					key: dk,
					bidir_Key: bi_K,
					from: u,
					to: v,
					directed: true,
					kind: kind,
					label: label,
					custom_Index: custom_Idx,
					default_Min: Number(default_Min.toFixed(2)),
					minutes: rec ? Number(rec.minutes) : Number(default_Min.toFixed(2)),
					source: rec ? (rec.source || "manual") : "default",
					samples: rec ? Number(rec.samples || 0) : 0,
					locked: Boolean(rec && rec.locked)
				});
			};
			add_One_Dir(from, to, dir_Fwd);
			if(!directed_Only) { add_One_Dir(to, from, dir_Rev); }
		}
		else
		{
			if(seen_Keys.has(bi_K)) { return; }
			seen_Keys.add(bi_K);
			const rec = ov[bi_K];
			rows.push({
				key: bi_K,
				bidir_Key: bi_K,
				from: from,
				to: to,
				directed: false,
				kind: kind,
				label: label,
				custom_Index: custom_Idx,
				default_Min: Number(default_Min.toFixed(2)),
				minutes: rec ? Number(rec.minutes) : Number(default_Min.toFixed(2)),
				source: rec ? (rec.source || "manual") : "default",
				samples: rec ? Number(rec.samples || 0) : 0,
				locked: Boolean(rec && rec.locked)
			});
		}
	};

	const walk_Default = min_Per_Load + walk_Extra_Min;
	for(let i = 0; i < DDO_TRAVEL_BASE_EDGES.length; i++)
	{
		push_Pair(DDO_TRAVEL_BASE_EDGES[i][0], DDO_TRAVEL_BASE_EDGES[i][1], "walk", walk_Default, false, -1, "walk/gate");
	}
	const board_Default = get_Effective_Method_Cost("airship_Board", min_Per_Load, travel_Map);
	for(let i = 0; i < DDO_AIRSHIP_TOWER_DEPARTURE_NODES.length; i++)
	{
		push_Pair(DDO_AIRSHIP_TOWER_DEPARTURE_NODES[i], "__Guild_Airship__", "airship", board_Default, true, -1, "Airship Tower");
	}
	const nav_Default = get_Effective_Method_Cost("airship_Navigate", min_Per_Load, travel_Map);
	for(let i = 0; i < DDO_AIRSHIP_DESTINATION_NODES.length; i++)
	{
		push_Pair("__Guild_Airship__", DDO_AIRSHIP_DESTINATION_NODES[i], "airship", nav_Default, true, -1, "Guild Airship");
	}
	// Any auto-learned or manual directed overrides on Stormreach teleporters or extra pairs
	for(const k of Object.keys(ov))
	{
		if(seen_Keys.has(k)) { continue; }
		if(k.startsWith("dir::") && k.includes("->"))
		{
			const parts = k.slice(5).split("->");
			if(parts.length === 2)
			{
				const def_M = get_Effective_Method_Cost("stormreach_Teleporter", min_Per_Load, travel_Map);
				push_Pair(parts[0], parts[1], "teleporter", def_M, true, -1, "Teleporter / Transit");
			}
		}
	}
	const custom_List = travel_Map && Array.isArray(travel_Map.custom_Edges) ? travel_Map.custom_Edges : [];
	for(let i = 0; i < custom_List.length; i++)
	{
		const ce = custom_List[i];
		push_Pair(ce.from, ce.to, "custom", Math.max(0, Number(ce.minutes || 0)), ce.bidirectional === false, i, ce.label || "Custom");
	}
	return rows;
}

const DDO_BASE_RUN_SPEED_MPS = 25000 / 3600; // 25 km/h = 6.9444 m/s (matches empirical ~6.915 m/s)

const DDO_INDOOR_NO_MOUNT_NODES = new Set([
	"__Guild_Airship__", "Tower of the Twelve", "Hall of Heroes", "Lordsmarch Bank", "The Catacombs",
	"Steam Tunnels", "Waterworks", "Restless Isles", "The Restless Isles",
	"Spinner's Prison", "Hut from Beyond", "Eveningstar Cavern", "Morgrave University"
]);

// Quests disable mounts by default, with two known mount-allowed exceptions:
const DDO_MOUNTABLE_QUESTS = new Set([
	"Gateway to Khyber",
	"The Path to Madness"
]);

// Zones with an unmarked tavern / food-vendor mount suppression boundary (no tavern map icon)
const DDO_UNMARKED_TAVERN_ZONES = new Set([
	"Isle of Forgotten Dreams"
]);

const DDO_GLOBAL_LEAP_CD_SEC = 3.0;

const DDO_WILDERNESS_COMBAT_NODES = new Set([
	"Cerulean Hills", "Waterworks", "Searing Heights", "Tangleroot Gorge",
	"Sorrowdusk Isle", "Three-Barrel Cove", "Ataraxia's Haven", "The Red Fens",
	"Restless Isles", "Ruins of Threnal", "Gianthold", "Sands of Menechtarun",
	"Orchard of the Macabre", "Vale of Twilight", "Reaver's Refuge",
	"Aussircaex's Valley", "Eerie Forest", "Mount Reysalon", "Soami Gardens",
	"King's Forest", "The High Road", "The Underdark", "The Demonweb",
	"Wheloon", "Storm Horns", "Thunderholme", "Barovia", "The Feywild",
	"Saltmarsh", "Isle of Dread", "Myth Drannor", "Lamordia", "The Darklake",
	"Keep on the Borderlands", "Korthos Island", "The Subterrane", "The Cogs"
]);

const DDO_LEAP_CATALOG = [
	{ id: "abundant_Step",     name: "Abundant Step (Monk 12)",           dist: 15, cd: 3,  charges: 99, recharge: 3,  public_Fast: true,  note: "15m, 3s CD (10 Ki; +~5 m/s)" },
	{ id: "leap_Of_Faith",     name: "Leap of Faith (FvS 17 / EA Core 3)", dist: 15, cd: 3,  charges: 5,  recharge: 15, public_Fast: true,  note: "15m, 5 charges, 3s CD / 15s recharge (3s in public hubs)" },
	{ id: "leap_Of_Faith_Both",name: "Leap of Faith (FvS + EA Both)",      dist: 15, cd: 3,  charges: 5,  recharge: 12, public_Fast: true,  note: "15m, 5 charges, 3s CD / 12s recharge (3s in public hubs)" },
	{ id: "wind_Dance",        name: "Wind Dance (Air Savant T5)",         dist: 15, cd: 3,  charges: 5,  recharge: 15, public_Fast: true,  note: "15m, 5 charges, 3s CD / 15s recharge (3s in public hubs)" },
	{ id: "snowslide",         name: "Snowslide (Druid L9 Spell)",         dist: 15, cd: 15, charges: 1,  recharge: 15, public_Fast: false, note: "15m dash, 15s CD (+50% 10s haste if not in sustained %)" },
	{ id: "misty_Step",        name: "Misty Step (Horizon Walker T5)",     dist: 15, cd: 12, charges: 1,  recharge: 12, public_Fast: false, note: "15m, 12s CD (+1.25 m/s)" },
	{ id: "spread_Wings",      name: "Spread Your Wings (Draconic T5)",    dist: 15, cd: 15, charges: 1,  recharge: 15, public_Fast: false, note: "15m, 15s CD (+1.0 m/s)" },
	{ id: "vault",             name: "Vault (Thief-Acrobat T5)",           dist: 15, cd: 15, charges: 1,  recharge: 15, public_Fast: false, note: "15m, 15s CD (+1.0 m/s)" },
	{ id: "spring_Attack",     name: "Spring Attack (Feat)",               dist: 15, cd: 20, charges: 1,  recharge: 20, public_Fast: false, bypasses_Global_Leap_CD: true, note: "15m, 20s CD (+0.75 m/s) — independent of the 3s global leap CD; chains back-to-back with other leaps!" },
	{ id: "misty_Escape",      name: "Misty Escape (Fey Warlock 15)",      dist: 15, cd: 25, charges: 1,  recharge: 25, public_Fast: false, note: "15m, 25s CD (+0.6 m/s)" }
];

const DDO_LEAP_BY_ID = new Map(DDO_LEAP_CATALOG.map(l => [l.id, l]));

const DDO_TUMBLE_CONFIG = {
	base_Recharge_Sec: 8.0,
	feat_Reduction_Sec: 0.5, // Defensive Tumble, Trick Shot, Legendary Trick Shot (min 6.5s with all 3)
	min_Charges: 2,
	max_Charges: 6,
	roll_Min_Dist_M: 2.4,    // Estimated Tumble 1 roll extra displacement (pending exact /loc test)
	roll_Max_Dist_M: 3.8,    // Estimated Tumble 35 roll extra displacement (pending exact /loc test)
	roll_Anim_Sec: 0.65,
	flip_Breakpoint: 36,     // 36+ Tumble unlocks front-flip/handspring (~5.7m over ~0.6s = +9.5 m/s; matches 99 Winter Wolf)
	flip_Dist_M: 5.7,
	flip_Anim_Sec: 0.60,
	recovery_Sec: 0.15       // Ground recovery before chaining next tumble/leap
};

const DDO_MOBILITY_DEFAULTS = {
	preset: "standard_mount",
	sustained_Speed_Pct: 130,
	sprint_Boost_Pct: 0,
	sprint_Uptime_Pct: 50,
	mount_Speed_Pct: 200,
	mount_Summon_Sec: 3.0,
	pathing_Factor: 1.2,
	leaps: [],
	tumble_Skill: 0,
	tumble_Charges: 2,
	tumble_Feat_Defensive: false,
	tumble_Feat_Trick_Shot: false,
	tumble_Feat_Leg_Trick_Shot: false,
	jump_Skill: 40,
	feather_Fall: true,
	swim_Skill: 10,
	vip_Public_Speed: false
};

const DDO_MOBILITY_PRESETS = {
	standard_mount:   { label: "Standard (130% + 200% Mount)",                 sustained_Speed_Pct: 130, sprint_Boost_Pct: 0,  sprint_Uptime_Pct: 0,  mount_Speed_Pct: 200, mount_Summon_Sec: 3.0, pathing_Factor: 1.2, leaps: [],                tumble_Skill: 0,  tumble_Charges: 2, jump_Skill: 40, feather_Fall: true,  swim_Skill: 10 },
	standard_180:     { label: "Standard (130% + 180% Older Mount)",           sustained_Speed_Pct: 130, sprint_Boost_Pct: 0,  sprint_Uptime_Pct: 0,  mount_Speed_Pct: 180, mount_Summon_Sec: 3.0, pathing_Factor: 1.2, leaps: [],                tumble_Skill: 0,  tumble_Charges: 2, jump_Skill: 40, feather_Fall: true,  swim_Skill: 10 },
	standard_no_mount:{ label: "Standard On-Foot (130%, No Mount)",            sustained_Speed_Pct: 130, sprint_Boost_Pct: 0,  sprint_Uptime_Pct: 0,  mount_Speed_Pct: 0,   mount_Summon_Sec: 3.0, pathing_Factor: 1.2, leaps: [],                tumble_Skill: 0,  tumble_Charges: 2, jump_Skill: 40, feather_Fall: true,  swim_Skill: 10 },
	fvs_ea_wings:     { label: "FvS / Exalted Angel (130% + Leap of Faith)",   sustained_Speed_Pct: 130, sprint_Boost_Pct: 0,  sprint_Uptime_Pct: 0,  mount_Speed_Pct: 200, mount_Summon_Sec: 3.0, pathing_Factor: 1.2, leaps: ["leap_Of_Faith"], tumble_Skill: 0,  tumble_Charges: 2, jump_Skill: 40, feather_Fall: true,  swim_Skill: 10 },
	monk_20:          { label: "Monk 20 (165% + Sprint + Step + Tumble 36+)",  sustained_Speed_Pct: 165, sprint_Boost_Pct: 45, sprint_Uptime_Pct: 45, mount_Speed_Pct: 200, mount_Summon_Sec: 3.0, pathing_Factor: 1.2, leaps: ["abundant_Step"], tumble_Skill: 36, tumble_Charges: 2, jump_Skill: 40, feather_Fall: true,  swim_Skill: 25 },
	monk18_druid2:    { label: "Monk 18 / Druid 2 (175% + Step + Tumble 36+)", sustained_Speed_Pct: 175, sprint_Boost_Pct: 45, sprint_Uptime_Pct: 45, mount_Speed_Pct: 200, mount_Summon_Sec: 3.0, pathing_Factor: 1.2, leaps: ["abundant_Step"], tumble_Skill: 36, tumble_Charges: 2, jump_Skill: 40, feather_Fall: true,  swim_Skill: 25 },
	druid_20:         { label: "Druid 20 (210% w/ Snowslide + Tumble 36+)",    sustained_Speed_Pct: 210, sprint_Boost_Pct: 0,  sprint_Uptime_Pct: 0,  mount_Speed_Pct: 200, mount_Summon_Sec: 3.0, pathing_Factor: 1.2, leaps: ["snowslide"],     tumble_Skill: 36, tumble_Charges: 2, jump_Skill: 40, feather_Fall: true,  swim_Skill: 20 },
	druid19_barb1:    { label: "Druid 19 / Barb 1 (219% + Snow + Tumble 36+)", sustained_Speed_Pct: 219, sprint_Boost_Pct: 0,  sprint_Uptime_Pct: 0,  mount_Speed_Pct: 200, mount_Summon_Sec: 3.0, pathing_Factor: 1.2, leaps: ["snowslide"],     tumble_Skill: 36, tumble_Charges: 2, jump_Skill: 40, feather_Fall: true,  swim_Skill: 20 },
	sorc_air_20:      { label: "Air Savant Sorc 20 (130% + Falconry + Wind)",  sustained_Speed_Pct: 130, sprint_Boost_Pct: 45, sprint_Uptime_Pct: 45, mount_Speed_Pct: 200, mount_Summon_Sec: 3.0, pathing_Factor: 1.2, leaps: ["wind_Dance"],    tumble_Skill: 0,  tumble_Charges: 2, jump_Skill: 40, feather_Fall: true,  swim_Skill: 10 },
	alchemist_20:     { label: "Alchemist 20 (130% + Alch Sprint 20/24s)",     sustained_Speed_Pct: 130, sprint_Boost_Pct: 50, sprint_Uptime_Pct: 83, mount_Speed_Pct: 200, mount_Summon_Sec: 3.0, pathing_Factor: 1.2, leaps: [],                tumble_Skill: 0,  tumble_Charges: 2, jump_Skill: 40, feather_Fall: true,  swim_Skill: 10 },
	low_level:        { label: "Low Level (100% No Striding, No Mount)",       sustained_Speed_Pct: 100, sprint_Boost_Pct: 0,  sprint_Uptime_Pct: 0,  mount_Speed_Pct: 0,   mount_Summon_Sec: 3.0, pathing_Factor: 1.2, leaps: [],                tumble_Skill: 0,  tumble_Charges: 2, jump_Skill: 10, feather_Fall: false, swim_Skill: 0  }
};

// Measured in-game DDO Jump, Ledge-Grab, Feather Fall, and Normal Gravity physics via /loc oz:
// - Direct jump apex on level ground: oz 66.80 -> 70.55 = 3.75m at 40 Jump (hard DDO cap)
// - Flat-ledge mantle grab on foot:   oz 126.84 -> 130.55 (hang, +3.71m) -> 132.60 (top, +5.76m = apex + 2.01m fixed mantle reach!)
// - Mounted restriction:              mounts CANNOT grab ledges, tumble, use leaps, or hold Block to cancel Feather Fall (dismounts!)
// - Feather Fall descent velocity:    oz 153.06 -> 129.06 in 4.639s = 5.1735 m/s constant flat terminal speed (~5.17 m/s)
// - Normal unmounted fall (Block-cancel FF):
//     Drop 1: oz 178.40 -> 171.40 (-7.00m) -> 155.65 (-22.75m) in 0.573s => g = 27.48 m/s^2 (avg 27.49 m/s over 7m..22.75m!)
//     Drop 2: oz 194.79 -> 164.79 (-30.00m) in ~1.48s free-fall (+0.17s run-off) => confirms g ~= 27.5 m/s^2 (~35 m/s terminal cap)
//     Unmounted players hold Block during drops to fall at full gravity and release just before landing (0 fall damage);
//     mounted players stay capped at 5.17 m/s Feather Fall since Block dismounts!
const DDO_LEDGE_GRAB_MANTLE_M = 2.05; // 3.75m jump + 2.05m mantle = neat 5.80m total at 40 Jump (measured 5.76m in-game)
const DDO_FEATHER_FALL_DESCENT_MPS = 5.17;
const DDO_NORMAL_FALL_GRAVITY_MPS2 = 27.5;
const DDO_NORMAL_FALL_TERMINAL_MPS = 35.0;
const DDO_UNASSISTED_FALL_AVG_MPS = 22.0;

function compute_Vertical_Drop_Sec(drop_Height_M, is_Mounted = false, feather_Fall = true)
{
	const dz = Math.max(0, Number(drop_Height_M || 0));
	if(dz <= 0) { return 0; }
	// Mounted + Feather Fall: cannot hold Block without dismounting -> constant 5.17 m/s glide
	if(is_Mounted && feather_Fall)
	{
		return dz / DDO_FEATHER_FALL_DESCENT_MPS;
	}
	// Unmounted (holding Block cancels FF mid-air) or no Feather Fall: full gravity g = 27.5 m/s^2 up to terminal cap
	const t_Acc = DDO_NORMAL_FALL_TERMINAL_MPS / DDO_NORMAL_FALL_GRAVITY_MPS2;
	const h_Acc = 0.5 * DDO_NORMAL_FALL_GRAVITY_MPS2 * t_Acc * t_Acc;
	if(dz <= h_Acc)
	{
		return Math.sqrt((2.0 * dz) / DDO_NORMAL_FALL_GRAVITY_MPS2);
	}
	return t_Acc + (dz - h_Acc) / DDO_NORMAL_FALL_TERMINAL_MPS;
}

function compute_Feather_Fall_Glide_Range_M(drop_Height_M, horiz_Speed_MPS, jump_Apex_M = 0)
{
	const dz = Math.max(0, Number(drop_Height_M || 0)) + Math.max(0, Number(jump_Apex_M || 0));
	const vh = Math.max(0, Number(horiz_Speed_MPS || 0));
	if(dz <= 0 || vh <= 0) { return 0; }
	return Number(((dz / DDO_FEATHER_FALL_DESCENT_MPS) * vh).toFixed(1));
}

function get_Jump_Physics_Profile(mobility_Cfg, is_Mounted = false)
{
	const cfg = Object.assign({}, DDO_MOBILITY_DEFAULTS, mobility_Cfg || {});
	const raw_Jump = cfg.jump_Skill !== undefined ? Number(cfg.jump_Skill) : 40;
	const eff_Jump = Math.max(0, Math.min(40, Math.round(Number.isFinite(raw_Jump) ? raw_Jump : 40)));
	const feather_Fall = cfg.feather_Fall !== false;
	const mounted = Boolean(is_Mounted);
	const direct_Height_M = Number((1.25 + (eff_Jump / 40.0) * 2.50).toFixed(2)); // 1.25m at 0 Jump -> 3.75m at 40 Jump
	const ledge_Grab_M = mounted ? direct_Height_M : Number((direct_Height_M + DDO_LEDGE_GRAB_MANTLE_M).toFixed(2)); // 5.80m at 40 Jump on foot; mounted: NO ledge grab!
	const can_Jump_Terrace = mounted ? (direct_Height_M >= 2.8) : (ledge_Grab_M >= 3.2);
	const can_Vault_Low_Roof = mounted ? (direct_Height_M >= 4.2) : (ledge_Grab_M >= 4.5); // Mounts cannot mantle high roofs
	const can_Block_Fast_Fall = !mounted;
	const drop_Penalty_M = feather_Fall ? (mounted ? 1.4 : 0.6) : 4.5;
	// Effective 10m drop velocity: mounted+FF = 5.17 m/s; unmounted Block-cancel FF = ~11.7 m/s at 10m (faster at 20-30m!)
	const drop_10m_Sec = compute_Vertical_Drop_Sec(10.0, mounted, feather_Fall);
	const descent_MPS = Number((10.0 / Math.max(0.1, drop_10m_Sec)).toFixed(2));
	return {
		jump_Skill: eff_Jump,
		is_Mounted: mounted,
		can_Ledge_Grab: !mounted,
		can_Block_Fast_Fall: can_Block_Fast_Fall,
		direct_Height_M: direct_Height_M,
		mantle_Reach_M: mounted ? 0 : DDO_LEDGE_GRAB_MANTLE_M,
		ledge_Grab_M: ledge_Grab_M,
		feather_Fall: feather_Fall,
		descent_MPS: descent_MPS,
		glide_Sec_Per_10m_Drop: Number(drop_10m_Sec.toFixed(2)),
		can_Jump_Terrace: can_Jump_Terrace,
		can_Vault_Low_Roof: can_Vault_Low_Roof,
		drop_Penalty_M: drop_Penalty_M,
		cache_Tag: (can_Vault_Low_Roof ? "R" : (can_Jump_Terrace ? "T" : "N")) + (feather_Fall ? "F" : "X") + (mounted ? "M" : "G")
	};
}

// DDO Water & Swim Physics:
// - On foot: speed = 1 + (baseSpeed * Swim / 100), Tumble disabled, hop-out leaps + tiny Jump/FF surface hop allowed
// - Mounts: ~150% movement speed on water (200% mount -> 150%, 180% mount -> 135%) + tiny Jump/FF surface hop
function get_Water_Physics_Profile(mobility_Cfg)
{
	const cfg = Object.assign({}, DDO_MOBILITY_DEFAULTS, mobility_Cfg || {});
	const raw_Swim = cfg.swim_Skill !== undefined ? Number(cfg.swim_Skill) : 10;
	const swim_Skill = Math.max(0, Math.min(120, Math.round(Number.isFinite(raw_Swim) ? raw_Swim : 10)));
	const eff_Swim = Math.min(99, swim_Skill);
	const jp = get_Jump_Physics_Profile(cfg);
	const hop_FF_Mult = (jp.feather_Fall && jp.jump_Skill >= 20) ? 1.05 : (jp.jump_Skill >= 15 ? 1.02 : 1.0);

	const base_Swim_MPS = 1.0 + (DDO_BASE_RUN_SPEED_MPS * (eff_Swim / 100));
	let leap_Water_Bonus_MPS = 0;
	const leap_Ids = Array.isArray(cfg.leaps) ? cfg.leaps : [];
	for(let i = 0; i < leap_Ids.length; i++)
	{
		const def = DDO_LEAP_BY_ID.get(leap_Ids[i]);
		if(!def) { continue; }
		const eff_Rech = def.public_Fast ? def.cd : def.recharge;
		leap_Water_Bonus_MPS = Math.max(leap_Water_Bonus_MPS, (def.dist / Math.max(2, eff_Rech)) * 0.75);
	}
	const foot_Water_MPS = Number(((base_Swim_MPS + leap_Water_Bonus_MPS) * hop_FF_Mult).toFixed(2));

	const mount_Pct = Math.max(0, Number(cfg.mount_Speed_Pct || 0));
	const mount_Water_Pct = mount_Pct > 0 ? Math.min(165, mount_Pct * 0.75) : 0;
	const mount_Water_MPS = mount_Water_Pct > 0
		? Number((DDO_BASE_RUN_SPEED_MPS * (mount_Water_Pct / 100) * (jp.feather_Fall ? 1.03 : 1.0)).toFixed(2))
		: 0;

	const land_Sim = (typeof simulate_Distance_Transit_Seconds === "function")
		? simulate_Distance_Transit_Seconds(120, "Marketplace", cfg)
		: { effective_MPS: DDO_BASE_RUN_SPEED_MPS * 1.3 };
	const land_MPS = Math.max(4.0, Number(land_Sim.effective_MPS || (DDO_BASE_RUN_SPEED_MPS * 1.3)));
	const use_Mount_Water = mount_Water_MPS > foot_Water_MPS;
	const best_Water_MPS = Math.max(1.0, use_Mount_Water ? mount_Water_MPS : foot_Water_MPS);
	const water_Weight = Number(Math.max(1.08, Math.min(7.5, land_MPS / best_Water_MPS)).toFixed(2));

	return {
		swim_Skill: swim_Skill,
		base_Swim_MPS: Number(base_Swim_MPS.toFixed(2)),
		foot_Water_MPS: foot_Water_MPS,
		mount_Water_MPS: mount_Water_MPS,
		best_Water_MPS: Number(best_Water_MPS.toFixed(2)),
		mode: use_Mount_Water ? ("Mount ~" + Math.round(mount_Water_Pct) + "%") : ("Swim" + (leap_Water_Bonus_MPS > 0 ? "+Leap" : "")),
		water_Weight: water_Weight,
		cache_Tag: "W" + Math.round(water_Weight * 10)
	};
}

function get_Tumble_Mechanics_Profile(mobility_Cfg)
{
	const cfg = Object.assign({}, DDO_MOBILITY_DEFAULTS, mobility_Cfg || {});
	const skill = Math.max(0, Math.floor(Number(cfg.tumble_Skill || 0)));
	const charges = Math.max(DDO_TUMBLE_CONFIG.min_Charges, Math.min(DDO_TUMBLE_CONFIG.max_Charges, Math.round(Number(cfg.tumble_Charges || 2))));
	const feat_Count = (cfg.tumble_Feat_Defensive ? 1 : 0)
		+ (cfg.tumble_Feat_Trick_Shot ? 1 : 0)
		+ (cfg.tumble_Feat_Leg_Trick_Shot ? 1 : 0);
	const recharge_Sec = Number(Math.max(1.0, DDO_TUMBLE_CONFIG.base_Recharge_Sec - (feat_Count * DDO_TUMBLE_CONFIG.feat_Reduction_Sec)).toFixed(2));

	if(skill < 1)
	{
		return {
			enabled: false,
			skill: skill,
			tier: "none",
			tier_Label: "<1 (Off)",
			extra_Dist_M: 0,
			anim_Sec: DDO_TUMBLE_CONFIG.roll_Anim_Sec,
			burst_Bonus_MPS: 0,
			sustained_Bonus_MPS: 0,
			charges: charges,
			recharge_Sec: recharge_Sec,
			feat_Count: feat_Count,
			is_Estimated_Tier: false
		};
	}
	if(skill < DDO_TUMBLE_CONFIG.flip_Breakpoint)
	{
		const frac = (skill - 1) / Math.max(1, (DDO_TUMBLE_CONFIG.flip_Breakpoint - 2));
		const extra_Dist = Number((DDO_TUMBLE_CONFIG.roll_Min_Dist_M + (frac * (DDO_TUMBLE_CONFIG.roll_Max_Dist_M - DDO_TUMBLE_CONFIG.roll_Min_Dist_M))).toFixed(2));
		const anim = DDO_TUMBLE_CONFIG.roll_Anim_Sec;
		return {
			enabled: true,
			skill: skill,
			tier: "roll",
			tier_Label: "1–35 Roll",
			extra_Dist_M: extra_Dist,
			anim_Sec: anim,
			burst_Bonus_MPS: Number((extra_Dist / anim).toFixed(2)),
			sustained_Bonus_MPS: Number((extra_Dist / recharge_Sec).toFixed(2)),
			charges: charges,
			recharge_Sec: recharge_Sec,
			feat_Count: feat_Count,
			is_Estimated_Tier: true
		};
	}
	const extra_Dist = DDO_TUMBLE_CONFIG.flip_Dist_M;
	const anim = DDO_TUMBLE_CONFIG.flip_Anim_Sec;
	return {
		enabled: true,
		skill: skill,
		tier: "flip",
		tier_Label: "36+ Flip",
		extra_Dist_M: extra_Dist,
		anim_Sec: anim,
		burst_Bonus_MPS: Number((extra_Dist / anim).toFixed(2)),
		sustained_Bonus_MPS: Number((extra_Dist / recharge_Sec).toFixed(2)),
		charges: charges,
		recharge_Sec: recharge_Sec,
		feat_Count: feat_Count,
		is_Estimated_Tier: false
	};
}

// Built-in hub portal coordinates in DDO global meters (populated via /loc imports; merged with user travel_Map.portal_Coords)
const DDO_BUILTIN_PORTAL_COORDS = {"Marketplace":{"__Teleport__":{"label":"Teleport Spawn","r":1,"area_I":72,"lx":365,"ly":1650,"ox":114.58,"oy":40.52,"oz":143.14,"x":7314.58,"y":33000.52,"z":143.14},"__Teleporter__":{"label":"Stormreach Teleporter","r":1,"area_I":72,"lx":366,"ly":1654,"ox":125.17,"oy":120.67,"oz":143.44,"x":7325.17,"y":33080.67,"z":143.44},"__Guild_Airship__":{"label":"Airship Tower","r":1,"area_I":72,"lx":366,"ly":1654,"ox":131.1,"oy":138.22,"oz":143.44,"x":7331.1,"y":33098.22,"z":143.44},"Harbor":{"label":"Harbor","r":1,"area_I":72,"lx":366,"ly":1644,"ox":136.48,"oy":91.37,"oz":134.21,"x":7336.48,"y":32891.37,"z":134.21},"The Twelve":{"label":"The Twelve","r":1,"area_I":72,"lx":361,"ly":1645,"ox":25.44,"oy":106.99,"oz":138.12,"x":7225.44,"y":32906.99,"z":138.12},"Lordsmarch Plaza":{"label":"Lordsmarch Plaza","r":1,"area_I":72,"lx":360,"ly":1646,"ox":17.9,"oy":136.36,"oz":131.02,"x":7217.9,"y":32936.36,"z":131.02},"Lordsmarch Bank":{"label":"Lordsmarch Bank","r":1,"area_I":72,"lx":361,"ly":1649,"ox":24.26,"oy":39.6,"oz":142.49,"x":7224.26,"y":32999.6,"z":142.49},"House Phiarlan":{"label":"House Phiarlan","r":1,"area_I":72,"lx":361,"ly":1654,"ox":30.79,"oy":125.3,"oz":132.12,"x":7230.79,"y":33085.3,"z":132.12},"House Jorasco":{"label":"House Jorasco","r":1,"area_I":72,"lx":368,"ly":1653,"ox":19.38,"oy":102.97,"oz":134.07,"x":7379.38,"y":33062.97,"z":134.07},"House Kundarak":{"label":"House Kundarak","r":1,"area_I":72,"lx":370,"ly":1651,"ox":57.43,"oy":79.06,"oz":134.07,"x":7417.43,"y":33039.06,"z":134.07},"House Deneith":{"label":"House Deneith","r":1,"area_I":72,"lx":364,"ly":1655,"ox":84.87,"oy":149.48,"oz":134.32,"x":7284.87,"y":33109.48,"z":134.32},"Hall of Heroes":{"label":"Hall of Heroes","r":1,"area_I":72,"lx":364,"ly":1650,"ox":80.31,"oy":43.93,"oz":126.2,"x":7280.31,"y":33003.93,"z":126.2},"The Catacombs":{"label":"The Catacombs","r":1,"area_I":72,"lx":373,"ly":1650,"ox":109.63,"oy":58.84,"oz":130.27,"x":7469.63,"y":33018.84,"z":130.27},"House Cannith":{"label":"House Cannith","r":1,"area_I":72,"lx":373,"ly":1649,"ox":110.73,"oy":28.37,"oz":130.27,"x":7470.73,"y":32988.37,"z":130.27},"Steam Tunnels":{"label":"Steam Tunnels","r":1,"area_I":72,"lx":370,"ly":1645,"ox":49.85,"oy":118.18,"oz":118.86,"x":7409.85,"y":32918.18,"z":118.86},"The Subterrane":{"label":"The Subterrane","r":1,"area_I":72,"lx":367,"ly":1650,"ox":149.13,"oy":40.36,"oz":139.5,"x":7349.13,"y":33000.36,"z":139.5},"Searing Heights":{"label":"Searing Heights","r":1,"area_I":72,"lx":362,"ly":1644,"ox":58.14,"oy":95.08,"oz":134.25,"x":7258.14,"y":32895.08,"z":134.25},"Gianthold":{"label":"Gianthold","r":1,"area_I":72,"lx":362,"ly":1648,"ox":43.48,"oy":13.51,"oz":138.25,"x":7243.48,"y":32973.51,"z":138.25},"Sands of Menechtarun":{"label":"Sands of Menechtarun","r":1,"area_I":72,"lx":364,"ly":1654,"ox":99.05,"oy":126.38,"oz":135.32,"x":7299.05,"y":33086.38,"z":135.32},"Restless Isles":{"label":"Restless Isles","r":1,"area_I":72,"lx":365,"ly":1652,"ox":116.04,"oy":98.74,"oz":134.22,"x":7316.04,"y":33058.74,"z":134.22},"Reaver\u0027s Refuge":{"label":"Reaver\u0027s Refuge","r":1,"area_I":72,"lx":366,"ly":1655,"ox":124.54,"oy":144.31,"oz":164.09,"x":7324.54,"y":33104.31,"z":164.09}},"Harbor":{"__Teleport__":{"label":"Teleport Spawn","r":1,"area_I":12,"lx":516,"ly":1559,"ox":98.67,"oy":152.57,"oz":178.33,"x":10338.67,"y":31192.57,"z":178.33},"__Guild_Airship__":{"label":"Airship Tower","r":1,"area_I":12,"lx":512,"ly":1554,"ox":13.92,"oy":54.8,"oz":181.56,"x":10253.92,"y":31094.8,"z":181.56},"Marketplace":{"label":"Marketplace","r":1,"area_I":12,"lx":512,"ly":1550,"ox":11.4,"oy":131.87,"oz":176.13,"x":10251.4,"y":31011.87,"z":176.13},"Korthos":{"label":"Korthos","r":1,"area_I":12,"lx":526,"ly":1551,"ox":121.53,"oy":149.98,"oz":143.9,"x":10521.53,"y":31029.98,"z":143.9},"Waterworks":{"label":"Waterworks","r":1,"area_I":12,"lx":516,"ly":1550,"ox":90.66,"oy":136.46,"oz":145.3,"x":10330.66,"y":31016.46,"z":145.3},"Inspired Quarter":{"label":"Inspired Quarter","r":1,"area_I":12,"lx":516,"ly":1559,"ox":99.21,"oy":158.37,"oz":178.32,"x":10339.21,"y":31198.37,"z":178.32},"Spinner\u0027s Prison":{"label":"Spinner\u0027s Prison","r":1,"area_I":12,"lx":517,"ly":1553,"ox":108.93,"oy":21.49,"oz":145.41,"x":10348.93,"y":31061.49,"z":145.41},"Hut from Beyond":{"label":"Hut from Beyond","r":1,"area_I":12,"lx":520,"ly":1559,"ox":12.42,"oy":147.1,"oz":144.91,"x":10412.42,"y":31187.1,"z":144.91},"Cerulean Hills":{"label":"Cerulean Hills","r":1,"area_I":12,"lx":520,"ly":1546,"ox":11.97,"oy":47.41,"oz":143.69,"x":10411.97,"y":30927.41,"z":143.69},"Three-Barrel Cove":{"label":"Three-Barrel Cove","r":1,"area_I":12,"lx":520,"ly":1550,"ox":5.78,"oy":130.85,"oz":143.42,"x":10405.78,"y":31010.85,"z":143.42},"Ataraxia\u0027s Haven":{"label":"Ataraxia\u0027s Haven","r":1,"area_I":12,"lx":520,"ly":1550,"ox":5.81,"oy":130.81,"oz":143.42,"x":10405.81,"y":31010.81,"z":143.42},"Lordsmarch Plaza":{"label":"Lordsmarch Plaza","r":1,"area_I":12,"lx":514,"ly":1553,"ox":42.2,"oy":28.19,"oz":146.22,"x":10282.2,"y":31068.19,"z":146.22},"Gatekeeper\u0027s Grove":{"label":"Gatekeeper\u0027s Grove","r":1,"area_I":12,"lx":523,"ly":1548,"ox":63.85,"oy":85.91,"oz":143.43,"x":10463.85,"y":30965.91,"z":143.43},"Isle of Dread":{"label":"Isle of Dread","r":1,"area_I":12,"lx":525,"ly":1559,"ox":116.89,"oy":150.8,"oz":144.64,"x":10516.89,"y":31190.8,"z":144.64},"Isle of Dread::in":{"label":"Isle of Dread","r":1,"area_I":12,"lx":522,"ly":1559,"ox":50.69,"oy":151.36,"oz":144.69,"x":10450.69,"y":31191.36,"z":144.69},"Sharn":{"label":"Sharn","r":1,"area_I":12,"lx":522,"ly":1555,"ox":44.65,"oy":70.03,"oz":144.8,"x":10444.65,"y":31110.03,"z":144.8},"The Wayward Lobster":{"label":"The Wayward Lobster","r":1,"area_I":12,"lx":515,"ly":1548,"ox":66.7,"oy":98.13,"oz":163.27,"x":10306.7,"y":30978.13,"z":163.27},"The Leaky Dinghy":{"label":"The Leaky Dinghy","r":1,"area_I":12,"lx":522,"ly":1557,"ox":57.27,"oy":116.51,"oz":159.19,"x":10457.27,"y":31156.51,"z":159.19}},"Eveningstar":{"__Teleport__":{"label":"Teleport Spawn","r":2,"area_I":92,"lx":1007,"ly":1058,"ox":156.84,"oy":40.43,"oz":218.86,"x":20156.84,"y":21160.43,"z":218.86},"Eveningstar Cavern":{"label":"Eveningstar Cavern","r":2,"area_I":92,"lx":1008,"ly":1041,"ox":9.72,"oy":25.14,"oz":189.95,"x":20169.72,"y":20825.14,"z":189.95},"Hall of Heroes":{"label":"Hall of Heroes","r":2,"area_I":92,"lx":1008,"ly":1059,"ox":2.36,"oy":70.4,"oz":214.84,"x":20162.36,"y":21190.4,"z":214.84},"King\u0027s Forest":{"label":"King\u0027s Forest","r":2,"area_I":92,"lx":1001,"ly":1057,"ox":23.29,"oy":28.26,"oz":208.29,"x":20023.29,"y":21148.26,"z":208.29},"The High Road":{"label":"The High Road","r":2,"area_I":92,"lx":1000,"ly":1057,"ox":18.66,"oy":23.96,"oz":208.42,"x":20018.66,"y":21143.96,"z":208.42},"Wheloon":{"label":"Wheloon","r":2,"area_I":92,"lx":1003,"ly":1066,"ox":66.96,"oy":47.84,"oz":191.73,"x":20066.96,"y":21327.84,"z":191.73},"Storm Horns":{"label":"Storm Horns","r":2,"area_I":92,"lx":1021,"ly":1070,"ox":112.26,"oy":124.85,"oz":208.52,"x":20432.26,"y":21404.85,"z":208.52},"Tethyamar":{"label":"Tethyamar","r":2,"area_I":92,"lx":1005,"ly":1057,"ox":103.61,"oy":20.51,"oz":212.35,"x":20103.61,"y":21140.51,"z":212.35},"Thunderholme":{"label":"Thunderholme","r":2,"area_I":92,"lx":1022,"ly":1069,"ox":122.75,"oy":119.19,"oz":208.01,"x":20442.75,"y":21399.19,"z":208.01},"Myth Drannor":{"label":"Myth Drannor","r":2,"area_I":92,"lx":1022,"ly":1069,"ox":133.21,"oy":109.59,"oz":208.4,"x":20453.21,"y":21389.59,"z":208.4}},"Sharn":{"__Teleport__":{"label":"Teleport Spawn","r":1,"area_I":115,"lx":1581,"ly":1881,"ox":115.71,"oy":32.62,"oz":653.48,"x":31635.71,"y":37632.62,"z":653.48},"__Teleport_Alt__":{"label":"Teleport Spawn","r":1,"area_I":115,"lx":1570,"ly":1882,"ox":44.09,"oy":42.32,"oz":632.9,"x":31404.09,"y":37642.32,"z":632.9},"__Guild_Airship__::in":{"label":"Airship Tower","r":1,"area_I":115,"lx":1583,"ly":1883,"ox":148.2,"oy":76.1,"oz":653.44,"x":31668.2,"y":37676.1,"z":653.44},"__Guild_Airship__":{"label":"Airship Tower","r":1,"area_I":115,"lx":1585,"ly":1883,"ox":22.86,"oy":79.31,"oz":652.36,"x":31702.86,"y":37679.31,"z":652.36},"The Cogs":{"label":"The Cogs","r":1,"area_I":115,"lx":1572,"ly":1882,"ox":84.23,"oy":57.4,"oz":620.98,"x":31444.23,"y":37657.4,"z":620.98},"Morgrave University":{"label":"Morgrave University","r":1,"area_I":115,"lx":1582,"ly":1882,"ox":139.37,"oy":45.66,"oz":653.44,"x":31659.37,"y":37645.66,"z":653.44},"Morgrave University::upper":{"label":"Morgrave University - Upper","r":1,"area_I":115,"lx":1581,"ly":1881,"ox":115.71,"oy":32.62,"oz":653.48,"x":31635.71,"y":37632.62,"z":653.48},"Harbor":{"label":"Harbor","r":1,"area_I":115,"lx":1581,"ly":1881,"ox":115.71,"oy":32.62,"oz":653.48,"x":31635.71,"y":37632.62,"z":653.48},"Sharn Cliffside Docks":{"label":"Sharn Cliffside Docks","r":1,"area_I":115,"lx":1581,"ly":1881,"ox":115.71,"oy":32.62,"oz":653.48,"x":31635.71,"y":37632.62,"z":653.48}},"The Twelve":{"Marketplace":{"label":"Marketplace","r":1,"area_I":62,"lx":436,"ly":1493,"ox":80.49,"oy":109.99,"oz":165.01,"x":8720.49,"y":29869.99,"z":165.01},"Tower of the Twelve":{"label":"Tower of the Twelve","r":1,"area_I":62,"lx":436,"ly":1484,"ox":86.71,"oy":93.54,"oz":163.7,"x":8726.71,"y":29693.54,"z":163.7},"Lordsmarch Plaza":{"label":"Lordsmarch Plaza","r":1,"area_I":62,"lx":434,"ly":1492,"ox":41.01,"oy":85.51,"oz":159.92,"x":8681.01,"y":29845.51,"z":159.92}},"Gatekeeper\u0027s Grove":{"__Teleport__":{"label":"Teleport Spawn","r":1,"area_I":84,"lx":1333,"ly":1430,"ox":102.07,"oy":123.7,"oz":188.53,"x":26662.07,"y":28603.7,"z":188.53},"__Guild_Airship__":{"label":"Guild Airship","r":1,"area_I":84,"lx":1333,"ly":1427,"ox":104.03,"oy":75.53,"oz":188.5,"x":26664.03,"y":28555.53,"z":188.5},"Wheloon":{"label":"Wheloon Docks","r":1,"area_I":84,"lx":1333,"ly":1425,"ox":105.43,"oy":39.97,"oz":188.52,"x":26665.43,"y":28519.97,"z":188.52},"__Teleporter__":{"label":"Stormreach Teleporter","r":1,"area_I":84,"lx":1333,"ly":1427,"ox":104.03,"oy":75.53,"oz":188.5,"x":26664.03,"y":28555.53,"z":188.5},"Harbor":{"label":"Harbor","r":1,"area_I":84,"lx":1333,"ly":1431,"ox":100.42,"oy":147.36,"oz":192.66,"x":26660.42,"y":28627.36,"z":192.66},"Temple of Elemental Evil::in":{"label":"Temple of Elemental Evil","r":1,"area_I":84,"lx":1334,"ly":1429,"ox":132.36,"oy":111.15,"oz":188.59,"x":26692.36,"y":28591.15,"z":188.59},"Temple of Elemental Evil":{"label":"Temple of Elemental Evil","r":1,"area_I":84,"lx":1335,"ly":1429,"ox":147.07,"oy":109.87,"oz":189.39,"x":26707.07,"y":28589.87,"z":189.39}},"House Phiarlan":{"__Teleporter__":{"label":"Stormreach Teleporter","r":1,"area_I":41,"lx":592,"ly":1562,"ox":15.04,"oy":46.3,"oz":153.36,"x":11855.04,"y":31246.3,"z":153.36},"__Guild_Airship__":{"label":"Airship Tower","r":1,"area_I":41,"lx":586,"ly":1553,"ox":47.93,"oy":38.64,"oz":153.74,"x":11727.93,"y":31078.64,"z":153.74},"Marketplace":{"label":"Marketplace","r":1,"area_I":41,"lx":592,"ly":1554,"ox":6.76,"oy":43.1,"oz":140.06,"x":11846.76,"y":31083.1,"z":140.06},"The Necropolis":{"label":"The Necropolis","r":1,"area_I":41,"lx":590,"ly":1565,"ox":132.13,"oy":117.56,"oz":151.95,"x":11812.13,"y":31317.56,"z":151.95}},"House Jorasco":{"__Teleporter__":{"label":"Stormreach Teleporter","r":1,"area_I":28,"lx":570,"ly":1584,"ox":59.53,"oy":0.6,"oz":133.72,"x":11419.53,"y":31680.6,"z":133.72},"__Guild_Airship__":{"label":"Airship Tower","r":1,"area_I":28,"lx":574,"ly":1581,"ox":128.29,"oy":102.16,"oz":158.3,"x":11488.29,"y":31622.16,"z":158.3},"Marketplace":{"label":"Marketplace","r":1,"area_I":28,"lx":564,"ly":1579,"ox":96.08,"oy":68.32,"oz":161.42,"x":11296.08,"y":31588.32,"z":161.42}},"House Kundarak":{"__Guild_Airship__":{"label":"Airship Tower","r":1,"area_I":108,"lx":595,"ly":1533,"ox":77.38,"oy":116.53,"oz":142.68,"x":11917.38,"y":30676.53,"z":142.68},"Marketplace":{"label":"Marketplace","r":1,"area_I":108,"lx":588,"ly":1526,"ox":81.7,"oy":125.62,"oz":140.06,"x":11761.7,"y":30525.62,"z":140.06},"Black Anvil Forest":{"label":"Black Anvil Forest","r":1,"area_I":108,"lx":594,"ly":1541,"ox":52.17,"oy":100.29,"oz":147.26,"x":11892.17,"y":30820.29,"z":147.26}},"House Deneith":{"__Teleporter__":{"label":"Stormreach Teleporter","r":1,"area_I":89,"lx":552,"ly":1558,"ox":11.85,"oy":138.96,"oz":160.11,"x":11051.85,"y":31178.96,"z":160.11},"__Guild_Airship__":{"label":"Airship Tower","r":1,"area_I":89,"lx":542,"ly":1556,"ox":133.52,"oy":83.78,"oz":161.69,"x":10853.52,"y":31123.78,"z":161.69},"Marketplace":{"label":"Marketplace","r":1,"area_I":89,"lx":549,"ly":1548,"ox":100.18,"oy":92.13,"oz":148.22,"x":10980.18,"y":30972.13,"z":148.22}},"Lordsmarch Plaza":{"Harbor":{"label":"Harbor","r":1,"area_I":62,"lx":605,"ly":1753,"ox":106.33,"oy":22.09,"oz":131.24,"x":12106.33,"y":35062.09,"z":131.24},"Marketplace":{"label":"Marketplace","r":1,"area_I":62,"lx":606,"ly":1756,"ox":135.12,"oy":80.11,"oz":131.15,"x":12135.12,"y":35120.11,"z":131.15},"The Twelve":{"label":"The Twelve","r":1,"area_I":62,"lx":604,"ly":1752,"ox":80.74,"oy":14.78,"oz":131.24,"x":12080.74,"y":35054.78,"z":131.24}},"House Cannith":{"__Teleporter__":{"label":"Stormreach Teleporter","r":1,"area_I":94,"lx":716,"ly":1597,"ox":89.16,"oy":116.53,"oz":210.31,"x":14329.16,"y":31956.53,"z":210.31},"Marketplace":{"label":"Marketplace","r":1,"area_I":94,"lx":712,"ly":1595,"ox":2.29,"oy":61.79,"oz":200.53,"x":14242.29,"y":31901.79,"z":200.53},"Gatekeeper\u0027s Grove":{"label":"Gatekeeper\u0027s Grove","r":1,"area_I":94,"lx":712,"ly":1594,"ox":7.47,"oy":47.3,"oz":200.53,"x":14247.47,"y":31887.3,"z":200.53}},"Hall of Heroes":{"__Guild_Airship__":{"label":"Guild Airship","r":1,"area_I":20,"lx":472,"ly":40,"ox":221.33,"oy":89.18,"oz":-139.07,"x":9661.33,"y":889.18,"z":-139.07},"Marketplace":{"label":"Marketplace","r":1,"area_I":20,"lx":472,"ly":40,"ox":259.19,"oy":32.55,"oz":-142.25,"x":9699.19,"y":832.55,"z":-142.25}},"Eveningstar Cavern":{"Eveningstar":{"label":"Eveningstar","r":2,"area_I":2050,"lx":0,"ly":40,"ox":1.72,"oy":-76.14,"oz":-189.94,"x":1.72,"y":723.86,"z":-189.94},"The Underdark":{"label":"The Underdark","r":2,"area_I":2050,"lx":0,"ly":40,"ox":-13.89,"oy":14.65,"oz":-199.92,"x":-13.89,"y":814.65,"z":-199.92},"Sschindylryn":{"label":"Sschindylryn","r":2,"area_I":2050,"lx":0,"ly":40,"ox":45.95,"oy":-15.71,"oz":-199.53,"x":45.95,"y":784.29,"z":-199.53}},"The Necropolis":{"__Teleport__":{"label":"Teleport Spawn","r":1,"area_I":140,"lx":1186,"ly":1970,"ox":58.62,"oy":42.68,"oz":999.38,"x":23738.62,"y":39402.68,"z":999.38},"House Phiarlan":{"label":"House Phiarlan","r":1,"area_I":140,"lx":1188,"ly":1964,"ox":89.53,"oy":90.3,"oz":999.88,"x":23769.53,"y":39290.3,"z":999.88},"Orchard of the Macabre":{"label":"Orchard of the Macabre","r":1,"area_I":140,"lx":1182,"ly":1982,"ox":135.29,"oy":134.37,"oz":1002.13,"x":23655.29,"y":39654.37,"z":1002.13},"The Necropolis":{"label":"Farshifter (From Upper Necropolis) Arrival","r":1,"area_I":140,"lx":1186,"ly":1970,"ox":58.62,"oy":42.68,"oz":999.38,"x":23738.62,"y":39402.68,"z":999.38}},"Sharn Cliffside Docks":{"Harbor":{"label":"Harbor","r":1,"area_I":96,"lx":1549,"ly":1879,"ox":111.25,"oy":147.66,"oz":66.85,"x":30991.25,"y":37587.66,"z":66.85},"Sharn":{"label":"Sharn","r":1,"area_I":96,"lx":1550,"ly":1881,"ox":124.69,"oy":20.03,"oz":66.81,"x":31004.69,"y":37620.03,"z":66.81},"__Teleport__":{"label":"Sharn Docks Teleport Arrival Location","r":1,"area_I":96,"lx":1549,"ly":1879,"ox":111.32,"oy":147.72,"oz":66.85,"x":30991.32,"y":37587.72,"z":66.85}}};

function make_Turn_Travel_Key(arr_Portal, through_Zone, exit_Node)
{
	return "turn::" + String(arr_Portal || "__Default__") + "->" + String(through_Zone) + "->" + String(exit_Node);
}

function parse_DDO_Loc_String(raw_Str)
{
	const s = String(raw_Str || "").trim();
	if(!s) { return null; }
	const m_Lx = s.match(/\blx(-?\d+)/i);
	const m_Ly = s.match(/\bly(-?\d+)/i);
	const m_I  = s.match(/\bi(\d+)/i);
	const m_Ox = s.match(/\box(-?\d+(?:\.\d+)?)/i);
	const m_Oy = s.match(/\boy(-?\d+(?:\.\d+)?)/i);
	const m_Oz = s.match(/\boz(-?\d+(?:\.\d+)?)/i);
	const m_R  = s.match(/\br(\d+)/i);
	if(!m_Ox || !m_Oy) { return null; }
	const lx = m_Lx ? Number(m_Lx[1]) : 0;
	const ly = m_Ly ? Number(m_Ly[1]) : 0;
	const ox = Number(m_Ox[1]);
	const oy = Number(m_Oy[1]);
	const oz = m_Oz ? Number(m_Oz[1]) : 0;
	if(!Number.isFinite(ox) || !Number.isFinite(oy)) { return null; }
	// DDO/Turbine landblocks are 160m x 160m (8 x 8 cells of 20m); ox/oy are already 0..160m offsets inside the landblock!
	const block_X = Math.floor(lx / 8) * 160;
	const block_Y = Math.floor(ly / 8) * 160;
	return {
		r: m_R ? Number(m_R[1]) : 1,
		area_I: m_I ? Number(m_I[1]) : null,
		lx: lx,
		ly: ly,
		ox: ox,
		oy: oy,
		oz: oz,
		x: Number((block_X + ox).toFixed(2)),
		y: Number((block_Y + oy).toFixed(2)),
		z: Number(oz.toFixed(2))
	};
}

function normalize_Portal_Label_Key(raw_Label)
{
	const raw = String(raw_Label || "").trim();
	const paren_M = raw.match(/\(([^)]*)\)\s*$/);
	const note = paren_M ? paren_M[1].toLowerCase() : "";
	const clean = raw.replace(/\s*\([^)]*\)\s*$/g, "").trim();
	if(!clean) { return ""; }

	const is_Arrival = /\b(arrival|after exiting|exiting from|coming in|arriving)\b/i.test(note);
	const is_Alt_Tp = /\b(drunken dragon|alt|secondary|tavern)\b/i.test(note);

	if(/^(teleport(\s*spawn|\s*arrival)?|d12|bind)$/i.test(clean))
	{
		return is_Alt_Tp ? "__Teleport_Alt__" : "__Teleport__";
	}
	if(/^(stormreach\s*)?teleporter$/i.test(clean)) { return "__Teleporter__"; }
	if(/^(guild\s*)?airship(\s*tower|\s*dock|\s*portal)?$/i.test(clean))
	{
		return is_Arrival ? "__Guild_Airship__::in" : "__Guild_Airship__";
	}
	if(/^(default|center|main(\s*entrance|\s*spawn)?)$/i.test(clean)) { return "__Default__"; }
	if(/morgrave.*upper/i.test(clean)) { return "Morgrave University::upper"; }
	const stripped = clean.replace(/\s+(gate|entrance|door|portal|npc|guide|ferry|ramp|exit)$/i, "").trim();
	const mapped = map_Single_Segment_To_Travel_Node(stripped) || map_Single_Segment_To_Travel_Node(clean);
	const base_Key = mapped || clean;
	return is_Arrival ? (base_Key + "::in") : base_Key;
}

function format_Portal_Key_Display_Name(portal_Key)
{
	const pk = String(portal_Key || "");
	if(pk === "__Teleport__") { return "Teleport Spawn"; }
	if(pk === "__Teleport_Alt__") { return "Teleport Spawn (Alt)"; }
	if(pk === "__Teleporter__") { return "Stormreach Teleporter"; }
	if(pk === "__Guild_Airship__") { return "Airship Tower"; }
	if(pk === "__Guild_Airship__::in") { return "Airship Arrival"; }
	if(pk === "__Default__") { return "Hub Center / Default"; }
	if(pk === "__Start__") { return "Current Spot"; }
	if(pk.endsWith("::in")) { return format_Travel_Node_Display_Name(pk.slice(0, -4)) + " (Arrival)"; }
	if(pk.endsWith("::out")) { return format_Travel_Node_Display_Name(pk.slice(0, -5)) + " (Entrance)"; }
	if(pk.endsWith("::upper")) { return format_Travel_Node_Display_Name(pk.slice(0, -7)) + " (Upper)"; }
	return format_Travel_Node_Display_Name(pk);
}

function parse_Portal_Locs_Text_Block(raw_Text)
{
	const lines = String(raw_Text || "").split(/\r?\n/);
	let current_Zone = "";
	const raw_Zones = {};
	const skipped = [];
	const warnings = [];

	for(let i = 0; i < lines.length; i++)
	{
		const line = lines[i].trim();
		if(!line || line.startsWith("//")) { continue; }
		if(line.startsWith("#") || (line.startsWith("[") && line.endsWith("]")))
		{
			const z_Raw = line.replace(/^#+\s*/, "").replace(/^\[|\]$/g, "").replace(/\s*\([^)]*\)\s*$/g, "").trim();
			current_Zone = map_Single_Segment_To_Travel_Node(z_Raw) || z_Raw;
			continue;
		}
		if(!current_Zone)
		{
			skipped.push("Line " + (i + 1) + ": missing # Zone header");
			continue;
		}
		let colon_Idx = line.indexOf(":");
		let label_Raw = "";
		let loc_Part = "";
		if(colon_Idx > 0)
		{
			label_Raw = line.slice(0, colon_Idx).trim();
			loc_Part = line.slice(colon_Idx + 1).trim();
		}
		else
		{
			const fallback_M = line.match(/^(.*?)\s*((?:You|ou)\s+are\s+(?:on\s+server|at)\b.*)$/i);
			if(fallback_M && fallback_M[1].trim())
			{
				label_Raw = fallback_M[1].trim();
				loc_Part = fallback_M[2].trim();
			}
			else
			{
				skipped.push("Line " + (i + 1) + ": expected 'Portal Name: /loc ...'");
				continue;
			}
		}
		if(!loc_Part || /^(no\s+known|does\s+not\s+exist|none|n\/a|skip|-)/i.test(loc_Part))
		{
			continue;
		}
		if(!/\box-?\d/i.test(loc_Part))
		{
			continue;
		}
		const coords = parse_DDO_Loc_String(loc_Part);
		if(!coords)
		{
			skipped.push("Line " + (i + 1) + " (" + label_Raw + "): could not parse ox/oy coordinates");
			continue;
		}
		const p_Key = normalize_Portal_Label_Key(label_Raw);
		if(!raw_Zones[current_Zone]) { raw_Zones[current_Zone] = {}; }
		raw_Zones[current_Zone][p_Key] = Object.assign({ label: label_Raw.replace(/\s*\([^)]*\)\s*$/g, "").trim() }, coords);
	}

	// Validate each zone for accidental wrong-side-of-door /loc entries (mismatched area i### or >2500m outlier)
	const parsed = {};
	let count = 0;
	for(const z of Object.keys(raw_Zones))
	{
		const entries = Object.entries(raw_Zones[z]);
		const area_Counts = new Map();
		for(let e = 0; e < entries.length; e++)
		{
			const ai = entries[e][1].area_I;
			if(ai !== null && ai !== undefined)
			{
				area_Counts.set(ai, (area_Counts.get(ai) || 0) + 1);
			}
		}
		let major_Area_I = null;
		let major_Count = 0;
		area_Counts.forEach((cnt, ai) => { if(cnt > major_Count) { major_Count = cnt; major_Area_I = ai; } });

		const xs = entries.map(e => e[1].x).sort((a, b) => a - b);
		const ys = entries.map(e => e[1].y).sort((a, b) => a - b);
		const med_X = xs[Math.floor(xs.length / 2)];
		const med_Y = ys[Math.floor(ys.length / 2)];

		for(let e = 0; e < entries.length; e++)
		{
			const [p_Key, pt] = entries[e];
			if(major_Area_I !== null && major_Count >= 2 && pt.area_I !== null && pt.area_I !== undefined && pt.area_I !== major_Area_I)
			{
				warnings.push(z + " -> " + pt.label + " skipped: area i" + pt.area_I + " != zone i" + major_Area_I + " (wrong side of door?)");
				continue;
			}
			if(entries.length >= 3 && Math.hypot(pt.x - med_X, pt.y - med_Y) > 2500)
			{
				warnings.push(z + " -> " + pt.label + " skipped: >2500m from zone median (wrong zone?)");
				continue;
			}
			if(!parsed[z]) { parsed[z] = {}; }
			parsed[z][p_Key] = pt;
			count++;
		}
	}
	return { zones: parsed, count: count, skipped: skipped, warnings: warnings };
}

function get_Merged_Portal_Coords_For_Zone(zone_Node, travel_Map)
{
	const base_Z = DDO_BUILTIN_PORTAL_COORDS[zone_Node] || null;
	const user_Z = (travel_Map && travel_Map.portal_Coords && travel_Map.portal_Coords[zone_Node]) ? travel_Map.portal_Coords[zone_Node] : null;
	if(!base_Z && !user_Z) { return null; }
	return Object.assign({}, base_Z || {}, user_Z || {});
}

function compute_Portal_Distance_Meters(pt_A, pt_B)
{
	if(!pt_A || !pt_B) { return null; }
	const dx = Number(pt_B.x || 0) - Number(pt_A.x || 0);
	const dy = Number(pt_B.y || 0) - Number(pt_A.y || 0);
	const dz = Math.abs(Number(pt_B.z || 0) - Number(pt_A.z || 0));
	// 2D horizontal distance + 0.5x vertical elevation penalty for stairs/ramps
	return Number((Math.hypot(dx, dy) + (0.5 * dz)).toFixed(1));
}

const _transit_Sim_Cache = new Map();

function get_Mobility_Cache_Signature(cfg)
{
	return (cfg.sustained_Speed_Pct || 130) + "|" + (cfg.sprint_Boost_Pct || 0) + "|" + (cfg.sprint_Uptime_Pct || 0)
		+ "|" + (cfg.mount_Speed_Pct || 0) + "|" + (cfg.mount_Summon_Sec || 0) + "|" + (cfg.pathing_Factor || 1.2)
		+ "|" + (cfg.vip_Public_Speed ? 1 : 0) + "|" + (cfg.tumble_Skill || 0) + "|" + (cfg.tumble_Charges || 2)
		+ "|" + (cfg.tumble_Feat_Defensive ? 1 : 0) + (cfg.tumble_Feat_Trick_Shot ? 1 : 0) + (cfg.tumble_Feat_Leg_Trick_Shot ? 1 : 0)
		+ "|" + (Array.isArray(cfg.leaps) ? cfg.leaps.join(",") : "");
}

function simulate_Distance_Transit_Seconds(raw_Meters, zone_Node, mobility_Cfg, opts = null)
{
	const cfg = Object.assign({}, DDO_MOBILITY_DEFAULTS, mobility_Cfg || {});
	const force_Mode = (opts && typeof opts.force_Mode === "string") ? opts.force_Mode : "";
	const is_Quest_Instance = Boolean(opts && opts.is_Quest === true);
	const path_Mult = (opts && opts.raw_Path_Exact === true) ? 1.0 : Math.max(1.0, Number(cfg.pathing_Factor || 1.2));
	const eff_Dist = Math.max(0, Number(raw_Meters || 0)) * path_Mult;
	if(eff_Dist <= 0.1)
	{
		return { seconds: 0, minutes: 0, mode: force_Mode === "mount" ? "mount" : "foot", effective_MPS: 0, eff_Meters: 0, foot_Sec: 0, mount_Sec: null };
	}

	// Mounts are disabled in quests (EXCEPT Gateway to Khyber & The Path to Madness) and in indoor/no-mount hubs
	// (All Wilderness areas EXCEPT The Restless Isles and Waterworks allow mounts!)
	const quest_Name = (opts && typeof opts.quest_Name === "string") ? opts.quest_Name.trim() : "";
	const can_Mount_Quest = is_Quest_Instance && Boolean(quest_Name) && DDO_MOUNTABLE_QUESTS.has(quest_Name);
	const is_Indoor = (is_Quest_Instance && !can_Mount_Quest) || (!is_Quest_Instance && DDO_INDOOR_NO_MOUNT_NODES.has(zone_Node));
	const is_Wilderness = !is_Quest_Instance && DDO_WILDERNESS_COMBAT_NODES.has(zone_Node);
	const tavern_Exit_M = Math.max(0, Number((opts && opts.tavern_Delay_M) || 0));
	const already_Mounted = Boolean(opts && opts.already_Mounted === true);
	const cache_Key = Math.round(eff_Dist * 4) + "|" + Math.round(tavern_Exit_M) + (already_Mounted ? "M" : "N") + "|" + (is_Indoor ? "I" : "O") + (is_Wilderness ? "W" : "P") + (is_Quest_Instance ? "Q" : "") + "|" + force_Mode + "|" + get_Mobility_Cache_Signature(cfg);
	const cached_Sim = _transit_Sim_Cache.get(cache_Key);
	if(cached_Sim) { return cached_Sim; }

	// VIP subscription grants +10% additive movement speed in public hubs (applies while mounted too; inactive in wilderness/quests)
	const vip_Bonus_Pct = (cfg.vip_Public_Speed && !is_Wilderness && !is_Quest_Instance) ? 10 : 0;

	// Sustained on-foot speed (also used during the 3s moving mount cast and while exiting a tavern suppression aura)
	const sust_Pct = Math.max(40, Number(cfg.sustained_Speed_Pct || 130));
	const sprint_Pct = Math.max(0, Number(cfg.sprint_Boost_Pct || 0));
	const sprint_Up = Math.max(0, Math.min(100, Number(cfg.sprint_Uptime_Pct || 0))) / 100;
	const foot_MPS = Math.max(1.0, DDO_BASE_RUN_SPEED_MPS * ((sust_Pct + vip_Bonus_Pct + (sprint_Pct * sprint_Up)) / 100));
	const cast_Run_MPS = Math.max(1.0, DDO_BASE_RUN_SPEED_MPS * ((sust_Pct + vip_Bonus_Pct) / 100));
	const tumble_Prof = get_Tumble_Mechanics_Profile(cfg);

	// 1. Mount time:
	// - Moving ~3.0s mount cast at on-foot speed (no leaps/tumble during cast)
	// - Tavern suppression pauses your mount WITHOUT dismounting you (tumbling while suppressed preserves it;
	//   leaps & Spring Attack cancel it). Once you exit the tavern aura: already_Mounted snaps back in 0s, else casts 3s while moving!
	let mount_Sec = Infinity;
	const mount_Pct = Math.max(0, Number(cfg.mount_Speed_Pct || 0));
	if(mount_Pct > 0 && !is_Indoor && force_Mode !== "foot")
	{
		const mount_MPS = DDO_BASE_RUN_SPEED_MPS * ((mount_Pct + vip_Bonus_Pct) / 100);
		const cast_Sec = already_Mounted ? 0 : Math.max(0, Number(cfg.mount_Summon_Sec !== undefined ? cfg.mount_Summon_Sec : DDO_MOBILITY_DEFAULTS.mount_Summon_Sec));
		// While walking out of a tavern suppression zone, tumbling is allowed without losing suppressed mount!
		let tav_Run_M = Math.min(eff_Dist, tavern_Exit_M);
		let tav_Sec = 0;
		if(tav_Run_M > 0.05)
		{
			const can_Tumble_Out = tumble_Prof.enabled && tumble_Prof.extra_Dist_M > 0;
			const eff_Tav_MPS = can_Tumble_Out
				? (cast_Run_MPS + Math.min(tumble_Prof.burst_Bonus_MPS * 0.55, tumble_Prof.extra_Dist_M / Math.max(0.8, tav_Run_M / cast_Run_MPS)))
				: cast_Run_MPS;
			tav_Sec = tav_Run_M / Math.max(1.0, eff_Tav_MPS);
		}
		const rem_After_Tav = Math.max(0, eff_Dist - tav_Run_M);
		const cast_Dist_M = cast_Sec * cast_Run_MPS;
		if(rem_After_Tav <= cast_Dist_M)
		{
			mount_Sec = tav_Sec + (rem_After_Tav / cast_Run_MPS);
		}
		else
		{
			mount_Sec = tav_Sec + cast_Sec + ((rem_After_Tav - cast_Dist_M) / mount_MPS);
		}
	}
	if(force_Mode === "mount")
	{
		const m_Res = {
			seconds: Number.isFinite(mount_Sec) ? Number(mount_Sec.toFixed(1)) : Infinity,
			minutes: Number.isFinite(mount_Sec) ? Number((mount_Sec / 60).toFixed(2)) : Infinity,
			mode: "mount",
			effective_MPS: (Number.isFinite(mount_Sec) && mount_Sec > 0) ? Number((eff_Dist / mount_Sec).toFixed(2)) : 0,
			eff_Meters: Math.round(eff_Dist),
			foot_Sec: null,
			mount_Sec: Number.isFinite(mount_Sec) ? Number(mount_Sec.toFixed(1)) : null
		};
		if(_transit_Sim_Cache.size > 4000) { _transit_Sim_Cache.clear(); }
		_transit_Sim_Cache.set(cache_Key, m_Res);
		return m_Res;
	}

	// 2. On-Foot (+ Sprint Boost + VIP public bonus + Leaps w/ 3s global leap CD & independent Spring Attack + Tumble) simulation
	const active_Moves = [];
	const leap_Ids = Array.isArray(cfg.leaps) ? cfg.leaps : [];
	for(let i = 0; i < leap_Ids.length; i++)
	{
		const def = DDO_LEAP_BY_ID.get(leap_Ids[i]);
		if(!def) { continue; }
		const eff_Recharge = (def.public_Fast && !is_Wilderness) ? def.cd : def.recharge;
		active_Moves.push({
			kind: "leap",
			is_Additive: false,
			bypasses_Global_CD: Boolean(def.bypasses_Global_Leap_CD),
			dist: def.dist,
			anim_Sec: 0.55,
			cd: def.cd,
			max_Charges: def.charges,
			charges: def.charges,
			recharge: eff_Recharge,
			next_CD: 0,
			recharge_Queue: []
		});
	}
	if(tumble_Prof.enabled && tumble_Prof.extra_Dist_M > 0)
	{
		active_Moves.push({
			kind: "tumble",
			is_Additive: true,
			bypasses_Global_CD: true,
			dist: tumble_Prof.extra_Dist_M,
			anim_Sec: tumble_Prof.anim_Sec,
			cd: tumble_Prof.anim_Sec + DDO_TUMBLE_CONFIG.recovery_Sec,
			max_Charges: tumble_Prof.charges,
			charges: tumble_Prof.charges,
			recharge: tumble_Prof.recharge_Sec,
			next_CD: 0,
			recharge_Queue: []
		});
	}

	let foot_Sec = eff_Dist / foot_MPS;
	let used_Leap = false;
	let used_Tumble = false;
	if(active_Moves.length > 0)
	{
		let t = 0;
		let pos = 0;
		let global_Lock_Until = 0;    // Enforces landing on ground before chaining another leap or tumble
		let global_Leap_CD_Until = 0; // Shared 3s global leap CD (bypassed & untouched by Spring Attack!)
		for(let step = 0; step < 120 && pos < eff_Dist - 0.05; step++)
		{
			// Find earliest time any move is available (tie-break toward higher net distance gain)
			let best_Idx = -1;
			let best_Ready_T = Infinity;
			let best_Net_Gain = -Infinity;
			for(let k = 0; k < active_Moves.length; k++)
			{
				const mv = active_Moves[k];
				const net_Gain = mv.is_Additive ? mv.dist : (mv.dist - (foot_MPS * mv.anim_Sec));
				if(net_Gain <= 0.05) { continue; }
				while(mv.recharge_Queue.length > 0 && mv.recharge_Queue[0] <= t + 1e-6)
				{
					mv.recharge_Queue.shift();
					mv.charges = Math.min(mv.max_Charges, mv.charges + 1);
				}
				let ready_T = Math.max(t, global_Lock_Until, mv.next_CD);
				if(mv.kind === "leap" && !mv.bypasses_Global_CD)
				{
					ready_T = Math.max(ready_T, global_Leap_CD_Until);
				}
				if(mv.charges <= 0)
				{
					if(mv.recharge_Queue.length > 0) { ready_T = Math.max(ready_T, mv.recharge_Queue[0]); }
					else { continue; }
				}
				if(ready_T < best_Ready_T - 1e-6 || (Math.abs(ready_T - best_Ready_T) <= 1e-6 && net_Gain > best_Net_Gain))
				{
					best_Ready_T = ready_T;
					best_Net_Gain = net_Gain;
					best_Idx = k;
				}
			}
			const run_Rem_T = (eff_Dist - pos) / foot_MPS;
			if(best_Idx === -1 || (t + run_Rem_T) <= best_Ready_T + 1e-6)
			{
				t += run_Rem_T;
				pos = eff_Dist;
				break;
			}
			// Run until next move is ready
			if(best_Ready_T > t)
			{
				pos += (best_Ready_T - t) * foot_MPS;
				t = best_Ready_T;
			}
			if(pos >= eff_Dist - 0.05) { break; }
			const mv = active_Moves[best_Idx];
			while(mv.recharge_Queue.length > 0 && mv.recharge_Queue[0] <= t + 1e-6)
			{
				mv.recharge_Queue.shift();
				mv.charges = Math.min(mv.max_Charges, mv.charges + 1);
			}
			if(mv.kind === "tumble") { used_Tumble = true; } else { used_Leap = true; }
			const step_Dist = mv.is_Additive ? ((foot_MPS * mv.anim_Sec) + mv.dist) : mv.dist;
			const rem = eff_Dist - pos;
			if(rem <= step_Dist)
			{
				t += mv.anim_Sec * (rem / step_Dist);
				pos = eff_Dist;
				break;
			}
			const t_Start = t;
			pos += step_Dist;
			t += mv.anim_Sec;
			global_Lock_Until = t + 0.15;
			mv.next_CD = t_Start + mv.cd;
			if(mv.kind === "leap" && !mv.bypasses_Global_CD)
			{
				global_Leap_CD_Until = Math.max(global_Leap_CD_Until, t_Start + DDO_GLOBAL_LEAP_CD_SEC);
			}
			if(mv.max_Charges < 50)
			{
				mv.charges = Math.max(0, mv.charges - 1);
				const last_Q = mv.recharge_Queue.length > 0 ? mv.recharge_Queue[mv.recharge_Queue.length - 1] : t_Start;
				mv.recharge_Queue.push(Math.max(t_Start, last_Q) + mv.recharge);
			}
		}
		if(pos < eff_Dist) { t += (eff_Dist - pos) / foot_MPS; }
		foot_Sec = Math.min(foot_Sec, t);
	}

	const mount_Wins = Number.isFinite(mount_Sec) && mount_Sec < foot_Sec;
	const best_Sec = mount_Wins ? mount_Sec : foot_Sec;
	const foot_Mode = (used_Leap && used_Tumble) ? "foot+leap+tumble" : (used_Leap ? "foot+leap" : (used_Tumble ? "foot+tumble" : "foot"));
	const sim_Res = {
		seconds: Number(best_Sec.toFixed(1)),
		minutes: Number((best_Sec / 60).toFixed(2)),
		mode: mount_Wins ? "mount" : foot_Mode,
		effective_MPS: best_Sec > 0 ? Number((eff_Dist / best_Sec).toFixed(2)) : 0,
		eff_Meters: Math.round(eff_Dist),
		foot_Sec: Number(foot_Sec.toFixed(1)),
		mount_Sec: Number.isFinite(mount_Sec) ? Number(mount_Sec.toFixed(1)) : null
	};
	if(_transit_Sim_Cache.size > 4000) { _transit_Sim_Cache.clear(); }
	_transit_Sim_Cache.set(cache_Key, sim_Res);
	return sim_Res;
}

function compute_Shortest_Travel_Paths_From(start_Nodes, access_Cfg, time_Rules, travel_Map, mobility_Cfg, start_Entry_Portal = "")
{
	const cfg = Object.assign({}, DDO_TRAVEL_ACCESS_DEFAULTS, access_Cfg || {});
	const rules = Object.assign({}, DDO_PROXIMITY_TIME_DEFAULTS, time_Rules || {});
	const mob = Object.assign({}, DDO_MOBILITY_DEFAULTS, mobility_Cfg || {});
	const min_Per_Load = Math.max(0, Number(rules.min_Per_Load));
	const walk_Extra_Min = Math.max(0, Number(rules.walk_Extra_Min));
	const tp_Over_Min = Math.max(0, Number(rules.teleport_Overhead_Sec !== undefined ? rules.teleport_Overhead_Sec : DDO_PROXIMITY_TIME_DEFAULTS.teleport_Overhead_Sec)) / 60.0;
	const hoh_Over_Min = Math.max(0, Number(rules.hall_Of_Heroes_Overhead_Sec !== undefined ? rules.hall_Of_Heroes_Overhead_Sec : DDO_PROXIMITY_TIME_DEFAULTS.hall_Of_Heroes_Overhead_Sec)) / 60.0;
	const std_TP_Def = Number((min_Per_Load + tp_Over_Min).toFixed(3));
	// Standard Teleport / D12 / Royal Guard Mask / Belt of Braided Beards / Dragonmark share an adjustable sky-mishap failure chance (default 3%, range 0–20%);
	// geometric recast recovery EV multiplies (cast + load) by 1 + p/(1-p) (~+0.46s at default 3% with 6s cast + 9s load). Greater TP & Expansion items have 0% mishap.
	const std_TP_Mishap_Def = Number((std_TP_Def * get_Teleport_Mishap_Multiplier(rules)).toFixed(4));
	const hoh_TP_Def = Number((min_Per_Load + hoh_Over_Min).toFixed(3));
	const tp_Cost = get_Effective_Method_Cost("stormreach_Teleporter", min_Per_Load, travel_Map);
	const ship_Board_Cost = get_Effective_Method_Cost("airship_Board", min_Per_Load, travel_Map);
	const ship_Cap_Walk_Min = Number((DDO_AIRSHIP_PHYSICS_DEFAULTS.captain_Walk_Sec / 60).toFixed(3));
	const ship_Nav_Cost = get_Effective_Method_Cost("airship_Navigate", Number((min_Per_Load + ship_Cap_Walk_Min).toFixed(3)), travel_Map);
	const ship_TP_Deck_Min = Number(((2 * min_Per_Load) + (DDO_AIRSHIP_PHYSICS_DEFAULTS.teleporter_Walk_Sec / 60)).toFixed(3));
	const spell_Tp_Cost = get_Effective_Method_Cost("teleport_Spell", std_TP_Mishap_Def, travel_Map);
	const belt_Tp_Cost = get_Effective_Method_Cost("belt_Braided_Beards", std_TP_Mishap_Def, travel_Map);
	const mask_Tp_Cost = get_Effective_Method_Cost("royal_Guard_Mask", std_TP_Mishap_Def, travel_Map);
	const dm_Tp_Cost = get_Effective_Method_Cost("dragonmark_Passage", std_TP_Mishap_Def, travel_Map);
	const spell_Gtp_Cost = get_Effective_Method_Cost("greater_Teleport", std_TP_Def, travel_Map);
	const d12_Cost = get_Effective_Method_Cost("marketplace_D12", std_TP_Mishap_Def, travel_Map);
	const est_Key_Cost = get_Effective_Method_Cost("key_Eveningstar", std_TP_Def, travel_Map);
	const hoh_Cost = get_Effective_Method_Cost("hall_Of_Heroes_Passport", hoh_TP_Def, travel_Map);
	const exp_Cost = get_Effective_Method_Cost("expansion_Teleport", std_TP_Def, travel_Map);
	const has_Any_Override = Boolean(travel_Map && (
		(travel_Map.edge_Overrides && Object.keys(travel_Map.edge_Overrides).length > 0)
		|| (travel_Map.turn_Overrides && Object.keys(travel_Map.turn_Overrides).length > 0)
		|| (travel_Map.portal_Coords && Object.keys(travel_Map.portal_Coords).length > 0)
	));
	const use_Time_Cost = (min_Per_Load > 0 || walk_Extra_Min > 0 || tp_Cost > 0 || ship_Board_Cost > 0 || ship_Nav_Cost > 0 || has_Any_Override);

	const adj = new Map();
	const push_Directed = (u, v, loads, default_Min, load_Min, label, is_Walk, exit_Portal, next_Arr_Portal, check_Override = true) =>
	{
		if(!u || !v || u === v) { return; }
		let ov_Min = null;
		if(check_Override && travel_Map)
		{
			const ov = get_Override_Minutes_For_Edge(u, v, travel_Map);
			if(ov) { ov_Min = ov.minutes; }
		}
		if(!adj.has(u)) { adj.set(u, []); }
		adj.get(u).push({
			to: v,
			loads: loads,
			default_Min: default_Min,
			load_Min: load_Min,
			ov_Min: ov_Min,
			label: label,
			is_Walk: is_Walk,
			exit_Portal: exit_Portal,
			next_Arr_Portal: next_Arr_Portal
		});
	};
	const add_Edge = (u, v, loads, default_Min, load_Min, label, directed, is_Walk, exit_U, next_V, exit_V, next_U) =>
	{
		push_Directed(u, v, loads, default_Min, load_Min, label, is_Walk, exit_U, next_V, true);
		if(!directed) { push_Directed(v, u, loads, default_Min, load_Min, label, is_Walk, exit_V, next_U, true); }
	};

	// 1. Base world walk/gate transitions (arriving in v through u's gate!)
	const base_Walk_Min = min_Per_Load + walk_Extra_Min;
	for(let i = 0; i < DDO_TRAVEL_BASE_EDGES.length; i++)
	{
		const a = DDO_TRAVEL_BASE_EDGES[i][0];
		const b = DDO_TRAVEL_BASE_EDGES[i][1];
		add_Edge(a, b, 1, base_Walk_Min, min_Per_Load, "walk/gate", false, true, b, a, a, b);
	}

	// 2. Stormreach public teleporters (always available in-game; Marketplace (North) is 2-way at __Teleporter__, while 'Marketplace' South is 1-way inbound landing at the Harbor gate!)
	for(let i = 0; i < DDO_STORMREACH_TELEPORTER_NODES.length; i++)
	{
		for(let j = i + 1; j < DDO_STORMREACH_TELEPORTER_NODES.length; j++)
		{
			const a = DDO_STORMREACH_TELEPORTER_NODES[i];
			const b = DDO_STORMREACH_TELEPORTER_NODES[j];
			const lbl_AB = (b === "Marketplace") ? "Stormreach Teleporter (North)" : "Stormreach Teleporter";
			const lbl_BA = (a === "Marketplace") ? "Stormreach Teleporter (North)" : "Stormreach Teleporter";
			push_Directed(a, b, 1, tp_Cost, tp_Cost, lbl_AB, false, "__Teleporter__", "__Teleporter__", true);
			push_Directed(b, a, 1, tp_Cost, tp_Cost, lbl_BA, false, "__Teleporter__", "__Teleporter__", true);
			// One-way inbound 'Marketplace' South teleporter destination (lands at Marketplace's Harbor gate!)
			if(b === "Marketplace")
			{
				push_Directed(a, "Marketplace", 1, tp_Cost, tp_Cost, "Stormreach Teleporter (Marketplace South 1-way)", false, "__Teleporter__", "Harbor", false);
			}
			else if(a === "Marketplace")
			{
				push_Directed(b, "Marketplace", 1, tp_Cost, tp_Cost, "Stormreach Teleporter (Marketplace South 1-way)", false, "__Teleporter__", "Harbor", false);
			}
		}
	}

	// 3. Guild Airship (3-Zone model: Arrival Deck w/ 3s Buff Bar + 5s walk to Captain; optional outbound-only Stormreach Teleporter on 3rd deck: +1 load & ~10s walk)
	const valid_Starts = (Array.isArray(start_Nodes) ? start_Nodes : [start_Nodes]).filter(Boolean);
	const starts_On_Airship = valid_Starts.includes("__Guild_Airship__");
	if(cfg.guild_Airship || starts_On_Airship)
	{
		const airship_Node = "__Guild_Airship__";
		if(cfg.guild_Airship)
		{
			for(let i = 0; i < DDO_AIRSHIP_TOWER_DEPARTURE_NODES.length; i++)
			{
				const dep = DDO_AIRSHIP_TOWER_DEPARTURE_NODES[i];
				push_Directed(dep, airship_Node, 1, ship_Board_Cost, ship_Board_Cost, "Airship Tower", false, "__Guild_Airship__", "__Default__", true);
			}
		}
		for(let i = 0; i < DDO_AIRSHIP_DESTINATION_NODES.length; i++)
		{
			const dst = DDO_AIRSHIP_DESTINATION_NODES[i];
			push_Directed(airship_Node, dst, 1, ship_Nav_Cost, ship_Nav_Cost, "Guild Airship (Captain)", false, dst, "__Guild_Airship__", true);
		}
		// Optional outbound-only Guild Airship Stormreach Teleporter (3rd loading zone, ~10s walk; opens Gatekeeper's Grove, Lordsmarch Plaza, Hall of Heroes & Marketplace South 1-way!)
		if(cfg.guild_Airship_Teleporter)
		{
			for(let i = 0; i < DDO_STORMREACH_TELEPORTER_NODES.length; i++)
			{
				const dst = DDO_STORMREACH_TELEPORTER_NODES[i];
				const lbl = dst === "Marketplace" ? "Airship Teleporter (Marketplace North)" : "Airship Stormreach Teleporter";
				push_Directed(airship_Node, dst, 2, ship_TP_Deck_Min, ship_TP_Deck_Min, lbl, false, dst, "__Teleporter__", false);
				if(dst === "Marketplace")
				{
					push_Directed(airship_Node, "Marketplace", 2, ship_TP_Deck_Min, ship_TP_Deck_Min, "Airship Teleporter (Marketplace South 1-way)", false, dst, "Harbor", false);
				}
			}
		}
	}

	// 4. User custom connections
	const custom_Edges = (travel_Map && Array.isArray(travel_Map.custom_Edges)) ? travel_Map.custom_Edges : [];
	for(let i = 0; i < custom_Edges.length; i++)
	{
		const ce = custom_Edges[i];
		if(!ce || !ce.from || !ce.to) { continue; }
		const cm = Math.max(0, Number(ce.minutes || 0));
		add_Edge(ce.from, ce.to, 1, cm, cm, ce.label || "Custom", ce.bidirectional === false, false, ce.to, ce.from, ce.from, ce.to);
	}

	const global_Jumps = [];
	const add_Global = (dest_List, label, jump_Min) =>
	{
		for(let i = 0; i < dest_List.length; i++)
		{
			global_Jumps.push({ dest: dest_List[i], label: label, minutes: jump_Min });
		}
	};
	if(cfg.teleport_Spell) { add_Global(DDO_TELEPORT_SPELL_DESTINATIONS, "Teleport", spell_Tp_Cost); }
	if(cfg.belt_Braided_Beards) { add_Global(DDO_TELEPORT_SPELL_DESTINATIONS, "Belt of Braided Beards", belt_Tp_Cost); }
	if(cfg.royal_Guard_Mask) { add_Global(DDO_TELEPORT_SPELL_DESTINATIONS, "Royal Guard Mask", mask_Tp_Cost); }
	if(cfg.dragonmark_Passage) { add_Global(DDO_TELEPORT_SPELL_DESTINATIONS, "Dragonmark Teleport", dm_Tp_Cost); }
	if(cfg.greater_Teleport)
	{
		add_Global(DDO_GREATER_TELEPORT_DESTINATIONS, "Greater Teleport", spell_Gtp_Cost);
	}
	if(cfg.marketplace_D12) { add_Global(["Marketplace"], "Marketplace D12", d12_Cost); }
	if(cfg.key_Eveningstar) { add_Global(["Eveningstar"], "Key to Eveningstar", est_Key_Cost); }
	if(cfg.hall_Of_Heroes_Passport) { add_Global(["Hall of Heroes"], "Hall of Heroes Passport", hoh_Cost); }
	if(cfg.bottle_Of_Mist) { add_Global(["Barovia"], "Bottle of Mist", exp_Cost); }
	if(cfg.sharn_Boarding_Pass) { add_Global(["Sharn"], "Sharn Boarding Pass", exp_Cost); }
	if(cfg.feywild_Tuning_Fork) { add_Global(["The Feywild"], "Feywild Tuning Fork", exp_Cost); }
	if(cfg.saltmarsh_Teleport) { add_Global(["Saltmarsh"], "Saltmarsh Teleport", exp_Cost); }
	if(cfg.isle_Of_Dread_Teleport) { add_Global(["Isle of Dread"], "Isle of Dread Teleport", exp_Cost); }
	if(cfg.morgrave_Teleport) { add_Global(["Morgrave University"], "Morgrave Teleport", exp_Cost); }
	if(cfg.myth_Drannor_Teleport) { add_Global(["Myth Drannor"], "Myth Drannor Teleport", exp_Cost); }
	if(cfg.lamordia_Teleport) { add_Global(["Lamordia"], "Lamordia Teleport", exp_Cost); }
	if(cfg.darklake_Teleport) { add_Global(["The Darklake"], "Darklake Teleport", exp_Cost); }

	// Precompute merged portal maps & resolve leg minutes given (arr_Portal -> u -> e)
	const portal_Cache = new Map();
	const get_Portals = (z) =>
	{
		if(!portal_Cache.has(z)) { portal_Cache.set(z, get_Merged_Portal_Coords_For_Zone(z, travel_Map)); }
		return portal_Cache.get(z);
	};
	const turn_Ov = (travel_Map && travel_Map.turn_Overrides) ? travel_Map.turn_Overrides : null;

	const resolve_Leg_Minutes = (u, arr_Portal, e) =>
	{
		// Priority 1: Exact turn override turn::A->B->C (manual or DDO Audit auto-learned)
		if(turn_Ov && arr_Portal)
		{
			const tk = make_Turn_Travel_Key(arr_Portal, u, e.to);
			if(turn_Ov[tk] && Number.isFinite(Number(turn_Ov[tk].minutes)) && Number(turn_Ov[tk].minutes) >= 0)
			{
				return { minutes: Number(turn_Ov[tk].minutes), is_Custom: true, used_Portal: false };
			}
		}
		// Priority 2: Portal /loc 3D metric coordinates + Character Mobility Physics (with split ::in arrival / ::out entrance support)!
		const p_Map = get_Portals(u);
		if(p_Map && e.exit_Portal)
		{
			const start_Pt = p_Map[arr_Portal + "::in"] || p_Map[arr_Portal] || p_Map["__Default__"] || p_Map["__Teleport__"];
			const end_Pt = p_Map[e.exit_Portal + "::out"] || p_Map[e.exit_Portal];
			if(start_Pt && end_Pt)
			{
				const dist_M = compute_Portal_Distance_Meters(start_Pt, end_Pt);
				const sim = simulate_Distance_Transit_Seconds(dist_M, u, mob);
				const leg_Min = Number((e.load_Min + sim.minutes).toFixed(2));
				return { minutes: leg_Min, is_Custom: true, used_Portal: true };
			}
		}
		// Priority 3: Directed / bidirectional edge override
		if(e.ov_Min !== null)
		{
			return { minutes: e.ov_Min, is_Custom: true, used_Portal: false };
		}
		// Priority 4: Formula default
		return { minutes: e.default_Min, is_Custom: false, used_Portal: false };
	};

	// Turn-Aware State-Space Dijkstra over (zone || arrival_Portal) with Binary Min-Heap (O((V+E) log V))
	const make_State = (z, arr) => z + "||" + arr;
	const cost_Map = new Map();
	const min_Map = new Map();
	const loads_Map = new Map();
	const walks_Map = new Map();
	const custom_Used_Map = new Map();
	const portal_Used_Map = new Map();
	const prev = new Map();
	const visited = new Set();

	const heap_St = [];
	const heap_C = [];
	const heap_Push = (st, c) =>
	{
		let idx = heap_St.length;
		heap_St.push(st);
		heap_C.push(c);
		while(idx > 0)
		{
			const par = (idx - 1) >> 1;
			if(heap_C[par] <= c) { break; }
			heap_St[idx] = heap_St[par];
			heap_C[idx] = heap_C[par];
			idx = par;
		}
		heap_St[idx] = st;
		heap_C[idx] = c;
	};
	const heap_Pop = () =>
	{
		const top_St = heap_St[0];
		const top_C = heap_C[0];
		const last_St = heap_St.pop();
		const last_C = heap_C.pop();
		const n = heap_St.length;
		if(n > 0)
		{
			let idx = 0;
			const half = n >> 1;
			while(idx < half)
			{
				let ch = (idx << 1) + 1;
				if(ch + 1 < n && heap_C[ch + 1] < heap_C[ch]) { ch++; }
				if(last_C <= heap_C[ch]) { break; }
				heap_St[idx] = heap_St[ch];
				heap_C[idx] = heap_C[ch];
				idx = ch;
			}
			heap_St[idx] = last_St;
			heap_C[idx] = last_C;
		}
		return [top_St, top_C];
	};

	const init_Arr = start_Entry_Portal || "__Default__";
	for(let i = 0; i < valid_Starts.length; i++)
	{
		const sk = make_State(valid_Starts[i], init_Arr);
		cost_Map.set(sk, 0);
		min_Map.set(sk, 0);
		loads_Map.set(sk, 0);
		walks_Map.set(sk, 0);
		custom_Used_Map.set(sk, false);
		portal_Used_Map.set(sk, false);
		heap_Push(sk, 0);
	}

	while(heap_St.length > 0)
	{
		const [u_State, best_C] = heap_Pop();
		if(visited.has(u_State)) { continue; }
		visited.add(u_State);

		const sep = u_State.indexOf("||");
		const u = u_State.slice(0, sep);
		const arr_Portal = u_State.slice(sep + 2);
		const u_Loads = loads_Map.get(u_State) || 0;
		const u_Walks = walks_Map.get(u_State) || 0;
		const u_Min = min_Map.get(u_State) || 0;
		const u_Custom = Boolean(custom_Used_Map.get(u_State));
		const u_Portal = Boolean(portal_Used_Map.get(u_State));

		// Relax standard + custom edges
		const edges = adj.get(u) || [];
		for(let i = 0; i < edges.length; i++)
		{
			const e = edges[i];
			const leg = resolve_Leg_Minutes(u, arr_Portal, e);
			const step_Cost = use_Time_Cost ? leg.minutes : e.loads;
			const nc = best_C + step_Cost;
			const v_State = make_State(e.to, e.next_Arr_Portal || "__Default__");
			const prev_Best = cost_Map.has(v_State) ? cost_Map.get(v_State) : Infinity;
			if(nc < prev_Best - 1e-9)
			{
				cost_Map.set(v_State, nc);
				min_Map.set(v_State, u_Min + leg.minutes);
				loads_Map.set(v_State, u_Loads + e.loads);
				walks_Map.set(v_State, u_Walks + (e.is_Walk ? 1 : 0));
				custom_Used_Map.set(v_State, u_Custom || leg.is_Custom);
				portal_Used_Map.set(v_State, u_Portal || leg.used_Portal);
				prev.set(v_State, { from_State: u_State, from_Zone: u, label: e.label });
				heap_Push(v_State, nc);
			}
		}

		// Relax global 1-load teleports from starting position (arrives at __Teleport__ or __Teleport_Alt__ spawn!)
		if(u_Loads === 0)
		{
			for(let i = 0; i < global_Jumps.length; i++)
			{
				const g = global_Jumps[i];
				if(g.dest === u) { continue; }
				const jump_Cost = use_Time_Cost ? g.minutes : 1;
				const dst_Portals = get_Portals(g.dest);
				const tp_Arrivals = (dst_Portals && dst_Portals["__Teleport_Alt__"]) ? ["__Teleport__", "__Teleport_Alt__"] : ["__Teleport__"];
				for(let ta = 0; ta < tp_Arrivals.length; ta++)
				{
					const v_State = make_State(g.dest, tp_Arrivals[ta]);
					const prev_Best = cost_Map.has(v_State) ? cost_Map.get(v_State) : Infinity;
					if(jump_Cost < prev_Best - 1e-9)
					{
						cost_Map.set(v_State, jump_Cost);
						min_Map.set(v_State, g.minutes);
						loads_Map.set(v_State, 1);
						walks_Map.set(v_State, 0);
						custom_Used_Map.set(v_State, false);
						portal_Used_Map.set(v_State, false);
						prev.set(v_State, { from_State: u_State, from_Zone: u, label: g.label });
						heap_Push(v_State, jump_Cost);
					}
				}
			}
		}
	}

	// Pick best arrival state for each destination zone
	const best_State_By_Zone = new Map();
	for(const [st, c] of cost_Map.entries())
	{
		const z = st.slice(0, st.indexOf("||"));
		if(z === "__Guild_Airship__") { continue; }
		const prev_Best = best_State_By_Zone.get(z);
		if(!prev_Best || c < prev_Best.cost - 1e-9)
		{
			best_State_By_Zone.set(z, { state: st, cost: c });
		}
	}

	// Reconstruct concise route descriptions and computed transit minutes
	const result = new Map();
	for(const [node, rec] of best_State_By_Zone.entries())
	{
		const st = rec.state;
		const loads = loads_Map.get(st) || 0;
		const walk_Hops = walks_Map.get(st) || 0;
		const est_Min = Number(Math.max(0, Number(min_Map.get(st) || 0)).toFixed(2));
		const used_Custom = Boolean(custom_Used_Map.get(st));
		const used_Portal = Boolean(portal_Used_Map.get(st));
		if(loads === 0)
		{
			result.set(node, { loads: 0, walk_Hops: 0, minutes: 0, used_Custom: false, used_Portal: false, via_Label: "Here", route_Text: "0 loads (Already here)" });
			continue;
		}
		const steps = [];
		let cur_St = st;
		let guard = 0;
		let first_Method = "";
		let used_Airship = false;
		while(prev.has(cur_St) && guard < 12)
		{
			const p = prev.get(cur_St);
			const z = cur_St.slice(0, cur_St.indexOf("||"));
			if(z === "__Guild_Airship__")
			{
				steps.unshift("Airship");
				used_Airship = true;
			}
			else
			{
				steps.unshift(z);
			}
			first_Method = p.label;
			cur_St = p.from_State;
			guard++;
		}
		const via_Label = (first_Method === "Airship Tower" || (used_Airship && first_Method === "Guild Airship"))
			? "Guild Airship"
			: (first_Method || "walk/gate");
		const via_Prefix = (first_Method && first_Method !== "walk/gate" && first_Method !== "Airship Tower")
			? (first_Method + " → ")
			: "";
		const route_Str = loads + (loads === 1 ? " load (" : " loads (") + via_Prefix + steps.join(" → ") + ")";
		result.set(node, {
			loads: loads,
			walk_Hops: walk_Hops,
			minutes: est_Min,
			used_Custom: used_Custom,
			used_Portal: used_Portal,
			via_Label: via_Label,
			route_Text: route_Str
		});
	}
	return result;
}

function convert_Loading_Zones_To_Proximity_Score(loads, same_Exact_Zone = false)
{
	if(loads === null || loads === undefined || !Number.isFinite(loads)) { return 0.0; }
	if(loads <= 0) { return same_Exact_Zone ? 5.0 : 4.5; }
	if(loads === 1) { return 3.5; }
	if(loads === 2) { return 2.2; }
	if(loads === 3) { return 1.2; }
	if(loads === 4) { return 0.5; }
	return 0.0;
}

/* ---------- Modern Percentage-Based Damage Reduction (DR), Spell Mechanics & Elemental Immunities ---------- */
// Modern DDO combat defense rules (trivial DR/Magic +1 weapon bypass & minor elemental resistances are omitted):
// - Physical type (Bludgeon / Slashing / Piercing): 25% physical DR unless bypassed (may scale in Epic/Legendary)
// - Material or Alignment (Silver, Cold Iron, Adamantine, Byeshk, Good, Lawful, Chaotic): 50% physical DR unless bypassed
// - Unbypassable (DR/-): 25% flat physical DR (most spells & elemental weapon damage still bypass)
// - Incorporeal (Ghost Touch): 50% miss chance unless bypassed by Ghost Touch / Ethereal
// - Dispellable Mantle of Invulnerability (Magic -20%): grants +25 MRR (~20% magical dmg reduction; Untyped, Bane, and Physical spell damage bypass)
// - Golem Energy Absorption (Energy Absorption -50%): ~50% reduced damage from most spells, with specific bypassing damage types
// - Elemental Absorption (Fire/Acid/Electric Absorption): specific element HEALS that enemy!
// - Elemental Immunities (Fire/Cold/Electric/Acid Immunity): 100% immune to that element
const MONSTER_TYPE_DR_TABLE = {
	"Skeleton":          { bypass: "Bludgeon",             pct: 25, kind: "phys",     note: "25% physical DR (bypass: Bludgeon)" },
	"Zombie":            { bypass: "Slashing",             pct: 25, kind: "phys",     note: "25% physical DR (bypass: Slashing)" },
	"Mummy":             { bypass: "DR/-",                 pct: 25, kind: "unbypass", note: "25% flat physical DR (spells & elemental damage bypass; vulnerable to Fire)" },
	"Lich":              [
		{ bypass: "Magic -20%", pct: 20,  kind: "mantle", label: "Magic -20%", note: "Dispellable Mantle of Invulnerability (+25 MRR): reduces magical damage by ~20% (Untyped, Bane, and Physical spell damage bypass)" },
		{ bypass: "Bludgeon",   pct: 25,  kind: "phys",   note: "25% physical DR (bypass: Bludgeon)" },
		{ bypass: "Cold Immune",  pct: 100, kind: "imm",    label: "Cold Immunity",  note: "Immune to Cold damage" },
		{ bypass: "Elec Immune",  pct: 100, kind: "imm",    label: "Electric Immunity",  note: "Immune to Electric damage" }
	],
	"Wraith":            { bypass: "Ghost Touch",          pct: 50, kind: "incorp",   note: "Incorporeal: 50% miss chance (bypass: Ghost Touch)" },
	"Shadow":            { bypass: "Ghost Touch",          pct: 50, kind: "incorp",   note: "Incorporeal: 50% miss chance (bypass: Ghost Touch)" },
	"Forgewraith":       [
		{ bypass: "Ghost Touch",  pct: 50,  kind: "incorp", note: "Incorporeal: 50% miss chance (bypass: Ghost Touch)" },
		{ bypass: "Fire Immune",    pct: 100, kind: "imm",    label: "Fire Immune",    note: "Immune to Fire damage" }
	],
	"Quell":             { bypass: "Ghost Touch",          pct: 50, kind: "incorp",   note: "Incorporeal: 50% miss chance (bypass: Ghost Touch)" },
	"Wheep":             [
		{ bypass: "Good",         pct: 50,  kind: "mat",    note: "50% physical DR (bypass: Good)" },
		{ bypass: "Cold Immune",    pct: 100, kind: "imm",    label: "Cold Immune",    note: "Immune to Cold damage" }
	],
	"Iron Golem":        [
		{ bypass: "Adamantine",     pct: 50,  kind: "mat",    note: "50% physical DR (bypass: Adamantine)" },
		{ bypass: "Energy Abs. -50%", pct: 50, kind: "spell",  label: "Energy Abs. -50%", note: "Iron Golem Energy Absorption: ~50% reduced damage from most spells (Bypassed by: Force, Untyped, Sonic, Rust; Electricity slows)" },
		{ bypass: "Fire Absorbs",     pct: 100, kind: "absorb", label: "Fire Absorbs",      note: "Elemental Absorption: Fire damage HEALS Iron Golems!" }
	],
	"Clay Golem":        [
		{ bypass: "Adamantine + Bludgeon", pct: 50, kind: "mat", note: "50% physical DR (bypass: Adamantine + Bludgeon)" },
		{ bypass: "Energy Abs. -50%", pct: 50, kind: "spell",  label: "Energy Abs. -50%", note: "Clay Golem Energy Absorption: ~50% reduced damage from most spells (Bypassed by: Force, Untyped, Disintegrate; Cold slows)" },
		{ bypass: "Acid Absorbs",     pct: 100, kind: "absorb", label: "Acid Absorbs",      note: "Elemental Absorption: Acid damage HEALS Clay Golems!" }
	],
	"Flesh Golem":       [
		{ bypass: "Adamantine",     pct: 50,  kind: "mat",    note: "50% physical DR (bypass: Adamantine)" },
		{ bypass: "Energy Abs. -50%", pct: 50, kind: "spell",  label: "Energy Abs. -50%", note: "Flesh Golem Energy Absorption: ~50% reduced damage from most spells (Bypassed by: Force, Untyped, Sonic; Fire & Cold slow)" },
		{ bypass: "Elec Absorbs",     pct: 100, kind: "absorb", label: "Elec Absorbs",      note: "Elemental Absorption: Electricity damage HEALS Flesh Golems!" }
	],
	"Stone Golem":       [
		{ bypass: "Adamantine",     pct: 50,  kind: "mat",    note: "50% physical DR (bypass: Adamantine)" },
		{ bypass: "Energy Abs. -50%", pct: 50, kind: "spell",  label: "Energy Abs. -50%", note: "Stone Golem Energy Absorption: ~50% reduced damage from most spells (Bypassed by: Force, Untyped, Sonic, Slow / Transmute Rock to Mud)" }
	],
	"Warforged Titan":   { bypass: "Adamantine",           pct: 50, kind: "mat",      note: "50% physical DR (bypass: Adamantine)" },
	"Iron Defender":     { bypass: "Adamantine",           pct: 50, kind: "mat",      note: "50% physical DR on Elite/Reaper (bypass: Adamantine)" },
	"Magefire Cannon":   { bypass: "Adamantine",           pct: 50, kind: "mat",      note: "50% physical DR (bypass: Adamantine)" },
	"Animated Object":   { bypass: "Adamantine",           pct: 50, kind: "mat",      note: "50% physical DR / Hardness (bypass: Adamantine)" },
	"Gargoyle":          { bypass: "Adamantine",           pct: 50, kind: "mat",      note: "50% physical DR (bypass: Adamantine)" },
	"Bearded Devil":     [
		{ bypass: "Silver + Good", pct: 50,  kind: "mat", note: "50% physical DR (bypass: Silver + Good)" },
		{ bypass: "Fire Immune",     pct: 100, kind: "imm", label: "Fire Immune", note: "Devils are immune to Fire (high Acid/Cold resistance)" }
	],
	"Horned Devil":      [
		{ bypass: "Silver + Good", pct: 50,  kind: "mat", note: "50% physical DR (bypass: Silver + Good)" },
		{ bypass: "Fire Immune",     pct: 100, kind: "imm", label: "Fire Immune", note: "Devils are immune to Fire (high Acid/Cold resistance)" }
	],
	"Orthon":            [
		{ bypass: "Silver + Good", pct: 50,  kind: "mat", note: "50% physical DR (bypass: Silver + Good)" },
		{ bypass: "Fire Immune",     pct: 100, kind: "imm", label: "Fire Immune", note: "Devils are immune to Fire" }
	],
	"Abishai":           { bypass: "Good",                 pct: 50, kind: "mat",      note: "50% physical DR (bypass: Good); elemental immunity varies by color (Red=Fire, White=Cold, Blue=Elec, Black=Acid)" },
	"Hellcat":           [
		{ bypass: "Good",          pct: 50,  kind: "mat", note: "50% physical DR (bypass: Good)" },
		{ bypass: "Fire Immune",     pct: 100, kind: "imm", label: "Fire Immune", note: "Immune to Fire" }
	],
	"Hell Hound":        { bypass: "Fire Immune",            pct: 100, kind: "imm",     label: "Fire Immune", note: "Immune to Fire (vulnerable to Cold)" },
	"Efreet":            { bypass: "Fire Immune",            pct: 100, kind: "imm",     label: "Fire Immune", note: "Immune to Fire (vulnerable to Cold)" },
	"Fire Giant":        { bypass: "Fire Immune",            pct: 100, kind: "imm",     label: "Fire Immune", note: "Immune to Fire (vulnerable to Cold)" },
	"Dretch":            [
		{ bypass: "Cold Iron + Good", pct: 50,  kind: "mat", note: "50% physical DR (bypass: Cold Iron or Good)" },
		{ bypass: "Elec Immune",        pct: 100, kind: "imm", label: "Elec Immune", note: "Demons are immune to Electricity" }
	],
	"Hezrou":            [
		{ bypass: "Cold Iron + Good", pct: 50,  kind: "mat", note: "50% physical DR (bypass: Cold Iron + Good)" },
		{ bypass: "Elec Immune",        pct: 100, kind: "imm", label: "Elec Immune", note: "Demons are immune to Electricity" }
	],
	"Glabrezu":          [
		{ bypass: "Cold Iron + Good", pct: 50,  kind: "mat", note: "50% physical DR (bypass: Cold Iron + Good)" },
		{ bypass: "Elec Immune",        pct: 100, kind: "imm", label: "Elec Immune", note: "Demons are immune to Electricity" }
	],
	"Marilith":          [
		{ bypass: "Cold Iron + Good", pct: 50,  kind: "mat", note: "50% physical DR (bypass: Cold Iron + Good)" },
		{ bypass: "Elec Immune",        pct: 100, kind: "imm", label: "Elec Immune", note: "Demons are immune to Electricity" }
	],
	"Succubus":          [
		{ bypass: "Cold Iron + Good", pct: 50,  kind: "mat", note: "50% physical DR (bypass: Cold Iron or Good)" },
		{ bypass: "Elec Immune",        pct: 100, kind: "imm", label: "Elec Immune", note: "Demons are immune to Electricity" }
	],
	"Flesh Render":      [
		{ bypass: "Cold Iron + Good", pct: 50,  kind: "mat", note: "50% physical DR (bypass: Cold Iron + Good)" },
		{ bypass: "Elec Immune",        pct: 100, kind: "imm", label: "Elec Immune", note: "Demons are immune to Electricity" }
	],
	"Ice Flenser":       [
		{ bypass: "Cold Iron + Good", pct: 50,  kind: "mat", note: "50% physical DR (bypass: Cold Iron + Good)" },
		{ bypass: "Cold Immune",        pct: 100, kind: "imm", label: "Cold Immune", note: "Immune to Cold (vulnerable to Fire)" },
		{ bypass: "Elec Immune",        pct: 100, kind: "imm", label: "Elec Immune", note: "Demons are immune to Electricity" }
	],
	"Fire Reaver":       [
		{ bypass: "Cold Iron + Good", pct: 50,  kind: "mat", note: "50% physical DR (bypass: Cold Iron + Good)" },
		{ bypass: "Fire Immune",        pct: 100, kind: "imm", label: "Fire Immune", note: "Immune to Fire (vulnerable to Cold)" },
		{ bypass: "Elec Immune",        pct: 100, kind: "imm", label: "Elec Immune", note: "Demons are immune to Electricity" }
	],
	"Draegloth":         [
		{ bypass: "Cold Iron + Good", pct: 50,  kind: "mat", note: "50% physical DR (bypass: Cold Iron + Good)" },
		{ bypass: "Elec Immune",        pct: 100, kind: "imm", label: "Elec Immune", note: "Half-fiend demon: immune to Electricity" }
	],
	"Rakshasa":          { bypass: "Piercing + Good",      pct: 50, kind: "mat",      note: "50% physical DR (bypass: Piercing + Good); high Spell Resistance (requires Spell Penetration)" },
	"Yugoloth":          [
		{ bypass: "Good",      pct: 50,  kind: "mat", note: "50% physical DR (bypass: Good)" },
		{ bypass: "Acid Immune", pct: 100, kind: "imm", label: "Acid Immune", note: "Yugoloths are immune to Acid" }
	],
	"Quori":             { bypass: "Good",                 pct: 50, kind: "mat",      note: "50% physical DR (bypass: Good)" },
	"Eladrin":           [
		{ bypass: "Cold Iron + Evil", pct: 50,  kind: "mat", note: "50% physical DR (bypass: Cold Iron + Evil)" },
		{ bypass: "Elec Immune",        pct: 100, kind: "imm", label: "Elec Immune", note: "Eladrin are immune to Electricity" }
	],
	"Mind Flayer":       { bypass: "Byeshk",               pct: 50, kind: "mat",      note: "50% physical DR on Daelkyr/Taken flayers (bypass: Byeshk)" },
	"Werewolf":          { bypass: "Silver",               pct: 50, kind: "mat",      note: "50% physical DR (bypass: Silver)" },
	"Satyr":             { bypass: "Cold Iron",            pct: 50, kind: "mat",      note: "50% physical DR (bypass: Cold Iron)" },
	"Earth Elemental":   { bypass: "DR/-",                 pct: 25, kind: "unbypass", note: "25% flat physical DR on larger elementals (spells & elemental damage bypass)" },
	"Fire Elemental":    [
		{ bypass: "DR/-",      pct: 25,  kind: "unbypass", note: "25% flat physical DR on larger elementals (spells & elemental damage bypass)" },
		{ bypass: "Fire Immune", pct: 100, kind: "imm",      label: "Fire Immune", note: "Immune to Fire (vulnerable to Cold)" }
	],
	"Air Elemental":     [
		{ bypass: "DR/-",      pct: 25,  kind: "unbypass", note: "25% flat physical DR on larger elementals (spells & elemental damage bypass)" },
		{ bypass: "Elec Immune", pct: 100, kind: "imm",      label: "Elec Immune", note: "Immune to Electricity" }
	],
	"Water Elemental":   [
		{ bypass: "DR/-",      pct: 25,  kind: "unbypass", note: "25% flat physical DR on larger elementals (spells & elemental damage bypass)" },
		{ bypass: "Cold Immune", pct: 100, kind: "imm",      label: "Cold Immune", note: "Immune to Cold (vulnerable to Fire)" }
	]
};

const QUEST_BOSS_DR_OVERRIDES = {
	"The Curse of Strahd":            [{ bypass: "Silver + Good", pct: 50, kind: "mat", note: "Vampires / Strahd: 50% DR (bypass: Silver + Good)" }],
	"An Invitation to Dinner":        [{ bypass: "Silver + Good", pct: 50, kind: "mat", note: "Vampires / Strahd: 50% DR (bypass: Silver + Good)" }],
	"Old Baba's Hut":                 [{ bypass: "Cold Iron + Good", pct: 50, kind: "mat", note: "50% DR (bypass: Cold Iron + Good)" }],
	"The Shroud":                     [{ bypass: "Silver + Good", pct: 50, kind: "mat", note: "Arraetrikos (Pit Fiend): 50% DR (Silver + Good)" }, { bypass: "Fire Immune", pct: 100, kind: "imm", label: "Fire Immune", note: "Pit Fiend & Devils: immune to Fire" }, { bypass: "DR/-", pct: 25, kind: "unbypass", note: "Portals/Enemies: 25% flat physical DR" }],
	"The Legendary Shroud":           [{ bypass: "Silver + Good", pct: 50, kind: "mat", note: "Arraetrikos: 50% DR (Silver + Good)" }, { bypass: "Fire Immune", pct: 100, kind: "imm", label: "Fire Immune", note: "Pit Fiend & Devils: immune to Fire" }, { bypass: "DR/-", pct: 25, kind: "unbypass", note: "25% flat physical DR" }],
	"Tower of Despair":               [{ bypass: "Silver + Good", pct: 50, kind: "mat", note: "Horoth / Suulomades: 50% DR (Silver + Good)" }, { bypass: "Fire Immune", pct: 100, kind: "imm", label: "Fire Immune", note: "Devils: immune to Fire" }],
	"A Vision of Destruction":        [{ bypass: "Silver + Good", pct: 50, kind: "mat", note: "Suulomades: 50% DR (Silver + Good)" }, { bypass: "Fire Immune", pct: 100, kind: "imm", label: "Fire Immune", note: "Devils: immune to Fire" }],
	"Legendary Vision of Destruction":[{ bypass: "Silver + Good", pct: 50, kind: "mat", note: "Suulomades: 50% DR (Silver + Good)" }, { bypass: "Fire Immune", pct: 100, kind: "imm", label: "Fire Immune", note: "Devils: immune to Fire" }],
	"The Lord Of Blades":             [{ bypass: "Adamantine", pct: 50, kind: "mat", note: "50% DR (Adamantine)" }, { bypass: "DR/-", pct: 25, kind: "unbypass", note: "Lord of Blades: 25% flat physical DR" }],
	"Legendary Lord of Blades":       [{ bypass: "Adamantine", pct: 50, kind: "mat", note: "50% DR (Adamantine)" }, { bypass: "DR/-", pct: 25, kind: "unbypass", note: "Lord of Blades: 25% flat physical DR" }],
	"The Master Artificer":           [{ bypass: "Adamantine", pct: 50, kind: "mat", note: "Titans / Constructs: 50% DR (Adamantine)" }, { bypass: "Energy Abs. -50%", pct: 50, kind: "spell", label: "Energy Abs. -50%", note: "Golems/Titans: reduced damage from nearly all elemental spells (Force/Untyped bypass)" }],
	"The Jungle of Khyber":           [{ bypass: "Chaotic", pct: 50, kind: "mat", note: "Marut boss: 50% DR (bypass: Chaotic)" }],
	"Plane of Night":                 [{ bypass: "DR/-", pct: 25, kind: "unbypass", note: "Velah: 25% flat physical DR" }, { bypass: "Fire Immune", pct: 100, kind: "imm", label: "Fire Immune", note: "Velah (Red Dragon): immune to Fire" }],
	"In The Flesh":                   [{ bypass: "Byeshk", pct: 50, kind: "mat", note: "Yaulthoon / Daelkyr: 50% DR (Byeshk)" }],
	"The Enemy Within":               [{ bypass: "Byeshk", pct: 50, kind: "mat", note: "Mind Flayer boss: 50% DR (Byeshk)" }],
	"Mad Tea Party":                  [{ bypass: "Good", pct: 50, kind: "mat", note: "Boss: 50% DR (Good)" }],
	"The Devil's Details":            [{ bypass: "Silver + Good", pct: 50, kind: "mat", note: "Devils/Boss: 50% DR (Silver + Good)" }, { bypass: "Fire Immune", pct: 100, kind: "imm", label: "Fire Immune", note: "Devils: immune to Fire" }],
	"Defiler of the Just":            [{ bypass: "Silver + Good", pct: 50, kind: "mat", note: "Archons/Devils: 50% DR (Silver + Good)" }, { bypass: "Fire Immune", pct: 100, kind: "imm", label: "Fire Immune", note: "Devils: immune to Fire" }],
	"Accursed Ascension":             [{ bypass: "Magic -20%", pct: 20, kind: "mantle", label: "Magic -20%", note: "Black Abbot (Lich) — Dispellable Mantle of Invulnerability (+25 MRR): reduces magical damage by ~20% (Untyped, Bane, and Physical spell damage bypass)" }, { bypass: "Bludgeon", pct: 25, kind: "phys", note: "Black Abbot (Lich): 25% DR (Bludgeon)" }, { bypass: "Cold Immune", pct: 100, kind: "imm", label: "Cold Immunity", note: "Lich: immune to Cold" }, { bypass: "Elec Immune", pct: 100, kind: "imm", label: "Electric Immunity", note: "Lich: immune to Electric" }],
	"The Mark of Death":              [{ bypass: "Magic -20%", pct: 20, kind: "mantle", label: "Magic -20%", note: "Abbot (Lich) — Dispellable Mantle of Invulnerability (+25 MRR): reduces magical damage by ~20% (Untyped, Bane, and Physical spell damage bypass)" }, { bypass: "Bludgeon", pct: 25, kind: "phys", note: "Abbot (Lich): 25% DR (Bludgeon)" }, { bypass: "Silver + Good", pct: 50, kind: "mat", note: "Inferno/Vampires: 50% DR (Silver + Good)" }, { bypass: "Cold Immune", pct: 100, kind: "imm", label: "Cold Immunity", note: "Lich: immune to Cold" }, { bypass: "Elec Immune", pct: 100, kind: "imm", label: "Electric Immunity", note: "Lich: immune to Electric" }],
	"Zawabi's Revenge":               [{ bypass: "Cold Iron + Good", pct: 50, kind: "mat", note: "Queen Lailat (Marilith): 50% DR (Cold Iron + Good)" }, { bypass: "Elec Immune", pct: 100, kind: "imm", label: "Electric Immunity", note: "Demons: immune to Electric" }],
	"Caught in the Web":              [{ bypass: "Cold Iron + Good", pct: 50, kind: "mat", note: "Demons/Lolth: 50% DR (Cold Iron + Good)" }, { bypass: "Elec Immune", pct: 100, kind: "imm", label: "Electric Immunity", note: "Demons: immune to Electric" }],
	"Killing Time":                   [{ bypass: "Silver + Good", pct: 50, kind: "mat", note: "Devils: 50% DR (Silver + Good)" }, { bypass: "Adamantine", pct: 50, kind: "mat", note: "Constructs: 50% DR (Adamantine)" }, { bypass: "Fire Immune", pct: 100, kind: "imm", label: "Fire Immunity", note: "Devils & Fire Dragons: immune to Fire" }],
	"A Sharn Welcome":                [{ bypass: "DR/-", pct: 25, kind: "unbypass", note: "Boss: 25% flat physical DR" }],
	"And the Dead Shall Rise...":     [{ bypass: "Magic -20%", pct: 20, kind: "mantle", label: "Magic -20%", note: "Lich boss — Dispellable Mantle of Invulnerability (+25 MRR): reduces magical damage by ~20% (Untyped, Bane, and Physical spell damage bypass)" }, { bypass: "DR/-", pct: 25, kind: "unbypass", note: "Boss: 25% flat physical DR" }, { bypass: "Cold Immune", pct: 100, kind: "imm", label: "Cold Immunity", note: "Lich: immune to Cold" }, { bypass: "Elec Immune", pct: 100, kind: "imm", label: "Electric Immunity", note: "Lich: immune to Electric" }],
	"Terror of the Demon Lords":      [{ bypass: "Cold Iron + Good", pct: 50, kind: "mat", note: "Demon Lords: 50% DR (Cold Iron + Good)" }, { bypass: "Elec Immune", pct: 100, kind: "imm", label: "Electric Immunity", note: "Demon Lords: immune to Electric" }]
};

function get_Standard_DR_Note_For_Pill(bypass, kind, pct, custom_Detail)
{
	if(custom_Detail) { return custom_Detail; }
	if(kind === "mantle") { return "Dispellable Mantle of Invulnerability (+25 MRR): reduces magical damage by ~20% (Untyped, Bane, and Physical spell damage bypass)"; }
	if(kind === "absorb")
	{
		if(/Fire/i.test(bypass))   { return "Elemental Absorption: Fire damage HEALS this enemy!"; }
		if(/Acid/i.test(bypass))   { return "Elemental Absorption: Acid damage HEALS this enemy!"; }
		if(/Elec/i.test(bypass))   { return "Elemental Absorption: Electric damage HEALS this enemy!"; }
		if(/Cold/i.test(bypass))   { return "Elemental Absorption: Cold damage HEALS this enemy!"; }
		if(/Poison/i.test(bypass)) { return "Elemental Absorption: Poison damage HEALS this enemy!"; }
		if(/Force/i.test(bypass))  { return "Force Absorption: Force damage HEALS this enemy!"; }
		if(/Elem/i.test(bypass))   { return "Prismatic Elemental Absorption: healed by its active/corresponding elemental form or aura!"; }
		return "Elemental Absorption: matching elemental damage HEALS this enemy!";
	}
	if(kind === "spell") { return "Broad Energy Absorption: ~50% reduced damage from nearly all elemental/magic spells (Force, Untyped, Sonic/Rust/Disintegrate & weapons bypass)"; }
	if(kind === "incorp") { return "Incorporeal: 50% miss chance (bypass: Ghost Touch / Ethereal)"; }
	if(kind === "imm")
	{
		if(/Align/i.test(bypass))   { return "Immune to all Alignment damage (Good, Evil, Lawful & Chaotic)"; }
		if(/Lawful/i.test(bypass))  { return "Immune to Lawful / Axiomatic alignment damage"; }
		if(/Chaotic/i.test(bypass)) { return "Immune to Chaotic / Anarchic alignment damage"; }
		if(/\bGood\b/i.test(bypass)){ return "Immune to Good alignment damage"; }
		if(/\bEvil\b/i.test(bypass)){ return "Immune to Evil alignment damage"; }
		if(/Force/i.test(bypass))   { return "Immune to Force damage"; }
		if(/Light/i.test(bypass))   { return "Immune to Light damage"; }
		if(/Elec/i.test(bypass))    { return "Immune to Electric damage"; }
		return "Immune to " + bypass.replace(/\s*(?:Imm\.|Immune|Immunity)$/, "") + " damage";
	}
	if(kind === "unbypass") { return "25% flat physical DR (most spells & elemental weapon damage bypass)"; }
	const epic_Suffix = /\bEpic\b/.test(bypass)
		? "\nNote: DR/Epic is currently live (likely a developer oversight and may be changed) — currently only Calomel and Mournlode weapons bypass it."
		: "";
	const crystal_Suffix = /\bCrystal\b/.test(bypass)
		? " (both Gem and Glass weapons count as Crystal)"
		: "";
	if(kind === "mat") { return "50% physical DR (bypass: " + bypass + crystal_Suffix + ")" + epic_Suffix; }
	return pct + "% physical DR (bypass: " + bypass + ")" + epic_Suffix;
}

function get_Quest_Modern_DR_Entries(row)
{
	if(!row) { return []; }
	const by_Bypass = new Map();
	const add_Entry = (entry, source_Name) =>
	{
		if(!entry || !entry.bypass) { return; }
		let cur = by_Bypass.get(entry.bypass);
		if(!cur)
		{
			cur = { bypass: entry.bypass, label: entry.label || "", pct: entry.pct, kind: entry.kind, sources: [], note: entry.note || "" };
			by_Bypass.set(entry.bypass, cur);
		}
		else if(entry.note && cur.note && !cur.note.includes(entry.note))
		{
			cur.note += "\n" + entry.note;
		}
		if(source_Name && !cur.sources.includes(source_Name)) { cur.sources.push(source_Name); }
	};
	const add_Monster_DR = (m_Name, source_Label) =>
	{
		const dr = MONSTER_TYPE_DR_TABLE[m_Name];
		if(Array.isArray(dr))
		{
			for(let d = 0; d < dr.length; d++) { add_Entry(dr[d], source_Label); }
		}
		else if(dr)
		{
			add_Entry(dr, source_Label);
		}
	};

	const qid = (typeof get_Row_ID === "function") ? get_Row_ID(row) : ((row.adventure_Tier || "Heroic") + "::" + (row.adventure_Name || ""));
	const wiki_DR_List = (typeof DEFAULT_QUEST_WIKI_DR !== "undefined" && Array.isArray(DEFAULT_QUEST_WIKI_DR[qid])) ? DEFAULT_QUEST_WIKI_DR[qid] : null;

	// 1. Exact stat-block-parsed DDO Wiki Bestiary DR, Magic -20% Mantle, Energy Abs., Heals & Immunities
	if(wiki_DR_List && wiki_DR_List.length > 0)
	{
		for(let i = 0; i < wiki_DR_List.length; i++)
		{
			const w = wiki_DR_List[i];
			const use_Label = (w.k === "mantle" || w.k === "absorb" || w.k === "spell" || w.k === "imm") ? w.b : "";
			add_Entry({
				bypass: w.b,
				label: use_Label,
				pct: w.p,
				kind: w.k,
				note: get_Standard_DR_Note_For_Pill(w.b, w.k, w.p, w.d || "")
			}, w.s || "");
		}
	}

	// 2. Boss/raid overrides for special mechanics not always repeated on every monster page
	const boss_List = QUEST_BOSS_DR_OVERRIDES[row.adventure_Name];
	if(Array.isArray(boss_List))
	{
		for(let i = 0; i < boss_List.length; i++)
		{
			add_Entry(boss_List[i], "Boss / Special");
		}
	}

	// 3. Fallback (or manually added enemies) via MONSTER_TYPE_DR_TABLE
	if(!wiki_DR_List || row.monster_Kills_Manual === true)
	{
		const main_Seen = new Set();
		const mk = (typeof get_Effective_Quest_Monster_Kills === "function") ? get_Effective_Quest_Monster_Kills(row) : (row.monster_Kills || {});
		for(const m_Name of Object.keys(mk))
		{
			if(Number(mk[m_Name] || 0) <= 0) { continue; }
			main_Seen.add(m_Name);
			add_Monster_DR(m_Name, m_Name);
		}
		if(!wiki_DR_List && typeof DEFAULT_QUEST_MONSTER_UNIQUES !== "undefined" && DEFAULT_QUEST_MONSTER_UNIQUES[qid])
		{
			const u_Map = DEFAULT_QUEST_MONSTER_UNIQUES[qid];
			for(const m_Name of Object.keys(u_Map))
			{
				if(Number(u_Map[m_Name] || 0) > 0 && !main_Seen.has(m_Name))
				{
					main_Seen.add(m_Name);
					add_Monster_DR(m_Name, m_Name + " (Boss/Rare)");
				}
			}
		}
		if(!wiki_DR_List && typeof DEFAULT_QUEST_OPTIONAL_UNIQUES !== "undefined" && DEFAULT_QUEST_OPTIONAL_UNIQUES[qid])
		{
			const opt_By_Idx = DEFAULT_QUEST_OPTIONAL_UNIQUES[qid];
			for(const opt_Idx of Object.keys(opt_By_Idx))
			{
				const opt_Monsters = opt_By_Idx[opt_Idx];
				if(!opt_Monsters || typeof opt_Monsters !== "object") { continue; }
				for(const m_Name of Object.keys(opt_Monsters))
				{
					if(Number(opt_Monsters[m_Name] || 0) > 0 && !main_Seen.has(m_Name))
					{
						add_Monster_DR(m_Name, "Optional: " + m_Name);
					}
				}
			}
		}
	}

	// Absorption (Heals) strictly supersedes Immunity for the same element/damage type
	const heals_Override = { "Fire Absorbs": "Fire Immune", "Acid Absorbs": "Acid Immune", "Elec Absorbs": "Elec Immune", "Cold Absorbs": "Cold Immune", "Poison Absorbs": "Poison Immune", "Force Absorbs": "Force Immune" };
	for(const h_Key of Object.keys(heals_Override))
	{
		if(by_Bypass.has(h_Key)) { by_Bypass.delete(heals_Override[h_Key]); }
	}

	const order = { mantle: 0, absorb: 1, spell: 2, mat: 3, incorp: 4, imm: 5, unbypass: 6, phys: 7 };
	return Array.from(by_Bypass.values()).sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9) || b.pct - a.pct || a.bypass.localeCompare(b.bypass));
}

function get_Quest_Modern_DR_Summary_Text(row)
{
	const list = get_Quest_Modern_DR_Entries(row);
	if(list.length === 0) { return "-"; }
	return list.map(e => e.label ? e.label : (e.bypass + " (" + e.pct + "%)")).join(", ");
}

/* ---------- Combat Difficulty Rating (1–5 Auto-Estimated + Per-Quest Manual Override) ---------- */
const COMBAT_DIFFICULTY_LEVELS = {
	1: { rating: 1, label: "Easy",      short: "1 Easy",   cls: "cd_Lvl_1", color: "#15803d", tip: "1 / 5 Easy — Light combat & minimal hazards; very safe for solo or Hardcore." },
	2: { rating: 2, label: "Standard",  short: "2 Std",    cls: "cd_Lvl_2", color: "#0369a1", tip: "2 / 5 Standard — Typical DDO combat pacing for its level." },
	3: { rating: 3, label: "Tough",     short: "3 Tough",  cls: "cd_Lvl_3", color: "#b45309", tip: "3 / 5 Tough — Noticeable traps, spellcasters, high enemy density, or modern scaling; stay alert on Hardcore." },
	4: { rating: 4, label: "Dangerous", short: "4 Danger", cls: "cd_Lvl_4", color: "#c2410c", tip: "4 / 5 Dangerous — High lethality risk (deadly traps, beholder/flayer spikes, fail mechanics, or Extreme Challenge)." },
	5: { rating: 5, label: "Brutal",    short: "5 Brutal", cls: "cd_Lvl_5", color: "#b91c1c", tip: "5 / 5 Brutal — Extreme combat spikes, endgame raid lethality, or notorious Hardcore run-ender." }
};

const _CD_CURSED_CARDS_CLIFFTOP_RE = /^(Astral Ambush|Horde of the Illithid Controller|Pilgrims' Peril|Stolen Power)$/i;
// Community-notorious Hardcore League run-enders & at-level player-killers (Reddit r/ddo, DDO Forums, DDO Wiki)
const _CD_VERY_HIGH_SPIKE_RE = /\b(Proof is in the Poison|The Pit|Spies in the House|Thrall of the Necromancer|Tomb of the Tormented|The Crucible|Temple of Elemental Evil|Sins of Attrition|Terminal Delirium|Acute Delirium|Precious Cargo|Stealthy Repossession|House of Pain|Taming the Flames|White Plume Mountain|Enter the Kobold|Slave Pits of the Undercity|Secret of the Slavers' Stockade|Assault on the Aerie of the Slave Lords|What Goes Up|Genesis Point|Bastion of Power|Weapons? Shipment|The Shroud|Curse of Strahd|Too Hot to Handle|Dryad and the Demigod|Project Nemesis|Killing Time|Riding the Storm Out|Master Artificer|Lord of Blades|Defiler of the Just|Vision of Destruction|Hound of Xoriat|Tower of Despair|Fire on Thunder Peak|Skeletons in the Closet|Threats Old and New|Chronoscope|Plane of Night|The Titan Awakes|The Reaver's Fate|Accursed Ascension|Caught in the Web|Fall of Truth|Temple of the Deathwyrm|Old Baba's Hut|Hunt or Be Hunted|The Mark of Death)\b/i;
// Notable at-level combat, trap, beholder, or boss spikes relative to peers
const _CD_MOD_SPIKE_RE = /(\b(Garrison's Missing Pack|The Swiped Signet|The Kobold's New Ringleader|Kobold Assault|Freshen the Air|Irestone Inlet|Where There's Smoke|Tear of Dhakaan|Gwylan's Stand|Mired in Kobolds|A Relic of a Sovereign Past|Enemy Within|Dreams of Insanity|The Prisoner|Slave Lords|Lords of Dust|Servants of the Overlord|Spinner of Shadows|Ghost of a Chance|Xorian Cipher|The Jungle of Khyber|Haywire Foundry|Vault of Night|Cabal for One|Madstone Crater|Gianthold Tor|Coalescence Chamber|Rainbow in the Dark|Running with the Devils|A Frosty Reception|Make Believe|The Endless Revels|Immortal Lessons|Amber Temple|Death House|An Invitation to Dinner|Fresh-baked Dreams|Through a Mirror Darkly|Just Business|Reach for the Sky|Blown Deadline|Soul Survivor|Grim and Barett|Subversion|Haunted Halls|Study in Sable|Good Intentions|In the Flesh|Fleshmaker|Ghosts of Perdition|Inferno of the Damned|Desecrated Temple of Vol|Litany of the Dead|Shadow Crypt|Cursed Crypt|Tomb of the Blighted|Tomb of the Forbidden|New Invasion|Devil Assault|The Newcomers|Black and Blue|Tower of Frost|A Cry for Help|Schemes of the Enemy|Power Play|Blown to Bits|Monastery of the Scorpion|Prey on the Hunter|Stealer of Souls|Tempest's Spine|The Twilight Forge|Ascension Chamber)\b|\bInvaders!)/i;
// Consistently chill / low-lethality quests at level
const _CD_CHILL_SAFE_RE = /\b(Heyton's Rest|The Storehouse's Secret|The Cannith Crystal|The Collaborator|Miller's Debt|Haverdasher|An Explosive Situation|Information is Key|Durk's Got a Secret|Walk the Butcher's Path|Bringing the Light|The Sunken Sewer|Redfang the Unruled|The Smuggler's Warehouse|Stopping the Sahuagin|Sacrifices|Redemption|Misery's Peak|The Snitch|Partycrashers|Under the Big Top|Bargain of Blood|Watch Your Step|Keep on the Borderlands|Caged Trolls|Purge the Heretics|The Captives)\b/i;
const _CD_MODERN_PACK_RE = /(Masterminds of Sharn|Sharn Docks|The Dragons' Hand|Feywild|Saltmarsh|Isle of Dread|Vecna Unleashed|Myth Drannor|Lamordia|Chill of Ravenloft|Terror of Demogorgon|Ravenloft|Morgrave|Grip of the Hidden Hand|Peril of the Planar Eyes|Hunter and Hunted|Sinister Secret)/i;
const _CD_APEX_ENEMY_RE = /\b(Beholder|Armored Beholder|Chaos Beholder|Frost Beholder|Shadow Beholder|Black Dragon|Blue Dragon|Fang Dragon|Green Dragon|Red Dragon|Silver Dragon|White Dragon|Dracolich|Flesh Render|Iron Golem|Marilith|Pit Fiend|Lich|Mind Flayer|Daelkyr|Kalaraq Quori|Horned Devil|Shadow Demon|Eye Horror)\b/i;
const _CD_HIGH_ENEMY_RE = /\b(Vampire|Adamantine Golem|Stone Golem|Clay Golem|Flesh Golem|Lamordian Flesh Golem|Mithral Golem|Rakshasa|Rust Monster|Coldlight Walker|Will o' Wisp|Wraith|Spectre|Forgewraith|Abishai|Efreet|Medusa|Cloud Giant|Storm Giant|Fire Giant|Frost Giant|Hashalaq Quori|Drider|Bearded Devil)\b/i;
const _CD_PRIESTESS_NAME_RE = /(Drow.*Priestess|Priestess|Matron)/i;

let _CD_Peer_Bracket_Stats_Cache = null;

function invalidate_Combat_Difficulty_Peer_Cache()
{
	_CD_Peer_Bracket_Stats_Cache = null;
	if(typeof table_Body_Array !== "undefined" && Array.isArray(table_Body_Array))
	{
		for(let i = 0; i < table_Body_Array.length; i++)
		{
			if(table_Body_Array[i])
			{
				table_Body_Array[i]._auto_CD_Raw_Cache = null;
				table_Body_Array[i]._auto_CD_Cache = null;
			}
		}
	}
}

function compute_Raw_Combat_Lethality_Score(row)
{
	if(!row) { return { raw_Score: 2.0, reasons: ["Default baseline"], is_Cursed_Cards: false, is_Very_High: false, is_Raid: false, is_Solo: false, is_Non_Combat: false }; }
	const tags = Array.isArray(row.quest_Tags) ? row.quest_Tags : [];
	const tag_Sig = tags.join("|");
	if(row._auto_CD_Raw_Cache && row._auto_CD_Raw_Cache.sig === tag_Sig)
	{
		return row._auto_CD_Raw_Cache.res;
	}

	let score = 2.0;
	const reasons = [];
	const name = String(row.adventure_Name || "");
	const pack = String(row.adventure_Pack || "");
	const adv_Type = String(row.adventure_Type || "");
	const tier = String(row.adventure_Tier || "Heroic");
	const has_Tag = (re) => tags.some(t => re.test(t));

	if(adv_Type === "Adventure Area" || adv_Type === "Non-Adventure")
	{
		const nc = { raw_Score: 2.0, reasons: [adv_Type + " (non-standard combat bracket)"], is_Cursed_Cards: false, is_Very_High: false, is_Raid: false, is_Solo: false, is_Non_Combat: true };
		row._auto_CD_Raw_Cache = { sig: tag_Sig, res: nc };
		return nc;
	}

	const is_Extreme = has_Tag(/extreme challenge/i);
	const is_Traps = has_Tag(/heavy traps/i);
	const is_Fail_Mech = has_Tag(/failure mechanic/i);
	const is_Raid = adv_Type === "Raid" || has_Tag(/^raid$/i);
	const is_Solo = adv_Type === "Solo Quest";
	const is_Cursed_Cards = _CD_CURSED_CARDS_CLIFFTOP_RE.test(name);

	// 1. Top-tier unique mechanics (Sharn Clifftop Cursed Cards) & community-verified Hardcore / at-level lethality spikes
	if(is_Cursed_Cards)
	{
		score += 2.80;
		reasons.push("+2.80 Sharn Clifftop Cursed Cards mechanics (top-tier lethality)");
	}
	else if(is_Extreme)
	{
		score += 1.25;
		reasons.push("+1.25 Extreme Challenge");
	}
	if(is_Traps) { score += 0.55; reasons.push("+0.55 Heavy Traps (high at-level/HC lethality)"); }
	if(is_Fail_Mech) { score += 0.25; reasons.push("+0.25 Failure Mechanic / wipe risk"); }
	if(is_Raid) { score += 0.75; reasons.push("+0.75 Raid encounter"); }
	if(is_Solo) { score -= 1.00; reasons.push("-1.00 Solo Quest"); }

	const is_Very_High = !is_Cursed_Cards && _CD_VERY_HIGH_SPIKE_RE.test(name);
	const is_Mod_Spike = !is_Cursed_Cards && !is_Very_High && _CD_MOD_SPIKE_RE.test(name);
	const is_Chill_Safe = !is_Cursed_Cards && !is_Very_High && !is_Mod_Spike && !is_Extreme && !is_Raid && _CD_CHILL_SAFE_RE.test(name);
	if(is_Very_High) { score += 1.85; reasons.push("+1.85 Notorious at-level / Hardcore killer"); }
	else if(is_Mod_Spike) { score += 0.85; reasons.push("+0.85 Known at-level combat / trap spike"); }
	else if(is_Chill_Safe) { score -= 0.75; reasons.push("-0.75 Consistently safe at level"); }

	if(_CD_MODERN_PACK_RE.test(pack))
	{
		score += 0.45;
		reasons.push("+0.45 Modern high-scaling pack");
	}

	// 2. Count-scaled dangerous bestiary analysis (Beholders, Dragons, Drow Priestesses, Flesh Renders, Iron Golems, etc.)
	const qid = (typeof get_Row_ID === "function") ? get_Row_ID(row) : (tier + "::" + name);
	const bestiary = (typeof DEFAULT_QUEST_BESTIARY_ENEMIES !== "undefined" && Array.isArray(DEFAULT_QUEST_BESTIARY_ENEMIES[qid]))
		? DEFAULT_QUEST_BESTIARY_ENEMIES[qid]
		: null;
	let threat_Weight = 0;
	const threat_Hits = [];
	if(bestiary && bestiary.length > 0 && row.monster_Kills_Manual !== true)
	{
		for(let i = 0; i < bestiary.length; i++)
		{
			const b = bestiary[i];
			const g = String(b.g || "");
			const k = Math.max(1, Number(b.k || 1));
			const named_List = Array.isArray(b.n) ? b.n : [];
			if(_CD_APEX_ENEMY_RE.test(g) && !/Pseudodragon|Dragonborn/i.test(g))
			{
				threat_Weight += k * 1.8;
				threat_Hits.push({ label: k + " " + g, w: k * 1.8 });
			}
			else if(/Drow/i.test(g) && named_List.some(nm => _CD_PRIESTESS_NAME_RE.test(nm)))
			{
				const p_Matches = named_List.filter(nm => _CD_PRIESTESS_NAME_RE.test(nm)).length;
				const share = Math.max(1, Math.round(k * Math.min(0.65, p_Matches / Math.max(1, named_List.length))));
				threat_Weight += share * 1.65;
				threat_Hits.push({ label: "~" + share + " Drow Priestess", w: share * 1.65 });
			}
			else if(_CD_HIGH_ENEMY_RE.test(g))
			{
				threat_Weight += k * 0.85;
				threat_Hits.push({ label: k + " " + g, w: k * 0.85 });
			}
		}
	}
	else
	{
		const mk = (typeof get_Effective_Quest_Monster_Kills === "function") ? get_Effective_Quest_Monster_Kills(row) : (row.monster_Kills || {});
		for(const m_Name of Object.keys(mk))
		{
			const k = Number(mk[m_Name] || 0);
			if(k <= 0) { continue; }
			if(_CD_APEX_ENEMY_RE.test(m_Name) && !/Pseudodragon|Dragonborn/i.test(m_Name))
			{
				threat_Weight += k * 1.8;
				threat_Hits.push({ label: k + " " + m_Name, w: k * 1.8 });
			}
			else if(_CD_HIGH_ENEMY_RE.test(m_Name))
			{
				threat_Weight += k * 0.85;
				threat_Hits.push({ label: k + " " + m_Name, w: k * 0.85 });
			}
		}
	}
	if(threat_Weight > 0)
	{
		threat_Hits.sort((a, b) => b.w - a.w);
		const top_Summary = threat_Hits.slice(0, 3).map(h => h.label).join(", ");
		// Diminishing-returns logarithmic curve strictly capped at +0.85 so large enemy counts never scale linearly out of control
		const enemy_Bonus = Number(Math.min(0.85, 0.28 * Math.log2(1 + threat_Weight / 2.2)).toFixed(2));
		score += enemy_Bonus;
		reasons.push("+" + enemy_Bonus.toFixed(2) + " High-threat enemies (" + top_Summary + ")");
	}

	const wiki_DR = (typeof DEFAULT_QUEST_WIKI_DR !== "undefined" && Array.isArray(DEFAULT_QUEST_WIKI_DR[qid])) ? DEFAULT_QUEST_WIKI_DR[qid] : null;
	if(wiki_DR && wiki_DR.some(w => w.k === "mantle" || w.k === "spell"))
	{
		score += 0.25;
		reasons.push("+0.25 Spell Mantle / Broad Energy Absorption");
	}

	// 3. Short low-hazard easing (peer normalization handles bracket-wide scaling automatically!)
	if(String(row.adventure_Length || "") === "Short" && !is_Traps && !is_Raid && !is_Very_High && !is_Mod_Spike && !is_Extreme && threat_Weight < 4)
	{
		score -= 0.40;
		reasons.push("-0.40 Short low-hazard quest");
	}

	const res = {
		raw_Score: Number(score.toFixed(2)),
		reasons: reasons,
		is_Cursed_Cards: is_Cursed_Cards,
		is_Very_High: is_Very_High,
		is_Raid: is_Raid,
		is_Solo: is_Solo,
		is_Non_Combat: false
	};
	row._auto_CD_Raw_Cache = { sig: tag_Sig, res: res };
	return res;
}

function get_Combat_Difficulty_Peer_Stats(tier_Group, base_Level)
{
	if(!_CD_Peer_Bracket_Stats_Cache)
	{
		_CD_Peer_Bracket_Stats_Cache = { by_Group: { Heroic: [], EpicLeg: [] }, stats: new Map() };
		if(typeof table_Body_Array !== "undefined" && Array.isArray(table_Body_Array))
		{
			for(let i = 0; i < table_Body_Array.length; i++)
			{
				const r = table_Body_Array[i];
				if(!r || r.adventure_Type === "Adventure Area" || r.adventure_Type === "Non-Adventure" || r.adventure_Type === "Challenge") { continue; }
				const tg = String(r.adventure_Tier || "Heroic") === "Heroic" ? "Heroic" : "EpicLeg";
				const raw = compute_Raw_Combat_Lethality_Score(r);
				if(!raw.is_Non_Combat)
				{
					_CD_Peer_Bracket_Stats_Cache.by_Group[tg].push({ lvl: Math.max(1, Number(r.level || 1)), score: raw.raw_Score });
				}
			}
		}
	}
	const key = tier_Group + "|" + base_Level;
	if(_CD_Peer_Bracket_Stats_Cache.stats.has(key))
	{
		return _CD_Peer_Bracket_Stats_Cache.stats.get(key);
	}
	const list = _CD_Peer_Bracket_Stats_Cache.by_Group[tier_Group] || [];
	let win = 2;
	let peers = list.filter(p => Math.abs(p.lvl - base_Level) <= win).map(p => p.score);
	if(peers.length < 8)
	{
		win = 3;
		peers = list.filter(p => Math.abs(p.lvl - base_Level) <= win).map(p => p.score);
	}
	if(peers.length < 4)
	{
		peers = list.map(p => p.score);
	}
	let median = 2.0;
	let sigma = 0.70;
	if(peers.length > 0)
	{
		peers.sort((a, b) => a - b);
		const mid = Math.floor(peers.length / 2);
		median = (peers.length % 2 === 1) ? peers[mid] : ((peers[mid - 1] + peers[mid]) * 0.5);
		let sum_Sq = 0;
		const mean = peers.reduce((a, b) => a + b, 0) / peers.length;
		for(let i = 0; i < peers.length; i++) { const d = peers[i] - mean; sum_Sq += d * d; }
		const std = Math.sqrt(sum_Sq / peers.length);
		sigma = Math.max(0.55, Math.min(1.15, std));
	}
	const lo_L = Math.max(tier_Group === "Heroic" ? 1 : 20, base_Level - win);
	const hi_L = Math.min(tier_Group === "Heroic" ? 20 : 36, base_Level + win);
	const stat = {
		n: peers.length,
		median: Number(median.toFixed(2)),
		sigma: Number(sigma.toFixed(2)),
		label: (tier_Group === "Heroic" ? "Heroic" : "Epic/Leg") + " L" + lo_L + "–L" + hi_L
	};
	_CD_Peer_Bracket_Stats_Cache.stats.set(key, stat);
	return stat;
}

function compute_Auto_Combat_Difficulty(row)
{
	if(!row) { return { rating: 2, raw_Score: 2.0, peer_Z: 0, reasons: ["Default baseline"] }; }
	const tags = Array.isArray(row.quest_Tags) ? row.quest_Tags : [];
	const tag_Sig = tags.join("|");
	if(row._auto_CD_Cache && row._auto_CD_Cache.sig === tag_Sig)
	{
		return row._auto_CD_Cache.res;
	}

	const raw = compute_Raw_Combat_Lethality_Score(row);
	if(raw.is_Non_Combat)
	{
		const res_NC = { rating: 2, raw_Score: 2.0, peer_Z: 0, reasons: raw.reasons };
		row._auto_CD_Cache = { sig: tag_Sig, res: res_NC };
		return res_NC;
	}

	const tier_Group = String(row.adventure_Tier || "Heroic") === "Heroic" ? "Heroic" : "EpicLeg";
	const lvl = Math.max(1, Number(row.level || 1));
	const peer = get_Combat_Difficulty_Peer_Stats(tier_Group, lvl);
	const z = (raw.raw_Score - peer.median) / Math.max(0.55, peer.sigma);

	// Peer-relative mapping answering: "Does this quest kill you if you run it at level?"
	// Target tapering distribution per bracket: ~15% Easy (1), ~42% Std (2), ~24% Tough (3), ~13% Danger (4), ~6% Brutal (5)
	let rating = 2;
	if(z <= -0.52) { rating = 1; }
	else if(z <= 0.22) { rating = 2; }
	else if(z <= 0.90) { rating = 3; }
	else if(z <= 1.92) { rating = 4; }
	else { rating = 5; }

	// Anchor guarantees so notorious Hardcore killers & Cursed Cards never get diluted by noisy neighbors
	if(raw.is_Cursed_Cards) { rating = 5; }
	else if(raw.is_Very_High) { rating = Math.max(rating, (z >= 1.62 || raw.raw_Score >= 4.45) ? 5 : 4); }
	if(raw.is_Raid && !raw.is_Solo) { rating = Math.max(rating, 3); }
	if(raw.is_Solo) { rating = Math.min(rating, 2); }

	const meta = COMBAT_DIFFICULTY_LEVELS[rating] || COMBAT_DIFFICULTY_LEVELS[2];
	const reasons = raw.reasons.slice();
	const z_Sign = z >= 0 ? "+" : "";
	reasons.push("Peer-calibrated vs " + peer.label + " (n=" + peer.n + "): raw " + raw.raw_Score.toFixed(2) + " vs median " + peer.median.toFixed(2) + " (" + z_Sign + z.toFixed(2) + "σ → " + meta.short + ")");

	const res = { rating: rating, raw_Score: raw.raw_Score, peer_Z: Number(z.toFixed(2)), reasons: reasons };
	row._auto_CD_Cache = { sig: tag_Sig, res: res };
	return res;
}

function get_Effective_Combat_Difficulty(row)
{
	const auto_Info = compute_Auto_Combat_Difficulty(row);
	const ov = row ? Number(row.combat_Difficulty_Override || 0) : 0;
	const is_Manual = Number.isInteger(ov) && ov >= 1 && ov <= 5;
	const rating = is_Manual ? ov : auto_Info.rating;
	const meta = COMBAT_DIFFICULTY_LEVELS[rating] || COMBAT_DIFFICULTY_LEVELS[2];
	return {
		rating: rating,
		auto_Rating: auto_Info.rating,
		raw_Score: auto_Info.raw_Score,
		is_Manual: is_Manual,
		label: meta.label,
		short: meta.short,
		cls: meta.cls,
		color: meta.color,
		tip: meta.tip,
		reasons: auto_Info.reasons
	};
}
