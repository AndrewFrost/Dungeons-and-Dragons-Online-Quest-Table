import { build } from "esbuild";
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const entries = [
  {
    inFile: resolve(rootDir, "src/solvers/crucibleMaze.ts"),
    outFile: resolve(rootDir, "JavaScript/crucible_Maze_Solver.js"),
    globalName: "__ddoCrucibleMazeModule",
    banner: "/* Auto-generated from src/solvers/crucibleMaze.ts via `npm run build:engines`. Do not edit directly. */"
  }
];

for (const entry of entries) {
  const result = await build({
    entryPoints: [entry.inFile],
    bundle: true,
    format: "iife",
    globalName: entry.globalName,
    target: "es2020",
    platform: "browser",
    minify: false,
    write: false,
    banner: { js: entry.banner },
    footer: {
      js: [
        "if (typeof globalThis !== 'undefined' && typeof __ddoCrucibleMazeModule !== 'undefined') {",
        "  globalThis.CrucibleMazeSolver = __ddoCrucibleMazeModule;",
        "  if (typeof __ddoCrucibleMazeModule.solve_Crucible_Maze_State_Space === 'function') {",
        "    globalThis.solve_Crucible_Maze_State_Space = __ddoCrucibleMazeModule.solve_Crucible_Maze_State_Space;",
        "  }",
        "  if (typeof __ddoCrucibleMazeModule.build_Crucible_Maze_Party_Callout === 'function') {",
        "    globalThis.build_Crucible_Maze_Party_Callout = __ddoCrucibleMazeModule.build_Crucible_Maze_Party_Callout;",
        "  }",
        "  if (Array.isArray(__ddoCrucibleMazeModule.CRUCIBLE_MAZE_PIVOT_DOORS)) {",
        "    globalThis.CRUCIBLE_MAZE_PIVOT_DOORS = __ddoCrucibleMazeModule.CRUCIBLE_MAZE_PIVOT_DOORS;",
        "  }",
        "  if (typeof __ddoCrucibleMazeModule.get_Crucible_Maze_Blocked_Segments === 'function') {",
        "    globalThis.get_Crucible_Maze_Blocked_Segments = __ddoCrucibleMazeModule.get_Crucible_Maze_Blocked_Segments;",
        "  }",
        "}"
      ].join("\n")
    }
  });

  const code = result.outputFiles[0].text;
  writeFileSync(entry.outFile, code, { encoding: "utf8" });
  console.log(`Built ${entry.outFile} (${(Buffer.byteLength(code, "utf8") / 1024).toFixed(1)} KB)`);
}
