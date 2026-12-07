// Demo backend for M6.3 dataset workspaces, M6.4 source health and M6.5 universal admin search with saved searches.
// SAMPLE DATA ONLY: every dataset figure, source, record and title below is invented for the demo build and marked
// "(demo)" or "Sample"; nothing is fetched, saved or sent. Real data come from /admin/api/workspaces, /source-health
// and /search.
import { newName } from './grouping.js';

const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const STATES = ['draft', 'in_review', 'published', 'unpublished', 'withdrawn', 'archived'];
const STATE_LABEL = { draft: 'Draft', in_review: 'In review', published: 'Published', unpublished: 'Unpublished', withdrawn: 'Withdrawn', archived: 'Archived' };

// [id, name, area, kind, records, published, review, high, overdue, sources, failing, errors, warnings, duplicates, records link]
const DS = [
  ['incident-map', 'AI Incident Map', 'incidents', 'database', 40, 36, 4, 1, 1, 8, 1, 0, 12, 1, '#/incident-map/cases'],
  ['law-and-standards', 'Global AI Law & Standards Database', 'hub', 'database', 120, 110, 14, 3, 2, 30, 0, 2, 0, 0, '#/hub/records'],
  ['algorithm-register', 'Global Algorithm Register', 'hub', 'database', 900, 900, 0, 0, 0, 12, 0, 0, 0, 3, '#/hub/register'],
  ['enforcement', 'AI Enforcement & Litigation Tracker', 'observatories', 'observatory', 25, 4, 21, 21, 0, 10, 0, 40, 0, 0, '#/observatory/enforcement'],
  ['impact-assessments', 'AI Impact Assessment Registry', 'observatories', 'observatory', 18, 0, 18, 18, 0, 5, 0, 30, 0, 0, '#/observatory/impact-assessments'],
  ['evaluations', 'AI System Evaluation & Audit Observatory', 'observatories', 'observatory', 6, 0, 6, 6, 0, 4, 0, 9, 0, 0, '#/observatory/evaluations'],
  ['standards-implementation', 'AI Standards Implementation Observatory', 'observatories', 'observatory', 3, 0, 3, 3, 0, 3, 0, 0, 0, 0, '#/observatory/standards-implementation'],
  ['accountability', 'AI Accountability & Remedy Observatory', 'observatories', 'observatory', 8, 0, 8, 8, 0, 3, 0, 11, 0, 0, '#/observatory/accountability'],
  ['governance-implementation', 'AI Governance Implementation Observatory', 'observatories', 'observatory', 12, 2, 0, 0, 0, 0, 0, 0, 0, 0, '#/governance'],
  // aipolicy 2.0 observatory datasets (admin UX review, 2 Dec 2026: their Overview said "not part of your role, or the
  // dataset does not exist" in the demo). Sample counts, in line with demo-db-workspace.js.
  ...[['ai-models', 'AI Models', 3, 2], ['research-publications', 'Research Publications', 5, 3], ['observatory-developments', 'Field Developments', 4, 2], ['safety-commitments', 'Safety Commitments', 3, 2],
    ['safety-frameworks', 'Safety Frameworks', 2, 1], ['strategic-measures', 'Strategic Measures', 2, 1], ['ai-risk-register', 'AI Risk Register', 4, 2], ['ai-security-incidents', 'AI Security Incidents & Attacks', 3, 2],
    ['ai-risk-assessments', 'AI Risk Assessments by Governments', 2, 1], ['socioeconomic-evidence', 'AI Socioeconomic Evidence', 3, 1], ['socioeconomic-indicators', 'AI Socioeconomic Indicators', 3, 1], ['public-opinion-ai', 'Public Opinion on AI', 3, 2]]
    .map(([id, name, tasks, sources]) => [id, name, 'observatories', 'observatory', tasks, 0, tasks, 0, 0, sources, 0, 0, 0, 0, `#/observatory/${id}`]),
].map(([id, name, area, kind, total, published, tasks, high, overdue, registered, failing, errors, warnings, duplicates, records]) =>
  ({ id, name: `${newName(id, name)} (demo)`, area, kind, total, published, tasks, high, overdue, registered, failing, errors, warnings, duplicates, records }));

