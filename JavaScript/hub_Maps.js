/* Interactive Hub Maps Data, Calibrated Quest/Portal Coordinates & Obstacle-Aware Road Waypoint Router */

const DDO_HUB_MAP_DATA = {
	"Marketplace": {
		id: "Marketplace",
		label: "The Marketplace",
		image: "Images/Maps/marketplace.jpg",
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
			{ key: "__Teleport__",        label: "Teleport Spawn",                          u: 371.7, v: 347.9, z: 1, kind: "teleport"   },
			{ key: "__Teleporter__",      label: "Marketplace (North) Teleporter",          u: 389.0, v: 200.8, disp_U: 388.9, disp_V: 201.1, kind: "teleporter" },
			{ key: "__Teleporter_South__",label: "Marketplace South Teleporter (1-way · Harbor Gate)", u: 410.0, v: 563.8, disp_U: 409.8, disp_V: 564.0, kind: "teleporter", arrival_Only: true },
			{ key: "__Guild_Airship__",   label: "Airship Tower",                           u: 401.6, v: 154.1, disp_U: 401.8, disp_V: 154.6, kind: "airship"    },
			{ key: "Harbor",              label: "Harbor",                u: 410.0, v: 563.8, disp_U: 409.8, disp_V: 564.0, kind: "hub"        },
			{ key: "The Twelve",          label: "The Twelve",            u: 201.0, v: 531.8, disp_U: 200.8, disp_V: 532.2, kind: "hub"        },
			{ key: "Lordsmarch Plaza",    label: "Lordsmarch Plaza",      u: 182.0, v: 471.8, disp_U: 181.8, disp_V: 471.8, kind: "hub"        },
			{ key: "Lordsmarch Bank",     label: "Lordsmarch Bank",       u: 194.8, v: 349.7, kind: "hub"        },
			{ key: "House Phiarlan",      label: "House Phiarlan",        u: 206.0, v: 182.8, disp_U: 205.9, disp_V: 183.0, kind: "hub"        },
			{ key: "House Jorasco",       label: "House Jorasco",         u: 498.6, v: 223.7, kind: "hub"        },
			{ key: "House Kundarak",      label: "House Kundarak",        u: 573.1, v: 271.2, kind: "hub"        },
			{ key: "House Deneith",       label: "House Deneith",         u: 315.0, v: 118.8, disp_U: 315.0, disp_V: 119.0, kind: "hub"        },
			{ key: "Hall of Heroes",      label: "Hall of Heroes",        u: 309.0, v: 335.8, disp_U: 309.0, disp_V: 335.8, kind: "hub"        },
			{ key: "The Catacombs",       label: "The Catacombs",         u: 676.0, v: 306.8, disp_U: 675.8, disp_V: 307.2, kind: "hub"        },
			{ key: "House Cannith",       label: "House Cannith",         u: 680.0, v: 384.8, disp_U: 679.8, disp_V: 384.8, kind: "hub"        },
			{ key: "Steam Tunnels",       label: "Steam Tunnels",         u: 558.2, v: 511.6, disp_U: 564.1, disp_V: 504.2, kind: "wilderness" },
			{ key: "The Subterrane",      label: "The Subterrane",        u: 434.0, v: 349.8, disp_U: 434.0, disp_V: 349.8, z: 1, kind: "wilderness" },
			{ key: "Searing Heights",     label: "Searing Heights",       u: 261.2, v: 557.5, disp_U: 263.9, disp_V: 545.8, kind: "wilderness" },
			{ key: "Gianthold",           label: "Gianthold",             u: 232.5, v: 401.6, kind: "hub"        },
			{ key: "Sands of Menechtarun",label: "Sands of Menechtarun",  u: 341.3, v: 177.1, kind: "hub"        },
			{ key: "Restless Isles",      label: "Restless Isles",        u: 374.5, v: 232.1, disp_U: 373.8, disp_V: 238.2, kind: "hub"        },
			{ key: "Reaver's Refuge",     label: "Reaver's Refuge",       u: 391.2, v: 141.5, kind: "hub"        }
		],
		pois: [
			{ name: "Marketplace Bank & Mailbox",     category: "Bank",      u: 185.0, v: 353.0, r: 12, detail: "Kundarak Bank branch, Shared Bank & Mailbox (right beside Lordsmarch Bank entrance)." },
			{ name: "Stone of Change (Crafting)",     category: "Crafting",  u: 204.0, v: 323.0, r: 10, detail: "Altar of Change — bind & attune items, Force/Adamantine rituals, and basic crafting." },
			{ name: "Bank Patron Agent",              category: "Patron",    u: 194.0, v: 341.0, r: 9,  detail: "Patron representative near the Marketplace Bank plaza." },
			{ name: "Coin Lords Patron Agent",        category: "Patron",    u: 248.0, v: 421.0, r: 10, detail: "Montague Goudreau — Coin Lords Favor rewards (extra Inventory Tabs & Finishing School)." },
			{ name: "Silver Flame Patron Agent",      category: "Patron",    u: 613.0, v: 337.0, r: 11, detail: "Silver Flame Favor rewards & vendors inside the Catacombs courtyard." },
			{ name: "Marketplace Auctioneer",         category: "Auction",   u: 396.0, v: 252.0, r: 11, detail: "Auction House & Astral Shard Exchange right beside the Stormreach Teleporter." },
			{ name: "Bazaar Tent Vendors",            category: "Shops",     u: 436.0, v: 365.0, r: 18, detail: "Potions, Arcane/Divine Scrolls (levels 1–4), Wands, Spell Components, Arrows & Repairs." },
			{ name: "Pawn Shop Brokers",              category: "Shops",     u: 425.0, v: 465.0, r: 20, detail: "Weapons, Armor, Clothing & Jewelry Pawn Brokers — buy/sell high-value random loot." },
			{ name: "Hireling Vendors (L1–L20)",      category: "Hirelings", u: 485.0, v: 476.0, r: 18, detail: "Contract vendors for Heroic Hirelings (Clerics, Fighters, Wizards, Rogues, Favored Souls, etc.)." },
			{ name: "Class Trainers Plaza",           category: "Trainers",  u: 418.0, v: 530.0, r: 24, detail: "All Heroic Class Trainers (Fighter, Wizard, Cleric, Rogue, Paladin, Ranger, Barbarian, Bard, Monk, Sorcerer, FvS, Artificer, Druid, Warlock, Alchemist)." },
			{ name: "The Phoenix Tavern",             category: "Tavern",    u: 550.0, v: 449.0, r: 11, detail: "Rest, Tavern Food/Drink, Spirit Binder & tavern vendor on the SE plaza." },
			{ name: "Lockania (Mark of the Dragon)",  category: "Quest NPC", u: 329.0, v: 240.0, r: 11, detail: "Special Dragonmark feat quest giver & entrance (grants access to Dragonmark feats)." },
			{ name: "North & NW Collectable Traders", category: "Traders",   u: 246.0, v: 196.0, r: 14, detail: "Collectable turn-in NPCs & specialty traders along the NW Bazaar ramp." },
			{ name: "Bazaar North Traders",           category: "Traders",   u: 360.0, v: 175.0, r: 14, detail: "Guild/Specialty traders & quest givers north of the central Bazaar." },
			{ name: "Heroic Hound of Xoriat Giver",   category: "Raid NPC",  u: 435.0, v: 335.0, r: 9,  detail: "Quest giver for Heroic Hound of Xoriat (L18). Actual raid entrance requires traversing deep into The Subterrane." }
		],
		quests: [
			{ name: "Come Out and Slay",               u: 247.0, v: 160.0, disp_U: 245.6, disp_V: 160.6, kind: "door" },
			{ name: "The Bookbinder Rescue",           u: 184.0, v: 228.0, disp_U: 183.3, disp_V: 228.0, kind: "door" },
			{ name: "The Stormreaver Fresco",          u: 178.0, v: 315.0, disp_U: 177.2, disp_V: 315.0, kind: "door" },
			{ name: "Repossession",                    u: 333.0, v: 326.0, disp_U: 332.4, disp_V: 326.0, kind: "door" },
			{ name: "Freshen The Air",                 u: 511.4, v: 366.0, disp_U: 511.3, disp_V: 365.7, kind: "door" },
			{ name: "Dirty Laundry",                   u: 351.0, v: 380.0, disp_U: 350.4, disp_V: 380.0, kind: "door" },
			{ name: "Redfang the Unruled",             u: 537.0, v: 386.0, disp_U: 535.7, disp_V: 386.2, kind: "door" },
			{ name: "The Swiped Signet",               u: 336.0, v: 400.0, disp_U: 335.4, disp_V: 399.9, kind: "door" },
			{ name: "The Sane Asylum",                 u: 126.0, v: 406.0, disp_U: 125.4, disp_V: 405.8, kind: "door" },
			{ name: "Missing in Action",               u: 584.0, v: 485.0, disp_U: 583.4, disp_V: 485.0, kind: "door" },
			{ name: "Stand Your Ground",               u: 305.0, v: 486.0, disp_U: 303.9, disp_V: 485.3, kind: "door" },
			{ name: "Devil Assault",                   u: 347.0, v: 487.0, disp_U: 346.5, disp_V: 486.6, kind: "door" },
			{ name: "The Sunken Sewer",                u: 569.0, v: 490.0, disp_U: 568.2, disp_V: 489.9, kind: "door" },
			{ name: "The Covered Culvert",             u: 559.0, v: 495.5, disp_U: 558.7, disp_V: 496.9, kind: "npc" },
			{ name: "Proof is in the Poison",          u: 348.0, v: 523.0, disp_U: 347.2, disp_V: 522.9, kind: "door" },
			{ name: "The Chronoscope",                 u: 387.0, v: 137.0, disp_U: 387.3, disp_V: 137.1, kind: "raid_npc" },
			{ name: "The Chronoscope (Legendary)",     u: 372.0, v: 151.0, disp_U: 371.6, disp_V: 150.7, kind: "raid_npc" },
			{ name: "Legendary Vision of Destruction", u: 422.0, v: 305.0, disp_U: 421.1, disp_V: 304.8, z: 1, kind: "raid_npc" },
			{ name: "A Vision of Destruction",         u: 408.0, v: 308.0, disp_U: 407.6, disp_V: 307.6, z: 1, kind: "raid_npc" },
			{ name: "Legendary Hound of Xoriat",       u: 442.0, v: 335.0, disp_U: 441.0, disp_V: 334.0, z: 1, kind: "raid_npc" },
			{ name: "Gladewatch Outpost Defense",      u: 301.5, v: 141.0, kind: "npc" },
			{ name: "Archer Point Defense",            u: 327.5, v: 145.0, kind: "npc" },
			{ name: "Catastrophe",                     u: 230.5, v: 197.0, disp_U: 230.2, disp_V: 194.5, kind: "npc" },
			{ name: "The Newcomers",                   u: 241.0, v: 439.5, kind: "npc" },
			{ name: "Riding the Storm Out",            u: 249.0, v: 440.5, kind: "raid_npc" },
			{ name: "Killing Time",                    u: 255.0, v: 438.5, kind: "raid_npc" },
			{ name: "Black and Blue",                  u: 261.0, v: 438.5, kind: "npc" },
			{ name: "Tower of Frost",                  u: 251.0, v: 450.0, kind: "npc" }
		],
		// Auto-generated multi-Z weighted terrain grid (Scripts/analyze_hub_terrain.ps1, 10px cells = ~5.1m/cell, 1,724 Z-expanded walkable/jumpable nodes)
		// Codes: '.' blocked tall wall/perimeter, 'o' open Z=0, 'r' wall-buffer Z=0, 'w' water Z=0, 'b' raised Z=1 platform, 'u' overpass Z=1 + underpass Z=0, 's' two-way stairs Z=0<->Z=1, 'j' jumpable low roof/terrace Z=1
		navGrid: {
			cellSize: 10,
			cols: 81,
			rows: 70,
			grid: [
				".................................................................................",
				".................................................................................",
				".................................................................................",
				".................................................................................",
				".................................................................................",
				".................................................................................",
				".................................................................................",
				".................................................................................",
				".................................................................................",
				"............................rr..rrr.r..rrr.......................................",
				"...........................roorrooorr...ror......................................",
				"...........................roooooooor..roor......................................",
				"...........................rrrooorrrorroooor.....................................",
				"..............................ror...rooooooor....................................",
				".............................rroor..rooooooor....................................",
				"...................rrrrrrrr....ror.roooooorrrr...................................",
				"...................roooooor...roooroooooor.......................................",
				"...................roooooor..rooorojoooor........................................",
				"..................rooooooor...ror.rjjoooorrrrrr..................................",
				"..................roooooooorr..rr..roooooor..r...................................",
				".................jooooooooooorroorroooooooorr....................................",
				".................joooooooooor..rooorooooooooorrrrrrr.............................",
				".................jooooooooor.rrooor.roooosssooooooor.............................",
				".................joorroooor..rooojorooooouuuooooooor.............................",
				".................jjj..rojr..roooojjoooooouuuooooooor....rrr......................",
				".................rjj.r.rjr..rojjjjjoooooouuuooooooor....roor.....................",
				"................rr.j.rroor.rojjjjjjoooooouuuoooooooor....roor....................",
				".................r...roooorooojrjjjoooooouuuooooooorr..rrooor....................",
				"................r.r..roooooooor..roooooojuuujjjjoor.....rror........rrr..........",
				"...................rroooooooooorrjoooojjjuuujjjjjoor......r......r.rorr..........",
				"................rr...roooooojoooooooojjjosssjjjjjooorrr..ror..rrroror............",
				".................rr.rooooooojooojjooojjjbbbbbbjjjjooooorror.rroooooor............",
				"...................rooooooojjooooojojjjbbbbbbbbjjjooooooooorooooooor.............",
				"...................rooooooojjooooooojjjbbbbbbbbbjjjjjoooooooooooooor.............",
				"................rjroossuuuuuuuuuuuuuussbbbbbbbbsssooooooooooooooooor.............",
				"................jjorossuuuuuuuuuuuuuussbbbbbbbbsssoooojjooooooooooor.............",
				"..................r.rssooooooooooooojssbbbbbbbbsssooooooooooooooooor.............",
				"............j.........rooooojooooooojjjbbbbbbbbjjjjoooooooooooooooor..r..........",
				"............j..........rooojjooooooojjjjbbbbbbjjjjjooooooooooooorrrorrr..........",
				"...........rorrrrrrrr..rooojjjjjjojjjjjjjjsssjjjjjojooojoorrroor...rooor.........",
				"...........rooooooooorroooojjojojojjjjjjjjjuujjjjjjjooojor...rrr..rorrrr.........",
				"...........roorrrooooooooooojjoojooojojojjjuujjjojjjoooor......r..rr.............",
				"............rr...roooooooooojjoojoroooooooouujoooooooooor......rr................",
				"...........rrjj..roooooooooojjooor.rooooooouuoooooojoooor........................",
				".................roooooooooooooor..rooooooouuoooooojoooor........................",
				".................roooooooojoooooor..roooooouuoooooooooorrr.......................",
				".................rooooooojjooojor....rooooouuoooooooojr..........................",
				"................rooooooooojoooooorjrroorrosssoooooooorrrrrrr.....................",
				"................rrrooooooooooooojoooror..rsssoojjjooj..rooor.....................",
				"...................roojoooojoojrjorj.ror..roooojrrroj..rooor.....................",
				"..................rrrrjojjjjoor..r...roorroooor....rr..rooor.....................",
				"..................r....roooooor..r...roooooooor....rr..rrrrr.....................",
				".......................rrroooor..rrr.roooooooor........r.........................",
				"..................rrrrjj..roor...rrr.rooooooooojr................................",
				"..................rrorror.rorrr......roooooooooor................................",
				"....................r..r.ror...r.....rooooooooor.................................",
				"..........................r........rrrooooooorr..................................",
				"......................................rroorrr....................................",
				"........................................rr.......................................",
				".................................................................................",
				".................................................................................",
				".................................................................................",
				".................................................................................",
				".................................................................................",
				".................................................................................",
				".................................................................................",
				".................................................................................",
				".................................................................................",
				".................................................................................",
				"................................................................................."
			]
		}
	}
};

