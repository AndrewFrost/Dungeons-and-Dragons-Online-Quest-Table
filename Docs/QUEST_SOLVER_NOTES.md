# In-Quest Routing — Handoff Notes

Shared working memory for **any AI agent or human** working on the in-quest routing / Quest Solver V2.
Agents cannot see each other's chat history — **this file is the handoff**.

> **Agent rules**
> 1. Read this whole file before touching solver code.
> 2. At the end of every session, update the **Status board**, **Open problems**, and append to the **Session log**.
> 3. Work is often interleaved with unrelated fixes elsewhere in the app. Log those side-fixes in the Session log too, so the next agent knows what else changed.
> 4. Prefer generic/automated fixes over new `quest_patches.json` entries. Each patch carries a `retire_When` — the goal is to shrink patches, not grow them.
> 5. Mark anything you have *not* verified in-app as a hypothesis.
> 6. **Terminology:** Avoid the word "mob" for individual monsters/enemies; use **monster** or **enemy** in UI copy, docs, and new code (reserve "mob" strictly for a crowd/group).

---

## Goal

Automatically produce a correct, near-optimal in-quest route (objectives, gates, levers, optionals, chests, exit) for any quest, from `.dat` extraction plus minimal surgical patches. A small set of deliberately hard **test quests** stands in for the mechanics the other ~600 quests contain.

## Pipeline map

| Stage | File | Notes |
|---|---|---|
| `.dat` decoding / 3D core | `Scripts/ddo_3d_map_renderer_core.ps1`, `Scripts/ddo_dat_decoder.ps1` | DDO install auto-resolved (`C:\Program Files (x86)\StandingStoneGames\...`). `MaxBagDepth=2048` parses 99.93% of Section-3 records (0 failures). |
| Encounter, gate & keyword extractor | `Scripts/extract_quest_encounters_and_gates.ps1` | **Run BEFORE compiler.** Extracts 84k mobs, wires lever/encounter gates, blocks script-controller hubs (`HubThreshold=8`), and writes offline keyword cache `wiki_exports/quest_script_keywords.json`. |
| Objective DAG / gates / StateGraph compiler | `Scripts/compile_quest_solver_v2.ps1` | **Run AFTER extractor.** Reads `0x79` progression + optionals, `wiki_exports/quest_script_keywords.json`, wiki `objective_N` text, and `quest_patches.json`. Writes clean `completion_Graph` into `JavaScript/Map_Data/quests/<pack>.js`. Run with `-Quests "A,B"`, `-PackFilter`, `-All`, `-DryRun`. |
| 3D NavMesh | `Scripts/build_quest_navmesh_3d.ps1` | 0.20m XY × 0.10m Z voxels → convex polys + portal edges + off-mesh jump/mantle/drop/ladder links. Same CLI as compiler. |
| Hand patches | `Scripts/quest_patches.json` | Schema documented in its `_schema` block. |
| Integrity verification | `Scripts/verify_project.ps1` | **Always run last.** Enforces 0 errors across manifests, quest graphs, door edges, objective reachability, cycles, and UI copy leaks. |
| Runtime solver + map UI | `JavaScript/quest_Interior_Maps.js` (~7.6k lines) | Key entry points below. |
| Movement constants / per-quest water & air profiles | `JavaScript/game_Reference.js` (`DDO_QUEST_WATER_CURRENT_PROFILES` ≈ L2829) | |
| Chunk loading | `JavaScript/map_Data_Loader.js`, `JavaScript/quest_Map_Manifest.js` | |

