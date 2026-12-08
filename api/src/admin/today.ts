// Home "Today" and the platform map (owner, 25 Nov 2026: "make sure that this is super intuitive and user friendly UX
// because I will be working in the admin a lot … make sure that the admin panel is addressing in backscene all what the
// platform offers"; docs/ADMIN-CONTROL-CENTRE.md §13). Mounted at /admin/api/dashboard (row /dashboard/(today|platform),
// dashboard:view); every part is filtered by the person's capabilities inside, so a role sees only what it may open.
//
//   GET /dashboard/today     what needs you (counts linking straight to each queue), what changed in the last 7 days,
//                            and what is scheduled next (the monthly update, the newsletter's next edition)
//                            Owner decision 17 (8 Dec 2026, "no human review queue"): database candidates, held
//                            records and monthly-update items are listed with info: true — the independent judges decide
//                            them, so the Home page shows them as information, never as "waiting for you".
//   GET /dashboard/platform  every public feature (website pages, the app, the public API v1/v2, downloads, newsletter,
//                            news, research library, experiments, advisory, corrections, data requests, accounts) with
//                            the admin page that manages or monitors it, and a live figure
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { openRun } from '../jobs/monthly-update.js';
import { approvalsOf } from '../jobs/monthly-update-approve.js';
import { draftReady, runsWaitingForApprovals } from '../weekly/monthly.js';

type Db = Deps['db'];
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
const OBS: [string, string][] = [['evaluations', 'AI Evaluation & Audit Database'], ['accountability', 'AI Remedy Database'], ['enforcement', 'AI Enforcement & Litigation Tracker'], ['impact-assessments', 'Global Algorithm Register: impact assessments'], ['standards-implementation', 'Rules in Practice Tracker: standards implementation'],
  ['where-to-turn', 'Where to turn'], ['commitments-tracker', 'Commitments Tracker'], ['public-procurement', 'Public AI Procurement Database']];
/** Owner decision 17 (8 Dec 2026): what the independent judges decide is shown as information, not as a request to the owner. */
const JUDGES = 'the independent judges decide these (owner decision 17); nothing waits for you';
const n = async (db: Db, sql: string, p: unknown[] = []) => Number((await db.query<{ n: number }>(sql, p)).rows[0]?.n ?? 0);

// ---------------------------------------------------------------- public switches (site/src/content/features.json)
// The website and the app decide at build time what they show (features.json, with "onWhenData" switch files written by
// the go-live jobs). The platform map reads the same files, so the owner sees what is on and why the rest is off, in plain
// words (owner decisions 7, 8, 12 and 13 of 8 Dec 2026: anything that can operate is on; AI, payments and e-mail sending
// stay off). Where this server has no copy of the site's content files the state is null ("not known on this server").
const CONTENT = fileURLToPath(new URL('../../../site/src/content/', import.meta.url));
const WHY_OFF: Record<string, string> = {
  ai: 'AI is off (it stays off until you say "switch AI on")', payments: 'payments are not set up yet', email: 'e-mail sending is not set up yet',
  subscriptions: 'payments are not set up yet', registryOperator: 'no one is named yet to run the Bias Registry intake', hosting: 'the live website is not hosted yet',
  alertsOperator: 'no one is named yet to run e-mail alerts', reviewMethod: 'no review method is approved yet', responsiblePerson: 'no responsible person is named yet',
  ethicsApproval: 'no study has an ethics approval yet', launchedStudy: 'no study is launched yet', firstReport: 'no research report is published yet', firstCoverage: 'no press coverage is recorded yet',
};
export interface PublicSwitch { key: string; label: string; on: boolean; why: string | null; routes: string[] }
export function publicSwitches(dir = CONTENT): PublicSwitch[] | null {
  let f: any;
  try { f = JSON.parse(fs.readFileSync(dir + 'features.json', 'utf8')); } catch { return null; }
  const out: PublicSwitch[] = [];
  for (const [key, v] of Object.entries<any>(f.features ?? {})) {
    let on = !!v.on, why: string | null = null;
    if (v.onWhenData) {
      let n = 0;
      try { const d = JSON.parse(fs.readFileSync(dir + v.onWhenData.file, 'utf8')); const l = d?.[v.onWhenData.list]; n = Array.isArray(l) ? l.length : 0; } catch { n = 0; }
      on = n > 0;
      if (!on) why = key === 'pressCoverage' ? 'shown by itself once press coverage of aipolicy is recorded' : 'shown by itself once its records meet the bar for publication; not met yet';
    } else if (!on) {
      const needs: string[] = Array.isArray(v.needs) ? v.needs : [];
      why = needs.length ? [...new Set(needs.map((x) => WHY_OFF[x] ?? x))].join('; ') : 'switched off by your decision';
    }
    out.push({ key, label: String(v.label ?? key), on, why, routes: Array.isArray(v.routes) ? v.routes.slice(0, 3) : [] });
  }
  return out;
}

