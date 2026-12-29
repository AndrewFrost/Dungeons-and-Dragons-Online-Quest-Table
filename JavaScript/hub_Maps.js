/* Interactive Hub Maps Data, Calibrated Quest/Portal Coordinates & Obstacle-Aware Road Waypoint Router */

const DDO_HUB_MAP_DATA = {
	"Marketplace": {
		id: "Marketplace",
		label: "The Marketplace",
		image: "Images/Maps/marketplace_3d_ortho.jpg",
		ortho_Image: "Images/Maps/marketplace_3d_ortho.jpg",
		width: 810,
		height: 695,
		crop_X: 150,
		crop_Y: 0,
		calibration: { ax: 0.51068, bx: 7048.14, ay: -0.50288, by: 33175.45, mean_Residual_M: 3.48 },
		attribution: "Map render © Standing Stone Games (via DDO Compendium)",
		default_Arrival: "__Teleport__",
		// Walkable street, ramp, plaza, and bridge junctions in cropped image coordinates (u, v)
		waypoints: {
			deneith:    { u: 315, v: 118 },
			n_plaza:    { u: 320, v: 165 },
			phiarlan:   { u: 206, v: 183 },
			airship:    { u: 401, v: 154 },
			teleporter: { u: 389, v: 200 },
			nw_bend:    { u: 215, v: 240 },
			mid_n:      { u: 320, v: 245 },
			w_bank:     { u: 200, v: 345 },
			bridge_w:   { u: 260, v: 350 },
			bridge_e:   { u: 340, v: 350 },
			tent_n:     { u: 425, v: 290 },
			mid_ne:     { u: 500, v: 295 },
			tent_w:     { u: 365, v: 350 },
			tent_c:     { u: 434, v: 350 },
			tent_e:     { u: 510, v: 355 },
			tent_s:     { u: 435, v: 425 },
			ne_arch:    { u: 560, v: 325 },
			catacombs:  { u: 676, v: 307 },
			cannith:    { u: 680, v: 385 },
			sw_bank:    { u: 210, v: 395 },
			w_sane:     { u: 132, v: 406 },
			n11_plaza:  { u: 250, v: 445 },
			lordsmarch: { u: 182, v: 472 },
			twelve:     { u: 201, v: 532 },
			sw_road:    { u: 325, v: 485 },
			harbor:     { u: 410, v: 564 },
			se_tavern:  { u: 525, v: 455 },
			se_alcove:  { u: 568, v: 490 }
		},
		waypoint_Edges: [
			["deneith", "n_plaza"], ["deneith", "airship"], ["n_plaza", "phiarlan"], ["n_plaza", "airship"],
			["n_plaza", "teleporter"], ["n_plaza", "mid_n"], ["airship", "teleporter"], ["teleporter", "tent_n"],
			["phiarlan", "nw_bend"], ["nw_bend", "w_bank"], ["nw_bend", "mid_n"],
			["mid_n", "teleporter"], ["mid_n", "bridge_e"], ["mid_n", "tent_n"],
			["w_bank", "bridge_w"], ["bridge_w", "bridge_e"], ["bridge_e", "tent_w"],
			["tent_w", "tent_c"], ["tent_c", "tent_n"], ["tent_c", "tent_e"], ["tent_c", "tent_s"],
			["tent_n", "mid_ne"], ["mid_ne", "ne_arch"], ["mid_ne", "tent_e"], ["tent_e", "ne_arch"],
			["tent_e", "tent_s"], ["tent_e", "se_tavern"],
			["ne_arch", "catacombs"], ["ne_arch", "cannith"], ["catacombs", "cannith"],
			["w_bank", "sw_bank"], ["sw_bank", "w_sane"], ["sw_bank", "n11_plaza"], ["sw_bank", "lordsmarch"],
			["n11_plaza", "lordsmarch"], ["n11_plaza", "sw_road"],
			["lordsmarch", "twelve"], ["twelve", "sw_road"],
			["bridge_e", "sw_road"], ["sw_road", "tent_s"], ["sw_road", "harbor"],
			["tent_s", "harbor"], ["tent_s", "se_tavern"], ["se_tavern", "se_alcove"]
		],
		portals: [
			{ key: "__Teleport__",        label: "Teleport Spawn",                          u: 371.7, v: 347.9, oz: 143.1, z: 1, kind: "teleport"   },
			{ key: "__Teleporter__",      label: "Marketplace (North) Teleporter",          u: 392.5, v: 188.5, oz: 143.4, disp_U: 388.9, disp_V: 201.1, kind: "teleporter" },
			{ key: "__Teleporter_South__",label: "Marketplace South Teleporter (1-way · Harbor Gate)", u: 414.6, v: 564.9, oz: 134.2, disp_U: 409.8, disp_V: 564.0, kind: "teleporter", arrival_Only: true },
			{ key: "__Guild_Airship__",   label: "Airship Tower",                           u: 404.1, v: 153.6, oz: 143.4, disp_U: 401.8, disp_V: 154.6, kind: "airship"    },
			{ key: "Harbor",              label: "Harbor",                u: 414.6, v: 564.9, oz: 134.2, disp_U: 409.8, disp_V: 564.0, kind: "hub"        },
			{ key: "The Twelve",          label: "The Twelve",            u: 197.2, v: 533.8, oz: 138.1, disp_U: 200.8, disp_V: 532.2, kind: "hub"        },
			{ key: "Lordsmarch Plaza",    label: "Lordsmarch Plaza",      u: 175.7, v: 475.4, oz: 130.7, disp_U: 181.8, disp_V: 471.8, kind: "hub"        },
			{ key: "Lordsmarch Bank",     label: "Lordsmarch Bank",       u: 194.9, v: 349.7, oz: 142.5, kind: "hub"        },
			{ key: "House Phiarlan",      label: "House Phiarlan",        u: 207.7, v: 179.3, oz: 132.1, disp_U: 205.9, disp_V: 183.0, kind: "hub"        },
			{ key: "House Jorasco",       label: "House Jorasco",         u: 498.6, v: 223.7, oz: 134.1, kind: "hub"        },
			{ key: "House Kundarak",      label: "House Kundarak",        u: 573.1, v: 271.2, oz: 134.1, kind: "hub"        },
			{ key: "House Deneith",       label: "House Deneith",         u: 313.6, v: 131.2, oz: 134.3, disp_U: 315.0, disp_V: 119.0, kind: "hub"        },
			{ key: "Hall of Heroes",      label: "Hall of Heroes",        u: 312.9, v: 345.1, oz: 127.7, disp_U: 309.0, disp_V: 335.8, kind: "hub"        },
			{ key: "The Catacombs",       label: "The Catacombs",         u: 675.4, v: 311.4, oz: 130.3, disp_U: 675.8, disp_V: 307.2, kind: "hub"        },
			{ key: "House Cannith",       label: "House Cannith",         u: 677.5, v: 372.0, oz: 130.3, disp_U: 679.8, disp_V: 384.8, kind: "hub"        },
			{ key: "Steam Tunnels",       label: "Steam Tunnels",         u: 558.3, v: 511.6, oz: 118.9, disp_U: 564.1, disp_V: 504.2, kind: "wilderness" },
			{ key: "The Subterrane",      label: "The Subterrane",        u: 439.4, v: 348.2, oz: 139.5, disp_U: 434.0, disp_V: 349.8, z: 1, kind: "wilderness" },
			{ key: "Searing Heights",     label: "Searing Heights",       u: 261.2, v: 557.5, oz: 134.3, disp_U: 263.9, disp_V: 545.8, kind: "wilderness" },
			{ key: "Gianthold",           label: "Gianthold",             u: 226.5, v: 400.2, oz: 138.2, disp_U: 232.5, disp_V: 401.6, kind: "hub"        },
			{ key: "Sands of Menechtarun",label: "Sands of Menechtarun",  u: 345.4, v: 179.6, oz: 135.4, disp_U: 341.3, disp_V: 177.1, kind: "hub"        },
			{ key: "Restless Isles",      label: "Restless Isles",        u: 377.1, v: 228.1, oz: 134.3, disp_U: 373.8, disp_V: 238.2, kind: "hub"        },
			{ key: "Reaver's Refuge",     label: "Reaver's Refuge",       u: 391.2, v: 141.5, oz: 164.1, kind: "hub"        }
		],
		pois: [
			{ name: "Thyra d'Kundarak (Marketplace Bank)", category: "Bank",      u: 184.0, v: 351.0, oz: 142.5, r: 11, detail: "Kundarak Bank branch, Shared Bank & Reincarnation Cache (right beside Lordsmarch Bank entrance)." },
			{ name: "Marketplace Mailbox",                 category: "Mailbox",   u: 193.0, v: 361.0, oz: 142.4, r: 9,  detail: "Mailbox — send and receive mail & Auction House returns." },
			{ name: "Stone of Change (Crafting)",          category: "Crafting",  u: 204.0, v: 323.0, oz: 138.2, r: 10, detail: "Altar of Change — bind & attune items, Force/Adamantine rituals, and basic crafting." },
			{ name: "Montague Goudreau (Coin Lords)",      category: "Patron",    u: 191.8, v: 337.2, oz: 142.4, r: 10, detail: "Coin Lords Patron — Inventory Tab #1 (75 favor), Tab #2 prereq (150 favor), and Finishing School (+2 HP/feat at 400)." },
			{ name: "Genecia (Argonnessen Patron)",        category: "Patron",    u: 239.0, v: 409.1, oz: 138.2, r: 9,  detail: "Agents of Argonnessen Patron representative near the Gianthold plaza." },
			{ name: "Astra Quinlin (Silver Flame Patron)", category: "Patron",    u: 633.7, v: 325.3, oz: 130.2, r: 11, detail: "Silver Flame Favor rewards & vendors inside the Catacombs courtyard." },
			{ name: "Sigyrd Ironcarver (Auctioneer)",      category: "Auction",   u: 394.7, v: 241.8, oz: 134.1, r: 11, detail: "Auction House & Astral Shard Exchange right beside the Stormreach Teleporter." },
			{ name: "Bazaar General & Scroll Vendors",     category: "Shops",     u: 417.7, v: 363.7, oz: 137.1, r: 14, detail: "Potions, Arcane/Divine Scrolls (levels 1–4), Wands, Spell Components, Arrows & Repairs." },
			{ name: "Pawn Shop Brokers",                   category: "Shops",     u: 425.0, v: 465.0, oz: 127.0, r: 15, detail: "Weapons, Armor, Clothing & Jewelry Pawn Brokers — buy/sell high-value random loot." },
			{ name: "Hireling Contract Vendors",           category: "Hirelings", u: 485.0, v: 476.0, oz: 126.7, r: 14, detail: "Contract vendors for Heroic Hirelings (L1–L20 Clerics, Fighters, Wizards, Rogues, Favored Souls, etc.)." },
			{ name: "The Phoenix Tavern",                  category: "Tavern",    u: 567.4, v: 457.8, oz: 121.5, r: 11, detail: "Rest, Tavern Food/Drink, Spirit Binder & tavern vendor on the SE plaza." },
			{ name: "Lockania (Mark of the Dragon)",       category: "Quest NPC", u: 354.5, v: 234.9, oz: 133.8, r: 11, detail: "Special Dragonmark feat quest giver & entrance (grants access to Dragonmark feats)." },
			{ name: "NW Collectable Traders",              category: "Traders",   u: 247.9, v: 200.6, oz: 132.1, r: 12, detail: "Collectable turn-in NPCs & specialty traders along the NW Bazaar ramp." },
			{ name: "Bazaar North Traders",                category: "Traders",   u: 349.9, v: 169.7, oz: 135.5, r: 12, detail: "Guild/Specialty traders & quest givers north of the central Bazaar." },
			{ name: "Heroic Hound of Xoriat Giver",        category: "Raid NPC",  u: 439.0, v: 335.0, oz: 137.1, r: 9,  detail: "Quest giver for Heroic Hound of Xoriat (L18). Actual raid entrance requires traversing deep into The Subterrane." },
			// Individual Class Trainers (names verified from client_gamelogic.dat 0x790032FB..3339 + exact .dat Fatespinner)
			{ name: "The Fatespinner (Epic Trainer)",          category: "Trainers", trainer_Class: "Epic",         class_Short: "Epic", u: 350.8, v: 440.6, oz: 127.6, r: 10, detail: "Epic Level Trainer (L21–L36) & Epic Destinies manager." },
			{ name: "Daven d'Deneith (Fighter Trainer)",       category: "Trainers", trainer_Class: "Fighter",      class_Short: "Ftr",  u: 373.1, v: 504.3, oz: 133.5, r: 8,  detail: "Fighter Class Trainer — level up Fighter, reset Fighter enhancements & swap feats." },
			{ name: "Syahzer Swiftpalm (Monk Trainer)",        category: "Trainers", trainer_Class: "Monk",         class_Short: "Mnk",  u: 370.3, v: 527.1, oz: 134.0, r: 8,  detail: "Monk Class Trainer — level up Monk and manage Ki/stance enhancements." },
			{ name: "Galoman Fayrwind (Wizard Trainer)",       category: "Trainers", trainer_Class: "Wizard",       class_Short: "Wiz",  u: 374.8, v: 540.8, oz: 134.2, r: 8,  detail: "Wizard Class Trainer — level up Wizard, learn bonus metamagic feats & enhancements." },
			{ name: "Alchemist Trainer",                       category: "Trainers", trainer_Class: "Alchemist",    class_Short: "Alc",  u: 391.0, v: 508.3, oz: 133.5, r: 8,  detail: "Alchemist Class Trainer — level up Alchemist and manage Apothecary/Bombardier enhancements." },
			{ name: "Artificer Trainer",                       category: "Trainers", trainer_Class: "Artificer",    class_Short: "Art",  u: 405.7, v: 512.3, oz: 133.5, r: 8,  detail: "Artificer Class Trainer — level up Artificer and manage Rune Arm/Iron Defender upgrades." },
			{ name: "Forsith d'Phiarlan (Bard Trainer)",       category: "Trainers", trainer_Class: "Bard",         class_Short: "Brd",  u: 387.5, v: 546.0, oz: 134.2, r: 8,  detail: "Bard Class Trainer — level up Bard, swap spells & manage songs/enhancements." },
			{ name: "Warlock Trainer",                         category: "Trainers", trainer_Class: "Warlock",      class_Short: "Wlk",  u: 398.5, v: 547.5, oz: 134.2, r: 8,  detail: "Warlock Class Trainer — level up Warlock, swap spells & pact enhancements." },
			{ name: "Jandon Plainsrunner (Barbarian Trainer)", category: "Trainers", trainer_Class: "Barbarian",    class_Short: "Brb",  u: 420.8, v: 507.4, oz: 133.5, r: 8,  detail: "Barbarian Class Trainer — level up Barbarian and manage Rage/Frenzied Berserker trees." },
			{ name: "Druid Trainer",                           category: "Trainers", trainer_Class: "Druid",        class_Short: "Drd",  u: 433.5, v: 511.0, oz: 133.5, r: 8,  detail: "Druid Class Trainer — level up Druid, Wild Shape forms & Nature's Warrior/Season's Herald." },
			{ name: "Sergeant Recurve (Ranger Trainer)",       category: "Trainers", trainer_Class: "Ranger",       class_Short: "Rgr",  u: 444.0, v: 517.5, oz: 133.8, r: 8,  detail: "Ranger Class Trainer — level up Ranger, Favored Enemies & Tempest/Deepwood trees." },
			{ name: "Favored Soul Trainer",                    category: "Trainers", trainer_Class: "Favored Soul", class_Short: "FvS",  u: 445.5, v: 526.5, oz: 134.0, r: 8,  detail: "Favored Soul Class Trainer — level up Favored Soul, swap spells & Beacon/Angel trees." },
			{ name: "Anxel Billuck (Rogue Trainer)",           category: "Trainers", trainer_Class: "Rogue",        class_Short: "Rog",  u: 442.5, v: 536.0, oz: 134.2, r: 8,  detail: "Rogue Class Trainer — level up Rogue and manage Assassin/Mechanic/Acrobat trees." },
			{ name: "Daetra ir'Fyren (Sorcerer Trainer)",      category: "Trainers", trainer_Class: "Sorcerer",     class_Short: "Sor",  u: 439.0, v: 543.5, oz: 134.2, r: 8,  detail: "Sorcerer Class Trainer — level up Sorcerer, swap spells & Savant trees." },
			{ name: "Garoudry Wynn (Cleric Trainer)",          category: "Trainers", trainer_Class: "Cleric",       class_Short: "Clr",  u: 431.5, v: 547.5, oz: 134.2, r: 8,  detail: "Cleric Class Trainer — level up Cleric, Domains & Radiant Servant/Warpriest trees." },
			{ name: "Mara Cullych (Paladin Trainer)",          category: "Trainers", trainer_Class: "Paladin",      class_Short: "Pal",  u: 423.0, v: 548.5, oz: 134.2, r: 8,  detail: "Paladin Class Trainer — level up Paladin and manage Knight of the Chalice/Sacred Defender." }
		],
		quests: [
			{ name: "Come Out and Slay",               u: 240.4, v: 143.8, oz: 132.0, disp_U: 245.6, disp_V: 160.6, kind: "door" },
			{ name: "The Bookbinder Rescue",           u: 175.8, v: 220.6, oz: 131.8, disp_U: 183.3, disp_V: 228.0, kind: "door" },
			{ name: "The Stormreaver Fresco",          u: 167.5, v: 313.4, oz: 141.2, disp_U: 177.2, disp_V: 315.0, kind: "door" },
			{ name: "Repossession",                    u: 345.1, v: 328.0, oz: 126.2, disp_U: 332.4, disp_V: 326.0, kind: "door" },
			{ name: "Freshen The Air",                 u: 518.3, v: 360.0, oz: 133.7, disp_U: 511.3, disp_V: 365.7, kind: "door" },
			{ name: "Dirty Laundry",                   u: 362.5, v: 380.3, oz: 126.4, disp_U: 350.4, disp_V: 380.0, kind: "door" },
			{ name: "Redfang the Unruled",             u: 550.1, v: 385.1, oz: 132.9, disp_U: 535.7, disp_V: 386.2, kind: "door" },
			{ name: "The Swiped Signet",               u: 334.3, v: 399.0, oz: 126.2, disp_U: 335.4, disp_V: 399.9, kind: "door" },
			{ name: "The Sane Asylum",                 u: 116.1, v: 408.3, oz: 143.2, disp_U: 125.4, disp_V: 405.8, kind: "door" },
			{ name: "Missing in Action",               u: 592.9, v: 487.8, oz: 117.8, disp_U: 583.4, disp_V: 485.0, kind: "door" },
			{ name: "Stand Your Ground",               u: 303.1, v: 497.7, oz: 126.3, disp_U: 303.9, disp_V: 485.3, kind: "door" },
			{ name: "Devil Assault",                   u: 353.6, v: 494.8, oz: 126.3, disp_U: 346.5, disp_V: 486.6, kind: "door" },
			{ name: "The Sunken Sewer",                u: 568.0, v: 492.0, oz: 117.8, disp_U: 568.2, disp_V: 489.9, kind: "door" },
			{ name: "The Covered Culvert",             u: 552.1, v: 496.7, oz: 117.8, disp_U: 558.7, disp_V: 496.9, kind: "npc" },
			{ name: "Proof is in the Poison",          u: 350.7, v: 526.0, oz: 137.4, disp_U: 347.2, disp_V: 522.9, kind: "door" },
			{ name: "The Chronoscope",                 u: 382.1, v: 121.7, oz: 144.2, disp_U: 387.3, disp_V: 137.1, kind: "raid_npc" },
			{ name: "The Chronoscope (Legendary)",     u: 368.7, v: 128.7, oz: 144.0, disp_U: 371.6, disp_V: 150.7, kind: "raid_npc" },
			{ name: "Legendary Vision of Destruction", u: 431.0, v: 308.2, oz: 137.6, disp_U: 421.1, disp_V: 304.8, z: 1, kind: "raid_npc" },
			{ name: "A Vision of Destruction",         u: 415.7, v: 302.2, oz: 137.8, disp_U: 407.6, disp_V: 307.6, z: 1, kind: "raid_npc" },
			{ name: "Legendary Hound of Xoriat",       u: 449.5, v: 338.5, oz: 137.1, disp_U: 441.0, disp_V: 334.0, z: 1, kind: "raid_npc" },
			{ name: "Gladewatch Outpost Defense",      u: 298.2, v: 127.5, oz: 134.2, disp_U: 301.5, disp_V: 141.0, kind: "npc" },
			{ name: "Archer Point Defense",            u: 331.4, v: 128.4, oz: 134.4, disp_U: 327.5, disp_V: 145.0, kind: "npc" },
			{ name: "Catastrophe",                     u: 235.5, v: 181.3, oz: 132.1, disp_U: 230.2, disp_V: 194.5, kind: "npc" },
			{ name: "The Newcomers",                   u: 234.3, v: 429.6, oz: 138.3, disp_U: 241.0, disp_V: 439.5, kind: "npc" },
			{ name: "Riding the Storm Out",            u: 239.4, v: 431.2, oz: 138.2, disp_U: 249.0, disp_V: 440.5, kind: "raid_npc" },
			{ name: "Killing Time",                    u: 242.6, v: 431.2, oz: 138.2, disp_U: 255.0, disp_V: 438.5, kind: "raid_npc" },
			{ name: "Black and Blue",                  u: 247.7, v: 429.4, oz: 138.2, disp_U: 261.0, disp_V: 438.5, kind: "npc" },
			{ name: "Tower of Frost",                  u: 238.1, v: 439.6, oz: 135.5, disp_U: 251.0, disp_V: 450.0, kind: "npc" }
		],
		// Hydrated at startup by JavaScript/hub_Maps_3D_Data.js with the full 5px 162x139 Havok 3D NavGrid
		navGrid: null
	}
};

// Bundled authentic in-game DDO pixel-art map legend icons (Images/Icons/Map/*.png)
const DDO_HUB_MAP_ICON_SPRITES = {
	hub:        "Images/Icons/Map/hub.png",
	wilderness: "Images/Icons/Map/wilderness.png",
	airship:    "Images/Icons/Map/airship.png",
	teleporter: "Images/Icons/Map/teleporter.png",
	teleport:   "Images/Icons/Map/teleport.png",
	door:       "Images/Icons/Map/door.png",
	raid:       "Images/Icons/Map/raid.png",
	raid_npc:   "Images/Icons/Map/raid.png",
	npc:        "Images/Icons/Map/npc.png",
	challenge:  "Images/Icons/Map/challenge.png",
	tavern:     "Images/Icons/Map/tavern.png",
	trainer:    "Images/Icons/Map/trainer.png",
	collector:  "Images/Icons/Map/collector.png",
	bank:       "Images/Icons/Map/bank.png",
	auction:    "Images/Icons/Map/auction.png",
	patron:     "Images/Icons/Map/patron.png",
	mailbox:    "Images/Icons/Map/mailbox.png",
	crafting:   "Images/Icons/Map/crafting.png",
	shrine:     "Images/Icons/Map/shrine.png",
	vendor:     "Images/Icons/Map/vendor.png"
};

let active_Hub_Map_Pin_Style = "pixel"; // "pixel" (Original DDO .dat icons) | "vector" (Remastered SVG)

function use_Pixel_Hub_Map_Icons()
{
	return active_Hub_Map_Pin_Style !== "vector";
}

function get_Hub_POI_Sprite_Key(category)
{
	const cat = String(category || "").toLowerCase();
	if(cat.includes("tavern")) { return "tavern"; }
	if(cat.includes("trainer")) { return "trainer"; }
	if(cat.includes("collector")) { return "collector"; }
	if(cat.includes("bank")) { return "bank"; }
	if(cat.includes("auction")) { return "auction"; }
	if(cat.includes("patron") || cat.includes("event") || cat.includes("reward")) { return "patron"; }
	if(cat.includes("mail")) { return "mailbox"; }
	if(cat.includes("craft") || cat.includes("alter") || cat.includes("altar")) { return "crafting"; }
	if(cat.includes("shrine")) { return "shrine"; }
	if(cat.includes("raid")) { return "raid"; }
	if(cat.includes("quest")) { return "npc"; }
	if(cat.includes("shop") || cat.includes("vendor") || cat.includes("hireling") || cat.includes("trader")) { return "vendor"; }
	return "vendor";
}

function get_Hub_Display_UV(pt)
{
	if(!pt) { return { u: 0, v: 0 }; }
	// All active hub maps (3D Textured Ortho, 3D Vector & Blend) render icons at exact true-3D projected (u, v).
	return { u: Number(pt.u || 0), v: Number(pt.v || 0) };
}

function convert_Hub_UV_To_Meters(hub_Data, u, v)
{
	if(!hub_Data || !hub_Data.calibration) { return { x: u, y: v }; }
	const cal = hub_Data.calibration;
	const orig_U = Number(u) + Number(hub_Data.crop_X || 0);
	const orig_V = Number(v) + Number(hub_Data.crop_Y || 0);
	return {
		x: Number((cal.ax * orig_U + cal.bx).toFixed(1)),
		y: Number((cal.ay * orig_V + cal.by).toFixed(1))
	};
}

function hub_UV_Distance_Meters(hub_Data, pt_A, pt_B)
{
	const mA = convert_Hub_UV_To_Meters(hub_Data, pt_A.u, pt_A.v);
	const mB = convert_Hub_UV_To_Meters(hub_Data, pt_B.u, pt_B.v);
	return Math.hypot(mB.x - mA.x, mB.y - mA.y);
}

const _hub_Waypoint_Matrix_Cache = new Map();
const _hub_Route_Leg_Cache = new Map();
const _hub_NavGrid_Parsed_Cache = new Map();
const _hub_NavGrid_Field_Cache = new Map();
const _hub_Vector_Carto_Cache = new Map();

function invalidate_Hub_Obstacle_Route_Cache(hub_Name = "")
{
	if(!hub_Name)
	{
		_hub_Waypoint_Matrix_Cache.clear();
		_hub_Route_Leg_Cache.clear();
		_hub_NavGrid_Parsed_Cache.clear();
		_hub_NavGrid_Field_Cache.clear();
		_hub_Vector_Carto_Cache.clear();
		return;
	}
	_hub_Waypoint_Matrix_Cache.delete(hub_Name);
	_hub_NavGrid_Parsed_Cache.delete(hub_Name);
	const pfx = hub_Name + "|";
	for(const k of Array.from(_hub_Route_Leg_Cache.keys()))
	{
		if(k.startsWith(pfx)) { _hub_Route_Leg_Cache.delete(k); }
	}
	for(const k of Array.from(_hub_NavGrid_Field_Cache.keys()))
	{
		if(k.startsWith(pfx)) { _hub_NavGrid_Field_Cache.delete(k); }
	}
	for(const k of Array.from(_hub_Vector_Carto_Cache.keys()))
	{
		if(k.startsWith(pfx)) { _hub_Vector_Carto_Cache.delete(k); }
	}
}

/* ---------- Multi-Z Weighted Navigation Grid Pathfinder (2-Layer Z=0/Z=1, Jump/Feather Fall, Overpasses & String-Pulling) ---------- */
// Cell codes:
//   '.' = Blocked tall wall / outer curtain perimeter (impassable)
//   'o' = Open Z=0 street/plaza (1.0x)
//   'r' = Wall-buffer / narrow Z=0 (1.22x search bias to keep paths centered down streets)
//   'w' = Swimmable water Z=0 (2.6x)
//   'b' = Raised Z=1 platform/tent (1.0x; 1-way Feather Fall drop-down Z=1 -> Z=0 allowed)
//   'u' = Overpass Z=1 + Walkable Underpass Z=0 (1.0x on BOTH layers; 1-way drop-down Z=1 -> Z=0 off sides)
//   's' = Two-way Stairs / Ramp linking Z=0 <-> Z=1 (1.05x)
//   'j' = Jumpable low rooftop / stepped elevated terrace Z=1 (1.32x; climbable from Z=0 with sufficient Jump + flat-ledge mantle, 1-way drop-down Z=1 -> Z=0)
//   'l' = Survivable lava hazard Z=0 (5.5x heavy deterrent so routers always prefer safe bridges unless forced)

const _Z3D_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const _Z3D_DECODE = (function()
{
	const lut = new Int8Array(128);
	lut.fill(-1);
	for(let i = 0; i < _Z3D_ALPHA.length; i++) { lut[_Z3D_ALPHA.charCodeAt(i)] = i; }
	return lut;
})();

function get_Parsed_Hub_NavGrid(hub_Name)
{
	if(_hub_NavGrid_Parsed_Cache.has(hub_Name))
	{
		return _hub_NavGrid_Parsed_Cache.get(hub_Name);
	}
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub || !hub.navGrid || !Array.isArray(hub.navGrid.grid) || hub.navGrid.grid.length === 0)
	{
		_hub_NavGrid_Parsed_Cache.set(hub_Name, null);
		return null;
	}
	const ng = hub.navGrid;
	const cs = Number(ng.cellSize || 10);
	const rows = ng.grid.length;
	const cols = ng.grid[0].length;
	const total = rows * cols;
	const cells = new Uint8Array(total);
	// Code enum: 0='.', 1='o', 2='r', 3='w', 4='b', 5='u', 6='s', 7='j', 8='l'
	const map_Ch = { ".": 0, "o": 1, "r": 2, "w": 3, "b": 4, "u": 5, "s": 6, "j": 7, "l": 8 };
	for(let y = 0; y < rows; y++)
	{
		const line = ng.grid[y];
		const off = y * cols;
		for(let x = 0; x < cols; x++)
		{
			cells[off + x] = map_Ch[line[x]] || 0;
		}
	}
	// Decode optional 3D elevation grids (zBase + zStep * index) into flat Float32Arrays
	const has_3D = Boolean(ng.is3D && Array.isArray(ng.zGrid) && ng.zGrid.length === rows);
	let z0 = null;
	let z1 = null;
	if(has_3D)
	{
		const z_Base = Number(ng.zBase || 0);
		const z_Step = Number(ng.zStep || 1.0);
		z0 = new Float32Array(total);
		z1 = new Float32Array(total);
		z0.fill(-9999);
		z1.fill(-9999);
		const has_Top = Array.isArray(ng.zTopGrid) && ng.zTopGrid.length === rows;
		for(let y = 0; y < rows; y++)
		{
			const z_Row = ng.zGrid[y];
			const t_Row = has_Top ? ng.zTopGrid[y] : null;
			const off = y * cols;
			for(let x = 0; x < cols; x++)
			{
				const c0 = z_Row.charCodeAt(x);
				const idx0 = (c0 < 128) ? _Z3D_DECODE[c0] : -1;
				if(idx0 >= 0) { z0[off + x] = z_Base + idx0 * z_Step; }
				if(t_Row)
				{
					const c1 = t_Row.charCodeAt(x);
					const idx1 = (c1 < 128) ? _Z3D_DECODE[c1] : -1;
					if(idx1 >= 0) { z1[off + x] = z_Base + idx1 * z_Step; }
				}
			}
		}
	}
	// Pre-tag which 'j' cells are stepped terrace collars adjacent (within 2 cells) to raised 'b' platforms (lower climb threshold!)
	const is_Terrace = new Uint8Array(total);
	for(let y = 0; y < rows; y++)
	{
		for(let x = 0; x < cols; x++)
		{
			if(cells[y * cols + x] !== 7) { continue; }
			let near_B = false;
			for(let dy = -2; dy <= 2 && !near_B; dy++)
			{
				const ny = y + dy;
				if(ny < 0 || ny >= rows) { continue; }
				for(let dx = -2; dx <= 2; dx++)
				{
					const nx = x + dx;
					if(nx >= 0 && nx < cols && cells[ny * cols + nx] === 4) { near_B = true; break; }
				}
			}
			if(near_B) { is_Terrace[y * cols + x] = 1; }
		}
	}
	const cal = hub.calibration || { ax: 0.5, ay: -0.5 };
	const step_Mx = Math.abs(Number(cal.ax || 0.5)) * cs;
	const step_My = Math.abs(Number(cal.ay || 0.5)) * cs;
	const step_M = (step_Mx + step_My) * 0.5;
	const parsed = { cs: cs, cols: cols, rows: rows, total: total, cells: cells, is_Terrace: is_Terrace, step_M: step_M, has_3D: has_3D, z0: z0, z1: z1 };
	_hub_NavGrid_Parsed_Cache.set(hub_Name, parsed);
	return parsed;
}

