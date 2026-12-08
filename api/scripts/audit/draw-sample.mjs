// External sample audit (docs/audit/AUDIT-PROTOCOL.md): draws a reproducible, stratified random sample of PUBLISHED records.
//
//   node scripts/audit/draw-sample.mjs --snapshot <dir> [--seed 20261208] [--n 50] [--min 5]
//       <dir> holds the bulk JSON exports of the preview data snapshot (decoded from <data-src>/dl/*--export.json.gz.b64.txt,
//       see final/preview/capture-extra.mjs) and, optionally, extra.json, incidents.json and records.json of the same capture.
//       Writes docs/audit/frame.csv (every published record: the sampling frame) and docs/audit/sample.csv (+ sample-records.json).
//   node scripts/audit/draw-sample.mjs --check
//       Redraws from the committed docs/audit/frame.csv with the seed recorded in sample.csv and fails if the ids differ.
//
// Only what the public exports contain is used (published records, public fields). The draw depends only on the frame
// (dataset, id) and the seed, so anyone holding frame.csv can repeat it; the snapshot is needed only to fill in the columns.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../..');
const OUT = path.join(REPO, 'docs/audit');
const RESEARCH = path.join(REPO, 'api/data/research-2026-12');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SEED = Number(arg('--seed', 20261208)), N = Number(arg('--n', 50)), MIN = Number(arg('--min', 5));

// ---------------------------------------------------------------- deterministic random numbers (mulberry32) and the draw
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Allocation: proportional to stratum size, with a floor of MIN (or the whole stratum if smaller); the remainder after the
 *  floors is shared among the strata above the floor by the largest-remainder (Hamilton) method. */
export function allocate(sizes, n = N, min = MIN) {
  const alloc = {}; let fixed = new Set();
  for (;;) {
    const free = Object.keys(sizes).filter((k) => !fixed.has(k));
    const left = n - [...fixed].reduce((s, k) => s + alloc[k], 0);
    const pop = free.reduce((s, k) => s + sizes[k], 0);
    const quota = Object.fromEntries(free.map((k) => [k, (left * sizes[k]) / pop]));
    const low = free.filter((k) => quota[k] < Math.min(min, sizes[k]));
    if (low.length) { for (const k of low) { alloc[k] = Math.min(min, sizes[k]); fixed.add(k); } continue; }
    for (const k of free) alloc[k] = Math.floor(quota[k]);
    let rest = left - free.reduce((s, k) => s + alloc[k], 0);
    for (const k of [...free].sort((a, b) => (quota[b] % 1) - (quota[a] % 1) || (a < b ? -1 : 1))) { if (rest-- <= 0) break; alloc[k]++; }
    return alloc;
  }
}

/** Strata in alphabetical order; ids sorted (code-point order); one PRNG for the whole draw; partial Fisher–Yates. */
export function draw(frame, seed = SEED) {
  const by = {}; for (const r of frame) (by[r.dataset] ||= []).push(r.id);
  const sizes = Object.fromEntries(Object.keys(by).sort().map((k) => [k, by[k].length]));
  const alloc = allocate(sizes);
  const rnd = mulberry32(seed); const picked = [];
  for (const ds of Object.keys(sizes)) {
    const ids = [...by[ds]].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    for (let i = 0; i < alloc[ds]; i++) { const j = i + Math.floor(rnd() * (ids.length - i)); [ids[i], ids[j]] = [ids[j], ids[i]]; picked.push({ dataset: ds, id: ids[i], draw_order: i + 1 }); }
  }
  return { sizes, alloc, picked };
}

// ---------------------------------------------------------------- CSV
const cell = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const toCsv = (rows, cols) => [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n') + '\n';
function parseCsv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; } else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (c !== '\r') cur += c; }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const [h, ...b] = rows; return b.map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ''])));
}

if (process.argv.includes('--check')) {
  const frame = parseCsv(fs.readFileSync(path.join(OUT, 'frame.csv'), 'utf8'));
  const sample = parseCsv(fs.readFileSync(path.join(OUT, 'sample.csv'), 'utf8'));
  const seed = Number(sample[0].seed);
  const again = draw(frame, seed).picked.map((p) => p.dataset + '|' + p.id).join('\n');
  const was = sample.map((s) => s.dataset + '|' + s.record_id).join('\n');
  if (again !== was) { console.error('MISMATCH: the redraw differs from sample.csv'); process.exit(1); }
  console.log(`OK: ${sample.length} records redrawn from frame.csv (${frame.length} rows) with seed ${seed}`); process.exit(0);
}