export function todayAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  app.get('/today', async (c) => {
    const role = c.get('staff').accountRole as string;
    const may = (a: string) => can(role, `${a}:view` as Capability);
    const ws = (a: string) => may('datasets') && may(a);   // a database's workspace needs datasets and its own area
    const needs: { key: string; group: string; label: string; n: number; link: string; hint?: string; urgent?: boolean; info?: boolean }[] = [];
    const add = (x: (typeof needs)[number]) => { if (x.n > 0) needs.push(x); };
    // the databases' Approvals
    if (ws('observatories')) {
      const by = Object.fromEntries((await db.query<{ dataset: string; n: number }>(`SELECT dataset, count(*)::int AS n FROM obs_records WHERE state IN ('candidate','in_review') GROUP BY 1`)).rows.map((r) => [r.dataset, r.n]));
      const held = Object.fromEntries((await db.query<{ dataset: string; n: number }>(`SELECT dataset, count(*)::int AS n FROM pub_holds WHERE state = 'held' GROUP BY 1`)).rows.map((r) => [r.dataset, r.n]));
      for (const [id, label] of OBS) add({ key: `db:${id}`, group: 'Databases', label: `${label}: not yet decided`, n: by[id] ?? 0, link: `#/db/${id}/approvals`, info: true, hint: held[id] ? `${held[id]} held by a check; ${JUDGES}` : JUDGES });
      add({ key: 'db:governance-implementation', group: 'Databases', label: 'Rules in Practice Tracker: governance values not yet decided', info: true, n: await n(db, `SELECT count(*)::int AS n FROM gov_observations WHERE review_state = 'proposed'`), link: '#/db/governance-implementation/approvals', hint: held['governance-implementation'] ? `${held['governance-implementation']} held by a check; ${JUDGES}` : JUDGES });
    }
    if (ws('hub')) add({ key: 'db:law-and-standards', group: 'Databases', label: 'AI Law & Standards Database: proposals not yet decided', info: true, hint: JUDGES, n: await n(db, `SELECT count(*)::int AS n FROM intel_proposals WHERE status IN ('pending','needs_research')`), link: '#/db/law-and-standards/approvals' });
    if (ws('incidents')) add({ key: 'db:incident-map', group: 'Databases', label: 'AI Incident Map: candidates and cases not yet decided', info: true, hint: JUDGES, n: await n(db, `SELECT ((SELECT count(*) FROM im_candidates WHERE state = 'new') + (SELECT count(*) FROM im_cases WHERE state IN ('candidate','in_review')))::int AS n`), link: '#/db/incident-map/approvals' });
    if (may('reports')) {
      add({ key: 'registry:new', group: 'Databases', label: 'Bias Registry: new reports to look at', n: await n(db, `SELECT count(*)::int AS n FROM reports WHERE status = 'received'`), link: '#/db/bias-registry/incoming', urgent: true });
      add({ key: 'registry:messages', group: 'Databases', label: 'Bias Registry: unread messages from reporters', n: await n(db, `SELECT count(*)::int AS n FROM report_messages WHERE direction = 'inbound' AND read_at IS NULL`), link: '#/db/bias-registry/messages', urgent: true });
    }
    if (may('dashboard')) add({ key: 'corrections', group: 'Across the platform', label: 'Correction requests and organisation responses', n: await n(db, `SELECT count(*)::int AS n FROM corr_requests WHERE status IN ('received','in_review','needs_information')`), link: '#/corrections' });
    if (may('news')) add({ key: 'news', group: 'News & Newsletter', label: 'aipolicy News: articles waiting for an editor', n: await n(db, `SELECT count(*)::int AS n FROM news_stories WHERE status IN ('awaiting_verification','generated')`), link: '#/aipolicy-news/articles' });
    if (may('newsletter')) add({ key: 'newsletter', group: 'News & Newsletter', label: 'aipolicy Monthly: editions to look at', n: await n(db, `SELECT count(*)::int AS n FROM newsletter_editions WHERE status IN ('awaiting_approval','blocked')`), link: '#/newsletter/dashboard' });
    if (may('enquiries') && ['super_admin', 'admin'].includes(role)) add({ key: 'enquiries', group: 'Advisory', label: 'Contact enquiries not yet answered', n: await n(db, `SELECT count(*)::int AS n FROM contact_enquiries WHERE handled_at IS NULL`), link: '#/enquiries' });
    if (may('experiments')) add({ key: 'lab', group: 'Research', label: 'Research Lab: studies waiting for approval', n: await n(db, `SELECT count(*)::int AS n FROM experiments WHERE status = 'review'`), link: '#/experiments' });

    // the monthly update and its approvals (owner and administrators)
    let monthly = null;
    if (may('automation')) {
      const open = await openRun(db);
      const last = (await db.query<any>(`SELECT id::int AS id, status, finished_at, options FROM mu_runs WHERE status IN ('completed','partial','failed','cancelled') ORDER BY id DESC LIMIT 1`)).rows[0] ?? null;
      const decisions = last ? (await approvalsOf(db, last.id)).filter((a) => a.waiting > 0 && !a.decision).map((a) => ({ dataset: a.dataset, waiting: a.waiting, link: `#/db/${a.dataset}/updates` })) : [];
      if (decisions.length && role === 'super_admin') add({ key: 'monthly', group: 'Updates', label: `Update #${last.id}: databases with items not yet decided`, n: decisions.length, link: `#/monthly-update/${last.id}`, info: true, hint: JUDGES });
      const steps = open ? (await db.query<{ status: string }>(`SELECT status FROM mu_steps WHERE run_id = $1`, [open.id])).rows : [];
      monthly = { open: open ? { id: open.id, status: open.status, datasets: open.options?.datasets ?? null, done: steps.filter((s) => ['succeeded', 'failed', 'skipped', 'waiting_for_ai', 'timed_out', 'cancelled'].includes(s.status)).length, total: steps.length, link: `#/monthly-update/${open.id}` } : null,
        last: last ? { id: last.id, status: last.status, finished_at: iso(last.finished_at), datasets: last.options?.datasets ?? null, link: `#/monthly-update/${last.id}` } : null,
        decisions, next_due: last?.finished_at && !last.options?.datasets ? iso(new Date(new Date(last.finished_at).getTime() + 30 * 864e5)) : null };
    }
    const newsletter = may('newsletter') ? { draft: await draftReady(db), waiting_for_approvals: await runsWaitingForApprovals(db) } : null;
    // The automatic draft is ready: the owner reads, edits and publishes it (nothing is sent by itself; 25 Nov 2026).
    const draft = newsletter?.draft;
    if (draft && ['ready', 'approved', 'blocked'].includes(draft.state)) add({ key: 'newsletter_draft', group: 'News & Newsletter', urgent: true, n: 1, link: draft.link,
      label: draft.state === 'blocked' ? 'aipolicy Monthly draft needs attention — open it' : draft.state === 'approved' ? 'aipolicy Monthly approved — publish it (send to subscribers)' : 'aipolicy Monthly draft ready — read, edit and publish' });

    // what changed in the last 7 days (published, from the databases' own public state)
    const changed: { label: string; n: number; link: string }[] = [];
    const ch = (x: (typeof changed)[number]) => { if (x.n > 0) changed.push(x); };
    if (may('observatories')) for (const r of (await db.query<{ dataset: string; n: number }>(`SELECT dataset, count(*)::int AS n FROM obs_records WHERE state = 'published' AND published_at > now() - interval '7 days' GROUP BY 1`)).rows)
      ch({ label: `${OBS.find(([id]) => id === r.dataset)?.[1] ?? r.dataset}: published`, n: r.n, link: may('datasets') ? `#/db/${r.dataset}` : `#/observatory/${r.dataset}` });
    if (may('hub')) ch({ label: 'Law & Standards: published', n: await n(db, `SELECT count(*)::int AS n FROM intel_records WHERE state = 'published' AND published_at > now() - interval '7 days'`), link: '#/hub/records' });
    if (may('incidents')) ch({ label: 'Incident Map: cases published', n: await n(db, `SELECT count(*)::int AS n FROM im_cases WHERE state = 'published' AND published_at > now() - interval '7 days'`), link: '#/incident-map/cases' });
    if (may('news')) ch({ label: 'aipolicy News: articles published', n: await n(db, `SELECT count(*)::int AS n FROM news_stories WHERE status = 'published' AND published_at > now() - interval '7 days'`), link: '#/aipolicy-news/articles' });
    if (may('newsletter')) ch({ label: 'aipolicy Monthly: editions sent', n: await n(db, `SELECT count(*)::int AS n FROM newsletter_editions WHERE status = 'distributed' AND distributed_at > now() - interval '7 days'`), link: '#/newsletter/dashboard' });
    if (may('reports')) ch({ label: 'Bias Registry: reports received', n: await n(db, `SELECT count(*)::int AS n FROM reports WHERE submitted_on > current_date - 7`), link: '#/db/bias-registry/incoming' });
    const activity = may('activity') ? (await db.query<any>(`SELECT actor_name, action, target, at FROM admin_audit ORDER BY at DESC, id DESC LIMIT 8`)).rows.map((e) => ({ ...e, at: iso(e.at) })) : [];

    // what is scheduled next
    const scheduled: { label: string; at: string | null; text: string; link: string }[] = [];
    if (monthly) scheduled.push({ label: 'Monthly update of all databases', at: monthly.next_due, text: monthly.open ? `Running now (update #${monthly.open.id})` : monthly.next_due ? 'Due a month after the last one: start it when you are ready (Settings → Monthly update schedule).' : 'Start the first one in Settings → Monthly update schedule.', link: '#/monthly-update' });
    if (newsletter?.draft) scheduled.push({ label: 'aipolicy Monthly: next edition', at: null, link: newsletter.draft.link,
      text: newsletter.draft.state === 'drafting' ? 'Being drafted from what was published. It is never sent by itself: you read, edit and publish it.' : 'Drafted and waiting for you. It is sent only when you publish it.' });
    else if (newsletter?.waiting_for_approvals.length) scheduled.push({ label: 'aipolicy Monthly: next edition', at: null, text: `Drafted by itself once you have decided the databases of update #${newsletter.waiting_for_approvals[0]}.`, link: `#/monthly-update/${newsletter.waiting_for_approvals[0]}` });
    return c.json({ generated_at: new Date().toISOString(), needs, monthly, newsletter, changed, activity, scheduled });
  });

  app.get('/platform', async (c) => {
    const role = c.get('staff').accountRole as string;
    const may = (a: string) => can(role, `${a}:view` as Capability);
    const safe = async (sql: string) => n(db, sql).catch(() => null);
    const switches = publicSwitches();
    const sw = new Map((switches ?? []).map((x) => [x.key, x]));
    const F = (group: string, feature: string, publicAt: string, admin: [string, string, string][], monitor: Promise<number | null> | null, unit: string, how: 'managed' | 'monitored' | 'outside', key?: string) => ({ group, feature, public: publicAt, how, unit,
      ...(key ? { switch: key, on: switches ? sw.get(key)?.on ?? null : null, why_off: sw.get(key)?.why ?? null } : {}),
      admin: admin.map(([href, label, area]) => ({ href, label, allowed: area === '*' || may(area) })), monitor });
    const rows = [
      F('Databases · The harms', 'aipolicy Bias Registry (report form, status page, public aggregates)', '/registry/, /report-bias/, /report-bias/status/, POST /v2/reports, /v1/reports (status, messages, deletion), /v1/registry', [['#/db/bias-registry', 'Databases → aipolicy Bias Registry', 'reports']], safe(`SELECT count(*)::int AS n FROM reports`), 'reports received', 'managed', 'biasReporting'),
      F('Databases · The harms', 'AI Incident Map', '/registry/incident-map/, /v1/incidents', [['#/db/incident-map', 'Databases → AI Incident Map', 'incidents']], safe(`SELECT count(*)::int AS n FROM im_cases WHERE state = 'published'`), 'cases published', 'managed'),
      F('Databases · The systems', 'AI Evaluation & Audit Database', '/evaluations/, /v1/evaluations', [['#/db/evaluations', 'Databases → AI Evaluation & Audit Database', 'observatories']], safe(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'evaluations' AND state = 'published'`), 'records published', 'managed'),
      F('Databases · The consequences', 'AI Remedy Database', '/accountability/, /v1/accountability', [['#/db/accountability', 'Databases → AI Remedy Database', 'observatories']], safe(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'accountability' AND state = 'published'`), 'records published', 'managed'),
      F('Databases · The rules', 'AI Law & Standards Database (records, countries, institutions, calendar, compare, atlas, developments)', '/intelligence-hub/…, /v1/intel', [['#/db/law-and-standards', 'Databases → AI Law & Standards Database', 'hub']], safe(`SELECT count(*)::int AS n FROM intel_records WHERE state = 'published' AND deleted_at IS NULL`), 'records published', 'managed'),
      F('Databases · The rules', 'Bills step by step and Compare proposals', 'not public: section below the bar (decision 14), removed under owner decision 15 on 8 Dec 2026 (old addresses forward; /v1 endpoints answer 410)', [['#/debates', 'AI Law & Standards Database → Bills, compare proposals, debates', 'observatories']], null, '', 'managed'),
      F('Databases · The consequences', 'AI Enforcement & Litigation Tracker', '/enforcement/, /v1/enforcement', [['#/db/enforcement', 'Databases → AI Enforcement & Litigation Tracker', 'observatories']], safe(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'enforcement' AND state = 'published'`), 'records published', 'managed'),
      F('Databases · The consequences', 'Where to turn', '/where-to-turn/, /v1/where-to-turn', [['#/db/where-to-turn', 'Databases → Where to turn', 'observatories']], safe(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'where-to-turn' AND state = 'published'`), 'routes published', 'managed', 'whereToTurn'),
      F('Databases · The systems', 'Global Algorithm Register', '/intelligence-hub/algorithm-register/, /v1/algorithms', [['#/db/algorithm-register', 'Databases → Global Algorithm Register', 'hub']], safe(`SELECT count(*)::int AS n FROM algo_systems WHERE withdrawn_at IS NULL AND hidden_at IS NULL`), 'entries listed', 'managed'),
      F('Databases · The systems', 'Look up a public office', '/public-offices/', [['#/office-lookup', 'Global Algorithm Register → Public offices and chart embeds', 'hub']], null, '', 'managed', 'officeLookup'),
      F('Databases · The systems', 'Global Algorithm Register: impact assessments', '/impact-assessments/, /v1/impact-assessments', [['#/db/impact-assessments', 'Databases → Global Algorithm Register → Impact assessments', 'observatories']], safe(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'impact-assessments' AND state = 'published'`), 'records published', 'managed'),
      F('Databases · The systems', 'Public AI Procurement Database', 'not public: section below the bar (decision 14), removed under owner decision 15 on 8 Dec 2026 (old addresses forward; /v1 endpoints answer 410)', [['#/db/public-procurement', 'Databases → Public AI Procurement Database', 'observatories']], safe(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'public-procurement' AND state = 'published'`), 'records published', 'managed'),
      F('Databases · The rules', 'Rules in Practice Tracker: standards implementation', '/standards-implementation/, /v1/standards-implementation', [['#/db/standards-implementation', 'Databases → Rules in Practice Tracker → Standards implementation', 'observatories']], safe(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'standards-implementation' AND state = 'published'`), 'records published', 'managed'),
      F('Databases · The rules', 'Rules in Practice Tracker: governance implementation (indicators, jurisdictions, codebook)', '/governance-implementation/, /v1/governance-implementation', [['#/db/governance-implementation', 'Databases → Rules in Practice Tracker → Governance implementation', 'observatories']], safe(`SELECT count(*)::int AS n FROM gov_public_observations`), 'values public', 'managed'),
      F('Databases · The rules', 'Rules in Practice Tracker: duties on the state', '/ai-law-provisions/state-duties/, /v1/state-duties', [['#/state-duties', 'Databases → Rules in Practice Tracker → Duties on the state', 'hub']], null, '', 'managed', 'stateDuties'),
      F('Observatories', 'Commitments Tracker (Frontier AI & Commitments Observatory)', '/observatories/frontier-ai-commitments/commitments/', [['#/db/commitments-tracker', 'Observatories → Frontier AI & Commitments → Commitments Tracker', 'observatories']], safe(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'commitments-tracker' AND state = 'published'`), 'promises published', 'managed', 'commitmentsTracker'),
      F('Observatories', 'Where the debates stand (AI Policy Pipeline Observatory)', 'not public: section below the bar (decision 14), removed under owner decision 15 on 8 Dec 2026 (old addresses forward; /v1 endpoints answer 410)', [['#/debates', 'AI Law & Standards Database → Bills, compare proposals, debates', 'observatories']], null, '', 'managed'),
      F('Observatories', 'Risk profiles (AI Safety & Risk Observatory)', '/observatories/safety-risk/risks/', [['#/risk-profiles', 'Sources & data quality → Risk profiles (link review)', 'observatories']], null, '', 'managed', 'riskProfiles'),
      F('Research', 'AI Accountability Index', '/research/index/, /research/index/method/', [['#/accountability-index', 'Research → AI Accountability Index', 'experiments']], null, '', 'managed', 'accountabilityIndex'),
      F('Readers & API', 'Charts others can embed (CC BY 4.0)', '/use-our-charts/, /embed/…', [['#/office-lookup', 'Global Algorithm Register → Public offices and chart embeds', 'hub']], null, '', 'managed', 'chartEmbeds'),
      F('Databases · The systems', 'Coverage, profiles and comparisons (intelligence layer)', '/intelligence-hub/coverage/, /v1/coverage, /v1/intelligence', [['#/coverage', 'Sources & data → Coverage', 'coverage']], null, '', 'monitored'),
      F('News & Newsletter', 'aipolicy News (articles, sections, regions, search, saved articles)', '/news/…, /v1/news', [['#/aipolicy-news/dashboard', 'News & Newsletter → aipolicy News', 'news']], safe(`SELECT count(*)::int AS n FROM news_stories WHERE status = 'published'`), 'articles published', 'managed', 'aiWriting'),
      F('News & Newsletter', 'aipolicy Monthly (sign-up, confirmation, preferences, unsubscribe, archive)', '/newsletter/…, /v1/subscriptions, /v1/newsletter', [['#/newsletter/dashboard', 'News & Newsletter → aipolicy Monthly', 'newsletter']], safe(`SELECT count(*)::int AS n FROM subscriptions WHERE status = 'confirmed'`), 'confirmed subscribers', 'managed', 'monthlySignup'),
      F('Research', 'Research Lab studies (experiments, protocol, results)', '/experiments/, /v1/experiments, /v1/collect', [['#/experiments', 'Research → Research Lab studies', 'experiments']], safe(`SELECT count(*)::int AS n FROM experiments WHERE status = 'live'`), 'studies live', 'managed', 'researchLab'),
      F('Research', 'Research library (outputs)', '/research/library/, /research/output/, /v1/research', [['#/research-outputs', 'Research → Drafts & library', 'experiments']], safe(`SELECT count(*)::int AS n FROM research_outputs WHERE classification = 'public' AND status = 'published'`), 'outputs in the library', 'managed', 'researchReports'),
      F('Research', 'Ask aipolicy: research assistant (in build)', '/research-assistant/, /v1/research-assistant', [['#/research-assistant', 'Research → Research Assistant', 'automation']], safe(`SELECT coalesce(sum(n), 0)::int AS n FROM ra_usage_daily WHERE dataset = '' AND day > current_date - 30`), 'uses in 30 days', 'monitored', 'ask'),
      F('Advisory', 'Advisory (services, enquiries)', '/advisory/, /services/, /contact/, /v1/contact', [['#/engagements', 'Advisory → Engagements', 'advisory'], ['#/enquiries', 'Advisory → Enquiries', 'enquiries']], safe(`SELECT count(*)::int AS n FROM contact_enquiries`), 'enquiries received', 'managed'),
      F('Across the platform', 'Corrections (requests, organisation responses, public history)', '/corrections/, /v1/corrections', [['#/corrections', 'Review → Corrections', 'dashboard']], safe(`SELECT count(*)::int AS n FROM corr_requests WHERE status IN ('received','in_review','needs_information')`), 'open', 'managed'),
      F('Across the platform', 'Data requests (GDPR / FADP) and report deletion', '/data-request/ (by e-mail to info@aipolicy.ai), /registry/delete/, DELETE /v1/reports', [['#/activity', 'Settings → Activity log (deletions are logged)', 'activity']], null, '', 'outside'),
      F('Readers & API', 'Reader accounts (sign-in, follows, saved items, downloads)', '/account/, /auth/, /v1/account', [['#/readers', 'Readers & API → Reader accounts', 'audience']], safe(`SELECT count(*)::int AS n FROM reader_users`), 'accounts', 'monitored', 'accounts'),
      F('Readers & API', 'Downloads (CSV, Excel, JSON, R) and dataset snapshots', 'every database page, /v1/datasets, /v1/…/dictionary.json', [['#/datasets', 'Sources & data → Datasets and snapshots', 'datasets']], safe(`SELECT count(*)::int AS n FROM reader_downloads WHERE downloaded_at > now() - interval '30 days'`), 'downloads in 30 days', 'monitored'),
      F('Readers & API', 'Public API v1 and v2 (keys, limits, usage)', '/api-docs/, /v1/openapi.json, /v1/…, /v2/reports', [['#/api-access', 'Readers & API → Public API', 'config']], safe(`SELECT count(*)::int AS n FROM api_keys WHERE revoked_at IS NULL`), 'active keys', 'managed'),
      F('Readers & API', 'Audience (visits, most read, without cookies)', 'every page', [['#/audience', 'Readers & API → Audience', 'audience']], null, '', 'monitored'),
      F('Readers & API', 'aipolicy app (download page, versions)', '/get-app/, /v1/app/latest, /v1/app/download', [['#/app', 'aipolicy App', 'config']], safe(`SELECT coalesce(sum(downloads), 0)::int AS n FROM app_releases`), 'downloads', 'managed'),
      F('Readers & API', 'Search engines (indexing feed)', '/v1/seo (website build)', [['#/system-health', 'Settings → System health', 'health']], safe(`SELECT count(*)::int AS n FROM search_documents`), 'documents in the public search index', 'monitored'),
      F('Website pages', 'About, press, imprint, privacy, methodology, changelog, home', '/, /about/, /press/, /imprint/, /privacy/, /methodology/, /changelog/', [], null, '', 'outside'),
    ];
    const out = [];
    for (const r of rows) out.push({ ...r, monitor: r.monitor ? await r.monitor : null });
    return c.json({ features: out, switches, note: 'Website texts are kept in the website’s content files and change only with the owner’s approval (CLAUDE.md working rule); they have no editor in the admin. Everything else has a page here that manages or monitors it.' });
  });
  return app;
}
