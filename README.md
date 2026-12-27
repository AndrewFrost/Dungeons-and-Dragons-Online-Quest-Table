# Dungeons & Dragons Online — Quest Table

A fast, zero-backend, single-page interactive quest optimizer and tracker for **Dungeons & Dragons Online (DDO)** covering **968 entries** (Heroic, Epic, and Legendary quests, raids, challenges, wilderness adventure areas, non-adventure quests, and seasonal events).

**Live App (GitHub Pages):** `https://andrewfrost.github.io/Dungeons-and-Dragons-Online-Quest-Table/` *(enable GitHub Pages on `master` / root in repository Settings → Pages)*

---

## Key Features

- **Quick View Modes:** Instant 1-click workspace switching between **Full View** (your custom column layout), **Tracker**, **Best Quests**, **Route Builder**, **Loot Finder**, and **Favor & Reaper**, each with a synced quick-control bar.
- **Interactive 2-Layer World Atlas & Hub Maps:**
  - **World Atlas (`1220 × 740`):** Zoomable/pannable cartographic overview of Stormreach, Eveningstar, Sharn, and major hubs with hover W/T & live LFM previews, custom landmark sprite slots (`DDO_WORLD_ATLAS_LANDMARK_SPRITES`), and a **`🗺 View Route on Map`** bridge from *Suggest Optimal Next Route* with clickable multi-hub session route chips.
  - **Interactive Hub Maps:** Detailed hub view (live for **The Marketplace**, with 11 additional core hubs pre-cropped in `Images/Maps/` for upcoming mapping) featuring scroll-wheel zoom & click-drag pan, pixel-snapped in-game icons (`disp_U/disp_V` aligned to map art while keeping exact `/loc` meter routing internally), hover tooltips for NPCs/taverns/teleporters/trainers, and floating Back-to-Atlas navigation.
  - **Predictive Mid-Hub Teleportation & Realistic DDO Exit Physics:** Evaluates **Direct In-Quest Teleport** vs. **Quest Recall** (`6s` editable, faster with Dimension Door) — since both incur one dungeon-exit loading screen, the router compares `(TP_Cast − Recall_Sec) + Walk(Spawn → B)` vs. `Walk(Exit_A → B)` and displays dashed teleport jump arcs whenever teleporting beats walking.
  - **Right-Click Context Menu, `Skip This Life` (`⏭`) & Live Auto-Advance:** Right-click any quest or teleport node on a Hub Map to skip a quest for the current life (auto-resets on TR/ETR), log a run, or edit Recall / Load / Teleport / Hall of Heroes (`25s` relog default) timings inline. Completing a quest via Live DDO Audit or checking `✓` automatically advances the map sweep origin to the next optimal exit or teleport (with `[Actually Recalled?]` / `[Used Teleport?]` / `[Reset]` controls and full `Ctrl+Z` step-back).
- **Full Difficulty, Reaper, Challenge & Level-Range XP Engine:** Casual through Reaper 10 plus relative-level Challenges (`+5` default offset capped at challenge max, automatic 6th-star tracking, first-time / delving / daily / tome / overlevel modifiers), and selectable **Experience Weight Modes** (`Flat`, `Level-Scaled % of Level XP`, or `Level-Bracket XP/min Normalized`).
- **Dynamic Turn-Aware Travel Map, Mobility & Tumble Physics, and Smart Next Route Optimizer:**
  - Models DDO loading-zone graphs, level/class auto-unlocked teleports (D12 at L1, Teleport at L7 / caster class, Royal Guard Mask & Greater Teleport at L11, Dragonmark of Passage, Expansion items, Guild Airship, and `25s`-weighted Hall of Heroes Passport), **Cluster Density** & **Hybrid Cluster Amortization** (`Soft ÷ √N`), and **Proximity transit minutes** shown inline on *Travel Time* (`0.27 + ~0.5`).
  - Built-in **Empirical Movement & Tumble Physics Engine** (`25 km/h` base, 11 build presets, Mount `180%`/`200%` vs. On-Foot + Leaps with public-hub `3s` fast recharge, plus additive **Tumble** `0 / 1–35 / 36+` with `2–6` charges and `8s` base recharge reduced `-0.5s` each by *Defensive Tumble*, *Trick Shot*, and *Legendary Trick Shot*) and raw DDO `/loc` portal coordinate importer (`Scripts/import_portal_locs.ps1`).
  - **Suggest Optimal Next Route:** Multi-step lookahead session route generator from your current hub (accounting for turn-aware travel hops, hub clusters, Sagas, flagging prereqs, 66h Raid Lockouts, and 7d Ransack) with 1-click conversion into a playable Quest Guide or interactive World Atlas route overlay.