// ---------------------------------------------------------------- the frame from the snapshot exports
const SNAP = arg('--snapshot');
if (!SNAP) { console.error('usage: draw-sample.mjs --snapshot <dir> | --check'); process.exit(2); }
const J = (f) => { const p = path.join(SNAP, f); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; };
const SITE = 'https://aipolicy.ai';
const DS = {
  'law-and-standards': { file: 'intel--export.json', list: 'records', path: (r) => `/intelligence-hub/record/?id=${r.id}`, src: (r) => r.official_url || r.sources?.[0],
    check: ['country', 'kind', 'subtype', 'status', 'binding', 'announced_on', 'introduced_on', 'adopted_on', 'in_force_on', 'official_url', 'themes', 'summary', 'verification_label'] },
  'incident-map': { file: 'incidents--export.json', list: 'cases', path: (r) => `/registry/incident-map/case/?id=${r.id}`, src: (r) => r.first_source_url,
    check: ['country', 'place', 'date_start', 'sector', 'system_name', 'system_type', 'ai_involved', 'deployer', 'deployer_type', 'harm_types', 'affected_groups', 'people_affected', 'legal_status', 'status_as_of', 'outcome', 'subject_position', 'evidence_grade', 'summary'] },
  'algorithm-register': { file: 'algorithms--export.json', list: 'systems', path: (r) => `/intelligence-hub/algorithm-register/system/?id=${r.id}`, src: (r) => r.entry_url,
    check: ['jurisdiction', 'level', 'subnational_unit', 'public_body', 'name_original', 'name_en', 'status', 'policy_area', 'technology', 'automation_level', 'impact_assessment', 'personal_data', 'developer_type', 'source_name', 'description_original'] },
  enforcement: { file: 'enforcement--export.json', list: 'records', src: (r) => r.official_source_url || r.official_decision_url,
    check: ['country', 'date', 'action_type', 'procedural_status', 'finding', 'authority_name', 'respondent_name', 'ai_system_name', 'decided_on', 'status_as_of', 'outcome', 'sanction_type', 'official_decision_url', 'case_reference', 'respondent_position'] },
  'commitments-tracker': { file: 'commitments-tracker--export.json', list: 'records', src: (r) => r.official_source_url || r.instrument_url,
    check: ['country', 'organisation_name', 'organisation_type', 'instrument_name', 'instrument_type', 'instrument_date', 'instrument_url', 'promise_quote', 'promise_summary', 'topic', 'due_date', 'what_would_show_kept', 'status', 'disputed'] },
  accountability: { file: 'accountability--export.json', list: 'records', src: (r) => r.official_source_url || r.legal_basis_source,
    check: ['country', 'mechanism_type', 'institution_status', 'institution_kind', 'legal_basis_status', 'legal_basis_instrument', 'legal_basis_provision', 'legal_basis_text', 'formal_status', 'practical_status', 'sector_scope', 'use_status', 'status_as_of'] },
  evaluations: { file: 'evaluations--export.json', list: 'records', src: (r) => r.official_source_url || r.report_url,
    check: ['country', 'date', 'evaluation_type', 'category', 'system_name', 'system_kind', 'deployer_name', 'tested_status', 'evaluator_name', 'independence', 'published_on', 'report_title', 'report_url', 'report_availability', 'status_as_of'] },
  'impact-assessments': { file: 'impact-assessments--export.json', list: 'records', src: (r) => r.official_source_url || r.document_url,
    check: ['country', 'date', 'assessment_type', 'completion_status', 'authority_name', 'ai_system_name', 'document_url', 'document_availability', 'status_as_of'] },
  'standards-implementation': { file: 'standards-implementation--export.json', list: 'records', src: (r) => r.official_source_url || r.evidence_source,
    check: ['country', 'date', 'standard_reference', 'standard_body', 'standard_kind', 'standard_scope', 'version_status', 'text_access', 'evidence_type', 'adoption_status', 'evidence_text', 'organisation_name', 'system_name', 'status_as_of'] },
  'governance-implementation': { file: 'governance-implementation--observations.json', list: 'observations', id: (r) => `${r.indicator_id}:${r.jurisdiction}:${r.period}`,
    title: (r) => `${r.indicator} — ${r.jurisdiction_name}, ${r.period}`, path: (r) => `/governance-implementation/indicator/?id=${r.indicator_id}`, src: (r) => r.source_url,
    check: ['indicator', 'jurisdiction_name', 'period', 'as_of', 'value_status_label', 'value', 'source_publisher', 'evidence_records'] },
};