function get_Effective_NavGrid_Jump_Profile(mob_Cfg, is_Mounted = false)
{
	const mounted = Boolean(is_Mounted);
	const jp = (typeof get_Jump_Physics_Profile === "function")
		? Object.assign({}, get_Jump_Physics_Profile(mob_Cfg, mounted))
		: { jump_Skill: 40, is_Mounted: mounted, can_Ledge_Grab: !mounted, direct_Height_M: 3.75, mantle_Reach_M: mounted ? 0 : 2.05, ledge_Grab_M: mounted ? 3.75 : 5.80, feather_Fall: true, descent_MPS: 5.17, can_Jump_Terrace: true, can_Vault_Low_Roof: !mounted, drop_Penalty_M: 1.2, cache_Tag: mounted ? "TFM" : "RFG" };
	const wp = (typeof get_Water_Physics_Profile === "function")
		? get_Water_Physics_Profile(mob_Cfg)
		: { water_Weight: 2.6, best_Water_MPS: 3.0, cache_Tag: "W26" };
	jp.water_Weight = Number(wp.water_Weight || 2.6);
	jp.water_MPS = Number(wp.best_Water_MPS || 3.0);
	jp.cache_Tag = String(jp.cache_Tag || "RFG") + "_" + String(wp.cache_Tag || "W26");
	return jp;
}

function navGrid_Can_Walk(code, z, jump_Prof, is_Terrace_Cell = 0)
{
	if(code === 0) { return false; }
	if(z === 0) { return code === 1 || code === 2 || code === 3 || code === 5 || code === 6 || code === 8; }
	if(code === 4 || code === 5 || code === 6) { return true; }
	if(code === 7)
	{
		if(!jump_Prof) { return true; }
		return is_Terrace_Cell ? Boolean(jump_Prof.can_Jump_Terrace) : Boolean(jump_Prof.can_Vault_Low_Roof);
	}
	return false;
}

function navGrid_Cell_Search_Weight(code, z, is_Terrace_Cell = 0, jump_Prof = null)
{
	if(z === 0)
	{
		if(code === 1 || code === 5) { return 1.0; }
		if(code === 6) { return 1.05; }
		if(code === 2) { return 1.22; }
		if(code === 3) { return (jump_Prof && jump_Prof.water_Weight) ? jump_Prof.water_Weight : 2.6; }
		if(code === 8) { return 5.5; }
		return 999;
	}
	if(code === 4 || code === 5) { return 1.0; }
	if(code === 6) { return 1.05; }
	if(code === 7) { return is_Terrace_Cell ? 1.12 : 1.32; }
	return 999;
}

function snap_Hub_Point_To_NavGrid_Node(ng, pt, jump_Prof)
{
	const gx0 = Math.max(0, Math.min(ng.cols - 1, Math.floor(Number(pt.u || 0) / ng.cs)));
	const gy0 = Math.max(0, Math.min(ng.rows - 1, Math.floor(Number(pt.v || 0) / ng.cs)));
	const f0 = gy0 * ng.cols + gx0;
	const c0 = ng.cells[f0];

	// Elevation-aware 3D snapping: when pt.oz is known (e.g., Harbor Haverdasher 185.3m vs Arachnophobia 144.9m!),
	// pick the nearest walkable cell & Z-layer matching pt.oz so elevated cliff quests NEVER snap to docks 40m below!
	const has_OZ = Boolean(ng.has_3D && ng.z0 && pt && pt.oz !== undefined && pt.oz !== null && Number.isFinite(Number(pt.oz)));
	if(has_OZ)
	{
		const target_OZ = Number(pt.oz);
		const step_M = ng.step_M || 3.0;
		let best_Id = -1;
		let best_Score = Infinity;
		for(let rad = 0; rad <= 8; rad++)
		{
			for(let dy = -rad; dy <= rad; dy++)
			{
				const ny = gy0 + dy;
				if(ny < 0 || ny >= ng.rows) { continue; }
				for(let dx = -rad; dx <= rad; dx++)
				{
					if(rad > 0 && Math.abs(dx) !== rad && Math.abs(dy) !== rad) { continue; }
					const nx = gx0 + dx;
					if(nx < 0 || nx >= ng.cols) { continue; }
					const nf = ny * ng.cols + nx;
					const cv = ng.cells[nf];
					if(cv === 0) { continue; }
					const h_Dist = Math.hypot(dx, dy) * step_M;
					for(let try_Z = 0; try_Z < 2; try_Z++)
					{
						if(!navGrid_Can_Walk(cv, try_Z, jump_Prof, ng.is_Terrace[nf])) { continue; }
						const node_Z = (try_Z === 1 && ng.z1 && ng.z1[nf] > -500) ? ng.z1[nf] : ng.z0[nf];
						if(node_Z < -500) { continue; }
						const z_Diff = Math.abs(node_Z - target_OZ);
						const score = h_Dist + z_Diff * 3.0 + (z_Diff > 6.5 ? 90.0 : 0.0);
						if(score < best_Score)
						{
							best_Score = score;
							best_Id = try_Z * ng.total + nf;
						}
					}
				}
			}
			// Early exit once we've found a clean same-elevation match within radius
			if(best_Id !== -1 && best_Score < (rad + 1) * step_M + 10.0) { return best_Id; }
		}
		if(best_Id !== -1) { return best_Id; }
	}

	const pref_Z = (pt.z === 1 || pt.z === 0) ? pt.z : ((c0 === 4 || c0 === 7) ? 1 : 0);
	if(navGrid_Can_Walk(c0, pref_Z, jump_Prof, ng.is_Terrace[f0]))
	{
		return pref_Z * ng.total + f0;
	}
	for(let pass = 0; pass < 2; pass++)
	{
		const try_Z = pass === 0 ? pref_Z : (1 - pref_Z);
		let best_Id = -1;
		let best_D2 = Infinity;
		for(let rad = 1; rad <= 8; rad++)
		{
			for(let dy = -rad; dy <= rad; dy++)
			{
				const ny = gy0 + dy;
				if(ny < 0 || ny >= ng.rows) { continue; }
				for(let dx = -rad; dx <= rad; dx++)
				{
					if(Math.abs(dx) !== rad && Math.abs(dy) !== rad) { continue; }
					const nx = gx0 + dx;
					if(nx < 0 || nx >= ng.cols) { continue; }
					const nf = ny * ng.cols + nx;
					if(navGrid_Can_Walk(ng.cells[nf], try_Z, jump_Prof, ng.is_Terrace[nf]))
					{
						const d2 = dx * dx + dy * dy;
						if(d2 < best_D2) { best_D2 = d2; best_Id = try_Z * ng.total + nf; }
					}
				}
			}
			if(best_Id !== -1) { return best_Id; }
		}
	}
	return -1;
}

function get_Hub_NavGrid_Dijkstra_Field(hub_Name, ng, start_Id, jump_Prof)
{
	const j_Tag = jump_Prof ? jump_Prof.cache_Tag : "RF";
	const key = hub_Name + "|" + start_Id + "|" + j_Tag;
	const cached = _hub_NavGrid_Field_Cache.get(key);
	if(cached) { return cached; }

	const N = ng.total * 2;
	const dist = new Float32Array(N);
	dist.fill(1e9);
	const prev = new Int32Array(N);
	prev.fill(-1);
	const closed = new Uint8Array(N);

	// Compact binary min-heap (flat typed arrays — zero GC churn; 4x capacity handles duplicate pushes cleanly)
	let h_Cap = Math.max(256, N * 4);
	let h_Nodes = new Int32Array(h_Cap);
	let h_Costs = new Float32Array(h_Cap);
	let h_Size = 0;
	const heap_Push = (node, cost) =>
	{
		if(h_Size >= h_Cap)
		{
			h_Cap *= 2;
			const nn = new Int32Array(h_Cap); nn.set(h_Nodes); h_Nodes = nn;
			const nc = new Float32Array(h_Cap); nc.set(h_Costs); h_Costs = nc;
		}
		let idx = h_Size++;
		while(idx > 0)
		{
			const par = (idx - 1) >> 1;
			if(h_Costs[par] <= cost) { break; }
			h_Nodes[idx] = h_Nodes[par];
			h_Costs[idx] = h_Costs[par];
			idx = par;
		}
		h_Nodes[idx] = node;
		h_Costs[idx] = cost;
	};
	const heap_Pop = () =>
	{
		const top = h_Nodes[0];
		const last_N = h_Nodes[--h_Size];
		const last_C = h_Costs[h_Size];
		let idx = 0;
		const half = h_Size >> 1;
		while(idx < half)
		{
			let child = (idx << 1) + 1;
			if(child + 1 < h_Size && h_Costs[child + 1] < h_Costs[child]) { child++; }
			if(last_C <= h_Costs[child]) { break; }
			h_Nodes[idx] = h_Nodes[child];
			h_Costs[idx] = h_Costs[child];
			idx = child;
		}
		h_Nodes[idx] = last_N;
		h_Costs[idx] = last_C;
		return top;
	};

	dist[start_Id] = 0;
	heap_Push(start_Id, 0);

	const cols = ng.cols, rows = ng.rows, total = ng.total, cells = ng.cells, is_Terrace = ng.is_Terrace, step_M = ng.step_M;
	const has_3D = Boolean(ng.has_3D && ng.z0);
	const z0_Arr = ng.z0, z1_Arr = ng.z1;
	const direct_Jump_M = jump_Prof ? Number(jump_Prof.direct_Height_M || 3.75) : 3.75;
	const ledge_Grab_M = jump_Prof ? Number(jump_Prof.ledge_Grab_M || 5.80) : 5.80;
	const descent_MPS = jump_Prof ? Number(jump_Prof.descent_MPS || 5.17) : 5.17;
	const DIRS = [
		[1, 0, 1.0], [-1, 0, 1.0], [0, 1, 1.0], [0, -1, 1.0],
		[1, 1, 1.41421356], [-1, 1, 1.41421356], [1, -1, 1.41421356], [-1, -1, 1.41421356]
	];
	const DROP_PENALTY_M = jump_Prof ? Number(jump_Prof.drop_Penalty_M || 1.2) : 1.2;
	const is_Mounted_Prof = Boolean(jump_Prof && jump_Prof.is_Mounted);
	const has_FF_Prof = !jump_Prof || jump_Prof.feather_Fall !== false;
	const calc_Drop_Extra_M = (drop_H, step_Horiz_M) =>
	{
		// Exact measured physics: unmounted holds Block mid-air -> g = 27.5 m/s^2 (release before landing for 0 dmg);
		// mounted stays capped at 5.17 m/s Feather Fall (blocking dismounts!). Horizontal travel continues in parallel!
		const drop_Sec = (typeof compute_Vertical_Drop_Sec === "function")
			? compute_Vertical_Drop_Sec(drop_H, is_Mounted_Prof, has_FF_Prof)
			: (is_Mounted_Prof && has_FF_Prof ? (drop_H / 5.17) : Math.sqrt((2.0 * drop_H) / 27.5));
		const ref_MPS = is_Mounted_Prof ? 12.6 : 9.2;
		const horiz_Sec = step_Horiz_M / ref_MPS;
		const net_Extra_M = Math.max(0, drop_Sec - horiz_Sec) * ref_MPS;
		return has_FF_Prof ? Math.max(DROP_PENALTY_M, net_Extra_M) : (DROP_PENALTY_M + net_Extra_M + drop_H * 0.25);
	};
	const STAIR_LINK_M = 1.5;
	const TERRACE_JUMP_M = 2.5;
	const ROOF_JUMP_M = 4.5;

	while(h_Size > 0)
	{
		const u = heap_Pop();
		if(closed[u]) { continue; }
		closed[u] = 1;
		const du = dist[u];
		const z = u >= total ? 1 : 0;
		const flat = z === 1 ? (u - total) : u;
		const gy = (flat / cols) | 0;
		const gx = flat - gy * cols;
		const cu = cells[flat];
		const wu = navGrid_Cell_Search_Weight(cu, z, is_Terrace[flat], jump_Prof);
		const zu_M = has_3D ? ((z === 1 && z1_Arr && z1_Arr[flat] > -500) ? z1_Arr[flat] : z0_Arr[flat]) : 0;

		// 1. Two-way vertical transition on Stairs / Ramps ('s' = 6) — enforce realistic stair elevation span in 3D!
		if(cu === 6)
		{
			let allow_Stair_Link = true;
			if(has_3D && z0_Arr[flat] > -500 && z1_Arr && z1_Arr[flat] > -500)
			{
				const dz_St = Math.abs(z1_Arr[flat] - z0_Arr[flat]);
				if(dz_St > 5.5) { allow_Stair_Link = false; }
			}
			if(allow_Stair_Link)
			{
				const v_Vert = (1 - z) * total + flat;
				const nd = du + STAIR_LINK_M;
				if(!closed[v_Vert] && nd < dist[v_Vert])
				{
					dist[v_Vert] = nd;
					prev[v_Vert] = u;
					heap_Push(v_Vert, nd);
				}
			}
		}

		// 2. 8-connected horizontal moves on same Z + Feather Fall drop-downs + 3D Jump/Ledge-Grab climbs
		for(let d = 0; d < 8; d++)
		{
			const dx = DIRS[d][0], dy = DIRS[d][1], mult = DIRS[d][2];
			const nx = gx + dx, ny = gy + dy;
			if(nx < 0 || nx >= cols || ny < 0 || ny >= rows) { continue; }
			const n_Flat = ny * cols + nx;
			const cv = cells[n_Flat];
			if(cv === 0) { continue; }
			const nv_Terr = is_Terrace[n_Flat];
			const horiz_M = step_M * mult;

			// Same-Z horizontal step (with true 3D directional dz slope / Jump / Ledge-Grab / Feather-Fall physics!)
			let same_Z_OK = navGrid_Can_Walk(cv, z, jump_Prof, nv_Terr);
			if(same_Z_OK && dx !== 0 && dy !== 0)
			{
				const f1 = gy * cols + nx, f2 = ny * cols + gx;
				if(!navGrid_Can_Walk(cells[f1], z, jump_Prof, is_Terrace[f1]) && !navGrid_Can_Walk(cells[f2], z, jump_Prof, is_Terrace[f2])) { same_Z_OK = false; }
			}
			if(same_Z_OK)
			{
				let vert_Extra = (z === 1 && cu === 7 && (cv === 4 || cv === 5)) ? 1.5 : 0;
				let blocked_3D = false;
				if(has_3D && zu_M > -500)
				{
					const zv_M = (z === 1 && z1_Arr && z1_Arr[n_Flat] > -500) ? z1_Arr[n_Flat] : z0_Arr[n_Flat];
					if(zv_M > -500)
					{
						const dz = zv_M - zu_M;
						const step_Up_M = (typeof DDO_STEP_UP_HEIGHT_M !== "undefined") ? DDO_STEP_UP_HEIGHT_M : 0.40;
						if(dz > step_Up_M)
						{
							const on_Stair_Edge = (cu === 6 || cv === 6);
							const both_Stair = (cu === 6 && cv === 6);
							const on_Bridge = (z === 1 && (cu === 5 || cv === 5));
							const max_Stair_DZ = both_Stair ? 6.5 : (on_Stair_Edge ? 5.5 : 4.5);
							const slope = dz / Math.max(1.0, horiz_M);
							// Flat-landing physics: steep sloped rock cliffs ('r', code=2) CANNOT be ledge-grabbed or jump-chained!
							const dest_Is_Steep_Slope = (z === 0 && cv === 2);
							const src_Is_Steep_Slope = (z === 0 && cu === 2);
							if(((on_Stair_Edge || on_Bridge) && dz <= max_Stair_DZ) || (!dest_Is_Steep_Slope && slope <= 0.85) || (dest_Is_Steep_Slope && slope <= 0.90) || dz <= 1.25)
							{
								vert_Extra += dz * 0.35; // gentle uphill grade or continuous ramp/stair
							}
							else if(!dest_Is_Steep_Slope && dz <= direct_Jump_M)
							{
								vert_Extra += TERRACE_JUMP_M; // Direct Jump onto flat ground/ledge (never onto slippery cliff slope!)
							}
							else if(!dest_Is_Steep_Slope && !src_Is_Steep_Slope && dz <= ledge_Grab_M)
							{
								vert_Extra += ROOF_JUMP_M; // Flat-ledge mantle climb (requires flat horizontal ledge!)
							}
							else
							{
								blocked_3D = true; // Sheer impassable cliff or steep un-grabable mountain slope upward!
							}
						}
						else if(dz < -2.6 && cu !== 6 && cv !== 6)
						{
							// True 3D drop-down cost: unmounted Block-cancel gravity (27.5 m/s^2) vs mounted Feather Fall (5.17 m/s)
							vert_Extra += calc_Drop_Extra_M(-dz, horiz_M);
						}
					}
				}
				if(!blocked_3D)
				{
					const wv = navGrid_Cell_Search_Weight(cv, z, nv_Terr, jump_Prof);
					const nd = du + horiz_M * ((wu + wv) * 0.5) + vert_Extra;
					const v_Same = z * total + n_Flat;
					if(!closed[v_Same] && nd < dist[v_Same])
					{
						dist[v_Same] = nd;
						prev[v_Same] = u;
						heap_Push(v_Same, nd);
					}
				}
			}

			// Cross-layer Z=1 -> Z=0 step / ramp entry / Feather Fall drop-down onto ANY walkable Z=0 cell ('o'=1, 'r'=2, 'w'=3, 'u'=5, 's'=6)
			// Enforces true 3D elevation difference so lower docks (145m) NEVER jump up onto a 185m cliff, while connecting piers/bridges seamlessly to ramp feet!
			if(z === 1 && (cu === 4 || cu === 5 || cu === 6 || cu === 7) && (cv === 1 || cv === 2 || cv === 3 || cv === 5 || cv === 6))
			{
				let allow_Drop = true;
				let drop_Extra = DROP_PENALTY_M;
				if(has_3D && zu_M > -500 && z0_Arr[n_Flat] > -500)
				{
					const dz_Drop = z0_Arr[n_Flat] - zu_M;
					const on_Stair_Edge = (cu === 6 || cv === 6);
					const max_St_DZ = (cu === 6 && cv === 6) ? 6.5 : 5.5;
					if(dz_Drop <= 1.35 && dz_Drop >= -2.6)
					{
						drop_Extra = Math.max(0.3, Math.max(0, dz_Drop) * 0.35);
					}
					else if(on_Stair_Edge && dz_Drop > 0 && dz_Drop <= max_St_DZ)
					{
						drop_Extra = dz_Drop * 0.35;
					}
					else if(dz_Drop > ledge_Grab_M) { allow_Drop = false; }
					else if(dz_Drop > direct_Jump_M) { drop_Extra = ROOF_JUMP_M; }
					else if(dz_Drop > 1.35) { drop_Extra = TERRACE_JUMP_M; }
					else if(dz_Drop < -2.6)
					{
						drop_Extra = calc_Drop_Extra_M(-dz_Drop, horiz_M);
					}
				}
				if(allow_Drop)
				{
					const wv0 = navGrid_Cell_Search_Weight(cv, 0, 0, jump_Prof);
					const nd = du + horiz_M * ((1.0 + wv0) * 0.5) + drop_Extra;
					const v_Drop = n_Flat;
					if(!closed[v_Drop] && nd < dist[v_Drop])
					{
						dist[v_Drop] = nd;
						prev[v_Drop] = u;
						heap_Push(v_Drop, nd);
					}
				}
			}

			// Cross-layer Z=0 -> Z=1 ramp / bridge / jump / flat-ledge mantle climb onto ANY walkable Z=1 cell ('b'=4, 'u'=5, 's'=6, 'j'=7)
			if(z === 0 && (cu === 1 || cu === 2 || cu === 5 || cu === 6) && (cv === 7 || (has_3D && (cv === 4 || cv === 5 || cv === 6))))
			{
				let can_Climb = false;
				let climb_Cost = ROOF_JUMP_M;
				if(has_3D && zu_M > -500 && z1_Arr && z1_Arr[n_Flat] > -500)
				{
					const dz_Up = z1_Arr[n_Flat] - zu_M;
					const on_Stair_Edge = (cu === 6 || cv === 6);
					const max_St_DZ = (cu === 6 && cv === 6) ? 6.5 : 5.5;
					if(dz_Up <= 1.35 && dz_Up >= -2.6) { can_Climb = true; climb_Cost = 0.4; }
					else if(on_Stair_Edge && dz_Up > 0 && dz_Up <= max_St_DZ) { can_Climb = true; climb_Cost = dz_Up * 0.35; }
					else if(dz_Up > 0 && dz_Up <= direct_Jump_M) { can_Climb = true; climb_Cost = TERRACE_JUMP_M; }
					else if(dz_Up > 0 && dz_Up <= ledge_Grab_M) { can_Climb = true; climb_Cost = ROOF_JUMP_M; }
					else if(dz_Up < -2.6)
					{
						can_Climb = true;
						climb_Cost = calc_Drop_Extra_M(-dz_Up, horiz_M);
					}
				}
				else if(cv === 7)
				{
					can_Climb = nv_Terr ? Boolean(jump_Prof && jump_Prof.can_Jump_Terrace) : Boolean(jump_Prof && jump_Prof.can_Vault_Low_Roof);
					climb_Cost = nv_Terr ? TERRACE_JUMP_M : ROOF_JUMP_M;
				}
				if(can_Climb)
				{
					const wv1 = navGrid_Cell_Search_Weight(cv, 1, nv_Terr, jump_Prof);
					const nd = du + horiz_M * ((wu + wv1) * 0.5) + climb_Cost;
					const v_Up = total + n_Flat;
					if(!closed[v_Up] && nd < dist[v_Up])
					{
						dist[v_Up] = nd;
						prev[v_Up] = u;
						heap_Push(v_Up, nd);
					}
				}
			}
		}
	}

	if(_hub_NavGrid_Field_Cache.size > 120) { _hub_NavGrid_Field_Cache.clear(); }
	const res = { dist: dist, prev: prev };
	_hub_NavGrid_Field_Cache.set(key, res);
	return res;
}

function navGrid_Has_SameZ_LOS(ng, x0, y0, x1, y1, z, allow_Water, jump_Prof, allow_Lava = false)
{
	const dx = x1 - x0;
	const dy = y1 - y0;
	const cell_Dist = Math.hypot(dx, dy);
	const steps = Math.max(2, Math.ceil(cell_Dist * 2.5));
	const sample_M = Math.max(0.5, (cell_Dist * ng.step_M) / steps);
	const cols = ng.cols, rows = ng.rows, cells = ng.cells, is_Terrace = ng.is_Terrace;
	const has_3D = Boolean(ng.has_3D && ng.z0);
	const z_Arr = (z === 1 && ng.z1) ? ng.z1 : ng.z0;
	let prev_Z = -9999;
	let prev_F = -1;
	if(has_3D)
	{
		prev_F = Math.max(0, Math.min(rows - 1, Math.floor(y0 + 0.5))) * cols + Math.max(0, Math.min(cols - 1, Math.floor(x0 + 0.5)));
		prev_Z = (z_Arr[prev_F] > -500) ? z_Arr[prev_F] : ng.z0[prev_F];
	}
	for(let s = 1; s < steps; s++)
	{
		const t = s / steps;
		const fx = x0 + dx * t;
		const fy = y0 + dy * t;
		const gx = Math.floor(fx + 0.5);
		const gy = Math.floor(fy + 0.5);
		if(gx < 0 || gx >= cols || gy < 0 || gy >= rows) { return false; }
		const f = gy * cols + gx;
		const c = cells[f];
		if(!navGrid_Can_Walk(c, z, jump_Prof, is_Terrace[f])) { return false; }
		if(z === 0 && c === 3 && !allow_Water) { return false; }
		if(z === 0 && c === 8 && !allow_Lava) { return false; }
		if(has_3D && f !== prev_F)
		{
			const cz = (z_Arr[f] > -500) ? z_Arr[f] : ng.z0[f];
			if(prev_Z > -500 && cz > -500)
			{
				const dz = cz - prev_Z;
				if(dz > 5.0 || (c !== 6 && dz > 1.35 && (dz / Math.max(sample_M, ng.step_M * 0.7)) > 0.80)) { return false; }
			}
			if(cz > -500) { prev_Z = cz; }
			prev_F = f;
		}
	}
	return true;
}

function compute_Hub_NavGrid_Route(hub_Name, hub, ng, pt_A, pt_B, disp_A, disp_B, mob_Cfg, is_Mounted = false)
{
	const jump_Prof = get_Effective_NavGrid_Jump_Profile(mob_Cfg, is_Mounted);
	const start_Id = snap_Hub_Point_To_NavGrid_Node(ng, pt_A, jump_Prof);
	const end_Id = snap_Hub_Point_To_NavGrid_Node(ng, pt_B, jump_Prof);
	if(start_Id === -1 || end_Id === -1 || start_Id === end_Id)
	{
		const dm = hub_UV_Distance_Meters(hub, pt_A, pt_B);
		return { points: [disp_A, disp_B], meters: Number(dm.toFixed(1)), has_Drop: false, has_Jump: false };
	}

	const field = get_Hub_NavGrid_Dijkstra_Field(hub_Name, ng, start_Id, jump_Prof);
	const cols = ng.cols, total = ng.total, cells = ng.cells;
	let eff_End = end_Id;
	if(field.dist[eff_End] >= 1e8)
	{
		// Check alternate Z-layer on the exact same cell, then immediate same-elevation doorstep cells (rad 1..2)
		const end_Flat = end_Id >= total ? (end_Id - total) : end_Id;
		const alt_End = end_Id >= total ? end_Flat : (end_Flat + total);
		if(field.dist[alt_End] < 1e8)
		{
			eff_End = alt_End;
		}
		else
		{
			const ex0 = end_Flat % cols, ey0 = (end_Flat / cols) | 0;
			const has_Target_OZ = Boolean(ng.has_3D && ng.z0 && pt_B && pt_B.oz !== undefined && pt_B.oz !== null && Number.isFinite(Number(pt_B.oz)));
			const target_Z = has_Target_OZ ? Number(pt_B.oz) : ((ng.has_3D && ng.z0) ? ((end_Id >= total && ng.z1 && ng.z1[end_Flat] > -500) ? ng.z1[end_Flat] : ng.z0[end_Flat]) : -9999);
			let best_Node = -1, best_Cost = Infinity;
			for(let rad = 1; rad <= 2; rad++)
			{
				for(let dy = -rad; dy <= rad; dy++)
				{
					const ny = ey0 + dy;
					if(ny < 0 || ny >= ng.rows) { continue; }
					for(let dx = -rad; dx <= rad; dx++)
					{
						if(Math.abs(dx) !== rad && Math.abs(dy) !== rad) { continue; }
						const nx = ex0 + dx;
						if(nx < 0 || nx >= cols) { continue; }
						const nf = ny * cols + nx;
						for(let tz = 0; tz < 2; tz++)
						{
							const cand = tz * total + nf;
							if(field.dist[cand] >= 1e8) { continue; }
							let z_Pen = 0;
							if(ng.has_3D && ng.z0 && target_Z > -500)
							{
								const cz = (tz === 1 && ng.z1 && ng.z1[nf] > -500) ? ng.z1[nf] : ng.z0[nf];
								if(cz > -500)
								{
									const dz = Math.abs(cz - target_Z);
									if(dz > 8.5) { continue; }
									z_Pen = dz * 2.5;
								}
							}
							const sc = Math.hypot(dx, dy) * (ng.step_M || 3.0) + z_Pen;
							if(sc < best_Cost) { best_Cost = sc; best_Node = cand; }
						}
					}
				}
				if(best_Node !== -1) { break; }
			}
			if(best_Node !== -1) { eff_End = best_Node; }
		}
	}
	if(field.dist[eff_End] >= 1e8)
	{
		const dm = hub_UV_Distance_Meters(hub, pt_A, pt_B);
		return { points: [disp_A, disp_B], meters: Number((dm * 2.5 + 40).toFixed(1)), has_Drop: false, has_Jump: false, is_Fallback: true };
	}

	const raw = [];
	let cur = eff_End;
	let guard = 0;
	let uses_Water = false;
	let uses_Lava = false;
	while(cur !== -1 && guard++ < 4000)
	{
		const z = cur >= total ? 1 : 0;
		const flat = z === 1 ? (cur - total) : cur;
		const gy = (flat / cols) | 0;
		const gx = flat - gy * cols;
		const c = cells[flat];
		if(z === 0 && c === 3) { uses_Water = true; }
		if(z === 0 && c === 8) { uses_Lava = true; }
		raw.push({ gx: gx, gy: gy, z: z, c: c });
		if(cur === start_Id) { break; }
		cur = field.prev[cur];
	}
	raw.reverse();

	const smoothed_Cells = [];
	let seg_Start = 0;
	let has_Drop = false;
	let drop_Count = 0;
	let has_Jump = false;
	let jump_Count = 0;
	while(seg_Start < raw.length)
	{
		const seg_Z = raw[seg_Start].z;
		let seg_End = seg_Start;
		while(seg_End + 1 < raw.length && raw[seg_End + 1].z === seg_Z) { seg_End++; }

		let i = seg_Start;
		if(smoothed_Cells.length === 0 || smoothed_Cells[smoothed_Cells.length - 1] !== raw[i])
		{
			smoothed_Cells.push(raw[i]);
		}
		while(i < seg_End)
		{
			let farthest = i + 1;
			for(let j = seg_End; j > i + 1; j--)
			{
				if(navGrid_Has_SameZ_LOS(ng, raw[i].gx, raw[i].gy, raw[j].gx, raw[j].gy, seg_Z, uses_Water, jump_Prof, uses_Lava))
				{
					farthest = j;
					break;
				}
			}
			smoothed_Cells.push(raw[farthest]);
			i = farthest;
		}

		if(seg_End + 1 < raw.length)
		{
			if(seg_Z === 1 && raw[seg_End + 1].z === 0 && raw[seg_End].c !== 6)
			{
				has_Drop = true;
				drop_Count++;
			}
			else if(seg_Z === 0 && raw[seg_End + 1].z === 1 && raw[seg_End].c !== 6 && raw[seg_End + 1].c === 7)
			{
				has_Jump = true;
				jump_Count++;
			}
		}
		seg_Start = seg_End + 1;
	}
	if(ng.has_3D && ng.z0 && raw.length >= 2)
	{
		for(let k = 0; k < raw.length - 1; k++)
		{
			const a = raw[k], b = raw[k + 1];
			if(a.c === 6 || b.c === 6) { continue; }
			const fa = a.gy * cols + a.gx, fb = b.gy * cols + b.gx;
			const za = (a.z === 1 && ng.z1 && ng.z1[fa] > -500) ? ng.z1[fa] : ng.z0[fa];
			const zb = (b.z === 1 && ng.z1 && ng.z1[fb] > -500) ? ng.z1[fb] : ng.z0[fb];
			if(za > -500 && zb > -500)
			{
				const dz = zb - za;
				if(dz < -2.8) { has_Drop = true; drop_Count++; }
				else if(dz > 1.6 && (dz / Math.max(1.0, ng.step_M)) > 0.85) { has_Jump = true; jump_Count++; }
			}
		}
	}

	const pts = [disp_A];
	const cs = ng.cs;
	for(let k = 1; k < smoothed_Cells.length - 1; k++)
	{
		pts.push({
			u: (smoothed_Cells[k].gx + 0.5) * cs,
			v: (smoothed_Cells[k].gy + 0.5) * cs,
			z: smoothed_Cells[k].z
		});
	}
	pts.push(disp_B);

	let phys_M = drop_Count * Number(jump_Prof.drop_Penalty_M || 1.2) + jump_Count * 3.0;
	for(let k = 0; k < pts.length - 1; k++)
	{
		phys_M += hub_UV_Distance_Meters(hub, pts[k], pts[k + 1]);
	}
	if(uses_Water)
	{
		let water_Cells = 0;
		for(let k = 0; k < raw.length; k++) { if(raw[k].z === 0 && raw[k].c === 3) { water_Cells++; } }
		const extra_Water_Factor = Math.max(0.08, Number(jump_Prof.water_Weight || 2.6) - 1.0);
		phys_M += water_Cells * ng.step_M * extra_Water_Factor;
	}
	if(uses_Lava)
	{
		let lava_Cells = 0;
		for(let k = 0; k < raw.length; k++) { if(raw[k].z === 0 && raw[k].c === 8) { lava_Cells++; } }
		phys_M += lava_Cells * ng.step_M * 4.5;
	}
	return {
		points: pts,
		meters: Number(phys_M.toFixed(1)),
		has_Drop: has_Drop,
		has_Jump: has_Jump,
		uses_Water: uses_Water,
		uses_Lava: uses_Lava
	};
}

