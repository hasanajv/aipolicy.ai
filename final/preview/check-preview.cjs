// Track A check: open pages of a preview bundle at one width; JS errors, /v1 answers that are not 200, the visible text
// (first lines), and (DL=1) a click on every download link with the size of the saved file.
// usage: BASE=http://127.0.0.1:8921/ W=1366 DL=1 node check.cjs out.json page1 page2 ...
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const BASE = process.env.BASE, W = Number(process.env.W || 1366), DL = process.env.DL === '1';
const [out, ...pages] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(); const res = [];
  for (const pg of pages) {
    const ctx = await b.newContext({ viewport: { width: W, height: 900 }, acceptDownloads: true, isMobile: W < 500, hasTouch: W < 500 });
    const p = await ctx.newPage();
    const r = { page: pg, w: W, errors: [], bad: [], api: 0, downloads: [], dlLinks: 0 };
    await p.addInitScript(() => {
      try { localStorage.setItem('aipolicy_cookie_consent', 'necessary'); } catch (e) {}
      window.__api = []; let inner = window.fetch;
      Object.defineProperty(window, 'fetch', { configurable: true, get() { return inner; }, set(f) { const o = f; inner = function (i, n) { const u = typeof i === 'string' ? i : (i && i.url) || String(i); const pr = o(i, n);
        if (/\/v[12]\//.test(u)) pr.then((x) => window.__api.push({ u, s: x.status }), (e) => window.__api.push({ u, s: 'ERR ' + e })); return pr; }; } });
    });
    p.on('pageerror', (e) => r.errors.push(String(e.message).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error') r.errors.push('console: ' + m.text().slice(0, 200)); });
    p.on('response', (x) => { if (x.status() >= 400) r.bad.push(x.status() + ' ' + x.url().replace(BASE, '')); });
    p.on('download', async (d) => { const path = await d.path().catch(() => null); r.downloads.push({ name: d.suggestedFilename(), size: path ? fs.statSync(path).size : -1 }); });
    try { await p.goto(BASE + pg, { waitUntil: 'load', timeout: 60000 }); } catch (e) { r.errors.push('goto ' + e.message.slice(0, 100)); }
    await p.waitForTimeout(3500);
    try { await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((z) => setTimeout(z, 150)); } }); } catch (e) {}
    await p.waitForTimeout(2500);
    const info = await p.evaluate(() => { const main = document.querySelector('main') || document.body; const t = main.innerText;
      return { h1: (document.querySelector('h1') || {}).innerText, len: t.length, overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        empties: (t.match(/[^\n]*(nothing published|no published|not included in this preview|could not be loaded|no longer public|none published yet|not published yet)[^\n]*/ig) || []).slice(0, 8).map((x) => x.slice(0, 160)),
        innumbers: !!document.querySelector('[data-in-numbers], .dv-numbers, section[aria-labelledby*="numbers"]'), text: t.replace(/\n{2,}/g, '\n').slice(0, 600) }; });
    Object.assign(r, info);
    const api = (await p.evaluate(() => window.__api)) || []; r.api = api.length; r.apiBad = api.filter((a) => a.s !== 200).map((a) => a.s + ' ' + a.u.replace(/^https?:\/\/[^/]+/, '').slice(0, 140));
    if (DL) {
      const hrefs = await p.evaluate(() => [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).filter((h) => /\/v[12]\/.*(export\.|\/dataset|aggregates\.|codebook\.|observations\.|matrix\.csv|\.csv|deadlines)|\.csv$/.test(h)))]);
      r.dlLinks = hrefs.length;
      for (const h of hrefs) {
        const before = r.downloads.length;
        try { const el = p.locator(`a[href="${h.replace(/"/g, '\\"')}"]`).first(); await el.scrollIntoViewIfNeeded({ timeout: 4000 }).catch(() => {}); await el.click({ timeout: 4000 }).catch(() => el.evaluate((a) => a.click())); } catch (e) { r.downloads.push({ href: h, error: 'click ' + e.message.slice(0, 80) }); continue; }
        for (let i = 0; i < 80 && r.downloads.length === before; i++) await p.waitForTimeout(250);
        if (r.downloads.length === before) r.downloads.push({ href: h, error: 'no download', notice: await p.evaluate(() => (document.getElementById('preview-notice') || {}).textContent || '') });
        else r.downloads[r.downloads.length - 1].href = h;
        if (!p.url().startsWith(BASE + pg.split('#')[0].split('?')[0])) { await p.goto(BASE + pg, { waitUntil: 'load' }).catch(() => {}); await p.waitForTimeout(2500); }
      }
    }
    res.push(r); await ctx.close(); process.stderr.write('.');
  }
  fs.writeFileSync(out, JSON.stringify(res, null, 1)); await b.close();
})();