const frame = []; const byKey = new Map(); const asOf = {};
for (const [ds, d] of Object.entries(DS)) {
  const x = J(d.file); if (!x) { console.warn('missing export:', d.file); continue; }
  asOf[ds] = x.exported_at || x.meta?.extracted_at;
  for (const r of x[d.list]) {
    const id = d.id ? d.id(r) : r.id;
    const title = d.title ? d.title(r) : (r.title || r.name_en || r.name_original || '');
    const urlPath = d.path ? d.path(r) : String(r.url || '').replace(SITE, '');
    frame.push({ dataset: ds, id, title, public_path: urlPath, source_url: d.src(r) || '' });
    byKey.set(ds + '|' + id, r);
  }
}
frame.sort((a, b) => (a.dataset < b.dataset ? -1 : a.dataset > b.dataset ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

// ---------------------------------------------------------------- quotes and archived copies recorded by the research files
const evidence = new Map();   // record id → [{field, url, quote, archive_url, origin}]
const addEv = (id, e) => { if (!id) return; if (!evidence.has(id)) evidence.set(id, []); evidence.get(id).push(e); };
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const files = walk(RESEARCH);
const readJsonl = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } });
for (const f of files.filter((f) => /backfill-r1-[^/]*\.jsonl$/.test(f) && !/flags/.test(f))) for (const r of readJsonl(f)) if (r) addEv(r.record_id, { field: r.field, url: r.source_url, quote: r.quote, archive_url: r.archive_url, origin: path.relative(REPO, f) });
for (const f of files.filter((f) => /-import(-run\d+)?\.json$/.test(f))) {
  const rep = JSON.parse(fs.readFileSync(f, 'utf8')); if (rep.dry_run || !rep.file) continue;
  const src = path.join(path.dirname(f), rep.file); if (!fs.existsSync(src)) continue;
  const lines = fs.readFileSync(src, 'utf8').split('\n');
  for (const res of rep.results || []) {
    if (!res.id || !['published', 'existing', 'updated'].includes(res.outcome)) continue;
    let rec; try { rec = JSON.parse(lines[res.line - 1]); } catch { continue; }
    for (const s of rec.sources || []) addEv(res.id, { field: s.supports || 'source', url: s.url, quote: s.quote, archive_url: s.archive_url, origin: path.relative(REPO, src) + ':' + res.line });
    for (const [field, q] of Object.entries(rec.quotes || {})) addEv(res.id, { field, url: rec.sources?.[0]?.url, quote: q, archive_url: rec.sources?.[0]?.archive_url, origin: path.relative(REPO, src) + ':' + res.line });
  }
}
// quotes stored with the published record itself (Incident Map sources, Law & Standards evidence) in the same capture
const inc = J('incidents.json'); const lawDetail = J('records.json'); const extra = J('extra.json');
const recordEvidence = (ds, id) => {
  const out = [];
  if (ds === 'incident-map' && inc?.cases?.[id]) for (const s of inc.cases[id].sources || []) out.push({ field: s.supports || 'source', url: s.url, quote: s.quote, archive_url: s.archive_url, origin: 'published case (sources)' });
  if (ds === 'law-and-standards' && lawDetail?.[id]) for (const e of lawDetail[id].evidence || []) out.push({ field: e.field, url: e.url, quote: e.quote, archive_url: e.archive_url, origin: 'published record (evidence)' });
  return out;
};
// Fallback for records imported without a per-line report (e.g. the Commitments batches): the research line whose text
// carries the record's exact title or quoted promise, with that line's sources and quotes.
const researchLines = files.filter((f) => f.endsWith('.jsonl') && !/leads|flags|backfill|adjudication|judge/.test(f))
  .flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').map((l, i) => ({ l, at: path.relative(REPO, f) + ':' + (i + 1) })));
