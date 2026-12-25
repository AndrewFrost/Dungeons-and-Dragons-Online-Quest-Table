// Run in your logged-in browser DevTools Console while on https://ddowiki.com
// Small-scale fetcher for new DDO quest updates (e.g. from "Quests by update").
//
// How to use:
//   1. Fill in QUEST_TITLES below (exact wiki titles or URL slugs, e.g. from Quests by update),
//      AND optionally ITEM_TITLES if you also want specific Item: pages fetched.
//   2. Paste into DevTools Console on ddowiki.com.
//   3. Move the downloaded JSON file into wiki_exports\ and run:
//        powershell -ExecutionPolicy Bypass -File Scripts\import_wiki_update.ps1 -InputJson wiki_exports\update_export.json
(async () => {
  const OUT_FILE = "update_export.json";
  const DELAY_MS = 2500;
  const BATCH_SIZE = 50;

  // Replace with the new quest titles (spaces or underscores both work).
  const QUEST_TITLES = [
    // "Example Quest One",
    // "Example Quest Two"
  ];

  // Optional: specific Item: page titles to fetch alongside the quests.
  const ITEM_TITLES = [
    // "Item:Example Sword"
  ];

  // Optional: also pull DDO Wiki's "Quests by update" page to inspect recent additions.
  const INCLUDE_QUESTS_BY_UPDATE_PAGE = false;

  const normalizeSlug = t => encodeURIComponent(t.trim().replace(/ /g, "_"))
    .replace(/%3A/g, ":").replace(/%28/g, "(").replace(/%29/g, ")").replace(/%2C/g, ",");

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function downloadJson(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  const allTitles = [
    ...(INCLUDE_QUESTS_BY_UPDATE_PAGE ? ["Quests_by_update"] : []),
    ...QUEST_TITLES.map(normalizeSlug),
    ...ITEM_TITLES.map(normalizeSlug)
  ];

  if (allTitles.length === 0) {
    console.warn("Add at least one title to QUEST_TITLES, ITEM_TITLES, or set INCLUDE_QUESTS_BY_UPDATE_PAGE = true.");
    return;
  }

  const pages = [];
  const redirects = [];
  const total = Math.ceil(allTitles.length / BATCH_SIZE);

  for (let i = 0; i < allTitles.length; i += BATCH_SIZE) {
    const batchNum = Math.floor(i / BATCH_SIZE) + 1;
    const chunk = allTitles.slice(i, i + BATCH_SIZE);
    const url = "/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1&format=json&formatversion=2&titles=" + chunk.join("|");
    console.log("[Update] batch " + batchNum + "/" + total + " (" + chunk.length + " pages)...");
    const res = await fetch(url, { credentials: "same-origin" });
    if (res.status !== 200) {
      console.error("Stopped: HTTP " + res.status + " on batch " + batchNum + ". Saving partial results.");
      downloadJson("PARTIAL_" + OUT_FILE, { stoppedAtBatch: batchNum, status: res.status, redirects, pages });
      return;
    }
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch (e) {
      console.error("Stopped: non-JSON response on batch " + batchNum + ". Saving partial results.");
      downloadJson("PARTIAL_" + OUT_FILE, { stoppedAtBatch: batchNum, redirects, pages });
      return;
    }
    if (data.query && data.query.redirects) redirects.push(...data.query.redirects);
    if (data.query && data.query.pages) {
      for (const p of data.query.pages) {
        pages.push({
          title: p.title,
          missing: !!p.missing,
          content: p.revisions && p.revisions[0] && p.revisions[0].slots && p.revisions[0].slots.main ? p.revisions[0].slots.main.content : null
        });
      }
    }
    if (i + BATCH_SIZE < allTitles.length) await sleep(DELAY_MS);
  }

  console.log("Done! Downloading " + OUT_FILE + " (" + pages.length + " pages)...");
  downloadJson(OUT_FILE, { redirects, pages });
})();