function render_Hub_Vector_3D_Cartography_SVG(hub_Name, dark_Theme = true, is_Blend_Overlay = false)
{
	// Procedural 100% Pin-Free Architectural 3D Vector Cartography generated directly from each hub's .dat NavGrid & Z elevation mesh.
	// Crisp at 600% zoom, zero baked-in raster pins, run-length merged & cached per (hub, theme, blend) for <0.2ms redraws!
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	const ng = get_Parsed_Hub_NavGrid(hub_Name);
	if(!hub || !ng) { return ""; }
	const cache_Key = hub_Name + "|" + (dark_Theme ? "D" : "L") + "|" + (is_Blend_Overlay ? "B" : "V");
	if(_hub_Vector_Carto_Cache.has(cache_Key))
	{
		return _hub_Vector_Carto_Cache.get(cache_Key);
	}

	const cs = ng.cs;
	const cols = ng.cols;
	const rows = ng.rows;
	const total = ng.total;
	const cells = ng.cells;
	const z0 = ng.z0;
	const has_3D = Boolean(ng.has_3D && z0);
	const W = Number(hub.width || (cols * cs));
	const H = Number(hub.height || (rows * cs));

	// Compute walkable ground Z range for clean 6-band elevation contour shading
	let z_Min = Infinity;
	let z_Max = -Infinity;
	if(has_3D)
	{
		for(let i = 0; i < total; i++)
		{
			const c = cells[i];
			if(c === 1 || c === 2 || c === 4 || c === 5 || c === 6 || c === 7)
			{
				const zv = z0[i];
				if(zv > -500)
				{
					if(zv < z_Min) { z_Min = zv; }
					if(zv > z_Max) { z_Max = zv; }
				}
			}
		}
	}
	if(!Number.isFinite(z_Min) || !Number.isFinite(z_Max) || (z_Max - z_Min) < 1.0)
	{
		z_Min = 0;
		z_Max = 10;
	}
	const z_Span = Math.max(1.0, z_Max - z_Min);

	// Differentiate interior city buildings/walls (within 2 cells of playable terrain) vs outer map void
	const is_Building = new Uint8Array(total);
	for(let y = 0; y < rows; y++)
	{
		const off = y * cols;
		for(let x = 0; x < cols; x++)
		{
			if(cells[off + x] !== 0) { continue; }
			let near_Play = false;
			for(let dy = -2; dy <= 2 && !near_Play; dy++)
			{
				const ny = y + dy;
				if(ny < 0 || ny >= rows) { continue; }
				const noff = ny * cols;
				for(let dx = -2; dx <= 2; dx++)
				{
					const nx = x + dx;
					if(nx >= 0 && nx < cols && cells[noff + nx] !== 0) { near_Play = true; break; }
				}
			}
			if(near_Play) { is_Building[off + x] = 1; }
		}
	}

	// Detect coastal vs deep water so shorelines have crisp depth framing
	const is_Shallow_Water = new Uint8Array(total);
	for(let y = 0; y < rows; y++)
	{
		const off = y * cols;
		for(let x = 0; x < cols; x++)
		{
			if(cells[off + x] !== 3) { continue; }
			let near_Land = false;
			for(let dy = -1; dy <= 1 && !near_Land; dy++)
			{
				const ny = y + dy;
				if(ny < 0 || ny >= rows) { continue; }
				const noff = ny * cols;
				for(let dx = -1; dx <= 1; dx++)
				{
					const nx = x + dx;
					if(nx >= 0 && nx < cols)
					{
						const nc = cells[noff + nx];
						if(nc !== 3 && nc !== 0) { near_Land = true; break; }
					}
				}
			}
			if(near_Land) { is_Shallow_Water[off + x] = 1; }
		}
	}

	const pal = dark_Theme
		? {
			void_BG: "#101622",
			grid_Line: "rgba(148, 163, 184, 0.06)",
			bldg_Fill: "#1e2636",
			bldg_Hatch: "rgba(9, 13, 22, 0.42)",
			ground_Bands: ["#2a3242", "#323b4e", "#3b465c", "#45516a", "#505d79", "#5c6a88"],
			curb_Fill: "#283040",
			water_Deep: "#0d3556",
			water_Shallow: "#154b76",
			water_Wave: "rgba(125, 211, 252, 0.14)",
			shore_Stroke: "#38bdf8",
			lava_Fill: "#b8320a",
			lava_Core: "#f97316",
			stair_Fill: "#8f6f3c",
			stair_Tread: "rgba(254, 240, 138, 0.34)",
			terrace_Fill: "#5c6d8c",
			bridge_Fill: "#6b5d4c",
			bridge_Rail: "#cbd5e1",
			roof_Fill: "#4d3f4a",
			roof_Hatch: "rgba(245, 158, 11, 0.14)",
			wall_Edge: "#070b13",
			cliff_Dark: "rgba(5, 9, 18, 0.72)",
			cliff_Light: "rgba(203, 213, 225, 0.24)",
			frame_Stroke: "rgba(148, 163, 184, 0.24)",
			hud_BG: "rgba(15, 23, 42, 0.82)",
			hud_Border: "rgba(148, 163, 184, 0.38)",
			hud_Text: "#e2e8f0",
			hud_Accent: "#facc15"
		}
		: {
			void_BG: "#cec0a2",
			grid_Line: "rgba(71, 55, 34, 0.08)",
			bldg_Fill: "#a49375",
			bldg_Hatch: "rgba(68, 52, 32, 0.22)",
			ground_Bands: ["#d5c7ab", "#ddd1b8", "#e5dac3", "#ece3cf", "#f2ead8", "#f7f1e2"],
			curb_Fill: "#cbba9b",
			water_Deep: "#5a93b8",
			water_Shallow: "#7ab3d4",
			water_Wave: "rgba(255, 255, 255, 0.24)",
			shore_Stroke: "#2b648a",
			lava_Fill: "#c23b0c",
			lava_Core: "#fb923c",
			stair_Fill: "#c69e56",
			stair_Tread: "rgba(68, 44, 14, 0.30)",
			terrace_Fill: "#f5eedc",
			bridge_Fill: "#b7996e",
			bridge_Rail: "#5c472c",
			roof_Fill: "#b5967e",
			roof_Hatch: "rgba(92, 54, 34, 0.18)",
			wall_Edge: "#4a3c28",
			cliff_Dark: "rgba(58, 44, 26, 0.56)",
			cliff_Light: "rgba(255, 252, 240, 0.48)",
			frame_Stroke: "rgba(74, 60, 40, 0.36)",
			hud_BG: "rgba(247, 241, 226, 0.90)",
			hud_Border: "rgba(92, 74, 48, 0.45)",
			hud_Text: "#2e2418",
			hud_Accent: "#b45309"
		};

	const parts = [];
	const pat_ID_Pfx = "hm_V3D_" + (dark_Theme ? "D" : "L") + "_";
	parts.push("<defs>"
		+ "<pattern id = \"" + pat_ID_Pfx + "bldg\" width = \"8\" height = \"8\" patternUnits = \"userSpaceOnUse\" patternTransform = \"rotate(45)\">"
		+ "<line x1 = \"0\" y1 = \"0\" x2 = \"0\" y2 = \"8\" stroke = \"" + pal.bldg_Hatch + "\" stroke-width = \"2.2\"/>"
		+ "</pattern>"
		+ "<pattern id = \"" + pat_ID_Pfx + "water\" width = \"18\" height = \"10\" patternUnits = \"userSpaceOnUse\">"
		+ "<path d = \"M 0,5 Q 4.5,2.5 9,5 T 18,5\" fill = \"none\" stroke = \"" + pal.water_Wave + "\" stroke-width = \"1.1\"/>"
		+ "</pattern>"
		+ "<pattern id = \"" + pat_ID_Pfx + "stairs\" width = \"5\" height = \"5\" patternUnits = \"userSpaceOnUse\">"
		+ "<line x1 = \"0\" y1 = \"2.5\" x2 = \"5\" y2 = \"2.5\" stroke = \"" + pal.stair_Tread + "\" stroke-width = \"1.1\"/>"
		+ "</pattern>"
		+ "<pattern id = \"" + pat_ID_Pfx + "roof\" width = \"7\" height = \"7\" patternUnits = \"userSpaceOnUse\" patternTransform = \"rotate(-45)\">"
		+ "<line x1 = \"0\" y1 = \"0\" x2 = \"0\" y2 = \"7\" stroke = \"" + pal.roof_Hatch + "\" stroke-width = \"1.8\"/>"
		+ "</pattern>"
		+ "</defs>");

	parts.push("<g class = \"hm_Vector_3D_Base\" pointer-events = \"none\">");

	if(!is_Blend_Overlay)
	{
		// 1. Solid cartography backdrop + calibrated 50m survey grid
		parts.push("<rect x = \"0\" y = \"0\" width = \"" + W + "\" height = \"" + H + "\" fill = \"" + pal.void_BG + "\"/>");
		const cal = hub.calibration || { ax: 0.55 };
		const grid_Step_Px = Math.max(36, Math.min(140, 50 / Math.max(0.15, Math.abs(Number(cal.ax || 0.55)))));
		const grid_D = [];
		for(let gx = grid_Step_Px; gx < W; gx += grid_Step_Px) { grid_D.push("M " + gx.toFixed(1) + ",0 L " + gx.toFixed(1) + "," + H); }
		for(let gy = grid_Step_Px; gy < H; gy += grid_Step_Px) { grid_D.push("M 0," + gy.toFixed(1) + " L " + W + "," + gy.toFixed(1)); }
		if(grid_D.length > 0)
		{
			parts.push("<path d = \"" + grid_D.join(" ") + "\" fill = \"none\" stroke = \"" + pal.grid_Line + "\" stroke-width = \"1\"/>");
		}

		// 2. Run-length merged terrain & elevation fills (super fast SVG DOM!)
		const get_Cell_Style_Key = (idx) =>
		{
			const c = cells[idx];
			if(c === 0) { return is_Building[idx] ? "B" : ""; }
			if(c === 3) { return is_Shallow_Water[idx] ? "WS" : "WD"; }
			if(c === 8) { return "L"; }
			if(c === 6) { return "S"; }
			if(c === 5) { return "U"; }
			if(c === 4) { return "T"; }
			if(c === 7) { return "J"; }
			if(c === 2 && !has_3D) { return "R"; }
			if(has_3D && z0[idx] > -500)
			{
				const norm = Math.max(0, Math.min(0.999, (z0[idx] - z_Min) / z_Span));
				const b_Idx = Math.floor(norm * pal.ground_Bands.length);
				return "G" + b_Idx;
			}
			return "G2";
		};

		const fill_By_Key = {
			B: pal.bldg_Fill,
			WD: pal.water_Deep,
			WS: pal.water_Shallow,
			L: pal.lava_Fill,
			S: pal.stair_Fill,
			U: pal.bridge_Fill,
			T: pal.terrace_Fill,
			J: pal.roof_Fill,
			R: pal.curb_Fill
		};
		for(let b = 0; b < pal.ground_Bands.length; b++) { fill_By_Key["G" + b] = pal.ground_Bands[b]; }

		const hatch_Overlay_Rects = [];
		for(let y = 0; y < rows; y++)
		{
			const off = y * cols;
			const py = y * cs;
			let x = 0;
			while(x < cols)
			{
				const k = get_Cell_Style_Key(off + x);
				let x2 = x + 1;
				while(x2 < cols && get_Cell_Style_Key(off + x2) === k) { x2++; }
				if(k)
				{
					const px = x * cs;
					const rw = (x2 - x) * cs;
					parts.push("<rect x = \"" + px + "\" y = \"" + py + "\" width = \"" + rw + "\" height = \"" + cs + "\" fill = \"" + fill_By_Key[k] + "\"/>");
					if(k === "B")
					{
						hatch_Overlay_Rects.push("<rect x = \"" + px + "\" y = \"" + py + "\" width = \"" + rw + "\" height = \"" + cs + "\" fill = \"url(#" + pat_ID_Pfx + "bldg)\"/>");
					}
					else if(k === "WD" || k === "WS")
					{
						hatch_Overlay_Rects.push("<rect x = \"" + px + "\" y = \"" + py + "\" width = \"" + rw + "\" height = \"" + cs + "\" fill = \"url(#" + pat_ID_Pfx + "water)\"/>");
					}
					else if(k === "S")
					{
						hatch_Overlay_Rects.push("<rect x = \"" + px + "\" y = \"" + py + "\" width = \"" + rw + "\" height = \"" + cs + "\" fill = \"url(#" + pat_ID_Pfx + "stairs)\"/>");
					}
					else if(k === "J")
					{
						hatch_Overlay_Rects.push("<rect x = \"" + px + "\" y = \"" + py + "\" width = \"" + rw + "\" height = \"" + cs + "\" fill = \"url(#" + pat_ID_Pfx + "roof)\"/>");
					}
					else if(k === "L")
					{
						hatch_Overlay_Rects.push("<rect x = \"" + (px + 1.5) + "\" y = \"" + (py + 1.5) + "\" width = \"" + Math.max(2, rw - 3) + "\" height = \"" + Math.max(2, cs - 3) + "\" fill = \"" + pal.lava_Core + "\" opacity = \"0.65\"/>");
					}
				}
				x = x2;
			}
		}
		if(hatch_Overlay_Rects.length > 0)
		{
			parts.push(hatch_Overlay_Rects.join(""));
		}
	}

	// 3. Crisp Architectural Edge Strokes (Standalone Vector mode only — never draw blocky cell-grid squares over 3D Ortho artwork!)
	if(!is_Blend_Overlay)
	{
		const wall_Segs = [];
		const shore_Segs = [];
		const bridge_Segs = [];
		const cliff_Dark_Segs = [];
		const cliff_Light_Segs = [];
		const CLIFF_DZ_M = 2.2;

		for(let y = 0; y < rows; y++)
		{
			const off = y * cols;
			const py = y * cs;
			const py1 = py + cs;
			for(let x = 0; x < cols; x++)
			{
				const i = off + x;
				const c = cells[i];
				const px = x * cs;
				const px1 = px + cs;

				// Right neighbor edge (x -> x + 1)
				if(x + 1 < cols)
				{
					const j = i + 1;
					const c2 = cells[j];
					if((c === 0) !== (c2 === 0))
					{
						wall_Segs.push("M " + px1 + "," + py + " L " + px1 + "," + py1);
					}
					else if((c === 3) !== (c2 === 3) && c !== 0 && c2 !== 0)
					{
						shore_Segs.push("M " + px1 + "," + py + " L " + px1 + "," + py1);
					}
					else if((c === 5) !== (c2 === 5) && c !== 0 && c2 !== 0)
					{
						bridge_Segs.push("M " + px1 + "," + py + " L " + px1 + "," + py1);
					}
					else if(has_3D && c !== 0 && c2 !== 0 && c !== 3 && c2 !== 3 && z0[i] > -500 && z0[j] > -500)
					{
						const dz = z0[j] - z0[i];
						if(Math.abs(dz) >= CLIFF_DZ_M)
						{
							cliff_Dark_Segs.push("M " + px1 + "," + py + " L " + px1 + "," + py1);
							const ox = dz > 0 ? (px1 + 1.1) : (px1 - 1.1);
							cliff_Light_Segs.push("M " + ox.toFixed(1) + "," + py + " L " + ox.toFixed(1) + "," + py1);
						}
					}
				}
				// Bottom neighbor edge (y -> y + 1)
				if(y + 1 < rows)
				{
					const j = i + cols;
					const c2 = cells[j];
					if((c === 0) !== (c2 === 0))
					{
						wall_Segs.push("M " + px + "," + py1 + " L " + px1 + "," + py1);
					}
					else if((c === 3) !== (c2 === 3) && c !== 0 && c2 !== 0)
					{
						shore_Segs.push("M " + px + "," + py1 + " L " + px1 + "," + py1);
					}
					else if((c === 5) !== (c2 === 5) && c !== 0 && c2 !== 0)
					{
						bridge_Segs.push("M " + px + "," + py1 + " L " + px1 + "," + py1);
					}
					else if(has_3D && c !== 0 && c2 !== 0 && c !== 3 && c2 !== 3 && z0[i] > -500 && z0[j] > -500)
					{
						const dz = z0[j] - z0[i];
						if(Math.abs(dz) >= CLIFF_DZ_M)
						{
							cliff_Dark_Segs.push("M " + px + "," + py1 + " L " + px1 + "," + py1);
							const oy = dz > 0 ? (py1 + 1.1) : (py1 - 1.1);
							cliff_Light_Segs.push("M " + px + "," + oy.toFixed(1) + " L " + px1 + "," + oy.toFixed(1));
						}
					}
				}
			}
		}

		if(cliff_Light_Segs.length > 0)
		{
			parts.push("<path d = \"" + cliff_Light_Segs.join(" ") + "\" fill = \"none\" stroke = \"" + pal.cliff_Light + "\" stroke-width = \"1.1\"/>");
		}
		if(cliff_Dark_Segs.length > 0)
		{
			parts.push("<path d = \"" + cliff_Dark_Segs.join(" ") + "\" fill = \"none\" stroke = \"" + pal.cliff_Dark + "\" stroke-width = \"1.35\"/>");
		}
		if(shore_Segs.length > 0)
		{
			parts.push("<path d = \"" + shore_Segs.join(" ") + "\" fill = \"none\" stroke = \"" + pal.shore_Stroke + "\" stroke-width = \"1.7\" stroke-linecap = \"round\"/>");
		}
		if(bridge_Segs.length > 0)
		{
			parts.push("<path d = \"" + bridge_Segs.join(" ") + "\" fill = \"none\" stroke = \"" + pal.bridge_Rail + "\" stroke-width = \"1.6\" stroke-linecap = \"round\"/>");
		}
		if(wall_Segs.length > 0)
		{
			parts.push("<path d = \"" + wall_Segs.join(" ") + "\" fill = \"none\" stroke = \"" + pal.wall_Edge + "\" stroke-width = \"1.9\" stroke-linecap = \"square\"/>");
		}
	}

	// 4. Clean Architectural Map Border, Compass Rose (top-right, clear of Zoom buttons) & True-Metric 50m Scale Bar (bottom-left)
	if(!is_Blend_Overlay)
	{
		parts.push("<rect x = \"3\" y = \"3\" width = \"" + (W - 6) + "\" height = \"" + (H - 6) + "\" rx = \"4\" fill = \"none\" stroke = \"" + pal.frame_Stroke + "\" stroke-width = \"1.5\"/>");
	}
	const cal_Scale = hub.calibration || { ax: 0.55 };
	const m_Per_Px = Math.max(0.15, Math.abs(Number(cal_Scale.ax || 0.55)));
	const bar_Meters = m_Per_Px >= 2.2 ? 250 : (m_Per_Px >= 1.1 ? 100 : 50);
	const px_Bar = Math.max(34, Math.min(140, bar_Meters / m_Per_Px));
	const sb_X = 14;
	const sb_Y = H - 30;
	const sb_W = Math.max(66, px_Bar + 24);
	const bar_X0 = sb_X + (sb_W - px_Bar) * 0.5;
	parts.push("<g class = \"hm_Carto_HUD\" opacity = \"0.92\">"
		// True-metric Scale Bar (bottom-left)
		+ "<rect x = \"" + sb_X + "\" y = \"" + sb_Y + "\" width = \"" + sb_W.toFixed(1) + "\" height = \"20\" rx = \"4\" fill = \"" + pal.hud_BG + "\" stroke = \"" + pal.hud_Border + "\" stroke-width = \"1\"/>"
		+ "<line x1 = \"" + bar_X0.toFixed(1) + "\" y1 = \"" + (sb_Y + 13.5) + "\" x2 = \"" + (bar_X0 + px_Bar).toFixed(1) + "\" y2 = \"" + (sb_Y + 13.5) + "\" stroke = \"" + pal.hud_Accent + "\" stroke-width = \"2\"/>"
		+ "<line x1 = \"" + bar_X0.toFixed(1) + "\" y1 = \"" + (sb_Y + 9.5) + "\" x2 = \"" + bar_X0.toFixed(1) + "\" y2 = \"" + (sb_Y + 16) + "\" stroke = \"" + pal.hud_Accent + "\" stroke-width = \"1.4\"/>"
		+ "<line x1 = \"" + (bar_X0 + px_Bar * 0.5).toFixed(1) + "\" y1 = \"" + (sb_Y + 11) + "\" x2 = \"" + (bar_X0 + px_Bar * 0.5).toFixed(1) + "\" y2 = \"" + (sb_Y + 15.5) + "\" stroke = \"" + pal.hud_Text + "\" stroke-width = \"1\"/>"
		+ "<line x1 = \"" + (bar_X0 + px_Bar).toFixed(1) + "\" y1 = \"" + (sb_Y + 9.5) + "\" x2 = \"" + (bar_X0 + px_Bar).toFixed(1) + "\" y2 = \"" + (sb_Y + 16) + "\" stroke = \"" + pal.hud_Accent + "\" stroke-width = \"1.4\"/>"
		+ "<text x = \"" + (sb_X + sb_W * 0.5).toFixed(1) + "\" y = \"" + (sb_Y + 9.5) + "\" text-anchor = \"middle\" font-size = \"8.5\" font-weight = \"700\" fill = \"" + pal.hud_Text + "\">" + bar_Meters + "m</text>"
		// Minimalist Compass Rose (bottom-right)
		+ "<g transform = \"translate(" + (W - 28).toFixed(1) + "," + (H - 28).toFixed(1) + ")\">"
		+ "<circle cx = \"0\" cy = \"0\" r = \"15\" fill = \"" + pal.hud_BG + "\" stroke = \"" + pal.hud_Border + "\" stroke-width = \"1\"/>"
		+ "<polygon points = \"0,-11 3.2,-1 0,2.5 -3.2,-1\" fill = \"" + pal.hud_Accent + "\"/>"
		+ "<polygon points = \"0,11 2.6,1 0,-1.5 -2.6,1\" fill = \"" + pal.hud_Text + "\" opacity = \"0.55\"/>"
		+ "<line x1 = \"-9\" y1 = \"0\" x2 = \"9\" y2 = \"0\" stroke = \"" + pal.hud_Text + "\" stroke-width = \"0.9\" opacity = \"0.5\"/>"
		+ "<text x = \"0\" y = \"-12.5\" text-anchor = \"middle\" font-size = \"7.5\" font-weight = \"800\" fill = \"" + pal.hud_Accent + "\">N</text>"
		+ "</g>"
		+ "</g>");

	parts.push("</g>");
	const out = parts.join("");
	_hub_Vector_Carto_Cache.set(cache_Key, out);
	return out;
}

function get_Hub_Waypoint_Shortest_Matrix(hub_Name)
{
	if(_hub_Waypoint_Matrix_Cache.has(hub_Name))
	{
		return _hub_Waypoint_Matrix_Cache.get(hub_Name);
	}
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub || !hub.waypoints || !Array.isArray(hub.waypoint_Edges) || hub.waypoint_Edges.length === 0)
	{
		_hub_Waypoint_Matrix_Cache.set(hub_Name, null);
		return null;
	}
	const keys = Object.keys(hub.waypoints);
	const n = keys.length;
	const idx_By_Key = new Map();
	const pts = new Array(n);
	const meters_Pts = new Array(n);
	for(let i = 0; i < n; i++)
	{
		idx_By_Key.set(keys[i], i);
		pts[i] = hub.waypoints[keys[i]];
		meters_Pts[i] = convert_Hub_UV_To_Meters(hub, pts[i].u, pts[i].v);
	}
	const dist = new Array(n);
	const next = new Array(n);
	for(let i = 0; i < n; i++)
	{
		dist[i] = new Float64Array(n).fill(Infinity);
		next[i] = new Int16Array(n).fill(-1);
		dist[i][i] = 0;
		next[i][i] = i;
	}
	for(let i = 0; i < hub.waypoint_Edges.length; i++)
	{
		const [a, b] = hub.waypoint_Edges[i];
		const ia = idx_By_Key.get(a);
		const ib = idx_By_Key.get(b);
		if(ia === undefined || ib === undefined) { continue; }
		const d = Math.hypot(meters_Pts[ib].x - meters_Pts[ia].x, meters_Pts[ib].y - meters_Pts[ia].y);
		if(d < dist[ia][ib])
		{
			dist[ia][ib] = d;
			next[ia][ib] = ib;
		}
		if(d < dist[ib][ia])
		{
			dist[ib][ia] = d;
			next[ib][ia] = ia;
		}
	}
	// Floyd-Warshall all-pairs shortest paths (runs once per hub in <0.1ms)
	for(let k = 0; k < n; k++)
	{
		const dk = dist[k];
		for(let i = 0; i < n; i++)
		{
			const dik = dist[i][k];
			if(dik === Infinity) { continue; }
			const di = dist[i];
			const ni = next[i];
			for(let j = 0; j < n; j++)
			{
				const cand = dik + dk[j];
				if(cand < di[j] - 1e-6)
				{
					di[j] = cand;
					ni[j] = ni[k];
				}
			}
		}
	}
	const mat = { n: n, keys: keys, pts: pts, meters_Pts: meters_Pts, dist: dist, next: next };
	_hub_Waypoint_Matrix_Cache.set(hub_Name, mat);
	return mat;
}

function find_Nearest_Two_Waypoints(mat, m_Pt)
{
	let b1_Idx = -1, b1_D = Infinity;
	let b2_Idx = -1, b2_D = Infinity;
	const m_Pts = mat.meters_Pts;
	const px = m_Pt.x, py = m_Pt.y;
	for(let i = 0; i < mat.n; i++)
	{
		const d = Math.hypot(m_Pts[i].x - px, m_Pts[i].y - py);
		if(d < b1_D)
		{
			b2_Idx = b1_Idx; b2_D = b1_D;
			b1_Idx = i; b1_D = d;
		}
		else if(d < b2_D)
		{
			b2_Idx = i; b2_D = d;
		}
	}
	const res = [];
	if(b1_Idx !== -1) { res.push({ i: b1_Idx, d: b1_D }); }
	if(b2_Idx !== -1) { res.push({ i: b2_Idx, d: b2_D }); }
	return res;
}

function compute_Hub_Obstacle_Route(hub_Name, pt_A, pt_B, mob_Cfg = null, is_Mounted = false)
{
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub || !pt_A || !pt_B)
	{
		return { points: [], meters: 0 };
	}
	const disp_A = get_Hub_Display_UV(pt_A);
	const disp_B = get_Hub_Display_UV(pt_B);
	const jump_Prof = get_Effective_NavGrid_Jump_Profile(mob_Cfg, is_Mounted);
	const cache_Key = hub_Name + "|" + jump_Prof.cache_Tag + "|" + Number(pt_A.u).toFixed(1) + "," + Number(pt_A.v).toFixed(1) + "," + (pt_A.z ?? "") + "," + (pt_A.oz ?? "") + "|" + disp_A.u.toFixed(1) + "," + disp_A.v.toFixed(1)
		+ "->" + Number(pt_B.u).toFixed(1) + "," + Number(pt_B.v).toFixed(1) + "," + (pt_B.z ?? "") + "," + (pt_B.oz ?? "") + "|" + disp_B.u.toFixed(1) + "," + disp_B.v.toFixed(1);
	const cached = _hub_Route_Leg_Cache.get(cache_Key);
	if(cached) { return cached; }

	// Prefer true multi-Z weighted NavGrid when available for this hub!
	const ng = get_Parsed_Hub_NavGrid(hub_Name);
	if(ng)
	{
		const ng_Res = compute_Hub_NavGrid_Route(hub_Name, hub, ng, pt_A, pt_B, disp_A, disp_B, mob_Cfg, is_Mounted);
		if(_hub_Route_Leg_Cache.size > 8000) { _hub_Route_Leg_Cache.clear(); }
		_hub_Route_Leg_Cache.set(cache_Key, ng_Res);
		return ng_Res;
	}

	const mA = convert_Hub_UV_To_Meters(hub, pt_A.u, pt_A.v);
	const mB = convert_Hub_UV_To_Meters(hub, pt_B.u, pt_B.v);
	const direct_M = Math.hypot(mB.x - mA.x, mB.y - mA.y);
	const mat = get_Hub_Waypoint_Shortest_Matrix(hub_Name);
	if(direct_M <= 20 || !mat)
	{
		const direct_Res = { points: [disp_A, disp_B], meters: Number(direct_M.toFixed(1)) };
		_hub_Route_Leg_Cache.set(cache_Key, direct_Res);
		return direct_Res;
	}

	const near_A = find_Nearest_Two_Waypoints(mat, mA);
	const near_B = find_Nearest_Two_Waypoints(mat, mB);
	let best_D = Infinity;
	let best_IA = -1;
	let best_IB = -1;
	let use_Direct = false;

	// If start and end share the same closest road junction (same street block), allow direct walk
	if(near_A.length > 0 && near_B.length > 0 && near_A[0].i === near_B[0].i && direct_M <= 42)
	{
		best_D = direct_M;
		use_Direct = true;
	}

	for(let a = 0; a < near_A.length; a++)
	{
		const ia = near_A[a].i;
		const da = near_A[a].d;
		for(let b = 0; b < near_B.length; b++)
		{
			const ib = near_B[b].i;
			const mid_D = mat.dist[ia][ib];
			if(mid_D === Infinity) { continue; }
			const tot = da + mid_D + near_B[b].d;
			if(tot < best_D - 1e-6)
			{
				best_D = tot;
				best_IA = ia;
				best_IB = ib;
				use_Direct = false;
			}
		}
	}

	let res;
	if(use_Direct || best_IA === -1 || best_IB === -1)
	{
		res = { points: [disp_A, disp_B], meters: Number(direct_M.toFixed(1)) };
	}
	else
	{
		const path_Pts = [disp_A];
		let cur = best_IA;
		let guard = 0;
		while(cur !== -1 && guard++ < mat.n + 2)
		{
			path_Pts.push({ u: mat.pts[cur].u, v: mat.pts[cur].v });
			if(cur === best_IB) { break; }
			cur = mat.next[cur][best_IB];
		}
		path_Pts.push(disp_B);
		res = { points: path_Pts, meters: Number(best_D.toFixed(1)) };
	}
	if(_hub_Route_Leg_Cache.size > 8000) { _hub_Route_Leg_Cache.clear(); }
	_hub_Route_Leg_Cache.set(cache_Key, res);
	return res;
}

function get_DDO_Wiki_Quest_Map_URL(quest_Name)
{
	const clean = String(quest_Name || "").trim().replace(/\s*\(Legendary\)\s*$/i, "");
	return "https://ddowiki.com/page/" + encodeURIComponent(clean.replace(/ /g, "_")) + "#Maps";
}

function get_Hub_Map_Portal_UV(hub_Name, portal_Key)
{
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub || !Array.isArray(hub.portals)) { return null; }
	const exact = hub.portals.find(p => p.key === portal_Key);
	if(exact) { return exact; }
	const def_P = hub.portals.find(p => p.key === (hub.default_Arrival || "__Teleport__"));
	return def_P || hub.portals[0] || null;
}

