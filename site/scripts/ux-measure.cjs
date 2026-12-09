// UX measurement (9 Dec 2026): for each page at desktop 1440x900 and phone 390x844, records where the first record appears,
// page height, big unexplained numbers, headings and tab rows, and saves full-page screenshots to $OUT.
// Usage: OUT=dir BASE=http://localhost:8812/ node site/scripts/ux-measure.cjs observatories--policy-pipeline.html ...
const { chromium } = require('playwright');
const pages = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const out = [];
  for (const vp of [{ n: 'desk', w: 1440, h: 900 }, { n: 'phone', w: 390, h: 844 }]) {
    const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h } });
    for (const p of pages) {
      const pg = await ctx.newPage();
      await pg.goto((process.env.BASE || 'http://localhost:8812/') + p, { waitUntil: 'networkidle' }).catch(() => {});
      await pg.waitForTimeout(2500);
      const r = await pg.evaluate(() => {
        const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        // "record items": rows/cards that link to a record or are table rows of trackers/explorers
        const sels = ['.obs-table tbody tr', 'table tbody tr', '[class*="record-row"]', '[class*="rec-card"]', 'a[href*="record"]', 'a[href*="/case/"]', 'a[href*="system"]', '.obs-item'];
        const items = [...new Set(sels.flatMap((s) => [...document.querySelectorAll(s)]))].filter(vis);
        const ys = items.map((e) => e.getBoundingClientRect().top + scrollY).sort((a, b) => a - b);
        const h1 = document.querySelector('h1')?.textContent.trim();
        const nums = [...document.querySelectorAll('main *')].filter((e) => e.children.length === 0 && /^\d[\d,]*$/.test(e.textContent.trim()) && vis(e) && parseFloat(getComputedStyle(e).fontSize) >= 22).map((e) => e.textContent.trim());
        const heads = [...document.querySelectorAll('main h2, main h3')].filter(vis).map((e) => e.textContent.trim().slice(0, 50)).slice(0, 14);
        const tabs = [...document.querySelectorAll('[role=tab], .part-nav a, nav[aria-label*="art"] a')].filter(vis).map((e) => e.textContent.trim()).slice(0, 10);
        return { h1, height: document.documentElement.scrollHeight, items: items.length, firstItemY: ys[0] ?? null, bigNumbers: nums.slice(0, 8), heads, tabs };
      });
      await pg.screenshot({ path: `${process.env.OUT}/${vp.n}-${p.replace(/\W+/g, '_')}.png`, fullPage: true });
      out.push({ vp: vp.n, p, ...r });
      await pg.close();
    }
    await ctx.close();
  }
  console.log(JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n{'));
  await b.close();
})();
