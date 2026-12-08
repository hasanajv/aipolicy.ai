// Data bundles of the two newer databases for the shareable preview (called from make.mjs):
//   Global Algorithm Register (/v1/algorithms)  → data/algo.json (captured responses), data/algo-list.json (one compact row per
//     system: what lists, filters, sorting and facets need), data/algo-index.json (system id → detail chunk),
//     data/algo-d-NN.json (full system records, grouped by source, each ≤ ~1.5 MB).
//   AI Incident Map (/v1/incidents)             → data/incidents.json (everything: 155 cases are small).
// Every reconstruction the shim does (list item from a compact row, system record from a chunk row) is checked here
// against the server's real response, so a change in the API shape fails the build instead of the preview.
import fs from 'node:fs'; import path from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHUNK = 1.5e6;
const PROJECT = process.env.PROJECT || '/home/user/aipolicy.ai/design_handoff_aipolicy_site';

/** RFC 4180 reader: returns rows of cells and, for each row, its raw text (so a row can be re-emitted byte for byte). */
function parseCsv(text) {
  const rows = []; let i = 0; const n = text.length;
  while (i < n) {
    const start = i; const cells = []; let cell = ''; let done = false;
    while (!done) {
      if (text[i] === '"') { i++; for (;;) { const j = text.indexOf('"', i); cell += text.slice(i, j); if (text[j + 1] === '"') { cell += '"'; i = j + 2; } else { i = j + 1; break; } } }
      else { let j = i; while (j < n && text[j] !== ',' && text[j] !== '\r' && text[j] !== '\n') j++; cell += text.slice(i, j); i = j; }
      if (text[i] === ',') { cells.push(cell); cell = ''; i++; } else { cells.push(cell); done = true; }
    }
    const raw = text.slice(start, i);
    if (text[i] === '\r') i++; if (text[i] === '\n') i++;
    rows.push({ cells, raw });
  }
  return rows;
}

/** The server's aip_fold (migration 037), read from the migration so the preview folds text exactly as the database does. */
function readFold() {
  const sql = fs.readFileSync(path.join(PROJECT, 'api/migrations/037_database_audit_fixes.sql'), 'utf8');
  const fn = sql.slice(sql.indexOf('FUNCTION aip_fold'), sql.indexOf('$fold$;'));
  const pairs = [...fn.matchAll(/'([^']+)', '([a-z]+)'\)/g)].filter((m) => [...m[1]].length <= 2).map((m) => [m[1], m[2]]);
  const tr = fn.match(/\n\s*'([^']{100,})',\s*\n\s*'([a-z]{100,})'\)\)/);
  if (!tr || pairs.length !== 8 || [...tr[1]].length !== tr[2].length) throw new Error('aip_fold: the migration could not be read');
  return { pairs, from: tr[1], to: tr[2] };
}
const makeFold = (F) => { const map = new Map([...F.from].map((ch, i) => [ch, F.to[i] ?? ''])); return (t) => { let s = String(t ?? ''); for (const [a, b] of F.pairs) s = s.replaceAll(a, b); let o = ''; for (const ch of s) o += map.has(ch) ? map.get(ch) : ch; return o.toLowerCase(); }; };

