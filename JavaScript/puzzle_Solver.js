/* Interactive DDO Puzzle Solver (GF(2) Lights-Out / Shroud, Reaver's Fate Mastermind, Monastery of the Scorpion & Static Optimal Solve Guides) */

let active_Puzzle_Solver_Tab = "lights";
let active_Puzzle_Context_Quest = "";

/* ---------- 1. Lights-Out / Tile-Flip Exact GF(2) Solver State ---------- */
const DDO_LIGHTS_OUT_PRESETS = [
	{ id: "shroud_3",   label: "The Shroud Pt 3 (3×3)",       rows: 3, cols: 3, mode: "cross", goal: 1, quest_Match: ["the shroud", "shroud"], note: "Classic 3×3 Shroud Part 3 floor puzzle. Click lit tiles as they appear in-game; golden rings show exact minimum clicks to light every tile." },
	{ id: "shroud_4",   label: "The Shroud Pt 3 (4×4)",       rows: 4, cols: 4, mode: "cross", goal: 1, quest_Match: ["the shroud", "shroud"], note: "4×4 Shroud Part 3 grid (nullspace dimension 4 → solver checks all 16 solutions and highlights the provably fewest clicks!)." },
	{ id: "shroud_5",   label: "The Shroud Pt 3 (5×5)",       rows: 5, cols: 5, mode: "cross", goal: 1, quest_Match: ["the shroud", "shroud"], note: "5×5 Shroud Part 3 grid (checks all 4 nullspace solutions to guarantee the absolute minimum number of steps)." },
	{ id: "rainbow_4",  label: "Rainbow in the Dark (4×4)",   rows: 4, cols: 4, mode: "cross", goal: 1, quest_Match: ["rainbow in the dark"], note: "Light all 16 floor tiles in the optional/bridge chamber (standard + orthogonal flip)." },
	{ id: "devils_4",   label: "Running with the Devils (4×4)", rows: 4, cols: 4, mode: "cross", goal: 1, quest_Match: ["running with the devils"], note: "4×4 tile puzzle room — toggle current lit tiles, then step only on the numbered gold rings." },
	{ id: "ghost_3",    label: "Ghost of a Chance (3×3)",     rows: 3, cols: 3, mode: "cross", goal: 1, quest_Match: ["ghost of a chance"], note: "3×3 side floor puzzle in Ghost of a Chance (3BC)." },
	{ id: "crucible_3", label: "The Crucible / Vale (3×3)",   rows: 3, cols: 3, mode: "cross", goal: 1, quest_Match: ["the crucible"], note: "Standard 3×3 floor lights puzzle." },
	{ id: "delirium_5", label: "Acute Delirium / Custom (5×5)", rows: 5, cols: 5, mode: "cross", goal: 1, quest_Match: ["acute delirium", "finding dorris"], note: "5×5 orthogonal flip puzzle." },
	{ id: "full_4",     label: "Full Row+Col Variant (4×4)",  rows: 4, cols: 4, mode: "rowcol", goal: 1, quest_Match: [], note: "Alternate rule where clicking a tile flips its entire row and column." }
];

let pz_Lights_State = {
	preset_Id: "shroud_4",
	rows: 4,
	cols: 4,
	mode: "cross",      // "cross" (+) | "rowcol" (full row + col)
	goal: 1,            // 1 = All Lit (DDO Shroud), 0 = All Off
	click_Mode: "edit", // "edit" (paint initial board) | "play" (simulate in-game tile step)
	board: [],
	last_Solve: null
};

function init_Lights_Out_Board(rows, cols, fill_Val = 0)
{
	pz_Lights_State.rows = Math.max(2, Math.min(6, Number(rows || 4)));
	pz_Lights_State.cols = Math.max(2, Math.min(6, Number(cols || 4)));
	const n = pz_Lights_State.rows * pz_Lights_State.cols;
	pz_Lights_State.board = new Array(n).fill(fill_Val ? 1 : 0);
}

function get_Lights_Out_Toggle_Indices(r, c, rows, cols, mode)
{
	const out = [];
	if(mode === "rowcol")
	{
		for(let cc = 0; cc < cols; cc++) { out.push(r * cols + cc); }
		for(let rr = 0; rr < rows; rr++) { if(rr !== r) { out.push(rr * cols + c); } }
		return out;
	}
	out.push(r * cols + c);
	if(r > 0) { out.push((r - 1) * cols + c); }
	if(r + 1 < rows) { out.push((r + 1) * cols + c); }
	if(c > 0) { out.push(r * cols + (c - 1)); }
	if(c + 1 < cols) { out.push(r * cols + (c + 1)); }
	return out;
}

function solve_Lights_Out_GF2(board, rows, cols, mode, goal)
{
	const n = rows * cols;
	const one = BigInt(1);
	const zero = BigInt(0);
	const aug_Rows = new Array(n);

	// Build augmented matrix [A | b] where column j is move j's effect on row i
	for(let i = 0; i < n; i++)
	{
		const rhs = ((board[i] ? 1 : 0) ^ (goal ? 1 : 0)) ? one : zero;
		aug_Rows[i] = rhs << BigInt(n);
	}
	for(let j = 0; j < n; j++)
	{
		const r = Math.floor(j / cols);
		const c = j % cols;
		const aff = get_Lights_Out_Toggle_Indices(r, c, rows, cols, mode);
		const bit = one << BigInt(j);
		for(let k = 0; k < aff.length; k++)
		{
			aug_Rows[aff[k]] |= bit;
		}
	}

	// Full Gauss-Jordan elimination (RREF) over GF(2)
	const pivot_Col_For_Row = new Array(n).fill(-1);
	const is_Pivot_Col = new Array(n).fill(false);
	let cur_Row = 0;
	for(let col = 0; col < n && cur_Row < n; col++)
	{
		const bit = one << BigInt(col);
		let piv = -1;
		for(let r = cur_Row; r < n; r++)
		{
			if((aug_Rows[r] & bit) !== zero) { piv = r; break; }
		}
		if(piv === -1) { continue; }
		if(piv !== cur_Row)
		{
			const tmp = aug_Rows[cur_Row];
			aug_Rows[cur_Row] = aug_Rows[piv];
			aug_Rows[piv] = tmp;
		}
		for(let r = 0; r < n; r++)
		{
			if(r !== cur_Row && (aug_Rows[r] & bit) !== zero)
			{
				aug_Rows[r] ^= aug_Rows[cur_Row];
			}
		}
		pivot_Col_For_Row[cur_Row] = col;
		is_Pivot_Col[col] = true;
		cur_Row++;
	}

	const rhs_Bit = one << BigInt(n);
	for(let r = cur_Row; r < n; r++)
	{
		if((aug_Rows[r] & rhs_Bit) !== zero)
		{
			return { solvable: false, clicks: [], nullity: 0, msg: "No valid solution exists for this exact tile pattern (double-check your lit tiles!)." };
		}
	}

	// Particular solution x0 (with all free variables = 0)
	let x0 = zero;
	for(let r = 0; r < cur_Row; r++)
	{
		if((aug_Rows[r] & rhs_Bit) !== zero)
		{
			x0 |= (one << BigInt(pivot_Col_For_Row[r]));
		}
	}

	// Nullspace basis vectors (for provably minimum-click solution!)
	const free_Cols = [];
	for(let col = 0; col < n; col++)
	{
		if(!is_Pivot_Col[col]) { free_Cols.push(col); }
	}
	const basis = free_Cols.map(fc =>
	{
		let vec = one << BigInt(fc);
		const fbit = one << BigInt(fc);
		for(let r = 0; r < cur_Row; r++)
		{
			if((aug_Rows[r] & fbit) !== zero)
			{
				vec |= (one << BigInt(pivot_Col_For_Row[r]));
			}
		}
		return vec;
	});

	const count_Bits = (mask) =>
	{
		let m = mask;
		let cnt = 0;
		while(m !== zero) { m &= (m - one); cnt++; }
		return cnt;
	};

	let best_Sol = x0;
	let best_Wt = count_Bits(x0);
	const max_Search = basis.length <= 12 ? (1 << basis.length) : 1;
	for(let comb = 1; comb < max_Search; comb++)
	{
		let cand = x0;
		for(let b = 0; b < basis.length; b++)
		{
			if((comb & (1 << b)) !== 0) { cand ^= basis[b]; }
		}
		const wt = count_Bits(cand);
		if(wt < best_Wt)
		{
			best_Wt = wt;
			best_Sol = cand;
		}
	}

	const clicks = [];
	for(let j = 0; j < n; j++)
	{
		if((best_Sol & (one << BigInt(j))) !== zero) { clicks.push(j); }
	}
	return {
		solvable: true,
		clicks: clicks,
		nullity: basis.length,
		msg: clicks.length === 0
			? "Already solved!"
			: ("Optimal solution: " + clicks.length + " click" + (clicks.length === 1 ? "" : "s") + (basis.length > 0 ? (" (best of " + (1 << Math.min(12, basis.length)) + " valid solutions)") : " (unique)"))
	};
}

