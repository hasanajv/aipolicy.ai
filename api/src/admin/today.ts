// Home "Today" and the platform map (owner, 25 Nov 2026: "make sure that this is super intuitive and user friendly UX
// because I will be working in the admin a lot … make sure that the admin panel is addressing in backscene all what the
// platform offers"; docs/ADMIN-CONTROL-CENTRE.md §13). Mounted at /admin/api/dashboard (row /dashboard/(today|platform),
// dashboard:view); every part is filtered by the person's capabilities inside, so a role sees only what it may open.
//
//   GET /dashboard/today     what needs you (counts linking straight to each queue), what changed in the last 7 days,
//                            and what is scheduled next (the monthly update, the newsletter's next edition)
//   GET /dashboard/platform  every public feature (website pages, the app, the public API v1/v2, downloads, newsletter,
//                            news, research library, experiments, advisory, corrections, data requests, accounts) with
//                            the admin page that manages or monitors it, and a live figure
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { openRun } from '../jobs/monthly-update.js';
import { approvalsOf } from '../jobs/monthly-update-approve.js';
import { draftReady, runsWaitingForApprovals } from '../weekly/monthly.js';

type Db = Deps['db'];
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
const OBS: [string, string][] = [['evaluations', 'Evaluations'], ['accountability', 'Accountability & Remedy'], ['enforcement', 'Enforcement & Litigation'], ['impact-assessments', 'Impact Assessments'], ['standards-implementation', 'Standards Implementation']];
const n = async (db: Db, sql: string, p: unknown[] = []) => Number((await db.query<{ n: number }>(sql, p)).rows[0]?.n ?? 0);

