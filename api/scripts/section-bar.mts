// The publication bar of owner decisions 14-16 (docs/prompts/OWNER-DECISIONS-2026-12-08.md), recomputed from the database.
//
//   DATABASE_URL=pglite://<COPY of the preview database folder> npx tsx scripts/section-bar.mts [--json <out.json>]
//
// Read-only: it only runs SELECTs (no migration). Run it on a COPY, never on the live preview folder.
// Spec and judgement calls: docs/RESTRUCTURE-SPEC-2026-12-08.md (§1 "How the bar is measured").
//
// The bar
//   section (database or observatory): >= 50 published records, >= 10 independent sources, >= 5 jurisdictions
//   part page inside a section:        >= 20 published records, >= 5 independent sources
// Exempt (shown, outside the bar): the aipolicy Bias Registry (decision 14) and the AI Remedy Database (decision 16).
//
// Counting rules
// - Records: rows in their published state only (pub_state/state = published; Algorithm Register: not hidden, not withdrawn;
//   Governance Implementation: confirmed public values).
// - Sources: distinct registrable domains (eTLD+1, with the usual two-label public suffixes such as gov.uk, gc.ca, go.kr
//   collapsed) of every source/evidence URL the records carry. Different pages of one site count once. Conservative:
//   every *.europa.eu site counts as one source, every *.gov.uk page as one.
// - Jurisdictions: distinct non-empty country/jurisdiction codes of the published records (EU and INT count as one each).
// - Observatories are measured on their OWN records (obs_records datasets and observatory developments). Their views over
//   database records (e.g. Incident Map cases in the Risk view) are not counted again: they would pass any observatory on
//   another database's data.
import fs from 'node:fs';
import { openDb } from '../src/open-db.js';

const url = process.env.DATABASE_URL;
if (!url || url === 'pglite://memory') { console.error('section-bar: set DATABASE_URL to a COPY of the preview database (pglite://<folder>)'); process.exit(2); }
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };

const SECTION = { records: 50, sources: 10, jurisdictions: 5 };
const PART = { records: 20, sources: 5 };
const NEAR = 0.7; // "likely to return soon": every measure at least 70% of the bar

