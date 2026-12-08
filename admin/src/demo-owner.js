// Demo backend for the owner's screens of 25 Nov 2026: each database's Approvals, Updates ("Run an update now"),
// Rejected & withdrawn; Home "Today"; the Platform map; the Research Assistant's "Data it uses"; App versions.
// SAMPLE DATA ONLY: every title below is invented and marked "(sample)"; nothing is fetched, saved, published or sent,
// and reloading resets everything. No real person or organisation appears.
import { monthlyRunsFor, MONTHLY_GATED } from './demo-monthly-update.js';
import { draftReady } from './demo-weekly.js';
import { newName } from './grouping.js';

const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const NAMES = { 'incident-map': 'AI Incident Map', 'law-and-standards': 'Law & Standards', 'algorithm-register': 'Algorithm Register', enforcement: 'Enforcement & Litigation', 'impact-assessments': 'Impact Assessments',
  evaluations: 'Evaluations', 'standards-implementation': 'Standards Implementation', accountability: 'Accountability & Remedy', 'governance-implementation': 'Governance Implementation', 'bias-registry': 'Bias Registry',
  'ai-models': 'AI Models', 'research-publications': 'Research Publications', 'frontier-ai-observatory': 'Frontier AI & Models', 'ai-safety-observatory': 'AI Safety & Alignment', 'ai-risk-observatory': 'AI Risk Intelligence',
  'ai-geopolitics-observatory': 'AI Geopolitics & Strategy', 'ai-socioeconomic-observatory': 'AI Socioeconomic Impact', 'ai-research-observatory': 'AI Research Intelligence',
  // the observatories' step-2 tracker databases (admin UX review, 2 Dec 2026: their Approvals, Updates and Rejected tabs
  // answered "could not load" in the demo)
  'observatory-developments': 'Field Developments', 'safety-commitments': 'Safety Commitments', 'safety-frameworks': 'Safety Frameworks', 'strategic-measures': 'Strategic Measures',
  'ai-risk-register': 'AI Risk Register', 'ai-security-incidents': 'AI Security Incidents', 'ai-risk-assessments': 'AI Risk Assessments', 'socioeconomic-evidence': 'Socioeconomic Evidence',
  'socioeconomic-indicators': 'Socioeconomic Indicators', 'public-opinion-ai': 'Public Opinion on AI',
  // final review 8 Dec 2026: the three databases of Phase 2 had no Approvals or Rejected list in the demo ("could not load")
  'where-to-turn': 'Where to turn', 'commitments-tracker': 'Commitments Tracker', 'public-procurement': 'Public AI Procurement Database' };
// Phase 1 (7 Dec 2026): the names of the 8 databases and 4 observatories (grouping.js); ids unchanged.
for (const k of Object.keys(NAMES)) NAMES[k] = newName(k, NAMES[k]);
const AREA = { 'incident-map': 'incidents', 'law-and-standards': 'hub', 'algorithm-register': 'hub', 'bias-registry': 'reports' };
const areaOf = (id) => AREA[id] ?? 'observatories';
const OBS = ['enforcement', 'impact-assessments', 'evaluations', 'standards-implementation', 'accountability'];
/** Owner decision 17 (8 Dec 2026): what the independent judges decide is information on Home, never "waiting for you". */
const JUDGES = 'the independent judges decide these (owner decision 17); nothing waits for you';
const CC = ['FR', 'DE', 'NL', 'GB', 'ES', 'IT', 'SE', 'CA', 'BR', 'AU'];

