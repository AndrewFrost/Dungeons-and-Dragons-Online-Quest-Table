/* Browser-ran DDO Wiki Missing XP Fetcher
 * HOW TO RUN:
 *   1. Open any page on https://ddowiki.com in your browser (e.g. https://ddowiki.com/page/Home).
 *   2. Press F12 -> Console tab (if Chrome/Edge asks, type 'allow pasting' and press Enter).
 *   3. Paste this entire file into the console and press Enter.
 *   4. Wait ~3-5 seconds: it will automatically download 'missing_xp_patch.json'.
 *   5. Move 'missing_xp_patch.json' into your repo's 'wiki_exports\' folder and let me know!
 */
(async function fetchMissingDdoWikiXP() {
  if (!/ddowiki\.com$/i.test(location.hostname)) {
    console.error("Please run this from an open https://ddowiki.com tab so same-origin API requests work!");
    return;
  }
  const titles = ["A Cabal for One","A Cabal for One (epic)","Anniversary Party","Anniversary Party (20th)","Anniversary Party (epic)","Arachnophobia","Crystal Cove","Crystal Cove (epic)","Desecrated Temple of Vol","Desecrated Temple of Vol (epic)","Eternity Unleashed","Eternity Unleashed (epic)","Flesh Maker\u0027s Laboratory","Flesh Maker\u0027s Laboratory (epic)","Getting Ahead in Lordsmarch Palace","Getting Ahead in Lordsmarch Palace (epic)","Ghosts of Perdition","Ghosts of Perdition (epic)","Gianthold Tor","Gianthold Tor (epic)","Grave Work","Grave Work (epic)","Haverdashed","Haverdashed (epic)","Hayweird Foundry","Hayweird Foundry (epic)","Home Sweet Sewer","Inferno of the Damned","Inferno of the Damned (epic)","Madstone Crater","Madstone Crater (epic)","Raiding the Giants\u0027 Vault","Resurrection Chamber","Resurrection Chamber (epic)","Return to Cabal for One","Return to Delera\u0027s Tomb","Return to Delera\u0027s Tomb (epic)","Return to Delera\u0027s Tomb (Quest)","Return to Gianthold Tor","Return to Madstone Crater","Return to Prison of the Planes","Snowpeaks Festival","Terror of the Demon Lords","The Court of Strahd","The Court of Strahd (quest)","The Grotto","The Kobolds\u0027 Newest Ringleader","The Kobolds\u0027 Newest Ringleader (epic)","The Miller\u0027s Debt","The Night Revels - Delera\u0027s Graveyard","The Night Revels - Delera\u0027s Graveyard (epic)","The Prison of the Planes","The Prison of the Planes (epic)","The Snitch and the Lich","The Snitch and the Lich (epic)","The Snowpeaks","Under New Ravagement","Under New Ravagement (epic)"];
  const batchSize = 20;
  const pages = [];
  const redirects = {};
  console.log("[DDO XP Fetcher] Fetching " + titles.length + " wiki titles in " + Math.ceil(titles.length / batchSize) + " batches...");
  for (let i = 0; i < titles.length; i += batchSize) {
    const chunk = titles.slice(i, i + batchSize);
    const url = "/api.php?action=query&prop=revisions&rvslots=main&rvprop=content&redirects=1&format=json&formatversion=2&titles="
      + encodeURIComponent(chunk.join("|"));
    console.log("  Batch " + (Math.floor(i / batchSize) + 1) + "/" + Math.ceil(titles.length / batchSize) + " (" + chunk.length + " titles)...");
    const resp = await fetch(url, { credentials: "same-origin" });
    if (!resp.ok) {
      throw new Error("HTTP " + resp.status + " on batch " + (i / batchSize + 1));
    }
    const data = await resp.json();
    if (data.query && Array.isArray(data.query.redirects)) {
      for (const rd of data.query.redirects) {
        if (rd.from && rd.to) redirects[rd.from] = rd.to;
      }
    }
    if (data.query && Array.isArray(data.query.pages)) {
      for (const p of data.query.pages) {
        if (p.missing || !p.revisions || !p.revisions[0]) continue;
        const slot = p.revisions[0].slots && p.revisions[0].slots.main;
        const content = slot ? slot.content : (p.revisions[0].content || "");
        if (content) pages.push({ title: p.title, content: content });
      }
    }
    await new Promise(r => setTimeout(r, 350));
  }
  const out = {
    generatedAt: new Date().toISOString(),
    source: "ddowiki.com MediaWiki API (browser)",
    pageCount: pages.length,
    redirects: redirects,
    pages: pages
  };
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "missing_xp_patch.json";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  console.log("[DDO XP Fetcher] DONE! Downloaded missing_xp_patch.json (" + pages.length + " wiki pages). Drop it into wiki_exports\\ and run apply!");
})();