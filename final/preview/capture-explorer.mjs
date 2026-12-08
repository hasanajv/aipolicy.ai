// The full explorer's data for the static preview (publish3, 2 Dec 2026): what preview-api.js needs to answer the
// explorer's list, facet and record calls in the browser, captured from the API on a scratch COPY of the released database.
//   obs:      the six observatory-scaffold databases — every published list row, the unfiltered facets (labels, codebook
//             order), the record details;
//   trackers: every table or calendar tracker of the six observatories — every published item in the "Evidence first"
//             order (sort=content), the unfiltered facets, the tracker's filters and sorts;
//   intel:    the labels of the Law & Standards facets (facets=1, unfiltered);
//   exact:    answers added or refreshed (governance observations, the AI Safety indicators with the new written order).
// Usage: node capture-explorer.mjs <api base> <out file>
import fs from 'node:fs';
const [API, OUT] = process.argv.slice(2);
{ const realFetch = globalThis.fetch; let n = 0; globalThis.fetch = (u, init = {}) => realFetch(u, { ...init, headers: { ...(init.headers || {}), 'x-forwarded-for': `198.19.${(n >> 8) & 255}.${n++ & 255}` } }); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (u) => { for (let t = 0; ; t++) { let r; try { r = await fetch(API + u); } catch (e) { if (t < 6) { await sleep(3000); continue; } throw e; } if (r.status >= 500 && t < 6) { await sleep(2000); continue; } if (r.status === 429 && t < 60) { await sleep(15000); continue; } if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); } };
const all = async (u, size = 100) => { const out = []; let first = null; for (let p = 1; p <= 200; p++) { const d = await get(`${u}${u.includes('?') ? '&' : '?'}pageSize=${size}&page=${p}`); first ??= d; out.push(...d.items); if (out.length >= d.total || !d.items.length) break; } return { items: out, first }; };

const OBS = ['enforcement', 'evaluations', 'impact-assessments', 'standards-implementation', 'accountability', 'research-publications', 'commitments-tracker'];   // Track A (8 Dec 2026): + the Commitments Tracker
const obs = {};
for (const ds of OBS) {
  const meta = await get(`/v1/${ds}/meta`);
  const { items, first } = await all(`/v1/${ds}/records?sort=-published`);
  const details = {};
  for (const r of items) details[r.id] = await get(`/v1/${ds}/records/${encodeURIComponent(r.id)}`);
  obs[ds] = { facetNames: Object.keys(first.facets ?? {}).filter((k) => !['country', 'year'].includes(k)), facets: first.facets ?? {}, items, details, dated: (meta.sorts ?? []).includes('date') };
  console.log(ds, items.length, 'records');
}
const trackers = {};
const index = await get('/v1/observatories');
for (const o of index.items) {
  const ov = await get(`/v1/observatories/${o.key}`);
  for (const t of ov.trackers.filter((x) => x.view === 'table' || x.view === 'calendar')) {
    const base = `/v1/observatories/${o.key}/trackers/${t.key}`;
    const { items, first } = await all(`${base}?sort=content`);
    trackers[`${o.key}/${t.key}`] = { observatory: o.key, tracker: t.key, filters: t.filters, sorts: t.sorts, defaultSort: t.default_sort, facets: first.facets ?? {}, items };
    console.log(o.key, t.key, items.length, 'items');
  }
}
const intel = (await get('/v1/intel/records?facets=1&pageSize=1')).facets;
const exact = {};
for (const u of ['/v1/governance-implementation/observations.json', '/v1/observatories/ai-safety/indicators', '/v1/law-provisions/matrix', '/v1/state-duties/meta']) exact[u] = await get(u);
const meta = await get('/v1/state-duties/meta');
for (const l of meta.laws) exact[`/v1/state-duties/laws/${l.id}`] = await get(`/v1/state-duties/laws/${l.id}`);
// The Accountability Index (published editions only; 8 Dec 2026): the table, history, corrections, method and every unit.
try {
  const ix = await get('/v1/accountability-index');
  exact['/v1/accountability-index'] = ix;
  for (const p of ['/editions', '/corrections', '/method']) exact['/v1/accountability-index' + p] = await get('/v1/accountability-index' + p);
  for (const u of ix.units) exact[`/v1/accountability-index/unit/${u.code}`] = await get(`/v1/accountability-index/unit/${u.code}`);
  console.log('accountability index', ix.units.length, 'units');
} catch (e) { console.log('accountability index not published:', String(e.message).slice(0, 80)); }
fs.writeFileSync(OUT, JSON.stringify({ obs, trackers, intel, exact }).replaceAll('�', '\\ufffd'));
console.log('explorer.json', (fs.statSync(OUT).size / 1e6).toFixed(2), 'MB');