const listItem = (d) => ({ id: d.id, name: d.name, kind: d.kind, status: 'in_development', public: d.id !== 'governance-implementation', records: { total: d.total, published: d.published },
  review: { tasks: d.tasks, high: d.high, overdue: d.overdue }, sources: { registered: d.registered, failing: d.failing }, last_success_at: d.registered ? ago(30) : null,
  quality: { errors: d.errors, warnings: d.warnings }, duplicates: d.duplicates, link: `#/workspaces/${d.id}` });

function detail(d, canCoverage) {
  const draft = d.total - d.published - Math.min(d.tasks, d.total - d.published);
  const by = { draft: Math.max(0, draft), in_review: Math.min(d.tasks, d.total - d.published), published: d.published, unpublished: 0, withdrawn: 0, archived: 0 };
  return {
    dataset: { id: d.id, name: d.name, kind: d.kind, status: 'in_development', public: d.id !== 'governance-implementation', update_frequency: 'monthly (sample)' },
    records: { total: d.total, published: d.published, by_pub_state: STATES.map((s) => ({ state: s, label: STATE_LABEL[s], n: by[s] })),
      by_native_state: STATES.filter((s) => by[s]).map((s) => ({ type: 'sample_records', label: 'sample_records', state: s, n: by[s] })), note: 'Sample figures (demo).' },
    review: { tasks: d.tasks, high: d.high, overdue: d.overdue, queues: d.tasks ? [{ queue: `${d.id}_sample`, label: `${d.name}: records in review (sample)`, tasks: d.tasks, items: d.tasks, high: d.high, overdue: d.overdue, deferred: 0, mine: 0, oldest: ago(200), link: `#/review?dataset=${d.id}` }] : [] },
    collection: { sources_registered: d.registered, sources_enabled: Math.max(0, d.registered - 1), sources_not_collected: d.registered ? 1 : 0, sources_failing: d.failing, last_attempt_at: d.registered ? ago(5) : null,
      last_success_at: d.registered ? ago(30) : null, attempts_30d: d.registered * 4, attempts_ok_30d: d.registered * 4 - d.failing * 3, success_rate_30d: d.registered ? (d.registered * 4 - d.failing * 3) / (d.registered * 4) : null,
      last_collection_attempt_at: d.registered ? ago(5) : null, last_collection_ok_at: d.registered ? ago(30) : null },
    jobs: [{ kind: 'worker', name: `${d.id}-collect`, label: `${d.name}: collect the linked sources (sample job)`, schedule: 'Once a week (sample)', last_status: 'succeeded', last_run_at: ago(30), last_success_at: ago(30), link: '#/jobs' }],
    quality: { run: { id: 1, finished_at: ago(20) }, records_with_findings: Math.ceil((d.errors + d.warnings) / 3), errors: d.errors, warnings: d.warnings, info: 0,
      by_check: [...(d.errors ? [{ check_id: 'missing_required', severity: 'error', n: d.errors }] : []), ...(d.warnings ? [{ check_id: 'outdated', severity: 'warning', n: d.warnings }] : [])] },
    duplicates: { open_pairs: d.duplicates, high: d.duplicates ? 1 : 0, medium: Math.max(0, d.duplicates - 1), low: 0, register_flags: d.id === 'algorithm-register' ? 0 : null },
    coverage: canCoverage ? { restricted: false, day: new Date().toISOString().slice(0, 10), figures: { records_collected: d.total, published: d.published, awaiting_review: d.tasks, sources_identified: d.registered, sources_registered: d.registered,
      sources_collected: Math.max(0, d.registered - 2), countries_covered: Math.min(12, d.total), countries_no_records_yet: 199 - Math.min(12, d.total), countries_with_primary_source_coverage: Math.min(5, d.total) },
      known_gaps: ['Sample gap: jurisdictions without records yet (this is not evidence of no activity) (demo).'] } : { restricted: true, note: 'The coverage report is for administrators (area “Coverage”).' },
    links: { queue: `#/review?dataset=${d.id}`, records: d.records, sources: `#/sources?dataset=${d.id}`, source_health: `#/source-health?dataset=${d.id}`, quality: '#/data-quality', duplicates: '#/duplicates', coverage: canCoverage ? '#/coverage' : null,
      methodology: null, public_page: null, exports: [{ label: 'Published records (CSV, reader account) — sample address', href: `/v1/${d.id}/export.csv`, kind: 'public' }] },
    activity: [{ at: ago(3), subject_id: 'SAMPLE-1', title: 'Sample record (demo)', action: 'edited', actor: 'Demo editor', note: null }, { at: ago(26), subject_id: 'SAMPLE-2', title: 'Sample candidate (demo)', action: 'created by a collector', actor: 'system', note: null }],
    generated_at: new Date().toISOString(),
  };
}

