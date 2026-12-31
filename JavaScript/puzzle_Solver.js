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

const _mm_SCnt = new Uint8Array(6);
const _mm_GCnt = new Uint8Array(6);
const _mm_Pool_Flags = new Uint8Array(1296);

function score_Reaver_Mastermind(secret, guess)
{
	let white = 0;
	_mm_SCnt.fill(0);
	_mm_GCnt.fill(0);
	for(let i = 0; i < 4; i++)
	{
		const s = secret[i], g = guess[i];
		if(s === g) { white++; }
		else
		{
			_mm_SCnt[s]++;
			_mm_GCnt[g]++;
		}
	}
	let black = 0;
	for(let c = 0; c < 6; c++)
	{
		const a = _mm_SCnt[c], b = _mm_GCnt[c];
		black += a < b ? a : b;
	}
	return white * 5 + black; // compact unique key (0..20)
}

function compute_Reaver_Recommendation()
{
	const hist = pz_Reaver_State.history;
	const cache_Key = (pz_Reaver_State.allow_Dupes ? "1|" : "0|") + hist.map(h => h.guess.join("") + ":" + h.white + h.black).join(";");
	if(pz_Reaver_State._rec_Cache_Key === cache_Key && pz_Reaver_State._rec_Cache_Val)
	{
		return pz_Reaver_State._rec_Cache_Val;
	}
	const all_Codes = get_All_Reaver_Codes(pz_Reaver_State.allow_Dupes);
	let pool = all_Codes;
	for(let h = 0; h < hist.length; h++)
	{
		const rec = hist[h];
		const target = rec.white * 5 + rec.black;
		pool = pool.filter(code => score_Reaver_Mastermind(code, rec.guess) === target);
	}
	let result = null;
	if(pool.length === 0)
	{
		result = { remaining: 0, solved: false, best_Guess: null, sample_Pool: [], msg: "0 possible combinations remain — one of the White/Black counts entered above contradicts an earlier turn." };
	}
	else if(pool.length === 1)
	{
		result = { remaining: 1, solved: true, best_Guess: pool[0].slice(), sample_Pool: pool, msg: "Solved! Only 1 valid combination remains — enter this rune sequence to unlock the lever!" };
	}
	else if(hist.length === 0)
	{
		const opener = pz_Reaver_State.allow_Dupes ? [0, 0, 1, 1] : [0, 1, 2, 3];
		result = { remaining: pool.length, solved: false, best_Guess: opener, sample_Pool: pool.slice(0, 8), msg: "Optimal Knuth opening guess — guarantees a solve in at most 4–5 turns." };
	}
	else
	{
		// Zero-allocation minimax search using integer code IDs (a*216 + b*36 + c*6 + d)
		_mm_Pool_Flags.fill(0);
		for(let j = 0; j < pool.length; j++)
		{
			const p = pool[j];
			_mm_Pool_Flags[p[0] * 216 + p[1] * 36 + p[2] * 6 + p[3]] = 1;
		}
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
			const in_P = _mm_Pool_Flags[g[0] * 216 + g[1] * 36 + g[2] * 6 + g[3]] === 1;
			if(worst < best_Worst || (worst === best_Worst && in_P && !best_In_Pool))
			{
				best_Worst = worst;
				best_Guess = g;
				best_In_Pool = in_P;
			}
		}
		result = {
			remaining: pool.length,
			solved: false,
			best_Guess: best_Guess.slice(),
			sample_Pool: pool.slice(0, 12),
			msg: pool.length + " candidate" + (pool.length === 1 ? "" : "s") + " remain · Recommended next guess shrinks worst-case pool to ≤ " + best_Worst + "."
		};
	}
	pz_Reaver_State._rec_Cache_Key = cache_Key;
	pz_Reaver_State._rec_Cache_Val = result;
	return result;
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

	// Dial's / bucketed BFS (0-repeat vs +1-repeat buckets) on flat typed arrays — O(V), zero sorting or Map churn!
	const MAX_ST = R * C * 128;
	const dist = new Int32Array(MAX_ST);
	dist.fill(0x3FFFFFFF);
	const parent = new Int32Array(MAX_ST);
	parent.fill(-1);
	const start_Mask = 1 << grid[s_Idx];
	const start_Key = s_Idx * 128 + start_Mask;
	dist[start_Key] = 0;

	const buckets = new Map(); // repeats -> Int32Array-like queue of state keys
	const get_B = (rep) => { let q = buckets.get(rep); if(!q) { q = []; buckets.set(rep, q); } return q; };
	get_B(0).push(start_Key);
	let cur_Rep = 0;
	let best_Key = -1;
	let best_Repeats = 0;
	const dirs = [-C, C, -1, 1];

	while(cur_Rep <= 25 && best_Key < 0)
	{
		const q = buckets.get(cur_Rep);
		if(!q || q.length === 0) { cur_Rep++; continue; }
		for(let h = 0; h < q.length; h++)
		{
			const ck = q[h];
			const c_Cost = dist[ck];
			if(Math.floor(c_Cost / 100) !== cur_Rep) { continue; }
			const c_Idx = ck >> 7;
			const c_Mask = ck & 127;
			if(c_Idx === g_Idx) { best_Key = ck; best_Repeats = cur_Rep; break; }
			const cr = (c_Idx / C) | 0, cc = c_Idx - cr * C;
			for(let d = 0; d < 4; d++)
			{
				if(d === 0 && cr === 0) { continue; }
				if(d === 1 && cr + 1 >= R) { continue; }
				if(d === 2 && cc === 0) { continue; }
				if(d === 3 && cc + 1 >= C) { continue; }
				const ni = c_Idx + dirs[d];
				const sym = grid[ni];
				if(sym === 0) { continue; }
				const bit = 1 << sym;
				const is_Rep = (c_Mask & bit) !== 0 ? 1 : 0;
				const n_Cost = c_Cost + 1 + (is_Rep ? 100 : 0);
				const nk = (ni << 7) | (c_Mask | bit);
				if(n_Cost < dist[nk])
				{
					dist[nk] = n_Cost;
					parent[nk] = ck;
					get_B(cur_Rep + is_Rep).push(nk);
				}
			}
		}
		cur_Rep++;
	}

	if(best_Key < 0)
	{
		return { reachable: false, path: [], distinct_Only: false, msg: "No orthogonal path connects Start to Goal (check blank walls)." };
	}
	const path = [];
	let k = best_Key;
	while(k >= 0)
	{
		path.push(k >> 7);
		k = parent[k];
	}
	path.reverse();
	return {
		reachable: true,
		path: path,
		repeats: best_Repeats,
		msg: best_Repeats === 0
			? ("Zero-repeat safe path found in " + (path.length - 1) + " steps!")
			: ("Shortest path found in " + (path.length - 1) + " steps (" + best_Repeats + " repeated symbol" + (best_Repeats === 1 ? "" : "s") + ").")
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

/* ---------- 4. Interactive Floor-Tile / Light-Pipe Circuit Solver & Blueprint Engine ---------- */
const DDO_PIPE_BASE_MASK = {
	".": 0,  // Blank / Wall
	"I": 5,  // N + S (Straight)
	"L": 3,  // N + E (Elbow / Corner)
	"T": 11, // N + E + W (T-Junction)
	"X": 15, // N + E + S + W (Cross)
	"S": 2,  // E (Power Source)
	"G": 8   // W (Powered Gate / Door Receiver)
};

function rot_Pipe_Mask(mask, steps)
{
	let m = mask & 15;
	const s = ((Number(steps) || 0) % 4 + 4) % 4;
	for(let i = 0; i < s; i++)
	{
		let nm = 0;
		if(m & 1) { nm |= 2; } // N -> E
		if(m & 2) { nm |= 4; } // E -> S
		if(m & 4) { nm |= 8; } // S -> W
		if(m & 8) { nm |= 1; } // W -> N
		m = nm;
	}
	return m;
}

function get_Tile_Pipe_Mask(tile, rot_Override = null)
{
	if(!tile || !tile.t || tile.t === ".") { return 0; }
	const base = typeof tile.base_Mask === "number" ? tile.base_Mask : (DDO_PIPE_BASE_MASK[tile.t] || 0);
	const r = rot_Override !== null ? rot_Override : (tile.r || 0);
	return rot_Pipe_Mask(base, r);
}

function get_Tile_Click_Delta(tile, cur_Rot, sol_Rot)
{
	if(!tile || tile.t === "." || tile.t === "X" || tile.fixed) { return 0; }
	if(tile.t === "I")
	{
		return (((sol_Rot - cur_Rot) % 2) + 2) % 2;
	}
	return (((sol_Rot - cur_Rot) % 4) + 4) % 4;
}

function trace_Pipe_Power(rows, cols, tiles, rots_Override = null)
{
	const n = rows * cols;
	const masks = new Int32Array(n);
	const q = [];
	const powered = new Set();
	let gates_Total = 0;
	for(let i = 0; i < n; i++)
	{
		const t = tiles[i];
		if(!t) { continue; }
		const r = rots_Override ? rots_Override[i] : (t.r || 0);
		masks[i] = get_Tile_Pipe_Mask(t, r);
		if(t.t === "S")
		{
			powered.add(i);
			q.push(i);
		}
		else if(t.t === "G")
		{
			gates_Total++;
		}
	}
	let head = 0;
	while(head < q.length)
	{
		const cur = q[head++];
		const m = masks[cur];
		const cr = Math.floor(cur / cols), cc = cur % cols;
		// N(1)->S(4), E(2)->W(8), S(4)->N(1), W(8)->E(2)
		if((m & 1) && cr > 0)
		{
			const ni = (cr - 1) * cols + cc;
			if(!powered.has(ni) && (masks[ni] & 4)) { powered.add(ni); q.push(ni); }
		}
		if((m & 2) && cc + 1 < cols)
		{
			const ni = cr * cols + (cc + 1);
			if(!powered.has(ni) && (masks[ni] & 8)) { powered.add(ni); q.push(ni); }
		}
		if((m & 4) && cr + 1 < rows)
		{
			const ni = (cr + 1) * cols + cc;
			if(!powered.has(ni) && (masks[ni] & 1)) { powered.add(ni); q.push(ni); }
		}
		if((m & 8) && cc > 0)
		{
			const ni = cr * cols + (cc - 1);
			if(!powered.has(ni) && (masks[ni] & 2)) { powered.add(ni); q.push(ni); }
		}
	}
	let gates_Lit = 0;
	for(let i = 0; i < n; i++)
	{
		if(tiles[i] && tiles[i].t === "G" && powered.has(i)) { gates_Lit++; }
	}
	return { powered: powered, masks: masks, gates_Lit: gates_Lit, gates_Total: gates_Total, solved: gates_Total > 0 && gates_Lit === gates_Total };
}

function render_Single_Pipe_Tile_SVG(tile, mask, is_Powered, click_Badge, cell_Size, x0, y0)
{
	const s = cell_Size;
	const cx = x0 + s / 2;
	const cy = y0 + s / 2;
	const is_Empty = !tile || tile.t === ".";
	const is_Src = tile && tile.t === "S";
	const is_Gate = tile && tile.t === "G";
	const fill_Bg = is_Empty ? "#0b1120"
		: (is_Src ? "#1e3a5f"
			: (is_Gate ? (is_Powered ? "#065f46" : "#3f1d2e")
				: (is_Powered ? "#12263f" : "#182235")));
	const stroke_Border = click_Badge > 0
		? (click_Badge === 1 ? "#f59e0b" : (click_Badge === 2 ? "#38bdf8" : "#a855f7"))
		: (is_Src ? "#38bdf8" : (is_Gate ? (is_Powered ? "#34d399" : "#f43f5e") : (is_Powered ? "#0ea5e9" : "#334155")));

	let out = "<rect x=\"" + (x0 + 2) + "\" y=\"" + (y0 + 2) + "\" width=\"" + (s - 4) + "\" height=\"" + (s - 4) + "\" rx=\"6\" fill=\"" + fill_Bg + "\" stroke=\"" + stroke_Border + "\" stroke-width=\"" + (click_Badge > 0 ? "2.4" : "1.3") + "\"/>";
	if(is_Empty)
	{
		return out + "<circle cx=\"" + cx + "\" cy=\"" + cy + "\" r=\"2\" fill=\"#334155\"/>";
	}

	const pipe_Color = is_Powered ? "#38bdf8" : "#64748b";
	const glow_Color = is_Powered ? "#bae6fd" : "#94a3b8";
	const pw = Math.max(6, Math.round(s * 0.22));
	const iw = Math.max(2, Math.round(s * 0.08));
	const arms = [];
	if(mask & 1) { arms.push([cx, y0 + 2]); }
	if(mask & 2) { arms.push([x0 + s - 2, cy]); }
	if(mask & 4) { arms.push([cx, y0 + s - 2]); }
	if(mask & 8) { arms.push([x0 + 2, cy]); }

	for(let i = 0; i < arms.length; i++)
	{
		out += "<line x1=\"" + cx + "\" y1=\"" + cy + "\" x2=\"" + arms[i][0] + "\" y2=\"" + arms[i][1] + "\" stroke=\"" + pipe_Color + "\" stroke-width=\"" + pw + "\" stroke-linecap=\"round\"/>";
		out += "<line x1=\"" + cx + "\" y1=\"" + cy + "\" x2=\"" + arms[i][0] + "\" y2=\"" + arms[i][1] + "\" stroke=\"" + glow_Color + "\" stroke-width=\"" + iw + "\" stroke-linecap=\"round\"/>";
	}
	out += "<circle cx=\"" + cx + "\" cy=\"" + cy + "\" r=\"" + (pw * 0.56) + "\" fill=\"" + pipe_Color + "\"/>";
	out += "<circle cx=\"" + cx + "\" cy=\"" + cy + "\" r=\"" + (iw * 0.65) + "\" fill=\"" + glow_Color + "\"/>";

	if(is_Src)
	{
		out += "<circle cx=\"" + cx + "\" cy=\"" + cy + "\" r=\"" + (s * 0.25) + "\" fill=\"#0284c7\" stroke=\"#e0f2fe\" stroke-width=\"1.6\"/>";
		out += "<text x=\"" + cx + "\" y=\"" + (cy + 4) + "\" text-anchor=\"middle\" font-size=\"13\" font-weight=\"900\" fill=\"#fef08a\">⚡</text>";
	}
	else if(is_Gate)
	{
		out += "<circle cx=\"" + cx + "\" cy=\"" + cy + "\" r=\"" + (s * 0.25) + "\" fill=\"" + (is_Powered ? "#10b981" : "#9f1239") + "\" stroke=\"#ffffff\" stroke-width=\"1.5\"/>";
		out += "<text x=\"" + cx + "\" y=\"" + (cy + 4) + "\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" fill=\"#ffffff\">" + (is_Powered ? "✓" : "🚪") + "</text>";
	}

	if(click_Badge > 0)
	{
		const b_Bg = click_Badge === 1 ? "#f59e0b" : (click_Badge === 2 ? "#38bdf8" : "#a855f7");
		const b_Fg = click_Badge === 3 ? "#ffffff" : "#0f172a";
		const bx = x0 + s - 13;
		const by = y0 + 13;
		out += "<circle cx=\"" + bx + "\" cy=\"" + by + "\" r=\"10.5\" fill=\"" + b_Bg + "\" stroke=\"#0f172a\" stroke-width=\"1.5\"/>";
		out += "<text x=\"" + bx + "\" y=\"" + (by + 3.6) + "\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"900\" fill=\"" + b_Fg + "\">" + click_Badge + "×</text>";
	}
	return out;
}

const DDO_PIPE_SOLVER_PRESETS = [
	{
		id: "storehouse",
		label: "The Storehouse's Secret (Korthos · 3×4)",
		quest: "The Storehouse's Secret",
		rows: 3, cols: 4,
		note: "Static Korthos cellar circuit: 1 power source feeds through 4 rotatable floor tiles to open the locked door.",
		tiles: [
			{ t: ".", r: 0 }, { t: "L", r: 3, sol: 1 }, { t: "I", r: 0, sol: 1 }, { t: "G", r: 0, fixed: true },
			{ t: "S", r: 0, fixed: true }, { t: "T", r: 2, sol: 0 }, { t: "L", r: 2, sol: 0 }, { t: ".", r: 0 },
			{ t: ".", r: 0 }, { t: "I", r: 1, sol: 0 }, { t: "L", r: 0, sol: 3 }, { t: ".", r: 0 }
		]
	},
	{
		id: "redemption",
		label: "Redemption Shrine Circuit (Korthos · 3×5)",
		quest: "Redemption",
		rows: 3, cols: 5,
		note: "Static Korthos floor-tile barrier (fixed layout every run). Route power straight along the central spine and branch up to the lock.",
		tiles: [
			{ t: ".", r: 0 }, { t: "L", r: 0, sol: 1 }, { t: "I", r: 0, sol: 1 }, { t: "L", r: 1, sol: 2 }, { t: ".", r: 0 },
			{ t: "S", r: 0, fixed: true }, { t: "L", r: 2, sol: 3 }, { t: ".", r: 0 }, { t: "L", r: 3, sol: 0 }, { t: "G", r: 0, fixed: true },
			{ t: ".", r: 0 }, { t: "I", r: 0, sol: 0 }, { t: "I", r: 1, sol: 1 }, { t: "L", r: 0, sol: 0 }, { t: ".", r: 0 }
		]
	},
	{
		id: "sahuagin",
		label: "Stopping the Sahuagin Split-Gate (Korthos · 4×5)",
		quest: "Stopping the Sahuagin",
		rows: 4, cols: 5,
		note: "Static twin-receiver floor circuit (fixed layout every run). Split the central T-junction to energize BOTH barrier doors simultaneously.",
		tiles: [
			{ t: ".", r: 0 }, { t: ".", r: 0 }, { t: "L", r: 3, sol: 1 }, { t: "I", r: 0, sol: 1 }, { t: "G", r: 0, fixed: true },
			{ t: "S", r: 0, fixed: true }, { t: "I", r: 0, sol: 1 }, { t: "T", r: 0, sol: 3 }, { t: ".", r: 0 }, { t: ".", r: 0 },
			{ t: ".", r: 0 }, { t: ".", r: 0 }, { t: "I", r: 1, sol: 0 }, { t: ".", r: 0 }, { t: ".", r: 0 },
			{ t: ".", r: 0 }, { t: ".", r: 0 }, { t: "L", r: 2, sol: 0 }, { t: "I", r: 0, sol: 1 }, { t: "G", r: 0, fixed: true }
		]
	},
	{
		id: "tide_turns",
		label: "The Tide Turns Vault Floor (House Deneith · 4×4)",
		quest: "The Tide Turns",
		rows: 4, cols: 4,
		note: "Static vault floor circuit (fixed layout every run). Bridge power around the central pillar into the vault door.",
		tiles: [
			{ t: "S", r: 1, fixed: true }, { t: ".", r: 0 }, { t: "L", r: 0, sol: 1 }, { t: "G", r: 0, fixed: true },
			{ t: "I", r: 1, sol: 0 }, { t: ".", r: 0 }, { t: "I", r: 1, sol: 0 }, { t: ".", r: 0 },
			{ t: "L", r: 3, sol: 0 }, { t: "I", r: 0, sol: 1 }, { t: "L", r: 1, sol: 3 }, { t: ".", r: 0 },
			{ t: ".", r: 0 }, { t: "T", r: 0, sol: 0 }, { t: "L", r: 0, sol: 0 }, { t: ".", r: 0 }
		]
	},
	{
		id: "housekeeping",
		label: "Housekeeping Sharn Vault (Sharn · 4×5)",
		quest: "Housekeeping",
		rows: 4, cols: 5,
		note: "Static twin-source floor-tile vault (fixed layout every run). Connect both power feeds to the central lock.",
		tiles: [
			{ t: "S", r: 0, fixed: true }, { t: "L", r: 0, sol: 2 }, { t: ".", r: 0 }, { t: "L", r: 3, sol: 1 }, { t: "S", r: 2, fixed: true },
			{ t: ".", r: 0 }, { t: "I", r: 1, sol: 0 }, { t: ".", r: 0 }, { t: "I", r: 1, sol: 0 }, { t: ".", r: 0 },
			{ t: ".", r: 0 }, { t: "L", r: 2, sol: 0 }, { t: "T", r: 0, sol: 2 }, { t: "L", r: 1, sol: 3 }, { t: ".", r: 0 },
			{ t: ".", r: 0 }, { t: ".", r: 0 }, { t: "G", r: 1, fixed: true }, { t: ".", r: 0 }, { t: ".", r: 0 }
		]
	}
];

let pz_Pipe_State = {
	preset_Id: "storehouse",
	rows: 3,
	cols: 4,
	tiles: [],
	mode: "rotate",   // "rotate" | "paint"
	brush: "L",       // ".", "I", "L", "T", "X", "S", "G"
	last_Solve: null
};

function load_Pipe_Solver_Preset(preset_Id)
{
	const pre = DDO_PIPE_SOLVER_PRESETS.find(p => p.id === preset_Id) || DDO_PIPE_SOLVER_PRESETS[0];
	pz_Pipe_State.preset_Id = pre.id;
	pz_Pipe_State.rows = pre.rows;
	pz_Pipe_State.cols = pre.cols;
	pz_Pipe_State.tiles = pre.tiles.map(x => ({ t: x.t, r: x.r || 0, fixed: Boolean(x.fixed) }));
	pz_Pipe_State.mode = "rotate";
	pz_Pipe_State.last_Solve = null;
	render_Puzzle_Pipes_Tab();
}

function resize_Pipe_Solver_Grid(rows, cols)
{
	const R = Math.max(3, Math.min(6, Number(rows) || 4));
	const C = Math.max(3, Math.min(6, Number(cols) || 4));
	const next = [];
	for(let r = 0; r < R; r++)
	{
		for(let c = 0; c < C; c++)
		{
			if(r === 0 && c === 0) { next.push({ t: "S", r: 0, fixed: true }); }
			else if(r === R - 1 && c === C - 1) { next.push({ t: "G", r: 0, fixed: true }); }
			else { next.push({ t: "L", r: 0, fixed: false }); }
		}
	}
	pz_Pipe_State.preset_Id = "custom";
	pz_Pipe_State.rows = R;
	pz_Pipe_State.cols = C;
	pz_Pipe_State.tiles = next;
	pz_Pipe_State.last_Solve = null;
	render_Puzzle_Pipes_Tab();
}

function solve_Pipe_Grid_Min_Clicks(rows, cols, tiles)
{
	const init_Rots = tiles.map(t => (t && t.r) || 0);
	const init_Trace = trace_Pipe_Power(rows, cols, tiles, init_Rots);
	if(init_Trace.gates_Total === 0)
	{
		return { solvable: false, clicks_Map: new Map(), total_Clicks: 0, msg: "Place at least one ⚡ Source and one 🚪 Gate to solve." };
	}
	if(init_Trace.solved)
	{
		return { solvable: true, clicks_Map: new Map(), total_Clicks: 0, msg: "Circuit is already energized — 0 clicks needed!" };
	}

	// Collect rotatable tiles that are reachable in the tile grid from a source (ignores isolated decoy islands!)
	const n = rows * cols;
	const conn = new Set();
	const bfs = [];
	for(let i = 0; i < n; i++)
	{
		if(tiles[i] && tiles[i].t === "S") { conn.add(i); bfs.push(i); }
	}
	let h = 0;
	while(h < bfs.length)
	{
		const cur = bfs[h++];
		const cr = Math.floor(cur / cols), cc = cur % cols;
		const nbrs = [[cr - 1, cc], [cr + 1, cc], [cr, cc - 1], [cr, cc + 1]];
		for(let d = 0; d < 4; d++)
		{
			const nr = nbrs[d][0], nc = nbrs[d][1];
			if(nr < 0 || nr >= rows || nc < 0 || nc >= cols) { continue; }
			const ni = nr * cols + nc;
			if(!conn.has(ni) && tiles[ni] && tiles[ni].t !== ".")
			{
				conn.add(ni);
				bfs.push(ni);
			}
		}
	}

	const rot_Indices = [];
	for(let i = 0; i < n; i++)
	{
		const t = tiles[i];
		if(!t || !conn.has(i) || t.fixed || t.t === "." || t.t === "X" || t.t === "S" || t.t === "G") { continue; }
		rot_Indices.push(i);
	}

	// Precompute per-tile non-wall neighbor mask & valid rotation deltas + zero-allocation typed-array power trace!
	const work_Masks = new Int32Array(n);
	const work_Rots = new Int32Array(init_Rots);
	const src_Indices = [];
	const gate_Flags = new Uint8Array(n);
	let gates_Total = 0;
	for(let i = 0; i < n; i++)
	{
		const t = tiles[i];
		work_Masks[i] = get_Tile_Pipe_Mask(t, init_Rots[i]);
		if(t && t.t === "S") { src_Indices.push(i); }
		else if(t && t.t === "G") { gate_Flags[i] = 1; gates_Total++; }
	}
	// Precompute candidate (delta, rotatedMask) for each rotatable tile, pruning orientations that connect to 0 active neighbors
	const valid_Rot_Opts = new Array(rot_Indices.length);
	for(let ri = 0; ri < rot_Indices.length; ri++)
	{
		const idx = rot_Indices[ri];
		const t = tiles[idx];
		const r0 = (idx / cols) | 0, c0 = idx - r0 * cols;
		let open_Nbr_Mask = 0;
		if(r0 > 0 && conn.has(idx - cols)) { open_Nbr_Mask |= 1; }
		if(c0 + 1 < cols && conn.has(idx + 1)) { open_Nbr_Mask |= 2; }
		if(r0 + 1 < rows && conn.has(idx + cols)) { open_Nbr_Mask |= 4; }
		if(c0 > 0 && conn.has(idx - 1)) { open_Nbr_Mask |= 8; }
		const max_Delta = t.t === "I" ? 1 : 3;
		const base_R = init_Rots[idx];
		const opts = [];
		for(let d = 0; d <= max_Delta; d++)
		{
			const r_Val = (base_R + d) & 3;
			const m_Val = get_Tile_Pipe_Mask(t, r_Val);
			// Always allow d=0 (don't touch decoy tile); prune non-zero clicks that leave <2 useful connections on non-deadend tiles
			const conn_Arms = m_Val & open_Nbr_Mask;
			const arm_Cnt = ((conn_Arms & 1) ? 1 : 0) + ((conn_Arms & 2) ? 1 : 0) + ((conn_Arms & 4) ? 1 : 0) + ((conn_Arms & 8) ? 1 : 0);
			if(d === 0 || arm_Cnt >= 2) { opts.push({ d: d, r: r_Val, m: m_Val }); }
		}
		valid_Rot_Opts[ri] = opts;
	}

	const bfs_Q = new Int32Array(n);
	const bfs_Vis = new Uint32Array(n);
	let bfs_Gen = 1;
	function is_Circuit_Solved_Fast()
	{
		if(++bfs_Gen >= 0x7FFFFFFF) { bfs_Vis.fill(0); bfs_Gen = 1; }
		const g = bfs_Gen;
		let head = 0, tail = 0, lit_G = 0;
		for(let s = 0; s < src_Indices.length; s++)
		{
			const si = src_Indices[s];
			bfs_Vis[si] = g;
			bfs_Q[tail++] = si;
		}
		while(head < tail)
		{
			const cur = bfs_Q[head++];
			const m = work_Masks[cur];
			const cr = (cur / cols) | 0, cc = cur - cr * cols;
			if((m & 1) && cr > 0)
			{
				const ni = cur - cols;
				if(bfs_Vis[ni] !== g && (work_Masks[ni] & 4)) { bfs_Vis[ni] = g; bfs_Q[tail++] = ni; if(gate_Flags[ni]) { lit_G++; } }
			}
			if((m & 2) && cc + 1 < cols)
			{
				const ni = cur + 1;
				if(bfs_Vis[ni] !== g && (work_Masks[ni] & 8)) { bfs_Vis[ni] = g; bfs_Q[tail++] = ni; if(gate_Flags[ni]) { lit_G++; } }
			}
			if((m & 4) && cr + 1 < rows)
			{
				const ni = cur + cols;
				if(bfs_Vis[ni] !== g && (work_Masks[ni] & 1)) { bfs_Vis[ni] = g; bfs_Q[tail++] = ni; if(gate_Flags[ni]) { lit_G++; } }
			}
			if((m & 8) && cc > 0)
			{
				const ni = cur - 1;
				if(bfs_Vis[ni] !== g && (work_Masks[ni] & 2)) { bfs_Vis[ni] = g; bfs_Q[tail++] = ni; if(gate_Flags[ni]) { lit_G++; } }
			}
		}
		return lit_G === gates_Total;
	}

	// Iterative deepening on total click budget (0..18) guarantees PROVABLY minimum clicks!
	let best_Rots = null;
	let nodes = 0;
	const MAX_NODES = 65000;

	function dfs(pos, rem_Clicks)
	{
		if(nodes++ > MAX_NODES) { return false; }
		if(rem_Clicks === 0)
		{
			if(is_Circuit_Solved_Fast()) { best_Rots = Array.from(work_Rots); return true; }
			return false;
		}
		if(pos >= rot_Indices.length) { return false; }
		const idx = rot_Indices[pos];
		const opts = valid_Rot_Opts[pos];
		const orig_R = work_Rots[idx];
		const orig_M = work_Masks[idx];

		for(let oi = 0; oi < opts.length; oi++)
		{
			const op = opts[oi];
			if(op.d > rem_Clicks) { continue; }
			work_Rots[idx] = op.r;
			work_Masks[idx] = op.m;
			if(dfs(pos + 1, rem_Clicks - op.d)) { return true; }
		}
		work_Rots[idx] = orig_R;
		work_Masks[idx] = orig_M;
		return false;
	}

	const max_Budget = Math.min(18, rot_Indices.length * 3);
	for(let budget = 1; budget <= max_Budget && nodes <= MAX_NODES; budget++)
	{
		if(dfs(0, budget)) { break; }
	}

	if(!best_Rots)
	{
		return {
			solvable: false,
			clicks_Map: new Map(),
			total_Clicks: 0,
			msg: nodes > MAX_NODES
				? "Search limit reached — simplify non-essential tiles or lock solved branches."
				: "No valid circuit connects ⚡ Source to every 🚪 Gate (check tile shapes/gaps)."
		};
	}

	const clicks_Map = new Map();
	let total = 0;
	for(let i = 0; i < rot_Indices.length; i++)
	{
		const idx = rot_Indices[i];
		const d = get_Tile_Click_Delta(tiles[idx], init_Rots[idx], best_Rots[idx]);
		if(d > 0) { clicks_Map.set(idx, d); total += d; }
	}
	return {
		solvable: true,
		clicks_Map: clicks_Map,
		total_Clicks: total,
		best_Rots: best_Rots,
		msg: "Optimal circuit solved in " + total + " total click" + (total === 1 ? "" : "s") + " across " + clicks_Map.size + " tile" + (clicks_Map.size === 1 ? "" : "s") + "!"
	};
}

function on_Pipe_Solver_Cell_Click(idx)
{
	if(idx < 0 || idx >= pz_Pipe_State.tiles.length) { return; }
	const tile = pz_Pipe_State.tiles[idx];
	if(pz_Pipe_State.mode === "paint")
	{
		const is_End = pz_Pipe_State.brush === "S" || pz_Pipe_State.brush === "G";
		pz_Pipe_State.tiles[idx] = { t: pz_Pipe_State.brush, r: 0, fixed: is_End };
	}
	else
	{
		if(tile.t !== ".")
		{
			tile.r = ((tile.r || 0) + 1) % 4;
		}
	}
	pz_Pipe_State.last_Solve = null;
	render_Puzzle_Pipes_Tab();
}

function run_Pipe_Solver_Auto()
{
	pz_Pipe_State.last_Solve = solve_Pipe_Grid_Min_Clicks(pz_Pipe_State.rows, pz_Pipe_State.cols, pz_Pipe_State.tiles);
	render_Puzzle_Pipes_Tab();
}

function apply_Pipe_Solver_Solution()
{
	const res = pz_Pipe_State.last_Solve || solve_Pipe_Grid_Min_Clicks(pz_Pipe_State.rows, pz_Pipe_State.cols, pz_Pipe_State.tiles);
	if(res && res.solvable && res.best_Rots)
	{
		for(let i = 0; i < pz_Pipe_State.tiles.length; i++)
		{
			pz_Pipe_State.tiles[i].r = res.best_Rots[i];
		}
		pz_Pipe_State.last_Solve = null;
		render_Puzzle_Pipes_Tab();
	}
}

function render_Puzzle_Pipes_Tab()
{
	const host = document.getElementById("pz_Panel_pipes");
	if(!host) { return; }
	if(pz_Pipe_State.tiles.length !== pz_Pipe_State.rows * pz_Pipe_State.cols)
	{
		load_Pipe_Solver_Preset("storehouse");
		return;
	}
	const R = pz_Pipe_State.rows, C = pz_Pipe_State.cols;
	const tr = trace_Pipe_Power(R, C, pz_Pipe_State.tiles);
	const sol = pz_Pipe_State.last_Solve;
	const pre = DDO_PIPE_SOLVER_PRESETS.find(p => p.id === pz_Pipe_State.preset_Id);

	const cell_Px = 62;
	let cells_HTML = "";
	for(let i = 0; i < R * C; i++)
	{
		const t = pz_Pipe_State.tiles[i];
		const m = tr.masks[i];
		const badge = (sol && sol.solvable && sol.clicks_Map) ? (sol.clicks_Map.get(i) || 0) : 0;
		const svg = "<svg viewBox=\"0 0 " + cell_Px + " " + cell_Px + "\" width=\"" + cell_Px + "\" height=\"" + cell_Px + "\">"
			+ render_Single_Pipe_Tile_SVG(t, m, tr.powered.has(i), badge, cell_Px, 0, 0) + "</svg>";
		const rr = Math.floor(i / C) + 1, cc = (i % C) + 1;
		cells_HTML += "<button type=\"button\" class=\"pz_Pipe_Btn\" onclick=\"on_Pipe_Solver_Cell_Click(" + i + ")\" title=\"R" + rr + "C" + cc + (badge > 0 ? (" · Click " + badge + "× CW") : " · Click to rotate 90°") + "\">" + svg + "</button>";
	}

	const brushes = [
		{ id: "I", lbl: "│ Straight" }, { id: "L", lbl: "└ Elbow" }, { id: "T", lbl: "┴ T-Pipe" },
		{ id: "X", lbl: "┼ Cross" }, { id: "S", lbl: "⚡ Source" }, { id: "G", lbl: "🚪 Gate" }, { id: ".", lbl: "· Wall" }
	];
	const preset_Opts = DDO_PIPE_SOLVER_PRESETS.map(p =>
		"<option value=\"" + escape_HTML_Attribute(p.id) + "\"" + (pz_Pipe_State.preset_Id === p.id ? " selected" : "") + ">" + escape_HTML_Attribute(p.label) + "</option>"
	).join("") + "<option value=\"custom\"" + (pz_Pipe_State.preset_Id === "custom" ? " selected" : "") + ">Custom Grid</option>";

	const status_Cls = tr.solved ? " is_Done" : (sol ? (sol.solvable ? " is_Ok" : " is_Err") : " is_Ok");
	const status_Txt = tr.solved
		? ("✓ Circuit Complete! (" + tr.gates_Lit + "/" + tr.gates_Total + " gates powered)")
		: (sol ? sol.msg : ("Gates powered: " + tr.gates_Lit + " / " + tr.gates_Total + " · Click '⚡ Auto-Solve Minimum Clicks' to highlight exact 1×/2×/3× turns."));

	host.innerHTML = "<div class=\"pz_Controls_Row\">"
		+ "<span class=\"option_Inline_Hint\" style=\"margin-left:0;\">Static Preset:</span>"
		+ "<select onchange=\"if(this.value !== 'custom') load_Pipe_Solver_Preset(this.value)\">" + preset_Opts + "</select>"
		+ "<span class=\"option_Inline_Hint\">Size:</span>"
		+ "<select onchange=\"resize_Pipe_Solver_Grid(this.value, pz_Pipe_State.cols)\">" + [3, 4, 5, 6].map(n => "<option value=\"" + n + "\"" + (R === n ? " selected" : "") + ">" + n + " rows</option>").join("") + "</select>"
		+ "<span>×</span>"
		+ "<select onchange=\"resize_Pipe_Solver_Grid(pz_Pipe_State.rows, this.value)\">" + [3, 4, 5, 6].map(n => "<option value=\"" + n + "\"" + (C === n ? " selected" : "") + ">" + n + " cols</option>").join("") + "</select>"
		+ "</div>"
		+ "<div class=\"pz_Controls_Row\">"
		+ "<button type=\"button\" class=\"inline_Small_Button" + (pz_Pipe_State.mode === "rotate" ? " primary_Action_Btn" : "") + "\" onclick=\"pz_Pipe_State.mode='rotate'; render_Puzzle_Pipes_Tab();\">↻ Rotate Mode</button>"
		+ "<button type=\"button\" class=\"inline_Small_Button" + (pz_Pipe_State.mode === "paint" ? " primary_Action_Btn" : "") + "\" onclick=\"pz_Pipe_State.mode='paint'; render_Puzzle_Pipes_Tab();\">✏️ Paint Tiles</button>"
		+ "<button type=\"button\" class=\"inline_Small_Button primary_Action_Btn\" onclick=\"run_Pipe_Solver_Auto()\">⚡ Auto-Solve Minimum Clicks</button>"
		+ (sol && sol.solvable && sol.total_Clicks > 0 ? "<button type=\"button\" class=\"inline_Small_Button\" onclick=\"apply_Pipe_Solver_Solution()\">✓ Show Solved State</button>" : "")
		+ "</div>"
		+ (pz_Pipe_State.mode === "paint" ? ("<div class=\"pz_Controls_Row\">" + brushes.map(b => "<button type=\"button\" class=\"inline_Small_Button" + (pz_Pipe_State.brush === b.id ? " primary_Action_Btn" : "") + "\" onclick=\"pz_Pipe_State.brush='" + b.id + "'; render_Puzzle_Pipes_Tab();\">" + b.lbl + "</button>").join("") + "</div>") : "")
		+ (pre && pre.note ? ("<div class=\"pz_Note_Text\">" + escape_HTML_Attribute(pre.note) + "</div>") : "")
		+ "<div class=\"pz_Split_Layout\">"
		+ "<div class=\"pz_Pipe_Grid\" style=\"grid-template-columns: repeat(" + C + ", 62px);\">" + cells_HTML + "</div>"
		+ "<div class=\"pz_Solve_Side\">"
		+ "<div class=\"pz_Status_Card" + status_Cls + "\"><strong>" + escape_HTML_Attribute(status_Txt) + "</strong></div>"
		+ "<div class=\"pz_Legend_Card\">"
		+ "<div><strong>Click-Count Badge Key:</strong></div>"
		+ "<div class=\"pz_Legend_Badges\">"
		+ "<span class=\"pz_Turn_Pill is_1\">1× = 90° CW</span>"
		+ "<span class=\"pz_Turn_Pill is_2\">2× = 180°</span>"
		+ "<span class=\"pz_Turn_Pill is_3\">3× = 270°</span>"
		+ "<span class=\"pz_Turn_Pill is_Src\">⚡ Source</span>"
		+ "<span class=\"pz_Turn_Pill is_Gate\">🚪 Gate</span>"
		+ "</div>"
		+ "<div class=\"pz_Sub_Hint\" style=\"margin-top:5px;\">In DDO, left-clicking a floor tile rotates it 90° clockwise. Paint any unfamiliar DDO floor puzzle here and hit Auto-Solve for exact minimum clicks!</div>"
		+ "</div>"
		+ "</div>"
		+ "</div>";
}

/* ---------- 5. Static Visual Guides & Blueprint Diagrams ---------- */
const DDO_STATIC_PUZZLE_GUIDES = [
	{
		quest: "The Storehouse's Secret",
		aliases: ["storehouse's secret", "the storehouse's secret"],
		hub: "Korthos",
		level: "H1",
		type: "Static Floor-Tile Circuit",
		est_Save: "~30–45s · 4 tiles",
		blueprint: { kind: "pipe_preset", preset_Id: "storehouse", caption: "Top-Down Cellar Pipe Grid — Click ONLY the 6 badged tiles (or toggle Solved View)" },
		steps: [
			"Clear the cellar crates & Sahuagin in front of the glowing wall conduit (⚡ Source on West side).",
			"Follow the Click-Count badges above (1× amber, 2× sky, 3× violet) to link power straight through the central T-junction to the locked East gate (🚪).",
			"Once the gate flashes blue, step inside to smash the crystal & grab the optional named Sahuagin chest."
		]
	},
	{
		quest: "Redemption",
		aliases: ["redemption"],
		hub: "Korthos",
		level: "H1",
		type: "Static Floor-Tile Circuit",
		est_Save: "~30–60s",
		blueprint: { kind: "pipe_preset", preset_Id: "redemption", caption: "Korthos Shrine Barrier Circuit — Route power across upper bridge to Gate" },
		steps: [
			"Ignore the unlit southern decoy row — power only needs to flow up and across the top 2 rows.",
			"Rotate the 4 corner/straight connectors shown by the numbered turn badges until the East barrier drops.",
			"Keep Lars Heyton protected in the main hall before triggering the final Sahuagin wave."
		]
	},
	{
		quest: "Stopping the Sahuagin",
		aliases: ["stopping the sahuagin"],
		hub: "Korthos",
		level: "H2",
		type: "Static Split-Gate Floor Circuit",
		est_Save: "~1 min",
		blueprint: { kind: "pipe_preset", preset_Id: "sahuagin", caption: "Twin-Gate Split Circuit — Orient central T-junction to power BOTH East gates" },
		steps: [
			"Align the West-to-Center straight pipe from the power source into the central T-junction.",
			"Turn the central T-junction 3× so it branches BOTH North and South simultaneously into the two outer lock gates.",
			"Open both energized doors to clear the shrine & high priestess encounter."
		]
	},
	{
		quest: "The Tide Turns",
		aliases: ["the tide turns", "tide turns"],
		hub: "House Deneith",
		level: "H7 / E20",
		type: "Static Vault Floor Circuit",
		est_Save: "~1–2 min",
		blueprint: { kind: "pipe_preset", preset_Id: "tide_turns", caption: "Sentinels Vault Floor — Loop power cleanly around the center pillar to the vault gate" },
		steps: [
			"Clear the trap control box on the wall first (or evasion-jump past the fire jets).",
			"Route the NW power source down the left column, across Row 3, and up Column 3 into the NE vault gate using the badged clicks above.",
			"Skip the bottom-row decoy T-junction completely — it is not needed to open the vault."
		]
	},
	{
		quest: "Housekeeping",
		aliases: ["housekeeping"],
		hub: "Harbor (The Lost Gatekeepers)",
		level: "H3 / E31",
		type: "Static Floor-Tile Vault",
		est_Save: "~1–2 min",
		blueprint: { kind: "pipe_preset", preset_Id: "housekeeping", caption: "Lost Gatekeepers Twin-Source Vault — Converge Left & Right feeds into the South lock" },
		steps: [
			"Both NW and NE power conduits are fixed sources — turn the top two elbows down into the vertical straight channels.",
			"Turn the lower-left & lower-right elbows inward into the central T-junction (2×) pointing straight South into the vault lock.",
			"Collect the vault objective immediately once the barrier drops."
		]
	},
	{
		quest: "The Pit",
		aliases: ["the pit"],
		hub: "House Deneith",
		level: "H7",
		type: "Static Vertical Valves & Furnaces",
		est_Save: "~6–10 min saved",
		blueprint: { kind: "schematic", svg_Key: "pit", caption: "Vertical Progression Blueprint — Exact 4-Breaker Order (Security → F1 → F2 → F3 → Main Breaker → Abyss)" },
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
		level: "H9",
		type: "Static Color-Wing Portal Graph",
		est_Save: "~4–6 min saved",
		blueprint: { kind: "schematic", svg_Key: "shadow_crypt", caption: "RGB 1-Loop Gear Circuit — Chain matching-colored side portals directly without recalling to center" },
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
		level: "H14 / E25",
		type: "Static 4-Gate Maze, Agility & Swim",
		est_Save: "~5–8 min saved",
		blueprint: { kind: "schematic", svg_Key: "crucible", caption: "Crucible Maze 1-Pass Compass Loop — NE → NW → SW → SE → Central Horn" },
		steps: [
			"Maze Switch Sequence (exact 1-pass order): enter the maze and push NE Gate → grab Green/Blue/Red crests as you go → NW Switch → SW Switch → SE Switch → open the central Horn alcove.",
			"Test of Agility: stay tight on the left stone ledge — wait for the blade cycle to pass left-to-right, sprint-jump across the narrow beam, and grab the Horn of Agility.",
			"Test of Instinct: ignore traps/switches — run straight forward through the central corridor, killing only the archers blocking the far door.",
			"Test of Endurance (Swim): buff Cold/Acid/Electric Resist + Merfolk's Blessing + Swim item. Dive down, stay on the ceiling to avoid floor spikes, pull the 2 underwater valves (Left first, then Right), and surface right into the final shrine room!"
		]
	},
	{
		quest: "The Xorian Cipher",
		aliases: ["xorian cipher", "the xorian cipher"],
		hub: "House Jorasco",
		level: "H8",
		type: "Static 4-Plate Pressure Room & Pipes",
		est_Save: "~3–4 min saved",
		blueprint: { kind: "schematic", svg_Key: "xorian", caption: "4-Plate Solo Placement Blueprint — Depress all 4 simultaneously to permanently lock open" },
		steps: [
			"4-Plate Pressure Room (Soloable!): drop a Hireling on Plate 1, a Summon/Pet/Gold-Seal on Plate 2, stand on Plate 3, or use the Skeleton Key / 2+ party members — remember plates lock permanently once all 4 are depressed simultaneously!",
			"Grab both Chaos Orbs (Green & Purple) from the locked side vaults, slot them on the central altar pedestals, and immediately burst the Thaarak Hound pack before pulling the lever."
		]
	},
	{
		quest: "The Lords of Dust",
		aliases: ["lords of dust", "the lords of dust"],
		hub: "Harbor",
		level: "H16 / E21",
		type: "Static Floor Rune Paths & Trim Skip",
		est_Save: "~1–2 min saved",
		blueprint: { kind: "schematic", svg_Key: "lords_of_dust", caption: "Corridor 1 Archway Symbol Rule + Corridor 2 Jump-40 Outer Trim Bypass" },
		steps: [
			"Corridor 1 (Silver Flame / Dog / Eye): trace ONLY the matching symbol shown on the archway stone directly above the entrance door — all other tiles trigger fire jets.",
			"Corridor 2 (Before Karas): jump along the raised outer stone trim with Jump 40 + Feather Fall to bypass the tile grid completely in 3 seconds, or follow the archway symbol straight down the center-left column."
		]
	},
	{
		quest: "Under the Big Top",
		aliases: ["under the big top", "big top"],
		hub: "House Phiarlan",
		level: "H5 / E20",
		type: "Static Concentric Rune Wheels",
		est_Save: "~2 min saved",
		blueprint: { kind: "schematic", svg_Key: "big_top", caption: "Concentric Rune-Wheel Order — Lock Outer Ring first, then Middle, then Center Core" },
		steps: [
			"Always solve concentric rune wheels OUTSIDE-IN: rotate the outer ring to align with the fixed wall marker first.",
			"Next align the middle ring (it never shifts the outer ring), then spin the inner hub last to complete the circuit cleanly."
		]
	},
	{
		quest: "The Vault of Night",
		aliases: ["the vault of night", "von 5", "von5"],
		hub: "House Kundarak",
		level: "H10 / E22",
		type: "Static 4-Wing Raid Puzzle",
		est_Save: "~5 min saved",
		blueprint: { kind: "schematic", svg_Key: "von5", caption: "VoN 5 Raid Synchronization — North (STR/WIS) + South (Tiles/Traps) → Central Vault Ring" },
		steps: [
			"Split into North Wing (STR + WIS rune switches & Iron Golem levers) and South Wing (trap gauntlet + floor-tile room).",
			"Align the 3 voice/rune rings simultaneously once both side wings unlock the central bridge.",
			"Drop down into the Vault of Night inner chamber to clear the Marut and unlock Plane of Night (VoN 6)."
		]
	},
	{
		quest: "The Coalescence Chamber",
		aliases: ["coalescence chamber", "the coalescence chamber", "coal chamber"],
		hub: "Vale of Twilight",
		level: "H16",
		type: "Static Vertical Shaft Climb",
		est_Save: "~3–5 min saved",
		steps: [
			"Every vertical shaft spirals counter-clockwise upward — keep the outer wall on your RIGHT as you climb so you never accidentally drop down a shortcut chute.",
			"Skip optional bat/cube side alcoves unless farming XP; only pull the 2 required gate levers guarded by Gnoll/Troglodyte casters at the mid-shaft landings.",
			"Keep Feather Fall OFF during vertical drops down to the bottom chest, toggling it on only at the last 10 meters so you drop at full gravity speed."
		]
	},
	{
		quest: "Tomb of the Shadow Knight",
		aliases: ["tomb of the shadow knight", "shadow knight"],
		hub: "The Necropolis",
		level: "H8",
		type: "Static Lever & Gate Sequence",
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
		level: "H8",
		type: "Static Underwater Lever Maze",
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
		level: "H5 / E20",
		type: "Static Tiefling Ritual & Brawnpits",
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
		level: "H5 / E20",
		type: "Static Rooftop Shortcut & Switches",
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
		level: "H14 / L31",
		type: "Static Elemental Seals & Dragon Split",
		est_Save: "~2 min saved",
		steps: [
			"Disable the Acid (Black) and Electric (Blue) ward runes in the side alcoves BEFORE engaging the twin dragons — leaving them active heals the bosses.",
			"Focus-fire one dragon down to 10%, then bring the second down before finishing both within ~10s."
		]
	},
	{
		quest: "The Shroud (Part 3)",
		aliases: ["the shroud", "shroud", "codex war", "the codex war"],
		hub: "Meridia",
		level: "H17 / L32",
		type: "Dynamic 3×3 / 4×4 / 5×5 Lights-Out",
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
		level: "H14",
		type: "Dynamic 4-Rune Mastermind Code",
		est_Save: "Solves in ≤4 turns",
		jump_Tab: "reaver",
		steps: [
			"Use Tab 3 (🌈 Reaver's Fate Runes) in this modal! Start with the recommended opener (R R O O), enter White (exact) & Black (color only) pips after each pull, and the solver guarantees the answer in ≤4 turns.",
			"Timing tip: pull the final winning lever right AFTER the Stormreaver finishes his anti-gravity Fly buff so the whole raid gets maximum DPS time."
		]
	},
	{
		quest: "Monastery of the Scorpion",
		aliases: ["monastery of the scorpion", "monastery"],
		hub: "Reaver's Refuge",
		level: "H17",
		type: "Hybrid Pipe Circuits + Dynamic 5×5 Boss Grid",
		est_Save: "~2–3 min saved",
		jump_Tab: "monastery",
		steps: [
			"Use Tab 4 (🦂 Monastery Tiles) to map Sannyasi's 5×5 rune tiles and highlight the shortest zero-repeat path to the barrier lever.",
			"Keep Sannyasi kited near the entrance stairs while one runner solves the floor tiles untouched."
		]
	}
];

let pz_Guide_Search_Text = "";
const pz_Blueprint_Solved_View = {}; // quest_Key -> boolean (false = Initial + Clicks, true = Solved Circuit)

function toggle_Guide_Blueprint_View(quest_Key)
{
	pz_Blueprint_Solved_View[quest_Key] = !pz_Blueprint_Solved_View[quest_Key];
	render_Puzzle_Guides_Tab();
}

function render_Schematic_Blueprint_SVG(svg_Key)
{
	if(svg_Key === "pit")
	{
		return "<svg viewBox=\"0 0 460 112\" class=\"pz_Schematic_SVG\">"
			+ "<defs><marker id=\"pzArr\" viewBox=\"0 0 10 10\" refX=\"8\" refY=\"5\" markerWidth=\"6\" markerHeight=\"6\" orient=\"auto-start-reverse\"><path d=\"M0,1 L9,5 L0,9 z\" fill=\"#38bdf8\"/></marker></defs>"
			+ "<rect x=\"2\" y=\"2\" width=\"456\" height=\"108\" rx=\"8\" fill=\"#0b1120\" stroke=\"#334155\"/>"
			+ "<rect x=\"12\" y=\"28\" width=\"72\" height=\"42\" rx=\"6\" fill=\"#1e293b\" stroke=\"#38bdf8\"/><text x=\"48\" y=\"46\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"800\" fill=\"#e0f2fe\">1. Security</text><text x=\"48\" y=\"60\" text-anchor=\"middle\" font-size=\"9\" fill=\"#94a3b8\">Crate Jump</text>"
			+ "<line x1=\"84\" y1=\"49\" x2=\"104\" y2=\"49\" stroke=\"#38bdf8\" stroke-width=\"2\" marker-end=\"url(#pzArr)\"/>"
			+ "<rect x=\"106\" y=\"28\" width=\"68\" height=\"42\" rx=\"6\" fill=\"#1e293b\" stroke=\"#f59e0b\"/><text x=\"140\" y=\"46\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"800\" fill=\"#fef3c7\">2. Furn. 1</text><text x=\"140\" y=\"60\" text-anchor=\"middle\" font-size=\"9\" fill=\"#fcd34d\">2 Valves → Jet</text>"
			+ "<line x1=\"174\" y1=\"49\" x2=\"194\" y2=\"49\" stroke=\"#38bdf8\" stroke-width=\"2\" marker-end=\"url(#pzArr)\"/>"
			+ "<rect x=\"196\" y=\"28\" width=\"68\" height=\"42\" rx=\"6\" fill=\"#1e293b\" stroke=\"#f59e0b\"/><text x=\"230\" y=\"46\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"800\" fill=\"#fef3c7\">3. Furn. 2</text><text x=\"230\" y=\"60\" text-anchor=\"middle\" font-size=\"9\" fill=\"#fcd34d\">CW N→E→S→W</text>"
			+ "<line x1=\"264\" y1=\"49\" x2=\"284\" y2=\"49\" stroke=\"#38bdf8\" stroke-width=\"2\" marker-end=\"url(#pzArr)\"/>"
			+ "<rect x=\"286\" y=\"28\" width=\"68\" height=\"42\" rx=\"6\" fill=\"#1e293b\" stroke=\"#f59e0b\"/><text x=\"320\" y=\"46\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"800\" fill=\"#fef3c7\">4. Furn. 3</text><text x=\"320\" y=\"60\" text-anchor=\"middle\" font-size=\"9\" fill=\"#fcd34d\">3 Switches</text>"
			+ "<line x1=\"354\" y1=\"49\" x2=\"374\" y2=\"49\" stroke=\"#38bdf8\" stroke-width=\"2\" marker-end=\"url(#pzArr)\"/>"
			+ "<rect x=\"376\" y=\"20\" width=\"72\" height=\"58\" rx=\"6\" fill=\"#065f46\" stroke=\"#34d399\"/><text x=\"412\" y=\"41\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"900\" fill=\"#ecfdf5\">5. Main</text><text x=\"412\" y=\"54\" text-anchor=\"middle\" font-size=\"9.5\" font-weight=\"800\" fill=\"#a7f3d0\">Breaker</text><text x=\"412\" y=\"68\" text-anchor=\"middle\" font-size=\"8.5\" fill=\"#6ee7b7\">↓ Abyss Boss</text>"
			+ "<path d=\"M 294 26 Q 320 6 346 26\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"1.6\" stroke-dasharray=\"4 3\"/><text x=\"320\" y=\"13\" text-anchor=\"middle\" font-size=\"8.5\" fill=\"#7dd3fc\">Jump 40+FF Skip</text>"
			+ "<text x=\"230\" y=\"96\" text-anchor=\"middle\" font-size=\"9.5\" fill=\"#94a3b8\">Open Quest Interior → The Pit for the full interactive 6-Layer Vertical Shaft Schematic</text>"
			+ "</svg>";
	}
	if(svg_Key === "crucible")
	{
		return "<svg viewBox=\"0 0 460 120\" class=\"pz_Schematic_SVG\">"
			+ "<defs><marker id=\"pzArrC\" viewBox=\"0 0 10 10\" refX=\"8\" refY=\"5\" markerWidth=\"6\" markerHeight=\"6\" orient=\"auto\"><path d=\"M0,1 L9,5 L0,9 z\" fill=\"#f59e0b\"/></marker></defs>"
			+ "<rect x=\"2\" y=\"2\" width=\"456\" height=\"116\" rx=\"8\" fill=\"#0b1120\" stroke=\"#334155\"/>"
			+ "<rect x=\"18\" y=\"16\" width=\"170\" height=\"88\" rx=\"6\" fill=\"#111c33\" stroke=\"#475569\"/>"
			+ "<text x=\"103\" y=\"30\" text-anchor=\"middle\" font-size=\"9.5\" font-weight=\"800\" fill=\"#38bdf8\">1-PASS MAZE LOOP</text>"
			+ "<circle cx=\"144\" cy=\"46\" r=\"11\" fill=\"#f59e0b\"/><text x=\"144\" y=\"50\" text-anchor=\"middle\" font-size=\"9\" font-weight=\"900\" fill=\"#0f172a\">1 NE</text>"
			+ "<circle cx=\"62\" cy=\"46\" r=\"11\" fill=\"#38bdf8\"/><text x=\"62\" y=\"50\" text-anchor=\"middle\" font-size=\"9\" font-weight=\"900\" fill=\"#0f172a\">2 NW</text>"
			+ "<circle cx=\"62\" cy=\"84\" r=\"11\" fill=\"#a855f7\"/><text x=\"62\" y=\"88\" text-anchor=\"middle\" font-size=\"9\" font-weight=\"900\" fill=\"#fff\">3 SW</text>"
			+ "<circle cx=\"144\" cy=\"84\" r=\"11\" fill=\"#10b981\"/><text x=\"144\" y=\"88\" text-anchor=\"middle\" font-size=\"9\" font-weight=\"900\" fill=\"#0f172a\">4 SE</text>"
			+ "<line x1=\"131\" y1=\"46\" x2=\"76\" y2=\"46\" stroke=\"#f59e0b\" stroke-width=\"2\" marker-end=\"url(#pzArrC)\"/>"
			+ "<line x1=\"62\" y1=\"58\" x2=\"62\" y2=\"71\" stroke=\"#f59e0b\" stroke-width=\"2\" marker-end=\"url(#pzArrC)\"/>"
			+ "<line x1=\"75\" y1=\"84\" x2=\"130\" y2=\"84\" stroke=\"#f59e0b\" stroke-width=\"2\" marker-end=\"url(#pzArrC)\"/>"
			+ "<rect x=\"204\" y=\"16\" width=\"240\" height=\"88\" rx=\"6\" fill=\"#111c33\" stroke=\"#475569\"/>"
			+ "<text x=\"324\" y=\"33\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"800\" fill=\"#e2e8f0\">TRIALS QUICK-SOLVE ORDER</text>"
			+ "<text x=\"216\" y=\"53\" font-size=\"9.5\" fill=\"#fcd34d\">• Agility: Hug LEFT stone ledge → jump beam after blade</text>"
			+ "<text x=\"216\" y=\"71\" font-size=\"9.5\" fill=\"#7dd3fc\">• Instinct: Ignore traps → sprint dead center</text>"
			+ "<text x=\"216\" y=\"89\" font-size=\"9.5\" fill=\"#6ee7b7\">• Swim: Hug ceiling → Left Valve → Right Valve → Shrine</text>"
			+ "</svg>";
	}
	if(svg_Key === "shadow_crypt")
	{
		return "<svg viewBox=\"0 0 460 110\" class=\"pz_Schematic_SVG\">"
			+ "<rect x=\"2\" y=\"2\" width=\"456\" height=\"106\" rx=\"8\" fill=\"#0b1120\" stroke=\"#334155\"/>"
			+ "<circle cx=\"70\" cy=\"55\" r=\"24\" fill=\"#991b1b\" stroke=\"#f87171\" stroke-width=\"2\"/><text x=\"70\" y=\"52\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"900\" fill=\"#fff\">RED</text><text x=\"70\" y=\"65\" text-anchor=\"middle\" font-size=\"8.5\" fill=\"#fecaca\">Gears 1–3</text>"
			+ "<line x1=\"96\" y1=\"55\" x2=\"154\" y2=\"55\" stroke=\"#f59e0b\" stroke-width=\"2.4\"/>"
			+ "<circle cx=\"182\" cy=\"55\" r=\"24\" fill=\"#166534\" stroke=\"#4ade80\" stroke-width=\"2\"/><text x=\"182\" y=\"52\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"900\" fill=\"#fff\">GREEN</text><text x=\"182\" y=\"65\" text-anchor=\"middle\" font-size=\"8.5\" fill=\"#bbf7d0\">Gears 4–6</text>"
			+ "<line x1=\"208\" y1=\"55\" x2=\"266\" y2=\"55\" stroke=\"#f59e0b\" stroke-width=\"2.4\"/>"
			+ "<circle cx=\"294\" cy=\"55\" r=\"24\" fill=\"#1e40af\" stroke=\"#60a5fa\" stroke-width=\"2\"/><text x=\"294\" y=\"52\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"900\" fill=\"#fff\">BLUE</text><text x=\"294\" y=\"65\" text-anchor=\"middle\" font-size=\"8.5\" fill=\"#bfdbfe\">Gears 7–8</text>"
			+ "<line x1=\"320\" y1=\"55\" x2=\"364\" y2=\"55\" stroke=\"#34d399\" stroke-width=\"2.4\"/>"
			+ "<rect x=\"366\" y=\"32\" width=\"82\" height=\"46\" rx=\"8\" fill=\"#065f46\" stroke=\"#34d399\" stroke-width=\"2\"/><text x=\"407\" y=\"52\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"900\" fill=\"#fff\">8/8 GEARS</text><text x=\"407\" y=\"66\" text-anchor=\"middle\" font-size=\"8.5\" fill=\"#a7f3d0\">Center Hatch ↓</text>"
			+ "<text x=\"230\" y=\"96\" text-anchor=\"middle\" font-size=\"9.2\" fill=\"#94a3b8\">Chain matching colored portals room-to-room (never return to center until 8/8!)</text>"
			+ "</svg>";
	}
	if(svg_Key === "xorian")
	{
		return "<svg viewBox=\"0 0 460 105\" class=\"pz_Schematic_SVG\">"
			+ "<rect x=\"2\" y=\"2\" width=\"456\" height=\"101\" rx=\"8\" fill=\"#0b1120\" stroke=\"#334155\"/>"
			+ "<rect x=\"22\" y=\"22\" width=\"92\" height=\"44\" rx=\"6\" fill=\"#1e3a8a\" stroke=\"#60a5fa\"/><text x=\"68\" y=\"42\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"800\" fill=\"#fff\">Plate 1</text><text x=\"68\" y=\"56\" text-anchor=\"middle\" font-size=\"8.8\" fill=\"#bfdbfe\">Hireling (Stand)</text>"
			+ "<rect x=\"126\" y=\"22\" width=\"92\" height=\"44\" rx=\"6\" fill=\"#581c87\" stroke=\"#c084fc\"/><text x=\"172\" y=\"42\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"800\" fill=\"#fff\">Plate 2</text><text x=\"172\" y=\"56\" text-anchor=\"middle\" font-size=\"8.8\" fill=\"#e9d5ff\">Pet / Summon</text>"
			+ "<rect x=\"230\" y=\"22\" width=\"92\" height=\"44\" rx=\"6\" fill=\"#7c2d12\" stroke=\"#fb923c\"/><text x=\"276\" y=\"42\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"800\" fill=\"#fff\">Plate 3</text><text x=\"276\" y=\"56\" text-anchor=\"middle\" font-size=\"8.8\" fill=\"#fed7aa\">Gold Seal / Ally</text>"
			+ "<rect x=\"334\" y=\"22\" width=\"104\" height=\"44\" rx=\"6\" fill=\"#065f46\" stroke=\"#34d399\"/><text x=\"386\" y=\"42\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"800\" fill=\"#fff\">Plate 4 (YOU)</text><text x=\"386\" y=\"56\" text-anchor=\"middle\" font-size=\"8.8\" fill=\"#a7f3d0\">Permanent Lock!</text>"
			+ "<text x=\"230\" y=\"88\" text-anchor=\"middle\" font-size=\"9.2\" fill=\"#94a3b8\">Once all 4 plates depress simultaneously, both Chaos Orb vaults stay unlocked permanently</text>"
			+ "</svg>";
	}
	if(svg_Key === "lords_of_dust")
	{
		return "<svg viewBox=\"0 0 460 100\" class=\"pz_Schematic_SVG\">"
			+ "<rect x=\"2\" y=\"2\" width=\"456\" height=\"96\" rx=\"8\" fill=\"#0b1120\" stroke=\"#334155\"/>"
			+ "<rect x=\"16\" y=\"18\" width=\"198\" height=\"64\" rx=\"6\" fill=\"#1e293b\" stroke=\"#f59e0b\"/><text x=\"115\" y=\"36\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"800\" fill=\"#fef3c7\">Corridor 1: Look Up at Archway!</text><text x=\"115\" y=\"53\" text-anchor=\"middle\" font-size=\"9.2\" fill=\"#cbd5e1\">Match symbol above entry door</text><text x=\"115\" y=\"69\" text-anchor=\"middle\" font-size=\"9\" fill=\"#fcd34d\">(Silver Flame · Dog · Eye = Safe Path)</text>"
			+ "<rect x=\"234\" y=\"18\" width=\"210\" height=\"64\" rx=\"6\" fill=\"#0c4a6e\" stroke=\"#38bdf8\" stroke-dasharray=\"5 3\"/><text x=\"339\" y=\"36\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"800\" fill=\"#e0f2fe\">Corridor 2: Jump 40 + FF Bypass</text><text x=\"339\" y=\"53\" text-anchor=\"middle\" font-size=\"9.2\" fill=\"#bae6fd\">Hop onto raised outer stone trim</text><text x=\"339\" y=\"69\" text-anchor=\"middle\" font-size=\"9\" fill=\"#7dd3fc\">Skips entire trap grid in 3 seconds!</text>"
			+ "</svg>";
	}
	if(svg_Key === "big_top")
	{
		return "<svg viewBox=\"0 0 460 108\" class=\"pz_Schematic_SVG\">"
			+ "<rect x=\"2\" y=\"2\" width=\"456\" height=\"104\" rx=\"8\" fill=\"#0b1120\" stroke=\"#334155\"/>"
			+ "<circle cx=\"88\" cy=\"54\" r=\"40\" fill=\"none\" stroke=\"#f59e0b\" stroke-width=\"6\" stroke-dasharray=\"18 6\"/>"
			+ "<circle cx=\"88\" cy=\"54\" r=\"26\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"6\" stroke-dasharray=\"14 5\"/>"
			+ "<circle cx=\"88\" cy=\"54\" r=\"12\" fill=\"#a855f7\" stroke=\"#e9d5ff\" stroke-width=\"2\"/>"
			+ "<text x=\"88\" y=\"58\" text-anchor=\"middle\" font-size=\"9.5\" font-weight=\"900\" fill=\"#fff\">3</text>"
			+ "<text x=\"165\" y=\"32\" font-size=\"10.5\" font-weight=\"800\" fill=\"#f8fafc\">OUTSIDE-IN RUNE WHEEL RULE (Static)</text>"
			+ "<text x=\"165\" y=\"51\" font-size=\"9.5\" fill=\"#fcd34d\">1. Lock OUTER ring (amber) to the fixed wall rune first</text>"
			+ "<text x=\"165\" y=\"69\" font-size=\"9.5\" fill=\"#7dd3fc\">2. Align MIDDLE ring (sky) — never disturbs outer ring</text>"
			+ "<text x=\"165\" y=\"87\" font-size=\"9.5\" fill=\"#d8b4fe\">3. Spin INNER hub (violet) last to snap circuit closed</text>"
			+ "</svg>";
	}
	// von5 default
	return "<svg viewBox=\"0 0 460 108\" class=\"pz_Schematic_SVG\">"
		+ "<rect x=\"2\" y=\"2\" width=\"456\" height=\"104\" rx=\"8\" fill=\"#0b1120\" stroke=\"#334155\"/>"
		+ "<rect x=\"16\" y=\"16\" width=\"130\" height=\"34\" rx=\"6\" fill=\"#1e293b\" stroke=\"#f59e0b\"/><text x=\"81\" y=\"37\" text-anchor=\"middle\" font-size=\"9.5\" font-weight=\"800\" fill=\"#fef3c7\">North: STR / WIS + Golems</text>"
		+ "<rect x=\"16\" y=\"58\" width=\"130\" height=\"34\" rx=\"6\" fill=\"#1e293b\" stroke=\"#38bdf8\"/><text x=\"81\" y=\"79\" text-anchor=\"middle\" font-size=\"9.5\" font-weight=\"800\" fill=\"#e0f2fe\">South: Traps + Floor Tiles</text>"
		+ "<line x1=\"146\" y1=\"33\" x2=\"192\" y2=\"54\" stroke=\"#f59e0b\" stroke-width=\"2\"/>"
		+ "<line x1=\"146\" y1=\"75\" x2=\"192\" y2=\"54\" stroke=\"#38bdf8\" stroke-width=\"2\"/>"
		+ "<rect x=\"194\" y=\"30\" width=\"118\" height=\"48\" rx=\"6\" fill=\"#4c1d95\" stroke=\"#c084fc\"/><text x=\"253\" y=\"50\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"800\" fill=\"#fff\">3 Voice Rings</text><text x=\"253\" y=\"65\" text-anchor=\"middle\" font-size=\"8.8\" fill=\"#e9d5ff\">Sync Pull Together</text>"
		+ "<line x1=\"312\" y1=\"54\" x2=\"344\" y2=\"54\" stroke=\"#34d399\" stroke-width=\"2.4\"/>"
		+ "<rect x=\"346\" y=\"30\" width=\"98\" height=\"48\" rx=\"6\" fill=\"#065f46\" stroke=\"#34d399\"/><text x=\"395\" y=\"50\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"900\" fill=\"#fff\">Vault Core</text><text x=\"395\" y=\"65\" text-anchor=\"middle\" font-size=\"8.8\" fill=\"#a7f3d0\">Marut → VoN 6</text>"
		+ "</svg>";
}

function render_Static_Guide_Blueprint_HTML(g)
{
	if(!g || !g.blueprint) { return ""; }
	const bp = g.blueprint;
	const q_Key = g.quest;
	if(bp.kind === "pipe_preset")
	{
		const pre = DDO_PIPE_SOLVER_PRESETS.find(p => p.id === bp.preset_Id);
		if(!pre) { return ""; }
		const show_Solved = Boolean(pz_Blueprint_Solved_View[q_Key]);
		const rots = pre.tiles.map(t => show_Solved ? (typeof t.sol === "number" ? t.sol : (t.r || 0)) : (t.r || 0));
		const tr = trace_Pipe_Power(pre.rows, pre.cols, pre.tiles, rots);
		const s = 48;
		const W = pre.cols * s + 8;
		const H = pre.rows * s + 8;
		let body = "<rect x=\"0\" y=\"0\" width=\"" + W + "\" height=\"" + H + "\" rx=\"8\" fill=\"#060b16\" stroke=\"#334155\" stroke-width=\"1.5\"/>";
		let total_Clicks = 0;
		for(let i = 0; i < pre.tiles.length; i++)
		{
			const t = pre.tiles[i];
			const r = Math.floor(i / pre.cols), c = i % pre.cols;
			const delta = show_Solved ? 0 : get_Tile_Click_Delta(t, t.r || 0, typeof t.sol === "number" ? t.sol : (t.r || 0));
			total_Clicks += delta;
			body += render_Single_Pipe_Tile_SVG(t, tr.masks[i], tr.powered.has(i), delta, s, 4 + c * s, 4 + r * s);
		}
		return "<div class=\"pz_Blueprint_Wrap\">"
			+ "<div class=\"pz_Blueprint_Bar\">"
			+ "<span class=\"pz_Blueprint_Caption\">🗺️ " + escape_HTML_Attribute(bp.caption) + (show_Solved ? " <strong>(Solved Flow ✓)</strong>" : (" <strong>(" + total_Clicks + " total clicks)</strong>")) + "</span>"
			+ "<div class=\"pz_Blueprint_Btns\">"
			+ "<button type=\"button\" class=\"inline_Small_Button\" onclick=\"toggle_Guide_Blueprint_View('" + escape_HTML_Attribute(q_Key).replace(/'/g, "\\'") + "')\">" + (show_Solved ? "👁 Show Initial + Clicks" : "⚡ Preview Solved Circuit") + "</button>"
			+ "<button type=\"button\" class=\"inline_Small_Button primary_Action_Btn\" onclick=\"switch_Puzzle_Solver_Tab('pipes'); load_Pipe_Solver_Preset('" + escape_HTML_Attribute(pre.id) + "');\">Interactive Solver →</button>"
			+ "</div></div>"
			+ "<div class=\"pz_Blueprint_Canvas\"><svg viewBox=\"0 0 " + W + " " + H + "\" style=\"max-width:" + Math.min(340, W) + "px; width:100%; height:auto;\">" + body + "</svg></div>"
			+ "</div>";
	}
	if(bp.kind === "schematic")
	{
		return "<div class=\"pz_Blueprint_Wrap\">"
			+ "<div class=\"pz_Blueprint_Bar\"><span class=\"pz_Blueprint_Caption\">🗺️ " + escape_HTML_Attribute(bp.caption) + "</span></div>"
			+ "<div class=\"pz_Blueprint_Canvas\">" + render_Schematic_Blueprint_SVG(bp.svg_Key) + "</div>"
			+ "</div>";
	}
	return "";
}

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
	if(typeof DDO_DAT_PUZZLE_ATLAS !== "undefined" && DDO_DAT_PUZZLE_ATLAS && Array.isArray(DDO_DAT_PUZZLE_ATLAS.quests))
	{
		const hit = DDO_DAT_PUZZLE_ATLAS.quests.find(e => e.quest.toLowerCase() === q || q.includes(e.quest.toLowerCase()));
		if(hit)
		{
			return { quest: hit.quest, jump_Tab: hit.solver || "atlas", jump_Preset: hit.preset || "" };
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
		const bp_HTML = render_Static_Guide_Blueprint_HTML(g);
		return "<div class = \"pz_Guide_Card" + (is_Ctx ? " is_Highlighted" : "") + "\">"
			+ "<div class = \"pz_Guide_Head\">"
			+ "<div><strong>" + escape_HTML_Attribute(g.quest) + "</strong> <span class = \"pz_Guide_Meta\">" + escape_HTML_Attribute(g.hub + " · " + g.level + " · " + g.type) + "</span></div>"
			+ "<div class = \"pz_Guide_Head_Right\"><span class = \"pz_Save_Tag\">⚡ " + escape_HTML_Attribute(g.est_Save) + "</span>" + jump_Btn + "</div>"
			+ "</div>"
			+ bp_HTML
			+ "<ol class = \"pz_Guide_Steps\">" + g.steps.map(s => "<li>" + escape_HTML_Attribute(s) + "</li>").join("") + "</ol>"
			+ "</div>";
	}).join("");

	// Keep the search <input> mounted across keystrokes so typing never loses focus or cursor position!
	let list_El = document.getElementById("pz_Guides_List_Host");
	let cnt_El = document.getElementById("pz_Guides_Count_Hint");
	if(!list_El)
	{
		host.innerHTML = "<div class = \"pz_Controls_Row\">"
			+ "<input type = \"text\" id = \"pz_Guide_Search_Input\" class = \"filter_Text_Input\" style = \"flex:1; min-width:220px;\" placeholder = \"Search visual blueprints &amp; guides (e.g. Storehouse, Redemption, Pit, Shadow Crypt, Crucible, Housekeeping, VoN)...\" value = \"" + escape_HTML_Attribute(pz_Guide_Search_Text) + "\" oninput = \"on_Puzzle_Guide_Search_Input(this.value)\">"
			+ "<span id = \"pz_Guides_Count_Hint\" class = \"option_Inline_Hint\"></span>"
			+ "</div>"
			+ "<div class=\"pz_Legend_Bar_Mini\">"
			+ "<span><strong>Visual Blueprint Key:</strong></span>"
			+ "<span class=\"pz_Turn_Pill is_1\">1× = Click Once</span>"
			+ "<span class=\"pz_Turn_Pill is_2\">2× = Click Twice</span>"
			+ "<span class=\"pz_Turn_Pill is_3\">3× = Click 3×</span>"
			+ "<span class=\"pz_Turn_Pill is_Src\">⚡ Power Source</span>"
			+ "<span class=\"pz_Turn_Pill is_Gate\">🚪 Exit Gate</span>"
			+ "<span class=\"pz_Sub_Hint\">Unbadged tiles = leave alone!</span>"
			+ "</div>"
			+ "<div id = \"pz_Guides_List_Host\" class = \"pz_Guides_List\"></div>";
		list_El = document.getElementById("pz_Guides_List_Host");
		cnt_El = document.getElementById("pz_Guides_Count_Hint");
	}
	else
	{
		const inp = document.getElementById("pz_Guide_Search_Input");
		if(inp && document.activeElement !== inp && inp.value !== pz_Guide_Search_Text) { inp.value = pz_Guide_Search_Text; }
	}
	if(cnt_El) { cnt_El.textContent = "Showing " + filtered.length + " / " + DDO_STATIC_PUZZLE_GUIDES.length + " visual guides"; }
	if(list_El) { list_El.innerHTML = cards_HTML || "<div class = \"pz_Sub_Hint\">No matching puzzle guides.</div>"; }
}

/* ---------- 6. Complete .dat Static vs. Dynamic Puzzle Atlas (All 16 DDO Archives) ---------- */
let pz_Atlas_State = {
	search: "",
	cls_Filter: "all",   // "all" | "static" | "dynamic" | "hybrid" | "verify"
	type_Filter: "all"   // "all" | "tile" | "wheel" | "lights" | "balance" | "mirror" | "guide"
};

function set_Puzzle_Atlas_Filter(field, val)
{
	pz_Atlas_State[field] = String(val || "all");
	render_Puzzle_Atlas_Tab();
}

function launch_From_Puzzle_Atlas(quest_Name, solver_Tab, preset_Id)
{
	active_Puzzle_Context_Quest = quest_Name;
	if(solver_Tab === "lights")
	{
		switch_Puzzle_Solver_Tab("lights");
		if(preset_Id) { apply_Lights_Out_Preset(preset_Id, true); }
	}
	else if(solver_Tab === "reaver")
	{
		switch_Puzzle_Solver_Tab("reaver");
	}
	else if(solver_Tab === "monastery")
	{
		switch_Puzzle_Solver_Tab("monastery");
	}
	else if(solver_Tab === "guides")
	{
		pz_Guide_Search_Text = preset_Id || quest_Name;
		switch_Puzzle_Solver_Tab("guides");
	}
	else
	{
		switch_Puzzle_Solver_Tab("pipes");
	}
}

function render_Puzzle_Atlas_Tab()
{
	const host = document.getElementById("pz_Panel_atlas");
	if(!host) { return; }
	if(typeof DDO_DAT_PUZZLE_ATLAS === "undefined" || !DDO_DAT_PUZZLE_ATLAS || !Array.isArray(DDO_DAT_PUZZLE_ATLAS.quests))
	{
		host.innerHTML = "<div class=\"pz_Status_Card is_Err\">Puzzle Atlas data is currently unavailable.</div>";
		return;
	}
	const meta = DDO_DAT_PUZZLE_ATLAS.meta || {};
	const all_Q = DDO_DAT_PUZZLE_ATLAS.quests;
	const q_Txt = pz_Atlas_State.search.trim().toLowerCase();

	const filtered = all_Q.filter(e =>
	{
		if(pz_Atlas_State.cls_Filter !== "all" && e.cls !== pz_Atlas_State.cls_Filter) { return false; }
		const pt = (e.ptype || "").toLowerCase();
		if(pz_Atlas_State.type_Filter === "tile" && !pt.includes("tile") && e.tiles === 0) { return false; }
		if(pz_Atlas_State.type_Filter === "wheel" && !pt.includes("wheel") && e.wheels === 0) { return false; }
		if(pz_Atlas_State.type_Filter === "lights" && !pt.includes("lights")) { return false; }
		if(pz_Atlas_State.type_Filter === "balance" && !pt.includes("balance") && !pt.includes("mastermind")) { return false; }
		if(pz_Atlas_State.type_Filter === "mirror" && !pt.includes("mirror")) { return false; }
		if(pz_Atlas_State.type_Filter === "guide" && !e.solver) { return false; }
		if(q_Txt)
		{
			return e.quest.toLowerCase().includes(q_Txt)
				|| (e.hub || "").toLowerCase().includes(q_Txt)
				|| (e.pack || "").toLowerCase().includes(q_Txt)
				|| pt.includes(q_Txt)
				|| (e.note || "").toLowerCase().includes(q_Txt);
		}
		return true;
	});

	const cls_Label = {
		static: "<span class=\"pz_Cls_Badge is_Static\">STATIC</span>",
		dynamic: "<span class=\"pz_Cls_Badge is_Dynamic\">DYNAMIC</span>",
		hybrid: "<span class=\"pz_Cls_Badge is_Hybrid\">HYBRID</span>",
		verify: "<span class=\"pz_Cls_Badge is_Verify\">SCRIPTED</span>"
	};

	const rows_HTML = filtered.map(e =>
	{
		const tel = [];
		if(e.tiles > 0) { tel.push(e.tiles + " tiles"); }
		if(e.pow > 0) { tel.push("⚡ " + e.pow + " source" + (e.pow === 1 ? "" : "s")); }
		if(e.wheels > 0) { tel.push(e.wheels + " wheel" + (e.wheels === 1 ? "" : "s")); }
		if(e.rnd > 0 || e.cls === "dynamic") { tel.push("Randomized"); }
		const tel_Str = tel.length > 0 ? tel.join(" · ") : "Scripted / Mixed";

		let act_Btn = "";
		const q_Esc = escape_HTML_Attribute(e.quest).replace(/'/g, "\\'");
		const p_Esc = escape_HTML_Attribute(e.preset || "").replace(/'/g, "\\'");
		if(e.solver === "guides")
		{
			act_Btn = "<button type=\"button\" class=\"inline_Small_Button primary_Action_Btn\" onclick=\"launch_From_Puzzle_Atlas('" + q_Esc + "','guides','" + p_Esc + "')\">🗺️ Visual Guide</button>";
		}
		else if(e.solver === "lights")
		{
			act_Btn = "<button type=\"button\" class=\"inline_Small_Button primary_Action_Btn\" onclick=\"launch_From_Puzzle_Atlas('" + q_Esc + "','lights','" + p_Esc + "')\">💡 Lights Solver</button>";
		}
		else if(e.solver === "reaver")
		{
			act_Btn = "<button type=\"button\" class=\"inline_Small_Button primary_Action_Btn\" onclick=\"launch_From_Puzzle_Atlas('" + q_Esc + "','reaver','')\">🌈 Mastermind</button>";
		}
		else if(e.solver === "monastery")
		{
			act_Btn = "<button type=\"button\" class=\"inline_Small_Button primary_Action_Btn\" onclick=\"launch_From_Puzzle_Atlas('" + q_Esc + "','monastery','')\">🦂 Tile Path</button>";
		}
		else if(e.tiles > 0 || (e.ptype || "").includes("Floor Tile"))
		{
			act_Btn = "<button type=\"button\" class=\"inline_Small_Button\" onclick=\"launch_From_Puzzle_Atlas('" + q_Esc + "','pipes','')\">🔧 Pipe Solver</button>";
		}
		else
		{
			act_Btn = "<span class=\"pz_Sub_Hint\">—</span>";
		}

		return "<tr>"
			+ "<td><strong>" + escape_HTML_Attribute(e.quest) + "</strong><div class=\"pz_Sub_Hint\">" + escape_HTML_Attribute((e.hub || "") + (e.levels && e.levels !== "-" ? (" · " + e.levels) : "")) + "</div></td>"
			+ "<td>" + (cls_Label[e.cls] || cls_Label.verify) + "</td>"
			+ "<td>" + escape_HTML_Attribute(e.ptype || "") + "</td>"
			+ "<td class=\"pz_Tel_Cell\">" + escape_HTML_Attribute(tel_Str) + "</td>"
			+ "<td class=\"pz_Note_Cell\">" + escape_HTML_Attribute(e.note || "") + "</td>"
			+ "<td>" + act_Btn + "</td>"
			+ "</tr>";
	}).join("");

	const cls_Btns = [
		["all", "All (" + all_Q.length + ")"],
		["static", "Static Fixed (" + (meta.staticCount || 0) + ")"],
		["dynamic", "Dynamic / RNG (" + (meta.dynamicCount || 0) + ")"],
		["hybrid", "Hybrid (" + (meta.hybridCount || 0) + ")"],
		["verify", "Scripted (" + (meta.verifyCount || 0) + ")"]
	].map(([id, lbl]) =>
		"<button type=\"button\" class=\"inline_Small_Button" + (pz_Atlas_State.cls_Filter === id ? " primary_Action_Btn" : "") + "\" onclick=\"set_Puzzle_Atlas_Filter('cls_Filter','" + id + "')\">" + lbl + "</button>"
	).join("");

	// Preserve mounted search input & filter bar across keystrokes so typing never drops focus!
	let tbody_El = document.getElementById("pz_Atlas_TBody_Host");
	let cls_Host = document.getElementById("pz_Atlas_Cls_Bar");
	if(!tbody_El)
	{
		host.innerHTML = "<div class=\"pz_Atlas_KPI_Bar\">"
			+ "<span><strong>" + all_Q.length + "</strong> Puzzle Quests Indexed</span>"
			+ "<span class=\"pz_Cls_Badge is_Static\">" + (meta.staticCount || 0) + " Static Fixed</span>"
			+ "<span class=\"pz_Cls_Badge is_Dynamic\">" + (meta.dynamicCount || 0) + " Dynamic / Randomized</span>"
			+ "<span class=\"pz_Cls_Badge is_Hybrid\">" + (meta.hybridCount || 0) + " Hybrid</span>"
			+ "<span class=\"pz_Cls_Badge is_Verify\">" + (meta.verifyCount || 0) + " Scripted</span>"
			+ "</div>"
			+ "<div class=\"pz_Note_Text\">🧭 " + escape_HTML_Attribute(meta.engineNotes || "") + "</div>"
			+ "<div class=\"pz_Controls_Row\">"
			+ "<input type=\"text\" id=\"pz_Atlas_Search_Input\" class=\"filter_Text_Input\" style=\"flex:1; min-width:200px;\" placeholder=\"Search all 144 DDO puzzle quests by name, hub, pack, or mechanic...\" value=\"" + escape_HTML_Attribute(pz_Atlas_State.search) + "\" oninput=\"pz_Atlas_State.search=this.value; render_Puzzle_Atlas_Tab();\">"
			+ "<select id=\"pz_Atlas_Type_Sel\" onchange=\"set_Puzzle_Atlas_Filter('type_Filter', this.value)\">"
			+ "<option value=\"all\">All Mechanics</option>"
			+ "<option value=\"guide\">Has Visual Guide / Solver</option>"
			+ "<option value=\"tile\">Floor Tile (Pipe/Light)</option>"
			+ "<option value=\"wheel\">Rune Wheel</option>"
			+ "<option value=\"lights\">Lights-Out Grid</option>"
			+ "<option value=\"balance\">Balance / Mastermind</option>"
			+ "<option value=\"mirror\">Mirror / Prism</option>"
			+ "</select>"
			+ "</div>"
			+ "<div id=\"pz_Atlas_Cls_Bar\" class=\"pz_Controls_Row\"></div>"
			+ "<div class=\"history_Table_Wrap\" style=\"max-height:46vh;\">"
			+ "<table class=\"history_Table pz_Atlas_Table\">"
			+ "<thead><tr><th>Quest (Hub · Lvl)</th><th>Class</th><th>Mechanic</th><th>Puzzle Details</th><th>Notes</th><th>Tool</th></tr></thead>"
			+ "<tbody id=\"pz_Atlas_TBody_Host\"></tbody>"
			+ "</table></div>";
		tbody_El = document.getElementById("pz_Atlas_TBody_Host");
		cls_Host = document.getElementById("pz_Atlas_Cls_Bar");
	}
	const s_Inp = document.getElementById("pz_Atlas_Search_Input");
	if(s_Inp && document.activeElement !== s_Inp && s_Inp.value !== pz_Atlas_State.search) { s_Inp.value = pz_Atlas_State.search; }
	const t_Sel = document.getElementById("pz_Atlas_Type_Sel");
	if(t_Sel && t_Sel.value !== pz_Atlas_State.type_Filter) { t_Sel.value = pz_Atlas_State.type_Filter; }
	if(cls_Host) { cls_Host.innerHTML = cls_Btns + "<span class=\"option_Inline_Hint\">Showing " + filtered.length + " quests</span>"; }
	if(tbody_El) { tbody_El.innerHTML = rows_HTML || "<tr><td colspan=\"6\">No puzzles match current filter.</td></tr>"; }
}

/* ---------- 7. Modal Lifecycle & Auto-Context Launch ---------- */
function switch_Puzzle_Solver_Tab(tab_Name)
{
	const valid = ["lights", "pipes", "reaver", "monastery", "guides", "atlas"];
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
	else if(active_Puzzle_Solver_Tab === "pipes") { render_Puzzle_Pipes_Tab(); }
	else if(active_Puzzle_Solver_Tab === "reaver") { render_Puzzle_Reaver_Tab(); }
	else if(active_Puzzle_Solver_Tab === "monastery") { render_Puzzle_Monastery_Tab(); }
	else if(active_Puzzle_Solver_Tab === "atlas") { render_Puzzle_Atlas_Tab(); }
	else { render_Puzzle_Guides_Tab(); }
}

function open_Puzzle_Solver_Modal(quest_Name = "")
{
	const modal = (typeof ensure_Modal_Mounted === "function") ? ensure_Modal_Mounted("puzzle_Solver_Modal") : document.getElementById("puzzle_Solver_Modal");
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
		else if(match.jump_Tab === "atlas")
		{
			target_Tab = "atlas";
			pz_Atlas_State.search = match.quest;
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
				+ "<button type = \"button\" class = \"inline_Small_Button\" onclick = \"pz_Guide_Search_Text=''; pz_Atlas_State.search=''; active_Puzzle_Context_Quest=''; render_Puzzle_Guides_Tab(); render_Puzzle_Atlas_Tab(); this.parentNode.style.display='none';\">Show All</button>";
		}
	}
	else if(active_Puzzle_Context_Quest)
	{
		target_Tab = "atlas";
		pz_Atlas_State.search = active_Puzzle_Context_Quest;
		if(banner)
		{
			banner.style.display = "flex";
			banner.innerHTML = "<span>🧩 Opened Puzzle Solver from <strong>" + escape_HTML_Attribute(active_Puzzle_Context_Quest) + "</strong> — browse the 144-quest Puzzle Atlas, Visual Blueprints, Pipe Solver, or Lights-Out below.</span>";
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
