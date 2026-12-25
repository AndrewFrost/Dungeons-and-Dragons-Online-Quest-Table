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