const HEALTH = { failing: 'Failing', waiting_for_key: 'Waiting for a key or account', never: 'No success yet', overdue: 'Overdue', ok: 'Healthy', not_collected: 'Not collected', manual: 'Read by a person', off: 'Switched off' };
const NA = { state: 'not_applicable', label: 'No run-level breaker: each collection is its own queue job (demo).' };
// [id, name, country, datasets, health, attempts, ok, consecutive, reason]
const SOURCES = [
  ['sample-regulator-feed', 'Sample regulator feed (demo)', 'NL', ['incident-map', 'enforcement'], 'failing', 4, 1, 3, null],
  ['sample-key-protected-api', 'Sample key-protected data API (demo)', 'US', ['enforcement'], 'waiting_for_key', 0, 0, 0, 'Waiting for the sample portal key (Settings → Configuration → Secrets); nothing is requested until it is stored (demo).'],
  ['sample-open-data-portal', 'Sample open-data portal (demo)', 'FR', ['algorithm-register'], 'ok', 4, 4, 0, null],
  ['sample-gazette', 'Sample official gazette (demo)', 'DE', ['law-and-standards'], 'never', 1, 0, 0, null],
  ['sample-paid-database', 'Sample commercial database (demo)', 'INT', ['enforcement'], 'not_collected', 0, 0, 0, 'Not collected: paid access (demo).'],
  ['sample-court-portal', 'Sample court portal (demo)', 'GB', ['enforcement'], 'not_collected', 0, 0, 0, 'Not collected: robots.txt refuses automated requests (demo).'],
  ['sample-ministry-page', 'Sample ministry page read by a person (demo)', 'CH', ['law-and-standards'], 'manual', 0, 0, 0, 'Read by a person (collection: manual) (demo).'],
  // admin UX review (2 Dec 2026): every database's Sources tab shows at least one sample source in the demo
  ['sample-audit-repository', 'Sample public audit and assessment repository (demo)', 'INT', ['evaluations', 'accountability', 'impact-assessments', 'standards-implementation', 'governance-implementation'], 'ok', 4, 4, 0, null],
  ['sample-research-index', 'Sample open research index (demo)', 'INT', ['research-publications', 'socioeconomic-evidence', 'ai-research-observatory', 'ai-socioeconomic-observatory'], 'ok', 30, 29, 0, null],
  ['sample-developer-pages', 'Sample developer announcements and safety pages (demo)', 'INT', ['ai-models', 'safety-commitments', 'safety-frameworks', 'frontier-ai-observatory', 'ai-safety-observatory', 'observatory-developments'], 'ok', 12, 12, 0, null],
  ['sample-government-portal', 'Sample government strategy and risk-assessment portal (demo)', 'INT', ['strategic-measures', 'ai-risk-register', 'ai-risk-assessments', 'ai-security-incidents', 'ai-risk-observatory', 'ai-geopolitics-observatory'], 'ok', 4, 4, 0, null],
  ['sample-statistics-office', 'Sample statistics office and survey archive (demo)', 'INT', ['socioeconomic-indicators', 'public-opinion-ai'], 'never', 1, 0, 0, null],
].map(([id, name, country, datasets, health, n, okN, cons, reason]) => ({ id, name, country, datasets, health, health_label: HEALTH[health], attempts_30d: n, ok_30d: okN, success_rate_30d: n ? okN / n : null, consecutive_failures: cons,
  last_attempt_at: n ? ago(6) : null, last_success_at: okN ? ago(health === 'failing' ? 90 : 7) : null, last_error: health === 'failing' ? 'Sample error: HTTP 503 (demo)' : null, reliability: n ? okN / n : null,
  robots: { state: reason?.includes('robots') ? 'refused' : 'recorded', note: 'Sample robots.txt note (demo)' }, terms: { state: 'recorded', note: 'Sample terms note (demo)' }, licence: { state: 'recorded', licence: 'CC-BY-4.0' },
  key: { state: health === 'waiting_for_key' ? 'missing' : 'not_needed', name: null, label: null }, breaker: NA, not_collected_reason: reason, link: `#/sources/${id}` }));

