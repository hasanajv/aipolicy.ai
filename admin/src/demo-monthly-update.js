// Demo backend for Settings → Monthly update (the owner's "Run monthly update"). SAMPLE DATA ONLY: invented counts, no
// source is read and nothing is saved. A sample earlier run (started by Valon Hasanaj) shows the report; "Run monthly
// update" starts a sample run that moves one step forward each time the page reads it. Plan copied from
// api/src/jobs/monthly-update.ts (STEPS).
import { workbook } from './demo-v3.js';
import { newName } from './grouping.js';

const PHASES = {"1": "Collection from the sources", "2": "Verification re-checks", "3": "Shared layers (sources, evidence, entities)", "4": "Document change detection", "5": "Verification of published records", "6": "Deduplication", "7": "Relationships and derived proposals", "8": "Data-quality report", "9": "Coverage", "10": "Search, versions and review reconciliations", "11": "Dataset snapshots", "12": "Run report"};
const PLAN = [["law-monitor", 1, "law-and-standards", "Law & Standards: re-read the official addresses of published records and institutions, read the official legislative listings (gazettes, parliaments)", "collect"], ["law-crawl", 1, "law-and-standards", "Law & Standards: crawl the official sources of every jurisdiction (Hub sources)", "collect"], ["law-oecd", 1, "law-and-standards", "Law & Standards: import the OECD.AI and EC-OECD STIP Compass policy indexes (internal reference)", "collect"], ["register-compare", 1, "algorithm-register", "Global Algorithm Register: download every official register again and compare (compare only: nothing is written)", "collect"], ["incident-map-check", 1, "incident-map", "AI Incident Map: read the official feeds for candidate cases, re-check the source links of published cases, flag old statuses, store a snapshot", "collect"], ["enforcement-collect", 1, "enforcement", "Enforcement & Litigation Tracker: link sources, candidates from the Incident Map and Law & Standards, collect every linked source", "collect"], ["impact-assessments-collect", 1, "impact-assessments", "AI Impact Assessment Registry: link sources, candidates from the Algorithm Register, collect every linked source", "collect"], ["evaluations-collect", 1, "evaluations", "AI System Evaluation & Audit Observatory: link sources, candidates from the Algorithm Register, collect every linked source", "collect"], ["standards-collect", 1, "standards-implementation", "Standards Implementation Tracker: link sources, write the catalogue, collect every linked source", "collect"], ["accountability-collect", 1, "accountability", "AI Accountability & Remedy Observatory: link sources, candidates from official institution pages, Law & Standards and the official legal texts, propose related records", "collect"], ["registry-collect", 1, null, "Source registry: collect every source added in the registry through its connector (generic connectors)", "collect"], ["discovery", 1, null, "Source discovery: suggest new sources (official documents, robots/feeds of official sites, open-data catalogues, each country's institutions) for a person to accept", "discover"], ["ai-extraction", 1, "law-and-standards", "AI extraction of new and changed documents into proposed records", "ai"], ["law-recheck", 2, "law-and-standards", "Law & Standards: re-read the official page of every published record (a changed text becomes a new document version)", "verify"], ["ai-verification", 2, "law-and-standards", "AI assessment of verification re-checks (Verification centre)", "ai"], ["sources-sync", 3, null, "Source registry: mirror every collector's sources and reconcile the counts", "sync"], ["evidence-sync", 3, null, "Documents, passages and claims: copy the evidence retrieved into the shared tables", "sync"], ["entities-sync", 3, null, "Canonical entities: keep entities, names and mentions in step with the datasets (possible duplicates go to review)", "sync"], ["change-detect", 4, null, "Change detection: compare new document versions, find the records resting on them, suggest changes for review", "detect"], ["verification-sync", 5, null, "Verification dimensions: derive the separate checks of every published record", "verify"], ["legal-status-brief", 5, "law-and-standards", "Law & Standards: derive the brief legal status of every record (ambiguous published ones become review tasks)", "verify"], ["dedup", 6, null, "Deduplication: possible duplicate records in every dataset and among the entities, with explained scores (nothing is merged)", "dedup"], ["relationships", 7, null, "Relationships: propose typed relationships by fixed rules (a person confirms each); recompute the canonical Register systems from confirmed links", "relationships"], ["governance-derive", 7, "governance-implementation", "AI Governance Implementation Observatory: propose indicator values from the platform's published data (a researcher confirms each)", "relationships"], ["ai-classification", 7, null, "AI classification, summaries and suggestions (AI task registry)", "ai"], ["quality-report", 8, null, "Data-quality report: missing fields, invalid values, outdated records, records without sources (nothing is corrected)", "quality"], ["coverage", 9, null, "Coverage matrix and population report: sources, records and verification per jurisdiction and dataset", "coverage"], ["search-sync", 10, null, "Search index: keep the public search index in step (public records only)", "reconcile"], ["versions-sync", 10, null, "Record versions: version 1 of new records, changes made without a hook", "reconcile"], ["review-sync", 10, null, "Review list: mirror every review queue into the unified review list (so the report counts what is waiting)", "reconcile"], ["snapshots", 11, null, "Dataset snapshots: a versioned snapshot of each public dataset whose published records changed (published records only)", "snapshot"], ["report", 12, null, "Run report: per dataset, what was read, what is new and what waits for review; e-mail notice", "report"]];
const AI_NOTE = 'Uses AI: waits for the owner\u2019s "switch AI on".';
// Phase 1 (7 Dec 2026): the datasets under the names of the 8 databases (grouping.js), in their order; ids unchanged.
const DATASETS = [
  ['law-and-standards', '#/hub/verify'], ['governance-implementation', '#/governance'], ['standards-implementation', '#/observatory/standards-implementation'],
  ['algorithm-register', '#/databases', 'Compared only: the register\u2019s changes become public when a refresh is applied, so the monthly update does not apply it. A person applies it in Settings → Databases: updates.'],
  ['impact-assessments', '#/observatory/impact-assessments'], ['evaluations', '#/observatory/evaluations'],
  ['incident-map', '#/incident-map'], ['bias-registry', '#/reports', 'Nothing is collected: reports come only from people, through the website and the app. Shown for its review queue.'],
  ['enforcement', '#/observatory/enforcement'], ['accountability', '#/observatory/accountability'],
].map(([id, href, note]) => [id, `${newName(id)} (sample)`, href, note]);
// Sample figures per dataset: [tried, read, new candidates, proposed changes, duplicates, waiting for review, failures]
const SAMPLE = {
  'bias-registry': [0, 0, 0, 0, 0, 3, []], 'incident-map': [17, 15, 6, 0, 1, 9, [['im-gone-feed', 'Sample regulator feed', 'http_4xx: HTTP 404']]],
  evaluations: [2, 2, 3, 0, 0, 5, []], accountability: [4, 4, 2, 0, 0, 4, []],
  'law-and-standards': [214, 201, 4, 12, 2, 31, [['sample-gazette', 'Sample official gazette', 'robots: closed to automated reading'], ['sample-ministry', 'Sample ministry news page', 'network: timed out']]],
  enforcement: [11, 10, 5, 0, 1, 7, [['sample-court', 'Sample court portal', 'http_5xx: HTTP 503 (tried again, still failing)']]], 'standards-implementation': [1, 1, 1, 0, 0, 1, []],
  'algorithm-register': [13, 13, 21, 37, 0, 0, []], 'impact-assessments': [1, 1, 2, 0, 0, 2, []],
  'governance-implementation': [0, 0, 6, 0, 0, 6, []],
};
// Phase 4 sample: [key, name, type, how updated, sources, automatic, research run, new waiting, held, changed in 31 days, next round, failing status]
const P4_ENTRIES = [
  ['law-and-standards', 'Law & Standards', 'database', 'Collectors of the monthly update', 214, 210, 4, 31, 2, 12, 'New laws, bills and standards since the last run.', 'robots: closed to automated reading'],
  ['rules-in-practice', 'Rules in Practice', 'database', 'Collectors of the monthly update', 18, 18, 0, 7, 0, 3, 'Deadlines falling due in the next 60 days.', null],
  ['algorithm-register', 'Global Algorithm Register', 'database', 'Collectors of the monthly update (compared only)', 13, 13, 0, 0, 0, 0, 'Every official register re-downloaded.', null],
  ['evaluations', 'Evaluations & Audits', 'database', 'Collectors of the monthly update', 2, 2, 0, 5, 0, 1, 'Evaluations published since the last run; then earlier years.', null],
  ['incident-map', 'AI Incident Map', 'database', 'Collectors of the monthly update', 17, 17, 0, 9, 1, 2, 'Cases documented since the last run.', 'http_4xx: HTTP 404'],
  ['bias-registry', 'Bias Registry', 'database', 'Reports from people (no collection).', 0, 0, 0, 3, 3, 0, 'Reports come from people; nothing is researched.', null],
  ['enforcement', 'Enforcement & Litigation', 'database', 'Collectors of the monthly update', 11, 11, 0, 7, 0, 2, 'Decisions since the last run; then earlier years.', 'http_5xx: HTTP 503'],
  ['accountability', 'Accountability & Remedy', 'database', 'Collectors of the monthly update', 4, 4, 0, 4, 0, 1, 'Outcomes for the people affected since the last run.', null],
  ['where-to-turn', 'Where to turn', 'database', 'Research run; complaint pages re-read automatically for changes.', 22, 21, 1, 3, 0, 1, 'Jurisdictions with fewer than two checked routes.', null],
  ['public-procurement', 'Public AI Procurement Database', 'database', 'Research run with the written search rules (UK-2, EU-1, US-1).', 5, 0, 5, 2, 1, 0, 'Notices since the last search per portal.', null],
  ['frontier-ai-commitments', 'Frontier AI Commitments', 'observatory', 'Research run', 8, 7, 1, 4, 1, 0, 'Evidence for promises "not yet assessed".', null],
  ['policy-pipeline', 'Policy Pipeline', 'observatory', 'Derived from the databases\u2019 records', 0, 0, 0, 0, 0, 0, 'Strategies, consultations and deadlines since the last run.', null],
  ['safety-risk', 'Safety & Risk', 'observatory', 'Derived from the databases\u2019 records', 0, 0, 0, 0, 0, 0, 'Safety frameworks and risk records since the last run.', null],
  ['ai-society', 'AI & Society', 'observatory', 'Derived from the databases\u2019 records', 0, 0, 0, 0, 0, 0, 'Socioeconomic evidence published since the last run.', null],
];
const p4Pending = [
  { id: 'EN-0A1B2C3D', dataset: 'enforcement', title: 'Sample regulator decision with a fine (sample)', country: 'FR', published_at: '2026-12-01T09:00:00Z', risk: 'high', risk_rank: 0, risk_reasons: ['fine of 250,000 EUR', 'a legal outcome'], money: 250000, currency: 'EUR' },
  { id: 'PP-1A2B3C4D', dataset: 'public-procurement', title: 'Sample council contract for an AI triage tool (sample)', country: 'GB', published_at: '2026-12-02T09:00:00Z', risk: 'high', risk_rank: 10, risk_reasons: ['contract value stated'], money: 480000, currency: 'GBP' },
  { id: 'AC-2B3C4D5E', dataset: 'accountability', title: 'Sample remedy outcome after an appeal (sample)', country: 'NL', published_at: '2026-12-02T10:00:00Z', risk: 'high', risk_rank: 20, risk_reasons: ['published under decision P, not yet reviewed by a person'], money: null, currency: null },
  { id: 'WT-3C4D5E6F', dataset: 'where-to-turn', title: 'Sample data protection complaint route (sample)', country: 'IE', published_at: '2026-12-03T09:00:00Z', risk: 'medium', risk_rank: 31, risk_reasons: ['complaint page checked by the program only'], money: null, currency: null },
  { id: 'EV-4D5E6F70', dataset: 'evaluations', title: 'Sample published audit of a hiring system (sample)', country: 'US', published_at: '2026-12-03T11:00:00Z', risk: 'low', risk_rank: 65, risk_reasons: ['published under decision P, not yet reviewed by a person'], money: null, currency: null },
];
const runs = [];
let nextId = 3;
const iso = (ms) => new Date(ms).toISOString();
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function stepsFor(run, doneUpTo) {
  return PLAN.map(([key, phase, dataset, label, kind], i) => {
    const ai = kind === 'ai';
    const status = ai ? 'waiting_for_ai' : run.status === 'cancelled' && i >= doneUpTo ? 'cancelled' : i < doneUpTo ? 'succeeded' : i === doneUpTo && run.status === 'running' ? 'running' : 'pending';
    const s = SAMPLE[dataset];
    const summary = ai ? 'Waiting for the AI switch (AI is paused).' : status !== 'succeeded' ? '' : kind === 'collect' && s ? `${plural(s[0], 'source')} tried: ${s[1]} read, ${s[0] - s[1]} failed (sample).` : 'Done (sample).';
    return { seq: i + 1, key, phase, phase_label: PHASES[phase], dataset, label, kind, status, started_at: null, finished_at: null, wait_until: null, error: null,
      result: { summary, notes: ai ? [AI_NOTE] : [], sources: s && kind === 'collect' ? s[6].map(([id, name, reason]) => ({ id, name, ok: false, reason })) : [] } };
  });
}
function reportFor(run) {
  const datasets = DATASETS.map(([id, name, href, note]) => {
    const [tried, ok, cand, prop, dup, wait, fails] = SAMPLE[id];
    const failures = fails.map(([fid, fname, reason]) => ({ id: fid, name: fname, reason }));
    const summary = id === 'bias-registry' ? `no sources are read (reports come from people); ${plural(wait, 'item')} waiting for review.`
      : `${plural(tried, 'source')} tried, ${ok} read, ${tried - ok} failed; ${plural(cand, 'new candidate')}, ${plural(prop, 'proposed change')}${dup ? `; ${plural(dup, 'possible duplicate')}` : ''}; ${plural(wait, 'item')} waiting for review.`;
    return { id, name, note: note ?? null, sources: { tried, succeeded: ok, failed: tried - ok, waiting: 0, failures, not_collected: id === 'enforcement' ? [{ id: 'int-commercial-legal-databases', name: 'Commercial legal research databases', reason: 'not collected: paid access' }] : [] },
      new_candidates: cand, proposed_changes: prop, relationships_proposed: 0, duplicates: dup, awaiting_review: wait, awaiting_review_new: Math.min(wait, cand + prop),
      published_at_start: 0, published_now: 0, errors: [], steps: [], links: [{ label: 'Review list for this dataset', href: `#/review?dataset=${id}` }, { label: 'Its own screen', href }], summary };
  });
  const t = datasets.reduce((a, d) => ({ sources_tried: a.sources_tried + d.sources.tried, sources_succeeded: a.sources_succeeded + d.sources.succeeded, sources_failed: a.sources_failed + d.sources.failed,
    new_candidates: a.new_candidates + d.new_candidates, proposed_changes: a.proposed_changes + d.proposed_changes, duplicates: a.duplicates + d.duplicates, awaiting_review: a.awaiting_review + d.awaiting_review, errors: 0 }),
  { sources_tried: 0, sources_succeeded: 0, sources_failed: 0, new_candidates: 0, proposed_changes: 0, duplicates: 0, awaiting_review: 0, errors: 0 });
  const ai = PLAN.filter((p) => p[4] === 'ai').map(([key, , , label]) => ({ key, label, note: 'Waiting for the AI switch' }));
  return { run_id: run.id, status: run.status === 'cancelled' ? 'cancelled' : 'partial', generated_at: run.finished_at, requested_by: run.requested_by, started_at: run.started_at, finished_at: run.finished_at,
    published_by_this_run: 0, ai: { paused: true, waiting: ai }, totals: t, datasets, platform: { steps: [], source_suggestions: 14, errors: [] }, steps: [],
    text: [`SAMPLE DATA (demo). Monthly update #${run.id}, started by ${run.requested_by}, finished with problems.`,
      `${plural(t.sources_tried, 'source')} tried across the 8 databases: ${t.sources_succeeded} read, ${t.sources_failed} failed. ${plural(t.new_candidates, 'new candidate')} and ${plural(t.proposed_changes, 'proposed change')} were found; ${plural(t.duplicates, 'possible duplicate')} were proposed. ${plural(t.awaiting_review, 'item')} now wait for review.`,
      'Nothing was published by this update. Every new or changed item waits in its review queue for a person; the Algorithm Register was compared, not refreshed.',
      `AI is paused, so ${plural(ai.length, 'AI step')} did not run (waiting for the AI switch).`, ...datasets.map((d) => `${d.name}: ${d.summary}`)] };
}
// The owner's approval per database (migration 258): sample counts are the run's new candidates.
const GATED = ['law-and-standards', 'enforcement', 'impact-assessments', 'evaluations', 'standards-implementation', 'accountability', 'governance-implementation'];
const approvalsOf = (r) => GATED.map((dataset) => ({ dataset, waiting: r.approvals?.[dataset]?.decision === 'approved' ? 0 : SAMPLE[dataset][2], decision: r.approvals?.[dataset] ?? null,
  effect: dataset === 'law-and-standards' ? 'Approving lets the run\u2019s proposals be published; each is still decided in Verify.' : 'Approving publishes the run\u2019s items of this database that pass the publication checklist, as your approval; the rest stay in review.' }));