// Optional high-res in-game icon sprite overrides (populate Images/MapIcons/*.png when provided)
const DDO_HUB_MAP_ICON_SPRITES = {};

function get_Hub_Display_UV(pt)
{
	if(!pt) { return { u: 0, v: 0 }; }
	return {
		u: (pt.disp_U !== undefined && pt.disp_U !== null) ? Number(pt.disp_U) : Number(pt.u || 0),
		v: (pt.disp_V !== undefined && pt.disp_V !== null) ? Number(pt.disp_V) : Number(pt.v || 0)
	};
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

function invalidate_Hub_Obstacle_Route_Cache(hub_Name = "")
{
	if(!hub_Name)
	{
		_hub_Waypoint_Matrix_Cache.clear();
		_hub_Route_Leg_Cache.clear();
		_hub_NavGrid_Parsed_Cache.clear();
		_hub_NavGrid_Field_Cache.clear();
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
	// Code enum: 0='.', 1='o', 2='r', 3='w', 4='b', 5='u', 6='s', 7='j'
	const map_Ch = { ".": 0, "o": 1, "r": 2, "w": 3, "b": 4, "u": 5, "s": 6, "j": 7 };
	for(let y = 0; y < rows; y++)
	{
		const line = ng.grid[y];
		const off = y * cols;
		for(let x = 0; x < cols; x++)
		{
			cells[off + x] = map_Ch[line[x]] || 0;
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
	const parsed = { cs: cs, cols: cols, rows: rows, total: total, cells: cells, is_Terrace: is_Terrace, step_M: step_M };
	_hub_NavGrid_Parsed_Cache.set(hub_Name, parsed);
	return parsed;
}

function get_Effective_NavGrid_Jump_Profile(mob_Cfg)
{
	if(typeof get_Jump_Physics_Profile === "function")
	{
		return get_Jump_Physics_Profile(mob_Cfg);
	}
	return { jump_Skill: 40, direct_Height_M: 3.75, ledge_Grab_M: 5.63, feather_Fall: true, can_Jump_Terrace: true, can_Vault_Low_Roof: true, drop_Penalty_M: 1.2, cache_Tag: "RF" };
}

function navGrid_Can_Walk(code, z, jump_Prof, is_Terrace_Cell = 0)
{
	if(code === 0) { return false; }
	if(z === 0) { return code === 1 || code === 2 || code === 3 || code === 5 || code === 6; }
	if(code === 4 || code === 5 || code === 6) { return true; }
	if(code === 7)
	{
		if(!jump_Prof) { return true; }
		return is_Terrace_Cell ? Boolean(jump_Prof.can_Jump_Terrace) : Boolean(jump_Prof.can_Vault_Low_Roof);
	}
	return false;
}

function navGrid_Cell_Search_Weight(code, z, is_Terrace_Cell = 0)
{
	if(z === 0)
	{
		if(code === 1 || code === 5) { return 1.0; }
		if(code === 6) { return 1.05; }
		if(code === 2) { return 1.22; }
		if(code === 3) { return 2.6; }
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
		for(let rad = 1; rad <= 6; rad++)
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

	// Compact binary min-heap (flat typed arrays — zero GC churn!)
	const h_Nodes = new Int32Array(N + 4);
	const h_Costs = new Float32Array(N + 4);
	let h_Size = 0;
	const heap_Push = (node, cost) =>
	{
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
	const DIRS = [
		[1, 0, 1.0], [-1, 0, 1.0], [0, 1, 1.0], [0, -1, 1.0],
		[1, 1, 1.41421356], [-1, 1, 1.41421356], [1, -1, 1.41421356], [-1, -1, 1.41421356]
	];
	const DROP_PENALTY_M = jump_Prof ? Number(jump_Prof.drop_Penalty_M || 1.2) : 1.2;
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
		const wu = navGrid_Cell_Search_Weight(cu, z, is_Terrace[flat]);

		// 1. Two-way vertical transition on Stairs / Ramps ('s' = 6)
		if(cu === 6)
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

		// 2. 8-connected horizontal moves on same Z + Feather Fall drop-downs (Z=1->Z=0) + Jump/ledge-grab climbs (Z=0->Z=1)
		for(let d = 0; d < 8; d++)
		{
			const dx = DIRS[d][0], dy = DIRS[d][1], mult = DIRS[d][2];
			const nx = gx + dx, ny = gy + dy;
			if(nx < 0 || nx >= cols || ny < 0 || ny >= rows) { continue; }
			const n_Flat = ny * cols + nx;
			const cv = cells[n_Flat];
			if(cv === 0) { continue; }
			const nv_Terr = is_Terrace[n_Flat];

			// Same-Z horizontal step
			if(navGrid_Can_Walk(cv, z, jump_Prof, nv_Terr))
			{
				if(dx !== 0 && dy !== 0)
				{
					const f1 = gy * cols + nx, f2 = ny * cols + gx;
					if(!navGrid_Can_Walk(cells[f1], z, jump_Prof, is_Terrace[f1]) && !navGrid_Can_Walk(cells[f2], z, jump_Prof, is_Terrace[f2])) { continue; }
				}
				const wv = navGrid_Cell_Search_Weight(cv, z, nv_Terr);
				const step_Extra = (z === 1 && cu === 7 && (cv === 4 || cv === 5)) ? 1.5 : 0;
				const nd = du + step_M * mult * ((wu + wv) * 0.5) + step_Extra;
				const v_Same = z * total + n_Flat;
				if(!closed[v_Same] && nd < dist[v_Same])
				{
					dist[v_Same] = nd;
					prev[v_Same] = u;
					heap_Push(v_Same, nd);
				}
			}

			// One-way drop-down from raised Z=1 ('b'=4, 'u'=5, or 'j'=7) onto adjacent Z=0 ground ('o'=1, 'r'=2, 'w'=3)
			if(z === 1 && (cu === 4 || cu === 5 || cu === 7) && (cv === 1 || cv === 2 || cv === 3))
			{
				const wv0 = navGrid_Cell_Search_Weight(cv, 0, 0);
				const nd = du + step_M * mult * ((1.0 + wv0) * 0.5) + DROP_PENALTY_M;
				const v_Drop = n_Flat;
				if(!closed[v_Drop] && nd < dist[v_Drop])
				{
					dist[v_Drop] = nd;
					prev[v_Drop] = u;
					heap_Push(v_Drop, nd);
				}
			}

			// Jump / flat-ledge mantle climb from Z=0 ('o'=1, 'r'=2, 'u'=5) up onto adjacent 'j'=7 (Z=1)
			if(z === 0 && (cu === 1 || cu === 2 || cu === 5) && cv === 7)
			{
				const can_Climb = nv_Terr ? (jump_Prof && jump_Prof.can_Jump_Terrace) : (jump_Prof && jump_Prof.can_Vault_Low_Roof);
				if(can_Climb)
				{
					const climb_Cost = nv_Terr ? TERRACE_JUMP_M : ROOF_JUMP_M;
					const wv1 = navGrid_Cell_Search_Weight(cv, 1, nv_Terr);
					const nd = du + step_M * mult * ((wu + wv1) * 0.5) + climb_Cost;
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

function navGrid_Has_SameZ_LOS(ng, x0, y0, x1, y1, z, allow_Water, jump_Prof)
{
	const dx = x1 - x0;
	const dy = y1 - y0;
	const steps = Math.max(2, Math.ceil(Math.hypot(dx, dy) * 2.5));
	const cols = ng.cols, rows = ng.rows, cells = ng.cells, is_Terrace = ng.is_Terrace;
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
	}
	return true;
}

function compute_Hub_NavGrid_Route(hub_Name, hub, ng, pt_A, pt_B, disp_A, disp_B, mob_Cfg)
{
	const jump_Prof = get_Effective_NavGrid_Jump_Profile(mob_Cfg);
	const start_Id = snap_Hub_Point_To_NavGrid_Node(ng, pt_A, jump_Prof);
	const end_Id = snap_Hub_Point_To_NavGrid_Node(ng, pt_B, jump_Prof);
	if(start_Id === -1 || end_Id === -1 || start_Id === end_Id)
	{
		const dm = hub_UV_Distance_Meters(hub, pt_A, pt_B);
		return { points: [disp_A, disp_B], meters: Number(dm.toFixed(1)), has_Drop: false, has_Jump: false };
	}

	const field = get_Hub_NavGrid_Dijkstra_Field(hub_Name, ng, start_Id, jump_Prof);
	if(field.dist[end_Id] >= 1e8)
	{
		const dm = hub_UV_Distance_Meters(hub, pt_A, pt_B);
		return { points: [disp_A, disp_B], meters: Number(dm.toFixed(1)), has_Drop: false, has_Jump: false };
	}

	const raw = [];
	const cols = ng.cols, total = ng.total, cells = ng.cells;
	let cur = end_Id;
	let guard = 0;
	let uses_Water = false;
	while(cur !== -1 && guard++ < 600)
	{
		const z = cur >= total ? 1 : 0;
		const flat = z === 1 ? (cur - total) : cur;
		const gy = (flat / cols) | 0;
		const gx = flat - gy * cols;
		const c = cells[flat];
		if(z === 0 && c === 3) { uses_Water = true; }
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
				if(navGrid_Has_SameZ_LOS(ng, raw[i].gx, raw[i].gy, raw[j].gx, raw[j].gy, seg_Z, uses_Water, jump_Prof))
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
		phys_M += water_Cells * ng.step_M * 1.5;
	}
	return {
		points: pts,
		meters: Number(phys_M.toFixed(1)),
		has_Drop: has_Drop,
		has_Jump: has_Jump
	};
}

function render_Hub_NavGrid_Overlay_SVG(hub_Name, edit_Mode = false)
{
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub || !hub.navGrid || !Array.isArray(hub.navGrid.grid)) { return ""; }
	const ng = hub.navGrid;
	const cs = Number(ng.cellSize || 10);
	const rows = ng.grid.length;
	const cols = ng.grid[0].length;
	const color_Map = {
		".": "rgba(220, 38, 38, 0.34)",
		"o": "rgba(34, 197, 94, 0.17)",
		"r": "rgba(134, 239, 172, 0.14)",
		"w": "rgba(14, 165, 233, 0.42)",
		"b": "rgba(34, 211, 238, 0.42)",
		"u": "rgba(168, 85, 247, 0.44)",
		"s": "rgba(250, 204, 21, 0.58)",
		"j": "rgba(249, 115, 22, 0.36)"
	};
	const parts = ["<g class = \"hm_NavGrid_Overlay" + (edit_Mode ? " is_Editable" : "") + "\">"];
	// Horizontal run-length merge per row so SVG stays super lightweight (~450 rects instead of 5,670!)
	for(let y = 0; y < rows; y++)
	{
		const line = ng.grid[y];
		let x = 0;
		while(x < cols)
		{
			const ch = line[x];
			let x2 = x + 1;
			while(x2 < cols && line[x2] === ch) { x2++; }
			const fill = color_Map[ch];
			if(fill)
			{
				parts.push("<rect x = \"" + (x * cs) + "\" y = \"" + (y * cs) + "\" width = \"" + ((x2 - x) * cs) + "\" height = \"" + cs + "\" fill = \"" + fill + "\"/>");
			}
			x = x2;
		}
	}
	parts.push("</g>");
	return parts.join("");
}

const _hub_NavGrid_Default_Snapshots = new Map();

function ensure_Hub_NavGrid_Snapshot(hub_Name)
{
	if(_hub_NavGrid_Default_Snapshots.has(hub_Name)) { return; }
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(hub && hub.navGrid && Array.isArray(hub.navGrid.grid))
	{
		_hub_NavGrid_Default_Snapshots.set(hub_Name, hub.navGrid.grid.slice());
	}
}

function reset_Hub_NavGrid_To_Default(hub_Name)
{
	const snap = _hub_NavGrid_Default_Snapshots.get(hub_Name);
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!snap || !hub || !hub.navGrid) { return false; }
	hub.navGrid.grid = snap.slice();
	invalidate_Hub_Obstacle_Route_Cache(hub_Name);
	return true;
}

function paint_Hub_NavGrid_Cell(hub_Name, u, v, brush_Char)
{
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub || !hub.navGrid || !Array.isArray(hub.navGrid.grid)) { return false; }
	ensure_Hub_NavGrid_Snapshot(hub_Name);
	const ng = hub.navGrid;
	const cs = Number(ng.cellSize || 10);
	const gx = Math.floor(Number(u) / cs);
	const gy = Math.floor(Number(v) / cs);
	if(gy < 0 || gy >= ng.grid.length || gx < 0 || gx >= ng.grid[0].length) { return false; }
	const valid = ".orwbusj";
	if(!valid.includes(brush_Char)) { return false; }
	const row_Str = ng.grid[gy];
	if(row_Str[gx] === brush_Char) { return false; }
	ng.grid[gy] = row_Str.slice(0, gx) + brush_Char + row_Str.slice(gx + 1);
	invalidate_Hub_Obstacle_Route_Cache(hub_Name);
	return true;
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

function compute_Hub_Obstacle_Route(hub_Name, pt_A, pt_B, mob_Cfg = null)
{
	const hub = DDO_HUB_MAP_DATA[hub_Name];
	if(!hub || !pt_A || !pt_B)
	{
		return { points: [], meters: 0 };
	}
	const disp_A = get_Hub_Display_UV(pt_A);
	const disp_B = get_Hub_Display_UV(pt_B);
	const jump_Prof = get_Effective_NavGrid_Jump_Profile(mob_Cfg);
	const cache_Key = hub_Name + "|" + jump_Prof.cache_Tag + "|" + Number(pt_A.u).toFixed(1) + "," + Number(pt_A.v).toFixed(1) + "," + (pt_A.z ?? "") + "|" + disp_A.u.toFixed(1) + "," + disp_A.v.toFixed(1)
		+ "->" + Number(pt_B.u).toFixed(1) + "," + Number(pt_B.v).toFixed(1) + "," + (pt_B.z ?? "") + "|" + disp_B.u.toFixed(1) + "," + disp_B.v.toFixed(1);
	const cached = _hub_Route_Leg_Cache.get(cache_Key);
	if(cached) { return cached; }

	// Prefer true multi-Z weighted NavGrid when available for this hub!
	const ng = get_Parsed_Hub_NavGrid(hub_Name);
	if(ng)
	{
		const ng_Res = compute_Hub_NavGrid_Route(hub_Name, hub, ng, pt_A, pt_B, disp_A, disp_B, mob_Cfg);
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
	// Supports high-res in-game PNG sprites via DDO_HUB_MAP_ICON_SPRITES[kind], with crisp pixel-faithful fallback SVGs:
	// - "hub" / "teleporter": Bold 8-point lime-green compass star (4 long cardinal + 4 shorter diagonal points, black outline)
	// - "wilderness": Khaki-gold hollow-square 4-corner outward-arrow Exit X with heavy black outline
	// - "airship": Chunky emerald-green nautical anchor with black outline
	// - "teleport": Distinct glowing violet/cyan arcane Teleport arrival sigil
	const x = cx.toFixed(1);
	const y = cy.toFixed(1);
	const s = is_Start ? 1.25 : 1.0;

	const sprite_Key = portal_Kind === "teleporter" ? "hub" : portal_Kind;
	if(DDO_HUB_MAP_ICON_SPRITES[sprite_Key])
	{
		const sz = 16 * s;
		return (is_Start ? ("<circle class = \"hm_Portal_Start_Ring\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"" + (sz * 0.65).toFixed(1) + "\"/>") : "")
			+ "<image class = \"hm_Portal_Sprite\" href = \"" + DDO_HUB_MAP_ICON_SPRITES[sprite_Key] + "\" x = \"" + (cx - sz / 2).toFixed(1) + "\" y = \"" + (cy - sz / 2).toFixed(1) + "\" width = \"" + sz.toFixed(1) + "\" height = \"" + sz.toFixed(1) + "\" preserveAspectRatio = \"xMidYMid meet\"/>";
	}

	if(portal_Kind === "wilderness")
	{
		// In-game khaki-gold hollow-square "Exit" icon with 4 stubby corner diagonal arrowheads & heavy dark outline
		const sq = 3.2 * s;
		const tip = 6.8 * s;
		const arm = 2.7 * s;
		return "<g class = \"hm_Portal_Exit_Group\">"
			+ "<rect class = \"hm_Portal_Wild_Outline\" x = \"" + (cx - sq).toFixed(1) + "\" y = \"" + (cy - sq).toFixed(1) + "\" width = \"" + (sq * 2).toFixed(1) + "\" height = \"" + (sq * 2).toFixed(1) + "\"/>"
			+ "<path class = \"hm_Portal_Wild_Outline\" d = \"M " + (cx - tip).toFixed(1) + "," + (cy - tip).toFixed(1) + " L " + (cx - sq).toFixed(1) + "," + (cy - sq).toFixed(1) + " M " + (cx + tip).toFixed(1) + "," + (cy - tip).toFixed(1) + " L " + (cx + sq).toFixed(1) + "," + (cy - sq).toFixed(1) + " M " + (cx - tip).toFixed(1) + "," + (cy + tip).toFixed(1) + " L " + (cx - sq).toFixed(1) + "," + (cy + sq).toFixed(1) + " M " + (cx + tip).toFixed(1) + "," + (cy + tip).toFixed(1) + " L " + (cx + sq).toFixed(1) + "," + (cy + sq).toFixed(1) + "\"/>"
			+ "<path class = \"hm_Portal_Wild_X\" d = \""
			+ "M " + (cx - tip).toFixed(1) + "," + (cy - tip).toFixed(1) + " L " + (cx - sq).toFixed(1) + "," + (cy - sq).toFixed(1) + " "
			+ "M " + (cx + tip).toFixed(1) + "," + (cy - tip).toFixed(1) + " L " + (cx + sq).toFixed(1) + "," + (cy - sq).toFixed(1) + " "
			+ "M " + (cx - tip).toFixed(1) + "," + (cy + tip).toFixed(1) + " L " + (cx - sq).toFixed(1) + "," + (cy + sq).toFixed(1) + " "
			+ "M " + (cx + tip).toFixed(1) + "," + (cy + tip).toFixed(1) + " L " + (cx + sq).toFixed(1) + "," + (cy + sq).toFixed(1) + " "
			+ "M " + (cx - tip).toFixed(1) + "," + (cy - tip + arm).toFixed(1) + " L " + (cx - tip).toFixed(1) + "," + (cy - tip).toFixed(1) + " L " + (cx - tip + arm).toFixed(1) + "," + (cy - tip).toFixed(1) + " "
			+ "M " + (cx + tip - arm).toFixed(1) + "," + (cy - tip).toFixed(1) + " L " + (cx + tip).toFixed(1) + "," + (cy - tip).toFixed(1) + " L " + (cx + tip).toFixed(1) + "," + (cy - tip + arm).toFixed(1) + " "
			+ "M " + (cx - tip).toFixed(1) + "," + (cy + tip - arm).toFixed(1) + " L " + (cx - tip).toFixed(1) + "," + (cy + tip).toFixed(1) + " L " + (cx - tip + arm).toFixed(1) + "," + (cy + tip).toFixed(1) + " "
			+ "M " + (cx + tip - arm).toFixed(1) + "," + (cy + tip).toFixed(1) + " L " + (cx + tip).toFixed(1) + "," + (cy + tip).toFixed(1) + " L " + (cx + tip).toFixed(1) + "," + (cy + tip - arm).toFixed(1)
			+ "\"/>"
			+ "<rect class = \"hm_Portal_Wild_Hollow\" x = \"" + (cx - sq).toFixed(1) + "\" y = \"" + (cy - sq).toFixed(1) + "\" width = \"" + (sq * 2).toFixed(1) + "\" height = \"" + (sq * 2).toFixed(1) + "\"/>"
			+ "</g>";
	}

	if(portal_Kind === "airship")
	{
		// Chunky in-game emerald-green Anchor with thick black outline and barbed flukes
		const h = 6.8 * s;
		const w = 5.0 * s;
		const fl = 2.0 * s;
		const d_Str = "M " + x + "," + (cy - h + 2.8 * s).toFixed(1) + " L " + x + "," + (cy + h - 0.5 * s).toFixed(1)
			+ " M " + (cx - 3.2 * s).toFixed(1) + "," + (cy - 2.0 * s).toFixed(1) + " L " + (cx + 3.2 * s).toFixed(1) + "," + (cy - 2.0 * s).toFixed(1)
			+ " M " + (cx - w).toFixed(1) + "," + (cy + 1.5 * s).toFixed(1) + " Q " + x + "," + (cy + h + 2.4 * s).toFixed(1) + " " + (cx + w).toFixed(1) + "," + (cy + 1.5 * s).toFixed(1)
			+ " M " + (cx - w - fl * 0.4).toFixed(1) + "," + (cy + 2.6 * s).toFixed(1) + " L " + (cx - w).toFixed(1) + "," + (cy + 1.0 * s).toFixed(1) + " L " + (cx - w + fl).toFixed(1) + "," + (cy + 2.2 * s).toFixed(1)
			+ " M " + (cx + w - fl).toFixed(1) + "," + (cy + 2.2 * s).toFixed(1) + " L " + (cx + w).toFixed(1) + "," + (cy + 1.0 * s).toFixed(1) + " L " + (cx + w + fl * 0.4).toFixed(1) + "," + (cy + 2.6 * s).toFixed(1);
		return "<g class = \"hm_Portal_Airship_Group\">"
			+ "<circle class = \"hm_Portal_Anchor_Outline\" cx = \"" + x + "\" cy = \"" + (cy - h + 1.3 * s).toFixed(1) + "\" r = \"" + (1.7 * s).toFixed(1) + "\"/>"
			+ "<path class = \"hm_Portal_Anchor_Outline\" d = \"" + d_Str + "\"/>"
			+ "<circle class = \"hm_Portal_Anchor\" cx = \"" + x + "\" cy = \"" + (cy - h + 1.3 * s).toFixed(1) + "\" r = \"" + (1.7 * s).toFixed(1) + "\"/>"
			+ "<path class = \"hm_Portal_Anchor\" d = \"" + d_Str + "\"/>"
			+ "</g>";
	}

	if(portal_Kind === "teleport")
	{
		// Distinct glowing violet/cyan Teleport Arrival Rune
		const r = 8.2 * s;
		const d = 5.2 * s;
		return "<circle class = \"hm_Portal_TP_Outer\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"" + r.toFixed(1) + "\"/>"
			+ "<path class = \"hm_Portal_TP_Cross\" d = \"M " + x + "," + (cy - r - 1.5).toFixed(1) + " L " + x + "," + (cy + r + 1.5).toFixed(1) + " M " + (cx - r - 1.5).toFixed(1) + "," + y + " L " + (cx + r + 1.5).toFixed(1) + "," + y + " M " + (cx - d).toFixed(1) + "," + (cy - d).toFixed(1) + " L " + (cx + d).toFixed(1) + "," + (cy + d).toFixed(1) + " M " + (cx + d).toFixed(1) + "," + (cy - d).toFixed(1) + " L " + (cx - d).toFixed(1) + "," + (cy + d).toFixed(1) + "\"/>"
			+ "<circle class = \"hm_Portal_TP_Inner\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"" + (3.6 * s).toFixed(1) + "\"/>";
	}

	// In-game bright lime-green 8-point compass star (4 bold cardinal points + 4 compact minor diagonal points, crisp black border)
	const R_Maj = 8.4 * s;
	const R_Min = 4.6 * s;
	const R_In  = 2.6 * s;
	const pts = [];
	for(let i = 0; i < 16; i++)
	{
		const ang = (i * Math.PI / 8) - (Math.PI / 2);
		const rad = (i % 4 === 0) ? R_Maj : ((i % 2 === 0) ? R_Min : R_In);
		pts.push((cx + Math.cos(ang) * rad).toFixed(1) + "," + (cy + Math.sin(ang) * rad).toFixed(1));
	}
	return (portal_Kind === "teleporter" ? ("<circle class = \"hm_Portal_Teleporter_Ring\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"" + (R_Maj + 2.0).toFixed(1) + "\"/>") : "")
		+ "<polygon class = \"hm_Portal_Compass\" points = \"" + pts.join(" ") + "\"/>"
		+ "<circle class = \"hm_Portal_Compass_Core\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"" + (1.5 * s).toFixed(1) + "\"/>";
}

function render_Hub_Quest_Mini_Icon_SVG(quest_Kind, cx, cy)
{
	if(DDO_HUB_MAP_ICON_SPRITES[quest_Kind])
	{
		const sz = 11.5;
		return "<image class = \"hm_Mini_Sprite\" href = \"" + DDO_HUB_MAP_ICON_SPRITES[quest_Kind] + "\" x = \"" + (cx - sz / 2).toFixed(1) + "\" y = \"" + (cy - sz / 2).toFixed(1) + "\" width = \"" + sz.toFixed(1) + "\" height = \"" + sz.toFixed(1) + "\" preserveAspectRatio = \"xMidYMid meet\"/>";
	}
	const x = cx.toFixed(1);
	const y = cy.toFixed(1);
	if(quest_Kind === "raid_npc")
	{
		return "<rect class = \"hm_Mini_Raid_Box\" x = \"" + (cx - 4.4).toFixed(1) + "\" y = \"" + (cy - 4.4).toFixed(1) + "\" width = \"8.8\" height = \"8.8\" rx = \"0.8\"/>"
			+ "<path class = \"hm_Mini_Chalice\" d = \"M " + (cx - 2.6).toFixed(1) + "," + (cy - 2.8).toFixed(1) + " L " + (cx + 2.6).toFixed(1) + "," + (cy - 2.8).toFixed(1) + " L " + x + "," + (cy + 0.6).toFixed(1) + " Z M " + x + "," + (cy + 0.6).toFixed(1) + " L " + x + "," + (cy + 3.0).toFixed(1) + " M " + (cx - 2.0).toFixed(1) + "," + (cy + 3.0).toFixed(1) + " L " + (cx + 2.0).toFixed(1) + "," + (cy + 3.0).toFixed(1) + "\"/>";
	}
	if(quest_Kind === "npc")
	{
		return "<path class = \"hm_Mini_Chalice\" d = \"M " + (cx - 3.1).toFixed(1) + "," + (cy - 3.8).toFixed(1) + " L " + (cx + 3.1).toFixed(1) + "," + (cy - 3.8).toFixed(1) + " L " + x + "," + (cy + 0.6).toFixed(1) + " Z M " + x + "," + (cy + 0.6).toFixed(1) + " L " + x + "," + (cy + 3.8).toFixed(1) + " M " + (cx - 2.3).toFixed(1) + "," + (cy + 3.8).toFixed(1) + " L " + (cx + 2.3).toFixed(1) + "," + (cy + 3.8).toFixed(1) + "\"/>";
	}
	return "<rect class = \"hm_Mini_Door\" x = \"" + (cx - 2.7).toFixed(1) + "\" y = \"" + (cy - 4.5).toFixed(1) + "\" width = \"5.4\" height = \"9.0\" rx = \"0.5\"/>"
		+ "<circle class = \"hm_Mini_Door_Knob\" cx = \"" + (cx + 1.2).toFixed(1) + "\" cy = \"" + y + "\" r = \"0.85\"/>";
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
	const hoh_TP_Def = min_Load + hoh_Over_Min;
	const get_Cost = (m_Key, def_Min) => (typeof get_Effective_Method_Cost === "function" ? get_Effective_Method_Cost(m_Key, def_Min, travel_Map) : def_Min);

	// Determine cheapest enabled & unlocked teleport method into this specific hub
	let best_Method = null;
	const consider = (lbl, mins) =>
	{
		if(!best_Method || mins < best_Method.minutes) { best_Method = { label: lbl, minutes: Math.max(0.02, Number(mins)) }; }
	};
	if(hub_Name === "Marketplace" && cfg.marketplace_D12) { consider("Marketplace D12", get_Cost("marketplace_D12", std_TP_Def)); }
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
		if(cfg.teleport_Spell) { consider("Teleport", get_Cost("teleport_Spell", std_TP_Def)); }
		if(cfg.royal_Guard_Mask) { consider("Royal Guard Mask", get_Cost("royal_Guard_Mask", std_TP_Def)); }
		if(cfg.dragonmark_Passage) { consider("Dragonmark Teleport", get_Cost("dragonmark_Passage", std_TP_Def)); }
		if(cfg.greater_Teleport) { consider("Greater Teleport", get_Cost("greater_Teleport", std_TP_Def)); }
	}
	if(typeof DDO_GREATER_TELEPORT_EXTRA_DESTINATIONS !== "undefined" && DDO_GREATER_TELEPORT_EXTRA_DESTINATIONS.includes(hub_Name) && cfg.greater_Teleport)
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

function compute_Hub_Optimal_Leg(hub_Name, pt_A, pt_B, mob_Cfg, mid_TP_Options = [], from_Inside_Quest = true)
{
	const walk_Route = compute_Hub_Obstacle_Route(hub_Name, pt_A, pt_B, mob_Cfg);
	const walk_Sim = (typeof simulate_Distance_Transit_Seconds === "function")
		? simulate_Distance_Transit_Seconds(walk_Route.meters, hub_Name, mob_Cfg)
		: { seconds: Number((walk_Route.meters / 9.0).toFixed(1)), mode: "foot" };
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
			const dist_From_TP = compute_Hub_Obstacle_Route(hub_Name, pt_A, tp, mob_Cfg).meters;
			if(dist_From_TP < 18) { continue; }
			const post_Route = compute_Hub_Obstacle_Route(hub_Name, tp, pt_B, mob_Cfg);
			const post_Sim = (typeof simulate_Distance_Transit_Seconds === "function")
				? simulate_Distance_Transit_Seconds(post_Route.meters, hub_Name, mob_Cfg)
				: { seconds: Number((post_Route.meters / 9.0).toFixed(1)), mode: "foot" };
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

function get_Hub_Map_Available_Hub_Keys()
{
	return Object.keys(DDO_HUB_MAP_DATA);
}

/* ---------- Zoomed-Out World Atlas Layout (Marketplace-Exit Directional Feel + Realms) ---------- */
const DDO_WORLD_ATLAS_VIEWBOX = { width: 1220, height: 740 };

// Optional high-res in-game landmark PNG overrides (Images/AtlasLandmarks/<node_or_icon>.png)
const DDO_WORLD_ATLAS_LANDMARK_SPRITES = {};

const DDO_WORLD_ATLAS_REGIONS = [
	{ id: "sharn",       label: "SHARN & BRELAND",              x: 16,  y: 16,  w: 265, h: 185, cls: "hm_Reg_Sharn" },
	{ id: "xendrik",     label: "XEN'DRIK EXPEDITIONS",         x: 16,  y: 215, w: 265, h: 272, cls: "hm_Reg_Xendrik" },
	{ id: "sea",         label: "SEA, GROVE & ISLANDS",         x: 16,  y: 502, w: 558, h: 222, cls: "hm_Reg_Sea" },
	{ id: "stormreach",  label: "STORMREACH",                   x: 296, y: 16,  w: 500, h: 471, cls: "hm_Reg_Stormreach" },
	{ id: "mists",       label: "UNDEAD & THE MISTS",           x: 810, y: 16,  w: 394, h: 185, cls: "hm_Reg_Mists" },
	{ id: "planes",      label: "OUTER PLANES & FEYWILD",       x: 588, y: 502, w: 208, h: 222, cls: "hm_Reg_Planes" },
	{ id: "realms",      label: "FORGOTTEN REALMS & UNDERDARK", x: 810, y: 215, w: 394, h: 509, cls: "hm_Reg_Realms" }
];

// Positioned using Marketplace-exit directional "feel" with generous breathing room:
// Deneith North, Phiarlan NW, Jorasco NE, Kundarak E/NE, Catacombs/Cannith East, Lordsmarch/Twelve SW, Harbor South!
const DDO_WORLD_ATLAS_NODES = [
	// Central Stormreach (Marketplace at center: 538, 248)
	{ id: "__Guild_Airship__",       label: "Guild Airship",        short: "Airship",     x: 626, y: 56,  region: "stormreach", icon: "airship",    major: true  },
	{ id: "House Deneith",           label: "House Deneith",        short: "Deneith",     x: 515, y: 105, region: "stormreach", icon: "shield",     major: true  },
	{ id: "House Phiarlan",          label: "House Phiarlan",       short: "Phiarlan",    x: 382, y: 138, region: "stormreach", icon: "mask",       major: true  },
	{ id: "House Jorasco",           label: "House Jorasco",        short: "Jorasco",     x: 642, y: 135, region: "stormreach", icon: "chalice",    major: true  },
	{ id: "House Kundarak",          label: "House Kundarak",       short: "Kundarak",    x: 734, y: 196, region: "stormreach", icon: "vault",      major: true  },
	{ id: "Marketplace",             label: "The Marketplace",      short: "Marketplace", x: 538, y: 248, region: "stormreach", icon: "tent",       major: true  },
	{ id: "The Catacombs",           label: "The Catacombs",        short: "Catacombs",   x: 658, y: 248, region: "stormreach", icon: "crypt",      major: false },
	{ id: "House Cannith",           label: "House Cannith",        short: "Cannith",     x: 742, y: 288, region: "stormreach", icon: "cog",        major: true  },
	{ id: "The Subterrane",          label: "The Subterrane",       short: "Subterrane",  x: 634, y: 312, region: "stormreach", icon: "cavern",     major: false },
	{ id: "Steam Tunnels",           label: "Steam Tunnels",        short: "Steam Tun.",  x: 640, y: 370, region: "stormreach", icon: "cog",        major: false },
	{ id: "Lordsmarch Plaza",        label: "Lordsmarch Plaza",     short: "Lordsmarch",  x: 412, y: 278, region: "stormreach", icon: "arch",       major: true  },
	{ id: "The Twelve",              label: "The Twelve",           short: "The Twelve",  x: 372, y: 360, region: "stormreach", icon: "obelisk",    major: true  },
	{ id: "Tower of the Twelve",     label: "Tower of the Twelve",  short: "Twelve Twr",  x: 336, y: 438, region: "stormreach", icon: "obelisk",    major: false },
	{ id: "Hall of Heroes",          label: "Hall of Heroes",       short: "Hall Heroes", x: 738, y: 388, region: "stormreach", icon: "portal",     major: true  },
	{ id: "Harbor",                  label: "The Harbor",           short: "Harbor",      x: 522, y: 415, region: "stormreach", icon: "beacon",     major: true  },
	{ id: "Waterworks",              label: "Waterworks",           short: "Waterworks",  x: 438, y: 454, region: "stormreach", icon: "cavern",     major: false },
	{ id: "Inspired Quarter",        label: "Inspired Quarter",     short: "Inspired Q.", x: 604, y: 454, region: "stormreach", icon: "spire",      major: false },
	{ id: "Spinner's Prison",        label: "Spinner's Prison",     short: "Spinner's",   x: 704, y: 454, region: "stormreach", icon: "portal",     major: false },

	// Sharn & Breland (NW)
	{ id: "Sharn",                   label: "Sharn (Clifftop)",     short: "Sharn",       x: 145, y: 98,  region: "sharn",      icon: "sharn",      major: true  },
	{ id: "Sharn Cliffside Docks",   label: "Sharn Cliffside Docks",short: "Cliffside",   x: 222, y: 158, region: "sharn",      icon: "ship",       major: false },
	{ id: "The Cogs",                label: "The Cogs",             short: "The Cogs",    x: 68,  y: 155, region: "sharn",      icon: "cog",        major: true  },
	{ id: "Morgrave University",     label: "Morgrave University",  short: "Morgrave",    x: 222, y: 66,  region: "sharn",      icon: "spire",      major: true  },

	// Xen'drik Expeditions (W)
	{ id: "Tangleroot Gorge",        label: "Tangleroot Gorge",     short: "Tangleroot",  x: 212, y: 256, region: "xendrik",    icon: "tree",       major: false },
	{ id: "Ruins of Threnal",        label: "Ruins of Threnal",     short: "Threnal",     x: 96,  y: 266, region: "xendrik",    icon: "crag",       major: false },
	{ id: "Sorrowdusk Isle",         label: "Sorrowdusk Isle",      short: "Sorrowdusk",  x: 212, y: 318, region: "xendrik",    icon: "crag",       major: false },
	{ id: "Searing Heights",         label: "Searing Heights",      short: "Searing Hts", x: 212, y: 382, region: "xendrik",    icon: "volcano",    major: false },
	{ id: "Gianthold",               label: "Gianthold",            short: "Gianthold",   x: 92,  y: 334, region: "xendrik",    icon: "crag",       major: true  },
	{ id: "Sands of Menechtarun",    label: "Sands of Menechtarun", short: "Sands",       x: 92,  y: 400, region: "xendrik",    icon: "pyramid",    major: true  },
	{ id: "Reaver's Refuge",         label: "Reaver's Refuge",      short: "Reaver's",    x: 196, y: 450, region: "xendrik",    icon: "crag",       major: true  },
	{ id: "Restless Isles",          label: "Restless Isles",       short: "Restless",    x: 84,  y: 454, region: "xendrik",    icon: "ship",       major: false },

	// Sea, Gatekeeper's Grove & Islands (SW/S)
	{ id: "Gatekeeper's Grove",      label: "Gatekeeper's Grove",   short: "Gatekeeper",  x: 292, y: 564, region: "sea",        icon: "grove",      major: true  },
	{ id: "Cerulean Hills",          label: "Cerulean Hills",       short: "Cerulean",    x: 396, y: 548, region: "sea",        icon: "tree",       major: false },
	{ id: "Keep on the Borderlands", label: "Keep on the Borderlands",short: "Borderlands",x: 182, y: 554, region: "sea",       icon: "shield",     major: true  },
	{ id: "Temple of Elemental Evil",label: "Temple of Elemental Evil",short: "ToEE",     x: 84,  y: 564, region: "sea",        icon: "crypt",      major: false },
	{ id: "Saltmarsh",               label: "Saltmarsh",            short: "Saltmarsh",   x: 146, y: 652, region: "sea",        icon: "ship",       major: true  },
	{ id: "Three-Barrel Cove",       label: "Three-Barrel Cove",    short: "3BC",         x: 286, y: 664, region: "sea",        icon: "ship",       major: true  },
	{ id: "Ataraxia's Haven",        label: "Ataraxia's Haven",     short: "Ataraxia",    x: 388, y: 668, region: "sea",        icon: "ship",       major: false },
	{ id: "Isle of Dread",           label: "Isle of Dread",        short: "Isle Dread",  x: 504, y: 658, region: "sea",        icon: "volcano",    major: true  },
	{ id: "Korthos",                 label: "Korthos Village",      short: "Korthos",     x: 504, y: 558, region: "sea",        icon: "beacon",     major: true  },

	// Undead, Houses Outer & The Mists (NE)
	{ id: "The Necropolis",          label: "The Necropolis",       short: "Necropolis",  x: 874, y: 74,  region: "mists",      icon: "crypt",      major: true  },
	{ id: "Orchard of the Macabre",  label: "Orchard of the Macabre",short: "Orchard",    x: 998, y: 68,  region: "mists",      icon: "crypt",      major: true  },
	{ id: "Delera's Graveyard",      label: "Delera's Graveyard",   short: "Delera's",    x: 1126,y: 72,  region: "mists",      icon: "crypt",      major: false },
	{ id: "Barovia",                 label: "Barovia (Ravenloft)",  short: "Barovia",     x: 960, y: 152, region: "mists",      icon: "castle",     major: true  },
	{ id: "Lamordia",                label: "Lamordia",             short: "Lamordia",    x: 1116,y: 152, region: "mists",      icon: "castle",     major: true  },
	{ id: "The Red Fens",            label: "The Red Fens",         short: "Red Fens",    x: 858, y: 156, region: "mists",      icon: "tree",       major: false },
	{ id: "Black Anvil Forest",      label: "Black Anvil Forest",   short: "Black Anvil", x: 744, y: 112, region: "stormreach", icon: "crag",       major: false },

	// Outer Planes & Feywild (S/SE)
	{ id: "Meridia",                 label: "Meridia",              short: "Meridia",     x: 644, y: 564, region: "planes",     icon: "portal",     major: true  },
	{ id: "Vale of Twilight",        label: "Vale of Twilight",     short: "Vale",        x: 644, y: 658, region: "planes",     icon: "tree",       major: false },
	{ id: "Shavarath (Amrath)",      label: "Shavarath (Amrath)",   short: "Amrath",      x: 738, y: 564, region: "planes",     icon: "volcano",    major: true  },
	{ id: "Hut from Beyond",         label: "Hut from Beyond",      short: "Fey Hut",     x: 738, y: 626, region: "planes",     icon: "fey",        major: false },
	{ id: "The Feywild",             label: "The Feywild",          short: "Feywild",     x: 738, y: 686, region: "planes",     icon: "fey",        major: true  },

	// Forgotten Realms & Underdark (East)
	{ id: "Eveningstar",             label: "Eveningstar",          short: "Eveningstar", x: 944, y: 332, region: "realms",     icon: "tree",       major: true  },
	{ id: "Eveningstar Cavern",      label: "Eveningstar Cavern",   short: "Est. Cavern", x: 892, y: 440, region: "realms",     icon: "cavern",     major: true  },
	{ id: "King's Forest",           label: "King's Forest",        short: "King's For.", x: 858, y: 268, region: "realms",     icon: "tree",       major: false },
	{ id: "The High Road",           label: "The High Road",        short: "High Road",   x: 944, y: 254, region: "realms",     icon: "arch",       major: false },
	{ id: "Wheloon",                 label: "Wheloon",              short: "Wheloon",     x: 1054,y: 264, region: "realms",     icon: "castle",     major: true  },
	{ id: "Storm Horns",             label: "Storm Horns",          short: "Storm Horns", x: 1144,y: 316, region: "realms",     icon: "crag",       major: false },
	{ id: "Tethyamar",               label: "Tethyamar",            short: "Tethyamar",   x: 1054,y: 360, region: "realms",     icon: "crag",       major: false },
	{ id: "Thunderholme",            label: "Thunderholme",         short: "Thunderholme",x: 1144,y: 404, region: "realms",     icon: "volcano",    major: false },
	{ id: "Myth Drannor",            label: "Myth Drannor",         short: "Myth Drannor",x: 1078,y: 480, region: "realms",     icon: "spire",      major: true  },
	{ id: "The Underdark",           label: "The Underdark",        short: "Underdark",   x: 924, y: 558, region: "realms",     icon: "cavern",     major: true  },
	{ id: "Sschindylryn",            label: "Sschindylryn",         short: "Sschindylryn",x: 1044,y: 568, region: "realms",     icon: "spire",      major: false },
	{ id: "The Demonweb",            label: "The Demonweb",         short: "Demonweb",    x: 1134,y: 632, region: "realms",     icon: "portal",     major: false },
	{ id: "The Darklake",            label: "The Darklake",         short: "Darklake",    x: 944, y: 672, region: "realms",     icon: "cavern",     major: true  }
];

const DDO_WORLD_ATLAS_NODE_BY_ID = new Map(DDO_WORLD_ATLAS_NODES.map(n => [n.id, n]));

function render_World_Atlas_Cartography_Backdrop_SVG()
{
	// Stylized fantasy cartography backdrops: Stormreach coastline/bay, mountain ridges, misty veil, Underdark cavern arc
	return "<g class = \"hm_Atlas_Decor\" pointer-events = \"none\">"
		// Stormreach Harbor water bay & river inlet
		+ "<path class = \"hm_Atlas_Water\" d = \"M 304,485 Q 410,438 518,450 Q 620,460 778,485 L 788,485 L 788,470 Q 650,420 520,425 Q 395,430 304,468 Z\"/>"
		// Sea waves inside Sea/Islands panel
		+ "<path class = \"hm_Atlas_Wave\" d = \"M 55,610 Q 75,603 95,610 T 135,610 M 325,602 Q 345,595 365,602 T 405,602 M 440,695 Q 460,688 480,695 T 520,695\"/>"
		// Xen'drik mountain range silhouettes
		+ "<path class = \"hm_Atlas_Mtn\" d = \"M 40,342 L 54,322 L 66,342 M 132,300 L 146,280 L 160,300 M 142,408 L 154,390 L 166,408\"/>"
		// Storm Horns & Thunderholme mountain ridges
		+ "<path class = \"hm_Atlas_Mtn\" d = \"M 1098,288 L 1114,264 L 1130,288 M 1118,358 L 1134,334 L 1150,358 M 1155,442 L 1170,420 L 1185,442\"/>"
		// Underdark subterranean divider wave
		+ "<path class = \"hm_Atlas_Underdark_Arc\" d = \"M 822,506 Q 940,486 1045,512 Q 1125,530 1192,518\"/>"
		// Stormreach Marketplace central road ring hint
		+ "<circle class = \"hm_Atlas_City_Ring\" cx = \"538\" cy = \"248\" r = \"64\"/>"
		+ "</g>";
}

function render_World_Atlas_Landmark_SVG(icon_Type, cx, cy, node_ID = "")
{
	// Supports future user-provided high-res landmark sprites in Images/AtlasLandmarks/
	const sprite_URL = (node_ID && DDO_WORLD_ATLAS_LANDMARK_SPRITES[node_ID]) || DDO_WORLD_ATLAS_LANDMARK_SPRITES[icon_Type] || "";
	if(sprite_URL)
	{
		const sz = 24;
		return "<image class = \"hm_Atlas_Sprite\" href = \"" + sprite_URL + "\" x = \"" + (cx - sz / 2).toFixed(1) + "\" y = \"" + (cy - sz / 2).toFixed(1) + "\" width = \"" + sz + "\" height = \"" + sz + "\" preserveAspectRatio = \"xMidYMid meet\"/>";
	}
	// Compact recognizable landmark emblems centered at (cx, cy), fitting within radius ~8px
	const x = cx.toFixed(1);
	const y = cy.toFixed(1);
	switch(icon_Type)
	{
		case "tent": // Marketplace Bazaar Tent
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + (cx - 7).toFixed(1) + "," + (cy + 5).toFixed(1) + " L " + x + "," + (cy - 6).toFixed(1) + " L " + (cx + 7).toFixed(1) + "," + (cy + 5).toFixed(1) + " Z M " + x + "," + (cy - 6).toFixed(1) + " L " + x + "," + (cy + 5).toFixed(1) + "\"/>";
		case "beacon": // Stormreach Beacon / Lighthouse
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + (cx - 3.5).toFixed(1) + "," + (cy + 6).toFixed(1) + " L " + (cx - 2).toFixed(1) + "," + (cy - 4).toFixed(1) + " L " + (cx + 2).toFixed(1) + "," + (cy - 4).toFixed(1) + " L " + (cx + 3.5).toFixed(1) + "," + (cy + 6).toFixed(1) + " Z M " + (cx - 6).toFixed(1) + "," + (cy - 5).toFixed(1) + " L " + (cx + 6).toFixed(1) + "," + (cy - 5).toFixed(1) + "\"/>";
		case "airship": // Guild Airship
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + (cx - 7).toFixed(1) + "," + (cy + 1).toFixed(1) + " Q " + x + "," + (cy - 6).toFixed(1) + " " + (cx + 7).toFixed(1) + "," + (cy + 1).toFixed(1) + " L " + (cx + 4).toFixed(1) + "," + (cy + 4.5).toFixed(1) + " L " + (cx - 4).toFixed(1) + "," + (cy + 4.5).toFixed(1) + " Z\"/>";
		case "shield": // House Deneith / Borderlands
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + (cx - 5.5).toFixed(1) + "," + (cy - 5).toFixed(1) + " L " + (cx + 5.5).toFixed(1) + "," + (cy - 5).toFixed(1) + " L " + (cx + 5).toFixed(1) + "," + (cy + 1).toFixed(1) + " L " + x + "," + (cy + 6.5).toFixed(1) + " L " + (cx - 5).toFixed(1) + "," + (cy + 1).toFixed(1) + " Z\"/>";
		case "mask": // House Phiarlan
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + (cx - 6).toFixed(1) + "," + (cy - 4).toFixed(1) + " Q " + x + "," + (cy - 7).toFixed(1) + " " + (cx + 6).toFixed(1) + "," + (cy - 4).toFixed(1) + " Q " + (cx + 5).toFixed(1) + "," + (cy + 5).toFixed(1) + " " + x + "," + (cy + 6).toFixed(1) + " Q " + (cx - 5).toFixed(1) + "," + (cy + 5).toFixed(1) + " " + (cx - 6).toFixed(1) + "," + (cy - 4).toFixed(1) + " Z\"/>";
		case "chalice": // House Jorasco
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + (cx - 5).toFixed(1) + "," + (cy - 5).toFixed(1) + " L " + (cx + 5).toFixed(1) + "," + (cy - 5).toFixed(1) + " Q " + (cx + 4).toFixed(1) + "," + (cy + 1).toFixed(1) + " " + x + "," + (cy + 1.5).toFixed(1) + " Q " + (cx - 4).toFixed(1) + "," + (cy + 1).toFixed(1) + " " + (cx - 5).toFixed(1) + "," + (cy - 5).toFixed(1) + " M " + x + "," + (cy + 1.5).toFixed(1) + " L " + x + "," + (cy + 5.5).toFixed(1) + " M " + (cx - 3.5).toFixed(1) + "," + (cy + 5.5).toFixed(1) + " L " + (cx + 3.5).toFixed(1) + "," + (cy + 5.5).toFixed(1) + "\"/>";
		case "vault": // House Kundarak Vault Arch
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + (cx - 5.5).toFixed(1) + "," + (cy + 5).toFixed(1) + " L " + (cx - 5.5).toFixed(1) + "," + (cy - 1).toFixed(1) + " A 5.5,5.5 0 0 1 " + (cx + 5.5).toFixed(1) + "," + (cy - 1).toFixed(1) + " L " + (cx + 5.5).toFixed(1) + "," + (cy + 5).toFixed(1) + " Z\"/>";
		case "cog": // House Cannith / The Cogs
			return "<circle class = \"hm_Atlas_Glyph\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"4.8\" stroke-dasharray = \"3 2\"/>";
		case "obelisk": // The Twelve
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + x + "," + (cy - 6.5).toFixed(1) + " L " + (cx + 3.5).toFixed(1) + "," + (cy - 2).toFixed(1) + " L " + (cx + 3).toFixed(1) + "," + (cy + 6).toFixed(1) + " L " + (cx - 3).toFixed(1) + "," + (cy + 6).toFixed(1) + " L " + (cx - 3.5).toFixed(1) + "," + (cy - 2).toFixed(1) + " Z\"/>";
		case "sharn": // Sharn Twin Spires + Skybridge
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + (cx - 6).toFixed(1) + "," + (cy + 6).toFixed(1) + " L " + (cx - 4).toFixed(1) + "," + (cy - 6).toFixed(1) + " L " + (cx - 2).toFixed(1) + "," + (cy + 6).toFixed(1) + " M " + (cx + 2).toFixed(1) + "," + (cy + 6).toFixed(1) + " L " + (cx + 4).toFixed(1) + "," + (cy - 6).toFixed(1) + " L " + (cx + 6).toFixed(1) + "," + (cy + 6).toFixed(1) + " M " + (cx - 4).toFixed(1) + "," + y + " L " + (cx + 4).toFixed(1) + "," + y + "\"/>";
		case "tree": // Eveningstar / Forests
		case "grove":
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + x + "," + (cy - 6.5).toFixed(1) + " L " + (cx + 5.5).toFixed(1) + "," + (cy + 2).toFixed(1) + " L " + (cx - 5.5).toFixed(1) + "," + (cy + 2).toFixed(1) + " Z M " + x + "," + (cy + 2).toFixed(1) + " L " + x + "," + (cy + 6).toFixed(1) + "\"/>";
		case "castle": // Barovia / Lamordia / Wheloon
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + (cx - 6).toFixed(1) + "," + (cy + 5.5).toFixed(1) + " L " + (cx - 6).toFixed(1) + "," + (cy - 4).toFixed(1) + " L " + (cx - 3).toFixed(1) + "," + (cy - 4).toFixed(1) + " L " + (cx - 3).toFixed(1) + "," + (cy - 1).toFixed(1) + " L " + (cx + 3).toFixed(1) + "," + (cy - 1).toFixed(1) + " L " + (cx + 3).toFixed(1) + "," + (cy - 4).toFixed(1) + " L " + (cx + 6).toFixed(1) + "," + (cy - 4).toFixed(1) + " L " + (cx + 6).toFixed(1) + "," + (cy + 5.5).toFixed(1) + " Z\"/>";
		case "ship": // Sea / Saltmarsh / 3BC
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + (cx - 6.5).toFixed(1) + "," + (cy + 2).toFixed(1) + " L " + (cx + 6.5).toFixed(1) + "," + (cy + 2).toFixed(1) + " L " + (cx + 4).toFixed(1) + "," + (cy + 5.5).toFixed(1) + " L " + (cx - 4).toFixed(1) + "," + (cy + 5.5).toFixed(1) + " Z M " + x + "," + (cy + 2).toFixed(1) + " L " + x + "," + (cy - 6).toFixed(1) + " L " + (cx + 5).toFixed(1) + "," + (cy - 1).toFixed(1) + " Z\"/>";
		case "pyramid": // Sands
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + x + "," + (cy - 5.5).toFixed(1) + " L " + (cx + 6.5).toFixed(1) + "," + (cy + 5).toFixed(1) + " L " + (cx - 6.5).toFixed(1) + "," + (cy + 5).toFixed(1) + " Z\"/>";
		case "fey": // Feywild crescent
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + (cx + 2).toFixed(1) + "," + (cy - 5.5).toFixed(1) + " A 5.5,5.5 0 1 0 " + (cx + 2).toFixed(1) + "," + (cy + 5.5).toFixed(1) + " A 4,4 0 1 1 " + (cx + 2).toFixed(1) + "," + (cy - 5.5).toFixed(1) + " Z\"/>";
		case "crypt": // Necropolis / Orchard / Catacombs
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + x + "," + (cy - 6).toFixed(1) + " L " + x + "," + (cy + 6).toFixed(1) + " M " + (cx - 4.5).toFixed(1) + "," + (cy - 2).toFixed(1) + " L " + (cx + 4.5).toFixed(1) + "," + (cy - 2).toFixed(1) + "\"/>";
		case "portal": // Hall of Heroes / Meridia / Demonweb
			return "<circle class = \"hm_Atlas_Glyph\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"5\"/><circle class = \"hm_Atlas_Glyph\" cx = \"" + x + "\" cy = \"" + y + "\" r = \"2\"/>";
		default: // Mountain / Crag / Cavern / Arch / Spire
			return "<path class = \"hm_Atlas_Glyph\" d = \"M " + (cx - 6).toFixed(1) + "," + (cy + 5).toFixed(1) + " L " + (cx - 1.5).toFixed(1) + "," + (cy - 5).toFixed(1) + " L " + (cx + 2).toFixed(1) + "," + (cy + 1).toFixed(1) + " L " + (cx + 4).toFixed(1) + "," + (cy - 2).toFixed(1) + " L " + (cx + 6.5).toFixed(1) + "," + (cy + 5).toFixed(1) + " Z\"/>";
	}
}