**Runtime entry points in `quest_Interior_Maps.js`** (line numbers approximate, as of `c9a2234`):
- `solve_Optimal_Quest_Interior_Route` (~L2623) — main solver; variant selection (~L2735), DDoor channels (~L2774–2880), `record_Visit`.
- `compute_Quest_NavMesh_Path` (~L1919) / `compute_Quest_3D_Path` (~L2415) / `compute_Quest_3D_Field` (~L1263) — pathing; swim/lava/wade speeds, FF glide, funnel pull (`_pull_Funnel_Corridor`).
- `is_Quest_Door_Passable` (~L1147) — door + gate logic (AND / OR / M_OF_N / ORDERED).
- `get_Quest_Graph_Index` / `get_Quest_NavMesh_Index` / `collect_Doors_For_Transition` — graph construction.
- Physics profile assembly (~L955–1000): water current, air jets, DDoor profile.
- User-state helpers at top of file: random walls (`toggle_Quest_Random_Wall`), forced waypoints, DDoor skips, variant selection, optional/chest overrides.

---

## Status board

| Quest | Pack file | Archetype | State | Summary |
|---|---|---|---|---|
| Heyton's Rest | `f2p_korthos.js` | item_retrieval | ✅ **Good** | Easy step-by-step starter/benchmark quest. Treat as regression test. |
| The Crucible | `ruins_of_gianthold.js` | parallel_trials | 🟡 **Close** | A few routing mistakes; maze simplified; walls/gates bypassed; swims upstream. |
| Bastion of Power | `the_devils_of_shavarath.js` | sequential_chain | 🟠 **Preliminary** | Random wall routing partly works; heads to the end but takes shortcuts that don't exist. |
| The Shadow Crypt | `the_necropolis_part_2.js` | parallel_trials | 🟠 **Preliminary** | Objectives oversimplified; not instance-aware; bad navigation; map needs work. |
| The Pit | `f2p_house_deneith.js` (confirmed no duplicate in `f2p_harbor.js`) | sequential_chain | 🔴 **Messy** | Physics OK; misplaced nodes cause cascading errors; 2D map is confusing. |
| Catastrophe | `f2p_marketplace.js` | sequential_chain | 🔴 **Very preliminary** | Simple map; misplaced nodes and spawners. |
| Housekeeping | `the_lost_gatekeepers.js` | hub_spoke (layout only) | ⚪ Not a focus | Only custom layout + teleport links. |

### Heyton's Rest — ✅ Good
- Patch: 6 added nodes (doors, lever, boss), removes `obj_final`/`lever_5`, gate `gate_3crest_barrier` (AND), `recall_On_Complete`.
- `retire_When`: automated NPC-gate, east lever and one-way secret door inference.
- **Action:** re-check after any solver change; it's the regression benchmark.

### The Crucible — 🟡 Close
User-reported issues:
- A few routing mistakes.
- The maze is **simplified** instead of solved by a proper automated solution finder.
- **Bypasses walls and gates** it shouldn't pass.
- **Swims upstream through currents** it shouldn't be able to, and faster than the alternative paths.

Patch facts:
- Edge modifier `mod_crucible_current`: `lever_current` drops the current tier from 90 to 20 on cells 24–32, 58–64.
- Variant selector `crucible_crest_config` (config_1/2/3). **Config 1 deliberately routes a "socket North crest through wall bars (skips Valve J)".** That's an intentional real-game trick. Keep it separate from the unwanted wall bypasses when debugging.
- Removes `pin_19`, `obj_cru_champs`. 12 added nodes (talk, collects, valve, optionals, gate encounter, boss).

Hypotheses (unverified):
- The current penalty may be direction-agnostic or applied in only one of the two path functions (`compute_Quest_NavMesh_Path` vs `compute_Quest_3D_Field`). Check that upstream swimming against tier 90 is costed as impassable or very slow.
- Wall/gate bypass could come from NavMesh portal edges that aren't sealed by door/gate state, or from off-mesh jump/mantle links crossing bars.

### Bastion of Power — 🟠 Preliminary
User-reported issues:
- Partial support for blocked-path routing. It heads toward the end but takes **shortcuts that don't exist**.