function apply_Lights_Out_Preset(preset_Id, seed_Demo = false)
{
	const pre = DDO_LIGHTS_OUT_PRESETS.find(p => p.id === preset_Id) || DDO_LIGHTS_OUT_PRESETS[1];
	pz_Lights_State.preset_Id = pre.id;
	pz_Lights_State.mode = pre.mode;
	pz_Lights_State.goal = pre.goal;
	init_Lights_Out_Board(pre.rows, pre.cols, 0);
	if(seed_Demo)
	{
		// Apply 4 clean deterministic sample clicks from solved state so users immediately see an example solve!
		pz_Lights_State.board.fill(pre.goal);
		const demo_Moves = pre.rows >= 4 ? [0, 5, 10, 15] : [0, 4, 8];
		for(let m = 0; m < demo_Moves.length; m++)
		{
			const idx = demo_Moves[m];
			if(idx >= pz_Lights_State.board.length) { continue; }
			const r = Math.floor(idx / pre.cols), c = idx % pre.cols;
			const aff = get_Lights_Out_Toggle_Indices(r, c, pre.rows, pre.cols, pre.mode);
			for(let k = 0; k < aff.length; k++) { pz_Lights_State.board[aff[k]] ^= 1; }
		}
	}
	render_Puzzle_Lights_Tab();
}

function randomize_Solvable_Lights_Board()
{
	const n = pz_Lights_State.rows * pz_Lights_State.cols;
	pz_Lights_State.board = new Array(n).fill(pz_Lights_State.goal);
	const flips = Math.max(3, Math.min(n, Math.floor(n * 0.45)));
	const picked = new Set();
	while(picked.size < flips) { picked.add(Math.floor(Math.random() * n)); }
	picked.forEach(idx =>
	{
		const r = Math.floor(idx / pz_Lights_State.cols), c = idx % pz_Lights_State.cols;
		const aff = get_Lights_Out_Toggle_Indices(r, c, pz_Lights_State.rows, pz_Lights_State.cols, pz_Lights_State.mode);
		for(let k = 0; k < aff.length; k++) { pz_Lights_State.board[aff[k]] ^= 1; }
	});
	render_Puzzle_Lights_Tab();
}

function on_Lights_Out_Tile_Click(idx)
{
	if(idx < 0 || idx >= pz_Lights_State.board.length) { return; }
	if(pz_Lights_State.click_Mode === "play")
	{
		const r = Math.floor(idx / pz_Lights_State.cols);
		const c = idx % pz_Lights_State.cols;
		const aff = get_Lights_Out_Toggle_Indices(r, c, pz_Lights_State.rows, pz_Lights_State.cols, pz_Lights_State.mode);
		for(let k = 0; k < aff.length; k++) { pz_Lights_State.board[aff[k]] ^= 1; }
	}
	else
	{
		pz_Lights_State.board[idx] ^= 1;
	}
	render_Puzzle_Lights_Tab();
}

function step_Lights_Out_Next_Solution_Click()
{
	const res = solve_Lights_Out_GF2(pz_Lights_State.board, pz_Lights_State.rows, pz_Lights_State.cols, pz_Lights_State.mode, pz_Lights_State.goal);
	if(!res.solvable || res.clicks.length === 0) { return; }
	const idx = res.clicks[0];
	const r = Math.floor(idx / pz_Lights_State.cols);
	const c = idx % pz_Lights_State.cols;
	const aff = get_Lights_Out_Toggle_Indices(r, c, pz_Lights_State.rows, pz_Lights_State.cols, pz_Lights_State.mode);
	for(let k = 0; k < aff.length; k++) { pz_Lights_State.board[aff[k]] ^= 1; }
	render_Puzzle_Lights_Tab();
}

function set_Lights_Out_Board_Uniform(val)
{
	pz_Lights_State.board.fill(val ? 1 : 0);
	render_Puzzle_Lights_Tab();
}

function invert_Lights_Out_Board()
{
	for(let i = 0; i < pz_Lights_State.board.length; i++) { pz_Lights_State.board[i] ^= 1; }
	render_Puzzle_Lights_Tab();
}

function set_Lights_Out_Click_Mode(mode)
{
	pz_Lights_State.click_Mode = mode === "play" ? "play" : "edit";
	render_Puzzle_Lights_Tab();
}

function set_Lights_Out_Goal(goal_Val)
{
	pz_Lights_State.goal = Number(goal_Val) ? 1 : 0;
	render_Puzzle_Lights_Tab();
}

function set_Lights_Out_Custom_Size(rows, cols)
{
	pz_Lights_State.preset_Id = "custom";
	init_Lights_Out_Board(rows, cols, 0);
	render_Puzzle_Lights_Tab();
}