const shape = (r) => ({ id: r.id, status: r.status, requested_by: r.requested_by, requested_at: r.requested_at, started_at: r.started_at, finished_at: r.finished_at, cancel_requested_by: r.cancel_requested_by ?? null,
  ai_paused: true, last_tick_at: iso(Date.now() - 30_000), error: null, notice: r.finished_at ? { channel: 'log', sent: false, at: r.finished_at, reason: 'no e-mail service configured' } : null, totals: r.report?.totals ?? null });

// The sample earlier run.
{
  const t = Date.now() - 6 * 864e5;
  const r = { id: 2, status: 'partial', requested_by: 'Valon Hasanaj', requested_at: iso(t), started_at: iso(t + 40_000), finished_at: iso(t + 5.5 * 3600_000), done: PLAN.length };
  r.report = reportFor(r); runs.push(r);
  const c = { id: 1, status: 'cancelled', requested_by: 'Valon Hasanaj', requested_at: iso(t - 3 * 864e5), started_at: iso(t - 3 * 864e5 + 30_000), finished_at: iso(t - 3 * 864e5 + 600_000), done: 4, cancel_requested_by: 'Valon Hasanaj' };
  c.report = reportFor(c); runs.push(c);
}

/** One database's view of the sample runs (its database workspace, Monthly updates tab). */
export function monthlyRunsFor(dataset) {
  const gated = GATED.includes(dataset);
  return [...runs].sort((a, b) => b.id - a.id).map((r) => {
    const rep = r.report?.datasets.find((x) => x.id === dataset) ?? null;
    const finished = ['partial', 'completed', 'cancelled', 'failed'].includes(r.status);
    const a = gated ? approvalsOf(r).find((x) => x.dataset === dataset) : null;
    return { id: r.id, status: r.status, requested_by: r.requested_by, requested_at: r.requested_at, finished_at: r.finished_at, finished,
      report: rep ? { summary: rep.summary, sources: rep.sources, new_candidates: rep.new_candidates, proposed_changes: rep.proposed_changes, duplicates: rep.duplicates, awaiting_review: rep.awaiting_review, published_now: 0, errors: [], links: rep.links } : null,
      approval: a ? { waiting: a.waiting, decision: a.decision, effect: a.effect } : null,
      waiting_ids: gated && finished && a?.decision?.decision !== 'approved' ? Array.from({ length: Math.min(a.waiting, 5) }, (_, i) => `SAMPLE-${r.id}-${i + 1}`) : [], link: `#/monthly-update/${r.id}` };
  });
}
export const MONTHLY_GATED = GATED;

