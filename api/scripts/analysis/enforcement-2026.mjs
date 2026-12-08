// DRAFT analysis for the owner (not published): legal actions concerning AI systems with a 2026 main date, from the
// PUBLISHED records of the AI Enforcement & Litigation Tracker. Every number in docs/analysis/DRAFT-enforcement-2026.md
// comes from this script.
//
//   node scripts/analysis/enforcement-2026.mjs [--in <published export .json>] [--out <dir>]
//
// Input (default): api/data/analysis/enforcement-published-2026-12-08.json — the tracker's public JSON export
// (/v1/enforcement/export.json) as captured in the preview data snapshot of 8 Dec 2026, 10:32 UTC: published records only.
// Output: chart-data CSVs and numbers.json in docs/analysis/enforcement-2026/. Deterministic: same input, same output.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const IN = path.resolve(arg('--in', path.join(REPO, 'api/data/analysis/enforcement-published-2026-12-08.json')));
const OUT = path.resolve(arg('--out', path.join(REPO, 'docs/analysis/enforcement-2026')));
const YEAR = '2026';

const raw = fs.readFileSync(IN);
// Review state of each record, from the public record metadata (/v1/records/enforcement/<id>/meta) of the same capture.
// --meta <extra.json of the preview snapshot> extracts it into META_FILE; without --meta the saved META_FILE is read.
const META_FILE = path.join(REPO, 'api/data/analysis/enforcement-published-2026-12-08-meta.json');
const metaSrc = arg('--meta');
if (metaSrc) {
  const ex = JSON.parse(fs.readFileSync(metaSrc, 'utf8')).exact; const out = {};
  for (const r of JSON.parse(raw).records) { const m = ex[`/v1/records/enforcement/${r.id}/meta`]?.record; if (m) out[r.id] = { human_review: m.verification?.human_review ?? null, approval_basis: m.provenance?.approval_basis ?? null, evidence_class: m.evidence_class ?? null, origin: m.provenance?.origin ?? null }; }
  fs.writeFileSync(META_FILE, JSON.stringify(out, null, 1) + '\n');
}
const META = fs.existsSync(META_FILE) ? JSON.parse(fs.readFileSync(META_FILE, 'utf8')) : {};
const exp = JSON.parse(raw);
const all = exp.records;
const link = (id) => `https://aipolicy.ai/enforcement/record/?id=${id}`;

// ---------------------------------------------------------------- written rules
/** The year of a record = the year of its main date (`date`: the decision date, else the opening date). */
const inYear = (r) => typeof r.date === 'string' && r.date.startsWith(YEAR);
/** Unproven: no deciding body has decided (investigation, complaint or lawsuit filed, preliminary finding). A decision
 *  under appeal is decided but not final, and is counted apart. A settlement is not a finding (the tracker records "No finding"). */
const STAGE = {
  'Investigation': 'open: not decided', 'Complaint or lawsuit filed': 'open: not decided', 'Preliminary finding': 'open: not decided',
  'Decision under appeal': 'decided, not final (under appeal)', 'Decision or judgment': 'decided', 'Settled': 'settled (no finding)',
  'Closed without finding': 'closed without finding', 'Overturned': 'overturned',
};
const stage = (r) => STAGE[r.procedural_status] || 'other: ' + r.procedural_status;
const unproven = (r) => stage(r) === 'open: not decided';
/** Who brought or decided the matter: for court proceedings the plaintiff or claimant named in the record ("plaintiff: …",
 *  "claimant: …") counts; otherwise the authority or court itself. First matching rule wins; a court case whose named
 *  claimant matches no public-body rule is "claimant not a public body"; a court case with no claimant named is counted apart. */
const BODY_RULES = [
  ['US state attorney general', /attorneys? general|statewide prosecution/i],
  ['US Federal Trade Commission', /federal trade commission/i],
  ['Data protection authority', /protezione dei dati|autoriteit persoonsgegevens|privacy commissioner|data protection (authority|commission)|datenschutz|information commissioner|\bCNIL\b|\bAEPD\b/i],
  ['Competition or consumer authority', /concorrenza|competition (and markets )?authority|consumer (protection )?authority/i],
  ['European Commission', /european commission/i],
];
const COURT = /court|gericht|tribunal|circuit/i;
const claimant = (r) => { const m = /(?:plaintiffs?|claimant):\s*([^)]*)/i.exec(r.authority_name || ''); return m ? m[1] : null; };
const bodyType = (r) => {
  const c = claimant(r); const text = c ?? (r.authority_name || '');
  const hit = BODY_RULES.find(([, re]) => re.test(text)); if (hit) return hit[0];
  if (c !== null) return 'Court (claimant not a public body)';
  return COURT.test(text) ? 'Court (claimant not named in the record)' : 'Other';
};
/** Respondents named in two or more records of the year (rule: the name appears in respondent_name). */
const RESPONDENT_RULES = [['OpenAI (any OpenAI entity)', /openai/i]];
/** AI system named in two or more records of the year (exact rule: the system's own name appears in ai_system_name). */
const SYSTEM_RULES = [['ChatGPT', /chatgpt/i], ['Grok', /grok/i], ['Suno', /suno/i]];
/** Respondent position: "public statement recorded" unless the field is empty or says none was found / not stated. */
const positionState = (r) => (!r.respondent_position ? 'field empty' : /^(no public statement|not stated|none found)/i.test(r.respondent_position.trim()) ? 'none found in the sources consulted' : 'position recorded');