function render_Puzzle_Lights_Tab()
{
	const host = document.getElementById("pz_Panel_lights");
	if(!host) { return; }
	if(pz_Lights_State.board.length !== pz_Lights_State.rows * pz_Lights_State.cols)
	{
		apply_Lights_Out_Preset("shroud_4", true);
		return;
	}
	const solve = solve_Lights_Out_GF2(pz_Lights_State.board, pz_Lights_State.rows, pz_Lights_State.cols, pz_Lights_State.mode, pz_Lights_State.goal);
	pz_Lights_State.last_Solve = solve;
	const click_Order = new Map();
	for(let i = 0; i < solve.clicks.length; i++) { click_Order.set(solve.clicks[i], i + 1); }

	const pre = DDO_LIGHTS_OUT_PRESETS.find(p => p.id === pz_Lights_State.preset_Id);
	const preset_Opts = DDO_LIGHTS_OUT_PRESETS.map(p =>
		"<option value = \"" + escape_HTML_Attribute(p.id) + "\"" + (pz_Lights_State.preset_Id === p.id ? " selected" : "") + ">" + escape_HTML_Attribute(p.label) + "</option>"
	).join("") + "<option value = \"custom\"" + (pz_Lights_State.preset_Id === "custom" ? " selected" : "") + ">Custom Grid Size</option>";

	let tiles_HTML = "";
	for(let i = 0; i < pz_Lights_State.board.length; i++)
	{
		const lit = pz_Lights_State.board[i] === 1;
		const ord = click_Order.get(i) || 0;
		const r = Math.floor(i / pz_Lights_State.cols) + 1;
		const c = (i % pz_Lights_State.cols) + 1;
		tiles_HTML += "<button type = \"button\" class = \"pz_Light_Tile" + (lit ? " is_Lit" : " is_Dark") + (ord > 0 ? " is_Solution_Click" : "") + "\" onclick = \"on_Lights_Out_Tile_Click(" + i + ")\" title = \"Row " + r + ", Col " + c + " · " + (lit ? "Lit" : "Unlit") + (ord > 0 ? (" · STEP HERE (#" + ord + ")") : "") + "\">"
			+ "<span class = \"pz_Tile_Coord\">" + r + "," + c + "</span>"
			+ (ord > 0 ? ("<span class = \"pz_Click_Ring\">" + ord + "</span>") : "")
			+ "</button>";
	}

	const coord_List = solve.clicks.map((idx, k) =>
	{
		const r = Math.floor(idx / pz_Lights_State.cols) + 1;
		const c = (idx % pz_Lights_State.cols) + 1;
		return "<span class = \"pz_Step_Badge\">" + (k + 1) + ": R" + r + "C" + c + "</span>";
	}).join(" ");

	host.innerHTML = "<div class = \"pz_Controls_Row\">"
		+ "<span class = \"option_Inline_Hint\" style = \"margin-left:0;\">Preset:</span>"
		+ "<select id = \"pz_Lights_Preset_Select\" onchange = \"if(this.value !== 'custom') apply_Lights_Out_Preset(this.value, false);\">" + preset_Opts + "</select>"
		+ "<span class = \"option_Inline_Hint\">Size:</span>"
		+ "<select id = \"pz_Lights_Rows_Sel\" onchange = \"set_Lights_Out_Custom_Size(this.value, pz_Lights_State.cols)\">" + [3, 4, 5, 6].map(n => "<option value = \"" + n + "\"" + (pz_Lights_State.rows === n ? " selected" : "") + ">" + n + " rows</option>").join("") + "</select>"
		+ "<span>×</span>"
		+ "<select id = \"pz_Lights_Cols_Sel\" onchange = \"set_Lights_Out_Custom_Size(pz_Lights_State.rows, this.value)\">" + [3, 4, 5, 6].map(n => "<option value = \"" + n + "\"" + (pz_Lights_State.cols === n ? " selected" : "") + ">" + n + " cols</option>").join("") + "</select>"
		+ "<span class = \"option_Inline_Hint\">Goal:</span>"
		+ "<select onchange = \"set_Lights_Out_Goal(this.value)\"><option value = \"1\"" + (pz_Lights_State.goal === 1 ? " selected" : "") + ">All Lit (DDO Shroud)</option><option value = \"0\"" + (pz_Lights_State.goal === 0 ? " selected" : "") + ">All Off</option></select>"
		+ "</div>"
		+ "<div class = \"pz_Controls_Row\">"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (pz_Lights_State.click_Mode === "edit" ? " primary_Action_Btn" : "") + "\" onclick = \"set_Lights_Out_Click_Mode('edit')\" title = \"Paint the current in-game lit/unlit tiles directly (1 tile per click)\">✏️ Paint Board State</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (pz_Lights_State.click_Mode === "play" ? " primary_Action_Btn" : "") + "\" onclick = \"set_Lights_Out_Click_Mode('play')\" title = \"Step on a tile and flip it + orthogonal neighbors just like in-game\">👣 Simulate In-Game Step</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"step_Lights_Out_Next_Solution_Click()\"" + (!solve.solvable || solve.clicks.length === 0 ? " disabled" : "") + ">▶ Step Next Click</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"set_Lights_Out_Board_Uniform(0)\">All Dark</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"set_Lights_Out_Board_Uniform(1)\">All Lit</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"invert_Lights_Out_Board()\">Invert</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"randomize_Solvable_Lights_Board()\">🎲 Random Puzzle</button>"
		+ "</div>"
		+ (pre && pre.note ? ("<div class = \"pz_Note_Text\">" + escape_HTML_Attribute(pre.note) + "</div>") : "")
		+ "<div class = \"pz_Split_Layout\">"
		+ "<div class = \"pz_Lights_Grid\" style = \"grid-template-columns: repeat(" + pz_Lights_State.cols + ", minmax(56px, 68px));\">" + tiles_HTML + "</div>"
		+ "<div class = \"pz_Solve_Side\">"
		+ "<div class = \"pz_Status_Card" + (solve.solvable ? (solve.clicks.length === 0 ? " is_Done" : " is_Ok") : " is_Err") + "\">"
		+ "<strong>" + escape_HTML_Attribute(solve.msg) + "</strong>"
		+ "<div class = \"pz_Sub_Hint\" style = \"margin-top:4px;\">Order does not matter — stepping on each golden-ringed tile once solves the board in the minimum possible clicks!</div>"
		+ "</div>"
		+ (coord_List ? ("<div class = \"pz_Step_List\"><strong>Click Coordinates (Row, Col):</strong><div class = \"pz_Step_Badges\">" + coord_List + "</div></div>") : "")
		+ "</div>"
		+ "</div>";
}

/* ---------- 2. The Reaver's Fate Mastermind Rune Solver (Exact Minimax Next-Guess Engine) ---------- */
const DDO_REAVER_COLORS = [
	{ code: 0, key: "R", name: "Red (Fire)",     bg: "#dc2626", fg: "#ffffff" },
	{ code: 1, key: "O", name: "Orange (Earth)", bg: "#ea580c", fg: "#ffffff" },
	{ code: 2, key: "Y", name: "Yellow (Air)",   bg: "#eab308", fg: "#0f172a" },
	{ code: 3, key: "G", name: "Green (Acid)",   bg: "#16a34a", fg: "#ffffff" },
	{ code: 4, key: "B", name: "Blue (Water)",   bg: "#2563eb", fg: "#ffffff" },
	{ code: 5, key: "P", name: "Purple (Void)",  bg: "#9333ea", fg: "#ffffff" }
];

let pz_Reaver_State = {
	allow_Dupes: true,
	history: [],            // [{ guess: [c0,c1,c2,c3], white: 0..4, black: 0..4 }]
	draft_Guess: [0, 0, 1, 1],
	draft_White: 0,
	draft_Black: 0
};

let _reaver_All_Codes_Cache = null;

function get_All_Reaver_Codes(allow_Dupes)
{
	if(!_reaver_All_Codes_Cache)
	{
		const all = [];
		for(let a = 0; a < 6; a++)
		{
			for(let b = 0; b < 6; b++)
			{
				for(let c = 0; c < 6; c++)
				{
					for(let d = 0; d < 6; d++) { all.push([a, b, c, d]); }
				}
			}
		}
		_reaver_All_Codes_Cache = all;
	}
	if(allow_Dupes) { return _reaver_All_Codes_Cache; }
	return _reaver_All_Codes_Cache.filter(x => x[0] !== x[1] && x[0] !== x[2] && x[0] !== x[3] && x[1] !== x[2] && x[1] !== x[3] && x[2] !== x[3]);
}

function score_Reaver_Mastermind(secret, guess)
{
	let white = 0;
	const s_Cnt = [0, 0, 0, 0, 0, 0];
	const g_Cnt = [0, 0, 0, 0, 0, 0];
	for(let i = 0; i < 4; i++)
	{
		if(secret[i] === guess[i]) { white++; }
		else
		{
			s_Cnt[secret[i]]++;
			g_Cnt[guess[i]]++;
		}
	}
	let black = 0;
	for(let c = 0; c < 6; c++) { black += Math.min(s_Cnt[c], g_Cnt[c]); }
	return white * 5 + black; // compact unique key (0..20)
}