Patch facts:
- `meta_Patch.random_Walls`: wall list with edge pairs, e.g. `bop_w_1f_west` edge `[112,99]`, `bop_w_1f_center`, …. The user toggles them via `toggle_Quest_Random_Wall`.
- Floors: `pocket_3` = 1F Courtyard (entry), `pocket_2` = 2F Ramparts, `pocket_1` = 3F Battlements. Teleports `tp_bop_1f_to_2f`, `tp_bop_2f_to_3f`.
- `retire_When`: automated 3-input LeverMaster and pocket-portal naming.

**Requested analysis (next):**
- Is the wall randomization only a **small set of discrete layouts**?
- If so, can the layout be **identified from a few early observations** (objects, walls, enemies, spawns visible near the entry) and the walls then routed automatically, instead of toggling each one?
- Start by checking the `.dat` for wall/door spawn groupings or random-selector objects.

### The Shadow Crypt — 🟠 Preliminary
User-reported issues:
- Objectives **oversimplified**.
- **Not instance-aware.**
- Navigation is wrong. The **map needs work**.
- Complicated quest: connections in **each instance** must be examined thoroughly.

Patch facts:
- `schematic_Mode: shadow_crypt_chromatic`.
- Quest-only DDoor item "Death's Door": 2 charges, 30s cooldown.
- Variant selector `shadow_crypt_east_color` (red/green/…), with hand-written solo/duo routes in the option notes.
- 9 teleports `tp_sc_*` (hub→r1, r1→g1, …, gears, boss, vamp).
- `retire_When`: automated chromatic portal graph inference decoding the room-color randomization.

Next:
- Like Bastion: enumerate the real instances, find what identifies each early, and give each instance its own correct portal graph.

### The Pit — 🔴 Messy
User-reported issues:
- Physics seem right.
- **Many nodes misplaced**, causing a cascade of errors.
- The map is very confusing in 2D. Layering helps, but it's not good enough yet. **Explore alternative presentations.**

Patch facts:
- `schematic_Mode: pit_vertical`. Edge modifier `mod_pit_jets` (furnace steam updrafts after `obj_pit_c1_backup`). 11 added nodes (puzzles, valves, objective, optional, chest).
- `retire_When`: automated VolumeTrigger DestinationDID binding resolving all 9 rooms and the Top Shaft spawn.
- ✅ Verified 2027-01-01: **no duplicate in `f2p_harbor.js`** — `"The Pit"` only lives in `f2p_house_deneith.js` (`f2p_harbor.js` only mentioned `"The Pit"` inside room labels for *Bringing the Light* and *Frame Work*).

### Catastrophe — 🔴 Very preliminary (ACTIVE)
User-reported issues:
- A mess overall, but the map is simple. Mostly **misplaced nodes and spawners**. Fixing those should resolve most problems.

`.dat` facts (2026-12-31):
- Quest weenies: `0x7903A8E0` (dungeon quest, area `0x7003A8DF`, landblock `0x80210295`, region 1), `0x7903A8E1` (story wrapper), `0x7903A8E2`.
- 14 sequential completion conditions (`Quest_MustFulfillAllCompletionConditions=true`, each revealed by the previous one). Keywords: `*investigate`, `*end_dragon` (umbrella), `*intro_npc`, `*agro_first`, `*dairy`, `*artificer`, `*yarn_merchant`, `*ball_roll`, `*crystal_updated`, `*milk_updated`, `*mimic_talk`, `*mimic_defeat`, `*comfort_dragon`, `*finish_talk`. The patch's order (obj_cat_max → … → obj_cat_finish) matches conditions 3–14.
- Optionals: `*mephit_defeat` (+20%, revealed by Trigger_4 / DestinationDID `0x7000279C`), `*rustmonster_defeat` (+10%, Trigger_5 / `0x7000279D`).
- 12 DM volume triggers (`Quest_Trigger_N`, PlayerArrived + DestinationDID `0x70002799…0x700027A4`). These could serve as room anchors.
- Weenies spawned in the block (from Section-2 link names): `npc_flavor_kittydragon_argo_start`, `…_argooutside`, `…_merchant1/2/3`, `…_door`, `npc_flavor_special_jimothy`, `mn_rat_kittydragon_pax_npc_murph` (3 spawn spots), `mn_reddragon_kittydragon_pax_npc_edmund` (3 spawns), `mn_mimic_…_boss_mimic`, `mn_mephit_…_miniboss_fire`, `mn_rustmonster_…_miniboss_rust`, `st_mkt_fountain_wall_a_milk`, `int_relay_start`, `int_relay_mirror_gothic` (crystal beam), `int_chest_u65_kittydragon_pax`, `wp_spell_door_dimension`, `DMText_VolumeTrigger_20meter_12`.