export function todayAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  app.get('/today', async (c) => {
    const role = c.get('staff').accountRole as string;
    const may = (a: string) => can(role, `${a}:view` as Capability);
    const ws = (a: string) => may('datasets') && may(a);   // a database's workspace needs datasets and its own area
    const needs: { key: string; group: string; label: string; n: number; link: string; hint?: string; urgent?: boolean }[] = [];
    const add = (x: (typeof needs)[number]) => { if (x.n > 0) needs.push(x); };
    // the databases' Approvals
    if (ws('observatories')) {
      const by = Object.fromEntries((await db.query<{ dataset: string; n: number }>(`SELECT dataset, count(*)::int AS n FROM obs_records WHERE state IN ('candidate','in_review') GROUP BY 1`)).rows.map((r) => [r.dataset, r.n]));
      const held = Object.fromEntries((await db.query<{ dataset: string; n: number }>(`SELECT dataset, count(*)::int AS n FROM pub_holds WHERE state = 'held' GROUP BY 1`)).rows.map((r) => [r.dataset, r.n]));
      for (const [id, label] of OBS) add({ key: `db:${id}`, group: id === 'evaluations' || id === 'accountability' ? 'AI Bias' : 'Intelligence Hub', label: `${label}: waiting for approval`, n: by[id] ?? 0, link: `#/db/${id}/approvals`, hint: held[id] ? `${held[id]} held by the source check` : undefined });
      add({ key: 'db:governance-implementation', group: 'Intelligence Hub', label: 'Governance Implementation: values waiting for approval', n: await n(db, `SELECT count(*)::int AS n FROM gov_observations WHERE review_state = 'proposed'`), link: '#/db/governance-implementation/approvals', hint: held['governance-implementation'] ? `${held['governance-implementation']} held by the source check` : undefined });
    }
    if (ws('hub')) add({ key: 'db:law-and-standards', group: 'Intelligence Hub', label: 'Law & Standards: proposals to verify', n: await n(db, `SELECT count(*)::int AS n FROM intel_proposals WHERE status IN ('pending','needs_research')`), link: '#/db/law-and-standards/approvals' });
    if (ws('incidents')) add({ key: 'db:incident-map', group: 'AI Bias', label: 'Incident Map: new candidates and cases in review', n: await n(db, `SELECT ((SELECT count(*) FROM im_candidates WHERE state = 'new') + (SELECT count(*) FROM im_cases WHERE state IN ('candidate','in_review')))::int AS n`), link: '#/db/incident-map/approvals' });
    if (may('reports')) {
      add({ key: 'registry:new', group: 'AI Bias', label: 'Bias Registry: new reports to look at', n: await n(db, `SELECT count(*)::int AS n FROM reports WHERE status = 'received'`), link: '#/db/bias-registry/incoming', urgent: true });
      add({ key: 'registry:messages', group: 'AI Bias', label: 'Bias Registry: unread messages from reporters', n: await n(db, `SELECT count(*)::int AS n FROM report_messages WHERE direction = 'inbound' AND read_at IS NULL`), link: '#/db/bias-registry/messages', urgent: true });
    }
    if (may('dashboard')) add({ key: 'corrections', group: 'Across the platform', label: 'Correction requests and organisation responses', n: await n(db, `SELECT count(*)::int AS n FROM corr_requests WHERE status IN ('received','in_review','needs_information')`), link: '#/corrections' });
    if (may('news')) add({ key: 'news', group: 'News & Newsletter', label: 'AI Policy News: articles waiting for an editor', n: await n(db, `SELECT count(*)::int AS n FROM news_stories WHERE status IN ('awaiting_verification','generated')`), link: '#/aipolicy-news/articles' });
    if (may('newsletter')) add({ key: 'newsletter', group: 'News & Newsletter', label: 'aipolicy Monthly: editions to look at', n: await n(db, `SELECT count(*)::int AS n FROM newsletter_editions WHERE status IN ('awaiting_approval','blocked')`), link: '#/newsletter/dashboard' });
    if (may('enquiries') && ['super_admin', 'admin'].includes(role)) add({ key: 'enquiries', group: 'Advisory', label: 'Contact enquiries not yet answered', n: await n(db, `SELECT count(*)::int AS n FROM contact_enquiries WHERE handled_at IS NULL`), link: '#/enquiries' });
    if (may('experiments')) add({ key: 'lab', group: 'Research', label: 'Research Lab: studies waiting for approval', n: await n(db, `SELECT count(*)::int AS n FROM experiments WHERE status = 'review'`), link: '#/experiments' });

    // the monthly update and its approvals (owner and administrators)
    let monthly = null;
    if (may('automation')) {
      const open = await openRun(db);
      const last = (await db.query<any>(`SELECT id::int AS id, status, finished_at, options FROM mu_runs WHERE status IN ('completed','partial','failed','cancelled') ORDER BY id DESC LIMIT 1`)).rows[0] ?? null;
      const decisions = last ? (await approvalsOf(db, last.id)).filter((a) => a.waiting > 0 && !a.decision).map((a) => ({ dataset: a.dataset, waiting: a.waiting, link: `#/db/${a.dataset}/updates` })) : [];
      if (decisions.length && role === 'super_admin') add({ key: 'monthly', group: 'Updates', label: `Update #${last.id}: databases waiting for your decision`, n: decisions.length, link: `#/monthly-update/${last.id}`, urgent: true });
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
    if (may('news')) ch({ label: 'AI Policy News: articles published', n: await n(db, `SELECT count(*)::int AS n FROM news_stories WHERE status = 'published' AND published_at > now() - interval '7 days'`), link: '#/aipolicy-news/articles' });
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
    const F = (group: string, feature: string, publicAt: string, admin: [string, string, string][], monitor: Promise<number | null> | null, unit: string, how: 'managed' | 'monitored' | 'outside') => ({ group, feature, public: publicAt, how, unit,
      admin: admin.map(([href, label, area]) => ({ href, label, allowed: area === '*' || may(area) })), monitor });
    const rows = [
      F('AI Bias', 'Bias Registry (report form, status page, public aggregates)', '/registry/, /report-bias/, /report-bias/status/, POST /v2/reports, /v1/reports (status, messages, deletion), /v1/registry', [['#/db/bias-registry', 'AI Bias → Bias Registry', 'reports']], safe(`SELECT count(*)::int AS n FROM reports`), 'reports received', 'managed'),
      F('AI Bias', 'AI Incident Map', '/registry/incident-map/, /v1/incidents', [['#/db/incident-map', 'AI Bias → AI Incident Map', 'incidents']], safe(`SELECT count(*)::int AS n FROM im_cases WHERE state = 'published'`), 'cases published', 'managed'),
      F('AI Bias', 'Evaluations', '/evaluations/, /v1/evaluations', [['#/db/evaluations', 'AI Bias → Evaluations', 'observatories']], safe(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'evaluations' AND state = 'published'`), 'records published', 'managed'),
      F('AI Bias', 'Accountability & Remedy', '/accountability/, /v1/accountability', [['#/db/accountability', 'AI Bias → Accountability', 'observatories']], safe(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'accountability' AND state = 'published'`), 'records published', 'managed'),
      F('Intelligence Hub', 'Law & Standards (records, countries, institutions, calendar, compare, atlas, developments)', '/intelligence-hub/…, /v1/intel', [['#/db/law-and-standards', 'Intelligence Hub → Law & Standards', 'hub']], safe(`SELECT count(*)::int AS n FROM intel_records WHERE state = 'published' AND deleted_at IS NULL`), 'records published', 'managed'),
      F('Intelligence Hub', 'Enforcement & Litigation', '/enforcement/, /v1/enforcement', [['#/db/enforcement', 'Intelligence Hub → Enforcement', 'observatories']], safe(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'enforcement' AND state = 'published'`), 'records published', 'managed'),
      F('Intelligence Hub', 'Algorithm Register', '/intelligence-hub/algorithm-register/, /v1/algorithms', [['#/db/algorithm-register', 'Intelligence Hub → Algorithm Register', 'hub']], safe(`SELECT count(*)::int AS n FROM algo_systems WHERE withdrawn_at IS NULL AND hidden_at IS NULL`), 'entries listed', 'managed'),
      F('Intelligence Hub', 'Impact Assessments', '/impact-assessments/, /v1/impact-assessments', [['#/db/impact-assessments', 'Intelligence Hub → Impact Assessments', 'observatories']], safe(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'impact-assessments' AND state = 'published'`), 'records published', 'managed'),
      F('Intelligence Hub', 'Standards Implementation', '/standards-implementation/, /v1/standards-implementation', [['#/db/standards-implementation', 'Intelligence Hub → Standards Implementation', 'observatories']], safe(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'standards-implementation' AND state = 'published'`), 'records published', 'managed'),
      F('Intelligence Hub', 'Governance Implementation (indicators, jurisdictions, codebook)', '/governance-implementation/, /v1/governance-implementation', [['#/db/governance-implementation', 'Intelligence Hub → Governance Implementation', 'observatories']], safe(`SELECT count(*)::int AS n FROM gov_public_observations`), 'values public', 'managed'),
      F('Intelligence Hub', 'Coverage, profiles and comparisons (intelligence layer)', '/intelligence-hub/coverage/, /v1/coverage, /v1/intelligence', [['#/coverage', 'Sources & data → Coverage', 'coverage']], null, '', 'monitored'),
      F('News & Newsletter', 'AI Policy News (articles, sections, regions, search, saved articles)', '/news/…, /v1/news', [['#/aipolicy-news/dashboard', 'News & Newsletter → AI Policy News', 'news']], safe(`SELECT count(*)::int AS n FROM news_stories WHERE status = 'published'`), 'articles published', 'managed'),
      F('News & Newsletter', 'aipolicy Monthly (sign-up, confirmation, preferences, unsubscribe, archive)', '/newsletter/…, /v1/subscriptions, /v1/newsletter', [['#/newsletter/dashboard', 'News & Newsletter → aipolicy Monthly', 'newsletter']], safe(`SELECT count(*)::int AS n FROM subscriptions WHERE status = 'confirmed'`), 'confirmed subscribers', 'managed'),
      F('Research', 'Research Lab studies (experiments, protocol, results)', '/experiments/, /v1/experiments, /v1/collect', [['#/experiments', 'Research → Research Lab studies', 'experiments']], safe(`SELECT count(*)::int AS n FROM experiments WHERE status = 'live'`), 'studies live', 'managed'),
      F('Research', 'Research library (outputs)', '/research/library/, /research/output/, /v1/research', [['#/research-outputs', 'Research → Drafts & library', 'experiments']], safe(`SELECT count(*)::int AS n FROM research_outputs WHERE classification = 'public' AND status = 'published'`), 'outputs in the library', 'managed'),
      F('Research', 'Ask aipolicy: research assistant (in build)', '/research-assistant/, /v1/research-assistant', [['#/research-assistant', 'Research → Research Assistant', 'automation']], safe(`SELECT coalesce(sum(n), 0)::int AS n FROM ra_usage_daily WHERE dataset = '' AND day > current_date - 30`), 'uses in 30 days', 'monitored'),
      F('Advisory', 'Advisory (services, enquiries)', '/advisory/, /services/, /contact/, /v1/contact', [['#/engagements', 'Advisory → Engagements', 'advisory'], ['#/enquiries', 'Advisory → Enquiries', 'enquiries']], safe(`SELECT count(*)::int AS n FROM contact_enquiries`), 'enquiries received', 'managed'),
      F('Across the platform', 'Corrections (requests, organisation responses, public history)', '/corrections/, /v1/corrections', [['#/corrections', 'Review → Corrections', 'dashboard']], safe(`SELECT count(*)::int AS n FROM corr_requests WHERE status IN ('received','in_review','needs_information')`), 'open', 'managed'),
      F('Across the platform', 'Data requests (GDPR / FADP) and report deletion', '/data-request/ (by e-mail to info@aipolicy.ai), /registry/delete/, DELETE /v1/reports', [['#/activity', 'Settings → Activity log (deletions are logged)', 'activity']], null, '', 'outside'),
      F('Readers & API', 'Reader accounts (sign-in, follows, saved items, downloads)', '/account/, /auth/, /v1/account', [['#/readers', 'Readers & API → Reader accounts', 'audience']], safe(`SELECT count(*)::int AS n FROM reader_users`), 'accounts', 'monitored'),
      F('Readers & API', 'Downloads (CSV, Excel, JSON, R) and dataset snapshots', 'every database page, /v1/datasets, /v1/…/dictionary.json', [['#/datasets', 'Sources & data → Datasets and snapshots', 'datasets']], safe(`SELECT count(*)::int AS n FROM reader_downloads WHERE downloaded_at > now() - interval '30 days'`), 'downloads in 30 days', 'monitored'),
      F('Readers & API', 'Public API v1 and v2 (keys, limits, usage)', '/api-docs/, /v1/openapi.json, /v1/…, /v2/reports', [['#/api-access', 'Readers & API → Public API', 'config']], safe(`SELECT count(*)::int AS n FROM api_keys WHERE revoked_at IS NULL`), 'active keys', 'managed'),
      F('Readers & API', 'Audience (visits, most read, without cookies)', 'every page', [['#/audience', 'Readers & API → Audience', 'audience']], null, '', 'monitored'),
      F('Readers & API', 'aipolicy app (download page, versions)', '/get-app/, /v1/app/latest, /v1/app/download', [['#/app', 'aipolicy App', 'config']], safe(`SELECT coalesce(sum(downloads), 0)::int AS n FROM app_releases`), 'downloads', 'managed'),
      F('Readers & API', 'Search engines (indexing feed)', '/v1/seo (website build)', [['#/system-health', 'Settings → System health', 'health']], safe(`SELECT count(*)::int AS n FROM search_documents`), 'documents in the public search index', 'monitored'),
      F('Website pages', 'About, press, imprint, privacy, methodology, alignment, changelog, home', '/, /about/, /press/, /imprint/, /privacy/, /methodology/, /alignment/, /changelog/', [], null, '', 'outside'),
    ];
    const out = [];
    for (const r of rows) out.push({ ...r, monitor: r.monitor ? await r.monitor : null });
    return c.json({ features: out, note: 'Website texts are kept in the website’s content files and change only with the owner’s approval (CLAUDE.md working rule); they have no editor in the admin. Everything else has a page here that manages or monitors it.' });
  });
  return app;
}