const SL = new Set(['co', 'com', 'org', 'net', 'gov', 'gob', 'gouv', 'go', 'ac', 'edu', 'or', 'govt', 'gc', 'nic', 'mil', 'gv', 'ne', 'lg']);
export function sourceOf(u: string | null | undefined): string | null {
  const m = /^[a-z][a-z0-9+.-]*:\/\/([^/:?#]+)/i.exec((u ?? '').trim());
  if (!m) return null;
  const h = m[1]!.toLowerCase().replace(/^www\d?\./, '').replace(/\.$/, '');
  const p = h.split('.');
  if (p.length <= 2) return h;
  const tld = p[p.length - 1]!, sld = p[p.length - 2]!;
  return (tld.length === 2 && SL.has(sld)) ? p.slice(-3).join('.') : p.slice(-2).join('.');
}

// Each query returns rows { id, jur, urls } (urls: text[]; NULLs allowed). OBS(dataset) joins obs_records for state and country.
const OBS = (ds: string, table: string, urls: string, where = 'true') =>
  `SELECT r.id, coalesce(nullif(r.country,''), nullif(r.jurisdiction,'')) AS jur, ARRAY[${urls}]::text[] AS urls
     FROM obs_records r JOIN ${table} t ON t.id = r.id WHERE r.dataset = '${ds}' AND r.pub_state = 'published' AND ${where}`;
const URLS_IN = (col: string) => `ARRAY(SELECT (regexp_matches(${col}::text, 'https?://[^"\\s<>]+', 'g'))[1])`;
const INTEL = (where: string) =>
  `SELECT r.id::text, r.country AS jur, ARRAY[r.official_url] || coalesce((SELECT array_agg(e.url) FROM intel_evidence e WHERE e.record_id = r.id), '{}') AS urls
     FROM intel_records r WHERE r.state = 'published' AND r.deleted_at IS NULL AND ${where}`;
const P10 = (kind: string) =>
  `SELECT i.item_key AS id, b.jurisdiction AS jur, ${URLS_IN('i.data')} AS urls
     FROM p10_items i LEFT JOIN p10_bills b ON b.item_key = i.item_key WHERE i.is_current AND i.state = 'published' AND i.kind = '${kind}'`;

type Kind = 'section' | 'part';
interface Def { key: string; name: string; kind: Kind; parent?: string; sql: string[]; exempt?: string; note?: string }

const DEFS: Def[] = [
  // ---- Databases
  { key: 'db1', kind: 'section', name: '1 AI Law & Standards Database', sql: [INTEL('true')] },
  { key: 'db1.legal', parent: 'db1', kind: 'part', name: 'Laws, bills and regulations (/intelligence-hub/regulations/)', sql: [INTEL(`r.kind = 'legal'`)] },
  { key: 'db1.policies', parent: 'db1', kind: 'part', name: 'Policies and strategies (/intelligence-hub/policies/)', sql: [INTEL(`r.kind = 'policy'`)] },
  { key: 'db1.international', parent: 'db1', kind: 'part', name: 'International agreements (/intelligence-hub/international/)', sql: [INTEL(`r.kind = 'agreement'`)] },
  { key: 'db1.matrix', parent: 'db1', kind: 'part', name: 'Compare article by article (/ai-law-provisions/), cells', sql: [
    `SELECT c.id::text, l.jurisdiction AS jur, ARRAY[c.source_url, l.source_url] AS urls FROM lpm_cells c JOIN lpm_laws l ON l.id = c.law_id WHERE c.state = 'published'`] },
  { key: 'db1.provchanges', parent: 'db1', kind: 'part', name: 'Provision changes (/ai-law-provisions/changes/), text versions', sql: [
    `SELECT v.id::text, l.jurisdiction AS jur, ARRAY[l.source_url] AS urls FROM lpm_text_versions v JOIN lpm_laws l ON l.id = v.law_id`] },
  { key: 'db1.implementation', parent: 'db1', kind: 'part', name: 'Implementation tracker (/intelligence-hub/implementation/)', sql: [
    `SELECT id::text, country AS jur, ARRAY[source_url] AS urls FROM intel_implementation WHERE state = 'published'`] },
  { key: 'db1.bills', parent: 'db1', kind: 'part', name: 'Bills step by step (/intelligence-hub/law-and-standards/bills/)', sql: [P10('bill')] },
  { key: 'db1.compare', parent: 'db1', kind: 'part', name: 'Compare proposals (/intelligence-hub/law-and-standards/compare-proposals/)', sql: [P10('compare_row')] },

  { key: 'db2', kind: 'section', name: '2 Rules in Practice Tracker', sql: [] /* union of its parts */ },
  { key: 'db2.gov', parent: 'db2', kind: 'part', name: 'Governance implementation (/rules-in-practice/)', sql: [
    `SELECT id::text, jurisdiction AS jur, ARRAY[source_url] AS urls FROM gov_public_observations`] },
  { key: 'db2.std', parent: 'db2', kind: 'part', name: 'Standards implementation (/rules-in-practice/standards/)', sql: [
    OBS('standards-implementation', 'std_adoptions', 't.official_reference_url, t.evidence_source, t.adopter_source, t.certification_source, t.effective_source')] },
  { key: 'db2.duties', parent: 'db2', kind: 'part', name: 'Duties on the state (/ai-law-provisions/state-duties/), duties', sql: [
    `SELECT d.id::text, l.jurisdiction AS jur, ARRAY[d.source_url] AS urls FROM sd_duties d LEFT JOIN lpm_laws l ON l.id = d.law_id WHERE d.state = 'published'`] },
  { key: 'db2.delivery', parent: 'db2', kind: 'part', name: 'Duties on the state: delivery checks', sql: [
    `SELECT x.id::text, coalesce(nullif(x.unit_code,'self'), l.jurisdiction) AS jur, ARRAY[x.evidence_url] AS urls
       FROM sd_delivery x JOIN sd_duties d ON d.id = x.duty_id LEFT JOIN lpm_laws l ON l.id = d.law_id WHERE x.state = 'published'`] },

  { key: 'db3', kind: 'section', name: '3 Global Algorithm Register', sql: [] },
  { key: 'db3.systems', parent: 'db3', kind: 'part', name: 'Systems (/intelligence-hub/algorithm-register/)', sql: [
    `SELECT s.id::text, s.jurisdiction AS jur, ARRAY[s.entry_url, src.url, src.data_url] AS urls FROM algo_systems s LEFT JOIN algo_sources src ON src.id = s.source_id
      WHERE s.hidden_at IS NULL AND s.withdrawn_at IS NULL`] },
  { key: 'db3.ia', parent: 'db3', kind: 'part', name: 'Impact assessments (/intelligence-hub/algorithm-register/impact-assessments/)', sql: [
    OBS('impact-assessments', 'ia_assessments', 't.document_url, t.completion_source_url, t.reviewer_source_url')] },
  { key: 'db3.changes', parent: 'db3', kind: 'part', name: 'Register changes (/intelligence-hub/algorithm-register/changes/)', sql: [
    `SELECT c.id::text, s.jurisdiction AS jur, ARRAY[s.entry_url] AS urls FROM algo_changes c LEFT JOIN algo_systems s ON s.id = c.system_id`] },

  { key: 'db4', kind: 'section', name: '4 AI Evaluation & Audit Database', sql: [OBS('evaluations', 'evo_evaluations', 't.report_url')] },
  { key: 'db5', kind: 'section', name: '5 AI Incident Map', sql: [
    `SELECT c.id::text, c.country AS jur, ARRAY[c.status_source_url] || coalesce((SELECT array_agg(s.url) FROM im_sources s WHERE s.case_id = c.id), '{}') AS urls
       FROM im_cases c WHERE c.state = 'published'`] },
  { key: 'db5.changes', parent: 'db5', kind: 'part', name: 'Incident Map changes (/registry/incident-map/changes/)', sql: [
    `SELECT h.id::text, c.country AS jur, coalesce((SELECT array_agg(s.url) FROM im_sources s WHERE s.case_id = c.id), '{}') AS urls
       FROM im_changes h JOIN im_cases c ON c.id = h.case_id WHERE c.state = 'published'`] },
  { key: 'db6', kind: 'section', name: '6 aipolicy Bias Registry', exempt: 'EXEMPT (owner, decision 14)', sql: [
    `SELECT id::text, country AS jur, '{}'::text[] AS urls FROM reports WHERE false`] },
  { key: 'db7', kind: 'section', name: '7 AI Enforcement & Litigation Tracker', sql: [OBS('enforcement', 'enf_actions', 't.official_decision_url')] },
  { key: 'db8', kind: 'section', name: '8 AI Remedy Database', exempt: 'KEPT (owner, decision 16)', sql: [
    OBS('accountability', 'acc_mechanisms', 't.guidance_url, t.legal_basis_source, t.institution_source, t.practical_source, t.formal_status_source')] },
  { key: 'db9', kind: 'section', name: '9 Where to turn (hidden until go-live)', sql: [OBS('where-to-turn', 'wtt_routes', 't.authority_website, t.complaint_page_url')] },
  { key: 'db10', kind: 'section', name: '10 Public AI Procurement Database (hidden until go-live)', sql: [OBS('public-procurement', 'ppr_contracts', 't.notice_url')] },

  // ---- Observatories (own records only)
  { key: 'o1', kind: 'section', name: 'O1 Frontier AI & Commitments Observatory', sql: [] },
  { key: 'o1.models', parent: 'o1', kind: 'part', name: 'Models (/observatories/frontier-ai-commitments/models/)', sql: [
    OBS('ai-models', 'aim_models', 't.model_card_url, t.announcement_url, t.modalities_source_url, t.weights_source_url, t.capabilities_source_url, t.benchmarks_source_url')] },
  { key: 'o1.commitments', parent: 'o1', kind: 'part', name: 'Commitments Tracker (/observatories/frontier-ai-commitments/commitments/)', sql: [
    OBS('commitments-tracker', 'ctr_promises', 't.instrument_url, t.evidence_url, t.assessed_evidence_url')] },
  { key: 'o1.export', parent: 'o1', kind: 'part', name: 'Chips and export controls (/observatories/frontier-ai-commitments/export-controls/)', sql: [
    OBS('strategic-measures', 'ogm_measures', 't.source_url, t.status_url', `t.track IN ('threshold','export_control')`)] },
  { key: 'o1.dev', parent: 'o1', kind: 'part', name: 'Frontier developments (feed)', sql: [
    OBS('observatory-developments', 'obd_developments', 't.source_url, t.official_url', `t.observatory = 'frontier-ai'`)] },

  { key: 'o2', kind: 'section', name: 'O2 AI Policy Pipeline Observatory', sql: [], note: 'strategies, agreements, deadlines and changes are views of databases 1 and 2' },
  { key: 'o2.measures', parent: 'o2', kind: 'part', name: 'Strategic measures (own records)', sql: [
    OBS('strategic-measures', 'ogm_measures', 't.source_url, t.status_url', `t.track NOT IN ('threshold','export_control')`)] },
  { key: 'o2.dev', parent: 'o2', kind: 'part', name: 'Geopolitics developments (held from view by placeOf)', sql: [
    OBS('observatory-developments', 'obd_developments', 't.source_url, t.official_url', `t.observatory = 'ai-geopolitics'`)] },
  { key: 'o2.debates', parent: 'o2', kind: 'part', name: 'Where the debates stand (/observatories/policy-pipeline/debates/)', sql: [P10('debate')] },

  { key: 'o3', kind: 'section', name: 'O3 AI Safety & Risk Observatory', sql: [] },
  { key: 'o3.commit', parent: 'o3', kind: 'part', name: 'Safety commitments', sql: [OBS('safety-commitments', 'osc_commitments', 't.promise_url, t.due_url, t.delivery_url')] },
  { key: 'o3.frameworks', parent: 'o3', kind: 'part', name: 'Safety frameworks', sql: [OBS('safety-frameworks', 'osf_frameworks', 't.document_url, t.landing_url')] },
  { key: 'o3.register', parent: 'o3', kind: 'part', name: 'Risk register', sql: [OBS('ai-risk-register', 'arr_statements', 't.source_url')] },
  { key: 'o3.security', parent: 'o3', kind: 'part', name: 'Security incidents', sql: [OBS('ai-security-incidents', 'asi_incidents', 't.source_url')] },
  { key: 'o3.assess', parent: 'o3', kind: 'part', name: 'Risk assessments', sql: [OBS('ai-risk-assessments', 'ara_assessments', 't.source_url')] },
  { key: 'o3.research', parent: 'o3', kind: 'part', name: 'Safety research (view of research publications)', sql: [
    OBS('research-publications', 'rp_publications', 't.landing_url, t.abstract_source_url')] },
  { key: 'o3.dev', parent: 'o3', kind: 'part', name: 'Safety and risk developments (feed)', sql: [
    OBS('observatory-developments', 'obd_developments', 't.source_url, t.official_url', `t.observatory IN ('ai-safety','ai-risk')`)] },

  // ---- Proposed folds (docs/RESTRUCTURE-SPEC-2026-12-08.md §3): checked against the part bar like any part
  { key: 'fold.o3.risk', parent: 'o3', kind: 'part', name: 'PROPOSED: Risk register, assessments and security incidents as one part', sql: [
    OBS('ai-risk-register', 'arr_statements', 't.source_url'), OBS('ai-risk-assessments', 'ara_assessments', 't.source_url'),
    OBS('ai-security-incidents', 'asi_incidents', 't.source_url')] },
  { key: 'fold.dev', kind: 'part', name: 'PROPOSED: Developments of the remaining observatories, one feed', sql: [
    OBS('observatory-developments', 'obd_developments', 't.source_url, t.official_url', `t.observatory IN ('frontier-ai','ai-safety','ai-risk')`)] },

  { key: 'o4', kind: 'section', name: 'O4 AI & Society Observatory', sql: [] },
  { key: 'o4.indicators', parent: 'o4', kind: 'part', name: 'Official indicators', sql: [OBS('socioeconomic-indicators', 'sei_series', 't.source_url, t.table_url')] },
  { key: 'o4.opinion', parent: 'o4', kind: 'part', name: 'Public opinion', sql: [OBS('public-opinion-ai', 'spo_findings', 't.source_url')] },
  { key: 'o4.evidence', parent: 'o4', kind: 'part', name: 'Evidence tracker (studies)', sql: [OBS('socioeconomic-evidence', 'sev_studies', 't.finding_source_url, t.first_public_url')] },
  { key: 'o4.dev', parent: 'o4', kind: 'part', name: 'Society developments (feed)', sql: [
    OBS('observatory-developments', 'obd_developments', 't.source_url, t.official_url', `t.observatory = 'ai-socioeconomic'`)] },

  // ---- Research & Analysis places that hold records
  { key: 'r1', kind: 'part', name: 'Research & Analysis: library / AI Research publications (/research/library/, /observatories/ai-research/)', sql: [
    OBS('research-publications', 'rp_publications', 't.landing_url, t.abstract_source_url')] },
];

// Removed permanently on 8 Dec 2026 (owner decision 15; section-bar-final.txt, scripts/section-removal-2026-12-08.mts).
const REMOVED: Record<string, string> = Object.fromEntries(['db1.implementation', 'db1.bills', 'db1.compare', 'db3.changes', 'db10', 'o1.export', 'o2.debates']
  .map((k) => [k, 'REMOVED (owner decision 15, 8 Dec 2026)']));
// Tracker tables shown inside a part page, not part pages of their own: measured with the part page that shows them.
const BLOCK: Record<string, string> = {
  'o2.measures': 'BLOCK on the part page "National strategies" (passes with it)',
  'o3.assess': 'BLOCK on the part page "Risk" (passes with it, see the PROPOSED fold row)',
  'o4.evidence': 'BLOCK on the part page "Work, public services and society" (passes with it)',
};
interface Result { key: string; name: string; kind: Kind; parent?: string; records: number; sources: number; jurisdictions: number; verdict: string; near: boolean; top_sources: string[] }

const db = await openDb(url);
const rowsOf = new Map<string, { id: string; jur: string | null; urls: (string | null)[] }[]>();
try {
  for (const d of DEFS) {
    const rows: any[] = [];
    for (const s of d.sql) {
      try { rows.push(...(await db.query<any>(s)).rows); }
      catch (e) { console.error(`section-bar: ${d.key}: ${(e as Error).message}`); }
    }
    rowsOf.set(d.key, rows);
  }
} finally { await (db as any).close?.(); }

// A section with no own query is the union of its parts (proposed folds excluded: they re-count the same records).
for (const d of DEFS) if (d.kind === 'section' && d.sql.length === 0)
  rowsOf.set(d.key, DEFS.filter((p) => p.parent === d.key && !p.key.startsWith('fold.')).flatMap((p) => (rowsOf.get(p.key) ?? []).map((r) => ({ ...r, id: `${p.key}:${r.id}` }))));

const results: Result[] = DEFS.map((d) => {
  const rows = rowsOf.get(d.key) ?? [];
  const ids = new Set(rows.map((r) => r.id));
  const jur = new Set(rows.map((r) => (r.jur ?? '').trim().toUpperCase()).filter((j) => j && j !== 'NONE' && j !== '(NONE)'));
  const src = new Map<string, number>();
  for (const r of rows) for (const s of new Set((r.urls ?? []).map(sourceOf).filter(Boolean) as string[])) src.set(s, (src.get(s) ?? 0) + 1);
  const bar = d.kind === 'section' ? SECTION : { ...PART, jurisdictions: 0 };
  const pass = ids.size >= bar.records && src.size >= bar.sources && jur.size >= bar.jurisdictions;
  const near = !pass && ids.size >= bar.records * NEAR && src.size >= bar.sources * NEAR && jur.size >= bar.jurisdictions * NEAR;
  return { key: d.key, name: d.name, kind: d.kind, parent: d.parent, records: ids.size, sources: src.size, jurisdictions: jur.size,
    verdict: d.exempt ?? (REMOVED[d.key] ?? (pass ? 'PASS' : (BLOCK[d.key] ?? 'REMOVE'))), near,
    top_sources: [...src.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([s, n]) => `${s} ${n}`) };
});

console.log(`Publication bar (decisions 14-16), ${new Date().toISOString().slice(0, 10)}. Section: >=${SECTION.records} records, >=${SECTION.sources} sources, >=${SECTION.jurisdictions} jurisdictions. Part: >=${PART.records} records, >=${PART.sources} sources.\n`);
console.log('| Section / part | Records | Sources | Jurisdictions | Verdict |');
console.log('|---|---:|---:|---:|---|');
for (const r of results) console.log(`| ${r.kind === 'part' ? '&nbsp;&nbsp;↳ ' : '**'}${r.name}${r.kind === 'part' ? '' : '**'} | ${r.records} | ${r.sources} | ${r.jurisdictions} | ${r.verdict}${r.near ? ' (within 30%)' : ''} |`);
console.log('\nTop sources per row:');
for (const r of results) console.log(`  ${r.key}: ${r.top_sources.join(', ') || '-'}`);
const out = arg('--json');
if (out) fs.writeFileSync(out, JSON.stringify({ generated_at: new Date().toISOString(), bar: { SECTION, PART, NEAR }, results }, null, 2));