Diagnosed problems:
- **Patch node coordinates are hand-estimated.** Most sit on a ~72.2px grid (cell centers). Several are duplicated: `obj_cat_weaver` = `obj_cat_twine` (same point, yet the weaver says the yarn is "in a storeroom to the south"); `obj_cat_olivia1` = `enc_4` (Rust Monster miniboss, which is actually near c78); `obj_cat_finish` has the same u,v as `obj_cat_max`.
- **Extractor room/bracket localization collapses unrelated objects onto two hub points**: (824.8, 641.9) c63 gets Edmund, merchant3, door NPC, relay mirror and the cow; (843.0, 993.1) c77 gets the chest, Edmund, argooutside and the rune. That's the BFS anchoring through a shared controller node. It's a **generic extractor bug**, likely also behind The Pit's cascade.
- **Root gap (CONFIRMED 2026-12-31): exact positions for 0x04 objects are not in the client data.** The 0x04 objects are dynamic or generator-spawned: NPCs, levers, fountain, bosses. Their positions are almost certainly server-side. Evidence:
  1. Landblock `0x80210295` is fully accounted for. EnvCells (0–43,411) have bags that hold only Appearance/Scale. Section 1 (43,431–291,906) is 1,852 0x01 records with 100% coverage and contains no 0x04 records. Section 2 is links only. Section 3 is 2,242 bags, 95.6% decoded.
  2. The remaining 4.4% of Section 3 is 8 LeverMaster bags the bag skipper can't parse. They contain script keywords (see below), not coordinates.
  3. A byte scan of **every DID** in cell 1–4, gamelogic, general, local_English and map 1–4 (about 3 GB decompressed) finds this block's 0x04 instance header (`0x04102950`) **only** in the block itself.
  - Mesh, surface and highres weren't scanned; they hold geometry and textures.
  4. The schema (`0x34000000`) defines `GeneratorTracker_Output_GeneratorPositions`, `GeneratorTracker_Output_Generator` (a Position type), `…_Generator_PositionSetID_Property` and `…_GeneratorProfile_PositionSetID_Property`. So the formation / position-set concept exists. But a scan of every archive finds those keys **only in the schema itself**: the tracker output and position-set tables aren't shipped.
  - → Stop hunting. Improve the estimators instead.