function sourceHealth(q) {
  let items = SOURCES.filter((s) => (!q.dataset || s.datasets.includes(q.dataset)) && (!q.health || s.health === q.health) && (q.key !== 'waiting' || s.health === 'waiting_for_key')
    && (!q.q || s.name.toLowerCase().includes(q.q.toLowerCase())));
  const summary = Object.fromEntries(Object.keys(HEALTH).map((k) => [k, SOURCES.filter((s) => s.health === k).length]));
  const datasets = [...new Set(SOURCES.flatMap((s) => s.datasets))].map((d) => { const xs = SOURCES.filter((s) => s.datasets.includes(d)); const n = xs.reduce((a, s) => a + s.attempts_30d, 0), okN = xs.reduce((a, s) => a + s.ok_30d, 0);
    return { dataset: d, name: `${DS.find((x) => x.id === d)?.name ?? d}`, sources: xs.length, ok: xs.filter((s) => s.health === 'ok').length, failing: xs.filter((s) => s.health === 'failing').length, never: xs.filter((s) => s.health === 'never').length,
      overdue: 0, waiting_for_key: xs.filter((s) => s.health === 'waiting_for_key').length, not_collected: xs.filter((s) => s.health === 'not_collected').length, attempts_30d: n, ok_30d: okN, success_rate_30d: n ? okN / n : null,
      last_attempt_at: ago(6), last_success_at: ago(7), breaker: 'not_applicable', link: `#/source-health?dataset=${d}` }; });
  return { items, total: items.length, page: 1, pageSize: 50, summary, datasets, states: HEALTH, keys: [{ name: 'sample_key', label: 'Sample portal key (demo)', available: false }],
    network: { rule: 'A run that cannot reach more than 30 % of at least 3 distinct hosts is treated as a network outage: it writes nothing about links and keeps the previous statuses.', runs: [] }, generated_at: new Date().toISOString() };
}

const SCOPES = [['published', 'Published (search index)', 'dashboard'], ['records', 'Records not public', 'observatories'], ['entities', 'Entities', 'sources'], ['sources', 'Sources', 'sources'],
  ['tasks', 'Review tasks', 'dashboard'], ['changes', 'Change suggestions', 'sources'], ['documents', 'Documents (title and metadata)', 'sources'], ['news', 'aipolicy News articles (every state)', 'news']];
const HITS = [
  ['published', 'record', 'Law & Standards record', 'SAMPLE-LAW-1', 'Sample national AI act (demo)', 'published', '#/hub/records'],
  ['published', 'incident', 'Incident Map case', 'IM-SAMPLE1', 'Sample case: automated benefit decisions (demo)', 'published', '#/incident-map/cases'],
  ['records', 'obs_records', 'Enforcement action', 'EN-SAMPLE01', 'Sample regulator investigation of an AI system (demo)', 'candidate', '#/observatory/enforcement'],
  ['entities', 'ORG', 'Entity (organisation)', 'E-ORG-SAMPLE', 'Sample data protection authority (demo)', 'active', '#/entities'],
  ['sources', 'source', 'Source', 'sample-regulator-feed', 'Sample regulator feed (demo)', 'on', '#/sources/sample-regulator-feed'],
  ['tasks', 'task', 'Review task', '1', 'Sample record awaiting review (demo)', 'open', '#/review'],
  ['documents', 'document', 'Document', 'sample-doc', 'Sample decision (PDF) (demo)', 'retrieved', '#/evidence'],
  ['news', 'news', 'News article', '1', 'Sample news draft (demo)', 'draft', '#/aipolicy-news/articles'],
];
const saved = [{ id: 1, name: 'Sample: open enforcement candidates (demo)', query: { q: 'investigation', scopes: ['records'], dataset: null }, created_at: ago(72), last_used_at: ago(5) }];
let nextId = 2;