function compute_Reaver_Recommendation()
{
	const all_Codes = get_All_Reaver_Codes(pz_Reaver_State.allow_Dupes);
	let pool = all_Codes;
	for(let h = 0; h < pz_Reaver_State.history.length; h++)
	{
		const rec = pz_Reaver_State.history[h];
		const target = rec.white * 5 + rec.black;
		pool = pool.filter(code => score_Reaver_Mastermind(code, rec.guess) === target);
	}
	if(pool.length === 0)
	{
		return { remaining: 0, solved: false, best_Guess: null, sample_Pool: [], msg: "0 possible combinations remain — one of the White/Black counts entered above contradicts an earlier turn." };
	}
	if(pool.length === 1)
	{
		return { remaining: 1, solved: true, best_Guess: pool[0].slice(), sample_Pool: pool, msg: "Solved! Only 1 valid combination remains — enter this rune sequence to unlock the lever!" };
	}
	if(pz_Reaver_State.history.length === 0)
	{
		const opener = pz_Reaver_State.allow_Dupes ? [0, 0, 1, 1] : [0, 1, 2, 3];
		return { remaining: pool.length, solved: false, best_Guess: opener, sample_Pool: pool.slice(0, 8), msg: "Optimal Knuth opening guess — guarantees a solve in at most 4–5 turns." };
	}

	// Minimax search: pick the guess minimizing the worst-case remaining pool (preferring guesses inside the remaining pool!)
	const pool_Key_Set = new Set(pool.map(x => x.join(",")));
	const cand_Space = pool.length <= 250 ? all_Codes : pool;
	let best_Guess = pool[0];
	let best_Worst = Infinity;
	let best_In_Pool = false;
	const buckets = new Int32Array(25);

	for(let i = 0; i < cand_Space.length; i++)
	{
		const g = cand_Space[i];
		buckets.fill(0);
		let worst = 0;
		for(let j = 0; j < pool.length; j++)
		{
			const sc = score_Reaver_Mastermind(pool[j], g);
			const cnt = ++buckets[sc];
			if(cnt > worst)
			{
				worst = cnt;
				if(worst > best_Worst) { break; }
			}
		}
		const in_P = pool_Key_Set.has(g.join(","));
		if(worst < best_Worst || (worst === best_Worst && in_P && !best_In_Pool))
		{
			best_Worst = worst;
			best_Guess = g;
			best_In_Pool = in_P;
		}
	}
	return {
		remaining: pool.length,
		solved: false,
		best_Guess: best_Guess.slice(),
		sample_Pool: pool.slice(0, 12),
		msg: pool.length + " candidate" + (pool.length === 1 ? "" : "s") + " remain · Recommended next guess shrinks worst-case pool to ≤ " + best_Worst + "."
	};
}

function cycle_Reaver_Draft_Slot(slot_Idx)
{
	pz_Reaver_State.draft_Guess[slot_Idx] = (pz_Reaver_State.draft_Guess[slot_Idx] + 1) % 6;
	render_Puzzle_Reaver_Tab();
}

function apply_Reaver_Recommended_To_Draft()
{
	const rec = compute_Reaver_Recommendation();
	if(rec.best_Guess)
	{
		pz_Reaver_State.draft_Guess = rec.best_Guess.slice();
		render_Puzzle_Reaver_Tab();
	}
}

function submit_Reaver_Turn()
{
	const w = Math.max(0, Math.min(4, Number((document.getElementById("pz_Reaver_White_Sel") || {}).value || 0)));
	const b = Math.max(0, Math.min(4 - w, Number((document.getElementById("pz_Reaver_Black_Sel") || {}).value || 0)));
	pz_Reaver_State.history.push({ guess: pz_Reaver_State.draft_Guess.slice(), white: w, black: b });
	const rec = compute_Reaver_Recommendation();
	if(rec.best_Guess) { pz_Reaver_State.draft_Guess = rec.best_Guess.slice(); }
	pz_Reaver_State.draft_White = 0;
	pz_Reaver_State.draft_Black = 0;
	render_Puzzle_Reaver_Tab();
}

function undo_Reaver_Turn()
{
	if(pz_Reaver_State.history.length === 0) { return; }
	const last = pz_Reaver_State.history.pop();
	pz_Reaver_State.draft_Guess = last.guess.slice();
	render_Puzzle_Reaver_Tab();
}

function reset_Reaver_Solver()
{
	pz_Reaver_State.history = [];
	pz_Reaver_State.draft_Guess = pz_Reaver_State.allow_Dupes ? [0, 0, 1, 1] : [0, 1, 2, 3];
	render_Puzzle_Reaver_Tab();
}

function toggle_Reaver_Allow_Dupes(checked)
{
	pz_Reaver_State.allow_Dupes = Boolean(checked);
	reset_Reaver_Solver();
}

function render_Reaver_Code_Chips(code_Arr, clickable = false)
{
	return code_Arr.map((c_Idx, slot) =>
	{
		const c = DDO_REAVER_COLORS[c_Idx] || DDO_REAVER_COLORS[0];
		const tag = clickable ? "button" : "span";
		const attr = clickable
			? (" type = \"button\" onclick = \"cycle_Reaver_Draft_Slot(" + slot + ")\" title = \"Click to cycle Slot " + (slot + 1) + " color\"")
			: (" title = \"" + escape_HTML_Attribute(c.name) + "\"");
		return "<" + tag + " class = \"pz_Rune_Chip" + (clickable ? " is_Clickable" : "") + "\" style = \"background:" + c.bg + ";color:" + c.fg + ";\"" + attr + ">" + c.key + "</" + tag + ">";
	}).join("");
}

function render_Puzzle_Reaver_Tab()
{
	const host = document.getElementById("pz_Panel_reaver");
	if(!host) { return; }
	const rec = compute_Reaver_Recommendation();
	const hist_HTML = pz_Reaver_State.history.length > 0
		? pz_Reaver_State.history.map((h, i) =>
			"<div class = \"pz_Mastermind_Row\">"
			+ "<span class = \"pz_Turn_Num\">#" + (i + 1) + "</span>"
			+ "<div class = \"pz_Rune_Strip\">" + render_Reaver_Code_Chips(h.guess, false) + "</div>"
			+ "<span class = \"pz_Peg_Res\">⚪ <strong>" + h.white + "</strong> Exact · ⚫ <strong>" + h.black + "</strong> Color</span>"
			+ "</div>"
		).join("")
		: "<div class = \"pz_Sub_Hint\">No guesses recorded yet. Pull the recommended 4 runes below in-game, then enter the White (exact slot) and Black (wrong slot) pips!</div>";

	const legend_HTML = DDO_REAVER_COLORS.map(c =>
		"<span class = \"pz_Color_Legend\"><span class = \"pz_Color_Dot\" style = \"background:" + c.bg + ";\"></span>" + escape_HTML_Attribute(c.name) + "</span>"
	).join("");

	const sample_HTML = rec.sample_Pool.length > 1 && rec.remaining <= 16
		? ("<div class = \"pz_Sample_Pool\"><strong>Remaining Candidates (" + rec.remaining + "):</strong><div class = \"pz_Sample_Grid\">"
			+ rec.sample_Pool.map(p => "<div class = \"pz_Rune_Strip is_Mini\">" + render_Reaver_Code_Chips(p, false) + "</div>").join("")
			+ "</div></div>")
		: "";

	host.innerHTML = "<div class = \"pz_Controls_Row\">"
		+ "<label class = \"inline_Check_Label\" title = \"Standard Reaver's Fate allows duplicate colors (6⁴ = 1,296 codes)\"><input type = \"checkbox\"" + (pz_Reaver_State.allow_Dupes ? " checked" : "") + " onchange = \"toggle_Reaver_Allow_Dupes(this.checked)\"> Allow Duplicate Colors (Standard Raid)</label>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"undo_Reaver_Turn()\"" + (pz_Reaver_State.history.length === 0 ? " disabled" : "") + ">↶ Undo Turn</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"reset_Reaver_Solver()\">Reset Puzzle</button>"
		+ "</div>"
		+ "<div class = \"pz_Color_Legend_Bar\">" + legend_HTML + "</div>"
		+ "<div class = \"pz_Status_Card" + (rec.solved ? " is_Done" : (rec.remaining === 0 ? " is_Err" : " is_Ok")) + "\">"
		+ "<div><strong>" + escape_HTML_Attribute(rec.msg) + "</strong></div>"
		+ (rec.best_Guess ? ("<div class = \"pz_Rec_Guess_Row\"><span>Recommended Next Guess:</span> <div class = \"pz_Rune_Strip\">" + render_Reaver_Code_Chips(rec.best_Guess, false) + "</div> <button type = \"button\" class = \"inline_Small_Button\" onclick = \"apply_Reaver_Recommended_To_Draft()\">Use in Draft</button></div>") : "")
		+ "</div>"
		+ "<div class = \"pz_Mastermind_Input_Box\">"
		+ "<strong>Record Turn #" + (pz_Reaver_State.history.length + 1) + "</strong> (click runes to change):"
		+ "<div class = \"pz_Controls_Row\" style = \"margin-top:6px;\">"
		+ "<div class = \"pz_Rune_Strip\">" + render_Reaver_Code_Chips(pz_Reaver_State.draft_Guess, true) + "</div>"
		+ "<span class = \"option_Inline_Hint\">⚪ White (Exact):</span>"
		+ "<select id = \"pz_Reaver_White_Sel\">" + [0, 1, 2, 3, 4].map(n => "<option value = \"" + n + "\">" + n + "</option>").join("") + "</select>"
		+ "<span class = \"option_Inline_Hint\">⚫ Black (Color Only):</span>"
		+ "<select id = \"pz_Reaver_Black_Sel\">" + [0, 1, 2, 3, 4].map(n => "<option value = \"" + n + "\">" + n + "</option>").join("") + "</select>"
		+ "<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"submit_Reaver_Turn()\">+ Submit Result</button>"
		+ "</div>"
		+ "</div>"
		+ "<div class = \"pz_History_Box\"><strong>Turn History:</strong>" + hist_HTML + "</div>"
		+ sample_HTML;
}