// ---------------------------------------------------------------- the approvals and the rejected items of each database
const state = {};
function seed(id) {
  if (state[id]) return state[id];
  const items = [], rejected = [];
  const n = id.length % 3;
  const link = (rid) => (OBS.includes(id) ? `#/observatory/${id}/record/${rid}` : id === 'governance-implementation' ? `#/governance?observation=${rid}` : id === 'law-and-standards' ? `#/hub/verify/${rid}` : `#/db/${id}`);
  const pre = id === 'governance-implementation' ? 'OBS-' : id === 'law-and-standards' ? 'PROP-' : 'S';
  if (MONTHLY_GATED.includes(id)) for (let i = 1; i <= 3 + n; i++) items.push({ kind: 'update', id: `${pre}2-${i}`, title: `Sample ${NAMES[id]} record ${i} found by update #2 (sample)`, country: CC[i % CC.length], state: 'candidate', created_at: ago(20 + i), source: 'update #2', run_id: 2, run_finished: true, link: link(`${pre}2-${i}`), edit_link: link(`${pre}2-${i}`), ...(id === 'law-and-standards' ? { approve_in: 'verify' } : {}) });
  if (OBS.includes(id) || id === 'governance-implementation') {
    items.push({ kind: 'held', id: `${pre}H-1`, title: `Sample record held by the source check (sample)`, country: 'NL', state: 'candidate', created_at: ago(30 * 24), source: 'independent source check 2026-11-24', reason: 'independent source check 2026-11-24: the source could not be opened (sample)', hold_id: 1, link: link(`${pre}H-1`) });
    items.push({ kind: 'review', id: `${pre}R-1`, title: `Sample record sent to review by an editor (sample)`, country: 'SE', state: 'in review', created_at: ago(50), source: 'added by hand', link: link(`${pre}R-1`), edit_link: link(`${pre}R-1`) });
  }
  if (id === 'incident-map') {
    items.push({ kind: 'review', id: 'candidate:1', title: 'Sample feed item: regulator fines a company over an automated decision (sample)', state: 'new from a feed', created_at: ago(6), source: 'Sample feed', link: '#/incident-map/candidates', edit_link: '#/incident-map/candidates', approve_in: 'screen' });
    items.push({ kind: 'review', id: 'IM-SAMPLE', title: 'Sample case in review (sample)', country: 'GB', state: 'in review', created_at: ago(30), source: 'case', link: '#/incident-map/cases', edit_link: '#/incident-map/cases', approve_in: 'screen' });
  }
  if (id === 'algorithm-register') {
    items.push({ kind: 'review', id: 'register-refresh', title: 'Apply the refresh of the official registers (compared by the last update)', state: 'waiting for a person', created_at: null, source: 'sample register comparison', link: '#/databases', edit_link: '#/databases', approve_in: 'screen' });
    items.push({ kind: 'review', id: 'register-codes', title: 'Codes assigned by the keyword rules, to check', state: 'to check', created_at: null, source: 'keyword rules', link: '#/hub/register-codes', edit_link: '#/hub/register-codes', approve_in: 'screen' });
  }
  if (id !== 'algorithm-register') items.push({ kind: 'correction', id: '1', title: `Sample correction request about a ${NAMES[id]} record (sample)`, state: 'received', created_at: ago(12), source: 'correction request', link: '#/corrections', edit_link: '#/corrections', approve_in: 'screen' });
  rejected.push({ id: `${pre}X-1`, title: 'Sample record rejected: not about an AI system (sample)', country: 'DE', kind: 'rejected', reason: 'Not about an AI system (sample reason).', at: ago(72), link: link(`${pre}X-1`), reopen: OBS.includes(id) });
  rejected.push({ id: `${pre}X-2`, title: 'Sample record taken off the public site (sample)', country: 'FR', kind: 'withdrawn', reason: 'The official decision was annulled on appeal (sample reason).', at: ago(200), link: link(`${pre}X-2`), reopen: OBS.includes(id) });
  return (state[id] = { items, rejected });
}

// ---------------------------------------------------------------- a per-database update run that moves on as it is read
let ownRun = null;
const runProgress = () => { if (!ownRun) return null; ownRun.done = Math.min(ownRun.total, ownRun.done + 4); if (ownRun.done >= ownRun.total && !ownRun.finished_at) ownRun.finished_at = new Date().toISOString(); return ownRun; };