export function monthlyUpdateDemo({ method, seg, me, can, ok, bad, log, body }) {
  if (seg[0] !== 'monthly-update') return null;
  if (!can('automation')) return bad(403, 'not_allowed');
  const open = runs.find((r) => ['queued', 'running', 'cancelling'].includes(r.status));
  if (!seg[1] && method === 'GET') return ok({ gate: { key: 'automation.collectors_only_via_monthly_update', on: true, where: '#/config' }, ai: { paused: true },
    worker: { last_tick_at: iso(Date.now() - 30_000), job: 'monthly-update', paused: false },
    plan: PLAN.map(([key, phase, dataset, label, kind], i) => ({ seq: i + 1, key, phase, phase_label: PHASES[phase], dataset, label, kind, ai: kind === 'ai' ? AI_NOTE : null })),
    open: open ? shape(open) : null, runs: [...runs].sort((a, b) => b.id - a.id).map(shape),
    rules: ['Nothing is published: new and changed items go to the review queues of their datasets.', 'AI steps are not run while AI is paused; they are listed as waiting for the AI switch.',
      'The Algorithm Register is compared, not refreshed: apply its refresh in Databases: updates.', 'One update at a time; it continues after a restart of the worker. (Demo: sample data.)'] });
  if (seg[1] === 'start' && method === 'POST') {
    if (open) return ok({ created: false, run: shape(open), message: `Monthly update #${open.id} is already ${open.status}.` });
    const r = { id: nextId++, status: 'running', requested_by: me.name, requested_at: iso(Date.now()), started_at: iso(Date.now()), finished_at: null, done: 0 };
    runs.push(r); log('started the monthly update', `run ${r.id}`);
    return ok({ created: true, run: shape(r), message: 'The monthly update is queued; the worker starts it within a minute. (Demo: it moves one step each time the page reads it.)' }, 201);
  }
  // Phase 4 (7 Dec 2026): the 14 datasets, "Published, awaiting your review" and the monthly series. SAMPLE DATA ONLY.
  if (seg[1] === 'datasets' && method === 'GET') return ok({ items: P4_ENTRIES.map(([key, name, type, method, total, auto, research, wait, held, changed, next, failing]) => ({ key, name: `${name} (sample)`, type, members: [key], method, steps: [],
    sources: { total, automatic: auto, research_run: research, failing: failing ? [{ id: `sample-${key}`, name: 'Sample source', last_status: failing, failures: 2 }] : [], names: [] },
    new_awaiting_review: wait, held, changed_last_31_days: changed, next_round: next })), count: P4_ENTRIES.length });
  if (seg[1] === 'review' && !seg[2] && method === 'GET') return ok({ items: p4Pending, left: p4Pending.length, per_dataset: {}, can_decide: me.accountRole === 'super_admin',
    own_screens: [{ dataset: 'law-and-standards', label: 'Law & Standards', href: '#/hub/law-review', awaiting_review: 31 }, { dataset: 'incident-map', label: 'Incident Map', href: '#/incident-map/cases', awaiting_review: 9 }, { dataset: 'algorithm-register', label: 'Algorithm Register', href: '#/hub/register', awaiting_review: 0 }],
    rules: ['For information: these records are public under an owner decision (P or Q: the independent check passed) and carry the label "not yet reviewed by a person". Nothing here waits for you (owner decision 17 of 8 Dec 2026); records still undecided go to the independent judges.', 'Sorted by risk: money and legal outcomes first.', 'If you want to, Accept marks a record reviewed by a person (it may then show as Verified); Reject unpublishes it and keeps it, with your reason.', 'Demo: sample records, nothing is saved.'] });
  if (seg[1] === 'review' && seg[2] && seg[3] && method === 'POST') {
    if (me.accountRole !== 'super_admin') return bad(403, 'owner_only');
    const i = p4Pending.findIndex((x) => x.id === decodeURIComponent(seg[2]));
    if (i < 0) return bad(404, 'not_found');
    if (seg[3] === 'reject' && !(body?.reason ?? '').trim()) return bad(400, 'reason_required');
    log(`monthly review: ${seg[3]}`, p4Pending[i].id); p4Pending.splice(i, 1);
    return ok({ ok: true });
  }
  if (seg[1] === 'series' && method === 'GET') return ok({ items: P4_ENTRIES.filter((e) => e[0] !== 'bias-registry').map(([key, name, type], i) => ({ key, name: `${name} (sample)`, type, not_counted: [],
    measures: [{ measure: 'records', kind: 'b', kind_label: 'What our record shows each month', label: type === 'observatory' ? 'Published records, per tracker' : 'Published records', this_month: 40 + i * 7, last_month: 36 + i * 6, per_currency: null, months: 1 },
      ...(type === 'database' ? [{ measure: 'events', kind: 'a', kind_label: 'When it happened', label: 'Records by the date of the event', this_month: (i % 4) + 1, last_month: (i % 3) + 1, per_currency: null, months: 2 }] : [])] })) });
  const r = runs.find((x) => String(x.id) === seg[2]);
  if (seg[1] !== 'runs' || !r) return bad(404, 'not_found');
  if (seg[3] === 'cancel' && method === 'POST') {
    if (!['queued', 'running'].includes(r.status)) return bad(409, 'conflict');
    Object.assign(r, { status: 'cancelled', finished_at: iso(Date.now()), cancel_requested_by: me.name }); r.report = reportFor(r); log('cancelled the monthly update', `run ${r.id}`);
    return ok({ ok: true, run: shape(r), message: 'Cancelling: queued work is cancelled now; a step that is working stops at its next source.' });
  }
  if (seg[3] === 'report.xlsx') return (async () => {
    const rep = r.report ?? reportFor(r);
    const blob = await workbook(`aipolicy monthly update #${r.id} (demo)`, rep.text, [
      { name: 'Datasets', columns: [['Dataset', 'name', 44], ['Sources tried', 'tried'], ['Read', 'ok'], ['New candidates', 'cand'], ['Proposed changes', 'prop'], ['Possible duplicates', 'dup'], ['Waiting for review', 'wait'], ['Summary', 'summary', 90]],
        rows: rep.datasets.map((d) => ({ name: d.name, tried: d.sources.tried, ok: d.sources.succeeded, cand: d.new_candidates, prop: d.proposed_changes, dup: d.duplicates, wait: d.awaiting_review, summary: d.summary })) },
      { name: 'Source failures', columns: [['Dataset', 'dataset', 40], ['Source', 'name', 50], ['Reason', 'reason', 80]], rows: rep.datasets.flatMap((d) => d.sources.failures.map((f) => ({ dataset: d.name, ...f }))) },
    ]);
    return { ok: true, status: 200, blob, name: `aipolicy-monthly-update-${r.id}-demo.xlsx` };
  })();
  if (!seg[3] && method === 'GET') {
    if (r.status === 'running') {
      r.done++;
      while (r.done < PLAN.length && PLAN[r.done][4] === 'ai') r.done++;
      if (r.done >= PLAN.length) { Object.assign(r, { status: 'partial', finished_at: iso(Date.now()) }); r.report = reportFor(r); }
    }
    const steps = stepsFor(r, r.done);
    const current = steps.filter((s) => ['running'].includes(s.status)).map((s) => ({ key: s.key, label: s.label, status: s.status, summary: null }));
    return ok({ run: shape(r), progress: { done: steps.filter((s) => !['pending', 'running', 'queued'].includes(s.status)).length, total: steps.length, current }, steps, report: r.report ?? null,
      approvals: approvalsOf(r), can_approve: me.accountRole === 'super_admin' });
  }
  if (seg[3] === 'approvals' && seg[4] && method === 'POST') {
    const a = approvalsOf(r).find((x) => x.dataset === seg[4]);
    if (!a) return bad(400, 'not_gated');
    if (!['completed', 'partial', 'failed', 'cancelled'].includes(r.status)) return bad(409, 'run_open');
    const approve = body?.decision === 'approve';
    const outcome = { items: a.waiting, published: approve && seg[4] !== 'law-and-standards' ? Array.from({ length: a.waiting }, (_, i) => `SAMPLE-${i + 1}`) : [], left_in_review: [], released: approve && seg[4] === 'law-and-standards' ? a.waiting : 0 };
    (r.approvals ??= {})[seg[4]] = { dataset: seg[4], decision: approve ? 'approved' : 'declined', staff_name: me.name, staff_role: me.role, note: body?.note || null, outcome, decided_at: iso(Date.now()) };
    log(approve ? 'approved the monthly update for a database' : 'declined the monthly update for a database', `run ${r.id}: ${seg[4]}`);
    return ok({ ok: true, outcome, approvals: approvalsOf(r) });
  }
  return bad(404, 'not_found');
}