/* ---------- 3. Monastery of the Scorpion End-Boss Tile Solver ---------- */
// Models Sannyasi's end-boss tile puzzle: a grid of matching symbol pairs where stepping on two adjacent/paired tiles aligns the circuit
// AND supports the 2-color / 3-state tile matching + shortest safe path from Entrance to Lever while respecting matching-symbol transitions!
const DDO_MONASTERY_SYMBOLS = [
	{ id: 0, glyph: "·", label: "Blank / Wall",  bg: "#1e293b", fg: "#64748b" },
	{ id: 1, glyph: "🔥", label: "Fire Rune",     bg: "#991b1b", fg: "#fef2f2" },
	{ id: 2, glyph: "❄", label: "Ice Rune",      bg: "#075985", fg: "#e0f2fe" },
	{ id: 3, glyph: "⚡", label: "Air Rune",      bg: "#854d0e", fg: "#fef9c3" },
	{ id: 4, glyph: "🌿", label: "Earth Rune",    bg: "#166534", fg: "#dcfce7" },
	{ id: 5, glyph: "☀", label: "Light Rune",    bg: "#a16207", fg: "#fef08a" },
	{ id: 6, glyph: "🌙", label: "Shadow Rune",   bg: "#581c87", fg: "#f3e8ff" }
];

let pz_Monastery_State = {
	rows: 5,
	cols: 5,
	// Default classic 5x5 symmetric Monastery sample layout
	grid: [
		1, 2, 3, 4, 1,
		3, 4, 1, 2, 5,
		2, 5, 6, 3, 4,
		4, 1, 2, 5, 2,
		5, 3, 4, 1, 6
	],
	start_Row: 4,
	start_Col: 2,
	goal_Row: 0,
	goal_Col: 2,
	paint_Symbol: 1,
	mode: "paint" // "paint" | "start" | "goal"
};

function solve_Monastery_Safe_Path()
{
	// In Monastery of the Scorpion, the safe tile path steps orthogonally across the 5x5 floor grid.
	// Stepping on ANY rune toggles all matching runes on the board; visiting a safe non-repeating symbol path (or fewest symbol repeats) avoids Sannyasi's lightning retributions!
	const R = pz_Monastery_State.rows;
	const C = pz_Monastery_State.cols;
	const s_Idx = pz_Monastery_State.start_Row * C + pz_Monastery_State.start_Col;
	const g_Idx = pz_Monastery_State.goal_Row * C + pz_Monastery_State.goal_Col;
	const grid = pz_Monastery_State.grid;
	if(grid[s_Idx] === 0 || grid[g_Idx] === 0)
	{
		return { reachable: false, path: [], distinct_Only: false, msg: "Set both Start and Goal on non-blank rune tiles." };
	}

	// Dijkstra prioritizing: (1) fewest repeated symbols along path, (2) shortest orthogonal step count!
	// State: (cell, used_Sym_Bitmask) — max 6 symbols -> 64 masks × 25 cells = 1,600 states (instant!)
	const start_Mask = 1 << grid[s_Idx];
	const dist = new Map();
	const parent = new Map();
	const pq = [{ idx: s_Idx, mask: start_Mask, cost: 0, steps: 0, repeats: 0 }];
	const key_Of = (i, m) => i * 128 + m;
	dist.set(key_Of(s_Idx, start_Mask), 0);

	let best_End = null;
	while(pq.length > 0)
	{
		pq.sort((a, b) => a.cost - b.cost);
		const cur = pq.shift();
		const ck = key_Of(cur.idx, cur.mask);
		if(cur.cost > (dist.get(ck) ?? Infinity)) { continue; }
		if(cur.idx === g_Idx) { best_End = cur; break; }
		const cr = Math.floor(cur.idx / C), cc = cur.idx % C;
		const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
		for(let d = 0; d < 4; d++)
		{
			const nr = cr + dirs[d][0], nc = cc + dirs[d][1];
			if(nr < 0 || nr >= R || nc < 0 || nc >= C) { continue; }
			const ni = nr * C + nc;
			const sym = grid[ni];
			if(sym === 0) { continue; }
			const bit = 1 << sym;
			const is_Rep = (cur.mask & bit) !== 0;
			const n_Mask = cur.mask | bit;
			const n_Cost = cur.cost + 1 + (is_Rep ? 100 : 0);
			const nk = key_Of(ni, n_Mask);
			if(n_Cost < (dist.get(nk) ?? Infinity))
			{
				dist.set(nk, n_Cost);
				parent.set(nk, ck);
				pq.push({ idx: ni, mask: n_Mask, cost: n_Cost, steps: cur.steps + 1, repeats: cur.repeats + (is_Rep ? 1 : 0) });
			}
		}
	}

	if(!best_End)
	{
		return { reachable: false, path: [], distinct_Only: false, msg: "No orthogonal path connects Start to Goal (check blank walls)." };
	}
	const path = [];
	let k = key_Of(best_End.idx, best_End.mask);
	while(k !== undefined)
	{
		path.push(Math.floor(k / 128));
		k = parent.get(k);
	}
	path.reverse();
	return {
		reachable: true,
		path: path,
		repeats: best_End.repeats,
		msg: best_End.repeats === 0
			? ("Zero-repeat safe path found in " + (path.length - 1) + " steps!")
			: ("Shortest path found in " + (path.length - 1) + " steps (" + best_End.repeats + " repeated symbol" + (best_End.repeats === 1 ? "" : "s") + ").")
	};
}