// ---------------------------------------------------------------- app versions (one clearly sample version)
const releases = [
  { id: 2, version: '0.9.0-sample', notes: 'Sample notes (demo): this version does not exist. It shows how a version, what changed and its opens appear.', platform: '', status: 'current', filename: null, mime: null, bytes: null, sha256: null, file_url: 'https://app.example.org/', downloads: 17, created_by: 'Valon Hasanaj', created_at: ago(240), published_by: 'Valon Hasanaj', published_at: ago(230), retired_by: null, retired_at: null, stored: false },
  { id: 1, version: '0.8.0-sample', notes: 'Earlier sample version (demo).', platform: 'Windows / macOS / Linux (sample)', status: 'retired', filename: 'aipolicy-app-0.8.0-sample.zip', mime: 'application/zip', bytes: 47_100_000, sha256: 'fedcba9876543210'.repeat(4), file_url: null, downloads: 5, created_by: 'Valon Hasanaj', created_at: ago(600), published_by: 'Valon Hasanaj', published_at: ago(590), retired_by: 'Valon Hasanaj', retired_at: ago(230), stored: true },
];
let relId = 3;

export function ownerDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  const owner = me.accountRole === 'super_admin';
  const edit = (a) => can(a) && me.accountRole !== 'reviewer';
  // ------------------------------------------------ one database: approvals, rejected, update now, updates tab
  if (seg[0] === 'workspaces' && seg[1] && ['approvals', 'rejected', 'update-run', 'monthly'].includes(seg[2])) {
    if (!can('datasets')) return bad(403, 'not_allowed');
    const id = seg[1];
    if (!NAMES[id] || !can(areaOf(id))) return bad(404, 'not_found');
    if (seg[2] === 'monthly') {
      const r = runProgress();
      const covers = !r || r.dataset === id;
      return ok({ dataset: id, gated: MONTHLY_GATED.includes(id), gate_on: true, can_run: id !== 'bias-registry', can_start: can('automation') && edit('automation'),
        explain: MONTHLY_GATED.includes(id) ? 'New items an update finds in this database are listed in Approvals; the independent judges decide them (owner decision 17), so nothing waits for you (sample, demo).' : 'Sample (demo).',
        open_run: r && !r.finished_at ? { id: r.id, status: 'running', datasets: [r.dataset], covers, requested_by: r.by, requested_at: r.at, progress: { done: r.done, total: r.total, current: ['Collect the linked sources (sample)'] }, link: '#/monthly-update' } : null,
        last_run: { id: 2, status: 'partial', finished_at: ago(5), link: '#/monthly-update/2' },
        runs: [...(r && r.dataset === id && r.finished_at ? [{ id: r.id, status: 'completed', requested_by: r.by, requested_at: r.at, finished_at: r.finished_at, finished: true, only_this: true, datasets: [id], link: '#/monthly-update',
          report: { summary: 'Sample (demo): 3 sources tried, 3 read; no new candidate.', sources: { tried: 3, succeeded: 3, failed: 0 }, new_candidates: 0, proposed_changes: 0, duplicates: 0, awaiting_review: 0, published_now: 0, published_at_start: 0, errors: [] }, approval: null, waiting_ids: [], item_decisions: [] }] : []),
          ...monthlyRunsFor(id).map((x) => ({ ...x, only_this: false, datasets: null, item_decisions: [] }))],
        can_approve: owner, rules: ['Approve publishes this database’s items of that update that pass the publication checklist, as your approval (sample, demo).', 'Decline publishes nothing.'] });
    }
    if (seg[2] === 'update-run' && method === 'POST') {
      if (!can('automation')) return bad(403, 'not_allowed');
      if (id === 'bias-registry') return bad(400, 'not_supported', { message: 'This database collects nothing: there is nothing to update.' });
      if (ownRun && !ownRun.finished_at) return ok({ created: false, run: { id: ownRun.id, status: 'running' }, message: `Update #${ownRun.id} is running. One update runs at a time.` });
      ownRun = { id: 3, dataset: id, by: me.name, at: new Date().toISOString(), done: 0, total: 33, finished_at: null };
      log('started an update of one database (demo: nothing is read)', id);
      return ok({ created: true, run: { id: 3, status: 'queued', datasets: [id] }, message: 'Demo: a sample update starts; it moves on each time the page refreshes. Nothing is read or published.' }, 201);
    }
    const st = seed(id);
    if (seg[2] === 'approvals' && !seg[3]) {
      const counts = {}; for (const x of st.items) counts[x.kind] = (counts[x.kind] ?? 0) + 1;
      return ok({ dataset: id, gated: MONTHLY_GATED.includes(id), items: st.items, counts, totals: {}, limit: 300, can: { decide: edit(areaOf(id)), approve_updates: owner, held: edit('observatories') },
        explain: 'Sample items (demo). What is not yet decided in this database. The independent judges decide them (owner decision 17 of 8 Dec 2026), so nothing here waits for you. You may still decide an item: approving publishes it through the database’s checklist as your approval; rejecting needs a reason.' });
    }
    if (seg[2] === 'approvals' && seg[3] === 'decide' && method === 'POST') {
      if (!edit(areaOf(id))) return bad(403, 'not_allowed');
      if (body?.decision === 'reject' && (body?.reason ?? '').trim().length < 3) return bad(400, 'reason_required', { message: 'Write the reason for the rejection.' });
      const out = { published: [], rejected: [], released: [], refused: [] };
      for (const it of body?.items ?? []) {
        const x = st.items.find((i) => i.id === it.id);
        if (!x) { out.refused.push({ id: it.id, reason: 'not found' }); continue; }
        if (x.kind === 'update' && body.decision === 'approve' && !owner) { out.refused.push({ id: it.id, reason: 'Only the owner (a Super Administrator) approves the items of a monthly update.' }); continue; }
        st.items = st.items.filter((i) => i !== x);
        if (body.decision === 'reject') { out.rejected.push(x.id); st.rejected.unshift({ id: x.id, title: x.title, country: x.country, kind: 'rejected', reason: body.reason, at: new Date().toISOString(), link: x.link, reopen: OBS.includes(id) }); }
        else if (id === 'law-and-standards') out.released.push(x.id); else out.published.push(x.id);
      }
      log(`${body?.decision === 'reject' ? 'rejected' : 'approved'} items in the Approvals list (demo: nothing is published)`, id);
      return ok({ ok: true, ...out });
    }
    if (seg[2] === 'rejected' && !seg[3]) {
      const counts = {}; for (const x of st.rejected) counts[x.kind] = (counts[x.kind] ?? 0) + 1;
      return ok({ dataset: id, items: st.rejected, counts, can: { reopen: OBS.includes(id) && edit('observatories') }, explain: 'Sample items (demo): everything rejected, taken off the public site or declined, with the reason given. Reopening sends a record back to review.' });
    }
    if (seg[2] === 'rejected' && seg[3] === 'reopen' && method === 'POST') {
      if ((body?.reason ?? '').trim().length < 3) return bad(400, 'reason_required');
      const x = st.rejected.find((i) => i.id === body.id);
      if (!x) return bad(404, 'not_found');
      st.rejected = st.rejected.filter((i) => i !== x);
      st.items.unshift({ kind: 'review', id: x.id, title: x.title, country: x.country, state: 'in review', created_at: new Date().toISOString(), source: 'reopened', link: x.link, edit_link: x.link });
      log('reopened a record (demo)', x.id); return ok({ ok: true });
    }
    return bad(404, 'not_found');
  }
  // ------------------------------------------------ Home "Today" and the platform map
  if (seg[0] === 'dashboard' && seg[1] === 'today') {
    const needs = [];
    const add = (x) => needs.push(x);
    if (can('datasets') && can('observatories')) for (const id of [...OBS, 'governance-implementation']) { const s = seed(id); const n = s.items.filter((x) => x.kind !== 'correction').length; if (n) add({ key: `db:${id}`, group: 'Databases', label: `${NAMES[id]}: not yet decided (sample)`, n, link: `#/db/${id}/approvals`, info: true, hint: `1 held by a check; ${JUDGES}` }); }
    if (can('datasets') && can('hub')) add({ key: 'db:law-and-standards', group: 'Databases', label: 'AI Law & Standards Database: proposals not yet decided (sample)', n: seed('law-and-standards').items.length, link: '#/db/law-and-standards/approvals', info: true, hint: JUDGES });
    if (can('datasets') && can('incidents')) add({ key: 'db:incident-map', group: 'Databases', label: 'AI Incident Map: candidates and cases not yet decided (sample)', n: 2, link: '#/db/incident-map/approvals', info: true, hint: JUDGES });
    if (can('reports')) { add({ key: 'registry:new', group: 'Databases', label: 'Bias Registry: new reports to look at', n: 3, link: '#/db/bias-registry/incoming', urgent: true }); add({ key: 'registry:messages', group: 'Databases', label: 'Bias Registry: unread messages from reporters', n: 1, link: '#/db/bias-registry/messages', urgent: true }); }
    if (can('news')) add({ key: 'news', group: 'News & Newsletter', label: 'aipolicy News: articles waiting for an editor', n: 2, link: '#/aipolicy-news/articles' });
    if (can('automation') && owner) add({ key: 'monthly', group: 'Updates', label: 'Update #2: databases with items not yet decided (sample)', n: 7, link: '#/monthly-update/2', info: true, hint: JUDGES });
    // aipolicy Monthly: drafted by itself, published by the owner (25 Nov 2026). The sample draft waits for "read, edit and publish".
    const draft = can('newsletter') ? draftReady() : null;
    if (draft) add({ key: 'newsletter_draft', group: 'News & Newsletter', urgent: true, n: 1, link: draft.link,
      label: draft.state === 'blocked' ? 'aipolicy Monthly draft needs attention — open it' : draft.state === 'approved' ? 'aipolicy Monthly approved — publish it (send to subscribers)' : 'aipolicy Monthly draft ready — read, edit and publish' });
    const scheduled = [];
    if (can('automation')) scheduled.push({ label: 'Monthly update of all databases', at: new Date(Date.now() + 26 * 864e5).toISOString(), text: 'Due a month after the last one: start it when you are ready (sample, demo).', link: '#/monthly-update' });
    if (draft) scheduled.push({ label: 'aipolicy Monthly: next edition', at: null, text: 'Drafted and waiting for you. It is sent only when you publish it (the demo never sends anything).', link: draft.link });
    return ok({ generated_at: new Date().toISOString(), needs,
      monthly: can('automation') ? { open: ownRun && !ownRun.finished_at ? { id: ownRun.id, status: 'running', datasets: [ownRun.dataset], done: ownRun.done, total: ownRun.total, link: '#/monthly-update' } : null, last: { id: 2, status: 'partial', finished_at: ago(5), datasets: null, link: '#/monthly-update/2' }, decisions: [], next_due: null } : null,
      newsletter: can('newsletter') ? { draft, waiting_for_approvals: [] } : null,
      changed: [...(can('observatories') ? [{ label: 'Enforcement & Litigation: published', n: 4, link: '#/db/enforcement' }, { label: 'Impact Assessments: published', n: 2, link: '#/db/impact-assessments' }] : []),
        ...(can('news') ? [{ label: 'aipolicy News: articles published', n: 9, link: '#/aipolicy-news/articles' }] : []), ...(can('reports') ? [{ label: 'Bias Registry: reports received', n: 5, link: '#/db/bias-registry/incoming' }] : [])],
      activity: can('activity') ? [{ actor_name: 'Valon Hasanaj', action: 'approved items in the Approvals list (demo)', target: 'enforcement', at: ago(2) }, { actor_name: 'Demo editor', action: 'published an article (demo)', target: null, at: ago(6) }] : [],
      scheduled });
  }
  if (seg[0] === 'dashboard' && seg[1] === 'platform') {
    // the on/off state is the REAL one of the website's switch files, read when the demo was built (vite.config.js)
    const switches = typeof __PUBLIC_SWITCHES__ !== 'undefined' ? __PUBLIC_SWITCHES__ : null;
    const sw = new Map((switches ?? []).map((x) => [x.key, x]));
    const F = (group, feature, pub, admin, monitor, unit, how = 'managed', key) => ({ group, feature, public: pub, how, unit, monitor, admin: admin.map(([href, label, area]) => ({ href, label, allowed: can(area) })),
      ...(key ? { switch: key, on: switches ? sw.get(key)?.on ?? null : null, why_off: sw.get(key)?.why ?? null } : {}) });
    return ok({ switches, note: 'Sample figures (demo); the on/off state of each public feature is the real one. Website texts are kept in the website’s content files and change only with the owner’s approval; everything else has a page here.', features: [
      F('Databases · The harms', 'aipolicy Bias Registry (report form, status page, public aggregates)', '/registry/, /report-bias/, POST /v2/reports, /v1/reports (status, messages, deletion)', [['#/db/bias-registry', 'Databases → aipolicy Bias Registry', 'reports']], 23, 'reports received', 'managed', 'biasReporting'),
      F('Databases · The harms', 'AI Incident Map', '/registry/incident-map/, /v1/incidents', [['#/db/incident-map', 'Databases → AI Incident Map', 'incidents']], 36, 'cases published'),
      F('Databases · The systems', 'AI Evaluation & Audit Database', '/evaluations/, /v1/evaluations', [['#/db/evaluations', 'Databases → AI Evaluation & Audit Database', 'observatories']], 3, 'records published'),
      F('Databases · The consequences', 'AI Remedy Database', '/accountability/, /v1/accountability', [['#/db/accountability', 'Databases → AI Remedy Database', 'observatories']], 5, 'records published'),
      F('Databases · The rules', 'AI Law & Standards Database', '/intelligence-hub/…, /v1/intel', [['#/db/law-and-standards', 'Databases → AI Law & Standards Database', 'hub']], 110, 'records published'),
      F('Databases · The consequences', 'AI Enforcement & Litigation Tracker', '/enforcement/, /v1/enforcement', [['#/db/enforcement', 'Databases → AI Enforcement & Litigation Tracker', 'observatories']], 4, 'records published'),
      F('Databases · The systems', 'Global Algorithm Register', '/intelligence-hub/algorithm-register/, /v1/algorithms', [['#/db/algorithm-register', 'Databases → Global Algorithm Register', 'hub']], 900, 'entries listed'),
      F('Databases · The systems', 'Global Algorithm Register: Impact assessments', '/impact-assessments/, /v1/impact-assessments', [['#/db/impact-assessments', 'Databases → Global Algorithm Register → Impact assessments', 'observatories']], 9, 'records published'),
      F('Databases · The rules', 'Rules in Practice Tracker: Standards implementation', '/standards-implementation/', [['#/db/standards-implementation', 'Databases → Rules in Practice Tracker → Standards implementation', 'observatories']], 2, 'records published'),
      F('Databases · The rules', 'Rules in Practice Tracker: Governance implementation', '/governance-implementation/', [['#/db/governance-implementation', 'Databases → Rules in Practice Tracker → Governance implementation', 'observatories']], 6, 'values public'),
      F('Databases · The rules', 'Bills step by step and Compare proposals', 'not public: section below the bar (decision 14), removed under owner decision 15 on 8 Dec 2026 (old addresses forward; /v1 endpoints answer 410)', [['#/debates', 'AI Law & Standards Database → Bills, compare proposals, debates', 'observatories']], null, '', 'managed'),
      F('Databases · The rules', 'Rules in Practice Tracker: duties on the state', '/ai-law-provisions/state-duties/', [['#/state-duties', 'Databases → Rules in Practice Tracker → Duties on the state', 'hub']], null, '', 'managed', 'stateDuties'),
      F('Databases · The consequences', 'Where to turn', '/where-to-turn/, /v1/where-to-turn', [['#/db/where-to-turn', 'Databases → Where to turn', 'observatories']], 6, 'routes published', 'managed', 'whereToTurn'),
      F('Databases · The systems', 'Look up a public office', '/public-offices/', [['#/office-lookup', 'Global Algorithm Register → Public offices and chart embeds', 'hub']], null, '', 'managed', 'officeLookup'),
      F('Databases · The systems', 'Public AI Procurement Database', 'not public: section below the bar (decision 14), removed under owner decision 15 on 8 Dec 2026 (old addresses forward; /v1 endpoints answer 410)', [['#/db/public-procurement', 'Databases → Public AI Procurement Database', 'observatories']], 0, 'records published', 'managed'),
      F('Observatories', 'Commitments Tracker (Frontier AI & Commitments Observatory)', '/observatories/frontier-ai-commitments/commitments/', [['#/db/commitments-tracker', 'Observatories → Frontier AI & Commitments → Commitments Tracker', 'observatories']], 5, 'promises published', 'managed', 'commitmentsTracker'),
      F('Observatories', 'Where the debates stand (AI Policy Pipeline Observatory)', 'not public: section below the bar (decision 14), removed under owner decision 15 on 8 Dec 2026 (old addresses forward; /v1 endpoints answer 410)', [['#/debates', 'AI Law & Standards Database → Bills, compare proposals, debates', 'observatories']], null, '', 'managed'),
      F('Observatories', 'Risk profiles (AI Safety & Risk Observatory)', '/observatories/safety-risk/risks/', [['#/risk-profiles', 'Sources & data quality → Risk profiles (link review)', 'observatories']], null, '', 'managed', 'riskProfiles'),
      F('Research', 'AI Accountability Index', '/research/index/, /research/index/method/', [['#/accountability-index', 'Research → AI Accountability Index', 'experiments']], null, '', 'managed', 'accountabilityIndex'),
      F('Readers & API', 'Charts others can embed (CC BY 4.0)', '/use-our-charts/, /embed/…', [['#/office-lookup', 'Global Algorithm Register → Public offices and chart embeds', 'hub']], null, '', 'managed', 'chartEmbeds'),
      F('News & Newsletter', 'aipolicy News', '/news/…, /v1/news', [['#/aipolicy-news/dashboard', 'News & Newsletter → aipolicy News', 'news']], 42, 'articles published', 'managed', 'aiWriting'),
      F('News & Newsletter', 'aipolicy Monthly (sign-up, preferences, archive)', '/newsletter/…, /v1/subscriptions, /v1/newsletter', [['#/newsletter/dashboard', 'News & Newsletter → aipolicy Monthly', 'newsletter']], 41, 'confirmed subscribers', 'managed', 'monthlySignup'),
      F('Research', 'Research Lab studies', '/experiments/, /v1/experiments', [['#/experiments', 'Research → Research Lab studies', 'experiments']], 1, 'studies live', 'managed', 'researchLab'),
      F('Research', 'Research library', '/research/library/, /v1/research', [['#/research-outputs', 'Research → Drafts & library', 'experiments']], 4, 'outputs in the library', 'managed', 'researchReports'),
      F('Research', 'Ask aipolicy: research assistant (in build)', '/research-assistant/', [['#/research-assistant', 'Research → Research Assistant', 'automation']], 21, 'uses in 30 days', 'monitored', 'ask'),
      F('Advisory', 'Advisory (services, enquiries)', '/advisory/, /contact/', [['#/engagements', 'Advisory → Engagements', 'advisory'], ['#/enquiries', 'Advisory → Enquiries', 'enquiries']], 6, 'enquiries received'),
      F('Across the platform', 'Corrections', '/corrections/, /v1/corrections', [['#/corrections', 'Everything to review → Corrections', 'dashboard']], 2, 'open'),
      F('Across the platform', 'Data requests (GDPR / FADP) and report deletion', '/data-request/ (by e-mail), /registry/delete/', [['#/activity', 'Settings → Activity log', 'activity']], null, '', 'outside'),
      F('Readers & API', 'Reader accounts', '/account/, /v1/account', [['#/readers', 'Readers & API → Reader accounts', 'audience']], 118, 'accounts', 'monitored', 'accounts'),
      F('Readers & API', 'Downloads and dataset snapshots', 'every database page, /v1/datasets', [['#/datasets', 'Sources & data → Datasets and snapshots', 'datasets']], 64, 'downloads in 30 days', 'monitored'),
      F('Readers & API', 'Public API v1 and v2', '/api-docs/, /v1/openapi.json', [['#/api-access', 'Readers & API → Public API', 'config']], 3, 'active keys'),
      F('Readers & API', 'aipolicy app (download page, versions)', '/get-app/, /v1/app/latest', [['#/app', 'aipolicy App → App versions', 'config']], 22, 'downloads'),
      F('Website pages', 'About, press, imprint, privacy, methodology, alignment, changelog, home', '/, /about/, /press/, …', [], null, '', 'outside'),
    ] });
  }
  // ------------------------------------------------ Research Assistant: "Data it uses"
  if (seg[0] === 'automation' && seg[1] === 'research-assistant' && seg[2] === 'sources') {
    if (!can('automation')) return bad(403, 'not_allowed');
    const rows = [['incident-map', 36], ['evaluations', 3], ['accountability', 5], ['law-and-standards', 110], ['enforcement', 4], ['algorithm-register', 900], ['impact-assessments', 9], ['standards-implementation', 2], ['governance-implementation', null], ['bias-registry', null]];
    return ok({ generated_at: new Date().toISOString(), published_only: true, search_sync: { at: ago(0.1), ok: true },
      datasets: rows.map(([id, n], i) => ({ id, number: i + 1, name: `${NAMES[id]} (demo)`, published: n, lists_records: n != null, filters: n != null ? ['jurisdiction', 'year', 'words', ...(i % 2 ? ['sector'] : [])] : [],
        limits: n == null ? [id === 'bias-registry' ? 'aggregate_only' : 'not_record_based'] : i % 2 ? [] : ['no_sector_field'], word_search: { documents: n ?? 0, last_indexed_at: ago(0.2) } })),
      notes: ['Sample counts (demo). The assistant reads published records only, through each database’s own public rule.', 'Not read: unpublished drafts, Bias Registry reports, news drafts, internal notes, reader data.'] });
  }
  // ------------------------------------------------ App versions
  if (seg[0] === 'app-releases') {
    if (!can('config')) return bad(403, 'not_allowed');
    if (!seg[1] && method === 'GET') return ok({ items: releases, page_url: 'https://aipolicy.ai/get-app/', download_url: 'https://api.aipolicy.ai/v1/app/download', max_bytes: 200 * 1048576,
      app_url: releases.find((r) => r.file_url && !r.stored)?.file_url ?? null, changelog_url: 'https://aipolicy.ai/changelog/',
      deployed: { source: 'address', version: '0.3.0', build: 'demo', service_worker: '0.3.0+demo', built_at: new Date().toISOString() },
      formats: ['ZIP archive', 'Windows installer (.exe)', 'Windows installer (.msi)', 'macOS disk image (.dmg)', 'Linux AppImage', 'Compressed archive (.tar.gz)'],
      rules: ['Sample versions (demo): nothing is uploaded or offered for download from the demo.', 'A new version starts as a draft; only one version is current; downloads are counted as a number only.'] });
    if (!seg[1] && method === 'POST') {
      if (!/^[0-9A-Za-z][0-9A-Za-z.+_-]{0,39}$/.test(body?.version ?? '')) return bad(400, 'invalid', { message: 'Give a version such as 1.0.0.' });
      if (releases.some((r) => r.version === body.version)) return bad(409, 'exists', { message: 'This version number exists already.' });
      const r = { id: relId++, version: body.version, notes: body.notes ?? '', platform: body.platform ?? '', status: 'draft', filename: null, mime: null, bytes: null, sha256: null, file_url: body.file_url ?? null, downloads: 0, created_by: me.name, created_at: new Date().toISOString(), published_by: null, published_at: null, retired_by: null, retired_at: null, stored: false };
      releases.unshift(r); log('created an aipolicy app version (demo)', r.version); return ok(r, 201);
    }
    const r = releases.find((x) => String(x.id) === seg[1]);
    if (!r) return bad(404, 'not_found');
    if (seg[2] === 'file' && method === 'POST') {
      if (r.status !== 'draft') return bad(409, 'wrong_state', { message: 'The file of a published version cannot be replaced.' });
      Object.assign(r, { filename: (q.name ?? 'aipolicy-app.zip').replace(/[^\w .()-]+/g, '_'), mime: 'application/zip', bytes: 1_000_000, sha256: 'a'.repeat(64), stored: true, file_url: null });
      return ok({ ...r, kind: 'zip', label: 'ZIP archive (demo: nothing is stored)' }, 201);
    }
    if (seg[2] === 'publish' && method === 'POST') { if (!r.stored && !r.file_url) return bad(409, 'no_file', { message: 'Upload the file first.' }); for (const x of releases) if (x.status === 'current') Object.assign(x, { status: 'retired', retired_by: me.name, retired_at: new Date().toISOString() }); Object.assign(r, { status: 'current', published_by: me.name, published_at: new Date().toISOString() }); log('made an aipolicy app version current (demo)', r.version); return ok(r); }
    if (seg[2] === 'retire' && method === 'POST') { Object.assign(r, { status: 'retired', retired_by: me.name, retired_at: new Date().toISOString() }); return ok(r); }
    return bad(404, 'not_found', { message: 'Demo: sample files cannot be downloaded.' });
  }
  return null;
}