- **Full DDO Wiki Bestiary, Monster Manual (Levels 1–36) & Modern Percentage DR:** Powered by **6,376 parsed DDO Wiki Bestiary monsters across 906 quests** displaying exact enemy sub-races (`Green Abishai`, `Black Abishai`, `Ice Spider`, `Iron Golem`, `Vampire`, `Erinyes`, etc.) with exact distinct-type counts, `📖` tinted indicators on official Monster Manual entries (all 95 entries across Prologue–Vol. 9 with automatic sub-race → MM XP rollup), `~` estimated kill markers with per-quest **Typical** & **Max** logging, and **stat-block-verified modern DDO combat defense pills** (`Magic -20%` dispellable Mantle of Invulnerability / +25 MRR, `Energy Abs. 50%` on Golems/Arcane Oozes/Wisps, `Fire/Acid/Elec/Cold Heals` absorptions, `Fire/Cold/Elec/Acid/Sonic Imm.`, `50%` Material/Alignment DR, `25%` Bludgeon/Slash/Pierce or `DR/-`, and `50%` Incorporeal Ghost Touch — including single bosses and rare/optional enemies). Also includes a customizable **Collectables Est. Pickup %** estimator with per-quest **Typical** & **Max** logging.
- **Loot, Chest Drop Rates, Item Tooltips & Raid Lockouts:** Named, Rare, Extra, Ingredient (including Heroic & Legendary Ravenloft `Vistani Totem` and Saltmarsh `Saltmeadow Hay`), Filigree, and Pet chest channels with integer drop weights, VIP/Elixir of Discovery/Djinn/Reaper bonuses, Average Sentient Exp & Reaper Fragments, **4,394 cleaned & decoded item tooltips**, **ML Range / Item Slot / Set Bonus filters**, **Loot Wishlist ("Expected Runs to Drop")**, **rolling 7-day Chest Ransack**, and **live 66-hour Raid Lockout timers**.
- **Suggested Quest Guides & Planners:** 5 built-in community leveling guides, custom route editor with repeats & flagging prereqs, `DDOGUIDE1:` / `#guide=` sharing, **Quest Tags** (`Dual Entrance`, `Tile Puzzle`, `Extreme Challenge` difficulty warning, curated `Often Skipped`), **Saga Banking**, **XP Curve Simulator**, **Account-Wide Past Lives Tracker**, and **Session Pace / TR ETA**.
- **Live DDO Audit Integration (Updated through U81 *Terror of Demogorgon*):** Real-time character tracking, automatic quest completion & travel-time capture (timed from first party member entry), live teleport & turn-aware travel auto-learning, live Hub Map sweep auto-advance, cumulative Wilderness timers, multi-quest party-held return tracking, Active Party Quests bar, and **Live LFM Highlighting**.
- **Update-Safe Persistence, Optional Auto-Save & Expanded Undo:** Delta-only IndexedDB + `localStorage` storage with optional **Auto-Save** toggle, multi-character profiles, shareable Timing Profiles (`DDO-TIMING-PROFILE-V1:`), Light/Dark mode, resizable columns, and keyboard shortcuts (`/` search, `Esc` close modals, `Ctrl+Z` undo across completions, Skip This Life, Hub Map auto-advance, inline edits, modifiers, optionals, items, tags, travel map, and row resets).

---

## Quick Start

1. Open `index.html` locally in any modern browser (or visit the GitHub Pages URL).
2. *(Optional)* Open **Autocomplete Options**, enter your **Character Name** & **Server**, and toggle **Autocomplete Adventures On Exit** and/or **Live LFMs**. Toggle **Auto-Save** in the top bar if you want automatic background saving after edits.
3. Pick a **Quick View Mode** (e.g. *Best Quests* → **Suggest Next Route**), activate one of the **5 built-in Quest Guides**, or open **Planners** for Sagas / XP Curve / Loot Wishlist / Travel Map / Past Lives / Session Pace.
4. Click **Save Changes** (or rely on **Auto-Save**) and export your JSON state anytime to back up across browsers.

---

## Updating Quest, Item & Portal Data (`Scripts/`)

- `Scripts/verify_project.ps1` — Full repository integrity suite checking all JS/HTML/CSS files, `JSON_Table.js` drop weights & chests, `item_Tooltips.js` markup cleanliness, `QUEST_CHAINS`, and built-in Sample Guides.
- `Scripts/import_portal_locs.ps1` — Parses raw DDO `/loc` portal coordinates from `wiki_exports/portal_locs.txt` (template provided in `wiki_exports/portal_locs_template.txt`) into calibrated hub entrance coordinates in `JavaScript/game_Reference.js`.
- `Scripts/fetch_wiki_update.js` & `Scripts/import_wiki_update.ps1` — Captures and merges new wiki updates into `JavaScript/JSON_Table.js` and validates all rows (`-ValidateOnly`).
- `Scripts/build_item_tooltips.ps1`, `Scripts/build_difficulty_xp.ps1`, `Scripts/build_monster_manual.ps1` — Rebuilds the lookup tables from local `wiki_exports/` dumps (excluded via `.gitignore`).
- Found an incorrect XP value, drop rate, or time? Click the difficulty pill on any quest row and choose **Report Data Issue** to open a pre-filled GitHub Issue!