const lineEvidence = (r) => {
  const keys = [r.promise_quote, r.title].filter((v) => typeof v === 'string' && v.length > 25).map((v) => JSON.stringify(v).slice(1, -1));
  for (const k of keys) { const org = r.organisation_name ? JSON.stringify(r.organisation_name).slice(1, -1) : '';
    const hit = researchLines.find((x) => x.l.includes(k) && (!org || x.l.includes(org)) && (!r.instrument_item || x.l.includes(JSON.stringify(String(r.instrument_item))))); if (!hit) continue;
    let rec; try { rec = JSON.parse(hit.l); } catch { continue; }
    return (rec.sources || []).map((s) => ({ field: s.supports || 'source', url: s.url, quote: s.quote, archive_url: s.archive_url, origin: hit.at })); }
  return [];
};
const metaOf = (ds, id) => extra?.exact?.[`/v1/records/${ds}/${id}/meta`]?.record || null;

// ---------------------------------------------------------------- the sample
const { sizes, alloc, picked } = draw(frame);
const clip = (v, n = 300) => { const s = Array.isArray(v) ? v.join('; ') : typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const rows = []; const full = [];
for (const p of picked) {
  const f = frame.find((r) => r.dataset === p.dataset && r.id === p.id); const r = byKey.get(p.dataset + '|' + p.id); const d = DS[p.dataset];
  const ev = [...recordEvidence(p.dataset, p.id), ...(evidence.get(p.id) || [])];
  if (!ev.some((e) => e.origin.startsWith('api/data'))) ev.push(...lineEvidence(r));
  const sourceUrls = [...new Set([f.source_url, ...ev.map((e) => e.url)].filter((u) => typeof u === 'string' && /^https?:/.test(u)))];
  // quotations kept as fields of the record itself (the promise quoted, the legal text quoted, the source's statement)
  for (const k of ['promise_quote', 'legal_basis_text', 'evidence_text']) if (r[k]) ev.unshift({ field: k, url: f.source_url, quote: r[k], archive_url: null, origin: 'published record (' + k + ')' });
  const quotes = ev.filter((e) => e.quote && String(e.quote).trim());
  const archive = [...new Set(ev.map((e) => e.archive_url).filter((u) => typeof u === 'string' && /^https?:\/\//.test(u)))];
  const m = metaOf(p.dataset, p.id);
  const fields = d.check.filter((k) => r[k] !== null && r[k] !== undefined && r[k] !== '' && !(Array.isArray(r[k]) && !r[k].length));
  rows.push({
    seed: SEED, sample_no: rows.length + 1, dataset: p.dataset, record_id: p.id, stratum_size: sizes[p.dataset], stratum_sample: alloc[p.dataset],
    public_url: SITE + f.public_path, title: f.title, source_url: f.source_url || m?.source?.url || '',
    other_source_urls: sourceUrls.filter((u) => u !== f.source_url).join(' '),
    archive_url: archive[0] || '', archive_urls_count: archive.length,
    quote_recorded: quotes.length ? 'yes' : 'no', quotes_count: quotes.length, first_quote: quotes.length ? clip(quotes[0].quote, 400) : '',
    human_review: m?.verification?.human_review || r.verification || '', evidence_class: m?.evidence_class || r.verification_label || r.evidence_grade || '',
    fields_to_check: fields.join('; '),
    field_values: fields.map((k) => `${k}: ${clip(r[k])}`).join(' | '),
    score: '', fields_wrong: '', auditor_note: '', minutes_spent: '',
  });
  full.push({ dataset: p.dataset, id: p.id, record: r, meta: m, evidence: ev });
}
const COLS = Object.keys(rows[0]);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'frame.csv'), toCsv(frame.map((r) => ({ dataset: r.dataset, id: r.id })), ['dataset', 'id']));
fs.writeFileSync(path.join(OUT, 'sample.csv'), toCsv(rows, COLS));
fs.writeFileSync(path.join(OUT, 'sample-records.json'), JSON.stringify({ seed: SEED, n: N, min_per_dataset: MIN, snapshot_exported_at: asOf, strata: sizes, allocation: alloc, records: full }, null, 1) + '\n');
console.log('frame:', frame.length, 'published records in', Object.keys(sizes).length, 'datasets');
for (const k of Object.keys(sizes)) console.log(`  ${k.padEnd(26)} ${String(sizes[k]).padStart(6)}  sample ${alloc[k]}`);
console.log('with a recorded quote:', rows.filter((r) => r.quote_recorded === 'yes').length, '| with an archived copy:', rows.filter((r) => r.archive_url).length);
