# Dungeons & Dragons Online — Quest Table

A fast, zero-backend, single-page interactive quest optimizer and tracker for **Dungeons & Dragons Online (DDO)** covering **968 entries** (Heroic, Epic, and Legendary quests, raids, challenges, wilderness adventure areas, non-adventure quests, and seasonal events).

**Live App (GitHub Pages):** `https://andrewfrost.github.io/Dungeons-and-Dragons-Online-Quest-Table/` *(enable GitHub Pages on `master` / root in repository Settings → Pages)*

---

## Key Features

- **Quick View Modes:** Instant 1-click workspace switching between **Full View** (your custom column layout), **Tracker**, **Best Quests**, **Route Builder**, **Loot Finder**, and **Favor & Reaper**, each with a synced quick-control bar.
- **Full Difficulty, Reaper, Challenge & Level-Range XP Engine:** Casual through Reaper 10 plus relative-level Challenges (`+5` default offset capped at challenge max, automatic 6th-star tracking, first-time / delving / daily / tome / overlevel modifiers), and selectable **Experience Weight Modes** (`Flat`, `Level-Scaled % of Level XP`, or `Level-Bracket XP/min Normalized`).
- **Dynamic Turn-Aware Travel Map, Mobility Physics & Smart Next Route Optimizer:**
  - Models DDO loading-zone graphs, Teleport / Greater Teleport / Expansion items / Guild Airship / Stormreach teleporters, **Cluster Density** & **Hybrid Cluster Amortization** (`Soft ÷ √N`), and **Proximity transit minutes** shown inline on *Travel Time* (`0.27 + ~0.5`).
  - Built-in **Empirical Movement Physics Engine** (`25 km/h` base, 11 build presets, Mount `180%`/`200%` vs. On-Foot + Leaps with public-hub `3s` fast recharge) and raw DDO `/loc` portal coordinate importer (`Scripts/import_portal_locs.ps1`).
  - **Suggest Optimal Next Route:** Multi-step lookahead session route generator from your current hub (accounting for turn-aware travel hops, hub clusters, Sagas, flagging prereqs, 66h Raid Lockouts, and 7d Ransack) with 1-click conversion into a playable Quest Guide.
- **Monster Manual (Levels 1–36) & Modern Percentage DR:** Tracks all 95 Monster Manual entries across owned volumes, Exterminator kills, and unique monster milestones, plus **modern DDO percentage-based Damage Reduction pills** (`50%` Material/Alignment, `25%` Bludgeon/Slash/Pierce or `DR/-`, `50%` Incorporeal Ghost Touch) integrated right inside *Monster Kills* and the *Damage Reduction* column.
- **Loot, Chest Drop Rates, Item Tooltips & Raid Lockouts:** Named, Rare, Extra, Ingredient, Filigree, and Pet chest channels with integer drop weights, VIP/Elixir of Discovery/Djinn/Reaper bonuses, Average Sentient Exp & Reaper Fragments, **4,394 decoded item tooltips**, **ML Range / Item Slot / Set Bonus filters**, **Loot Wishlist ("Expected Runs to Drop")**, **rolling 7-day Chest Ransack**, and **live 66-hour Raid Lockout timers**.
- **Suggested Quest Guides & Planners:** 5 built-in community leveling guides, custom route editor with repeats & flagging prereqs, `DDOGUIDE1:` / `#guide=` sharing, **Quest Tags** (`Dual Entrance`, `Tile Puzzle`, etc.), **Saga Banking**, **XP Curve Simulator**, **Account-Wide Past Lives Tracker**, and **Session Pace / TR ETA**.
- **Live DDO Audit Integration (Updated through U81 *Terror of Demogorgon*):** Real-time character tracking, automatic quest completion & travel-time capture (timed from first party member entry), live teleport & turn-aware travel auto-learning, cumulative Wilderness timers, multi-quest party-held return tracking, Active Party Quests bar, and **Live LFM Highlighting**.
- **Update-Safe Persistence, Optional Auto-Save & Expanded Undo:** Delta-only IndexedDB + `localStorage` storage with optional **Auto-Save** toggle, multi-character profiles, shareable Timing Profiles (`DDO-TIMING-PROFILE-V1:`), Light/Dark mode, resizable columns, and keyboard shortcuts (`/` search, `Esc` close modals, `Ctrl+Z` undo across completions, inline edits, modifiers, optionals, items, tags, travel map, and row resets).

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