export async function buildDatabases({ OUT, API, cacheDir }) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const FOLD = readFold(); const fold = makeFold(FOLD);
  if (fold('São Paulo Québec Straße') !== 'sao paulo quebec strasse') throw new Error('aip_fold: unexpected result');
  const raw = async (u) => { for (let t = 0; ; t++) { let r; try { r = await fetch(API + u); } catch (e) { if (t < 6) { await sleep(3000); continue; } throw e; } if (r.status >= 500 && t < 6) { await sleep(2000); continue; } if (r.status === 429 && t < 80) { if (t === 0) console.log('  rate limit reached, waiting for the next window …', u.slice(0, 60)); await sleep(20000); continue; } if (!r.ok) throw new Error(u + ' ' + r.status); return r; } };
  const get = async (u) => (await raw(u)).json();
  // Bulk downloads (CSV, JSON, Excel) are served only to a signed-in reader (api/src/account/downloads.ts): without an account the
  // server answers 401 sign_in_required, and so does the preview (the site then offers its sign-in dialog). The CSV is used if served.
  const optionalCsv = async (u) => { try { return (await raw(u)).text(); } catch (e) { if (/ 401$/.test(e.message)) { console.log('  ' + u + ': sign-in required, the preview has no CSV'); return null; } throw e; } };
  // Some sources contain U+FFFD; the artifact service refuses the literal character, so it is written as a JSON escape (same data).
  const w = (n, d) => { const f = `${OUT}/data/${n}.json`; fs.writeFileSync(f, JSON.stringify(d).replaceAll('\ufffd', '\\ufffd')); const mb = fs.statSync(f).size / 1e6; if (mb > 6.5) throw new Error(`${n}.json is ${mb.toFixed(1)} MB: too large`); console.log(n, mb.toFixed(2) + ' MB'); };
  const each = async (list, fn, n = 8) => { const out = new Array(list.length); let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k]); } })); return out; };
  const pages = async (u, size = 100) => { const all = []; for (let p = 1; ; p++) { const d = await get(`${u}${u.includes('?') ? '&' : '?'}pageSize=${size}&page=${p}`); all.push(...d.items); if (all.length >= d.total || !d.items.length) return all; } };
  // Fields hidden by the completeness rule (v1.14.21) are absent from the server's answers; a reconstruction leaves them out
  // too, but only when it holds no value for them (a value would mean the capture leaks a hidden field, which must fail).
  const prune = (a, b) => { if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a)) return a;
    const o = {}; for (const [k, v] of Object.entries(a)) { if (!(k in b) && (v === null || v === undefined)) continue; o[k] = (k in b) ? prune(v, b[k]) : v; } return o; };
  const same = (a, b, what) => { a = prune(a, b); if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`reconstruction differs from the server: ${what}\n${JSON.stringify(a).slice(0, 400)}\n${JSON.stringify(b).slice(0, 400)}`); };
  // The Excel files of the two databases are not part of the preview: the artifact service does not serve .xlsx (and its viewer blocks
  // downloads a page starts), so the shim answers those links with a short notice instead.

  // ================================================================ Global Algorithm Register
  {
    const A = '/v1/algorithms';
    const meta = await get(A + '/meta');
    const total = (await get(A + '/systems?withdrawn=include&facets=0&pageSize=1')).total;
    const tag = `${String(meta.snapshot)}-${String(meta.data_as_of).replace(/\W/g, '')}-${total}`;
    // Two captures: the records and the CSV (large: one request per system), and the lists in the server's order (they change when the
    // sorting rules change, so they have their own file, named after the day of the build).
    const recFile = path.join(cacheDir, `algo-${tag}.json`), listFile = path.join(cacheDir, `algo-lists-v3-${tag}.json`);
    let rec = fs.existsSync(recFile) ? JSON.parse(fs.readFileSync(recFile, 'utf8')) : null;
    if (rec) { // a cached capture is used only if a sample of it is still exactly what the server answers
      const pickN = [...rec.details].sort((a, b) => (a.id.slice(5) < b.id.slice(5) ? -1 : 1)).slice(0, 40);
      for (const d of pickN) if (JSON.stringify(await get(`${A}/systems/${d.id}`)) !== JSON.stringify(d)) { console.log('algorithm register: the cached records differ from the server (', d.id, '): fetching again'); rec = null; break; }
    }
    let lists = fs.existsSync(listFile) ? JSON.parse(fs.readFileSync(listFile, 'utf8')) : null;
    if (!lists) {
      console.log('algorithm register: fetching two list orders of', total, 'systems …');
      lists = { def: await pages(A + '/systems?withdrawn=include&facets=0&sort=name') };
      lists.byBody = (await pages(A + '/systems?withdrawn=include&facets=0&sort=public_body')).map((x) => x.id);
      fs.writeFileSync(listFile, JSON.stringify(lists));
    } else console.log('algorithm register: using cached lists', path.basename(listFile));
    if (!rec) {
      console.log('algorithm register: fetching every record of', total, 'systems …');
      rec = { details: await each(lists.def, (x) => get(`${A}/systems/${x.id}`), 8) };
      fs.writeFileSync(recFile, JSON.stringify({ details: rec.details, csv: null }));
      rec.csv = null;   // bulk files are not part of the preview (the live site serves them without an account); the list order comes from the API lists
      fs.writeFileSync(recFile, JSON.stringify({ details: rec.details, csv: rec.csv }));
    } else console.log('algorithm register: using cached records', path.basename(recFile));
    const c = { def: lists.def, byName: lists.def.map((x) => x.id), byBody: lists.byBody, details: rec.details, csv: null };   // no bulk CSV in the preview (see above)
    if (new Set(c.details.map((d) => d.id)).size !== total || c.def.length !== total) throw new Error('algorithm register: incomplete capture');
    if (c.def.length !== total || c.details.length !== total) throw new Error('algorithm register: incomplete capture');

    // ---- captured responses
    const exact = {};
    const cap = async (u) => { exact[u] = await get(A + u); return exact[u]; };
    await cap('/meta'); await cap('/methodology'); await cap('/landscape'); await cap('/sources');
    const countries = await cap('/countries'); const coverage = await cap('/coverage');
    await cap('/dashboard'); await cap('/map');
    for (const k of meta.kinds) { await cap(`/dashboard?kind=${k.code}`); await cap(`/map?kind=${k.code}`); }
    const codes = [...new Set([...countries.map((x) => x.code), ...coverage.items.map((x) => x.iso2).filter((x) => /^[A-Z]{2}$/.test(x || ''))])].sort();
    for (const code of codes) { try { await cap(`/countries/${code}`); } catch (e) { console.log('skip', e.message); } }
    for (const s of exact['/sources'].items) await cap(`/sources/${s.id}`);
    const ch0 = await get(A + '/changes'); const changes = [...ch0.items];
    for (let p = 2; p <= ch0.pages; p++) changes.push(...(await get(`${A}/changes?page=${p}`)).items);
    const csvRows = c.csv ? parseCsv(c.csv.replace(/^﻿/, '')) : [{ cells: null, raw: null }];
    const head = csvRows[0].cells || []; const idCol = 0; const dupCol = head.indexOf('Possibly the same system as') >= 0 ? head.indexOf('Possibly the same system as') : null;
    // The export's columns, by field name (the API gives only their headings): read from the API source, as the server does.
    const src = fs.readFileSync(path.join(PROJECT, 'api/src/algorithms/constants.ts'), 'utf8');
    const csvCols = [...src.match(/EXPORT_COLUMNS[^=]*=\s*\[([\s\S]*?)\n\];/)[1].matchAll(/\['([a-z_]+)',\s*\d+\]/g)].map((m) => m[1]);
    if (c.csv && csvCols.length !== head.length) throw new Error('algorithm register: export columns do not match the CSV heading');
    const dupAt = csvCols.indexOf('possible_duplicate_of');
    const csvRank = {}, dup = {};
    csvRows.slice(1).forEach((r, i) => { csvRank[r.cells[idCol]] = i; if (r.cells[dupAt]) dup[r.cells[idCol]] = r.cells[dupAt]; });
    void dupCol;
    w('algo', { exact, changes: { snapshots: ch0.snapshots, note: ch0.note, pageSize: ch0.pageSize, items: changes }, csvHead: csvRows[0].raw, csvCols, dup, snapshot: meta.snapshot });

    // ---- detail chunks: by source, then id
    const detail = new Map(c.details.map((d) => [d.id, d]));
    const order = Object.keys(c.details[0]);
    const keys = order.filter((k) => k !== 'labels' && k !== 'source');
    for (const d of c.details) if (Object.keys(d).join() !== order.join()) throw new Error('algorithm register: records do not share one shape: ' + d.id);
    const sorted = [...c.details].sort((a, b) => (a.source_id < b.source_id ? -1 : a.source_id > b.source_id ? 1 : a.id < b.id ? -1 : 1));
    const chunks = []; let cur = null;
    const open = () => { cur = { order, keys, L: [], S: {}, items: [], _l: new Map(), _size: 0 }; chunks.push(cur); };
    for (const d of sorted) {
      const row = keys.map((k) => d[k]); const size = Buffer.byteLength(JSON.stringify(row));
      if (!cur || cur._size + size > CHUNK) open();
      const lk = JSON.stringify(d.labels); if (!cur._l.has(lk)) { cur._l.set(lk, cur.L.length); cur.L.push(d.labels); cur._size += lk.length; }
      if (!cur.S[d.source.id]) { cur.S[d.source.id] = d.source; cur._size += JSON.stringify(d.source).length; }
      row.push(cur._l.get(lk)); cur.items.push(row); cur._size += size + 4;
    }
    const index = {};
    chunks.forEach((ch, n) => { const { _l, _size, ...body } = ch; const name = `algo-d-${String(n).padStart(2, '0')}`;
      // the shim's reconstruction, checked against the server's record
      const at = Object.fromEntries(keys.map((k, i) => [k, i]));
      for (const row of body.items) { const o = {}; for (const k of order) o[k] = k === 'labels' ? body.L[row[keys.length]] : k === 'source' ? body.S[row[at.source_id]] : row[at[k]]; same(o, detail.get(o.id), 'system ' + o.id); index[o.id] = n; }
      w(name, body); });
    w('algo-index', index);

    // ---- the compact list
    const cols = ['id', 'kind', 'country', 'level', 'subnational_unit', 'public_body', 'name', 'name_en', 'status', 'start_date', 'policy_area', 'function', 'technology', 'role', 'source_id', 'language', 'withdrawn_at', 'policy_area_basis', 'function_basis', 'role_basis'];
    const extra = ['personal_data', 'impact_assessment', 'source_updated', 'retrieved_at', 'developer'];
    // Rank in the server's own order of lower(name) / lower(public body). Equal values share a rank (the server breaks such ties by name, then id, whatever the direction).
    const byId = new Map(c.def.map((x) => [x.id, x]));
    // The server's key: the text without leading punctuation and spaces, folded (aip_fold). Used here only to tell equal keys apart from different ones.
    const sortKey = (v) => fold(String(v ?? '').replace(/^[\p{P}\p{S}\s]+/u, ''));
    const rank = (ids, key) => { const out = {}; let g = -1, last; for (const id of ids) { const v = sortKey(byId.get(id)[key]); if (v !== last) { g++; last = v; } out[id] = g; } return out; };
    const nr = rank(c.byName, 'name'), br = rank(c.byBody, 'public_body');
    const labels = { kind: {}, level: {}, status: {}, policy_area: {}, function: {}, technology: {}, role: {}, personal_data: {}, impact_assessment: {} }, countryNames = {}, sourceNames = {};
    const rows = c.def.map((it) => { const d = detail.get(it.id);
      for (const k of Object.keys(it.labels)) if (it[k] != null) labels[k][it[k]] = it.labels[k];
      labels.personal_data[d.personal_data] = d.labels.personal_data; labels.impact_assessment[d.impact_assessment] = d.labels.impact_assessment;
      countryNames[it.country] = it.country_name; sourceNames[it.source_id] = it.source_name;
      return [...cols.map((k) => it[k]), ...extra.map((k) => d[k]), nr[it.id], br[it.id], csvRank[it.id], index[it.id]]; });
    const allCols = [...cols, ...extra, 'nr', 'br', 'cr', 'ch'];
    // the shim's list item, checked against the server's
    const at = Object.fromEntries(allCols.map((k, i) => [k, i]));
    c.def.forEach((it, i) => { const r = rows[i]; const g = (k) => r[at[k]]; const lab = (k) => (g(k) == null ? null : labels[k][g(k)] ?? null);
      same({ id: g('id'), kind: g('kind'), country: g('country'), country_name: countryNames[g('country')], level: g('level'), subnational_unit: g('subnational_unit'), public_body: g('public_body'), name: g('name'), name_en: g('name_en'),
        status: g('status'), start_date: g('start_date'), policy_area: g('policy_area'), function: g('function'), technology: g('technology'), role: g('role'), source_id: g('source_id'), source_name: sourceNames[g('source_id')], language: g('language'),
        withdrawn_at: g('withdrawn_at'), policy_area_basis: g('policy_area_basis'), function_basis: g('function_basis'), role_basis: g('role_basis'), labels: { kind: lab('kind'), level: lab('level'), status: lab('status'), policy_area: lab('policy_area'), function: lab('function'), technology: lab('technology'), role: lab('role') } }, it, 'list item ' + it.id); });
    const ingested = Object.fromEntries(exact['/sources'].items.filter((s) => s.ingested).map((s) => [s.id, s.name]));
    // Codes each enum filter accepts (those of /meta), and the kinds in the order of /meta (the order of the default sort "official").
    const enumCodes = (n) => (exact['/meta'].enums[n] || []).map((x) => x.code);
    const enums = { kind: meta.kinds.map((k) => k.code), level: enumCodes('level'), status: enumCodes('status'), policy_area: enumCodes('policy_area'), function: enumCodes('function'), technology: enumCodes('technology'), role: enumCodes('automation_level'),
      personal_data: enumCodes('personal_data'), impact_assessment: enumCodes('impact_assessment') };
    // Fields hidden by the completeness rule (v1.14.21) have no /meta codes: their filters are not offered.
    for (const [n, v] of Object.entries(enums)) if (!v.length) { if (['kind', 'level', 'status'].includes(n)) throw new Error('algorithm register: /meta has no codes for ' + n); delete enums[n]; }
    w('algo-list', { cols: allCols, rows, labels, countryNames, sourceNames, ingested, enums, fold: FOLD });
    // The shim's order of sort=name, descending (equal keys by id), checked against the server's first page.
    { const live = (await get(A + '/systems?withdrawn=include&facets=0&sort=name&dir=desc&pageSize=100')).items.map((x) => x.id);
      const mine = c.def.map((x) => x.id).sort((a, b) => nr[b] - nr[a] || (a < b ? -1 : 1)).slice(0, 100);
      if (mine.join() !== live.join()) throw new Error('algorithm register: the name order (descending) differs from the server at ' + mine.findIndex((x, i) => x !== live[i])); }
    console.log('algorithm register:', total, 'systems,', chunks.length, 'detail chunks,', Object.keys(exact).length, 'captured responses');
  }

  // ================================================================ AI Incident Map
  {
    const I = '/v1/incidents';
    const exact = {};
    for (const u of ['/meta', '/methodology', '/dashboard', '/map']) exact[u] = await get(I + u);
    const list = await pages(I + '/cases?facets=0');
    const rank = async (s) => { const out = {}; let g = -1, last; for (const x of await pages(`${I}/cases?facets=0&sort=${s}`)) { const v = (x[s] ?? '').toLowerCase(); if (v !== last) { g++; last = v; } out[x.id] = g; } return out; };
    const ranks = { title: await rank('title'), deployer: await rank('deployer') };
    const cases = Object.fromEntries((await each(list, (x) => get(`${I}/cases/${x.id}`), 6)).map((x) => [x.id, x]));
    const timeline = { key: (await get(I + '/timeline')).items, all: (await get(I + '/timeline?events=all')).items };
    // Every line of the list of changes, with the baseline (the cases the import published): the shim leaves those out unless baseline=include, as the server does.
    const chN = await get(I + '/changes'); const ch0 = await get(I + '/changes?baseline=include'); const changes = [...ch0.items];
    for (let p = 2; p <= ch0.pages; p++) changes.push(...(await get(`${I}/changes?baseline=include&page=${p}`)).items);
    if (changes.length !== ch0.total || changes.filter((x) => !x.baseline).length !== chN.total) throw new Error('incident map: the list of changes is incomplete');
    const csvText = await optionalCsv(I + '/export.csv');
    const csvRows = csvText ? parseCsv(csvText.replace(/^﻿/, '')) : [{ cells: [], raw: null }];
    if (csvText && csvRows.length - 1 !== list.length) throw new Error('incident map: the CSV and the list disagree');
    const facets = (await get(I + '/cases?pageSize=1')).facets;
    w('incidents', { exact, list, ranks, cases, timeline, changes: { items: changes, months: chN.months, monthsAll: ch0.months, types: ch0.types, pageSize: ch0.pageSize, baseline: chN.baseline }, fold: FOLD, facetLabels: Object.fromEntries(Object.entries(facets).map(([k, v]) => [k, Object.fromEntries(v.map((x) => [x.code, x.label]))])),
      csv: csvText == null ? null : { head: csvRows[0].raw, order: csvRows.slice(1).map((r) => r.cells[0]), rows: Object.fromEntries(csvRows.slice(1).map((r) => [r.cells[0], r.raw])) } });
    console.log('incident map:', list.length, 'cases,', timeline.all.length, 'timeline events,', changes.length, 'changes');
  }
}