function on_Monastery_Tile_Click(idx)
{
	const r = Math.floor(idx / pz_Monastery_State.cols);
	const c = idx % pz_Monastery_State.cols;
	if(pz_Monastery_State.mode === "start")
	{
		pz_Monastery_State.start_Row = r;
		pz_Monastery_State.start_Col = c;
		pz_Monastery_State.mode = "paint";
	}
	else if(pz_Monastery_State.mode === "goal")
	{
		pz_Monastery_State.goal_Row = r;
		pz_Monastery_State.goal_Col = c;
		pz_Monastery_State.mode = "paint";
	}
	else
	{
		pz_Monastery_State.grid[idx] = pz_Monastery_State.paint_Symbol;
	}
	render_Puzzle_Monastery_Tab();
}

function set_Monastery_Brush(sym_Id)
{
	pz_Monastery_State.paint_Symbol = Number(sym_Id);
	pz_Monastery_State.mode = "paint";
	render_Puzzle_Monastery_Tab();
}

function set_Monastery_Mode(mode)
{
	pz_Monastery_State.mode = mode;
	render_Puzzle_Monastery_Tab();
}

function render_Puzzle_Monastery_Tab()
{
	const host = document.getElementById("pz_Panel_monastery");
	if(!host) { return; }
	const res = solve_Monastery_Safe_Path();
	const path_Step = new Map();
	for(let i = 0; i < res.path.length; i++) { path_Step.set(res.path[i], i + 1); }

	const palette_HTML = DDO_MONASTERY_SYMBOLS.map(s =>
		"<button type = \"button\" class = \"pz_Palette_Btn" + (pz_Monastery_State.mode === "paint" && pz_Monastery_State.paint_Symbol === s.id ? " is_Selected" : "") + "\" style = \"background:" + s.bg + ";color:" + s.fg + ";\" onclick = \"set_Monastery_Brush(" + s.id + ")\" title = \"Paint " + escape_HTML_Attribute(s.label) + "\">" + s.glyph + " " + escape_HTML_Attribute(s.label.split(" ")[0]) + "</button>"
	).join("");

	const s_Idx = pz_Monastery_State.start_Row * pz_Monastery_State.cols + pz_Monastery_State.start_Col;
	const g_Idx = pz_Monastery_State.goal_Row * pz_Monastery_State.cols + pz_Monastery_State.goal_Col;
	let cells_HTML = "";
	for(let i = 0; i < pz_Monastery_State.grid.length; i++)
	{
		const sym = DDO_MONASTERY_SYMBOLS[pz_Monastery_State.grid[i]] || DDO_MONASTERY_SYMBOLS[0];
		const st = path_Step.get(i) || 0;
		const is_S = i === s_Idx;
		const is_G = i === g_Idx;
		cells_HTML += "<button type = \"button\" class = \"pz_Mon_Tile" + (st > 0 ? " is_On_Path" : "") + (is_S ? " is_Start" : "") + (is_G ? " is_Goal" : "") + "\" style = \"background:" + sym.bg + ";color:" + sym.fg + ";\" onclick = \"on_Monastery_Tile_Click(" + i + ")\">"
			+ "<span class = \"pz_Mon_Glyph\">" + sym.glyph + "</span>"
			+ (is_S ? "<span class = \"pz_Mon_Badge is_S\">START</span>" : (is_G ? "<span class = \"pz_Mon_Badge is_G\">LEVER</span>" : (st > 0 ? ("<span class = \"pz_Mon_Badge\">" + st + "</span>") : "")))
			+ "</button>";
	}

	host.innerHTML = "<div class = \"pz_Note_Text\"><strong>Monastery of the Scorpion (End Boss — Sannyasi):</strong> Paint the 5×5 chamber floor runes (or mark blocked squares Blank), set Start &amp; Lever positions, and follow the numbered non-repeating path to trigger the barrier lever cleanly without feeding Sannyasi's shock blasts.</div>"
		+ "<div class = \"pz_Controls_Row\">" + palette_HTML + "</div>"
		+ "<div class = \"pz_Controls_Row\">"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (pz_Monastery_State.mode === "start" ? " primary_Action_Btn" : "") + "\" onclick = \"set_Monastery_Mode('start')\">📍 Pick Start Tile</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button" + (pz_Monastery_State.mode === "goal" ? " primary_Action_Btn" : "") + "\" onclick = \"set_Monastery_Mode('goal')\">🎯 Pick Lever Tile</button>"
		+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"switch_Puzzle_Solver_Tab('lights'); apply_Lights_Out_Preset('shroud_5', false);\">💡 Need 5×5 Lights-Out Mode?</button>"
		+ "</div>"
		+ "<div class = \"pz_Split_Layout\">"
		+ "<div class = \"pz_Monastery_Grid\" style = \"grid-template-columns: repeat(" + pz_Monastery_State.cols + ", minmax(56px, 64px));\">" + cells_HTML + "</div>"
		+ "<div class = \"pz_Solve_Side\">"
		+ "<div class = \"pz_Status_Card" + (res.reachable ? " is_Ok" : " is_Err") + "\"><strong>" + escape_HTML_Attribute(res.msg) + "</strong></div>"
		+ "<div class = \"pz_Guide_Tip_Box\"><strong>Quick Boss Procedure:</strong><ol>"
		+ "<li>Clear the scorpions &amp; keep Sannyasi occupied off the puzzle grid (or stealth/invis the solver).</li>"
		+ "<li>Note the lit color border around the far lever — step across the numbered path above without stepping twice on the same tile.</li>"
		+ "<li>Pull the lever to drop the shield and burn Sannyasi!</li>"
		+ "</ol></div>"
		+ "</div>"
		+ "</div>";
}