function render_Hub_Portal_Marker_SVG(portal_Kind, cx, cy, is_Start)
{
	// Museum-grade vector remasters traced directly from DDO's official 10x10 / 11x11 map legend textures:
	// - "hub"        (0x4102B18A): Bright lime-green 8-point compass star with neon highlight cross & black outline
	// - "wilderness" (0x410080E1): Warm golden-yellow 4-corner flared X-frame with hollow center square & ochre shading
	// - "airship"    (0x4102CF73): Upright chunky emerald-green anchor with flat crossbar, squared U-flukes & lime highlight
	// - "teleporter" (0x41009E23): Faceted icy-blue crystal globe with white specular glints & sapphire shadow
	// - "teleport"   (0x41058BEE): Deep indigo/electric-blue concentric arcane portal ring with glowing center pip
	const x = cx.toFixed(1);
	const y = cy.toFixed(1);
	const s = is_Start ? 1.24 : 1.0;
	const f = (v) => v.toFixed(2);

	const hit_Circle = "<circle class = \"hm_Portal_Hit\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"" + (is_Start ? "11.5" : "10.0") + "\" fill = \"transparent\"/>";
	if(use_Pixel_Hub_Map_Icons() && DDO_HUB_MAP_ICON_SPRITES[portal_Kind])
	{
		const sz = (is_Start ? 17.5 : 14.0);
		return hit_Circle
			+ (is_Start ? ("<circle class = \"hm_Portal_Start_Ring\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"" + (sz * 0.62).toFixed(1) + "\"/>") : "")
			+ "<image class = \"hm_Portal_Sprite\" href = \"" + DDO_HUB_MAP_ICON_SPRITES[portal_Kind] + "\" x = \"" + (cx - sz / 2).toFixed(1) + "\" y = \"" + (cy - sz / 2).toFixed(1) + "\" width = \"" + sz.toFixed(1) + "\" height = \"" + sz.toFixed(1) + "\" preserveAspectRatio = \"xMidYMid meet\"/>";
	}

	const start_Ring = hit_Circle + (is_Start
		? ("<circle class = \"hm_Portal_Start_Ring\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"" + (10.5 * s).toFixed(1) + "\"/>")
		: "");

	if(portal_Kind === "wilderness")
	{
		// Pixel-faithful remaster of 0x410080E1 (10x10): bold bright gold 4-corner flared X-frame with crisp hollow center
		const o = 6.15 * s;  // outer corner extent
		const e = 2.05 * s;  // chunky corner block inner edge
		const n = 3.15 * s;  // pinched N/E/S/W side bridge
		const h = 1.45 * s;  // hollow center square half-size
		const d_Outer = ""
			+ "M " + f(-o) + "," + f(-o) + " L " + f(-e) + "," + f(-o)
			+ " L " + f(-e) + "," + f(-n) + " L " + f(e) + "," + f(-n)
			+ " L " + f(e) + "," + f(-o) + " L " + f(o) + "," + f(-o)
			+ " L " + f(o) + "," + f(-e) + " L " + f(n) + "," + f(-e)
			+ " L " + f(n) + "," + f(e) + " L " + f(o) + "," + f(e)
			+ " L " + f(o) + "," + f(o) + " L " + f(e) + "," + f(o)
			+ " L " + f(e) + "," + f(n) + " L " + f(-e) + "," + f(n)
			+ " L " + f(-e) + "," + f(o) + " L " + f(-o) + "," + f(o)
			+ " L " + f(-o) + "," + f(e) + " L " + f(-n) + "," + f(e)
			+ " L " + f(-n) + "," + f(-e) + " L " + f(-o) + "," + f(-e) + " Z";
		const d_Hole = "M " + f(-h) + "," + f(-h) + " L " + f(-h) + "," + f(h)
			+ " L " + f(h) + "," + f(h) + " L " + f(h) + "," + f(-h) + " Z";
		const d_Hi = "M " + f(-5.2 * s) + "," + f(-5.1 * s) + " L " + f(-2.9 * s) + "," + f(-5.1 * s)
			+ " M " + f(2.9 * s) + "," + f(-5.1 * s) + " L " + f(5.2 * s) + "," + f(-5.1 * s)
			+ " M " + f(-2.2 * s) + "," + f(-2.3 * s) + " L " + f(2.2 * s) + "," + f(-2.3 * s)
			+ " M " + f(-5.1 * s) + "," + f(2.9 * s) + " L " + f(-5.1 * s) + "," + f(5.1 * s);
		const d_Sh = "M " + f(-5.2 * s) + "," + f(5.2 * s) + " L " + f(-2.9 * s) + "," + f(5.2 * s)
			+ " M " + f(2.9 * s) + "," + f(5.2 * s) + " L " + f(5.2 * s) + "," + f(5.2 * s)
			+ " M " + f(5.2 * s) + "," + f(2.9 * s) + " L " + f(5.2 * s) + "," + f(5.2 * s);
		return start_Ring + "<g class = \"hm_Portal_Exit_Group\" transform = \"translate(" + x + "," + y + ")\">"
			+ "<path class = \"hm_Portal_Wild_Shape\" fill-rule = \"evenodd\" d = \"" + d_Outer + " " + d_Hole + "\"/>"
			+ "<path d = \"" + d_Hi + "\" fill = \"none\" stroke = \"#fff9a8\" stroke-width = \"" + f(1.1 * s) + "\" stroke-linecap = \"square\" pointer-events = \"none\"/>"
			+ "<path d = \"" + d_Sh + "\" fill = \"none\" stroke = \"#b87c06\" stroke-width = \"" + f(1.0 * s) + "\" stroke-linecap = \"square\" pointer-events = \"none\"/>"
			+ "<rect x = \"" + f(-h) + "\" y = \"" + f(-h) + "\" width = \"" + f(2 * h) + "\" height = \"" + f(2 * h) + "\" fill = \"none\" stroke = \"#050503\" stroke-width = \"" + f(0.95 * s) + "\" pointer-events = \"none\"/>"
			+ "</g>";
	}

	if(portal_Kind === "airship")
	{
		// Pixel-faithful remaster of 0x4102CF73 (10x10): tall bright neon-emerald upright anchor with crossbar, squared U-flukes & bottom keel point
		const d_Body = ""
			+ "M " + f(-1.35 * s) + "," + f(-6.2 * s)
			+ " L " + f(1.35 * s) + "," + f(-6.2 * s)
			+ " L " + f(1.35 * s) + "," + f(-3.75 * s)
			+ " L " + f(3.55 * s) + "," + f(-3.75 * s)
			+ " L " + f(3.55 * s) + "," + f(-1.55 * s)
			+ " L " + f(1.35 * s) + "," + f(-1.55 * s)
			+ " L " + f(1.35 * s) + "," + f(2.85 * s)
			+ " L " + f(3.25 * s) + "," + f(2.85 * s)
			+ " L " + f(3.25 * s) + "," + f(-0.15 * s)
			+ " L " + f(5.65 * s) + "," + f(-0.15 * s)
			+ " L " + f(5.65 * s) + "," + f(3.65 * s)
			+ " C " + f(5.65 * s) + "," + f(5.05 * s) + " " + f(4.45 * s) + "," + f(5.45 * s) + " " + f(1.75 * s) + "," + f(5.45 * s)
			+ " L " + f(0.9 * s) + "," + f(6.2 * s)
			+ " L " + f(-0.9 * s) + "," + f(6.2 * s)
			+ " L " + f(-1.75 * s) + "," + f(5.45 * s)
			+ " C " + f(-4.45 * s) + "," + f(5.45 * s) + " " + f(-5.65 * s) + "," + f(5.05 * s) + " " + f(-5.65 * s) + "," + f(3.65 * s)
			+ " L " + f(-5.65 * s) + "," + f(-0.15 * s)
			+ " L " + f(-3.25 * s) + "," + f(-0.15 * s)
			+ " L " + f(-3.25 * s) + "," + f(2.85 * s)
			+ " L " + f(-1.35 * s) + "," + f(2.85 * s)
			+ " L " + f(-1.35 * s) + "," + f(-1.55 * s)
			+ " L " + f(-3.55 * s) + "," + f(-1.55 * s)
			+ " L " + f(-3.55 * s) + "," + f(-3.75 * s)
			+ " L " + f(-1.35 * s) + "," + f(-3.75 * s) + " Z";
		const d_Hi = "M " + f(-0.25 * s) + "," + f(-5.2 * s) + " L " + f(-0.25 * s) + "," + f(4.6 * s)
			+ " M " + f(-2.65 * s) + "," + f(-2.65 * s) + " L " + f(2.65 * s) + "," + f(-2.65 * s)
			+ " M " + f(-4.45 * s) + "," + f(0.85 * s) + " L " + f(-4.45 * s) + "," + f(4.0 * s) + " L " + f(4.45 * s) + "," + f(4.0 * s) + " L " + f(4.45 * s) + "," + f(0.85 * s);
		return start_Ring + "<g class = \"hm_Portal_Airship_Group\" transform = \"translate(" + x + "," + y + ")\">"
			+ "<path class = \"hm_Portal_Anchor_Shape\" d = \"" + d_Body + "\"/>"
			+ "<path d = \"" + d_Hi + "\" fill = \"none\" stroke = \"#88ff70\" stroke-width = \"" + f(1.25 * s) + "\" stroke-linecap = \"round\" stroke-linejoin = \"round\" pointer-events = \"none\"/>"
			+ "</g>";
	}

	if(portal_Kind === "teleporter")
	{
		// Pixel-faithful remaster of 0x41009E23 (10x10): faceted crystal-ice & cobalt globe with blazing white top-left facets
		const r = 6.6 * s;
		return start_Ring + "<g class = \"hm_Portal_Globe_Group\" transform = \"translate(" + x + "," + y + ")\">"
			+ "<circle class = \"hm_Portal_Globe_Rim\" cx = \"0\" cy = \"0\" r = \"" + f(r) + "\"/>"
			+ "<circle cx = \"0\" cy = \"0\" r = \"" + f(r * 0.88) + "\" fill = \"#60bdf8\" pointer-events = \"none\"/>"
			+ "<path d = \"M " + f(-r * 0.82) + "," + f(r * 0.15) + " A " + f(r * 0.85) + "," + f(r * 0.85) + " 0 0 1 " + f(r * 0.72) + "," + f(-r * 0.42) + " L " + f(r * 0.52) + "," + f(r * 0.35) + " L " + f(-r * 0.45) + "," + f(r * 0.65) + " Z\" fill = \"#dff6ff\" pointer-events = \"none\"/>"
			+ "<polygon points = \"" + f(-r * 0.62) + "," + f(-r * 0.42) + " " + f(r * 0.25) + "," + f(-r * 0.75) + " " + f(r * 0.68) + "," + f(-r * 0.08) + " " + f(r * 0.12) + "," + f(r * 0.48) + " " + f(-r * 0.64) + "," + f(r * 0.22) + "\" fill = \"#ffffff\" pointer-events = \"none\"/>"
			+ "<polygon points = \"" + f(-r * 0.18) + "," + f(-r * 0.12) + " " + f(r * 0.44) + "," + f(-r * 0.36) + " " + f(r * 0.56) + "," + f(r * 0.26) + " " + f(-r * 0.05) + "," + f(r * 0.42) + "\" fill = \"#7ccdf8\" pointer-events = \"none\"/>"
			+ "<polygon points = \"" + f(-r * 0.58) + "," + f(r * 0.26) + " " + f(-r * 0.08) + "," + f(r * 0.22) + " " + f(r * 0.08) + "," + f(r * 0.78) + " " + f(-r * 0.52) + "," + f(r * 0.64) + "\" fill = \"#3b82f6\" pointer-events = \"none\"/>"
			+ "<path d = \"M " + f(-r * 0.55) + "," + f(r * 0.62) + " A " + f(r * 0.84) + "," + f(r * 0.84) + " 0 0 0 " + f(r * 0.82) + "," + f(-r * 0.22) + "\" fill = \"none\" stroke = \"#164494\" stroke-width = \"" + f(1.55 * s) + "\" stroke-linecap = \"round\" pointer-events = \"none\"/>"
			+ "</g>";
	}

	if(portal_Kind === "teleport")
	{
		// Pixel-faithful remaster of 0x41058BEE (11x11): deep indigo outer rim, bright cobalt-blue ring, dark navy trench & crisp white center pip
		const r = 6.9 * s;
		return start_Ring + "<g class = \"hm_Portal_TP_Group\" transform = \"translate(" + x + "," + y + ")\">"
			+ "<circle class = \"hm_Portal_TP_Rim\" cx = \"0\" cy = \"0\" r = \"" + f(r) + "\"/>"
			+ "<circle class = \"hm_Portal_TP_Halo\" cx = \"0\" cy = \"0\" r = \"" + f(r * 0.74) + "\"/>"
			+ "<circle cx = \"0\" cy = \"0\" r = \"" + f(r * 0.46) + "\" fill = \"#09103c\" pointer-events = \"none\"/>"
			+ "<circle class = \"hm_Portal_TP_Inner\" cx = \"0\" cy = \"0\" r = \"" + f(r * 0.21) + "\"/>"
			+ "</g>";
	}

	// Pixel-faithful remaster of 0x4102B18A (10x10): full bold neon-green 8-point compass diamond star with crisp black border & bright core cross
	const R_Maj = 8.4 * s;
	const R_Min = 6.1 * s;
	const R_In  = 4.2 * s;
	const pts = [];
	for(let i = 0; i < 16; i++)
	{
		const ang = (i * Math.PI / 8) - (Math.PI / 2);
		const rad = (i % 4 === 0) ? R_Maj : ((i % 2 === 0) ? R_Min : R_In);
		pts.push(f(Math.cos(ang) * rad) + "," + f(Math.sin(ang) * rad));
	}
	return start_Ring + "<g transform = \"translate(" + x + "," + y + ")\">"
		+ "<polygon class = \"hm_Portal_Compass\" points = \"" + pts.join(" ") + "\"/>"
		+ "<polygon points = \"0," + f(-4.6 * s) + " " + f(4.6 * s) + ",0 0," + f(4.6 * s) + " " + f(-4.6 * s) + ",0\" fill = \"#108a10\" opacity = \"0.45\" pointer-events = \"none\"/>"
		+ "<path class = \"hm_Portal_Compass_Core\" d = \"M 0," + f(-5.9 * s) + " L 0," + f(5.9 * s) + " M " + f(-5.9 * s) + ",0 L " + f(5.9 * s) + ",0\"/>"
		+ "<circle cx = \"0\" cy = \"0\" r = \"" + f(1.55 * s) + "\" fill = \"#e2ffd6\" pointer-events = \"none\"/>"
		+ "</g>";
}

function render_Hub_Quest_Mini_Icon_SVG(quest_Kind, cx, cy)
{
	const sprite_Key = DDO_HUB_MAP_ICON_SPRITES[quest_Kind] ? quest_Kind : "door";
	if(use_Pixel_Hub_Map_Icons() && DDO_HUB_MAP_ICON_SPRITES[sprite_Key])
	{
		const sz = 12.5;
		return "<image class = \"hm_Mini_Sprite\" href = \"" + DDO_HUB_MAP_ICON_SPRITES[sprite_Key] + "\" x = \"" + (cx - sz / 2).toFixed(1) + "\" y = \"" + (cy - sz / 2).toFixed(1) + "\" width = \"" + sz.toFixed(1) + "\" height = \"" + sz.toFixed(1) + "\" preserveAspectRatio = \"xMidYMid meet\"/>";
	}
	const x = cx.toFixed(1);
	const y = cy.toFixed(1);
	if(quest_Kind === "raid_npc" || quest_Kind === "raid")
	{
		// Pixel-faithful remaster of 0x41058BEA (11x11): bright neon-yellow door frame, rich crimson door, twin white panes & dark knob
		return "<g transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<rect class = \"hm_Mini_Raid_Frame\" x = \"-4.6\" y = \"-5.5\" width = \"9.2\" height = \"11.0\" rx = \"0.3\" paint-order = \"stroke\"/>"
			+ "<rect class = \"hm_Mini_Raid_Panel\" x = \"-2.9\" y = \"-3.8\" width = \"5.8\" height = \"7.8\"/>"
			+ "<rect x = \"-2.9\" y = \"0.4\" width = \"5.8\" height = \"3.6\" fill = \"#8c0e0e\"/>"
			+ "<rect class = \"hm_Mini_Door_Win\" x = \"-2.0\" y = \"-2.8\" width = \"1.6\" height = \"1.7\"/>"
			+ "<rect class = \"hm_Mini_Door_Win\" x = \"0.4\" y = \"-2.8\" width = \"1.6\" height = \"1.7\"/>"
			+ "<circle class = \"hm_Mini_Door_Knob\" cx = \"1.6\" cy = \"0.9\" r = \"0.75\"/>"
			+ "</g>";
	}
	if(quest_Kind === "challenge")
	{
		// Pixel-faithful remaster of 0x41031110 (10x10): exact chunky bright-yellow runner with warm ochre head & trailing back leg
		return "<g transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<path d = \"M -4.6,-2.7 L 0.5,-2.7 L 0.5,-4.6 L 2.9,-4.6 L 2.9,-1.2 L 1.8,-1.2 L 1.8,-0.2 L 4.5,-0.2 L 4.5,1.6 L 1.8,1.6 L 1.8,3.2 L 3.0,3.2 L 3.0,5.0 L 0.2,5.0 L 0.2,1.6 L -1.2,1.6 L -1.2,3.4 L -2.3,3.4 L -2.3,4.2 L -1.2,4.2 L -1.2,5.0 L -3.5,5.0 L -3.5,1.8 L -2.5,1.8 L -2.5,-0.2 L -1.4,-0.2 L -1.4,-1.2 L -3.2,-1.2 L -3.2,0.2 L -4.6,0.2 Z\" fill = \"#fff024\" stroke = \"#050503\" stroke-width = \"1.6\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
			+ "<rect x = \"0.5\" y = \"-4.6\" width = \"2.4\" height = \"2.4\" fill = \"#ca9428\"/>"
			+ "<path d = \"M -2.5,-0.2 L -1.2,-0.2 L -1.2,3.4 L -2.3,3.4 L -2.3,4.2 L -1.2,4.2 L -1.2,5.0 L -3.5,5.0 L -3.5,1.8 L -2.5,1.8 Z\" fill = \"#c88e24\"/>"
			+ "</g>";
	}
	if(quest_Kind === "npc")
	{
		// Pixel-faithful remaster of 0x41003403 (10x10): chunky golden goblet with bold cup, thick stem & wide pedestal
		return "<g transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<path d = \"M -4.4,-5.1 L 4.4,-5.1 L 4.4,-2.0 L 2.5,0.9 L 1.7,0.9 L 1.7,3.1 L 3.7,3.5 L 3.7,5.2 L -3.7,5.2 L -3.7,3.5 L -1.7,3.1 L -1.7,0.9 L -2.5,0.9 L -4.4,-2.0 Z\" fill = \"#ecc818\" stroke = \"#050503\" stroke-width = \"1.5\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
			+ "<path d = \"M -3.5,-4.3 L 0.2,-4.3 L -0.4,0.2 L -2.3,-0.1 Z M -1.0,1.0 L 0.1,1.0 L 0.1,4.3 L -2.7,4.3 L -1.0,3.7 Z\" fill = \"#fff475\"/>"
			+ "<path d = \"M 1.0,-4.3 L 3.5,-4.3 L 2.2,-0.1 L 0.6,0.2 Z M 0.3,1.0 L 1.1,1.0 L 1.1,3.7 L 2.7,4.3 L 0.3,4.3 Z\" fill = \"#9a700a\"/>"
			+ "</g>";
	}
	// Pixel-faithful remaster of 0x41058BEC (11x11): bright neon-yellow door frame, rich golden-brown wood panel, cream pane & dark knob
	return "<g transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
		+ "<rect class = \"hm_Mini_Door_Frame\" x = \"-4.5\" y = \"-5.5\" width = \"9.0\" height = \"11.0\" rx = \"0.3\" paint-order = \"stroke\"/>"
		+ "<rect class = \"hm_Mini_Door_Panel\" x = \"-2.7\" y = \"-3.8\" width = \"5.4\" height = \"7.8\"/>"
		+ "<rect x = \"-2.7\" y = \"0.3\" width = \"5.4\" height = \"3.7\" fill = \"#784f0e\"/>"
		+ "<rect class = \"hm_Mini_Door_Win\" x = \"-1.6\" y = \"-2.8\" width = \"2.5\" height = \"2.0\"/>"
		+ "<circle class = \"hm_Mini_Door_Knob\" cx = \"1.5\" cy = \"0.9\" r = \"0.75\"/>"
		+ "</g>";
}

function render_Hub_POI_Marker_SVG(category, cx, cy)
{
	const hit_Circle = "<circle class = \"hm_POI_Hit\" cx = \"" + cx.toFixed(1) + "\" cy = \"" + cy.toFixed(1) + "\" r = \"9.0\" fill = \"transparent\"/>";
	if(use_Pixel_Hub_Map_Icons())
	{
		const s_Key = get_Hub_POI_Sprite_Key(category);
		const href = DDO_HUB_MAP_ICON_SPRITES[s_Key];
		if(href)
		{
			const sz = 12.0;
			return hit_Circle + "<image class = \"hm_POI_Sprite hm_POI_Glyph\" href = \"" + href + "\" x = \"" + (cx - sz / 2).toFixed(1) + "\" y = \"" + (cy - sz / 2).toFixed(1) + "\" width = \"" + sz.toFixed(1) + "\" height = \"" + sz.toFixed(1) + "\" preserveAspectRatio = \"xMidYMid meet\"/>";
		}
	}
	// Pixel-faithful vector remasters matched 1:1 against DDO's official 10x10 map legend textures
	const cat = String(category || "").toLowerCase();
	const x = cx.toFixed(1);
	const y = cy.toFixed(1);
	if(cat.includes("tavern"))
	{
		// Pixel-faithful remaster of 0x41007D0D (10x10): wide bright neon-green frothy tankard with bold bright-green handle
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<path d = \"M 1.9,-2.8 L 5.4,-2.8 L 5.4,2.6 L 1.9,2.6\" fill = \"none\" stroke = \"#040804\" stroke-width = \"3.3\" stroke-linejoin = \"miter\"/>"
			+ "<path d = \"M 1.9,-2.8 L 5.4,-2.8 L 5.4,2.6 L 1.9,2.6\" fill = \"none\" stroke = \"#34f440\" stroke-width = \"1.7\" stroke-linejoin = \"miter\"/>"
			+ "<rect x = \"-5.2\" y = \"-5.2\" width = \"7.8\" height = \"10.4\" rx = \"0.6\" fill = \"#1ce02a\" stroke = \"#040804\" stroke-width = \"1.5\" paint-order = \"stroke\"/>"
			+ "<rect x = \"-4.2\" y = \"-4.2\" width = \"2.9\" height = \"8.4\" fill = \"#7eff78\"/>"
			+ "<rect x = \"0.5\" y = \"-4.2\" width = \"1.6\" height = \"8.4\" fill = \"#107e18\"/>"
			+ "<line x1 = \"-4.4\" y1 = \"-4.4\" x2 = \"1.9\" y2 = \"-4.4\" stroke = \"#d6ffd2\" stroke-width = \"1.15\"/>"
			+ "</g>";
	}
	if(cat.includes("trainer"))
	{
		// Pixel-faithful remaster of 0x41007A78 (10x10): vibrant cyan-teal-blue serrated diagonal leaf (in-game Class Trainer & Fatespinner icon!)
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<path d = \"M -5.0,-5.0 L -1.2,-4.6 L -0.4,-3.6 L 1.6,-3.2 L 2.2,-1.6 L 4.0,-0.4 L 3.8,1.4 L 4.8,3.2 L 5.5,5.3 L 3.5,4.9 L 1.6,4.2 L -0.4,3.8 L -1.6,2.2 L -3.4,1.4 L -3.8,-0.6 L -4.8,-1.8 Z\" fill = \"#0c84c8\" stroke = \"#040710\" stroke-width = \"1.5\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
			+ "<path d = \"M -4.2,-4.2 L -1.2,-3.9 L 1.2,-2.6 L 3.3,-0.2 L 3.7,2.8 L -0.2,0.0 Z\" fill = \"#28dcf4\"/>"
			+ "<path d = \"M -3.8,-3.8 L 3.8,3.8 M -1.2,-1.2 L 0.8,-2.5 M 0.8,0.8 L 2.5,-0.5 M -1.2,-1.2 L -2.5,0.8 M 0.8,0.8 L -0.5,2.5\" fill = \"none\" stroke = \"#074878\" stroke-width = \"0.85\" stroke-linecap = \"round\"/>"
			+ "</g>";
	}
	if(cat.includes("collector"))
	{
		// Pixel-faithful remaster of 0x41007D0E (10x10): stacked 6-block vivid royal-blue box pyramid (in-game Collector icon!)
		const tiles = [
			[0, -3.7], [-1.85, -0.2], [1.85, -0.2], [-3.7, 3.3], [0, 3.3], [3.7, 3.3]
		];
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ tiles.map(d =>
				"<rect x = \"" + (d[0] - 1.75).toFixed(2) + "\" y = \"" + (d[1] - 1.65).toFixed(2) + "\" width = \"3.5\" height = \"3.3\" fill = \"#5c82ff\" stroke = \"#040610\" stroke-width = \"1.3\" paint-order = \"stroke\"/>"
				+ "<rect x = \"" + (d[0] - 1.25).toFixed(2) + "\" y = \"" + (d[1] - 1.15).toFixed(2) + "\" width = \"2.2\" height = \"1.6\" fill = \"#e4eeff\"/>"
				+ "<rect x = \"" + (d[0] - 0.85).toFixed(2) + "\" y = \"" + (d[1] + 0.45).toFixed(2) + "\" width = \"2.1\" height = \"0.85\" fill = \"#2440b8\"/>"
			).join("")
			+ "</g>";
	}
	if(cat.includes("bank"))
	{
		// Pixel-faithful remaster of 0x4102B18B (10x10): wide ruffled golden-orange cinched money pouch with glowing gold belly
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<path d = \"M -3.7,-5.4 L -1.2,-4.7 L 0,-5.5 L 1.2,-4.7 L 3.7,-5.4 L 2.3,-2.2 C 5.3,-0.9 5.7,3.2 4.2,4.7 C 2.5,5.7 -2.5,5.7 -4.2,4.7 C -5.7,3.2 -5.3,-0.9 -2.3,-2.2 Z\" fill = \"#f2a820\" stroke = \"#060402\" stroke-width = \"1.5\" stroke-linejoin = \"round\" paint-order = \"stroke\"/>"
			+ "<ellipse cx = \"-0.7\" cy = \"1.2\" rx = \"2.9\" ry = \"2.7\" fill = \"#ffe268\"/>"
			+ "<path d = \"M 1.7,-1.5 C 4.0,-0.4 4.4,3.0 2.9,4.2 C 1.4,5.0 -1.3,5.0 -3.0,4.3 C 0.2,4.1 2.0,2.5 1.7,-1.5 Z\" fill = \"#98520e\"/>"
			+ "<line x1 = \"-2.4\" y1 = \"-2.2\" x2 = \"2.4\" y2 = \"-2.2\" stroke = \"#5c2c06\" stroke-width = \"1.35\"/>"
			+ "</g>";
	}
	if(cat.includes("auction"))
	{
		// Pixel-faithful remaster of 0x4100BF60 (10x10): fiery red-orange gavel angled UP-RIGHT over bold crimson sounding bar
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<rect x = \"-5.3\" y = \"2.8\" width = \"10.6\" height = \"2.7\" rx = \"0.3\" fill = \"#ee3e14\" stroke = \"#060302\" stroke-width = \"1.45\" paint-order = \"stroke\"/>"
			+ "<line x1 = \"-4.4\" y1 = \"3.5\" x2 = \"4.4\" y2 = \"3.5\" stroke = \"#ffae68\" stroke-width = \"1.0\"/>"
			+ "<line x1 = \"-1.2\" y1 = \"1.3\" x2 = \"4.3\" y2 = \"-4.6\" stroke = \"#060302\" stroke-width = \"3.1\" stroke-linecap = \"round\"/>"
			+ "<line x1 = \"-1.2\" y1 = \"1.3\" x2 = \"4.3\" y2 = \"-4.6\" stroke = \"#ff9e56\" stroke-width = \"1.55\" stroke-linecap = \"round\"/>"
			+ "<path d = \"M -3.8,-1.8 L -0.7,-4.7 L 2.8,-1.2 L -0.3,1.7 Z\" fill = \"#ec3010\" stroke = \"#060302\" stroke-width = \"1.45\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
			+ "<line x1 = \"-2.5\" y1 = \"-1.9\" x2 = \"-0.4\" y2 = \"-3.8\" stroke = \"#ffb674\" stroke-width = \"1.1\" stroke-linecap = \"round\"/>"
			+ "</g>";
	}
	if(cat.includes("patron") || cat.includes("event") || cat.includes("reward"))
	{
		// Pixel-faithful remaster of 0x41030C99 (10x10): 4-quadrant sky-blue & cobalt heraldic kite shield with bright cross
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<path d = \"M 0,-5.7 L 4.4,-3.8 L 4.2,1.9 L 0,5.7 L -4.2,1.9 L -4.4,-3.8 Z\" fill = \"#3470d6\" stroke = \"#040812\" stroke-width = \"1.5\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
			+ "<path d = \"M 0,-4.9 L -3.6,-3.2 L -3.4,-0.4 L 0,-0.4 Z\" fill = \"#d2ebff\"/>"
			+ "<path d = \"M 0,-0.4 L -3.4,-0.4 L -3.3,1.6 L 0,4.8 Z\" fill = \"#6cb8ff\"/>"
			+ "<path d = \"M 0,-4.9 L 3.6,-3.2 L 3.4,-0.4 L 0,-0.4 Z\" fill = \"#5ca2f8\"/>"
			+ "<line x1 = \"0\" y1 = \"-4.8\" x2 = \"0\" y2 = \"4.8\" stroke = \"#183a7c\" stroke-width = \"0.9\"/>"
			+ "<line x1 = \"-3.5\" y1 = \"-0.4\" x2 = \"3.5\" y2 = \"-0.4\" stroke = \"#183a7c\" stroke-width = \"0.9\"/>"
			+ "</g>";
	}
	if(cat.includes("shop") || cat.includes("vendor") || cat.includes("hireling") || cat.includes("trader"))
	{
		// Pixel-faithful remaster of 0x41007A79 (10x10): gleaming embossed warm copper-gold coin with subtle inner cross & bronze shadow
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<circle cx = \"0\" cy = \"0\" r = \"5.5\" fill = \"#d68238\" stroke = \"#060302\" stroke-width = \"1.5\" paint-order = \"stroke\"/>"
			+ "<path d = \"M -4.2,2.8 A 4.8,4.8 0 0 0 4.2,-2.8 A 4.3,4.3 0 0 1 -4.2,2.8 Z\" fill = \"#783c10\"/>"
			+ "<circle cx = \"-0.7\" cy = \"-0.7\" r = \"3.8\" fill = \"#f0a85c\"/>"
			+ "<circle cx = \"0.8\" cy = \"-1.3\" r = \"2.1\" fill = \"#ffe6aa\"/>"
			+ "<path d = \"M 0.2,-3.0 L 0.2,2.0 M -2.3,-0.5 L 2.7,-0.5\" stroke = \"#fff4d2\" stroke-width = \"1.1\" stroke-linecap = \"round\" opacity = \"0.88\"/>"
			+ "</g>";
	}
	if(cat.includes("craft") || cat.includes("alter") || cat.includes("altar"))
	{
		// Pixel-faithful remaster of 0x41003407 (10x10): large luminous 4-facet amethyst diamond (Crafting Altar / Eldritch Device)
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<polygon points = \"0,-5.9 5.8,0 0,5.9 -5.8,0\" fill = \"#a434ec\" stroke = \"#06030a\" stroke-width = \"1.5\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
			+ "<polygon points = \"0,-5.2 5.1,0 0,0\" fill = \"#ffffff\"/>"
			+ "<polygon points = \"0,-5.2 0,0 -5.1,0\" fill = \"#e070ff\"/>"
			+ "<polygon points = \"0,0 5.1,0 0,5.2\" fill = \"#5c1298\"/>"
			+ "<polygon points = \"0,0 -5.1,0 0,5.2\" fill = \"#9828e0\"/>"
			+ "</g>";
	}
	if(cat.includes("mail"))
	{
		// Pixel-faithful remaster of 0x41031111 (10x10): full-size bold warm tan-wood slatted crate/mailbox
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<rect x = \"-5.4\" y = \"-5.2\" width = \"10.8\" height = \"10.4\" rx = \"0.3\" fill = \"#c8ae80\" stroke = \"#060402\" stroke-width = \"1.5\" paint-order = \"stroke\"/>"
			+ "<rect x = \"-4.5\" y = \"-4.4\" width = \"9.0\" height = \"1.8\" fill = \"#f2e4c0\"/>"
			+ "<rect x = \"-4.5\" y = \"-1.9\" width = \"9.0\" height = \"1.8\" fill = \"#dfc798\"/>"
			+ "<rect x = \"-4.5\" y = \"0.6\" width = \"9.0\" height = \"1.8\" fill = \"#c8ae80\"/>"
			+ "<rect x = \"-4.5\" y = \"3.0\" width = \"9.0\" height = \"1.6\" fill = \"#a28658\"/>"
			+ "<line x1 = \"-4.5\" y1 = \"-2.2\" x2 = \"4.5\" y2 = \"-2.2\" stroke = \"#4a351c\" stroke-width = \"0.95\"/>"
			+ "<line x1 = \"-4.5\" y1 = \"0.3\" x2 = \"4.5\" y2 = \"0.3\" stroke = \"#4a351c\" stroke-width = \"0.95\"/>"
			+ "<line x1 = \"-4.5\" y1 = \"2.7\" x2 = \"4.5\" y2 = \"2.7\" stroke = \"#4a351c\" stroke-width = \"0.95\"/>"
			+ "<line x1 = \"-4.3\" y1 = \"-4.6\" x2 = \"-4.3\" y2 = \"4.6\" stroke = \"#6e5432\" stroke-width = \"1.0\"/>"
			+ "<line x1 = \"4.3\" y1 = \"-4.6\" x2 = \"4.3\" y2 = \"4.6\" stroke = \"#6e5432\" stroke-width = \"1.0\"/>"
			+ "</g>";
	}
	if(cat.includes("shrine"))
	{
		// Pixel-faithful remaster of 0x4102AF14 (10x10): tall stepped tiered glowing cyan Rest Shrine monolith
		return "<g class = \"hm_POI_Glyph\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
			+ "<path d = \"M -4.7,5.6 L -4.7,3.2 L -3.7,2.7 L -3.7,-1.8 L -2.4,-2.6 L -1.9,-5.6 L 1.9,-5.6 L 2.4,-2.6 L 3.7,-1.8 L 3.7,2.7 L 4.7,3.2 L 4.7,5.6 Z\" fill = \"#1ce2f0\" stroke = \"#04080e\" stroke-width = \"1.5\" stroke-linejoin = \"miter\" paint-order = \"stroke\"/>"
			+ "<path d = \"M -2.4,2.6 L -2.4,-1.6 L -1.2,-4.7 L 1.2,-4.7 L 2.4,-1.6 L 2.4,2.6 Z\" fill = \"#98fcff\"/>"
			+ "<rect x = \"-3.7\" y = \"3.0\" width = \"7.4\" height = \"1.8\" fill = \"#1274b4\"/>"
			+ "<line x1 = \"-2.9\" y1 = \"0.2\" x2 = \"2.9\" y2 = \"0.2\" stroke = \"#1488b4\" stroke-width = \"0.85\"/>"
			+ "</g>";
	}
	// Default Quest / NPC indicator dot
	return "<g class = \"hm_POI_Glyph\" pointer-events = \"none\">"
		+ "<circle cx = \"" + x + "\" cy = \"" + y + "\" r = \"3.2\" fill = \"#fde047\" stroke = \"#000\" stroke-width = \"1.1\"/>"
		+ "</g>";
}