// ---------------------------------------------------------------- computations
const yr = all.filter(inYear).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
const count = (rows, key) => { const m = new Map(); for (const r of rows) { const k = typeof key === 'function' ? key(r) : r[key] ?? '(empty)'; m.set(k, (m.get(k) || 0) + 1); } return [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); };
const ids = (rows) => rows.map((r) => r.id).join(' ');

const byYear = [...count(all, (r) => (r.date ? r.date.slice(0, 4) : 'no date'))].sort((a, b) => (a[0] < b[0] ? -1 : 1));
const byQuarter = ['Q1', 'Q2', 'Q3', 'Q4'].map((q, i) => { const rows = yr.filter((r) => r.date.length >= 7 && Math.floor((Number(r.date.slice(5, 7)) - 1) / 3) === i); return { quarter: `${YEAR}-${q}`, records: rows.length, record_ids: ids(rows) }; });
const monthOnly = yr.filter((r) => r.date.length < 7);
const byMonth = Array.from({ length: 12 }, (_, i) => { const m = `${YEAR}-${String(i + 1).padStart(2, '0')}`; const rows = yr.filter((r) => r.date.startsWith(m)); return { month: m, records: rows.length, record_ids: ids(rows) }; });
const byCountry = count(yr, 'country').map(([k, n]) => ({ jurisdiction: k, records: n, record_ids: ids(yr.filter((r) => r.country === k)) }));
const byBody = count(yr, bodyType).map(([k, n]) => ({ body_type: k, records: n, record_ids: ids(yr.filter((r) => bodyType(r) === k)) }));
const byStage = count(yr, stage).map(([k, n]) => ({ stage: k, records: n, record_ids: ids(yr.filter((r) => stage(r) === k)) }));
const statusFinding = count(yr, (r) => `${r.procedural_status}|${r.finding ?? '(empty)'}`).map(([k, n]) => { const [s, f] = k.split('|'); return { procedural_status: s, finding: f, records: n, record_ids: ids(yr.filter((r) => r.procedural_status === s && (r.finding ?? '(empty)') === f)) }; });
const bySanction = count(yr, (r) => r.sanction_type ?? '(not recorded)').map(([k, n]) => ({ sanction_type: k, records: n, record_ids: ids(yr.filter((r) => (r.sanction_type ?? '(not recorded)') === k)) }));
const bySystem = SYSTEM_RULES.map(([name, re]) => { const rows = yr.filter((r) => re.test(r.ai_system_name || '')); return { ai_system_named: name, records: rows.length, record_ids: ids(rows) }; }).filter((x) => x.records >= 2);
const byRespondent = RESPONDENT_RULES.map(([name, re]) => { const rows = yr.filter((r) => re.test(r.respondent_name || '')); return { respondent_named: name, records: rows.length, record_ids: ids(rows) }; });
const byAction = count(yr, 'action_type').map(([k, n]) => ({ action_type: k, records: n, record_ids: ids(yr.filter((r) => r.action_type === k)) }));
const openRows = yr.filter(unproven);
const openPos = count(openRows, positionState).map(([k, n]) => ({ respondent_position: k, records: n, record_ids: ids(openRows.filter((r) => positionState(r) === k)) }));
const usRows = yr.filter((r) => r.country === 'US');
const usBody = count(usRows, bodyType).map(([k, n]) => ({ body_type: k, records: n, record_ids: ids(usRows.filter((r) => bodyType(r) === k)) }));
const nonUs = yr.filter((r) => r.country !== 'US');
const nonUsBody = count(nonUs, bodyType).map(([k, n]) => ({ body_type: k, records: n, record_ids: ids(nonUs.filter((r) => bodyType(r) === k)) }));
const decidedIn = yr.filter((r) => typeof r.decided_on === 'string' && r.decided_on.startsWith(YEAR));
const publishedOn = count(all, 'published_at').sort((a, b) => (a[0] < b[0] ? -1 : 1));