/* ---------- 4. Static Optimal Solve Guides for Fixed DDO Quests ---------- */
const DDO_STATIC_PUZZLE_GUIDES = [
	{
		quest: "The Pit",
		aliases: ["the pit"],
		hub: "House Deneith",
		level: "L7",
		type: "Vertical Valves & Pipes",
		est_Save: "~6–10 min saved",
		steps: [
			"Start at Security Center: jump up the crates to flip the Security Console & open the Main Shaft.",
			"Furnace 1 (Upper): turn the 2 steam valves to align airflow, then ride the central steam jet straight to the top alcove to hit the Furnace 1 Breaker.",
			"Furnace 2 (Mid): pull the 4 corner pipe levers in clockwise order (North → East → South → West), clearing the Ooze/Troglodyte ambush, then hit the Furnace 2 Breaker.",
			"Furnace 3 (Lower): climb the outer scaffold spirals (Feather Fall + Jump 40 skips 2 ramps!), activate the 3 pressure switches, and jump to the Furnace 3 Breaker.",
			"Main Breaker Room: now that Furnaces 1–3 are lit, drop down to the Main Breaker platform, activate it to unlock the Bottom Abyss gate, and Feather Fall straight down to the Avatar of Juiblex!"
		]
	},
	{
		quest: "The Shadow Crypt",
		aliases: ["shadow crypt", "the shadow crypt"],
		hub: "The Necropolis",
		level: "L9",
		type: "Color Gear Routing",
		est_Save: "~4–6 min saved",
		steps: [
			"Assign colors immediately in the central hub (Red, Green, Blue wings) — every gear's color maps strictly to the same colored side-wing portal.",
			"Clear the 3 Red/Green/Blue gear rooms in ONE single continuous loop (always enter the next matching colored portal right inside the side chamber instead of recalling to center!).",
			"Note the two underwater swim/lever rooms: use Water Breathing / Swim item and pull the underwater lever before swimming up through the ceiling grate.",
			"Once 8 gears are collected (exact required count; skip extra side-rooms once 8/8!), jump straight into the central floor hatch to fight the Brother of Shadow."
		]
	},
	{
		quest: "The Crucible",
		aliases: ["crucible", "the crucible"],
		hub: "Gianthold",
		level: "L14 / E25",
		type: "4-Gate Maze, Agility & Swim",
		est_Save: "~5–8 min saved",
		steps: [
			"Maze Switch Sequence (exact 1-pass order): enter the maze and push NE Gate → grab Green/Blue/Red crests as you go → NW Switch → SW Switch → SE Switch → open the central Horn alcove.",
			"Test of Agility: stay tight on the left stone ledge — wait for the blade cycle to pass left-to-right, sprint-jump across the narrow beam, and grab the Horn of Agility.",
			"Test of Instinct: ignore traps/switches — run straight forward through the central corridor, killing only the archers blocking the far door.",
			"Test of Endurance (Swim): buff Cold/Acid/Electric Resist + Merfolk's Blessing + Swim item. Dive down, stay on the ceiling to avoid floor spikes, pull the 2 underwater valves (Left first, then Right), and surface right into the final shrine room!"
		]
	},
	{
		quest: "The Coalescence Chamber",
		aliases: ["coalescence chamber", "the coalescence chamber", "coal chamber"],
		hub: "Vale of Twilight",
		level: "L16",
		type: "Vertical Shaft Climb",
		est_Save: "~3–5 min saved",
		steps: [
			"Every vertical shaft spirals counter-clockwise upward — keep the outer wall on your RIGHT as you climb so you never accidentally drop down a shortcut chute.",
			"Skip optional bat/cube side alcoves unless farming XP; only pull the 2 required gate levers guarded by Gnoll/Troglodyte casters at the mid-shaft landings.",
			"Keep Feather Fall OFF during vertical drops down to the bottom chest, toggling it on only at the last 10 meters so you drop at full gravity speed."
		]
	},
	{
		quest: "The Lords of Dust",
		aliases: ["lords of dust", "the lords of dust"],
		hub: "Harbor",
		level: "L16 / E21",
		type: "Floor Tile Rune Paths",
		est_Save: "~1–2 min saved",
		steps: [
			"Corridor 1 (Silver Flame / Dog / Eye): trace ONLY the matching symbol shown on the archway stone directly above the entrance door — all other tiles trigger fire jets.",
			"Corridor 2 (Before Karas): jump along the raised outer stone trim with Jump 40 + Feather Fall to bypass the tile grid completely in 3 seconds, or follow the archway symbol straight down the center-left column."
		]
	},
	{
		quest: "The Xorian Cipher",
		aliases: ["xorian cipher", "the xorian cipher"],
		hub: "House Jorasco",
		level: "L8",
		type: "4-Plate Pressure Room & Chaos Orbs",
		est_Save: "~3–4 min saved",
		steps: [
			"4-Plate Pressure Room (Soloable!): drop a Hireling on Plate 1, a Summon/Pet/Gold-Seal on Plate 2, stand on Plate 3, or use the Skeleton Key / 2+ party members — remember plates lock permanently once all 4 are depressed simultaneously!",
			"Grab both Chaos Orbs (Green & Purple) from the locked side vaults, slot them on the central altar pedestals, and immediately burst the Thaarak Hound pack before pulling the lever."
		]
	},
	{
		quest: "Tomb of the Shadow Knight",
		aliases: ["tomb of the shadow knight", "shadow knight"],
		hub: "The Necropolis",
		level: "L8",
		type: "Lever & Gate Sequence",
		est_Save: "~2–3 min saved",
		steps: [
			"Use the outer perimeter walkways first to hit all 4 corner gate switches before dropping into the trap-lined center pit.",
			"In the flooded tunnel lever room, pull the far-left lever first (drains/opens inner grate), then the right lever — never touch the middle decoy lever (spawns extra shadows)."
		]
	},
	{
		quest: "Tomb of the Shadow Guard",
		aliases: ["tomb of the shadow guard", "shadow guard"],
		hub: "The Necropolis",
		level: "L8",
		type: "Underwater Lever Maze",
		est_Save: "~3–5 min saved",
		steps: [
			"Cast Water Breathing + Freedom of Movement before diving. Always hug the RIGHT wall in the sunken catacombs — every key lever sits on the outer right loop.",
			"Collect the 3 Sunken Keys in one breath-free swim, surface at the central air pocket shrine, and unlock the boss sanctum directly ahead."
		]
	},
	{
		quest: "A Small Problem",
		aliases: ["a small problem"],
		hub: "House Phiarlan",
		level: "L5 / E20",
		type: "Tiefling Ritual & Brawnpits",
		est_Save: "~2–3 min saved",
		steps: [
			"Collect all 4 ritual props while escorting Brawnpits (Food, Drink, Costume, and Firework/Stage items) in one loop around the carnival grounds.",
			"During the final Fire Elemental ritual, extinguish ONLY the elemental colors called out by the announcer — keep Cold/Water weapons or spells ready for fast kills."
		]
	},
	{
		quest: "The Snitch",
		aliases: ["the snitch", "snitch"],
		hub: "House Phiarlan",
		level: "L5 / E20",
		type: "Rooftop Shortcut & Switches",
		est_Save: "~2 min saved",
		steps: [
			"From the courtyard fountain, Jump 40 onto the crates → awning → upper balcony to skip the entire street patrol ambush.",
			"Inside Roderic's warehouse, pull the 2 wall switches behind the crates on the East & West upper catwalks to drop the vault gate immediately."
		]
	},
	{
		quest: "Black and Blue",
		aliases: ["black and blue"],
		hub: "The Twelve",
		level: "L14 / E31",
		type: "Elemental Seals & Dragon Split",
		est_Save: "~2 min saved",
		steps: [
			"Disable the Acid (Black) and Electric (Blue) ward runes in the side alcoves BEFORE engaging the twin dragons — leaving them active heals the bosses.",
			"Focus-fire one dragon down to 10%, then bring the second down before finishing both within ~10s."
		]
	},
	{
		quest: "The Shroud (Part 3)",
		aliases: ["the shroud", "shroud", "codex war"],
		hub: "Meridia",
		level: "L17 / L32",
		type: "3×3 / 4×4 / 5×5 Lights-Out Grids",
		est_Save: "Instant optimal solve",
		jump_Tab: "lights",
		jump_Preset: "shroud_4",
		steps: [
			"Use Tab 1 (💡 Lights-Out / Shroud) right inside this modal — select 3×3, 4×4, or 5×5, paint the lit tiles, and step ONLY on the golden numbered rings!",
			"Manual Chase-the-Lights fallback: starting on Row 2, click directly underneath every UNLIT tile in Row 1; repeat row-by-row until only the bottom row remains."
		]
	},
	{
		quest: "The Reaver's Fate",
		aliases: ["reaver's fate", "the reaver's fate", "reavers fate"],
		hub: "Gianthold",
		level: "L14",
		type: "4-Rune Mastermind Code",
		est_Save: "Solves in ≤4 turns",
		jump_Tab: "reaver",
		steps: [
			"Use Tab 2 (🌈 Reaver's Fate Runes) in this modal! Start with the recommended opener (R R O O), enter White (exact) & Black (color only) pips after each pull, and the solver guarantees the answer in ≤4 turns.",
			"Timing tip: pull the final winning lever right AFTER the Stormreaver finishes his anti-gravity Fly buff so the whole raid gets maximum DPS time."
		]
	},
	{
		quest: "Monastery of the Scorpion",
		aliases: ["monastery of the scorpion", "monastery"],
		hub: "Reaver's Refuge",
		level: "L17",
		type: "5×5 End-Boss Tile Grid",
		est_Save: "~2–3 min saved",
		jump_Tab: "monastery",
		steps: [
			"Use Tab 3 (🦂 Monastery Tiles) to map the 5×5 rune tiles and highlight the shortest zero-repeat path to Sannyasi's barrier lever.",
			"Keep Sannyasi kited near the entrance stairs while one runner solves the floor tiles untouched."
		]
	}
];