function render_Hub_Quest_Giver_Marker_SVG(cx, cy, role_Kind = "idle")
{
	const x = Number(cx || 0).toFixed(1);
	const y = Number(cy || 0).toFixed(1);
	const hit = "<circle class = \"hm_QG_Hit\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"9.5\" fill = \"transparent\"/>";
	const is_Pickup = role_Kind === "pickup" || role_Kind === "turn_in_pickup" || role_Kind === "npc_warp";
	const is_TurnIn = role_Kind === "turn_in" || role_Kind === "turn_in_pickup";
	const is_Active = is_Pickup || is_TurnIn;

	let ring = "";
	if(is_Active)
	{
		const ring_Col = is_TurnIn ? "#f59e0b" : (role_Kind === "npc_warp" ? "#c084fc" : "#38bdf8");
		const fill_Col = is_TurnIn ? "rgba(245, 158, 11, 0.28)" : (role_Kind === "npc_warp" ? "rgba(192, 132, 252, 0.28)" : "rgba(56, 189, 248, 0.28)");
		ring = "<circle class = \"hm_QG_Active_Ring\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"10.2\" fill = \"" + fill_Col + "\" stroke = \"" + ring_Col + "\" stroke-width = \"1.9\"/>";
	}
	else
	{
		ring = "<circle class = \"hm_QG_Base_Ring\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"7.6\"/>";
	}

	// Crisp DDO-style golden Quest Giver Chalice silhouette (gold cup, glowing rim, stem & foot)
	const chalice = "<g class = \"hm_QG_Chalice\" transform = \"translate(" + x + "," + y + ")\" pointer-events = \"none\">"
		+ "<path d = \"M -4.2,-4.7 L 4.2,-4.7 L 3.4,-0.6 C 2.9,1.2 1.5,2.0 0.8,2.2 L 0.8,3.8 L 3.0,4.7 L -3.0,4.7 L -0.8,3.8 L -0.8,2.2 C -1.5,2.0 -2.9,1.2 -3.4,-0.6 Z\" fill = \"#fbbf24\" stroke = \"#090602\" stroke-width = \"1.35\" stroke-linejoin = \"round\" paint-order = \"stroke\"/>"
		+ "<path d = \"M -3.1,-3.8 L 2.8,-3.8 L 2.2,-0.8 C 1.8,0.5 0.7,1.2 -0.2,1.2 C -1.3,1.2 -2.4,0.3 -2.7,-1.0 Z\" fill = \"#fef08a\"/>"
		+ "<ellipse cx = \"0\" cy = \"-4.5\" rx = \"3.8\" ry = \"1.0\" fill = \"#fffbeb\" stroke = \"#92400e\" stroke-width = \"0.65\"/>"
		+ "</g>";

	let badge = "";
	if(is_Active)
	{
		const bx = (Number(cx || 0) + 7.2).toFixed(1);
		const by = (Number(cy || 0) - 7.2).toFixed(1);
		const bg_Col = is_TurnIn ? "#d97706" : (role_Kind === "npc_warp" ? "#9333ea" : "#0284c7");
		const sym = is_TurnIn ? "↩" : (role_Kind === "npc_warp" ? "⚡" : "!");
		badge = "<circle cx = \"" + bx + "\" cy = \"" + by + "\" r = \"5.2\" fill = \"" + bg_Col + "\" stroke = \"#020617\" stroke-width = \"1.1\" pointer-events = \"none\"/>"
			+ "<text x = \"" + bx + "\" y = \"" + (Number(cy || 0) - 4.4).toFixed(1) + "\" text-anchor = \"middle\" font-size = \"7.6\" font-weight = \"900\" fill = \"#ffffff\" pointer-events = \"none\">" + sym + "</text>";
	}
	return hit + ring + chalice + badge;
}

function render_Map_Outer_Shadow_Border_SVG(w, h, id_Pfx = "hm_void", is_Light_Atlas = false)
{
	const W = Math.max(100, Number(w || 810));
	const H = Math.max(100, Number(h || 695));
	const void_Col = is_Light_Atlas ? "#1c1610" : "#03050a";
	const edge_Op = is_Light_Atlas ? "0.62" : "0.96";
	const mid_Op = is_Light_Atlas ? "0.24" : "0.48";
	const pad = Math.max(W, H) * 1.15;
	const feath = is_Light_Atlas ? Math.min(24, Math.round(Math.min(W, H) * 0.032)) : Math.min(42, Math.max(20, Math.round(Math.min(W, H) * 0.052)));

	const defs = "<linearGradient id = \"" + id_Pfx + "_T\" x1 = \"0\" y1 = \"0\" x2 = \"0\" y2 = \"1\">"
		+ "<stop offset = \"0%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + edge_Op + "\"/>"
		+ "<stop offset = \"42%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + mid_Op + "\"/>"
		+ "<stop offset = \"100%\" stop-color = \"" + void_Col + "\" stop-opacity = \"0\"/>"
		+ "</linearGradient>"
		+ "<linearGradient id = \"" + id_Pfx + "_B\" x1 = \"0\" y1 = \"1\" x2 = \"0\" y2 = \"0\">"
		+ "<stop offset = \"0%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + edge_Op + "\"/>"
		+ "<stop offset = \"42%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + mid_Op + "\"/>"
		+ "<stop offset = \"100%\" stop-color = \"" + void_Col + "\" stop-opacity = \"0\"/>"
		+ "</linearGradient>"
		+ "<linearGradient id = \"" + id_Pfx + "_L\" x1 = \"0\" y1 = \"0\" x2 = \"1\" y2 = \"0\">"
		+ "<stop offset = \"0%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + edge_Op + "\"/>"
		+ "<stop offset = \"42%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + mid_Op + "\"/>"
		+ "<stop offset = \"100%\" stop-color = \"" + void_Col + "\" stop-opacity = \"0\"/>"
		+ "</linearGradient>"
		+ "<linearGradient id = \"" + id_Pfx + "_R\" x1 = \"1\" y1 = \"0\" x2 = \"0\" y2 = \"0\">"
		+ "<stop offset = \"0%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + edge_Op + "\"/>"
		+ "<stop offset = \"42%\" stop-color = \"" + void_Col + "\" stop-opacity = \"" + mid_Op + "\"/>"
		+ "<stop offset = \"100%\" stop-color = \"" + void_Col + "\" stop-opacity = \"0\"/>"
		+ "</linearGradient>";

	const under = "<g class = \"hm_Outer_Void_Backdrop\" pointer-events = \"none\">"
		+ "<rect x = \"" + (-pad).toFixed(0) + "\" y = \"" + (-pad).toFixed(0) + "\" width = \"" + (W + pad * 2).toFixed(0) + "\" height = \"" + (H + pad * 2).toFixed(0) + "\" fill = \"" + void_Col + "\"/>"
		+ "</g>";

	// 4 outer solid void slabs + 4 feathered inner shadow vignettes matching DDO's dark map-edge shroud
	const over = "<g class = \"hm_Outer_Void_Shadow\" pointer-events = \"none\">"
		+ "<rect x = \"" + (-pad).toFixed(0) + "\" y = \"" + (-pad).toFixed(0) + "\" width = \"" + (W + pad * 2).toFixed(0) + "\" height = \"" + (pad + 1).toFixed(0) + "\" fill = \"" + void_Col + "\"/>"
		+ "<rect x = \"" + (-pad).toFixed(0) + "\" y = \"" + (H - 1).toFixed(0) + "\" width = \"" + (W + pad * 2).toFixed(0) + "\" height = \"" + (pad + 1).toFixed(0) + "\" fill = \"" + void_Col + "\"/>"
		+ "<rect x = \"" + (-pad).toFixed(0) + "\" y = \"-1\" width = \"" + (pad + 1).toFixed(0) + "\" height = \"" + (H + 2).toFixed(0) + "\" fill = \"" + void_Col + "\"/>"
		+ "<rect x = \"" + (W - 1).toFixed(0) + "\" y = \"-1\" width = \"" + (pad + 1).toFixed(0) + "\" height = \"" + (H + 2).toFixed(0) + "\" fill = \"" + void_Col + "\"/>"
		+ "<rect x = \"0\" y = \"0\" width = \"" + W + "\" height = \"" + feath + "\" fill = \"url(#" + id_Pfx + "_T)\"/>"
		+ "<rect x = \"0\" y = \"" + (H - feath) + "\" width = \"" + W + "\" height = \"" + feath + "\" fill = \"url(#" + id_Pfx + "_B)\"/>"
		+ "<rect x = \"0\" y = \"0\" width = \"" + feath + "\" height = \"" + H + "\" fill = \"url(#" + id_Pfx + "_L)\"/>"
		+ "<rect x = \"" + (W - feath) + "\" y = \"0\" width = \"" + feath + "\" height = \"" + H + "\" fill = \"url(#" + id_Pfx + "_R)\"/>"
		+ "<rect x = \"0.5\" y = \"0.5\" width = \"" + (W - 1) + "\" height = \"" + (H - 1) + "\" fill = \"none\" stroke = \"" + (is_Light_Atlas ? "rgba(180,145,90,0.45)" : "rgba(15,23,42,0.75)") + "\" stroke-width = \"1.5\"/>"
		+ "</g>";

	return { defs: defs, under: under, over: over };
}

