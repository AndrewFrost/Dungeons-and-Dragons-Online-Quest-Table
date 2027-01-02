import { test, expect } from "@playwright/test";

test("loads app cleanly and renders The Crucible interior map with Maze Solver & Hireling badge", async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on("pageerror", err => pageErrors.push(String(err)));
  page.on("console", msg => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });

  await page.goto("/", { waitUntil: "domcontentloaded" });

  // Verify core global modules loaded cleanly (const bindings live on global lexical scope, not window.*)
  const globalsOk = await page.evaluate(() => ({
    mazeSolver: typeof (window as unknown as Record<string, unknown>).CrucibleMazeSolver === "object",
    solveMaze: typeof (window as unknown as Record<string, unknown>).solve_Crucible_Maze_State_Space === "function",
    cannith: (0, eval)("typeof DDO_CANNITH_BASELINE === 'object'"),
    sets: (0, eval)("typeof DDO_SET_BONUSES === 'object'"),
    profiles: (0, eval)("typeof DAT_ITEM_PROFILES === 'object'"),
    openQuest: typeof (window as unknown as Record<string, unknown>).open_Quest_Interior_Map === "function"
  }));
  expect(globalsOk.mazeSolver).toBe(true);
  expect(globalsOk.solveMaze).toBe(true);
  expect(globalsOk.cannith).toBe(true);
  expect(globalsOk.sets).toBe(true);
  expect(globalsOk.profiles).toBe(true);
  expect(globalsOk.openQuest).toBe(true);

  // Open The Crucible interior map
  await page.evaluate(() => {
    const w = window as unknown as { open_Quest_Interior_Map: (name: string) => void };
    w.open_Quest_Interior_Map("The Crucible");
  });

  // Wait for Crucible map chunk + Maze Solver pill to render
  await page.waitForSelector(".qm_Live_Stat_Pill", { timeout: 15000 });
  const bodyText = await page.locator("body").innerText();
  expect(bodyText).toContain("Maze:");
  expect(bodyText).toContain("Summon Hireling");
  expect(bodyText).toContain("Copy /p Callout");

  // Confirm zero JS page errors and zero console errors
  expect(pageErrors, `Page errors: ${pageErrors.join(" | ")}`).toEqual([]);
  expect(consoleErrors, `Console errors: ${consoleErrors.join(" | ")}`).toEqual([]);
});