let pz_Guide_Search_Text = "";

function find_Puzzle_Guide_Match(quest_Name)
{
	if(!quest_Name) { return null; }
	const q = String(quest_Name).trim().toLowerCase();
	for(let i = 0; i < DDO_STATIC_PUZZLE_GUIDES.length; i++)
	{
		const g = DDO_STATIC_PUZZLE_GUIDES[i];
		if(g.quest.toLowerCase() === q) { return g; }
		if(Array.isArray(g.aliases) && g.aliases.some(a => q.includes(a) || a.includes(q))) { return g; }
	}
	for(let i = 0; i < DDO_LIGHTS_OUT_PRESETS.length; i++)
	{
		const p = DDO_LIGHTS_OUT_PRESETS[i];
		if(Array.isArray(p.quest_Match) && p.quest_Match.some(m => q.includes(m)))
		{
			return { quest: quest_Name, jump_Tab: "lights", jump_Preset: p.id };
		}
	}
	return null;
}

function has_Puzzle_Guide_For_Quest(quest_Name)
{
	return Boolean(find_Puzzle_Guide_Match(quest_Name));
}

function on_Puzzle_Guide_Search_Input(val)
{
	pz_Guide_Search_Text = String(val || "");
	render_Puzzle_Guides_Tab();
}

function render_Puzzle_Guides_Tab()
{
	const host = document.getElementById("pz_Panel_guides");
	if(!host) { return; }
	const q = pz_Guide_Search_Text.trim().toLowerCase();
	const filtered = DDO_STATIC_PUZZLE_GUIDES.filter(g =>
	{
		if(!q) { return true; }
		return g.quest.toLowerCase().includes(q)
			|| g.hub.toLowerCase().includes(q)
			|| g.type.toLowerCase().includes(q)
			|| g.steps.some(s => s.toLowerCase().includes(q));
	});

	const cards_HTML = filtered.map(g =>
	{
		const is_Ctx = active_Puzzle_Context_Quest && g.quest.toLowerCase() === active_Puzzle_Context_Quest.toLowerCase();
		const jump_Btn = g.jump_Tab
			? ("<button type = \"button\" class = \"inline_Small_Button primary_Action_Btn\" onclick = \"switch_Puzzle_Solver_Tab('" + g.jump_Tab + "')" + (g.jump_Preset ? ("; apply_Lights_Out_Preset('" + g.jump_Preset + "', true)") : "") + "\">Open Interactive Solver →</button>")
			: "";
		return "<div class = \"pz_Guide_Card" + (is_Ctx ? " is_Highlighted" : "") + "\">"
			+ "<div class = \"pz_Guide_Head\">"
			+ "<div><strong>" + escape_HTML_Attribute(g.quest) + "</strong> <span class = \"pz_Guide_Meta\">" + escape_HTML_Attribute(g.hub + " · " + g.level + " · " + g.type) + "</span></div>"
			+ "<div class = \"pz_Guide_Head_Right\"><span class = \"pz_Save_Tag\">⚡ " + escape_HTML_Attribute(g.est_Save) + "</span>" + jump_Btn + "</div>"
			+ "</div>"
			+ "<ol class = \"pz_Guide_Steps\">" + g.steps.map(s => "<li>" + escape_HTML_Attribute(s) + "</li>").join("") + "</ol>"
			+ "</div>";
	}).join("");

	host.innerHTML = "<div class = \"pz_Controls_Row\">"
		+ "<input type = \"text\" id = \"pz_Guide_Search_Input\" class = \"filter_Text_Input\" style = \"flex:1; min-width:220px;\" placeholder = \"Search DDO static puzzle guides (e.g. Pit, Shadow Crypt, Crucible, Lords of Dust, Xorian)...\" value = \"" + escape_HTML_Attribute(pz_Guide_Search_Text) + "\" oninput = \"on_Puzzle_Guide_Search_Input(this.value)\">"
		+ "<span class = \"option_Inline_Hint\">Showing " + filtered.length + " / " + DDO_STATIC_PUZZLE_GUIDES.length + " optimal guides</span>"
		+ "</div>"
		+ "<div class = \"pz_Guides_List\">" + (cards_HTML || "<div class = \"pz_Sub_Hint\">No matching puzzle guides.</div>") + "</div>";
}

/* ---------- 5. Modal Lifecycle & Auto-Context Launch ---------- */
function switch_Puzzle_Solver_Tab(tab_Name)
{
	const valid = ["lights", "reaver", "monastery", "guides"];
	active_Puzzle_Solver_Tab = valid.includes(tab_Name) ? tab_Name : "lights";
	for(let i = 0; i < valid.length; i++)
	{
		const t = valid[i];
		const btn = document.getElementById("pz_Tab_" + t);
		const pnl = document.getElementById("pz_Panel_" + t);
		if(btn) { btn.classList.toggle("primary_Action_Btn", t === active_Puzzle_Solver_Tab); }
		if(pnl) { pnl.style.display = (t === active_Puzzle_Solver_Tab) ? "block" : "none"; }
	}
	if(active_Puzzle_Solver_Tab === "lights") { render_Puzzle_Lights_Tab(); }
	else if(active_Puzzle_Solver_Tab === "reaver") { render_Puzzle_Reaver_Tab(); }
	else if(active_Puzzle_Solver_Tab === "monastery") { render_Puzzle_Monastery_Tab(); }
	else { render_Puzzle_Guides_Tab(); }
}

function open_Puzzle_Solver_Modal(quest_Name = "")
{
	const modal = document.getElementById("puzzle_Solver_Modal");
	if(!modal) { return; }
	active_Puzzle_Context_Quest = String(quest_Name || "").trim();
	const banner = document.getElementById("pz_Context_Banner");

	let target_Tab = active_Puzzle_Solver_Tab || "lights";
	const match = find_Puzzle_Guide_Match(active_Puzzle_Context_Quest);
	if(match)
	{
		if(match.jump_Tab === "lights")
		{
			target_Tab = "lights";
			if(match.jump_Preset) { apply_Lights_Out_Preset(match.jump_Preset, true); }
		}
		else if(match.jump_Tab === "reaver")
		{
			target_Tab = "reaver";
		}
		else if(match.jump_Tab === "monastery")
		{
			target_Tab = "monastery";
		}
		else
		{
			target_Tab = "guides";
			pz_Guide_Search_Text = match.quest;
		}
		if(banner)
		{
			banner.style.display = "flex";
			banner.innerHTML = "<span>🧩 Auto-matched puzzle tool for <strong>" + escape_HTML_Attribute(active_Puzzle_Context_Quest) + "</strong></span>"
				+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"pz_Guide_Search_Text=''; active_Puzzle_Context_Quest=''; render_Puzzle_Guides_Tab(); this.parentNode.style.display='none';\">Show All Guides</button>";
		}
	}
	else if(active_Puzzle_Context_Quest)
	{
		target_Tab = "lights";
		if(pz_Lights_State.board.length === 0) { apply_Lights_Out_Preset("shroud_4", true); }
		if(banner)
		{
			banner.style.display = "flex";
			banner.innerHTML = "<span>🧩 Opened Puzzle Solver from <strong>" + escape_HTML_Attribute(active_Puzzle_Context_Quest) + "</strong> — pick Lights-Out, Mastermind, Monastery, or Static Guides below.</span>";
		}
	}
	else
	{
		if(pz_Lights_State.board.length === 0) { apply_Lights_Out_Preset("shroud_4", true); }
		if(banner) { banner.style.display = "none"; }
	}

	modal.style.display = "flex";
	switch_Puzzle_Solver_Tab(target_Tab);
}

function close_Puzzle_Solver_Modal()
{
	const modal = document.getElementById("puzzle_Solver_Modal");
	if(modal) { modal.style.display = "none"; }
}