function get_Available_Mid_Hub_Teleport_Options(hub_Name, access_Cfg, time_Rules, travel_Map)
{
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub || !Array.isArray(hub.portals)) { return []; }
	const cfg = Object.assign({}, typeof DDO_TRAVEL_ACCESS_DEFAULTS !== "undefined" ? DDO_TRAVEL_ACCESS_DEFAULTS : {}, access_Cfg || {});
	const rules = Object.assign({}, typeof DDO_PROXIMITY_TIME_DEFAULTS !== "undefined" ? DDO_PROXIMITY_TIME_DEFAULTS : { min_Per_Load: 0.15, teleport_Overhead_Sec: 6, hall_Of_Heroes_Overhead_Sec: 25 }, time_Rules || {});
	const min_Load = Math.max(0.01, Number(rules.min_Per_Load !== undefined ? rules.min_Per_Load : 0.15));
	const tp_Over_Min = Math.max(0, Number(rules.teleport_Overhead_Sec !== undefined ? rules.teleport_Overhead_Sec : 6)) / 60.0;
	const hoh_Over_Min = Math.max(0, Number(rules.hall_Of_Heroes_Overhead_Sec !== undefined ? rules.hall_Of_Heroes_Overhead_Sec : 25)) / 60.0;
	const std_TP_Def = min_Load + tp_Over_Min;
	// Standard Teleport spell / D12 / Mask / Belt / Dragonmark share DDO's fixed 3% sky-mishap probability (client_gamelogic.dat)
	// Exact geometric expected-value multiplier: 1 + p/(1-p) (Greater Teleport & Expansion teleports = 0%)
	const tp_Mishap_Mult = (typeof get_Teleport_Mishap_Multiplier === "function") ? get_Teleport_Mishap_Multiplier() : (1.0 + (0.03 / 0.97));
	const std_TP_Mishap_Def = Number((std_TP_Def * tp_Mishap_Mult).toFixed(4));
	const hoh_TP_Def = min_Load + hoh_Over_Min;
	const get_Cost = (m_Key, def_Min) => (typeof get_Effective_Method_Cost === "function" ? get_Effective_Method_Cost(m_Key, def_Min, travel_Map) : def_Min);

	// Determine cheapest enabled & unlocked teleport method into this specific hub
	let best_Method = null;
	const consider = (lbl, mins) =>
	{
		if(!best_Method || mins < best_Method.minutes) { best_Method = { label: lbl, minutes: Math.max(0.02, Number(mins)) }; }
	};
	if(hub_Name === "Marketplace" && cfg.marketplace_D12) { consider("Marketplace D12", get_Cost("marketplace_D12", std_TP_Mishap_Def)); }
	if(hub_Name === "Eveningstar" && cfg.key_Eveningstar) { consider("Key to Eveningstar", get_Cost("key_Eveningstar", std_TP_Def)); }
	if(hub_Name === "Hall of Heroes" && cfg.hall_Of_Heroes_Passport) { consider("Hall of Heroes Passport", get_Cost("hall_Of_Heroes_Passport", hoh_TP_Def)); }
	if(hub_Name === "Sharn" && cfg.sharn_Boarding_Pass) { consider("Sharn Boarding Pass", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "Barovia" && cfg.bottle_Of_Mist) { consider("Bottle of Mist", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "The Feywild" && cfg.feywild_Tuning_Fork) { consider("Feywild Tuning Fork", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "Saltmarsh" && cfg.saltmarsh_Teleport) { consider("Saltmarsh Teleport", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "Isle of Dread" && cfg.isle_Of_Dread_Teleport) { consider("Isle of Dread Teleport", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "Morgrave University" && cfg.morgrave_Teleport) { consider("Morgrave Teleport", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "Myth Drannor" && cfg.myth_Drannor_Teleport) { consider("Myth Drannor Teleport", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "Lamordia" && cfg.lamordia_Teleport) { consider("Lamordia Teleport", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(hub_Name === "The Darklake" && cfg.darklake_Teleport) { consider("Darklake Teleport", get_Cost("expansion_Teleport", std_TP_Def)); }
	if(typeof DDO_TELEPORT_SPELL_DESTINATIONS !== "undefined" && DDO_TELEPORT_SPELL_DESTINATIONS.includes(hub_Name))
	{
		if(cfg.teleport_Spell) { consider("Teleport", get_Cost("teleport_Spell", std_TP_Mishap_Def)); }
		if(cfg.belt_Braided_Beards) { consider("Belt of Braided Beards", get_Cost("belt_Braided_Beards", std_TP_Mishap_Def)); }
		if(cfg.royal_Guard_Mask) { consider("Royal Guard Mask", get_Cost("royal_Guard_Mask", std_TP_Mishap_Def)); }
		if(cfg.dragonmark_Passage) { consider("Dragonmark Teleport", get_Cost("dragonmark_Passage", std_TP_Mishap_Def)); }
	}
	if(typeof DDO_GREATER_TELEPORT_DESTINATIONS !== "undefined" && DDO_GREATER_TELEPORT_DESTINATIONS.includes(hub_Name) && cfg.greater_Teleport)
	{
		consider("Greater Teleport", get_Cost("greater_Teleport", std_TP_Def));
	}
	if(!best_Method) { return []; }

	// Collect all Teleport landing portals in this hub (__Teleport__ and optional __Teleport_Alt__)
	// Also store recall_Exit_Sec (Recall cast + 1 load screen) so Quest A -> Quest B properly cancels the shared dungeon-exit loading screen!
	const recall_Sec = Math.max(0, Number(rules.recall_Overhead_Sec !== undefined ? rules.recall_Overhead_Sec : 6));
	const load_Sec = Number((min_Load * 60).toFixed(1));
	const recall_Exit_Sec = Number((recall_Sec + load_Sec).toFixed(1));
	const tp_Portals = hub.portals.filter(p => p.key === "__Teleport__" || p.key === "__Teleport_Alt__" || p.kind === "teleport");
	const out = [];
	for(let i = 0; i < tp_Portals.length; i++)
	{
		const p = tp_Portals[i];
		const dp = get_Hub_Display_UV(p);
		const full_TP_Sec = Number((best_Method.minutes * 60).toFixed(1));
		out.push({
			portal_Key: p.key,
			label: p.label,
			method_Label: best_Method.label,
			u: p.u,
			v: p.v,
			z: p.z,
			disp_U: dp.u,
			disp_V: dp.v,
			cost_Sec: full_TP_Sec,
			load_Sec: load_Sec,
			recall_Sec: recall_Sec,
			recall_Exit_Sec: recall_Exit_Sec,
			in_Quest_Delta_Sec: Number((full_TP_Sec - recall_Exit_Sec).toFixed(1)) // TP vs Recall cast difference (shared loading screen cancels!)
		});
	}
	return out;
}

function get_Hub_Tavern_Mount_Suppression_Meters(hub_Name, pt_A)
{
	// Areas around indoor and outdoor taverns suppress mounting until you clear the ~16m tavern aura
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub || !pt_A || !Array.isArray(hub.pois) || hub.pois.length === 0) { return 0; }
	const TAVERN_AURA_M = 16.0;
	const mA = convert_Hub_UV_To_Meters(hub, pt_A.u, pt_A.v);
	let max_Exit_M = 0;
	for(let i = 0; i < hub.pois.length; i++)
	{
		const poi = hub.pois[i];
		if(!poi || !/tavern/i.test(String(poi.category || ""))) { continue; }
		const mP = convert_Hub_UV_To_Meters(hub, poi.u, poi.v);
		const d = Math.hypot(mP.x - mA.x, mP.y - mA.y);
		if(d < TAVERN_AURA_M)
		{
			max_Exit_M = Math.max(max_Exit_M, TAVERN_AURA_M - d);
		}
	}
	return Number(max_Exit_M.toFixed(1));
}

function compute_Hub_Best_Ground_Leg(hub_Name, pt_A, pt_B, mob_Cfg)
{
	// Evaluate both legal ground movement modes in 3D:
	// - On-Foot: allows flat-ledge mantling/grabbing, Tumble, Sprints & Leaps (with 3s global leap CD + independent Spring Attack)
	// - Mounted (outdoor mountable hubs only): moving ~3s cast (delayed if starting inside a Tavern suppression aura), disables ledge-grabbing, Tumble & Leaps!
	const foot_Route = compute_Hub_Obstacle_Route(hub_Name, pt_A, pt_B, mob_Cfg, false);
	const foot_Sim = (typeof simulate_Distance_Transit_Seconds === "function")
		? simulate_Distance_Transit_Seconds(foot_Route.meters, hub_Name, mob_Cfg, { force_Mode: "foot", raw_Path_Exact: true })
		: { seconds: Number((foot_Route.meters / 9.0).toFixed(1)), mode: "foot" };
	let best_Route = foot_Route;
	let best_Sim = foot_Sim;

	const cfg = Object.assign({}, typeof DDO_MOBILITY_DEFAULTS !== "undefined" ? DDO_MOBILITY_DEFAULTS : {}, mob_Cfg || {});
	const can_Mount_Hub = Number(cfg.mount_Speed_Pct || 0) > 0 && !(typeof DDO_INDOOR_NO_MOUNT_NODES !== "undefined" && DDO_INDOOR_NO_MOUNT_NODES.has(hub_Name));
	if(can_Mount_Hub && typeof simulate_Distance_Transit_Seconds === "function")
	{
		const tavern_Delay_M = get_Hub_Tavern_Mount_Suppression_Meters(hub_Name, pt_A);
		const mount_Route = compute_Hub_Obstacle_Route(hub_Name, pt_A, pt_B, mob_Cfg, true);
		const mount_Sim = simulate_Distance_Transit_Seconds(mount_Route.meters, hub_Name, mob_Cfg, { force_Mode: "mount", raw_Path_Exact: true, tavern_Delay_M: tavern_Delay_M });
		if(Number.isFinite(mount_Sim.seconds) && mount_Sim.seconds < Number(foot_Sim.seconds || Infinity))
		{
			best_Route = mount_Route;
			best_Sim = mount_Sim;
		}
	}
	return { route: best_Route, sim: best_Sim };
}

function compute_Hub_Optimal_Leg(hub_Name, pt_A, pt_B, mob_Cfg, mid_TP_Options = [], from_Inside_Quest = true)
{
	const ground = compute_Hub_Best_Ground_Leg(hub_Name, pt_A, pt_B, mob_Cfg);
	const walk_Route = ground.route;
	const walk_Sim = ground.sim;
	const walk_Sec = Number(walk_Sim.seconds || 0);

	// When leaving a quest (from_Inside_Quest = true), BOTH Recall->Walk and Direct-TP-from-Inside-Quest pay 1 loading screen:
	//   Recall Path : Recall_Sec + Load_Sec + Walk(Exit_A -> B)
	//   Direct TP   : TP_Cast_Sec + Load_Sec + Walk(TP_Spawn -> B)
	//   Net TP cost relative to Recall baseline = (TP_Full_Sec - Recall_Exit_Sec) + Walk(TP_Spawn -> B)
	// When starting from a public hub portal (from_Inside_Quest = false), walking pays 0 load screens while TP pays full TP_Full_Sec!
	const MIN_TP_SAVINGS_SEC = 1.5;
	let best_TP = null;
	let closest_TP_Miss = null;
	if(Array.isArray(mid_TP_Options) && mid_TP_Options.length > 0)
	{
		const disp_A = get_Hub_Display_UV(pt_A);
		for(let i = 0; i < mid_TP_Options.length; i++)
		{
			const tp = mid_TP_Options[i];
			const dist_From_TP = compute_Hub_Obstacle_Route(hub_Name, pt_A, tp, mob_Cfg, false).meters;
			if(dist_From_TP < 18) { continue; }
			const post_Ground = compute_Hub_Best_Ground_Leg(hub_Name, tp, pt_B, mob_Cfg);
			const post_Route = post_Ground.route;
			const post_Sim = post_Ground.sim;
			const post_Sec = Number(post_Sim.seconds || 0);
			const exit_Delta_Sec = from_Inside_Quest
				? Number(tp.in_Quest_Delta_Sec !== undefined ? tp.in_Quest_Delta_Sec : 0)
				: Number(tp.cost_Sec || 0);
			const effective_TP_Sec = Number(Math.max(0.1, exit_Delta_Sec + post_Sec).toFixed(1));
			const diff_Sec = Number((walk_Sec - effective_TP_Sec).toFixed(1));
			if(diff_Sec >= MIN_TP_SAVINGS_SEC && (!best_TP || effective_TP_Sec < best_TP.seconds))
			{
				best_TP = {
					used_TP: true,
					from_Inside_Quest: Boolean(from_Inside_Quest),
					seconds: effective_TP_Sec,
					walk_Sec: walk_Sec,
					post_Walk_Sec: post_Sec,
					exit_Delta_Sec: exit_Delta_Sec,
					saved_Sec: diff_Sec,
					meters: post_Route.meters,
					points: post_Route.points,
					has_Drop: Boolean(post_Route.has_Drop),
					has_Jump: Boolean(post_Route.has_Jump),
					tp_From: disp_A,
					tp_Landing: tp,
					mode: post_Sim.mode
				};
			}
			else if(!closest_TP_Miss || diff_Sec > closest_TP_Miss.diff_Sec)
			{
				closest_TP_Miss = { diff_Sec: diff_Sec, walk_Sec: walk_Sec, tp_Sec: effective_TP_Sec, method: tp.method_Label, from_Inside_Quest: Boolean(from_Inside_Quest) };
			}
		}
	}
	if(best_TP) { return best_TP; }
	return {
		used_TP: false,
		from_Inside_Quest: Boolean(from_Inside_Quest),
		seconds: walk_Sec,
		walk_Sec: walk_Sec,
		saved_Sec: 0,
		meters: walk_Route.meters,
		points: walk_Route.points,
		has_Drop: Boolean(walk_Route.has_Drop),
		has_Jump: Boolean(walk_Route.has_Jump),
		mode: walk_Sim.mode,
		closest_TP_Miss: closest_TP_Miss
	};
}

/* ---------- Zoomed-Out World Atlas 4.0 (All 114 Verified Non-Trivial Hubs, BFS Distance Sizing & Public/Wilderness/Quest Color Coding) ---------- */
const DDO_WORLD_ATLAS_VIEWBOX = { width: 1920, height: 1060 };

// Optional high-res in-game landmark PNG overrides (Images/AtlasLandmarks/<node_or_icon>.png)
const DDO_WORLD_ATLAS_LANDMARK_SPRITES = {};

const DDO_WORLD_ATLAS_REGIONS = [
	{ id: "eberron", label: "EBERRON",          x: 14,   y: 14,  w: 1326, h: 786, cls: "hm_Reg_Eberron" },
	{ id: "oerth",   label: "OERTH",            x: 14,   y: 814, w: 846,  h: 232, cls: "hm_Reg_Oerth" },
	{ id: "feywild", label: "THE FEYWILD",      x: 874,  y: 814, w: 466,  h: 232, cls: "hm_Reg_Feywild" },
	{ id: "dread",   label: "DOMAINS OF DREAD", x: 1354, y: 14,  w: 552,  h: 266, cls: "hm_Reg_Dread" },
	{ id: "realms",  label: "FORGOTTEN REALMS", x: 1354, y: 294, w: 552,  h: 752, cls: "hm_Reg_Realms" }
];

// Positioned using real in-game compass feel (Marketplace North = UP) & built outward from actual primary connections.
// Every node specifies:
//   - node_Type: "public" (town/ward/camp/tavern) | "wilderness" (explorer/slayer zone) | "quest" (quest-to-quest sub-hub) | "airship"
//   - plane: continent/plane tag ("xendrik" | "khorvaire" | "shavarath" | "oerth" | "feywild" | "dread" | "faerun" | "abyss" | "demiplane")
//            Crossing a continent/plane boundary grants a +1 size boost (capped at Marketplace max size).
const DDO_WORLD_ATLAS_NODES = [
	// --- EBERRON: Khorvaire (NW continent — +1 size boost on crossing from Xen'drik) ---
	{ id: "Sharn",                       label: "Sharn (Clifftop)",              short: "Sharn",          x: 134,  y: 112, region: "eberron", plane: "khorvaire", node_Type: "public",     icon: "sharn",   major: true  },
	{ id: "Morgrave Lower Quad",         label: "Morgrave Univ. — Lower Quad",   short: "Morgrave LQ",    x: 224,  y: 94,  region: "eberron", plane: "khorvaire", node_Type: "public",     icon: "spire",   major: false },
	{ id: "Morgrave University",         label: "Morgrave Univ. — Upper Commons",short: "Morgrave UC",    x: 306,  y: 66,  region: "eberron", plane: "khorvaire", node_Type: "public",     icon: "spire",   major: true  },
	{ id: "Alcorin's Forge",             label: "Alcorin's Forge (Staging)",     short: "Alcorin's",      x: 56,   y: 196, region: "eberron", plane: "khorvaire", node_Type: "public",     icon: "cog",     major: false },
	{ id: "The Cogs",                    label: "The Cogs",                      short: "The Cogs",       x: 142,  y: 196, region: "eberron", plane: "khorvaire", node_Type: "wilderness", icon: "cog",     major: true  },
	{ id: "Sharn Cliffside Docks",       label: "Sharn Cliffside Docks",         short: "Cliffside",      x: 248,  y: 176, region: "eberron", plane: "khorvaire", node_Type: "public",     icon: "ship",    major: false },

	// --- EBERRON: Xen'drik West (Phiarlan spokes, Marketplace expeditions, Vale/Meridia, Restless Isles & Reaver's Refuge) ---
	{ id: "Orchard of the Macabre",      label: "Orchard of the Macabre",        short: "Orchard",        x: 394,  y: 60,  region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "crypt",   major: true  },
	{ id: "The Necropolis",              label: "The Necropolis",                short: "Necropolis",     x: 498,  y: 60,  region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "crypt",   major: true  },
	{ id: "Outer Splinterskull",         label: "Outer Splinterskull (→ Inner)", short: "Splinterskull",  x: 356,  y: 146, region: "eberron", plane: "xendrik",   node_Type: "quest",      icon: "quest",   major: false },
	{ id: "Tangleroot Gorge",            label: "Tangleroot Gorge",              short: "Tangleroot",     x: 444,  y: 150, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "tree",    major: false },
	{ id: "The Southern Ruins",          label: "Threnal South Ruins (→ Gate)",  short: "South Ruins",    x: 288,  y: 280, region: "eberron", plane: "xendrik",   node_Type: "quest",      icon: "quest",   major: false },
	{ id: "Ruins of Threnal",            label: "Ruins of Threnal",              short: "Threnal",        x: 388,  y: 266, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "crag",    major: false },
	{ id: "Sands of Menechtarun",        label: "Sands of Menechtarun",          short: "Sands",          x: 162,  y: 318, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "pyramid", major: true  },
	{ id: "Zawabi's Refuge",             label: "Zawabi's Refuge",               short: "Zawabi's",       x: 274,  y: 344, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "tent",    major: false },
	{ id: "Searing Heights",             label: "Searing Heights",               short: "Searing Hts",    x: 406,  y: 346, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "volcano", major: false },
	{ id: "Ruins of Gianthold",          label: "Ruins of Gianthold (Wild.)",    short: "Gianthold W.",   x: 64,   y: 392, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "crag",    major: false },
	{ id: "Gianthold",                   label: "Gianthold (Public Camp)",       short: "Gianthold",      x: 166,  y: 404, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "tent",    major: true  },
	{ id: "Vale of Twilight",            label: "Vale of Twilight",              short: "Vale",           x: 368,  y: 440, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "tree",    major: false },
	{ id: "Meridia",                     label: "Meridia",                       short: "Meridia",        x: 266,  y: 428, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "portal",  major: true  },
	{ id: "Restless Isles",              label: "The Foothold (Restless Public)",short: "The Foothold",   x: 176,  y: 512, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "ship",    major: false },
	{ id: "Restless Isles (Wilderness)", label: "The Restless Isles (Wild.)",    short: "Restless W.",    x: 72,   y: 486, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "tree",    major: false },
	{ id: "Volcano's Mouth",             label: "Volcano's Mouth (Raid Staging)",short: "Volcano's M.",   x: 64,   y: 564, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "volcano", major: false },
	{ id: "The Twilight Forge",          label: "The Twilight Forge (→ Titan)",  short: "Twilight Fg.",   x: 158,  y: 588, region: "eberron", plane: "xendrik",   node_Type: "quest",      icon: "quest",   major: false },
	{ id: "Siber Atoll",                 label: "Siber Atoll (Reaver's Dock)",   short: "Siber Atoll",    x: 242,  y: 626, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "ship",    major: false },
	{ id: "Reaver's Refuge",             label: "Reaver's Refuge",               short: "Reaver's",       x: 168,  y: 686, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "crag",    major: true  },
	{ id: "Aussircaex's Valley",         label: "Aussircaex's Valley",           short: "Aussircaex",     x: 64,   y: 648, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "crag",    major: false },
	{ id: "Eerie Forest",                label: "Eerie Forest",                  short: "Eerie For.",     x: 58,   y: 726, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "tree",    major: false },
	{ id: "Mount Reysalon",              label: "Mount Reysalon",                short: "Mt Reysalon",    x: 142,  y: 756, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "volcano", major: false },
	{ id: "Soami Gardens",               label: "Soami Gardens",                 short: "Soami Gdns",     x: 232,  y: 754, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "tree",    major: false },

	// --- EBERRON: Xen'drik North & East Rims + Stormreach Core (Marketplace Source = 0, North = UP) ---
	{ id: "Sorrowdusk Temple",           label: "Sorrowdusk Temple (→ Fane)",    short: "Sorrow Tpl.",    x: 638,  y: 52,  region: "eberron", plane: "xendrik",   node_Type: "quest",      icon: "quest",   major: false },
	{ id: "Sorrowdusk Isle",             label: "Sorrowdusk Isle",               short: "Sorrowdusk",     x: 736,  y: 56,  region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "crag",    major: false },
	{ id: "Delera's Graveyard",          label: "Delera's Graveyard",            short: "Delera's",       x: 888,  y: 54,  region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "crypt",   major: false },
	{ id: "The Path to Madness",         label: "The Path to Madness (→ Xorian)",short: "Path Madness",   x: 988,  y: 62,  region: "eberron", plane: "xendrik",   node_Type: "quest",      icon: "quest",   major: false },
	{ id: "The Portable Hole",           label: "The Portable Hole (TP Only)",   short: "Portable Hole",  x: 1142, y: 56,  region: "eberron", plane: "demiplane", node_Type: "public",     icon: "portal",  major: false },
	{ id: "__Guild_Airship__",           label: "Guild Airship",                 short: "Airship",        x: 1264, y: 64,  region: "eberron", plane: "xendrik",   node_Type: "airship",    icon: "airship", major: true  },

	{ id: "House Deneith",               label: "House Deneith",                 short: "Deneith",        x: 736,  y: 176, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "shield",  major: true  },
	{ id: "House Jorasco",               label: "House Jorasco",                 short: "Jorasco",        x: 888,  y: 176, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "chalice", major: true  },
	{ id: "House Phiarlan",              label: "House Phiarlan",                short: "Phiarlan",       x: 566,  y: 204, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "mask",    major: true  },
	{ id: "House Kundarak",              label: "House Kundarak",                short: "Kundarak",       x: 1006, y: 232, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "vault",   major: true  },
	{ id: "The Vault of Night",          label: "The Vault of Night (→ Plane)",  short: "Vault/Night",    x: 1134, y: 146, region: "eberron", plane: "xendrik",   node_Type: "quest",      icon: "quest",   major: false },
	{ id: "Black Anvil Forest",          label: "Black Anvil Forest",            short: "Black Anvil",    x: 1242, y: 154, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "crag",    major: false },
	{ id: "The Red Fens",                label: "The Red Fens",                  short: "Red Fens",       x: 1254, y: 224, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "tree",    major: false },
	{ id: "Ataraxia's Haven",            label: "Ataraxia's Haven",              short: "Ataraxia",       x: 1178, y: 294, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "ship",    major: false },
	{ id: "Resort Spa",                  label: "Ataraxia Resort Spa",           short: "Resort Spa",     x: 1284, y: 296, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "tent",    major: false },

	{ id: "Hall of Heroes",              label: "Hall of Heroes (Eberron)",      short: "HoH (Eb)",       x: 604,  y: 304, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "portal",  major: true  },
	{ id: "Marketplace",                 label: "The Marketplace",               short: "Marketplace",    x: 738,  y: 306, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "tent",    major: true  },
	{ id: "The Catacombs",               label: "The Catacombs",                 short: "Catacombs",      x: 866,  y: 274, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "crypt",   major: false },
	{ id: "House Cannith",               label: "House Cannith",                 short: "Cannith",        x: 1012, y: 344, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "cog",     major: true  },
	{ id: "Cannith Manufactury",         label: "House Cannith Manufactury",     short: "Manufactury",    x: 1180, y: 378, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "cog",     major: false },
	{ id: "Artificer Workshops",         label: "Artificer Workshops (→ MA)",    short: "Artificer W.",   x: 1286, y: 368, region: "eberron", plane: "xendrik",   node_Type: "quest",      icon: "quest",   major: false },
	{ id: "Research Facility",           label: "Research Facility (→ LoB)",     short: "Research Fac.",  x: 1286, y: 434, region: "eberron", plane: "xendrik",   node_Type: "quest",      icon: "quest",   major: false },

	{ id: "The Subterrane",              label: "The Subterrane — Central",      short: "Subterrane C.",  x: 868,  y: 364, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "cavern",  major: false },
	{ id: "The Subterrane - East",       label: "The Subterrane — East",         short: "Subterrane E.",  x: 954,  y: 412, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "cavern",  major: false },
	{ id: "Steam Tunnels",               label: "Steam Tunnels",                 short: "Steam Tun.",     x: 856,  y: 444, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "cog",     major: false },
	{ id: "STK: Blockade",               label: "STK: Blockade (→ Shaagh)",      short: "Blockade",       x: 942,  y: 480, region: "eberron", plane: "xendrik",   node_Type: "quest",      icon: "quest",   major: false },
	{ id: "Caverns of Shaagh",           label: "Caverns of Shaagh (→ Halls)",   short: "Shaagh",         x: 1034, y: 496, region: "eberron", plane: "xendrik",   node_Type: "quest",      icon: "quest",   major: false },

	{ id: "Lordsmarch Plaza",            label: "Lordsmarch Plaza",              short: "Lordsmarch",     x: 606,  y: 400, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "arch",    major: true  },
	{ id: "The Twelve",                  label: "The Twelve",                    short: "The Twelve",     x: 512,  y: 436, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "obelisk", major: true  },
	{ id: "Tower of the Twelve",         label: "Tower of the Twelve",           short: "Twelve Twr",     x: 488,  y: 526, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "obelisk", major: false },
	{ id: "Harbor",                      label: "The Harbor",                    short: "Harbor",         x: 738,  y: 498, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "beacon",  major: true  },
	{ id: "Waterworks",                  label: "Waterworks",                    short: "Waterworks",     x: 632,  y: 498, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "cavern",  major: false },
	{ id: "Clan Gnashtooth",             label: "Clan Gnashtooth (→ Arlos)",     short: "Gnashtooth",     x: 554,  y: 556, region: "eberron", plane: "xendrik",   node_Type: "quest",      icon: "quest",   major: false },
	{ id: "Clan Tunnelworm",             label: "Clan Tunnelworm (→ Venn)",      short: "Tunnelworm",     x: 634,  y: 572, region: "eberron", plane: "xendrik",   node_Type: "quest",      icon: "quest",   major: false },
	{ id: "Inspired Quarter",            label: "Inspired Quarter",              short: "Inspired Q.",    x: 1054, y: 552, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "spire",   major: false },
	{ id: "Isle of Forgotten Dreams",    label: "Isle of Forgotten Dreams",      short: "Forg. Dreams",   x: 1172, y: 536, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "spire",   major: false },
	{ id: "Spinner's Prison",            label: "Spinner's Prison",              short: "Spinner's",      x: 1254, y: 598, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "portal",  major: false },

	// --- EBERRON: Shavarath Planar Enclave (+1 size boost on plane crossing), Gatekeeper's Grove & Southern Harbor Coast ---
	{ id: "Shavarath (Amrath)",          label: "Shavarath (Amrath)",            short: "Amrath",         x: 356,  y: 676, region: "eberron", plane: "shavarath", node_Type: "public",     icon: "shavarath", major: true },
	{ id: "Devil Battlefield",           label: "Devil Battlefield",             short: "Battlefield",    x: 458,  y: 684, region: "eberron", plane: "shavarath", node_Type: "wilderness", icon: "shavarath", major: false },
	{ id: "Tower Cave",                  label: "Tower Cave (ToD Staging)",      short: "Tower Cave",     x: 444,  y: 754, region: "eberron", plane: "shavarath", node_Type: "public",     icon: "cavern",  major: false },

	{ id: "Cerulean Hills",              label: "Cerulean Hills",                short: "Cerulean",       x: 592,  y: 644, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "tree",    major: false },
	{ id: "Gatekeeper's Grove",          label: "Gatekeeper's Grove",            short: "Gatekeeper",     x: 626,  y: 730, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "grove",   major: true  },
	{ id: "Barrel's Bottom",             label: "Barrel's Bottom (3BC Docks)",   short: "Barrel's Btm",   x: 762,  y: 652, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "ship",    major: true  },
	{ id: "Three-Barrel Cove",           label: "Three-Barrel Cove (Wild.)",     short: "3BC (Wild.)",    x: 762,  y: 744, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "ship",    major: true  },
	{ id: "Smuggler's Rest",             label: "Smuggler's Rest (Crystal Cove)",short: "Smuggler's",     x: 866,  y: 624, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "ship",    major: false },
	{ id: "Korthos",                     label: "Korthos Village",               short: "Korthos",        x: 954,  y: 648, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "beacon",  major: true  },
	{ id: "Korthos Island",              label: "Korthos Island",                short: "Korthos Isl.",   x: 906,  y: 742, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "tree",    major: false },
	{ id: "Isle of Dread",               label: "Village of Tanaroa (IoD Hub)",  short: "Tanaroa",        x: 1064, y: 656, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "volcano", major: true  },
	{ id: "Isle of Dread (Wilderness)",  label: "Isle of Dread (Wilderness)",    short: "Isle Dread W.",  x: 1064, y: 748, region: "eberron", plane: "xendrik",   node_Type: "wilderness", icon: "volcano", major: false },
	{ id: "Hut from Beyond",             label: "Hut from Beyond",               short: "Fey Hut",        x: 1190, y: 692, region: "eberron", plane: "xendrik",   node_Type: "public",     icon: "fey",     major: false },

	// --- OERTH (SW — 1 step from upgraded Source Gatekeeper's Grove) ---
	{ id: "Keep on the Borderlands",     label: "Keep on the Borderlands",       short: "Keep Border.",   x: 112,  y: 882, region: "oerth",   plane: "oerth",     node_Type: "public",     icon: "shield",  major: true  },
	{ id: "The Borderlands",             label: "The Borderlands (Wild.)",       short: "Border. (W.)",   x: 112,  y: 984, region: "oerth",   plane: "oerth",     node_Type: "wilderness", icon: "tree",    major: false },
	{ id: "Temple of Elemental Evil",    label: "Temple Grounds (ToEE)",         short: "Temple Grnds",   x: 276,  y: 892, region: "oerth",   plane: "oerth",     node_Type: "public",     icon: "crypt",   major: false },
	{ id: "Against the Slave Lords",     label: "Against the Slave Lords (Chain)",short:"Slave Lords",    x: 438,  y: 892, region: "oerth",   plane: "oerth",     node_Type: "quest",      icon: "quest",   major: false },
	{ id: "White Plume Mountain",        label: "White Plume Mountain",          short: "White Plume",    x: 598,  y: 892, region: "oerth",   plane: "oerth",     node_Type: "quest",      icon: "quest",   major: false },
	{ id: "Saltmarsh",                   label: "Saltmarsh (Snapping Line Inn)", short: "Saltmarsh",      x: 754,  y: 882, region: "oerth",   plane: "oerth",     node_Type: "public",     icon: "ship",    major: true  },
	{ id: "Saltmarsh (Wilderness)",      label: "Saltmarsh (Wilderness)",        short: "Saltmarsh W.",   x: 754,  y: 984, region: "oerth",   plane: "oerth",     node_Type: "wilderness", icon: "ship",    major: false },

	// --- THE FEYWILD (S — Wynwood Hall as Source 0) ---
	{ id: "The Feywild",                 label: "Wynwood Hall (Feywild City)",   short: "Wynwood Hall",   x: 996,  y: 896, region: "feywild", plane: "feywild",   node_Type: "public",     icon: "fey",     major: true  },
	{ id: "The Feywild (Wilderness)",    label: "The Feywild (Wilderness)",      short: "Feywild (W.)",   x: 1126, y: 976, region: "feywild", plane: "feywild",   node_Type: "wilderness", icon: "tree",    major: false },
	{ id: "Court of the Wild Hunt",      label: "Court of the Wild Hunt",        short: "Wild Hunt",      x: 1246, y: 896, region: "feywild", plane: "feywild",   node_Type: "public",     icon: "fey",     major: false },

	// --- DOMAINS OF DREAD (NE — +1 plane bump from Eveningstar Mists, capped at Marketplace max) ---
	{ id: "Barovia",                     label: "Barovia (Blood on the Vine)",   short: "Blood/Vine",     x: 1446, y: 96,  region: "dread",   plane: "dread",     node_Type: "public",     icon: "castle",  major: true  },
	{ id: "Land of Barovia",             label: "The Land of Barovia (Wild.)",   short: "Barovia (W.)",   x: 1546, y: 162, region: "dread",   plane: "dread",     node_Type: "wilderness", icon: "tree",    major: false },
	{ id: "Blue Water Inn",              label: "Blue Water Inn (Vallaki)",      short: "Blue Water",     x: 1424, y: 218, region: "dread",   plane: "dread",     node_Type: "public",     icon: "castle",  major: false },
	{ id: "van Richten's Tower",         label: "van Richten's Tower",           short: "v. Richten",     x: 1598, y: 232, region: "dread",   plane: "dread",     node_Type: "public",     icon: "spire",   major: false },
	{ id: "Lamordia",                    label: "Lamordia (Ludendorf City Hall)",short: "Ludendorf",      x: 1748, y: 96,  region: "dread",   plane: "dread",     node_Type: "public",     icon: "castle",  major: true  },
	{ id: "Land of Lamordia",            label: "Land of Lamordia (Wild.)",      short: "Lamordia (W.)",  x: 1734, y: 198, region: "dread",   plane: "dread",     node_Type: "wilderness", icon: "crag",    major: false },
	{ id: "Locked Away (Pt. 1)",         label: "Locked Away Pt. 1 (→ Pt. 2)",   short: "Locked Away",    x: 1846, y: 206, region: "dread",   plane: "dread",     node_Type: "quest",      icon: "quest",   major: false },

	// --- FORGOTTEN REALMS (East — Eveningstar as Source 0; Demonweb gets +1 Abyss plane bump) ---
	{ id: "King's Forest",               label: "King's Forest",                 short: "King's For.",    x: 1436, y: 404, region: "realms",  plane: "faerun",    node_Type: "wilderness", icon: "tree",    major: false },
	{ id: "The High Road",               label: "The High Road",                 short: "High Road",      x: 1562, y: 372, region: "realms",  plane: "faerun",    node_Type: "wilderness", icon: "arch",    major: false },
	{ id: "Wheloon",                     label: "Wheloon Docks",                 short: "Wheloon Dks",    x: 1696, y: 384, region: "realms",  plane: "faerun",    node_Type: "public",     icon: "castle",  major: true  },
	{ id: "Wheloon Prison",              label: "Wheloon Prison (Wild.)",        short: "Wheloon Pr.",    x: 1828, y: 376, region: "realms",  plane: "faerun",    node_Type: "wilderness", icon: "castle",  major: false },
	{ id: "Hall of Heroes (FR)",         label: "Hall of Heroes (FR)",           short: "HoH (FR)",       x: 1430, y: 514, region: "realms",  plane: "faerun",    node_Type: "public",     icon: "portal",  major: true  },
	{ id: "Eveningstar",                 label: "Eveningstar",                   short: "Eveningstar",    x: 1576, y: 514, region: "realms",  plane: "faerun",    node_Type: "public",     icon: "tree",    major: true  },
	{ id: "Storm Horns",                 label: "Storm Horns",                   short: "Storm Horns",    x: 1744, y: 474, region: "realms",  plane: "faerun",    node_Type: "wilderness", icon: "crag",    major: false },
	{ id: "The Thunder Peaks",           label: "The Thunder Peaks (Staging)",   short: "Thunder Pks",    x: 1730, y: 558, region: "realms",  plane: "faerun",    node_Type: "public",     icon: "crag",    major: false },
	{ id: "Thunderholme",                label: "The Ruins of Thunderholme",     short: "Thunderholme",   x: 1848, y: 558, region: "realms",  plane: "faerun",    node_Type: "wilderness", icon: "volcano", major: false },
	{ id: "Eveningstar Cavern",          label: "Eveningstar Cavern",            short: "Est. Cavern",    x: 1440, y: 660, region: "realms",  plane: "faerun",    node_Type: "public",     icon: "cavern",  major: true  },
	{ id: "Tethyamar",                   label: "Tethyamar Mining Outpost",      short: "Tethyamar",      x: 1582, y: 652, region: "realms",  plane: "faerun",    node_Type: "public",     icon: "crag",    major: false },
	{ id: "Myth Drannor",                label: "Outskirts of Myth Drannor",     short: "Myth Dran.",     x: 1718, y: 658, region: "realms",  plane: "faerun",    node_Type: "public",     icon: "spire",   major: true  },
	{ id: "Ruins of Myth Drannor",       label: "Ruins of Myth Drannor (Wild.)", short: "Myth Ruins",     x: 1842, y: 668, region: "realms",  plane: "faerun",    node_Type: "wilderness", icon: "tree",    major: false },
	{ id: "The Underdark",               label: "The Underdark",                 short: "Underdark",      x: 1450, y: 822, region: "realms",  plane: "faerun",    node_Type: "wilderness", icon: "cavern",  major: true  },
	{ id: "Sschindylryn",                label: "Sschindylryn",                  short: "Sschindylryn",   x: 1618, y: 858, region: "realms",  plane: "faerun",    node_Type: "wilderness", icon: "spire",   major: false },
	{ id: "The Demonweb",                label: "The Demonweb (The Abyss)",      short: "Demonweb",       x: 1806, y: 898, region: "realms",  plane: "abyss",     node_Type: "wilderness", icon: "portal",  major: false },
	{ id: "Gravenhollow",                label: "Gravenhollow (Library Hub)",    short: "Gravenhollow",   x: 1454, y: 964, region: "realms",  plane: "faerun",    node_Type: "public",     icon: "spire",   major: true  },
	{ id: "The Darklake",                label: "The Darklake (Wilderness)",     short: "Darklake (W.)",  x: 1610, y: 982, region: "realms",  plane: "faerun",    node_Type: "wilderness", icon: "cavern",  major: true  }
];

const DDO_WORLD_ATLAS_NODE_BY_ID = new Map(DDO_WORLD_ATLAS_NODES.map(n => [n.id, n]));

// Primary world connections: city gates, roads, caravans, primary sea/expedition/NPC airship links, Mists, planar gates & quest-to-quest chains
const DDO_WORLD_ATLAS_PHYSICAL_EDGES = [
	// Stormreach core city gates
	{ a: "Marketplace", b: "Hall of Heroes",      kind: "gate" },
	{ a: "Marketplace", b: "House Phiarlan",      kind: "gate" },
	{ a: "Marketplace", b: "House Deneith",       kind: "gate" },
	{ a: "Marketplace", b: "House Jorasco",       kind: "gate" },
	{ a: "Marketplace", b: "House Kundarak",      kind: "gate" },
	{ a: "Marketplace", b: "The Catacombs",       kind: "gate" },
	{ a: "Marketplace", b: "House Cannith",       kind: "gate" },
	{ a: "Marketplace", b: "The Subterrane",      kind: "gate" },
	{ a: "The Subterrane", b: "The Subterrane - East", kind: "gate" },
	{ a: "Marketplace", b: "Steam Tunnels",       kind: "gate" },
	{ a: "Steam Tunnels", b: "STK: Blockade",     kind: "gate" },
	{ a: "STK: Blockade", b: "Caverns of Shaagh", kind: "gate" },
	{ a: "Marketplace", b: "Lordsmarch Plaza",    kind: "gate" },
	{ a: "Marketplace", b: "The Twelve",          kind: "gate" },
	{ a: "Marketplace", b: "Harbor",              kind: "gate" },
	{ a: "Lordsmarch Plaza", b: "Harbor",         kind: "gate" },
	{ a: "Lordsmarch Plaza", b: "The Twelve",     kind: "gate" },
	{ a: "The Twelve", b: "Tower of the Twelve",  kind: "gate" },
	{ a: "The Twelve", b: "Vale of Twilight",     kind: "planar" },
	{ a: "Tower of the Twelve", b: "Shavarath (Amrath)", kind: "planar" },
	{ a: "Shavarath (Amrath)", b: "Devil Battlefield",   kind: "gate" },
	{ a: "Devil Battlefield",  b: "Tower Cave",          kind: "gate" },
	{ a: "Harbor", b: "Waterworks",               kind: "gate" },
	{ a: "Waterworks", b: "Clan Gnashtooth",      kind: "gate" },
	{ a: "Waterworks", b: "Clan Tunnelworm",      kind: "gate" },
	{ a: "Harbor", b: "Inspired Quarter",         kind: "gate", curve: 18 },
	{ a: "Inspired Quarter", b: "Isle of Forgotten Dreams", kind: "gate" },
	{ a: "Harbor", b: "Spinner's Prison",         kind: "gate", curve: -36 },
	{ a: "Harbor", b: "Cerulean Hills",           kind: "road" },
	{ a: "Harbor", b: "Gatekeeper's Grove",       kind: "gate", curve: -26 },
	{ a: "Cerulean Hills", b: "Gatekeeper's Grove", kind: "road" },
	{ a: "Harbor", b: "Hut from Beyond",          kind: "road", curve: -24 },
	// Primary Stormreach Harbor sea routes & NPC-owned airship routes
	{ a: "Harbor", b: "Barrel's Bottom",          kind: "sea"  },
	{ a: "Barrel's Bottom", b: "Three-Barrel Cove", kind: "gate" },
	{ a: "Harbor", b: "Smuggler's Rest",          kind: "sea"  },
	{ a: "Harbor", b: "Korthos",                  kind: "sea"  },
	{ a: "Korthos", b: "Korthos Island",          kind: "gate" },
	{ a: "Harbor", b: "Isle of Dread",            kind: "sea", curve: -18 },
	{ a: "Isle of Dread", b: "Isle of Dread (Wilderness)", kind: "gate" },
	{ a: "Harbor", b: "Sharn Cliffside Docks",    kind: "npc_airship", curve: 92 },
	// Contiguous ward exits, quest-to-quest chains & primary expedition / NPC airship connections
	{ a: "House Phiarlan", b: "Tangleroot Gorge", kind: "road" },
	{ a: "Tangleroot Gorge", b: "Outer Splinterskull", kind: "gate" },
	{ a: "House Phiarlan", b: "Ruins of Threnal", kind: "road" },
	{ a: "Ruins of Threnal", b: "The Southern Ruins", kind: "gate" },
	{ a: "House Phiarlan", b: "Zawabi's Refuge",  kind: "road", curve: 24 },
	{ a: "Zawabi's Refuge", b: "Sands of Menechtarun", kind: "gate" },
	{ a: "House Phiarlan", b: "The Necropolis",   kind: "road" },
	{ a: "The Necropolis", b: "Orchard of the Macabre", kind: "gate" },
	{ a: "House Deneith",  b: "Sorrowdusk Isle",  kind: "sea"  },
	{ a: "Sorrowdusk Isle", b: "Sorrowdusk Temple", kind: "gate" },
	{ a: "House Jorasco",  b: "Delera's Graveyard", kind: "road" },
	{ a: "House Jorasco",  b: "The Path to Madness", kind: "gate" },
	{ a: "House Kundarak", b: "The Vault of Night", kind: "gate" },
	{ a: "House Kundarak", b: "Black Anvil Forest", kind: "road" },
	{ a: "House Kundarak", b: "The Red Fens",     kind: "road" },
	{ a: "House Kundarak", b: "Ataraxia's Haven", kind: "sea"  },
	{ a: "Ataraxia's Haven", b: "Resort Spa",     kind: "gate" },
	{ a: "House Cannith",  b: "Cannith Manufactury", kind: "gate" },
	{ a: "Cannith Manufactury", b: "Artificer Workshops", kind: "gate" },
	{ a: "Cannith Manufactury", b: "Research Facility",   kind: "gate" },
	{ a: "Marketplace",    b: "Searing Heights",  kind: "road", curve: 20 },
	{ a: "Marketplace",    b: "Gianthold",        kind: "planar", curve: 12 },
	{ a: "Gianthold",      b: "Ruins of Gianthold", kind: "gate" },
	{ a: "Marketplace",    b: "Restless Isles",   kind: "npc_airship", curve: -28 },
	{ a: "Restless Isles", b: "Restless Isles (Wilderness)", kind: "gate" },
	{ a: "Restless Isles (Wilderness)", b: "Volcano's Mouth", kind: "gate" },
	{ a: "Volcano's Mouth", b: "The Twilight Forge", kind: "gate" },
	{ a: "Marketplace",    b: "Siber Atoll",      kind: "npc_airship", curve: 32 },
	{ a: "Siber Atoll",    b: "Reaver's Refuge",  kind: "gate" },
	{ a: "Reaver's Refuge", b: "Aussircaex's Valley", kind: "gate" },
	{ a: "Reaver's Refuge", b: "Eerie Forest",        kind: "gate" },
	{ a: "Reaver's Refuge", b: "Mount Reysalon",      kind: "gate" },
	{ a: "Reaver's Refuge", b: "Soami Gardens",       kind: "gate" },
	// Sharn / Khorvaire contiguous bridges, lifts & raid staging
	{ a: "Sharn", b: "Sharn Cliffside Docks",     kind: "gate" },
	{ a: "Sharn", b: "The Cogs",                  kind: "gate" },
	{ a: "The Cogs", b: "Alcorin's Forge",        kind: "gate" },
	{ a: "Sharn", b: "Morgrave Lower Quad",       kind: "gate" },
	{ a: "Morgrave Lower Quad", b: "Morgrave University", kind: "gate" },
	// Gatekeeper's Grove → Oerth sanctuary portals & wildernesses
	{ a: "Gatekeeper's Grove", b: "Keep on the Borderlands",  kind: "gate" },
	{ a: "Keep on the Borderlands", b: "The Borderlands",     kind: "gate" },
	{ a: "Gatekeeper's Grove", b: "Temple of Elemental Evil", kind: "gate" },
	{ a: "Gatekeeper's Grove", b: "Against the Slave Lords",  kind: "gate" },
	{ a: "Gatekeeper's Grove", b: "White Plume Mountain",     kind: "gate" },
	{ a: "Gatekeeper's Grove", b: "Saltmarsh",                kind: "gate" },
	{ a: "Saltmarsh",          b: "Saltmarsh (Wilderness)",   kind: "gate" },
	// Direct on-foot Mists portals into Domains of Dread (House Jorasco & Eveningstar → Barovia & Lamordia)
	{ a: "House Jorasco", b: "Barovia",           kind: "mist", curve: -36 },
	{ a: "House Jorasco", b: "Lamordia",          kind: "mist", curve: -48 },
	{ a: "Eveningstar",   b: "Barovia",           kind: "mist", curve: -32 },
	{ a: "Eveningstar",   b: "Lamordia",          kind: "mist", curve: 32 },
	{ a: "Barovia",       b: "Land of Barovia",   kind: "gate" },
	{ a: "Land of Barovia", b: "Blue Water Inn",  kind: "gate" },
	{ a: "Land of Barovia", b: "van Richten's Tower", kind: "gate" },
	{ a: "Lamordia",      b: "Land of Lamordia",  kind: "gate" },
	{ a: "Land of Lamordia", b: "Locked Away (Pt. 1)", kind: "gate" },
	// Eberron ↔ Forgotten Realms physical Rift, Vale & Feywild gates
	{ a: "Spinner's Prison",   b: "Eveningstar Cavern",       kind: "planar" },
	{ a: "Meridia",            b: "Vale of Twilight",         kind: "gate" },
	{ a: "Hut from Beyond",    b: "The Feywild",              kind: "gate" },
	{ a: "Hut from Beyond",    b: "Court of the Wild Hunt",   kind: "gate" },
	{ a: "The Feywild",        b: "The Feywild (Wilderness)", kind: "gate" },
	{ a: "The Feywild (Wilderness)", b: "Court of the Wild Hunt", kind: "gate" },
	// Forgotten Realms & Underdark contiguous roads/caverns (incl. King's Forest ↔ Underdark rift & Thunder Peaks staging)
	{ a: "Eveningstar",        b: "Hall of Heroes (FR)",      kind: "gate" },
	{ a: "Eveningstar",        b: "Eveningstar Cavern",       kind: "gate" },
	{ a: "Eveningstar",        b: "King's Forest",            kind: "road" },
	{ a: "King's Forest",      b: "The Underdark",            kind: "gate", curve: 74 },
	{ a: "Eveningstar",        b: "The High Road",            kind: "road" },
	{ a: "Eveningstar",        b: "Wheloon",                  kind: "road" },
	{ a: "Wheloon",            b: "Wheloon Prison",           kind: "gate" },
	{ a: "Eveningstar",        b: "Storm Horns",              kind: "road" },
	{ a: "Eveningstar",        b: "Tethyamar",                kind: "road" },
	{ a: "Eveningstar",        b: "The Thunder Peaks",        kind: "road" },
	{ a: "The Thunder Peaks",  b: "Thunderholme",             kind: "gate" },
	{ a: "Eveningstar",        b: "Myth Drannor",             kind: "road" },
	{ a: "Myth Drannor",       b: "Ruins of Myth Drannor",    kind: "gate" },
	{ a: "Eveningstar Cavern", b: "The Underdark",            kind: "gate" },
	{ a: "The Underdark",      b: "Sschindylryn",             kind: "gate" },
	{ a: "Sschindylryn",       b: "The Demonweb",             kind: "planar" },
	{ a: "The Underdark",      b: "Gravenhollow",             kind: "gate" },
	{ a: "Gravenhollow",       b: "The Darklake",             kind: "gate" }
];

// Per-hub Spell / Item Teleport access descriptors (synced 1:1 with TRAVEL_ACCESS_CHECKBOX_MAP & resolve_Effective_Travel_Access_Config)
const DDO_WORLD_ATLAS_STD_TP_SOURCES = [
	{ key: "teleport_Spell",      label: "Teleport Spell / Scrolls", short: "Teleport",    icon: "teleport", min_Lvl: 7  },
	{ key: "royal_Guard_Mask",    label: "Royal Guard Mask",         short: "Guard Mask",  icon: "teleport", min_Lvl: 11 },
	{ key: "belt_Braided_Beards", label: "Belt of Braided Beards",   short: "Braided Belt",icon: "teleport", min_Lvl: 26 },
	{ key: "dragonmark_Passage",  label: "Dragonmark of Passage",    short: "Dragonmark",  icon: "teleport", min_Lvl: 1  }
];
const DDO_WORLD_ATLAS_GTP_SOURCE = [
	{ key: "greater_Teleport", label: "Greater Teleport", short: "Greater TP", icon: "greater_tp", min_Lvl: 11 }
];

const DDO_WORLD_ATLAS_HUB_TP_SOURCES = {
	"Marketplace":            [{ key: "marketplace_D12", label: "Marketplace D12", short: "Mkt D12", icon: "d12", min_Lvl: 1 }].concat(DDO_WORLD_ATLAS_STD_TP_SOURCES),
	"Harbor":                 DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"House Phiarlan":         DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"House Jorasco":          DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"House Kundarak":         DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"House Deneith":          DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"House Cannith":          DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"The Twelve":             DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"Gatekeeper's Grove":     DDO_WORLD_ATLAS_STD_TP_SOURCES,
	"The Necropolis":         DDO_WORLD_ATLAS_STD_TP_SOURCES.concat(DDO_WORLD_ATLAS_GTP_SOURCE),
	"Meridia":                DDO_WORLD_ATLAS_STD_TP_SOURCES.concat(DDO_WORLD_ATLAS_GTP_SOURCE),
	"The Portable Hole":      DDO_WORLD_ATLAS_STD_TP_SOURCES.concat(DDO_WORLD_ATLAS_GTP_SOURCE),
	"Gianthold":              DDO_WORLD_ATLAS_GTP_SOURCE,
	"Sands of Menechtarun":   DDO_WORLD_ATLAS_GTP_SOURCE,
	"Orchard of the Macabre": DDO_WORLD_ATLAS_GTP_SOURCE,
	"Restless Isles":         DDO_WORLD_ATLAS_GTP_SOURCE,
	"The Twilight Forge":     DDO_WORLD_ATLAS_GTP_SOURCE,
	"Hall of Heroes":         [{ key: "hall_Of_Heroes_Passport", label: "Hall of Heroes Passport (Char Select)", short: "HoH Passport", icon: "passport", min_Lvl: 1 }],
	"Hall of Heroes (FR)":    [{ key: "hall_Of_Heroes_Passport", label: "Hall of Heroes Passport (Char Select)", short: "HoH Passport", icon: "passport", min_Lvl: 1 }],
	"Sharn":                  [{ key: "sharn_Boarding_Pass",     label: "Sharn Boarding Pass",     short: "Sharn Pass",  icon: "sharn",       min_Lvl: 1 }],
	"Morgrave University":    [{ key: "morgrave_Teleport",       label: "Morgrave / Vecna Teleport", short: "Morgrave TP", icon: "morgrave",   min_Lvl: 1 }],
	"Barovia":                [{ key: "bottle_Of_Mist",          label: "Bottle of Mist",          short: "Bottle Mist", icon: "mist",        min_Lvl: 1 }],
	"Lamordia":               [{ key: "lamordia_Teleport",       label: "Lamordia Teleport",       short: "Lamordia TP", icon: "lamordia",    min_Lvl: 1 }],
	"The Feywild":            [{ key: "feywild_Tuning_Fork",     label: "Feywild Tuning Fork",     short: "Tuning Fork", icon: "feywild",     min_Lvl: 1 }],
	"Saltmarsh":              [{ key: "saltmarsh_Teleport",      label: "Saltmarsh Compass",       short: "Saltmarsh",   icon: "saltmarsh",   min_Lvl: 1 }],
	"Isle of Dread":          [{ key: "isle_Of_Dread_Teleport",  label: "Isle of Dread Teleport",  short: "Dread TP",    icon: "dread",       min_Lvl: 1 }],
	"Eveningstar":            [{ key: "key_Eveningstar",         label: "Key to Eveningstar",      short: "Est. Key",    icon: "key",         min_Lvl: 1 }],
	"Myth Drannor":           [{ key: "myth_Drannor_Teleport",   label: "Myth Drannor Teleport",   short: "Myth TP",     icon: "myth_drannor",min_Lvl: 1 }],
	"Gravenhollow":           [{ key: "darklake_Teleport",       label: "Darklake Teleport (Gravenhollow)", short: "Darklake TP", icon: "darklake", min_Lvl: 1 }],
	"The Darklake":           [{ key: "darklake_Teleport",       label: "Darklake Teleport",       short: "Darklake TP", icon: "darklake",    min_Lvl: 1 }]
};

function get_World_Atlas_Hub_TP_Status(node_ID, eff_Cfg, raw_Cfg)
{
	const srcs = DDO_WORLD_ATLAS_HUB_TP_SOURCES[node_ID];
	if(!Array.isArray(srcs) || srcs.length === 0) { return null; }
	const eff = eff_Cfg || (typeof DDO_TRAVEL_ACCESS_DEFAULTS !== "undefined" ? DDO_TRAVEL_ACCESS_DEFAULTS : {});
	const raw = raw_Cfg || eff;
	const avail = [];
	const lvl_Locked = [];
	const unowned = [];
	for(let i = 0; i < srcs.length; i++)
	{
		const s = srcs[i];
		if(eff[s.key]) { avail.push(s); }
		else if(raw[s.key]) { lvl_Locked.push(s); }
		else { unowned.push(s); }
	}
	let status = "unowned";
	let primary = unowned[0] || srcs[0];
	if(avail.length > 0) { status = "available"; primary = avail[0]; }
	else if(lvl_Locked.length > 0) { status = "level_locked"; primary = lvl_Locked[0]; }
	return {
		status: status,
		primary: primary,
		available: avail,
		level_Locked: lvl_Locked,
		unowned: unowned,
		all: srcs
	};
}

// Clean Teleport & Colored NPC Transportation Networks:
// - Verified directly against DDO in-game menus (Stormreach Teleporter, Airship Captain, Surna Garnok, Vyra d'Deneith, Norogorn Thaq)
// - Airship uses clean Tower vs Pack-Specific Drop-Off icons (no 21-line spiderweb!)
// - Expeditions & Sea Captains combined into one unified network
// - Devils of Shavarath emblem marks The Twelve, House Cannith, Harbor, and Shavarath (Amrath) (+ Gatekeeper's Grove)
// - Hidden Connections filter highlights lesser-known cross-hub shortcuts
const DDO_WORLD_ATLAS_NETWORKS = [
	{
		key: "teleporter",
		label: "Stormreach Teleporter",
		short: "Teleporter",
		color: "#38bdf8",
		kind: "teleporter",
		desc: "In-game Stormreach Teleporter network (verified: includes Inspired Quarter, not The Twelve; Marketplace South landing is 1-way arrival).",
		hub_Origin: "Marketplace",
		members: [
			{ id: "Marketplace",        one_Way: false, note: "2-way at Marketplace North (+ 1-way arrival at South Harbor Gate)" },
			{ id: "House Phiarlan",     one_Way: false, note: "2-way Stormreach Teleporter" },
			{ id: "House Jorasco",      one_Way: false, note: "2-way Stormreach Teleporter" },
			{ id: "House Kundarak",     one_Way: false, note: "2-way Stormreach Teleporter" },
			{ id: "House Deneith",      one_Way: false, note: "2-way Stormreach Teleporter" },
			{ id: "House Cannith",      one_Way: false, note: "2-way Stormreach Teleporter" },
			{ id: "Inspired Quarter",   one_Way: false, note: "2-way Stormreach Teleporter (dockside)" },
			{ id: "Hall of Heroes",     one_Way: false, note: "2-way Stormreach Teleporter (ground & upper floor)" },
			{ id: "Gatekeeper's Grove", one_Way: false, note: "2-way Stormreach Teleporter" }
		]
	},
	{
		key: "airship",
		label: "Guild Airship",
		short: "Airship",
		color: "#f59e0b",
		kind: "airship",
		no_Arcs: true,
		desc: "Guild Airship network (icon-only view — no spoke clutter): Orange-Gold Spire Tower = 2-way Airship dock (board & land); Cyan ↑ Tower = boarding-only portal/NPC/exit; Violet pack emblem = 1-way Farshifter drop-off only (no boarding).",
		hub_Origin: "__Guild_Airship__",
		members: [
			{ id: "__Guild_Airship__",    one_Way: false, role: "ship",      note: "Guild Airship Captain & Cargo Deck (+ optional Stormreach Teleporter amenity)" },
			{ id: "Harbor",               one_Way: false, role: "tower",     note: "Airship Spire Tower (board & land)" },
			{ id: "Marketplace",          one_Way: false, role: "tower",     note: "Airship Spire Tower (board & land)" },
			{ id: "House Phiarlan",       one_Way: false, role: "tower",     note: "Airship Spire Tower (board & land)" },
			{ id: "House Jorasco",        one_Way: false, role: "tower",     note: "Airship Spire Tower (board & land)" },
			{ id: "House Kundarak",       one_Way: false, role: "tower",     note: "Airship Spire Tower (board & land)" },
			{ id: "House Deneith",        one_Way: false, role: "tower",     note: "Airship Spire Tower (board & land)" },
			{ id: "The Twelve",           one_Way: false, role: "tower",     note: "Airship Spire Tower (board & land)" },
			{ id: "Gatekeeper's Grove",   one_Way: false, role: "tower",     note: "Airship Spire Tower (board & land)" },
			{ id: "Hall of Heroes",       one_Way: false, role: "tower",     note: "Airship Spire Tower on Upper Floor (board & land)" },
			{ id: "Sharn",                one_Way: false, role: "tower",     note: "Airship Spire Tower in Clifftop (board & land)" },
			{ id: "Barrel's Bottom",      one_Way: false, role: "tower",     note: "Airship Spire Tower in Barrel's Bottom (board & land)" },
			// Boarding-only Airship portals, NPCs & exit doors (direct travel to Guild Airship; no Captain drop-off)
			{ id: "Morgrave University",     one_Way: false, role: "board_only", note: "Boarding-only Airship Access door in Upper Commons (Captain drops at Sharn Clifftop)" },
			{ id: "Keep on the Borderlands", one_Way: false, role: "board_only", note: "Boarding-only Airship exit via Portal of Return (no Captain drop-off)" },
			{ id: "Eveningstar Cavern",      one_Way: false, role: "board_only", note: "Boarding-only Airship exit via Eberron & Demonweb portal (no Captain drop-off)" },
			{ id: "Barovia",                 one_Way: false, role: "board_only", note: "Boarding-only Airship exit via Blood on the Vine Tavern Exit door (no Captain drop-off)" },
			{ id: "Blue Water Inn",          one_Way: false, role: "board_only", note: "Boarding-only Airship exit via Blue Water Inn Exit door (no Captain drop-off)" },
			{ id: "The Feywild",             one_Way: false, role: "board_only", note: "Boarding-only Airship exit via Aqal the Wanderer (Genie NPC in Wynwood Hall — no Captain drop-off)" },
			{ id: "Saltmarsh",               one_Way: false, role: "board_only", note: "Boarding-only Airship exit via Portal to Eberron in The Snapping Line Inn (no Captain drop-off)" },
			{ id: "Isle of Dread",           one_Way: false, role: "board_only", note: "Boarding-only Airship exit via Village of Tanaroa Exit portal (no Captain drop-off)" },
			{ id: "Lamordia",                one_Way: false, role: "board_only", note: "Boarding-only Airship exit via Ludendorf City Hall Exit door (no Captain drop-off)" },
			// One-way Airship Farshifter drop-off destinations (pack-specific icon; no boarding tower)
			{ id: "Gianthold",            one_Way: true,  role: "dropoff", pack_Icon: "crag",      note: "1-way Airship Farshifter drop-off (Gianthold — no boarding tower)" },
			{ id: "Zawabi's Refuge",      one_Way: true,  role: "dropoff", pack_Icon: "pyramid",   note: "1-way Airship Farshifter drop-off (Zawabi's Refuge — no boarding tower)" },
			{ id: "Orchard of the Macabre", one_Way: true,role: "dropoff", pack_Icon: "crypt",     note: "1-way Airship Farshifter drop-off (Orchard of the Macabre — no boarding tower)" },
			{ id: "Meridia",              one_Way: true,  role: "dropoff", pack_Icon: "portal",    note: "1-way Airship Farshifter drop-off (Vale of Twilight / Meridia — no boarding tower)" },
			{ id: "Restless Isles",       one_Way: true,  role: "dropoff", pack_Icon: "ship",      note: "1-way Airship Farshifter drop-off (The Foothold — no boarding tower)" },
			{ id: "Siber Atoll",          one_Way: true,  role: "dropoff", pack_Icon: "crag",      note: "1-way Airship Farshifter drop-off (Siber Atoll / Reaver's Refuge — no boarding tower)" },
			{ id: "Shavarath (Amrath)",   one_Way: true,  role: "dropoff", pack_Icon: "shavarath", note: "1-way Airship Farshifter drop-off (Amrath — no boarding tower)" }
		]
	},
	{
		key: "spell_tp",
		label: "Spell / Item Teleport",
		short: "Spell/Item TP",
		color: "#6366f1",
		kind: "spell_tp",
		desc: "Direct Teleport / Greater Teleport spells, Mask, Belt, D12, Hall of Heroes Passport (Char Select), Key to Eveningstar & Expansion items. Dashed/locked rings mark unowned or level-locked hubs; hover any hub to see its spell/item icon.",
		hub_Origin: "Marketplace",
		members: [
			{ id: "Harbor",                 one_Way: false, note: "Teleport / Mask / Belt / Dragonmark" },
			{ id: "Marketplace",            one_Way: false, note: "D12 / Teleport / Mask / Belt / Dragonmark" },
			{ id: "House Phiarlan",         one_Way: false, note: "Teleport / Mask / Belt / Dragonmark" },
			{ id: "House Jorasco",          one_Way: false, note: "Teleport / Mask / Belt / Dragonmark" },
			{ id: "House Kundarak",         one_Way: false, note: "Teleport / Mask / Belt / Dragonmark" },
			{ id: "House Deneith",          one_Way: false, note: "Teleport / Mask / Belt / Dragonmark" },
			{ id: "House Cannith",          one_Way: false, note: "Teleport / Mask / Belt / Dragonmark" },
			{ id: "The Twelve",             one_Way: false, note: "Teleport / Mask / Belt / Dragonmark" },
			{ id: "Gatekeeper's Grove",     one_Way: false, note: "Teleport / Mask / Belt / Dragonmark" },
			{ id: "The Necropolis",         one_Way: false, note: "Teleport (Lower) / Greater Teleport (Upper)" },
			{ id: "Meridia",                one_Way: false, note: "Teleport / Greater Teleport (after unlock)" },
			{ id: "The Portable Hole",      one_Way: false, note: "Teleport / Greater Teleport / Mask / Belt / Dragonmark (Teleport-only arcane hub)" },
			{ id: "Gianthold",              one_Way: false, note: "Greater Teleport (L11+)" },
			{ id: "Sands of Menechtarun",   one_Way: false, note: "Greater Teleport (Zawabi's Refuge, L11+)" },
			{ id: "Orchard of the Macabre", one_Way: false, note: "Greater Teleport (Upper Necropolis, L11+)" },
			{ id: "Restless Isles",         one_Way: false, note: "Greater Teleport (The Foothold, L11+)" },
			{ id: "The Twilight Forge",     one_Way: false, note: "Greater Teleport directly to Twilight Forge (L11+)" },
			{ id: "Hall of Heroes",         one_Way: false, note: "Hall of Heroes Passport / VIP (Char Select → Eberron, ~25s relog)" },
			{ id: "Hall of Heroes (FR)",    one_Way: false, note: "Hall of Heroes Passport / VIP (Char Select → Forgotten Realms, ~25s relog)" },
			{ id: "Sharn",                  one_Way: false, note: "Sharn Boarding Pass" },
			{ id: "Morgrave University",    one_Way: false, note: "Morgrave / Vecna Teleport" },
			{ id: "Barovia",                one_Way: false, note: "Bottle of Mist (Blood on the Vine Tavern)" },
			{ id: "Lamordia",               one_Way: false, note: "Lamordia Teleport (Ludendorf City Hall)" },
			{ id: "The Feywild",            one_Way: false, note: "Feywild Tuning Fork (Wynwood Hall)" },
			{ id: "Saltmarsh",              one_Way: false, note: "Saltmarsh Compass (The Snapping Line Inn)" },
			{ id: "Isle of Dread",          one_Way: false, note: "Isle of Dread Teleport (Village of Tanaroa)" },
			{ id: "Eveningstar",            one_Way: false, note: "Key to Eveningstar" },
			{ id: "Myth Drannor",           one_Way: false, note: "Myth Drannor Teleport (Outskirts of Myth Drannor)" },
			{ id: "Gravenhollow",           one_Way: false, note: "Darklake Teleport (Gravenhollow Library)" }
		]
	},
	{
		key: "hidden_shortcuts",
		label: "Shortcuts & Secondary Connections",
		short: "Shortcuts",
		color: "#9333ea",
		kind: "hidden",
		desc: "Lesser-known, alternate & 1-way cross-hub shortcuts colored by travel type: Purple = Teleport / Portal (Gatekeeper's Grove Codex War & realm links, Borderlands, Feywild → Harbor, Meridia → Twelve, HoH Upper Floor exits, Eveningstar ↔ King's Forest); Tropical Blue = Sea Port Agents (Deneith/Kundarak → 3BC & Ataraxia, Harbor ↔ Ataraxia, 3BC ↔ Ataraxia); White = NPC Airships (Marketplace ↔ Zawabi's, Harbor → Sharn Clifftop); Black = Overland Escort (Deneith ↔ Searing Heights).",
		links: [
			{ a: "Gatekeeper's Grove",  b: "Harbor",             one_Way: false, mode: "teleport" },
			{ a: "Gatekeeper's Grove",  b: "House Cannith",      one_Way: false, mode: "teleport" },
			{ a: "Gatekeeper's Grove",  b: "The Twelve",         one_Way: false, mode: "teleport" },
			{ a: "Gatekeeper's Grove",  b: "Shavarath (Amrath)", one_Way: false, mode: "teleport" },
			{ a: "Gatekeeper's Grove",  b: "Wheloon",            one_Way: false, mode: "teleport" },
			{ a: "Gatekeeper's Grove",  b: "Myth Drannor",       one_Way: false, mode: "teleport" },
			{ a: "Gatekeeper's Grove",  b: "Gravenhollow",       one_Way: false, mode: "teleport" },
			{ a: "Gatekeeper's Grove",  b: "Eveningstar",        one_Way: true,  mode: "teleport" },
			{ a: "Eveningstar Cavern",  b: "Gatekeeper's Grove", one_Way: true,  mode: "teleport" },
			{ a: "Korthos",             b: "Keep on the Borderlands", one_Way: false, mode: "teleport" },
			{ a: "Keep on the Borderlands", b: "Harbor",         one_Way: true,  mode: "teleport" },
			{ a: "The Feywild",         b: "Harbor",             one_Way: true,  mode: "teleport" },
			{ a: "Meridia",             b: "The Twelve",         one_Way: true,  mode: "teleport" },
			{ a: "Marketplace",         b: "Zawabi's Refuge",    one_Way: false, mode: "npc_airship" },
			{ a: "Harbor",              b: "Sharn",              one_Way: true,  mode: "npc_airship" },
			{ a: "House Deneith",       b: "Searing Heights",    one_Way: false, mode: "road" },
			{ a: "House Deneith",       b: "Barrel's Bottom",    one_Way: true,  mode: "sea" },
			{ a: "House Deneith",       b: "Ataraxia's Haven",   one_Way: true,  mode: "sea" },
			{ a: "House Kundarak",      b: "Barrel's Bottom",    one_Way: true,  mode: "sea" },
			{ a: "Barrel's Bottom",     b: "Ataraxia's Haven",   one_Way: false, mode: "sea" },
			{ a: "Harbor",              b: "Ataraxia's Haven",   one_Way: false, mode: "sea" },
			{ a: "Hall of Heroes",      b: "Harbor",             one_Way: true,  mode: "teleport" },
			{ a: "Hall of Heroes",      b: "House Jorasco",      one_Way: true,  mode: "teleport" },
			{ a: "Hall of Heroes",      b: "Smuggler's Rest",    one_Way: true,  mode: "teleport" },
			{ a: "Tower of the Twelve", b: "Shavarath (Amrath)", one_Way: false, mode: "teleport" },
			{ a: "Eveningstar",         b: "King's Forest",      one_Way: false, mode: "teleport" }
		],
		members: [
			{ id: "Gatekeeper's Grove",  one_Way: false, note: "2-way Codex War & Gatekeeper teleports ↔ Harbor (Mogar Drim), Cannith (Belmont), Twelve (Genna/Norogorn), Amrath (Bruga), Wheloon, Myth Drannor & Gravenhollow; 1-way → Eveningstar; 1-way inbound from Eveningstar Cavern" },
			{ id: "Harbor",              one_Way: false, note: "2-way Codex War ↔ Grove (Mogar Drim) & ↔ Ataraxia's Haven (Nadine Shipton); 1-way → Sharn Clifftop (Alban Dranmore); 1-way arrivals from HoH Upper Floor, Borderlands Portal of Return & Feywild (Aqal)" },
			{ id: "Korthos",             one_Way: false, note: "2-way ↔ Keep on the Borderlands (Kregan the Gatekeeper ↔ Borderlands Portal of Return)" },
			{ id: "Keep on the Borderlands", one_Way: false, note: "Portal of Return: 2-way ↔ Korthos Village, 1-way → Stormreach Harbor, plus boarding-only exit → Guild Airship" },
			{ id: "The Feywild",         one_Way: false, note: "Aqal the Wanderer (Wynwood Hall): 1-way → Stormreach Harbor & boarding-only exit → Guild Airship" },
			{ id: "Eveningstar Cavern",  one_Way: false, note: "Eberron & Demonweb portal: 1-way → Gatekeeper's Grove & boarding-only exit → Guild Airship" },
			{ id: "House Cannith",       one_Way: false, note: "2-way Codex War teleport ↔ Gatekeeper's Grove (Belmont d'Cannith ↔ Surna Garnok)" },
			{ id: "The Twelve",          one_Way: false, note: "2-way ↔ Gatekeeper's Grove (Norogorn Thaq & Genna Tesamarides); 1-way inbound Farshifter from Meridia (Bazbeaux)" },
			{ id: "Meridia",             one_Way: false, note: "1-way Farshifter return → The Twelve (Bazbeaux; overland route is via Vale of Twilight)" },
			{ id: "Tower of the Twelve", one_Way: false, note: "2-way Planescaller portal inside Tower Foyer ↔ Amrath" },
			{ id: "Shavarath (Amrath)",  one_Way: false, note: "2-way ↔ Gatekeeper's Grove (Bruga Kerix) & ↔ Tower of the Twelve Foyer" },
			{ id: "Marketplace",         one_Way: false, note: "2-way Airship passage ↔ Zawabi's Refuge (Kupper-Nickel / Sailor Quilli)" },
			{ id: "Zawabi's Refuge",     one_Way: false, note: "2-way Airship passage ↔ Marketplace (Sailor Quilli / Kupper-Nickel; primary overland Caravan is via House Phiarlan)" },
			{ id: "Sharn",               one_Way: true,  note: "1-way Clifftop drop-off from Harbor via Captain Alban Dranmore (return to Harbor is at Cliffside Docks)" },
			{ id: "House Deneith",       one_Way: false, note: "2-way ↔ Searing Heights (Vyra d'Deneith, returns at Marketplace gate); 1-way Port Agent → Barrel's Bottom & Ataraxia's Haven (Evi Joss)" },
			{ id: "Searing Heights",     one_Way: false, note: "2-way escort ↔ House Deneith via Vyra d'Deneith (lands at Deneith's Marketplace gate)" },
			{ id: "House Kundarak",      one_Way: false, note: "1-way Port Agent → Barrel's Bottom (Mevrin Undertow; primary 2-way link is Ataraxia's Haven)" },
			{ id: "Ataraxia's Haven",    one_Way: false, note: "2-way ↔ Harbor (Nadine Shipton ↔ Marl Murkdelver) & ↔ Barrel's Bottom; 1-way inbound from House Deneith (Evi Joss)" },
			{ id: "Barrel's Bottom",     one_Way: false, note: "2-way ↔ Ataraxia's Haven; 1-way arrivals from House Deneith (Evi Joss) & House Kundarak (Mevrin)" },
			{ id: "Smuggler's Rest",     one_Way: true,  note: "1-way arrival from Hall of Heroes Upper Floor exit portal (Crystal Cove island)" },
			{ id: "Hall of Heroes",      one_Way: false, note: "Upper Floor 1-way exit portals → Harbor, House Jorasco & Smuggler's Rest" },
			{ id: "House Jorasco",       one_Way: true,  note: "1-way arrival from Hall of Heroes Upper Floor" },
			{ id: "Wheloon",             one_Way: false, note: "2-way Gatekeeper portal at Wheloon Docks ↔ Gatekeeper's Grove" },
			{ id: "Eveningstar",         one_Way: true,  note: "1-way Gatekeeper arrival from Grove; 2-way Milus Sherton jump ↔ King's Forest Outpost" },
			{ id: "King's Forest",       one_Way: false, note: "2-way forward outpost jump ↔ Eveningstar (Milus Sherton)" },
			{ id: "Myth Drannor",        one_Way: false, note: "2-way Gatekeeper portal ↔ Gatekeeper's Grove" },
			{ id: "Gravenhollow",        one_Way: false, note: "2-way Gatekeeper portal ↔ Gatekeeper's Grove" }
		]
	}
];

const DDO_WORLD_ATLAS_NETWORK_BY_KEY = new Map(DDO_WORLD_ATLAS_NETWORKS.map(net => [net.key, net]));

// Precompute 1-hop adjacency sets for main connections & hidden connections (ignoring Teleporter, Airship & Spell/Item TP!)
const DDO_WORLD_ATLAS_MAIN_ADJ = new Map();
const DDO_WORLD_ATLAS_HIDDEN_ADJ = new Map();
(function build_World_Atlas_Adjacency_Maps()
{
	const add_Adj = (mp, u, v) =>
	{
		if(!u || !v || u === v) { return; }
		if(!mp.has(u)) { mp.set(u, new Set()); }
		if(!mp.has(v)) { mp.set(v, new Set()); }
		mp.get(u).add(v);
		mp.get(v).add(u);
	};
	for(let i = 0; i < DDO_WORLD_ATLAS_PHYSICAL_EDGES.length; i++)
	{
		add_Adj(DDO_WORLD_ATLAS_MAIN_ADJ, DDO_WORLD_ATLAS_PHYSICAL_EDGES[i].a, DDO_WORLD_ATLAS_PHYSICAL_EDGES[i].b);
	}
	const hid = DDO_WORLD_ATLAS_NETWORK_BY_KEY.get("hidden_shortcuts");
	if(hid && Array.isArray(hid.links))
	{
		for(let i = 0; i < hid.links.length; i++)
		{
			add_Adj(DDO_WORLD_ATLAS_HIDDEN_ADJ, hid.links[i].a, hid.links[i].b);
		}
	}
})();

// Precompute BFS Distance-Based Node Sizes (Main Connections only — NO shortcuts!):
//   - Eberron: Marketplace = Source (Tier 0, 20.5px); directly connected = Tier 1 (17.0px); Tier 2 (13.5px); Tier 3+ capped (10.2px).
//   - Continent / Plane transitions (Xen'drik → Khorvaire, Xen'drik → Shavarath, Faerun → Abyss, Faerun → Dread) grant a +1 size boost
//     (i.e. effective step stays at parent's tier instead of incrementing, clamped to >= 0 so Marketplace remains the max size!).
//   - Tier 2 Region Sources:
//       * Forgotten Realms: Eveningstar = Source (Tier 0)
//       * Oerth: Gatekeeper's Grove upgraded to Source (Tier 0) ONLY for itself and Oerth (Eberron neighbors still measure from Marketplace!)
//       * The Feywild: Wynwood Hall ("The Feywild") = Source (Tier 0)
//       * Domains of Dread: reached via plane crossing from Eveningstar (0 + 1 - 1 = Tier 0, capped at Marketplace max!)
const DDO_WORLD_ATLAS_TIER_RADII = [20.5, 17.0, 13.5, 10.2];
const DDO_WORLD_ATLAS_DISTANCE_MAP = new Map();
(function build_World_Atlas_Distance_Sizes()
{
	const run_Region_BFS = (source_ID, allowed_Regions, allow_Plane_Boost = true) =>
	{
		const reg_Set = new Set(allowed_Regions);
		const dist = new Map();
		const q = [];
		dist.set(source_ID, { raw: 0, eff: 0, source: source_ID, plane_Bumped: false });
		q.push(source_ID);
		while(q.length > 0)
		{
			// Pop minimum effective depth (0-1 BFS / Dijkstra over small graph)
			let best_Idx = 0;
			let best_Eff = dist.get(q[0]).eff;
			for(let i = 1; i < q.length; i++)
			{
				const e = dist.get(q[i]).eff;
				if(e < best_Eff) { best_Eff = e; best_Idx = i; }
			}
			const u = q.splice(best_Idx, 1)[0];
			const du = dist.get(u);
			const nu = DDO_WORLD_ATLAS_NODE_BY_ID.get(u);
			const nbrs = DDO_WORLD_ATLAS_MAIN_ADJ.get(u);
			if(!nu || !nbrs) { continue; }
			nbrs.forEach(v =>
			{
				const nv = DDO_WORLD_ATLAS_NODE_BY_ID.get(v);
				if(!nv || !reg_Set.has(nv.region)) { return; }
				const is_Plane_Cross = Boolean(allow_Plane_Boost && nu.plane && nv.plane && nu.plane !== nv.plane);
				const next_Raw = du.raw + 1;
				const normal_Next = Math.min(3, du.eff + 1);
				const next_Eff = is_Plane_Cross ? Math.max(0, normal_Next - 1) : normal_Next;
				const prev = dist.get(v);
				if(!prev || next_Eff < prev.eff || (next_Eff === prev.eff && next_Raw < prev.raw))
				{
					dist.set(v, { raw: next_Raw, eff: next_Eff, source: source_ID, plane_Bumped: is_Plane_Cross });
					q.push(v);
				}
			});
		}
		return dist;
	};

	// 1. Eberron measured strictly from Marketplace (with Khorvaire continent +1 and Shavarath plane +1 boosts!)
	const eb_Dist = run_Region_BFS("Marketplace", ["eberron"], true);
	eb_Dist.forEach((v, k) => DDO_WORLD_ATLAS_DISTANCE_MAP.set(k, v));

	// 2. Upgrade Gatekeeper's Grove to Source (Tier 0) ONLY for itself & Oerth (Oerth portals = Tier 1, Oerth wilds = Tier 2)
	DDO_WORLD_ATLAS_DISTANCE_MAP.set("Gatekeeper's Grove", { raw: 0, eff: 0, source: "Gatekeeper's Grove", plane_Bumped: false });
	const oe_Dist = run_Region_BFS("Gatekeeper's Grove", ["oerth"], false);
	oe_Dist.forEach((v, k) => { if(k !== "Gatekeeper's Grove") { DDO_WORLD_ATLAS_DISTANCE_MAP.set(k, v); } });

	// 3. The Feywild measured from Wynwood Hall ("The Feywild") = Source (Tier 0)
	const fe_Dist = run_Region_BFS("The Feywild", ["feywild"], true);
	fe_Dist.forEach((v, k) => DDO_WORLD_ATLAS_DISTANCE_MAP.set(k, v));

	// 4. Forgotten Realms + Domains of Dread measured from Eveningstar = Source (Tier 0)
	//    (Barovia & Lamordia get +1 plane boost capped at Tier 0; Demonweb gets +1 Abyss plane boost → Tier 2!)
	const fr_Dist = run_Region_BFS("Eveningstar", ["realms", "dread"], true);
	fr_Dist.forEach((v, k) => DDO_WORLD_ATLAS_DISTANCE_MAP.set(k, v));

	// 5. Special non-physical / floating hubs (Guild Airship & Teleport-only Portable Hole)
	DDO_WORLD_ATLAS_DISTANCE_MAP.set("__Guild_Airship__", { raw: 1, eff: 1, source: "Marketplace", plane_Bumped: false });
	DDO_WORLD_ATLAS_DISTANCE_MAP.set("The Portable Hole", { raw: 2, eff: 2, source: "Marketplace", plane_Bumped: false });

	// Populate tier & radius metadata directly on every node object for fast access
	for(let i = 0; i < DDO_WORLD_ATLAS_NODES.length; i++)
	{
		const n = DDO_WORLD_ATLAS_NODES[i];
		const info = DDO_WORLD_ATLAS_DISTANCE_MAP.get(n.id) || { raw: 3, eff: 3, source: "Marketplace", plane_Bumped: false };
		const capped_Tier = Math.max(0, Math.min(3, info.eff));
		n.size_Tier = capped_Tier;
		n.bfs_Raw_Depth = info.raw;
		n.bfs_Eff_Depth = info.eff;
		n.bfs_Source = info.source;
		n.plane_Bumped = Boolean(info.plane_Bumped);
		n.radius = DDO_WORLD_ATLAS_TIER_RADII[capped_Tier];
	}
})();

function get_World_Atlas_Node_Radius(node_Obj)
{
	if(!node_Obj) { return 13.5; }
	if(typeof node_Obj.radius === "number") { return node_Obj.radius; }
	const info = DDO_WORLD_ATLAS_DISTANCE_MAP.get(node_Obj.id);
	const tier = info ? Math.max(0, Math.min(3, info.eff)) : 2;
	return DDO_WORLD_ATLAS_TIER_RADII[tier];
}

// Precompute per-hub network membership list for fast badge rendering & hover cards
const DDO_WORLD_ATLAS_HUB_NETWORKS = new Map();
for(let ni = 0; ni < DDO_WORLD_ATLAS_NETWORKS.length; ni++)
{
	const net = DDO_WORLD_ATLAS_NETWORKS[ni];
	for(let mi = 0; mi < net.members.length; mi++)
	{
		const mem = net.members[mi];
		if(!DDO_WORLD_ATLAS_HUB_NETWORKS.has(mem.id)) { DDO_WORLD_ATLAS_HUB_NETWORKS.set(mem.id, []); }
		DDO_WORLD_ATLAS_HUB_NETWORKS.get(mem.id).push({
			key: net.key,
			label: net.label,
			short: net.short,
			color: net.color,
			kind: net.kind,
			role: mem.role || "",
			pack_Icon: mem.pack_Icon || "",
			one_Way: Boolean(mem.one_Way),
			note: mem.note || ""
		});
	}
}

// Shared-Door Multi-Quest Chain Bindings: maps sub-quests that share a single outdoor dungeon door or sub-zone gate
// onto their exact mapped door pin so Full-Cycle / Guide routes bind cleanly without dropping multi-quest chains!
const DDO_SHARED_DOOR_CHAIN_BINDINGS = {
	"Tangleroot Gorge": [
		{
			door_Name: "Assault on Splinterskull",
			chain_Label: "Splinterskull Fortress Chain (10 Quests)",
			quests: [
				"First Strike",
				"The Hobgoblins' Captives",
				"Yarkuch's War-plans",
				"Whisperdoom's Spawn",
				"The Deadly Package",
				"Doom of the Witch-doctor: The Way to Zulkash",
				"Doom of the Witch-doctor: Zulkash, Herald of Woe",
				"The Last Move: The Way to Yarkuch",
				"The Last Move: Yarkuch's Last Stand",
				"The Assault on Splinterskull",
				"Assault on Splinterskull"
			]
		}
	],
	"Sorrowdusk Isle": [
		{
			door_Name: "The Grey Moon's Den: Extermination",
			chain_Label: "Grey Moon's Den / Iron Mines Chain (5 Quests)",
			quests: [
				"The Iron Mines: Freeing Achka",
				"The Iron Mines: Justice for Grust",
				"The Grey Moon's Den: The Trollish Scourge",
				"The Grey Moon's Den: Extermination",
				"Grey Moon Waning"
			]
		},
		{
			door_Name: "The Cult of the Six",
			chain_Label: "Cult of the Six / Sorrowdusk Temple Chain (6 Quests)",
			quests: [
				"The Temple Outpost: Captives of the Cult",
				"The Temple Outpost: The Libram of the Six",
				"The Fane of the Six: Cleansing the Temple",
				"The Fane of the Six: Fall of the Prelate",
				"The Sanctum: Quench the Flames",
				"The Sanctum: Church of the Fury",
				"The Cult of the Six"
			]
		}
	],
	"Harbor": [
		{
			door_Name: "The Kobolds' Den: Clan Gnashtooth",
			chain_Label: "The Waterworks Chain (4 Quests)",
			quests: [
				"The Kobolds' Den: Clan Gnashtooth",
				"The Kobolds' Den: Rescuing Arlos",
				"Venn's Trail: Clan Tunnelworm",
				"Venn's Trail: Venn's Fate"
			]
		}
	],
	"Marketplace": [
		{
			door_Name: "The Friar's Niece",
			chain_Label: "The Catacombs Chain (7 Quests)",
			quests: [
				"The Friar's Niece",
				"Return to the Sanctuary",
				"The Old Archives",
				"The Crypt of Gerard Dryden",
				"Setting the Wards: The Lower Cathedral",
				"Setting the Wards: The Patriarchs' Crypt",
				"Endgame: Marguerite",
				"Endgame: The Archbishop's Fate"
			]
		},
		{
			door_Name: "The Sacred Helm",
			chain_Label: "The Seal of Shan-To-Kor (3 Quests)",
			quests: [
				"The Sacred Helm",
				"The Cloven-jaw Scourge: The Caverns of Shaagh",
				"The Halls of Shan-To-Kor"
			]
		}
	],
	"House Jorasco": [
		{
			door_Name: "The Mystery of Delera's Tomb",
			chain_Label: "Delera's Tomb Chain (5 Quests)",
			quests: [
				"The Mystery of Delera's Tomb",
				"The Missing Party",
				"Free Delera",
				"Return to Delera's Tomb",
				"Thrall of the Necromancer"
			]
		}
	],
	"House Deneith": [
		{
			door_Name: "The Depths of Darkness",
			chain_Label: "The Depths Chain (4 Quests)",
			quests: [
				"The Depths of Darkness",
				"The Depths of Despair",
				"The Depths of Discord",
				"The Depths of Doom"
			]
		}
	]
};

function find_Shared_Door_Binding_For_Quest(hub_Name, quest_Name)
{
	if(!hub_Name || !quest_Name || !DDO_SHARED_DOOR_CHAIN_BINDINGS[hub_Name]) { return null; }
	const q_LC = String(quest_Name).trim().toLowerCase();
	const list = DDO_SHARED_DOOR_CHAIN_BINDINGS[hub_Name];
	for(let i = 0; i < list.length; i++)
	{
		const b = list[i];
		if(b.quests.some(qn => qn.toLowerCase() === q_LC))
		{
			return b;
		}
	}
	return null;
}

function get_Shared_Door_Chain_For_Pin(hub_Name, pin_Name)
{
	if(!hub_Name || !pin_Name || !DDO_SHARED_DOOR_CHAIN_BINDINGS[hub_Name]) { return null; }
	const p_LC = String(pin_Name).trim().toLowerCase();
	const list = DDO_SHARED_DOOR_CHAIN_BINDINGS[hub_Name];
	return list.find(b => b.door_Name.toLowerCase() === p_LC) || null;
}

// Hubs with automated Multi-Z terrain NavGrids already analyzed
const DDO_NAVGRID_READY_HUBS = new Set([
	"Marketplace", "Harbor", "Eveningstar", "The Twelve",
	"House Jorasco", "House Phiarlan", "House Kundarak", "House Deneith", "House Cannith",
	"Korthos", "Sharn", "Lordsmarch Plaza", "Gatekeeper's Grove"
]);

function render_World_Atlas_Spell_Item_Icon_SVG(icon_Key, cx, cy, status = "available", scale = 1.0)
{
	// Custom miniature spell / item teleport icon for hover overlays, tooltips & Spell/Item TP network highlights
	const x = cx.toFixed(1), y = cy.toFixed(1);
	const sc = scale !== 1.0 ? (" scale(" + scale.toFixed(2) + ")") : "";
	const is_Avail = (status === "available");
	const is_Lvl = (status === "level_locked");
	const ring_Col = is_Avail ? "#38bdf8" : (is_Lvl ? "#f59e0b" : "#94a3b8");
	const bg_Fill = is_Avail ? "#0f172a" : "#1e293b";
	const dash = is_Avail ? "" : " stroke-dasharray = \"2.4 1.8\"";
	const fg_Op = is_Avail ? "1" : (is_Lvl ? "0.82" : "0.55");
	let glyph = "";
	switch(icon_Key)
	{
		case "d12": // Commemorative Stormreach D12 (glowing golden icosahedron/pentagon die)
			glyph = "<polygon points = \"0,-4.4 4.2,-1.3 2.6,3.8 -2.6,3.8 -4.2,-1.3\" fill = \"#fbbf24\" stroke = \"#fef3c7\" stroke-width = \"0.75\"/>"
				+ "<text x = \"0\" y = \"1.5\" font-size = \"4.4\" font-weight = \"900\" fill = \"#451a03\" text-anchor = \"middle\">12</text>";
			break;
		case "teleport": // Arcane Teleport Rune Spiral
			glyph = "<circle cx = \"0\" cy = \"0\" r = \"3.8\" fill = \"none\" stroke = \"#38bdf8\" stroke-width = \"1.2\"/>"
				+ "<path d = \"M 0,-3.6 L 0,3.6 M -3.6,0 L 3.6,0\" stroke = \"#bae6fd\" stroke-width = \"0.85\"/>"
				+ "<circle cx = \"0\" cy = \"0\" r = \"1.5\" fill = \"#e0f2fe\"/>";
			break;
		case "greater_tp": // Greater Teleport Twin Planar Starburst
			glyph = "<polygon points = \"0,-4.5 1.3,-1.3 4.5,0 1.3,1.3 0,4.5 -1.3,1.3 -4.5,0 -1.3,-1.3\" fill = \"#c084fc\" stroke = \"#fef08a\" stroke-width = \"0.65\"/>"
				+ "<circle cx = \"0\" cy = \"0\" r = \"1.2\" fill = \"#ffffff\"/>";
			break;
		case "passport": // Hall of Heroes Passport (winged crest + ribbon)
			glyph = "<rect x = \"-3.0\" y = \"-3.7\" width = \"6.0\" height = \"7.4\" rx = \"1.1\" fill = \"#b91c1c\" stroke = \"#fde047\" stroke-width = \"0.9\"/>"
				+ "<polygon points = \"0,-2.1 1.6,0 0,2.1 -1.6,0\" fill = \"#fef08a\"/>";
			break;
		case "key": // Key to Eveningstar
			glyph = "<circle cx = \"-1.9\" cy = \"0\" r = \"1.8\" fill = \"none\" stroke = \"#fde047\" stroke-width = \"1.25\"/>"
				+ "<path d = \"M -0.1,0 L 4.1,0 M 2.4,0 L 2.4,1.9 M 3.9,0 L 3.9,1.5\" fill = \"none\" stroke = \"#fde047\" stroke-width = \"1.2\" stroke-linecap = \"round\"/>";
			break;
		case "mist": // Bottle of Mist (Barovia)
			glyph = "<path d = \"M -1.1,-4.0 L 1.1,-4.0 L 1.1,-2.2 L 3.1,1.1 C 3.4,2.8 2.2,3.9 0,3.9 C -2.2,3.9 -3.4,2.8 -3.1,1.1 L -1.1,-2.2 Z\" fill = \"#a855f7\" stroke = \"#f5d0fe\" stroke-width = \"0.8\"/>"
				+ "<path d = \"M -1.6,1.4 Q 0,0.4 1.6,1.4\" fill = \"none\" stroke = \"#ffffff\" stroke-width = \"0.8\"/>";
			break;
		case "sharn": // Sharn Boarding Pass (twin spires golden ticket)
			glyph = "<rect x = \"-4.0\" y = \"-2.7\" width = \"8.0\" height = \"5.4\" rx = \"1.0\" fill = \"#f59e0b\" stroke = \"#fef3c7\" stroke-width = \"0.8\"/>"
				+ "<path d = \"M -2.2,1.6 L -1.2,-1.7 L -0.2,1.6 M 0.6,1.6 L 1.6,-1.7 L 2.6,1.6\" fill = \"none\" stroke = \"#451a03\" stroke-width = \"0.9\"/>";
			break;
		case "feywild": // Feywild Tuning Fork
			glyph = "<path d = \"M -1.7,-3.9 L -1.7,-0.4 A 1.7,1.7 0 0 0 1.7,-0.4 L 1.7,-3.9 M 0,1.3 L 0,4.1\" fill = \"none\" stroke = \"#f472b6\" stroke-width = \"1.35\" stroke-linecap = \"round\"/>";
			break;
		case "saltmarsh": // Saltmarsh Compass
			glyph = "<circle cx = \"0\" cy = \"0\" r = \"3.6\" fill = \"none\" stroke = \"#2dd4bf\" stroke-width = \"1.1\"/>"
				+ "<polygon points = \"0,-3.2 1.2,0 0,3.2 -1.2,0\" fill = \"#99f6e4\"/>";
			break;
		case "dread": // Isle of Dread Totem/Volcano
			glyph = "<polygon points = \"0,-3.8 3.8,3.2 -3.8,3.2\" fill = \"#ea580c\" stroke = \"#fed7aa\" stroke-width = \"0.8\"/>"
				+ "<circle cx = \"0\" cy = \"-3.0\" r = \"1.1\" fill = \"#fde047\"/>";
			break;
		case "morgrave": // Morgrave / Vecna Tome
			glyph = "<rect x = \"-3.2\" y = \"-3.6\" width = \"6.4\" height = \"7.2\" rx = \"0.9\" fill = \"#6d28d9\" stroke = \"#ddd6fe\" stroke-width = \"0.8\"/>"
				+ "<path d = \"M -1.6,-1.0 L 1.6,-1.0 M -1.6,1.1 L 1.6,1.1\" stroke = \"#fde047\" stroke-width = \"0.95\"/>";
			break;
		case "myth_drannor": // Myth Drannor Elven Star
			glyph = "<polygon points = \"0,-4.2 1.2,-1.2 4.2,-1.2 1.8,0.8 2.7,3.8 0,2.0 -2.7,3.8 -1.8,0.8 -4.2,-1.2 -1.2,-1.2\" fill = \"#34d399\" stroke = \"#ecfdf5\" stroke-width = \"0.65\"/>";
			break;
		case "lamordia": // Lamordia Frost-Lightning Vial
			glyph = "<polygon points = \"0.7,-4.0 -2.3,0.4 0.2,0.4 -0.8,4.0 2.5,-0.5 0.0,-0.5\" fill = \"#67e8f9\" stroke = \"#ffffff\" stroke-width = \"0.6\"/>";
			break;
		case "darklake": // Darklake Underdark Crystal
			glyph = "<polygon points = \"0,-4.2 3.1,-0.8 1.9,3.8 -1.9,3.8 -3.1,-0.8\" fill = \"#818cf8\" stroke = \"#e0e7ff\" stroke-width = \"0.8\"/>";
			break;
		default:
			glyph = "<circle cx = \"0\" cy = \"0\" r = \"3.2\" fill = \"none\" stroke = \"#818cf8\" stroke-width = \"1.3\"/><circle cx = \"0\" cy = \"0\" r = \"1.2\" fill = \"#e0e7ff\"/>";
			break;
	}
	let lock_Pip = "";
	if(!is_Avail)
	{
		const pip_Col = is_Lvl ? "#f59e0b" : "#ef4444";
		lock_Pip = "<g transform = \"translate(4.5,4.2)\">"
			+ "<circle cx = \"0\" cy = \"0\" r = \"3.1\" fill = \"#0f172a\" stroke = \"" + pip_Col + "\" stroke-width = \"0.9\"/>"
			+ (is_Lvl
				? "<path d = \"M 0,-1.5 L 0,0.2 L 1.2,1.0\" fill = \"none\" stroke = \"#fde047\" stroke-width = \"1.0\" stroke-linecap = \"round\"/>"
				: "<rect x = \"-1.5\" y = \"-0.3\" width = \"3.0\" height = \"2.2\" rx = \"0.5\" fill = \"#fca5a5\"/><path d = \"M -1.0,-0.3 L -1.0,-1.1 A 1.0,1.0 0 0 1 1.0,-1.1 L 1.0,-0.3\" fill = \"none\" stroke = \"#fca5a5\" stroke-width = \"0.85\"/>")
			+ "</g>";
	}
	return "<g class = \"hm_Atlas_TP_Icon" + (is_Avail ? " is_Owned" : (is_Lvl ? " is_Lvl_Locked" : " is_Unowned")) + "\" transform = \"translate(" + x + "," + y + ")" + sc + "\" pointer-events = \"none\">"
		+ "<circle cx = \"0\" cy = \"0\" r = \"6.2\" fill = \"" + bg_Fill + "\" stroke = \"" + ring_Col + "\" stroke-width = \"1.25\"" + dash + "/>"
		+ "<g opacity = \"" + fg_Op + "\">" + glyph + "</g>"
		+ lock_Pip + "</g>";
}

function render_World_Atlas_Network_Badge_SVG(net_Kind, color, cx, cy, is_One_Way = false, scale = 1.0, opts = null)
{
	// Compact high-contrast miniature network badge for Atlas nodes & interactive legend:
	// - teleporter: faceted ice-blue Stormreach Teleporter crystal globe
	// - airship: emerald Airship Spire Tower (for boarding docks) OR destination pack-specific icon (for 1-way Farshifter drop-offs)
	// - shavarath: fiery crimson Devils of Shavarath horned fiend crest
	// - hidden: emerald hidden-path compass diamond
	// - spell_tp: indigo-cobalt Spell/Item Teleport ring (or locked/unowned dashed ring + padlock)
	// - npc: colored NPC person silhouette
	const x = cx.toFixed(1), y = cy.toFixed(1);
	const sc = scale !== 1.0 ? (" scale(" + scale.toFixed(2) + ")") : "";
	const tp_Status = (opts && opts.tp_Status) ? opts.tp_Status : "available";
	const role = (opts && opts.role) ? opts.role : "";
	const pack_Icon = (opts && opts.pack_Icon) ? opts.pack_Icon : "";
	const is_Locked = (tp_Status === "unowned" || tp_Status === "level_locked");
	const stroke_Col = is_Locked ? (tp_Status === "level_locked" ? "#f59e0b" : "#94a3b8") : color;
	const dash_Attr = is_Locked ? " stroke-dasharray = \"2.2 1.6\"" : "";
	let inner = "<circle cx = \"0\" cy = \"0\" r = \"5.6\" fill = \"#0f172a\" stroke = \"" + stroke_Col + "\" stroke-width = \"1.15\"" + dash_Attr + "/>";

	if(net_Kind === "teleporter")
	{
		inner += "<circle cx = \"0\" cy = \"0\" r = \"3.5\" fill = \"#38bdf8\"/>"
			+ "<polygon points = \"-2.2,-1.6 1.0,-2.8 2.6,-0.2 0.2,2.2 -2.3,1.0\" fill = \"#e0f2fe\"/>"
			+ "<circle cx = \"-0.9\" cy = \"-0.9\" r = \"0.9\" fill = \"#ffffff\"/>";
	}
	else if(net_Kind === "airship")
	{
		if(is_One_Way && pack_Icon)
		{
			// Pack/destination-specific miniature drop-off emblem (Gianthold, Sands, Orchard, Meridia, Restless, Reaver's, Amrath)
			if(pack_Icon === "pyramid")
			{
				inner += "<polygon points = \"0,-3.3 3.4,2.8 -3.4,2.8\" fill = \"#fbbf24\" stroke = \"#fef3c7\" stroke-width = \"0.65\"/>";
			}
			else if(pack_Icon === "crypt")
			{
				inner += "<path d = \"M 0,-3.4 L 0,3.3 M -2.7,-1.0 L 2.7,-1.0\" stroke = \"#c084fc\" stroke-width = \"1.45\" stroke-linecap = \"round\"/>";
			}
			else if(pack_Icon === "portal")
			{
				inner += "<circle cx = \"0\" cy = \"0\" r = \"3.1\" fill = \"none\" stroke = \"#34d399\" stroke-width = \"1.3\"/><circle cx = \"0\" cy = \"0\" r = \"1.2\" fill = \"#d1fae5\"/>";
			}
			else if(pack_Icon === "ship")
			{
				inner += "<path d = \"M -3.2,1.2 L 3.2,1.2 L 2.0,3.1 L -2.0,3.1 Z M 0,1.2 L 0,-3.3 L 2.6,-0.5 Z\" fill = \"#38bdf8\" stroke = \"#e0f2fe\" stroke-width = \"0.55\"/>";
			}
			else if(pack_Icon === "shavarath")
			{
				inner += "<path d = \"M -3.2,-2.9 C -2.8,-0.2 -1.4,0.2 0,-0.4 C 1.4,0.2 2.8,-0.2 3.2,-2.9 C 2.4,-1.0 1.4,-1.0 0,-1.8 C -1.4,-1.0 -2.4,-1.0 -3.2,-2.9 Z\" fill = \"#f87171\"/>"
					+ "<polygon points = \"-2.1,0.4 2.1,0.4 0,3.5\" fill = \"#ef4444\"/>";
			}
			else // crag (Gianthold / Reaver's Refuge)
			{
				inner += "<polygon points = \"-3.5,2.9 -0.8,-3.1 1.0,0.4 2.2,-1.5 3.6,2.9\" fill = \"#4ade80\" stroke = \"#dcfce7\" stroke-width = \"0.55\"/>";
			}
		}
		else
		{
			// Crisp Orange-Gold Airship Boarding Spire Tower icon (cyan tint when board_only)!
			const tw_Fill = (role === "board_only") ? "#06b6d4" : "#f59e0b";
			const tw_Stroke = (role === "board_only") ? "#cffafe" : "#fef3c7";
			inner += "<path d = \"M -2.5,3.4 L -1.3,-2.5 L 0,-3.9 L 1.3,-2.5 L 2.5,3.4 Z\" fill = \"" + tw_Fill + "\" stroke = \"" + tw_Stroke + "\" stroke-width = \"0.6\"/>"
				+ "<path d = \"M -3.3,-0.6 L 3.3,-0.6\" stroke = \"" + tw_Stroke + "\" stroke-width = \"1.0\" stroke-linecap = \"round\"/>";
			if(role === "board_only")
			{
				// Tiny upward boarding arrow pip (can board Airship here, no direct Captain drop-off)
				inner += "<g transform = \"translate(4.2,-4.0)\"><circle cx = \"0\" cy = \"0\" r = \"2.8\" fill = \"#0f172a\" stroke = \"#22d3ee\" stroke-width = \"0.8\"/>"
					+ "<path d = \"M 0,1.4 L 0,-1.5 M -1.2,-0.3 L 0,-1.6 L 1.2,-0.3\" fill = \"none\" stroke = \"#a5f3fc\" stroke-width = \"0.95\" stroke-linecap = \"round\"/></g>";
			}
		}
	}
	else if(net_Kind === "shavarath")
	{
		// Devils of Shavarath horned devil-helm / planar-blade crest
		inner += "<path d = \"M -3.5,-3.1 C -3.0,-0.3 -1.5,0.2 0,-0.5 C 1.5,0.2 3.0,-0.3 3.5,-3.1 C 2.5,-1.0 1.4,-1.0 0,-2.0 C -1.4,-1.0 -2.5,-1.0 -3.5,-3.1 Z\" fill = \"#fca5a5\"/>"
			+ "<polygon points = \"-2.4,0.2 2.4,0.2 0,3.8\" fill = \"#ef4444\" stroke = \"#fecaca\" stroke-width = \"0.55\"/>"
			+ "<circle cx = \"-0.9\" cy = \"1.2\" r = \"0.55\" fill = \"#fef08a\"/><circle cx = \"0.9\" cy = \"1.2\" r = \"0.55\" fill = \"#fef08a\"/>";
	}
	else if(net_Kind === "hidden")
	{
		// Shortcuts compass/portal diamond in vibrant teleport-purple
		inner += "<polygon points = \"0,-3.7 3.5,0 0,3.7 -3.5,0\" fill = \"none\" stroke = \"#c084fc\" stroke-width = \"1.2\"/>"
			+ "<circle cx = \"0\" cy = \"0\" r = \"1.35\" fill = \"#f3e8ff\"/>";
	}
	else if(net_Kind === "spell_tp")
	{
		inner += "<circle cx = \"0\" cy = \"0\" r = \"3.3\" fill = \"none\" stroke = \"" + (is_Locked ? stroke_Col : "#818cf8") + "\" stroke-width = \"1.35\" opacity = \"" + (is_Locked ? "0.65" : "1") + "\"/>"
			+ "<circle cx = \"0\" cy = \"0\" r = \"1.2\" fill = \"" + (is_Locked ? "#cbd5e1" : "#e0e7ff") + "\"/>";
		if(is_Locked)
		{
			const l_Col = tp_Status === "level_locked" ? "#f59e0b" : "#ef4444";
			inner += "<g transform = \"translate(4.2,4.0)\"><circle cx = \"0\" cy = \"0\" r = \"2.9\" fill = \"#0f172a\" stroke = \"" + l_Col + "\" stroke-width = \"0.85\"/>"
				+ (tp_Status === "level_locked"
					? "<path d = \"M 0,-1.3 L 0,0.2 L 1.1,0.9\" fill = \"none\" stroke = \"#fde047\" stroke-width = \"0.9\" stroke-linecap = \"round\"/>"
					: "<rect x = \"-1.3\" y = \"-0.2\" width = \"2.6\" height = \"1.9\" rx = \"0.4\" fill = \"#fca5a5\"/><path d = \"M -0.8,-0.2 L -0.8,-0.9 A 0.8,0.8 0 0 1 0.8,-0.9 L 0.8,-0.2\" fill = \"none\" stroke = \"#fca5a5\" stroke-width = \"0.8\"/>")
				+ "</g>";
		}
	}
	else
	{
		// Colored NPC person icon (head + curved shoulders)
		inner += "<circle cx = \"0\" cy = \"-1.9\" r = \"1.75\" fill = \"" + color + "\"/>"
			+ "<path d = \"M -3.1,3.3 C -3.1,0.7 3.1,0.7 3.1,3.3 Z\" fill = \"" + color + "\"/>";
	}
	return "<g class = \"hm_Atlas_Net_Badge" + (is_One_Way ? " is_One_Way" : "") + (is_Locked ? " is_Locked" : "") + "\" transform = \"translate(" + x + "," + y + ")" + sc + "\" pointer-events = \"none\">" + inner + "</g>";
}

function render_World_Atlas_Cartography_Backdrop_SVG()
{
	// Clean, clutter-free graph framing aligned to the 1920x1060 5-Realm World Atlas 4.0 layout:
	// - KHORVAIRE (NW inside Eberron: Sharn, Cliffside Docks, The Cogs, Alcorin's Forge, Morgrave Lower Quad & Upper Commons)
	// - XEN'DRIK (main Eberron landmass enclosing Stormreach, Xen'drik wilds, Southern Coast & Vale, stepping cleanly around Khorvaire & Shavarath)
	// - STORMREACH (nested inner city guide frame inside Xen'drik)
	// - SHAVARATH (distinct fiery planar border framing Amrath, Devil Battlefield & Tower Cave)
	const xendrik_Path = "M 358,28 L 1320,28 Q 1328,28 1328,36 L 1328,780 Q 1328,788 1320,788 "
		+ "L 538,788 Q 530,788 530,780 L 530,620 Q 530,612 522,612 L 298,612 Q 290,612 290,620 L 290,780 Q 290,788 282,788 "
		+ "L 34,788 Q 26,788 26,780 L 26,258 Q 26,250 34,250 L 342,250 Q 350,250 350,242 L 350,36 Q 350,28 358,28 Z";
	return "<g class = \"hm_Atlas_Decor\" pointer-events = \"none\">"
		+ "<rect class = \"hm_Atlas_Frame\" x = \"5\" y = \"5\" width = \"1910\" height = \"1050\" rx = \"14\"/>"
		// Khorvaire sub-area frame (NW Eberron)
		+ "<rect class = \"hm_Atlas_Subzone\" x = \"24\" y = \"38\" width = \"318\" height = \"204\" rx = \"9\"/>"
		+ "<text class = \"hm_Atlas_Subzone_Label\" x = \"34\" y = \"53\">KHORVAIRE</text>"
		// Xen'drik main Eberron sub-area frame wrapping Stormreach, Expeditions, Coast & Vale
		+ "<path class = \"hm_Atlas_Xendrik_Zone\" d = \"" + xendrik_Path + "\"/>"
		+ "<text class = \"hm_Atlas_Subzone_Label is_Xendrik\" x = \"1068\" y = \"43\" text-anchor = \"middle\">XEN&#39;DRIK</text>"
		// Stormreach inner city frame inside Xen'drik (cleanly contains Stormreach city wards & undercity quests)
		+ "<rect class = \"hm_Atlas_Subzone\" x = \"466\" y = \"122\" width = \"632\" height = \"466\" rx = \"10\"/>"
		+ "<text class = \"hm_Atlas_Subzone_Label is_Stormreach\" x = \"812\" y = \"138\" text-anchor = \"middle\">STORMREACH</text>"
		// Distinct Shavarath planar border framing Amrath, Devil Battlefield & Tower Cave inside Eberron
		+ "<g class = \"hm_Atlas_Shavarath_Frame\">"
		+ "<rect class = \"hm_Atlas_Shavarath_Box\" x = \"296\" y = \"620\" width = \"228\" height = \"166\" rx = \"10\"/>"
		+ "<path class = \"hm_Atlas_Shavarath_Corners\" d = \"M 300,632 L 300,624 L 308,624 M 512,624 L 520,624 L 520,632 M 300,774 L 300,782 L 308,782 M 512,782 L 520,782 L 520,774\"/>"
		+ "<text class = \"hm_Atlas_Shavarath_Label\" x = \"410\" y = \"635\">SHAVARATH</text>"
		+ "</g>"
		// Hairline divider separating Cormyr surface (incl. Myth Drannor) from the Underdark inside Forgotten Realms
		+ "<line class = \"hm_Atlas_Subzone_Line\" x1 = \"1372\" y1 = \"758\" x2 = \"1892\" y2 = \"758\"/>"
		+ "<text class = \"hm_Atlas_Subzone_Label\" x = \"1376\" y = \"773\">THE UNDERDARK</text>"
		+ "</g>";
}

function render_World_Atlas_Landmark_SVG(icon_Type, cx, cy, node_ID = "", node_Radius = 15.0)
{
	// Supports future user-provided high-res landmark sprites in Images/AtlasLandmarks/
	const sprite_URL = (node_ID && DDO_WORLD_ATLAS_LANDMARK_SPRITES[node_ID]) || DDO_WORLD_ATLAS_LANDMARK_SPRITES[icon_Type] || "";
	const sc = Math.max(0.66, Math.min(1.36, Number(node_Radius || 15.0) / 14.5));
	if(sprite_URL)
	{
		const sz = (22 * sc).toFixed(1);
		return "<image class = \"hm_Atlas_Sprite\" href = \"" + sprite_URL + "\" x = \"" + (cx - sz / 2).toFixed(1) + "\" y = \"" + (cy - sz / 2).toFixed(1) + "\" width = \"" + sz + "\" height = \"" + sz + "\" preserveAspectRatio = \"xMidYMid meet\"/>";
	}
	// Compact recognizable landmark emblems centered at (0, 0) and scaled proportionally to node radius!
	let inner = "";
	switch(icon_Type)
	{
		case "tent": // Marketplace Bazaar Tent
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -7,5 L 0,-6 L 7,5 Z M 0,-6 L 0,5\"/>";
			break;
		case "beacon": // Stormreach Beacon / Lighthouse
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -3.5,6 L -2,-4 L 2,-4 L 3.5,6 Z M -6,-5 L 6,-5\"/>";
			break;
		case "airship": // Guild Airship
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -7,1 Q 0,-6 7,1 L 4,4.5 L -4,4.5 Z\"/>";
			break;
		case "shield": // House Deneith / Borderlands
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -5.5,-5 L 5.5,-5 L 5,1 L 0,6.5 L -5,1 Z\"/>";
			break;
		case "mask": // House Phiarlan
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -6,-4 Q 0,-7 6,-4 Q 5,5 0,6 Q -5,5 -6,-4 Z\"/>";
			break;
		case "chalice": // House Jorasco
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -5,-5 L 5,-5 Q 4,1 0,1.5 Q -4,1 -5,-5 M 0,1.5 L 0,5.5 M -3.5,5.5 L 3.5,5.5\"/>";
			break;
		case "vault": // House Kundarak Vault Arch
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -5.5,5 L -5.5,-1 A 5.5,5.5 0 0 1 5.5,-1 L 5.5,5 Z\"/>";
			break;
		case "cog": // House Cannith / The Cogs
			inner = "<circle class = \"hm_Atlas_Glyph\" cx = \"0\" cy = \"0\" r = \"4.8\" stroke-dasharray = \"3 2\"/>";
			break;
		case "obelisk": // The Twelve
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M 0,-6.5 L 3.5,-2 L 3,6 L -3,6 L -3.5,-2 Z\"/>";
			break;
		case "sharn": // Sharn Twin Spires + Skybridge
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -6,6 L -4,-6 L -2,6 M 2,6 L 4,-6 L 6,6 M -4,0 L 4,0\"/>";
			break;
		case "tree": // Eveningstar / Forests
		case "grove":
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M 0,-6.5 L 5.5,2 L -5.5,2 Z M 0,2 L 0,6\"/>";
			break;
		case "castle": // Barovia / Lamordia / Wheloon
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -6,5.5 L -6,-4 L -3,-4 L -3,-1 L 3,-1 L 3,-4 L 6,-4 L 6,5.5 Z\"/>";
			break;
		case "ship": // Sea / Saltmarsh / 3BC
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -6.5,2 L 6.5,2 L 4,5.5 L -4,5.5 Z M 0,2 L 0,-6 L 5,-1 Z\"/>";
			break;
		case "pyramid": // Sands
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M 0,-5.5 L 6.5,5 L -6.5,5 Z\"/>";
			break;
		case "fey": // Feywild crescent
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M 2,-5.5 A 5.5,5.5 0 1 0 2,5.5 A 4,4 0 1 1 2,-5.5 Z\"/>";
			break;
		case "crypt": // Necropolis / Orchard / Catacombs
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M 0,-6 L 0,6 M -4.5,-2 L 4.5,-2\"/>";
			break;
		case "portal": // Hall of Heroes / Meridia / Demonweb
			inner = "<circle class = \"hm_Atlas_Glyph\" cx = \"0\" cy = \"0\" r = \"5\"/><circle class = \"hm_Atlas_Glyph\" cx = \"0\" cy = \"0\" r = \"2\"/>";
			break;
		case "shavarath": // Shavarath (Amrath) horned fiend crest
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -6,-5 Q -3.5,-1 0,-2 Q 3.5,-1 6,-5 M -4.2,-1 L 0,6.2 L 4.2,-1 Z\"/>";
			break;
		case "quest": // Quest-to-Quest Dungeon Hub (crossed archway / dungeon blade)
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -5,-5 L 5,5 M 5,-5 L -5,5 M -5.5,2.5 L -2.5,5.5 M 5.5,2.5 L 2.5,5.5\"/>";
			break;
		default: // Mountain / Crag / Cavern / Arch / Spire
			inner = "<path class = \"hm_Atlas_Glyph\" d = \"M -6,5 L -1.5,-5 L 2,1 L 4,-2 L 6.5,5 Z\"/>";
			break;
	}
	return "<g transform = \"translate(" + cx.toFixed(1) + "," + cy.toFixed(1) + ") scale(" + sc.toFixed(2) + ")\" pointer-events = \"none\">" + inner + "</g>";
}