- **New estimator signals found:**
  - **Undecoded LeverMaster bags carry objective keywords.** inst `0x66` → `crystal_updated`, `0x67` → `milk_updated`, `0x63` → `rustmonster_defeat`, `0x5D` → `mephit_defeat`, plus `0x08`, `0x69` and `0x3D` (BecomeMonster/StartPatrol/OnScriptLink event table). ✅ **Parser FIXED 2026-12-31** (see Session log). List them with `ddo_dat_decoder.ps1 -Mode Scripts -Did 0x80210295 -Query Keyword`.
  - NPC dialogue keywords (`*intro_npc`, `*dairy`, `*artificer`, `*yarn_merchant`, `*finish_talk`, …) appear **only** in the quest record `0x7903A8E0`. No NPC template or block script contains them; they're presumably fired by server-side dialogue. Bind talk objectives by NPC identity and role instead (`npc_flavor_kittydragon_argo_start` / `argooutside` / `merchant1-3` / `door`).
  - **`Light tiny npc light` 0x01 statics**: lights designers place on NPCs, giving exact candidate NPC anchors. Catastrophe has 5, at uv ≈ (420,583), (724,945), (707,939), (824,607), (387,63). Not yet matched to specific NPCs.
  - **Static twins**: a dynamic weenie often sits on a static with the same model name, e.g. `st_mkt_fountain_wall_a_milk.wc` (unlocalized) vs `st_mkt_fountain_wall_a.entity` at (879.2, 987.0) c75. Unverified.
  - DM volume triggers and exact patrol/spawn points (like Murph's) as room anchors.
- Exact anchors that do exist: Murph's 3 spawn points (c198 near the crystal, c3 near the start, c31), and 1,849 0x01 statics, e.g. `st_mkt_fountain_wall_a.entity` at (879.2, 987.0) c75.

Geometry → map transform for `catastrophe`: `u = 3.610·x + 414.0`, `v = −3.610·y + 786.4` (fit error 0.23px).

Patch facts:
- Replaces the start cell. Teleports `tp_enclave_streets`, `tp_boss_interior`. 14 added nodes (talk NPCs, gate encounter, 3 levers, boss, optionals). Removes `obj_final`.
- `retire_When`: automated multi-component portal stitching and NPC script-link binding.

---

## Open problems (cross-cutting)

1. **Walls/gates/currents not respected** (Crucible, Bastion, Shadow Crypt). Likely one shared root cause in how NavMesh connectivity respects door/gate/wall/current state. Fixing it generically should help several quests at once.
2. **Instance/variant detection** (Bastion, Shadow Crypt, Crucible crests). We want a generic "identify instance from early observations → pick graph" mechanism instead of per-quest manual pickers.
3. **Node placement accuracy** (Pit, Catastrophe). Misplaced extracted nodes and spawners. Improve the extractor (VolumeTrigger destinations, spawner positions) rather than patch node by node.
4. **Maze solving** (Crucible). Replace the hand simplification with an automated state-space search.
5. **Vertical map presentation** (Pit). 2D layering isn't enough.

## Agreed next-phase roadmap (prototype on the 6 test quests first!)

All new features below should be prototyped and visually verified on the **6 test quests** (`Heyton's Rest`, `Catastrophe`, `The Pit`, `The Crucible`, `The Shadow Crypt`, `Bastion of Power`) before rolling out to all 599 quests.

1. **Detailed Enemy Pins, Dynamic Pack Cap & Perception/Aggro Layer:**
   - Replace the flat 22-pack truncation with size-scaled clustering (never drop localized enemies; stop burning pack slots on Tier-4 guesses).
   - **3-tier map representation** (toggleable overlay alongside group packs, for auditing placement accuracy):
     1. **Individual enemy pins** (`exact`-localized monsters + named bosses) at true coordinates (no ±12px cell-center clamp).
     2. **Room conglomerates** (`"4 Orc Warriors, 2 Orc Shamans"`) for `room`/shared-generator anchors.
     3. **Distinct "Unlocalized Quest Enemies" HUD indicator/drawer** for genuinely unknown-location monsters (rather than fake dots scattered on random rooms).
   - **Perception, Aggro & Dungeon Alert signals** (all confirmed in `0x34000000` schema): `AI_SeeingAbility` / `_Value` / `_AllAroundVision`, `AI_HearingAbility` / `_Value`, `m_bIgnoresNoiseEvents`, `m_bUseWideDetect` / `_DeepDetect`, `BehaviorState_Asleep`, `AI_EntranceRange`, `AI_Entrance_TriggerFriendsToEnter`, `m_fLeashDistance`, `AI_TurretAttacker`, `Dungeon_Alert_Threshold_1..4`.
   - **Fuzzy-radius engagement math:** Exact enemies = geometric aggro/LOS pull + social neighbors; room conglomerates = soft engagement probability over uncertainty radius (~12–15m); unknown-location enemies = expected background engagement scaled by fraction of dungeon floor area traversed; speedrun skipping tracks active non-turret chasers against quest DA thresholds.
2. **The Crucible — NavMesh Wall/Gate Sealing & Directional Water Currents** (shared root cause for wall/shortcut bypasses in Bastion & Shadow Crypt too), plus automated maze state-space solver.
3. **Bastion of Power — Discrete Random-Wall Instance Analysis** (check `.dat` Section-2/3 scripts via `-Mode Scripts` for discrete layout selectors identifiable from early rooms) & **Catastrophe** misplaced-node polish (using `Light tiny npc light`, Murph's 3 exact spawns, `st_mkt_fountain_wall_a.entity` static twin, and wiki map).
4. **The Shadow Crypt** (instance-aware chromatic portal graph + map overhaul) & **The Pit** (node placement cascade + vertical presentation).
5. **Objective DR/Immunity Warnings & Gear/Snapshot Swap Thresholds (`quest_Combat_Sim.js` / `gear_Planner.js`):**
   - **Flat seconds (`Δt`) is the mathematically exact optimization currency** for whole-life / fixed-session `W/T` (saving 30s has identical `W`-value on a 2-min or 20-min quest!). Show `%` only as human context in tooltips.
   - DR/Immunity warnings: 🟡 `≥ 20s` lost; 🔴 `≥ 60s` lost **or** any mandatory boss where effective DPS drops `≥ 70%` ("Immunity Wall", e.g., VoN Iron Golem), distinguishing bypassable swaps vs. hard immunities.
   - Four swap buckets (**Combat DR/debuff weapons**, **Skill-check breakpoints**, **Pre-buff casting**, **Sentient Filigree / Stat Snapshot swaps** like Trance or *For Cormyr!*), all gated by a configurable **minimum net seconds saved per swap** threshold.
6. **Optional Sectional Stealth (deferred — user has extra points to share before implementing):**
   - **OFF by default.** Local per-segment cost-benefit (`stealth burst` vs. `combat` vs. `zerg`) with backstab-pull safety check before the next stealth-break, and **party awareness** (disabled on shared spine when allies aren't stealthing; enabled on isolated parallel split wings).

---

## Session log

Append newest at the bottom. Format: date, agent/model, what changed, what's next.

- **2026-12-31, Claude (Antigravity):** Created this file from repo analysis (`c9a2234`) plus the user's status report. No code changes yet.
- **2026-12-31, Claude (Antigravity):** Started on **Catastrophe** (user's choice: simplest map, may expose shared issues). Decoded the quest weenies and probed landblock `0x80210295` with read-only scratch probes. These reuse `QuestPlacementExtractorV8` from `extract_quest_encounters_and_gates.ps1` via an in-memory copy and don't modify repo scripts. Findings are in the Catastrophe section. Still no repo code changes.
- **2026-12-31, Claude (Antigravity):** Exhaustive search for 0x04 positions. **Not in client data** (Gemini was right); evidence is in the Catastrophe section. Found new estimator signals: undecoded LeverMaster bags carrying objective keywords, NPC lights, static twins. User's fallback for hard cases: wiki hand-made maps plus walkthroughs plus internal files. `/loc` is judged not worth it unless it would measurably help tune predictions.
- **2026-12-31, Claude (Antigravity): Parser fix in `Scripts/ddo_dat_decoder.ps1`** (the only repo code change so far):
  1. `SkipTypedValue` depth limit raised from 16 to 96. Each nested bag costs 2 depth units, and `Entity_InstanceScriptTable` script graphs nest about 12 levels deep, so every LeverMaster/event-table bag was being rejected.
     - **Section-3 coverage across all 1,182 quest landblocks: 87.11% → 99.89%.** Failed record headers: 12,408 → 4. About 16 MB of property data is now readable.
     - Extractor dry run on `f2p_marketplace` (no writes): enemies 1750 → 1755, Tier-1 exact 391 → 395, True-Seeing mobs 277 → 287, quests with Dungeon Alert overrides 0 → 1, encounter pins 296 → 297.
  2. New `DdoDatEngine.FlattenPropertyBag(b, start, nameFilter, engFs)`: a depth-unlimited leaf walk. `DecodePropertyBag` still truncates at depth 8 (`{...}`).
  3. New CLI mode `-Mode Scripts -Did 0x802xxxxx [-Query …]`. It lists each Section-3 node's `DungeonEvent_ScriptedEventKeyword` / `LinkTarget_Name` / `DestinationDID` / `RunScript_ID`.
  - **Not yet done:** wiring keyword → node bindings into `compile_quest_solver_v2.ps1` (would replace hand `bind_Conditions`), and re-running the extractor for real (writes quest packs). Both await user go-ahead.
- **2026-12-31, Claude (Antigravity): Room-geometry spawn-prior experiment** (user idea: base models spawn formations at fixed offsets). Method:
  - Ran 560 interior quest dungeons and collected 39,276 exact points (30,853 0x01 patrol/spawn markers, 8,423 exact mobs).
  - Converted each point into the local frame of its EnvCell room mesh (`0x01xxxxxx`), then checked whether the same mesh in a **different, non-clone** dungeon has a point at the same local offset. Clone = at least 50% identical cells.
  - Baseline: the same test with the offset rotated to a random yaw.
  - Results:

    | Radius | Repeat rate (all points) | Random baseline | Lift |
    |---|---|---|---|
    | 0.1 m | 5.9% | 3.4% | 1.8× |
    | 0.25 m | 22.7% | 15.7% | 1.4× |
    | 0.5 m | 46.8% | 33.2% | 1.4× |
    | 1 m | 70.3% | 52.9% | 1.3× |

    A 40-dungeon pilot had shown 2.7–4.4×, but that was mostly **clone dungeons**: 87k–113k comparisons were skipped as clone pairs.
  - **Conclusion:** there are no copy-paste formations tied to room meshes in client data. The position-set tables are server-side (see 0x34 schema note). Room shape is only a **weak soft prior** on where spawns sit within a room.
  - Useful by-products:
    - **Clone dungeons are common.** Positions verified in one clone (wiki map / walkthrough) transfer exactly to the others.
    - Room-level assignment (which cell or room a generator is in) is the problem worth solving; within-room offset matters much less.
- **2026-12-31 / 2027-01-01, Claude → Gemini handoff & completion (verified 0 errors):**
  1. **Decoder (`Scripts/ddo_dat_decoder.ps1`):** Investigated the last 4 unparsed records (`Delirium` ×3 + `Killing Time` ×1) — all were deep sequential script chains nesting past 96. Raised `MaxBagDepth` to `2048`. **All 1,182 quest landblocks now parse at 99.932% byte coverage with `0` failed header attempts** (1,284,039 records; the remaining 0.068% are cross-block trailer tables, not property bags).
  2. **Extractor room-assignment nudges (`Scripts/extract_quest_encounters_and_gates.ps1`):**
     - Hold-out A/B benchmark over **11,379 exact-linked nodes across 1,211 landblocks**:
       - Blocking non-generator script-controller hubs (`HubThreshold = 8` distinct partners): median error **6.1m → 5.5m**, mean **15.6m → 14.9m**, ≤5m **47.1% → 48.5%** (the ~300 estimates withheld averaged ~36m error).
       - Every anchor-picking alternative (cluster/medoid/nearest-ID) was **worse** than plain centroid (>40m misses rose from 10.7% to 12–13%), so centroid stays and dead A/B scaffolding was removed.
       - Hold-out accuracy by precision label: `exact` = **0.0m median, 0.0m p75, 97.0% ≤ 10m, 1.1% > 40m** (n=3,106); `room` = **12.5m median, 27.1m p75, 43.9% ≤ 10m, 13.9% > 40m** (n=7,350); `bracket` = **23.6m median** (n=12).
     - Added Tier-4 chamber pool extension (`11` disconnected/small-start quests fixed) + controller-hub blocking (`1,873` hubs blocked). Stacked encounter pins dropped **9.6% → 8.3%** (`449 → 410` stacks; `3+` stacks `100 → 79`). Remaining 22/22-stacked quests (e.g. *The End of the Road*) only have 4-cell placeholder geometry.
     - Exported **4,740 Section-3 script keywords across 427 quests (1,805 anchored)** into the offline build cache `wiki_exports/quest_script_keywords.json` (573 KB, gitignored) instead of bloating public browser chunks (`JavaScript/Map_Data/quests/*.js`) with +734 KB of raw internal `.wc` IDs.
  3. **Solver V2 compiler (`Scripts/compile_quest_solver_v2.ps1`):**
     - Wired `wiki_exports/quest_script_keywords.json` with strict precision & reachability gates (informed by the hold-out benchmark):
       - Synthesize new `kw_*` objective nodes ONLY from **`exact`-precision** (97% ≤ 10m) reachable anchors, with clean player-facing `detail` (no `.dat` / raw `.wc` UI copy leaks!).
       - Bind/promote existing `encounter` nodes (`kwEncBind` / `kwOptBound`) ONLY for **`exact`/`room`** reachable encounters (never random Tier-4 `estimated` chambers!).
       - Future refinement noted: prevent multiple non-boss conditions from binding to the same generic `enc_*` pack (e.g. `Quarantine` → `enc_17`).
     - Ran the full canonical pipeline (`extract_quest_encounters_and_gates.ps1` → `compile_quest_solver_v2.ps1 -All` → `verify_project.ps1`):
       - **598 quests compiled** (`74 verified` [up from 6], `272 objective_guided`, `252 explore_only`), **1,095 / 3,774** conditions spatially bound (`291` encounter-matched, `48` exact keyword objectives synthesized), **2,042** optional XP values synced from binary, **90** optionals auto-bound.
       - All 6 benchmark quests verified clean (`Heyton's Rest`, `Catastrophe`, `The Pit`, `The Crucible`, `The Shadow Crypt`, `Bastion of Power`).
       - **`Scripts/verify_project.ps1`: ALL CHECKS PASSED (0 errors).**
  - **Next up:** Pick up Catastrophe's hand-estimated node positions (using wiki map + `Light tiny npc light` anchors + Murph's 3 exact spawn points + `st_mkt_fountain_wall_a.entity` static twin), OR tackle Crucible wall/current routing / Bastion instance layout analysis.

## Tooling notes

- `Scripts/ddo_dat_decoder.ps1` inspects property bags and cells: `-Mode Search -Query "<name>"` (≈20s), `-Mode Inspect -Did 0x79…` (quest/weenie bags), `-Mode Dungeon -Did 0x802x…` (EnvCells + portals), `-Mode Scripts -Did 0x802x…` (per-node script keywords and link targets), plus `Registry`, `Pins`, `Strings56`.
- Cell record layout (from the core interior renderer): `[flags (0x1B|0x20)][reg][bx][by][u16 cellIdx][x y z][quat w x y z if 0x20][u32 ?][u32 mesh 0x01xxxxxx][u32 nPortals][15B per portal …]`. The mesh DID identifies the room shape, which prefab rooms reuse across dungeons.
- Object placement lives in `extract_quest_encounters_and_gates.ps1` → `[QuestPlacementExtractorV8]::ExtractBlock(...)`. It returns `Entities01` (exact statics), `NodePos` (0x04 positions with precision exact/room/bracket), `Mobs` and `LeverDoorWires`. Section-2 link records are `[ASCII name][u32 idx][marker 0x040FFFF0 or 0x04000000][srcInst][srcHi][dstInst][dstHi][type]`. Generator links are named `Link [<weenie>.wc] to [Generator…] type [Generator]`, which gives you the weenie identity of each 0x04 node.
- Quest → landblock mapping: `wiki_exports/map_coverage_audit.json` (`region`, `primaryBlock`, `blocks`).
- Running `.ps1` files needs `powershell -NoProfile -ExecutionPolicy Bypass -File …` (dot-sourcing in an inline command is blocked by execution policy).
