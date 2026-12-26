# Dungeons & Dragons Online — Quest Table

A fast, zero-backend, single-page interactive quest optimizer and tracker for **Dungeons & Dragons Online (DDO)** covering **968 entries** (Heroic, Epic, and Legendary quests, raids, challenges, wilderness adventure areas, non-adventure quests, and seasonal events).

**Live App (GitHub Pages):** `https://andrewfrost.github.io/Dungeons-and-Dragons-Online-Quest-Table/` *(enable GitHub Pages on `master` / root in repository Settings → Pages)*

---

## Key Features

- **Full Difficulty, Reaper, Challenge & Level-Range XP Engine:** Casual through Reaper 10 plus relative-level Challenges (`+5` default offset capped at challenge max, automatic 6th-star tracking, first-time / delving / daily / tome / overlevel modifiers), and selectable **Experience Weight Modes** (`Flat`, `Level-Scaled % of Level XP`, or `Level-Bracket XP/min Normalized`) with per-row bracket rank tooltips and a `Level-Bracket XP/min` evaluator tab.
- **Loot, Chest Drop Rates & Item Tooltips:** Named, Rare, Extra, Ingredient, Filigree, and Pet chest channels with integer drop weights, VIP/Elixir of Discovery/Djinn/Reaper bonuses, Average Sentient Experience & Reaper Fragment estimates, **4,394 decoded item tooltips**, **Set Bonus filtering**, **Loot Wishlist ("Expected Runs to Drop")**, and a **rolling 7-day Chest Ransack monitor**.
- **Monster Manual Estimation (Levels 1–36):** Tracks all 95 Monster Manual entries across owned volumes, per-quest Exterminator kills, and unique monster kill milestones (tied to selected optionals and life history).
- **Suggested Quest Guides (with Repeats & Sharing):** Generate routes from the table or Completion History, edit steps and repeats, auto-include chain flagging prerequisites, sort/filter the table by guide order, track step progress, share via `DDOGUIDE1:` codes / `#guide=` URLs / `.json` / Markdown, or start immediately with **5 built-in community leveling sample guides** (Heroic 1–20 R1 TR, Epic 20–30 ETR, Iconic 15–30, Legendary 30–36 Cap/RXP, and 100% Free-to-Play 1–20).
- **Planners & Dashboards:**
  - **Saga Progress & Banking Dashboard** (live True Elite / VIP Skip readiness and 1-click Claim Saga)
  - **XP Curve & Budget Simulator** (with XP pots, Voice, Ship Buffs, banked Sagas, and W/T gap fillers)
  - **Session Pace & TR ETA Dashboard** (XP/hr, RXP/hr, Favor/hr, quest vs. travel/tavern ratio, ETA to L20/30/36)
- **Live DDO Audit Integration:** Real-time character tracking, automatic quest completion & travel-time capture, cumulative Wilderness timers, multi-quest party-held return tracking, Active Party Quests bar, and **Live LFM Highlighting**.
- **Update-Safe Local Persistence & Profiles:** Delta-only IndexedDB + `localStorage` storage so future quest/item updates never overwrite your completions, obtained items, or custom times; multi-character profiles, shareable Timing Profiles (`DDO-TIMING-PROFILE-V1:`), Light/Dark mode, resizable columns, and keyboard shortcuts (`/` search, `Esc` close modals, `Ctrl+Z` undo).

---

## Quick Start

1. Open `index.html` locally in any modern browser (or visit the GitHub Pages URL).
2. *(Optional)* Open **Autocomplete Options**, enter your **Character Name** & **Server**, and toggle **Autocomplete Adventures On Exit** and/or **Live LFMs**.
3. Pick one of the **5 built-in Quest Guides** in Filters (or **Quest Guides** in the top bar), click **Planners** for Sagas / XP Curve / Loot Wishlist / Session Pace, or filter & sort any column by Weight/Time (`W/T`).
4. Click **Save Changes** (or export your JSON state anytime) to persist your setup across sessions.

---

## Updating Quest & Item Data (`Scripts/`)

- `Scripts/verify_project.ps1` — Full repository integrity suite checking all JS/HTML/CSS files, `JSON_Table.js` drop weights & chests, `item_Tooltips.js` markup cleanliness, `QUEST_CHAINS`, and built-in Sample Guides.
- `Scripts/fetch_wiki_update.js` — Small browser DevTools helper for grabbing new updates from DDO Wiki's *Quests by update*.
- `Scripts/import_wiki_update.ps1` — Merges new quest/item JSON into `JavaScript/JSON_Table.js` and validates all rows (`-ValidateOnly`).
- `Scripts/build_item_tooltips.ps1`, `Scripts/build_difficulty_xp.ps1`, `Scripts/build_monster_manual.ps1` — Rebuilds the lookup tables from local `wiki_exports/` dumps (excluded via `.gitignore`).
- Found an incorrect XP value, drop rate, or time? Click the difficulty pill on any quest row and choose **Report Data Issue** to open a pre-filled GitHub Issue!