const records = yr.map((r) => ({
  id: r.id, url: link(r.id), date: r.date, country: r.country, action_type: r.action_type, procedural_status: r.procedural_status,
  stage: stage(r), unproven: unproven(r) ? 'yes' : 'no', finding: r.finding ?? '', sanction_type: r.sanction_type ?? '', body_type: bodyType(r),
  authority_name: r.authority_name, respondent_name: r.respondent_name ?? '', ai_system_name: r.ai_system_name ?? '',
  outcome: r.outcome ?? '', human_review: META[r.id]?.human_review ?? '', approval_basis: META[r.id]?.approval_basis ?? '',
  respondent_position_state: positionState(r), respondent_position: r.respondent_position ?? '', decided_on: r.decided_on ?? '', status_as_of: r.status_as_of ?? '', title: r.title,
}));

// ---------------------------------------------------------------- output
const cell = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const csv = (name, rows) => { const cols = Object.keys(rows[0] || { empty: '' }); fs.writeFileSync(path.join(OUT, name), [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n') + '\n'); };
fs.mkdirSync(OUT, { recursive: true });
csv('records-2026.csv', records);
csv('by-year-all-records.csv', byYear.map(([year, n]) => ({ year, records: n })));
csv('by-quarter-2026.csv', byQuarter);
csv('by-month-2026.csv', byMonth);
csv('by-jurisdiction-2026.csv', byCountry);
csv('by-body-type-2026.csv', byBody);
csv('by-stage-2026.csv', byStage);
csv('status-by-finding-2026.csv', statusFinding);
csv('by-sanction-type-2026.csv', bySanction);
csv('ai-systems-named-2026.csv', bySystem);
csv('respondents-named-2026.csv', byRespondent);
csv('open-matters-respondent-position-2026.csv', openPos);

const numbers = {
  input: { file: path.relative(REPO, IN), sha256: crypto.createHash('sha256').update(raw).digest('hex'), exported_at: exp.exported_at, published_records: all.length },
  rules: { year: 'main date (decision date, else opening date) in ' + YEAR, stage: STAGE, body_rules: BODY_RULES.map(([k, re]) => [k, String(re)]), court_rule: String(COURT), respondent_rules: RESPONDENT_RULES.map(([k, re]) => [k, String(re)]), system_rules: SYSTEM_RULES.map(([k, re]) => [k, String(re)]) },
  year_records: yr.length, year_share_of_published: `${yr.length} of ${all.length}`, decided_on_in_year: decidedIn.length,
  date_only_year: monthOnly.length, no_date_all: all.filter((r) => !r.date).length,
  by_year_all: Object.fromEntries(byYear), published_on: Object.fromEntries(publishedOn),
  by_quarter: Object.fromEntries(byQuarter.map((q) => [q.quarter, q.records])),
  by_action_type: Object.fromEntries(byAction.map((x) => [x.action_type, x.records])),
  by_country: Object.fromEntries(byCountry.map((x) => [x.jurisdiction, x.records])),
  by_body_type: Object.fromEntries(byBody.map((x) => [x.body_type, x.records])),
  us_by_body_type: Object.fromEntries(usBody.map((x) => [x.body_type, x.records])),
  non_us_by_body_type: Object.fromEntries(nonUsBody.map((x) => [x.body_type, x.records])),
  by_stage: Object.fromEntries(byStage.map((x) => [x.stage, x.records])),
  by_finding: Object.fromEntries(count(yr, (r) => r.finding ?? '(empty)')),
  by_sanction_type: Object.fromEntries(bySanction.map((x) => [x.sanction_type, x.records])),
  respondents_named: Object.fromEntries(byRespondent.map((x) => [x.respondent_named, x.records])),
  ai_systems_named: Object.fromEntries(bySystem.map((x) => [x.ai_system_named, x.records])),
  open_matters: openRows.length, open_respondent_position: Object.fromEntries(openPos.map((x) => [x.respondent_position, x.records])),
  year_published_on: Object.fromEntries(count(yr, 'published_at')),
  year_review_state: Object.fromEntries(count(yr, (r) => `${META[r.id]?.human_review ?? 'unknown'} / ${META[r.id]?.approval_basis ?? 'unknown'} / ${META[r.id]?.evidence_class ?? 'unknown'}`)),
  all_review_state: Object.fromEntries(count(all, (r) => META[r.id]?.human_review ?? 'unknown')),
  all_respondent_position: Object.fromEntries(count(yr, positionState)),
};
fs.writeFileSync(path.join(OUT, 'numbers.json'), JSON.stringify(numbers, null, 1) + '\n');
console.log(JSON.stringify(numbers, null, 1));
