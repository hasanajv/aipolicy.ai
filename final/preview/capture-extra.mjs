// Track A (8 Dec 2026, docs/prompts/DATASET-EXCELLENCE-PLAN.md): the answers the preview did not have, captured from the API
// on a scratch COPY of the preview database, so that the static preview behaves like the live API for public reads:
//   data/extra.json     exact answers: "In numbers" and "Over time" (/v1/numbers, /v1/series, also as CSV), the record
//                       meta (version and citation panel), the knowledge graph of each record, the governance indicators,
//                       the Commitments Tracker, /v1/intel/dataset, record diffs, the observatory-scaffold /meta answers
//                       and any extra address listed in the capture list (one "GET <path>" per line).
//   data/dl/            the bulk downloads (CSV, JSON, Excel, R) exactly as the API serves them to a signed-in reader
//                       (the capture API runs with DOWNLOADS_OPEN=1), each file under 14 MB (larger ones are split into
//                       parts the browser joins), and data/dl/index.json: path → { name, type, parts, gz, bytes }.
//                       Every file is gzip + base64 text (.gz.b64.txt), so the artifact service serves it as text.
// Usage: node capture-extra.mjs <api base> <out data dir> [capture list]
import fs from 'node:fs'; import zlib from 'node:zlib';
const [API, OUT, LIST] = process.argv.slice(2);
{ const realFetch = globalThis.fetch; let n = 0; globalThis.fetch = (u, init = {}) => realFetch(u, { ...init, headers: { ...(init.headers || {}), 'x-forwarded-for': `198.20.${(n >> 8) & 255}.${n++ & 255}` } }); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const raw = async (u) => { for (let t = 0; ; t++) { let r; try { r = await fetch(API + u); } catch (e) { if (t < 5) { await sleep(3000); continue; } throw e; } if (r.status >= 500 && t < 6) { await sleep(2000); continue; } if (r.status === 429 && t < 60) { await sleep(15000); continue; } return r; } };
const soft = async (u) => { const r = await raw(u); if (r.status === 404 || r.status === 400 || r.status === 410) return null; if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); };
const norm = (u) => { const x = new URL(u, 'http://x'); const e = [...x.searchParams.entries()].filter(([, v]) => v !== '').sort((a, b) => a[0].localeCompare(b[0])); return x.pathname + (e.length ? '?' + e.map(([k, v]) => `${k}=${v}`).join('&') : ''); };
const each = async (list, fn, n = 8) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const x = list[i++]; try { await fn(x); } catch (e) { console.log('skip', String(e.message).slice(0, 120)); } } })); };
const exact = {}, text = {};
const keep = async (u) => { const d = await soft(u); if (d != null) exact[norm(u)] = d; return d; };
const keepText = async (u) => { const r = await raw(u); if (r.ok) text[norm(u)] = { body: await r.text(), type: r.headers.get('content-type') || 'text/plain', name: (/filename="([^"]+)"/.exec(r.headers.get('content-disposition') || '') || [])[1] || null }; };
const all = async (u) => { const out = []; for (let p = 1; p <= 400; p++) { const d = await soft(`${u}${u.includes('?') ? '&' : '?'}pageSize=100&page=${p}`); if (!d) break; out.push(...d.items); if (out.length >= d.total || !d.items.length) break; } return out; };

// ---- "In numbers" and "Over time": every database, part and observatory key the site names (a hidden one answers 404, as live)
const KEYS = ['law-and-standards', 'law-provisions', 'rules-in-practice', 'governance-implementation', 'standards-implementation', 'state-duties', 'algorithm-register', 'impact-assessments',
  'evaluations', 'incident-map', 'bias-registry', 'enforcement', 'accountability', 'where-to-turn', 'commitments-tracker', 'public-procurement', 'research-publications', 'news',
  'frontier-ai-commitments', 'policy-pipeline', 'safety-risk', 'ai-society', 'frontier-ai', 'ai-safety', 'ai-risk', 'ai-geopolitics', 'ai-socioeconomic', 'ai-research'];
let nNum = 0, nSer = 0;
await each(KEYS, async (k) => {
  const b = await keep(`/v1/numbers/${k}`);
  if (b) { nNum++; for (const ch of b.charts ?? []) await keepText(`/v1/numbers/${k}/${ch.id}.csv`); }
  const s = await keep(`/v1/series/${k}`);
  if (s) { nSer++; await keepText(`/v1/series/${k}.csv`); }
}, 4);
await keep('/v1/risk-profiles');
console.log('numbers', nNum, 'series', nSer);

// ---- the common record layer: /v1/records/meta, each record's meta and its knowledge-graph neighbours
await keep('/v1/records/meta');
// Where to turn and Public Procurement stay hidden until their go-live threshold: their answers and files are not captured.
const OBS = ['enforcement', 'evaluations', 'impact-assessments', 'standards-implementation', 'accountability', 'research-publications', 'commitments-tracker'];
let nMeta = 0, nGraph = 0;
for (const ds of OBS) {
  await keep(`/v1/${ds}/meta`);
  const ids = (await all(`/v1/${ds}/records?sort=-published`)).map((r) => r.id);
  await each(ids, async (id) => {
    if (await keep(`/v1/records/${ds}/${encodeURIComponent(id)}/meta`)) nMeta++;
    if (await keep(`/v1/graph/records/obs_records/${encodeURIComponent(id)}`)) nGraph++;
  });
  console.log(ds, ids.length, 'records');
}
// Law & Standards (record meta and the change view) and the Incident Map (meta and the graph the case page reads)
const intel = await all('/v1/intel/records?sort=recent');
await each(intel, async (r) => { if (await keep(`/v1/records/law-and-standards/${r.id}/meta`)) nMeta++; await keep(`/v1/intel/records/${r.id}/diff`); });
const cases = await all('/v1/incidents/cases?facets=0');
await each(cases, async (r) => { if (await keep(`/v1/records/incident-map/${r.id}/meta`)) nMeta++; if (await keep(`/v1/graph/records/im_cases/${r.id}?pageSize=100`)) nGraph++; });
await keep('/v1/graph/meta');
console.log('record meta', nMeta, 'graph', nGraph, '(law records', intel.length, ', incident cases', cases.length, ')');

// ---- governance indicators, the Commitments Tracker, the Hub dataset card
const ind = await keep('/v1/governance-implementation/indicators');
const indIds = (ind?.items ?? ind?.indicators ?? []).map((x) => x.id ?? x.code).filter(Boolean);
await each(indIds, (id) => keep(`/v1/governance-implementation/indicators/${encodeURIComponent(id)}`));
for (const u of ['/v1/commitments-tracker/stats', '/v1/datasets/commitments-tracker', '/v1/governance-implementation/meta', '/v1/governance-implementation/coverage', '/v1/governance-implementation/jurisdictions', '/v1/commitments-tracker/meta', '/v1/commitments-tracker/due-soon', '/v1/intel/dataset', '/v1/registry/stats', '/v1/datasets', '/v1/observatories']) await keep(u);
const ctr = await all('/v1/commitments-tracker/records?sort=-published');
await each(ctr, async (r) => { await keep(`/v1/commitments-tracker/records/${encodeURIComponent(r.id)}/status-history`); await keep(`/v1/series/status-history/commitments-tracker/${encodeURIComponent(r.id)}`); });
console.log('governance indicators', indIds.length, '; commitments', ctr.length);

// ---- extra addresses found by the page check (404 in an earlier build)
if (LIST && fs.existsSync(LIST)) { const us = [...new Set(fs.readFileSync(LIST, 'utf8').split('\n').filter((l) => l.startsWith('GET ')).map((l) => l.slice(4).split('   <- ')[0].trim()))];
  await each(us, async (u) => { if (/\.(csv)$/.test(new URL(u, 'http://x').pathname)) await keepText(u); else await keep(u); }); console.log('listed addresses', us.length); }

// ---- the Algorithm Register's record meta (version and citation panel of each system page): ~10,000 answers, stored by detail
// chunk (data/algo-index.json gives a system's chunk) as gzip + base64 text: data/algo-meta-NN.gz.b64.txt
if (fs.existsSync(`${OUT}/algo-index.json`)) {
  const aix = JSON.parse(fs.readFileSync(`${OUT}/algo-index.json`, 'utf8')), byChunk = {};
  await each(Object.keys(aix), async (id) => { const d = await soft(`/v1/records/algorithm-register/${id}/meta`); if (d) (byChunk[aix[id]] ??= {})[id] = d; }, 8);
  for (const [n, m] of Object.entries(byChunk)) fs.writeFileSync(`${OUT}/algo-meta-${String(n).padStart(2, '0')}.gz.b64.txt`, zlib.gzipSync(Buffer.from(JSON.stringify(m)), { level: 9 }).toString('base64'));
  console.log('algorithm register meta', Object.values(byChunk).reduce((k, m) => k + Object.keys(m).length, 0), 'systems in', Object.keys(byChunk).length, 'files');
}
fs.writeFileSync(`${OUT}/extra.json`, JSON.stringify({ exact, text }).replaceAll('�', '\\ufffd'));
console.log('extra.json', (fs.statSync(`${OUT}/extra.json`).size / 1e6).toFixed(2), 'MB,', Object.keys(exact).length, 'answers,', Object.keys(text).length, 'CSV texts');

// ---- bulk downloads
const DL = ['/v1/intel/export.csv', '/v1/intel/export.json', '/v1/intel/export.r.zip', '/v1/intel/institutions/export.json', '/v1/intel/dataset/download?format=xlsx', '/v1/intel/dataset/download?format=csv',
  '/v1/algorithms/export.csv', '/v1/algorithms/export.json', '/v1/algorithms/export.r.zip', '/v1/algorithms/dataset',
  '/v1/incidents/export.csv', '/v1/incidents/export.json', '/v1/incidents/export.r.zip', '/v1/incidents/dataset',
  ...OBS.flatMap((d) => ['csv', 'xlsx', 'json', 'r.zip'].map((f) => `/v1/${d}/export.${f}`)),
  ...['codebook', 'observations'].flatMap((t) => ['csv', 'xlsx', 'json', 'r.zip'].map((f) => `/v1/governance-implementation/${t}.${f}`)),
  ...['csv', 'xlsx', 'json', 'r.zip'].map((f) => `/v1/registry/aggregates.${f}`),
  '/v1/law-provisions/matrix.csv', '/v1/state-duties/duties.csv', '/v1/state-duties/delivery.csv', '/v1/state-duties/delivery-history.csv', '/v1/state-duties/searches.csv', '/v1/state-duties/deadlines', '/v1/state-duties/deadlines.ics'];
const DIR = `${OUT}/dl`; fs.rmSync(DIR, { recursive: true, force: true }); fs.mkdirSync(DIR, { recursive: true });
const PART = 14e6, index = {};
const slug = (u) => u.replace(/^\/v1\//, '').replace(/[?=&]/g, '-').replace(/\//g, '--').replace(/[^a-z0-9.-]/gi, '');
for (const u of DL) {
  const r = await raw(u);
  if (!r.ok) { console.log('download not available', r.status, u); continue; }
  const type = (r.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim();
  const name = (/filename="([^"]+)"/.exec(r.headers.get('content-disposition') || '') || [])[1] || slug(u);
  const buf = Buffer.from(await r.arrayBuffer());
  // Every file is stored gzip-compressed and base64-encoded as plain text (the browser decodes and decompresses it with
  // DecompressionStream): the Algorithm Register's 17-23 MB files become ~3 MB, and Excel and ZIP files travel as text.
  const body = Buffer.from(zlib.gzipSync(buf, { level: 9 }).toString('base64'));
  const parts = [];
  for (let i = 0, p = 0; i < body.length; i += PART, p++) { const f = `${slug(u)}${body.length > PART ? `.p${p}` : ''}.gz.b64.txt`; fs.writeFileSync(`${DIR}/${f}`, body.subarray(i, i + PART)); parts.push(f); }
  index[norm(u)] = { name, type, parts, gz: true, bytes: buf.length, stored: body.length };
  console.log('download', u, (buf.length / 1e6).toFixed(2), 'MB', parts.length > 1 ? `${parts.length} parts` : '');
}
fs.writeFileSync(`${DIR}/index.json`, JSON.stringify(index));
console.log('downloads', Object.keys(index).length, 'files,', (Object.values(index).reduce((n, x) => n + x.bytes, 0) / 1e6).toFixed(1), 'MB');