export function workspacesDemo({ method, seg, q, body, can, caps, ok, bad, log }) {
  // Record counts per dataset for the menu's 8 + 4 entries (Phase 1, 7 Dec 2026): reviewed / published awaiting review /
  // held for review. SAMPLE FIGURES derived from the sample datasets above; the Bias Registry's are all held (decision P).
  if (seg[0] === 'grouping' && seg[1] === 'counts' && method === 'GET') {
    const items = Object.fromEntries(DS.filter((d) => can(d.area)).map((d) => {
      const awaiting = d.id === 'bias-registry' ? 0 : Math.ceil(d.tasks / 2);
      return [d.id, { reviewed: d.published, awaiting_review: awaiting, held: d.tasks - awaiting }];
    }));
    return ok({ items, note: 'Sample figures (demo).', generated_at: new Date().toISOString() });
  }
  if (seg[0] === 'workspaces') {
    if (!can('datasets')) return bad(403, 'not_allowed');
    const visible = DS.filter((d) => can(d.area));
    if (!seg[1]) return ok({ items: visible.map(listItem), generated_at: new Date().toISOString() });
    const d = visible.find((x) => x.id === seg[1]);
    return d ? ok(detail(d, can('coverage'))) : bad(404, 'not_found');
  }
  if (seg[0] === 'source-health') { if (!can('sources')) return bad(403, 'not_allowed'); return ok(sourceHealth(q)); }
  if (seg[0] === 'search') {
    const canSave = (caps ?? []).includes('dashboard:edit');
    const available = SCOPES.filter(([, , a]) => can(a)).map(([id, label]) => ({ id, label }));
    if (seg[1] === 'saved') {
      if (method === 'GET') return ok({ items: saved, max: 50, can_save: canSave });
      if (!canSave) return bad(403, 'not_allowed');
      if (method === 'POST') { if (!body?.name || !body?.q) return bad(400, 'invalid'); saved.push({ id: nextId++, name: body.name, query: { q: body.q, scopes: body.scopes ?? [], dataset: null }, created_at: new Date().toISOString(), last_used_at: null }); log('saved a search (demo)'); return ok({ ok: true }); }
      if (method === 'DELETE') { const i = saved.findIndex((s) => s.id === Number(seg[2])); if (i < 0) return bad(404, 'not_found'); saved.splice(i, 1); log('deleted a saved search (demo)'); return ok({ ok: true }); }
    }
    let text = q.q ?? '', scopes = (q.scopes ?? '').split(',').filter(Boolean);
    if (q.saved) { const s = saved.find((x) => x.id === Number(q.saved)); if (!s) return bad(404, 'not_found'); s.last_used_at = new Date().toISOString(); text = s.query.q; scopes = s.query.scopes; }
    const use = available.filter((s) => !scopes.length || scopes.includes(s.id));
    if (text.trim().length < 2) return ok({ q: text, scopes: use.map((s) => s.id), total: 0, groups: [], available });
    const groups = use.map((s) => { const items = HITS.filter((h) => h[0] === s.id).map(([scope, type, type_label, id, title, state, link]) => ({ scope, type, type_label, id, title, detail: `Sample result for “${text}” (demo)`, state, dataset: null, link, date: null }));
      return { scope: s.id, label: s.label, count: items.length, items }; });
    return ok({ q: text, scopes: use.map((s) => s.id), dataset: null, total: groups.reduce((a, g) => a + g.count, 0), groups, available });
  }
  return null;
}
